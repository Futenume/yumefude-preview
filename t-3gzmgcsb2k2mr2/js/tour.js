if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 使い方（体験レッスン）
 * 説明を読むだけでなく、その場で実際に操作してもらいながら、1手順ずつ案内する。1つの手順は、次の順に進む。
 *  1. 大きな説明（スマートフォンでは画面いっぱい。パソコンでは真ん中の大きな紙）
 *     何をするのか・やることの並び・ことばの意味を、ゆっくり読む。「やってみる」を押すと、2 へ。
 *  2. 小さな説明（左の端）
 *     説明は小さくたたまれ、アプリをそのまま使える。次にする操作を1つだけ書き、押す所・書く所は輪で囲む。
 *     字を書く手順は、書く言葉を決めておく（js/wordcheck.js）。書けた字から、1字ずつ色を付ける。
 *     「説明」を押すと、いつでも大きな説明に戻れる。
 *  3. できたら「できました！」と出て、大きな説明に戻る（上に「できました！」、その下に次の手順）。
 * 操作できたかは、アプリの中の様子（本文・作品のデータ・開いている画面）から見分ける。
 * 練習は「練習帳」という練習用の作品の中で行う。自分の作品には手を触れない。
 *
 * 進め方で参考にしたもの（実際に読んだ文）
 *  - Diátaxis「Tutorials」
 *    ・Every step the learner follows should produce a comprehensible result, however small.
 *    ・when you ask your student to do something, they must see the result you promise. A learner who follows your directions
 *      and doesn't get the expected results will quickly lose confidence
 *      → 書く言葉を決める。決めた言葉が書けたら、いつも「できました！」と出す
 *    ・keep providing feedback to the learner that they are indeed on the right path
 *      → 書けた字から色を付ける。操作が1つできるたびに、次の操作に替える
 *    ・If you know in advance what the likely signs of going wrong are, consider flagging them（ちがう字を書いたとき、次の字を知らせる）
 *    ・try to make it possible for a particular step and result to be repeated（「戻る」で、何度でもやり直せる）
 *    ・Ruthlessly minimise explanation / Ignore options and alternatives（ほかのやり方は、助言やできたあとの一言に回す）
 *  - Microsoft「Instructional UI」：Instructional UI should never get in the way of other features of your app.
 *    → やってみる間は、説明を小さくたたみ、押す所・書いている所・次に押す所には重ねない
 *  - WCAG 2.2 理解文書「2.4.11 Focus Not Obscured」（操作している所を、重ねて出す物で隠さない）
 *  - GOV.UK Design System「Character count」：sighted users will see a count message that updates as they type
 *  - Apple Human Interface Guidelines「Onboarding」「Offering help」（実際に操作すると身につく・安全に試せるように・とばせるように・
 *    あとから見返せるように・操作の言い方を機器に合わせる）、「Onboarding for games」（1回に1つずつ、短い言葉で。案内なしで試す）
 *  - MDN「inert」：it is your responsibility to clearly indicate the content parts that are active and those that are inert
 *    → 大きな説明を読む間は、後ろのアプリを操作できないようにして、見た目でも分かるようにする
 *  - MDN「CloseWatcher」（Android の戻るボタンで、大きな説明を閉じる）・「inputmode」none：No virtual keyboard.（お手本の間は、キーボードを出さない）
 *
 * 説明の文（だれにでもわかるように。実際に読んだ文）
 *  - W3C「Making Content Usable for People with Cognitive and Learning Disabilities」の作り方（design-guide）
 *    ・Separate Each Instruction：In instructions, separate each step. State each step clearly. …
 *      including all steps, even those you think are "obvious", … using numbers and lists can also help
 *      → 2つ以上の操作がある手順は、番号つきの「やること」に分ける。1つの操作に、文は1つ
 *    ・Keep Text Succinct：Use short sentences. Have only one point per sentence. /
 *      Try to have the aim of the paragraph or chunk at the beginning.
 *    ・Use Clear Words：Remove or explain uncommon acronyms, abbreviations, and jargon. /
 *      If you must create new terms, make sure the user has access to an explanation within one click or event.
 *      → むずかしい言葉・このアプリだけの言葉（ルビ・添削・練習帳 など）は、はじめて出てきた手順で説明を添える（WORDS）
 *    ・Use Icons that Help the User：Add familiar icons … to important content such as controls … next to the content it relates to.
 *      → 押すボタンは、同じ絵と名前で、文の中に描く（{{絵:名前}}）
 *    ・Provide Instructions：… located before, or next to, the field or activity, broken down by steps … available with examples or illustrations
 *      → 大きな説明に、いまの画面のかんたんな図を添え、どこを押すかを先に見せる
 *    ・Provide Feedback：For each step in a process let the user know of its status and if it was successfully completed.
 *    ・I need inputs to accept different formats and not mark them as mistakes.（ひらがな・全角・「。」なしでも、書けたことにする）
 *    ・Set Expectations：… the time it might take … overview of the process and next step（はじめに、何を何分でやるかを見せる）
 *    ・Use Literal Language：Use literal and concrete language.（「白い紙」のようなたとえは使わない。色は見た目の設定で変わる）
 *  - WCAG 2.2 理解文書
 *    ・3.1.3 Unusual Words：Provide definitions for technical jargon and unusual terms. /
 *      This criterion does not exempt words that may be confusing to everybody – such as new, made-up, or invented words.
 *      → 使い方の一覧に「ことばの説明」（用語集）
 *    ・3.3.2 Labels or Instructions：Too much information or instruction can be just as harmful as too little.
 *    ・3.3.5 Help：The existence of context-sensitive help should be obvious to the user and they should be able to
 *      obtain it whenever they require it.（小さな説明の「説明」で、いつでも大きな説明とお手本に戻れる）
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
    const bar = vis(document.getElementById('sidebar'));
    const br = bar && bar.getBoundingClientRect();
    if (br && br.width >= window.innerWidth * 0.8 && br.top > top + (bottom - top) * 0.6 && br.top < bottom) bottom = br.top;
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

  // ───── 機器と画面の幅（css の区切りと同じ）に合わせた言い方 ─────
  const mq = (s) => typeof window.matchMedia === 'function' && window.matchMedia(s).matches;
  const navBottom = () => NS.Shape.navBottom(); // 画面を切り替える列が、いちばん下にある
  const drawers = () => NS.Shape.drawers(); // 話の一覧・パネルは引き出し。地図の道具は下の列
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
  const RUBY_RE = /[|｜][^|｜《》\n]+《[^《》\n]+》/g;
  const EMPH_RE = /《《[^《》\n]+》》/g;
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

  /** はじめの話の名前（手順の文に入れる） */
  const firstTitle = () => { const p = P(); return (p && p.chapters[0] && p.chapters[0].title) || '第一話'; };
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
  /** その画面に切り替えて、画面の用意が済むまで待つ */
  async function goTo(route, params) {
    if (A().route === route && !(params && params.id && (A().params || {}).id !== params.id)) return;
    await Promise.race([Promise.resolve(A().navigate(route, params)), wait(1500)]);
    await wait(30);
  }
  /** 練習帳の話を開く */
  async function openChapter(id) {
    const ch = curChapter();
    if (ch && ch.id === id) return;
    A().navigate('write', { id });
    await waitFor(() => (curChapter() && curChapter().id === id ? 1 : 0), 1500);
  }
  /** 練習帳の中に、練習用の文を入れた話を用意して開く（同じ名前の話があれば、文だけを元に戻す。練習帳でないときは何もしない） */
  async function practiceChapter(title, body) {
    const p = P();
    if (!isPractice(p)) return null;
    let ch = p.chapters.find((x) => x.title === title);
    const now = curChapter();
    if (ch && now && now.id === ch.id) {
      // いま開いている話は、本文の欄ごと戻す（データだけを戻すと、画面を替えるときに、欄の字で上書きされる）
      ch.ignored = [];
      if (text() !== body) W().replaceRange(0, text().length, body, { focus: false });
      return ch;
    }
    if (!ch) { ch = NS.Store.newChapter(title, body); p.chapters.push(ch); } else { ch.body = body; ch.ignored = []; ch.updatedAt = Date.now(); }
    A().touch();
    A().navigate('write', { id: ch.id });
    await waitFor(() => (curChapter() && curChapter().id === ch.id ? 1 : 0), 1500);
    return ch;
  }
  /** 練習で字を書く話（c.s.chapterId）。何も書いていない話があればそれを使い、なければ足す（前の練習で書いた文は消さない） */
  function writingChapter(c) {
    const p = P();
    if (!isPractice(p)) return null;
    let ch = c.s.chapterId ? p.chapters.find((x) => x.id === c.s.chapterId) : null;
    if (ch) return ch;
    const now = curChapter();
    const blank = (x) => !((now && now.id === x.id ? text() : x.body) || '').trim();
    ch = (now && blank(now) && p.chapters.find((x) => x.id === now.id)) || p.chapters.find(blank);
    if (!ch) { ch = NS.Store.newChapter(`第${kanji(p.chapters.length + 1)}話`); p.chapters.push(ch); A().touch(); }
    c.s.chapterId = ch.id;
    return ch;
  }
  /** 練習で字を書く話を開き、書く所を用意する（もう字があれば、新しい行を足す）。カーソルは、おしまいに置く */
  async function roomToWrite(c) {
    const ch = writingChapter(c);
    if (!ch) return;
    await openChapter(ch.id);
    const s = ed();
    if (!s || !s.textarea) return;
    const t = text();
    if (t && !/\n$/.test(t)) W().replaceRange(t.length, t.length, '\n', { focus: false });
    try { s.textarea.setSelectionRange(s.textarea.value.length, s.textarea.value.length); } catch (e) { /* なし */ }
  }
  /** スマートフォンで本文に重なる引き出し（話の一覧・パネル）を閉じる */
  function closeDrawers() {
    const s = ed();
    if (!s || !drawers()) return;
    if (!s.hideChapters) click(byTitle('話の一覧を表示/隠す'));
    if (!s.hidePanel) click(byTitle('添削パネルを表示/隠す'));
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
   *  [[言葉]]      … 練習で書く言葉。本文の字で目立たせ、途中で折り返さない
   *  行の頭が「1. 」… 番号つきの手順（1行に1つの操作）
   *  行の頭が「例：」… 例（書く言葉の見本）
   *  行の頭が「・」 … 箇条書き
   */
  const CHIP_RE = /\{\{(?:([a-z0-9]+):)?([^{}]+)\}\}|\[\[([^\]]+)\]\]/g;
  /** 文の中の {{…}} をボタンの形に、[[…]] を書く言葉の形にする */
  function inline(s) {
    // 先に文ぜんたいを画面の言葉に直す（{{…}} や [[…]] の印は、訳でもそのまま残す決まり）。
    // 分けてから直すと、ボタンの絵の前後の文だけが日本語のまま残ってしまう
    s = NS.UI.tf(String(s == null ? '' : s));
    const out = [];
    let last = 0;
    for (const m of s.matchAll(CHIP_RE)) {
      if (m.index > last) out.push(s.slice(last, m.index));
      out.push(m[3] ? h('b', { class: 'tour-w' }, m[3]) : h('span', { class: 'tour-chip' + (m[1] ? '' : ' txt') }, m[1] ? icon(m[1], 14) : null, h('span', null, m[2])));
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push(s.slice(last));
    return out;
  }
  /** 読み上げ・テスト用の、印のない文（{{絵:名前}} → 名前、[[言葉]] → 「言葉」） */
  const plain = (s) => String(s == null ? '' : s).replace(CHIP_RE, (m, ic, label, w) => (w ? (/^「/.test(w) ? w : `「${w}」`) : label));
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
    '質問する': '使い方や「こんな機能はある？」を、ことばで聞ける場所です。答えはこのアプリの中に入っています。',
    '画面いっぱい': '上下の帯を消して、地図だけを画面ぜんぶに出すことです。戻し方の札が、すみに出ます。',
    '食い違い': '設定資料に書いたことと、本文に書いたことが合っていない所です。',
    '公募': '出版社などが、作品を募集することです。新人賞もそのひとつです。',
    '台詞（せりふ）': '人物が話す言葉です。小説では「」（かぎかっこ）で囲みます。',
    'プレビュー': '読者が読むときと同じ見た目で、文章を表示することです。',
    'ルビ': '漢字の読み方を、その字のそばに小さく添えるものです（ふりがな）。',
    '傍点': '強めたい言葉のそばに打つ、小さな点（﹅）です。',
    '話': '作品を分ける区切りです（「章」と同じです）。第一話・第二話のように並べます。',
    '添削': '文の直したほうがよさそうな所を見つけて、直し方の案を出すことです。',
    'パネル': () => '指摘（直したほうがよい所）や設定チェックを、一覧で見る所です。' + (drawers() ? '本文の上に重ねて開きます。' : '本文の右に開きます。'),
    '設定資料': '登場人物・場所・用語などの決めごと（設定）を、書いておく所です。',
    '照合': '本文と食い違っていないかを、照らし合わせて調べることです。',
    '設定チェック': '本文が設定資料と食い違っていないかを調べて、一覧にする機能です。',
    'アイデア': '思いついたことを、忘れないうちにメモしておく所です。',
    'プロット': '物語の流れ（どの順に、何が起きるか）を考える所です。場面を1枚ずつカードにして、列に並べます。',
    '素材': '地図に置く絵です（城・町・木・山など）。',
    '道具': '地図を描くときに選ぶ、働きの決まったボタンです（陸・素材・選択など）。選んだ道具で、地図を押したときに起きることが変わります。',
    '詳細': '選んだ物の名前などを書く所です。何も選んでいないときは、国や地名の一覧と、地図の設定が出ます。',
    'バックアップ': '作品をまるごと1つのファイルにして、別に取っておくことです。もしもの時に、そのファイルから元に戻せます。',
    '書き出し': '作品をほかのアプリや投稿サイトで使える形のファイルにすることです。',
    '採点': '作品の面白さなどに、10点満点で目安の点を付ける機能です。',
    '練習帳': '使い方の練習に使う、練習用の作品です。あなたの作品とは別なので、何を書いてもかまいません。',
    'お手本': '押すと、その手順を代わりにやって見せます。そのあと、自分でもやってみます。',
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
   * （はじめに見える所に「やること」が入るように。WCAG 3.3.2：Too much information … can be just as harmful as too little。
   *   W3C「Use Clear Words」：an explanation within one click or event）
   */
  function wordsBox(st, c) {
    let ws = [];
    try { ws = (pick(st.words, c.ctx) || []).filter((w) => WORDS[w] && wordFits(w)); } catch (e) { ws = []; }
    if (!ws.length) return null;
    return h('details', { class: 'tour-words', open: window.innerWidth >= 640 },
      h('summary', null, icon('book', 14), h('span', null, 'ことばの説明：' + ws.join('・'))),
      h('dl', null, ws.map((w) => h('div', { class: 'tour-word' }, h('dt', null, w), h('dd', null, inline(wordText(w)))))));
  }
  /** 案内の見方（ようこそ・使い方の一覧で同じものを見せる） */
  function legend() {
    const row = (mark, text) => h('li', null, h('span', { class: 'tour-legend-mark', 'aria-hidden': 'true' }, mark), h('span', null, inline(text)));
    return h('ul', { class: 'tour-legend' },
      row(h('span', { class: 'tour-legend-page' }), '大きな説明を読んで、{{hand:やってみる}} を押します。'),
      row(h('span', { class: 'tour-legend-card' }), '説明は画面の左の端に小さく残ります。輪で囲んだ所を、押したり書いたりします。'),
      row(h('span', { class: 'tour-ok' }, icon('check', 18)), 'できたら、大きな説明に戻ります。'),
      row(icon('info', 18), '困ったら、小さな説明の {{説明}} を押します。{{play:お手本を見る}} で、代わりにやって見せます。'),
      row(icon('x', 18), 'やめるときは大きな説明の右上の × を押します。あなたの作品は変わりません。'));
  }

  // ───── レッスンの中身 ─────
  /*
   * 体験レッスンの手順（step）の書き方
   *  title, text   … 大きな説明の見出しと説明（関数にすると、機器や練習の様子に合わせて変えられる）。text の書き方は「説明の文の組み方」
   *  words         … この手順ではじめて出てくる言葉（WORDS の見出し）。説明を添える
   *  screen        … はじめに開いておく画面（大きな説明の後ろで開く）。操作（ops）にも、同じ画面で行うものとして引き継ぐ
   *  prep(c)       … 練習の用意（練習用の話を開く など。大きな説明の後ろで行う）。何度行っても同じになるように書く
   *  begin(c)      … 「やってみる」を押したとき：始める前の様子を控える（c.〇〇）。c.s はレッスンの中で引き継ぐ所
   *  ops           … やること。1つずつの操作の並び（下）。なければ、読んで「次へ」で進む手順
   *  goal(c)       … これが true になったら、途中の操作をとばしていても、できた（Enter で決めた など）
   *  done          … できたときに添える一言（大きな説明に戻ったとき、「できました！」の下に出す）
   *  leave         … 手順を離れるときの後片付け（開いたメニューを閉じる など）
   *  linger        … できてから大きな説明に戻るまでの時間（画面に出た結果を見てもらうとき、長めに）
   *  look()        … 読む手順で、図の中で印を付ける所
   *  skipIf(c)     … とばす手順
   *
   * 操作（op）の書き方
   *  say           … 何をするか（1つの操作に、文は1つ）。小さな説明と、大きな説明の「やること」に出す
   *  at()          … 押す所・書く所（輪で囲む）
   *  goal(c)       … できたか
   *  type          … 書く言葉（js/wordcheck.js の書き方。'{朝|あさ}になった。'）。goal がなければ、この言葉が書けたら、できた
   *  value(c)      … 書く欄の中身（なければ、本文に新しく書いた字を見る）。part … ほかの字が残っていてもよい
   *  demo(c)       … お手本（代わりにやって見せる。練習帳の中だけ）。書く手順は、なければ1字ずつ書いて見せる
   *  look          … 見るだけの操作（「見ました」を押すか、goal で次へ）
   *  skipIf(c)     … もうできている・この画面ではいらない操作
   *  needs(c)      … この操作に要るもの（ダイアログなど）。なくなったら、back 番目の操作に戻る
   *  lost(c)       … 続けられなくなったとき（別の項目を開いた など）の案内 { msg, label, go }
   *  hint / nudge  … しばらくできないとき／少しずれたときの助言
   *  keep(c)       … 小さな説明で隠さない所（このあと押すボタンなど。要素か四角の並び）
   *  rect, host    … 輪で囲む範囲／隠れているかを調べる入れ物
   *  begin, after  … 操作の前と後に控える
   *  screen        … この操作を行う画面（null … どこでもよい）
   */
  const ROUTE_ICON = { home: 'home', write: 'pen', lore: 'users', ideas: 'bulb', plot: 'columns', map: 'map' };
  /** 画面を切り替える列の、その画面のボタン（絵と名前） */
  const navChip = (route) => `{{${ROUTE_ICON[route] || 'info'}:${ROUTE_LABEL[route] || route}}}`;
  const tapWord = () => (touch() ? '押し' : 'クリックし');

  // よく使う操作
  /** 画面を切り替える */
  const opNav = (route, o) => Object.assign({
    say: () => `${navWhere()}の ${navChip(route)} を押します。`,
    screen: null,
    at: () => navItem(route),
    skipIf: () => A().route === route,
    goal: () => A().route === route,
    demo: () => goTo(route),
  }, o || {});
  /** 書く欄を押す（欄に入る。スマートフォンではキーボードが出る。お手本の間は、キーボードを出さずに入る） */
  const opTap = (at, say, o) => Object.assign({
    say, at,
    goal: () => entered(at()),
    demo: () => demoFocus(at()),
    hint: '欄の中をもう一度押します。',
  }, o || {});
  const sheet = () => q('.editor-sheet');
  const OP_BODY = opTap(sheet, () => `本文を書く所を${tapWord()}ます。`, { screen: 'write' });
  /** 本文に、決めた言葉を書く */
  const opBody = (spec, o) => Object.assign({ type: spec, screen: 'write', at: sheet, hint: () => `字が入らないときは、本文を書く所を、もう一度${tapWord()}ます。` }, o || {});
  /** 欄に、決めた言葉を書く */
  const opField = (spec, at, value, o) => Object.assign({ type: spec, at, value }, o || {});
  const press = (el) => { if (el) el.click(); };

  const listBtn = () => byTitle('話の一覧を表示/隠す');
  const addBtn = () => byTitle('新しい話を追加');
  const panelBtn = () => byTitle('添削パネルを表示/隠す');
  const previewBtn = () => byTitle('プレビュー（読者の見え方で表示') || byTitle('プレビュー');
  const pvClose = () => q('.pv-overlay [title^="閉じる"]');
  const tabOf = (id) => q(`.panel-tabs [data-tab="${id}"]`);
  /** 話の一覧を開く（スマートフォンでは引き出し。パソコンで一覧が出ていれば、いらない） */
  const OP_LIST = {
    say: '本文の上の {{sidebar:話の一覧}} を押して、一覧を開きます。', screen: 'write',
    skipIf: () => !!addBtn(), at: listBtn, goal: () => !!addBtn(), demo: () => press(listBtn()),
  };
  const OP_PANEL = {
    say: '本文の上の {{panel:パネル}} を押します。', screen: 'write',
    skipIf: panelShown, at: panelBtn, goal: panelShown, demo: () => press(panelBtn()),
    hint: '本文の上に並ぶボタンの、いちばん右にあります。',
  };
  /** プレビューを開いて、読んで、閉じる */
  const PREVIEW_OPS = [
    {
      say: '{{book2:プレビュー}} を押します。', screen: 'write', at: previewBtn,
      goal: () => !!q('.pv-overlay'), demo: () => press(previewBtn()),
      hint: '本の形の絵のボタンです。同じ絵のボタンは、画面のいちばん上の列にもあります。どちらを押しても開けます。',
    },
    {
      say: '読み終えたら、左上の {{x:閉じる}} を押します。', screen: null, at: pvClose, needs: () => !!q('.pv-overlay'), back: 0,
      goal: () => !document.querySelector('.pv-overlay'), demo: () => press(pvClose()), demoWait: 2200, slow: true,
    },
  ];

  const FIX_TITLE = '練習用の文（添削）';
  const FIX_TEXT = '　頭痛が痛いので、今日は早く帰った。\n　駅で彼女を見れたのは、うれしかった。';
  const RUBY_TITLE = '練習用の文（ルビ）';
  const RUBY_TEXT = '　夜空を見上げた。';
  const RUBY_DONE = '　|夜空《よぞら》を見上げた。';

  // ルビの画面（1つ目の欄＝ルビを振る字、2つ目の欄＝読み）
  const rubyBox = () => modalTitled(/^ルビを振る$/);
  const rubyInput = (n) => { const o = rubyBox(); return o ? qa('.modal-body input', o)[n] || null : null; };
  const rubyOk = () => { const o = rubyBox(); return o ? byText('.modal-footer .btn', '入れる', o) : null; };
  const rubyVal = (n) => () => { const i = rubyInput(n); return i ? i.value : ''; };
  const yozora = () => { const V = W(); const i = text().indexOf('夜空'); return i >= 0 && V.rangeRect ? V.rangeRect(i, i + 2) : null; };

  // 設定資料：練習の人物「ミナ」（16歳）
  const mina = (c) => entry(c.s.entryId);
  const nameInput = () => q('.lore-detail .entry-name-input');
  const ageInput = () => fieldInput('年齢');
  /** 人物「ミナ」を用意する（名前を付ける手順をとばしても、続きの練習ができるように。練習帳の中だけ） */
  function ensureMina(c) {
    const p = P();
    if (!isPractice(p)) return null;
    let e = mina(c);
    if (!e) e = entries('character').slice().reverse().find((x) => x.name.trim() === 'ミナ') || null;
    if (!e) { e = NS.Lore.newEntry('character', 'ミナ'); p.entries.push(e); }
    if (!e.name.trim() || /^新しい/.test(e.name.trim())) e.name = 'ミナ';
    c.s.entryId = e.id;
    A().touch();
    return e;
  }
  function setAge(e, v) { e.fields = e.fields || {}; e.fields.age = v; e.updatedAt = Date.now(); A().touch(); }
  const is16 = (c) => { const a = ageOf(mina(c)); return !!a && a.min === 16 && a.max === 16; };
  const minaLost = (c) => { const e = mina(c); return e && A().route === 'lore' && !nameInput() ? { key: 'mina', msg: `「${e.name}」の画面が閉じています。`, label: `「${e.name}」を開く`, go: () => A().navigate('lore', { id: e.id }) } : null; };
  const sameName = (id, c) => { const p = P(); const a = p && p.entries.find((x) => x.id === id); const b = mina(c); return !!a && !!b && a.name.trim() === b.name.trim(); };
  const ageIssue = (c) => issues().some((it) => it.ruleId === 'age' && (!it.entryId || it.entryId === c.s.entryId || sameName(it.entryId, c)));
  /** 本文と照らし合わせる年齢を「16」にそろえる（前の練習で作った、同じ名前の人物も。練習帳の中だけ） */
  function minaIs16(c) {
    const e = ensureMina(c);
    if (e) entries('character').forEach((x) => { if (x === e ? !is16(c) : x.name.trim() === e.name.trim() && !ageOf(x)) setAge(x, '16'); });
    return e;
  }
  const MISMATCH = 'ミナは18歳だった。';

  // 地図
  const NEW_MAP = /^新しい地図$/;
  const newMapBtn = () => q('.map-empty .btn-primary') || byText('.map-topbar .btn', '新しい地図');
  const createBtn = () => { const o = modalTitled(NEW_MAP); return o ? byText('.modal-footer .btn', '作成', o) : null; };
  const toolBtn = (id) => q(`.map-tool[data-tool="${id}"]`);
  const toolOn = (id) => !!q(`.map-tool.active[data-tool="${id}"]`);
  const mapNameInput = () => q('.map-inspector input[data-focus="1"]');
  const mapStage = () => q('.map-stage');
  const toolsWhere = () => (drawers() ? '下に並ぶ道具から、' : '左に並ぶ道具から、');
  /** 練習の地図を用意して開く（地図を作る手順をとばしても、続きの練習ができるように） */
  async function ensureMap() {
    await goTo('map');
    if (mapCount() > 0) return;
    press(newMapBtn());
    await waitFor(createBtn, 1500);
    press(createBtn());
    await waitFor(() => mapCount() > 0 && !modalTitled(NEW_MAP) && !!q('.map-stage .map-canvas'), 8000);
    await wait(120);
  }
  async function placeOne(c) {
    const m = curMap();
    if (!m) return;
    const ids = new Set(m.stamps.map((s) => s.id));
    if (!toolOn('stamp')) { press(toolBtn('stamp')); await wait(120); }
    tapMap();
    await waitFor(() => m.stamps.some((s) => !ids.has(s.id)), 1500);
    const s = m.stamps.find((x) => !ids.has(x.id));
    if (s) c.s.stampId = s.id;
  }

  const PLOT_NEW = /^カードを追加$/;
  const plotTitle = () => { const o = modalTitled(PLOT_NEW); return o ? q('.modal-body input.input', o) : null; };
  const plotSave = () => { const o = modalTitled(PLOT_NEW); return o ? byText('.modal-footer .btn', '保存', o) : null; };
  const ideaBox = () => q('.quick-add textarea');
  const ideaAdd = () => byText('.quick-add .btn', 'メモする');
  const ideaCount = () => ((P() && P().ideas) || []).length;
  const exportMenu = () => byText('.popmenu', 'バックアップ');
  // ───── 増えた機能の案内で使う小さな道具（2027-01-02） ─────
  /** 重ねて出ている画面（ダイアログ）と、出ているメニューを、ぜんぶ閉じる */
  function shutModals() {
    document.querySelectorAll('.modal-overlay .modal-header [title^="閉じる"]').forEach((b) => safe(() => b.click()));
    document.querySelectorAll('.popmenu').forEach((m) => m.remove());
  }
  /** 「書き出し・バックアップ」のメニューを開く（すでに出ていれば、そのまま） */
  const exportBtn = () => byTitle('書き出し・バックアップ');
  const openExport = () => { if (!exportMenu()) press(exportBtn()); };
  /** そのメニューの中の項目（書き出しメニュー・その他の操作など） */
  const menuItem = (t) => byText('.popmenu .popmenu-item', t);
  /** 設定などのダイアログの中の、見出しのボタン（表示・入力／セキュリティ／データ など） */
  const modalTab = (t) => byText('.modal-overlay .tab', t);
  /** 採点の画面の中の、折りたたみの見出し */
  const scoreBlock = (t) => byText('.score .sc-block > summary', t);
  /** {{ask:質問する}} のボタン（パソコン：画面を切り替える列／スマートフォン：作品の画面） */
  const askBtn = () => byTitle('質問する') || q('.home-ask');
  const scoreOpen = (t) => { const b = scoreBlock(t); return !!b && !!b.parentElement && b.parentElement.open; };

  const LESSONS = {
    first: {
      title: 'まず1分で書いてみよう', minutes: 1, mode: 'practice',
      desc: '文を1つ書き、会話を「」で書いて、読者に見える形で読みます。いちばん最初の練習です。',
      learned: ['書いた文は、自動で保存される', '{{「」}} で、会話を書く', '{{book2:プレビュー}} で、読者に見える形で読む'],
      steps: [
        {
          screen: 'write', title: '文を1つ書く',
          text: '小説の本文を書く画面です。まず、短い文を1つ書いてみましょう。',
          words: ['本文'],
          prep: roomToWrite,
          ops: [OP_BODY, opBody('{朝|あさ}になった。')],
          done: '書いた文は、自動で保存されます。保存のボタンはいりません。',
        },
        {
          screen: 'write', title: '会話を「」で書く',
          text: '人物が話す言葉は、新しい行に、「」で囲んで書きます。新しい行は、もう用意してあります。',
          words: ['台詞（せりふ）'],
          prep: roomToWrite,
          begin: (c) => { c.n = count(text(), /「/g); },
          ops: [
            {
              say: '{{「」}} を押します。', screen: 'write', at: () => byTitle('鉤括弧'),
              goal: (c) => count(text(), /「/g) > c.n, demo: () => press(byTitle('鉤括弧')),
              hint: 'キーボードで「」を打っても、かまいません。',
            },
            opBody('「{おはよう|お早う}」', {
              say: '「」の中に、話す言葉を書きます。', list: '「」の中に、[[おはよう]] と書きます。', demoText: 'おはよう',
              nudge: () => (/「」[^\n]*(おはよ|お早)/.test(text()) ? '「」の外に書いています。消してから、「」の中を押して書きます。' : null),
            }),
          ],
          done: 'となりのボタンで、『』（二重かぎかっこ）・……（点々）・――（線）も入れられます。',
        },
        {
          screen: 'write', title: '読者の見え方で読む',
          text: '書いた文章を読者が読むときと同じ見た目で表示します。書き間違いにも、気づきやすくなります。',
          words: ['プレビュー'],
          prep: async (c) => { await openChapter(writingChapter(c).id); closeDrawers(); },
          ops: PREVIEW_OPS,
          done: 'プレビューの上のボタンで、縦書きと横書きを切り替えられます。',
        },
      ],
    },

    basics: {
      title: 'ルビと、話の分け方', minutes: 3, mode: 'practice',
      desc: '漢字にルビ（ふりがな）を振って、見え方を確かめます。話を足して、名前を付けます。',
      learned: ['{{ルビ}} で、漢字に読み方を添える', '{{plus:新しい話を追加}} で話を足して、名前を付ける', '{{sidebar:話の一覧}} で、話を切り替える', '「保存済み」と出ていれば、保存はすんでいる'],
      steps: [
        {
          screen: 'write', title: 'ルビ（ふりがな）を振る',
          text: '漢字の読み方を、字のそばに小さく添えます。練習用の文を用意しました。「夜空」に「よぞら」と振ってみましょう。',
          words: () => ['ルビ', touch() ? '長押し' : 'ドラッグ'],
          prep: () => practiceChapter(RUBY_TITLE, RUBY_TEXT),
          begin: (c) => { c.n = count(text(), RUBY_RE); },
          goal: (c) => count(text(), RUBY_RE) > c.n && !rubyBox(),
          ops: [
            {
              say: () => (touch() ? '「夜空」を長押しして、選びます。' : '「夜空」をドラッグして、選びます。'),
              screen: 'write', at: sheet, rect: () => yozora(), badge: () => (touch() ? 'ここを長押し' : 'ここをドラッグ'),
              goal: () => { const s = W() && W().getSelection(); return !!rubyBox() || (!!s && /夜空/.test(s.text)); },
              demo: () => { const s = ed(); const i = text().indexOf('夜空'); if (s && i >= 0) { demoFocus(s.textarea); s.textarea.setSelectionRange(i, i + 2); } },
              hint: '選ばずに {{ルビ}} を押しても、かまいません。次の画面で、字と読みを別々に書けます。',
            },
            {
              say: '{{ルビ}} を押します。', screen: 'write', at: () => byTitle('ルビを振る'),
              goal: () => !!rubyBox(), demo: () => press(byTitle('ルビを振る')),
            },
            opField('夜空', () => rubyInput(0), rubyVal(0), {
              say: '上の欄にルビを振る字を書きます。', list: '上の欄に [[夜空]] と書きます。', screen: null,
              // 字を選んでから押したときは、もう入っている
              skipIf: () => { const i = rubyInput(0); return !i || !!i.value.trim(); },
              needs: rubyBox, back: 1, keep: () => [rubyInput(1), rubyOk()],
            }),
            opField('よぞら', () => rubyInput(1), rubyVal(1), {
              say: '「読み」の欄に書きます。', list: '「読み」の欄に [[よぞら]] と書きます。', screen: null,
              needs: rubyBox, back: 1, keep: () => [rubyInput(0), rubyOk()],
            }),
            { say: '{{入れる}} を押します。', screen: null, at: rubyOk, needs: rubyBox, back: 1, goal: () => false, demo: () => press(rubyOk()) },
          ],
          linger: 1500,
          done: '本文には |夜空《よぞら》 と入りました。読者には、漢字のそばの小さな字で見えます。',
        },
        {
          screen: 'write', title: 'ルビの見え方を確かめる',
          text: 'いま振ったルビが、読者にどう見えるかを、プレビューで確かめましょう。',
          words: ['プレビュー'],
          prep: () => (count(text(), RUBY_RE) && curChapter() && curChapter().title === RUBY_TITLE ? null : practiceChapter(RUBY_TITLE, RUBY_DONE)),
          ops: PREVIEW_OPS,
          done: 'ルビのとなりの {{傍点}} では、強めたい言葉のそばに点（﹅）を打てます。',
        },
        {
          screen: 'write', title: '話を足して、名前を付ける',
          text: '作品は「話」に分けて書けます。新しい話を足して、「旅立ち」という名前を付けてみましょう。',
          words: ['話'],
          prep: closeDrawers,
          ops: [
            OP_LIST,
            {
              say: '{{plus:新しい話を追加}} を押します。', screen: 'write', at: addBtn, needs: (c) => !!addBtn() || P().chapters.some((x) => !c.ids.has(x.id)), back: 0,
              begin: (c) => { c.ids = new Set(P().chapters.map((x) => x.id)); },
              goal: (c) => P().chapters.some((x) => !c.ids.has(x.id)),
              after: (c) => { const n = P().chapters.find((x) => !c.ids.has(x.id)); c.s.newChapter = n ? n.id : null; },
              demo: () => press(addBtn()),
            },
            opTap(() => q('.chapter-title-input'), '本文の上の、話の名前の欄を押します。', { screen: 'write' }),
            opField('{旅立ち|旅だち|たびだち}', () => q('.chapter-title-input'), (c) => { const t = P() && P().chapters.find((x) => x.id === c.s.newChapter); return t ? t.title : ''; }, {
              say: '話の名前を書きます。', list: '[[旅立ち]] と書きます。', screen: 'write', part: true,
              hint: 'はじめの名前（「第二話」など）は、残しても、消してもかまいません。',
            }),
          ],
          done: '話の名前は、目次にも出ます。',
        },
        {
          screen: 'write', title: '話を切り替える',
          text: () => `書きたい話は、話の一覧で選びます。いちばん上の「${firstTitle()}」に戻ってみましょう。`,
          prep: async () => {
            const p = P();
            if (!isPractice(p)) return;
            if (p.chapters.length < 2) { p.chapters.push(NS.Store.newChapter('旅立ち')); A().touch(); }
            const now = curChapter();
            if (!now || now.id === p.chapters[0].id) await openChapter(p.chapters[p.chapters.length - 1].id);
            closeDrawers();
          },
          ops: [
            Object.assign({}, OP_LIST, { skipIf: () => !!firstChapterItem(), goal: () => !!firstChapterItem() }),
            {
              say: () => `いちばん上の「${firstTitle()}」を押します。`, screen: 'write', at: firstChapterItem,
              needs: () => !!firstChapterItem() || (!!curChapter() && curChapter().id === P().chapters[0].id), back: 0,
              goal: () => { const ch = curChapter(); return !!ch && !!P() && ch.id === P().chapters[0].id; },
              demo: () => press(firstChapterItem()),
            },
          ],
          done: () => (touch()
            ? '話の順番は、一覧の話の {{more:その他の操作}} を押して、「上へ移動」「下へ移動」で変えられます。'
            : '話の順番は、一覧の中でドラッグして入れ替えられます。'),
        },
        {
          screen: 'write', title: '保存はいつも自動',
          look: () => q('#save-state'),
          text: '画面の上に「保存済み」と出ていれば、保存はすんでいます。\n作品は、この端末のブラウザの中に保存されます。外へは送られません。',
        },
      ],
    },

    fix: {
      title: '添削で直してみよう', minutes: 2, mode: 'practice',
      desc: '直したほうがよい所に付く波線を見て、出てきた案のとおりに直します。',
      learned: ['波線は直したほうがよさそうな所の印', '波線を押すと、直し方の案が出る', '案のボタンで、そのまま直せる', '{{panel:パネル}} の「添削」に、話の指摘がまとめて出る'],
      steps: [
        {
          screen: 'write', title: '波線の所を直す',
          text: '練習用の文を入れた話を開きました。文の下の波線は、直したほうがよさそうな所の印です。このアプリが、自動で見つけます。',
          words: ['添削'],
          prep: async () => { await practiceChapter(FIX_TITLE, FIX_TEXT); closeDrawers(); await waitFor(() => findIssue(/頭痛が痛/), 2500); },
          goal: () => !!ed() && !/頭痛が痛/.test(text()),
          ops: [
            {
              say: () => `「頭痛が痛い」の波線を${tapWord()}ます。`, screen: 'write',
              at: () => issueMark(/頭痛が痛/) || sheet(), host: sheet,
              goal: () => { const s = ed(); const it = s && s.issues[s.active]; return !!it && /頭痛/.test(it.text || ''); },
              demo: () => {
                const s = ed(); const it = findIssue(/頭痛が痛/);
                if (!s || !it) return;
                W().focusRange(it.start + 1, it.start + 1);
                s.textarea.dispatchEvent(new MouseEvent('click', { bubbles: true }));
              },
              hint: () => `波線が付いた字の、どれか1つを${tapWord()}ます。`,
            },
            {
              say: '下に出た {{「頭が痛」にする}} を押します。', screen: 'write',
              at: () => q('.issue-bar .btn-primary'), needs: () => !!q('.issue-bar .btn-primary'), back: 0, keep: () => [issueMark(/頭痛が痛/)],
              goal: () => false, demo: () => press(q('.issue-bar .btn-primary')),
              hint: '直さずにおくときは、{{無視}} を押します。いまは、直してみましょう。',
            },
          ],
          linger: 1500,
          done: '同じ意味の言葉が重なっていたので（重複表現）、「頭が痛い」に直しました。',
        },
        {
          screen: 'write', title: 'まとめて見て、直す',
          text: 'パネルを開くと、直したほうがよさそうな所が、一覧で出ます。一覧からも直せます。',
          words: ['パネル'],
          prep: async () => {
            if (!(curChapter() && curChapter().title === FIX_TITLE && /見れた/.test(text()))) await practiceChapter(FIX_TITLE, FIX_TEXT);
            closeDrawers();
            await waitFor(() => findIssue(/^見れ$/), 2500);
          },
          goal: () => !!ed() && !/見れ/.test(text()),
          ops: [
            OP_PANEL,
            {
              say: 'パネルの上の {{添削}} を押します。', screen: 'write', at: () => tabOf('proof'), needs: panelShown, back: 0,
              skipIf: () => panelShown() && ed().panelTab === 'proof', goal: () => panelShown() && ed().panelTab === 'proof', demo: () => press(tabOf('proof')),
            },
            {
              say: '「ら抜き言葉」の {{「見られ」にする}} を押します。', screen: 'write', needs: panelShown, back: 0,
              at: () => { const card = qa('.side-panel .issue-card').find((x) => /ら抜き/.test(x.textContent)); return card ? (q('.issue-actions .btn', card) || card) : null; },
              goal: () => false,
              demo: () => { const card = qa('.side-panel .issue-card').find((x) => /ら抜き/.test(x.textContent)); press(card && q('.issue-actions .btn', card)); },
              hint: 'カードが見えないときは、パネルの中を下の方まで見ます。',
            },
          ],
          linger: 1500,
          leave: closeDrawers,
          done: '「見れた」は「ら」が抜けた言い方です（ら抜き言葉）。「見られた」に直しました。',
        },
        {
          screen: 'write', title: '直さない所は、消せます',
          text: '指摘は、必ず直すものではありません。\n・そのままでよい所は、{{無視}} を押すと消えます。\n・種類ごと出さないようにするには、{{sliders:設定}} の「添削ルール」で外します。',
        },
      ],
    },

    lore: {
      title: '設定資料を作ろう', minutes: 3, mode: 'practice',
      desc: '人物を1人作って年齢を書きます。本文が設定と食い違うと、知らせが出ることを確かめます。',
      learned: ['{{users:設定資料}} で、人物などを {{plus:追加}} する', '「照合」の印が付いた欄は、本文と照らし合わせる', '設定とちがうことを書くと、本文に波線が付く', 'パネルの「設定チェック」に、食い違いが並ぶ'],
      steps: [
        {
          title: '人物を1人作る',
          text: '登場人物や場所などの決めごと（設定）は、「設定資料」に書いておきます。人物「ミナ」を作ってみましょう。',
          words: ['設定資料'],
          prep: (c) => {
            // お手本で作った人物は、自分で作る前に外す（練習帳の、お手本が作った物だけ。同じ名前の人物が並ばないように）
            const p = P();
            if (!c.s.demoMade || !isPractice(p)) return;
            p.entries = p.entries.filter((e) => e.id !== c.s.demoMade);
            c.s.demoMade = null;
            A().touch();
          },
          ops: [
            opNav('lore'),
            {
              // 設定資料は、ふつう「人物」で開く。ほかの分類で開いたときだけ、案内する
              say: '上に並ぶ分類から、{{users:人物}} を押します。', screen: 'lore', at: () => byText('.lore-tab', '人物'),
              skipIf: () => A().route !== 'lore' || !!byText('.lore-tab.active', '人物'), goal: () => !!byText('.lore-tab.active', '人物'), demo: () => press(byText('.lore-tab', '人物')),
            },
            {
              say: '{{plus:追加}} を押します。', screen: 'lore', at: () => byText('.lore-list-pane .btn', '追加'),
              begin: (c) => { c.ids = new Set(entries('character').map((e) => e.id)); },
              goal: (c) => entries('character').some((e) => !c.ids.has(e.id)),
              after: (c) => { const e = entries('character').find((x) => !c.ids.has(x.id)); c.s.entryId = e ? e.id : null; if (cur.state === 'demo') c.s.demoMade = c.s.entryId; },
              demo: () => press(byText('.lore-list-pane .btn', '追加')),
            },
            opField('ミナ', nameInput, (c) => { const e = mina(c); return e ? e.name : ''; }, {
              say: '「名前」の欄に書きます。', list: '「名前」の欄に [[ミナ]] と書きます。', screen: 'lore', lost: minaLost,
              nudge: (c) => { const e = mina(c); return e && /^新しい人物.*(ミ|み)/.test(e.name) ? 'はじめに入っている「新しい人物」は、消します。' : null; },
              hint: '欄の中を押すと、キーボードで書けます。はじめに入っている「新しい人物」は、消します。',
            }),
          ],
          done: '人物のほかに場所・用語・組織・生物などの設定も、ここにまとめます。',
        },
        {
          title: '年齢を書く',
          text: '「照合」の印が付いた欄は、本文と照らし合わせます。「年齢」の欄に、「16」と書いてみましょう。',
          words: ['照合'],
          prep: async (c) => {
            const e = ensureMina(c);
            if (!e) return;
            if (is16(c)) setAge(e, ''); // もう一度練習できるように、空に戻す
            A().navigate('lore', { id: e.id });
            await waitFor(ageInput, 1500);
          },
          goal: null,
          ops: [
            opTap(ageInput, '「年齢」の欄を押します。', { screen: 'lore', lost: minaLost }),
            opField('{16|十六}', ageInput, (c) => { const e = mina(c); return (e && e.fields && e.fields.age) || ''; }, {
              say: '年齢を書きます。', list: '[[16]] と書きます。', screen: 'lore', lost: minaLost, goal: is16, settle: 900, part: true,
              nudge: (c) => { const a = ageOf(mina(c)); return a && !is16(c) && a.max > 16 ? '練習では「16」と書きます。' : null; },
            }),
          ],
          done: '一人称・髪や瞳の色・呼び方なども、書いておくと本文と照らし合わせます。',
        },
        {
          title: '本文にちがう年齢を書く',
          text: '設定とちがうことを本文に書くと、このアプリが気づいて知らせます。「ミナは18歳だった。」と、わざと書いてみましょう。',
          prep: async (c) => {
            if (!minaIs16(c)) return;
            const ch = writingChapter(c);
            P().lastChapterId = ch.id;
            if (A().route === 'write') await roomToWrite(c);
          },
          ops: [
            opNav('write', { say: () => `${navWhere()}の ${navChip('write')} を押して、本文の画面に戻ります。`, after: (c) => { roomToWrite(c); } }),
            OP_BODY,
            opBody((c) => `${(mina(c) || {}).name || 'ミナ'}は{18|十八}歳だった。`, {
              list: '[[ミナは18歳だった。]] と書きます。', goal: ageIssue, settle: 700,
              nudge: (c, r) => (r && r.done && !ageIssue(c) && quiet(3500) ? '名前は設定資料と同じ字（ミナ）で書きます。' : null),
            }),
          ],
          linger: 2000,
          done: '設定の年齢（16歳）とちがうので、本文に波線が付きました。',
        },
        {
          screen: 'write', title: '食い違いの一覧を見る',
          text: '設定資料と本文の食い違いは、パネルの「設定チェック」に並びます。',
          words: ['設定チェック'],
          prep: async (c) => {
            if (!minaIs16(c)) return;
            const ch = writingChapter(c);
            await openChapter(ch.id);
            if (!/ミナは(18|１８|十八)歳/.test(text())) { await roomToWrite(c); W().replaceRange(text().length, text().length, MISMATCH, { focus: false }); }
            closeDrawers();
            await waitFor(() => ageIssue(c), 2500);
          },
          ops: [
            OP_PANEL,
            {
              say: 'パネルの上の {{設定チェック}} を押します。', screen: 'write', at: () => tabOf('cons'), needs: panelShown, back: 0,
              goal: () => panelShown() && ed().panelTab === 'cons', skipIf: () => panelShown() && ed().panelTab === 'cons', demo: () => press(tabOf('cons')),
            },
            { say: '年齢の食い違いが、出ています。', list: '出てきた一覧を見ます。', look: true, screen: 'write', at: () => qa('.side-panel .issue-card').find((x) => /年齢/.test(x.textContent)) || q('.side-panel'), needs: panelShown, back: 0 },
          ],
          leave: closeDrawers,
          done: '一覧の項目を押すと、本文のその所へ動きます。',
        },
        {
          screen: 'write', title: 'ほかに見つけること',
          text: '年齢のほかにも、次のような食い違いを見つけます。\n・髪や瞳の色、一人称、呼び方\n・死んだはずの人物が出てくる\n・この世界にない言葉\n設定資料には、相関図や年表も書けます。',
        },
      ],
    },

    ideas: {
      title: 'アイデアとプロット', minutes: 2, mode: 'practice',
      desc: '思いついたことをメモします。場面をカードにして、物語の順に並べます。',
      learned: ['{{bulb:アイデア}} に、思いつきをすぐメモする', '{{columns:プロット}} で、場面をカードにして列に並べる'],
      steps: [
        {
          title: '思いつきをメモする',
          text: '思いついたことは、忘れないうちに「アイデア」に書いておきます。',
          words: ['アイデア'],
          begin: (c) => { c.n = ideaCount(); },
          goal: (c) => ideaCount() > c.n,
          ops: [
            opNav('ideas'),
            opTap(ideaBox, '上の大きな欄を押します。', { screen: 'ideas' }),
            opField('{猫|ねこ}がしゃべる', ideaBox, () => { const t = ideaBox(); return t ? t.value : ''; }, { say: '思いつきを書きます。', list: '[[猫がしゃべる]] と書きます。', screen: 'ideas', part: true, keep: () => [ideaAdd()] }),
            { say: '{{plus:メモする}} を押します。', screen: 'ideas', at: ideaAdd, goal: () => false, demo: () => press(ideaAdd()), needs: () => !!ideaBox() && !!ideaBox().value.trim(), back: 1 },
          ],
          done: 'メモは種類（伏線・読み方など）やタグで分けて探せます。',
        },
        {
          title: '場面をカードにする',
          text: '「プロット」は、物語の流れを考える所です。場面を1枚ずつカードにして、「起・承・転・結」の列に並べます。',
          words: ['プロット'],
          begin: (c) => { c.n = titledCards(); },
          goal: (c) => titledCards() > c.n && !modalTitled(/^カードを(追加|編集)$/),
          ops: [
            opNav('plot'),
            { say: 'どれかの列の {{plus:カードを追加}} を押します。', screen: 'plot', at: () => q('.plot-add'), goal: () => !!modalTitled(PLOT_NEW), demo: () => press(q('.plot-add')) },
            opField('{出会い|出合い|であい}', plotTitle, () => { const t = plotTitle(); return t ? t.value : ''; }, {
              say: 'いちばん上の欄に、場面の見出しを書きます。', list: 'いちばん上の欄に [[出会い]] と書きます。', screen: 'plot', part: true, needs: () => !!modalTitled(PLOT_NEW), back: 1, keep: () => [plotSave()],
            }),
            { say: '{{保存}} を押します。', screen: 'plot', at: plotSave, needs: () => !!modalTitled(PLOT_NEW), back: 1, goal: () => false, demo: () => press(plotSave()) },
          ],
          done: () => (touch() ? 'カードを押すと、中身や、置く列を変えられます。' : 'カードはドラッグで別の列へ動かせます。押すと、中身を変えられます。'),
        },
      ],
    },

    map: {
      title: '地図を描こう', minutes: 3, mode: 'practice',
      desc: '地図を作って、城や木などの素材を置きます。置いた素材に、地名を付けます。',
      learned: ['{{plus:新しい地図}} で、地形を自動で作る', '{{tree:素材}} の道具で、城や木などを置く', '{{cursor:選択}} の道具で選んで、名前を付ける', '地図の動かし方と、{{undo:元に戻す}}'],
      steps: [
        {
          title: '地図を作る',
          text: '大陸や島をこのアプリが自動で作ります。地形・大きさ・気候は、あとから変えられます。',
          skipIf: () => mapCount() > 0,
          begin: (c) => { c.n = mapCount(); },
          goal: (c) => mapCount() > c.n && !modalTitled(NEW_MAP),
          ops: [
            opNav('map'),
            { say: '{{plus:新しい地図}} を押します。', screen: 'map', at: newMapBtn, goal: () => !!modalTitled(NEW_MAP), demo: () => press(newMapBtn()) },
            { say: 'そのまま {{作成}} を押します。', screen: 'map', at: createBtn, needs: (c) => !!modalTitled(NEW_MAP) || mapCount() > c.n, back: 1, goal: () => false, demo: () => press(createBtn()) },
          ],
          linger: 1500,
          done: '地図ができました。',
        },
        {
          screen: 'map', title: '城や木を置く',
          text: '地図に置く絵を「素材」といいます。城・町・木・山などがあります。陸の上に、1つ置いてみましょう。',
          words: ['素材', '道具'],
          prep: ensureMap,
          begin: (c) => { const m = curMap(); c.map = m && m.id; c.ids = new Set(m ? m.stamps.map((s) => s.id) : []); },
          ops: [
            { say: () => toolsWhere() + '{{tree:素材}} を押します。', screen: 'map', at: () => toolBtn('stamp'), skipIf: () => toolOn('stamp'), goal: () => toolOn('stamp'), demo: () => press(toolBtn('stamp')) },
            {
              say: () => `地図の陸の上を${tapWord()}ます。`, screen: 'map', at: mapStage, rect: mapVisible,
              needs: () => toolOn('stamp'), back: 0,
              goal: (c) => { const m = curMap(); return !!m && m.id === c.map && m.stamps.some((s) => !c.ids.has(s.id)); },
              after: (c) => { const m = curMap(); const s = m && m.stamps.find((x) => !c.ids.has(x.id)); c.s.stampId = s ? s.id : null; },
              demo: tapMap,
              hint: '置けないときは、{{tree:素材}} の道具が選ばれているか確かめます。',
            },
          ],
          linger: 1300,
          done: () => `素材を置きました。置く素材は、${drawers() ? '下' : '右'}に出る一覧で選べます。`,
        },
        {
          screen: 'map', title: '名前を付ける',
          text: '置いた素材を選ぶと、「詳細」に名前の欄が出ます。「みなと町」と名付けてみましょう。',
          words: ['詳細'],
          prep: async (c) => {
            await ensureMap();
            if (!stampOf(c.s.stampId)) await placeOne(c);
            const V = MAPV();
            if (V && V.selectStamps) V.selectStamps([]);
          },
          begin: (c) => {
            const V = MAPV();
            c.s.selId = null;
            // 置いた素材が画面の外や「詳細」の下に隠れていたら、見える所へ動かす。指で押しにくいほど小さければ、拡大する
            if (V && V.revealStamp) V.revealStamp(c.s.stampId, { minPx: touch() ? 40 : 30 });
          },
          ops: [
            {
              say: () => toolsWhere() + '{{cursor:選択}} を押します。', screen: 'map', at: () => toolBtn('select'),
              skipIf: () => toolOn('select'), goal: () => toolOn('select'), demo: () => press(toolBtn('select')),
              keep: (c) => [placedRect(mapStage(), c.s.stampId)],
            },
            {
              say: () => `輪で囲んだ、いま置いた素材を${tapWord()}ます。`, screen: 'map', at: mapStage,
              needs: () => toolOn('select'), back: 0,
              rect: (el, c) => placedRect(el, c.s.stampId) || mapVisible(el),
              goal: () => mapSel().some((x) => x.k === 'stamp'),
              after: (c) => { const x = mapSel().find((y) => y.k === 'stamp'); c.s.selId = x ? x.id : null; },
              nudge: () => (mapSel().some((x) => x.k === 'label')
                ? `地名の文字が選ばれました。同じ所をもう一度${tapWord()}ます。下の素材を選べます。`
                : mapSel().some((x) => x.k === 'area') ? `国が選ばれました。同じ所をもう一度${tapWord()}ます。そこの素材を選べます。` : null),
              demo: (c) => { if (MAPV() && MAPV().selectStamps) MAPV().selectStamps([c.s.stampId]); },
              hint: '素材の真ん中あたりを押すと選べます。',
            },
            opTap(() => mapNameInput() || byTitle('パネルを表示/隠す'), () => (mapNameInput()
              ? `${drawers() ? '下に出た' : '右の'}「名前」の欄を押します。`
              : '上の {{詳細}} を押して、「詳細」を開きます。'), {
              list: () => `${drawers() ? '下に出る' : '右の'}「名前」の欄を押します。`,
              screen: 'map', needs: (c) => !!stampOf(c.s.selId), back: 0, goal: () => entered(mapNameInput()), keep: (c) => [placedRect(mapStage(), c.s.stampId)],
            }),
            opField('{みなと|港}{町|まち|街}', () => mapNameInput() || byTitle('パネルを表示/隠す'), (c) => { const st = stampOf(c.s.selId); return st ? st.name || '' : ''; }, {
              say: '地名を書きます。', list: '[[みなと町]] と書きます。', screen: 'map', part: true, needs: (c) => !!stampOf(c.s.selId), back: 0, keep: (c) => [placedRect(mapStage(), c.s.stampId)],
            }),
          ],
          linger: 1300,
          done: '名前は地名として地図に出ます。設定資料の「場所」とも、つなげられます。',
        },
        {
          screen: 'map', title: '地図の動かし方',
          text: () => (touch()
            ? '・2本の指で押したまま動かすと、地図が動きます。\n・2本の指を広げると拡大、すぼめると縮小します。\n・まちがえたら、上の {{undo:元に戻す}} で戻せます。'
            : '・ホイールを回すと、拡大・縮小します。\n・スペースキーを押したままドラッグすると、地図が動きます。\n・まちがえたら、Ctrl+Z か、上の {{undo:元に戻す}} で戻せます。'),
        },
        {
          screen: 'map', title: 'ほかの道具',
          look: () => q('.map-tools'),
          text: 'ほかの道具では、次のことができます。\n・{{brush:陸}} {{wave:海・湖}} {{mountain:起伏}} {{layers:地面}}：なぞって、地形を描きます。\n・{{eraser:消す}}：山・木・町などの素材を消します。陸を消すときは、{{wave:海・湖}} でなぞります。\n・{{route:道・川}} {{polygon:領域}} {{text:文字}}：道や国の範囲、地名を描き込みます。\n・{{ruler:距離}}：2つの所の道のりと、旅の日数を測ります。',
        },
      ],
    },

    finish: {
      title: '保存・書き出し・採点', minutes: 2, mode: 'practice',
      desc: '作品をファイルに残す方法・採点・設定の場所を知って、作品の一覧に戻ります。',
      learned: ['{{download:書き出し・バックアップ}} で、作品をファイルに残す', '{{trophy:採点}} で、作品を採点する', '{{sliders:設定}} で、文字の大きさやロックなどを変える', '{{home:作品}} で、作品の一覧に戻る'],
      steps: [
        {
          screen: 'write', title: '作品をファイルに残す',
          text: '作品をファイルにして残せます。ブラウザのデータが消えても、バックアップのファイルがあれば元に戻せます。',
          words: ['書き出し', 'バックアップ'],
          ops: [
            { say: '画面の上の {{download:書き出し・バックアップ}} を押します。', screen: null, at: () => byTitle('書き出し・バックアップ'), goal: () => !!exportMenu(), demo: () => press(byTitle('書き出し・バックアップ')) },
            {
              say: 'バックアップは、ここから保存します。いまは、見るだけです。', list: '出てきたメニューを見ます。', look: true, screen: null,
              at: () => byText('.popmenu .popmenu-item', 'バックアップ'), needs: exportMenu, back: 0,
            },
          ],
          leave: () => document.querySelectorAll('.popmenu').forEach((m) => m.remove()),
          done: 'ときどき、バックアップを保存しましょう。ファイルは、この端末の「ダウンロード」に入ります。どこにも送りません。投稿サイト用の文章・新人賞の応募・Word・電子書籍・印刷も、同じメニューからできます。',
        },
        {
          screen: 'write', title: '作品を採点する',
          text: '作品の「面白さ」「奇抜さ」「売れるか」を、10点満点で採点します。',
          words: ['採点'],
          // 練習帳に何も書いていなければ、練習用の文を入れておく（点が出るように）
          prep: () => (P() && P().chapters.some((ch) => (ch.body || '').trim()) ? null : practiceChapter(RUBY_TITLE, RUBY_DONE)),
          ops: [
            { say: '画面の上の {{trophy:採点}} を押します。', screen: null, at: () => q('.score-btn'), goal: () => !!modalTitled(/^作品の採点/), demo: () => press(q('.score-btn')) },
            { say: '見終えたら、右上の {{x:閉じる}} を押します。', screen: null, slow: true, at: () => closeBtnOf(modalTitled(/^作品の採点/)), goal: () => !modalTitled(/^作品の採点/), demo: () => press(closeBtnOf(modalTitled(/^作品の採点/))), demoWait: 2200 },
          ],
          done: '練習帳はまだ短いので、点は低めに出ます。文章の形から数えた、目安の点です。',
        },
        {
          screen: 'write', title: '設定を見る',
          text: '文字の大きさ・画面の色（明るい・暗い）・空白の幅・パスワードのロックなどを、「設定」で変えられます。',
          ops: [
            { say: () => `${navWhere()}の {{sliders:設定}} を押します。`, screen: null, at: () => q('.nav-settings'), goal: () => !!modalTitled(/^設定$/), demo: () => press(q('.nav-settings')) },
            { say: '見終えたら、右上の {{x:閉じる}} を押します。', screen: null, slow: true, at: () => closeBtnOf(modalTitled(/^設定$/)), goal: () => !modalTitled(/^設定$/), demo: () => press(closeBtnOf(modalTitled(/^設定$/))), demoWait: 2200 },
          ],
          done: '変えた設定は、すぐに保存されます。',
        },
        {
          screen: 'write', title: '作品の一覧に戻る',
          text: '作品の一覧では、新しい作品を作ったり、選んで開いたりします。',
          ops: [opNav('home')],
          done: '練習帳もこの一覧に出ています。',
        },
        {
          screen: 'home', title: '自分の作品を始めるには',
          look: () => byText('.home .btn', '新しい作品'),
          text: '自分の小説は、{{plus:新しい作品}} から始めます。\n練習帳は、いらなくなったら、練習帳の {{more:その他の操作}} から、ごみ箱へ移せます。',
        },
      ],
    },

    challenge: {
      title: '腕だめし（案内なし）', minutes: 3, mode: 'practice',
      desc: 'これまでに覚えた操作を、案内なしでやってみます。',
      learned: ['案内なしで、話を足す・傍点・設定資料・アイデアができた'],
      steps: [
        {
          kind: 'check', screen: 'write', title: '案内なしで、やってみよう',
          text: 'これまでのレッスンで覚えた操作です。どの順でもかまいません。1つできるたびに、この一覧に印が付きます。',
          words: ['傍点'],
          prep: closeDrawers,
          begin: (c) => {
            const p = P();
            c.ch = new Set(p.chapters.map((x) => x.id));
            c.places = entries('place').length;
            c.ideas = ideaCount();
            c.emph = emphCount();
          },
          items: [
            { label: '新しい話を足して、名前を付ける', hint: '{{sidebar:話の一覧}} → {{plus:新しい話を追加}} → 本文の上の、話の名前の欄', test: (c) => P().chapters.some((x) => !c.ch.has(x.id) && (x.title || '').trim() && !DEFAULT_CH.test(x.title.trim())) },
            { label: '本文の言葉に、傍点を付ける', hint: '言葉を選んで、本文の上の {{傍点}}', test: (c) => emphCount() > c.emph },
            { label: '設定資料に「場所」を1つ作る', hint: '{{users:設定資料}} → {{map:場所}} → {{plus:追加}}', test: (c) => entries('place').length > c.places },
            { label: 'アイデアを1つメモする', hint: '{{bulb:アイデア}} → 書いて {{plus:メモする}}', test: (c) => ideaCount() > c.ideas },
          ],
        },
      ],
    },

    'tour-lore': {
      title: '見学：設定資料のくわしい機能', minutes: 2, mode: 'sample',
      desc: 'サンプル作品で、台詞集・出番表・相関図・世界観ルール・年表を見て回ります。',
      steps: [
        { route: 'lore', params: () => { const e = sampleEntry('セレナ') || sampleEntry('リオ'); return e ? { id: e.id } : {}; }, at: () => q('.lore-detail'), title: '項目の中身', text: '「照合」の印が付いた欄（年齢・一人称・髪や瞳の色など）は、本文と照らし合わせます。\n・関係と呼び方を書くと、台詞の呼び方の食い違いにも気づきます。\n・自分で描いた絵（立ち絵）も貼れます。相関図や資料にも出ます。' },
        { route: 'lore', params: () => { const e = sampleEntry('セレナ') || sampleEntry('リオ'); return e ? { id: e.id } : {}; }, at: () => byText('.lore-detail .form-section', '台詞集'), title: '台詞集', text: 'その人物の台詞を、話ごとに集めます。\n口調や一人称のぶれを、読み比べられます。' },
        { route: 'lore', params: () => ({}), prep: () => click(byText('.lore-tab', '出番表')), at: () => q('.cast-pane'), title: '出番表', text: 'だれが、どの話に何回出てくるかの表です。\n退場したあとに名前が出る話は、赤く示します。' },
        { route: 'lore', prep: () => click(byText('.lore-tab', '相関図')), at: () => q('.lore-detail'), title: '相関図', text: () => `人物どうしの関係を、図にします。\n人物を${touch() ? '指で動かして' : 'ドラッグして'}、配置を変えられます。PNG（画像）で保存もできます。` },
        { route: 'lore', prep: () => click(byText('.lore-tab', '世界観')), at: () => q('.lore-detail'), title: '世界観ルール', text: '舞台（日本・地球・別の惑星）・通貨・単位・暦・文明の水準・この世界にない言葉などを決める所です。\n決めておくと、次のような食い違いに気づけます。\n・本文の「円」「メートル」「月が二つ」など、舞台と合わない言葉\n・設定どうしの食い違い' },
        { route: 'lore', prep: () => click(byText('.lore-tab', '年表')), at: () => q('.timeline') || q('.tlb') || q('.lore-detail'), title: '年表', text: '出来事を、時期の順に並べます。\n・「王国暦312年」のように年を書くと、出来事の間（「15年後」など）が自動で出ます。\n・「重要」などの種類を付けると、色と形で見分けられます。\n・「世界ごとの段に分ける」を押すと、現代と異世界のように、上下に分けて見られます。\n・場所を選ぶと、地図にも印が立ちます。' },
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
      desc: 'サンプル作品で、領域・詳細・到達圏（何日で行けるか）・地図を画像で保存するボタンを見ます。',
      steps: [
        { route: 'map', at: () => q('.map-tool[data-tool="area"]'), title: '領域', text: '「領域」は、国や領地の範囲のことです。\n・{{polygon:領域}} の道具でなぞると、国の範囲が広がります。けずる・分ける・新しく作る、もここで選べます。\n・{{cursor:選択}} のまま国を押すと、その国の範囲が光ります。\n・設定資料の生物の「すみか」も、囲んで描けます。' },
        { route: 'map', reveal: 'mapSheet', prep: () => { if (MAPV() && MAPV().selectStamps) MAPV().selectStamps([]); }, at: () => q('.map-inspector'), title: '詳細パネル', text: () => `${drawers() ? '下から出る' : ''}「詳細」には、選んだ物の設定が出ます。何も選んでいないときは、3つに分かれています。\n・国・領域：国の一覧。押すと、その範囲が光ります。\n・地名：地名の一覧と「道のり表」（地名どうしが何日かかるか）\n・地図の設定：縮尺・物語の足どり・年表の出来事・凡例・「時代」など。上の {{sliders:地図の設定}} からも開けます。` },
        { route: 'map', reveal: 'mapSheet', prep: () => {
          const p = P(); const m = p && p.maps[0]; const rune = sampleEntry('王都ルーネ');
          const st = m && rune ? m.stamps.find((s) => s.entryId === rune.id) : null;
          if (st && MAPV() && MAPV().selectStamps) MAPV().selectStamps([st.id]);
        }, at: () => q('.reach-pane'), title: '到達圏（ここから何日で行けるか）', text: '町や城を選んで「到達圏を表示」を押すと、徒歩・馬・馬車で何日で行ける範囲かを描きます。\nその中の地名を、日数つきで並べます。' },
        { route: 'map', at: () => byText('.map-topbar button', '画像で保存') || byText('button', '画像で保存'), title: '画像で保存', text: '地図を、PNG・JPEG の画像にして保存します。\n凡例・縮尺・題名も入ります。印刷に使える大きさも選べます。' },
      ],
    },

    // ───── ここから、増えた機能のレッスンと見学ツアー（2027-01-02 追加） ─────
    ask: {
      title: '困ったときに聞く', minutes: 2, mode: 'practice',
      desc: '「〇〇はできる？」「〇〇はどうやる？」を、ことばで聞いて、答えを読みます。',
      learned: ['{{ask:質問する}} で、使い方をことばで聞く', '答えから、その画面へすぐ行ける'],
      steps: [
        {
          screen: 'home', title: 'ことばで聞いてみる',
          text: '使い方が分からなくなったら、{{ask:質問する}} で聞けます。\n答えはこのアプリの中に入っているので、どこにも送りません。\nAI のキーを入れている人は、AI にも聞けます（そのときだけ、聞いた文が AI に送られます。キーがなければ、AI は動きません）。',
          words: ['質問する'],
          prep: shutModals,
          ops: [
            { say: () => `${byTitle('質問する') ? navWhere() + 'の ' : ''}{{ask:質問する}} を押します。`, screen: 'home', at: askBtn, goal: () => !!q('.ask-input'), demo: () => press(askBtn()) },
            opTap(() => q('.ask-input'), '聞きたいことを書く欄を押します。', { screen: null, needs: () => !!q('.ask-input'), back: 1 }),
            opField('バックアップ', () => q('.ask-input'), () => { const t = q('.ask-input'); return t ? t.value : ''; },
              { say: '聞きたいことを書きます。', list: '[[バックアップ]] と書きます。', screen: null, needs: () => !!q('.ask-input'), back: 2, keep: () => [q('.ask-submit')] }),
            { say: '{{search:調べる}} を押します。', screen: null, at: () => q('.ask-submit'), goal: () => !!q('.ask-card'), demo: () => press(q('.ask-submit')), needs: () => !!q('.ask-input') && !!q('.ask-input').value.trim(), back: 1, slow: true },
            { say: '出てきた答えを読みます。', list: '答えの文を見ます。', look: true, screen: null, at: () => q('.ask-card'), needs: () => !!q('.ask-card'), back: 1 },
            { say: '見終えたら、右上の {{x:閉じる}} を押します。', screen: null, slow: true, at: () => closeBtnOf(modalTitled(/^質問する$/)), goal: () => !modalTitled(/^質問する$/), demo: () => press(closeBtnOf(modalTitled(/^質問する$/))) },
          ],
          leave: shutModals,
          done: '答えの下に「その画面を開く」や「練習してみる」が出ることがあります。そこから、すぐに行けます。\nぴったりの答えがないときは、近い答えが出ます。「使い方」の中にも、同じ {{ask:質問する}} があります。',
        },
      ],
    },

    score: {
      title: '採点してみる', minutes: 2, mode: 'practice',
      desc: '作品を採点して、細かい項目と、基準にした人気作の一覧を見ます。',
      learned: ['{{trophy:採点}} で、作品を採点する', '「項目ごとの内訳」で、細かい点を見る', '「基準にした人気作」の一覧を見る'],
      steps: [
        {
          screen: 'write', title: '採点してみる',
          text: () => `「面白さ」「奇抜さ」「売れるか」を10点満点で出します。\n点数は、100個の細かい項目と、人気作${(NS.ScoringWorks && NS.ScoringWorks.WORKS ? NS.ScoringWorks.WORKS.length : 559)}作から出しています。\n文章の形から数えた目安です。この端末の中だけで計算して、どこにも送りません。`,
          words: ['採点'],
          prep: () => { shutModals(); return P() && P().chapters.some((ch) => (ch.body || '').trim()) ? null : practiceChapter(RUBY_TITLE, RUBY_DONE); },
          ops: [
            { say: '画面の上の {{trophy:採点}} を押します。', screen: 'write', at: () => q('.score-btn'), goal: () => !!scoreBlock('項目ごとの内訳'), demo: () => press(q('.score-btn')), slow: true },
            { say: '「項目ごとの内訳」を押して開きます。', screen: null, at: () => scoreBlock('項目ごとの内訳'), goal: () => scoreOpen('項目ごとの内訳'), demo: () => press(scoreBlock('項目ごとの内訳')), needs: () => !!scoreBlock('項目ごとの内訳'), back: 1 },
            { say: '点の低い項目を見ます。', list: '点の低い項目を見ます。', look: true, screen: null, at: () => q('.score .sc-parts') || scoreBlock('項目ごとの内訳') },
            { say: '「基準にした人気作」を押して開きます。', screen: null, at: () => scoreBlock('基準にした人気作'), goal: () => !!q('.sc-ref .sc-work'), demo: () => press(scoreBlock('基準にした人気作')), needs: () => !!scoreBlock('基準にした人気作'), back: 1, slow: true },
            { say: '見終えたら、右上の {{x:閉じる}} を押します。', screen: null, slow: true, at: () => closeBtnOf(modalTitled(/^作品の採点/)), goal: () => !modalTitled(/^作品の採点/), demo: () => press(closeBtnOf(modalTitled(/^作品の採点/))) },
          ],
          leave: shutModals,
          done: '直すと点が上がる順に、項目が並んでいます。\n人気作の一覧には、受賞や部数などの事実と、その出典が付いています。感想のまとめがある作品もあります。',
        },
      ],
    },

    handy: {
      title: 'スマホで地図を見やすくする', minutes: 2, mode: 'practice',
      only: () => touch(),
      desc: '地図を画面いっぱいに出して、戻し方の札をたたみます。',
      learned: ['地図を画面いっぱいに出す', '戻し方の札を、押してたたむ', '{{shrink:もとの画面}} で戻る'],
      steps: [
        {
          screen: 'map', title: '地図を画面いっぱいに出す',
          text: '細い画面では、地図が小さくて見えにくくなります。\n地図だけを画面いっぱいに出すと、上下の帯が消えて、地図が広く使えます。\n戻し方の札が地図にかぶるときは、押すと小さくたためます。',
          prep: ensureMap,
          ops: [
            { say: '地図の上の {{expand:画面いっぱい}} を押します。', screen: 'map', at: () => byTitle('地図だけを画面いっぱい'), goal: () => !!(NS.MapFull && NS.MapFull.full), demo: () => press(byTitle('地図だけを画面いっぱい')), slow: true },
            { say: '札のはしの {{right:たたむ}} を押します。', screen: null, at: () => q('.mapfull-fold'), goal: () => !!(NS.MapFull && NS.MapFull.folded), demo: () => press(q('.mapfull-fold')), needs: () => !!(NS.MapFull && NS.MapFull.full), back: 1 },
            { say: 'もう一度押して、元に戻します。', screen: null, at: () => q('.mapfull-fold'), goal: () => !!(NS.MapFull && !NS.MapFull.folded), demo: () => press(q('.mapfull-fold')), needs: () => !!(NS.MapFull && NS.MapFull.full), back: 2 },
            { say: '{{shrink:もとの画面}} を押して、戻ります。', screen: null, at: () => q('.mapfull-out'), goal: () => !(NS.MapFull && NS.MapFull.full), demo: () => press(q('.mapfull-out')), needs: () => !!(NS.MapFull && NS.MapFull.full), back: 3 },
          ],
          leave: () => { if (NS.MapFull && NS.MapFull.full) safe(() => NS.MapFull.setFull(false)); },
          done: 'たたむと、丸いボタン1つになります。\nAndroid の「戻る」でも、もとの画面に戻れます。\n地図だけを横画面にするボタンも、となりにあります。横にすると、横長の地図が大きく見えます。',
        },
      ],
    },

    'tour-publish': {
      title: '見学：作品を世に出す', minutes: 3, mode: 'sample',
      desc: 'サンプル作品で、投稿サイト用の書き出し・新人賞への応募・書いた日の証拠を見て回ります。',
      steps: [
        { route: 'write', prep: () => { shutModals(); openExport(); }, at: () => menuItem('投稿サイト用に書き出す') || exportBtn(), title: '投稿サイト用に書き出す',
          text: '小説家になろう・カクヨム・アルファポリス・pixiv の書き方に直して書き出します。\nルビや傍点の書き方は、サイトごとに違うので、選んだサイトの形に変えます。\nそのまま、そのサイトの投稿の画面へ移れます。' },
        { route: 'write', prep: () => { shutModals(); openExport(); }, at: () => menuItem('新人賞に応募する') || exportBtn(), title: '新人賞に応募する',
          text: '公募の一覧（締め切り・枚数・あて先）を見て、その賞の形で書き出せます。\n公式ページも開けます。決まりは必ず公式で確かめてください。' },
        { route: 'write', prep: () => { shutModals(); openExport(); }, at: () => menuItem('原稿用紙・応募書式で印刷') || exportBtn(), title: '原稿用紙で印刷する',
          text: '20字×20行などの原稿用紙の形で、PDF にできます。\nWord（.docx）でも書き出せます。' },
        { route: 'write', prep: () => { shutModals(); openExport(); }, at: () => menuItem('書いた日の証拠') || exportBtn(), title: '書いた日の証拠',
          text: '「自分が先に書いた」ことの手がかりを残します。\n本文そのものは送りません。本文から作った短い印（ハッシュ）だけを、日時の記録に預けます。\nペンネームを決めておくと、証拠に名前が入ります。' },
        { route: 'write', prep: shutModals, at: () => byTitle('版の保存と履歴'), title: '版の保存と履歴',
          text: '書き進めた途中の形を、名前を付けて残せます。\n前の版と見くらべたり、戻したりできます。' },
        { route: 'write', prep: () => { shutModals(); openExport(); }, at: () => menuItem('作品のバックアップ') || exportBtn(), title: 'バックアップ',
          text: '作品ぜんぶを1つのファイル（.json）にして残します。\nブラウザのデータが消えても、このファイルがあれば元に戻せます。ときどき保存してください。',
          leave: shutModals },
      ],
    },
    'tour-research': {
      title: '見学：調べる・まとめる', minutes: 3, mode: 'sample',
      desc: 'サンプル作品で、辞書・創作ノート・食い違いチェック・本文の検索を見て回ります。',
      steps: [
        { route: 'write', prep: shutModals, at: () => byTitle('辞書で調べる'), title: '辞書で調べる',
          text: '言葉の意味と、ものの始まり・歴史・伝説の諸説を調べられます。\n開いたときだけ読み込むので、書く画面は重くなりません。' },
        { route: 'ideas', prep: () => { shutModals(); click(byText('.idea-mode .tab', '創作ノート')); }, at: () => q('.note-pane') || q('.idea-mode'), title: '創作ノート',
          text: '設定資料を作らずに書いた小説から、人物・場所・用語と、本文に書いてあることを自動でまとめます。\nはじめはオフです。オンにすると、まとめが出ます。自分で書く欄は、オフでも使えます。' },
        { route: 'lore', prep: () => { shutModals(); click(byText('.lore-tab', '食い違い')); }, at: () => q('.cross-card') || q('.lore-detail'), title: '食い違いチェック',
          text: '設定資料と本文を1つずつ見くらべて、食い違っている所を知らせます。\n「瞳は青」と書いた人物が、本文で「黒い瞳」になっていれば、ここに出ます。' },
        { route: 'lore', prep: () => click(byText('.cross-chip', '見てほしい')) || null, at: () => q('.cross-chip') || q('.cross-card'), title: '「食い違い」と「見てほしい」',
          text: 'はっきり食い違う所は「食い違い」、どちらとも言えない所は「見てほしい」に分けます。\n見落としを減らすため、少しでもあやしい所は「見てほしい」に入れています。' },
        { route: 'write', prep: shutModals, at: () => byTitle('検索・置換'), title: '本文で探す・入れ替える',
          text: '言葉を探して、まとめて入れ替えられます。\n人物の名前を変えたくなったときに使います。' },
        { route: 'write', reveal: 'panel', prep: shutModals, at: () => q('.panel-tabs [data-tab="stats"]') || q('.panel-tabs'), title: '統計',
          text: '文字数・話ごとの長さ・よく使う言葉などを見られます。\n「資料」では、書きながら設定資料を見られます。',
          leave: shutModals },
      ],
    },
    'tour-mapphoto': {
      title: '見学：地図に画像を貼る', minutes: 2, mode: 'sample',
      desc: 'サンプル作品で、自分で描いた地図の画像を貼って使うやり方を見ます。',
      steps: [
        { route: 'map', prep: shutModals, at: () => newMapBtn() || q('.map-list') || q('.map-topbar'), title: '画像から地図を作る',
          text: '{{plus:新しい地図}} の中に「画像を貼る」があります。\n自分で描いた地図や、ほかの場所で作った地図の画像を、そのまま地図にできます。\n（いま地図があるときは、このボタンは地図の一覧のそばにあります）' },
        { route: 'map', reveal: 'mapSheet', prep: () => click(byText('.tab', '地図の設定')), at: () => q('.map-photo-part') || q('.map-inspector'), title: 'あとから貼る・取りかえる',
          text: '「地図の設定」の中の {{image:画像を貼る}} で、あとから貼れます。取りかえも消すのもここです。' },
        { route: 'map', reveal: 'mapSheet', at: () => q('.map-photo-part') || q('.map-inspector'), title: '画像の濃さ',
          text: '「画像の濃さ」を下げると、画像が薄くなり、下の地形が透けます。\n貼った画像をなぞって、同じ形の陸を描くときに使います。描き終えたら、濃さを戻すか、画像を隠します。' },
        { route: 'map', reveal: 'mapSheet', at: () => q('.map-photo-part') || q('.map-inspector'), title: '陸と海を読み取る',
          text: '「陸と海を読み取る」を押すと、画像の色から陸と海を見分けて、地図の陸にします。\nそのあとは、道や町を置く・距離を測るなど、ふつうの地図と同じことができます。',
          leave: shutModals },
      ],
    },
    'tour-timeline': {
      title: '見学：年表', minutes: 2, mode: 'sample',
      desc: 'サンプル作品で、年表の段・月日・拡大縮小・丸の種類を見ます。',
      steps: [
        { route: 'lore', prep: () => { shutModals(); click(byText('.lore-tab', '年表')); }, at: () => q('.timeline') || q('.tlb') || q('.lore-detail'), title: '出来事を並べる',
          text: '出来事を時期の順に並べます。「王国暦312年」のような、その世界だけの年も書けます。' },
        { route: 'lore', at: () => q('.tl-row') || q('.timeline') || q('.lore-detail'), title: '世界ごとの段',
          text: '世界（地球・異世界など）ごとに段を分けられます。\n時間の進み方が違う世界も、段ごとに決められます。' },
        { route: 'lore', at: () => q('.tlb') || q('.timeline'), title: '拡大・縮小',
          text: 'いちばん拡大すると、1日ずつの丸になります。縮めると、1週間・1か月にまとまった丸になり、押すと中の1日1日が見られます。\n指2本でも、拡大・縮小できます。' },
        { route: 'lore', at: () => q('.tl-dot') || q('.timeline'), title: '丸の色と形',
          text: '「重要」「些細な事」などの種類で、丸の色と形が変わります。\n丸を押すと、中身が出ます。いくつも並べて見られます。',
          leave: shutModals },
      ],
    },
    'tour-settings': {
      title: '見学：設定とまもり', minutes: 3, mode: 'sample',
      desc: 'ロック・バックアップ・AI のキー・水曜のメンテナンスなど、設定の場所を見て回ります。',
      steps: [
        { route: 'write', prep: () => { shutModals(); press(q('.nav-settings')); }, at: () => modalTab('表示・入力') || q('.modal-overlay'), title: '表示・入力',
          text: '文字の大きさ・書体・行間・画面の色を変えられます。\n「持つ手」で、メニューとボタンを右か左に寄せられます。片手で持つときに使います。' },
        { route: 'write', prep: () => { shutModals(); press(q('.nav-settings')); click(modalTab('セキュリティ')); }, at: () => modalTab('セキュリティ') || q('.modal-overlay'), title: 'セキュリティ（ロック）',
          text: 'パスワードでロックをかけると、作品が暗号になります。\n指紋・顔・画面ロックの番号でも開けられます。\nパスワードを忘れたときのために、復元コードを必ず保存してください。' },
        { route: 'write', prep: () => { shutModals(); press(q('.nav-settings')); click(modalTab('データ')); }, at: () => modalTab('データ') || q('.modal-overlay'), title: 'データ（バックアップ・点検）',
          text: '作品の保存場所と、自動バックアップのフォルダを決められます。\n毎週水曜の朝4時に、このアプリが自分で点検します（日本時間。書きかけは守ります）。\n辞書のデータだけを消すボタンもここです。作品や設定資料には触れません。' },
        { route: 'write', prep: () => { shutModals(); press(q('.nav-settings')); click(modalTab('AI')); }, at: () => modalTab('AI') || q('.modal-overlay'), title: 'AI',
          text: 'AI を使いたい人だけ、自分のキーを入れます。キーを入れなければ、AI は動きません。\n料金はキーの持ち主にかかります。月の上限を決められます。\nキーは人に見せないでください。' },
        { route: 'write', prep: shutModals, at: () => q('.nav-settings'), title: '困ったときは',
          text: '{{ask:質問する}} で、ことばで聞けます。\n「使い方」には、練習レッスンと見学ツアー、言葉の説明、よくある質問があります。',
          leave: shutModals },
      ],
    },
  };
  // 体験レッスン（練習帳で操作する）と、見学ツアー（サンプル作品で見る）
  /** はじめて開いたときの、1分の練習（くわしいレッスンの並び ORDER には入れない） */
  const FIRST = 'first';
  const ORDER = ['basics', 'fix', 'lore', 'ask', 'ideas', 'map', 'handy', 'finish', 'score', 'challenge'];
  const TOURS_ORDER = ['tour-lore', 'tour-creature', 'tour-map', 'tour-mapphoto', 'tour-timeline', 'tour-research', 'tour-publish', 'tour-settings'];
  /** 見学ツアーの章分け（「使い方」の中で、まとまりごとに並べる） */
  const TOUR_GROUPS = [
    ['物語の設定を作る', ['tour-lore', 'tour-creature', 'tour-timeline']],
    ['地図を作る', ['tour-map', 'tour-mapphoto']],
    ['調べる・まとめる', ['tour-research']],
    ['作品を世に出す', ['tour-publish']],
    ['設定とまもり', ['tour-settings']],
  ];
  /** その機器で使えるレッスンだけ（only を書いたものは、合うときだけ出す） */
  const fitsHere = (id) => { const L = LESSONS[id]; return !!L && (!L.only || safe(L.only, false)); };
  const orderNow = () => ORDER.filter(fitsHere);
  const toursNow = () => TOURS_ORDER.filter(fitsHere);

  /*
   * ───── 「全部を順番に見る」（2027-01-02） ─────
   * 機能ごとに「動かして見せる（見学ツアー）」→「試しにやってみる（体験レッスン）」→ 次へ、と進みます。
   * はじめの1分の練習のあとに「簡単に」か「全部」かを選べて、途中でやめても続きから見られます。
   * 「簡単に」を選んだ人には、その機能をはじめて開いたときに、短いヒント（js/tips.js）で知らせます。
   */
  const RUN_KEY = 'tsuzuri.tourRunAll';
  // 機能ごとに「動かして見せる（見学ツアー）」→「試しにやってみる（体験レッスン）」の順に並べる
  const RUN_ORDER = [
    'basics', 'fix',
    'tour-lore', 'lore', 'tour-creature', 'tour-timeline',
    'ask', 'ideas',
    'tour-map', 'map', 'tour-mapphoto', 'handy',
    'tour-research',
    'tour-publish', 'finish', 'score',
    'tour-settings',
    'challenge',
  ];
  const runList = () => RUN_ORDER.filter(fitsHere);
  const runOn = () => !!UI.lsGet(RUN_KEY, false);
  const setRun = (on) => UI.lsSet(RUN_KEY, !!on);
  /** 次にすること（この機器で使えて、まだ終えていないもの。afterId があれば、その次から探す） */
  const runNext = (afterId) => {
    const d = done();
    const list = runList();
    const i = afterId ? list.indexOf(afterId) : -1;
    return list.slice(i + 1).find((k) => !d.includes(k)) || (i >= 0 ? null : list.find((k) => !d.includes(k)) || null);
  };
  const runLeft = () => runList().filter((k) => !done().includes(k)).length;
  /** 「全部を順番に見る」を始める（続きがあれば、そこから） */
  function runAll() {
    setRun(true);
    const id = runNext(null);
    if (id) start(id);
    else { UI.toast('ぜんぶ見終えています。見たい所は「使い方」から選べます'); menu(); }
  }
  /** 「簡単に」：基本だけで始める。ほかの使い方は、その機能をはじめて開いたときに知らせる */
  function runEasy() {
    setRun(false);
    if (NS.Tips && !NS.Tips.enabled()) NS.Tips.setEnabled(true);
    stop(true);
    UI.toast('基本だけで始めます。ほかの使い方は、その画面をはじめて開いたときに知らせます');
  }
  // 前の版の名前で呼ばれたとき（「はじめての方へ」のツアーは、最初のレッスンに）
  const ALIAS = { intro: 'basics', write: 'basics', creature: 'tour-creature' };

  // ───── 終えたレッスンの記録（この端末のブラウザの中だけ） ─────
  function done() { return UI.lsGet('tsuzuri.toursDone', []) || []; }
  function markDone(id) { const d = done(); if (!d.includes(id)) { d.push(id); UI.lsSet('tsuzuri.toursDone', d); } }

  // ───── 画面に重ねる案内（体験レッスンと見学ツアーで使うもの） ─────
  let cur = null;
  const WC = NS.WordCheck;
  const EDGE = 8; // 画面の端との余白
  const GAP = 12; // 指し示す所と、説明のあいだ
  const OVERLAYS = '.modal-overlay, .pv-overlay, .popmenu, .popover';
  // 操作のたびに様子を見る（欄に入った・出た＝キーボードが出る・しまう、変換の途中・終わり、も）
  const TOUCHED = ['input', 'keydown', 'click', 'pointerup', 'change', 'focusin', 'focusout', 'compositionstart', 'compositionupdate', 'compositionend'];
  const textEntry = (el) => !!el && (el.tagName === 'TEXTAREA' || el.isContentEditable || (el.tagName === 'INPUT' && /^(text|search|email|url|tel|number|password|)$/.test(el.type || '')));
  /** 中で問い合わせに失敗しても、案内は続ける（まだ画面にない物をたずねたときなど） */
  const safe = (fn, or) => { try { return fn(); } catch (e) { return or === undefined ? null : or; } };
  const calm = () => mq('(prefers-reduced-motion: reduce)');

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


  /** 読み上げ用（画面には出さない）。手順が替わった・できたことを、画面の読み上げに知らせる */
  function announce(msg) {
    const c = cur;
    if (!c || !c.live) return;
    c.live.textContent = '';
    setTimeout(() => { if (cur === c) c.live.textContent = msg; }, 60);
  }

  // 大きな説明を読む間は、後ろのアプリを操作できないようにする（MDN「inert」）。案内と、下の知らせ（#toast）は除く
  let inerted = null;
  function setInert(layer, on) {
    if (on && !inerted) {
      inerted = Array.from(document.body.children).filter((el) => el !== layer && el.id !== 'toast' && !el.inert && !/^(SCRIPT|NOSCRIPT|STYLE|LINK|TEMPLATE)$/.test(el.tagName));
      inerted.forEach((el) => { el.inert = true; });
    } else if (!on && inerted) {
      inerted.forEach((el) => { el.inert = false; });
      inerted = null;
    }
  }

  /** 開いているダイアログ・メニューを閉じる（× があれば、それを押したことにして、閉じるときの処理も通す） */
  function closeOverlays() {
    Array.from(document.querySelectorAll(OVERLAYS)).reverse().forEach((o) => {
      const x = o.querySelector('.modal-header [title="閉じる"], [title^="閉じる"]');
      if (x) safe(() => x.click());
      if (o.isConnected) o.remove();
    });
  }

  async function start(id, opts) {
    opts = opts || {};
    id = ALIAS[id] || id;
    const L = LESSONS[id];
    if (!L) return;
    const carried = cur ? cur.prev : null;
    stop(true);
    if (welcoming) welcoming(); // 「ようこそ」が出ていれば閉じる（重ねない）
    // 開いているダイアログ・メニューは閉じる（案内する所に重ならないように）
    closeOverlays();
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
    await show(0);
  }

  function mount(id, L, prev) {
    const sample = L.mode === 'sample';
    const layer = h('div', { class: 'tour-layer' + (sample ? ' tour-sample' : ' tour-practice') });
    const ring = h('div', { class: 'tour-ring', 'aria-hidden': 'true', hidden: true });
    const live = h('div', { class: 'tour-live', 'aria-live': 'polite', role: 'status' });
    cur = { id, L, i: -1, step: null, ctx: null, shared: {}, state: 'loading', view: sample ? 'pop' : 'page', layer, ring, live, el: null, token: 0, lastInput: 0, tapAt: 0, tapEl: null, composing: false, prev, raf: 0 };
    const c = cur;
    if (sample) mountPop(c); else mountPractice(c);
    document.body.appendChild(layer);
    document.documentElement.classList.add('touring');
    c.onAny = (e) => {
      if (cur !== c) return;
      const out = !c.layer.contains(e.target);
      const comp = /^composition/.test(e.type);
      if (comp) c.composing = e.type !== 'compositionend';
      if ((e.type === 'input' || e.type === 'keydown' || comp) && out) c.lastInput = Date.now();
      if ((e.type === 'pointerup' || e.type === 'click') && out) { c.tapAt = Date.now(); c.tapEl = e.target; }
      schedule();
    };
    c.onMove = () => { c.movedAt = Date.now(); schedule(); };
    TOUCHED.forEach((t) => document.addEventListener(t, c.onAny, true));
    if (c.onKey) document.addEventListener('keydown', c.onKey, true);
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
    leaveStep(c);
    cur = null;
    setInert(c.layer, false);
    clearTimeout(c.timer);
    clearTimeout(c.advance);
    if (c.raf) cancelAnimationFrame(c.raf);
    TOUCHED.forEach((t) => document.removeEventListener(t, c.onAny, true));
    if (c.onKey) document.removeEventListener('keydown', c.onKey, true);
    window.removeEventListener('resize', c.onMove);
    window.removeEventListener('scroll', c.onMove, true);
    window.removeEventListener('tsuzuri:viewport', c.onMove);
    if (window.visualViewport) { window.visualViewport.removeEventListener('resize', c.onMove); window.visualViewport.removeEventListener('scroll', c.onMove); }
    if (c.unBack) c.unBack();
    if (c.unKeyboard) c.unKeyboard();
    if (c.revealed) safe(() => REVEAL[c.revealed].close());
    c.layer.remove();
    document.documentElement.classList.remove('touring');
    if (silent === true || c.state === 'end') return;
    // 途中で閉じたとき：どこからやり直せるか、元の作品へ戻るボタン
    UI.toast(c.L.mode === 'sample' ? '見学ツアーを閉じました' : `練習をやめました。${whereHelp()}から、いつでもやり直せます`, 'info',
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
  /** 案内をしまう（ロックの画面・確かめのダイアログが出ている間）。しまう間は、後ろを操作できるようにする */
  function hideLayer(c, on) {
    c.layer.hidden = on;
    setInert(c.layer, !on && c.view === 'page');
  }

  /** 定期的に（と、操作のたびに）様子を見る：できたか・指し示す所・説明の位置 */
  function tick() {
    const c = cur;
    if (!c) return;
    // ロックの画面が出ている間は隠す（ロックの画面の上に出さない）。
    // レッスンを終えた説明は、ダイアログやメニューを開いている間は隠す（「練習帳をごみ箱へ」の確かめなどのボタンに重ねない）。閉じるとまた出す
    const away = !!document.querySelector('.lock-screen, .lock-cover') || (c.state === 'end' && !!document.querySelector(OVERLAYS));
    hideLayer(c, away);
    if (away || c.state === 'loading') return;
    if (c.L.mode === 'sample') tickSample(c); else tickPractice(c);
  }

  /** 「戻る」：とばす手順を飛ばして、1つ前の手順へ（なければ -1） */
  function prevIndex() {
    const c = cur;
    for (let k = c.i - 1; k >= 0; k--) {
      const st = c.L.steps[k];
      if (!safe(() => st.skipIf && st.skipIf({ s: c.shared }))) return k;
    }
    return -1;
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

  /** 指し示す所が、ダイアログなどの下に隠れているか（案内は数えない） */
  function covered(el, host, rect) {
    const vw = window.innerWidth; const vh = window.innerHeight;
    let r = rect || el.getBoundingClientRect();
    // 見えている帯（スマートフォンの下の列・キーボードを除く）に入っている所だけで調べる（帯の外にはみ出た所を、隠れているとしない）。
    // 帯の外にしかない物（下の列のボタンなど）は、そのまま調べる
    const band = usable();
    const t = Math.max(r.top, band.top); const b = Math.min(r.bottom, band.bottom);
    if (b - t >= 8) r = { left: r.left, right: r.right, width: r.right - r.left, top: t, height: b - t };
    const box = host || el;
    // 案内（.tour-layer）は数えない：その下にある物を見る。
    // （説明が指す所に重なったとき、説明だけを見て「隠れていない」とすると、説明が行き来し、輪が点滅する）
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

  /** 輪を r の外側に置く */
  function placeRing(ring, r) {
    const pad = 4; const vw = window.innerWidth;
    const x0 = Math.max(2, r.left - pad); const y0 = Math.max(2, r.top - pad);
    const x1 = Math.min(vw - 2, r.right + pad); const y1 = Math.min(window.innerHeight - 2, r.bottom + pad);
    Object.assign(ring.style, { left: x0 + 'px', top: y0 + 'px', width: Math.max(0, x1 - x0) + 'px', height: Math.max(0, y1 - y0) + 'px' });
  }

  function dots(c) {
    const n = c.L.steps.length;
    if (n < 2) return null;
    return h('div', { class: 'tour-dots', 'aria-hidden': 'true' }, c.L.steps.map((_, k) => h('span', { class: 'tour-dot' + (k === c.i ? ' on' : k < c.i ? ' past' : '') })));
  }

  /** i 番目の手順を出す */
  async function show(i, o) {
    const c = cur;
    if (!c) return;
    if (c.L.mode === 'sample') await showSample(c, i); else await showStep(c, i, o || {});
  }

  // ───── 見学ツアー：指し示す所のそばに、吹き出しを出す（読んで「次へ」で進む） ─────
  function mountPop(c) {
    c.pop = h('div', { class: 'tour-pop', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': 'tour-title', tabindex: '-1' });
    c.arrow = h('div', { class: 'tour-arrow', 'aria-hidden': 'true', hidden: true });
    // 吹き出しの中にいるときだけ、Esc でやめる（アプリの Esc（ダイアログを閉じるなど）とぶつからないように）
    c.pop.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); stop(); } });
    c.layer.append(c.ring, c.pop, c.live);
  }

  async function showSample(c, i) {
    leaveStep(c); // 前の手順で開いたダイアログなどを閉じる
    if (i >= c.L.steps.length) { finishLesson(); return; }
    const token = ++c.token;
    const st = c.L.steps[i];
    Object.assign(c, { i, step: st, ctx: { s: c.shared }, el: null, min: false, state: 'loading', scrolledFor: null });
    c.pop.classList.add('loading');
    await prepareSample(c, st, token);
    if (cur !== c || token !== c.token) return;
    c.state = 'info';
    c.el = findTarget(st);
    renderSample(c);
    if (c.el) revealSample(c, c.el);
    placeSample(c);
    c.pop.classList.remove('loading');
    announce(`${c.L.title}、${i + 1}番目。${pick(st.title, c.ctx)}。${plain(pick(st.text, c.ctx))}`);
  }

  /** その手順の画面を開き、閉じた引き出しを開いてから指し示す */
  async function prepareSample(c, st, token) {
    const app = A();
    const params = st.params ? st.params() : null;
    if (c.revealed && c.revealed !== st.reveal) { safe(() => REVEAL[c.revealed].close()); c.revealed = null; await wait(150); }
    if (st.route && (app.route !== st.route || (params && (params.id || '') !== ((app.params || {}).id || '')))) {
      app.navigate(st.route, params || {});
      await wait(350);
    }
    if (cur !== c || token !== c.token) return;
    try { if (st.prep) await st.prep(); } catch (e) { /* 案内を続ける */ }
    await wait(st.prep ? 250 : 30);
    const el = st.at ? await waitFor(st.at, st.reveal ? 500 : 1800) : null;
    if (!el && st.reveal && REVEAL[st.reveal] && c.revealed !== st.reveal) {
      safe(() => { REVEAL[st.reveal].open(); c.revealed = st.reveal; });
      await waitFor(st.at, 1500);
    }
  }
  function findTarget(o) {
    const c = cur;
    if (!c || !o || !o.at || c.state === 'end') return null;
    return safe(() => vis(o.at(c.ctx)));
  }

  function headSample(c) {
    const n = c.L.steps.length;
    return h('div', { class: 'tour-head' },
      h('span', { class: 'tour-count' },
        h('span', { class: 'tour-name' }, c.L.title),
        c.state === 'end' || n < 2 ? null : h('span', { class: 'tour-num' }, `${c.i + 1} / ${n}`)),
      c.state === 'end' ? null : btn('', { icon: 'minus', ghost: true, small: true, class: 'tour-min-btn', title: '小さくする', onClick: () => { c.min = !c.min; placeSample(c); } }),
      btn('', { icon: 'x', ghost: true, small: true, class: 'tour-close', title: 'ツアーを閉じる', onClick: () => stop() }));
  }
  function renderSample(c) {
    const st = c.step;
    UI.clear(c.pop);
    c.pop.className = 'tour-pop';
    const back = prevIndex();
    const last = c.i >= c.L.steps.length - 1;
    UI.append(c.pop, [c.arrow, headSample(c),
      h('div', { class: 'tour-body' },
        h('h3', { class: 'tour-title', id: 'tour-title' }, h('span', { class: 'tour-title-text' }, pick(st.title, c.ctx))),
        h('div', { class: 'tour-text' }, rich(pick(st.text, c.ctx)))),
      h('div', { class: 'tour-foot' }, dots(c)),
      h('div', { class: 'tour-actions' },
        back >= 0 ? btn('戻る', { ghost: true, small: true, class: 'tour-back', onClick: () => show(back) }) : h('span'),
        btn(last ? 'おわる' : '次へ', { primary: true, small: true, class: 'tour-next', onClick: () => show(c.i + 1) }))]);
    // 小さくした吹き出しは、押すと元に戻る（ボタンを押したときは、そのボタンの働きだけ）。
    // 「小さくする」の絵は押したとたんに入れ替わる（押した所が文書から外れる）ので、押した所の並びは composedPath() で調べる
    c.pop.onclick = (e) => {
      if (!c.pop.classList.contains('min') || e.composedPath().some((n) => n.tagName === 'BUTTON')) return;
      c.min = false; c.open = true; placeSample(c);
    };
    focusSample(c);
  }
  /** キーボードで吹き出しを使っていた人のために、作り直した吹き出しへフォーカスを移す（書いている欄からは奪わない） */
  function focusSample(c) {
    const a = document.activeElement;
    if (a && a !== document.body && a.isConnected && !c.layer.contains(a)) return;
    safe(() => c.pop.focus({ preventScroll: true }));
  }
  function tickSample(c) {
    const el = findTarget(c.step);
    if (el !== c.el) { c.el = el; if (el) revealSample(c, el); }
    placeSample(c);
  }
  /** スマートフォン：吹き出しに隠れない所。吹き出しを下の端に置くときは、その上（above）。上の端に置くときは、その下（below） */
  function freeZones(band, ph) {
    return {
      above: { top: band.top + 48, bottom: band.bottom - EDGE - ph - GAP },
      below: { top: band.top + EDGE + ph + GAP, bottom: band.bottom },
    };
  }
  /** 指し示す所が画面の外なら、見える所まで動かす（同じ所は一度だけ） */
  function revealSample(c, el) {
    if (c.scrolledFor === el) return;
    c.scrolledFor = el;
    let r = el.getBoundingClientRect();
    const band = usable();
    const vw = window.innerWidth; const vh = band.bottom - band.top;
    const tall = r.height > vh * 0.6;
    if (r.left < 0 || r.right > vw) { safe(() => el.scrollIntoView({ block: 'nearest', inline: 'nearest' })); r = el.getBoundingClientRect(); }
    // スマートフォン：指す所を、吹き出しに隠れない所へ（ふつうは吹き出しを下の端に置くので、その上へ）
    if (vw < 640 && !tall && !el.closest('#sidebar')) {
      const z = freeZones(band, c.pop.offsetHeight);
      if ([z.above, z.below].some((q2) => (r.top >= q2.top && r.bottom <= q2.bottom) || scrollInto(el, r, q2))) return;
    }
    if (r.bottom < band.top + 56 || r.top > band.bottom - 60 || (!tall && (r.top < band.top + 48 || r.bottom > band.bottom - 8))) {
      safe(() => el.scrollIntoView({ block: tall ? 'start' : 'center', inline: 'nearest' }));
    }
  }
  /**
   * 吹き出しは、指し示す所のすぐ隣に置き、矢印でその所を指す（Apple HIG「説明は、それが指す所の近くに」）。
   * スマートフォンでは画面の上か下の端に寄せ、指し示す所を隠さない方に置く。
   * ダイアログなどで指し示す所が隠れているとき・文字を打っている間は、吹き出しを小さくたたむ（押すと開く）
   */
  function placeSample(c) {
    const { pop, ring, arrow } = c;
    const vw = window.innerWidth;
    const band = usable();
    const narrow = vw < 640;
    const el = c.el && vis(c.el) ? c.el : null;
    const hidden = !!el && covered(el);
    const overlay = document.querySelector(OVERLAYS);
    const typing = touch() && kbdOpen();
    const showRing = !!el && !hidden && c.state !== 'end';
    ring.hidden = !showRing;
    const r = el && !hidden ? el.getBoundingClientRect() : null;
    if (showRing) placeRing(ring, r);
    if (!overlay && !typing) c.open = false;
    const min = c.state !== 'end' && (c.min || (!c.open && (typing || (!!overlay && (hidden || !el)))));
    pop.classList.toggle('min', min);
    pop.classList.toggle('docked', narrow);
    const mb = pop.querySelector('.tour-min-btn');
    if (mb) {
      const t = min ? '広げる' : '小さくする';
      if (mb.title !== t) { mb.title = t; mb.setAttribute('aria-label', t); mb.setAttribute('aria-expanded', String(!min)); UI.clear(mb); mb.appendChild(icon(min ? 'expand' : 'minus')); }
    }
    const pw = pop.offsetWidth; const ph = pop.offsetHeight;
    const topY = band.top + EDGE; const botY = band.bottom - EDGE - ph;
    let left; let top; let side = '';
    if (c.state === 'end') {
      left = narrow ? EDGE : (vw - pw) / 2;
      top = narrow ? botY : Math.max(topY, (band.top + band.bottom - ph) / 2);
    } else if (narrow) {
      left = EDGE;
      if (!r) top = overlay || typing ? topY : botY;
      else {
        const hitTop = r.top < topY + ph + GAP && r.bottom > topY;
        const hitBot = r.bottom > botY - GAP && r.top < botY + ph;
        top = !hitBot ? botY : !hitTop ? topY : r.height > (band.bottom - band.top) * 0.5 || (r.top + r.bottom) / 2 <= (band.top + band.bottom) / 2 ? botY : topY;
        if (r.bottom <= top - 4) side = 'below'; else if (r.top >= top + ph + 4) side = 'above';
      }
    } else if (min || !r) {
      left = vw - pw - 16; top = botY - 8;
    } else {
      const H = window.innerHeight;
      const ix0 = Math.max(4, r.left - 6); const ix1 = Math.min(vw - 4, r.right + 6);
      const iy0 = Math.max(4, r.top - 6); const iy1 = Math.min(H - 4, r.bottom + 6);
      const atX = () => Math.min(Math.max(EDGE + 4, (ix0 + ix1) / 2 - pw / 2), vw - pw - EDGE - 4);
      const atY = () => Math.min(Math.max(EDGE + 4, (iy0 + iy1) / 2 - ph / 2), H - ph - EDGE - 4);
      if (H - iy1 >= ph + GAP + EDGE) { side = 'below'; top = iy1 + GAP; left = atX(); } else if (iy0 >= ph + GAP + EDGE) { side = 'above'; top = iy0 - GAP - ph; left = atX(); } else if (vw - ix1 >= pw + GAP + EDGE) { side = 'right'; left = ix1 + GAP; top = atY(); } else if (ix0 >= pw + GAP + EDGE) { side = 'left'; left = ix0 - GAP - pw; top = atY(); } else {
        // 大きな所（本文など）：画面の四隅のうち、その所にいちばん重ならない所に（同じなら右下）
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
    const showArrow = !!side && !!r && !min;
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

  // ───── 体験レッスン：大きな説明（page）と、小さな説明（card） ─────
  /*
   * c.view  … 'page'（大きな説明を読んでいる）／'card'（小さな説明を左の端に置いて、やってみている）
   * c.state … 'loading'（用意をしている）・'ready'（「やってみる」を待つ）・'info'（読む手順）・'doing'（操作を見ている）・
   *           'check'（腕だめし）・'demo'（お手本を見せている）・'success'（できました）・'end'（レッスンの終わり）
   * c.resume … やってみている途中で、大きな説明に戻ったとき（「続ける」で、小さな説明に戻る）
   */
  const HINT_MS = 20000; // これだけ待ってもできなければ、助言とお手本を出す
  const READ_MS = 60000; // 読む時間がかかる操作（slow）では、これだけ待つ
  const LOW_H = 330; // キーボードの上に残った高さ（px）が、これより低いときは、小さな説明を1行の帯にする
  const LOW_VH = 430; // 画面の高さ（px）が、これより低いとき（スマートフォンを横にしたとき）も、帯にする
  const DONE_MS = 1000; // 「できました！」を見せてから、大きな説明に戻るまで
  const now = () => Date.now();
  /** 打つ手を止めて、ms ミリ秒たったか */
  const quiet = (ms) => !!cur && now() - cur.lastInput > ms;
  /** その欄に入ったか。指で操作する機器では、プログラムで欄に入っただけではキーボードが出ないので、キーボードが出た・欄を押した・書き始めた、を見る */
  function entered(el) {
    const c = cur;
    const a = document.activeElement;
    if (!c || !el || !textEntry(a) || !(a === el || el.contains(a))) return false;
    if (!touch() || c.state === 'demo') return true;
    return kbdOpen() || c.lastInput >= c.opT || (c.tapAt >= c.opT && !!c.tapEl && (el === c.tapEl || el.contains(c.tapEl)));
  }

  function mountPractice(c) {
    c.badge = h('div', { class: 'tour-badge', 'aria-hidden': 'true', hidden: true });
    c.catcher = h('div', { class: 'tour-catch', hidden: true });
    c.card = h('div', { class: 'tour-card', role: 'region', 'aria-label': '練習の案内（小さな説明）', tabindex: '-1', hidden: true });
    c.page = h('div', { class: 'tour-page', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tour-title', tabindex: '-1', hidden: true });
    c.layer.append(c.ring, c.badge, c.catcher, c.card, c.page, c.live);
    // 小さな説明を押しても、書いている欄から出ない（「説明」を読んで「続ける」と、書いていた所に戻れるように。キーボードも、勝手にしまわれない）
    c.card.addEventListener('mousedown', (e) => { if (textEntry(document.activeElement)) e.preventDefault(); });
    // 小さな説明は、どこを押しても大きな説明に戻る（ボタンは、そのボタンの働きだけ）
    c.card.addEventListener('click', (e) => { if (!e.composedPath().some((n) => n.tagName === 'BUTTON')) reopen(); });
    // 大きな説明の外（パソコン）を押したら、次に押すボタンを軽くゆらして知らせる
    c.catcher.addEventListener('click', () => { if (c.view === 'page') nudgeMain(c.page); });
    c.onKey = (e) => {
      if (cur !== c || c.layer.hidden || e.isComposing || e.keyCode === 229) return;
      const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
      const a = document.activeElement;
      if (c.view === 'page') {
        // 自動で大きな説明に戻った直後は、打っていた途中の Enter・Esc で進んだり閉じたりしないように、少しの間は受けない
        const early = now() - c.pageAt < (c.autoPage ? 1500 : 200);
        if (e.key === 'Escape') { eat(); if (!early) leavePage(); } else if (e.key === 'Enter' && (!a || a === c.page || a === document.body)) {
          eat();
          const b = c.page.querySelector('.tour-main');
          if (b && !b.disabled && !early) b.click();
        }
      } else if (e.key === 'Escape' && c.card.contains(a)) {
        // 小さな説明の中にいるときだけ、Esc でやめる（アプリの Esc（ダイアログを閉じるなど）とぶつからないように）
        eat();
        if (c.state === 'demo') stopDemo(); else stop();
      }
    };
  }
  function nudgeMain(box) {
    const b = box.querySelector('.tour-main');
    if (!b) return;
    b.classList.remove('nudge'); void b.offsetWidth; b.classList.add('nudge');
  }
  /** 大きな説明を閉じる（Esc・Android の戻るボタン）：途中で開いたときは、小さな説明に戻る。そうでなければ、練習をやめる */
  function leavePage() {
    const c = cur;
    if (!c) return;
    if (c.resume) openCard(); else stop(c.state === 'end');
  }

  /** 大きな説明と小さな説明が入れ替わるとき、どこへ動いたかが分かるように、枠を縮めて（広げて）見せる */
  function fly(c, from, to, el) {
    if (calm() || !el.animate || !from || !from.width || !to.width) return;
    const g = h('div', { class: 'tour-fly', 'aria-hidden': 'true' });
    c.layer.appendChild(g);
    const box = (r, o) => ({ left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px', opacity: o });
    const a = g.animate([box(from, 1), box(to, 0.7)], { duration: 260, easing: 'cubic-bezier(.3,.7,.3,1)' });
    a.onfinish = a.oncancel = () => g.remove();
    el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: 340 });
  }

  /** 大きな説明を出す（auto：自動で戻ったとき） */
  function openPage(o) {
    const c = cur;
    if (!c) return;
    o = o || {};
    const from = c.view === 'card' && !c.card.hidden ? c.card.getBoundingClientRect() : null;
    c.view = 'page';
    c.resume = !!o.resume;
    c.card.hidden = true;
    c.ring.hidden = true;
    c.badge.hidden = true;
    c.catcher.hidden = false;
    c.catcher.className = 'tour-catch dim';
    const a = document.activeElement;
    if (a && a !== document.body && !c.layer.contains(a)) { c.wasIn = c.resume && textEntry(a) ? a : null; a.blur(); }
    c.page.hidden = false;
    hideLayer(c, c.layer.hidden);
    c.pageAt = now();
    c.autoPage = !!o.auto;
    // 自動で戻った直後の、打っていた途中の指が、下のボタンに当たらないように
    if (o.auto) { c.page.classList.add('fresh'); setTimeout(() => c.page.classList.remove('fresh'), 600); }
    safe(() => c.page.focus({ preventScroll: true }));
    if (c.unBack) c.unBack();
    c.unBack = UI.closeOnBack ? UI.closeOnBack(c.page, leavePage) : null;
    fly(c, from, c.page.getBoundingClientRect(), c.page);
  }
  /** 小さな説明を、左の端に出す（アプリを、そのまま使えるようにする） */
  function openCard() {
    const c = cur;
    if (!c) return;
    const from = c.view === 'page' && !c.page.hidden ? c.page.getBoundingClientRect() : null;
    const back = c.resume ? c.wasIn : null;
    c.view = 'card';
    c.resume = false;
    c.wasIn = null;
    if (c.unBack) { c.unBack(); c.unBack = null; }
    c.page.hidden = true;
    c.page.classList.remove('fresh');
    c.catcher.className = 'tour-catch';
    c.catcher.hidden = c.state !== 'demo'; // お手本の間は、アプリを押せないようにする（下は見える）
    setInert(c.layer, false);
    c.card.hidden = false;
    c.spot = null;
    c.opT = now();
    renderCard();
    if (back && back.isConnected) safe(() => back.focus({ preventScroll: true })); // 書いていた欄に戻る
    else if (!document.activeElement || document.activeElement === document.body) safe(() => c.card.focus({ preventScroll: true }));
    findOpTarget(c);
    placeCard();
    fly(c, from, c.card.getBoundingClientRect(), c.card);
  }
  /** やってみている途中で、大きな説明に戻る（「説明」を押したとき） */
  function reopen() {
    const c = cur;
    if (!c || c.view !== 'card' || !['doing', 'check'].includes(c.state)) return;
    renderPage({ resume: true });
    openPage({ resume: true });
    announce(plain(pick(c.step.title, c.ctx)));
  }

  /** 手順を離れるとき：メニューを閉じるなどの後片付け */
  function leaveStep(c) {
    if (c.step && c.step.leave) safe(() => c.step.leave(c.ctx));
  }

  /** i 番目の手順の、大きな説明を出す（band：前の手順ができたことの知らせ） */
  async function showStep(c, i, o) {
    leaveStep(c);
    const token = ++c.token;
    clearTimeout(c.advance);
    if (i >= c.L.steps.length) { finishLesson(o.band); return; }
    const st = c.L.steps[i];
    Object.assign(c, { i, step: st, ctx: { s: c.shared }, state: 'loading', k: 0, op: null, el: null, did: new Set(), tracks: {}, dirty: false, away: null, from: null, seen: false });
    if (safe(() => st.skipIf && st.skipIf(c.ctx))) { await showStep(c, i + 1, o); return; }
    // 説明はすぐに出し、練習の用意は、その後ろで行う（用意が済むまで、「やってみる」は押せない）
    renderPage(o);
    openPage({ auto: !!o.band });
    announce((o.band ? 'できました。' + plain(o.band.note) + ' ' : '') + `${c.L.title}、${i + 1}番目。${plain(pick(st.title, c.ctx))}`);
    await ready(c);
    if (cur !== c || token !== c.token) return;
    c.state = st.kind === 'check' || st.ops ? 'ready' : 'info';
    renderPage(o);
  }
  /** 練習の用意：練習帳を開き、この手順を行う画面にして、練習用の話などを用意する（やり直すときも、同じことを行う） */
  async function ready(c) {
    const st = c.step;
    closeOverlays();
    try {
      if (!inPractice()) await openPractice();
      const scr = pick(st.screen, c.ctx) || c.from;
      if (scr) await goTo(scr);
      c.from = A().route; // はじめの画面を決めていない手順は、始めたときの画面に戻してやり直す
      if (st.prep) await st.prep(c.ctx);
      await UI.afterPaint();
      // はじめに押す所を、見える所に出しておく（大きな説明の図にも出る）
      const op = listedOps(c)[0];
      const el = op && findTarget(op);
      if (el && c.view === 'page') { c.seenEl = null; reveal(c, el); await UI.afterPaint(); }
    } catch (e) { console.error(e); }
  }

  // ───── 大きな説明の中身 ─────
  /** 説明が画面に収まらないとき、下に続きがあると分かるようにする（下のボタンの列の上に、影を出す） */
  function moreBelow(page, body) {
    const upd = () => page.classList.toggle('more', body.scrollHeight - body.scrollTop - body.clientHeight > 12);
    body.addEventListener('scroll', upd, { passive: true });
    if (window.ResizeObserver) new ResizeObserver(upd).observe(body);
    requestAnimationFrame(upd);
  }
  /** 「やること」に並べる操作（いまは要らない操作を除く） */
  const listedOps = (c) => (c.step.ops || []).filter((op, k) => (c.did.has(k) ? true : c.state !== 'loading' && k === c.k && c.op === op ? true : k < c.k && c.op ? false : !safe(() => op.skipIf && op.skipIf(c.ctx))));
  const wordShow = (op, c) => WC.parse(pick(op.type, c.ctx)).show;
  /** 「やること」の1行（書く操作は、書く言葉を入れる） */
  function opLine(op, c) {
    const t = op.list ? pick(op.list, c.ctx) : op.type && !op.say ? `[[${wordShow(op, c)}]] と書きます。` : pick(op.say, c.ctx);
    return String(t || '');
  }
  const canDemo = (c) => !!(c.step.ops && c.step.ops.every((op) => op.demo || op.type || op.look));

  function bandBox(b) {
    if (b.kind === 'demo') return h('div', { class: 'tour-band demo' }, h('p', { class: 'tour-band-t' }, icon('play', 18), h('span', null, b.note)));
    return h('div', { class: 'tour-band' },
      h('p', { class: 'tour-band-t' }, icon('check', 20), h('span', null, 'できました！')),
      b.note ? h('div', { class: 'tour-band-note' }, rich(b.note)) : null);
  }
  function pageHead(c, opts) {
    const n = c.L.steps.length;
    return h('div', { class: 'tour-page-head' },
      h('span', { class: 'tour-count' }, h('span', { class: 'tour-name' }, c.L.title), c.state === 'end' || n < 2 ? null : h('span', { class: 'tour-num' }, `${c.i + 1} / ${n}`)),
      opts && opts.noDots ? null : dots(c),
      btn('', { icon: 'x', ghost: true, class: 'tour-close', title: c.state === 'end' ? '閉じる' : '練習をやめる', onClick: () => stop() }));
  }

  function renderPage(o) {
    const c = cur;
    if (!c) return;
    o = o || {};
    const st = c.step;
    const check = st.kind === 'check';
    const loading = c.state === 'loading';
    const last = c.i >= c.L.steps.length - 1;
    const keep = c.page.querySelector('.tour-page-body');
    const at = keep ? keep.scrollTop : 0;
    const same = c.pageKey === c.token;
    c.pageKey = c.token;
    UI.clear(c.page);
    c.page.className = 'tour-page' + (c.page.classList.contains('fresh') ? ' fresh' : '');

    let todo = null;
    if (check) todo = h('ul', { class: 'tour-checks' }, checkItems(c));
    else if (st.ops) {
      todo = h('ol', { class: 'tour-steps tour-ops' }, listedOps(c).map((op) => {
        const k = st.ops.indexOf(op);
        const did = o.resume && c.did.has(k);
        return h('li', { class: did ? 'did' : o.resume && k === c.k ? 'now' : '' },
          h('span', { class: 'tour-step-body' }, inline(opLine(op, c)), did ? h('span', { class: 'visually-hidden' }, '（できました）') : null));
      }));
    }
    const pic = loading || o.resume ? null : safe(() => picture(c));
    const body = h('div', { class: 'tour-page-body' });
    UI.append(body, [
      o.band ? bandBox(o.band) : null,
      h('h3', { class: 'tour-title', id: 'tour-title' }, h('span', { class: 'tour-title-text' }, pick(st.title, c.ctx))),
      h('div', { class: 'tour-text' }, rich(pick(st.text, c.ctx))),
      todo || pic ? h('div', { class: 'tour-do' + (pic ? ' has-pic' : '') },
        pic, todo ? h('div', { class: 'tour-todo' }, h('p', { class: 'tour-h' }, 'やること'), todo) : null) : null,
      wordsBox(st, c),
    ]);

    const back = prevIndex();
    const sub = [];
    if (back >= 0) sub.push(btn('戻る', { ghost: true, icon: 'left', class: 'tour-back', title: '1つ前の手順に戻ります', disabled: loading, onClick: () => show(back) }));
    if (st.ops && canDemo(c)) sub.push(btn('お手本を見る', { icon: 'play', class: 'tour-demo', title: 'この手順を、代わりにやって見せます', disabled: loading, onClick: () => playDemo() }));
    if (check) sub.push(btn('ヒント', { icon: 'bulb', class: 'tour-hint-btn', title: 'それぞれのやり方を出します', onClick: () => c.page.classList.toggle('show-hints') }));
    if (st.ops || check) sub.push(btn(check ? '終える' : c.seen ? '次へ' : 'とばす', { ghost: true, class: 'tour-skip', title: check ? '腕だめしを終えます' : 'この手順をとばして、次へ進みます', disabled: loading, onClick: () => show(c.i + 1) }));
    const main = st.ops || check
      ? btn(o.resume ? '続ける' : 'やってみる', { primary: true, icon: 'hand', class: 'tour-main tour-try', disabled: loading, onClick: () => (o.resume ? openCard() : tryIt()) })
      : btn(last ? 'おわる' : '次へ', { primary: true, icon: last ? 'check' : 'right', class: 'tour-main tour-next', disabled: loading, onClick: () => show(c.i + 1) });
    UI.append(c.page, [pageHead(c), body, h('div', { class: 'tour-page-foot' }, h('div', { class: 'tour-sub' }, sub), main)]);
    body.scrollTop = same ? at : 0;
    moreBelow(c.page, body);
    if (c.view === 'page' && !c.page.hidden && !c.page.contains(document.activeElement)) safe(() => c.page.focus({ preventScroll: true }));
  }

  // ───── やってみる ─────
  /** 「やってみる」：説明を小さくたたみ、1つ目の操作から案内する */
  async function tryIt() {
    const c = cur;
    if (!c || c.state !== 'ready') return;
    if (!(await begin(c))) return;
    if (c.step.kind === 'check') { c.state = 'check'; c.res = null; readChecks(c); openCard(); announce('腕だめし。' + c.step.items.map((it) => it.label).join('。')); return; }
    c.state = 'doing';
    if (!beginOp(0)) return;
    openCard();
  }
  /** 始める前の用意（お手本のあと・やり直しのときは、練習の用意からやり直す）。始める前の様子を控える */
  async function begin(c) {
    const token = c.token;
    if (c.dirty) {
      c.state = 'loading';
      const b = c.page.querySelector('.tour-main');
      if (b) b.disabled = true;
      await ready(c);
      if (cur !== c || token !== c.token) return false;
    }
    c.dirty = true;
    c.ctx = { s: c.shared };
    c.did = new Set();
    c.tracks = {};
    c.op = null;
    c.k = 0;
    try { if (c.step.begin) c.step.begin(c.ctx); } catch (e) { console.error(e); }
    trackNow(c);
    return true;
  }
  /** 本文に書いた字を、書き始めの文と比べて取り出す（話ごとに覚える） */
  function trackNow(c) {
    const ch = curChapter();
    if (!ch) return null;
    if (!c.tracks[ch.id]) c.tracks[ch.id] = WC.tracker(text());
    return c.tracks[ch.id];
  }
  /** 決めた言葉が、どこまで書けたか（js/wordcheck.js） */
  function readWord(c) {
    const op = c.op;
    if (op.value) return WC.check(c.target, String(safe(() => op.value(c.ctx)) || ''), { whole: !op.part });
    const t = trackNow(c);
    if (!t) return null;
    return WC.check(c.target, t.update(text()), { text: text(), base: t.base() });
  }
  const stepGoal = (c) => !!(c.step.goal && safe(() => c.step.goal(c.ctx)));
  /** いまの操作ができたか（rest：字を書く操作で、打つ手を止めるのを待つか） */
  function opOk(c, rest) {
    const op = c.op;
    if (!op.type) return !!(op.goal && safe(() => op.goal(c.ctx)));
    const r = c.r = readWord(c);
    const ok = op.goal ? !!safe(() => op.goal(c.ctx, r)) : !!(r && r.done);
    if (!ok || !rest) return ok;
    return quiet(op.settle || (r ? WC.restMs(r, c.composing) : 1500));
  }

  /** k 番目の操作から始める（要らない操作・もうできている操作は、とばす）。ぜんぶ済んでいたら「できました」にして false */
  function beginOp(k) {
    const c = cur;
    const ops = c.step.ops;
    for (; k < ops.length; k++) {
      const op = ops[k];
      if (safe(() => op.skipIf && op.skipIf(c.ctx))) continue;
      setOp(c, k);
      if (!op.look && opOk(c)) { opDone(c); continue; }
      if (c.view === 'card') { renderCard(); placeCard(); }
      announce(opSay(c));
      return true;
    }
    if (!c.step.goal || stepGoal(c)) { succeed(); return false; }
    return true; // 手順の全体は、まだできていない（最後の操作の案内を続ける）
  }
  function setOp(c, k) {
    const op = c.step.ops[k];
    Object.assign(c, { k, op, opT: now(), missT: 0, hinted: false, nudged: null, away: null, r: null, target: null, el: null, seenEl: null });
    try { if (op.begin) op.begin(c.ctx); } catch (e) { console.error(e); }
    if (op.type) c.target = WC.parse(pick(op.type, c.ctx));
    c.el = findTarget(op);
    if (c.el) reveal(c, c.el);
  }
  function opDone(c) {
    c.did.add(c.k);
    try { if (c.op.after) c.op.after(c.ctx); } catch (e) { console.error(e); }
  }
  const opSay = (c) => {
    const op = c.op;
    return plain(op.type && !op.list ? `[[${c.target.show}]] と書きます。` : op.type ? pick(op.list, c.ctx) : pick(op.say, c.ctx));
  };

  /** 練習帳でない作品・ちがう画面にいるときなどの案内 */
  function awayOf(c) {
    if (!inPractice()) return { key: 'practice', msg: '練習は「練習帳」で行います。あなたの作品は変わりません。', label: '練習帳に戻る', go: async () => { c.state = 'ready'; c.dirty = true; await tryIt(); } };
    const op = c.op;
    const scr = pick(op && op.screen !== undefined ? op.screen : c.step.screen, c.ctx);
    if (scr && A().route !== scr) return { key: 'screen:' + scr, msg: `続きは「${ROUTE_LABEL[scr]}」の画面で行います。`, label: `「${ROUTE_LABEL[scr]}」に戻る`, go: () => goTo(scr) };
    const lost = op && op.lost ? safe(() => op.lost(c.ctx)) : null;
    if (lost) return lost;
    // スマートフォンでキーボードが出ている間は、下の列（と、書く画面以外では上の帯）をしまっている（js/keyboard.js・css の kbd-up）。
    // 押す所がそこにあって見えないときは、キーボードをしまうように知らせる（しまえば、しまった物はすぐに戻る）
    if (op && op.at && navBottom() && NS.Keyboard && NS.Keyboard.isUp() && !c.el) {
      return { key: 'kbd', msg: '押す所はキーボードをしまうと出ます。', label: 'キーボードをしまう', go: () => { const a = document.activeElement; if (a && a !== document.body && a.blur) a.blur(); } };
    }
    return null;
  }
  /** ちがう字を書いたまま止まっているときの、その場の助言（どこまで書けたか・次の字） */
  function typeNudge(c) {
    const r = c.r;
    if (!r || r.done || !r.wrong || !quiet(2500)) return null;
    const bare = (s) => s.replace(/[「」]/g, '');
    const got = bare(c.target.cells.slice(0, r.n).join(''));
    if (got && r.next) return `「${got}」まで書けています。次の字は「${r.next}」です。`;
    return `練習では、「${bare(c.target.show)}」と書くと、次へ進みます。`;
  }

  function findOpTarget(c) {
    const el = c.op ? findTarget(c.op) : null;
    if (el !== c.el) { c.el = el; if (el) reveal(c, el); }
    return c.el;
  }
  /** やってみている間の様子を見る */
  function tickPractice(c) {
    if (c.view !== 'card') return; // 大きな説明を読んでいる間・終わりの説明では、何もしない
    if (c.state === 'check') { tickChecks(c); placeCard(); return; }
    if (c.state !== 'doing') {
      if (c.op) findOpTarget(c);
      if (c.state === 'demo' && c.op && c.op.type) { c.r = readWord(c); paintWord(c); }
      placeCard();
      return;
    }
    const op = c.op;
    findOpTarget(c);
    // 途中をとばしていても（Enter で決めた など）、手順の全体ができていれば、できた
    if (stepGoal(c)) { opDone(c); succeed(); return; }
    if (opOk(c, true)) { opDone(c); beginOp(c.k + 1); return; }
    const away = awayOf(c);
    const key = away ? away.key : '';
    let redraw = key !== (c.away ? c.away.key : '');
    c.away = away;
    if (!away) {
      // この操作に要る物（ダイアログなど）がなくなったら、それを開く操作に戻る
      if (op.needs && !safe(() => op.needs(c.ctx))) {
        if (!c.missT) c.missT = now(); else if (now() - c.missT > 500) { beginOp(op.back || 0); return; }
      } else c.missT = 0;
      let nudge = op.nudge ? safe(() => (typeof op.nudge === 'function' ? op.nudge(c.ctx, c.r) : op.nudge)) : null;
      if (!nudge && op.type) nudge = typeNudge(c);
      nudge = nudge || null;
      if (nudge !== c.nudged) { c.nudged = nudge; redraw = true; if (nudge) announce(plain(nudge)); }
      if (!c.hinted && !op.look && now() - Math.max(c.opT, c.lastInput) > (op.slow ? READ_MS : HINT_MS)) { c.hinted = true; redraw = true; announce(plain(pick(op.hint, c.ctx) || '')); }
    }
    if (redraw) renderCard(); else if (op.type) paintWord(c);
    placeCard();
  }

  /** できたとき：小さな説明に「できました！」と出し、少しして大きな説明に戻る */
  function succeed() {
    const c = cur;
    const st = c.step;
    c.state = 'success';
    c.away = null;
    const note = String(pick(st.done, c.ctx) || '');
    renderCard();
    if (!c.el && c.op) c.el = findTarget(c.op);
    c.ring.classList.add('ok');
    placeCard();
    announce('できました。');
    const token = c.token;
    clearTimeout(c.advance);
    c.advance = setTimeout(() => { if (cur === c && c.token === token && c.state === 'success') show(c.i + 1, { band: { note } }); }, st.linger || DONE_MS);
  }

  // ───── 腕だめし（案内なし） ─────
  function readChecks(c) {
    const res = c.step.items.map((it) => !!safe(() => it.test(c.ctx)));
    const before = c.res || res.map(() => false);
    c.res = res;
    return res.map((v, k) => v && !before[k]);
  }
  const checkItems = (c) => c.step.items.map((it, k) => {
    const ok = !!(c.res && c.res[k]);
    return h('li', { class: ok ? 'ok' : '' },
      h('span', { class: 'tour-check-box', 'aria-hidden': 'true' }, ok ? icon('check', 14) : null),
      h('span', null, h('span', { class: 'tour-check-label' }, it.label, h('span', { class: 'visually-hidden' }, ok ? '（できました）' : '（まだ）')),
        h('span', { class: 'tour-check-hint small muted' }, inline(it.hint))));
  });
  function tickChecks(c) {
    const away = !inPractice() ? awayOf(c) : null;
    const got = readChecks(c);
    const k = got.indexOf(true);
    const n = c.res.filter(Boolean).length;
    let redraw = (away ? away.key : '') !== (c.away ? c.away.key : '');
    c.away = away;
    if (k >= 0) { c.gotAt = now(); c.gotLabel = c.step.items[k].label; redraw = true; announce(`できました。${n} / ${c.res.length}`); }
    if (c.gotAt && now() - c.gotAt > 1800) { c.gotAt = 0; redraw = true; }
    if (n === c.res.length) { succeed(); return; }
    if (redraw) renderCard();
  }

  // ───── お手本 ─────
  /** お手本の間は、欄に入ってもキーボードを出さない（MDN「inputmode」none：No virtual keyboard.）。戻り値：元に戻す関数 */
  let muted = null; // お手本の間に、キーボードを出さないようにした欄と、もとの inputmode
  const mute = (el) => { if (muted && textEntry(el) && !muted.has(el)) { muted.set(el, el.getAttribute('inputmode')); el.setAttribute('inputmode', 'none'); } };
  const onDemoFocus = (e) => mute(e.target);
  function noKeyboard() {
    if (!touch()) return () => {};
    muted = new Map();
    document.addEventListener('focusin', onDemoFocus, true); // アプリが欄に入ったとき（ダイアログを開いたとき など）
    return () => {
      document.removeEventListener('focusin', onDemoFocus, true);
      (muted || new Map()).forEach((v, el) => {
        if (document.activeElement === el) el.blur(); // 入ったままにすると、元に戻したときにキーボードが出ることがある
        if (v == null) el.removeAttribute('inputmode'); else el.setAttribute('inputmode', v);
      });
      muted = null;
    };
  }
  /** お手本で、書く欄に入る（el：欄か、欄の入れ物） */
  function demoFocus(el) {
    const f = !el ? null : textEntry(el) ? el : el.querySelector('textarea, input');
    if (!f) return;
    mute(f);
    f.focus({ preventScroll: true });
  }
  function stopDemo() { if (cur) cur.demoStop = true; }
  /** お手本の間の待ち時間（「止める」を押したら、すぐに終わる） */
  async function pace(c, ms) {
    for (const t = now(); now() - t < ms && !c.demoStop && cur === c;) await wait(40);
  }
  /** 1字ずつ書いて見せる */
  async function demoType(c, whole) {
    const op = c.op;
    const step = calm() ? 0 : 90;
    if (op.value) {
      const el = findTarget(op);
      if (!el || !('value' in el)) return;
      let v = '';
      for (const ch of Array.from(c.target.show)) {
        if (c.demoStop || cur !== c) return;
        v += ch;
        el.value = v;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        await wait(step);
      }
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    const s = ed();
    if (!s || !s.textarea) return;
    // 途中からのお手本（whole）は、新しい行に、言葉をはじめから書く
    let pos = s.textarea.selectionStart;
    if (whole) {
      const t = text();
      if (t && !/\n$/.test(t)) W().replaceRange(t.length, t.length, '\n', { focus: false });
      pos = text().length;
    }
    for (const ch of Array.from(whole ? c.target.show : op.demoText || c.target.show)) {
      if (c.demoStop || cur !== c || !ed()) return;
      W().replaceRange(pos, pos, ch, { focus: false });
      pos += ch.length;
      await wait(step);
    }
  }
  async function demoOp(c, whole) {
    const op = c.op;
    try { if (op.demo) await op.demo(c.ctx); else if (op.type) await demoType(c, whole); } catch (e) { console.error(e); }
  }
  /** お手本：この手順のぜんぶの操作を、ゆっくり、代わりにやって見せる（練習帳の中だけ）。終わったら、大きな説明に戻る */
  async function playDemo() {
    const c = cur;
    if (!c || c.state !== 'ready') return;
    const token = c.token;
    if (!(await begin(c)) || !inPractice()) return;
    const live = () => cur === c && token === c.token && !c.demoStop;
    c.demoStop = false;
    c.unKeyboard = noKeyboard();
    c.state = 'demo';
    const ops = c.step.ops;
    c.demoOk = []; // どの操作まで、できた所を見せられたか（テスト用）
    let shown = false;
    for (let k = 0; k < ops.length && live(); k++) {
      const op = ops[k];
      if (safe(() => op.skipIf && op.skipIf(c.ctx))) continue;
      setOp(c, k);
      if (shown) renderCard(); else { openCard(); shown = true; }
      placeCard();
      announce(opSay(c));
      await pace(c, calm() ? 500 : op.demoWait || 1000);
      if (!live()) break;
      if (op.look) { await pace(c, 1600); c.demoOk.push([k, true]); continue; }
      if (!opOk(c)) await demoOp(c);
      for (const t = now(); now() - t < 2500 && live() && !stepGoal(c) && !opOk(c);) await wait(60);
      if (!live()) break;
      c.demoOk.push([k, stepGoal(c) || opOk(c)]);
      opDone(c);
      await pace(c, 500);
      if (stepGoal(c)) break;
    }
    if (cur === c && !c.demoStop) await pace(c, c.step.linger || 700);
    if (cur !== c || token !== c.token) return;
    const stopped = c.demoStop;
    leaveStep(c);
    closeOverlays();
    c.state = 'ready';
    c.op = null;
    c.k = 0;
    c.did = new Set();
    c.seen = !stopped;
    const band = { band: { kind: 'demo', note: stopped ? 'お手本を止めました。' : 'お手本を見せました。次は、自分でやってみましょう。' } };
    renderPage(band);
    openPage({ auto: true });
    if (c.unKeyboard) { c.unKeyboard(); c.unKeyboard = null; }
    announce(band.band.note);
  }
  /** いまの操作だけのお手本（しばらくできないとき、小さな説明の「お手本」を押したとき） */
  async function playOne() {
    const c = cur;
    if (!c || c.state !== 'doing' || !c.op || !inPractice()) return;
    const token = c.token;
    c.demoStop = false;
    c.unKeyboard = noKeyboard();
    c.state = 'demo';
    c.catcher.hidden = false;
    renderCard();
    placeCard();
    await pace(c, calm() ? 200 : 600);
    if (cur === c && token === c.token && !c.demoStop) await demoOp(c, true);
    if (cur !== c || token !== c.token) return;
    c.catcher.hidden = true;
    c.state = 'doing';
    c.hinted = false;
    c.opT = now();
    if (c.unKeyboard) { c.unKeyboard(); c.unKeyboard = null; }
    renderCard();
    schedule();
  }

  // ───── 小さな説明の中身 ─────
  function renderCard() {
    const c = cur;
    if (!c) return;
    const { card } = c;
    const had = card.contains(document.activeElement);
    UI.clear(card);
    c.cells = null;
    card.className = 'tour-card' + ['strip', 'wide'].filter((k) => card.classList.contains(k)).map((k) => ' ' + k).join('') + (c.state === 'success' ? ' tour-success' : c.state === 'demo' ? ' demo' : '');
    if (c.state === 'success') {
      card.append(h('p', { class: 'tour-ok' }, icon('check', 22), h('strong', null, 'できました！')));
      if (had) safe(() => card.focus({ preventScroll: true }));
      return;
    }
    const open = btn('説明', { small: true, icon: 'info', class: 'tour-open', title: '大きな説明に戻ります', onClick: () => reopen() });
    const away = c.away;
    if (c.state === 'check') {
      const n = c.res.filter(Boolean).length;
      const next = c.step.items[c.res.indexOf(false)];
      UI.append(card, [
        h('div', { class: 'tour-card-head' }, h('span', { class: 'tour-kind' }, icon('trophy', 13), '腕だめし'), h('span', { class: 'tour-check-sum' + (c.gotAt ? ' got' : '') }, `${n} / ${c.res.length}`)),
        away ? awayBox(away) : c.gotAt ? h('p', { class: 'tour-say tour-ok' }, icon('check', 18), h('span', null, c.gotLabel)) : h('p', { class: 'tour-say' }, next ? next.label : ''),
        h('div', { class: 'tour-card-foot' }, open),
      ]);
    } else {
      const op = c.op;
      const listed = listedOps(c);
      const nth = listed.indexOf(op) + 1;
      const demo = c.state === 'demo';
      const hint = demo || away ? null : c.nudged || (c.hinted ? pick(op.hint, c.ctx) : null);
      const word = op.type && !away ? wordBox(c) : null;
      card.classList.toggle('has-word', !!word);
      card.classList.toggle('has-hint', !!hint);
      UI.append(card, [
        h('div', { class: 'tour-card-head' },
          h('span', { class: 'tour-kind' + (demo ? ' demo' : '') }, icon(demo ? 'play' : 'hand', 13), h('span', null, demo ? 'お手本' : 'やってみよう')),
          listed.length > 1 && nth ? h('span', { class: 'tour-num' }, `${nth} / ${listed.length}`) : null),
        away ? awayBox(away) : [
          h('p', { class: 'tour-say' }, inline(op.type && !op.say ? '次の言葉を書きます。' : pick(op.say, c.ctx))),
          word,
          hint ? h('p', { class: 'tour-hint' }, icon('bulb', 15), h('span', null, inline(hint))) : null],
        h('div', { class: 'tour-card-foot' },
          demo ? btn('止める', { small: true, icon: 'stop', class: 'tour-demo-stop', onClick: () => stopDemo() }) : open,
          !demo && !away && c.hinted && (op.demo || op.type) ? btn('お手本', { small: true, icon: 'play', class: 'tour-demo suggest', title: 'この操作を、代わりにやって見せます', onClick: () => playOne() }) : null,
          !demo && !away && op.look ? btn('見ました', { small: true, primary: true, icon: 'check', class: 'tour-look', onClick: () => { opDone(c); beginOp(c.k + 1); } }) : null),
      ]);
      if (word) paintWord(c);
    }
    if (had && !card.contains(document.activeElement)) safe(() => card.focus({ preventScroll: true }));
  }
  function awayBox(a) {
    return h('div', { class: 'tour-away' }, h('p', null, a.msg), btn(a.label, { small: true, primary: true, class: 'tour-away-btn', onClick: async () => { try { await a.go(); } catch (e) { console.error(e); } schedule(); } }));
  }
  /** 書く言葉：1字ずつ並べ、書けた字に色を付ける。次に書く字には下線 */
  function wordBox(c) {
    c.cells = c.target.cells.map((ch) => h('span', { class: 'tour-ch' + (/[\x21-\x7e]/.test(ch) ? ' half' : '') }, ch));
    c.wordSaid = h('span', { class: 'visually-hidden' }, `書く言葉：${c.target.show}`);
    return h('p', { class: 'tour-write' }, c.wordSaid, h('span', { class: 'tour-cells', 'aria-hidden': 'true' }, c.cells));
  }
  function paintWord(c) {
    if (!c.cells) return;
    const r = c.r || (c.r = readWord(c));
    const n = r ? r.n : 0;
    if (c.painted === n && c.cells[0] && c.cells[0].dataset.n === String(n)) return;
    c.painted = n;
    c.cells.forEach((el, k) => {
      el.dataset.n = String(n);
      el.classList.toggle('on', k < n);
      el.classList.toggle('next', k === n);
    });
  }

  // ───── 小さな説明・輪の位置 ─────
  /** 小さな説明を置く、左の端（画面を切り替える列や、地図の道具の列が左にあるときは、その右） */
  function leftEdge() {
    let x = EDGE;
    [document.getElementById('sidebar'), document.querySelector(OVERLAYS) ? null : q('.map-tools')].forEach((el) => {
      const r = vis(el) && el.getBoundingClientRect();
      if (r && r.height > window.innerHeight * 0.6 && r.width < window.innerWidth * 0.4 && r.left < x + 20) x = Math.round(r.right) + EDGE;
    });
    return x;
  }
  /** el の、いま見えている範囲（送って読む入れ物の外に出ている分を除く）。送られて、まったく見えていなければ null */
  function seenRect(el) {
    let { left, top, right, bottom } = el.getBoundingClientRect();
    for (let n = el; n.parentElement && n.parentElement !== document.body; n = n.parentElement) {
      if (getComputedStyle(n).position === 'fixed') break; // 画面に留めた物は、外の入れ物には切られない
      const cs = getComputedStyle(n.parentElement);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const r = n.parentElement.getBoundingClientRect();
      left = Math.max(left, r.left); top = Math.max(top, r.top); right = Math.min(right, r.right); bottom = Math.min(bottom, r.bottom);
    }
    return right - left > 2 && bottom - top > 2 ? { left, top, right, bottom, width: right - left, height: bottom - top } : null;
  }
  const opRect = (op, el, c) => safe(() => op && op.rect && op.rect(el, c.ctx)) || seenRect(el);
  const boxOf = (x) => (x && x.getBoundingClientRect ? (vis(x) ? x.getBoundingClientRect() : null) : x || null);
  /** 書く欄の名前（「年齢」など）の場所。何を書く欄かが読めるように、小さな説明で隠さない */
  const nameBox = (f) => { const l = textEntry(f) ? f.closest('.field') : null; const t = l && l.querySelector('.field-label'); return t ? boxOf(t) : null; };
  /** 四角 b のうち、四角 a に隠れる割合（0〜1） */
  function hides(a, b) {
    if (!b) return 0;
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left); const hh = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (w <= 0 || hh <= 0) return 0;
    return Math.min(1, (w * hh) / Math.max(1, (b.right - b.left) * (b.bottom - b.top)));
  }
  /** その四角の中に、字やボタンがどれだけあるか（札で隠さないように） */
  function busy(c, r) {
    let n = 0;
    const y = (r.top + r.bottom) / 2;
    for (let k = 0; k < 5; k++) {
      const el = document.elementsFromPoint(r.left + (r.right - r.left) * (k + 0.5) / 5, y).find((x) => !c.layer.contains(x));
      if (el && (el.closest('button, input, select, a, label') || Array.from(el.childNodes).some((t) => t.nodeType === 3 && t.nodeValue.trim()))) n++;
    }
    return n;
  }
  /** 指し示す所が画面の外なら、見える所まで動かす（同じ所は一度だけ。そこで文字を打っている間は動かさない） */
  function reveal(c, el) {
    if (c.seenEl === el) return;
    c.seenEl = el;
    const a = document.activeElement;
    if (textEntry(a) && (a === el || el.contains(a))) return;
    const band = usable();
    const r = el.getBoundingClientRect();
    if (el.closest('#sidebar')) { // 画面を切り替える列は、横にだけ送る
      if (r.left < 4 || r.right > window.innerWidth - 4) safe(() => el.scrollIntoView({ block: 'nearest', inline: 'center' }));
      return;
    }
    if (r.height > (band.bottom - band.top) * 0.6 || el.closest('.map-stage')) return;
    const s = seenRect(el);
    const cut = !s || s.width < r.width - 4 || s.height < r.height - 4; // 入れ物の外に出ていて、一部しか見えない
    if (cut || r.left < 0 || r.right > window.innerWidth || r.top < band.top + 8 || r.bottom > band.bottom - 8) safe(() => el.scrollIntoView({ block: 'center', inline: 'nearest' }));
  }

  /**
   * 小さな説明を、左の端の、じゃまにならない所に置く（Microsoft「Instructional UI should never get in the way of other features of your app」）。
   *  - 押す所・書いている行（とその前の行）・このあと押す物に重ならない所を選ぶ。ふだんは左の下
   *  - スマートフォンでキーボードが出ている間は、キーボードのすぐ上の、1行の帯にする（横にしたときも）
   *  - 一度置いた所は、何かに重なるまで動かさない（1字打つたびに、上へ下へと動かないように）
   */
  function placeCard() {
    const c = cur;
    if (!c || c.view !== 'card' || c.card.hidden) return;
    const { card, ring, badge } = c;
    const vw = window.innerWidth;
    const band = usable();
    const op = c.op;
    const el = c.el && vis(c.el) ? c.el : null;
    const r = el ? opRect(op, el, c) : null;
    const hidden = !!el && covered(el, op && op.host ? safe(() => op.host(c.ctx)) : null, op && op.rect ? r : null);
    // 送って見えなくなったとき（道具の列を横に送った など）は、送る手が止まってから、見える所に戻す
    if (el && !r) { if (!c.outT) c.outT = now(); else if (now() - Math.max(c.outT, c.movedAt || 0) > 1200) { c.outT = 0; c.seenEl = null; reveal(c, el); } } else c.outT = 0;
    // 書いている所（指で操作する機器では、キーボードが出ているとき。パソコンでは、欄に入っているとき）
    const fe = textEntry(document.activeElement) && !c.layer.contains(document.activeElement) ? document.activeElement : null;
    const kb = touch() && kbdOpen();
    const zone = fe && (kb || !touch()) ? writingZone(fe, band) : null;
    const here = !!fe && !!el && (el === fe || el.contains(fe)) && (kb || !touch());
    const typing = here && !!(op && op.type);

    // 輪：指し示す所が見えているときだけ（そこで書いている間は出さない）
    const showRing = !!r && !hidden && !typing && !c.away && c.state !== 'check';
    ring.hidden = !showRing;
    if (!showRing || c.state !== 'success') ring.classList.remove('ok');
    if (showRing) placeRing(ring, r);

    // 高さがとても少ないとき（横にしたスマートフォン）は、キーボードがなくても、低い帯にする（幅はあるので、することの文も出す：wide）
    const flat = !kb && touch() && window.innerHeight < LOW_VH;
    const strip = flat || (kb && (vw < 640 || band.bottom - band.top < LOW_H));
    if (card.classList.contains('strip') !== strip || card.classList.contains('wide') !== flat) { card.classList.toggle('strip', strip); card.classList.toggle('wide', flat); c.spot = null; }
    const w = card.offsetWidth; const hh = card.offsetHeight;
    const big = !!r && (r.right - r.left) * (r.bottom - r.top) > (band.bottom - band.top) * vw * 0.2;

    // 小さな説明を置ける所のうち、いちばんじゃまにならない所。ふだんは左の下
    const keep = (op && op.keep ? safe(() => op.keep(c.ctx)) || [] : []).map(boxOf).filter(Boolean);
    const soft = [q('.map-tools'), q('.issue-bar'), q('.modal-header')].concat(qa('.modal-footer .btn')).map(boxOf).filter(Boolean);
    const target = r && !hidden && !big && !typing ? r : null; // 書いている間は、欄のぜんぶではなく、書いている行（zone）を隠さない
    const name = !hidden ? nameBox(here ? fe : el) : null;
    const x0 = strip && vw < 640 ? EDGE : leftEdge(); const x1 = Math.max(x0, vw - w - EDGE);
    const y0 = band.top + EDGE; const y1 = Math.max(y0, band.bottom - hh - (strip ? 4 : EDGE));
    const choose = (tag) => {
      const ys = [['bottom', y1], ['top', y0]];
      [target, zone, tag, name].concat(keep, soft).filter(Boolean).forEach((b, n) => { ys.push(['over' + n, b.top - GAP - hh], ['under' + n, b.bottom + GAP]); });
      let best = null;
      [['left', x0], ['right', x1]].forEach(([kx, x], sx) => ys.forEach(([ky, y]) => {
        if (y < y0 - 1 || y > y1 + 1) return;
        const box = { left: x, right: x + w, top: y, bottom: y + hh };
        const hit = (b, cost, pad) => { const f = b ? hides(pad ? { left: box.left - pad, right: box.right + pad, top: box.top - pad, bottom: box.bottom + pad } : box, b) : 0; return f ? cost * (0.4 + 0.6 * f) : 0; };
        let cost = hit(target, 200, 6) + hit(zone, 160, 2) + hit(tag, 60, 2) + hit(name, 60, 1) + (sx ? 14 : 0) + 8 * (y1 - y) / Math.max(1, y1 - y0);
        keep.forEach((b) => { cost += hit(b, 90, 4); });
        soft.forEach((b) => { cost += hit(b, 24); });
        if (c.spot === kx + ky) cost -= 4; // いまの所に、できるだけ置いたままにする
        if (!best || cost < best.cost) best = { key: kx + ky, box, cost };
      }));
      return best || { key: 'leftbottom', box: { left: x0, right: x0 + w, top: y1, bottom: y1 + hh } };
    };
    let best = choose(null);
    // 横にしたスマートフォンでは、キーボードの上がとても狭く、行の上にも下にも入らないことがある。そのときは、欄を送って空きを作る（1つの欄で一度だけ）
    if (kb && here && zone && hides(best.box, zone) && NS.Keyboard) {
      const key = [hh, Math.round(band.bottom - band.top)].join();
      if (c.roomFor !== fe || c.roomKey !== key) { c.roomFor = fe; c.roomKey = key; if (NS.Keyboard.makeRoom(hh + GAP + 6)) { c.spot = null; best = null; } }
      if (!best) { requestAnimationFrame(() => { if (cur === c) placeCard(); }); return; }
    }

    // 「ここを押す」「ここに書く」の札：輪のすぐ上か下の、字やボタンを隠さない方。大きな所では、上のふちの内側
    const label = showRing && (c.state === 'doing' || c.state === 'demo') ? pick(op.badge, c.ctx) || (op.look ? 'ここを見る' : op.type ? 'ここに書く' : 'ここを押す') : '';
    badge.hidden = !label;
    if (label) {
      if (badge.textContent !== label) badge.textContent = label;
      const bw = badge.offsetWidth; const bh = badge.offsetHeight;
      const x = Math.min(Math.max(EDGE, (r.left + r.right) / 2 - bw / 2), vw - bw - EDGE);
      const at = (y) => ({ left: x, right: x + bw, top: y, bottom: y + bh });
      const up = at(r.top - bh - 10); const down = at(r.bottom + 10);
      const key = [label, Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom), Math.round(band.bottom)].join();
      if (c.tagKey !== key) {
        const score = (t) => (t.top < band.top + 2 || t.bottom > band.bottom - 2 ? 99 : busy(c, t));
        c.tagKey = key;
        c.tagCost = [score(up), score(down)];
      }
      const cost = (t, n) => c.tagCost[n] + (hides(best.box, t) ? 20 : 0);
      const tag = big ? at(Math.max(r.top, band.top) + 8) : cost(up, 0) <= cost(down, 1) ? up : down;
      if (hides(best.box, tag)) best = choose(tag);
      badge.style.left = Math.round(tag.left) + 'px';
      badge.style.top = Math.round(tag.top) + 'px';
    }
    c.spot = best.key;
    card.style.left = Math.round(best.box.left) + 'px';
    card.style.top = Math.round(best.box.top) + 'px';
  }

  // ───── 大きな説明に添える、いまの画面のかんたんな図 ─────
  // W3C「Provide Instructions」：available with examples or illustrations。はじめに押す所が、画面のどのあたりかを、輪で見せる。
  // 図は、後ろに開いているアプリの画面の、部品の置き場所から組む（画面の幅や機器に合った図になる）
  const PIC_BOX = [['#topbar', 'bar'], ['#sidebar', 'bar'], ['.editor-toolbar', 'bar'], ['.chapter-pane, .chapters', 'pane'], ['.editor-sheet', 'paper'], ['.side-panel', 'pane'], ['.issue-bar', 'pane'],
    ['.lore-tabs', 'bar'], ['.lore-list-pane', 'pane'], ['.lore-detail', 'paper'], ['.quick-add', 'paper'], ['.plot-col', 'pane'], ['.map-topbar', 'bar'], ['.map-stage', 'sea'], ['.map-tools', 'bar'], ['.map-inspector', 'pane'], ['.home .card, .project-card', 'paper']];
  const PIC_BTN = '#topbar .btn, #sidebar .nav-item, .editor-toolbar .btn, .map-tools .map-tool, .map-topbar .btn, .lore-tab, .lore-list-pane .btn, .plot-add, .quick-add .btn, .home .btn, .issue-bar .btn, .map-empty .btn';
  function svgEl(tag, attrs, kids) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach((k) => el.setAttribute(k, attrs[k]));
    (kids || []).forEach((k) => { if (k) el.appendChild(k); });
    return el;
  }
  function picture(c) {
    const vw = window.innerWidth; const vh = window.innerHeight;
    const st = c.step;
    if (st.kind === 'check' || !vw || !vh || document.querySelector(OVERLAYS)) return null;
    // 印を付ける所：はじめの操作の所（読む手順では、見る所）
    let mark = null;
    if (st.ops) {
      for (const op of listedOps(c)) { const el = findTarget(op); if (el) { mark = opRect(op, el, c); break; } }
    } else if (st.look) { const el = safe(() => vis(st.look())); mark = el ? seenRect(el) : null; }
    if (!mark || mark.bottom < 4 || mark.top > vh - 4 || mark.right < 4 || mark.left > vw - 4) return null;
    const px = vw < 640 ? vw / 96 : vw / 250; // 図の1ピクセルが、画面の何ピクセルにあたるか
    const rect = (r, cls, rx) => svgEl('rect', { class: cls, x: r.left, y: r.top, width: Math.max(0, r.right - r.left), height: Math.max(0, r.bottom - r.top), rx: rx == null ? 2 * px : rx });
    const inView = (r) => r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh;
    const g = [];
    PIC_BOX.forEach(([sel, cls]) => qa(sel).slice(0, 8).forEach((el) => { const r = el.getBoundingClientRect(); if (inView(r)) g.push(rect(r, 'tp-' + cls)); }));
    qa(PIC_BTN).slice(0, 60).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!inView(r)) return;
      const cx = (r.left + r.right) / 2; const cy = (r.top + r.bottom) / 2;
      const bw = Math.min(r.width * 0.6, Math.max(4 * px, r.height)); const bh = Math.min(r.height * 0.6, 7 * px);
      g.push(rect({ left: cx - bw / 2, right: cx + bw / 2, top: cy - bh / 2, bottom: cy + bh / 2 }, 'tp-btn', px));
    });
    // 本文の字は、行ごとの線で表す
    const sheetEl = q('.editor-sheet');
    if (sheetEl) {
      const s = ed();
      const lh = s && s.textarea ? lineH(getComputedStyle(s.textarea)) : 32;
      qa('.editor-backdrop > div', sheetEl).slice(0, 12).forEach((d) => {
        const len = (d.textContent || '').replace(/[\s​]/g, '').length;
        const r = d.getBoundingClientRect();
        if (!len || !inView(r) || r.width < 1) return;
        const per = Math.max(4, Math.floor(r.width / (lh / 1.9)));
        for (let k = 0; k * per < len && k < 8; k++) {
          const y = r.top + lh * (k + 0.5);
          const n = Math.min(per, len - k * per);
          g.push(svgEl('line', { class: 'tp-line', x1: r.left + 4, x2: r.left + 4 + (r.width - 8) * n / per, y1: y, y2: y, 'stroke-width': 1.6 * px }));
        }
      });
    }
    const p = 2.5 * px;
    const m = { left: Math.max(2 * px, mark.left - p), top: Math.max(2 * px, mark.top - p), right: Math.min(vw - 2 * px, mark.right + p), bottom: Math.min(vh - 2 * px, mark.bottom + p) };
    g.push(rect(m, 'tp-ring', 3 * px));
    const pic = svgEl('svg', { viewBox: `0 0 ${vw} ${vh}`, role: 'img', 'aria-label': 'いまの画面のかんたんな図' }, [svgEl('rect', { class: 'tp-bg', x: 0, y: 0, width: vw, height: vh })].concat(g));
    pic.style.setProperty('--tp', (2.2 * px) + 'px');
    return h('figure', { class: 'tour-pic' + (vw < vh ? ' tall' : '') }, pic, h('figcaption', null, st.ops ? 'はじめに押す所' : 'この所です'));
  }

  /** アプリの名前（ふりがな付き。ふりがなを出せない所や、字だけを写したときは「夢筆（ゆめふで）」と読める） */
  const NAME = () => h('ruby', null, '夢筆', h('rp', null, '（'), h('rt', null, 'ゆめふで'), h('rp', null, '）'));

  // ───── レッスンの終わり ─────
  /** レッスンを終えたとき：できるようになったことを並べ、次のレッスンをすすめる（band：最後の手順ができたことの知らせ） */
  function finishLesson(band) {
    const c = cur;
    if (!c) return;
    const sample = c.L.mode === 'sample';
    leaveStep(c);
    if (c.revealed) { safe(() => REVEAL[c.revealed].close()); c.revealed = null; }
    markDone(c.id);
    c.state = 'end';
    c.step = null;
    c.op = null;
    c.el = null;
    c.ring.hidden = true;
    const list = sample ? toursNow() : orderNow();
    const d = done();
    const nextId = list.slice(list.indexOf(c.id) + 1).concat(list.slice(0, list.indexOf(c.id))).find((k) => !d.includes(k)) || null;
    const allDone = !sample && c.id !== FIRST && orderNow().every((k) => d.includes(k));
    const first = c.id === FIRST;
    // 「全部を順番に見る」の途中なら、次は見学ツアーと体験レッスンを行き来しながら進む
    const runId = runOn() && runList().indexOf(c.id) >= 0 ? runNext(c.id) : null;
    const learned = c.L.learned || [];
    const back = (primary) => (c.prev ? btn(`「${c.prev.title}」に戻る`, { primary, ghost: !primary, small: sample, class: primary ? 'tour-main tour-next' : '', onClick: () => { const p = c.prev; stop(true); A().openProject(p.id); } }) : null);
    const title = first ? 'これで書き始められます' : allDone ? 'すべてのレッスンを終えました！' : sample ? '見学はおしまいです' : 'レッスン完了！';
    const body = [h('h3', { class: 'tour-title tour-ok', id: 'tour-title' }, icon('trophy', 20), h('span', null, title))];
    if (learned.length) {
      body.push(h('p', { class: 'tour-h' }, `「${c.L.title}」で、できるようになったこと`),
        h('ul', { class: 'tour-recap' }, learned.map((t) => h('li', null, icon('check', 14), h('span', null, inline(t))))));
    }
    let main; const sub = [];
    if (first) {
      // Apple HIG「Onboarding」：はじめの案内は短く。ほかのことは、使う所でそのつど（context-specific tips）
      body.push(h('p', { class: 'small' }, NS.Tips && NS.Tips.enabled()
        ? '添削・設定資料・地図などは、はじめて開いたときに、短いヒントで使い方を知らせます。くわしいレッスンは、' + whereHelp() + 'からいつでもできます。'
        : 'くわしいレッスン（添削・設定資料・地図など）は、' + whereHelp() + 'からいつでもできます。'));
      main = back(true) || btn('自分の作品を書く', { primary: true, icon: 'plus', class: 'tour-main tour-next tour-own', title: '作品の一覧へ戻って、「新しい作品」から書き始めます', onClick: () => { stop(true); A().navigate('home'); } });
      sub.push(btn('全部を順番に見る', { ghost: true, icon: 'play', class: 'tour-runall', title: '機能ごとに、動かして見せてから、練習します。どれも飛ばせます。途中でやめても、続きから見られます', onClick: () => { stop(true); runAll(); } }),
        btn('簡単に（迷ったらこちら）', { ghost: true, icon: 'check', class: 'tour-easy', title: '基本だけで始めます。ほかの使い方は、その画面をはじめて開いたときに知らせます', onClick: runEasy }),
        btn('ほかのレッスンを見る', { ghost: true, class: 'tour-more', onClick: () => { stop(true); menu(); } }),
        btn('閉じる', { ghost: true, class: 'tour-finish', onClick: () => stop(true) }));
    } else if (allDone && !runId) {
      body.push(h('p', { class: 'small' }, '練習帳は残しておいても、ごみ箱へ移してもかまいません（ごみ箱からは30日間戻せます）。使い方は、' + whereHelp() + 'からいつでも見返せます。'));
      main = back(true) || btn('作品の一覧へ', { primary: true, class: 'tour-main tour-next', onClick: () => { stop(true); A().navigate('home'); } });
      sub.push(btn('練習帳をごみ箱へ', { ghost: true, icon: 'trash', class: 'tour-trash', onClick: async () => { if (await trashPractice()) stop(true); } }),
        btn('閉じる', { ghost: true, class: 'tour-finish', onClick: () => stop(true) }));
    } else {
      const nid = runId || nextId;
      if (nid) main = btn(`次：${LESSONS[nid].title}`, { primary: true, small: sample, class: 'tour-main tour-next', onClick: () => start(nid, { prev: c.prev }) });
      if (runId) body.push(h('p', { class: 'small muted' }, `${LESSONS[runId].mode === 'sample' ? '次は動かして見せます。' : '次は自分でやってみます。'}残り ${runLeft()} 個です。「おわる」でやめても、続きから見られます。`));
      const b = back(!main);
      if (main) sub.push(b); else main = b;
      const end = btn('おわる', { ghost: !!main, primary: !main, small: sample, class: 'tour-finish' + (main ? '' : ' tour-main'), onClick: () => stop(true) });
      if (main) sub.push(end); else main = end;
    }
    if (sample) {
      UI.clear(c.pop);
      c.pop.className = 'tour-pop tour-end';
      UI.append(c.pop, [headSample(c), h('div', { class: 'tour-body' }, body), h('div', { class: 'tour-actions tour-end-actions' }, main, sub)]);
      placeSample(c);
      focusSample(c);
    } else {
      UI.clear(c.page);
      c.page.className = 'tour-page tour-end';
      const box = h('div', { class: 'tour-page-body' }, band ? bandBox(band) : null, body);
      UI.append(c.page, [pageHead(c, { noDots: true }), box, h('div', { class: 'tour-page-foot' }, h('div', { class: 'tour-sub' }, sub), main)]);
      moreBelow(c.page, box);
      openPage({ auto: !!band });
    }
    announce(`${title}。` + learned.map(plain).join('。'));
  }

  /** 練習帳をごみ箱へ（確かめてから。30日間は戻せる） */
  async function trashPractice() {
    const id = practiceId();
    if (!id) return false;
    const list = await NS.Store.listProjects();
    const meta = list.find((m) => m.id === id);
    if (!meta) { UI.lsSet(PKEY, null); return true; }
    // 終わりの説明から押したときは、確かめのダイアログに重ならないよう、すぐ隠す（やめたら、また出る：tick）
    if (cur && cur.state === 'end') hideLayer(cur, true);
    if (!(await UI.confirm(`「${meta.title}」をごみ箱に移します。${NS.Store.TRASH_DAYS || 30}日間は、作品の一覧の「ごみ箱」から元に戻せます。`, { danger: true, okLabel: 'ごみ箱へ' }))) return false;
    await A().trashProject(id);
    UI.lsSet(PKEY, null);
    return true;
  }

  // ───── はじめて開いたとき ─────
  /**
   * ようこそ（または、案内を新しくしたお知らせ）。1分の練習を始めるか、あとにするかを選んでもらう。true＝始める。
   * Apple HIG「Onboarding」：短く、楽しく、とばせるように（a flow that's fast, fun, and optional）。
   * たくさん覚えさせない（doesn't require people to memorize a lot of information）ので、レッスンの一覧は並べない
   */
  let welcoming = null; // 「ようこそ」を出している間だけ：閉じる関数
  async function welcome(renewed) {
    // 自分の作品がある端末（前の版から使っている人）にも、「新しくしました」と知らせる
    let hasWorks = false;
    try { hasWorks = (await NS.Store.listProjects()).some((m) => m.id !== practiceId() && m.title !== PTITLE && !/（サンプル）$/.test(m.title || '')); } catch (e) { hasWorks = false; }
    const again = !!renewed || hasWorks;
    return new Promise((resolve) => {
      const layer = h('div', { class: 'tour-layer tour-practice' });
      const catcher = h('div', { class: 'tour-catch dim' });
      const page = h('div', { class: 'tour-page tour-welcome-pop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tour-welcome-title', tabindex: '-1' });
      let unBack = null;
      let over = false;
      const finish = (go) => {
        if (over) return;
        over = true;
        welcoming = null;
        document.removeEventListener('keydown', onKey, true);
        if (unBack) unBack();
        setInert(layer, false);
        layer.remove();
        document.documentElement.classList.remove('touring');
        if (!go) UI.toast(`使い方の練習は、${whereHelp()}からいつでも始められます`, 'info');
        resolve(go);
      };
      const onKey = (e) => {
        if (document.querySelector('.modal-overlay') || e.isComposing) return;
        const a = document.activeElement;
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(false); } else if (e.key === 'Enter' && (!a || a === page || a === document.body)) { e.preventDefault(); e.stopPropagation(); finish(true); }
      };
      welcoming = () => finish(false);
      const goBtn = btn('1分で試す', { primary: true, icon: 'play', class: 'tour-main tour-next', onClick: () => finish(true) });
      // 名前を変えたことも、前から使っている人にはここで知らせる（js/app.js の renameNotice。帯は出さない）
      const renamed = !!(NS.App && NS.App.renameNotice);
      // W3C「Set Expectations」：何を、どれくらいの時間でするかを、はじめに見せる。案内の見方（大きな説明・小さな説明・やめ方）も先に見せる
      const sub = (t) => h('p', { class: 'tour-h' }, t);
      const list = (items, tag) => h(tag || 'ul', { class: tag === 'ol' ? 'tour-steps' : 'tour-bullets' }, items.map((t) => h('li', null, h('span', { class: 'tour-step-body' }, inline(t)))));
      UI.append(page, [
        h('div', { class: 'tour-page-body' },
          h('h3', { class: 'tour-title', id: 'tour-welcome-title' }, renamed ? '名前と使い方の案内を新しくしました' : again ? '使い方の案内を、わかりやすくしました' : ['ようこそ「', NAME(), '」へ']),
          h('div', { class: 'tour-text' },
            renamed ? h('p', { class: 'tour-renamed' }, 'アプリの名前を「', NAME(), '」に変えました（前の名前は「綴り」）。作品と設定は、そのままです。') : null,
            again ? null : h('p', null, '小説を書くためのアプリです。まず1分だけ、実際に書いてみましょう。'),
            again
              ? [sub('新しくしたところ'), list(['はじめに大きな説明を読み、やってみる間は、説明が左の端に小さく残ります', 'できたら、大きな説明に戻ります', '書く練習では書く言葉を決めました。書けた字から、色が付きます'])]
              : [sub('この1分でやること'), list(['文を1つ書く', '会話を「」で書く', '読者に見える形で読む（プレビュー）'], 'ol')],
            sub('案内の見方'), legend(),
            again ? null : h('p', null, 'ほかの機能（添削・設定資料・地図など）は、はじめて開いたときに、短いヒントを出します。'),
            h('p', { class: 'muted small' }, '練習は練習用の作品「練習帳」の中で行います。くわしいレッスンは、' + whereHelp() + 'からいつでもできます。'))),
        h('div', { class: 'tour-page-foot' }, h('div', { class: 'tour-sub' }, btn('あとで', { ghost: true, class: 'tour-later', onClick: () => finish(false) })), goBtn)]);
      layer.append(catcher, page);
      catcher.addEventListener('click', () => nudgeMain(page));
      document.body.appendChild(layer);
      moreBelow(page, page.querySelector('.tour-page-body'));
      document.documentElement.classList.add('touring');
      setInert(layer, true);
      unBack = UI.closeOnBack ? UI.closeOnBack(page, () => finish(false)) : null;
      document.addEventListener('keydown', onKey, true);
      // フォーカスは説明の入れ物に置く（ボタンに置くと、説明の頭が隠れたまま開くことがある）
      setTimeout(() => { if (!over) safe(() => page.focus({ preventScroll: true })); }, 0);
    });
  }

  // ───── 「使い方」の一覧 ─────
  // 答えは、短い文に分け、手順には番号を、並べるものには「・」を付ける（rich で組む。W3C「Separate Each Instruction」「Keep Text Succinct」）。
  // 押すボタンは、画面と同じ絵で示す（{{絵:名前}}）
  // 「よくある質問」に並べる答え（js/askdata.js の名前）。「質問する」と同じ文を使い、直す所を1つにする
  const FAQ = ['practice', 'where-saved', 'backup', 'backup-where', 'lock', 'news', 'ai-need', 'ai-who', 'tl-months', 'phone', 'ruby', 'boten', 'indent', 'score', 'score-works', 'publish', 'prize'];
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
    const nextId = !d.includes(FIRST) && !orderNow().some((k) => d.includes(k)) ? FIRST : orderNow().find((k) => !d.includes(k));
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
    const order = orderNow();
    const doneN = order.filter((k) => d.includes(k)).length;
    const practiceRow = h('div', { class: 'row wrap tour-practice-row' });
    const faq = h('div', { class: 'tour-faq' }, FAQ.map(NS.AskView.byId).filter(Boolean).map((e) => h('details', { dataset: { id: e.id } }, h('summary', null, e.q), h('div', { class: 'tour-faq-a small' }, NS.AskView.answer(e)))));
    const askBtn = (cls, label) => btn(label, { icon: 'ask', small: true, class: cls, onClick: () => { close(); NS.AskView.open(); } });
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
          UI.toast('ヒントをもう一度はじめから出します（作品や設定は変わりません）');
        } })));
    }
    // このアプリでできること（画面ごと）。画面を切り替える列と同じ絵と名前で並べる（W3C「Set Expectations」：全体の見通し）
    const screens = h('details', { class: 'tour-screens', open: !d.length },
      h('summary', null, 'このアプリでできること（画面ごと）'),
      h('dl', null, SCREENS.map(([ic, name, what]) => h('div', { class: 'tour-screen' },
        h('dt', null, h('span', { class: 'tour-chip' }, icon(ic, 14), h('span', null, name))), h('dd', null, what)))));
    // かっこ・記号と読点の使い方（js/marks.js）。書き方そのものの案内なので、ことばの説明の前に置く
    const marksBox = NS.Marks ? h('div', { class: 'tour-marks' },
      btn('かっこ・記号と読点の使い方', { icon: 'info', small: true, ghost: true, class: 'tour-marks-btn',
        onClick: () => { close(); NS.Marks.open(); } }),
      h('span', { class: 'small muted' }, '「」『』（）……――！？の使い分けと、読点（、）を打つとよい所を、例つきで見られます。')) : null;

    // ことばの説明（WCAG 3.1.3「Unusual Words」：このアプリだけの言葉・むずかしい言葉の意味を、いつでも見られるように）
    const glossary = h('details', { class: 'tour-glossary' },
      h('summary', null, 'このアプリで使う言葉の意味'),
      h('dl', { class: 'tour-words-all' }, Object.keys(WORDS).filter(wordFits).map((w) => h('div', { class: 'tour-word' }, h('dt', null, w), h('dd', null, inline(wordText(w)))))));
    close = UI.modal({
      title: '使い方',
      body: h('div', { class: 'stack' },
        h('div', { class: 'row wrap tour-ask' }, askBtn('tour-ask-top', '質問する'), h('span', { class: 'small' }, '「〇〇はできる？」「〇〇はどうやる？」を、ことばで聞けます（無料）。')),
        h('div', { class: 'tour-list tour-first' }, item(FIRST, 0, true)),
        h('div', { class: 'tour-runbox' },
          btn(runOn() && runLeft() < runList().length ? `続きから順番に見る（残り ${runLeft()} 個）` : `全部を順番に見る（${runList().length} 個）`,
            { icon: 'play', class: 'tour-run', primary: !d.length, onClick: () => { close(); runAll(); } }),
          h('span', { class: 'small muted' }, '機能ごとに、動かして見せてから、練習します。どれも飛ばせます。途中でやめても、続きから見られます')),
        screens,
        marksBox,
        tipsBox,
        h('h3', { class: 'form-section' }, 'くわしいレッスン'),
        h('p', { class: 'small muted' }, '練習用の作品「練習帳」を開いて、実際に操作しながら1つずつ案内します。やってみる間は、説明を左の端に小さくたたみます。あなたの作品は変わりません。'),
        h('details', { class: 'tour-howto', open: !d.length }, h('summary', null, '案内の見方（大きな説明・小さな説明・お手本・やめ方）'), legend()),
        h('div', { class: 'tour-progress' },
          h('span', { class: 'small' }, `体験レッスン　${doneN} / ${order.length} 終えた`),
          h('span', { class: 'meter' }, h('span', { style: { width: Math.round(doneN / order.length * 100) + '%' } }))),
        h('div', { class: 'tour-list' }, order.map((id, k) => item(id, k + 1))),
        practiceRow,
        h('h3', { class: 'form-section' }, '見学ツアー（サンプル作品で、くわしい機能を見て回る）'),
        h('div', { class: 'tour-groups' }, TOUR_GROUPS.map(([label, ids]) => {
          const use = ids.filter((id) => LESSONS[id] && fitsHere(id));
          return use.length ? h('div', { class: 'tour-group' },
            h('h4', { class: 'tour-group-h' }, label),
            h('div', { class: 'tour-list' }, use.map((id) => item(id, 0)))) : null;
        }).filter(Boolean)),
        h('h3', { class: 'form-section' }, 'ことばの説明'),
        glossary,
        h('h3', { class: 'form-section' }, 'よくある質問'),
        faq,
        h('div', { class: 'row' }, askBtn('tour-ask-more', 'ほかのことを質問する')),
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
    start, stop, menu, done, FIRST, ORDER, TOURS_ORDER, TOUR_GROUPS, LESSONS, orderNow, toursNow,
    runAll, runEasy, runOn, runNext, runLeft, RUN_ORDER, runList,
    TOURS: LESSONS,
    isActive: () => !!cur,
    /**
     * テスト用：いまの手順（レッスン・番号・様子）。
     * mode … 'page'（大きな説明）・'card'（小さな説明）・'pop'（見学ツアーの吹き出し）。op・ops … いまの操作の番号と数
     */
    state: () => (cur ? {
      id: cur.id, i: cur.i, n: cur.L.steps.length, kind: cur.state, mode: cur.view, resume: !!cur.resume,
      el: !!cur.el, // 指し示す所が見つかったか（テスト用）
      title: cur.step ? plain(pick(cur.step.title, cur.ctx)) : null,
      op: cur.op ? cur.k : -1, ops: cur.step && cur.step.ops ? cur.step.ops.length : 0,
      say: cur.op && cur.view === 'card' ? opSay(cur) : '', word: cur.op && cur.op.type && cur.target ? cur.target.show : '', demo: cur.demoOk || null,
    } : null),
    practiceId, isPractice, openPractice,
    /** 説明の文：{{絵:名前}} をボタンの形に（js/tips.js でも使う）・印のない文・ことばの説明 */
    inline, plain, rich, WORDS, SCREENS,
    /** 画面を切り替える列と「使い方」の、ある所の言い方（js/views/ask.js） */
    where: () => ({ nav: navWhere(), help: whereHelp() }),
  };
})(window.Tsuzuri = window.Tsuzuri || {});
