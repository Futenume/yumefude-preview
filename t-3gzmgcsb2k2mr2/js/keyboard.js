if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } // 画面のキーボード（スマートフォン・タブレットで、文字を打つときに画面の下から出る文字盤）
//
// 画面のキーボードは、見えている所（visual viewport）を縮める。ページの並び（layout viewport）は縮めないブラウザが多い
// （MDN「VisualViewport」：the on-screen keyboard (OSK) can shrink the visual viewport without affecting the layout viewport）。
// そのままだと、アプリの上の帯や道具の列が、キーボードの上に残ったわずかな所を取ってしまい、書いている文がほとんど見えない。
// そこで、キーボードが出ていて文字の欄にいる間は：
//   - html に kbd-up を付け、見えている所の位置と高さを CSS の --vv-top・--vv-h に入れる
//     （スマートフォンでは、アプリをキーボードの上の見えている所に合わせ、下の列をしまう。書く画面では上の帯と道具の列は残す。css/app.css）
//   - 'tsuzuri:keyboard' を知らせる（本文の画面は、字数の列などキーボードの裏になる物をしまい、打っている行を見える所に保つ）
// Apple HIG「Virtual keyboards」：Using the layout guide also helps you keep important parts of your interface visible
// while the virtual keyboard is onscreen.
(function (NS) {
  'use strict';

  const root = document.documentElement;
  const mq = (s) => typeof window.matchMedia === 'function' && window.matchMedia(s).matches;
  const touch = () => mq('(pointer: coarse)') || !!(NS.Shape && NS.Shape.touchDevice()); // ペンの使える Android は、(pointer: fine) と答えることがある
  /** 指で拡大している倍率（ページの幅がぜんぶ見えているとき 1）。「パソコンの形」や Chrome の「PC版サイト」では、
   *  ページの幅（980px）が画面に収まるように縮めてあり、vv.scale は 1 より小さいので、見えている幅から数える */
  const zoomOf = (vv) => (vv && vv.width > 0 && root.clientWidth > 0 ? Math.max(1, root.clientWidth / vv.width) : 1);
  /** 文字を打つ欄か（キーボードが出る欄） */
  const textEntry = (el) => !!el && (el.tagName === 'TEXTAREA' || el.isContentEditable
    || (el.tagName === 'INPUT' && /^(text|search|email|url|tel|number|password|)$/.test(el.type || '')));

  // キーボードの出ていないときの高さ（この幅でいちばん高かったとき）と比べる。ページの並びごと縮めるブラウザでも、比べ方は同じでよい
  let tallest = { w: 0, h: 0 };
  function noteHeight() {
    const w = window.innerWidth;
    if (tallest.w !== w) tallest = { w, h: 0 }; // 向きを変えた・窓の幅を変えた：測り直す
    tallest.h = Math.max(tallest.h, window.innerHeight, root.clientHeight || 0);
  }
  /** 画面のキーボードが出ているか（指で操作する機器だけ。拡大しているときは、その分を戻して比べる） */
  function isOpen() {
    if (!touch()) return false;
    noteHeight();
    const vv = window.visualViewport;
    const seen = vv ? vv.height * zoomOf(vv) : window.innerHeight;
    return seen < tallest.h * 0.82;
  }

  // ───── 打つ欄を、見える所に保つ ─────
  // ブラウザは、欄がキーボードに隠れないように、見えている所を下へずらすことがある。そのあとで、アプリを見えている所に合わせ直すと、
  // 欄も同じだけ下がって、キーボードの裏に戻ってしまう。そこで、合わせ直したあとに、欄のある枠を送って見せる
  // （本文の欄は、執筆の画面が打っている行に合わせる。js/views/editor.js）
  /** 打っている行の上下（長い欄では、カーソルのある行。欄と同じ書式の、見えない写しで測る） */
  function lineOf(a, room) {
    const r = a.getBoundingClientRect();
    if (a.tagName !== 'TEXTAREA' || r.height < room * 0.6) return { top: r.top, bottom: r.bottom };
    const cs = getComputedStyle(a);
    if (!/^horizontal/.test(cs.writingMode)) return { top: r.top, bottom: Math.min(r.bottom, r.top + 60) };
    const m = document.createElement('div');
    for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontFeatureSettings', 'letterSpacing', 'lineHeight', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'wordBreak', 'overflowWrap', 'lineBreak']) m.style[k] = cs[k];
    Object.assign(m.style, { position: 'absolute', visibility: 'hidden', left: '-10000px', top: '0', boxSizing: 'border-box', whiteSpace: 'pre-wrap', width: a.clientWidth + 'px' });
    m.textContent = a.value.slice(0, a.selectionEnd);
    const s = document.createElement('span'); s.textContent = '\u200b'; m.appendChild(s);
    document.body.appendChild(m);
    const y = r.top + (parseFloat(cs.borderTopWidth) || 0) + s.offsetTop - a.scrollTop;
    const hh = s.offsetHeight;
    m.remove();
    return { top: y, bottom: y + hh };
  }
  function keepSeen() { fit((line, top, bottom) => {
    if (line.top >= top && line.bottom <= bottom - 4) return 0; // もう見えている
    return (line.top + line.bottom) / 2 - (top + bottom) / 2; // 見える所の真ん中へ
  }); }
  /** 打っている行の上か下に、高さ h の空きを作る（小さな説明などを、行に重ねずに置けるように）。動かしたら true */
  function makeRoom(h) {
    return fit((line, top, bottom) => {
      if (line.top - top >= h || bottom - line.bottom >= h) return 0; // もう空いている
      return Math.min(line.top - top, line.bottom + h - bottom); // 下を空ける（行が上に隠れない所まで）
    });
  }
  /** 打っている欄のある枠を送る。how(行, 見える上端, 見える下端) が、送る量（0 なら動かさない）を決める */
  function fit(how) {
    const a = document.activeElement;
    if (!up || !textEntry(a) || a.classList.contains('editor-input')) return false;
    const vv = window.visualViewport;
    const seen = vv ? { top: vv.offsetTop, bottom: vv.offsetTop + vv.height } : { top: 0, bottom: window.innerHeight };
    let moved = false;
    for (let p = a.parentElement; p && p !== document.body; p = p.parentElement) {
      if (p.scrollHeight <= p.clientHeight + 1) continue;
      const cs = getComputedStyle(p);
      if (!/auto|scroll/.test(cs.overflowY)) continue;
      const b = p.getBoundingClientRect();
      const top = Math.max(seen.top, b.top) + (parseFloat(cs.getPropertyValue('--seen-top')) || 0); // 上に貼りついた帯（分類のタブなど）の下
      const bottom = Math.min(seen.bottom, b.bottom);
      if (bottom - top < 24) continue;
      const by = how(lineOf(a, bottom - top), top, bottom);
      if (!by) return moved;
      const was = p.scrollTop;
      p.scrollTop += by;
      if (Math.abs(p.scrollTop - was) > 1) moved = true;
    }
    return moved; // 中の枠だけでは足りないときは、外の枠も送る
  }
  let seeRaf = 0;
  /** アプリの大きさが変わって、並び直したあとに */
  const keepSeenSoon = () => { cancelAnimationFrame(seeRaf); seeRaf = requestAnimationFrame(() => { seeRaf = requestAnimationFrame(keepSeen); }); };

  let up = false;
  let raf = 0;
  let vvTop = ''; // いま合わせている、見えている所の位置と高さ（変わったときだけ知らせる）
  let vvH = '';
  function update() {
    raf = 0;
    const vv = window.visualViewport;
    // 見えている所の位置と高さ（指で拡大しているときは、アプリを合わせ直さない。拡大をやめたときに合わせる）
    let moved = false;
    if (vv && zoomOf(vv) < 1.02) {
      const t = Math.max(0, Math.round(vv.offsetTop)) + 'px';
      const hh = Math.round(vv.height) + 'px';
      if (hh !== vvH) keepSeenSoon(); // キーボードの高さが変わった（予測変換の段が出た、など）
      if (t !== vvTop || hh !== vvH) {
        vvTop = t; vvH = hh; moved = true;
        root.style.setProperty('--vv-top', t);
        root.style.setProperty('--vv-h', hh);
      }
    }
    const now = isOpen() && textEntry(document.activeElement);
    if (now !== up) {
      up = now; moved = true;
      root.classList.toggle('kbd-up', up);
      if (up) keepSeenSoon();
      try { window.dispatchEvent(new CustomEvent('tsuzuri:keyboard', { detail: { up } })); } catch (e) { /* 古いブラウザ */ }
    }
    // 画面の置き場所が変わった（アプリを見えている所に合わせ直した）。CSS の値が変わっても、スクロールなどの知らせは来ないので、
    // 画面の上に浮かぶ物（使い方の吹き出しなど）が置き直せるように知らせる
    if (moved) { try { window.dispatchEvent(new CustomEvent('tsuzuri:viewport')); } catch (e) { /* 古いブラウザ */ } }
  }
  const schedule = () => { if (!raf) raf = requestAnimationFrame(update); };

  noteHeight();
  window.addEventListener('resize', schedule);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', schedule);
    window.visualViewport.addEventListener('scroll', schedule);
  }
  // 欄に入った・出た（フォーカスが別の欄へ移るときは、移った先で調べる）
  document.addEventListener('focusin', () => { schedule(); if (up) keepSeenSoon(); }, true);
  document.addEventListener('focusout', schedule, true);

  NS.Keyboard = {
    isOpen,
    /** キーボードが出ていて、文字の欄にいる（アプリをキーボードの上に合わせている） */
    isUp: () => up,
    zoomOf,
    makeRoom,
    update,
    textEntry,
  };
})(window.Tsuzuri = window.Tsuzuri || {});
