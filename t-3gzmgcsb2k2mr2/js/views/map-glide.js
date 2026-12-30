if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 地図を指で動かしている間・広げている間の、軽い見せ方
 *
 * 指が動くたびに地図の絵を描き直すと、遅い端末では、絵が指に追いつかない。動かしている間は描き直さず、もう描いてある画面の絵を、
 * CSS の transform で「ずらす・のばす」だけにする（重ね合わせは、端末の画面の係がする。広く使われている地図の部品 Leaflet の
 * Renderer・BlanketOverlay と同じやり方）。指が止まったら、その場所で描き直し、ずらしていたのを元に戻す。
 *
 *   ・動かして、画面の絵の外側が見える所には、地図全体の絵（場面の画像。もう描いてあるもの）を下に敷く。
 *     くわしい地図を見せているときは、そのまた下に、まわりの下絵（js/views/map-far.js）も敷く。敷くのは、動かしている間だけで、
 *     上の絵が画面をすっかり覆っている間（指で広げているときなど）は、敷かない（重ねる絵が少ないほど、軽い）
 *   ・中身が変わったとき（物を足した・地形を描いている途中など）は、これまでどおり描き直す
 *
 * 地図の画面（js/views/map.js）から、使う部品（kit）を受け取って働く：NS.MapGlide.make(kit)
 */
(function (NS) {
  'use strict';
  const h = NS.UI.h;

  function make(kit) {
    const M = () => kit.m();
    let at = null; // 画面の絵を描いたときの見え方 { map, zoom, ox, oy }
    let on = false; // いま、ずらして見せているか
    let laid = []; // 下に敷いている絵
    let pad = null; // 絵を縮めている間、あいた所にさわった指やホイールを受ける、見えない受け皿
    let moved = 0; let drew = 0; // ずらした回数・描き直した回数（試験が数える）

    /** 地図の画面を作り直した。返り値：受け皿（canvas のすぐ上に置き、canvas と同じ動きを受ける） */
    function build() { at = null; on = false; laid = []; pad = h('div', { class: 'map-pad', hidden: true, 'aria-hidden': 'true' }); return pad; }

    const put = (k, x, y) => `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${k.toFixed(6)})`;
    /** 幅 w・高さ hh の絵を、k 倍して (x, y) に置くと、画面をすっかり覆うか */
    const hides = (m, w, hh, k, x, y) => x < 0.01 && y < 0.01 && x + w * k > m.cw - 0.01 && y + hh * k > m.ch - 0.01;
    /** 下に敷ける絵：[絵, 倍率, 左, 上] を、下から順に */
    function under(m) {
      const out = kit.under(m).map((u) => [u.canvas, u.k, u.x, u.y]);
      if (m.scene && m.scene.canvas.width) out.push([m.scene.canvas, m.zoom / m.scene.scale, m.ox, m.oy]);
      return out;
    }
    function lift() { laid.forEach((c) => { c.remove(); c.className = ''; c.style.transform = ''; c.style.filter = ''; }); laid = []; }
    /** 絵を敷く。画面の絵は、いま k 倍で (x, y) にある。いちど敷いた絵は、指を離すまで敷いたままにする（出したり消したりしない） */
    function lay(m, k, x, y) {
      let list = under(m); let n = 0;
      if (!hides(m, m.cw, m.ch, k, x, y)) for (n = 1; n < list.length; n++) { const [c, f, px, py] = list[list.length - n]; if (hides(m, c.width, c.height, f, px, py)) break; }
      list = list.slice(Math.max(0, list.length - Math.max(n, laid.length)));
      if (list.length !== laid.length || list.some((u, i) => u[0] !== laid[i])) { lift(); laid = list.map((u) => u[0]); laid.forEach((c) => { c.className = 'map-under'; c.style.filter = m.canvas.style.filter; m.stage.append(c); }); }
      list.forEach(([c, f, px, py]) => { c.style.transform = put(f, px, py); });
    }

    /** 見え方だけが変わった：画面の絵をずらす。ずらせないとき（まだ絵がない・別の地図に替わったなど）は false（呼ぶ側が描き直す） */
    function move() {
      const m = M(); if (!at || at.map !== m.map || !m.navigating || !m.scene || !m.scene.canvas.width) return false;
      const k = m.zoom / at.zoom; let x = m.ox - at.ox * k; let y = m.oy - at.oy * k;
      if (Math.abs(k - 1) < 1e-9) { const r = window.devicePixelRatio || 1; x = Math.round(x * r) / r; y = Math.round(y * r) / r; } // 動かすだけなら、画素の境目にそろえる（文字がにじまない）
      if (!on) { on = true; pad.style.cursor = getComputedStyle(m.canvas).cursor; pad.hidden = false; m.stage.classList.add('gliding'); }
      m.canvas.style.transform = put(k, x, y); lay(m, k, x, y); moved++; return true;
    }
    /** 画面の絵を描き直した：いまの見え方が、もとになる。止まっていれば、下に敷いた絵を片づける */
    function drawn() {
      const m = M(); at = { map: m.map, zoom: m.zoom, ox: m.ox, oy: m.oy }; drew++; if (!on) return;
      m.canvas.style.transform = ''; if (m.navigating) { lay(m, 1, 0, 0); return; }
      on = false; lift(); pad.hidden = true; m.stage.classList.remove('gliding');
    }
    /** 地図の画面を閉じる */
    function close() { lift(); at = null; on = false; pad = null; }

    return { build, move, drawn, close, on: () => on, count: () => ({ moved, drew }) };
  }

  NS.MapGlide = { make };
})(window.Tsuzuri = window.Tsuzuri || {});
