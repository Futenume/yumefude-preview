if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 点検：この端末の中の作品と、夢筆のファイルを確かめ、安全に直せるものだけ直す（画面は js/maintenance.js）
 *
 * 守ること
 *  ・作品・ごみ箱の中身・書いた文章は、消さない・書き換えない。直すのは「一覧の行」「重なった番号」「夢筆のファイル」だけ
 *  ・ほかのタブで書いている作品を、少し前の内容に戻さない（読んでから変わっていないときだけ書く：Store.care.swap）
 *  ・直せないもの（読めない作品など）は、何もせずに、本人へのお願いとして知らせる
 *  ・ネットへは何も送らない（夢筆のファイルが壊れていたときだけ、サイトから同じファイルを取り直す：sw.js）
 *
 * 一覧の行がずれる・抜けるわけ：作品を保存するときは「作品」「一覧」の順に2回書くので、間で止まると（電池切れ・アプリの強制終了）
 * 片方だけが新しくなる。2つのタブで同時に保存したときも、一覧はあとから書いたほうだけが残る。
 *
 * もう読めない作品と、いまだけ読めない作品の見分けは、js/store.js の trouble。
 */
(function (NS) {
  'use strict';

  const arr = (v) => (Array.isArray(v) ? v : []);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  /** 決めた時間のうちに済まなければ、あきらめて null（どこかで止まっても、点検全体は最後まで進む） */
  const within = (p, ms) => Promise.race([Promise.resolve(p).catch((e) => { console.warn(e); return null; }), wait(ms).then(() => null)]);

  /** 1つ読む。だめなら、少し待ってもう一度だけ読む。{ raw, value } か { bad: 'lost'（もう読めない）|'later'（次は読めるかもしれない） } */
  async function readTwice(key) {
    for (let i = 0; ; i++) {
      try { return await NS.Store.care.read(key); } catch (e) {
        if (e && e.code === 'LOCKED') throw e;
        if (i < 1) { await wait(400); continue; }
        console.warn(e);
        return { bad: ['lost', 'sealed'].includes(NS.Store.trouble(e)) ? 'lost' : 'later' };
      }
    }
  }
  /** 直すために書く。書けないとき（空きがない など）は false にして、点検は続ける（書けないことは、あとの「試し書き」で分かる） */
  async function attempt(fn) {
    try { return !!(await fn()); } catch (e) {
      if (e && e.code === 'LOCKED') throw e;
      console.warn(e);
      return false;
    }
  }

  const ROW = ['title', 'chars', 'chapters', 'goal', 'deadline', 'updatedAt'];
  // 番号（id）で開いたり動かしたりするもの：[入れ物, 名前, 番号のはじめの文字]
  const LISTS = [
    [(p) => p.chapters, '話', 'ch'], [(p) => p.entries, '設定資料', 'e'], [(p) => p.timeline, '年表の出来事', 't'],
    [(p) => p.ideas, 'アイデア', 'i'], [(p) => p.plot && p.plot.cards, 'プロットのカード', 'c'], [(p) => p.maps, '地図', 'm'],
  ];
  /**
   * 同じ番号の項目が2つあると、あとのほうを押しても、先のほうが開く（書いたものが見えなくなる）。
   * あとのほうに新しい番号を付ける。中身には触れない。戻り値は、直したものの名前と数 [['話', 1], …]（look … 数えるだけで、付けない）
   */
  function twins(p, look) {
    const out = [];
    LISTS.forEach(([of, name, pre]) => {
      const seen = new Set();
      let n = 0;
      arr(of(p)).forEach((x) => {
        if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !x.id) return; // 番号のないものには、開くときに番号が付く（js/store.js の normalize）
        if (seen.has(x.id)) { n++; if (look) return; do { x.id = NS.UI.uid(pre); } while (seen.has(x.id)); }
        seen.add(x.id);
      });
      if (n) out.push([name, n]);
    });
    return out;
  }

  /**
   * 点検する。戻り値は結果（そのまま保存できる形。言葉にするのは words）。ロック中は code='LOCKED' の例外
   * opts：how 'window'（決まった時間）|'later'（あとから裏で）|'hand'（自分で）、onStep(名前, 済んだ数, 全部の数)、
   *       rest()（1つ済むごとに待つ。裏で点検するときに、書いている間は進まないように）、
   *       files() → { total, fixed, failed } か null（夢筆のファイルの点検。js/maintenance.js がサービスワーカーに頼む）
   */
  async function run(opts) {
    const o = opts || {};
    const S = NS.Store, App = NS.App || {};
    const t0 = Date.now();
    const rep = { v: 1, at: t0, how: o.how || 'hand', works: 0, chars: 0, trash: 0, files: 0, fixed: [], todo: [] };
    const step = async (name, i, n) => {
      if (o.onStep) { try { await o.onStep(name, i || 0, n || 0); } catch (e) { console.warn(e); } }
      await (o.rest ? o.rest() : wait(0));
    };
    const fixed = (c, x) => rep.fixed.push(Object.assign({ c }, x));
    const todo = (c, x) => rep.todo.push(Object.assign({ c }, x));

    // 1. 作品を1つずつ読む
    const keys = await S.care.keys();
    const ids = keys.filter((k) => k.startsWith('project:')).map((k) => k.slice(8));
    const rows = new Map();
    for (let i = 0; i < ids.length; i++) {
      await step('works', i, ids.length);
      const key = 'project:' + ids[i];
      const mine = !!App.project && App.project.id === ids[i];
      let got = await readTwice(key);
      if (got.bad && mine && !App.conflict && App.saveNow) {
        // 保存してある分は読めないが、いま開いている：画面にある内容で保存し直す
        await attempt(() => App.saveNow());
        const again = await readTwice(key);
        if (!again.bad && again.value) { fixed('resaved', { t: App.project.title }); got = again; }
      }
      if (got.bad) { todo(got.bad === 'lost' ? 'unread' : 'unread-now', { id: ids[i] }); continue; }
      const v = got.value;
      if (!v || typeof v !== 'object' || Array.isArray(v)) {
        // 読んでいるあいだに消した作品なら、何もしない（名前が残っているのに中身がないときだけ、読めない作品）
        if (got.raw !== undefined || (await S.care.keys()).includes(key)) todo('unread', { id: ids[i] });
        continue;
      }
      const two = twins(v, true);
      if (two.length) {
        // 開いている作品は、画面にあるほうを直して保存する（保存してあるほうだけを直すと、次の保存で元に戻る）
        const done = await attempt(async () => {
          if (!mine) { const next = JSON.parse(JSON.stringify(v)); twins(next); return S.care.swap(key, got.raw, next); }
          if (App.conflict || !App.saveNow || !twins(App.project).length) return false;
          await App.saveNow();
          return App.saveState === undefined || App.saveState === 'saved';
        });
        if (done) fixed('twins', { t: String(v.title || ''), n: two });
      }
      let q;
      try { q = S.metaOf(S.normalize(v)); } catch (e) { console.warn(e); todo('unread', { id: ids[i] }); continue; }
      rep.works++;
      rep.chars += q.chars;
      // 開くときと同じ番号で並べる（保存の名前と、作品の中の番号が違うことはないが、違っていたら保存の名前に合わせる）
      rows.set(ids[i], Object.assign(q, { id: ids[i] }));
    }

    // 2. 作品の一覧を、作品に合わせる
    await step('list');
    const inTrash = new Set(keys.filter((k) => k.startsWith('trash:')).map((k) => k.slice(6)));
    const bad = new Set(rep.todo.map((x) => x.id).filter(Boolean));
    const notes = [];
    const wrong = [];
    const listed = await attempt(() => S.care.amend('projects', async (list, junk) => {
      notes.length = 0;
      wrong.length = 0;
      let changed = junk > 0;
      if (junk) notes.push(['fixed', 'row-junk', { n: junk }]);
      const seen = new Map();
      const out = [];
      for (const r of list) {
        const twin = seen.get(r.id);
        if (twin) { if ((+r.updatedAt || 0) > (+twin.updatedAt || 0)) Object.assign(twin, r); changed = true; notes.push(['fixed', 'row-twice', { t: String(r.title || '') }]); continue; }
        const q = rows.get(r.id);
        if (!q && !bad.has(r.id)) {
          // 点検のあいだに作られた作品かもしれないので、もう一度だけ見る
          const now = await readTwice('project:' + r.id);
          if (!now.bad && now.value === undefined) {
            if (inTrash.has(r.id)) { changed = true; notes.push(['fixed', 'row-trash', { t: String(r.title || '') }]); continue; }
            notes.push(['todo', 'gone', { id: r.id, t: String(r.title || '') }]);
          }
        }
        const row = Object.assign({}, r);
        // 読んだあとに保存された作品（一覧のほうが新しい）は、そのまま。前の版の、欄の足りない行は、知らせずに足す
        if (q && !((+r.updatedAt || 0) > (+q.updatedAt || 0)) && ROW.some((k) => r[k] !== q[k])) {
          Object.assign(row, q);
          changed = true;
          if (ROW.some((k) => r[k] !== undefined && r[k] !== q[k])) wrong.push(q.title);
        }
        seen.set(r.id, row);
        out.push(row);
      }
      for (const [id, q] of rows) {
        if (seen.has(id)) continue;
        // 点検のあいだに、ごみ箱へ移した作品かもしれない（中身がまだあるときだけ、一覧に戻す）
        if ((await S.care.read('project:' + id)).value === undefined) continue;
        out.push(q);
        changed = true;
        notes.push(['fixed', 'row-lost', { t: q.title }]);
      }
      return changed ? out : null;
    }));
    // 読めなかった作品の題は、一覧から分かる
    const { value: listNow } = await S.care.read('projects');
    rep.todo.forEach((x) => { if (x.id && !x.t) { const r = arr(listNow).find((y) => y && y.id === x.id); x.t = String((r && r.title) || ''); } });
    notes.forEach(([where, c, x]) => { if (where === 'todo') todo(c, x); else if (listed) fixed(c, x); });
    if (listed && wrong.length) fixed('row-wrong', { t: wrong[0], n: wrong.length });

    // 3. ごみ箱の一覧を、ごみ箱の中身に合わせる（中身は消さない。30日の決まりで消えるのは、これまでどおり）
    await step('trash');
    const names = new Map();
    const tidied = await attempt(() => S.care.amend('trashProjects', async (list, junk) => {
      names.clear();
      let changed = junk > 0;
      const seen = new Set();
      const out = [];
      for (const r of list) {
        if (seen.has(r.id)) { changed = true; continue; }
        if (!inTrash.has(r.id)) {
          const now = await readTwice('trash:' + r.id);
          if (!now.bad && now.value === undefined) { changed = true; names.set(r.id, ['trash-empty', String(r.title || '')]); continue; }
        }
        seen.add(r.id);
        out.push(r);
      }
      for (const id of inTrash) {
        if (seen.has(id)) continue;
        const got = await readTwice('trash:' + id);
        if (got.bad || !got.value || typeof got.value !== 'object') continue;
        let q;
        try { q = S.metaOf(S.normalize(got.value)); } catch (e) { continue; }
        out.push({ id, title: q.title, chars: q.chars, deletedAt: Date.now() });
        changed = true;
        names.set(id, ['trash-lost', q.title]);
      }
      rep.trash = out.length;
      return changed ? out : null;
    }));
    if (tidied) names.forEach(([c, t]) => { fixed(c, { t }); });

    // 4. 試しに書いて、読んで、消す（保存できるか）
    await step('write');
    const probe = 'checkup:probe';
    try {
      await S.set(probe, { t: t0 });
      const back = await S.get(probe);
      if (!back || back.t !== t0) throw new Error('書いたものと、読んだものが違います');
      await S.del(probe);
    } catch (e) {
      if (e && e.code === 'LOCKED') throw e;
      console.warn(e);
      todo('nowrite', { full: !!(e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message || '')))) });
      try { await S.del(probe); } catch (e2) { /* 書けていないだけ */ }
    }
    // 空き：ブラウザが夢筆に使わせてくれる量の、どれだけを使っているか
    const nav = typeof navigator !== 'undefined' ? navigator : null;
    const est = nav && nav.storage && nav.storage.estimate ? await within(nav.storage.estimate(), 4000) : null;
    if (est && est.quota > 0 && Number.isFinite(+est.usage)) {
      rep.used = Math.round(est.usage / 1048576 * 10) / 10;
      const share = est.usage / est.quota;
      if (share >= 0.8) todo('space', { n: Math.min(100, Math.round(share * 100)) });
    }
    // バックアップ
    const due = App.backupDue ? arr(listNow).filter((r) => r && App.backupDue(r)).length : 0;
    if (due) todo('backup', { n: due });
    const AB = NS.AutoBackup;
    if (AB && (AB.state === 'need-permission' || AB.state === 'error')) todo('folder', { t: String(AB.folder || '') });

    // 5. 夢筆のファイル
    if (o.files) {
      await step('files');
      const f = await within(o.files(), 30000);
      if (f && f.total) {
        rep.files = f.total;
        if (f.fixed) fixed('files', { n: f.fixed });
        if (f.failed) todo('files', { n: f.failed });
      }
    }
    await step('done');
    rep.ms = Date.now() - t0;
    return rep;
  }

  // ───── 結果を言葉にする ─────
  const nm = (x) => (x.t ? `「${x.t}」` : '題の分からない作品');
  const FIXED = {
    resaved: (x) => `${nm(x)}の、保存してあった分が読めなくなっていたので、開いている内容で保存し直しました。`,
    twins: (x) => `${nm(x)}で、番号が重なって開けなくなっていたものを、開けるようにしました（${arr(x.n).map(([a, b]) => `${a} ${b}つ`).join('・')}）。`,
    'row-lost': (x) => `一覧から抜けていた${nm(x)}を、一覧に戻しました。`,
    'row-wrong': (x) => `${x.n > 1 ? `作品 ${x.n}つ` : nm(x)}の、一覧に出る題や字数を、中身に合わせました。`,
    'row-twice': (x) => `一覧に2つ並んでいた${nm(x)}を、1つにしました。`,
    'row-junk': (x) => `作品の一覧に混じっていた、こわれた行 ${x.n}つを外しました。作品には触れていません。`,
    'row-trash': (x) => `ごみ箱に移した${nm(x)}が、一覧にも残っていたので、一覧から外しました。作品は、ごみ箱にあります。`,
    'trash-lost': (x) => `ごみ箱の一覧から抜けていた${nm(x)}を、ごみ箱に出しました。いらなければ、そのままで30日後に消えます。`,
    'trash-empty': (x) => `ごみ箱の一覧に、中身のない行（${nm(x)}）が残っていたので、外しました。`,
    files: (x) => `こわれていた夢筆のファイル ${x.n}個を、取り直しました。夢筆を開き直すと、入れ替わります。`,
  };
  // [文, 行き先（js/maintenance.js の GO）…]
  const TODO = {
    unread: (x) => [`${nm(x)}を読めません。この端末の中で、データが壊れているようです。バックアップのファイルがあれば、元に戻せます。`, 'restore', 'howto'],
    'unread-now': (x) => [`${nm(x)}を、いまは読めませんでした。端末の空きが少ないと起こります。夢筆を閉じて、開き直してみてください。`, 'howto'],
    gone: (x) => [`${nm(x)}は、一覧にはありますが、中身が見つかりません。バックアップのファイルがあれば、元に戻せます。`, 'restore', 'howto'],
    nowrite: (x) => [x.full ? '端末の空きが足りず、書いたものを保存できません。使っていない写真やアプリを消して、空きを作ってください。' : '書いたものを、この端末に保存できません。先に、作品をバックアップしてください。', 'backup'],
    space: (x) => [`夢筆が使える場所の ${x.n}% を使っています。大きな絵を外すか、いらない作品をごみ箱から消すと、空きます。`],
    backup: (x) => [`しばらくバックアップしていない作品が、${x.n}つあります。`, 'backup', 'howto'],
    folder: (x) => [`フォルダ${x.t ? `「${x.t}」` : ''}への自動バックアップが、止まっています。`, 'data'],
    files: (x) => [`夢筆のファイル ${x.n}個を、取り直せませんでした。ネットにつながっているときに、もう一度点検してください。`, 'data'],
    stopped: () => ['点検を最後までできませんでした。夢筆を開き直してから、設定の「データ」で「今すぐ点検する」を押してみてください。', 'data'],
  };
  /** 直せなかったもの（これがあるときは「直す所は、ありませんでした」と言わない） */
  const BAD = new Set(['unread', 'unread-now', 'gone', 'nowrite', 'files', 'stopped']);
  const say = (T, x) => { const f = Object.prototype.hasOwnProperty.call(T, x && x.c) ? T[x.c] : null; return f ? f(x) : null; };
  /** 結果の文：{ head（ひとことで）, fixed: [文], todo: [{ text, go: [行き先] }] } */
  function words(rep) {
    const fixed = arr(rep && rep.fixed).map((x) => say(FIXED, x)).filter(Boolean);
    const todo = arr(rep && rep.todo).map((x) => say(TODO, x)).filter(Boolean).map(([text, ...go]) => ({ text, go }));
    const bad = arr(rep && rep.todo).some((x) => x && BAD.has(x.c));
    const head = [fixed.length ? `${fixed.length}つ直しました` : bad ? '' : '直す所は、ありませんでした', todo.length ? `お願いが${todo.length}つあります` : ''].filter(Boolean).join('。');
    return { head, fixed, todo };
  }

  NS.Checkup = { run, words, twins, FIXED, TODO };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
