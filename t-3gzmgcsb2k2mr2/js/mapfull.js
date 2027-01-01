if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 地図だけの横画面と、地図を画面いっぱいに固定する（js/views/map.js から使う）
 *
 * ・横画面：js/shape.js の turn('landscape') を使う。年表の「横画面」と同じしくみで、端末の「自動回転」を切っていても横になる。
 *   設定の「画面の向き」は変えないので、地図の画面を出れば元の向きに戻る（release）。
 *   向きを決められるのは全画面の間だけ（MDN「ScreenOrientation: lock()」）なので、shape.js が必要なら全画面にしてから決める。
 * ・画面いっぱい：上の帯（#topbar）・画面を切り替える列（#sidebar）・地図の道具の帯（.map-topbar）を隠し、地図の絵を画面いっぱいに出す。
 *   道具の列（.map-tools）と拡大の目盛りは残すので、選ぶ・動かす・拡大はそのまま使える。自分で戻すまで、そのまま。
 *   全画面のしくみ（Fullscreen API）が使えるときは、端末の上下のバーも隠す。使えない端末では、夢筆の中の帯だけを隠す
 *   （ブラウザのバーは残る。canFull で見分けて、画面にも書く）。
 * ・戻し方は、いつも画面に出す（.mapfull-bar）。Esc キーと、Android の「戻る」でも戻る
 *   （札が地図の題名に重なるときは、左端の「>」で右へたたんで小さな丸いボタンにできる。「<」で元に戻る。
 *    画面いっぱいをやめると、また開いた形に戻す。次に入ったときに、戻し方がすぐ目に入るように）。
 *   （js/util.js の closeOnBack。ブラウザの CloseWatcher を使う。履歴は増やさないので、そのあとの「戻る」は今までどおり）。
 * ・この 2 つは、別々にも、いっしょにも使える。地図の画面を出るときは leave() で、どちらも元に戻す。
 */
