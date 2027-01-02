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
  /**
   * 数や名前が入る言葉を、画面の言葉に直す。
   * util.js を読み込まない所（単体テストなど）でも動くように、無いときは {n} を中身に置きかえるだけにする。
   */
  const tf = (s, v) => (NS.UI && NS.UI.tf ? NS.UI.tf(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && k in v ? String(v[k]) : m)));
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
        status.textContent = tf('作品を開いています…');
        pf.form.hidden = true;
      } else close();
      resolveFn(true);
    };
    // パスワードのほかの開け方（指紋・顔、復元コード）。登録してあるときだけ出す
    const ways = h('div', { class: 'lock-ways' });
    function fillWays() {
      UI.clear(ways);
      const v = vault();
      const alts = v && v.alts ? v.alts : null;
      if (!alts || (!alts.bio && !alts.code)) { ways.hidden = true; return; }
      ways.hidden = false;
      const note = h('p', { class: 'small warn-text lock-ways-note', role: 'alert' });
      const say = (t) => { note.textContent = t || ''; };
      if (alts.bio && PK() && PK().supported()) {
        ways.appendChild(btn('指紋・顔で開く', { icon: 'unlock', primary: true, onClick: async (e) => {
          const b = e && e.currentTarget ? e.currentTarget : null;
          if (b) b.disabled = true;
          // 端末が答えないときに、ずっと待たせない：パスワードを打ち始めたら、待つのをやめる
          const ac = typeof AbortController === 'function' ? new AbortController() : null;
          const onType = () => { if (ac) { try { ac.abort(); } catch (x) { /* もう終わっている */ } } };
          document.addEventListener('input', onType, { capture: true, once: true });
          say('端末の確認を待っています。指紋や顔で確かめてください（やめるときは、下のパスワードを入れてください）');
          let ok = false;
          try {
            ok = await bioUnlock(say, ac ? ac.signal : null);
          } finally {
            document.removeEventListener('input', onType, { capture: true });
            if (b) b.disabled = false;
          }
          if (ok) onOpen();
        } }));
      }
      if (alts.code) {
        ways.appendChild(h('button', { type: 'button', class: 'link-btn', onclick: async () => {
          const code = await codeUnlock();
          if (!code) return;
          onOpen();
          afterCodeUnlock(code);
        } }, 'パスワードを忘れたとき（復元コードで開く）'));
      }
      UI.append(ways, [note, alts.bio ? h('p', { class: 'small muted lock-ways-or' }, 'うまくいかないときは、下のパスワードで開けます') : null]);
    }
    // ロックのしかた（パスワードだけ・メールアドレスのログイン）に合わせて欄を作る。ほかのタブで変えたときは、作り直す
    function build(note) {
      const login = vault() ? vault().login : null;
      titleText.textContent = login ? '夢筆にログイン' : '夢筆はロック中です';
      status.textContent = (why ? why + ' ' : '') + (login
        ? '作品は、メールアドレスとパスワードから作った鍵で暗号化して保存しています。続けるには、メールアドレスとパスワードを入れて、ログインしてください。'
        : '作品はパスワードから作った鍵で暗号化して保存しています。続けるには、パスワードを入れてください。');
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
            (vault() && vault().alts && vault().alts.code ? '復元コードを作ってあります。上の「パスワードを忘れたとき（復元コードで開く）」から、そのコードで開けます。' : '') +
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
      fillWays();
      old.destroy();
      old.form.replaceWith(pf.form);
      if (focused) { try { pf.input.focus(); } catch (e) { /* 何もしない */ } }
    }
    let pf = build();
    fillWays();
    const el = h('div', { class: 'lock-screen', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lock-title' },
      h('div', { class: 'lock-card' },
        h('img', { class: 'lock-icon', src: iconSrc(), alt: '', width: 72, height: 72, decoding: 'async' }),
        h('h1', { id: 'lock-title', class: 'lock-title' }, icon('lock', 20), titleText),
        status,
        ways,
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
  async function gate() {
    listen();
    const v = vault();
    if (v && v.on && v.altLoad) { try { await v.altLoad(); } catch (e) { console.warn(e); } }
    return showScreen({ keep: true });
  }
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
        h('li', null, 'パスワードは夢筆のために新しく決めてください。メールのパスワード（Gmail などのパスワード）は入れないでください。'),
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
      message: 'これからはパスワードだけで開くようにします。パスワードは、いまと同じものを使います。' +
        (hint ? `思い出すために残しているメールアドレスの一部（${hint}）は、消します。` : '') +
        '続けるにはいまのメールアドレスとパスワードを入れてください。',
      account: ACCOUNT,
      email: true,
      okLabel: 'パスワードだけにする',
      throttle: 'app',
      verify: async (cred) => { await v.changePassword(cred, cred.password); return true; },
    });
    if (!ok) return false;
    broadcast({ type: 'changed' });
    toast('これからはパスワードだけで開きます（メールアドレスは使いません）', 'success');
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

  // ───── 指紋・顔・画面ロックの番号で開ける／パスワードを忘れたときの「復元コード」 ─────
  /*
   * どちらも「作品の鍵を、もう1枚べつの紙で包んでおく」やり方（js/store.js の addAlt）。
   * パスワードの包み紙はそのまま残るので、指紋が使えなくなっても、パスワードで開ける。
   *  ・指紋・顔：端末のパスキーから受け取る32バイト（js/passkey.js）で包む。指紋そのものは端末から出ない
   *  ・復元コード：24文字のコード（js/secure.js の makeRecoveryCode）で包む。紙に控えて、しまっておいてもらう
   * どちらも、最初はオフ。入れるときは、説明と、2度目の確認を出す（本人の希望：
   * 「不安な方もいると思うので、入れる時は説明と、本当にしてもいいのかという2度目の確認を入れてください」）
   */
  const PK = () => NS.Passkey;
  // お試し版（練習帳）では使わない：本番の夢筆と同じアドレスなので、本物のパスキーが端末に登録されてしまうため
  const trialMode = () => !!window.OTAMESHI;

  /** この端末で、指紋・顔が使えるかを調べる（登録はしない）。{ ok, why } */
  async function bioCheck() {
    // お試し版でも、説明と2度目の確認は読めるようにする（本番と同じ所にパスキーを作らないよう、登録の直前で止める）
    if (trialMode()) return { ok: true, trial: true };
    if (!PK() || !PK().supported()) return { ok: false, why: 'このブラウザでは、指紋・顔で開く仕組みを使えません。' };
    try { return await PK().ready(); } catch (e) { return { ok: false, why: '調べられませんでした：' + errText(e) }; }
  }

  /**
   * 指紋・顔を入れる前の説明。続けるなら true。
   * 守りの強さの違い・指紋のデータがどこへも行かないこと・不安なら入れないほうがよいこと・最初はオフであることを、ここに書く
   */
  function explainBio() {
    return new Promise((resolve) => {
      let done = false;
      let close = () => {};
      const agree = h('input', { type: 'checkbox' });
      const next = h('button', { type: 'button', class: 'btn btn-primary', disabled: true, onclick: () => { done = true; resolve(true); close(); } }, '次へ');
      agree.addEventListener('change', () => { next.disabled = !agree.checked; });
      const App = NS.App;
      const body = h('div', { class: 'stack lock-explain', tabindex: '-1', dataset: { focus: 'top' } },
        h('p', null, '夢筆を開くときに、パスワードの代わりに、指紋・顔・画面ロックの番号でも開けるようにします。パスワードでも、今までどおり開けます。'),
        h('h3', { class: 'form-section' }, '守りの強さは、こう変わります'),
        h('ul', { class: 'small lock-strong' },
          h('li', null, h('strong', null, '① いちばん強い：長いパスワードだけで開く'), '（指紋・顔は入れない）。この端末を使える人でも、パスワードを知らなければ開けません。'),
          h('li', null, h('strong', null, '② 指紋・顔・画面ロックの番号でも開く'), '（これから入れる設定）。',
            'この端末のロックを外せる人は、夢筆も開けるようになります。画面ロックが4けたの番号なら、守りの強さはその番号の分だけになります。'),
          h('li', null, h('strong', null, '③ いちばん弱い：夢筆のロックをかけない'), '。この端末を使える人なら、誰でも作品を読めます。')),
        h('p', { class: 'small warn-text' }, h('strong', null, '不安な方は、入れないことをおすすめします。'),
          'だから、この設定は最初はオフになっています。パスワードを入れるのが面倒でないなら、①のままがいちばん安全です。'),
        h('h3', { class: 'form-section' }, '指紋や顔のデータについて'),
        h('ul', { class: 'small' },
          h('li', null, h('strong', null, '指紋や顔の写しは、端末の中だけで使われます。'), '夢筆にも夢筆を作った人にも送られません。夢筆が受け取るのは、その端末だけが作れる短い記号だけです。'),
          h('li', null, '夢筆はその記号で「作品の鍵」を包みます。だから、指紋で開けるようにしても、作品は暗号化されたままです。'),
          h('li', null, '端末の決まりで、指紋が合わないときは画面ロックの番号（PIN）でも開けることがあります。'),
          h('li', null, '指紋の登録を消したり、端末を初期化したり、夢筆のパスキーを消したりすると、この開け方は使えなくなります。そのときは、パスワードで開いてください。'),
          h('li', null, 'あとから、いつでもやめられます（設定のセキュリティから）。')),
        App && App.exportAll ? h('div', { class: 'row' }, btn('先にバックアップを書き出す', { icon: 'save', small: true, onClick: () => App.exportAll() })) : null,
        h('label', { class: 'check' }, agree, 'この端末のロックを外せる人は、夢筆も開けるようになることを、わかりました'),
        h('div', { class: 'row pw-actions' }, h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => close() }, 'やめる'), next));
      close = UI.modal({ title: '指紋・顔で開けるようにする', body, onClose: () => { if (!done) resolve(false); } });
    });
  }

  /** いまのパスワード（メールアドレスのログインなら、両方）を確かめて、そのまま返す */
  async function askCurrent(o) {
    const v = vault();
    const login = v ? v.login : null;
    let got = null;
    const ok = await NS.Secure.askPassword(Object.assign({
      account: ACCOUNT,
      email: !!login,
      throttle: 'app',
      verify: async (cred) => { await v.verify(cred); got = cred; return true; },
    }, o));
    return ok ? got : null;
  }

  /** 指紋・顔で開けるようにする（設定から） */
  async function bioFlow() {
    const v = vault();
    if (!v || !v.on) { toast('先にアプリのロックをかけてください', 'error'); return false; }
    const chk = await bioCheck();
    if (!chk.ok) {
      await UI.confirm((chk.why || 'この端末では使えません。') + ' パスワードでは、今までどおり開けます。', { title: '指紋・顔は使えません', okLabel: '分かりました' });
      return false;
    }
    if (!await explainBio()) return false;
    if (!await UI.confirm('指紋・顔・画面ロックの番号でも、夢筆を開けるようにします。この端末のロックを外せる人は、夢筆も開けるようになります。本当にしてもいいですか？', {
      title: 'もう一度確認します', okLabel: 'はい、設定します',
    })) return false;
    if (trialMode()) {
      await UI.confirm('お試し版では、ここまでです。指紋・顔の登録だけは、本番の夢筆でしてください（お試し版は本番と同じアドレスにあるので、ここでパスキーを作ると、本番の夢筆に残ってしまいます）。説明と確認の出かたは、いま見ていただいたとおりです。', {
        title: 'お試し版では、登録しません', okLabel: '分かりました',
      });
      return false;
    }
    const cred = await askCurrent({
      title: 'いまのパスワード',
      message: '指紋・顔を登録する前に、いまのパスワードを確かめます（この端末の持ち主だけが登録できるようにするためです）。',
      okLabel: '次へ',
    });
    if (!cred) return false;
    toast('指紋や顔の確認を始めます。画面の案内にしたがってください…');
    let made = null;
    try {
      made = await PK().create();
    } catch (e) {
      toast('登録できませんでした：' + errText(e), 'error');
      return false;
    }
    try {
      await v.addAlt('bio', cred, PK().asText(made.secret), { type: 'passkey', cid: made.id, salt: made.salt });
    } catch (e) {
      toast('登録できませんでした：' + errText(e), 'error');
      return false;
    } finally {
      if (made && made.secret) made.secret.fill(0);
    }
    broadcast({ type: 'changed' });
    toast('指紋・顔でも開けるようにしました。次に夢筆を開くときから使えます（パスワードでも開けます）', 'success');
    return true;
  }

  /** 指紋・顔で開けるのをやめる */
  async function bioOffFlow() {
    const v = vault();
    if (!v || !v.on || !v.alts.bio) return true;
    if (!await UI.confirm('これからは、パスワードだけで開くようにします。作品はそのままです。端末に登録した夢筆のパスキーは、端末の設定（パスワード マネージャー）から消せます。', {
      title: '指紋・顔で開けるのをやめる', okLabel: 'やめる',
    })) return false;
    await v.removeAlt('bio');
    broadcast({ type: 'changed' });
    toast('指紋・顔で開けるのをやめました', 'success');
    return true;
  }

  /** 復元コードを作る（作り直すときも、これ） */
  async function codeFlow() {
    const v = vault();
    if (!v || !v.on) { toast('先にアプリのロックをかけてください', 'error'); return false; }
    const again = v.alts.code;
    if (!await UI.confirm(again
      ? '新しい復元コードを作ります。前の復元コードは、この時点で使えなくなります。新しいコードを控えてください。'
      : 'パスワードを忘れたときに、夢筆を開けるようにするための、24文字のコードを作ります。コードは1度だけ画面に出します。紙に書いて、人に見られない所にしまってください。コードを持っている人は、この端末の作品を開けます。', {
      title: again ? '復元コードを作り直す' : '復元コードを作る', okLabel: again ? '作り直す' : '作る',
    })) return false;
    const cred = await askCurrent({
      title: 'いまのパスワード',
      message: '復元コードを作る前に、いまのパスワードを確かめます。',
      okLabel: '次へ',
    });
    if (!cred) return false;
    let code = '';
    try {
      code = await NS.Secure.makeRecoveryCode();
      const r = await NS.Secure.checkRecoveryCode(code);
      if (!r.ok) throw new Error('コードを作れませんでした');
      await v.addAlt('code', cred, r.code, { type: 'code' });
    } catch (e) {
      toast('復元コードを作れませんでした：' + errText(e), 'error');
      return false;
    }
    broadcast({ type: 'changed' });
    await showCode(code);
    return true;
  }

  /** 作った復元コードを、1度だけ見せる（コピー・ファイルに保存・印刷できるように） */
  function showCode(code) {
    return new Promise((resolve) => {
      let close = () => {};
      const text = '夢筆（ゆめふで）の復元コード\n\n' + code + '\n\n' +
        '・パスワードを忘れたときに、夢筆を開けるためのコードです。\n' +
        '・このコードを持っている人は、この端末の作品を開けます。人に見られない所にしまってください。\n' +
        '・作った日：' + new Date().toLocaleString('ja-JP') + '\n';
      const body = h('div', { class: 'stack', tabindex: '-1', dataset: { focus: 'top' } },
        h('p', { class: 'small' }, 'これが復元コードです。', h('strong', null, 'この画面を閉じると、二度と見られません。'), '紙に書くか、下のボタンで保存してください。'),
        h('p', { class: 'reccode' }, code),
        h('div', { class: 'row' },
          btn('コピーする', { icon: 'copy', small: true, onClick: async () => {
            try { await navigator.clipboard.writeText(code); toast('コピーしました'); } catch (e) { toast('コピーできませんでした。画面の文字を書き写してください', 'error'); }
          } }),
          btn('ファイルに保存', { icon: 'save', small: true, onClick: () => UI.download('夢筆-復元コード.txt', text) })),
        h('ul', { class: 'small' },
          h('li', null, '大文字・小文字と、間の「-」は、どちらでも構いません。'),
          h('li', null, 'このコードを持っている人は、この端末の作品を開けます。写真に撮ってSNSに載せたり、人に送ったりしないでください。'),
          h('li', null, '使うのはパスワードを忘れたときだけです。1回使っても、なくなりません。'),
          h('li', null, 'なくしたときや、人に見られたときは、設定から作り直してください（前のコードは使えなくなります）。')),
        h('div', { class: 'row pw-actions' }, h('button', { type: 'button', class: 'btn btn-primary', onclick: () => close() }, '控えました')));
      close = UI.modal({ title: '復元コード（1度だけ出します）', body, onClose: () => resolve(true) });
    });
  }

  /** 復元コードをやめる */
  async function codeOffFlow() {
    const v = vault();
    if (!v || !v.on || !v.alts.code) return true;
    if (!await UI.confirm('いまの復元コードを使えなくします。パスワードを忘れると、作品を開けなくなります（バックアップからは戻せます）。', {
      title: '復元コードをやめる', okLabel: 'やめる', danger: true,
    })) return false;
    await v.removeAlt('code');
    broadcast({ type: 'changed' });
    toast('復元コードをやめました', 'success');
    return true;
  }

  /** ロックの画面から：指紋・顔で開ける。開けたら true */
  async function bioUnlock(say, signal) {
    const v = vault();
    const how = v && v.alts ? v.alts.how.bio : null;
    if (!how || !how.cid) { if (say) say('指紋・顔はいまのロックには登録されていません。パスワードで開いてください。'); return false; }
    if (!PK() || !PK().supported()) { if (say) say('このブラウザでは、指紋・顔で開けません。パスワードで開いてください。'); return false; }
    let secret = '';
    try {
      secret = await PK().secretText(how.cid, how.salt, signal);
    } catch (e) {
      if (say) say(errText(e));
      return false;
    }
    try {
      await v.unlockAlt('bio', secret);
      NS.Secure.throttle('app').clear();
      return true;
    } catch (e) {
      if (say) say('指紋は確かめられましたが、作品の鍵を開けられませんでした。パスワードで開いてください。（' + errText(e) + '）');
      return false;
    } finally {
      secret = '';
    }
  }

  /** ロックの画面から：復元コードを入れて開ける。開けたら、新しいパスワードを決めてもらう */
  function codeUnlock() {
    return new Promise((resolve) => {
      let close = () => {};
      let busy = false;
      let done = false; // 開けたあとに close() を呼ぶので、×で閉じたときの答え（false）で上書きしないための印
      const input = h('input', { type: 'text', class: 'input', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'XXXX-XXXX-XXXX-XXXX-XXXX-XXXX' });
      const msg = h('p', { class: 'small warn-text', role: 'alert' });
      const okBtn = h('button', { type: 'button', class: 'btn btn-primary' }, '開ける');
      const say = (t) => { msg.textContent = t || ''; };
      const run = async () => {
        if (busy) return;
        const v = vault();
        const r = await NS.Secure.checkRecoveryCode(input.value);
        if (!r.ok) { say(r.msg); return; }
        busy = true;
        okBtn.disabled = true;
        say('開けています…（少し時間がかかります）');
        try {
          await v.unlockAlt('code', r.code);
          NS.Secure.throttle('app').clear();
          done = true;
          close();
          resolve(r.code);
          return;
        } catch (e) {
          say(e && e.code === 'WRONG_PASSWORD' ? 'この復元コードでは開けませんでした（作り直したあとの、古いコードかもしれません）。' : errText(e));
        } finally {
          busy = false;
          okBtn.disabled = false;
        }
      };
      okBtn.addEventListener('click', run);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } });
      const body = h('div', { class: 'stack', tabindex: '-1', dataset: { focus: 'top' } },
        h('p', { class: 'small' }, '復元コードを作ったときに控えた、24文字のコードを入れてください。大文字・小文字と「-」は、どちらでも構いません。'),
        UI.field('復元コード', input),
        msg,
        h('div', { class: 'row pw-actions' }, h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => close() }, 'やめる'), okBtn));
      close = UI.modal({ title: '復元コードで開ける', body, typing: true, onClose: () => { if (!done) resolve(false); } });
      setTimeout(() => { try { input.focus(); } catch (e) { /* 何もしない */ } }, 60);
    });
  }

  /** 復元コードで開けたあと：新しいパスワードを決めてもらう（忘れたままでは、次も開けないため） */
  async function afterCodeUnlock(code) {
    const v = vault();
    if (!v || !v.unlocked || !code) return;
    toast('復元コードで開きました。新しいパスワードを決めてください', 'success');
    const login = v.login;
    const cred = login
      ? await askLogin({ title: '新しいメールアドレスとパスワード', message: 'これからはこのメールアドレスとパスワードで開きます。メールアドレスは、どこにも送りません。', okLabel: '決める' })
      : await NS.Secure.askNewPassword({
        title: '新しいパスワード',
        message: 'これからは、このパスワードで開きます。どこにも送りません。',
        account: ACCOUNT,
        okLabel: '決める',
        warn: 'パスワードはどこにも保存されません。忘れると、復元コードがないかぎり、作品を開けなくなります。',
      });
    if (!cred) { toast('パスワードは前のままです。設定のセキュリティから、いつでも変えられます'); return; }
    try {
      await v.resetPassword('code', code, cred);
      broadcast({ type: 'changed' });
      toast('新しいパスワードにしました', 'success');
    } catch (e) {
      toast('パスワードを変えられませんでした：' + errText(e), 'error');
    }
  }

  NS.Lock = {
    init, gate, done, lockNow, check, picker, enableFlow, emailFlow, passwordOnlyFlow, disableFlow, changeFlow, IDLE_CHOICES, DEFAULT_IDLE,
    bioCheck, bioFlow, bioOffFlow, codeFlow, codeOffFlow,
    get showing() { return !!cur; },
    idleMinutes,
  };
})(window.Tsuzuri = window.Tsuzuri || {});
