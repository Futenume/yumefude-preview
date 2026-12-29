if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 起動のいちばん最初に動く小さなスクリプト（<head> で読み込む。ほかのファイルより先に動く）
 *  ・色の設定（ライト・ダーク・セピア）を、画面を描く前に当てる（読み込み画面も、その色で出る）
 *  ・読み込み画面（#boot）を出し入れする（NS.Boot）
 *
 * 読み込み画面の考え方
 *  ・ほかのアプリと同じく、開いた瞬間からアプリのアイコンを出し、用意ができたら消す
 *    （Android「Splash screens」：アイコンと背景色。用意ができるまで出しておき、消えるときに短い動き）
 *  ・すぐ開けるときは0.65秒ほどでさっと消す。時間がかかるときだけ、細い棒と「読み込んでいます…」を出す
 *    （NN/g「Progress Indicators」：1秒より短い待ちに進み具合は出さない。待つ間は動きで知らせる）
 *  ・動きを減らす設定（prefers-reduced-motion）のときは、棒を動かさず、文字で知らせる
 *  ・新しい版を取り込むときは、取り込んだファイルの数を棒の長さで見せる
 */
(function (NS) {
  'use strict';
  const root = document.documentElement;
  const now = () => (window.performance && performance.now ? performance.now() : Date.now());
  const MIN_SHOW = 650;      // 読み込み画面を出しておく最短の時間（ページを開いてから。さっと消えすぎて、ちらつかないように）
  const SLOW_AFTER = 1600;   // これより長くかかるときは、「読み込んでいます…」を文字でも出す
  const GIVE_UP = 12000;     // 何かの不具合で用意ができないときも、ここで読み込み画面を消す（画面に閉じ込めない）

  // ───── 色の設定を、最初の描画の前に当てる ─────
  // 上の帯・下の列の色（css の --surface）。スマートフォンの状態表示やボタンの帯が、アプリの帯と同じ色になる
  const THEME_BG = { light: '#fffdf8', sepia: '#f6eedc', dark: '#1f1d1b' };
  function readTheme() {
    try {
      const s = JSON.parse(localStorage.getItem('tsuzuri.settings') || 'null');
      if (s && Object.prototype.hasOwnProperty.call(THEME_BG, s.theme)) return s.theme;
    } catch (e) { /* 読めないときは、端末の設定に合わせる */ }
    return 'auto';
  }
  /** 上の帯（スマートフォンの状態表示・アプリの枠）の色を、画面の色に合わせる */
  function themeColor(theme) {
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    metas.forEach((m) => {
      if (!m.dataset.media) m.dataset.media = m.getAttribute('media') || '';
      if (!m.dataset.auto) m.dataset.auto = m.getAttribute('content') || '';
      if (theme === 'auto') {
        // 端末の設定（明るい・暗い）に合わせる：書いてある media に戻す
        if (m.dataset.media) m.setAttribute('media', m.dataset.media); else m.removeAttribute('media');
        m.setAttribute('content', m.dataset.auto);
      } else {
        m.removeAttribute('media');
        m.setAttribute('content', THEME_BG[theme]);
      }
    });
  }
  function applyTheme(theme) {
    if (theme === 'auto' || !THEME_BG[theme]) root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    themeColor(THEME_BG[theme] ? theme : 'auto');
  }
  applyTheme(readTheme());

  // ───── 読み込み画面 ─────
  let el = null;        // #boot（いったん消したあとも、更新のときにもう一度使う）
  let finished = false;
  let finishing = null;
  let holds = 0;
  let slowTimer = 0;

  const get = () => el || (el = document.getElementById('boot'));
  function part(cls) { const b = get(); return b ? b.querySelector('.' + cls) : null; }
  function setInert(on) {
    const app = document.getElementById('app');
    if (app) { if (on) app.setAttribute('inert', ''); else app.removeAttribute('inert'); }
  }

  /** 下のアプリを触れるようにする。「メンテナンス中」の画面（js/maintenance.js）が下に出ているときは、その画面が閉じるときに任せる */
  const release = () => { if (!document.querySelector('.mt-screen')) setInert(false); };

  const Boot = {
    /** ページを開いた時刻（performance.now() の基準。ページを開いた時刻からの ms なので 0） */
    t0: 0,
    get visible() { const b = get(); return !!(b && b.isConnected && !b.classList.contains('boot-out')); },
    /** 文字で知らせる（読み上げにも伝わる）。text を空にすると文字を隠す */
    status(text) {
      const b = get();
      if (!b) return;
      const msg = part('boot-msg');
      if (msg && text) msg.textContent = text;
      b.classList.toggle('boot-show-msg', !!text);
    },
    /** 進み具合（done / total）。total を 0 にすると、ふつうの「待っています」の動きに戻す */
    progress(done, total) {
      const b = get();
      if (!b) return;
      const on = total > 0;
      b.classList.toggle('boot-determinate', on);
      const bar = part('boot-bar');
      if (on) {
        const p = Math.max(0, Math.min(1, done / total));
        b.style.setProperty('--boot-p', (p * 100).toFixed(1) + '%');
        if (bar) { bar.setAttribute('aria-valuenow', String(Math.round(p * 100))); }
      } else if (bar) bar.removeAttribute('aria-valuenow');
    },
    /** 小さなボタン（「今は更新しない」など）。label を空にすると消す */
    action(label, onClick) {
      const box = part('boot-actions');
      if (!box) return;
      while (box.firstChild) box.removeChild(box.firstChild);
      if (!label) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'boot-action';
      b.textContent = label;
      b.addEventListener('click', () => { b.disabled = true; onClick(); });
      box.appendChild(b);
    },
    /** 消さずに待ってほしい間（新しい版を取り込んでいる間など）。戻り値を呼ぶと解く */
    hold() {
      holds++;
      let done = false;
      return () => { if (!done) { done = true; holds = Math.max(0, holds - 1); } };
    },
    /** もう一度出す（使っている途中で、新しい版に入れ替えるとき） */
    show(text) {
      const b = get();
      if (!b) return;
      clearTimeout(slowTimer);
      finished = false;
      finishing = null;
      b.classList.remove('boot-out');
      b.classList.add('boot-again');
      b.setAttribute('aria-busy', 'true');
      if (!b.isConnected) document.body.appendChild(b);
      setInert(true);
      this.progress(0, 0);
      this.action('');
      this.status(text || '');
    },
    /**
     * 用意ができたので消す。開いてから MIN_SHOW 経つまでは待ち、そのあと短く薄れて消える。
     * immediate を true にすると、待たずにすぐ消す（ほかのサイトの中で開かれたときなど）
     */
    finish(immediate) {
      if (finished) return finishing || Promise.resolve();
      finished = true;
      clearTimeout(slowTimer);
      const b = get();
      finishing = new Promise((resolve) => {
        if (!b || !b.isConnected) { release(); resolve(); return; }
        const wait = immediate ? 0 : Math.max(0, MIN_SHOW - (now() - Boot.t0));
        setTimeout(() => {
          b.classList.add('boot-out');
          b.setAttribute('aria-busy', 'false');
          release();
          let gone = false;
          const remove = () => {
            if (gone) return;
            gone = true;
            if (b.classList.contains('boot-out')) b.remove();
            resolve();
          };
          b.addEventListener('transitionend', (e) => { if (e.target === b) remove(); });
          setTimeout(remove, 420);
        }, wait);
      });
      return finishing;
    },
    applyTheme,
  };

  // 開いてから時間がかかるとき：文字でも知らせる（スクリプトを読み込んでいる途中でも出せるよう、すぐにタイマーを始める）。
  // 不具合で用意ができないときも、いずれ消す（読み込み画面に閉じ込めない）
  slowTimer = setTimeout(() => {
    const b = get();
    if (!finished && b && !b.classList.contains('boot-show-msg')) Boot.status('読み込んでいます…');
  }, SLOW_AFTER);
  const giveUp = () => {
    if (finished) return;
    if (holds > 0) { setTimeout(giveUp, 1000); return; }
    Boot.finish(true);
  };
  setTimeout(giveUp, GIVE_UP);
  // 読み込み画面の下のアプリには、消えるまで触れない・読み上げないようにする
  const arm = () => { if (!finished) setInert(true); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arm, { once: true });
  else arm();

  NS.Boot = Boot;
})(window.Tsuzuri = window.Tsuzuri || {});
