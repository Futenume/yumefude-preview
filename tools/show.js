/*
 * 夢筆 お試し版 — 変わった所を、画面を実際に動かして見せながら説明する（ui.js と chapters.js から使う。本番の夢筆には入れない）
 *
 *  ・1つの話（章）は、短い説明の並び。説明を出す → 読む間を取る → 指の印が動いて、本当のボタンを押す → 何が起きたかを見せる、の順に進む
 *  ・動かすのは、例の入った練習帳の中だけ
 *  ・いつでも「止める」「続ける」「次へ」「はじめから」「終わる」。動いている間に画面を押すと、まちがって何かが変わらないように、止まるだけにする
 *  ・終わったら、その場で自分でさわってみられる
 *
 * 参考にしたもの（実際に読んだ文）
 *  - WCAG 2.2 理解文書「2.2.2 Pause, Stop, Hide」：Pausing and resuming where the user left off is best for users who want to pause to read content
 *    → 止めた所から、つづきを始める
 *  - WCAG 2.2 理解文書「2.3.3 Animation from Interactions」：Take advantage of the reduce motion feature
 *    → 「動きを減らす」の設定の端末では、指の印を動かさず、押す所に出すだけにする
 *  - Xetera/ghost-cursor（README・src/spoof.ts）：When calculating how fast the mouse should be moving we use Fitts's Law
 *    → 指の印は、遠いほど・押す所が小さいほど、ゆっくり動かす
 */
