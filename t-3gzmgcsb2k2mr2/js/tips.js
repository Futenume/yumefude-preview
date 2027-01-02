if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — その場のヒント
 * 画面をはじめて開いたときに、その画面の大事な所のそばに、1〜2文の短いヒントを1つだけ出す。
 * 「わかった」で閉じ、「ヒントを出さない」で全部を止められる。その所を押した（使った）ら、もう出さない。
 * 使い方の一覧（js/tour.js の menu）と、設定の「表示・入力」で、出す・出さない／もう一度はじめから を選べる。
 * 覚えておくのは、この端末のブラウザの中の4つの記録（tsuzuri.tips…）だけ。作品や設定には触れない。
 *
 * 参考にしたもの（実際に読んだ文）
 *  - Apple Human Interface Guidelines「Onboarding」
 *    "Consider providing a collection of context-specific tips instead of a single onboarding flow."
 *    "When you have instructional content that refers to a specific area of the interface, display these instructions near that area."
 *  - Apple Human Interface Guidelines「Offering help」（Creating tips・Best practices）
 *    "Keep your tips to one or two sentences …"
 *    "Use tips for simple features. … If a feature requires more than three actions, it's probably too complicated for a tip."
 *    "people who've already used a feature won't appreciate viewing a tip that describes it. Use parameter-based or event-based
 *     eligibility rules to control when a tip appears, and only display a tip if someone might benefit from its use."
 *    "When your app has more than one tip, set the display frequency so tips display at a reasonable cadence"
 *    "Display a popover tip when you want to preserve the content flow …"
 *    "make it easy for people to dismiss or avoid the help if they don't need it"
 *  → スマートフォン（幅の狭い画面）では、吹き出しを指す所のそばに置くと、すぐ下のボタンや書く所に重なって押せなくなる。
 *    そこで、下の端（下の列のすぐ上）に置き、指す所は輪で囲む（レッスンの案内と同じ置き方）。
 *    吹き出しの外を押したら、そのまま閉じる（押した所はふつうに使える）。
 */
