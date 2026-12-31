/*
 * 夢筆 お試し版 — 保存場所を分ける（ページのいちばん先に読み込む。tools/make.mjs が入れる）
 *
 * お試し版は、本番の夢筆と同じ futenume.github.io の中にある。ブラウザの保存場所（localStorage・IndexedDB など）は、
 * アドレスの先頭（オリジン）ごとに1つなので、何もしないと、お試し版から本番の作品が見え、書き換えもできてしまう。
 * そこで、保存を使う入口をすべてここで包み、お試し版が使う名前の前に、必ず「otameshi<番号>:」を付ける。
 *  ・本番の名前（tsuzuri.* など）は、読めない・書けない・消せない・一覧にも出ない
 *  ・本番のタブとの知らせ（storage イベント・BroadcastChannel）と順番待ち（Web Locks）も分ける
 *  ・サービスワーカー・Cache・フォルダへの自動バックアップ・cookie・パスキー（WebAuthn）は使わせない
 *  ・1つでも包めなかったら、window.OTAMESHI を作らない。ほかのファイルは、先頭でこれを確かめ、なければ止まる
 *    （この guard.js が読み込めなかったときも同じ。本番の保存場所のまま動くことはない）
 *  ・練習帳だけにする部品（ui.js）が読み込めなかったときも、アプリを始めない（本番と見分けがつかなくなるため）
 */
