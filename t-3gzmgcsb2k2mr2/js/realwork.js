/*
 * 夢筆 — 「現実の世界」の地図を拡大したときの、くわしい地図（紙）を、画面とは別の作業場（Web Worker）で作る。
 * どの地図でも、拡大したときの細かい地形は、ここで描く
 *
 * 紙を1枚作るには、形・高さ・川・町の計算がいる。画面と同じ所で計算すると、その間、指で動かしている地図が止まるので、
 * 計算だけを、こちらで行う。画面（js/views/map-zoom.js）とは、短い知らせ（postMessage）でやりとりする：
 *   画面から … { t: 'map', rev, map, H, B } もとの地図（変わったときだけ）
 *              { t: 'sheet', no, rev, plan, hide } 紙を1枚（形・川・町など。地形の絵は、下の base で）。前の頼みは、とりやめる
 *              { t: 'adopt', rev } 控えのない地図に、控えを付ける
 *              { t: 'renew', rev } 前の版で作った地図の、国の色を新しい形に取りかえる
 *              { t: 'warm' } 部品とデータを、先に読んでおく（はじめて拡大したときに、待たせない）
 *              { t: 'land', key, map, H, B, drop } 地形（もとの地図か、紙）。drop … もう使わない地形
 *              { t: 'base', no, key, w, h, res, x, y, y0, y1, mask, raw } 地形の絵（w×h 画素。左上が、地図の x, y）の、y0〜y1 の行（js/views/map-land.js）
 *              { t: 'fields', no, key } 地形の、傾きや海岸からの距離
 *   こちらから … { t: 'say', no, what } いま何をしているか　{ t: 'sheet', no, rev, sheet, H, B }　{ t: 'adopt', rev, real, ids }　{ t: 'renew', rev, areas, own, ver }
 *                { t: 'base', no, y0, y1, img, mask }　{ t: 'fields', no, fields }　{ t: 'error', no, message }
 * 作品の文章や設定は、ここには来ない（来るのは、地図の形と、地図に置いた物だけ）。通信は、地図のデータ（data/realmap.bin）を読むときだけ
 */
'use strict';
self.window = self; // 部品は window.Tsuzuri に自分を入れる。画面のない所でも、同じように
self.Tsuzuri = self.Tsuzuri || {};
(function (NS) {
  const here = new URL(self.location.href); const ver = here.search;
  NS.BASE = new URL('../', here).href; // data/ と js/ のある所
  NS.VERSION = { id: here.searchParams.get('v') || '' };
  const need = (...files) => importScripts(...files.map((f) => NS.BASE + 'js/' + f + '.js' + ver));
  need('mapengine');
  const E = NS.MapEngine;
  /** くわしい地図を作る部品（空想の地図では要らないので、使うときに読む） */
  const parts = () => { if (!NS.RealZoom) need('areas', 'realmap', 'realzoom'); return NS.RealZoom; };
  let root = null; // { rev, map, H, B }
  const lands = new Map(); // 地形の版 → { map, H, B }
  let now = 0; // いま頼まれている紙の番号

  /** たまっている知らせ（とりやめなど）を受け取るために、ひと息つく */
  const breathe = () => new Promise((r) => setTimeout(r, 0));
  /** 画素の列 → 画面の側で、そのまま貼れる画像（何百万画素も写し直さずに済む）。作れない環境では、画素の列のまま */
  async function ready(data, w, h) {
    try { return await createImageBitmap(new ImageData(data, w, h)); } catch (e) { return data; }
  }
  const load = (p) => p.buffer || p;

  async function makeSheet(q) {
    now = q.no; const off = () => now !== q.no; const Z = parts();
    await NS.RealMap.load(); if (off() || !root || root.rev !== q.rev) return;
    const it = Z.derive(root.map, root.H, root.B, q.plan, { hide: q.hide }); let r;
    for (;;) { r = it.next(); if (r.done) break; self.postMessage({ t: 'say', no: q.no, what: r.value }); await breathe(); if (off()) return; }
    const s = r.value; const { H, B } = s; delete s.H; delete s.B; self.postMessage({ t: 'sheet', no: q.no, rev: q.rev, sheet: s, H, B }, [H.buffer, B.buffer]);
  }

  /** 地形の絵の、y0〜y1 の行だけを描く（全部を一度に描いたときと、1画素も違わない） */
  async function makeBase(q) {
    const s = lands.get(q.key); const h = q.y1 - q.y0; const part = () => ({ width: q.w, height: q.h, top: q.y0, data: new Uint8ClampedArray(q.w * h * 4) }); const img = part(); const mask = q.mask ? part() : null;
    E.renderTerrain(s.map, s.H, s.B, img, 0, q.y0, q.w, q.y1, q.res, mask, q.x, q.y);
    const a = q.raw ? img.data : await ready(img.data, q.w, h); const b = !mask ? null : q.raw ? mask.data : await ready(mask.data, q.w, h);
    self.postMessage({ t: 'base', no: q.no, y0: q.y0, y1: q.y1, img: a, mask: b }, b ? [load(a), load(b)] : [load(a)]);
  }
  function giveFields(q) {
    const s = lands.get(q.key); const F = E.terrainFields(s.H, s.map.gw, s.map.gh, s.map.cell); const fields = {}; const move = [];
    for (const k in F) { const v = F[k]; fields[k] = v && v.buffer ? v.slice() : v; if (v && v.buffer) move.push(fields[k].buffer); }
    self.postMessage({ t: 'fields', no: q.no, fields }, move);
  }

  /** 前の版で作った地図の、国の色を、新しい形に取りかえる */
  async function renew(q) {
    const Z = parts(); await NS.RealMap.load(); if (!root || root.rev !== q.rev) return;
    const r = Z.recolor(root.map, root.H, root.B);
    self.postMessage({ t: 'renew', rev: q.rev, areas: r && r.areas, own: r && r.own, ver: (r && r.ver) || 0 });
  }

  async function adopt(q) {
    const Z = parts(); await NS.RealMap.load(); if (!root || root.rev !== q.rev) return;
    const r = Z.adopt(root.map, root.H, root.B); self.postMessage({ t: 'adopt', rev: q.rev, real: r && r.real, ids: r && r.ids });
  }

  self.onmessage = (e) => {
    const q = e.data || {};
    const bad = (err) => { self.postMessage({ t: 'error', of: q.t, no: q.no || 0, message: String((err && err.message) || err) }); };
    if (q.t === 'map') root = { rev: q.rev, map: q.map, H: q.H, B: q.B };
    else if (q.t === 'sheet') makeSheet(q).catch(bad);
    else if (q.t === 'land') { if (q.drop) lands.delete(q.drop); lands.set(q.key, { map: q.map, H: q.H, B: q.B }); }
    else if (q.t === 'stop') now = 0;
    else if (q.t === 'base') makeBase(q).catch(bad);
    else if (q.t === 'fields') { try { giveFields(q); } catch (err) { bad(err); } }
    else if (q.t === 'adopt') adopt(q).catch(bad);
    else if (q.t === 'renew') renew(q).catch(bad);
    else if (q.t === 'warm') { parts(); NS.RealMap.load().catch(() => {}); } // 読めなくても、使うときに、もう一度読む
  };
})(self.Tsuzuri);
