if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — アプリのロック（ロックの画面・自動でロック・ほかのタブとの連絡）
 * 作品の暗号化そのものは js/store.js（どの値を暗号化するか）と js/secure.js（鍵と暗号）。ここは画面と時間を受け持つ。
 *  ・ロックをかけていると、開いたときに、作品を読み込む前にパスワードを聞く
 *  ・しばらく使わないと、自動でロックする。ほかのアプリに切り替えていた時間も数える
 *    （スマートフォンでは、裏に回るとタイマーが止まるので、最後に触った時刻と比べる）。AI の処理やスプリントの途中は、終わるまで待つ
 *  ・ロックするときは、書きかけを保存してから、ページを開き直す（メモリに残った作品や鍵を、まとめて捨てる）。
 *    保存できなかった書きかけがあるときだけは、開き直さずに画面を隠し、ロックを外したら保存し直す（書いたものを失わない）
 *  ・ほかのタブでロックしたら、こちらもロックする（BroadcastChannel）
 *  ・スマートフォンでは、裏に回したときに作品の上へ覆いをかける（アプリの切り替え画面の小さな絵に写らないように。戻ってきてロックしないときは、すぐ外す）
 *  ・パスワードを続けて間違えると、しばらく入れられない（js/secure.js の throttle）
 *  ・開き方は、「パスワードだけ」か「メールアドレスとパスワード」を選べる（あとから、もう一方に変えられる）。
 *    「メールアドレスとパスワード」なら、ロックの画面は、2つの欄を並べたログインの画面になる
 *    （サーバーはないので、この端末の中だけのログイン。メールアドレスはどこにも送らず、鍵を作る材料にする：js/secure.js）
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, btn, toast, icon } = UI;
  const REASON_KEY = 'tsuzuri.lockReason';
  const SIGNAL_KEY = 'tsuzuri.lockSignal';
  const TAB = Math.random().toString(36).slice(2);
  const DEFAULT_IDLE = 15;
  const IDLE_CHOICES = [[1, '1分'], [5, '5分'], [15, '15分'], [30, '30分'], [60, '1時間'], [0, '自動ではロックしない']];
  // パスワード管理に保存するときの名前は、前の名前のまま：保存したパスワードがそのまま候補に出るように（README「名前を「綴り」から「夢筆」に変えたこと」）
  const ACCOUNT = '綴り（アプリのロック）';
  const REASONS = {
    idle: 'しばらく使わなかったので、ロックしました。',
    manual: 'ロックしました。',
    other: 'ほかのタブ（またはウィンドウ）でロックしたので、こちらもロックしました。',
    changed: 'ほかのタブ（またはウィンドウ）でアプリのロックをかけました。続けるには、パスワードを入れてください。',
  };
  // メールアドレスでログインするときの言い方
  const REASONS_LOGIN = {
    idle: 'しばらく使わなかったので、ログアウトしました。',
    manual: 'ログアウトしました。',
    other: 'ほかのタブ（またはウィンドウ）でログアウトしたので、こちらもログアウトしました。',
    changed: 'ほかのタブ（またはウィンドウ）でログインを設定しました。',
  };

  const vault = () => (NS.Store ? NS.Store.vault : null);
  const loginOn = () => !!(vault() && vault().login);
  const reasons = () => (loginOn() ? REASONS_LOGIN : REASONS);
  let lastActive = Date.now();
  let armed = false;
  let locking = false;
  let cur = null; // 出しているロックの画面 { el, promise, close, resolve }
  let cover = null; // 作品の上にかける覆い
  let chan = null;
  let resetting = false; // この窓で「すべて消す」をして、開き直すところ（もう作品を開きに行かない）

  function idleMinutes() {
    const s = NS.App && NS.App.settings;
    const m = s && s.lockIdle != null ? +s.lockIdle : DEFAULT_IDLE;
    return Number.isFinite(m) && m >= 0 ? m : DEFAULT_IDLE;
  }
  function takeReason() {
    try { const r = sessionStorage.getItem(REASON_KEY); sessionStorage.removeItem(REASON_KEY); return r || ''; } catch (e) { return ''; }
  }
  function iconSrc() {
    const b = document.querySelector('.boot-icon');
    return b ? (b.currentSrc || b.src) : 'icons/icon-192.png';
  }

  // ───── 覆い（裏に回したとき・開き直すまでの間） ─────
  function showCover() {
    if (cover) return;
    cover = h('div', { class: 'lock-cover', 'aria-hidden': 'true' }, h('img', { class: 'lock-cover-icon', src: iconSrc(), alt: '', width: 64, height: 64 }));
    document.body.appendChild(cover);
  }
  function hideCover() { if (cover) { cover.remove(); cover = null; } }

  // ───── ロックの画面 ─────
  /**
   * ロックの画面を出し、外れたら resolve する。
   * opts.keep：外したあとも画面を残す（開いたとき：作品を開き終えるまで。done() で消す）
   * opts.reason：画面に出す理由（なければ、開き直す前に残した理由）
   */
  function showScreen(opts) {
    opts = opts || {};
    if (cur) return cur.promise;
    let resolveFn;
    const promise = new Promise((r) => { resolveFn = r; });
    // いま出ているもの（作品の画面・ダイアログなど）を隠して、触れないようにする
    const under = [...document.body.children].filter((el) => el.id !== 'boot' && el.id !== 'toast' && !el.classList.contains('lock-cover'));
    const wasInert = under.map((el) => !!el.inert);
    under.forEach((el) => { el.classList.add('lock-under'); el.inert = true; });
    const why = opts.reason || reasons()[takeReason()] || '';
    const status = h('p', { class: 'lock-sub', role: 'status' });
    const titleText = h('span', null);
    let opened = false;
    const onOpen = () => {
      opened = true;
      if (opts.keep) {
        el.classList.add('lock-opening');
        status.textContent = '作品を開いています…';
        pf.form.hidden = true;
      } else close();
      resolveFn(true);
    };
    // ロックのしかた（パスワードだけ・メールアドレスのログイン）に合わせて欄を作る。ほかのタブで変えたときは、作り直す
    function build(note) {
      const login = vault() ? vault().login : null;
      titleText.textContent = login ? '夢筆にログイン' : '夢筆はロック中です';
      status.textContent = (why ? why + ' ' : '') + (login
        ? '作品は、メールアドレスとパスワードから作った鍵で暗号化して保存しています。続けるには、メールアドレスとパスワードを入れて、ログインしてください。'
        : '作品は、パスワードから作った鍵で暗号化して保存しています。続けるには、パスワードを入れてください。');
      const f = NS.Secure.passwordForm({
        account: ACCOUNT,
        email: !!login,
        okLabel: login ? 'ログイン' : 'ロックを外す',
        throttle: 'app',
        verify: async (cred) => {
          try {
            await vault().unlock(cred);
          } catch (e) {
            if (e && e.code === 'LOGIN_CHANGED') setTimeout(() => rebuild(e.message), 0);
            throw e;
          }
          return true;
        },
        forgot: {
          label: login ? 'メールアドレスやパスワードを忘れたとき' : '',
          text: (login && login.hint ? `ログインに使うメールアドレスは「${login.hint}」です（一部だけ出しています）。` : '') +
            (login ? 'メールアドレスとパスワードは' : 'パスワードは') +
            'どこにも保存していないので、誰にも（このアプリにも）元に戻せません。バックアップのファイル（.tsuzuri.json）や、フォルダへの自動バックアップがあれば、この端末の作品をすべて消してから「バックアップから読み込む」で戻せます。',
          button: 'この端末の作品をすべて消す',
          onClick: forgotReset,
        },
      }, onOpen);
      if (note) f.say(note);
      return f;
    }
    function rebuild(note) {
      if (opened || !el.isConnected) return;
      const old = pf;
      const focused = el.contains(document.activeElement);
      pf = build(note);
      old.destroy();
      old.form.replaceWith(pf.form);
      if (focused) { try { pf.input.focus(); } catch (e) { /* 何もしない */ } }
    }
    let pf = build();
    const el = h('div', { class: 'lock-screen', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lock-title' },
      h('div', { class: 'lock-card' },
        h('img', { class: 'lock-icon', src: iconSrc(), alt: '', width: 72, height: 72, decoding: 'async' }),
        h('h1', { id: 'lock-title', class: 'lock-title' }, icon('lock', 20), titleText),
        status,
        pf.form));
    function close() {
      pf.destroy();
      el.remove();
      document.documentElement.classList.remove('is-locked');
      under.forEach((x, i) => { x.classList.remove('lock-under'); x.inert = wasInert[i]; });
      if (cur && cur.el === el) cur = null;
    }
    document.body.appendChild(el);
    document.documentElement.classList.add('is-locked');
    hideCover();
    setTimeout(() => { try { pf.input.focus(); } catch (e) { /* 何もしない */ } }, 60);
    cur = { el, promise, close, resolve: resolveFn, rebuild: () => rebuild() };
    return promise;
  }

  /** 開いたとき：ロックを外すまで待つ（外したあとも、作品を開き終えるまで画面を残す） */
  function gate() { listen(); return showScreen({ keep: true }); }
  /** 開いたときのロックの画面を消す（作品を開き終えたあと） */
  function done() { if (cur) cur.close(); }

  // ───── ロックする ─────
  /** 今すぐロックする。reason：idle（しばらく使わなかった）・manual（自分で）・other（ほかのタブで） */
  async function lockNow(reason) {
    const v = vault();
    if (!v || !v.unlocked || locking || cur) return false;
    locking = true;
    const App = NS.App;
    showCover(); // 保存して開き直すまでの間も、作品を見せない・触らせない
    if (NS.KeepAwake) NS.KeepAwake.release(); // 書く画面で画面をつけたままにしていたら、やめる（ロックの画面を出しっぱなしにしない）
    if (reason !== 'other') broadcast({ type: 'lock' });
    let saved = true;
    if (App && App.project) {
      if (App.conflict) saved = false;
      else if (App.saveState !== 'saved') {
        try { await App.saveNow(); } catch (e) { console.error(e); }
        saved = App.saveState === 'saved';
      }
    }
    if (NS.AI && NS.AI.lockKey) NS.AI.lockKey();
    if (!saved) {
      // 保存できていない書きかけ（ほかのタブと食い違っている など）は捨てない。開き直さずに隠し、外したら保存し直す
      v.lock();
      locking = false;
      const rs = reasons();
      await showScreen({ reason: (rs[reason] || rs.manual) + '（保存できていない書きかけがあるので、画面を閉じずにロックしています）' });
      if (App && App.project && !App.conflict) App.saveNow();
      return true;
    }
    try { sessionStorage.setItem(REASON_KEY, reason || 'manual'); } catch (e) { /* 理由が出ないだけ */ }
    v.lock();
    if (App) App.locking = true; // 「このサイトを離れますか？」を出さない
    if (NS.Update && NS.Update.reloadForLock) NS.Update.reloadForLock(); else location.reload();
    return true;
  }

  // ───── しばらく使わないとき ─────
  function mark() { lastActive = Date.now(); }
  function check() {
    const v = vault();
    if (!v || !v.unlocked || locking || cur) return false;
    const m = idleMinutes();
    if (!m || Date.now() - lastActive < m * 60000) return false;
    if (NS.App && NS.App.busy && NS.App.busy()) return false; // AI・スプリントなどの途中は、終わってから
    lockNow('idle');
    return true;
  }
  const touchDevice = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  function onVisibility() {
    const v = vault();
    if (document.visibilityState === 'hidden') {
      // スマートフォン・タブレット：アプリの切り替え画面に作品が写らないよう、裏に回るときに覆う
      if (v && v.unlocked && touchDevice()) showCover();
      return;
    }
    if (!check() && !locking) hideCover();
  }

  // ───── ほかのタブとの連絡 ─────
  function broadcast(msg) {
    const m = Object.assign({ tab: TAB, at: Date.now() }, msg);
    if (chan) { try { chan.postMessage(m); return; } catch (e) { /* 下で */ } }
    try { localStorage.setItem(SIGNAL_KEY, JSON.stringify(m)); } catch (e) { /* 伝えられないだけ */ }
  }
  async function onSignal(m) {
    if (!m || typeof m !== 'object' || m.tab === TAB) return;
    const v = vault();
    if (!v) return;
    if (m.type === 'lock') { lockNow('other'); return; }
    if (m.type === 'reset') { if (NS.App) NS.App.locking = true; location.reload(); return; }
    if (m.type === 'changed') await v.refresh();
  }
  /** ロックの情報が変わったとき（store.js から） */
  function onVault(what) {
    const v = vault();
    if (!v || resetting) return; // すべて消して開き直すところ：画面を閉じて作品を開きに行くと、開き直したあとに出す知らせを先に使ってしまう
    // ほかのタブでロックをやめた・すべて消した：もう聞くことはないので、ロックの画面を閉じる（開いたときの画面なら、そのまま作品を開く）
    if ((what === 'off' || what === 'reset') && cur) { const c = cur; c.close(); c.resolve(true); }
    // ほかのタブでメールアドレスのログインにした（またはメールアドレスを変えた）：ロックの画面の欄を出し直す
    if (what === 'login' && cur && cur.rebuild) cur.rebuild();
    if (!armed) return; // ここから先は、作品を開き終えてから
    if ((what === 'on' || what === 'need-unlock') && v.locked && !cur && !locking) {
      showScreen({ reason: what === 'on' ? reasons().changed : '' }).then(() => {
        const App = NS.App;
        if (App && App.project && !App.conflict && App.saveState !== 'saved') App.saveNow();
      });
    }
    if (NS.App && NS.App.onVaultChange) NS.App.onVaultChange(what);
  }

  /** ほかのタブの知らせを聞き始める（開いたときのロックの画面からも聞く。何度呼んでも1回だけ） */
  let listening = false;
  function listen() {
    if (listening) return;
    listening = true;
    if (typeof BroadcastChannel === 'function') {
      try { chan = new BroadcastChannel('tsuzuri-lock'); chan.onmessage = (e) => onSignal(e.data); } catch (e) { chan = null; }
    }
    window.addEventListener('storage', (e) => {
      if (e.key === SIGNAL_KEY && e.newValue) { try { onSignal(JSON.parse(e.newValue)); } catch (er) { /* 何もしない */ } }
    });
    const v = vault();
    if (v) v.listen(onVault);
  }

  /** 作品を開き終えたあとに呼ぶ（触った時刻を数え始め、ほかのタブの知らせを聞き始める） */
  function init() {
    if (armed) return;
    armed = true;
    ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((t) => window.addEventListener(t, mark, { capture: true, passive: true }));
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', (e) => { if (e.persisted) onVisibility(); });
    setInterval(check, 15000);
    listen();
    if (takeReason() === 'reset') toast('この端末の作品をすべて消しました。バックアップのファイルがあれば「バックアップから読み込む」で戻せます', '', null);
  }

  // ───── 設定から：開き方を選んでかける・やめる・パスワードを変える・もう一方の開き方にする ─────
  /**
   * 開き方を選ぶ札（設定のセキュリティに置く）：パスワードだけ／メールアドレスとパスワード。
   * 前はメールアドレスのほうだけが目立つボタンだったので、同じ大きさの札を並べ、どちらも選べることがひと目で分かるようにした（本人の希望）。
   * メールアドレスを入れたくない人が迷わないよう、いらないほうを先に置く。何に使うか・どこにも送らないことも、選ぶ前に読めるように書く
   * （GOV.UK Design System「Email addresses」：何に使うのかをはっきり書く。「Radios」：先に選んでおかない）
   */
  function picker(after) {
    const wbr = () => h('wbr');
    const card = (ic, title, hint, email) => h('button', { type: 'button', class: 'lock-pick-card', onclick: async () => { if (await enableFlow({ email }) && after) after(); } },
      icon(ic, 22),
      h('span', { class: 'lock-pick-text' }, h('strong', null, title), h('span', { class: 'small' }, hint)),
      icon('right', 18));
    return h('div', { class: 'lock-pick', role: 'group', 'aria-labelledby': 'lock-pick-title' },
      h('p', { id: 'lock-pick-title', class: 'lock-pick-title' }, '開くときに入れるものを、選んでください'),
      card('lock', 'パスワードだけ', 'メールアドレスは使いません', false),
      card('user', ['メールアドレスと', wbr(), 'パスワード'], 'ほかのアプリのログインと同じ形です。メールアドレスは、どこにも送りません', true),
      h('p', { class: 'lock-pick-note small' }, icon('shield', 16), h('span', null, '夢筆にはサーバーがありません。どちらを選んでも、入れたものは、作者にも、ほかの人にも届きません。あとから、もう一方に変えられます。')));
  }

  /** ロックをかける前の説明（忘れたときのこと）。続けるなら true。email：メールアドレスとパスワードのログインの説明 */
  function explain(email) {
    return new Promise((resolve) => {
      let done = false;
      let close = () => {};
      const agree = h('input', { type: 'checkbox' });
      const next = h('button', { type: 'button', class: 'btn btn-primary', disabled: true, onclick: () => { done = true; resolve(true); close(); } }, '次へ');
      agree.addEventListener('change', () => { next.disabled = !agree.checked; });
      const App = NS.App;
      const items = email ? [
        h('li', null, h('strong', null, 'メールアドレスは、どこにも送りません。'), '夢筆にはサーバーがないので、作者にも届きません。この端末の中だけのログインです。確認のメールや、パスワードを決め直すためのメールも届きません。'),
        h('li', null, 'この端末の作品を、すべて暗号化して保存します。暗号化とは、鍵がないと読めない形にすることです。'),
        h('li', null, 'しばらく使わないと、自動でログアウトします（時間は設定で変えられます）。'),
        h('li', null, '端末に残すのは、思い出すためのメールアドレスの一部（t•••@g•••.com のような形）だけです。パスワードは、どこにも保存しません。'),
        h('li', null, 'パスワードは、夢筆のために新しく決めてください。メールのパスワード（Gmail などのパスワード）は入れないでください。'),
      ] : [
        h('li', null, h('strong', null, 'パスワードは、どこにも送らず、どこにも保存しません。'), '夢筆にはサーバーがないので、作者にも届きません。この端末の中だけで確かめます。'),
        h('li', null, 'この端末の作品を、すべて暗号化して保存します。暗号化とは、鍵がないと読めない形にすることです。'),
        h('li', null, 'しばらく使わないと、自動でロックします（時間は設定で変えられます）。'),
      ];
      const body = h('div', { class: 'stack lock-explain', tabindex: '-1', dataset: { focus: 'top' } },
        h('p', null, email
          ? '夢筆を開くたびに、メールアドレスとパスワードを同じ画面で入れて、ログインします。'
          : '夢筆を開くたびに、パスワードを入れます。メールアドレスは使いません。'),
        h('ul', { class: 'small' }, items),
        h('p', { class: 'small warn-text' }, h('strong', null, email
          ? 'メールアドレスかパスワードのどちらかを忘れると、この端末の作品は誰にも（このアプリにも）開けなくなります。'
          : 'パスワードを忘れると、この端末の作品は誰にも（このアプリにも）開けなくなります。'), '念のため、先にバックアップを書き出しておいてください。'),
        App && App.exportAll ? h('div', { class: 'row' }, btn('先にバックアップを書き出す', { icon: 'save', small: true, onClick: () => App.exportAll() })) : null,
        h('label', { class: 'check' }, agree, email ? 'どちらかを忘れると作品を開けなくなることを、わかりました' : '忘れると作品を開けなくなることを、わかりました'),
        h('div', { class: 'row pw-actions' }, h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => close() }, 'やめる'), next));
      close = UI.modal({ title: email ? 'メールアドレスも使って開く' : 'パスワードだけで開く', body, onClose: () => { if (!done) resolve(false); } });
    });
  }
  const errText = (e) => (e && e.message ? e.message : String(e));
  /** ログインのメールアドレスとパスワードを決める画面（同じ画面に、メールアドレス・パスワード・確認の欄を並べる） */
  function askLogin(o) {
    return NS.Secure.askNewPassword(Object.assign({
      email: true,
      warn: 'メールアドレスとパスワードは、どこにも送らず、そのままの形では保存しません。どちらかを忘れると、この端末の作品は誰にも（このアプリにも）開けなくなります。パスワードを覚えるアプリなどに控えてください。',
    }, o));
  }

  /** ロックをかける。opts.email：メールアドレスとパスワードでログインする形にする */
  async function enableFlow(opts) {
    const email = !!(opts && opts.email);
    const v = vault();
    if (!v || !v.available) { toast('このブラウザでは、作品を暗号化して保存できません', 'error'); return false; }
    if (v.on) return true;
    if (!await explain(email)) return false;
    const pw = email
      ? await askLogin({
        title: 'メールアドレスとパスワード',
        message: 'ふだん使っているメールアドレスで構いません（どこにも送りません）。パスワードは、夢筆のために新しく決めてください（メールのパスワードは入れないでください）。',
        okLabel: 'ログインを設定する',
      })
      : await NS.Secure.askNewPassword({
        title: 'アプリのロックのパスワード',
        message: '夢筆を開くときに入れるパスワードです。どこにも送りません。作品は、このパスワードから作った鍵で暗号化して保存します。',
        account: ACCOUNT,
        okLabel: 'ロックをかける',
        warn: 'パスワードはどこにも保存されません。忘れると、この端末の作品は誰にも（このアプリにも）開けなくなります。パスワードを覚えるアプリなどに控えてください。',
      });
    if (!pw) return false;
    const App = NS.App;
    try { if (App && App.project && App.saveState !== 'saved' && !App.conflict) await App.saveNow(); } catch (e) { /* 下で暗号化する */ }
    toast('作品を暗号化しています…');
    try {
      await v.enable(pw);
    } catch (e) {
      toast((email ? 'ログインを設定できませんでした：' : 'ロックをかけられませんでした：') + errText(e), 'error');
      return false;
    }
    NS.Secure.throttle('app').clear();
    broadcast({ type: 'changed' });
    mark();
    // パスワードなしで保存していた AI の APIキーも、作品と同じ鍵で暗号化する（ロックしても、キーだけ読めてしまわないように）
    let movedKey = false;
    try { if (NS.AI && NS.AI.keyWhere && NS.AI.keyWhere() === 'local') movedKey = await NS.AI.moveKeyToVault(); } catch (e) { console.warn(e); }
    toast((email ? 'ログインを設定しました（メールアドレスとパスワード）。作品は暗号化して保存しています' : 'アプリのロックをかけました。作品は暗号化して保存しています') +
      (movedKey ? '（パスワードなしで保存していたAIのAPIキーも、暗号化しました）' : ''), 'success');
    return true;
  }

  /** パスワードだけのロックを、メールアドレスとパスワードのログインに変える（ロックをかけていなければ、ログインを設定する） */
  async function emailFlow() {
    const v = vault();
    if (!v || !v.on) return enableFlow({ email: true });
    if (v.login) return true;
    let oldPw = null;
    const ok = await NS.Secure.askPassword({
      title: 'メールアドレスありに変える',
      message: 'いまのパスワードを入れてください。次の画面で、ログインに使うメールアドレスとパスワードを決めます。メールアドレスは、どこにも送りません。',
      account: ACCOUNT,
      okLabel: '次へ',
      throttle: 'app',
      verify: async (pw) => { await v.verify(pw); oldPw = pw; return true; },
    });
    if (!ok) return false;
    const cred = await askLogin({
      title: 'メールアドレスとパスワード',
      message: 'これからは、夢筆を開くたびに、メールアドレスとパスワードを同じ画面で入れてログインします。メールアドレスはどこにも送りません（この端末の中だけのログインです）。パスワードは、いまのままでも、新しくしても構いません（メールのパスワードは入れないでください）。作品は暗号化し直さず、鍵を包み直すだけなので、すぐに終わります。',
      okLabel: 'ログインにする',
    });
    try {
      if (!cred) return false;
      await v.changePassword(oldPw, cred);
    } catch (e) {
      toast('ログインにできませんでした：' + errText(e), 'error');
      return false;
    } finally {
      oldPw = null;
    }
    broadcast({ type: 'changed' });
    toast('メールアドレスとパスワードでログインするようにしました', 'success');
    return true;
  }

  /**
   * メールアドレスとパスワードのログインを、パスワードだけのロックに変える。
   * パスワードは、いまのものをそのまま使う（新しく決め直さなくてよいので、画面は1つで済み、打ち間違えて開けなくなることもない）。
   * 思い出すために残していたメールアドレスの一部も、ロックの情報から消える（js/secure.js の rewrap が、新しい情報に入れない）
   */
  async function passwordOnlyFlow() {
    const v = vault();
    if (!v || !v.on) return enableFlow();
    if (!v.login) return true;
    const hint = v.login.hint;
    const ok = await NS.Secure.askPassword({
      title: 'メールアドレスなしに変える',
      message: 'これからは、パスワードだけで開くようにします。パスワードは、いまと同じものを使います。' +
        (hint ? `思い出すために残しているメールアドレスの一部（${hint}）は、消します。` : '') +
        '続けるには、いまのメールアドレスとパスワードを入れてください。',
      account: ACCOUNT,
      email: true,
      okLabel: 'パスワードだけにする',
      throttle: 'app',
      verify: async (cred) => { await v.changePassword(cred, cred.password); return true; },
    });
    if (!ok) return false;
    broadcast({ type: 'changed' });
    toast('これからは、パスワードだけで開きます（メールアドレスは使いません）', 'success');
    return true;
  }

  async function disableFlow() {
    const v = vault();
    if (!v || !v.on) return true;
    const login = v.login;
    const AI = NS.AI;
    const keyInVault = !!(AI && AI.keyWhere && AI.keyWhere() === 'vault');
    let keyNote = '';
    const r = await NS.Secure.askPassword({
      title: login ? 'ログインをやめる' : 'アプリのロックをやめる',
      message: (login
        ? '作品の暗号化を元に戻して、ログインしなくても開けるようにします。続けるには、メールアドレスとパスワードを入れてください。'
        : '作品の暗号化を元に戻して、パスワードなしで開けるようにします。続けるには、いまのパスワードを入れてください。') +
        (keyInVault ? 'アプリのロックで守っているAIのAPIキーは、同じパスワードで守ったまま残します' + (login ? '（AIを使うときに、パスワードだけを聞きます）。' : '。') : ''),
      account: ACCOUNT,
      email: !!login,
      okLabel: login ? 'ログインをやめる' : 'ロックをやめる',
      throttle: 'app',
      verify: async (cred) => {
        if (AI && AI.keyWhere && AI.keyWhere() === 'vault') {
          // アプリのロックの鍵がなくなると開けなくなるので、先に同じパスワードでしまい直す（パスワードを確かめてから）
          await v.verify(cred);
          keyNote = await AI.moveKeyOutOfVault(typeof cred === 'string' ? cred : cred.password);
        }
        await v.disable(cred);
        return true;
      },
    });
    if (!r) return false;
    broadcast({ type: 'changed' });
    toast((login ? 'ログインをやめました（作品は暗号化せずに保存します）' : 'アプリのロックをやめました（作品は暗号化せずに保存します）') +
      (keyNote === 'locked' ? '。AIのAPIキーは、同じパスワードで守っています（AIを使うときに聞きます）' : keyNote === 'removed' ? '。開けなかったAIのAPIキーは消しました' : ''));
    return true;
  }

  /** パスワードを変える（メールアドレスのログインなら、メールアドレスとパスワードを変える） */
  async function changeFlow() {
    const v = vault();
    if (!v || !v.on) return false;
    const login = v.login;
    const S = NS.Secure;
    let oldCred = null;
    const ok = await S.askPassword({
      title: login ? 'メールアドレス・パスワードを変える' : 'パスワードを変える',
      message: login ? 'いまのメールアドレスとパスワードを入れてください。' : 'いまのパスワードを入れてください。',
      account: ACCOUNT,
      email: !!login,
      okLabel: '次へ',
      throttle: 'app',
      verify: async (cred) => { await v.verify(cred); oldCred = cred; return true; },
    });
    if (!ok) return false;
    const cred = login
      ? await askLogin({
        title: '新しいメールアドレスとパスワード',
        message: 'メールアドレスだけ、またはパスワードだけを変えても構いません（変えないほうは、同じものを入れてください）。作品は暗号化し直さず、鍵を包み直すだけなので、すぐに終わります。',
        emailValue: S.normEmail(oldCred.email),
        okLabel: 'これに変える',
      })
      : await S.askNewPassword({
        title: '新しいパスワード',
        message: '作品は暗号化し直さず、鍵を新しいパスワードで包み直すだけなので、すぐに終わります。',
        account: ACCOUNT,
        okLabel: 'このパスワードにする',
      });
    let done = 'パスワードを変えました';
    try {
      if (!cred) return false;
      if (login) {
        const sameEmail = S.normEmail(oldCred.email) === S.normEmail(cred.email);
        const samePw = S.normPw(oldCred.password) === S.normPw(cred.password);
        if (sameEmail && samePw) { toast('メールアドレスもパスワードも前と同じなので、変えませんでした'); return false; }
        done = sameEmail ? 'パスワードを変えました' : samePw ? 'メールアドレスを変えました' : 'メールアドレスとパスワードを変えました';
      }
      await v.changePassword(oldCred, cred);
    } catch (e) {
      toast((login ? '変えられませんでした：' : 'パスワードを変えられませんでした：') + errText(e), 'error');
      return false;
    } finally {
      oldCred = null;
    }
    broadcast({ type: 'changed' });
    toast(done, 'success');
    return true;
  }

  /** パスワードを忘れたとき：この端末の作品をすべて消して、やり直す */
  async function forgotReset() {
    if (!await UI.confirm('この端末にある夢筆の作品（本文・設定資料・アイデア・プロット・地図・ごみ箱）を、すべて消します。消したものは元に戻せません。バックアップのファイルがあれば、あとで「バックアップから読み込む」で戻せます。', { title: '作品をすべて消す', okLabel: '消す', danger: true })) return false;
    const typed = await UI.prompt('本当に消しますか？', '', { message: '消すときは「すべて消す」と入れてください。', okLabel: '消す' });
    if (typed == null) return false;
    if (typed.trim() !== 'すべて消す') { toast('入れた文字が違うので、消すのをやめました'); return false; }
    resetting = true;
    try {
      await vault().reset();
    } catch (e) {
      resetting = false;
      console.error(e);
      toast('消せませんでした：' + ((e && e.message) || e), 'error');
      return false;
    }
    // アプリのロックで守っていた AI の APIキーも、もう開けないので消す
    try { if (NS.AI && NS.AI.keyWhere && NS.AI.keyWhere() === 'vault') NS.AI.removeKey(); } catch (e) { /* 何もしない */ }
    NS.Secure.throttle('app').clear();
    broadcast({ type: 'reset' });
    try { sessionStorage.setItem(REASON_KEY, 'reset'); } catch (e) { /* 何もしない */ }
    if (NS.App) NS.App.locking = true;
    location.reload();
    return true;
  }

  NS.Lock = {
    init, gate, done, lockNow, check, picker, enableFlow, emailFlow, passwordOnlyFlow, disableFlow, changeFlow, IDLE_CHOICES, DEFAULT_IDLE,
    get showing() { return !!cur; },
    idleMinutes,
  };
})(window.Tsuzuri = window.Tsuzuri || {});