(function (NS) {
  'use strict';
  const CLASS = 'map-full';
  const root = () => document.documentElement;
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => { try { fn(); } catch (e) { /* 何もしない */ } });

  let mine = false; // 画面いっぱいにするために、この機能が全画面にしたか（戻すときだけ、全画面もやめる）
  let folded = false; // 札をたたんで、小さな丸いボタンだけにしているか
  let offBack = null; // Android の「戻る」の見張りをやめる関数

  /** いま、地図を画面いっぱいにしているか */
  const isFull = () => root().classList.contains(CLASS);
  const fsOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  /** ほかの理由で全画面になっているか（設定の「全画面」・横画面のための全画面）。そのときは、戻しても全画面はやめない */
  const otherFull = () => !!(NS.Immersive && NS.Immersive.wanted()) || NS.Shape.chosen === 'landscape';

  /**
   * 端末の上下のバーまで隠せるか。隠せないときも、夢筆の中の帯は隠せるので「画面いっぱい」自体は使える。
   * ・全画面のしくみが無い（iPhone の Safari など）
   * ・パソコンの形で見ている間（全画面にすると、ページの幅が端末の幅に戻ってしまう。js/shape.js）
   */
  function canFull() {
    if (!NS.Immersive || !NS.Immersive.supported()) return false;
    return !NS.Shape.asPc();
  }
  /** 画面に出す説明（「画面いっぱい」を押す前・押したあと） */
  function why() {
    if (NS.Shape.hostFull()) return 'ほかのアプリの中のブラウザで開いています。夢筆の帯は隠せますが、そのアプリの帯は残ります。';
    if (NS.Shape.asPc()) return 'パソコンの形で見ている間は、夢筆の帯だけを隠します（端末のバーを隠すと、ページの幅が元に戻ってしまうため）。';
    if (!NS.Immersive || !NS.Immersive.supported()) return 'このブラウザでは端末のバーを隠せないので、夢筆の帯だけを隠します。';
    return '夢筆の帯と、端末の上下のバーを隠します。端からスワイプすると、バーをもう一度出せます。';
  }

  /** Android の「戻る」で戻せるようにする（bar … 画面に出している札。外れたら見張りもやめる）。
   *  Esc は、地図の画面の中で見ている（js/views/map.js の onKey。下書き中や、物を選んでいるときは、そちらが先） */
  function watch(bar) {
    stopWatch();
    if (bar && NS.UI && NS.UI.closeOnBack) offBack = NS.UI.closeOnBack(bar, () => setFull(false));
  }
  function stopWatch() {
    if (offBack) { offBack(); offBack = null; }
  }

  /**
   * 地図を画面いっぱいにする・やめる（押した操作の中で呼ぶ。全画面のしくみは、操作の中でしか使えない）。
   * bar … 「もとに戻す」の札（Android の「戻る」で戻すために、外れたかどうかを見張る）
   */
  function setFull(want, bar) {
    const on = !!want;
    if (on === isFull()) return isFull();
    if (!on) {
      root().classList.remove(CLASS);
      stopWatch();
      folded = false; // 次に画面いっぱいにしたとき、戻し方がすぐ目に入るように、開いた形から始める
      if (bar && bar.classList) bar.classList.remove('folded');
      const ours = mine; mine = false;
      if (ours && !otherFull() && fsOn() && NS.Immersive) NS.Immersive.exit();
      emit();
      return false;
    }
    root().classList.add(CLASS);
    watch(bar);
    if (canFull() && !fsOn() && NS.Immersive) {
      NS.Immersive.enter().then((ok) => { mine = ok && isFull(); emit(); }, () => { /* できない端末 */ });
    }
    emit();
    return true;
  }
  const toggleFull = (bar) => setFull(!isFull(), bar);
  /** 画面を描き直したとき：「戻る」の見張りを、新しい札につなぎ直す（画面いっぱいのままのときだけ） */
  function rearm(bar) { if (isFull()) watch(bar); }

  /**
   * 札をたたむ・開く（bar … 画面に出している札）。
   * たたむと、札は小さな丸いボタン 1 つだけになり、下の地図が見えるようになる
   */
  function setFolded(want, bar) {
    const on = !!want;
    const paint = () => { if (bar && bar.classList) bar.classList.toggle('folded', on); };
    if (on === folded) { paint(); return folded; }
    folded = on;
    paint();
    emit();
    return folded;
  }
  const toggleFold = (bar) => setFolded(!folded, bar);
  /**
   * たたむボタンの見た目。left … 札が左に寄っているとき（設定の「持つ手」が「左手で持つ」）。
   * 矢印は、たたむ向き・開く向きをそのまま指す（右に寄った札は「>」でたたみ、「<」で開く）
   */
  function foldLook(left) {
    const away = left ? 'left' : 'right'; // たたむ向き
    const back = left ? 'right' : 'left'; // 開く向き
    return folded
      ? { folded: true, icon: back, label: '札を開く', title: '札を開いて、「もとの画面」などのボタンを出します' }
      : { folded: false, icon: away, label: '札をたたむ', title: '札をたたんで、小さな丸いボタンにします（下の地図が見えます）' };
  }

  /** 地図だけ横画面にする（できたら true）。設定の「画面の向き」は変えない */
  const turn = () => NS.Shape.turn('landscape');
  /** 横画面をやめる（この地図の画面で横にしたぶんだけ。設定で「横画面」を選んでいる人は、そのまま） */
  function upright() {
    if (NS.Shape.keep === 'landscape') return false; // 設定の「横画面」は、設定から変えてもらう
    NS.Shape.release();
    return true;
  }
  /** いま、この画面のボタンで横画面にしているか */
  const turnedNow = () => NS.Shape.turned === 'landscape';
  /** ボタンで横画面にできる端末か（パソコンの形・向きを決められない端末では出さない） */
  const canTurn = () => NS.Shape.canTurn();

  /** 地図の画面を出るとき：横画面も、画面いっぱいも元に戻す（stay … 描き直すだけなので、そのまま） */
  function leave(stay) {
    if (stay) return;
    setFull(false);
    if (turnedNow()) NS.Shape.release();
  }

  // 全画面が外から解かれたとき（端末の「戻る」・Esc でブラウザが解いたとき）も、札の文を合わせる
  const fsChanged = () => { if (!fsOn()) mine = false; emit(); };
  document.addEventListener('fullscreenchange', fsChanged);
  document.addEventListener('webkitfullscreenchange', fsChanged);

  NS.MapFull = {
    get full() { return isFull(); },
    setFull, toggleFull, rearm, canFull, why,
    get folded() { return folded; },
    setFolded, toggleFold, foldLook,
    turn, upright, canTurn, turnedNow,
    leave,
    /** 変わったときに知らせる。戻り値を呼ぶと、やめる */
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  };
})(window.Tsuzuri = window.Tsuzuri || {});
