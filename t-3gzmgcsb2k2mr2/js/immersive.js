if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 全画面（ゲームのアプリのように、スマホの下のボタンや上のバーを隠す）
 *
 * ・スマホ・タブレットで、ホーム画面に入れたアプリとして開いたときは、最初に画面に触れたときに全画面 API
 *   （Element.requestFullscreen({ navigationUI: 'hide' })）で全画面にする。全画面 API は、タップなどの操作の中でしか呼べない
 *   （WHATWG「Fullscreen API Standard」）。戻る操作などで全画面が解けたら、次に触れたときにまた全画面にする。
 * ・ブラウザで開いたとき（ほかのアプリの中のブラウザも）は、自分からは全画面にしない。ブラウザのバー（戻る・閉じるなど）が
 *   隠れて、元のアプリへ戻りにくくなるため。設定の「全画面」を「いつも」にすると、ブラウザでも、触れたときに全画面にする。
 *   全画面 API の全画面では、Chrome は下のボタン・上のバーを BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE で隠す
 *   （Chromium の FullscreenHtmlApiHandlerCompat.java）。端からスワイプすると、ゲームと同じく「画面の上に重なり、
 *   いくらか透け、少しすると自動で消える」出方になる（Android Developers「WindowInsetsController」）。
 * ・ホーム画面に入れたアプリ：manifest の display は standalone（ふつうのアプリの窓）にしてある。fullscreen にすると、
 *   Chrome は入れたアプリを、スワイプで出した帯を manifest の色で塗り、中身を押し上げて出したままにする没入モードで開く
 *   （WebappIntentDataProvider.java：isSticky は機能フラグ WebAppShortEdgesCutoutMode しだいで、chrome_feature_list.cc では
 *   既定で無効。ImmersiveModeController.java：BEHAVIOR_SHOW_BARS_BY_SWIPE）。しかも帯が出入りするたび（3 秒後）や
 *   アプリに戻るたびに、その設定をかけ直すので、全画面 API の出し方と取り合いになる。
 * ・前に入れたアプリ（manifest が fullscreen のまま）には、Chrome がアプリを新しくするまで全画面 API を重ねない
 *   （取り合いで、出した帯がすぐ消えることがあるため）。Chrome の全画面のまま使う。
 * ・iPhone は、Web のアプリから下のホームバーを隠す方法がない（WebKit に要望が出ているだけ）。iPad は全画面 API で全画面にできる。
 * ・パソコンでは勝手に全画面にしない（設定の「今すぐ全画面にする」か、執筆画面の集中モードで）。
 */
