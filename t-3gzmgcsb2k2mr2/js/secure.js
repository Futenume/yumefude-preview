if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — パスワードで守る（AI の APIキー・バックアップの暗号化）
 * ブラウザに入っている Web Crypto API だけを使う（暗号の計算そのものは自分で書かない）。
 *  ・パスワード → 鍵：PBKDF2-HMAC-SHA256 を60万回（OWASP「Password Storage Cheat Sheet」の推奨値）。
 *    塩（salt）は暗号化のたびに16バイトの乱数なので、同じパスワードでも毎回ちがう鍵になる
 *  ・暗号化：AES-GCM（256ビット）。IV（12バイト）も暗号化のたびに新しい乱数（同じ鍵で使い回さない：NIST SP 800-38D）
 *  ・AES-GCM は改ざんも見破る。パスワードが違うときや、ファイルが書き換えられたときは、開けずに失敗する
 *  ・何の暗号文か（APIキー／バックアップ）と、暗号の設定を「追加データ（AAD）」に入れて、取り違えや書き換えを防ぐ
 *  ・パスワードは8文字以上（15文字より短いときは「当てられやすい」と知らせる）・よく使われるもの（同梱の一覧）は断る・
 *    文字の種類は問わない・貼り付けてよい・表示して確かめられる（OWASP ASVS 5.0 の 6.2.1・6.2.4・6.2.5・6.2.7、NIST SP 800-63B-4「Passwords」）。
 *    全角で打った英数字は半角とみなす（日本語入力のオン・オフで開けなくならないように）
 * パスワードはどこにも保存しない。忘れると、暗号化したものは誰にも（このアプリにも）開けない。
 * アプリのロックは「メールアドレス＋パスワード」のログインにもできる（サーバーはないので、この端末の中だけのログイン。
 *  メールアドレスはどこにも送らず、パスワードと一緒に鍵を作る材料にする。保存するのは、思い出すための一部だけ）
 */
