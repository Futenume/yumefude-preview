if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — フォルダへの自動バックアップ（パソコンの Chrome・Edge など、File System Access API が使えるブラウザ）
 * 選んだフォルダに、保存のたびに（数分おきにまとめて）作品のバックアップ（.tsuzuri.json）を書き出す。
 * 「作品名.tsuzuri.json」はいつも最新、「日ごと」フォルダには日付ごとの版を14日分残す。
 * ブラウザのデータが消えても、このフォルダから「バックアップから読み込む」で戻せる。
 * パスワードをかけると、書き出すファイルを暗号化する（クラウドと同期しているフォルダでも、中身を読まれないように）。
 * そのとき、パスワードから作った鍵だけを、取り出せない形（extractable: false）でこのブラウザに覚えておき、パスワードそのものは保存しない。
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const KEY = 'autoBackupDir';
  const LOCK_KEY = 'autoBackupLock';
  const KEEP_DAYS = 14;
  const WAIT_MS = 90 * 1000; // 書いている間は、まとめて1分半ごとに

  const AB = {
    handle: null,
    state: 'off', // off | on | need-permission | error
    lastAt: 0,
    lastError: '',
    persisted: false, // フォルダの指定を次に開いたときも覚えているか
    timer: 0,
    pending: null,
    lock: null, // パスワードから作った鍵 { key, salt, iter }（null ならパスワードなし）
    listeners: new Set(),
  };
  const emit = () => AB.listeners.forEach((fn) => { try { fn(); } catch (e) { /* 何もしない */ } });

  function supported() {
    return typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function' && window.isSecureContext !== false;
  }

  async function init() {
    if (!supported() || !NS.Store || NS.Store.mode !== 'idb') return;
    try {
      const hnd = await NS.Store.get(KEY);
      if (!hnd || typeof hnd.queryPermission !== 'function') return;
      AB.handle = hnd;
      AB.persisted = true;
      AB.lastAt = UI.lsGet('tsuzuri.autoBackupAt', 0) || 0;
      try {
        const lk = await NS.Store.get(LOCK_KEY);
        if (lk && lk.key && lk.salt && lk.iter) AB.lock = lk;
      } catch (e) { /* 何もしない */ }
      const perm = await hnd.queryPermission({ mode: 'readwrite' });
      AB.state = perm === 'granted' ? 'on' : 'need-permission';
    } catch (e) {
      AB.state = 'off';
    }
    emit();
  }

  /** フォルダを選んで始める（ボタンを押したときに呼ぶ） */
  async function choose() {
    if (!supported()) { UI.toast('このブラウザでは、フォルダへの自動バックアップは使えません（パソコンの Chrome・Edge で使えます）', 'error'); return false; }
    let hnd;
    try {
      hnd = await window.showDirectoryPicker({ id: 'tsuzuri-backup', mode: 'readwrite' });
    } catch (e) {
      return false; // 選ぶのをやめた
    }
    AB.handle = hnd;
    AB.persisted = false;
    try { await NS.Store.set(KEY, hnd); AB.persisted = true; } catch (e) { /* 覚えておけないブラウザ：開いている間だけ */ }
    AB.state = 'on';
    emit();
    const ok = await writeNow(true);
    if (ok) UI.toast(`「${hnd.name}」フォルダに自動でバックアップします`, 'success');
    return ok;
  }

  /** 開き直したあと、書き込みの許可をもう一度もらう（ボタンを押したときに呼ぶ） */
  async function resume() {
    if (!AB.handle) return choose();
    try {
      const perm = await AB.handle.requestPermission({ mode: 'readwrite' });
      AB.state = perm === 'granted' ? 'on' : 'need-permission';
    } catch (e) {
      AB.state = 'need-permission';
    }
    emit();
    if (AB.state === 'on') { await writeNow(true); return true; }
    return false;
  }

  async function stop() {
    clearTimeout(AB.timer);
    AB.handle = null;
    AB.state = 'off';
    AB.lock = null;
    try { await NS.Store.del(KEY); await NS.Store.del(LOCK_KEY); } catch (e) { /* 何もしない */ }
    emit();
  }

  /** 書き出すファイルにパスワードをかける／外す（ボタンを押したときに呼ぶ）。変えたら true */
  async function setLock(on) {
    const S = NS.Secure;
    if (on) {
      if (!S || !S.supported()) { UI.toast('このブラウザでは暗号化を使えません', 'error'); return false; }
      const pw = await S.askNewPassword({
        title: '自動バックアップにかけるパスワード',
        message: 'フォルダに書き出すバックアップを、このパスワードで暗号化します。別の端末やブラウザで読み込むときに、このパスワードを聞きます（この端末では、パスワードから作った鍵を覚えておくので、毎回は聞きません）。',
        account: '綴り（バックアップ）',
        okLabel: 'パスワードをかける',
        warn: 'パスワードはどこにも保存されません。忘れると、パスワード付きのバックアップは誰にも開けません。',
      });
      if (!pw) return false;
      const lk = await S.makeKey(pw);
      AB.lock = lk;
      try { await NS.Store.set(LOCK_KEY, lk); } catch (e) { /* 覚えておけないブラウザ：開いている間だけ */ }
    } else {
      if (!await UI.confirm('自動バックアップのパスワードを外しますか？ これからは、暗号化せずに書き出します。', { okLabel: '外す' })) return false;
      AB.lock = null;
      try { await NS.Store.del(LOCK_KEY); } catch (e) { /* 何もしない */ }
    }
    emit();
    if (AB.state === 'on') await writeNow(true);
    return true;
  }

  /** 保存のあとに呼ぶ：しばらく待って、まとめて書き出す */
  function onSaved(p) {
    if (AB.state !== 'on' || !p) return;
    AB.pending = p.id;
    if (AB.timer) return;
    const wait = Date.now() - AB.lastAt > WAIT_MS ? 3000 : WAIT_MS;
    AB.timer = setTimeout(() => { AB.timer = 0; writeNow(); }, wait);
  }

  const dayName = (title) => UI.safeFilename(title || '無題');
  async function writeFile(dir, name, text) {
    const fh = await dir.getFileHandle(name, { create: true });
    const w = await fh.createWritable();
    await w.write(new Blob([text], { type: 'application/json' }));
    await w.close();
  }

  /** 今の作品をフォルダに書き出す */
  async function writeNow(force) {
    const app = NS.App;
    const p = app && app.project;
    if (!AB.handle || AB.state !== 'on' || !p) return false;
    if (!force && AB.pending && AB.pending !== p.id) return false;
    try {
      let text = JSON.stringify(await app.backupOf({ project: p }, [p.id]), null, 1);
      if (AB.lock) text = JSON.stringify({ app: 'tsuzuri', version: 1, encrypted: await NS.Secure.seal(text, AB.lock, 'backup') });
      const base = dayName(p.title);
      await writeFile(AB.handle, `${base}.tsuzuri.json`, text);
      // 日ごとの版（同じ日は上書き）。古いものは消す
      const days = await AB.handle.getDirectoryHandle('日ごと', { create: true });
      await writeFile(days, `${base}_${UI.today()}.tsuzuri.json`, text);
      const old = [];
      if (days.entries) {
        for await (const [name] of days.entries()) {
          const m = name.startsWith(base + '_') && /_(\d{4}-\d{2}-\d{2})\.tsuzuri\.json$/.exec(name);
          if (m) old.push([m[1], name]);
        }
      }
      old.sort((a, b) => (a[0] < b[0] ? 1 : -1)).slice(KEEP_DAYS).forEach(([, name]) => { days.removeEntry(name).catch(() => {}); });
      AB.lastAt = Date.now();
      AB.lastError = '';
      AB.pending = null;
      UI.lsSet('tsuzuri.autoBackupAt', AB.lastAt);
      if (app.markBackup) app.markBackup([p.id]);
      emit();
      return true;
    } catch (e) {
      // 許可が切れた・フォルダが消えたなど
      AB.lastError = (e && e.name === 'NotAllowedError') ? '書き込みの許可が切れました' : (e && e.message) || String(e);
      AB.state = e && e.name === 'NotAllowedError' ? 'need-permission' : 'error';
      emit();
      return false;
    }
  }

  /** 設定やホームに出す、いまの様子の文 */
  function statusText() {
    if (!supported()) return 'このブラウザでは使えません（パソコンの Chrome・Edge で使えます）';
    if (AB.state === 'off') return 'オフ';
    const name = AB.handle ? `「${AB.handle.name}」フォルダ` : 'フォルダ';
    if (AB.state === 'need-permission') return `${name}への書き込みの許可が必要です（「続ける」を押してください）`;
    if (AB.state === 'error') return `${name}に書き出せませんでした：${AB.lastError}`;
    return `${name}に自動で書き出しています${AB.lock ? '（パスワード付き）' : ''}${AB.lastAt ? `（最後：${UI.relTime(AB.lastAt)}）` : ''}${AB.persisted ? '' : '。このブラウザでは、次に開いたときにもう一度フォルダを選んでください'}`;
  }

  NS.AutoBackup = { supported, init, choose, resume, stop, setLock, onSaved, writeNow, statusText, get locked() { return !!AB.lock; }, get state() { return AB.state; }, get folder() { return AB.handle ? AB.handle.name : ''; }, on: (fn) => AB.listeners.add(fn), off: (fn) => AB.listeners.delete(fn) };
})(window.Tsuzuri = window.Tsuzuri || {});
