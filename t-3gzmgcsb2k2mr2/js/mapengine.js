if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 空想地図エンジン（地形の生成・描画・保存形式）
 * 高さマップ（-1〜1、0 が海面）と地面マップを格子で持ち、描画時に双線形補間＋細かなノイズで
 * 自然な海岸線、浅瀬の光、波紋、起伏の陰影、地面の質感（森・砂漠・岩場・農地など）を描く。
 */
(function (NS) {
  'use strict';

  const BIOMES = [
    { id: 0, key: 'grass', label: '草原' },
    { id: 1, key: 'forest', label: '森の地面' },
    { id: 2, key: 'desert', label: '砂漠' },
    { id: 3, key: 'swamp', label: '湿地' },
    { id: 4, key: 'snow', label: '雪原' },
    { id: 5, key: 'jungle', label: '密林' },
    { id: 6, key: 'steppe', label: '荒れ地' },
    { id: 7, key: 'rock', label: '岩場' },
    { id: 8, key: 'farm', label: '農地' },
    { id: 9, key: 'ash', label: '焦土' },
  ];

  const PALETTES = {
    parchment: {
      label: '羊皮紙',
      deep: [143, 172, 190], shallow: [196, 216, 220], glow: [226, 236, 230], ripple: [118, 150, 172], coast: [70, 56, 44],
      beach: [240, 228, 190],
      ramp: [[0, [236, 226, 192]], [0.22, [226, 216, 172]], [0.45, [205, 188, 142]], [0.68, [180, 157, 120]], [0.86, [156, 134, 104]], [1, [206, 196, 176]]],
      biome: { 1: [166, 184, 126], 2: [238, 219, 168], 3: [168, 176, 138], 4: [242, 244, 246], 5: [128, 160, 104], 6: [218, 204, 156], 7: [196, 190, 176], 8: [214, 204, 140], 9: [120, 108, 98] },
      paper: 5, ink: '#3a2e24', water: '#4c7aa3', road: '#7e5236', border: '#8c3b5e', halo: 'rgba(247,240,222,0.9)', glyph: '#6b5843', assets: 'parchment',
    },
    atlas: {
      label: '地図帳',
      deep: [44, 98, 150], shallow: [126, 182, 220], glow: [196, 230, 246], ripple: [86, 142, 190], coast: [34, 62, 92],
      beach: [246, 232, 182],
      ramp: [[0, [164, 204, 136]], [0.2, [192, 216, 146]], [0.42, [220, 204, 144]], [0.62, [194, 158, 110]], [0.82, [158, 122, 94]], [1, [214, 206, 194]]],
      biome: { 1: [96, 156, 90], 2: [238, 212, 150], 3: [118, 156, 118], 4: [252, 252, 252], 5: [56, 132, 76], 6: [204, 208, 136], 7: [176, 172, 162], 8: [222, 210, 124], 9: [96, 86, 80] },
      paper: 0, ink: '#1f2a30', water: '#2f6fa8', road: '#a8432c', border: '#7a2f6b', halo: 'rgba(255,255,255,0.88)', glyph: '#6a4f37', assets: 'atlas',
    },
    mono: {
      label: '墨絵',
      deep: [232, 228, 218], shallow: [242, 238, 229], glow: [250, 247, 240], ripple: [160, 150, 132], coast: [38, 33, 28],
      beach: [250, 247, 240],
      ramp: [[0, [252, 249, 242]], [0.5, [240, 236, 226]], [0.8, [222, 216, 204]], [0.95, [252, 250, 246]]],
      biome: { 1: [232, 232, 222], 2: [250, 245, 232], 3: [232, 232, 224], 4: [255, 255, 255], 5: [220, 224, 212], 6: [244, 240, 228], 7: [228, 226, 220], 8: [240, 236, 222], 9: [210, 206, 200] },
      paper: 3, ink: '#2b2520', water: '#3c3a38', road: '#3b3330', border: '#5a4a46', halo: 'rgba(252,249,242,0.92)', glyph: '#3b342e', assets: 'mono',
    },
    // 深い青緑の海に、何本もの海岸の波線。陸はオリーブと土の色、道は白い点線（冒険ものの地図）
    teal: {
      label: '冒険の地図（深緑の海）',
      deep: [40, 84, 88], shallow: [76, 128, 124], glow: [118, 166, 158], ripple: [168, 210, 200], coast: [40, 31, 23],
      beach: [190, 170, 118],
      ramp: [[0, [168, 154, 100]], [0.2, [154, 143, 90]], [0.42, [140, 121, 84]], [0.65, [124, 104, 76]], [0.86, [112, 94, 72]], [1, [120, 104, 84]]],
      biome: { 1: [94, 106, 58], 2: [208, 180, 120], 3: [100, 110, 74], 4: [232, 234, 236], 5: [76, 100, 52], 6: [160, 150, 100], 7: [128, 110, 82], 8: [182, 164, 98], 9: [86, 76, 70] },
      paint: { lush: [124, 134, 72], dry: [188, 168, 106], amount: 0.5, stroke: 0.09, grain: 0.07 }, peakSnow: false,
      paper: 4, ink: '#241b12', water: '#2c5c60', road: '#f4eedc', roadStyle: 'light', border: '#6b2a2a', halo: 'rgba(238,230,208,0.82)', glyph: '#3a2e22', assets: 'earth',
      rippleCount: 5, rippleGap: 5.6, rippleStrength: 0.62, rippleWidth: 1, rim: 0.2, seaMottle: 7, seaWaves: false, stain: 0.35,
      seaLabel: 'rgba(214,234,226,0.9)', seaHalo: 'rgba(20,46,50,0.35)', shadeMax: 1.12, areaStyle: 'edge',
    },
    // 青緑の水彩の海と、黄みのある陸。灰色の山並みと赤茶の破線の道（古い手描き地図）
    watercolor: {
      label: '水彩の古地図',
      deep: [66, 112, 110], shallow: [116, 158, 150], glow: [166, 198, 186], ripple: [92, 136, 132], coast: [52, 44, 34],
      beach: [226, 212, 158],
      ramp: [[0, [216, 204, 146]], [0.22, [204, 192, 128]], [0.45, [188, 170, 112]], [0.68, [168, 150, 104]], [0.86, [150, 136, 104]], [1, [212, 208, 198]]],
      biome: { 1: [146, 158, 90], 2: [228, 200, 150], 3: [140, 146, 100], 4: [240, 242, 244], 5: [114, 138, 76], 6: [198, 184, 128], 7: [184, 178, 166], 8: [208, 192, 116], 9: [110, 98, 90] },
      paint: { lush: [176, 178, 112], dry: [226, 208, 144], amount: 0.38, stroke: 0.05, grain: 0.04 }, peakSnow: false,
      paper: 6, ink: '#2e2a22', water: '#2d5c62', road: '#7a2a22', border: '#7a2f2f', halo: 'rgba(244,238,220,0.85)', glyph: '#4a3b2c', assets: 'slate',
      rippleCount: 2, rippleGap: 6, rippleStrength: 0.45, rim: 0.14, seaMottle: 16, stain: 0.45, coastFx: 'shadow',
      seaLabel: '#264f63', seaHalo: 'rgba(200,222,214,0.55)', shadeMax: 1.16, areaStyle: 'edge',
    },
    night: {
      label: '夜（暗い海）',
      deep: [22, 34, 52], shallow: [44, 70, 96], glow: [86, 120, 150], ripple: [70, 100, 130], coast: [12, 14, 18],
      beach: [168, 160, 136],
      ramp: [[0, [126, 140, 112]], [0.25, [140, 146, 112]], [0.5, [150, 136, 108]], [0.75, [128, 112, 94]], [1, [176, 176, 178]]],
      biome: { 1: [84, 112, 80], 2: [176, 160, 120], 3: [86, 104, 90], 4: [220, 226, 234], 5: [60, 96, 66], 6: [146, 140, 104], 7: [134, 132, 126], 8: [156, 150, 100], 9: [70, 64, 60] },
      paper: 3, ink: '#f2ead8', water: '#9cc4e8', road: '#d8b080', border: '#e08ab0', halo: 'rgba(20,24,30,0.78)', glyph: '#e8dcc8', assets: 'atlas',
    },
  };

  // ───── 乱数・ノイズ ─────
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(x, y, seed) {
    let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  // 描画用の高速な値ノイズ（0〜1）
  const PERM = new Uint8Array(512);
  (function () {
    const r = mulberry32(20240611);
    const p = [];
    for (let i = 0; i < 256; i++) p.push(i);
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
    for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  })();
  function vnoise(x, y) {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const X = xi & 255;
    const Y = yi & 255;
    const a = PERM[PERM[X] + Y];
    const b = PERM[PERM[X + 1] + Y];
    const c = PERM[PERM[X] + Y + 1];
    const d = PERM[PERM[X + 1] + Y + 1];
    const ab = a + (b - a) * u;
    const cd = c + (d - c) * u;
    return (ab + (cd - ab) * v) / 255;
  }

  function makeNoise(seed) {
    const smooth = (t) => t * t * (3 - 2 * t);
    function value(x, y) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const fx = smooth(x - xi);
      const fy = smooth(y - yi);
      const a = hash2(xi, yi, seed);
      const b = hash2(xi + 1, yi, seed);
      const c = hash2(xi, yi + 1, seed);
      const d = hash2(xi + 1, yi + 1, seed);
      return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
    }
    return function fbm(x, y, oct) {
      let sum = 0;
      let amp = 0.5;
      let f = 1;
      let norm = 0;
      for (let o = 0; o < (oct || 5); o++) {
        sum += value(x * f, y * f) * amp;
        norm += amp;
        amp *= 0.5;
        f *= 2.03;
      }
      return sum / norm;
    };
  }

  const PRESETS = {
    world: { label: '世界地図（いくつもの大陸）', world: true, freq: 3.4, land: 0.3, size: 'w' },
    continent: { label: '大陸', freq: 3.2, falloff: 1.25, land: 0.42 },
    islands: { label: '群島', freq: 6, falloff: 0.55, land: 0.3 },
    island: { label: 'ひとつの島', freq: 3.8, falloff: 2.2, land: 0.3 },
    archipelago: { label: '多島海', freq: 9, falloff: 0.4, land: 0.24, isletAmount: 1.4 },
    coast: { label: '海岸線', freq: 3.5, falloff: 0, land: 0.55, gradient: true },
    lake: { label: '内海のある大地', freq: 3.6, falloff: -1.1, land: 0.68, isletAmount: 0.4 },
    sea: { label: '白紙（海）', blank: -0.4 },
    land: { label: '白紙（陸）', blank: 0.15 },
  };

  /**
   * 世界地図：大陸の「核」をいくつか置き、ゆがめたノイズで海岸線を作る。
   * 左右の端は海にして（地図の端で大陸が切れないように）、極地は海にする（氷は描画で）。
   */
  function generateWorld(gw, gh, opts, preset) {
    const seed = (opts.seed >>> 0) || 1;
    const rnd = mulberry32(seed + 4049);
    const fbm = makeNoise(seed);
    const warp = makeNoise(seed + 7919);
    const H = new Float32Array(gw * gh);
    const aspect = gw / gh;
    const n = 4 + Math.floor(rnd() * 4);
    const centers = [];
    const rad = (q) => Math.max(q.rx * aspect, q.ry);
    for (let i = 0; i < n * 120 && centers.length < n; i++) {
      const c = { x: 0.11 + rnd() * 0.78, y: 0.2 + rnd() * 0.6, rx: 0.05 + rnd() * 0.07, ry: 0.08 + rnd() * 0.1 };
      // 大陸どうしが重ならないよう、大きさに合わせて離す（別々の大陸になるように）
      if (centers.some((q) => Math.hypot((q.x - c.x) * aspect, q.y - c.y) < (rad(q) + rad(c)) * 1.3 + 0.05)) continue;
      centers.push(c);
    }
    const cores = [];
    // 1つの大陸を2〜4個のふくらみで作り、腕や半島のある形にする
    centers.forEach((c) => {
      const lobes = 2 + Math.floor(rnd() * 3);
      for (let k = 0; k < lobes; k++) {
        const a = rnd() * Math.PI * 2;
        const off = k ? 0.45 + rnd() * 0.45 : 0;
        cores.push({
          x: c.x + Math.cos(a) * c.rx * off, y: c.y + Math.sin(a) * c.ry * off,
          rx: c.rx * (k ? 0.45 + rnd() * 0.35 : 0.85), ry: c.ry * (k ? 0.45 + rnd() * 0.35 : 0.85), a: rnd() * Math.PI, k: k ? 0.75 + rnd() * 0.25 : 0.95,
        });
      }
    });
    // 小さな島々の核
    const isles = 5 + Math.floor(rnd() * 6);
    for (let i = 0; i < isles; i++) cores.push({ x: 0.08 + rnd() * 0.84, y: 0.15 + rnd() * 0.7, rx: 0.015 + rnd() * 0.03, ry: 0.015 + rnd() * 0.035, a: rnd() * Math.PI, k: 0.6 + rnd() * 0.3 });
    const freq = preset.freq * (opts.roughness || 1);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const nx = x / gw;
        const ny = y / gh;
        const wx = (warp(nx * 3, ny * 3, 3) - 0.5) * 0.26 + (warp(nx * 11 + 2, ny * 11, 2) - 0.5) * 0.04;
        const wy = (warp(nx * 3 + 5.2, ny * 3 + 1.3, 3) - 0.5) * 0.26 + (warp(nx * 11, ny * 11 + 4, 2) - 0.5) * 0.04;
        let core = 0;
        for (const c of cores) {
          const dx = (nx + wx - c.x) * aspect;
          const dy = ny + wy - c.y;
          const ca = Math.cos(c.a);
          const sa = Math.sin(c.a);
          const u = (dx * ca + dy * sa) / (c.rx * aspect);
          const v = (-dx * sa + dy * ca) / c.ry;
          const d = u * u + v * v;
          if (d < 4) core = Math.max(core, c.k * (1 - d / 4));
        }
        // 大陸の核の近くは海岸線を複雑に、離れた所はノイズを弱めて、大陸どうしが陸続きになりにくくする
        let v = core * 0.85 + (fbm((nx + wx) * freq * aspect, (ny + wy) * freq, 6) - 0.5) * (0.66 + core * 0.95);
        // 左右の端と極地は海に寄せる
        const ex = Math.min(nx, 1 - nx);
        if (ex < 0.05) v -= (0.05 - ex) * 6;
        const lat = Math.abs(ny - 0.5) * 2;
        if (lat > 0.84) v -= (lat - 0.84) * 3;
        H[y * gw + x] = v;
      }
    }
    return H;
  }

  /** 地形を生成する（Float32Array、-1〜1） */
  function generate(gw, gh, opts) {
    opts = opts || {};
    const preset = PRESETS[opts.preset || 'continent'] || PRESETS.continent;
    let H = new Float32Array(gw * gh);
    if (preset.blank != null) { H.fill(preset.blank); return H; }
    if (preset.world) {
      H = generateWorld(gw, gh, opts, preset);
      H = normalizeHeights(H, gw, gh, opts.land != null ? opts.land : preset.land, true);
      if (opts.islets !== false) addIslets(H, gw, gh, (opts.seed >>> 0) || 1, 1.2);
      return opts.ranges === false ? H : addRanges(H, gw, gh, (opts.seed >>> 0) || 1, 4.2);
    }
    const seed = (opts.seed >>> 0) || 1;
    const fbm = makeNoise(seed);
    const warp = makeNoise(seed + 7919);
    const aspect = gw / gh;
    const freq = preset.freq * (opts.roughness || 1);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const nx = x / gw;
        const ny = y / gh;
        const wx = (warp(nx * 2, ny * 2, 3) - 0.5) * 0.35;
        const wy = (warp(nx * 2 + 5.2, ny * 2 + 1.3, 3) - 0.5) * 0.35;
        let v = fbm((nx + wx) * freq * aspect, (ny + wy) * freq, 6);
        const dx = (nx - 0.5) * 2;
        const dy = (ny - 0.5) * 2;
        const d = Math.sqrt(dx * dx * 0.85 + dy * dy);
        if (preset.gradient) v += (0.5 - nx) * 0.9;
        else v -= Math.pow(d, 2) * preset.falloff * 0.5;
        if (!preset.gradient) {
          const e = Math.min(nx, ny, 1 - nx, 1 - ny);
          if (e < 0.06) v -= (0.06 - e) * 4;
        }
        H[y * gw + x] = v;
      }
    }
    H = normalizeHeights(H, gw, gh, opts.land != null ? opts.land : preset.land, !preset.gradient);
    if (opts.islets !== false && preset.islets !== false) addIslets(H, gw, gh, seed, preset.isletAmount || 0.8);
    return opts.ranges === false ? H : addRanges(H, gw, gh, seed, 2.3);
  }

  /**
   * 海岸の沖に散らばる小島（岩礁・小さな群島）。海岸から少し離れた浅い海に、ところどころ群れになって置く。
   * 本土とのあいだには必ず水路を残す（くっついて半島にならない）。参考：手描きの世界地図では、
   * 大陸の縁に小島が点々と散り、海岸線が細かく砕けて見える
   */
  function addIslets(H, gw, gh, seed, amount) {
    const rnd = mulberry32(seed + 90001);
    const mask = makeNoise(seed + 90013);
    // 陸からの距離（マス）。10マスまで
    const D = new Float32Array(gw * gh).fill(99);
    const q = [];
    for (let i = 0; i < H.length; i++) if (H[i] > 0) { D[i] = 0; q.push(i); }
    for (let k = 0; k < q.length; k++) {
      const i = q[k];
      if (D[i] >= 10) continue;
      const x = i % gw; const y = (i / gw) | 0;
      const nd = D[i] + 1;
      if (x > 0 && D[i - 1] > nd) { D[i - 1] = nd; q.push(i - 1); }
      if (x < gw - 1 && D[i + 1] > nd) { D[i + 1] = nd; q.push(i + 1); }
      if (y > 0 && D[i - gw] > nd) { D[i - gw] = nd; q.push(i - gw); }
      if (y < gh - 1 && D[i + gw] > nd) { D[i + gw] = nd; q.push(i + gw); }
    }
    const want = Math.round(gw * gh / 1100 * amount);
    let placed = 0;
    // 小島：なめらかな山形（岸の外側まで続くゆるい斜面）にして、拡大しても四角や「L」の形にならず、丸い島になるように
    const islet = (cx, cy, r, peak) => {
      const a = rnd() * Math.PI; const ex = 1 + rnd() * 0.7;
      const ca = Math.cos(a); const sa = Math.sin(a);
      const R = Math.ceil(r * ex * 1.6 + 1);
      const fx = cx - Math.round(cx); const fy = cy - Math.round(cy);
      for (let dy = -R; dy <= R; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          const x = Math.round(cx) + dx; const y = Math.round(cy) + dy;
          if (x < 3 || y < 3 || x >= gw - 3 || y >= gh - 3) continue;
          const ox = dx - fx; const oy = dy - fy;
          const u = (ox * ca + oy * sa) / (r * ex); const v = (-ox * sa + oy * ca) / r;
          const e = Math.sqrt(u * u + v * v);
          if (e >= 1.6) continue;
          const i = y * gw + x;
          H[i] = Math.max(H[i], peak * (1 - e * e));
        }
      }
    };
    for (let k = 0; k < want * 12 && placed < want; k++) {
      const x = 4 + Math.floor(rnd() * (gw - 8));
      const y = 4 + Math.floor(rnd() * (gh - 8));
      const d = D[y * gw + x];
      if (d < 3 || d > 9) continue;
      // 群れになる所だけ（ゆるやかなノイズで決める）
      const m = mask(x / gw * 5, y / gh * 5, 2);
      if (rnd() > Math.pow(Math.max(0, m - 0.3) / 0.7, 1.6) * 2.4) continue;
      const r = 1.1 + rnd() * (d > 5 ? 1.4 : 0.8);
      if (d - r * 1.9 < 1.4) continue; // 本土とのあいだに水路を残す
      islet(x + rnd() - 0.5, y + rnd() - 0.5, r, 0.05 + rnd() * 0.08);
      placed++;
      // まわりに小さな岩礁をいくつか
      const sat = Math.floor(rnd() * 3);
      for (let j = 0; j < sat; j++) {
        const ang = rnd() * Math.PI * 2; const dist = r + 1.2 + rnd() * 1.8;
        const sx = x + Math.cos(ang) * dist; const sy = y + Math.sin(ang) * dist;
        const sd = D[Math.round(sy) * gw + Math.round(sx)];
        if (sd >= 3) islet(sx, sy, 0.95 + rnd() * 0.35, 0.04 + rnd() * 0.03);
      }
    }
    return H;
  }

  /**
   * 山脈：陸の高さを「海岸からのなだらかな盛り上がり」と「細長い尾根の筋」に分け、
   * 高い山は尾根の筋にだけできるようにする。陸の真ん中がひとかたまりの山にならず、
   * 何本かの山脈が走り、その間に平野や高原が広がる地形になる。海岸線（陸と海の境）は変えない。
   */
  const RW = 0.075; // 山脈の太さ（ノイズの座標での、尾根の筋から裾までの距離）
  /** ノイズが 0.5 になる線（尾根の筋）までの、おおよその距離（ノイズの座標で） */
  function ridgeDist(noise, u, v) {
    const e = 0.012;
    const n = noise(u, v, 3);
    const gx = (noise(u + e, v, 3) - n) / e;
    const gy = (noise(u, v + e, 3) - n) / e;
    return Math.abs(n - 0.5) / Math.max(0.35, Math.hypot(gx, gy));
  }
  /**
   * 貼った地図の画像から読み取った「陸と海の形」（1＝陸・0＝海）を、夢筆の地形の高さに直す。
   * 読み取りは js/mapshape.js。海岸からの距離でゆるやかに高くし、そのうえで addRanges が山脈を通す。
   * 海岸のすぐそばは低いまま（addRanges の inland が効くように）、島が小さいときは山ができず平らな島になる。
   */
  function heightsFromMask(mask, gw, gh, seed, opts) {
    const o = opts || {};
    const n = gw * gh;
    const H = new Float32Array(n);
    const far = gw + gh + 4;
    // 岸までの距離（マス）。斜めを 1.34 と数える、2回通しの計算
    const step = (A, keep) => {
      const get = (x, y, dx, dy, w) => {
        const ax = x + dx; const ay = y + dy;
        // 地図の外：陸の高さを決めるときは海が続くとみなし、海の深さを決めるときは陸が無いとみなす
        if (ax < 0 || ay < 0 || ax >= gw || ay >= gh) return keep === 0 ? w : far;
        return A[ay * gw + ax] + w;
      };
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        if (A[i] === 0) continue;
        A[i] = Math.min(A[i], get(x, y, -1, 0, 1), get(x, y, 0, -1, 1), get(x, y, -1, -1, 1.34), get(x, y, 1, -1, 1.34));
      }
      for (let y = gh - 1; y >= 0; y--) for (let x = gw - 1; x >= 0; x--) {
        const i = y * gw + x;
        if (A[i] === 0) continue;
        A[i] = Math.min(A[i], get(x, y, 1, 0, 1), get(x, y, 0, 1, 1), get(x, y, 1, 1, 1.34), get(x, y, -1, 1, 1.34));
      }
      return A;
    };
    // 陸のマス：海岸までの距離（地図の外へ出た先は海とみなす）
    const D = new Float32Array(n);
    for (let i = 0; i < n; i++) D[i] = mask[i] ? far : 0;
    step(D, 0);
    // 海のマス：陸までの距離（地図の外はまだ海が続くとみなす）
    const S = new Float32Array(n);
    for (let i = 0; i < n; i++) S[i] = mask[i] ? 0 : far;
    step(S, 1);
    const seed0 = (seed >>> 0) || 1;
    const fbm = makeNoise(seed0 + 22801763);
    const aspect = gw / gh;
    // 長い辺 300 マスを基準にして、小さい地図でも海岸からの上がり方が同じに見えるようにする
    const k = Math.max(1, Math.max(gw, gh) / 300);
    let deep = 0; // 陸のいちばん奥が、海岸から何マス離れているか
    for (let i = 0; i < n; i++) if (mask[i] && D[i] > deep) deep = D[i];
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        if (mask[i]) {
          const d = D[i] / k;
          const ramp = 0.02 + 0.58 * (1 - Math.exp(-d / 15));
          const nz = (fbm((x / gw) * 3.2 * aspect, (y / gh) * 3.2, 5) - 0.5) * 0.2 * Math.min(1, d / 7);
          H[i] = Math.max(0.004, ramp + nz);
        } else {
          const d = S[i] / k;
          H[i] = -Math.max(0.02, 0.03 + 0.62 * (1 - Math.exp(-d / 9)));
        }
      }
    }
    // 陸が小さいとき（どこも海岸のそば）は、山脈を通さない。
    // addRanges は陸のいちばん高い所を 1 にそろえるので、小さな島まで雪の峰になってしまうため
    if (o.ranges === false || deep / k < 7) return H;
    return addRanges(H, gw, gh, seed0, 2.3);
  }

  function addRanges(H, gw, gh, seed, scale) {
    const n1 = makeNoise(seed + 15485863);
    const n2 = makeNoise(seed + 32452843);
    const wn = makeNoise(seed + 49979687);
    const aspect = gw / gh;
    const out = new Float32Array(H.length);
    let maxv = 1e-6;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const h = H[i];
        if (h <= 0) { out[i] = h; continue; }
        const nx = (x / gw) * aspect;
        const ny = y / gh;
        const wx = (wn(nx * 1.4, ny * 1.4, 3) - 0.5) * 0.55;
        const wy = (wn(nx * 1.4 + 7.7, ny * 1.4 + 3.1, 3) - 0.5) * 0.55;
        const u = (nx + wx) * scale;
        const v = (ny + wy) * scale;
        // 長い主脈と、そこから枝分かれする支脈（主脈の近くでだけ高くなる）
        // 尾根の筋＝ノイズが 0.5 になる線。その線からの「距離」で山の高さを決めるので、
        // ノイズがゆるやかな所でも山脈が太い塊にならず、どこでも同じくらいの幅の連なりになる。
        // 断面はなめらかな山形（頂に折れ目を作らない：拡大したとき陰影が角ばらないように）
        const t1 = ridgeDist(n1, u, v) / RW;
        const r1 = t1 < 1 ? (1 - t1 * t1) * (1 - t1 * t1) : 0;
        const t2 = r1 > 0 ? ridgeDist(n2, u * 2.6, v * 2.6) / (RW * 0.8) : 9;
        const r2 = t2 < 1 ? (1 - t2 * t2) * (1 - t2 * t2) : 0;
        const ridge = r1 * (0.7 + 0.3 * r2) + 0.22 * r2 * Math.min(1, r1 * 2.5);
        const inland = Math.min(1, h / 0.14); // 海岸のすぐ近くは低いまま
        // 陸の真ん中ほど高くなりすぎないよう、もとの高さの効きは弱め（山脈が大陸のあちこちに走る）
        const val = h * 0.34 + inland * ridge * (0.78 + 0.22 * h) * 0.8;
        out[i] = val;
        if (val > maxv) maxv = val;
      }
    }
    // 陸の高さを 0〜1 にそろえる（上位0.6%の峰を 1 に。ほんの一部の峰に引っぱられて全体が低くならないように）
    const land = [];
    for (let i = 0; i < out.length; i += 3) if (out[i] > 0) land.push(out[i]);
    land.sort((a, b) => a - b);
    const top = land.length ? land[Math.floor(land.length * 0.994)] : maxv;
    for (let i = 0; i < out.length; i++) if (out[i] > 0) out[i] = Math.max(0.002, Math.min(1, out[i] / top));
    return out;
  }

  /** 陸の割合に合わせて海面を決め、-1〜1 にそろえる。edges＝外周1〜2マスを海にする */
  function normalizeHeights(H, gw, gh, landRatio, edges) {
    const sorted = Array.from(H).sort((a, b) => a - b);
    const t = sorted[Math.floor((1 - landRatio) * (sorted.length - 1))];
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    for (let i = 0; i < H.length; i++) {
      const v = H[i];
      H[i] = v >= t ? Math.pow((v - t) / (max - t || 1), 1.3) : -Math.pow((t - v) / (t - min || 1), 0.7);
    }
    if (edges) {
      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) {
          const e = Math.min(x, y, gw - 1 - x, gh - 1 - y);
          if (e < 2) H[y * gw + x] = Math.min(H[y * gw + x], -0.2);
        }
      }
    }
    return H;
  }

  // 国・地方の地図の気候（世界地図は緯度で決める）
  const CLIMATES = {
    temperate: { label: '温帯（四季のある国）', base: 0.56, grad: 0.25, hk: 0.6, jungle: false, desertT: 0.64, mShift: 0, conifer: 0.45 },
    cold: { label: '寒い（針葉樹と雪）', base: 0.34, grad: 0.2, hk: 0.5, jungle: false, desertT: 9, mShift: 0.02, conifer: 0.9 },
    warm: { label: '暖かい（南国の密林）', base: 0.92, grad: 0.1, hk: 0.55, jungle: true, desertT: 0.55, mShift: 0, conifer: 0.1 },
    dry: { label: '乾いた（荒れ地と砂漠）', base: 0.62, grad: 0.2, hk: 0.55, jungle: false, desertT: 0.5, mShift: -0.12, conifer: 0.5 },
  };
  /** 高さと乱数から地面の種類を自動で塗る。climate：'world'（緯度で）か CLIMATES の名前（標準は温帯） */
  /**
   * planet：世界地図のとき、舞台の惑星の { tempC: 平均気温, water: 'sea'|'little'|'ice'|'none'|'other' }。
   * 暑い星は極の雪が狭く砂漠が広く、寒い星は雪と針葉樹が赤道近くまで広がる。
   */
  /** 舞台の星に極の氷があるか（暑い星・水のない星にはない） */
  function planetIce(pl) {
    return !(pl && ((+pl.tempC >= 25 && pl.water !== 'ice') || pl.water === 'none'));
  }
  /** 海氷の縁の緯度：寒い星ほど広く、水が凍っている星はほとんど氷 */
  function planetIceEdge(pl) {
    if (!pl) return 0.86;
    if (pl.water === 'ice') return 0.25;
    const dt = Number.isFinite(+pl.tempC) ? +pl.tempC - 15 : 0;
    return dt >= 0 ? 0.86 : Math.round(Math.max(0.35, 0.86 + dt * 0.011) * 100) / 100;
  }
  // ───── 色調（地図全体のフィルター。Inkarnate のフィルターのように） ─────
  // sat：彩度、bright：明るさ、contrast：コントラスト（いずれも 1 で変化なし）、warm：色温度（-1 青み 〜 +1 黄み）
  const GRADES = {
    none: { label: 'なし', sat: 1, bright: 1, contrast: 1, warm: 0 },
    antique: { label: '古地図（少し退色した暖かい色）', sat: 0.78, bright: 1.02, contrast: 0.94, warm: 0.45 },
    vivid: { label: '鮮やか', sat: 1.28, bright: 1.01, contrast: 1.08, warm: 0.05 },
    muted: { label: '落ち着いた色', sat: 0.7, bright: 1, contrast: 0.95, warm: 0 },
    cool: { label: '冷たい色（青み）', sat: 0.9, bright: 1, contrast: 1.02, warm: -0.5 },
    dusk: { label: '夕暮れ（暗く暖かい）', sat: 0.85, bright: 0.86, contrast: 1.05, warm: 0.55 },
  };
  function normGrade(g) {
    const o = g && typeof g === 'object' ? g : {};
    const n = (v, d, lo, hi) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : d);
    return { sat: n(o.sat, 1, 0, 2), bright: n(o.bright, 1, 0.5, 1.5), contrast: n(o.contrast, 1, 0.5, 1.5), warm: n(o.warm, 0, -1, 1) };
  }
  function gradeIsNone(g) {
    const q = normGrade(g);
    return Math.abs(q.sat - 1) < 1e-3 && Math.abs(q.bright - 1) < 1e-3 && Math.abs(q.contrast - 1) < 1e-3 && Math.abs(q.warm) < 1e-3;
  }
  /** 色の行列（4行×5列：R G B A と定数。色の値は 0〜1）。SVG の feColorMatrix と同じ形 */
  function gradeMatrix(g) {
    const q = normGrade(g);
    const mul = (A, B) => { // 5×5 の積（A を後にかける）
      const out = [];
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { let v = 0; for (let k = 0; k < 5; k++) v += A[i * 5 + k] * B[k * 5 + j]; out.push(v); }
      return out;
    };
    const I = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1];
    const s = q.sat;
    // 彩度（Filter Effects の saturate と同じ係数）
    const S = [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0, 0, 0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0, 0, 0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1];
    const w = q.warm;
    const Wm = [1 + 0.09 * w, 0, 0, 0, 0.02 * w, 0, 1 + 0.025 * w, 0, 0, 0.005 * w, 0, 0, 1 - 0.12 * w, 0, -0.01 * w, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1];
    const b = q.bright;
    const Bm = [b, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1];
    const c = q.contrast;
    const o = 0.5 - 0.5 * c;
    const Cm = [c, 0, 0, 0, o, 0, c, 0, 0, o, 0, 0, c, 0, o, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1];
    const M5 = mul(Cm, mul(Bm, mul(Wm, mul(S, I))));
    return M5.slice(0, 20);
  }
  /** ImageData の画素に色調をかける（書き出し用。SVG のフィルターと同じ計算） */
  function applyGrade(data, g) {
    if (gradeIsNone(g)) return data;
    const m = gradeMatrix(g);
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (!a) continue;
      const r = data[i] / 255; const gg = data[i + 1] / 255; const bb = data[i + 2] / 255;
      data[i] = Math.max(0, Math.min(255, Math.round((m[0] * r + m[1] * gg + m[2] * bb + m[4]) * 255)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round((m[5] * r + m[6] * gg + m[7] * bb + m[9]) * 255)));
      data[i + 2] = Math.max(0, Math.min(255, Math.round((m[10] * r + m[11] * gg + m[12] * bb + m[14]) * 255)));
    }
    return data;
  }

  /**
   * 風が運ぶ湿り気（0〜1）。風上の海から湿った空気が吹き込み、陸の上を進むほど雨を降らせて乾き、
   * 山にぶつかって上るところ（風上の斜面）で多くの雨を降らせる。山を越えた風下は乾く（雨陰）。
   * dirOf(y)：その行の風の向き（+1＝西から東へ吹く偏西風、-1＝東から西へ吹く貿易風・極偏東風）
   * wrap：地図の左右がつながる（世界地図）。kmPerCell：1マスの km（内陸ほど乾く度合い）
   */
  function windMoisture(H, gw, gh, dirOf, wrap, kmPerCell) {
    const W = new Float32Array(gw * gh);
    const base = Math.min(0.06, 0.00045 * (kmPerCell || 4)); // 1マス進むごとに降らせる割合（1000km でおよそ4割）
    for (let y = 0; y < gh; y++) {
      const d = dirOf(y) >= 0 ? 1 : -1;
      const row = y * gw;
      let x0;
      let M;
      if (wrap) {
        // 風上に海がある所から始める（行がすべて陸なら、やや乾いた空気から）
        x0 = -1;
        for (let s = 0; s < gw; s++) { const x = d > 0 ? s : gw - 1 - s; if (H[row + x] <= 0) { x0 = x; break; } }
        M = x0 >= 0 ? 1 : 0.5;
        if (x0 < 0) x0 = d > 0 ? 0 : gw - 1;
      } else {
        x0 = d > 0 ? 0 : gw - 1;
        M = H[row + x0] <= 0 ? 1 : 0.8;
      }
      let prevH = 0;
      for (let s = 0; s < gw; s++) {
        let x = x0 + d * s;
        if (wrap) x = ((x % gw) + gw) % gw;
        else if (x < 0 || x >= gw) break;
        const k = row + x;
        const h = H[k];
        if (h <= 0) { M = Math.min(1, M + 0.3); W[k] = M; prevH = 0; continue; }
        const rise = Math.max(0, h - prevH);
        const fall = Math.max(0, prevH - h);
        const oro = M * Math.min(0.85, rise * 3.2); // 風上の斜面で降る雨
        const rain = M * base;
        M = Math.max(0, M - oro - rain);
        M *= 1 - Math.min(0.25, fall * 1.2); // 山を下る風は暖まって乾く
        W[k] = Math.min(1, M + oro * 2.2);
        prevH = h;
      }
    }
    // 行ごとの縞にならないよう、縦と横に少しならす（陸の平均を 0.6 にそろえ、地図全体の乾き具合は変えずに、場所ごとの差だけを付ける）
    const out = new Float32Array(gw * gh);
    const tmp = new Float32Array(gw * gh);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      let sum = 0; let wsum = 0;
      for (let dx = -2; dx <= 2; dx++) {
        let xx = x + dx;
        if (wrap) xx = ((xx % gw) + gw) % gw; else if (xx < 0 || xx >= gw) continue;
        const wgt = 3 - Math.abs(dx);
        sum += W[y * gw + xx] * wgt; wsum += wgt;
      }
      tmp[y * gw + x] = sum / wsum;
    }
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      let sum = 0; let wsum = 0;
      for (let dy = -3; dy <= 3; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= gh) continue;
        const wgt = 4 - Math.abs(dy);
        sum += tmp[yy * gw + x] * wgt; wsum += wgt;
      }
      out[y * gw + x] = sum / wsum;
    }
    let lsum = 0; let ln = 0;
    for (let i = 0; i < out.length; i++) if (H[i] > 0) { lsum += out[i]; ln++; }
    const shift = ln ? 0.6 - lsum / ln : 0;
    for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(1, out[i] + shift));
    return out;
  }
  /** 世界地図の風の向き：赤道〜30度は貿易風（東から）、30〜60度は偏西風（西から）、60度より極側は極偏東風（東から） */
  function worldWindDir(y, gh) {
    const lat = Math.abs(y / gh - 0.5) * 2; // 0：赤道 〜 1：極
    return lat > 1 / 3 && lat < 2 / 3 ? 1 : -1;
  }

  /** 1マスの km を読みやすい数に丸める（3桁ほど） */
  function cellKm(v) {
    return v > 0 ? Number(v.toPrecision(3)) : 1;
  }
  function autoBiome(H, gw, gh, seed, climate, planet, opts) {
    const B = new Uint8Array(gw * gh);
    const moist = makeNoise(((seed >>> 0) || 1) + 104729);
    const o = opts || {};
    if (climate === 'world') return worldBiome(H, gw, gh, moist, B, planet, o);
    const K = CLIMATES[climate] || CLIMATES.temperate;
    // 国・地方の地図の風：温帯・寒い・乾いた気候は偏西風（西から）、暖かい（南国）は貿易風（東から）。山の風下は乾く
    const windDir = o.wind === 'east' ? -1 : o.wind === 'west' ? 1 : (climate === 'warm' ? -1 : 1);
    const WM = o.wind === 'none' ? null : windMoisture(H, gw, gh, () => windDir, false, o.kmPerCell || 4);
    for (let y = 0; y < gh; y++) {
      // 地図の上（北）ほど少し寒い
      const north = y / gh - 0.5;
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const h = H[i];
        if (h <= 0) continue;
        const m = moist(x / gw * 4, y / gh * 4, 4) + K.mShift + (WM ? (WM[i] - 0.6) * 0.3 : 0);
        const temp = K.base + north * K.grad - h * K.hk;
        let b = 0;
        if (temp < 0.16 || h > 0.94) b = 4;
        else if (h > 0.62) b = 7;
        else if (m > 0.6 && h < 0.12) b = 3;
        else if (m > 0.53) b = K.jungle && temp > 0.72 ? 5 : 1;
        else if (m < 0.36 && temp > K.desertT) b = 2;
        else if (m < 0.42) b = 6;
        B[i] = b;
      }
    }
    return B;
  }

  /**
   * 世界地図の気候帯：赤道は密林、その少し外は乾いた砂漠の帯、中緯度は草原と森、
   * 高緯度は針葉樹林、その先はツンドラ（荒れ地）と雪原。海から遠い内陸は乾きやすい。
   */
  function worldBiome(H, gw, gh, moist, B, planet, opts) {
    // 舞台の惑星の気温と水：地球（平均15℃・海がある）からのずれで、気候帯の境目を動かす
    const pl = planet || {};
    const dt = Number.isFinite(+pl.tempC) && pl.tempC !== '' ? Math.max(-60, Math.min(45, +pl.tempC - 15)) : 0;
    const water = pl.water || 'sea';
    // 気温は「何度ぶん極に近いか」に置き換える：寒い星は赤道でも温帯や針葉樹林、暑い星は極まで雪がない
    const shift = -dt * 0.011;
    const peak = Math.min(0.97, Math.max(0.4, 0.8 + dt * 0.008)); // 山の雪
    const arid = Math.min(0.62, 0.42 + Math.max(0, dt) * 0.009); // 亜熱帯の乾燥帯の外側（暑い星ほど広い）
    const dry = water === 'little' ? 0.17 : 0;
    // 風：赤道〜30度は東から（貿易風）、30〜60度は西から（偏西風）、極側は東から（極偏東風）
    const WM = (opts && opts.wind === 'none') ? null : windMoisture(H, gw, gh, (y) => worldWindDir(y, gh), true, (opts && opts.kmPerCell) || Math.round(40000 / gw));
    // 海から遠い内陸は乾く：海からの距離を粗く求める
    const dist = new Float32Array(gw * gh).fill(1e9);
    const q = [];
    for (let i = 0; i < H.length; i++) if (H[i] <= 0) { dist[i] = 0; q.push(i); }
    for (let h = 0; h < q.length; h++) {
      const i = q[h];
      const x = i % gw;
      const y = (i / gw) | 0;
      const d = dist[i] + 1;
      if (x > 0 && dist[i - 1] > d) { dist[i - 1] = d; q.push(i - 1); }
      if (x < gw - 1 && dist[i + 1] > d) { dist[i + 1] = d; q.push(i + 1); }
      if (y > 0 && dist[i - gw] > d) { dist[i - gw] = d; q.push(i - gw); }
      if (y < gh - 1 && dist[i + gw] > d) { dist[i + gw] = d; q.push(i + gw); }
    }
    for (let y = 0; y < gh; y++) {
      const latRaw = Math.abs(y / gh - 0.5) * 2;
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        const h = H[i];
        if (h <= 0) continue;
        const lat = latRaw + (moist(x / gw * 9 + 3.3, y / gh * 9, 2) - 0.5) * 0.12;
        const inland = Math.min(1, dist[i] / (gw * 0.06));
        // 湿り気：まだら（ノイズ）＋風が運ぶ湿り気（風上の海岸と山の風上側は湿り、山の風下と大陸の奥は乾く）
        const m = WM ? moist(x / gw * 5, y / gh * 5, 4) + (WM[i] - 0.6) * 0.5 - inland * 0.09 - dry : moist(x / gw * 5, y / gh * 5, 4) - inland * 0.18 - dry;
        const le = lat + shift; // 気温で見た緯度
        let b = 0;
        if (water === 'none') {
          // 水のない星：雪も森もなく、岩山と砂漠と荒れ地だけ
          b = h > 0.62 ? 7 : (m > 0.5 ? 6 : 2);
        } else if (water === 'ice') {
          // 水が凍っている星：雪原と、雪の少ない凍土（荒れ地）、岩山
          b = h > 0.62 ? 7 : (le > 0.45 || m > 0.55 ? 4 : 6);
        } else if (h > peak || le > 0.82) b = 4; // 雪
        else if (le > 0.7) b = m > 0.5 ? 1 : 6; // 針葉樹林 か ツンドラ
        else if (h > 0.62) b = 7; // 岩山
        else if (lat < 0.2) b = le < 0.24 ? (m > 0.42 ? 5 : (m > 0.32 ? 0 : 2)) : (m > 0.45 ? 1 : 0); // 赤道：密林（寒い星では森と草原）
        else if (lat < arid) b = m < 0.5 ? (le < 0.5 ? 2 : 6) : (m > 0.6 ? 1 : 0); // 亜熱帯の乾燥帯（寒い星では荒れ地）
        else if (m > 0.62 && h < 0.12) b = 3; // 湿地
        else if (m > 0.5) b = 1; // 温帯の森
        else if (m < 0.36) b = 6;
        B[i] = b;
      }
    }
    return B;
  }

  // ───── 描画 ─────
  function mix(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function ramp(stops, v) {
    if (v <= stops[0][0]) return stops[0][1];
    for (let i = 1; i < stops.length; i++) {
      if (v <= stops[i][0]) {
        const t = (v - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0]);
        return mix(stops[i - 1][1], stops[i][1], t);
      }
    }
    return stops[stops.length - 1][1];
  }

  /** 地面の質感（色を少し変える） */
  /** 拡大しても四角い模様が見えにくいノイズ（向きを変えた2つの値ノイズを重ねる） */
  function tnoise(x, y) {
    const a = vnoise(x, y);
    const b = vnoise(x * 0.866 - y * 0.5 + 17.3, x * 0.5 + y * 0.866 + 5.1);
    const n = ((a + b) * 0.5 - 0.5) * 1.45 + 0.5;
    return n < 0 ? 0 : n > 1 ? 1 : n;
  }

  /**
   * 手で塗ったような地面：乾いた草地と緑の濃い草地の大きなむら、一方向に流れる筆の跡、
   * 拡大したときだけ見える細かな草のつぶ。
   */
  function paintGround(P, c, b, h, wx, wy, res) {
    const wgt = (b === 0 || b === 6 || b === 8 ? 1 : b === 1 || b === 5 || b === 3 ? 0.55 : 0.3) * Math.min(1, (0.7 - h) / 0.3);
    const m = vnoise(wx * 0.0065 + 31.7, wy * 0.0065 + 5.3) * 0.6 + vnoise(wx * 0.019 + 2.1, wy * 0.019 + 11.4) * 0.4;
    const t = (m - 0.5) * 2;
    const a = Math.min(1, Math.abs(t) * 1.8) * P.amount * wgt;
    if (a > 0) c = mix(c, t > 0 ? P.lush : P.dry, a);
    // 筆の跡（斜めに流れる、細長いむら）
    const st = vnoise(wx * 0.05 + wy * 0.018, wy * 0.21 - wx * 0.035 + 7.3) - 0.5;
    let k = 1 + st * P.stroke;
    // 細かな草のつぶ（拡大したときだけ。遠くでは細かすぎてちらつくので付けない）
    const f1 = res > 1.1 ? Math.min(1, (res - 1.1) / 1.2) : 0;
    const f2 = res > 2.2 ? Math.min(1, (res - 2.2) / 1.5) : 0;
    if (f1 > 0) k += (vnoise(wx * 0.42 + 3.1, wy * 0.42) - 0.5) * P.grain * 2 * f1;
    if (f2 > 0) k += (vnoise(wx * 1.1, wy * 1.1 + 9.2) - 0.5) * P.grain * f2;
    return [c[0] * k, c[1] * k, c[2] * k];
  }

  /**
   * 湿地：横に長い水たまり（ふちを濃く）と、そのあいだの短い横線（古地図の湿地の記号）。
   */
  /**
   * 湿地：手描きの地図の湿地のように、暗い緑の地面に、曲がりくねった細い水路と、大小の水たまりが網の目に広がる。
   * 水のふちは濃い線で縁どり、地面には細い横線（草の生えた浅い水）を少し
   */
  function marsh(pal, c, wx, wy, res) {
    const k = 0.86 + vnoise(wx * 0.05, wy * 0.05) * 0.1;
    c = [c[0] * k * 0.95, c[1] * k, c[2] * k * 0.9];
    const water = mix(pal.shallow, pal.deep, 0.12);
    // ゆがめた座標（水路が曲がりくねるように）
    const qx = wx + (vnoise(wx * 0.03 + 11, wy * 0.03) - 0.5) * 26;
    const qy = wy + (vnoise(wx * 0.03, wy * 0.03 + 17) - 0.5) * 26;
    // 水路：ノイズの等高線（0.5 の線）に沿った細い帯
    const ch = Math.abs(vnoise(qx * 0.045, qy * 0.06) - 0.5);
    const ch2 = Math.abs(vnoise(qx * 0.09 + 5, qy * 0.11 + 3) - 0.5);
    // 水たまり：大きめのかたまり
    const pool = tnoise(qx * 0.07 + 4.2, qy * 0.1 + 1.3) * 0.75 + vnoise(wx * 0.3, wy * 0.4) * 0.25;
    const wCh = 0.03; const wCh2 = 0.018;
    let inWater = 0; let edge = 9;
    if (ch < wCh) { inWater = 1; edge = Math.min(edge, (wCh - ch) / 0.008); }
    else edge = Math.min(edge, (ch - wCh) / 0.008);
    if (ch2 < wCh2) { inWater = 1; edge = Math.min(edge, (wCh2 - ch2) / 0.006); }
    else if (!inWater) edge = Math.min(edge, (ch2 - wCh2) / 0.006);
    if (pool > 0.64) { inWater = 1; edge = Math.min(edge, (pool - 0.64) / 0.012); }
    else if (!inWater) edge = Math.min(edge, (0.64 - pool) / 0.012);
    if (inWater) {
      c = mix(c, water, 0.88);
      // 水面のかすかな光
      if (Math.sin(wy * 1.9 + vnoise(wx * 0.2, wy * 0.2) * 3) > 0.94) c = mix(c, pal.glow || pal.shallow, 0.35);
      if (edge < 1) c = mix(c, pal.coast, (1 - edge) * 0.5);
      return c;
    }
    // 水ぎわの濃い線（地面の側）
    if (edge < 1) return mix(c, pal.coast, (1 - edge) * 0.42);
    // 横線（草の生えた浅い水。ある程度大きく描くときだけ）
    const f = res > 0.9 ? Math.min(1, (res - 0.9) / 0.8) : 0;
    if (f > 0) {
      const row = Math.floor(wy / 3.4);
      const fr = wy / 3.4 - row;
      if (fr < 0.2 && vnoise(wx * 0.3 + row * 7.31, row * 3.7) > 0.58) c = mix(c, pal.coast, 0.3 * f * (1 - Math.abs(fr - 0.1) / 0.1));
    }
    return c;
  }

  function texture(b, c, wx, wy) {
    switch (b) {
      case 1: {
        const k = 0.9 + tnoise(wx * 0.35, wy * 0.35) * 0.16;
        return [c[0] * k, c[1] * k, c[2] * k];
      }
      case 2: {
        const s = Math.sin(wx * 0.22 + vnoise(wx * 0.05, wy * 0.05) * 6 + wy * 0.06);
        const g = (hash2(wx | 0, wy | 0, 3) - 0.5) * 6;
        const k = 1 + s * 0.03;
        let out = [c[0] * k + g, c[1] * k + g, c[2] * k + g];
        // 砂丘：手描きの地図の砂漠のように、三日月形の砂丘の稜線を細い線で（風下側は少し暗く、風上側は明るく）
        const GX = 24; const GY = 15;
        const fx0 = Math.floor(wx / GX); const fy0 = Math.floor(wy / GY);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const cx0 = fx0 + dx; const cy0 = fy0 + dy;
            const hsh = hash2(cx0, cy0, 211);
            if (hsh > 0.62) continue; // ところどころ空ける
            const ccx = (cx0 + 0.2 + hash2(cx0, cy0, 212) * 0.6) * GX;
            const ccy = (cy0 + 0.2 + hash2(cx0, cy0, 213) * 0.6) * GY;
            const r = 5 + hash2(cx0, cy0, 214) * 5.5;
            // 円の中心は稜線の下（三日月の内側）。上半分の弧だけを描く
            const ox = wx - ccx; const oy = wy - (ccy + r * 0.55);
            const d = Math.sqrt(ox * ox + oy * oy);
            const ang = Math.atan2(oy, ox); // 上は -PI/2
            const span = Math.abs(ang + Math.PI / 2);
            if (span > 1.05) continue;
            const edge = Math.abs(d - r);
            const taper = 1 - span / 1.05;
            if (edge < 0.5 * (0.45 + taper)) out = mix(out, [Math.max(0, c[0] - 78), Math.max(0, c[1] - 72), Math.max(0, c[2] - 54)], 0.6 * Math.min(1, taper * 1.6));
            else if (d < r && r - d < 2.6 && oy < 0) out = mix(out, [Math.max(0, c[0] - 34), Math.max(0, c[1] - 33), Math.max(0, c[2] - 26)], 0.26 * taper * (1 - (r - d) / 2.6));
            else if (d > r && d - r < 2 && oy < 0) out = mix(out, [Math.min(255, c[0] + 28), Math.min(255, c[1] + 26), Math.min(255, c[2] + 20)], 0.38 * taper * (1 - (d - r) / 2));
          }
        }
        return out;
      }
      case 3: {
        const n = tnoise(wx * 0.18, wy * 0.18);
        if (n > 0.72) return mix(c, [120, 150, 160], 0.45);
        const k = 0.92 + n * 0.12;
        return [c[0] * k, c[1] * k, c[2] * k];
      }
      case 4: {
        const n = vnoise(wx * 0.07, wy * 0.07);
        return mix(c, [214, 224, 236], Math.max(0, n - 0.45) * 0.8);
      }
      case 5: {
        const k = 0.86 + tnoise(wx * 0.45, wy * 0.45) * 0.2;
        return [c[0] * k, c[1] * k, c[2] * k];
      }
      case 6: {
        const k = 0.94 + vnoise(wx * 0.04, wy * 0.3) * 0.1;
        return [c[0] * k, c[1] * k, c[2] * k];
      }
      case 7: {
        const g = (hash2(wx * 2 | 0, wy * 2 | 0, 7) - 0.5) * 10;
        const k = 0.9 + tnoise(wx * 0.4, wy * 0.4) * 0.16;
        return [c[0] * k + g, c[1] * k + g, c[2] * k + g];
      }
      case 8: {
        const ox = wx + vnoise(wy * 0.03, 1) * 10;
        const oy = wy + vnoise(wx * 0.03, 2) * 10;
        const r = hash2(Math.floor(ox / 16), Math.floor(oy / 12), 8);
        const base = r < 0.33 ? c : r < 0.66 ? [c[0] * 0.92, c[1] * 1.02, c[2] * 0.85] : [c[0] * 1.04, c[1] * 0.98, c[2] * 0.9];
        if (((ox % 16) + 16) % 16 < 0.7 || ((oy % 12) + 12) % 12 < 0.7) return mix(base, [110, 96, 70], 0.4);
        const stripe = Math.sin((r < 0.5 ? ox : oy) * 1.6) > 0.6 ? 0.93 : 1;
        return [base[0] * stripe, base[1] * stripe, base[2] * stripe];
      }
      case 9: {
        if (hash2(wx | 0, wy | 0, 9) > 0.985) return [200, 90, 50];
        const k = 0.9 + vnoise(wx * 0.3, wy * 0.3) * 0.2;
        return [c[0] * k, c[1] * k, c[2] * k];
      }
      default: {
        const k = 0.97 + vnoise(wx * 0.2, wy * 0.2) * 0.06;
        return [c[0] * k, c[1] * k, c[2] * k];
      }
    }
  }

  /**
   * 地形を ImageData に描く。
   * img は「世界座標 × res」の大きさ。rx0..ry1 は画像のピクセル範囲（その部分だけ描き直せる）。
   */
  /**
   * 地形を描く。mask（同じ大きさの ImageData）を渡すと、陸を不透明・水を透明にした
   * 「陸地マスク」も書き込む（川を海岸で切るのに使う。縁はなめらかに）。
   */
  /**
   * 海の各マスから一番近い陸までの距離（マス単位）。なめらかに補間できるよう、
   * 地形が変わったときだけ計算し直す（高さの合計で変化を見分ける）。
   */
  const coastCache = new WeakMap();
  // ───── 地形を描くための場（傾き・崖・海岸からの距離・いちばん近い海岸の点） ─────
  /**
   * 高さ H ごとに取っておき、筆で一部を変えたときは、前の高さと比べて変わったマスの範囲を求め、
   * そのまわりだけを計算し直す（地図全体を筆の一動きごとに計算し直すと、筆が重くなる）。
   * 海岸からの距離と近い点は、絵に効く距離（波線・海岸の影・海の深さの色：約50単位＝12.5マス）までが
   * 正しければよいので、変わった所から FIELD_REACH マスの範囲を、さらにその外の海岸まで見て求め直す。
   * 計算し直して値が変わったマスには chg に印をつける（筆で塗った後に、絵が変わりうる所だけを描き直せるように。
   * 印を消すのは使う側。海岸からの距離が、前も後も絵に効く距離より遠いマスは、変わっても印をつけない）。
   * 地図全体を計算し直したときは、新しい場になる（前の場の chg の印は使えない）
   */
  const FIELD_REACH = 14;
  const fieldCache = new WeakMap();
  function terrainFields(H, gw, gh, cell) {
    let F = fieldCache.get(H);
    if (!F || F.gw !== gw || F.gh !== gh || F.cell !== cell || F.prev.length !== H.length) {
      const N = gw * gh;
      F = { gw, gh, cell, prev: H.slice(), GX: new Float32Array(N), GY: new Float32Array(N), CL: new Float32Array(N), CD: new Float32Array(N), PX: new Float32Array(N), PY: new Float32Array(N), D: new Float32Array(N), chg: new Uint8Array(N) };
      updateFields(H, F, 0, 0, gw - 1, gh - 1, true);
      fieldCache.set(H, F);
      return F;
    }
    // 前の高さと比べて、変わったマスの範囲
    const prev = F.prev;
    let x0 = gw; let y0 = gh; let x1 = -1; let y1 = -1;
    for (let y = 0, i = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++, i++) {
        if (H[i] !== prev[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
      }
    }
    if (x1 < 0) return F;
    updateFields(H, F, x0, y0, x1, y1, false);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) prev[y * gw + x] = H[y * gw + x];
    return F;
  }
  /** 別の所（js/realwork.js）で、同じ高さから計算した場 F を、高さ H の場として使う（同じ計算を2度しない） */
  function giveFields(H, F) { if (F && F.prev && F.prev.length === H.length) fieldCache.set(H, F); }
  function updateFields(H, F, x0, y0, x1, y1, full) {
    const { gw, gh, cell } = F;
    const cx = (v) => Math.max(0, Math.min(gw - 1, v));
    const cy = (v) => Math.max(0, Math.min(gh - 1, v));
    const chg = full ? null : F.chg;
    // 傾きは、変わったマスと、そのとなり。崖は、まわり2マス
    gradWindow(H, gw, gh, cell, F.GX, F.GY, cx(x0 - 1), cy(y0 - 1), cx(x1 + 1), cy(y1 + 1), chg);
    cliffWindow(H, gw, gh, F.CL, cx(x0 - 2), cy(y0 - 2), cx(x1 + 2), cy(y1 + 2), chg);
    // 海岸からの距離と近い点：変わった所から R マスの範囲（o）を、さらに R マス外の海岸まで含めた範囲（w）で求める
    const R = FIELD_REACH;
    const o = full ? [0, 0, gw - 1, gh - 1] : [cx(x0 - R - 1), cy(y0 - R - 1), cx(x1 + R + 1), cy(y1 + R + 1)];
    const w = full ? o : [cx(x0 - 2 * R - 2), cy(y0 - 2 * R - 2), cx(x1 + 2 * R + 2), cy(y1 + 2 * R + 2)];
    chamferWindow(H, gw, gh, F.CD, w, o, chg);
    nearWindow(H, gw, gh, cell, F.PX, F.PY, F.D, w, o, !full, chg);
  }
  /** 各マスの傾き（となりとの差）。陰影は、これを画素ごとになめらかに補間して使う */
  function gradWindow(H, gw, gh, cell, GX, GY, x0, y0, x1, y1, chg) {
    for (let y = y0; y <= y1; y++) {
      const ya = Math.max(0, y - 1);
      const yb = Math.min(gh - 1, y + 1);
      for (let x = x0; x <= x1; x++) {
        const xa = Math.max(0, x - 1);
        const xb = Math.min(gw - 1, x + 1);
        const k = y * gw + x;
        const gx = Math.fround((H[y * gw + xb] - H[y * gw + xa]) / ((xb - xa || 1) * cell));
        const gy = Math.fround((H[yb * gw + x] - H[ya * gw + x]) / ((yb - ya || 1) * cell));
        if (chg && (GX[k] !== gx || GY[k] !== gy)) chg[k] = 1;
        GX[k] = gx;
        GY[k] = gy;
      }
    }
  }
  /**
   * 崖の強さ（陸のマスごと）：海から2マス以内の陸で、まわり2マスにどれだけ高い所があるか。
   * 海岸のすぐそばが高い（山や丘が海に迫る）所ほど強い。0〜1
   */
  function cliffWindow(H, gw, gh, CL, x0, y0, x1, y1, chg) {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = y * gw + x;
      let c = 0;
      if (H[k] > 0) {
        let ns = 0;
        let mx = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx; const yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
          const v = H[yy * gw + xx];
          if (v <= 0) ns = 1;
          if (v > mx) mx = v;
        }
        if (ns) c = Math.fround(Math.max(0, Math.min(1, (mx - 0.3) / 0.25)));
      }
      if (chg && CL[k] !== c) chg[k] = 1;
      CL[k] = c;
    }
  }
  /** 海の各マスから一番近い陸までの距離（マス単位。3-4 チャンファーの2回の走査）を、範囲 w で求めて o の分を書く */
  function chamferWindow(H, gw, gh, d, w, o, chg) {
    const [wx0, wy0, wx1, wy1] = w;
    const ww = wx1 - wx0 + 1;
    const wh = wy1 - wy0 + 1;
    const full = ww === gw && wh === gh;
    const t = full ? d : new Float32Array(ww * wh);
    const INF = 1e6;
    const a = 1;
    const b = 1.4142;
    for (let y = 0; y < wh; y++) for (let x = 0; x < ww; x++) t[y * ww + x] = H[(y + wy0) * gw + x + wx0] > 0 ? 0 : INF;
    for (let y = 0; y < wh; y++) {
      for (let x = 0; x < ww; x++) {
        const i = y * ww + x;
        let v = t[i];
        if (x > 0) v = Math.min(v, t[i - 1] + a);
        if (y > 0) {
          v = Math.min(v, t[i - ww] + a);
          if (x > 0) v = Math.min(v, t[i - ww - 1] + b);
          if (x < ww - 1) v = Math.min(v, t[i - ww + 1] + b);
        }
        t[i] = v;
      }
    }
    for (let y = wh - 1; y >= 0; y--) {
      for (let x = ww - 1; x >= 0; x--) {
        const i = y * ww + x;
        let v = t[i];
        if (x < ww - 1) v = Math.min(v, t[i + 1] + a);
        if (y < wh - 1) {
          v = Math.min(v, t[i + ww] + a);
          if (x < ww - 1) v = Math.min(v, t[i + ww + 1] + b);
          if (x > 0) v = Math.min(v, t[i + ww - 1] + b);
        }
        t[i] = v;
      }
    }
    if (full) return;
    // 海の深さの色・沖の横波に効くのは約50単位（12.5マス）まで：前も後もそれより遠ければ、変わっても印をつけない
    const far = FIELD_REACH + 2;
    for (let y = o[1]; y <= o[3]; y++) for (let x = o[0]; x <= o[2]; x++) {
      const g = y * gw + x;
      const v = t[(y - wy0) * ww + x - wx0];
      if (chg && d[g] !== v && Math.min(d[g], v) < far) chg[g] = 1;
      d[g] = v;
    }
  }
  /**
   * 海の各マスについて、いちばん近い海岸線上の点（陸と海の境目を、となりのマスとの間で直線補間して求めた点）。
   * 画素ごとに、まわりのマスの「近い点」までの距離のいちばん小さいものを取れば、海岸からの正確な距離になる
   * （海岸に沿った波線が、どこでも同じ間隔のきれいな線になる）。範囲 w で求めて o の分を書く
   */
  function nearWindow(H, gw, gh, cell, PX, PY, D, w, o, local, chg) {
    const [wx0, wy0, wx1, wy1] = w;
    const ww = wx1 - wx0 + 1;
    const wh = wy1 - wy0 + 1;
    const full = ww === gw && wh === gh;
    const n = ww * wh;
    const px = full ? PX : new Float32Array(n);
    const py = full ? PY : new Float32Array(n);
    const dd = full ? D : new Float32Array(n);
    dd.fill(1e9);
    const offer = (i, x, y, qx, qy) => {
      const d = Math.hypot((x + wx0 + 0.5) * cell - qx, (y + wy0 + 0.5) * cell - qy);
      if (d < dd[i]) { dd[i] = d; px[i] = qx; py[i] = qy; }
    };
    for (let y = 0; y < wh; y++) {
      for (let x = 0; x < ww; x++) {
        const i = y * ww + x;
        const g = (y + wy0) * gw + x + wx0;
        const h0 = H[g];
        if (x < ww - 1) {
          const h1 = H[g + 1];
          if ((h0 > 0) !== (h1 > 0)) {
            const t = h0 / (h0 - h1);
            const qx = (x + wx0 + 0.5) * cell + t * cell;
            const qy = (y + wy0 + 0.5) * cell;
            offer(i, x, y, qx, qy); offer(i + 1, x + 1, y, qx, qy);
          }
        }
        if (y < wh - 1) {
          const h1 = H[g + gw];
          if ((h0 > 0) !== (h1 > 0)) {
            const t = h0 / (h0 - h1);
            const qx = (x + wx0 + 0.5) * cell;
            const qy = (y + wy0 + 0.5) * cell + t * cell;
            offer(i, x, y, qx, qy); offer(i + ww, x, y + 1, qx, qy);
          }
        }
      }
    }
    // となりのマスの「近い点」を受け継ぎながら、行きと帰りに なめる（配列を作らずに、となり4つを順に見る）
    const take = (i, x, y, j) => { if (dd[j] < 1e9) offer(i, x, y, px[j], py[j]); };
    const pass = (fw) => {
      if (fw) {
        for (let y = 0; y < wh; y++) for (let x = 0; x < ww; x++) {
          const i = y * ww + x;
          if (x > 0) take(i, x, y, i - 1);
          if (y > 0) { take(i, x, y, i - ww); if (x > 0) take(i, x, y, i - ww - 1); if (x < ww - 1) take(i, x, y, i - ww + 1); }
        }
      } else {
        for (let y = wh - 1; y >= 0; y--) for (let x = ww - 1; x >= 0; x--) {
          const i = y * ww + x;
          if (x < ww - 1) take(i, x, y, i + 1);
          if (y < wh - 1) { take(i, x, y, i + ww); if (x < ww - 1) take(i, x, y, i + ww + 1); if (x > 0) take(i, x, y, i + ww - 1); }
        }
      }
    };
    pass(true);
    pass(false);
    pass(true);
    if (full) return;
    // 波線・海岸の影に効く距離（約50単位）より、前も後も遠い点は、変わっても印をつけない
    const far = (FIELD_REACH + 2) * cell;
    for (let y = o[1]; y <= o[3]; y++) for (let x = o[0]; x <= o[2]; x++) {
      const i = (y - wy0) * ww + x - wx0;
      const g = y * gw + x;
      let nd; let nx; let ny;
      if (dd[i] < 1e9 || !local) { nd = dd[i]; nx = px[i]; ny = py[i]; } else {
        // 調べた範囲に海岸がない（遠くの海岸の方が近い）：波線や影が届かない遠い点にしておく
        nd = 1e8; nx = Math.fround((x + 0.5) * cell + 1e4); ny = Math.fround((y + 0.5) * cell + 1e4);
      }
      if (chg && (D[g] !== nd || PX[g] !== nx || PY[g] !== ny) && Math.min(D[g], nd) < far) chg[g] = 1;
      D[g] = nd; PX[g] = nx; PY[g] = ny;
    }
  }

  function coastDistance(H, gw, gh) {
    let sum = 0;
    for (let i = 0; i < H.length; i++) sum += H[i] * ((i % 7) + 1);
    const hit = coastCache.get(H);
    if (hit && hit.sum === sum) return hit.d;
    const d = new Float32Array(gw * gh);
    const INF = 1e6;
    for (let i = 0; i < d.length; i++) d[i] = H[i] > 0 ? 0 : INF;
    // 2回の走査で近似ユークリッド距離（3-4 チャンファー）
    const a = 1;
    const b = 1.4142;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        let v = d[i];
        if (x > 0) v = Math.min(v, d[i - 1] + a);
        if (y > 0) {
          v = Math.min(v, d[i - gw] + a);
          if (x > 0) v = Math.min(v, d[i - gw - 1] + b);
          if (x < gw - 1) v = Math.min(v, d[i - gw + 1] + b);
        }
        d[i] = v;
      }
    }
    for (let y = gh - 1; y >= 0; y--) {
      for (let x = gw - 1; x >= 0; x--) {
        const i = y * gw + x;
        let v = d[i];
        if (x < gw - 1) v = Math.min(v, d[i + 1] + a);
        if (y < gh - 1) {
          v = Math.min(v, d[i + gw] + a);
          if (x < gw - 1) v = Math.min(v, d[i + gw + 1] + b);
          if (x > 0) v = Math.min(v, d[i + gw - 1] + b);
        }
        d[i] = v;
      }
    }
    coastCache.set(H, { sum, d });
    return d;
  }

  function renderTerrain(map, H, B, img, rx0, ry0, rx1, ry1, res, mask, offX, offY, step) {
    res = res || 1;
    // step：2 なら、2×2 画素ごとに1回だけ計算して塗る（筆で塗っている間の下書き。手を離したら、細かく描き直す）
    const st = step > 1 ? Math.round(step) : 1;
    const half = st * 0.5;
    // offX, offY：画像の左上がワールド座標のどこか（拡大表示用の細かい部分画像）
    offX = offX || 0;
    offY = offY || 0;
    // ざらつきの模様は、地図の上の場所で決める（一部だけを描いた画像でも、描き始めた所によらず、同じ所は同じ模様になる）
    const hx = Math.round(offX * res);
    const hy = Math.round(offY * res);
    const md = mask ? mask.data : null;
    const pal = PALETTES[(map.style && map.style.palette) || 'parchment'] || PALETTES.parchment;
    const shade = !map.style || map.style.hillshade !== false;
    const ripples = !map.style || map.style.ripples !== false;
    // 海岸の効果：明るいにじみ（Inkarnate の外側の光）／濃い影（Wonderdraft の不規則なにじみ）／なし
    const coastFx = (map.style && map.style.coastFx) || 'glow';
    const ice = !!(map.style && map.style.ice);
    // 海氷の縁の緯度（0.86＝地球くらい。寒い星ほど赤道に近づく）
    const iceEdge = map.style && map.style.iceEdge > 0 ? Math.min(0.97, Math.max(0.2, map.style.iceEdge)) : 0.86;
    const { gw, gh, cell } = map;
    // 傾き・崖・海岸からの距離・近い海岸の点（筆で一部を変えたときは、そのまわりだけ計算し直す）
    const F = terrainFields(H, gw, gh, cell);
    const CD = F.CD;
    const GX = F.GX;
    const GY = F.GY;
    const NC = ripples ? F : null;
    // 崖（山や丘が海に迫る海岸の岩壁）
    const CL = map.style && map.style.cliffs === false ? null : F.CL;
    const rockC = (pal.biome && pal.biome[7]) || [140, 124, 100];
    /**
     * 画素 (qx, qy) の陸地マスクの濃さ（0〜255）。下書き（step＞1）の海岸線の近くで使う。
     * 下の画素ごとの計算（高さ・傾き・海岸線の細かな凹凸・符号つき距離）と、同じ式を同じ順で計算する（値が1つも違わないように）
     */
    const maskAlpha = (qx, qy) => {
      const wy = (qy + 0.5) / res + offY;
      const gy = wy / cell - 0.5;
      const y0 = Math.floor(gy);
      const fy = gy - y0;
      const ya = Math.max(0, Math.min(gh - 1, y0));
      const yb = Math.max(0, Math.min(gh - 1, y0 + 1));
      const wx = (qx + 0.5) / res + offX;
      const gx = wx / cell - 0.5;
      const x0 = Math.floor(gx);
      const fx = gx - x0;
      const xa = Math.max(0, Math.min(gw - 1, x0));
      const xb = Math.max(0, Math.min(gw - 1, x0 + 1));
      const h00 = H[ya * gw + xa];
      const h10 = H[ya * gw + xb];
      const h01 = H[yb * gw + xa];
      const h11 = H[yb * gw + xb];
      const top = h00 + (h10 - h00) * fx;
      const bot = h01 + (h11 - h01) * fx;
      let h = top + (bot - top) * fy;
      const i00 = ya * gw + xa;
      const i10 = ya * gw + xb;
      const i01 = yb * gw + xa;
      const i11 = yb * gw + xb;
      const sx = (GX[i00] + (GX[i10] - GX[i00]) * fx) * (1 - fy) + (GX[i01] + (GX[i11] - GX[i01]) * fx) * fy;
      const sy = (GY[i00] + (GY[i10] - GY[i00]) * fx) * (1 - fy) + (GY[i01] + (GY[i11] - GY[i01]) * fx) * fy;
      const dhdx = ((h10 - h00) * (1 - fy) + (h11 - h01) * fy) / cell;
      const dhdy = (bot - top) / cell;
      const gl = Math.sqrt(dhdx * dhdx + dhdy * dhdy);
      const gsm = Math.sqrt(sx * sx + sy * sy);
      const near = Math.min(1, Math.abs(h) / Math.max(1e-6, gl * cell * 1.5));
      const gm = gl + (gsm - gl) * near + 1e-6;
      const amp = Math.min(0.05, gm * 3.5);
      if (amp > 0.002) h += ((vnoise(wx * 0.09, wy * 0.09) * 0.65 + vnoise(wx * 0.31, wy * 0.31) * 0.35) - 0.5) * amp;
      const sd = gm < 0.0004 ? (h > 0 ? 9 : -9) : h / gm;
      const a = 0.5 + sd * res;
      return a <= 0 ? 0 : a >= 1 ? 255 : a * 255;
    };
    const W = img.width;
    const data = img.data;
    const T0 = img.top || 0; // data に入っているのが、画像の何行めからか（帯に分けて、別々の所で描くとき。js/realwork.js）
    rx0 = Math.max(0, rx0 | 0); ry0 = Math.max(0, ry0 | 0);
    rx1 = Math.min(W, Math.ceil(rx1)); ry1 = Math.min(img.height, Math.ceil(ry1));
    for (let py = ry0; py < ry1; py += st) {
      const wy = (py + half) / res + offY;
      const gy = wy / cell - 0.5;
      const y0 = Math.floor(gy);
      const fy = gy - y0;
      const ya = Math.max(0, Math.min(gh - 1, y0));
      const yb = Math.max(0, Math.min(gh - 1, y0 + 1));
      for (let px = rx0; px < rx1; px += st) {
        const wx = (px + half) / res + offX;
        const gx = wx / cell - 0.5;
        const x0 = Math.floor(gx);
        const fx = gx - x0;
        const xa = Math.max(0, Math.min(gw - 1, x0));
        const xb = Math.max(0, Math.min(gw - 1, x0 + 1));
        const h00 = H[ya * gw + xa];
        const h10 = H[ya * gw + xb];
        const h01 = H[yb * gw + xa];
        const h11 = H[yb * gw + xb];
        const top = h00 + (h10 - h00) * fx;
        const bot = h01 + (h11 - h01) * fx;
        let h = top + (bot - top) * fy;
        // 傾き：4つのマスの傾きをなめらかに補間する（マスの境目で傾きが飛ばないので、海岸からの距離や陰影が段にならない）
        const i00 = ya * gw + xa;
        const i10 = ya * gw + xb;
        const i01 = yb * gw + xa;
        const i11 = yb * gw + xb;
        const sx = (GX[i00] + (GX[i10] - GX[i00]) * fx) * (1 - fy) + (GX[i01] + (GX[i11] - GX[i01]) * fx) * fy;
        const sy = (GY[i00] + (GY[i10] - GY[i00]) * fx) * (1 - fy) + (GY[i01] + (GY[i11] - GY[i01]) * fx) * fy;
        // 海岸線のすぐ近くは、そのマスの中の正確な傾きを使う（海岸線の位置がずれない）
        const dhdx = ((h10 - h00) * (1 - fy) + (h11 - h01) * fy) / cell;
        const dhdy = (bot - top) / cell;
        const gl = Math.sqrt(dhdx * dhdx + dhdy * dhdy);
        const gsm = Math.sqrt(sx * sx + sy * sy);
        const near = Math.min(1, Math.abs(h) / Math.max(1e-6, gl * cell * 1.5));
        const gm = gl + (gsm - gl) * near + 1e-6;
        // 海岸線の細かな凹凸（平らな所では付けない）。ここまでの高さ・傾きの式を変えるときは、maskAlpha も同じに直す
        const amp = Math.min(0.05, gm * 3.5);
        if (amp > 0.002) h += ((vnoise(wx * 0.09, wy * 0.09) * 0.65 + vnoise(wx * 0.31, wy * 0.31) * 0.35) - 0.5) * amp;
        const dist = gm < 0.0004 ? 99 : Math.abs(h) / gm;
        let c;
        if (h < 0) {
          // 深さ：沖ほど深い色に。海岸からの距離（なめらかに補間）も使い、沖の浅い所が雲のように白く浮かないようにする
          const c00 = CD[ya * gw + xa];
          const c10 = CD[ya * gw + xb];
          const c01 = CD[yb * gw + xa];
          const c11 = CD[yb * gw + xb];
          const cd = ((c00 + (c10 - c00) * fx) * (1 - fy) + (c01 + (c11 - c01) * fx) * fy) * cell;
          const dD = Math.min(1, Math.max(0, cd - 2) / 46);
          const dH = Math.min(1, -h / 0.45);
          let depth = Math.max(dD * 0.85, dH);
          depth = depth * depth * (3 - 2 * depth);
          c = mix(pal.shallow, pal.deep, depth);
          // 海岸までの正確な距離（まわり4マスの「近い点」から）
          let sdist = dist;
          if (NC) {
            const PXa = NC.PX;
            const PYa = NC.PY;
            const Da = NC.D;
            let best = 1e9;
            // まわり3×3マスの「近い点」を調べる（2つの海岸から等しく離れた所でも、線が途切れない）
            const cx0 = Math.round(gx);
            const cy0 = Math.round(gy);
            for (let oy = -1; oy <= 1; oy++) {
              const yy = cy0 + oy;
              if (yy < 0 || yy >= gh) continue;
              for (let ox = -1; ox <= 1; ox++) {
                const xx = cx0 + ox;
                if (xx < 0 || xx >= gw) continue;
                const j = yy * gw + xx;
                if (Da[j] >= 1e9) continue;
                const ddx = wx - PXa[j];
                const ddy = wy - PYa[j];
                const dd = ddx * ddx + ddy * ddy;
                if (dd < best) best = dd;
              }
            }
            if (best < 1e9) best = Math.sqrt(best);
            if (best < 1e9) sdist = best;
          }
          if (coastFx === 'shadow') {
            // 海岸のすぐ外に、濃く、幅が不規則にゆらぐ影（陸が紙から浮き上がって見える）
            const wv = 2.6 + vnoise(wx * 0.05 + 3, wy * 0.05 + 8) * 4.2 + vnoise(wx * 0.17, wy * 0.17) * 1.2;
            c = mix(c, pal.coastShadow || mix(pal.deep, [0, 0, 0], 0.6), Math.min(0.86, Math.exp(-sdist / wv) * 0.9));
          } else if (coastFx !== 'none') c = mix(c, pal.glow, Math.exp(-dist / 5) * 0.45);
          if (ripples) {
            // 海岸に沿った波線（配色ごとに本数・間隔・濃さが違う）
            const rn = pal.rippleCount || 3;
            const rg = pal.rippleGap || 5.5;
            const rs = pal.rippleStrength || 0.5;
            for (let k = 0; k < rn; k++) {
              const a = 1 - Math.abs(sdist - (5 + k * rg)) / (pal.rippleWidth || 0.75);
              if (a > 0) c = mix(c, pal.ripple, a * rs * (1 - (k / rn) * (rn > 3 ? 0.55 : 0.78)));
            }
            // 沖の細い横波（古地図の版画のような海の模様）
            if (cd > 20 && pal.seaWaves !== false) {
              const w = Math.sin(wy * 0.62 + Math.sin(wx * 0.045 + wy * 0.01) * 2.2 + vnoise(wx * 0.03, wy * 0.03) * 5);
              const f = Math.min(1, (cd - 20) / 30) * Math.max(0, (w - 0.93) / 0.07) * (vnoise(wx * 0.012 + 9, wy * 0.04) > 0.45 ? 1 : 0);
              if (f > 0) c = mix(c, pal.ripple, f * 0.22);
            }
          }
          // 海の色むら（水彩の配色では、にじみのように大きく）
          const sm = pal.seaMottle || 5;
          const n = (vnoise(wx * 0.02, wy * 0.02) - 0.5) * sm + (vnoise(wx * 0.07 + 3, wy * 0.07) - 0.5) * sm * 0.45 + (vnoise(wx * 0.11, wy * 0.11) - 0.5) * 2;
          c = [c[0] + n, c[1] + n * 0.96, c[2] + n * 0.9];
          // 水彩のしみ：絵の具がたまった濃いむらと、その縁の濃い線（にじみの輪）、明るく抜けた所
          const stn = (map.style && map.style.stain != null) ? +map.style.stain : (pal.stain || 0);
          if (stn > 0) {
            const v = vnoise(wx * 0.0065 + 31, wy * 0.0065 + 17) * 0.62 + vnoise(wx * 0.022 + 5, wy * 0.022 + 9) * 0.38;
            const kk = Math.max(0, Math.min(1, (v - 0.53) / 0.1));
            const st = kk * kk * (3 - 2 * kk);
            const ring = Math.exp(-Math.pow((v - 0.555) / 0.01, 2));
            const dark = mix(pal.deep, [0, 0, 0], 0.3);
            c = mix(c, dark, st * stn * 0.55 + ring * stn * 0.5);
            const lv = vnoise(wx * 0.011 + 71, wy * 0.011 + 3);
            const lk = Math.max(0, Math.min(1, (lv - 0.64) / 0.1));
            c = mix(c, pal.glow, lk * lk * stn * 0.45);
          }
        } else {
          c = ramp(pal.ramp, h);
          // 地面の境目を、マス目の角ばりではなく、ゆるやかに波打つ形にする（細かなざらつきも少し残す）
          const jx = (vnoise(wx * 0.11 + 13.1, wy * 0.11) - 0.5) * 1.7 + (vnoise(wx * 0.5 + 3.3, wy * 0.5) - 0.5) * 0.5 + (hash2(px + hx, py + hy, 1337) - 0.5) * 0.12;
          const jy = (vnoise(wx * 0.11, wy * 0.11 + 7.7) - 0.5) * 1.7 + (vnoise(wx * 0.5, wy * 0.5 + 5.1) - 0.5) * 0.5 + (hash2(py + hy, px + hx, 1338) - 0.5) * 0.12;
          let b = 0;
          if (B) {
            // まわり4マスの地面の色を、境目がなめらかな曲線になるように混ぜる（拡大しても階段状にならない）
            const qx = gx + jx;
            const qy = gy + jy;
            const qx0 = Math.floor(qx);
            const qy0 = Math.floor(qy);
            const cxa = Math.max(0, Math.min(gw - 1, qx0));
            const cxb = Math.max(0, Math.min(gw - 1, qx0 + 1));
            const cya = Math.max(0, Math.min(gh - 1, qy0));
            const cyb = Math.max(0, Math.min(gh - 1, qy0 + 1));
            const tx = qx - qx0;
            const ty = qy - qy0;
            const b00 = biomeAt(B, H, cya * gw + cxa, pal);
            const b10 = biomeAt(B, H, cya * gw + cxb, pal);
            const b01 = biomeAt(B, H, cyb * gw + cxa, pal);
            const b11 = biomeAt(B, H, cyb * gw + cxb, pal);
            if (b00 === b10 && b00 === b01 && b00 === b11) {
              b = b00;
              if (h < 0.82 && b && pal.biome[b]) c = mix(c, pal.biome[b], b === 4 ? 0.88 : 0.68);
            } else {
              // 種類ごとの重み（なめらかに補間）を強めてから混ぜる：境目は細い帯になり、形はマス目に沿わない曲線になる
              const ks = [b00, b10, b01, b11];
              const ws = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];
              const kinds = [];
              const wsum = [];
              for (let q = 0; q < 4; q++) {
                const j = kinds.indexOf(ks[q]);
                if (j < 0) { kinds.push(ks[q]); wsum.push(ws[q]); } else wsum[j] += ws[q];
              }
              let tot = 0;
              let best = 0;
              for (let q = 0; q < kinds.length; q++) {
                const v = wsum[q] * wsum[q];
                wsum[q] = v * v * v;
                tot += wsum[q];
                if (wsum[q] > wsum[best]) best = q;
              }
              b = kinds[best];
              if (h < 0.82) {
                const base = c;
                let r = 0; let g = 0; let bl = 0;
                for (let q = 0; q < kinds.length; q++) {
                  const k = kinds[q];
                  const cc = k && pal.biome[k] ? mix(base, pal.biome[k], k === 4 ? 0.88 : 0.68) : base;
                  const w = wsum[q] / tot;
                  r += cc[0] * w; g += cc[1] * w; bl += cc[2] * w;
                }
                c = [r, g, bl];
              }
            }
          }
          c = b === 3 ? marsh(pal, c, wx, wy, res) : texture(b, c, wx, wy);
          if (pal.paint && h < 0.7) c = paintGround(pal.paint, c, b, h, wx, wy, res);
          if (dist < 2.4 && h < 0.25) c = mix(c, pal.beach, (1 - dist / 2.4) * 0.55);
          // 手描きの水彩のような、ゆるやかな色むら＋海岸の内側をわずかに濃く
          const wc = 1 + (vnoise(wx * 0.008 + 17, wy * 0.008) - 0.5) * 0.07;
          const rimK = pal.rim || 0.06;
          const rim = dist < 9 && dist > 1.5 ? 1 - (1 - (dist - 1.5) / 7.5) * rimK : 1;
          c = [c[0] * wc * rim, c[1] * wc * rim, c[2] * wc * rim];
          if (shade) {
            const s = 1 + (-sx - sy) * 0.7071 * 9;
            const k = Math.max(0.6, Math.min(pal.shadeMax || 1.3, s));
            c = [c[0] * k, c[1] * k, c[2] * k];
          }
        }
        // 崖（地図の崖の記号）：山や丘が海に迫る海岸では、陸側に岩の帯を敷き、崖の上の縁に線を引いて、
        // そこから海へ向かう短いけば（くさび形の線）を並べる
        if (CL && h >= 0 && dist < 9) {
          const ck = Math.max(CL[i00], CL[i10], CL[i01], CL[i11]);
          if (ck > 0.05) {
            const bw = 2.2 + ck * 4.5 + (vnoise(wx * 0.05 + 3, wy * 0.05) - 0.5) * 1.8;
            if (dist < bw + 0.6) {
              const t = Math.min(1, dist / bw); // 0：海ぎわ 〜 1：崖の上
              const gl2 = Math.sqrt(sx * sx + sy * sy) || 1;
              const tx = -sy / gl2; const ty = sx / gl2; // 海岸線に沿う向き
              const u = (wx * tx + wy * ty) / 2.3 + vnoise(wx * 0.1, wy * 0.1) * 0.8;
              const fr = u - Math.floor(u);
              const a0 = Math.min(1, ck * 1.8);
              // 岩の帯（海ぎわほど暗い）
              let rc = mix(rockC, [Math.max(0, rockC[0] - 40), Math.max(0, rockC[1] - 40), Math.max(0, rockC[2] - 34)], (1 - t) * 0.6);
              c = mix(c, rc, a0 * 0.62 * (t < 1 ? 1 : 0));
              // けば：上の縁で太く、海へ向かって細くなるくさび
              const wdt = 0.07 + 0.18 * t;
              if (t < 1 && Math.abs(fr - 0.5) < wdt) c = mix(c, pal.coast, a0 * 0.5);
              // 崖の上の縁の線
              if (Math.abs(dist - bw) < 0.45) c = mix(c, pal.coast, a0 * 0.8 * (1 - Math.abs(dist - bw) / 0.45));
            }
          }
        }
        if (dist < 0.95) c = mix(c, pal.coast, Math.max(0, 1 - dist / 0.95) * 0.92);
        // 極地の氷（世界地図）：棚氷は白く、縁は青みがかった氷の崖。縁に沿って圧力の筋、ところどころ割れ目。
        // 沖には割れて浮かぶ流氷（多角形の板）が、縁から離れるほどまばらに
        if (ice) {
          const lat = Math.abs(wy / (gh * cell) - 0.5) * 2;
          // 寒い星で海氷が広がっても、陸は地面の色（雪原・針葉樹林）を見せる：陸の上の氷は地球と同じ極の近くだけ
          const edge = (h >= 0 ? Math.max(iceEdge, 0.86) : iceEdge) + (vnoise(wx * 0.009 + 5, 1.7) - 0.5) * 0.1 + (vnoise(wx * 0.035, wy * 0.05) - 0.5) * 0.045 + (vnoise(wx * 0.12, wy * 0.14) - 0.5) * 0.012;
          const t = (lat - edge) * gh * cell * 0.5; // 氷の縁からの距離（ワールド単位、内側が正）
          const iceC = pal.ice || [238, 243, 246];
          const shade = pal.iceShade || [178, 196, 210];
          if (t > -1.2) {
            let ic = mix(iceC, [255, 255, 255], 0.35 + vnoise(wx * 0.04, wy * 0.04) * 0.35);
            // 縁に沿った圧力の筋（内側ほど薄く）
            const band = Math.sin((t + (vnoise(wx * 0.02, wy * 0.02) - 0.5) * 7) * 0.85);
            if (t > 2 && t < 44 && Math.abs(band) < 0.06) ic = mix(ic, shade, 0.3 * (1 - t / 44));
            // 割れ目（クレバス）：ところどころに細く
            const cv = Math.abs(vnoise(wx * 0.045 + 3, wy * 0.09) - 0.5);
            if (cv < 0.009 && vnoise(wx * 0.01 + 7, wy * 0.01) > 0.56) ic = mix(ic, shade, 0.55);
            // 縁の氷の崖は青み、そのすぐ内側に明るい縁
            ic = mix(ic, shade, Math.max(0, 1 - t / 6) * 0.45);
            if (t > 0.5 && t < 1.7) ic = mix(ic, [255, 255, 255], 0.5 * (1 - Math.abs(t - 1.1) / 0.6));
            const a = Math.max(0, Math.min(1, (t + 1.2) / 1.2));
            c = mix(c, ic, a);
            if (Math.abs(t) < 0.9) c = mix(c, pal.coast, (1 - Math.abs(t) / 0.9) * 0.6);
          } else if (h < 0 && t > -18) {
            // 氷の縁の外の海：少し明るく、流氷が浮かぶ
            const d = -t;
            c = mix(c, pal.glow, Math.exp(-d / 4) * 0.4);
            const g = 4.2;
            const fx0 = Math.floor(wx / g); const fy0 = Math.floor(wy / g);
            let f1 = 1e9; let f2 = 1e9; let hid = 0;
            for (let dy = -1; dy <= 1; dy++) {
              for (let dx = -1; dx <= 1; dx++) {
                const cx0 = fx0 + dx; const cy0 = fy0 + dy;
                const px0 = (cx0 + 0.15 + hash2(cx0, cy0, 71) * 0.7) * g;
                const py0 = (cy0 + 0.15 + hash2(cx0, cy0, 72) * 0.7) * g;
                const dd = Math.hypot(wx - px0, (wy - py0) * 1.25);
                if (dd < f1) { f2 = f1; f1 = dd; hid = hash2(cx0, cy0, 73); } else if (dd < f2) f2 = dd;
              }
            }
            const dens = Math.exp(-d / 5.5);
            const gap = 0.35 + d * 0.12 + hid * 0.4; // 縁から離れるほど板が小さく、すき間が広い
            if (hid < dens && f2 - f1 > gap) {
              const inner = f2 - f1 - gap;
              let fc = mix(iceC, [255, 255, 255], 0.25 + hid * 0.3);
              if (inner < 0.45) fc = mix(fc, shade, 0.55 * (1 - inner / 0.45));
              c = fc;
            }
          }
        }
        if (pal.paper) {
          const n = (hash2(px + hx, py + hy, 99) - 0.5) * pal.paper * 2;
          c = [c[0] + n, c[1] + n, c[2] + n];
        }
        const o = ((py - T0) * W + px) * 4;
        // 下書きで、海岸線から6画素より近い所は、陸地マスクだけは1画素ずつ正しく求める
        // （ますの真ん中で6画素離れていれば、4つの画素とも真ん中と同じ値になる。ほぼ平らな海岸などのごくまれな例外は、
        //  手を離した後の仕上げで直る）
        let exact = false;
        if (md) {
          // 海岸線からの符号つき距離（陸が正）を1画素ぶんの幅でなめらかにする
          const sd = gm < 0.0004 ? (h > 0 ? 9 : -9) : h / gm;
          const a = 0.5 + sd * res;
          md[o] = 255; md[o + 1] = 255; md[o + 2] = 255;
          md[o + 3] = a <= 0 ? 0 : a >= 1 ? 255 : a * 255;
          exact = st > 1 && Math.abs(sd * res) < 6;
        }
        data[o] = c[0] < 0 ? 0 : c[0] > 255 ? 255 : c[0];
        data[o + 1] = c[1] < 0 ? 0 : c[1] > 255 ? 255 : c[1];
        data[o + 2] = c[2] < 0 ? 0 : c[2] > 255 ? 255 : c[2];
        data[o + 3] = 255;
        if (st > 1) {
          // 下書き：同じ色を、まわりの画素（st×st のます）にも塗る。陸地マスク（川や領域の切り抜きに使う）は、
          // 海岸線の近くだけ1画素ずつ求め、細かく描いたときと同じにする（手を離した後の仕上げでマスクが変わらないので、
          // 切り抜いた層を描き直さずに済む）
          for (let dy = 0; dy < st && py + dy < ry1; dy++) {
            for (let dx = 0; dx < st && px + dx < rx1; dx++) {
              const o2 = ((py - T0 + dy) * W + px + dx) * 4;
              if (dx || dy) { data[o2] = data[o]; data[o2 + 1] = data[o + 1]; data[o2 + 2] = data[o + 2]; data[o2 + 3] = 255; }
              if (md && (dx || dy)) { md[o2] = 255; md[o2 + 1] = 255; md[o2 + 2] = 255; md[o2 + 3] = md[o + 3]; }
            }
          }
          if (exact) {
            for (let dy = 0; dy < st && py + dy < ry1; dy++) {
              for (let dx = 0; dx < st && px + dx < rx1; dx++) md[((py + dy) * W + px + dx) * 4 + 3] = maskAlpha(px + dx, py + dy);
            }
          }
        }
      }
    }
  }

  /** マスの地面の種類（山の絵を置く配色では、山の上の雪を岩に読み替える） */
  function biomeAt(B, H, i, pal) {
    const b = B[i];
    if (b === 4 && pal.peakSnow === false && H[i] > 0.45) return 7;
    return b;
  }

  function sampleH(H, gw, gh, cell, wx, wy) {
    const x = Math.max(0, Math.min(gw - 1, Math.round(wx / cell - 0.5)));
    const y = Math.max(0, Math.min(gh - 1, Math.round(wy / cell - 0.5)));
    return H[y * gw + x];
  }
  function sampleB(B, gw, gh, cell, wx, wy) {
    const x = Math.max(0, Math.min(gw - 1, Math.round(wx / cell - 0.5)));
    const y = Math.max(0, Math.min(gh - 1, Math.round(wy / cell - 0.5)));
    return B[y * gw + x];
  }

  let stampSeq = 0;
  function sid() {
    stampSeq = (stampSeq + 1) % 1e6;
    return 's' + Date.now().toString(36) + stampSeq.toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }

  /** 地形から山・丘・森などの素材を自動で並べる */
  /**
   * 自然の素材（山・丘・木）の大きさの倍率。世界地図は小さく密に置く（参考：世界地図では山脈が小さな峰の
   * つらなり、森が小さな木の群れとして描かれる）。地図の設定で変えられる
   */
  function symbolScale(map) {
    const v = map && map.style ? +map.style.symbolScale : NaN;
    if (Number.isFinite(v) && v > 0) return Math.max(0.3, Math.min(1.6, v));
    return map && map.style && map.style.world ? 0.5 : 1;
  }

  function autoStamps(map, H, B, seed) {
    const { gw, gh, cell } = map;
    const K = symbolScale(map); // 山・丘の大きさ
    const KT = Math.pow(K, 0.62); // 木の大きさ（小さくしすぎると森が点になるので、山ほどは小さくしない）
    const W = gw * cell;
    const Hpx = gh * cell;
    const rnd = mulberry32(((seed >>> 0) || 1) + 31337);
    const out = [];
    // 川の上には木や山を置かない（川が隠れないように）
    const wet = new Uint8Array(gw * gh);
    (map.lines || []).forEach((ln) => {
      if (ln.kind !== 'river' && ln.kind !== 'stream') return;
      for (let i = 0; i + 1 < ln.points.length; i++) {
        const [ax, ay] = ln.points[i];
        const [bx, by] = ln.points[i + 1];
        const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (cell * 0.5)));
        for (let k = 0; k <= steps; k++) {
          const cx = Math.floor((ax + (bx - ax) * k / steps) / cell);
          const cy = Math.floor((ay + (by - ay) * k / steps) / cell);
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const x = cx + dx;
            const y = cy + dy;
            if (x >= 0 && y >= 0 && x < gw && y < gh) wet[y * gw + x] = 1;
          }
        }
      }
    });
    const onRiver = (x, y) => wet[Math.max(0, Math.min(gh - 1, Math.floor(y / cell))) * gw + Math.max(0, Math.min(gw - 1, Math.floor(x / cell)))] === 1;
    // 道のマス：山・丘・木で道をふさがない（道は山や森の絵の上に描くが、絵の真上を通ると読みにくい。
    // 道が山脈を越える所は、峠のように山並みが切れる）
    const roadM = new Uint8Array(gw * gh);
    (map.lines || []).forEach((ln) => {
      if (!/^(highway|road|trail)$/.test(ln.kind) || !Array.isArray(ln.points) || ln.points.length < 2) return;
      for (let i = 1; i < ln.points.length; i++) {
        gridWalk(ln.points[i - 1][0] / cell, ln.points[i - 1][1] / cell, ln.points[i][0] / cell, ln.points[i][1] / cell, (x, y) => {
          if (x >= 0 && y >= 0 && x < gw && y < gh) roadM[y * gw + x] = 1;
        });
      }
    });
    const onRoadPx = (x, y) => roadM[Math.max(0, Math.min(gh - 1, Math.floor(y / cell))) * gw + Math.max(0, Math.min(gw - 1, Math.floor(x / cell)))] === 1;
    /** 山の形（底辺 x±w、頂 y−h の三角形）が道にかかるか */
    const coversRoad = (x, y, w, h) => {
      const st = cell * 0.7;
      for (let yy = y + 1; yy >= y - h; yy -= st) {
        const half = w * Math.min(1, 1 - (y - yy) / h);
        for (let xx = x - half; xx <= x + half; xx += st) if (onRoadPx(xx, yy)) return true;
      }
      return false;
    };
    const put = (a, x, y, s) => {
      if (onRiver(x, y)) return;
      // 木・草・岩・砂丘は、根もとか上の端が道にかかる所には置かない（森の中を道が抜ける）
      if (/^(tree|reeds|bush|grass|rocks|dune)/.test(a) && (onRoadPx(x, y) || onRoadPx(x, y - 4 * s))) return;
      out.push({ id: sid(), a, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, s: Math.round(s * 100) / 100, r: 0, f: rnd() < 0.5, v: Math.floor(rnd() * 8) }); };
    // 山：高い所から順に、大きさに合わせて間隔をあけて置く（主峰ほど大きく、裾へ向かって小さく）
    const placed = [];
    const GS = 40;
    const grid = new Map();
    const near = (x, y, fn) => {
      const gx = Math.floor(x / GS);
      const gy = Math.floor(y / GS);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const list = grid.get((gx + dx) + ',' + (gy + dy));
        if (list) for (const q of list) if (fn(q)) return true;
      }
      return false;
    };
    const addPlaced = (q) => {
      const k = Math.floor(q.x / GS) + ',' + Math.floor(q.y / GS);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(q);
      placed.push(q);
    };
    const cs = 6 * Math.max(0.6, K);
    const cand = [];
    for (let y = cs; y < Hpx - 6; y += cs) {
      for (let x = cs / 2; x < W - 6; x += cs) {
        const jx = x + (rnd() - 0.5) * cs;
        const jy = y + (rnd() - 0.5) * cs;
        const h = sampleH(H, gw, gh, cell, jx, jy);
        if (h <= 0.3) continue;
        // 尾根らしさ：周りより高い所ほど山を置きやすく、谷や台地の中ほどは間をあける
        const around = (sampleH(H, gw, gh, cell, jx - 14, jy) + sampleH(H, gw, gh, cell, jx + 14, jy) + sampleH(H, gw, gh, cell, jx, jy - 14) + sampleH(H, gw, gh, cell, jx, jy + 14)) / 4;
        const ridge = h - around;
        const gap = vnoise(jx * 0.018 + 41.3, jy * 0.018 + 7.9);
        cand.push({ x: jx, y: jy, h, ridge, gap, o: h + ridge * 2 + (rnd() - 0.5) * 0.05 });
      }
    }
    cand.sort((a, b) => b.o - a.o);
    // 山脈の筋の上か（低めの所だけ調べる）：近くにもっと高い頂がある（山脈の斜面）か、まわりより十分に高く突き出ている
    // （低い山脈の頂）か。どちらでもない、なだらかな高まり（高原・台地の上）は、山の記号で埋めずに丘をまばらに置く
    // （参考：手描きの地図では山は「連なり」で描き、塊を山の記号で埋めない。麓の丘は山脈のすぐそばに沿わせる。
    // Raisz の地形記号でも高原は山とは別の描き方）
    const RC = 48 * K;
    const nearCrest = (c) => {
      if (c.h >= 0.56) return true;
      let ring = 0;
      for (let q = 0; q < 8; q++) {
        const a = q * Math.PI / 4;
        const ca = Math.cos(a) * RC; const sa = Math.sin(a) * RC;
        const far = sampleH(H, gw, gh, cell, c.x + ca, c.y + sa);
        if (far >= c.h + 0.1 || sampleH(H, gw, gh, cell, c.x + ca * 0.5, c.y + sa * 0.5) >= c.h + 0.1) return true;
        ring += far / 8;
      }
      return c.h - ring >= 0.08;
    };
    for (const c of cand) {
      const upland = c.h > 0.42 && !nearCrest(c);
      // 山は山脈の筋（地形の尾根）の上だけ。谷筋や、ところどころ（ゆるやかなノイズで決める）は空けて、連なりに切れ目を作る
      if (c.h > 0.42 && !upland) {
        if (c.h < 0.72 && (c.ridge < -0.015 || c.gap < 0.3) && rnd() < 0.6) continue;
        const t = Math.min(1, (c.h - 0.42) / 0.45);
        let sc = 0.6 + t * 0.62 + Math.max(0, c.ridge) * 1.8 + rnd() * 0.16;
        // 幅の広い山脈の内側では、峰を大きくする（高い峰は山脈の中ほど、裾へ向かって低い峰と丘）
        let mass = 0;
        for (let q = 0; q < 8; q++) {
          const a = q * Math.PI / 4;
          if (sampleH(H, gw, gh, cell, c.x + Math.cos(a) * 30 * K, c.y + Math.sin(a) * 30 * K) > 0.42) mass++;
        }
        sc *= 1 + Math.max(0, mass - 3) / 5 * 0.55;
        sc *= K;
        // 小さな島などでは、裾が海にはみ出さない大きさまで縮める
        const fits = (k) => {
          const w = 15 * k;
          const pts = [[-w, 0], [w, 0], [-w * 0.55, -w * 0.5], [w * 0.55, -w * 0.5], [0, -w * 0.9], [0, 2]];
          return pts.every(([dx, dy]) => sampleH(H, gw, gh, cell, c.x + dx, c.y + dy) > 0.03);
        };
        while (sc > 0.5 * K && !fits(sc)) sc *= 0.86;
        if (sc <= 0.5 * K && !fits(sc)) continue;
        const r = 14 * sc;
        // 横方向は重なりを少なく、縦方向（手前と奥）は少し重ねて奥行きを出す
        if (near(c.x, c.y, (q) => Math.hypot(c.x - q.x, (c.y - q.y) * 1.45) < (r + q.r) * 0.64)) continue;
        const snowy = c.h > 0.74;
        if (coversRoad(c.x, c.y, 12 * sc, (snowy ? 32 : 26) * sc)) continue;
        const a = snowy ? (rnd() < 0.55 ? 'mountain-snow' : 'mountain-tall') : (c.h > 0.62 && rnd() < 0.18 ? 'mountain-snow' : 'mountain');
        put(a, c.x, c.y, sc);
        addPlaced({ x: c.x, y: c.y, r, kind: 'm', h: c.h });
      } else if (c.h > 0.35 && c.h <= 0.42 && c.ridge > -0.01 && rnd() < 0.5) {
        // 山脈の両わきの低い峰（山並みに厚みを出す）
        const sc = (0.5 + (c.h - 0.35) * 1.6 + rnd() * 0.1) * K;
        const r = 14 * sc;
        const w = 15 * sc;
        if (![[-w, 0], [w, 0], [0, 2]].every(([dx, dy]) => sampleH(H, gw, gh, cell, c.x + dx, c.y + dy) > 0.03)) continue;
        if (near(c.x, c.y, (q) => Math.hypot(c.x - q.x, (c.y - q.y) * 1.45) < (r + q.r) * 0.62)) continue;
        // しっかりした山脈の峰（高さ0.5以上）のすぐそばだけ（低い峰どうしでつながって、山脈から遠い高原まで峰が
        // 広がったり、小さな高まりの頂のまわりが細かい峰のかたまりになったりしないように）
        if (!near(c.x, c.y, (q) => q.kind === 'm' && q.h >= 0.5 && Math.hypot(c.x - q.x, c.y - q.y) < (r + q.r) * 1.6)) continue;
        if (coversRoad(c.x, c.y, 12 * sc, 26 * sc)) continue;
        put('mountain', c.x, c.y, sc);
        addPlaced({ x: c.x, y: c.y, r, kind: 'f' });
      } else if (upland ? rnd() < 0.2 : (c.h > 0.26 && c.h <= 0.42 && rnd() < 0.17)) {
        // 裾野の丘・山脈から外れた高原の丘（まばらに）
        const sc = (0.8 + rnd() * 0.35 + (c.h > 0.42 ? 0.15 : 0)) * Math.max(0.6, K);
        if (sampleH(H, gw, gh, cell, c.x - 13 * sc, c.y) <= 0.03 || sampleH(H, gw, gh, cell, c.x + 13 * sc, c.y) <= 0.03) continue;
        const r = 12 * sc;
        if (near(c.x, c.y, (q) => Math.hypot(c.x - q.x, (c.y - q.y) * 1.5) < (r + q.r) * (q.kind === 'h' ? 1.35 : 0.72))) continue;
        if (coversRoad(c.x, c.y, 11 * sc, 9 * sc)) continue;
        put('hill', c.x, c.y, sc);
        addPlaced({ x: c.x, y: c.y, r, kind: 'h' });
      }
    }
    // 針葉樹の割合（気候しだい。北ほど多い）
    const conif = (CLIMATES[map.style && map.style.climate] || CLIMATES.temperate).conifer;
    const ts = 4.8 * KT; // 森は小さな木をぎっしり（木々がつながって森のかたまりに見えるように）
    for (let y = ts; y < Hpx - 2; y += ts * 0.85) {
      for (let x = ts / 2; x < W - 2; x += ts) {
        const jx = x + (rnd() - 0.5) * ts * 0.9;
        const jy = y + (rnd() - 0.5) * ts * 0.7;
        const h = sampleH(H, gw, gh, cell, jx, jy);
        if (h <= 0.02 || h > 0.42) continue;
        const b = B ? sampleB(B, gw, gh, cell, jx, jy) : 0;
        const lat = Math.abs(jy / Hpx - 0.5) * 2;
        if (b === 1 && rnd() < 0.86) put((map.style && map.style.world ? lat > 0.55 || rnd() < 0.55 : rnd() < conif + (0.5 - jy / Hpx) * 0.5) ? 'tree-conifer' : 'tree-round', jx, jy, (0.76 + rnd() * 0.26) * KT);
        else if (b === 5 && rnd() < 0.86) put(rnd() < 0.82 ? 'tree-jungle' : 'tree-palm', jx, jy, (0.78 + rnd() * 0.26) * KT);
        else if (b === 4) {
          // 雪原：森の続く所（雪の積もった針葉樹の森）と、まばらな木
          const fz = vnoise(jx * 0.02 + 9.1, jy * 0.02 + 3.7);
          if ((fz > 0.55 && h < 0.4 && rnd() < 0.75) || rnd() < 0.05) put('tree-snow', jx, jy, (0.84 + rnd() * 0.22) * KT);
        }
        else if (b === 2 && rnd() < 0.018) put('dune', jx, jy, (0.8 + rnd() * 0.4) * Math.max(0.7, KT));
        else if (b === 3 && rnd() < 0.2) put('reeds', jx, jy, (0.9 + rnd() * 0.2) * KT);
        else if (b === 7 && rnd() < 0.1) put('rocks', jx, jy, (0.8 + rnd() * 0.3) * KT);
        else if (b === 0) {
          // 草原：ぽつんと立つ木、草むら、茂み（まばらに）
          const u = rnd();
          if (u < 0.012) put('tree-round', jx, jy, 0.9 * KT);
          else if (u < 0.03 && h < 0.3) put('grass', jx, jy, (0.75 + rnd() * 0.3) * KT);
          else if (u < 0.036) put('bush', jx, jy, (0.8 + rnd() * 0.3) * KT);
        }
      }
    }
    // 草原の小さな林（木が数本かたまって立つ所）
    const gs = 64;
    for (let y = gs * 0.6; y < Hpx - 10; y += gs) {
      for (let x = gs * 0.5; x < W - 10; x += gs) {
        if (rnd() > 0.3) continue;
        const cx = x + (rnd() - 0.5) * gs * 0.8;
        const cy = y + (rnd() - 0.5) * gs * 0.8;
        const h = sampleH(H, gw, gh, cell, cx, cy);
        if (h <= 0.04 || h > 0.3) continue;
        if (B && sampleB(B, gw, gh, cell, cx, cy) !== 0) continue;
        if (placed.some((q) => Math.hypot(cx - q.x, cy - q.y) < q.r + 14 * KT)) continue;
        const n = 3 + Math.floor(rnd() * 5);
        const R = (6 + n * 1.3) * KT;
        for (let i = 0; i < n; i++) {
          const a = rnd() * Math.PI * 2;
          const rr = Math.sqrt(rnd()) * R;
          const tx = cx + Math.cos(a) * rr;
          const ty = cy + Math.sin(a) * rr * 0.65;
          if (sampleH(H, gw, gh, cell, tx, ty) > 0.03) put(rnd() < 0.8 ? 'tree-round' : 'bush', tx, ty, (0.8 + rnd() * 0.25) * KT);
        }
      }
    }
    // 海の飾り：沖にまばらな波の印と、船を1〜2隻
    // 極の氷（世界地図）の上には、波も船も海の生き物も置かない
    const iceLat = map.style && map.style.ice ? (map.style.iceEdge > 0 ? map.style.iceEdge : 0.86) - 0.1 : 9;
    const deepEnough = (x, y, r) => Math.abs(y / Hpx - 0.5) * 2 < iceLat && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([dx, dy]) => sampleH(H, gw, gh, cell, x + dx, y + dy) < -0.12);
    const ws = 105;
    for (let y = ws * 0.6; y < Hpx - 20; y += ws * 0.75) {
      for (let x = ws * 0.5; x < W - 30; x += ws) {
        const jx = x + (rnd() - 0.5) * ws * 0.7;
        const jy = y + (rnd() - 0.5) * ws * 0.5;
        if (jy < 70 && jx > W * 0.3 && jx < W * 0.7) continue; // 題名の帯のあたりは空ける
        if (rnd() < 0.5 && deepEnough(jx, jy, 34)) put('wave', jx, jy, 0.9 + rnd() * 0.35);
      }
    }
    let ships = 0;
    for (let i = 0; i < 60 && ships < 2; i++) {
      const x = 60 + rnd() * (W - 120);
      const y = 90 + rnd() * (Hpx - 160);
      const h = sampleH(H, gw, gh, cell, x, y);
      if (h < -0.1 && h > -0.55 && deepEnough(x, y, 22) && !out.some((q) => q.a === 'ship' && Math.hypot(q.x - x, q.y - y) < W * 0.3)) {
        put('ship', x, y, 1.1 + rnd() * 0.2);
        ships++;
      }
    }
    // 広い沖には、ときどき海の生き物（古地図の飾り）。船や陸から離れた深い所に1つだけ
    if (rnd() < 0.75) {
      const kinds = ['serpent', 'whale', 'kraken', 'serpent'];
      for (let i = 0; i < 80; i++) {
        const x = 80 + rnd() * (W - 160);
        const y = 100 + rnd() * (Hpx - 180);
        if (y < 90 && x > W * 0.3 && x < W * 0.7) continue;
        if (!deepEnough(x, y, 48) || sampleH(H, gw, gh, cell, x, y) > -0.25) continue;
        if (out.some((q) => (q.a === 'ship' && Math.hypot(q.x - x, q.y - y) < W * 0.18) || (q.a === 'wave' && Math.hypot(q.x - x, q.y - y) < 30))) continue;
        put(kinds[Math.floor(rnd() * kinds.length)], x, y, 1.3 + rnd() * 0.3);
        break;
      }
    }
    out.sort((a, b) => a.y - b.y);
    return out;
  }

  /**
   * 森の木が多すぎる地図では、まばらに抜く（現実の地図用）。木は重なって生えているので、見た目はほとんど変わらない。
   * 動きを軽く、保存を小さくするため。B は地面の種類（1 森・5 密林）、k は山や木の大きさ
   */
  const TREES = 7000;
  function thinTrees(list, gw, cell, B, seed, k) {
    const rnd = (a, b, c) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 1, 0x27d4eb2f); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
    const wood = list.filter((s) => /^tree/.test(s.a) && [1, 5].includes(B[Math.floor(s.y / cell) * gw + Math.floor(s.x / cell)]));
    if (wood.length <= TREES) return list;
    const step = 4.8 * Math.pow(k, 0.62);
    const rank = new Map(wood.map((s) => { const gx = Math.round(s.x / step); const gy = Math.round(s.y / step); return [s, ((gx + gy * 2) % 5) / 5 + rnd(Math.round(s.x * 10), Math.round(s.y * 10), seed) * 0.3]; }));
    const drop = new Set(wood.sort((p, q) => rank.get(p) - rank.get(q)).slice(TREES));
    return list.filter((s) => !drop.has(s));
  }

  // ───── 保存形式 ─────
  function bytesToB64(bytes) {
    let s = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    return typeof btoa === 'function' ? btoa(s) : Buffer.from(s, 'binary').toString('base64');
  }
  function b64ToBytes(b64) {
    const s = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }
  function encodeHeights(H) {
    const q = new Int8Array(H.length);
    for (let i = 0; i < H.length; i++) {
      // 陸と海の区別（符号）が丸めで失われないようにする
      let v = Math.round(H[i] * 127);
      if (v === 0) v = H[i] >= 0 ? 1 : -1;
      q[i] = Math.max(-127, Math.min(127, v));
    }
    return bytesToB64(new Uint8Array(q.buffer));
  }
  function decodeHeights(b64, n) {
    const bytes = b64ToBytes(b64);
    const q = new Int8Array(bytes.buffer, bytes.byteOffset, bytes.length);
    const H = new Float32Array(n);
    for (let i = 0; i < n && i < q.length; i++) H[i] = q[i] / 127;
    return H;
  }
  function encodeBiomes(B) { return bytesToB64(B); }
  function decodeBiomes(b64, n) {
    const bytes = b64ToBytes(b64);
    const B = new Uint8Array(n);
    B.set(bytes.subarray(0, n));
    return B;
  }

  const SIZES = { s: [240, 156], m: [300, 195], l: [380, 247], w: [420, 210] };

  function defaultStyle(palette) {
    return {
      palette: palette || 'parchment', hillshade: true, ripples: true, grid: 'none', gridSize: 12, gridOpacity: 0.25,
      rhumb: palette === 'teal' || palette === 'watercolor',
      kmPerCell: 4, scale: true, title: palette === 'teal' || palette === 'watercolor' ? 'plaque' : 'banner',
      frame: palette === 'teal' ? 'ornate' : 'simple', vignette: true, texture: true,
      // 海岸の効果：水彩の古地図は海岸の外の濃い影（Wonderdraft 風）、ほかは明るいにじみ（Inkarnate 風）
      coastFx: (PALETTES[palette] && PALETTES[palette].coastFx) || 'glow',
    };
  }

  function defaultLayers() {
    return { terrain: {}, stamps: {}, paths: {}, areas: {}, labels: {}, deco: {} };
  }

  /** 地図データの雛形 */
  function newMap(name, opts) {
    opts = opts || {};
    const pr = PRESETS[opts.preset || 'continent'] || PRESETS.continent;
    const size = SIZES[opts.size || pr.size || 'm'] || SIZES.m;
    // opts.grid：マス目を自分で決める（貼った地図の画像に合わせるとき。js/mapphoto.js の gridFor）
    const grid = Array.isArray(opts.grid) && opts.grid[0] > 0 && opts.grid[1] > 0 ? opts.grid : null;
    const gw = grid ? Math.round(grid[0]) : size[0];
    const gh = grid ? Math.round(grid[1]) : size[1];
    const cell = 4;
    const seed = opts.seed || Math.floor(Math.random() * 1e9);
    // opts.landMask：貼った画像から読み取った陸と海の形（js/mapshape.js）。あるときは、そこから地形を作る
    const lm = opts.landMask && opts.landMask.length === gw * gh ? opts.landMask : null;
    const H = lm ? heightsFromMask(lm, gw, gh, seed, opts)
      : generate(gw, gh, { preset: opts.preset || 'continent', seed, land: opts.land });
    const climate = pr.world ? 'world' : (CLIMATES[opts.climate] ? opts.climate : 'temperate');
    const B = opts.biome === false ? new Uint8Array(gw * gh) : autoBiome(H, gw, gh, seed, climate, opts.planet, { kmPerCell: pr.world ? (opts.circumference > 0 ? opts.circumference / gw : 40000 / gw) : 4, wind: opts.wind });
    const style = defaultStyle(opts.palette);
    if (!pr.world) style.climate = climate;
    if (pr.world) {
      // 世界地図：極地の氷・惑星の縮尺（横幅＝赤道一周。地球ならおよそ4万km）。緯度と経度の線は、はじめは出さない（「地図の設定」の「地図に重ねる線」で出す）
      style.gridOpacity = 0.35;
      const pl = opts.planet || {};
      style.ice = planetIce(pl);
      const edge = planetIceEdge(pl);
      if (edge !== 0.86) style.iceEdge = edge;
      style.kmPerCell = opts.circumference > 0 ? cellKm(opts.circumference / gw) : Math.round(40000 / gw);
      style.world = true;
    }
    const map = {
      id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: name || '新しい地図', gw, gh, cell, seed,
      height: encodeHeights(H), biome: encodeBiomes(B),
      stamps: [], lines: [], areas: [], labels: [],
      style, layers: defaultLayers(),
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    if (opts.rivers !== false && !pr.blank) map.lines = autoRivers(map, H, seed, 0, { B });
    // 町と道（国の地図）／大陸と海の仮の名前（世界地図）
    let towns = null;
    if (opts.towns && !pr.blank && !pr.world) {
      towns = autoSettlements(map, H, B, seed);
      map.lines = map.lines.concat(towns.lines);
    }
    if (opts.names && pr.world) map.labels = autoWorldLabels(map, H, seed);
    // 国（国境・国名・首都）
    let countries = null;
    if (opts.countries && !pr.blank) {
      countries = autoCountries(map, H, B, seed, { count: opts.countryCount || 0, capitals: !towns, obstacles: towns ? towns.stamps : [] });
      map.areas = countries.areas;
      map.lines = map.lines.concat(countries.borders);
      // 国名と重なるので、大陸の名前は外し、海の名前だけ残す
      map.labels = map.labels.filter((lb) => lb.style !== 'region').concat(countries.labels);
    }
    // 世界地図の町と道（首都と、陸ごとに数か所の町を、地形に沿った点線の道で結ぶ）
    let worldTowns = null;
    if (pr.world && opts.towns) {
      const avoid = (map.labels || []).map((lb) => {
        const hw = String(lb.text || '').length * (lb.size || 16) * 0.8 + 6;
        const a = (lb.rotation || 0) * Math.PI / 180;
        const ex = Math.abs(Math.cos(a)) * hw + Math.abs(Math.sin(a)) * (lb.size || 16) * 0.7;
        const ey = Math.abs(Math.sin(a)) * hw + Math.abs(Math.cos(a)) * (lb.size || 16) * 0.7;
        return { x0: lb.x - ex, x1: lb.x + ex, y0: lb.y - ey, y1: lb.y + ey };
      });
      worldTowns = autoWorldTowns(map, H, B, seed, countries ? countries.stamps.filter((st) => st.a === 'sym-capital') : [], avoid);
      map.lines = map.lines.concat(worldTowns.lines);
    }
    if (opts.stamps !== false) map.stamps = autoStamps(map, H, B, seed);
    if (countries) {
      // 国名の真下の山・丘・木はどけて、文字を読みやすく
      const boxes = countries.labels.map((lb) => {
        const hw = lb.text.length * lb.size * 0.78 + 2;
        const a = (lb.rotation || 0) * Math.PI / 180;
        const ex = Math.abs(Math.cos(a)) * hw + Math.abs(Math.sin(a)) * lb.size * 0.6;
        const ey = Math.abs(Math.sin(a)) * hw + Math.abs(Math.cos(a)) * lb.size * 0.6;
        return { x0: lb.x - ex, x1: lb.x + ex, y0: lb.y - ey, y1: lb.y + ey, a, hw, h: lb.size * 0.6, cx: lb.x, cy: lb.y };
      });
      // 素材のおおよその大きさ（横の半分・高さ）
      const SZ = { mountain: [20, 32], volcano: [17, 38], hill: [17, 14], tree: [6, 15], bush: [5, 8], grass: [5, 7], rocks: [11, 10] };
      map.stamps = map.stamps.filter((st) => {
        const kind = (/^(mountain|volcano|hill|tree|bush|grass|rocks)/.exec(st.a) || [])[1];
        if (!kind) return true;
        // 山脈を欠けさせないよう、文字の真下に根元がある絵だけをどける（木や丘は少し広めに）
        const [hw] = SZ[kind].map((v) => v * (st.s || 1) * (kind === 'mountain' || kind === 'volcano' ? 0.2 : 0.6));
        // 傾いた国名は、文字の帯（回した長方形）の中にあるかで調べる
        return !boxes.some((b) => {
          if (!b.a) return st.x + hw > b.x0 && st.x - hw < b.x1 && st.y > b.y0 - 2 && st.y - 6 * (st.s || 1) < b.y1 + 4;
          const dx = st.x - b.cx; const dy = st.y - 3 * (st.s || 1) - b.cy;
          const u = dx * Math.cos(b.a) + dy * Math.sin(b.a); const v = -dx * Math.sin(b.a) + dy * Math.cos(b.a);
          return Math.abs(u) < b.hw + hw && Math.abs(v) < b.h + 5;
        });
      });
    }
    const placed = (towns ? towns.stamps : []).concat(countries ? countries.stamps : [], worldTowns ? worldTowns.stamps : []);
    if (placed.length) {
      // 町や首都の周りの木や山はどける
      const near = (st) => placed.some((t) => Math.hypot(t.x - st.x, t.y - st.y) < 18);
      map.stamps = map.stamps.filter((st) => !near(st)).concat(placed).sort((a, b) => a.y - b.y);
    }
    // 川・山脈・大きな森の仮の名前（国の地図で、町に名前を付けるとき）
    // 世界地図でも、大陸名・海の名前に加えて、山脈・大河・大きな森に名前を付ける（参考図の「〇〇山脈」のように）
    // 方位記号の場所は先に決める（海の名前がそこを避けるように。波の印をどけるので、決めてから最後に足す）
    const cspot = opts.compass !== false ? compassSpot(map, H) : null;
    if ((towns && opts.names !== false) || (pr.world && opts.names)) map.labels = map.labels.concat(autoFeatureNames(map, seed, H, { avoid: cspot ? [{ x: cspot.x, y: cspot.y, r: 42 * cspot.s + 10 }] : [] }));
    // 名所（砦・灯台・鉱山・神殿・遺跡・洞窟・塔）。大きな土地の名前を先に置いてから、文字を避けて。まわりの木・草・丘はどける
    if (towns && opts.landmarks !== false) {
      const lm = autoLandmarks(map, H, B, seed);
      if (lm.length) {
        const near = (st) => /^(tree|bush|grass|reeds|rocks|hill|dune)/.test(st.a) && lm.some((t) => Math.hypot(t.x - st.x, (t.y - st.y) * 1.2) < 17);
        map.stamps = map.stamps.filter((st) => !near(st)).concat(lm).sort((a, b) => a.y - b.y);
      }
    }
    if (cspot) map.stamps.push(Object.assign({ id: sid(), a: 'compass', r: 0, f: false, v: 0 }, cspot));
    return map;
  }

  /**
   * 名所を置く（国の地図で町と道を置くとき）。実際にそれが建つような所に、詰め込みすぎない数だけ（地図の大きさに応じて3〜7か所）：
   * - 砦：道が峠を越える所（道のいちばん高い所）・国境を越える所・川を渡る所の、道のそばの高い側（城や砦は、道・橋・浅瀬・峠・国境を押さえる所に建つ）
   * - 灯台：港の近くの岬の先（灯台は港の入口の岬に。まわりが海に大きく開いた陸の先）
   * - 鉱山：山すその、道や町から遠すぎない所（鉱床は山脈に沿う。掘った石を運び出す）
   * - 神殿：町からも道からも遠い山の中（修道院は人里離れた山に）
   * - 遺跡・洞窟・塔：町や道から離れた所（物語の種になる場所。遺跡は密林・砂漠・森、洞窟は山すそ、塔は丘の上）
   * 返り値は置いた絵（名前つき）
   */
  function autoLandmarks(map, H, B, seed) {
    const { gw, gh, cell } = map;
    const W = gw * cell; const Hp = gh * cell; const N = gw * gh;
    const rnd = mulberry32(((seed >>> 0) || 1) + 7177);
    const name = makeNamer((seed >>> 0) + 6007, (map.labels || []).map((l) => l.text).concat((map.stamps || []).map((st) => st.name)));
    const lines = map.lines || [];
    const roads = lines.filter((ln) => /^(highway|road|trail)$/.test(ln.kind) && ln.points && ln.points.length > 1);
    const rivers = lines.filter((ln) => /^(river|stream)$/.test(ln.kind) && ln.points && ln.points.length > 1);
    const borders = lines.filter((ln) => ln.kind === 'border' && ln.points && ln.points.length > 1);
    const towns = (map.stamps || []).filter((st) => st.name);
    const mts = (map.stamps || []).filter((st) => /^(mountain|volcano)/.test(st.a));
    const hills = (map.stamps || []).filter((st) => /^hill/.test(st.a));
    if (!roads.length || !towns.length) return [];
    const span = Math.hypot(W, Hp);
    const hAt = (x, y) => sampleH(H, gw, gh, cell, x, y);
    const bAt = (x, y) => sampleB(B, gw, gh, cell, x, y);
    // 線からの距離（画素）：線をマスに打ってから、2回の走査で近似の距離
    const distTo = (ls) => {
      const D = new Float32Array(N).fill(1e6);
      ls.forEach((ln) => {
        for (let i = 1; i < ln.points.length; i++) {
          const [ax, ay] = ln.points[i - 1]; const [bx, by] = ln.points[i];
          const st = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / (cell * 0.5)));
          for (let k = 0; k <= st; k++) {
            const x = Math.floor((ax + (bx - ax) * k / st) / cell); const y = Math.floor((ay + (by - ay) * k / st) / cell);
            if (x >= 0 && y >= 0 && x < gw && y < gh) D[y * gw + x] = 0;
          }
        }
      });
      const R2 = 1.4142;
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
        const i = y * gw + x; let v = D[i];
        if (x > 0) v = Math.min(v, D[i - 1] + 1);
        if (y > 0) { v = Math.min(v, D[i - gw] + 1); if (x > 0) v = Math.min(v, D[i - gw - 1] + R2); if (x < gw - 1) v = Math.min(v, D[i - gw + 1] + R2); }
        D[i] = v;
      }
      for (let y = gh - 1; y >= 0; y--) for (let x = gw - 1; x >= 0; x--) {
        const i = y * gw + x; let v = D[i];
        if (x < gw - 1) v = Math.min(v, D[i + 1] + 1);
        if (y < gh - 1) { v = Math.min(v, D[i + gw] + 1); if (x < gw - 1) v = Math.min(v, D[i + gw + 1] + R2); if (x > 0) v = Math.min(v, D[i + gw - 1] + R2); }
        D[i] = v;
      }
      return (x, y) => D[Math.max(0, Math.min(gh - 1, Math.floor(y / cell))) * gw + Math.max(0, Math.min(gw - 1, Math.floor(x / cell)))] * cell;
    };
    const roadD = distTo(roads); const riverD = distTo(rivers);
    const townD = (x, y) => towns.reduce((m, t) => Math.min(m, Math.hypot(t.x - x, t.y - y)), Infinity);
    // 文字（国名・川・山脈・森などの名前）の字ごとの円。名所の絵と、その下に出る名前を重ねない
    const glyphs = [];
    (map.labels || []).forEach((lb) => { if (lb.text) { const r = (lb.size || 16) * 0.62 + 4; labelGlyphs(lb).forEach(([gx, gy]) => glyphs.push([gx, gy, r])); } });
    const unitL = Math.max(9, Math.min(18, W / 92)) * ((map.style && +map.style.labelScale) || 1);
    const fsL = unitL * 1.05; // 名所の名前の字の大きさ（地図の描き方と同じ）
    // 町の名前（絵の下に出る。王都・城・都市は大きい）と、山の絵の四角
    const townRects = towns.map((t) => {
      const n = Array.from(String(t.name)).length; const fs = +t.ls || unitL * (/^(sym-capital|castle|city|jcastle)$/.test(t.a) ? 1.25 : 1.05);
      const w = Math.max(n * 7 + 10, n * fs / 2 + 6);
      return [t.x - w, t.y - 20, t.x + w, t.y + Math.max(22, 6 + fs * 1.35)];
    });
    const mtRects = mts.map((m) => { const k = m.s || 1; return [m.x - 15 * k, m.y - 26 * k, m.x + 15 * k, m.y - 2]; });
    const over = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
    const hitGlyph = (r4) => glyphs.some(([gx, gy, r]) => {
      const qx = Math.max(r4[0], Math.min(gx, r4[2])); const qy = Math.max(r4[1], Math.min(gy, r4[3]));
      return (gx - qx) ** 2 + (gy - qy) ** 2 < r * r;
    });
    /**
     * 名所の絵と名前が文字にかからないか。絵は文字にかけない。名前は、下・右・左・上（地図の描き方が選ぶ向き）のどれかに
     * 出せればよい：ほかの文字にかからず、町の名前とは続けて読まれないよう1字ぶんほど離し、山の絵の上にも出さない（読みにくい）
     */
    const hitText = (x, y) => {
      if (hitGlyph([x - 15, y - 28, x + 15, y + 4])) return true;
      const w = 7 * fsL; const hh = fsL * 0.62; // 名前は7字ほど
      const spots = [[x, y + 4 + fsL * 0.75, 'c'], [x + 16, y - 8, 'l'], [x - 16, y - 8, 'r'], [x, y - 28 - fsL * 0.7, 'c']];
      return !spots.some(([ax, ay, al]) => {
        const x0 = al === 'c' ? ax - w / 2 : al === 'l' ? ax : ax - w;
        const lab = [x0, ay - hh, x0 + w, ay + hh];
        if (lab[0] < 6 || lab[2] > W - 6 || lab[1] < 6 || lab[3] > Hp - 6) return false;
        if (hitGlyph(lab)) return false;
        const wide = [lab[0] - fsL * 0.9, lab[1] - fsL * 0.45, lab[2] + fsL * 0.9, lab[3] + fsL * 0.45]; // 地図の名前配置と同じ近さ
        if (townRects.some((r) => over(wide, r))) return false;
        return !mtRects.some((r) => over(lab, r));
      });
    };
    const out = [];
    const gap = Math.max(96, span * 0.09);
    // 人里離れた所（遺跡・神殿・洞窟・塔）：町からこれより遠く。その中でも遠い所ほどよい
    const far0 = Math.max(110, span * 0.08);
    /** 名所を置ける所か：陸の上（海・湖・川・道の上でなく）・地図の縁と題名から離れ・町・山の絵・ほかの名所・国名と重ならない */
    const ok = (x, y, o) => {
      if (x < 40 || x > W - 40 || y < 84 || y > Hp - 44) return false;
      if (hAt(x, y) <= 0.03 || (o.up !== false && hAt(x, y - 12) <= 0.02)) return false;
      if (o.foot !== false && (hAt(x - 10, y) <= 0.02 || hAt(x + 10, y) <= 0.02 || hAt(x, y + 8) <= 0.02)) return false; // 絵の足もとも陸に
      if (riverD(x, y) < (o.river != null ? o.river : 10)) return false;
      if (roadD(x, y) < (o.road != null ? o.road : 10)) return false;
      if (towns.some((t) => Math.hypot(t.x - x, t.y - y) < (o.town || 70))) return false;
      if (mts.some((m) => Math.hypot(m.x - x, (m.y - y) * 1.3) < 18 * (m.s || 1))) return false; // 山の絵の上には置かない
      if (out.some((p) => Math.hypot(p.x - x, p.y - y) < gap)) return false; // 名所どうしは離して（一か所に固めない）
      if (hitText(x, y)) return false;
      return true;
    };
    const put = (a, x, y, text, nv) => {
      out.push({ id: sid(), a, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, s: 1, r: 0, f: false, v: Math.floor(rnd() * (nv || 1)), name: text, entryId: '', note: '' });
      return true;
    };
    // 砦の候補：峠・国境・川を渡る所（道の上の点と、その道の向き）
    const fortCands = () => {
      const list = [];
      roads.forEach((ln) => {
        const P = ln.points; const S = [];
        for (let i = 1; i < P.length; i++) {
          const [ax, ay] = P[i - 1]; const [bx, by] = P[i]; const L = Math.hypot(bx - ax, by - ay) || 1; const n = Math.max(1, Math.ceil(L / 6));
          for (let k = 0; k < n; k++) { const x = ax + (bx - ax) * k / n; const y = ay + (by - ay) * k / n; S.push([x, y, hAt(x, y), (bx - ax) / L, (by - ay) / L]); }
        }
        // 峠：前後 70 画素ほどの中で道のいちばん高い所で、前にも後ろにも下っている所
        for (let i = 0; i < S.length; i++) {
          const hh = S[i][2];
          if (hh < 0.34) continue;
          let top = true; let dA = 0; let dB = 0;
          for (let j = Math.max(0, i - 12); j <= Math.min(S.length - 1, i + 12); j++) {
            if (S[j][2] > hh) { top = false; break; }
            if (j < i) dA = Math.max(dA, hh - S[j][2]); else if (j > i) dB = Math.max(dB, hh - S[j][2]);
          }
          if (top && Math.min(dA, dB) >= 0.04) list.push({ x: S[i][0], y: S[i][1], dx: S[i][3], dy: S[i][4], sc: 1.2 + hh + Math.min(dA, dB) * 2, why: 'pass' });
        }
      });
      const segX = (a, b, c, d) => {
        const rx = b[0] - a[0]; const ry = b[1] - a[1]; const sx = d[0] - c[0]; const sy = d[1] - c[1];
        const den = rx * sy - ry * sx;
        if (Math.abs(den) < 1e-9) return null;
        const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den; const u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
        return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [a[0] + rx * t, a[1] + ry * t] : null;
      };
      const cross = (ls, others, why, sc) => ls.forEach((la) => {
        for (let i = 1; i < la.points.length; i++) {
          const a = la.points[i - 1]; const b = la.points[i]; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          others.forEach((lb) => { for (let j = 1; j < lb.points.length; j++) { const q = segX(a, b, lb.points[j - 1], lb.points[j]); if (q) list.push({ x: q[0], y: q[1], dx: (b[0] - a[0]) / L, dy: (b[1] - a[1]) / L, sc, why }); } });
        }
      });
      cross(roads, borders, 'border', 1.6);
      cross(roads.filter((ln) => ln.kind !== 'trail'), rivers.filter((ln) => ln.kind === 'river'), 'river', 1.0);
      return list.map((c) => Object.assign(c, { sc: c.sc + rnd() * 0.3 })).sort((p, q) => q.sc - p.sc);
    };
    let forts = null;
    const tryFort = () => {
      if (!forts) forts = fortCands();
      for (const c of forts) {
        if (out.some((p) => p.a === 'fort' && Math.hypot(p.x - c.x, p.y - c.y) < span * 0.2)) continue;
        // 道のそばの、高い側に（見張りやすく攻めにくい）
        const nx = -c.dy; const ny = c.dx;
        const sides = [18, -18, 26, -26].map((d) => [c.x + nx * d, c.y + ny * d + 6]).sort((p, q) => hAt(q[0], q[1]) - hAt(p[0], p[1]));
        for (const [x, y] of sides) if (ok(x, y, { road: 7, river: 7, town: 64 })) return put('fort', x, y, name() + '砦', 2);
      }
      return false;
    };
    const tryLighthouse = () => {
      const ports = towns.filter((t) => t.a === 'port');
      if (!ports.length) return false;
      let best = null;
      ports.forEach((port) => {
        const R = 130;
        const gx0 = Math.max(2, Math.floor((port.x - R) / cell)); const gx1 = Math.min(gw - 3, Math.ceil((port.x + R) / cell));
        const gy0 = Math.max(2, Math.floor((port.y - R) / cell)); const gy1 = Math.min(gh - 3, Math.ceil((port.y + R) / cell));
        for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
          const i = gy * gw + gx;
          if (H[i] <= 0.03) continue;
          // 岸のマス（2マス以内に海）だけ
          let shore = false;
          for (let dy = -2; dy <= 2 && !shore; dy++) for (let dx = -2; dx <= 2 && !shore; dx++) if (H[i + dy * gw + dx] <= 0) shore = true;
          if (!shore) continue;
          const x = (gx + 0.5) * cell; const y = (gy + 0.5) * cell;
          const r = Math.hypot(x - port.x, y - port.y);
          if (r < 30 || r > R) continue;
          // 岬の先ほどよい：まわりが海に大きく開いている。なければ港の入口のそば（港のすぐ近くの岸）に
          let sea = 0; let tot = 0;
          for (let j = 0; j < 24; j++) {
            const aa = j * Math.PI / 12;
            for (const rr of [10, 18, 28]) { tot++; if (hAt(x + Math.cos(aa) * rr, y + Math.sin(aa) * rr) <= 0) sea++; }
          }
          const f = sea / tot;
          if (f < (r <= 60 ? 0.36 : 0.45)) continue;
          const sc = f - Math.abs(r - 64) * 0.002;
          if (best && sc <= best.sc) continue;
          if (!ok(x, y, { foot: false, up: false, road: 6, river: 8, town: 34 })) continue;
          best = { x, y, sc };
        }
      });
      return best ? put('lighthouse', best.x, best.y, name() + '岬灯台', 1) : false;
    };
    // 山すその所（山の絵のまわり）
    const footSpots = (src) => {
      const list = [];
      src.forEach((m) => {
        const r0 = 20 * (m.s || 1);
        for (let k = 0; k < 10; k++) for (const rr of [1.15, 1.5, 1.9]) {
          const a = k * Math.PI / 5 + rnd() * 0.3;
          list.push([m.x + Math.cos(a) * r0 * rr, m.y + Math.sin(a) * r0 * rr * 0.7 + 4]);
        }
      });
      return list;
    };
    const tryMine = () => {
      if (mts.length < 4) return false;
      let best = null;
      footSpots(mts).forEach(([x, y]) => {
        const hh = hAt(x, y);
        if (hh < 0.3 || hh > 0.56) return;
        const rd = roadD(x, y);
        if (rd > 90 && townD(x, y) > 170) return; // 道か町から遠すぎない
        if (!ok(x, y, { road: 12, town: 64 })) return;
        const nm = mts.filter((q) => Math.hypot(q.x - x, q.y - y) < 80).length; // 山の多い所ほど
        const sc = Math.min(nm, 8) * 0.12 - rd * 0.003 + rnd() * 0.2;
        if (!best || sc > best.sc) best = { x, y, sc };
      });
      return best ? put('mine', best.x, best.y, name() + '鉱山', 3) : false;
    };
    // 地図を粗くなめて、条件に合う所を点数の高い順に
    const scan = (fn) => {
      const list = [];
      for (let gy = 4; gy < gh - 4; gy += 3) for (let gx = 4; gx < gw - 4; gx += 3) {
        const x = (gx + 0.5 + (rnd() - 0.5) * 2) * cell; const y = (gy + 0.5 + (rnd() - 0.5) * 2) * cell;
        const sc = fn(x, y);
        if (sc != null) list.push({ x, y, sc });
      }
      return list.sort((p, q) => q.sc - p.sc);
    };
    const tryTemple = () => {
      const td0 = far0 * 1.3;
      const c = scan((x, y) => {
        const hh = hAt(x, y);
        if (hh < 0.38 || hh > 0.72) return null; // 山の中や高原
        const td = townD(x, y); const rd = roadD(x, y);
        if (td < td0 || rd < 40) return null;
        return hh + Math.min(td / span, 0.5) + rnd() * 0.15;
      }).find((q) => ok(q.x, q.y, { road: 40, town: td0 }));
      return c ? put('temple', c.x, c.y, name() + '神殿', 1) : false;
    };
    const tryRuins = () => {
      const td0 = far0;
      const c = scan((x, y) => {
        const hh = hAt(x, y);
        if (hh <= 0.04 || hh > 0.42) return null;
        const b = bAt(x, y);
        if (b === 3 || b === 4 || b === 7) return null; // 湿原・雪原・岩場は避ける
        const td = townD(x, y); const rd = roadD(x, y);
        if (td < td0 || rd < 45) return null;
        if (out.some((p) => p.a === 'ruins' && Math.hypot(p.x - x, p.y - y) < span * 0.25)) return null;
        return (b === 5 || b === 2 ? 0.4 : b === 1 ? 0.3 : 0.1) + Math.min(td / span, 0.4) + rnd() * 0.25;
      }).find((q) => ok(q.x, q.y, { road: 45, river: 14, town: td0 }));
      return c ? put('ruins', c.x, c.y, name() + '遺跡', 3) : false;
    };
    const tryCave = () => {
      const src = mts.concat(hills);
      if (src.length < 4) return false;
      const td0 = far0;
      let best = null;
      footSpots(src).forEach(([x, y]) => {
        const hh = hAt(x, y);
        if (hh < 0.28 || hh > 0.5) return;
        const td = townD(x, y); const rd = roadD(x, y);
        if (td < td0 || rd < 30) return;
        if (!ok(x, y, { road: 30, town: td0 })) return;
        const sc = Math.min(td / span, 0.4) + rd * 0.002 + rnd() * 0.25;
        if (!best || sc > best.sc) best = { x, y, sc };
      });
      return best ? put('cave', best.x, best.y, name() + '洞窟', 1) : false;
    };
    const tryTower = () => {
      const td0 = far0;
      const c = scan((x, y) => {
        const hh = hAt(x, y);
        if (hh < 0.26 || hh > 0.46) return null;
        // 丘の上（まわりより高い所）
        for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (hAt(x + Math.cos(a) * 16, y + Math.sin(a) * 16) > hh) return null; }
        const td = townD(x, y); const rd = roadD(x, y);
        if (td < td0 || rd < 25) return null;
        return hh + Math.min(td / span, 0.4) + rnd() * 0.2;
      }).find((q) => ok(q.x, q.y, { road: 25, town: td0 }));
      return c ? put('tower', c.x, c.y, name() + 'の塔', 2) : false;
    };
    // 大事なものから。地図の大きさに応じた数まで（混みすぎない）
    const cap = gw <= 240 ? 3 : gw <= 300 ? 5 : 7;
    const plan = [tryFort, tryLighthouse, tryMine, tryRuins, tryTemple, tryFort, tryCave, tryRuins, tryTower];
    for (const f of plan) {
      if (out.length >= cap) break;
      f();
    }
    return out;
  }

  /**
   * 方位記号の置き場所：手描きの世界地図のように、広く開けた海の中に大きめに（方位線はここから放射状に引かれる）。
   * 題名の帯・海の名前・船や海の生き物・極地の氷を避ける。よい所がなければ右上の隅に小さく
   */
  function compassSpot(map, H, busy) {
    const { gw, gh, cell } = map;
    const W = gw * cell; const Hp = gh * cell;
    const CD = coastDistance(H, gw, gh);
    const world = !!(map.style && map.style.world);
    const avoid = (map.labels || []).map((lb) => {
      const n = Array.from(String(lb.text || '')).length; const sz = lb.size || 16;
      // 字の間を広げた名前（森・砂漠など）は、そのぶん長い
      const half = lb.spacing != null ? (n * sz + Math.max(0, n - 1) * sz * (+lb.spacing || 0)) / 2 : 0;
      return { x: lb.x, y: lb.y, r: Math.max(n * sz * 0.7, half) + 40 };
    })
      .concat((map.stamps || []).filter((st) => /^(ship|serpent|kraken|whale|sea-rock|whirlpool)$/.test(st.a)).map((st) => ({ x: st.x, y: st.y, r: 50 })));
    let best = null;
    for (let y = 6; y < gh - 6; y += 2) {
      for (let x = 6; x < gw - 6; x += 2) {
        const k = y * gw + x;
        if (H[k] > 0) continue;
        const px = (x + 0.5) * cell; const py = (y + 0.5) * cell;
        if (py < 92 && px > W * 0.28 && px < W * 0.72) continue; // 題名の帯
        if (world && Math.abs(py / Hp - 0.5) * 2 > 0.62) continue; // 極地の氷の近く
        const room = Math.min(CD[k], 16) * cell; // まわりの開けた海の広さ
        const rad = Math.min(room * 0.8, 58);
        if (rad < 30) continue;
        const edge = Math.min(px, W - px, py, Hp - py);
        if (edge < rad + 60) continue; // 地図の縁にくっつけない（海の中に浮かべる）
        if (px < 300 && py > Hp - 90) continue; // 左下の縮尺
        if (avoid.some((q) => Math.hypot(q.x - px, q.y - py) < q.r + rad * 0.6)) continue;
        if (busy && busy(px, py, rad)) continue;
        // 開けた所ほどよい。地図の中央より、左右の海に寄せる（中央は大陸や題名のじゃまになりやすい）
        const side = Math.abs(px / W - 0.5) * 2;
        const sc = rad + side * 5 - Math.abs(py / Hp - 0.5) * 6;
        if (!best || sc > best.sc) best = { x: px, y: py, rad, sc };
      }
    }
    if (!best) return { x: W - 56, y: 68, s: 1 };
    // 方位記号にかかる波の印はどける
    const rr = best.rad * 1.15;
    map.stamps = (map.stamps || []).filter((st) => !(st.a === 'wave' && Math.hypot(st.x - best.x, st.y - best.y) < rr + 14));
    return { x: Math.round(best.x), y: Math.round(best.y), s: Math.round(Math.max(1, Math.min(1.7, best.rad / 36)) * 100) / 100 };
  }

  /**
   * 川・湖・山脈・森に仮の名前を付ける（地図の文字として）。
   * 川は川の上側に触れずに沿わせ（曲がりはゆるい弧で、南北に流れる所は縦書きで川の横に。長い川はくり返す）、
   * 湖は湖の中に湖の長い向きで、山の連なりは連なりの向きに、大きな森は真ん中の小さな空き地に。
   * ほかの文字（傾いた国名は文字の形どおり）・町の絵と名前と重ならない所だけに置き、森の文字の真下の木はどけて空き地にする。
   */
  // 森・砂漠などの面の名前：字の間の上限（字の大きさの何倍まで。作法の上限は字の高さの4倍）と、名前を付ける面の小ささの下限（マス）
  const AREA_SP = 2.2;
  const AREA_MIN = 300;
  // 文字の種類ごとの字の間（字の大きさの何倍。地図の描き方の初めの値と同じ）
  const LABEL_SPACING = { region: 0.55, area: 0.4, sea: 0.7, range: 0.35, river: 0.2, city: 0.08, place: 0.05, title: 0.15 };
  /** 置いた文字の、字ごとの真ん中の点（地図の描き方と同じ：真ん中の字が基準、弧は文字の長さで curve 度曲がる） */
  function labelGlyphs(lb) {
    const s = lb.size || 16; const n = Array.from(String(lb.text || '')).length;
    const sp = (lb.spacing != null && Number.isFinite(+lb.spacing) ? +lb.spacing : LABEL_SPACING[lb.style] != null ? LABEL_SPACING[lb.style] : 0.3) * s;
    const w = n * s + Math.max(0, n - 1) * sp;
    const a = (+lb.rotation || 0) * Math.PI / 180; const ca = Math.cos(a); const sa = Math.sin(a);
    const cv = (+lb.curve || 0) * Math.PI / 180; const k = Math.sign(cv); const R = cv ? w / Math.abs(cv) : 0;
    const pts = [];
    for (let j = 0; j < n; j++) {
      const u = j * (s + sp) + s / 2 - w / 2;
      let lx = u; let ly = 0;
      if (lb.vertical) { lx = cv ? -k * R * (1 - Math.cos(u / R)) : 0; ly = cv ? R * Math.sin(u / R) : u; }
      else if (cv) { lx = R * Math.sin(u / R); ly = k * R * (1 - Math.cos(u / R)); }
      pts.push([lb.x + lx * ca - ly * sa, lb.y + lx * sa + ly * ca]);
    }
    return pts;
  }
  function autoFeatureNames(map, seed, H, extra) {
    // 町・国・海の名前と同じ名前は付けない（遠くの町と同じ名前の森などは、まぎらわしい）
    const name = makeNamer((seed >>> 0) + 4243, (map.labels || []).map((l) => l.text).concat((map.stamps || []).map((st) => st.name)));
    const out = [];
    const real = extra && extra.real; // { max }：線がもう名前（name）を持っている地図。川の名前だけを max 個まで
    const world = !!(map.style && map.style.world);
    const K = symbolScale(map);
    const W = map.gw * map.cell;
    const Hh = map.gh * map.cell;
    // すでにある文字（国名・海の名前など）は、文字の形どおりの「回した四角」で避ける
    // （外接の四角で避けると、傾いた国名のまわりが広く使えなくなる）。弧の文字はふくらみの分も
    const SPACING = LABEL_SPACING;
    const obbs = (map.labels || []).filter((lb) => lb && lb.text).map((lb) => {
      const sz = lb.size || 16;
      const n = Array.from(String(lb.text)).length;
      const sp = (lb.spacing != null && Number.isFinite(+lb.spacing) ? +lb.spacing : SPACING[lb.style] != null ? SPACING[lb.style] : 0.3) * sz;
      const len = n * sz + Math.max(0, n - 1) * sp;
      let thick = sz * 1.25;
      let off = 0;
      const c = Math.min(Math.PI, Math.abs((+lb.curve || 0) * Math.PI / 180));
      if (c) { const sag = (len / c) * (1 - Math.cos(c / 2)); thick += sag; off = Math.sign(+lb.curve) * sag / 2; }
      const a = (+lb.rotation || 0) * Math.PI / 180;
      const ca = Math.cos(a); const sa = Math.sin(a);
      const v = !!lb.vertical; // 縦書きは字の列が縦
      // 弧のふくらみの分、四角の真ん中をずらす（横書きは字の下へ、縦書きは字の左へ。地図の描き方と同じ）
      const ox = v ? -off : 0; const oy = v ? 0 : off;
      return { cx: lb.x + ox * ca - oy * sa, cy: lb.y + ox * sa + oy * ca, hw: (v ? thick : len) / 2 + 4, hh: (v ? len : thick) / 2 + 3, ca, sa, sz, big: lb.style === 'region' || lb.style === 'sea' || sz >= 18 };
    });
    // 国名・海の名前など大きな文字（森や砂漠の名前を、その見出しのようにすぐ下や上に付けないため）
    const bigObbs = obbs.filter((o) => o.big);
    const rects = []; // 町の名前と、ここで置いた山脈・森の名前（軸にそろった四角）
    const circles = []; // ここで置いた川の名前（字ごとの円）
    ((extra && extra.avoid) || []).forEach((c) => circles.push(c)); // 方位記号など、先に場所を決めた物
    // 町の絵と名前（名前は絵の下に出る）も避ける。絵の高さは種類ごとに（城や塔は高い）。
    // 名前の字の大きさは地図の描き方と同じ（地図の幅に合わせた大きさ。王都・城・都市は大きく太い）
    const TOP = { castle: 27, jcastle: 29, tower: 29, city: 23, town: 18, fort: 19, temple: 19, port: 13, village: 10, jvillage: 11 };
    const unitL = Math.max(9, Math.min(18, W / 92)) * ((map.style && +map.style.labelScale) || 1);
    (map.stamps || []).filter((st) => st.name).forEach((st) => {
      const fs = +st.ls || unitL * (/^(sym-capital|castle|city|jcastle)$/.test(st.a) ? 1.25 : 1.05);
      const w = Math.max(Array.from(st.name).length * 7 + 10, Array.from(st.name).length * fs / 2 + 6);
      const top = (TOP[st.a] || 18) * (st.s || 1) + 2;
      rects.push({ x0: st.x - w, x1: st.x + w, y0: st.y - top, y1: st.y + Math.max(22, 6 + fs * 1.35) });
    });
    const boxOf = (x, y, text, size, rot) => {
      const hw = text.length * size * 0.62 + 4;
      const hh = size * 0.75;
      const a = (rot || 0) * Math.PI / 180;
      const ex = Math.abs(Math.cos(a)) * hw + Math.abs(Math.sin(a)) * hh;
      const ey = Math.abs(Math.sin(a)) * hw + Math.abs(Math.cos(a)) * hh;
      return { x0: x - ex, x1: x + ex, y0: y - ey, y1: y + ey };
    };
    /** 軸にそろった四角と回した四角が重なるか（分離軸） */
    const rectHitsObb = (b, o) => {
      const bw = (b.x1 - b.x0) / 2; const bh = (b.y1 - b.y0) / 2;
      const dx = o.cx - (b.x0 + b.x1) / 2; const dy = o.cy - (b.y0 + b.y1) / 2;
      const ac = Math.abs(o.ca); const as = Math.abs(o.sa);
      if (Math.abs(dx) > bw + ac * o.hw + as * o.hh || Math.abs(dy) > bh + as * o.hw + ac * o.hh) return false;
      if (Math.abs(dx * o.ca + dy * o.sa) > o.hw + ac * bw + as * bh) return false;
      if (Math.abs(-dx * o.sa + dy * o.ca) > o.hh + as * bw + ac * bh) return false;
      return true;
    };
    const circleHitsRect = (x, y, r, b) => { const qx = Math.max(b.x0, Math.min(x, b.x1)); const qy = Math.max(b.y0, Math.min(y, b.y1)); return (x - qx) ** 2 + (y - qy) ** 2 < r * r; };
    const circleHitsObb = (x, y, r, o) => {
      const dx = x - o.cx; const dy = y - o.cy;
      const u = dx * o.ca + dy * o.sa; const v = -dx * o.sa + dy * o.ca;
      const qu = Math.max(-o.hw, Math.min(u, o.hw)); const qv = Math.max(-o.hh, Math.min(v, o.hh));
      return (u - qu) ** 2 + (v - qv) ** 2 < r * r;
    };
    const eg = real && real.edge > 0 ? real.edge : 24; const et = real && real.edge > 0 ? real.edge : 60; // 縁の余白（上は題名の帯の分）。拡大した紙では、縁は地図の端ではない
    const free = (b) => b.x0 > eg && b.y0 > et && b.x1 < W - eg && b.y1 < Hh - eg
      && !rects.some((o) => b.x0 < o.x1 && b.x1 > o.x0 && b.y0 < o.y1 && b.y1 > o.y0)
      && !obbs.some((o) => rectHitsObb(b, o))
      && !circles.some((c) => circleHitsRect(c.x, c.y, c.r, b));
    /** 字ごとの円（半径 r）が、地図の縁の内側で、ほかの文字と重ならないか */
    const freePts = (pts, r) => pts.every(([x, y]) => x - r > eg && y - r > et && x + r < W - eg && y + r < Hh - eg)
      && !pts.some(([x, y]) => rects.some((b) => circleHitsRect(x, y, r, b)) || obbs.some((o) => circleHitsObb(x, y, r, o))
        || circles.some((c) => (c.x - x) ** 2 + (c.y - y) ** 2 < (c.r + r) ** 2));
    // 山脈・森の名前は陸の上に収める（文字の両端と真ん中が陸）
    const onLand = (x, y, text, size, rot) => {
      if (!H) return true;
      const hw = text.length * size * 0.55;
      const a = (rot || 0) * Math.PI / 180;
      return [-1, 0, 1].every((k) => sampleH(H, map.gw, map.gh, map.cell, x + Math.cos(a) * hw * k, y + Math.sin(a) * hw * k) > 0.01);
    };
    const put = (x, y, text, style, size, rot) => {
      const b = boxOf(x, y, text, size, rot);
      if (!free(b)) return null;
      if (style === 'range' && !onLand(x, y, text, size, rot)) return null;
      rects.push(b);
      const lb = { id: sid(), x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, text, style, size, rotation: Math.round(rot || 0), vertical: false, curve: 0, gen: 'feature' };
      out.push(lb);
      return b;
    };
    const readable = (deg) => { let d = deg; while (d > 90) d -= 180; while (d < -90) d += 180; return d; };
    // 川：長い順に3本まで。地名の置き方の作法（UN の地名の標準化の教材・英国陸地測量部の手引き・Imhof）に合わせて、
    //  ・川の上側に、川に触れない距離で、川に沿わせる（曲がっている所では、川の曲がりをまねたゆるい弧に）
    //  ・川が縦に流れる所・急に曲がる所は避け、文字は読める向きに（流れの向きより読む向きが大事。90度以上は回さない）
    //  ・とても長い川は、字の間を広げるのではなく、上流と下流で名前をくり返す
    //  ・文字が川の線（ほかの川も）・海や湖・山の絵に重ならない（道とも、できれば重ねない）
    const lineGrid = (lines, halfW) => {
      const G = 16;
      const grid = new Map();
      lines.forEach((ln) => {
        const P = ln.points;
        const C = [0];
        for (let i = 1; i < P.length; i++) C.push(C[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
        const hwOf = halfW(ln, C[C.length - 1] || 1);
        for (let i = 0; i + 1 < P.length; i++) {
          const a = P[i]; const b = P[i + 1];
          const hw = hwOf((C[i] + C[i + 1]) / 2 / (C[C.length - 1] || 1));
          const gx0 = Math.floor(Math.min(a[0], b[0]) / G); const gx1 = Math.floor(Math.max(a[0], b[0]) / G);
          const gy0 = Math.floor(Math.min(a[1], b[1]) / G); const gy1 = Math.floor(Math.max(a[1], b[1]) / G);
          for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
            const key = gx * 100003 + gy;
            if (!grid.has(key)) grid.set(key, []);
            grid.get(key).push([a[0], a[1], b[0], b[1], hw]);
          }
        }
      });
      /** 点から線の縁までのいちばん近い距離（r より遠ければ r） */
      return (x, y, r) => {
        let best = r;
        for (let gy = Math.floor((y - r) / G); gy <= Math.floor((y + r) / G); gy++) for (let gx = Math.floor((x - r) / G); gx <= Math.floor((x + r) / G); gx++) {
          const list = grid.get(gx * 100003 + gy);
          if (!list) continue;
          for (const [ax, ay, bx, by, hw] of list) {
            const dx = bx - ax; const dy = by - ay; const L2 = dx * dx + dy * dy;
            const f = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0;
            const d = Math.hypot(ax + dx * f - x, ay + dy * f - y) - hw;
            if (d < best) best = d;
          }
        }
        return best;
      };
    };
    const riverLines = (map.lines || []).filter((ln) => (ln.kind === 'river' || ln.kind === 'stream') && ln.points && ln.points.length > 1);
    /** 川の線の太さの半分（地図の描き方と同じ：源の細さ〜河口の太さに、合流で太くなる。縁取りの分も足す） */
    const riverHalfW = (ln, L) => {
      const w = ln.w || 1;
      const mn = (ln.kind === 'river' ? 0.7 : 0.5) * w;
      const mx = (ln.kind === 'river' ? 3.2 : 1.4) * w;
      const t0 = Math.max(0, Math.min(0.9, +ln.t0 || 0));
      const tr = riverRange(ln.tr);
      const prof = Array.isArray(ln.jn) ? riverProfile(ln.jn, t0, Math.min(0.12, 14 / L) * (tr[1] - tr[0])) : null;
      return (f) => {
        const g = tr[0] + (tr[1] - tr[0]) * f;
        const t = prof ? prof(g) : t0 + (1 - t0) * g;
        return (mn + (mx - mn) * t + 0.9) / 2;
      };
    };
    const riverGap = lineGrid(riverLines, riverHalfW);
    // 道・国境・城壁の線にも、できれば重ねない（文字が線で切られて読みにくくならないよう）
    const roadGap = lineGrid((map.lines || []).filter((ln) => /^(highway|road|trail|rail|border|wall)$/.test(ln.kind) && ln.points && ln.points.length > 1), () => () => 1.5);
    const bigStamps = (map.stamps || []).filter((st) => /^(mountain|volcano|hill)/.test(st.a));
    const onBigStamp = (x, y, pad) => bigStamps.some((q) => {
      const s = q.s || 1;
      return x > q.x - 15 * s - pad && x < q.x + 15 * s + pad && y > q.y - 30 * s - pad && y < q.y + 4 + pad;
    });
    const rivers = riverLines.filter((ln) => ln.kind === 'river' && ln.points.length > 6).map((ln) => {
      const C = [0];
      for (let i = 1; i < ln.points.length; i++) C.push(C[i - 1] + Math.hypot(ln.points[i][0] - ln.points[i - 1][0], ln.points[i][1] - ln.points[i - 1][1]));
      const L = C[C.length - 1];
      return { ln, C, L, hw: riverHalfW(ln, L || 1) };
    }).filter((r) => (real ? r.ln.name && r.L > 60 : r.L > 110)).sort((a, b) => b.L - a.L).slice(0, real ? 60 : 6);
    const rsize = world ? 12 : 11;
    const pitch = rsize * 1.2; // 川の名前の字の送り（字の大きさ＋字間 0.2）
    /** 川の上の、源からの長さ s の点 */
    const atS = (r, s) => {
      const P = r.ln.points; const C = r.C;
      const t = Math.max(0, Math.min(r.L, s));
      let lo = 1; let hi = C.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (C[mid] < t) lo = mid + 1; else hi = mid; }
      const i = lo;
      const seg = C[i] - C[i - 1] || 1;
      const f = (t - C[i - 1]) / seg;
      return [P[i - 1][0] + (P[i][0] - P[i - 1][0]) * f, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * f];
    };
    /** 蛇行をならした流れの点：源からの長さ s の前後 win の平均 */
    const smoothAt = (r, s, win) => {
      let x = 0; let y = 0; let k = 0;
      for (let u = -win; u <= win + 1e-6; u += Math.max(1.5, win / 8)) { const q = atS(r, s + u); x += q[0]; y += q[1]; k++; }
      return [x / k, y / k];
    };
    /**
     * 源からの長さ sc を真ん中にした文字の向き（ラジアン）と、川の曲がり（文字の長さの間に向きが変わる角。＋は上にふくらむ）。
     * 曲がりの多い川では、細かな蛇行をならした流れの線で向きと弧を決める（Esri の「河川配置」と同じ考え）
     */
    const shapeAt = (r, sc, Lt) => {
      if (sc - Lt / 2 < 4 || sc + Lt / 2 > r.L - 4) return null;
      const win = Lt / 4;
      let A = smoothAt(r, sc - Lt / 2, win); let B = smoothAt(r, sc + Lt / 2, win);
      const M = smoothAt(r, sc, win);
      if (B[0] < A[0]) [A, B] = [B, A]; // 読む向き（左から右）にそろえる
      const rot = Math.atan2(B[1] - A[1], B[0] - A[0]);
      let turn = Math.atan2(B[1] - M[1], B[0] - M[0]) - Math.atan2(M[1] - A[1], M[0] - A[0]);
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      // 円弧なら、前半と後半の弦の向きの差は、弧全体で曲がる角の半分
      return { M, rot, bend: turn * 2 };
    };
    /** 文字の真ん中の点 (cx, cy)、向き rot、弧 curve のときの、字の真ん中の点（地図の描き方と同じ：真ん中の字が基準、curve > 0 なら両端が下がる） */
    const glyphPts = (cx, cy, rot, curve, n, Lt) => {
      const ux = Math.cos(rot); const uy = Math.sin(rot);
      const k = Math.sign(curve);
      const R = curve ? Lt / Math.abs(curve * Math.PI / 180) : 0;
      const pts = [];
      for (let j = 0; j < n; j++) {
        const sj = (j + 0.5) * pitch - Lt / 2;
        let px = sj; let py = 0;
        if (curve) { const phi = sj / R; px = R * Math.sin(phi); py = k * R * (1 - Math.cos(phi)); }
        pts.push([cx + px * ux - py * uy, cy + px * uy + py * ux]);
      }
      return pts;
    };
    /** 川に沿う名前を、源からの長さ sc を真ん中にして置いてみる（strict では道とも重ねない）。置けたら、その文字 */
    const tryRiver = (r, text, sc, strict, sides) => {
      const n = Array.from(text).length;
      const Lt = n * pitch;
      const sh = shapeAt(r, sc, Lt);
      if (!sh) return null;
      const { M, bend } = sh;
      // 置く値（度の整数）で確かめる（地図に描く字の位置と、ここで確かめた位置を同じにする）
      const rotD = Math.round(sh.rot * 180 / Math.PI);
      const rot = rotD * Math.PI / 180;
      if (Math.abs(rotD) > 55) return null; // 縦に流れる所は避ける（読める傾きまで）
      if (Math.abs(bend) > 45 * Math.PI / 180) return null; // 急に曲がる所は読みにくい
      const ux = Math.cos(rot); const uy = Math.sin(rot);
      const hw = r.hw(sc / r.L);
      const need = rsize * 0.55; // 字の真ん中から川の縁まで（字の高さの半分＋少し）
      for (const side of sides || [-1, 1]) { // -1：川の上側（画面の上）。1：下側
        const off0 = hw + rsize * 0.62 + 1.5;
        let off = off0;
        for (let tries = 0; tries < 4; tries++) {
          // 文字の真ん中の点（ならした流れの点から、上側または下側へ off）
          const cx = Math.round((M[0] + side * -uy * off) * 10) / 10; const cy = Math.round((M[1] + side * ux * off) * 10) / 10;
          // 弧は川と同じ中心の円に（ふくらむ側に置くと半径が off だけ大きく、へこむ側では小さく）
          let curve = 0;
          if (Math.abs(bend) > 0.03) {
            const Rr = Lt / Math.abs(bend);
            const convex = (bend > 0) === (side < 0);
            const RL = convex ? Rr + off : Math.max(Lt * 0.9, Rr - off);
            curve = Math.sign(bend) * Math.min(45, Math.round(Lt / RL * 180 / Math.PI));
          }
          const pts = glyphPts(cx, cy, rot, curve, n, Lt);
          // 川の線（この川もほかの川も）に触れない。蛇行が近ければ、そのぶん少し離して試し直す（離れすぎない範囲で）
          const gap = Math.min(...pts.map(([x, y]) => riverGap(x, y, rsize * 2)));
          if (gap < need) {
            off += need - gap + 0.6;
            if (off > off0 + rsize * 1.3) break;
            continue;
          }
          // 文字のどこも、川から離れすぎない（弧の両端まで川に沿って見える）
          if (pts.some(([x, y]) => ownDist(r, x, y, sc - Lt, sc + Lt) > off0 + rsize * 1.5)) break;
          // 陸の上（海や湖にかからない）。山の絵にかからない。道とも、できれば重ねない
          if (H && pts.some(([x, y]) => sampleH(H, map.gw, map.gh, map.cell, x, y) <= 0.01)) break;
          if (pts.some(([x, y]) => onBigStamp(x, y, rsize * 0.35))) break;
          if (strict && pts.some(([x, y]) => roadGap(x, y, rsize) < rsize * 0.5)) break;
          if (!freePts(pts, rsize * 0.62)) break;
          pts.forEach(([x, y]) => circles.push({ x, y, r: rsize * 0.62 }));
          const lb = { id: sid(), x: cx, y: cy, text, style: 'river', size: rsize, rotation: rotD, vertical: false, curve, gen: 'feature' };
          out.push(lb);
          return { lb, at: sc };
        }
      }
      return null;
    };
    /** 点から、この川の源からの長さ s0〜s1 の区間の真ん中の線までの距離（文字が川から離れていかないかを見る） */
    const ownDist = (r, x, y, s0, s1) => {
      const P = r.ln.points; const C = r.C;
      let best = Infinity;
      let lo = 1; let hi = C.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (C[mid] < s0) lo = mid + 1; else hi = mid; }
      for (let i = lo; i < P.length; i++) {
        if (C[i - 1] > s1) break;
        const ax = P[i - 1][0]; const ay = P[i - 1][1]; const dx = P[i][0] - ax; const dy = P[i][1] - ay;
        const L2 = dx * dx + dy * dy;
        const f = L2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0;
        best = Math.min(best, Math.hypot(ax + dx * f - x, ay + dy * f - y));
      }
      return best;
    };
    /**
     * 南北に流れる所では、日本語の縦書きで川の横に置く（上から下へ読む）。横書きを大きく傾けるより読みやすい。
     * 字の列は川の向きに合わせて少しだけ傾け（25度まで）、川が曲がっていれば列もゆるい弧に。右側を先に、だめなら左側
     */
    const tryRiverV = (r, text, sc, strict, sides) => {
      const n = Array.from(text).length;
      const Lt = n * pitch;
      if (sc - Lt / 2 < 4 || sc + Lt / 2 > r.L - 4) return null;
      const win = Lt / 4;
      let A = smoothAt(r, sc - Lt / 2, win); let B = smoothAt(r, sc + Lt / 2, win);
      const M = smoothAt(r, sc, win);
      if (B[1] < A[1]) [A, B] = [B, A]; // 上から下へ
      const thetaD = Math.round(Math.atan2(-(B[0] - A[0]), B[1] - A[1]) * 180 / Math.PI); // 列の傾き（真下からの角。置く値の度の整数で）
      if (Math.abs(thetaD) > 25) return null;
      const theta = thetaD * Math.PI / 180;
      let turn = Math.atan2(B[1] - M[1], B[0] - M[0]) - Math.atan2(M[1] - A[1], M[0] - A[0]);
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      const bend = turn * 2; // ＋は右へふくらむ「）」の形
      if (Math.abs(bend) > 45 * Math.PI / 180) return null;
      const vx = Math.cos(theta); const vy = Math.sin(theta); // 列の右向き
      const dx = -Math.sin(theta); const dy = Math.cos(theta); // 列の下向き
      const hw = r.hw(sc / r.L);
      const need = rsize * 0.55;
      const off0 = hw + rsize * 0.62 + 1.5;
      for (const side of sides || [1, -1]) { // 1：右側。-1：左側
        let off = off0;
        for (let tries = 0; tries < 4; tries++) {
          const cx = Math.round((M[0] + side * vx * off) * 10) / 10; const cy = Math.round((M[1] + side * vy * off) * 10) / 10;
          let curve = 0;
          if (Math.abs(bend) > 0.03) {
            const Rr = Lt / Math.abs(bend);
            const convex = (bend > 0) === (side > 0);
            const RL = convex ? Rr + off : Math.max(Lt * 0.9, Rr - off);
            curve = Math.sign(bend) * Math.min(45, Math.round(Lt / RL * 180 / Math.PI));
          }
          // 字の真ん中の点（地図の描き方と同じ：真ん中の字が基準、curve > 0 なら両端が左へ）
          const k = Math.sign(curve);
          const R = curve ? Lt / Math.abs(curve * Math.PI / 180) : 0;
          const pts = [];
          for (let j = 0; j < n; j++) {
            const sj = (j + 0.5) * pitch - Lt / 2;
            let px = 0; let py = sj;
            if (curve) { const phi = sj / R; px = -k * R * (1 - Math.cos(phi)); py = R * Math.sin(phi); }
            pts.push([cx + px * vx + py * dx, cy + px * vy + py * dy]);
          }
          const gap = Math.min(...pts.map(([x, y]) => riverGap(x, y, rsize * 2)));
          if (gap < need) {
            off += need - gap + 0.6;
            if (off > off0 + rsize * 1.3) break;
            continue;
          }
          // 文字のどこも、川から離れすぎない（川に沿って見える）
          if (pts.some(([x, y]) => ownDist(r, x, y, sc - Lt, sc + Lt) > off0 + rsize * 1.5)) break;
          if (H && pts.some(([x, y]) => sampleH(H, map.gw, map.gh, map.cell, x, y) <= 0.01)) break;
          if (pts.some(([x, y]) => onBigStamp(x, y, rsize * 0.35))) break;
          if (strict && pts.some(([x, y]) => roadGap(x, y, rsize) < rsize * 0.5)) break;
          if (!freePts(pts, rsize * 0.62)) break;
          pts.forEach(([x, y]) => circles.push({ x, y, r: rsize * 0.62 }));
          const lb = { id: sid(), x: cx, y: cy, text, style: 'river', size: rsize, rotation: thetaD, vertical: true, curve, gen: 'feature' };
          out.push(lb);
          return { lb, at: sc };
        }
      }
      return null;
    };
    /** 置く場所の候補：まっすぐな所ほど、横向き（または縦向き）に近いほど、狙った所に近いほど先に */
    const spotsOf = (r, text, target) => {
      const Lt = Array.from(text).length * pitch;
      const list = [];
      for (let s0 = Lt / 2 + 4; s0 <= r.L - Lt / 2 - 4; s0 += 3) {
        const sh = shapeAt(r, s0, Lt);
        if (!sh) continue;
        const a = Math.abs(sh.rot);
        // 横書きは傾きの小さいほど、縦書きは真下に近いほど読みやすい。その間（55〜65度）は置かない
        const tilt = a <= 55 * Math.PI / 180 ? a / (Math.PI / 2) : a >= 65 * Math.PI / 180 ? (Math.PI / 2 - a) / (Math.PI / 2) + 0.15 : null;
        if (tilt == null) continue;
        const score = Math.abs(s0 - target) / r.L * 2 + tilt * 0.5 + Math.abs(sh.bend) / Math.PI * 0.8;
        list.push([s0, score]);
      }
      return list.sort((a, b) => a[1] - b[1]);
    };
    const placeRiver = (r, text, target, avoid) => {
      const spots = spotsOf(r, text, target).filter(([s0]) => !(avoid && avoid(s0)));
      if (!spots.length) return null;
      // 1) よい場所に近い候補では、川の上側（縦書きなら右側）だけを先に試す（線の名前は線の上に）
      for (const [s0, score] of spots) {
        if (score > spots[0][1] + 0.3) break;
        const got = tryRiver(r, text, s0, true, [-1]) || tryRiverV(r, text, s0, true, [1]);
        if (got) return got;
      }
      // 2) 下側（左側）も。3) それでもだめなら、道と重なってもよいことに（1) で試した組み合わせは飛ばす）
      const cut = spots[0][1] + 0.3;
      for (const strict of [true, false]) {
        for (const [s0, score] of spots) {
          const again = strict && score <= cut;
          const got = tryRiver(r, text, s0, strict, again ? [1] : [-1, 1]) || tryRiverV(r, text, s0, strict, again ? [-1] : [1, -1]);
          if (got) return got;
        }
      }
      return null;
    };
    // 長い順に3本まで。名前を置ける所のない川（町や山に囲まれた川など）は飛ばして、次に長い川へ
    let named = 0;
    let text = '';
    const done = new Set();
    rivers.forEach((r) => {
      if (named >= (real ? real.max : 3)) return;
      if (real) { text = done.has(r.ln.name) ? '' : r.ln.name; if (!text) return; }
      if (!text) text = name() + '川';
      // 川の中ほどを狙う（町が川沿いに多いので、置けなければ川全体から）
      const first = placeRiver(r, text, r.L * 0.52);
      if (!first) return;
      named++;
      done.add(text);
      // とても長い川は、上流と下流でくり返す（はじめの名前から、川に沿って川の長さの4割以上、地図の上でも離して）
      if (first && r.L > Math.max(380, W * 0.45)) {
        const target = first.at < r.L / 2 ? first.at + r.L * 0.5 : first.at - r.L * 0.5;
        const far = Math.max(200, r.L * 0.3);
        placeRiver(r, text, target, (s0) => {
          if (Math.abs(s0 - first.at) < r.L * 0.4) return true;
          const q = atS(r, s0);
          return Math.hypot(q[0] - first.lb.x, q[1] - first.lb.y) < far; // 川が折り返していても、地図の上で離れた所に
        });
      }
      text = '';
    });
    if (real) return out; // 現実の地図（js/realmap.js）：川の名前だけを、ここで置く
    // 湖：名前の入る大きさの湖に、湖の中へ「〇〇湖」（とても大きな内海は「〇〇海」）。
    // 面の名前は面の中に、形の長い向きに沿わせて置く（岸からいちばん遠い所のまわりから）。水の名前なので水の色の斜体
    if (H) {
      const { gw, gh, cell } = map;
      const n = gw * gh;
      const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
      const comp = new Int32Array(n).fill(-1);
      const found = [];
      for (let i = 0; i < n; i++) {
        if (H[i] > 0 || comp[i] >= 0) continue;
        const id = found.length;
        const cells = [i];
        comp[i] = id;
        let edge = false;
        for (let hd = 0; hd < cells.length; hd++) {
          const k = cells[hd];
          const x = k % gw; const y = (k - x) / gw;
          if (x === 0 || y === 0 || x === gw - 1 || y === gh - 1) edge = true;
          for (const [dx, dy] of N8) {
            const nx = x + dx; const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
            const kk = ny * gw + nx;
            if (H[kk] <= 0 && comp[kk] < 0) { comp[kk] = id; cells.push(kk); }
          }
        }
        found.push({ id, cells, edge });
      }
      const bigSea = Math.max(400, n * 0.02);
      found.filter((w) => !w.edge && w.cells.length >= 40).sort((a, b) => b.cells.length - a.cells.length).slice(0, 4).forEach((w) => {
        const { id, cells } = w;
        // 岸からの距離（マス）
        const dist = new Map();
        let q = [];
        cells.forEach((k) => {
          const x = k % gw; const y = (k - x) / gw;
          if (N8.some(([dx, dy]) => { const nx = x + dx; const ny = y + dy; return nx >= 0 && ny >= 0 && nx < gw && ny < gh && comp[ny * gw + nx] !== id; })) { dist.set(k, 1); q.push(k); }
        });
        for (let dd = 2; q.length; dd++) {
          const nq = [];
          q.forEach((k) => {
            const x = k % gw; const y = (k - x) / gw;
            for (const [dx, dy] of N8) {
              const nx = x + dx; const ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
              const kk = ny * gw + nx;
              if (comp[kk] === id && !dist.has(kk)) { dist.set(kk, dd); nq.push(kk); }
            }
          });
          q = nq;
        }
        // 湖の長い向き
        let mx = 0; let my = 0;
        cells.forEach((k) => { mx += k % gw; my += Math.floor(k / gw); });
        mx /= cells.length; my /= cells.length;
        let sxx = 0; let syy = 0; let sxy = 0;
        cells.forEach((k) => { const x = k % gw - mx; const y = Math.floor(k / gw) - my; sxx += x * x; syy += y * y; sxy += x * y; });
        const tr = sxx + syy; const det = sxx * syy - sxy * sxy;
        const l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - det)); const l2 = tr / 2 - Math.sqrt(Math.max(0, tr * tr / 4 - det));
        const axis = Math.round(Math.max(-35, Math.min(35, readable(0.5 * Math.atan2(2 * sxy, sxx - syy) * 180 / Math.PI))));
        const angles = l1 > l2 * 2.2 && Math.abs(axis) > 4 ? [axis, 0] : [0];
        const sea = cells.length >= bigSea;
        const text = name() + (sea ? '海' : '湖');
        const nch = Array.from(text).length;
        const size0 = Math.round(Math.min(sea ? 18 : 15, 11 + Math.sqrt(cells.length) / 6));
        const spots = cells.slice().sort((a, b) => (dist.get(b) - dist.get(a)) || (Math.hypot(a % gw - mx, Math.floor(a / gw) - my) - Math.hypot(b % gw - mx, Math.floor(b / gw) - my))).slice(0, 30);
        const wet = (x, y) => sampleH(H, gw, gh, cell, x, y) <= 0;
        let done = false;
        for (const sz of [size0, Math.max(10, size0 - 2)]) {
          const pitchL = sz * 1.25; // 字間 0.25
          const Lt = nch * pitchL;
          for (const k of spots) {
            if (done) break;
            const cx = (k % gw + 0.5) * cell; const cy = (Math.floor(k / gw) + 0.5) * cell;
            for (const deg of angles) {
              const a = deg * Math.PI / 180;
              const pts = [];
              for (let j = 0; j < nch; j++) { const sj = (j + 0.5) * pitchL - Lt / 2; pts.push([cx + sj * Math.cos(a), cy + sj * Math.sin(a)]); }
              // 字のまわりまで水の上（岸にかからない）
              const r = sz * 0.55;
              if (!pts.every(([x, y]) => wet(x, y) && wet(x - r, y) && wet(x + r, y) && wet(x, y - r) && wet(x, y + r))) continue;
              if (pts.some(([x, y]) => riverGap(x, y, sz) < sz * 0.45)) continue;
              if (!freePts(pts, sz * 0.62)) continue;
              pts.forEach(([x, y]) => circles.push({ x, y, r: sz * 0.62 }));
              out.push({ id: sid(), x: Math.round(cx * 10) / 10, y: Math.round(cy * 10) / 10, text, style: 'sea', size: sz, spacing: 0.25, rotation: Math.round(deg), vertical: false, curve: 0, gen: 'feature' });
              done = true;
              break;
            }
          }
          if (done) break;
        }
      });
      // 海・湾・海峡（国の地図）：地図の縁につながる水（海）に名前を付ける。地物の決まりは米国地名委員会（GNIS）の定義に合わせる：
      //  ・海峡：二つの広い水をつなぐ細い水路 → 水路のいちばん狭い所に、水路の向きに沿わせて（南北の水路は縦書き）
      //  ・湾：陸に囲まれた海の入り込み → 湾の中の、岸からいちばん遠い所のまわりに
      //  ・海：開けた海 → 岸から遠い所に、海岸線に沿うゆるい弧で、字の間を広げて（広がりを示す）
      // どれも水の上だけに置き、ほかの文字・船や海の生き物・方位記号にかけない。
      // 世界地図にも湾・海峡を付ける（開けた海には世界地図の「〇〇海／〇〇洋」があるので付けない）。極の氷の上には置かない
      {
        const isSea = new Uint8Array(n);
        found.forEach((w) => { if (w.edge) w.cells.forEach((k) => { isSea[k] = 1; }); });
        const CD = coastDistance(H, gw, gh);
        // 極の氷の縁はゆらぐので、少し手前まで（船や海の生き物と同じ）
        const iceLat = world && map.style.ice ? (map.style.iceEdge > 0 ? map.style.iceEdge : 0.86) - 0.1 : 9;
        const seaAt = (x, y) => { const gx = Math.floor(x / cell); const gy = Math.floor(y / cell); return gx >= 0 && gy >= 0 && gx < gw && gy < gh && isSea[gy * gw + gx] === 1 && Math.abs(y / Hh - 0.5) * 2 < iceLat; };
        const seaThings = (map.stamps || []).filter((st) => /^(ship|serpent|kraken|whale|sea-rock|whirlpool)$/.test(st.a)).map((st) => ({ x: st.x, y: st.y - 6, r: 20 * (st.s || 1) }));
        const capW = world ? 4 : gw <= 240 ? 2 : gw <= 300 ? 3 : 4; // 水の名前の数（混みすぎない）
        let nW = 0;
        /** 名前の字が、まわりまで海の上で、ほかの文字・海の物と重ならないか。よければ置く */
        const putWater = (lb) => {
          const pts = labelGlyphs(lb);
          const r = lb.size * 0.6;
          if (!pts.every(([x, y]) => seaAt(x, y) && seaAt(x - r, y) && seaAt(x + r, y) && seaAt(x, y - r) && seaAt(x, y + r))) return false;
          if (seaThings.some((q) => pts.some(([x, y]) => (q.x - x) ** 2 + (q.y - y) ** 2 < (q.r + r) ** 2))) return false;
          if (!freePts(pts, lb.size * 0.62)) return false;
          pts.forEach(([x, y]) => circles.push({ x, y, r: lb.size * 0.62 }));
          out.push(Object.assign({ id: sid(), style: 'sea', curve: 0, vertical: false, gen: 'feature' }, lb, { x: Math.round(lb.x * 10) / 10, y: Math.round(lb.y * 10) / 10, rotation: Math.round(lb.rotation || 0) }));
          nW++;
          return true;
        };
        // ── 海峡：岸からの距離の「峠」を探す（遠い所から順に水を広げ、二つの広い水がはじめて出会う所が、水路のいちばん狭い所）
        // 岸から遠い順に並べる（距離と番号を一つの数にして、速い数の並べ替えで）
        let ns = 0;
        for (let k = 0; k < n; k++) if (isSea[k]) ns++;
        const keys = new Float64Array(ns);
        for (let k = 0, j = 0; k < n; k++) if (isSea[k]) keys[j++] = Math.round(CD[k] * 64) * 262144 + k;
        keys.sort();
        const order = new Int32Array(ns);
        for (let j = 0; j < ns; j++) order[j] = keys[ns - 1 - j] % 262144;
        const par = new Int32Array(n).fill(-1);
        const pk = new Float32Array(n);
        const root = (k) => { let r = k; while (par[r] !== r) r = par[r]; while (par[k] !== r) { const nx = par[k]; par[k] = r; k = nx; } return r; };
        const saddles = [];
        const wMax = 3 + 6 * Math.min(gw, gh) / 247; // 海峡とみなす狭さ（岸から水路の真ん中まで、マス）
        // 大きな地図でも速いように、配列を使い回す（となりの向きの順は N8 と同じ）
        const DX8 = Int8Array.from(N8, (q) => q[0]); const DY8 = Int8Array.from(N8, (q) => q[1]);
        const rs = new Int32Array(8);
        for (let j = 0; j < ns; j++) {
          const k = order[j];
          par[k] = k; pk[k] = CD[k];
          const x = k % gw; const y = (k - x) / gw;
          let nr = 0;
          for (let q = 0; q < 8; q++) {
            const nx = x + DX8[q]; const ny = y + DY8[q];
            if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
            const kk = ny * gw + nx;
            if (par[kk] < 0) continue;
            const r = root(kk);
            let dup = false;
            for (let i = 0; i < nr; i++) if (rs[i] === r) { dup = true; break; }
            if (!dup) rs[nr++] = r;
          }
          if (!nr) continue;
          // 峰の高い順（同じなら見つけた順）に並べる
          for (let i = 1; i < nr; i++) { const v = rs[i]; const pv = pk[v]; let q = i - 1; while (q >= 0 && pk[rs[q]] < pv) { rs[q + 1] = rs[q]; q--; } rs[q + 1] = v; }
          par[k] = rs[0];
          for (let i = 1; i < nr; i++) {
            const a = root(rs[0]); const b = root(rs[i]);
            if (a === b) continue;
            const lo = Math.min(pk[a], pk[b]); const d = CD[k];
            if (d <= wMax && lo >= Math.max(8, d * 2.4)) saddles.push({ k, d, lo });
            par[b] = a; pk[a] = Math.max(pk[a], pk[b]);
          }
        }
        saddles.sort((p, q) => q.lo / (q.d + 1) - p.lo / (p.d + 1));
        const straits = [];
        const szS = Math.round(Math.max(10, Math.min(14, unitL * 0.8)));
        const pend = {}; // 置けなかった名前は、次の候補で使う（名前を無駄に使わない）
        const nameW = (suf) => pend[suf] || (pend[suf] = name() + suf);
        for (const sd of saddles) {
          if (nW >= capW || straits.length >= (gw <= 300 ? 1 : 2)) break;
          const x0 = sd.k % gw; const y0 = (sd.k - x0) / gw;
          if (straits.some(([qx, qy]) => Math.hypot(qx - x0, qy - y0) < Math.min(gw, gh) * 0.3)) continue;
          // 水路の両岸：いちばん近い陸と、その反対側（110度より開いた向き）のいちばん近い陸
          const R = Math.ceil(sd.d * 2.6) + 3;
          let L1 = null; let L2 = null;
          for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
            const nx = x0 + dx; const ny = y0 + dy;
            if (nx < 0 || ny < 0 || nx >= gw || ny >= gh || H[ny * gw + nx] <= 0) continue;
            const dd = Math.hypot(dx, dy);
            if (!L1 || dd < L1.d) L1 = { dx, dy, d: dd };
          }
          if (!L1) continue;
          for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
            const nx = x0 + dx; const ny = y0 + dy;
            if (nx < 0 || ny < 0 || nx >= gw || ny >= gh || H[ny * gw + nx] <= 0) continue;
            const dd = Math.hypot(dx, dy);
            if ((dx * L1.dx + dy * L1.dy) / ((dd * L1.d) || 1) > -0.34) continue;
            if (!L2 || dd < L2.d) L2 = { dx, dy, d: dd };
          }
          if (!L2 || L2.d > sd.d * 2.6 + 2) continue; // 片側が開けている（地図の縁など）なら水路でない
          const mx = (x0 + (L1.dx + L2.dx) / 2 + 0.5) * cell; const my = (y0 + (L1.dy + L2.dy) / 2 + 0.5) * cell;
          const wx = L2.dx - L1.dx; const wy = L2.dy - L1.dy; // 水路を横切る向き
          const dir = Math.atan2(wx, -wy) * 180 / Math.PI; // 水路の向き（横切る向きに直角）
          // 「水道」は幅のある水路、「海峡」はそのいちばん狭い所（豊後水道の最も狭い所が豊予海峡、イギリス海峡の東の狭い所がドーバー海峡）。
          // 日本の呼び名に厳密な決まりはない（海峡・水道・瀬戸はまとめて「狭水道」）ので、いちばん狭い所でもまだ広い水路を「水道」に
          if (!pend.st) pend.st = name();
          const text = pend.st + (sd.d >= wMax * 0.6 ? '水道' : '海峡');
          let done = false;
          for (const sz of [szS, szS - 1]) {
            for (const off of [0, 7, -7, 14, -14]) {
              const a = readable(dir + off);
              const vert = Math.abs(a) > 50; // 南北に近い水路は縦書き（字の列を水路の向きに）
              const rot = vert ? (a > 0 ? a : a + 180) - 90 : a;
              const len = Array.from(text).length * sz * 1.12;
              for (const sh of [0, 0.22, -0.22]) {
                const t = a * Math.PI / 180;
                const lb = { x: mx + Math.cos(t) * len * sh, y: my + Math.sin(t) * len * sh, text, size: sz, spacing: 0.12, rotation: rot, vertical: vert };
                if (putWater(lb)) { done = true; break; }
              }
              if (done) break;
            }
            if (done) break;
          }
          if (done) { straits.push([x0, y0]); pend.st = ''; }
        }
        // ── 湾：粗いマス（3マスおき）から16の向きに光線を飛ばし、近くで陸に当たる向きの多い海（陸に囲まれた入り込み）
        const lc = new Int32Array(n).fill(-1); // 陸のまとまり
        const stk = new Int32Array(n);
        for (let i = 0, id = 0; i < n; i++) {
          if (H[i] <= 0 || lc[i] >= 0) continue;
          let sp = 0; stk[sp++] = i; lc[i] = id;
          while (sp) {
            const k = stk[--sp]; const x = k % gw; const y = (k - x) / gw;
            for (let q = 0; q < 8; q++) {
              const nx = x + DX8[q]; const ny = y + DY8[q];
              if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
              const kk = ny * gw + nx;
              if (H[kk] > 0 && lc[kk] < 0) { lc[kk] = id; stk[sp++] = kk; }
            }
          }
          id++;
        }
        const S3 = 4; const cw = Math.ceil(gw / S3); const ch = Math.ceil(gh / S3);
        const encl = new Float32Array(cw * ch);
        const RB = Math.round(Math.min(gw, gh) * 0.2);
        const DIRS = Array.from({ length: 16 }, (_, j) => [Math.cos(j * Math.PI / 8), Math.sin(j * Math.PI / 8)]);
        const cellOf = (ci) => { const cx = ci % cw; const cy = (ci - cx) / cw; return Math.min(gh - 1, cy * S3 + 2) * gw + Math.min(gw - 1, cx * S3 + 2); };
        const cntId = new Int32Array(16); const cntN = new Int32Array(16); // 光線が当たった陸のまとまりごとの数
        for (let ci = 0; ci < cw * ch; ci++) {
          const k = cellOf(ci);
          if (!isSea[k] || CD[k] < 2 || CD[k] > RB * 0.7) continue; // 岸から遠すぎる所は、どの向きにも陸がない
          const x = k % gw; const y = (k - x) / gw;
          let hit = 0; let nid = 0;
          for (let j = 0; j < 16; j++) {
            const ux = DIRS[j][0]; const uy = DIRS[j][1];
            for (let t = Math.max(2, CD[k] - 1); t <= RB; t += 2) {
              const px = Math.round(x + ux * t); const py = Math.round(y + uy * t);
              if (px < 0 || py < 0 || px >= gw || py >= gh) break; // 地図の外は開けた海
              const kk = py * gw + px;
              if (H[kk] > 0) {
                hit++;
                const id = lc[kk]; let f = -1;
                for (let i = 0; i < nid; i++) if (cntId[i] === id) { f = i; break; }
                if (f < 0) { cntId[nid] = id; cntN[nid++] = 1; } else cntN[f]++;
                break;
              }
            }
          }
          let most = 0;
          for (let i = 0; i < nid; i++) if (cntN[i] > most) most = cntN[i];
          const domi = hit ? most / hit : 0;
          encl[ci] = hit >= 11 && domi >= 0.6 ? hit / 16 : -hit / 16; // 負：囲まれていない、または島々に囲まれた海
        }
        const seen = new Uint8Array(cw * ch);
        const bays = [];
        for (let ci = 0; ci < cw * ch; ci++) {
          if (seen[ci] || encl[ci] < 0.68) continue;
          const reg = [ci]; seen[ci] = 1;
          for (let hd = 0; hd < reg.length; hd++) {
            const c = reg[hd]; const cx = c % cw; const cy = (c - cx) / cw;
            for (const [dx, dy] of N8) {
              const nx = cx + dx; const ny = cy + dy;
              if (nx < 0 || ny < 0 || nx >= cw || ny >= ch) continue;
              const cc = ny * cw + nx;
              if (!seen[cc] && encl[cc] >= 0.68) { seen[cc] = 1; reg.push(cc); }
            }
          }
          if (reg.length >= 8) bays.push(reg);
        }
        bays.sort((a, b) => b.length - a.length);
        let nb = 0;
        for (const reg of bays) {
          if (nW >= capW || nb >= (gw <= 300 ? 1 : 2)) break;
          const cells2 = reg.map(cellOf);
          // 湾の長い向き（湖と同じく、形に沿わせる。35度まで）
          let ax = 0; let ay = 0;
          cells2.forEach((k) => { ax += k % gw; ay += Math.floor(k / gw); });
          ax /= cells2.length; ay /= cells2.length;
          if (straits.some(([qx, qy]) => Math.hypot(qx - ax, qy - ay) < 12)) continue;
          let sxx = 0; let syy = 0; let sxy = 0;
          cells2.forEach((k) => { const x = k % gw - ax; const y = Math.floor(k / gw) - ay; sxx += x * x; syy += y * y; sxy += x * y; });
          const axis = Math.round(Math.max(-35, Math.min(35, readable(0.5 * Math.atan2(2 * sxy, sxx - syy) * 180 / Math.PI))));
          const inBay = new Set(reg);
          const text = nameW('湾');
          const sz0 = Math.round(Math.max(11, Math.min(16, unitL * 0.85 + Math.sqrt(reg.length) / 6)));
          const spots = cells2.slice().sort((a, b) => CD[b] - CD[a] || (Math.hypot(a % gw - ax, Math.floor(a / gw) - ay) - Math.hypot(b % gw - ax, Math.floor(b / gw) - ay))).slice(0, 24);
          let done = false;
          for (const sz of [sz0, Math.max(10, sz0 - 2)]) {
            for (const k of spots) {
              for (const deg of axis ? [axis, 0] : [0]) {
                const lb = { x: (k % gw + 0.5) * cell, y: (Math.floor(k / gw) + 0.5) * cell, text, size: sz, spacing: 0.3, rotation: deg };
                // 字はどれも湾の中に（湾の口から外の海にはみ出さない）
                if (!labelGlyphs(lb).every(([x, y]) => inBay.has(Math.min(ch - 1, Math.floor(y / cell / S3)) * cw + Math.min(cw - 1, Math.floor(x / cell / S3))))) continue;
                if (putWater(lb)) { done = true; break; }
              }
              if (done) break;
            }
            if (done) break;
          }
          if (done) { nb++; pend['湾'] = ''; }
        }
        // ── 開けた海：湾でない、岸から遠い海。海岸線に沿う向き（岸からの距離が増える向きに直角）で、陸から離れる側へふくらむ弧
        const cand = [];
        for (let ci = 0; !world && ci < cw * ch; ci++) { // 世界地図の開けた海は「〇〇海／〇〇洋」が名前を持つ
          const k = cellOf(ci);
          if (!isSea[k] || CD[k] < 10 || encl[ci] >= 0.6) continue;
          const x = k % gw; const y = (k - x) / gw;
          const edge = Math.min(x, gw - 1 - x, y, gh - 1 - y);
          // 岸から少し離れた所（陸に沿って弧を描ける所）がよい。地図の隅や縁に追いやらない
          cand.push({ k, x, y, sc: -Math.abs(Math.min(CD[k], 40) - 15) * 0.7 + Math.min(edge, 22) * 0.6 });
        }
        cand.sort((a, b) => b.sc - a.sc);
        const seas = [];
        const szO = Math.round(Math.max(15, Math.min(26, unitL * 1.35)));
        for (const c of cand.slice(0, 80)) {
          if (nW >= capW || seas.length >= (gw <= 300 ? 1 : 2)) break;
          if (seas.some((q) => Math.hypot(q.x - c.x, q.y - c.y) < gw * 0.4)) continue;
          if (straits.some(([qx, qy]) => Math.hypot(qx - c.x, qy - c.y) < 20)) continue;
          const g = (dx, dy) => { const x = Math.max(0, Math.min(gw - 1, c.x + dx)); const y = Math.max(0, Math.min(gh - 1, c.y + dy)); return CD[y * gw + x]; };
          const gx = g(4, 0) - g(-4, 0); const gy = g(0, 4) - g(0, -4);
          let a = Math.hypot(gx, gy) > 0.5 ? readable(Math.atan2(gy, gx) * 180 / Math.PI + 90) : 0;
          a = Math.max(-25, Math.min(25, a));
          const t = a * Math.PI / 180;
          const bulge = gx * Math.sin(t) - gy * Math.cos(t) >= 0 ? 1 : -1; // 陸から離れる側へ
          const text = nameW('海');
          let done = false;
          for (const [sz, sp] of [[szO, 0.8], [szO, 0.5], [szO - 2, 0.5]]) {
            for (const cv of [20, 10, 0]) {
              const lb = { x: (c.x + 0.5) * cell, y: (c.y + 0.5) * cell, text, size: sz, spacing: sp, rotation: a, curve: bulge * cv };
              if (putWater(lb)) { done = true; break; }
            }
            if (done) break;
          }
          if (done) { seas.push(c); pend['海'] = ''; }
        }
      }
    }
    /** 縦書きの山脈名を置く。rot：山脈の向き（度、-90〜90）。字の列を山脈の向きに回す */
    const putVerticalRange = (g, cx, cy, rot, text, size) => {
      const th = rot > 0 ? rot - 90 : rot + 90;
      const t = th * Math.PI / 180;
      const rx = Math.cos(t); const ry = Math.sin(t); // 列の右向き
      const dx = -Math.sin(t); const dy = Math.cos(t); // 列の下向き（山脈の向き）
      const n = Array.from(text).length;
      const hl = n * size * 0.68 + 2; // 列の長さの半分（字間 0.35）
      const hw = size * 0.75;
      const along = (q) => (q.x - cx) * dx + (q.y - cy) * dy;
      const half = Math.max(...g.map((q) => Math.abs(along(q))));
      const cand = [];
      g.filter((q) => Math.abs(along(q)) <= half * 0.5).forEach((q) => {
        const off = 15 * (q.s || 1) + size * 0.9;
        const k = Math.abs(along(q));
        cand.push([q.x + rx * off, q.y + ry * off, k], [q.x - rx * off, q.y - ry * off, k + 4]);
      });
      cand.sort((a, b) => a[2] - b[2]);
      cand.push([cx, cy, 0]);
      for (const [x, y] of cand) {
        const ex = Math.abs(rx) * hw + Math.abs(dx) * hl;
        const ey = Math.abs(ry) * hw + Math.abs(dy) * hl;
        const b = { x0: x - ex, x1: x + ex, y0: y - ey, y1: y + ey };
        if (!free(b)) continue;
        if (H && ![-1, 0, 1].every((k) => sampleH(H, map.gw, map.gh, map.cell, x + dx * (hl - size * 0.5) * k, y + dy * (hl - size * 0.5) * k) > 0.01)) continue;
        rects.push(b);
        out.push({ id: sid(), x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, text, style: 'range', size, rotation: Math.round(th), vertical: true, curve: 0, gen: 'feature' });
        return true;
      }
      return false;
    };
    // 山の連なり：近い山をまとめ、7つ以上の連なりに「〇〇山脈」。つなぐ距離は峰の大きさに合わせる
    // （大きな峰は間隔も広いので、同じ山脈の峰どうしがつながるように）
    const mts = (map.stamps || []).filter((st) => /^mountain/.test(st.a));
    const parent = mts.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const linkD = (p, q) => Math.max(36 * Math.max(0.6, K), ((p.s || 1) + (q.s || 1)) * 14 * 1.25);
    for (let i = 0; i < mts.length; i++) for (let j = i + 1; j < mts.length; j++) {
      if (Math.hypot(mts[i].x - mts[j].x, mts[i].y - mts[j].y) < linkD(mts[i], mts[j])) parent[find(i)] = find(j);
    }
    const groups = new Map();
    mts.forEach((st, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(st); });
    // V字・L字に曲がった連なりは、真ん中が山の外に出る。そのときは腕ごとに分けて、それぞれに名前を付ける
    // （1本の山脈に2つの名前が付いたり、名前が山のない谷間に置かれたりしないように）
    const splitBent = (g, depth) => {
      if (g.length < 14 || depth > 2) return [g];
      const mx = g.reduce((a, q) => a + q.x, 0) / g.length;
      const my = g.reduce((a, q) => a + q.y, 0) / g.length;
      const rs = g.map((q) => 14 * (q.s || 1)).sort((a, b) => a - b);
      const rMed = rs[Math.floor(rs.length / 2)];
      if (Math.min(...g.map((q) => Math.hypot(q.x - mx, q.y - my))) < rMed * 2.5) return [g];
      // 2つに分ける（いちばん離れた2つの峰から始めて、近いほうに振り分け直す）
      const far = (fx, fy) => g.reduce((b, q) => (Math.hypot(q.x - fx, q.y - fy) > Math.hypot(b.x - fx, b.y - fy) ? q : b), g[0]);
      const pa = far(mx, my); const pb = far(pa.x, pa.y);
      let ca = [pa.x, pa.y]; let cb = [pb.x, pb.y];
      let A = []; let Bq = [];
      for (let it = 0; it < 8; it++) {
        A = []; Bq = [];
        g.forEach((q) => (Math.hypot(q.x - ca[0], q.y - ca[1]) <= Math.hypot(q.x - cb[0], q.y - cb[1]) ? A : Bq).push(q));
        if (!A.length || !Bq.length) return [g];
        ca = [A.reduce((a, q) => a + q.x, 0) / A.length, A.reduce((a, q) => a + q.y, 0) / A.length];
        cb = [Bq.reduce((a, q) => a + q.x, 0) / Bq.length, Bq.reduce((a, q) => a + q.y, 0) / Bq.length];
      }
      return splitBent(A, depth + 1).concat(splitBent(Bq, depth + 1));
    };
    const ranges = [];
    groups.forEach((g) => splitBent(g, 0).forEach((p) => ranges.push(p)));
    ranges.filter((g) => g.length >= 7).sort((a, b) => b.length - a.length).slice(0, 4).forEach((g) => {
      const cx = g.reduce((acc, q) => acc + q.x, 0) / g.length;
      const cy = g.reduce((acc, q) => acc + q.y, 0) / g.length;
      // 主軸（連なりの向き）
      let sxx = 0; let syy = 0; let sxy = 0;
      g.forEach((q) => { sxx += (q.x - cx) ** 2; syy += (q.y - cy) ** 2; sxy += (q.x - cx) * (q.y - cy); });
      const rot = readable(0.5 * Math.atan2(2 * sxy, sxx - syy) * 180 / Math.PI);
      const r2 = Math.max(-45, Math.min(45, rot));
      const text = name() + '山脈';
      const size = world ? 17 : 14;
      // 南北に近い向きの山脈は、縦書きで山脈に沿わせる（長い名前は「読む向きを決める線」に沿わせる：UN の地名配置の
      // 教材。日本語では縦に近い線に沿う読みは縦書きになる。この地図の川の名前と同じ）。山脈の中ほどの横に、
      // 置けなければ山脈の上に。縦書きの列の傾きは30度くらいまで（それより斜めの山脈は、横書きを45度まで傾けて沿わせる）
      if (Math.abs(rot) > 58 && putVerticalRange(g, cx, cy, rot, text, size)) return;
      // 横書き：連なりに沿わせて、麓の下（連なりの向きに直角に、下側へ）に置く。ふさがっていれば山脈の上・頂の上、
      // 連なりの中ほどで左右にずらした所も試す（斜めの山脈で、真下に置くと山脈から離れた平野に出てしまうので、直角にずらす）
      const a0 = 0.5 * Math.atan2(2 * sxy, sxx - syy);
      const ux = Math.cos(a0); const uy = Math.sin(a0);
      let nx = -uy; let ny = ux;
      if (ny < 0) { nx = -nx; ny = -ny; }
      const along = (q) => (q.x - cx) * ux + (q.y - cy) * uy;
      const across = (q) => (q.x - cx) * nx + (q.y - cy) * ny;
      const half = Math.max(...g.map((q) => Math.abs(along(q))));
      // 麓・頂の位置は、連なりの中ほどの峰で測る（曲がった山脈の端の峰に引っぱられて、名前が平野に出ないように）
      const midG = g.filter((q) => Math.abs(along(q)) <= half * 0.4);
      const mg = midG.length ? midG : g;
      const below = Math.max(...mg.map(across));
      const above = Math.min(...mg.map((q) => across(q) - 30 * (q.s || 1) * ny));
      const at = (f, v) => [cx + ux * half * f + nx * v, cy + uy * half * f + ny * v];
      const spots = [at(0, below + size * 0.8), [cx, cy], at(0, below + size * 1.6), at(0, above - size * 0.8)];
      for (const f of [0.3, -0.3, 0.55, -0.55]) spots.push(at(f, below + size * 0.8), at(f, above - size * 0.8));
      // それでもふさがっていれば、連なりの中ほどの峰ごとに、その峰の麓の下・頂の上を、真ん中に近い順に
      g.filter((q) => Math.abs(along(q)) <= half * 0.6).sort((p1, p2) => Math.abs(along(p1)) - Math.abs(along(p2))).forEach((q) => {
        spots.push([q.x + nx * (8 + size * 0.8), q.y + ny * (8 + size * 0.8)], [q.x - nx * (30 * (q.s || 1) * ny + size * 0.8), q.y - ny * (30 * (q.s || 1) * ny + size * 0.8)]);
      });
      if (!spots.some(([x, y]) => put(x, y, text, 'range', size, r2))) spots.some(([x, y]) => put(x, y, text, 'range', size - 2, r2));
    });
    // ───── 森・密林・砂漠・湿原の名前：その土地の広がりに沿って ─────
    // 面の名前の作法（Imhof の規則を引く自動注記の研究・UNBC の注記の講義資料・UN の地名の教材）：
    //  ・名前は面の全体に広げ、面の大まかな形に沿わせる（両端には1.5字ほどの余白）。横書きと大差なければ横書き
    //  ・横にしない名前はまっすぐにせず、ゆるい弧に（弧は60度まで）。日本語なので、縦に長い面では縦書きも
    //  ・字の間は均等に、広げても字の高さの4倍まで（ここでは控えめに AREA_SP 倍まで）。境目の線のない大きな面ほど字の間を広げる
    //  ・面の外（海・湖・ほかの土地）にはみ出さない。ほかの文字・町・山の絵・川の線に重ねない
    if (H && map.biome) {
      const gw = map.gw; const gh = map.gh; const cell = map.cell; const N = gw * gh;
      const B = decodeBiomes(map.biome, N);
      const kmc = (map.style && map.style.kmPerCell) || 4;
      // 森と密林は、木の絵を置く所（地図の木の置き方と同じ高さの範囲）
      const KINDS = [
        { key: 'forest', max: 3, wt: 1.4, has: (i) => B[i] === 1 && H[i] > 0.02 && H[i] <= 0.42, text: (km2) => name() + (km2 >= 30000 ? '大森林' : 'の森') },
        { key: 'jungle', max: 2, wt: 1.2, has: (i) => B[i] === 5 && H[i] > 0.02 && H[i] <= 0.42, text: () => name() + 'の密林' },
        { key: 'desert', max: 2, wt: 1.2, has: (i) => B[i] === 2 && H[i] > 0, text: () => name() + '砂漠' },
        { key: 'swamp', max: 2, wt: 0.8, has: (i) => B[i] === 3 && H[i] > 0, text: () => name() + '湿原' },
      ];
      const N8 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
      const inG = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh;
      /** 小さな隙間（森の中の草地など、r マスの2倍まで）は埋めて、ひと続きの面に（もとの面は削らない。海・湖は埋めない） */
      const closeMask = (m, r) => {
        // 8方向のとなりのどれか（any）／すべて（地図の外は「ない」）が立っているか
        const nb = (src, x, y, any) => {
          const i = y * gw + x;
          const xl = x > 0; const xr = x < gw - 1; const yu = y > 0; const yd = y < gh - 1;
          if (!any && !(xl && xr && yu && yd)) return 0;
          let c = 0; let t = 0;
          for (let dy = yu ? -1 : 0; dy <= (yd ? 1 : 0); dy++) {
            const rr = i + dy * gw;
            for (let dx = xl ? -1 : 0; dx <= (xr ? 1 : 0); dx++) { if (!dx && !dy) continue; t++; if (src[rr + dx]) c++; }
          }
          return any ? (c > 0 ? 1 : 0) : (c === t ? 1 : 0);
        };
        let grow = m;
        for (let it = 0; it < r; it++) {
          const g2 = new Uint8Array(N);
          for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
            const i = y * gw + x;
            g2[i] = grow[i] ? 1 : (H[i] > 0 ? nb(grow, x, y, true) : 0);
          }
          grow = g2;
        }
        for (let it = 0; it < r; it++) {
          const e2 = new Uint8Array(N);
          for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
            const i = y * gw + x;
            e2[i] = m[i] ? 1 : (grow[i] ? nb(grow, x, y, false) : 0);
          }
          grow = e2;
        }
        return grow;
      };
      /** 面の縁までの距離（マス。面の外と地図の外は 0。3-4 の距離変換） */
      const distIn = (m) => {
        const D = new Float32Array(N);
        for (let i = 0; i < N; i++) D[i] = m[i] ? 1e9 : 0;
        const at = (x, y) => (inG(x, y) ? D[y * gw + x] : 0);
        for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
          const i = y * gw + x;
          if (D[i]) D[i] = Math.min(D[i], at(x - 1, y) + 3, at(x, y - 1) + 3, at(x - 1, y - 1) + 4, at(x + 1, y - 1) + 4);
        }
        for (let y = gh - 1; y >= 0; y--) for (let x = gw - 1; x >= 0; x--) {
          const i = y * gw + x;
          if (D[i]) D[i] = Math.min(D[i], at(x + 1, y) + 3, at(x, y + 1) + 3, at(x + 1, y + 1) + 4, at(x - 1, y + 1) + 4);
        }
        for (let i = 0; i < N; i++) D[i] /= 3;
        return D;
      };
      /** 点 (x, y) から面の縁までの距離（画素） */
      const dAt = (D, x, y) => {
        const fx = x / cell - 0.5; const fy = y / cell - 0.5;
        const x0 = Math.floor(fx); const y0 = Math.floor(fy); const tx = fx - x0; const ty = fy - y0;
        const g = (xx, yy) => (inG(xx, yy) ? D[yy * gw + xx] : 0);
        return ((g(x0, y0) * (1 - tx) + g(x0 + 1, y0) * tx) * (1 - ty) + (g(x0, y0 + 1) * (1 - tx) + g(x0 + 1, y0 + 1) * tx) * ty - 0.5) * cell;
      };
      /** 面のかたまり（8方向でつながる所）。大きさ・重心・長い向き・その向きの長さ。lab にかたまりの番号（1から）を書く */
      const compsOf = (m, lab) => {
        const list = [];
        let id = 0;
        for (let i0 = 0; i0 < N; i0++) {
          if (!m[i0] || lab[i0]) continue;
          id++;
          const st = [i0];
          lab[i0] = id;
          const cells = [];
          while (st.length) {
            const k = st.pop();
            cells.push(k);
            const x = k % gw; const y = (k - x) / gw;
            for (let dy = y > 0 ? -1 : 0; dy <= (y < gh - 1 ? 1 : 0); dy++) {
              for (let dx = x > 0 ? -1 : 0; dx <= (x < gw - 1 ? 1 : 0); dx++) {
                const kk = k + dy * gw + dx;
                if (m[kk] && !lab[kk]) { lab[kk] = id; st.push(kk); }
              }
            }
          }
          if (cells.length < AREA_MIN) continue;
          let sx = 0; let sy = 0;
          cells.forEach((k) => { sx += k % gw; sy += (k / gw) | 0; });
          const mx = sx / cells.length; const my = sy / cells.length;
          let xx = 0; let yy = 0; let xy = 0;
          cells.forEach((k) => { const dx = k % gw - mx; const dy = ((k / gw) | 0) - my; xx += dx * dx; yy += dy * dy; xy += dx * dy; });
          const th = 0.5 * Math.atan2(2 * xy, xx - yy);
          // 細長さ（0：丸い〜1：線）。共分散の二つの固有値の比から
          const tr = xx + yy; const det = Math.sqrt(Math.max(0, (xx - yy) ** 2 + 4 * xy * xy));
          const el = tr > 0 ? 1 - (tr - det) / Math.max(1e-9, tr + det) : 0;
          let lo = Infinity; let hi = -Infinity;
          cells.forEach((k) => { const v = (k % gw - mx) * Math.cos(th) + (((k / gw) | 0) - my) * Math.sin(th); if (v < lo) lo = v; if (v > hi) hi = v; });
          list.push({ id, lab, cells, n: cells.length, cx: (mx + 0.5) * cell, cy: (my + 0.5) * cell, th, el, ext: (hi - lo + 1) * cell });
        }
        return list.sort((a, b) => b.n - a.n);
      };
      /** 弧（点 (px, py) で向き a0、曲がり k＝1/半径。＋は向きが時計回りに回る＝横書きなら両端が下がる）の上の、長さ t の点 */
      const arcAt = (px, py, a0, k, t) => (Math.abs(k) < 1e-7
        ? [px + Math.cos(a0) * t, py + Math.sin(a0) * t]
        : [px + (Math.sin(a0 + k * t) - Math.sin(a0)) / k, py - (Math.cos(a0 + k * t) - Math.cos(a0)) / k]);
      /** 置いた文字の、字ごとの真ん中の点（地図の描き方と同じ：真ん中の字が基準、弧は文字の長さで curve 度曲がる） */
      const glyphsOf = (lb) => labelGlyphs(lb);
      // 町・城など（名前のない絵も）の上にも置かない
      const icons = (map.stamps || []).filter((st) => !/^(tree|bush|grass|reeds|dune|rocks|mountain|volcano|hill|mesa|wave|ship|whale|serpent|kraken|sea-rock|whirlpool|compass)/.test(st.a));
      /**
       * 面の中に名前を置ける弧を探す（よい順）。種（面のいちばん奥まった所を数か所と重心）から、横書きの向き・縦書きの向きと
       * いくつかの曲がりで弧をのばし、縁まで clr 以上ある長さを測る。字の間はその長さいっぱいに広げる（上限まで）
       */
      /**
       * 種の候補（面ごとに一度だけ求める）：面のいちばん奥まった所から順に、離して面の全体に散らす（真ん中が国名などで
       * ふさがっていても、ほかの所で置けるよう）。種ごとに、まわりの面の形の向きと細長さも（V字・Y字の面でも、その場所の形に沿えるよう）
       */
      const seedPool = (cp, D) => {
        if (cp.pool) return cp.pool;
        const pool = [];
        const sep = Math.max(4, Math.sqrt(cp.n) / 5);
        const rr = Math.max(10, Math.sqrt(cp.n) / 2.5); const rr2 = rr * rr;
        cp.cells.slice().sort((a, b) => D[b] - D[a]).some((k) => {
          const x = k % gw; const y = (k / gw) | 0;
          if (pool.some((q) => Math.hypot(q.gx - x, q.gy - y) < sep)) return false;
          pool.push({ px: (x + 0.5) * cell, py: (y + 0.5) * cell, gx: x, gy: y, d: (D[k] - 0.5) * cell });
          return pool.length >= 28 || D[k] < 1.8;
        });
        const R0 = Math.ceil(rr);
        pool.forEach((q) => {
          // 種のまわり（半径 rr マス）の、同じかたまりのマスだけで
          let c = 0; let sx = 0; let sy = 0; let sxx = 0; let syy = 0; let sxy = 0;
          for (let dy = -R0; dy <= R0; dy++) {
            const y = q.gy + dy;
            if (y < 0 || y >= gh) continue;
            for (let dx = -R0; dx <= R0; dx++) {
              const x = q.gx + dx;
              if (x < 0 || x >= gw || dx * dx + dy * dy > rr2 || cp.lab[y * gw + x] !== cp.id) continue;
              c++; sx += dx; sy += dy; sxx += dx * dx; syy += dy * dy; sxy += dx * dy;
            }
          }
          const mx = sx / Math.max(1, c); const my = sy / Math.max(1, c);
          const xx = sxx - c * mx * mx; const yy = syy - c * my * my; const xy = sxy - c * mx * my;
          q.th = 0.5 * Math.atan2(2 * xy, xx - yy);
          const tr = xx + yy; const det = Math.sqrt(Math.max(0, (xx - yy) ** 2 + 4 * xy * xy));
          q.el = tr > 0 ? 1 - (tr - det) / Math.max(1e-9, tr + det) : 0;
        });
        const g = { px: cp.cx, py: cp.cy, gx: cp.cx / cell - 0.5, gy: cp.cy / cell - 0.5, d: dAt(D, cp.cx, cp.cy), th: cp.th, el: cp.el };
        if (g.d > 0) pool.push(g); // 重心も（面の中なら）
        let dMax = cell;
        cp.cells.forEach((k) => { if ((D[k] - 0.5) * cell > dMax) dMax = (D[k] - 0.5) * cell; });
        cp.pool = { seeds: pool, dMax };
        return cp.pool;
      };
      /**
       * 面の中に名前を置ける弧を探す（よい順）。種から、横書きの向き・縦書きの向きといくつかの曲がりで弧をのばし、
       * 縁まで clr 以上ある長さを測る。字の間はその長さいっぱいに広げる（上限まで）
       */
      const candidates = (cp, D, n, s, compact) => {
        // compact：広げて入らない小さな面に、字を詰めて横書きで（縁との間も少しだけ）
        const clr = compact ? 0.32 * s + 1 : 0.62 * s + 2; // 字の真ん中から面の縁まで（字の高さの半分と少し）
        const endPad = compact ? 0.3 * s : 0.8 * s; // 両端は、そこからさらに（縁から1.5字ほど空ける）
        const wMin = n * s + (n - 1) * 0.3 * s;
        const wCap = n * s + (n - 1) * (compact ? 0.45 : AREA_SP) * s;
        const { seeds: pool, dMax } = seedPool(cp, D);
        const seeds = pool.filter((q) => q.d >= clr);
        const maxT = wCap / 2 + endPad + cell; // これより先まで測らなくてよい（名前は種を真ん中に置ける）
        const deg = Math.PI / 180;
        const clampH = (a) => { let v = a; while (v > Math.PI / 2) v -= Math.PI; while (v < -Math.PI / 2) v += Math.PI; return Math.max(-30 * deg, Math.min(30 * deg, v)); };
        const baseH = (compact ? [0, 12, -12] : [0, 12, -12, 24, -24]).map((d) => [d * deg, false]);
        // 縦書き（日本語なので縦に長い所では縦書きも。列の向きは真下から25度まで）
        const baseV = compact ? [] : [0, 12, -12, 24, -24].map((d) => [Math.PI / 2 + d * deg, true]);
        const Lref = Math.max(60, cp.ext);
        const ks = (compact ? [0, 18, -18] : [0, 18, -18, 36, -36, 54, -54]).map((a) => a * deg / Lref);
        const out2 = [];
        seeds.forEach((q, si) => {
          const { px, py } = q;
          const dirs = baseH.concat(baseV);
          // その場所の面の長い向き（横書きで読める傾きまで／縦書きなら真下から25度まで）
          const lh = clampH(q.th);
          if (!compact && Math.abs(lh) > 3 * deg) dirs.push([lh, false]);
          const tv = q.th > 0 ? q.th : q.th + Math.PI;
          if (!compact && Math.abs(tv - Math.PI / 2) > 3 * deg && Math.abs(tv - Math.PI / 2) <= 25 * deg) dirs.push([tv, true]);
          dirs.forEach(([a0, vert]) => ks.forEach((k) => {
            const run = (sg) => {
              let t = 0;
              while (t < maxT && Math.abs(k) * (t + 3) < 1.1) {
                const [x, y] = arcAt(px, py, a0, k, sg * (t + 3));
                if (dAt(D, x, y) < clr) break;
                t += 3;
              }
              return t;
            };
            const tf = run(1); const tb = run(-1);
            let w = Math.min(tf + tb - 2 * endPad, wCap);
            if (k) w = Math.min(w, (Math.PI / 3) / Math.abs(k)); // 弧は60度まで
            if (w < wMin) return;
            const tm = (tf - tb) / 2;
            const [ax, ay] = arcAt(px, py, a0, k, tm);
            const rotD = ((a0 + k * tm) - (vert ? Math.PI / 2 : 0)) / deg;
            const curD = k * w / deg;
            // 読める向き：横書きは30度まで（両端の字でも50度まで）、縦書きの列は25度まで
            if (vert ? Math.abs(rotD) > 25 || Math.abs(rotD) + Math.abs(curD) / 2 > 40 : Math.abs(rotD) > 30 || Math.abs(rotD) + Math.abs(curD) / 2 > 50) return;
            // 面にどれだけ広がるか。面の奥（縁から遠い所＝面の本体）を通るほどよい。その場所の面の形に沿うほどよい。
            // 横書き・まっすぐ・面の真ん中ほど少しよい（大差なければ横書きを）
            const sp = (w - n * s) / Math.max(1, n - 1);
            let dSum = 0; let dMin = Infinity;
            for (let j = 0; j < n; j++) {
              const [gx, gy] = arcAt(px, py, a0, k, tm - w / 2 + s / 2 + j * (s + sp));
              const d = dAt(D, gx, gy);
              dSum += d; if (d < dMin) dMin = d;
            }
            const da = (a0 + k * tm) - q.th;
            let sc = w / wCap + 0.2 * (dSum / n) / dMax + 0.1 * dMin / dMax + 0.2 * q.el * Math.cos(da) ** 2 - Math.abs(rotD) * 0.004 - Math.abs(curD) * 0.0015;
            if (vert) sc -= 0.08;
            if (Math.abs(rotD) > 6 && Math.abs(curD) < 8) sc -= 0.08; // 傾けるなら、まっすぐより弧に
            sc -= 0.15 * Math.hypot(ax - cp.cx, ay - cp.cy) / Math.sqrt(cp.n * cell * cell);
            out2.push({ sc, ax, ay, rotD, curD, w, vert, clr, si });
          }));
        });
        // よい順に。ただし種ごとに数個まで（一つの所の似た候補ばかりにならないよう）
        out2.sort((a, b) => b.sc - a.sc);
        const per = new Map();
        return out2.filter((c) => { const m = per.get(c.si) || 0; per.set(c.si, m + 1); return m < 5; });
      };
      /**
       * 面の輪郭（小さな面で、木の上に名前が入らないとき用）：森に囲まれた空き地・沼なども、その面のうちに数える。
       * かたまりを r マスふくらませ、囲まれた穴を埋めてから、ふくらんだぶんを削る（もとの面は削らない。海・湖は入れない）。
       * 輪のような森なら、その輪の内側に名前を置ける。広がりが変わらなければ null
       */
      const hullOf = (cp) => {
        if (cp.hull !== undefined) return cp.hull;
        const r = Math.max(4, Math.min(8, Math.round(Math.sqrt(cp.n) / 2.5))); // 面の大きさに応じて（小さな森なら7マスほどの口まで閉じる）
        let x0 = gw; let y0 = gh; let x1 = 0; let y1 = 0;
        cp.cells.forEach((k) => { const x = k % gw; const y = (k / gw) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; });
        x0 = Math.max(0, x0 - r - 1); y0 = Math.max(0, y0 - r - 1); x1 = Math.min(gw - 1, x1 + r + 1); y1 = Math.min(gh - 1, y1 + r + 1);
        const bw = x1 - x0 + 1; const bh = y1 - y0 + 1; const bn = bw * bh;
        const orig = new Uint8Array(bn);
        cp.cells.forEach((k) => { orig[(((k / gw) | 0) - y0) * bw + (k % gw - x0)] = 1; });
        // 8方向のとなりのどれか（ふくらませる）／すべて（削る。範囲の外は「ない」）
        const step = (src, grow) => {
          const o = new Uint8Array(bn);
          for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
            const j = y * bw + x;
            if (orig[j]) { o[j] = 1; continue; }
            if (!grow && !src[j]) continue;
            let c = 0;
            for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
              if (!dx && !dy) continue;
              const xx = x + dx; const yy = y + dy;
              if (xx >= 0 && yy >= 0 && xx < bw && yy < bh && src[yy * bw + xx]) c++;
            }
            o[j] = grow ? (src[j] || c ? 1 : 0) : (c === 8 ? 1 : 0);
          }
          return o;
        };
        let f = orig;
        for (let i = 0; i < r; i++) f = step(f, true);
        // 範囲の縁から（4方向で）たどれない所が、囲まれた穴
        const outside = new Uint8Array(bn);
        const st = [];
        for (let x = 0; x < bw; x++) st.push(x, (bh - 1) * bw + x);
        for (let y = 0; y < bh; y++) st.push(y * bw, y * bw + bw - 1);
        while (st.length) {
          const j = st.pop();
          if (outside[j] || f[j]) continue;
          outside[j] = 1;
          const x = j % bw;
          if (x > 0) st.push(j - 1);
          if (x < bw - 1) st.push(j + 1);
          if (j >= bw) st.push(j - bw);
          if (j < bn - bw) st.push(j + bw);
        }
        f = f.slice();
        for (let j = 0; j < bn; j++) if (!outside[j]) f[j] = 1;
        for (let i = 0; i < r; i++) f = step(f, false);
        const M = new Uint8Array(N);
        const cells = [];
        let sx = 0; let sy = 0;
        for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
          const i = (y + y0) * gw + x + x0;
          if (!f[y * bw + x] || H[i] <= 0) continue;
          M[i] = 1; cells.push(i); sx += x + x0; sy += y + y0;
        }
        if (cells.length < cp.n * 1.1) { cp.hull = null; return null; }
        const mx = sx / cells.length; const my = sy / cells.length;
        cp.hull = { id: 1, lab: M, cells, n: cp.n, cx: (mx + 0.5) * cell, cy: (my + 0.5) * cell, th: cp.th, el: cp.el, ext: cp.ext, D: distIn(M) };
        return cp.hull;
      };
      /**
       * 面に名前を置く。まず道にかからない所を、大きな字から（置けなければ字を小さく）。どの大きさでも置けなければ、
       * 道にかかる字が1字までの所を（道に沿って並ぶと道の名前に見えるので、それはしない）。置けたら、その文字と字の真ん中の点
       */
      const placeIn = (cp, D, text) => {
        const n = Array.from(text).length;
        const s0 = Math.max(12, Math.min(world ? 20 : 19, Math.round(11 + Math.sqrt(cp.n) * cell * 0.018 + (world ? 1 : 0))));
        const lists = new Map();
        const listAt = (c0, D0, s, compact, hull) => { const key = s + (compact ? 'c' : '') + (hull ? 'h' : ''); if (!lists.has(key)) lists.set(key, candidates(c0, D0, n, s, compact).slice(0, 140)); return lists.get(key); };
        // 広げて置く（道にかからない所 → 道にかかる字が1字まで）。だめなら、小さな面として詰めて置く。
        // それでもだめなら、面の輪郭の中（森に囲まれた空き地なども）に詰めて置く
        for (const [roadMax, compact, hull] of [[0, false, false], [1, false, false], [0, true, false], [0, true, true]]) {
          const hh = hull ? hullOf(cp) : null;
          if (hull && !hh) break;
          const c0 = hh || cp; const D0 = hh ? hh.D : D;
          for (let s = compact ? Math.min(s0, 13) : s0; s >= 12; s--) {
            const list = listAt(c0, D0, s, compact, hull);
            // 字の間は、まずどの弧でもその弧いっぱいに広げた間で。ほかの文字が近くて入らなければ、同じ弧のまま字の間を詰めて
            for (const lim of [Infinity, 1.2, 0.6]) {
              for (const c of list) {
                const spFull = (c.w - n * s) / Math.max(1, n - 1) / s;
                if (lim !== Infinity && spFull <= lim) continue; // 詰めても変わらない（もう試した）
                const sp = Math.round(Math.min(spFull, lim) * 100) / 100;
                const w2 = n * s + (n - 1) * sp * s;
                const lb = { id: sid(), x: Math.round(c.ax * 10) / 10, y: Math.round(c.ay * 10) / 10, text, style: 'range', size: s, rotation: Math.round(c.rotD), vertical: c.vert, curve: Math.round(c.curD * w2 / c.w), spacing: sp, gen: 'feature' };
                const pts = glyphsOf(lb); // 置く値（丸めたあと）の字の位置で確かめる
                if (pts.some(([x, y]) => dAt(D0, x, y) < c.clr - 1.5)) continue;
                // ほかの文字（国名・町の名前など）とは、続けて読まれないよう離す：字の間を広げた名前なら、その字の間より遠くに
                // （近いものはひとまとまりに見える。でないと町の名前の続きの字に見える）。国名・海の名前の見出しのように見えないよう、大きな文字からはもっと
                if (!freePts(pts, Math.max(s * 0.62 + 2, s * 0.5 + sp * s * 0.8))) continue;
                if (pts.some(([x, y]) => bigObbs.some((o) => circleHitsObb(x, y, s * 0.62 + Math.max(8, o.sz * 0.6), o)))) continue;
                if (pts.some(([x, y]) => onBigStamp(x, y, s * 0.3))) continue;
                if (pts.some(([x, y]) => riverGap(x, y, s) < s * 0.5)) continue;
                if (pts.filter(([x, y]) => roadGap(x, y, s) < s * 0.45).length > roadMax) continue;
                if (pts.some(([x, y]) => icons.some((q) => Math.abs(q.x - x) < s * 0.6 + 10 && y > q.y - 24 - s * 0.6 && y < q.y + 6 + s * 0.6))) continue;
                return { lb, pts };
              }
            }
          }
        }
        return null;
      };
      // 面を集める：種類ごとに大きい順。種類をまたいで、各種類のいちばん大きな面から順に（森ばかりにならないよう）
      const groups = KINDS.map((kd) => {
        const m = new Uint8Array(N);
        let cnt = 0;
        for (let i = 0; i < N; i++) if (kd.has(i)) { m[i] = 1; cnt++; }
        if (cnt < AREA_MIN) return { kd, comps: [] }; // この種類の土地がほとんどない
        const mc = closeMask(m, 2);
        return { kd, D: distIn(mc), comps: compsOf(mc, new Int32Array(N)).slice(0, kd.max + 2), done: 0 };
      }).filter((g) => g.comps.length).sort((a, b) => b.comps[0].n * b.kd.wt - a.comps[0].n * a.kd.wt);
      const order = [];
      for (let r = 0; r < 5; r++) groups.forEach((g) => { if (g.comps[r]) order.push({ g, cp: g.comps[r] }); });
      let placedN = 0;
      for (const { g, cp } of order) {
        if (placedN >= (world ? 6 : 5)) break;
        if (g.done >= g.kd.max) continue; // この種類はもう十分（置けなかった面の代わりに、次に大きな面を）
        const got = placeIn(cp, g.D, g.kd.text(cp.n * kmc * kmc));
        if (!got) continue;
        const { lb, pts } = got;
        out.push(lb);
        placedN++;
        g.done++;
        pts.forEach(([x, y]) => circles.push({ x, y, r: lb.size * 0.62 }));
        // 字の下の木・草・葦・砂丘は少しどける（字のまわりだけ。森に字の形の小さな空き地）
        const r0 = lb.size * 0.5;
        map.stamps = map.stamps.filter((st) => {
          if (!/^(tree|bush|grass|reeds|dune|rocks)/.test(st.a)) return true;
          const ss = st.s || 1;
          const cy = st.y - 6 * ss; // 木なら梢のあたり
          return !pts.some(([x, y]) => (st.x - x) ** 2 + (cy - y) ** 2 < (r0 + 4 * ss) ** 2);
        });
      }
    }
    return out;
  }

  // ───── 仮の地名 ─────
  const SYL = ['ア', 'イ', 'エ', 'オ', 'カ', 'キ', 'ク', 'ケ', 'コ', 'サ', 'シ', 'セ', 'ソ', 'タ', 'テ', 'ト', 'ナ', 'ニ', 'ノ', 'ハ', 'フ', 'ホ', 'マ', 'ミ', 'メ', 'モ', 'ラ', 'リ', 'ル', 'レ', 'ロ', 'ガ', 'ギ', 'グ', 'ゴ', 'ザ', 'ゼ', 'ダ', 'デ', 'ド', 'バ', 'ベ', 'ボ', 'ヴァ', 'ヴィ', 'ユ', 'ヨ', 'ワ', 'ティ', 'フェ', 'シェ'];
  const END = ['ン', 'ル', 'ス', 'ア', 'ド', 'ラ', 'リア', 'ニア', 'ール', 'ーン', 'ム', 'ト', 'ディア', 'ロス', 'ネ'];
  /** カタカナの空想の地名を作る（同じ地図では重ならない。avoid：地図にもうある名前。その名前に含まれる名前も作らない） */
  function makeNamer(seed, avoid) {
    const rnd = mulberry32(((seed >>> 0) || 1) + 99991);
    const used = new Set();
    const taken = (avoid || []).map(String).filter(Boolean);
    return () => {
      for (let t = 0; t < 40; t++) {
        const n = 1 + Math.floor(rnd() * 2);
        let w = '';
        let prev = '';
        for (let i = 0; i < n; i++) {
          let sy = SYL[Math.floor(rnd() * SYL.length)];
          if (sy === prev) sy = SYL[Math.floor(rnd() * SYL.length)];
          w += sy;
          prev = sy;
        }
        w += END[Math.floor(rnd() * END.length)];
        if (w.length >= 3 && w.length <= 6 && !used.has(w) && !taken.some((t) => t.includes(w))) { used.add(w); return w; }
      }
      return 'ノルド' + used.size;
    };
  }

  /** 陸のかたまり（4方向でつながる陸）。大きい順に { cells, cx, cy, n } */
  function landMasses(H, gw, gh, minCells) {
    const seen = new Uint8Array(gw * gh);
    const out = [];
    for (let i = 0; i < H.length; i++) {
      if (H[i] <= 0 || seen[i]) continue;
      const st = [i];
      seen[i] = 1;
      let n = 0; let sx = 0; let sy = 0;
      const cells = [];
      while (st.length) {
        const k = st.pop();
        const x = k % gw;
        const y = (k / gw) | 0;
        n++; sx += x; sy += y;
        cells.push(k);
        if (x > 0 && !seen[k - 1] && H[k - 1] > 0) { seen[k - 1] = 1; st.push(k - 1); }
        if (x < gw - 1 && !seen[k + 1] && H[k + 1] > 0) { seen[k + 1] = 1; st.push(k + 1); }
        if (y > 0 && !seen[k - gw] && H[k - gw] > 0) { seen[k - gw] = 1; st.push(k - gw); }
        if (y < gh - 1 && !seen[k + gw] && H[k + gw] > 0) { seen[k + gw] = 1; st.push(k + gw); }
      }
      if (n >= (minCells || 1)) out.push({ cells, n, cx: sx / n, cy: sy / n });
    }
    return out.sort((a, b) => b.n - a.n);
  }

  /** 線分 (x0,y0)-(x1,y1)（マスの単位）が通るマスを、すき間なく順に fn(x, y) へ渡す（角をかすめる所は横のマスも）。 */
  function gridWalk(x0, y0, x1, y1, fn) {
    let x = Math.floor(x0); let y = Math.floor(y0);
    const dx = x1 - x0; const dy = y1 - y0;
    const sx = dx > 0 ? 1 : -1; const sy = dy > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
    let tmx = dx !== 0 ? (dx > 0 ? x + 1 - x0 : x0 - x) * tdx : Infinity;
    let tmy = dy !== 0 ? (dy > 0 ? y + 1 - y0 : y0 - y) * tdy : Infinity;
    fn(x, y);
    for (let guard = 0; guard < 100000; guard++) {
      if (Math.min(tmx, tmy) > 1) break;
      if (Math.abs(tmx - tmy) < 1e-9) { fn(x + sx, y); x += sx; y += sy; tmx += tdx; tmy += tdy; } else if (tmx < tmy) { x += sx; tmx += tdx; } else { y += sy; tmy += tdy; }
      fn(x, y);
    }
  }

  /**
   * 道を引くときの川：川の線をすき間なくマスに写し（4近傍でつながるので、道が斜めにすり抜けられない）、
   * 川を渡る手間を、描く川幅に合わせて入れる（大きな川ほど渡りにくく、道は渡る所を選ぶ）。
   * 戻り値：{ riv：そのマスで川を渡る手間（0＝川でない）, near：川のすぐ隣のマス（川岸・氾濫原）}
   * 参考：中世の道は川を渡る所（浅瀬・橋）で道すじが決まった（Grayson 2010 の Wallingford の研究、VCH「浅瀬・渡し・橋」）。
   * 湿った所を避けて尾根などを通った（ラインラントの中世の道の研究）。kmPerCell が大きい（世界地図）ほど、1マスあたりの手間は小さく
   */
  function riverCrossCells(map, kmPerCell) {
    const { gw, gh, cell } = map;
    const riv = new Float32Array(gw * gh);
    const near = new Uint8Array(gw * gh);
    const sc = Math.max(0.35, Math.min(1, Math.sqrt(4 / (kmPerCell > 0 ? kmPerCell : 4))));
    const mark = (x, y, v) => {
      if (x < 0 || y < 0 || x >= gw || y >= gh) return;
      const k = y * gw + x;
      if (v > riv[k]) riv[k] = v;
    };
    (map.lines || []).forEach((ln) => {
      if ((ln.kind !== 'river' && ln.kind !== 'stream') || !Array.isArray(ln.points) || ln.points.length < 2) return;
      const pts = ln.points;
      const cum = [0];
      for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const total = cum[cum.length - 1] || 1;
      const tr = riverRange(ln.tr);
      const t0 = Math.max(0, Math.min(0.9, +ln.t0 || 0));
      const prof = Array.isArray(ln.jn) ? riverProfile(ln.jn, t0, 0.05) : null;
      const lw = +ln.w > 0 ? Math.min(4, +ln.w) : 1;
      for (let i = 1; i < pts.length; i++) {
        const f = tr[0] + (tr[1] - tr[0]) * ((cum[i - 1] + cum[i]) / 2 / total);
        const t = prof ? prof(f) : t0 + (1 - t0) * f;
        // 描く川幅（px）。細い流れ 0.5〜大河 3.2 ほど
        const w = (ln.kind === 'river' ? 0.7 + 2.5 * t : 0.5 + 0.9 * t) * lw;
        const v = (3 + 4 * w) * sc;
        gridWalk(pts[i - 1][0] / cell, pts[i - 1][1] / cell, pts[i][0] / cell, pts[i][1] / cell, (x, y) => mark(x, y, v));
      }
    });
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const k = y * gw + x;
        if (riv[k]) continue;
        for (let dy = -1; dy <= 1 && !near[k]; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const xx = x + dx; const yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < gw && yy < gh && riv[yy * gw + xx]) { near[k] = 1; break; }
          }
        }
      }
    }
    return { riv, near };
  }

  /**
   * 道のゆらぎ：平らな所でも定規で引いたような一直線にならないよう、歩きにくさにゆるい起伏（ノイズ）を掛ける。
   * 実際の道のりは直線距離の1.2倍ほど（道路網の迂回率：Newell 1980、Ballou ほか 2002）。手描きの地図の道もゆるく曲がる。
   * 戻り値：{ wig：マスごとの倍率（1以上）, min：その最小値（A* の見積もりに使う）}
   */
  function roadWiggle(gw, gh, seed, amp) {
    const nz = makeNoise(((seed >>> 0) || 1) + 4099);
    const wig = new Float32Array(gw * gh);
    let min = Infinity;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const v = 1 + (amp == null ? 0.9 : amp) * nz(x / 10, y / 10, 2);
        wig[y * gw + x] = v;
        if (v < min) min = v;
      }
    }
    return { wig, min: Number.isFinite(min) ? min : 1 };
  }

  /**
   * 地形に沿った最短の道（A*）。from・to はマスの番号。海と、陸のかたまりの外は通らない。
   * 山・急な所・湿地は遠回りし、すでにある道（roadCell）に沿うと安い（道が合流する）。
   * extra：{ riv, near（riverCrossCells の戻り値）, wig, wmin（roadWiggle の戻り値）}。
   *   川は渡るたびに手間がかかるので、同じ川を何度も渡らずに片側を通り、渡るときは細い所をまっすぐ渡る。
   *   すでに道が渡っている所（橋）は手間なしで使える。川岸のすぐ隣は少し避ける（川と道が重ならない）
   */
  function terrainRoute(H, B, gw, gh, from, to, allowed, roadCell, maxIter, extra) {
    const N = gw * gh;
    const dist = new Float32Array(N).fill(Infinity);
    const prev = new Int32Array(N).fill(-1);
    const tx = to % gw; const ty = (to / gw) | 0;
    const ex = extra || {};
    const riv = ex.riv || null; const near = ex.near || null; const wig = ex.wig || null;
    const hk = wig ? Math.max(1, Math.min(2, +ex.wmin || 1)) : 1;
    const heur = (k) => Math.hypot((k % gw) - tx, ((k / gw) | 0) - ty) * hk;
    const cost = (k) => {
      if (allowed && !allowed[k]) return Infinity;
      const h = H[k];
      if (h <= 0) return Infinity;
      let c = 1 + Math.max(0, h - 0.35) * 40 + (h > 0.6 ? 60 : 0) + (B && B[k] === 3 ? 3 : 0) + (B && B[k] === 4 ? 1.5 : 0);
      if (wig) c *= wig[k];
      if (near && near[k]) c += 0.6;
      return c;
    };
    dist[from] = 0;
    const pq = [[heur(from), from]];
    let iter = 0;
    const lim = maxIter || 90000;
    while (pq.length && iter++ < lim) {
      const top = pq[0];
      const last = pq.pop();
      if (pq.length) {
        pq[0] = last;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1; const r = l + 1; let m = i;
          if (l < pq.length && pq[l][0] < pq[m][0]) m = l;
          if (r < pq.length && pq[r][0] < pq[m][0]) m = r;
          if (m === i) break;
          const t = pq[i]; pq[i] = pq[m]; pq[m] = t; i = m;
        }
      }
      const k = top[1];
      if (k === to) break;
      if (top[0] - heur(k) > dist[k] + 1e-6) continue; // 古い候補
      const x = k % gw; const y = (k / gw) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = x + dx; const ny = y + dy;
        if (nx < 1 || ny < 1 || nx >= gw - 1 || ny >= gh - 1) continue;
        const nk = ny * gw + nx;
        let c = cost(nk);
        if (!Number.isFinite(c)) continue;
        const onRoad = roadCell && roadCell[nk];
        if (onRoad) c *= 0.55;
        let nd = dist[k] + c * (dx && dy ? 1.4142 : 1);
        // 川を渡る手間（すでに道が渡っている所＝橋は除く）
        if (riv && riv[nk] && !onRoad) nd += riv[nk];
        if (nd < dist[nk]) {
          dist[nk] = nd;
          prev[nk] = k;
          pq.push([nd + heur(nk), nk]);
          let i = pq.length - 1;
          while (i > 0) { const p2 = (i - 1) >> 1; if (pq[p2][0] <= pq[i][0]) break; const t = pq[i]; pq[i] = pq[p2]; pq[p2] = t; i = p2; }
        }
      }
    }
    if (prev[to] < 0) return null;
    const path = [];
    for (let k = to; k >= 0; k = prev[k]) { path.push([k % gw, (k / gw) | 0]); if (k === from) break; }
    path.reverse();
    if (roadCell) {
      // すでに道のあったマスの印（道を区間に分けるとき用：roadRuns）
      path.onRoad = path.map(([x, y]) => roadCell[y * gw + x] || 0);
      path.forEach(([x, y]) => { roadCell[y * gw + x] = 1; });
    }
    return path;
  }

  /**
   * 道の経路を、まだ道のなかった区間ごとに分ける（すでにある道に入った所で止め、出た所から続ける）。
   * 合流した区間を2本重ねて描かない（少しずれた2本の点線が細い輪のように見えるのを防ぐ）。
   * 区間の端は合流点のマスを1つ含める。戻り値：[{ pts（マスの並び）, joinStart, joinEnd（端が道への合流か）}]
   */
  function roadRuns(path) {
    const on = path.onRoad;
    if (!on) return [{ pts: path, joinStart: false, joinEnd: false }];
    const n = path.length;
    // 新しく引くマスか。端（町）がすでに道の上なら、隣のマスが新しいときだけ（道に沿って町を出入りする所は引かない）
    const isNew = (i) => {
      if (!on[i]) return true;
      if (i === 0) return n > 1 && !on[1];
      if (i === n - 1) return !on[i - 1];
      return false;
    };
    const runs = [];
    let cur = null;
    for (let i = 0; i < n; i++) {
      if (isNew(i)) {
        if (!cur) { cur = { pts: [], joinStart: i > 0 }; if (i > 0) cur.pts.push(path[i - 1]); }
        cur.pts.push(path[i]);
      } else if (cur) {
        cur.pts.push(path[i]);
        cur.joinEnd = true;
        runs.push(cur);
        cur = null;
      }
    }
    if (cur) { cur.joinEnd = false; runs.push(cur); }
    return runs.filter((r) => r.pts.length >= 2);
  }

  /** 線の並び lines の上で、点 p にいちばん近い所 { d, x, y }（線がなければ null） */
  function nearestOnLines(p, lines) {
    let best = null;
    lines.forEach((ln) => {
      const q = ln.points;
      for (let i = 1; i < q.length; i++) {
        const ax = q[i - 1][0]; const ay = q[i - 1][1];
        const dx = q[i][0] - ax; const dy = q[i][1] - ay;
        const t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
        const x = ax + dx * t; const y = ay + dy * t;
        const d = Math.hypot(x - p[0], y - p[1]);
        if (!best || d < best.d) best = { d, x, y };
      }
    });
    return best;
  }
  /** 点 p を、いちばん近い道の線の上へ寄せる（maxD より遠ければそのまま） */
  function snapToLines(p, lines, maxD) {
    const best = nearestOnLines(p, lines);
    return best && best.d <= maxD ? [Math.round(best.x * 10) / 10, Math.round(best.y * 10) / 10] : p;
  }
  /**
   * 道の区間を引くか。両端ともすでにある道につながる区間で、短い（3マス半より短い）もの・すでにある道に沿うだけ（2マスより近い）のものは、
   * 道どうしの小さな近道や、少しずれて並ぶ2本目なので引かない（道はすでにつながっている）
   */
  function keepRoadRun(run, pts, lines, cell) {
    if (!run.joinStart || !run.joinEnd) return true;
    let L = 0;
    for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (L < cell * 3.5) return false;
    return !pts.every((p) => { const b = nearestOnLines(p, lines); return b && b.d <= cell * 2; });
  }

  /**
   * 世界地図の町と道（参考：手描きの世界地図では、大陸のあちこちに町が点在し、点線の道でつながる）。
   * 大きな陸のかたまりごとに、平らで住みやすい所（川の近く・海辺）に町を置き、
   * 同じ陸の首都と町を、なるべく短い道のつながり（最小全域木）で、地形に沿った点線の道で結ぶ。
   * existing：すでにある首都などの素材、avoid：避ける文字の四角
   */
  function autoWorldTowns(map, H, B, seed, existing, avoid) {
    const { gw, gh, cell } = map;
    const rnd = mulberry32(((seed >>> 0) || 1) + 77003);
    const name = makeNamer(seed + 911);
    const used = new Set((existing || []).map((st) => st.name).filter(Boolean));
    const CD = coastDistance(H, gw, gh);
    const wet = new Uint8Array(gw * gh);
    (map.lines || []).forEach((ln) => {
      if (ln.kind !== 'river') return;
      ln.points.forEach(([px, py]) => {
        const x = Math.floor(px / cell); const y = Math.floor(py / cell);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx; const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < gw && yy < gh) wet[yy * gw + xx] = 1;
        }
      });
    });
    const boxes = (avoid || []).slice();
    // 町の名前は、国名・海の名前などの文字から少し離す（続けて一つの名前に読めないように）
    const blocked = (px, py, w) => boxes.some((b) => px + w + 14 > b.x0 && px - 22 < b.x1 && py + 14 > b.y0 && py - 14 < b.y1);
    const stamps = [];
    const lines = [];
    const roadCell = new Uint8Array(gw * gh);
    // 川は渡る所を選び、平らな所もゆるく曲がる（国の地図の道と同じ）
    const RX = riverCrossCells(map, map.style && map.style.kmPerCell);
    const WG = roadWiggle(gw, gh, seed + 31, 0.9);
    const extra = { riv: RX.riv, near: RX.near, wig: WG.wig, wmin: WG.min };
    const masses = landMasses(H, gw, gh, 160);
    masses.forEach((mass) => {
      const allowed = new Uint8Array(gw * gh);
      mass.cells.forEach((k) => { allowed[k] = 1; });
      const nodes = (existing || []).filter((st) => {
        const k = Math.floor(st.y / cell) * gw + Math.floor(st.x / cell);
        return allowed[k];
      }).map((st) => ({ k: Math.min(gw * gh - 1, Math.floor(st.y / cell) * gw + Math.floor(st.x / cell)), cap: true }));
      const want = Math.max(1, Math.min(7, Math.round(mass.n / 650)));
      const span = Math.sqrt(mass.n);
      const minD = Math.max(9, span * 0.24);
      const cands = [];
      for (let i = 0; i < mass.cells.length; i += 2) {
        const k = mass.cells[i];
        const x = k % gw; const y = (k / gw) | 0;
        if (x < 4 || y < 6 || x > gw - 5 || y > gh - 7) continue;
        const h = H[k];
        if (h < 0.03 || h > 0.4) continue;
        const b = B ? B[k] : 0;
        if (b === 4 || b === 7 || b === 3) continue; // 雪原・岩山・湿地には町を置かない
        const lat = Math.abs(y / gh - 0.5) * 2;
        if (lat > 0.8) continue;
        const sl = Math.hypot(H[k + 1] - H[k - 1], H[k + gw] - H[k - gw]);
        const coastal = CD[k] > 0 && CD[k] < 4;
        const score = 1 - sl * 6 + (wet[k] ? 0.9 : 0) + (coastal ? 0.5 : 0) - (b === 2 ? 0.6 : 0) - h * 0.5 + rnd() * 0.35;
        cands.push({ k, x, y, score });
      }
      cands.sort((a, b) => b.score - a.score);
      const placed = nodes.map((n0) => ({ x: n0.k % gw, y: (n0.k / gw) | 0, k: n0.k, cap: true }));
      let made = 0;
      for (const c of cands) {
        if (made >= want) break;
        if (placed.some((q) => Math.hypot(q.x - c.x, q.y - c.y) < minD)) continue;
        const px = (c.x + 0.5) * cell; const py = (c.y + 0.5) * cell;
        let nm = name();
        for (let t = 0; t < 5 && used.has(nm); t++) nm = name();
        used.add(nm);
        const w = nm.length * 11 + 14;
        if (blocked(px, py, w)) continue;
        boxes.push({ x0: px - 8, x1: px + w, y0: py - 10, y1: py + 10 });
        placed.push({ x: c.x, y: c.y, k: c.k });
        // 大きめの町（都市）と、ふつうの町
        stamps.push({ id: sid(), a: made === 0 && mass.n > 900 ? 'sym-city' : 'sym-town', x: px, y: py, s: 0.8, r: 0, f: false, v: 0, name: nm, gen: 'town' });
        made++;
      }
      if (placed.length < 2) return;
      // 最小全域木（近い順に、まだつながっていない町を結ぶ）＋近い町どうしを1本だけ足して輪にする
      const inTree = [0];
      const edges = [];
      while (inTree.length < placed.length) {
        let best = null;
        inTree.forEach((i) => placed.forEach((q, j) => {
          if (inTree.includes(j)) return;
          const d = Math.hypot(placed[i].x - q.x, placed[i].y - q.y);
          if (!best || d < best.d) best = { i, j, d };
        }));
        inTree.push(best.j);
        edges.push(best);
      }
      if (placed.length >= 4) {
        let extra = null;
        for (let i = 0; i < placed.length; i++) for (let j = i + 1; j < placed.length; j++) {
          if (edges.some((e) => (e.i === i && e.j === j) || (e.i === j && e.j === i))) continue;
          const d = Math.hypot(placed[i].x - placed[j].x, placed[i].y - placed[j].y);
          if (d < span * 0.6 && (!extra || d < extra.d)) extra = { i, j, d };
        }
        if (extra) edges.push(extra);
      }
      edges.sort((a, b) => a.d - b.d).forEach((e) => {
        const path = terrainRoute(H, B, gw, gh, placed[e.i].k, placed[e.j].k, allowed, roadCell, 160000, extra);
        if (!path || path.length < 4) return;
        // 道（点線）。少し太めにして、縮めて見る世界地図でも読めるように。すでにある道と合流した区間は重ねて引かない
        roadRuns(path).forEach((run) => {
          const pts = rdp(run.pts, 1.3).map(([x, y]) => [Math.round((x + 0.5) * cell * 10) / 10, Math.round((y + 0.5) * cell * 10) / 10]);
          if (pts.length < 2 || !keepRoadRun(run, pts, lines, cell)) return;
          if (run.joinStart) pts[0] = snapToLines(pts[0], lines, cell * 2.5);
          if (run.joinEnd) pts[pts.length - 1] = snapToLines(pts[pts.length - 1], lines, cell * 2.5);
          lines.push({ id: sid(), kind: 'road', points: pts, name: '', w: 1.1, wobble: 0.25, gen: 'town' });
        });
      });
    });
    return { stamps, lines };
  }

  /**
   * 世界地図の仮の名前：大きな大陸に「〇〇大陸」、広い海に「〇〇海／〇〇洋」。
   * 文字は大陸の中で、なるべく山の少ない所に置く。
   */
  function autoWorldLabels(map, H, seed) {
    const { gw, gh, cell } = map;
    const name = makeNamer(seed);
    const rnd = mulberry32(((seed >>> 0) || 1) + 60013);
    const labels = [];
    const masses = landMasses(H, gw, gh, 500).slice(0, 8);
    masses.forEach((m) => {
      // 重心に近く、低めの陸のマスを探す
      let best = null;
      let bs = -Infinity;
      for (let i = 0; i < m.cells.length; i += 7) {
        const k = m.cells[i];
        const x = k % gw;
        const y = (k / gw) | 0;
        const sc = -Math.hypot(x - m.cx, (y - m.cy) * 1.3) - H[k] * 40;
        if (sc > bs) { bs = sc; best = [x, y]; }
      }
      if (!best) return;
      const size = Math.max(18, Math.min(34, Math.sqrt(m.n) * 0.55));
      labels.push({ id: sid(), x: (best[0] + 0.5) * cell, y: (best[1] + 0.5) * cell, text: name() + '大陸', style: 'region', size: Math.round(size), rotation: 0, vertical: false, curve: 0 });
    });
    // 海：陸から遠い所を、互いに離して3つまで
    const CD = coastDistance(H, gw, gh);
    const cand = [];
    for (let y = Math.floor(gh * 0.18); y < gh * 0.82; y += 3) {
      for (let x = Math.floor(gw * 0.06); x < gw * 0.94; x += 3) {
        const k = y * gw + x;
        if (H[k] <= 0) cand.push({ x, y, d: CD[k] });
      }
    }
    cand.sort((a, b) => b.d - a.d);
    const seas = [];
    for (const c of cand) {
      if (seas.length >= 3 || c.d < 12) break;
      if (seas.some((q) => Math.hypot(q.x - c.x, q.y - c.y) < gw * 0.25)) continue;
      // 端に寄せて収めたときに陸にかかる所は使わない
      {
        const hw0 = 5 * (c.d > 30 ? 24 : 20) * 0.86 + 24;
        const sx = Math.max(hw0, Math.min(gw * cell - hw0, (c.x + 0.5) * cell));
        const kx = Math.min(gw - 1, Math.max(0, Math.floor(sx / cell)));
        if (CD[c.y * gw + kx] < 8) continue;
      }
      seas.push(c);
      // 海の名前はゆるい弧に沿わせる（手描きの地図のように。北の海は上へ、南の海は下へふくらむ）。地図の端からはみ出さないように
      const text = name() + (c.d > 30 ? '洋' : '海');
      const size = c.d > 30 ? 24 : 20;
      const hw = Array.from(text).length * size * 0.86 + 24;
      const x = Math.max(hw, Math.min(gw * cell - hw, (c.x + 0.5) * cell));
      labels.push({ id: sid(), x, y: (c.y + 0.5) * cell, text, style: 'sea', size, rotation: Math.round((rnd() - 0.5) * 10), vertical: false, curve: c.y < gh * 0.5 ? 22 : -22 });
    }
    return labels;
  }

  /**
   * 国の地図の町と道：平らで川や海に近い所に、王都・町・村・港を置き、道でつなぐ。
   * 道は山や水を避けて通る（格子の最短経路）。地名は仮のカタカナ。
   */
  function autoSettlements(map, H, B, seed) {
    const { gw, gh, cell } = map;
    const rnd = mulberry32(((seed >>> 0) || 1) + 5381);
    const name = makeNamer(seed + 17);
    const CD = coastDistance(H, gw, gh);
    // 川のマス
    const wet = new Uint8Array(gw * gh);
    (map.lines || []).forEach((ln) => {
      if (ln.kind !== 'river' && ln.kind !== 'stream') return;
      ln.points.forEach(([px, py]) => {
        const x = Math.floor(px / cell);
        const y = Math.floor(py / cell);
        for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
          const xx = x + dx; const yy = y + dy;
          if (xx >= 0 && yy >= 0 && xx < gw && yy < gh) wet[yy * gw + xx] = 1;
        }
      });
    });
    const slope = (x, y) => {
      const k = y * gw + x;
      const hx = H[k + 1] - H[k - 1];
      const hy = H[k + gw] - H[k - gw];
      return Math.hypot(hx, hy);
    };
    // 本島（いちばん大きな陸）に置く
    const mass = landMasses(H, gw, gh, 200)[0];
    if (!mass) return { stamps: [], lines: [] };
    const onMain = new Uint8Array(gw * gh);
    mass.cells.forEach((k) => { onMain[k] = 1; });
    const cands = [];
    for (let i = 0; i < mass.cells.length; i += 3) {
      const k = mass.cells[i];
      const x = k % gw;
      const y = (k / gw) | 0;
      if (x < 3 || y < 3 || x > gw - 4 || y > gh - 4) continue;
      const h = H[k];
      if (h < 0.03 || h > 0.42) continue;
      const b = B ? B[k] : 0;
      if (b === 4 || b === 3 || b === 7) continue;
      const sl = slope(x, y);
      const coast = CD[k];
      let score = 1 - sl * 6 + (wet[k] ? 0.8 : 0) + (b === 8 || b === 0 ? 0.3 : 0) - h * 0.6 + rnd() * 0.25;
      cands.push({ x, y, k, score, coastal: false, coast, sl });
    }
    // 海辺（港の候補）：海から 2〜4 マスの陸
    const coastCands = [];
    for (let i = 0; i < mass.cells.length; i += 2) {
      const k = mass.cells[i];
      const x = k % gw;
      const y = (k / gw) | 0;
      if (x < 4 || y < 4 || x > gw - 5 || y > gh - 5) continue;
      if (H[k] < 0.02 || H[k] > 0.25) continue;
      const nearSea = [[3, 0], [-3, 0], [0, 3], [0, -3]].some(([dx, dy]) => H[(y + dy) * gw + x + dx] <= 0);
      if (nearSea) coastCands.push({ x, y, k, score: 1 - slope(x, y) * 5 + rnd() * 0.3 });
    }
    cands.sort((a, b) => b.score - a.score);
    coastCands.sort((a, b) => b.score - a.score);
    const placed = [];
    const far = (c, d) => placed.every((q) => Math.hypot(q.x - c.x, q.y - c.y) >= d);
    const span = Math.sqrt(mass.n);
    // 王都：点数が高く、本島の中心寄り
    let capital = null;
    let best = -Infinity;
    cands.slice(0, 400).forEach((c) => {
      const s2 = c.score - Math.hypot(c.x - mass.cx, c.y - mass.cy) / span * 1.2;
      if (s2 > best) { best = s2; capital = c; }
    });
    if (!capital) return { stamps: [], lines: [] };
    placed.push(Object.assign({ kind: 'capital' }, capital));
    const port = coastCands.find((c) => far(c, span * 0.25));
    if (port) placed.push(Object.assign({ kind: 'port' }, port));
    const nTowns = Math.max(2, Math.min(5, Math.round(span / 22)));
    for (const c of cands) { if (placed.filter((q) => q.kind === 'town').length >= nTowns) break; if (far(c, span * 0.22)) placed.push(Object.assign({ kind: 'town' }, c)); }
    const nVil = Math.max(3, Math.min(9, Math.round(span / 12)));
    for (const c of cands) { if (placed.filter((q) => q.kind === 'village').length >= nVil) break; if (far(c, span * 0.12)) placed.push(Object.assign({ kind: 'village' }, c)); }

    // 道：格子の上の最短経路（山・急な斜面は高く、水は通れない。川は渡る所を選び、平らな所もゆるく曲がる）
    const roadCell = new Uint8Array(gw * gh);
    const RX = riverCrossCells(map, (map.style && map.style.kmPerCell) || 4);
    const WG = roadWiggle(gw, gh, seed + 29, 0.9);
    const extra = { riv: RX.riv, near: RX.near, wig: WG.wig, wmin: WG.min };
    const route = (a, b) => terrainRoute(H, B, gw, gh, a.k, b.k, onMain, roadCell, 120000, extra);
    const lines = [];
    const toWorldLine = (path, kind) => {
      const simp = rdp(path, 1.2);
      return { id: sid(), kind, points: simp.map(([x, y]) => [Math.round((x + 0.5) * cell * 10) / 10, Math.round((y + 0.5) * cell * 10) / 10]), name: '', w: 1, wobble: kind === 'highway' ? 0.12 : 0.18 };
    };
    // つなぐ順：まず王都・港・町を街道で結び（幹線）、そのあと村を一番近い所へ道でつなぐ
    const byDist = (list) => list.slice().sort((p1, p2) => Math.hypot(p1.x - capital.x, p1.y - capital.y) - Math.hypot(p2.x - capital.x, p2.y - capital.y));
    const nearestOf = (q, list) => {
      let near = list[0];
      list.forEach((l) => { if (Math.hypot(l.x - q.x, l.y - q.y) < Math.hypot(near.x - q.x, near.y - q.y)) near = l; });
      return near;
    };
    // すでにある道に入った所で止め、出た所から続ける（合流した区間は先に引いた道だけ。合流点は道の線の上に寄せる）
    const addRoad = (path, kind) => {
      if (!path || path.length <= 2) return;
      roadRuns(path).forEach((run) => {
        const ln = toWorldLine(run.pts, kind);
        if (ln.points.length < 2 || !keepRoadRun(run, ln.points, lines, cell)) return;
        if (run.joinStart) ln.points[0] = snapToLines(ln.points[0], lines, cell * 2.5);
        if (run.joinEnd) ln.points[ln.points.length - 1] = snapToLines(ln.points[ln.points.length - 1], lines, cell * 2.5);
        lines.push(ln);
      });
    };
    const majors = [placed[0]];
    byDist(placed.slice(1).filter((q) => q.kind !== 'village')).forEach((q) => {
      addRoad(route(nearestOf(q, majors), q), 'highway');
      majors.push(q);
    });
    const linked = majors.slice();
    byDist(placed.filter((q) => q.kind === 'village')).forEach((q) => {
      addRoad(route(nearestOf(q, linked), q), 'road');
      linked.push(q);
    });
    const ASSET = { capital: 'castle', port: 'port', town: 'town', village: 'village' };
    const stamps = placed.map((q) => ({
      id: sid(), a: ASSET[q.kind], x: Math.round((q.x + 0.5) * cell * 10) / 10, y: Math.round((q.y + 0.5) * cell * 10) / 10,
      s: q.kind === 'capital' ? 1.5 : q.kind === 'village' ? 1 : 1.2, r: 0, f: false, v: Math.floor(rnd() * 4),
      name: q.kind === 'capital' ? '王都' + name() : q.kind === 'port' ? name() + '港' : name(), entryId: '', note: '',
    }));
    // 町と村のまわりの畑（平らな陸の上に1〜2面）
    // 道の線（区間）から近い所には置かない
    const segD = (x, y, ax, ay, bx, by) => {
      const dx = bx - ax; const dy = by - ay;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(x - (ax + dx * t), y - (ay + dy * t));
    };
    const roadAt = (x, y) => lines.some((ln) => ln.points.some((pt, i) => i > 0 && segD(x, y, ln.points[i - 1][0], ln.points[i - 1][1], pt[0], pt[1]) < 14));
    stamps.slice().forEach((st) => {
      if (st.a !== 'town' && st.a !== 'village') return;
      let n = 0;
      for (let k = 0; k < 6 && n < (st.a === 'town' ? 2 : 1); k++) {
        const side = rnd() < 0.5 ? -1 : 1;
        const fx = st.x + side * (20 + rnd() * 10);
        const fy = st.y + 6 + rnd() * 12;
        const hh = sampleH(H, gw, gh, cell, fx, fy);
        if (hh <= 0.03 || hh > 0.3 || roadAt(fx, fy)) continue;
        if (stamps.some((o) => o !== st && Math.hypot(o.x - fx, o.y - fy) < 22)) continue;
        stamps.push({ id: sid(), a: 'farm', x: Math.round(fx * 10) / 10, y: Math.round(fy * 10) / 10, s: 0.9 + rnd() * 0.2, r: 0, f: rnd() < 0.5, v: Math.floor(rnd() * 2), name: '', entryId: '', note: '' });
        n++;
      }
    });
    return { stamps, lines };
  }

  /**
   * 川を自動で引く。川の決まりは、地形学と地図づくりの資料に合わせる：
   *  ・高い所から谷を下り、海か、ほかの川か、湖に注ぐ。川は合わさるが分かれない（分かれるのは河口の三角州だけ）
   *  ・本流を引いた後、本流から少し離れた丘から支流を下らせ、本流に合わさるものだけを残す（樹枝状の水系）。
   *    支流は本流の下流の向きに、鋭い角で合わさる（上流へ向いて合わさる「逆さの合流」は避ける。
   *    合流の角は乾いた土地でおよそ45度・湿った土地でおよそ72度：Seybold, Rothman & Kirchner 2017）
   *  ・湖は、乾いた土地（砂漠・荒れ地）の湖でなければ、いちばん低い峠から川になって流れ出る（閉じた湖は乾燥地だけ）
   *  ・平らな低地では蛇行し、山あいではまっすぐに近い。蛇行の形は、向きの角が川の長さに沿って正弦で変わる曲線
   *    （sine-generated curve：Langbein & Leopold 1966）、波長は川幅のおよそ11倍（Leopold & Wolman 1960）。
   *    谷の狭い所（横が高い所）・海や湖の際・合流点の近くでは小さくする
   *  ・川幅は流域が広いほど太い（川幅 ∝ 流量^0.5：Leopold & Maddock 1953。流域の広さは上流の川の長さの合計で見積もる。
   *    川の長さの合計が流域の広さにほぼ比例する＝水系の密度が一定、という見方）。支流が合わさる所で一段太くなる（riverProfile）
   *  ・大きな川が平らな海岸に注ぐ所には、小さな三角州（分流）をつくる
   * 戻り値は川の線（ワールド座標）の配列。支流は into（注ぐ川の id）、三角州の分流は from と delta を持つ。
   * jn は合わさる支流の [線の上の位置 0〜1, 流域の割合]、t0 は始まりの太さ（湖から流れ出る川）。描くときの太さに使う。
   * ropts：{ B（土地の種類。乾いた湖の判定に使う）, debug（調べる用。流路の記録を入れて返す）}
   */
  function autoRivers(map, H, seed, count, ropts) {
    const { gw, gh, cell } = map;
    const ro = ropts || {};
    const B = ro.B || null;
    const rnd = mulberry32(((seed >>> 0) || 1) + 7177);
    const n = gw * gh;
    const owner = new Int32Array(n).fill(-1);
    const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    // 細かな凸凹で川が迷わないよう、なめらかにした高さで流れを決める（海かどうかは元の高さで見る）
    const Hs = new Float32Array(n);
    {
      const R = 2;
      const tmp = new Float32Array(n);
      for (let y = 0; y < gh; y++) {
        let acc = 0; let cnt = 0;
        for (let x = -R; x < gw + R; x++) {
          if (x + R < gw) { acc += H[y * gw + x + R]; cnt++; }
          if (x - R - 1 >= 0) { acc -= H[y * gw + x - R - 1]; cnt--; }
          if (x >= 0 && x < gw) tmp[y * gw + x] = acc / cnt;
        }
      }
      for (let x = 0; x < gw; x++) {
        let acc = 0; let cnt = 0;
        for (let y = -R; y < gh + R; y++) {
          if (y + R < gh) { acc += tmp[(y + R) * gw + x]; cnt++; }
          if (y - R - 1 >= 0) { acc -= tmp[(y - R - 1) * gw + x]; cnt--; }
          if (y >= 0 && y < gh) Hs[y * gw + x] = acc / cnt;
        }
      }
    }
    // 水のまとまり（海・湖）。地図の端に触れるもの・とても大きいもの（内海）は「海」として扱う
    const comp = new Int32Array(n).fill(-1);
    const compCells = [];
    const compSea = [];
    {
      const big = Math.max(400, n * 0.02);
      for (let i = 0; i < n; i++) {
        if (H[i] > 0 || comp[i] >= 0) continue;
        const c = compCells.length;
        const cells = [i];
        comp[i] = c;
        let edge = false;
        for (let hd = 0; hd < cells.length; hd++) {
          const k = cells[hd];
          const x = k % gw; const y = (k - x) / gw;
          if (x === 0 || y === 0 || x === gw - 1 || y === gh - 1) edge = true;
          for (const [dx, dy] of N8) {
            const nx = x + dx; const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
            const kk = ny * gw + nx;
            if (H[kk] <= 0 && comp[kk] < 0) { comp[kk] = c; cells.push(kk); }
          }
        }
        const sea = edge || cells.length >= big;
        compSea.push(sea);
        compCells.push(sea ? null : cells);
      }
    }
    // 湖：大きさ・乾いた土地かどうか・あふれ出る道（いちばん低い峠を越えて、海かほかの川まで）
    const lakes = new Map();
    const lakeOf = (c) => {
      if (lakes.has(c)) return lakes.get(c);
      const cells = compCells[c];
      let rim = 0; let dry = 0;
      const rimSeen = new Set();
      cells.forEach((k) => {
        const x = k % gw; const y = (k - x) / gw;
        for (const [dx, dy] of N8) {
          const nx = x + dx; const ny = y + dy;
          if (nx < 1 || ny < 1 || nx >= gw - 1 || ny >= gh - 1) continue;
          const kk = ny * gw + nx;
          if (H[kk] <= 0 || rimSeen.has(kk)) continue;
          rimSeen.add(kk);
          rim++;
          if (B && (B[kk] === 2 || B[kk] === 6)) dry++;
        }
      });
      const L = { c, size: cells.length, small: cells.length <= 12, dry: rim > 0 && dry / rim >= 0.5, done: false };
      lakes.set(c, L);
      return L;
    };
    /** 川が通り抜ける小さな池（乾いた土地の池は、閉じた池のまま） */
    const isPond = (k) => comp[k] >= 0 && !compSea[comp[k]] && lakeOf(comp[k]).small && !lakeOf(comp[k]).dry;
    /** その川が最後に行き着く川（支流をたどった先） */
    const terminalOf = (rid) => {
      let r = recs[rid];
      for (let guard = 0; r && r.joined >= 0 && guard < 200; guard++) r = recs[r.joined];
      return r;
    };
    /** 湖ごとの、流れ出る川 */
    const outflowOf = new Map();
    /** その川の水が湖 c に行き着くか（支流をたどり、途中の湖は流れ出る川をたどって） */
    const drainsTo = (rid, c) => {
      let t = terminalOf(rid);
      for (let guard = 0; t && guard < 32; guard++) {
        if (t.end !== 'lake') return false;
        if (t.lake === c) return true;
        const o = outflowOf.get(t.lake);
        if (o == null) return false;
        t = terminalOf(o);
      }
      return false;
    };
    /** 湖 d の水が（流れ出る川をたどって）湖 c に行き着くか */
    const lakeDrainsTo = (d, c) => d !== c && outflowOf.has(d) && drainsTo(outflowOf.get(d), c);
    /** マス k のまわり（となり8マス）に、湖 c に注ぐ川があるか（流れ出る川を、注ぐ川に沿わせないため） */
    const nearInflow = (k, c) => {
      const x = k % gw; const y = (k - x) / gw;
      for (const [dx, dy] of N8) {
        const nx = x + dx; const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const o = owner[ny * gw + nx];
        if (o >= 0 && drainsTo(o, c)) return true;
      }
      return false;
    };
    /**
     * 湖からあふれる道：水位を上げていって、最初に越える峠（いちばん低い所）を通って、海・別の水・川に着く道。
     * その湖に注いでいる川（と、いま引いている川の道 block）は越えない（水の流れが輪になるため）
     */
    const spill = (c, block) => {
      const cells = compCells[c];
      const prio = new Float64Array(n).fill(Infinity);
      const from = new Int32Array(n).fill(-1);
      const heap = [];
      const push = (k, p) => {
        heap.push([p, k]);
        let i = heap.length - 1;
        while (i > 0) { const j = (i - 1) >> 1; if (heap[j][0] <= heap[i][0]) break; [heap[i], heap[j]] = [heap[j], heap[i]]; i = j; }
      };
      const pop = () => {
        const top = heap[0];
        const last = heap.pop();
        if (heap.length) {
          heap[0] = last;
          let i = 0;
          for (;;) {
            const l = i * 2 + 1; const r = l + 1; let m = i;
            if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
            if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
            if (m === i) break;
            [heap[i], heap[m]] = [heap[m], heap[i]]; i = m;
          }
        }
        return top;
      };
      cells.forEach((k) => { prio[k] = 0; push(k, 0); });
      let goal = -1;
      let pops = 0;
      while (heap.length && pops++ < n) {
        const [p, k] = pop();
        if (p > prio[k]) continue;
        if (comp[k] !== c && (owner[k] >= 0 || (H[k] <= 0 && !isPond(k)))) { goal = k; break; }
        const x = k % gw; const y = (k - x) / gw;
        for (const [dx, dy] of N8) {
          const nx = x + dx; const ny = y + dy;
          if (nx < 1 || ny < 1 || nx >= gw - 1 || ny >= gh - 1) continue;
          const kk = ny * gw + nx;
          if (comp[kk] === c || (block && block.has(kk))) continue;
          if (owner[kk] >= 0 && drainsTo(owner[kk], c)) continue;
          // 水がこの湖へ流れてくる上流の湖にも、あふれ出さない（流れが輪になる）
          if (H[kk] <= 0 && comp[kk] >= 0 && !compSea[comp[kk]] && lakeDrainsTo(comp[kk], c)) continue;
          // 注いでいる川のすぐ横も通らない（並んで逆向きに流れる川になってしまう）
          if (H[kk] > 0 && nearInflow(kk, c)) continue;
          // 斜めの一歩で、川の斜めのつながりの間をすり抜けない（線が交わってしまう）
          if (dx && dy) {
            const o1 = owner[y * gw + nx]; const o2 = owner[ny * gw + x];
            if (o1 >= 0 && o1 === o2) continue;
            if (block && block.has(y * gw + nx) && block.has(ny * gw + x)) continue;
          }
          // 越える高さ（道のいちばん高い所）を小さく。同じなら短い道
          const np = Math.max(p, H[kk]) + (dx && dy ? 0.00035 : 0.00025);
          if (np < prio[kk]) { prio[kk] = np; from[kk] = k; push(kk, np); }
        }
      }
      if (goal < 0) return null;
      const path = [];
      for (let k = goal; k >= 0 && comp[k] !== c; k = from[k]) path.push(k);
      path.reverse();
      if (!path.length) return null;
      // 峠（道のいちばん高い所）まで。その先は、ふつうの川と同じように谷を下る
      let pass = 0;
      path.forEach((k, i) => { if (H[k] > H[path[pass]]) pass = i; });
      const first = path[0];
      // 岸のすぐ内側の湖の点（川の線を湖から始めるため）
      let lakeCell = -1;
      {
        const x = first % gw; const y = (first - x) / gw;
        for (const [dx, dy] of N8) {
          const kk = (y + dy) * gw + (x + dx);
          if (kk >= 0 && kk < n && comp[kk] === c) { lakeCell = kk; break; }
        }
      }
      return { path, pass, lakeCell };
    };
    const xy = (k) => [k % gw, Math.floor(k / gw)];
    /** 谷を下る。返り値：{ path, end:'sea'|'join'|'lake', joined, lake } か null（窪地で行き止まり） */
    const trace = (path, seen, avoid) => {
      let [x, y] = path[path.length - 1];
      for (let step = 0; step < gw * 3; step++) {
        let best = null;
        let bestH = Infinity;
        for (const [dx, dy] of N8) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 1 || ny < 1 || nx >= gw - 1 || ny >= gh - 1) continue;
          const k = ny * gw + nx;
          if (seen.has(k) || (avoid >= 0 && comp[k] === avoid)) continue;
          // 湖から流れ出る川は、その湖に注いでいる川には合わさらない（水の流れが輪になるため）
          if (avoid >= 0 && ((owner[k] >= 0 && drainsTo(owner[k], avoid)) || nearInflow(k, avoid))) continue;
          if (avoid >= 0 && H[k] <= 0 && comp[k] >= 0 && !compSea[comp[k]] && lakeDrainsTo(comp[k], avoid)) continue;
          // 斜めの一歩が、ほかの川の斜めのつながりをまたぐ：そこで合流（輪になる川なら通らない）
          let cut = -1;
          if (dx && dy) {
            const o1 = owner[y * gw + nx]; const o2 = owner[ny * gw + x];
            if (o1 >= 0 && o1 === o2) {
              if (avoid >= 0 && drainsTo(o1, avoid)) continue;
              cut = o1;
            }
          }
          // 少しだけ揺らぎを入れて、まっすぐになりすぎないようにする
          const hv = Hs[k] + (rnd() - 0.5) * 0.004 + (dx && dy ? 0.001 : 0);
          if (hv < bestH) { bestH = hv; best = [nx, ny, k, cut]; }
        }
        if (!best) return null;
        // 窪地で上りになる場合も、少しなら越える（それ以上は諦める）
        if (bestH > Hs[y * gw + x] + 0.04) return null;
        if (best[3] >= 0) {
          // またぐ前に、その川のマスへ入って合流する
          path.push([best[0], y]);
          return { path, end: 'join', joined: best[3] };
        }
        [x, y] = best;
        const k = best[2];
        seen.add(k);
        path.push([x, y]);
        if (owner[k] >= 0) return { path, end: 'join', joined: owner[k] };
        if (H[k] <= 0) {
          const c = comp[k];
          if (compSea[c]) return { path, end: 'sea' };
          // 小さな池は、そのまま通り抜ける（池から出る所までも谷を下るのと同じ）
          if (isPond(k)) continue;
          return { path, end: 'lake', lake: c };
        }
      }
      return null;
    };
    /** 行きつ戻りつした輪（近くに戻ってくる部分）を切り取る */
    const cutLoops = (path) => {
      for (let i = 0; i < path.length; i++) {
        let cut = -1;
        for (let j = path.length - 1; j > i + 2; j--) {
          if (Math.abs(path[j][0] - path[i][0]) <= 1 && Math.abs(path[j][1] - path[i][1]) <= 1) { cut = j; break; }
        }
        if (cut > 0) path.splice(i + 1, cut - i - 1);
      }
      return path;
    };
    const sources = [];
    for (let i = 0; i < 4000 && sources.length < 400; i++) {
      const x = 2 + Math.floor(rnd() * (gw - 4));
      const y = 2 + Math.floor(rnd() * (gh - 4));
      const h = H[y * gw + x];
      if (h > 0.5 && h < 0.85) sources.push({ x, y, h });
    }
    sources.sort((a, b) => b.h - a.h);
    const want = count || Math.max(3, Math.round((gw * gh) / 9000));
    const recs = [];
    const picked = [];
    let mains = 0;
    const accept = (res, extra) => {
      const id = recs.length;
      res.path.forEach(([px, py]) => {
        const k = py * gw + px;
        if (H[k] > 0) owner[k] = id;
        else if (isPond(k)) compCells[comp[k]].forEach((kk) => { if (owner[kk] < 0) owner[kk] = id; });
      });
      recs.push(Object.assign({ id, path: res.path, end: res.end, joined: res.end === 'join' ? res.joined : -1, lake: res.end === 'lake' ? res.lake : -1, t0: 0, from: -1 }, extra || {}));
      if (extra && extra.outOf != null) outflowOf.set(extra.outOf, id);
      return id;
    };
    // 湖から流れ出る川（湖ごとに1本）。その先がまた湖なら、そこからも
    const outflow = (c, depth) => {
      const L = lakeOf(c);
      if (L.done || L.dry || L.small || depth > 6) return;
      L.done = true;
      const sp = spill(c);
      if (!sp) return;
      const seen = new Set(compCells[c]);
      const path = [];
      if (sp.lakeCell >= 0) path.push(xy(sp.lakeCell));
      const upTo = sp.path.slice(0, sp.pass + 1);
      upTo.forEach((kk) => { seen.add(kk); path.push(xy(kk)); });
      const g = sp.path[sp.pass];
      let res;
      const endAt = (e, p) => (owner[e] >= 0 ? { path: p, end: 'join', joined: owner[e] } : compSea[comp[e]] ? { path: p, end: 'sea' } : { path: p, end: 'lake', lake: comp[e] });
      if (sp.pass === sp.path.length - 1 && (owner[g] >= 0 || (H[g] <= 0 && !isPond(g)))) {
        res = endAt(g, path);
      } else {
        // 谷を下る（下りきれなかったときの道は捨てるので、写しで試す）
        res = trace(path.slice(), seen, c);
        if (!res) {
          // 谷を下りきれないときは、あふれる道をそのまま使う
          const all = path.concat(sp.path.slice(sp.pass + 1).map(xy));
          res = endAt(sp.path[sp.path.length - 1], all);
        }
      }
      cutLoops(res.path);
      if (res.path.length < 3) return;
      // 上流の湖へ注ぐと水の流れが輪になる：その湖は閉じた湖のままにする（あふれる道でも避けているので、念のため）
      if (res.end === 'lake' && (res.lake === c || lakeDrainsTo(res.lake, c))) return;
      accept(res, { t0: 0.35, outOf: c });
      if (res.end === 'lake') outflow(res.lake, depth + 1);
    };
    for (const src of sources) {
      if (mains >= want) break;
      if (owner[src.y * gw + src.x] >= 0) continue;
      if (picked.some((q) => Math.hypot(q.x - src.x, q.y - src.y) < Math.max(gw, gh) * 0.12)) continue;
      const res = trace([[src.x, src.y]], new Set([src.y * gw + src.x]), -1);
      if (!res || res.path.length < 14) continue;
      cutLoops(res.path);
      if (res.path.length < 10) continue;
      accept(res);
      picked.push(src);
      mains++;
      if (res.end === 'lake') outflow(res.lake, 0);
    }
    // ── 支流：本流から少し離れた高い所から谷を下り、本流（か湖）に合わさる川。木の枝のような水系（樹枝状）になる ──
    // 川は下流で合わさるだけで、分かれない（分かれるのは三角州だけ）。砂漠からは出さない（乾いた土地は川が少ない）
    if (recs.length) {
      const span0 = Math.max(gw, gh);
      // 川までの近さ（マス数）。川のすぐ横から出る支流は、本流と並んで流れてしまう
      const dist = new Uint8Array(n).fill(255);
      const spread = (seeds) => {
        const q = seeds.slice();
        q.forEach((k) => { dist[k] = 0; });
        for (let hd = 0; hd < q.length; hd++) {
          const k = q[hd];
          const d = dist[k] + 1;
          if (d > 14) continue;
          const x = k % gw; const y = (k - x) / gw;
          for (const [dx, dy] of N8) {
            const nx = x + dx; const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
            const kk = ny * gw + nx;
            if (dist[kk] > d) { dist[kk] = d; q.push(kk); }
          }
        }
      };
      const ownedBy = (from) => {
        const s = [];
        for (let i = from; i < recs.length; i++) recs[i].path.forEach(([px, py]) => s.push(py * gw + px));
        return s;
      };
      spread(ownedBy(0));
      const cand = [];
      for (let i = 0; i < 8000 && cand.length < 600; i++) {
        const x = 2 + Math.floor(rnd() * (gw - 4));
        const y = 2 + Math.floor(rnd() * (gh - 4));
        const k = y * gw + x;
        const h = H[k];
        if (h > 0.2 && h < 0.85 && dist[k] >= 5 && dist[k] <= 14 && !(B && B[k] === 2)) cand.push({ x, y, h, k });
      }
      cand.sort((a, b) => b.h - a.h);
      const maxT = Math.max(2, Math.round(want * 0.8));
      const joins = new Map();
      const tp = [];
      let added = 0;
      for (const c of cand) {
        if (added >= maxT) break;
        if (owner[c.k] >= 0 || dist[c.k] < 5) continue;
        if (tp.some((q) => Math.hypot(q.x - c.x, q.y - c.y) < span0 * 0.07)) continue;
        const res = trace([[c.x, c.y]], new Set([c.k]), -1);
        if (!res || (res.end !== 'join' && res.end !== 'lake')) continue;
        cutLoops(res.path);
        const len = res.path.length;
        if (len < 9) continue;
        // 本流のすぐ横を長く並んで流れるものは、支流にしない
        let close = 0;
        for (let i = 0; i < len - 3; i++) { const [px, py] = res.path[i]; if (dist[py * gw + px] <= 2) close++; }
        if (close > (len - 3) * 0.3) continue;
        if (res.end === 'join') {
          // 本流の源のすぐそば（二股に分かれて見える）・河口のすぐそばには合わさらない。1本の川に合わさる支流は間をあけて、長さに応じて3本まで
          const tg = recs[res.joined];
          const [jx, jy] = res.path[len - 1];
          let ji = -1; let bd = Infinity;
          tg.path.forEach(([px, py], i) => { const d = Math.abs(px - jx) + Math.abs(py - jy); if (d < bd) { bd = d; ji = i; } });
          if (ji < 5 || ji > tg.path.length - 4) continue;
          // 本流の上流へ向かって合わさる形（逆向きの「かえし」になる合流）は作らない。合流の角は鋭いのがふつう
          {
            const a = res.path[Math.max(0, len - 4)];
            const b0 = tg.path[Math.max(0, ji - 3)]; const b1 = tg.path[Math.min(tg.path.length - 1, ji + 3)];
            const tx = jx - a[0]; const ty = jy - a[1]; const mx = b1[0] - b0[0]; const my = b1[1] - b0[1];
            const cs = (tx * mx + ty * my) / ((Math.hypot(tx, ty) * Math.hypot(mx, my)) || 1);
            if (cs < Math.cos(95 * Math.PI / 180)) continue;
          }
          const js = joins.get(tg.id) || [];
          if (js.length >= Math.min(3, 1 + Math.floor(tg.path.length / 35))) continue;
          if (js.some((q) => Math.abs(q - ji) < 6)) continue;
          js.push(ji);
          joins.set(tg.id, js);
        } else if (lakeOf(res.lake).small) continue;
        const before = recs.length;
        accept(res);
        tp.push(c);
        added++;
        if (res.end === 'lake') outflow(res.lake, 0);
        spread(ownedBy(before));
      }
    }
    if (!recs.length) return [];
    // 調べる用：川の流路の記録（テストで、水の流れが輪になっていないかなどを確かめる）
    if (ro.debug) { ro.debug.recs = recs; ro.debug.comp = comp; ro.debug.compSea = compSea; }

    // ── 流域の広さ（上流の川の長さの合計）から川幅を決める ──
    const lenOf = (p) => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; };
    const kids = recs.map(() => []);
    recs.forEach((r) => {
      if (r.joined >= 0) kids[r.joined].push(r.id);
      if (r.lake >= 0) recs.forEach((o) => { if (o.outOf === r.lake) kids[o.id].push(r.id); });
    });
    const drain = new Float64Array(recs.length).fill(-1);
    const drainOf = (i, depth) => {
      if (drain[i] >= 0) return drain[i];
      if (depth > 64) return lenOf(recs[i].path);
      let s = lenOf(recs[i].path);
      kids[i].forEach((j) => { if (j !== i) s += drainOf(j, depth + 1); });
      drain[i] = s;
      return s;
    };
    const span = Math.max(gw, gh);
    recs.forEach((r) => {
      const d = drainOf(r.id, 0);
      r.kind = r.joined >= 0 ? 'stream' : 'river';
      r.w = r.kind === 'river'
        ? Math.round((1.25 + 0.85 * Math.min(1, Math.sqrt(d / (span * 0.9)))) * 100) / 100
        : Math.round((0.85 + 0.45 * Math.min(1, Math.sqrt(d / (span * 0.6)))) * 100) / 100;
      r.lid = sid();
    });
    // 川幅の変わり方（riverProfile）：支流が合わさる所（本流の流路の上の位置 0〜1）と、その流域の割合。
    // ここでは格子の流路で見積もる（蛇行の波長に使う）。描くための位置は、形を決めた後で測り直す
    const pathFrac = (r, x, y) => {
      const P = r.path;
      let bi = 0; let bd = Infinity;
      P.forEach(([px, py], i) => { const d = Math.hypot(px - x, py - y); if (d < bd) { bd = d; bi = i; } });
      let L = 0; let Li = 0;
      for (let i = 1; i < P.length; i++) { L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (i === bi) Li = L; }
      return L > 0 ? Li / L : 1;
    };
    recs.forEach((r) => { r.jn = []; });
    recs.forEach((r) => {
      if (r.joined < 0 || !recs[r.joined]) return;
      const tg = recs[r.joined];
      const [ex, ey] = r.path[r.path.length - 1];
      tg.jn.push([pathFrac(tg, ex, ey), drain[r.id] / (drain[tg.id] || 1)]);
    });
    // 湖から流れ出る川は、湖に注ぐ川の水を受けて、始めから太い（始まりの太さ ＝ √(湖より上の流域の割合)）
    recs.forEach((r) => {
      if (r.outOf == null) return;
      let up = 0;
      recs.forEach((o) => { if (o.lake === r.outOf && o.id !== r.id) up += drain[o.id]; });
      r.t0 = Math.round(Math.sqrt(Math.max(0.06, Math.min(0.6, up / (drain[r.id] || 1)))) * 100) / 100;
    });

    // ── 形：なめらかにし、合流をととのえ、平らな所で蛇行させる（マス単位の座標で） ──
    const SG = 2;
    const segs = new Map();
    const bucket = (x, y) => (Math.floor(x / SG) + 64) * 8192 + (Math.floor(y / SG) + 64);
    const addSegs = (P, rid) => {
      for (let i = 0; i + 1 < P.length; i++) {
        const a = P[i]; const b = P[i + 1];
        const x0 = Math.floor(Math.min(a[0], b[0]) / SG); const x1 = Math.floor(Math.max(a[0], b[0]) / SG);
        const y0 = Math.floor(Math.min(a[1], b[1]) / SG); const y1 = Math.floor(Math.max(a[1], b[1]) / SG);
        for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
          const key = (gx + 64) * 8192 + (gy + 64);
          if (!segs.has(key)) segs.set(key, []);
          segs.get(key).push([a[0], a[1], b[0], b[1], rid, i]);
        }
      }
    };
    /** 線分 ab が、すでに引いた川と交わるか。skip(rid, i) が真の区間は数えない。交わる所 { t, rid, i, x, y } */
    const hitSegs = (a, b, skip) => {
      const x0 = Math.floor(Math.min(a[0], b[0]) / SG); const x1 = Math.floor(Math.max(a[0], b[0]) / SG);
      const y0 = Math.floor(Math.min(a[1], b[1]) / SG); const y1 = Math.floor(Math.max(a[1], b[1]) / SG);
      let best = null;
      for (let gy = y0; gy <= y1; gy++) for (let gx = x0; gx <= x1; gx++) {
        const list = segs.get((gx + 64) * 8192 + (gy + 64));
        if (!list) continue;
        for (const s of list) {
          if (skip && skip(s[4], s[5])) continue;
          const r = segCross(a[0], a[1], b[0], b[1], s[0], s[1], s[2], s[3]);
          if (r && (!best || r[0] < best.t)) best = { t: r[0], rid: s[4], i: s[5], x: a[0] + (b[0] - a[0]) * r[0], y: a[1] + (b[1] - a[1]) * r[0] };
        }
      }
      return best;
    };
    const finals = [];
    const onLandAt = (x, y) => {
      const xi = Math.max(0, Math.min(gw - 1, Math.round(x)));
      const yi = Math.max(0, Math.min(gh - 1, Math.round(y)));
      return H[yi * gw + xi] > 0;
    };
    const smooth = (path) => {
      let pts = rdp(path, 0.9);
      for (let it = 0; it < 2; it++) {
        const q = [pts[0]];
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          q.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
        }
        q.push(pts[pts.length - 1]);
        pts = q;
      }
      return pts;
    };
    /** 支流 P の終わりの向きと、本流 Q の（源からの長さ s の所での）下流の向きとのなす角（度） */
    const joinAngle = (P, Q, QC, s) => {
      const C = cumLen(P);
      const L = C[C.length - 1];
      const end = P[P.length - 1];
      const a = atLen(P, C, Math.max(0, L - 2));
      const m = dirAt(Q, QC, s, 1.5);
      const ax = end[0] - a.x; const ay = end[1] - a.y; const al = Math.hypot(ax, ay) || 1;
      return Math.acos(Math.max(-1, Math.min(1, (ax * m[0] + ay * m[1]) / al))) * 180 / Math.PI;
    };
    /** 支流の終わりを、本流の下流の向きに鋭い角（およそ45度）で合わさる形にする */
    const fixConfluence = (P, Q, rid, target) => {
      const C = cumLen(P);
      const L = C[C.length - 1];
      const QC = cumLen(Q);
      const QL = QC[QC.length - 1];
      const end = P[P.length - 1];
      const near = nearestOn(Q, QC, end[0], end[1]);
      if (!near) return P;
      const m = dirAt(Q, QC, near.s, 1.5);
      const a = atLen(P, C, L - 2);
      const ax = end[0] - a.x; const ay = end[1] - a.y; const al = Math.hypot(ax, ay) || 1;
      const ang = Math.acos(Math.max(-1, Math.min(1, (ax * m[0] + ay * m[1]) / al)));
      if (ang <= 75 * Math.PI / 180) return P;
      // 合わさる所を少しずつ下流へずらし、支流の終わりを曲げ直す（終わりの向きは本流に対して45度か60度）
      for (const ld of [2, 3.5, 5, 6.5, 8, 10, 12, 14]) {
        const sX = near.s + ld;
        if (sX > QL - 1) break;
        const X2 = atLen(Q, QC, sX);
        const m2 = dirAt(Q, QC, sX, 1.5);
        for (const la of [2.5, 4, 5.5]) {
          if (la > L - 2) break;
          const A0 = atLen(P, C, L - la);
          const dA = dirAt(P, C, L - la, 0.75);
          const side = Math.sign(m2[0] * (A0.y - X2.y) - m2[1] * (A0.x - X2.x)) || 1;
          const snx = -m2[1] * side; const sny = m2[0] * side;
          for (const [ca, sa] of [[Math.SQRT1_2, Math.SQRT1_2], [0.5, 0.866]]) {
            const ex = m2[0] * ca - snx * sa; const ey = m2[1] * ca - sny * sa;
            const d = Math.hypot(X2.x - A0.x, X2.y - A0.y);
            for (const kc of [0.38, 0.25]) {
              const p1 = [A0.x + dA[0] * d * kc, A0.y + dA[1] * d * kc];
              const p2 = [X2.x - ex * d * kc, X2.y - ey * d * kc];
              const tail = [];
              for (let q = 1; q <= 12; q++) {
                const t = q / 12; const u = 1 - t;
                tail.push([
                  u * u * u * A0.x + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * X2.x,
                  u * u * u * A0.y + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * X2.y,
                ]);
              }
              let ok = true;
              let prev = [A0.x, A0.y];
              for (let q = 0; q < tail.length && ok; q++) {
                const pt = tail[q];
                if (q < tail.length - 1 && !onLandAt(pt[0], pt[1])) ok = false;
                // 本流やほかの川を、合わさる所より手前で横切らない
                const hit = hitSegs(prev, pt, (r2) => r2 === rid);
                if (hit && !(q === tail.length - 1 && hit.rid === target && hit.t > 0.6)) ok = false;
                prev = pt;
              }
              if (ok) return P.slice(0, A0.i + 1).concat([[A0.x, A0.y]], tail);
            }
          }
        }
      }
      return P;
    };
    recs.forEach((r) => {
      let P = smooth(r.path);
      // 外へ流れ出る川は湖の中の点から始まる：まわりの川と交わるかは、岸を出てから調べる
      // ほかの川に（すでに引いた形の上で）初めて出会う所で合流させる
      {
        const C0 = cumLen(P);
        let hit = null;
        const skip = r.outOf != null ? (rid) => rid >= 0 && drainsTo(rid, r.outOf) : null;
        for (let i = 0; i + 1 < P.length; i++) {
          if (C0[i + 1] < 1) continue;
          const h = hitSegs(P[i], P[i + 1], skip);
          if (h) { hit = Object.assign(h, { si: i }); break; }
        }
        if (hit) {
          P = P.slice(0, hit.si + 1).concat([[hit.x, hit.y]]);
          r.joined = hit.rid;
          r.end = 'join';
        } else if (r.end === 'join' && finals[r.joined]) {
          const Q = finals[r.joined];
          const e = P[P.length - 1];
          const near = nearestOn(Q, cumLen(Q), e[0], e[1]);
          if (near && near.d < 6) {
            if (near.d < 0.35) P[P.length - 1] = [near.x, near.y];
            else P.push([near.x, near.y]);
          }
        }
      }
      if (r.end === 'join' && finals[r.joined]) P = fixConfluence(P, finals[r.joined], r.id, r.joined);
      // 合わさる所が本流の河口のすぐそばで、鋭い角で合わさる形にできなかったときは、支流もそのまま海・湖へ注がせる
      if (r.end === 'join' && finals[r.joined] && (recs[r.joined].end === 'sea' || recs[r.joined].end === 'lake')) {
        const tg = recs[r.joined];
        const Q = finals[r.joined];
        const QC = cumLen(Q);
        const e = P[P.length - 1];
        const q = nearestOn(Q, QC, e[0], e[1]);
        if (q && P.length >= 2 && q.s > QC[QC.length - 1] - 2.5 && joinAngle(P, Q, QC, q.s) > 75) {
          const [tx, ty] = tg.path[tg.path.length - 1];
          const wc = comp[ty * gw + tx];
          // 本流から少し手前に戻った点から、いちばん近い（同じ海・湖の）水のマスへ向かう
          const prev = P[P.length - 2];
          const m = [(e[0] + prev[0]) / 2, (e[1] + prev[1]) / 2];
          let best = null;
          for (let dy = -3; dy <= 3; dy++) {
            for (let dx = -3; dx <= 3; dx++) {
              const x = Math.round(m[0]) + dx; const y = Math.round(m[1]) + dy;
              if (x < 0 || y < 0 || x >= gw || y >= gh || H[y * gw + x] > 0 || comp[y * gw + x] !== wc) continue;
              const d = Math.hypot(x - m[0], y - m[1]);
              if (best && d >= best.d) continue;
              if (hitSegs(m, [x, y], (rid) => rid === r.id)) continue;
              best = { x, y, d };
            }
          }
          if (best) {
            P = P.slice(0, -1).concat([m, [best.x, best.y]]);
            r.end = tg.end;
            r.lake = tg.lake;
            r.joined = -1;
            r.stream = true;
          }
        }
      }
      r.kind = r.joined >= 0 || r.stream ? 'stream' : 'river';
      // 蛇行（描くときの川幅：drawPath と同じ太さの変わり方。マス単位）
      const wpx = r.kind === 'river' ? (t) => (0.7 + 2.5 * t) * r.w : (t) => (0.5 + 0.9 * t) * r.w;
      const prof = riverProfile(r.jn, r.t0, 0.05);
      const target = r.joined;
      const mo = {
        H, Hs, gw, gh,
        width: (t) => wpx(prof(r.t0 < 1 ? (t - r.t0) / (1 - r.t0) : 1)) / cell,
        t0: r.t0,
        omega: (1.12 + rnd() * 0.3) * (r.kind === 'stream' ? 0.85 : 1),
        phase: rnd() * Math.PI * 2,
        noise: rnd() * 100,
        skew: (rnd() < 0.5 ? -1 : 1) * (0.02 + rnd() * 0.03),
        flatness: rnd() * 0.01,
        startFade: r.outOf != null ? 1.5 : 2.5,
        endFade: r.end === 'join' ? 2.5 : 1.5,
        endFree: r.end === 'join' ? 0.5 : 1.5,
        cross: (a, b, u, U) => !!hitSegs(a, b, (rid) => rid === r.id || (rid === target && u > U - 1.5)),
        // ほかの川の通り道（まだ形を決めていない川も含む）には、蛇行で入り込まない
        occupied: (x, y, u, U) => {
          const xi = Math.max(0, Math.min(gw - 1, Math.round(x)));
          const yi = Math.max(0, Math.min(gh - 1, Math.round(y)));
          const ow = owner[yi * gw + xi];
          return ow >= 0 && ow !== r.id && !(ow === target && u > U - 2.5);
        },
      };
      let M = null;
      for (let tries = 0; tries < 3 && !M; tries++) {
        M = meanderPath(P, mo);
        mo.omega *= 0.65;
      }
      if (!M) M = P;
      // 点を間引く（形は保つ）。長い区間には点を足して、ほかの処理（名前・橋・切り抜き）で使いやすく
      let T = rdp(M, 0.08);
      const capped = [T[0]];
      for (let i = 1; i < T.length; i++) {
        const a = capped[capped.length - 1]; const b = T[i];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const k = Math.ceil(L / 1.5);
        for (let q = 1; q < k; q++) capped.push([a[0] + (b[0] - a[0]) * q / k, a[1] + (b[1] - a[1]) * q / k]);
        capped.push(b);
      }
      T = capped;
      finals[r.id] = T;
      addSegs(T, r.id);
    });
    // 描くための合流の位置：支流の終わりが、本流の形の上のどこにあるか（源からの長さ。マス単位）
    const jnAt = recs.map(() => []);
    recs.forEach((r) => {
      if (r.joined < 0 || !finals[r.joined] || !finals[r.id]) return;
      const Q = finals[r.joined];
      const e = finals[r.id][finals[r.id].length - 1];
      const q = nearestOn(Q, cumLen(Q), e[0], e[1]);
      if (q) jnAt[r.joined].push([q.s, drain[r.id] / (drain[r.joined] || 1)]);
    });

    // ── 三角州：流域のいちばん広い、海に注ぐ大きな川が、平らな低い海岸に出る所で、左右に分流を出す ──
    const deltas = [];
    {
      let big = null;
      recs.forEach((r) => { if (r.end === 'sea' && r.joined < 0 && (!big || drain[r.id] > drain[big.id])) big = r; });
      if (big && drain[big.id] >= span * 0.26) {
        const F = finals[big.id];
        const FC = cumLen(F);
        const L = FC[FC.length - 1];
        const D = Math.max(7, Math.min(13, Math.round(span * 0.03)));
        let flat = L > D * 2.5;
        for (let s = L - D * 2; s < L && flat; s += 1) {
          const p = atLen(F, FC, s);
          if (bilin(Hs, gw, gh, p.x, p.y) > 0.12) flat = false;
        }
        if (flat) {
          const Bp = atLen(F, FC, L - D);
          const dm = dirAt(F, FC, L - D * 0.5, D * 0.5);
          const near = (x, y) => { const q = nearestOn(F, FC, x, y); return q ? q.d : 99; };
          // 分流が、分かれる所（本流の上）以外で、本流・ほかの分流・川と交わるか
          const crosses = (a, b) => {
            const h = hitSegs(a, b, null);
            return !!h && Math.hypot(h.x - Bp.x, h.y - Bp.y) > 0.6;
          };
          // 分流は扇のように開いて、短い距離で海に届くものだけ（海岸に沿って長く伸びるものは作らない）
          for (const side of [1, -1]) {
            let done = null;
            for (const deg of [32, 42, 24, 52]) {
              const ar = deg * Math.PI / 180 * side;
              const dd = [dm[0] * Math.cos(ar) - dm[1] * Math.sin(ar), dm[0] * Math.sin(ar) + dm[1] * Math.cos(ar)];
              // 分流の向きに進んで、最初に海に出る所
              let E = null;
              for (let q = 1; q <= D * 1.7 * 2; q++) {
                const x = Bp.x + dd[0] * q * 0.5; const y = Bp.y + dd[1] * q * 0.5;
                if (!onLandAt(x, y)) { E = [x, y]; break; }
              }
              if (!E) continue;
              const dE = Math.hypot(E[0] - Bp.x, E[1] - Bp.y);
              if (dE < D * 0.6) continue;
              // 分かれてすぐ本流から離れていくよう、始まりの向きは本流と分流の向きの間。終わりは海へまっすぐ
              const hx = dm[0] + dd[0]; const hy = dm[1] + dd[1]; const hl = Math.hypot(hx, hy) || 1;
              const p0 = [Bp.x, Bp.y];
              const p1 = [Bp.x + hx / hl * dE * 0.33, Bp.y + hy / hl * dE * 0.33];
              const p3 = [E[0] + dd[0] * 0.6, E[1] + dd[1] * 0.6];
              const p2 = [p3[0] - dd[0] * dE * 0.33, p3[1] - dd[1] * dE * 0.33];
              const pts = [];
              const steps = Math.max(12, Math.ceil(dE * 2));
              for (let q = 0; q <= steps; q++) {
                const t = q / steps; const u = 1 - t;
                pts.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]);
              }
              const out = [pts[0]];
              let ok = false;
              let run = 0;
              for (let q = 1; q < pts.length; q++) {
                const pt = pts[q];
                run += Math.hypot(pt[0] - out[out.length - 1][0], pt[1] - out[out.length - 1][1]);
                // 分かれた所から少しずつ本流から離れる（5マス先で2マス以上：太い本流と並んで見えないように）
                if (near(pt[0], pt[1]) < Math.min(2, (run - 1.5) * 0.6)) break;
                if (crosses(out[out.length - 1], pt)) break;
                out.push(pt);
                if (!onLandAt(pt[0], pt[1])) { ok = run > D * 0.6; break; }
              }
              if (ok) { done = out; break; }
            }
            if (done) {
              // ゆるく曲げる（細い川の蛇行と同じ考え方で、振れ幅は小さく）
              const mo = {
                H, Hs, gw, gh, width: () => 0.4, t0: 0.5, omega: 0.75, phase: rnd() * Math.PI * 2, noise: rnd() * 100,
                skew: 0, flatness: 0, startFade: 2, endFade: 1, endFree: 1,
                cross: (a, b) => crosses(a, b),
                occupied: null,
              };
              const Mq = meanderPath(done, mo);
              const fin = Mq ? rdp(Mq, 0.08) : done;
              addSegs(fin, -1 - deltas.length);
              deltas.push(fin);
            }
          }
        }
        if (deltas.length) big.delta = true;
      }
    }

    // ── ワールド座標の線にする ──
    const toWorld = (P) => P.map(([px, py]) => [Math.round((px + 0.5) * cell * 10) / 10, Math.round((py + 0.5) * cell * 10) / 10]);
    const extend = (W, k) => {
      // 海・湖側の端は、少し水の中まで伸ばす（岸で切れずに自然に流れ込む）
      const b = W[W.length - 1];
      let a = W[W.length - 2];
      for (let i = W.length - 2; i >= 0; i--) { a = W[i]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) >= cell * 2) break; }
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      // 伸ばした先が、岸の小さな出っ張りや小島（陸）にかかるときは、短くする（だめなら伸ばさない）
      for (const kk of [k, k * 0.6, k * 0.3]) {
        const p = [Math.round((b[0] + (b[0] - a[0]) / l * cell * kk) * 10) / 10, Math.round((b[1] + (b[1] - a[1]) / l * cell * kk) * 10) / 10];
        if (!onLandAt(p[0] / cell - 0.5, p[1] / cell - 0.5)) { W.push(p); break; }
      }
      return W;
    };
    const lines = recs.map((r) => {
      let W = toWorld(finals[r.id]);
      if (r.end === 'sea' || r.end === 'lake') W = extend(W, r.end === 'sea' ? 1.2 : 0.8);
      const ln = { id: r.lid, kind: r.kind, points: W, name: '', w: r.w, wobble: 0.15 };
      if (r.joined >= 0 && recs[r.joined]) ln.into = recs[r.joined].lid;
      if (r.t0) ln.t0 = r.t0;
      // 合流する支流（線の長さに対する位置, 流域の割合）。これがある線は、合流の下流で太くなる（描くときの riverProfile）
      const FC = cumLen(finals[r.id]);
      const Lg = FC[FC.length - 1] + (r.end === 'sea' ? 1.2 : r.end === 'lake' ? 0.8 : 0);
      ln.jn = jnAt[r.id]
        .map(([s, a]) => [Math.round(Math.min(1, s / (Lg || 1)) * 1000) / 1000, Math.round(a * 100) / 100])
        .filter((j) => j[1] > 0)
        .sort((a, b) => a[0] - b[0]);
      return ln;
    });
    const main = recs.find((r) => r.delta);
    deltas.forEach((P) => {
      lines.push({ id: sid(), kind: 'stream', points: extend(toWorld(P), 1), name: '', w: Math.round(main.w * 0.7 * 100) / 100, wobble: 0.2, from: main.lid, delta: true, t0: 0.45 });
    });
    return lines;
  }

  /** 2つの線分が交われば、[1本目の上の位置, 2本目の上の位置]（0〜1）を返す */
  function segCross(ax, ay, bx, by, cx, cy, dx, dy) {
    const r1x = bx - ax; const r1y = by - ay;
    const r2x = dx - cx; const r2y = dy - cy;
    const den = r1x * r2y - r1y * r2x;
    if (Math.abs(den) < 1e-12) return null;
    const t = ((cx - ax) * r2y - (cy - ay) * r2x) / den;
    const u = ((cx - ax) * r1y - (cy - ay) * r1x) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null;
  }
  /** 折れ線の累積の長さ */
  function cumLen(P) {
    const c = new Float64Array(P.length);
    for (let i = 1; i < P.length; i++) c[i] = c[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    return c;
  }
  /** 折れ線の、はじめから長さ s の所の点（x, y）と、その区間の向き（tx, ty）、区間の番号 i */
  function atLen(P, C, s) {
    const L = C[C.length - 1];
    const ss = Math.max(0, Math.min(L, s));
    let lo = 0; let hi = P.length - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (C[mid] <= ss) lo = mid; else hi = mid; }
    const a = P[lo]; const b = P[hi];
    const seg = C[hi] - C[lo];
    const f = seg > 0 ? (ss - C[lo]) / seg : 0;
    const dx = b[0] - a[0]; const dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1;
    return { x: a[0] + dx * f, y: a[1] + dy * f, tx: dx / l, ty: dy / l, i: lo };
  }
  /** 長さ s の所の、前後 r をならした向き */
  function dirAt(P, C, s, r) {
    const a = atLen(P, C, s - r); const b = atLen(P, C, s + r);
    const dx = b.x - a.x; const dy = b.y - a.y; const l = Math.hypot(dx, dy);
    if (l < 1e-9) { const c = atLen(P, C, s); return [c.tx, c.ty]; }
    return [dx / l, dy / l];
  }
  /** 点から折れ線へのいちばん近い点 { x, y, d, s（はじめからの長さ）, i } */
  function nearestOn(P, C, x, y) {
    let best = null;
    for (let i = 0; i + 1 < P.length; i++) {
      const a = P[i]; const b = P[i + 1];
      const dx = b[0] - a[0]; const dy = b[1] - a[1];
      const L2 = dx * dx + dy * dy;
      const f = L2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L2)) : 0;
      const px = a[0] + dx * f; const py = a[1] + dy * f;
      const d = Math.hypot(px - x, py - y);
      if (!best || d < best.d) best = { x: px, y: py, d, s: C[i] + Math.sqrt(L2) * f, i };
    }
    return best;
  }
  /** 格子の値を、マスの中心を結んでなめらかに読む（x, y はマス単位） */
  function bilin(A, gw, gh, x, y) {
    const x0 = Math.max(0, Math.min(gw - 1, Math.floor(x)));
    const y0 = Math.max(0, Math.min(gh - 1, Math.floor(y)));
    const x1 = Math.min(gw - 1, x0 + 1);
    const y1 = Math.min(gh - 1, y0 + 1);
    const fx = Math.max(0, Math.min(1, x - x0));
    const fy = Math.max(0, Math.min(1, y - y0));
    const a = A[y0 * gw + x0] * (1 - fx) + A[y0 * gw + x1] * fx;
    const b = A[y1 * gw + x0] * (1 - fx) + A[y1 * gw + x1] * fx;
    return a * (1 - fy) + b * fy;
  }
  /** 川の線が、元の川のどこからどこまでか（詳しい地図で切り出した切れ端）。なければ全体 [0, 1] */
  function riverRange(tr) {
    if (!Array.isArray(tr) || tr.length !== 2) return [0, 1];
    const a = +tr[0]; const b = +tr[1];
    if (!Number.isFinite(a) || !Number.isFinite(b)) return [0, 1];
    const lo = Math.max(0, Math.min(1, a)); const hi = Math.max(0, Math.min(1, b));
    return hi > lo ? [lo, hi] : [0, 1];
  }
  /** ベッセル関数 J0（蛇行の角の大きさから、谷に沿った長さと川の長さの比を求める） */
  function besselJ0(x) {
    let s = 1; let term = 1; const q = (x * x) / 4;
    for (let k = 1; k < 14; k++) { term *= -q / (k * k); s += term; }
    return s;
  }
  /**
   * 川の太さの変わり方。線に沿った位置 f（0＝源〜1＝河口）から、太さの位置 t（0＝いちばん細い〜1＝いちばん太い）を返す関数をつくる。
   * ・源から流域の広さを足していき、太さはその平方根（川幅 ∝ 流量^0.5：Leopold & Maddock 1953。流量は流域の広さにほぼ比例）
   * ・本流そのものの流域は、下流ほど速く広がる（流域の広さ ∝ 川の長さ^1.6〜1.7：Hack 1957）
   * ・支流が合わさる所 jn（[位置 f, 流域の割合]）で、その分だけ一段広がる（短い距離 blend でなめらかに）
   * ・t0：始まりの太さ（湖から流れ出る川は、湖に注ぐ川の水の分だけ、始めから太い）
   * 地図のデータに入っている値を使うので、数でないものや範囲の外の値は無視・丸める
   */
  function riverProfile(jn, t0, blend) {
    const J = [];
    let sum = 0;
    (Array.isArray(jn) ? jn : []).slice(0, 24).forEach((j) => {
      if (!Array.isArray(j)) return;
      const f = +j[0]; const a = +j[1];
      if (!Number.isFinite(f) || !Number.isFinite(a) || a <= 0) return;
      const aa = Math.min(0.95, a);
      J.push([Math.max(0, Math.min(1, f)), aa]);
      sum += aa;
    });
    const t00 = Math.max(0, Math.min(0.9, +t0 || 0));
    const up = t00 * t00;
    const room = 0.97 - up;
    const k = sum > room ? room / sum : 1;
    const own = 1 - up - sum * k;
    const b = Math.max(0.005, Math.min(0.3, +blend || 0.05));
    return (f) => {
      const x = Math.max(0, Math.min(1, +f || 0));
      let G = up + own * Math.pow(x, 1.6);
      for (const [fj, a] of J) {
        const u = (x - fj) / b;
        if (u <= 0) continue;
        G += a * k * (u >= 1 ? 1 : u * u * (3 - 2 * u));
      }
      return Math.sqrt(Math.max(0, Math.min(1, G)));
    };
  }

  /**
   * 谷の線 P（マス単位の折れ線）に、蛇行を重ねる。
   * 向きの角 θ = ω·cos(φ)、φ は川の長さに沿って一定の割合で進む（sine-generated curve）。
   * 谷に沿った波長 λ は川幅の11倍。川の長さに沿った1回の蛇行の長さは λ / J0(ω)。
   * ω は平らな所ほど大きく（傾きが1マスあたり0.0025以下で最大、0.009以上で0）、両端では0へ。
   * 横にずらした点が、水の上・谷の横の高い所・曲がりの内側の行き過ぎ・ほかの川との交差になる所では、
   * その付近の蛇行を弱める。うまくいかないときは null（呼び出し側で ω を下げて試し直す）
   */
  function meanderPath(P, o) {
    const { gw, gh } = o;
    const C = cumLen(P);
    const U = C[C.length - 1];
    if (U < 4 || P.length < 2) return P.slice();
    const du = 0.25;
    const N = Math.ceil(U / du) + 1;
    const bx = new Float64Array(N); const by = new Float64Array(N);
    const nx = new Float64Array(N); const ny = new Float64Array(N);
    const kap = new Float64Array(N); const hb = new Float64Array(N);
    const lam = new Float64Array(N); const om = new Float64Array(N);
    let flat = new Float64Array(N);
    const smoothstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let k = 0; k < N; k++) {
      const s = Math.min(U, k * du);
      const p = atLen(P, C, s);
      bx[k] = p.x; by[k] = p.y;
      const t = dirAt(P, C, s, 1);
      nx[k] = -t[1]; ny[k] = t[0];
      const t1 = dirAt(P, C, s - 1, 0.75); const t2 = dirAt(P, C, s + 1, 0.75);
      const span = Math.min(U, s + 1) - Math.max(0, s - 1) || 1;
      kap[k] = Math.atan2(t1[0] * t2[1] - t1[1] * t2[0], t1[0] * t2[0] + t1[1] * t2[1]) / span;
      hb[k] = bilin(o.Hs, gw, gh, p.x, p.y);
    }
    const W4 = Math.round(4 / du);
    for (let k = 0; k < N; k++) {
      const a = Math.max(0, k - W4); const b = Math.min(N - 1, k + W4);
      const slope = b > a ? Math.abs(hb[a] - hb[b]) / ((b - a) * du) : 1;
      flat[k] = Math.max(0, Math.min(1, (0.009 - slope) / 0.0065));
    }
    {
      const R = Math.round(2 / du);
      const f2 = new Float64Array(N);
      for (let k = 0; k < N; k++) {
        let s = 0; let c = 0;
        for (let q = Math.max(0, k - R); q <= Math.min(N - 1, k + R); q++) { s += flat[q]; c++; }
        f2[k] = s / c;
      }
      flat = f2;
    }
    const fadeAt = (s) => smoothstep(0, o.startFade, s) * smoothstep(0, o.endFade, U - s);
    for (let k = 0; k < N; k++) {
      const s = Math.min(U, k * du);
      const t = o.t0 + (1 - o.t0) * (s / U);
      // 波長と振れ幅は、川に沿ってなめらかに不ぞろいにする（同じ形がくり返すと作り物に見える）
      const lw = o.width(t) * 11;
      // 地図の総描（generalization）：細い川の小さな蛇行は描かず（ぎざぎざに見えるだけ）、ゆるく大きな曲がりにする
      const l0 = Math.max(7, Math.min(18, lw));
      lam[k] = l0 * (0.7 + 0.6 * vnoise(s / (l0 * 1.7) + o.noise * 1.3, o.noise * 0.61));
      const amp = 0.55 + 0.45 * vnoise(s / 18 + o.noise, o.noise * 0.37);
      const gen = 0.45 + 0.55 * smoothstep(4.5, 8, lw);
      om[k] = Math.min(1.45, o.omega * flat[k] * amp * gen) * fadeAt(s);
    }
    // 川の長さに沿って進めて、谷に沿った位置 u と横のずれ v を求める
    const su = [0]; const sv = [0];
    {
      let u = 0; let v = 0; let ph = o.phase;
      const ds = 0.2;
      let guard = 0;
      while (u < U && guard++ < 400000) {
        const k = Math.min(N - 1, Math.round(u / du));
        const w = om[k];
        const Mlen = lam[k] / Math.max(0.3, besselJ0(w));
        // 曲がりの傾き（skewness）と平たさ（flatness）を少し加える（Kinoshita の曲線）
        const th = w * Math.cos(ph) + w * w * w * (o.skew * Math.sin(3 * ph) + o.flatness * Math.cos(3 * ph));
        u += Math.cos(th) * ds;
        v += Math.sin(th) * ds;
        ph += 2 * Math.PI * ds / Mlen;
        su.push(Math.min(u, U)); sv.push(v);
      }
    }
    // ずれの片寄り（ω が変わる所で少しずつたまる）を、1波長の平均を引いて取り除く
    const J = su.length;
    const I = new Float64Array(J);
    for (let j = 1; j < J; j++) I[j] = I[j - 1] + (sv[j] + sv[j - 1]) * 0.5 * (su[j] - su[j - 1]);
    const integ = (x) => {
      if (x <= su[0]) return 0;
      if (x >= su[J - 1]) return I[J - 1];
      let lo = 0; let hi = J - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (su[mid] <= x) lo = mid; else hi = mid; }
      const seg = su[hi] - su[lo];
      const f = seg > 0 ? (x - su[lo]) / seg : 0;
      return I[lo] + (sv[lo] + (sv[lo] + (sv[hi] - sv[lo]) * f)) * 0.5 * (x - su[lo]);
    };
    const vh = new Float64Array(J);
    for (let j = 0; j < J; j++) {
      const k = Math.min(N - 1, Math.round(su[j] / du));
      const half = lam[k] / 2;
      const a = Math.max(0, su[j] - half); const b = Math.min(U, su[j] + half);
      const mean = b > a ? (integ(b) - integ(a)) / (b - a) : 0;
      vh[j] = (sv[j] - mean) * fadeAt(su[j]);
    }
    const base = (s) => {
      const f = Math.max(0, Math.min(N - 1, s / du));
      const k0 = Math.floor(f); const k1 = Math.min(N - 1, k0 + 1); const g = f - k0;
      const lx = nx[k0] * (1 - g) + nx[k1] * g; const ly = ny[k0] * (1 - g) + ny[k1] * g; const ll = Math.hypot(lx, ly) || 1;
      return { x: bx[k0] * (1 - g) + bx[k1] * g, y: by[k0] * (1 - g) + by[k1] * g, nx: lx / ll, ny: ly / ll, k: Math.round(f) };
    };
    let A = new Float64Array(N).fill(1);
    let pts = null;
    for (let it = 0; it < 6; it++) {
      pts = [];
      const bad = [];
      for (let j = 0; j < J; j++) {
        const b = base(su[j]);
        const vv = vh[j] * A[b.k];
        const x = b.x + b.nx * vv; const y = b.y + b.ny * vv;
        pts.push([x, y]);
        if (Math.abs(vv) < 0.05) continue;
        let isBad = false;
        if (vv * kap[b.k] > 0.6) isBad = true; // 曲がりの内側へ、曲がりの半径より大きくずれる
        else if (su[j] < U - o.endFree && !(o.H[Math.max(0, Math.min(gh - 1, Math.round(y))) * gw + Math.max(0, Math.min(gw - 1, Math.round(x)))] > 0)) isBad = true; // 水の上
        else if (bilin(o.Hs, gw, gh, x, y) - hb[b.k] > 0.03) isBad = true; // 谷の横の高い所（谷が狭い）
        else if (o.occupied && o.occupied(x, y, su[j], U)) isBad = true; // ほかの川の通り道
        else if (j > 0 && o.cross && o.cross(pts[j - 1], pts[j], su[j], U)) isBad = true; // ほかの川と交わる
        if (isBad) bad.push(b.k);
      }
      if (!bad.length) break;
      if (it === 5) return null;
      bad.forEach((k) => {
        const r = Math.round(lam[k] * 0.35 / du);
        for (let q = Math.max(0, k - r); q <= Math.min(N - 1, k + r); q++) A[q] = 0;
      });
      for (let pass = 0; pass < 2; pass++) {
        const R = 6;
        const A2 = new Float64Array(N);
        for (let k = 0; k < N; k++) {
          let s = 0; let c = 0;
          for (let q = Math.max(0, k - R); q <= Math.min(N - 1, k + R); q++) { s += A[q]; c++; }
          A2[k] = Math.min(A[k] === 0 ? 0 : 1, s / c);
        }
        A = A2;
      }
    }
    // 自分自身と交わらないこと
    {
      const G = new Map();
      const key = (x, y) => (Math.floor(x) + 64) * 8192 + (Math.floor(y) + 64);
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i]; const b = pts[i + 1];
        const cand = new Set();
        for (let gy = Math.floor(Math.min(a[1], b[1])); gy <= Math.floor(Math.max(a[1], b[1])); gy++) {
          for (let gx = Math.floor(Math.min(a[0], b[0])); gx <= Math.floor(Math.max(a[0], b[0])); gx++) {
            (G.get((gx + 64) * 8192 + (gy + 64)) || []).forEach((q) => cand.add(q));
          }
        }
        for (const q of cand) {
          if (q >= i - 1) continue;
          const c = pts[q]; const d = pts[q + 1];
          if (segCross(a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1])) return null;
        }
        for (let gy = Math.floor(Math.min(a[1], b[1])); gy <= Math.floor(Math.max(a[1], b[1])); gy++) {
          for (let gx = Math.floor(Math.min(a[0], b[0])); gx <= Math.floor(Math.max(a[0], b[0])); gx++) {
            const kk = key(gx, gy);
            if (!G.has(kk)) G.set(kk, []);
            G.get(kk).push(i);
          }
        }
      }
    }
    pts[pts.length - 1] = P[P.length - 1].slice();
    pts[0] = P[0].slice();
    return pts;
  }

  // ───── 範囲を詳しい地図にする（世界地図 → 国 → 地方） ─────
  // 自動で置き直す素材（名前のない山・木・海の飾り）。名前やつながりのある素材は持っていく
  const REGEN_STAMP = /^(mountain|volcano|mesa|hill|rocks|dune|tree-|bush|grass|reeds|wave|ship|whirlpool|sea-rock|compass)/;
  const SYMBOL_ART = {
    'sym-capital': ['castle', 1.1], 'sym-castle': ['castle', 0.9], 'sym-city': ['city', 1], 'sym-town': ['town', 1], 'sym-village': ['village', 1],
    'sym-port': ['port', 1], 'sym-fort': ['fort', 1], 'sym-temple': ['temple', 1], 'sym-ruin': ['ruins', 1], 'sym-cave': ['cave', 1], 'sym-tower': ['tower', 1],
  };

  /** 線を、範囲の中の部分ごとに切り分けて、新しい座標に移す */
  function clipPolyline(points, tf, W, Hh, margin) {
    const out = [];
    let run = [];
    const inside = (p) => p[0] >= -margin && p[1] >= -margin && p[0] <= W + margin && p[1] <= Hh + margin;
    const pts = points.map(tf);
    pts.forEach((p, i) => {
      if (inside(p)) {
        // 外から入ってきたところは、外の1点もつないで端まで届かせる
        if (!run.length && i > 0) run.push(pts[i - 1]);
        run.push(p);
      } else if (run.length) {
        run.push(p);
        if (run.length >= 2) out.push(run);
        run = [];
      }
    });
    if (run.length >= 2) out.push(run);
    return out;
  }
  /** 多角形を長方形で切り抜く（Sutherland–Hodgman） */
  function clipPolygon(pts, x0, y0, x1, y1) {
    const edges = [
      (p) => p[0] >= x0, (p) => p[0] <= x1, (p) => p[1] >= y0, (p) => p[1] <= y1,
    ];
    const cross = [
      (a, b) => [x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0])],
      (a, b) => [x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0])],
      (a, b) => [a[0] + (b[0] - a[0]) * (y0 - a[1]) / (b[1] - a[1]), y0],
      (a, b) => [a[0] + (b[0] - a[0]) * (y1 - a[1]) / (b[1] - a[1]), y1],
    ];
    let out = pts;
    for (let e = 0; e < 4 && out.length; e++) {
      const input = out;
      out = [];
      for (let i = 0; i < input.length; i++) {
        const cur = input[i];
        const prev = input[(i + input.length - 1) % input.length];
        const cIn = edges[e](cur);
        const pIn = edges[e](prev);
        if (cIn) { if (!pIn) out.push(cross[e](prev, cur)); out.push(cur); } else if (pIn) out.push(cross[e](prev, cur));
      }
    }
    return out;
  }

  /**
   * 選んだ範囲を、もっと詳しい地図にする。
   * src：元の地図、Hs・Bs：元の高さと地面、rect：{ x0, y0, x1, y1 }（元の地図の座標）
   * opts：{ name, seed, rivers（川を足す）}
   * 戻り値：新しい地図（データ）と { zoom }。zoom は何倍に拡大したか
   */
  /**
   * 高さ base より上の部分を、1マスにつき slope ずつ下がる円すい形で外へ広げる（2回のなめで近似）。
   * 陸の中だけで、海岸の近くは元の高さのまま
   */
  function widenRanges(H, gw, gh, base, slope) {
    const N = gw * gh;
    const D = new Float32Array(N);
    for (let i = 0; i < N; i++) D[i] = H[i] > base ? H[i] - base : 0;
    const sd = slope * Math.SQRT2;
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const i = y * gw + x;
        let v = D[i];
        if (x > 0) v = Math.max(v, D[i - 1] - slope);
        if (y > 0) {
          v = Math.max(v, D[i - gw] - slope);
          if (x > 0) v = Math.max(v, D[i - gw - 1] - sd);
          if (x < gw - 1) v = Math.max(v, D[i - gw + 1] - sd);
        }
        D[i] = v;
      }
    }
    for (let y = gh - 1; y >= 0; y--) {
      for (let x = gw - 1; x >= 0; x--) {
        const i = y * gw + x;
        let v = D[i];
        if (x < gw - 1) v = Math.max(v, D[i + 1] - slope);
        if (y < gh - 1) {
          v = Math.max(v, D[i + gw] - slope);
          if (x < gw - 1) v = Math.max(v, D[i + gw + 1] - sd);
          if (x > 0) v = Math.max(v, D[i + gw - 1] - sd);
        }
        D[i] = v;
      }
    }
    for (let i = 0; i < N; i++) {
      const h = H[i];
      if (h <= 0.02 || D[i] <= 0) continue;
      const inland = Math.min(1, (h - 0.02) / 0.12);
      const w = base + D[i];
      if (w > h) H[i] = h + (w - h) * inland;
    }
  }

  // ───── 経緯（世界地図と、世界地図から切り出した地図） ─────
  /** 世界地図から切り出した地図の、経緯の範囲（region.geo）。数がおかしいもの・ないものは null */
  function regionGeo(map) {
    const g = map && map.region && map.region.geo;
    return g && [g.lon0, g.lat0, g.lon1, g.lat1].every(Number.isFinite) && g.lon1 > g.lon0 && g.lat0 > g.lat1 ? g : null;
  }
  /**
   * 星全体の地図か（横幅＝赤道一周として、距離や縮尺を考える地図）。世界地図として作ったものと、空想の地図に「緯度と経度の線」を出したもの。
   * 国や地方の地図（現実の世界の国の地図・世界地図から切り出した地図）は、線を出していても、星全体ではない
   */
  function isWorld(map) {
    const st = map && map.style; return !!st && (!!st.world || (st.grid === 'latlon' && !azimuthal(map) && !regionGeo(map)));
  }
  /**
   * 地図の経緯の範囲。世界地図（経緯線の地図）は星全体（左上の角が西経180°・北緯90°）、
   * 世界地図から切り出した地図は region.geo（左上の角と右下の角の経度・緯度と、縮尺の正しい緯度 ts）。ほかは null。
   * どちらも正距円筒図法（経度・緯度が地図の上でまっすぐ等間隔：x = λ cos φts、y = φ。PROJ「Equidistant Cylindrical」）
   */
  function mapGeo(map) {
    if (!map || !map.style) return null;
    if (isWorld(map)) return { lon0: -180, lat0: 90, lon1: 180, lat1: -90, ts: 0, whole: true };
    const g = regionGeo(map); if (!g) return null;
    const o = { lon0: g.lon0, lat0: g.lat0, lon1: g.lon1, lat1: g.lat1, ts: Number.isFinite(g.ts) ? g.ts : 0, whole: false }; if (STEPS.includes(g.step)) o.step = g.step; return o;
  }
  /** 地図の上の点（ピクセル）の [経度, 緯度] */
  function geoAt(map, g, x, y) {
    return [g.lon0 + (g.lon1 - g.lon0) * x / (map.gw * map.cell), g.lat0 + (g.lat1 - g.lat0) * y / (map.gh * map.cell)];
  }
  /**
   * 星の半径（km）。世界地図は「横幅＝赤道一周」、切り出した地図は南北の縮尺から
   * （正距円筒図法は、経線の上ではどこでも縮尺が正しい）
   */
  function geoRadius(map, g) {
    const kc = (map.style && map.style.kmPerCell) || 4;
    if (g.whole) return kc * map.gw / (2 * Math.PI);
    return kc * map.gh / ((g.lat0 - g.lat1) * Math.PI / 180);
  }
  /** 2点（[経度, 緯度]）の、球の上の最短距離（大圏距離・km） */
  function greatCircleKm(R, a, b) {
    const d2r = Math.PI / 180;
    const s1 = Math.sin((b[1] - a[1]) * d2r / 2);
    const s2 = Math.sin((b[0] - a[0]) * d2r / 2);
    const q = s1 * s1 + Math.cos(a[1] * d2r) * Math.cos(b[1] * d2r) * s2 * s2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(q)));
  }
  /**
   * 経緯線を引く「きりのよい間隔」（度）。経度・緯度とも同じ間隔で、長い方の向きにおよそ7本まで
   * （15′・30′・1°・2°・5°・10°・15°・20°・30°）。g.step … 間隔が、もう決めてあるとき（拡大した所の、くわしい地図）
   */
  const STEPS = [0.25, 0.5, 1, 2, 5, 10, 15, 20, 30];
  function geoStep(g) {
    if (g.step) return g.step; const span = Math.max(g.lon1 - g.lon0, g.lat0 - g.lat1);
    return STEPS.find((s) => s >= span / 7) || 30;
  }
  /** 度数の表記（北緯40度30分 → 「40°30′N」、赤道・本初子午線は「0°」） */
  function fmtGeo(v, axis) {
    if (axis === 'lon') v = ((v + 180) % 360 + 360) % 360 - 180; // 180°を越えた経度は反対側から数える（180°は「180°」）
    const a = Math.round(Math.abs(v) * 60);
    const deg = Math.floor(a / 60);
    const min = a % 60;
    const t = deg + '°' + (min ? String(min).padStart(2, '0') + '′' : '');
    if (!a || (axis === 'lon' && a === 180 * 60)) return t;
    return t + (axis === 'lat' ? (v > 0 ? 'N' : 'S') : (v > 0 ? 'E' : 'W'));
  }
  /**
   * 国や地方の、現実の世界の地図の写し方（ランベルト正積方位図法。js/realmap.js の laea と同じ式）。経度・緯度と、地図の上の点（ピクセル）を行き来する。
   * もとの地図（map.real）・拡大した所のくわしい地図（map.sheet.laea）・範囲を切り出した地図（map.region.laea）。ほかの地図は null
   */
  function azimuthal(map) {
    const r = map && ((map.sheet && map.sheet.laea) || (map.region && map.region.laea) || (map.real && !map.real.world ? map.real : null));
    if (!r || ![r.lon0, r.lat0, r.km, r.left, r.top].every(Number.isFinite) || !(r.km > 0)) return null;
    const EARTH = 6371.007; const d = Math.PI / 180; const s0 = Math.sin(r.lat0 * d); const c0 = Math.cos(r.lat0 * d); const px = map.cell / r.km;
    return {
      lon0: r.lon0, lat0: r.lat0, span: r.span || Math.max(map.gw, map.gh) * r.km,
      /** 裏側に近い所は、紙の上で限りなく遠くなるので null */
      to(lon, lat) {
        const l = (lon - r.lon0) * d; const s = Math.sin(lat * d); const c = Math.cos(lat * d); const near = s0 * s + c0 * c * Math.cos(l);
        if (near < -0.8) return null;
        const k = EARTH * Math.sqrt(2 / (1 + near));
        return [(k * c * Math.sin(l) - r.left) * px, (r.top - k * (c0 * s - s0 * c * Math.cos(l))) * px];
      },
      from(x, y) {
        const X = r.left + x / px; const Y = r.top - y / px; const rho = Math.hypot(X, Y);
        if (rho < 1e-6) return [r.lon0, r.lat0];
        const c = 2 * Math.asin(Math.min(1, rho / (2 * EARTH))); const sc = Math.sin(c); const cc = Math.cos(c);
        return [r.lon0 + Math.atan2(X * sc, rho * c0 * cc - Y * s0 * sc) / d, Math.asin(Math.max(-1, Math.min(1, cc * s0 + Y * sc * c0 / rho))) / d];
      },
    };
  }
  const FINE = [1 / 60, 2 / 60, 5 / 60, 10 / 60].concat(STEPS); // 小さな島の地図では、1分・2分・5分・10分ごとにも
  const GEO_MARKS = [66.56, 23.44, 0, -23.44, -66.56]; // 北極圏・北回帰線・赤道・南回帰線・南極圏
  /**
   * 緯度と経度の線の、地図の上の形：{ lines: [{ axis 'lat'|'lon', v 度, runs }], marks: [{ v, runs }] }。runs … つながった点の並びの一覧。
   * marks は、赤道・回帰線・極圏のうち、この地図に入るもの。bent … 目で見て曲がっている。g … 世界地図の一部の経緯の範囲（mapGeo。まっすぐな線）。
   * 無ければ、国や地方の現実の地図の、写し方に合わせて曲がった線。どちらでもない地図は null
   */
  function graticule(map, g) {
    const W = map.gw * map.cell; const Hh = map.gh * map.cell; const lines = [];
    const each = (a, b, step, fn) => { for (let i = Math.ceil(a / step - 1e-9); i * step <= b + 1e-9; i++) fn(i * step); };
    if (g) {
      const step = geoStep(g); const xOf = (lon) => (lon - g.lon0) / (g.lon1 - g.lon0) * W; const yOf = (lat) => (g.lat0 - lat) / (g.lat0 - g.lat1) * Hh;
      // 地図の縁ぎりぎりの線は引かない（枠と重なる）
      each(g.lat1, g.lat0, step, (v) => { const y = yOf(v); if (y > 3 && y < Hh - 3) lines.push({ axis: 'lat', v, runs: [[[0, y], [W, y]]] }); });
      each(g.lon0, g.lon1, step, (v) => { const x = xOf(v); if (x > 3 && x < W - 3) lines.push({ axis: 'lon', v, runs: [[[x, 0], [x, Hh]]] }); });
      return { lines, marks: GEO_MARKS.filter((v) => v < g.lat0 && v > g.lat1).map((v) => ({ v, runs: [[[0, yOf(v)], [W, yOf(v)]]] })) };
    }
    const q = azimuthal(map); if (!q) return null;
    // 地図に入っている経度と緯度の範囲：縁をたどって調べる。極が入っている地図（南極大陸など）は、経度をひとまわり
    let w = 180; let e = -180; let s = 90; let n = -90; const SIDE = 48;
    const see = (x, y) => { const p = q.from(x, y); const l = p[0] - q.lon0; if (l < w) w = l; if (l > e) e = l; if (p[1] < s) s = p[1]; if (p[1] > n) n = p[1]; };
    for (let i = 0; i <= SIDE; i++) { const a = W * i / SIDE; const b = Hh * i / SIDE; see(a, 0); see(a, Hh); see(0, b); see(W, b); }
    const pole = (v) => { const p = q.to(q.lon0, v); return !!p && p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < Hh; };
    const north = pole(90); const south = pole(-90); const mx = (e - w) * 0.02; const my = (n - s) * 0.02;
    w = north || south ? -180 : Math.max(-180, w - mx); e = north || south ? 180 : Math.min(180, e + mx); n = north ? 90 : Math.min(90, n + my); s = south ? -90 : Math.max(-90, s - my);
    // 間隔：長い方の向きに、7本ほど。緯度の高い所では、経度の間隔を広げて、ます目が細長くならないように
    const far = q.span / 7 / 111.2; const pick = (v) => FINE.find((x) => x >= v) || 30; const latStep = pick(far); const lonStep = north || south ? 30 : pick(far / Math.max(0.05, Math.cos(q.lat0 * Math.PI / 180)));
    const inside = (p) => p[0] > -4 && p[0] < W + 4 && p[1] > -4 && p[1] < Hh + 4;
    const trace = (at) => { const runs = []; let run = null; for (let i = 0; i <= 64; i++) { const p = at(i / 64); if (!p) { run = null; continue; } if (!run) runs.push(run = []); run.push(p); } return runs.filter((r) => r.length > 1 && r.some(inside)); };
    const along = (v) => trace((t) => q.to(q.lon0 + w + (e - w) * t, v)); const add = (to, o) => { if (o.runs.length) to.push(o); };
    each(s, n, latStep, (v) => { if (Math.abs(v) < 90) add(lines, { axis: 'lat', v, runs: along(v) }); });
    each(q.lon0 + w, q.lon0 + e, lonStep, (v) => add(lines, { axis: 'lon', v, runs: trace((t) => q.to(v, s + (n - s) * t)) }));
    const marks = []; GEO_MARKS.forEach((v) => { if (v > s && v < n) add(marks, { v, runs: along(v) }); });
    // 曲がって見えるか：横の線のまん中が、両はしを結んだまっすぐな線から、地図の幅の1%よりずれている
    const bent = lines.some((l) => l.axis === 'lat' && l.runs.some((r) => { const a = r[0]; const b = r[r.length - 1]; const c = r[r.length >> 1]; const k = Math.hypot(b[0] - a[0], b[1] - a[1]); return k < 1 || Math.abs((b[0] - a[0]) * (a[1] - c[1]) - (a[0] - c[0]) * (b[1] - a[1])) / k > W * 0.01; }));
    return { lines, marks, bent };
  }
  /**
   * 以前に作った、世界地図から切り出した地図（region.geo がない）の経緯の範囲を、元の地図と切り出した範囲から求める。
   * 以前の切り出しは東西・南北を同じ倍率で拡大していたので、縮尺の正しい緯度は元の地図と同じ（ts）
   */
  function legacyRegionGeo(map, src) {
    const sg = mapGeo(src);
    const r = map && map.region && map.region.rect;
    if (!sg || !r || !(r.x1 > r.x0) || !(r.y1 > r.y0)) return null;
    const Wsrc = src.gw * src.cell;
    const Hsrc = src.gh * src.cell;
    const zoom = map.gw / ((r.x1 - r.x0) / src.cell);
    const r4 = (v) => Math.round(v * 1e4) / 1e4;
    const lonAt = (px) => sg.lon0 + (sg.lon1 - sg.lon0) * px / Wsrc;
    const latAt = (py) => sg.lat0 + (sg.lat1 - sg.lat0) * py / Hsrc;
    return { lon0: r4(lonAt(r.x0)), lat0: r4(latAt(r.y0)), lon1: r4(lonAt(r.x1)), lat1: r4(latAt(r.y0 + map.gh * map.cell / zoom)), ts: sg.ts };
  }

  function regionMap(src, Hs, Bs, rect, opts) {
    opts = opts || {};
    const cell = src.cell;
    const Wsrc = src.gw * cell;
    const Hsrc = src.gh * cell;
    const cl = (v, a, b) => Math.max(a, Math.min(b, v));
    const sx0 = cl(Math.min(rect.x0, rect.x1), 0, Wsrc);
    const sx1 = cl(Math.max(rect.x0, rect.x1), 0, Wsrc);
    const sy0 = cl(Math.min(rect.y0, rect.y1), 0, Hsrc);
    const sy1 = cl(Math.max(rect.y0, rect.y1), 0, Hsrc);
    const rw = (sx1 - sx0) / cell;
    const rh = (sy1 - sy0) / cell;
    if (rw < 6 || rh < 6) throw new Error('範囲が小さすぎます');
    // 世界地図（と、そこから切り出した地図）は経度・緯度がまっすぐ等間隔の正距円筒図法。そのまま拡大すると、
    // 高緯度の範囲ほど東西に引き伸ばされた形になる（縮尺が正しいのは元の地図の ts の緯度だけ）。
    // 切り出すときは、縮尺の正しい緯度を範囲の真ん中の緯度に取り直し、東西を cos φ の比で縮める（x = λ cos φts）
    const sg = mapGeo(src);
    const lonAt = (px) => sg.lon0 + (sg.lon1 - sg.lon0) * px / Wsrc;
    const latAt = (py) => sg.lat0 + (sg.lat1 - sg.lat0) * py / Hsrc;
    const d2r = Math.PI / 180;
    const ts = sg ? Math.max(-75, Math.min(75, latAt((sy0 + sy1) / 2))) : 0;
    // 元の地図の1ピクセルあたりの経度と緯度の比（世界地図は1、切り出した地図は 1/cos φts）に掛けて、新しい地図の東西の倍率に
    const kx = sg ? Math.cos(ts * d2r) * ((sg.lon1 - sg.lon0) / Wsrc) / ((sg.lat0 - sg.lat1) / Hsrc) : 1;
    const rwE = rw * kx; // 東西の長さ（南北と同じ縮尺にそろえたマス数）
    // 新しい地図の大きさ：長い辺をおよそ300マスに
    const long = 300;
    const gwRaw = Math.round(rwE >= rh ? long : long * rwE / rh);
    const gw = cl(gwRaw, 80, 400);
    const gh = cl(Math.round(rwE >= rh ? long * rh / rwE : long), 80, 400);
    // 元の1マスが新しい地図の何マスか（南北）。ふつうは東西を範囲にぴったり合わせる。
    // 縦に細長い範囲で横が80マスに足りないときは、南北を範囲に合わせる（横は範囲の両側を広めに写す）
    const zoom = gw === gwRaw ? gw / rwE : gh / rh;
    const zx = zoom * kx; // 東西の倍率
    // 写す範囲（元の地図のピクセル）。範囲より広く写す向きは、範囲が真ん中に来るように
    const spanX = gw * cell / zx;
    const spanY = gh * cell / zoom;
    const fit = (a, b, span, size) => (span <= b - a + cell ? a : span >= size ? 0 : cl((a + b) / 2 - span / 2, 0, size - span));
    const x0 = fit(sx0, sx1, spanX, Wsrc);
    const y0 = fit(sy0, sy1, spanY, Hsrc);
    const x1 = x0 + spanX;
    const y1 = y0 + spanY;
    const seed = (opts.seed >>> 0) || ((src.seed || 1) * 31 + Math.round(x0 * 7 + y0 * 13)) >>> 0;
    const fine = makeNoise(seed + 11);
    const relief = makeNoise(seed + 29);
    const warp = makeNoise(seed + 47);
    const N = gw * gh;
    const H = new Float32Array(N);
    const B = new Uint8Array(N);
    const sample = (sx, sy) => {
      const x = cl(sx, 0, src.gw - 1.001);
      const y = cl(sy, 0, src.gh - 1.001);
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const fx = x - xi;
      const fy = y - yi;
      const k = yi * src.gw + xi;
      const a = Hs[k]; const b = Hs[k + 1]; const c = Hs[k + src.gw]; const d = Hs[k + src.gw + 1];
      return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
    };
    // 細かさ：拡大するほど、元の地図にない細部（入り江・岬・小さな起伏）を足す
    const amp = Math.min(1, 0.35 + Math.log2(Math.max(1, zoom)) * 0.22);
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const sx = x0 / cell + (x + 0.5) / zx - 0.5;
        const sy = y0 / cell + (y + 0.5) / zoom - 0.5;
        const h0 = sample(sx, sy);
        const coastAmp = 0.16 * amp * Math.exp(-Math.abs(h0) / 0.12); // 海岸のあたりほど大きく
        const reliefAmp = 0.07 * amp * Math.max(0, Math.min(1, h0 * 1.6)); // 高い所ほど起伏を
        const n1 = fine(x * 0.045, y * 0.045, 5) - 0.5;
        const n2 = relief(x * 0.09, y * 0.09, 4) - 0.5;
        const i = y * gw + x;
        H[i] = h0 + n1 * 2 * coastAmp + n2 * 2 * reliefAmp;
        // 地面：境目が四角くならないよう、少しゆがめて元の地面を拾う
        const wx = (warp(x * 0.04, y * 0.04, 3) - 0.5) * 2.4;
        const wy = (warp(x * 0.04 + 37, y * 0.04 + 11, 3) - 0.5) * 2.4;
        const bx = cl(Math.round(sx + wx), 0, src.gw - 1);
        const by = cl(Math.round(sy + wy), 0, src.gh - 1);
        B[i] = Bs[by * src.gw + bx];
      }
    }
    // 拡大すると土地の起伏がよく見えるので、陸の高さを少し強める（平らな国でも丘や山並みが見え、川が流れる）
    let maxLand = 0;
    for (let i = 0; i < N; i++) if (H[i] > maxLand) maxLand = H[i];
    if (maxLand > 0.12) {
      const stretch = Math.max(1, Math.min(1.6, 0.72 / maxLand));
      for (let i = 0; i < N; i++) if (H[i] > 0) H[i] *= stretch;
    }
    // 拡大すると元の地図の細い山脈が「一列の小さな山」になるので、山脈を裾へ向かって太らせる
    // （高い所から、なだらかに下がる円すいを広げる。海岸線は変えない）
    if (zoom > 1.4) widenRanges(H, gw, gh, 0.3, 0.5 / Math.max(5, zoom * 5.5));
    const W = gw * cell;
    const Hh = gh * cell;
    const tf = (p) => [Math.round((p[0] - x0) * zx * 10) / 10, Math.round((p[1] - y0) * zoom * 10) / 10];
    const inRect = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
    const st = Object.assign({}, src.style);
    // 縮尺：南北の1マスの長さ（世界地図から切り出したときは、星の半径と1マスの緯度の幅から。東西も真ん中の緯度で同じ長さになる）
    st.kmPerCell = Math.round((sg ? geoRadius(src, sg) * d2r * (sg.lat0 - sg.lat1) / src.gh : (src.style.kmPerCell || 4)) / zoom * 100) / 100;
    // 世界地図の経緯線は、切り出した地図では「その範囲の経緯線」に（度数を地図の縁に付ける）
    const az = azimuthal(src);
    if (st.grid === 'latlon') st.grid = sg || az ? 'geo' : 'none';
    st.world = false;
    st.ice = false;
    const map = {
      id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: opts.name || (src.name || '地図') + '（詳細）', gw, gh, cell, seed,
      height: encodeHeights(H), biome: encodeBiomes(B),
      stamps: [], lines: [], areas: [], labels: [], style: st, layers: defaultLayers(),
      region: { from: src.id, rect: { x0, y0, x1, y1 }, zoom: Math.round(zoom * 100) / 100 },
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    if (sg) {
      // 左上の角と右下の角の経度・緯度と、縮尺の正しい緯度（経緯線・距離・面積に使う）
      const r4 = (v) => Math.round(v * 1e4) / 1e4;
      map.region.geo = { lon0: r4(lonAt(x0)), lat0: r4(latAt(y0)), lon1: r4(lonAt(x1)), lat1: r4(latAt(y1)), ts: r4(ts) };
    } else if (az) {
      const r = (src.region && src.region.laea) || src.real; // 国や地方の現実の地図の一部：緯度と経度の線を、正しい所に引けるように
      map.region.laea = { lon0: r.lon0, lat0: r.lat0, km: r.km / zoom, left: r.left + x0 / cell * r.km, top: r.top - y0 / cell * r.km };
    }
    // 線（川・道・国境など）
    const pieces = new Map();
    (src.lines || []).forEach((ln) => {
      const parts = clipPolyline(ln.points || [], tf, W, Hh, cell * 2);
      const isRiver = ln.kind === 'river' || ln.kind === 'stream';
      // 川の一部だけを切り出したときは、切れ端が元の川のどこからどこまでか（tr：0〜1）を持たせる。太さは元の川のその区間の太さで描く
      let cutAt = null;
      if (isRiver && parts.length && !(parts.length === 1 && parts[0].length === (ln.points || []).length)) {
        const tp = ln.points.map(tf);
        const cum = [0];
        for (let i = 1; i < tp.length; i++) cum.push(cum[i - 1] + Math.hypot(tp[i][0] - tp[i - 1][0], tp[i][1] - tp[i - 1][1]));
        const total = cum[cum.length - 1] || 1;
        const tr0 = riverRange(ln.tr);
        cutAt = (pts) => {
          const ia = tp.findIndex((p) => p[0] === pts[0][0] && p[1] === pts[0][1]);
          const ib = ia < 0 ? -1 : ia + pts.length - 1;
          if (ia < 0 || ib >= tp.length) return null;
          const at = (f) => Math.round((tr0[0] + (tr0[1] - tr0[0]) * f) * 1000) / 1000;
          return [at(cum[ia] / total), at(cum[ib] / total)];
        };
      }
      parts.forEach((pts) => {
        const nl = Object.assign({}, ln, { id: 'ln' + sid(), points: pts, w: isRiver ? Math.min(3, (ln.w || 1) * Math.max(1, Math.sqrt(zoom) * 0.8)) : (ln.w || 1) });
        if (cutAt) {
          const tr = cutAt(pts);
          if (tr && tr[1] > tr[0]) nl.tr = tr;
        }
        nl.src = ln.id;
        if (!pieces.has(ln.id)) pieces.set(ln.id, []);
        pieces.get(ln.id).push(nl);
        map.lines.push(nl);
      });
    });
    // 支流の注ぐ先（into）・三角州の分流の元（from）を、切り分けた後の線の id に付け替える（端にいちばん近い切れ端）
    map.lines.forEach((nl) => {
      [['into', nl.points[nl.points.length - 1]], ['from', nl.points[0]]].forEach(([key, end]) => {
        if (!nl[key]) return;
        let best = null;
        (pieces.get(nl[key]) || []).forEach((pc) => {
          pc.points.forEach((p) => { const d = Math.hypot(p[0] - end[0], p[1] - end[1]); if (!best || d < best.d) best = { d, id: pc.id }; });
        });
        if (best && best.d < cell * 6) nl[key] = best.id; else delete nl[key];
      });
    });
    map.lines.forEach((nl) => { delete nl.src; });
    if (opts.rivers !== false) {
      // 拡大した地図には、元の地図になかった小さな川も足す
      let more = autoRivers(map, H, seed, 0, { B }).filter((r) => !r.delta && !map.lines.some((l) => (l.kind === 'river' || l.kind === 'stream') && l.points.some((p) => Math.hypot(p[0] - r.points[0][0], p[1] - r.points[0][1]) < cell * 6)));
      more.forEach((r) => { r.kind = 'stream'; });
      more = more.slice(0, 12);
      // 注ぐ先の川が外れた支流は、途中で切れて見えるので除く（なくなるまで繰り返す）
      for (let changed = true; changed;) {
        const ids = new Set(more.map((r) => r.id));
        const keep = more.filter((r) => !r.into || ids.has(r.into));
        changed = keep.length !== more.length;
        more = keep;
      }
      map.lines = map.lines.concat(more);
    }
    // 文字（国名など）
    const labelId = new Map();
    const grow = Math.max(1, Math.min(2.2, Math.sqrt(zoom) * 0.9));
    (src.labels || []).forEach((lb) => {
      if (!inRect(lb.x, lb.y)) return;
      const id = 'lb' + sid();
      labelId.set(lb.id, id);
      let [x, y] = tf([lb.x, lb.y]);
      const big = lb.style === 'region' || lb.style === 'area' || lb.style === 'sea' || lb.style === 'range';
      const size = Math.min(big ? 40 : 22, Math.round((lb.size || 14) * (big ? grow : Math.min(1.4, grow)) * 10) / 10);
      // 端で切れないよう、文字の幅の分だけ内側へ（横書きの文字）
      if (!lb.vertical) {
        const half = Array.from(String(lb.text || '')).length * size * (1 + (lb.spacing != null ? lb.spacing : 0.4)) / 2 + cell;
        x = half * 2 < W ? Math.max(half, Math.min(W - half, x)) : W / 2;
        y = Math.max(size + cell, Math.min(Hh - size - cell, y));
      }
      map.labels.push(Object.assign({}, lb, { id, x, y, size }));
    });
    // 領域（国の塗りなど）は範囲で切り抜く
    (src.areas || []).forEach((ar) => {
      const cut = (list) => { // 切り抜いた輪と、その広さ（小さすぎれば null）
        const clipped = clipPolygon(list || [], x0, y0, x1, y1);
        if (clipped.length < 3) return null;
        const pts = clipped.map(tf);
        let a2 = 0;
        for (let i = 0; i < pts.length; i++) { const p = pts[i]; const q = pts[(i + 1) % pts.length]; a2 += p[0] * q[1] - q[0] * p[1]; }
        return Math.abs(a2) / 2 < cell * cell * 4 ? null : { pts, size: Math.abs(a2) / 2 };
      };
      const outer = cut(ar.points);
      if (!outer) return;
      const next = Object.assign({}, ar, { id: 'ar' + sid(), points: outer.pts, nameLabel: ar.nameLabel ? (labelId.get(ar.nameLabel) || '') : ar.nameLabel, _a: outer.size });
      const holes = (ar.holes || []).map(cut).filter(Boolean); // 国の中にある別の国などの分の穴
      if (holes.length) next.holes = holes.map((q) => q.pts); else delete next.holes;
      map.areas.push(next);
    });
    // いちばん広く写っている国（この地図の主役）は淡く塗り、まわりの国は色を残す（地図帳の「地方図」の見せ方）
    if (map.areas.length) {
      const byGroup = new Map();
      map.areas.forEach((ar) => { const k = ar.group || ar.id; byGroup.set(k, (byGroup.get(k) || 0) + ar._a); });
      let main = null;
      byGroup.forEach((v, k) => { if (!main || v > main[1]) main = [k, v]; });
      const share = main[1] / (W * Hh);
      map.areas.forEach((ar) => {
        const op = ar.opacity != null ? ar.opacity : 0.22;
        if ((ar.group || ar.id) === main[0] && share > 0.2) ar.opacity = Math.round(op * 0.45 * 100) / 100;
        delete ar._a;
      });
    }
    // 素材：町・城・名前のある物は持っていき、山・木・海の飾りは新しい地形に合わせて置き直す
    const kept = [];
    (src.stamps || []).forEach((s) => {
      if (!inRect(s.x, s.y)) return;
      if (REGEN_STAMP.test(s.a) && !s.name && !s.entryId) return;
      const [x, y] = tf([s.x, s.y]);
      // 世界地図の記号（★など）は、詳しい地図では絵の素材に
      const art = zoom >= 1.8 ? SYMBOL_ART[s.a] : null;
      kept.push(Object.assign({}, s, art ? { a: art[0], s: art[1], v: 0 } : { s: Math.round((s.s || 1) * Math.max(1, Math.min(1.8, Math.pow(zoom, 0.3))) * 100) / 100 }, { id: sid(), x, y }));
    });
    const natural = autoStamps(map, H, B, seed).filter((n) => !kept.some((t) => Math.hypot(t.x - n.x, t.y - n.y) < 20));
    map.stamps = natural.concat(kept).sort((a, b) => a.y - b.y);
    map.stamps.push({ id: sid(), a: 'compass', x: W - 56, y: 68, s: 1, r: 0, f: false, v: 0 });
    return { map, zoom };
  }

  // ───── 国を自動で分ける ─────
  const COUNTRY_SUFFIX = ['王国', '王国', '王国', '公国', '帝国', '共和国', '連邦', '大公国', '首長国', '皇国', '自由都市連合', '神聖国'];
  // 地形の色（黄土・緑）に埋もれないよう、赤・紫・青寄りを多めに
  // 国の色：古い地図帳のような、くすんだ落ち着いた色（れんが・すみれ・灰青・黄土・青磁・とき・藍・こげ茶・オリーブ・からし・鋼・えんじ）
  const COUNTRY_COLORS = ['#b25f55', '#86699f', '#557ba3', '#b5824f', '#4f8f84', '#a6607c', '#66779f', '#93693f', '#78924a', '#a8924a', '#5a8ea3', '#8a4c5b'];

  /**
   * 範囲の番号の表（lab。gw×gh マス）から、番号 r の範囲の外周をたどって、間引いた輪にする（マスの角の座標）。
   * min マスより小さいかけらは除く。穴（内側の輪）も除くが、holes が真なら、穴も返す（area が負）。戻り値：[{ pts, area }]
   */
  function traceRegion(lab, gw, gh, r, min, eps, box, holes) {
    const [bx0, by0, bx1, by1] = box || [0, 0, gw - 1, gh - 1]; // 調べる所（分かっていれば、範囲を囲む箱）
    const W1 = gw + 1;
    const inR = (x, y) => x >= 0 && y >= 0 && x < gw && y < gh && lab[y * gw + x] === r;
    // 外周の向きつきの辺（国を左手に見て回る）
    const next = new Map();
    const addE = (ax, ay, bx, by) => {
      const a = ay * W1 + ax;
      if (!next.has(a)) next.set(a, []);
      next.get(a).push(by * W1 + bx);
    };
    for (let y = by0; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        if (!inR(x, y)) continue;
        if (!inR(x, y - 1)) addE(x, y, x + 1, y);
        if (!inR(x + 1, y)) addE(x + 1, y, x + 1, y + 1);
        if (!inR(x, y + 1)) addE(x + 1, y + 1, x, y + 1);
        if (!inR(x - 1, y)) addE(x, y + 1, x, y);
      }
    }
    const loops = [];
    next.forEach((list, start) => {
      while (list.length) {
        const loop = [start];
        let cur = list.pop();
        let prev = start;
        let guard = 0;
        while (cur !== start && guard++ < 200000) {
          loop.push(cur);
          const outs = next.get(cur);
          if (!outs || !outs.length) break;
          // 分かれ道（斜めに接する角）では、来た向きから見て右へ曲がる方を選ぶ
          let pick = 0;
          if (outs.length > 1) {
            const px = prev % W1; const py = (prev / W1) | 0;
            const cx = cur % W1; const cy = (cur / W1) | 0;
            const dx = cx - px; const dy = cy - py;
            pick = outs.findIndex((o) => { const ox = o % W1 - cx; const oy = ((o / W1) | 0) - cy; return dx * oy - dy * ox > 0; });
            if (pick < 0) pick = 0;
          }
          prev = cur;
          cur = outs.splice(pick, 1)[0];
        }
        if (loop.length >= 4) loops.push(loop.map((v) => [v % W1, (v / W1) | 0]));
      }
    });
    const out = [];
    loops.forEach((lp) => {
      let a2 = 0;
      for (let i = 0; i < lp.length; i++) { const p = lp[i]; const q = lp[(i + 1) % lp.length]; a2 += p[0] * q[1] - q[0] * p[1]; }
      if ((a2 <= 0 && !holes) || Math.abs(a2) / 2 < min) return; // 穴（内側の輪）や小さすぎる島は除く
      // 閉じた輪は、始点から一番遠い点で2つに分けて間引く（始点と終点が同じだと間引けないため）
      let far = 0; let fd = -1;
      lp.forEach((p, i) => { const d = Math.hypot(p[0] - lp[0][0], p[1] - lp[0][1]); if (d > fd) { fd = d; far = i; } });
      const simp = rdp(lp.slice(0, far + 1), eps).concat(rdp(lp.slice(far).concat([lp[0]]), eps).slice(1, -1));
      if (simp.length >= 3) out.push({ pts: simp, area: a2 / 2 });
    });
    return out;
  }

  /**
   * 長い辺の途中に点を足して、となり合う辺の長さを2倍までにそろえる。地図は点をなめらかな曲線（Catmull–Rom）でつないで描くので、
   * 長い辺のすぐ隣に短い辺があると、角が外へふくらんでしまう。closed：輪（最後の点と最初の点もつながる）
   */
  function evenEdges(pts, closed) {
    const n = pts.length;
    if (n < 3) return pts;
    const segs = closed ? n : n - 1;
    const L = [];
    for (let i = 0; i < segs; i++) { const a = pts[i]; const b = pts[(i + 1) % n]; L.push(Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const at = (i) => (closed ? L[(i + segs) % segs] : i < 0 || i >= segs ? Infinity : L[i]);
    const out = [];
    for (let i = 0; i < segs; i++) {
      const a = pts[i]; const b = pts[(i + 1) % n]; const l = L[i];
      out.push(a);
      const cut = [];
      const back = [];
      for (let d = Math.max(1.5, at(i - 1)) * 2, s = d; s < l / 2; d *= 2, s += d) cut.push(s);
      for (let d = Math.max(1.5, at(i + 1)) * 2, s = d; s < l / 2; d *= 2, s += d) back.push(l - s);
      cut.concat(back.reverse()).forEach((t) => out.push([a[0] + (b[0] - a[0]) * t / l, a[1] + (b[1] - a[1]) * t / l]));
    }
    if (!closed) out.push(pts[n - 1]);
    return out;
  }

  /** 範囲の番号の表から、陸（land(k) が真のマス）の上で違う範囲どうしが接する辺をつないで、間引いた線にする（マスの角の座標） */
  function traceBorders(lab, gw, gh, land, eps, box) {
    const [bx0, by0, bx1, by1] = box || [0, 0, gw - 1, gh - 1];
    const W1 = gw + 1;
    const adjV = new Map();
    const addU = (a, b) => {
      if (!adjV.has(a)) adjV.set(a, []);
      if (!adjV.has(b)) adjV.set(b, []);
      adjV.get(a).push(b);
      adjV.get(b).push(a);
    };
    for (let y = by0; y <= by1; y++) {
      for (let x = bx0; x <= bx1; x++) {
        const k = y * gw + x;
        if (!land(k) || lab[k] < 0) continue;
        if (x + 1 < gw && land(k + 1) && lab[k + 1] >= 0 && lab[k + 1] !== lab[k]) addU(y * W1 + x + 1, (y + 1) * W1 + x + 1);
        if (y + 1 < gh && land(k + gw) && lab[k + gw] >= 0 && lab[k + gw] !== lab[k]) addU((y + 1) * W1 + x, (y + 1) * W1 + x + 1);
      }
    }
    const usedE = new Set();
    const ek = (a, b) => (a < b ? a + ':' + b : b + ':' + a);
    const chains = [];
    const walk = (start, first) => {
      const ch = [start];
      let prev = start;
      let cur = first;
      usedE.add(ek(start, first));
      for (let guard = 0; guard < 100000; guard++) {
        ch.push(cur);
        const nb = adjV.get(cur);
        if (nb.length !== 2) break;
        const nx = nb[0] === prev ? nb[1] : nb[0];
        if (usedE.has(ek(cur, nx))) break;
        usedE.add(ek(cur, nx));
        prev = cur;
        cur = nx;
      }
      return ch;
    };
    adjV.forEach((nb, v) => { if (nb.length !== 2) nb.forEach((w) => { if (!usedE.has(ek(v, w))) chains.push(walk(v, w)); }); });
    adjV.forEach((nb, v) => { nb.forEach((w) => { if (!usedE.has(ek(v, w))) chains.push(walk(v, w)); }); });
    return chains.filter((ch) => ch.length >= 3).map((ch) => {
      const pts = ch.map((v) => [v % W1, (v / W1) | 0]);
      if (ch[0] !== ch[ch.length - 1]) return rdp(pts, eps);
      // ほかの国の中にすっぽり入った国の境（閉じた輪）は、いちばん遠い点で2つに分けて間引く
      let far = 0; let fd = -1;
      pts.forEach((p, i) => { const d = Math.hypot(p[0] - pts[0][0], p[1] - pts[0][1]); if (d > fd) { fd = d; far = i; } });
      return rdp(pts.slice(0, far + 1), eps).concat(rdp(pts.slice(far), eps).slice(1));
    }).filter((pts) => pts.length >= 2);
  }

  /**
   * 国などの範囲の名前の置き場所を決める。lab：範囲の番号の表、names・size：番号ごとの名前と陸のマス数、obstacles：先に置いた町など。
   * 戻り値：{ inner（範囲の縁からの距離）, bestAt（いちばんよいマス）, posOf（番号ごとの { x, y, fs, halfW, rot, box }） }
   */
  function placeRegionNames(map, H, lab, names, size, obstacles, strict) {
    const { gw, gh, cell } = map;
    const N = gw * gh;
    const n = names.length;
    const world = !!(map.style && map.style.world);
    // 国名の位置：国の中で、国境や海岸から一番遠い所（山の上は少し避ける）
    const inner = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      const x = k % gw;
      const y = (k / gw) | 0;
      const r = lab[k];
      let edge = r < 0 || H[k] <= 0;
      if (!edge) edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => { const nx = x + dx; const ny = y + dy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) return true; const nk = ny * gw + nx; return lab[nk] !== r || H[nk] <= 0; });
      inner[k] = edge ? 0 : 1e9;
    }
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const k = y * gw + x;
      if (!inner[k]) continue;
      let v = inner[k];
      if (x > 0) v = Math.min(v, inner[k - 1] + 1);
      if (y > 0) v = Math.min(v, inner[k - gw] + 1);
      if (x > 0 && y > 0) v = Math.min(v, inner[k - gw - 1] + 1.414);
      if (x < gw - 1 && y > 0) v = Math.min(v, inner[k - gw + 1] + 1.414);
      inner[k] = v;
    }
    for (let y = gh - 1; y >= 0; y--) for (let x = gw - 1; x >= 0; x--) {
      const k = y * gw + x;
      if (!inner[k]) continue;
      let v = inner[k];
      if (x < gw - 1) v = Math.min(v, inner[k + 1] + 1);
      if (y < gh - 1) v = Math.min(v, inner[k + gw] + 1);
      if (x < gw - 1 && y < gh - 1) v = Math.min(v, inner[k + gw + 1] + 1.414);
      if (x > 0 && y < gh - 1) v = Math.min(v, inner[k + gw - 1] + 1.414);
      inner[k] = v;
    }
    const bestAt = new Array(n).fill(-1);
    const bestSc = new Array(n).fill(-Infinity);
    const cands = Array.from({ length: n }, () => []);
    for (let k = 0; k < N; k++) {
      const r = lab[k];
      if (r < 0 || H[k] <= 0) continue;
      const sc = Math.min(inner[k], 14) - Math.max(0, H[k] - 0.35) * 25 + inner[k] * 0.02;
      if (sc > bestSc[r]) { bestSc[r] = sc; bestAt[r] = k; }
      if (inner[k] >= 2 && (k % gw) % 2 === 0 && ((k / gw) | 0) % 2 === 0) cands[r].push({ k, sc });
    }
    // 国の形の向き（主軸）：細長い国は、国名を国の伸びる向きに少し傾ける（地図帳の面の名前の置き方）
    const mom = Array.from({ length: n }, () => [0, 0, 0, 0, 0, 0]); // n, sx, sy, sxx, syy, sxy
    for (let k = 0; k < N; k++) {
      const r = lab[k];
      if (r < 0 || H[k] <= 0) continue;
      const x = k % gw; const y = (k / gw) | 0;
      const q = mom[r]; q[0]++; q[1] += x; q[2] += y; q[3] += x * x; q[4] += y * y; q[5] += x * y;
    }
    const tilt = mom.map((q) => {
      if (q[0] < 30) return 0;
      const mx = q[1] / q[0]; const my = q[2] / q[0];
      const cxx = q[3] / q[0] - mx * mx; const cyy = q[4] / q[0] - my * my; const cxy = q[5] / q[0] - mx * my;
      const tr = cxx + cyy; const det = cxx * cyy - cxy * cxy;
      const l1 = tr / 2 + Math.sqrt(Math.max(0, tr * tr / 4 - det)); const l2 = tr / 2 - Math.sqrt(Math.max(0, tr * tr / 4 - det));
      if (l1 < l2 * 1.8) return 0; // 細長くない国はまっすぐ
      let a = 0.5 * Math.atan2(2 * cxy, cxx - cyy) * 180 / Math.PI;
      while (a > 90) a -= 180; while (a < -90) a += 180;
      // 横に寝た細長い国だけ傾ける（縦長の国は、文字を傾けても形に沿わないので、まっすぐのまま）
      if (Math.abs(a) < 7 || Math.abs(a) > 40) return 0;
      return Math.round(Math.max(-22, Math.min(22, a)));
    });
    // 国名の置き場所：大きい国から順に、ほかの国名・地図にある文字と重ならない所を選ぶ
    const boxes = (map.labels || []).filter((lb) => lb && lb.gen !== 'country' && lb.text).map((lb) => {
      const w = String(lb.text).length * (lb.size || 16) * 1.3;
      const hh = (lb.size || 16) * 1.3;
      return { x0: lb.x - w / 2, x1: lb.x + w / 2, y0: lb.y - hh / 2, y1: lb.y + hh / 2 };
    });
    // 名前のある町・城（絵と、その下に出る名前）も、国名と重ならないように
    (map.stamps || []).concat(obstacles || []).filter((st) => st.name || st.entryId).forEach((st) => {
      const w = Math.max(14, String(st.name || '').length * 7 + 8);
      boxes.push({ x0: st.x - w, x1: st.x + w, y0: st.y - 16, y1: st.y + 20 });
    });
    // 国名どうしは広めに離す（となりの国名と続けて一つの名前に読めないように）
    let wide = true; // まず国名どうしを広く離して探し、見つからなければ、ふつうの間隔で探す
    const hit = (b) => boxes.some((o) => { const px = o.country && wide ? 30 : 6; const py = o.country && wide ? 10 : 4; return b.x0 < o.x1 + px && b.x1 > o.x0 - px && b.y0 < o.y1 + py && b.y1 > o.y0 - py; });
    // 山の絵の上はなるべく避ける（文字が読みにくいので）
    const peaks = (map.stamps || []).filter((st) => /^(mountain|volcano|hill)/.test(st.a || ''));
    const onPeaks = (b) => peaks.some((st) => st.x > b.x0 - 6 && st.x < b.x1 + 6 && st.y > b.y0 && st.y - 26 * (st.s || 1) < b.y1);
    const posOf = new Array(n).fill(null);
    Array.from({ length: n }, (_, r) => r).filter((r) => size[r] && bestAt[r] >= 0).sort((a, b) => size[b] - size[a]).forEach((r) => {
      let fs0 = Math.round(Math.max(world ? 15 : 13, Math.min(world ? 28 : 30, Math.sqrt(size[r]) * (world ? 0.42 : 0.5))));
      const len = names[r].length;
      if (len > 6) fs0 = Math.max(12, Math.round(fs0 * 6 / len));
      const list = [{ k: bestAt[r], sc: bestSc[r] }].concat(cands[r].sort((a, b) => b.sc - a.sc).slice(0, 300));
      const rot = tilt[r];
      const ca = Math.abs(Math.cos(rot * Math.PI / 180)); const sa = Math.abs(Math.sin(rot * Math.PI / 180));
      const at = (k, fs) => {
        const halfW = (len * fs * 1.55) / 2 + 6;
        const ex = ca * halfW + sa * fs * 0.7; const ey = sa * halfW + ca * fs * 0.7;
        const x = Math.max(ex + cell * 2, Math.min(gw * cell - ex - cell * 2, (k % gw + 0.5) * cell));
        const y = Math.max(ey + cell * 3, Math.min(gh * cell - ey - cell * 3, (((k / gw) | 0) + 0.5) * cell));
        return { x, y, fs, halfW, rot, box: { x0: x - ex, x1: x + ex, y0: y - ey, y1: y + ey } };
      };
      // strict：名前の真ん中が、自分の国の中にある所だけ（地図の端の国は、名前を端から離すと、となりの国の上に出てしまうことがある）
      const outside = (q) => strict && lab[Math.floor(q.y / cell) * gw + Math.floor(q.x / cell)] !== r;
      let pick = null;
      for (const w of [true, false]) {
        wide = w;
        for (const [f, avoidPeaks] of [[1, true], [1, false], [0.85, true], [0.85, false], [0.72, false]]) {
          const fs = Math.max(11, Math.round(fs0 * f));
          for (const c of list) {
            if (c.sc < bestSc[r] - 6) break;
            const q = at(c.k, fs);
            if (!hit(q.box) && !(avoidPeaks && onPeaks(q.box)) && !outside(q)) { pick = q; break; }
          }
          if (pick) break;
        }
        if (pick) break;
      }
      if (!pick) {
        // それでも置けないとき（大きな国名のすぐ隣の小さな国など）は、国の中の離れた所も、いちばん小さな字で探す
        wide = false;
        for (const c of list) {
          const q = at(c.k, 11);
          if (!hit(q.box) && !outside(q)) { pick = q; break; }
        }
      }
      wide = true;
      if (!pick && strict) { const c = list.find((v) => !outside(at(v.k, 11))); if (c) pick = at(c.k, 11); }
      if (!pick) pick = at(bestAt[r], Math.max(11, Math.round(fs0 * 0.72)));
      boxes.push(Object.assign({ country: true }, pick.box));
      posOf[r] = pick;
    });
    return { inner, bestAt, posOf };
  }

  /**
   * 陸を、山の尾根や大きな川を境にしながら、いくつかの国に分ける。
   * opts: { count（0なら自動）, names（国名）, capitals（首都の印） }
   * 戻り値：{ areas, borders, labels, stamps, count }。どれも gen:'country' の印つき（作り直すときに入れ替える）
   */
  function autoCountries(map, H, B, seed, opts) {
    opts = opts || {};
    const { gw, gh, cell } = map;
    const N = gw * gh;
    const rnd = mulberry32(((seed >>> 0) || 1) + 7919);
    const name = makeNamer((seed >>> 0) + 313);
    const world = !!(map.style && map.style.world);
    const masses = landMasses(H, gw, gh, 1);
    const totalLand = masses.reduce((a, m) => a + m.n, 0);
    const empty = { areas: [], borders: [], labels: [], stamps: [], count: 0 };
    if (totalLand < 40) return empty;
    let want = opts.count > 0 ? Math.round(opts.count) : Math.round(Math.max(world ? 6 : 3, Math.min(world ? 14 : 8, totalLand / (world ? 2400 : 1900))));
    want = Math.max(1, Math.min(24, want));

    // 川のマス（国境になりやすい）
    const wet = new Uint8Array(N);
    (map.lines || []).forEach((ln) => {
      if (ln.kind !== 'river') return;
      ln.points.forEach(([px, py], i) => {
        if (i < 2) return; // 源流のあたりは境にしない
        const x = Math.floor(px / cell);
        const y = Math.floor(py / cell);
        if (x >= 0 && y >= 0 && x < gw && y < gh) wet[y * gw + x] = 1;
      });
    });

    // 国の中心（種）：大きな陸ほど多く、互いに離して置く
    const big = masses.filter((m) => m.n >= Math.max(60, totalLand * 0.03));
    if (!big.length) big.push(masses[0]);
    const bigLand = big.reduce((a, m) => a + m.n, 0);
    let quota = big.map((m) => Math.max(1, Math.round(want * m.n / bigLand)));
    // 合計を want に合わせる（大きい陸から増減）
    let sumQ = quota.reduce((a, b) => a + b, 0);
    for (let i = 0; sumQ > want && i < 200; i++) { const j = quota.indexOf(Math.max(...quota)); if (quota[j] <= 1) break; quota[j]--; sumQ--; }
    for (let i = 0; sumQ < want && i < 200; i++) { quota[i % quota.length]++; sumQ++; }
    const seeds = [];
    big.forEach((m, mi) => {
      const cand = [];
      for (let i = 0; i < m.cells.length; i += 2) {
        const k = m.cells[i];
        const h = H[k];
        if (h < 0.02 || h > 0.4) continue;
        if (B && (B[k] === 4 || B[k] === 7)) continue;
        cand.push(k);
      }
      if (!cand.length) cand.push(m.cells[0]);
      const mine = [];
      for (let q = 0; q < quota[mi]; q++) {
        let best = -1;
        let bs = -Infinity;
        for (let t = 0; t < Math.min(cand.length, 700); t++) {
          const k = cand[Math.floor(rnd() * cand.length)];
          const x = k % gw;
          const y = (k / gw) | 0;
          let d = Infinity;
          mine.forEach((o) => { d = Math.min(d, Math.hypot(o.x - x, o.y - y)); });
          // 最初の国は陸の中ほど、次からは既にある国から遠い所
          const sc = mine.length ? d - H[k] * 20 + rnd() * 3 : -Math.hypot(x - m.cx, y - m.cy) * 0.6 - H[k] * 20 + rnd() * 6;
          if (sc > bs) { bs = sc; best = k; }
        }
        if (best >= 0) mine.push({ k: best, x: best % gw, y: (best / gw) | 0 });
      }
      mine.forEach((o) => seeds.push(o));
    });
    const n = seeds.length;
    const strength = seeds.map(() => 0.78 + rnd() * 0.5); // 大きな国と小さな国ができるように

    // 広がり方（多方向からの最短経路）。山・川は越えにくく、海はもっと越えにくい
    const CD = coastDistance(H, gw, gh);
    const costAt = (k) => {
      const h = H[k];
      if (h <= 0) return CD[k] <= 2.5 ? 6 : 14;
      const x = k % gw;
      const y = (k / gw) | 0;
      let c = 1 + (h > 0.4 ? 2 + (h - 0.4) * 40 : 0) + (wet[k] ? 7 : 0);
      c *= 0.75 + vnoise(x * 0.09 + seed * 0.001, y * 0.09) * 0.5;
      return c;
    };
    const lab = new Int16Array(N).fill(-1);
    const dist = new Float64Array(N).fill(Infinity); // 64ビット（取り出すときの比較で誤差が出ないように）
    const heap = [];
    const push = (d, k, r) => {
      heap.push([d, k, r]);
      let i = heap.length - 1;
      while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; const t = heap[i]; heap[i] = heap[p]; heap[p] = t; i = p; }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1; const r = l + 1; let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === i) break;
          const t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m;
        }
      }
      return top;
    };
    seeds.forEach((o, r) => { dist[o.k] = 0; push(0, o.k, r); });
    const limit = world ? 900 : 600; // これより遠い島は、どの国にも属さない
    while (heap.length) {
      const [d, k, r] = pop();
      if (d > dist[k] || lab[k] >= 0) continue;
      lab[k] = r;
      const x = k % gw;
      const y = (k / gw) | 0;
      const nb = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dx, dy] of nb) {
        const nx = x + dx; const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const nk = ny * gw + nx;
        if (lab[nk] >= 0) continue;
        const nd = d + costAt(nk) * strength[r];
        if (nd < dist[nk] && nd < limit) { dist[nk] = nd; push(nd, nk, r); }
      }
    }
    // 海は岸の近く（2マス）だけを国の範囲に含める（塗りは陸だけに描く）
    for (let k = 0; k < N; k++) if (H[k] <= 0 && CD[k] > 2.5) lab[k] = -1;

    // 飛び地の小さなかけら（陸続きなのに離れた数マス）は、周りの国に入れる
    const seen = new Uint8Array(N);
    for (let k0 = 0; k0 < N; k0++) {
      if (seen[k0] || lab[k0] < 0 || H[k0] <= 0) continue;
      const r = lab[k0];
      const comp = [k0];
      seen[k0] = 1;
      const nbCount = new Map();
      let touchesSea = false;
      for (let i = 0; i < comp.length; i++) {
        const k = comp[i];
        const x = k % gw;
        const y = (k / gw) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx; const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
          const nk = ny * gw + nx;
          if (H[nk] <= 0) { touchesSea = true; continue; }
          if (lab[nk] === r) { if (!seen[nk]) { seen[nk] = 1; comp.push(nk); } }
          else if (lab[nk] >= 0) nbCount.set(lab[nk], (nbCount.get(lab[nk]) || 0) + 1);
        }
      }
      if (comp.length < 30 && nbCount.size) {
        let to = -1; let bc = -1;
        nbCount.forEach((c, l) => { if (c > bc) { bc = c; to = l; } });
        // 島ぜんぶが1つの国なら飛び地のまま。陸続きのかけらだけ入れ替える
        if (to >= 0 && (!touchesSea || comp.length < 12)) comp.forEach((k) => { lab[k] = to; });
      }
    }

    // 国の大きさ（陸のマス数）
    const size = new Array(n).fill(0);
    for (let k = 0; k < N; k++) if (H[k] > 0 && lab[k] >= 0) size[lab[k]]++;

    // 隣り合う国（色分けのため）
    const adj = seeds.map(() => new Set());
    for (let y = 0; y < gh; y++) {
      for (let x = 0; x < gw; x++) {
        const k = y * gw + x;
        const a = lab[k];
        if (a < 0) continue;
        if (x + 1 < gw) { const b = lab[k + 1]; if (b >= 0 && b !== a) { adj[a].add(b); adj[b].add(a); } }
        if (y + 1 < gh) { const b = lab[k + gw]; if (b >= 0 && b !== a) { adj[a].add(b); adj[b].add(a); } }
      }
    }
    const colorIdx = new Array(n).fill(-1);
    const order = seeds.map((_, i) => i).sort((a, b) => adj[b].size - adj[a].size);
    const offset = Math.floor(rnd() * COUNTRY_COLORS.length);
    // 隣の国と違う色のうち、まだあまり使っていない色を選ぶ（離れた国どうしも色がばらけるように）
    const usage = new Array(COUNTRY_COLORS.length).fill(0);
    order.forEach((r) => {
      const used = new Set(Array.from(adj[r]).map((q) => colorIdx[q]));
      let best = -1;
      for (let j = 0; j < COUNTRY_COLORS.length; j++) {
        const c = (j + offset) % COUNTRY_COLORS.length;
        if (used.has(c)) continue;
        if (best < 0 || usage[c] < usage[best]) best = c;
      }
      if (best < 0) best = offset % COUNTRY_COLORS.length;
      colorIdx[r] = best;
      usage[best]++;
    });

    // 国名
    const bySize = seeds.map((_, i) => i).sort((a, b) => size[b] - size[a]);
    const names = new Array(n).fill('');
    const stems = new Array(n).fill('');
    bySize.forEach((r, i) => {
      const stem = name();
      stems[r] = stem;
      let suf;
      if (i === 0 && n >= 4) suf = rnd() < 0.6 ? '帝国' : '王国';
      else if (size[r] < totalLand * 0.04) suf = ['公国', '大公国', '自由都市連合', '首長国'][Math.floor(rnd() * 4)];
      else suf = COUNTRY_SUFFIX[Math.floor(rnd() * COUNTRY_SUFFIX.length)];
      names[r] = stem + suf;
    });

    // 輪郭：国ごとのマスの外周をたどる（塗りは陸の形で切り抜くので、海側に少しはみ出してよい）
    const areas = [];
    const px = (v) => Math.round(v * cell * 10) / 10;
    const groupIds = seeds.map(() => sid());
    for (let r = 0; r < n; r++) {
      if (!size[r]) continue;
      traceRegion(lab, gw, gh, r, 5, 0.75).forEach(({ pts, area }) => areas.push({
        id: 'ar' + sid(), points: pts.map(([x, y]) => [px(x), px(y)]),
        color: COUNTRY_COLORS[colorIdx[r] % COUNTRY_COLORS.length], opacity: 0.36, name: names[r], land: true, group: groupIds[r], gen: 'country', _area: area,
      }));
    }
    // 大きな輪から先に塗る
    areas.sort((a, b) => b._area - a._area);
    areas.forEach((a) => { delete a._area; });

    // 国境：陸で、違う国のマスが接する辺をつないだ線
    const borders = traceBorders(lab, gw, gh, (k) => H[k] > 0, 0.7).map((pts) => ({ id: 'ln' + sid(), kind: 'border', points: pts.map(([x, y]) => [px(x), px(y)]), name: '', w: world ? 0.8 : 1, wobble: 0.12, gen: 'country' }));

    // 国名の位置
    const { inner, bestAt, posOf } = placeRegionNames(map, H, lab, names, size, opts.obstacles);
    const labels = [];
    const stamps = [];
    // 地図にもともとある町・城など（首都はこれと重ならない所に。名前のある町がある国には首都を足さない）
    const settle = (map.stamps || []).filter((st) => st.gen !== 'country' && (st.name || st.entryId || /castle|city|town|village|port|fort|capital|palace|keep|tenshu/.test(st.a || '')));
    const cellOf = (st) => {
      const gx = Math.max(0, Math.min(gw - 1, Math.floor(st.x / cell)));
      const gy = Math.max(0, Math.min(gh - 1, Math.floor(st.y / cell)));
      return lab[gy * gw + gx];
    };
    for (let r = 0; r < n; r++) {
      if (!size[r] || bestAt[r] < 0 || !posOf[r]) continue;
      // 長い国名は少し小さく。地図の端からはみ出さないよう、文字の幅の分だけ内側へ（置き場所は上で決めた）
      const { x, y, fs, halfW, rot } = posOf[r];
      let lbId = '';
      if (opts.names !== false) {
        lbId = 'lb' + sid();
        // 大きな国名は、ゆるい弧に沿わせる（手描きの地図の大きな地域名のように）
        const arc = fs >= 19 && names[r].length >= 4 ? 10 : 0;
        labels.push({ id: lbId, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, text: names[r], style: 'region', size: fs, rotation: rot || 0, vertical: false, curve: arc, gen: 'country', group: groupIds[r] });
      }
      areas.forEach((a) => { if (a.group === groupIds[r]) a.nameLabel = lbId; });
      if (opts.heraldry && lbId) {
        // 国名の横に、国の色の紋章の垂れ旗（布らしく、塗りの色より少し深い色に）
        const col = COUNTRY_COLORS[colorIdx[r] % COUNTRY_COLORS.length];
        const dk = (i) => Math.round(parseInt(col.slice(i, i + 2), 16) * 0.72).toString(16).padStart(2, '0');
        const tint = '#' + dk(1) + dk(3) + dk(5);
        const bs = Math.max(0.7, Math.min(1.3, fs / 20));
        let bx = x - halfW - 6 * bs;
        if (bx - 12 * bs < cell * 2) bx = x + halfW + 6 * bs;
        stamps.push({ id: sid(), a: 'banner', x: Math.round(bx * 10) / 10, y: Math.round((y + 17 * bs) * 10) / 10, s: Math.round(bs * 100) / 100, r: 0, f: false, v: Math.floor(rnd() * 12), tint, lp: 'none', gen: 'country' });
      }
      if (opts.capitals && !settle.some((st) => (st.name || st.entryId) && cellOf(st) === r)) {
        // 首都：国の中の、平らで住みやすい所。国名の文字とは重ならない所に
        const capName = name();
        const capW = capName.length * 12 + 18; // 首都の印と、右に出る名前の幅の目安
        const halfH = fs * 0.75 + 10;
        const lx = x;
        const ly = y;
        let ck = -1; let cs = -Infinity;
        for (let i = 0; i < 1500; i++) {
          const kk = Math.floor(rnd() * N);
          if (lab[kk] !== r || H[kk] <= 0.02 || H[kk] > 0.36) continue;
          const px = (kk % gw + 0.5) * cell;
          const py = (((kk / gw) | 0) + 0.5) * cell;
          // 国名と首都名がかぶる（傾いた国名は、文字の帯の向きで調べる）
          const ra = (rot || 0) * Math.PI / 180;
          const ux = (px - lx) * Math.cos(ra) + (py - ly) * Math.sin(ra);
          const uy = -(px - lx) * Math.sin(ra) + (py - ly) * Math.cos(ra);
          if (ux > -halfW - capW - 8 && ux < halfW + 12 && Math.abs(uy) < halfH) continue;
          if (ra && px > lx - halfW - capW && px < lx + halfW + 12 && Math.abs(py - ly) < Math.abs(Math.sin(ra)) * halfW + halfH && Math.abs(uy) < halfH + 14) continue;
          if (px + capW > gw * cell - cell * 2) continue; // 首都名が地図の端からはみ出す
          if (settle.some((st) => Math.abs(st.x - px) < 60 + capW * 0.5 && Math.abs(st.y - py) < 26)) continue; // もとからある町と重なる
          const dl = Math.hypot(px - lx, (py - ly) * 1.4);
          const sc = Math.min(inner[kk], 8) - dl / (fs * 4) - H[kk] * 6 + (wet[kk] ? 2 : 0) + (CD[kk] > 0 ? 0 : 0);
          if (sc > cs) { cs = sc; ck = kk; }
        }
        if (ck >= 0) {
          stamps.push({ id: sid(), a: world ? 'sym-capital' : 'castle', x: (ck % gw + 0.5) * cell, y: (((ck / gw) | 0) + 0.8) * cell, s: world ? 0.9 : 0.75, r: 0, f: false, v: 0, name: capName, gen: 'country' });
        }
      }
    }
    return { areas, borders, labels, stamps, count: n };
  }

  /** 折れ線の間引き（Ramer–Douglas–Peucker） */
  function rdp(pts, eps) {
    if (pts.length < 3) return pts.slice();
    const keep = new Uint8Array(pts.length);
    keep[0] = 1;
    keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop();
      const [ax, ay] = pts[a];
      const [bx, by] = pts[b];
      const L = Math.hypot(bx - ax, by - ay) || 1;
      let md = 0;
      let mi = -1;
      for (let i = a + 1; i < b; i++) {
        const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / L;
        if (d > md) { md = d; mi = i; }
      }
      if (md > eps && mi > 0) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }

  /** 古い形式の地図（地点・自動の山記号）を新しい形式に直す */
  function migrate(map) {
    map.lines = map.lines || [];
    map.areas = map.areas || [];
    map.labels = map.labels || [];
    const old = map.style || {};
    if (!Array.isArray(map.stamps)) {
      map.stamps = [];
      const n = map.gw * map.gh;
      if (old.glyphs !== false && map.height) {
        const H = decodeHeights(map.height, n);
        const B = map.biome ? decodeBiomes(map.biome, n) : new Uint8Array(n);
        map.stamps = autoStamps(map, H, B, map.seed || 1);
      }
      (map.markers || []).forEach((mk) => {
        map.stamps.push({ id: mk.id || sid(), a: 'sym-' + (mk.type || 'pin'), x: mk.x, y: mk.y, s: 1, r: 0, f: false, v: 0, name: mk.name || '', entryId: mk.entryId || '', note: mk.note || '' });
      });
      if (old.compass) map.stamps.push({ id: sid(), a: 'compass', x: map.gw * map.cell - 56, y: 68, s: 1, r: 0, f: false, v: 0 });
      map.stamps.sort((a, b) => a.y - b.y);
    }
    delete map.markers;
    const st = Object.assign(defaultStyle(old.palette), old);
    if (st.title === true) st.title = 'plain';
    if (st.title === false) st.title = 'none';
    if (st.grid === true) st.grid = 'square';
    if (st.grid === false) st.grid = 'none';
    if (st.kmPerCell == null) st.kmPerCell = 4;
    delete st.glyphs;
    delete st.compass;
    map.style = st;
    map.layers = Object.assign(defaultLayers(), map.layers || {});
    return map;
  }

  function findLand(H, gw, gh, rnd, minH, maxH) {
    for (let k = 0; k < 4000; k++) {
      const x = 6 + Math.floor(rnd() * (gw - 12));
      const y = 6 + Math.floor(rnd() * (gh - 12));
      const h = H[y * gw + x];
      if (h >= (minH == null ? 0.05 : minH) && h <= (maxH == null ? 0.35 : maxH)) return { x, y };
    }
    return { x: gw >> 1, y: gh >> 1 };
  }

  /** 解像度（世界座標 1px あたりの画素数）を地図の大きさから決める */
  function pickRes(W, H, budget) {
    return Math.max(1, Math.min(2, Math.sqrt((budget || 2.4e6) / (W * H))));
  }

  // ───── 到達圏（ここから何日で行けるか） ─────
  /**
   * start のマスから、陸の上を歩いて各マスへ着くまでの日数（ダイクストラ法）。
   * 道の上は楽に、森・湿地・丘・山は時間がかかる。海と湖は渡れない（Infinity）。
   * opts：{ kmPerCell, kmd（1日に進む km）, road（道のマスの印 Uint8Array）, cost（地面ごとの歩きにくさ）, maxDays }
   */
  /** 1マスの歩きにくさ（平らな道を 1 として何倍の時間がかかるか。海・湖は Infinity） */
  function travelFactor(hh, b, onRoad, cost) {
    if (!(hh > 0)) return Infinity;
    const relief = hh > 0.42 ? 2 : hh > 0.3 ? 1 : 0;
    if (onRoad) return relief === 2 ? 1.5 : relief === 1 ? 1.15 : 1;
    return Math.min(4, ((cost || [])[b] || 1.2) * (relief === 2 ? 2.2 : relief === 1 ? 1.3 : 1));
  }
  function reachDays(H, B, gw, gh, start, opts) {
    opts = opts || {};
    const N = gw * gh;
    const out = new Float32Array(N).fill(Infinity);
    if (start < 0 || start >= N || !(H[start] > 0)) return out;
    const kmd = opts.kmd > 0 ? opts.kmd : 30;
    const kpc = opts.kmPerCell > 0 ? opts.kmPerCell : 4;
    const cost = opts.cost || [];
    const road = opts.road || null;
    const maxDays = opts.maxDays > 0 ? opts.maxDays : Infinity;
    // マスごとの歩きにくさ（道：1、道のない所：地面×起伏。4倍まで）
    const f = new Float32Array(N);
    for (let i = 0; i < N; i++) f[i] = travelFactor(H[i], B ? B[i] || 0 : 0, !!(road && road[i]), cost);
    const heap = []; const pr = [];
    const push = (i, v) => { heap.push(i); pr.push(v); let k = heap.length - 1; while (k > 0) { const q = (k - 1) >> 1; if (pr[q] <= pr[k]) break; [heap[q], heap[k]] = [heap[k], heap[q]]; [pr[q], pr[k]] = [pr[k], pr[q]]; k = q; } };
    let popped = 0;
    const pop = () => {
      const top = heap[0]; popped = pr[0];
      const li = heap.pop(); const lp = pr.pop();
      if (heap.length) {
        heap[0] = li; pr[0] = lp;
        let k = 0;
        for (;;) { const l = k * 2 + 1; const r = l + 1; let mn = k; if (l < heap.length && pr[l] < pr[mn]) mn = l; if (r < heap.length && pr[r] < pr[mn]) mn = r; if (mn === k) break; [heap[mn], heap[k]] = [heap[k], heap[mn]]; [pr[mn], pr[k]] = [pr[k], pr[mn]]; k = mn; }
      }
      return top;
    };
    const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
    const kmLimit = maxDays * kmd;
    const dist = new Float64Array(N).fill(Infinity); // 64ビット：丸めで同じマスを何度も積まないように
    dist[start] = 0;
    push(start, 0);
    while (heap.length) {
      const cur = pop();
      const dc = dist[cur];
      if (popped > dc + 1e-6) continue; // もっと近い道がすでに見つかっている
      if (dc > kmLimit) break;
      const cx = cur % gw; const cy = (cur / gw) | 0;
      for (const [dx, dy, dl] of D) {
        const x = cx + dx; const y = cy + dy;
        if (x < 0 || y < 0 || x >= gw || y >= gh) continue;
        const n = y * gw + x;
        if (f[n] === Infinity) continue;
        // 斜めは、角の両側が海なら通れない（細い海峡を斜めにすり抜けない）
        if (dx && dy && f[cy * gw + x] === Infinity && f[y * gw + cx] === Infinity) continue;
        const v = dc + dl * kpc * (f[cur] + f[n]) / 2;
        if (v < dist[n]) { dist[n] = v; push(n, v); }
      }
    }
    for (let i = 0; i < N; i++) if (dist[i] <= kmLimit) out[i] = dist[i] / kmd;
    return out;
  }

  /**
   * 等値線（マーチングスクエア）：マスの中心の値が level 以下の所を囲む線。
   * 戻り値：点列の配列（マス単位の座標。マスの中心が整数＋0.5）
   */
  function isolines(V, gw, gh, level) {
    const cap = (v) => (v === Infinity || v !== v ? level * 4 + 1 : v);
    const segs = [];
    const lerp = (a, b) => { const va = cap(a); const vb = cap(b); return va === vb ? 0.5 : Math.max(0, Math.min(1, (level - va) / (vb - va))); };
    for (let y = 0; y < gh - 1; y++) {
      for (let x = 0; x < gw - 1; x++) {
        const a = V[y * gw + x]; const b = V[y * gw + x + 1]; const c = V[(y + 1) * gw + x + 1]; const d = V[(y + 1) * gw + x];
        const k = (cap(a) <= level ? 8 : 0) | (cap(b) <= level ? 4 : 0) | (cap(c) <= level ? 2 : 0) | (cap(d) <= level ? 1 : 0);
        if (k === 0 || k === 15) continue;
        const X0 = x + 0.5; const Y0 = y + 0.5;
        const top = [X0 + lerp(a, b), Y0]; const right = [X0 + 1, Y0 + lerp(b, c)];
        const bottom = [X0 + lerp(d, c), Y0 + 1]; const left = [X0, Y0 + lerp(a, d)];
        const T = {
          1: [[left, bottom]], 2: [[bottom, right]], 3: [[left, right]], 4: [[top, right]], 5: [[left, top], [bottom, right]], 6: [[top, bottom]], 7: [[left, top]],
          8: [[left, top]], 9: [[top, bottom]], 10: [[top, right], [left, bottom]], 11: [[top, right]], 12: [[left, right]], 13: [[bottom, right]], 14: [[left, bottom]],
        }[k];
        T.forEach((sg) => segs.push(sg));
      }
    }
    // 端点でつないで線にする
    const key = (p) => Math.round(p[0] * 1000) + ',' + Math.round(p[1] * 1000);
    const ends = new Map();
    segs.forEach((sg, i) => { [0, 1].forEach((e) => { const kk = key(sg[e]); if (!ends.has(kk)) ends.set(kk, []); ends.get(kk).push(i); }); });
    const used = new Uint8Array(segs.length);
    const lines = [];
    for (let i = 0; i < segs.length; i++) {
      if (used[i]) continue;
      used[i] = 1;
      const line = [segs[i][0], segs[i][1]];
      for (let dir = 0; dir < 2; dir++) {
        for (;;) {
          const tip = dir === 0 ? line[line.length - 1] : line[0];
          const next = (ends.get(key(tip)) || []).find((j) => !used[j]);
          if (next == null) break;
          used[next] = 1;
          const sg = segs[next];
          const other = key(sg[0]) === key(tip) ? sg[1] : sg[0];
          if (dir === 0) line.push(other); else line.unshift(other);
        }
      }
      lines.push(line);
    }
    return lines;
  }

  NS.MapEngine = {
    BIOMES, PALETTES, PRESETS, SIZES, COUNTRY_COLORS, CLIMATES, windMoisture, worldWindDir, GRADES, normGrade, gradeIsNone, gradeMatrix, applyGrade, cellKm, symbolScale, planetIce, planetIceEdge, mulberry32, makeNoise, hash2, vnoise, generate, heightsFromMask, autoBiome, renderTerrain, terrainFields, giveFields, FIELD_REACH, autoStamps, thinTrees, autoWorldTowns, terrainRoute, riverCrossCells, roadWiggle, roadRuns,
    encodeHeights, decodeHeights, encodeBiomes, decodeBiomes, newMap, migrate, autoRivers, riverProfile, riverRange, autoSettlements, autoLandmarks, labelGlyphs, compassSpot, autoWorldLabels, autoCountries, traceRegion, traceBorders, evenEdges, rdp, placeRegionNames, autoFeatureNames, regionMap, mapGeo, azimuthal, graticule, isWorld, geoAt, geoRadius, greatCircleKm, geoStep, fmtGeo, legacyRegionGeo, clipPolygon, makeNamer, findLand, pickRes, sampleH, defaultStyle, sid, reachDays, isolines, travelFactor,
  };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
