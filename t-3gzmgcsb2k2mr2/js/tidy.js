if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 手で描いた文字を整える・書き順（計算だけ。画面には依存しないので Node でも動く）
 *
 * ・整える：1本の線を、角で区切り、まっすぐに近い所は直線、円の一部に近い所はきれいな弧、そのほかはなめらかな曲線にする。
 *   そのあと、文字の全部の線を見て、ほぼ横・縦・斜め45度の線はぴったりに、近い端どうしはつなぎ、ほぼそろった端はそろえる。
 *   形を決めつけない：はっきりしない所は、元の形のまま、手ぶれだけを取る（どの点も、決めた距離より遠くへは動かさない）。
 * ・書き順：線の配列の順が、描いた順。点の列の向きが、描いた向き。左右対称に描いた線は、2画（元の線 → 写し）と数える。
 *
 * もとにした考え方（実際に読んだ資料）：
 *   - Xournal++ の shape recognizer：横・縦から 5 度までの傾きは、傾きとみなさず、ぴったりにする（SLANT_TOLERANCE）。
 *   - FineNotes の shape-recognizer：角の点は、手が曲がった所なので丸くなりやすい。となりあう直線の交わる所を角にする。
 *     まちがって整えるくらいなら、整えないほうがよい（A wrong snap is worse than no snap）。
 *   - KanjiVG の SVG：画の番号は、その画の書きはじめのすぐ横に置く。
 *   - Hanzi Writer・AnimCJK：全体をうすく出しておき、いま書いている画だけを色を変えて、画と画の間をあけて動かす。
 *   - Taubin のならし方の解説（atlas の smooth.mjs）：ただ平らにならすと形が縮む。縮まないならし方にする。
 *     ここでは、3 階の差を小さくするならし方（Whittaker）を使う。円や放物線のような曲がりは、縮まない。
 */
