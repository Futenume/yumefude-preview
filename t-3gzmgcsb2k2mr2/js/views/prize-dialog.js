if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 「新人賞に応募する」の画面（賞の決まりと計算は js/prizes.js）
 * 本人の要望（2026-12-23）：「あと、ここから芥川や出版社、そういう所へ送る機能も追加してくれませんか？」→「その形でお願い」
 *
 * ・一覧（締切の近い順・この作品の長さに合うか）→ 賞を選ぶ → 1 決まりを確かめる → 2 その賞の形のファイルを作る → 3 公式ページから、自分で送る
 * ・夢筆からは、どこにも送らない。この画面は通信もしない（公式ページは、押したときだけ、新しいタブで開く）
 * ・本名や住所は、作るファイルに入れるだけ。保存しない（この画面を閉じると、消える）
 * ・あらすじは、賞によって長さが違うので、賞ごとに直したものを作品といっしょに残す（作品のあらすじは、書きかえない）
 * ・賞の画面は、一覧の上に重ねて出す。閉じる・戻るボタンで、一覧の押した所へ戻る
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, icon, btn, clear, toast, fmtNum } = UI;
  const P = NS.Prizes;

  const NOT_FOUND = '見つかりませんでした。公式ページで確かめてください。';
  const PREF = 'tsuzuri.prizePref'; // 前に選んだジャンル
  const OLD = 90; // 確かめた日から、これより日がたっていたら、強く書く

  const newTab = () => h('span', { class: 'visually-hidden' }, '（新しいタブで開きます）');
  const link = (label, href) => h('a', { class: 'prize-link', href, target: '_blank', rel: 'noopener noreferrer' }, label, icon('external', 13), newTab());
  const official = (z, primary) => h('a', { class: 'btn prize-official' + (primary ? ' btn-primary' : ''), href: z.url, target: '_blank', rel: 'noopener noreferrer' }, '公式ページを開く', icon('external', 14), newTab());
  const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
  const more = (title, cls, ...kids) => h('details', { class: 'prize-more' + (cls ? ' ' + cls : '') }, h('summary', null, title), h('div', { class: 'prize-more-in' }, kids));

  /** 書きかけの本文を、作品に入れてから使う（ほかの書き出しの画面と同じ） */
  function sync() {
    const W = NS.Views.write;
    const cur = W && W.chapter && W.chapter();
    if (!cur) return;
    const text = W.getText();
    if (text !== cur.body) { cur.body = text; NS.App.touch(); }
  }

  // ───── 長さのことば ─────
  /** この作品の長さと、賞の決まり。{ kind, text }　比べられないときは null */
  function verdict(z, m) {
    if (!m || !m.chars) return null;
    if (z.free) return { kind: 'ok', text: '長さの決まりはありません' };
    const f = P.fit(z, m);
    if (!f) return null;
    const now = `いま${fmtNum(f.n)}${f.unit}`;
    if (f.kind === 'ok') return { kind: 'ok', text: `長さは合っています（${now}）` };
    if (f.kind === 'short') return { kind: 'short', text: `あと${fmtNum(f.diff)}${f.unit}足りません（${now}）` };
    return { kind: 'long', text: `${fmtNum(f.diff)}${f.unit}多いです（${now}）` };
  }
  const fitTag = (v) => h('span', { class: 'prize-fit is-' + v.kind }, icon(v.kind === 'ok' ? 'check' : v.kind === 'short' ? 'pen' : 'minus', 14), h('span', null, v.text));

  /** いつまでに送るか（一覧と、賞の画面の頭） */
  function whenLine(st) {
    const b = (text, near) => h('b', { class: 'prize-left' + (near ? ' is-near' : '') }, text);
    const day = (name, d, end) => h('span', { class: 'prize-date' }, `${name}：${P.dateText(d)}${end || ''}`);
    if (st.kind === 'always') return ['いつでも応募できます'];
    if (st.kind === 'unknown') return ['次の締切はまだ見つかりません'];
    if (st.kind === 'over') return [day('前の締切', st.due)];
    if (st.kind === 'soon') return [day('受付', st.open, 'から'), ' ', b(`始まるまで${st.days}日`)];
    return [day('締切', st.due), ' ', b(st.days === 0 ? '今日まで' : `あと${fmtNum(st.days)}日`, st.days <= 14)];
  }
  /** 締切の欄に書く文（時刻や「消印」まで） */
  function dueText(st) {
    if (st.kind === 'always') return '締切はありません。いつでも応募できます。';
    if (st.kind === 'unknown') return '次の締切はまだ見つかりません。公式ページで確かめてください。';
    if (st.kind === 'over') return `${st.round ? st.round + 'は、' : ''}${P.dateText(st.due)}で終わりました。次の回の決まりは、公式ページで確かめてください。`;
    const till = P.dateText(st.due) + (st.time ? ' ' + st.time : '') + (/まで|消印|必着/.test(st.time || '') ? '' : 'まで');
    return st.kind === 'soon' ? `${P.dateText(st.open)}から、${till}です。` : `${till}です。`;
  }

  // ───── 一覧 ─────
  /** opts … { id: 賞の名前 }（その賞を、すぐに出す） */
  function open(opts) {
    opts = opts || {};
    const p = NS.App.project || null;
    if (p) sync();
    const today = UI.today();
    const pref = UI.lsGet(PREF, {}) || {};
    let genre = P.GENRES.some(([id]) => id === pref.genre) ? pref.genre : '';
    let only = ''; // 応募する話（'' は全話）
    let fits = false; // この長さに合う賞だけを出す
    // この画面を開いている間だけ、覚えておくもの（保存しない）。賞をいくつか見比べるときに、入れ直さなくてよいように
    const memo = { title: '', pen: NS.PenName.of(p), fill: {}, ruby: 'auto', indent: null, tight: false, titles: true, breaks: false };

    const chapters = () => (only ? p.chapters.filter((c) => c.id === only) : p.chapters);
    /** 長さ。ルビを（ ）で書く形と、書かない形の2つ */
    let sizes = {};
    function sizeFor(z) {
      if (!p) return null;
      const ruby = P.rubyOf(z, 'auto', (z.make || 'docx').split(' ')[0]) === 'paren' ? 'paren' : 'drop';
      return sizes[ruby] || (sizes[ruby] = P.measure(P.tidy(chapters(), { indent: P.needsIndent(chapters()) }), { titles: !only, ruby }));
    }

    const groups = h('div', { class: 'prize-groups' });
    const lenNow = h('p', { class: 'prize-now' });
    const say = h('p', { class: 'visually-hidden', role: 'status' });

    function row({ z, st }) {
      const v = verdict(z, sizeFor(z));
      const len = z.free ? '' : P.lenText(z);
      return h('li', null, h('button', { type: 'button', class: 'prize-item', dataset: { id: z.id, kind: st.kind }, onclick: () => detail(z, st) },
        h('span', { class: 'prize-item-in' },
          h('span', { class: 'prize-name' }, z.name, st.round ? h('span', { class: 'prize-round' }, st.round) : null),
          h('span', { class: 'prize-when' }, whenLine(st)),
          len || z.what ? h('span', { class: 'prize-len' }, [z.what, len].filter(Boolean).join('。')) : null,
          v ? fitTag(v) : null),
        icon('right', 16)));
    }
    const listOf = (rows) => h('ul', { class: 'prize-list' }, rows.map(row));

    function renderSize() {
      clear(lenNow);
      if (!p) return;
      const m = P.measure(chapters(), { titles: false });
      lenNow.append(m.chars ? `いまの長さ：${fmtNum(m.chars)}字（400字詰めの原稿用紙で、${fmtNum(m.pages(20, 20))}枚）` : 'まだ本文がありません。書いてから開くと、長さが合う賞が分かります。');
    }
    function render() {
      clear(groups);
      let rows = P.sorted(today, genre);
      if (fits) rows = rows.filter(({ z }) => { const v = verdict(z, sizeFor(z)); return v && v.kind === 'ok'; });
      const now = rows.filter((x) => x.st.kind === 'open' || x.st.kind === 'always');
      const soon = rows.filter((x) => x.st.kind === 'soon');
      const rest = rows.filter((x) => x.st.kind === 'unknown' || x.st.kind === 'over');
      const block = (title, list) => h('section', { class: 'prize-group' }, h('h3', null, `${title}（${list.length}）`), listOf(list));
      if (now.length) groups.appendChild(block('いま応募できる賞', now));
      if (soon.length) groups.appendChild(block('これから受付が始まる賞', soon));
      if (rest.length) {
        groups.appendChild(more(`次の回を待つ賞（${rest.length}）`, 'prize-rest',
          h('p', null, '前の回が終わった賞と、次の締切がまだ分からない賞です。前の回の決まりを見て、先に準備できます。'), listOf(rest)));
        if (!now.length && !soon.length) groups.lastChild.open = true;
      }
      if (!rows.length) groups.appendChild(h('p', { class: 'prize-none' }, fits ? 'いまの長さに合う賞は、この中にはありません。「この長さに合う賞だけ」を外すと、全部見られます。' : 'このジャンルの賞は、まだのせていません。'));
      say.textContent = NS.UI.tf('いま応募できる賞が{a}、これから始まる賞が{b}あります。', { a: now.length, b: soon.length });
    }

    const genreSel = h('select', { class: 'input', 'aria-label': 'ジャンル', onchange: (e) => { genre = e.target.value; UI.lsSet(PREF, { genre }); render(); } },
      h('option', { value: '' }, `すべて（${P.LIST.length}）`),
      P.GENRES.map(([id, name]) => h('option', { value: id, selected: genre === id }, `${name}（${P.LIST.filter((z) => z.g.split(' ').includes(id)).length}）`)));
    const fitBox = p ? h('label', { class: 'check prize-only' }, h('input', { type: 'checkbox', onchange: (e) => { fits = e.target.checked; render(); } }), 'この長さに合う賞だけ') : null;
    const target = p && p.chapters.length > 1 ? h('select', { class: 'input', 'aria-label': '応募する話', onchange: (e) => { only = e.target.value; sizes = {}; memo.title = ''; memo.indent = null; renderSize(); render(); } },
      h('option', { value: '' }, `全話（${p.chapters.length}話）`), p.chapters.map((c, i) => h('option', { value: c.id }, `${i + 1}. ${c.title || '無題'}だけ`))) : null;

    const age = days(P.CHECKED, today);
    const checked = P.dateText(P.CHECKED).replace(/（.）/, '');
    const fresh = h('p', { class: 'prize-fresh' + (age > OLD ? ' is-old' : '') }, icon('info', 16), h('span', null,
      UI.tf('{when}に確かめた決まりです。', { when: checked }),
      age > OLD ? h('b', null, `それから${Math.floor(age / 30)}か月たっているので、変わっているかもしれません。`) : '',
      '送る前に公式ページでも確かめてください。'));

    const body = h('div', { class: 'prize' },
      h('div', { class: 'prize-lead', tabindex: '-1', 'data-focus': 'top' },
        h('p', null, p ? '賞を選ぶと、決まりを見て、この作品をその賞の形のファイルにできます。' : '賞を選ぶと、決まりと公式ページが分かります。作品を開いてから使うと、その賞の形のファイルも作れます。'),
        h('p', null, h('b', null, '送るのは賞の公式ページから、自分で行います。'), '夢筆からはどこにも送りません。')),
      p ? h('div', { class: 'prize-work' }, h('p', { class: 'prize-title' }, `『${p.title}』`), target, lenNow) : null,
      h('div', { class: 'prize-filters' }, UI.field('ジャンル', genreSel), fitBox),
      more('芥川賞・直木賞には応募できる？', 'prize-famous',
        h('p', null, h('b', null, '応募はできません。'), '雑誌や本で発表された作品の中から、選ばれる賞です。芥川賞は雑誌にのった純文学から、直木賞は本になったエンタメ小説から選ばれます。'),
        h('p', null, 'めざすときは、文芸誌の新人賞に応募する道があります。文學界新人賞を受けて雑誌にのった『ハンチバック』は、第169回の芥川賞に選ばれました。'),
        h('div', { class: 'row wrap' },
          btn('純文学・文芸の賞を見る', { small: true, icon: 'right', class: 'prize-lit', onClick: (e) => { genre = genreSel.value = 'lit'; UI.lsSet(PREF, { genre }); render(); e.currentTarget.closest('details').open = false; groups.scrollIntoView({ block: 'start' }); } }),
          link('日本文学振興会の説明', P.NOT_OPEN.url), link('『ハンチバック』の受賞の知らせ', 'https://books.bunshun.jp/articles/-/8146'))),
      fresh, say, groups,
      h('p', { class: 'prize-other' }, 'ここにのせていない賞も、たくさんあります。ほかの賞は、', link('koubo（公募ガイド社）', 'https://koubo.jp/'), 'などで探せます。'));

    let redraw = false; // 閉じたあとに、裏の画面を書き直すか
    UI.modal({
      title: '新人賞に応募する', wide: true, body, actions: [{ label: '閉じる', ghost: true }],
      onClose: () => {
        if (!redraw) return;
        if (NS.App.route === 'write') { if (NS.Views.write.refreshStatus) NS.Views.write.refreshStatus(); } else NS.App.navigate(NS.App.route, NS.App.params);
      },
    });
    renderSize();
    render();

    // ───── 1つの賞 ─────
    function detail(z, st) {
      const make = z.make ? z.make.split(' ') : [];
      const send = z.send.split(' ');
      const sites = send.filter((s) => P.SITES[s]);
      const S = z.syn || null;
      const has = !!p && P.measure(chapters(), { titles: false }).chars > 0;
      const step = (n, title, ...kids) => h('section', { class: 'prize-step', dataset: { step: n } }, h('h3', null, h('span', { class: 'prize-no' }, String(n)), title), kids);
      const fitLine = h('div', { class: 'prize-fitline' });

      const ways = send.filter((s) => s !== 'post').map((s) => (s === 'web' ? '公式ページの応募フォーム' : P.SITES[s].name)).join('か、');
      const facts = [];
      const fact = (name, ...kids) => facts.push(h('dt', null, name), h('dd', null, kids));
      fact('締切', dueText(st));
      if (z.what) fact('作品', z.what);
      fact('長さ', [P.lenText(z) ? P.lenText(z) + 'です。' : '', z.also || ''].join('') || NOT_FOUND);
      if (make.length && !z.form) fact('1ページの形', '字数と行数の決まりは、見つかりませんでした。40字×30行にします。');
      else if (z.form && z.len && z.len.u !== 'page') fact('1ページの形', `${z.form[0]}字×${z.form[1]}行です。`);
      if (S) fact('あらすじ', [P.synText(z) ? P.synText(z) + (S.end ? '。' : 'です。') : '', S.say || '', { file: '別のファイルにします。', form: '応募フォームの欄に入れます。', tpl: '公式ページの用紙に書きます。', paper: '別の紙に印刷します。' }[S.at] || ''].join(''));
      fact('送り方', !ways ? '郵送します。' : send.includes('post') ? `${ways}から送るか、郵送します。` : `${ways}から送ります。`);
      if (send.includes('web')) fact('受け付けるファイル', z.accept ? z.accept + 'です。' : NOT_FOUND);
      if (z.ruby) fact('ルビ', z.ruby === 'aozora' ? '青空文庫の形で書きます（｜漢字《かんじ》）。' : '造語や、特別な読みだけを、（ ）で書きます。');
      fact('ネットや同人誌にのせた作品', z.pre || NOT_FOUND);
      fact('AI を使った作品', z.ai || NOT_FOUND);
      if (z.notes && z.notes.length) fact('そのほか', h('ul', null, z.notes.map((t) => h('li', null, t))));

      const one = step(1, '公式ページで決まりを確かめる',
        h('p', null, UI.tf('{when}に確かめた決まりです。変わることがあるので、公式ページで、もう一度見てください。', { when: checked })),
        h('div', { class: 'row wrap prize-links' }, official(z), (z.more || []).map(([label, url]) => link(label, url))),
        h('dl', { class: 'prize-facts' }, facts),
        deadline(st));

      const parts = [one];
      if (make.length) {
        parts.push(step(2, 'この賞の形のファイルを作る', has ? files() : h('p', { class: 'prize-none' }, p ? 'この作品にはまだ本文がありません。本文を書くと、この賞の形のファイルを作れます。' : '作品を開いてから、もう一度この画面を開くと、この賞の形のファイルを作れます。')));
        parts.push(step(3, '公式ページから、自分で送る', sending()));
      } else parts.push(step(2, `${P.SITES[sites[0]].name}に公開して、応募する`, siteBox(sites[0])));

      const head = h('div', { class: 'prize-head', tabindex: '-1', 'data-focus': 'top' }, h('p', null, [st.round, z.by].filter(Boolean).join('・')), h('p', { class: 'prize-when' }, whenLine(st)), fitLine);
      drawFit(sizeFor(z));
      UI.modal({ title: z.name, wide: true, body: h('div', { class: 'prize prize-one', dataset: { id: z.id } }, head, parts), actions: [{ label: '一覧に戻る', ghost: true }] });

      function drawFit(m) { clear(fitLine); const v = verdict(z, m); if (v) fitLine.append(fitTag(v)); }

      /** この締切を、作品の「締め切り」にする（執筆の画面の下と、作品の一覧に、残りの日数が出る） */
      function deadline(s) {
        if (!p || !s.due || (s.kind !== 'open' && s.kind !== 'soon')) return null;
        const box = h('div', { class: 'prize-goal' });
        const draw = () => {
          clear(box);
          const now = p.goal.deadline;
          if (now === s.due) { box.append(h('p', null, icon('check', 15), h('span', null, 'この締切を作品の「締め切り」にしてあります。残りの日数が、執筆の画面の下と、作品の一覧に出ます。'))); return; }
          box.append(btn('この締切を作品の「締め切り」にする', { icon: 'calendar', small: true, onClick: async () => {
            if (now && !(await UI.confirm(`作品の「締め切り」は、いま${P.dateText(now)}です。${P.dateText(s.due)}に変えますか？`, { okLabel: '変える' }))) return;
            p.goal.deadline = s.due;
            NS.App.touch();
            redraw = true;
            draw();
            toast('作品の「締め切り」にしました');
          } }));
        };
        draw();
        return box;
      }

      /** 投稿サイトから応募する */
      function siteBox(key) {
        const s = P.SITES[key];
        return h('div', { class: 'prize-site' },
          h('p', null, z.word ? `${s.name}に作品を公開して、${s.tag}に「${z.word}」を付けます。` : `${s.name}に作品を公開して、${s.name}の中から応募します。くわしいやり方は、公式ページで確かめてください。`),
          has ? null : h('p', null, p ? 'この作品にはまだ本文がありません。' : '作品を開くと、はりつける文章を作れます。'),
          h('div', { class: 'row wrap' },
            has ? btn(`${s.name}用に書き出す`, { icon: 'upload', primary: !make.length, class: 'prize-publish', onClick: () => NS.PublishDialog.open({ chapterId: only || p.chapters[0].id, format: s.format, guest: s.after ? s : null }) }) : null,
            z.word ? btn(`「${z.word}」をコピー`, { icon: 'copy', class: 'prize-word', onClick: () => copy(z.word, 'コピーしました') }) : null));
      }

      /** 3 送る */
      function sending() {
        const li = [];
        if (send.includes('web')) li.push(h('li', null, '応募フォームを開いて、作ったファイルを選びます。', S && S.at === 'form' ? 'あらすじはフォームの欄にはりつけます。' : ''));
        if (send.includes('post')) li.push(h('li', null, send.includes('web') ? '郵送のときは、' : '', '印刷した原稿を送ります。あて先は、公式ページにあります。'));
        return [
          st.kind === 'open' || st.kind === 'always' ? null : h('p', { class: 'prize-wait' }, 'いまは受け付けていません。次の受付が始まったら、公式ページから送ります。'),
          h('ul', null, li, h('li', null, '送る前にファイルを開いて、題・名前・最後のページを見てください。一度送ると、直せない賞が多いです。')),
          h('div', { class: 'row wrap' }, official(z, true)),
          sites.map((s) => more(`${P.SITES[s].name}から出すとき`, '', siteBox(s)))];
      }

      async function copy(text, ok) {
        const ta = h('textarea', { class: 'visually-hidden', tabindex: '-1', 'aria-hidden': 'true', value: text });
        fitLine.appendChild(ta);
        const done = await NS.PublishDialog.copyText(text, ta);
        ta.remove();
        toast(done ? ok : 'コピーできませんでした', done ? undefined : 'error');
      }

      /** 2 ファイルを作る */
      function files() {
        const list = chapters();
        const many = list.length > 1;
        if (!memo.title) memo.title = only ? list[0].title || p.title : p.title;
        if (memo.indent == null) memo.indent = P.needsIndent(list);
        const loose = P.isLoose(list);
        const labels = P.blanks(z);

        // あらすじ：作品のあらすじがまだないときは、ここで書いた文が、作品のあらすじになる。あるときは、この賞のものとして、別に残す
        const key = z.id + (only ? '/' + only : '');
        const kept = () => ((p.prizes || {})[key] || {});
        const base = only ? '' : P.synopsis(p.synopsis);
        const own = !only && !base && !kept().syn;
        const older = own ? (String(p.synopsis || '').match(/\n*――（前のあらすじ）――[\s\S]*$/) || [''])[0] : '';
        let syn = kept().syn || base;
        let note = kept().ai || '';
        function keep(k, v) {
          const all = p.prizes || (p.prizes = {});
          const it = Object.assign({}, all[key]);
          if (v.trim()) it[k] = v; else delete it[k];
          if (it.syn || it.ai) all[key] = it; else delete all[key];
          if (!Object.keys(all).length) delete p.prizes;
          NS.App.touch();
        }

        const proj = () => ({ title: memo.title.trim() || p.title, author: memo.pen, synopsis: syn, chapters: list });
        const ruby = (kind) => P.rubyOf(z, memo.ruby, kind);
        const shape = (kind) => ({ pen: memo.pen, syn, fill: memo.fill, aiNote: note, indent: memo.indent, tight: memo.tight, titles: only ? false : memo.titles, breaks: memo.breaks, ruby: ruby(kind) === 'paren' ? 'paren' : 'drop' });
        const ms = (kind) => P.manuscript(z, proj(), shape(kind));
        const first = make[0];

        // 見本と、ページ数
        const count = h('p', { class: 'prize-count', role: 'status' });
        const sample = h('div', { class: 'prize-sample' });
        function preview() {
          const o = shape(first);
          o.size = P.measure(P.tidy(list, o), { titles: o.titles, breaks: o.breaks, ruby: o.ruby });
          const m = P.manuscript(z, proj(), o);
          clear(sample); clear(count);
          drawFit(o.size);
          if (make.some((k) => k !== 'txt')) {
            const v = P.look(m, ruby(first) === 'paren' || (ruby(first) !== 'none' && first !== 'docx') ? 'paren' : 'drop', 3);
            sample.append(h('div', { class: 'genko-preview', tabindex: '0', role: 'img', 'aria-label': 'はじめの3ページの見本' }, NS.Manuscript.strip(v.pages, m.form)));
            NS.Manuscript.fit(sample.firstChild);
            count.append(h('b', null, `全部で${fmtNum(v.total)}ページ`), `（1ページ ${m.form.chars}字×${m.form.lines}行${v.total > 3 ? '。見本は、はじめの3ページ' : ''}）`);
          } else {
            const t = P.toText(m, ruby('txt'));
            sample.append(h('div', { class: 'prize-text' }, t.split('\n').slice(0, 16).join('\n').slice(0, 600)));
            count.append(h('b', null, 'テキストの見本'), '（はじめの部分）');
          }
        }
        if (window.ResizeObserver) new ResizeObserver(() => { if (sample.firstChild) NS.Manuscript.fit(sample.firstChild); }).observe(sample); // 端末を横にしたとき
        const later = UI.debounce(() => { if (sample.isConnected) preview(); }, 350);
        setTimeout(() => { if (sample.isConnected) preview(); }, 60); // 画面が出てから作る（長い作品でも、すぐに開くように）

        const text = (label, value, onInput, o) => {
          const { area, hint, ...attr } = o || {};
          return UI.field(label, h(area ? 'textarea' : 'input', Object.assign({ class: 'input', value: value || '', oninput: (e) => { onInput(e.target.value); later(); } }, area ? { rows: 3 } : { type: 'text' }, attr)), hint);
        };
        const check = (label, k) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!memo[k], dataset: { k }, onchange: (e) => { memo[k] = e.target.checked; later(); } }), h('span', null, label));

        // あらすじの欄
        let synArea = null;
        let synBox = null;
        if (S) {
          const len = h('p', { class: 'prize-synlen', role: 'status' });
          const back = btn('作品のあらすじに戻す', { small: true, ghost: true, icon: 'undo', class: 'prize-synback', onClick: async () => {
            if (!(await UI.confirm('この賞のために直したあらすじを消して、作品のあらすじに戻しますか？', { okLabel: '戻す', danger: true }))) return;
            keep('syn', ''); syn = synArea.value = base; count2(); later();
          } });
          const count2 = () => {
            const f = P.synFit(z, syn);
            clear(len);
            len.className = 'prize-synlen' + (f && f.kind !== 'ok' ? ' is-off' : '');
            const want = P.synText(z).replace(/。結末まで書きます$/, '');
            len.append(f ? `いま${fmtNum(f.n)}${f.unit}` : 'まだ書いていません', want ? `（決まりは、${want}）` : '', f && f.kind === 'long' ? `。${fmtNum(f.diff)}${f.unit}多いです` : f && f.kind === 'short' ? `。あと${fmtNum(f.diff)}${f.unit}です` : '');
            back.hidden = !base || syn === base;
          };
          synArea = h('textarea', { class: 'input prize-syn', rows: 6, maxlength: 20000, value: syn, 'aria-label': 'あらすじ', placeholder: S.end ? '結末まで書きます' : '', oninput: (e) => {
            syn = e.target.value;
            if (own) { p.synopsis = syn + older; redraw = true; NS.App.touch(); } else keep('syn', syn === base ? '' : syn);
            count2(); later();
          } });
          count2();
          const at = { top: `あらすじは、${z.top && z.top.length > 1 ? 'はじめのほうのページ' : '1ページ目'}に入ります。`, tail: 'あらすじは本文のあとに入ります。', file: 'あらすじは別のファイルになります。', form: 'あらすじは応募フォームの欄にはりつけます。', tpl: 'あらすじは公式ページの用紙にはりつけます。', paper: 'あらすじは別の紙に印刷します。' }[S.at] || 'あらすじの出し方は、公式ページで確かめてください。';
          synBox = h('div', { class: 'prize-synbox' }, UI.field('あらすじ', synArea), len,
            h('p', { class: 'prize-hint' }, at, S.end ? '結末まで書きます。' : '', own ? 'ここに書いた文は、設定資料の「作品のあらすじ」にも入ります。' : only ? '' : 'ここで直した文は、この賞だけのものとして残します。設定資料の「作品のあらすじ」は、変わりません。'), back);
        }

        // 1ページ目に入れる、本名や住所など
        const BLANK = {
          本名: { autocomplete: 'name' }, 住所: { autocomplete: 'street-address' }, 電話番号: { type: 'tel', autocomplete: 'tel' }, メールアドレス: { type: 'email', autocomplete: 'email' }, 連絡先: { autocomplete: 'tel' },
          年齢: { inputmode: 'numeric' }, 略歴: { area: true }, 職業と略歴: { area: true }, 応募歴: { area: true }, 受賞歴: { area: true }, AI利用について: { area: true },
        };
        const privacy = labels.length ? more(`1ページ目に入れること（${labels.slice(0, 2).join('・')}${labels.length > 2 ? 'など' : ''}）`, 'prize-private',
          h('p', { class: 'prize-hint' }, icon('shield', 15), h('span', null, 'ここに書いたことは、作るファイルに入れるだけです。夢筆には残さず、この画面を閉じると消えます。書かなくても、ファイルは作れます（あとから書き足せるように、欄の名前だけが入ります）。')),
          h('div', { class: 'prize-blanks' }, labels.map((k) => text(k, memo.fill[k], (v) => { memo.fill[k] = v; }, Object.assign({ autocomplete: 'off' }, BLANK[k]))))) : null;

        const aiBox = z.aiAt ? more('AI を使ったとき：説明を書く', 'prize-ai',
          text(`説明（${P.AI_AT[z.aiAt]}に入ります）`, note, (v) => { note = v; keep('ai', v); }, { area: true, maxlength: 4000, hint: '使っていないときは、空のままにします。' })) : null;
        if (aiBox && note) aiBox.open = true;

        const rubySel = h('select', { class: 'input', 'aria-label': 'ルビ', onchange: (e) => { memo.ruby = e.target.value; later(); } },
          [['auto', z.ruby ? 'この賞の決まりの形' : make.includes('docx') ? 'Word はルビのまま、ほかは（ ）で書く' : '（ ）で書く'], z.ruby === 'aozora' || (make.includes('docx') && !z.ruby) ? ['paren', '（ ）で書く'] : null, ['none', '外す（漢字だけにする）']]
            .filter(Boolean).map(([v, l]) => h('option', { value: v, selected: memo.ruby === v }, l)));
        const seen = [P.needsIndent(list) ? check('段落のはじめを1字下げる（下がっていない段落だけ）', 'indent') : null,
          loose ? check('段落の間の空行をつめる（ページが減ります）', 'tight') : null].filter(Boolean);
        const shapeBox = more(`細かい形（ルビ${many ? '・話の題' : ''}）`, 'prize-shape',
          UI.field('ルビ', rubySel),
          seen.length && P.needsIndent(list) ? null : check('段落のはじめを1字下げる（下がっていない段落だけ）', 'indent'),
          many ? check('話の題を入れる', 'titles') : null,
          many ? check('話ごとに新しいページから始める', 'breaks') : null);

        // 作るもの
        const done = h('p', { class: 'prize-done', role: 'status' });
        const where = NS.BackupGuide && NS.BackupGuide.ways ? more('保存したファイルは、どこにある？', 'prize-where', h('p', null, `${NS.BackupGuide.placeNow()}に入ります。`), NS.BackupGuide.ways()) : null;
        if (where) where.hidden = true;
        const saved = (name) => { done.textContent = NS.UI.tf('「{name}」を保存しました。つぎは、下の 3 です。', { name }); if (where) where.hidden = false; toast('ファイルを保存しました'); };
        /** 長い題でも、うしろに付ける決まりの字（_応募 など）が切れないようにする */
        const nameOf = (what, ext) => P.safeName(z, proj(), { pen: memo.pen }, what) + ext;
        function word(m, name) {
          const only1 = m.chapters.length === 1;
          const r = NS.Docx.build(proj(), {
            chapters: m.chapters.map((c) => ({ title: m.titles && !(only1 && c.title === '本文') ? c.title : '', body: c.body })),
            title: m.title, author: m.pen, chars: m.form.chars, lines: m.form.lines, front: m.top, frontNumbers: m.num === 'all', lead: m.lead, titlePage: false,
            chapterBreak: m.breaks, ruby: ruby('docx'),
          });
          UI.download(name, new Blob([r.data], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
        }
        /** テキストは、UTF-8（はじめに印つき）・改行は CRLF。古い Windows のアプリでも、字が化けず、行がつながらない */
        const plain = (t, name) => UI.download(name, new Blob(['\ufeff' + t.replace(/\r?\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' }));
        const noPen = () => NS.PenName.learn(p, memo.pen);
        const DO = {
          docx: () => { const n = nameOf('', '.docx'); word(ms('docx'), n); saved(n); },
          txt: () => { const n = nameOf('', '.txt'); plain(P.toText(ms('txt'), ruby('txt')), n); saved(n); },
          pdf: () => { const m = ms('pdf'); NS.Manuscript.print(P.toPages(m, ruby('pdf') === 'none' ? 'drop' : 'paren'), m.form, nameOf('', '')); done.textContent = NS.UI.tf('印刷の画面が開きます。PDF にするときは、プリンターを選ぶ所で「PDF に保存」（スマートフォンでは「PDF 形式で保存」）を選びます。'); },
        };
        DO.print = DO.pdf;
        const synAll = () => P.synopsisText(z, proj(), { syn, aiNote: note });
        const needSyn = () => { if (synAll().trim()) return true; toast('あらすじが、まだ書いてありません', 'error'); if (synArea) synArea.focus(); return false; };
        /** あらすじだけのファイル */
        const SYN = {
          docx: () => { const n = nameOf('syn', '.docx'); const f = P.formOf(z); UI.download(n, new Blob([NS.Docx.build(proj(), { chapters: [{ title: '', body: synAll() }], chars: f.chars, lines: f.lines, titlePage: false, pageNumbers: false, chapterBreak: false }).data], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })); saved(n); },
          txt: () => { const n = nameOf('syn', '.txt'); plain(synAll() + '\n', n); saved(n); },
          print: () => { const f = P.formOf(z); NS.Manuscript.print(P.toPages({ top: [], lead: false, titles: false, breaks: false, num: 'body', form: f, chapters: [{ title: '', body: synAll() }] }, 'paren').map((x) => Object.assign(x, { no: '' })), f, nameOf('syn', '')); },
          copy: () => copy(synAll(), S.at === 'form' ? 'あらすじをコピーしました。応募フォームの欄に、はりつけてください' : 'あらすじをコピーしました'),
        };
        const LABEL = { docx: ['Word で保存', 'file'], txt: ['テキストで保存', 'file'], pdf: ['PDF にする', 'printer'], print: [make.includes('pdf') ? '' : '印刷する（PDF にもできます）', 'printer'] };
        const outs = make.filter((k) => LABEL[k][0]).map((k, i) => btn(LABEL[k][0], { icon: LABEL[k][1], primary: i === 0, class: 'prize-make', onClick: () => { noPen(); DO[k](); } }));
        outs.forEach((b, i) => { b.dataset.make = make.filter((k) => LABEL[k][0])[i]; });
        const synWays = !S || S.at === 'top' || S.at === 'tail' ? [] : S.at === 'file' ? [make.includes('docx') ? 'docx' : 'txt'] : S.at === 'paper' ? ['print', make.includes('docx') ? 'docx' : 'txt'] : S.at === '' ? ['copy', make.includes('docx') ? 'docx' : make.includes('txt') ? 'txt' : 'print'] : ['copy'];
        const SYNLABEL = { docx: ['Word で保存', 'file'], txt: ['テキストで保存', 'file'], print: ['印刷する', 'printer'], copy: ['コピー', 'copy'] };
        const synOuts = synWays.map((k) => { const b = btn(SYNLABEL[k][0], { icon: SYNLABEL[k][1], class: 'prize-make', onClick: () => { if (needSyn()) SYN[k](); } }); b.dataset.syn = k; return b; });
        const lineOf = (name, bs) => h('div', { class: 'prize-out' }, h('p', null, name), h('div', { class: 'row wrap' }, bs));
        /** どれを押せばいいか */
        const best = `「${LABEL[first][0].replace(/（.*/, '')}」`;
        const which = outs.length < 2 ? '' : send.join() === 'post' ? '印刷したものを送ります。Word で開いて、そこから印刷することもできます。'
          : send.includes('post') && make.includes('print') ? `公式ページから送るときは${best}、郵送するときは「印刷する」です。`
            : `どれか1つで大丈夫です。迷ったら、${best}を押してください。`;

        return [
          h('div', { class: 'grid-2 prize-names' }, text(only ? '題名（この話の題）' : '題名', memo.title, (v) => { memo.title = v; }, { maxlength: 200 }), text('ペンネーム', memo.pen, (v) => { memo.pen = v; }, { maxlength: 100, autocomplete: 'off' })),
          synBox, aiBox, privacy, seen, shapeBox,
          h('div', { class: 'prize-look' }, count, sample),
          h('div', { class: 'prize-outs' }, which ? h('p', { class: 'prize-which' }, which) : null, lineOf('原稿', outs), synOuts.length ? lineOf('あらすじ', synOuts) : null),
          done, where];
      }
    }

    if (opts.id) { const z = P.byId(opts.id); if (z) detail(z, P.state(z, today)); }
  }

  NS.PrizeDialog = { open };
})(window.Tsuzuri = window.Tsuzuri || {});
