if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 指紋・顔・画面ロックの番号で開ける仕組み（パスキー）。画面にはふれない。js/lock.js が呼ぶ
 *
 * ＜何をしているか＞
 * 指紋や顔そのものは、端末の中から出ません。夢筆が受け取るのは、その端末だけが作れる「32バイトの鍵のもと」です。
 * これを作品の鍵（DEK）の包み紙に使うので、指紋で開けるようにしても、作品の守りは暗号のままです
 * （「指紋が合ったら開く」という見た目だけの鍵ではありません。保存されたデータを持ち出されても、この端末の認証器がないと開けません）。
 *
 * ＜読んだ資料＞（W3C「Web Authentication: An API for accessing Public Key Credentials Level 3」の原文。
 *  w3.org は、この作業の環境からは開けなかったので、同じ内容の原稿を GitHub（w3c/webauthn の index.bs）から読んだ）
 *  - 「Pseudo-random function extension (prf)」：
 *      入れるもの  extensions: { prf: { eval: { first } } }（first は、どんな長さでもよい。登録のときも、開けるときも同じ形）
 *      返るもの    getClientExtensionResults().prf = { enabled, results: { first } }（first はちょうど32バイト）
 *      ・「enabled」は、その認証器でこの仕組みが使えるかどうか。登録のときに results が返るかは、認証器しだい
 *      ・PRF は「その資格情報（パスキー）に結び付いた関数」で、同じ入れものからは、いつも同じ32バイトが返る
 *      ・「Authenticator extension outputs MUST NOT contain cleartext PRF outputs」：
 *        返り値は暗号化されていて、ブラウザだけが開ける。サーバーへ送られる形には、そのままでは入らない
 *      ・使い道として、資料にもこう書いてある：「PRF outputs could be used as symmetric keys to encrypt user data」
 *  - 「Availability of client capabilities - getClientCapabilities()」：
 *      「extension:prf」が true なら、ブラウザはこの仕組みに対応している。
 *      ただし資料にはこうも書いてある：true でも、そのときに使う認証器が対応しているとは限らない
 *      → だから、登録のあとに必ず enabled を確かめる
 *  - 「isUserVerifyingPlatformAuthenticatorAvailable()」：この端末に、指紋・顔・画面ロックで確かめられる仕組みがあるか
 *  - 「Relying Party Identifier」：rp.id を書かないと、いま開いているアドレスのドメインになる。
 *      夢筆はサーバーがないので、書かずに、そのままにする
 *
 * ＜大事なこと＞
 *  ・端末をなくす・初期化する・パスキーを消すと、この道では開けなくなる。だからパスワードは必ず残す（js/lock.js）
 *  ・ここでは、名前やメールアドレスを認証器に渡さない（パスキーの一覧に出るのは「夢筆」だけ）
 */
