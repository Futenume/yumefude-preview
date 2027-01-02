if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 水曜のメンテナンス
 *  ・毎週水曜の決まった時間に「メンテナンス中」の画面を出し、その間に、書きかけを保存する → 新しい版を入れる → 作品と夢筆のファイルを点検する
 *    （点検の中身は js/checkup.js。作品・ごみ箱・書いた文章は、消さない・書き換えない）
 *  ・その時間に開いていなかったときは、次に開いたときに、手の止まったところで静かに点検する。どちらも、結果を知らせる
 *
 * 夢筆にはサーバーがないので、決まった時間に「閉まる」わけではない。画面を出すのも点検するのも、この端末の中だけ
 *
 * 書いている人の邪魔をしないために
 *  ・書いている途中に、いきなり画面を覆わない。3分より前に触れていたら、下に小さく知らせて、始めるかあとにするかを選んでもらう
 *  ・画面を出す前に、書きかけを保存する。保存できないときは、始めない
 *  ・「先に使う」でいつでも閉じられる（残りの点検は裏で済ませる）。終わりしだい、時間の前でも開ける
 *
 * 画面の言葉は、GOV.UK Design System「Service unavailable pages」に合わせた：いつ使えるようになるか・書きかけがどうなったかを、短く書く。
 * 「メンテナンス」だけでは何をしているか分からないので、していることを1つずつ並べる
 */