(function (NS) {
  'use strict';
  const { UI } = NS;
  const { h, btn, icon } = UI;
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const SEEN = 'tsuzuri.otameshiShown'; // さいごまで見た章
  const seen = () => { const v = UI.lsGet(SEEN, []); return Array.isArray(v) ? v : []; };
  /** 読む間（1分に450字くらいの、ゆっくりめの速さ）。test … テストのときに、待つ時間をちぢめる倍率 */
  const reading = (s) => 900 + String(s || '').length * 130;
  const RATE = () => clamp(+window.OTAMESHI_SHOW_RATE || 1, 0.02, 4);

  let S = null; // いま見せているもの { list, k, i, token, paused, skip, done, el … }

  // ───── 画面の部品 ─────
  const vis = (el) => (el && (el.spot || (el.isConnected && el.getClientRects().length)) ? el : null);
  /** 部品ではない場所（地図の中の半島など）を、部品と同じように扱うための入れ物。rect() … 画面のどこか */
  const spot = (rect, round) => ({ spot: true, round, getBoundingClientRect: rect });
  const q = (sel, has) => [...document.querySelectorAll(sel)].find((e) => vis(e) && !e.closest('.show-card') && (!has || e.textContent.includes(has))) || null;
  const boxOf = (els) => {
    const r = [].concat(els || []).filter(vis).map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.height);
    if (!r.length) return null;
    const a = { left: Math.min(...r.map((b) => b.left)), top: Math.min(...r.map((b) => b.top)), right: Math.max(...r.map((b) => b.right)), bottom: Math.max(...r.map((b) => b.bottom)) };
    return Object.assign(a, { width: a.right - a.left, height: a.bottom - a.top });
  };

  /** 人さし指をのばした手（自分で描いた形。指先が 19,4） */
  function finger() {
    const NSV = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(NSV, 'svg'); svg.setAttribute('viewBox', '0 0 48 56');
    const path = (d, a) => { const e = document.createElementNS(NSV, 'path'); e.setAttribute('d', d); Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v)); svg.appendChild(e); };
    path('M14.2 9.2a4.8 4.8 0 0 1 9.6 0V24l3.2-.9a4.6 4.6 0 0 1 5.5 2.6 4.6 4.6 0 0 1 5.7 2.3l.3.7a4.5 4.5 0 0 1 5 4.6c0 8.6-1.4 12.4-4.4 17.2a4 4 0 0 1-3.4 1.9H21.5a4 4 0 0 1-3-1.4C12.4 44.3 8.7 39.5 5.4 34.2a4.3 4.3 0 0 1 6.7-5.3l2.1 2.2z', { fill: '#fff', stroke: '#1d1a17', 'stroke-width': '2.2', 'stroke-linejoin': 'round' });
    path('M23.8 24v7.5M31.9 26v6.5M38.5 29.2v5', { fill: 'none', stroke: '#1d1a17', 'stroke-width': '1.8', 'stroke-linecap': 'round' });
    return svg;
  }

  function build() {
    const catcher = h('div', { class: 'show-catcher' });
    const ring = h('div', { class: 'show-ring', 'aria-hidden': 'true', hidden: true });
    const hand = h('div', { class: 'show-hand', 'aria-hidden': 'true', hidden: true }, h('span', { class: 'show-dot' }), h('span', { class: 'show-wave' }), finger());
    const card = h('section', { class: 'show-card', role: 'dialog', 'aria-label': '変わった所を、動かして見る', tabindex: '-1' });
    const root = h('div', { class: 'show-root loading' }, catcher, ring, hand, card);
    document.body.appendChild(root);
    // アプリが「メンテナンス中」の画面を出すと、下のものは触れなくなる（inert）。案内の札だけは、いつでも押せるようにする
    new MutationObserver(() => { if (root.inert) root.inert = false; }).observe(root, { attributes: true, attributeFilter: ['inert'] });
    return { root, catcher, ring, hand, card };
  }
  /** 案内の間は、アプリが書く欄に入らないようにする（スマホのキーボードが、急に出ないように） */
  const focusOf = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (...a) { if (S && !S.done && /^(?:INPUT|TEXTAREA)$/.test(this.tagName) && !this.closest('.show-card')) return undefined; return focusOf.apply(this, a); };

  /**
   * 案内の札や、動いている画面をさわった合図を、アプリに渡さない（開いているメニューが「外を押した」と思って閉じないように。押した所の click は、ふつうに届く）。
   * 動いている間に画面を押したら、止める
   */
  function onTouch(e) {
    const el = e.target; if (!S || !el || !el.closest || !el.closest('.show-root')) return;
    e.stopPropagation();
    if (e.type === 'pointerdown' && el === S.el.catcher && !S.paused && !S.done) pause(true);
  }
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend'].forEach((k) => window.addEventListener(k, onTouch, { capture: true, passive: true }));

  // ───── 時間（止めている間は進まない・「次へ」で待つのをやめる） ─────
  const tick = () => new Promise((r) => setTimeout(r, 30));
  async function rest(ms, t) {
    let left = ms * RATE();
    while (left > 0 || (S && S.paused)) {
      if (!S || S.token !== t) return false;
      if (S.skip) { S.skip = false; return true; }
      const at = performance.now(); await tick();
      if (S && !S.paused) left -= performance.now() - at;
    }
    return !!S && S.token === t;
  }
  /** 出てくるまで待つ（画面が変わる途中のことがあるため） */
  async function find(at, t, ms) {
    for (let left = ms || 4000; left > 0; left -= 60) {
      if (!S || S.token !== t) return null;
      let el = null; try { el = typeof at === 'function' ? at() : at; } catch (err) { el = null; }
      if (boxOf(el)) return el;
      await new Promise((r) => setTimeout(r, 60));
    }
    return null;
  }

  // ───── 置き場所 ─────
  const GAP = 10;
  const wide = () => innerWidth >= 700 || innerHeight < 480; // 横長の画面では、説明をすみに置く
  /** 説明の札を置ける所。縦長：下・上。横長：右下・左下・右上・左上 */
  function seats() {
    const { card } = S.el; const w = card.offsetWidth; const hh = card.offsetHeight; const low = innerHeight - hh - 10; const top = 18;
    return wide() ? [[innerWidth - w - 12, low], [12, low], [innerWidth - w - 12, top], [12, top]] : [[(innerWidth - w) / 2, low], [(innerWidth - w) / 2, top]];
  }
  const cover = ([x, y], r) => { const { card } = S.el; return r ? Math.max(0, Math.min(r.right + GAP, x + card.offsetWidth) - Math.max(r.left - GAP, x)) * Math.max(0, Math.min(r.bottom + GAP, y + card.offsetHeight) - Math.max(r.top - GAP, y)) : 0; };
  function place(i) { const all = seats(); const p = all[i] || all[0]; S.seat = all[i] ? i : 0; Object.assign(S.el.card.style, { left: Math.round(p[0]) + 'px', top: Math.round(p[1]) + 'px' }); return p; }
  /** 説明の札を、r に重ならない所へ置く（いまの所で重ならなければ、動かさない） */
  function seat(r) {
    const all = seats(); let best = all[S.seat] ? S.seat : 0;
    all.forEach((p, i) => { if (cover(p, r) < cover(all[best], r) - 40) best = i; });
    place(best);
  }
  /** いちばん手前に見えているか（年表の名前の列や、上に張り付いた見出しの下に、かくれていないか） */
  function open(el, r) {
    const x = clamp((r.left + r.right) / 2, 1, innerWidth - 2);
    return [0.5, 0.2, 0.8].every((f) => {
      const y = r.top + r.height * f; if (r.height > innerHeight * 0.5 && f !== 0.2) return true; // 大きな物は、上のほうが見えていればよい
      if (x < 0 || y < 0 || y > innerHeight) return false;
      const top = document.elementsFromPoint(x, y).find((e) => !e.closest('.show-root, .otameshi-badge'));
      return !!top && (el.contains(top) || top.contains(el));
    });
  }
  /** 上に張り付いている物（題の帯・設定資料の札の列・地図の「詳細」の見出しなど）の下の端。from より下で数える */
  function roof(el, from) {
    let y = from || 18;
    document.querySelectorAll('#topbar, .topbar, .lore-tabs, .modal-header, .sheet-handle').forEach((e) => {
      if (!vis(e) || e.contains(el) || (e.matches('.sheet-handle') && !e.parentElement.contains(el))) return;
      const r = e.getBoundingClientRect(); if ((r.top < 70 || e.matches('.sheet-handle')) && r.bottom > y && r.bottom < innerHeight * 0.85) y = r.bottom;
    });
    return y + 6;
  }
  /** 見せたい所が、説明の札にも、上に張り付いた見出しにもかくれずに見えるように、画面を送る。below … 下にあけておく高さ（下にメニューが開くボタンなど。縦長の画面だけ） */
  async function bring(els, t, below) {
    const el = [].concat(els)[0]; if (!el || !boxOf(els)) return;
    if (el.spot) { place(0); seat(boxOf(els)); return; } // 部品ではない場所は、送れない（札だけ、よける）
    const box = scroller(el); const port = box === document.scrollingElement ? { top: 0, bottom: innerHeight } : box.getBoundingClientRect();
    const more = wide() ? 0 : below || 0; const size = () => { const b = boxOf(els); return b && Object.assign(b, { bottom: b.bottom + more, height: b.height + more }); }; let r = size();
    /** 札を k 番の所に置いたとき、この物が見える範囲 [上の端, 下の端]。札と横にずれていれば、札の高さは引かない */
    const room = (k) => {
      const [x, y] = seats()[k]; const { offsetWidth: w, offsetHeight: hh } = S.el.card; let lo = roof(el); let hi = innerHeight - 8;
      if (r.right + GAP > x && r.left - GAP < x + w) { if (y > 18) hi = y - GAP; else lo = roof(el, y + hh); }
      return [Math.max(lo, port.top), Math.min(hi, port.bottom)];
    };
    // 説明は、なるべくいつも同じ所（縦長：下、横長：右下）に出す。そこでは見せられないとき（下に張り付いた「詳細」の中など）だけ、ほかの所へ
    const space = seats().map((v, i) => { const [lo, hi] = room(i); return hi - lo; }); const most = space.indexOf(Math.max(...space));
    let k = wide() ? space.findIndex((n) => n >= r.height) : Math.min(r.height, 160) > space[0] ? most : 0; if (k < 0) k = space[0] >= 90 ? 0 : most; place(k);
    const [lo, hi] = room(k); const tall = r.height > hi - lo;
    const fits = () => r.top >= lo - 1 && (tall ? r.top < lo + 40 : r.bottom <= hi + 1) && r.left >= 0 && r.right <= innerWidth + 1 && open(el, boxOf(els));
    if (!fits()) {
      // まん中（背の高い物は、上の端）が、見える範囲に来るように、よけるぶんを付けて送る
      const [pt, pb] = [Math.max(0, port.top), Math.min(innerHeight, port.bottom)]; const down = pt + pb - (lo + hi); const was = el.style.cssText;
      if (!wide() && !still(el)) { // ページの終わりに近くて、上まで送れないときは、案内の間だけ、下に余白を足す
        const left = box.scrollHeight - box.clientHeight - box.scrollTop; const [need, want] = tall ? [r.top - lo - 40, r.top - lo] : [r.bottom - hi, (r.top + r.bottom - lo - hi) / 2];
        if (need > left) { if (!S.pads.has(box)) S.pads.set(box, box.style.paddingBottom); box.style.paddingBottom = parseFloat(getComputedStyle(box).paddingBottom) + want - left + 'px'; }
      }
      if (tall) el.style.scrollMarginTop = Math.max(0, lo - pt) + 'px'; else { el.style.scrollMarginTop = Math.max(0, -down) + 'px'; el.style.scrollMarginBottom = Math.max(0, down) + more + 'px'; }
      el.scrollIntoView({ block: tall ? 'start' : 'center', inline: 'center', behavior: calm() ? 'auto' : 'smooth' });
      await settle(el, t); el.style.cssText = was; if (!S || S.token !== t) return;
      r = boxOf(els); if (!r) return;
    }
    if (!tall && cover(seats()[S.seat], r)) seat(r); // 送りきれなかった（ページの端など）ときは、札のほうがよける
  }
  /** 画面に張り付いている物か（送っても動かない道具の列・下から出る「詳細」など）。余白を足すと、画面ぜんぶがずれてしまう */
  function still(el) {
    if (scroller(el) !== document.scrollingElement) return false;
    if (/hidden|clip/.test(getComputedStyle(document.body).overflowY)) return true; // 1画面に収まる画面（地図など）は、ページそのものを送らない
    for (let x = el; x && x !== document.body; x = x.parentElement) if (/fixed|sticky/.test(getComputedStyle(x).position)) return true;
    return false;
  }
  function scroller(el) { for (let x = el.parentElement; x; x = x.parentElement) { const o = getComputedStyle(x).overflowY; if (/auto|scroll/.test(o) && x.scrollHeight > x.clientHeight + 2) return x; } return document.scrollingElement; }
  /** 動きが止まるまで待つ */
  async function settle(el, t) {
    let last = ''; let same = 0;
    for (let i = 0; i < 40 && same < 3; i++) { await new Promise((r) => setTimeout(r, 40)); if (!S || S.token !== t) return; const r = boxOf(el); const k = r ? `${Math.round(r.left)},${Math.round(r.top)}` : ''; same = k === last ? same + 1 : 0; last = k; }
  }
  const PAD = 6;
  function ringOn(els) {
    const { ring } = S.el; S.target = els; const r = boxOf(els);
    ring.hidden = !r; if (!r) return;
    ring.classList.toggle('show-round', !!([].concat(els)[0] || {}).round);
    const x = clamp(r.left - PAD, 2, innerWidth - 4); const y = clamp(r.top - PAD, 2, innerHeight - 4); let end = clamp(r.bottom + PAD, 4, innerHeight - 2);
    const [cx, cy] = seats()[S.seat || 0]; if (cy > y + 30 && cy < end && cx < r.right && cx + S.el.card.offsetWidth > r.left) end = cy - 5; // 説明の札（これから着く所）の手前まで
    Object.assign(ring.style, { left: x + 'px', top: y + 'px', width: clamp(r.right + PAD, 4, innerWidth - 2) - x + 'px', height: end - y + 'px' });
  }
  const follow = () => { if (S && S.target) ringOn(S.target); };

  // ───── 指の印 ─────
  async function moveTo(x, y, size, t) {
    if (!S || S.token !== t) return false; // 話の途中で終わったあとに、押そうとしたとき
    const { hand } = S.el;
    const from = S.at || [innerWidth / 2, innerHeight * 0.6]; S.at = [x, y];
    const d = Math.hypot(x - from[0], y - from[1]);
    const ms = calm() ? 0 : clamp(180 + 150 * Math.log2(d / Math.max(20, size || 40) + 1), 220, 900) * RATE();
    clearTimeout(S.leave); hand.classList.remove('away');
    if (hand.hidden) { hand.hidden = false; hand.style.transition = 'none'; hand.style.transform = `translate(${from[0]}px, ${from[1]}px)`; void hand.offsetWidth; }
    hand.style.transition = `transform ${Math.round(ms)}ms cubic-bezier(.3,.1,.2,1), opacity .2s`;
    hand.style.transform = `translate(${x}px, ${y}px)`;
    return rest(ms / RATE() + 120, t);
  }
  /** 結果が指の印でかくれないように、少ししたら消す */
  const leave = () => { if (S) { clearTimeout(S.leave); S.leave = setTimeout(() => { if (S) S.el.hand.classList.add('away'); }, 450 * RATE()); } };
  async function press(el, t) {
    const r = boxOf(el); if (!r) return false;
    if (!(await moveTo((r.left + r.right) / 2, (r.top + r.bottom) / 2, Math.min(r.width, r.height), t))) return false;
    const { hand } = S.el; hand.classList.add('down'); await rest(170, t); hand.classList.remove('down'); hand.classList.remove('wave'); void hand.offsetWidth; hand.classList.add('wave');
    if (!S || S.token !== t) return false;
    const e = [].concat(el)[0]; const o = { bubbles: true, cancelable: true, clientX: (r.left + r.right) / 2, clientY: (r.top + r.bottom) / 2 };
    if (e.click) e.click(); else e.dispatchEvent(new MouseEvent('click', o)); // SVG の中の物
    return true;
  }
  /** 欄に、1字ずつ書いて見せる */
  async function type(el, text, t) {
    if (!S || S.token !== t) return false;
    const set = Object.getOwnPropertyDescriptor(el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype, 'value').set;
    let s = ''; for (const c of Array.from(text)) { s += c; set.call(el, s); el.dispatchEvent(new Event('input', { bubbles: true })); if (!(await rest(110, t))) return false; }
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  }
  /** 指でなぞって見せる（地図など。pts … 画面の中の位置） */
  async function trace(el, pts, t) {
    if (!(await moveTo(pts[0][0], pts[0][1], 30, t))) return false;
    const { hand } = S.el; hand.classList.add('down');
    const ev = (k, [x, y], down) => el.dispatchEvent(new PointerEvent('pointer' + k, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: 77, pointerType: 'mouse', isPrimary: true, button: k === 'move' ? -1 : 0, buttons: down ? 1 : 0 }));
    ev('down', pts[0], true); hand.style.transition = 'none';
    for (const p of pts.slice(1)) { ev('move', p, true); hand.style.transform = `translate(${p[0]}px, ${p[1]}px)`; S.at = p; if (!(await rest(45, t))) { ev('up', p, false); hand.classList.remove('down'); return false; } }
    ev('up', pts[pts.length - 1], false); hand.classList.remove('down');
    return true;
  }

  // ───── 進める ─────
  /** 章の長さ（秒。10秒きざみ） */
  const took = (st) => reading(st.say) + (st.act ? 900 + (st.wait == null ? 900 : st.wait) + (st.more || 0) : 0);
  const length = (c) => Math.max(10, Math.round(c.steps.reduce((n, st) => n + took(st), 0) / 1e4) * 10);
  const span = (sec) => (sec < 60 ? `約${sec}秒` : `約${Math.round(sec / 60)}分`);
  const INTRO = '画面が、ひとりでに動きます。指の印が押す所を、見ていてください。「止める」で止まり、「次へ」で先に進みます。';

  function pause(on) { if (!S || S.done) return; S.paused = on; draw(); if (on) focusOf.call(S.el.card.querySelector('.show-play'), { preventScroll: true }); }
  function draw() {
    const { card, root } = S.el; const c = S.list[S.k]; const st = c.steps[S.i] || {};
    const had = card.contains(document.activeElement) ? [...card.querySelectorAll('button')].indexOf(document.activeElement) : -1;
    root.classList.toggle('paused', S.paused); root.classList.toggle('done', S.done);
    UI.clear(card); card.classList.toggle('show-end', S.done);
    const more = S.list[S.k + 1] || null;
    UI.append(card, [
      h('div', { class: 'show-head' }, h('span', { class: 'show-title' }, c.title), h('span', { class: 'show-count' }, S.done ? 'おわり' : S.intro ? `ぜんぶで${c.steps.length}つ` : `${S.i + 1} / ${c.steps.length}`)),
      h('p', { class: 'show-say', 'aria-live': 'polite' }, S.done ? (more ? 'ここまでです。このまま、自分でさわってみることもできます。' : 'これで終わりです。このまま、自分でさわってみることもできます。') : S.intro ? INTRO : st.say || ''),
      S.done
        ? h('div', { class: 'show-tools' },
          more ? btn(`次：${more.name || more.title}（${span(length(more))}）`, { icon: 'play', primary: true, class: 'show-next', onClick: () => go(S.k + 1) }) : null,
          btn('ここを自分でさわる', { icon: 'pen', primary: !more, class: 'show-touch', onClick: () => stop() }),
          btn('もう一度見る', { icon: 'rotate', class: 'show-again', onClick: () => go(S.k) }),
          btn('一覧に戻る', { icon: 'list', class: 'show-home', onClick: () => stop('home') }))
        : h('div', { class: 'show-tools' },
          btn(S.paused ? '続ける' : '止める', { icon: S.paused ? 'play' : 'pause', primary: S.paused, class: 'show-play', onClick: () => pause(!S.paused) }),
          btn('次へ', { icon: 'right', class: 'show-skip', title: '待たずに、次へ進みます', onClick: () => { S.paused = false; S.skip = true; draw(); } }),
          btn('はじめから', { ghost: true, class: 'show-again', title: 'この話を、はじめから見ます', onClick: () => go(S.k) }),
          btn('終わる', { ghost: true, class: 'show-stop', title: '案内をやめて、このまま自分でさわります', onClick: () => stop() })),
    ]);
    if (had >= 0) { const all = card.querySelectorAll('button'); const b = all[Math.min(had, all.length - 1)]; if (b) focusOf.call(b, { preventScroll: true }); }
    place(S.seat || 0); // 札の高さが変わったぶん、置き直す
  }
  /** 前の話が開いたままのダイアログ（設定など）を閉じる（次の話の前と、一覧に戻るとき） */
  const tidy = () => [...document.querySelectorAll('.modal-overlay')].reverse().forEach((o) => { const b = o.querySelector('.modal-header button[title="閉じる"]'); if (b) b.click(); });
  /** 章が動かしたものを、しまう（ここから先に変えたものは、本人が書いたものとして残す） */
  const shut = (c) => { if (c && S && S.opened === c) { S.opened = null; if (c.close) return Promise.resolve(c.close()).catch((err) => console.error(err)); } return null; };

  /** 案内の間は、水曜の点検（手が止まると、裏で静かに始まるもの）を休ませる。案内が操作している間は、人の手が止まって見えるため。終わったら、記録を元に戻す */
  const MT = NS.Maintenance; const quiet = { n: 0, was: null };
  const hold = () => { if (MT && !quiet.n++) { quiet.was = UI.lsGet(MT.KEY, null); UI.lsSet(MT.KEY, MT.slot(Date.now()).key); } };
  const release = () => { if (MT && !--quiet.n) UI.lsSet(MT.KEY, quiet.was); };

  async function go(k) {
    const first = !seen().length && !S.told; const t = ++S.token; const c = S.list[k];
    await shut(S.opened); if (!S || S.token !== t) return;
    Object.assign(S, { k, i: 0, done: false, paused: false, skip: false, target: null, at: null, log: [], intro: first, told: true });
    S.el.ring.hidden = true; S.el.hand.hidden = true; S.el.root.classList.add('loading');
    draw();
    try { S.opened = c; await UI.afterPaint(); tidy(); await c.open(); } catch (err) { console.error(err); UI.toast('例を開けませんでした', 'error'); stop(); return; }
    if (!S || S.token !== t) return;
    if (NS.Tips) NS.Tips.hide();
    S.el.root.classList.remove('loading'); place(S.seat || 0); // 「用意しています…」が消えて、札が低くなったぶんを置き直す
    if (S.intro) { if (!(await rest(reading(INTRO), t))) return; S.intro = false; }
    const api = { clear: () => { if (S && S.token === t) { S.target = null; S.el.ring.hidden = true; } }, find: (a, ms) => find(a, t, ms), press: (e) => press(e, t), type: (e, s) => type(e, s, t), trace: (e, p) => trace(e, p, t), rest: (ms) => rest(ms, t), q, boxOf };
    for (let i = 0; i < c.steps.length; i++) {
      const st = c.steps[i]; S.i = i; S.skip = false; S.target = null; S.el.ring.hidden = true; S.el.hand.classList.add('away'); draw();
      const els = st.at ? await find(st.at, t, st.slow) : null;
      if (!S || S.token !== t) return;
      if (st.at && !els) { S.log.push(false); console.error('見せる所が、見つかりませんでした：' + c.key + ' ' + (i + 1)); UI.toast('画面が変わったので、案内を終わりました', 'info'); stop(); return; }
      if (els) { await bring(els, t, st.below); if (!S || S.token !== t) return; if (st.ring !== false) ringOn(els); }
      if (!(await rest(reading(st.say), t))) return;
      let fine = true;
      if (st.act) {
        const now = boxOf(els) ? els : await find(st.at, t, 1500); if (!S || S.token !== t) return; // 読んでいる間に、画面が描き直されていることがある
        try { fine = !!now && (st.act === 'tap' ? await press(now, t) : await st.act(now, api)) !== false; } catch (err) { console.error(err); fine = false; }
        if (!S || S.token !== t) return;
        leave(); await new Promise((r) => setTimeout(r, 60));
        if (!S || S.token !== t) return;
        if (st.then) { S.target = null; S.el.ring.hidden = true; const to = await find(st.then, t, 2500); if (!S || S.token !== t) return; if (to) { await bring(to, t); if (!S || S.token !== t) return; ringOn(to); } else fine = false; } else follow(); // then … 押したあとに変わった所
        if (!(await rest(st.wait == null ? (st.then ? 1800 : 900) : st.wait, t))) return;
      }
      if (st.ok && fine) { try { fine = !!st.ok(); } catch (err) { fine = false; } }
      S.log.push(fine);
    }
    await shut(c); if (!S || S.token !== t) return;
    S.done = true; S.seat = 0; S.target = null; S.el.ring.hidden = true; S.el.hand.hidden = true;
    const was = seen(); if (!was.includes(c.key)) UI.lsSet(SEEN, was.concat(c.key));
    draw();
    focusOf.call(S.el.card.querySelector('.show-next, .show-touch'), { preventScroll: true });
  }
  /** やめる。to が 'home' なら、作品の一覧（この案内の一覧がある所）へ戻る */
  function stop(to) {
    if (!S) return;
    S.pads.forEach((v, box) => { box.style.paddingBottom = v; });
    const c = S.opened; const ended = shut(c); clearTimeout(S.leave);
    S.token++; S.el.root.remove(); removeEventListener('resize', onResize); document.removeEventListener('keydown', onKey, true); document.removeEventListener('scroll', follow, true); S = null;
    Promise.resolve(ended).then(release);
    if (to === 'home') Promise.resolve(ended).then(() => { tidy(); NS.App.navigate('home'); requestAnimationFrame(() => { const el = document.querySelector('.otameshi-new'); if (el) el.scrollIntoView({ block: 'start' }); }); });
  }
  function onResize() { if (S) { place(0); if (S.target) seat(boxOf(S.target)); follow(); } }
  /** 動いている間は、キーボードでアプリを動かさない。Esc で終わる */
  function onKey(e) {
    if (!S) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); stop(); return; } // 案内だけを終わる（案内が開いたダイアログは、閉じない）
    if (S.done || S.el.card.contains(e.target)) return;
    e.stopPropagation(); e.preventDefault(); if (e.key === 'Tab') focusOf.call(S.el.card.querySelector('button'), { preventScroll: true });
  }
  /** 章の並びを、k 番めから見せる */
  function start(list, k) {
    stop(); hold();
    S = { list, k: k || 0, i: 0, token: 0, paused: false, skip: false, done: false, target: null, at: null, seat: null, log: [], opened: null, told: false, pads: new Map(), el: build() };
    addEventListener('resize', onResize); document.addEventListener('keydown', onKey, true); document.addEventListener('scroll', follow, true);
    UI.closeOnBack(S.el.root, () => stop()); // スマホの「戻る」でも、案内だけが終わる（前の画面へは戻らない）
    go(S.k);
    focusOf.call(S.el.card, { preventScroll: true });
  }
  window.OTAMESHI_SHOW = {
    start, stop, seen, q, spot, length, span,
    state: () => (S ? { key: S.list[S.k].key, k: S.k, i: S.i, n: S.list[S.k].steps.length, paused: S.paused, done: S.done, intro: S.intro, loading: S.el.root.classList.contains('loading'), log: S.log.slice(), say: (S.list[S.k].steps[S.i] || {}).say || '' } : null),
  };
})(window.Tsuzuri);
