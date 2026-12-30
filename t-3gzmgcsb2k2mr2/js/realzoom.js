/*
 * 夢筆 — 「現実の世界」の地図の拡大（こまかい地図を、見ている所だけ作る）
 *
 * もとの地図（1マスが数km〜95km）はそのままにして、拡大して見ている範囲だけを、もとのデータ（data/realmap.bin）から
 * こまかいマスで作り直す。これを「紙」と呼ぶ。倍率は 2・4・8… 倍（もとの地図の1マスを、2・4・8… に分ける）。
 *  ・保存するのは、もとの地図だけ。紙は、見るたびに同じ形にできる（地図ぜんぶで数えた番地から、ゆらぎや木の場所を決める）
 *  ・本人が変えた所（消した・動かした・名前を変えた・国の範囲や地形を直した）は、紙でもそのまま。もとのデータで上書きしない
 *  ・紙の上で直したことは、もとの地図へ書き戻す（back）
 *
 * 本人が変えたことの控え（map.real の中。もとの地図といっしょに保存する）：
 *   own  … 物の id → [もとのデータの印, 作ったときの場所や形の印]。合わなくなった物は、本人が動かした・形を変えた物
 *   edit … 印 → 0（消した。どの倍率でも出さない）か、変えた所だけ（拡大したときだけ出る川の名前・文字の場所など）
 *   mod  … 地形（高さ・地面）を本人が変えたマス　bare … 拡大して木や山を消した所 [x, y, 半径]　wild … 木や山のあった所
 *   deep … { stamps, labels }：lv（倍率の番号）まで拡大したときだけ出る物（拡大すると出てくる町の名前を直した、拡大して木を植えた、など）。
 *          only があれば、本人が「拡大したときだけ」と決めた町（それより小さい倍率では、もとのデータの町も出さない）
 * 画面（js/views/map.js）にも通信にも触れない、計算だけの部品。画面を止めないように、js/realwork.js（別の作業場）でも動く
 */