(function (NS) {
  'use strict';
  /**
   * 数や名前が入る言葉を、画面の言葉に直す。
   * util.js を読み込まない所（単体テストなど）でも動くように、無いときは {n} を中身に置きかえるだけにする。
   */
  const tf = (s, v) => (NS.UI && NS.UI.tf ? NS.UI.tf(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && k in v ? String(v[k]) : m)));
  const FORMAT = 'tsuzuri-enc';
  const VERSION = 1;
  const ITER = 600000;
  const MIN_ITER = 100000;
  const MAX_ITER = 10000000; // ファイルに書かれた回数が極端だと、開くだけで固まるので断る
  // 最低8文字（本人の希望）。ただし15文字より短いときは「当てられやすい」と知らせて、長くするようすすめる
  // （OWASP ASVS 5.0 の 6.2.1「8文字以上。15文字以上を強くすすめる」。夢筆には2つ目の確認がないので、15文字を目安にする）
  const MIN_LEN = 8;
  const GOOD_LEN = 15;
  const MAX_LEN = 256;
  const MAX_PLAIN = 512 * 1024 * 1024; // 展開したあとの大きさの上限（壊れたファイルで固まらないように）
  const te = new TextEncoder();
  const td = new TextDecoder();
  const C = () => globalThis.crypto;

  function supported() {
    const c = C();
    return !!(c && c.subtle && typeof c.getRandomValues === 'function');
  }
  function random(n) { const a = new Uint8Array(n); C().getRandomValues(a); return a; }
  function b64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function unb64(s) {
    if (typeof s !== 'string' || !/^[A-Za-z0-9+/]*={0,2}$/.test(s)) throw err('BAD_FORMAT');
    const bin = atob(s);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  function err(code, msg) {
    const e = new Error(msg || ({
      WRONG_PASSWORD: 'パスワードが違うか、ファイルが壊れています',
      BAD_FORMAT: '暗号化されたデータの形式が正しくありません',
      UNSUPPORTED: 'このブラウザでは暗号化を使えません',
      TOO_BIG: 'データが大きすぎます',
      TAMPERED: '保存されたデータが壊れているか、書き換えられています',
      OTHER_VAULT: '別の鍵で暗号化されたデータです',
      LOGIN_CHANGED: 'ログインのしかたが変わりました（ほかのタブで変えたようです）。もう一度入れてください',
    }[code] || code));
    e.code = code;
    return e;
  }

  /** パスワードをそろえる：Unicode の NFC（NIST SP 800-63B-4）＋全角の英数字・記号・空白を半角に */
  function normPw(pw) {
    return String(pw == null ? '' : pw).normalize('NFC')
      .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
      .replace(/　/g, ' ');
  }

  // ───── ログインのメールアドレス（アプリのロック） ─────
  // サーバーがないので、メールアドレスは「この端末で夢筆を開く人の名前（ユーザー名）」として使う。どこへも送らない。
  //  ・パスワードと一緒に、鍵を作る材料にする（どちらかが違えば開かない。どちらが違うのかは言わない：
  //    OWASP Authentication Cheat Sheet「Authentication and Error Messages」の、まとめた言い方の失敗の知らせ）
  //  ・そのままの形では保存しない。忘れたときに思い出せるよう、一部だけ（t•••@g•••.com）をロックの情報に残す
  //  ・大文字・小文字、全角・半角、前後の空白の違いでは開けなくならないように、そろえてから使う
  const LOGIN_TAG = 'tsuzuri-login-v1';
  const EMAIL_MAX = 254;
  const EMAIL_RE = /^[^\s@\u0000-\u001f\u007f]{1,64}@(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]{0,61}[\p{L}\p{N}])?\.)+[\p{L}][\p{L}\p{N}-]{1,62}$/u;
  /** メールアドレスをそろえる：NFKC（全角を半角に）・空白や見えない文字を取る・小文字に */
  function normEmail(s) {
    return String(s == null ? '' : s).normalize('NFKC').replace(/[\s\u200B-\u200D\u2060\uFEFF]/g, '').toLowerCase();
  }
  /** メールアドレスの形を確かめる。{ ok, email（そろえた形）, msg } */
  function checkEmail(s) {
    const e = normEmail(s);
    if (!e) return { ok: false, msg: 'メールアドレスを入れてください' };
    if (e.length > EMAIL_MAX) return { ok: false, msg: 'メールアドレスが長すぎます' };
    if (!EMAIL_RE.test(e)) return { ok: false, msg: 'メールアドレスを最後まで入れてください（例：name@example.com）' };
    return { ok: true, email: e, msg: '' };
  }
  /** 思い出すための一部だけの形（taro@gmail.com → t•••@g•••.com） */
  function maskEmail(s) {
    const e = normEmail(s);
    const at = e.lastIndexOf('@');
    if (at < 1 || at === e.length - 1) return '';
    const domain = e.slice(at + 1);
    const dot = domain.lastIndexOf('.');
    const host = dot > 0 ? domain.slice(0, dot) : domain;
    return [...e.slice(0, at)][0] + '•••@' + [...host][0] + '•••' + (dot > 0 ? domain.slice(dot) : '');
  }
  /** メールアドレスとパスワードから、鍵を作る材料の文字を作る（メールアドレスには NUL が入らないので、区切りがずれない） */
  function loginSecret(email, pw) { return LOGIN_TAG + '\u0000' + normEmail(email) + '\u0000' + String(pw == null ? '' : pw); }

  // よく使われるパスワード・このアプリにちなむ語（数字や記号を足しただけのものも断る）
  const COMMON = new Set(['password', 'passwd', 'pass', 'passw', 'pw', 'qwerty', 'qwertyuiop', 'asdf', 'asdfghjkl', 'zxcvbnm', 'iloveyou', 'letmein', 'welcome', 'admin', 'administrator',
    'root', 'user', 'login', 'monkey', 'dragon', 'sunshine', 'princess', 'football', 'baseball', 'soccer', 'superman', 'batman', 'pokemon', 'master', 'shadow', 'secret',
    'changeme', 'test', 'guest', 'abc', 'abcd', 'abcdef', 'abcabc', 'tsuzuri', 'yumefude', 'muhitsu', 'anthropic', 'claude', 'apikey', 'api', 'key', 'backup', 'novel', 'shousetsu', 'shosetsu',
    'syousetsu', 'nihon', 'japan', 'tokyo', 'sakura', 'doraemon', 'naruto', 'pikachu']);
  const SEQS = ['01234567890', '09876543210', 'abcdefghijklmnopqrstuvwxyza', 'zyxwvutsrqponmlkjihgfedcbaz', 'qwertyuiop', 'poiuytrewq', 'asdfghjkl', 'lkjhgfdsa', 'zxcvbnm', 'mnbvcxz',
    '1qaz2wsx3edc4rfv5tgb6yhn7ujm8ik9ol0p', 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん'];
  function sequential(s) {
    const ch = [...s];
    if (ch.length < 4) return false;
    let adj = 0;
    for (let i = 1; i < ch.length; i++) {
      const pair = ch[i - 1] + ch[i];
      if (pair[0] === pair[1] || SEQS.some((q) => q.includes(pair))) adj++;
    }
    return adj >= (ch.length - 1) * 0.8;
  }

  // 同梱の「よく使われるパスワード」の一覧（js/vendor/common-passwords.js。8文字以上の上位1万個と、短い語1000個）。
  // 決まりに合う（8文字以上の）よく使われるもの上位3000個以上と照らす（OWASP ASVS 5.0 の 6.2.4）。初めて使うときに一度だけ Set にする
  let listed = null;
  function commonList() {
    if (!listed || !listed.ready) { // 一覧がまだ無いうちは覚えない（あとで読み込まれたら、そのとき作る）
      const src = NS.CommonPasswords;
      const split = (s) => (typeof s === 'string' && s ? s.split('\n') : []);
      listed = { long: new Set(split(src && src.long)), short: new Set(split(src && src.short)), ready: !!src };
    }
    return listed;
  }
  const EDGE = /^[\d!-/:-@[-`{-~]+|[\d!-/:-@[-`{-~]+$/g; // 前後に足した数字や記号
  const LEET = { '@': 'a', '4': 'a', '3': 'e', '!': 'i', '0': 'o', '5': 's', '$': 's', '7': 't' };
  const unleet = (s, one) => s.replace(/[@43!05$71]/g, (c) => (c === '1' ? one : LEET[c]));
  /** よく使われるパスワードか。前後に数字や記号を足しただけのもの（dragon2024）や、文字を置き換えただけのもの（p@ssw0rd）も含める */
  function isListed(low) {
    const L = commonList();
    const has = (s) => !!s && (L.long.has(s) || L.short.has(s) || COMMON.has(s));
    const flat = low.replace(/\s/g, '');
    const forms = new Set([low, flat]);
    [flat, flat.replace(EDGE, '')].forEach((s) => { forms.add(s); forms.add(unleet(s, 'i')); forms.add(unleet(s, 'l')); });
    for (const f of forms) {
      if (has(f) || has(f.replace(EDGE, ''))) return true;
    }
    return false;
  }

  /**
   * パスワードを確かめる。{ ok, msg, weak }。opts.secret はパスワードにしてはいけない文字列（APIキーそのもの）、opts.user はログインのメールアドレス
   * 文字の種類（大文字・記号を入れる など）は求めない。長さと、よくあるものでないかだけを見る（OWASP ASVS 5.0 の 6.2.5、NIST SP 800-63B-4）
   * weak：使えるが GOOD_LEN（15文字）より短い（画面では「当てられやすい」と知らせて、長くするようすすめる）
   */
  function checkPassword(pw, opts) {
    opts = opts || {};
    const p = normPw(pw);
    const n = [...p].length;
    if (!n) return { ok: false, msg: `${MIN_LEN}文字以上のパスワードを決めてください` };
    if (n < MIN_LEN) return { ok: false, msg: `あと${MIN_LEN - n}文字（${MIN_LEN}文字以上にしてください）` };
    if (n > MAX_LEN) return { ok: false, msg: `${MAX_LEN}文字までにしてください` };
    const low = p.toLowerCase();
    if (new Set([...low.replace(/\s/g, '')]).size < 5) return { ok: false, msg: '同じ文字のくり返しが多すぎます' };
    const core = low.replace(/[\s!-/:-@[-`{-~]/g, '');
    if (sequential(core)) return { ok: false, msg: '1234… や abcd…、キーボードの並びのような、規則的な並びは使えません' };
    const word = low.replace(/[\d\s!-/:-@[-`{-~]/g, '');
    if (!word || COMMON.has(word) || [...COMMON].some((w) => w.length >= 4 && word.replace(new RegExp(w, 'g'), '') === '') || isListed(low)) {
      return { ok: false, msg: 'よく使われるパスワードに近いので使えません（数字や記号を足しただけのものも）' };
    }
    if (opts.secret && opts.secret.length >= 8 && (p.includes(opts.secret) || opts.secret.includes(p))) return { ok: false, msg: 'APIキーそのものはパスワードにできません' };
    // ログインのメールアドレス（ユーザー名）を、そのまま・一部だけ入れたものは断る（OWASP ASVS 5.0 の 6.2.11「その場にちなむ語」の考え方）
    if (opts.user) {
      const e = normEmail(opts.user);
      const local = e.split('@')[0];
      const flat = low.replace(/\s/g, '');
      if ((e && flat.includes(e)) || ([...local].length >= 4 && flat.includes(local))) return { ok: false, msg: 'メールアドレス（またはその一部）は、パスワードにできません' };
    }
    if (n < GOOD_LEN) return { ok: true, weak: true, msg: `使えます。ただ、${GOOD_LEN}文字より短いと当てられやすくなります（長いほど安全です。ことばを4つ以上つなげた文がおすすめ）` };
    return { ok: true, msg: n < 20 ? '使えます（長いほど安全です。ことばを4つ以上つなげた文がおすすめ）' : '十分な長さです' };
  }

  async function deriveKey(pw, salt, iter) {
    const base = await C().subtle.importKey('raw', te.encode(normPw(pw)), 'PBKDF2', false, ['deriveKey']);
    return C().subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  /** パスワードから鍵を作っておく（自動バックアップのように、同じパスワードで何度も暗号化するとき）。鍵は取り出せない形で作る */
  async function makeKey(pw, iter) {
    if (!supported()) throw err('UNSUPPORTED');
    const salt = random(16);
    const it = iter || ITER;
    return { key: await deriveKey(pw, salt, it), salt: b64(salt), iter: it };
  }

  function aad(purpose, zip, iter, salt) { return te.encode([FORMAT, VERSION, purpose, zip || '-', iter, salt].join('|')); }

  async function pump(stream, limit) {
    const reader = stream.getReader();
    const parts = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > limit) { reader.cancel().catch(() => {}); throw err('TOO_BIG'); }
      parts.push(value);
    }
    const out = new Uint8Array(n);
    let o = 0;
    parts.forEach((p) => { out.set(p, o); o += p.length; });
    return out;
  }
  const canZip = () => typeof CompressionStream === 'function' && typeof DecompressionStream === 'function' && typeof Blob === 'function';
  const gzip = (u8) => pump(new Blob([u8]).stream().pipeThrough(new CompressionStream('gzip')), Infinity);
  const gunzip = (u8) => pump(new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip')), MAX_PLAIN);

  /**
   * 文字列を暗号化して、JSON にできる入れ物を返す。
   * pwOrKey はパスワード（文字列）か、makeKey() の結果。purpose は 'apikey' や 'backup'（開くときに同じものを渡す）
   */
  async function seal(text, pwOrKey, purpose, opts) {
    if (!supported()) throw err('UNSUPPORTED');
    opts = opts || {};
    const k = typeof pwOrKey === 'string' ? await makeKey(pwOrKey, opts.iter) : pwOrKey;
    let data = te.encode(String(text));
    const zip = opts.zip !== false && data.length > 1024 && canZip() ? 'gzip' : '';
    if (zip) data = await gzip(data);
    const iv = random(12);
    const ct = new Uint8Array(await C().subtle.encrypt({ name: 'AES-GCM', iv, additionalData: aad(purpose, zip, k.iter, k.salt), tagLength: 128 }, k.key, data));
    return {
      format: FORMAT, v: VERSION, purpose,
      kdf: { name: 'PBKDF2', hash: 'SHA-256', iter: k.iter, salt: k.salt },
      cipher: { name: 'AES-GCM', iv: b64(iv) },
      zip, data: b64(ct),
    };
  }

  function isSealed(o) { return !!o && typeof o === 'object' && o.format === FORMAT && typeof o.data === 'string'; }

  function checkBox(o, purpose) {
    if (!isSealed(o)) throw err('BAD_FORMAT');
    if (o.v !== VERSION) throw err('BAD_FORMAT', 'このアプリより新しい形式で暗号化されています。夢筆を新しくしてから開いてください');
    if (purpose && o.purpose !== purpose) throw err('BAD_FORMAT');
    const kdf = o.kdf || {};
    const it = kdf.iter;
    if (kdf.name !== 'PBKDF2' || kdf.hash !== 'SHA-256' || !Number.isInteger(it) || it < MIN_ITER || it > MAX_ITER) throw err('BAD_FORMAT');
    if (!o.cipher || o.cipher.name !== 'AES-GCM') throw err('BAD_FORMAT');
    if (o.zip && o.zip !== 'gzip') throw err('BAD_FORMAT');
    const salt = unb64(kdf.salt);
    const iv = unb64(o.cipher.iv);
    if (salt.length < 16 || salt.length > 64 || iv.length !== 12) throw err('BAD_FORMAT');
    return { salt, iv, iter: it };
  }

  /** 入れ物の salt に合った鍵を、パスワードから作る（同じファイルを何度も開くとき用） */
  async function keyFor(o, pw) {
    const { salt, iter } = checkBox(o);
    return { key: await deriveKey(pw, salt, iter), salt: o.kdf.salt, iter };
  }

  /** 暗号化された入れ物を開いて、元の文字列を返す。パスワードが違えば code='WRONG_PASSWORD' のエラー */
  async function open(o, pwOrKey, purpose) {
    if (!supported()) throw err('UNSUPPORTED');
    const { salt, iv, iter } = checkBox(o, purpose);
    const key = typeof pwOrKey === 'string' ? await deriveKey(pwOrKey, salt, iter) : pwOrKey.key;
    let plain;
    try {
      plain = new Uint8Array(await C().subtle.decrypt({ name: 'AES-GCM', iv, additionalData: aad(o.purpose, o.zip, iter, o.kdf.salt), tagLength: 128 }, key, unb64(o.data)));
    } catch (e) {
      throw err('WRONG_PASSWORD');
    }
    if (o.zip === 'gzip') {
      if (!canZip()) throw err('UNSUPPORTED', 'このブラウザでは、このファイルを開けません（新しいブラウザで開いてください）');
      plain = await gunzip(plain);
    }
    return td.decode(plain);
  }

  // ───── 作品データの暗号化（アプリのロック） ─────
  // 鍵を2段にする（OWASP Cryptographic Storage Cheat Sheet「Key Storage」：データを暗号化する鍵（DEK）と、その鍵を暗号化する鍵（KEK）を分ける）
  //  ・DEK：32バイトの乱数から作る AES-GCM（256ビット）の鍵。作品の暗号化に使う。取り出せない形（extractable: false）で、このタブのメモリにだけ置く
  //  ・KEK：パスワードから PBKDF2-HMAC-SHA256（60万回・16バイトの塩）で作る鍵。DEK の元の乱数を AES-GCM で暗号化して、それだけを保存する
  //  パスワードを変えるときは、DEK を包み直すだけ（作品を暗号化し直さない。作業の途中で止まっても、作品を壊さない）。
  //  作品は1件ずつ、毎回ちがう12バイトの乱数の IV で暗号化する（NIST SP 800-38D 8.2.2。同じ鍵で 2^32 回までという上限には、ふつうの使い方では届かない）。
  //  保存の名前（project:… など）を AAD に入れて、ほかの件と入れ替えられたり、書き換えられたりしたら開かない
  const VAULT = 'tsuzuri-vault';
  const DEK_LEN = 32;
  const vaultAad = (id, what) => te.encode([VAULT, VERSION, id, what].join('|'));
  const importDek = (raw) => C().subtle.importKey('raw', raw, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);

  /** ロックの情報（保存してある包んだ鍵）の形を確かめる */
  function checkVault(meta) {
    if (!meta || typeof meta !== 'object' || meta.format !== VAULT || typeof meta.id !== 'string' || !/^[A-Za-z0-9+/]{8,64}$/.test(meta.id)) throw err('BAD_FORMAT', 'ロックの情報が壊れています');
    if (meta.v !== VERSION) throw err('BAD_FORMAT', 'このアプリより新しい形式でロックされています。夢筆を新しくしてから開いてください');
    const kdf = meta.kdf || {};
    const it = kdf.iter;
    if (kdf.name !== 'PBKDF2' || kdf.hash !== 'SHA-256' || !Number.isInteger(it) || it < MIN_ITER || it > MAX_ITER) throw err('BAD_FORMAT', 'ロックの情報が壊れています');
    const w = meta.wrap || {};
    if (w.name !== 'AES-GCM') throw err('BAD_FORMAT', 'ロックの情報が壊れています');
    const salt = unb64(kdf.salt);
    const iv = unb64(w.iv);
    const data = unb64(w.data);
    if (salt.length < 16 || salt.length > 64 || iv.length !== 12 || data.length !== DEK_LEN + 16) throw err('BAD_FORMAT', 'ロックの情報が壊れています');
    // ログインのしかた（なし＝パスワードだけ・'email'＝メールアドレスとパスワード）
    const lg = meta.login;
    if (lg != null) {
      if (typeof lg !== 'object' || typeof lg.type !== 'string') throw err('BAD_FORMAT', 'ロックの情報が壊れています');
      if (lg.type !== 'email') throw err('BAD_FORMAT', 'このアプリより新しい形式でロックされています。夢筆を新しくしてから開いてください');
      if (typeof lg.hint !== 'string' || lg.hint.length > 120) throw err('BAD_FORMAT', 'ロックの情報が壊れています');
    }
    return { salt, iv, data, iter: it, login: lg || null };
  }
  /** ログインのしかた（新しく作るとき）：{ email, password } ならメールアドレスのログイン、文字ならパスワードだけ */
  const loginOf = (cred) => (cred && typeof cred === 'object' && cred.email != null ? { type: 'email', hint: maskEmail(cred.email) } : null);
  /**
   * 入れたものから、鍵を作る材料の文字を作る。cred：パスワードの文字、または { email, password }。
   * ロックのしかたと合わないとき（ほかのタブでメールアドレスのログインにした など）は code='LOGIN_CHANGED'
   */
  function credSecret(login, cred) {
    const withEmail = !!cred && typeof cred === 'object' && cred.email != null;
    if (!!login !== withEmail) throw err('LOGIN_CHANGED');
    if (login) return loginSecret(cred.email, cred.password);
    return typeof cred === 'string' ? cred : String((cred && cred.password) || '');
  }
  async function wrapDek(raw, cred, id) {
    const login = loginOf(cred);
    const salt = random(16);
    const s = b64(salt);
    const kek = await deriveKey(credSecret(login, cred), salt, ITER);
    const iv = random(12);
    const ct = new Uint8Array(await C().subtle.encrypt({ name: 'AES-GCM', iv, additionalData: vaultAad(id, 'dek|' + ITER + '|' + s), tagLength: 128 }, kek, raw));
    const meta = { format: VAULT, v: VERSION, id, kdf: { name: 'PBKDF2', hash: 'SHA-256', iter: ITER, salt: s }, wrap: { name: 'AES-GCM', iv: b64(iv), data: b64(ct) }, at: Date.now() };
    if (login) meta.login = login;
    return meta;
  }
  async function unwrapDek(meta, cred) {
    const { salt, iv, data, iter, login } = checkVault(meta);
    const kek = await deriveKey(credSecret(login, cred), salt, iter);
    try {
      return new Uint8Array(await C().subtle.decrypt({ name: 'AES-GCM', iv, additionalData: vaultAad(meta.id, 'dek|' + iter + '|' + meta.kdf.salt), tagLength: 128 }, kek, data));
    } catch (e) {
      // メールアドレスとパスワードのどちらが違うのかは言わない（どちらでも同じ計算をしてから、同じ知らせを出す）
      throw err('WRONG_PASSWORD', login ? 'メールアドレスかパスワードが違います' : 'パスワードが違います');
    }
  }
  // cred（入れたもの）は、パスワードの文字か、{ email, password }（メールアドレスのログイン）
  const vault = {
    /** 新しく作る：{ meta（保存する。パスワードがないと開けない）, dek（メモリにだけ置く鍵） }。cred が { email, password } なら、メールアドレスのログイン */
    async create(cred) {
      if (!supported()) throw err('UNSUPPORTED');
      const raw = random(DEK_LEN);
      try {
        const meta = await wrapDek(raw, cred, b64(random(12)));
        return { meta, dek: await importDek(raw) };
      } finally { raw.fill(0); }
    },
    /** パスワード（メールアドレスのログインなら、メールアドレスとパスワード）で開けて、鍵（DEK）を返す。違えば code='WRONG_PASSWORD' */
    async open(meta, cred) {
      if (!supported()) throw err('UNSUPPORTED');
      const raw = await unwrapDek(meta, cred);
      try { return await importDek(raw); } finally { raw.fill(0); }
    },
    /**
     * パスワード（とメールアドレス）を変える（鍵はそのまま、新しいもので包み直す）。新しい meta を返す。
     * newCred を { email, password } にすると、パスワードだけのロックを、メールアドレスのログインに変えられる
     */
    async rewrap(meta, oldCred, newCred) {
      const raw = await unwrapDek(meta, oldCred);
      try { return await wrapDek(raw, newCred, meta.id); } finally { raw.fill(0); }
    },
    check: checkVault,
    /** ログインのしかた：{ type: 'email', hint } か null（パスワードだけ） */
    loginOf(meta) { const l = meta && meta.login; return l && typeof l === 'object' && l.type === 'email' ? { type: 'email', hint: typeof l.hint === 'string' ? l.hint : '' } : null; },
    /** 1件を暗号化する。name：保存の名前（AAD に入れる）。asText：localStorage に置くときは文字（base64）で */
    async seal(dek, id, name, json, asText) {
      const iv = random(12);
      const ct = new Uint8Array(await C().subtle.encrypt({ name: 'AES-GCM', iv, additionalData: vaultAad(id, 'rec|' + name), tagLength: 128 }, dek, te.encode(json)));
      return { $vault: id, iv: asText ? b64(iv) : iv, d: asText ? b64(ct) : ct };
    },
    isSealed(rec) { return !!rec && typeof rec === 'object' && typeof rec.$vault === 'string' && rec.iv != null && rec.d != null; },
    /** 1件を開いて、元の JSON の文字列を返す。書き換えられていたら code='TAMPERED' */
    async unseal(dek, id, name, rec) {
      if (rec.$vault !== id) throw err('OTHER_VAULT');
      const iv = typeof rec.iv === 'string' ? unb64(rec.iv) : new Uint8Array(rec.iv);
      const d = typeof rec.d === 'string' ? unb64(rec.d) : new Uint8Array(rec.d);
      if (iv.length !== 12 || d.length < 16) throw err('TAMPERED');
      let plain;
      try {
        plain = await C().subtle.decrypt({ name: 'AES-GCM', iv, additionalData: vaultAad(id, 'rec|' + name), tagLength: 128 }, dek, d);
      } catch (e) {
        throw err('TAMPERED');
      }
      return td.decode(plain);
    },
  };

  // ───── 打ち間違いが続いたときの待ち時間 ─────
  // NIST SP 800-63B-4「Rate Limiting (Throttling)」：続けて間違えられる回数を抑える。5回目の間違いから待ち時間を入れ、だんだん長くする。
  // 回数はこの端末に残すので、開き直しても待ち時間は消えない（画面から当て推量を続けられないように）。
  // 保存されたデータそのものを持ち出された場合は、PBKDF2 の回数と長いパスワードで守る
  const FAIL_WAIT_S = [0, 0, 0, 0, 30, 60, 120, 300, 900];
  function throttle(name) {
    const key = 'tsuzuri.fails.' + name;
    const read = () => {
      try {
        const v = JSON.parse(localStorage.getItem(key) || 'null');
        return v && Number.isInteger(v.n) && v.n > 0 && Number.isFinite(v.at) ? v : { n: 0, at: 0 };
      } catch (e) { return { n: 0, at: 0 }; }
    };
    return {
      /** あと何ミリ秒待つか（0 なら今すぐ入れられる） */
      wait() {
        const v = read();
        if (!v.n) return 0;
        const ms = FAIL_WAIT_S[Math.min(v.n, FAIL_WAIT_S.length) - 1] * 1000;
        // 端末の時計を戻されても、待ち時間がそれ以上に長くはならないように
        return Math.max(0, Math.min(ms, v.at + ms - Date.now()));
      },
      fail() { const v = read(); try { localStorage.setItem(key, JSON.stringify({ n: v.n + 1, at: Date.now() })); } catch (e) { /* 数えられなくても続ける */ } },
      clear() { try { localStorage.removeItem(key); } catch (e) { /* 何もしない */ } },
      get count() { return read().n; },
    };
  }
  function fmtWait(ms) {
    const s = Math.ceil(ms / 1000);
    return s < 60 ? tf('{n}秒', { n: s }) : tf('{n}分', { n: Math.ceil(s / 60) });
  }

  // ───── パスワードを忘れたときの「復元コード」 ─────
  /*
   * 中身22文字＋確かめの2文字＝24文字。使う字は、読み間違えやすいもの（I・L・O・U）を外した32種（Crockford 版の Base32 と同じ考え方）。
   * 中身22文字＝110ビットあるので、総当たりでは当てられない（パスワードのように、短くはできない）。
   * 打ち間違いは、確かめの2文字（コードそのものから作る）で、鍵を開けにいく前に気づける。
   * 大文字・小文字と区切りの「-」は、どちらでもよい。l→1・o→0 のような、よくある読み間違いも直して受け取る。
   */
  // 32種（I・L・O・U を外した Crockford の Base32）。0〜255 を 32 で割った余りは、どの字も同じ出やすさになる
  const CODE_ALPHA = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  const CODE_LEN = 22; // 中身22文字（110ビット）＋確かめ2文字＝24文字（4文字ずつ6組）
  const CODE_GROUP = 4;
  /** 新しい復元コードを作る（XXXX-XXXX-… の形で返す） */
  async function makeRecoveryCode() {
    const buf = random(CODE_LEN);
    let body = '';
    for (let i = 0; i < CODE_LEN; i++) body += CODE_ALPHA[buf[i] % 32];
    buf.fill(0);
    return groupCode(body + (await codeCheck(body)));
  }
  /** 4文字ずつに区切る（読み上げ・書き写しのため） */
  function groupCode(s) {
    const t = String(s || '').replace(/[^A-Z0-9]/gi, '').toUpperCase();
    const parts = [];
    for (let i = 0; i < t.length; i += CODE_GROUP) parts.push(t.slice(i, i + CODE_GROUP));
    return parts.join('-');
  }
  /** 入れてもらったコードを、比べられる形にそろえる（区切り・空白を取り、読み間違えやすい字を直す） */
  function normCode(raw) {
    return String(raw == null ? '' : raw).toUpperCase().replace(/[^A-Z0-9]/g, '')
      .replace(/[IL]/g, '1').replace(/O/g, '0').replace(/U/g, 'V');
  }
  // 確かめの2文字（コードの中身から作る。打ち間違いに気づくためのもので、秘密ではない）
  async function codeCheck(body) {
    const h = new Uint8Array(await C().subtle.digest('SHA-256', te.encode('yumefude-recovery|' + body)));
    return CODE_ALPHA[h[0] % 32] + CODE_ALPHA[h[1] % 32];
  }
  /** 形が合っているかを確かめる。{ ok, code, msg }（code は、鍵を開けるのに使う形） */
  async function checkRecoveryCode(raw) {
    const t = normCode(raw);
    if (!t) return { ok: false, msg: '復元コードを入れてください' };
    if (t.length < CODE_LEN + 2) return { ok: false, msg: '復元コードが短いようです（' + (CODE_LEN + 2) + '文字あります）。最後まで入れてください' };
    if (t.length > CODE_LEN + 2) return { ok: false, msg: '復元コードが長いようです（' + (CODE_LEN + 2) + '文字あります）。余分な字がないか見てください' };
    // 読み間違いを直したあとの字が、使っている字の中にあるか
    const body = t.slice(0, CODE_LEN);
    const tail = t.slice(CODE_LEN);
    if (!/^[A-Z0-9]+$/.test(t)) return { ok: false, msg: '使えない字が入っています' };
    if ((await codeCheck(body)) !== tail) return { ok: false, msg: '復元コードが違うようです（打ち間違いがないか、見てください）' };
    return { ok: true, code: 'rc1:' + body };
  }

  // ───── AI の APIキーの形を確かめる ─────
  /**
   * 貼り付けたキーを確かめる。{ ok, key, msg, warn }
   * ・前後の空白や見えない文字は取る（コピーで混ざりやすい）
   * ・管理用のキー（sk-ant-admin…）は、組織のメンバーやキーを操作できてしまうので、ブラウザには入れさせない
   * ・ログイン用・サブスクリプション用の情報（sk-ant-sid… / sk-ant-oat…）も断る
   */
  function checkApiKey(raw) {
    const key = String(raw == null ? '' : raw).replace(/[\s​-‍⁠﻿]/g, '');
    if (!key) return { ok: false, msg: 'APIキーを貼り付けてください' };
    if (/^sk-ant-admin/i.test(key)) return { ok: false, msg: '管理用のキー（Admin API key：sk-ant-admin…）は使えません。組織のメンバーやキーを操作できる強いキーなので、ブラウザには入れないでください。Console の「API keys」で作る、ふつうのキー（sk-ant-api…）を使ってください' };
    if (/^sk-ant-(sid|oat|ort)/i.test(key)) return { ok: false, msg: 'これはAPIキーではなく、ログインやサブスクリプション用の情報です。誰にも渡さず、入れないでください。Console の「API keys」で作るキー（sk-ant-api…）を使ってください' };
    if (!/^sk-ant-[A-Za-z0-9_-]+$/.test(key)) return { ok: false, msg: 'Anthropic のAPIキー（sk-ant-… で始まる英数字）ではないようです' };
    if (key.length < 40) return { ok: false, msg: 'キーが短すぎます（途中までしか貼り付けられていないかもしれません）' };
    if (key.length > 400) return { ok: false, msg: 'キーが長すぎます' };
    return { ok: true, key, warn: /^sk-ant-api\d+-/.test(key) ? '' : '見慣れない形のキーです。使えないときは、Console で作り直してください' };
  }
  /** 画面に出すときの形（先頭の種類と、末尾4文字だけ） */
  function maskKey(key) {
    const k = String(key || '');
    if (!k) return '';
    const m = /^(sk-ant-[a-z]+\d*-)/i.exec(k);
    return (m ? m[1] : k.slice(0, 7)) + '…' + k.slice(-4);
  }

  // ───── 画面：パスワードを決める・入れる ─────
  function ui() { return NS.UI; }
  function pwInput(autocomplete, label) {
    return ui().h('input', { class: 'input', type: 'password', autocomplete, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', 'aria-label': label, maxlength: 1024 });
  }
  function showToggle(inputs) {
    const { h } = ui();
    return h('label', { class: 'check small' },
      h('input', { type: 'checkbox', onchange: (e) => inputs.forEach((i) => { i.type = e.target.checked ? 'text' : 'password'; }) }), 'パスワードを表示する');
  }
  // パスワードを覚えるアプリ（ブラウザのパスワード管理など）が、何のパスワードかを区別できるように
  // 名前の初めの値（'綴り'）と、ほかのファイルから渡す「綴り（…）」は、前の名前のまま：保存したパスワードがそのまま候補に出るように（README「名前を「綴り」から「夢筆」に変えたこと」）
  function accountField(name) {
    return ui().h('input', { type: 'text', class: 'visually-hidden', autocomplete: 'username', value: name, readOnly: true, tabindex: '-1', 'aria-hidden': 'true' });
  }
  // メールアドレスの欄（ログインのユーザー名。MDN「autocomplete」：username はユーザー名・アカウント名。
  // type=email でスマートフォンは @ のあるキーボードになる。改行キーは「次へ」にして、パスワードの欄へ進む）
  function emailInput(value) {
    const el = ui().h('input', { class: 'input', type: 'email', autocomplete: 'username', inputmode: 'email', enterkeyhint: 'next', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', 'aria-label': 'メールアドレス', maxlength: 320 });
    if (value) el.value = value;
    return el;
  }
  /** メールアドレスの欄で改行キーを押したら、パスワードがまだ空なら、そちらへ進む（空のまま送らない） */
  function enterToNext(em, next) {
    em.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || next.value) return;
      e.preventDefault();
      next.focus();
    });
  }

  /**
   * 新しいパスワードを決めてもらう（確認のため2回入れる）。決めたパスワードを返す。やめたら null
   * opts: { title, message, account, okLabel, secret, warn, email, emailValue }
   *  ・email：メールアドレスの欄も同じ画面に出す（ログインを決めるとき）。そのときは { email, password } を返す
   */
  function askNewPassword(opts) {
    opts = opts || {};
    const { h, modal } = ui();
    return new Promise((resolve) => {
      let done = false;
      const em = opts.email ? emailInput(opts.emailValue) : null;
      const p1 = pwInput('new-password', '新しいパスワード');
      const p2 = pwInput('new-password', '新しいパスワード（確認）');
      if (em) enterToNext(em, p1);
      const hint = h('p', { class: 'small muted pw-hint', 'aria-live': 'polite' });
      const ok = h('button', { type: 'submit', class: 'btn btn-primary', disabled: true }, opts.okLabel || 'このパスワードにする');
      const update = () => {
        const ec = em ? checkEmail(em.value) : { ok: true };
        const r = checkPassword(p1.value, { secret: opts.secret, user: em && ec.ok ? ec.email : '' });
        let msg = r.msg;
        let good = r.ok;
        // 見た目：使える（pw-ok）／使えるが短い（pw-weak：15文字より短いときの注意）／それ以外（ふつうの文字）
        let tone = r.ok ? (r.weak ? 'weak' : 'ok') : '';
        if (!ec.ok) { msg = ec.msg; good = false; tone = ''; }
        else if (r.ok && p2.value && normPw(p1.value) !== normPw(p2.value)) { msg = '2つのパスワードが一致しません'; good = false; tone = ''; }
        else if (r.ok && !p2.value) { msg = r.msg + '。確認のため、もう一度入れてください'; good = false; }
        hint.textContent = msg;
        hint.classList.toggle('pw-ok', tone === 'ok');
        hint.classList.toggle('pw-weak', tone === 'weak');
        ok.disabled = !good;
      };
      p1.addEventListener('input', update);
      p2.addEventListener('input', update);
      if (em) em.addEventListener('input', update);
      update();
      const form = h('form', { class: 'stack pw-form', autocomplete: 'on', novalidate: !!em, onsubmit: (e) => {
        e.preventDefault();
        if (ok.disabled) return;
        done = true;
        resolve(em ? { email: normEmail(em.value), password: p1.value } : p1.value);
        close();
      } },
      // メールアドレスの欄があるときは、それがユーザー名（パスワードを覚えるアプリが、メールアドレスと組にして覚える）
      em ? null : accountField(opts.account || '綴り'),
      opts.message ? h('p', { class: 'small' }, opts.message) : null,
      em ? h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'メールアドレス'), em) : null,
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, `パスワード（${MIN_LEN}文字以上。${GOOD_LEN}文字以上がおすすめ）`), p1),
      h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'もう一度'), p2),
      showToggle([p1, p2]),
      hint,
      h('p', { class: 'small warn-text' }, opts.warn || 'パスワードはどこにも保存されません。忘れると、誰にも（このアプリにも）元に戻せません。パスワードを覚えるアプリなどに控えてください。'),
      h('div', { class: 'row pw-actions' }, h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => close() }, 'やめる'), ok));
      const close = modal({ title: opts.title || 'パスワードを決める', body: form, onClose: () => { if (!done) resolve(null); } });
    });
  }

  /**
   * パスワードを入れる欄（ダイアログの中にも、ロックの画面にも置ける）。
   * opts: { message, account, okLabel, verify, forgot: { label, text, button, onClick }, throttle, cancel, onForgot, email, emailValue }
   *  ・verify(pw) が値を返したら finish(その値)。例外なら、その文を出して入れ直してもらう
   *  ・throttle：打ち間違いを数える名前（'app' など）。続けて間違えたら、しばらく入れられないようにする
   *  ・email：メールアドレスの欄をパスワードの上に並べる（ログイン）。verify には { email, password } を渡す
   * 返す：{ form, input（最初に入れる欄）, password, email, say, showWait, destroy }
   */
  function passwordForm(opts, finish) {
    const { h } = ui();
    const th = opts.throttle ? throttle(opts.throttle) : null;
    const label = opts.okLabel || '開く';
    let busy = false;
    let waiting = false;
    let tick = 0;
    const em = opts.email ? emailInput(opts.emailValue) : null;
    const p = pwInput('current-password', 'パスワード');
    if (em) enterToNext(em, p);
    const msg = h('p', { class: 'small error-text', 'aria-live': 'assertive' });
    const ok = h('button', { type: 'submit', class: 'btn btn-primary' }, label);
    // 間違いが続いて待っている間は、ボタンを押せないようにして、残りの時間を出す
    let prefix = '';
    const showWait = () => {
      clearTimeout(tick);
      const ms = th ? th.wait() : 0;
      if (ms > 0) {
        waiting = true;
        ok.disabled = true;
        msg.textContent = tf('{p}続けて{c}回間違えたため、あと{w}待ってから入れてください。', { p: prefix, c: th.count, w: fmtWait(ms) });
        tick = setTimeout(showWait, Math.min(1000, ms));
        return true;
      }
      if (waiting) {
        waiting = false;
        prefix = '';
        msg.textContent = '';
        if (!busy) ok.disabled = false;
      }
      return false;
    };
    const forgot = opts.forgot ? h('details', { class: 'small pw-forgot' }, h('summary', null, opts.forgot.label || 'パスワードを忘れたとき'),
      h('p', null, opts.forgot.text || ''),
      opts.forgot.onClick ? h('button', { type: 'button', class: 'btn btn-sm btn-danger', onclick: async () => {
        if (await opts.forgot.onClick() && opts.onForgot) opts.onForgot();
      } }, opts.forgot.button || '消す') : null) : null;
    const form = h('form', { class: 'stack pw-form', novalidate: !!em, onsubmit: async (e) => {
      e.preventDefault();
      if (busy) return;
      if (em && !normEmail(em.value)) { msg.textContent = tf('メールアドレスを入れてください'); em.focus(); return; }
      if (!p.value) { if (em) p.focus(); return; }
      if (showWait()) return;
      busy = true;
      ok.disabled = true;
      ok.textContent = tf('確かめています…');
      msg.textContent = '';
      let r;
      try {
        r = await opts.verify(em ? { email: em.value, password: p.value } : p.value);
      } catch (er) {
        const wrong = !!er && er.code === 'WRONG_PASSWORD';
        if (wrong && th) th.fail();
        busy = false;
        ok.textContent = label;
        ok.disabled = false;
        msg.textContent = (er && er.message) || String(er);
        if (wrong) { prefix = msg.textContent + '。'; showWait(); }
        p.select();
        return;
      }
      if (th) th.clear();
      busy = false;
      ok.textContent = label;
      ok.disabled = false;
      destroy();
      finish(r);
    } },
    // メールアドレスの欄があるときは、それがユーザー名。欄はメールアドレス → パスワードの順に並べ、Tab 1回で移れる
    // （OWASP Authentication Cheat Sheet「Password Managers」：ふつうの form と type で、貼り付けとパスワード管理アプリを使えるように）
    em ? null : accountField(opts.account || '綴り'),
    opts.message ? h('p', { class: 'small' }, opts.message) : null,
    em ? h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'メールアドレス'), em) : null,
    h('label', { class: 'field' }, h('span', { class: 'field-label' }, 'パスワード'), p),
    showToggle([p]),
    msg,
    forgot,
    h('div', { class: 'row pw-actions' }, opts.cancel ? h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => opts.cancel() }, opts.cancelLabel || 'やめる') : null, ok));
    function destroy() { clearTimeout(tick); }
    showWait();
    return { form, input: em || p, password: p, email: em, say: (t) => { if (!waiting) msg.textContent = t || ''; }, showWait, destroy };
  }

  /**
   * 決めてあるパスワードを入れてもらう。verify(pw) が値を返したら、その値で終わる（例外なら、その文を出して入れ直してもらう）
   * opts: { title, message, account, okLabel, verify, forgot: { label, text, button, onClick }, throttle }。やめたら null
   */
  function askPassword(opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      let done = false;
      let close = () => {};
      const end = (r) => { done = true; resolve(r); close(); };
      const pf = passwordForm(Object.assign({}, opts, { cancel: () => close(), onForgot: () => end(null) }), end);
      close = ui().modal({ title: opts.title || 'パスワードを入れる', body: pf.form, onClose: () => { pf.destroy(); if (!done) resolve(null); } });
    });
  }

  NS.Secure = { supported, seal, open, isSealed, makeKey, keyFor, checkPassword, normPw, normEmail, checkEmail, maskEmail, checkApiKey, maskKey, askNewPassword, askPassword, passwordForm, vault, throttle, fmtWait, makeRecoveryCode, checkRecoveryCode, normCode, groupCode, MIN_LEN, GOOD_LEN, ITER, CODE_LEN };
})(globalThis.Tsuzuri = globalThis.Tsuzuri || {});