(function (NS) {
  'use strict';
  /**
   * 数や名前が入る言葉を、画面の言葉に直す。
   * util.js を読み込まない所（単体テストなど）でも動くように、無いときは {n} を中身に置きかえるだけにする。
   */
  const tf = (s, v) => (NS.UI && NS.UI.tf ? NS.UI.tf(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && k in v ? String(v[k]) : m)));

  // ───── いつするか（ここだけで決める） ─────
  /** day … 曜日（0＝日 … 3＝水）、start … 始まり、minutes … 長さ（分）。どれも日本時間 */
  const PLAN = { day: 3, start: '04:00', minutes: 30 };

  const MIN = 60000, HOUR = 60 * MIN, DAY = 24 * HOUR;
  const JST = 9 * HOUR;
  /** この時間より前に触れていたら、書いている途中とみなす（画面を覆わない） */
  const AWAY = 3 * MIN;
  /** 始まる前の知らせ：作品の一覧に出す・画面の下に出す */
  const AHEAD = 12 * HOUR, SOON = 10 * MIN;
  /** 裏の点検：開いてから、また、最後に触れてから、これだけたってから始める */
  const LATER_AFTER = 15000, LATER_IDLE = 8000;
  /** 直す所がなかった結果は、この間だけ作品の一覧に出す（直したもの・お願いは、閉じるまで） */
  const PLAIN_DAYS = 2;

  // 端末に残すもの（作品の題は入れない。題の入る結果は、NS.Store に入れて、ロックをかけていれば暗号化する）
  const KEY = 'tsuzuri.checkupKey';     // 済んだ週（その週の水曜の日付）
  const SKIP = 'tsuzuri.checkupSkip';   // 「先に使う」「あとで」を選んだ週
  const SEEN = 'tsuzuri.checkupSeen';   // 読んで閉じた結果（その点検の時刻）
  const REPORT = 'checkup';

  const UI = () => NS.UI, S = () => NS.Store, A = () => NS.App || {}, U = () => NS.Update, C = () => NS.Checkup;
  const M = { PLAN, visible: false, clock: () => Date.now() };
  const mono = () => performance.now();

  // ───── 時間 ─────
  const pad = (n) => String(n).padStart(2, '0');
  const inJapan = (ms) => new Date(ms + JST); // getUTC… で読むと、日本時間になる
  /** 日本時間の日付 'YYYY-MM-DD' */
  const dayOf = (ms) => { const d = inJapan(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
  const clockOf = (ms) => { const d = inJapan(ms); return `${d.getUTCHours()}:${pad(d.getUTCMinutes())}`; };
  /** いちばん近い、もう始まった回。{ key（水曜の日付）, from, to, next（次の回の始まり） } */
  function slot(ms) {
    const d = inJapan(ms);
    const [h, m] = PLAN.start.split(':').map(Number);
    const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - JST;
    let from = midnight + ((PLAN.day - d.getUTCDay() + 7) % 7) * DAY + h * HOUR + m * MIN;
    if (from > ms) from -= 7 * DAY;
    return { key: dayOf(from), from, to: from + PLAN.minutes * MIN, next: from + 7 * DAY };
  }
  const abroad = () => new Date().getTimezoneOffset() !== -540;
  /** 「4:00〜4:30」（日本の時間でない端末では「（日本時間）」を付ける） */
  const span = (from) => `${clockOf(from)}〜${clockOf(from + PLAN.minutes * MIN)}${abroad() ? '（日本時間）' : ''}`;
  const WEEK = '日月火水木金土';
  /** 「12月30日（水）」 */
  const dateOf = (ms) => { const d = inJapan(ms); return tf('{m}月{d}日（{w}）', { m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: tf(WEEK[d.getUTCDay()]) }); };
  /** 夢筆の版の日付 '2026-12-30' → 「12月30日」 */
  const verOf = (d) => { const m = /^\d+-(\d+)-(\d+)/.exec(String(d || '')); return m ? `${+m[1]}月${+m[2]}日` : '新しい方'; };
  /** 「きょう」「あした」、それより先は日付 */
  const nearDay = (ms, now) => (dayOf(ms) === dayOf(now) ? 'きょう' : dayOf(ms) === dayOf(now + DAY) ? 'あした' : dateOf(ms));

  const now = () => M.clock();
  const get = (k) => UI().lsGet(k, null);
  const isDone = (s) => get(KEY) === s.key;
  const isSkipped = (s) => get(SKIP) === s.key;
  /** 次に「メンテナンス中」の画面を出す回の始まり（いまがその時間で、まだ済んでいなければ、いまの回） */
  const coming = (t) => { const s = slot(t); return t < s.to && !isDone(s) && !isSkipped(s) ? s.from : s.next; };

  // ───── 使っているか（書いている途中に始めない） ─────
  let last = 0;        // 最後に触れた・打った時刻
  let composing = false;
  let started = 0;     // 夢筆を開いた時刻
  let works = 0;       // 作品の数（0 なら、知らせも点検もしない）
  let running = false;
  let ready = false;
  let troubles = 0;    // 思わぬ失敗の数（何度も続くときは、夢筆を開き直すまで試さない）
  const idle = (ms) => mono() - last >= ms;
  const BUSY = '#boot, #rescue, .lock-screen, .lock-cover, .modal-overlay, .pv-overlay, .popmenu, .popover, .tour-layer';
  /** 始めてもよいか（ダイアログ・練習・AI・地図の描きかけ などの途中ではない） */
  function free() {
    if (document.visibilityState !== 'visible' || composing) return false;
    if (S().vault && S().vault.locked) return false;
    if (document.querySelector(BUSY)) return false;
    if (NS.Tour && NS.Tour.isActive && NS.Tour.isActive()) return false;
    if (A().conflict || (A().busy && A().busy())) return false;
    return true;
  }

  // ───── 夢筆のファイルの点検（サービスワーカーに頼む：tools/sw.template.js の verify） ─────
  const worker = () => (typeof navigator !== 'undefined' && navigator.serviceWorker && navigator.serviceWorker.controller) || null;
  function files() {
    const w = worker();
    if (!w) return Promise.resolve(null);
    return new Promise((done) => {
      const ch = new MessageChannel();
      const t = setTimeout(() => done(null), 25000);
      ch.port1.onmessage = (e) => { clearTimeout(t); done(e.data && e.data.total ? e.data : null); };
      try { w.postMessage({ type: 'VERIFY' }, [ch.port2]); } catch (e) { clearTimeout(t); done(null); }
    });
  }

  /** 1つのタブだけで点検する（ほかのタブがしていれば null） */
  async function alone(fn) {
    const L = typeof navigator !== 'undefined' ? navigator.locks : null;
    let ran = false;
    const go = () => { ran = true; return fn(); };
    if (!L || typeof L.request !== 'function') return go();
    try { return await L.request('tsuzuri-maintenance', { ifAvailable: true }, (lock) => (lock ? go() : null)); } catch (e) {
      if (ran) throw e;
      return go(); // この仕組みを使えない所（ファイルを直接開いたとき など）
    }
  }

  /** 点検して、結果を残す。ロック中なら null（何もしない） */
  async function check(opts) {
    let rep;
    try { rep = await C().run(Object.assign({ files: worker() ? files : null }, opts)); } catch (e) {
      if (e && e.code === 'LOCKED') return null;
      console.error(e);
      rep = { v: 1, at: Date.now(), how: opts.how, works: 0, chars: 0, trash: 0, files: 0, fixed: [], todo: [{ c: 'stopped' }] };
    }
    rep.at = now();
    if (opts.fresh) rep.version = opts.fresh;
    known = rep;
    try { await S().set(REPORT, rep); } catch (e) { console.warn(e); }
    UI().lsSet(KEY, slot(now()).key);
    return rep;
  }
  /** 前の点検の結果（なければ null）。作品の一覧を描くときに待たせないように、開いたときに読んで覚えておく */
  let known = null;
  async function recall() {
    try { const r = await S().get(REPORT); known = r && typeof r === 'object' && Number.isFinite(+r.at) ? r : null; } catch (e) { known = null; }
  }
  const markSeen = (rep) => UI().lsSet(SEEN, rep.at);

  // ───── 「メンテナンス中」の画面 ─────
  const STEPS = {
    save: '書きかけを保存する',
    update: '新しい版があるか確かめる',
    works: '作品を1つずつ確かめる',
    files: '夢筆のファイルを確かめる',
  };
  let screen = null; // { el, close, set, … }
  /** 画面を出す。戻り値は、画面を動かす部品 */
  function open(names, s) {
    const { h, btn, icon } = UI();
    const under = [...document.body.children].filter((el) => el.id !== 'boot' && el.id !== 'toast' && !el.classList.contains('lock-cover'));
    // 読み込み画面が出ている間は、アプリ（#app）は読み込み画面が触れなくしてあるだけなので、閉じるときには触れるようにする
    const booting = !!document.getElementById('boot');
    const wasInert = under.map((el) => !!el.inert && !(booting && el.id === 'app'));
    under.forEach((el) => { el.classList.add('mt-under'); el.inert = true; });
    const back = document.activeElement;
    const rows = {};
    const title = h('h2', { id: 'mt-title', class: 'mt-title', tabindex: '-1' }, icon('wrench', 20), h('span', null, 'メンテナンス中'));
    const say = h('p', { class: 'visually-hidden', role: 'status' });
    const list = h('ol', { class: 'mt-steps' }, names.map((n) => (rows[n] = h('li', { class: 'mt-step', dataset: { step: n } },
      h('span', { class: 'mt-mark', 'aria-hidden': 'true' }), h('span', { class: 'mt-name' }, STEPS[n]), h('span', { class: 'mt-note' })))));
    const lead = h('p', { id: 'mt-lead', class: 'mt-lead' }, (names.includes('save') ? '書きかけは、保存しました。' : '') + '終わりしだい、すぐ開きます。');
    const body = h('div', { class: 'mt-body' }, list);
    const actions = h('div', { class: 'mt-actions' });
    const skip = btn('先に使う', { class: 'mt-skip', title: '画面を閉じて、すぐに使う（残りの点検は、裏で済ませます）' });
    actions.appendChild(skip);
    const el = h('div', { id: 'maintenance', class: 'mt-screen', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mt-title', 'aria-describedby': 'mt-lead' },
      h('div', { class: 'mt-card' },
        h('img', { class: 'mt-icon', src: iconSrc(), alt: '', width: 64, height: 64, decoding: 'async' }),
        title,
        h('p', { class: 'mt-time' }, icon('clock', 16), h('span', null, `毎週${WEEK[PLAN.day]}曜 ${span(s.from)}`)),
        lead, body, actions, say));
    document.body.appendChild(el);
    M.visible = true;
    const stopBack = UI().closeOnBack(el, () => leave());
    let gone = false;
    const scr = {
      el, left: false,
      /** 画面を閉じる。bySelf … ひとりでに閉じるとき（閉じる瞬間の指が、下の画面のボタンに当たらないように、少しの間は触れなくしておく） */
      close(bySelf) {
        if (gone) return;
        gone = true;
        stopBack();
        el.remove();
        under.forEach((x) => x.classList.remove('mt-under'));
        M.visible = false;
        screen = null;
        const free = () => {
          under.forEach((x, i) => { x.inert = wasInert[i]; });
          if (back && back !== document.body && back.isConnected && back.focus && !document.querySelector(BUSY)) { try { back.focus({ preventScroll: true }); } catch (e) { /* 戻せないだけ */ } }
        };
        if (bySelf) setTimeout(free, 400); else free();
      },
      get gone() { return gone; },
      /** いましていること・済んだこと */
      now(n, note) {
        Object.keys(rows).forEach((k) => rows[k].classList.toggle('is-now', k === n));
        if (rows[n]) { rows[n].querySelector('.mt-note').textContent = note || ''; if (!note) say.textContent = STEPS[n]; }
      },
      done(n, note) {
        const r = rows[n]; if (!r) return;
        r.classList.remove('is-now');
        r.classList.add('is-done');
        UI().clear(r.querySelector('.mt-mark'));
        r.querySelector('.mt-mark').appendChild(icon('check', 15));
        r.querySelector('.mt-note').textContent = note || '';
      },
      /** 終わった画面に変える。押すか、しばらくたつと閉じる */
      finish(rep) {
        if (gone) return Promise.resolve(false);
        const w = C().words(rep);
        title.lastChild.textContent = tf('メンテナンスが終わりました');
        title.replaceChild(icon('check', 20), title.firstChild);
        el.classList.add('is-over');
        lead.textContent = w.head + (/。$/.test(w.head) ? '' : '。');
        say.textContent = tf('メンテナンスが終わりました。') + lead.textContent;
        UI().append(body, [details(w, leave)]);
        UI().clear(actions);
        // 「先に使う」を押そうとした指が、入れ替わったボタンに当たらないように、少しの間は触れなくしておく
        const parts = [body, actions];
        parts.forEach((x) => { x.inert = true; });
        setTimeout(() => parts.forEach((x) => { x.inert = false; }), 500);
        return new Promise((done) => {
          let t = 0, ending = null;
          scr.end = (byHand) => {
            clearTimeout(t);
            if (!ending) ending = (async () => {
              if (byHand) markSeen(rep);
              refresh(rep, true); // 隠れているうちに、作品の一覧を合わせる（閉じたあとに、一覧がずれないように）
              scr.close(!byHand);
              done();
            })();
            return ending;
          };
          actions.appendChild(btn('夢筆を使う', { primary: true, class: 'mt-go', onClick: () => scr.end(true) }));
          // 直したもの・お願いがなければ、しばらくして自分で開く（結果は、作品の一覧に残る）
          if (!w.todo.length && !w.fixed.length) t = setTimeout(() => scr.end(false), 8000);
          title.focus({ preventScroll: true });
        });
      },
    };
    async function leave() {
      if (scr.end) { await scr.end(true); return; }
      scr.left = true;
      UI().lsSet(SKIP, s.key);
      scr.close();
      UI().toast('残りの点検は、裏で済ませます');
    }
    skip.addEventListener('click', () => leave());
    title.focus({ preventScroll: true });
    return scr;
  }
  // 読み込み画面のアイコンと同じもの（読み込み画面は、開き終えると外れるので、先に覚えておく）
  const bootIcon = typeof document !== 'undefined' ? document.querySelector('.boot-icon') : null;
  const iconSrc = () => (bootIcon && bootIcon.getAttribute('src')) || 'icons/icon-192.png';

  /** 次の段へ進む前に、読めるだけの間をあける（速い端末でも、何をしたかが分かるように） */
  const hold = (from, ms) => new Promise((r) => setTimeout(r, Math.max(0, ms - (mono() - from))));

  /** 新しい版を確かめて、あれば入れて開き直す。戻り値は、段の右に書く言葉 */
  async function takeUpdate(scr) {
    const up = U();
    const race = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((r) => setTimeout(r, ms))]);
    const justNow = up.state === 'latest' && Date.now() - (up.checkedAt || 0) < MIN;
    if (!justNow && up.state !== 'ready' && up.state !== 'downloading') await race(up.check(), 10000);
    if (up.state === 'downloading') {
      let off = () => {};
      await race(new Promise((done) => {
        off = up.on((u) => {
          if (u.state === 'downloading') { if (u.progress && u.progress.total) scr.now('update', `${u.progress.done} / ${u.progress.total}`); } else done();
        });
      }), 60000);
      off();
    }
    if (scr.left) return '';
    if (up.state === 'ready') {
      // ロックを外して使っているときは、開き直さない（開き直すと、パスワードをもう一度聞くことになる）。次に開いたときに入る
      if (S().vault && S().vault.unlocked) return '次に開いたときに入ります';
      if (await up.takeNow()) {
        // うまくいけば、ここで開き直しになる（開き直したあと、点検の続きから始まる）。だめだったら、点検だけ済ませる
        let off = () => {};
        await race(new Promise((done) => { off = up.on((u) => { if (u.state !== 'applying') done(); }); }), 15000);
        off();
      }
      return 'いまは入れられませんでした';
    }
    return up.state === 'latest' || up.state === 'idle' ? '最新です' : '確かめられませんでした';
  }

  /** 決まった時間のメンテナンス（画面を出して進める）。launch … 開いたところで始める、shown() … 画面を出したら呼ぶ */
  async function begin(launch, shown) {
    if (running) return;
    running = true;
    hideBar();
    try {
      await alone(async () => {
        const s = slot(now());
        if (isDone(s)) return; // ほかのタブで済んだ
        // 書きかけを先に保存する。保存できないときは、始めない
        if (A().project && A().saveState !== undefined && A().saveState !== 'saved') {
          try { await A().saveNow(); } catch (e) { console.warn(e); }
          if (A().saveState !== 'saved') return;
        }
        const up = U();
        const names = [launch ? null : 'save', up && up.supported && worker() ? 'update' : null, 'works', worker() ? 'files' : null].filter(Boolean);
        const scr = screen = open(names, s);
        if (shown) shown();
        // 読み込み画面が消えてから進める（隠れている間に、終わってしまわないように）
        for (let i = 0; launch && i < 60 && document.getElementById('boot'); i++) await new Promise((r) => setTimeout(r, 60));
        let t = mono();
        scr.done('save');
        await hold(t, launch ? 0 : 450);
        if (names.includes('update')) {
          t = mono();
          // 開いたところなら、いま確かめたばかり（js/update.js の atLaunch）
          if (up.fresh) scr.done('update', `${verOf(up.fresh.date)}の版を入れました`);
          else {
            scr.now('update');
            const note = await takeUpdate(scr);
            await hold(t, 500);
            scr.done('update', note);
          }
        }
        let rest = 'works';
        t = mono();
        if (!scr.gone) scr.now('works');
        const rep = await check({
          how: 'window',
          fresh: up && up.fresh ? up.fresh.date : '',
          rest: () => (scr.gone ? quietly() : UI().afterPaint()),
          onStep: async (n, i, all) => {
            if (scr.gone) return;
            if (n === 'works') scr.now('works', all > 1 ? `${i + 1} / ${all}` : '');
            else if ((n === 'files' || n === 'done') && rest === 'works') { rest = 'files'; await hold(t, 600); t = mono(); scr.done('works'); if (names.includes('files')) scr.now('files'); }
          },
        });
        if (!rep) { scr.close(); return; }
        if (!scr.gone) {
          await hold(t, names.includes('files') ? 600 : 0);
          scr.done('works', `${rep.works}作`);
          scr.done('files', rep.files ? `${rep.files}個` : '確かめられませんでした');
          await hold(t, 900);
        }
        if (scr.gone) tell(rep); else await scr.finish(rep);
      });
    } catch (e) { console.error(e); troubles++; if (screen) screen.close(); } finally { running = false; }
  }

  // ───── あとからの点検（決まった時間に開いていなかったとき） ─────
  /** 書いている間は待ち、手の空いたところで進む */
  function quietly() {
    return new Promise((r) => {
      const go = () => {
        if (!idle(3000)) { setTimeout(go, 1000); return; }
        if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => r(), { timeout: 2000 }); else setTimeout(r, 60);
      };
      go();
    });
  }
  async function later() {
    if (running) return;
    running = true;
    try {
      await alone(async () => {
        if (isDone(slot(now()))) return;
        const rep = await check({ how: 'later', rest: quietly });
        if (rep) tell(rep);
      });
    } catch (e) { console.error(e); troubles++; } finally { running = false; }
  }
  /** 作品の一覧を、点検の結果に合わせる。直したものがあれば、一覧ごと描き直す（触っている途中なら、次に開いたとき） */
  function refresh(rep, covered) {
    if (rep.fixed.length && A().route === 'home' && A().refreshHome && (covered || idle(1500))) A().refreshHome(); else redraw(covered);
  }
  /** 結果を、下に短く知らせる（作品の一覧にも残る） */
  function tell(rep) {
    refresh(rep);
    UI().toast((rep.how === 'window' ? 'メンテナンス' : '今週の点検') + 'が終わりました。' + C().words(rep).head, '', { label: 'くわしく', onClick: () => show(rep) });
  }
  /**
   * 作品の一覧の帯を、いまの結果に合わせる。何も出ていない所には足さない（作品の一覧が下へずれて、押し間違えるため。
   * 次に作品の一覧を開いたときに出る）。covered … 「メンテナンス中」の画面で隠れているときは、足してもよい
   */
  const redraw = (covered) => document.querySelectorAll('.mt-strip-box').forEach((box) => { if (covered || box.firstChild) fill(box); });

  // ───── 結果 ─────
  // お願いのボタン（js/checkup.js の TODO に書いてある行き先）
  const GO = {
    backup: ['すべての作品をバックアップ', 'save', () => A().exportAll()],
    restore: ['バックアップから読み込む', 'upload', () => A().importBackup()],
    howto: ['バックアップの説明', 'info', () => NS.BackupGuide && NS.BackupGuide.open()],
    data: ['設定の「データ」を開く', 'sliders', () => A().openSettings('data')],
  };
  /** 直したもの・お願いの一覧。なければ null */
  function details(w, leave) {
    const { h, btn } = UI();
    if (!w.fixed.length && !w.todo.length) return null;
    const used = new Set(); // 同じボタンを、何度も並べない
    return h('div', { class: 'mt-result' },
      w.fixed.length ? h('section', null, h('h3', null, '直したもの'), h('ul', { class: 'mt-list' }, w.fixed.map((t) => h('li', null, t)))) : null,
      w.todo.length ? h('section', null, h('h3', null, 'お願い'), h('ul', { class: 'mt-list is-todo' }, w.todo.map((t) => {
        const go = t.go.filter((g) => GO[g] && !used.has(g));
        go.forEach((g) => used.add(g));
        return h('li', null, t.text, go.length ? h('div', { class: 'row wrap' }, go.map((g) => btn(GO[g][0], { icon: GO[g][1], small: true, class: 'mt-do', onClick: async () => { await leave(); GO[g][2](); } }))) : null);
      }))) : null);
  }
  /** 点検の結果を、くわしく見せる */
  function show(rep) {
    const { h } = UI();
    const w = C().words(rep);
    const how = { window: 'メンテナンスの時間に', later: '開いたあとに', hand: '「今すぐ点検する」で' }[rep.how] || '';
    const seen = [`作品 ${rep.works}つ（${UI().fmtNum(rep.chars || 0)}字）`, rep.trash ? `ごみ箱の作品 ${rep.trash}つ` : '', rep.files ? `夢筆のファイル ${rep.files}個` : ''].filter(Boolean).join('、');
    let close = () => {};
    const body = h('div', { class: 'mt-report stack', tabindex: '-1', dataset: { focus: 'top' } },
      h('p', { class: 'mt-head' + (w.todo.length ? ' is-todo' : '') }, UI().icon(w.todo.length ? 'info' : 'check', 18), h('strong', null, w.head)),
      details(w, () => close()),
      h('p', { class: 'small mt-when' }, `${dateOf(rep.at)} ${clockOf(rep.at)}に、${how}点検しました。確かめたもの：${seen}。${rep.version ? `${verOf(rep.version)}の版も入れました。` : ''}`));
    close = UI().modal({
      title: '水曜の点検の結果', body, light: true,
      actions: [w.todo.some((t) => t.go.includes('backup')) ? null : { label: GO.backup[0], ghost: true, onClick: () => { GO.backup[2](); } }, { label: '閉じる', primary: true }].filter(Boolean),
    });
    markSeen(rep);
    redraw();
  }
  /** 作品を開こうとして、読めなかったとき：何が起きていて、何ができるか（点検の結果と、同じ言葉・同じボタン）。why は js/store.js の trouble か 'gone' */
  function cannot(title, why) {
    const { h, btn } = UI();
    const t = C().words({ fixed: [], todo: [{ c: { lost: 'unread', sealed: 'unread', gone: 'gone' }[why] || 'unread-now', t: title }] }).todo[0];
    const close = UI().modal({
      title: '作品を読めませんでした', light: true,
      body: h('div', { class: 'stack mt-report', tabindex: '-1', dataset: { focus: 'top' } },
        h('p', null, t.text),
        works > 1 ? h('p', null, 'ほかの作品は、いままでどおり使えます。') : null,
        h('div', { class: 'row wrap' }, t.go.filter((g) => GO[g]).map((g) => btn(GO[g][0], { icon: GO[g][1], small: true, class: 'mt-do', onClick: () => { close(); GO[g][2](); } })))),
      actions: [{ label: '閉じる', primary: true }],
    });
  }
  /** メンテナンスの説明（始まる前の知らせを押したとき） */
  function about() {
    const { h } = UI();
    const t = now(), s = slot(t), next = coming(t);
    UI().modal({
      title: '水曜のメンテナンス', light: true,
      body: h('div', { class: 'stack mt-report', tabindex: '-1', dataset: { focus: 'top' } },
        h('p', null, tf('毎週{day}曜の {span} に、夢筆を点検します。次は{when}{date}です。', { day: tf(WEEK[PLAN.day]), span: span(s.from), when: nearDay(next, t) === dateOf(next) ? '' : nearDay(next, t) + '、', date: dateOf(next) })),
        h('ul', { class: 'mt-list' }, WHAT().map((t) => h('li', null, t))),
        h('p', { class: 'small mt-when' }, 'その時間に開いていると「メンテナンス中」の画面が出ます。数秒で終わり、「先に使う」でいつでも閉じられます。開いていなかったときは、次に開いたときに裏で点検します。')),
      actions: [{ label: '閉じる', primary: true }],
    });
  }
  const WHAT = () => [
    '作品を1つずつ読み、一覧から抜けた作品などを直します。作品や書いた文章は、消したり書き換えたりしません。',
    worker() ? '夢筆のファイルがこわれていれば、取り直します。新しい版があれば、入れます。' : null,
    'しばらくバックアップしていない作品があれば、知らせます。',
  ].filter(Boolean);

  // ───── 作品の一覧の帯 ─────
  /** 作品の一覧（ホーム）のいちばん上に置く入れ物。中身は、時間と結果に合わせて入れ替わる */
  M.strip = function () { const box = UI().h('div', { class: 'mt-strip-box' }); fill(box); return box; };
  /** 作品の数（作品の一覧を描くたびに知らせてもらう） */
  M.count = function (n) { works = n; };
  function fill(box) {
    const { h, btn, icon } = UI();
    const t = now();
    const s = slot(t);
    const from = coming(t);
    const rep = known;
    UI().clear(box);
    if (!works) return;
    if (from === s.from || from - t <= AHEAD) {
      box.appendChild(h('div', { class: 'mt-strip' }, h('button', { type: 'button', class: 'mt-strip-main', onclick: about },
        icon('wrench', 18), h('span', null, h('strong', null, '水曜のメンテナンス'), h('span', { class: 'mt-strip-text' }, `${nearDay(from, t)} ${span(from)}`)), icon('right', 16))));
      return;
    }
    if (!rep || get(SEEN) === rep.at) return;
    const w = C().words(rep);
    if (!w.fixed.length && !w.todo.length && t - rep.at > PLAIN_DAYS * DAY) return;
    if (t - rep.at > 8 * DAY) return;
    box.appendChild(h('div', { class: 'mt-strip' + (w.todo.length ? ' is-todo' : '') },
      h('button', { type: 'button', class: 'mt-strip-main', onclick: () => show(rep) },
        icon(w.todo.length ? 'info' : 'check', 18), h('span', null, h('strong', null, '水曜の点検'), h('span', { class: 'mt-strip-text' }, w.head)), icon('right', 16)),
      btn('', { icon: 'x', ghost: true, small: true, class: 'mt-strip-x', title: 'この知らせを閉じる', onClick: () => { markSeen(rep); redraw(); } })));
  }

  // ───── 画面の下の知らせ（開いて使っているとき） ─────
  let bar = null, barMode = '', soonClosed = '', hid = null;
  function hideBar() {
    if (!bar) return;
    bar.remove(); bar = null; barMode = '';
    if (hid) { hid.hidden = false; hid = null; } // 「新しい版があります」を、元に戻す
  }
  function showBar(mode, from) {
    if (barMode === mode) return;
    if (document.querySelector(BUSY) || (NS.Keyboard && NS.Keyboard.isUp && NS.Keyboard.isUp())) return; // 打っている間・ダイアログの間は、出さない
    hideBar();
    const { h, btn, icon } = UI();
    const s = slot(now());
    // 「新しい版があります」と重ならないように、その間は隠す（新しい版も、メンテナンスで入る）
    hid = document.querySelector('.update-bar:not([hidden])');
    if (hid) hid.hidden = true;
    barMode = mode;
    bar = h('div', { class: 'update-bar mt-bar is-' + mode, role: 'status' }, icon('wrench', 18),
      mode === 'soon' ? [h('span', { class: 'update-bar-text' }, `${clockOf(from)}から、水曜のメンテナンスです（数秒で終わります）`),
        btn('', { icon: 'x', small: true, ghost: true, title: '閉じる', onClick: () => { soonClosed = dayOf(from); hideBar(); } })]
        : [h('span', { class: 'update-bar-text' }, '水曜のメンテナンスの時間です（数秒で終わります）'),
          btn('始める', { small: true, primary: true, onClick: () => { if (free()) begin(false); else UI().toast('いまの作業が終わってから、もう一度押してください'); } }),
          btn('あとで', { small: true, ghost: true, title: '画面は出さずに、手の空いたときに裏で点検します', onClick: () => { UI().lsSet(SKIP, s.key); hideBar(); redraw(); } })]);
    document.body.appendChild(bar);
  }

  // ───── 見はり ─────
  function tick() {
    if (!ready || running || !works || troubles > 2 || document.visibilityState !== 'visible') return;
    const t = now();
    const s = slot(t);
    const done = isDone(s), inside = t < s.to, skipped = isSkipped(s);
    if (!done && inside && !skipped) {
      if (!idle(AWAY)) showBar('now'); else if (free()) begin(false);
      return;
    }
    if (s.next - t <= SOON && soonClosed !== dayOf(s.next)) showBar('soon', s.next); else hideBar();
    if (!done && mono() - started > LATER_AFTER && idle(LATER_IDLE) && free()) later();
  }

  /** 開いたとき、最初の画面を描いたら呼ぶ（読み込み画面・ロックの画面で隠れているうちに）：前の結果を読み、作品の一覧の帯を合わせる */
  M.prepare = async function () {
    works = (await S().listProjects()).length;
    await recall();
    redraw(true);
  };
  /**
   * そのあと、画面を見せるところで呼ぶ：決まった時間なら「メンテナンス中」の画面から始める。
   * first … はじめて開いた（案内を出す）ところ
   */
  M.atLaunch = async function (first) {
    if (ready) return;
    // 作品がまだない端末では、今週の分は済んだことにする（確かめるものがない）
    if (!works && get(KEY) == null) UI().lsSet(KEY, slot(now()).key);
    started = mono();
    last = started - (first ? 0 : AWAY); // 開いたところは、まだ書いていない
    ready = true;
    const touched = () => { last = mono(); };
    ['pointerdown', 'keydown', 'input', 'wheel', 'touchmove'].forEach((k) => window.addEventListener(k, touched, { capture: true, passive: true }));
    document.addEventListener('compositionstart', () => { composing = true; }, true);
    document.addEventListener('compositionend', () => { composing = false; touched(); }, true);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(tick, 800); });
    // ほかのタブで点検が済んだ・結果を閉じた
    window.addEventListener('storage', (e) => { if (e.key === KEY || e.key === SEEN) recall().then(() => redraw()); });
    setInterval(tick, 5000);
    const s = slot(now());
    if (first || !works || isDone(s) || isSkipped(s) || now() >= s.to || (NS.Tour && NS.Tour.isActive && NS.Tour.isActive())) return;
    // 読み込み画面が消える前に、画面を出しておく（書く画面を、ちらっと見せない）
    await Promise.race([new Promise((shown) => { begin(true, shown).then(shown); }), new Promise((r) => setTimeout(r, 1000))]);
  };
  // ───── 設定の「データ」 ─────
  M.section = function () {
    const { h, btn } = UI();
    const s = slot(now());
    const state = h('p', { class: 'small', role: 'status' });
    const acts = h('div', { class: 'row wrap' });
    let busy = false;
    const draw = () => {
      const rep = known;
      UI().clear(acts);
      UI().append(acts, [
        btn('今すぐ点検する', { icon: 'wrench', class: 'mt-now', onClick: run }),
        rep ? btn('前の結果を見る', { ghost: true, class: 'mt-prev', onClick: () => show(rep) }) : null,
      ]);
      state.textContent = rep ? tf('前の点検：{d} {t}。{head}', { d: dateOf(rep.at), t: clockOf(rep.at), head: C().words(rep).head }) : tf('まだ点検していません。');
    };
    async function run() {
      if (busy) return;
      if (running) { state.textContent = tf('いま裏で点検しています。少し待ってから、もう一度押してください。'); return; }
      busy = running = true;
      acts.querySelectorAll('button').forEach((b) => { b.disabled = true; });
      state.textContent = tf('点検しています…');
      let rep = null;
      try {
        if (A().project && A().saveNow) await A().saveNow();
        rep = await alone(() => check({ how: 'hand', rest: () => UI().afterPaint(), onStep: (n, i, all) => { state.textContent = n === 'works' && all > 1 ? `作品を確かめています（${i + 1} / ${all}）` : n === 'files' ? '夢筆のファイルを確かめています…' : '点検しています…'; } }));
      } catch (e) { console.error(e); } finally { busy = running = false; }
      draw();
      if (rep) refresh(rep, true);
      if (rep) show(rep); else state.textContent = tf('いまは点検できませんでした。少し待ってから、もう一度押してください。');
    }
    draw();
    return h('div', { class: 'stack-sm mt-section' },
      h('h3', { class: 'form-section' }, '水曜のメンテナンス'),
      h('p', { class: 'small' }, `毎週${WEEK[PLAN.day]}曜の ${span(s.from)} に、夢筆を点検します。`),
      h('ul', { class: 'small mt-list' }, WHAT().map((t) => h('li', null, t))),
      state, acts);
  };

  Object.assign(M, { slot, span, dateOf, nearDay, coming, free, tick, begin, later, show, about, cannot, last: () => known, KEY, SKIP, SEEN });
  NS.Maintenance = M;
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