(function (NS) {
  'use strict';
  /**
   * 数や名前が入る言葉を、画面の言葉に直す。
   * util.js を読み込まない所（単体テストなど）でも動くように、無いときは {n} を中身に置きかえるだけにする。
   */
  const tf = (s, v) => (NS.UI && NS.UI.tf ? NS.UI.tf(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && k in v ? String(v[k]) : m)));
  const UI = NS.UI;
  const { h, btn, icon } = UI;
  const A = () => NS.App;

  const SEEN = 'tsuzuri.tipsSeen'; // 閉じた・その所をもう使ったヒント
  const OFF = 'tsuzuri.tipsOff'; // ヒントを出さない
  const SHOWN = 'tsuzuri.tipsShown'; // ヒントごとの、出した回数（閉じずに画面を移ったとき。MAX_SHOWS 回で出さなくなる）
  const LAST = 'tsuzuri.tipsLast'; // 最後にヒントを出した時刻
  /** ヒントとヒントの間（HIG：a reasonable cadence）。はじめての日に画面を見て回っても、次々には出さない */
  const CADENCE = 3 * 60 * 1000;
  /** 画面を開いてから出すまで（まず画面そのものを見てもらう） */
  const DELAY = 1500;
  const MAX_SHOWS = 3;
  /** 文字を打っている間は出さない（打ち終えて、これだけ手を止めてから出す。出ている間に打ち始めたら閉じる） */
  const TYPE_PAUSE = 4000;
  /** ヒントの上に重なっているとき・案内の最中は出さない物 */
  const BUSY = '.modal-overlay, .pv-overlay, .popmenu, .popover, .tour-layer, .lock-screen, .lock-cover, .mt-screen, #boot';

  const mq = (s) => typeof window.matchMedia === 'function' && window.matchMedia(s).matches;
  const touch = () => mq('(pointer: coarse)');
  const drawers = () => NS.Shape.drawers();
  const vis = (el) => (el && el.isConnected && el.getClientRects().length ? el : null);
  const q = (sel, root) => vis((root || document).querySelector(sel));
  const qa = (sel, root) => Array.from((root || document).querySelectorAll(sel)).filter((el) => vis(el));
  const byText = (sel, t, root) => qa(sel, root).find((el) => el.textContent.trim() === t || el.textContent.includes(t)) || null;
  const byTitle = (t) => qa(`[title^="${t}"]`)[0] || null;
  const P = () => A() && A().project;
  const isPractice = (p) => !!(NS.Tour && NS.Tour.isPractice && NS.Tour.isPractice(p));
  const isSample = (p) => !!(p && (p.sample || /（サンプル）$/.test(p.title || '')));
  /** 作品の一覧に、自分の作品（練習帳・サンプル作品でないもの）があるか */
  const ownWorks = () => qa('.project-grid .project-card').filter((card) => !card.querySelector('.project-badge') && !/（サンプル）/.test(card.querySelector('h3') ? card.querySelector('h3').textContent : ''));
  const RUBY_RE = /[|｜][^|｜《》\n]+《[^《》\n]+》/;
  /** 幅の狭い画面（スマートフォン）：吹き出しは下の端に置き、指す所は輪で囲む */
  const narrow = () => window.innerWidth < 640;
  /** 指す所の呼び方：下の端に置くときは「輪で囲んだ〜」、そばに置くときは「この〜」 */
  const here = (what) => (narrow() ? '輪で囲んだ' : 'この') + what;
  /** いま開いている話の、本文の長さ */
  const bodyLen = () => { const ta = document.querySelector('.editor-sheet textarea'); return ta ? ta.value.length : 0; };

  /*
   * ヒントの一覧。1つの画面に複数あるときは、上にあるものから（その画面で使えるものを1つだけ）出す。
   *  route … 出す画面
   *  at()  … そばに出す所（見えていないときは出さない）
   *  used() … その機能をもう使ったか（使ったなら出さない。出ている間に使ったら閉じる）
   *  text … 1〜2文（機器に合わせた言い方）。押すボタンは {{絵:名前}} で、画面と同じ絵と名前で描く（js/tour.js の「説明の文の組み方」）
   */
  const TIPS = [
    {
      id: 'home-new', route: 'home', title: 'あなたの作品を作る',
      at: () => byText('.view-home .btn-primary', '新しい作品'),
      used: () => ownWorks().length > 0,
      text: () => '{{plus:新しい作品}} で、あなたの作品を作ります。書いたものは、この端末の中に自動で保存されます。',
    },
    {
      id: 'write-wavy', route: 'write', title: '波線は直す所の印',
      at: () => { const m = qa('.editor-backdrop mark')[0]; return m && onScreen(m) ? m : null; },
      used: () => !!q('.issue-bar:not([hidden])'),
      text: () => (narrow() ? '本文の波線' : '波線') + 'は直したほうがよさそうな所の印です。' + (touch() ? '押す' : 'クリックする') + 'と、下に直し方の案が出ます。',
    },
    {
      // 指摘があるときだけ（指摘のない話では、パネルを開いても役に立たない）
      id: 'write-panel', route: 'write', title: '添削のパネル',
      when: () => !!document.querySelector('.editor-backdrop mark'),
      at: () => byTitle('添削パネルを表示/隠す'),
      used: () => !!q('.write-layout:not(.hide-panel) .side-panel'),
      text: () => here('{{panel:パネル}} ') + 'で、添削と設定チェックの一覧を開けます。この話の、直したほうがよい所が並びます。',
    },
    {
      // 少し書いてから（何も書いていない画面では出さない。書き始めるのを止めない）
      id: 'write-ruby', route: 'write', title: 'ルビを振る',
      when: () => bodyLen() >= 200,
      at: () => byTitle('ルビを振る'),
      used: () => !!P() && P().chapters.some((ch) => RUBY_RE.test(ch.body || '')),
      text: () => '漢字を選んで' + (narrow() ? '、輪で囲んだ' : '') + ' {{ルビ}} を押すと、読み方（ふりがな）を振れます。となりの {{傍点}} で、言葉に点も打てます。',
    },
    {
      // 話が長くなってから（HIG：only display a tip if someone might benefit from its use）
      id: 'write-chapters', route: 'write', title: '話を足す',
      when: () => bodyLen() >= 3000,
      at: () => byTitle('新しい話を追加') || byTitle('話の一覧を表示/隠す'),
      used: () => !!P() && P().chapters.length > 1,
      text: () => (drawers() && !byTitle('新しい話を追加')
        ? here('{{sidebar:話の一覧}} ') + 'で一覧を開き、{{plus:新しい話を追加}} で話を足せます。長い作品は、話に分けると読み返しやすくなります。'
        : '{{plus:新しい話を追加}} で、話を足せます。長い作品は、話に分けると読み返しやすくなります。'),
    },
    {
      id: 'lore-add', route: 'lore', title: '設定を登録する',
      at: () => byText('.lore-list-pane .btn', '追加'),
      used: () => !!P() && (P().entries || []).length > 0,
      text: () => '人物・場所・用語などは' + (narrow() ? '、輪で囲んだ' : '') + ' {{plus:追加}} で登録します。年齢や髪の色などを書いておくと、本文と食い違ったときに知らせます。',
    },
    {
      id: 'ideas-add', route: 'ideas', title: 'アイデアをメモする',
      at: () => q('.quick-add textarea'),
      used: () => !!P() && (P().ideas || []).length > 0,
      text: () => '思いついたことは、' + (narrow() ? '輪で囲んだ欄' : 'ここ') + 'に書いて {{plus:メモする}} を押します。「伏線」などの種類やタグを付けると、あとで探しやすくなります。',
    },
    {
      id: 'plot-add', route: 'plot', title: '場面をカードに',
      at: () => qa('.plot-add')[0] || null,
      used: () => !!P() && (((P().plot || {}).cards) || []).length > 0,
      text: () => '{{plus:カードを追加}} で、場面をカードにして列に並べます。' + (touch() ? 'カードを押すと、中身や列を変えられます。' : 'カードはドラッグで別の列へ動かせます。'),
    },
    {
      id: 'map-new', route: 'map', title: '地図を作る',
      at: () => q('.map-empty .btn-primary'),
      used: () => !!P() && (P().maps || []).length > 0,
      text: () => '{{plus:新しい地図}} で、大陸や島を自動で作ります。地形・大きさ・気候は、あとから変えられます。',
    },
    {
      id: 'map-nation', route: 'map', title: '国の範囲を見る',
      at: () => q('.map-tool[data-tool="select"]'),
      when: () => { const V = NS.Views && NS.Views.map; const m = V && V.current && V.current(); return !!m && m.areas.some((a) => !a.creature); },
      used: () => !!UI.lsGet('tsuzuri.map.lit', false),
      text: () => `{{cursor:選択}} のまま国を${touch() ? '押す' : 'クリックする'}と、その国の範囲が光ります。範囲を広げる・分けるなども、${drawers() ? '下' : '右'}に出るボタンでできます。`,
    },
    {
      id: 'map-move', route: 'map', title: '地図を動かす',
      at: () => q('.map-tool[data-tool="pan"]'),
      used: () => false,
      text: () => (touch()
        ? '地図は2本の指で動かし、2本の指を広げる・すぼめると拡大・縮小します。1本の指で動かすときは、' + (narrow() ? '輪で囲んだ' : 'この') + ' {{hand:移動}} を選びます。'
        : 'ホイールで拡大・縮小し、スペースキーを押したままドラッグで地図を動かします。この {{hand:移動}} でも動かせます。'),
    },
  ];

  // ───── 記録（この端末のブラウザの中だけ） ─────
  const seenList = () => { const v = UI.lsGet(SEEN, []); return Array.isArray(v) ? v : []; };
  const isSeen = (id) => seenList().includes(id);
  function markSeen(id) { const s = seenList(); if (!s.includes(id)) { s.push(id); UI.lsSet(SEEN, s); } }
  const shownCounts = () => { const v = UI.lsGet(SHOWN, {}); return v && typeof v === 'object' ? v : {}; };
  function countShown(id) {
    const c = shownCounts();
    c[id] = (c[id] || 0) + 1;
    UI.lsSet(SHOWN, c);
    if (c[id] >= MAX_SHOWS) markSeen(id);
  }
  const enabled = () => !UI.lsGet(OFF, false);

  // ───── 見えている所 ─────
  /** 画面の見えている帯（キーボードの分と、スマートフォンの切り替えの列〔縦では下・横では左〕を除く） */
  function band() {
    const vv = window.visualViewport;
    const top = vv ? vv.offsetTop : 0;
    let bottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
    let left = 0;
    const bar = vis(document.getElementById('sidebar'));
    if (bar) {
      const br = bar.getBoundingClientRect();
      if (br.width >= window.innerWidth * 0.8 && br.top > top + (bottom - top) * 0.6 && br.top < bottom) bottom = br.top;
      else if (NS.Shape && NS.Shape.low()) left = br.right;
    }
    return { top, bottom, left };
  }
  function onScreen(el) {
    const r = el.getBoundingClientRect();
    const b = band();
    return r.bottom > b.top + 8 && r.top < b.bottom - 8 && r.right > 0 && r.left < window.innerWidth && r.width > 0;
  }
  const busy = () => !!document.querySelector(BUSY) || document.documentElement.classList.contains('touring')
    || document.documentElement.classList.contains('kbd-up') || (NS.Keyboard && NS.Keyboard.isUp && NS.Keyboard.isUp())
    || (NS.Tour && NS.Tour.isActive && NS.Tour.isActive()) || document.visibilityState === 'hidden'
    || Date.now() - lastInput < TYPE_PAUSE;

  // ───── 出す・閉じる ─────
  let cur = null; // { tip, el, pop, arrow, ring }
  let lastInput = 0; // 最後に文字を打った時刻
  let visit = { route: null, shown: false, at: 0 };
  let timer = 0;
  let live = null;
  let raf = 0;

  /** いまの画面で出せるヒント（なければ null） */
  function pickTip() {
    const app = A();
    if (!app || !enabled() || busy()) return null;
    if (Date.now() - (+UI.lsGet(LAST, 0) || 0) < CADENCE) return null;
    // 練習帳・サンプル作品の中では出さない（レッスン・見学ツアーで案内している所）
    const p = P();
    if (app.route !== 'home' && (isPractice(p) || isSample(p))) return null;
    for (const tip of TIPS) {
      if (tip.route !== app.route || isSeen(tip.id)) continue;
      let used = false;
      try { used = !!tip.used(); } catch (e) { used = false; }
      if (used) { markSeen(tip.id); continue; }
      // まだ役に立たないとき（書き始めたばかり など）は、今回は出さない（記録はしない。あとで出す）
      let ok = true;
      try { ok = !tip.when || !!tip.when(); } catch (e) { ok = false; }
      if (!ok) continue;
      let el = null;
      try { el = tip.at(); } catch (e) { el = null; }
      if (el && onScreen(el)) return { tip, el };
    }
    return null;
  }

  function check() {
    clearTimeout(timer);
    timer = 0;
    const app = A();
    if (!app) return;
    if (cur) { follow(); return; }
    if (visit.shown || app.route !== visit.route) return;
    const found = pickTip();
    if (found) show(found.tip, found.el);
    else if (Date.now() - visit.at < 60000) timer = setTimeout(check, 2000); // 少し待って、もう一度（キーボードやダイアログが閉じるのを待つ）
  }

  function show(tip, el) {
    hide();
    visit.shown = true;
    UI.lsSet(LAST, Date.now());
    countShown(tip.id);
    const text = String(tip.text() || '');
    const T = NS.Tour;
    const said = T && T.plain ? T.plain(text) : text;
    const titleId = 'tip-title-' + tip.id;
    const arrow = h('div', { class: 'tip-arrow', 'aria-hidden': 'true' });
    const pop = h('div', { class: 'tip-pop', role: 'dialog', 'aria-modal': 'false', 'aria-labelledby': titleId, dataset: { tip: tip.id } },
      arrow,
      h('div', { class: 'tip-head' }, icon('bulb', 15), h('strong', { id: titleId }, tip.title)),
      h('p', { class: 'tip-text' }, T && T.inline ? T.inline(text) : said),
      h('div', { class: 'tip-actions' },
        btn('ヒントを出さない', { small: true, ghost: true, class: 'tip-off', title: 'ほかのヒントも出さなくなります（使い方の一覧から、また出せます）', onClick: () => { setEnabled(false); UI.toast('ヒントを止めました。「使い方」から、また出せます', 'info'); } }),
        btn('わかった', { small: true, primary: true, class: 'tip-ok', onClick: () => { markSeen(tip.id); hide(); } })));
    pop.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); markSeen(tip.id); hide(); } });
    const ring = h('div', { class: 'tip-ring', 'aria-hidden': 'true', hidden: true });
    document.body.append(ring, pop);
    cur = { tip, el, pop, arrow, ring };
    // その所を押したら（使ったら）、閉じて、もう出さない。
    // 吹き出しの外を押したら、閉じるだけ（押した所はそのまま使える。ヒントは、またいつか出す）
    // （本文の波線のように、文字の欄の下に描いた所は、押すと欄に届く。押した位置が、その所の上なら、使ったとする）
    cur.onDown = (e) => {
      if (!cur) return;
      const t = e.target;
      if (cur.pop.contains(t)) return;
      const r = cur.el ? cur.el.getBoundingClientRect() : null;
      const onIt = !!r && typeof e.clientX === 'number' && e.clientX >= r.left - 2 && e.clientX <= r.right + 2 && e.clientY >= r.top - 2 && e.clientY <= r.bottom + 2;
      if (cur.el && (cur.el === t || cur.el.contains(t) || onIt)) markSeen(tip.id);
      hide();
    };
    document.addEventListener('pointerdown', cur.onDown, true);
    place();
    // 読み上げ：フォーカスは動かさず（書いている流れを止めない）、知らせるだけ
    if (!live) { live = h('div', { class: 'tip-live', 'aria-live': 'polite', role: 'status' }); document.body.appendChild(live); }
    live.textContent = '';
    setTimeout(() => { if (cur && cur.pop === pop && live) live.textContent = tf('ヒント：{t}。{s}', { t: tip.title, s: said }); }, 60);
  }

  function hide() {
    if (!cur) return;
    document.removeEventListener('pointerdown', cur.onDown, true);
    cur.pop.remove();
    cur.ring.remove();
    cur = null;
  }

  /** 出ている間：その所が消えた・画面が変わった・キーボードやダイアログが出た・その機能を使ったら閉じる。動いたら付いていく */
  function follow() {
    if (!cur) return;
    const app = A();
    let used = false;
    try { used = !!cur.tip.used(); } catch (e) { used = false; }
    if (used) { markSeen(cur.tip.id); hide(); return; }
    if (!enabled() || !app || app.route !== cur.tip.route || busy() || !vis(cur.el) || !onScreen(cur.el)) {
      // 案内の都合で閉じたものは、また別のときに出す（出した回数が MAX_SHOWS になったら出さない）
      hide();
      return;
    }
    place();
  }
  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(() => { raf = 0; if (cur) follow(); });
  }

  /**
   * 置き方
   *  - 幅の広い画面：その所のそば（下に入れば下、入らなければ上）。矢印でその所を指す
   *  - スマートフォン：下の端（下の列のすぐ上）に横いっぱいに置く。その所が下の端にあるときは、上の帯のすぐ下に
   *  どちらも、その所は輪で囲む
   *  キーボードの裏・スマートフォンの下の列には置かない
   */
  function place() {
    if (!cur) return;
    const { pop, arrow, el, ring } = cur;
    const r = el.getBoundingClientRect();
    const b = band();
    const vw = window.innerWidth;
    const GAP = 12; const EDGE = 8;
    const dock = narrow();
    pop.classList.toggle('docked', dock);
    const pw = pop.offsetWidth; const ph = pop.offsetHeight;
    let top; let left; let side = '';
    if (dock) {
      left = EDGE;
      const hits = (t) => r.bottom > t - 6 && r.top < t + ph + 6;
      const bar = vis(document.querySelector('.topbar'));
      const barBottom = bar ? Math.max(b.top, bar.getBoundingClientRect().bottom) : b.top;
      const cands = [b.bottom - EDGE - ph, barBottom + EDGE, r.bottom + GAP, r.top - GAP - ph];
      top = cands.find((t) => t >= b.top + EDGE - 1 && t + ph <= b.bottom - EDGE + 1 && !hits(t));
      if (top === undefined) top = b.bottom - EDGE - ph;
    } else {
      if (r.bottom + GAP + ph <= b.bottom - EDGE) { top = r.bottom + GAP; side = 'below'; } else if (r.top - GAP - ph >= b.top + EDGE) { top = r.top - GAP - ph; side = 'above'; } else {
        // 大きな所（地図など）：その所の中の、下の方に重ねる
        top = Math.max(b.top + EDGE, b.bottom - EDGE - ph);
      }
      const cx = (Math.max(r.left, 0) + Math.min(r.right, vw)) / 2;
      left = Math.max(b.left + EDGE, Math.min(cx - pw / 2, vw - pw - EDGE));
      if (side) arrow.style.left = Math.round(Math.min(Math.max(14, cx - left - 7), pw - 28)) + 'px';
    }
    // 指す所を輪で囲む（大きな所は囲まない：地図の全体など）
    const pad = 4;
    const x0 = Math.max(2, r.left - pad); const y0 = Math.max(b.top + 2, r.top - pad);
    const x1 = Math.min(vw - 2, r.right + pad); const y1 = Math.min(b.bottom - 2, r.bottom + pad);
    ring.hidden = !(x1 - x0 > 4 && y1 - y0 > 4) || (x1 - x0) * (y1 - y0) > vw * (b.bottom - b.top) * 0.25;
    Object.assign(ring.style, { left: Math.round(x0) + 'px', top: Math.round(y0) + 'px', width: Math.round(x1 - x0) + 'px', height: Math.round(y1 - y0) + 'px' });
    pop.style.left = Math.round(left) + 'px';
    pop.style.top = Math.round(top) + 'px';
    arrow.hidden = !side;
    arrow.className = 'tip-arrow' + (side ? ' ' + side : '');
  }

  // ───── 画面が替わったとき ─────
  function onRoute() {
    hide();
    clearTimeout(timer);
    const app = A();
    visit = { route: app ? app.route : null, shown: false, at: Date.now() };
    timer = setTimeout(check, DELAY);
  }

  function setEnabled(on) {
    UI.lsSet(OFF, !on);
    if (!on) hide();
  }
  /** もう一度はじめから：閉じた記録と回数を消す（ヒントの記録だけ。作品や設定には触れない） */
  function reset() {
    [SEEN, SHOWN, LAST].forEach((k) => { try { localStorage.removeItem(k); } catch (e) { /* 保存できない環境 */ } });
    UI.lsSet(OFF, false);
    visit.shown = false;
  }

  function init() {
    window.addEventListener('tsuzuri:route', onRoute);
    document.addEventListener('input', (e) => { if (e.target && e.target.matches && e.target.matches('textarea, input[type="text"], input:not([type]), [contenteditable]')) { lastInput = Date.now(); if (cur) follow(); } }, true);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    window.addEventListener('tsuzuri:viewport', schedule);
    window.addEventListener('tsuzuri:keyboard', schedule);
    if (window.visualViewport) { window.visualViewport.addEventListener('resize', schedule); window.visualViewport.addEventListener('scroll', schedule); }
    // ダイアログが開いた・案内が始まったなど、画面の様子が変わったときにも見直す（重いことはしない）
    setInterval(() => { if (cur) follow(); }, 1000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  NS.Tips = {
    TIPS, enabled, setEnabled, reset,
    /** テスト・使い方の一覧から：いま出ているヒントの id（なければ null） */
    current: () => (cur ? cur.tip.id : null),
    hide,
    /** テスト用：待たずに、いまの画面で出せるヒントを探して出す */
    checkNow: () => { visit.shown = false; visit.at = Date.now(); check(); return cur ? cur.tip.id : null; },
  };
})(window.Tsuzuri = window.Tsuzuri || {});
