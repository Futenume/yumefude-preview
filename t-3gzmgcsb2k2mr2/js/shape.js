if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 画面の形（縦向き・横向き・パソコンの形）
 *
 * ・横向きのスマートフォン：幅はあるが、高さがとても少ない。上の帯・下の列・見出しだけで画面が埋まってしまうので、
 *   画面を切り替える列を左に立て、帯を細くする（css/app.css の「横向きのスマートフォン」。条件は下の LOW と同じ）。
 *   （Android「Postures and orientation」：高さの少ない画面では、横に細い列（navigation rail）を使うことを考える）
 * ・パソコンの形：スマートフォンでも、パソコンと同じ並べ方で見られるようにする（設定の「表示・入力」）。
 *   Chrome の「PC版サイト」と同じく、ページの幅を 980px にする。字は小さくなるので、2本の指で広げて見る
 *   （Chromium の web_contents_impl.cc：「PC版サイト」のときは viewport の指定を使わない。
 *    viewport_style_resolver.cc：指定のないページの幅は、いちばん狭くて 980px）。
 *   全画面にすると、ブラウザはページの幅を端末の幅に戻し、指での拡大も止める（fullscreen_controller.cc の UpdatePageScaleConstraints）。
 *   そのままだと、「PC版サイト」で開いても、画面に触れて全画面になったとたんに、スマートフォンの形に戻ってしまう。
 *   パソコンの形で見ている間は、自動では全画面にしない（js/immersive.js の wanted）。
 * ・画面の向き：端末の「自動回転」を切っていても、ボタンや設定で横にできる。向きを決められるのは、全画面の間だけ
 *   （MDN「ScreenOrientation: lock()」。Chromium の screen_orientation_delegate_android.cc の FullScreenRequired）。
 *   全画面をやめると、ブラウザが自動で元に戻す。
 *   設定で「横画面」を選んだときは、その場で全画面にして向きを変える（setKeep。設定の画面に触れている間は、自動では全画面にならないため）。
 *   選んだ向きを次からも使うのは、自分から全画面になる開き方のときだけ（js/immersive.js の wanted）。ブラウザで開いたときや、
 *   設定の「全画面」が「しない」のときは、横画面の間だけ全画面にし、「縦画面」に戻したら全画面もやめる
 *   （縦に戻しただけなのに、端末のボタンや上の帯が隠れたままになるのを防ぐ）。
 *   年表の「横画面」のボタンで決めた向きも、設定の「画面の向き」に、いまの向きとして出す（chosen）。
 *   パソコンの形は全画面と両立しないので、向きを決めるときはスマホの形に戻し、パソコンの形にするときは向きを端末に任せる。
 * <head> で、画面を描く前に読み込む（ページの幅は、最初の描画の前に決める）。
 */
