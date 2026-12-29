if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 生物の図（横から見た姿・骨格・大きさ比べ）
 * 設定資料の「生物」の体の形と大きさから、その場で図を作る（外部の画像生成は使わない）。
 * 体は「背骨の線＋太さ」と「脚・翼・頭」の組み合わせで作り、骨格もそこから組み立てる。
 * 出力は SVG の文字列（Node でも動く）。
 */
(function (NS) {
  'use strict';

  const D2R = Math.PI / 180;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, s) => [a[0] * s, a[1] * s];
  const len = (a) => Math.hypot(a[0], a[1]);
  const dir = (deg) => [Math.cos(deg * D2R), Math.sin(deg * D2R)];
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const norm = (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
  const perp = (a) => [-a[1], a[0]];
  const ang = (a) => Math.atan2(a[1], a[0]) / D2R;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const f1 = (n) => (Math.round(n * 10) / 10).toString();
  const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const HEX = /^#[0-9a-f]{6}$/i;

  function rng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ───── 色 ─────
  function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function hex(c) { return '#' + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join(''); }
  function mix(a, b, t) { const x = rgb(a); const y = rgb(b); return hex([lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)]); }

  // ───── 曲線 ─────
  /** Catmull-Rom で点列をなめらかに補間（値の列 extra も同じ割合で補間） */
  function crSample(pts, per, extra) {
    const n = pts.length;
    const out = [];
    const ex = (extra || []).map(() => []);
    const cr = (p0, p1, p2, p3, t) => 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
    for (let i = 0; i < n - 1; i++) {
      const i0 = Math.max(0, i - 1);
      const i3 = Math.min(n - 1, i + 2);
      for (let s = 0; s < per; s++) {
        const t = s / per;
        out.push([cr(pts[i0][0], pts[i][0], pts[i + 1][0], pts[i3][0], t), cr(pts[i0][1], pts[i][1], pts[i + 1][1], pts[i3][1], t)]);
        (extra || []).forEach((arr, k) => ex[k].push(cr(arr[i0], arr[i], arr[i + 1], arr[i3], t)));
      }
    }
    out.push(pts[n - 1].slice(0, 2));
    (extra || []).forEach((arr, k) => ex[k].push(arr[n - 1]));
    return { pts: out, extra: ex };
  }
  /** 点列を SVG のパスに（3つめの要素が真の点は角にする） */
  function pathD(pts, closed, tension) {
    const n = pts.length;
    if (n < 2) return '';
    const T = tension == null ? 1 : tension;
    const P = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
    let d = 'M' + f1(P(0)[0]) + ' ' + f1(P(0)[1]);
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const p0 = P(i - 1); const p1 = P(i); const p2 = P(i + 1); const p3 = P(i + 2);
      if (T === 0) { d += 'L' + f1(p2[0]) + ' ' + f1(p2[1]); continue; }
      const k1 = p1[2] ? 0 : T / 6;
      const k2 = p2[2] ? 0 : T / 6;
      d += 'C' + f1(p1[0] + (p2[0] - p0[0]) * k1) + ' ' + f1(p1[1] + (p2[1] - p0[1]) * k1) + ' '
        + f1(p2[0] - (p3[0] - p1[0]) * k2) + ' ' + f1(p2[1] - (p3[1] - p1[1]) * k2) + ' ' + f1(p2[0]) + ' ' + f1(p2[1]);
    }
    return closed ? d + 'Z' : d;
  }
  function polyArea(pts) {
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i]; const q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; }
    return Math.abs(a) / 2;
  }
  function inPoly(pts, x, y) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0]; const yi = pts[i][1]; const xj = pts[j][0]; const yj = pts[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / ((yj - yi) || 1e-9) + xi) inside = !inside;
    }
    return inside;
  }
  /**
   * 継ぎ目を描かない輪郭：closed な点列のうち、polys（先に描いた胴など）の外にある部分だけを、
   * 開いた線の列として返す（内側に入る所で線を止め、胴から頭がなめらかに続いて見えるように）
   */
  function seamRuns(pts, polys) {
    const n = pts.length;
    const out = pts.map((q) => !polys.some((poly) => inPoly(poly, q[0], q[1])));
    if (out.every(Boolean)) return [pts.concat([pts[0]])];
    if (!out.some(Boolean)) return [];
    const runs = [];
    // 内側の点から始めて、外側が続く区間を拾う（両端は内側の点を1つ含めて胴の線につなぐ）
    let start = out.findIndex((v) => !v);
    for (let k = 1; k <= n; k++) {
      const i = (start + k) % n;
      if (out[i] && !out[(i - 1 + n) % n]) {
        // 線の端は、外の点と内の点のあいだの、ちょうど胴の輪郭の所（二分法で探す）
        const edge = (a, b) => {
          let lo = a; let hi = b; // lo：外、hi：内
          for (let it = 0; it < 10; it++) {
            const mid = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
            if (polys.some((poly) => inPoly(poly, mid[0], mid[1]))) hi = mid; else lo = mid;
          }
          return lo;
        };
        const run = [edge(pts[i], pts[(i - 1 + n) % n])];
        let j = i;
        let last = i;
        while (out[j]) { run.push(pts[j]); last = j; j = (j + 1) % n; if (j === i) break; }
        run.push(edge(pts[last], pts[j]));
        runs.push(run);
      }
    }
    return runs;
  }

  /** 2本の骨で root から target へ届く関節の位置（bend: 1=前へ曲がる、-1=後ろへ） */
  function ik(root, target, a, b, bend) {
    const d = sub(target, root);
    const dist = clamp(len(d), Math.abs(a - b) + 1e-4, a + b - 1e-4);
    const base = ang(d);
    const cosA = clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1);
    const al = Math.acos(cosA) / D2R;
    const j1 = add(root, mul(dir(base + al), a));
    const j2 = add(root, mul(dir(base - al), a));
    // bend>0：関節が前（x が大きい側）へ出る向き。root→target の線のどちら側かで選ぶ
    const side = (j) => d[0] * (j[1] - root[1]) - d[1] * (j[0] - root[0]);
    const want = d[1] <= 0 ? bend : -bend;
    const joint = (side(j1) * want > 0) ? j1 : j2;
    const end = add(joint, mul(norm(sub(target, joint)), b));
    return { joint, end };
  }
  /** 骨の鎖に沿った肉づき（点ごとの太さ）を、閉じた輪郭の点列に */
  function limbOutline(chain, widths) {
    const L = [];
    const R = [];
    for (let i = 0; i < chain.length; i++) {
      const prev = chain[Math.max(0, i - 1)];
      const next = chain[Math.min(chain.length - 1, i + 1)];
      const nrm = perp(norm(sub(next, prev)));
      L.push(add(chain[i], mul(nrm, widths[i] / 2)));
      R.push(add(chain[i], mul(nrm, -widths[i] / 2)));
    }
    return L.concat(R.reverse());
  }

  // ───── 体の形のひな形 ─────
  // plan：体の組み立て方。head：頭の形。feet：足先。sliders（0〜1）：neck 首・tail 尾・legs 脚・bulk 胴の太さ・head 頭・wing 翼
  const PRESETS = {
    dragon: { label: '竜（四本脚・翼）', plan: 'quad', head: 'reptile', feet: 'claw', wings: 'bat', horns: 'back', ridge: 'spikes', tailTip: 'spade', skin: 'scale', neck: 0.55, tail: 0.6, legs: 0.5, bulk: 0.6, headSize: 0.55, wing: 0.6, size: 30, color: '#55604a', belly: '#c8b48a' },
    wyvern: { label: '飛竜（翼が前脚）', plan: 'biped', head: 'reptile', feet: 'claw', wings: 'bat', horns: 'back', ridge: 'spikes', tailTip: 'spade', skin: 'scale', neck: 0.5, tail: 0.6, legs: 0.5, bulk: 0.4, headSize: 0.5, wing: 0.65, size: 15, color: '#6b4a3a', belly: '#d2b48c' },
    eastern: { label: '東洋の龍', plan: 'serpent', fly: true, legs4: true, head: 'eastern', feet: 'claw', wings: 'none', horns: 'antler', ridge: 'mane', tailTip: 'tuft', skin: 'scale', neck: 0.5, tail: 0.55, legs: 0.4, bulk: 0.45, headSize: 0.5, wing: 0.5, size: 40, color: '#2f6b5e', belly: '#d9c27a' },
    serpent: { label: '大蛇・海蛇', plan: 'serpent', head: 'snake', feet: 'none', wings: 'none', horns: 'none', ridge: 'none', tailTip: 'none', skin: 'scale', neck: 0.55, tail: 0.5, legs: 0, bulk: 0.45, headSize: 0.5, wing: 0, size: 12, color: '#4d5a3a', belly: '#d6c99a' },
    raptor: { label: '恐竜（二本脚）', plan: 'biped', head: 'reptile', feet: 'claw', wings: 'none', horns: 'none', ridge: 'none', tailTip: 'none', skin: 'scale', neck: 0.35, tail: 0.55, legs: 0.5, bulk: 0.5, headSize: 0.6, wing: 0, size: 12, color: '#6d6450', belly: '#cbbd9a' },
    wolf: { label: '狼・犬の獣', plan: 'quad', head: 'canine', feet: 'paw', wings: 'none', horns: 'none', ridge: 'none', tailTip: 'bushy', skin: 'fur', neck: 0.35, tail: 0.35, legs: 0.42, bulk: 0.45, headSize: 0.5, wing: 0, size: 1.8, color: '#6e6a64', belly: '#cfc8bb' },
    lion: { label: '獅子・猫の獣', plan: 'quad', head: 'feline', feet: 'paw', wings: 'none', horns: 'none', ridge: 'mane', tailTip: 'tuft', skin: 'fur', neck: 0.3, tail: 0.45, legs: 0.36, bulk: 0.55, headSize: 0.55, wing: 0, size: 3, color: '#b08a52', belly: '#e0c9a0' },
    bear: { label: '熊・大きな獣', plan: 'quad', head: 'bear', feet: 'plant', wings: 'none', horns: 'none', ridge: 'none', tailTip: 'none', skin: 'fur', neck: 0.3, tail: 0, legs: 0.3, bulk: 0.62, headSize: 0.5, wing: 0, size: 2.4, color: '#5a4636', belly: '#8a705a' },
    horse: { label: '馬・鹿', plan: 'quad', head: 'equine', feet: 'hoof', wings: 'none', horns: 'none', ridge: 'mane', tailTip: 'hair', skin: 'fur', neck: 0.6, tail: 0.25, legs: 0.45, bulk: 0.55, headSize: 0.5, wing: 0, size: 2.6, color: '#8a6a4a', belly: '#b89a7a' },
    pegasus: { label: '天馬・一角獣', plan: 'quad', head: 'equine', feet: 'hoof', wings: 'feather', horns: 'unicorn', ridge: 'mane', tailTip: 'hair', skin: 'fur', neck: 0.6, tail: 0.25, legs: 0.45, bulk: 0.55, headSize: 0.5, wing: 0.55, size: 2.6, color: '#e9e4d8', belly: '#f4f0e6' },
    griffin: { label: 'グリフォン', plan: 'quad', head: 'beak', feet: 'paw', frontFeet: 'talon', wings: 'feather', horns: 'none', ridge: 'none', tailTip: 'tuft', skin: 'fur', neck: 0.35, tail: 0.45, legs: 0.5, bulk: 0.5, headSize: 0.5, wing: 0.55, size: 4, color: '#a8834f', belly: '#efe6d2' },
    bird: { label: '鳥・怪鳥', plan: 'bird', head: 'beak', feet: 'talon', wings: 'feather', wingPose: 'fold', horns: 'none', ridge: 'none', tailTip: 'fan', skin: 'feather', neck: 0.32, tail: 0.4, legs: 0.45, bulk: 0.5, headSize: 0.5, wing: 0.6, size: 1, color: '#6b5440', belly: '#d8c8a8' },
    giant: { label: '巨人・鬼', plan: 'humanoid', head: 'human', feet: 'foot', wings: 'none', horns: 'none', ridge: 'none', tailTip: 'none', skin: 'smooth', neck: 0.3, tail: 0, legs: 0.5, bulk: 0.55, headSize: 0.5, wing: 0, size: 8, color: '#8f7a64', belly: '#a89480' },
    hydra: { label: 'ヒュドラ（多頭の竜）', plan: 'quad', head: 'reptile', feet: 'claw', wings: 'none', horns: 'none', ridge: 'spikes', tailTip: 'none', skin: 'scale', neck: 0.7, tail: 0.45, legs: 0.38, bulk: 0.65, headSize: 0.38, wing: 0.5, size: 20, color: '#3f5a3a', belly: '#b8b07a', heads: 5 },
    cerberus: { label: 'ケルベロス（三つ首の犬）', plan: 'quad', head: 'canine', feet: 'paw', wings: 'none', horns: 'none', ridge: 'none', tailTip: 'none', skin: 'fur', neck: 0.35, tail: 0.4, legs: 0.45, bulk: 0.6, headSize: 0.5, wing: 0, size: 4, color: '#2e2a28', belly: '#5a4a40', heads: 3 },
    orochi: { label: '八岐大蛇（八つの頭の大蛇）', plan: 'serpent', head: 'snake', feet: 'none', wings: 'none', horns: 'none', ridge: 'spikes', tailTip: 'none', skin: 'scale', neck: 0.6, tail: 0.55, legs: 0, bulk: 0.6, headSize: 0.5, wing: 0, size: 60, color: '#4a3d2c', belly: '#a8463a', heads: 8 },
    whale: { label: '鯨・海の巨獣', plan: 'fish', head: 'whale', feet: 'none', wings: 'none', horns: 'none', ridge: 'none', tailTip: 'fluke', skin: 'smooth', neck: 0, tail: 0.5, legs: 0, bulk: 0.5, headSize: 0.5, wing: 0, size: 25, color: '#3e5266', belly: '#c9d2d6' },
    fish: { label: '大魚・鮫', plan: 'fish', head: 'shark', feet: 'none', wings: 'none', horns: 'none', ridge: 'fin', tailTip: 'fin', skin: 'smooth', neck: 0, tail: 0.5, legs: 0, bulk: 0.4, headSize: 0.5, wing: 0, size: 6, color: '#5d6e7a', belly: '#e3e6e2' },
    insect: { label: '大蟲（甲虫）', plan: 'insect', head: 'insect', feet: 'none', wings: 'none', horns: 'none', ridge: 'none', tailTip: 'none', skin: 'shell', neck: 0, tail: 0.5, legs: 0.5, bulk: 0.5, headSize: 0.5, wing: 0, size: 2, color: '#3b2e2a', belly: '#5a4438' },
    spider: { label: '大蜘蛛', plan: 'spider', head: 'insect', feet: 'none', wings: 'none', horns: 'none', ridge: 'none', tailTip: 'none', skin: 'fur', neck: 0, tail: 0.5, legs: 0.55, bulk: 0.5, headSize: 0.5, wing: 0, size: 3, color: '#3a3430', belly: '#8a2a20' },
    slime: { label: 'スライム', plan: 'blob', head: 'none', feet: 'none', wings: 'none', horns: 'none', ridge: 'none', tailTip: 'none', skin: 'jelly', neck: 0, tail: 0, legs: 0, bulk: 0.5, headSize: 0.5, wing: 0, size: 1, color: '#4f9ccf', belly: '#bfe3f5' },
  };
  const OPTIONS = {
    horns: [['none', 'なし'], ['back', '後ろへ反る角'], ['ram', '巻き角'], ['antler', '枝分かれの角'], ['unicorn', '一本角'], ['bull', '牛のような角']],
    wings: [['none', 'なし'], ['bat', 'こうもり型（膜）'], ['feather', '鳥型（羽根）']],
    wingPose: [['up', '広げる'], ['fold', 'たたむ']],
    ridge: [['none', 'なし'], ['spikes', 'とげ'], ['fin', '背びれ'], ['mane', 'たてがみ']],
    tailTip: [['none', 'そのまま'], ['spade', '矢じり'], ['tuft', '房'], ['club', 'こぶ'], ['bushy', 'ふさふさ'], ['hair', '長い毛'], ['fan', '扇の羽根'], ['fluke', '尾びれ（横）'], ['fin', '尾びれ（縦）']],
  };
  const VIEWS = [['figure', '姿'], ['skeleton', '骨格'], ['xray', '透かし']];
  const HEADS_LIST = [1, 2, 3, 5, 7, 8, 9];
  const COLORS = ['#55604a', '#2f6b5e', '#3e5266', '#6b4a3a', '#8a2f2a', '#3a3430', '#6e6a64', '#b08a52', '#8a6a4a', '#d8d2c4', '#4f9ccf', '#6a4a8a'];
  const BELLIES = ['#c8b48a', '#d9c27a', '#efe6d2', '#c9d2d6', '#8a705a', '#b84a3a', '#bfe3f5', '#3a3430'];

  /** 図の設定（保存されている分）とひな形を合わせて、描くための値にする */
  function resolve(fig) {
    fig = fig || {};
    const id = PRESETS[fig.preset] ? fig.preset : 'dragon';
    const P = PRESETS[id];
    const num = (k, d) => (Number.isFinite(+fig[k]) ? clamp(+fig[k], 0, 1) : d);
    const pick = (k, list) => (list.some((o) => o[0] === fig[k]) ? fig[k] : P[k]);
    return {
      preset: id, plan: P.plan, head: P.head, feet: P.feet, frontFeet: P.frontFeet || P.feet, fly: !!P.fly, legs4: !!P.legs4, skin: P.skin,
      neck: num('neck', P.neck), tail: num('tail', P.tail), legs: num('legs', P.legs), bulk: num('bulk', P.bulk), headSize: num('head', P.headSize), wing: num('wing', P.wing || 0.5),
      horns: pick('horns', OPTIONS.horns), wings: P.plan === 'quad' || P.plan === 'biped' || P.plan === 'bird' || P.plan === 'humanoid' ? pick('wings', OPTIONS.wings) : 'none',
      wingPose: fig.wingPose === 'fold' || fig.wingPose === 'up' ? fig.wingPose : (P.wingPose || 'up'),
      ridge: pick('ridge', OPTIONS.ridge), tailTip: pick('tailTip', OPTIONS.tailTip),
      color: HEX.test(fig.color || '') ? fig.color : P.color, belly: HEX.test(fig.belly || '') ? fig.belly : P.belly,
      seed: Number.isFinite(+fig.seed) ? +fig.seed : 1,
      heads: P.plan === 'quad' || P.plan === 'biped' || P.plan === 'serpent' ? clamp(Math.round(Number.isFinite(+fig.heads) && +fig.heads > 0 ? +fig.heads : (P.heads || 1)), 1, 9) : 1,
    };
  }

  // ───── 頭（頭の付け根を原点、頭の向きを +x、長さ 1 の座標） ─────
  // shape：肉づき、skull：頭骨、eye：目、jaw：口の線、nose：鼻の穴、teeth：歯を並べる区間
  const HEADS = {
    reptile: {
      shape: [[-0.12, 0.27], [0.12, 0.31], [0.34, 0.33], [0.46, 0.29], [0.6, 0.23], [0.86, 0.16], [0.99, 0.09], [1.0, -0.02, 1], [0.93, -0.08], [0.62, -0.15], [0.3, -0.22], [0.04, -0.29], [-0.14, -0.24]],
      skull: [[-0.08, 0.2], [0.12, 0.27], [0.36, 0.29], [0.58, 0.21], [0.86, 0.14], [0.99, 0.07], [0.99, -0.02, 1], [0.6, -0.05], [0.2, -0.06], [-0.08, -0.08]],
      jawBone: [[-0.1, -0.06], [0.3, -0.08], [0.95, -0.05, 1], [0.6, -0.13], [0.25, -0.2], [0.0, -0.22], [-0.12, -0.16]],
      holes: [[0.4, 0.17, 0.085, 0.07], [0.66, 0.09, 0.09, 0.045], [0.12, 0.08, 0.07, 0.06], [0.92, 0.07, 0.03, 0.025]],
      eye: [0.41, 0.18], jaw: [[0.99, -0.03], [0.6, -0.06], [0.3, -0.07], [0.18, -0.03]], nose: [0.9, 0.11], teeth: [0.25, 0.97], horn: [0.12, 0.27],
    },
    eastern: {
      shape: [[-0.12, 0.27], [0.12, 0.33], [0.32, 0.34], [0.44, 0.27], [0.62, 0.22], [0.8, 0.22], [0.92, 0.2], [1.02, 0.1], [1.0, -0.02, 1], [0.93, -0.07], [0.62, -0.14], [0.3, -0.2], [0.04, -0.27], [-0.14, -0.22]],
      skull: [[-0.08, 0.2], [0.12, 0.27], [0.36, 0.29], [0.58, 0.2], [0.86, 0.16], [0.99, 0.08], [0.99, -0.02, 1], [0.6, -0.05], [0.2, -0.06], [-0.08, -0.08]],
      jawBone: [[-0.1, -0.06], [0.3, -0.08], [0.95, -0.05, 1], [0.6, -0.12], [0.25, -0.18], [0.0, -0.2], [-0.12, -0.15]],
      holes: [[0.38, 0.17, 0.085, 0.07], [0.66, 0.1, 0.08, 0.04], [0.92, 0.08, 0.03, 0.025]],
      eye: [0.38, 0.19], jaw: [[0.99, -0.03], [0.6, -0.06], [0.3, -0.07], [0.16, -0.02]], nose: [0.93, 0.13], teeth: [0.3, 0.97], horn: [0.1, 0.28], whiskers: true,
    },
    snake: {
      shape: [[-0.15, 0.22], [0.2, 0.27], [0.55, 0.26], [0.85, 0.16], [1.0, 0.04], [0.98, -0.06, 1], [0.8, -0.12], [0.4, -0.18], [0.0, -0.22], [-0.15, -0.2]],
      skull: [[-0.1, 0.17], [0.2, 0.22], [0.55, 0.21], [0.85, 0.12], [0.97, 0.03], [0.95, -0.03, 1], [0.5, -0.04], [-0.1, -0.06]],
      jawBone: [[-0.12, -0.06], [0.5, -0.06], [0.93, -0.06, 1], [0.6, -0.12], [0.1, -0.17], [-0.14, -0.14]],
      holes: [[0.62, 0.11, 0.08, 0.065], [0.9, 0.05, 0.025, 0.02]],
      eye: [0.62, 0.12], jaw: [[0.98, -0.04], [0.5, -0.06], [0.2, -0.07]], nose: [0.93, 0.08], teeth: [0.3, 0.9], horn: [0.3, 0.24], tongue: true,
    },
    canine: {
      shape: [[-0.12, 0.3], [0.12, 0.38], [0.36, 0.38], [0.5, 0.27], [0.8, 0.2], [0.97, 0.16], [1.0, 0.06, 1], [0.95, -0.02], [0.86, -0.08], [0.6, -0.16], [0.3, -0.24], [0.02, -0.32], [-0.16, -0.26]],
      skull: [[-0.1, 0.24], [0.12, 0.33], [0.36, 0.33], [0.5, 0.23], [0.8, 0.16], [0.97, 0.12], [0.98, 0.02, 1], [0.6, -0.04], [0.2, -0.05], [-0.1, -0.08]],
      jawBone: [[-0.08, -0.08], [0.3, -0.07], [0.92, -0.03, 1], [0.6, -0.12], [0.3, -0.18], [0.05, -0.24], [-0.1, -0.18]],
      holes: [[0.38, 0.19, 0.085, 0.08], [0.12, 0.1, 0.08, 0.06], [0.95, 0.07, 0.025, 0.03]],
      eye: [0.4, 0.22], jaw: [[0.95, -0.02], [0.6, -0.07], [0.32, -0.09]], nose: [0.97, 0.1], noseBlob: true, teeth: [0.4, 0.94], horn: [0.1, 0.33], ear: [[0.0, 0.32], [0.1, 0.66, 1], [0.26, 0.36]],
    },
    feline: {
      // 猫の仲間：丸い頭、短く深い鼻づら、低く丸い耳（獅子は鼻すじがまっすぐで、あごが太い）
      shape: [[-0.14, 0.3], [0.1, 0.42], [0.36, 0.44], [0.55, 0.36], [0.78, 0.26], [0.95, 0.17], [1.0, 0.06, 1], [0.98, -0.06], [0.9, -0.18], [0.72, -0.25], [0.4, -0.3], [0.08, -0.34], [-0.16, -0.27]],
      skull: [[-0.12, 0.24], [0.1, 0.36], [0.36, 0.38], [0.55, 0.3], [0.78, 0.2], [0.94, 0.12], [0.95, 0.0, 1], [0.6, -0.05], [0.2, -0.06], [-0.12, -0.08]],
      jawBone: [[-0.1, -0.08], [0.3, -0.07], [0.9, -0.06, 1], [0.85, -0.17], [0.6, -0.22], [0.3, -0.24], [0.05, -0.27], [-0.12, -0.2]],
      holes: [[0.5, 0.2, 0.11, 0.1], [0.94, 0.06, 0.025, 0.03]],
      eye: [0.5, 0.23], jaw: [[0.97, -0.06], [0.82, -0.1], [0.62, -0.1]], nose: [0.97, 0.09], noseBlob: true, teeth: [0.55, 0.92], horn: [0.12, 0.38], ear: [[0.04, 0.38], [0.05, 0.55], [0.16, 0.59], [0.25, 0.42]],
    },
    bear: {
      // ヒグマ：丸く大きな頭、目と鼻のあいだが少しくぼむ（しゃくれた顔）、太く短めの鼻づらと大きな鼻、小さく丸い耳
      shape: [[-0.2, 0.32], [-0.02, 0.46], [0.2, 0.5], [0.4, 0.45], [0.52, 0.34], [0.64, 0.27], [0.8, 0.25], [0.93, 0.24], [1.0, 0.18], [1.02, 0.08], [0.99, -0.02], [0.92, -0.09], [0.76, -0.14], [0.56, -0.2], [0.36, -0.3], [0.12, -0.38], [-0.1, -0.38], [-0.24, -0.26]],
      skull: [[-0.14, 0.24], [0.1, 0.38], [0.36, 0.38], [0.52, 0.26], [0.78, 0.18], [0.96, 0.12], [0.97, 0.02, 1], [0.6, -0.05], [0.2, -0.06], [-0.12, -0.1]],
      jawBone: [[-0.1, -0.1], [0.3, -0.08], [0.92, -0.05, 1], [0.86, -0.13], [0.6, -0.18], [0.3, -0.24], [0.05, -0.3], [-0.12, -0.22]],
      holes: [[0.48, 0.2, 0.08, 0.075], [0.96, 0.08, 0.025, 0.03]],
      eye: [0.5, 0.22], jaw: [[0.97, -0.05], [0.8, -0.09], [0.62, -0.1]], nose: [1.0, 0.11], noseBlob: true, teeth: [0.55, 0.92], horn: [0.12, 0.42], ear: [[-0.04, 0.42], [-0.04, 0.58], [0.06, 0.64], [0.16, 0.6], [0.18, 0.46]],
    },
    equine: {
      shape: [[-0.1, 0.3], [0.1, 0.36], [0.28, 0.33], [0.6, 0.2], [0.88, 0.1], [1.0, 0.02], [1.0, -0.1, 1], [0.92, -0.18], [0.78, -0.17], [0.5, -0.2], [0.24, -0.34], [0.0, -0.36], [-0.14, -0.26]],
      skull: [[-0.08, 0.24], [0.1, 0.3], [0.28, 0.28], [0.6, 0.16], [0.88, 0.07], [0.98, -0.02, 1], [0.6, -0.06], [0.2, -0.06], [-0.08, -0.08]],
      jawBone: [[-0.1, -0.08], [0.3, -0.08], [0.95, -0.08, 1], [0.7, -0.14], [0.3, -0.26], [0.04, -0.3], [-0.1, -0.2]],
      holes: [[0.24, 0.17, 0.075, 0.07], [0.9, 0.0, 0.035, 0.03]],
      eye: [0.25, 0.18], jaw: [[0.98, -0.1], [0.86, -0.12]], nose: [0.93, 0.0], teeth: [0.75, 0.95], horn: [0.18, 0.33], ear: [[0.0, 0.33], [0.04, 0.6, 1], [0.14, 0.34]],
    },
    beak: {
      shape: [[-0.14, 0.24], [0.06, 0.38], [0.3, 0.4], [0.5, 0.3], [0.62, 0.24], [0.86, 0.14], [0.99, 0.0], [0.98, -0.14, 1], [0.9, -0.06], [0.66, -0.08], [0.46, -0.14], [0.2, -0.24], [-0.12, -0.26]],
      skull: [[-0.1, 0.2], [0.06, 0.32], [0.3, 0.33], [0.5, 0.25], [0.86, 0.12], [0.98, -0.02], [0.96, -0.12, 1], [0.6, -0.06], [0.2, -0.08], [-0.1, -0.1]],
      jawBone: [[-0.08, -0.1], [0.4, -0.08], [0.88, -0.06, 1], [0.6, -0.11], [0.3, -0.16], [-0.06, -0.18]],
      holes: [[0.3, 0.17, 0.11, 0.11], [0.72, 0.1, 0.05, 0.025]],
      eye: [0.32, 0.18], jaw: [[0.92, -0.06], [0.6, -0.07], [0.48, -0.06]], nose: [0.68, 0.14], beak: [[0.5, 0.29], [0.62, 0.24], [0.86, 0.14], [0.99, 0.0], [0.98, -0.14, 1], [0.9, -0.06], [0.66, -0.08], [0.5, -0.1]], horn: [0.08, 0.34],
    },
    human: {
      shape: [[-0.32, 0.72], [-0.2, 0.95], [0.05, 1.02], [0.22, 0.9], [0.27, 0.7], [0.34, 0.56, 1], [0.27, 0.5], [0.3, 0.42], [0.27, 0.32], [0.24, 0.18], [0.1, 0.06], [-0.12, 0.02], [-0.24, 0.2], [-0.34, 0.45]],
      skull: [[-0.3, 0.72], [-0.18, 0.93], [0.05, 0.99], [0.2, 0.88], [0.25, 0.7], [0.28, 0.56], [0.24, 0.42], [-0.1, 0.38], [-0.26, 0.42], [-0.32, 0.56]],
      jawBone: [[-0.12, 0.4], [0.23, 0.38], [0.24, 0.28], [0.2, 0.16], [0.06, 0.08], [-0.08, 0.14], [-0.12, 0.3]],
      holes: [[0.12, 0.66, 0.08, 0.07], [0.22, 0.52, 0.03, 0.04]],
      eye: [0.16, 0.66], jaw: [[0.29, 0.38], [0.2, 0.37]], nose: null, teeth: null, horn: [0.0, 0.95], ear: [[-0.06, 0.62], [-0.02, 0.52], [-0.12, 0.44], [-0.16, 0.56]], upright: true,
    },
  };

  // ───── 組み立て ─────
  function Model() {
    this.prims = []; // 肉づき（layer で描く順番を決める）
    this.bones = []; // 骨格
    this.spine = []; // 背骨の点（骨格・体積の計算に使う）
    this.wingArea = 0;
    this.wingSpan = 0;
    this.limbVol = 0;
    this.extraVol = 0;
    this.measure = null; // 全長を測る方法（'x'＝横の長さ、'arc'＝体に沿った長さ、'h'＝背の高さ）
  }
  Model.prototype.shape = function (layer, pts, fill, opt) { this.prims.push(Object.assign({ t: 'path', layer, pts, closed: true, fill }, opt || {})); };
  Model.prototype.line = function (layer, pts, stroke, w, opt) { this.prims.push(Object.assign({ t: 'path', layer, pts, closed: false, fill: 'none', stroke, sw: w }, opt || {})); };
  Model.prototype.circle = function (layer, c, r, fill, opt) { this.prims.push(Object.assign({ t: 'circle', layer, c, r, fill }, opt || {})); };
  Model.prototype.bone = function (a, b, w, opt) { this.bones.push(Object.assign({ t: 'bone', a, b, w }, opt || {})); };
  Model.prototype.boneShape = function (pts, opt) { this.bones.push(Object.assign({ t: 'shape', pts }, opt || {})); };

  const LAYERS = ['wingFar', 'far', 'farDetail', 'ridge', 'mane0', 'body', 'belly', 'texture', 'bodyDetail', 'nearLow', 'nearLowDetail', 'mane', 'head', 'headDetail', 'near', 'nearDetail', 'wingNear', 'wingDetail', 'top'];

  /** 頭を置く：base（付け根）・angle（向き）・L（長さ） */
  function placeHead(m, type, base, angle, L, c, opts) {
    const H = HEADS[type];
    if (!H) return null;
    opts = opts || {};
    // 描く層：ふつうは頭の層。多頭の生物の奥の頭は胴の後ろ（暗く）、手前の頭は脚の層に
    const LY = opts.far ? { shape: 'far', detail: 'farDetail', back: 'far', fill: 'far' } : opts.near ? { shape: 'near', detail: 'nearDetail', back: 'near', fill: 'skin' } : { shape: 'head', detail: 'headDetail', back: 'mane0', fill: 'skin' };
    const ux = dir(angle);
    const uy = perp(ux);
    const T = (p) => {
      if (H.upright) return [base[0] + p[0] * L, base[1] + p[1] * L, p[2]];
      return [base[0] + ux[0] * p[0] * L + uy[0] * p[1] * L, base[1] + ux[1] * p[0] * L + uy[1] * p[1] * L, p[2]];
    };
    const TT = (arr) => arr.map(T);
    // 角（頭の後ろに）
    hornsAt(m, c, T(H.horn), angle, L, H.upright, LY);
    if (H.ear && c.horns !== 'antler') m.shape(LY.shape, TT(H.ear), LY.fill, { smooth: 0.6 });
    m.shape(LY.shape, TT(H.shape), LY.fill, { tex: !opts.far, seam: true });
    if (H.beak) m.shape(LY.detail, TT(H.beak), 'beak');
    // 目・口・鼻
    const eye = T(H.eye);
    const er = L * (type === 'beak' ? 0.075 : type === 'human' ? 0.05 : 0.06);
    m.circle(LY.detail, eye, er, 'eye');
    if (/reptile|eastern|snake/.test(type)) m.prims.push({ t: 'ellipse', layer: LY.detail, c: eye, rx: er * 0.25, ry: er * 0.8, rot: angle, fill: 'pupil' });
    else m.circle(LY.detail, eye, er * 0.55, 'pupil');
    m.circle(LY.detail, add(eye, mul(add(ux, uy), er * 0.25)), er * 0.22, 'glint');
    if (H.jaw) m.line(LY.detail, TT(H.jaw), 'ink', 1.1);
    if (H.nose) {
      if (H.noseBlob) m.circle(LY.detail, T(H.nose), L * 0.05, 'pupil');
      else m.circle(LY.detail, T(H.nose), L * 0.022, 'pupil');
    }
    if (H.teeth && /reptile|eastern/.test(type)) {
      const [a, b] = H.teeth;
      const n = Math.round(lerp(4, 9, (b - a)));
      for (let i = 0; i < n; i++) {
        const x = lerp(a, b, (i + 0.5) / n);
        const y = interpY(H.jaw, x);
        if (y == null) continue;
        m.shape(LY.detail, [T([x - 0.025, y + 0.004]), T([x + 0.025, y + 0.004]), T([x, y - 0.05, 1])], 'tooth', { smooth: 0 });
      }
    } else if (H.teeth && /canine|feline|bear/.test(type)) {
      // 獣は牙を一本だけ
      const x = H.teeth[1] - 0.06;
      const y = interpY(H.jaw, x);
      if (y != null) m.shape(LY.detail, [T([x - 0.03, y + 0.01]), T([x + 0.02, y + 0.01]), T([x - 0.01, y - 0.09, 1])], 'tooth', { smooth: 0 });
    }
    if (H.tongue) m.line(LY.detail, [T([0.98, -0.04]), T([1.14, -0.06]), T([1.22, -0.02])], 'tongue', 1.2);
    if (H.whiskers) {
      const s = T([0.95, 0.06]);
      m.line(LY.detail, [s, T([1.2, 0.0]), T([1.45, 0.12]), T([1.7, 0.02])], 'mane', 1.6, { smooth: 1 });
      m.line(LY.detail, [T([0.9, -0.02]), T([1.1, -0.15]), T([1.32, -0.1]), T([1.5, -0.24])], 'mane', 1.4, { smooth: 1 });
      // あごひげ
      m.shape(LY.back, [T([0.3, -0.18]), T([0.55, -0.15]), T([0.5, -0.36]), T([0.38, -0.5, 1]), T([0.3, -0.34])], 'mane');
    }
    if (type === 'human' && opts.tusks) m.shape(LY.detail, [T([0.18, 0.3]), T([0.22, 0.32]), T([0.24, 0.48, 1])], 'tooth', { smooth: 0 });
    // 骨
    m.boneShape(TT(H.skull), { far: !!opts.far, holes: H.holes.map((h0) => ({ c: T([h0[0], h0[1]]), rx: h0[2] * L, ry: h0[3] * L, rot: H.upright ? 0 : angle })) });
    m.boneShape(TT(H.jawBone), { far: !!opts.far });
    if (H.teeth && c.plan !== 'fish' && /canine|feline|bear/.test(type)) {
      // 獣の歯：前に小さな切歯、目立つ犬歯（牙）、奥に低い臼歯の並び
      const [a, b] = H.teeth;
      const xf = b - 0.07;
      const yf = interpY(H.skull, xf, true);
      if (yf != null) m.boneShape([T([xf - 0.035, yf]), T([xf + 0.03, yf]), T([xf - 0.01, yf - 0.13, 1])], { smooth: 0 });
      const n = type === 'feline' ? 3 : 5;
      for (let i = 0; i < n; i++) {
        const x = lerp(a, xf - 0.06, (i + 0.5) / n);
        const y = interpY(H.skull, x, true);
        if (y == null) continue;
        const wq = (xf - 0.06 - a) / n * 0.48;
        m.boneShape([T([x - wq, y]), T([x - wq * 0.6, y - 0.045]), T([x, y - (i === n - 1 && type !== 'bear' ? 0.07 : 0.04), 1]), T([x + wq * 0.6, y - 0.045]), T([x + wq, y])], { smooth: 0.2 });
      }
      const yi = interpY(H.skull, b + 0.02, true);
      if (yi != null) m.boneShape([T([b - 0.01, yi]), T([b + 0.03, yi]), T([b + 0.015, yi - 0.04, 1])], { smooth: 0 });
    } else if (H.teeth && c.plan !== 'fish') {
      const [a, b] = H.teeth;
      const n = Math.round(lerp(4, 9, (b - a)));
      for (let i = 0; i < n; i++) {
        const x = lerp(a, b, (i + 0.5) / n);
        const y = interpY(H.skull, x, true);
        if (y == null) continue;
        m.boneShape([T([x - 0.022, y]), T([x + 0.022, y]), T([x, y - 0.06, 1])], { smooth: 0 });
      }
    }
    return { eye, T };
  }
  /** 折れ線の x における y（いちばん下の辺を使うときは lower） */
  function interpY(line, x, lower) {
    let best = null;
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i]; const b = line[i + 1];
      if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) {
        const y = lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]));
        if (best == null || (lower ? y < best : true)) best = y;
        if (!lower) break;
      }
    }
    return best;
  }

  /** 角 */
  function hornsAt(m, c, p, angle, L, upright, LY) {
    LY = LY || { detail: 'headDetail', back: 'mane0', far: false };
    if (c.horns === 'none') return;
    const back = upright ? 90 : angle + 180;
    const curve = (start, a0, a1, length, w0) => {
      // 先へ行くほど細く曲がる角
      const n = 6;
      const left = []; const right = [];
      let q = start;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const a = lerp(a0, a1, t);
        const w = w0 * (1 - t * 0.92);
        const nr = perp(dir(a));
        left.push(add(q, mul(nr, w / 2)));
        right.push(add(q, mul(nr, -w / 2)));
        q = add(q, mul(dir(a), length / n));
      }
      const tip = right.pop(); left.pop();
      return left.concat([[q[0], q[1], 1]], right.reverse());
    };
    const put = (pts, far) => {
      m.shape(far ? LY.back : LY.detail, pts, far || LY.fill === 'far' ? 'hornFar' : 'horn');
      m.boneShape(pts);
    };
    if (c.horns === 'back') {
      put(curve(add(p, mul(dir(back + 60), L * 0.02)), back - 25, back + 5, L * 0.75, L * 0.12), true);
      put(curve(p, back - 30, back - 2, L * 0.8, L * 0.13));
    } else if (c.horns === 'ram') {
      const pts = [];
      const pts2 = [];
      for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        const a = back - 40 + t * 330 * (upright ? -1 : 1);
        const r = L * (0.28 - t * 0.18);
        const q = add(add(p, mul(dir(back - 40), -L * 0.02)), mul(dir(a - 90), r * 0.9));
        const w = L * 0.11 * (1 - t * 0.7);
        pts.push(add(q, mul(dir(a - 90), w / 2)));
        pts2.push(add(q, mul(dir(a - 90), -w / 2)));
      }
      put(pts.concat(pts2.reverse()));
    } else if (c.horns === 'antler') {
      const stem = (s, a, l, w, depth, far) => {
        const e = add(s, mul(dir(a), l));
        m.line(far ? LY.back : LY.detail, [s, e], far || LY.fill === 'far' ? 'hornFar' : 'horn', 0, { width: w * 1, cap: true });
        m.bone(s, e, w * 0.9, { plain: true });
        if (depth > 0) {
          stem(lerp2(s, e, 0.55), a - 38, l * 0.55, w * 0.7, depth - 1, far);
          stem(e, a + 18, l * 0.6, w * 0.7, depth - 1, far);
        }
      };
      stem(add(p, mul(dir(back), -L * 0.04)), back - 50, L * 0.45, L * 0.07, 2, true);
      stem(p, back - 62, L * 0.5, L * 0.08, 2, false);
    } else if (c.horns === 'unicorn') {
      const base = upright ? add(p, [L * 0.15, -L * 0.05]) : add(p, mul(dir(angle), L * 0.22));
      const a = upright ? 70 : clamp(angle + 100, 35, 75);
      const tip = add(base, mul(dir(a), L * 0.9));
      const nr = perp(dir(a));
      const pts = [add(base, mul(nr, L * 0.05)), [tip[0], tip[1], 1], add(base, mul(nr, -L * 0.05))];
      put(pts);
      for (let i = 1; i < 5; i++) {
        const q = lerp2(base, tip, i / 5);
        m.line(LY.detail, [add(q, mul(nr, L * 0.05 * (1 - i / 5))), add(add(q, mul(dir(a), L * 0.04)), mul(nr, -L * 0.05 * (1 - i / 5)))], 'ink', 0.6);
      }
    } else if (c.horns === 'bull') {
      put(curve(add(p, mul(dir(back + 60), L * 0.02)), back - 100, back - 190, L * 0.45, L * 0.12), true);
      put(curve(p, back - 110, back - 200, L * 0.5, L * 0.13));
    }
  }

  /** 背骨の線と太さから胴体を作る。keys: [{p:[x,y], d: 背中側, v: 腹側, tag}] */
  function bodyFromSpine(m, keys, c, opts) {
    opts = opts || {};
    const pts = keys.map((k) => k.p);
    const S = crSample(pts, opts.per || 10, [keys.map((k) => k.d), keys.map((k) => k.v), keys.map((k, i) => i)]);
    const P = S.pts;
    const Dd = S.extra[0].map((v) => Math.max(0.004, v));
    const Vv = S.extra[1].map((v) => Math.max(0.004, v));
    const idx = S.extra[2];
    const top = []; const bot = []; const nrms = [];
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)]; const b = P[Math.min(P.length - 1, i + 1)];
      const n = perp(norm(sub(b, a)));
      nrms.push(n);
      top.push(add(P[i], mul(n, Dd[i])));
      bot.push(add(P[i], mul(n, -Vv[i])));
    }
    let outline;
    if (opts.round) {
      // 尾のない体：後ろを丸く閉じる
      // 後ろを半円でなめらかに閉じる（下 → 後ろ → 上）
      const t0 = norm(sub(P[1], P[0]));
      const r0 = (Dd[0] + Vv[0]) / 2;
      const ctr = add(P[0], mul(nrms[0], (Dd[0] - Vv[0]) / 2));
      const cap = [];
      for (let k = 1; k < 8; k++) {
        const a = Math.PI * k / 8;
        cap.push(add(ctr, add(mul(nrms[0], -Math.cos(a) * r0), mul(t0, -Math.sin(a) * r0 * 0.75))));
      }
      outline = cap.concat(top, bot.slice().reverse());
    } else {
      // 尾の先は細くとがらせる
      const tip = [P[0][0], P[0][1], 1];
      // 頭の側の切り口の2点は角に（なめらかにすると、切り口が外へとがって頭の継ぎ目に出る）
      const tl = top.length - 1;
      const topC = top.slice(1).map((q, i) => (i === tl - 1 ? [q[0], q[1], 1] : q));
      const botC = bot.slice(1).map((q, i) => (i === tl - 1 ? [q[0], q[1], 1] : q));
      outline = [tip].concat(topC, botC.reverse());
    }
    // 頭の側の切り口には線を引かない（頭が首からなめらかに続くように）
    m.shape('body', outline, 'skin', { tex: true, body: true, noStroke: true });
    const capA = opts.round ? 7 + top.length - 1 : top.length - 1;
    m.line('body', outline.slice(capA + 2).concat(outline.slice(0, capA)), 'ink', 1, { smooth: 1, edge: true });
    const spine = P.map((p, i) => ({ p, n: nrms[i], d: Dd[i], v: Vv[i], k: idx[i] }));
    m.spine = spine;
    // 体積（だ円の断面を積み上げる）
    let vol = 0;
    for (let i = 1; i < spine.length; i++) {
      const ds = len(sub(spine[i].p, spine[i - 1].p));
      const depth = spine[i].d + spine[i].v;
      vol += Math.PI / 4 * depth * depth * (opts.widthK || 0.72) * ds;
    }
    m.bodyVol = vol;
    return spine;
  }

  /** 腹の帯（爬虫類の腹板） */
  function bellyBand(m, spine, from, to, c) {
    if (to - from < 3) return;
    const outer = []; const inner = [];
    for (let i = from; i <= to; i++) {
      const s = spine[i];
      const w = Math.min(s.v * 0.42, 0.11);
      outer.push(add(s.p, mul(s.n, -s.v * 0.995)));
      inner.push(add(s.p, mul(s.n, -s.v + w)));
    }
    m.shape('belly', outer.concat(inner.slice().reverse()), 'belly', { smooth: 1, noStroke: true });
    if (c.skin === 'scale') {
      for (let i = from + 1; i < to; i += 2) {
        const s = spine[i];
        const w = Math.min(s.v * 0.42, 0.11);
        m.line('belly', [add(s.p, mul(s.n, -s.v)), add(s.p, mul(s.n, -s.v + w))], 'bellyLine', 0.6);
      }
    }
    m.line('belly', inner, 'bellyLine', 0.7);
  }

  /** 背のとげ・背びれ・たてがみ */
  function ridgeAlong(m, spine, from, to, c, opts) {
    opts = opts || {};
    if (c.ridge === 'none' || to <= from) return;
    if (c.ridge === 'spikes') {
      const step = Math.max(2, Math.round((to - from) / 26));
      for (let i = from; i < to; i += step) {
        const s = spine[i];
        const hgt = clamp(s.d * 0.7, 0.012, 0.16) * (opts.k || 1);
        const base = add(s.p, mul(s.n, s.d * 0.85));
        const t = norm(sub(spine[Math.min(spine.length - 1, i + 1)].p, s.p));
        const wdt = len(sub(spine[Math.min(spine.length - 1, i + step)].p, s.p)) * 0.55;
        const tipP = add(add(base, mul(s.n, hgt)), mul(t, -hgt * 0.45));
        m.shape('ridge', [add(base, mul(t, -wdt)), [tipP[0], tipP[1], 1], add(base, mul(t, wdt))], 'horn', { smooth: 0.4 });
      }
    } else if (c.ridge === 'fin') {
      const pts = [];
      const st = Math.max(1, Math.round((to - from) / 30));
      for (let i = from; i <= to; i += st) {
        const s = spine[i];
        const t = (i - from) / (to - from);
        const hgt = Math.sin(Math.PI * Math.pow(t, 0.8)) * clamp(s.d * 0.9, 0.02, 0.35) * (opts.k || 1);
        pts.push(add(s.p, mul(s.n, s.d * 0.8 + hgt)));
      }
      const base = [];
      for (let i = to; i >= from; i -= st) base.push(add(spine[i].p, mul(spine[i].n, spine[i].d * 0.5)));
      m.shape('ridge', pts.concat(base), 'membrane', { smooth: 1 });
      for (let i = from + st * 2; i < to; i += st * 2) {
        const s = spine[i];
        const t = (i - from) / (to - from);
        const hgt = Math.sin(Math.PI * Math.pow(t, 0.8)) * clamp(s.d * 0.9, 0.02, 0.35) * (opts.k || 1);
        m.line('ridge', [add(s.p, mul(s.n, s.d * 0.6)), add(s.p, mul(s.n, s.d * 0.8 + hgt * 0.95))], 'ink', 0.6);
      }
    } else if (c.ridge === 'mane' && opts.flow) {
      // 首すじに沿って横へ垂れるたてがみ
      const st = Math.max(1, Math.round((to - from) / 16));
      const r = rng(c.seed * 5 + 1);
      const top = []; const low = [];
      for (let i = from; i <= to; i += st) {
        const s = spine[i];
        const t = norm(sub(spine[Math.min(spine.length - 1, i + 1)].p, s.p));
        const hgt = clamp(s.d * 0.9, 0.04, 0.16);
        top.push(add(s.p, mul(s.n, s.d * 1.08)));
        const lk = hgt * (0.9 + r() * 0.6);
        const q = add(add(s.p, mul(s.n, s.d * 0.9 - lk * 0.9)), mul(t, -lk * 0.6));
        low.push([q[0], q[1], 1]);
        low.push(add(add(s.p, mul(s.n, s.d * 0.75 - lk * 0.35)), mul(t, lk * 0.2)));
      }
      m.shape('mane', top.concat(low.reverse()), 'mane', { smooth: 0.8 });
    } else if (c.ridge === 'mane') {
      const st = Math.max(1, Math.round((to - from) / 18));
      const out = [];
      const r = rng(c.seed * 7 + 3);
      for (let i = from; i <= to; i += st) {
        const s = spine[i];
        const t = norm(sub(spine[Math.min(spine.length - 1, i + 1)].p, s.p));
        const hgt = clamp(s.d * (0.55 + r() * 0.35), 0.02, 0.2) * (opts.k || 1);
        out.push(add(s.p, mul(s.n, s.d * 0.7)));
        const tp = add(add(s.p, mul(s.n, s.d + hgt)), mul(t, -hgt * 0.9));
        out.push([tp[0], tp[1], 1]);
      }
      const base = [];
      for (let i = to; i >= from; i -= st) base.push(add(spine[i].p, mul(spine[i].n, spine[i].d * 0.4)));
      m.shape('mane0', out.concat(base), 'mane', { smooth: 0.8 });
    }
  }

  /** 尾の先 */
  function tailTipAt(m, spine, c) {
    const s0 = spine[0]; const s1 = spine[3] || spine[1];
    const t = norm(sub(s0.p, s1.p));
    const nr = perp(t);
    const p = s0.p;
    const L = m.unit;
    if (c.tailTip === 'spade') {
      const a = add(p, mul(t, -L * 0.04));
      m.shape('body', [add(a, mul(nr, L * 0.02)), add(add(a, mul(t, L * 0.05)), mul(nr, L * 0.09)), [add(a, mul(t, L * 0.2))[0], add(a, mul(t, L * 0.2))[1], 1], add(add(a, mul(t, L * 0.05)), mul(nr, -L * 0.09)), add(a, mul(nr, -L * 0.02))], 'skin', { smooth: 0.5 });
      m.boneShape([add(a, mul(nr, L * 0.01)), add(add(a, mul(t, L * 0.05)), mul(nr, L * 0.06)), [add(a, mul(t, L * 0.17))[0], add(a, mul(t, L * 0.17))[1], 1], add(add(a, mul(t, L * 0.05)), mul(nr, -L * 0.06)), add(a, mul(nr, -L * 0.01))], { smooth: 0.5 });
    } else if (c.tailTip === 'tuft') {
      const a = add(p, mul(t, -L * 0.06));
      const pts = [];
      const r = rng(c.seed + 11);
      for (let i = 0; i <= 8; i++) {
        const th = -70 + i * 17.5;
        const rr = L * (0.09 + r() * 0.03) * (i % 2 ? 1 : 0.7);
        const q = add(a, add(mul(t, Math.cos(th * D2R) * rr * 1.6), mul(nr, Math.sin(th * D2R) * rr)));
        pts.push(i % 2 ? [q[0], q[1], 1] : q);
      }
      m.shape('mane', [add(a, mul(nr, L * 0.03))].concat(pts, [add(a, mul(nr, -L * 0.03))]), 'mane', { smooth: 0.7 });
    } else if (c.tailTip === 'club') {
      m.circle('body', add(p, mul(t, -L * 0.02)), L * 0.07, 'skin');
      m.bones.push({ t: 'ball', c: add(p, mul(t, -L * 0.02)), r: L * 0.055 });
    } else if (c.tailTip === 'fan') {
      for (let i = -2; i <= 2; i++) {
        const a = ang(t) + i * 12;
        const q = add(p, mul(dir(a), L * 0.32));
        const n2 = perp(dir(a));
        m.shape(i % 2 ? 'farDetail' : 'body', [add(p, mul(n2, L * 0.02)), add(lerp2(p, q, 0.6), mul(n2, L * 0.045)), q, add(lerp2(p, q, 0.6), mul(n2, -L * 0.045)), add(p, mul(n2, -L * 0.02))], i % 2 ? 'far' : 'skin', { smooth: 1 });
        m.line('bodyDetail', [p, lerp2(p, q, 0.95)], 'ink', 0.5);
      }
    } else if (c.tailTip === 'hair') {
      // 付け根から垂れ下がり、先が細くなびく長い毛
      const base = spine[Math.min(spine.length - 1, 2)].p;
      const r = rng(c.seed + 5);
      const back = mul(t, 1);
      const len0 = L * 1.15;
      const pts = [add(base, mul(nr, L * 0.05))];
      const right = [];
      let q = base;
      for (let i = 1; i <= 6; i++) {
        const u = i / 6;
        q = add(q, mul(norm(add(mul(back, 0.55 - u * 0.35), [0, -1])), len0 / 6));
        const w = L * (0.07 + Math.sin(u * Math.PI * 0.9) * 0.08) * (1 - u * 0.5);
        const n2 = perp(norm(add(mul(back, 0.55 - u * 0.35), [0, -1])));
        pts.push(add(q, mul(n2, -w)));
        right.push(add(q, mul(n2, w * 0.8)));
      }
      const tip = add(q, [r() * L * 0.03, -L * 0.08]);
      m.shape('mane', pts.concat([[tip[0], tip[1], 1]], right.reverse(), [add(base, mul(nr, -L * 0.04))]), 'mane', { smooth: 0.9 });
      for (let i = 0; i < 3; i++) m.line('mane', [lerp2(base, q, 0.15), lerp2(base, q, 0.55 + i * 0.12)].map((p2, j) => add(p2, mul(nr, L * 0.02 * (i - 1) * (j + 1)))), 'ink', 0.5);
    } else if (c.tailTip === 'fluke' || c.tailTip === 'fin') {
      // 魚の尾は fishTail で描く
    }
  }

  /** 脚1本（鎖の点と太さ）を描き、骨も足す */
  function legAt(m, chain, widths, layer, fillKey, foot, opts) {
    opts = opts || {};
    const bonesChain = chain;
    const bonesW = widths;
    if (opts.top && chain.length === 6) {
      // 筋肉のふくらみ：ももの中ほど、すね（前脚は前腕）の上のほう
      const mid = (i, t, k) => ({ p: lerp2(chain[i], chain[i + 1], t), w: lerp(widths[i], widths[i + 1], t) * k });
      const a = mid(1, 0.5, 1.06);
      const b = mid(2, 0.28, 1.14);
      chain = [chain[0], chain[1], a.p, chain[2], b.p, chain[3], chain[4], chain[5]];
      widths = [widths[0], widths[1], a.w, widths[2], b.w, widths[3], widths[4], widths[5]];
    }
    const outline = limbOutline(chain, widths);
    const isNear = /^near/.test(layer);
    if (opts.top) {
      // 付け根（体の中）には線を引かず、体からなめらかに出ているように
      m.shape(layer, outline, fillKey, { tex: isNear, noStroke: true });
      m.line(layer, outline.slice(1, -1), isNear ? 'ink' : 'farLine', 1, { smooth: 1, edge: true });
    } else m.shape(layer, outline, fillKey, { tex: isNear });
    const L = m.unit;
    // 足先
    const toe = chain[chain.length - 1];
    const ball = chain[chain.length - 2];
    const fwd = opts.fwd || 1;
    const det = isNear ? layer + 'Detail' : 'farDetail';
    if (foot === 'claw' || foot === 'talon') {
      const tw = Math.max(widths[widths.length - 2] * 0.62, L * 0.02);
      const tl0 = Math.max(len(sub(toe, ball)), tw * 1.6);
      const toeFill = isNear ? 'skin' : 'far';
      const td = norm(sub(toe, ball));
      for (let i = 2; i >= 0; i--) {
        let b0; let e;
        if (opts.air) {
          // 宙に浮いた足：指を扇に開く
          b0 = ball;
          e = add(ball, mul(dir(ang(td) + (i - 1) * 22 * fwd), tl0 * (1.1 - Math.abs(i - 1) * 0.2)));
        } else {
          b0 = add(ball, [-fwd * i * tw * 0.5, -ball[1] * 0.2]);
          e = [b0[0] + fwd * tl0 * (1.15 - i * 0.22), tw * 0.32];
        }
        m.shape(det, limbOutline([b0, e], [tw * (1 - i * 0.1), tw * 0.6]), toeFill, { smooth: 1 });
        const cd = opts.air ? norm(sub(e, b0)) : [fwd, 0];
        const cn = perp(cd);
        const ct = add(add(e, mul(cd, tw * 0.85)), mul(cn, -fwd * tw * 0.3));
        m.shape(det, [add(e, mul(cn, fwd * tw * 0.3)), [ct[0], ct[1], 1], add(add(e, mul(cn, -fwd * tw * 0.28)), mul(cd, -tw * 0.12))], 'claw', { smooth: 0.5 });
      }
      if (foot === 'talon') {
        const hb = add(ball, [-fwd * tw * 0.6, -ball[1] * 0.4]);
        const ht = [hb[0] - fwd * tw * 1.4, tw * 0.25];
        m.shape(det, limbOutline([hb, ht], [tw * 0.8, tw * 0.5]), toeFill, { smooth: 1 });
        m.shape(det, [add(ht, [0, tw * 0.25]), [ht[0] - fwd * tw * 0.8, ht[1] - tw * 0.2, 1], add(ht, [fwd * tw * 0.1, -tw * 0.25])], 'claw', { smooth: 0.5 });
      }
    } else if (foot === 'plant' && !opts.air) {
      // 熊の足：地面に平らにつく足の裏（後ろ足はかかとまで）と、5本の指のふくらみ、前足の長く曲がった爪
      const front = !!opts.claws;
      const pw = Math.max(widths[widths.length - 2], L * 0.025);
      const ankle = chain[chain.length - 3];
      const heelX = ankle[0] - fwd * pw * 0.55;
      const toeX = toe[0] + fwd * pw * 0.35;
      const hh = pw * 0.78;
      const sole = [[heelX, 0.002], [heelX - fwd * pw * 0.12, hh * 0.45], [heelX + fwd * pw * 0.2, hh * 0.95], [lerp(heelX, toeX, 0.6), hh * 1.02], [toeX - fwd * pw * 0.2, hh * 0.85], [toeX, hh * 0.35], [toeX - fwd * pw * 0.05, 0.002, 1]];
      m.shape(det, sole, isNear ? 'skin' : 'far', { smooth: 1 });
      // 指の分かれ目
      for (let k = 1; k <= 3; k++) {
        const x = toeX - fwd * pw * (0.18 + k * 0.2);
        m.line(det, [[x, hh * 0.62], [x + fwd * pw * 0.04, 0.01]], isNear ? 'ink' : 'farLine', 0.5);
      }
      // 爪：前足は長く（ヒグマで5〜10cm）、後ろ足は短い
      const cl = (front ? 0.14 : 0.05) * L;
      for (let i = 0; i < 3; i++) {
        const bx = toeX - fwd * pw * (0.1 + i * 0.16);
        const by = hh * (0.45 - i * 0.06);
        const tip = [bx + fwd * cl, Math.max(0.002, by - cl * 0.5)];
        const mid = [bx + fwd * cl * 0.62, by + cl * 0.08];
        // ヒグマの爪は明るい色（遠くからでも見える）
        m.shape(det, [[bx, by + pw * 0.08], mid, [tip[0], tip[1], 1], [bx + fwd * cl * 0.35, by - pw * 0.05], [bx, by - pw * 0.05]], isNear ? 'tooth' : 'claw', { smooth: 0.6 });
      }
    } else if (foot === 'paw' || foot === 'plant') {
      // 丸い足先（指のふくらみ）
      if (!opts.air) {
        const pw = Math.max(widths[widths.length - 2], L * 0.02);
        const x0 = Math.min(ball[0], toe[0]) - pw * 0.35; const x1 = Math.max(ball[0], toe[0]) + pw * 0.45;
        const hh = pw * 0.75;
        const paw = [[x0, 0.002], [x0 - pw * 0.05, hh * 0.6], [x0 + (x1 - x0) * 0.3, hh * 1.05], [x1 - pw * 0.15, hh * 0.8], [x1, hh * 0.3], [x1 - pw * 0.05, 0.002, 1]].map((q) => (fwd < 0 ? [2 * ball[0] - q[0], q[1], q[2]] : q));
        m.shape(det, paw, isNear ? 'skin' : 'far', { smooth: 1 });
        for (let k = 1; k <= 2; k++) {
          const x = x0 + (x1 - x0) * (0.45 + k * 0.17);
          m.line(det, [[fwd < 0 ? 2 * ball[0] - x : x, hh * 0.55], [fwd < 0 ? 2 * ball[0] - x : x, 0.01]], isNear ? 'ink' : 'farLine', 0.5);
        }
      }
      if (opts.claws || foot === 'plant') {
        for (let i = 0; i < 2; i++) {
          const base = add(toe, [-fwd * L * 0.015 * i, L * 0.01]);
          const tipp = add(base, [fwd * L * 0.03, -L * 0.012]);
          m.shape(det, [add(base, [0, L * 0.012]), [tipp[0], tipp[1], 1], add(base, [-fwd * L * 0.01, -L * 0.004])], 'claw', { smooth: 0.5 });
        }
      }
    } else if (foot === 'hoof') {
      // 蹄：前の壁は地面から約50度、底は平ら、かかと（後ろ）は低い。上の縁（蹄冠）で繋につながる
      const w = Math.max(widths[widths.length - 1], L * 0.04);
      const hh = len(sub(toe, ball)) * 0.5; // 蹄の壁の長さ
      const tf = [toe[0] + fwd * w * 0.45, 0];
      const cf = add(tf, [-fwd * Math.cos(50 * D2R) * hh, Math.sin(50 * D2R) * hh]);
      const hb = [tf[0] - fwd * w * 2.0, 0];
      const cb = [hb[0] + fwd * w * 0.15, hh * 0.42];
      m.shape(det, [[tf[0], tf[1], 1], [cf[0], cf[1], 1], [cb[0], cb[1]], [hb[0], hb[1], 1]], 'hoof', { smooth: 0.25 });
      m.line(det, [lerp2(cf, cb, 0.1), lerp2(cf, cb, 0.9)], 'ink', 0.6);
    }
    // 骨
    const first = opts.top ? 1 : 0;
    for (let i = first; i < bonesChain.length - 1; i++) {
      const w = Math.max(bonesW[i], bonesW[i + 1]) * (i === first ? 0.3 : 0.36);
      m.bone(bonesChain[i], bonesChain[i + 1], Math.max(w, L * 0.008), { far: !isNear });
    }
    // 肉の量（円柱で近似）
    for (let i = first; i < bonesChain.length - 1; i++) {
      const r = (bonesW[i] + bonesW[i + 1]) / 4;
      m.limbVol += Math.PI * r * r * len(sub(bonesChain[i + 1], bonesChain[i])) * 0.8;
    }
  }

  /** 膜の翼・羽根の翼 */
  function wingAt(m, root, c, scale, far, tailEnd) {
    const layer = far ? 'wingFar' : 'wingNear';
    const det = far ? 'wingFar' : 'wingDetail';
    const up = c.wingPose !== 'fold';
    const rot = far ? (up ? 14 : 4) : 0;
    const off = far ? [-scale * 0.1, scale * 0.02] : [0, 0];
    const r0 = add(root, off);
    if (c.wings === 'bat') {
      const hum = scale * 0.34; const fore = scale * 0.6;
      const a1 = up ? 142 + rot : 165; const a2 = up ? 52 + rot : 20;
      const elbow = add(r0, mul(dir(a1), hum));
      const wrist = add(elbow, mul(dir(a2), fore));
      // 指：手首から後ろへ扇のように開く（たたむと後ろへそろう）
      const fingers = up ? [[92, 0.5], [128, 1.0], [160, 0.92], [194, 0.78]] : [[192, 0.45], [198, 0.6], [203, 0.58], [208, 0.52]];
      const tips = fingers.map(([a, l]) => add(wrist, mul(dir(a + rot * 0.6), scale * l)));
      const attach = tailEnd;
      // 前の縁の膜（前膜）：こうもりの翼のように、肩から手首までの前縁はほぼまっすぐ張り、ひじの角は膜の中に入る
      const pro = up ? add(lerp2(r0, wrist, 0.5), mul(norm(sub(elbow, lerp2(r0, wrist, 0.5))), len(sub(elbow, lerp2(r0, wrist, 0.5))) * 0.25)) : elbow;
      const mem = [r0, [pro[0], pro[1]], [wrist[0], wrist[1], 1]];
      // 指先のあいだは手首へ向かってくぼむ弧（膜のたるみ）
      for (let i = 0; i < tips.length; i++) {
        mem.push([tips[i][0], tips[i][1], 1]);
        const nx = i + 1 < tips.length ? tips[i + 1] : attach;
        const mid = lerp2(tips[i], nx, 0.5);
        const sag = mul(norm(sub(i + 1 < tips.length ? wrist : r0, mid)), len(sub(nx, tips[i])) * 0.2);
        mem.push(add(mid, sag));
      }
      mem.push([attach[0], attach[1], 1]);
      m.shape(layer, mem, far ? 'membraneFar' : 'membrane', { smooth: 0.9 });
      // 膜のすじ（指と指のあいだ）
      if (!far) {
        for (let i = 0; i < tips.length - 1; i++) {
          const q1 = lerp2(wrist, lerp2(tips[i], tips[i + 1], 0.5), 0.78);
          m.line('wingDetail', [lerp2(wrist, q1, 0.25), q1], 'farLine', 0.5, { smooth: 1 });
        }
      }
      // 腕（骨ばった上腕と前腕）
      const armW = scale * 0.05;
      const arm = [add(r0, mul(dir(a1 - 90), armW * 0.9)), add(elbow, mul(dir(a1 - 90), armW * 0.55)), [elbow[0] + dir(a1 + 90)[0] * armW * 0.2, elbow[1] + dir(a1 + 90)[1] * armW * 0.2, 1],
        add(wrist, mul(dir(a2 + 90), armW * 0.35)), [wrist[0] + dir(a2)[0] * armW * 0.5, wrist[1] + dir(a2)[1] * armW * 0.5, 1], add(wrist, mul(dir(a2 - 90), armW * 0.35)),
        add(elbow, mul(dir(a1 - 90), -armW * 0.4)), add(r0, mul(dir(a1 - 90), -armW * 0.9))];
      m.shape(det, arm, far ? 'far' : 'skin', { smooth: 0.5 });
      tips.forEach((tp, i) => m.line(det, [wrist, lerp2(wrist, tp, 0.55), tp], far ? 'farLine' : 'line', i === 1 ? 1.5 : 1.2, { smooth: 1 }));
      // 親指のつめ
      const th = add(wrist, mul(dir(a2 + 40), scale * 0.07));
      m.shape(det, [add(wrist, mul(dir(a2 + 130), scale * 0.015)), [th[0], th[1], 1], add(wrist, mul(dir(a2 - 50), scale * 0.015))], 'claw');
      // 骨
      m.bone(r0, elbow, armW * 0.7, { far });
      m.bone(elbow, wrist, armW * 0.55, { far });
      tips.forEach((tp) => m.bone(wrist, tp, armW * 0.28, { far, thin: true }));
      m.bones.push({ t: 'membrane', pts: mem, far });
      if (!far) {
        m.wingArea = polyArea(mem) * 2;
        m.wingSpan = (hum + fore + scale * 0.95) * 2 * 0.92;
      }
    } else if (c.wings === 'feather') {
      // 鳥の翼：前の縁（腕の骨）に沿った雨おおいの帯と、後ろへ流れる風切り羽。羽根は輪郭のふちの丸みと細い軸の線で表す
      const hum = scale * 0.3; const fore = scale * 0.42; const hand = scale * 0.32;
      const a1 = up ? 128 + rot : 172; const a2 = up ? 66 + rot : 12; const a3 = up ? 92 + rot : 186;
      const elbow = add(r0, mul(dir(a1), hum));
      const wrist = add(elbow, mul(dir(a2), fore));
      const tipH = add(wrist, mul(dir(a3), hand));
      const feathers = [];
      // 初列風切り（手から。先の数枚は指のように開く）
      const nP = 8;
      for (let i = 0; i < nP; i++) {
        const t = i / (nP - 1);
        const base = lerp2(tipH, wrist, t);
        const a = (up ? lerp(132, 196, t) : lerp(188, 194, t)) + rot * 0.5;
        const l = scale * lerp(0.6, 0.5, Math.pow(t, 0.8));
        feathers.push({ base, tip: add(base, mul(dir(a), l)), a, l, slot: i < 4 && up });
      }
      // 次列風切り（前腕から後ろ下へ）
      const nS = 7;
      for (let i = 1; i <= nS; i++) {
        const t = i / nS;
        const base = lerp2(wrist, elbow, t);
        const a = (up ? lerp(204, 236, t) : lerp(194, 200, t)) + rot * 0.5;
        const l = scale * lerp(0.46, 0.38, t);
        feathers.push({ base, tip: add(base, mul(dir(a), l)), a, l });
      }
      // 輪郭：肩 → 肘 → 手首 → 翼の先 → 羽根の先（丸み・すき間）→ 体
      const outline = [r0, elbow, wrist, tipH];
      feathers.forEach((fth, i) => {
        const nx = feathers[i + 1];
        outline.push(fth.tip);
        if (nx) {
          // 羽根と羽根の間のくぼみ（初列の先は深く切れ込む）
          const mid = lerp2(fth.tip, nx.tip, 0.5);
          const inward = norm(sub(lerp2(fth.base, nx.base, 0.5), mid));
          outline.push(add(mid, mul(inward, fth.slot ? fth.l * 0.16 : scale * 0.03)));
        }
      });
      outline.push(tailEnd);
      m.shape(layer, outline, far ? 'membraneFar' : 'feather', { smooth: 0.85 });
      if (!far) {
        // 羽根の軸（細い線）
        feathers.forEach((fth) => {
          const st = lerp2(fth.base, fth.tip, 0.22);
          m.line('wingDetail', [st, lerp2(fth.base, fth.tip, 0.6), lerp2(fth.base, fth.tip, 0.94)], 'farLine', 0.45, { smooth: 1 });
        });
        // 雨おおい：前の縁に沿った帯。後ろのふちはうろこのように丸く
        const lead = [];
        for (let i = 0; i <= 14; i++) {
          const t = i / 14;
          lead.push(t < 0.35 ? lerp2(r0, elbow, t / 0.35) : t < 0.8 ? lerp2(elbow, wrist, (t - 0.35) / 0.45) : lerp2(wrist, tipH, (t - 0.8) / 0.2 * 0.55));
        }
        const depth = (t) => scale * (0.07 + 0.16 * Math.sin(Math.PI * Math.min(1, t * 1.05)));
        const edge = [];
        for (let i = lead.length - 1; i >= 0; i--) {
          const t = i / (lead.length - 1);
          const q = lead[i];
          const nb = lead[Math.min(lead.length - 1, i + 1)]; const pb = lead[Math.max(0, i - 1)];
          const tg = norm(sub(nb, pb));
          const inward = [tg[1], -tg[0]]; // 後ろ側
          edge.push(add(q, mul(inward, depth(t))));
          if (i > 0) edge.push(add(lerp2(q, lead[i - 1], 0.5), mul(inward, depth(t) * 0.78)));
        }
        m.shape('wingDetail', lead.concat(edge), 'featherDark', { smooth: 0.9 });
        // 小雨おおいの点々（羽毛の質感）
        for (let i = 2; i < lead.length - 2; i += 2) {
          const t = i / (lead.length - 1);
          const tg = norm(sub(lead[i + 1], lead[i - 1]));
          const inward = [tg[1], -tg[0]];
          m.line('wingDetail', [add(lead[i], mul(inward, depth(t) * 0.35)), add(lead[i + 1], mul(inward, depth(t) * 0.45))], 'farLine', 0.4);
        }
      }
      m.bone(r0, elbow, scale * 0.04, { far });
      m.bone(elbow, wrist, scale * 0.032, { far });
      m.bone(wrist, tipH, scale * 0.026, { far });
      m.bones.push({ t: 'membrane', pts: outline, far, feather: true });
      if (!far) {
        m.wingArea = polyArea(outline) * 2;
        m.wingSpan = (hum + fore + hand + scale * 0.55) * 2 * 0.9;
      }
    }
  }

  // ───── 体の組み立て方ごと ─────
  // seg：上・下・甲・指の長さ（脚の長さに対する割合）。fseg は前脚。w：付け根〜指先の太さ
  const FEET = {
    // 爬虫類・恐竜の後ろ脚：大腿骨と脛骨がほぼ同じ長さ、中足骨はその半分ほど（ティラノサウルスで 1.3：1.15：0.6m）
    claw: { seg: [0.4, 0.38, 0.2, 0.09], fseg: [0.36, 0.34, 0.15, 0.08], w: [0.46, 0.19, 0.12, 0.1, 0.065] },
    paw: { seg: [0.36, 0.38, 0.25, 0.07], fseg: [0.33, 0.42, 0.13, 0.07], w: [0.36, 0.13, 0.075, 0.07, 0.06] },
    // 蹄：球節（足首のふくらみ）は地面から少し上にあり、繋（つなぎ）が前下へ斜めに下りて蹄に入る
    hoof: { seg: [0.28, 0.33, 0.31, 0.2], fseg: [0.27, 0.35, 0.29, 0.19], w: [0.34, 0.125, 0.068, 0.072, 0.06] },
    talon: { seg: [0.28, 0.42, 0.32, 0.1], fseg: [0.3, 0.36, 0.18, 0.1], w: [0.26, 0.1, 0.045, 0.04, 0.03] },
    // 蹠行性（熊）：かかとまで地面につける。後ろ足の裏は長く、前足は手のひらで立つ
    plant: { seg: [0.4, 0.36, 0.24, 0.08], fseg: [0.42, 0.42, 0.14, 0.08], w: [0.5, 0.21, 0.15, 0.13, 0.11] },
    foot: { seg: [0.5, 0.47, 0.06, 0.16], fseg: [0.5, 0.47, 0.06, 0.16], w: [0.26, 0.13, 0.09, 0.08, 0.07] },
  };
  // 立ち姿の関節の向き（地面から：甲・すね・もも、度）
  const STAND = {
    paw: { hind: [110, 62, 120], front: [98, 90, 60] },
    hoof: { hind: [96, 66, 116], front: [92, 90, 62] },
    // 趾行性：中足骨は地面から60度ほどで立ち（足首は腰の高さの約2割）、膝は前、大腿骨は腰からやや前下へ
    claw: { hind: [116, 71, 111], front: [116, 98, 54] },
    talon: { hind: [104, 66, 118], front: [112, 95, 55] },
    plant: { hind: [172, 84, 112], front: [158, 90, 64] },
    foot: { hind: [90, 90, 92], front: [90, 90, 92] },
  };
  /** 地面に立つ脚を、足先から関節を積み上げて作る（足先の玉が原点） */
  function standLeg(foot, front, reach) {
    const F = FEET[foot] || FEET.claw;
    const s = (front ? F.fseg : F.seg).map((v) => v * reach);
    const A = (STAND[foot] || STAND.claw)[front ? 'front' : 'hind'];
    const ball = foot === 'hoof' ? [0, s[3] * 0.8] : [0, s[3] * 0.25];
    const ankle = add(ball, mul(dir(A[0]), s[2]));
    const joint = add(ankle, mul(dir(A[1]), s[1]));
    const socket = add(joint, mul(dir(A[2]), s[0]));
    return { socket, joint, ankle, ball, toe: [s[3] * (foot === 'foot' ? 1.1 : foot === 'hoof' ? 0.58 : 1), 0], s };
  }
  function legWidths(foot, reach, bulk, front, wk) {
    const F = FEET[foot] || FEET.claw;
    // wk：生き物ごとの脚の太さ（猫の仲間は前腕・手首が太い、熊は太く短い）
    const k = wk || [1, 1];
    const w = F.w.map((v, i) => v * Math.max(reach, 0.75) * (i === 0 ? bulk : Math.pow(bulk, 0.8)) * (front && i === 0 ? 0.85 : 1) * (i < 2 ? k[0] : k[1]));
    return [w[0] * 0.7].concat(w);
  }
  /** 立ち姿の脚を footX に置く */
  function placeStand(rel, footX, foot, reach, bulk, front, wk) {
    const T = (p) => [p[0] + footX, p[1]];
    const widths = legWidths(foot, reach, bulk, front, wk);
    const socket = T(rel.socket);
    const top = add(socket, [front ? 0.02 : -0.04, Math.min(widths[1] * 0.5, 0.1)]);
    return { chain: [top, socket, T(rel.joint), T(rel.ankle), T(rel.ball), T(rel.toe)], widths, top: true };
  }
  /** 脚の鎖：付け根 root から、地面の足の位置 footX へ（歩いている脚） */
  function legChain(root, footX, reach, foot, front, bulk, wk) {
    const F = FEET[foot] || FEET.claw;
    const s = (front ? F.fseg : F.seg).map((v) => v * reach);
    const A = (STAND[foot] || STAND.claw)[front ? 'front' : 'hind'];
    const ball = [footX, s[3] * (foot === 'hoof' ? 0.8 : 0.25)];
    const ankle = add(ball, mul(dir(A[0]), s[2]));
    const r = ik(root, ankle, s[0], s[1], front ? -1 : 1);
    const toe = foot === 'foot' ? [footX + s[3] * 1.1, 0] : [footX + s[3] * (foot === 'hoof' ? 0.58 : 1), 0];
    const widths = legWidths(foot, reach, bulk, front, wk);
    const top = add(root, [front ? 0.02 : -0.04, Math.min(widths[1] * 0.5, 0.1)]);
    return { chain: [top, root, r.joint, r.end, ball, toe], widths, top: true };
  }

  /** 多頭の生物：首の付け根から、扇のように首を足す（奇数番は胴の奥に暗く、偶数番は手前に） */
  function extraHeads(m, c, o) {
    const n = clamp(c.heads | 0, 1, 9);
    // 首の短い生き物は、頭どうしが重ならないよう首を長めにして大きく開く
    const short = o.neckLen < o.headLen * 1.6;
    for (let k = 1; k < n; k++) {
      const rank = Math.ceil(k / 2);
      const side = k % 2 ? 1 : -1;
      const far = k % 2 === 1;
      const a = o.angle + side * rank * o.spread * (short ? 1.25 : 1);
      const L0 = short ? Math.max(o.neckLen * 1.05, o.headLen * (1.05 + 0.3 * rank)) : o.neckLen;
      const L = L0 * (1 - 0.06 * rank) * (far ? 1.04 : 0.94);
      const b0 = add(o.base, [far ? 0.03 - (short ? 0.04 * rank : 0) : -0.01, far ? 0.02 : 0]);
      const mid = add(b0, mul(dir(a + 10), L * 0.5));
      const end = add(mid, mul(dir(a - (o.bend || 18)), L * 0.5));
      const pts = crSample([b0, mid, end], 8).pts;
      const widths = pts.map((_, i) => lerp(o.w0, o.w1, i / (pts.length - 1)));
      const outline = limbOutline(pts, widths);
      const ly = far ? 'far' : 'near';
      m.shape(ly, outline, far ? 'far' : 'skin', { tex: !far, noStroke: true });
      m.line(ly, outline.slice(1, -1), far ? 'farLine' : 'ink', 1, { smooth: 1, edge: true });
      // 首の骨（椎骨の並び）：首の太さの2割ほど
      for (let i = 0; i + 2 < pts.length; i += 2) m.bone(pts[i], pts[i + 2], Math.max(o.w1 * (o.type === 'reptile' || o.type === 'snake' ? 0.3 : 0.17), 0.01), { far });
      const hA = o.headA + side * rank * 5;
      const hL = o.headLen * (1 - 0.04 * rank);
      // 獅子は、どの頭にもたてがみを
      if (c.head === 'feline' && c.ridge === 'mane') lionMane(m, end, hL * 0.92, hA, Object.assign({}, c, { seed: c.seed + k * 13 }), far ? ['far', 'far'] : ['near', 'near'], far);
      placeHead(m, o.type, end, hA, hL, c, far ? { far: true } : { near: true });
    }
  }

  function buildQuad(m, c) {
    const bulk = 0.7 + c.bulk * 0.8;
    // 胴（腰〜肩の関節）：竜・とかげの仲間は胴が長い（全長のおよそ4分の1）
    const T = c.head === 'bear' ? 0.82 : c.head === 'reptile' ? 1.3 : 1;
    const reach = (0.5 + c.legs * 0.8) * (c.head === 'equine' ? 1.08 : 1);
    const neckLen = (0.2 + c.neck * 1.15) * (c.head === 'reptile' ? 1.1 : c.head === 'equine' ? 0.95 : 0.75);
    // 尾の長さ：竜は胴の続き、獣は尻から垂れる尾（狼は飛節まで・獅子は頭胴長の半分強・馬は尾の芯だけで、毛は別）
    const tailLen = c.tailTip === 'none' && c.tail === 0 ? 0 : (0.08 + c.tail * 2.2) * ({ reptile: 1, beak: 0.72, feline: 0.74, canine: 0.68, equine: 0.45 }[c.head] || 0.55);
    // 頭の長さ（胴＝腰〜肩の関節を1として）。馬の頭は体高の約2/5
    const headK = { reptile: 0.42, canine: 0.44, feline: 0.42, bear: 0.42, equine: 0.56, beak: 0.38 }[c.head] || 0.4;
    const headLen = headK * (0.65 + c.headSize * 0.7);
    m.unit = headLen;
    const fr = c.head === 'equine' ? 1 : 0.97;
    const hindRel = standLeg(c.feet, false, reach);
    const frontRel = standLeg(c.frontFeet, true, reach * fr);
    const PR0 = { reptile: [0.15, 0.3], bear: [0.2, 0.34] }[c.head] || [0.12, 0.26];
    const hipSock = 0.04 + (PR0[0] + PR0[1]) * bulk * 0.2;
    const shSock = 0.16 * bulk;
    const H = [0, hindRel.socket[1] + hipSock];
    const shY = frontRel.socket[1] + shSock;
    const th = clamp(Math.asin(clamp((shY - H[1]) / T, -0.9, 0.9)) / D2R, -18, 25);
    const S = add(H, mul(dir(th), T));
    // 首と頭
    const reptile = c.head === 'reptile';
    // 首の向き：熊は頭を肩のこぶより低く、前へ突き出す
    const neckA = reptile ? 25 + c.neck * 40 : c.head === 'equine' ? 48 : c.head === 'bear' ? 2 : c.head === 'beak' ? 40 : 30;
    const c0d = clamp(neckLen * 0.3, 0.12, 0.3);
    const N1 = add(S, mul(dir(neckA + 10), Math.max(neckLen * 0.5, c0d + 0.1)));
    const B = add(N1, mul(dir(neckA - (reptile ? 22 : 8)), Math.max(neckLen * 0.5, 0.1)));
    const headA = { reptile: -12 + c.neck * 10, canine: -22, feline: -14, bear: -24, equine: -58, beak: -8 }[c.head] || -15;
    // 尾
    const droop = reptile ? [6, 12, 10, 2, -10] : c.tailTip === 'tuft' ? [35, 55, 50, 30, -10] : c.tailTip === 'hair' ? [40, 60, 70] : c.head === 'beak' ? [20, 35, 40, 30, 10] : [40, 55, 62, 58, 50];
    const tailPts = [];
    // 竜の尾は腰から続く。獣の尾は胴とは別に、尻の上（尾の付け根）から垂らす（下で描く）
    const Rm = add(H, mul(dir(th + 180), 0.1 + 0.06 * bulk));
    let q = H;
    const segs = droop.length;
    if (reptile) {
      for (let i = 0; i < segs; i++) {
        q = add(q, mul(dir(180 + droop[i]), tailLen / segs));
        tailPts.push(q);
      }
    }
    const tailThick = c.tailTip === 'bushy' ? 1.7 : reptile ? 1 : c.tailTip === 'hair' ? 0.9 : 0.55;
    const keys = [];
    for (let i = tailPts.length - 1; i >= 0 && tailLen > 0; i--) {
      const t = (i + 1) / segs;
      let th0;
      if (c.tailTip === 'bushy') th0 = (0.035 + 0.075 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.08))) * bulk; // ふさふさの尾は中ほどが太い
      else th0 = lerp(0.12 * bulk, 0.012, Math.pow(t, 0.75)) * tailThick;
      keys.push({ p: tailPts[i], d: th0, v: th0 * (reptile ? 1.1 : 1) });
    }
    const neckThick = c.head === 'equine' ? 0.92 : c.head === 'bear' ? 1.15 : 1;
    if (reptile) {
      // 竜：太い胴、深い腹
      if (!tailLen) keys.push({ p: add(H, [-0.1 * bulk, -0.03]), d: 0.14 * bulk, v: 0.24 * bulk });
      keys.push({ p: H, d: 0.15 * bulk, v: Math.min(0.3 * bulk, H[1] - 0.1) });
      keys.push({ p: add(lerp2(H, S, 0.5), mul(perp(dir(th)), 0.03)), d: 0.16 * bulk, v: Math.min(0.4 * bulk, (H[1] + S[1]) / 2 - 0.08) });
      keys.push({ p: S, d: 0.165 * bulk, v: Math.min(0.36 * bulk, S[1] - 0.12) });
      const C0 = add(S, mul(dir(th + (neckA - th) * 0.3), c0d));
      if (neckLen >= 0.45) keys.push({ p: C0, d: 0.15 * bulk, v: Math.min(0.31 * bulk, C0[1] - 0.15) });
      keys.push({ p: N1, d: 0.08 + 0.05 * bulk, v: 0.1 + 0.06 * bulk });
      keys.push({ p: B, d: headLen * 0.25, v: headLen * 0.27 });
    } else {
      // 獣：腰（尻の丸み）→ くびれた脇腹 → 腹 → 深い胸 → 肩の盛り上がり（き甲）→ 首 → 頭
      const PF = {
        canine: { back: 0.1, rump: 0.19, flank: 0.15, belly: 0.25, chest: 0.33, withers: 0.14 },
        feline: { back: 0.11, rump: 0.21, flank: 0.17, belly: 0.25, chest: 0.31, withers: 0.15 },
        bear: { back: 0.14, rump: 0.27, flank: 0.29, belly: 0.32, chest: 0.34, withers: 0.24 },
        equine: { back: 0.11, rump: 0.27, flank: 0.29, belly: 0.35, chest: 0.36, withers: 0.17 },
        beak: { back: 0.11, rump: 0.21, flank: 0.17, belly: 0.25, chest: 0.32, withers: 0.15 },
      }[c.head] || { back: 0.12, rump: 0.22, flank: 0.2, belly: 0.27, chest: 0.33, withers: 0.15 };
      const tn = perp(dir(th));
      const lim = (p0, v) => Math.min(v, p0[1] - 0.1);
      // 尻：坐骨の端（尻の後ろの丸み）は腰の関節の少し後ろ。後ろは丸く閉じ、尾は別に付ける
      const bd = PF.back * bulk * 0.85;
      const bv = PF.rump * bulk * 0.78;
      const butt = { canine: 0.13, feline: 0.16, bear: 0.22, equine: 0.2, beak: 0.16 }[c.head] || 0.16;
      const Rb = add(H, mul(dir(th + 180), Math.max(0.05, butt * Math.sqrt(bulk) - (bd + bv) / 2 * 0.75)));
      keys.push({ p: add(Rb, mul(tn, 0.015)), d: bd, v: bv });
      keys.push({ p: add(H, mul(tn, 0.01)), d: PF.back * bulk * 1.15, v: lim(H, PF.rump * bulk) });
      const F = lerp2(H, S, 0.3);
      keys.push({ p: add(F, mul(tn, -0.01)), d: PF.back * bulk * 0.95, v: lim(F, PF.flank * bulk) });
      const M = lerp2(H, S, 0.6);
      keys.push({ p: M, d: PF.back * bulk, v: lim(M, PF.belly * bulk) });
      const K = lerp2(H, S, 0.86);
      keys.push({ p: add(K, mul(tn, 0.01)), d: lerp(PF.back * 1.1, PF.withers, 0.55) * bulk, v: lim(K, PF.chest * bulk) });
      keys.push({ p: add(S, mul(tn, 0.015)), d: PF.withers * bulk, v: lim(S, PF.chest * bulk * 0.92) });
      // 首は付け根が太く、頭へ向かって細く。首の骨は首の下寄りを通り、上はたてがみの生える厚い首すじ（馬は特に）
      const NK = {
        canine: [0.15, 0.14, 0.1, 0.09], feline: [0.17, 0.15, 0.115, 0.1], bear: [0.2, 0.19, 0.14, 0.13],
        equine: [0.2, 0.12, 0.135, 0.085], beak: [0.13, 0.12, 0.085, 0.08],
      }[c.head] || [0.15, 0.14, 0.1, 0.09];
      const N0 = add(S, mul(dir(neckA + 6), Math.max(neckLen * 0.28, 0.1)));
      keys.push({ p: N0, d: NK[0] * bulk * neckThick, v: NK[1] * bulk * neckThick });
      keys.push({ p: N1, d: NK[2] * Math.sqrt(bulk) * neckThick, v: NK[3] * Math.sqrt(bulk) * neckThick });
      keys.push({ p: B, d: headLen * 0.27, v: headLen * 0.3 });
    }
    const spine = bodyFromSpine(m, keys, c, { widthK: { canine: 0.26, feline: 0.28, bear: 0.36, equine: 0.48, beak: 0.32 }[c.head] || 0.72, round: !reptile || !tailLen });
    // 腰と肩にいちばん近い背骨の点
    const nearest = (P0) => spine.reduce((bi, s0, i) => (len(sub(s0.p, P0)) < len(sub(spine[bi].p, P0)) ? i : bi), 0);
    const iH = nearest(H);
    const iS = nearest(S);
    m.marks = { H, S, B, iH: Math.max(0, iH), iS: Math.max(0, iS), iEnd: spine.length - 1 };
    // 脚：遠い側（少し暗く・歩幅をずらす）→ 近い側（まっすぐ立つ）
    const hipR = add(H, [0.02, -hipSock]);
    const shR = add(S, [-0.01, -shSock]);
    const wk = { feline: [1.22, 1.3], bear: [1.08, 1.12], canine: [1, 1.05], reptile: [0.84, 0.92] }[c.head];
    const hindNear = placeStand(hindRel, hipR[0] - hindRel.socket[0] - 0.02, c.feet, reach, bulk, false, wk);
    const frontNear = placeStand(frontRel, shR[0] - frontRel.socket[0] + 0.02, c.frontFeet, reach * fr, bulk, true, wk);
    const hindFar = legChain(add(hipR, [0.03, 0.01]), hindNear.chain[4][0] + 0.16, reach, c.feet, false, bulk, wk);
    const frontFar = legChain(add(shR, [0.03, 0.01]), frontNear.chain[4][0] - 0.14, reach * fr, c.frontFeet, true, bulk, wk);
    legAt(m, frontFar.chain, frontFar.widths, 'far', 'far', c.frontFeet, { claws: true, top: true });
    legAt(m, hindFar.chain, hindFar.widths, 'far', 'far', c.feet, { top: true });
    m.nearLegs = [hindNear, frontNear];
    // 腹の帯・背のとげ・たてがみ
    if (c.skin === 'scale') bellyBand(m, spine, Math.round(spine.length * 0.12), spine.length - 2, c);
    if (c.ridge === 'mane' && c.head !== 'reptile') {
      if (c.head === 'feline') lionMane(m, B, headLen, headA, c, null, false, { S, bulk, withers: 0.15 * bulk });
      else ridgeAlong(m, spine, m.marks.iS, spine.length - 2, c, { k: 1.2, flow: c.head === 'equine' });
    } else ridgeAlong(m, spine, Math.round(spine.length * 0.04), spine.length - 2, c);
    if (reptile) tailTipAt(m, spine, c);
    else if (tailLen > 0) mammalTail(m, spine, c, tailLen, bulk);
    placeHead(m, c.head, B, headA, headLen, c);
    if (c.heads > 1) {
      const nt = (0.18 + 0.11 * bulk) * neckThick;
      extraHeads(m, c, { base: add(S, mul(dir(neckA), neckLen * 0.1)), angle: neckA, neckLen, headLen, headA, w0: Math.max(nt * 1.1, reptile ? 0 : headLen * 0.62), w1: headLen * (reptile ? 0.5 : 0.56), type: c.head, spread: reptile ? 17 : 26, bend: reptile ? 22 : 8 });
    }
    legAt(m, hindNear.chain, hindNear.widths, 'near', 'skin', c.feet, { top: true });
    // たてがみのある獅子は、前脚の付け根がたてがみの下に入る
    legAt(m, frontNear.chain, frontNear.widths, c.ridge === 'mane' && c.head === 'feline' ? 'nearLow' : 'near', 'skin', c.frontFeet, { claws: true, top: true });
    if (c.wings !== 'none') {
      const scale = (0.6 + c.wing * 1.3) * (c.wings === 'feather' ? 0.9 : 1);
      const root = add(S, add(mul(dir(th + 90), 0.1 * bulk), mul(dir(th), -0.06)));
      const tailEnd = add(lerp2(H, S, 0.15), mul(dir(th + 90), 0.12 * bulk));
      wingAt(m, add(root, [0, 0]), c, scale, true, add(tailEnd, [-0.02, 0.02]));
      wingAt(m, root, c, scale, false, tailEnd);
    }
    m.measure = 'x';
    skeletonForSpine(m, spine, c, { iH: m.marks.iH, iS: m.marks.iS, hipR, shR, ribs: true, noChevron: !reptile });
  }

  /**
   * 獣の尾：尻の上の付け根（尾根部）から垂らす。狼はふさふさで飛節のあたりまで、獅子は細く長く先が上がり房がある、
   * 馬は短い尾の芯から長い毛が垂れる。胴の上に描き、付け根には線を引かない。骨格には尾椎を並べる
   */
  function mammalTail(m, spine, c, tailLen, bulk) {
    // 付け根（尾根部）は尻の上の背の線、腰の関節より少し後ろ
    const iH = (m.marks && m.marks.iH) || 4;
    const sr = spine[Math.max(0, Math.round(iH * 0.3))];
    const t0 = norm(sub(spine[Math.min(spine.length - 1, iH)].p, spine[0].p)); // 尻から頭への向き
    const root = add(sr.p, mul(sr.n, sr.d * 0.7));
    const kind = c.tailTip === 'bushy' ? 'bushy' : c.tailTip === 'hair' ? 'hair' : (c.tailTip === 'tuft' ? 'tuft' : 'plain');
    // 付け根からの向き（水平の後ろ向きから下へ何度か）
    const droop = { bushy: [42, 66, 79, 84, 85, 84], tuft: [38, 60, 76, 84, 78, 52, 18], hair: [28, 52, 72], plain: [40, 58, 70, 74, 72] }[kind];
    // 体は右向き：尾は後ろ（左）へ出て、下へ垂れる
    const pts = [root];
    let q = root;
    droop.forEach((a) => { q = add(q, mul(dir(180 + a), tailLen / droop.length)); pts.push(q); });
    // 地面に付かないように
    const minY = Math.min(...pts.map((p) => p[1]));
    if (minY < 0.04) {
      const k = (root[1] - 0.04) / Math.max(1e-6, root[1] - minY);
      for (let i = 1; i < pts.length; i++) pts[i] = add(root, mul(sub(pts[i], root), k));
    }
    const sm = crSample(pts, 5).pts;
    const n = sm.length;
    const widths = sm.map((_, i) => {
      const u = i / (n - 1);
      if (kind === 'bushy') return (0.06 + 0.11 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.12))) * bulk * (u > 0.9 ? (1 - u) / 0.1 * 0.55 + 0.45 : 1);
      if (kind === 'hair') return lerp(0.1, 0.07, u) * bulk;
      return lerp(0.075, 0.026, Math.pow(u, 0.8)) * bulk;
    });
    const outline = limbOutline(sm, widths);
    if (kind === 'bushy') { const tip = outline[n - 1]; outline[n - 1] = [tip[0], tip[1]]; }
    m.shape('body', outline, 'skin', { tex: true, noStroke: true });
    m.line('body', outline.slice(1, -1), 'ink', 1, { smooth: 1, edge: true });
    if (kind === 'bushy') {
      // 毛の流れ（中ほどに数本）
      for (let i = Math.round(n * 0.3); i < n - 3; i += 4) {
        const nr = perp(norm(sub(sm[i + 1], sm[i])));
        m.line('bodyDetail', [add(sm[i], mul(nr, widths[i] * 0.25)), add(sm[i + 3], mul(nr, widths[i + 3] * 0.1))], 'ink', 0.5);
      }
    }
    // 尾の先（房・毛）
    const pseudo = sm.slice().reverse().map((p) => ({ p }));
    if (kind === 'tuft' || kind === 'hair') tailTipAt(m, pseudo, c);
    // 尾椎（先へ行くほど小さく）
    for (let i = 1; i < n; i += 2) {
      const a = sm[i - 1]; const b = sm[Math.min(n - 1, i + 1)];
      const tt = norm(sub(b, a));
      const core = Math.min(widths[i], 0.07 * bulk) * 0.42;
      m.bones.push({ t: 'vert', a: add(sm[i], mul(tt, -core * 0.6)), b: add(sm[i], mul(tt, core * 0.6)), w: core * 0.7, n: perp(tt), spineH: core * 0.3, chevron: i < n * 0.5 ? core * 0.35 : 0 });
      m.extraVol += Math.PI * Math.pow(Math.min(widths[i], 0.08 * bulk) / 2, 2) * len(sub(b, a)) * 0.5;
    }
  }

  /** 獅子のたてがみ：頭の後ろから首・胸までをおおう、ふさふさの毛（波打つ縁と毛の流れの線） */
  function lionMane(m, B, headLen, headA, c, layers, dim, body) {
    if (body) return lionManeBody(m, B, headLen, headA, c, body);
    const r = rng(c.seed + 21);
    const ctr = add(B, mul(dir(headA + 175), headLen * 0.12));
    const ph = r() * 6;
    const ruff = (scale, fill, lobes) => {
      const pts = [];
      const n = 40;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const a = headA + 48 + t * 262;
        const down = Math.max(0, Math.sin((a - headA - 160) * D2R)); // 下（胸）ほど長く
        const back = Math.max(0, Math.cos((a - headA - 160) * D2R)) * 0.12;
        const wave = 1 + 0.07 * Math.sin(t * Math.PI * lobes + ph) + 0.03 * Math.sin(t * Math.PI * lobes * 2.3 + ph * 2);
        const rr = headLen * scale * wave * (1 + down * 0.55 + back);
        pts.push(add(ctr, mul(dir(a), rr)));
      }
      m.shape(layers ? layers[fill === 'mane' ? 0 : 1] : 'mane', pts, dim ? 'far' : fill, { smooth: 1 });
      return pts;
    };
    ruff(0.8, 'mane', 11);
    ruff(0.62, 'maneLight', 9);
    // 毛の流れ（中心から外へ、少しうねる線）
    for (let i = 0; i < 22; i++) {
      const t = (i + 0.5) / 22;
      const a = headA + 60 + t * 240;
      const down = Math.max(0, Math.sin((a - headA - 160) * D2R));
      const r0 = headLen * 0.45; const r1 = headLen * (0.68 + r() * 0.1) * (1 + down * 0.5);
      const p0 = add(ctr, mul(dir(a), r0));
      const p1 = add(ctr, mul(dir(a + 6), (r0 + r1) / 2));
      const p2 = add(ctr, mul(dir(a - 4), r1));
      m.line(layers ? layers[1] : 'mane', [p0, p1, p2], dim ? 'farLine' : 'ink', 0.5, { smooth: 1 });
    }
  }

  /**
   * 獅子のたてがみ（体つき）：頭の後ろ・首・肩をおおい、胸の前から前脚のあいだへ垂れる。
   * 顔（鼻づら・目）は出したまま、顔のまわりは明るい毛で縁どる
   */
  function lionManeBody(m, B, L, headA, c, o) {
    const r = rng(c.seed + 21);
    const ux = dir(headA); const uy = perp(ux);
    const T = (x, y) => [B[0] + ux[0] * x * L + uy[0] * y * L, B[1] + ux[1] * x * L + uy[1] * y * L];
    const S = o.S; const bk = o.bulk;
    const up = o.withers + 0.08;
    const crestA = T(-0.25, 0.62);
    const wt = add(S, [-0.06, up]);
    const anchors = [
      T(0.46, 0.44), T(0.12, 0.66), crestA, add(lerp2(crestA, wt, 0.5), [0, 0.05]), wt,
      add(S, [-0.17, up * 0.8]), add(S, [-0.24, up * 0.3]), add(S, [-0.22, -0.1]), add(S, [-0.1, -0.3 * bk]), add(S, [0.1, -0.44 * bk]),
      add(S, [0.3, -0.36 * bk]), T(0.25, -0.66), T(0.62, -0.42), T(0.68, 0.0),
    ];
    // 外側の縁：毛の房がとがって並ぶ
    const ring = (pts, amp, step, seedK) => {
      const sm = crSample(pts.concat([pts[0], pts[1]]), 5).pts.slice(0, -5);
      let area = 0;
      for (let i = 0; i < sm.length; i++) { const p = sm[i]; const q = sm[(i + 1) % sm.length]; area += p[0] * q[1] - q[0] * p[1]; }
      const sgn = area > 0 ? -1 : 1; // 外向きの法線
      const out = [];
      for (let i = 0; i < sm.length; i++) {
        const p = sm[i]; const q = sm[(i + 1) % sm.length];
        const nr = mul(perp(norm(sub(q, p))), sgn);
        if (i % step === step - 1) {
          // 毛の房：長さをばらつかせ、先は後ろへ流す（のこぎりの歯のように揃えない）
          const k = amp * (0.3 + r() * 0.9) * seedK;
          const tp = add(add(p, mul(nr, k)), mul(norm(sub(q, p)), -k * 0.75));
          out.push(add(p, mul(nr, k * 0.25)));
          out.push([tp[0], tp[1], 1]);
        } else out.push(p);
      }
      return out;
    };
    m.shape('mane', ring(anchors, L * 0.12, 3, 1), 'mane', { smooth: 0.9, seamBase: true });
    // 顔のまわりの明るい毛
    const inner = [T(0.46, 0.36), T(0.14, 0.54), T(-0.14, 0.38), T(-0.2, -0.1), T(0.0, -0.46), T(0.3, -0.52), T(0.58, -0.36), T(0.64, 0.0)];
    m.shape('mane', ring(inner, L * 0.07, 3, 1), 'maneLight', { smooth: 0.9, seamBase: true });
    // 毛の流れ：顔の後ろから外へ、肩の上は後ろへなびく
    const ctr = T(0.25, 0.0);
    for (let i = 0; i < anchors.length - 1; i++) {
      for (let j = 0; j < 2; j++) {
        const a = lerp2(anchors[i], anchors[i + 1], 0.25 + j * 0.5);
        const p0 = lerp2(ctr, a, 0.55 + r() * 0.08);
        const p2 = lerp2(ctr, a, 0.9);
        const p1 = add(lerp2(p0, p2, 0.5), mul(perp(norm(sub(p2, p0))), L * 0.03 * (r() - 0.5)));
        m.line('mane', [p0, p1, p2], 'ink', 0.5, { smooth: 1 });
      }
    }
  }

  function buildBiped(m, c) {
    const bulk = 0.7 + c.bulk * 0.8;
    const T = 0.9;
    const reach = 0.7 + c.legs * 0.9;
    const wyvern = c.wings !== 'none';
    const neckLen = (0.2 + c.neck * 1.0);
    const tailLen = (0.4 + c.tail * 2.3);
    const headLen = 0.45 * (0.65 + c.headSize * 0.8);
    m.unit = headLen;
    const F = FEET[c.feet] || FEET.claw;
    const sock = 0.08 * bulk;
    const rel = standLeg(c.feet, false, reach);
    const H = [0, rel.socket[1] + sock];
    const th = wyvern ? 22 : 8;
    const S = add(H, mul(dir(th), T));
    const neckA = wyvern ? 50 : 32;
    const N1 = add(S, mul(dir(neckA + 10), neckLen * 0.5));
    const B = add(N1, mul(dir(neckA - 25), neckLen * 0.5));
    const headA = wyvern ? -8 : -6;
    const droop = wyvern ? [16, 18, 8, -4, -14] : [10, 6, 2, 0, -2];
    const tailPts = [];
    let q = H;
    droop.forEach((dr) => { q = add(q, mul(dir(180 + dr), tailLen / droop.length)); tailPts.push(q); });
    const keys = [];
    for (let i = droop.length - 1; i >= 0; i--) {
      const t = (i + 1) / droop.length;
      const th0 = lerp(0.16 * bulk, 0.012, Math.pow(t, 0.7));
      keys.push({ p: tailPts[i], d: th0, v: th0 * 1.15 });
    }
    keys.push({ p: H, d: 0.17 * bulk, v: 0.28 * bulk });
    keys.push({ p: lerp2(H, S, 0.5), d: 0.16 * bulk, v: 0.32 * bulk });
    keys.push({ p: S, d: 0.14 * bulk, v: 0.24 * bulk });
    keys.push({ p: N1, d: 0.09 + 0.04 * bulk, v: 0.1 + 0.05 * bulk });
    keys.push({ p: B, d: headLen * 0.25, v: headLen * 0.27 });
    const spine = bodyFromSpine(m, keys, c, { widthK: 0.55 });
    const iH = spine.findIndex((s) => Math.abs(s.p[0] - H[0]) < 1e-6 && Math.abs(s.p[1] - H[1]) < 1e-6);
    const iS = spine.findIndex((s) => Math.abs(s.p[0] - S[0]) < 1e-6 && Math.abs(s.p[1] - S[1]) < 1e-6);
    m.marks = { H, S, B, iH, iS };
    const hipR = add(H, [0.04, -sock]);
    // 腿は太い筋肉（ドラムスティック形）だが、腰の高さの4割ほど。すね・甲は細く
    const wkB = [0.74, 0.86];
    const near = placeStand(rel, hipR[0] - rel.socket[0], c.feet, reach, bulk * 1.15, false, wkB);
    const far = legChain(add(hipR, [0.03, 0.01]), near.chain[4][0] - 0.2, reach, c.feet, false, bulk * 1.15, wkB);
    legAt(m, far.chain, far.widths, 'far', 'far', c.feet, { top: true });
    if (c.skin === 'scale') bellyBand(m, spine, Math.round(spine.length * 0.1), spine.length - 2, c);
    ridgeAlong(m, spine, Math.round(spine.length * 0.04), spine.length - 2, c);
    tailTipAt(m, spine, c);
    placeHead(m, c.head, B, headA, headLen, c);
    if (c.heads > 1) extraHeads(m, c, { base: add(S, mul(dir(neckA), neckLen * 0.1)), angle: neckA, neckLen, headLen, headA, w0: (0.2 + 0.09 * bulk) * 1.1, w1: headLen * 0.5, type: c.head, spread: 16, bend: 25 });
    legAt(m, near.chain, near.widths, 'near', 'skin', c.feet, { top: true });
    const shR = add(S, mul(dir(th - 90), 0.12 * bulk));
    if (!wyvern) {
      // 小さな腕
      const arm = [shR, add(shR, mul(dir(-120), 0.2)), add(add(shR, mul(dir(-120), 0.2)), mul(dir(-40), 0.17))];
      const hand = add(arm[2], mul(dir(-60), 0.05));
      m.shape('far', limbOutline(arm.map((p) => add(p, [0.04, 0.02])).concat([add(hand, [0.04, 0.02])]), [0.07, 0.045, 0.03, 0.02]), 'far');
      m.shape('near', limbOutline(arm.concat([hand]), [0.08, 0.05, 0.035, 0.02]), 'skin', { tex: true });
      m.shape('nearDetail', [add(hand, [0, 0.01]), [hand[0] + 0.03, hand[1] - 0.03, 1], add(hand, [-0.01, -0.005])], 'claw');
      m.bone(arm[0], arm[1], 0.03); m.bone(arm[1], arm[2], 0.025); m.bone(arm[2], hand, 0.015);
    } else {
      const scale = 0.6 + c.wing * 1.15;
      const root = add(S, mul(dir(th + 90), 0.08 * bulk));
      const tailEnd = add(lerp2(H, S, 0.05), mul(dir(th + 90), 0.1 * bulk));
      wingAt(m, root, c, scale, true, add(tailEnd, [-0.02, 0.02]));
      wingAt(m, root, c, scale, false, tailEnd);
    }
    m.measure = 'x';
    skeletonForSpine(m, spine, c, { iH, iS, hipR, shR, ribs: true, noScapula: false });
  }

  function buildBird(m, c) {
    const bulk = 0.8 + c.bulk * 0.7;
    const T = 0.8;
    const reach = 0.55 + c.legs * 0.7;
    const neckLen = 0.25 + c.neck * 0.9;
    const headLen = 0.32 * (0.7 + c.headSize * 0.7);
    m.unit = headLen;
    const F = FEET.talon;
    const legH = (F.seg[1]) * reach * 0.95 + F.seg[2] * reach * Math.sin(76 * D2R);
    const H = [0, legH + 0.12 * bulk];
    const th = 32;
    const S = add(H, mul(dir(th), T));
    // 首はS字に曲がり、羽毛にうもれて短く見える（猛禽は頭が胴のすぐ上に乗る）
    const N1 = add(S, mul(dir(78), neckLen * 0.5));
    const B = add(N1, mul(dir(34), neckLen * 0.5));
    const tailLen = 0.15 + c.tail * 0.3;
    const T1 = add(H, mul(dir(200), tailLen));
    const keys = [
      { p: T1, d: 0.04, v: 0.04 },
      { p: H, d: 0.17 * bulk, v: 0.22 * bulk },
      { p: lerp2(H, S, 0.5), d: 0.22 * bulk, v: 0.31 * bulk },
      { p: S, d: 0.19 * bulk, v: 0.26 * bulk },
      { p: N1, d: 0.09 + 0.03 * bulk, v: 0.1 + 0.04 * bulk },
      { p: B, d: headLen * 0.25, v: headLen * 0.27 },
    ];
    const spine = bodyFromSpine(m, keys, c, { widthK: 0.8 });
    m.marks = { H, S, B, iH: 10, iS: 30 };
    // 脚は体の重心（胴の中ほど）の真下に。太もも（大腿骨）と膝は羽毛の中、見えるのは脛（羽毛のズボン）と跗蹠（ふしょ）
    const hipR = add(H, [0.2, -0.16 * bulk]);
    // 鳥の脚：太ももは羽毛の中、すねから下が見える
    const legOf = (fx, off) => {
      const root = add(hipR, off);
      const s = F.seg.map((v) => v * reach);
      const ball = [fx, s[3] * 0.2];
      const ankle = add(ball, mul(dir(104), s[2]));
      const knee = add(root, [0.06, -0.02]);
      return { chain: [knee, ankle, ball, [fx + s[3], 0]], widths: [0.12 * bulk, 0.045, 0.035, 0.025] };
    };
    const farL = legOf(H[0] + 0.16, [0.03, 0.01]);
    legAt(m, farL.chain, farL.widths, 'far', 'far', 'talon');
    const nearL = legOf(H[0] + 0.3, [0, 0]);
    // 尾羽
    c.tailTip = 'fan';
    tailTipAt(m, spine, c);
    placeHead(m, c.head, B, -6, headLen, c);
    legAt(m, nearL.chain, nearL.widths, 'near', 'skin', 'talon', { skipFirstBone: false });
    // 胸の羽の模様
    if (c.wings === 'feather') {
      const scale = 0.85 + c.wing * 1.4;
      const root = add(S, add(mul(dir(th + 90), 0.18 * bulk), mul(dir(th), -0.1)));
      const tailEnd = add(H, mul(dir(th + 90), 0.18 * bulk));
      if (c.wingPose !== 'fold') wingAt(m, root, c, scale, true, add(tailEnd, [-0.02, 0.02]));
      if (c.wingPose === 'fold') {
        // たたんだ翼：胴の上に重なる羽根の形
        const a = add(S, mul(dir(th + 90), 0.2 * bulk));
        const tip = add(H, mul(dir(205), tailLen * 0.9 + 0.2));
        m.shape('wingNear', [a, add(lerp2(a, tip, 0.4), mul(dir(th + 90), 0.06)), [tip[0], tip[1], 1], add(lerp2(a, tip, 0.5), mul(dir(th - 90), 0.2 * bulk)), add(S, mul(dir(th - 90), 0.05))], 'feather', { smooth: 0.8 });
        for (let i = 1; i < 5; i++) m.line('wingDetail', [lerp2(a, tip, i * 0.18), add(lerp2(a, tip, i * 0.18 + 0.1), mul(dir(th - 90), 0.16 * bulk))], 'ink', 0.6);
        // たたんだ翼の骨：上腕骨は後ろへ、前腕（尺骨・橈骨）は前へ折り返し、手の骨はまた後ろへ（Z字にたたむ）
        const sh = add(S, add(mul(dir(th + 90), 0.06 * bulk), mul(dir(th), -0.04)));
        const el = add(sh, mul(dir(th + 196), scale * 0.26));
        const wr = add(el, mul(dir(th + 12), scale * 0.3));
        const hd2 = add(wr, mul(dir(th + 192), scale * 0.24));
        m.bone(sh, el, scale * 0.035); m.bone(el, wr, scale * 0.028); m.bone(wr, hd2, scale * 0.022);
        m.wingSpan = (0.3 + 0.42 + 0.3 + 0.55) * scale * 2 * 0.9;
        m.wingArea = 0.3 * scale * scale * 2;
      } else wingAt(m, root, c, scale, false, tailEnd);
    }
    m.measure = 'x';
    skeletonForSpine(m, spine, c, { iH: 10, iS: 30, hipR, ribs: true, noScapula: true });
    // 胸骨：飛ぶ筋肉がつく大きな板と、その下の竜骨突起（鳥ならでは）
    const sp = spine[Math.min(spine.length - 1, 26)];
    const sb = spine[Math.min(spine.length - 1, 15)];
    const k0 = add(sp.p, mul(sp.n, -sp.v * 0.72));
    const k1 = add(sb.p, mul(sb.n, -sb.v * 0.74));
    const keel = add(lerp2(k0, k1, 0.35), mul(sp.n, -sp.v * 0.22));
    m.boneShape([add(k0, mul(sp.n, sp.v * 0.06)), k0, [keel[0], keel[1], 1], k1, add(k1, mul(sb.n, sb.v * 0.05))], { smooth: 0.5 });
  }

  /** 巨人・鬼：正面から見た姿（人の比べる図と同じ向き） */
  function buildHumanoid(m, c) {
    const U = 0.25; // 人の頭ひとつ分
    const bk = c.bulk;
    const hu = U * (0.85 + c.headSize * 0.4);
    m.unit = hu;
    const crotch = (3.5 + c.legs * 1.0) * U;
    const hw = (0.7 + bk * 0.45) * U;
    const ww = (0.58 + bk * 0.75) * U;
    const sw = (0.95 + bk * 0.5) * U;
    const shY = crotch + 2.75 * U;
    const nw = 0.3 * U * (1 + bk * 0.5);
    const neckTop = shY + 0.38 * U;
    const mir = (pts) => pts.slice().reverse().map((p) => [-p[0], p[1], p[2]]);
    const symShape = (layer, right, fill, opt) => m.shape(layer, right.concat(mir(right)), fill, opt);
    // 翼（背中から左右へ）
    if (c.wings !== 'none') {
      const scale = (0.9 + c.wing * 1.4) * U * 3;
      const start = m.prims.length;
      const bstart = m.bones.length;
      const root = [-sw * 0.45, shY - 0.2 * U];
      wingAt(m, root, c, scale, false, [-hw * 0.6, crotch + 1.1 * U]);
      // 横から見た翼を回して、正面から見て外へ広がる向きに
      const R = (q) => { const d0 = sub(q, root); const a = 40 * D2R; return [root[0] + d0[0] * Math.cos(a) - d0[1] * Math.sin(a), root[1] + d0[0] * Math.sin(a) + d0[1] * Math.cos(a), q[2]]; };
      const made = m.prims.slice(start);
      made.forEach((p) => { p.layer = 'wingFar'; if (p.pts) p.pts = p.pts.map(R); if (p.c) p.c = R(p.c); });
      m.bones.slice(bstart).forEach((b) => { if (b.a) { b.a = R(b.a); b.b = R(b.b); } if (b.pts) b.pts = b.pts.map(R); });
      made.forEach((p) => m.prims.push(Object.assign({}, p, { pts: p.pts ? p.pts.map((q) => [-q[0], q[1], q[2]]) : p.pts, c: p.c ? [-p.c[0], p.c[1]] : p.c })));
      m.bones.slice(bstart).forEach((b) => m.bones.push(Object.assign({}, b, b.a ? { a: [-b.a[0], b.a[1]], b: [-b.b[0], b.b[1]] } : {}, b.pts ? { pts: b.pts.map((q) => [-q[0], q[1], q[2]]) } : {})));
      m.wingSpan = (m.wingSpan || 0) / 0.92 * 0.95 + sw;
    }
    // 脚
    const legs = [-1, 1].map((sx) => {
      const ch = [[sx * hw * 0.45, crotch + 0.45 * U], [sx * hw * 0.55, crotch], [sx * hw * 0.6, crotch * 0.5], [sx * hw * 0.64, crotch * 0.26], [sx * hw * 0.68, 0.16 * U]];
      const wd = [0.95, 0.9, 0.48, 0.56, 0.32].map((v, i) => v * U * (i < 2 ? 0.8 + bk * 0.45 : 0.82 + bk * 0.5));
      m.shape('far', limbOutline(ch, wd), 'skin', { tex: true });
      // 足
      const fx = sx * hw * 0.7;
      m.shape('farDetail', [[fx - 0.2 * U, 0.02 * U], [fx - 0.17 * U, 0.2 * U], [fx + 0.17 * U, 0.2 * U], [fx + 0.21 * U, 0.02 * U], [fx, -0.01 * U]], 'skin', { smooth: 0.8 });
      m.bone(ch[1], ch[2], 0.2 * U); m.bone(ch[2], ch[4], 0.16 * U);
      m.boneShape([[fx - 0.17 * U, 0.02 * U], [fx - 0.12 * U, 0.15 * U], [fx + 0.12 * U, 0.15 * U], [fx + 0.18 * U, 0.02 * U]]);
      m.limbVol += Math.PI * Math.pow(0.32 * U * (0.85 + bk * 0.3), 2) * crotch;
      return ch;
    });
    // 胴
    const torso = [[0, crotch - 0.08 * U], [hw * 0.98, crotch + 0.12 * U], [hw * 1.05, crotch + 0.6 * U], [ww, crotch + 1.25 * U], [sw * 0.86, crotch + 2.05 * U], [sw * 0.97, shY - 0.18 * U], [sw * 0.88, shY + 0.06 * U], [nw * 1.6, shY + 0.2 * U], [nw, shY + 0.3 * U], [nw * 0.95, neckTop]];
    symShape('body', torso, 'skin', { tex: true, body: true });
    m.line('bodyDetail', [[-sw * 0.62, shY - 0.55 * U], [-sw * 0.3, shY - 0.85 * U], [-0.03 * U, shY - 0.7 * U]], 'line', 0.8, { smooth: 1 });
    m.line('bodyDetail', [[sw * 0.62, shY - 0.55 * U], [sw * 0.3, shY - 0.85 * U], [0.03 * U, shY - 0.7 * U]], 'line', 0.8, { smooth: 1 });
    m.circle('bodyDetail', [0, crotch + 0.95 * U], 0.035 * U, 'line');
    if (bk > 0.55) m.line('bodyDetail', [[-ww * 0.8, crotch + 0.7 * U], [0, crotch + 0.5 * U], [ww * 0.8, crotch + 0.7 * U]], 'line', 0.7, { smooth: 1 });
    // 腰布（角があれば虎の毛皮）
    const oni = c.horns !== 'none';
    symShape('bodyDetail', [[0, crotch + 0.55 * U], [hw * 1.08, crotch + 0.58 * U], [hw * 1.06, crotch + 0.18 * U], [hw * 0.5, crotch + 0.05 * U], [hw * 0.42, crotch - 0.75 * U], [0, crotch - 0.8 * U]], oni ? 'tiger' : 'cloth', { smooth: 0.4 });
    if (oni) {
      for (let i = 0; i < 5; i++) {
        const x = -hw * 0.9 + i * hw * 0.45;
        m.line('bodyDetail', [[x, crotch + 0.52 * U], [x + 0.06 * U, crotch + 0.35 * U], [x - 0.02 * U, crotch + 0.22 * U]], 'claw', 2, { smooth: 1 });
      }
      for (let i = 0; i < 3; i++) m.line('bodyDetail', [[-hw * 0.3, crotch - (0.1 + i * 0.22) * U], [0, crotch - (0.02 + i * 0.22) * U], [hw * 0.3, crotch - (0.1 + i * 0.22) * U]], 'claw', 1.8, { smooth: 1 });
    }
    // 腕：肩の丸み → 上腕（力こぶ）→ 肘で少し曲がる → 前腕 → 手（親指と指）
    const armK = 1 + c.legs * 0.1 + (oni ? 0.08 : 0);
    [-1, 1].forEach((sx) => {
      const sh = [sx * sw * 0.84, shY - 0.08 * U];
      // 上腕は頭1.5つ分（ひじは腰のくびれの高さ）、前腕は頭1.25つ分（手首は股の高さ）
      const el = [sx * (sw + 0.12 * U), shY - 1.45 * U * armK];
      const wr = [sx * (sw + 0.16 * U), shY - 2.7 * U * armK];
      const thick = 0.8 + bk * 0.45;
      const ch = [add(sh, [-sx * 0.05 * U, 0.12 * U]), sh, lerp2(sh, el, 0.45), el, lerp2(el, wr, 0.35), wr];
      const wd = [0.42, 0.56, 0.5, 0.36, 0.4, 0.28].map((v) => v * U * thick);
      m.shape('near', limbOutline(ch, wd), 'skin', { tex: true, smooth: 1 });
      // 手：手のひら、4本の指（そろえて少し曲げる）、親指（前側）
      // 手の長さは顔の長さとほぼ同じ（頭の高さの約3/4）。指先は太ももの中ほどに届く
      const hw0 = 0.17 * U * thick; const hl = 0.68 * U;
      const palm = [add(wr, [-hw0, 0.02 * U]), add(wr, [hw0, 0.02 * U]), add(wr, [hw0 * 1.05, -hl * 0.55]), add(wr, [hw0 * 0.6, -hl * 0.95]), add(wr, [-hw0 * 0.55, -hl * 0.98]), add(wr, [-hw0 * 1.02, -hl * 0.55])];
      m.shape('nearDetail', palm, 'skin', { smooth: 0.9 });
      for (let k = 0; k < 3; k++) {
        const x = wr[0] + (-hw0 * 0.55 + k * hw0 * 0.55) * (sx > 0 ? 1 : -1);
        m.line('nearDetail', [[x, wr[1] - hl * 0.5], [x, wr[1] - hl * 0.93]], 'line', 0.6);
      }
      // 指の骨（中手骨と指骨）
      for (let k = 0; k < 4; k++) {
        const x = wr[0] + (-hw0 * 0.7 + k * hw0 * 0.47) * (sx > 0 ? 1 : -1);
        m.bone([x, wr[1] - hl * 0.12], [x, wr[1] - hl * 0.5], 0.03 * U, { plain: true });
        m.bone([x, wr[1] - hl * 0.55], [x, wr[1] - hl * 0.92], 0.026 * U, { plain: true });
      }
      const tb = add(wr, [-sx * hw0 * 0.95, -hl * 0.2]);
      m.shape('nearDetail', limbOutline([tb, add(tb, [-sx * hw0 * 0.35, -hl * 0.32]), add(tb, [-sx * hw0 * 0.25, -hl * 0.55])], [hw0 * 0.55, hw0 * 0.45, hw0 * 0.3]), 'skin', { smooth: 1 });
      // ひじと手首のしわ
      m.line('nearDetail', [add(el, [-sx * 0.12 * U * thick, 0.02 * U]), add(el, [-sx * 0.04 * U * thick, -0.02 * U])], 'line', 0.6);
      m.bone(sh, el, 0.16 * U); m.bone(el, wr, 0.11 * U); m.bone(add(el, [sx * 0.08 * U, 0]), add(wr, [sx * 0.08 * U, 0]), 0.08 * U);
      m.boneShape([add(wr, [-hw0 * 0.6, 0]), add(wr, [hw0 * 0.6, 0]), add(wr, [hw0 * 0.5, -hl * 0.12]), add(wr, [-hw0 * 0.5, -hl * 0.12])]);
      m.limbVol += Math.PI * Math.pow(0.22 * U * thick, 2) * 2.6 * U * armK;
    });
    // 頭
    const cy = neckTop + hu * 0.4;
    const rx = hu * 0.39 * (1 + bk * 0.12); const ry = hu * 0.52;
    const head = [];
    for (let i = 0; i < 24; i++) {
      const t = i / 24 * Math.PI * 2;
      const jaw = Math.sin(t) < 0 ? 0.82 + 0.18 * (1 + Math.sin(t)) : 1;
      head.push([Math.cos(t) * rx * jaw, cy + Math.sin(t) * ry]);
    }
    [-1, 1].forEach((sx) => m.shape('head', [[sx * rx * 0.92, cy + ry * 0.15], [sx * rx * 1.22, cy + ry * 0.2], [sx * rx * 1.15, cy - ry * 0.2], [sx * rx * 0.9, cy - ry * 0.25]], 'skin', { smooth: 0.8 }));
    m.shape('head', head, 'skin', { tex: true });
    [-1, 1].forEach((sx) => {
      const e = [sx * rx * 0.38, cy + ry * 0.08];
      m.prims.push({ t: 'ellipse', layer: 'headDetail', c: e, rx: hu * 0.075, ry: hu * 0.05, rot: 0, fill: oni ? 'eye' : 'tooth' });
      m.circle('headDetail', e, hu * 0.032, 'pupil');
      m.line('headDetail', [[sx * rx * 0.62, cy + ry * (oni ? 0.3 : 0.24)], [sx * rx * 0.12, cy + ry * (oni ? 0.18 : 0.26)]], 'ink', 1.6);
    });
    m.line('headDetail', [[0, cy + ry * 0.05], [-hu * 0.05, cy - ry * 0.22], [hu * 0.06, cy - ry * 0.24]], 'line', 0.9, { smooth: 0.5 });
    m.line('headDetail', [[-rx * 0.35, cy - ry * 0.46], [0, cy - ry * (oni ? 0.5 : 0.48)], [rx * 0.35, cy - ry * 0.46]], 'ink', 1.1, { smooth: 1 });
    if (oni) [-1, 1].forEach((sx) => m.shape('headDetail', [[sx * rx * 0.3, cy - ry * 0.47], [sx * rx * 0.42, cy - ry * 0.45], [sx * rx * 0.38, cy - ry * 0.18, 1]], 'tooth', { smooth: 0 }));
    // 角
    const horn = (start, a0, a1, length, w0) => {
      const n = 6; const left = []; const right = []; let q = start;
      for (let i = 0; i <= n; i++) {
        const t = i / n; const a = lerp(a0, a1, t); const w = w0 * (1 - t * 0.9); const nr = perp(dir(a));
        left.push(add(q, mul(nr, w / 2))); right.push(add(q, mul(nr, -w / 2)));
        q = add(q, mul(dir(a), length / n));
      }
      left.pop(); right.pop();
      const pts = left.concat([[q[0], q[1], 1]], right.reverse());
      m.shape('headDetail', pts, 'horn'); m.boneShape(pts);
    };
    if (c.horns === 'unicorn') horn([0, cy + ry * 0.85], 90, 90, hu * 0.55, hu * 0.16);
    else if (c.horns === 'back' || c.horns === 'bull') [-1, 1].forEach((sx) => horn([sx * rx * 0.5, cy + ry * 0.75], sx > 0 ? (c.horns === 'bull' ? 20 : 70) : (c.horns === 'bull' ? 160 : 110), sx > 0 ? (c.horns === 'bull' ? 85 : 95) : (c.horns === 'bull' ? 95 : 85), hu * 0.55, hu * 0.14));
    else if (c.horns === 'ram') [-1, 1].forEach((sx) => horn([sx * rx * 0.75, cy + ry * 0.55], sx > 0 ? 40 : 140, sx > 0 ? -160 : 340, hu * 0.9, hu * 0.16));
    else if (c.horns === 'antler') [-1, 1].forEach((sx) => { horn([sx * rx * 0.5, cy + ry * 0.75], sx > 0 ? 70 : 110, sx > 0 ? 50 : 130, hu * 0.7, hu * 0.08); horn([sx * rx * 0.75, cy + ry * 1.1], sx > 0 ? 100 : 80, sx > 0 ? 95 : 85, hu * 0.3, hu * 0.06); });
    m.topY = cy + ry;
    // 骨（正面）：頭骨・背骨・肋骨・鎖骨・骨盤
    m.boneShape(head.map((p) => [p[0] * 0.9, cy + (p[1] - cy) * 0.94]), { holes: [{ c: [-rx * 0.36, cy + ry * 0.06], rx: hu * 0.1, ry: hu * 0.085, rot: 0 }, { c: [rx * 0.36, cy + ry * 0.06], rx: hu * 0.1, ry: hu * 0.085, rot: 0 }, { c: [0, cy - ry * 0.22], rx: hu * 0.04, ry: hu * 0.07, rot: 0 }] });
    for (let y = crotch + 0.4 * U; y < neckTop; y += 0.17 * U) m.bones.push({ t: 'vert', a: [-0.07 * U, y], b: [0.07 * U, y], w: 0.11 * U, n: [0, 1], spineH: 0, chevron: 0 });
    // 肋骨：鎖骨の下から、ひじの高さまで（その下は腰の背骨だけが見える）。下ほど斜めに下がる
    for (let i = 0; i < 10; i++) {
      const y = shY - 0.28 * U - i * 0.13 * U;
      const w = sw * (0.55 + Math.sin((i + 1.5) / 11 * Math.PI) * 0.27);
      const drop = (0.22 + i * 0.03) * U;
      [-1, 1].forEach((sx) => m.bones.push({ t: 'rib', pts: [[sx * 0.05 * U, y], [sx * w, y - 0.04 * U], [sx * w * 0.78, y - drop]], w: 0.05 * U }));
    }
    // 胸骨
    m.bone([0, shY - 0.15 * U], [0, shY - 1.25 * U], 0.12 * U, { plain: true });
    [-1, 1].forEach((sx) => m.bone([sx * 0.06 * U, shY - 0.05 * U], [sx * sw * 0.86, shY - 0.1 * U], 0.08 * U, { plain: true }));
    symShape('far', [[0, crotch + 0.55 * U]], 'none');
    m.prims.pop();
    m.boneShape([[0, crotch + 0.2 * U], [hw * 0.5, crotch + 0.45 * U], [hw * 0.95, crotch + 0.75 * U], [hw * 0.85, crotch + 0.3 * U], [hw * 0.55, crotch - 0.05 * U], [0, crotch - 0.02 * U], [-hw * 0.55, crotch - 0.05 * U], [-hw * 0.85, crotch + 0.3 * U], [-hw * 0.95, crotch + 0.75 * U], [-hw * 0.5, crotch + 0.45 * U]], { holes: [{ c: [-hw * 0.4, crotch + 0.12 * U], rx: 0.1 * U, ry: 0.08 * U, rot: 0 }, { c: [hw * 0.4, crotch + 0.12 * U], rx: 0.1 * U, ry: 0.08 * U, rot: 0 }] });
    // 体積：胴（だ円柱）と頭
    const avgW = (hw + ww + sw) / 3;
    m.bodyVol = Math.PI * avgW * avgW * 0.45 * (shY - crotch) + 4 / 3 * Math.PI * rx * rx * ry;
    m.measure = 'h';
    m.spine = [];
    m.front = true;
    void legs;
  }

  function buildSerpent(m, c) {
    const bulk = 0.7 + c.bulk * 0.8;
    const Ls = 5 + c.tail * 7;
    const th = (c.fly ? 0.19 : 0.16) * bulk;
    const headLen = (c.head === 'eastern' ? 0.75 : 0.42) * (0.7 + c.headSize * 0.6);
    m.unit = headLen;
    const N = 18;
    const keys = [];
    if (c.fly) {
      const A = Ls * 0.075;
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        const x = t * Ls * 0.62 + Math.sin(t * Math.PI * 3.2) * Ls * 0.03;
        const y = A * Math.sin(t * Math.PI * 3.2 - 0.9) * (0.6 + t * 0.5) + A * 1.8 + t * A * 1.4;
        const thick = th * (t < 0.35 ? lerp(0.08, 1, Math.pow(t / 0.35, 0.7)) : t > 0.88 ? lerp(1, 0.82, (t - 0.88) / 0.12) : 1);
        keys.push({ p: [x, y], d: thick * 0.95, v: thick * 1.05 });
      }
    } else {
      // 後ろは地をはい、前は鎌首をもたげる
      const rise = Ls * (0.08 + c.neck * 0.12);
      for (let i = 0; i < N; i++) {
        const t = i / (N - 1);
        let x = t * Ls * 0.7;
        const thick = th * (t < 0.3 ? lerp(0.07, 1, Math.pow(t / 0.3, 0.7)) : t > 0.85 ? lerp(1, 0.6, (t - 0.85) / 0.15) : 1);
        let y = thick + thick * 0.9 * Math.max(0, Math.sin(t * Math.PI * 5));
        if (t > 0.72) {
          const u = (t - 0.72) / 0.28;
          y += rise * Math.sin(u * Math.PI * 0.5) ** 1.4;
          x -= Ls * 0.08 * Math.sin(u * Math.PI);
        }
        keys.push({ p: [x, y], d: thick, v: thick });
      }
    }
    const last = keys[N - 1].p;
    const prev = keys[N - 2].p;
    keys[N - 1].d = headLen * 0.24; keys[N - 1].v = headLen * 0.25;
    const spine = bodyFromSpine(m, keys, c, { per: 8, widthK: 0.95 });
    bellyBand(m, spine, Math.round(spine.length * 0.06), spine.length - 2, c);
    const headA = c.fly ? clamp(ang(sub(last, prev)) - 40, -28, 8) : clamp(ang(sub(last, prev)) - 70, -25, 5);
    if (c.ridge !== 'none') ridgeAlong(m, spine, Math.round(spine.length * 0.08), spine.length - 3, c, { k: c.ridge === 'mane' ? 1 : 0.8 });
    tailTipAt(m, spine, c);
    placeHead(m, c.head, last, headA, headLen, c);
    if (c.heads > 1) {
      // 胴の前のほうから、何本もの首が立ち上がる
      const sb = spine[Math.round(spine.length * 0.7)];
      const up = ang(sub(last, sb.p));
      extraHeads(m, c, { base: sb.p, angle: clamp(up, 35, 85), neckLen: len(sub(last, sb.p)) * 0.95, headLen, headA, w0: th * 1.9, w1: headLen * 0.48, type: c.head, spread: 11, bend: 30 });
    }
    if (c.legs4) {
      // 四本の短い脚（空をつかむように）
      const legAtFrac = (fr, far, front) => {
        const i = Math.round(spine.length * fr);
        const s = spine[i];
        const root = add(s.p, mul(s.n, -s.v * 0.4));
        const L = (0.8 + c.legs * 0.8) * bulk;
        const a1 = front ? -50 : -125;
        const kn = add(root, mul(dir(a1 + (far ? 18 : 0)), L * 0.45));
        const an = add(kn, mul(dir(front ? -120 : -55), L * 0.38));
        const toe = add(an, mul(dir(front ? -10 : -170), L * 0.2));
        const off = far ? [0.06, 0.04] : [0, 0];
        const chain = [root, kn, an, toe].map((p) => add(p, off));
        legAt(m, chain, [th * 1.5, th * 0.8, th * 0.55, th * 0.42], far ? 'far' : 'near', far ? 'far' : 'skin', 'claw', { fwd: front ? 1 : -1, air: true });
      };
      legAtFrac(0.4, true, false); legAtFrac(0.4, false, false);
      legAtFrac(0.78, true, true); legAtFrac(0.78, false, true);
    }
    m.measure = 'arc';
    m.arcHead = headLen;
    skeletonForSpine(m, spine, c, { iH: Math.round(spine.length * 0.3), iS: spine.length - 3, ribs: true, ribsAll: true, noScapula: true, noPelvis: true });
  }

  /**
   * 魚と鯨。
   * 鯨：尾びれ（フルーク）は水平で、横からは細い板に見える（骨は入っていない）。胸びれの中には腕と指の骨、
   *     肋骨は胸のあたりだけ、尾の骨の下には血道弓。のどには前後に走る畝（うね）。目は口の角の上。
   * 鮫：尾は上の葉が長い異尾（背骨が上の葉に入る）。ひれは胸びれ・腹びれ（各1対）・背びれ2つ・臀びれ・尾びれ。
   *     肋骨はほとんどなく、骨は軟骨。えらあなは5本、胸びれの前。
   */
  function buildFish(m, c) {
    const bulk = 0.7 + c.bulk * 0.8;
    const whale = c.head === 'whale';
    const fluke = c.tailTip === 'fluke' || (whale && c.tailTip !== 'fin');
    const Lf = 3.2;
    const hmax = (whale ? 0.42 : 0.36) * bulk;
    const y0 = hmax * 1.1;
    // 体の高さの移り変わり（尾 → 頭）。鯨の尾の付け根（尾柄）は横に平たく縦に高い
    const prof = whale ? [[0, 0.13], [0.15, 0.2], [0.35, 0.52], [0.6, 0.92], [0.8, 1], [1, 0.92]] : [[0, 0.1], [0.12, 0.18], [0.35, 0.6], [0.6, 0.95], [0.8, 0.95], [1, 0.8]];
    const keys = prof.map(([t, k]) => ({ p: [t * Lf, y0 + Math.sin(t * Math.PI) * 0.04], d: hmax * k * 0.95, v: hmax * k * 1.05 }));
    const headLen = hmax * 0.8 / 0.33 * (whale ? 0.9 : 0.6) * (0.7 + c.headSize * 0.6);
    m.unit = headLen * 0.5;
    const spine = bodyFromSpine(m, keys, c, { per: 10, widthK: 0.85 });
    const last = keys[keys.length - 1];
    // 頭（体の先をなめらかに閉じる。胴との継ぎ目には線を引かない）
    const B = last.p;
    const hd = last.d; const hv = last.v;
    const H = (x, y) => [B[0] + headLen * x, B[1] + (y >= 0 ? hd : hv) * y];
    // 継ぎ目の2点は角にして、胴の線より外へふくらまないように（頭の上と下に段ができない）
    const nose = whale
      ? [[B[0] - 0.02, B[1] + hd, 1], H(0.25, 0.99), H(0.55, 0.9), H(0.95, 0.45), [B[0] + headLen, B[1] - hv * 0.1, 1], H(0.9, -0.55), H(0.4, -0.95), H(0.15, -0.995), [B[0] - 0.02, B[1] - hv, 1]]
      : [[B[0] - 0.02, B[1] + hd, 1], H(0.22, 0.93), H(0.5, 0.7), [B[0] + headLen, B[1] + hd * 0.05, 1], H(0.85, -0.35), H(0.45, -0.8), H(0.15, -0.97), [B[0] - 0.02, B[1] - hv, 1]];
    m.shape('head', nose, 'skin', { tex: true, seam: true });
    const eye = whale ? H(0.22, -0.3) : H(0.55, 0.25);
    m.circle('headDetail', eye, headLen * 0.035, 'eye');
    m.circle('headDetail', eye, headLen * 0.02, 'pupil');
    const s = (t) => spine[Math.round(t * (spine.length - 1))];
    if (whale) {
      // 口：上あごは弓なりに、目の下で終わる
      m.line('headDetail', [H(0.99, -0.08), H(0.72, -0.22), H(0.45, -0.34), H(0.2, -0.42)], 'ink', 1.1, { smooth: 1 });
      // のどの畝：あごの下から胸びれの後ろまで、前後に走る線
      for (let k = 0; k < 6; k++) {
        const f = 0.93 - k * 0.075;
        const pts = [];
        for (let t = 0.6 + k * 0.012; t <= 1.0001; t += 0.05) { const sp = s(Math.min(1, t)); pts.push(add(sp.p, mul(sp.n, -sp.v * f))); }
        pts.push(H(0.25 + k * 0.08, -f * 0.98), H(0.6 + k * 0.04, -f * 0.75));
        m.line('headDetail', pts, 'bellyLine', 0.6, { smooth: 1 });
      }
    } else {
      m.line('headDetail', [H(0.9, -0.35), H(0.55, -0.45)], 'ink', 1);
      // えらあな5本（胸びれの前）
      for (let i = 0; i < 5; i++) {
        const sp = s(0.93 - i * 0.022);
        m.line('bodyDetail', [add(sp.p, mul(sp.n, sp.d * 0.25)), add(add(sp.p, mul(sp.n, -sp.v * 0.45)), [-headLen * 0.03, 0])], 'ink', 0.8);
      }
    }
    // ひれ：base の前後の幅・高さ・後ろへの傾き。後ろの縁は少しくぼむ
    const fin = (t, hgt, sweep, upward, wide) => {
      const sp = s(t);
      const base = add(sp.p, mul(sp.n, upward ? sp.d * 0.85 : -sp.v * 0.85));
      const nb = upward ? sp.n : mul(sp.n, -1);
      const w0 = hgt * (wide || 0.75);
      const tip = add(add(base, mul(nb, hgt)), [-sweep * hgt, 0]);
      const rear = add(base, [-w0 * 0.55, 0]);
      const notch = add(lerp2(tip, rear, 0.5), [w0 * 0.12, 0]);
      return [add(base, [w0 * 0.6, 0]), add(lerp2(add(base, [w0 * 0.6, 0]), tip, 0.55), mul(nb, hgt * 0.06)), [tip[0], tip[1], 1], notch, [rear[0], rear[1], 1]];
    };
    let pec;
    if (whale) {
      // 背びれ（小さく、体の後ろ3分の1）・長い胸びれ
      m.shape('ridge', fin(0.32, hmax * (c.ridge === 'fin' ? 0.45 : 0.18), 0.8, true), 'skin');
      const sp = s(0.8);
      const base = add(sp.p, mul(sp.n, -sp.v * 0.45));
      pec = [add(base, [0.12, 0]), add(base, [-0.25, -hmax * 0.8]), [base[0] - 0.4, base[1] - hmax * 1.05, 1], add(base, [-0.05, -hmax * 0.1])];
      m.shape('near', pec, 'skin', { tex: true });
      // 胸びれの骨：上腕・前腕と、長い指
      const sh = add(base, [0.04, hmax * 0.05]);
      const elb = add(base, [-0.08, -hmax * 0.22]);
      const wr = add(base, [-0.15, -hmax * 0.42]);
      m.bone(sh, elb, hmax * 0.07); m.bone(elb, wr, hmax * 0.06);
      [[-0.36, -0.98], [-0.3, -0.82], [-0.22, -0.62]].forEach(([dx, dy]) => m.bone(wr, add(base, [dx, hmax * dy]), hmax * 0.025, { thin: true }));
    } else {
      // 鮫：第1背びれ（体の前寄り・高い）、第2背びれ（小さい）、胸びれ（大きく後ろへ）、腹びれ、臀びれ
      m.shape('ridge', fin(0.6, hmax * 0.85, 0.75, true, 0.85), 'skin');
      m.shape('ridge', fin(0.27, hmax * 0.28, 0.6, true), 'skin');
      pec = fin(0.76, hmax * 0.75, 1.05, false, 0.7);
      m.shape('near', pec, 'skin', { tex: true });
      m.shape('far', fin(0.4, hmax * 0.32, 0.7, false), 'far');
      m.shape('near', fin(0.41, hmax * 0.3, 0.7, false), 'skin');
      m.shape('near', fin(0.22, hmax * 0.24, 0.6, false), 'skin');
    }
    // 尾びれ
    const tp = spine[0].p;
    if (fluke) {
      // 水平の尾びれを真横から：付け根は厚く、後ろへ薄くのびる板（先は後ろへ反る）
      const Lt = Lf * (whale ? 0.15 : 0.13);
      const th0 = hmax * 0.11;
      m.shape('body', [add(tp, [0.08, th0 * 1.1]), add(tp, [-Lt * 0.35, th0 * 0.9]), add(tp, [-Lt * 0.8, th0 * 0.45]), [tp[0] - Lt, tp[1] + th0 * 0.25, 1],
        add(tp, [-Lt * 0.85, -th0 * 0.1]), add(tp, [-Lt * 0.4, -th0 * 0.55]), add(tp, [0.08, -th0 * 1.1])], 'skin', { smooth: 0.7 });
      // 向こう側の尾びれの先が、少し下にのぞく
      m.shape('far', [add(tp, [-Lt * 0.3, -th0 * 0.3]), add(tp, [-Lt * 0.75, -th0 * 0.9]), [tp[0] - Lt * 0.95, tp[1] - th0 * 1.25, 1], add(tp, [-Lt * 0.6, -th0 * 0.2])], 'far', { smooth: 0.7 });
    } else if (!whale) {
      // 異尾：上の葉が長く（背骨が入る）、下の葉は短い。上の葉の先の下に小さな切れ込み
      const up0 = add(tp, [-Lf * 0.17, hmax * 1.0]);
      m.shape('body', [add(tp, [0.18, hmax * 0.08]), add(tp, [-Lf * 0.06, hmax * 0.45]), [up0[0], up0[1], 1], add(up0, [Lf * 0.012, -hmax * 0.12]), add(up0, [-Lf * 0.008, -hmax * 0.2]),
        add(tp, [-Lf * 0.07, hmax * 0.05]), [tp[0] - Lf * 0.1, tp[1] - hmax * 0.55, 1], add(tp, [-Lf * 0.02, -hmax * 0.18]), add(tp, [0.18, -hmax * 0.08])], 'skin', { smooth: 0.6 });
      // 上の葉の中の背骨（軟骨）
      for (let i = 1; i <= 6; i++) {
        const q0 = lerp2(tp, up0, (i - 0.5) / 7); const q1 = lerp2(tp, up0, (i + 0.1) / 7);
        m.bone(q0, q1, hmax * 0.035 * (1 - i * 0.09), { plain: true });
      }
    } else {
      m.shape('body', [add(tp, [0.2, 0.06]), add(tp, [-0.2, hmax * 0.6]), [tp[0] - 0.5, tp[1] + hmax * 1.3, 1], add(tp, [-0.22, 0]), [tp[0] - 0.45, tp[1] - hmax * 1.05, 1], add(tp, [-0.15, -hmax * 0.45]), add(tp, [0.2, -0.06])], 'skin', { smooth: 0.6 });
    }
    // 骨：頭骨・あご・背骨・肋骨
    if (whale) {
      // 鯨の頭骨：長く弓なりの上あご（吻）と後ろの脳頭蓋、大きく反った下あご
      m.boneShape([[B[0] - 0.04, B[1] + hd * 0.55], H(0.18, 0.72), H(0.32, 0.55), H(0.6, 0.3), [B[0] + headLen * 0.97, B[1] - hv * 0.05, 1], H(0.6, -0.12), H(0.25, -0.2), [B[0] - 0.04, B[1] - hv * 0.25]], { smooth: 0.6, holes: [{ c: add(eye, [0, hv * 0.12]), rx: headLen * 0.05, ry: headLen * 0.04, rot: 0 }] });
      m.boneShape([H(0.02, -0.32), H(0.5, -0.52), [B[0] + headLen * 0.96, B[1] - hv * 0.16, 1], H(0.5, -0.4), H(0.05, -0.25)], { smooth: 0.6 });
    } else {
      // 鮫の軟骨の頭（神経頭蓋）と上下のあご
      m.boneShape([[B[0] - 0.02, B[1] + hd * 0.5], H(0.45, 0.5), [B[0] + headLen * 0.95, B[1] + hd * 0.08, 1], H(0.6, -0.05), [B[0] - 0.02, B[1] - hv * 0.05]], { smooth: 0.6, holes: [{ c: eye, rx: headLen * 0.06, ry: headLen * 0.05, rot: 0 }] });
      m.boneShape([H(0.1, -0.15), H(0.62, -0.32), [B[0] + headLen * 0.8, B[1] - hv * 0.38, 1], H(0.5, -0.52), H(0.08, -0.4)], { smooth: 0.6 });
    }
    m.measure = 'x';
    // 鯨は胸のあたりだけ肋骨、尾には血道弓。鮫は肋骨がほとんどない
    skeletonForSpine(m, spine, c, whale
      ? { iH: Math.round(spine.length * 0.62), iS: spine.length - 6, ribs: true, noScapula: true, noPelvis: true }
      : { iH: Math.round(spine.length * 0.35), iS: spine.length - 2, ribs: false, noScapula: true, noPelvis: true, fish: true });
    if (!whale) m.bones.push({ t: 'fin', pts: pec });
  }

  /** 甲虫と蜘蛛：体は脚で持ち上げ、脚は付け根から上へ「膝」を立てて、外へ折れて地面に届く */
  function buildInsect(m, c, spider) {
    const bulk = 0.7 + c.bulk * 0.8;
    const reach = 0.75 + c.legs * 0.8;
    m.unit = 0.22;
    // 体の高さ（腹の下と地面のあいだ）
    const lift = reach * (spider ? 0.3 : 0.2);
    const ell = (cx, cy, rx, ry, rot, n) => {
      const pts = [];
      const N = n || 30;
      for (let k = 0; k < N; k++) {
        const t = k / N * Math.PI * 2;
        const x = Math.cos(t) * rx; const y = Math.sin(t) * ry;
        const cs = Math.cos(rot * D2R); const sn = Math.sin(rot * D2R);
        pts.push([cx + x * cs - y * sn, cy + x * sn + y * cs]);
      }
      return pts;
    };
    let parts;
    if (spider) {
      const ar = 0.46 * bulk; const ary = 0.38 * bulk;
      const cr = 0.27; const cry = 0.2;
      parts = {
        abd: { c: [-0.38 - ar * 0.6, lift + ary * 1.05], rx: ar, ry: ary, rot: 12 },
        ceph: { c: [0.1, lift + cry * 1.1], rx: cr, ry: cry, rot: -4 },
      };
    } else {
      // 甲虫：上翅（さや翅）が腹と中胸・後胸をおおい、その前に広い前胸の背板、頭は前胸の下に半分もぐる（蟻のようなくびれはない）
      const ar = 0.5 * bulk; const ary = 0.29 * bulk;
      parts = {
        abd: { c: [-0.3, lift + ary * 0.92], rx: ar, ry: ary, rot: 3 },
        thor: { c: [0.27, lift + ary * 0.62], rx: 0.2 * Math.sqrt(bulk), ry: 0.17 * Math.sqrt(bulk), rot: -8 },
        head: { c: [0.5, lift + ary * 0.42], rx: 0.13, ry: 0.105, rot: -16 },
      };
    }
    const root = spider ? parts.ceph : parts.thor;
    // 脚：付け根 → 膝（高く）→ すね → 足先。手前の脚と奥の脚で少しずらす
    const legSpec = spider
      ? [[-0.16, 1.05, -1, 0.72], [-0.06, 0.9, -1, 0.52], [0.05, 0.92, 1, 0.5], [0.15, 1.12, 1, 0.75]]
      : [[-0.1, 0.85, -1, 0.62], [-0.02, 0.72, -1, 0.16], [0.04, 0.78, 1, 0.42]];
    const mkLeg = (spec, far) => {
      const [dx, L0, side, out] = spec;
      const L = reach * L0;
      const r0 = add(root.c, [dx * (spider ? 1.2 : 1), -root.ry * 0.45]);
      const footX = r0[0] + side * L * out * (far ? 0.82 : 1);
      const kneeH = r0[1] + L * (spider ? 0.34 : 0.2);
      const knee = [r0[0] + side * L * out * 0.38 * (far ? 0.85 : 1), kneeH];
      const ank = [footX - side * L * 0.06, L * (spider ? 0.1 : 0.06)];
      const foot = [footX, 0];
      const off = far ? [0.03, 0.025] : [0, 0];
      const ch = [r0, knee, ank, foot].map((q) => add(q, off));
      const w = (spider ? 0.06 : 0.055) * bulk;
      const ws = [w * 1.1, w * 0.95, w * 0.65, w * 0.3];
      const layer = far ? 'far' : 'near';
      m.shape(layer, limbOutline(ch, ws), far ? 'far' : 'skin', { tex: !far, smooth: 0.6 });
      // 節の印
      [knee, ank].forEach((q) => m.circle(far ? 'farDetail' : 'nearDetail', add(q, off), w * 0.32, far ? 'far' : 'skinDark'));
      if (!spider) {
        // 足先のつめ
        const tp = add(foot, off);
        m.line(far ? 'farDetail' : 'nearDetail', [tp, add(tp, [side * w * 1.2, w * 0.3])], far ? 'farLine' : 'ink', 0.8);
      }
      m.bones.push({ t: 'shellLimb', pts: limbOutline(ch, ws), far });
      m.limbVol += Math.PI * (w / 2) * (w / 2) * L;
    };
    // 甲虫の脚：前脚は前胸から前へ、中脚と後脚は上翅の付け根の下（中胸・後胸）から横と後ろへ。
    // 腿節は外へ張り出してやや上がり、脛節で地面へ、跗節（いくつもの小さな節とつめ）は地面に沿う
    const beetleLeg = (rootX, footX, L, far) => {
      const off = far ? [0.035, 0.03] : [0, 0];
      const r0 = add([rootX, lift + 0.03], off);
      const side = footX >= rootX ? 1 : -1;
      const tars = L * 0.26;
      const ank = add([footX - side * tars * 0.85, L * 0.07], off);
      const knee = add([lerp(rootX, ank[0], 0.5) + side * L * 0.06, lift + L * 0.2], off);
      const ch = [r0, knee, ank];
      const w = 0.05 * bulk;
      const ws = [w * 1.25, w * 1.05, w * 0.6];
      const layer = far ? 'far' : 'near';
      m.shape(layer, limbOutline(ch, ws), far ? 'far' : 'skin', { tex: !far, smooth: 0.5 });
      // 脛節の外側のとげ
      for (let k = 1; k <= 2; k++) {
        const q = lerp2(knee, ank, k / 3);
        const nr = perp(norm(sub(ank, knee)));
        m.line(far ? 'farDetail' : 'nearDetail', [add(q, mul(nr, -side * w * 0.3)), add(add(q, mul(nr, -side * w * 0.75)), mul(norm(sub(ank, knee)), w * 0.2))], far ? 'farLine' : 'ink', 0.6);
      }
      // 跗節：小さな節が並び、先に2本のつめ
      const tp = add([footX, 0.012], off);
      const segs = 4;
      for (let k = 0; k < segs; k++) {
        const a = lerp2(ank, tp, k / segs); const b2 = lerp2(ank, tp, (k + 0.92) / segs);
        m.shape(far ? 'farDetail' : 'nearDetail', limbOutline([a, b2], [w * (0.5 - k * 0.05), w * (0.42 - k * 0.05)]), far ? 'far' : 'skin', { smooth: 0.8 });
      }
      m.line(far ? 'farDetail' : 'nearDetail', [tp, add(tp, [side * w * 0.6, -w * 0.25])], far ? 'farLine' : 'ink', 0.8);
      m.line(far ? 'farDetail' : 'nearDetail', [tp, add(tp, [side * w * 0.55, w * 0.1])], far ? 'farLine' : 'ink', 0.8);
      m.circle(far ? 'farDetail' : 'nearDetail', knee, w * 0.32, far ? 'far' : 'skinDark');
      m.bones.push({ t: 'shellLimb', pts: limbOutline(ch, ws), far });
      m.limbVol += Math.PI * (w / 2) * (w / 2) * L * 1.2;
    };
    const beetleLegs = (far) => {
      const th0 = parts.thor;
      const L = reach * 0.78;
      beetleLeg(th0.c[0] - th0.rx * 0.1, th0.c[0] + L * 0.62 * (far ? 0.85 : 1), L * 0.85, far); // 前脚
      beetleLeg(0.04, -L * 0.05 * (far ? 0.6 : 1) + (far ? 0.06 : 0), L * 0.9, far); // 中脚
      beetleLeg(-0.1, -0.1 - L * 0.62 * (far ? 0.85 : 1), L, far); // 後脚
    };
    if (spider) legSpec.forEach((sp) => mkLeg(sp, true));
    else beetleLegs(true);
    // 体
    const put = (P, layer, fill) => {
      const pts = ell(P.c[0], P.c[1], P.rx, P.ry, P.rot || 0);
      m.shape(layer || 'body', pts, fill || 'skin', { tex: true });
      m.bones.push({ t: 'shell', pts });
      m.extraVol += 4 / 3 * Math.PI * P.rx * P.ry * Math.min(P.rx, P.ry);
      return pts;
    };
    if (spider) {
      // 腹（後ろ）と頭胸（前）を細いくびれでつなぐ
      const ab = parts.abd; const ce = parts.ceph;
      m.shape('body', limbOutline([add(ab.c, [ab.rx * 0.8, -ab.ry * 0.2]), add(ce.c, [-ce.rx * 0.7, 0])], [0.1, 0.12]), 'skin');
      put(ab);
      put(ce);
      // 腹の模様（砂時計／縞）と、毛の線
      m.shape('bodyDetail', ell(ab.c[0] + ab.rx * 0.1, ab.c[1] + ab.ry * 0.35, ab.rx * 0.45, ab.ry * 0.16, 10), 'belly', { smooth: 1 });
      for (let k = -2; k <= 2; k++) m.line('bodyDetail', [add(ab.c, [k * ab.rx * 0.28, ab.ry * 0.6]), add(ab.c, [k * ab.rx * 0.32, -ab.ry * 0.2])], 'farLine', 0.5);
      // 目（前に並ぶ）・牙（鋏角）・触肢
      for (let k = 0; k < 4; k++) m.circle('headDetail', add(ce.c, [ce.rx * (0.55 + (k % 2) * 0.22), ce.ry * (0.35 + Math.floor(k / 2) * 0.22)]), 0.016 + (k === 1 ? 0.006 : 0), 'pupil');
      const f0 = add(ce.c, [ce.rx * 0.85, -ce.ry * 0.25]);
      m.shape('headDetail', [add(f0, [-0.02, 0.03]), add(f0, [0.06, 0.0]), [f0[0] + 0.05, f0[1] - 0.09, 1], add(f0, [-0.01, -0.04])], 'claw');
      const pp = [add(ce.c, [ce.rx * 0.8, -ce.ry * 0.1]), add(ce.c, [ce.rx * 1.3, ce.ry * 0.5]), add(ce.c, [ce.rx * 1.6, -ce.ry * 0.3])];
      m.shape('near', limbOutline(pp, [0.05, 0.04, 0.025]), 'skin', { smooth: 0.6 });
    } else {
      const ab = parts.abd; const th0 = parts.thor; const hd = parts.head;
      put(hd);
      put(ab);
      put(th0);
      // 前胸と上翅の境（小さな段）
      m.line('bodyDetail', [add(th0.c, [-th0.rx * 0.92, th0.ry * 0.55]), add(th0.c, [-th0.rx * 1.0, -th0.ry * 0.2])], 'ink', 0.8, { smooth: 1 });
      // 翅（さや翅）の合わせ目と、横すじ
      m.line('bodyDetail', [add(ab.c, [-ab.rx * 0.95, ab.ry * 0.05]), add(ab.c, [0, ab.ry * 0.32]), add(ab.c, [ab.rx * 0.95, ab.ry * 0.12])], 'ink', 1, { smooth: 1 });
      for (let k = 1; k <= 3; k++) m.line('bodyDetail', [add(ab.c, [-ab.rx * (0.85 - k * 0.18), ab.ry * (0.1 + k * 0.17)]), add(ab.c, [ab.rx * (0.8 - k * 0.1), ab.ry * (0.2 + k * 0.13)])], 'farLine', 0.5, { smooth: 1 });
      // つやの光
      m.shape('bodyDetail', ell(ab.c[0] + ab.rx * 0.1, ab.c[1] + ab.ry * 0.62, ab.rx * 0.5, ab.ry * 0.12, 4), 'glint', { smooth: 1, noStroke: true, alpha: true });
      // 触角・大あご・目
      // 触角：目の前から出る短い糸状の節と、先のこん棒（数枚の板）。頭の長さの1.5倍ほど
      {
        const a0 = add(hd.c, [hd.rx * 0.75, hd.ry * 0.15]);
        const dirA = c.horns === 'none' ? norm([1, 0.55]) : norm([0.6, -0.5]);
        const segN = 7;
        const segL = hd.rx * 0.2;
        let q = a0;
        for (let k = 0; k < segN; k++) {
          const nq = add(q, mul(norm(add(dirA, [0, k === 0 ? 0.6 : -0.04 * k])), segL));
          m.line('headDetail', [q, nq], 'ink', 1.1);
          q = nq;
        }
        for (let k = 0; k < 3; k++) m.shape('headDetail', ell(q[0] + dirA[0] * hd.rx * 0.07 * k, q[1] + dirA[1] * hd.rx * 0.07 * k, hd.rx * 0.07, hd.rx * 0.16, ang(dirA) + 90, 12), 'skinDark', { smooth: 1 });
      }
      // 大あご：前へ突き出て、先が下へ曲がる鎌の形
      m.shape('headDetail', [add(hd.c, [hd.rx * 0.78, -hd.ry * 0.22]), add(hd.c, [hd.rx * 1.45, -hd.ry * 0.28]), add(hd.c, [hd.rx * 1.78, -hd.ry * 0.5]), [hd.c[0] + hd.rx * 1.82, hd.c[1] - hd.ry * 0.85, 1], add(hd.c, [hd.rx * 1.5, -hd.ry * 0.62]), add(hd.c, [hd.rx * 0.88, -hd.ry * 0.72])], 'claw', { smooth: 0.6 });
      if (c.horns !== 'none') {
        // カブトムシのような、頭の先から反り上がる角（体と同じつやのある色）
        const hb = add(hd.c, [hd.rx * 0.55, hd.ry * 0.1]);
        const hc = crSample([hb, add(hb, [hd.rx * 1.0, hd.ry * 0.35]), add(hb, [hd.rx * 1.7, hd.ry * 1.5]), add(hb, [hd.rx * 1.85, hd.ry * 3.0])], 5).pts;
        const hw = hc.map((_, i) => hd.ry * 1.25 * Math.pow(1 - i / (hc.length - 1), 0.8) + 0.004);
        m.shape('headDetail', limbOutline(hc, hw), 'skin', { smooth: 1 });
        // 角の先の小さな二股
        const tp = hc[hc.length - 1];
        m.shape('headDetail', [add(tp, [-hd.rx * 0.2, -hd.ry * 0.3]), [tp[0] - hd.rx * 0.45, tp[1] + hd.ry * 0.25, 1], add(tp, [0, 0])], 'skin', { smooth: 0.5 });
      }
      m.circle('headDetail', add(hd.c, [hd.rx * 0.4, hd.ry * 0.25]), 0.02, 'pupil');
      m.circle('headDetail', add(hd.c, [hd.rx * 0.45, hd.ry * 0.32]), 0.006, 'glint');
    }
    if (spider) legSpec.forEach((sp) => mkLeg(sp, false));
    else beetleLegs(false);
    m.measure = 'x';
    m.noSkeleton = true;
  }

  function buildBlob(m, c) {
    const bulk = 0.7 + c.bulk * 0.8;
    const w = 1; const hgt = 0.62 * bulk;
    const pts = [];
    // しずく形：上は丸く、下は地面に広がる（すそ野がなめらかに）
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const a = Math.PI * t;
      const x = -Math.cos(a) * w * 0.5 * (1 + 0.06 * Math.sin(a * 3));
      let y = Math.pow(Math.sin(a), 0.8) * hgt * (1 - 0.12 * (t - 0.5));
      // すそ：端で少し外へ流れる
      const edge = Math.pow(Math.abs(Math.cos(a)), 6);
      pts.push([x * (1 + edge * 0.06), y * (1 - edge * 0.5)]);
    }
    pts.push([w * 0.52, 0.0, 1], [-w * 0.52, 0.0, 1]);
    m.unit = 0.3;
    m.shape('body', pts, 'jelly');
    m.shape('bodyDetail', [[-0.28, hgt * 0.62], [-0.12, hgt * 0.86], [0.02, hgt * 0.9], [-0.14, hgt * 0.72]], 'glint', { smooth: 1, noStroke: true });
    m.circle('headDetail', [0.12, hgt * 0.5], 0.05, 'pupil');
    m.circle('headDetail', [0.3, hgt * 0.48], 0.05, 'pupil');
    m.line('headDetail', [[0.15, hgt * 0.32], [0.22, hgt * 0.28], [0.29, hgt * 0.32]], 'pupil', 1.2);
    m.bones.push({ t: 'core', c: [0.0, hgt * 0.4], r: 0.12 * bulk });
    m.extraVol += 2 / 3 * Math.PI * 0.5 * 0.5 * hgt;
    m.measure = 'x';
    m.noSkeleton = true;
  }

  /** 背骨・肋骨・肩甲骨・骨盤 */
  function skeletonForSpine(m, spine, c, o) {
    const n = spine.length;
    const total = spine.reduce((acc, s, i) => acc + (i ? len(sub(s.p, spine[i - 1].p)) : 0), 0);
    // 椎骨：太さに合わせた大きさで並べる
    let acc = 0;
    let next = 0;
    for (let i = 1; i < n; i++) {
      acc += len(sub(spine[i].p, spine[i - 1].p));
      if (acc < next) continue;
      const s = spine[i];
      const thick = s.d + s.v;
      const size = clamp(thick * 0.16, total * 0.002, 0.05);
      next = acc + size * 1.35;
      const t = norm(sub(spine[Math.min(n - 1, i + 1)].p, spine[Math.max(0, i - 1)].p));
      const c0 = s.p;
      const a = add(c0, mul(t, -size * 0.55));
      const b = add(c0, mul(t, size * 0.55));
      const dd = Math.min(s.d, 0.16);
      m.bones.push({ t: 'vert', a, b, w: size * 0.75, n: s.n, spineH: (i > o.iH * 0.85 && i <= o.iS + 2) ? dd * 0.55 : dd * 0.35, chevron: i < o.iH && !o.fish && !o.noChevron ? Math.min(s.v, 0.16) * 0.4 : 0, fish: o.fish });
    }
    // 肋骨
    if (o.ribs) {
      const from = o.ribsAll ? Math.round(n * 0.12) : o.iH;
      const to = o.ribsAll ? n - 4 : o.iS;
      const cnt = o.ribsAll ? Math.round((to - from) / 2) : Math.max(6, Math.round((to - from) / 3));
      for (let k = 0; k <= cnt; k++) {
        const i = Math.round(lerp(from + (to - from) * 0.12, to, k / cnt));
        const s = spine[Math.min(n - 1, Math.max(0, i))];
        const reach = s.v * (o.ribsAll ? 0.85 : o.fish ? 0.8 : lerp(0.55, 0.92, Math.sin(Math.PI * clamp(k / cnt, 0.1, 0.9))));
        const t = norm(sub(spine[Math.min(n - 1, i + 1)].p, s.p));
        const p0 = s.p;
        const p2 = add(add(p0, mul(s.n, -reach)), mul(t, -reach * (o.upright ? -0.3 : 0.35)));
        const p1 = add(lerp2(p0, p2, 0.5), mul(t, reach * 0.22));
        m.bones.push({ t: 'rib', pts: [p0, p1, p2], w: clamp(s.v * 0.05, 0.004, 0.03) });
      }
    }
    // 肩甲骨・骨盤
    if (o.shR && !o.noScapula) {
      const s = spine[Math.min(n - 1, o.iS)];
      const t = norm(sub(spine[Math.min(n - 1, o.iS + 1)].p, s.p));
      const sd = Math.min(s.d, 0.14);
      const top = add(add(s.p, mul(s.n, sd * 0.35)), mul(t, -sd * 0.9));
      const r = o.shR;
      m.boneShape([add(r, mul(t, 0.025)), add(top, mul(t, sd * 0.4)), add(top, mul(t, -sd * 0.4)), add(r, mul(t, -0.03))], { smooth: 0.6 });
    }
    if (o.hipR && !o.noPelvis) {
      const s = spine[Math.max(0, Math.min(n - 1, o.iH))];
      const t = norm(sub(spine[Math.min(n - 1, o.iH + 1)].p, s.p));
      const r = o.hipR;
      const pd = Math.min(s.d, 0.14); const pv = Math.min(s.v, 0.26);
      const il1 = add(add(s.p, mul(t, pd * 1.1)), mul(s.n, pd * 0.2));
      const il2 = add(add(s.p, mul(t, -pd * 0.7)), mul(s.n, pd * 0.25));
      m.boneShape([il1, il2, add(r, mul(t, -0.04)), add(add(r, mul(s.n, -pv * 0.3)), mul(t, -pv * 0.35)), add(r, mul(s.n, -0.02)), add(add(r, mul(s.n, -pv * 0.25)), mul(t, pv * 0.3)), add(r, mul(t, 0.04))], { smooth: 0.5, holes: [{ c: r, rx: 0.022, ry: 0.022, rot: 0 }] });
    }
  }

  /**
   * 図の設定から、体の形（モデルの座標）を作る。
   * 形は resolve した設定だけで決まるので、同じ設定なら前に作った形をそのまま返す
   * （人物や生物を開くたび・大きさくらべのたびに、全部の生物の形を作り直さないように）。
   * 返す形は読むだけにすること（書き換えると、同じ設定の図すべてに効いてしまう）。
   */
  const BUILT = new Map();
  const BUILT_MAX = 48;
  function build(fig) {
    const c = resolve(fig);
    const key = JSON.stringify(c);
    const hit = BUILT.get(key);
    if (hit) {
      BUILT.delete(key); // 最近使ったものを後ろへ（古いものから捨てる）
      BUILT.set(key, hit);
      return hit;
    }
    const m = buildModel(c);
    BUILT.set(key, m);
    if (BUILT.size > BUILT_MAX) BUILT.delete(BUILT.keys().next().value);
    return m;
  }
  function buildModel(c) {
    const m = new Model();
    m.c = c;
    if (c.plan === 'quad') buildQuad(m, c);
    else if (c.plan === 'biped') buildBiped(m, c);
    else if (c.plan === 'bird') buildBird(m, c);
    else if (c.plan === 'humanoid') buildHumanoid(m, c);
    else if (c.plan === 'serpent') buildSerpent(m, c);
    else if (c.plan === 'fish') buildFish(m, c);
    else if (c.plan === 'insect') buildInsect(m, c, false);
    else if (c.plan === 'spider') buildInsect(m, c, true);
    else buildBlob(m, c);
    // 範囲（翼は除いた体）と全体
    const bodyB = bounds(m.prims.filter((p) => !/^wing/.test(p.layer)));
    const allB = bounds(m.prims);
    m.bodyBox = bodyB;
    m.box = allB;
    // 全長の測り方
    let measured;
    if (m.measure === 'h') measured = m.topY || bodyB.y1;
    else if (m.measure === 'arc') {
      measured = m.spine.reduce((acc, s, i) => acc + (i ? len(sub(s.p, m.spine[i - 1].p)) : 0), 0) + (m.arcHead || 0);
    } else measured = bodyB.x1 - bodyB.x0;
    m.modelLength = measured;
    m.modelHeight = m.topY || bodyB.y1;
    m.volume = (m.bodyVol || 0) + m.limbVol + m.extraVol + (m.unit ? Math.PI / 6 * m.unit * m.unit * m.unit * 0.25 : 0);
    return m;
  }
  function bounds(prims) {
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    const P = (p, r) => { r = r || 0; x0 = Math.min(x0, p[0] - r); x1 = Math.max(x1, p[0] + r); y0 = Math.min(y0, p[1] - r); y1 = Math.max(y1, p[1] + r); };
    prims.forEach((p) => {
      if (p.t === 'path') p.pts.forEach((q) => P(q, p.width ? p.width / 2 : 0));
      else if (p.t === 'circle') P(p.c, p.r);
      else if (p.t === 'ellipse') P(p.c, Math.max(p.rx, p.ry));
    });
    if (!Number.isFinite(x0)) return { x0: 0, y0: 0, x1: 1, y1: 1 };
    return { x0, y0, x1, y1 };
  }

  // ───── 大きさ ─────
  const LENGTH_UNITS = [
    [/^(km|ｋｍ|キロメートル|キロ)/i, 1000], [/^(cm|ｃｍ|センチメートル|センチ)/i, 0.01], [/^(mm|ｍｍ|ミリメートル|ミリ)/i, 0.001],
    [/^(m|ｍ|メートル|米)/i, 1], [/^(ft|フィート)/i, 0.3048], [/^(尺)/, 0.303], [/^(丈)/, 3.03], [/^(寸)/, 0.0303], [/^(間)/, 1.818], [/^(里)/, 3927],
  ];
  // 数がないとき、たとえで大きさを決める
  const LIKE = [
    [/旅客機|飛行機|ジェット機|航空機/, 40], [/戦闘機/, 18], [/鯨|クジラ|くじら/, 25], [/象|ゾウ|ぞう/, 6.5], [/キリン|きりん|麒麟/, 5],
    [/バス|電車|列車/, 12], [/トラック/, 10], [/馬|うま|ウマ/, 2.4], [/牛|うし|ウシ/, 2.5], [/熊|クマ|くま/, 2.5], [/虎|トラ/, 3], [/犬|イヌ/, 1], [/猫|ネコ|ねこ/, 0.7],
    [/人間|人|ひと/, 1.7], [/子ども|子供/, 1.2], [/家|小屋/, 10], [/城/, 60], [/塔/, 30], [/山/, 600], [/島/, 1500], [/船/, 30], [/鳩|ハト|カラス|烏/, 0.4], [/鷲|ワシ|鷹|タカ/, 0.9],
    [/手のひら|てのひら|掌/, 0.18], [/指/, 0.07], [/りんご|林檎|リンゴ/, 0.08], [/豆|米粒/, 0.008],
  ];
  function toHalf(s) { return String(s).replace(/[０-９．]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)); }
  function parseNumber(s) {
    if (NS.WorldRules && NS.WorldRules.parseNum) return NS.WorldRules.parseNum(s);
    const t = toHalf(s).replace(/,/g, '');
    return /^\d+(\.\d+)?$/.test(t) ? parseFloat(t) : NaN;
  }
  /** 「40m」「約四十メートル」「30〜40m」「旅客機ほど」「象の2倍」などを m に。worldUnits：この世界の長さの単位 */
  function parseSize(text, worldUnits) {
    if (!text) return null;
    const s = toHalf(String(text)).replace(/,/g, '').trim();
    if (!s) return null;
    const NUM = '([0-9]+(?:\\.[0-9]+)?|[〇零一二三四五六七八九十百千万億]+)';
    const units = (worldUnits || []).filter((u) => u && u.kind === 'length' && u.name && u.amount > 0).sort((a, b) => b.name.length - a.name.length);
    const unitOf = (rest) => {
      for (const u of units) if (rest.startsWith(u.name)) return u.amount;
      for (const [re, k] of LENGTH_UNITS) if (re.test(rest)) return k;
      return null;
    };
    const re = new RegExp(NUM + '(?:\\s*[〜~～\\-ー－]\\s*' + NUM + ')?\\s*', 'g');
    let m;
    while ((m = re.exec(s))) {
      const a = parseNumber(m[1]);
      const b = m[2] ? parseNumber(m[2]) : NaN;
      const rest = s.slice(m.index + m[0].length);
      const k = unitOf(rest);
      if (k != null && Number.isFinite(a)) {
        const v = Number.isFinite(b) ? (a + b) / 2 : a;
        if (v > 0) return v * k;
      }
    }
    for (const [re2, v] of LIKE) {
      if (re2.test(s)) {
        let k = 1;
        const tm = s.match(/([0-9]+(?:\.[0-9]+)?|[一二三四五六七八九十]+)\s*(?:倍|台分|頭分|匹分|人分|機分|個分|隻分|つ分|本分|軒分|艘分)/);
        if (tm) { const n = parseNumber(tm[1]); if (Number.isFinite(n) && n > 0) k = n; }
        if (/半分/.test(s)) k = 0.5;
        return v * k;
      }
    }
    return null;
  }
  function parseWeight(text) {
    if (!text) return null;
    const s = toHalf(String(text)).replace(/,/g, '');
    const m = s.match(/([0-9]+(?:\.[0-9]+)?|[〇一二三四五六七八九十百千万億]+)\s*(t|トン|kg|キロ|g|グラム)/i);
    if (!m) return null;
    const v = parseNumber(m[1]);
    if (!Number.isFinite(v)) return null;
    const u = m[2].toLowerCase();
    return v * (u === 't' || u === 'トン' ? 1000 : u === 'g' || u === 'グラム' ? 0.001 : 1);
  }
  function fmtLen(m) {
    if (!(m > 0)) return '';
    if (m >= 1000) return (Math.round(m / 100) / 10) + 'km';
    if (m >= 10) return Math.round(m) + 'm';
    if (m >= 1) return (Math.round(m * 10) / 10) + 'm';
    if (m >= 0.01) return Math.round(m * 100) + 'cm';
    return (Math.round(m * 10000) / 10) + 'mm';
  }
  function fmtWeight(kg) {
    if (!(kg > 0)) return '';
    const nice = (v) => (v >= 100 ? Math.round(v / 10) * 10 : v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
    if (kg >= 1000) return nice(kg / 1000).toLocaleString('ja-JP') + 't';
    if (kg >= 1) return nice(kg) + 'kg';
    return nice(kg * 1000) + 'g';
  }

  /** 設定の項目から、図の大きさ（m）と各寸法を決める */
  function measure(fig, fields, worldUnits) {
    const m = build(fig);
    fields = fields || {};
    const L = parseSize(fields.length, worldUnits);
    const Hh = parseSize(fields.height, worldUnits);
    const W = parseSize(fields.wingspan, worldUnits);
    let k;
    let basis;
    if (L) { k = L / m.modelLength; basis = 'length'; } else if (Hh) { k = Hh / m.modelHeight; basis = 'height'; } else if (W && m.wingSpan) { k = W / m.wingSpan; basis = 'wingspan'; } else { k = PRESETS[m.c.preset].size / m.modelLength; basis = 'default'; }
    const density = m.c.plan === 'bird' ? 220 : m.c.wings !== 'none' ? 800 : m.c.plan === 'blob' ? 1050 : 1000;
    const weight = m.volume * k * k * k * density;
    return {
      model: m, k, basis,
      length: m.modelLength * k, height: m.modelHeight * k,
      wingspan: m.wingSpan ? m.wingSpan * k : 0, wingArea: m.wingArea ? m.wingArea * k * k : 0,
      weight, weightSet: parseWeight(fields.weight),
      lengthLabel: m.measure === 'h' ? '身長' : '全長',
    };
  }
  /*
   * 飛べるかの目安。体重と、翼の面積あたりの重さ（翼面荷重）を、実在の飛ぶ動物とくらべる。
   *   ・飛ぶ鳥の翼面荷重はおよそ 1〜20kg/m²、飛べる上限は 25kg/m² ほど（コブハクチョウ 8.9kg・0.68m² で約13kg/m²）
   *   ・いま生きている飛ぶ鳥でいちばん重いのはノガンのなかま（オスで約18〜20kg）。アホウドリ・コンドルは約12kg
   *   ・絶滅した巨大な鳥：ペラゴルニス・サンデルシ 約22〜40kg（翼開長 約6.4m）、
   *     アルゲンタヴィス 約70kg（翼開長 約7m、翼の面積 8.11m²＝約8.6kg/m²）。どちらも羽ばたくより風や上昇気流で滑空
   *   ・最大の翼竜ケツァルコアトルス 約200〜250kg（翼開長 10〜11m）。前脚で跳び上がって飛び立ったと考えられている
   * 参考：Alerstam ほか 2007（PLoS Biol）、Chatterjee ほか 2007（PNAS）、Ksepka 2014（PNAS）、
   *       Sato ほか 2009（PLoS ONE）、Witton・Habib 2010（PLoS ONE）
   */
  const FLY = { lightLoad: 12, maxLoad: 25, bird: 20, giantBird: 80, pterosaur: 250, goodLoad: 10 };

  /** 飛ぶことの数字：{ load（kg/m²）, weight, tier, needArea, needSpan }（翼がなければ null） */
  function flightInfo(ms) {
    if (!ms || !ms.wingArea) return null;
    const weight = ms.weightSet || ms.weight;
    const load = weight / ms.wingArea;
    const tier = load > FLY.maxLoad ? 'overload'
      : weight > FLY.pterosaur ? 'tooHeavy'
        : weight > FLY.giantBird ? 'pterosaur'
          : weight > FLY.bird ? 'giantBird'
            : load > FLY.lightLoad ? 'heavyBird' : 'easy';
    // 大きな鳥なみ（10kg/m²）の軽さにするのに要る翼（翼の形＝縦横の比はそのまま）
    const aspect = ms.wingspan > 0 ? ms.wingspan * ms.wingspan / ms.wingArea : 8;
    const needArea = weight / FLY.goodLoad;
    return { load, weight, tier, needArea, needSpan: Math.sqrt(aspect * needArea) };
  }

  /** 飛べるかの目安（体重と、翼の面積あたりの重さから） */
  function flightNote(ms) {
    const f = flightInfo(ms);
    if (!f) return ms && ms.model && ms.model.c && ms.model.c.fly ? '翼がないので、現実の生き物の飛び方では飛べません（魔力・風や雲を操る力など、浮く理由があると説得力が増します）' : '';
    const ld = `翼1m²あたり約${f.load >= 10 ? Math.round(f.load) : Math.round(f.load * 10) / 10}kg。`;
    const need = `大きな鳥くらいの軽さ（1m²あたり10kg）にするには、翼を広げた幅が約${fmtLen(f.needSpan)}（翼の面積 約${f.needArea >= 10 ? Math.round(f.needArea) : Math.round(f.needArea * 10) / 10}m²）ほど要ります`;
    switch (f.tier) {
      case 'easy': return ld + '翼の大きさに対して軽く、現実の生き物でも飛べそうです';
      case 'heavyBird': return ld + '翼の割に体が重め（コブハクチョウで1m²あたり約13kg）で、飛び立つには助走が要り、速く飛ぶ鳥になりそうです' + (f.weight > 10 ? '（いま飛ぶ鳥でいちばん重いノガンのなかまが約18〜20kg）' : '');
      case 'giantBird': return ld + '絶滅した巨大な鳥（ペラゴルニス 約22〜40kg、アルゲンタヴィス 約70kg）ほどの重さです。羽ばたき続けるのは難しく、風や上昇気流に乗って滑空する飛び方になりそうです' + (f.load > FLY.lightLoad ? '。' + need : '');
      case 'pterosaur': return ld + '最大の翼竜ケツァルコアトルス（約200〜250kg・翼を広げて10〜11m）ほどの重さです。ケツァルコアトルスのように、脚の力で跳び上がって飛び立ち、上昇気流で滑空する飛び方ならありえます' + (f.load > FLY.lightLoad ? '。' + need : '');
      case 'tooHeavy': return ld + '実在したどの飛ぶ動物（最大の翼竜で約250kg）より重く、自分の力だけで飛ぶのは難しそうです（魔力・浮く力などの理由があると説得力が増します）';
      default:
        if (f.weight > FLY.pterosaur) return ld + '翼に対して重すぎ（現実に飛ぶ生き物は1m²あたり25kgほどまで）、体も実在したどの飛ぶ動物（最大の翼竜で約250kg）より重いので、自分の力だけで飛ぶのは難しそうです（魔力・浮く力などの理由があると説得力が増します）';
        return ld + '翼に対して重すぎます（現実に飛ぶ生き物は1m²あたり25kgほどまで）。' + need + '（魔力・浮く力などの理由があってもよいでしょう）';
    }
  }

  // ───── 比べるもの（m 単位、左下が原点） ─────
  const COMPARE = {
    apple: { label: 'りんご', size: 0.08, w: 0.08, h: 0.085 },
    cat: { label: '猫', size: 0.7, w: 0.7, h: 0.3 },
    human: { label: '人', size: 1.7, w: 0.5, h: 1.7 },
    horse: { label: '馬', size: 2.4, w: 2.4, h: 2.3 },
    elephant: { label: '象', size: 6.5, w: 6.5, h: 3.4 },
    bus: { label: 'バス', size: 12, w: 12, h: 3.2 },
    whale: { label: 'シロナガスクジラ', size: 25, w: 25, h: 4.5 },
    tower: { label: '城の塔', size: 30, w: 9, h: 30 },
    airliner: { label: '旅客機', size: 40, w: 40, h: 12.5 },
    castle: { label: '城', size: 100, w: 100, h: 55 },
  };
  const COMPARE_LIST = [['auto', '自動で選ぶ'], ['none', 'なし'], ['apple', 'りんご'], ['cat', '猫'], ['horse', '馬'], ['elephant', '象'], ['bus', 'バス'], ['whale', '鯨'], ['tower', '城の塔'], ['airliner', '旅客機'], ['castle', '城']];
  function autoCompare(size) {
    let best = null;
    Object.keys(COMPARE).forEach((k) => {
      if (k === 'human') return;
      const d = Math.abs(Math.log(COMPARE[k].size / size));
      if (!best || d < best.d) best = { k, d };
    });
    // 人とほぼ同じ大きさなら、人だけで十分
    if (Math.abs(Math.log(size / 1.7)) < 0.45) return null;
    return best ? best.k : null;
  }
  function comparePrims(id) {
    const out = [];
    const S = (pts, smooth) => out.push({ t: 'path', pts, closed: true, smooth: smooth == null ? 1 : smooth });
    const R = (x, y, w, h0) => S([[x, y, 1], [x + w, y, 1], [x + w, y + h0, 1], [x, y + h0, 1]], 0);
    const C = (c, r) => out.push({ t: 'circle', c, r });
    if (id === 'human') {
      C([0.25, 1.58], 0.11);
      S([[0.07, 1.44], [0.43, 1.44], [0.47, 1.36, 1], [0.48, 0.86], [0.42, 0.86], [0.4, 1.2], [0.37, 0.9], [0.36, 0.0, 1], [0.27, 0.0, 1], [0.25, 0.8], [0.23, 0.0, 1], [0.14, 0.0, 1], [0.13, 0.9], [0.1, 1.2], [0.08, 0.86], [0.02, 0.86], [0.03, 1.36, 1]], 0.4);
    } else if (id === 'horse') {
      S([[0.0, 1.0], [0.25, 1.45], [0.6, 1.55], [1.4, 1.5], [1.7, 1.65], [1.95, 2.25], [2.15, 2.3], [2.4, 1.95], [2.3, 1.85], [2.05, 1.95], [1.85, 1.35], [1.8, 1.0], [1.85, 0, 1], [1.72, 0, 1], [1.62, 0.9], [0.62, 0.9], [0.5, 0, 1], [0.38, 0, 1], [0.38, 0.95], [0.18, 1.1]], 0.7);
    } else if (id === 'elephant') {
      S([[0.0, 1.2], [0.2, 2.4], [0.9, 3.0], [2.6, 3.25], [3.8, 3.4], [4.6, 3.1], [5.2, 2.6], [5.7, 2.0], [6.1, 1.0], [6.5, 0.6], [6.4, 0.5], [5.9, 0.9], [5.4, 1.5], [5.0, 1.6], [4.9, 0, 1], [4.2, 0, 1], [4.2, 1.2], [1.6, 1.2], [1.5, 0, 1], [0.8, 0, 1], [0.7, 1.3], [0.3, 1.5]], 0.7);
    } else if (id === 'bus') {
      S([[0, 0.35, 1], [12, 0.35, 1], [12, 3.0], [11.8, 3.2, 1], [0.2, 3.2, 1], [0, 3.0]], 0);
      C([2.3, 0.5], 0.5); C([9.6, 0.5], 0.5);
      out.push({ t: 'path', pts: [[0.6, 1.6, 1], [11.4, 1.6, 1], [11.4, 2.7, 1], [0.6, 2.7, 1]], closed: true, smooth: 0, hole: true });
    } else if (id === 'whale') {
      S([[0, 1.9], [0.6, 2.7], [0.0, 3.4, 1], [1.4, 2.3], [3.5, 2.6], [9, 3.6], [16, 4.3], [21, 4.4], [24, 3.8], [25, 2.4], [24.2, 1.2], [20, 0.4], [14, 0.0], [8, 0.4], [3.5, 1.5], [1.4, 1.9], [0.0, 0.6, 1], [0.6, 1.6]], 0.8);
    } else if (id === 'tower') {
      S([[0.5, 0, 1], [8.5, 0, 1], [8.0, 25, 1], [9.0, 25, 1], [9.0, 27.5, 1], [7.6, 27.5, 1], [7.6, 26.5, 1], [6.3, 26.5, 1], [6.3, 27.5, 1], [5.2, 27.5, 1], [5.2, 26.5, 1], [3.8, 26.5, 1], [3.8, 27.5, 1], [2.7, 27.5, 1], [2.7, 26.5, 1], [1.4, 26.5, 1], [1.4, 27.5, 1], [0.0, 27.5, 1], [0.0, 25, 1], [1.0, 25, 1]], 0);
      S([[1.5, 27.5, 1], [7.5, 27.5, 1], [4.5, 30, 1]], 0);
    } else if (id === 'airliner') {
      // 胴体・垂直尾翼・主翼・エンジン・脚
      S([[0, 3.6], [1.2, 4.6], [4, 5.4], [30, 5.5], [34.5, 6.1], [37.5, 12.5, 1], [39.5, 12.5, 1], [39.0, 6.4], [39.6, 5.6], [38.5, 4.6], [33, 3.0], [6, 2.0], [2.5, 2.1], [0.6, 2.7]], 0.5);
      S([[14, 3.0, 1], [22, 2.7, 1], [24.5, 2.4, 1], [15, 2.2, 1]], 0);
      S([[12.8, 2.6, 1], [16.6, 2.6, 1], [16.6, 1.3, 1], [12.8, 1.3, 1]], 0.3);
      R(4.6, 0, 0.35, 2.2); R(18, 0, 0.5, 2.3); C([4.8, 0.35], 0.35); C([18.25, 0.45], 0.45);
    } else if (id === 'castle') {
      R(0, 0, 100, 25);
      [[0, 12, 42], [30, 14, 50], [60, 12, 46], [88, 12, 42]].forEach(([x, w, hgt]) => { R(x, 0, w, hgt); S([[x - 1, hgt, 1], [x + w + 1, hgt, 1], [x + w / 2, hgt + w * 0.9, 1]], 0); });
      R(44, 0, 14, 32);
    } else if (id === 'cat') {
      S([[0.0, 0.2], [0.05, 0.26], [0.2, 0.28], [0.45, 0.27], [0.52, 0.3], [0.54, 0.37, 1], [0.58, 0.31], [0.63, 0.37, 1], [0.66, 0.29], [0.7, 0.22], [0.64, 0.18], [0.56, 0.15], [0.55, 0, 1], [0.5, 0, 1], [0.47, 0.14], [0.2, 0.14], [0.17, 0, 1], [0.12, 0, 1], [0.1, 0.17], [0.02, 0.24]], 0.7);
    } else if (id === 'apple') {
      S([[0.04, 0.0], [0.075, 0.015], [0.08, 0.05], [0.06, 0.075], [0.04, 0.07], [0.02, 0.075], [0.0, 0.05], [0.005, 0.015]], 1);
      S([[0.038, 0.07, 1], [0.042, 0.07, 1], [0.046, 0.085, 1], [0.042, 0.086, 1]], 0);
    }
    return out;
  }

  // ───── SVG に描く ─────
  function palette(c, view) {
    const base = c.color;
    const dark = mix(base, '#000000', 0.42);
    const pal = {
      skin: base, skinLight: mix(base, '#ffffff', 0.28), skinDark: mix(base, '#000000', 0.3),
      far: mix(base, '#000000', 0.38), farLine: mix(base, '#000000', 0.6),
      belly: c.belly, bellyLine: mix(c.belly, '#000000', 0.35),
      membrane: mix(base, c.belly, 0.25), membraneFar: mix(mix(base, c.belly, 0.25), '#000000', 0.35),
      feather: mix(base, '#ffffff', 0.08), featherDark: mix(base, '#000000', 0.15),
      horn: '#e8dcc0', hornFar: '#a89b80', claw: '#2a2420', tooth: '#f5efe0', hoof: '#2d2724',
      eye: c.plan === 'quad' && c.head !== 'reptile' ? '#3a2a1a' : '#e3b23c', pupil: '#120d0a', glint: '#ffffff', tongue: '#a8323a',
      mane: mix(base, '#000000', 0.35), maneLight: mix(base, '#000000', 0.18), beak: '#d9b24c', cloth: '#6b5640', tiger: '#d9a53a', jelly: base,
      ink: mix(base, '#000000', 0.62), line: dark,
    };
    if (c.head === 'eastern') { pal.mane = mix(c.belly, '#000000', 0.15); pal.horn = '#efe3c2'; }
    if (c.preset === 'lion') { pal.mane = mix(base, '#3a2010', 0.55); pal.maneLight = mix(base, '#5a3418', 0.32); }
    if (c.preset === 'pegasus') { pal.mane = '#d8cfbd'; pal.hoof = '#7a6a58'; pal.horn = '#f0d890'; pal.eye = '#2a2a3a'; }
    return pal;
  }

  const FONT = "'Hiragino Mincho ProN','Yu Mincho','YuMincho','Noto Serif JP','IPAexMincho','IPAMincho',serif";
  const SANS = "'Hiragino Kaku Gothic ProN','Yu Gothic','Noto Sans JP','IPAexGothic',sans-serif";

  let renderCount = 0;
  /** 寸法の目盛りに使う切りのよい長さ */
  function niceStep(v) {
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const r = v / p;
    return (r < 1.5 ? 1 : r < 3.5 ? 2 : r < 7.5 ? 5 : 10) * p;
  }

  /**
   * 図を SVG の文字列で返す。
   * entry：{ name, fields, figure }。opts：{ width, height, view, compare, units（この世界の長さの単位）, title（false で名前を出さない）, dims（false で寸法なし） }
   */
  // ───── 作者が描いた絵 ─────
  const ART_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  /** 作者が貼った絵（使わない設定・絵がないときは null） */
  function artOf(entry, fig) {
    const a = entry && entry.art;
    if (!a || typeof a !== 'object' || typeof a.src !== 'string' || !ART_RE.test(a.src)) return null;
    if ((fig || figureOf(entry)).source === 'model') return null;
    const w = Number.isFinite(+a.w) && +a.w > 0 ? +a.w : 1;
    const h = Number.isFinite(+a.h) && +a.h > 0 ? +a.h : 1;
    return { src: a.src, w, h, flip: !!a.flip, clear: !!a.clear, by: a.by === 'h' ? 'h' : 'len' };
  }
  /** 絵の大きさ（m）：全長は絵の横幅（身長なら絵の高さ）、高さは絵の高さとして測る */
  function measureArt(art, fig, fields, units) {
    fields = fields || {};
    const asp = art.w / art.h;
    const L = parseSize(fields.length, units);
    const Hh = parseSize(fields.height, units);
    const Wg = parseSize(fields.wingspan, units);
    let w;
    let basis;
    if (L) { w = art.by === 'h' ? L * asp : L; basis = 'length'; } else if (Hh) { w = Hh * asp; basis = 'height'; } else if (Wg) { w = Wg; basis = 'wingspan'; } else {
      const pr = PRESETS[fig && fig.preset] || PRESETS.dragon;
      w = art.by === 'h' ? pr.size * asp : pr.size; basis = 'default';
    }
    const h = w / asp;
    const box = { x0: 0, x1: w, y0: 0, y1: h };
    return {
      art: true, k: 1, basis, length: art.by === 'h' ? h : w, height: h, wingspan: 0, wingArea: 0, weight: 0,
      weightSet: parseWeight(fields.weight), lengthLabel: art.by === 'h' ? '身長' : '全長',
      model: { box, bodyBox: box, measure: art.by === 'h' ? 'h' : 'x', c: { preset: (fig && fig.preset) || 'dragon' } },
    };
  }
  /**
   * 絵の背景を透明にする（RGBA の画素の配列をその場で書き換える）。
   * 縁の色を背景の色とみなし、縁からつながる似た色の所だけを消す（目の白など、線で囲まれた所は残す）。
   * 線のまわりは少しずつ透かして、白いふちが残らないようにする。消した画素の数を返す
   */
  function cutBackground(d, w, h, tol) {
    const n = w * h;
    if (!n) return 0;
    const T = tol || 46;
    // 縁の画素から背景の色を決める（すでに透明な縁が多い絵は、そのまま）
    const border = [];
    for (let x = 0; x < w; x++) { border.push(x, (h - 1) * w + x); }
    for (let y = 1; y < h - 1; y++) { border.push(y * w, y * w + w - 1); }
    let clearCount = 0;
    const rs = []; const gs = []; const bs = [];
    border.forEach((i) => { if (d[i * 4 + 3] < 24) clearCount++; else { rs.push(d[i * 4]); gs.push(d[i * 4 + 1]); bs.push(d[i * 4 + 2]); } });
    if (clearCount > border.length * 0.5 || !rs.length) return 0;
    const med = (a) => { a.sort((x, y) => x - y); return a[a.length >> 1]; };
    const bg = [med(rs), med(gs), med(bs)];
    const dist = (i) => Math.max(Math.abs(d[i * 4] - bg[0]), Math.abs(d[i * 4 + 1] - bg[1]), Math.abs(d[i * 4 + 2] - bg[2]));
    const mark = new Uint8Array(n); // 1：背景
    const stack = [];
    border.forEach((i) => { if (!mark[i] && (d[i * 4 + 3] < 24 || dist(i) <= T)) { mark[i] = 1; stack.push(i); } });
    while (stack.length) {
      const i = stack.pop();
      const x = i % w;
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
      for (let j = 0; j < 4; j++) {
        const q = nb[j];
        if (q < 0 || q >= n || mark[q]) continue;
        if (d[q * 4 + 3] < 24 || dist(q) <= T) { mark[q] = 1; stack.push(q); }
      }
    }
    let removed = 0;
    for (let i = 0; i < n; i++) if (mark[i]) { d[i * 4 + 3] = 0; removed++; }
    // 背景に接する画素：背景の色に近いほど透かし、色から背景の混ざりを抜く
    for (let i = 0; i < n; i++) {
      if (mark[i]) continue;
      const x = i % w;
      if (!((x > 0 && mark[i - 1]) || (x < w - 1 && mark[i + 1]) || (i >= w && mark[i - w]) || (i + w < n && mark[i + w]))) continue;
      const dd = dist(i);
      if (dd >= T * 2.5) continue;
      const a = Math.max(0.2, Math.min(1, (dd - T * 0.5) / (T * 2)));
      for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.max(0, Math.min(255, Math.round((d[i * 4 + c] - bg[c] * (1 - a)) / a)));
      d[i * 4 + 3] = Math.round(d[i * 4 + 3] * a);
    }
    return removed;
  }
  /** 透明でない所を囲む枠 [x0, y0, x1, y1]（何もなければ null） */
  function alphaBox(d, w, h, min) {
    const lim = min == null ? 16 : min;
    let x0 = w; let y0 = h; let x1 = -1; let y1 = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > lim) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
      }
    }
    return x1 < 0 ? null : [x0, y0, x1 + 1, y1 + 1];
  }
  /** 図の書き込み（番号つきの印）。x・y は生き物を囲む枠の中の位置（0〜1） */
  function pinsOf(entry) {
    return ((entry && Array.isArray(entry.pins)) ? entry.pins : []).filter((q) => q && Number.isFinite(+q.x) && Number.isFinite(+q.y)).slice(0, 40);
  }

  /** 生き物の塗り（肌の濃淡・模様・半透明）の定義。topY・groundY は画面の上端と地面 */
  function skinDefs(uid, m, pal, topY, groundY, sc, k) {
    const out = [];
    const c = m.c;
    out.push(`<linearGradient id="${uid}skin" gradientUnits="userSpaceOnUse" x1="0" y1="${f1(topY)}" x2="0" y2="${f1(groundY)}"><stop offset="0" stop-color="${pal.skinLight}"/><stop offset="0.55" stop-color="${pal.skin}"/><stop offset="1" stop-color="${pal.skinDark}"/></linearGradient>`);
    const ps = clamp(sc * k * m.unit * 0.09, 3, 9);
    const texs = {
      scale: `<pattern id="${uid}tex" width="${f1(ps * 1.6)}" height="${f1(ps)}" patternUnits="userSpaceOnUse"><path d="M0 ${f1(ps)}Q${f1(ps * 0.8)} 0 ${f1(ps * 1.6)} ${f1(ps)}M${f1(-ps * 0.8)} ${f1(ps * 0.5)}Q0 ${f1(-ps * 0.5)} ${f1(ps * 0.8)} ${f1(ps * 0.5)}Q${f1(ps * 1.6)} ${f1(-ps * 0.5)} ${f1(ps * 2.4)} ${f1(ps * 0.5)}" fill="none" stroke="#000" stroke-opacity=".2" stroke-width=".7"/></pattern>`,
      fur: `<pattern id="${uid}tex" width="${f1(ps * 1.4)}" height="${f1(ps * 1.2)}" patternUnits="userSpaceOnUse"><path d="M${f1(ps * 0.2)} ${f1(ps * 0.9)}l${f1(ps * 0.35)} ${f1(-ps * 0.5)}M${f1(ps * 0.9)} ${f1(ps * 0.5)}l${f1(ps * 0.3)} ${f1(-ps * 0.4)}" stroke="#000" stroke-opacity=".16" stroke-width=".7" stroke-linecap="round"/></pattern>`,
      feather: `<pattern id="${uid}tex" width="${f1(ps * 2)}" height="${f1(ps * 1.4)}" patternUnits="userSpaceOnUse"><path d="M0 ${f1(ps * 0.7)}a${f1(ps)} ${f1(ps * 0.7)} 0 0 0 ${f1(ps * 2)} 0M${f1(-ps)} ${f1(ps * 1.4)}a${f1(ps)} ${f1(ps * 0.7)} 0 0 0 ${f1(ps * 2)} 0a${f1(ps)} ${f1(ps * 0.7)} 0 0 0 ${f1(ps * 2)} 0" fill="none" stroke="#000" stroke-opacity=".16" stroke-width=".7"/></pattern>`,
      shell: `<pattern id="${uid}tex" width="${f1(ps * 3)}" height="${f1(ps * 3)}" patternUnits="userSpaceOnUse"><circle cx="${f1(ps)}" cy="${f1(ps)}" r=".8" fill="#fff" fill-opacity=".18"/></pattern>`,
    };
    if (texs[c.skin]) out.push(texs[c.skin]);
    out.push(`<radialGradient id="${uid}jelly" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="${mix(c.color, '#ffffff', 0.55)}" stop-opacity=".95"/><stop offset="1" stop-color="${c.color}" stop-opacity=".85"/></radialGradient>`);
    return out.join('');
  }

  function render(entry, opts) {
    opts = opts || {};
    entry = entry || {};
    const fig = figureOf(entry);
    const W = Math.round(opts.width || 900);
    const Hh = Math.round(opts.height || 560);
    const art = artOf(entry, fig);
    const view = art ? 'figure' : ['figure', 'skeleton', 'xray'].includes(opts.view || fig.view) ? (opts.view || fig.view) : 'figure';
    const ms = art ? measureArt(art, fig, entry.fields || {}, opts.units) : measure(fig, entry.fields || {}, opts.units);
    const m = ms.model;
    const c = m.c;
    const k = ms.k; // モデル → m
    const pal = art ? null : palette(c, view);
    const dark = view !== 'figure';
    // 比べるもの
    const size = Math.max(ms.length, ms.height);
    const compareId = (opts.compare || fig.compare || 'auto');
    const cmp = compareId === 'none' ? null : compareId === 'auto' ? autoCompare(size) : (COMPARE[compareId] ? compareId : null);
    const showHuman = compareId !== 'none' && size > 0.25 && size < 2000 && cmp !== 'human';
    const bodyB = m.box;
    const cw = (bodyB.x1 - bodyB.x0) * k;
    const ch = Math.max(bodyB.y1 * k, 0.01);
    const items = [];
    const gap = Math.max(cw, cmp ? COMPARE[cmp].w : 0) * 0.08 + 0.02;
    let x = 0;
    if (cmp) { items.push({ id: cmp, x, w: COMPARE[cmp].w, h: COMPARE[cmp].h }); x += COMPARE[cmp].w + gap; }
    const creatureX = x - bodyB.x0 * k;
    x += cw;
    if (showHuman) { x += gap * 0.6; items.push({ id: 'human', x, w: 0.5, h: 1.7 }); x += 0.5; }
    const sceneW = x;
    const sceneH = Math.max(ch, ...items.map((it) => it.h));
    // 余白：上に題名、下に寸法と目盛り
    const titleOn = opts.title !== false && !!(entry.name || '').trim();
    const dimsOn = opts.dims !== false;
    const pins = opts.pins === false ? [] : pinsOf(entry);
    // 書き込みの文（保存する画像では図の下に並べる）
    const noteCols = W >= 700 ? 2 : 1;
    const noteRows = opts.notes && pins.length ? Math.ceil(pins.length / noteCols) : 0;
    const padL = W * 0.05; const padR = W * 0.04 + (dimsOn ? 78 : 0);
    const padT = (titleOn ? 64 : 22) + 6;
    const padB = (dimsOn ? 82 : 30) + (noteRows ? noteRows * 18 + 10 : 0);
    const sc = Math.min((W - padL - padR) / sceneW, (Hh - padT - padB) / sceneH);
    const ox = padL + ((W - padL - padR) - sceneW * sc) / 2;
    const groundY = Hh - padB;
    const X = (mx) => ox + mx * sc;
    const Y = (my) => groundY - my * sc;
    const cx = (p) => [X(creatureX + p[0] * k), Y(p[1] * k), p[2]];
    const lw = clamp(Math.min(W, Hh) / 480, 0.7, 2.2);
    const out = [];
    const uid = 'cr' + (++renderCount);
    // 生き物を囲む枠（画面の座標）。書き込みの位置はこの枠に対する割合で持つ
    const B0 = m.box;
    const rx0 = X(creatureX + B0.x0 * k); const rx1 = X(creatureX + B0.x1 * k);
    const ry0 = Y(B0.y1 * k); const ry1 = Y(Math.min(0, B0.y0) * k);
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" role="img" aria-label="${esc((entry.name || '生物') + 'の図')}" data-cbox="${f1(rx0)},${f1(ry0)},${f1(rx1 - rx0)},${f1(ry1 - ry0)}">`);
    // 下地
    const bg = dark ? '#1c2228' : '#f3ecdc';
    const bg2 = dark ? '#0f1418' : '#e4d9c2';
    out.push('<defs>');
    out.push(`<radialGradient id="${uid}bg" cx="50%" cy="42%" r="75%"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${bg2}"/></radialGradient>`);
    const topY = Y(m.bodyBox.y1 * k);
    if (!art) out.push(skinDefs(uid, m, pal, topY, groundY, sc, k));
    out.push('</defs>');
    out.push(`<rect width="${W}" height="${Hh}" fill="url(#${uid}bg)"/>`);
    // 方眼（1・2・5 の刻み）
    const step = niceStep(Math.max(sceneH / 4, sceneW / 10));
    const gridC = dark ? 'rgba(160,190,210,.10)' : 'rgba(90,70,40,.09)';
    for (let gy = step; gy <= sceneH * 1.25 + 1e-9 && Y(gy) > padT - 10; gy += step) out.push(`<line x1="${f1(padL * 0.5)}" x2="${f1(W - padL * 0.5)}" y1="${f1(Y(gy))}" y2="${f1(Y(gy))}" stroke="${gridC}" stroke-width="1"/>`);
    for (let gx = 0; X(gx) < W; gx += step) out.push(`<line x1="${f1(X(gx))}" x2="${f1(X(gx))}" y1="${f1(padT - 10)}" y2="${f1(groundY)}" stroke="${gridC}" stroke-width="1"/>`);
    // 地面
    const groundC = dark ? '#5d6a72' : '#8a7656';
    out.push(`<line x1="${f1(padL * 0.4)}" x2="${f1(W - padL * 0.4)}" y1="${f1(groundY)}" y2="${f1(groundY)}" stroke="${groundC}" stroke-width="${f1(lw * 1.2)}"/>`);
    // 比べるもの
    const cmpFill = dark ? 'rgba(170,190,205,.28)' : 'rgba(80,80,90,.32)';
    const cmpSolid = dark ? '#3a4650' : '#bfb6a6'; // 重なっても濃くならない、不透明な色
    items.forEach((it) => {
      const prims = comparePrims(it.id);
      const tf = (p) => [X(it.x + p[0]), Y(p[1]), p[2]];
      // 重なる形は1つにまとめて塗る（重なりで穴があかないように）。窓などの穴は下地の色で
      let d = '';
      prims.forEach((p) => { if (p.t !== 'circle' && !p.hole) d += pathD(p.pts.map(tf), true, p.smooth); });
      const holes = prims.filter((p) => p.hole).map((p) => `<path d="${pathD(p.pts.map(tf), true, p.smooth)}" fill="${bg}" fill-opacity=".55"/>`).join('');
      const circles = prims.filter((p) => p.t === 'circle').map((p) => `<circle cx="${f1(X(it.x + p.c[0]))}" cy="${f1(Y(p.c[1]))}" r="${f1(Math.max(0.6, p.r * sc))}"/>`).join('');
      const tiny = it.h * sc < 3;
      out.push(`<g fill="${cmpFill}">${tiny ? `<rect x="${f1(X(it.x))}" y="${f1(Y(it.h) - 2)}" width="${f1(Math.max(1.5, it.w * sc))}" height="${f1(Math.max(2, it.h * sc))}"/>` : `<g opacity="1"><path d="${d}" fill="${cmpSolid}"/>${circles.replace(/<circle /g, `<circle fill="${cmpSolid}" `)}</g>${holes}`}</g>`);
      const C2 = COMPARE[it.id];
      const lab = `${C2.label}（${fmtLen(it.id === 'tower' || it.id === 'human' ? C2.h : C2.w)}）`;
      const lx = X(it.x + it.w / 2);
      out.push(`<text x="${f1(lx)}" y="${f1(groundY + 16)}" font-family="${SANS}" font-size="11.5" fill="${dark ? '#9fb2bf' : '#6d5d45'}" text-anchor="middle">${esc(lab)}</text>`);
    });
    // 影
    const shY = groundY;
    const fx0 = X(creatureX + m.bodyBox.x0 * k); const fx1 = X(creatureX + m.bodyBox.x1 * k);
    const lowest = m.bodyBox.y0 * k * sc;
    // 作者の絵は、絵の中の足もとに合わせて控えめに
    out.push(`<ellipse cx="${f1((fx0 + fx1) / 2)}" cy="${f1(shY)}" rx="${f1((fx1 - fx0) * (art ? 0.4 : 0.46))}" ry="${f1(Math.max(2, (fx1 - fx0) * (art ? 0.016 : 0.03)))}" fill="#000" fill-opacity="${lowest > 20 ? 0.06 : art ? 0.1 : 0.14}"/>`);
    // 生き物
    if (art) {
      const iw = rx1 - rx0; const ih = ry1 - ry0;
      const flip = art.flip ? ` transform="translate(${f1(rx0 * 2 + iw)} 0) scale(-1 1)"` : '';
      // 背景を消していない絵は、紙の色に溶け込むように重ねる
      out.push(`<image href="${esc(art.src)}" x="${f1(rx0)}" y="${f1(ry0)}" width="${f1(iw)}" height="${f1(ih)}" preserveAspectRatio="none"${flip}${art.clear ? '' : ' style="mix-blend-mode:multiply"'}/>`);
    } else out.push(drawCreature(m, cx, pal, view, lw, k * sc, uid));
    // 寸法
    if (dimsOn) {
      const dimC = dark ? '#c9d6de' : '#4a3c2a';
      const arrow = (x1, y1, x2, y2) => {
        const a = Math.atan2(y2 - y1, x2 - x1);
        const hd = (px, py, aa) => `M${f1(px + Math.cos(aa + 0.4) * 7)} ${f1(py + Math.sin(aa + 0.4) * 7)}L${f1(px)} ${f1(py)}L${f1(px + Math.cos(aa - 0.4) * 7)} ${f1(py + Math.sin(aa - 0.4) * 7)}`;
        return `<path d="M${f1(x1)} ${f1(y1)}L${f1(x2)} ${f1(y2)}${hd(x1, y1, a)}${hd(x2, y2, a + Math.PI)}" stroke="${dimC}" stroke-width="1" fill="none"/>`;
      };
      if (m.measure !== 'h') {
        const yy = groundY + 34;
        out.push(`<path d="M${f1(fx0)} ${f1(groundY + 4)}V${f1(yy + 5)}M${f1(fx1)} ${f1(groundY + 4)}V${f1(yy + 5)}" stroke="${dimC}" stroke-width=".7" stroke-dasharray="2 2"/>`);
        out.push(arrow(fx0, yy, fx1, yy));
        const lab = `${ms.lengthLabel} ${fmtLen(ms.length)}${m.measure === 'arc' ? '（体に沿って）' : ''}`;
        out.push(`<rect x="${f1((fx0 + fx1) / 2 - lab.length * 6.2)}" y="${f1(yy - 9)}" width="${f1(lab.length * 12.4)}" height="18" fill="${bg}" opacity=".92"/>`);
        out.push(`<text x="${f1((fx0 + fx1) / 2)}" y="${f1(yy + 4.5)}" font-family="${SANS}" font-size="12.5" font-weight="600" fill="${dimC}" text-anchor="middle">${esc(lab)}</text>`);
      }
      const ty = Y(m.bodyBox.y1 * k);
      const vx = Math.min(W - 74, fx1 + 18);
      out.push(`<path d="M${f1(fx1 - 6)} ${f1(ty)}H${f1(vx + 5)}" stroke="${dimC}" stroke-width=".7" stroke-dasharray="2 2"/>`);
      out.push(arrow(vx, ty, vx, groundY));
      const hl = `${m.measure === 'h' ? '身長' : '高さ'} ${fmtLen(ms.height)}`;
      out.push(`<text x="${f1(vx + 6)}" y="${f1((ty + groundY) / 2 + 4)}" font-family="${SANS}" font-size="12" fill="${dimC}">${esc(hl)}</text>`);
      // 目盛り
      const bar = niceStep(sceneW / 5);
      const bx = padL; const by = Hh - 20;
      const bw = bar * sc;
      out.push(`<g stroke="${dimC}" stroke-width="1"><path d="M${f1(bx)} ${f1(by - 4)}V${f1(by)}H${f1(bx + bw)}V${f1(by - 4)}M${f1(bx + bw / 2)} ${f1(by - 3)}V${f1(by)}" fill="none"/></g>`);
      out.push(`<text x="${f1(bx + bw + 6)}" y="${f1(by + 1)}" font-family="${SANS}" font-size="11" fill="${dimC}">${esc(fmtLen(bar))}</text>`);
    }
    // 題名と説明
    if (titleOn) {
      const tc = dark ? '#e8eef2' : '#3a2e20';
      out.push(`<text x="${f1(padL)}" y="34" font-family="${FONT}" font-size="22" font-weight="700" fill="${tc}">${esc(entry.name)}</text>`);
      const kind = (entry.fields && entry.fields.kind) || (art ? '' : PRESETS[c.preset].label);
      const bits = kind ? [kind] : [];
      if (art) { if (ms.weightSet) bits.push(`体重 ${fmtWeight(ms.weightSet)}`); } else bits.push(`推定 約${fmtWeight(ms.weight)}`);
      if (ms.wingspan) bits.push(`翼を広げた幅 約${fmtLen(ms.wingspan)}`);
      out.push(`<text x="${f1(padL)}" y="54" font-family="${SANS}" font-size="12" fill="${dark ? '#a9b8c2' : '#6d5d45'}">${esc(bits.join('　・　'))}</text>`);
    }
    // 書き込み（番号の印）
    if (pins.length) {
      const pc = dark ? '#e0a458' : '#a8432c';
      pins.forEach((q, i) => {
        const px = clamp(rx0 + (+q.x) * (rx1 - rx0), 10, W - 10);
        const py = clamp(ry0 + (+q.y) * (ry1 - ry0), 10, Hh - 10);
        const r = clamp(Math.min(W, Hh) / 48, 7, 13);
        out.push(`<g class="cf-pin" data-pin="${i}"><circle cx="${f1(px)}" cy="${f1(py)}" r="${f1(r)}" fill="${pc}" stroke="#fff" stroke-width="${f1(Math.max(1.2, r * 0.18))}"/><text x="${f1(px)}" y="${f1(py + r * 0.38)}" font-family="${SANS}" font-size="${f1(r * 1.05)}" font-weight="700" fill="#fff" text-anchor="middle">${i + 1}</text></g>`);
      });
      if (noteRows) {
        const tc = dark ? '#c9d6de' : '#4a3c2a';
        const colW = (W - padL * 2) / noteCols;
        const maxCh = Math.max(6, Math.floor((colW - 30) / 12.5));
        const y0 = groundY + (dimsOn ? 58 : 22);
        pins.forEach((q, i) => {
          const col = Math.floor(i / noteRows); const row = i % noteRows;
          const tx = padL + col * colW; const ty = y0 + row * 18;
          let t = String(q.t || '').replace(/\s+/g, ' ').trim();
          if (t.length > maxCh) t = t.slice(0, maxCh - 1) + '…';
          out.push(`<circle cx="${f1(tx + 8)}" cy="${f1(ty - 4)}" r="8" fill="${pc}"/><text x="${f1(tx + 8)}" y="${f1(ty)}" font-family="${SANS}" font-size="10" font-weight="700" fill="#fff" text-anchor="middle">${i + 1}</text>`);
          out.push(`<text x="${f1(tx + 22)}" y="${f1(ty)}" font-family="${SANS}" font-size="12.5" fill="${tc}">${esc(t)}</text>`);
        });
      }
    }
    const viewLabel = art ? '作者の絵' : { figure: '姿', skeleton: '骨格', xray: '透かし' }[view];
    out.push(`<text x="${f1(W - 12)}" y="${f1(Hh - 10)}" font-family="${SANS}" font-size="10" fill="${dark ? '#6f8290' : '#a08e70'}" text-anchor="end">${esc(viewLabel)}</text>`);
    // 虫・蜘蛛の骨格図：骨のかわりに殻があることを、右下（題名と重ならない所）に
    if (!art && view !== 'figure' && (c.plan === 'insect' || c.plan === 'spider')) out.push(`<text x="${f1(W - 12)}" y="${f1(Hh - 26)}" font-family="${SANS}" font-size="11" fill="#c9d6de" text-anchor="end">体の外側の殻が骨のかわり（外骨格）</text>`);
    out.push('</svg>');
    return out.join('');
  }

  /**
   * 大きさくらべ：作品の生物ぜんぶ（と人）を、同じ縮尺で小さい順に並べた図（SVG の文字列）。
   * 作者の絵がある生物はその絵で描く
   */
  function lineup(entries, opts) {
    opts = opts || {};
    const W = Math.round(opts.width || 1100);
    const Hh = Math.round(opts.height || 560);
    const items = [];
    (entries || []).forEach((e) => {
      if (!e || e.type && e.type !== 'creature') return;
      const fig = Object.assign({}, figureOf(e), { view: 'figure' });
      const art = artOf(e, fig);
      try {
        const ms = art ? measureArt(art, fig, e.fields || {}, opts.units) : measure(fig, e.fields || {}, opts.units);
        const B = ms.model.box;
        items.push({ e, art, ms, m: ms.model, k: ms.k, w: (B.x1 - B.x0) * ms.k, h: Math.max(B.y1 * ms.k, 0.01), x0: B.x0 * ms.k });
      } catch (err) { /* 描けない生物は飛ばす */ }
    });
    if (opts.human !== false) items.push({ human: true, w: COMPARE.human.w, h: COMPARE.human.h });
    items.sort((a, b) => Math.max(a.w, a.h) - Math.max(b.w, b.h));
    const sizeOf = (it) => Math.max(it.w, it.h);
    const big = Math.max(0.01, ...items.map(sizeOf));
    const lw = clamp(Math.min(W, Hh) / 480, 0.7, 2.2);
    const uid = 'lu' + (++renderCount);
    const defs = [`<radialGradient id="${uid}bg" cx="50%" cy="42%" r="75%"><stop offset="0" stop-color="#f3ecdc"/><stop offset="1" stop-color="#e4d9c2"/></radialGradient>`];
    /** list を [x0, x1] × [top, groundY] の枠に同じ縮尺で並べたときの位置 */
    const layout = (list, x0, x1, top, groundY) => {
      const gap = Math.max(...list.map(sizeOf)) * 0.05;
      let x = 0;
      const pos = list.map((it, i) => { if (i) x += Math.max(gap, Math.min(it.w, list[i - 1].w) * 0.3); const p0 = x; x += it.w; return p0; });
      const sceneW = Math.max(x, 0.01);
      const sceneH = Math.max(...list.map((it) => it.h));
      const sc = Math.min((x1 - x0) / sceneW, (groundY - top) / sceneH);
      const ox = x0 + ((x1 - x0) - sceneW * sc) / 2;
      const X = (mx) => ox + mx * sc;
      const Y = (my) => groundY - my * sc;
      return { pos, sceneW, sceneH, sc, X, Y, boxes: list.map((it, i) => ({ it, left: X(pos[i]), right: X(pos[i] + it.w), top: Y(it.h) })) };
    };
    /** 並べて描く */
    const place = (list, x0, x1, top, groundY, key) => {
      const { pos, sceneW, sceneH, sc, X, Y } = layout(list, x0, x1, top, groundY);
      const g = [];
      const at = list.map((it, i) => {
        const left = X(pos[i]); const right = X(pos[i] + it.w); const tp = Y(it.h);
        const cxm = (left + right) / 2;
        if (it.human) {
          const prims = comparePrims('human');
          const tf = (q) => [X(pos[i] + q[0]), Y(q[1]), q[2]];
          let d = '';
          prims.forEach((q) => { if (q.t !== 'circle' && !q.hole) d += pathD(q.pts.map(tf), true, q.smooth); });
          const circles = prims.filter((q) => q.t === 'circle').map((q) => `<circle cx="${f1(X(pos[i] + q.c[0]))}" cy="${f1(Y(q.c[1]))}" r="${f1(Math.max(0.6, q.r * sc))}"/>`).join('');
          g.push(`<g fill="#bfb6a6">${(right - left) < 2 ? `<rect x="${f1(left)}" y="${f1(tp)}" width="${f1(Math.max(1.5, right - left))}" height="${f1(Math.max(2, groundY - tp))}"/>` : `<path d="${d}"/>${circles}`}</g>`);
        } else {
          g.push(`<ellipse cx="${f1(cxm)}" cy="${f1(groundY)}" rx="${f1(Math.max(1, (right - left) * 0.44))}" ry="${f1(Math.max(1.2, (right - left) * 0.025))}" fill="#000" fill-opacity=".12"/>`);
          if (it.art) {
            const iw = right - left; const ih = groundY - tp;
            const flip = it.art.flip ? ` transform="translate(${f1(left * 2 + iw)} 0) scale(-1 1)"` : '';
            g.push(`<image href="${esc(it.art.src)}" x="${f1(left)}" y="${f1(tp)}" width="${f1(iw)}" height="${f1(ih)}" preserveAspectRatio="none"${flip}${it.art.clear ? '' : ' style="mix-blend-mode:multiply"'}/>`);
          } else {
            const id = uid + key + i;
            const pal = palette(it.m.c, 'figure');
            defs.push(skinDefs(id, it.m, pal, Y(it.m.bodyBox.y1 * it.k), groundY, sc, it.k));
            const cx = (q) => [X(pos[i] - it.x0 + q[0] * it.k), Y(q[1] * it.k), q[2]];
            g.push(drawCreature(it.m, cx, pal, 'figure', lw, it.k * sc, id));
          }
          // 小さすぎて見えないものには、上に印
          if (groundY - tp < 6) g.push(`<path d="M${f1(cxm - 4)} ${f1(tp - 10)}L${f1(cxm + 4)} ${f1(tp - 10)}L${f1(cxm)} ${f1(tp - 3)}Z" fill="#a8432c"/>`);
        }
        return { it, cx: cxm, left, right, top: tp };
      });
      return { g, at, sc, sceneW, sceneH, X, Y };
    };
    const titleOn = opts.title !== false;
    const padL = W * 0.04; const padR = W * 0.04;
    const padT = titleOn ? 70 : 24;
    const padB = 96;
    const groundY = Hh - padB;
    // 小さなものを拡大して添える枠：大きなものの左、または上の空き（広いほう）。どちらにもなければ、上に場所を空ける
    const small = items.filter((it) => sizeOf(it) < big / 12);
    const wantInset = small.some((it) => !it.human) && items.some((it) => sizeOf(it) >= big / 12);
    const insetRect = (top) => {
      const lay = layout(items, padL, W - padR, top, groundY);
      const bigs = lay.boxes.filter((b) => sizeOf(b.it) >= big / 12);
      const y0c = padT + 4;
      const yMax = Math.min(groundY - 40, y0c + (Hh - padT - padB) * 0.78);
      return [
        [padL, Math.min(bigs[0].left - 16, padL + W * 0.42), y0c, yMax],
        [padL, padL + W * 0.42, y0c, Math.min(Math.min(...bigs.map((b) => b.top)) - 14, yMax)],
      ].filter((r) => r[1] - r[0] > 170 && r[3] - r[2] > 110).sort((a, b) => (b[1] - b[0]) * (b[3] - b[2]) - (a[1] - a[0]) * (a[3] - a[2]))[0] || null;
    };
    let mainTop = padT;
    let inset = wantInset ? insetRect(mainTop) : null;
    if (wantInset && !inset && Hh - padT - padB > 260) {
      const band = Math.round((Hh - padT - padB) * 0.42);
      mainTop = padT + band + 10;
      inset = [padL, padL + W * 0.42, padT + 4, padT + band];
    }
    const main = place(items, padL, W - padR, mainTop, groundY, 'm');
    const out = [];
    out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${Hh}" width="${W}" height="${Hh}" role="img" aria-label="生物の大きさくらべ">`);
    const body = [];
    body.push(`<rect width="${W}" height="${Hh}" fill="url(#${uid}bg)"/>`);
    // 方眼と地面
    const step = niceStep(Math.max(main.sceneH / 4, main.sceneW / 12));
    for (let gy = step; gy <= main.sceneH * 1.25 + 1e-9 && main.Y(gy) > padT - 10; gy += step) {
      body.push(`<line x1="${f1(padL * 0.5)}" x2="${f1(W - padL * 0.5)}" y1="${f1(main.Y(gy))}" y2="${f1(main.Y(gy))}" stroke="rgba(90,70,40,.09)"/>`);
      body.push(`<text x="${f1(padL * 0.5 + 2)}" y="${f1(main.Y(gy) - 3)}" font-family="${SANS}" font-size="10" fill="#a08e70">${esc(fmtLen(gy))}</text>`);
    }
    body.push(`<line x1="${f1(padL * 0.4)}" x2="${f1(W - padL * 0.4)}" y1="${f1(groundY)}" y2="${f1(groundY)}" stroke="#8a7656" stroke-width="${f1(lw * 1.2)}"/>`);
    body.push(...main.g);
    // 小さなものの拡大：大きいものの左上の空いた所に、小さいものだけを大きく並べた枠
    if (inset) {
      const [ix0, ix1, iy0, iy1] = inset;
      {
        body.push(`<rect x="${f1(ix0)}" y="${f1(iy0)}" width="${f1(ix1 - ix0)}" height="${f1(iy1 - iy0)}" rx="6" fill="#fbf6ea" fill-opacity=".85" stroke="#b5a383"/>`);
        const sm = place(small, ix0 + 14, ix1 - 14, iy0 + 26, iy1 - 30, 's');
        body.push(`<line x1="${f1(ix0 + 8)}" x2="${f1(ix1 - 8)}" y1="${f1(iy1 - 30)}" y2="${f1(iy1 - 30)}" stroke="#8a7656" stroke-width="${f1(lw)}"/>`);
        body.push(...sm.g);
        const mag = sm.sc / main.sc;
        body.push(`<text x="${f1(ix0 + 10)}" y="${f1(iy0 + 17)}" font-family="${SANS}" font-size="11" font-weight="600" fill="#6d5d45">小さなものを拡大（約${mag >= 10 ? Math.round(mag) : Math.round(mag * 10) / 10}倍）</text>`);
        sm.at.forEach((a) => {
          const nm = a.it.human ? '人' : (a.it.e.name || '');
          body.push(`<text x="${f1(a.cx)}" y="${f1(iy1 - 14)}" font-family="${FONT}" font-size="11.5" font-weight="700" fill="#3a2e20" text-anchor="middle">${esc(nm.length > 8 ? nm.slice(0, 7) + '…' : nm)}</text>`);
        });
      }
    }
    // 名前と大きさ（重ならないよう、段をずらす）
    const rows = [[], []];
    main.at.forEach((a) => {
      const it = a.it;
      const name = it.human ? '人' : (it.e.name || '（名前なし）');
      const size = it.human ? '身長 1.7m' : `${it.ms.lengthLabel} ${fmtLen(it.ms.length)}${it.ms.lengthLabel === '全長' && it.ms.height > it.ms.length * 0.6 ? `・高さ ${fmtLen(it.ms.height)}` : ''}`;
      const wPx = Math.max(name.length * 13, size.length * 6.6) + 10;
      let lx = clamp(a.cx, padL * 0.5 + wPx / 2, W - padL * 0.5 - wPx / 2);
      const fits = (r) => rows[r].every((o) => lx + wPx / 2 + 4 < o.l || lx - wPx / 2 - 4 > o.r);
      let row = fits(0) ? 0 : fits(1) ? 1 : 0;
      if (!fits(row)) { const last = rows[row][rows[row].length - 1]; lx = Math.min(W - padL * 0.5 - wPx / 2, last.r + wPx / 2 + 6); }
      rows[row].push({ l: lx - wPx / 2, r: lx + wPx / 2 });
      const ty = groundY + 20 + row * 34;
      if (Math.abs(lx - a.cx) > 6 || row) body.push(`<path d="M${f1(a.cx)} ${f1(groundY + 3)}L${f1(lx)} ${f1(ty - 12)}" stroke="#b5a383" stroke-width=".8" fill="none"/>`);
      body.push(`<text x="${f1(lx)}" y="${f1(ty)}" font-family="${FONT}" font-size="13" font-weight="700" fill="#3a2e20" text-anchor="middle">${esc(name)}</text>`);
      body.push(`<text x="${f1(lx)}" y="${f1(ty + 14)}" font-family="${SANS}" font-size="10.5" fill="#6d5d45" text-anchor="middle">${esc(size)}</text>`);
    });
    // 目盛り・題名
    const bar = niceStep(main.sceneW / 6);
    const bx = padL; const by = Hh - 14;
    body.push(`<path d="M${f1(bx)} ${f1(by - 4)}V${f1(by)}H${f1(bx + bar * main.sc)}V${f1(by - 4)}" stroke="#4a3c2a" fill="none"/><text x="${f1(bx + bar * main.sc + 6)}" y="${f1(by + 1)}" font-family="${SANS}" font-size="11" fill="#4a3c2a">${esc(fmtLen(bar))}</text>`);
    if (titleOn) {
      body.push(`<text x="${f1(padL)}" y="36" font-family="${FONT}" font-size="22" font-weight="700" fill="#3a2e20">${esc(opts.titleText || '生物の大きさくらべ')}</text>`);
      body.push(`<text x="${f1(padL)}" y="56" font-family="${SANS}" font-size="12" fill="#6d5d45">同じ縮尺で、小さい順に並べています（人＝1.7m）</text>`);
    }
    out.push(`<defs>${defs.join('')}</defs>`, ...body, '</svg>');
    return out.join('');
  }

  /** 生き物の本体を描く（cx：モデル → 画面、pxPer：モデル 1 あたりの画面の長さ） */
  function drawCreature(m, cx, pal, view, lw, pxPer, uid) {
    const out = [];
    const c = m.c;
    const fillOf = (key) => {
      if (key === 'skin') return c.plan === 'blob' ? `url(#${uid}jelly)` : `url(#${uid}skin)`;
      if (key === 'jelly') return `url(#${uid}jelly)`;
      if (key === 'none') return 'none';
      return pal[key] || key;
    };
    const order = (p) => LAYERS.indexOf(p.layer);
    const prims = m.prims.slice().sort((a, b) => order(a) - order(b));
    const stroke = pal.ink;
    const sw = lw * 1.1;
    const pathOf = (p) => pathD(p.pts.map(cx), p.closed, p.smooth == null ? 1 : p.smooth);
    const skinPaths = [];
    const bodyPolys = [];
    const farPolys = [];
    if (view === 'figure') {
      prims.forEach((p) => {
        if (p.t === 'circle') {
          const q = cx(p.c);
          out.push(`<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="${f1(Math.max(0.5, p.r * pxPer))}" fill="${fillOf(p.fill)}"${p.fill === 'skin' ? ` stroke="${stroke}" stroke-width="${f1(sw)}"` : ''}/>`);
          return;
        }
        if (p.t === 'ellipse') {
          const q = cx(p.c);
          out.push(`<ellipse cx="${f1(q[0])}" cy="${f1(q[1])}" rx="${f1(Math.max(0.4, p.rx * pxPer))}" ry="${f1(Math.max(0.5, p.ry * pxPer))}" transform="rotate(${f1(-p.rot)} ${f1(q[0])} ${f1(q[1])})" fill="${fillOf(p.fill)}"/>`);
          return;
        }
        const d = pathOf(p);
        if (p.fill === 'none' || !p.closed) {
          const w = p.width ? Math.max(0.8, p.width * pxPer) : p.edge ? sw : (p.sw || 1) * lw;
          const col = pal[p.stroke] || p.stroke || stroke;
          out.push(`<path d="${d}" fill="none" stroke="${col}" stroke-width="${f1(w)}" stroke-linecap="round" stroke-linejoin="round"${p.width || p.edge ? '' : ' opacity=".85"'}/>`);
          return;
        }
        const lineCol = p.fill === 'far' || p.fill === 'membraneFar' || p.fill === 'hornFar' ? pal.farLine : stroke;
        if (p.seam && !p.noStroke) {
          // 胴とつながる所には線を引かない（頭と首、尾の先などの継ぎ目）
          const px = p.pts.map(cx);
          const polys = p.fill === 'far' ? farPolys : bodyPolys;
          out.push(`<path d="${d}" fill="${fillOf(p.fill)}"/>`);
          seamRuns(px, polys).forEach((run) => out.push(`<path d="${pathD(run, false, p.smooth == null ? 1 : p.smooth)}" fill="none" stroke="${lineCol}" stroke-width="${f1(sw)}" stroke-linecap="round" stroke-linejoin="round"/>`));
        } else {
          const st = p.noStroke ? '' : ` stroke="${lineCol}" stroke-width="${f1(p.fill === 'claw' || p.fill === 'tooth' ? sw * 0.5 : sw)}" stroke-linejoin="round"`;
          out.push(`<path d="${d}" fill="${fillOf(p.fill)}"${st}${p.alpha ? ' fill-opacity=".22"' : ''}/>`);
        }
        if (p.body || p.seamBase) bodyPolys.push(p.pts.map(cx));
        if (p.farBase) farPolys.push(p.pts.map(cx));
        if (p.tex) skinPaths.push(d);
        if (p.body && p.tex) out.push('<!--body-->');
      });
      // 体の模様（鱗・毛・羽根）は、体と近い脚の上に重ねる
      if (document_hasPattern(c.skin) && skinPaths.length) {
        const tex = `<path d="${skinPaths.join('')}" fill="url(#${uid}tex)" stroke="none"/>`;
        const at = out.lastIndexOf('<!--body-->');
        if (at >= 0) out.splice(at, 1, tex);
      }
      return out.filter((s) => s !== '<!--body-->').join('');
    }
    // 骨格・透かし：体の輪郭（うすく）→ 骨
    const ghostFill = view === 'xray' ? 'rgba(120,180,220,.16)' : 'none';
    const ghostStroke = view === 'xray' ? 'rgba(150,200,235,.6)' : 'rgba(190,205,215,.38)';
    prims.forEach((p) => {
      if (p.t !== 'path' || !p.closed || p.fill === 'pupil' || p.fill === 'glint' || p.fill === 'tooth' || p.fill === 'eye') return;
      const far = /far|Far/.test(p.layer) || p.fill === 'far';
      out.push(`<path d="${pathOf(p)}" fill="${far ? 'none' : ghostFill}" stroke="${ghostStroke}" stroke-width="${f1(lw * 0.8)}"${view === 'skeleton' ? ' stroke-dasharray="3 3"' : ''} stroke-opacity="${far ? 0.5 : 1}"/>`);
    });
    if (m.noSkeleton) {
      // 骨のない生き物：殻・核を描く
      m.bones.forEach((b) => {
        if (b.t === 'shell') out.push(`<path d="${pathD(b.pts.map(cx), true)}" fill="rgba(236,226,204,.18)" stroke="#e9dfc8" stroke-width="${f1(lw * 1.4)}"/>`);
        if (b.t === 'shellLimb') out.push(`<path d="${pathD(b.pts.map(cx), true, 0.6)}" fill="rgba(236,226,204,${b.far ? 0.06 : 0.16})" stroke="#e9dfc8" stroke-opacity="${b.far ? 0.5 : 1}" stroke-width="${f1(lw)}"/>`);
        if (b.t === 'core') { const q = cx(b.c); out.push(`<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="${f1(b.r * pxPer)}" fill="#f2d36b" fill-opacity=".85" stroke="#fff3c4" stroke-width="${f1(lw)}"/><text x="${f1(q[0])}" y="${f1(q[1] + 4)}" font-family="${SANS}" font-size="11" fill="#3a2e10" text-anchor="middle">核</text>`); }
      });
      return out.join('');
    }
    const boneFill = '#efe5cf';
    const boneLine = view === 'xray' ? '#2d3c48' : '#3a3026';
    const farBone = '#8f8778';
    const o2 = Math.max(0.6, lw * 0.9);
    const bonesSorted = m.bones.slice().sort((a, b) => (b.far ? 1 : 0) - (a.far ? 1 : 0));
    bonesSorted.forEach((b) => {
      const fill = b.far ? farBone : boneFill;
      if (b.t === 'membrane') {
        out.push(`<path d="${pathD(b.pts.map(cx), true, 0.9)}" fill="${b.feather ? 'rgba(230,220,200,.06)' : 'rgba(210,190,170,.10)'}" stroke="rgba(230,215,190,${b.far ? 0.25 : 0.45})" stroke-width="${f1(lw * 0.7)}" stroke-dasharray="${b.feather ? '2 3' : ''}"/>`);
        return;
      }
      if (b.t === 'bone') {
        const a = cx(b.a); const e = cx(b.b);
        const w = Math.max(1.2, b.w * pxPer);
        const nrm = perp(norm(sub(e, a)));
        const knobs = b.plain ? [] : [add(a, mul(nrm, w * 0.28)), add(a, mul(nrm, -w * 0.28)), add(e, mul(nrm, w * 0.28)), add(e, mul(nrm, -w * 0.28))];
        const kr = w * 0.36;
        const shape = (pad, col) => `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(e[0])}" y2="${f1(e[1])}" stroke="${col}" stroke-width="${f1(w * 0.62 + pad * 2)}" stroke-linecap="round"/>` + knobs.map((q) => `<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="${f1(kr + pad)}" fill="${col}"/>`).join('');
        out.push(`<g>${shape(o2, boneLine)}${shape(0, fill)}</g>`);
        return;
      }
      if (b.t === 'vert') {
        const a = cx(b.a); const e = cx(b.b);
        const w = Math.max(1, b.w * pxPer);
        const nn = [b.n[0], -b.n[1]];
        const mid = lerp2(a, e, 0.5);
        const sp = add(mid, mul(nn, Math.max(1, b.spineH * pxPer)));
        const ch2 = b.chevron ? add(mid, mul(nn, -b.chevron * pxPer)) : null;
        const parts = (pad, col) => `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(e[0])}" y2="${f1(e[1])}" stroke="${col}" stroke-width="${f1(w + pad * 2)}" stroke-linecap="round"/>`
          + `<line x1="${f1(mid[0])}" y1="${f1(mid[1])}" x2="${f1(sp[0])}" y2="${f1(sp[1])}" stroke="${col}" stroke-width="${f1(w * 0.42 + pad * 2)}" stroke-linecap="round"/>`
          + (ch2 ? `<line x1="${f1(mid[0])}" y1="${f1(mid[1])}" x2="${f1(ch2[0])}" y2="${f1(ch2[1])}" stroke="${col}" stroke-width="${f1(w * 0.3 + pad * 2)}" stroke-linecap="round"/>` : '');
        out.push(`<g>${parts(o2 * 0.8, boneLine)}${parts(0, fill)}</g>`);
        return;
      }
      if (b.t === 'rib') {
        const d = pathD(b.pts.map(cx), false);
        const w = Math.max(1, b.w * pxPer);
        out.push(`<path d="${d}" fill="none" stroke="${boneLine}" stroke-width="${f1(w + o2 * 2)}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${fill}" stroke-width="${f1(w)}" stroke-linecap="round"/>`);
        return;
      }
      if (b.t === 'ball') {
        const q = cx(b.c);
        out.push(`<circle cx="${f1(q[0])}" cy="${f1(q[1])}" r="${f1(b.r * pxPer)}" fill="${fill}" stroke="${boneLine}" stroke-width="${f1(o2)}"/>`);
        return;
      }
      if (b.t === 'fin') {
        const pts = b.pts.map(cx);
        const base = lerp2(pts[0], pts[pts.length - 1], 0.5);
        for (let i = 0; i < 5; i++) {
          const tip = lerp2(pts[1], pts[pts.length - 2] || pts[1], i / 4);
          out.push(`<line x1="${f1(base[0])}" y1="${f1(base[1])}" x2="${f1(tip[0])}" y2="${f1(tip[1])}" stroke="${fill}" stroke-width="${f1(Math.max(1, lw))}" stroke-linecap="round"/>`);
        }
        return;
      }
      if (b.t === 'shape') {
        const pts = b.pts.map(cx);
        let d = pathD(pts, true, b.smooth == null ? 0.8 : b.smooth);
        (b.holes || []).forEach((h0) => {
          const q = cx(h0.c);
          const rx = Math.max(0.8, h0.rx * pxPer); const ry = Math.max(0.8, h0.ry * pxPer);
          const r2 = -(h0.rot || 0) * D2R;
          const ex = [Math.cos(r2) * rx, Math.sin(r2) * rx];
          const ey = [-Math.sin(r2) * ry, Math.cos(r2) * ry];
          const pt = (t) => [q[0] + ex[0] * Math.cos(t) + ey[0] * Math.sin(t), q[1] + ex[1] * Math.cos(t) + ey[1] * Math.sin(t)];
          const hp = [];
          for (let i = 0; i < 12; i++) hp.push(pt(-i / 12 * Math.PI * 2));
          d += pathD(hp, true);
        });
        out.push(`<path d="${d}" fill="${fill}" fill-rule="evenodd" stroke="${boneLine}" stroke-width="${f1(o2)}" stroke-linejoin="round"/>`);
      }
    });
    return out.join('');
  }
  function document_hasPattern(skin) { return skin === 'scale' || skin === 'fur' || skin === 'feather' || skin === 'shell'; }

  // 名前や分類から、体の形のひな形を推し量る（先にあるものほど優先）
  const GUESS = [
    [/八岐大蛇|ヤマタノオロチ|やまたのおろち|オロチ|大蛇.*八つ/, 'orochi'], [/ヒュドラ|ヒドラ|ハイドラ|多頭の竜|九頭竜|九頭龍/, 'hydra'], [/ケルベロス|三つ首|三頭犬|オルトロス|双頭の犬/, 'cerberus'],
    [/恐竜|ラプトル|レックス/, 'raptor'], [/飛竜|ワイバーン/, 'wyvern'], [/龍|東洋の竜/, 'eastern'], [/竜|ドラゴン|ドレイク/, 'dragon'],
    [/大蛇|蛇|ヘビ|へび|サーペント|ナーガ|ワーム|バジリスク/, 'serpent'], [/天馬|ペガサス|一角獣|ユニコーン|麒麟/, 'pegasus'],
    [/グリフォン|グリフィン|ヒッポグリフ/, 'griffin'], [/狼|オオカミ|ウルフ|犬|フェンリル|ハウンド/, 'wolf'],
    [/獅子|ライオン|猫|ネコ|虎|トラ|豹|キャット|マンティコア|スフィンクス/, 'lion'], [/熊|クマ|ベア/, 'bear'], [/馬|鹿|シカ|ホース|ディア/, 'horse'],
    [/鳥|鷲|鷹|鴉|カラス|フェニックス|不死鳥|鳳凰|ロック|怪鳥|ハーピー|グリフ/, 'bird'],
    [/巨人|鬼|オーガ|トロール|ジャイアント|ゴーレム|オーク|サイクロプス|タイタン/, 'giant'],
    [/鯨|クジラ|リヴァイアサン|レヴィアタン|海獣|クラーケン/, 'whale'], [/魚|鮫|サメ|シャーク/, 'fish'],
    [/蜘蛛|クモ|スパイダー|アラクネ/, 'spider'], [/虫|蟲|甲虫|蟻|アリ|ビートル|蠍|サソリ/, 'insect'], [/スライム|粘体|ゼリー|ゲル/, 'slime'],
  ];
  function guessPreset(text) {
    const s = String(text || '');
    for (const [re, id] of GUESS) if (re.test(s)) return id;
    return null;
  }

  /** 項目の図の設定（形が決まっていなければ、名前などから推し量る） */
  function figureOf(entry) {
    const fig = Object.assign({}, (entry && entry.figure) || {});
    if (!PRESETS[fig.preset]) {
      const f = (entry && entry.fields) || {};
      fig.preset = guessPreset([entry && entry.name, f.kind, f.looks, entry && (entry.aliases || []).join(' ')].join(' ')) || 'dragon';
    }
    return fig;
  }

  // ───── 地図に置く（キャンバスに地図の絵柄で描く） ─────
  /** 姿の横幅÷高さ（地図の素材の枠を決める） */
  function aspect(fig, entry) {
    const art = entry ? artOf(entry, fig) : null;
    if (art) return Math.max(0.2, Math.min(6, art.w / art.h));
    const m = build(Object.assign({}, fig, { view: 'figure' }));
    const B = m.box;
    return Math.max(0.3, (B.x1 - B.x0) / Math.max(1e-6, B.y1 - Math.min(0, B.y0)));
  }
  /**
   * 地図の素材として描く。ctx は素材の座標（y が下向き、地面が y=0）。
   * box：[x0, y0, x1, y1]、C：地図の色（ink・paper など）
   */
  function drawCanvas(ctx, entry, C, box) {
    if (typeof Path2D === 'undefined') return;
    const fig = Object.assign({}, figureOf(entry), { view: 'figure' });
    const m = build(fig);
    const c = m.c;
    const B = m.box;
    const [x0, y0, x1, y1] = box;
    const bw = B.x1 - B.x0;
    const bh = B.y1 - Math.min(0, B.y0);
    const k = Math.min((x1 - x0) / bw, (y1 - y0) / bh);
    const Q = 10; // 座標を10倍にして、細かな形を丸めずに描く
    const ox = ((x0 + x1) / 2 - (B.x0 + B.x1) / 2 * k) * Q;
    const oy = (y1 + Math.min(0, B.y0) * k) * Q;
    const T = (p) => [ox + p[0] * k * Q, oy - p[1] * k * Q, p[2]];
    const pal = palette(c, 'figure');
    const paper = HEX.test((C && C.paper) || '') ? C.paper : '#fbf6ea';
    const ink = HEX.test((C && C.ink) || '') ? C.ink : '#3a2e24';
    // 墨絵の配色では灰色の濃淡だけで描く
    const gray = (col) => { const v = rgb(col); const g = v[0] * 0.3 + v[1] * 0.59 + v[2] * 0.11; return hex([g, g, g]); };
    const tone = (col) => (HEX.test(col || '') ? mix(C && C.mono ? gray(col) : col, paper, C && C.mono ? 0.3 : 0.14) : col);
    ctx.save();
    ctx.scale(1 / Q, 1 / Q);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // 地面の影（飛ぶもの・泳ぐもの以外）
    if (!c.fly && c.plan !== 'fish') {
      ctx.fillStyle = 'rgba(40,30,20,0.18)';
      ctx.beginPath();
      ctx.ellipse(ox + (B.x0 + B.x1) / 2 * k * Q, oy, bw * k * Q * 0.42, Math.max(0.6, bw * k * 0.05) * Q, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const grad = ctx.createLinearGradient(0, oy - B.y1 * k * Q, 0, oy);
    grad.addColorStop(0, tone(pal.skinLight));
    grad.addColorStop(0.55, tone(pal.skin));
    grad.addColorStop(1, tone(pal.skinDark));
    const fillOf = (key) => (key === 'skin' || key === 'jelly' ? grad : tone(pal[key] || key));
    const lw = 0.8 * Q;
    const bodyPolysC = [];
    const farPolysC = [];
    const order = (p) => LAYERS.indexOf(p.layer);
    m.prims.slice().sort((a, b) => order(a) - order(b)).forEach((p) => {
      if (p.t === 'circle' || p.t === 'ellipse') {
        const q = T(p.c);
        ctx.beginPath();
        if (p.t === 'circle') ctx.arc(q[0], q[1], Math.max(0.15 * Q, p.r * k * Q), 0, Math.PI * 2);
        else ctx.ellipse(q[0], q[1], Math.max(0.1 * Q, p.rx * k * Q), Math.max(0.15 * Q, p.ry * k * Q), -p.rot * D2R, 0, Math.PI * 2);
        ctx.fillStyle = fillOf(p.fill);
        ctx.fill();
        return;
      }
      const path = new Path2D(pathD(p.pts.map(T), p.closed, p.smooth == null ? 1 : p.smooth));
      if (p.fill === 'none' || !p.closed) {
        ctx.strokeStyle = p.stroke === 'ink' || p.stroke === 'line' || !p.stroke ? ink : tone(pal[p.stroke] || p.stroke);
        ctx.lineWidth = p.width ? Math.max(0.3 * Q, p.width * k * Q) : p.edge ? lw : lw * 0.6 * (p.sw || 1);
        ctx.globalAlpha = p.width || p.edge ? 1 : 0.85;
        ctx.stroke(path);
        ctx.globalAlpha = 1;
        return;
      }
      ctx.fillStyle = fillOf(p.fill);
      if (p.alpha) ctx.globalAlpha = 0.22;
      ctx.fill(path);
      ctx.globalAlpha = 1;
      const strokeCol = /far|Far/.test(p.fill) ? mix(ink, tone(pal.far), 0.4) : ink;
      if (p.seam && !p.noStroke) {
        // 胴とつながる所には線を引かない
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = lw;
        seamRuns(p.pts.map(T), p.fill === 'far' ? farPolysC : bodyPolysC).forEach((run) => ctx.stroke(new Path2D(pathD(run, false, p.smooth == null ? 1 : p.smooth))));
      } else if (!p.noStroke) {
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = p.fill === 'claw' || p.fill === 'tooth' ? lw * 0.45 : lw;
        ctx.stroke(path);
      }
      if (p.body) bodyPolysC.push(p.pts.map(T));
    });
    ctx.restore();
  }

  /** 小さな見本（一覧・資料パネル用）：寸法や題名なし */
  function thumb(entry, size) {
    return render(entry, { width: size || 160, height: Math.round((size || 160) * 0.62), title: false, dims: false, compare: 'none', pins: false });
  }

  NS.Creature = { PRESETS, OPTIONS, VIEWS, HEADS_LIST, COLORS, BELLIES, COMPARE_LIST, ART_RE, resolve, build, render, lineup, thumb, measure, flightInfo, artOf, measureArt, pinsOf, cutBackground, alphaBox, parseSize, parseWeight, fmtLen, fmtWeight, flightNote, guessPreset, figureOf, aspect, drawCanvas, esc };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
