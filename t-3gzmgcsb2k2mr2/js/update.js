if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 新しい版への更新（サービスワーカー）
 *
 * 公開しているサイトを新しくしたら、アプリも新しい版になるようにする。
 *  ・開いたとき：読み込み画面のあいだに新しい版があるか確かめ、あれば取り込んで、そのまま開き直す
 *    （取り込むファイルの数を棒で見せる。時間がかかるときは「今は更新しない」も選べる）
 *  ・画面に戻ってきたとき（スマートフォンでほかのアプリから戻ったときなど）：取り込み済みの新しい版があれば、
 *    書きかけを保存してから、読み込み画面を出して開き直す。新しい版があるかも確かめる（1分に1回まで）
 *  ・開いたまま使っているとき：30分ごとに確かめ、取り込めたら下に「新しい版があります［今すぐ更新］」を出す
 *    （書いている最中に勝手に開き直さない）
 *  ・ダイアログ・ツアー・AI の処理・スプリント・地図の描きかけの途中は、自動では開き直さない（下の知らせから選べる）
 *
 * サービスワーカーは、ページから「入れ替えて」と頼んだときだけ入れ替わる（Chrome for Developers
 * 「Handling service worker updates with immediacy」の、知らせてから開き直すやり方）。
 * 開いている画面に、古い版と新しい版のファイルが混ざらないようにするため（web.dev「The service worker lifecycle」）。
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, btn, toast } = UI;

  const LAUNCH_CHECK_MS = 1200;          // 開いたとき、新しい版があるかの返事を待つ長さ（ページを開いてから）
  const LAUNCH_INSTALL_MS = 8000;        // 開いたとき、新しい版を取り込み終えるのを待つ長さ
  const SKIP_OFFER_MS = 2500;            // 取り込みに時間がかかるとき「今は更新しない」を出すまで
  const RESUME_CHECK_GAP = 60 * 1000;    // 画面に戻ってきたときに確かめる間隔（これより短い間には確かめない）
  const RESUME_WINDOW_MS = 4000;         // 戻ってきてから、まだ何も触っていない間なら、取り込めしだい開き直す
  const PERIODIC_MS = 30 * 60 * 1000;    // 開いたまま使っているときに確かめる間隔
  const LOOP_WINDOW_MS = 60 * 1000;      // この間に、同じ版から自動で2回開き直したら、繰り返しになっているとみて自動ではやめる
  const RELOAD_KEY = 'tsuzuri.updateReloads';
  const DONE_KEY = 'tsuzuri.updated';

  const listeners = new Set();
  const U = {
    supported: false,
    reg: null,
    /** idle・checking・latest・downloading・ready・applying・failed・unreachable */
    state: 'idle',
    progress: null,     // 取り込みの進み具合 { done, total }
    next: null,         // 新しい版 { version, date }
    checkedAt: 0,
    stale: false,       // ほかの窓で新しい版に入れ替わり、この窓は古い版のまま
    error: '',
    fresh: null,        // 新しい版に入れ替えて、いま開き直したところ { from, to, date }
  };
  let checking = null;
  let expectReload = false;   // この画面から「入れ替えて」と頼んだ（入れ替わったら開き直す）
  let autoReload = false;     // その入れ替えが自動か（自分で押したときは、開き直しの回数に数えない）
  let reloading = false;
  let readyCheck = null;      // { w, p }：待っている版を確かめている途中
  const failedAttempts = new Set(); // 取り込みをやめた回（遅れて届く進み具合の知らせを使わない）
  let hadController = false;
  let launching = true;
  let launchWaiting = null;
  let launchProgress = null;
  let resumedAt = 0;
  let touched = false;
  let composing = false;
  let bar = null;

  U.on = function (fn) { listeners.add(fn); return () => listeners.delete(fn); };
  function setState(s, extra) {
    U.state = s;
    if (extra) Object.assign(U, extra);
    listeners.forEach((fn) => { try { fn(U); } catch (e) { console.error(e); } });
    if (bar && !bar.hidden) renderBar();
  }

  /** 'YYYY-MM-DD' → 'YYYY年M月D日' */
  function fmtDay(d) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || '');
    return m ? NS.UI.tf('{y}年{m}月{d}日', { y: +m[1], m: +m[2], d: +m[3] }) : '';
  }
  U.fmtDay = fmtDay;

  // ───── サービスワーカーとのやりとり ─────
  /** そのサービスワーカーの版を聞く（{ version, date }。答えがなければ null） */
  function askVersion(worker) {
    return new Promise((resolve) => {
      if (!worker) { resolve(null); return; }
      const ch = new MessageChannel();
      const t = setTimeout(() => resolve(null), 1500);
      ch.port1.onmessage = (e) => { clearTimeout(t); resolve(e.data && e.data.version ? e.data : null); };
      try { worker.postMessage({ type: 'VERSION' }, [ch.port2]); } catch (err) { clearTimeout(t); resolve(null); }
    });
  }
  const race = (p, ms) => Promise.race([Promise.resolve(p).catch(() => null), new Promise((r) => setTimeout(r, ms))]);
  const ctl = () => navigator.serviceWorker && navigator.serviceWorker.controller;

  function onMessage(e) {
    const d = e.data;
    if (!d || d.from !== 'tsuzuri-sw') return;
    if (!ctl() || (NS.VERSION && d.version === NS.VERSION.id)) return; // 初めて入れたとき・この画面と同じ版の知らせ
    if (d.type === 'progress') {
      if (d.attempt && failedAttempts.has(d.attempt)) return;
      U.progress = { done: d.done, total: d.total };
      U.next = { version: d.version, date: d.date };
      if (U.state !== 'ready' && U.state !== 'applying') setState('downloading', { error: '' });
      if (launchProgress) launchProgress(d.done, d.total);
    } else if (d.type === 'failed') {
      if (d.attempt) failedAttempts.add(d.attempt);
      if (U.state === 'downloading' || U.state === 'checking') setState('failed', { progress: null, error: '新しい版を取り込めませんでした（次に確かめるときにやり直します）' });
    }
  }

  // 取り込みが始まったことは、新しい版のサービスワーカーからの知らせ（progress）で知る。
  // 同じ版をブラウザがもう一度入れ直すとき（知らせは来ない）に「取り込んでいます」と出さないため
  function watch(reg) {
    const track = (w) => {
      if (!w) return;
      w.addEventListener('statechange', () => {
        if (!ctl()) return; // 初めて入れたとき（更新ではない）
        if (w.state === 'installed' && reg.waiting === w) becameReady(w);
        else if (w.state === 'redundant' && U.state === 'downloading' && !reg.installing && !reg.waiting) {
          setState('failed', { progress: null, error: '新しい版を取り込めませんでした（次に確かめるときにやり直します）' });
        }
      });
    };
    if (reg.installing) track(reg.installing);
    if (reg.waiting && ctl()) becameReady(reg.waiting);
    reg.addEventListener('updatefound', () => track(reg.installing));
  }

  const sameAsThis = (info) => !!(info && NS.VERSION && info.version === NS.VERSION.id);

  /**
   * 取り込み終えた版が待っているとき。版を聞いて、
   *  ・この画面と同じ版（ブラウザが入れ直しただけ）なら、知らせずにそのまま入れ替える（中身は同じなので開き直さない）
   *  ・新しい版なら「準備ができた」にする
   */
  function becameReady(w) {
    if (U.state === 'ready' || U.state === 'applying') return Promise.resolve();
    if (readyCheck && readyCheck.w === w) return readyCheck.p;
    const p = askVersion(w).then((info) => {
      if (readyCheck && readyCheck.w === w) readyCheck = null;
      if (!U.reg || U.reg.waiting !== w) return; // 確かめている間に入れ替わった・消えた
      if (sameAsThis(info)) {
        w.postMessage({ type: 'SKIP_WAITING' });
        if (U.state === 'checking' || U.state === 'downloading') setState('latest', { progress: null, checkedAt: Date.now() });
        return;
      }
      if (U.state === 'ready' || U.state === 'applying') return;
      setState('ready', { progress: null, error: '', next: info || U.next });
      onReady();
    });
    readyCheck = { w, p };
    return p;
  }

  /** 新しい版の用意ができたとき：開いている途中なら待ちに知らせ、戻ってきた直後なら開き直し、それ以外は下に知らせる */
  function onReady() {
    if (launchWaiting) { launchWaiting(); return; }
    if (launching) return; // 開いたときの流れ（atLaunch）が引き受ける
    if (resumedAt && !touched && Date.now() - resumedAt < RESUME_WINDOW_MS) { tryAutoApply(); return; }
    showBar();
  }

  function onControllerChange() {
    if (reloading) return;
    if (expectReload) { reloadWhenActive(); return; }
    if (!hadController) { hadController = !!ctl(); return; } // 初めて入れたとき
    // ほかの窓で新しい版に入れ替わった：この窓は古い版のまま
    askVersion(ctl()).then((info) => {
      if (!info || sameAsThis(info) || reloading) return;
      U.stale = true;
      U.next = info;
      setState('ready', { progress: null });
      if (document.visibilityState === 'visible') onReady();
    });
  }

  // ───── 確かめる ─────
  /** 新しい版があるか確かめる（取り込みはブラウザが続けて行う） */
  U.check = function () {
    if (!U.supported) return Promise.resolve(U.state);
    if (!U.reg) return (U.ready || Promise.resolve(null)).then((r) => (r ? U.check() : U.state));
    if (checking) return checking;
    U.lastCheck = Date.now();
    const quiet = U.state === 'downloading' || U.state === 'ready' || U.state === 'applying';
    if (!quiet) setState('checking', { error: '' });
    checking = U.reg.update().then(async () => {
      const reg = U.reg;
      if (!ctl()) { if (!quiet) setState('idle'); return U.state; }
      if (reg.waiting) await becameReady(reg.waiting);
      else if (reg.installing) {
        const info = await askVersion(reg.installing);
        if (U.state === 'checking') {
          if (sameAsThis(info)) setState('latest', { checkedAt: Date.now() });
          else setState('downloading', info ? { next: info } : null);
        }
      }
      if (U.state === 'checking') setState('latest', { checkedAt: Date.now() });
      return U.state;
    }).catch(() => {
      if (U.state === 'checking') setState('unreachable', { error: '' });
      return U.state;
    }).then((s) => { checking = null; return s; });
    return checking;
  };

  // ───── 入れ替える ─────
  /** 開き直しても大丈夫か（書きかけは先に保存する） */
  async function safeToApply() {
    const App = NS.App;
    if (composing) return false;
    if (document.querySelector('.modal-overlay, .popover, .popmenu, .tour-layer, .mt-screen')) return false;
    if (NS.Tour && NS.Tour.isActive && NS.Tour.isActive()) return false;
    if (App && App.busy && App.busy()) return false;
    if (App && App.conflict) return false;
    // アプリのロックを外して使っている間は、勝手に開き直さない（開き直すと、パスワードをもう一度聞くことになる）。
    // 下の知らせから選ぶか、次にロックしたとき（js/lock.js が開き直すとき）に新しい版になる
    if (NS.Store && NS.Store.vault && NS.Store.vault.unlocked) return false;
    if (App && App.project && App.saveState !== 'saved') {
      try { await App.saveNow(); } catch (e) { return false; }
      if (App.saveState !== 'saved') return false;
    }
    return true;
  }
  async function tryAutoApply() {
    if (U.state !== 'ready') return;
    if (await safeToApply()) apply();
    else showBar();
  }

  /** 自動で開き直した記録（{ t: 時刻, v: 開き直す前の版 }） */
  function reloadLog() {
    try {
      const now = Date.now();
      return (JSON.parse(sessionStorage.getItem(RELOAD_KEY) || '[]') || [])
        .map((e) => (typeof e === 'number' ? { t: e, v: '' } : e))
        .filter((e) => e && now - e.t < LOOP_WINDOW_MS);
    } catch (e) { return []; }
  }
  /**
   * 開き直しが繰り返しになっていないか。更新がうまくいけば、開き直すたびに版が新しくなる。
   * 同じ版のまま、短い間に自動で何度も開き直しているときは、何かがおかしいので自動ではやめる（下の知らせから選べる）
   */
  function reloadsTooOften() {
    const v = NS.VERSION ? NS.VERSION.id : '';
    return reloadLog().filter((e) => e.v === v).length >= 2;
  }
  /** 開き直す（1つの画面で1回だけ。自動で開き直したときは回数を数え、繰り返しになっていないか見る） */
  function reloadNow(counted) {
    if (reloading) return;
    reloading = true;
    if (counted) {
      try {
        const list = reloadLog();
        list.push({ t: Date.now(), v: NS.VERSION ? NS.VERSION.id : '' });
        sessionStorage.setItem(RELOAD_KEY, JSON.stringify(list));
      } catch (e) { /* 数えられなくても続ける */ }
    }
    location.reload();
  }
  /**
   * 新しい版が働き始めて（activated）から開き直す。
   * 入れ替えの途中（activating）に開き直すと、ブラウザが同じ版をもう一度入れ直すことがあるため
   */
  function reloadWhenActive() {
    const c = ctl();
    if (!c || c.state === 'activated') { reloadNow(autoReload); return; }
    const go = () => reloadNow(autoReload);
    c.addEventListener('statechange', () => { if (c.state === 'activated' || c.state === 'redundant') go(); });
    setTimeout(go, 3000);
  }

  /** 新しい版に入れ替えて開き直す（user：自分で「今すぐ更新」を押した） */
  async function apply(opts) {
    const user = !!(opts && opts.user);
    if (U.state === 'applying' || reloading) return;
    const reg = U.reg;
    const w = reg && reg.waiting;
    if (!w && !U.stale) return;
    if (!user && reloadsTooOften()) { showBar(); return; }
    setState('applying');
    hideBar();
    const Boot = NS.Boot;
    if (Boot) Boot.show('新しい版に更新しています…');
    const App = NS.App;
    try { if (App && App.project && App.saveState !== 'saved') await App.saveNow(); } catch (e) { /* 下で確かめる */ }
    if (App && App.project && App.saveState !== 'saved') { fail('書きかけを保存できなかったため、更新をやめました'); return; }
    const info = U.next || (await askVersion(w || ctl()));
    try {
      sessionStorage.setItem(DONE_KEY, JSON.stringify({ from: NS.VERSION ? NS.VERSION.id : '', to: info ? info.version : '', date: info ? info.date : '' }));
    } catch (e) { /* 知らせが出ないだけ */ }
    if (!w) { reloadNow(!user); return; } // ほかの窓で入れ替わったあと：開き直すだけ
    expectReload = true;
    autoReload = !user;
    w.postMessage({ type: 'SKIP_WAITING' });
    // 入れ替わらないとき（新しい版が途中で消えた など）は、あきらめて元の画面に戻す
    setTimeout(() => { if (U.state === 'applying' && expectReload && !reloading) { expectReload = false; fail('新しい版に入れ替えられませんでした'); } }, 8000);
  }
  function fail(msg) {
    setState('failed', { error: msg });
    if (NS.Boot) NS.Boot.finish(true);
    toast(msg + '。もう一度お試しください', 'error');
  }

  /** 水曜のメンテナンス（js/maintenance.js）：用意のできた新しい版に入れ替えて、開き直す。開き直すなら true */
  U.takeNow = async function () {
    if (U.state !== 'ready' || reloadsTooOften()) return false;
    await apply();
    return U.state === 'applying';
  };

  /** アプリのロックで開き直すとき（js/lock.js）：新しい版が待っていれば、ついでに入れ替える */
  U.reloadForLock = function () {
    const w = U.reg && U.reg.waiting;
    if (w && U.state === 'ready' && !reloadsTooOften()) {
      expectReload = true;
      autoReload = true;
      w.postMessage({ type: 'SKIP_WAITING' });
      setTimeout(() => reloadNow(true), 3000); // 入れ替わらなくても、ロックは必ずする
      return;
    }
    reloadNow(false);
  };

  /** 「今すぐ更新」を押したとき（自分で選んだので、ダイアログは閉じ、処理の途中なら確かめてから） */
  U.applyNow = async function () {
    if (U.state !== 'ready' && !U.stale) return;
    const App = NS.App;
    if (App && App.busy && App.busy()) {
      if (!(await UI.confirm('処理の途中です（AI の添削・スプリント・地図の描きかけ など）。止めて新しい版に更新しますか？', { okLabel: '更新する' }))) return;
    }
    if (NS.Tour && NS.Tour.isActive && NS.Tour.isActive() && NS.Tour.stop) NS.Tour.stop();
    document.querySelectorAll('.modal-overlay, .popover, .popmenu').forEach((m) => m.remove());
    apply({ user: true });
  };

  // ───── 下の知らせ ─────
  function showBar() {
    if (U.state !== 'ready' && !U.stale) return;
    if (!bar) {
      bar = h('div', { class: 'update-bar', role: 'status', 'aria-live': 'polite' });
      document.body.appendChild(bar);
    }
    bar.hidden = false;
    renderBar();
  }
  function hideBar() { if (bar) bar.hidden = true; }
  function renderBar() {
    if (!bar) return;
    UI.clear(bar);
    const day = U.next && U.next.date ? '（' + fmtDay(U.next.date) + '）' : '';
    UI.append(bar, [
      UI.icon('rotate', 18),
      h('span', { class: 'update-bar-text' }, U.stale ? `新しい版${day}になりました。開き直すと使えます` : `新しい版${day}があります`),
      btn('今すぐ更新', { small: true, primary: true, onClick: () => U.applyNow() }),
      btn('', { icon: 'x', small: true, ghost: true, title: 'あとで（次に開いたとき・画面に戻ってきたときに更新します）', onClick: hideBar }),
    ]);
  }

  // ───── 開いたとき・戻ってきたとき ─────
  function onResume() {
    resumedAt = Date.now();
    touched = false;
    if (launching) return;
    if (U.state === 'ready') { tryAutoApply(); return; }
    if (Date.now() - (U.lastCheck || 0) > RESUME_CHECK_GAP) U.check();
  }

  U.init = function () {
    try { const d = JSON.parse(sessionStorage.getItem(DONE_KEY) || 'null'); if (d && NS.VERSION && d.to === NS.VERSION.id) U.fresh = d; } catch (e) { /* 分からないだけ */ }
    U.supported = 'serviceWorker' in navigator && /^https?:$/.test(location.protocol);
    if (!U.supported) { launching = false; return; }
    const sw = navigator.serviceWorker;
    hadController = !!sw.controller;
    sw.addEventListener('message', onMessage);
    sw.addEventListener('controllerchange', onControllerChange);
    // 古い版のファイルがブラウザに残っていても使わないよう、サービスワーカー自身はいつもサーバーに確かめる
    const registering = sw.register(UI.swURL('./sw.js'), { updateViaCache: 'none' }).catch((e) => { console.warn(e); return null; });
    // register() の返事は、ブラウザが新しい版を取り込んでいる間は、取り込み終わるまで返らない。
    // すでに入っているときは getRegistration() ですぐに受け取り、取り込みの進み具合を読み込み画面に出せるようにする
    const quick = hadController ? sw.getRegistration().catch(() => null) : Promise.resolve(null);
    U.ready = quick.then((reg) => reg || registering).then((reg) => {
      if (!reg) return null;
      U.reg = reg;
      watch(reg);
      return reg;
    });
    // 開いたときに、新しい版があるか確かめ始める（アプリの用意と並べて進める）
    U.launchCheck = U.ready.then((reg) => (reg && hadController ? U.check() : null));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') onResume(); });
    window.addEventListener('pageshow', (e) => { if (e.persisted) onResume(); });
    ['pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, () => { touched = true; }, true));
    document.addEventListener('compositionstart', () => { composing = true; }, true);
    document.addEventListener('compositionend', () => { composing = false; }, true);
    setInterval(() => { if (document.visibilityState === 'visible') U.check(); }, PERIODIC_MS);
    // 開いたときの流れが何かで止まっても、いずれ通常の知らせに切り替える
    setTimeout(() => { if (launching) { launching = false; if (U.state === 'ready') showBar(); } }, 20000);
  };

  /**
   * 開いたとき（読み込み画面のあいだ）に呼ぶ。新しい版に入れ替えて開き直すときは true を返す
   * （そのときは読み込み画面を出したままにする）
   */
  U.atLaunch = async function () {
    if (!U.supported || !hadController) return false;
    await race(U.launchCheck, Math.max(150, LAUNCH_CHECK_MS - performance.now()));
    const reg = U.reg;
    if (!reg) return false;
    if (reg.waiting && U.state !== 'ready') await race(becameReady(reg.waiting), 1600);
    if (U.state === 'ready' || U.stale) {
      if (reloadsTooOften()) return false;
      await apply();
      return U.state === 'applying';
    }
    if (U.state !== 'downloading') return false;
    // 取り込みの途中：読み込み画面で進み具合を見せながら待つ
    const Boot = NS.Boot;
    const release = Boot ? Boot.hold() : () => {};
    if (Boot) {
      Boot.status('新しい版を取り込んでいます…');
      if (U.progress) Boot.progress(U.progress.done, U.progress.total);
    }
    const result = await new Promise((resolve) => {
      let settled = false;
      let t1 = 0;
      let t2 = 0;
      let off = () => {};
      const end = (v) => {
        if (settled) return;
        settled = true;
        launchWaiting = null;
        launchProgress = null;
        clearTimeout(t1);
        clearTimeout(t2);
        off();
        resolve(v);
      };
      launchWaiting = () => end('ready');
      launchProgress = (d, t) => { if (Boot) Boot.progress(d, t); };
      off = U.on((u) => { if (u.state === 'failed' || u.state === 'latest' || u.state === 'idle') end('failed'); });
      t1 = setTimeout(() => { if (Boot) Boot.action('今は更新しない', () => end('skip')); }, SKIP_OFFER_MS);
      t2 = setTimeout(() => end('timeout'), LAUNCH_INSTALL_MS);
      if (U.state === 'ready') end('ready');
    });
    release();
    if (result === 'ready' && U.state === 'ready') {
      await apply();
      if (U.state === 'applying') return true;
    }
    if (Boot) { Boot.action(''); Boot.progress(0, 0); Boot.status(''); }
    return false;
  };

  /** 読み込み画面を閉じたあとに呼ぶ：更新して開き直したことを知らせる・入れ替えずに開いたら下に知らせる */
  U.afterLaunch = function () {
    launching = false;
    let done = null;
    try { done = JSON.parse(sessionStorage.getItem(DONE_KEY) || 'null'); sessionStorage.removeItem(DONE_KEY); } catch (e) { done = null; }
    // 「メンテナンス中」の画面が出ているときは、その中で知らせる
    if (done && NS.VERSION && done.to === NS.VERSION.id && !(NS.Maintenance && NS.Maintenance.visible)) {
      // 変わったことのお知らせで、まだ読んでいないものがあれば、そこへ行けるようにする（小さな直しだけのときは、知らせるだけ）
      const news = NS.News && NS.News.unread().length ? { label: '変わったこと', onClick: () => NS.News.open() } : null;
      toast(NS.VERSION.date ? NS.UI.tf('新しい版（{day}）になりました', { day: fmtDay(NS.VERSION.date) }) : NS.UI.tf('新しい版になりました'), '', news);
    }
    if (U.state === 'ready') showBar();
  };

  // ───── 設定画面の「アプリの版と更新」 ─────
  U.section = function () {
    const box = h('div', { class: 'stack-sm app-version' });
    const V = NS.VERSION;
    let off = () => {};
    const render = () => {
      if (box.dataset.drawn && !box.isConnected) { off(); return; }
      box.dataset.drawn = '1';
      UI.clear(box);
      const items = [h('h3', { class: 'form-section' }, 'アプリの版と更新'),
        h('p', { class: 'small' }, V ? NS.UI.tf('この版：{day}版（{id}）', { day: fmtDay(V.date), id: V.id.slice(0, 7) }) : NS.UI.tf('この版：作業中の版')),
        NS.News ? h('div', { class: 'row' }, btn('お知らせ（変わったこと）', { icon: 'bell', class: 'update-news', onClick: () => NS.News.open() })) : null];
      if (!U.supported) {
        items.push(h('p', { class: 'muted small' }, /^https?:$/.test(location.protocol)
          ? 'このブラウザでは、自動の更新が使えません。ページを読み込み直すと新しい版になります。'
          : 'ファイルを直接開いているため、自動では新しくなりません（公開しているサイトで開くと、新しい版を自動で取り込みます）。'));
        UI.append(box, items);
        return;
      }
      const day = U.next && U.next.date ? fmtDay(U.next.date) : '';
      const p = U.progress;
      const status = {
        idle: '',
        checking: '新しい版があるか確かめています…',
        latest: '最新の版です' + (U.checkedAt ? '（' + new Date(U.checkedAt).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) + ' に確かめました）' : ''),
        downloading: '新しい版' + (day ? '（' + day + '）' : '') + 'を取り込んでいます' + (p && p.total ? `（${p.done} / ${p.total}）` : '…'),
        ready: U.stale ? '新しい版' + (day ? '（' + day + '）' : '') + 'になりました。開き直すと使えます' : '新しい版' + (day ? '（' + day + '）' : '') + 'の準備ができました',
        applying: '更新しています…',
        failed: U.error || '新しい版を取り込めませんでした',
        unreachable: '確かめられませんでした（ネットにつながっていないかもしれません）',
      }[U.state] || '';
      if (status) items.push(h('p', { class: 'small update-status' + (U.state === 'ready' ? ' ready' : '') }, status));
      items.push(h('div', { class: 'row wrap' },
        U.state === 'ready'
          ? btn('今すぐ更新', { icon: 'rotate', primary: true, onClick: () => U.applyNow() })
          : btn('新しい版を確かめる', { icon: 'rotate', disabled: U.state === 'checking' || U.state === 'downloading' || U.state === 'applying', onClick: () => U.check() })));
      items.push(h('p', { class: 'muted small' }, '新しい版は、開いたときと、ほかのアプリから戻ってきたときに自動で取り込みます（書きかけは先に保存します）。書いている途中は勝手に開き直さず、画面の下に知らせます。'));
      UI.append(box, items);
    };
    off = U.on(render);
    render();
    return box;
  };

  NS.Update = U;
})(window.Tsuzuri = window.Tsuzuri || {});
