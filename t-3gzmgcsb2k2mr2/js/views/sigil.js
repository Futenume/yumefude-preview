if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 設定資料「文字・魔法陣」
 * ・文字：造語の文字を描く（ペン・線ごとに消す消しゴム・左右対称・元に戻す）。読みと意味を付けると、
 *   ふつうの字で打った言葉をその文字で書ける（言葉を書いてみる・文字表の書き出し）。
 *   描いた線は「きれいに整える」で整えられる（強さを選べて、いつでも元の線に戻せる）。線を1本ずつ選んで直すこともできる。
 *   描いた順がそのまま書き順になり、番号と矢印・動き・図で見せる（js/tidy.js）。
 *   道具は、描く所と同じ枠の中に置き、「描く」「整える」「書き順」で切り替える。枠と道具が、いっしょに1つの画面に入る大きさにして、
 *   枠だけが画面に貼りつかないようにする（W3C の技法 C34「Using media queries to un-fix sticky headers / footers」：
 *   貼りついた部品は、小さい画面では中身を見る所を狭くする。切り替えは、W3C APG「Tabs Pattern」の決まりに合わせる）。
 * ・魔法陣：属性（元素）の並びと関係（巡る・抑える・対立）、詠唱・守りの名・中心の語から組み立て（js/sigil.js）、
 *   層ごとに直し、上から描き足す（まわして対称に描ける）。設定との食い違いを知らせ、PNG・SVG で書き出す。
 * 描く所は指・ペン・マウスのどれでも描ける（Pointer Events）。指で描いても画面が動かないように touch-action: none、
 * 枠の外へ出ても線が続くように setPointerCapture、速く描いても角ばらないように getCoalescedEvents を使う
 * （MDN「PointerEvent: getCoalescedEvents()」、W3C「Pointer Events」）。
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, icon, btn, clear, toast } = UI;
  const SG = NS.Sigil;
  const TD = NS.Tidy;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const P = () => NS.App.project;
  const touch = () => NS.App.touch();

  // 画面を出入りしても覚えておくもの
  const mem = { mode: 'glyph', pane: 'draw', glyph: null, circle: null, gw: 1, cw: 1, word: '', vertical: false, guide: true, mirror: false, open: { base: true, theory: true, layers: false } };
  let V = null;

  // この端末で覚えておく好み：整える強さ・描くたびに整えるか・書き順の番号を出すか・言葉を書いてみる所の字の大きさ
  const pref = Object.assign({ level: 1, auto: false, order: false, size: 1 }, UI.lsGet('tsuzuri.glyphPad', null)); // order … 描いている間も番号を出すか
  const savePref = () => UI.lsSet('tsuzuri.glyphPad', pref);
  const WORD_SIZE = [[22, '小'], [32, '中'], [56, '大']]; // 1文字の大きさ（画面の px）
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  const GLYPH_W = [[26, '細'], [46, '中'], [72, '太']];
  const INK_W = [[5, '細'], [9, '中'], [15, '太']];

  function svg(tag, attrs, ...children) {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs || {}) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v;
      else e.setAttribute(k, v);
    }
    children.forEach((c) => { if (c) e.appendChild(c); });
    return e;
  }

  // ───── 描く ─────
  function strokesInto(g, strokes) {
    strokes.forEach((st) => SG.strokeCopies(st).forEach((d) => g.appendChild(svg('path', { d: SG.strokeD(d), 'stroke-width': st.w }))));
    return g;
  }
  function glyphG(p) {
    const s = p.size / SG.SIZE;
    return strokesInto(svg('g', { transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${(p.rot || 0).toFixed(1)}) scale(${s.toFixed(4)}) translate(-500 -500)` }), p.strokes);
  }
  /** 図形の列（js/sigil.js の scene / wordLayout）を SVG の要素にする。文字は textContent で入れる */
  function primsInto(g, prims, ink, missingInk) {
    prims.forEach((p) => {
      if (p.k === 'circle') g.appendChild(svg('circle', p.fill ? { cx: p.cx.toFixed(1), cy: p.cy.toFixed(1), r: p.r.toFixed(1), fill: ink, stroke: 'none' } : { cx: p.cx.toFixed(1), cy: p.cy.toFixed(1), r: p.r.toFixed(1), 'stroke-width': p.w }));
      else if (p.k === 'line') g.appendChild(svg('line', { x1: p.x1.toFixed(1), y1: p.y1.toFixed(1), x2: p.x2.toFixed(1), y2: p.y2.toFixed(1), 'stroke-width': p.w, 'stroke-dasharray': p.dash ? `${p.w * 3} ${p.w * 3}` : null }));
      else if (p.k === 'path') g.appendChild(svg('path', p.fill ? { d: p.d, fill: ink, stroke: 'none' } : { d: p.d, 'stroke-width': p.w }));
      else if (p.k === 'text') {
        g.appendChild(svg('text', {
          x: 0, y: 0, transform: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${(p.rot || 0).toFixed(1)})`, 'font-size': p.size.toFixed(1),
          fill: p.missing && missingInk ? missingInk : ink, stroke: 'none', 'text-anchor': 'middle', 'dominant-baseline': 'central', text: p.s, class: p.missing && missingInk ? 'sg-missing' : null,
        }));
      } else if (p.k === 'glyph') g.appendChild(glyphG(p));
    });
    return g;
  }
  const lineGroup = (ink, cls) => svg('g', { fill: 'none', stroke: ink || 'currentColor', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', class: cls || null });

  /** 文字の小さな絵 */
  function glyphThumb(g, size) {
    const s = svg('svg', { viewBox: '0 0 1000 1000', width: size, height: size, class: 'sg-thumb', 'aria-hidden': 'true' });
    s.appendChild(strokesInto(lineGroup(), g.strokes));
    return s;
  }
  /** 魔法陣を svg 要素の中に描く */
  function drawCircle(target, c) {
    const { bg, ink } = SG.colorsOf(c);
    if (bg) target.appendChild(svg('rect', { width: 1000, height: 1000, fill: bg }));
    target.appendChild(primsInto(lineGroup(ink, 'sc-prims'), SG.scene(c, P().glyphs), ink));
    target.appendChild(strokesInto(lineGroup(ink, 'sc-ink'), c.ink));
  }
  /** 魔法陣の小さな絵（一覧・用語の項目） */
  function circleThumb(c, size) {
    const s = svg('svg', { viewBox: '0 0 1000 1000', width: size, height: size, class: 'sg-thumb sc-thumb' + (c.bg === 'none' ? ' clear-bg' : ''), 'aria-hidden': 'true' });
    drawCircle(s, c);
    return s;
  }

  // ───── 書き出し ─────
  function svgToPng(svgText, w, hgt, filename) {
    const img = new Image();
    img.onload = () => {
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = hgt;
      cv.getContext('2d').drawImage(img, 0, 0, w, hgt);
      cv.toBlob((b) => { if (b) { UI.download(filename, b); toast('画像を書き出しました'); } else toast('書き出せませんでした', 'error'); }, 'image/png');
    };
    img.onerror = () => toast('書き出せませんでした', 'error');
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText);
  }
  const fileBase = () => UI.safeFilename(P().title);

  // ───── 元に戻す・やり直す ─────
  function pushUndo(snap) {
    V.tidy = null; // 線が変わったら、整える前の線の控えは、もう使わない（元に戻すは効く）
    V.undo.push(snap);
    if (V.undo.length > 80) V.undo.shift();
    V.redo = [];
    V.lastKey = null;
    syncUndo();
  }
  /** 字を打つ・つまみを動かすなど、続けて変える操作は、1つの「元に戻す」にまとめる */
  function snap(key) {
    const now = Date.now();
    if (V.lastKey === key && now - V.lastAt < 1500) { V.lastAt = now; return; }
    const s = V.snapshot();
    V.undo.push(s);
    if (V.undo.length > 80) V.undo.shift();
    V.redo = [];
    V.lastKey = key;
    V.lastAt = now;
    syncUndo();
  }
  /** 「元に戻す」が効くのは、この画面を開いていて、同じ作品のときだけ（知らせの「元に戻す」をあとで押したときも） */
  const live = () => !!(V && V.root && V.root.isConnected && V.project === P());
  function undo() {
    if (!live() || !V.undo.length) return;
    V.tidy = null;
    V.redo.push(V.snapshot());
    V.restore(V.undo.pop());
    V.lastKey = null;
    touch();
    V.refresh();
    syncUndo();
  }
  function redo() {
    if (!live() || !V.redo.length) return;
    V.tidy = null;
    V.undo.push(V.snapshot());
    V.restore(V.redo.pop());
    V.lastKey = null;
    touch();
    V.refresh();
    syncUndo();
  }
  /** 別の文字・魔法陣を選んだとき（元に戻すは、選んでいるものだけに効く） */
  function resetUndo() {
    V.undo = [];
    V.redo = [];
    V.lastKey = null;
    V.tidy = null;
    V.sel = null;
  }
  function syncUndo() {
    if (!V) return;
    V.container.querySelectorAll('.sg-undo').forEach((b) => { b.disabled = !V.undo.length; });
    V.container.querySelectorAll('.sg-redo').forEach((b) => { b.disabled = !V.redo.length; });
  }

  /**
   * 描く所に、ペン・消しゴムの操作を付ける。
   * o: { el, live（描いている線を出す g）, get()（線の配列）, width(), tool(), rep(), mir(), before()（元に戻す用の写し）, done(before), redraw(),
   *      hand（ペンと消しゴムのほかの道具：{ down(x, y, tol), move(x, y), up(x, y, 途中でやめたか) }） }
   */
  function bindDraw(o) {
    const el = o.el;
    let cur = null;
    let raf = 0;
    const toLocal = (e) => {
      const r = el.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * 1000, ((e.clientY - r.top) / r.height) * 1000];
    };
    const drawLive = () => {
      while (o.live.firstChild) o.live.removeChild(o.live.firstChild);
      if (!cur || cur.tool !== 'pen') return;
      const st = { w: o.width(), d: cur.pts, rep: o.rep ? o.rep() : 1, mir: o.mir ? o.mir() : false };
      strokesInto(o.live, [st]);
    };
    const eraseAt = (x, y) => {
      const list = o.get();
      const tol = (12 * 1000) / Math.max(60, el.getBoundingClientRect().width); // 画面で 12px ほどのゆとり
      let hit = false;
      for (let i = list.length - 1; i >= 0; i--) {
        if (SG.hitStroke(list[i], x, y, tol)) { list.splice(i, 1); hit = true; }
      }
      if (hit) { cur.erased = true; o.redraw(); }
    };
    el.addEventListener('pointerdown', (e) => {
      if (o.enabled && !o.enabled()) return;
      if (cur || (e.pointerType === 'mouse' && e.button !== 0)) return;
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* 無視 */ }
      const [x, y] = toLocal(e);
      if (o.start) o.start();
      cur = { id: e.pointerId, pts: [Math.round(x), Math.round(y)], tool: o.tool(), before: o.before(), erased: false };
      if (cur.tool === 'eraser') eraseAt(x, y);
      else if (cur.tool === 'pen') drawLive();
      else if (o.hand) o.hand.down(x, y, (12 * 1000) / Math.max(60, el.getBoundingClientRect().width));
    });
    el.addEventListener('pointermove', (e) => {
      if (!cur || e.pointerId !== cur.id) return;
      if (cur.tool !== 'pen' && cur.tool !== 'eraser') { if (o.hand) o.hand.move(...toLocal(e)); return; }
      const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
      (evs && evs.length ? evs : [e]).forEach((ev) => {
        const [x, y] = toLocal(ev);
        if (cur.tool === 'eraser') { eraseAt(x, y); return; }
        const n = cur.pts.length;
        if (Math.hypot(x - cur.pts[n - 2], y - cur.pts[n - 1]) < 2.5) return;
        cur.pts.push(Math.round(x), Math.round(y));
      });
      if (cur.tool === 'pen' && !raf) raf = requestAnimationFrame(() => { raf = 0; drawLive(); });
    });
    const end = (e) => {
      if (!cur || e.pointerId !== cur.id) return;
      const c = cur;
      cur = null;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (c.tool !== 'pen' && c.tool !== 'eraser') { if (o.hand) o.hand.up(...toLocal(e), e.type !== 'pointerup'); return; }
      drawLive();
      if (c.tool === 'eraser') { if (c.erased) o.done(c.before); return; }
      const st = { w: o.width(), d: SG.simplify(c.pts, 1.2) };
      const rep = o.rep ? o.rep() : 1;
      if (rep > 1) st.rep = rep;
      if (o.mir && o.mir()) st.mir = true;
      o.get().push(st);
      o.done(c.before);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }

  // Ctrl+Z・Ctrl+Y（この画面を開いているときだけ。字を打つ欄の中では、その欄の元に戻すにまかせる）
  document.addEventListener('keydown', (e) => {
    if (!V || !V.root || !V.root.isConnected) return;
    if (e.altKey || e.isComposing) return;
    if (e.target && e.target.closest && e.target.closest('input:not([type=checkbox]), textarea, select, [contenteditable], .modal-overlay')) return;
    if (document.querySelector('.modal-overlay')) return;
    if (!(e.ctrlKey || e.metaKey)) { selKey(e); return; }
    const k = String(e.key || '').toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); } else if ((k === 'z' && e.shiftKey) || k === 'y') { e.preventDefault(); redo(); }
  });

  // 画面の幅が変わったら、言葉の折り返しを合わせ直す
  let fit = 0;
  window.addEventListener('resize', () => { if (fit) cancelAnimationFrame(fit); fit = requestAnimationFrame(() => { fit = 0; if (V && V.root && V.root.isConnected) { stick(); if (mem.mode === 'glyph') renderWord(); } }); });
  /** 描く枠の大きさを決める：枠と道具が、いっしょに1つの画面に入るようにする（字を打つ間は、キーボードで縮んだ高さに合わせない） */
  const small = () => (NS.Shape ? NS.Shape.drawers() : window.matchMedia('(max-width: 899px)').matches);
  function stick() {
    if (!V || !V.root) return;
    const tabs = document.querySelector('.lore-tabs');
    const held = !!tabs && getComputedStyle(tabs).position === 'sticky'; // 設定資料の分類のタブが、上に留まっているか
    if (tabs) V.root.style.setProperty('--stick', (held ? tabs.offsetHeight : 0) + 'px');
    if (mem.mode !== 'glyph' || !V.col || !V.col.isConnected || (NS.Keyboard && NS.Keyboard.isUp && NS.Keyboard.isUp())) return;
    const view = small() ? V.root.closest('.view-lore') || document.getElementById('view') : V.body;
    if (!view || !view.clientHeight) return;
    const beside = getComputedStyle(V.col).display === 'grid'; // 横向きのスマートフォンでは、道具は枠の右
    const room = view.clientHeight - (held ? tabs.offsetHeight : 0) - (beside ? 0 : V.kit.offsetHeight) - 20;
    // あと少しで枠いっぱいになるなら、枠いっぱいにする
    V.col.style.setProperty('--pad', !beside && room >= V.col.clientWidth - 12 ? '100%' : Math.max(200, Math.floor(room)) + 'px');
  }

  // ───── 画面 ─────
  function mount(container, opts) {
    opts = opts || {};
    const p = P();
    if (!Array.isArray(p.glyphs)) p.glyphs = [];
    if (!Array.isArray(p.circles)) p.circles = [];
    if (opts.circle && p.circles.some((c) => c.id === opts.circle)) { mem.mode = 'circle'; mem.circle = opts.circle; }
    if (opts.mode === 'glyph' || opts.mode === 'circle') mem.mode = opts.mode;
    if (V && V.io) V.io.disconnect();
    if (V) stopPlay();
    V = { container, project: p, undo: [], redo: [], col: null, tool: 'pen', ink: false, tidy: null, sel: null, picks: null, play: null, lastKey: null, lastAt: 0, snapshot: () => '', restore: () => {}, refresh: () => {} };
    build();
  }

  function build() {
    if (V.io) { V.io.disconnect(); V.io = null; }
    V.miniShown = false;
    stopPlay();
    clear(V.container);
    const tabs = h('div', { class: 'sg-seg', role: 'tablist', 'aria-label': '文字・魔法陣' });
    [['glyph', '造語の文字', 'feather'], ['circle', '魔法陣', 'compass']].forEach(([id, label, ic]) => {
      tabs.appendChild(h('button', {
        type: 'button', role: 'tab', class: 'sg-seg-btn' + (mem.mode === id ? ' active' : ''), 'aria-selected': mem.mode === id ? 'true' : 'false',
        onclick: () => { if (mem.mode === id) return; mem.mode = id; build(); },
      }, icon(ic, 16), h('span', null, label)));
    });
    const hint = h('span', { class: 'sg-hint muted small' }, mem.mode === 'glyph'
      ? 'この世界の文字を描いて、読みと意味を付けます。読みを付けた文字は、言葉や魔法陣の文字に使われます。'
      : '属性の並びと関係（設定の理論）から魔法陣を組み立て、層を直したり、上から描き足したりできます。');
    V.body = h('div', { class: 'sg-body' });
    // 押したら、そのあとの自動の位置合わせはやめる（すぐに送り始めた画面を、引きもどさないように）
    const root = h('div', { class: 'sigil', onpointerdown: () => clearTimeout(V.showing) }, h('div', { class: 'sg-top' }, tabs, hint), V.body);
    V.container.appendChild(root);
    V.root = root;
    stick();
    resetUndo();
    if (mem.mode === 'glyph') glyphMode(); else circleMode();
  }

  // ════════ 造語の文字 ════════
  function curGlyph() {
    const list = P().glyphs;
    return list.find((g) => g.id === mem.glyph) || list[0] || null;
  }
  function newGlyph() {
    const p = P();
    if (p.glyphs.length >= SG.LIMITS.glyphs) { toast(`文字は${SG.LIMITS.glyphs}個までです`, 'error'); return; }
    const g = { id: UI.uid('gl'), ch: '', name: '', note: '', strokes: [] };
    p.glyphs.push(g);
    mem.glyph = g.id;
    touch();
    resetUndo();
    glyphMode(true);
    showFrame();
  }
  /** スマートフォンでは、描く枠の一部が画面の外にあることがあるので、文字を作った・選んだとき、枠の中の道具を押したときに、
   *  枠がぜんぶ見える所まで動かす（もう見えていれば、動かない。押した直後のなめらかな動きは、ブラウザが止めることがあるので、あとで確かめる） */
  function showFrame() {
    if (!small()) return;
    clearTimeout(V.showing);
    const go = (behavior) => {
      if (!V || !V.col || !V.col.isConnected) return;
      const view = V.root.closest('.view-lore') || document.getElementById('view');
      const roof = parseFloat(V.root.style.getPropertyValue('--stick')) || 0;
      V.col.scrollIntoView({ block: V.col.offsetHeight > view.clientHeight - roof ? 'start' : 'nearest', behavior });
    };
    if (calm()) { requestAnimationFrame(() => go('auto')); return; }
    requestAnimationFrame(() => go('smooth'));
    V.showing = setTimeout(() => go('auto'), 420);
  }
  /** 横向きのスマートフォンでは、魔法陣が画面の下に隠れるので、作った直後に、見える所まで動かす */
  function bringUp(sel) {
    if (NS.Shape && NS.Shape.low()) requestAnimationFrame(() => { const el = V && V.body && V.body.querySelector(sel); if (el) el.scrollIntoView({ block: 'start' }); });
  }

  function glyphMode(focusReading) {
    stopPlay();
    V.picks = null;
    V.sel = null;
    clear(V.body);
    const g = curGlyph();
    if (g) mem.glyph = g.id;
    V.snapshot = () => JSON.stringify((curGlyph() || { strokes: [] }).strokes);
    V.restore = (s) => { const x = curGlyph(); if (x) x.strokes = JSON.parse(s); };
    V.refresh = () => { stopPlay(); V.sel = null; V.picks = null; redrawPad(); renderGallery(); renderWord(); syncPad(); };

    V.gallery = h('div', { class: 'sg-gallery', role: 'list' });
    const galleryWrap = h('section', { class: 'sg-gallery-wrap', 'aria-label': '文字の一覧' },
      h('div', { class: 'sg-head' }, h('h3', null, '文字', h('span', { class: 'count' }, String(P().glyphs.length))),
        btn('文字を足す', { icon: 'plus', small: true, primary: true, class: 'sg-add', onClick: newGlyph })),
      V.gallery,
      P().glyphs.some((x) => x.strokes.length) ? btn('文字表を書き出す', { icon: 'image', small: true, ghost: true, class: 'sg-chart', title: 'すべての文字と読み・意味の一覧を PNG で', onClick: exportChart }) : null);
    renderGallery();

    const editor = h('section', { class: 'sg-editor', 'aria-label': '文字を描く' });
    if (!g) {
      editor.appendChild(h('div', { class: 'empty big sg-empty' },
        icon('feather', 40),
        h('p', null, 'この世界だけの文字を描いてみましょう。'),
        h('p', { class: 'muted small' }, '1つの文字に、読み（「ア」「火」「ファイア」など）と意味を付けます。読みを付けると、ふつうの字で打った言葉や魔法陣の詠唱を、その文字で書けます。'),
        btn('最初の文字を描く', { icon: 'pen', primary: true, onClick: newGlyph })));
    } else {
      editor.append(padView(g), glyphFields(g, focusReading));
    }
    V.wordBox = h('section', { class: 'sg-word', 'aria-label': '言葉を書いてみる' });
    buildWord();
    V.body.appendChild(h('div', { class: 'sg-glyph' }, galleryWrap, editor, V.wordBox));
    stick();
    syncUndo();
  }

  function renderGallery() {
    const p = P();
    clear(V.gallery);
    p.glyphs.forEach((g) => {
      V.gallery.appendChild(h('button', {
        type: 'button', role: 'listitem', class: 'sg-card' + (g.id === mem.glyph ? ' active' : ''), title: [g.ch, g.name].filter(Boolean).join('：') || '読みなし',
        'aria-label': '文字：' + (g.ch || '読みなし') + (g.name ? '（' + g.name + '）' : ''), 'aria-current': g.id === mem.glyph ? 'true' : null,
        onclick: () => { if (g.id !== mem.glyph) { mem.glyph = g.id; resetUndo(); glyphMode(); } showFrame(); },
      }, g.strokes.length ? glyphThumb(g, 52) : h('span', { class: 'sg-card-blank' }, icon('pen', 18)), h('span', { class: 'sg-card-label' }, g.ch || '—')));
    });
    if (!p.glyphs.length) V.gallery.appendChild(h('p', { class: 'muted small sg-none' }, 'まだ文字がありません'));
  }

  function padView(g) {
    V.tool = V.tool === 'eraser' || V.tool === 'select' ? V.tool : 'pen';
    V.pad = svg('svg', { class: 'sg-pad', viewBox: '0 0 1000 1000', role: 'img', 'aria-label': '文字を描く所（指・ペン・マウスで描けます）' });
    V.padGuide = svg('g', { class: 'sg-guide' });
    V.padInk = lineGroup('currentColor', 'sg-pad-ink');
    V.padLive = lineGroup('currentColor', 'sg-pad-live');
    V.padOver = lineGroup('currentColor', 'sg-pad-over'); // 選んだ線・書き順の番号と矢印
    V.padPlay = lineGroup('currentColor', 'sg-pad-play'); // 書き順を動かして見せる所
    V.pad.append(V.padGuide, V.padInk, V.padOver, V.padPlay, V.padLive);
    drawGuide();
    redrawPad();
    bindDraw({
      el: V.pad, live: V.padLive,
      get: () => curGlyph().strokes,
      width: () => GLYPH_W[mem.gw][0],
      tool: toolNow,
      mir: () => mem.mirror,
      before: () => V.snapshot(),
      start: () => { clearTimeout(V.showing); stopPlay(); },
      hand: { down: (x, y, tol) => (V.picks ? pickDown : selDown)(x, y, tol), move: (x, y) => (V.picks ? pickMove : selMove)(x, y), up: (x, y, off) => (V.picks ? pickUp : selUp)(x, y, off) },
      done: (before) => {
        const gg = curGlyph();
        if (gg.strokes.length > SG.LIMITS.strokes) { gg.strokes.splice(0, gg.strokes.length - SG.LIMITS.strokes); toast(`1つの文字の線は${SG.LIMITS.strokes}本までです`); }
        pushUndo(before);
        // 描くたびに整える：描いた線だけを整えて、ほかの線に合わせる。「元に戻す」は、1回目で描いたままの線、2回目で描く前に戻る
        if (pref.auto && toolNow() === 'pen' && gg.strokes.length) {
          const raw = V.snapshot();
          const from = gg.strokes;
          gg.strokes = TD.tidy(from, { level: pref.level, only: from.length - 1 });
          if (V.snapshot() !== raw) { pushUndo(raw); morph(from, gg.strokes); }
        }
        touch();
        redrawPad();
        renderGallery();
        renderWord();
        syncPad();
      },
      redraw: redrawPad,
    });
    // 描く所と同じ枠の中に、道具を置く。1度に出すのは「描く」「整える」「書き順」のどれか1つ。どれを出しても、枠の高さは変えない
    V.tabs = h('div', { class: 'sg-seg sg-tabs', role: 'tablist', 'aria-label': '文字の道具', onkeydown: tabKey }, PANES.map(([id, label]) => h('button', {
      type: 'button', role: 'tab', class: 'sg-seg-btn', id: 'sg-tab-' + id, 'data-pane': id, 'aria-controls': 'sg-pane-' + id, onclick: () => openPane(id),
    }, label)));
    V.panes = { draw: drawPart(), tidy: tidyPart(), order: orderPart() };
    PANES.forEach(([id, label]) => { const el = V.panes[id]; el.id = 'sg-pane-' + id; el.setAttribute('role', 'tabpanel'); el.setAttribute('aria-label', label); });
    V.help = h('p', { class: 'muted small sg-help', 'aria-live': 'polite' });
    V.main = h('div', { class: 'sg-kit-main' },
      h('div', { class: 'sg-bar' }, V.tabs,
        h('div', { class: 'sg-toolgroup', role: 'group', 'aria-label': '元に戻す・やり直す' },
          btn('', { icon: 'undo', small: true, title: '元に戻す（Ctrl+Z）', class: 'sg-undo', onClick: undo }),
          btn('', { icon: 'redo', small: true, title: 'やり直す（Ctrl+Y）', class: 'sg-redo', onClick: redo }))),
      h('div', { class: 'sg-panes' }, PANES.map(([id]) => V.panes[id])), V.help);
    V.pickBox = h('div', { class: 'sg-pickbox off', role: 'group', 'aria-label': '書く順番を決め直す' });
    V.kit = h('div', { class: 'sg-kit', onclick: showFrame }, V.main, V.pickBox);
    V.col = h('div', { class: 'sg-pad-col' }, h('div', { class: 'sg-pad-wrap' }, V.pad), V.kit);
    syncPad();
    return V.col;
  }
  const PANES = [['draw', '描く'], ['tidy', '整える'], ['order', '書き順']];
  /** 今、枠の中を押すと何になるか。「描く」のほかを開いている間も、枠にはペンで描ける。書き順を決めている間は、線を選ぶ */
  const toolNow = () => (V.picks ? 'pick' : mem.pane === 'draw' ? V.tool : 'pen');
  /** 番号と矢印を出すか（「書き順」を開いている間は、いつも出す） */
  const orderOn = () => !!pref.order || mem.pane === 'order';
  function openPane(id, focus) {
    if (mem.pane !== id) { mem.pane = id; V.sel = null; stopPlay(); redrawPad(); syncPad(); }
    if (focus) V.tabs.querySelector(`[data-pane=${id}]`).focus();
  }
  /** 切り替えのタブ：左右の矢印・Home・End で動かす（W3C APG「Tabs Pattern」） */
  function tabKey(e) {
    const at = PANES.findIndex(([id]) => id === mem.pane);
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: PANES.length - 1 }[e.key];
    if (to == null || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    openPane(PANES[(to + PANES.length) % PANES.length][0], true);
  }

  // ───── 描く ─────
  function drawPart() {
    const toolBtn = (id, label, ic, title) => h('button', {
      type: 'button', class: 'sg-tool sg-up', 'data-tool': id, title: title || label,
      onclick: () => { V.tool = id; V.sel = null; stopPlay(); redrawPad(); syncPad(); },
    }, icon(ic, 18), h('span', null, label));
    const widths = h('div', { class: 'sg-widths', role: 'group', 'aria-label': '線の太さ' }, GLYPH_W.map(([w, label], i) => h('button', {
      type: 'button', class: 'sg-width sg-up' + (mem.gw === i ? ' active' : ''), 'aria-pressed': mem.gw === i ? 'true' : 'false', title: '線の太さ：' + label, 'aria-label': '線の太さ：' + label,
      onclick: (ev) => { mem.gw = i; if (V.sel) editSel((s) => Object.assign({}, s, { w })); ev.currentTarget.parentNode.querySelectorAll('.sg-width').forEach((b, j) => { b.classList.toggle('active', j === i); b.setAttribute('aria-pressed', j === i ? 'true' : 'false'); }); },
    }, h('span', { class: 'sg-dotbox' }, h('span', { class: 'sg-dot', style: { width: Math.round(w / 6) + 'px', height: Math.round(w / 6) + 'px' } })), h('span', null, label))));
    V.tools = h('div', { class: 'sg-row sg-tools' },
      h('div', { class: 'sg-toolgroup', role: 'group', 'aria-label': '道具' }, toolBtn('pen', 'ペン', 'pen'), toolBtn('eraser', '消しゴム', 'eraser'), toolBtn('select', '選ぶ', 'cursor', '線を選ぶ（押した線を、動かしたり直したりします）')),
      widths);
    const opt = (cls, label, title, on, set) => {
      const b = h('button', { type: 'button', class: 'sg-width sg-opt ' + cls, title, onclick: () => { set(!on()); show(); } }, label);
      const show = () => { b.classList.toggle('active', on()); b.setAttribute('aria-pressed', on() ? 'true' : 'false'); };
      show();
      return b;
    };
    V.drawOpts = h('div', { class: 'sg-row sg-opts' },
      opt('sg-mirror', '左右対称', '真ん中の線で折り返して、左右に同じ線を描きます', () => mem.mirror, (v) => { mem.mirror = v; drawGuide(); }),
      opt('sg-grid', '補助線', '描く所に十字とななめの線を出します', () => mem.guide, (v) => { mem.guide = v; drawGuide(); }),
      opt('sg-auto', '描くたびに整える', '1本描くごとに、その線を整えます', () => !!pref.auto, (v) => { pref.auto = v; savePref(); }),
      h('button', { type: 'button', class: 'sg-width sg-opt sg-wipe', onclick: () => {
        const gg = curGlyph();
        if (!gg.strokes.length) return;
        pushUndo(V.snapshot());
        gg.strokes = [];
        touch();
        V.refresh();
        toast('線を全部消しました', null, { label: '元に戻す', onClick: undo });
      } }, '全部消す'));
    V.selBox = h('div', { class: 'sg-row sg-selbox', role: 'group', 'aria-label': '選んだ線を直す' },
      btn('まっすぐに', { small: true, class: 'sg-sel-line', title: '角と角の間をまっすぐな線にします', onClick: () => editSel((s) => TD.fix(s, 'line'), true) }),
      btn('なめらかに', { small: true, class: 'sg-sel-curve', title: '曲がった線のがたつきを取ります', onClick: () => editSel((s) => TD.fix(s, 'curve'), true) }),
      btn('向きを逆に', { small: true, class: 'sg-sel-flip', title: '書き順の始めと終わりを入れかえます', onClick: () => { editSel((s) => Object.assign({}, s, { d: TD.flip(s.d) })); if (!orderOn()) toast('書く向きを逆にしました'); } }),
      btn('消す', { small: true, class: 'sg-sel-del', title: 'この線だけを消します', onClick: () => editSel(() => null) }));
    return h('div', { class: 'sg-pane sg-draw' }, V.tools, h('div', { class: 'sg-swap' }, V.drawOpts, V.selBox));
  }

  // ───── 整える ─────
  function tidyPart() {
    V.levels = h('div', { class: 'sg-levels', role: 'group', 'aria-label': '整える強さ' });
    [[-1, '元のまま'], ...TD.LEVELS.map((l, i) => [i, l.label])].forEach(([lv, label]) => V.levels.appendChild(h('button', { type: 'button', class: 'sg-width', 'data-level': String(lv), onclick: () => tidyTo(lv) }, label)));
    return h('div', { class: 'sg-pane sg-tidy' },
      h('div', { class: 'sg-row' },
        btn('きれいに整える', { icon: 'sparkles', small: true, primary: true, class: 'sg-tidy-go', title: '手ぶれを取り、まっすぐな線・丸・角・つなぎ目を整えます', onClick: tidyGo }),
        btn('まん中に置く', { icon: 'marker', small: true, class: 'sg-center', title: '大きさはそのままで、文字を枠のまん中に動かします', onClick: centerGo })),
      V.levels);
  }
  const noInk = () => { const g = curGlyph(); if (g && g.strokes.length) return false; toast('先に枠の中に文字を描いてください'); return true; };
  function tidyGo() {
    if (V.tidy && V.tidy.level >= 0 && V.tidy.after === V.snapshot()) { stopPlay(); toast('もう整っています。もっと整えるときは「強め」を選んでください'); return; }
    tidyTo(Math.max(0, pref.level));
  }
  /** 整える強さを選ぶ（-1 … 元のまま）。何度選び直しても、描いたままの線から整え直す */
  function tidyTo(lv) {
    if (noInk()) return;
    stopPlay();
    V.sel = null;
    const keep = () => { if (lv >= 0) { pref.level = lv; savePref(); } };
    if (!V.tidy) {
      if (lv < 0) return; // まだ整えていない
      const before = V.snapshot();
      if (JSON.stringify(TD.tidy(JSON.parse(before), { level: lv })) === before) { keep(); toast('もう整っています'); return; }
      pushUndo(before);
      V.tidy = { before, level: -1, after: before };
    }
    const t = V.tidy;
    if (t.level === lv) return;
    const g = curGlyph();
    const from = g.strokes;
    const src = JSON.parse(t.before);
    g.strokes = lv < 0 ? src : TD.tidy(src, { level: lv });
    t.level = lv;
    t.after = V.snapshot();
    keep();
    touch();
    redrawPad();
    morph(from, g.strokes);
    renderGallery();
    renderWord();
    syncPad();
  }
  function centerGo() {
    if (noInk()) return;
    stopPlay();
    const g = curGlyph();
    const from = g.strokes;
    const to = TD.center(from);
    if (to === from) { toast('もうまん中にあります'); return; }
    pushUndo(V.snapshot());
    g.strokes = to;
    V.sel = null;
    touch();
    redrawPad();
    morph(from, to);
    renderGallery();
    renderWord();
    syncPad();
  }
  /** 線が、前の形から今の形へ、すっと動く（どこが変わったかが分かるように）。動きを減らす設定のときは、しない */
  function morph(from, to) {
    if (calm() || !V.pad || from.length !== to.length) return;
    const at = (d, n) => { const p = []; for (let i = 0; i < d.length; i += 2) p.push([d[i], d[i + 1]]); if (p.length === 1) return Array.from({ length: n }, () => p[0]); let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); const q = TD.resample(p, Math.max(0.01, L / (n - 1))); while (q.length < n) q.push(q[q.length - 1]); return q.slice(0, n); };
    const N = 48;
    const pairs = to.map((s, i) => (JSON.stringify(s.d) === JSON.stringify(from[i].d) ? null : [at(from[i].d, N), at(s.d, N)]));
    if (!pairs.some(Boolean)) return;
    const token = (V.morph = {});
    const t0 = performance.now();
    const step = (now) => {
      if (!V || V.morph !== token || !V.pad.isConnected) return;
      const t = Math.min(1, (now - t0) / 240);
      const e = 1 - (1 - t) ** 3;
      if (t >= 1) { V.morph = null; redrawPad(); return; }
      while (V.padInk.firstChild) V.padInk.removeChild(V.padInk.firstChild);
      strokesInto(V.padInk, to.map((s, i) => (pairs[i] ? Object.assign({}, s, { d: [].concat(...pairs[i][0].map((p, k) => [p[0] + (pairs[i][1][k][0] - p[0]) * e, p[1] + (pairs[i][1][k][1] - p[1]) * e])) }) : s)));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ───── 線を選ぶ（1本ずつ、動かす・直す） ─────
  /** 押した所の線。重なっていれば、あとから描いた（上にある）線 */
  function hitAt(x, y, tol) {
    const list = TD.kaku(curGlyph().strokes);
    for (let i = list.length - 1; i >= 0; i--) if (SG.hitStroke({ w: list[i].w, d: list[i].d }, x, y, tol)) return { k: i, i: list[i].i, c: list[i].c };
    return null;
  }
  function selDown(x, y, tol) {
    const g = curGlyph();
    const now = V.sel && g.strokes[V.sel.i] && SG.hitStroke(g.strokes[V.sel.i], x, y, tol) ? hitAt(x, y, tol) : null;
    const hit = now && now.i === V.sel.i ? now : hitAt(x, y, tol);
    V.sel = hit ? { i: hit.i } : null;
    V.drag = hit ? { x, y, c: hit.c, before: V.snapshot(), src: g.strokes[hit.i], moved: false } : null;
    redrawPad();
    syncPad();
  }
  function selMove(x, y) {
    const m = V.drag;
    if (!m) return;
    let dx = (x - m.x) * (m.c && m.src.mir ? -1 : 1);
    let dy = y - m.y;
    if (!m.moved && Math.hypot(dx, dy) < 14) return;
    m.moved = true;
    // 枠の外へ出しきらない（まん中が、枠の中に残る）
    const b = TD.bounds([{ w: 0, d: m.src.d }]);
    const cx = (b.x0 + b.x1) / 2;
    const cy = (b.y0 + b.y1) / 2;
    dx = Math.max(-cx, Math.min(1000 - cx, dx));
    dy = Math.max(-cy, Math.min(1000 - cy, dy));
    curGlyph().strokes[V.sel.i] = TD.shift(m.src, dx, dy);
    redrawPad();
  }
  function selUp(x, y, off) {
    const m = V.drag;
    V.drag = null;
    if (!m || !m.moved) return;
    if (off) { V.restore(m.before); redrawPad(); return; }
    pushUndo(m.before);
    touch();
    renderGallery();
    renderWord();
    syncPad();
  }
  /** 選んだ線を直す（fn が新しい線を返す。null なら消す） */
  function editSel(fn, done) {
    const g = curGlyph();
    if (!V.sel || !g.strokes[V.sel.i]) return;
    const before = V.snapshot();
    const from = g.strokes.slice();
    const next = fn(g.strokes[V.sel.i]);
    if (next === null) { g.strokes.splice(V.sel.i, 1); V.sel = null; } else g.strokes[V.sel.i] = next;
    if (V.snapshot() === before) { if (done) toast('この線はもう変わりません'); return; }
    pushUndo(before);
    touch();
    redrawPad();
    if (next) morph(from, g.strokes);
    renderGallery();
    renderWord();
    syncPad();
  }
  function selKey(e) {
    if (mem.mode !== 'glyph' || !V.sel || V.picks || mem.pane !== 'draw') return;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); editSel(() => null); return; }
    if (e.key === 'Escape') { V.sel = null; redrawPad(); syncPad(); return; }
    const to = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!to || (e.target && e.target.closest && e.target.closest('[role=tab], [role=tablist]'))) return;
    e.preventDefault();
    const n = e.shiftKey ? 25 : 5;
    editSel((s) => TD.shift(s, to[0] * n, to[1] * n));
  }
  // ───── 書き順 ─────
  function orderPart() {
    V.playBtn = h('button', { type: 'button', class: 'btn btn-small sg-order-play', onclick: () => { if (V.play) stopPlay(); else play(); } });
    V.orderBtn = h('button', { type: 'button', class: 'sg-width sg-opt sg-order-num', title: '「描く」「整える」を開いている間も、番号と矢印を出しておきます', onclick: () => { pref.order = !pref.order; savePref(); syncPad(); } }, '描くときも番号を出す');
    return h('div', { class: 'sg-pane sg-order' },
      h('div', { class: 'sg-row' }, V.playBtn, btn('順番を決め直す', { icon: 'pen', small: true, class: 'sg-order-set', onClick: pickStart })),
      h('div', { class: 'sg-row' }, btn('書き順の図', { icon: 'image', small: true, class: 'sg-order-out', title: '1画ずつの図を、画像（PNG）で書き出します', onClick: exportOrder }), V.orderBtn));
  }
  function exportOrder() {
    if (noInk()) return;
    const g = curGlyph();
    const svgText = TD.orderSvg(g);
    const m = /width="([\d.]+)" height="([\d.]+)"/.exec(svgText);
    // 小さな図でも字がくっきり読めるように、倍の大きさで書き出す（大きすぎる図は、そのままの大きさ）
    const k = +m[1] * +m[2] > 6e6 ? 1 : 2;
    svgToPng(svgText, Math.round(+m[1] * k), Math.round(+m[2] * k), `${fileBase()}_書き順_${UI.safeFilename(g.ch || '読みなし')}.png`);
  }
  /** 番号と矢印を、線に重ねる */
  function drawOrder(list, target) {
    list.forEach((q) => {
      const a = TD.arrowOf(q);
      if (!a) return;
      target.append(svg('path', { class: 'sg-arrow', d: SG.strokeD(a.line) }), svg('path', { class: 'sg-arrow', d: `M${a.head.map((p) => p.join(' ')).join('L')}` }));
    });
    TD.numberAt(list, 66).forEach((m) => target.appendChild(svg('text', { class: 'sg-num', x: m.x, y: m.y, text: String(m.n) })));
  }
  /** 書き順を動かして見せる：全体をうすく出しておき、1画ずつ、書く向きに色の付いた線がのびる */
  function play() {
    if (noInk()) return;
    stopPlay();
    V.sel = null;
    V.morph = null;
    const g = curGlyph();
    const list = TD.kaku(g.strokes);
    const nums = TD.numberAt(list, 66);
    const paths = list.map((q) => svg('path', { d: SG.strokeD(q.d), 'stroke-width': q.w, pathLength: 1, class: 'sg-now', visibility: 'hidden' }));
    const labels = nums.map((m) => svg('text', { class: 'sg-num', x: m.x, y: m.y, text: String(m.n), visibility: 'hidden' }));
    const tip = svg('circle', { class: 'sg-tip', r: 9, visibility: 'hidden' });
    while (V.padPlay.firstChild) V.padPlay.removeChild(V.padPlay.firstChild);
    paths.concat(labels, tip).forEach((x) => V.padPlay.appendChild(x));
    V.pad.classList.add('playing');
    const still = calm();
    const p = (V.play = { k: -1, t0: 0, raf: 0 });
    const begin = (k, now) => {
      p.k = k;
      p.t0 = now;
      if (k > 0) { paths[k - 1].setAttribute('class', 'sg-done'); paths[k - 1].removeAttribute('stroke-dasharray'); }
      if (k >= list.length) { tip.setAttribute('visibility', 'hidden'); return; }
      paths[k].setAttribute('visibility', 'visible');
      labels[k].setAttribute('visibility', 'visible');
      p.len = paths[k].getTotalLength();
      p.ms = TD.timeOf(list[k]);
      tip.setAttribute('r', String(Math.max(7, list[k].w * 0.2)));
    };
    const frame = (now) => {
      if (V.play !== p) return;
      if (!V.pad.isConnected) { stopPlay(); return; }
      if (p.k < 0) begin(0, now);
      const t = now - p.t0;
      if (p.k >= list.length) { if (t > 1100) stopPlay(); else p.raf = requestAnimationFrame(frame); return; }
      const e = still ? 1 : Math.min(1, t / p.ms);
      if (e < 1) paths[p.k].setAttribute('stroke-dasharray', `${e.toFixed(4)} 3`); else paths[p.k].removeAttribute('stroke-dasharray');
      const at = paths[p.k].getPointAtLength(p.len * e);
      tip.setAttribute('cx', at.x.toFixed(1));
      tip.setAttribute('cy', at.y.toFixed(1));
      tip.setAttribute('visibility', still ? 'hidden' : 'visible');
      if (t > p.ms + TD.PAUSE) begin(p.k + 1, now);
      p.raf = requestAnimationFrame(frame);
    };
    p.raf = requestAnimationFrame(frame);
    redrawPad();
    syncPad();
  }
  function stopPlay() {
    if (!V || !V.play) return;
    cancelAnimationFrame(V.play.raf);
    V.play = null;
    if (V.padPlay) while (V.padPlay.firstChild) V.padPlay.removeChild(V.padPlay.firstChild);
    if (V.pad) { V.pad.classList.remove('playing'); if (V.pad.isConnected) { redrawPad(); syncPad(); } }
  }

  // 書く順番を決め直す：1番目から順に線を押す（なぞると、なぞった向きになる）
  function pickStart() {
    if (noInk()) return;
    stopPlay();
    V.sel = null;
    V.picks = [];
    redrawPad();
    syncPad();
  }
  function pickEnd(save) {
    const g = curGlyph();
    const picks = V.picks || [];
    V.picks = null;
    if (save && picks.length) {
      const next = TD.reorder(g.strokes, picks);
      if (next.length > SG.LIMITS.strokes) toast(`左右対称の線を1本ずつに分けると、${SG.LIMITS.strokes}本をこえるため、順番を変えられません`, 'error');
      else {
        const before = V.snapshot();
        g.strokes = next;
        if (V.snapshot() !== before) {
          pushUndo(before);
          touch();
          toast('書き順を決めました', null, { label: '元に戻す', onClick: undo });
        }
      }
    }
    redrawPad();
    renderGallery();
    renderWord();
    syncPad();
  }
  function pickDown(x, y, tol) {
    const list = TD.kaku(curGlyph().strokes);
    // まだ選んでいない線を先に見る（重なっている所でも、次の線を選べる）
    let k = -1;
    for (let i = list.length - 1; i >= 0; i--) if (!V.picks.some((p) => p.k === i) && SG.hitStroke({ w: list[i].w, d: list[i].d }, x, y, tol)) { k = i; break; }
    if (k < 0) return;
    V.picks.push({ k, back: false });
    V.drag = { x, y, k, d: list[k].d };
    redrawPad();
    syncPad();
  }
  function pickMove(x, y) {
    const m = V.drag;
    if (!m || Math.hypot(x - m.x, y - m.y) < 70) return;
    // なぞった向き：押した所と今の所が、線の始めから数えてどのくらいの所かを比べる
    const pos = (px, py) => { let best = Infinity; let at = 0; let run = 0; for (let i = 0; i + 3 < m.d.length; i += 2) { const dx = m.d[i + 2] - m.d[i]; const dy = m.d[i + 3] - m.d[i + 1]; const l = Math.hypot(dx, dy) || 1; const t = Math.max(0, Math.min(1, ((px - m.d[i]) * dx + (py - m.d[i + 1]) * dy) / (l * l))); const e = Math.hypot(px - m.d[i] - dx * t, py - m.d[i + 1] - dy * t); if (e < best) { best = e; at = run + l * t; } run += l; } return at; };
    const go = pos(x, y) - pos(m.x, m.y);
    if (Math.abs(go) < 30) return;
    const last = V.picks[V.picks.length - 1];
    if (last && last.k === m.k && last.back !== go < 0) { last.back = go < 0; redrawPad(); }
  }
  function pickUp() { V.drag = null; }
  function drawPickBox() {
    const on = !!V.picks;
    V.pickBox.classList.toggle('off', !on);
    if (!on) return;
    clear(V.pickBox);
    const n = TD.kaku(curGlyph().strokes).length;
    const k = V.picks.length;
    V.pickBox.append(
      h('p', { class: 'sg-pick-title', 'aria-live': 'polite' }, k < n ? `${k + 1}番目に書く線を押してください（${k}／${n}）` : `全部の順番が決まりました（${n}画）`),
      h('div', { class: 'sg-row' },
        btn('これで決める', { icon: 'check', small: true, primary: true, class: 'sg-pick-ok', disabled: !k, onClick: () => pickEnd(true) }),
        btn('1つ戻る', { icon: 'undo', small: true, class: 'sg-pick-back', disabled: !k, onClick: () => { V.picks.pop(); redrawPad(); syncPad(); } }),
        btn('やめる', { small: true, class: 'sg-pick-no', onClick: () => pickEnd(false) })),
      h('p', { class: 'muted small' }, '線をなぞると、なぞった向きになります。選ばなかった線は、今の順のまま、後ろに続きます。'));
  }

  /** 道具・整える・書き順のボタンの見た目を、今の様子に合わせる */
  function syncPad() {
    if (!V || !V.kit || mem.mode !== 'glyph') return;
    const press = (b, on) => { b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); };
    const g = curGlyph();
    const list = g ? TD.kaku(g.strokes) : [];
    V.pad.classList.toggle('selecting', toolNow() === 'select' || !!V.picks);
    V.main.classList.toggle('off', !!V.picks);
    V.tabs.querySelectorAll('[role=tab]').forEach((b) => { const on = b.dataset.pane === mem.pane; b.classList.toggle('active', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; });
    for (const id in V.panes) V.panes[id].classList.toggle('off', id !== mem.pane);
    // 描く
    V.tools.querySelectorAll('[data-tool]').forEach((b) => press(b, b.dataset.tool === V.tool));
    const sel = V.tool === 'select';
    V.drawOpts.classList.toggle('off', sel);
    V.selBox.classList.toggle('off', !sel);
    V.selBox.querySelectorAll('button').forEach((b) => { b.disabled = !V.sel; });
    // 整える
    const lv = V.tidy ? V.tidy.level : -1;
    V.levels.querySelectorAll('[data-level]').forEach((b) => press(b, +b.dataset.level === lv));
    // 書き順
    press(V.orderBtn, !!pref.order);
    clear(V.playBtn);
    V.playBtn.append(icon(V.play ? 'stop' : 'play', 16), h('span', null, V.play ? '止める' : '動かして見る'));
    // いちばん下の1行：今、何ができるか
    const none = !list.length;
    const nums = V.sel ? list.map((q, k) => (q.i === V.sel.i ? k + 1 : 0)).filter(Boolean) : [];
    const say = mem.pane === 'tidy' ? (none ? '先に枠の中に文字を描いてください。' : V.tidy ? 'いちばん合うものを選んでください。「元のまま」で、描いた線に戻ります。' : '手ぶれを取り、まっすぐな線・丸・角・つなぎ目を整えます。')
      : mem.pane === 'order' ? (none ? '先に枠の中に文字を描いてください。' : `${list.length}画です。描いた順が、そのまま書き順になります。`)
        : sel ? (none ? 'まだ線がありません。「ペン」で描いてください。' : V.sel ? `選んだ線（${nums.join('・')}画目）を直せます。押したまま動かすと、場所を変えられます。` : '直したい線を押してください。押したまま動かすと、場所を変えられます。')
          : V.tool === 'eraser' ? '消したい線を押すと、その線が消えます。' : none ? '枠の中をなぞると、線が描けます。' : '描いた線は「整える」できれいにできます。';
    if (V.help.textContent !== say) V.help.textContent = say;
    drawPickBox();
  }

  function drawGuide() {
    if (!V.padGuide) return;
    while (V.padGuide.firstChild) V.padGuide.removeChild(V.padGuide.firstChild);
    V.padGuide.appendChild(svg('rect', { x: 60, y: 60, width: 880, height: 880, rx: 24, class: 'sg-guide-box' }));
    if (mem.guide) {
      // 米字の補助線（十字と対角線）
      [[500, 60, 500, 940], [60, 500, 940, 500], [60, 60, 940, 940], [940, 60, 60, 940]].forEach(([a, b, c, d]) => V.padGuide.appendChild(svg('line', { x1: a, y1: b, x2: c, y2: d, class: 'sg-guide-line' })));
    }
    if (mem.mirror) V.padGuide.appendChild(svg('line', { x1: 500, y1: 30, x2: 500, y2: 970, class: 'sg-guide-mirror' }));
  }
  function redrawPad() {
    if (!V.padInk) return;
    const g = curGlyph();
    V.morph = null;
    [V.padInk, V.padOver].forEach((x) => { while (x && x.firstChild) x.removeChild(x.firstChild); });
    if (!g) return;
    strokesInto(V.padInk, g.strokes);
    if (!V.padOver) return;
    const faint = !!(V.play || V.picks || orderOn());
    V.padInk.classList.toggle('faint', faint);
    if (V.play) return;
    if (V.picks) {
      const all = TD.kaku(g.strokes);
      const list = V.picks.map((p) => Object.assign({}, all[p.k], p.back ? { d: TD.flip(all[p.k].d) } : null));
      list.forEach((q) => V.padOver.appendChild(svg('path', { class: 'sg-picked', d: SG.strokeD(q.d), 'stroke-width': q.w })));
      drawOrder(list, V.padOver);
      return;
    }
    if (V.sel && g.strokes[V.sel.i]) SG.strokeCopies(g.strokes[V.sel.i]).forEach((d) => V.padOver.append(svg('path', { class: 'sg-sel-halo', d: SG.strokeD(d), 'stroke-width': g.strokes[V.sel.i].w + 34 }), svg('path', { class: 'sg-sel-ink', d: SG.strokeD(d), 'stroke-width': g.strokes[V.sel.i].w })));
    if (orderOn()) drawOrder(TD.kaku(g.strokes), V.padOver);
  }

  function glyphFields(g, focusReading) {
    const p = P();
    const dup = h('p', { class: 'field-hint sg-dup', hidden: true });
    const showDup = () => {
      const k = SG.key(g.ch);
      const other = k ? p.glyphs.find((x) => x !== g && SG.key(x.ch) === k) : null;
      dup.hidden = !other;
      dup.textContent = other ? `「${g.ch}」は別の文字にも付いています。言葉を書くときは、一覧で先にある方を使います。` : '';
    };
    const reading = h('input', {
      class: 'input sg-reading', type: 'text', value: g.ch, maxlength: 12, placeholder: '例：ア ／ 火 ／ ファイア', 'aria-label': '読み',
      oninput: (e) => { g.ch = e.target.value.replace(/[\r\n]/g, '').slice(0, 12); touch(); showDup(); renderGallery(); renderWord(); },
    });
    showDup();
    const box = h('div', { class: 'sg-fields' },
      UI.field('読み', reading, 'ふつうの字で打った言葉のうち、この読みの所をこの文字で書きます（ひらがな・カタカナは同じに見ます）'),
      dup,
      UI.field('意味', h('input', { class: 'input', type: 'text', value: g.name, maxlength: 60, placeholder: '例：炎・はじまり', oninput: (e) => { g.name = e.target.value.slice(0, 60); touch(); } })),
      UI.field('メモ', h('textarea', { class: 'input', rows: 2, value: g.note, placeholder: '成り立ち・使われ方など', oninput: (e) => { g.note = e.target.value.slice(0, 1000); touch(); } })),
      h('div', { class: 'row wrap' },
        btn('この文字を書き出す', { icon: 'image', small: true, ghost: true, onClick: () => {
          if (!g.strokes.length) { toast('まだ線がありません'); return; }
          svgToPng(SG.glyphSvg(g, { size: 1000, bg: '#fffdf8' }), 1000, 1000, `${fileBase()}_文字_${UI.safeFilename(g.ch || '読みなし')}.png`);
        } }),
        btn('この文字を削除', { icon: 'trash', small: true, ghost: true, class: 'sg-del', onClick: async () => {
          if (!(await UI.confirm(`文字「${g.ch || '読みなし'}」を削除します。`, { danger: true, okLabel: '削除' }))) return;
          const i = p.glyphs.indexOf(g);
          if (i < 0) return;
          p.glyphs.splice(i, 1);
          mem.glyph = (p.glyphs[i] || p.glyphs[i - 1] || {}).id || null;
          touch();
          resetUndo();
          glyphMode();
          toast('文字を削除しました', null, { label: '元に戻す', onClick: () => {
            if (P() !== p || p.glyphs.includes(g)) return; // ほかの作品に移ったあとは戻さない
            p.glyphs.splice(Math.min(i, p.glyphs.length), 0, g);
            mem.glyph = g.id;
            touch();
            if (V && V.root && V.root.isConnected && mem.mode === 'glyph') { resetUndo(); glyphMode(); }
          } });
        } })));
    // マウスで使うときだけ、読みの欄に字を打てるようにしておく（スマートフォンではキーボードが描く所を隠すので、しない）
    if (focusReading && window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) setTimeout(() => reading.focus(), 30);
    return box;
  }

  function buildWord() {
    clear(V.wordBox);
    const input = h('input', {
      class: 'input sg-word-input', type: 'text', value: mem.word, maxlength: 60, placeholder: '例：魔法の名前・地名・合言葉', 'aria-label': '造語の文字で書く言葉',
      oninput: (e) => { mem.word = e.target.value; renderWord(); },
    });
    const dir = h('div', { class: 'sg-toolgroup', role: 'group', 'aria-label': '書く向き' }, [[false, '横書き'], [true, '縦書き']].map(([v, label]) => h('button', {
      type: 'button', class: 'sg-tool' + (mem.vertical === v ? ' active' : ''), 'aria-pressed': mem.vertical === v ? 'true' : 'false',
      onclick: () => { mem.vertical = v; buildWord(); },
    }, label)));
    const sizes = h('div', { class: 'sg-widths sg-word-size', role: 'group', 'aria-label': '文字の大きさ' }, h('span', { class: 'muted small' }, '大きさ'), WORD_SIZE.map(([, label], i) => h('button', {
      type: 'button', class: 'sg-width' + (pref.size === i ? ' active' : ''), 'aria-pressed': pref.size === i ? 'true' : 'false', title: '文字の大きさ：' + label,
      onclick: (ev) => { pref.size = i; savePref(); ev.currentTarget.parentNode.querySelectorAll('.sg-width').forEach((b, j) => { b.classList.toggle('active', j === i); b.setAttribute('aria-pressed', j === i ? 'true' : 'false'); }); renderWord(); },
    }, label)));
    V.wordView = h('div', { class: 'sg-word-view' + (mem.vertical ? ' vertical' : '') });
    V.wordNote = h('p', { class: 'muted small' });
    V.wordBox.append(
      h('h3', null, '言葉を書いてみる'),
      h('p', { class: 'muted small' }, '読みを付けた文字で、言葉を書きます。まだ文字がない字は、うすいふつうの字で出します。'),
      input, h('div', { class: 'row wrap sg-word-opts' }, dir, sizes), V.wordView, V.wordNote,
      h('div', { class: 'row wrap' },
        btn('PNG', { icon: 'image', small: true, title: '画像として書き出す', onClick: () => exportWord('png') }),
        btn('SVG', { icon: 'download', small: true, ghost: true, title: '線の絵（拡大しても粗くならない）として書き出す', onClick: () => exportWord('svg') })));
    renderWord();
  }
  function renderWord() {
    if (!V.wordView) return;
    clear(V.wordView);
    const text = mem.word || '';
    if (!text.trim()) { V.wordNote.textContent = ''; V.wordView.appendChild(h('span', { class: 'muted small' }, '上の欄に言葉を打つと、ここに出ます。')); return; }
    const px = (WORD_SIZE[pref.size] || WORD_SIZE[1])[0];
    const pad = 12;
    // 横書きは枠の幅で、縦書きは10文字ほどの高さで折り返す（横にも縦にも、動かさずに全部見える）
    const room = Math.max(120, (V.wordView.clientWidth || 300) - 22);
    const max = mem.vertical ? Math.max(4, Math.floor(360 / (px * 1.08))) : Math.max(2, Math.floor((room / px - pad / 50 + 0.08) / 1.08));
    const L = SG.wordLayout(text, P().glyphs, { vertical: mem.vertical, cell: 100, max });
    const s = svg('svg', { viewBox: `${-pad} ${-pad} ${L.width + pad * 2} ${L.height + pad * 2}`, class: 'sg-word-svg', role: 'img', 'aria-label': text });
    s.setAttribute('width', (((L.width + pad * 2) * px) / 100).toFixed(1));
    s.setAttribute('height', (((L.height + pad * 2) * px) / 100).toFixed(1));
    s.appendChild(primsInto(lineGroup('currentColor'), L.prims, 'currentColor', '#a39a8e'));
    V.wordView.appendChild(s);
    const miss = SG.missingChars(text, P().glyphs);
    V.wordNote.textContent = miss.length ? `まだ文字がない字：${miss.slice(0, 20).join('・')}${miss.length > 20 ? ' ほか' : ''}` : 'すべて造語の文字で書けています。';
  }
  function exportWord(kind) {
    const text = (mem.word || '').trim();
    if (!text) { toast('先に言葉を打ってください'); return; }
    const opts = { vertical: mem.vertical, cell: 160, bg: '#fffdf8', scale: 1 };
    const svgText = SG.wordSvg(text, P().glyphs, opts);
    const name = `${fileBase()}_${UI.safeFilename(text).slice(0, 20)}`;
    if (kind === 'svg') { UI.download(name + '.svg', SG.wordSvg(text, P().glyphs, Object.assign({}, opts, { bg: '' })), 'image/svg+xml'); toast('SVG を書き出しました'); return; }
    const m = /width="([\d.]+)" height="([\d.]+)"/.exec(svgText);
    svgToPng(svgText, Math.round(+m[1]), Math.round(+m[2]), name + '.png');
  }
  function exportChart() {
    const svgText = SG.chartSvg(P().glyphs, { title: P().title + '　文字表' });
    const m = /width="([\d.]+)" height="([\d.]+)"/.exec(svgText);
    svgToPng(svgText, Math.round(+m[1]), Math.round(+m[2]), `${fileBase()}_文字表.png`);
  }

  // ════════ 魔法陣 ════════
  function curCircle() {
    const list = P().circles;
    return list.find((c) => c.id === mem.circle) || list[0] || null;
  }

  function circleMode() {
    clear(V.body);
    const p = P();
    const c = curCircle();
    if (c) mem.circle = c.id;
    V.snapshot = () => { const x = curCircle(); return JSON.stringify(x ? { ink: x.ink, layers: x.layers, theory: x.theory, manual: !!x.manual, rot: x.rot } : {}); };
    V.restore = (s) => { const x = curCircle(); if (!x) return; const o = JSON.parse(s); x.ink = o.ink; x.layers = o.layers; x.theory = o.theory; x.rot = o.rot; if (o.manual) x.manual = true; else delete x.manual; };
    V.refresh = () => circleMode();

    const list = h('div', { class: 'sc-circles', role: 'list', 'aria-label': '魔法陣の一覧' });
    p.circles.forEach((x) => list.appendChild(h('button', {
      type: 'button', role: 'listitem', class: 'sc-chip' + (c && x.id === c.id ? ' active' : ''), 'aria-current': c && x.id === c.id ? 'true' : null,
      onclick: () => { if (c && x.id === c.id) return; mem.circle = x.id; resetUndo(); circleMode(); },
    }, circleThumb(x, 34), h('span', null, x.name || '名前なし'))));
    list.appendChild(btn('新しい魔法陣', { icon: 'plus', small: true, primary: !p.circles.length, class: 'sc-new', onClick: () => newCircleDialog() }));

    if (!c) {
      V.body.appendChild(h('div', { class: 'sc-empty-wrap' }, list, h('div', { class: 'empty big sg-empty' },
        icon('compass', 40),
        h('p', null, '設定の理論から、魔法陣を組み立てます。'),
        h('p', { class: 'muted small' }, '属性（元素）の数で点の円と対称の形が決まり、属性どうしの関係（となりへ巡る・ひとつ飛ばしを抑える・真向かいと対立する）が線になります。詠唱や守りの名は円の帯に、中心の語は真ん中に入ります。白紙から自由に描くこともできます。'),
        btn('魔法陣を作る', { icon: 'plus', primary: true, onClick: () => newCircleDialog() }))));
      return;
    }

    // 描く所
    V.stage = svg('svg', { class: 'sc-svg' + (V.ink ? ' drawing' : '') + (c.bg === 'none' ? ' clear-bg' : ''), viewBox: '0 0 1000 1000', role: 'img', 'aria-label': '魔法陣「' + (c.name || '名前なし') + '」' });
    V.stageBody = svg('g');
    V.stageLive = lineGroup(SG.colorsOf(c).ink, 'sc-live');
    V.stage.append(V.stageBody, V.stageLive);
    redrawCircle();
    bindDraw({
      el: V.stage, live: V.stageLive,
      enabled: () => V.ink,
      get: () => curCircle().ink,
      width: () => INK_W[mem.cw][0],
      tool: () => V.tool,
      rep: () => (V.sym ? symCount() : 1),
      mir: () => !!V.mir,
      before: () => V.snapshot(),
      done: (before) => {
        const cc = curCircle();
        if (cc.ink.length > SG.LIMITS.ink) { cc.ink.splice(0, cc.ink.length - SG.LIMITS.ink); toast(`描き足す線は${SG.LIMITS.ink}本までです`); }
        pushUndo(before);
        touch();
        redrawCircle();
        updateChipThumb();
      },
      redraw: redrawCircle,
    });
    V.checks = h('div', { class: 'sc-checks', 'aria-live': 'polite' });
    renderChecks();
    const stageBox = h('div', { class: 'sc-stage' + (c.bg === 'night' ? ' night' : '') }, V.stage);
    const main = h('div', { class: 'sc-main' }, list, stageBox, inkTools(c), V.checks);
    const side = h('div', { class: 'sc-side' }, theoryPanel(c), basePanel(c), layersPanel(c), exportPanel(c));
    // スマートフォン：下の欄を直している間（魔法陣が画面の外のとき）は、右上に小さな見本を出す。押すと魔法陣へ戻る
    V.mini = h('button', { type: 'button', class: 'sc-mini', hidden: true, title: '魔法陣へ戻る', 'aria-label': '魔法陣へ戻る', onclick: () => stageBox.scrollIntoView({ behavior: 'smooth', block: 'start' }) });
    V.body.appendChild(h('div', { class: 'sc' }, main, side, V.mini));
    if (V.io) { V.io.disconnect(); V.io = null; }
    V.miniShown = false;
    if (typeof IntersectionObserver === 'function') {
      const mini = V.mini;
      const io = new IntersectionObserver((ents) => {
        if (!V || V.io !== io) return; // 描き直したあとの、前の見張りの知らせは使わない
        const ent = ents[ents.length - 1];
        V.miniShown = !ent.isIntersecting && ent.target.isConnected && NS.Shape.drawers() && ent.boundingClientRect.bottom < 0;
        mini.hidden = !V.miniShown;
        if (V.miniShown) renderMini();
      }, { threshold: 0 });
      io.observe(stageBox);
      V.io = io;
    }
    syncUndo();
  }
  function renderMini() {
    if (!V.mini || V.mini.hidden) return;
    const c = curCircle();
    clear(V.mini);
    if (c) V.mini.appendChild(circleThumb(c, 96));
  }

  function symCount() {
    const c = curCircle();
    const n = c.theory.elements.length;
    return Math.max(2, Math.min(24, V.symN || (n >= 2 ? n : 8)));
  }

  function redrawCircle() {
    if (!V.stageBody) return;
    const c = curCircle();
    while (V.stageBody.firstChild) V.stageBody.removeChild(V.stageBody.firstChild);
    drawCircle(V.stageBody, c);
    // 対称に描くときの目安（中心と分かれ目の線）
    if (V.ink && V.sym) {
      const n = symCount();
      const g = svg('g', { class: 'sc-symguide' });
      for (let i = 0; i < n; i++) {
        const a = (-90 + (i * 360) / n) * Math.PI / 180;
        g.appendChild(svg('line', { x1: 500, y1: 500, x2: (500 + 490 * Math.cos(a)).toFixed(1), y2: (500 + 490 * Math.sin(a)).toFixed(1) }));
      }
      V.stageBody.appendChild(g);
    }
    V.stageLive.setAttribute('stroke', SG.colorsOf(c).ink);
    if (V.inkClear) V.inkClear.disabled = !c.ink.length;
  }
  function updateChipThumb() {
    const c = curCircle();
    const chip = V.body.querySelector('.sc-chip.active');
    if (!chip || !c) return;
    const old = chip.querySelector('svg');
    if (old) old.replaceWith(circleThumb(c, 34));
  }
  /** 層や理論を変えたあと：描き直し・照らし合わせ・一覧の絵 */
  function changedCircle() {
    touch();
    redrawCircle();
    renderChecks();
    updateChipThumb();
    if (V.miniShown) renderMini();
  }

  function inkTools(c) {
    const toolBtn = (id, label, ic) => h('button', {
      type: 'button', class: 'sg-tool' + (V.tool === id ? ' active' : ''), 'aria-pressed': V.tool === id ? 'true' : 'false',
      onclick: () => { V.tool = id; V.inkBar.querySelectorAll('.sg-tool[data-tool]').forEach((b) => { const on = b.dataset.tool === id; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }); },
      dataset: { tool: id },
    }, icon(ic, 18), h('span', null, label));
    const drawToggle = h('button', {
      type: 'button', class: 'sg-tool sc-ink-toggle' + (V.ink ? ' active' : ''), 'aria-pressed': V.ink ? 'true' : 'false',
      onclick: () => { V.ink = !V.ink; circleMode(); },
    }, icon('brush', 18), h('span', null, V.ink ? '描き足しをやめる' : '上から描き足す'));
    V.inkBar = h('div', { class: 'sg-tools sc-tools' }, drawToggle);
    if (V.ink) {
      const n = symCount();
      V.inkBar.append(
        h('div', { class: 'sg-toolgroup', role: 'group', 'aria-label': '道具' }, toolBtn('pen', 'ペン', 'pen'), toolBtn('eraser', '消しゴム', 'eraser')),
        h('div', { class: 'sg-widths', role: 'group', 'aria-label': '線の太さ' }, INK_W.map(([w, label], i) => h('button', {
          type: 'button', class: 'sg-width' + (mem.cw === i ? ' active' : ''), 'aria-pressed': mem.cw === i ? 'true' : 'false', title: '線の太さ：' + label,
          onclick: (ev) => { mem.cw = i; ev.currentTarget.parentNode.querySelectorAll('.sg-width').forEach((b, j) => { b.classList.toggle('active', j === i); b.setAttribute('aria-pressed', j === i ? 'true' : 'false'); }); },
        }, h('span', { class: 'sg-dot', style: { width: Math.round(w / 1.6) + 'px', height: Math.round(w / 1.6) + 'px' } }), h('span', null, label)))),
        h('label', { class: 'check small sg-check' }, h('input', { type: 'checkbox', checked: !!V.sym, onchange: (e) => { V.sym = e.target.checked; redrawCircle(); } }), 'まわして対称に'),
        h('label', { class: 'small sg-symn' }, h('input', {
          class: 'input', type: 'number', min: 2, max: 24, value: n, 'aria-label': '対称の数', title: '対称の数（属性の数が初めの値）',
          onchange: (e) => { V.symN = Math.max(2, Math.min(24, Math.round(+e.target.value) || n)); e.target.value = V.symN; redrawCircle(); },
        }), 'つ'),
        h('label', { class: 'check small sg-check' }, h('input', { type: 'checkbox', checked: !!V.mir, onchange: (e) => { V.mir = e.target.checked; } }), '左右反転も'));
    }
    V.inkBar.append(h('div', { class: 'sg-toolgroup' },
      btn('', { icon: 'undo', small: true, title: '元に戻す（Ctrl+Z）', class: 'sg-undo', onClick: undo }),
      btn('', { icon: 'redo', small: true, title: 'やり直す（Ctrl+Y）', class: 'sg-redo', onClick: redo })));
    V.inkClear = null;
    if (V.ink) {
      V.inkClear = btn('描き足した線を全部消す', { icon: 'trash', small: true, ghost: true, class: 'sc-ink-clear', disabled: !c.ink.length, onClick: () => {
        if (!curCircle().ink.length) return;
        pushUndo(V.snapshot());
        curCircle().ink = [];
        changedCircle();
        toast('描き足した線を消しました', null, { label: '元に戻す', onClick: undo });
      } });
      V.inkBar.append(V.inkClear);
    }
    return V.inkBar;
  }

  function renderChecks() {
    if (!V.checks) return;
    const c = curCircle();
    clear(V.checks);
    const list = SG.check(c, P().glyphs, P());
    if (!list.length) {
      V.checks.appendChild(h('p', { class: 'sc-ok small' }, icon('check', 14), '理論・設定・造語の文字と食い違いはありません。'));
      return;
    }
    V.checks.appendChild(h('ul', { class: 'sc-check-list' }, list.map((x) => h('li', { class: 'sc-check ' + x.level }, icon(x.level === 'warn' ? 'alert' : 'info', 14), h('span', null, x.msg)))));
  }

  function section(key, title, ...children) {
    const d = h('details', { class: 'sc-sec', open: !!mem.open[key] }, h('summary', null, title), ...children);
    d.addEventListener('toggle', () => { mem.open[key] = d.open; });
    return d;
  }

  function basePanel(c) {
    const p = P();
    const terms = p.entries.filter((e) => e.type === 'term');
    const termSel = h('select', { class: 'input', 'aria-label': 'この陣が表す魔法（用語）', onchange: (e) => { c.term = e.target.value; changedCircle(); renderTermNote(); } },
      h('option', { value: '' }, '（結ばない）'), terms.map((t) => h('option', { value: t.id, selected: t.id === c.term }, t.name || '名前なし')));
    const termNote = h('div', { class: 'sc-term-note' });
    const renderTermNote = () => {
      clear(termNote);
      const t = p.entries.find((e) => e.id === c.term);
      if (!t) return;
      const desc = (t.fields.desc || '').trim();
      const rule = (t.fields.rule || '').trim();
      if (desc) termNote.appendChild(h('p', { class: 'small' }, h('strong', null, '説明：'), desc.slice(0, 200)));
      if (rule) termNote.appendChild(h('p', { class: 'small' }, h('strong', null, '制約・ルール：'), rule.slice(0, 200)));
      termNote.appendChild(btn('用語を開く', { icon: 'tag', small: true, ghost: true, onClick: () => NS.App.navigate('lore', { id: t.id }) }));
    };
    renderTermNote();
    const bgSel = h('select', { class: 'input', 'aria-label': '背景', onchange: (e) => { c.bg = e.target.value; touch(); circleMode(); } },
      [['paper', '紙（白地）'], ['night', '夜（暗い地）'], ['none', '透明（書き出し用）']].map(([v, l]) => h('option', { value: v, selected: c.bg === v }, l)));
    const color = h('input', { class: 'input sc-color', type: 'color', value: SG.colorsOf(c).ink, 'aria-label': '線の色', oninput: (e) => { c.color = e.target.value; changedCircle(); } });
    const rot = h('input', { type: 'range', min: -180, max: 180, step: 1, value: c.rot, 'aria-label': '全体の回転', oninput: (e) => { snap('rot'); c.rot = +e.target.value; rotOut.textContent = c.rot + '°'; changedCircle(); } });
    const rotOut = h('output', { class: 'sc-out' }, c.rot + '°');
    return section('base', '基本',
      UI.field('名前', h('input', { class: 'input', type: 'text', value: c.name, maxlength: 60, oninput: (e) => { c.name = e.target.value.slice(0, 60); touch(); const chip = V.body.querySelector('.sc-chip.active span'); if (chip) chip.textContent = c.name || '名前なし'; } })),
      UI.field('この陣が表す魔法（用語）', termSel, terms.length ? '結ぶと、用語の説明・制約と照らし合わせます。用語の項目からも、この陣を開けます。' : '設定資料の「用語・アイテム」に魔法を登録すると、ここで結べます。'),
      termNote,
      h('div', { class: 'sc-row2' }, UI.field('線の色', h('div', { class: 'row' }, color, btn('元の色', { small: true, ghost: true, onClick: () => { c.color = ''; color.value = SG.colorsOf(c).ink; changedCircle(); } }))), UI.field('背景', bgSel)),
      UI.field('全体の回転', h('div', { class: 'sc-range' }, rot, rotOut)),
      UI.field('メモ', h('textarea', { class: 'input', rows: 2, value: c.note, placeholder: 'この陣の働き・使う場面など', oninput: (e) => { c.note = e.target.value.slice(0, 2000); touch(); } })),
      h('div', { class: 'row wrap' },
        btn('複製', { icon: 'copy', small: true, ghost: true, onClick: () => {
          if (p.circles.length >= SG.LIMITS.circles) { toast(`魔法陣は${SG.LIMITS.circles}個までです`, 'error'); return; }
          const copy = JSON.parse(JSON.stringify(c));
          copy.id = UI.uid('mc');
          copy.name = (c.name || '魔法陣') + '（複製）';
          p.circles.splice(p.circles.indexOf(c) + 1, 0, copy);
          mem.circle = copy.id;
          touch();
          resetUndo();
          circleMode();
        } }),
        btn('この魔法陣を削除', { icon: 'trash', small: true, ghost: true, class: 'sg-del', onClick: async () => {
          if (!(await UI.confirm(`魔法陣「${c.name || '名前なし'}」を削除します。`, { danger: true, okLabel: '削除' }))) return;
          const i = p.circles.indexOf(c);
          if (i < 0) return;
          p.circles.splice(i, 1);
          mem.circle = (p.circles[i] || p.circles[i - 1] || {}).id || null;
          touch();
          resetUndo();
          circleMode();
          toast('魔法陣を削除しました', null, { label: '元に戻す', onClick: () => {
            if (P() !== p || p.circles.includes(c)) return; // ほかの作品に移ったあとは戻さない
            p.circles.splice(Math.min(i, p.circles.length), 0, c);
            mem.circle = c.id;
            touch();
            if (V && V.root && V.root.isConnected && mem.mode === 'circle') { resetUndo(); circleMode(); }
          } });
        } })));
  }

  const splitList = (v) => String(v || '').split(/[・、，,\/／\s　]+/).map((x) => x.trim()).filter(Boolean).slice(0, SG.LIMITS.labels).map((x) => x.slice(0, 24));

  function theoryPanel(c) {
    const th = c.theory;
    const p = P();
    // 変える前に snap(…) で写しを取ってから、変えて apply() する
    const apply = () => {
      if (!c.manual) c.layers = SG.fromTheory(th);
      changedCircle();
      if (!c.manual && V.layerBox) renderLayers(c);
    };
    const elInput = h('input', {
      class: 'input sc-elements', type: 'text', value: th.elements.join('・'), placeholder: '例：火・水・風・土', 'aria-label': '属性（元素）の並び',
      oninput: (e) => { snap('th-el'); th.elements = splitList(e.target.value); th.source = ''; apply(); },
    });
    const sources = SG.elementSources(p);
    const srcBox = h('div', { class: 'chips sc-sources' },
      sources.map((s) => h('button', { type: 'button', class: 'chip', title: s.label + 'から', onclick: () => {
        snap('src'); th.elements = s.names.slice(); th.source = s.from; elInput.value = th.elements.join('・'); apply(); toast(`${s.label}の${s.names.length}つを属性にしました`);
      } }, h('span', { class: 'muted' }, s.label + '：'), s.names.join('・'))),
      SG.PRESETS.map((pr) => h('button', { type: 'button', class: 'chip', title: pr.note, onclick: () => {
        snap('preset');
        Object.assign(th, SG.presetTheory(pr));
        if (!c.manual) c.layers = SG.fromTheory(th);
        touch();
        circleMode();
        toast(pr.note.length > 60 ? pr.label + 'で組み立てました' : pr.note);
      } }, pr.label)));
    const chk = (key, label, hint) => h('label', { class: 'check small sc-rel', title: hint || null }, h('input', { type: 'checkbox', checked: !!th[key], onchange: (e) => { snap('th-' + key); th[key] = e.target.checked; apply(); } }), h('span', null, label, hint ? h('span', { class: 'muted' }, '　' + hint) : null));
    const text = (key, label, ph, hint) => UI.field(label, h('input', { class: 'input', type: 'text', value: Array.isArray(th[key]) ? th[key].join('・') : th[key], maxlength: key === 'core' ? 24 : 400, placeholder: ph,
      oninput: (e) => { snap('th-' + key); th[key] = Array.isArray(th[key]) ? splitList(e.target.value) : e.target.value.replace(/[\r\n]+/g, ' ').slice(0, key === 'core' ? 24 : 400); apply(); } }), hint);
    const shapeSel = h('select', { class: 'input', 'aria-label': '中心の形', onchange: (e) => { snap('th-shape'); th.coreShape = e.target.value; apply(); } },
      [['none', 'なし'], ['circle', '円'], ['square', '四角（ソロモンの鍵の円の中心）'], ['tri', '三角'], ['hex', '六角'], ['star', '五芒星']].map(([v, l]) => h('option', { value: v, selected: th.coreShape === v }, l)));
    V.manualBox = h('div', { class: 'sc-manual-box' });
    renderManual(c);
    return section('theory', '理論（設定）から組み立てる',
      V.manualBox,
      UI.field('属性（元素）の並び', elInput, '「・」で区切ります。並びの順が「巡る」順です。数が点の円の数になります。'),
      sources.length ? null : h('p', { class: 'muted small' }, '設定資料の用語の分類を「属性」「元素」にするか、世界観メモに「火・水・風・土の四大元素」のように書くと、ここから読み込めます。'),
      srcBox,
      h('div', { class: 'sc-rels' },
        chk('flow', '巡る', 'となりへ順に力が流れる（外周の矢印）'),
        chk('curb', '抑える', 'ひとつ飛ばしの相手を抑える（星形の矢印・5つ以上）'),
        chk('oppose', '対立', '真向かいどうしが打ち消し合う（点線・偶数のとき）'),
        chk('rays', '中心から各属性へ', '中心の力を属性に配る（放射線）')),
      text('between', 'あいだの言葉', '例：熱・湿・冷・乾', 'となりの属性が共有する性質など。点と点の間に置きます'),
      text('ward', '守りの名（外の帯）', '例：守護者の名・神々の名', '外側の帯にくり返して書きます'),
      text('chant', '詠唱（中の帯）', '例：呪文の言葉', '内側の帯にくり返して書きます'),
      h('div', { class: 'sc-row2' }, text('core', '中心の語', '例：魔法の名・核の文字'), UI.field('中心の形', shapeSel)),
      h('div', { class: 'sc-rels' },
        chk('dirs', '四方の印', '東西南北に十字（ヘプタメロンの円）'),
        chk('corners', '四隅の星', '円の外の四隅に五芒星（ヘプタメロンの円）'),
        chk('script', '文字は造語の文字で書く', '読みが合う文字があれば')),
      h('details', { class: 'sc-basis' }, h('summary', null, 'もとにした考え方'),
        h('ul', { class: 'small' },
          h('li', null, '五行：相生（生む順：木→火→土→金→水）は円の外周をとなりへ巡る矢印、相克（抑える：木→土→水→火→金）は円の内側の星形の矢印で表す。（Wikipedia「Wuxing」、New World Encyclopedia「Wu Xing」）'),
          h('li', null, '四元素（アリストテレス）：火＝熱・乾、空気＝熱・湿、水＝冷・湿、土＝冷・乾。四角の角に置くと、となりどうしは性質を一つ共有し、向かい合う火と水・空気と土は対立する。（Oxford History of Science Museum、Wikipedia「Classical element」）'),
          h('li', null, '魔術の円：同心円の間の帯に名を書く。ヘプタメロンは三重の円で、内側の円に四つの名と十字、円の外の四隅に五芒星。ソロモンの鍵は二重の円の間に名を書き、中心に四角。（sacred-texts.com、esotericarchives.com）'),
          h('li', null, 'ここでの「巡る・抑える・対立」は、それらの形を、作品の属性の数に広げた夢筆の決まりです。作品の理論に合わせて、層を自由に直せます。'))));
  }

  /** 層を手で直したときの知らせ（理論を変えても層は組み変わらない・組み立て直す） */
  function renderManual(c) {
    if (!V.manualBox) return;
    clear(V.manualBox);
    if (!c.manual) return;
    V.manualBox.appendChild(h('div', { class: 'sc-manual' },
      h('p', { class: 'small' }, '層を手で直したので、理論を変えても層は自動では組み変わりません。'),
      btn('理論に合わせて組み立て直す', { icon: 'rotate', small: true, onClick: () => {
        pushUndo(V.snapshot());
        c.layers = SG.fromTheory(c.theory);
        delete c.manual;
        touch();
        circleMode();
        toast('理論に合わせて組み立て直しました', null, { label: '元に戻す', onClick: undo });
      } })));
  }
  function setManual(c) {
    if (c.manual) return;
    c.manual = true;
    renderManual(c);
  }

  function layersPanel(c) {
    V.layerBox = h('div', { class: 'sc-layers' });
    renderLayers(c);
    return section('layers', '層（細かく直す）', h('p', { class: 'muted small' }, '外側から順に重ねた形です。直すと、理論からの自動の組み立ては止まります（「理論に合わせて組み立て直す」で戻せます）。'), V.layerBox);
  }
  function renderLayers(c) {
    clear(V.layerBox);
    const markManual = () => setManual(c);
    c.layers.forEach((l, i) => {
      const T = SG.LAYER_TYPES[l.t];
      const sum = layerSummary(l);
      const body = h('div', { class: 'sc-layer-body' });
      T.params.forEach(([k, label, lo, hi, step]) => {
        const id = 'l' + i + k;
        if (lo === 'check') {
          body.appendChild(h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: !!l[k], onchange: (e) => { pushUndo(V.snapshot()); markManual(); l[k] = e.target.checked; changedCircle(); } }), label));
        } else if (lo === 'text' || lo === 'list') {
          body.appendChild(UI.field(label, h('input', { class: 'input', type: 'text', value: lo === 'list' ? l[k].join('・') : l[k], maxlength: 400,
            oninput: (e) => { snap(id); markManual(); l[k] = lo === 'list' ? splitList(e.target.value) : e.target.value.slice(0, 400); changedCircle(); head.querySelector('.sc-layer-sum').textContent = layerSummary(l); } })));
        } else if (lo === 'select') {
          body.appendChild(UI.field(label, h('select', { class: 'input', onchange: (e) => { pushUndo(V.snapshot()); markManual(); l[k] = e.target.value; changedCircle(); } },
            hi.map(([v, t]) => h('option', { value: v, selected: l[k] === v }, t)))));
        } else {
          const out = h('output', { class: 'sc-out' }, fmtParam(k, l[k]));
          body.appendChild(UI.field(label, h('div', { class: 'sc-range' }, h('input', {
            type: 'range', min: lo, max: hi, step, value: l[k], 'aria-label': label,
            oninput: (e) => { snap(id); markManual(); l[k] = +e.target.value; out.textContent = fmtParam(k, l[k]); changedCircle(); head.querySelector('.sc-layer-sum').textContent = layerSummary(l); },
          }), out)));
        }
      });
      const move = (d) => {
        const j = i + d;
        if (j < 0 || j >= c.layers.length) return;
        pushUndo(V.snapshot());
        markManual();
        [c.layers[i], c.layers[j]] = [c.layers[j], c.layers[i]];
        changedCircle();
        renderLayers(c);
      };
      const head = h('summary', { class: 'sc-layer-head' }, icon(T.icon, 16), h('strong', null, T.label), h('span', { class: 'sc-layer-sum muted small' }, sum));
      const tools = h('div', { class: 'sc-layer-tools' },
        btn('', { icon: 'up', small: true, ghost: true, title: '上へ（外側へ）', disabled: i === 0, onClick: () => move(-1) }),
        btn('', { icon: 'down', small: true, ghost: true, title: '下へ（内側へ）', disabled: i === c.layers.length - 1, onClick: () => move(1) }),
        btn('', { icon: 'trash', small: true, ghost: true, title: 'この層を消す', onClick: () => {
          pushUndo(V.snapshot());
          markManual();
          c.layers.splice(i, 1);
          changedCircle();
          renderLayers(c);
          toast(T.label + 'を消しました', null, { label: '元に戻す', onClick: undo });
        } }));
      const det = h('details', { class: 'sc-layer' }, head, tools, body);
      V.layerBox.appendChild(det);
    });
    const add = btn('層を足す', { icon: 'plus', small: true, onClick: () => {
      UI.menu(add, Object.keys(SG.LAYER_TYPES).map((t) => ({ label: SG.LAYER_TYPES[t].label, icon: SG.LAYER_TYPES[t].icon, onClick: () => {
        if (c.layers.length >= SG.LIMITS.layers) { toast(`層は${SG.LIMITS.layers}までです`, 'error'); return; }
        pushUndo(V.snapshot());
        const T = SG.LAYER_TYPES[t];
        const l = JSON.parse(JSON.stringify(T.defaults));
        l.t = t;
        const n = c.theory.elements.length;
        if (n >= 2 && 'n' in l && t !== 'ticks') l.n = t === 'star' && n < 3 ? 5 : n;
        if (t === 'nodes') l.labels = c.theory.elements.slice();
        c.layers.push(SG.normLayer(l));
        setManual(c);
        changedCircle();
        renderLayers(c);
        const last = V.layerBox.querySelector('.sc-layer:last-of-type');
        if (last) last.open = true;
      } })));
    } });
    V.layerBox.appendChild(add);
  }
  function fmtParam(k, v) {
    if (k === 'rot') return v + '°';
    if (k === 'n' || k === 'k' || k === 'w') return String(v);
    return (Math.round(v * 100) / 100).toFixed(2);
  }
  function layerSummary(l) {
    if (l.t === 'band') return l.text ? '「' + Array.from(l.text).slice(0, 10).join('') + (Array.from(l.text).length > 10 ? '…' : '') + '」' : '（文字なし）';
    if (l.t === 'nodes') return l.n + 'つ' + (l.labels.some(Boolean) ? '：' + l.labels.filter(Boolean).slice(0, 6).join('・') : '');
    if (l.t === 'star') return l.k <= 1 ? l.n + '角形' : `{${l.n}/${l.k}}` + (l.arrow ? '・矢印' : '') + (l.dash ? '・点線' : '');
    if (l.t === 'flow') return l.n + 'つ' + (l.rev ? '・反時計回り' : '');
    if (l.t === 'spokes') return NS.UI.tf('{n}本', { n: l.n });
    if (l.t === 'ticks') return l.n + 'つ';
    if (l.t === 'marks') return l.n + 'つ' + (l.labels.some(Boolean) ? '：' + l.labels.filter(Boolean).slice(0, 6).join('・') : '');
    if (l.t === 'core') return (l.text ? '「' + l.text + '」' : '') + ({ none: '', circle: '円', square: '四角', tri: '三角', hex: '六角', star: '五芒星' }[l.shape] || '');
    if (l.t === 'ring') return '半径 ' + l.r.toFixed(2);
    return '';
  }

  function exportPanel(c) {
    const exportPng = () => {
      const svgText = SG.circleSvg(c, P().glyphs, { size: 2000, transparent: c.bg === 'none' });
      svgToPng(svgText, 2000, 2000, `${fileBase()}_${UI.safeFilename(c.name || '魔法陣')}.png`);
    };
    return h('div', { class: 'sc-export' },
      btn('PNG', { icon: 'image', small: true, title: '画像として書き出す（2000×2000）', onClick: exportPng }),
      btn('SVG', { icon: 'download', small: true, ghost: true, title: '線の絵（拡大しても粗くならない）として書き出す', onClick: () => {
        UI.download(`${fileBase()}_${UI.safeFilename(c.name || '魔法陣')}.svg`, SG.circleSvg(c, P().glyphs, { transparent: c.bg === 'none' }), 'image/svg+xml');
        toast('SVG を書き出しました');
      } }));
  }

  /** 新しい魔法陣（設定から・ひな形から・白紙から） */
  function newCircleDialog(opts) {
    opts = opts || {};
    const p = P();
    if (p.circles.length >= SG.LIMITS.circles) { toast(`魔法陣は${SG.LIMITS.circles}個までです`, 'error'); return; }
    const sources = SG.elementSources(p);
    const nameIn = h('input', { class: 'input', type: 'text', value: opts.name || '', maxlength: 60, placeholder: '例：炎の召喚陣' });
    let choice = sources.length ? 'src0' : 'wuxing';
    const options = [];
    sources.forEach((s, i) => options.push({ id: 'src' + i, label: s.label + 'から', sub: s.names.join('・'), make: () => ({ theory: { elements: s.names, source: s.from } }) }));
    SG.PRESETS.forEach((pr) => options.push({ id: pr.id, label: pr.label, sub: pr.note, make: () => ({ preset: pr.id }) }));
    options.push({ id: 'blank', label: '白紙から', sub: '円を1つだけ置きます。上から自由に描き足せます', make: () => ({ blank: true }) });
    const list = h('div', { class: 'sc-choices', role: 'radiogroup', 'aria-label': '組み立て方' });
    const renderChoices = () => {
      clear(list);
      options.forEach((o) => list.appendChild(h('label', { class: 'sc-choice' + (choice === o.id ? ' active' : '') },
        h('input', { type: 'radio', name: 'sc-new', value: o.id, checked: choice === o.id, onchange: () => { choice = o.id; renderChoices(); } }),
        h('span', null, h('strong', null, o.label), h('span', { class: 'muted small' }, o.sub)))));
    };
    renderChoices();
    UI.modal({
      title: '新しい魔法陣',
      typing: true,
      body: h('div', { class: 'sc-new-body' }, UI.field('名前', nameIn), h('p', { class: 'field-label' }, '組み立て方'), list,
        sources.length ? null : h('p', { class: 'muted small' }, '設定資料の用語の分類を「属性」「元素」にしたり、世界観メモに「火・水・風・土の四大元素」のように書いたりすると、そこから組み立てられます。')),
      actions: [
        { label: 'キャンセル', ghost: true },
        { label: '作る', primary: true, onClick: () => {
          const o = options.find((x) => x.id === choice) || options[0];
          const c = SG.newCircle(UI.uid, Object.assign({ name: nameIn.value.trim().slice(0, 60) || opts.name || '新しい魔法陣', term: opts.term || '' }, o.make()));
          p.circles.push(c);
          mem.circle = c.id;
          mem.mode = 'circle';
          touch();
          if (opts.onCreated) opts.onCreated(c);
          else if (V && V.root && V.root.isConnected) { build(); bringUp('.sc-stage'); }
        } },
      ],
    });
    setTimeout(() => { nameIn.focus(); }, 40);
  }

  /** 用語の項目から：この魔法の魔法陣を作る・開く */
  function termCircles(e) {
    return (P().circles || []).filter((c) => c.term === e.id);
  }

  NS.SigilView = { mount, glyphThumb, circleThumb, termCircles, newCircleDialog, _mem: mem };
})(window.Tsuzuri = window.Tsuzuri || {});
