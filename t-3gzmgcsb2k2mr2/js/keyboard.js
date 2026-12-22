if (!window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } // 画面のキーボード（スマートフォン・タブレットで、文字を打つときに画面の下から出る文字盤）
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
  const touch = () => mq('(pointer: coarse)');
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
    const seen = vv ? vv.height * (vv.scale || 1) : window.innerHeight;
    return seen < tallest.h * 0.82;
  }

  let up = false;
  let raf = 0;
  let vvTop = ''; // いま合わせている、見えている所の位置と高さ（変わったときだけ知らせる）
  let vvH = '';
  function update() {
    raf = 0;
    const vv = window.visualViewport;
    // 見えている所の位置と高さ（指で拡大しているときは、アプリを合わせ直さない。拡大をやめたときに合わせる）
    let moved = false;
    if (vv && (vv.scale || 1) < 1.02) {
      const t = Math.max(0, Math.round(vv.offsetTop)) + 'px';
      const hh = Math.round(vv.height) + 'px';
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
  document.addEventListener('focusin', schedule, true);
  document.addEventListener('focusout', schedule, true);

  NS.Keyboard = {
    isOpen,
    /** キーボードが出ていて、文字の欄にいる（アプリをキーボードの上に合わせている） */
    isUp: () => up,
    update,
    textEntry,
  };
})(window.Tsuzuri = window.Tsuzuri || {});
