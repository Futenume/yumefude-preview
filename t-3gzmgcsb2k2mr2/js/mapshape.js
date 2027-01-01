if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /**
 * 貼った地図の画像から、陸と海の形を読み取る部品（要望 #245 の2つ目）。
 *
 * 画面の部品は js/views/map-shape.js、貼る所は js/mapphoto.js、地形に直す所は js/mapengine.js の newMap（opts.landMask）。
 *
 * 読み取り方は2通り。どちらも、画像をマス目の数まで小さくした点の色（px）だけを見る。
 *   色で分ける（byColour）  ：海の色を1つ決めて、その色に近いマスを海にする。色を塗った地図向け。
 *   外側を海にする（byOutline）：画像の縁から、濃い線にぶつかるまで塗りつぶし、届いた所を海にする。
 *                               白い紙にペンで描いた地図向け。
 * そのあと clean で、小さな点や、文字でできた小さな穴を消す。
 *
 * px は、画面の canvas から取り出した点の色（RGBA が4つずつ並ぶ）。長さは gw*gh*4。
 * 返すマスクは Uint8Array（1＝陸・0＝海）で、長さは gw*gh。
 */
(function (NS) {
  'use strict';

  /** 色の明るさ（0〜1）。人の目の感じ方に合わせる */
  function lum(r, g, b) { return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; }

  /** 2つの色の隔たり（0〜1）。まっすぐな距離を、いちばん遠い色で割る */
  function gap(r1, g1, b1, r2, g2, b2) {
    const dr = r1 - r2; const dg = g1 - g2; const db = b1 - b2;
    return Math.sqrt(dr * dr + dg * dg + db * db) / 441.673;
  }

  /** そのマスの色を取り出す */
  function at(px, i) { const k = i * 4; return [px[k], px[k + 1], px[k + 2]]; }

  /**
   * 画像の中で多い色を、多い順に返す。近い色はひとまとめにする。
   * @returns {Array<{r:number,g:number,b:number,n:number}>}
   */
  function mainColours(px, gw, gh, want) {
    const n = gw * gh;
    const bins = new Map();
    for (let i = 0; i < n; i++) {
      const [r, g, b] = at(px, i);
      // 24段階に丸めてから数える（わずかな違いを同じ色とみなす）
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const o = bins.get(key);
      if (o) { o.n++; o.r += r; o.g += g; o.b += b; } else bins.set(key, { n: 1, r, g, b });
    }
    const list = [...bins.values()].map((o) => ({ r: Math.round(o.r / o.n), g: Math.round(o.g / o.n), b: Math.round(o.b / o.n), n: o.n }));
    list.sort((a, b) => b.n - a.n);
    // 近すぎる色は落とす（並べて選べるようにするため）
    const out = [];
    for (const c of list) {
      if (out.some((o) => gap(o.r, o.g, o.b, c.r, c.g, c.b) < 0.09)) continue;
      out.push(c);
      if (out.length >= (want || 6)) break;
    }
    return out;
  }

  /** 画像の縁のマスの番号（地図の外側はたいてい海なので、海の色をさがすのに使う） */
  function edgeCells(gw, gh) {
    const out = [];
    for (let x = 0; x < gw; x++) { out.push(x); out.push((gh - 1) * gw + x); }
    for (let y = 1; y < gh - 1; y++) { out.push(y * gw); out.push(y * gw + gw - 1); }
    return out;
  }

  /**
   * 海の色のあたりを付ける。画像の縁でいちばん多い色。
   * ただし縁に青っぽい色がそれなりにあれば、そちらを選ぶ（海は青いことが多いため）。
   */
  function guessSea(px, gw, gh) {
    const edge = edgeCells(gw, gh);
    const bins = new Map();
    for (const i of edge) {
      const [r, g, b] = at(px, i);
      const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
      const o = bins.get(key);
      if (o) { o.n++; o.r += r; o.g += g; o.b += b; } else bins.set(key, { n: 1, r, g, b });
    }
    const list = [...bins.values()].map((o) => ({ r: Math.round(o.r / o.n), g: Math.round(o.g / o.n), b: Math.round(o.b / o.n), n: o.n }));
    if (!list.length) return { r: 255, g: 255, b: 255 };
    list.sort((a, b) => b.n - a.n);
    const blue = list.filter((c) => c.b > c.r + 18 && c.b > c.g + 8 && c.n >= edge.length * 0.12);
    const pick = blue.length ? blue[0] : list[0];
    return { r: pick.r, g: pick.g, b: pick.b };
  }

  /**
   * どちらの読み取り方が合うかを決める。
   * 縁がほとんど白っぽく、濃い線がそれなりにあれば「外側を海にする」。
   * @returns {'colour'|'outline'}
   */
  function suggest(px, gw, gh) {
    const edge = edgeCells(gw, gh);
    // 縁が「明るくて、色みのない紙」かどうか（うすい水色の海は、色みがあるので紙とみなさない）
    let pale = 0;
    for (const i of edge) {
      const [r, g, b] = at(px, i);
      const vivid = Math.max(r, g, b) - Math.min(r, g, b);
      if (lum(r, g, b) > 0.82 && vivid < 30) pale++;
    }
    let ink = 0;
    const n = gw * gh;
    for (let i = 0; i < n; i++) { const [r, g, b] = at(px, i); if (lum(r, g, b) < 0.42) ink++; }
    return pale / edge.length > 0.75 && ink / n > 0.012 ? 'outline' : 'colour';
  }

  /**
   * 色で分ける。「海の色にいちばん近いか、ほかの色のほうが近いか」で決める。
   * 決まった隔たりで切らないので、うすい色どうしの地図（水色の海と砂色の陸）でも分かれる。
   *   sea  ：海とみなす色
   *   bias ：分かれめの寄せ方。1 がまん中、大きいほど陸が広く、小さいほど海が広くなる
   *   list ：画像の主な色（mainColours の返り）。無ければその場で数える
   */
  function byColour(px, gw, gh, sea, bias, list) {
    const n = gw * gh;
    const m = new Uint8Array(n);
    const k = Math.max(0.2, Math.min(4, bias == null ? 1 : bias));
    // 海の色から遠い「陸がわの色」だけを残す
    const others = (list || mainColours(px, gw, gh, 8)).filter((c) => gap(c.r, c.g, c.b, sea.r, sea.g, sea.b) >= 0.06);
    if (!others.length) return m; // 海の色しかない＝全部海
    for (let i = 0; i < n; i++) {
      const [r, g, b] = at(px, i);
      const dSea = gap(r, g, b, sea.r, sea.g, sea.b);
      let dLand = 2;
      for (const c of others) {
        const d = gap(r, g, b, c.r, c.g, c.b);
        if (d < dLand) dLand = d;
      }
      m[i] = dSea * k > dLand ? 1 : 0;
    }
    return m;
  }

  /** 分かれめの寄せ方（画面の5段階・左から右へ）。まん中が 1。大きいほど陸が広くなる */
  const BIAS = [0.55, 0.78, 1, 1.32, 1.85];
  const BIAS_LABEL = ['海をとても広く', '海を広く', 'ふつう', '陸を広く', '陸をとても広く'];
  /** 線とみなす暗さ（画面の5段階）。まん中が 0.45 */
  const INK = [0.72, 0.58, 0.45, 0.33, 0.22];
  const INK_LABEL = ['とても薄い線まで', '薄い線まで', 'ふつう', '濃いめの線だけ', 'とても濃い線だけ'];

  /**
   * 画像の縁から塗りつぶして、濃い線にぶつかるまで進む。届いた所が海、届かなかった所が陸。
   * ink は線とみなす暗さ（0〜1・これより暗いと線）。
   */
  function byOutline(px, gw, gh, ink) {
    const n = gw * gh;
    const dark = new Uint8Array(n);
    const t = Math.max(0.05, Math.min(0.95, ink == null ? 0.42 : ink));
    for (let i = 0; i < n; i++) { const [r, g, b] = at(px, i); dark[i] = lum(r, g, b) < t ? 1 : 0; }
    const seen = new Uint8Array(n);
    const q = [];
    for (const i of edgeCells(gw, gh)) if (!dark[i] && !seen[i]) { seen[i] = 1; q.push(i); }
    for (let k = 0; k < q.length; k++) {
      const i = q[k];
      const x = i % gw; const y = (i / gw) | 0;
      if (x > 0 && !seen[i - 1] && !dark[i - 1]) { seen[i - 1] = 1; q.push(i - 1); }
      if (x < gw - 1 && !seen[i + 1] && !dark[i + 1]) { seen[i + 1] = 1; q.push(i + 1); }
      if (y > 0 && !seen[i - gw] && !dark[i - gw]) { seen[i - gw] = 1; q.push(i - gw); }
      if (y < gh - 1 && !seen[i + gw] && !dark[i + gw]) { seen[i + gw] = 1; q.push(i + gw); }
    }
    const m = new Uint8Array(n);
    for (let i = 0; i < n; i++) m[i] = seen[i] ? 0 : 1;
    return m;
  }

  /**
   * つながったかたまりを数える（4方向）。want の値（0か1）のマスだけ。
   * @returns {{id:Int32Array, sizes:number[], edge:boolean[]}} id は -1 が対象外
   */
  function blobs(m, gw, gh, want) {
    const n = gw * gh;
    const id = new Int32Array(n).fill(-1);
    const sizes = [];
    const edge = [];
    const q = [];
    for (let s = 0; s < n; s++) {
      if (m[s] !== want || id[s] >= 0) continue;
      const k = sizes.length;
      id[s] = k; q.length = 0; q.push(s);
      let size = 0; let touches = false;
      for (let p = 0; p < q.length; p++) {
        const i = q[p]; size++;
        const x = i % gw; const y = (i / gw) | 0;
        if (x === 0 || y === 0 || x === gw - 1 || y === gh - 1) touches = true;
        if (x > 0 && m[i - 1] === want && id[i - 1] < 0) { id[i - 1] = k; q.push(i - 1); }
        if (x < gw - 1 && m[i + 1] === want && id[i + 1] < 0) { id[i + 1] = k; q.push(i + 1); }
        if (y > 0 && m[i - gw] === want && id[i - gw] < 0) { id[i - gw] = k; q.push(i - gw); }
        if (y < gh - 1 && m[i + gw] === want && id[i + gw] < 0) { id[i + gw] = k; q.push(i + gw); }
      }
      sizes.push(size); edge.push(touches);
    }
    return { id, sizes, edge };
  }

  /**
   * 読み取ったあとの手直し。
   *   specks ：これより小さい陸のかたまりを消す（マスの数。文字や汚れ）
   *   fill   ：これより小さい、囲まれた海を陸に変える（文字でできた穴。マスの数）
   *   biggest：いちばん大きい陸のかたまりだけ残す
   */
  function clean(m0, gw, gh, opts) {
    const o = opts || {};
    const m = Uint8Array.from(m0);
    const n = gw * gh;
    const specks = o.specks == null ? Math.max(4, Math.round(n / 2200)) : o.specks;
    const fill = o.fill == null ? Math.max(4, Math.round(n / 2200)) : o.fill;
    if (specks > 0 || o.biggest) {
      const L = blobs(m, gw, gh, 1);
      let big = -1;
      for (let k = 0; k < L.sizes.length; k++) if (big < 0 || L.sizes[k] > L.sizes[big]) big = k;
      for (let i = 0; i < n; i++) {
        const k = L.id[i];
        if (k < 0) continue;
        if (o.biggest ? k !== big : L.sizes[k] < specks) m[i] = 0;
      }
    }
    if (fill > 0) {
      const S = blobs(m, gw, gh, 0);
      for (let i = 0; i < n; i++) {
        const k = S.id[i];
        // 画像の縁に届いていない海（囲まれた水たまり）で、小さいものだけ陸に変える
        if (k >= 0 && !S.edge[k] && S.sizes[k] < fill) m[i] = 1;
      }
    }
    return m;
  }

  /** 読み取った形の中身（陸のマスの数・割合・島の数・囲まれた水の数） */
  function stats(m, gw, gh) {
    const n = gw * gh;
    let land = 0;
    for (let i = 0; i < n; i++) if (m[i]) land++;
    const L = blobs(m, gw, gh, 1);
    const S = blobs(m, gw, gh, 0);
    let lakes = 0;
    for (let k = 0; k < S.sizes.length; k++) if (!S.edge[k]) lakes++;
    return { land, sea: n - land, ratio: n ? land / n : 0, islands: L.sizes.length, lakes };
  }

  /** 読み取った形でよいかどうか。陸が無い・多すぎるときは作らせない */
  function usable(st) { return st.land >= 12 && st.ratio > 0.004 && st.ratio < 0.97; }

  NS.MapShape = { lum, gap, mainColours, guessSea, suggest, byColour, byOutline, blobs, clean, stats, usable, BIAS, BIAS_LABEL, INK, INK_LABEL };
})(globalThis.Tsuzuri = globalThis.Tsuzuri || {});