(function (NS) {
  'use strict';

  const R = NS.RealMap; const K = R.KIT; const CELL = K.CELL; const RAD = Math.PI / 180;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const r1 = (v) => Math.round(v * 10) / 10;
  const TEXT = 12.5; // 紙の上の、ふつうの地名の大きさ（画素）
  const GEN = { stamps: ['town', 'peak'], lines: ['river', 'country'], labels: ['feature', 'country'], areas: ['country'] };

  // ───────────────── もとの地図 ─────────────────
  /** もとの地図の範囲。目録から計算し直す（保存した数は丸めてあるため）。合わなければ、保存した数で */
  const bases = new Map();
  function baseOf(map) {
    const q = map.real; const key = [q.id, map.gw, map.gh, q.km, q.left, q.top].join();
    if (bases.has(key)) return bases.get(key);
    const it = R.item(q.id); let v = null;
    if (q.world) v = { world: true, gw: map.gw, gh: map.gh, km: 40030 / map.gw, lon0: 0, lat0: 0 };
    else {
      // tight … 枠で切れる島を入れるようにする前の、枠の決め方（そのころに作った地図のため）
      for (const o of it ? [{}, { tight: true }] : []) { v = K.windowOf(it, it.rings(), o); if (v.gw === map.gw && v.gh === map.gh && Math.abs(v.km - q.km) <= q.km * 1e-6 && Math.abs(v.left - q.left) <= 0.06 && Math.abs(v.top - q.top) <= 0.06) break; v = null; }
      if (!v) { const P = K.laea(q.lon0, q.lat0); v = { P, near: P.near, gw: map.gw, gh: map.gh, km: q.km, left: q.left, top: q.top, lon0: q.lon0, lat0: q.lat0 }; }
    }
    v.it = it || { id: q.id, name: q.name, g: '', kind: '' }; v.target = it ? it.rings() : []; v.M = K.mapper(v);
    v.home = !!it && (it.g === 'jp' || it.g === 'ji');
    // いちばん高い所（低い土地ばかりの国で、山が見えるように高さをのばす割合。もとの地図と同じ決め方）
    K.useReliefs(v, v.M); let top = 0; const p = [0, 0];
    for (let y = 1; y < v.gh; y += 2) for (let x = 1; x < v.gw; x += 2) { v.M.from(x, y, p); const r = K.reliefAt(p[0], p[1]); if (r > top) top = r; }
    v.kx = clamp(0.6 / Math.max(0.2, top), 1, 1.4);
    bases.set(key, v); if (bases.size > 6) bases.delete(bases.keys().next().value);
    return v;
  }

  /** もとの地図のマス ⇔ 経度・緯度。データ（data/realmap.bin）を読み込んでいなくても使える */
  function ground(map) { const q = map.real; return K.mapper(q.world ? { world: true, gw: map.gw, gh: map.gh } : { P: K.laea(q.lon0, q.lat0), km: q.km, left: q.left, top: q.top }); }

  // ───────────────── 倍率 ─────────────────
  /** その場所が日本の近くか（日本のデータは、ほかよりこまかい） */
  const inJapan = (lon, lat) => lon > 122.5 && lon < 149.5 && lat > 23.5 && lat < 46.2 && !(lon < 129.5 && lat > 34.9) && !(lon < 139 && lat > 40.5) && !(lon < 134 && lat > 37);
  /** ある所での、いちばん大きな倍率（2 の何乗か）。もとのデータより、ずっとこまかくはしない */
  function deepest(map, lon, lat) {
    const km = map.real.km; const fine = inJapan(lon, lat) ? 0.12 : 1.4;
    return clamp(Math.floor(Math.log2(km / fine) + 0.35), 0, 9);
  }

  /** 紙の範囲：倍率 f（2 の k 乗）で、もとの地図ぜんぶを数えた番地 X0, Y0 から gw × gh マス。landAt(番地) … もとの地図で陸か */
  function windowAt(base, f, X0, Y0, gw, gh, seed, landAt) {
    const p = [0, 0]; const at = (x, y) => { base.M.from((X0 + x) / f, (Y0 + y) / f, p); return [p[0], clamp(p[1], -89.99, 89.99)]; };
    const [lon0, lat0] = at(gw / 2, gh / 2); const P = K.laea(lon0, lat0); let reach = 0;
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) if (!(i % 4) || !(j % 4)) { const [a, b] = at(gw * i / 4, gh * j / 4); reach = Math.max(reach, Math.acos(clamp(P.near(a, b), -1, 1))); }
    const v = { gw, gh, near: P.near, lon0, lat0, reach };
    if (base.world) { v.eq = { gw: base.gw, gh: base.gh, f, X0, Y0 }; v.km = base.km / f * Math.sqrt(Math.max(0.12, Math.cos(lat0 * RAD))); } else { v.P = base.P; v.km = base.km / f; v.left = base.left + X0 * v.km; v.top = base.top - Y0 * v.km; }
    v.sheet = look(base, v, f, X0, Y0, seed, landAt || (() => true));
    return v;
  }

  // ───────────────── ゆらぎ（となりの紙・ほかの倍率とつながるように、決まった番地と距離で） ─────────────────
  function look(base, v, f, X0, Y0, seed, landAt) {
    const E = NS.MapEngine; const { gw, gh } = v; const M = K.mapper(v); const kmF = base.km / f; // 紙の1マス（km。縮める前）
    const ridged = (x, y) => 1 - Math.abs(E.vnoise(x, y) * 2 - 1);
    const s1 = seed % 97; const s2 = seed % 89; const s3 = seed % 71;
    // 尾根と谷：波の長さ 12・24・48… マス。倍率が変わっても、同じ波はもとの場所のまま
    const waves = []; for (let j = 0; j < 7; j++) waves.push({ km: 12 * kmF * 2 ** j, a: 0.085 / 2 ** j });
    const rough = (X, Y, step) => {
      const top = (step || 0.2) * 111; let sum = 0; // もとの格子が持っている形より、こまかい波だけを足す
      for (const w of waves) { if (w.km > top * 2.2) break; sum += (ridged(X * w.a + s1, Y * w.a + s2) - 0.56) * 0.3 * Math.min(1, (w.km / top) ** 0.55) * smooth(top * 2.2 - w.km, 0, top * 0.8); }
      return sum;
    };
    // 地面の種類の格子（27km ごと）の境目を、ゆがめて読む
    const unit = kmF; const bends = [[24, 26.4], [9, 9.2], [3.4, 3.2], [1.3, 1.1]].filter(([L], i) => i === 0 || L > unit * 2.6).map(([L, a]) => [unit / Math.max(L, unit * 4.6), Math.max(a, unit * 1.5) / unit]);
    const bend = (X, Y, q) => { let s = 0; for (let i = 0; i < bends.length; i++) { const [w, a] = bends[i]; s += (E.vnoise(X * w + q * (1 + i * 4), Y * w + q * (3 - i)) - 0.5) * 2 * a; } return s; };
    const ground = (x, y, p) => { const X = x + X0; const Y = y + Y0; let yy = y + 0.5 + bend(X, Y, 9); if (v.eq) yy = clamp(yy, 0.1 - Y0, base.gh * f - 0.1 - Y0); M.from(x + 0.5 + bend(X, Y, 3), yy, p); };
    // 森のまとまり：27km より小さな、いくつかの大きさの波を重ねる
    const pw = []; for (let j = 0; j < 8; j++) { const L = 2.3 * unit * 2 ** j; if (j > 1 && L > 30) break; pw.push([1 / (2.3 * 2 ** j), 2 ** (j * 0.55)]); }
    const all = pw.reduce((a, q) => a + q[1], 0); const rms = Math.sqrt(pw.reduce((a, q) => a + (q[1] / all) ** 2, 0)); const gain = 2.1 * 0.727 / rms; // 重ねる数が変わっても、広がり方が同じになるように
    const woods = (X, Y) => { let s = 0; for (let i = 0; i < pw.length; i++) s += E.vnoise(X * pw[i][0] + s3 + i * 17, Y * pw[i][0] + i * 7) * pw[i][1]; return clamp((s / all - 0.5) * gain + 0.5, 0, 1); };
    /**
     * 山だらけの土地でも、盆地や谷が見えるように、高い方から4割ほどが山になるように、その下をおさえる（もとの地図と同じ考え）。
     * どこまでおさえるかは、まわりの高さから、所ごとになめらかに決める（紙の端で変わらないように）
     */
    const G = 48; const press = (H, land) => {
      const x0 = Math.floor(X0 / G); const y0 = Math.floor(Y0 / G); const nx = Math.floor((X0 + gw) / G) - x0 + 2; const ny = Math.floor((Y0 + gh) / G) - y0 + 2; const Q = new Float32Array(nx * ny); const p = [0, 0];
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const cx = (x0 + i) * G; const cy = (y0 + j) * G; const hs = [];
        for (let b = -5; b <= 5; b++) for (let a = -5; a <= 5; a++) {
          const X = cx + a * 20; const Y = cy + b * 20; if (!landAt(X, Y)) continue;
          M.from(X - X0, Y - Y0, p); if (Math.abs(p[1]) > 89.9) continue;
          hs.push(0.05 + Math.max(0, (K.reliefAt(p[0], p[1]) - 0.03) * base.kx - 0.01));
        }
        hs.sort((a, b) => a - b); Q[j * nx + i] = hs.length < 12 ? 0 : hs[Math.floor(hs.length * 0.6)];
      }
      const lo = 0.22;
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const k = y * gw + x; const h = H[k]; if (!land[k] || h <= lo) continue;
        const fx = (X0 + x) / G - x0; const fy = (Y0 + y) / G - y0; const i = Math.floor(fx); const j = Math.floor(fy); const tx = fx - i; const ty = fy - j; const o = j * nx + i;
        const q = (Q[o] * (1 - tx) + Q[o + 1] * tx) * (1 - ty) + (Q[o + nx] * (1 - tx) + Q[o + nx + 1] * tx) * ty;
        if (q > 0.42) H[k] = h < q ? lo + (h - lo) * (0.42 - lo) / (q - lo) : 0.42 + (h - q) * 0.58 / (1 - q);
      }
    };
    return { X0, Y0, kx: base.kx, rough, ground, woods, press };
  }

  // ───────────────── 本人が変えた所 ─────────────────
  const KINDS = ['stamps', 'lines', 'areas', 'labels'];
  const keyOf = (a) => a.group || a.id;
  const sigOf = { stamps: (s) => s.x + ',' + s.y, lines: (l) => K.sig(l.points) + ',' + l.w, areas: (a) => K.sig(a.points), labels: K.labelSig };
  /** 国（地図の国・分けた国・飛び地のある国）の範囲と、引き直された国境。紙では、範囲の表（ruled）から作り直す */
  const isLand = (a) => a.land && !a.creature && (a.gen === 'country' || !!a.group);
  const isEdge = (l) => l.kind === 'border' && l.gen === 'country';
  /**
   * もとの地図の物を、紙の範囲 z（{ k, f, X0, Y0, gw, gh }）のために分ける。
   *   keep … 印（もとのデータの何か）→ 場所も形も、作ったときのままの物（名前や色などは、変わっているかもしれない）
   *   mine … 本人の物（足した・動かした・形を変えた）。そのまま紙へ写す
   *   gone … もとのデータからは出さない印（消した・本人の物になった）
   *   look … 印 → 自動の場所に出すときに写す、名前や見た目（場所は、ほかの所か、もっと拡大したときだけ）
   *   redo … 国の範囲か、陸の形を、本人が変えたか
   */
  function sortOut(map, z) {
    const own = map.real.own || {}; const edit = map.real.edit || {}; const deep = map.real.deep || {};
    const total = new Map(); const now = new Map(); const keep = new Map(); const look = new Map(); const gone = new Set(Object.keys(edit).filter((q) => edit[q] === 0));
    const mine = { stamps: [], lines: [], areas: [], labels: [] }; const lands = []; const edges = [];
    const here = (s) => { const x = s.x / CELL * z.f - z.X0; const y = s.y / CELL * z.f - z.Y0; return x >= 0 && y >= 0 && x < z.gw && y < z.gh; };
    for (const id in own) { const q = own[id][0]; total.set(q, (total.get(q) || 0) + 1); }
    for (const kind of KINDS) map[kind].forEach((s) => {
      const o = own[s.id];
      if (o) { let e = now.get(o[0]); if (!e) now.set(o[0], e = { list: [], same: 0, kind }); e.list.push(s); if (sigOf[kind](s) === o[1]) e.same++; return; }
      if (kind === 'areas' && isLand(s)) lands.push(s); else if (kind === 'lines' && isEdge(s)) edges.push(s); else if (kind !== 'stamps' || !K.isWild(s)) mine[kind].push(s);
    });
    const moved = new Set(); total.forEach((n, q) => { if (q[0] !== 'c') return; const e = now.get(q); if (!e || e.same !== n) moved.add(q.slice(1)); });
    const redo = moved.size > 0 || lands.length > 0 || !!map.real.mod;
    total.forEach((n, q) => {
      const e = now.get(q);
      if (e && e.same === n) { keep.set(q, e.list); return; }
      if (!e) { if (!(q[0] === 'b' && q.slice(1).split(',').some((c) => moved.has(c)))) gone.add(q); return; }
      if (q[0] === 'c' || (q[0] === 'b' && redo)) { keep.set(q, e.list); return; } // 形は範囲の表から、名前や色は今の物から
      if (q[0] === 'l') { const l = e.list.filter(here); if (l.length) { gone.add(q); mine.labels.push(...l); } else look.set(q, e.list[0]); return; }
      gone.add(q); mine[e.kind].push(...e.list);
    });
    (deep.stamps || []).forEach((s) => { if (s.lv > z.k) { if (s.key) { if (s.only) gone.add(s.key); else look.set(s.key, s); } return; } if (s.key) gone.add(s.key); mine.stamps.push(s); });
    (deep.labels || []).forEach((s) => { if (s.lv > z.k || (s.key && !here(s))) { if (s.key && !keep.has(s.key)) look.set(s.key, s); return; } if (s.key) gone.add(s.key); mine.labels.push(s); });
    return { keep, mine, gone, look, edit, redo, lands, edges };
  }

  /** 本人が筆で変えた地形を、紙に写す（なめらかにつなぐ。変えていない所は、もとのデータのまま） */
  function painted(t, map, H0, B0, z) {
    const E = NS.MapEngine; const { f, X0, Y0, gw, gh } = z; const w = map.gw; const h = map.gh; const bits = K.unpack(map.real.mod, w * h); const at = (A, x, y) => A[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
    const mix = (A, x, y) => { const i = Math.floor(x); const j = Math.floor(y); const a = x - i; const b = y - j; return (at(A, i, j) * (1 - a) + at(A, i + 1, j) * a) * (1 - b) + (at(A, i, j + 1) * (1 - a) + at(A, i + 1, j + 1) * a) * b; };
    for (let y = 0; y < gh; y++) {
      const by = (Y0 + y + 0.5) / f - 0.5; const j = Math.floor(by);
      for (let x = 0; x < gw; x++) {
        const bx = (X0 + x + 0.5) / f - 0.5; const i = Math.floor(bx);
        if (!at(bits, i, j) && !at(bits, i + 1, j) && !at(bits, i, j + 1) && !at(bits, i + 1, j + 1)) continue;
        const k = y * gw + x; const X = X0 + x; const Y = Y0 + y; const q = smooth(mix(bits, bx, by) + (E.vnoise(X * 0.17 + 3, Y * 0.17 + 8) - 0.5) * 0.24, 0.32, 0.68); if (q <= 0) continue;
        t.H[k] = t.H[k] * (1 - q) + mix(H0, bx, by) * q; t.land[k] = t.H[k] > 0 ? 1 : 0;
        if (q > 0.5) { t.lake[k] = -1; t.bare[k] = 0; t.B[k] = at(B0, Math.round(bx + (E.vnoise(X * 0.21 + 17, Y * 0.21) - 0.5) * 1.3), Math.round(by + (E.vnoise(X * 0.21, Y * 0.21 + 23) - 0.5) * 1.3)); }
      }
    }
  }

  // ───────────────── 本人が変えた国の範囲 ─────────────────
  /** データの形（番号）→ 国の印。県ごとの地図でなければ、日本は1つに */
  const codeOf = (s, opts) => { const D = R._t.data(); const q = D.shapes[s]; return q && !D.nobody.includes(q.c) ? (q.t === 'jp' && !opts.prefs ? 'JPN' : q.c) : ''; };
  /**
   * もとの地図の小マス（1マスを 2×2 に分けたもの）ごとに、本人が持ち主を変えた所か（1）。
   * 国境は、もとの地図の粗さで少しずれているだけの所もあるので、まわり1小マスに、今の持ち主のもとの土地が無い所だけを「変えた」とみて、少し広げる。
   * 16 小マスに足りないかたまりは、数えない（小さな島は、もとの地図では色を付けていないため）
   */
  const ruledOf = new Map();
  function changedLands(map, H0, base, who, opts, see) {
    const A = NS.Areas; const T = A.table(map, H0, '', null, see || null); const n = T.w * T.h; const own = map.real.own || {};
    const key = [base.it.id, map.seed, opts.around, opts.prefs, map.gw].join(); let own2 = ruledOf.get(key);
    if (!own2) { own2 = K.raster(base, base.M, base.target, base.world || opts.around, map.seed).own2; ruledOf.set(key, own2); if (ruledOf.size > 3) ruledOf.delete(ruledOf.keys().next().value); }
    const no = new Map([['', 0]]); const num = (c) => { if (!no.has(c)) no.set(c, no.size); return no.get(c); };
    const of = T.list.map((g) => { const a = g.areas.find((q) => own[q.id]); return num(a ? own[a.id][0].slice(1) : 'g' + g.key); });
    const shape = new Map(); const was = new Int16Array(n); const now = new Int16Array(n);
    for (let k = 0; k < n; k++) { const s = own2[k]; if (s >= 0) { if (!shape.has(s)) shape.set(s, num(codeOf(s, opts))); was[k] = shape.get(s); } if (T.lab[k] >= 0) now[k] = of[T.lab[k]]; }
    const { w, h } = T; const out = new Uint8Array(n); const core = []; let edge = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x; if (now[k] === was[k] || (T.land[k] !== 1 && own2[k] < 0)) continue; let ok = false;
      for (let b = -1; b <= 1 && !ok; b++) for (let a = -1; a <= 1; a++) { const X = x + a; const Y = y + b; if (X >= 0 && Y >= 0 && X < w && Y < h && was[Y * w + X] === now[k]) { ok = true; break; } }
      if (!ok) { out[k] = 2; core.push(k); }
    }
    core.forEach((k0) => {
      if (out[k0] !== 2) return; const q = [k0]; out[k0] = 1; for (let i = 0; i < q.length; i++) { const k = q[i]; const x = k % w; [x ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w].forEach((j) => { if (j >= 0 && j < n && out[j] === 2) { out[j] = 1; q.push(j); } }); }
      if (q.length < 16) q.forEach((k) => { out[k] = 0; }); else edge.push(...q);
    });
    const any = edge.length > 0;
    for (let s = 0; s < 3; s++) { const next = []; edge.forEach((k) => { const x = k % w; const put = (j) => { if (!out[j]) { out[j] = 1; next.push(j); } }; if (x) put(k - 1); if (x < w - 1) put(k + 1); if (k >= w) put(k - w); if (k < n - w) put(k + w); }); edge = next; }
    return any ? { out, w, h } : null;
  }
  /** 国と国の間の、細いすきま（-2。もとの地図の粗い形どうしが、少しずれている所）を、近い国でうめる。広い空き地は、そのまま */
  function fillGaps(L, w, h, r) {
    const n = L.length; const d = new Int16Array(n); const from = new Int16Array(n); let q = [];
    const each = (k, fn) => { const x = k % w; if (x) fn(k - 1); if (x < w - 1) fn(k + 1); if (k >= w) fn(k - w); if (k < n - w) fn(k + w); };
    for (let k = 0; k < n; k++) if (L[k] >= 0) each(k, (j) => { if (L[j] === -2 && !d[j]) { d[j] = 1; from[j] = L[k]; q.push(j); } });
    for (let i = 0; i < q.length; i++) { const k = q[i]; if (d[k] > r) continue; each(k, (j) => { if (L[j] === -2 && !d[j]) { d[j] = d[k] + 1; from[j] = from[k]; q.push(j); } }); }
    const all = q; const wide = new Uint8Array(n); q = []; for (let k = 0; k < n; k++) if (L[k] === -2 && (!d[k] || d[k] > r)) { wide[k] = 1; q.push(k); }
    for (let s = 0; s < r; s++) { const next = []; q.forEach((k) => each(k, (j) => { if (L[j] === -2 && !wide[j]) { wide[j] = 1; next.push(j); } })); q = next; }
    all.forEach((k) => { if (!wide[k]) L[k] = from[k]; });
  }
  /**
   * 紙の、国の範囲と国境を、範囲の表から作り直す（regs：データだけで作ったもの）。本人が変えた所は今の範囲、ほかはデータのこまかい形。
   * 紙の中に変えた所が無ければ、regs をそのまま返す
   */
  function ruled(regs, map, H0, base, v, rs, t, who, opts, z, see) {
    const C = changedLands(map, H0, base, who, opts, see); if (!C) return regs;
    const { f, X0, Y0, gw, gh } = z; const w2 = gw * 2; const h2 = gh * 2; const at = new Uint8Array(w2 * h2); let any = false;
    for (let y = 0; y < h2; y++) { const by = Math.floor((Y0 * 2 + y + 0.5) / f); for (let x = 0; x < w2; x++) { const bx = Math.floor((X0 * 2 + x + 0.5) / f); if (bx >= 0 && by >= 0 && bx < C.w && by < C.h && C.out[by * C.w + bx]) { at[y * w2 + x] = 1; any = true; } } }
    if (!any) return regs;
    const E = NS.MapEngine; const A = NS.Areas; const own = map.real.own || {}; const move = (pts) => pts.map(([x, y]) => [x * f - X0 * CELL, y * f - Y0 * CELL]);
    const back = new Map(); const areas = map.areas.filter((a) => isLand(a) && a.points && a.points.length > 2).map((a) => { const q = Object.assign({}, a, { points: move(a.points) }, a.holes ? { holes: a.holes.map(move) } : null); back.set(q, a); return q; });
    const T = A.table({ gw, gh, cell: CELL, areas }, t.H, '', null, see || null); const list = regs.regs.slice(); const idx = new Map(list.map((g, i) => [g.code, i]));
    const of = T.list.map((g) => { const a = g.areas.find((q) => own[q.id]); const c = a ? own[a.id][0].slice(1) : 'g' + g.key; if (!idx.has(c)) { idx.set(c, list.length); list.push({ name: g.name || '', code: c, group: E.sid(), made: back.get(g.areas[0]) }); } return idx.get(c); });
    const L2 = new Int16Array(w2 * h2).fill(-1); const shape = new Map();
    for (let k = 0; k < L2.length; k++) {
      if (at[k]) { L2[k] = T.lab[k] >= 0 && T.land[k] ? of[T.lab[k]] : T.land[k] === 1 ? -2 : -1; continue; }
      const s = rs.own2[k]; if (s < 0) { L2[k] = -1; continue; }
      if (!shape.has(s)) { const c = codeOf(s, opts); shape.set(s, c && idx.has(c) ? idx.get(c) : -2); } L2[k] = shape.get(s);
    }
    fillGaps(L2, w2, h2, Math.max(2, Math.ceil(f * 0.75)));
    const n = list.length; const lab = new Int16Array(gw * gh).fill(-1); const size = new Array(n).fill(0);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const k = y * gw + x; if (!t.land[k]) continue; const g = L2[(y * 2) * w2 + x * 2]; lab[k] = g < 0 ? -1 : g; if (g >= 0) size[g]++; }
    const lines = E.traceBorders(L2, w2, h2, (k) => T.land[k] === 1, 0.7);
    // 岸の外へ少しはみ出させる（塗りは陸の形で切り抜かれるので、岸との間にすきまができない）
    let edge = []; for (let i = 0; i < L2.length; i++) if (L2[i] >= 0) { const x = i % w2; if ((x && L2[i - 1] === -1) || (x < w2 - 1 && L2[i + 1] === -1) || (i >= w2 && L2[i - w2] === -1) || (i < L2.length - w2 && L2[i + w2] === -1)) edge.push(i); }
    for (let pass = 0; pass < 5; pass++) { const next = []; edge.forEach((i) => { const x = i % w2; const put = (j) => { if (L2[j] === -1) { L2[j] = L2[i]; next.push(j); } }; if (x) put(i - 1); if (x < w2 - 1) put(i + 1); if (i >= w2) put(i - w2); if (i < L2.length - w2) put(i + w2); }); edge = next; }
    const px = (q) => r1(q * CELL / 2); const pt = ([x, y]) => [px(x), px(y)]; const made = [];
    const box = list.map(() => [w2, h2, -1, -1]); for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { const g = L2[y * w2 + x]; if (g < 0) continue; const b = box[g]; if (x < b[0]) b[0] = x; if (x > b[2]) b[2] = x; if (y < b[1]) b[1] = y; if (y > b[3]) b[3] = y; }
    const ring = (pts, x, y) => A.inRing(x, y, pts);
    list.forEach((g, i) => {
      if (box[i][2] < 0) return; const loops = E.traceRegion(L2, w2, h2, i, 14, 0.8, box[i], true); const out = loops.filter((q) => q.area > 0).map((q) => ({ points: q.pts.map(pt), a: q.area, holes: [] }));
      loops.filter((q) => q.area < 0).forEach((q) => { const p = q.pts.map(pt); const o = out.filter((r) => ring(r.points, p[0][0], p[0][1])).sort((a, b) => a.a - b.a)[0]; if (o) o.holes.push(p); });
      out.forEach((o) => { const a = { id: 'ar' + E.sid(), points: o.points, color: '', opacity: 0.36, name: g.name, land: true, group: g.group, gen: 'country', _a: o.a, _k: 'c' + g.code }; if (o.holes.length) a.holes = o.holes; made.push(a); });
    });
    made.sort((a, b) => b._a - a._a).forEach((a) => { delete a._a; });
    // 国境。どの国とどの国の間かは、線の真ん中の両がわを見て決める
    const borders = []; const pref = opts.prefs; const cell = (x, y) => { const k = clamp(Math.floor(y), 0, h2 - 1) * w2 + clamp(Math.floor(x), 0, w2 - 1); return L2[k]; };
    lines.forEach((pts) => {
      let best = null; let bl = 0; for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (l > bl) { bl = l; best = [pts[i - 1], pts[i]]; } } if (!best) return;
      const [p, q] = best; const mx = (p[0] + q[0]) / 2; const my = (p[1] + q[1]) / 2; const nx = -(q[1] - p[1]) / bl; const ny = (q[0] - p[0]) / bl; let a = -1; let b = -1; for (const d of [0.8, 1.4, 2.2]) { if (a < 0) a = cell(mx + nx * d, my + ny * d); if (b < 0 || b === a) b = cell(mx - nx * d, my - ny * d); }
      const codes = [a, b].map((i) => (i >= 0 ? list[i].code : '')).sort(); const jp = pref && codes.every((c) => /^J/.test(c));
      borders.push({ id: 'ln' + E.sid(), kind: 'border', points: E.evenEdges(pts).map(pt), name: '', w: base.world ? 0.7 : jp ? 0.75 : 0.95, wobble: 0.05, gen: 'country', over: !base.world, _k: 'b' + codes.join() });
    });
    return { regs: list, lab, size, areas: made, borders };
  }

  // ───────────────── 山・木 ─────────────────
  /**
   * 山・丘・木・草・波。もとの地図の autoStamps と同じ考え方で、乱数は場所ごとに決める（見る範囲が変わっても、同じ木は同じ所に立つ）。
   * o: { size 山や木の大きさ, seed, X0, Y0, rivers, roads, bare(マスの番地) 植えない所, cut 本人がまいた木も植えない所, mask 文字や町の下（1 木・2 山）, groves 本人がまいた所 }
   */
  function plant(v, t, o) {
    const E = NS.MapEngine; const { gw, gh } = v; const W = gw * CELL; const Hp = gh * CELL; const ax = o.X0 * CELL; const ay = o.Y0 * CELL; const { H, B } = t; const Z = o.size; const KT = Z ** 0.62; const seed = o.seed;
    const cellAt = (x, y) => clamp(Math.floor(y / CELL), 0, gh - 1) * gw + clamp(Math.floor(x / CELL), 0, gw - 1);
    const at = (x, y) => H[cellAt(x, y)];
    const wet = new Uint8Array(gw * gh);
    const draw = (lines, r, bit) => lines.forEach((l) => { for (let i = 1; i < l.points.length; i++) {
      const [x0, y0] = l.points[i - 1]; const [x1, y1] = l.points[i]; const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (CELL * 0.6))); if (n > 4000) continue;
      for (let s = 0; s <= n; s++) { const cx = Math.floor((x0 + (x1 - x0) * s / n) / CELL); const cy = Math.floor((y0 + (y1 - y0) * s / n) / CELL); for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const x = cx + dx; const y = cy + dy; if (x >= 0 && y >= 0 && x < gw && y < gh) wet[y * gw + x] |= bit; } }
    } });
    draw(o.rivers, 1, 1); draw(o.roads || [], 0, 2);
    const onRoad = (x, y) => (wet[cellAt(x, y)] & 2) !== 0;
    const covers = (x, y, w, h) => { if (!o.roads || !o.roads.length) return false; for (let yy = y + 1; yy >= y - h; yy -= 3) { const half = w * Math.min(1, 1 - (y - yy) / h); for (let xx = x - half; xx <= x + half; xx += 3) if (onRoad(xx, yy)) return true; } return false; };
    const out = []; let no = 0; const used = new Set(); // 木を植えた番地
    let bare = o.bare; const put = (a, x, y, s, i, j, big) => {
      if (x < 2 || y < 2 || x > W - 2 || y > Hp - 2) return null; const k = cellAt(x, y);
      if (wet[k] & 1 || (!big && (onRoad(x, y) || onRoad(x, y - 4 * s))) || (bare && bare[k]) || (!big && t.bare[k])) return null;
      if (o.mask && o.mask[cellAt(x, y - (big ? 9 : 5) * s)] & (big ? 2 : 1)) return null;
      const st = { id: 'zn' + (no++).toString(36), a, x: r1(x), y: r1(y), s: Math.round(s * 100) / 100, r: 0, f: K.rnd(i, j, seed + 91) < 0.5, v: Math.floor(K.rnd(i, j, seed + 92) * 8) }; out.push(st); if (!big) used.add(i + ',' + j); return st;
    };
    // 山
    const GS = 40; const nx = Math.ceil(W / GS) + 1; const ny = Math.ceil(Hp / GS) + 1; const grid = Array.from({ length: nx * ny }, () => []);
    const near = (x, y, fn) => { const gx = Math.floor(x / GS); const gy = Math.floor(y / GS); for (let b = Math.max(0, gy - 1); b <= Math.min(ny - 1, gy + 1); b++) for (let a = Math.max(0, gx - 1); a <= Math.min(nx - 1, gx + 1); a++) for (const q of grid[b * nx + a]) if (fn(q)) return true; return false; };
    const add = (q) => { grid[clamp(Math.floor(q.y / GS), 0, ny - 1) * nx + clamp(Math.floor(q.x / GS), 0, nx - 1)].push(q); };
    const cs = 6 * Math.max(0.6, Z); const cand = [];
    for (let j = Math.floor(ay / cs); j <= (ay + Hp) / cs; j++) for (let i = Math.floor(ax / cs); i <= (ax + W) / cs; i++) {
      const x = (i + K.rnd(i, j, seed + 1)) * cs - ax; const y = (j + K.rnd(i, j, seed + 2)) * cs - ay; if (x < 0 || y < 0 || x >= W || y >= Hp) continue;
      const h = at(x, y); if (h <= 0.3) continue;
      const ridge = h - (at(x - 14, y) + at(x + 14, y) + at(x, y - 14) + at(x, y + 14)) / 4;
      cand.push({ x, y, h, ridge, i, j, o: h + ridge * 2 + (K.rnd(i, j, seed + 3) - 0.5) * 0.05 });
    }
    cand.sort((a, b) => b.o - a.o);
    const RC = 48 * Z; const cos = []; for (let q = 0; q < 8; q++) cos.push([Math.cos(q * Math.PI / 4), Math.sin(q * Math.PI / 4)]);
    const crest = (c) => { if (c.h >= 0.56) return true; let ring = 0; for (const [p, q] of cos) { const far = at(c.x + p * RC, c.y + q * RC); if (far >= c.h + 0.1 || at(c.x + p * RC / 2, c.y + q * RC / 2) >= c.h + 0.1) return true; ring += far / 8; } return c.h - ring >= 0.08; };
    const PTS = [[-1, 0], [1, 0], [-0.55, -0.5], [0.55, -0.5], [0, -0.9]];
    const fine = smooth(Math.log2(4.4 / v.km), 0, 2); const gap = 0.64 * (1 + 0.42 * fine); // 1マスが細かいほど、山の間をあける（谷や、斜面の森が見えるように）
    for (const c of cand) {
      const u = (n) => K.rnd(c.i, c.j, seed + n); const upland = c.h > 0.42 && !crest(c);
      if (c.h > 0.42 && !upland) {
        if (c.h < 0.72 && (c.ridge < -0.015 || E.vnoise((c.x + ax) * 0.018 + 41.3, (c.y + ay) * 0.018 + 7.9) < 0.3) && u(4) < 0.6) continue;
        let sc = 0.6 + Math.min(1, (c.h - 0.42) / 0.45) * 0.62 + Math.max(0, c.ridge) * 1.8 + u(5) * 0.16; let mass = 0;
        for (const [p, q] of cos) if (at(c.x + p * 30 * Z, c.y + q * 30 * Z) > 0.42) mass++;
        sc *= (1 + Math.max(0, mass - 3) / 5 * 0.55) * Z;
        const fits = (k) => PTS.every(([dx, dy]) => at(c.x + dx * 15 * k, c.y + dy * 15 * k) > 0.03) && at(c.x, c.y + 2) > 0.03;
        while (sc > 0.5 * Z && !fits(sc)) sc *= 0.86;
        if (sc <= 0.5 * Z && !fits(sc)) continue;
        const r = 14 * sc; if (near(c.x, c.y, (q) => Math.hypot(c.x - q.x, (c.y - q.y) * 1.45) < (r + q.r) * gap)) continue;
        const snowy = c.h > 0.74; if (covers(c.x, c.y, 12 * sc, (snowy ? 32 : 26) * sc)) continue;
        put(snowy ? (u(6) < 0.55 ? 'mountain-snow' : 'mountain-tall') : (c.h > 0.62 && u(6) < 0.18 ? 'mountain-snow' : 'mountain'), c.x, c.y, sc, c.i, c.j, true); add({ x: c.x, y: c.y, r, k: 1, h: c.h });
      } else if (c.h > 0.35 && c.h <= 0.42 && c.ridge > -0.01 && u(7) < 0.5) {
        const sc = (0.5 + (c.h - 0.35) * 1.6 + u(5) * 0.1) * Z; const r = 14 * sc; const w = 15 * sc;
        if (!(at(c.x - w, c.y) > 0.03 && at(c.x + w, c.y) > 0.03 && at(c.x, c.y + 2) > 0.03)) continue;
        if (near(c.x, c.y, (q) => Math.hypot(c.x - q.x, (c.y - q.y) * 1.45) < (r + q.r) * (gap - 0.02)) || !near(c.x, c.y, (q) => q.k === 1 && q.h >= 0.5 && Math.hypot(c.x - q.x, c.y - q.y) < (r + q.r) * 1.6) || covers(c.x, c.y, 12 * sc, 26 * sc)) continue;
        put('mountain', c.x, c.y, sc, c.i, c.j, true); add({ x: c.x, y: c.y, r, k: 2, h: c.h });
      } else if (upland ? u(8) < 0.2 : (c.h > 0.26 && c.h <= 0.42 && u(8) < 0.17)) {
        const sc = (0.8 + u(5) * 0.35 + (c.h > 0.42 ? 0.15 : 0)) * Math.max(0.6, Z); const r = 12 * sc;
        if (at(c.x - 13 * sc, c.y) <= 0.03 || at(c.x + 13 * sc, c.y) <= 0.03 || t.bare[cellAt(c.x, c.y)] || near(c.x, c.y, (q) => Math.hypot(c.x - q.x, (c.y - q.y) * 1.5) < (r + q.r) * (q.k === 3 ? 1.35 : 0.72)) || covers(c.x, c.y, 11 * sc, 9 * sc)) continue;
        put('hill', c.x, c.y, sc, c.i, c.j, true); add({ x: c.x, y: c.y, r, k: 3, h: c.h });
      }
    }
    // 木・草
    const top = 0.42 + 0.24 * fine; const ts = 6.7 * KT * (o.sparse || 1); const tr = ts * 0.86; const north = clamp((Math.abs(v.lat0) - 26) / 26, 0, 1); // 針葉樹の割合（北へ行くほど多い）
    for (let j = Math.floor(ay / tr); j <= (ay + Hp) / tr; j++) for (let i = Math.floor(ax / ts); i <= (ax + W) / ts; i++) {
      const u = (n) => K.rnd(i, j, seed + n); const x = (i + 0.5 * (j & 1) + 0.5 + (u(21) - 0.5) * 0.9) * ts - ax; const y = (j + 0.5 + (u(22) - 0.5) * 0.8) * tr - ay; if (x < 0 || y < 0 || x >= W || y >= Hp) continue;
      const k = cellAt(x, y); const h = H[k]; if (h <= 0.02 || h > top) continue; const b = B[k]; const c = u(23);
      if (h > 0.42 && ((b !== 1 && b !== 5) || c > 0.8 || near(x, y, (q) => q.k !== 3 && Math.abs(x - q.x) < q.r * 0.95 && y > q.y - q.r * 1.5 && y < q.y + 1.5))) continue; // 山の間の森
      if (b === 1) { if (c < 0.88) put(u(24) < 0.12 + north * 0.72 ? 'tree-conifer' : 'tree-round', x, y, (0.8 + u(25) * 0.28) * KT, i, j); } else if (b === 5) { if (c < 0.88) put(u(24) < 0.82 ? 'tree-jungle' : 'tree-palm', x, y, (0.82 + u(25) * 0.28) * KT, i, j); } else if (b === 4) {
        const z = E.vnoise((x + ax) * 0.02 + 9.1, (y + ay) * 0.02 + 3.7); if ((z > 0.55 && h < 0.4 && c < 0.75) || c < 0.05) put('tree-snow', x, y, (0.84 + u(25) * 0.22) * KT, i, j);
      } else if (b === 2) { if (c < 0.034) put('dune', x, y, (0.8 + u(25) * 0.4) * Math.max(0.7, KT), i, j); } else if (b === 3) { if (c < 0.34) put('reeds', x, y, (0.9 + u(25) * 0.2) * KT, i, j); } else if (b === 7) { if (c < 0.18) put('rocks', x, y, (0.8 + u(25) * 0.3) * KT, i, j); } else if (b === 0) {
        if (c < 0.02) put('tree-round', x, y, 0.9 * KT, i, j); else if (c < 0.052 && h < 0.3) put('grass', x, y, (0.75 + u(25) * 0.3) * KT, i, j); else if (c < 0.064) put('bush', x, y, (0.8 + u(25) * 0.3) * KT, i, j);
      }
    }
    // 草原の小さな林
    const gs = 64;
    for (let j = Math.floor(ay / gs); j <= (ay + Hp) / gs; j++) for (let i = Math.floor(ax / gs); i <= (ax + W) / gs; i++) {
      const u = (n) => K.rnd(i, j, seed + 200 + n); if (u(0) > 0.3) continue;
      const cx = (i + 0.5 + (u(1) - 0.5) * 0.8) * gs - ax; const cy = (j + 0.5 + (u(2) - 0.5) * 0.8) * gs - ay; if (cx < 8 || cy < 8 || cx > W - 8 || cy > Hp - 8) continue;
      const h = at(cx, cy); if (h <= 0.04 || h > 0.3 || B[cellAt(cx, cy)] !== 0 || near(cx, cy, (q) => Math.hypot(cx - q.x, cy - q.y) < q.r + 14 * KT)) continue;
      const n = 3 + Math.floor(u(3) * 5); const L = (6 + n * 1.3) * KT;
      for (let q = 0; q < n; q++) { const a = u(10 + q) * Math.PI * 2; const rr = Math.sqrt(u(20 + q)) * L; const x = cx + Math.cos(a) * rr; const y = cy + Math.sin(a) * rr * 0.65; if (at(x, y) > 0.03 && B[cellAt(x, y)] === 0) put(u(30 + q) < 0.8 ? 'tree-round' : 'bush', x, y, (0.8 + u(40 + q) * 0.25) * KT, i * 8 + q, j); }
    }
    // 本人が筆でまいた木や山：まいた所ぜんぶへ（もとの地図の1本ずつを、そのまま広げると、まばらになるため）
    const groves = (big, cs1, cs2, half) => {
      const best = new Map(); (o.groves || []).forEach((g) => { if (g.big !== big) return;
        for (let j = Math.floor((g.y - g.r + ay) / cs2) - 1; j <= (g.y + g.r + ay) / cs2; j++) for (let i = Math.floor((g.x - g.r + ax) / cs1) - 1; i <= (g.x + g.r + ax) / cs1; i++) {
          const x = (i + half * (j & 1) + 0.5 + (K.rnd(i, j, seed + 21) - 0.5) * 0.9) * cs1 - ax; const y = (j + 0.5 + (K.rnd(i, j, seed + 22) - 0.5) * 0.8) * cs2 - ay; const d = Math.hypot(x - g.x, y - g.y); if (d > g.r) continue;
          const id = i + ',' + j; const q = best.get(id); if (!q || d < q.d) best.set(id, { d, g, x, y, i, j });
        } });
      return Array.from(best.values()).filter((q) => at(q.x, q.y) > 0.012 && K.rnd(q.i, q.j, seed + 23) < q.g.p);
    };
    const paint = (st, g) => { if (st && g.tint) st.tint = g.tint; };
    if (o.groves && o.groves.length) { bare = o.cut;
      groves(true, 15 * Z, 11 * Z, 0.5).sort((p, q) => K.rnd(p.i, p.j, seed + 24) - K.rnd(q.i, q.j, seed + 24)).forEach(({ g, x, y, i, j }) => { const sc = g.s * (0.82 + K.rnd(i, j, seed + 25) * 0.36); const r = 14 * sc; if (near(x, y, (q) => Math.hypot(x - q.x, (y - q.y) * 1.45) < (r + q.r) * 0.72)) return; const st = put(g.a, x, y, sc, i, j, true); if (st) { paint(st, g); add({ x, y, r, k: g.a === 'hill' ? 3 : 1, h: 0.6 }); } });

      groves(false, ts, tr, 0.5).forEach(({ g, x, y, i, j }) => { if (!used.has(i + ',' + j)) paint(put(g.a, x, y, g.s * (0.86 + K.rnd(i, j, seed + 25) * 0.28), i, j), g); }); bare = o.bare;
    }
    // 沖の波
    const ws = 105; const wr = ws * 0.75;
    for (let j = Math.floor(ay / wr); j <= (ay + Hp) / wr; j++) for (let i = Math.floor(ax / ws); i <= (ax + W) / ws; i++) {
      const u = (n) => K.rnd(i, j, seed + 300 + n); if (u(0) > 0.5) continue; const x = (i + 0.5 + (u(1) - 0.5) * 0.7) * ws - ax; const y = (j + 0.5 + (u(2) - 0.5) * 0.66) * wr - ay; if (x < 24 || y < 10 || x > W - 24 || y > Hp - 10) continue;
      if ([[0, 0], [34, 0], [-34, 0], [0, 34], [0, -34]].every(([p, q]) => at(x + p, y + q) < -0.12)) put('wave', x, y, 0.9 + u(3) * 0.35, i, j, true);
    }
    return out.sort((p, q) => p.y - q.y);
  }

  /** 本人の物のうち、筆でまいた木や山（1本だけ置いた物・名前のある物はのぞく）を、まいた所（丸の集まり）にする */
  function grovesOf(list, f, X0, Y0, W, Hp, Zb, Z) {
    const rest = []; const nat = []; list.forEach((s) => (!s.lv && !s.name && !s.entryId && !s.note && K.LANDY.test(s.a) && s.a !== 'volcano' ? nat : rest).push(s)); const groves = [];
    [true, false].forEach((big) => {
      const l = nat.filter((s) => /^(mountain|hill)/.test(s.a) === big); if (!l.length) return; const G = big ? 70 : 34; const far = G * Math.max(0.6, Zb); const grid = new Map(); const id = (x, y) => Math.floor(x / G) * 100003 + Math.floor(y / G);
      l.forEach((s) => { const q = id(s.x, s.y); if (!grid.has(q)) grid.set(q, []); grid.get(q).push(s); });
      const typical = (big ? 17 * Zb : 6.7 * Zb ** 0.62) * 1.15; const k = big ? Z / Zb : (Z / Zb) ** 0.62;
      l.forEach((s) => {
        const x = s.x * f - X0 * CELL; const y = s.y * f - Y0 * CELL; let d = far; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) (grid.get(id(s.x + a * G, s.y + b * G)) || []).forEach((q) => { if (q !== s) d = Math.min(d, Math.hypot(q.x - s.x, q.y - s.y)); });
        if (d >= far) { rest.push(s); return; } const r = Math.max(d * 0.8, typical * 0.6) * f; if (x < -r || y < -r || x > W + r || y > Hp + r) return;
        groves.push({ x, y, r, a: s.a, s: (s.s || 1) * k, tint: s.tint, big, p: clamp((typical / Math.max(1, d)) ** 1.2, 0.12, 1) });
      });
    });
    return { rest, groves };
  }

  // ───────────────── 紙を作る ─────────────────
  const CROWD = 5; const CROWD_END = 12; // まわりに置いてよい町の数。これより拡大できない、いちばん細かい段では、残りも出す
  const scaleOf = (km) => Math.round(clamp(0.98 - 0.27 * Math.log10(Math.max(1, km)), 0.5, 1) * 100) / 100;
  /** 印 → 紙の上での id（いつも同じ。選んだまま倍率が変わっても、同じ物と分かるように） */
  function idOf(key, no) { let h = 5381; for (const c of key) h = Math.imul(h, 33) ^ c.codePointAt(0); return 'z' + key[0] + (h >>> 0).toString(36) + (no ? '_' + no : ''); }
  const plain = (s) => s.replace(/（.*?）/g, '');

  /**
   * 紙を1枚作る（段ごとに、これからすることの名前を返す）。
   * map … もとの地図、H0・B0 … もとの地図の高さと地面、plan … { k 倍率（2 の何乗か）, X0, Y0, gw, gh }、o.hide … いまの時代には無い領域の id
   * 返り値：地図と同じ形の物（高さと地面は H・B に、そのまま）。sheet.src … 紙の物の id → [印, もとの地図の物の id の一覧]
   */
  function* derive(map, H0, B0, plan, o) {
    o = o || {}; const E = NS.MapEngine; const { k, X0, Y0, gw, gh } = plan; const f = 2 ** k; const N = gw * gh; const W = gw * CELL; const Hp = gh * CELL;
    const real = map.real; const opts = Object.assign({ around: true, borders: true, prefs: false, towns: true, rivers: true, names: true }, real.opts); const seed = map.seed;
    const base = baseOf(map); const it = base.it;
    const landAt = (X, Y) => { const x = Math.floor(X / f); const y = Math.floor(Y / f); return x >= 0 && y >= 0 && x < map.gw && y < map.gh && H0[y * map.gw + x] > 0; };
    const v = windowAt(base, f, X0, Y0, gw, gh, seed, landAt); const M = K.mapper(v);
    const z = { k, f, X0, Y0, gw, gh }; const who = sortOut(map, z); const { keep, mine, gone, look } = who; const src = {}; const hide = o.hide && o.hide.length ? new Set(o.hide) : null; const see = hide ? (a) => !hide.has(a.id) : null;
    yield '海岸線';
    const rs = K.raster(v, M, base.target, base.world || opts.around, seed);
    const lakes = opts.rivers === false ? [] : K.lakesOf(v, M);
    yield '高さと地面';
    const t = K.terrain(v, M, rs, lakes, seed, Math.abs(v.lat0) < 55 ? null : K.iceRidges(v, M));
    if (real.mod) painted(t, map, H0, B0, z);
    yield '川と湖';

    // 見た目。山や文字の大きさを本人が変えていれば、同じ割合で
    const st = JSON.parse(JSON.stringify(map.style)); const bs = scaleOf(base.world ? 1e9 : base.km); const bl = base.world ? 0.65 : map.gw * CELL > 1380 ? 0.8 : 1;
    const ratio = clamp((+map.style.symbolScale || bs) / bs, 0.4, 2.5); const tr = clamp((+map.style.labelScale || 1) / bl, 0.4, 2.5);
    st.symbolScale = Math.round(clamp(scaleOf(v.km) * ratio, 0.3, 1.6) * 100) / 100; st.labelScale = TEXT / clamp(W / 92, 9, 18) * tr;
    st.kmPerCell = (+map.style.kmPerCell || base.km) / f; st.world = false; st.ice = false; delete st.iceEdge; st.stain = 0; st.vignette = false; st.rhumb = false; if (st.grid === 'latlon') st.grid = 'geo';
    const sheet = { id: map.id, name: map.name, gw, gh, cell: CELL, seed, H: t.H, B: t.B, stamps: [], lines: [], areas: [], labels: [], style: st, layers: JSON.parse(JSON.stringify(map.layers || {})), sheet: { k, f, X0, Y0, gw, gh, km: v.km, src } };
    if (base.world) sheet.region = { geo: { lon0: X0 / f / map.gw * 360 - 180, lat0: 90 - Y0 / f / map.gh * 180, lon1: (X0 + gw) / f / map.gw * 360 - 180, lat1: 90 - (Y0 + gh) / f / map.gh * 180, ts: 0, step: E.geoStep({ lon0: 0, lon1: 280 / f / map.gw * 360, lat0: 0, lat1: 0 }) } }; // 経緯線の間隔は、段で決める（紙の広さで変えると、となりの紙や下絵と、線がずれる）
    else sheet.sheet.laea = { lon0: base.P.lon0, lat0: base.P.lat0, km: v.km, left: v.left, top: v.top, span: 280 * v.km };
    /** 紙の物に id を付け、もとの地図の物（あれば）の、名前や色などを写す */
    const count = new Map(); const sign = (q, key, skip) => {
      const from = keep.get(key); const n = count.get(key) || 0; count.set(key, n + 1);
      if (from && from.length === 1 && !n) q.id = from[0].id; else q.id = idOf(key, n);
      src[q.id] = [key, from ? from.map((s) => s.id) : []]; delete q._k;
      const l = from ? from[0] : look.get(key); if (l) for (const p in l) if (!skip.includes(p) && p !== 'key' && p !== 'lv') q[p] = l[p];
      const e = !from && who.edit[key]; if (e) Object.assign(q, e);
      return q;
    };

    // 川
    const LOOK = ['id', 'points', 'w', 'tr', 't0', 'into', 'from', 'kind', 'wobble', 'jn'];
    let rivers = opts.rivers === false ? [] : K.riversOf(v, M, t, seed).filter((l) => !gone.has(l._k)); const names0 = new Map(); const ids = new Map();
    rivers.forEach((l) => { const old = l.id; const key = l._k; const w = l.w; const n0 = l.name; sign(l, key, LOOK); ids.set(old, l.id); names0.set(l.id, n0); const b = keep.get(key); if (b) { l.w = w; if (b[0].kind !== 'river' && b[0].kind !== 'stream') l.kind = b[0].kind; } });
    rivers.forEach((l) => { if (l.into) { if (ids.has(l.into)) l.into = ids.get(l.into); else delete l.into; } });
    const gr = grovesOf(mine.stamps, f, X0, Y0, W, Hp, +map.style.symbolScale || bs, st.symbolScale); mine.stamps = gr.rest;
    const own = mineOf(mine, f, X0, Y0, W, Hp); sheet.lines = rivers;
    const wetLines = rivers.concat(own.lines.filter((l) => l.kind === 'river' || l.kind === 'stream'));

    // 文字と町の場所
    const b = K.board(W, Hp, 3); const unit = TEXT * tr; const tsc = 0.85;
    const block = (s) => { const r = 11 * (s.s || 1); const fs = +s.ls || unit; const n = s.name ? Array.from(s.name).length * fs / 2 + 2 : 0; b.add([s.x - r, s.y - r * 1.6, s.x + r, s.y + r * 0.6]); if (n) b.add([s.x - n, s.y + r * 0.4, s.x + n, s.y + r * 0.4 + fs * 1.3]); };
    own.stamps.forEach(block); own.labels.forEach((l) => b.addText(E.labelGlyphs(l), l.size || 16));
    const towns = opts.towns ? K.townsOf(v, M, t, rs, base.target, opts, it).filter((q) => !gone.has(q.key)) : []; const put = [];
    /** まわり（半径 26 マス）に、もう CROWD 個あるか。紙の大きさや形によらず、同じ所には、いつも同じくらいの数の町が出るように */
    const mid = [0, 0]; M.from(gw / 2, gh / 2, mid); const crowd = k >= deepest(map, mid[0], mid[1]) ? CROWD_END : CROWD;
    const full = (q) => { let n = 0; for (const s of put) if (Math.hypot(s.x - q.x, s.y - q.y) < 26 * CELL && ++n >= crowd) return true; return false; };
    /** いちばん細かい段では、すぐとなりの、まだ置いていない町の上に、名前をかぶせない（その町が出せなくなるので） */
    const over = crowd === CROWD_END ? (r, me) => towns.some((o) => o !== me && !o.done && o.key !== me.key && o.x > r[0] - 10 && o.x < r[2] + 10 && o.y > r[1] - 10 && o.y < r[3] + 10) : null;
    const place = (q, sc) => {
      const from = (keep.get(q.key) || [])[0] || look.get(q.key); const q2 = from && from.name !== q.name ? Object.assign({}, q, { name: from.name || '' }) : q; const s = K.putTown(q2, b, unit, sc || tsc, over); if (!s) return null;
      const lp = s.lp; const s0 = s.s; sign(s, q.key, ['id', 'x', 'y', 's', 'lp', 'z']); s.lp = lp; if (from) { const b0 = q.key[0] === 'p' ? 0.8 : base.world && keep.has(q.key) ? 0.6 : 0.85; s.s = Math.round(s0 * (from.s || b0) / b0 * 100) / 100; } q.done = true; return s;
    };
    const go = (list, all) => { for (const q of list) { if (put.length >= 160) break; if (!q.done && (all || !full(q))) { const s = place(q); if (s) put.push(s); } } };
    go(towns.filter((q) => keep.has(q.key)), true); // もとの地図に出ている町は、かならず先に
    go(towns.filter((q) => q.flag === 2 || q.rank <= 2 || (q.flag && inJapan(v.lon0, v.lat0))), base.world ? false : true);

    yield '国境と名前';
    let regs = null; const texts = (T) => { const key = 'l' + T; if (gone.has(key)) return null; const from = (keep.get(key) || [])[0] || look.get(key) || who.edit[key]; return { key, text: (from && from.text) || T }; };
    /** 自動の文字を1つ足す（もとの地図の同じ文字に、本人が付けた名前・色・書体を使う） */
    const label = (lb, T) => { const text = lb.text; sign(lb, 'l' + T, ['id', 'x', 'y', 'size', 'rotation', 'vertical', 'curve', 'spacing', 'group', 'gen']); lb.text = lb.text || text; sheet.labels.push(lb); };
    if (opts.borders) regs = countries(sheet, map, v, M, rs, t, opts, who, own, { z, H0, base, see, sign, b, put, label, texts, home: base.home, title: it.name });
    // 都道府県の境と名前（こまかい段だけ）
    const jp = !opts.prefs && v.km < 2.4 && inJapan(v.lon0, v.lat0) ? prefectures(v, rs, t) : null;
    if (jp) {
      jp.lines.filter((l) => !gone.has(l._k)).forEach((l) => { sign(l, l._k, LOOK); sheet.lines.push(l); });
      if (jp.names.filter((n, i) => jp.size[i] > 40).length > 1) nameRegions(sheet, v, t, jp.lab, jp.names, jp.size, put, b, texts, label, (i, q) => ({ style: 'area', size: Math.min(q.fs, 17), spacing: 0.35, rotation: q.rot || 0, vertical: false, curve: 0, gen: 'feature' }), {});
    }
    const peaks = []; const rk = []; const peak = (from, to) => K.peaksOf(v, M, t, b, unit, from, to, rk, (q) => { if (gone.has(q.key)) return null; const s = place(q, 0.8); if (s) { s.gen = 'peak'; const b0 = keep.get(q.key); if (!b0) s.a = 'sym-peak'; peaks.push(s); } return s; });
    if (opts.names) peak(0, 2);
    if (crowd === CROWD_END) go(towns); // いちばん細かい段では、平野や山地の名前より先に、町を置く（名前が真上に乗って、町が消えないように）

    yield '海や山の名前';
    if (opts.names) {
      const lim = K.limOf(v); const D = R._t.data(); const cand = []; D.areas.forEach((a, i) => { if (K.isNear(v, D.areaPts[i], lim) || K.inRing2(D.areaPts[i], v.lon0, v.lat0)) cand.push(i); });
      const seas = K.seasOf(v, M, t, cand.filter((i) => D.areas[i][1] === 'sea'));
      const south = inJapan(v.lon0, v.lat0) && (base.home || v.km < 9) ? cand.find((i) => D.areas[i][0] === 'フィリピン海') : undefined; const pac = south == null ? undefined : cand.filter((i) => D.areas[i][0] === '太平洋' && seas.has(i)).sort((p, q) => seas.get(q).length - seas.get(p).length)[0];
      if (pac != null && seas.has(south)) { seas.set(pac, seas.get(pac).concat(seas.get(south))); seas.delete(south); }
      const used = new Set(); let nS = 0; let nL = 0; const maxS = clamp(Math.round(N / 9000), 4, 12); const maxL = clamp(Math.round(N / 5200), 6, 20);
      cand.sort((p, q) => D.areas[p][2] - D.areas[q][2]).forEach((i) => {
        const a = i === south ? ['太平洋', 'sea', 0] : D.areas[i]; const sea = a[1] === 'sea'; if (used.has(a[0]) || (sea ? nS >= maxS : nL >= maxL)) return; const T = texts(a[0]); if (!T) return;
        const lb = K.areaName(v, M, t, b, [T.text].concat(a.slice(1)), i, { seas, open: 0.13 }); if (lb) { label(lb, a[0]); used.add(a[0]); if (sea) nS++; else nL++; }
      });
      const taken = new Set(towns.map((q) => q.name).concat(sheet.labels.map((l) => l.text), own.labels.map((l) => l.text), regs ? regs.regs.map((g) => '国 ' + g.name) : [])); gone.forEach((key) => { if (key[0] === 'l') taken.add(key.slice(1)); });
      K.isleNames(v, rs, t, b, it, clamp(Math.round(N / 5000), 6, 20), taken).forEach((lb) => label(lb, lb.text));
    }

    yield '町と川の名前';
    go(towns);
    if (opts.names) {
      const wet = new Set(); lakes.slice().sort((p, q) => q.cells - p.cells).slice(0, 16).forEach((l) => { const T = l.name && !wet.has(l.name) && texts(l.name); if (!T) return; const lb = K.lakeName(v, t, b, Object.assign({}, l, { name: T.text }), lakes.indexOf(l)); if (lb) { label(lb, l.name); wet.add(l.name); } });
      peak(3, 99);
      const tmp = { gw, gh, cell: CELL, style: Object.assign({}, st), labels: sheet.labels.concat(own.labels), stamps: put.concat(peaks, own.stamps), lines: rivers.map((l) => Object.assign({}, l, { name: names0.get(l.id) || '' })) };
      E.autoFeatureNames(tmp, seed, t.H, { real: { max: clamp(Math.round(N / 5200), 6, 18), edge: 4 } }).forEach((lb) => { const T = texts(lb.text); if (T) { const n0 = lb.text; lb.text = T.text; label(lb, n0); } });
    }

    // 山・木など。町と文字の下のものは、どける
    yield '山と森';
    const mask = new Uint8Array(N); const cover = (x, y, rx, ry, bit) => { for (let q = Math.max(0, Math.floor((y - ry) / CELL)); q <= Math.min(gh - 1, Math.floor((y + ry) / CELL)); q++) for (let p = Math.max(0, Math.floor((x - rx) / CELL)); p <= Math.min(gw - 1, Math.floor((x + rx) / CELL)); p++) mask[q * gw + p] |= bit; };
    const Z = st.symbolScale; const KT = Z ** 0.62;
    sheet.labels.concat(own.labels).forEach((lb) => { if (lb.style === 'sea' || lb.style === 'river') return; E.labelGlyphs(lb).forEach(([x, y]) => { const s = lb.size || 16; cover(x, y, s * 0.5 + 2 * KT, s * 0.5 + 3 * KT, 1); cover(x, y, s * 0.62 + 5 * Z, s * 0.62 + 7 * Z, 2); }); });
    put.concat(peaks, own.stamps).forEach((s) => { cover(s.x, s.y, 11 * (s.s || 1), 11 * (s.s || 1), 3); const fs = unit; const n = s.name ? Array.from(s.name).length * fs : 0; if (n) { const at = s.lp === 'right' ? [s.x + 8 + n / 2, s.y] : s.lp === 'left' ? [s.x - 8 - n / 2, s.y] : s.lp === 'above' ? [s.x, s.y - 6 - fs * 0.6] : [s.x, s.y + 6 + fs * 0.6]; cover(at[0], at[1], n / 2, fs * 0.5, 1); cover(at[0], at[1], n / 2 + 2, fs * 0.6 + 2, 2); } });
    const no = erased(map, f, X0, Y0, gw, gh); const wild = plant(v, t, { size: Z, seed, X0, Y0, rivers: wetLines, roads: own.lines.filter((l) => /^(highway|road|trail)$/.test(l.kind)), mask, bare: no.bare, cut: no.cut, sparse: o.sparse, groves: gr.groves });
    sheet.lines = sheet.lines.concat(own.lines); sheet.labels = sheet.labels.concat(own.labels); sheet.areas = sheet.areas.concat(own.areas);
    sheet.stamps = wild.concat(put, own.stamps).sort((p, q) => ((p.z || 0) - (q.z || 0)) || (p.y - q.y)).concat(peaks);
    sheet.lines.forEach((l) => { delete l._a; delete l._rank; delete l._k; });
    return sheet;
  }

  /** 本人の物を、紙の場所へ写す。紙から遠い物は、のぞく */
  function mineOf(mine, f, X0, Y0, W, Hp) {
    const px = (x) => x * f - X0 * CELL; const py = (y) => y * f - Y0 * CELL; const out = { stamps: [], lines: [], areas: [], labels: [] }; const pad = 80;
    const move = (s) => Object.assign({}, s, { x: r1(px(s.x)), y: r1(py(s.y)) });
    mine.stamps.forEach((s) => { if (s.a === 'compass') return; const q = move(s); if (q.x > -pad && q.y > -pad && q.x < W + pad && q.y < Hp + pad) out.stamps.push(q); });
    mine.labels.forEach((l) => { const q = move(l); const n = (l.size || 16) * Array.from(l.text || '').length; if (q.x > -n && q.y > -n && q.x < W + n && q.y < Hp + n) out.labels.push(q); });
    const touch = (pts) => { let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity; for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return px(x1) > -pad && py(y1) > -pad && px(x0) < W + pad && py(y0) < Hp + pad; };
    const line = (pts) => pts.map(([x, y]) => [r1(px(x)), r1(py(y))]);
    mine.lines.forEach((l) => { if (l.points && l.points.length > 1 && touch(l.points)) out.lines.push(Object.assign({}, l, { points: line(l.points) })); });
    mine.areas.forEach((a) => { if (a.points && a.points.length > 2 && touch(a.points)) out.areas.push(Object.assign({}, a, { points: line(a.points) }, a.holes ? { holes: a.holes.map(line) } : null)); });
    return out;
  }

  /** 植えない所。bare … 本人が木や山をぜんぶ消した所（もとの地図の 4×4 マスごと）と、拡大して消した所。cut … 拡大して消した所だけ */
  function erased(map, f, X0, Y0, gw, gh) {
    const now = K.wildBlocks(map); const was = K.unpack(map.real.wild, now.bits.length); let any = false; const no = new Uint8Array(was.length); for (let i = 0; i < no.length; i++) if (was[i] && !now.bits[i]) { no[i] = 1; any = true; }
    // もとの地図で、たまたま木の無かったマスも、まわりがぜんぶ消してあれば、消した所に入れる
    if (any) for (let pass = 0; pass < 3; pass++) { const more = []; for (let y = 0; y < now.h; y++) for (let x = 0; x < now.w; x++) { const i = y * now.w + x; if (no[i] || was[i] || now.bits[i]) continue; let cutN = 0; let left = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const p = x + a; const q = y + b; if (p < 0 || q < 0 || p >= now.w || q >= now.h) continue; const j = q * now.w + p; if (no[j]) cutN++; else if (was[j]) left++; } if (cutN > 2 && cutN > left * 2) more.push(i); } more.forEach((i) => { no[i] = 1; }); if (!more.length) break; }
    const E = NS.MapEngine; const w = 1 / Math.max(3, f * 0.8); let out = null; let cuts = null; const cut = (x, y) => { if (!out) out = new Uint8Array(gw * gh); out[y * gw + x] = 1; };
    (map.real.bare || []).forEach(([bx, by, r]) => { const x = bx / CELL * f - X0; const y = by / CELL * f - Y0; const q = Math.max(0.71, r / CELL * f); for (let j = Math.max(0, Math.floor(y - q)); j <= Math.min(gh - 1, Math.floor(y + q)); j++) for (let i = Math.max(0, Math.floor(x - q)); i <= Math.min(gw - 1, Math.floor(x + q)); i++) if (Math.hypot(i + 0.5 - x, j + 0.5 - y) <= q) cut(i, j); });
    if (out) cuts = out.slice(); if (!any) return { bare: out, cut: cuts };
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const X = X0 + x; const Y = Y0 + y; const bx = Math.floor((X / f + (E.vnoise(X * w, Y * w) - 0.5) * 1.4) / 4); const by = Math.floor((Y / f + (E.vnoise(X * w + 40, Y * w + 90) - 0.5) * 1.4) / 4); if (bx >= 0 && by >= 0 && bx < now.w && by < now.h && no[by * now.w + bx]) cut(x, y); }
    return { bare: out, cut: cuts };
  }

  /** 国や都道府県の名前を、範囲の真ん中のあたりに置く */
  function nameRegions(sheet, v, t, lab, names, size, put, b, texts, label, mk, o) {
    const E = NS.MapEngine; const T = names.map((n) => texts(n)); const show = T.map((q, i) => (q ? q.text : names[i])); const n0 = size.map((n, i) => (T[i] && n >= (o.min || 40) ? n : 0));
    const { posOf } = E.placeRegionNames(sheet, t.H, lab, show, n0, put); const at = [];
    names.map((_, i) => i).filter((i) => posOf[i]).sort((p, q) => size[q] - size[p]).forEach((i) => {
      const q = posOf[i]; let lb = null; let opt = mk(i, q); let fs = opt.size;
      for (let n = 0; n < 4 && !lb; n++, fs = Math.max(11, Math.round(fs * 0.84))) { const c = Object.assign({ x: r1(q.x), y: r1(q.y), text: show[i] }, opt, { size: fs }); if (b.freeText(E.labelGlyphs(c), fs, 3)) lb = c; }
      if (!lb) lb = K.squeeze(v, lab, i, show[i], b, opt.group, { style: opt.style, gen: opt.gen, spacing: 0.12 });
      if (lb) { b.addText(E.labelGlyphs(lb), lb.size); label(lb, names[i]); at[i] = lb.id; }
    });
    return at;
  }

  /** 国の範囲・国境・国の名前 */
  function countries(sheet, map, v, M, rs, t, opts, who, own, q) {
    const { keep, gone } = who; let regs = K.regionsOf(v, rs, t, opts); const C = NS.MapEngine.COUNTRY_COLORS; if (who.redo) regs = ruled(regs, map, q.H0, q.base, v, rs, t, who, opts, q.z, q.see);
    const near = new Map(); regs.borders.forEach((l) => { const [a, c] = l._k.slice(1).split(','); [[a, c], [c, a]].forEach(([p, r]) => { if (!near.has(p)) near.set(p, new Set()); near.get(p).add(r); }); });
    const base = (code) => (keep.get('c' + code) || [])[0] || (regs.regs.find((g) => g.code === code) || {}).made; const color = new Map(); regs.regs.forEach((g) => { const a = base(g.code); if (a) color.set(g.code, a.color); });
    regs.regs.forEach((g) => { if (color.has(g.code)) return; let h = 7; for (const c of g.code) h = Math.imul(h, 31) + c.charCodeAt(0) >>> 0; const no = new Set(Array.from(near.get(g.code) || [], (c) => color.get(c))); let i = 0; while (i < C.length && no.has(C[(h + i) % C.length])) i++; color.set(g.code, C[(h + i) % C.length]); });
    const groups = new Map(regs.regs.map((g) => [g.group, g]));
    regs.regs.forEach((g) => { const a = base(g.code); g.gone = gone.has('c' + g.code); g.g2 = a ? keyOf(a) : idOf('c' + g.code); g.show = a && a.name && a.name !== g.name ? a.name : null; });
    regs.areas.forEach((a) => { const g = groups.get(a.group); if (g.gone) return; const a0 = base(g.code); q.sign(a, a._k, ['id', 'points', 'holes', 'group', 'nameLabel', 'gen']); a.color = color.get(g.code); if (a0) { if (g.made) for (const p in a0) if (!['id', 'points', 'holes', 'group', 'nameLabel'].includes(p)) a[p] = a0[p]; a.color = a0.color; } a.group = g.g2; sheet.areas.push(a); });
    // 国境。もとの地図で、本人がぜんぶ消していれば出さない。本人が作った国との境は、ほかの国境と同じ見た目に
    const noEdge = Object.keys(map.real.own || {}).some((id) => map.real.own[id][0][0] === 'b') && !map.lines.some(isEdge); const like = who.edges[0];
    const long = (p) => { let d = 0; for (let i = 1; i < p.length; i++) d += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return d; };
    regs.borders.forEach((l) => { const key = l._k; if (noEdge || gone.has(key) || long(l.points) < 24) return; const w = l.w; q.sign(l, key, ['id', 'points', 'tr', 'kind']); if (!keep.has(key)) { l.w = w; if (like && regs.regs.some((g) => g.made && key.slice(1).split(',').includes(g.code))) ['w', 'color', 'wobble', 'over'].forEach((p) => { if (like[p] !== undefined) l[p] = like[p]; }); } sheet.lines.push(l); });
    // 名前。本人が作った国は、本人の置いた名前が紙の中にあれば、それだけ
    const hasOwn = (g) => own.labels.some((l) => l.group === g.g2 && l.x > 0 && l.y > 0 && l.x < sheet.gw * CELL && l.y < sheet.gh * CELL);
    const names = regs.regs.map((g) => plain(g.name)); const size = regs.size.map((n, i) => { const g = regs.regs[i]; return g.gone || !names[i] || names[i] === q.title || (q.home && names[i] === '日本') || (g.made && (g.made.nameLabel === 'none' || hasOwn(g))) ? 0 : n; });
    let at = []; if (size.filter((n) => n >= 40).length > 1 || opts.prefs) at = nameRegions(sheet, v, t, regs.lab, names, size, q.put, q.b, (n) => { const T = q.texts(n); const g = regs.regs[names.indexOf(n)]; return T && g.show && T.text === n ? { key: T.key, text: g.show } : T; }, q.label, (i, p) => { const n = Array.from(names[i]).length; const fs = clamp(p.fs, 11, 24); return Object.assign({ style: 'region', size: fs, rotation: p.rot || 0, vertical: false, curve: fs >= 19 && n >= 4 ? 10 : 0, gen: 'country', group: regs.regs[i].g2 }, n >= 6 ? { spacing: 0.2 } : null); }, {});
    const lbl = new Map(regs.regs.map((g, i) => [g.g2, at[i] || 'none'])); sheet.areas.forEach((a) => { a.nameLabel = lbl.get(a.group) || 'none'; });
    return regs;
  }

  /** 都道府県の境と、名前を置くための表 */
  function prefectures(v, rs, t) {
    const D = R._t.data(); const { gw, gh } = v; const isJ = (i) => D.shapes[rs.R[i].s].t === 'jp'; const pairs = new Map();
    rs.uses.forEach((l, a) => { if (l.length < 2 || !isJ(l[0]) || !isJ(l[1])) return; const p = rs.R[l[0]].s; const q = rs.R[l[1]].s; if (p === q) return; const key = 'j' + [D.shapes[p].c, D.shapes[q].c].sort().join(); if (!pairs.has(key)) pairs.set(key, []); pairs.get(key).push(rs.arcCells(a)); });
    const lines = []; pairs.forEach((list, _k) => K.join(list).forEach((c) => K.clip(c, gw, gh).forEach((p) => { const pts = K.simplify(p, 0.16).map(([x, y]) => [r1(x * CELL), r1(y * CELL)]); if (pts.length > 1) lines.push({ id: '', kind: 'border', points: pts, name: '', w: 0.55, wobble: 0.05, gen: 'country', over: true, _k }); })));
    const no = new Map(); const names = []; const size = []; const lab = new Int16Array(gw * gh).fill(-1);
    for (let k = 0; k < lab.length; k++) { const r = rs.ring[k]; if (r < 0 || !t.land[k] || !isJ(r)) continue; const s = rs.R[r].s; if (!no.has(s)) { no.set(s, names.length); names.push(D.shapes[s].n); size.push(0); } lab[k] = no.get(s); size[lab[k]]++; }
    return { lines, names, size, lab };
  }

  // ───────────────── 紙の上で直したことを、もとの地図へ ─────────────────
  const SPOT = { stamps: ['x', 'y'], labels: ['x', 'y', 'size', 'rotation', 'vertical', 'curve', 'spacing'], lines: ['points'], areas: ['points', 'holes'] }; // 場所や形
  /** 紙の物の写し。直した後に、何が変わったかを調べるため */
  const photo = (sheet) => { const o = {}; KINDS.forEach((kind) => { o[kind] = new Map(sheet[kind].map((s) => [s.id, JSON.stringify(s)])); }); return o; };
  const natural = (id) => id.charCodeAt(0) === 122 && id.charCodeAt(1) === 110; // 'zn…'：場所から決めて植えた木や山
  /**
   * 紙で直したことを、もとの地図 root へ書き戻す。was … 直す前の写し（photo）。
   *  ・もとの地図にもある物 → その物の名前や色・場所を直す（文字の場所や大きさは、拡大したときだけのものとして、別に覚える）
   *  ・拡大したときだけ出る物 → root.real.deep へ（lv … この倍率から先で出す）。消したら、どの倍率でも出さない
   *  ・本人の物・新しく足した物 → そのまま、もとの地図の場所へ。ただし、名前のない木や山は、拡大したときだけの物に
   *    （もとの地図では、せまい所に重なってしまうので）。設定資料とつないだ物は、いつも出す（設定資料から、いつでも見つかるように）
   * was は、今の姿に直しておく（続けて直したとき、その分だけを写せるように）
   * maybe(id) … 変わったかもしれない物か（なければ、ぜんぶ調べる。木や山は多いので、選んでいる物だけを調べれば足りる）
   * 返り値：id が変わった物の Map（前の id → 新しい id）。何も変わっていなければ null
   */
  function back(root, sheet, was, maybe) {
    const { k, f, X0, Y0, src } = sheet.sheet; const E = NS.MapEngine; const real = root.real; const P = 10 ** Math.max(1, Math.ceil(Math.log10(f * 10)));
    const own = real.own || (real.own = {}); const edit = () => real.edit || (real.edit = {}); const ids = new Map(); let any = false; let sort = false;
    const bx = (x) => Math.round((x + X0 * CELL) / f * P) / P; const by = (y) => Math.round((y + Y0 * CELL) / f * P) / P; const line = (pts) => pts.map(([x, y]) => [bx(x), by(y)]);
    const conv = { x: bx, y: by, points: line, holes: (hs) => hs.map(line) }; const val = (s, p) => (conv[p] && s[p] != null ? conv[p](s[p]) : s[p]);
    const rootOf = (s) => { const q = {}; for (const p in s) q[p] = val(s, p); return q; };
    const deep = (kind) => { const d = real.deep || (real.deep = {}); return d[kind] || (d[kind] = []); };
    const every = (kind, fn) => root[kind].filter(fn).concat(((real.deep || {})[kind] || []).filter(fn));
    const drop = (kind, fn) => { root[kind] = root[kind].filter((s) => !fn(s)); if (real.deep && real.deep[kind]) real.deep[kind] = real.deep[kind].filter((s) => !fn(s)); };
    const clear = (o) => { const r = Math.max(5, 9 * (o.s || 1)) / f; (real.bare || (real.bare = [])).push([bx(o.x), by(o.y), Math.round(r * P) / P]); };
    /** 変わった所だけを写す。only … 写す名前（なければぜんぶ） */
    const copy = (to, s, o, only) => { for (const p of new Set(Object.keys(s).concat(Object.keys(o)))) { if (p === 'id' || p === 'key' || p === 'lv' || p === 'only' || (only && !only(p)) || JSON.stringify(s[p]) === JSON.stringify(o[p])) continue; if (s[p] === undefined) delete to[p]; else to[p] = val(s, p); } };
    const inDeep = (kind, s, key) => { const q = rootOf(s); q.lv = k; if (key) q.key = key; deep(kind).push(q); s.lv = k; if (key) s.key = key; delete src[s.id]; };
    for (const kind of KINDS) {
      const old = was[kind]; const seen = new Set(); const spot = SPOT[kind];
      const put = (s, o0) => {
        if (o0 === undefined) { if (kind === 'stamps' && K.LANDY.test(s.a) && !s.name && !s.entryId) inDeep(kind, s, null); else root[kind].push(rootOf(s)); return; }
        const o = JSON.parse(o0); const from = src[s.id];
        if (kind === 'stamps' && natural(s.id)) { clear(o); const id = E.sid(); ids.set(s.id, id); s.id = id; inDeep(kind, s, null); return; }
        if (!from) { const l = every(kind, (q) => q.id === s.id); if (l.length) l.forEach((q) => copy(q, s, o)); else root[kind].push(rootOf(s)); return; }
        const [key, no] = from; const real0 = no.length ? root[kind].filter((q) => no.includes(q.id)) : [];
        if (kind === 'stamps') {
          if (!real0.length) { inDeep(kind, s, key); return; }
          real0.forEach((q) => { copy(q, s, o, (p) => p !== 's'); if (s.s !== o.s) q.s = Math.round((q.s || 1) * s.s / (o.s || 1) * 100) / 100; }); return;
        }
        const plainOnly = (p) => !spot.includes(p) && !(kind === 'areas' && (p === 'group' || (p === 'nameLabel' && s[p] !== 'none' && s[p]))); const said = Object.keys(Object.assign({}, s, o)).some((p) => p !== 'id' && plainOnly(p) && JSON.stringify(s[p]) !== JSON.stringify(o[p])); const moved = spot.some((p) => JSON.stringify(s[p]) !== JSON.stringify(o[p]));
        if (said) { if (real0.length) real0.forEach((q) => copy(q, s, o, plainOnly)); else { const e = edit(); if (!e[key]) e[key] = {}; copy(e[key], s, o, plainOnly); } if (kind === 'labels') ((real.deep || {}).labels || []).forEach((q) => { if (q.key === key) copy(q, s, o, plainOnly); }); }
        if (moved && kind === 'labels') { real.deep = Object.assign({}, real.deep, { labels: deep('labels').filter((q) => q.key !== key || q.lv !== k || Math.hypot(q.x - bx(o.x), q.y - by(o.y)) > 1) }); const id = E.sid(); ids.set(s.id, id); delete src[s.id]; s.id = id; inDeep(kind, s, key); }
      };
      sheet[kind].forEach((s) => {
        const id0 = s.id; seen.add(id0); const o0 = old.get(id0); if (o0 !== undefined && ((maybe && !maybe(id0)) || o0 === JSON.stringify(s))) return; any = true; if (kind === 'stamps') sort = true;
        put(s, o0); if (kind === 'stamps' && s.entryId) depth(root, sheet, s, 0);
        if (s.id !== id0) { old.delete(id0); seen.add(s.id); } old.set(s.id, JSON.stringify(s));
      });
      const lost = []; old.forEach((o0, id) => { if (!seen.has(id)) lost.push(JSON.parse(o0)); }); if (!lost.length) continue; any = true;
      lost.forEach((o) => {
        old.delete(o.id); if (kind === 'stamps' && natural(o.id)) { clear(o); return; }
        const from = src[o.id]; const key = from ? from[0] : o.key;
        if (!key) { drop(kind, (q) => q.id === o.id); return; }
        const l = root[kind].filter((q) => own[q.id] && own[q.id][0] === key); if (!l.length) edit()[key] = 0;
        drop(kind, (q) => l.includes(q) || q.key === key || q.id === o.id); delete src[o.id];
      });
    }
    if (!any) return null;
    if (real.bare && real.bare.length > 6000) real.bare.splice(0, real.bare.length - 6000);
    if (sort) root.stamps.sort((p, q) => ((p.z || 0) - (q.z || 0)) || (p.y - q.y));
    return ids;
  }
  /** 紙の上の物 s は、拡大したときだけ出る物か（本人がそう決めた物・拡大すると出てくる町など） */
  const isDeep = (sheet, s) => { const from = sheet.sheet.src[s.id]; return !!s.lv || !!(from && !from[1].length); };
  /** 紙の上の素材 s を、いつも出すか（lv = 0）、その倍率まで拡大したときだけ出すか（lv ≧ 1）を変える。もとの地図 root も直す。変えたら true */
  function depth(root, sheet, s, lv) {
    const real = root.real; const own = real.own || (real.own = {}); const { f, X0, Y0, src } = sheet.sheet; const P = 10 ** Math.max(1, Math.ceil(Math.log10(f * 10)));
    const d = (real.deep || {}).stamps || []; const from = src[s.id]; const at = d.find((q) => q.id === s.id);
    const order = () => root.stamps.sort((p, q) => ((p.z || 0) - (q.z || 0)) || (p.y - q.y));
    if (!lv) {
      if (at) { real.deep.stamps = d.filter((q) => q !== at); if (at.key) { own[at.id] = [at.key, '']; src[s.id] = [at.key, [s.id]]; } [at, s].forEach((q) => { delete q.lv; delete q.key; delete q.only; }); root.stamps.push(at); order(); return true; }
      if (!from || from[1].length) return false;
      // データの町など：もとの地図での、ふつうの大きさで置く
      const q = JSON.parse(JSON.stringify(s)); q.x = Math.round((s.x + X0 * CELL) / f * P) / P; q.y = Math.round((s.y + Y0 * CELL) / f * P) / P; q.s = from[0][0] === 'p' ? 0.8 : real.world ? 0.6 : 0.85;
      own[q.id] = [from[0], '']; src[s.id] = [from[0], [s.id]]; root.stamps.push(q); order(); return true;
    }
    if (at) { at.lv = lv; s.lv = lv; if (at.key) at.only = 1; return true; }
    const ids = from ? from[1] : [s.id]; const l = root.stamps.filter((q) => ids.includes(q.id)); if (!l.length) return false;
    root.stamps = root.stamps.filter((q) => !l.includes(q)); if (!real.deep) real.deep = {}; if (!real.deep.stamps) real.deep.stamps = [];
    const q = l[0]; q.id = s.id; q.lv = lv; s.lv = lv; if (from) { q.key = from[0]; q.only = 1; s.key = from[0]; delete src[s.id]; ids.forEach((id) => { delete own[id]; }); } real.deep.stamps.push(q); return true;
  }
  /** 地形を変えたマスを、控えに足す（was … 変える前の高さと地面、now … 今。小さなちがいは、保存のときに丸められるので、見ない） */
  function touched(map, was, H, B) {
    const n = map.gw * map.gh; const bits = K.unpack(map.real.mod, n); let any = false; const q = (v) => Math.round(clamp(v, -1, 1) * 127);
    for (let k = 0; k < n; k++) if (!bits[k] && (was.B[k] !== B[k] || q(was.H[k]) !== q(H[k]))) { bits[k] = 1; any = true; }
    if (any) map.real.mod = K.pack(bits); return any;
  }

  /**
   * 「山・森を置き直す」のあと：新しく植えた物 fresh（もう map.stamps に入っている）に、データから植えた物の印を付け、木や山のあった所の控えも新しくする。
   * was … 置き直す前に、木や山のあった所（K.wildBlocks の bits）　all … 山も森も、ぜんぶ置き直した
   */
  function replanted(map, fresh, was, all) {
    fresh.forEach((s) => { s.id = K.wildId(s); }); const now = K.wildBlocks(map).bits; const old = K.unpack(map.real.wild, now.length);
    if (all) delete map.real.bare; else for (let i = 0; i < now.length; i++) if (old[i] && !was[i]) now[i] = 1; // 前に、本人が消した所は、消したまま
    map.real.wild = K.pack(now);
  }

  // ───────────────── この仕組みより前に作った地図 ─────────────────
  /**
   * 前の版（作り方1）で作った地図の、自動で作った国の色だけを、新しい形に取りかえる。
   * 国境の点線はそのまま（作り方は変わっていない）。取りかえるのは、国の帯の形だけ。
   * 本人が足した物・動かした物・消した物・名前や色を変えた所には、いっさいさわらない
   * （国の持ち主を変えた所は、拡大したときと同じやり方で、ちゃんと反映する）。
   * 返り値：{ areas（新しい areas の全部）, own（新しい控え）, ver }。何もしなくてよければ null
   */
  function recolor(map, H0, B0) {
    const real = map.real; if (!real || !real.own) return null;
    if ((real.ver || 0) >= K.SHAPE_VER) return null;
    const own0 = real.own; const mine = (a) => !(own0[a.id] && own0[a.id][0][0] === 'c');
    if (!map.areas.some((a) => !mine(a))) return { areas: map.areas, own: own0, ver: K.SHAPE_VER }; // 国の色が無い地図
    // 国の範囲や陸の形を、本人が変えている地図（国の帯を動かした・消した・自分で国を描いた・筆で陸を変えた）は、
    // 引いて見たときの形を、そのままにする（取りかえると、さわっていない国の形まで、本人の直しに合わせて変わるため。
    // 拡大したときは、いままでどおり、本人の直しを入れた新しい形で見える）
    if (sortOut(map, { k: 0, f: 1, X0: 0, Y0: 0, gw: map.gw, gh: map.gh }).redo) return { areas: map.areas, own: own0, ver: K.SHAPE_VER };
    const sheet = make(map, H0, B0, { k: 0, X0: 0, Y0: 0, gw: map.gw, gh: map.gh }); // 倍率1：もとの地図と同じ広さ・同じ座標
    const src = sheet.sheet.src || {}; const keyOf = (o) => (src[o.id] && src[o.id][0]) || '';
    const fresh = sheet.areas.filter((a) => keyOf(a)[0] === 'c');
    if (!fresh.length) return null; // 作れなかった（データが読めないなど）：次に開いたときに、もう一度
    const own = {}; for (const id in own0) if (own0[id][0][0] !== 'c') own[id] = own0[id];
    const areas = []; const gone = new Set(map.areas.filter((a) => !mine(a)).map((a) => a.id));
    fresh.forEach((a) => {
      const q = {}; for (const p in a) if (p !== 'key' && p !== 'lv' && p !== 'only') q[p] = a[p];
      own[q.id] = [keyOf(a), sigOf.areas(q)]; areas.push(q); gone.delete(q.id);
    });
    map.areas.forEach((a) => { if (mine(a)) areas.push(a); }); // 本人の物は、そのまま後ろへ（国の色は下に敷く）
    return { areas, own, ver: K.SHAPE_VER, gone: [...gone] };
  }

  /**
   * 控えのない地図に、控えを付ける。同じ作り方でもう一度作って、同じ場所の同じ物を見つける。
   * 返り値：{ real（足す控え）, ids: [[木や山の、前の id, 新しい id] …] }。作り方が分からなければ null
   */
  function adopt(map, H, B) {
    const q = map.real; const it = q && R.item(q.id); if (!it || q.own) return null; const base = baseOf(map); const n = map.gw * map.gh; const gen = (kind, g) => map[kind].some((s) => s.gen === g);
    const opts = { seed: map.seed, borders: gen('lines', 'country') || gen('areas', 'country'), towns: gen('stamps', 'town'), rivers: gen('lines', 'river'), names: gen('labels', 'feature') };
    opts.prefs = base.home && opts.borders && map.areas.filter((a) => a.gen === 'country' && /[都道府県]$/.test(a.name || '')).length > 1;
    if (!base.world) { const rs = K.raster(base, base.M, base.target, true, map.seed); let sea = 0; let all = 0; for (let k = 0; k < n; k++) { const r = rs.ring[k]; if (r >= 0 && !rs.R[r].t) { all++; if (H[k] <= 0) sea++; } } opts.around = all < 4 || sea < all * 0.5; }
    let m; try { m = R.make(q.id, opts); } catch (_e) { return null; } if (m.gw !== map.gw || m.gh !== map.gh) return null;
    const E = NS.MapEngine; const own = {}; const left = {}; const at = { stamps: (s) => s.gen + '|' + s.x + ',' + s.y, lines: (l) => K.sig(l.points), areas: (a) => K.sig(a.points), labels: K.labelSig };
    KINDS.forEach((kind) => { const by = new Map(); map[kind].forEach((s) => { if (kind === 'stamps' && s.gen !== 'town' && s.gen !== 'peak') return; const p = at[kind](s); if (!by.has(p)) by.set(p, []); by.get(p).push(s); }); m[kind].forEach((s) => { const e = m.real.own[s.id]; if (!e) return; const l = by.get(at[kind](s)); const hit = l && l.shift(); own[hit ? hit.id : s.id] = e; left[kind] = (left[kind] || 0) + (hit ? 0 : 1); }); });
    const total = Object.keys(own).length; const miss = Object.values(left).reduce((a, c) => a + c, 0); if (total > 6 && miss > total * 0.6) return null;
    const wild = new Set(m.stamps.filter((s) => K.isWild(s)).map((s) => s.id)); const ids = []; map.stamps.forEach((s) => { if (s.gen || K.isWild(s)) return; const id = K.wildId(s); if (wild.delete(id)) ids.push([s.id, id]); });
    // 地形。もとのデータが新しくなっていて、どこも少しずつ違うときは、大きく違う所だけを、本人が変えた所とみる
    const H1 = E.decodeHeights(m.height, n); const B1 = E.decodeBiomes(m.biome, n); const bits = new Uint8Array(n); let c = 0; let land = 0; for (let k = 0; k < n; k++) { if (H1[k] > 0 || H[k] > 0) land++; if (Math.abs(H[k] - H1[k]) > 0.006 || B[k] !== B1[k]) { bits[k] = 1; c++; } }
    if (c > land * 0.25) for (let k = 0; k < n; k++) bits[k] = Math.abs(H[k] - H1[k]) > 0.22 ? 1 : 0;
    const real = { opts: m.real.opts, own, wild: ids.length > m.stamps.length * 0.2 ? m.real.wild : '' }; if (bits.some(Boolean)) real.mod = K.pack(bits);
    return { real, ids };
  }

  const make = (map, H0, B0, plan, o) => { const g = derive(map, H0, B0, plan, o); for (;;) { const r = g.next(); if (r.done) return r.value; } };

  NS.RealZoom = { SHAPE_VER: K.SHAPE_VER, recolor, baseOf, ground, deepest, windowAt, inJapan, sortOut, plant, derive, make, photo, back, isDeep, depth, touched, replanted, adopt, keyOf, sigOf, idOf, isLand, TEXT, GEN };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
