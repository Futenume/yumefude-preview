if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 創作辞典の「あとから読み込む辞典」（dict/*.json）
 *
 * 夢筆を開いたときには読み込みません。辞典を開いて、その辞典を選んだときにだけ取ってきます。
 * だから、書く画面は重くなりません。
 *
 * 取ってきたものは、ブラウザの保存（Cache Storage）に置きます。
 *   ・dict/*.json は tsuzuri-data（sw.js の DATA_CACHE）に入ります
 *   ・ネット辞書（Wikipedia・ウィクショナリー）の答えは tsuzuri-dict-net に入ります
 * 「辞書のデータを消す」は、この2つのうち辞書の分だけを消します。
 * 作品・設定資料・バックアップ・ゴミ箱・設定には、いっさい触れません。
 */
(function (NS) {
  'use strict';

  /** あとから読み込む辞典の一覧。file は、この index.html からの道のり */
  const PACKS = [
    {
      id: 'origins',
      label: 'ものの始まり',
      file: 'dict/origins.json',
      about: '身近なものや技術が、いつ・どこで生まれ、その前は何を使っていたか。物語の世界の進み具合を決めるときに使えます。',
    },
    {
      id: 'legends',
      label: '伝説・神話',
      file: 'dict/legends.json',
      about: 'アーサー王伝説のように、話がいくつもあるものを、古い形・有力な説・後の時代の作り足しに分けて並べています。',
    },
    {
      id: 'history',
      label: '歴史の出来事',
      file: 'dict/history.json',
      about: '物語の下じきにしやすい出来事を、いつ・何が起きたか・なぜそうなったと言われているかで書いています。',
    },
  ];

  /** ネット辞書の答えを置く保存の名前。sw.js の消し忘れ防止の一覧にも書いてあります */
  const NET_CACHE = 'tsuzuri-dict-net';
  /** dict/*.json が入る保存の名前（sw.js の DATA_CACHE と同じ） */
  const DATA_CACHE = 'tsuzuri-data';

  /** 読み込みずみの中身。id → 項目の配列 */
  const loaded = Object.create(null);
  /** 読み込み中の約束。同じ辞典を二重に取ってこない */
  const busy = Object.create(null);

  const byId = (id) => PACKS.find((p) => p.id === id) || null;
  const isLoaded = (id) => Object.prototype.hasOwnProperty.call(loaded, id);
  const items = (id) => loaded[id] || [];
  const loadedIds = () => PACKS.filter((p) => isLoaded(p.id)).map((p) => p.id);

  /**
   * 辞典のアドレス。版の番号は付けない。
   * 夢筆を入れている人は、取ってくる所を sw.js が受け持ち、中身の照合もしたうえで
   * tsuzuri-data に入れる（アドレスには中身の印が付く）。入れていない人のために、
   * 下の keep() でこちらからも同じ保存に入れる。どちらの場合も、保存に入るのは1つだけ。
   */
  function url(pack) {
    return new URL(pack.file, location.href).href;
  }

  /** 夢筆が sw.js に任されていないときは、取ってきた中身をこちらで保存する（数えられて、消せるように） */
  function keep(pack, res) {
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) return Promise.resolve(false);
      if (!self.caches) return Promise.resolve(false);
      return caches.open(DATA_CACHE).then((c) => c.put(url(pack), res).then(() => true)).catch(() => false);
    } catch (e) { return Promise.resolve(false); }
  }

  /** 中身の形を確かめる。おかしなものは入れない（取ってきたものを、そのまま信じない） */
  function clean(raw) {
    const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.items) ? raw.items : null);
    if (!list) throw new Error('辞典の形が違います');
    const str = (x) => (typeof x === 'string' ? x : '');
    const arr = (x) => (Array.isArray(x) ? x : []);
    return list.filter((it) => it && typeof it === 'object' && str(it.w)).map((it) => ({
      w: str(it.w),
      r: str(it.r),
      m: str(it.m),
      when: str(it.when),
      before: str(it.before),
      steps: arr(it.steps).map(str).filter(Boolean),
      views: arr(it.views).map((v) => ({ k: str(v && v.k), t: str(v && v.t) })).filter((v) => v.t),
      src: arr(it.src).map((s) => ({ t: str(s && s.t), u: https(str(s && s.u)) })).filter((s) => s.t),
      tags: arr(it.tags).map(str).filter(Boolean),
    }));
  }

  /** https のアドレスだけ通す（javascript: などは使わない） */
  function https(u) {
    try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch (e) { return ''; }
  }

  /**
   * 辞典を1つ読み込む。すでに読み込んでいれば、すぐ返す。
   * 取れなかったときは例外を投げる（画面で「つながりませんでした」と出す）
   */
  function load(id) {
    if (isLoaded(id)) return Promise.resolve(items(id));
    if (busy[id]) return busy[id];
    const pack = byId(id);
    if (!pack) return Promise.reject(new Error('そんな辞典はありません：' + id));
    // 1ファイル版をそのまま開いたときは、隣に dict/ が無いので取ってこられない
    if (location.protocol === 'file:') {
      return Promise.reject(new Error('1ファイル版をそのまま開いたときは、この辞典は読み込めません。ネットの夢筆で開いてください。'));
    }
    busy[id] = fetch(url(pack), { headers: { Accept: 'application/json' } })
      .then((r) => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const copy = typeof r.clone === 'function' ? r.clone() : null;
        return r.json().then((raw) => (copy ? keep(pack, copy).then(() => raw, () => raw) : raw));
      })
      .then((raw) => { loaded[id] = clean(raw); return loaded[id]; })
      .finally(() => { delete busy[id]; });
    return busy[id];
  }

  /** 読み込みずみの辞典の中から探す */
  function search(q) {
    q = String(q || '').trim();
    if (!q) return [];
    const k = NS.DictData ? NS.DictData.kata2hira(q) : q;
    const out = [];
    PACKS.forEach((pack) => {
      if (!isLoaded(pack.id)) return;
      const hits = items(pack.id).filter((it) => hit(it, q, k));
      if (hits.length) out.push({ pack, items: hits.slice(0, 20) });
    });
    return out;
  }

  function hit(it, q, k) {
    if (it.w.indexOf(q) >= 0) return true;
    const hira = NS.DictData ? NS.DictData.kata2hira(it.r) : it.r;
    if (hira && hira.indexOf(k) >= 0) return true;
    if (it.tags.some((t) => t.indexOf(q) >= 0)) return true;
    return it.m.indexOf(q) >= 0;
  }

  /** まだ読み込んでいない辞典も読み込んでから探す */
  function searchAll(q) {
    return Promise.all(PACKS.map((p) => load(p.id).catch(() => null))).then(() => search(q));
  }

  // ───── 取ってきたデータの置き場 ─────

  const canCache = () => typeof caches !== 'undefined' && caches && typeof caches.open === 'function';

  /** ネット辞書の答えの置き場所。同じ場所（オリジン）の作りごとのアドレスにする */
  const netKey = (q) => new URL('dict-net/' + encodeURIComponent(String(q || '')), location.href).href;

  /** ネット辞書の答えを、前に取ってあれば返す */
  async function netGet(q) {
    if (!canCache()) return null;
    try {
      const c = await caches.open(NET_CACHE);
      const r = await c.match(netKey(q));
      return r ? await r.json() : null;
    } catch (e) { return null; }
  }

  /** ネット辞書の答えを置いておく（次に開いたときは、すぐ出る） */
  async function netPut(q, value) {
    if (!canCache()) return false;
    try {
      const c = await caches.open(NET_CACHE);
      await c.put(netKey(q), new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } }));
      return true;
    } catch (e) { return false; }
  }

  /** 辞書のために取ってあるデータを数える。{ files, bytes } を返す */
  async function usage() {
    let files = 0;
    let bytes = 0;
    if (!canCache()) return { files, bytes };
    const add = async (c, keys) => {
      for (const req of keys) {
        const r = await c.match(req);
        if (!r) continue;
        files++;
        try { bytes += (await r.clone().arrayBuffer()).byteLength; } catch (e) { /* 数えられないものは、数だけ */ }
      }
    };
    try {
      if (await caches.has(NET_CACHE)) {
        const c = await caches.open(NET_CACHE);
        await add(c, await c.keys());
      }
    } catch (e) { /* 読めないときは、その分は数えない */ }
    try {
      if (await caches.has(DATA_CACHE)) {
        const c = await caches.open(DATA_CACHE);
        await add(c, (await c.keys()).filter((req) => isDictUrl(req.url)));
      }
    } catch (e) { /* 同上 */ }
    return { files, bytes };
  }

  /** そのアドレスが、辞典のデータかどうか。地図や言葉の近さのデータは当てはまらない */
  function isDictUrl(u) {
    try { return /\/dict\/[^/]+\.json$/.test(new URL(u).pathname); } catch (e) { return false; }
  }

  /**
   * 辞書のために取ってあるデータだけを消す。
   * 消すのは、dict/*.json と、ネット辞書の答えだけ。
   * 作品・設定資料・バックアップ・ゴミ箱・設定（localStorage と IndexedDB）には、いっさい触れない。
   * 戻り値は { files, bytes, kept }（kept は、辞書ではないので残した保存の数）
   */
  async function clearCache() {
    const before = await usage();
    let kept = 0;
    if (canCache()) {
      try {
        // ネット辞書の答えは、まるごと消してよい（この保存には辞書の答えしか入らない）
        if (await caches.has(NET_CACHE)) await caches.delete(NET_CACHE);
      } catch (e) { /* 消せなくても、次へ進む */ }
      try {
        if (await caches.has(DATA_CACHE)) {
          const c = await caches.open(DATA_CACHE);
          for (const req of await c.keys()) {
            if (isDictUrl(req.url)) await c.delete(req);
            else kept++;
          }
        }
      } catch (e) { /* 同上 */ }
    }
    // 画面に出ている分も忘れる。次に辞典を開くと、また取ってきます
    Object.keys(loaded).forEach((k) => { delete loaded[k]; });
    return { files: before.files, bytes: before.bytes, kept };
  }

  /** 大きさを、読みやすい形にする */
  function size(bytes) {
    const b = Number(bytes) || 0;
    if (b < 1024) return b + ' バイト';
    if (b < 1024 * 1024) return (b / 1024).toFixed(b < 10 * 1024 ? 1 : 0) + ' KB';
    return (b / 1024 / 1024).toFixed(1) + ' MB';
  }

  NS.DictPacks = {
    PACKS, NET_CACHE, DATA_CACHE,
    load, isLoaded, items, loadedIds, byId,
    search, searchAll, clean, isDictUrl,
    netGet, netPut, usage, clearCache, size,
  };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
