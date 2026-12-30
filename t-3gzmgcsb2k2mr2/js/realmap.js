/*
 * 夢筆 — 現実の世界の地図（国・大陸・島・都道府県の形から、夢筆の地図を作る）。画面は js/views/map-real.js
 *
 * ・使うときだけ読み込む（この部品も、データ data/realmap.bin も。ふだんの動きは重くしない）
 * ・できあがるのは、ふつうの夢筆の地図（js/mapengine.js の newMap と同じ形）。だから、陸を足す・消す・山を置く・
 *   国境を引き直す・地名を変えるなど、いつもの道具でそのまま直せる
 * ・データのもとは、だれでも自由に使える公開データ（Natural Earth ほか。js/vendor/THIRD_PARTY_LICENSES.txt）。
 *   作り方は tools/realmap/
 * ・形を平らな地図に写す方法（投影）：世界全体は、経度・緯度がまっすぐ並ぶ図法（正距円筒）。それ以外は、面積の正しい図法
 *   （ランベルト正積方位図法。真ん中は、選んだ場所の真ん中）。どちらも球の式（Snyder, Map Projections—A Working Manual, 1987）
 */
(function (NS) {
  'use strict';
  const RAD = Math.PI / 180;
  /** 地球の半径（km。面積の等しい球） */
  const EARTH = 6371.007;
  /** 地図の1マスの大きさ（画素。js/mapengine.js と同じ） */
  const CELL = 4;
  /** マスの数の上限（これより多いと、スマホで重い） */
  const MAX_CELLS = 94000;
  const MAX_SIDE = 420;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (v, a, b) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const r1 = (v) => Math.round(v * 10) / 10;
  const COAST_GROW = 2; // 国の色の帯を、岸の側だけ外へふくらませる幅（マス）
  /**
   * 国の色の帯の、作り方の番号。
   * 1（〜2026-12-30）… 持ち主の表をたどって作っていた（国境の線とは別の作り方なので、拡大するとずれて見えた）
   * 2（2026-12-31〜）… 国境の線と同じ線から作る。前に作った地図は、開いたときに取りかえる（js/realzoom.js の recolor）
   */
  const SHAPE_VER = 2;

  // ───────────────── データを読む ─────────────────
  let D = null; // 読み込んだデータ
  let ready = null;

  /** データを読み込む（一度だけ）。できなければ、次に呼んだときに、もう一度やってみる */
  function load() {
    if (D) return Promise.resolve(D);
    if (!ready) {
      ready = (async () => {
        const inside = typeof document !== 'undefined' && document.getElementById('realmap-data'); // 1ファイル版は、中に持っている
        let bytes;
        if (inside) {
          const s = atob(inside.textContent.trim());
          bytes = new Uint8Array(s.length);
          for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i);
        } else {
          const res = await fetch(new URL('data/realmap.bin', NS.BASE || location.href).href + (NS.VERSION ? '?v=' + NS.VERSION.id : '')); // NS.BASE … 画面とは別の作業場（js/realwork.js）で動くとき
          if (!res.ok) throw new Error('地図のデータを読み込めません（' + res.status + '）');
          bytes = new Uint8Array(await res.arrayBuffer());
        }
        return open(await gunzip(bytes));
      })().catch((e) => { ready = null; throw e; });
    }
    return ready;
  }

  /** gzip を広げる。ブラウザの部品が無ければ、下の inflate で */
  async function gunzip(bytes) {
    if (typeof DecompressionStream === 'function') {
      const st = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Uint8Array(await new Response(st).arrayBuffer());
    }
    return inflate(bytes);
  }

  /** gzip（RFC 1952）の中の deflate（RFC 1951）を広げる。古いブラウザのための、小さな部品 */
  function inflate(src) {
    if (src[0] !== 31 || src[1] !== 139 || src[2] !== 8) throw new Error('gzip ではありません');
    let pos = 10;
    if (src[3] & 4) pos += 2 + src[pos] + src[pos + 1] * 256;
    if (src[3] & 8) { while (src[pos++]) { /* 名前を飛ばす */ } }
    if (src[3] & 16) { while (src[pos++]) { /* 説明を飛ばす */ } }
    if (src[3] & 2) pos += 2;
    const L = src.length;
    const out = new Uint8Array((src[L - 4] | src[L - 3] << 8 | src[L - 2] << 16 | src[L - 1] << 24) >>> 0);
    let o = 0; let buf = 0; let cnt = 0;
    const bits = (n) => {
      while (cnt < n) { buf |= src[pos++] << cnt; cnt += 8; }
      const v = buf & ((1 << n) - 1);
      buf >>>= n; cnt -= n;
      return v;
    };
    const table = (lens) => {
      const count = new Uint16Array(16); const symbol = new Uint16Array(lens.length); const offs = new Uint16Array(16);
      for (const l of lens) count[l]++;
      count[0] = 0;
      for (let i = 1; i < 15; i++) offs[i + 1] = offs[i] + count[i];
      lens.forEach((l, i) => { if (l) symbol[offs[l]++] = i; });
      return { count, symbol };
    };
    const decode = (t) => {
      let code = 0; let first = 0; let index = 0;
      for (let len = 1; len <= 15; len++) {
        code |= bits(1);
        const c = t.count[len];
        if (code - c < first) return t.symbol[index + (code - first)];
        index += c; first = (first + c) << 1; code <<= 1;
      }
      throw new Error('データが壊れています');
    };
    const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
    const LE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
    const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
    const DE = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
    let fixed = null;
    for (let last = 0; !last;) {
      last = bits(1);
      const type = bits(2);
      if (type === 0) {
        buf = 0; cnt = 0;
        const n = src[pos] | src[pos + 1] << 8;
        pos += 4;
        out.set(src.subarray(pos, pos + n), o);
        o += n; pos += n;
        continue;
      }
      let lt; let dt;
      if (type === 1) {
        if (!fixed) { const l = new Uint8Array(288); l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280); fixed = [table(l), table(new Uint8Array(30).fill(5))]; }
        [lt, dt] = fixed;
      } else if (type === 2) {
        const nl = bits(5) + 257; const nd = bits(5) + 1; const nc = bits(4) + 4;
        const cl = new Uint8Array(19);
        for (let i = 0; i < nc; i++) cl[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = bits(3);
        const ct = table(cl); const lens = new Uint8Array(nl + nd);
        for (let i = 0; i < nl + nd;) {
          const s = decode(ct);
          if (s < 16) { lens[i++] = s; continue; }
          const prev = s === 16 ? lens[i - 1] : 0;
          let rep = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7);
          while (rep--) lens[i++] = prev;
        }
        lt = table(lens.subarray(0, nl)); dt = table(lens.subarray(nl));
      } else throw new Error('データが壊れています');
      for (;;) {
        const s = decode(lt);
        if (s < 256) { out[o++] = s; continue; }
        if (s === 256) break;
        const len = LB[s - 257] + bits(LE[s - 257]);
        const ds = decode(dt);
        const from = o - DB[ds] - bits(DE[ds]);
        for (let i = 0; i < len; i++) out[o + i] = out[from + i];
        o += len;
      }
    }
    return out;
  }

  /** 広げたデータを、使える形にする（目録 JSON ＋ 数の列。詰め方は tools/realmap/build.mjs） */
  function open(raw) {
    if (String.fromCharCode(raw[0], raw[1], raw[2], raw[3]) !== 'YFR1') throw new Error('地図のデータの形がちがいます');
    const n = raw[4] | raw[5] << 8 | raw[6] << 16 | raw[7] << 24;
    const head = JSON.parse(new TextDecoder().decode(raw.subarray(8, 8 + n)));
    const base = 8 + n;
    const sec = (k) => head.sec[k].map(([a, len]) => raw.subarray(base + a, base + a + len));
    /** 符号つき・可変長の数の列を、点の列（経度, 緯度, 経度, …）に戻す */
    const lines = (k, unit) => {
      const [N, X, Y] = sec(k);
      let ni = 0; let xi = 0; let yi = 0; let px = 0; let py = 0;
      const out = [];
      while (ni < N.length) {
        let c = 0; let sh = 0; let b;
        do { b = N[ni++]; c |= (b & 127) << sh; sh += 7; } while (b > 127);
        const a = new Float64Array(c * 2);
        for (let i = 0; i < c; i++) {
          let v = 0; sh = 0;
          do { b = X[xi++]; v |= (b & 127) << sh; sh += 7; } while (b > 127);
          px += v & 1 ? -(v >>> 1) - 1 : v >>> 1;
          v = 0; sh = 0;
          do { b = Y[yi++]; v |= (b & 127) << sh; sh += 7; } while (b > 127);
          py += v & 1 ? -(v >>> 1) - 1 : v >>> 1;
          a[i * 2] = px * unit; a[i * 2 + 1] = py * unit;
        }
        out.push(a);
      }
      return out;
    };
    const arcs = lines('arcJ', 0.001).concat(lines('arcW', 0.002), lines('arcI', 0.0002)); // 日本・世界・日本の小さな島（こまかい）
    // 形ごとの輪（線の番号の並び。負は逆向き）
    const RB = sec('rings')[0];
    let p = 0;
    const u = () => { let v = 0; let sh = 0; let b; do { b = RB[p++]; v |= (b & 127) << sh; sh += 7; } while (b > 127); return v; };
    const rings = head.shapes.map(() => { const r = []; for (let k = u(); k > 0; k--) { const l = new Int32Array(u()); for (let i = 0; i < l.length; i++) { const v = u(); l[i] = v & 1 ? -(v >>> 1) - 1 : v >>> 1; } r.push(l); } return r; });
    // 高さ：左・上・左上から予想した値との差で詰めてある
    const RL = sec('relief');
    const relief = head.relief.map((g, gi) => {
      const src = RL[gi]; const d = new Uint8Array(g.w * g.h);
      for (let y = 0, i = 0; y < g.h; y++) for (let x = 0; x < g.w; x++, i++) {
        const a = x ? d[i - 1] : y ? d[i - g.w] : 0; const b = y ? d[i - g.w] : a; const c = x && y ? d[i - g.w - 1] : b;
        const lo = a < b ? a : b; const hi = a < b ? b : a; const q = a + b - c;
        const v = src[i];
        d[i] = (q < lo ? lo : q > hi ? hi : q) + (v & 1 ? -(v >> 1) - 1 : v >> 1);
      }
      return Object.assign({ data: d }, g);
    }).sort((a, b) => a.s - b.s); // こまかい格子を先に
    head.more = head.more.flatMap((l, i) => l.split('|').map((t) => { const [name, lon, lat, rank] = t.split(' '); return [name, lon / 1000, lat / 1000, +rank, 0, 0, 0, String(i + 1).padStart(2, '0')]; })); // 日本の市区町村（都道府県の地図と、拡大したときに使う）
    D = Object.assign(head, { arcs, rings, reliefs: relief, coverData: sec('cover')[0], riverPts: lines('river', 0.004), lakePts: lines('lake', 0.002), areaPts: lines('area', 0.02) });
    catalogue();
    return D;
  }

  // ───────────────── 目録（選べる場所） ─────────────────
  /** まとまりの名前（画面に出す順） */
  const GROUPS = [['world', '世界・大陸'], ['jp', '日本・地方・都道府県'], ['ji', '日本の島'], ['as', 'アジアの国・地域'], ['eu', 'ヨーロッパの国・地域'], ['na', '北アメリカの国・地域'], ['sa', '南アメリカの国・地域'], ['af', 'アフリカの国・地域'], ['oc', 'オセアニアの国・地域'], ['wi', '世界の島']];
  let items = []; let byId = new Map();

  function catalogue() {
    items = [];
    const S = D.shapes;
    const all = (test) => { const r = []; S.forEach((s, i) => { if (test(s, i)) D.rings[i].forEach((_, k) => r.push([i, k])); }); return r; };
    const add = (o) => { o.keys = [o.name, o.kana, ...(o.alt || [])].filter(Boolean).map(norm); items.push(o); };
    add({ id: 'world', g: 'world', name: '世界', kana: 'せかい', alt: ['世界地図', '地球', '全体'], kind: 'world', rings: () => all((s) => s) });
    D.areasOf.forEach(([key, name, kana, alt, list, box]) => {
      const cont = list.filter((c) => c[0] === '*').map((c) => c.slice(1)); const set = new Set(list);
      add({ id: 'a:' + key, g: 'world', name, kana, alt, kind: 'area', box, rings: () => all((s) => (s.t === 'jp' ? set.has('JPN') || cont.includes('as') : set.has(s.c) || cont.includes(s.t))) });
    });
    const isJp = (s) => s.t === 'jp';
    add({ id: 'c:JPN', g: 'jp', name: '日本', kana: 'にほんにっぽん', alt: ['日本列島', '日本全国', 'Japan'], kind: 'japan', box: D.view.JPN, rings: () => all(isJp) });
    Object.keys(D.regions).forEach((k) => { const [name, kana, alt] = D.regions[k]; add({ id: 'r:' + k, g: 'jp', name, kana, alt, kind: 'jregion', rings: () => all((s) => isJp(s) && s.r === k) }); });
    S.forEach((s, i) => {
      if (isJp(s)) add({ id: 'p:' + s.c.slice(1), g: 'jp', name: s.n, kana: s.k, alt: s.a, kind: 'pref', box: D.view[s.n], rings: () => all((_, j) => j === i) });
      else if (!D.hide.includes(s.c)) add({ id: 'c:' + s.c, g: s.t === 'an' ? 'world' : s.t, name: s.n, kana: s.k, alt: s.a, kind: s.t === 'an' ? 'area' : 'country', box: D.view[s.c], rings: () => all((_, j) => j === i), size: s.s });
    });
    D.parts.forEach(([key, name, kana, alt, code, box, t]) => { const i = S.findIndex((s) => s.c === code); add({ id: 'b:' + key, g: t, name, kana, alt, kind: 'part', box, rings: () => all((_, j) => j === i) }); });
    D.isles.forEach((l) => add({ id: 'i:' + l.n, g: l.g, name: l.n, kana: l.k, kind: 'isle', rings: () => widen(l.r), isle: l.r }));
    byId = new Map(items.map((o) => [o.id, o]));
  }

  /** さがす言葉をそろえる：カタカナ→ひらがな、全角英数→半角、小文字、記号・空白・長音なし、アクセント記号なし */
  function norm(s) {
    return String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase()
      .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[\s・･、。,.'’`‐－–—()（）「」]/g, '').replace(/ー/g, '');
  }
  /** 名前・よみ・別の言い方からさがす（よく合う順） */
  function search(q, max) {
    const k = norm(q);
    if (!k) return [];
    const hit = [];
    items.forEach((o, i) => {
      let best = 0;
      o.keys.forEach((key, j) => {
        const at = key.indexOf(k);
        if (at < 0) return;
        const v = (key === k ? 100 : at === 0 ? 60 : 30) - Math.min(20, key.length - k.length) - (j > 1 ? 5 : 0);
        if (v > best) best = v;
      });
      if (best) hit.push([best + (o.kind === 'country' || o.kind === 'japan' ? 3 : o.kind === 'pref' ? 2 : 0), i]);
    });
    return hit.sort((a, b) => b[0] - a[0] || a[1] - b[1]).slice(0, max || 30).map(([, i]) => items[i]);
  }
  /** ある点の国（日本なら都道府県）。海岸の町は、形を簡単にしたために海に出ていることがあるので、近くもさがす */
  function shapeAt(lon, lat) {
    for (const d of [0, 0.04, 0.1, 0.2]) for (const [ax, ay] of d ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] : [[0, 0]]) {
      const x = lon + ax * d; const y = lat + ay * d; let best = -1; let size = Infinity;
      D.rings.forEach((rs, i) => rs.forEach((l, k) => { const b = info(i, k).box; if (x < b[0] || x > b[2] || y < b[1] || y > b[3] || info(i, k).hole || info(i, k).area >= size || !inRing(l, x, y)) return; best = i; size = info(i, k).area; }));
      if (best >= 0) return best;
    }
    return -1;
  }
  let townKeys = null; let townsAll = null;
  /** 町の名前からさがす：[{ item（その町がある国・都道府県）, town（町の名前） }]。exact なら、同じ名前の町だけ */
  function byTown(q, max, exact) {
    const k = norm(q); if (Array.from(k).length < 2) return []; const k2 = k.replace(/[市町村]$/, ''); // 「高崎市」でも「高崎」でも
    if (!townKeys) { townsAll = D.places.concat(D.more); townKeys = townsAll.map((p) => norm(p[0])); }
    const hit = []; townKeys.forEach((n, i) => { if (n === k || n === k2 || (!exact && n.startsWith(k))) hit.push(i); });
    const pr = (i) => townKeys[i].length * 10 + townsAll[i][3] - townsAll[i][4] * 3; const out = [];
    for (const i of hit.sort((a, b) => pr(a) - pr(b)).slice(0, 24)) {
      const [name, lon, lat] = townsAll[i]; const j = shapeAt(lon, lat); const s = D.shapes[j]; if (!s) continue;
      const it = item(s.t === 'jp' ? 'p:' + s.c.slice(1) : 'c:' + s.c); if (!it || out.some((o) => o.item === it)) continue;
      out.push({ item: it, town: name }); if (out.length >= (max || 6)) break;
    }
    return out;
  }
  const item = (id) => byId.get(id) || null;
  const list = (g) => items.filter((o) => !g || o.g === g);

  /** 島の輪から、陸でつながっている輪（となりの国・県の分）まで広げる */
  function widen(start) {
    const users = new Map(); // 線 → 使っている輪
    D.rings.forEach((rs, i) => rs.forEach((l, k) => l.forEach((v) => { const a = v < 0 ? ~v : v; if (!users.has(a)) users.set(a, []); users.get(a).push([i, k]); })));
    const seen = new Set(start.map((r) => r.join())); const out = start.slice();
    for (let q = 0; q < out.length; q++) for (const v of D.rings[out[q][0]][out[q][1]]) for (const r of users.get(v < 0 ? ~v : v)) if (!seen.has(r.join())) { seen.add(r.join()); out.push(r); }
    return out;
  }

  // ───────────────── 投影と範囲 ─────────────────
  /** 投影：経度・緯度 → km（右が東、上が北） */
  function laea(lon0, lat0) {
    const s0 = Math.sin(lat0 * RAD); const c0 = Math.cos(lat0 * RAD);
    return {
      lon0, lat0,
      to(lon, lat, out) {
        const l = (lon - lon0) * RAD; const s = Math.sin(lat * RAD); const c = Math.cos(lat * RAD); const cl = Math.cos(l);
        const k = EARTH * Math.sqrt(2 / Math.max(1e-9, 1 + s0 * s + c0 * c * cl));
        out[0] = k * c * Math.sin(l); out[1] = k * (c0 * s - s0 * c * cl);
        return out;
      },
      /** 真ん中からの角の cos */
      near: (lon, lat) => s0 * Math.sin(lat * RAD) + c0 * Math.cos(lat * RAD) * Math.cos((lon - lon0) * RAD),
      from(x, y, out) {
        const rho = Math.hypot(x, y);
        if (rho < 1e-6) { out[0] = lon0; out[1] = lat0; return out; }
        const c = 2 * Math.asin(Math.min(1, rho / (2 * EARTH))); const sc = Math.sin(c); const cc = Math.cos(c);
        out[1] = Math.asin(clamp(cc * s0 + y * sc * c0 / rho, -1, 1)) / RAD;
        out[0] = lon0 + Math.atan2(x * sc, rho * c0 * cc - y * s0 * sc) / RAD;
        return out;
      },
    };
  }
  /** 輪の点を順に（経度, 緯度）。線のつなぎ目の点は1回だけ */
  function eachPoint(ring, fn) {
    for (const v of ring) {
      const a = D.arcs[v < 0 ? ~v : v]; const n = a.length / 2;
      for (let i = 0; i + 1 < n; i++) { const j = v < 0 ? n - 1 - i : i; fn(a[j * 2], a[j * 2 + 1]); }
    }
  }
  /** 輪のおよその面積（km²）と、囲む箱。東西は、はじめの点から続けて数える（日付変更線をまたいでも切れないように） */
  function ringInfo(ring) {
    let w = 999; let s = 99; let e = -999; let n = -99; let sum = 0; let px; let py; let fx; let fy;
    eachPoint(ring, (x, y) => { if (x < w) w = x; if (x > e) e = x; if (y < s) s = y; if (y > n) n = y; if (px !== undefined) sum += (x - px) * RAD * (2 + Math.sin(y * RAD) + Math.sin(py * RAD)); else { fx = x; fy = y; } px = x; py = y; });
    sum += (fx - px) * RAD * (2 + Math.sin(fy * RAD) + Math.sin(py * RAD));
    return { box: [w, s, e, n], area: Math.abs(sum) * EARTH * EARTH / 2, hole: sum < 0 };
  }
  let infos = null;
  const info = (i, k) => { if (!infos) infos = D.rings.map((rs) => rs.map(() => null)); return infos[i][k] || (infos[i][k] = ringInfo(D.rings[i][k])); };

  /**
   * 見せる範囲を決める。範囲の箱が決まっているものは、その中の形で。無ければ、いちばん大きな陸と、その近くの島で
   * （とても離れた島まで入れると、本体が小さくなるため）
   */
  const WIDER = 1.15; // 切れる島を入れるために、枠を広げてよい割合
  function windowOf(it, rings, opts) {
    if (it.kind === 'world') return { world: true, gw: 420, gh: 210, km: 40030 / 420, lon0: 0, lat0: 0 };
    let use = rings; let box = it.box || null;
    // 島のまとまり（伊豆諸島・小笠原諸島など）は、はなれた島まで、ぜんぶ入れる
    if (!box && it.isle && it.isle.length > 1) { box = it.isle.map(([i, k]) => info(i, k).box).reduce((a, b) => { const sh = b[0] - a[0] > 180 ? -360 : a[0] - b[0] > 180 ? 360 : 0; return [Math.min(a[0], b[0] + sh), Math.min(a[1], b[1]), Math.max(a[2], b[2] + sh), Math.max(a[3], b[3])]; }); use = it.isle; }
    if (!box) {
      const L = rings.map((r) => ({ r, i: info(r[0], r[1]) })).filter((q) => !q.i.hole).sort((a, b) => b.i.area - a.i.area);
      const B = L[0].i.box.slice(); const kx = () => Math.cos((B[1] + B[3]) / 2 * RAD);
      const d0 = Math.hypot((B[2] - B[0]) * kx(), B[3] - B[1]);
      const inn = new Set([L[0].r]);
      for (let pass = 0; pass < 4; pass++) for (const q of L) {
        if (inn.has(q.r)) continue;
        const b = q.i.box; const sh = b[0] - B[2] > 180 ? -360 : B[0] - b[2] > 180 ? 360 : 0;
        const gx = Math.max(0, b[0] + sh - B[2], B[0] - b[2] - sh) * kx(); const gy = Math.max(0, b[1] - B[3], B[1] - b[3]);
        const g = Math.hypot(gx, gy); const big = Math.sqrt(q.i.area / L[0].i.area);
        if (g > d0 * (0.14 + 0.6 * big)) continue;
        inn.add(q.r);
        B[0] = Math.min(B[0], b[0] + sh); B[1] = Math.min(B[1], b[1]); B[2] = Math.max(B[2], b[2] + sh); B[3] = Math.max(B[3], b[3]);
      }
      // 小さな島国（カーボベルデ・コモロなど）：いちばん大きな島だけでなく、はなれた島も、およそ340kmまでの広さに入るなら入れる
      const all = L.reduce((n, q) => n + q.i.area, 0);
      if (all < 12000) for (const q of L) {
        if (inn.has(q.r) || q.i.area < Math.max(1, all * 0.01)) continue;
        const b = q.i.box; const sh = b[0] - B[2] > 180 ? -360 : B[0] - b[2] > 180 ? 360 : 0; const n = [Math.min(B[0], b[0] + sh), Math.min(B[1], b[1]), Math.max(B[2], b[2] + sh), Math.max(B[3], b[3])];
        if (Math.max((n[2] - n[0]) * Math.cos((n[1] + n[3]) / 2 * RAD), n[3] - n[1]) * 111.2 > 340) continue;
        inn.add(q.r); B.splice(0, 4, ...n);
      }
      use = Array.from(inn); box = B;
    }
    const polar = box[1] <= -89 || box[3] >= 89.9;
    let lon0 = (box[0] + box[2]) / 2; let lat0 = (box[1] + box[3]) / 2;
    if (polar) { lon0 = 0; lat0 = box[1] <= -89 ? -90 : 90; }
    const wide = box[2] - box[0];
    const pts = [];
    use.forEach(([i, k]) => eachPoint(D.rings[i][k], (x, y) => { let v = x; if (v < box[0] - 0.01) v += 360; else if (v > box[2] + 0.01) v -= 360; if (v >= box[0] - 0.01 && v <= box[2] + 0.01 && y >= box[1] - 0.01 && y <= box[3] + 0.01) pts.push(v, y); }));
    let P; let x0; let x1; let y0; let y1; const o = [0, 0];
    for (let pass = 0; pass < 3; pass++) {
      P = laea(lon0, lat0); x0 = 1e9; x1 = -1e9; y0 = 1e9; y1 = -1e9;
      for (let i = 0; i < pts.length; i += 2) { P.to(pts[i], pts[i + 1], o); if (o[0] < x0) x0 = o[0]; if (o[0] > x1) x1 = o[0]; if (o[1] < y0) y0 = o[1]; if (o[1] > y1) y1 = o[1]; }
      if (polar || pass === 2) break;
      P.from((x0 + x1) / 2, (y0 + y1) / 2, o);
      if (wide < 120) lon0 = o[0];
      lat0 = clamp(o[1], -85, 85);
    }
    // まわりに余白をあけて、細長すぎない形に
    let W; let H;
    const done = () => {
      // こまかすぎると、もとの形の粗さが目立つ。小さな島は、マスを少なめに
      const big = Math.max(W, H); const side = clamp(Math.round(big / 0.16), 240, MAX_SIDE) * (opts.fine || 1);
      let km = big / side;
      if (W * H / (km * km) > MAX_CELLS) km = Math.sqrt(W * H / MAX_CELLS);
      const gw = Math.round(W / km); const gh = Math.round(H / km);
      const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2;
      return { P, near: P.near, gw, gh, km, left: cx - gw * km / 2, top: cy + gh * km / 2, lon0, lat0, box };
    };
    const frame = () => {
      const w = x1 - x0; const h = y1 - y0; const pad = Math.max(w, h) * 0.05 + 0.5; W = w + pad * 2; H = h + pad * 2;
      if (W / H > 1.75) H = W / 1.75; else if (W / H < 0.68) W = H * 0.68;
    };
    frame();
    // 枠の線で切れてしまう島（日本の択捉島など）は、少し広げれば入るなら、丸ごと入れる
    if (!polar && !opts.tight) {
      const lands = rings.map(([i, k]) => ({ i, k, q: info(i, k) })).filter((l) => !l.q.hole && P.near((l.q.box[0] + l.q.box[2]) / 2, (l.q.box[1] + l.q.box[3]) / 2) > 0.2).sort((a, b) => b.q.area - a.q.area);
      const w = (x1 - x0) * WIDER; const h = (y1 - y0) * WIDER;
      for (let more = true; more;) {
        more = false; const cx = (x0 + x1) / 2; const cy = (y0 + y1) / 2; const a0 = cx - W / 2; const a1 = cx + W / 2; const b0 = cy - H / 2; const b1 = cy + H / 2; let main = true;
        for (const l of lands) {
          let inn = 0; let all = 0; let u0 = 1e9; let u1 = -1e9; let t0 = 1e9; let t1 = -1e9;
          eachPoint(D.rings[l.i][l.k], (x, y) => {
            P.to(x, y, o); all++; if (o[0] > a0 && o[0] < a1 && o[1] > b0 && o[1] < b1) inn++;
            if (o[0] < u0) u0 = o[0]; if (o[0] > u1) u1 = o[0]; if (o[1] < t0) t0 = o[1]; if (o[1] > t1) t1 = o[1];
          });
          if (!inn) continue; const cut = inn < all;
          if (main && cut) return done(); main = false; // 大きな陸の一部だけを見せる地図（ヨーロッパ・スコットランドなど）は、そのまま
          if (!cut || l.q.area < 2 * (Math.max(W, H) / MAX_SIDE) ** 2) continue; // もう入っているか、点にもならない小さな島
          const n0 = Math.min(x0, u0); const n1 = Math.max(x1, u1); const m0 = Math.min(y0, t0); const m1 = Math.max(y1, t1);
          if (n1 - n0 > w || m1 - m0 > h) continue; // 入れると、本体が小さくなる
          if (n0 < x0 || n1 > x1 || m0 < y0 || m1 > y1) more = true; x0 = n0; x1 = n1; y0 = m0; y1 = m1;
        }
        if (more) frame();
      }
    }
    return done();
  }
  /** 経度・緯度 ⇔ マスの座標（左上が 0, 0） */
  function mapper(v) {
    const o = [0, 0];
    if (v.eq) { // 世界地図を拡大した紙（js/realzoom.js）：もとの世界地図と同じ写し方の、一部分
      const { gw, gh, f, X0, Y0 } = v.eq;
      return { to(lon, lat, out) { out[0] = (lon + 180) / 360 * gw * f - X0; out[1] = (90 - lat) / 180 * gh * f - Y0; return out; }, from(x, y, out) { out[0] = (x + X0) / f / gw * 360 - 180; out[1] = 90 - (y + Y0) / f / gh * 180; return out; } };
    }
    if (v.world) return { to(lon, lat, out) { out[0] = (lon + 180) / 360 * v.gw; out[1] = (90 - lat) / 180 * v.gh; return out; }, from(x, y, out) { out[0] = x / v.gw * 360 - 180; out[1] = 90 - y / v.gh * 180; return out; } };
    return {
      to(lon, lat, out) { v.P.to(lon, lat, o); out[0] = (o[0] - v.left) / v.km; out[1] = (v.top - o[1]) / v.km; return out; },
      from(x, y, out) { return v.P.from(v.left + x * v.km, v.top - y * v.km, out); },
    };
  }

  // ───────────────── 形をマス目に写す ─────────────────
  /** 決まった数（種と番号）から、いつも同じ乱数 */
  const rnd = (a, b, c) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35) ^ Math.imul(c + 1, 0x27d4eb2f); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

  /** 閉じた輪（マスの座標の列）の中のマス（真ん中の点が入るもの）を、行ごとに hit(y, x0, x1) で知らせる。f はマスの細かさ */
  function scan(ring, w, h, f, hit) {
    let lo = 1e9; let hi = -1e9;
    for (let i = 1; i < ring.length; i += 2) { const y = ring[i] * f; if (y < lo) lo = y; if (y > hi) hi = y; }
    const y0 = Math.max(0, Math.ceil(lo - 0.5)); const y1 = Math.min(h - 1, Math.ceil(hi - 0.5) - 1);
    if (y1 < y0) return;
    const rows = Array.from({ length: y1 - y0 + 1 }, () => []);
    let ax = ring[ring.length - 2] * f; let ay = ring[ring.length - 1] * f;
    for (let i = 0; i < ring.length; i += 2) {
      const bx = ring[i] * f; const by = ring[i + 1] * f;
      if (ay !== by) {
        const up = ay < by; const ty = up ? ay : by; const ey = up ? by : ay;
        for (let y = Math.max(y0, Math.ceil(ty - 0.5)); y <= y1 && y + 0.5 < ey; y++) rows[y - y0].push(ax + (bx - ax) * (y + 0.5 - ay) / (by - ay));
      }
      ax = bx; ay = by;
    }
    rows.forEach((r, i) => {
      r.sort((a, b) => a - b);
      for (let k = 0; k + 1 < r.length; k += 2) {
        const a = Math.max(0, Math.ceil(r[k] - 0.5)); const b = Math.min(w, Math.ceil(r[k + 1] - 0.5));
        if (b > a) hit(i + y0, a, b);
      }
    });
  }

  /**
   * 線（経度・緯度）を、マスの座標にする。長い線は、曲がって写るので細かく分ける。rough が真なら、粗い海岸線に
   * 小さな出入りを足す（もとのデータより細かい地図で、海岸がまっすぐな線の集まりに見えないように）
   */
  function toCells(a, M, no, rough) {
    const out = []; const p = [0, 0]; const n = a.length / 2;
    let px = 0; let py = 0;
    const fine = (x0, y0, x1, y1, depth, id) => {
      const L = Math.hypot(x1 - x0, y1 - y0);
      if (L < 1.3 || depth > 7) return;
      const k = (rnd(no, id, depth) - 0.5) * L * 0.34;
      const mx = (x0 + x1) / 2 - (y1 - y0) / L * k; const my = (y0 + y1) / 2 + (x1 - x0) / L * k;
      fine(x0, y0, mx, my, depth + 1, id * 2); out.push(mx, my); fine(mx, my, x1, y1, depth + 1, id * 2 + 1);
    };
    for (let i = 0; i < n; i++) {
      const lon = a[i * 2]; const lat = a[i * 2 + 1];
      if (i) {
        const dx = lon - a[i * 2 - 2]; const dy = lat - a[i * 2 - 1];
        const st = Math.min(400, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.6));
        for (let s = 1; s < st; s++) { M.to(lon - dx * (1 - s / st), lat - dy * (1 - s / st), p); out.push(p[0], p[1]); px = p[0]; py = p[1]; }
      }
      M.to(lon, lat, p);
      if (rough && i && Math.hypot(p[0] - px, p[1] - py) < 60) fine(px, py, p[0], p[1], 0, i);
      out.push(p[0], p[1]); px = p[0]; py = p[1];
    }
    return Float64Array.from(out);
  }

  /** 経度・緯度の輪の中に点があるか */
  function inRing(ring, x, y) {
    let c = false; let px; let py; let fx; let fy;
    const e = (ax, ay, bx, by) => { if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) c = !c; };
    eachPoint(ring, (a, b) => { if (px === undefined) { fx = a; fy = b; } else e(px, py, a, b); px = a; py = b; });
    e(px, py, fx, fy);
    return c;
  }

  /** 経度・緯度の点の列（閉じた面）の中に点があるか */
  function inRing2(a, x, y) { let c = false; for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) if ((a[i + 1] > y) !== (a[j + 1] > y) && x < (a[j] - a[i]) * (y - a[i + 1]) / (a[j + 1] - a[i + 1]) + a[i]) c = !c; return c; }

  /**
   * 地図に入る陸の輪と、その線を集める。
   * 返り値：{ R（輪の一覧。{ s 形の番号, k, l 線, t 選んだ所か, nb 線が近くにあるか, hole 湖などの穴か, area }）, order（大きい順）, uses（線 → 使う輪）, arcCells, ringCells, coasts（岸の線） }
   */
  function gather(v, M, target, around, seed, plain) {
    const { gw, gh } = v;
    const reach = v.world ? 999 : v.reach ? v.reach * 1.12 : Math.hypot(gw, gh) / 2 * v.km * 1.12 / EARTH; // 真ん中から、地図の角までの角（ラジアン）
    const lim = v.world ? -2 : Math.cos(Math.min(Math.PI, reach));
    // 近くにある線だけを使う
    const near = new Uint8Array(D.arcs.length);
    D.arcs.forEach((a, i) => { if (v.world) { near[i] = 1; return; } for (let k = 0; k < a.length; k += 2) if (v.near(a[k], a[k + 1]) > lim) { near[i] = 1; break; } });
    const mine = new Set(target.map((r) => r.join()));
    const R = []; // 描く輪
    D.shapes.forEach((s, i) => D.rings[i].forEach((l, k) => {
      const t = mine.has(i + ',' + k);
      if (!t && !around) return;
      const nb = l.some((q) => near[q < 0 ? ~q : q]);
      if (!nb && !(info(i, k).box[0] <= v.lon0 && info(i, k).box[2] >= v.lon0 && inRing(l, v.lon0, v.lat0))) return;
      R.push({ s: i, k, l, t, nb, hole: info(i, k).hole, area: info(i, k).area });
    }));
    // 線を使う輪の数：1つだけなら海岸、2つなら陸の境
    const uses = new Map();
    R.forEach((r, i) => r.l.forEach((q) => { const a = q < 0 ? ~q : q; if (!uses.has(a)) uses.set(a, []); uses.get(a).push(i); }));
    const rough = !plain && v.km < 1.2;
    const cells = new Map();
    const arcCells = (a) => { if (!cells.has(a)) cells.set(a, toCells(D.arcs[a], M, seed + a, rough && (uses.get(a) || []).length === 1)); return cells.get(a); };
    const ringCells = (r) => {
      const parts = Array.from(r.l, (q) => [arcCells(q < 0 ? ~q : q), q < 0]); let n = 0;
      parts.forEach(([a]) => { n += a.length - 2; });
      const o = new Float64Array(n); let j = 0;
      parts.forEach(([a, back]) => { const m = a.length / 2; for (let i = 0; i + 1 < m; i++) { const q = back ? m - 1 - i : i; o[j++] = a[q * 2]; o[j++] = a[q * 2 + 1]; } });
      return o;
    };
    // 大きい輪から順に（小さな国が、大きな国の中にあるとき、あとから上に書く）
    const order = R.map((_, i) => i).filter((i) => !R[i].hole).sort((a, b) => R[b].area - R[a].area);
    // 岸（1つの輪だけが使う線）。日付変更線と南極点の切れ目は、岸ではない
    const coasts = [];
    uses.forEach((l, a) => {
      if (l.length !== 1) return;
      const g = D.arcs[a]; const c = arcCells(a);
      if (g.length * 1 === c.length) { // 切れ目をふくむ線は、そこで分ける
        let from = 0;
        for (let i = 0; i + 3 < g.length; i += 2) {
          const cut = (Math.abs(g[i]) > 179.98 && Math.abs(g[i + 2]) > 179.98) || (g[i + 1] < -89.9 && g[i + 3] < -89.9);
          if (cut) { if (i > from) coasts.push({ a, c: c.subarray(from, i + 2) }); from = i + 2; }
        }
        if (c.length - from >= 4) coasts.push({ a, c: from ? c.subarray(from) : c });
      } else if (!(Math.abs(g[0]) > 179.98 && Math.abs(g[2]) > 179.98)) coasts.push({ a, c });
    });
    return { R, order, uses, arcCells, ringCells, coasts };
  }

  /** 陸と海・どの国か。返り値：gather の中身と、{ ring（マスごとの輪の番号。海は -1）, own2（2倍の細かさの、形の番号） } */
  function raster(v, M, target, around, seed) {
    const { gw, gh } = v; const g = gather(v, M, target, around, seed); const N = gw * gh;
    const ring = new Int32Array(N).fill(-1); const own2 = new Int16Array(N * 4).fill(-1);
    g.order.forEach((i) => {
      const r = g.R[i];
      if (!r.nb) { ring.fill(i); own2.fill(r.s); return; } // 地図ぜんぶが、この輪の中
      const c = g.ringCells(r);
      r.c = c;
      scan(c, gw, gh, 1, (y, a, b) => ring.fill(i, y * gw + a, y * gw + b));
      scan(c, gw * 2, gh * 2, 2, (y, a, b) => own2.fill(r.s, y * gw * 2 + a, y * gw * 2 + b));
    });
    return Object.assign(g, { ring, own2 });
  }

  /**
   * 地図を作る前に見せる、形だけの見本（すぐに出せるように、線だけを使う）。座標はマス（右下が w, h）。
   * 返り値：{ w, h, km, world, rings: [{ c（輪の点。null なら地図ぜんぶ）, t（選んだ所か） }], coasts, borders（国境）, prefs（都道府県の境）, rivers, lakes, towns: [{ x, y, cap }] }
   */
  function sketch(id, o) {
    const it = item(id); const opts = Object.assign(defaults(it), o || {});
    const target = it.rings(); const v = windowOf(it, target, opts); const M = mapper(v); const world = !!v.world;
    const g = gather(v, M, target, world || opts.around, 1, true); const lim = limOf(v);
    const borders = []; const prefs = [];
    g.uses.forEach((l, a) => {
      if (l.length < 2) return;
      const [p, q] = l.map((i) => D.shapes[g.R[i].s]); if (p === q) return;
      const jp = p.t === 'jp' && q.t === 'jp'; (jp ? prefs : borders).push(g.arcCells(a));
    });
    const out = { w: v.gw, h: v.gh, km: v.km, world, name: it.name, rings: g.order.map((i) => ({ c: g.R[i].nb ? g.ringCells(g.R[i]) : null, t: g.R[i].t })), coasts: g.coasts.map((c) => c.c), borders, prefs, rivers: [], lakes: lakesOf(v, M).map((l) => l.c), towns: [] };
    D.rivers.forEach((r, i) => { if (r[3] / (v.km * v.km) > (world ? 60 : 90) && isNear(v, D.riverPts[i], lim)) out.rivers.push(toCells(D.riverPts[i], M, i, false)); });
    const p = [0, 0]; const inn = new Map(); const wt = world && new Set(D.world.towns);
    D.places.forEach(([name, lon, lat, rank, flag]) => {
      if (wt ? !wt.has(name) : !v.P || v.near(lon, lat) < 0) return;
      M.to(lon, lat, p); if (!(p[0] > 3 && p[1] > 3 && p[0] < v.gw - 3 && p[1] < v.gh - 3)) return;
      if (!world) { const own = g.order.some((i) => g.R[i].t && !inn.has(name) && inRing(g.R[i].l, lon, lat)); if (!own && (!opts.around || flag < 2)) return; }
      out.towns.push({ x: p[0], y: p[1], cap: flag === 2, r: rank - flag * 2.2 });
    });
    out.towns = out.towns.sort((a, b) => a.r - b.r).slice(0, world ? 40 : 28);
    return out;
  }

  /** 点の列（線）までの距離を、まわり 4 マスまで正確に書きこむ */
  function near4(cd, gw, gh, c, from, mark, id) {
    const RCH = 4;
    for (let i = 0; i + 3 < c.length; i += 2) {
      let ax = c[i]; let ay = c[i + 1]; const ex = c[i + 2]; const ey = c[i + 3];
      if (Math.max(ax, ex) < -RCH || Math.min(ax, ex) > gw + RCH || Math.max(ay, ey) < -RCH || Math.min(ay, ey) > gh + RCH) continue;
      const L = Math.hypot(ex - ax, ey - ay); const st = Math.min(2000, Math.max(1, Math.ceil(L / 4)));
      for (let s = 0; s < st; s++) {
        const bx = s === st - 1 ? ex : ax + (ex - ax) / (st - s); const by = s === st - 1 ? ey : ay + (ey - ay) / (st - s);
        const dx = bx - ax; const dy = by - ay; const q = dx * dx + dy * dy;
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx) - RCH)); const x1 = Math.min(gw - 1, Math.ceil(Math.max(ax, bx) + RCH)); const y0 = Math.max(0, Math.floor(Math.min(ay, by) - RCH)); const y1 = Math.min(gh - 1, Math.ceil(Math.max(ay, by) + RCH));
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = x + 0.5 - ax; const py = y + 0.5 - ay; const t = q ? clamp((px * dx + py * dy) / q, 0, 1) : 0;
          const d = Math.hypot(px - dx * t, py - dy * t); const k = y * gw + x;
          if (d < cd[k]) { cd[k] = d; if (mark) mark[k] = id; }
        }
        ax = bx; ay = by;
      }
    }
    return from;
  }
  /** 正確に測った所から先の距離を、となりへ広げて求める */
  function spread(cd, gw, gh) {
    const D2 = Math.SQRT2;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const k = y * gw + x; let v = cd[k]; if (x) v = Math.min(v, cd[k - 1] + 1); if (y) { v = Math.min(v, cd[k - gw] + 1); if (x) v = Math.min(v, cd[k - gw - 1] + D2); if (x < gw - 1) v = Math.min(v, cd[k - gw + 1] + D2); } cd[k] = v; }
    for (let y = gh - 1; y >= 0; y--) for (let x = gw - 1; x >= 0; x--) { const k = y * gw + x; let v = cd[k]; if (x < gw - 1) v = Math.min(v, cd[k + 1] + 1); if (y < gh - 1) { v = Math.min(v, cd[k + gw] + 1); if (x < gw - 1) v = Math.min(v, cd[k + gw + 1] + D2); if (x) v = Math.min(v, cd[k + gw - 1] + D2); } cd[k] = v; }
  }

  // ───────────────── 高さと地面 ─────────────────
  /** 街なか（0〜1）：日本の市区町村の役所のまわり。大きな町ほど広く。平らな所なら、ここには森を生やさない（地面の種類の格子は 27km ごとなので、街は分からない） */
  function builtUp(v, M) {
    const { gw, gh } = v; const out = new Float32Array(gw * gh); const lim = limOf(v); const p = [0, 0];
    D.places.concat(D.more).forEach(([name, lon, lat, rank, , lonF, latF, code]) => {
      if ((!code && !lonF) || v.near(lon, lat) < lim) return;
      const R = (/区$/.test(name) ? 3.4 : rank <= 2 ? 5.5 : rank <= 4 ? 4 : rank <= 10 ? 2.4 : rank === 11 ? 1 : 0.5) / v.km; if (R < 0.8) return;
      M.to(lonF || lon, latF || lat, p); const [cx, cy] = p; const w = R * 1.3;
      for (let y = Math.max(0, Math.floor(cy - w)); y < Math.min(gh, cy + w); y++) for (let x = Math.max(0, Math.floor(cx - w)); x < Math.min(gw, cx + w); x++) { const u = 1 - smooth(Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / R, 0.5, 1.3); const k = y * gw + x; if (u > out[k]) out[k] = u; }
    });
    return out;
  }
  /** 高さの格子の値（0〜1）。こまかい格子がある所はそれを使い、格子の縁では、あらい格子となめらかにつなぐ */
  let reliefs = []; // いま作っている地図にかかる格子だけ（小さな島のこまかい格子が、たくさんあるため）
  function useReliefs(v, M) {
    if (v.world) { reliefs = D.reliefs.filter((g) => g.s > 0.15); return; }
    let w = 999; let s = 99; let e = -999; let n = -99; const p = [0, 0]; const turn = (x) => (x - v.lon0 > 180 ? x - 360 : x - v.lon0 < -180 ? x + 360 : x);
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) { M.from(v.gw * i / 12, v.gh * j / 12, p); const x = turn(p[0]); w = Math.min(w, x); e = Math.max(e, x); s = Math.min(s, p[1]); n = Math.max(n, p[1]); }
    const m = 1 + (e - w) * 0.05;
    reliefs = D.reliefs.filter((g) => g.s > 0.03 || (g.s * 111 > v.km * 0.3 && g.b[0] < e + m && g.b[2] > w - m && g.b[1] < n + m && g.b[3] > s - m));
  }
  function reliefAt(lon, lat) {
    let left = 1; let sum = 0; lat = clamp(lat, -85.9, 83.9); // 高さの格子は、南緯86度・北緯84度まで
    if (lon > 180) lon -= 360; else if (lon < -180) lon += 360;
    for (const g of reliefs) {
      const [w, s, e, n] = g.b;
      if (lon <= w || lon >= e || lat <= s || lat >= n) continue;
      const whole = e - w > 359;
      const edge = Math.min(whole ? 9 : lon - w, whole ? 9 : e - lon, lat - s, n - lat);
      const k = whole ? 1 : Math.min(1, edge / (g.s < 0.03 ? g.s * 1.5 : 0.5));
      const fx = (lon - w) / g.s - 0.5; const fy = (n - lat) / g.s - 0.5;
      const x0 = Math.floor(fx); const y0 = Math.floor(fy); const tx = fx - x0; const ty = fy - y0;
      const X = (x) => (whole ? (x + g.w) % g.w : clamp(x, 0, g.w - 1)); const Y = (y) => clamp(y, 0, g.h - 1) * g.w;
      const v = ((g.data[Y(y0) + X(x0)] * (1 - tx) + g.data[Y(y0) + X(x0 + 1)] * tx) * (1 - ty) + (g.data[Y(y0 + 1) + X(x0)] * (1 - tx) + g.data[Y(y0 + 1) + X(x0 + 1)] * tx) * ty) / 63;
      sum += v * left * k; left *= 1 - k;
      if (left < 0.01) break;
    }
    return left < 0.99 ? sum / (1 - left) : 0.05;
  }
  /** 高さの格子の、そこでの1マスの大きさ（度） */
  const reliefStep = (lon, lat) => { for (const g of reliefs) if (lon > g.b[0] && lon < g.b[2] && lat > g.b[1] && lat < g.b[3]) return g.s; return 0.2; };
  /** 格子の値 → およその標高（m）。tools/realmap/ground.mjs の curve の逆 */
  const CURVE = [[0, 0.03], [50, 0.07], [200, 0.15], [500, 0.27], [900, 0.39], [1500, 0.52], [2200, 0.64], [3000, 0.76], [4000, 0.86], [5000, 0.93], [6500, 1]];
  const metres = (h) => { for (let i = 1; i < CURVE.length; i++) if (h <= CURVE[i][1]) { const [a, p] = CURVE[i - 1]; const [b, q] = CURVE[i]; return a + (b - a) * (h - p) / (q - p); } return 6500; };
  /** 地面の種類（tools/realmap/ground.mjs の COVER の番号） */
  function coverAt(lon, lat) {
    const c = D.cover; const x = ((Math.floor((lon + 180) / c.s) % c.w) + c.w) % c.w; const y = clamp(Math.floor((90 - lat) / c.s), 0, c.h - 1);
    const i = y * c.w + x; return (D.coverData[i >> 1] >> ((i & 1) * 4)) & 15;
  }
  /** 地面の種類ごとの [木の多さ, 木の種類（1 森・5 密林）, 下の地面の [種類, 割合] …] */
  const GROUND = [[0.1, 1, [0, 1]], [0.28, 1, [0, 1]], [0.48, 1, [0, 1]], [0.8, 1, [0, 1]], [0.84, 5, [0, 1]], [0.46, 5, [0, 1]], [0.03, 1, [0, 0.62], [6, 1]], [0, 1, [2, 1]], [0, 1, [2, 0.55], [6, 1]], [0, 1, [4, 1]], [0, 1, [6, 0.42], [0, 1]], [0, 1, [6, 0.6], [7, 1]]];

  /** 1マスより小さい島の、真ん中のマスの高さ（となりの海との間で、岸がちょうどその大きさになるように） */
  const dotHeight = (r, sea) => clamp(r / Math.max(0.12, 1 - r) * -sea, 0.012, 0.09);

  function terrain(v, M, rs, lakes, seed, ridge) {
    const E = NS.MapEngine; const { gw, gh } = v; const N = gw * gh; const p = [0, 0]; useReliefs(v, M);
    const cd = new Float32Array(N).fill(99);
    rs.coasts.forEach((c) => near4(cd, gw, gh, c.c));
    lakes.forEach((l) => near4(cd, gw, gh, l.c));
    spread(cd, gw, gh);
    const land = new Uint8Array(N); const lake = new Int16Array(N).fill(-1);
    for (let k = 0; k < N; k++) land[k] = rs.ring[k] >= 0 ? 1 : 0;
    lakes.forEach((l, i) => scan(l.c, gw, gh, 1, (y, a, b) => { for (let x = a; x < b; x++) { const k = y * gw + x; if (land[k]) { land[k] = 0; lake[k] = i; } } }));

    // 高さ
    const H = new Float32Array(N); const rel = new Float32Array(N); const near = v.sheet ? new Float32Array(N) : null; // near … そこでの高さの格子の細かさ
    const q = [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]];
    let top = 0;
    const deg = v.km / 111.2;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const k = y * gw + x;
      if (!land[k]) continue;
      M.from(x + 0.5, y + 0.5, p);
      let r;
      if (deg > reliefStep(p[0], p[1]) * 1.2) { r = 0; q.forEach(([a, b]) => { M.from(x + a, y + b, p); r += reliefAt(p[0], p[1]) / 4; }); } else r = reliefAt(p[0], p[1]);
      rel[k] = r; if (near) near[k] = reliefStep(p[0], p[1]);
      if (r > top) top = r;
    }
    // 低い土地ばかりの国では、いちばん高い所が山に見えるくらいまで、少しだけのばす
    // 拡大した紙（v.sheet。js/realzoom.js）では、となりの紙とつながるように、のばし方とゆらぎを、もとの地図ぜんぶで数えた番地（X0, Y0）から決める
    const z = v.sheet || null; const X0 = z ? z.X0 : 0; const Y0 = z ? z.Y0 : 0;
    const kx = z ? z.kx : clamp(0.6 / Math.max(0.2, top), 1, 1.4);
    const stepKm = reliefStep(v.lon0, v.lat0) * 111; const detail = clamp(Math.log2(stepKm / v.km) / 3, 0, 1);
    const ridged = (x, y) => { const n = E.vnoise(x, y); return 1 - Math.abs(n * 2 - 1); };
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const k = y * gw + x; const d = cd[k];
      if (!land[k]) { H[k] = lake[k] >= 0 ? -clamp(0.045 * d + 0.012, 0.012, 0.3) : -clamp(0.045 * Math.min(d, 1) + 0.026 * Math.max(0, d - 1), 0.006, 0.6); continue; }
      let r = 0.03 + (rel[k] - 0.03) * kx;
      if (z) { if (r > 0.2) r += z.rough(x + X0, y + Y0, near[k]) * smooth(r, 0.2, 0.5); } else if (detail > 0 && r > 0.2) {
        // もとの高さの格子より細かい地図では、山に尾根と谷を足す
        const a = 0.085 + 0.05 * (1 - detail);
        r += (ridged(x * a + seed % 97, y * a) * 0.65 + ridged(x * a * 2.3, y * a * 2.3 + seed % 89) * 0.35 - 0.62) * 0.34 * detail * smooth(r, 0.2, 0.5);
      }
      H[k] = clamp(0.045 * d, 0.012, 0.05) + Math.max(0, r - 0.04) * smooth(d, 0.2, 3.2);
    }

    // 山だらけの土地では、どこも山の絵で埋まって、盆地や谷が見えなくなる。高い方から4割ほどが山になるように、その下をおさえる
    if (z) z.press(H, land); else if (!v.world) {
      const hs = []; for (let k = 0; k < N; k++) if (land[k]) hs.push(H[k]);
      hs.sort((a, b) => a - b); const q6 = hs[Math.floor(hs.length * 0.6)] || 0; const lo = 0.22;
      if (q6 > 0.42) for (let k = 0; k < N; k++) if (land[k] && H[k] > lo) H[k] = H[k] < q6 ? lo + (H[k] - lo) * (0.42 - lo) / (q6 - lo) : 0.42 + (H[k] - q6) * 0.58 / (1 - q6);
    }

    // せまい海峡・運河：別々の陸どうしが、マス目の上でくっつかないように、間を水にする
    const mass = masses(rs); const small = new Float64Array(rs.R.length);
    for (let k = 0; k < N; k++) if (land[k]) small[mass[rs.ring[k]]]++;
    const cut = (a, b) => {
      if (!land[a] || !land[b]) return;
      const p1 = mass[rs.ring[a]]; const p2 = mass[rs.ring[b]];
      if (p1 === p2 || small[p1] < 3 || small[p2] < 3) return;
      const w = cd[a] < cd[b] ? a : b;
      land[w] = 0; H[w] = -0.03;
    };
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const k = y * gw + x; if (x + 1 < gw) cut(k, k + 1); if (y + 1 < gh) { cut(k, k + gw); if (x + 1 < gw) cut(k, k + gw + 1); if (x) cut(k, k + gw - 1); } }

    // 細長い島（環礁など）：マスの真ん中を通らない所は塗られず、短く切れたり消えたりする。広さが足りないときは、島がかかっているマスを、かかっている割合に合わせた太さで足す
    if (!v.world) rs.R.forEach((r, i) => {
      const a = r.area / (v.km * v.km); if (r.hole || !r.c || a < 0.8 || a > 90) return;
      const cov = new Map(); scan(r.c, gw * 4, gh * 4, 4, (y, x0, x1) => { for (let x = x0; x < x1; x++) { const k = (y >> 2) * gw + (x >> 2); cov.set(k, (cov.get(k) || 0) + 1); } });
      let n = 0; cov.forEach((c, k) => { if (land[k] && rs.ring[k] === i) n++; });
      if (n > a * 0.75) return;
      Array.from(cov).filter(([k, c]) => c > 1 && !land[k] && lake[k] < 0).forEach(([k, c]) => {
        const x = k % gw; const y = (k - x) / gw; if (x < 1 || y < 1 || x > gw - 2 || y > gh - 2) return;
        let sea = 0; let m = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = k + dy * gw + dx; if (land[j]) { if (mass[rs.ring[j]] !== mass[i]) return; } else if (!dx || !dy) { if (j !== k) { sea += H[j]; m++; } } }
        H[k] = dotHeight(clamp(Math.sqrt(c / 16 / Math.PI) * 0.8, 0.2, 0.5), Math.min(-0.01, m ? sea / m : -0.02)); land[k] = 1; rs.ring[k] = i; rel[k] = 0.05; small[mass[i]]++;
      });
    });

    // 1マスに足りない小さな島：まわりが海なら、点で残す（多すぎる所では、大きい島から）
    const dots = [];
    rs.R.forEach((r, i) => {
      if (r.hole || !r.c || small[mass[i]] > 0) return;
      const a = r.area / (v.km * v.km);
      if (a > 6 || (a < 0.35 && !(r.t && a > 0.04) && !v.world) || (v.world && a < 0.05)) return;
      let x = 0; let y = 0; for (let j = 0; j < r.c.length; j += 2) { x += r.c[j]; y += r.c[j + 1]; }
      x = x * 2 / r.c.length; y = y * 2 / r.c.length;
      if (x > 1 && y > 1 && x < gw - 2 && y < gh - 2) dots.push({ x, y, a, i });
    });
    dots.sort((a, b) => b.a - a.a).forEach((o) => {
      const cx = Math.floor(o.x); const cy = Math.floor(o.y); let ok = true;
      for (let dy = -1; dy <= 1 && ok; dy++) for (let dx = -1; dx <= 1; dx++) if (land[(cy + dy) * gw + cx + dx]) { ok = false; break; }
      if (!ok) return;
      const k = cy * gw + cx; let sea = 0; [k - 1, k + 1, k - gw, k + gw].forEach((j) => { sea += H[j] / 4; });
      H[k] = dotHeight(clamp(Math.sqrt(o.a / Math.PI), 0.3, 0.62), Math.min(-0.01, sea)); land[k] = 1; rs.ring[k] = o.i; rel[k] = 0.05;
    });

    // 斜面の多さ（0〜1。まわり 1.2km の中の、高さの差 25m〜90m）。低い島でも、山がちなら森になる（平らな所は、畑や草地）
    const hilly = new Float32Array(N);
    if (!v.world && v.km < 2.6) {
      const w = clamp(Math.round(1.2 / v.km), 1, 8); const wide = Math.max(1, w * v.km / 1.2); const m = new Float32Array(N).fill(-1); for (let k = 0; k < N; k++) if (land[k]) m[k] = metres(rel[k]);
      const lo = new Float32Array(N).fill(9e9); const hi = new Float32Array(N).fill(-1);
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const k = y * gw + x; let a = 9e9; let b = -1; for (let j = Math.max(0, x - w); j <= Math.min(gw - 1, x + w); j++) { const q1 = m[y * gw + j]; if (q1 < 0) continue; if (q1 < a) a = q1; if (q1 > b) b = q1; } lo[k] = a; hi[k] = b; }
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const k = y * gw + x; if (!land[k]) continue; let a = 9e9; let b = -1; for (let j = Math.max(0, y - w); j <= Math.min(gh - 1, y + w); j++) { const i = j * gw + x; if (lo[i] < a) a = lo[i]; if (hi[i] > b) b = hi[i]; } hilly[k] = smooth((b - a) / wide, 25, 90); }
    }

    // 地面
    const B = new Uint8Array(N); const world = !!v.world; const ns = 40 / (gw + gh) + 0.05; const town = v.fine || z ? builtUp(v, M) : null;
    const bare = new Uint8Array(N); // 木の生えない所（氷・ツンドラ・高い荒れ地）
    // 地面の種類の格子は粗いので、境目が四角く見えないように、ゆがめて読む（地図が細かいほど、大きく）
    const wa = clamp(D.cover.s * 111 / v.km * 0.95, 1.5, 18); const wf = Math.min(0.21, 1.1 / wa);
    const bend = (x, y, q) => (E.vnoise(x * wf + q, y * wf + q * 3) - 0.5) * 2 * wa + (E.vnoise(x * wf * 2.7 + q * 5, y * wf * 2.7) - 0.5) * wa * 0.7;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const k = y * gw + x;
      if (!land[k]) continue;
      if (z) z.ground(x, y, p); else M.from(x + 0.5 + bend(x, y, 3), clamp(y + 0.5 + bend(x, y, 9), 0.1, gh - 0.1), p);
      const cv = coverAt(p[0], p[1]); const g = GROUND[cv] || GROUND[0];
      if (cv >= 9) bare[k] = cv;
      if (cv === 9 && (world || Math.abs(p[1]) > 58)) H[k] = ridge && ridge[k] && cd[k] > 1 ? 0.42 + 0.24 * ridged((x + X0) * 0.09 + seed % 97, (y + Y0) * 0.09) : Math.min(H[k], world ? 0.43 : 0.41); // 高い雪原は岩の色になるので、氷は低めに。氷の上に出ている山脈だけ、山に
      const lat = Math.abs(p[1]); const r = rel[k];
      const n = z ? z.woods(x + X0, y + Y0) : clamp(((E.vnoise(x * ns * 1.6 + seed % 71, y * ns * 1.6) * 0.62 + E.vnoise(x * ns * 4 + 31, y * ns * 4 + 7) * 0.38) - 0.5) * 2.1 + 0.5, 0, 1);
      let trees = g[0] * (g[1] === 1 && g[0] < 0.9 ? (v.km < 4 ? 0.2 + 0.8 * Math.max(smooth(r, 0.08, 0.24), hilly[k]) : 0.42 + 0.58 * smooth(r, 0.08, 0.24)) + (lat > 52 ? 0.25 : 0) : 1);
      if (town && town[k]) trees *= 1 - town[k] * (1 - Math.max(smooth(r, 0.08, 0.24), hilly[k]));
      let b;
      if (n < trees) b = g[1];
      else {
        const m = E.vnoise((x + X0) * 0.12 + 57, (y + Y0) * 0.12 + 13); b = g[2][0]; for (let i = 2; i < g.length; i++) { b = g[i][0]; if (m < 0.5 + (g[i][1] - 0.5) * 0.7) break; }
        // ツンドラの残り雪：北へ行くほど低い所にも。いくつかの細かさのゆらぎを重ねて、角ばらない形に
        if (cv === 10 && metres(r) > (72 - lat) * 110 && 0.5 * E.vnoise((x + X0) * 0.09 + 21, (y + Y0) * 0.09 + 77) + 0.3 * E.vnoise((x + X0) * 0.23 + 5, (y + Y0) * 0.23 + 31) + 0.2 * E.vnoise((x + X0) * 0.51 + 9, (y + Y0) * 0.51 + 3) > 0.68) b = 4;
      }
      if (b !== 4) {
        const e = metres(r); const line = lat > 70 ? 600 : lat > 25 ? 5200 - (lat - 25) * 102 : 5200; // 雪の残る高さ（およそ。低緯度ほど高い）
        if (e > line) { b = 4; bare[k] = 9; } else if (H[k] > 0.62 && b !== 2) b = 7;
      }
      B[k] = b;
    }
    // 砂漠の中に草地がぽつぽつ混ざる、といった1マスのちがいは、まわりにそろえる
    if (!world) for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) { const k = y * gw + x; if (land[k] && B[k] !== B[k - 1] && B[k - 1] === B[k + 1] && B[k - 1] === B[k - gw] && land[k - 1] && land[k + 1]) B[k] = B[k - 1]; }
    return { H, B, cd, land, lake, rel, bare };
  }

  /** 陸のまとまり：線を分けあう（陸でつながる）輪どうしを、同じ番号に */
  function masses(rs) {
    const par = rs.R.map((_, i) => i); const root = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
    rs.uses.forEach((l) => { for (let i = 1; i < l.length; i++) par[root(l[i])] = root(l[0]); });
    // 同じ形の、穴の輪は、その外の輪と同じ陸
    rs.R.forEach((r, i) => { if (r.hole) { const o = rs.R.findIndex((q) => q.s === r.s && !q.hole && q.area > r.area); if (o >= 0 && root(o) !== root(i)) par[root(i)] = root(o); } });
    return par.map((_, i) => root(i));
  }

  // ───────────────── 湖と川 ─────────────────
  /** 地図の近くにあるか（点のどれかが） */
  const isNear = (v, a, lim) => { if (v.world) return true; for (let i = 0; i < a.length; i += 2) if (v.near(a[i], a[i + 1]) > lim) return true; return false; };
  const limOf = (v) => (v.world ? -2 : v.reach ? Math.cos(Math.min(Math.PI, v.reach * 1.05)) : Math.cos(Math.min(Math.PI, Math.hypot(v.gw, v.gh) / 2 * v.km * 1.05 / EARTH)));

  /** 氷でおおわれた土地で、氷の上に頭を出している山脈のマス */
  function iceRidges(v, M) {
    const out = new Uint8Array(v.gw * v.gh); const lim = limOf(v);
    D.areas.forEach((a, i) => { if (a[1] === 'range' && isNear(v, D.areaPts[i], lim)) scan(toCells(D.areaPts[i], M, 0, false), v.gw, v.gh, 1, (y, x0, x1) => { if (x1 > x0) out.fill(1, y * v.gw + x0, y * v.gw + x1); }); });
    return out;
  }

  function lakesOf(v, M) {
    const lim = limOf(v); const out = []; const min = v.world ? 1.6 : 2.2;
    D.lakes.forEach(([name, rank, area], i) => {
      if (area / (v.km * v.km) < min || !isNear(v, D.lakePts[i], lim)) return;
      const c = toCells(D.lakePts[i], M, i, false); // 閉じる
      const c2 = new Float64Array(c.length + 2); c2.set(c); c2[c.length] = c[0]; c2[c.length + 1] = c[1];
      out.push({ name, rank, c: c2, cells: area / (v.km * v.km) });
    });
    return out;
  }

  /** 川の印：はじめとおわりの点から（データの並びが変わっても、同じ川と分かるように） */
  const riverKey = (i) => { const a = D.riverPts[i]; const q = (x) => Math.round(x * 100); return 'r' + [q(a[0]), q(a[1]), q(a[a.length - 2]), q(a[a.length - 1])].join(); };
  /** 川の線。海・湖の中と地図の外は切り、流れこむ川は、合流する川につなぐ */
  function riversOf(v, M, t, seed) {
    const { gw, gh } = v; const lim = limOf(v); const wide = v.km * v.km;
    const E = NS.MapEngine; const out = []; const made = new Map(); const min = v.world ? 34 : 24;
    const wet = (x, y) => E.sampleH(t.H, gw, gh, 1, x, y) <= 0;
    D.rivers.forEach(([name, rank, to, drain, t0], i) => {
      const A = drain / wide;
      if (A < min || !isNear(v, D.riverPts[i], lim)) return;
      const c = toCells(D.riverPts[i], M, i, false);
      // こまかく分けた点（0.6マスごと）で、陸の上の区間を取り出す
      const P = []; let len = 0; const S = [];
      for (let j = 0; j < c.length; j += 2) {
        if (j) { const dx = c[j] - c[j - 2]; const dy = c[j + 1] - c[j - 1]; const L = Math.hypot(dx, dy); if (L > 80) { P.push(null); S.push(len); } else { const st = Math.min(200, Math.ceil(L / 0.6)); for (let s = 1; s < st; s++) { P.push([c[j - 2] + dx * s / st, c[j - 1] + dy * s / st]); S.push(len + L * s / st); } len += L; } }
        P.push([c[j], c[j + 1]]); S.push(len);
      }
      const runs = []; let a = -1; let gap = 0;
      const inside = (q) => q && q[0] > -1 && q[1] > -1 && q[0] < gw + 1 && q[1] < gh + 1;
      for (let j = 0; j <= P.length; j++) {
        const q = P[j]; const off = j === P.length || !inside(q); const w = !off && wet(q[0], q[1]);
        if (off || w) { if (a >= 0) { if (off) { runs.push([a, j - 1, 'edge']); a = -1; gap = 0; } else { gap++; const g = S[j] - S[j - gap]; if (g > 1.6) { runs.push([a, j - gap, 'water', j]); a = -1; gap = 0; } } } } else { if (a < 0) a = j; gap = 0; }
        if (j === P.length && a >= 0) runs.push([a, P.length - 1, 'end']);
      }
      const ids = [];
      runs.forEach(([b, e, how, wj], ri) => {
        if (S[e] - S[b] < 2) return;
        let hi = e; if (how === 'water') { const lk = t.lake[clamp(Math.floor(P[wj][1]), 0, gh - 1) * gw + clamp(Math.floor(P[wj][0]), 0, gw - 1)] >= 0; while (hi < P.length - 1 && P[hi + 1] && S[hi] - S[e] < (lk ? 0.8 : 1.2)) hi++; }
        const pts = simplify(P.slice(b, hi + 1), 0.22).map(([x, y]) => [r1(x * CELL), r1(y * CELL)]);
        if (pts.length < 2) return;
        const w = clamp(0.62 + 0.5 * Math.log10(A / 24), 0.6, 2.1); const stream = to >= 0 && A < 260;
        const ln = { id: 'ln' + E.sid(), kind: stream ? 'stream' : 'river', points: pts, name: name || '', w: Math.round(clamp(stream ? w * 1.05 : w, 0.6, 2.1) * 100) / 100, wobble: 0.1, gen: 'river' };
        if (t0 > 0.03) ln.t0 = t0;
        if (S[b] / (len || 1) > 0.01 || S[hi] / (len || 1) < 0.99) ln.tr = [Math.round(S[b] / len * 1000) / 1000, Math.round(S[hi] / len * 1000) / 1000];
        ids.push({ ln, end: P[hi], how, last: ri === runs.length - 1 && how === 'end' });
        out.push(ln);
        ln._a = A; ln._rank = rank; ln._k = riverKey(i);
      });
      if (ids.length) made.set(i, ids);
    });
    // 合流：流れこむ先の線のうち、終わりの点に近いもの
    made.forEach((ids, i) => {
      const e = ids[ids.length - 1]; const to = D.rivers[i][2];
      if (!e.last || to < 0 || !made.has(to)) return;
      const ex = e.end[0] * CELL; const ey = e.end[1] * CELL; let best = null; let bd = 10;
      made.get(to).forEach((q) => { const P = q.ln.points; for (let j = 0; j + 1 < P.length; j++) { const d = segDist(ex, ey, P[j], P[j + 1]); if (d < bd) { bd = d; best = q.ln.id; } } });
      if (best) e.ln.into = best;
    });
    return out;
  }
  const segDist = (x, y, a, b) => { const dx = b[0] - a[0]; const dy = b[1] - a[1]; const q = dx * dx + dy * dy; const t = q ? clamp(((x - a[0]) * dx + (y - a[1]) * dy) / q, 0, 1) : 0; return Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y); };
  /** 折れ線の間引き（Ramer–Douglas–Peucker） */
  function simplify(pts, eps) {
    if (pts.length < 3) return pts.slice();
    const keep = new Uint8Array(pts.length); keep[0] = 1; keep[pts.length - 1] = 1; const st = [[0, pts.length - 1]];
    while (st.length) { const [a, b] = st.pop(); let m = eps; let mi = -1; for (let i = a + 1; i < b; i++) { const d = segDist(pts[i][0], pts[i][1], pts[a], pts[b]); if (d > m) { m = d; mi = i; } } if (mi > 0) { keep[mi] = 1; st.push([a, mi], [mi, b]); } }
    return pts.filter((_, i) => keep[i]);
  }

  // ───────────────── 国・都道府県の範囲 ─────────────────
  /** となりと違う色に（いつも同じ結果になるよう、大きい順に決まった順で） */
  function colorsOf(n, size, pairs) {
    const C = NS.MapEngine.COUNTRY_COLORS; const adj = Array.from({ length: n }, () => new Set());
    pairs.forEach(([a, b]) => { adj[a].add(b); adj[b].add(a); });
    const col = new Array(n).fill(-1); const used = new Array(C.length).fill(0);
    Array.from({ length: n }, (_, i) => i).sort((a, b) => adj[b].size - adj[a].size || size[b] - size[a]).forEach((i) => {
      const no = new Set(Array.from(adj[i], (j) => col[j])); let best = -1;
      for (let c = 0; c < C.length; c++) if (!no.has(c) && (best < 0 || used[c] < used[best])) best = c;
      col[i] = best < 0 ? i % C.length : best; used[col[i]]++;
    });
    return col.map((c) => C[c]);
  }

  /** 輪の中の面積（マス²。時計回りは負） */
  function ringArea(pts) { let a = 0; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += pts[j][0] * pts[i][1] - pts[i][0] * pts[j][1]; return a / 2; }
  /** 輪を、地図の外（余白ぶんだけ外まで）で切り落とす（Sutherland–Hodgman） */
  function clipRing(pts, gw, gh, pad) {
    const sides = [[1, 0, pad], [-1, 0, gw + pad], [0, 1, pad], [0, -1, gh + pad]]; // a*x + b*y + c >= 0 が、地図の中（余白ぶんだけ外まで）
    let out = pts;
    sides.forEach(([a, b, c]) => {
      if (!out.length) return;
      const inn = (p) => a * p[0] + b * p[1] + c >= 0;
      const cut = (p, q) => { const dp = a * p[0] + b * p[1] + c; const dq = a * q[0] + q[1] * b + c; const t = dp / (dp - dq); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; };
      const next = [];
      out.forEach((q, i) => { const p = out[(i - 1 + out.length) % out.length]; const ip = inn(p); const iq = inn(q); if (iq) { if (!ip) next.push(cut(p, q)); next.push(q); } else if (ip) next.push(cut(p, q)); });
      out = next;
    });
    return out;
  }
  /**
   * 輪の点を間引く。国境の所はそのまま（点線と同じ線のまま）、岸の所だけ粗くする
   * （岸は陸の形で切り抜くので、細かくても見た目は変わらず、点の数だけが増える）
   */
  /** 点が、輪の中にあるか（マスの座標の点の並び） */
  function inPts(x, y, pts) {
    let hit = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i]; const b = pts[j];
      if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) hit = !hit;
    }
    return hit;
  }

  /** 線（アーク）1本を、マスの座標の点の並びにして間引く。国どうしで同じ線は同じ点になる（帯がずれないように） */
  function arcPts(rs, a, coast, cache) {
    if (!cache.has(a)) {
      const c = rs.arcCells(a); const p = new Array(c.length / 2);
      for (let i = 0; i < p.length; i++) p[i] = [c[i * 2], c[i * 2 + 1]];
      cache.set(a, p.length > 2 ? simplify(p, coast ? 0.8 : 0.16) : p);
    }
    return cache.get(a);
  }

  function growCoast(pts, coast, grow) {
    const n = pts.length; const TAPER = Math.max(2.5, grow * 3); // 国境から、何マスかけて 0 にするか
    const d = new Float64Array(n).fill(Infinity); let any = false;
    for (let i = 0; i < n; i++) if (!coast[i]) { d[i] = 0; any = true; }
    if (any) {
      const step = (i, j) => { const L = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]); if (d[i] + L < d[j]) d[j] = d[i] + L; };
      for (let r = 0; r < 2; r++) { for (let i = 0; i < n; i++) step(i, (i + 1) % n); for (let i = n - 1; i >= 0; i--) step(i, (i - 1 + n) % n); }
    }
    const sgn = ringArea(pts) > 0 ? 1 : -1; // 外むきの向き
    return pts.map((p, i) => {
      const g = grow * Math.min(1, d[i] / TAPER);
      if (!(g > 0)) return p;
      const a = pts[(i - 1 + n) % n]; const b = pts[(i + 1) % n];
      const dx = b[0] - a[0]; const dy = b[1] - a[1]; const L = Math.hypot(dx, dy);
      return L ? [p[0] + sgn * dy / L * g, p[1] - sgn * dx / L * g] : p;
    });
  }
  /**
   * 国の形（色の帯）を、国境の点線とまったく同じ線から作る。同じ国の形どうしで分け合う線は国の中の線なので使わず、
   * 外にむいた線だけをつないで輪にする。岸の線だけ、少し外へふくらませる（塗りは陸の形で切り抜くので、岸との間にすき間ができないように）。
   * 返り値：国ごとの [{ pts（マスの座標）, area }]（作れなかった国は null）
   */
  function shapesOf(rs, of, n, gw, gh, grow) {
    const regOf = (i) => of[rs.R[i].s];
    const thin = new Map(); // 線ごとの、間引いた点（同じ線は1回だけ）
    const kOf = (x, y) => Math.round(x * 32) + ',' + Math.round(y * 32);
    const got = Array.from({ length: n }, () => []);
    rs.R.forEach((r, i) => {
      const g = regOf(i);
      if (g < 0) return;
      // 穴（内側の輪）は、中によその国があるときだけ使う（湖は、国の色をそのまま塗る）
      if (r.hole && !r.l.some((q) => (rs.uses.get(q < 0 ? ~q : q) || []).some((j) => regOf(j) >= 0 && regOf(j) !== g))) return;
      r.l.forEach((q) => {
        const a = q < 0 ? ~q : q; const u = rs.uses.get(a) || [];
        if (u.length > 1 && u.every((j) => regOf(j) === g)) return; // 同じ国どうしで分け合う、国の中の線
        got[g].push([a, q < 0, u.length < 2, !!r.hole]);
      });
    });
    return got.map((list) => {
      if (!list.length) return null;
      const seg = list.map(([a, back, coast, hole]) => {
        const q = arcPts(rs, a, coast, thin); const m = q.length; const pts = new Array(m);
        for (let i = 0; i < m; i++) pts[i] = q[back ? m - 1 - i : i];
        return { pts, coast, hole, used: false };
      });
      const from = new Map();
      seg.forEach((s, i) => { const k = kOf(s.pts[0][0], s.pts[0][1]); if (!from.has(k)) from.set(k, []); from.get(k).push(i); });
      const out = [];
      seg.forEach((s0, i0) => {
        if (s0.used) return;
        const pts = []; const coast = []; let i = i0; let shut = false;
        const head = kOf(s0.pts[0][0], s0.pts[0][1]);
        for (let guard = 0; i != null && guard < 20000; guard++) {
          const s = seg[i]; s.used = true;
          for (let k = 0; k + 1 < s.pts.length; k++) { pts.push(s.pts[k]); coast.push(s.coast); }
          const e = s.pts[s.pts.length - 1];
          if (kOf(e[0], e[1]) === head) { shut = true; break; }
          i = (from.get(kOf(e[0], e[1])) || []).find((j) => !seg[j].used);
          if (i === undefined) i = null;
        }
        if (!shut || pts.length < 3) return;
        const P = pts; const C = coast;
        const area = Math.abs(ringArea(P));
        if (area <= 0.35) return; // 小さすぎるかけらは除く（ふくらませる前の大きさで決める）
        const ring = clipRing(grow > 0 ? growCoast(P, C, grow) : P, gw, gh, 3);
        if (ring.length > 2) out.push({ pts: ring, area, hole: !!s0.hole });
      });
      // 穴（中によその国がある所）は、いちばん小さい、それを囲む輪の穴にする
      const whole = out.filter((q) => !q.hole);
      out.filter((q) => q.hole).forEach((q) => {
        const o = whole.filter((r) => inPts(q.pts[0][0], q.pts[0][1], r.pts)).sort((a, b) => a.area - b.area)[0];
        if (o) (o.holes = o.holes || []).push(q.pts);
      });
      return whole;
    });
  }
  function regionsOf(v, rs, t, opts) {
    const E = NS.MapEngine; const { gw, gh } = v; const N = gw * gh; const w2 = gw * 2; const h2 = gh * 2;
    const of = new Int16Array(D.shapes.length).fill(-1); const regs = []; let jp = -1;
    rs.R.forEach((r) => {
      const s = D.shapes[r.s];
      if (of[r.s] >= 0) { if (r.t) regs[of[r.s]].t = true; return; }
      if (D.nobody.includes(s.c)) return;
      if (s.t === 'jp' && !opts.prefs) { if (jp < 0) { jp = regs.length; regs.push({ name: '日本', t: r.t, code: 'JPN' }); } else if (r.t) regs[jp].t = true; of[r.s] = jp; return; }
      of[r.s] = regs.length; regs.push({ name: s.n, t: r.t, code: s.c });
    });
    // 国の、本土からはなれた一部だけがうつっているときは、そこの名前に（フランス領ギアナなど）
    const seen = new Set(); for (let k = 0; k < N; k++) if (t.land[k] && rs.ring[k] >= 0) seen.add(rs.ring[k]);
    regs.forEach((g, i) => {
      const parts = D.parts.filter((q) => q[7] && q[4] === g.code); if (!parts.length) return;
      const boxes = rs.R.map((r, j) => (of[r.s] === i && seen.has(j) ? info(r.s, r.k).box : null)).filter(Boolean); if (!boxes.length) return;
      const p = parts.find((q) => boxes.every((c) => (c[0] + c[2]) / 2 > q[5][0] && (c[0] + c[2]) / 2 < q[5][2] && (c[1] + c[3]) / 2 > q[5][1] && (c[1] + c[3]) / 2 < q[5][3]));
      if (p) g.name = p[1];
    });
    // 名前の置き場所を決めるための表（1マスごと・陸だけ）
    const lab = new Int16Array(N).fill(-1); const size = new Array(regs.length).fill(0);
    for (let k = 0; k < N; k++) if (t.land[k] && rs.ring[k] >= 0) { const g = of[rs.R[rs.ring[k]].s]; lab[k] = g; if (g >= 0) size[g]++; }
    // 境の線：2つの範囲が分けあう線を、組ごとにつなぐ
    const pairs = new Map();
    rs.uses.forEach((l, a) => {
      if (l.length < 2) return;
      const g1 = of[rs.R[l[0]].s]; const g2 = of[rs.R[l[1]].s];
      if (g1 < 0 || g2 < 0 || g1 === g2) return;
      const key = Math.min(g1, g2) + ',' + Math.max(g1, g2);
      if (!pairs.has(key)) pairs.set(key, []);
      pairs.get(key).push(rs.arcCells(a));
    });
    const color = colorsOf(regs.length, size, Array.from(pairs.keys(), (k) => k.split(',').map(Number)));
    // 国の形（色の帯）は、国境の点線とまったく同じ線から作る（帯と点線がずれないように）
    const shapes = shapesOf(rs, of, regs.length, gw, gh, COAST_GROW);
    // 線がつながらなかった国だけ、マスの表からたどる（念のための備え）
    const need = regs.map((g, i) => (size[i] && !(shapes[i] && shapes[i].length) ? i : -1)).filter((i) => i >= 0);
    if (need.length) {
      const L2 = new Int16Array(N * 4); let edge = [];
      for (let i = 0; i < L2.length; i++) L2[i] = rs.own2[i] < 0 ? -1 : of[rs.own2[i]] < 0 ? -2 : of[rs.own2[i]];
      // 岸の外へ少しはみ出させる（塗りは陸の形で切り抜かれるので、岸との間にすきまができない）
      for (let i = 0; i < L2.length; i++) if (L2[i] >= 0) { const x = i % w2; if ((x && L2[i - 1] === -1) || (x < w2 - 1 && L2[i + 1] === -1) || (i >= w2 && L2[i - w2] === -1) || (i < L2.length - w2 && L2[i + w2] === -1)) edge.push(i); }
      for (let pass = 0; pass < 5; pass++) {
        const next = [];
        edge.forEach((i) => { const x = i % w2; const put = (j) => { if (L2[j] === -1) { L2[j] = L2[i]; next.push(j); } }; if (x) put(i - 1); if (x < w2 - 1) put(i + 1); if (i >= w2) put(i - w2); if (i < L2.length - w2) put(i + w2); });
        edge = next;
      }
      const box = regs.map(() => [w2, h2, -1, -1]);
      for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) { const g = L2[y * w2 + x]; if (g < 0) continue; const b = box[g]; if (x < b[0]) b[0] = x; if (x > b[2]) b[2] = x; if (y < b[1]) b[1] = y; if (y > b[3]) b[3] = y; }
      need.forEach((i) => { if (box[i][2] < 0) return; shapes[i] = E.traceRegion(L2, w2, h2, i, 14, 0.8, box[i]).map((q) => ({ pts: q.pts.map(([x, y]) => [x / 2, y / 2]), area: q.area / 4 })); });
    }
    const areas = [];
    regs.forEach((g, i) => {
      g.group = E.sid(); g.size = size[i];
      (shapes[i] || []).forEach(({ pts, area, holes }) => {
        const mu = (q) => q.map(([x, y]) => [r1(x * CELL), r1(y * CELL)]);
        const a = { id: 'ar' + E.sid(), points: mu(pts), color: color[i], opacity: 0.36, name: g.name, land: true, group: g.group, gen: 'country', _a: area, _k: 'c' + g.code };
        if (holes && holes.length) a.holes = holes.map(mu);
        areas.push(a);
      });
    });
    areas.sort((a, b) => b._a - a._a).forEach((a) => { delete a._a; });
    const borders = [];
    pairs.forEach((list, key) => {
      const codes = key.split(',').map((k) => regs[+k].code); const pref = opts.prefs && codes.every((c) => /^J/.test(c)); const _k = 'b' + codes.sort().join();
      join(list).forEach((c) => clip(c, gw, gh).forEach((p) => {
        const pts = simplify(p, 0.16).map(([x, y]) => [r1(x * CELL), r1(y * CELL)]);
        if (pts.length >= 2) borders.push({ id: 'ln' + E.sid(), kind: 'border', points: pts, name: '', w: v.world ? 0.7 : pref ? 0.75 : 0.95, wobble: 0.05, gen: 'country', over: !v.world, _k });
      }));
    });
    return { regs, lab, size, areas, borders };
  }
  /** 端の点が同じ線を、つないで長くする */
  function join(list) {
    const key = (x, y) => Math.round(x * 50) + ',' + Math.round(y * 50);
    let L = list.map((c) => { const p = []; for (let i = 0; i < c.length; i += 2) p.push([c[i], c[i + 1]]); return p; });
    for (let again = true; again;) {
      again = false; const at = new Map(); const dead = new Set();
      L.forEach((p, i) => [0, 1].forEach((e) => { const q = e ? p[p.length - 1] : p[0]; const k = key(q[0], q[1]); if (!at.has(k)) at.set(k, []); at.get(k).push([i, e]); }));
      for (const l of at.values()) {
        if (l.length !== 2 || l[0][0] === l[1][0] || dead.has(l[0][0]) || dead.has(l[1][0])) continue;
        const A = l[0][1] ? L[l[0][0]] : L[l[0][0]].slice().reverse(); const B = l[1][1] ? L[l[1][0]].slice().reverse() : L[l[1][0]];
        L.push(A.concat(B.slice(1))); dead.add(l[0][0]); dead.add(l[1][0]); again = true;
      }
      L = L.filter((_, i) => !dead.has(i));
    }
    return L;
  }
  /** 線を、地図の外（少しの余白をふくむ）で切る */
  function clip(p, gw, gh) {
    const inn = (q) => q[0] > -1.5 && q[1] > -1.5 && q[0] < gw + 1.5 && q[1] < gh + 1.5; const out = []; let run = [];
    p.forEach((q, i) => {
      if (inn(q)) { if (!run.length && i && Math.hypot(p[i - 1][0] - q[0], p[i - 1][1] - q[1]) < 30) run.push(p[i - 1]); run.push(q); } else if (run.length) { if (Math.hypot(run[run.length - 1][0] - q[0], run[run.length - 1][1] - q[1]) < 30) run.push(q); out.push(run); run = []; }
    });
    if (run.length) out.push(run);
    return out.filter((r) => r.length > 1);
  }

  // ───────────────── 文字と町の場所 ─────────────────
  /** 置いた文字・町を覚えておいて、重なりを調べる */
  function board(W, H, edge) {
    const G = 32; const cells = new Map(); const items = [];
    const each = (x0, y0, x1, y1, fn) => { for (let y = Math.floor(y0 / G); y <= Math.floor(y1 / G); y++) for (let x = Math.floor(x0 / G); x <= Math.floor(x1 / G); x++) if (fn(x * 1009 + y) === true) return true; return false; };
    const add = (b) => { const i = items.push(b) - 1; each(b[0], b[1], b[2], b[3], (k) => { if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); }); };
    /** 四角 [x0, y0, x1, y1] が空いているか（gap：まわりにあける幅） */
    const free = (b, gx, gy) => b[0] >= edge && b[1] >= edge && b[2] <= W - edge && b[3] <= H - edge && !each(b[0] - (gx || 0), b[1] - (gy || 0), b[2] + (gx || 0), b[3] + (gy || 0), (k) => (cells.get(k) || []).some((i) => { const o = items[i]; return b[0] - (gx || 0) < o[2] && b[2] + (gx || 0) > o[0] && b[1] - (gy || 0) < o[3] && b[3] + (gy || 0) > o[1]; }));
    const glyph = (pts, s) => pts.map(([x, y]) => [x - s * 0.55, y - s * 0.6, x + s * 0.55, y + s * 0.6]);
    return { add, free, freeText: (pts, s, g) => glyph(pts, s).every((b) => free(b, g, g * 0.6)), addText: (pts, s) => glyph(pts, s).forEach(add) };
  }

  const placeKey = (lon, lat) => 't' + Math.round(lon * 100) + ',' + Math.round(lat * 100);
  /** 町。大事な町から順に、名前が重ならない所だけ。拡大した紙（v.sheet）と、都道府県・日本の島の地図では、日本の市区町村も使い、町の位置も、くわしいほうの値にする（it … 地図にした場所） */
  function townsOf(v, M, t, rs, target, opts, it) {
    const { gw, gh } = v; const p = [0, 0]; const out = []; const far = v.reach ? limOf(v) : Math.cos(Math.min(3, Math.hypot(gw, gh) / 2 * v.km * 1.05 / EARTH)); const wt = v.world ? new Map(D.world.towns.map((n, i) => [n, i])) : null;
    const pref = it.kind === 'pref' ? it.id.slice(2) : ''; const more = v.sheet || pref || it.g === 'ji';
    const w = v.sheet ? clamp(Math.ceil(1.6 / v.km), 3, 14) : 3; // 海の上に出てしまう港町を、いちばん近い陸へ寄せる幅（海岸線は、1km ほどずれていることがある）
    (more ? D.places.concat(D.more) : D.places).forEach(([name, lon, lat, rank, flag, lonF, latF, code]) => {
      if (wt && (!wt.has(name) || out.some((q) => q.name === name))) return; // 世界地図は、よく知られた町だけ
      if (!v.world && v.near(lon, lat) < far) return;
      if (more && lonF) M.to(lonF, latF, p); else M.to(lon, lat, p);
      let x = p[0]; let y = p[1];
      if (!(x > 5 && y > 5 && x < gw - 5 && y < gh - 5)) return;
      let k = Math.floor(y) * gw + Math.floor(x);
      if (!t.land[k]) {
        let bd = w + 0.2; let bk = -1;
        for (let dy = -w; dy <= w; dy++) for (let dx = -w; dx <= w; dx++) { const xx = Math.floor(x) + dx; const yy = Math.floor(y) + dy; if (xx < 1 || yy < 1 || xx > gw - 2 || yy > gh - 2) continue; const j = yy * gw + xx; const d = Math.hypot(xx + 0.5 - x, yy + 0.5 - y); if (t.land[j] && d < bd) { bd = d; bk = j; } }
        if (bk < 0) return;
        k = bk; x = k % gw + 0.5; y = Math.floor(k / gw) + 0.5;
      }
      const inn = pref && code ? pref === code : rs.ring[k] >= 0 && rs.R[rs.ring[k]].t; // 県境の線は、すこしずれていることがあるので、分かっていれば、県の番号で
      if (!inn && (!opts.around || (!v.sheet && rank > 4 && flag < 2))) return;
      out.push({ name, x: x * CELL, y: y * CELL, rank, flag, inn, key: placeKey(lon, lat), pr: wt ? wt.get(name) : rank - flag * 2.2 - (inn ? 3 : 0) });
    });
    return out.sort((a, b) => a.pr - b.pr);
  }
  const TOWN = (o) => (o.flag === 2 ? 'sym-capital' : o.flag === 1 || o.rank <= 4 ? 'sym-city' : 'sym-town');
  /** 町を1つ置いてみる。名前は 右・左・下・上 のうち、空いている所に出る（地図の描き方と同じ）。over(四角, 町) … できれば名前をかぶせたくない所か（まだ置いていない、ほかの町） */
  function putTown(o, b, unit, sc, over) {
    const n = Array.from(o.name).length; const a = TOWN(o); const fs = unit * (a === 'sym-capital' ? 1.25 : 0.95);
    const w = n * fs; const r = 7 * sc; const icon = [o.x - r, o.y - r, o.x + r, o.y + r];
    const gap = sc < 0.7 ? 2 : 3; if (!b.free(icon, gap, gap)) return null;
    const spots = [['right', o.x + r + 2, o.y - fs * 0.6, o.x + r + 2 + w, o.y + fs * 0.6], ['left', o.x - r - 2 - w, o.y - fs * 0.6, o.x - r - 2, o.y + fs * 0.6], ['below', o.x - w / 2, o.y + r, o.x + w / 2, o.y + r + fs * 1.2], ['above', o.x - w / 2, o.y - r - fs * 1.2, o.x + w / 2, o.y - r]].map((q) => [q.slice(1), q[0]]);
    const open = over ? spots.filter((q) => b.free(q[0], 5, 2)) : null; const [s, lp] = (over ? open.find((q) => !over(q[0], o)) || open[0] : spots.find((q) => b.free(q[0], 5, 2))) || [];
    if (!s) return null;
    b.add(icon); b.add(s);
    return { id: NS.MapEngine.sid(), a, x: r1(o.x), y: r1(o.y), s: sc, r: 0, f: false, v: 0, name: o.name, lp, gen: 'town', _k: o.key };
  }

  /** 面の広さ（km²。経度・緯度の点の列から） */
  function areaKm(p) {
    let s = 0; const n = p.length;
    for (let i = 0; i < n; i += 2) { const j = (i + 2) % n; s += (p[j] - p[i]) * RAD * (Math.sin(p[i + 1] * RAD) + Math.sin(p[j + 1] * RAD)) / 2; }
    return Math.abs(s) * EARTH * EARTH;
  }
  /** 海の名前ごとの、受け持ちのマス。湾などの小さな海の中には、大きな海の名前を書かない */
  function seasOf(v, M, t, list) {
    const { gw, gh } = v; const own = new Int32Array(gw * gh).fill(-1); const out = new Map();
    list.map((i) => [i, areaKm(D.areaPts[i])]).sort((a, b) => b[1] - a[1]).forEach(([i]) => scan(toCells(D.areaPts[i], M, 0, false), gw, gh, 1, (y, a, b) => own.fill(i, y * gw + a, y * gw + b)));
    for (let k = 0; k < own.length; k++) if (own[k] >= 0 && !t.land[k] && t.lake[k] < 0) { if (!out.has(own[k])) out.set(own[k], []); out.get(own[k]).push(k); }
    return out;
  }
  /** 日本の地図：北海道・本州・九州・四国の名前を、島の中の空いている所に、大きめに */
  function mainIsles(v, rs, b) {
    const at = new Map(rs.R.map((r, i) => [r.s + ',' + r.k, i])); const lab = new Uint8Array(rs.ring.length);
    const h = D.shapes.findIndex((s) => s.n === '北海道'); const hk = D.rings[h].map((_, k) => k).sort((p, q) => info(h, q).area - info(h, p).area)[0];
    const sets = [['北海道', [[h, hk]]]].concat(['本州', '九州', '四国'].map((n) => [n, widen(D.isles.find((q) => q.n === n).r)]));
    sets.forEach(([, rings], i) => { const own = new Set(rings.map((r) => at.get(r.join()))); rs.ring.forEach((q, k) => { if (q >= 0 && own.has(q)) lab[k] = i + 1; }); });
    return sets.map(([name], i) => { const lb = squeeze(v, lab, i + 1, name, b, null, { sizes: [20, 17, 15, 13, 11], style: 'area', spacing: 0.25, gen: 'feature' }); if (lb) b.addText(NS.MapEngine.labelGlyphs(lb), lb.size); return lb; }).filter(Boolean);
  }
  /** 島の名前：島の中に入れば中に、小さな島は、そばに。諸島の名前は、島ごとの名前が出ていないときだけ */
  function isleNames(v, rs, t, b, it, max, taken) {
    const E = NS.MapEngine; const { gw, gh } = v; const st = new Map(); const out = [];
    for (let k = 0; k < t.land.length; k++) if (t.land[k] && rs.ring[k] >= 0) { let o = st.get(rs.ring[k]); if (!o) st.set(rs.ring[k], o = { n: 0, x: 0, y: 0, b: [gw, gh, 0, 0] }); const x = k % gw; const y = Math.floor(k / gw); o.n++; o.x += x; o.y += y; if (x < o.b[0]) o.b[0] = x; if (x > o.b[2]) o.b[2] = x; if (y < o.b[1]) o.b[1] = y; if (y > o.b[3]) o.b[3] = y; }
    const M = mapper(v); const at = new Map(rs.R.map((r, i) => [r.s + ',' + r.k, i])); const done = new Set();
    const list = D.isles.map((q) => { const l = q.r.map((r) => at.get(r.join())).filter((i) => i != null && st.has(i)); const o = { q, l, n: 0, x: 0, y: 0, b: [gw, gh, 0, 0] }; l.forEach((i) => { const s = st.get(i); o.n += s.n; o.x += s.x; o.y += s.y; o.b = [Math.min(o.b[0], s.b[0]), Math.min(o.b[1], s.b[1]), Math.max(o.b[2], s.b[2]), Math.max(o.b[3], s.b[3])]; }); return o; });
    const land = t.land.reduce((a, c) => a + c, 0);
    list.filter((o) => o.n && o.n < land * 0.6 && o.n < 9000).map((o) => Object.assign(o, { p: o.q.r.length < 2 ? 1 : o.l.every((i) => st.get(i).n < 14) ? 0 : 2 })).sort((p, q) => p.p - q.p || q.n - p.n).forEach((o) => {
      const name = o.q.n.replace(/（.*?）/g, ''); if (out.length >= max || name === it.name || (it.g === 'jp' && /^(本州|九州|四国)$/.test(name)) || o.l.some((i) => done.has(i)) || taken.has(name) || taken.has('国 ' + name.replace(/島$/, ''))) return;
      const n = Array.from(name).length; const cx = (o.x / o.n + 0.5) * CELL; const cy = (o.y / o.n + 0.5) * CELL; const fs = Math.round(clamp(10 + Math.sqrt(o.n) / 9, 11, 17)); const w = n * fs; const [x0, y0, x1, y1] = [o.b[0] * CELL, o.b[1] * CELL, (o.b[2] + 1) * CELL, (o.b[3] + 1) * CELL];
      const one = o.q.r.length < 2; const sp = []; const inn = (x, y) => { const k = Math.floor(y / CELL) * gw + Math.floor(x / CELL); return t.land[k] === 1 && o.l.includes(rs.ring[k]); };
      const big = v.sheet && one && o.n > 700; const steps = big ? [0, -0.12, 0.12, -0.24, 0.24, -0.36, 0.36] : [0, -0.12, 0.12, -0.24, 0.24]; // 拡大した地図の大きな島は、一部しか見えていないことがある：そばの海には書かない
      if (one && o.n > 260) for (const f of steps) for (const g of steps) sp.push([cx + (x1 - x0) * g, cy + (y1 - y0) * f, 1]);
      if (!big) sp.push([x1 + w / 2 + 5, cy], [x0 - w / 2 - 5, cy], [cx, y1 + fs * 0.9], [cx, y0 - fs * 0.9]);
      if (!one) sp.unshift([cx, cy]);
      for (const [x, y, inside] of sp) {
        const lb = { id: 'lb' + E.sid(), x: r1(x), y: r1(y), text: name, style: 'range', size: fs, spacing: 0.08, rotation: 0, vertical: false, curve: 0, gen: 'feature' }; const pts = E.labelGlyphs(lb);
        if (inside ? !pts.every(([a, c]) => inn(a, c)) : pts.some(([a, c]) => t.land[Math.floor(c / CELL) * gw + Math.floor(a / CELL)] === 1)) continue;
        if (!b.freeText(pts, fs, 3)) continue;
        b.addText(pts, fs); out.push(lb); o.l.forEach((i) => done.add(i)); return;
      }
    });
    // 目録には無い小さな島。大きければ中に、小さければそばに
    if (!v.world) {
      const p = [0, 0]; let more = 0;
      /** 名前の点の、いちばん近くの島（2.6 マスまで） */
      const near = (lon, lat) => {
        let hit = -1; let hd = 2.6; if (v.near(lon, lat) < 0.2) return hit; M.to(lon, lat, p);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = Math.floor(p[0]) + dx; const y = Math.floor(p[1]) + dy; if (x < 3 || y < 3 || x > gw - 4 || y > gh - 4) continue; const k = y * gw + x; const d = Math.hypot(x + 0.5 - p[0], y + 0.5 - p[1]); if (t.land[k] && rs.ring[k] >= 0 && d < hd) { hd = d; hit = rs.ring[k]; } }
        return hit;
      };
      // 1つの島だけが目立つ地図では、その島の名前は書かない（地図の名前と同じになるため）。いくつかの島が並ぶ、せまい地図なら書く
      const main = v.km < 1.6 && Array.from(st.values()).filter((s) => s.n >= Math.max(10, land * 0.02)).length > 1;
      const sparse = land < gw * gh * 0.02; // 海ばかりの地図（環礁の国など）。点のような島にも、名前を書く
      const bare = (s) => s.replace(/島$/, ''); const open = (name, n) => n <= land * 0.6 || main || (v.km < 1.6 && !it.name.includes(bare(name)) && !name.includes(bare(it.name)));
      const known = v.km < 3 || sparse ? D.isles3.filter(([name, s, k]) => { const o = st.get(at.get(s + ',' + k)); return o && (o.n >= 24 || v.km < 1 || sparse) && open(name, o.n); }).map(([name, s, k]) => [name, at.get(s + ',' + k)]) : [];
      const tiny = v.km < 5 || sparse ? D.islets : []; const small = (q) => { const hit = near(q[1], q[2]); return hit >= 0 && open(q[0], st.get(hit).n) ? hit : -1; };
      const rest = known.concat(tiny.map((q) => { const hit = small(q); return [q[0], hit >= 0 && rs.R[hit].area <= 2000 ? hit : -1]; }), D.isles2.map((q) => [q[0], small(q)])); // 小さな島が地図に出ていないときに、そばの本土をその島と思わない
      rest.forEach(([name, hit]) => {
        const s = st.get(hit); if (more >= 26 || !s || done.has(hit) || name === it.name || taken.has(name) || taken.has('国 ' + name.replace(/島$/, ''))) return;
        const fs = Math.round(clamp(10 + Math.sqrt(s.n) / 9, 11, 17)); const w = Array.from(name).length * fs; const cy = (s.y / s.n + 0.5) * CELL; const cx = (s.x / s.n + 0.5) * CELL; const big = [];
        if (s.n > 260) for (const f of [0, -0.12, 0.12, -0.24, 0.24]) for (const g of [0, -0.12, 0.12, -0.24, 0.24]) big.push([cx + (s.b[2] - s.b[0]) * CELL * g, cy + (s.b[3] - s.b[1]) * CELL * f, 1]);
        for (const [x, y, inside] of big.concat([[(s.b[2] + 1) * CELL + w / 2 + 5, cy], [s.b[0] * CELL - w / 2 - 5, cy], [cx, (s.b[3] + 1) * CELL + fs * 0.9], [cx, s.b[1] * CELL - fs * 0.9]])) {
          const lb = { id: 'lb' + E.sid(), x: r1(x), y: r1(y), text: name, style: 'range', size: fs, spacing: 0.05, rotation: 0, vertical: false, curve: 0, gen: 'feature' }; const pts = E.labelGlyphs(lb);
          const on = (a, c) => { const k = Math.floor(c / CELL) * gw + Math.floor(a / CELL); return t.land[k] === 1 && (!inside || rs.ring[k] === hit); };
          if ((inside ? !pts.every(([a, c]) => on(a, c)) : pts.some(([a, c]) => on(a, c))) || !b.freeText(pts, fs, 2)) continue;
          b.addText(pts, fs); out.push(lb); done.add(hit); more++; return;
        }
      });
    }
    return out;
  }

  /** 面（山地・平野・砂漠・海など）の名前。面の長い向きに沿わせ、曲がっていれば、ゆるい弧に */
  function areaName(v, M, t, b, a, i, opt) {
    const [name, kind, rank] = a; const sea = kind === 'sea'; const { gw, gh } = v;
    let cells = [];
    if (sea) cells = opt.seas.get(i) || []; else scan(toCells(D.areaPts[i], M, 0, false), gw, gh, 1, (y, x0, x1) => { for (let x = x0; x < x1; x++) { const k = y * gw + x; if (t.land[k]) cells.push(k); } });
    if (cells.length < 12) return null;
    // その場所の、ほんの端だけがうつる地図では、名前を書かない
    if (!sea && cells.length * v.km * v.km < areaKm(D.areaPts[i]) * 0.02) return null;
    if (sea && opt.open && rank < 1 && cells.length < gw * gh * opt.open) return null;
    if (cells.length < gw * gh * (sea ? 0.045 : 0.06) && cells.length * v.km * v.km < areaKm(D.areaPts[i]) * 0.2) return null;
    const n = Array.from(name).length;
    let mx = 0; let my = 0; cells.forEach((k) => { mx += k % gw; my += Math.floor(k / gw); }); mx = mx / cells.length + 0.5; my = my / cells.length + 0.5;
    let xx = 0; let yy = 0; let xy = 0; cells.forEach((k) => { const x = k % gw + 0.5 - mx; const y = Math.floor(k / gw) + 0.5 - my; xx += x * x; yy += y * y; xy += x * y; });
    const th = 0.5 * Math.atan2(2 * xy, xx - yy); const c = Math.cos(th); const s = Math.sin(th); const tr = xx + yy; const df = Math.sqrt((xx - yy) ** 2 + 4 * xy * xy); const thin = Math.sqrt(Math.max(1e-6, (tr - df) / (tr + df))); // 1 なら丸い
    const pr = cells.map((k) => (k % gw + 0.5 - mx) * c + (Math.floor(k / gw) + 0.5 - my) * s).sort((p, q) => p - q);
    const len = (pr[Math.floor(pr.length * 0.97)] - pr[Math.floor(pr.length * 0.03)]) * CELL; // 長さ（画素）
    const wid = cells.length * CELL * CELL / Math.max(1, len);
    let deg = th / RAD; if (deg > 90) deg -= 180; if (deg < -90) deg += 180;
    // 丸い面・横に広い面は、横書きのまま。南北に長い面は、縦書き
    const round = thin > 0.62 || (sea && thin > 0.45); const vert = !round && Math.abs(deg) > 56;
    const run = round ? Math.max(len * 0.8, Math.sqrt(cells.length) * CELL) : len;
    const big = sea ? [11, clamp(25 - rank * 1.7, 12, 24)] : [11, clamp(20 - rank * 1.1, 12, 19)];
    let fs = clamp(run / (n * (sea ? 2.1 : 1.75)), 0, big[1]);
    if (fs < big[0]) { if (run < n * big[0] * (sea ? 1.12 : 0.9)) return null; fs = big[0]; }
    fs = Math.round(fs);
    if (sea && wid < fs * 1.1) return null;
    // 弧：両端と真ん中のずれから
    let curve = 0; let rot = round ? 0 : Math.round(vert ? (deg > 0 ? deg - 90 : deg + 90) : deg);
    if (!round && run > fs * n * 1.1) {
      const third = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; const lo = pr[0]; const hi = pr[pr.length - 1];
      cells.forEach((k) => { const x = k % gw + 0.5; const y = Math.floor(k / gw) + 0.5; const q = third[clamp(Math.floor(((x - mx) * c + (y - my) * s - lo) / (hi - lo + 1e-6) * 3), 0, 2)]; q[0] += x; q[1] += y; q[2]++; });
      const [A, Q, B] = third.map((q) => [q[0] / (q[2] || 1), q[1] / (q[2] || 1)]);
      if (third.every((q) => q[2] > 2)) { let turn = (Math.atan2(B[1] - Q[1], B[0] - Q[0]) - Math.atan2(Q[1] - A[1], Q[0] - A[0])) / RAD; while (turn > 180) turn -= 360; while (turn < -180) turn += 360; if (Math.abs(turn) < 100) curve = clamp(Math.round(turn * 1.1 * (c < 0 ? -1 : 1)), -46, 46); if (vert && s < 0) curve = curve * 1; }
      if (Math.abs(curve) < 6) curve = 0;
    }
    if (!vert && Math.abs(rot) > 45) rot = Math.sign(rot) * 45;
    if (vert) rot = clamp(rot, -30, 30);
    const E = NS.MapEngine; const okAt = (x, y) => { const gx = Math.floor(x / CELL); const gy = Math.floor(y / CELL); if (gx < 0 || gy < 0 || gx >= gw || gy >= gh) return false; const k = gy * gw + gx; return sea ? !t.land[k] && t.lake[k] < 0 : t.land[k] === 1; };
    const inA = new Set(cells); const inside = (x, y) => inA.has(Math.floor(y / CELL) * gw + Math.floor(x / CELL));
    const shifts = []; const ex = vert ? 0.32 : 0.3;
    if (sea) { // 岸から遠い所から順に
      const far = cells.filter((_, j) => j % Math.max(1, Math.floor(cells.length / 900)) === 0).map((k) => [(k % gw + 0.5) * CELL, (Math.floor(k / gw) + 0.5) * CELL, Math.min(t.cd[k], 26) - Math.hypot(k % gw - mx, Math.floor(k / gw) - my) * (cells.length > 6000 ? 0.12 : 0.3) - Math.max(0, 16 - Math.min(k % gw, gw - k % gw, Math.floor(k / gw), gh - Math.floor(k / gw))) * 0.8]).sort((p, q) => q[2] - p[2]).slice(0, 160);
      far.forEach((q) => shifts.push([q[0], q[1]]));
    } else for (const f of [0, 0.12, -0.12, 0.24, -0.24, ex, -ex]) for (const g of [0, 0.22, -0.22, 0.4, -0.4]) shifts.push([(mx + c * f * len / CELL - s * g * wid / CELL) * CELL, (my + s * f * len / CELL + c * g * wid / CELL) * CELL]);
    for (const size of fs > 13 ? [fs, Math.round(fs * 0.85), Math.max(11, Math.round(fs * 0.72))] : [fs, 11]) {
      const room = clamp((run * 0.7 - n * size) / Math.max(1, n - 1) / size, 0.1, sea ? 1 : 1.1);
      for (const sp of room > 0.5 ? [room, 0.4, 0.15] : [room, 0.1]) {
        for (const [x, y] of shifts) {
          for (const [cv, rt] of curve || rot ? [[curve, rot], [0, rot], [0, 0]] : [[0, 0]]) {
            const lb = { x: r1(x), y: r1(y), text: name, size, spacing: Math.round(sp * 100) / 100, rotation: rt, vertical: vert, curve: cv };
            const pts = E.labelGlyphs(lb); let good = 0; let own = 0;
            pts.forEach(([u, w]) => { if (sea ? okAt(u, w) && okAt(u - size * 0.5, w) && okAt(u + size * 0.5, w) && okAt(u, w - size * 0.55) && okAt(u, w + size * 0.55) : okAt(u, w)) good++; if (inside(u, w)) own++; });
            if (good < pts.length || own < pts.length * (sea ? 0.99 : 0.7)) continue;
            if (!b.freeText(pts, size, sea ? 4 : 5)) continue;
            b.addText(pts, size);
            return Object.assign({ id: 'lb' + E.sid(), style: sea ? 'sea' : 'range', gen: 'feature' }, lb);
          }
        }
      }
    }
    return null;
  }

  // ───────────────── 地図を作る ─────────────────
  /** はじめの設定（場所の種類ごと） */
  function defaults(it) {
    const jp = ['jregion', 'pref'].includes(it.kind);
    return { around: true, borders: true, prefs: jp, towns: true, rivers: true, names: true };
  }

  /** 地図を1枚作る。段ごとに、これからすることの名前を返す（画面が止まらないように、間をあけて進めるため） */
  function* steps(id, o) {
    const E = NS.MapEngine; const it = item(id);
    if (!it) throw new Error('その場所は、目録にありません');
    const opts = Object.assign(defaults(it), o || {});
    const seed = (opts.seed || Array.from(it.id).reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)) % 1e9;
    const target = it.rings();
    const v = windowOf(it, target, opts); const M = mapper(v); const world = !!v.world; const home = it.g === 'jp' || it.g === 'ji'; // 日本の地方・都道府県・島
    v.fine = it.kind === 'pref' || it.g === 'ji'; // 日本の市区町村を使う地図
    yield '海岸線';
    const rs = raster(v, M, target, world || opts.around, seed);
    yield '高さと地面';
    const lakes = opts.rivers === false ? [] : lakesOf(v, M);
    const t = terrain(v, M, rs, lakes, seed, world || Math.abs(v.lat0) < 55 ? null : iceRidges(v, M));
    const W = v.gw * CELL; const Hp = v.gh * CELL;
    yield '川と湖';

    const style = E.defaultStyle(opts.palette || (world ? 'watercolor' : 'teal'));
    style.kmPerCell = world ? Math.round(v.km) : E.cellKm(v.km);
    style.symbolScale = world ? 0.5 : Math.round(clamp(0.98 - 0.27 * Math.log10(Math.max(1, v.km)), 0.5, 1) * 100) / 100;
    style.stain = world ? 0.18 : 0.1; // 広い海に、しみのむらが目立たないように
    if (world || W > 1380) style.labelScale = world ? 0.65 : 0.8; // 広い地図は、地名を小さめに
    if (world) { style.gridOpacity = 0.35; style.world = true; style.ice = 'both'; style.iceEdge = 0.97; }
    const map = {
      id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: it.name, gw: v.gw, gh: v.gh, cell: CELL, seed,
      height: E.encodeHeights(t.H), biome: E.encodeBiomes(t.B), stamps: [], lines: [], areas: [], labels: [],
      style, layers: { terrain: {}, stamps: {}, paths: {}, areas: {}, labels: {}, deco: {} },
      real: { id: it.id, name: it.name, lon0: Math.round(v.lon0 * 1e4) / 1e4, lat0: Math.round(v.lat0 * 1e4) / 1e4, km: v.km, left: world ? 0 : r1(v.left), top: world ? 0 : r1(v.top), world },
      createdAt: Date.now(), updatedAt: Date.now(),
    };
    const rivers = opts.rivers === false ? [] : riversOf(v, M, t, seed);
    map.lines = rivers;

    const b = board(W, Hp, world ? 6 : 19);
    b.add([W * 0.32, 0, W * 0.68, 58]); // 題名の帯
    b.add([0, Hp - 56, 230, Hp]); // 縮尺
    const unit = clamp(W / 92, 9, 18) * (style.labelScale || 1); const tsc = world ? 0.6 : 0.85;
    const towns = opts.towns ? townsOf(v, M, t, rs, target, opts, it) : []; const put = [];
    const most = world ? 60 : clamp(Math.round(v.gw * v.gh / 1500), 14, 62);
    const chief = towns.some((q) => q.inn && q.flag === 2) ? null : towns.find((q) => q.inn && q.flag); // 首都の印の無い地域では、いちばん大事な町を、島の名前より先に
    const major = world ? towns.slice(0, 10) : towns.filter((q) => (q === chief || q.flag === 2 || q.rank <= (it.kind === 'pref' ? 6 : 2) || (q.flag && it.g === 'jp'))).slice(0, Math.round(most * 0.5));
    major.forEach((q) => { const s = putTown(q, b, unit, tsc); if (s) { put.push(s); q.done = true; } });

    // 国・都道府県
    yield '国境と名前';
    let regs = null;
    if (opts.borders) {
      regs = regionsOf(v, rs, t, opts);
      map.areas = regs.areas; map.lines = map.lines.concat(regs.borders);
      const few = regs.regs.length < 2 && !opts.prefs; // 1つの国だけの地図では、題名と同じ国名は書かない
      const size = regs.size.map((n, i) => (n < (regs.regs[i].t ? 14 : 30) ? 0 : n)); const names = regs.regs.map((g) => g.name.replace(/（.*?）/g, ''));
      names.forEach((n, i) => { if (n === it.name || (home && n === '日本')) size[i] = 0; }); // 地図の題名と同じ名前や、県や島の地図の「日本」は、書かない
      if (!few) {
        const { posOf } = E.placeRegionNames(map, t.H, regs.lab, names, size, put);
        const order = names.map((_, i) => i).filter((i) => posOf[i]).sort((p, q) => (regs.regs[q].t ? 1 : 0) - (regs.regs[p].t ? 1 : 0) || size[q] - size[p]);
        order.forEach((i) => {
          const q = posOf[i]; const g = regs.regs[i]; let fs = q.fs; const n = Array.from(names[i]).length;
          const mk = (f) => { const lb = { id: 'lb' + E.sid(), x: r1(q.x), y: r1(q.y), text: names[i], style: 'region', size: f, rotation: q.rot || 0, vertical: false, curve: f >= 19 && n >= 4 ? 10 : 0, gen: 'country', group: g.group }; if (n >= 6) lb.spacing = 0.2; return lb; };
          let lb = null;
          for (let k = 0; k < 4 && !lb; k++, fs = Math.max(11, Math.round(fs * 0.84))) { const c = mk(fs); if (b.freeText(E.labelGlyphs(c), fs, 3)) lb = c; }
          if (!lb) lb = squeeze(v, regs.lab, i, names[i], b, g.group);
          g.label = lb ? lb.id : 'none';
          if (lb) { map.labels.push(lb); b.addText(E.labelGlyphs(lb), lb.size); }
        });
      }
      const byG = new Map(regs.regs.map((g) => [g.group, g.label || 'none'])); map.areas.forEach((a) => { a.nameLabel = byG.get(a.group); });
    }

    const rest = () => { for (const q of towns) { if (put.length >= most) break; if (q.done) continue; const s = putTown(q, b, unit, tsc); if (s) { put.push(s); q.done = true; } } };
    if (opts.names && it.kind === 'japan' && !opts.prefs) map.labels = map.labels.concat(mainIsles(v, rs, b)); // 北海道・本州・九州・四国
    const peaks = []; if (opts.names) peaksOf(v, M, t, b, unit, 0, 2, peaks); // だれでも知っている山は、先に

    // 海・山地・平野などの名前
    yield '海や山の名前';
    if (opts.names) {
      const lim = limOf(v); const cand = [];
      D.areas.forEach((a, i) => { if (isNear(v, D.areaPts[i], lim)) cand.push(i); });
      const seas = seasOf(v, M, t, cand.filter((i) => D.areas[i][1] === 'sea'));
      // 県や島の地図では、日本の南の海は「太平洋」と書く（海図の区分では「フィリピン海」。日本全体の地図には、その名前も出す）
      const south = home && it.kind !== 'japan' ? cand.find((i) => D.areas[i][0] === 'フィリピン海') : undefined; const pac = south == null ? undefined : cand.filter((i) => D.areas[i][0] === '太平洋' && seas.has(i)).sort((p, q) => seas.get(q).length - seas.get(p).length)[0];
      if (pac != null && seas.has(south)) { seas.set(pac, seas.get(pac).concat(seas.get(south))); seas.delete(south); }
      const used = new Map(); let nS = 0; let nL = 0; const maxS = world ? 22 : clamp(Math.round(v.gw * v.gh / 9000), 4, 11); const maxL = world ? 16 : clamp(Math.round(v.gw * v.gh / 5200), 6, 18);
      const wl = new Map(D.world.lands.map((n, i) => [n, 2 + i / 100])); const rk = (i) => (world && D.areas[i][1] !== 'sea' ? wl.get(D.areas[i][0]) || 99 : D.areas[i][2]); let oceans = world;
      cand.filter((i) => rk(i) < 90).sort((p, q) => rk(p) - rk(q)).forEach((i) => {
        const a = i === south ? ['太平洋', 'sea', 0] : D.areas[i]; const sea = a[1] === 'sea'; if (oceans && rk(i) > 0) { oceans = false; rest(); } // 世界地図では、国 → 大きな海 → 町 → ほかの海や山脈 の順に
        if (used.has(a[0]) || (sea ? nS >= maxS : nL >= maxL)) return;
        const lb = areaName(v, M, t, b, a, i, { seas });
        if (lb) { map.labels.push(lb); used.set(a[0], 1); if (sea) nS++; else nL++; }
      });
    }

    if (opts.names && !world) map.labels = map.labels.concat(isleNames(v, rs, t, b, it, it.kind === 'japan' ? 24 : clamp(Math.round(v.gw * v.gh / 7000), 5, 14), new Set(towns.map((q) => q.name).concat(map.labels.map((l) => l.text), regs ? regs.regs.map((g) => '国 ' + g.name) : []))));

    // 残りの町
    yield '町と川の名前';
    rest();
    map.stamps = put;

    // 湖の名前
    const wet = new Set(); if (opts.names) lakes.slice().sort((p, q) => q.cells - p.cells).slice(0, 14).forEach((l) => { const lb = l.name && !wet.has(l.name) && lakeName(v, t, b, l, lakes.indexOf(l)); if (lb) { map.labels.push(lb); wet.add(l.name); } });
    // 川の名前（置き方は、空想の地図の川と同じ）
    if (opts.names && rivers.length) map.labels = map.labels.concat(E.autoFeatureNames(map, seed, t.H, { real: { max: clamp(Math.round(v.gw * v.gh / 6500), 5, 14) } }));

    // 山・木など。町と文字の下のものは、どける
    yield '山と森';
    const all = E.autoStamps(map, t.H, t.B, seed); const texts = [];
    map.labels.forEach((lb) => { if (lb.style !== 'sea' && lb.style !== 'river') E.labelGlyphs(lb).forEach(([x, y]) => texts.push([x, y, lb.size])); });
    const keep = all.filter((st) => {
      const k = st.s || 1; if (st.x < 2 || st.y < 2 || st.x > W - 2 || st.y > Hp - 2) return false;
      if (/^(tree|bush|grass|hill)/.test(st.a) && t.bare[Math.floor(st.y / CELL) * v.gw + Math.floor(st.x / CELL)]) return false; // 氷や、木の生えない高い所
      if (put.some((q) => Math.hypot(q.x - st.x, q.y - st.y + 4 * k) < 13)) return false;
      const mt = /^(mountain|volcano|hill)/.test(st.a); const tr = /^(tree|bush|grass|reeds|rocks|dune)/.test(st.a);
      if (!mt && !tr) return true;
      const cy = st.y - (mt ? 9 : 5) * k; const rr = mt ? 0.62 : 0.5;
      return !texts.some(([x, y, s]) => Math.abs(x - st.x) < s * rr + (mt ? 5 : 2) * k && Math.abs(y - cy) < s * rr + (mt ? 7 : 3) * k);
    });
    map.stamps = E.thinTrees(keep, v.gw, CELL, t.B, seed, style.symbolScale).concat(put).sort((p, q) => p.y - q.y);
    if (opts.names) peaksOf(v, M, t, b, unit, 3, 99, peaks);
    map.stamps = map.stamps.concat(peaks);
    const spot = E.compassSpot(map, t.H, (x, y, r) => !b.free([x - r - 8, y - r - 14, x + r + 8, y + r + 8], 0, 0));
    map.stamps.push(Object.assign({ id: E.sid(), a: 'compass', r: 0, f: false, v: 0 }, spot));
    map.lines.forEach((l) => { delete l._a; delete l._rank; });
    mark(map, opts);
    return map;
  }

  /** 点の列の印（形が変わったかどうかを見分けるため） */
  function sig(points) { let h = 2166136261; for (const p of points) for (const n of p) h = Math.imul(h ^ Math.round(n * 10), 16777619); return (h >>> 0).toString(36); }
  const labelSig = (l) => [l.x, l.y, l.size, l.rotation || 0, l.curve || 0, l.vertical ? 1 : 0].join();
  /** 木や山など、数の多い物の id。場所と見た目から作るので、動かしたり変えたりすると、合わなくなる */
  const wildId = (s) => { let h = 7; for (const c of [s.a, s.s, s.r, s.f ? 1 : 0, s.v, s.name || '', s.tint || ''].join()) h = Math.imul(h, 31) + c.charCodeAt(0) | 0; const n = (x) => Math.round(x * 10).toString(36); return 'n' + n(s.x) + '.' + n(s.y) + '.' + (h >>> 0).toString(36).slice(-3); };
  const isWild = (s) => s.id.charCodeAt(0) === 110 && s.id.includes('.') && wildId(s) === s.id;
  /** 地面に生えている物（森・山・丘・草など）か。波・船・海の生き物・方位記号はのぞく */
  const LANDY = /^(tree|bush|grass|reeds|rocks|dune|hill|mountain|volcano)/;
  /** 木や山のある所を、4×4 マスごとに 1 と 0 で（'1' と '0' の列。続く数を36進で書いて、短くする） */
  function wildBlocks(map) {
    const w = Math.ceil(map.gw / 4); const h = Math.ceil(map.gh / 4); const bits = new Uint8Array(w * h);
    map.stamps.forEach((s) => { if (LANDY.test(s.a) && isWild(s)) bits[clamp(Math.floor(s.y / map.cell / 4), 0, h - 1) * w + clamp(Math.floor(s.x / map.cell / 4), 0, w - 1)] = 1; });
    return { w, h, bits };
  }
  /** 0 と 1 の列 ↔ 続く数の列（はじめは 0 の数から） */
  function pack(bits) { const out = []; let v = 0; let n = 0; for (let i = 0; i < bits.length; i++) { if (bits[i] === v) n++; else { out.push(n.toString(36)); v = bits[i]; n = 1; } } if (v) out.push(n.toString(36)); return out.join(' '); }
  function unpack(s, n) { const bits = new Uint8Array(n); let i = 0; let v = 0; if (typeof s === 'string' && s) for (const q of s.split(' ')) { const k = parseInt(q, 36) || 0; if (v) bits.fill(1, i, Math.min(n, i + k)); i += k; v ^= 1; } return bits; }
  /**
   * 拡大したとき、「本人が変えた物」と「データから作ったままの物」を見分けるための控え（map.real の中）。
   *   opts … 作ったときの選び方　own … { 物の id: [もとのデータの印, 形の印] }　wild … 木や山のあった所
   */
  function mark(map, opts) {
    const own = {};
    map.stamps.forEach((s) => { if (s._k) { own[s.id] = [s._k, s.x + ',' + s.y]; delete s._k; } else s.id = wildId(s); });
    map.lines.forEach((l) => { if (l._k) own[l.id] = [l._k, sig(l.points) + ',' + l.w]; delete l._k; });
    map.areas.forEach((a) => { if (a._k) own[a.id] = [a._k, sig(a.points)]; delete a._k; });
    map.labels.forEach((l) => { own[l.id] = ['l' + l.text, labelSig(l)]; });
    map.real.opts = {}; for (const k of ['around', 'borders', 'prefs', 'towns', 'rivers', 'names']) map.real.opts[k] = !!opts[k];
    map.real.own = own; map.real.wild = pack(wildBlocks(map).bits); map.real.ver = SHAPE_VER;
  }

  function make(id, o) { const g = steps(id, o); for (;;) { const r = g.next(); if (r.done) return r.value; } }

  /** 少しずつ作る。wait() は段のあいだの間（画面を描かせる）、say(段の名前, 0〜1)、stop() が true になったら、やめて null を返す */
  async function makeSoftly(id, o, { wait, say, stop }) {
    const g = steps(id, o); let n = 0;
    for (;;) {
      const r = g.next();
      if (r.done) return r.value;
      if (say) say(r.value, n++ / 7);
      await wait();
      if (stop && stop()) return null;
    }
  }

  /** 国の名前が、ふつうの場所に入らないとき：その国の中の、空いている所をさがす（小さめの字で） */
  function squeeze(v, lab, g, name, b, group, o) {
    const { sizes, style, spacing, gen } = Object.assign({ sizes: [15, 12, 11], style: 'region', spacing: 0.12, gen: 'country' }, o);
    const E = NS.MapEngine; const { gw } = v; const cells = []; let sx = 0; let sy = 0;
    for (let k = 0; k < lab.length; k++) if (lab[k] === g) { cells.push(k); sx += k % gw; sy += Math.floor(k / gw); }
    if (cells.length < 60) return null;
    sx /= cells.length; sy /= cells.length; const n = Array.from(name).length;
    const at = cells.filter((_, i) => i % Math.max(1, Math.floor(cells.length / 400)) === 0).map((k) => [k % gw, Math.floor(k / gw)]).sort((p, q) => Math.hypot(p[0] - sx, p[1] - sy) - Math.hypot(q[0] - sx, q[1] - sy));
    for (const fs of sizes) for (const [x, y] of at) for (const vertical of n > 2 ? [false, true] : [false]) {
      const lb = { id: 'lb' + E.sid(), x: r1((x + 0.5) * CELL), y: r1((y + 0.5) * CELL), text: name, style, size: fs, spacing, rotation: 0, vertical, curve: 0, gen };
      if (group != null) lb.group = group;
      const pts = E.labelGlyphs(lb); let own = 0; pts.forEach(([a, c]) => { if (lab[Math.floor(c / CELL) * gw + Math.floor(a / CELL)] === g) own++; });
      if (own >= pts.length * 0.8 && b.freeText(pts, fs, 3)) return lb;
    }
    return null;
  }

  /** 湖の名前：湖の中に入れば中に、小さな湖は、そばに */
  function lakeName(v, t, b, l, no) {
    const E = NS.MapEngine; const { gw, gh } = v; const cells = []; for (let k = 0; k < t.lake.length; k++) if (t.lake[k] === no) cells.push(k);
    if (cells.length < 2) return null;
    let mx = 0; let my = 0; let best = cells[0]; let hi = -1; let x0 = gw; let x1 = 0;
    cells.forEach((k) => { const x = k % gw; mx += x; my += Math.floor(k / gw); if (t.cd[k] > hi) { hi = t.cd[k]; best = k; } if (x < x0) x0 = x; if (x > x1) x1 = x; }); mx = (mx / cells.length + 0.5) * CELL; my = (my / cells.length + 0.5) * CELL;
    const n = Array.from(l.name).length; const s = Math.round(clamp(9.5 + Math.sqrt(cells.length) / 5, 10, 16)); const bx = (best % gw + 0.5) * CELL; const by = (Math.floor(best / gw) + 0.5) * CELL;
    const wet = (x, y) => { const k = Math.floor(y / CELL) * gw + Math.floor(x / CELL); return t.lake[k] === no; };
    const lb = (x, y, z, o) => Object.assign({ id: 'lb' + E.sid(), x: r1(x), y: r1(y), text: l.name, style: 'sea', size: z, spacing: 0.15, rotation: 0, vertical: false, curve: 0, gen: 'feature' }, o || {});
    for (const z of [s, 10]) for (const [x, y] of [[bx, by], [mx, my]]) for (const o of [{}, { vertical: true }]) { const q = lb(x, y, z, o); const pts = E.labelGlyphs(q); if (pts.every(([a, c]) => wet(a - z * 0.5, c - z * 0.4) && wet(a + z * 0.5, c + z * 0.4)) && b.freeText(pts, z, 1)) { b.addText(pts, z); return q; } }
    const w = n * 10 * 1.15; const L = x0 * CELL; const R = (x1 + 1) * CELL;
    for (const [x, y] of [[R + w / 2 + 3, my], [L - w / 2 - 3, my], [mx, my + (Math.sqrt(cells.length) * 0.6) * CELL + 9], [mx, my - (Math.sqrt(cells.length) * 0.6) * CELL - 9]]) { const q = lb(x, y, 10, { style: 'river', spacing: 0.1 }); const pts = E.labelGlyphs(q); if (y > 12 && y < gh * CELL - 12 && b.freeText(pts, 10, 3)) { b.addText(pts, 10); return q; } }
    return null;
  }

  /** 名のある山（地図記号の「山頂」） */
  function peaksOf(v, M, t, b, unit, from, to, out, put) {
    const p = [0, 0]; const max = v.world ? 8 : clamp(Math.round(v.gw * v.gh / 8000), 4, 12); const top = v.km > 12 ? 3 : v.km > 4 ? 4 : v.km > 1.6 ? 6 : 9;
    D.peaks.filter((q) => q[4] >= from && q[4] <= Math.min(to, v.world ? 1 : top)).sort((a, c) => a[4] - c[4] || c[3] - a[3]).forEach(([name, lon, lat]) => {
      if (out.length >= max || (!v.world && v.near(lon, lat) < 0.2)) return;
      M.to(lon, lat, p); const x = p[0] * CELL; const y = p[1] * CELL;
      if (!(x > 14 && y > 14 && x < v.gw * CELL - 14 && y < v.gh * CELL - 14)) return;
      const k = Math.floor(p[1]) * v.gw + Math.floor(p[0]); if (!t.land[k]) return;
      if (put) { const s = put({ name, x, y, flag: 0, rank: 9, key: 'p' + placeKey(lon, lat).slice(1) }); if (s) out.push(s); return; }
      const s = putTown({ name, x, y, flag: 0, rank: 9, key: 'p' + placeKey(lon, lat).slice(1) }, b, unit, 0.8);
      if (s) { s.a = 'sym-peak'; s.gen = 'peak'; out.push(s); }
    });
    return out;
  }

  // 拡大した紙を作る部品（js/realzoom.js）が使う
  const KIT = { SHAPE_VER, laea, windowOf, mapper, raster, terrain, useReliefs, reliefAt, reliefStep, coverAt, metres, masses, isNear, limOf, iceRidges, lakesOf, riversOf, simplify, toCells, scan, rnd, regionsOf, join, clip, board, townsOf, putTown, TOWN, areaKm, seasOf, areaName, isleNames, mainIsles, squeeze, lakeName, peaksOf, widen, inRing, inRing2, defaults, sig, labelSig, wildId, isWild, LANDY, wildBlocks, pack, unpack, mark, placeKey, riverKey, segDist, EARTH, CELL };
  NS.RealMap = { KIT, load, open, gunzip, inflate, list, item, search, norm, byTown, defaults, make, makeSoftly, sketch, GROUPS, loaded: () => !!D, _t: { windowOf, mapper, raster, near4, spread, laea, scan, toCells, info, widen, shapeAt, points: (i, k, fn) => eachPoint(D.rings[i][k], fn), data: () => D } };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
