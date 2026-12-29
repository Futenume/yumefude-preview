if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 地図の「領域」（国・領地・生き物のすみかなどの範囲）を直す計算。画面には関わらない（Node でも動く）。
 *
 *   ・広げる（grow）   … なぞった所を、その国の範囲にする。となりの国は、そのぶんせまくなる（境が動く）
 *   ・けずる（erase）  … なぞった所を、どの国のものでもなくする
 *   ・分ける（split）  … 引いた線で、国を2つに分ける
 *   ・切り取る（carve）… 囲んだ所を、下の国から切り取って、新しい国にする
 *   ・まとめる（merge）… 2つの国を1つにする
 *
 * しくみ：地図の1マスを 2×2 に分けた「小マス」の表に、どの国のものかを書いておく（table）。なぞるたびに表を書きかえ、
 * 変わった国だけ、表から形（輪）を作り直す（apply）。国境の線は、変わった所だけを引き直して前の線につなぐ。
 * なぞっていない所の国の形・国境の線・名前には触れない。
 *
 * 領域の形：{ id, points（外の輪）, holes?（中の穴。別の国がすっぽり入っている所）, color, opacity, name, land, group, nameLabel, gen }。
 * 同じ group の領域は、1つの国（島などの飛び地）。
 */
(function (global) {
  'use strict';
  const NS = global.Tsuzuri = global.Tsuzuri || {};
  const eng = () => NS.MapEngine;

  const SUB = 2; // 1マスを縦横いくつに分けるか
  const SHORE = 5; // 陸だけを塗る国が、海にはみ出してよい小マスの数（海岸のぎりぎりまで塗れるように。塗りは陸の形で切り抜く）
  const CRUMB = 24; // これより小さい切れはし（小マスの数）は、なぞった国に入れる
  const MIN_RING = 14; // これより小さい輪（小マスの数）は作らない
  const OVERLAP = 0.12; // 下の国とこれより多く重なっている領域は「上に重ねたもの」（境を分け合わない）

  const keyOf = (a) => a.group || a.id;
  /** 国（自動で分けた国・飛び地や穴のある国）か。境をほかの国や国境の線と分け合っているので、つかんで動かしたり、頂点を引っぱったりはしない */
  const fixed = (a) => !!(a && (a.gen === 'country' || a.group || (a.holes && a.holes.length)));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const round1 = (v) => Math.round(v * 10) / 10;

  // ───── 形 ─────
  /** 頂点をなめらかにつないだ輪（地図に描くときと同じ、Catmull–Rom の曲線） */
  function smooth(pts, step) {
    const n = pts.length;
    if (n < 3) return pts.slice();
    const out = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n]; const p1 = pts[i]; const p2 = pts[(i + 1) % n]; const p3 = pts[(i + 2) % n];
      const k = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
      for (let j = 0; j < k; j++) {
        const t = j / k; const t2 = t * t; const t3 = t2 * t;
        out.push([
          0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
        ]);
      }
    }
    return out;
  }
  /** 点が輪の中か（輪が自分と重なっている所も中。描くときの塗り方と同じ） */
  function inRing(x, y, pts) {
    let c = 0;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i]; const b = pts[j];
      if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c += a[1] > b[1] ? 1 : -1;
    }
    return c !== 0;
  }
  /** 点が領域の中か（穴の中は外） */
  function inside(x, y, ar) {
    return ar.points.length > 2 && inRing(x, y, ar.points) && !(ar.holes && ar.holes.some((h) => inRing(x, y, h)));
  }
  /** 輪の中の小マスごとに fn(k)。rings[0] が外の輪、そのあとは穴 */
  function eachCell(T, rings, fn) {
    const { w, h, px } = T;
    let y0 = Infinity; let y1 = -Infinity;
    rings.forEach((r) => r.forEach((p) => { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }));
    const r0 = Math.max(0, Math.ceil(y0 / px - 0.5)); const r1 = Math.min(h - 1, Math.floor(y1 / px - 0.5));
    if (!(r1 >= r0)) return;
    const rows = new Array(r1 - r0 + 1);
    rings.forEach((r, n) => {
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        let a = r[j]; let b = r[i]; let d = 1;
        if (a[1] === b[1]) continue;
        if (a[1] > b[1]) { const t = a; a = b; b = t; d = -1; }
        const s = Math.max(r0, Math.ceil(a[1] / px - 0.5)); const e = Math.min(r1, Math.ceil(b[1] / px - 0.5) - 1);
        const k = (b[0] - a[0]) / (b[1] - a[1]);
        for (let y = s; y <= e; y++) (rows[y - r0] || (rows[y - r0] = [])).push([a[0] + ((y + 0.5) * px - a[1]) * k, n ? 0 : d]);
      }
    });
    rows.forEach((xs, i) => {
      if (!xs) return;
      xs.sort((p, q) => p[0] - q[0]);
      const row = (r0 + i) * w;
      let turn = 0; let hole = false;
      for (let j = 0; j + 1 < xs.length; j++) {
        if (xs[j][1]) turn += xs[j][1]; else hole = !hole;
        if (!turn || hole) continue;
        const x0 = Math.max(0, Math.ceil(xs[j][0] / px - 0.5)); const x1 = Math.min(w - 1, Math.ceil(xs[j + 1][0] / px - 0.5) - 1);
        for (let x = x0; x <= x1; x++) fn(row + x);
      }
    });
  }
  const turnOf = (pts) => { let a = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1]; return a; };
  /** 領域の輪（なめらかにつないだもの）：外の輪、そのあとに穴。穴は外の輪と逆まわりにそろえる（そのまま塗ると、穴が抜ける） */
  function ringsOf(ar, step) {
    const rings = [ar.points].concat(ar.holes || []).filter((r) => r && r.length > 2).map((r) => smooth(r, step || 3));
    const t = rings.length > 1 ? turnOf(rings[0]) : 0;
    return rings.map((r, i) => (i && turnOf(r) * t > 0 ? r.reverse() : r));
  }

  // ───── 国ごとにまとめる ─────
  /** 領域を、同じ国（group）ごとにまとめる。描く順（大きい国が先）。see(領域)：いま見えているものだけにするとき（地図の「時代」） */
  function groups(map, see) {
    const list = [];
    const by = new Map();
    (map.areas || []).forEach((a) => {
      if (!a || !a.points || a.points.length < 3 || (see && !see(a))) return;
      const key = keyOf(a);
      let g = by.get(key);
      if (!g) { g = { key, areas: [], name: a.name || '', color: a.color, opacity: a.opacity, land: !!a.land, creature: a.creature || '', gen: a.gen || '', nameLabel: a.nameLabel }; by.set(key, g); list.push(g); }
      g.areas.push(a);
      if (!g.name && a.name) g.name = a.name;
    });
    return list;
  }

  // ───── 小マスの表 ─────
  /** 陸の小マス（1）と、陸から SHORE 小マスまでの海（2） */
  function landOf(map, H) {
    const E = eng();
    const { gw, gh, cell } = map;
    const w = gw * SUB; const h = gh * SUB; const px = cell / SUB;
    const L = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) if (E.sampleH(H, gw, gh, cell, (x + 0.5) * px, (y + 0.5) * px) > 0) L[y * w + x] = 1;
    }
    let edge = [];
    for (let k = 0; k < L.length; k++) if (L[k] === 1) edge.push(k);
    for (let s = 0; s < SHORE; s++) {
      const next = [];
      for (const k of edge) {
        const x = k % w; const y = (k / w) | 0;
        if (x > 0 && !L[k - 1]) { L[k - 1] = 2; next.push(k - 1); }
        if (x < w - 1 && !L[k + 1]) { L[k + 1] = 2; next.push(k + 1); }
        if (y > 0 && !L[k - w]) { L[k - w] = 2; next.push(k - w); }
        if (y < h - 1 && !L[k + w]) { L[k + w] = 2; next.push(k + w); }
      }
      edge = next;
    }
    return L;
  }
  /**
   * 表を作る。only（国の key）があれば、その国だけの表（すみかや、国の上に重ねた領域を直すとき）。
   * see(物)：いま見えている領域・線だけを扱うとき（ほかの時代の国や国境には触れない）。
   * 戻り値：{ map, w, h, px, lab（小マスごとの国の番号。−1＝なし）, list（番号順の国）, over（上に重ねた領域の key）, land }
   */
  function table(map, H, only, land, see) {
    const w = map.gw * SUB; const h = map.gh * SUB;
    const T = { map, H, w, h, px: map.cell / SUB, lab: new Int16Array(w * h).fill(-1), list: [], over: new Set(), only: only || '', land: land || landOf(map, H), see: see || null };
    groups(map, see).forEach((g) => {
      if (only ? g.key !== only : g.creature) { if (!only) T.over.add(g.key); return; }
      const cells = [];
      let hit = 0;
      g.areas.forEach((a) => eachCell(T, ringsOf(a), (k) => { cells.push(k); if (T.lab[k] >= 0) hit++; }));
      // 自分で描いた領域が、下の国と大きく重なっているなら、上に重ねたもの（森・交易の範囲など）。境は分け合わない
      if (!only && g.gen !== 'country' && hit > cells.length * OVERLAP) { T.over.add(g.key); return; }
      const n = T.list.length;
      T.list.push(g);
      for (const k of cells) T.lab[k] = n;
    });
    return T;
  }
  const indexOf = (T, key) => T.list.findIndex((g) => g.key === key);
  /** 形はそのままで、領域の物（名前・色・元に戻したあとの写しなど）だけが入れ替わったとき：表の国を、今の地図の物に合わせる */
  function refresh(T) {
    const by = new Map(groups(T.map, T.see).map((g) => [g.key, g]));
    T.list.forEach((g) => { const q = by.get(g.key); if (q) Object.assign(g, q); else g.areas = []; });
    return T;
  }
  /** 地図の座標の所の国（なければ null）。陸だけの国は、海の上では選ばない */
  function at(T, x, y) {
    const cx = Math.floor(x / T.px); const cy = Math.floor(y / T.px);
    if (cx < 0 || cy < 0 || cx >= T.w || cy >= T.h) return null;
    const k = cy * T.w + cx;
    const r = T.lab[k];
    if (r < 0) return null;
    return T.list[r].land && T.land[k] !== 1 ? null : T.list[r];
  }
  /** 国ごとの陸の小マスの数（陸だけの国でなければ、海も数える） */
  function counts(T) {
    const n = new Array(T.list.length).fill(0);
    for (let k = 0; k < T.lab.length; k++) { const r = T.lab[k]; if (r >= 0 && (T.land[k] === 1 || !T.list[r].land)) n[r]++; }
    return n;
  }
  /** 国ごとの広さ。row(y)：上から y 番目の小マス1つの広さ（世界地図では、緯度で変わる） */
  function sizes(T, row) {
    const n = new Array(T.list.length).fill(0);
    for (let y = 0, k = 0; y < T.h; y++) {
      const v = row(y);
      for (let x = 0; x < T.w; x++, k++) { const r = T.lab[k]; if (r >= 0 && (T.land[k] === 1 || !T.list[r].land)) n[r] += v; }
    }
    return n;
  }
  /**
   * 国の範囲のふち（陸だけの国は、海岸に沿う）。輪の並び（穴も入る）。地図の座標で、なめらかにつないである。
   * 国の中の湖は、国の内側として扱う（穴にするのは、別の国や、どの国でもない陸がある所だけ）
   */
  function outline(T, key) {
    const { w, h, lab, land, px } = T;
    const r = indexOf(T, key);
    if (r < 0) return [];
    const own = T.list[r];
    const L = new Int16Array(w * h).fill(-1);
    let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
    for (let y = 0, k = 0; y < h; y++) {
      for (let x = 0; x < w; x++, k++) {
        if (lab[k] !== r || (own.land && land[k] !== 1)) continue;
        L[k] = 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (x1 < 0) return [];
    return eng().traceRegion(L, w, h, 0, 2, 0, [x0, y0, x1, y1], true)
      .filter((l) => l.area > 0 || !own.land || hasLand(T, l.pts, L))
      .map((l) => smooth(soften(l.pts).map((p) => [p[0] * px, p[1] * px]), 3));
  }
  /** 輪（小マスの座標）の中に、この国（L が 0）ではない陸があるか */
  function hasLand(T, pts, L) {
    let x0 = Infinity; let y0 = Infinity; let x1 = 0; let y1 = 0;
    pts.forEach(([x, y]) => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const k = y * T.w + x;
        if (L[k] !== 0 && T.land[k] === 1 && inRing(x + 0.5, y + 0.5, pts)) return true;
      }
    }
    return false;
  }
  /** 小マスの辺に沿った、階段のような輪を、辺の真ん中どうしをつないで なめらかにする（大きくして見ても、ギザギザに見えないように） */
  function soften(pts) {
    const q = [];
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const n = Math.round(Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]));
      for (let t = 0.5; t < n; t++) q.push([a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n]);
    });
    if (q.length < 8) return q;
    // まっすぐな所の点を間引く（閉じた輪なので、始点から一番遠い点で2つに分ける）
    let far = 0; let fd = -1;
    q.forEach((p, i) => { const d = Math.hypot(p[0] - q[0][0], p[1] - q[0][1]); if (d > fd) { fd = d; far = i; } });
    return eng().rdp(q.slice(0, far + 1), 0.36).concat(eng().rdp(q.slice(far).concat([q[0]]), 0.36).slice(1, -1));
  }
  /** となり合う国（陸で接している国）の番号 */
  function neighbors(T, r) {
    const { w, h, lab, land } = T;
    const out = new Map();
    const see = (a, b) => { const q = lab[b]; if (lab[a] === r && q >= 0 && q !== r && land[a] === 1 && land[b] === 1) out.set(q, (out.get(q) || 0) + 1); };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const k = y * w + x;
        if (x + 1 < w) { see(k, k + 1); see(k + 1, k); }
        if (y + 1 < h) { see(k, k + w); see(k + w, k); }
      }
    }
    return Array.from(out).filter(([, n]) => n > 2).sort((a, b) => b[1] - a[1]).map(([q]) => q);
  }

  // ───── なぞった所 ─────
  /** なぞった線（pts）から r（地図の px）までの小マスごとに fn(k)。同じ小マスは1回だけ */
  function eachStroke(T, pts, r, fn) {
    const { w, h, px } = T;
    const seen = new Uint8Array(w * h);
    const r2 = r * r;
    const n = Math.max(1, pts.length - 1);
    for (let i = 0; i < n; i++) {
      const a = pts[i]; const b = pts[i + 1] || a;
      const x0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r) / px)); const x1 = Math.min(w - 1, Math.ceil((Math.max(a[0], b[0]) + r) / px));
      const y0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r) / px)); const y1 = Math.min(h - 1, Math.ceil((Math.max(a[1], b[1]) + r) / px));
      const dx = b[0] - a[0]; const dy = b[1] - a[1]; const L2 = dx * dx + dy * dy;
      for (let y = y0; y <= y1; y++) {
        const qy = (y + 0.5) * px;
        for (let x = x0; x <= x1; x++) {
          const k = y * w + x;
          if (seen[k]) continue;
          const qx = (x + 0.5) * px;
          const t = L2 ? clamp(((qx - a[0]) * dx + (qy - a[1]) * dy) / L2, 0, 1) : 0;
          const ex = qx - a[0] - dx * t; const ey = qy - a[1] - dy * t;
          if (ex * ex + ey * ey <= r2) { seen[k] = 1; fn(k); }
        }
      }
    }
  }
  /** 変わった所の控え：{ before: Map(小マス → 前の番号) } */
  function change() { return { before: new Map() }; }
  function put(T, C, k, r) {
    if (T.lab[k] === r) return;
    if (!C.before.has(k)) C.before.set(k, T.lab[k]);
    T.lab[k] = r;
  }
  /** つながった同じ番号の小マス（limit を超えたら null） */
  function patch(T, k0, limit, seen) {
    const { w, h, lab } = T;
    const r = lab[k0];
    const q = [k0];
    seen.add(k0);
    for (let i = 0; i < q.length; i++) {
      if (q.length > limit) return null;
      const k = q[i]; const x = k % w; const y = (k / w) | 0;
      if (x > 0 && lab[k - 1] === r && !seen.has(k - 1)) { seen.add(k - 1); q.push(k - 1); }
      if (x < w - 1 && lab[k + 1] === r && !seen.has(k + 1)) { seen.add(k + 1); q.push(k + 1); }
      if (y > 0 && lab[k - w] === r && !seen.has(k - w)) { seen.add(k - w); q.push(k - w); }
      if (y < h - 1 && lab[k + w] === r && !seen.has(k + w)) { seen.add(k + w); q.push(k + w); }
    }
    return q;
  }
  /** なぞったあとに残った切れはし（となりの国の細いかけら・すき間）を、その国 r に入れる */
  function crumbs(T, C, r) {
    const { w, h, lab, land } = T;
    const own = T.list[r];
    Array.from(C.before.keys()).forEach((k) => {
      if (lab[k] !== r) return;
      const x = k % w; const y = (k / w) | 0;
      [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1].forEach((q) => {
        if (q < 0 || lab[q] === r || (own.land && !land[q])) return;
        // すき間（どの国でもない所）は、海へつながっていないものだけ
        const list = patch(T, q, CRUMB, new Set());
        if (!list || (own.land && !list.some((v) => land[v] === 1) && lab[q] < 0)) return;
        list.forEach((v) => put(T, C, v, r));
      });
    });
  }

  /** 変わった所のまわりに残った、形にできないほど小さい切れはし（MIN_RING より小さい）を、いちばん長く接している国に入れる */
  function sweep(T, C) {
    const { w, h, lab } = T;
    const seen = new Set();
    const round = (k) => { const x = k % w; const y = (k / w) | 0; return [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1]; };
    let n = 0;
    Array.from(C.before.keys()).forEach((k0) => [k0].concat(round(k0)).forEach((k) => {
      if (k < 0 || lab[k] < 0 || seen.has(k)) return;
      const list = patch(T, k, MIN_RING, seen);
      if (!list || list.length >= MIN_RING) return;
      const near = new Map();
      list.forEach((v) => round(v).forEach((q) => { if (q >= 0 && lab[q] !== lab[k]) near.set(lab[q], (near.get(lab[q]) || 0) + 1); }));
      const best = Array.from(near).filter(([v]) => v >= 0).sort((a, b) => b[1] - a[1])[0];
      if (!best) return; // 小さな島は、そのまま
      n++;
      list.forEach((v) => put(T, C, v, best[0]));
    }));
    return n;
  }

  /** 広げる：なぞった所を、国 key の範囲にする */
  function grow(T, key, pts, r) {
    const i = indexOf(T, key);
    const C = change();
    if (i < 0 || !pts.length) return C;
    const land = T.list[i].land;
    eachStroke(T, pts, r, (k) => { if (!land || T.land[k]) put(T, C, k, i); });
    if (C.before.size) crumbs(T, C, i);
    return C;
  }
  /** けずる：なぞった所を、どの国のものでもなくする（key があれば、その国の分だけ） */
  function erase(T, pts, r, key) {
    const C = change();
    const i = key ? indexOf(T, key) : -1;
    if (key && i < 0) return C;
    eachStroke(T, pts, r, (k) => { if (T.lab[k] >= 0 && (i < 0 || T.lab[k] === i)) put(T, C, k, -1); });
    // けずって残った小さなかけらも消す
    if (C.before.size) {
      const { w, h, lab } = T;
      Array.from(C.before.keys()).forEach((k) => {
        const x = k % w; const y = (k / w) | 0;
        [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1].forEach((q) => {
          if (q < 0 || lab[q] < 0) return;
          const list = patch(T, q, CRUMB, new Set());
          if (list) list.forEach((v) => put(T, C, v, -1));
        });
      });
    }
    return C;
  }
  /** まとめる：国 from を、国 into に入れる */
  function merge(T, into, from) {
    const a = indexOf(T, into); const b = indexOf(T, from);
    const C = change();
    if (a < 0 || b < 0 || a === b) return C;
    for (let k = 0; k < T.lab.length; k++) if (T.lab[k] === b) put(T, C, k, a);
    return C;
  }
  /** なくす：国 key の範囲を、どの国のものでもなくする */
  function drop(T, key) {
    const i = indexOf(T, key);
    const C = change();
    if (i >= 0) for (let k = 0; k < T.lab.length; k++) if (T.lab[k] === i) put(T, C, k, -1);
    return C;
  }
  /** 表に、新しい国を足す（g：{ key, name, color, opacity, land, gen }）。戻り値：番号 */
  function add(T, g) {
    T.list.push(Object.assign({ areas: [], name: '', opacity: 0.36, land: true, creature: '', gen: '', nameLabel: '' }, g));
    return T.list.length - 1;
  }
  /** 切り取る：輪（points）の中を、新しい国 g にする */
  function carve(T, points, g) {
    const C = change();
    const cells = [];
    eachCell(T, [points], (k) => { if (!g.land || T.land[k]) cells.push(k); });
    if (cells.length < MIN_RING) return C;
    const i = add(T, g);
    cells.forEach((k) => put(T, C, k, i));
    crumbs(T, C, i);
    C.made = g.key;
    return C;
  }
  /**
   * 分ける：国 key を、引いた線 pts で2つに分ける。小さいほうが新しい国 g になる。
   * 線の端が国の中で止まっていたら、少しだけ先へのばす。分けられなければ、変わらない（before が空）
   */
  function split(T, key, pts, g) {
    const { w, h, px, lab, land } = T;
    const C = change();
    const r = indexOf(T, key);
    if (r < 0 || pts.length < 2) return C;
    const own = T.list[r];
    const mine = (k) => lab[k] === r && (!own.land || land[k] === 1);
    const cellAt = (p) => { const x = Math.floor(p[0] / px); const y = Math.floor(p[1] / px); return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x; };
    let len = 0;
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const reach = Math.max(14 * px, len * 0.15);
    // 端をのばす：端から少し入った点への向きの、反対へ
    const stretch = (from, to) => {
      const L = Math.hypot(from[0] - to[0], from[1] - to[1]);
      const out = [];
      if (L < 1e-6) return out;
      const ux = (from[0] - to[0]) / L; const uy = (from[1] - to[1]) / L;
      let ok = false;
      for (let d = 0; d <= reach; d += px * 0.5) {
        const p = [from[0] + ux * d, from[1] + uy * d];
        out.push(p);
        const k = cellAt(p);
        if (k < 0 || !mine(k)) { ok = true; break; }
      }
      if (!ok) return [];
      const e = out[out.length - 1];
      out.push([e[0] + ux * px * 2, e[1] + uy * px * 2]);
      return out;
    };
    const near = (i, dir) => { let j = i; while (pts[j + dir] && Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]) < px * 6) j += dir; return pts[j]; };
    const line = stretch(pts[0], near(0, 1)).reverse().concat(pts, stretch(pts[pts.length - 1], near(pts.length - 1, -1)));
    // 線の小マス（壁）。左右どちら側に接しているかは、線の向きから
    const wall = new Map();
    for (let i = 0; i + 1 < line.length; i++) {
      const a = line[i]; const b = line[i + 1];
      const dx = b[0] - a[0]; const dy = b[1] - a[1];
      if (!dx && !dy) continue;
      eachStroke2(T, a, b, px * 0.95, (k, qx, qy) => {
        const side = dx * (qy - a[1]) - dy * (qx - a[0]);
        if (!wall.has(k)) wall.set(k, side);
      });
    }
    // 壁のほかの、つながったかたまり
    const comp = new Map();
    const comps = [];
    const flood = (k0) => {
      const id = comps.length;
      const q = [k0];
      comp.set(k0, id);
      for (let i = 0; i < q.length; i++) {
        const k = q[i]; const x = k % w; const y = (k / w) | 0;
        for (const n of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1]) {
          if (n >= 0 && !comp.has(n) && !wall.has(n) && mine(n)) { comp.set(n, id); q.push(n); }
        }
      }
      comps.push({ cells: q, left: 0, right: 0 });
      return id;
    };
    wall.forEach((side, k) => {
      const x = k % w; const y = (k / w) | 0;
      for (const n of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1]) {
        if (n < 0 || wall.has(n) || !mine(n)) continue;
        const c = comps[comp.has(n) ? comp.get(n) : flood(n)];
        if (side > 0) c.left++; else c.right++;
      }
    });
    const real = comps.filter((c) => c.cells.length >= MIN_RING);
    if (real.length < 2) return C;
    const sideOf = (c) => (c.left >= c.right ? 1 : -1);
    let L = 0; let R = 0;
    real.forEach((c) => { if (sideOf(c) > 0) L += c.cells.length; else R += c.cells.length; });
    if (!L || !R) return C;
    const newSide = L >= R ? -1 : 1; // 小さいほうを新しい国に
    const n = add(T, g);
    const q = [];
    const to = new Map();
    real.forEach((c) => { const v = sideOf(c) === newSide ? n : r; c.cells.forEach((k) => { to.set(k, v); q.push(k); }); });
    // 壁の上・岸の海・小さなかけらは、近いほうへ
    for (let i = 0; i < q.length; i++) {
      const k = q[i]; const x = k % w; const y = (k / w) | 0; const v = to.get(k);
      for (const m of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1]) {
        if (m >= 0 && lab[m] === r && !to.has(m) && (wall.has(m) || (comp.has(m) && comps[comp.get(m)].cells.length < MIN_RING) || !mine(m))) { to.set(m, v); q.push(m); }
      }
    }
    to.forEach((v, k) => { if (v === n) put(T, C, k, n); });
    C.made = g.key;
    C.from = key;
    return C;
  }
  function eachStroke2(T, a, b, r, fn) {
    const { w, h, px } = T;
    const x0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - r) / px)); const x1 = Math.min(w - 1, Math.ceil((Math.max(a[0], b[0]) + r) / px));
    const y0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - r) / px)); const y1 = Math.min(h - 1, Math.ceil((Math.max(a[1], b[1]) + r) / px));
    const dx = b[0] - a[0]; const dy = b[1] - a[1]; const L2 = dx * dx + dy * dy;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const qx = (x + 0.5) * px; const qy = (y + 0.5) * px;
        const t = clamp(((qx - a[0]) * dx + (qy - a[1]) * dy) / L2, 0, 1);
        const ex = qx - a[0] - dx * t; const ey = qy - a[1] - dy * t;
        if (ex * ex + ey * ey <= r * r) fn(y * w + x, qx, qy);
      }
    }
  }

  // ───── 表から、地図の形へ ─────
  /** 変わった所を m 小マスだけ太らせた印と、その箱 */
  function zoneOf(T, C, m) {
    const { w, h } = T;
    const Z = new Uint8Array(w * h);
    let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
    C.before.forEach((v, k) => {
      const cx = k % w; const cy = (k / w) | 0;
      const a = Math.max(0, cx - m); const b = Math.min(w - 1, cx + m); const c = Math.max(0, cy - m); const d = Math.min(h - 1, cy + m);
      if (a < x0) x0 = a; if (b > x1) x1 = b; if (c < y0) y0 = c; if (d > y1) y1 = d;
      for (let y = c; y <= d; y++) Z.fill(1, y * w + a, y * w + b + 1);
    });
    return { Z, box: [x0, y0, x1, y1] };
  }
  /** 番号 r の範囲の輪。外の輪に、中の穴（別の国や、どの国でもない陸がある所）を付けて返す：[{ pts, holes, area, k }] */
  function ringsFor(T, r, only) {
    const { w, h, lab, land, px } = T;
    const own = T.list[r];
    let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
    for (let k = 0; k < lab.length; k++) if (lab[k] === r) { const x = k % w; const y = (k / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return [];
    const loops = eng().traceRegion(lab, w, h, r, MIN_RING, 0.8, [x0, y0, x1, y1], true);
    const outer = loops.filter((l) => l.area > 0).map((l) => ({ pts: l.pts, area: l.area, holes: [] }));
    loops.filter((l) => l.area < 0).forEach((l) => {
      // 湖の真ん中など、陸のない穴は残さない（塗りは陸の形で切り抜くので、いらない）
      if (own.land) { let any = false; eachCell(T, [l.pts.map((p) => [p[0] * px, p[1] * px])], (k) => { if (land[k] === 1 && lab[k] !== r) any = true; }); if (!any) return; }
      const p = l.pts[0]; const q = l.pts[1];
      const mx = (p[0] + q[0]) / 2; const my = (p[1] + q[1]) / 2;
      const hold = outer.filter((o) => inRing(mx + 1e-3, my + 1e-3, o.pts) || inRing(mx - 1e-3, my - 1e-3, o.pts)).sort((a, b) => a.area - b.area)[0];
      if (hold) hold.holes.push(l.pts);
    });
    return only ? outer.filter(only) : outer;
  }

  /**
   * 表の変わり（C）を、地図に移す：変わった国の形を作り直し、国境の線をつなぎ直し、はみ出した国名を動かす。
   * 地図（T.map）の areas・lines・labels・stamps を、新しい配列に入れ替える。
   * 戻り値：{ keys（形が変わった国）, gone（なくなった国の名前）, moved（動かした国名の数） }
   */
  function apply(T, C, opts) {
    const { w, lab, px, map } = T;
    const o = opts || {};
    const info = { keys: [], gone: [], moved: 0 };
    if (!C.before.size) return info;
    sweep(T, C);
    const touched = new Set();
    C.before.forEach((v, k) => { if (v >= 0) touched.add(v); if (lab[k] >= 0) touched.add(lab[k]); });
    const zone = zoneOf(T, C, 3);
    const sid = eng().sid;
    const mapPts = (pts) => eng().evenEdges(pts, true).map((p) => [round1(p[0] * px), round1(p[1] * px)]);
    let areas = map.areas.slice();
    let labels = map.labels.slice();
    let stamps = map.stamps.slice();
    touched.forEach((r) => {
      const g = T.list[r];
      const old = areas.filter((a) => keyOf(a) === g.key);
      // なぞった所に届いていない島などは、そのまま残す
      const near = (rings) => rings.some((ring) => ring.some((p) => { const x = clamp(Math.floor(p[0] / px), 0, w - 1); const y = clamp(Math.floor(p[1] / px), 0, T.h - 1); return !!zone.Z[y * w + x]; }));
      const keep = old.filter((a) => {
        if (near(ringsOf(a))) return false;
        let any = false;
        eachCell(T, ringsOf(a), (k) => { if (C.before.has(k)) any = true; });
        return !any;
      });
      const held = keep.map((a) => ringsOf(a)[0]);
      const rings = ringsFor(T, r, (ring) => {
        // 残した島と同じ輪は、作り直さない
        const c = ring.pts[0]; const q = ring.pts[Math.floor(ring.pts.length / 2)];
        const mid = [(c[0] + q[0]) / 2 * px, (c[1] + q[1]) / 2 * px];
        return !held.some((hr) => inRing(mid[0], mid[1], hr) && sameBox(ring.pts, hr, px));
      });
      const base = old.find((a) => !keep.includes(a)) || old[0] || null;
      const spare = old.filter((a) => !keep.includes(a));
      const props = base ? Object.assign({}, base) : { color: g.color, opacity: g.opacity, name: g.name, land: g.land, group: g.key, nameLabel: '' };
      if (g.gen && !props.gen) props.gen = g.gen;
      if (rings.length + keep.length > 1 && !props.group) { props.group = g.key; keep.forEach((a) => { a.group = g.key; }); }
      delete props.holes;
      const made = rings.sort((a, b) => b.area - a.area).map((ring, i) => {
        const a = Object.assign({}, props, { id: spare[i] ? spare[i].id : 'ar' + sid(), points: mapPts(ring.pts) });
        if (ring.holes.length) a.holes = ring.holes.map(mapPts);
        return a;
      });
      // 前の領域があった場所に入れ替える（描く順を変えない）。新しい国は、いちばん上に
      const first = areas.findIndex((a) => spare.includes(a));
      areas = areas.filter((a) => !spare.includes(a));
      if (first < 0) areas = areas.concat(made); else areas.splice(Math.min(first, areas.length), 0, ...made);
      g.areas = keep.concat(made);
      if (!g.areas.length) {
        info.gone.push(g.name || '');
        const lb = g.nameLabel && labels.find((l) => l.id === g.nameLabel);
        if (lb) { const bn = bannerOf(stamps, lb, g.color); if (bn) stamps = stamps.filter((s) => s !== bn); labels = labels.filter((l) => l !== lb); }
      } else info.keys.push(g.key);
    });
    map.areas = areas;
    map.labels = labels;
    map.stamps = stamps;
    if (!T.only && o.borders !== false) map.lines = borders(T, C, map.lines);
    // 国名：自分の国の外に出てしまったら、国の中へ動かす。新しい国には、名前を置く
    touched.forEach((r) => {
      const g = T.list[r];
      if (!g.areas.length || g.creature) return;
      const lb = g.nameLabel && map.labels.find((l) => l.id === g.nameLabel);
      if (lb) {
        // 前は国の中にあって、今回の直しで外に出たときだけ（海の上など、自分で外に置いた名前は動かさない）
        const k = Math.floor(lb.y / px) * w + Math.floor(lb.x / px);
        if (lab[k] === r || C.before.get(k) !== r) return;
        const p = spot(T, r, lb.text, lb);
        if (p && moveLabel(map, lb, p, g.color)) info.moved++;
      } else if (g.key === C.made && g.name) {
        const p = spot(T, r, g.name, null);
        if (!p) return;
        const id = 'lb' + sid();
        const l = { id, x: round1(p.x), y: round1(p.y), text: g.name, style: 'region', size: p.fs, rotation: p.rot || 0, vertical: false, curve: 0, group: g.key };
        if (g.gen) l.gen = g.gen;
        map.labels = map.labels.concat([l]);
        g.nameLabel = id;
        g.areas.forEach((a) => { a.nameLabel = id; });
      }
    });
    return info;
  }
  function sameBox(ring, sm, px) {
    const box = (pts, k) => { let a = Infinity; let b = Infinity; let c = -Infinity; let d = -Infinity; pts.forEach((p) => { a = Math.min(a, p[0] * k); b = Math.min(b, p[1] * k); c = Math.max(c, p[0] * k); d = Math.max(d, p[1] * k); }); return [a, b, c, d]; };
    const p = box(ring, px); const q = box(sm, 1);
    return p.every((v, i) => Math.abs(v - q[i]) < px * 4);
  }
  /** 国名の横の旗（自動で国に分けたときに置いたもの） */
  function bannerOf(stamps, lb, color) {
    const half = String(lb.text || '').length * (lb.size || 16) * 0.8 + 6;
    let best = null;
    stamps.forEach((s) => {
      if (s.a !== 'banner' || s.gen !== 'country') return;
      const dx = Math.abs(Math.abs(s.x - lb.x) - half); const dy = Math.abs(s.y - lb.y - 14);
      const d = dx + dy;
      if (dx < 30 && dy < 26 && (!best || d < best.d)) best = { s, d };
    });
    return best ? best.s : null;
  }
  function moveLabel(map, lb, p, color) {
    const bn = bannerOf(map.stamps, lb, color);
    const nx = round1(p.x); const ny = round1(p.y);
    if (nx === lb.x && ny === lb.y) return false;
    const dx = nx - lb.x; const dy = ny - lb.y;
    map.labels = map.labels.map((l) => (l === lb ? Object.assign({}, l, { x: nx, y: ny, rotation: p.rot || 0 }) : l));
    if (bn) map.stamps = map.stamps.map((s) => (s === bn ? Object.assign({}, s, { x: round1(s.x + dx), y: round1(s.y + dy) }) : s)).sort((a, b) => a.y - b.y);
    return true;
  }
  /** 国 r の名前の置き場所（ほかの文字や町と重ならない所） */
  function spot(T, r, name, own) {
    const { map, w, lab, H } = T;
    const { gw, gh } = map;
    const L = new Int16Array(gw * gh).fill(-1);
    let n = 0;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        let c = 0;
        for (let j = 0; j < SUB; j++) for (let i = 0; i < SUB; i++) if (lab[(y * SUB + j) * w + x * SUB + i] === r) c++;
        if (c * 2 >= SUB * SUB) { L[y * gw + x] = 0; if (H[y * gw + x] > 0) n++; }
      }
    }
    if (!n) return null;
    const m = { gw, gh, cell: map.cell, style: map.style, stamps: map.stamps, labels: map.labels.filter((l) => l !== own).map((l) => Object.assign({}, l, { gen: '' })) };
    const { posOf } = eng().placeRegionNames(m, H, L, [name || '　　　'], [n], [], true);
    return posOf[0];
  }

  // ───── 国境の線 ─────
  /** 国境を引くための表：自動で分けた国どうしの間と、国と「どの国でもない陸」（自分で描いた領域も）の間に線を引く。ごく小さなすき間には引かない */
  function sides(T, Z) {
    const { w, h, lab, land } = T;
    const wild = T.list.length;
    const auto = T.list.map((g) => g.gen === 'country');
    const S = new Int16Array(lab.length).fill(-1);
    for (let k = 0; k < S.length; k++) if (Z[k] === 1 && land[k] === 1) S[k] = lab[k] >= 0 && auto[lab[k]] ? lab[k] : wild;
    const seen = new Uint8Array(S.length);
    for (let k0 = 0; k0 < S.length; k0++) {
      if (S[k0] !== wild || seen[k0]) continue;
      const q = [k0]; seen[k0] = 1;
      const near = new Map();
      let edge = false; // 変わった所の外まで続いている（小さいかどうか、ここだけでは分からない）
      for (let i = 0; i < q.length; i++) {
        const k = q[i]; const x = k % w; const y = (k / w) | 0;
        for (const n of [x > 0 ? k - 1 : -1, x < w - 1 ? k + 1 : -1, y > 0 ? k - w : -1, y < h - 1 ? k + w : -1]) {
          if (n < 0) continue;
          if (S[n] === wild) { if (!seen[n]) { seen[n] = 1; q.push(n); } } else if (S[n] >= 0) near.set(S[n], (near.get(S[n]) || 0) + 1); else if (land[n] === 1) edge = true;
        }
      }
      if (q.length >= MIN_RING || edge || !near.size) continue;
      const best = Array.from(near).sort((a, b) => b[1] - a[1])[0][0];
      q.forEach((k) => { S[k] = best; });
    }
    return S;
  }
  /**
   * 変わった所の国境の線だけを引き直す。変わった所に入っている線の部分を切り、新しい境をたどって、切り口につなぐ。
   * 自動で引いた国境（gen:'country'）だけを扱い、自分で描いた線には触れない
   */
  function borders(T, C, lines) {
    const { w, h, px, land } = T;
    const { Z, box } = zoneOf(T, C, 3);
    const mine = lines.filter((l) => l.kind === 'border' && l.gen === 'country' && (!T.see || T.see(l)));
    const auto = T.list.some((g) => g.gen === 'country' && g.areas.length);
    if (!mine.length && !auto) return lines;
    const world = !!(T.map.style && T.map.style.world);
    const proto = mine[0] ? { w: mine[0].w, wobble: mine[0].wobble, over: mine[0].over } : { w: world ? 0.8 : 1, wobble: 0.12 };
    const zoned = (x, y) => Z[clamp(Math.floor(y / px), 0, h - 1) * w + clamp(Math.floor(x / px), 0, w - 1)] === 1; // 地図の外へはみ出した線は、いちばん近い端で見る
    const ends = []; // 切り口：{ line, at: 0|1, p }
    const kept = [];
    const out = [];
    lines.forEach((l) => {
      if (!mine.includes(l)) { out.push(l); return; }
      const b = [box[0] ? box[0] * px : -Infinity, box[1] ? box[1] * px : -Infinity, box[2] < w - 1 ? (box[2] + 1) * px : Infinity, box[3] < h - 1 ? (box[3] + 1) * px : Infinity];
      if (!l.points.some((p, i) => { const q = l.points[i + 1] || p; return Math.max(p[0], q[0]) >= b[0] && Math.min(p[0], q[0]) <= b[2] && Math.max(p[1], q[1]) >= b[1] && Math.min(p[1], q[1]) <= b[3]; })) { out.push(l); return; }
      // 線をたどって、変わった所の外の部分だけを残す
      const runs = [];
      let run = null;
      let cutStart = false;
      const pts = l.points;
      if (!zoned(pts[0][0], pts[0][1])) run = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1]; const q = pts[i];
        const L = Math.hypot(q[0] - a[0], q[1] - a[1]);
        const n = Math.max(1, Math.ceil(L / (px * 0.5)));
        for (let s = 1; s <= n; s++) {
          const p = [a[0] + (q[0] - a[0]) * s / n, a[1] + (q[1] - a[1]) * s / n];
          const z = zoned(p[0], p[1]);
          if (run && z) { run.push([round1(p[0]), round1(p[1])]); runs.push({ pts: run, a: cutStart, b: true }); run = null; } else if (!run && !z) { run = [[round1(p[0]), round1(p[1])]]; cutStart = true; }
        }
        if (run && run[run.length - 1] !== q) run.push(q);
      }
      if (run) runs.push({ pts: run, a: cutStart, b: false });
      if (runs.length === 1 && !runs[0].a && !runs[0].b) { out.push(l); return; }
      runs.forEach((r) => {
        r.pts = r.pts.filter((p, i, arr) => !i || Math.hypot(p[0] - arr[i - 1][0], p[1] - arr[i - 1][1]) > 0.05);
        let len = 0;
        for (let i = 1; i < r.pts.length; i++) len += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
        if (r.pts.length < 2 || len < px * 1.5) return;
        const nl = { src: l, pts: r.pts, len };
        kept.push(nl);
        if (r.a) ends.push({ line: nl, at: 0 });
        if (r.b) ends.push({ line: nl, at: 1 });
      });
    });
    // 新しい境：変わった所の中で、陸の上で違う国が接する所
    const fresh = eng().traceBorders(sides(T, Z), w, h, (k) => land[k] === 1 && Z[k] === 1, 0.7, box).map((pts) => ({ pts: eng().evenEdges(pts).map((p) => [round1(p[0] * px), round1(p[1] * px)]) }));
    // 切り口につなぐ
    const tip = (l, at) => (at ? l.pts[l.pts.length - 1] : l.pts[0]);
    const pairs = [];
    fresh.forEach((f) => { const loop = f.pts.length > 3 && Math.hypot(f.pts[0][0] - f.pts[f.pts.length - 1][0], f.pts[0][1] - f.pts[f.pts.length - 1][1]) < 1e-6; if (!loop) [0, 1].forEach((a) => ends.forEach((e) => { const p = tip(f, a); const q = tip(e.line, e.at); const d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < px * 7) pairs.push({ f, a, e, d }); })); });
    pairs.sort((a, b) => a.d - b.d);
    const usedF = new Map(); const usedE = new Set();
    pairs.forEach((q) => {
      const fu = usedF.get(q.f) || [null, null];
      if (fu[q.a] || usedE.has(q.e)) return;
      fu[q.a] = q.e; usedF.set(q.f, fu); usedE.add(q.e);
    });
    // ひとつながりにする（残した線 ─ 新しい線 ─ 残した線 …）
    const nodes = kept.concat(fresh);
    const link = new Map(nodes.map((n) => [n, [null, null]])); // それぞれの端の先：{ to, at }
    usedF.forEach((fu, f) => fu.forEach((e, a) => { if (!e) return; link.get(f)[a] = { to: e.line, at: e.at }; link.get(e.line)[e.at] = { to: f, at: a }; }));
    const done = new Set();
    const chainFrom = (n0) => {
      // いちばん端までさかのぼる
      let n = n0; let at = 0; const guard = new Set([n0]);
      while (link.get(n)[at]) { const x = link.get(n)[at]; if (guard.has(x.to)) break; guard.add(x.to); n = x.to; at = x.at ? 0 : 1; }
      const pts = []; let src = null; let best = -1;
      let dir = at === 0 ? 1 : 0; // これから向かう端
      while (n && !done.has(n)) {
        done.add(n);
        const p = dir ? n.pts : n.pts.slice().reverse();
        pts.push(...p);
        if (n.src && n.len > best) { best = n.len; src = n.src; }
        const x = link.get(n)[dir];
        if (!x) break;
        n = x.to; dir = x.at ? 0 : 1;
      }
      return { pts: pts.filter((p, i, arr) => !i || Math.hypot(p[0] - arr[i - 1][0], p[1] - arr[i - 1][1]) > 0.3), src };
    };
    const usedIds = new Set();
    nodes.forEach((n) => {
      if (done.has(n)) return;
      const c = chainFrom(n);
      if (c.pts.length < 2) return;
      let len = 0;
      for (let i = 1; i < c.pts.length; i++) len += Math.hypot(c.pts[i][0] - c.pts[i - 1][0], c.pts[i][1] - c.pts[i - 1][1]);
      if (len < px * 2) return;
      if (c.src) {
        const id = usedIds.has(c.src.id) ? 'ln' + eng().sid() : c.src.id;
        usedIds.add(c.src.id);
        out.push(Object.assign({}, c.src, { id, points: c.pts }));
      } else {
        const l = { id: 'ln' + eng().sid(), kind: 'border', points: c.pts, name: '', w: proto.w, wobble: proto.wobble, gen: 'country' };
        if (proto.over) l.over = true;
        out.push(l);
      }
    });
    return out;
  }

  NS.Areas = { SUB, keyOf, smooth, inRing, inside, groups, landOf, table, refresh, indexOf, at, counts, sizes, outline, neighbors, grow, erase, merge, drop, carve, split, apply, bannerOf, spot, ringsOf, eachCell, fixed };
})(typeof window !== 'undefined' ? window : globalThis);
