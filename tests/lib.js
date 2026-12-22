// テストの部品：本番（/1843/）とお試し版（/yumefude-preview/<フォルダ>/）を、本物と同じく1つのアドレスの下で配る。
// 本番の保存場所を丸ごと書き出して、前後で比べる
const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml' };
/** お試し版のフォルダ（otameshi/guard.js があるもの） */
const FOLDER = fs.readdirSync(ROOT).find((d) => fs.existsSync(path.join(ROOT, d, 'otameshi', 'guard.js')));
const PREFIX = '/yumefude-preview/' + FOLDER + '/';

/** opts.tweak(お試し版の中の名前, 中身) … 置いてあるものを、途中から別の版に見せる（「新しい版を置いた」の代わり） */
function serve(app, port, opts) {
  const srv = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]);
    let base = null; let rel = '';
    if (p.startsWith('/1843/')) { base = app; rel = p.slice(6); } else if (p.startsWith('/yumefude-preview/')) { base = ROOT; rel = p.slice(18); }
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    const f = base && path.join(base, rel);
    if (!f || !f.startsWith(base) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404, { 'content-type': 'text/plain' }); r.end('404'); return; }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'max-age=600' });
    const t = opts && opts.tweak && base === ROOT ? opts.tweak(rel.slice(rel.indexOf('/') + 1), f) : null;
    if (t !== null && t !== undefined) { r.end(t); return; }
    fs.createReadStream(f).pipe(r);
  });
  return new Promise((ok) => srv.listen(port || 0, '127.0.0.1', () => ok({ port: srv.address().port, close: () => new Promise((d) => { srv.closeAllConnections && srv.closeAllConnections(); srv.close(d); }) })));
}

/** このアドレスの保存場所を全部読む（お試し版の名前 otameshi… は別に数える） */
async function readAll() {
  const enc = async (x) => {
    if (x instanceof ArrayBuffer) return { $ab: Array.from(new Uint8Array(x)) };
    if (ArrayBuffer.isView(x)) return { $view: x.constructor.name, d: Array.from(new Uint8Array(x.buffer, x.byteOffset, x.byteLength)) };
    if (x instanceof Blob) return { $blob: x.type, d: Array.from(new Uint8Array(await x.arrayBuffer())) };
    if (x instanceof Date) return { $date: +x };
    if (typeof CryptoKey !== 'undefined' && x instanceof CryptoKey) return { $key: x.algorithm.name + x.extractable + x.usages };
    if (Array.isArray(x)) return Promise.all(x.map(enc));
    if (x && typeof x === 'object') { const o = {}; for (const k of Object.keys(x).sort()) o[k] = await enc(x[k]); return o; }
    return x === undefined ? { $undef: 1 } : x;
  };
  const out = { local: {}, idb: {}, caches: {}, sw: [] }; const own = { local: [], idb: [] };
  for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('otameshi')) own.local.push(k); else out.local[k] = localStorage.getItem(k); }
  for (const d of await indexedDB.databases()) {
    if (d.name.startsWith('otameshi')) { own.idb.push(d.name); continue; }
    const db = await new Promise((ok, ng) => { const r = indexedDB.open(d.name); r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); });
    const stores = {};
    for (const s of db.objectStoreNames) {
      const get = (m) => new Promise((ok, ng) => { const r = db.transaction(s).objectStore(s)[m](); r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error); });
      const ks = await get('getAllKeys'); const vs = await get('getAll');
      stores[s] = []; for (let i = 0; i < ks.length; i++) stores[s].push([ks[i], await enc(vs[i])]);
    }
    out.idb[d.name] = { version: d.version, stores }; db.close();
  }
  for (const n of (await caches.keys()).sort()) out.caches[n] = (await (await caches.open(n)).keys()).map((r) => r.url).sort();
  out.sw = (await navigator.serviceWorker.getRegistrations()).map((r) => r.scope).sort();
  own.local.sort(); own.idb.sort();
  const sort = (o) => (Array.isArray(o) ? o.map(sort) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, sort(o[k])])) : o);
  return { prod: JSON.stringify(sort(out)), own };
}
/** 本番の保存場所を、本番でもお試し版でもない素のページから読む */
async function snapshot(ctx, base) {
  const p = await ctx.newPage();
  await p.goto(base + '/1843/robots-none.txt').catch(() => {});
  const r = await p.evaluate(readAll);
  await p.close();
  return r;
}
/** 本番のタブ自身の書き込み（はじめの「ひとことヒント」を出した印など）が済んで、落ち着いたときの保存。これを比べる元にする */
async function settled(ctx, base) {
  let a = await snapshot(ctx, base);
  for (let i = 0; i < 8; i++) {
    await new Promise((d) => setTimeout(d, 2200));
    const b = await snapshot(ctx, base);
    if (a.prod === b.prod) return b;
    a = b;
  }
  throw new Error('本番の保存が落ち着きません');
}
/** どこが変わったか（テストが不合格のときに出す） */
function changes(a, b) {
  const flat = (o, at, out) => { if (o && typeof o === 'object') Object.keys(o).forEach((k) => flat(o[k], at + '/' + k, out)); else out[at] = o; return out; };
  const x = flat(JSON.parse(a), '', {}); const y = flat(JSON.parse(b), '', {});
  return [...new Set([...Object.keys(x), ...Object.keys(y)])].filter((k) => x[k] !== y[k]).slice(0, 6).map((k) => `${k}：${String(x[k]).slice(0, 40)} → ${String(y[k]).slice(0, 40)}`);
}
module.exports = { serve, snapshot, settled, changes, FOLDER, PREFIX, ROOT };