(function (NS) {
  'use strict';

  const SIZE = 1000;
  const STEP = 8;             // 計算に使う点の間
  const D2R = Math.PI / 180;

  // 整える強さ。line … 直線とみなす、ずれの割合（長さとの比）。arc … 弧とみなす、ずれの割合。free … ならすときに、点を動かしてよい距離
  // slant … 横・縦にそろえる角度（度）。diag … 斜め45度にそろえる角度。join … 端をつなぐすき間（線の太さに足す。線どうしが触れていれば、弱めでもつなぐ）。align … 端をそろえる距離
  const LEVELS = [
    { id: 'soft', label: '弱め', line: 0.022, arc: 0.02, free: 9, slant: 4, diag: 2.5, join: 4, align: 9 },
    { id: 'usual', label: 'ふつう', line: 0.042, arc: 0.032, free: 15, slant: 7.5, diag: 5, join: 18, align: 18 },
    { id: 'hard', label: '強め', line: 0.072, arc: 0.05, free: 26, slant: 12, diag: 8, join: 36, align: 30 },
  ];

  const hyp = Math.hypot;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const toPts = (d) => { const o = []; for (let i = 0; i + 1 < d.length; i += 2) o.push([+d[i], +d[i + 1]]); return o; };
  const toD = (pts) => { const o = []; pts.forEach((p) => o.push(Math.round(p[0]), Math.round(p[1]))); return o; };
  const pathLen = (pts) => { let s = 0; for (let i = 1; i < pts.length; i++) s += hyp(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return s; };

  /** 点の間を、どこも同じくらい（step）にする。始点と終点は残す */
  function resample(pts, step) {
    const L = pathLen(pts);
    if (pts.length < 2 || L < 1e-6) return [pts[0].slice()];
    const n = Math.max(1, Math.round(L / step));
    const gap = L / n;
    const out = [pts[0].slice()];
    let need = gap;
    let ax = pts[0][0];
    let ay = pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const [bx, by] = pts[i];
      let seg = hyp(bx - ax, by - ay);
      while (seg >= need - 1e-9 && out.length < n) {
        const t = need / seg;
        ax += (bx - ax) * t;
        ay += (by - ay) * t;
        out.push([ax, ay]);
        seg = hyp(bx - ax, by - ay);
        need = gap;
      }
      need -= seg;
      ax = bx;
      ay = by;
    }
    out.push(pts[pts.length - 1].slice());
    return out;
  }

  // ───── ならす（3 階の差を小さくする） ─────
  /**
   * 1 列の数をならす：Σ(x−y)² ＋ λΣ(3 階の差)² を最小にする。両端は動かさない（重みを大きくする）。
   * 帯の行列（となり 3 つまで）を、そのまま解く。
   */
  function whittaker(y, lam, pin) {
    const n = y.length;
    if (n < 5) return y.slice();
    const B = 3;
    const A = Array.from({ length: n }, () => new Float64Array(B + 1)); // A[i][k] = 行列の (i, i+k)
    const r = new Float64Array(n);
    for (let i = 0; i < n; i++) { const w = pin && (i === 0 || i === n - 1) ? 1e9 : 1; A[i][0] += w; r[i] = w * y[i]; }
    const c = [-1, 3, -3, 1];
    for (let i = 0; i + 3 < n; i++) for (let a = 0; a < 4; a++) for (let b = a; b < 4; b++) A[i + a][b - a] += lam * c[a] * c[b];
    // 帯のままの LDLᵀ 分解
    for (let i = 0; i < n; i++) {
      for (let k = 1; k <= B && i + k < n; k++) {
        const f = A[i][k] / A[i][0];
        for (let j = k; j <= B && i + j < n; j++) A[i + k][j - k] -= f * A[i][j];
        r[i + k] -= f * r[i];
      }
    }
    const x = new Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = r[i];
      for (let k = 1; k <= B && i + k < n; k++) s -= A[i][k] * x[i + k];
      x[i] = s / A[i][0];
    }
    return x;
  }
  /**
   * 点の列をならす。どの点も tol より遠くへ動かさない範囲で、できるだけなめらかに。
   * もうなめらかな線は、ほとんど動かさない（手ぶれの大きさを先に測る）ので、何度整えても、形が変わり続けない
   */
  function fair(pts, tol, closed) {
    const n = pts.length;
    if (n < 5) return pts.map((p) => p.slice());
    if (tol > 6) {
      const xs = whittaker(pts.map((p) => p[0]), 1e4, true);
      const ys = whittaker(pts.map((p) => p[1]), 1e4, true);
      let ss = 0;
      for (let i = 0; i < n; i++) ss += (xs[i] - pts[i][0]) ** 2 + (ys[i] - pts[i][1]) ** 2;
      tol = clamp(Math.sqrt(ss / n) * 4.5, 2.5, tol);
    }
    const run = (lam) => {
      if (!closed) {
        const xs = whittaker(pts.map((p) => p[0]), lam, true);
        const ys = whittaker(pts.map((p) => p[1]), lam, true);
        return xs.map((x, i) => [x, ys[i]]);
      }
      // 閉じた線：前後に同じ点を足してならし、まん中を使う（つなぎ目も、ほかと同じになめらか）
      const m = n - 1; // 終点は始点と同じ
      const pad = Math.min(m, 40);
      const ext = [];
      for (let i = -pad; i < m + pad; i++) ext.push(pts[((i % m) + m) % m]);
      const xs = whittaker(ext.map((p) => p[0]), lam, false);
      const ys = whittaker(ext.map((p) => p[1]), lam, false);
      const out = [];
      for (let i = 0; i < m; i++) out.push([xs[i + pad], ys[i + pad]]);
      out.push(out[0].slice());
      return out;
    };
    let best = null;
    for (let e = 7; e >= 0.5; e -= 0.5) {
      const q = run(Math.pow(10, e));
      let far = 0;
      for (let i = 0; i < n; i++) far = Math.max(far, hyp(q[i][0] - pts[i][0], q[i][1] - pts[i][1]));
      best = q;
      if (far <= tol) break;
    }
    return best;
  }

  // ───── 角を見つける ─────
  const dirOf = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const turn = (a, b) => { let t = b - a; while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI; return Math.abs(t); };
  /** 角の番号（両端は入れない）。向きが、短い間に大きく変わる所。きつい曲がり（輪など）は角にしない */
  function corners(pts, opts) {
    const n = pts.length;
    const k = Math.max(3, Math.round(((opts && opts.reach) || 38) / STEP));
    if (n < k * 2 + 1) return [];
    const inner = new Float64Array(n);
    const at = (i) => pts[clamp(i, 0, n - 1)];
    for (let i = 2; i < n - 2; i++) {
      const a = Math.min(k, i);
      const b = Math.min(k, n - 1 - i);
      inner[i] = turn(dirOf(at(i - a), at(i)), dirOf(at(i), at(i + b)));
    }
    const out = [];
    for (let i = 2; i < n - 2; i++) {
      if (inner[i] < 38 * D2R) continue;
      let top = true;
      for (let j = Math.max(0, i - k); j <= Math.min(n - 1, i + k); j++) if (inner[j] > inner[i] || (inner[j] === inner[i] && j < i)) { top = false; break; }
      if (!top) continue;
      const a2 = Math.min(k * 2, i);
      const b2 = Math.min(k * 2, n - 1 - i);
      const a1 = Math.floor(a2 / 2);
      const b1 = Math.floor(b2 / 2);
      const outer = turn(dirOf(at(i - a2), at(i - a1)), dirOf(at(i + b1), at(i + b2)));
      if (inner[i] > 100 * D2R || (outer > 48 * D2R && outer < inner[i] * 1.95)) out.push(i);
    }
    return out;
  }

  // ───── 直線・弧・円 ─────
  /** 点の列に合う直線（向きと中心、いちばん離れた点の距離） */
  function fitLine(pts) {
    let cx = 0;
    let cy = 0;
    pts.forEach((p) => { cx += p[0]; cy += p[1]; });
    cx /= pts.length;
    cy /= pts.length;
    let xx = 0;
    let xy = 0;
    let yy = 0;
    pts.forEach((p) => { const x = p[0] - cx; const y = p[1] - cy; xx += x * x; xy += x * y; yy += y * y; });
    const th = 0.5 * Math.atan2(2 * xy, xx - yy);
    const ux = Math.cos(th);
    const uy = Math.sin(th);
    let far = 0;
    pts.forEach((p) => { far = Math.max(far, Math.abs((p[0] - cx) * -uy + (p[1] - cy) * ux)); });
    const pos = (p) => (p[0] - cx) * ux + (p[1] - cy) * uy;
    const a = pos(pts[0]);
    const b = pos(pts[pts.length - 1]);
    return { a: [cx + ux * a, cy + uy * a], b: [cx + ux * b, cy + uy * b], far, len: Math.abs(b - a) };
  }
  /** 点の列に合う円（Kåsa の方法） */
  function fitCircle(pts) {
    const n = pts.length;
    let mx = 0;
    let my = 0;
    pts.forEach((p) => { mx += p[0]; my += p[1]; });
    mx /= n;
    my /= n;
    let suu = 0;
    let suv = 0;
    let svv = 0;
    let su = 0;
    let sv = 0;
    pts.forEach((p) => { const u = p[0] - mx; const v = p[1] - my; const q = u * u + v * v; suu += u * u; suv += u * v; svv += v * v; su += u * q; sv += v * q; });
    const det = suu * svv - suv * suv;
    if (Math.abs(det) < 1e-6) return null;
    const uc = (su * svv - sv * suv) / (2 * det);
    const vc = (sv * suu - su * suv) / (2 * det);
    const r = Math.sqrt(uc * uc + vc * vc + (suu + svv) / n);
    let far = 0;
    let ss = 0;
    pts.forEach((p) => { const e = Math.abs(hyp(p[0] - mx - uc, p[1] - my - vc) - r); far = Math.max(far, e); ss += e * e; });
    return { cx: mx + uc, cy: my + vc, r, far, rms: Math.sqrt(ss / n) };
  }
  /** 両端を通る弧（h … 弦のまん中からのふくらみ。進む向きの左が負）を、点の列にする */
  function arcPts(a, b, h) {
    const cx = b[0] - a[0];
    const cy = b[1] - a[1];
    const L = hyp(cx, cy);
    if (L < 1e-6 || Math.abs(h) < 0.5) return [a.slice(), b.slice()];
    const half = 2 * Math.atan2(2 * Math.abs(h), L); // 弧の角の半分
    const r = L / 2 / Math.sin(half);
    const s = Math.sign(h);
    const nx = (-cy / L) * s;
    const ny = (cx / L) * s;
    const mx = (a[0] + b[0]) / 2;
    const my = (a[1] + b[1]) / 2;
    const ox = mx + nx * (Math.abs(h) - r);
    const oy = my + ny * (Math.abs(h) - r);
    const n = clamp(Math.ceil((2 * half * r) / 20), 6, 90);
    const a0 = Math.atan2(a[1] - oy, a[0] - ox);
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = a0 - s * ((2 * half * i) / n);
      out.push([ox + r * Math.cos(t), oy + r * Math.sin(t)]);
    }
    out[0] = a.slice();
    out[n] = b.slice();
    return out;
  }
  /** 両端を通る弧のうち、点の列にいちばん合うもの。{ h, far } */
  function fitArc(pts) {
    const a = pts[0];
    const b = pts[pts.length - 1];
    const L = hyp(b[0] - a[0], b[1] - a[1]);
    if (L < 20) return null;
    const nx = -(b[1] - a[1]) / L;
    const ny = (b[0] - a[0]) / L;
    // ふくらみの見当：弦からのずれの、いちばん大きい所
    let h0 = 0;
    pts.forEach((p) => { const e = (p[0] - a[0]) * nx + (p[1] - a[1]) * ny; if (Math.abs(e) > Math.abs(h0)) h0 = e; });
    if (Math.abs(h0) < 1 || Math.abs(h0) > L * 3) return null;
    const cost = (h) => {
      const half = 2 * Math.atan2(2 * Math.abs(h), L);
      const r = L / 2 / Math.sin(half);
      const s = Math.sign(h);
      const ox = (a[0] + b[0]) / 2 + nx * s * (Math.abs(h) - r);
      const oy = (a[1] + b[1]) / 2 + ny * s * (Math.abs(h) - r);
      let far = 0;
      let ss = 0;
      pts.forEach((p) => { const e = Math.abs(hyp(p[0] - ox, p[1] - oy) - r); far = Math.max(far, e); ss += e * e; });
      return { ss, far };
    };
    let best = { h: h0, c: cost(h0) };
    for (let w = 0.3; w > 0.004; w *= 0.6) {
      [1 - w, 1 + w].forEach((m) => { const h = best.h * m; const c = cost(h); if (c.ss < best.c.ss) best = { h, c }; });
    }
    // 行って戻る線は、円の上に乗っていても弧ではない。同じ割合だけ進んだ所どうしが近いかを見る
    const run = pathLen(pts);
    const p = resample(pts, run / 16);
    const q = resample(arcPts(a, b, best.h), pathLen(arcPts(a, b, best.h)) / 16);
    for (let i = 0; i < Math.min(p.length, q.length); i++) if (hyp(p[i][0] - q[i][0], p[i][1] - q[i][1]) > Math.max(16, run * 0.09)) return null;
    return { h: best.h, far: best.c.far };
  }

  // ───── 1本の線を、部分に分ける ─────
  /** 書きはじめ・書きおわりの、小さなはね（指を置くとき・離すときのぶれ）を取る */
  function trimHooks(pts, w) {
    let list = pts;
    const cut = (arr) => {
      const n = arr.length;
      const lim = Math.min(Math.max(26, w * 0.7), pathLen(arr) * 0.14);
      const m = Math.min(n - 3, Math.ceil(lim / STEP));
      for (let i = m; i >= 1; i--) {
        const k = Math.min(5, n - 1 - i);
        if (k < 3) continue;
        if (turn(dirOf(arr[0], arr[i]), dirOf(arr[i], arr[i + k])) > 62 * D2R && pathLen(arr.slice(0, i + 1)) <= lim) return arr.slice(i);
      }
      return arr;
    };
    if (list.length > 10) list = cut(list);
    if (list.length > 10) list = cut(list.slice().reverse()).reverse();
    return list;
  }

  /**
   * 閉じた線が、丸かだ円として見て、手ぶれくらいのゆがみしかないか（つなぎ目の小さなずれは、角とみなさない）。
   * 四角・ひし形・三角・しずく形は、角の所が大きくずれる。目の形（両端がとがった形）は、先の曲がりが急すぎる。どちらも、当てはまらない。
   * { cx, cy, rx, ry, rot, start, way } か null
   */
  function roundOf(pts, soft, L) {
    const f = fair(pts, 9);
    const n = f.length;
    const slack = L.arc * 3.2; // ゆがみのゆるし方（半径との比）
    let mx = 0;
    let my = 0;
    f.forEach((p) => { mx += p[0]; my += p[1]; });
    mx /= n;
    my /= n;
    let xx = 0;
    let xy = 0;
    let yy = 0;
    f.forEach((p) => { const x = p[0] - mx; const y = p[1] - my; xx += x * x; xy += x * y; yy += y * y; });
    /** rot だけ回した向きの、ちょうど入るだ円と比べる */
    const fit = (rot) => {
      const c = Math.cos(rot);
      const s = Math.sin(rot);
      const q = f.map((p) => [(p[0] - mx) * c + (p[1] - my) * s, -(p[0] - mx) * s + (p[1] - my) * c]);
      const us = q.map((p) => p[0]);
      const vs = q.map((p) => p[1]);
      const u0 = Math.min(...us);
      const u1 = Math.max(...us);
      const v0 = Math.min(...vs);
      const v1 = Math.max(...vs);
      const rx = (u1 - u0) / 2;
      const ry = (v1 - v0) / 2;
      const m = Math.min(rx, ry);
      if (m < 8 || m < Math.max(rx, ry) * 0.22 || (rot && m > Math.max(rx, ry) * 0.85)) return null; // 傾いただ円は、細長いときだけ（四角を回して、丸と見まちがえない）
      const ou = (u0 + u1) / 2;
      const ov = (v0 + v1) / 2;
      let far = 0;
      let ss = 0;
      let go = 0;
      let all = 0;
      let last = 0;
      let start = 0;
      q.forEach((p, i) => {
        const x = (p[0] - ou) / rx;
        const y = (p[1] - ov) / ry;
        const e = Math.abs(hyp(x, y) - 1);
        far = Math.max(far, e);
        ss += e * e;
        const t = Math.atan2(y, x);
        if (i) { let d = t - last; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; go += d; all += Math.abs(d); } else start = t;
        last = t;
      });
      const rms = Math.sqrt(ss / n);
      // ひと回りだけしていること・途中で戻っていないこと
      if (Math.abs(go) < 300 * D2R || Math.abs(go) > 420 * D2R || all > Math.abs(go) * 1.15) return null;
      if (rms > Math.max(slack, 4.5 / m) || far > Math.max(0.09 + L.arc * 2.7, 9 / m)) return null;
      return { cx: mx + ou * c - ov * s, cy: my + ou * s + ov * c, rx, ry, rot, start, way: go > 0 ? 1 : -1, rms };
    };
    let th = 0.5 * Math.atan2(2 * xy, xx - yy);
    if (th > Math.PI / 4) th -= Math.PI / 2;
    if (th < -Math.PI / 4) th += Math.PI / 2;
    const up = fit(0);
    const lean = Math.abs(th) > L.slant * D2R ? fit(th) : null; // 傾きが少しなら、まっすぐなだ円にする
    const best = lean && (!up || lean.rms < up.rms * 0.8) ? lean : up;
    if (!best) return null;
    // とがった先：だ円の、その場所の曲がりより、ずっと急に曲がっている所（つなぎ目の近くは、ずれやすいので見ない）
    const bend = 8; // 前後 64 の長さで見る（手ぶれの小さな角を拾わない）
    const cr = Math.cos(best.rot);
    const sr = Math.sin(best.rot);
    for (let i = 8; i < soft.length - 8; i++) {
      const a = turn(dirOf(soft[i - bend], soft[i]), dirOf(soft[i], soft[i + bend]));
      if (a < 50 * D2R) continue;
      const px = soft[i][0] - best.cx;
      const py = soft[i][1] - best.cy;
      const t = Math.atan2((-px * sr + py * cr) / best.ry, (px * cr + py * sr) / best.rx);
      const curve = ((best.rx * Math.sin(t)) ** 2 + (best.ry * Math.cos(t)) ** 2) ** 1.5 / (best.rx * best.ry);
      if (a - Math.min(40 * D2R, (bend * STEP) / curve) > 50 * D2R) return null;
    }
    if (Math.min(best.rx, best.ry) > Math.max(best.rx, best.ry) * (1 - slack * 1.7)) { best.start += best.rot; best.rot = 0; best.rx = best.ry = (best.rx + best.ry) / 2; }
    return best;
  }

  /**
   * 点の列が、1本の直線か弧として見て、手ぶれくらいのずれしかないか。
   * 本物の角があれば、角の所が大きくずれる。同じ所を戻る線も、1本とはみなさない
   */
  function oneCurve(part, L) {
    if (part.length < 8) return false;
    const pl = pathLen(part);
    const f = fair(part, 9);
    const line = fitLine(f);
    if (line.far <= Math.max(3, L.line * pl * 0.4)) return line.len > pathLen(f) * 0.95;
    const arc = fitArc(f);
    return !!arc && arc.far <= Math.max(4, L.arc * pl * 0.5);
  }

  /**
   * 線を、直線・弧・曲線の部分に分ける。
   * { dot } か { ring } か { v: 角と端の点の列, seg: [{ k: 'line'|'arc'|'free', h, pts }] }
   */
  function shapeOf(s, L) {
    const raw = toPts(s.d);
    const w = s.w || 40;
    if (!raw.length) return null;
    if (raw.length === 1 || pathLen(raw) < Math.max(14, w * 0.6)) {
      let x = 0;
      let y = 0;
      raw.forEach((p) => { x += p[0]; y += p[1]; });
      return { dot: [x / raw.length, y / raw.length] };
    }
    let pts = trimHooks(resample(raw, STEP), w);
    // 輪のつなぎ目：書きはじめと書きおわりの近くで、いちばん近い2点を見つけて、そこから先の短いはみ出しを取る
    const gapNow = () => hyp(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
    const near = Math.max(46, w * 1.3);
    if (pathLen(pts) > 260 && gapNow() < near * 2) {
      const m = Math.min(Math.floor(pts.length / 6), Math.round(Math.max(44, w) / STEP));
      let best = { d: gapNow(), i: 0, j: pts.length - 1 };
      for (let i = 0; i <= m; i++) for (let j = pts.length - 1 - m; j < pts.length; j++) { const d = hyp(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) + (i + pts.length - 1 - j) * 0.6; if (d < best.d) best = { d, i, j }; }
      pts = pts.slice(best.i, best.j + 1);
    }
    const len = pathLen(pts);
    // 角を見つける前に、ごく軽くならす（画面のます目のぎざぎざを角と間違えない）
    const soft = pts.length >= 7 ? fair(pts, 5) : pts;
    const cs = corners(soft);
    const gap = gapNow();
    const closed = len > 140 && gap < Math.min(len * 0.12, near);
    // 輪：始めと終わりが近く、角がない（つなぎ目も、とがっていない）
    const k0 = Math.min(6, Math.floor(soft.length / 5));
    const tip = closed && turn(dirOf(soft[soft.length - 1 - k0], soft[soft.length - 1]), dirOf(soft[0], soft[k0])) > 62 * D2R && turn(dirOf(soft[soft.length - 1 - k0 * 2], soft[soft.length - 1 - k0]), dirOf(soft[k0], soft[k0 * 2])) > 80 * D2R;
    const round = closed && roundOf(pts, soft, L);
    if (round) return { ring: round };
    if (closed && !cs.length && !tip) {
      const ring = pts.slice(0, -1);
      ring.push(ring[0].slice());
      return { loop: fair(ring, L.free, true) };
    }
    // 手ぶれを角と間違えていないか：角をなくして、前後を1本の直線か弧にしても、手ぶれのうちに収まるなら、角ではない
    const cut = [0];
    cs.forEach((c, i) => { if (!oneCurve(pts.slice(cut[cut.length - 1], (i + 1 < cs.length ? cs[i + 1] : pts.length - 1) + 1), L)) cut.push(c); });
    cut.push(pts.length - 1);
    const seg = [];
    const v = [pts[0]];
    for (let i = 1; i < cut.length; i++) {
      const part = pts.slice(cut[i - 1], cut[i] + 1);
      const pl = pathLen(part);
      // 手ぶれを取った形で見る（ぎざぎざの大きさに、まっすぐかどうかの判断が左右されない）
      const f = part.length < 5 ? part : fair(part, Math.max(9, L.free * 0.6));
      const line = fitLine(f);
      let q = null;
      if (part.length < 4 || (line.far <= Math.max(3, L.line * pl) && line.len > pathLen(f) * 0.9)) q = { k: 'line', a: line.a, b: line.b, len: pl };
      else {
        // 弧のふくらみが、直線とみなすずれより小さければ直線。ならしたあとの曲線が弧に合えば弧（もう一度整えても、種類が変わらない）
        const flat = (h) => Math.abs(h) * 0.67 <= Math.max(3, L.line * pl);
        const arc = fitArc(f);
        if (arc && arc.far <= Math.max(4, L.arc * pl)) q = flat(arc.h) ? { k: 'line', a: line.a, b: line.b, len: pl } : { k: 'arc', h: arc.h, len: pl };
        else {
          const g = fair(part, L.free);
          const arc2 = fitArc(g);
          q = arc2 && !flat(arc2.h) && arc2.far <= Math.max(4, L.arc * pl) ? { k: 'arc', h: arc2.h, len: pl } : { k: 'free', pts: g, len: pl };
        }
      }
      seg.push(q);
      v.push(part[part.length - 1]);
    }
    // 角：となりあう直線は、その交わる所。片方だけ直線なら、直線の上の、角にいちばん近い所
    const V = v.map((p) => p.slice());
    const foot = (p, a, b) => { const dx = b[0] - a[0]; const dy = b[1] - a[1]; const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1); return [a[0] + dx * t, a[1] + dy * t]; };
    for (let i = 0; i < V.length; i++) {
      const p = seg[i - 1];
      const q = seg[i];
      const pl = p && p.k === 'line' && p.len > 30 ? p : null;
      const ql = q && q.k === 'line' && q.len > 30 ? q : null;
      if (pl && ql) {
        const x = cross(pl.a, pl.b, ql.a, ql.b);
        if (x && hyp(x[0] - v[i][0], x[1] - v[i][1]) < 45) V[i] = x;
      } else if (pl || ql) V[i] = foot(v[i], (pl || ql).a, (pl || ql).b);
    }
    return { v: V, seg, from: v, closed };
  }
  /** 2本の直線が交わる所（ほぼ平行なら null） */
  function cross(a, b, c, d) {
    const x1 = b[0] - a[0];
    const y1 = b[1] - a[1];
    const x2 = d[0] - c[0];
    const y2 = d[1] - c[1];
    const det = x1 * y2 - y1 * x2;
    if (Math.abs(det) < 0.2 * hyp(x1, y1) * hyp(x2, y2)) return null;
    const t = ((c[0] - a[0]) * y2 - (c[1] - a[1]) * x2) / det;
    return [a[0] + x1 * t, a[1] + y1 * t];
  }

  /** 曲線の両端を A・B に移す：端の動きを、線の長さに合わせて少しずつ分ける（大きさや向きは、変えない） */
  function moveEnds(pts, A, B) {
    const n = pts.length;
    const L = pathLen(pts) || 1;
    const ax = A[0] - pts[0][0];
    const ay = A[1] - pts[0][1];
    const bx = B[0] - pts[n - 1][0];
    const by = B[1] - pts[n - 1][1];
    let run = 0;
    return pts.map((p, i) => {
      if (i) run += hyp(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const t = run / L;
      return [p[0] + ax * (1 - t) + bx * t, p[1] + ay * (1 - t) + by * t];
    });
  }

  /** 部分に分けた線を、点の列に戻す。角は、同じ点を2つ置いて、丸めずにとがらせる（線の描き方は、点のまん中を通る曲線なので） */
  function draw(sh) {
    if (sh.dot) return [sh.dot];
    if (sh.ring) {
      const { cx, cy, rx, ry, start, way } = sh.ring;
      const c = Math.cos(sh.ring.rot);
      const s = Math.sin(sh.ring.rot);
      const n = clamp(Math.ceil((Math.PI * (rx + ry)) / 20), 16, 160);
      const out = [];
      for (let i = 0; i <= n; i++) { const t = start + (way * 2 * Math.PI * i) / n; const x = rx * Math.cos(t); const y = ry * Math.sin(t); out.push([cx + x * c - y * s, cy + x * s + y * c]); }
      return out;
    }
    if (sh.loop) return resample(sh.loop, 18);
    const out = [];
    sh.seg.forEach((q, i) => {
      const a = sh.v[i];
      const b = sh.v[i + 1];
      let part;
      if (q.k === 'line') part = [a, b];
      else if (q.k === 'arc') {
        const f = sh.from[i];
        const g = sh.from[i + 1];
        const c = hyp(g[0] - f[0], g[1] - f[1]) || 1;
        // 半円より大きい弧は、端が少し動いただけで大きさが変わらないように、元の弧をずらす
        part = Math.abs(q.h) > c * 0.55 ? moveEnds(arcPts(f, g, q.h), a, b) : arcPts(a, b, (q.h * hyp(b[0] - a[0], b[1] - a[1])) / c);
      } else { part = resample(moveEnds(q.pts, a, b), 18); part[0] = a; part[part.length - 1] = b; }
      part.forEach((p) => out.push(p)); // 角の点は、前の部分の終わりと次の部分の始まりで、2つになる
    });
    return out;
  }

  // ───── 文字の全部の線をそろえる ─────
  /**
   * 文字の線を整える。strokes … [{ w, d, mir?, rep? }]。opts.level … 0 弱め・1 ふつう・2 強め。
   * opts.only … この番号の線だけを動かす（描いたすぐあとに整えるとき。ほかの線には、合わせるだけ）
   */
  function tidy(strokes, opts) {
    opts = opts || {};
    const L = LEVELS[clamp(opts.level == null ? 1 : Math.round(opts.level), 0, 2)];
    const only = opts.only == null ? -1 : opts.only;
    const list = (strokes || []).map((s, i) => (only < 0 || i === only ? shapeOf(s, L) : shapeOf(s, LEVELS[0])));
    // 動かせる点（角と端）
    const node = [];
    list.forEach((sh, i) => {
      if (!sh || !sh.v) return;
      const free = only < 0 || i === only;
      // p … 整えた点・o … 手で描いた点（直線にすると端が少し動くので、つながっていたかは、描いた点でも見る）
      sh.n = sh.v.map((p, j) => { node.push({ p: p.slice(), o: sh.from[j], m: free ? 1 : 0, i, end: j === 0 || j === sh.v.length - 1 }); return node.length - 1; });
    });
    const rule = [];
    const P = (k) => node[k].p;
    const O = (k) => node[k].o;
    const gapOf = (a, b) => Math.min(hyp(P(a)[0] - P(b)[0], P(a)[1] - P(b)[1]), hyp(O(a)[0] - O(b)[0], O(a)[1] - O(b)[1]));
    // 直線の向き：横・縦・斜め45度に近ければ、ぴったりに
    const lines = [];
    list.forEach((sh, i) => {
      if (!sh || !sh.v) return;
      sh.seg.forEach((q, j) => {
        const a = sh.n[j];
        const b = sh.n[j + 1];
        const len = hyp(P(b)[0] - P(a)[0], P(b)[1] - P(a)[1]);
        if (len < 30 || q.k === 'free') return;
        let deg = (dirOf(P(a), P(b)) / D2R + 360) % 180;
        const near = [0, 45, 90, 135, 180].reduce((m, t) => (Math.abs(t - deg) < Math.abs(m - deg) ? t : m), 0);
        const lim = (near % 90 === 0 ? L.slant : L.diag) * (q.k === 'arc' ? 0.6 : 1) * (len < 90 ? 1.35 : 1);
        const snap = Math.abs(near - deg) <= lim ? near % 180 : null;
        deg %= 180;
        const o = { a, b, len, deg, snap, i, k: q.k };
        if (q.k === 'line') lines.push(o);
        if (snap != null) rule.push({ t: 'dir', a, b, x: Math.cos(snap * D2R), y: Math.sin(snap * D2R) });
      });
      if (sh.closed && (sh.n.length > 2 || sh.seg[0].k !== 'line')) rule.push({ t: 'same', a: sh.n[0], b: sh.n[sh.n.length - 1] });
    });
    // ほぼ平行な斜めの線は、平行に
    const slope = lines.filter((o) => o.snap == null).sort((p, q) => p.deg - q.deg);
    for (let i = 0; i < slope.length;) {
      let j = i + 1;
      while (j < slope.length && slope[j].deg - slope[i].deg <= L.slant * 0.8) j++;
      const g = slope.slice(i, j);
      if (g.length > 1) {
        const w = g.reduce((s, o) => s + o.len, 0);
        const deg = g.reduce((s, o) => s + o.deg * o.len, 0) / w;
        g.forEach((o) => rule.push({ t: 'dir', a: o.a, b: o.b, x: Math.cos(deg * D2R), y: Math.sin(deg * D2R) }));
      }
      i = j;
    }
    // 近い端どうしをつなぐ・端を、ほかの線の上にのせる
    const reach = (i, j) => ((strokes[i].w || 40) + (strokes[j].w || 40)) / 2 + L.join; // 線の端は丸いので、太さの分まで離れていても、触れて見える
    const tied = new Set();
    const ends = node.map((o, k) => k).filter((k) => node[k].end);
    const pairs = [];
    // その端が、直線の途中に当たっているか（端どうしをつなぐより、途中に当てるほうが近いとき）
    const onLine = (a, i) => {
      const sh = list[i];
      if (!sh || !sh.v) return null;
      let best = null;
      sh.seg.forEach((q, j) => {
        if (q.k !== 'line') return;
        [P, O].forEach((at) => {
          const p = at(a);
          const A = at(sh.n[j]);
          const B = at(sh.n[j + 1]);
          const dx = B[0] - A[0];
          const dy = B[1] - A[1];
          const l = hyp(dx, dy) || 1;
          const t = ((p[0] - A[0]) * dx + (p[1] - A[1]) * dy) / (l * l);
          if (t < 0 || t > 1) return;
          const off = ((p[0] - A[0]) * dy - (p[1] - A[1]) * dx) / l;
          const d = Math.abs(off);
          if (best && d >= best.d) return;
          // もう線を越えているか（反対側から来た線の、はみ出し）
          const own = list[node[a].i];
          const k = own.n.indexOf(a);
          const q2 = at(k === 0 ? own.n[1] : own.n[k - 1]);
          const off2 = ((q2[0] - A[0]) * dy - (q2[1] - A[1]) * dx) / l;
          best = { d, j, t, rim: Math.min(t, 1 - t) * l, past: off * off2 < 0 };
        });
      });
      return best;
    };
    ends.forEach((a, x) => {
      node.forEach((o, b) => {
        if (o.i === node[a].i || (o.end && ends.indexOf(b) <= x)) return;
        const d = gapOf(a, b);
        const lim = reach(node[a].i, o.i);
        if (d > lim) return;
        // 短い棒の途中に当たる線を、棒の端に寄せない
        const m = onLine(a, o.i);
        if (m && m.d < d * 0.5 && m.rim > Math.max(14, lim * 0.45)) return;
        const m2 = o.end ? onLine(b, node[a].i) : null;
        if (m2 && m2.d < d * 0.5 && m2.rim > Math.max(14, lim * 0.45)) return;
        pairs.push([d, a, b]);
      });
    });
    pairs.sort((p, q) => p[0] - q[0]).forEach(([, a, b]) => { if (tied.has(a + '/' + node[b].i) || tied.has(b + '/' + node[a].i)) return; tied.add(a + '/' + node[b].i); tied.add(b + '/' + node[a].i); rule.push({ t: 'same', a, b }); });
    ends.forEach((a) => {
      list.forEach((sh, i) => {
        if (!sh || i === node[a].i || tied.has(a + '/' + i)) return;
        const lim = reach(node[a].i, i);
        // 直線の途中：届いていなければ線の上まで伸ばし、少しだけはみ出していれば引っこめる（はっきり突き出た線は、そのまま）
        const m = onLine(a, i);
        if (m && m.d <= (m.past ? lim * 0.6 : lim)) { tied.add(a + '/' + i); rule.push({ t: 'on', p: a, a: sh.n[m.j], b: sh.n[m.j + 1], s: m.t }); return; }
        if (m && m.past && m.d <= lim) return;
        // 曲線・輪の上：形が決まったあとで、いちばん近い所へ
        rule.push({ t: 'touch', p: a, i, lim });
      });
    });
    // 左右対称に描いた線：まん中の線（x＝500）に近い端は、まん中へ（写しとつながる）
    ends.forEach((a) => { if (strokes[node[a].i].mir && Math.abs(P(a)[0] - SIZE / 2) <= (strokes[node[a].i].w || 40) / 2 + L.join) rule.push({ t: 'x', a, v: SIZE / 2 }); });
    // ほぼそろった端：横の線どうしの左右の端・縦の線どうしの上下の端
    const flat = lines.filter((o) => o.snap === 0);
    const up = lines.filter((o) => o.snap === 90);
    const line2 = (arr, ax) => {
      const e = [];
      arr.forEach((o) => [o.a, o.b].forEach((k) => { if (node[k].end) e.push(k); }));
      e.sort((p, q) => P(p)[ax] - P(q)[ax]);
      for (let i = 1; i < e.length; i++) if (P(e[i])[ax] - P(e[i - 1])[ax] <= L.align && node[e[i]].i !== node[e[i - 1]].i) rule.push({ t: 'even', a: e[i - 1], b: e[i], ax });
    };
    line2(flat, 0);
    line2(up, 1);

    solve(node, rule, 160);
    list.forEach((sh) => { if (sh && sh.v) sh.v = sh.n.map((k) => node[k].p); });
    // 曲線の上にのせる端
    const touch = rule.filter((r) => r.t === 'touch');
    if (touch.length) {
      const shape = new Map();
      touch.forEach((r) => {
        const sh = list[r.i];
        if (!node[r.p].m) return;
        if (!shape.has(r.i)) shape.set(r.i, resample(draw(sh), 5));
        let best = null;
        const pts = shape.get(r.i);
        if (pts.length < 3) return;
        pts.forEach((q, j) => { const d = hyp(q[0] - P(r.p)[0], q[1] - P(r.p)[1]); if (!best || d < best.d) best = { d, q, j }; });
        if (!best || best.d > r.lim) return;
        const own = list[node[r.p].i];
        // その端が、もう決まりで動けない（ほかの線とつながっている・向きが決まっている）ときは、その向きのまま伸び縮みさせる
        const at = own.n.indexOf(r.p);
        const nb = at === 0 ? own.n[1] : own.n[own.n.length - 2];
        const dirRule = rule.find((x) => x.t === 'dir' && ((x.a === r.p && x.b === nb) || (x.b === r.p && x.a === nb)));
        if (dirRule) {
          const p0 = P(r.p);
          let hit = null;
          pts.forEach((q) => { const off = Math.abs((q[0] - p0[0]) * dirRule.y - (q[1] - p0[1]) * dirRule.x); const along = Math.abs((q[0] - p0[0]) * dirRule.x + (q[1] - p0[1]) * dirRule.y); if (off < 4 && along <= r.lim * 1.4 && (!hit || along < hit.along)) hit = { along, q }; });
          if (hit) { const s = (hit.q[0] - p0[0]) * dirRule.x + (hit.q[1] - p0[1]) * dirRule.y; p0[0] += dirRule.x * s; p0[1] += dirRule.y * s; }
        } else { P(r.p)[0] = best.q[0]; P(r.p)[1] = best.q[1]; }
      });
    }
    return strokes.map((s, i) => {
      if (!list[i] || (only >= 0 && i !== only)) return s;
      const o = Object.assign({}, s, { d: toD(draw(list[i])) });
      return o;
    });
  }
  /** 決まりを、少しずつ全部に合わせる（1つずつ直すのを、くり返す） */
  function solve(node, rule, times) {
    const part = (a, b) => { const s = node[a].m + node[b].m; return s ? [node[a].m / s, node[b].m / s] : [0, 0]; };
    for (let k = 0; k < times; k++) {
      let most = 0;
      rule.forEach((r) => {
        if (r.t === 'dir') {
          const [ma, mb] = part(r.a, r.b);
          const A = node[r.a].p;
          const B = node[r.b].p;
          const off = (B[0] - A[0]) * -r.y + (B[1] - A[1]) * r.x; // 向きからのずれ
          A[0] += -r.y * off * ma; A[1] += r.x * off * ma;
          B[0] -= -r.y * off * mb; B[1] -= r.x * off * mb;
          most = Math.max(most, Math.abs(off));
        } else if (r.t === 'same' || r.t === 'even') {
          const [ma, mb] = part(r.a, r.b);
          const A = node[r.a].p;
          const B = node[r.b].p;
          (r.t === 'even' ? [r.ax] : [0, 1]).forEach((x) => { const e = B[x] - A[x]; A[x] += e * ma; B[x] -= e * mb; most = Math.max(most, Math.abs(e)); });
        } else if (r.t === 'x') {
          if (!node[r.a].m) return;
          most = Math.max(most, Math.abs(node[r.a].p[0] - r.v));
          node[r.a].p[0] = r.v;
        } else if (r.t === 'on') {
          const p = node[r.p].p;
          const A = node[r.a].p;
          const B = node[r.b].p;
          const dx = B[0] - A[0];
          const dy = B[1] - A[1];
          const l = hyp(dx, dy) || 1;
          const off = ((p[0] - A[0]) * -dy + (p[1] - A[1]) * dx) / l;
          const nx = -dy / l;
          const ny = dx / l;
          const s = r.s;
          const wp = node[r.p].m;
          const wa = node[r.a].m * (1 - s) * (1 - s);
          const wb = node[r.b].m * s * s;
          const sum = wp + wa + wb;
          if (!sum) return;
          p[0] -= (nx * off * node[r.p].m) / sum; p[1] -= (ny * off * node[r.p].m) / sum;
          A[0] += (nx * off * node[r.a].m * (1 - s)) / sum; A[1] += (ny * off * node[r.a].m * (1 - s)) / sum;
          B[0] += (nx * off * node[r.b].m * s) / sum; B[1] += (ny * off * node[r.b].m * s) / sum;
          most = Math.max(most, Math.abs(off));
        }
      });
      if (most < 0.05) break;
    }
  }

  /** 1本だけを直す。how … 'line' 角と角の間を、まっすぐに ・ 'curve' 全体を、なめらかな曲線に */
  function fix(s, how) {
    const pts = resample(toPts(s.d), STEP);
    if (pts.length < 3) return s;
    const w = s.w || 40;
    if (how === 'line') {
      const list = trimHooks(pts, w);
      const sh = shapeOf(Object.assign({}, s, { d: toD(list) }), Object.assign({}, LEVELS[2], { line: 9 }));
      if (!sh || sh.dot) return s;
      // 輪は、角が見つからなければ、そのまま（まっすぐにできる所がない）
      if (sh.ring || sh.loop) return s;
      // 角のない曲がった線は、始めと終わりを結ぶ
      sh.seg = sh.seg.map((q) => ({ k: 'line', len: q.len }));
      const node = sh.v.map((p) => ({ p: p.slice(), m: 1 }));
      const rule = [];
      for (let i = 1; i < node.length; i++) {
        const deg = (dirOf(node[i - 1].p, node[i].p) / D2R + 360) % 180;
        const near = [0, 45, 90, 135, 180].reduce((m, t) => (Math.abs(t - deg) < Math.abs(m - deg) ? t : m), 0);
        if (Math.abs(near - deg) <= LEVELS[1].slant) rule.push({ t: 'dir', a: i - 1, b: i, x: Math.cos(near * D2R), y: Math.sin(near * D2R) });
      }
      if (sh.closed && node.length > 2) rule.push({ t: 'same', a: 0, b: node.length - 1 });
      solve(node, rule, 160);
      sh.v = node.map((o) => o.p);
      return Object.assign({}, s, { d: toD(draw(sh)) });
    }
    const closed = hyp(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]) < Math.max(46, w * 1.3) && pathLen(pts) > 300;
    if (closed) {
      const ring = pts.slice(0, -1);
      ring.push(ring[0].slice());
      return Object.assign({}, s, { d: toD(resample(smooth(ring, 34, true), 18)) });
    }
    return Object.assign({}, s, { d: toD(resample(smooth(trimHooks(pts, w), 34, false), 18)) });
  }
  /** 手ぶれの大きさを測らずに、はっきりならす（「なめらかに」を押したとき。押すたびに、もう少しなめらかになる） */
  function smooth(pts, tol, closed) {
    const n = pts.length;
    if (n < 5) return pts.map((p) => p.slice());
    const m = n - 1;
    const pad = closed ? Math.min(m, 40) : 0;
    const ext = [];
    if (closed) for (let i = -pad; i < m + pad; i++) ext.push(pts[((i % m) + m) % m]);
    const src = closed ? ext : pts;
    let best = pts;
    for (let e = 4; e <= 8; e += 0.5) {
      const xs = whittaker(src.map((p) => p[0]), Math.pow(10, e), !closed);
      const ys = whittaker(src.map((p) => p[1]), Math.pow(10, e), !closed);
      let q = [];
      if (closed) { for (let i = 0; i < m; i++) q.push([xs[i + pad], ys[i + pad]]); q.push(q[0].slice()); } else q = xs.map((x, i) => [x, ys[i]]);
      let far = 0;
      for (let i = 0; i < n; i++) far = Math.max(far, hyp(q[i][0] - pts[i][0], q[i][1] - pts[i][1]));
      if (far > tol && best !== pts) break;
      best = q;
      if (far > tol) break;
    }
    return best;
  }

  // ───── 書き順 ─────
  const flip = (d) => { const o = []; for (let i = d.length - 2; i >= 0; i -= 2) o.push(d[i], d[i + 1]); return o; };
  /** まん中の線（x＝500）の上にあって、写しと重なる線か */
  const onAxis = (s) => { for (let i = 0; i < s.d.length; i += 2) if (Math.abs(s.d[i] - SIZE / 2) > (s.w || 40) / 2) return false; return true; };
  /**
   * 書き順の1画ずつ [{ d, w, i（線の番号）, c（0 … 元の線・1 … 写し） }]。線の配列の順が、書く順。点の列の向きが、書く向き。
   * 左右対称に描いた線は、元の線と写しの2画と数える（まん中の線の上にあって、写しと重なる線は1画）
   */
  function kaku(strokes) {
    const out = [];
    (strokes || []).forEach((s, i) => {
      NS.Sigil.strokeCopies(s).forEach((d, c) => { if (c && s.mir && !(s.rep > 1) && onAxis(s)) return; out.push({ d, w: s.w, i, c }); });
    });
    return out;
  }
  /**
   * 書く順と向きを決め直す。picks … [{ k: kaku() の番号, back: 向きを逆にする }] を、1番目から順に。
   * 選ばなかった画は、今の順のまま、うしろに付ける。左右対称の組は、順が続いていて向きも同じなら、左右対称のまま残す。
   */
  function reorder(strokes, picks) {
    const all = kaku(strokes);
    const seen = new Set(picks.map((p) => p.k));
    const seq = picks.filter((p) => all[p.k]).map((p) => ({ q: all[p.k], back: !!p.back }));
    all.forEach((q, k) => { if (!seen.has(k)) seq.push({ q, back: false }); });
    const out = [];
    for (let i = 0; i < seq.length; i++) {
      const { q, back } = seq[i];
      const s = strokes[q.i];
      const next = seq[i + 1];
      const d = back ? flip(q.d) : q.d.slice();
      if (s.mir && !(s.rep > 1)) {
        if (onAxis(s)) { out.push(Object.assign({}, s, { d })); continue; }
        if (next && next.q.i === q.i && next.back === back) { out.push(Object.assign({}, s, { d })); i++; continue; }
      }
      out.push({ w: s.w, d });
    }
    return out;
  }
  const rnd = (v) => Math.round(v * 10) / 10;
  /** 画の番号を置く所（書きはじめのすぐ横。線とほかの番号に、できるだけ重ねない）。[{ n, x, y }] */
  function numberAt(list, size) {
    const r = size * 0.5;
    const cloud = list.map((q) => ({ w: q.w || 40, pts: resample(toPts(q.d), 14) }));
    const put = [];
    list.forEach((q, k) => {
      const p = cloud[k].pts;
      const a = p[0];
      const b = p[Math.min(p.length - 1, 5)];
      const back = p.length > 1 ? Math.atan2(a[1] - b[1], a[0] - b[0]) : -Math.PI * 0.75;
      const wide = String(k + 1).length > 1 ? r * 1.25 : r;
      let best = null;
      [1, 1.4, 1.85].forEach((far) => {
        for (let t = 0; t < 12; t++) {
          const off = (t % 2 ? 1 : -1) * Math.ceil(t / 2) * 30;
          const ang = back + off * D2R;
          const dist = ((q.w || 40) / 2 + r + 4) * far;
          const x = a[0] + Math.cos(ang) * dist;
          const y = a[1] + Math.sin(ang) * dist;
          let cost = (Math.abs(off) / 180) * 0.7 + (far - 1) * 0.9;
          cloud.forEach((c) => {
            let m = Infinity;
            c.pts.forEach((z) => { const e = (z[0] - x) ** 2 + (z[1] - y) ** 2; if (e < m) m = e; });
            const room = Math.sqrt(m) - c.w / 2;
            if (room < wide) cost += Math.min(1.6, ((wide - room) / wide) * 1.6);
          });
          put.forEach((z) => { const e = hyp(z.x - x, z.y - y); if (e < size * 1.05) cost += 3 * (1 - e / (size * 1.05)) + 0.6; });
          [[x - wide, 0], [y - r, 0]].forEach(([v]) => { if (v < 4) cost += (4 - v) / 20; });
          [[x + wide], [y + r]].forEach(([v]) => { if (v > SIZE - 4) cost += (v - SIZE + 4) / 20; });
          if (!best || cost < best.cost) best = { cost, x, y };
        }
      });
      put.push({ n: k + 1, x: rnd(best.x), y: rnd(best.y) });
    });
    return put;
  }
  /** 書く向きの矢印（線のまん中を通る細い線と、先の矢じり）。{ line: 点の列, head: 点の列 } か、点のように短ければ null */
  function arrowOf(q, head) {
    const p = resample(toPts(q.d), 6);
    if (p.length < 7) return null;
    const h = head || 34;
    const tip = p[p.length - 1];
    let j = p.length - 1;
    while (j > 0 && hyp(p[j][0] - tip[0], p[j][1] - tip[1]) < h) j--;
    const a = Math.atan2(tip[1] - p[j][1], tip[0] - p[j][0]);
    const wing = (t) => [tip[0] - Math.cos(a + t) * h, tip[1] - Math.sin(a + t) * h];
    const A = wing(0.5);
    const B = wing(-0.5);
    return { line: toD(p), head: [A, tip, B].map((z) => [rnd(z[0]), rnd(z[1])]) };
  }
  /** 1画を動かして見せる時間（ミリ秒）。長い線ほど長く。画と画の間は、少しあける */
  const PAUSE = 260;
  const timeOf = (q) => clamp(pathLen(toPts(q.d)) / 0.85, 260, 1400);

  const INK = { ink: '#2a2521', now: '#b4452c', later: '#e0d9cc', line: '#d8d0c2', sub: '#6f675d' };
  /** 1つの画の SVG */
  const strokeSvg = (q, color) => `<path d="${NS.Sigil.strokeD(q.d)}" stroke="${color}" stroke-width="${q.w}"/>`;
  /** 番号と向きの矢印を重ねた、文字の全体の SVG（1000×1000 の中身） */
  function orderBody(list, opts) {
    opts = opts || {};
    const size = opts.size || 66;
    const now = opts.now || INK.now;
    let s = list.map((q) => strokeSvg(q, opts.ink || INK.ink)).join('');
    if (opts.fade !== false) s = `<g opacity="${opts.fade || 0.28}">${s}</g>`;
    list.forEach((q) => {
      const a = arrowOf(q);
      if (!a) return;
      s += `<path d="${NS.Sigil.strokeD(a.line)}" stroke="${now}" stroke-width="8"/><path d="M${a.head[0].join(' ')}L${a.head[1].join(' ')}L${a.head[2].join(' ')}" stroke="${now}" stroke-width="8"/>`;
    });
    numberAt(list, size).forEach((m) => { s += `<text x="${m.x}" y="${m.y}" font-size="${size}" font-weight="700" text-anchor="middle" dominant-baseline="central" fill="${now}" stroke="${opts.halo || '#fffdf8'}" stroke-width="12" paint-order="stroke">${m.n}</text>`; });
    return s;
  }
  /** 書き順の図：はじめに全体（番号と矢印つき）、そのあと1画ずつ（もう書いた画は黒・いま書く画は赤・これから書く画はうすく） */
  function orderSvg(g, opts) {
    opts = opts || {};
    const esc = NS.Sigil.esc;
    const list = kaku(g.strokes);
    const n = list.length;
    const cell = 190;
    const gap = 16;
    const pad = 28;
    const big = cell * 2 + gap + 34;
    const top = 74;
    const cols = Math.max(2, Math.min(opts.cols || 5, Math.max(2, Math.ceil(n / 2))));
    const right = pad + big + gap * 1.5;
    // 1画ずつの図は、全体の図の右に2段、入りきらない分は下に続ける
    const spot = (k) => {
      if (k < cols * 2) return { x: right + (k % cols) * (cell + gap), y: top + Math.floor(k / cols) * (cell + gap + 34) };
      const c2 = Math.max(2, Math.floor((right - pad + cols * (cell + gap)) / (cell + gap)));
      const m = k - cols * 2;
      return { x: pad + (m % c2) * (cell + gap), y: top + 2 * (cell + gap + 34) + Math.floor(m / c2) * (cell + gap + 34) };
    };
    const W = right + cols * (cell + gap) - gap + pad;
    let H = top + big + pad;
    const frame = (x, y, z) => `<rect x="${rnd(x)}" y="${rnd(y)}" width="${z}" height="${z}" rx="${z * 0.06}" fill="#fffdf8" stroke="${INK.line}" stroke-width="1.6"/>` +
      `<path d="M${rnd(x + z / 2)} ${rnd(y + 8)}V${rnd(y + z - 8)}M${rnd(x + 8)} ${rnd(y + z / 2)}H${rnd(x + z - 8)}" stroke="${INK.line}" stroke-width="1.2" stroke-dasharray="5 6"/>`;
    const place = (x, y, z, inner) => `<g transform="translate(${rnd(x)} ${rnd(y)}) scale(${(z / SIZE).toFixed(5)})">${inner}</g>`;
    let body = `<text x="${pad + 2}" y="${pad + 24}" font-size="26" font-weight="700" fill="${INK.ink}" stroke="none">${esc((g.ch ? `「${g.ch}」の書き順` : '書き順') + `（${n}画）`)}${g.name ? `<tspan font-size="18" font-weight="400" fill="${INK.sub}" dx="14">${esc(Array.from(g.name).slice(0, 20).join(''))}</tspan>` : ''}</text>`;
    body += frame(pad, top, big) + place(pad, top, big, orderBody(list, { size: 60 }));
    list.forEach((q, k) => {
      const at = spot(k);
      body += frame(at.x, at.y, cell);
      const later = list.slice(k + 1).map((z) => strokeSvg(z, INK.later)).join('');
      const done = list.slice(0, k).map((z) => strokeSvg(z, INK.ink)).join('');
      body += place(at.x, at.y, cell, later + done + strokeSvg(q, INK.now) + (pathLen(toPts(q.d)) > q.w * 0.8 ? `<circle cx="${q.d[0]}" cy="${q.d[1]}" r="${Math.max(9, q.w * 0.24)}" fill="#fffdf8" stroke="none"/>` : '')); // 白い点は、書きはじめ（点だけの画には付けない）
      body += `<text x="${rnd(at.x + cell / 2)}" y="${rnd(at.y + cell + 25)}" font-size="20" text-anchor="middle" fill="${INK.sub}" stroke="none">${k + 1}</text>`;
      H = Math.max(H, at.y + cell + 34 + pad);
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${rnd(W)} ${rnd(H)}" width="${rnd(W)}" height="${rnd(H)}"><rect width="${rnd(W)}" height="${rnd(H)}" fill="#fffdf8"/>` +
      `<g fill="none" stroke-linecap="round" stroke-linejoin="round" font-family="'Noto Sans JP','Hiragino Sans','Yu Gothic',sans-serif">${body}</g></svg>`;
  }

  /** 描いた線の、見た目の範囲（太さと、左右対称の写しも入れる）。線がなければ null */
  function bounds(strokes) {
    let b = null;
    kaku(strokes).forEach((q) => {
      const h = (q.w || 0) / 2;
      for (let i = 0; i < q.d.length; i += 2) {
        const x = q.d[i];
        const y = q.d[i + 1];
        if (!b) b = { x0: x - h, x1: x + h, y0: y - h, y1: y + h };
        else { b.x0 = Math.min(b.x0, x - h); b.x1 = Math.max(b.x1, x + h); b.y0 = Math.min(b.y0, y - h); b.y1 = Math.max(b.y1, y + h); }
      }
    });
    return b;
  }
  const shift = (s, dx, dy) => Object.assign({}, s, { d: s.d.map((v, i) => Math.round(v + (i % 2 ? dy : dx))) });
  /** 文字を、枠のまん中に置く（大きさは変えない）。左右対称に描いた線があるときは、まん中の線からずらさない（上下だけ） */
  function center(strokes) {
    const b = bounds(strokes);
    if (!b) return strokes;
    const dx = strokes.some((s) => s.mir) ? 0 : SIZE / 2 - (b.x0 + b.x1) / 2;
    const dy = SIZE / 2 - (b.y0 + b.y1) / 2;
    if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return strokes;
    return strokes.map((s) => shift(s, dx, dy));
  }

  NS.Tidy = { LEVELS, PAUSE, resample, whittaker, fair, corners, fitLine, fitCircle, fitArc, arcPts, shapeOf, draw, tidy, fix, kaku, reorder, flip, numberAt, arrowOf, timeOf, orderBody, orderSvg, bounds, shift, center };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
