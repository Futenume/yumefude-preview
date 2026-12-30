if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 地図：くわしい地図（紙）の、まわりの下絵
 *
 * くわしい地図は、見えている所と、そのすぐ外側の分しか作らない。指で大きく動かすと、その外へ出るので、次の紙ができるまでの間、
 * もとの地図を何倍にも引きのばした絵（木や地名が巨大で、ぼやけている）が見えていた。そこで、次の2つを用意する：
 *   ・まわりの下絵 … くわしい地図を出したら、続けて、まわりの広い所の絵も、画面の裏で作っておく。木も地名も、くわしい地図と同じ大きさ。
 *     次の紙ができるまでのつなぎなので、こまかさは控えめ（軽く、早くできる）。残すのは絵だけで、さわって選ぶことはできない。
 *     さらに広げて段が変わったら、木や地名が巨大に見えないように、その絵の、地形だけの分を使う
 *   ・地形だけの下絵 … それも間に合わない所には、もとの地図の、木・線・地名を除いた、地形（と国の色）だけの絵を、ぼかして敷く
 * 広く使われている地図の部品も、同じ2段がまえ：外側や行き先を先に用意し（OpenLayers の nextExtent・Leaflet の keepBuffer）、
 * 間に合わない所には、粗い段の絵を出す（OpenLayers の preload・MapLibre の prefetchZoomDelta）
 *
 * 拡大の部品（js/views/map-zoom.js）から、使う部品（z）を受け取って働く：NS.MapFar.make(z)
 */