(function (NS) {
  'use strict';
  let getSettings = () => ({});
  let installed = false;
  let pending = false;
  const listeners = new Set();

  const mm = (q) => typeof window.matchMedia === 'function' && window.matchMedia(q).matches;
  const doc = () => document;
  /** 全画面 API で全画面にしている要素（なければ null） */
  function fsElement() { const d = doc(); return d.fullscreenElement || d.webkitFullscreenElement || null; }
  /** 全画面 API が使えるか（iPhone の Safari や、ほかのサイトに埋め込まれたときは使えない） */
  function supported() {
    const d = doc();
    const el = d.documentElement;
    return !!((d.fullscreenEnabled || d.webkitFullscreenEnabled) && (el.requestFullscreen || el.webkitRequestFullscreen));
  }
  /** スマホ・タブレット（指で触る端末）か（js/shape.js） */
  const touchDevice = () => NS.Shape.touchDevice();
  /** ホーム画面に入れたアプリが、manifest の指定で全画面に開いているか（前に入れたアプリ。js/shape.js） */
  const appFullscreen = () => NS.Shape.appFullscreen();
  /** 今、全画面か（どちらのしくみでも） */
  function active() { return !!fsElement() || appFullscreen(); }
  /** 設定の「全画面」：'app'（ホーム画面のアプリで開いたとき。はじめの設定）・'always'（いつも。ブラウザでも）・'never'（しない）。
   *  設定の値は、前からの true・false に 'always' を足したもの（true が 'app'、false が 'never'） */
  function mode() {
    const v = (getSettings() || {}).immersive;
    return v === false ? 'never' : v === 'always' ? 'always' : 'app';
  }
  /** 触れると、自分から全画面になる開き方か（スマホ・タブレットだけ）。
   *  画面の向きを決めているかどうかは、ここには関わらない（関わらせると、設定で全画面を切れなくなる） */
  function auto() {
    const m = mode();
    return (m === 'always' || (m === 'app' && NS.Shape.asApp())) && touchDevice() && supported() && window.top === window.self;
  }
  /** 触れたときに、自分から全画面にするか（パソコンの形で見ている間は、幅が元に戻ってしまうので使わない） */
  const wanted = () => auto() && !NS.Shape.asPc();
  const emit = () => listeners.forEach((fn) => { try { fn(); } catch (e) { /* 何もしない */ } });

  /** 全画面にする（タップなどの操作の中で呼ぶ）。できたら true */
  async function enter() {
    if (fsElement() || !supported()) return !!fsElement();
    const el = doc().documentElement;
    try {
      // navigationUI: 'hide' … 下のナビゲーションバーも隠してほしい、という頼み（ブラウザが決める）
      if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: 'hide' });
      else await el.webkitRequestFullscreen();
      return true;
    } catch (e) {
      return false;
    }
  }
  /** 全画面 API の全画面をやめる */
  async function exit() {
    const d = doc();
    if (!fsElement()) return;
    try {
      if (d.exitFullscreen) await d.exitFullscreen();
      else if (d.webkitExitFullscreen) d.webkitExitFullscreen();
    } catch (e) { /* 何もしない */ }
  }

  // 触れたときに全画面にする。ファイルを選ぶ・別のタブを開く・選択肢を開くなど、端末の画面に切り替わる操作では入れない
  function skipTarget(t) {
    if (!t || !t.closest) return false;
    return !!t.closest('input[type="file"], select, a[target], [data-no-immersive]');
  }
  /** 字を打っている途中か（画面のキーボードが出ている、またはダイアログの中を触った）。
   *  そのときに全画面へ切り替えると、画面の大きさが変わってキーボードが閉じたり、欄が動いたりするので、切り替えない
   *  （打ち終えて、ほかの所に触れたときに全画面に戻す） */
  function typingNow(t) {
    const kb = NS.Keyboard;
    return !!(kb && kb.isUp && kb.isUp()) || !!(t && t.closest && t.closest('.modal-overlay'));
  }
  /** 打ち終えるボタン（執筆画面の「完了」など）か。押すとキーボードがしまわれ、画面は広がるだけなので、
   *  キーボードが出ていても、ここでは全画面に戻してよい */
  function doneTarget(t) {
    return !!(t && t.closest && t.closest('.kbd-close, [data-immersive-ok]'));
  }
  /** 文字を打つ欄に触れたか（その指でキーボードが出る）。全画面への切り替えとキーボードが同時に起きると、
   *  画面の大きさが続けて 2 度変わり、打つ所が跳ねるので、そのときは切り替えない（次にほかの所に触れたときに全画面にする） */
  function textTarget(t) {
    const kb = NS.Keyboard;
    return !!(kb && kb.textEntry && kb.textEntry(t));
  }
  // 前に入れたアプリ（manifest の fullscreen）では、Chrome の没入モードと取り合いになるので、全画面 API を重ねない（上の説明）
  function onGesture(e) {
    if (pending || fsElement() || appFullscreen() || !wanted()) return;
    if (skipTarget(e.target) || textTarget(e.target) || (typingNow(e.target) && !doneTarget(e.target))) return;
    pending = true;
    enter().finally(() => { pending = false; });
  }

  /** 起動時に一度だけ呼ぶ。settings は App.settings を返す関数 */
  function init(settingsGetter) {
    if (typeof settingsGetter === 'function') getSettings = settingsGetter;
    if (installed || typeof document === 'undefined') return;
    installed = true;
    // 全画面にしてよいのは、利用者が操作した直後だけ（HTML 標準の「ユーザーの操作」の決まり）。指を離したとき（touchend）に頼む。
    // ・Chrome では指の pointerup の時点ではまだ許されないため、そこでは頼まない
    // ・クリックの中で頼むと「操作した直後」の権利を使い切り、押したボタンがファイル選択などを開けなくなるので、クリックでは頼まない
    //   （touchend の後には、端末が改めてクリックを送るので、ボタンの働きはそのまま動く）
    document.addEventListener('touchend', onGesture, { capture: true, passive: true });
    const changed = () => {
      document.documentElement.classList.toggle('is-immersive', active());
      emit();
    };
    document.addEventListener('fullscreenchange', changed);
    document.addEventListener('webkitfullscreenchange', changed);
    try { window.matchMedia('(display-mode: fullscreen)').addEventListener('change', changed); } catch (e) { /* 古いブラウザ */ }
    changed();
    NS.Shape.settle(); // ブラウザで開いたときは、前に選んだ向きを当てない
  }

  /** 設定を変えたとき：望むなら全画面に（操作の中で呼ぶ）、望まないなら解く */
  async function apply() {
    if (wanted()) { if (!active()) await enter(); }
    else if (fsElement()) await exit();
    NS.Shape.settle();
    emit();
  }

  /** 画面に出す説明（設定の「表示」） */
  function describe() {
    const iOS = /iPhone|iPod/.test(navigator.userAgent);
    if (appFullscreen()) return 'ホーム画面のアプリとして、全画面で開いています（前の入れ方）。下の帯の色（青）と出方は、入れたときのものがアプリの中に残っています。Chrome がアプリを作り直すと、帯は端末のライト・ダークに合わせた色（白か黒に近い色）になり、触れたときはゲームのように隠れて、スワイプで画面の上に重なって出るようになります（下のボタンで、作り直す方法を見られます）。';
    if (iOS) return 'iPhone では、Web のアプリから下のホームバーを隠す方法がありません（Safari の共有ボタン →「ホーム画面に追加」で開くと、アドレスバーのない画面になります）。';
    if (NS.Shape.hostFull()) return 'ほかのアプリの中のブラウザで開いていて、そのアプリが画面いっぱいに出しています。夢筆の設定では変えられません（そのアプリのメニューから、ふつうのブラウザで開き直すと、上のバーが出ます）。';
    if (!supported()) return 'このブラウザ（または開き方）では、全画面にできません。';
    if (!touchDevice()) return 'パソコンでは、勝手に全画面にはしません。下のボタンで全画面にできます（Esc キーで戻ります）。執筆画面の集中モードでも全画面になります。';
    if (NS.Shape.asPc()) return 'パソコンの形で見ている間は、全画面にしません（全画面にすると、スマホの形に戻ってしまうため）。';
    if (fsElement() && NS.Shape.entered && !wanted()) return '横画面にしている間だけ、全画面にしています。縦画面に戻すと、全画面も終わります。';
    if (fsElement()) return '全画面で使っています。隠れたボタンやバーは、画面の端から内側へスワイプすると出ます。' + (wanted() ? '' : 'やめると、次からは自分から全画面になりません。');
    if (wanted()) return '画面に触れると全画面になります。';
    return mode() === 'never' ? '自分からは、全画面になりません。' : 'いまはブラウザで開いているので、自分からは全画面になりません。';
  }

  NS.Immersive = {
    init, enter, exit, apply, active, auto, wanted, mode, supported, touchDevice, appFullscreen, describe,
    get element() { return fsElement(); },
    onChange: (fn) => listeners.add(fn), offChange: (fn) => listeners.delete(fn),
  };
})(window.Tsuzuri = window.Tsuzuri || {});