(function () {
  'use strict';
  if (window.OTAMESHI) return;

  const lock = (o, k, v) => Object.defineProperty(o, k, { value: v, writable: false, configurable: false, enumerable: true });
  const NKEY = 'otameshi.n';   // 何番目の「まっさらな場所」を使っているか（「はじめて開いた画面から試す」で1つ進める）
  const S = Storage.prototype;
  const raw = { get: S.getItem, set: S.setItem, del: S.removeItem, key: S.key, len: Object.getOwnPropertyDescriptor(S, 'length').get };
  const area = (name) => { try { return window[name]; } catch (e) { return null; } }; // 保存を禁じているブラウザでは使えない
  const local = area('localStorage');
  const session = area('sessionStorage');
  let n = 1;
  try { n = Math.max(1, parseInt(raw.get.call(local, NKEY), 10) || 1); } catch (e) { /* 読めないときは 1 */ }
  const P = 'otameshi' + n + ':';

  // ───── localStorage・sessionStorage ─────
  function wrap(st) {
    const names = () => {
      const out = [];
      for (let i = 0, c = raw.len.call(st); i < c; i++) { const k = raw.key.call(st, i); if (k !== null && k.startsWith(P)) out.push(k.slice(P.length)); }
      return out;
    };
    const api = {
      getItem: (k) => raw.get.call(st, P + k),
      setItem: (k, v) => { raw.set.call(st, P + k, v); },
      removeItem: (k) => { raw.del.call(st, P + k); },
      key: (i) => { const a = names(); return a[i] === undefined ? null : a[i]; },
      clear: () => { names().forEach((k) => raw.del.call(st, P + k)); },
    };
    Object.defineProperty(api, 'length', { get: () => names().length });
    return Object.freeze(api);
  }
  const ls = local && wrap(local);
  const ss = session && wrap(session);
  if (ls) lock(window, 'localStorage', ls);
  if (ss) lock(window, 'sessionStorage', ss);
  // 本物の Storage を別の道で手に入れても、名前が必ず付くようにしておく（storage イベントの storageArea など）
  lock(S, 'getItem', function (k) { return raw.get.call(this, P + k); });
  lock(S, 'setItem', function (k, v) { raw.set.call(this, P + k, v); });
  lock(S, 'removeItem', function (k) { raw.del.call(this, P + k); });
  lock(S, 'clear', function () { throw new Error('お試し版では使えません'); });

  // ───── IndexedDB ─────
  const F = window.IDBFactory && window.IDBFactory.prototype;
  if (area('indexedDB') && !F) return; // 包み方の分からない IndexedDB がある：動かさない
  if (F) {
    const open = F.open; const del = F.deleteDatabase; const list = F.databases;
    lock(F, 'open', function (name, ...rest) { return open.call(this, P + name, ...rest); });
    lock(F, 'deleteDatabase', function (name) { return del.call(this, P + name); });
    if (list) lock(F, 'databases', async function () { return (await list.call(this)).filter((d) => d.name && d.name.startsWith(P)).map((d) => ({ name: d.name.slice(P.length), version: d.version })); });
  }

  // ───── ほかのタブとの知らせ・順番待ち ─────
  if (typeof window.BroadcastChannel === 'function') {
    const B = window.BroadcastChannel;
    lock(window, 'BroadcastChannel', class BroadcastChannel extends B { constructor(name) { super(P + name); } });
  }
  if (window.LockManager) {
    const L = window.LockManager.prototype; const request = L.request;
    lock(L, 'request', function (name, ...rest) { return request.call(this, P + name, ...rest); });
  }
  // 本番のタブが書いた知らせは渡さない。お試し版のものは、付けた名前を外して渡し直す
  const passed = new WeakSet();
  window.addEventListener('storage', (e) => {
    if (passed.has(e)) return;
    e.stopImmediatePropagation();
    if (!e.key || !e.key.startsWith(P)) return;
    const ev = new StorageEvent('storage', { key: e.key.slice(P.length), oldValue: e.oldValue, newValue: e.newValue, url: e.url });
    passed.add(ev);
    window.dispatchEvent(ev);
  }, true);

  // ───── 使わせないもの ─────
  try { delete Navigator.prototype.serviceWorker; } catch (e) { /* 下で確かめる */ }
  lock(window, 'caches', undefined);
  lock(window, 'showDirectoryPicker', undefined);   // 本番の自動バックアップと同じフォルダに書かないように
  if (window.StorageManager && StorageManager.prototype.getDirectory) lock(StorageManager.prototype, 'getDirectory', () => Promise.reject(new Error('お試し版では使えません')));
  Object.defineProperty(document, 'cookie', { get: () => '', set: () => {}, configurable: false });
  if ('cookieStore' in window) lock(window, 'cookieStore', undefined);
  // パスキー（指紋・顔）は、本番と同じアドレスに作られてしまうので、お試し版では作らせない・使わせない
  try { delete Navigator.prototype.credentials; } catch (e) { /* 下で確かめる */ }
  lock(window, 'PublicKeyCredential', undefined);

  // ───── 本当に分かれているかを確かめてから、印を付ける ─────
  const probe = () => {
    if (!ls) return true; // 保存そのものが使えないブラウザ：本番の保存にも触れない（アプリはメモリだけで動く）
    const k = '__probe' + Math.random();
    window.localStorage.setItem(k, '1');
    const ok = raw.get.call(local, P + k) === '1' && raw.get.call(local, k) === null && window.localStorage.getItem(k) === '1';
    window.localStorage.removeItem(k);
    return ok && raw.get.call(local, P + k) === null;
  };
  let ok = false;
  try {
    ok = (!ls || window.localStorage === ls) && (!ss || window.sessionStorage === ss) && !('serviceWorker' in navigator) && window.caches === undefined && !('credentials' in navigator) && window.PublicKeyCredential === undefined && probe();
  } catch (e) { ok = false; }
  if (!ok) return;
  // アプリが始まる（app.js の DOMContentLoaded）前に、練習帳だけにする部品が入ったかを確かめる
  document.addEventListener('DOMContentLoaded', (e) => {
    if (window.OTAMESHI_UI) return;
    e.stopImmediatePropagation();
    document.body.textContent = 'お試し版を開けませんでした。ページを読み込み直してください。いつもの夢筆の作品は変わっていません。';
  });
  lock(window, 'OTAMESHI', Object.freeze({
    n, prefix: P,
    /** まっさらな場所に移って、はじめて開いた人と同じ画面から始める（いままでの練習帳は消さない。開けなくなるだけ） */
    fresh() { raw.set.call(local, NKEY, String(n + 1)); history.replaceState(null, '', location.pathname + location.search); location.reload(); },
  }));
})();
