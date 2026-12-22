if (!window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 使い方（体験レッスン）
 * 説明を読むだけでなく、その場で実際に操作してもらいながら、1手順ずつ案内する（「試しにやってみよう」）。
 * 操作できたかはアプリの中の様子（本文・作品のデータ・開いている画面）から見分け、できたら「できました」と知らせて次へ進む。
 * 練習は「練習帳」という練習用の作品の中で行う。自分の作品には手を触れない。
 *
 * 参考にしたもの
 *  - Apple Human Interface Guidelines「Onboarding」：実際に操作すると身につく（Teach through interactivity）。
 *    安全に試せるようにする。短く。とばせるように。あとから「使い方」で見返せるように。
 *  - Apple「Onboarding for games」：1回に1つずつ、短い言葉で。覚えたことを、案内なしで試してもらう（腕だめし）。
 *  - Apple HIG「Offering help」：操作の言い方を機器に合わせる（スマートフォンで「クリック」と書かない）。
 *    説明は、それが指す画面の所の近くに出す。
 *
 * 説明の文（だれにでもわかるように。実際に読んだ文）
 *  - W3C「Making Content Usable for People with Cognitive and Learning Disabilities」の作り方（design-guide）
 *    ・Separate Each Instruction：In instructions, separate each step. State each step clearly. …
 *      including all steps, even those you think are "obvious", … using numbers and lists can also help
 *      → 2つ以上の操作がある手順は、番号つきの手順に分ける（1. 2. 3.）
 *    ・Keep Text Succinct：Use short sentences. Have only one point per sentence. /
 *      Try to have the aim of the paragraph or chunk at the beginning.
 *    ・Use Clear Words：Remove or explain uncommon acronyms, abbreviations, and jargon. /
 *      If you must create new terms, make sure the user has access to an explanation within one click or event.
 *      （説明のしかた：adding a simple language term in brackets next to it）
 *      → むずかしい言葉・このアプリだけの言葉（ルビ・添削・練習帳 など）は、はじめて出てきた手順で説明を添える（WORDS）
 *    ・Use Icons that Help the User：Add familiar icons … to important content such as controls … next to the content it relates to.
 *      → 押すボタンは、同じ絵と名前で、文の中に描く（{{絵:名前}}）
 *    ・Provide Instructions：… broken down by steps … available with examples or illustrations
 *    ・Provide Feedback：For each step in a process let the user know of its status and if it was successfully completed.
 *    ・Set Expectations：… the time it might take … overview of the process and next step（はじめに、何を何分でやるかを見せる）
 *    ・Use Literal Language：Use literal and concrete language.（「白い紙」のようなたとえは使わない。色は見た目の設定で変わる）
 *  - WCAG 2.2 理解文書
 *    ・3.1.3 Unusual Words：Provide definitions for technical jargon and unusual terms. /
 *      This criterion does not exempt words that may be confusing to everybody – such as new, made-up, or invented words.
 *      → 使い方の一覧に「ことばの説明」（用語集）
 *    ・3.3.2 Labels or Instructions：Too much information or instruction can be just as harmful as too little.
 *      → くわしい助言は、押したときに出す（「困ったとき」）
 *    ・3.3.5 Help：The existence of context-sensitive help should be obvious to the user and they should be able to
 *      obtain it whenever they require it.（20秒待たなくても、いつでも助言を出せる）
 *  - 日本語の文：textlint-ja「ja-technical-writing」の決まり（1文は100字まで・読点は1文に3つまで・二重否定を使わない）
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, btn, icon } = UI;
  const A = () => NS.App;
  const W = () => NS.Views && NS.Views.write;
  const MAPV = () => NS.Views && NS.Views.map;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // ───── 画面の要素を探す ─────
  /** 表示されている要素だけを返す（隠れた引き出しの中などは null） */
  const vis = (el) => (el && el.isConnected && el.getClientRects().length ? el : null);
  const q = (sel, root) => vis((root || document).querySelector(sel));
  const qa = (sel, root) => Array.from((root || document).querySelectorAll(sel)).filter((el) => vis(el));
  const byText = (sel, t, root) => qa(sel, root).find((el) => (t instanceof RegExp ? t.test(el.textContent) : el.textContent.includes(t))) || null;
  // 見えているものの中から探す（同じボタンが、隠れている道具の列と、キーボードの上の列の両方にあるとき、見えている方）
  const byTitle = (t, root) => qa(`[title^="${t}"]`, root)[0] || null;
  const click = (el) => { if (el) el.click(); };
  const navItem = (route) => q(`.nav-item[data-route="${route}"]`);
  /** 画面の見えている帯（上端・下端）。スマートフォンのキーボードで狭くなった分と、下の列（画面を切り替える列）を除く */
  const usable = () => {
    const vv = window.visualViewport;
    const top = vv ? vv.offsetTop : 0;
    let bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    // 下の列（画面を切り替える列）
    [document.getElementById('sidebar')].forEach((el) => {
      const bar = vis(el);
      if (!bar) return;
      const br = bar.getBoundingClientRect();
      if (br.width >= window.innerWidth * 0.8 && br.top > top + (bottom - top) * 0.6 && br.top < bottom) bottom = br.top;
    });
    return { top, bottom };
  };
  /** 見出しが合うダイアログ（いちばん上に開いているもの） */
  const modalTitled = (re) => Array.from(document.querySelectorAll('.modal-overlay')).reverse()
    .find((o) => { const t = o.querySelector('.modal-header h2'); return !!t && re.test(t.textContent.trim()); }) || null;
  const closeBtnOf = (o) => (o ? q('.modal-header [title="閉じる"]', o) : null);
  async function waitFor(fn, ms) {
    const t0 = Date.now();
    for (;;) {
      let v = null;
      try { v = fn(); } catch (e) { v = null; }
      if (v || Date.now() - t0 > (ms || 2000)) return v || null;
      await wait(60);
    }
  }
  /** 入力欄に文字を入れる（お手本用。アプリの入力の処理をそのまま通す） */
  function setValue(el, v) {
    if (!el) return;
    el.focus({ preventScroll: true });
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // ───── 機器と画面の幅（css の区切りと同じ）に合わせた言い方 ─────
  const mq = (s) => typeof window.matchMedia === 'function' && window.matchMedia(s).matches;
  const navBottom = () => mq('(max-width: 759px)'); // 画面を切り替える列が、いちばん下にある
  const drawers = () => mq('(max-width: 899px)'); // 話の一覧・パネルは引き出し。地図の道具は下の列
  const touch = () => mq('(pointer: coarse)'); // 指で操作する
  const pick = (v, c) => (typeof v === 'function' ? v(c) : v);
  const navWhere = () => (navBottom() ? 'いちばん下の列' : '左の列');
  const whereHelp = () => (navBottom() ? '「設定」の中の「使い方」' : '左の列の「使い方」');
  const ROUTE_LABEL = { home: '作品', write: '執筆', lore: '設定資料', ideas: 'アイデア', plot: 'プロット', map: '地図' };

  // ───── アプリの様子を読む ─────
  const P = () => A().project;
  const ed = () => (A().route === 'write' && W() && W().state ? W().state() : null);
  const text = () => { const s = ed(); return s && s.textarea ? s.textarea.value : ''; };
  const curChapter = () => { const s = ed(); return s ? s.ch : null; };
  const issues = () => { const s = ed(); return (s && s.issues) || []; };
  const panelShown = () => { const s = ed(); return !!s && !s.hidePanel && !!q('.side-panel'); };
  const count = (s, re) => (String(s || '').match(re) || []).length;
  const nonSpace = (s) => String(s || '').replace(/[\s　]/g, '').length;
  const RUBY_RE = /[|｜][^|｜《》\n]+《[^《》\n]+》/g;
  const EMPH_RE = /《《[^《》\n]+》》/g;
  const LINE_RE = /「[^「」\n]+」/g;
  const DEFAULT_CH = /^第[一二三四五六七八九十百千〇]+話$/;
  const entries = (type) => ((P() && P().entries) || []).filter((e) => e.type === type);
  const entry = (id) => (id && P() ? P().entries.find((e) => e.id === id) : null) || null;
  const ageOf = (e) => (e && NS.Consistency && NS.Consistency.parseAgeSetting ? NS.Consistency.parseAgeSetting(e.fields && e.fields.age) : null);
  const kanji = (n) => (NS.Text && NS.Text.toKanjiNumber ? NS.Text.toKanjiNumber(n) : String(n));
  /** 設定資料の欄（見出しで探す）の入力 */
  const fieldInput = (label) => {
    const f = qa('.lore-detail .field').find((x) => { const l = x.querySelector('.field-label'); return !!l && l.textContent.trim().startsWith(label); });
    return f ? q('input, textarea, select', f) : null;
  };
  const findIssue = (re) => issues().find((it) => re.test(it.text || '')) || null;
  const issueMark = (re) => { const it = findIssue(re); return it ? q(`.editor-backdrop mark[data-i="${it.idx}"]`) : null; };
  const curMap = () => { const V = MAPV(); return A().route === 'map' && V && V.current ? V.current() : null; };
  const mapSel = () => { const V = MAPV(); return A().route === 'map' && V && V.selection ? V.selection() : []; };
  const mapCount = () => ((P() && P().maps) || []).length;
  const stampOf = (id) => { const m = curMap(); return m && id ? m.stamps.find((s) => s.id === id) || null : null; };
  /** 地図のうち、下から出る「詳細」の板に隠れていない所（スマートフォン） */
  const mapVisible = (el) => {
    const r = el.getBoundingClientRect();
    const ins = q('.map-layout.sheet-open .map-inspector');
    if (!ins || !drawers()) return r;
    const ir = ins.getBoundingClientRect();
    if (ir.top <= r.top + 40 || ir.top >= r.bottom) return r;
    return { left: r.left, right: r.right, top: r.top, bottom: ir.top, width: r.width, height: ir.top - r.top };
  };
  const placedRect = (stage, id) => {
    const V = MAPV();
    const r = V && V.stampRect && id ? V.stampRect(id) : null;
    if (!r) return null;
    const vr = mapVisible(stage);
    const mx = (r.left + r.right) / 2; const my = (r.top + r.bottom) / 2; // 絵の真ん中
    if (mx < vr.left || mx > vr.right || my < vr.top || my > vr.bottom) return null;
    const half = Math.max(18, r.width / 2, r.height / 2);
    return { left: mx - half, right: mx + half, top: my - half, bottom: my + half, width: half * 2, height: half * 2 };
  };
  const titledCards = () => (((P() && P().plot) || {}).cards || []).filter((c) => (c.title || '').trim()).length;
  const emphCount = () => ((P() && P().chapters) || []).reduce((n, ch) => n + count(ch.body, EMPH_RE), 0);
  const firstChapterItem = () => qa('.chapter-list .chapter-item')[0] || null;

  /** 本文のおしまいに書き足す（お手本用。dialogue は会話の行なので字下げしない） */
  function typeAtEnd(s, dialogue) {
    const V = W();
    if (!ed() || !V.replaceRange) return;
    const t = V.getText();
    const nl = !t || /\n$/.test(t) ? '' : '\n';
    V.replaceRange(t.length, t.length, nl + (dialogue ? '' : '　') + s);
  }
  /** 地図の真ん中あたりを押す（お手本用。道具の処理をそのまま通す） */
  function tapMap() {
    const cv = q('.map-stage .map-canvas');
    if (!cv) return;
    const r = cv.getBoundingClientRect();
    const o = { bubbles: true, cancelable: true, clientX: r.left + r.width * 0.5, clientY: r.top + r.height * 0.42, pointerId: 77, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1 };
    cv.dispatchEvent(new PointerEvent('pointerdown', o));
    cv.dispatchEvent(new PointerEvent('pointerup', Object.assign({}, o, { buttons: 0 })));
  }

  // ───── 練習帳（練習用の作品） ─────
  const PKEY = 'tsuzuri.practiceId';
  const PTITLE = '練習帳（使い方の練習）';
  const practiceId = () => UI.lsGet(PKEY, null);
  const isPractice = (p) => !!(p && (p.practice || (practiceId() && p.id === practiceId())));
  const inPractice = () => isPractice(P());
  const isSample = (p) => !!(p && (p.sample || /（サンプル）$/.test(p.title || '')));
  /** 練習帳を開く（なければ作る）。自分の作品は保存してから閉じる（App.openProject） */
  async function openPractice(route) {
    const app = A();
    if (isPractice(app.project)) { if (route && app.route !== route) app.navigate(route); return app.project; }
    let p = null;
    const id = practiceId();
    if (id) p = await NS.Store.loadProject(id);
    if (!p) {
      p = NS.Store.newProject(PTITLE);
      p.practice = true;
      await NS.Store.saveProject(p);
    }
    UI.lsSet(PKEY, p.id);
    await app.openProject(p.id, route || 'write');
    return A().project;
  }
  /** 練習帳の中に、練習用の話を用意して開く（練習帳でないときは何もしない） */
  async function practiceChapter(title, body) {
    const p = P();
    if (!isPractice(p)) return null;
    let ch = p.chapters.find((x) => x.title === title);
    if (!ch) { ch = NS.Store.newChapter(title, body); p.chapters.push(ch); } else { ch.body = body; ch.updatedAt = Date.now(); }
    A().touch();
    A().navigate('write', { id: ch.id });
    await waitFor(() => (curChapter() && curChapter().id === ch.id ? 1 : 0), 1500);
    return ch;
  }

  // ───── サンプル作品（見学ツアー用） ─────
  const sampleEntry = (name) => { const p = P(); return p ? (p.entries.find((e) => e.name === name) || p.entries.find((e) => e.name.startsWith(name))) : null; };
  async function ensureSample() {
    const app = A();
    if (isSample(app.project)) return true;
    const list = await NS.Store.listProjects();
    const s = list.find((m) => /（サンプル）$/.test(m.title || ''));
    if (s) { await app.openProject(s.id, 'write'); return true; }
    // サンプルの地図の地形を作るのに少し時間がかかる。先に「用意しています」と出してから作る
    UI.toast('サンプル作品を用意しています…');
    await UI.afterPaint();
    try {
      const p = NS.Sample.create();
      await NS.Store.saveProject(p);
      await app.openProject(p.id, 'write');
    } finally {
      UI.hideToast();
    }
    return true;
  }
  /** 狭い画面で閉じている引き出し（話の一覧・パネル・地図の詳細）を、見学のあいだだけ開く */
  const toggleBy = (t) => () => click(byTitle(t));
  const REVEAL = {
    chapters: { open: toggleBy('話の一覧を表示/隠す'), close: toggleBy('話の一覧を表示/隠す') },
    panel: { open: toggleBy('添削パネルを表示/隠す'), close: toggleBy('添削パネルを表示/隠す') },
    mapSheet: { open: toggleBy('パネルを表示/隠す'), close: toggleBy('パネルを表示/隠す') },
  };

  // ───── 説明の文の組み方 ─────
  /*
   *  {{名前}}      … 文字のボタン（「」・ルビ など）を、ボタンの形で描く
   *  {{絵:名前}}   … 絵のボタンを、同じ絵と名前で描く（絵の名前は js/util.js の ICONS）
   *  行の頭が「1. 」… 番号つきの手順（1行に1つの操作）
   *  行の頭が「例：」… 例（書く言葉の見本）
   *  行の頭が「・」 … 箇条書き
   */
  const CHIP_RE = /\{\{(?:([a-z0-9]+):)?([^{}]+)\}\}/g;
  /** 文の中の {{…}} を、ボタンの形の印にする */
  function inline(s) {
    s = String(s == null ? '' : s);
    const out = [];
    let last = 0;
    for (const m of s.matchAll(CHIP_RE)) {
      if (m.index > last) out.push(s.slice(last, m.index));
      out.push(h('span', { class: 'tour-chip' + (m[1] ? '' : ' txt') }, m[1] ? icon(m[1], 14) : null, h('span', null, m[2])));
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push(s.slice(last));
    return out;
  }
  /** 読み上げ・テスト用の、印のない文（{{絵:名前}} → 名前） */
  const plain = (s) => String(s == null ? '' : s).replace(CHIP_RE, (m, ic, label) => label);
  /** 説明の文を、段落・番号つきの手順・箇条書き・例に分けて組む */
  function rich(s) {
    const out = [];
    let list = null;
    String(s == null ? '' : s).split('\n').filter((t) => t.trim()).forEach((t) => {
      const num = t.match(/^\d+\.\s*(.*)$/);
      const dot = !num && t.match(/^・\s*(.*)$/);
      if (num || dot) {
        const tag = num ? 'ol' : 'ul';
        if (!list || list.tagName.toLowerCase() !== tag) { list = h(tag, { class: num ? 'tour-steps' : 'tour-bullets' }); out.push(list); }
        // 番号つきの手順は、番号と文を横に並べる（li は flex）。文は1つの箱に入れる。
        // 入れないと、ボタンの絵のところで文が別々の列に分かれてしまう
        const body = inline((num || dot)[1]);
        list.appendChild(num ? h('li', null, h('span', { class: 'tour-step-body' }, body)) : h('li', null, body));
        return;
      }
      list = null;
      const ex = t.match(/^例：\s*(.*)$/);
      if (ex) out.push(h('p', { class: 'tour-example' }, h('span', { class: 'tour-example-label' }, '例'), h('span', null, inline(ex[1]))));
      else out.push(h('p', null, inline(t)));
    });
    return out;
  }

  /*
   * ことばの説明（W3C「Use Clear Words」・WCAG 3.1.3）。
   * レッスンで、その言葉がはじめて出てくる手順に添える（words: [...]）。「使い方」の「ことばの説明」にも、この順に並べる。
   * 1つの説明は、短い文を1つか2つ。機器で言い方が変わるものは関数にする
   */
  const WORDS = {
    '本文': '小説の文章そのものです。',
    '台詞（せりふ）': '人物が話す言葉です。小説では「」（かぎかっこ）で囲みます。',
    'プレビュー': '読者が読むときと同じ見た目で、文章を表示することです。',
    'ルビ': '漢字の読み方を、その字のそばに小さく添えるものです（ふりがな）。',
    '傍点': '強めたい言葉のそばに打つ、小さな点（﹅）です。',
    '話': '作品を分ける区切りです（「章」と同じです）。第一話・第二話のように並べます。',
    '添削': '文の、直したほうがよさそうな所を見つけて、直し方の案を出すことです。',
    'パネル': () => '指摘（直したほうがよい所）や設定チェックを、一覧で見る所です。' + (drawers() ? '本文の上に重ねて開きます。' : '本文の右に開きます。'),
    '設定資料': '登場人物・場所・用語などの決めごと（設定）を、書いておく所です。',
    '照合': '本文と食い違っていないかを、照らし合わせて調べることです。',
    '設定チェック': '本文が設定資料と食い違っていないかを調べて、一覧にする機能です。',
    'アイデア': '思いついたことを、忘れないうちにメモしておく所です。',
    'プロット': '物語の流れ（どの順に、何が起きるか）を考える所です。場面を1枚ずつカードにして、列に並べます。',
    '素材': '地図に置く絵です（城・町・木・山など）。',
    '道具': '地図を描くときに選ぶ、働きの決まったボタンです（陸・素材・選択など）。選んだ道具で、地図を押したときに起きることが変わります。',
    '詳細': '選んだ物の名前などを書く欄です。',
    'バックアップ': '作品をまるごと1つのファイルにして、別に取っておくことです。もしもの時に、そのファイルから元に戻せます。',
    '書き出し': '作品を、ほかのアプリや投稿サイトで使える形のファイルにすることです。',
    '採点': '作品の面白さなどに、10点満点で目安の点を付ける機能です。',
    '練習帳': '使い方の練習に使う、練習用の作品です。あなたの作品とは別なので、何を書いてもかまいません。',
    'お手本': '押すと、その手順を代わりにやって見せます。',
    '長押し': '指で押したまま、1秒ほど待つことです。',
    'ドラッグ': 'マウスのボタンを押したまま、動かすことです。',
    '腕だめし': '案内なしで、覚えた操作を自分でやってみる練習です。',
    '見学ツアー': 'サンプル作品を見て回りながら、くわしい機能を知る案内です。読むだけで、何も変わりません。',
  };
  /** 機器に合う言葉だけ（スマートフォンで「ドラッグ」、パソコンで「長押し」を出さない） */
  const wordFits = (w) => !((w === 'ドラッグ' && touch()) || (w === '長押し' && !touch()));
  const wordText = (w) => String(pick(WORDS[w]) || '');
  /**
   * 手順に添える、ことばの説明。
   * パソコンでは開いておく。スマートフォン（幅の狭い画面）では、たたんでおき、押すと開く
   * （吹き出しで、書く所や押す所を隠しすぎないように。WCAG 3.3.2：Too much information … can be just as harmful as too little。
   *   W3C「Use Clear Words」：an explanation within one click or event）
   */
  function wordsBox(st, c) {
    let ws = [];
    try { ws = (pick(st.words, c.ctx) || []).filter((w) => WORDS[w] && wordFits(w)); } catch (e) { ws = []; }
    if (!ws.length) return null;
    return h('details', { class: 'tour-words', open: window.innerWidth >= 640, ontoggle: () => { if (cur) place(); } },
      h('summary', null, icon('book', 14), h('span', null, 'ことばの説明：' + ws.join('・'))),
      h('dl', null, ws.map((w) => h('div', { class: 'tour-word' }, h('dt', null, w), h('dd', null, inline(wordText(w)))))));
  }
  /** 案内の見方（ようこそ・使い方の一覧で同じものを見せる） */
  function legend() {
    const row = (mark, text) => h('li', null, h('span', { class: 'tour-legend-mark', 'aria-hidden': 'true' }, mark), h('span', null, inline(text)));
    return h('ul', { class: 'tour-legend' },
      row(h('span', { class: 'tour-legend-ring' }), '輪で囲んだ所が、次に押す所（書く所）です。'),
      row(icon('bulb', 18), '{{bulb:困ったとき}} を押すと、助言が出ます。{{お手本}} を押すと、代わりにやって見せます。'),
      row(h('span', { class: 'tour-ok' }, icon('check', 18)), 'できたら「できました」と出て、少しすると次へ進みます。'),
      row(icon('x', 18), '右上の × で、いつでもやめられます。あなたの作品は変わりません。'));
  }

  // ───── レッスンの中身 ─────
  /*
   * 手順（step）の書き方
   *  title, text   … 見出しと説明（関数にすると、機器や練習の様子に合わせて変えられる）。text の書き方は「説明の文の組み方」
   *  words         … この手順ではじめて出てくる言葉（WORDS の見出し）。説明を手順の下に添える
   *  at()          … 指し示す所（輪で囲む）。引き出しが閉じているときは、開くボタンを返す
   *  goal(c)       … 「やってみよう」の手順：これが true になったら、できた
   *  begin(c)      … 始める前の様子を控える（c.〇〇）。c.s はレッスンの中で引き継ぐ所
   *  after(c)      … できたあとに控える（次の手順で使う）
   *  settle        … 文字を打つ手順：打ち終えてから、この時間（ミリ秒）待ってから「できた」にする
   *  demo(c)       … 「お手本」：代わりにやって見せる（練習帳の中だけ）
   *  hint          … しばらくできないときに出す助言
   *  nudge(c)      … 操作が少しずれたとき（ちがう物を選んだ など）に、待たずに出す助言。ずれていなければ null
   *  rect(el, c)   … 輪で囲む範囲（指し示す所の一部だけを囲むとき）
   *  keep(c)       … スマートフォンで、吹き出しで隠さないでほしい所（指し示す所とは別に。このあと押す物など）。なければ null
   *  done          … できたときに添える一言
   *  screen        … この手順を行う画面（ちがう画面にいるときは、戻るボタンを出す）
   *  skipIf(c)     … とばす手順（前の手順をとばした・もうできている など）
   *  ifDone        … 始めた時にもうできていたら、この説明を「読む手順」として出す（なければとばす）
   *  kind: 'info'  … 読んで「次へ」で進む手順
   *  brief         … 文字を打つ手順の、ひとことの説明。スマートフォンでキーボードが出ている間は、吹き出しをこの1行の帯にする（押すと全部が開く）
   */
  const ROUTE_ICON = { home: 'home', write: 'pen', lore: 'users', ideas: 'bulb', plot: 'columns', map: 'map' };
  /** 画面を切り替える列の、その画面のボタン（絵と名前） */
  const navChip = (route) => `{{${ROUTE_ICON[route] || 'info'}:${ROUTE_LABEL[route] || route}}}`;
  const navStep = (route, label, extra) => Object.assign({
    title: `「${label}」を開く`,
    text: () => `${navWhere()}の ${navChip(route)} を押しましょう。`,
    at: () => navItem(route),
    goal: () => A().route === route,
    demo: () => A().navigate(route),
  }, extra || {});

  const FIX_TITLE = '練習用の文（添削）';
  const FIX_TEXT = '　頭痛が痛いので、今日は早く帰った。\n　駅で彼女を見れたのは、うれしかった。';

  // 本文を書く・「」・プレビューの手順は、1分の練習（first）と「本文を書いてみよう」（basics）で同じものを使う
  const tapWord = () => (touch() ? '押し' : 'クリックし');
  const STEP_WRITE = {
    screen: 'write', title: '本文を書いてみよう',
    text: () => `1. 輪で囲んだ所（本文を書く所）を${tapWord()}ます。\n2. 文を1つ書きます。\n例：空は高く、風は冷たかった。`,
    words: ['本文'],
    at: () => q('.editor-sheet'),
    begin: (c) => { c.n = nonSpace(text()); },
    goal: (c) => nonSpace(text()) >= c.n + 5,
    settle: 1200,
    brief: '文を1つ書きます（例：空は高く、風は冷たかった。）',
    demo: () => typeAtEnd('空は高く、風は冷たかった。'),
    hint: () => `文字が入らないときは、本文を書く所を一度${tapWord()}てから書きます。`,
    done: '自動で保存されるので、保存のボタンはいりません。',
  };
  const STEP_LINE = {
    screen: 'write', title: '会話を「」で書く',
    text: '1. 輪で囲んだ {{「」}} を押します。「」が入ります。\n2. 「」の中に、人物が話す言葉を書きます。\n例：「おはよう」',
    words: ['台詞（せりふ）'],
    at: () => byTitle('鉤括弧'),
    begin: (c) => { c.n = count(text(), LINE_RE); },
    goal: (c) => count(text(), LINE_RE) > c.n,
    settle: 1000,
    brief: '「」を押して、中に台詞を書きます（例：「おはよう」）',
    demo: () => typeAtEnd('「おはよう」', true),
    hint: '言葉を選んでから「」を押すと、その言葉を「」で囲みます。キーボードで「」を打ってもかまいません。',
    done: 'となりのボタンで、『』（二重かぎかっこ）・……（点々）・――（線）も入れられます。',
  };
  const STEP_PREVIEW = {
    screen: 'write', title: '読者の見え方で読む',
    text: '輪で囲んだ {{book2:プレビュー}} を押しましょう。読者が読むときと同じ見た目で、文章を表示します。',
    words: ['プレビュー'],
    at: () => byTitle('プレビュー（読者の見え方で表示') || byTitle('プレビュー'),
    goal: () => !!q('.pv-overlay'),
    demo: () => click(byTitle('プレビュー（読者の見え方で表示') || byTitle('プレビュー')),
    hint: '本の形の絵のボタンです。同じ絵のボタンは、画面のいちばん上の列にもあります。どちらを押しても開けます。',
    done: '上のボタンで、縦書きと横書きを切り替えて読めます。',
  };
  const STEP_PREVIEW_CLOSE = {
    title: 'プレビューを閉じる',
    text: () => '左上の {{x:閉じる}} を押して、書く画面に戻りましょう。' + (touch() ? '' : '（Esc キーでも閉じられます）'),
    skipIf: () => !q('.pv-overlay'),
    at: () => q('.pv-overlay [title^="閉じる"]'),
    goal: () => !document.querySelector('.pv-overlay'),
    demo: () => click(q('.pv-overlay [title^="閉じる"]')),
  };

  const LESSONS = {
    first: {
      title: 'まず1分で書いてみよう', minutes: 1, mode: 'practice',
      desc: '文を1つ書き、会話を「」で書いて、読者に見える形で読みます。いちばん最初の練習です。',
      learned: ['書いた文は、自動で保存される', '{{「」}} で、会話を書く', '{{book2:プレビュー}} で、読者に見える形で読む'],
      setup: async () => { if (A().route !== 'write') { A().navigate('write'); await wait(200); } },
      steps: [STEP_WRITE, STEP_LINE, STEP_PREVIEW, STEP_PREVIEW_CLOSE],
    },
    basics: {
      title: '本文を書いてみよう', minutes: 3, mode: 'practice',
      desc: '本文と会話を書き、漢字にルビ（ふりがな）を振ります。話を足して名前を付け、プレビューで読みます。',
      learned: ['書いた文は、自動で保存される', '{{「」}} で、会話を書く', '{{ルビ}} で、漢字に読み方を添える', '{{plus:新しい話を追加}} で話を足し、名前を付ける', '{{book2:プレビュー}} で、読者に見える形で読む'],
      setup: async () => { if (A().route !== 'write') { A().navigate('write'); await wait(200); } },
      steps: [
        STEP_WRITE,
        STEP_LINE,
        {
          screen: 'write', title: 'ルビ（ふりがな）を振る',
          text: () => `1. 本文の漢字を${touch() ? '長押し' : 'ドラッグ'}して、選びます。\n2. 輪で囲んだ {{ルビ}} を押します。\n3. 「読み」の欄に読み方を書いて、{{入れる}} を押します。`,
          words: () => ['ルビ', touch() ? '長押し' : 'ドラッグ'],
          at: () => byTitle('ルビを振る'),
          begin: (c) => { c.n = count(text(), RUBY_RE); },
          goal: (c) => count(text(), RUBY_RE) > c.n,
          settle: 800,
          brief: '漢字を選んで「ルビ」を押し、読みを入れます',
          demo: () => typeAtEnd('|夜空《よぞら》を見上げた。'),
          hint: '漢字を選ばずに {{ルビ}} を押しても、かまいません。出てくる画面で、字と読みを別々に書けます。本文には |夜空《よぞら》 の形で入ります。',
          done: 'となりの {{傍点}} で、強めたい言葉のそばに点（﹅）を打つこともできます。',
        },
        {
          screen: 'write', title: '新しい話を足す',
          text: () => (byTitle('新しい話を追加')
            ? '作品は「話」に分けて書けます。\n話の一覧の {{plus:新しい話を追加}} を押しましょう。'
            : '作品は「話」に分けて書けます。\n1. 本文の上の列の左はしにある {{sidebar:話の一覧}} を押して、一覧を開きます。\n2. {{plus:新しい話を追加}} を押します。'),
          words: ['話'],
          at: () => byTitle('新しい話を追加') || byTitle('話の一覧を表示/隠す'),
          begin: (c) => { const p = P(); c.ids = new Set(p ? p.chapters.map((x) => x.id) : []); },
          goal: (c) => !!P() && P().chapters.some((x) => !c.ids.has(x.id)),
          after: (c) => { const n = P().chapters.find((x) => !c.ids.has(x.id)); c.s.newChapter = n ? n.id : null; },
          demo: async () => { if (!byTitle('新しい話を追加')) { click(byTitle('話の一覧を表示/隠す')); await wait(250); } click(byTitle('新しい話を追加')); },
          done: '新しい話が開きました。',
        },
        {
          screen: 'write', title: '話に名前を付ける',
          text: (c) => `1. 本文の上の、話の名前の欄（いまは「${c.t0 || '話のタイトル'}」）を押します。\n2. 好きな名前に書き換えます。\n例：旅立ち`,
          at: () => q('.chapter-title-input'),
          begin: (c) => { const ch = curChapter(); c.id = c.s.newChapter || (ch && ch.id); const t = P() && P().chapters.find((x) => x.id === c.id); c.t0 = t ? t.title : ''; },
          goal: (c) => { const t = P() && P().chapters.find((x) => x.id === c.id); return !!t && !!t.title.trim() && t.title !== c.t0 && !DEFAULT_CH.test(t.title.trim()); },
          settle: 1000,
          brief: '話の名前を書き換えます（例：旅立ち）',
          demo: () => setValue(q('.chapter-title-input'), '旅立ち'),
          done: '話の名前は、目次にも出ます。',
        },
        {
          screen: 'write', title: '話を切り替える',
          text: () => {
            const p = P(); const t = (p && p.chapters[0] && p.chapters[0].title) || '第一話';
            return firstChapterItem()
              ? `話の一覧の、いちばん上の「${t}」を押しましょう。最初の話に戻ります。`
              : `1. {{sidebar:話の一覧}} を押して、一覧を開きます。\n2. いちばん上の「${t}」を押して、最初の話に戻ります。`;
          },
          skipIf: () => !P() || P().chapters.length < 2,
          at: () => firstChapterItem() || byTitle('話の一覧を表示/隠す'),
          begin: (c) => { const ch = curChapter(); c.from = ch && ch.id; },
          goal: (c) => { const ch = curChapter(); return !!ch && ch.id !== c.from; },
          demo: () => A().navigate('write', { id: P().chapters[0].id }),
          done: () => (touch()
            ? '話の順番は、一覧の話の {{more:その他の操作}} を押して、「上へ移動」「下へ移動」で変えられます。'
            : '話の順番は、一覧の中でドラッグして入れ替えられます。'),
        },
        {
          kind: 'info', screen: 'write', title: '保存はいつも自動',
          at: () => q('#save-state'),
          text: '輪で囲んだ所に「保存済み」と出ていれば、保存はすんでいます。\n作品は、この端末のブラウザの中に保存されます。外へは送られません。',
        },
        STEP_PREVIEW,
        STEP_PREVIEW_CLOSE,
      ],
    },

    fix: {
      title: '添削で直してみよう', minutes: 2, mode: 'practice',
      desc: '直したほうがよい所に付く波線を見て、出てきた案のとおりに直します。',
      learned: ['波線は、直したほうがよさそうな所の印', '波線を押すと、直し方の案が出る', '案のボタンで、そのまま直せる', '{{panel:パネル}} の「添削」に、話の指摘がまとめて出る'],
      setup: () => practiceChapter(FIX_TITLE, FIX_TEXT),
      steps: [
        {
          kind: 'info', screen: 'write', title: '波線は直す所の印',
          at: () => q('.editor-sheet'),
          text: '練習用の文を入れた話を開きました。\n文の下の波線は、直したほうがよさそうな所の印です。このアプリが、自動で見つけます。',
          words: ['添削'],
        },
        {
          screen: 'write', title: '波線を押す',
          text: () => `「頭痛が痛い」の下の波線を${tapWord()}ましょう。`,
          skipIf: () => !findIssue(/頭痛が痛/),
          at: () => issueMark(/頭痛が痛/) || q('.editor-sheet'),
          host: () => q('.editor-sheet'),
          goal: () => { const s = ed(); const it = s && s.issues[s.active]; return !!it && /頭痛/.test(it.text || ''); },
          demo: () => {
            const s = ed(); const it = findIssue(/頭痛が痛/);
            if (!s || !it) return;
            W().focusRange(it.start + 1, it.start + 1);
            s.textarea.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          },
          hint: () => `波線が付いた字の、どれか1つを${tapWord()}ます。`,
          done: '下に、どこがよくないかと、直し方の案が出ました。',
        },
        {
          screen: 'write', title: '案のとおりに直す',
          text: '下に出た帯の {{「頭が痛」にする}} を押しましょう。そのまま直ります。',
          skipIf: () => !/頭痛が痛/.test(text()),
          at: () => q('.issue-bar .btn-primary') || issueMark(/頭痛が痛/),
          host: () => (q('.issue-bar .btn-primary') ? null : q('.editor-sheet')),
          goal: () => !!ed() && !/頭痛が痛/.test(text()),
          demo: () => { const b = q('.issue-bar .btn-primary'); if (b) { b.click(); return; } const it = findIssue(/頭痛が痛/); if (it) W().replaceRange(it.start, it.end, it.suggestion); },
          hint: '帯が消えたときは、もう一度波線を押します。直さずにおくときは、{{無視}} を押します。',
          done: '「頭痛が痛い」は、同じ意味の言葉が重なっています（重複表現）。「頭が痛い」に直りました。',
        },
        {
          screen: 'write', title: '添削パネルを開く',
          text: () => (panelShown()
            ? 'パネルの上の {{添削}} を押しましょう。この話の指摘が、まとめて出ます。'
            : `本文の上の列の、いちばん右にある {{panel:パネル}} を押しましょう。\n${drawers() ? '' : '右に、'}この話の指摘が、まとめて出ます。`),
          words: ['パネル'],
          at: () => (panelShown() ? q('.panel-tabs [data-tab="proof"]') : byTitle('添削パネルを表示/隠す')),
          goal: () => panelShown() && ed().panelTab === 'proof',
          ifDone: 'パネルの「添削」に、この話の指摘がまとめて出ています。',
          demo: async () => { if (!panelShown()) { click(byTitle('添削パネルを表示/隠す')); await wait(250); } click(q('.panel-tabs [data-tab="proof"]')); },
        },
        {
          screen: 'write', title: 'パネルから直す',
          text: 'パネルの「ら抜き言葉」のカードにある {{「見られ」にする}} を押しましょう。',
          skipIf: () => !/見れ/.test(text()),
          at: () => { const card = qa('.side-panel .issue-card').find((x) => /ら抜き/.test(x.textContent)); return card ? (q('.issue-actions .btn', card) || card) : (panelShown() ? null : byTitle('添削パネルを表示/隠す')); },
          goal: () => !!ed() && !/見れ/.test(text()),
          demo: () => { const it = findIssue(/^見れ$/); if (it) W().replaceRange(it.start, it.end, it.suggestion); },
          hint: 'カードが見えないときは、パネルの中を下の方まで見ます。',
          done: '「見れた」は「ら」が抜けた言い方です（ら抜き言葉）。これで、この話の指摘はなくなりました。',
        },
        {
          kind: 'info', screen: 'write', title: '指摘を消す・出さない',
          at: () => q('.side-panel') || q('.editor-sheet'),
          text: '・そのままでよい所は、{{無視}} を押すと消えます。\n・種類ごと出さないようにするには、{{sliders:設定}} の「添削ルール」で外します。',
        },
      ],
    },

    lore: {
      title: '設定資料を作ろう', minutes: 3, mode: 'practice',
      desc: '人物を1人作って年齢を書きます。本文が設定と食い違うと、知らせが出ることを確かめます。',
      learned: ['{{users:設定資料}} で、人物などを {{plus:追加}} する', '「照合」の印が付いた欄は、本文と照らし合わせる', '設定と違うことを書くと、本文に波線が付く', 'パネルの「設定チェック」に、食い違いが並ぶ'],
      steps: [
        navStep('lore', '設定資料', { words: ['設定資料'], done: '人物・場所・用語・組織・生物などの設定を、ここにまとめます。' }),
        {
          screen: 'lore', title: '「人物」を開く',
          text: '上に並ぶ分類から、{{users:人物}} を押しましょう。',
          at: () => byText('.lore-tab', '人物'),
          goal: () => !!byText('.lore-tab.active', '人物'),
          demo: () => click(byText('.lore-tab', '人物')),
        },
        {
          screen: 'lore', title: '人物を追加する',
          text: '{{plus:追加}} を押して、人物を1人作りましょう。',
          at: () => byText('.lore-list-pane .btn', '追加'),
          begin: (c) => { c.ids = new Set(entries('character').map((e) => e.id)); },
          goal: (c) => entries('character').some((e) => !c.ids.has(e.id)),
          after: (c) => { const e = entries('character').find((x) => !c.ids.has(x.id)); c.s.entryId = e ? e.id : null; },
          demo: () => click(byText('.lore-list-pane .btn', '追加')),
        },
        {
          screen: 'lore', title: '名前を付ける',
          text: '「名前」の欄に、好きな名前を書きましょう。\n例：ミナ',
          skipIf: (c) => !entry(c.s.entryId),
          at: () => q('.lore-detail .entry-name-input'),
          goal: (c) => { const e = entry(c.s.entryId); return !!e && !!e.name.trim() && e.name.trim() !== '新しい人物'; },
          settle: 1000,
          brief: '「名前」の欄に名前を書きます（例：ミナ）',
          demo: () => setValue(q('.lore-detail .entry-name-input'), 'ミナ'),
        },
        {
          screen: 'lore', title: '年齢を書く',
          text: '「年齢」の欄に「16」と書きましょう。\n「照合」の印が付いた欄は、本文と照らし合わせます。',
          words: ['照合'],
          skipIf: (c) => !entry(c.s.entryId),
          at: () => fieldInput('年齢'),
          goal: (c) => !!ageOf(entry(c.s.entryId)),
          settle: 800,
          brief: '「年齢」の欄に「16」と書きます',
          demo: () => setValue(fieldInput('年齢'), '16'),
          done: '一人称・髪や瞳の色・呼び方なども、書いておくと本文と照らし合わせます。',
        },
        navStep('write', '執筆', { title: '執筆の画面に戻る', text: () => `${navWhere()}の ${navChip('write')} を押して、本文の画面に戻りましょう。` }),
        {
          screen: 'write', title: 'わざと食い違いを書く',
          text: (c) => {
            const e = entry(c.s.entryId); const a = ageOf(e);
            return `本文に「${e ? e.name.trim() : 'ミナ'}は${kanji((a ? a.max : 16) + 2)}歳だった。」と書きましょう。\n設定の年齢（${e ? e.fields.age : '16'}歳）と違うので、波線が付きます。`;
          },
          skipIf: (c) => !entry(c.s.entryId) || !ageOf(entry(c.s.entryId)),
          at: () => q('.editor-sheet'),
          goal: (c) => issues().some((it) => it.ruleId === 'age' && (!it.entryId || it.entryId === c.s.entryId)),
          brief: (c) => { const e = entry(c.s.entryId); const a = ageOf(e); return `本文に「${e ? e.name.trim() : 'ミナ'}は${kanji((a ? a.max : 16) + 2)}歳だった。」と書きます`; },
          demo: (c) => { const e = entry(c.s.entryId); const a = ageOf(e); typeAtEnd(`${e.name.trim()}は${kanji(a.max + 2)}歳だった。`); },
          hint: '名前のすぐ後に「は」を付けて、「〇〇歳」と書くと見つけます。',
          done: '設定の年齢と違うので、波線が付きました。',
        },
        {
          screen: 'write', title: '設定チェックを見る',
          text: () => (panelShown()
            ? 'パネルの上の {{設定チェック}} を押しましょう。'
            : '1. 本文の上の列の、いちばん右にある {{panel:パネル}} を押します。\n2. パネルの上の {{設定チェック}} を押します。'),
          words: ['設定チェック'],
          at: () => (panelShown() ? q('.panel-tabs [data-tab="cons"]') : byTitle('添削パネルを表示/隠す')),
          goal: () => panelShown() && ed().panelTab === 'cons',
          demo: async () => { if (!panelShown()) { click(byTitle('添削パネルを表示/隠す')); await wait(250); } click(q('.panel-tabs [data-tab="cons"]')); },
          done: '設定資料と本文の食い違いが、ここに並びます。',
        },
        {
          kind: 'info', screen: 'write', title: 'ほかに見つけること',
          at: () => q('.side-panel') || q('.editor-sheet'),
          text: '年齢のほかにも、次のような食い違いを見つけます。\n・髪や瞳の色、一人称、呼び方\n・死んだはずの人物が出てくる\n・この世界にない言葉\n設定資料には、場所・用語・組織・生物や、相関図・年表も書けます。',
        },
      ],
    },

    ideas: {
      title: 'アイデアとプロット', minutes: 2, mode: 'practice',
      desc: '思いついたことをメモします。場面をカードにして、物語の順に並べます。',
      learned: ['{{bulb:アイデア}} に、思いつきをすぐメモする', '{{columns:プロット}} で、場面をカードにして列に並べる'],
      steps: [
        navStep('ideas', 'アイデア', { words: ['アイデア'] }),
        {
          screen: 'ideas', title: 'アイデアをメモする',
          text: () => '1. 上の欄に、思いついたことを書きます。\n2. {{plus:メモする}} を押します。' + (touch() ? '' : '（Ctrl+Enter でもメモできます）') + '\n例：主人公の剣は、亡き師匠の形見',
          at: () => { const t = q('.quick-add textarea'); return t && !t.value.trim() ? t : byText('.quick-add .btn', 'メモする'); },
          begin: (c) => { c.n = ((P() && P().ideas) || []).length; },
          goal: (c) => ((P() && P().ideas) || []).length > c.n,
          brief: '書いたら「メモする」を押します（例：主人公の剣は、亡き師匠の形見）',
          demo: () => { setValue(q('.quick-add textarea'), '主人公の剣は、亡き師匠の形見'); click(byText('.quick-add .btn', 'メモする')); },
          done: 'メモは、種類（伏線・読み方など）やタグで分けて探せます。',
        },
        navStep('plot', 'プロット', { words: ['プロット'], done: '列は、はじめは「起・承・転・結」の4つです。列の名前は変えられます。' }),
        {
          screen: 'plot', title: 'カードを追加する',
          text: 'どれかの列の {{plus:カードを追加}} を押しましょう。',
          at: () => q('.plot-add'),
          goal: () => !!modalTitled(/^カードを追加$/),
          demo: () => click(q('.plot-add')),
        },
        {
          screen: 'plot', title: '見出しを書いて保存する',
          text: '1. 場面の見出しを書きます。\n2. {{保存}} を押します。\n例：二人が出会う',
          begin: (c) => { c.n = titledCards(); },
          at: () => {
            const o = modalTitled(/^カードを追加$/);
            if (!o) return q('.plot-add');
            const t = q('.modal-body input.input', o);
            return t && !t.value.trim() ? t : byText('.modal-footer .btn', '保存', o);
          },
          goal: (c) => titledCards() > c.n && !modalTitled(/^カードを(追加|編集)$/),
          demo: async () => {
            if (!modalTitled(/^カードを追加$/)) { click(q('.plot-add')); await wait(250); }
            const o = modalTitled(/^カードを追加$/);
            if (!o) return;
            setValue(q('.modal-body input.input', o), '二人が出会う');
            click(byText('.modal-footer .btn', '保存', o));
          },
          brief: '見出しを書いて「保存」を押します（例：二人が出会う）',
          hint: '見出しを書かずに閉じると、カードは作られません。もう一度 {{plus:カードを追加}} から始めます。',
          done: () => (touch() ? 'カードを押すと、中身や、置く列を変えられます。' : 'カードは、ドラッグで別の列へ動かせます。押すと、中身を変えられます。'),
        },
      ],
    },

    map: {
      title: '地図を描こう', minutes: 3, mode: 'practice',
      desc: '地図を作って、城や木などの素材を置きます。置いた素材に、地名を付けます。',
      learned: ['{{plus:新しい地図}} で、地形を自動で作る', '{{tree:素材}} の道具で、城や木などを置く', '{{cursor:選択}} の道具で選んで、名前を付ける', '地図の動かし方と、{{undo:元に戻す}}'],
      steps: [
        navStep('map', '地図'),
        {
          screen: 'map', title: '新しい地図を作る',
          text: '{{plus:新しい地図}} を押しましょう。大陸や島を、自動で作ります。',
          skipIf: () => mapCount() > 0,
          at: () => q('.map-empty .btn-primary'),
          goal: () => !!modalTitled(/^新しい地図$/) || mapCount() > 0,
          demo: () => click(q('.map-empty .btn-primary')),
        },
        {
          screen: 'map', title: '地図を作成する',
          text: '地形・大きさ・気候は、あとから変えられます。\nそのまま {{作成}} を押しましょう。',
          skipIf: () => mapCount() > 0,
          at: () => { const o = modalTitled(/^新しい地図$/); return o ? byText('.modal-footer .btn', '作成', o) : q('.map-empty .btn-primary'); },
          begin: (c) => { c.n = mapCount(); },
          goal: (c) => mapCount() > c.n && !modalTitled(/^新しい地図$/),
          demo: async () => {
            if (!modalTitled(/^新しい地図$/)) { click(q('.map-empty .btn-primary')); await wait(300); }
            const o = modalTitled(/^新しい地図$/);
            click(o && byText('.modal-footer .btn', '作成', o));
          },
          done: '地図ができました。',
        },
        {
          screen: 'map', title: '「素材」の道具を選ぶ',
          text: () => (drawers() ? '下に並ぶ道具から、' : '左に並ぶ道具から、') + '{{tree:素材}} を押しましょう。',
          words: ['道具', '素材'],
          at: () => q('.map-tool[data-tool="stamp"]'),
          goal: () => !!q('.map-tool.active[data-tool="stamp"]'),
          ifDone: '{{tree:素材}} の道具が、もう選ばれています。城・町・木・山などを置く道具です。',
          demo: () => click(q('.map-tool[data-tool="stamp"]')),
          done: () => (drawers() ? '下に、置ける素材の一覧が出ました。' : '右に、置ける素材の一覧が出ました。'),
        },
        {
          screen: 'map', title: '地図に置く',
          text: () => `地図の上の好きな所を${touch() ? '押す' : 'クリックする'}と、選んでいる素材が置かれます。\n陸の上に、1つ置いてみましょう。`,
          at: () => q('.map-stage'),
          rect: mapVisible,
          begin: (c) => { const m = curMap(); c.map = m && m.id; c.n = m ? m.stamps.length : 0; c.ids = new Set(m ? m.stamps.map((s) => s.id) : []); },
          goal: (c) => { const m = curMap(); return !!m && m.id === c.map && m.stamps.length > c.n; },
          after: (c) => { const m = curMap(); const s = m && m.stamps.find((x) => !c.ids.has(x.id)); c.s.stampId = s ? s.id : null; },
          demo: () => tapMap(),
          hint: '置けないときは、{{tree:素材}} の道具が選ばれているか確かめます。置く素材は、素材の一覧で選べます。',
          done: '素材を置きました。',
        },
        {
          screen: 'map', title: '置いた素材を選ぶ',
          text: () => `1. {{cursor:選択}} を押して、道具を替えます。\n2. 輪で囲んだ、いま置いた素材を${tapWord()}ます。`,
          skipIf: (c) => !c.s.stampId,
          // 置いた素材が「詳細」の下や画面の外に隠れていたら、見える所へ動かす。指で押しにくいほど小さければ、押しやすい大きさまで拡大する
          begin: (c) => { const V = MAPV(); if (V && V.revealStamp) V.revealStamp(c.s.stampId, { minPx: touch() ? 36 : 0 }); },
          // 吹き出しが素材に重なったら（助言が出て高くなったときなど）、地図を動かして、吹き出しのない所に素材を見せる
          room: (c, zone, el, kind) => { const V = MAPV(); if ((kind !== 'keep' && !el.classList.contains('map-stage')) || !V || !V.revealStamp) return null; return V.revealStamp(c.s.stampId, { zone }); },
          at: () => (q('.map-tool.active[data-tool="select"]') ? q('.map-stage') : q('.map-tool[data-tool="select"]')),
          rect: (el, c) => (el.classList.contains('map-stage') ? (placedRect(el, c && c.s.stampId) || mapVisible(el)) : el.getBoundingClientRect()),
          // 「選択」の道具を指している間も、このあと押す素材は吹き出しで隠さない
          keep: (c) => (q('.map-tool.active[data-tool="select"]') ? null : placedRect(q('.map-stage'), c.s.stampId)),
          goal: () => mapSel().some((x) => x.k === 'stamp'),
          nudge: () => (mapSel().some((x) => x.k === 'label')
            ? `地名の文字が選ばれました。素材が文字の下にあるときは、同じ所をもう一度${touch() ? '押す' : 'クリックする'}と、下の素材を選べます。`
            : null),
          after: (c) => { const x = mapSel().find((y) => y.k === 'stamp'); c.s.selId = x ? x.id : null; },
          demo: async (c) => { click(q('.map-tool[data-tool="select"]')); await wait(150); if (MAPV() && MAPV().selectStamps) MAPV().selectStamps([c.s.stampId]); },
          hint: '素材の真ん中あたりを押すと選べます。',
        },
        {
          screen: 'map', title: '名前を付ける',
          text: () => `${drawers() ? '下に出た' : '右の'}「詳細」の「名前」の欄に、地名を書きましょう。\n例：ルーネの町`,
          words: ['詳細'],
          skipIf: (c) => !c.s.selId,
          begin: (c) => { const st = stampOf(c.s.selId); c.n0 = st ? (st.name || '') : ''; },
          at: () => q('.map-inspector input[data-focus="1"]') || byTitle('パネルを表示/隠す'),
          goal: (c) => { const st = stampOf(c.s.selId); return !!st && !!(st.name || '').trim() && st.name !== c.n0; },
          settle: 1000,
          brief: '「名前」の欄に地名を書きます（例：ルーネの町）',
          demo: () => setValue(q('.map-inspector input[data-focus="1"]'), 'ルーネの町'),
          done: '名前を付けた素材は、地名として地図に出ます。設定資料の「場所」とも、つなげられます。',
        },
        {
          kind: 'info', screen: 'map', title: '地図の動かし方',
          at: () => q('.map-stage'),
          rect: mapVisible,
          text: () => (touch()
            ? '・2本の指で押したまま動かすと、地図が動きます。\n・2本の指を広げると拡大、すぼめると縮小します。\n・まちがえたら、上の {{undo:元に戻す}} で戻せます。'
            : '・ホイールを回すと、拡大・縮小します。\n・スペースキーを押したままドラッグすると、地図が動きます。\n・まちがえたら、Ctrl+Z か、上の {{undo:元に戻す}} で戻せます。'),
        },
        {
          kind: 'info', screen: 'map', title: 'ほかの道具',
          at: () => q('.map-tools'),
          text: 'ほかの道具では、次のことができます。\n・{{brush:陸}} {{wave:海・湖}} {{mountain:起伏}} {{layers:地面}}：なぞって、地形を描きます。\n・{{route:道・川}} {{polygon:領域}} {{text:文字}}：道や国の範囲、地名を描き込みます。\n・{{ruler:距離}}：2つの所の道のりと、旅の日数を測ります。',
        },
      ],
    },

    finish: {
      title: '保存・書き出し・採点', minutes: 2, mode: 'practice',
      desc: '作品をファイルに残す方法・採点・設定の場所を知って、作品の一覧に戻ります。',
      learned: ['{{download:書き出し・バックアップ}} で、作品をファイルに残す', '{{trophy:採点}} で、作品の採点', '{{sliders:設定}} で、文字の大きさやロックなどを変える', '{{home:作品}} で、作品の一覧に戻る'],
      setup: async () => { if (A().route === 'home') { A().navigate('write'); await wait(200); } },
      steps: [
        {
          title: '書き出しのメニューを開く',
          text: '画面の上の {{download:書き出し・バックアップ}} を押しましょう。',
          words: ['書き出し'],
          at: () => byTitle('書き出し・バックアップ'),
          goal: () => !!byText('.popmenu', 'バックアップ'),
          demo: () => click(byTitle('書き出し・バックアップ')),
        },
        {
          kind: 'info', title: 'バックアップと書き出し',
          at: () => byText('.popmenu .popmenu-item', 'バックアップ') || byTitle('書き出し・バックアップ'),
          text: '「作品のバックアップ」を押すと、作品をまるごと1つのファイルに保存します（いまは押さなくてかまいません）。\nブラウザのデータが消えても、このファイルから元に戻せます。ときどき保存しましょう。\n投稿サイト用の文章・Word・電子書籍・印刷も、ここからできます。',
          leave: () => document.querySelectorAll('.popmenu').forEach((m) => m.remove()),
        },
        {
          title: '作品を採点する',
          text: '{{trophy:採点}} を押しましょう。作品の「面白さ」「奇抜さ」「売れるか」を、10点満点で採点します。',
          words: ['採点'],
          at: () => q('.score-btn'),
          goal: () => !!modalTitled(/^作品の採点/),
          demo: () => click(q('.score-btn')),
          done: '練習帳はまだ短いので、点は低めに出ます。文章の形から数えた、目安の点です。',
        },
        {
          title: '採点を閉じる',
          text: '右上の {{x:閉じる}} を押して、閉じましょう。',
          skipIf: () => !modalTitled(/^作品の採点/),
          at: () => closeBtnOf(modalTitled(/^作品の採点/)),
          goal: () => !modalTitled(/^作品の採点/),
          demo: () => click(closeBtnOf(modalTitled(/^作品の採点/))),
        },
        {
          title: '設定を開く',
          text: () => `${navWhere()}の {{sliders:設定}} を押しましょう。`,
          at: () => q('.nav-settings'),
          goal: () => !!modalTitled(/^設定$/),
          demo: () => click(q('.nav-settings')),
          done: '文字の大きさ・画面の色（明るい・暗い）・空白の幅・パスワードのロックなどを、ここで変えます。',
        },
        {
          title: '設定を閉じる',
          text: '見終えたら、右上の {{x:閉じる}} で閉じましょう。\n変えた設定は、すぐに保存されます。',
          skipIf: () => !modalTitled(/^設定$/),
          at: () => closeBtnOf(modalTitled(/^設定$/)),
          goal: () => !modalTitled(/^設定$/),
          demo: () => click(closeBtnOf(modalTitled(/^設定$/))),
        },
        navStep('home', '作品', { title: '作品の一覧に戻る' }),
        {
          kind: 'info', screen: 'home', title: '自分の作品を始めるには',
          at: () => byText('.home .btn', '新しい作品'),
          text: '自分の小説は、{{plus:新しい作品}} から始めます。\n練習帳も、この一覧に出ています。いらなくなったら、練習帳の {{more:その他の操作}} から、ごみ箱へ移せます。',
        },
      ],
    },

    challenge: {
      title: '腕だめし（案内なし）', minutes: 3, mode: 'practice',
      desc: 'これまでに覚えた操作を、案内なしでやってみます。',
      learned: ['案内なしで、話を足す・傍点・設定資料・アイデアができた'],
      setup: async () => { if (A().route === 'home') { A().navigate('write'); await wait(200); } },
      steps: [
        {
          kind: 'check', title: '案内なしで、やってみよう',
          // スマートフォンでは、操作を始めるとカードが細い帯にたたまれる（place()）。そのことも先に知らせる
          text: () => 'これまでのレッスンで覚えた操作です。どの順でもかまいません。\nできたものから、印が付きます。わからないときは、{{ヒント}} を押します。'
            + (window.innerWidth < 640 ? '\n始めると、このカードは下の細い帯になります。帯を押すと、また開きます。' : ''),
          begin: (c) => {
            const p = P();
            c.ch = new Set(p.chapters.map((x) => x.id));
            c.places = entries('place').length;
            c.ideas = (p.ideas || []).length;
            c.emph = emphCount();
          },
          items: [
            { label: '新しい話を足して、名前を付ける', hint: '{{sidebar:話の一覧}} → {{plus:新しい話を追加}} → 本文の上の、話の名前の欄', test: (c) => P().chapters.some((x) => !c.ch.has(x.id) && (x.title || '').trim() && !DEFAULT_CH.test(x.title.trim())) },
            { label: '本文の言葉に、傍点を付ける（《《強調》》）', hint: '言葉を選んで、本文の上の {{傍点}}', test: (c) => emphCount() > c.emph },
            { label: '設定資料に「場所」を1つ作る', hint: '{{users:設定資料}} → {{map:場所}} → {{plus:追加}}', test: (c) => entries('place').length > c.places },
            { label: 'アイデアを1つメモする', hint: '{{bulb:アイデア}} → 書いて {{plus:メモする}}', test: (c) => ((P() && P().ideas) || []).length > c.ideas },
          ],
        },
      ],
    },

    // ───── 見学ツアー（サンプル作品の上で、くわしい機能を見て回る。読むだけ） ─────
    'tour-lore': {
      title: '見学：設定資料のくわしい機能', minutes: 2, mode: 'sample',
      desc: 'サンプル作品で、台詞集・出番表・相関図・世界観ルール・年表を見て回ります。',
      steps: [
        { route: 'lore', params: () => { const e = sampleEntry('セレナ') || sampleEntry('リオ'); return e ? { id: e.id } : {}; }, at: () => q('.lore-detail'), title: '項目の中身', text: '「照合」の印が付いた欄（年齢・一人称・髪や瞳の色など）は、本文と照らし合わせます。\n・関係と呼び方を書くと、台詞の呼び方の食い違いにも気づきます。\n・自分で描いた絵（立ち絵）も貼れます。相関図や資料にも出ます。' },
        { route: 'lore', params: () => { const e = sampleEntry('セレナ') || sampleEntry('リオ'); return e ? { id: e.id } : {}; }, at: () => byText('.lore-detail .form-section', '台詞集'), title: '台詞集', text: 'その人物の台詞を、話ごとに集めます。\n口調や一人称のぶれを、読み比べられます。' },
        { route: 'lore', params: () => ({}), prep: () => click(byText('.lore-tab', '出番表')), at: () => q('.cast-pane'), title: '出番表', text: 'だれが、どの話に何回出てくるかの表です。\n退場したあとに名前が出る話は、赤く示します。' },
        { route: 'lore', prep: () => click(byText('.lore-tab', '相関図')), at: () => q('.lore-detail'), title: '相関図', text: () => `人物どうしの関係を、図にします。\n人物を${touch() ? '指で動かして' : 'ドラッグして'}、配置を変えられます。PNG（画像）で保存もできます。` },
        { route: 'lore', prep: () => click(byText('.lore-tab', '世界観')), at: () => q('.lore-detail'), title: '世界観ルール', text: '舞台（日本・地球・別の惑星）・通貨・単位・暦・文明の水準・この世界にない言葉などを決める所です。\n決めておくと、次のような食い違いに気づけます。\n・本文の「円」「メートル」「月が二つ」など、舞台と合わない言葉\n・設定どうしの食い違い' },
        { route: 'lore', prep: () => click(byText('.lore-tab', '年表')), at: () => q('.timeline') || q('.tlb') || q('.lore-detail'), title: '年表', text: '出来事を、時期の順に並べます。\n・「王国暦312年」のように年を書くと、出来事の間（「15年後」など）を自動で出します。\n・場所を選ぶと、地図にも印が立ちます。\n・「世界ごとの段に分ける」を押すと、上の段に現代、下の段に異世界、のように分けて見られます。' },
      ],
    },
    'tour-creature': {
      title: '見学：生物の図', minutes: 2, mode: 'sample',
      desc: 'サンプル作品で、竜や魔獣の大きさの図・自分の絵・書き込み・大きさくらべを見ます。',
      steps: [
        { route: 'lore', params: () => { const e = sampleEntry('星喰らいの黒竜'); return e ? { id: e.id } : {}; }, at: () => q('.creature-fig .cf-stage'), title: '姿の図', text: '「全長」などの大きさの設定から、人や乗り物と並べた図を描きます。\n「旅客機ほど」「象の3倍」「五十歩」のような書き方でも、かまいません。' },
        { route: 'lore', at: () => q('.cf-art'), title: '自分で描いた絵を貼る', text: () => (touch() ? '「自分の絵を貼る」で、画像を選べます。コピーした絵は、「コピーした絵を貼る」で貼れます。' : '画像のファイルを選ぶか、図の枠に落とします。図の上で Ctrl+V を押しても、貼れます。') + '\n絵の白い背景は、自動で透明にします。設定の大きさで並べます。' },
        { route: 'lore', at: () => byText('.cf-actions button', '書き込み'), title: '書き込み', text: '図の上を押して、番号つきの説明（「霧を吸って光る目」など）を書き込めます。\nPNG（画像）で保存すると、説明も図の下に並びます。' },
        { route: 'lore', at: () => byText('.lore-detail .field', '全長'), title: '大きさ', text: '全長・高さ・翼を広げた幅・体重を書く欄です。図の大きさになります。\n本文の「全長十メートルの黒竜」のような描写とも、照らし合わせます。' },
        { route: 'lore', at: () => byText('.lore-detail .form-section', '生態'), title: '生態', text: '活動する時間・群れ・繁殖・季節の行動・鳴き声・体のしくみなどを書けます。\nAIに案を出してもらうこともできます（使わなくてもかまいません）。' },
        { route: 'lore', params: () => ({}), at: () => byText('.lore-list-pane button', '大きさくらべ'), title: '大きさくらべ', text: '作品の生物ぜんぶと人を、同じ縮尺で、小さい順に並べた図を出します。' },
      ],
    },
    'tour-map': {
      title: '見学：地図のくわしい機能', minutes: 2, mode: 'sample',
      desc: 'サンプル作品で、領域・詳細・到達圏（何日で行けるか）・地図の書き出しを見ます。',
      steps: [
        { route: 'map', at: () => q('.map-tool[data-tool="area"]'), title: '領域', text: '{{polygon:領域}} は、国や地方を囲んで色を塗る道具です。\n設定資料の生物を選ぶと、その生き物の「すみか」として網かけで描きます。' },
        { route: 'map', reveal: 'mapSheet', prep: () => { if (MAPV() && MAPV().selectStamps) MAPV().selectStamps([]); }, at: () => q('.map-inspector'), title: '詳細パネル', text: () => `${drawers() ? '下から出る' : ''}「詳細」には、次のものが出ます。\n・選んだものの設定\n・地名の一覧と「道のり表」（地名どうしが何日かかるか）\n・地図の設定（物語の足どり・年表の出来事・凡例・マス目の番地・「時代」など）` },
        { route: 'map', reveal: 'mapSheet', prep: () => {
          const p = P(); const m = p && p.maps[0]; const rune = sampleEntry('王都ルーネ');
          const st = m && rune ? m.stamps.find((s) => s.entryId === rune.id) : null;
          if (st && MAPV() && MAPV().selectStamps) MAPV().selectStamps([st.id]);
        }, at: () => q('.reach-pane'), title: '到達圏（ここから何日で行けるか）', text: '町や城を選んで「到達圏を表示」を押すと、徒歩・馬・馬車で何日で行ける範囲かを描きます。\nその中の地名を、日数つきで並べます。' },
        { route: 'map', at: () => byText('.map-topbar button', '書き出し') || byText('button', '書き出し'), title: '書き出し', text: '地図を、PNG・JPEG の画像にして保存します。\n凡例・縮尺・題名も入ります。印刷に使える大きさも選べます。' },
      ],
    },
  };
  // 体験レッスン（練習帳で操作する）と、見学ツアー（サンプル作品で見る）
  /** はじめて開いたときの、1分の練習（くわしいレッスンの並び ORDER には入れない） */
  const FIRST = 'first';
  const ORDER = ['basics', 'fix', 'lore', 'ideas', 'map', 'finish', 'challenge'];
  const TOURS_ORDER = ['tour-lore', 'tour-creature', 'tour-map'];
  // 前の版の名前で呼ばれたとき（「はじめての方へ」のツアーは、最初のレッスンに）
  const ALIAS = { intro: 'basics', write: 'basics', creature: 'tour-creature' };

  // ───── 終えたレッスンの記録（この端末のブラウザの中だけ） ─────
  function done() { return UI.lsGet('tsuzuri.toursDone', []) || []; }
  /** 「できました」のあと、自動で次の手順へ進むか（「使い方」の一覧で切り替える。はじめは進む） */
  const autoNext = () => UI.lsGet('tsuzuri.tourAuto', true) !== false;
  function markDone(id) { const d = done(); if (!d.includes(id)) { d.push(id); UI.lsSet('tsuzuri.toursDone', d); } }

  // ───── 画面に重ねる案内 ─────
  let cur = null;
  const HINT_MS = 20000; // これだけ待ってもできなければ、助言を出す
  const EDGE = 8; // 画面の端との余白
  const GAP = 12; // 指し示す所と吹き出しのあいだ（矢印が入る）
  const OVERLAYS = '.modal-overlay, .pv-overlay, .popmenu, .popover';
  // 操作のたびに様子を見る（欄に入った・出た＝キーボードが出る・しまう、も）
  const TOUCHED = ['input', 'keydown', 'click', 'pointerup', 'change', 'focusin', 'focusout'];
  const textEntry = (el) => !!el && (el.tagName === 'TEXTAREA' || el.isContentEditable || (el.tagName === 'INPUT' && /^(text|search|email|url|tel|number|password|)$/.test(el.type || '')));
  /** 書く所か（文字の欄そのもの、または本文の紙のように、中に書く欄があるもの） */
  const writable = (el) => !!el && (textEntry(el) || !!(el.querySelector && el.querySelector('textarea, [contenteditable="true"]')));

  // ───── 画面のキーボード（スマートフォン） ─────
  // 画面のキーボードは、見えている所（visual viewport）を縮める。ページの並び（layout viewport）は縮めないブラウザが多い
  // （MDN「VisualViewport」：the on-screen keyboard (OSK) can shrink the visual viewport without affecting the layout viewport）。
  // そこで、見えている所の高さを、キーボードの出ていないときの高さ（この幅でいちばん高かったとき）と比べる。
  // ページの並びごと縮めるブラウザでも、比べ方は同じでよい
  let tallest = { w: 0, h: 0 };
  function noteHeight() {
    const w = window.innerWidth;
    if (tallest.w !== w) tallest = { w, h: 0 }; // 向きを変えた・窓の幅を変えた：測り直す
    tallest.h = Math.max(tallest.h, window.innerHeight, document.documentElement.clientHeight || 0);
  }
  noteHeight();
  window.addEventListener('resize', noteHeight);
  /** 画面のキーボードが出ているか（指で操作する機器だけ。拡大しているときは、その分を戻して比べる） */
  function kbdOpen() {
    if (NS.Keyboard) return NS.Keyboard.isOpen();
    if (!touch()) return false;
    noteHeight();
    const vv = window.visualViewport;
    const seen = vv ? vv.height * (vv.scale || 1) : window.innerHeight;
    return seen < tallest.h * 0.82;
  }

  // 書いている欄の、カーソルのある行を測る（欄と同じ書式の、見えない写しの中で測る）
  const MIRROR_CSS = ['boxSizing', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
    'fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontFeatureSettings', 'fontKerning', 'letterSpacing', 'wordSpacing', 'lineHeight', 'textIndent', 'textTransform',
    'whiteSpace', 'wordBreak', 'overflowWrap', 'lineBreak', 'tabSize', 'textAlign'];
  let mirror = null;
  let mirrorMemo = null;
  /** カーソルのある行の、画面の上での四角（測れないときは null）。本文は、本文の画面の写しで測る（縦書きも） */
  function caretRect(el) {
    if (!el || !el.isConnected) return null;
    if (el.isContentEditable) {
      const sel = window.getSelection ? window.getSelection() : null;
      if (!sel || !sel.rangeCount) return null;
      const rr = sel.getRangeAt(0).getClientRects();
      const r = rr.length ? rr[rr.length - 1] : null;
      return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
    }
    if (el.tagName !== 'TEXTAREA') return null;
    const s = ed();
    if (s && s.textarea === el && W().caretRect) { const r = W().caretRect(); if (r) return r; }
    const cs = getComputedStyle(el);
    if (!/^horizontal/.test(cs.writingMode)) return null; // 縦書きは、写しが追いつくのを待つ
    const v = el.value || '';
    if (v.length > 60000) return null;
    const pos = typeof el.selectionEnd === 'number' ? el.selectionEnd : v.length;
    const width = el.clientWidth + (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0);
    const key = cs.font + '|' + width;
    let m = mirrorMemo;
    if (!m || m.el !== el || m.v !== v || m.pos !== pos || m.key !== key) {
      if (!mirror) {
        mirror = h('div', { 'aria-hidden': 'true' });
        Object.assign(mirror.style, { position: 'absolute', visibility: 'hidden', pointerEvents: 'none', left: '-10000px', top: '0', overflow: 'hidden', height: 'auto', borderStyle: 'solid', borderColor: 'transparent' });
      }
      MIRROR_CSS.forEach((p) => { mirror.style[p] = cs[p]; });
      mirror.style.boxSizing = 'border-box';
      mirror.style.width = width + 'px';
      if (!/^pre/.test(cs.whiteSpace)) mirror.style.whiteSpace = 'pre-wrap';
      mirror.textContent = v.slice(0, pos);
      const mark = h('span', null, '​');
      mirror.appendChild(mark);
      document.body.appendChild(mirror);
      // 文字の箱は行の高さより低いので、行の真ん中から、行の高さの分を取る
      const lh = lineH(cs);
      m = mirrorMemo = { el, v, pos, key, y: mark.offsetTop + mark.offsetHeight / 2 - lh / 2, lh, bt: parseFloat(cs.borderTopWidth) || 0 };
      mirror.remove();
      mirror.textContent = '';
    }
    const r = el.getBoundingClientRect();
    const top = r.top + m.bt + m.y - el.scrollTop;
    return { left: r.left, right: r.right, top, bottom: top + m.lh };
  }
  const lineH = (cs) => { const v = parseFloat(cs.lineHeight); return v > 0 ? v : (parseFloat(cs.fontSize) || 16) * 1.5; };
  /** いま書いている所：小さな欄なら欄そのもの。本文のような大きな欄なら、カーソルのある行と、その1つ前の行（書いたばかりの所） */
  function writingZone(fe, band) {
    const fr = fe.getBoundingClientRect();
    if (fr.height < (band.bottom - band.top) * 0.4) return fr;
    const cr = caretRect(fe);
    if (!cr) return null;
    const lh = Math.max(lineH(getComputedStyle(fe)), cr.bottom - cr.top);
    const mid = (cr.top + cr.bottom) / 2;
    return { left: fr.left, right: fr.right, top: mid - lh * 1.5, bottom: mid + lh / 2 };
  }

  /** 文字を打つ手順か（腕だめしも含む）。スマートフォンでキーボードが出ている間は、吹き出しを1行の帯にする */
  const typingStep = (st) => !!st && (st.kind === 'check' || !!st.brief || !!st.settle);

  /** 読み上げ用（画面には出さない）。手順が替わった・できたことを、画面の読み上げに知らせる */
  function announce(msg) {
    const c = cur;
    if (!c || !c.live) return;
    c.live.textContent = '';
    setTimeout(() => { if (cur === c) c.live.textContent = msg; }, 60);
  }

  async function start(id, opts) {
    opts = opts || {};
    id = ALIAS[id] || id;
    const L = LESSONS[id];
    if (!L) return;
    const carried = cur ? cur.prev : null;
    stop(true);
    // 開いているダイアログ・メニューは閉じる（案内する所に重ならないように）
    document.querySelectorAll(OVERLAYS).forEach((o) => o.remove());
    UI.hideToast();
    // はじめて開いたときは、始めるかどうかを先に聞く（Apple HIG：オンボーディングは任意に）
    if (opts.auto && !(await welcome(!!opts.renewed))) return;
    const app = A();
    const own = app.project && !isPractice(app.project) && !isSample(app.project) ? { id: app.project.id, title: app.project.title } : null;
    const prev = own || opts.prev || carried || null;
    try {
      if (L.mode === 'practice') await openPractice();
      else if (L.mode === 'sample') await ensureSample();
    } catch (e) {
      console.error(e);
      UI.toast((L.mode === 'practice' ? '練習帳' : 'サンプル作品') + 'を開けませんでした：' + e.message, 'error');
      return;
    }
    mount(id, L, prev);
    const c = cur;
    if (L.setup) { try { await L.setup(c.shared); } catch (e) { console.error(e); } }
    if (cur !== c) return;
    await show(0);
  }

  function mount(id, L, prev) {
    const layer = h('div', { class: 'tour-layer' + (L.mode === 'sample' ? ' tour-sample' : '') });
    const ring = h('div', { class: 'tour-ring', 'aria-hidden': 'true', hidden: true });
    const pop = h('div', { class: 'tour-pop', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'tour-title', tabindex: '-1' });
    // 吹き出しの中にいるときだけ、Esc で練習を終える（アプリの Esc（ダイアログを閉じるなど）とぶつからないように）
    pop.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); stop(); } });
    // 「できました」のカードを押したら（ボタンのほか）、自動で次へ進むのを止める。読み終えたら「次へ」で進む
    // （WCAG 2.2.1 Timing Adjustable：読み終える前に変わる内容も、時間の制限。止められるようにする）
    pop.addEventListener('pointerdown', (e) => {
      const c = cur;
      if (!c || c.pop !== pop || c.state !== 'success' || !c.advance || (e.target.closest && e.target.closest('button'))) return;
      clearTimeout(c.advance);
      c.advance = 0;
      const t = pop.querySelector('.tour-auto');
      if (t) t.textContent = '止めました。読み終えたら「次へ」を押します。';
    });
    const arrow = h('div', { class: 'tour-arrow', 'aria-hidden': 'true', hidden: true });
    const live = h('div', { class: 'tour-live', 'aria-live': 'polite', role: 'status' });
    layer.append(ring, pop, live);
    document.body.appendChild(layer);
    document.documentElement.classList.add('touring');
    cur = { id, L, i: -1, step: null, ctx: null, shared: {}, state: 'loading', layer, ring, pop, arrow, live, el: null, token: 0, t0: 0, lastInput: 0, prev, raf: 0 };
    const c = cur;
    c.onAny = (e) => {
      if (cur !== c) return;
      if ((e.type === 'input' || e.type === 'keydown') && !c.layer.contains(e.target)) c.lastInput = Date.now();
      // 吹き出しを押して広げたあと、また書き始めたら（欄に入り直したら）、小さく戻す（書いている所を隠したままにしない）
      if ((e.type === 'input' || (e.type === 'focusin' && textEntry(e.target))) && touch() && !c.layer.contains(e.target)) c.userOpen = false;
      // 腕だめし（スマートフォン）：カードの外を押して操作を始めたら、カードを下の細い帯にたたむ（帯を押すと開く）
      if (e.type === 'click' && c.state === 'check' && window.innerWidth < 640 && !c.layer.contains(e.target)) { c.folded = true; c.userOpen = false; c.userMin = null; }
      schedule();
    };
    c.onMove = () => schedule();
    TOUCHED.forEach((t) => document.addEventListener(t, c.onAny, true));
    window.addEventListener('resize', c.onMove);
    window.addEventListener('scroll', c.onMove, true);
    if (window.visualViewport) { window.visualViewport.addEventListener('resize', c.onMove); window.visualViewport.addEventListener('scroll', c.onMove); }
    // キーボードが出入りして、アプリを見えている所に合わせ直したとき（スクロールの知らせは来ない）
    window.addEventListener('tsuzuri:viewport', c.onMove);
    loop();
  }

  /** 案内を閉じる（silent：知らせを出さない） */
  function stop(silent) {
    const c = cur;
    if (!c) return;
    cur = null;
    clearTimeout(c.timer);
    clearTimeout(c.advance);
    if (c.raf) cancelAnimationFrame(c.raf);
    TOUCHED.forEach((t) => document.removeEventListener(t, c.onAny, true));
    window.removeEventListener('resize', c.onMove);
    window.removeEventListener('scroll', c.onMove, true);
    window.removeEventListener('tsuzuri:viewport', c.onMove);
    if (window.visualViewport) { window.visualViewport.removeEventListener('resize', c.onMove); window.visualViewport.removeEventListener('scroll', c.onMove); }
    if (c.revealed) { try { REVEAL[c.revealed].close(); } catch (e) { /* なし */ } }
    c.layer.remove();
    document.documentElement.classList.remove('touring');
    if (silent === true || c.state === 'end') return;
    // 途中で閉じたとき：どこから続けられるか、元の作品へ戻るボタン
    UI.toast(c.L.mode === 'sample' ? '見学ツアーを閉じました' : `練習を中断しました。${whereHelp()}から、いつでも続きができます`, 'info',
      c.prev ? { label: `「${c.prev.title}」に戻る`, onClick: () => A().openProject(c.prev.id) } : null);
  }

  function loop() {
    const c = cur;
    if (!c) return;
    c.timer = setTimeout(loop, 250);
    tick();
  }
  function schedule() {
    const c = cur;
    if (!c || c.raf) return;
    c.raf = requestAnimationFrame(() => { if (cur !== c) return; c.raf = 0; tick(); });
  }

  /** i 番目の手順を出す（back：「戻る」で来たとき。もうできている手順も、とばさずに出す） */
  async function show(i, back) {
    const c = cur;
    if (!c) return;
    const L = c.L;
    if (c.step && c.step.leave) { try { c.step.leave(c.ctx); } catch (e) { /* なし */ } }
    if (i >= L.steps.length) { finishLesson(); return; }
    const token = ++c.token;
    const st = L.steps[i];
    clearTimeout(c.advance);
    Object.assign(c, { i, step: st, ctx: { s: c.shared }, el: null, hinted: false, nudged: null, userMin: null, userOpen: false, folded: false, typeAt: null, t0: Date.now(), state: 'loading', away: null, scrolledFor: null, checks: null, back: !!back });
    c.ring.classList.remove('ok');
    c.pop.classList.add('loading');
    let skip = false;
    try { skip = !!(st.skipIf && st.skipIf(c.ctx)); } catch (e) { skip = false; }
    if (skip) { show(i + 1); return; }
    if (L.mode === 'sample') await prepareSample(c, st, token);
    if (cur !== c || token !== c.token) return;
    try { if (st.setup) await st.setup(c.ctx); } catch (e) { console.error(e); }
    if (cur !== c || token !== c.token) return;
    try { if (st.begin) st.begin(c.ctx); } catch (e) { console.error(e); }
    let already = false;
    if (st.goal) { try { already = !!st.goal(c.ctx); } catch (e) { already = false; } }
    // 始めた時にもうできている手順は、とばす（説明が要るものは、読む手順として出す）
    if (already && !st.ifDone && !back) { show(i + 1); return; }
    c.already = already;
    c.state = st.kind === 'check' ? 'check' : st.goal && !already ? 'doing' : 'info';
    c.el = findTarget();
    render();
    if (c.el) reveal(c.el);
    place();
    c.pop.classList.remove('loading');
    announce(`${L.title}、${i + 1}番目。${pick(st.title, c.ctx)}。${plain(stepText(st, c))}`);
  }

  /** 見学ツアー：その手順の画面を開き、閉じた引き出しを開いてから指し示す */
  async function prepareSample(c, st, token) {
    const app = A();
    const params = st.params ? st.params() : null;
    if (c.revealed && c.revealed !== st.reveal) { try { REVEAL[c.revealed].close(); } catch (e) { /* なし */ } c.revealed = null; await wait(150); }
    if (st.route && (app.route !== st.route || (params && (params.id || '') !== ((app.params || {}).id || '')))) {
      app.navigate(st.route, params || {});
      await wait(350);
    }
    if (cur !== c || token !== c.token) return;
    try { if (st.prep) await st.prep(); } catch (e) { /* 案内を続ける */ }
    await wait(st.prep ? 250 : 30);
    let el = st.at ? await waitFor(st.at, st.reveal ? 500 : 1800) : null;
    if (!el && st.reveal && REVEAL[st.reveal] && c.revealed !== st.reveal) {
      try { REVEAL[st.reveal].open(); c.revealed = st.reveal; } catch (e) { /* なし */ }
      el = await waitFor(st.at, 1500);
    }
  }

  function findTarget() {
    const c = cur;
    if (!c || !c.step || !c.step.at || c.state === 'end') return null;
    try { return vis(c.step.at(c.ctx)); } catch (e) { return null; }
  }
  const stepText = (st, c) => {
    if (c.already && st.ifDone) return String(pick(st.ifDone, c.ctx) || '');
    const t = String(pick(st.text, c.ctx) || '');
    return c.already && c.back && st.goal ? t + '\n（この手順は、もうできています。「次へ」で進めます）' : t;
  };

  /** 練習帳でない作品・ちがう画面にいるときの案内 */
  function awayOf(c) {
    const st = c.step;
    if (!st || c.state === 'end' || c.state === 'success') return null;
    if (c.L.mode === 'practice' && !inPractice()) return { key: 'practice', msg: '練習は「練習帳」の中で行います（あなたの作品は変わりません）。', label: '練習帳に戻る', go: () => openPractice() };
    const scr = pick(st.screen, c.ctx);
    if (scr && A().route !== scr) return { key: 'screen:' + scr, msg: `この手順は「${ROUTE_LABEL[scr]}」の画面で行います。`, label: `「${ROUTE_LABEL[scr]}」に戻る`, go: () => A().navigate(scr) };
    // スマートフォンでキーボードが出ている間は、下の列（と、書く画面以外では上の帯）をしまっている（js/keyboard.js・css の kbd-up）。
    // 押す所がそこにあって見えないときは、キーボードをしまうように知らせる（しまえば、しまった物はすぐに戻る）
    if (st.at && navBottom() && NS.Keyboard && NS.Keyboard.isUp() && !findTarget()) {
      return {
        key: 'kbd', msg: 'キーボードが出ている間は、画面の一部（下の列など）をしまっています。キーボードをしまうと、押す所が出ます。', label: 'キーボードをしまう',
        go: () => { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); },
      };
    }
    return null;
  }

  /** 定期的に（と、操作のたびに）様子を見る：できたか・指し示す所・吹き出しの位置 */
  function tick() {
    const c = cur;
    if (!c || c.state === 'loading') return;
    // ロックの画面が出ている間は隠す（ロックの画面の上に出さない）
    const locked = !!document.querySelector('.lock-screen, .lock-cover');
    // レッスンを終えたカードは、ダイアログやメニューを開いている間は隠す（「練習帳をごみ箱へ」の確かめなどのボタンに重ねない）。閉じるとまた出す
    const covering = c.state === 'end' && !!document.querySelector(OVERLAYS);
    c.layer.hidden = locked || covering;
    if (locked || covering) return;
    const el = findTarget();
    if (el !== c.el) { c.el = el; if (el) reveal(el); }
    const away = awayOf(c);
    if ((away && away.key) !== (c.away && c.away.key)) { c.away = away; renderAway(); }
    const st = c.step;
    if (c.state === 'doing' && st.goal) {
      let ok = false;
      try { ok = !!st.goal(c.ctx); } catch (e) { ok = false; }
      if (ok && (!st.settle || Date.now() - c.lastInput >= st.settle)) { succeed(); return; }
      if (!c.hinted && Date.now() - c.t0 > HINT_MS) { c.hinted = true; renderHint(); }
      // 操作が少しずれたとき（ちがう物を選んだなど）は、待たずにその場で知らせる
      let nudge = null;
      if (st.nudge) { try { nudge = pick(st.nudge, c.ctx) || null; } catch (e) { nudge = null; } }
      if (nudge !== (c.nudged || null)) { c.nudged = nudge; renderHint(); }
    } else if (c.state === 'check') {
      tickChecks();
    }
    place();
  }

  /** 指し示す所が画面の外なら、見える所まで動かす（同じ所は一度だけ。文字を打っている間は動かさない） */
  function reveal(el) {
    const c = cur;
    if (!c || c.scrolledFor === el) return;
    c.scrolledFor = el;
    // その欄で文字を打っている間は動かさない（打っている所が動かないように）。
    // 前の手順の欄に文字を打ったまま次の手順になったときは、次に書く欄が画面の外なら、見える所へ動かす
    const a = document.activeElement;
    const sheetOf = (x) => (x && x.closest ? x.closest('.editor-sheet') : null);
    if (touch() && textEntry(a) && (a === el || el.contains(a) || (sheetOf(a) && sheetOf(a) === sheetOf(el)))) return;
    const r = el.getBoundingClientRect();
    const band = usable();
    const vw = window.innerWidth;
    const vh = band.bottom - band.top;
    const out = r.bottom < band.top + 56 || r.top > band.bottom - 60 || r.right < 0 || r.left > vw;
    const tall = r.height > vh * 0.6;
    // スマートフォン：吹き出しは画面の下の端（指す所が下にあるときは上の端）に置く。
    // 指す所を画面の真ん中へ動かすと、吹き出しに隠れることがある。吹き出しに隠れない所へ動かす
    if (vw < 640 && !tall && roomFor(c, el, r, band)) return;
    if (out || (!tall && (r.top < band.top + 48 || r.bottom > band.bottom - 8))) {
      try { el.scrollIntoView({ block: tall ? 'start' : 'center', inline: 'nearest' }); } catch (e) { el.scrollIntoView(); }
    }
  }

  /** el を中で動かせる（縦に送れる）いちばん近い入れ物。なければ null */
  function scrollerOf(el) {
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (p === document.body || p === document.documentElement) break;
      const oy = getComputedStyle(p).overflowY;
      if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && p.scrollHeight > p.clientHeight + 1) return p;
    }
    const se = document.scrollingElement;
    return se && se.scrollHeight > se.clientHeight + 1 ? se : null;
  }
  /**
   * スマートフォン：吹き出しに隠れない所（place() と同じ決め方）。吹き出しを下の端に置くときは、その上（above）。
   * 上の端に置くときは、その下（below）。ph は吹き出しの高さ
   */
  function freeZones(band, ph) {
    return {
      above: { top: band.top, bottom: band.bottom - EDGE - ph - GAP },
      below: { top: band.top + EDGE + ph + GAP, bottom: band.bottom },
    };
  }
  /** el の入れ物を縦に送って、r（el の範囲）を zone の中に見せる。もう中にあるか、送ったら true。送れない・入らないなら false */
  function scrollInto(el, r, zone) {
    const sc = scrollerOf(el);
    if (!sc) return false;
    const sr = sc === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : sc.getBoundingClientRect();
    const a = Math.max(zone.top, sr.top) + 4; const b = Math.min(zone.bottom, sr.bottom) - 4;
    if (b - a < r.height + 8) return false;
    if (r.top >= a && r.bottom <= b) return true;
    const d = (r.top + r.bottom) / 2 - (a + b) / 2;
    const before = sc.scrollTop;
    try { sc.scrollBy({ top: d, behavior: 'instant' }); } catch (e) { sc.scrollTop += d; }
    return sc.scrollTop !== before;
  }
  /**
   * スマートフォン：手順を出すとき、指す所（小さな欄・ボタン）を、吹き出しに隠れない所へ動かす（ふつうは吹き出しを下の端に置くので、その上へ）。
   * もう隠れない所にあるか、動かしたら true。動かす先がなければ false（ふつうの動かし方にまかせる）
   */
  function roomFor(c, el, r, band) {
    if (!c.pop || el.closest('#sidebar, .tour-layer')) return false;
    const ph = c.pop.offsetHeight;
    if (!ph || !scrollerOf(el)) return false;
    // 横に並ぶ列（分類のタブなど）で、画面の外にあるときは、先に横へ動かす
    if (r.left < 0 || r.right > window.innerWidth) {
      try { el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* なし */ }
      r = el.getBoundingClientRect();
    }
    const z = freeZones(band, ph);
    // 上の端のすぐ下（見出しの列のそば）は、押しにくいので少し空ける
    const zones = [{ top: z.above.top + 48, bottom: z.above.bottom }, z.below];
    if (zones.some((q2) => r.top >= q2.top && r.bottom <= q2.bottom)) return true;
    return zones.some((q2) => scrollInto(el, r, q2));
  }

  /**
   * スマートフォン：吹き出し（top から高さ ph）が、指す所（kind='target'）か、隠さないでという所（kind='keep'）の r に重なるとき
   * （助言が出て吹き出しが高くなったときなど）、吹き出しに隠れない所へ、それを動かす。いまの吹き出しの反対側を先に試し、
   * 入らなければ、もう一方の側へ（吹き出しは place() で、そちらの端へ移る）。
   * 手順に room があれば、それで動かす（地図：地図を動かす。true＝動かせた・false＝その所へは動かせない）。
   * ないときは、指す所の入れ物を縦に送る。同じ手順・同じ置き方では一度だけ
   */
  function makeRoom(c, el, r, top, ph, kind) {
    const key = `${c.i}:${kind}:${Math.round(top)}:${Math.round(ph)}`;
    if (c.roomKey === key) return;
    c.roomKey = key;
    const band = usable();
    const z = freeZones(band, ph);
    const onTop = top < band.bottom - EDGE - ph - 1;
    // 隠さないでという所（keep）は、吹き出しの置き場所を決める物ではないので、いまの吹き出しの反対側だけ
    const order = onTop ? [z.below, z.above] : [z.above, z.below];
    const zones = (kind === 'keep' ? order.slice(0, 1) : order).filter((q2) => q2.bottom - q2.top >= r.height + 8);
    for (const zone of zones) {
      let moved = null;
      try { moved = c.step && c.step.room ? c.step.room(c.ctx, zone, el, kind) : null; } catch (e) { console.error(e); return; }
      if (moved === true) return;
      if (moved === false) continue;
      if (kind !== 'target') return;
      if (scrollInto(el, r, zone)) return;
    }
  }

  /** 指し示す所が、ダイアログなどの下に隠れているか（吹き出しは数えない） */
  function covered(el, host) {
    const vw = window.innerWidth; const vh = window.innerHeight;
    let r = el.getBoundingClientRect();
    // 見えている帯（スマートフォンの下の列・キーボードを除く）に入っている所だけで調べる（帯の外にはみ出た所を、隠れているとしない）。
    // 帯の外にしかない物（下の列のボタンなど）は、そのまま調べる
    const band = usable();
    const t = Math.max(r.top, band.top); const b = Math.min(r.bottom, band.bottom);
    if (b - t >= 8) r = { left: r.left, right: r.right, width: r.width, top: t, height: b - t };
    const box = host || el;
    // 吹き出し・輪（.tour-layer）は数えない：その下にある物を見る。
    // （吹き出しが指す所に重なったとき、吹き出しだけを見て「隠れていない」とすると、吹き出しが上下に行き来し、輪が点滅する）
    const hitAt = (x, y) => {
      const all = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [document.elementFromPoint(x, y)];
      for (const e of all) if (e && !e.closest('.tour-layer')) return e;
      return null;
    };
    let seen = 0;
    for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.3], [0.75, 0.3], [0.25, 0.7], [0.75, 0.7]]) {
      const x = r.left + r.width * fx; const y = r.top + r.height * fy;
      if (x < 1 || y < 1 || x > vw - 1 || y > vh - 1) continue;
      const hit = hitAt(x, y);
      if (!hit) continue;
      seen++;
      if (box === hit || box.contains(hit) || hit.contains(box)) return false;
    }
    return seen > 0;
  }

  // ───── 吹き出しの中身 ─────
  function head(c) {
    const n = c.L.steps.length;
    const min = btn('', { icon: 'minus', ghost: true, small: true, class: 'tour-min-btn', title: '小さくする', onClick: () => setMin(!['min', 'fold'].some((k) => c.pop.classList.contains(k))) });
    return h('div', { class: 'tour-head' },
      h('span', { class: 'tour-count' },
        h('span', { class: 'tour-name' }, c.L.title),
        c.state === 'end' || n < 2 ? null : h('span', { class: 'tour-num' }, `${c.i + 1} / ${n}`)),
      c.state === 'end' ? null : min,
      btn('', { icon: 'x', ghost: true, small: true, class: 'tour-close', title: c.L.mode === 'sample' ? 'ツアーを閉じる' : '練習を終える', onClick: () => stop() }));
  }
  function dots(c) {
    const n = c.L.steps.length;
    if (n < 2) return null;
    return h('div', { class: 'tour-dots', 'aria-hidden': 'true' }, c.L.steps.map((_, k) => h('span', { class: 'tour-dot' + (k === c.i ? ' on' : k < c.i ? ' past' : '') })));
  }

  function render() {
    const c = cur;
    if (!c) return;
    const st = c.step;
    UI.clear(c.pop);
    c.pop.className = 'tour-pop';
    c.pop.classList.toggle('tour-do', c.state === 'doing');
    c.pop.classList.toggle('tour-checklist', c.state === 'check');
    const kind = c.state === 'doing' ? h('span', { class: 'tour-kind' }, icon('hand', 13), 'やってみよう') : null;
    // 腕だめし：できた数（帯にたたんでいても見えるように、見出しに添える）
    c.checkSum = c.state === 'check' ? h('span', { class: 'tour-check-sum' }) : null;
    // 帯（キーボードが出ている間）に出すひとこと。なければ見出しを出す
    const brief = typingStep(st) ? String(pick(st.brief, c.ctx) || '') : '';
    const title = h('h3', { class: 'tour-title' + (brief ? ' has-brief' : ''), id: 'tour-title' }, kind, h('span', { class: 'tour-title-text' }, pick(st.title, c.ctx)),
      brief ? h('span', { class: 'tour-brief', 'aria-hidden': 'true' }, brief) : null, c.checkSum);
    c.awayBox = h('div', { class: 'tour-away', hidden: true });
    c.hintBox = h('div', { class: 'tour-hint', hidden: true });
    const body = [title, h('div', { class: 'tour-text' }, rich(stepText(st, c)))];
    if (c.state === 'check') body.push(c.checkList = h('ul', { class: 'tour-checks' }));
    const actions = h('div', { class: 'tour-actions' });
    const back = c.i > 0 ? btn('戻る', { ghost: true, small: true, class: 'tour-back', onClick: () => show(prevIndex(), true) }) : h('span');
    if (c.state === 'doing') {
      const right = h('div', { class: 'tour-actions-r' });
      if (st.demo && c.L.mode === 'practice') right.appendChild(btn('お手本', { small: true, class: 'tour-demo', title: 'この手順を、代わりにやって見せます', onClick: () => runDemo() }));
      right.appendChild(btn('とばす', { ghost: true, small: true, class: 'tour-skip', title: 'この手順をとばして、次へ進みます', onClick: () => show(c.i + 1) }));
      actions.append(back, right);
    } else if (c.state === 'check') {
      actions.append(back, h('div', { class: 'tour-actions-r' },
        btn('ヒント', { ghost: true, small: true, class: 'tour-hint-btn', onClick: () => { c.pop.classList.toggle('show-hints'); place(); } }),
        btn('終える', { small: true, class: 'tour-skip', title: '腕だめしを終えます', onClick: () => finishLesson() })));
    } else {
      const last = c.i >= c.L.steps.length - 1;
      actions.append(back, btn(pick(st.next, c.ctx) || (last ? 'おわる' : '次へ'), { primary: true, small: true, class: 'tour-next', onClick: () => show(c.i + 1) }));
    }
    // 困ったとき：20秒待たなくても、押せばすぐに助言を出す（WCAG 3.3.5：obtain it whenever they require it）。
    // 名前は短く（スマートフォンで、ことばの説明と1行に並ぶように）
    c.helpBtn = c.state === 'doing' && (st.hint || (st.demo && c.L.mode === 'practice'))
      ? btn('困ったとき', { ghost: true, small: true, icon: 'bulb', class: 'tour-help-btn', title: 'どうすればよいかの助言を出します', onClick: () => { c.hinted = true; renderHint(); } })
      : null;
    // ことばの説明と「困ったとき」は、説明のすぐ下の1行にまとめる（スマートフォンで、吹き出しを高くしすぎない）
    const words = wordsBox(st, c);
    const aids = words || c.helpBtn ? h('div', { class: 'tour-aids' }, words, c.helpBtn) : null;
    const dd = dots(c);
    const foot = dd ? h('div', { class: 'tour-foot' }, dd) : null;
    // （append は null を「null」という文字にするので、ないものは除く）
    c.pop.append(...[c.arrow, head(c), h('div', { class: 'tour-body' }, body, aids, c.awayBox, c.hintBox), foot, actions].filter(Boolean));
    // 小さくした吹き出しは、押すと元に戻る（ボタンを押したときは、そのボタンの働きだけ。「次へ」などで次の手順を広げて出さない）。
    // 「小さくする」の絵は押したとたんに入れ替わる（押した所が文書から外れる）ので、押した所の並びは composedPath() で調べる
    c.pop.onclick = (e) => {
      if (!['min', 'slim', 'kbd'].some((k) => c.pop.classList.contains(k))) return;
      const onBtn = e.composedPath().some((n) => n.tagName === 'BUTTON' || (n.classList && n.classList.contains('btn')));
      if (!onBtn) setMin(false);
    };
    if (c.state === 'check') { c.checks = null; tickChecks(true); }
    c.away = null;
    const away = awayOf(c);
    if (away) { c.away = away; renderAway(); }
    focusPop(c);
  }
  /** キーボードで吹き出しを使っていた人のために、作り直した吹き出しへフォーカスを移す（書いている欄からは奪わない） */
  function focusPop(c) {
    const a = document.activeElement;
    if (a && a !== document.body && a.isConnected && !c.layer.contains(a)) return;
    try { c.pop.focus({ preventScroll: true }); } catch (e) { /* なし */ }
  }
  /** 「戻る」：とばす手順を飛ばして、1つ前の手順へ */
  function prevIndex() {
    const c = cur;
    for (let k = c.i - 1; k >= 0; k--) {
      const st = c.L.steps[k];
      let skip = false;
      try { skip = !!(st.skipIf && st.skipIf({ s: c.shared })); } catch (e) { skip = false; }
      if (!skip) return k;
    }
    return 0;
  }
  function renderAway() {
    const c = cur;
    if (!c || !c.awayBox) return;
    UI.clear(c.awayBox);
    const a = c.away;
    c.awayBox.hidden = !a;
    c.pop.classList.toggle('is-away', !!a);
    if (!a) return;
    c.awayBox.append(h('p', null, a.msg), btn(a.label, { small: true, primary: true, class: 'tour-away-btn', onClick: async () => { try { await a.go(); } catch (e) { console.error(e); } schedule(); } }));
    if (c.pop.classList.contains('min')) setMin(false);
  }
  /** 助言：その場の助言（nudge）か、しばらくできないときの助言（hint）と「お手本」のすすめ */
  function renderHint() {
    const c = cur;
    if (!c || !c.hintBox) return;
    const st = c.step;
    const hint = c.nudged || (c.hinted ? pick(st.hint, c.ctx) : null);
    const demo = c.hinted && st.demo && c.L.mode === 'practice';
    UI.clear(c.hintBox);
    c.hintBox.hidden = !hint && !demo;
    if (!c.hintBox.hidden) {
      c.hintBox.append(icon('bulb', 15), h('span', null, inline(hint || ''), demo ? [hint ? ' ' : '', ...inline('{{お手本}} を押すと、代わりにやって見せます。')] : null));
      if (c.nudged) announce(plain(c.nudged));
    }
    if (c.helpBtn) c.helpBtn.hidden = !!c.hinted;
    const d = c.pop.querySelector('.tour-demo');
    if (d) d.classList.toggle('suggest', !!demo);
    place();
  }
  async function runDemo() {
    const c = cur;
    if (!c || !c.step || !c.step.demo) return;
    // お手本は練習帳の中だけ（自分の作品を変えない）
    if (c.L.mode === 'practice' && !inPractice()) { await openPractice(); return; }
    const scr = pick(c.step.screen, c.ctx);
    if (scr && A().route !== scr) { A().navigate(scr); await wait(250); }
    try { await c.step.demo(c.ctx); } catch (e) { console.error(e); }
    schedule();
  }
  function setMin(on) {
    const c = cur;
    if (!c) return;
    c.userMin = !!on;
    c.userOpen = !on;
    place();
  }

  /** できたとき：「できました」と知らせて、少し待って次へ */
  function succeed() {
    const c = cur;
    const st = c.step;
    c.state = 'success';
    // できたことは、たたんでいても開いて見せる
    c.userMin = null;
    c.userOpen = false;
    try { if (st.after) st.after(c.ctx); } catch (e) { console.error(e); }
    const note = String(pick(st.done, c.ctx) || '');
    const said = plain(note);
    const auto = autoNext();
    UI.clear(c.pop);
    c.pop.className = 'tour-pop tour-success';
    c.pop.append(c.arrow, head(c), h('div', { class: 'tour-body' },
      h('h3', { class: 'tour-title tour-ok' + (note ? ' has-brief' : ''), id: 'tour-title' }, icon('check', 18), h('span', { class: 'tour-title-text' }, 'できました！'),
        note ? h('span', { class: 'tour-brief', 'aria-hidden': 'true' }, said) : null),
      note ? h('div', { class: 'tour-text' }, rich(note)) : null,
      auto ? h('p', { class: 'tour-auto small muted' }, 'まもなく次の手順へ進みます。このカードを押すと止まります。') : null), dots(c) || '',
    h('div', { class: 'tour-actions' }, h('span'), btn(c.i >= c.L.steps.length - 1 ? 'おわる' : '次へ', { primary: true, small: true, class: 'tour-next', onClick: () => show(c.i + 1) })));
    c.ring.classList.add('ok');
    place();
    focusPop(c);
    announce('できました。' + said);
    const token = c.token;
    // 添えた一言を読めるだけ待つ（長いほど長く。最長9秒）。「使い方」で、自動で進まないようにもできる
    c.advance = auto ? setTimeout(() => { if (cur === c && c.token === token && c.state === 'success') show(c.i + 1); }, Math.min(9000, 1500 + said.length * 90)) : 0;
  }

  /** 腕だめし：できたものに印を付ける。全部できたらおしまい */
  function tickChecks(force) {
    const c = cur;
    const st = c.step;
    const res = st.items.map((it) => { try { return !!it.test(c.ctx); } catch (e) { return false; } });
    const key = res.join(',');
    if (!force && key === c.checks) return;
    const before = c.checks ? c.checks.split(',').filter((x) => x === 'true').length : 0;
    c.checks = key;
    UI.clear(c.checkList);
    st.items.forEach((it, k) => c.checkList.appendChild(h('li', { class: res[k] ? 'ok' : '' },
      h('span', { class: 'tour-check-box', 'aria-hidden': 'true' }, res[k] ? icon('check', 14) : null),
      h('span', null, h('span', { class: 'tour-check-label' }, it.label, h('span', { class: 'visually-hidden' }, res[k] ? '（できました）' : '（まだ）')),
        h('span', { class: 'tour-check-hint small muted' }, inline(it.hint))))));
    const n = res.filter(Boolean).length;
    if (c.checkSum) c.checkSum.textContent = `${n} / ${res.length}`;
    if (n > before && !force) {
      announce(`できました。${n} / ${res.length}`);
      // できた数を、少しの間だけ緑にして知らせる（帯にたたんでいても、できたことがわかるように）
      if (c.checkSum) { c.checkSum.classList.remove('got'); void c.checkSum.offsetWidth; c.checkSum.classList.add('got'); }
    }
    if (n === res.length) {
      c.state = 'success';
      setTimeout(() => { if (cur === c) finishLesson(); }, 900);
    }
  }

  /** レッスンを終えたとき：できるようになったことを並べ、次のレッスンをすすめる */
  function finishLesson() {
    const c = cur;
    if (!c) return;
    if (c.step && c.step.leave) { try { c.step.leave(c.ctx); } catch (e) { /* なし */ } }
    if (c.revealed) { try { REVEAL[c.revealed].close(); } catch (e) { /* なし */ } c.revealed = null; }
    markDone(c.id);
    c.state = 'end';
    c.step = null;
    c.el = null;
    c.ring.hidden = true;
    const list = c.L.mode === 'sample' ? TOURS_ORDER : ORDER;
    const d = done();
    const nextId = list.slice(list.indexOf(c.id) + 1).concat(list.slice(0, list.indexOf(c.id))).find((k) => !d.includes(k)) || null;
    const allDone = c.L.mode === 'practice' && ORDER.every((k) => d.includes(k));
    UI.clear(c.pop);
    c.pop.className = 'tour-pop tour-end';
    const actions = h('div', { class: 'tour-actions tour-end-actions' });
    if (c.id === FIRST) {
      // Apple HIG「Onboarding」：はじめの案内は短く。ほかのことは、使う所でそのつど（context-specific tips）
      const tips = NS.Tips && NS.Tips.enabled();
      c.pop.append(head(c), h('div', { class: 'tour-body' },
        h('h3', { class: 'tour-title tour-ok', id: 'tour-title' }, icon('trophy', 18), h('span', null, 'これで書き始められます')),
        h('ul', { class: 'tour-recap' }, c.L.learned.map((t) => h('li', null, icon('check', 14), h('span', null, inline(t))))),
        h('p', { class: 'small' }, tips
          ? '添削・設定資料・地図などは、はじめて開いたときに、短いヒントで使い方を知らせます。くわしいレッスンは、' + whereHelp() + 'からいつでもできます。'
          : 'くわしいレッスン（添削・設定資料・地図など）は、' + whereHelp() + 'からいつでもできます。')), actions);
      if (c.prev) actions.appendChild(btn(`「${c.prev.title}」に戻る`, { primary: true, small: true, class: 'tour-next', onClick: () => { const pr = c.prev; stop(true); A().openProject(pr.id); } }));
      else actions.appendChild(btn('自分の作品を書く', { primary: true, small: true, icon: 'plus', class: 'tour-next tour-own', title: '作品の一覧へ戻って、「新しい作品」から書き始めます', onClick: () => { stop(true); A().navigate('home'); } }));
      actions.appendChild(btn('ほかのレッスンを見る', { ghost: true, small: true, class: 'tour-more', onClick: () => { stop(true); menu(); } }));
      actions.appendChild(btn('閉じる', { ghost: true, small: true, class: 'tour-finish', onClick: () => stop(true) }));
      place();
      focusPop(c);
      announce('これで書き始められます。' + c.L.learned.map(plain).join('。'));
      return;
    }
    const body = [h('h3', { class: 'tour-title tour-ok', id: 'tour-title' }, icon('trophy', 18), h('span', null, allDone ? 'すべてのレッスンを終えました！' : c.L.mode === 'sample' ? '見学はおしまいです' : 'レッスン完了！'))];
    if (c.L.learned && c.L.learned.length) {
      body.push(h('p', { class: 'small muted' }, `「${c.L.title}」で、できるようになったこと`),
        h('ul', { class: 'tour-recap' }, c.L.learned.map((t) => h('li', null, icon('check', 14), h('span', null, inline(t))))));
    }
    if (allDone) {
      body.push(h('p', { class: 'small' }, '練習帳は残しておいても、ごみ箱へ移してもかまいません（ごみ箱からは30日間戻せます）。使い方は、' + whereHelp() + 'からいつでも見返せます。'));
      if (c.prev) actions.appendChild(btn(`「${c.prev.title}」に戻る`, { primary: true, small: true, class: 'tour-next', onClick: () => { const p = c.prev; stop(true); A().openProject(p.id); } }));
      else actions.appendChild(btn('作品の一覧へ', { primary: true, small: true, class: 'tour-next', onClick: () => { stop(true); A().navigate('home'); } }));
      actions.appendChild(btn('練習帳をごみ箱へ', { ghost: true, small: true, class: 'tour-trash', onClick: async () => { if (await trashPractice()) stop(true); } }));
      actions.appendChild(btn('閉じる', { ghost: true, small: true, onClick: () => stop(true) }));
    } else {
      if (nextId) actions.appendChild(btn(`次：${LESSONS[nextId].title}`, { primary: true, small: true, class: 'tour-next', onClick: () => start(nextId, { prev: c.prev }) }));
      if (c.prev) actions.appendChild(btn(`「${c.prev.title}」に戻る`, { ghost: true, small: true, onClick: () => { const p = c.prev; stop(true); A().openProject(p.id); } }));
      actions.appendChild(btn('おわる', { ghost: true, small: true, class: 'tour-finish', onClick: () => stop(true) }));
    }
    c.pop.append(head(c), h('div', { class: 'tour-body' }, body), actions);
    place();
    focusPop(c);
    announce((allDone ? 'すべてのレッスンを終えました。' : 'レッスン完了。') + (c.L.learned || []).map(plain).join('。'));
  }

  /** 練習帳をごみ箱へ（確かめてから。30日間は戻せる） */
  async function trashPractice() {
    const id = practiceId();
    if (!id) return false;
    const list = await NS.Store.listProjects();
    const meta = list.find((m) => m.id === id);
    if (!meta) { UI.lsSet(PKEY, null); return true; }
    // 終えたカードから押したときは、確かめのダイアログに重ならないよう、すぐ隠す（やめたら、また出る）
    if (cur && cur.state === 'end') cur.layer.hidden = true;
    if (!(await UI.confirm(`「${meta.title}」をごみ箱に移します。${NS.Store.TRASH_DAYS || 30}日間は、作品の一覧の「ごみ箱」から元に戻せます。`, { danger: true, okLabel: 'ごみ箱へ' }))) return false;
    await A().trashProject(id);
    UI.lsSet(PKEY, null);
    return true;
  }

  // ───── 吹き出しと輪の位置 ─────
  /**
   * 吹き出しは、指し示す所のすぐ隣に置き、矢印でその所を指す（Apple HIG「説明は、それが指す所の近くに」）。
   * スマートフォンでは画面の上か下の端に寄せ、指し示す所を隠さない方に置く。
   * 文字を打っている間（キーボードが出ている間）は、小さな帯にして、キーボードのすぐ上に出す。
   * そこだと書いている行に重なるときは、重ならない所（上の端など）に出す。
   * （Apple HIG「Virtual keyboards」：キーボードが出ている間も、大事な所が見えるようにする。
   *   WCAG 2.2「2.4.11 フォーカスが隠されない」：重ねて出す物で、操作している所を隠さない）
   * ダイアログなどで指し示す所が隠れているときは、吹き出しを小さくたたむ（押すと開く）。
   */
  function place() {
    const c = cur;
    if (!c) return;
    const { pop, ring, arrow } = c;
    const vw = window.innerWidth;
    const vv = window.visualViewport;
    const vy = vv ? vv.offsetTop : 0;
    const vh = vv ? vv.height : window.innerHeight;
    const narrow = vw < 640;
    const el = c.el && vis(c.el) ? c.el : null;
    const host = el && c.step && c.step.host ? (c.step.host(c.ctx) || null) : null;
    const hidden = !!el && covered(el, host);
    const overlay = document.querySelector(OVERLAYS);
    // 文字を打っている：指で操作する機器で、文字の欄にいて、画面のキーボードが出ているか、この手順で打ち始めたとき。
    // （本文の画面は、開くと本文の欄に入るが、指で押すまでキーボードは出ない。そのときは、ふつうの吹き出しのまま）
    const fe = touch() && c.state !== 'end' && textEntry(document.activeElement) ? document.activeElement : null;
    const kb = !!fe && kbdOpen();
    const typing = !!fe && (kb || c.lastInput >= c.t0);
    const typingHere = typing && el && (el === fe || el.contains(fe));
    // 輪：指し示す所が見えているときだけ（そこで文字を打っている間は出さない）
    const showRing = !!el && !hidden && !typingHere && c.state !== 'end' && !c.away;
    ring.hidden = !showRing;
    if (!showRing) ring.classList.remove('ok');
    // 指し示す所の範囲（手順によっては、見えている所だけ）
    const rectOf = (x) => { try { return (c.step && c.step.rect && c.step.rect(x, c.ctx)) || x.getBoundingClientRect(); } catch (e) { return x.getBoundingClientRect(); } };
    if (showRing) {
      const r = rectOf(el);
      const pad = 4;
      const x0 = Math.max(2, r.left - pad); const y0 = Math.max(2, r.top - pad);
      const x1 = Math.min(vw - 2, r.right + pad); const y1 = Math.min(window.innerHeight - 2, r.bottom + pad);
      Object.assign(ring.style, { left: x0 + 'px', top: y0 + 'px', width: Math.max(0, x1 - x0) + 'px', height: Math.max(0, y1 - y0) + 'px' });
    }
    // 小さくたたむ（ダイアログの下に隠れたとき）／文字を打つ間の小さな吹き出し
    const autoMin = (c.state === 'doing' || c.state === 'info') && !c.away && ((el && hidden && overlay) || (!el && overlay && !overlay.contains(pop)));
    // 腕だめし（スマートフォン）：カードの外を押して操作を始めたら（または「小さくする」で）、できた数だけの細い帯にたたむ。帯を押すと開く。
    // （Material Design「Standard bottom sheet」：画面と同時に見て操作できるよう、ふだんは低くたたんで置き、引き出すと全部を見せる）
    const fold = narrow && c.state === 'check' && !c.userOpen && !c.away && (c.folded || c.userMin === true);
    const min = !fold && (c.userMin === true || (!c.userOpen && autoMin && c.state !== 'success'));
    // 打っている最中（この手順で打ち始めてから、手を止めて6秒たつまで）は、見出しだけの細い帯にして、書いている所を隠さない。
    // 手を止めると、説明（と助言）をまた出す
    const working = c.state === 'doing' || c.state === 'check';
    const typingSt = typingStep(c.step);
    // スマートフォンでキーボードが出ている間の、文字を打つ手順：手を止めても広げず、ひとことだけの1行の帯にする（押すと全部を読める）。
    // キーボードで画面の半分が隠れるので、残りの半分は書いている所に使ってもらう
    const bar = !min && (fold || (kb && narrow && typingSt && !c.userOpen && !c.away && (working || c.state === 'success')));
    const slim = !min && !bar && typing && !c.userOpen && working && !c.away && c.lastInput >= c.t0 && Date.now() - c.lastInput < 6000;
    pop.classList.toggle('min', min);
    pop.classList.toggle('slim', slim);
    pop.classList.toggle('kbd', bar);
    pop.classList.toggle('fold', fold);
    pop.classList.toggle('compact', !min && !slim && !bar && typing && (!c.userOpen || kb));
    pop.classList.toggle('docked', narrow);
    pop.classList.toggle('has-hint', !!c.hintBox && !c.hintBox.hidden && pop.contains(c.hintBox));
    const mb = pop.querySelector('.tour-min-btn');
    if (mb) {
      const t = min || fold ? '広げる' : '小さくする';
      if (mb.title !== t) { mb.title = t; mb.setAttribute('aria-label', t); mb.setAttribute('aria-expanded', String(!(min || fold))); UI.clear(mb); mb.appendChild(icon(min || fold ? 'expand' : 'minus')); }
    }
    const pw = pop.offsetWidth; let ph = pop.offsetHeight;
    // スマートフォンの下の列（画面を切り替える列）は覆わない。案内のない課題やレッスンの終わりでも、列から画面を切り替えられるように
    const floorY = usable().bottom;
    const topY = vy + EDGE; let botY = floorY - EDGE - ph;
    // スマートフォンで、吹き出しが見えている所より高いとき（小さな画面で、腕だめしのヒントを開いたときなど）は、
    // 中身を吹き出しの中で送って読めるようにする（画面の外にはみ出さない）。送った位置は、そのまま残す
    const bodyEl = narrow ? pop.querySelector('.tour-body') : null;
    if (bodyEl) {
      const capped = !!bodyEl.style.maxHeight;
      const natural = capped ? ph - bodyEl.offsetHeight + bodyEl.scrollHeight : ph;
      const over = natural - (floorY - EDGE - topY);
      const want = !min && !bar && !slim && over > 0 ? Math.max(96, Math.floor(bodyEl.scrollHeight - over)) : 0;
      if (want && Math.abs(want - bodyEl.offsetHeight) > 1) { bodyEl.style.maxHeight = want + 'px'; bodyEl.style.overflowY = 'auto'; }
      else if (!want && capped) { bodyEl.style.maxHeight = ''; bodyEl.style.overflowY = ''; }
      bodyEl.classList.toggle('capped', want > 0);
      if (want || capped) { ph = pop.offsetHeight; botY = floorY - EDGE - ph; }
    }
    let left; let top; let side = '';
    const r = el && !hidden ? rectOf(el) : null;
    let keep = null;
    try { keep = (c.step && c.step.keep && c.step.keep(c.ctx)) || null; } catch (e) { keep = null; }
    if (c.state === 'end') {
      left = narrow ? EDGE : (vw - pw) / 2;
      top = narrow ? botY : Math.max(topY, vy + (vh - ph) / 2);
    } else if (narrow && typing) {
      // 文字を打っている間：書いている所（カーソルのある行と、その前の行。小さな欄なら欄そのもの）・押す所・このあと押す物を隠さない所に置く。
      // ふだんはキーボードのすぐ上（見えている所の下の端）。そこが書いている所に重なるときは、上の端など、重ならない所へ。
      // 一度置いた所は、そこが何かに重なるまで動かさない（1文字打つたびに、上へ下へと動かないように）
      left = EDGE;
      const zone = writingZone(fe, { top: vy, bottom: floorY });
      const tgt = r && !typingHere ? r : null;
      const hits = (a, t) => !!a && a.bottom > t - 4 && a.top < t + ph + 4;
      const cands = [['bottom', botY], ['top', topY]];
      if (zone) cands.push(['over', zone.top - GAP - ph], ['under', zone.bottom + GAP]);
      if (tgt) cands.push(['below', tgt.bottom + GAP], ['above', tgt.top - GAP - ph]);
      // 文字を打つ手順：書いている所を隠さないことを先に。打たない手順（ボタンを押す など）：押す所を隠さないことを先に
      const zc = typingSt ? 100 : 20; const tc = typingSt ? 30 : 100;
      let best = null;
      cands.forEach(([k, t], n) => {
        const y = Math.max(topY, Math.min(t, botY));
        const cost = (hits(zone, y) ? zc : 0) + (hits(tgt, y) ? tc : 0) + (hits(keep, y) ? 10 : 0) + n - (k === c.typeAt ? 5 : 0);
        if (!best || cost < best.cost) best = { k, y, cost };
      });
      c.typeAt = best.k;
      top = best.y;
      // 押す所が吹き出しの外にあれば、矢印でその向きを指す（帯のときは、輪だけで示す）
      if (tgt && !slim && !bar) side = tgt.bottom <= top - 2 ? 'below' : tgt.top >= top + ph + 2 ? 'above' : '';
    } else if (narrow) {
      left = EDGE;
      // 隠さない所：押す所（ボタンなど）
      const avoid = r;
      // ダイアログは下から出るので、吹き出しは上に。プレビューは上に切り替えのボタンが並ぶので、下に（「縦書き・横書きを切り替え…」の所を隠さない）
      if (!avoid) top = overlay && !overlay.classList.contains('pv-overlay') ? topY : botY;
      else {
        let hitTop = avoid.top < topY + ph + GAP && avoid.bottom > topY;
        let hitBot = avoid.bottom > botY - GAP && avoid.top < botY + ph;
        // どちらの端に置いても、指す所に重なり、指す所を動かせない（メニューの中など）ときは、説明の欄を低くして（欄の中で送って読む）、
        // 重ならない側に収める。説明は3行ほどは見せる
        if (hitTop && hitBot && !writable(el) && !(c.step && c.step.room) && !scrollerOf(el)) {
          const tx = pop.querySelector('.tour-body .tour-text');
          const th = tx ? tx.offsetHeight : 0;
          const fit = Math.max(avoid.top - GAP - topY, floorY - EDGE - (avoid.bottom + GAP));
          const want = th - (ph - fit);
          if (tx && want < th && want >= Math.min(th, 72)) {
            tx.style.maxHeight = Math.floor(want) + 'px';
            tx.style.overflowY = 'auto';
            ph = pop.offsetHeight; botY = floorY - EDGE - ph;
            hitTop = avoid.top < topY + ph + GAP && avoid.bottom > topY;
            hitBot = avoid.bottom > botY - GAP && avoid.top < botY + ph;
          }
        }
        if (!hitBot) top = botY; else if (!hitTop) top = topY;
        else if (writable(el)) top = botY; // 書く所（本文の紙など）：書き始める上の方を見せる
        else top = (avoid.top + avoid.bottom) / 2 > vy + vh / 2 ? topY : botY;
        // 手順が「隠さないで」という所（このあと押す物など）を覆うなら、指す所のすぐ上か、すぐ下に置く
        const covers = (t) => !!keep && keep.bottom > t - 4 && keep.top < t + ph + 4;
        if (covers(top)) {
          const above = avoid.top - GAP - ph;
          const below = avoid.bottom + GAP;
          if (above >= topY && !covers(above)) top = above;
          else if (below <= botY && !covers(below)) top = below;
        }
        // それでも吹き出しが、押す所に重なるとき（助言が出て吹き出しが高くなったときなど）は、押す所を動かして見えるようにする
        // （「隠さないで」という所に重なるときも、同じく。地図：このあと押す素材）
        if (c.state === 'doing' || c.state === 'info') {
          if (avoid.bottom > top + 4 && avoid.top < top + ph - 4 && !el.closest('#sidebar')) makeRoom(c, el, avoid, top, ph, 'target');
          else if (covers(top)) makeRoom(c, el, keep, top, ph, 'keep');
        }
        // 指し示す所が吹き出しの外にあれば、矢印で指す
        if (top === botY && r.bottom <= botY - 4) side = 'below';
        else if (top === topY && r.top >= topY + ph + 4) side = 'above';
        else if (top === botY && r.top >= botY + ph) side = 'above'; // 下の列のボタン：すぐ上から指す
        else if (top !== topY && top !== botY) side = r.top >= top + ph ? 'above' : 'below'; // 指す所のすぐ上・すぐ下に置いたとき
      }
    } else if (min || !r) {
      // 指し示す所がない・隠れている：右下に
      left = vw - pw - 16;
      top = botY - 8;
    } else {
      const ix0 = Math.max(4, r.left - 6); const ix1 = Math.min(vw - 4, r.right + 6);
      const iy0 = Math.max(4, r.top - 6); const iy1 = Math.min(window.innerHeight - 4, r.bottom + 6);
      const atX = () => Math.min(Math.max(EDGE + 4, (ix0 + ix1) / 2 - pw / 2), vw - pw - EDGE - 4);
      const atY = () => Math.min(Math.max(EDGE + 4, (iy0 + iy1) / 2 - ph / 2), window.innerHeight - ph - EDGE - 4);
      if (window.innerHeight - iy1 >= ph + GAP + EDGE) { side = 'below'; top = iy1 + GAP; left = atX(); } else if (iy0 >= ph + GAP + EDGE) { side = 'above'; top = iy0 - GAP - ph; left = atX(); } else if (vw - ix1 >= pw + GAP + EDGE) { side = 'right'; left = ix1 + GAP; top = atY(); } else if (ix0 >= pw + GAP + EDGE) { side = 'left'; left = ix0 - GAP - pw; top = atY(); } else {
        // 大きな所（本文など）：画面の四隅のうち、その所にいちばん重ならない所に（同じなら右下）
        const H = window.innerHeight;
        let best = null;
        for (const [x, y] of [[vw - pw - 16, H - ph - 16], [vw - pw - 16, 60], [16, H - ph - 16], [16, 60]]) {
          const ov = Math.max(0, Math.min(x + pw, ix1) - Math.max(x, ix0)) * Math.max(0, Math.min(y + ph, iy1) - Math.max(y, iy0));
          if (!best || ov < best.ov - 1) best = { x, y, ov };
        }
        left = best.x; top = best.y;
      }
    }
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
    // 矢印は、指し示す所の真ん中を指す（吹き出しの角の丸みは避ける）
    const showArrow = !!side && !!r && !min && showRing;
    arrow.hidden = !showArrow;
    arrow.className = 'tour-arrow' + (showArrow ? ' ' + side : '');
    if (showArrow) {
      const aw = arrow.offsetWidth || 14;
      if (side === 'below' || side === 'above') {
        arrow.style.left = Math.min(Math.max(16, (r.left + r.right) / 2 - left - aw / 2), pw - 16 - aw) + 'px';
        arrow.style.top = '';
      } else {
        arrow.style.top = Math.min(Math.max(16, (r.top + r.bottom) / 2 - top - aw / 2), ph - 16 - aw) + 'px';
        arrow.style.left = '';
      }
    }
  }

  // ───── はじめて開いたとき ─────
  /** ようこそ（または、案内を新しくしたお知らせ）。練習を始めるか、あとにするかを選んでもらう。true＝始める */
  /**
   * ようこそ（または、案内を新しくしたお知らせ）。1分の練習を始めるか、あとにするかを選んでもらう。true＝始める。
   * Apple HIG「Onboarding」：短く、楽しく、とばせるように（a flow that's fast, fun, and optional）。
   * たくさん覚えさせない（doesn't require people to memorize a lot of information）ので、レッスンの一覧は並べない
   */
  async function welcome(renewed) {
    // 自分の作品がある端末（前の版から使っている人）にも、「新しくしました」と知らせる
    let hasWorks = false;
    try { hasWorks = (await NS.Store.listProjects()).some((m) => m.id !== practiceId() && m.title !== PTITLE && !/（サンプル）$/.test(m.title || '')); } catch (e) { hasWorks = false; }
    const again = !!renewed || hasWorks;
    return new Promise((resolve) => {
      const layer = h('div', { class: 'tour-layer' });
      const catcher = h('div', { class: 'tour-catch dim' });
      const pop = h('div', { class: 'tour-pop tour-welcome-pop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tour-welcome-title' });
      const finish = (go) => {
        document.removeEventListener('keydown', onKey, true);
        window.removeEventListener('resize', put);
        layer.remove();
        document.documentElement.classList.remove('touring');
        if (!go) UI.toast(`使い方の練習は、${whereHelp()}からいつでも始められます`, 'info');
        resolve(go);
      };
      const onKey = (e) => {
        if (document.querySelector('.modal-overlay')) return;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); } else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); finish(true); }
      };
      const goBtn = btn('1分で試す', { primary: true, icon: 'play', class: 'tour-next', onClick: () => finish(true) });
      const tipsLine = 'ほかの機能（添削・設定資料・地図など）は、はじめて開いたときに、短いヒントを出します。';
      // 名前を変えたことも、前から使っている人にはここで知らせる（js/app.js の renameNotice。帯は出さない）
      const renamed = !!(NS.App && NS.App.renameNotice);
      // W3C「Set Expectations」：何を、どれくらいの時間でするかを、はじめに見せる。案内の見方（輪・お手本・やめ方）も先に見せる
      const sub = (t) => h('p', { class: 'tour-welcome-h' }, t);
      const plan = [sub('この1分でやること'), h('ol', { class: 'tour-welcome-list' }, ['文を1つ書く', '会話を「」で書く', '読者に見える形で読む（プレビュー）'].map((t) => h('li', null, t)))];
      pop.append(
        h('h3', { class: 'tour-title', id: 'tour-welcome-title' }, renamed ? '名前と使い方の案内を新しくしました' : again ? '使い方の案内を、わかりやすくしました' : 'ようこそ「夢筆（ゆめふで）」へ'),
        h('div', { class: 'tour-text' },
          renamed ? h('p', { class: 'tour-renamed' }, 'アプリの名前を「', h('ruby', null, '夢筆', h('rt', null, 'ゆめふで')), '」に変えました（前の名前は「綴り」）。作品と設定は、そのままです。') : null,
          again
            ? [h('p', null, '説明の文を、だれにでもわかるように書き直しました。'),
              h('ul', { class: 'tour-bullets' }, ['押すボタンを、画面と同じ絵で示します', '2つ以上の操作は、番号を付けて1つずつ書きます', 'むずかしい言葉には、説明を添えます'].map((t) => h('li', null, t)))]
            : [h('p', null, '小説を書くためのアプリです。まず1分だけ、実際に書いてみましょう。'), plan],
          sub('案内の見方'), legend(),
          again ? null : h('p', null, tipsLine),
          h('p', { class: 'muted' }, '練習は、練習用の作品「練習帳」の中で行います。くわしいレッスンは、' + whereHelp() + 'からいつでもできます。')),
        h('div', { class: 'tour-actions' },
          btn('あとで', { ghost: true, class: 'tour-later', onClick: () => finish(false) }),
          goBtn));
      layer.append(catcher, pop);
      catcher.addEventListener('click', () => { goBtn.classList.remove('nudge'); void goBtn.offsetWidth; goBtn.classList.add('nudge'); });
      document.body.appendChild(layer);
      document.documentElement.classList.add('touring');
      const put = () => {
        pop.classList.toggle('docked', window.innerWidth < 640);
        pop.style.left = Math.max(8, (window.innerWidth - pop.offsetWidth) / 2) + 'px';
        pop.style.top = Math.max(8, (window.innerHeight - pop.offsetHeight) / 2) + 'px';
      };
      put();
      document.addEventListener('keydown', onKey, true);
      window.addEventListener('resize', put);
      // ボタンは下にいつも見えているので、フォーカスを移しても、カードを送らない（送ると、見出しが隠れたまま開く）
      setTimeout(() => { goBtn.focus({ preventScroll: true }); pop.scrollTop = 0; }, 0);
    });
  }

  // ───── 「使い方」の一覧 ─────
  // 答えは、短い文に分け、手順には番号を、並べるものには「・」を付ける（rich で組む。W3C「Separate Each Instruction」「Keep Text Succinct」）。
  // 押すボタンは、画面と同じ絵で示す（{{絵:名前}}）
  const FAQ = [
    ['練習帳とは？', '使い方のレッスンで使う、練習用の作品です。\nレッスンで書いたものは、練習帳に入ります。あなたの作品は変わりません。\nいらなくなったら、次のどちらかで、ごみ箱へ移せます。\n・作品の一覧で、練習帳の {{more:その他の操作}} を押して「削除（ごみ箱へ）」を選ぶ\n・この画面の {{trash:練習帳をごみ箱へ}} を押す（練習帳があるときに出ます）\nごみ箱へ移した作品は、30日間は元に戻せます。'],
    ['データはどこに保存されますか？', 'この端末のブラウザの中に保存します。外へは送りません。\nブラウザのデータを消すと、作品も消えます。ときどき、バックアップを書き出してください。\n1. 作品を開いて、画面の上の {{download:書き出し・バックアップ}} を押します。\n2. 「作品のバックアップ（.json）」を選びます。\nバックアップを読み込めば、別の端末へも作品を移せます。\nパソコンの Chrome・Edge なら、選んだフォルダへ自動でバックアップすることもできます（設定の「データ」）。'],
    ['ほかの人に作品を見られないようにできますか？', 'はい。ログインしないと開けないようにできます。\n1. 設定の「セキュリティ」を開きます。\n2. 「メールアドレスでログインする」を選びます。パスワードだけにするときは「パスワードでロックする」を選びます。\nすると、次のようになります。\n・この端末の作品を、暗号化して保存します。暗号化とは、鍵がないと読めない形にすることです。\n・開くたびに、ログインを求めます。\n・しばらく使わないと、自動でログアウトします（時間は選べます）。\n・すぐにログアウトするときは、{{lock:ログアウト}} を押します（パスワードだけのときは {{lock:ロック}}）。このボタンは、パソコンでは画面の横の列に、スマートフォンでは作品の一覧にあります。\n夢筆にはサーバーがありません。メールアドレスはどこにも送らず、この端末の中だけで使います。\nメールアドレスとパスワードは、そのままの形では保存しません。そのため、忘れると誰にも開けません。先にバックアップを書き出しておいてください。'],
    ['AIは必要ですか？', 'いいえ。AIがなくても、ほとんどの機能を使えます（添削・設定チェック・地図・生物の図など）。\nAIの添削や相談を使うときだけ、設定の「AI」で、Anthropic の APIキーを入れます。\nAPIキーは、AIを使うための文字列です。Claude Console（platform.claude.com）で作れます。料金は、APIキーの持ち主にかかります。'],
    ['スマートフォンでも使えますか？', 'はい。画面の幅に合わせて、並びが変わります。\n{{download:アプリとして入れる}} を押すと、ホーム画面から開けるようになります。インターネットにつながっていなくても使えます。\nこのボタンは、作品の一覧と、設定の「データ」にあります（入れられるブラウザのときだけ出ます）。'],
    ['ルビや傍点はどう書きますか？', 'いちばん簡単なのは、執筆画面の上の {{ルビ}} {{傍点}} のボタンです。\n手で書くときは、次のように書きます（カクヨムと同じ書き方）。\n・ルビ：|漢字《かんじ》（ルビを振る字は20字まで、読みは50字まで）\n・傍点：《《強調》》\n・ルビにしない「《」そのもの：｜《\n投稿サイトに出すときは、{{download:書き出し・バックアップ}} の「投稿サイト用に書き出す」を選びます。なろう・アルファポリス・pixiv の書き方に変換できます。'],
    ['スペースキーで入る空白の幅は？', '本文やメモなど、文章を書く欄では、スペースキーで全角の空白（　）が入ります。段落の頭の字下げや、「！」「？」のあとの空白に使えます。\n・英数字のすぐあと（New York など）は、半角の空白です。\n・Shift＋スペースなら、いつでも半角の空白です。\n設定の「表示・入力」で切り替えられます。'],
    ['書いた小説を採点できますか？', () => {
      const works = (NS.Scoring && NS.Scoring.WORKS) || [];
      const light = works.filter((w) => w.kind === 'light').length;
      return 'はい。作品を開いて、画面の上の {{trophy:採点}} を押します。「面白さ」「奇抜さ」「売れるか」を、10点満点（小数1けた）で採点します。\n'
        + '・「売れるか」が5.0点以上なら、「売れる可能性あり」です。\n'
        + '・すぐに出る点は、文章の形から数えた目安です。この端末の中だけで計算します。\n'
        + '・「項目ごとの内訳」で、どこで点が取れて、どこで引かれたかが分かります。\n'
        + '・AI の APIキーがあれば、Claude に原稿を読んでもらい、理由つきでくわしく採点できます。\n'
        + '基準には、いろいろなジャンルの人気作' + (works.length ? `${works.length}作（ライトノベル・Web 発は${light}作）` : '') + 'を使っています（本屋大賞・直木賞などの受賞作や、部数の大きいライトノベルなど）。一覧は、採点の画面の「基準にした人気作」で見られます。';
    }],
    ['書いた原稿を応募や投稿に使うには？', '作品を開いて、画面の上の {{download:書き出し・バックアップ}} を押します。出てくる一覧から、次のどれかを選びます。\n・投稿サイト用のテキスト（なろう・カクヨム・アルファポリス・pixiv）\n・Word（応募書式）\n・電子書籍（EPUB）\n・原稿用紙・応募書式での印刷（PDF）'],
  ];
  // キー操作の一覧（パソコン。Mac は Ctrl の代わりに ⌘）
  const KEYS = [
    ['執筆', [['Ctrl+S', '今すぐ保存（ふだんは自動で保存されます）'], ['Ctrl+F', '検索・置換'], ['Enter / Shift+Enter', '検索：次へ・前へ'], ['Esc', '検索を閉じる・集中モードを終える'], ['スペース', '全角の空白（　）。英数字のすぐ後は半角'], ['Shift+スペース', '半角の空白']]],
    ['アイデア帳', [['Ctrl+Enter', '書いたアイデアをメモする']]],
    ['プレビュー・ダイアログ', [['Esc', '閉じる']]],
    ['地図', [['V・H・B・N…', '道具を切り替える（地図の画面の ? で一覧）'], ['Ctrl+Z / Ctrl+Y', '元に戻す・やり直す'], ['Delete', '選んだものを消す'], ['スペース+ドラッグ', '地図を動かす'], ['0', '全体を表示']]],
  ];
  function keysPane() {
    return h('div', { class: 'kbd-grid tour-keys' }, KEYS.map(([title, rows]) => h('section', null,
      h('h3', { class: 'panel-h' }, title),
      h('table', { class: 'kbd-table' }, h('tbody', null, rows.map(([k, d]) => h('tr', null,
        h('td', null, k.split(' / ').map((x, i) => [i ? ' / ' : '', h('kbd', null, x)])), h('td', null, d))))))));
  }

  /** 画面ごとの、できること（使い方の一覧の「このアプリでできること」） */
  const SCREENS = [
    ['home', '作品', '作品の一覧です。新しい作品を作ったり、開いたりします。'],
    ['pen', '執筆', '本文を書く所です。直したほうがよさそうな所に、波線が付きます。'],
    ['users', '設定資料', '人物・場所・用語などの設定を書いておく所です。本文と食い違うと知らせます。'],
    ['bulb', 'アイデア', '思いついたことを、メモしておく所です。'],
    ['columns', 'プロット', '場面をカードにして、物語の流れを考える所です。'],
    ['map', '地図', '物語の世界の地図を描く所です。'],
    ['sliders', '設定', '文字の大きさ・画面の色・ロックなどを変える所です。'],
  ];

  function menu() {
    const d = done();
    // 次はこれ：まだ何も練習していなければ 1分の練習、そうでなければ、まだのレッスンのいちばん上
    const nextId = !d.includes(FIRST) && !ORDER.some((k) => d.includes(k)) ? FIRST : ORDER.find((k) => !d.includes(k));
    let close = null;
    const item = (id, no, lead) => {
      const L = LESSONS[id];
      const isDone = d.includes(id);
      return h('button', {
        type: 'button', class: 'tour-item' + (isDone ? ' done' : '') + (id === nextId ? ' next' : ''),
        onclick: () => { close(); start(id); },
      },
      h('span', { class: 'tour-item-icon' }, isDone ? icon('check', 18) : lead ? icon('play', 18) : no ? h('span', { class: 'tour-item-no' }, String(no)) : icon('eye', 18)),
      h('span', { class: 'tour-item-text' },
        h('strong', null, L.title, h('span', { class: 'tour-item-min small muted' }, `約${L.minutes}分`), isDone ? h('span', { class: 'tour-item-badge done' }, '終えた') : id === nextId ? h('span', { class: 'tour-item-badge' }, '次はこれ') : null),
        h('span', { class: 'small muted' }, L.desc)));
    };
    const doneN = ORDER.filter((k) => d.includes(k)).length;
    const practiceRow = h('div', { class: 'row wrap tour-practice-row' });
    const faq = h('div', { class: 'tour-faq' }, FAQ.map(([qq, a]) => h('details', null, h('summary', null, qq), h('div', { class: 'tour-faq-a small' }, rich(typeof a === 'function' ? a() : a)))));
    // その場のヒント（js/tips.js）：出す・出さない、もう一度はじめから
    let tipsBox = null;
    if (NS.Tips) {
      const cb = h('input', { type: 'checkbox', class: 'tips-toggle', checked: NS.Tips.enabled(), onchange: () => NS.Tips.setEnabled(cb.checked) });
      tipsBox = h('div', { class: 'tour-tips-box' },
        h('label', { class: 'rule-row' }, cb,
          h('span', { class: 'rule-text' }, h('strong', null, 'その場のヒントを出す'),
            h('span', { class: 'muted small' }, '画面をはじめて開いたときに、使い方を短いヒントで知らせます（その所は輪で囲みます。1回に1つ。キーボードが出ている間や、練習の間は出しません）。'))),
        h('div', { class: 'row' }, btn('ヒントをもう一度はじめから出す', { small: true, ghost: true, icon: 'bulb', class: 'tips-reset', onClick: () => {
          NS.Tips.reset();
          cb.checked = true;
          UI.toast('ヒントを、もう一度はじめから出します（作品や設定は変わりません）');
        } })));
    }
    // 「できました」のあと、自動で次へ進む・進まない（WCAG 2.2.1：時間の制限は、止められるように）
    const autoCb = h('input', { type: 'checkbox', class: 'tour-auto-toggle', checked: autoNext(), onchange: () => UI.lsSet('tsuzuri.tourAuto', autoCb.checked) });
    const autoBox = h('div', { class: 'tour-tips-box' },
      h('label', { class: 'rule-row' }, autoCb,
        h('span', { class: 'rule-text' }, h('strong', null, 'できたら、自動で次の手順へ進む'),
          h('span', { class: 'muted small' }, '止めると、「できました」のあとは「次へ」を押して進みます。説明をゆっくり読みたいときに止めます。'))));
    // このアプリでできること（画面ごと）。画面を切り替える列と同じ絵と名前で並べる（W3C「Set Expectations」：全体の見通し）
    const screens = h('details', { class: 'tour-screens', open: !d.length },
      h('summary', null, 'このアプリでできること（画面ごと）'),
      h('dl', null, SCREENS.map(([ic, name, what]) => h('div', { class: 'tour-screen' },
        h('dt', null, h('span', { class: 'tour-chip' }, icon(ic, 14), h('span', null, name))), h('dd', null, what)))));
    // ことばの説明（WCAG 3.1.3「Unusual Words」：このアプリだけの言葉・むずかしい言葉の意味を、いつでも見られるように）
    const glossary = h('details', { class: 'tour-glossary' },
      h('summary', null, 'このアプリで使う言葉の意味'),
      h('dl', { class: 'tour-words-all' }, Object.keys(WORDS).filter(wordFits).map((w) => h('div', { class: 'tour-word' }, h('dt', null, w), h('dd', null, inline(wordText(w)))))));
    close = UI.modal({
      title: '使い方',
      body: h('div', { class: 'stack' },
        h('div', { class: 'tour-list tour-first' }, item(FIRST, 0, true)),
        screens,
        tipsBox,
        h('h3', { class: 'form-section' }, 'くわしいレッスン'),
        h('p', { class: 'small muted' }, '練習用の作品「練習帳」を開いて、実際に操作しながら1つずつ案内します。あなたの作品は変わりません。'),
        h('details', { class: 'tour-howto', open: !d.length }, h('summary', null, '案内の見方（輪・困ったとき・お手本・やめ方）'), legend()),
        autoBox,
        h('div', { class: 'tour-progress' },
          h('span', { class: 'small' }, `体験レッスン　${doneN} / ${ORDER.length} 終えた`),
          h('span', { class: 'meter' }, h('span', { style: { width: Math.round(doneN / ORDER.length * 100) + '%' } }))),
        h('div', { class: 'tour-list' }, ORDER.map((id, k) => item(id, k + 1))),
        practiceRow,
        h('h3', { class: 'form-section' }, '見学ツアー（サンプル作品で、くわしい機能を見て回る）'),
        h('div', { class: 'tour-list' }, TOURS_ORDER.map((id) => item(id, 0))),
        h('h3', { class: 'form-section' }, 'ことばの説明'),
        glossary,
        h('h3', { class: 'form-section' }, 'よくある質問'),
        faq,
        h('details', { class: 'tour-keys-box' }, h('summary', null, 'キー操作の一覧（パソコン。Mac は Ctrl の代わりに ⌘）'), keysPane()),
        h('div', { class: 'tour-feedback' },
          h('p', { class: 'small' }, '分かりにくかった所や、ほしい説明があれば、教えてください。Google フォームが、新しいタブで開きます。'),
          A().feedbackLink({ small: true }))),
    });
    // 練習帳があれば、開く・ごみ箱へ のボタンを出す
    (async () => {
      const id = practiceId();
      if (!id) return;
      const list = await NS.Store.listProjects();
      if (!list.some((m) => m.id === id)) return;
      practiceRow.append(
        btn('練習帳を開く', { small: true, ghost: true, icon: 'book', onClick: async () => { close(); await openPractice(); } }),
        btn('練習帳をごみ箱へ', { small: true, ghost: true, icon: 'trash', class: 'tour-trash', onClick: async () => { if (await trashPractice()) { close(); } } }));
    })().catch(() => { /* なし */ });
  }

  NS.Tour = {
    start, stop, menu, done, FIRST, ORDER, TOURS_ORDER, LESSONS,
    TOURS: LESSONS,
    isActive: () => !!cur,
    /** テスト用：いまの手順（レッスン・番号・様子） */
    state: () => (cur ? { id: cur.id, i: cur.i, n: cur.L.steps.length, kind: cur.state, title: cur.step ? pick(cur.step.title, cur.ctx) : null } : null),
    practiceId, isPractice, openPractice,
    /** 説明の文：{{絵:名前}} をボタンの形に（js/tips.js でも使う）・印のない文・ことばの説明 */
    inline, plain, rich, WORDS, SCREENS,
  };
})(window.Tsuzuri = window.Tsuzuri || {});
