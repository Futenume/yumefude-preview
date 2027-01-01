if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 地図に貼った画像
 *
 * 自分で描いた地図や、ほかの場所で作った・ダウンロードした地図の画像を、地図そのものとして使うための部品。
 * 素材として置くのではなく、地図の地面の代わりに敷く。その上に、町・道・国の範囲・地名を置いたり、
 * 距離を測ったりできる（夢筆のふだんの地図の機能が、そのまま使える）。
 *
 * ・画像は、作品といっしょに、その人の端末にだけ保存する（どこにも送らない）。
 * ・保存に入れる前に、長い辺を MAX_SIDE まで縮める（端末の保存を食いつぶさないため）。
 * ・地図のマス目は、画像の縦横の比に合わせて決める（gridFor）。画像は比を保ったまま、まん中に収める（fit）。
 *
 * 地図データの形： map.photo = { src, w, h, op, show }
 *   src  ：画像そのもの（data:image/...;base64,...）
 *   w, h ：画像の画素の大きさ（縮めたあと）
 *   op   ：濃さ 0.2〜1（1 ＝そのまま。薄くすると、下の地形をなぞれる）
 *   show ：false なら、いまは出さない（消さずにしまっておく）
 */
(function (NS) {
  'use strict';

  /** 受け付ける画像の種類 */
  const TYPES = ['image/png', 'image/jpeg', 'image/webp'];
  /** 読み込むファイルの上限（これより大きいものは、読む前に断る） */
  const MAX_FILE = 24 * 1024 * 1024;
  /** 保存するとき、長い方の辺をここまで縮める */
  const MAX_SIDE = 2600;
  /** 保存する画像（文字にしたもの）の上限 */
  const MAX_BYTES = 6 * 1024 * 1024;
  /** 画像に合わせる地図のマス目 */
  const LONG = 300;
  const SHORT_MIN = 90;
  const LONG_MAX = 560;

  const SRC_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

  /** 画像のファイルを受け付けられるか。だめなときは、その理由（画面に出す文）を返す */
  function check(file) {
    if (!file) return '画像を選んでください。';
    const type = String(file.type || '').toLowerCase();
    if (!TYPES.includes(type)) return 'PNG・JPEG・WebP の画像を選んでください。';
    if (file.size > MAX_FILE) return `画像が大きすぎます（${size(file.size)}）。${size(MAX_FILE)} までにしてください。`;
    return '';
  }

  /** 大きさを読みやすく（1.2 MB など） */
  function size(n) {
    if (!(n > 0)) return '0 B';
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1).replace(/\.0$/, '') + ' KB';
    return (n / 1024 / 1024).toFixed(1).replace(/\.0$/, '') + ' MB';
  }

  /** 画像の縦横から、地図のマス目を決める（縦横の比はできるだけ保つ。細長すぎるものだけ、短い方をそろえる） */
  function gridFor(w, h) {
    w = Math.max(1, Math.round(w || 0));
    h = Math.max(1, Math.round(h || 0));
    const r = w / h;
    let gw;
    let gh;
    if (r >= 1) {
      gw = LONG;
      gh = Math.round(LONG / r);
      if (gh < SHORT_MIN) { gh = SHORT_MIN; gw = Math.round(SHORT_MIN * r); }
    } else {
      gh = LONG;
      gw = Math.round(LONG * r);
      if (gw < SHORT_MIN) { gw = SHORT_MIN; gh = Math.round(SHORT_MIN / r); }
    }
    return { gw: Math.min(LONG_MAX, Math.max(SHORT_MIN, gw)), gh: Math.min(LONG_MAX, Math.max(SHORT_MIN, gh)), cell: 4 };
  }

  /** 地図の中で、画像を出す四角（縦横の比を保ったまま、はみ出さないように、まん中に収める） */
  function fit(photo, map) {
    const W = (map && map.gw * map.cell) || 0;
    const H = (map && map.gh * map.cell) || 0;
    if (!photo || !(photo.w > 0) || !(photo.h > 0)) return { x: 0, y: 0, w: W, h: H };
    const k = Math.min(W / photo.w, H / photo.h);
    const w = photo.w * k;
    const h = photo.h * k;
    return { x: (W - w) / 2, y: (H - h) / 2, w, h };
  }

  /** 濃さ（0.2〜1） */
  function opacity(photo) {
    const v = photo && photo.op;
    if (!(v > 0)) return 1;
    return Math.min(1, Math.max(0.2, v));
  }

  /** この地図に、いま出す画像があるか */
  function isOn(map) {
    const p = map && map.photo;
    return !!(p && p.src && p.show !== false);
  }

  /** この地図が、画像を持っているか（隠していても true） */
  function has(map) {
    return !!(map && map.photo && map.photo.src);
  }

  /** 保存から読んだ形をそろえる（形が違うもの・大きすぎるものは外す） */
  function norm(photo) {
    if (!photo || typeof photo !== 'object') return null;
    const src = typeof photo.src === 'string' ? photo.src : '';
    if (!SRC_RE.test(src) || src.length > MAX_BYTES) return null;
    const w = Math.round(photo.w);
    const h = Math.round(photo.h);
    if (!(w > 0) || !(h > 0) || w > 20000 || h > 20000) return null;
    const out = { src, w, h };
    const op = Number(photo.op);
    if (op > 0 && op < 1) out.op = Math.max(0.2, Math.round(op * 100) / 100);
    if (photo.show === false) out.show = false;
    return out;
  }

  /**
   * 画像を、いまの座標のまま描く（呼ぶ側で、地図の座標になるように transform をそろえておく）。
   * g：描く所、map：地図、img：読み込んだ画像、op：濃さ（省くと map.photo の濃さ）
   */
  function paint(g, map, img, op) {
    if (!img || !map) return false;
    const r = fit(map.photo, map);
    if (!(r.w > 0) || !(r.h > 0)) return false;
    const a = op == null ? opacity(map.photo) : op;
    g.save();
    g.globalAlpha = Math.min(1, Math.max(0, a));
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    try { g.drawImage(img, r.x, r.y, r.w, r.h); } catch (e) { g.restore(); return false; }
    g.restore();
    return true;
  }

  // ───── ここから下は、ブラウザでだけ動く（画像を読む・縮める） ─────

  /** 画像を読み込む（data URL → HTMLImageElement） */
  function load(src) {
    return new Promise((resolve, reject) => {
      if (typeof Image !== 'function') { reject(new Error('画像を読めません')); return; }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('画像を読めませんでした。ほかの画像で試してください。'));
      img.decoding = 'async';
      img.src = src;
    });
  }

  /** 縮めたあとの大きさ（長い辺を MAX_SIDE まで） */
  function shrunk(w, h) {
    const k = Math.min(1, MAX_SIDE / Math.max(w, h));
    return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)), k };
  }

  /**
   * 選んだファイルを、保存できる形にする（縮めて、文字にする）。
   * 返すもの：{ src, w, h, was: { w, h, bytes }, type }
   */
  async function fromFile(file) {
    const bad = check(file);
    if (bad) throw new Error(bad);
    const url = URL.createObjectURL(file);
    let img;
    try {
      img = await load(url);
    } finally {
      try { URL.revokeObjectURL(url); } catch (e) { /* 消せなくても困らない */ }
    }
    const w0 = img.naturalWidth || img.width;
    const h0 = img.naturalHeight || img.height;
    if (!(w0 > 0) || !(h0 > 0)) throw new Error('画像を読めませんでした。ほかの画像で試してください。');
    const s = shrunk(w0, h0);
    const cv = document.createElement('canvas');
    cv.width = s.w;
    cv.height = s.h;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, s.w, s.h);
    // 地図の線や文字がにじまないよう、まず WebP（使えなければ PNG）。どちらも大きすぎるときは JPEG
    let src = '';
    let type = '';
    const tries = [['image/webp', 0.92], ['image/png', 1], ['image/jpeg', 0.9], ['image/jpeg', 0.78]];
    for (const [t, q] of tries) {
      let out = '';
      try { out = cv.toDataURL(t, q); } catch (e) { out = ''; }
      if (!out || out.indexOf('data:' + t) !== 0) continue;
      src = out;
      type = t;
      if (out.length <= MAX_BYTES) break;
    }
    if (!src) throw new Error('この画像は、保存できる形にできませんでした。ほかの画像で試してください。');
    if (src.length > MAX_BYTES) throw new Error(`この画像は、縮めても大きすぎます（${size(src.length)}）。もっと小さい画像にしてください。`);
    return { src, w: s.w, h: s.h, type, was: { w: w0, h: h0, bytes: file.size } };
  }

  NS.MapPhoto = { TYPES, MAX_FILE, MAX_SIDE, MAX_BYTES, SRC_RE, check, size, gridFor, fit, opacity, isOn, has, norm, paint, load, shrunk, fromFile };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