(function (NS) {
  'use strict';
  const mq = (q) => typeof window.matchMedia === 'function' && window.matchMedia(q).matches;
  const WIDE = 980; // 「パソコンの形」の幅（Chrome の「PC版サイト」と同じ）

  // 横向きのスマートフォン。
  // ・min-width … 縦向きで、キーボードが画面を縮めたときを、横向きと間違えない
  // ・any-pointer … ペンの使える Android は、おもな操作をペン（pointer: fine）と答えることがある。指でも触れるなら当てはめる
  // ・width: 980px を除く … 「PC版サイト」と「パソコンの形」は、パソコンの並べ方で見たいという頼みなので、変えない
  const LOW = '(max-height: 500px) and (min-width: 560px) and (any-pointer: coarse) and (not (width: 980px))';
  /** 横向きのスマートフォンか */
  const low = () => mq(LOW);
  /** 話の一覧・パネル・設定資料が、1つずつ開く形か（狭い画面と、横向きのスマートフォン） */
  const drawers = () => mq('(max-width: 899px)') || low();
  /** 画面を切り替える列が、いちばん下にあるか（横向きのスマートフォンでは、左） */
  const navBottom = () => mq('(max-width: 759px)') && !low();
  const isWide = () => mq('(orientation: landscape)');

  /** スマホ・タブレット（指で触る端末）か。
   *  一部の Android は、端末に組み込まれた部品を「マウス」として届けたり、ペンが使えると届けたりするため、Chrome が
   *  (hover: hover)・(pointer: fine) と答えることがある（Chromium の TouchDevice.java の説明・crbug.com/41445959）。
   *  指で触れる Android は、それでもスマホ・タブレットとみなす */
  function touchDevice() {
    if (mq('(pointer: coarse)') && !mq('(hover: hover)')) return true;
    const n = window.navigator || {};
    const android = /Android/i.test(n.userAgent || '') || !!(n.userAgentData && n.userAgentData.mobile);
    return android && (n.maxTouchPoints || 0) > 0;
  }

  /** 全画面 API で全画面にしている要素（なければ null） */
  const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  /** ほかのアプリの中のブラウザ（Android の WebView。名乗りに「; wv」が入る）か */
  const webView = () => /;\s*wv\)/.test((window.navigator || {}).userAgent || '');
  /** ほかのアプリの中のブラウザが、画面いっぱいに出しているか。そのアプリの作りなので、ページからは変えられない
   *  （Chromium の AwDisplayModeController.java：WebView が窓と画面の全部を占めていると、display-mode は fullscreen になる） */
  const hostFull = () => webView() && mq('(display-mode: fullscreen)') && !fsElement();
  /** ホーム画面に入れたアプリが、manifest の指定で全画面に開いているか（前に入れたアプリ。今の manifest は standalone） */
  const appFullscreen = () => mq('(display-mode: fullscreen)') && !fsElement() && !webView();
  // ホーム画面に入れたアプリとして開いているか。全画面 API で全画面にしたブラウザのタブは含めない。
  // 全画面 API で全画面にしている間は display-mode が fullscreen に変わるので、開いたとき（まだ全画面 API を使っていないとき）の様子も覚えておく
  const appNow = () => mq('(display-mode: standalone)') || appFullscreen() || (window.navigator || {}).standalone === true;
  const openedAsApp = appNow();
  const asApp = () => openedAsApp || appNow();

  // ───── パソコンの形 ─────
  const DEVICE = 'width=device-width, initial-scale=1, viewport-fit=cover';
  const PC = `width=${WIDE}, viewport-fit=cover`;
  /** この向きでの、端末の画面の幅（パソコンの形にしていないときの、ページの幅） */
  function naturalWidth() {
    const s = window.screen || {};
    const sides = [s.width || 0, s.height || 0].sort((a, b) => a - b); // iPhone の screen.width は、横にしても縦の幅のまま
    return sides[isWide() ? 1 : 0];
  }
  let pc = false;
  /** 「パソコンの形」を選べる端末か（スマートフォンと、小さめのタブレット。もともと広い画面では、いつもパソコンの形） */
  const canPc = () => touchDevice() && Math.min(window.screen.width, window.screen.height) < 900;
  function applyForm() {
    const m = document.querySelector('meta[name="viewport"]');
    if (!m) return;
    const want = pc && canPc() && naturalWidth() < WIDE ? PC : DEVICE;
    if (m.getAttribute('content') !== want) m.setAttribute('content', want);
    document.documentElement.classList.toggle('pc-form', want === PC);
  }
  /** 設定の「パソコンの形」で、いま見ているか */
  const pcOn = () => document.documentElement.classList.contains('pc-form');
  /** いま、パソコンの形で見ているか（設定の「パソコンの形」か、Chrome の「PC版サイト」。ページの幅が、端末の幅よりずっと広い） */
  function asPc() {
    if (!touchDevice()) return false;
    if (pcOn()) return true;
    const w = document.documentElement.clientWidth;
    return w >= 900 && w > naturalWidth() * 1.15;
  }
  /** 「パソコンの形」にする・やめる（全画面のままでは幅が変わらないので、全画面をやめる。スマホの形に戻すと、次に触れたとき全画面になる） */
  function setPc(on) {
    pc = !!on; applyForm();
    const wide = pcOn();
    if (wide) { keep = ''; turned = ''; } // 全画面をやめるので、向きは決められない（設定も「端末に合わせる」に戻す）
    if (wide && NS.Immersive && NS.Immersive.element) NS.Immersive.exit();
    emit();
    // ページの幅が変わり終わるまで待つ（全画面をやめる動きがあるので、すぐには変わらない）
    return new Promise((done) => {
      const t0 = Date.now();
      const tick = () => { if ((document.documentElement.clientWidth >= 900) === wide || Date.now() - t0 > 2500) done(); else setTimeout(tick, 50); };
      tick();
    });
  }

  // ───── 画面の向き ─────
  let keep = ''; // 設定の「画面の向き」（'landscape' か 'portrait'。'' は端末に合わせる）
  let turned = ''; // 年表の「横画面」などのボタンで、いまだけ決めている向き（設定より先。決めていなければ ''）
  let entered = false; // 横画面にするために、このページが全画面にしたか（横画面をやめるとき、全画面もやめる）
  let turning = 0; // 向きを変えている途中（全画面になった知らせで、もう一度頼まないように）
  let last = 0; // いちばん新しい頼みの番号（続けて押したときに、前の頼みの結果で印を戻さないように）
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => { try { fn(); } catch (e) { /* 何もしない */ } });
  const fsOn = () => !!fsElement() || appFullscreen();
  const side = () => (isWide() ? 'landscape' : 'portrait');
  /** 触れると、自分から全画面になる開き方か */
  const auto = () => !!NS.Immersive && NS.Immersive.auto();
  /** 向きを決められる端末か（指で触る端末で、向きを決めるしくみと、全画面のしくみがある） */
  function lockable() {
    const o = window.screen && window.screen.orientation;
    const I = NS.Immersive;
    return !!(o && typeof o.lock === 'function' && touchDevice() && (fsOn() || (I && I.supported())));
  }
  /** いま、ボタンで向きを決められるか（パソコンの形では全画面にしないので、決められない） */
  const canTurn = () => lockable() && !asPc();
  /** 設定で向きを選べるか（「パソコンの形」のときも選べる。選ぶと、スマホの形に戻す。Chrome の「PC版サイト」は、ページからは戻せない） */
  const canKeep = () => lockable() && (!asPc() || pcOn());
  /** 画面が、その向きになるまで待つ（なったら true） */
  const until = (to, ms) => new Promise((done) => {
    const t0 = Date.now();
    const tick = () => { if (side() === to) done(true); else if (Date.now() - t0 > ms) done(false); else setTimeout(tick, 60); };
    tick();
  });
  /**
   * 向きを決める（全画面の間だけ）。ブラウザの返事は、画面が回り終わってから来る（Chromium の screen_orientation_provider.cc の
   * OnOrientationChange）。返事が来ないまま待ち続けることがないように、画面の形でも確かめる。
   * 返事も来ず、画面も回らないまま 4 秒たったら、できなかったものとする
   */
  function lock(to) {
    return new Promise((ok, ng) => {
      let over = false;
      const end = (fn, v) => { if (!over) { over = true; fn(v); } };
      const t0 = Date.now();
      const tick = () => {
        const past = Date.now() - t0;
        if (over) return;
        if (past > 500 && side() === to) end(ok);
        else if (past > 4000) end(ng, new Error('not turned'));
        else setTimeout(tick, 100);
      };
      Promise.resolve().then(() => window.screen.orientation.lock(to)).then(() => end(ok), (e) => end(ng, e));
      tick();
    });
  }
  const unlock = () => { try { window.screen.orientation.unlock(); } catch (e) { /* できない端末 */ } };
  const aborted = (e) => !!e && e.name === 'AbortError'; // すぐに、別の向きを頼んだ
  /** 画面の向きを決める（押した操作の中で呼ぶ。全画面でなければ、全画面にしてから）。できたら true */
  async function turn(to) {
    if (!canTurn()) return false;
    const I = NS.Immersive;
    let mine = false;
    turning++;
    try {
      if (!fsOn()) { mine = await I.enter(); if (!mine) return false; }
      entered = entered || mine;
      await lock(to);
      turned = to;
      return true;
    } catch (e) {
      if (aborted(e)) return true;
      if (mine && !I.wanted()) { entered = false; I.exit(); }
      return false;
    } finally { turning--; emit(); }
  }
  /** ボタンで決めた向きをやめる（設定の向きか、端末に任せる向きに戻す） */
  function release() {
    if (!turned) return;
    turned = '';
    if (entered && !NS.Immersive.wanted()) { entered = false; NS.Immersive.exit(); }
    else applyKeep();
    entered = false;
    emit();
  }
  /** 設定の向きを当てる（全画面になったとき・ボタンで決めた向きをやめたとき） */
  function applyKeep() {
    if (turned || !canTurn() || !fsOn()) return;
    if (keep) Promise.resolve().then(() => window.screen.orientation.lock(keep)).catch(() => { /* できない端末 */ });
    else unlock();
  }
  /** 自分から全画面にならないとき（ブラウザで開いたとき・設定の「全画面」が「しない」のとき）は、向きを保てない。
   *  全画面が終わったら「端末に合わせる」に戻す（「縦画面」は、いま縦なら、そのまま。本体を横にして横になったら、戻す） */
  function settle() {
    const I = NS.Immersive;
    if (!keep || turning || fsOn() || (I && I.wanted()) || (keep === 'portrait' && !isWide())) return;
    keep = ''; emit();
  }
  /**
   * 設定の「画面の向き」を変える（押した操作の中で呼ぶ）。その場で向きを変える。
   * ・横画面：全画面でなければ、全画面にしてから決める
   * ・縦画面：自分から全画面になる開き方なら、縦に決める。そうでなければ、横画面のための全画面をやめて、端末の向きに戻す（ふつうは縦）
   * ・端末に合わせる：決めた向きをやめる。横画面のための全画面なら、全画面もやめる
   * 戻り値：'ok'（できた）・'held'（本体が横を向いているので、縦にならない）・'no'（この端末ではできない。前の設定のまま）
   */
  async function setKeep(to) {
    const I = NS.Immersive;
    const before = { keep, turned, pc };
    const me = ++last;
    const back = () => { entered = false; return I.exit(); }; // 横画面のための全画面をやめる
    keep = to === 'landscape' || to === 'portrait' ? to : '';
    turned = '';
    let mine = false;
    turning++;
    try {
      if (keep && !canKeep()) throw new Error('not lockable');
      if (keep && pcOn()) { pc = false; applyForm(); }
      const own = entered && !auto(); // 横画面のためだけの全画面か
      if (keep === 'landscape' || (keep && (fsOn() ? !own : auto() && isWide()))) {
        if (!fsOn()) { mine = await I.enter(); if (!mine) throw new Error('not fullscreen'); entered = true; } // 待たずに、すぐ頼む（押した操作の中でしか、全画面にできない）
        await lock(keep);
      } else {
        const moving = own || fsOn();
        if (own) await back(); else if (fsOn()) unlock();
        if (keep && !(await until('portrait', moving ? 2000 : 0))) { if (me === last) keep = ''; return 'held'; }
      }
      return 'ok';
    } catch (e) {
      if (aborted(e) || me !== last) return 'ok'; // すぐに別の向きを選び直した
      keep = before.keep; turned = before.turned; pc = before.pc; applyForm();
      if (mine && !I.wanted()) back();
      return 'no';
    } finally { turning--; settle(); emit(); }
  }
  function fsChanged() {
    if (fsOn()) { if (keep && !turned && !turning) applyKeep(); return; }
    entered = false;
    if (turned) { turned = ''; emit(); } // 全画面をやめると、ブラウザが向きを元に戻す
    settle();
  }
  document.addEventListener('fullscreenchange', fsChanged);
  document.addEventListener('webkitfullscreenchange', fsChanged);

  // ───── はじめに ─────
  try {
    const s = JSON.parse(localStorage.getItem('tsuzuri.settings') || 'null') || {};
    pc = s.pcForm === true;
    keep = s.orient === 'landscape' || s.orient === 'portrait' ? s.orient : '';
  } catch (e) { /* 読めないときは、端末に合わせる */ }
  applyForm();
  if (pcOn()) keep = ''; // どちらも選んであれば、パソコンの形を先にする
  const onTurn = () => { applyForm(); settle(); emit(); };
  try { window.matchMedia('(orientation: landscape)').addEventListener('change', onTurn); } catch (e) { window.addEventListener('orientationchange', onTurn); }

  NS.Shape = {
    LOW, WIDE, low, drawers, navBottom, isWide, touchDevice,
    asApp, appFullscreen, webView, hostFull,
    canPc, setPc, asPc, get pc() { return pc; },
    canTurn, turn, release, canKeep, setKeep, settle,
    get turned() { return turned; }, get keep() { return keep; }, get entered() { return entered; },
    /** いま選ばれている向き（ボタンで決めた向きがあれば、それ。なければ設定。'' は端末に合わせる） */
    get chosen() { return turned || keep; },
    /** その向きに、いま止めているか（本体を回しても変わらない） */
    get held() { return !!(turned || keep) && fsOn() && !turning; },
    get turning() { return turning > 0; },
    /** 向きが変わったときに知らせる。戻り値を呼ぶと、やめる */
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  };
})(window.Tsuzuri = window.Tsuzuri || {});
