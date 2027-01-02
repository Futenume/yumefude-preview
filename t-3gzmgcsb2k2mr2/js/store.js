if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 保存（IndexedDB。使えない環境では localStorage → メモリの順にフォールバック）
 * アプリのロックをかけているときは、作品をパスワードから作った鍵で暗号化して保存する（下の「アプリのロック」）
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const DB_NAME = 'tsuzuri';
  const STORE = 'kv';
  const mem = new Map();
  let db = null;
  let mode = 'mem';

  function openDB() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('no idb')); return; }
      let req;
      try { req = indexedDB.open(DB_NAME, 1); } catch (e) { reject(e); return; }
      req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('blocked'));
    });
  }

  async function init() {
    try {
      db = await openDB();
      mode = 'idb';
    } catch (e) {
      try {
        localStorage.setItem('tsuzuri.__probe', '1');
        localStorage.removeItem('tsuzuri.__probe');
        mode = 'ls';
      } catch (e2) {
        mode = 'mem';
      }
    }
    await refreshVault();
    // ブラウザの空き容量が少ないときに、作品データが自動で消されないよう頼む
    // （Firefox では確認が出るので、返事を待たずに起動を続ける）
    try {
      if (mode !== 'mem' && navigator.storage && navigator.storage.persist) {
        const ask = () => navigator.storage.persist().then((v) => { persisted = !!v; }, () => {});
        if (navigator.storage.persisted) navigator.storage.persisted().then((v) => { persisted = !!v; if (!v) ask(); }, () => {});
        else ask();
      }
    } catch (e) { persisted = false; }
    return mode;
  }
  let persisted = false;

  function tx(kind, fn) {
    return new Promise((resolve, reject) => {
      const t = db.transaction(STORE, kind);
      const st = t.objectStore(STORE);
      const req = fn(st);
      t.oncomplete = () => resolve(req ? req.result : undefined);
      // 読み書きの1つが失敗したときは、その失敗の名前を渡す（この時点では、t.error はまだ空のため）
      t.onerror = (e) => reject(t.error || (e.target && e.target.error) || new Error('保存した場所を読み書きできませんでした'));
      t.onabort = () => reject(t.error || new Error('保存を続けられませんでした'));
    });
  }

  // ───── そのままの読み書き（暗号化の前後） ─────
  async function rawGet(key) {
    if (mode === 'idb') return tx('readonly', (st) => st.get(key));
    if (mode === 'ls') {
      try { const v = localStorage.getItem('tsuzuri.kv.' + key); return v == null ? undefined : JSON.parse(v); } catch (e) { return undefined; }
    }
    return mem.has(key) ? JSON.parse(mem.get(key)) : undefined;
  }

  async function rawSet(key, value) {
    if (mode === 'idb') return tx('readwrite', (st) => st.put(value, key));
    rawSetNow(key, value);
  }
  /** IndexedDB のない環境で書く（途中に、ほかの処理をはさまない） */
  function rawSetNow(key, value) {
    const json = JSON.stringify(value);
    if (mode === 'ls') { localStorage.setItem('tsuzuri.kv.' + key, json); return; }
    mem.set(key, json);
  }

  async function rawDel(key) {
    if (mode === 'idb') return tx('readwrite', (st) => st.delete(key));
    if (mode === 'ls') { localStorage.removeItem('tsuzuri.kv.' + key); return; }
    mem.delete(key);
  }

  async function rawKeys() {
    if (mode === 'idb') return tx('readonly', (st) => st.getAllKeys());
    if (mode === 'ls') {
      const out = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.indexOf('tsuzuri.kv.') === 0) out.push(k.slice(11)); }
      return out;
    }
    return [...mem.keys()];
  }

  /**
   * 読めなかったわけ：'lost' … この端末の中で中身がなくなっていて、もう戻らない、'sealed' … 暗号が解けない、
   * 'later' … 次は読めるかもしれない（空きメモリが足りない など）、'' … ロック中や、読むこと以外の失敗。
   * Chrome は大きな値を別のファイルに置く。そのファイルがなくなると、読むたびに NotReadableError（Chrome 130・131 では NotFoundError）になり、
   * 元に戻らない。一時的なものは UnknownError（Chromium の blink-dev「Improved error reporting in IndexedDB for large value read failures」）
   */
  function trouble(e) {
    if (!e) return '';
    if (e.name === 'NotReadableError' || e.name === 'NotFoundError') return 'lost';
    if (e.code === 'TAMPERED' || e.code === 'OTHER_VAULT') return 'sealed';
    return e.name === 'UnknownError' || e.name === 'DataError' ? 'later' : '';
  }

  // ───── アプリのロック（作品データの暗号化） ─────
  // 鍵の作り方と暗号化は js/secure.js（NS.Secure.vault）。ここでは、どの値を暗号化するかと、タブどうしの食い違いを防ぐことを受け持つ。
  //  ・暗号化しないもの：ロックの情報（包んだ鍵。パスワードがないと開けない）と、自動バックアップのフォルダの指定・鍵
  //    （ブラウザの特別な入れ物で、文字にできないため。作品の中身は入っていない）
  //  ・それ以外（作品・作品の一覧・ごみ箱）は、ロックをかけている間、すべて暗号化して保存する
  //  ・書くたびに、いまのロックの情報を読み直す。ロックをかける・外す・パスワードを変えるときは、
  //    ほかのタブの書き込みが終わるのを待ち、その間は書かせない（Web Locks API）。暗号化していない値が紛れ込まないように
  const VAULT_KEY = 'vault';
  // 同じ鍵を、別のもので包んだもの（指紋・顔＝bio、復元コード＝code）。
  // どれも「作品の鍵（DEK）を包んだ紙」で、中身は同じ鍵。包み紙が増えるだけなので、作品を暗号化し直す必要はない
  const ALT_KEYS = { bio: 'vaultBio', code: 'vaultCode' };
  const PLAIN_KEYS = new Set([VAULT_KEY, ALT_KEYS.bio, ALT_KEYS.code, 'autoBackupDir', 'autoBackupLock']);
  const V = { meta: null, dek: null, alt: { bio: null, code: null } };
  const vaultListeners = new Set();
  const vaultEmit = (what) => vaultListeners.forEach((fn) => { try { fn(what); } catch (e) { console.error(e); } });
  const SV = () => NS.Secure && NS.Secure.vault;
  const isSealed = (v) => !!SV() && SV().isSealed(v);

  /** タブをまたいで順番を守る（使えないブラウザでは、そのまま進める） */
  function withLock(lockMode, fn) {
    const L = typeof navigator !== 'undefined' ? navigator.locks : null;
    if (!L || typeof L.request !== 'function') return fn();
    return L.request('tsuzuri-vault', { mode: lockMode }, () => fn());
  }
  function lockedError() {
    const e = new Error('アプリがロックされています。パスワードを入れると続けられます');
    e.code = 'LOCKED';
    vaultEmit('need-unlock');
    return e;
  }
  /** 保存してあるロックの情報を読み直す（ほかのタブで、かけた・外した・パスワードを変えた） */
  async function refreshVault() {
    let m;
    try { m = await rawGet(VAULT_KEY); } catch (e) { return; }
    m = m && typeof m === 'object' && m.format ? m : null;
    const before = V.meta;
    if (!m) {
      if (before) { V.meta = null; V.dek = null; vaultEmit('off'); }
      return;
    }
    if (!before || before.id !== m.id) { V.meta = m; V.dek = null; vaultEmit('on'); return; }
    const was = loginKey(before);
    V.meta = m; // パスワードが変わっただけなら、開けた鍵はそのまま使える
    if (loginKey(m) !== was) vaultEmit('login'); // メールアドレスのログインにした・メールアドレスを変えた（ロックの画面の欄を出し直す）
  }
  /**
   * 別の包み紙（指紋・顔、復元コード）を読み直す。
   * 保存のたびには読まない（重くなるため）。ロックの画面を出す前と、設定の画面を開いたときに呼ぶ。
   * いまのロックと合わない古い包み紙（ロックをかけ直したあとに残ったもの）は、その場で消す（画面に「指紋で開けます」と出さないため）
   */
  async function altLoad() {
    for (const kind of Object.keys(ALT_KEYS)) {
      let m = null;
      try { m = await rawGet(ALT_KEYS[kind]); } catch (e) { m = null; }
      const okForm = !!m && typeof m === 'object' && !!m.format;
      if (okForm && V.meta && m.id === V.meta.id) { V.alt[kind] = m; continue; }
      V.alt[kind] = null;
      if (okForm) { try { await rawDel(ALT_KEYS[kind]); } catch (e) { /* 消せなくても、使わない */ } }
    }
    return V.alt;
  }
  /** 別の包み紙を、すべて消す（ロックをやめる・かけ直すとき） */
  async function altClear() {
    for (const kind of Object.keys(ALT_KEYS)) {
      V.alt[kind] = null;
      try { await rawDel(ALT_KEYS[kind]); } catch (e) { /* 消せなくても、開けられない包み紙になる */ }
    }
  }
  /** ログインのしかたの見分け（変わったかどうかを比べる） */
  function loginKey(meta) {
    const l = SV() ? SV().loginOf(meta) : null;
    return l ? l.type + '|' + l.hint : '';
  }

  async function get(key) { return openValue(key, await rawGet(key)); }
  /** 保存してある形（暗号化してあることもある）から、中身を取り出す */
  async function openValue(key, v) {
    if (!isSealed(v)) return v;
    if (!V.dek || !V.meta || v.$vault !== V.meta.id) {
      await refreshVault();
      if (!V.meta || !V.dek) throw lockedError();
    }
    return JSON.parse(await SV().unseal(V.dek, V.meta.id, key, v));
  }

  async function set(key, value) {
    if (PLAIN_KEYS.has(key)) return rawSet(key, value);
    return withLock('shared', async () => {
      await refreshVault();
      if (!V.meta) return rawSet(key, value);
      if (!V.dek) throw lockedError();
      return rawSet(key, await SV().seal(V.dek, V.meta.id, key, JSON.stringify(value), mode !== 'idb'));
    });
  }

  async function del(key) {
    return rawDel(key);
  }

  // ───── ほかのタブと重なっても、消さない読み書き（一覧の書き換えと、水曜の点検 js/checkup.js） ─────
  /** 保存してある形が同じか（暗号化した値は、書くたびに変わる iv で見分ける） */
  function sameRaw(a, b) {
    if (isSealed(a) || isSealed(b)) return isSealed(a) && isSealed(b) && String(a.iv) === String(b.iv);
    return a === b || JSON.stringify(a) === JSON.stringify(b);
  }
  const care = {
    /** 作品（project:）と、ごみ箱の作品（trash:）の、保存の名前。一覧からではなく、保存してあるものから探す */
    async keys() { return (await rawKeys()).filter((k) => typeof k === 'string' && /^(project|trash):/.test(k)); },
    /** 頭がその文字の、保存の名前（「書いた日の証拠」js/dateproof.js で使う） */
    async named(head) { return (await rawKeys()).filter((k) => typeof k === 'string' && k.startsWith(head)); },
    /** 1つ読む。raw は、あとで swap に渡す（読んでから変わっていないかを見分けるため）。value は raw そのもののことがあるので、書き換えるなら写しを作る */
    async read(key) { const raw = await rawGet(key); return { raw, value: raw === undefined ? undefined : await openValue(key, raw) }; },
    /**
     * 読んでから変わっていないときだけ、書き換える（変わっていたら何もせず false）。
     * ほかのタブで書いている作品を、少し前の内容に戻してしまわないように、比べるのと書くのを、保存の1つの区切りの中で行う
     */
    async swap(key, raw, value) {
      return withLock('shared', async () => {
        await refreshVault();
        if (V.meta && !V.dek) throw lockedError();
        const next = V.meta ? await SV().seal(V.dek, V.meta.id, key, JSON.stringify(value), mode !== 'idb') : value;
        if (mode !== 'idb') {
          // 比べてから書くまでに、ほかの処理をはさまない（await を入れない）
          const at = mode === 'ls' ? localStorage.getItem('tsuzuri.kv.' + key) : mem.get(key);
          let now;
          try { now = at == null ? undefined : JSON.parse(at); } catch (e) { now = undefined; }
          if (!sameRaw(now, raw)) return false;
          rawSetNow(key, next);
          return true;
        }
        let done = false;
        await tx('readwrite', (st) => {
          const q = st.get(key);
          q.onsuccess = () => { if (sameRaw(q.result, raw)) { st.put(next, key); done = true; } };
          return q;
        });
        return done;
      });
    },
    /**
     * 一覧（projects・trashProjects）を書き換える。fn(一覧の写し, 行になっていないものの数) は、新しい一覧か null（変える所なし）を返す。
     * 読んでから書くまでに、ほかのタブが書いていたら、読み直してやり直す（あとから書いたほうが、先に書いた行を消さないように）。
     * 書いたら true
     */
    async amend(key, fn) {
      for (let i = 0; i < 12; i++) {
        const { raw, value } = await care.read(key);
        const all = Array.isArray(value) ? value : value == null ? [] : [null];
        const list = all.filter((x) => x && typeof x === 'object' && typeof x.id === 'string' && x.id).map((x) => Object.assign({}, x));
        const next = await fn(list, all.length - list.length);
        if (!next) return false;
        if (await care.swap(key, raw, next)) return true;
        await new Promise((r) => setTimeout(r, 5 + i * 10));
      }
      throw new Error('ほかのタブの保存と重なり続けたため、一覧を書けませんでした');
    },
  };

  /**
   * 保存してある値を1つずつ見て、fn が返した値に書き換える（undefined なら、そのまま）。中身がもうない値は飛ばす
   * （壊れた作品が1つあるだけで、ロックをかけることも、やめることもできなくならないように）。
   * ほかの失敗では、そこでやめる。goOn なら、残りを済ませてから、はじめの失敗を投げる
   */
  async function sweep(fn, goOn) {
    const keys = (await rawKeys()).filter((k) => typeof k === 'string' && !PLAIN_KEYS.has(k));
    let n = 0, failed = null;
    for (const k of keys) {
      try {
        const v = await rawGet(k);
        if (v === undefined) continue;
        const nv = await fn(k, v);
        if (nv !== undefined) { await rawSet(k, nv); n++; }
      } catch (e) {
        if (trouble(e) === 'lost') { console.warn(e); continue; }
        if (!goOn) throw e;
        failed = failed || e;
      }
    }
    if (failed) throw failed;
    return n;
  }
  // 暗号化は、1つで失敗しても、ほかの作品は済ませる（ロックをかけたのに、読める形のまま残る作品を減らす）
  const sweepEncrypt = () => sweep(async (k, v) => (isSealed(v) ? undefined : SV().seal(V.dek, V.meta.id, k, JSON.stringify(v), mode !== 'idb')), true);
  const sweepDecrypt = () => sweep(async (k, v) => (isSealed(v) ? JSON.parse(await SV().unseal(V.dek, V.meta.id, k, v)) : undefined));

  const vault = {
    /** ロックをかけているか */
    get on() { return !!V.meta; },
    /** ロックをかけていて、いまは外してあるか（このタブ） */
    get unlocked() { return !!V.meta && !!V.dek; },
    /** ロックをかけていて、まだ外していないか（このタブ） */
    get locked() { return !!V.meta && !V.dek; },
    /** このブラウザで使えるか（保存できない・暗号化できないブラウザでは使えない） */
    get available() { return mode !== 'mem' && !!NS.Secure && NS.Secure.supported(); },
    get since() { return V.meta ? V.meta.at || 0 : 0; },
    /** いまのロックの見分け（かけ直すと変わる） */
    get id() { return V.meta ? V.meta.id : ''; },
    /** ログインのしかた：{ type: 'email', hint（思い出すための一部：t•••@g•••.com） }。パスワードだけのロックや、ロックなしは null */
    get login() { return V.meta && SV() ? SV().loginOf(V.meta) : null; },
    /** かけた・外した・変えた などを知らせてもらう（fn(what)） */
    listen(fn) { vaultListeners.add(fn); return () => vaultListeners.delete(fn); },
    refresh: refreshVault,
    // 以下の pw は、パスワードの文字か、メールアドレスのログインなら { email, password }（js/secure.js の vault）
    /** パスワードでロックを外す（違えば code='WRONG_PASSWORD'。ほかのタブでログインのしかたを変えていたら code='LOGIN_CHANGED'） */
    async unlock(pw) {
      await refreshVault();
      if (!V.meta) return true;
      V.dek = await SV().open(V.meta, pw);
      // 前に途中で止まっていた分（暗号化していない値）が残っていたら、ここで暗号化する
      try { await withLock('exclusive', async () => { await refreshVault(); if (V.dek) await sweepEncrypt(); }); } catch (e) { console.warn(e); }
      vaultEmit('unlocked');
      return true;
    },
    /**
     * 別の包み紙（指紋・顔＝'bio'、復元コード＝'code'）。
     * どれも、パスワードと同じ「作品の鍵（DEK）」を包んだもの。だから、どれで開けても同じ作品が読める。
     * 作るときは、いまのパスワード（またはメールアドレスとパスワード）が要る（持ち主だけが増やせるように）
     */
    get alts() {
      const how = (m) => (m && m.how && typeof m.how === 'object' ? m.how : null);
      return {
        bio: !!V.alt.bio, code: !!V.alt.code,
        at: { bio: V.alt.bio ? V.alt.bio.at || 0 : 0, code: V.alt.code ? V.alt.code.at || 0 : 0 },
        how: { bio: how(V.alt.bio), code: how(V.alt.code) },
      };
    },
    altLoad,
    /** 別の包み紙を作る（または作り直す）。cred＝いまのパスワード、secret＝指紋から受け取った文字・復元コード */
    async addAlt(kind, cred, secret, info) {
      if (!ALT_KEYS[kind]) throw new Error('知らない開け方です');
      return withLock('exclusive', async () => {
        await refreshVault();
        if (!V.meta) throw new Error('先にアプリのロックをかけてください');
        const meta = await SV().rewrap(V.meta, cred, String(secret));
        // 開けるときに要るもの（どのパスキーか・どの入れものか）。これだけでは開けられないので、暗号化せずに置く
        if (info) meta.how = info;
        await rawSet(ALT_KEYS[kind], meta);
        V.alt[kind] = meta;
        vaultEmit('alt');
        return true;
      });
    },
    /** 別の包み紙をやめる（作品はそのまま。パスワードでは今までどおり開ける） */
    async removeAlt(kind) {
      if (!ALT_KEYS[kind]) throw new Error('知らない開け方です');
      V.alt[kind] = null;
      await rawDel(ALT_KEYS[kind]);
      vaultEmit('alt');
      return true;
    },
    /** 別の包み紙で、ロックを外す（指紋・顔、または復元コード）。合わなければ code='WRONG_PASSWORD' */
    async unlockAlt(kind, secret) {
      await refreshVault();
      await altLoad();
      const meta = V.alt[kind];
      if (!V.meta) return true;
      if (!meta) { const e = new Error('この開け方は、いまのロックには登録されていません'); e.code = 'NO_ALT'; throw e; }
      V.dek = await SV().open(meta, String(secret));
      try { await withLock('exclusive', async () => { await refreshVault(); if (V.dek) await sweepEncrypt(); }); } catch (e) { console.warn(e); }
      vaultEmit('unlocked');
      return true;
    },
    /**
     * パスワードを忘れたとき：別の包み紙（いまは復元コードだけ）から、新しいパスワードの包み紙を作り直す。
     * 開けた鍵（DEK）は、ブラウザから取り出せない形で持っているので、包み直すときは、もう一度コードから開ける。
     * 作品は暗号化し直さない（鍵は同じ）。別の包み紙は、そのまま使える
     */
    async resetPassword(kind, secret, newCred) {
      if (!ALT_KEYS[kind]) throw new Error('知らない開け方です');
      return withLock('exclusive', async () => {
        await refreshVault();
        await altLoad();
        const alt = V.alt[kind];
        if (!V.meta) throw new Error('ロックをかけていません');
        if (!alt) { const e = new Error('この開け方は、いまのロックには登録されていません'); e.code = 'NO_ALT'; throw e; }
        const was = loginKey(V.meta);
        const meta = await SV().rewrap(alt, String(secret), newCred);
        await rawSet(VAULT_KEY, meta);
        V.meta = meta;
        vaultEmit('changed');
        if (loginKey(meta) !== was) vaultEmit('login');
        return true;
      });
    },
    /** パスワードが合っているかだけを確かめる（設定を変える前に） */
    async verify(pw) {
      await refreshVault();
      if (!V.meta) throw new Error('ロックをかけていません');
      await SV().open(V.meta, pw);
      return true;
    },
    /** ロックをかける：この端末の作品をすべて暗号化する（pw が { email, password } なら、メールアドレスとパスワードでログインする形） */
    async enable(pw) {
      if (!vault.available) throw new Error('このブラウザでは、作品を暗号化して保存できません');
      return withLock('exclusive', async () => {
        await refreshVault();
        if (V.meta) throw new Error('すでにロックをかけています');
        await altClear(); // 前のロックの包み紙（指紋・復元コード）が残っていたら、ここで消す
        const made = await SV().create(pw);
        // 先にロックの情報を書く（途中で止まっても、次にロックを外したときに続きを暗号化する）
        await rawSet(VAULT_KEY, made.meta);
        V.meta = made.meta;
        V.dek = made.dek;
        await sweepEncrypt();
        vaultEmit('enabled');
      });
    },
    /** ロックをやめる：作品をすべて元に戻してから、ロックの情報を消す（逆の順だと、戻していない作品が開けなくなる） */
    async disable(pw) {
      return withLock('exclusive', async () => {
        await refreshVault();
        if (!V.meta) return;
        V.dek = await SV().open(V.meta, pw);
        await sweepDecrypt();
        await rawDel(VAULT_KEY);
        await altClear(); // 指紋・復元コードの包み紙も消す（ロックをやめたので、もう要らない）
        V.meta = null;
        V.dek = null;
        vaultEmit('disabled');
      });
    },
    /**
     * パスワードを変える（作品はそのまま。鍵を包み直すだけ）。
     * newPw を { email, password } にすると、メールアドレスのログインにする（メールアドレスを変えるときも、これ）
     */
    async changePassword(oldPw, newPw) {
      return withLock('exclusive', async () => {
        await refreshVault();
        if (!V.meta) throw new Error('ロックをかけていません');
        const was = loginKey(V.meta);
        const meta = await SV().rewrap(V.meta, oldPw, newPw);
        await rawSet(VAULT_KEY, meta);
        V.meta = meta;
        vaultEmit('changed');
        if (loginKey(meta) !== was) vaultEmit('login');
      });
    },
    /**
     * 短い文字（AI の APIキーなど）を、作品と同じ鍵で暗号化する（localStorage に置ける形で返す）。
     * name は AAD に入れる（作品の保存の名前とは別の「ls|」の名前で、入れ替えられないように）。ロック中は code='LOCKED'
     */
    async sealText(name, text) {
      if (!V.meta || !V.dek) throw lockedError();
      return SV().seal(V.dek, V.meta.id, 'ls|' + name, String(text), true);
    },
    /** sealText で暗号化した文字を開く。ロックをやめた・かけ直したあとは code='NO_VAULT' / 'OTHER_VAULT'、ロック中は 'LOCKED' */
    async openText(name, box) {
      if (!V.meta || !V.dek) await refreshVault();
      if (!V.meta) { const e = new Error('アプリのロックをかけていません'); e.code = 'NO_VAULT'; throw e; }
      if (!V.dek) throw lockedError();
      if (!isSealed(box)) { const e = new Error('暗号化した形ではありません'); e.code = 'TAMPERED'; throw e; }
      return SV().unseal(V.dek, V.meta.id, 'ls|' + name, box);
    },
    /** 開けた鍵を、このタブのメモリから捨てる（画面はこのあと開き直す） */
    lock() {
      if (!V.meta || !V.dek) return;
      V.dek = null;
      vaultEmit('locked');
    },
    /** パスワードを忘れたとき：この端末の作品をすべて消し、ロックもやめる（自動バックアップのフォルダの指定は残す） */
    async reset() {
      return withLock('exclusive', async () => {
        const keys = await rawKeys();
        for (const k of keys) { if (k !== 'autoBackupDir' && k !== 'autoBackupLock') await rawDel(k); }
        V.meta = null;
        V.dek = null;
        V.alt.bio = null;
        V.alt.code = null;
        vaultEmit('reset');
      });
    },
  };

  function newChapter(title, body) {
    return { id: UI.uid('ch'), title: title || '新しい話', body: body || '', memo: '', ignored: [], snapshots: [], updatedAt: Date.now() };
  }

  function newProject(title) {
    const now = Date.now();
    return normalize({
      id: UI.uid('p'),
      title: title || '無題の作品',
      createdAt: now,
      updatedAt: now,
      chapters: [newChapter('第一話')],
    });
  }

  // ───── 読み込んだデータの安全確認 ─────
  const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  /** JSON の値だけを深くコピーし、危ないキー（__proto__ など）を取り除く */
  function sanitize(v, depth) {
    depth = depth || 0;
    if (depth > 60) return null;
    if (Array.isArray(v)) return v.map((x) => sanitize(x, depth + 1));
    if (v && typeof v === 'object') {
      const o = {};
      Object.keys(v).forEach((k) => { if (!BAD_KEYS.has(k)) o[k] = sanitize(v[k], depth + 1); });
      return o;
    }
    if (typeof v === 'number' && !Number.isFinite(v)) return 0;
    if (typeof v === 'function' || typeof v === 'symbol' || typeof v === 'bigint') return null;
    return v;
  }
  /** 文字にする。文字にできない形のデータでも、止まらない（1つのために作品全体が開けなくならないように） */
  const str = (v, d) => {
    if (typeof v === 'string') return v;
    try { return v == null ? d || '' : String(v); } catch (e) { return d || ''; }
  };
  const color = (c) => (typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c) ? c : '');
  const okId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id);
  const arr = (v) => (Array.isArray(v) ? v : []);
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

  const TRASH_DAYS = 30;
  // 生物の絵：data URL の形と大きさ（文字数）の上限
  const ART_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
  const ART_MAX = 3000000;
  function normChapter(c) {
    c.id = okId(c.id) ? c.id : UI.uid('ch');
    c.title = c.title == null ? '無題' : str(c.title);
    c.body = str(c.body);
    c.memo = str(c.memo);
    c.snapshots = arr(c.snapshots).filter((x) => x && typeof x === 'object').map((x) => Object.assign(x, { body: str(x.body), label: str(x.label) }));
    c.ignored = arr(c.ignored).map((x) => str(x));
    c.narrator = ['first', 'third', 'multi', 'omniscient'].includes(c.narrator) ? c.narrator : ''; // 空なら作品の設定に従う
    c.pov = str(c.pov).slice(0, 40);   // この話の視点人物（設定資料の人物の id）。空なら本文から見当をつける
    return c;
  }

  /** 設定資料の項目（人物・場所・用語・組織・生物）の型をそろえる */
  function normEntry(e) {
    e.id = okId(e.id) ? e.id : UI.uid('e');
    e.type = ['character', 'place', 'term', 'org', 'creature'].includes(e.type) ? e.type : 'character';
    e.name = str(e.name);
    e.reading = str(e.reading);
    e.color = color(e.color);
    e.aliases = arr(e.aliases).map((a) => str(a)).filter(Boolean);
    e.fields = obj(e.fields);
    Object.keys(e.fields).forEach((k) => { if (typeof e.fields[k] !== 'string') e.fields[k] = str(e.fields[k]); });
    e.custom = arr(e.custom).filter((x) => x && typeof x === 'object').map((x) => ({ k: str(x.k), v: str(x.v) }));
    e.relations = arr(e.relations).filter((r) => r && typeof r === 'object').map((r) => Object.assign(r, { targetId: str(r.targetId), calls: str(r.calls), note: str(r.note) }, r.kind != null ? { kind: str(r.kind) } : {}));
    e.appear = obj(e.appear);
    e.notes = str(e.notes);
    // 人物のギフト・特別な力（何も書いていないものは持たない）
    if (e.gifts != null) {
      const KEYS = ['name', 'kind', 'effect', 'from', 'rank', 'limit', 'cost'];
      const ids = new Set();
      e.gifts = arr(e.gifts).filter((g) => g && typeof g === 'object' && !Array.isArray(g)).map((g) => {
        const out = { id: okId(g.id) && !ids.has(g.id) ? g.id : UI.uid('g') };
        ids.add(out.id);
        KEYS.forEach((k) => { out[k] = str(g[k]); });
        return out;
      }).filter((g) => KEYS.some((k) => g[k].trim() && !(k === 'kind' && g[k].trim() === 'ギフト'))); // 「ギフト」は、足したときに初めから入っている種類
      if (!e.gifts.length) delete e.gifts;
    }
    // 生物の図の設定（形・表示・色）
    if (e.figure != null) {
      const fg = obj(e.figure);
      const out = {};
      ['preset', 'view', 'compare', 'horns', 'wings', 'wingPose', 'ridge', 'tailTip'].forEach((k) => { if (typeof fg[k] === 'string' && /^[a-z]{1,16}$/i.test(fg[k])) out[k] = fg[k]; });
      if (fg.source === 'art' || fg.source === 'model') out.source = fg.source;
      ['neck', 'tail', 'legs', 'bulk', 'head', 'wing'].forEach((k) => { if (Number.isFinite(+fg[k]) && fg[k] !== '' && fg[k] !== null) out[k] = Math.max(0, Math.min(1, +fg[k])); });
      ['color', 'belly'].forEach((k) => { if (typeof fg[k] === 'string' && /^#[0-9a-f]{6}$/i.test(fg[k])) out[k] = fg[k]; });
      if (Number.isFinite(+fg.seed)) out.seed = Math.max(0, Math.min(1e6, Math.round(+fg.seed)));
      if (Number.isFinite(+fg.heads) && fg.heads !== null && fg.heads !== '') out.heads = Math.max(1, Math.min(9, Math.round(+fg.heads)));
      e.figure = out;
    }
    // 作者が描いた生き物の絵（PNG・JPEG・WebP の data URL だけ。大きすぎるものは捨てる）
    if (e.art != null) {
      const a = obj(e.art);
      const size = (v) => (Number.isFinite(+v) && +v > 0 ? Math.min(8000, Math.round(+v)) : 0);
      if (typeof a.src === 'string' && a.src.length <= ART_MAX && ART_RE.test(a.src) && size(a.w) && size(a.h)) {
        e.art = { src: a.src, w: size(a.w), h: size(a.h), clear: !!a.clear, flip: !!a.flip, by: a.by === 'h' ? 'h' : 'len' };
      } else delete e.art;
    }
    // 図の書き込み（生き物の枠に対する位置と文）
    if (e.pins != null) {
      const pos = (v) => Math.max(-0.25, Math.min(1.25, +v));
      e.pins = arr(e.pins).filter((q) => q && typeof q === 'object' && Number.isFinite(+q.x) && Number.isFinite(+q.y) && q.x !== null && q.y !== null && q.x !== '' && q.y !== '')
        .slice(0, 40).map((q) => ({ x: pos(q.x), y: pos(q.y), t: str(q.t).slice(0, 300) }));
      if (!e.pins.length) delete e.pins;
    }
    return e;
  }

  /**
   * 創作ノート（「アイデア」の中。js/notes.js）：自分で書いたカードと、本文の読み取りを本人が直した記録
   * 文の長さは切らない（書いたものを失わないように）。数と名前の長さだけ、決めておく
   */
  function normFree(v) {
    const f = obj(v); const name = (w) => (typeof w === 'string' ? w.trim().slice(0, 80) : '');
    const words = (l, n) => Array.from(new Set(arr(l).map(name).filter(Boolean))).slice(0, n);
    const map = (o, ok) => { const to = {}; Object.keys(obj(o)).slice(0, 3000).forEach((k) => { const w = name(o[k]); if (k && k === name(k) && k !== '__proto__' && w && (!ok || ok.includes(w))) to[k] = w; }); return to; };
    const time = (t) => (Number.isFinite(+t) && +t > 0 ? +t : Date.now());
    return {
      on: f.on === true,
      cards: arr(f.cards).filter((c) => c && typeof c === 'object' && !Array.isArray(c)).map((c) => ({
        id: okId(c.id) ? c.id : UI.uid('n'), group: str(c.group).trim().slice(0, 40), title: str(c.title), reading: str(c.reading),
        rows: arr(c.rows).filter((r) => r && typeof r === 'object').map((r) => ({ k: str(r.k), v: str(r.v) })),
        body: str(c.body), from: name(c.from), color: color(c.color), pinned: c.pinned === true, createdAt: time(c.createdAt), updatedAt: time(c.updatedAt),
      })),
      ignore: words(f.ignore, 3000), kinds: map(f.kinds, ['character', 'place', 'org', 'term', 'creature']), same: map(f.same),
      hide: Array.from(new Set(arr(f.hide).map((x) => str(x)).filter((x) => /^[^\t]*\t[a-z]+\t/.test(x)))).slice(0, 3000), names: words(f.names, 600),
    };
  }

  /** 古いデータや欠けた項目を補い、型をそろえる */
  function normalize(p) {
    p.version = 1;
    if (!okId(p.id)) p.id = UI.uid('p');
    p.title = str(p.title) || '無題の作品';
    p.author = str(p.author);
    p.synopsis = str(p.synopsis);
    p.chapters = arr(p.chapters).filter((c) => c && typeof c === 'object');
    if (!p.chapters.length) p.chapters = [newChapter('第一話')];
    p.chapters.forEach(normChapter);
    // ごみ箱（消した話。30日・30件まで）
    const limit = Date.now() - TRASH_DAYS * 86400000;
    p.trash = arr(p.trash).filter((t) => t && typeof t === 'object' && t.chapter && typeof t.chapter === 'object')
      .map((t) => ({ at: Number.isFinite(+t.at) ? +t.at : Date.now(), pos: Number.isFinite(+t.pos) ? Math.max(0, Math.round(+t.pos)) : 0, chapter: normChapter(t.chapter) }))
      .filter((t) => t.at >= limit).slice(-30);
    p.entries = arr(p.entries).filter((e) => e && typeof e === 'object');
    p.entries.forEach(normEntry);
    // 設定資料のごみ箱（消した項目。30日・20件まで。ほかの人物からの関係・地図に置いた絵・すみかも、戻すときのために覚えておく）
    p.loreTrash = arr(p.loreTrash).filter((t) => t && typeof t === 'object' && t.entry && typeof t.entry === 'object')
      .map((t) => ({
        at: Number.isFinite(+t.at) ? +t.at : Date.now(),
        pos: Number.isFinite(+t.pos) ? Math.max(0, Math.round(+t.pos)) : 0,
        entry: normEntry(t.entry),
        rels: arr(t.rels).filter((r) => r && typeof r === 'object' && okId(r.from) && r.rel && typeof r.rel === 'object').slice(0, 200)
          .map((r) => ({ from: r.from, i: Number.isFinite(+r.i) ? Math.max(0, Math.round(+r.i)) : 0, rel: Object.assign(r.rel, { targetId: str(r.rel.targetId), calls: str(r.rel.calls), note: str(r.rel.note) }, r.rel.kind != null ? { kind: str(r.rel.kind) } : {}) })),
        // 地図に置いた生物の絵（この項目を指すものだけ）
        stamps: arr(t.stamps).filter((x) => x && typeof x === 'object' && okId(x.map) && x.st && typeof x.st === 'object' && !Array.isArray(x.st) && x.st.a === 'creature:' + t.entry.id).slice(0, 200)
          .map((x) => {
            ['from', 'until'].forEach((f) => { if (x.st[f] == null) return; const v = typeof x.st[f] === 'string' ? x.st[f].trim().slice(0, 40) : ''; if (v) x.st[f] = v; else delete x.st[f]; });
            return { map: x.map, i: Number.isFinite(+x.i) ? Math.max(0, Math.round(+x.i)) : 0, st: x.st };
          }),
        habs: arr(t.habs).filter((x) => x && typeof x === 'object' && okId(x.map) && okId(x.area)).slice(0, 200).map((x) => ({ map: x.map, area: x.area })),
      }))
      // 30日を過ぎたものだけ消える（話のごみ箱と同じ）。一覧に同じ id があっても捨てない（戻すときに新しい id を付ける）
      .filter((t) => t.at >= limit).slice(-20);
    p.rules = obj(p.rules);
    p.rules.ng = arr(p.rules.ng).filter((r) => r && typeof r === 'object')
      .map((r) => ({ word: str(r.word), reason: str(r.reason), suggestion: str(r.suggestion), scope: ['auto', 'all', 'dialogue'].includes(r.scope) ? r.scope : 'auto' }));
    p.rules.style = arr(p.rules.style).filter((r) => r && typeof r === 'object').map((r) => ({ from: str(r.from), to: str(r.to) }));
    p.rules.world = str(p.rules.world);
    // 舞台（どこの世界か・惑星の性質）
    if (NS.WorldRules && NS.WorldRules.normSetting) p.rules.setting = NS.WorldRules.normSetting(p.rules.setting);
    // 世界観ルール：通貨・単位・暦と時刻・文明の水準・設定メモ
    const num = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0);
    const cur = obj(p.rules.currency);
    p.rules.currency = {
      units: arr(cur.units).filter((u) => u && typeof u === 'object').slice(0, 20).map((u) => ({ name: str(u.name), value: num(u.value), reading: str(u.reading), note: str(u.note) })),
      yen: num(cur.yen),
      prices: arr(cur.prices).filter((x) => x && typeof x === 'object').slice(0, 100).map((x) => ({ item: str(x.item), price: str(x.price) })),
      note: str(cur.note),
    };
    const un = obj(p.rules.units);
    p.rules.units = {
      list: arr(un.list).filter((u) => u && typeof u === 'object').slice(0, 30)
        .map((u) => ({ kind: ['length', 'weight', 'volume'].includes(u.kind) ? u.kind : 'length', name: str(u.name), amount: num(u.amount) })),
      note: str(un.note),
    };
    const cl = obj(p.rules.calendar);
    p.rules.calendar = {
      era: str(cl.era), yearNote: str(cl.yearNote),
      months: arr(cl.months).slice(0, 24).map((x) => str(x)), weekdays: arr(cl.weekdays).slice(0, 14).map((x) => str(x)),
      noWeek: cl.noWeek === true, noClock: cl.noClock === true, timeNote: str(cl.timeNote),
    };
    const tc = obj(p.rules.tech);
    p.rules.tech = {
      preset: str(tc.preset), cats: arr(tc.cats).map((x) => str(x)).filter((x) => /^[a-z]{2,20}$/.test(x)),
      loanwords: tc.loanwords === true, allow: str(tc.allow), extra: str(tc.extra),
    };
    const bb = obj(p.rules.bible);
    p.rules.bible = {};
    Object.keys(bb).forEach((k) => { if (/^[a-z]{2,20}$/.test(k)) p.rules.bible[k] = str(bb[k]); });
    p.rules.narrator = ['auto', 'first', 'third', 'multi', 'omniscient'].includes(p.rules.narrator) ? p.rules.narrator : 'auto';
    p.timeline = arr(p.timeline).filter((t) => t && typeof t === 'object');
    p.timeline.forEach((t) => {
      t.when = str(t.when); t.title = str(t.title); t.desc = str(t.desc);
      // 出来事の場所（設定資料の「場所」の id）
      if (t.place != null && !okId(t.place)) delete t.place;
      // 「物語の今」（年齢の基準）。印があるときだけ残す
      if (t.now === true) t.now = true; else delete t.now;
      // 段（世界ごと）と、「同じ時期」の印
      if (t.row != null && !okId(t.row)) delete t.row;
      if (t.sync != null && !okId(t.sync)) delete t.sync;
      // 種類（「重要」など。丸の色と形）
      if (t.kind != null && !okId(t.kind)) delete t.kind;
    });
    // 出来事の種類の一覧（js/timeline.js）。無ければ、はじめから用意してある種類を使う
    if (Array.isArray(p.timelineKinds)) p.timelineKinds = NS.Timeline.cleanKinds(p.timelineKinds, okId, () => UI.uid('tk')); else delete p.timelineKinds;
    // 年表の段（js/timeline.js）。timelineRows が空なら、段に分けていない。timelineRowsOld … 分けるのをやめたときの段（また分けるときに使う）
    ['timelineRows', 'timelineRowsOld'].forEach((key) => {
      const seen = new Set();
      p[key] = arr(p[key]).filter((r) => r && typeof r === 'object').map((r) => {
        const id = okId(r.id) && !seen.has(r.id) ? r.id : UI.uid('tr');
        seen.add(id);
        const row = { id, name: str(r.name) };
        if (typeof r.tone === 'string' && /^[a-z]{1,16}$/.test(r.tone)) row.tone = r.tone; // 色
        if (typeof r.mark === 'string' && /^[a-z]{0,16}$/.test(r.mark)) row.mark = r.mark; // 印（'' … 付けない）
        if (r.pace && NS.Timeline.paceOf(r)) row.pace = { base: r.pace.base, baseUnit: r.pace.baseUnit, own: r.pace.own, ownUnit: r.pace.ownUnit }; // 時間の進み方（無ければ、ほかの段と同じ）
        const cal = NS.Timeline.calOf(r); if (cal) row.cal = cal; // その世界の月日（無ければ、おまかせ）
        return row;
      });
    });
    // 段に分けていない年表の、月日（js/timeline.js の calOf。無ければ、おまかせ）
    const tcal = NS.Timeline.calOf({ cal: p.timelineCal }); if (tcal) p.timelineCal = tcal; else delete p.timelineCal;
    p.ideas = arr(p.ideas).filter((i) => i && typeof i === 'object');
    p.ideas.forEach((i) => {
      if (!okId(i.id)) i.id = UI.uid('i');
      i.body = str(i.body);
      i.kind = str(i.kind) || 'アイデア';
      i.tags = arr(i.tags).map((t) => str(t)).filter(Boolean);
      i.color = color(i.color);
      if (i.word != null) i.word = str(i.word);
      if (i.reading != null) i.reading = str(i.reading);
      if (i.by != null) i.by = str(i.by).slice(0, 60); // 技名：使う人
    });
    if (p.free != null) p.free = normFree(p.free);
    p.plot = obj(p.plot);
    p.plot.columns = arr(p.plot.columns).filter((c) => c && typeof c === 'object' && okId(c.id));
    p.plot.columns.forEach((c) => { c.title = str(c.title); });
    if (!p.plot.columns.length) p.plot.columns = ['起', '承', '転', '結'].map((t) => ({ id: UI.uid('col'), title: t }));
    p.plot.cards = arr(p.plot.cards).filter((c) => c && typeof c === 'object');
    p.plot.cards.forEach((c) => { c.title = str(c.title); c.body = str(c.body); c.color = color(c.color); if (!['idea', 'draft', 'done'].includes(c.status)) delete c.status; });
    // 地図の「自分の素材」（作者が読み込んだ画像。PNG・JPEG・WebP の data URL だけ、1つ1.2MB・60個まで）
    p.mapImages = arr(p.mapImages).filter((x) => x && typeof x === 'object' && okId(x.id) && typeof x.src === 'string' && x.src.length <= 1200000 && ART_RE.test(x.src)).slice(0, 60).map((x) => {
      const sz = (v) => (Number.isFinite(+v) && +v > 0 ? Math.min(4000, Math.round(+v)) : 1);
      return { id: x.id, name: str(x.name).slice(0, 40) || '素材', src: x.src, w: sz(x.w), h: sz(x.h), clear: !!x.clear, flat: !!x.flat };
    });
    // 造語の文字・魔法陣（設定資料の「文字・魔法陣」）。線の点の数・文字の長さ・数の上限をそろえる
    if (NS.Sigil) {
      p.glyphs = NS.Sigil.normGlyphs(p.glyphs, UI.uid);
      p.circles = NS.Sigil.normCircles(p.circles, UI.uid);
    } else {
      p.glyphs = arr(p.glyphs);
      p.circles = arr(p.circles);
    }
    p.maps = arr(p.maps).filter((m) => m && typeof m === 'object' && okId(m.id));
    if (p.crossOk != null) p.crossOk = arr(p.crossOk).filter((x) => typeof x === 'string').slice(-5000); // 「食い違い」の画面で、自分で確かめた設定の印（js/cross.js の confirm）
    if (p.crossAi != null) p.crossAi = arr(p.crossAi).filter((x) => x && typeof x === 'object' && str(x.k) && ['x', 'o', 'q'].includes(x.v)).map((x) => ({ k: str(x.k), v: x.v, c: str(x.c), t: str(x.t), w: str(x.w), h: str(x.h) })).slice(-3000); // 同じ画面で、AI に見てもらった答え（js/cross.js の askTake）
    p.maps.forEach((m) => {
      m.name = str(m.name) || '地図';
      // 貼った地図の画像（js/mapphoto.js）。形が違うもの・大きすぎるものは外す
      if (m.photo != null) {
        const ph = NS.MapPhoto && NS.MapPhoto.norm ? NS.MapPhoto.norm(m.photo) : null;
        if (ph) m.photo = ph; else delete m.photo;
      }
      arr(m.areas).forEach((a) => {
        if (!a || typeof a !== 'object') return;
        a.color = color(a.color) || '#8c3b5e';
        // 生き物のすみか：設定資料の生物の id だけを残す
        if (a.creature != null && !(typeof a.creature === 'string' && okId(a.creature))) delete a.creature;
      });
      // あった時期（時代の切り替え）：文字だけ、40字まで
      ['stamps', 'areas', 'labels', 'lines'].forEach((k) => arr(m[k]).forEach((o) => {
        if (!o || typeof o !== 'object') return;
        ['from', 'until'].forEach((f) => { if (o[f] == null) return; const v = typeof o[f] === 'string' ? o[f].trim().slice(0, 40) : ''; if (v) o[f] = v; else delete o[f]; });
      }));
      if (m.style && typeof m.style === 'object' && m.style.era != null) {
        const v = typeof m.style.era === 'string' ? m.style.era.trim().slice(0, 40) : '';
        if (v) m.style.era = v; else delete m.style.era;
      }
    });
    p.log = obj(p.log);
    // 作品の採点の記録（面白さ・奇抜さ・売れるか。古い順に30件まで）と、AI の最後の採点（js/scoring.js でそろえる）
    const ten = (v) => (v !== null && v !== '' && Number.isFinite(+v) ? Math.round(Math.max(0, Math.min(10, +v)) * 10) / 10 : null);
    p.scoreLog = arr(p.scoreLog).filter((x) => x && typeof x === 'object').map((x) => ({
      at: Number.isFinite(+x.at) ? +x.at : 0,
      kind: x.kind === 'ai' ? 'ai' : 'quick',
      scope: x.scope === 'chapter' ? 'chapter' : 'all',
      chapter: str(x.chapter).slice(0, 80),
      chars: Number.isFinite(+x.chars) ? Math.max(0, Math.round(+x.chars)) : 0,
      fun: ten(x.fun), novelty: ten(x.novelty), market: ten(x.market),
    })).filter((x) => x.at > 0 && x.fun != null && x.novelty != null && x.market != null).slice(-30);
    const ai = p.scoreAi != null && NS.Scoring && NS.Scoring.sanitizeAi ? NS.Scoring.sanitizeAi(p.scoreAi) : null;
    if (ai) p.scoreAi = ai; else delete p.scoreAi;
    p.goal = obj(p.goal);
    p.goal.daily = Number.isFinite(+p.goal.daily) && p.goal.daily !== null && p.goal.daily !== '' ? Math.max(0, +p.goal.daily) : 2000;
    p.goal.total = Number.isFinite(+p.goal.total) && p.goal.total !== null && p.goal.total !== '' ? Math.max(0, +p.goal.total) : 100000;
    // 締め切り（YYYY-MM-DD）
    if (!(typeof p.goal.deadline === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(p.goal.deadline))) delete p.goal.deadline;
    // 新人賞に合わせて直したあらすじと、AI を使ったときの説明（js/views/prize-dialog.js）。鍵は「賞の名前」か「賞の名前/話の id」
    if (p.prizes != null) {
      const from = obj(p.prizes);
      const to = {};
      Object.keys(from).slice(0, 300).forEach((k) => {
        if (!/^[a-z][a-z0-9-]{0,29}(\/[A-Za-z0-9_-]{1,80})?$/.test(k)) return;
        const v = obj(from[k]);
        const one = {};
        if (str(v.syn).trim()) one.syn = str(v.syn).slice(0, 20000);
        if (str(v.ai).trim()) one.ai = str(v.ai).slice(0, 4000);
        if (one.syn || one.ai) to[k] = one;
      });
      if (Object.keys(to).length) p.prizes = to; else delete p.prizes;
    }
    return p;
  }

  // 話ごとの文字数を覚えておく（本文が変わった話だけ数え直す。保存のたびに全話を解析しないように）
  const charCache = new Map();
  function totalChars(p) {
    let n = 0;
    p.chapters.forEach((c) => {
      const b = c.body || '';
      const hit = charCache.get(c.id);
      if (hit && hit.body === b) { n += hit.n; return; }
      const k = NS.Text.countChars ? NS.Text.countChars(b) : NS.Text.stats(b).charsNoSpace;
      charCache.set(c.id, { body: b, n: k });
      n += k;
    });
    if (charCache.size > 2000) charCache.clear();
    return n;
  }

  async function listProjects() {
    const list = (await get('projects')) || [];
    return list.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }

  async function loadProject(id) {
    const p = await get('project:' + id);
    return p ? normalize(p) : null;
  }

  /** その作品の中身が、この端末にもうないか（読むとブラウザが「戻らない」と言う・名前も残っていない）。いまだけ読めないときや、暗号が解けないだけのときは false */
  async function isGone(id) {
    const key = 'project:' + id;
    try { return (await get(key)) === undefined && !(await care.keys()).includes(key); } catch (e) {
      if (e && e.code === 'LOCKED') throw e;
      return trouble(e) === 'lost';
    }
  }
  /** 中身がもうない作品を、一覧から外す（画面で確かめてもらってから呼ぶ）。読める作品・いまだけ読めない作品なら、何もせず false */
  async function dropGone(id) {
    if (!(await isGone(id))) return false;
    await del('project:' + id);
    await care.amend('projects', (list) => list.filter((x) => x.id !== id));
    await dropProofs(id);
    return true;
  }

  /** 作品の一覧に出す1行 */
  const metaOf = (p) => ({ id: p.id, title: p.title, updatedAt: p.updatedAt, chars: totalChars(p), chapters: p.chapters.length, goal: (p.goal && p.goal.total) || 0, deadline: (p.goal && p.goal.deadline) || '' });

  async function saveProject(p) {
    p.updatedAt = Date.now();
    await set('project:' + p.id, JSON.parse(JSON.stringify(p)));
    const meta = metaOf(p);
    await care.amend('projects', (list) => {
      const i = list.findIndex((x) => x.id === meta.id);
      if (i >= 0) list[i] = meta; else list.push(meta);
      return list;
    });
  }

  /** 作品を消す（ごみ箱へ移す。30日たつと自動で消える） */
  async function deleteProject(id) {
    const data = await get('project:' + id);
    const meta = ((await get('projects')) || []).find((x) => x && x.id === id);
    if (data) {
      await set('trash:' + id, data);
      const row = { id, title: (meta && meta.title) || data.title || '無題', chars: (meta && meta.chars) || 0, deletedAt: Date.now() };
      await care.amend('trashProjects', (list) => list.filter((x) => x.id !== id).concat([row]));
    }
    await del('project:' + id);
    await care.amend('projects', (list) => list.filter((x) => x.id !== id));
  }

  /** ごみ箱の作品（古いものはここで消す） */
  async function listTrash() {
    const tl = (await get('trashProjects')) || [];
    const limit = Date.now() - TRASH_DAYS * 86400000;
    const keep = [];
    const old = new Set();
    for (const t of tl) {
      if (!t || typeof t !== 'object' || !okId(t.id)) continue;
      if ((+t.deletedAt || 0) < limit) { await del('trash:' + t.id); await dropProofs(t.id); old.add(t.id); } else keep.push(t);
    }
    if (keep.length !== tl.length) await care.amend('trashProjects', (list) => list.filter((t) => okId(t.id) && !old.has(t.id)));
    return keep.slice().sort((a, b) => b.deletedAt - a.deletedAt);
  }

  async function restoreProject(id) {
    const data = await get('trash:' + id);
    if (!data) throw new Error('ごみ箱に見つかりません');
    const p = normalize(data);
    const list = (await get('projects')) || [];
    if (list.some((x) => x.id === p.id) && !(await isGone(p.id))) { p.id = UI.uid('p'); p.title += '（復元）'; }
    await saveProject(p);
    await purgeProject(id);
    return p;
  }

  /**
   * その作品の「書いた日の証拠」（js/dateproof.js。その時の本文も入っている）を消す。
   * 作品がまだあるとき（ごみ箱から戻したときも、ここを通る）は、何もしない
   */
  async function dropProofs(id) {
    const keys = await rawKeys();
    if (keys.includes('project:' + id) || keys.includes('trash:' + id)) return;
    for (const k of keys) if (k === 'dateproof:' + id || (typeof k === 'string' && k.startsWith(`dateproofText:${id}:`))) await del(k);
  }

  async function purgeProject(id) {
    await del('trash:' + id);
    await dropProofs(id);
    await care.amend('trashProjects', (list) => list.filter((x) => x.id !== id));
  }

  /**
   * 保存してある作品を、整えずにすべて読む（起動に失敗したときの書き出し用。js/app.js の「起動の安全網」）。
   * 作品の一覧（projects）ではなく保存の名前から探すので、一覧が壊れていても拾える。ロック中は code='LOCKED'。
   * 読めなかった作品の数は missed
   */
  async function rawProjects() {
    const keys = (await rawKeys()).filter((k) => typeof k === 'string' && k.indexOf('project:') === 0).sort();
    const out = [];
    out.missed = 0;
    for (const k of keys) {
      try {
        const v = await get(k);
        if (v && typeof v === 'object' && !Array.isArray(v)) out.push(v); else out.missed++;
      } catch (e) {
        if (e && e.code === 'LOCKED') throw e;
        console.warn(e);
        out.missed++;
      }
    }
    return out;
  }

  /** 作品をまるごと取り込む。同じ作品がこの端末にあれば、別の作品として足す（その作品の中身がもう読めないときは、元の場所に戻す） */
  async function importProject(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('作品データの形式が正しくありません');
    const p = normalize(sanitize(data));
    const list = (await get('projects')) || [];
    if (list.some((x) => x.id === p.id) && !(await isGone(p.id))) {
      p.id = UI.uid('p');
      p.title = p.title + '（読み込み）';
    }
    await saveProject(p);
    return p;
  }

  NS.Store = {
    init, get, set, del, vault, get mode() { return mode; }, get persisted() { return persisted; },
    newProject, newChapter, normalize, sanitize, listProjects, loadProject, saveProject, deleteProject, importProject, totalChars, rawProjects,
    listTrash, restoreProject, purgeProject, TRASH_DAYS, metaOf, care, trouble, isGone, dropGone,
  };
})(window.Tsuzuri = window.Tsuzuri || {});
