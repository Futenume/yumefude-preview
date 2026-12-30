if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 地図の地形の絵（陸・海・起伏・波線）を、画面の裏で、手分けして描く。
 *
 * 地形の絵は200万〜500万画素あり、1画素ずつ、色・陰影・海岸からの距離を計算する。画面と同じ所で描くと、指の動きを止めないように
 * 少しずつしか進められず、待つ時間が長くなる。画面とは別の所（Web Worker。js/realwork.js）を2〜3つ開けて、横長の帯に分けて頼む。
 * 計算の式は同じなので、画面の側で描いた絵と、1画素も変わらない。使うのは3か所：
 *   ・地図を開いたとき・作り直したとき（js/views/map.js）
 *   ・拡大して、こまかい地形がいるとき（js/views/map-zoom.js）
 *   ・拡大して、くわしい地図に替わるとき（同じく）
 * 使えないとき（1ファイル版・古いブラウザなど）は、呼んだ側が、画面の側で少しずつ描く
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const ROWS = 60000; // 1回に頼む広さ（画素）。上から順に、少しずつ見えてくるくらいに
  const HOLD = 4; // 作業場ごとに覚えておく地形の数（もとの地図・いまの紙・次の紙・まわりの下絵）
  const REST = 60000; // しばらく使わなければ、片づける（メモリを空ける）
  let off = false; // この端末では使えない
  let count = 0;
  let nap = 0;
  const team = []; // { w 作業場, keys 渡してある地形, n 頼んで、まだ返っていない数 }
  const jobs = new Map(); // 番号 → 頼まれている絵

  const usable = () => !off && typeof Worker === 'function' && /^http/.test(location.protocol) && typeof globalThis.__tsuzuriRealZoom !== 'function';
  /** 画面の裏で動く作業場を1つ開ける。使えない所では、例外を投げる */
  function crew() {
    if (!usable()) throw new Error('別の所では計算できません');
    return new Worker(UI.swURL(new URL('js/realwork.js', location.href).href + (NS.VERSION ? '?v=' + NS.VERSION.id : '')));
  }
  /** 手分けする数。1つは画面のために残す。多くしても、熱くなるばかりで、あまり速くならない */
  const many = () => Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));

  /**
   * 地形の絵を描いてもらう。
   * o … key 地形の版（同じなら、高さと地面を送り直さない）、map・H・B 地図、res こまかさ、w・h 絵の画素の数、x・y 絵の左上の、地図での座標、
   *     mask 陸の形の絵もいるか、raw 画素の列で受け取るか（ふつうは、そのまま貼れる画像）、fields 傾きや海岸からの距離もいるか、
   *     later 急がない絵か（ほかの絵が済んでから）
   * on … band(y0, y1, img, mask) 帯が1つできた ／ done(fields) 全部できた ／ fail(わけ) 描けない
   * 返り値：とりやめる関数。頼めないときは null
   */
  function paint(o, on) {
    if (!usable()) return null;
    try {
      while (team.length < many()) {
        const p = { w: crew(), keys: [], n: 0 }; team.push(p);
        p.w.onmessage = (e) => got(p, e.data || {}); p.w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); lost((e && e.message) || '動きません'); };
      }
    } catch (e) { off = true; close(); return null; }
    const no = ++count; const J = { no, o, on, todo: [], left: o.h, fields: null, asked: false }; const rows = Math.max(8, Math.round(ROWS / o.w));
    for (let y = 0; y < o.h; y += rows) J.todo.push([y, Math.min(o.h, y + rows)]);
    jobs.set(no, J); feed();
    return () => { jobs.delete(no); };
  }
  /** 手のあいている作業場に、次の帯を頼む。2つずつ（受け渡しの間、手があかないように）。新しく頼まれた絵が先 */
  function feed() {
    const pick = () => { const list = [...jobs.values()].filter((j) => j.todo.length).reverse(); return list.find((j) => !j.o.later) || list[0]; };
    for (let k = 0; k < 2; k++) for (const p of team) if (p.n <= k) { const J = pick(); if (J) give(p, J); }
    clearTimeout(nap); if (!jobs.size) nap = setTimeout(close, REST);
  }
  function give(p, J) {
    const o = J.o; const has = p.keys.indexOf(o.key);
    if (has < 0) {
      const { gw, gh, cell, seed, style, region } = o.map; const H = o.H.slice(); const B = o.B.slice();
      p.w.postMessage({ t: 'land', key: o.key, map: { gw, gh, cell, seed, style, region }, H, B, drop: p.keys.length >= HOLD ? p.keys.shift() : null }, [H.buffer, B.buffer]);
    } else p.keys.splice(has, 1);
    p.keys.push(o.key); const [y0, y1] = J.todo.shift(); p.n++;
    p.w.postMessage({ t: 'base', no: J.no, key: o.key, w: o.w, h: o.h, res: o.res, x: o.x || 0, y: o.y || 0, y0, y1, mask: !!o.mask, raw: !!o.raw });
    if (o.fields && !J.asked) { J.asked = true; p.w.postMessage({ t: 'fields', no: J.no, key: o.key }); }
  }
  function got(p, d) {
    if (d.t === 'error') { lost(d.message); return; }
    const J = jobs.get(d.no); if (d.t === 'base') p.n--;
    if (J && d.t === 'fields') J.fields = d.fields;
    else if (J && d.t === 'base') { J.left -= d.y1 - d.y0; J.on.band(d.y0, d.y1, d.img, d.mask); }
    [d.img, d.mask].forEach((q) => { if (q && q.close) q.close(); }); // 写し終えた画像は、すぐに手放す
    if (J && jobs.has(J.no) && !J.left && (J.fields || !J.o.fields)) { jobs.delete(J.no); J.on.done(J.fields); }
    feed();
  }
  /** 動かなくなった：頼まれていたものは、みな「描けない」と返す。この端末では、もう使わない */
  function lost(why) { off = true; const all = [...jobs.values()]; close(); all.forEach((J) => J.on.fail(why)); }
  /** 片づける（地図を閉じたとき・しばらく使わないとき） */
  function close() { clearTimeout(nap); team.forEach((p) => p.w.terminate()); team.length = 0; jobs.clear(); }
  /** 帯の絵を、画像 g の y0 行めから写す */
  function put(g, img, y0, w, h) { if (img instanceof Uint8ClampedArray) g.putImageData(new ImageData(img, w, h), 0, y0); else g.drawImage(img, 0, y0); }

  NS.MapLand = { usable, crew, paint, put, close };
})(window.Tsuzuri = window.Tsuzuri || {});
