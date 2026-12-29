if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 地図の「領域」（国・領地・生き物のすみかなどの範囲）の画面。計算は js/areas.js、地図そのものは js/views/map.js。
 *
 *   ・国（または国の名前）を選ぶと、その範囲が明るく光る（外側を暗くして、ふちを光らせる）
 *   ・道具「領域」：広げる・けずる（なぞる）／分ける（線を引く）／新しく作る（囲む）。地形の筆と同じ手つきで直せる
 *   ・まとめる・なくす・国の一覧
 *
 * 地図の画面から、使う部品（kit）を受け取って働く：NS.MapNation.make(kit)
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, btn, toast } = UI;
  const icon = UI.icon;
  const E = NS.MapEngine;
  const A = NS.Areas;

  const MODES = [
    { id: 'grow', label: '広げる', icon: 'expand' },
    { id: 'cut', label: 'けずる', icon: 'eraser' },
    { id: 'split', label: '分ける', icon: 'flip' },
    { id: 'new', label: '新しく作る', icon: 'polygon' },
  ];
  const LIT = 'tsuzuri.map.lit'; // 国の範囲を、一度でも光らせたか
  let told = false;
  const DIM = 'rgba(14, 18, 30, 0.42)'; // 光らせるとき、範囲の外側にかける暗さ
  const PALE = '#fbf5e6'; // けずっている所の色（紙の色）

  function make(kit) {
    const PREF = kit.pref;
    const M = () => kit.m();
    /** 地図を開いている間だけの控え：T（小マスの表）・key（いま直している国）・mode・lit（光らせる形）・paint（なぞっている所の色） */
    const st = () => { const m = M(); if (!m.nat || m.nat.map !== m.map) m.nat = { map: m.map, key: '', mode: '' }; return m.nat; };

    // ───── 表 ─────
    /** 領域の形の印（形・つながりが変わったら変わる。名前や色では変わらない） */
    function shapeSig(map) {
      const era = kit.era();
      let s = map.areas.length + ':';
      map.areas.forEach((a) => {
        let v = 0;
        a.points.forEach((p, i) => { v += p[0] * (1 + (i % 7) * 0.013) + p[1] * (1.7 + (i % 5) * 0.011); });
        (a.holes || []).forEach((r) => r.forEach((p, i) => { v += p[0] * (0.7 + (i % 3) * 0.012) + p[1] * (0.9 + (i % 4) * 0.017); }));
        s += a.id + '/' + (a.group || '') + '/' + (a.land ? 1 : 0) + (a.creature || '') + (a.gen || '') + a.points.length + '/' + v.toFixed(1) + (era ? '/' + (a.from || '') + '-' + (a.until || '') : '') + ';';
      });
      return s + '|' + era;
    }
    const revOf = (m) => (m.contentRev || 0) + '|' + kit.era();
    /** 小マスの表（形が変わっていなければ、前のものを使う） */
    function table() {
      const m = M(); const N = st();
      const tr = m.terrainRev || 0;
      const rev = revOf(m);
      if (N.T && N.rev === rev && N.tr === tr) return N.T;
      const sig = shapeSig(m.map);
      if (!N.T || N.sig !== sig || N.tr !== tr) {
        N.T = A.table(m.map, m.H, '', N.T && N.tr === tr ? N.T.land : null, kit.era() ? kit.visible : null);
        N.sig = sig; N.tr = tr;
        N.only = null; N.lit = null; N.size = null;
      } else A.refresh(N.T);
      N.rev = rev;
      return N.T;
    }
    /** key の国を直すための表：国はいつもの表、上に重ねた領域・すみかは、それだけの表 */
    function tableFor(key) {
      const T = table(); const N = st();
      if (A.indexOf(T, key) >= 0) return T;
      if (!N.only || N.only.key !== key) N.only = { key, T: A.table(M().map, M().H, key, T.land, T.see) };
      return N.only.T;
    }
    /** 表を直したあと：形の印だけ合わせておく（表は、そのまま使える） */
    function settle(T) {
      const m = M(); const N = st();
      if (T !== N.T) N.T = null; // 上に重ねた領域を直した：いつもの表は、次に使うときに作り直す
      else { N.sig = shapeSig(m.map); N.rev = revOf(m); }
      N.only = null; N.lit = null; N.size = null;
    }

    // ───── 国を探す ─────
    const areasOf = (key) => M().map.areas.filter((a) => A.keyOf(a) === key);
    /** 国の名前の文字（地図に置いてあるもの） */
    const labelOf = (key) => { const a = areasOf(key).find((x) => x.nameLabel); return (a && M().map.labels.find((l) => l.id === a.nameLabel)) || null; };
    /** 文字 lb が、どの国の名前か（国の名前でなければ ''） */
    function keyOfLabel(lb) {
      if (!lb) return '';
      const list = M().map.areas;
      const a = list.find((x) => x.nameLabel && x.nameLabel === lb.id) || (lb.group ? list.find((x) => A.keyOf(x) === lb.group) : null)
        || (lb.style === 'region' && lb.text ? list.find((x) => x.name === lb.text && !x.creature && !(x.nameLabel && M().map.labels.some((l) => l.id === x.nameLabel))) : null);
      return a ? A.keyOf(a) : '';
    }
    /** 国のまとまり（いま見えているもの） */
    const groups = () => A.groups(M().map, kit.era() ? kit.visible : null);
    const find = (key) => (key ? groups().find((g) => g.key === key) || null : null);
    const nameOf = (g) => (g && (g.name || (g.creature && kit.creatureName(g.creature)) || '')) || '名前のない領域';
    const isOver = (key) => A.indexOf(table(), key) < 0; // 国の上に重ねたもの（すみか・交易の範囲など）
    /** (x, y) の所の国・領域。いちばん上に描かれているもの。near：少しはずれた所も探す（地図の px。小さな島など） */
    function pickAt(x, y, near) {
      const m = M(); const map = m.map;
      const onLand = E.sampleH(m.H, map.gw, map.gh, map.cell, x, y) > 0;
      for (let i = map.areas.length - 1; i >= 0; i--) {
        const a = map.areas[i];
        if ((a.land && !onLand) || !kit.visible(a)) continue;
        if (A.inside(x, y, a)) return A.keyOf(a);
      }
      const T = table();
      const g = A.at(T, x, y);
      if (g || !near) return g ? g.key : '';
      let best = null;
      const r = Math.ceil(near / T.px);
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const d = Math.hypot(dx, dy) * T.px;
          if (d > near || (best && d >= best.d)) continue;
          const q = A.at(T, x + dx * T.px, y + dy * T.px);
          if (q) best = { d, key: q.key };
        }
      }
      return best ? best.key : '';
    }

    // ───── 広さ ─────
    function sizeOf(key) {
      const N = st(); const T = table();
      const i = A.indexOf(T, key);
      if (i < 0) return areasOf(key).reduce((n, a) => n + kit.areaKm2(a), 0);
      const scale = kit.scaleSig();
      if (!N.size || N.size.scale !== scale) N.size = { scale, list: A.sizes(T, kit.subRowKm2()) };
      return N.size.list[i] || 0;
    }
    function compare(km2) {
      const r = km2 / 377975;
      return r >= 0.95 && r <= 1.05 ? '日本とほぼ同じ' : r > 1 ? `日本の約${r < 10 ? Math.round(r * 10) / 10 : Math.round(r)}倍` : `日本の約${Math.max(1, Math.round(r * 100))}%`;
    }

    // ───── 光らせる ─────
    /** いま光らせる国（なければ ''） */
    function litKey() {
      const m = M();
      if (PREF.tool === 'area') {
        if (mode() !== 'new') return st().key;
        const a = m.newArea && !m.draft && !(m.freehand && m.freehand.active) ? m.map.areas.find((x) => x.id === m.newArea) : null; // 描いたばかりの領域（次を描き始めるまで）
        return a ? A.keyOf(a) : '';
      }
      if (m.sel.length !== 1) return '';
      const s = m.sel[0];
      if (s.k === 'area') { const a = m.map.areas.find((x) => x.id === s.id); return a ? A.keyOf(a) : ''; }
      if (s.k === 'label') return keyOfLabel(m.map.labels.find((x) => x.id === s.id));
      return '';
    }
    function litShape(key) {
      const T = table(); const N = st();
      if (N.lit && N.lit.key === key && N.lit.T === T) return N.lit;
      const own = areasOf(key).filter(kit.visible);
      if (!own.length) return null;
      const over = A.indexOf(T, key) < 0;
      const rings = over && !own[0].land ? [].concat(...own.map((a) => A.ringsOf(a))) : A.outline(over ? tableFor(key) : T, key);
      if (!rings.length) return null;
      const path = new Path2D(); const dim = new Path2D();
      dim.rect(0, 0, M().W, M().Hpx);
      let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
      rings.forEach((r) => {
        [path, dim].forEach((p) => { r.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); });
        r.forEach((q) => { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; });
      });
      N.lit = { key, T, path, dim, box: [x0, y0, x1, y1] };
      return N.lit;
    }
    /** 選んだ国を光らせる（地図の印の、いちばん下に描く。地図の座標） */
    function drawUnder(ctx) {
      const key = litKey();
      const L = key && litShape(key);
      if (L) {
        if (!told) { told = true; if (!UI.lsGet(LIT, false)) UI.lsSet(LIT, true); } // もう知っている人には、「国を押すと光る」のヒント（js/tips.js）を出さない
        const z = M().zoom;
        ctx.save();
        ctx.setLineDash([]);
        ctx.lineJoin = 'round';
        ctx.fillStyle = DIM;
        ctx.fill(L.dim, 'evenodd');
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        ctx.lineWidth = 9 / z;
        ctx.stroke(L.path);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4 / z;
        ctx.stroke(L.path);
        ctx.strokeStyle = '#1d4fd8';
        ctx.lineWidth = 1.4 / z;
        ctx.stroke(L.path);
        ctx.restore();
      }
      drawPaint(ctx);
      drawCutLine(ctx);
      if (sample()) { // 筆の大きさを変えている間：地図の真ん中に、今の大きさの輪を見せる
        const c = kit.center(); const z = M().zoom;
        ctx.save();
        ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(c[0], c[1], size(), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)'; ctx.fill();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4 / z; ctx.stroke();
        ctx.strokeStyle = '#1b1b1b'; ctx.lineWidth = 1.6 / z; ctx.stroke();
        ctx.restore();
      }
    }
    const sample = () => !!st().sample;
    function showSize() {
      const N = st();
      clearTimeout(N.sample);
      N.sample = setTimeout(() => { N.sample = 0; if (M() && st() === N) kit.draw(true); }, 900);
      kit.draw(true);
    }
    /** 光らせている・なぞった所を見せている間は、地図の絵の一部だけを貼り直すことはできない（map.js の ringOnlyOverlay） */
    const busy = () => !!(st().paint || sample() || (M().drag && M().drag.kind === 'nation') || litKey());

    // ───── なぞっている所の色 ─────
    // 画面と同じ大きさの画像に、動いた分だけを描き足し、陸の形で切り抜く。離したあとは、地図の絵を描き直し終えるまで残しておく
    function paintStart(color, land) {
      const m = M(); const N = st();
      const v = kit.view();
      const old = N.paint;
      const c = document.createElement('canvas');
      c.width = v.w; c.height = v.h;
      if (old) { // 前になぞった所が、まだ地図の絵に入っていない：いっしょに見せ続ける
        const k = v.scale / old.view.scale;
        c.getContext('2d').drawImage(old.canvas, v.tx - old.view.tx * k, v.ty - old.view.ty * k, old.view.w * k, old.view.h * k);
        old.canvas.width = 0; old.canvas.height = 0;
      }
      N.paint = { canvas: c, view: v, color, land: land && !kit.layerHidden('terrain'), mask: m.mask, sig: '', held: false };
    }
    function paintSeg(a, b, r) {
      const m = M(); const P = st().paint;
      if (!P) return;
      const g = P.canvas.getContext('2d');
      const { scale: S, tx, ty, w, h: hh } = P.view;
      const x0 = Math.max(0, Math.floor(tx + (Math.min(a[0], b[0]) - r) * S) - 2); const x1 = Math.min(w, Math.ceil(tx + (Math.max(a[0], b[0]) + r) * S) + 2);
      const y0 = Math.max(0, Math.floor(ty + (Math.min(a[1], b[1]) - r) * S) - 2); const y1 = Math.min(hh, Math.ceil(ty + (Math.max(a[1], b[1]) + r) * S) + 2);
      if (x1 <= x0 || y1 <= y0) return;
      g.save();
      g.beginPath(); g.rect(x0, y0, x1 - x0, y1 - y0); g.clip();
      g.setTransform(S, 0, 0, S, tx, ty);
      g.strokeStyle = P.color; g.lineCap = 'round'; g.lineJoin = 'round'; g.lineWidth = r * 2;
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0] + (a[0] === b[0] && a[1] === b[1] ? 0.01 : 0), b[1]); g.stroke();
      if (P.land && m.mask) { g.globalCompositeOperation = 'destination-in'; g.drawImage(m.mask, 0, 0, m.W, m.Hpx); }
      g.restore();
    }
    function dropPaint() {
      const N = st();
      if (N.paint) { N.paint.canvas.width = 0; N.paint.canvas.height = 0; }
      N.paint = null;
    }
    function drawPaint(ctx) {
      const N = st(); const P = N.paint;
      if (!P) return;
      // 地図の絵が、直したあとの形で描き終わった（または、元に戻すなどで形が変わった）ら、色はもう要らない
      if (P.held && (kit.fresh() || P.sig !== shapeSig(M().map))) { dropPaint(); return; }
      const v = P.view;
      ctx.save();
      ctx.globalAlpha = P.color === PALE ? 0.66 : 0.58;
      ctx.drawImage(P.canvas, -v.tx / v.scale, -v.ty / v.scale, v.w / v.scale, v.h / v.scale);
      ctx.restore();
    }
    /** 分ける線（引いている間） */
    function drawCutLine(ctx) {
      const d = M().drag;
      if (!d || d.kind !== 'nation' || d.mode !== 'split' || !d.moved) return;
      const z = M().zoom;
      const line = () => { ctx.beginPath(); d.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); };
      ctx.save();
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)'; ctx.lineWidth = 6 / z; line();
      ctx.strokeStyle = '#c4382a'; ctx.lineWidth = 2.6 / z; ctx.setLineDash([9 / z, 6 / z]); line();
      ctx.restore();
    }

    // ───── 道具「領域」 ─────
    const drawn = (a) => a.points && a.points.length > 2;
    const has = () => M().map.areas.some(drawn);
    const hasNation = () => M().map.areas.some((a) => drawn(a) && !a.creature); // 国や領地（生き物のすみかは数えない）
    const word = () => (hasNation() ? '国' : '領域');
    /** いまのやり方。国や領地が1つもない地図・人物の「国籍」のために来たときは「新しく作る」から */
    function mode() {
      const N = st();
      if (!N.mode) N.mode = M().errand || !hasNation() ? 'new' : (MODES.some((x) => x.id === PREF.area.mode) ? PREF.area.mode : 'grow');
      return N.mode;
    }
    /** 道具を選び直したとき（やり方を、初めの決まりで選び直す） */
    function enter() { const N = st(); if (!N.hold) { N.mode = ''; N.sure = false; } N.hold = false; if (N.key && !find(N.key)) N.key = ''; mode(); }
    function setMode(id) {
      const N = st();
      if (M().draft) kit.finishDraft();
      N.mode = id;
      if (id !== 'new') M().newArea = null;
      PREF.area.mode = id; kit.savePref();
      kit.renderInspector(); kit.updateHint(); kit.draw(true);
    }
    /** 国 key を、やり方 md で直し始める（国の箱のボタンから） */
    function start(md, key) {
      const N = st();
      N.key = key; N.mode = md; N.hold = true;
      N.sure = true; // したいことを選んで来た（はじめの説明は出さない）
      PREF.area.mode = md; kit.savePref();
      M().newArea = null;
      kit.tall(false);
      kit.setTool('area', true);
    }
    /** 筆の半径（画面の上での px）。地図を大きくして見ているときほど、細かく直せる */
    const brush = () => Math.max(4, Math.min(60, +PREF.area.brush || (coarse() ? 16 : 12)));
    const coarse = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    /** 筆の半径（地図の px） */
    const size = () => Math.max(2.5, brush() / (M().zoom || 1));
    /** 筆の輪の半径（地図の px。輪を出さないやり方なら 0） */
    const ring = () => (PREF.tool === 'area' && (mode() === 'grow' || mode() === 'cut') && has() ? size() : 0);
    function sizeBy(f) { PREF.area.brush = Math.round(Math.max(4, Math.min(60, brush() * f)) * 10) / 10; }

    /** 押した（map.js の onDown から）。自分の仕事なら true */
    function down(w) {
      const m = M();
      const md = mode();
      UI.hideToast(); // 前の知らせが、直したい所に重ならないように
      if (md === 'new') return false;
      if (kit.layerLocked('areas')) { toast('領域のレイヤーが隠れているか、ロックされています'); return true; }
      if (!has()) { toast('まだ国や領域がありません。「新しく作る」で囲むか、「自動で国に分ける」で作れます'); return true; }
      m.drag = { kind: 'nation', mode: md, start: w, pts: [[w.x, w.y]], moved: false, r: size(), key: '' };
      return true;
    }
    /** なぞり始めたとき：どの国を直すのかを決める */
    function begin(d) {
      const N = st();
      const under = pickAt(d.start.x, d.start.y, d.r);
      if (d.mode === 'split') return true;
      d.under = under;
      const key = N.key && find(N.key) ? N.key : under;
      if (!key) {
        if (d.mode === 'grow') { toast('先に、広げたい国を押してください'); return false; }
        d.key = '';
      } else {
        d.key = key;
        if (N.key !== key) { N.key = key; d.chose = true; }
      }
      const g = find(d.key);
      paintStart(d.mode === 'cut' ? PALE : g.color, g ? g.land : true);
      paintSeg(d.pts[0], d.pts[0], d.r);
      return true;
    }
    function move(w) {
      const m = M(); const d = m.drag;
      if (d.dead) return;
      if (!d.moved) {
        if (Math.hypot(w.sx - d.start.sx, w.sy - d.start.sy) < 5) return;
        d.moved = true;
        if (!begin(d)) { d.dead = true; return; }
      }
      const last = d.pts[d.pts.length - 1];
      const gap = Math.max(1.5 / m.zoom, d.mode === 'split' ? 2 / m.zoom : d.r * 0.12);
      if (Math.hypot(w.x - last[0], w.y - last[1]) >= gap) {
        d.pts.push([w.x, w.y]);
        if (d.mode !== 'split') paintSeg(last, [w.x, w.y], d.r);
      }
      kit.draw(true);
    }
    /** Esc：なぞりかけならやめる。そうでなければ、国の選びを外す（どちらもなければ false） */
    function escape() {
      const m = M(); const N = st();
      if (m.drag && m.drag.kind === 'nation') { cancel(); return true; }
      if (!N.key || mode() === 'new') return false;
      N.key = ''; m.newArea = null;
      kit.renderInspector(); kit.updateHint();
      return true;
    }
    /** 2本目の指が触れた・Esc：なぞりかけをやめる */
    function cancel() { const m = M(); if (m.drag && m.drag.kind === 'nation') { if (m.drag.moved) dropUnheld(); m.drag = null; } }
    function dropUnheld() { const P = st().paint; if (P && !P.held) dropPaint(); }
    /** 離した。押しただけなら国を選び、なぞったなら範囲を直す */
    function up(d) {
      const m = M(); const N = st();
      if (d.dead) { kit.draw(true); return; }
      if (!d.moved) {
        const key = pickAt(d.start.x, d.start.y, 14 / m.zoom);
        if (key) N.key = key; else if (!N.key) toast('国や領域の中を押すと、選べます');
        kit.renderInspector(); kit.draw(true);
        return;
      }
      if (d.mode === 'split') { splitBy(d); return; }
      const grow = d.mode === 'grow';
      const run = (key) => { const T = key ? tableFor(key) : table(); return { T, C: grow ? A.grow(T, key, d.pts, d.r) : A.erase(T, d.pts, d.r, key) }; };
      let R = run(d.key);
      // けずる：光っている国に触れていなければ、なぞり始めた所の国をけずる
      if (!grow && d.key && !R.C.before.size && d.under && d.under !== d.key) { N.key = d.under; R = run(d.under); }
      if (!R.C.before.size) {
        dropUnheld();
        const T = R.T;
        if (grow && !d.pts.some((p) => { const g = A.at(T, p[0], p[1]); return g && g.key === d.key; })) toast('海の上は、国の範囲になりません（陸をなぞってください）');
        kit.renderInspector(); kit.draw(true);
        return;
      }
      commit(R.T, R.C);
    }
    /** 表の変わりを、地図に移す。描き直し終えるまでは、前の絵となぞった色を見せておく */
    function commit(T, C, quiet) {
      const m = M(); const N = st();
      kit.pushUndo();
      const info = A.apply(T, C);
      settle(T);
      const P = N.paint;
      if (P) { P.held = true; P.sig = shapeSig(m.map); }
      if (N.key && !m.map.areas.some((a) => A.keyOf(a) === N.key)) N.key = '';
      kit.changed();
      kit.renderInspector();
      if (!quiet) {
        const gone = info.gone.filter(Boolean);
        if (gone.length) toast(`範囲がなくなったので、「${gone.join('」「')}」は消えました`, null, { label: '元に戻す', onClick: kit.undo });
      }
      return info;
    }
    /** 線で分ける */
    function splitBy(d) {
      const m = M(); const N = st();
      const T0 = table();
      const n = new Map();
      for (let i = 1; i < d.pts.length; i++) {
        const a = d.pts[i - 1]; const b = d.pts[i];
        const k = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / T0.px));
        for (let s = 0; s < k; s++) { const g = A.at(T0, a[0] + (b[0] - a[0]) * s / k, a[1] + (b[1] - a[1]) * s / k); if (g) n.set(g.key, (n.get(g.key) || 0) + 1); }
      }
      const most = Array.from(n).sort((a, b) => b[1] - a[1])[0];
      const key = N.key && (isOver(N.key) || (n.get(N.key) || 0) > 2) ? N.key : most ? most[0] : pickAt(d.start.x, d.start.y);
      const own = find(key);
      if (!own) { toast('国を横切るように、端から端まで線を引いてください'); kit.draw(true); return; }
      const T = tableFor(key);
      const g = { key: E.sid(), name: own.gen === 'country' || !own.name ? (own.gen === 'country' ? '新しい国' : '') : own.name + '（分けた所）', color: freeColor(T0, key), opacity: own.opacity, land: own.land, gen: own.gen };
      if (own.creature) g.creature = own.creature;
      const C = A.split(T, key, d.pts, g);
      if (!C.before.size) { N.key = key; toast(`「${nameOf(own)}」を横切るように、端から端まで線を引いてください`); kit.renderInspector(); kit.draw(true); return; }
      N.key = g.key;
      const info = commit(T, C, true);
      const ar = info && areasOf(g.key)[0];
      if (ar) { m.newArea = ar.id; m.newWhy = 'split'; kit.renderInspector(); }
      toast(`「${nameOf(own)}」を2つに分けました`, null, { label: '元に戻す', onClick: kit.undo });
    }
    /** となりの国と違う色 */
    function freeColor(T, key) {
      const all = (E.COUNTRY_COLORS || []).concat(kit.colors);
      const i = A.indexOf(T, key);
      const near = i < 0 ? [] : A.neighbors(T, i).map((q) => T.list[q].color).concat(T.list[i].color);
      const used = T.list.map((g) => g.color);
      return all.find((c) => !used.includes(c)) || all.find((c) => !near.includes(c)) || all[0];
    }

    // ───── まとめる・なくす・切り取る ─────
    function mergeInto(key, from) {
      const T = table();
      const a = find(key); const b = find(from);
      const C = A.merge(T, key, from);
      if (!C.before.size) return;
      kit.clearSel();
      M().newArea = null;
      commit(T, C, true);
      if (PREF.tool === 'area') { st().key = key; kit.renderInspector(); } else kit.select(key);
      toast(`「${nameOf(b)}」を「${nameOf(a)}」にまとめました`, null, { label: '元に戻す', onClick: kit.undo });
    }
    function mergeDialog(key) {
      const T = table(); const i = A.indexOf(T, key);
      if (i < 0) return;
      const own = T.list[i];
      const near = A.neighbors(T, i).map((q) => T.list[q]);
      const rest = T.list.filter((g) => g !== own && !near.includes(g) && g.areas.length);
      let close = null;
      UI.hideToast();
      const row = (list) => h('div', { class: 'nat-chips' }, list.map((g) => h('button', { type: 'button', class: 'chip nat-chip', onclick: () => { if (close) close(); mergeInto(key, g.key); } }, dot(g.color), h('span', null, nameOf(g)))));
      close = UI.modal({
        title: `「${nameOf(own)}」にまとめる`, light: true,
        body: h('div', { class: 'stack' },
          h('p', null, `選んだ国が「${nameOf(own)}」の一部になります。「元に戻す」で戻せます。`),
          near.length ? h('div', { class: 'stack-sm' }, h('div', { class: 'field-label' }, 'となりの国'), row(near)) : null,
          rest.length ? h('details', { class: 'nat-more', open: !near.length }, h('summary', null, near.length ? 'はなれた国' : '国を選ぶ'), row(rest)) : null),
        actions: [{ label: 'やめる', ghost: true }],
      });
    }
    /** 国をなくす（範囲・国境・名前。元に戻せる）。keys：いくつでも */
    function removeKeys(keys) {
      const m = M(); const T = table();
      keys.forEach((key) => {
        const own = areasOf(key);
        if (!own.length) return;
        if (A.indexOf(T, key) >= 0) { A.apply(T, A.drop(T, key)); return; }
        const lb = labelOf(key);
        m.map.areas = m.map.areas.filter((a) => A.keyOf(a) !== key);
        if (lb) m.map.labels = m.map.labels.filter((l) => l !== lb);
      });
      settle(T);
      const N = st();
      if (N.key && !m.map.areas.some((a) => A.keyOf(a) === N.key)) N.key = '';
    }
    function removeAsk(key) {
      const g = find(key);
      if (!g) return;
      kit.pushUndo();
      kit.clearSel();
      removeKeys([key]);
      kit.changed();
      kit.renderInspector();
      toast(`「${nameOf(g)}」をなくしました`, null, { label: '元に戻す', onClick: kit.undo });
    }
    /** いま描いた領域 ar が、下の国とどれくらい重なっているか（0〜1） */
    function overlap(ar) {
      const T = table();
      if (A.indexOf(T, A.keyOf(ar)) >= 0) return 0;
      let n = 0; let hit = 0;
      A.eachCell(T, A.ringsOf(ar), (k) => { if (T.land[k] !== 1) return; n++; if (T.lab[k] >= 0) hit++; });
      return n ? hit / n : 0;
    }
    /** 上に重ねた領域 ar を、下の国から切り取って、独立した国にする */
    function carveOut(ar) {
      const m = M(); const T = table(); const N = st();
      if (A.indexOf(T, A.keyOf(ar)) >= 0) return;
      const under = T.list.find((g) => g.gen === 'country');
      kit.pushUndo();
      const lb = labelOf(A.keyOf(ar));
      m.map.areas = m.map.areas.filter((a) => a !== ar);
      const g = { key: E.sid(), name: ar.name || (under ? '新しい国' : ''), color: ar.color, opacity: under ? under.opacity : ar.opacity, land: true, gen: under ? 'country' : '' };
      if (lb) { m.map.labels = m.map.labels.filter((l) => l !== lb); }
      const C = A.carve(T, A.ringsOf(ar)[0], g);
      A.apply(T, C);
      settle(T);
      N.key = g.key;
      const made = areasOf(g.key)[0];
      m.newArea = made ? made.id : null; m.newWhy = 'carve';
      kit.changed();
      kit.renderInspector();
      toast(`「${g.name || '新しい領域'}」を、独立した国にしました`, null, { label: '元に戻す', onClick: kit.undo });
    }
    /** 国の名前を変える（飛び地と、地図に置いた国名も） */
    function rename(key, v) {
      areasOf(key).forEach((a) => { a.name = v; });
      const lb = labelOf(key);
      if (lb) lb.text = v;
    }

    /** 国の名前の文字を、国の中の空いている所に置く（文字だけを消したあと、もう一度出すとき） */
    function showName(key) {
      const m = M(); const g = find(key); const T = tableFor(key);
      const p = g && A.spot(T, A.indexOf(T, key), g.name, null);
      if (!p) return;
      const r1 = (v) => Math.round(v * 10) / 10;
      const lb = { id: 'lb' + E.sid(), x: r1(p.x), y: r1(p.y), text: g.name, style: 'region', size: p.fs, rotation: p.rot || 0, vertical: false, curve: 0, group: key };
      if (g.gen) lb.gen = g.gen;
      m.map.labels = m.map.labels.concat([lb]);
      areasOf(key).forEach((a) => { a.nameLabel = lb.id; });
    }

    // ───── 「詳細」に出すもの ─────
    const dot = (color) => h('span', { class: 'nat-dot', style: { background: color }, 'aria-hidden': 'true' });
    /** 選んだ国の見出し：名前・広さと、範囲を直すボタン */
    function head(key) {
      const g = find(key);
      if (!g) return null;
      const over = isOver(key);
      const km2 = sizeOf(key);
      const many = table().list.filter((x) => x.areas.length).length > 1;
      return h('div', { class: 'nat-head' },
        h('div', { class: 'nat-title' }, dot(g.color), h('strong', null, nameOf(g)),
          btn('一覧へ', { icon: 'rows', small: true, ghost: true, class: 'nat-back', title: '国・領域の一覧に戻る', onClick: () => { PREF.tab = 'nation'; kit.savePref(); kit.clearSel(); kit.tall(true); kit.renderInspector(); kit.draw(true); kit.setSheet(true); } })),
        h('p', { class: 'small nat-lit' }, '光っている所が範囲です。', km2 > 0 ? h('span', { class: 'nat-size', title: '面積' }, '約' + kit.fmtArea(km2) + '（' + compare(km2) + '）') : null),
        h('div', { class: 'nat-tiles' },
          tile('広げる', 'expand', 'なぞった所まで、この範囲を広げる', () => start('grow', key)),
          tile('けずる', 'eraser', 'なぞった所を、この範囲からはずす', () => start('cut', key)),
          tile('分ける', 'flip', '線を引いて、2つに分ける', () => start('split', key)),
          !over && many ? tile('まとめる', 'link', 'ほかの国を、この国にまとめる', () => mergeDialog(key)) : null));
    }
    const tile = (label, ic, title, onclick) => h('button', { type: 'button', class: 'nat-tile', title, onclick }, icon(ic, 18), h('span', null, label));
    /** 国・領域の一覧。押すと、その国を選んで光らせ、見える所へ寄せる */
    function list(onPick, on) {
      const gs = groups().map((g) => ({ g, km2: sizeOf(g.key) })).sort((a, b) => b.km2 - a.km2);
      return h('div', { class: 'nat-list' }, gs.map(({ g, km2 }) => h('button', { type: 'button', class: 'nat-row' + (on === g.key ? ' active' : ''), dataset: { key: g.key }, onclick: () => onPick(g.key) },
        dot(g.color), h('span', { class: 'nat-name' }, nameOf(g), g.creature ? h('span', { class: 'small muted' }, '（すみか）') : null), h('span', { class: 'small nat-km' }, km2 > 0 ? kit.fmtArea(km2) : ''))));
    }
    /** 「詳細」のタブ「国・領域」：色の塗り方・国の一覧・国を足すボタン */
    function tab() {
      const parts = [];
      if (has()) {
        const now = kit.look();
        parts.push(UI.field('国・領域の塗り方', h('div', { class: 'nat-look2', role: 'group', 'aria-label': '国・領域の塗り方' }, [['fill', '中まで塗る'], ['edge', 'ふちだけ塗る']].map(([v, l]) => h('button', {
          type: 'button', class: 'nat-pick' + (now === v ? ' active' : ''), dataset: { look: v }, 'aria-pressed': String(now === v), onclick: () => { if (now !== v) kit.setLook(v); },
        }, l)))));
        parts.push(h('p', { class: 'small nat-lit' }, word() + 'を押すと、その範囲が地図で光ります。'));
        parts.push(list((key) => { kit.select(key); kit.setSheet(true); setTimeout(() => { if (M()) show(key); }, 0); }, ''));
      } else parts.push(h('p', { class: 'small' }, 'この地図には、まだ国や領域がありません。国に分けると、どこまでがどの国かを、色で見分けられます。'));
      parts.push(h('div', { class: 'nat-acts' },
        has() ? btn('範囲を直す', { icon: 'polygon', small: true, title: '道具「領域」で、広げる・けずる・分ける', onClick: () => { kit.tall(false); kit.setTool('area', true); if (mode() === 'new') setMode('grow'); } }) : null,
        btn('新しく作る', { icon: 'pen', small: true, title: '国や領地の形を、なぞって囲む', onClick: () => start('new', '') }),
        btn('自動で国に分ける', { icon: 'flag', small: true, title: '陸を、山や川を境にして国に分け、国境・国名・首都を付けます', onClick: kit.countriesDialog })));
      return parts;
    }
    /** はじめて「領域」を開いたときの、短い説明 */
    function intro() {
      if (M().errand || M().newArea || st().sure) return null; // することが、もう決まっている
      if (UI.lsGet('tsuzuri.map.areaIntro', false) || document.documentElement.classList.contains('touring')) return null;
      const box = h('div', { class: 'nat-intro' },
        h('strong', null, '「領域」は、国や領地の範囲です'),
        h('ol', null,
          h('li', null, hasNation() ? '国を押すと、範囲が光ります。' : '国にしたい所を、' + (coarse() ? '指' : 'ドラッグ') + 'で囲みます。'),
          h('li', null, hasNation() ? 'なぞると、そこまで国が広がります。' : '名前を付けると、できあがりです。'),
          h('li', null, '間違えても「元に戻す」で戻せます。')),
        btn('わかった', { small: true, primary: true, onClick: () => { UI.lsSet('tsuzuri.map.areaIntro', true); kit.renderInspector(); M().inspector.scrollTop = 0; } }));
      return box;
    }
    const how = (md) => ({
      grow: `なぞった所まで広がります。ほかの${word()}を押すと替わります。`,
      cut: 'なぞった所が、範囲からはずれます。',
      split: '横切る線を引くと、2つに分かれます。',
    })[md];
    const first = (md) => ({
      grow: `広げたい${word()}を押すか、その中から外へなぞってください。`,
      cut: 'けずりたい所を、なぞってください。',
      split: `分けたい${word()}を横切るように、線を引いてください。`,
    })[md];
    /** 道具「領域」の設定 */
    function pane() {
      const m = M(); const N = st(); const md = mode();
      const parts = [];
      const it = intro();
      if (it) parts.push(it);
      const box = m.newArea ? kit.newBox() : null; // 作ったばかりの国の名前（次にすることなので、いちばん上に）
      if (box) parts.push(box);
      else if (m.errand) parts.push(kit.errandBox()); // だれのために来たか
      parts.push(h('div', { class: 'nat-modes', role: 'group', 'aria-label': '領域の直し方' }, MODES.map((x) => h('button', {
        type: 'button', class: 'nat-mode' + (md === x.id ? ' active' : ''), dataset: { mode: x.id }, 'aria-pressed': md === x.id ? 'true' : 'false', onclick: () => setMode(x.id),
      }, icon(x.icon, 18), x.id === 'new' ? h('span', null, '新しく', h('wbr'), '作る') : h('span', null, x.label)))));
      if (md === 'new') return parts.concat(kit.newPane(!!box));
      if (!has()) {
        parts.push(h('p', { class: 'small' }, 'この地図には、まだ国や領域がありません。「新しく作る」で囲むか、陸を自動で国に分けられます。'),
          btn('自動で国に分ける', { icon: 'flag', small: true, onClick: kit.countriesDialog }));
        return parts;
      }
      const g = find(N.key);
      if (!box) parts.push(h('p', { class: 'small nat-now' }, g ? [dot(g.color), h('strong', null, nameOf(g)), '：', how(md)] : first(md)));
      if (md !== 'split') parts.push(h('div', { class: 'nat-size-row' }, h('span', { class: 'field-label' }, '筆の大きさ'), kit.range(brush(), 4, 60, 1, (v) => { PREF.area.brush = v; kit.savePref(); showSize(); }, (v) => Math.round(v))));
      parts.push(h('div', { class: 'nat-acts' },
        g ? btn('名前・色など', { icon: 'pen', small: true, onClick: () => { kit.setTool('select'); kit.select(g.key); kit.setSheet(true); } }) : null,
        g && !isOver(g.key) && table().list.filter((x) => x.areas.length).length > 1 ? btn('まとめる', { icon: 'link', small: true, onClick: () => mergeDialog(g.key) }) : null,
        btn('終わる', { icon: 'check', small: true, onClick: () => { kit.setTool('select'); if (NS.Shape.drawers()) kit.setSheet(false); } })));
      parts.push(h('div', { class: 'stack-sm' }, h('div', { class: 'field-label' }, `直す${word()}を、名前で選ぶ`),
        list((key) => { N.key = key; m.newArea = null; show(key); kit.renderInspector(); kit.draw(true); }, N.key)));
      return parts;
    }
    /** 国 key が見える所に来るよう、地図を動かす（全部見えていれば、そのまま） */
    function show(key) {
      const L = litShape(key);
      if (L) kit.reveal(L.box);
    }
    /** 地図の下の短い説明 */
    function hint(touch) {
      const md = mode(); const N = st();
      if (md === 'new' || !has()) return '';
      const by = touch ? '指で' : '';
      const g = find(N.key);
      if (!g) return first(md);
      return { grow: `${by}なぞった所まで「${nameOf(g)}」が広がります。ほかの${word()}を押すと替わります`, cut: `${by}なぞった所が「${nameOf(g)}」からはずれます`, split: `「${nameOf(g)}」を横切る線を引くと、2つに分かれます` }[md];
    }

    return {
      MODES, table, pickAt, find, nameOf, keyOfLabel, labelOf, areasOf, isOver, sizeOf, compare, litKey, drawUnder, busy, mode, setMode, enter, start, ring, sizeBy,
      down, move, up, cancel, escape, showName, removeKeys, removeAsk, overlap, carveOut, rename, head, list, tab, pane, show, hint, dot, groups, has, hasNation, dropPaint, painting: () => !!st().paint,
      get key() { return st().key; }, set key(k) { st().key = k; },
    };
  }

  NS.MapNation = { make, MODES };
})(window.Tsuzuri = window.Tsuzuri || {});
