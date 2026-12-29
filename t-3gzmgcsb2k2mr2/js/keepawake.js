if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 書く画面では、画面を暗くしない（スマホ・タブレットなど）
 *
 * スマホは、触らないまま 30 秒ほどたつと画面が暗くなり、消えます（端末の設定による）。
 * 書く手を止めて考えている間に画面が消えないよう、書く画面を開いている間は、
 * Screen Wake Lock（https://github.com/w3c/screen-wake-lock）で画面をつけておく。
 * ・電池を使いすぎないよう、最後に触れて（打って）から idleMs たったら手放し、ふだんどおり暗くなるようにする
 *   （仕様の例も、決まった時間のあとに setTimeout で手放している）
 * ・ページが裏に回ると、端末が自動で手放す（仕様の「Handling document loss of visibility」）。
 *   表に戻ったとき、まだ時間内なら取り直す。裏にある間は request() が断られる（InvalidStateError）ので、取りにいかない
 * ・電池の節約中などで断られても（NotAllowedError）、ふだんどおり暗くなるだけ。エラーは出さない
 * ・設定（表示・入力）の「書く画面では、画面を暗くしない」で切れる（App.settings.keepAwake）
 */
(function (NS) {
  'use strict';

  // 書く画面で「触れた・打った」と数える操作（ダイアログの中の操作も数える）
  const ACTIVITY = ['pointerdown', 'keydown', 'input', 'wheel'];
  const OPT = { capture: true, passive: true };

  const K = {
    idleMs: 5 * 60 * 1000, // 最後に触れてから、これだけたったら手放す（テストでは短くする）
    retryMs: 10 * 1000,    // 断られたら、これだけは取りにいかない（打つたびに聞き直さない）
    on: false,             // 書く画面を開いている
    until: 0,              // この時刻までは、画面をつけておく
    sentinel: null,        // いま持っている WakeLockSentinel
  };
  let pending = false; // request() の返事を待っている
  let deniedAt = -Infinity; // 最後に断られた時刻
  let timer = 0;

  K.supported = () => !!(navigator.wakeLock && typeof navigator.wakeLock.request === 'function');
  K.enabled = () => !(NS.App && NS.App.settings && NS.App.settings.keepAwake === false);
  K.held = () => !!K.sentinel;
  const locked = () => document.documentElement.classList.contains('is-locked');

  /** いま画面をつけておきたいか */
  function wanted() {
    return K.on && K.enabled() && K.supported() && Date.now() < K.until
      && document.visibilityState === 'visible' && !locked();
  }

  async function acquire() {
    if (K.sentinel || pending || !wanted() || Date.now() - deniedAt < K.retryMs) return;
    pending = true;
    let s = null;
    try { s = await navigator.wakeLock.request('screen'); } catch (e) { deniedAt = Date.now(); /* 断られた：ふだんどおり暗くなるだけ */ }
    pending = false;
    if (!s) return;
    if (!wanted()) { s.release().catch(() => {}); return; } // 待っている間に、書く画面を離れた など
    K.sentinel = s;
    // 端末が手放したとき（裏に回った など）。表に戻ったら onVisible で取り直す
    s.addEventListener('release', () => { if (K.sentinel === s) K.sentinel = null; });
  }

  /** 手放す（画面は、端末の設定どおりに暗くなる） */
  function release() {
    clearTimeout(timer);
    timer = 0;
    const s = K.sentinel;
    K.sentinel = null;
    if (s) s.release().catch(() => {});
  }

  function tick() {
    timer = 0;
    const left = K.until - Date.now();
    if (K.on && left > 0) { timer = setTimeout(tick, left); return; }
    release();
  }

  /** 触れた・打った：ここから idleMs の間は、画面をつけておく */
  function poke() {
    if (!K.on || !K.enabled() || !K.supported()) return;
    if (locked()) { release(); return; }
    K.until = Date.now() + K.idleMs;
    // 打つたびにタイマーを作り直さない（時間が来たら残りを見て、まだなら待ち直す）
    if (!timer) timer = setTimeout(tick, K.idleMs);
    acquire();
  }
  K.poke = poke;

  function onVisible() {
    if (document.visibilityState === 'visible') acquire();
  }

  /** 書く画面を開いた */
  K.start = function () {
    if (K.on) return;
    K.on = true;
    ACTIVITY.forEach((t) => document.addEventListener(t, poke, OPT));
    document.addEventListener('visibilitychange', onVisible);
    poke(); // 開いた操作も「触れた」と数える
  };

  /** 書く画面を離れた */
  K.stop = function () {
    if (!K.on) return;
    K.on = false;
    K.until = 0;
    ACTIVITY.forEach((t) => document.removeEventListener(t, poke, OPT));
    document.removeEventListener('visibilitychange', onVisible);
    release();
  };

  /** 今すぐ手放す（アプリのロックをかけるとき など） */
  K.release = function () {
    K.until = 0;
    release();
  };

  /** 設定を変えたとき（入れ直したら、すぐに取りにいく） */
  K.refresh = function () {
    deniedAt = -Infinity;
    if (K.enabled()) poke(); else K.release();
  };

  NS.KeepAwake = K;
})(window.Tsuzuri = window.Tsuzuri || {});