(function (NS) {
  'use strict';
  const CELL = 4;
  const WIDE = [1.2, 0.85]; // 見えている所の外側に、どれだけ用意するか（画面の幅・高さの何倍か）
  const LEFT = 0.6; // 残りが、はじめのこの割合より少なくなったら、作り直す（指でひと払いした分を、いつも残しておく）
  const RES = 0.6; // 地形のこまかさ（地図の1単位を、何画素で）
  const DOTS = 1.4; // 絵のこまかさ（画面の CSS の1画素を、何画素で）
  const EDGE = 28; // ふちを、下の絵に溶けこませる幅（CSS の画素）
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function make(z) {
    const kit = z.kit; const M = z.m;
    let F = null; // でき上がった下絵 { canvas, scale, land 地形だけの絵（こまかさは RES）, k, f, X0, Y0, gw, gh, rev, room }
    let J = null; // 作っている下絵 { no, plan, room, rev, css, step: 'sum' 計算 → 'land' 地形 → 'draw' 木や地名, … }
    let L = null; // 地形だけの下絵 { canvas, scale, look 地形や配色の版, rev 国の色を塗った版（塗っていなければ ''） }
    let P = null; // 描いている途中の、地形だけの下絵 { it, look, rev }
    let rest = 0; // うまくいかなかったとき、この時刻までは頼まない
    let edited = false; // 下絵を作ったあとで、地図を直したか
    let seen = ''; let since = 0; // いまの地図の版と、それになった時刻

    /** 力の弱い端末では、作らない（地形だけの下絵で間に合わせる） */
    const weak = () => (navigator.deviceMemory || 4) < 2 || (navigator.hardwareConcurrency || 4) < 3;
    const free = (c) => { if (c) { c.width = 0; c.height = 0; } };

    /** 見えている所 w のまわりに用意する範囲。広すぎると時間がかかるので、マスの数が most までに収まるように縮める */
    function planOf(w) {
      const vw = w.x1 - w.x0; const vh = w.y1 - w.y0; const most = kit.coarse() ? 1.9e5 : 3.6e5; let q = 1;
      while (q > 0.1 && vw * vh * (1 + 2 * WIDE[0] * q) * (1 + 2 * WIDE[1] * q) > most) q -= 0.02;
      const a = WIDE[0] * q; const b = WIDE[1] * q; const lo = (v) => Math.floor(v / 8) * 8; const hi = (v) => Math.ceil(v / 8) * 8;
      const X0 = clamp(lo(w.x0 - vw * a), 0, w.W); const Y0 = clamp(lo(w.y0 - vh * b), 0, w.H);
      return { room: [a, b], plan: { k: w.k, X0, Y0, gw: Math.min(w.W, hi(w.x1 + vw * a)) - X0, gh: Math.min(w.H, hi(w.y1 + vh * b)) - Y0 } };
    }
    /** 範囲 r が、見えている所 w と、そのまわり（画面の a 倍・b 倍）を覆っているか */
    function holds(r, w, a, b) {
      const px = (w.x1 - w.x0) * a; const py = (w.y1 - w.y0) * b; return r.X0 <= Math.max(0, w.x0 - px) && r.Y0 <= Math.max(0, w.y0 - py) && r.X0 + r.gw >= Math.min(w.W, w.x1 + px) && r.Y0 + r.gh >= Math.min(w.H, w.y1 + py);
    }
    const plenty = (r, room, w) => r.k === w.k && holds(r, w, room[0] * LEFT, room[1] * LEFT);

    /** 見えている所 w のまわりの下絵が、足りないか（作っている途中なら、足りていることにする） */
    function short(w) {
      const m = M(); const q = z.q(); if (!q || !q.worker) { halt(); return false; } if (weak() || !NS.MapLand.usable() || rest > performance.now()) return false; const rev = z.rev(m);
      if (seen !== rev) { seen = rev; since = performance.now(); }
      if (F && F.rev !== rev) { drop(); edited = true; } // 直した後は、前の絵を見せない（直す前の姿が、ちらっと見えてしまう）
      if (J && J.rev !== rev) edited = true;
      if (J && (J.rev !== rev || J.plan.k !== w.k || !holds(J.plan, w, 0.1, 0.1))) halt(); // 作りかけは、いま見えている所を覆うなら、仕上げてから（途中でやめると、いつまでもできない）
      return !J && !(F && plenty(F, F.room, w)) && !(m.low && m.sheet.rev === rev && m.sheet.k === w.k && holds(m.sheet, w, WIDE[0], WIDE[1]));
    }
    /** 作り始めてよいほど、手が止まっているか（last … 指やマウスが最後に動いた時刻）。地図を直しているときは、直すたびに（名前なら1字ごとに）作り直さないように、長めに待つ */
    const calm = (last) => { const t = performance.now(); return edited ? t - Math.max(last, since) > 4000 : t - last > 350; };
    /** くわしい地図と同じ段の下絵が、見えている所を覆っているか */
    const fits = (w) => !!F && F.k === w.k && F.rev === z.rev(M()) && holds(F, w, 0, 0);
    /** 下絵を頼む。くわしい地図の計算が済んでから（計算する所は1つなので、先に頼むと、くわしい地図が遅れる） */
    function ask(w) {
      if (!short(w)) return; const m = M(); const { plan, room } = planOf(w); const no = z.next();
      J = { no, plan, room, rev: z.rev(m), css: z.baseView(m).zoom / w.f, step: 'sum', doc: null, it: null, canvas: null, raf: 0, stop: null, boost: 1 };
      z.q().worker.postMessage({ t: 'sheet', no, rev: z.send(m), plan, hide: kit.hidden(m.low || m) });
    }
    /** 計算する所からの返事。下絵の分なら true */
    function got(d) {
      const j = J; if (!j || j.no !== d.no || j.step !== 'sum') return false;
      if (d.t === 'error') { J = null; rest = performance.now() + 20000; return true; }
      const s = d.sheet; j.step = 'land'; d.res = RES; d.w = Math.round(s.gw * CELL * RES); d.h = Math.round(s.gh * CELL * RES); d.img = z.blank(d.w, d.h); d.mask = z.blank(d.w, d.h); const g = d.img.getContext('2d'); const k = d.mask.getContext('2d');
      j.doc = z.docOf(d);
      j.stop = NS.MapLand.paint({ key: 's' + d.no, map: s, H: d.H, B: d.B, res: RES, w: d.w, h: d.h, mask: true, later: true }, {
        band: (y0, y1, img, mask) => { NS.MapLand.put(g, img, y0, d.w, y1 - y0); NS.MapLand.put(k, mask, y0, d.w, y1 - y0); },
        done: () => { if (J !== j) return; j.stop = null; j.step = 'draw'; begin(j); }, fail: () => { if (J === j) halt(); },
      });
      if (!j.stop) halt();
      return true;
    }
    function begin(j) {
      const d = j.doc; const cs = Math.min(j.css * Math.min(M().dpr, DOTS), Math.sqrt((kit.coarse() ? 4.5e6 : 8e6) / (d.W * d.Hpx))); j.scale = cs;
      j.canvas = z.blank(Math.max(1, Math.ceil(d.W * cs)), Math.max(1, Math.ceil(d.Hpx * cs))); j.raf = requestAnimationFrame(() => draw(j));
    }
    /** 絵を描く手順：木や地名まで描いた絵と、地形（と国の色）だけの絵 */
    function* paint(j) {
      const d = j.doc; const whole = (c, scale, css) => ({ scale, css, tx: 0, ty: 0, w: c.width, h: c.height, editing: true, scene: true });
      yield* kit.steps(j.canvas.getContext('2d'), whole(j.canvas, j.scale, j.css), { slice: 'far' });
      j.land = z.blank(d.base.width, d.base.height); yield* kit.steps(j.land.getContext('2d'), whole(j.land, RES, RES), { slice: 'far', plain: true, noTrips: true, only: tints(true) });
    }
    /** 地形だけの絵に入れる物：国を中まで塗る地図なら、国の色 */
    const tints = (on) => new Set(on && kit.fill() ? M().map.areas.map((o) => 'area:' + o.id) : []);
    /** 木や地名を、手のあいたときに少しずつ描く。見せている地図の絵が、いつも先 */
    function draw(j) {
      const m = M(); if (J !== j || !m || !m.map) return; const later = () => { j.raf = requestAnimationFrame(() => draw(j)); };
      if (j.rev !== z.rev(m)) { halt(); return; }
      // 次の紙を頼んでいる間も、その絵を描き始めるまでは続ける（計算は画面の裏なので、じゃまにならない。先にできれば、待つ間に見せられる）
      if (z.drawing() || z.busy(m) || m.job || m.sceneJob || m.viewJob || m.tpart || kit.handOn(160)) { later(); return; }
      if (!m.low) { if (z.coming()) later(); else halt(); return; } // 紙が出る前に、もとの地図の大きさまで縮めた
      const budget = kit.budget(12); if (budget <= 0) { later(); return; } const t0 = performance.now(); let done = false;
      if (stale(m)) { some(m, t0 + budget); kit.used(t0); later(); return; }
      z.withDoc(j.doc, () => {
        const boost = kit.boost(); kit.boost(j.boost);
        try {
          if (!j.it) j.it = paint(j);
          while (performance.now() - t0 < budget) { const r = j.it.next(); if (r.done) { done = true; break; } kit.flush(r.value); }
        } finally { j.boost = kit.boost(); kit.boost(boost); }
      });
      kit.used(t0); if (!done) { later(); return; }
      const p = j.plan; soften(j, j.canvas, j.scale); soften(j, j.land, RES); drop(); F = { canvas: j.canvas, scale: j.scale, land: j.land, k: p.k, f: 2 ** p.k, X0: p.X0, Y0: p.Y0, gw: p.gw, gh: p.gh, rev: j.rev, room: j.room };
      z.free(j.doc); kit.freeLayer('far'); J = null; edited = false;
      if (m.low && !z.covered()) kit.draw(true); // もう外へ動かしていて、次の紙を待っている：すぐに見せる
    }
    /** ふちを、下の絵に溶けこませる（地図のはしは、そのまま） */
    function soften(j, c, scale) {
      const g = c.getContext('2d'); const p = j.plan; const r = z.root(M()); const f = 2 ** p.k; const e = EDGE / j.css * scale;
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out';
      [[p.X0 > 0, 0, 0, e, 0], [p.X0 + p.gw < r.gw * f, c.width, 0, c.width - e, 0], [p.Y0 > 0, 0, 0, 0, e], [p.Y0 + p.gh < r.gh * f, 0, c.height, 0, c.height - e]].forEach(([on, x0, y0, x1, y1]) => {
        if (!on) return; const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0) || c.width, Math.abs(y1 - y0) || c.height);
      });
      g.globalCompositeOperation = 'source-over';
    }
    /** 作りかけを、やめる。sum … まだ計算の途中のときだけ（くわしい地図を頼むと、計算する所は、そちらへ移る） */
    function halt(sum) {
      const j = J; if (!j || (sum && j.step !== 'sum')) return; J = null; if (j.raf) cancelAnimationFrame(j.raf); if (j.stop) j.stop();
      if (j.doc) z.free(j.doc); free(j.canvas); free(j.land); if (j.it) kit.freeLayer('far');
    }
    function drop() { if (F) { free(F.canvas); free(F.land); } F = null; }
    /** もとの地図に戻った（大きな絵は手放す。地形だけの下絵は小さいので、残しておく） */
    function leave() { halt(); drop(); edited = false; }
    function close() { leave(); if (L) free(L.canvas); L = null; P = null; rest = 0; }

    /** 地形だけの下絵が、いまの地図の姿か（地形・配色・レイヤー・時代） */
    const lookOf = (low) => (low.terrainRev || 0) + JSON.stringify([low.map.style, low.map.layers]);

    /** 地形だけの下絵を、描き直すか */
    const stale = (m) => !L || L.look !== lookOf(m.low || m) || (kit.fill() && L.rev !== z.rev(m));

    /**
     * もとの地図 low の、地形だけの絵を描く手順（z.withBase の中で進める）。大きく伸ばして敷くので、ぼかして、粗さを目立たなくする。
     * tint … 国の色も（数が多いと時間がかかるので、手のあいたときに）
     */
    function* bare(low, tint, rev) {
      const q = Math.min(1, Math.sqrt(1.5e6 / (low.W * low.Hpx))); const a = z.blank(Math.ceil(low.W * q), Math.ceil(low.Hpx * q));
      yield* kit.steps(a.getContext('2d'), { scale: q, tx: 0, ty: 0, w: a.width, h: a.height, editing: true, scene: true }, { plain: true, noTrips: true, only: tints(tint) }); yield a;
      const c = z.blank(a.width, a.height); const g = c.getContext('2d'); g.drawImage(a, 0, 0); if ('filter' in g) { g.filter = 'blur(1.6px)'; g.drawImage(a, 0, 0); g.filter = 'none'; } yield c; free(a);
      if (L) free(L.canvas); L = { canvas: c, scale: q, look: lookOf(low), rev: tint ? rev : '' };
    }
    /** 時刻 until まで、地形だけの下絵を描き進める */
    function some(m, until) {
      const low = m.low || m; const look = lookOf(low); const rev = z.rev(m); if (!low.base || !low.base.width) return; if (!P || P.look !== look || P.rev !== rev) P = { it: bare(low, true, rev), look, rev };
      z.withBase(() => { const boost = kit.boost(); try { do { const r = P.it.next(); if (r.done) { P = null; break; } kit.flush(r.value); } while (performance.now() < until); } finally { kit.boost(boost); } });
    }
    /** 地形だけの下絵が間に合わないうちに、いるようになった：国の色なしで、一度に描く */
    function now(m) {
      const low = m.low; if (!low.base || !low.base.width) return null; const it = bare(low, false, ''); z.withBase(() => { const boost = kit.boost(); while (!it.next().done) { /* 小さな絵なので、一度に */ } kit.boost(boost); }); return L;
    }
    /** 拡大する前に、手のあいたときに、地形だけの下絵を作っておく */
    function warm() {
      const m = M(); const q = z.q(); if (!m || !m.map || !q || !stale(m)) return; const next = () => requestAnimationFrame(() => { if (z.q() === q) warm(); });
      if (z.coming() || J || z.busy(m) || m.job || m.sceneJob || m.viewJob || m.tpart || kit.handOn(300) || document.hidden) { setTimeout(next, 200); return; }
      const budget = kit.budget(8); const t0 = performance.now(); if (budget > 0) { some(m, t0 + budget); kit.used(t0); } next();
    }
    /** くわしい地図の下に敷く絵を、下から順に：{ canvas, k 1画素の大きさ, x, y 左上 }（CSS の画素で） */
    function under(m) {
      const s = m.sheet; if (!m.low || !s) return []; const out = []; const b = L && L.look === lookOf(m.low) ? L : now(m); const at = (canvas, f, X0, Y0, scale) => out.push({ canvas, k: m.zoom * s.f / f / scale, x: m.ox + (X0 * s.f / f - s.X0) * CELL * m.zoom, y: m.oy + (Y0 * s.f / f - s.Y0) * CELL * m.zoom });
      if (b) at(b.canvas, 1, 0, 0, b.scale);
      const n = F && F.rev === z.rev(m) ? s.k - F.k : 9; // いま見せている段は、下絵より何段くわしいか
      if (n === 0 || n === -1) at(F.canvas, F.f, F.X0, F.Y0, F.scale); else if (n > 0 && n < 4) at(F.land, F.f, F.X0, F.Y0, RES);
      return out;
    }
    return { short, calm, fits, ask, got, halt, leave, close, under, warm, state: () => ({ ready: F ? { k: F.k, X0: F.X0, Y0: F.Y0, gw: F.gw, gh: F.gh } : null, step: J ? J.step : '', plain: !!M() && !stale(M()) }) };
  }

  NS.MapFar = { make };
})(window.Tsuzuri = window.Tsuzuri || {});