(function (NS) {
  'use strict';

  const CRED = () => (typeof navigator !== 'undefined' ? navigator.credentials : null);
  const PKC = () => (typeof window !== 'undefined' ? window.PublicKeyCredential : null);
  const te = new TextEncoder();

  function b64(buf) {
    const a = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < a.length; i++) s += String.fromCharCode(a[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64(str) {
    const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
    const a = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
    return a;
  }
  function random(n) {
    const a = new Uint8Array(n);
    (window.crypto || window.msCrypto).getRandomValues(a);
    return a;
  }
  function err(code, msg) { const e = new Error(msg); e.code = code; return e; }

  /** この仕組みを使えるブラウザか（アドレスが https か localhost でないと、ブラウザが断る） */
  function supported() {
    return !!(PKC() && CRED() && typeof CRED().create === 'function' && typeof window.isSecureContext === 'boolean' && window.isSecureContext);
  }

  /**
   * この端末で使えるかを調べる（画面に出すため。登録はしない）。
   * { ok, platform, prf, why }
   *   platform：指紋・顔・画面ロックで確かめられる仕組みがあるか（null＝分からない）
   *   prf：鍵のもとを作れるブラウザか（null＝分からない。古いブラウザは getClientCapabilities がない）
   */
  async function ready() {
    if (!supported()) return { ok: false, platform: false, prf: false, why: 'このブラウザでは使えません（または、安全なつなぎ方で開いていません）。' };
    let platform = null;
    let prf = null;
    try {
      if (typeof PKC().isUserVerifyingPlatformAuthenticatorAvailable === 'function') {
        platform = await PKC().isUserVerifyingPlatformAuthenticatorAvailable();
      }
    } catch (e) { platform = null; }
    try {
      if (typeof PKC().getClientCapabilities === 'function') {
        const caps = await PKC().getClientCapabilities();
        if (caps && typeof caps['extension:prf'] === 'boolean') prf = caps['extension:prf'];
      }
    } catch (e) { prf = null; }
    const why = platform === false
      ? 'この端末には、指紋・顔・画面ロックで確かめる仕組みが見つかりませんでした。端末の設定で、画面ロック（指紋・顔・暗証番号など）を決めると使えることがあります。'
      : prf === false
        ? 'このブラウザでは、指紋で作品の鍵を守る仕組み（PRF）を使えません。'
        : '';
    return { ok: platform !== false && prf !== false, platform, prf, why };
  }

  // 人に見せる言葉に直す（ブラウザの英語のままでは分からないため）
  function niceError(e) {
    const name = e && e.name ? e.name : '';
    if (name === 'NotAllowedError') return err('CANCELLED', '指紋や顔の確認が取り消されました（または時間切れになりました）。もう一度お試しください。');
    if (name === 'InvalidStateError') return err('ALREADY', 'この端末には、もう夢筆のパスキーが登録されています。');
    if (name === 'NotSupportedError') return err('NO_PRF', 'この端末（またはブラウザ）では、指紋・顔で開く仕組みを使えません。');
    if (name === 'SecurityError') return err('SECURITY', 'このアドレスでは、指紋・顔で開く仕組みを使えません。');
    if (name === 'AbortError') return err('CANCELLED', '途中でやめました。');
    if (e && e.code) return e;
    return err('FAILED', '指紋・顔の確認ができませんでした：' + (e && e.message ? e.message : e));
  }

  /** prf の返り値から、32バイトの鍵のもとを取り出す（なければ null） */
  function prfOut(cred) {
    let ext = null;
    try { ext = cred.getClientExtensionResults(); } catch (e) { return { enabled: null, secret: null }; }
    const p = ext && ext.prf;
    const res = p && p.results;
    const first = res && res.first;
    return {
      enabled: p && typeof p.enabled === 'boolean' ? p.enabled : null,
      secret: first ? new Uint8Array(first instanceof ArrayBuffer ? first : first.buffer ? first.buffer : first) : null,
    };
  }

  /**
   * 指紋・顔を登録して、鍵のもとを受け取る。
   * 返り値 { id, salt, secret }：id と salt は保存してよい（これだけでは開けられない）。secret は、その場で使って捨てる
   * 使えないときは throw（code：NO_PRF・CANCELLED・ALREADY・SECURITY・FAILED）
   */
  async function create() {
    if (!supported()) throw err('UNSUPPORTED', 'このブラウザでは、指紋・顔で開く仕組みを使えません。');
    const salt = random(32);
    let cred;
    try {
      cred = await CRED().create({
        publicKey: {
          challenge: random(32),
          // サーバーがないので、rp.id は書かない（いま開いているアドレスのドメインになる）
          rp: { name: '夢筆' },
          // 名前やメールアドレスは渡さない（端末のパスキーの一覧に、個人のことを残さないため）
          user: { id: random(16), name: 'yumefude', displayName: '夢筆' },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
          timeout: 120000,
          attestation: 'none',
          extensions: { prf: { eval: { first: salt } } },
        },
      });
    } catch (e) { throw niceError(e); }
    if (!cred) throw err('CANCELLED', '指紋や顔の確認が取り消されました。');
    const id = b64(cred.rawId);
    const out = prfOut(cred);
    if (out.enabled === false) {
      // 登録はできたが、鍵のもとを作れない認証器だった（見た目だけの鍵にはしない）
      throw err('NO_PRF', 'この端末の保存先では、指紋で作品の鍵を守る仕組み（PRF）を使えませんでした。端末のパスキーの一覧から、いま作られた「夢筆」を消してください。別の保存先（Google パスワード マネージャーなど）を選ぶと、使えることがあります。');
    }
    // 登録のときに鍵のもとが返らない認証器もある（資料に明記）。そのときは、もう一度だけ確かめて受け取る
    let secret = out.secret;
    if (!secret) secret = await evaluate(id, salt);
    if (!secret || secret.length !== 32) throw err('NO_PRF', 'この端末では、指紋で作品の鍵を守る仕組み（PRF）を使えませんでした。');
    return { id, salt: b64(salt), secret };
  }

  /**
   * 登録ずみの指紋・顔で、同じ鍵のもと（32バイト）を受け取る。salt は登録のときに保存したもの。
   * signal を渡すと、待っている途中でやめられる（ロックの画面で、パスワードを打ち始めたとき）
   */
  async function evaluate(id, salt, signal) {
    if (!supported()) throw err('UNSUPPORTED', 'このブラウザでは、指紋・顔で開く仕組みを使えません。');
    const s = typeof salt === 'string' ? unb64(salt) : salt;
    let cred;
    try {
      cred = await CRED().get({
        signal: signal || undefined,
        publicKey: {
          challenge: random(32),
          allowCredentials: [{ type: 'public-key', id: unb64(id) }],
          userVerification: 'required',
          timeout: 120000,
          extensions: { prf: { eval: { first: s } } },
        },
      });
    } catch (e) { throw niceError(e); }
    if (!cred) throw err('CANCELLED', '指紋や顔の確認が取り消されました。');
    const out = prfOut(cred);
    if (!out.secret || out.secret.length !== 32) {
      throw err('NO_PRF', '指紋は確かめられましたが、作品の鍵を開けるもとを受け取れませんでした。パスワードで開いてください。');
    }
    return out.secret;
  }

  /** 鍵のもと（32バイト）を、パスワードと同じ入れ物で使える文字にする（js/secure.js は文字を受け取るため） */
  function asText(secret) { return 'pk1:' + b64(secret); }

  /** 登録ずみの指紋・顔から、そのまま入れ物の文字を作る */
  async function secretText(id, salt, signal) {
    const s = await evaluate(id, salt, signal);
    try { return asText(s); } finally { s.fill(0); }
  }

  NS.Passkey = { supported, ready, create, evaluate, secretText, asText, b64, unb64, _te: te };
})(window.Tsuzuri = window.Tsuzuri || {});
