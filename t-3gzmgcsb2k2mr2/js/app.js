if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — アプリ本体（起動・画面切り替え・保存・設定・書き出し）
 */
(function (NS) {
  'use strict';
  const { h, icon, btn, toast, modal, clear, UI } = Object.assign({ UI: NS.UI }, NS.UI);
  const Store = NS.Store;
  NS.Views = NS.Views || {};

  const DEFAULT_SETTINGS = {
    theme: 'auto',
    font: 'serif',
    fontSize: 17,
    lineHeight: 1.9,
    rules: {},
    consistency: {},
    maxSentenceLength: 100,
    maxCommas: 4,
    endingRepeat: 3,
    aiModel: 'claude-opus-5-5',
    aiEffort: 'medium',
    fullSpace: true,
    pcForm: false, // スマートフォンでも、パソコンと同じ並べ方にする（js/shape.js）
    orient: '', // 画面の向き：'' は端末に合わせる、'portrait' は縦画面、'landscape' は横画面（js/shape.js）
    keepAwake: true, // 書く画面では、画面を暗くしない（最後に触れてから 5 分まで。js/keepawake.js）
    backupLock: true,
    netDict: true,
    immersive: true, // 全画面：true はホーム画面のアプリで開いたとき・'always' はいつも・false はしない（js/immersive.js の mode）
    hand: '', // 持つ手：'' は今までの並び・'right' は右手・'left' は左手（js/hand.js）
    lockIdle: 15, // アプリのロック：使わない時間がこれだけ続いたら自動でロック（分。0 は自動ではロックしない）
  };

  const ROUTES = [
    { id: 'home', label: '作品', icon: 'home' },
    { id: 'write', label: '執筆', icon: 'pen' },
    { id: 'lore', label: '設定資料', icon: 'users' },
    { id: 'ideas', label: 'アイデア', icon: 'bulb' },
    { id: 'plot', label: 'プロット', icon: 'columns' },
    { id: 'map', label: '地図', icon: 'map' },
  ];

  const App = {
    project: null,
    settings: Object.assign({}, DEFAULT_SETTINGS, UI.lsGet('tsuzuri.settings', {})),
    route: null,
    params: {},
    current: null,
    saveState: 'saved',
  };

  // ───── 設定 ─────
  App.saveSettings = function () {
    UI.lsSet('tsuzuri.settings', App.settings);
    App.applySettings();
  };
  App.applySettings = function () {
    const root = document.documentElement;
    // 色（data-theme）と、上の帯の色（theme-color）をそろえて替える
    if (NS.Boot) NS.Boot.applyTheme(App.settings.theme);
    else if (App.settings.theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', App.settings.theme);
    root.style.setProperty('--editor-font', App.settings.font === 'sans' ? 'var(--font-sans)' : 'var(--font-serif)');
    root.style.setProperty('--editor-size', App.settings.fontSize + 'px');
    root.style.setProperty('--editor-lh', String(App.settings.lineHeight));
  };

  // ───── 文章を書く欄：スペースキーで全角の空白 ─────
  // 和文では、段落頭の字下げや文中の「！」「？」の後の空白は全角（　）にするのが基本（W3C「日本語組版処理の要件」）。
  // ところが日本語入力をオフにしているときや、スマホの多くのキーボードでは半角の空白が入る。
  // そこで、文章を書く欄（複数行の欄）では、キーで打った半角の空白を全角に置き換える。
  //  ・英数字のすぐ後（New York・Mr. Smith）は欧文の語の区切りなので半角のまま
  //  ・Shift＋スペースは、いつでも半角
  //  ・変換中（未確定の文字があるとき）のスペースは変換キーなので触らない（InputEvent.isComposing）
  //  ・貼り付けた文や、置換・添削の直しでアプリが入れる文字は変えない（添削の「和文中の半角スペース」で知らせる）
  // beforeinput を止めて insertText で入れ直すので、Ctrl+Z の「元に戻す」は1回で戻る。
  const FULL_SPACE = '　';
  App.fullSpaceTarget = (el) => !!el && el.tagName === 'TEXTAREA' && !el.readOnly && !el.disabled && !el.hasAttribute('data-halfspace');
  App.wantsHalfSpace = (text, pos) => /[A-Za-z0-9][.,;:!?'")\]]?$/.test(String(text).slice(Math.max(0, pos - 2), pos));
  let spaceWithShift = false;
  const isSpaceKey = (e) => e.key === ' ' || e.code === 'Space';
  function installFullSpace() {
    document.addEventListener('keydown', (e) => { spaceWithShift = isSpaceKey(e) && e.shiftKey; }, true);
    document.addEventListener('keyup', (e) => { if (isSpaceKey(e) || e.key === 'Shift') spaceWithShift = false; }, true);
    document.addEventListener('beforeinput', (e) => {
      if (e.inputType !== 'insertText' || e.data !== ' ' || e.isComposing || !e.cancelable) return;
      if (App.settings.fullSpace === false || spaceWithShift || App.programmaticInput > 0) return;
      // 作品の言葉が英語・韓国語のときは、全角の空白を入れない（単語の区切りに半角を使うため）
      if (NS.WorkLang && App.project && !NS.WorkLang.fullSpace(NS.WorkLang.of(App.project))) return;
      const ta = e.target;
      if (!App.fullSpaceTarget(ta) || App.wantsHalfSpace(ta.value, ta.selectionStart)) return;
      e.preventDefault();
      const before = ta.value;
      let ok = false;
      try { ok = document.execCommand('insertText', false, FULL_SPACE); } catch (err) { ok = false; }
      if (!ok || ta.value === before) {
        ta.setRangeText(FULL_SPACE, ta.selectionStart, ta.selectionEnd, 'end');
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      }
    }, true);
  }

  // ───── 保存 ─────
  // 同じ作品を別のタブでも開いているとき、黙って上書きし合わないよう知らせ合う
  const TAB_ID = Math.random().toString(36).slice(2);
  let editVersion = 0;
  const doSave = async () => {
    if (!App.project) return;
    if (App.conflict) { App.setSaveState('conflict'); return; }
    const version = editVersion;
    App.setSaveState('saving');
    try {
      updateLog(App.project);
      await Store.saveProject(App.project);
      if (NS.AutoBackup) NS.AutoBackup.onSaved(App.project);
      UI.lsSet('tsuzuri.current', App.project.id);
      UI.lsSet('tsuzuri.saved', { id: App.project.id, tab: TAB_ID, at: App.project.updatedAt });
      // 保存中に書き足された分があれば、まだ「編集中」のまま（このあと続けて保存される）
      App.setSaveState(version === editVersion ? 'saved' : 'dirty');
    } catch (e) {
      // アプリのロック中（ほかのタブでロックをかけた など）：書きかけは残しておき、ロックを外したら保存する（js/lock.js）
      if (e && e.code === 'LOCKED') { App.setSaveState('dirty'); return; }
      console.error(e);
      App.setSaveState('error');
      // 容量が足りないときは、何をすればよいかを伝える（大きな画像が原因になりやすい）
      const full = e && (e.name === 'QuotaExceededError' || /quota|容量/i.test(String(e.message || '')));
      toast(full ? '保存の容量が足りません。生物の絵など大きな画像を外すか、バックアップを書き出してから使っていない作品をごみ箱から消してください' : '保存できませんでした：' + (e && e.message ? e.message : e), 'error');
    }
  };
  const saveDebounced = UI.debounce(doSave, 700);
  App.touch = function () {
    editVersion++;
    App.setSaveState(App.conflict ? 'conflict' : 'dirty');
    saveDebounced();
  };

  function onOtherTabSaved(info) {
    if (!info || info.tab === TAB_ID || !App.project || info.id !== App.project.id) return;
    if (App.conflict) return;
    App.conflict = true;
    App.setSaveState('conflict');
    showConflict();
  }

  function showConflict() {
    let bar = document.getElementById('conflict-bar');
    if (bar) bar.remove();
    bar = h('div', { id: 'conflict-bar', class: 'conflict-bar', role: 'alert' },
      h('span', null, 'この作品は別のタブ（またはウィンドウ）で更新されました。このタブの自動保存を止めています。'),
      btn('最新の内容を読み込む', { small: true, primary: true, onClick: async () => {
        const id = App.project.id;
        const p = await readWork(id);
        if (!p) return;
        // 先に今の画面を閉じる（閉じるときの書き戻しは、保存停止中なので保存されない）
        if (App.current && App.current.unmount) { try { App.current.unmount(); } catch (e) { console.error(e); } }
        App.current = null;
        saveDebounced.cancel();
        App.conflict = false;
        bar.remove();
        {
          App.project = p;
          editVersion++;
          App.setSaveState('saved');
          const r = parseHash();
          render(r.route, r.params);
          toast('最新の内容を読み込みました');
        }
      } }),
      btn('このタブの内容で上書きする', { small: true, ghost: true, onClick: async () => {
        App.conflict = false;
        bar.remove();
        await App.saveNow();
        toast('このタブの内容で保存しました');
      } }));
    document.body.appendChild(bar);
  }
  App.saveNow = async function () {
    saveDebounced.cancel();
    await doSave();
  };
  App.setSaveState = function (s) {
    App.saveState = s;
    const el = document.getElementById('save-state');
    if (!el) return;
    // 打つたびに呼ばれるので、変わったときだけ書き換える（同じ文字でも書き換えると、画面の上の段を組み直す）
    // textContent は UI.h を通らないので、ここで画面の言葉に直す（英語などでも日本語のまま出ていた）
    const label = NS.UI.tf({ saved: '保存済み', saving: '保存中…', dirty: '編集中', error: '保存エラー', conflict: '保存を停止中' }[s] || '');
    if (el.dataset.state !== s) el.dataset.state = s;
    if (el.textContent !== label) el.textContent = label;
  };

  function updateLog(p) {
    const total = Store.totalChars(p);
    const d = UI.today();
    if (!p.log[d]) {
      const keys = Object.keys(p.log).sort();
      const prev = keys.length ? p.log[keys[keys.length - 1]].last : total;
      p.log[d] = { start: prev, last: total };
    } else {
      p.log[d].last = total;
    }
    const keys = Object.keys(p.log).sort();
    while (keys.length > 120) delete p.log[keys.shift()];
  }

  App.todayWritten = function () {
    const p = App.project;
    if (!p) return 0;
    const d = p.log[UI.today()];
    if (!d) return 0;
    return Math.max(0, d.last - d.start);
  };

  /**
   * 締め切りまでのペース。goal：{ total, deadline: 'YYYY-MM-DD' }、written：今の字数、log：日ごとの記録（なくてもよい）
   * 戻り値：{ daysLeft, remaining, perDay, recent（最近7日の1日平均）, etaDays, late, done, free（作品の目標の字数がない：残りの日数だけを出す） } か null（締め切りなし）
   */
  App.pace = function (goal, written, log) {
    if (!goal || !/^\d{4}-\d{2}-\d{2}$/.test(goal.deadline || '')) return null;
    const day = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
    const daysLeft = day(goal.deadline) - day(UI.today()) + 1; // 今日も数える
    const remaining = Math.max(0, (goal.total || 0) - (written || 0));
    let recent = null;
    if (log) {
      let sum = 0;
      const t = day(UI.today());
      Object.keys(log).forEach((k) => { if (/^\d{4}-\d{2}-\d{2}$/.test(k) && t - day(k) < 7 && t - day(k) >= 0) sum += Math.max(0, (log[k].last || 0) - (log[k].start || 0)); });
      recent = Math.round(sum / 7);
    }
    const free = !(goal.total > 0);
    return {
      deadline: goal.deadline, daysLeft, remaining, free, done: !free && remaining <= 0, late: daysLeft <= 0 && (free || remaining > 0),
      perDay: daysLeft > 0 ? Math.ceil(remaining / daysLeft) : remaining,
      recent, etaDays: recent ? Math.ceil(remaining / recent) : null,
    };
  };
  /** ペースの文（統計・作品一覧で使う） */
  App.paceText = function (pc) {
    if (!pc) return '';
    const [, mm, dd] = pc.deadline.split('-').map(Number);
    const when = UI.tf('{m}月{d}日', { m: mm, d: dd });
    if (pc.done) return `締め切り（${when}）までに、目標の字数に届いています`;
    if (pc.free) return pc.late ? `締め切り（${when}）を過ぎています` : `締め切り（${when}）まであと${pc.daysLeft}日。「作品の目標（字）」を入れると、1日に何字書けば間に合うかも出ます`;
    if (pc.late) return `締め切り（${when}）を過ぎています。残り${UI.fmtNum(pc.remaining)}字`;
    let t = `締め切り（${when}）まであと${pc.daysLeft}日。残り${UI.fmtNum(pc.remaining)}字は、1日${UI.fmtNum(pc.perDay)}字で間に合います`;
    if (pc.recent != null) {
      if (pc.recent <= 0) t += '。最近7日はまだ書いていません';
      else t += `。最近7日の平均は1日${UI.fmtNum(pc.recent)}字${pc.etaDays > pc.daysLeft ? `（このままだと約${pc.etaDays}日かかります）` : '（このままで間に合います）'}`;
    }
    return t;
  };

  // ───── 作品の切り替え ─────
  App.openProject = async function (id, route) {
    if (App.conflict) {
      if (!(await UI.confirm('別のタブで更新されたため、このタブの変更は保存されていません。このタブの変更を破棄して開きますか？', { danger: true, okLabel: '破棄して開く' }))) return;
      App.conflict = false;
      const bar = document.getElementById('conflict-bar');
      if (bar) bar.remove();
    }
    if (App.project && App.saveState !== 'saved') await App.saveNow();
    const p = await readWork(id);
    if (!p) return;
    App.project = p;
    UI.lsSet('tsuzuri.current', p.id);
    renderChrome();
    App.navigate(route || 'write');
  };

  /** 作品を読む。読めなければ、わけと、できることを知らせて null（ロック中なら、ロックの画面が出る） */
  async function readWork(id) {
    let why = 'gone';
    try {
      const p = await Store.loadProject(id);
      if (p) return p;
    } catch (e) {
      if (e && e.code === 'LOCKED') return null;
      why = Store.trouble(e);
      console[why ? 'warn' : 'error'](e);
      if (!why) { toast('作品を開けませんでした：' + ((e && e.message) || e), 'error'); return null; }
    }
    const row = (await Store.listProjects()).find((x) => x.id === id);
    if (row && NS.Maintenance) NS.Maintenance.cannot(row.title, why); else toast('作品が見つかりません', 'error');
    return null;
  }

  App.createProject = async function (title) {
    const p = Store.newProject(title);
    await Store.saveProject(p);
    await App.openProject(p.id, 'write');
  };

  /** 作品をごみ箱へ移す（確かめるのは呼ぶ側）。開いている作品なら、保存してから閉じる。30日間は戻せる */
  App.trashProject = async function (id) {
    const meta = (await Store.listProjects()).find((m) => m.id === id);
    const title = (meta && meta.title) || (App.project && App.project.id === id ? App.project.title : '');
    if (App.project && App.project.id === id) {
      if (App.saveState !== 'saved') await App.saveNow();
      App.project = null;
      renderChrome();
    }
    try { await Store.deleteProject(id); } catch (e) {
      if (e && e.code === 'LOCKED') return;
      const why = Store.trouble(e);
      console[why ? 'warn' : 'error'](e);
      if (why && NS.Maintenance) NS.Maintenance.cannot(title, why); else toast('ごみ箱に移せませんでした：' + ((e && e.message) || e), 'error');
      return;
    }
    if (App.route === 'home') render('home', {}); else if (!App.project) App.navigate('home');
    toast(`「${title}」をごみ箱に移しました`, null, { label: '元に戻す', onClick: async () => { await Store.restoreProject(id); if (App.route === 'home') render('home', {}); toast('元に戻しました'); } });
  };

  // ───── ルーティング ─────
  App.navigate = function (route, params) {
    const hash = '#/' + route + (params && params.id ? '/' + encodeURIComponent(params.id) : '');
    if (location.hash !== hash) {
      try { history.pushState(null, '', hash); } catch (e) { /* サンドボックスなどで使えない環境 */ }
    }
    render(route, params || {});
  };

  /** 作品の一覧を開いているなら、描き直す（点検で、一覧から抜けていた作品を戻したとき など） */
  App.refreshHome = function () { if (App.route === 'home') render('home', {}); };

  function parseHash() {
    const m = location.hash.match(/^#\/([a-z]+)(?:\/(.+))?/);
    return m ? { route: m[1], params: m[2] ? { id: decodeURIComponent(m[2]) } : {} } : { route: 'home', params: {} };
  }

  function render(route, params) {
    if (!App.project && route !== 'home') route = 'home';
    if (App.current && App.current.unmount) {
      try { App.current.unmount(); } catch (e) { console.error(e); }
    }
    App.route = route;
    App.params = params;
    // 国の名前（地図・場所）が変わっていたら、人物の国籍もいっしょに直す。はじめて開いたときは、いまの国の名前を覚えるだけ（js/people.js の follow）
    if (App.project && NS.PeopleView) { try { NS.PeopleView.follow(); } catch (e) { console.error(e); } }
    if (route !== 'map') App.pendingMapFocus = null; // 地図を開かずに、ほかの画面へ行った
    const view = document.getElementById('view');
    clear(view);
    view.className = 'view view-' + route;
    document.querySelectorAll('.nav-item').forEach((a) => {
      a.classList.toggle('active', a.dataset.route === route);
      a.toggleAttribute('aria-current', a.dataset.route === route);
    });
    document.querySelectorAll('.nav-item[data-needs-project]').forEach((a) => {
      a.classList.toggle('disabled', !App.project);
    });
    const r = ROUTES.find((x) => x.id === route);
    document.getElementById('view-title').textContent = r ? UI.tf(r.label) : ''; // textContent は UI.h を通らないので、ここで画面の言葉に直す
    const V = route === 'home' ? Home : NS.Views[route];
    App.current = V || null;
    // 画面の用意（作品一覧のように読み込みを待つものもある）が済むまでの Promise を返す。
    // 用意が済んだら、画面が替わったことを知らせる（その場のヒント：js/tips.js）
    const ready = V && V.mount ? V.mount(view, params) : undefined;
    const tell = () => { if (App.route === route) { try { window.dispatchEvent(new CustomEvent('tsuzuri:route', { detail: { route } })); } catch (e) { /* 古いブラウザ */ } } };
    if (ready && typeof ready.then === 'function') ready.then(tell, tell); else setTimeout(tell, 0);
    return ready;
  }

  // ───── 画面の枠（サイドバー・上部バー） ─────
  function renderChrome() {
    const nav = document.getElementById('sidebar');
    clear(nav);
    // 印の絵は、ファビコンと同じもの（1ファイル版では隣に icons/ が無いので、ファイルの中に入っている絵を使う）
    const fav = document.querySelector('link[rel="icon"]');
    nav.appendChild(h('div', { class: 'brand', title: '夢筆（ゆめふで）— 小説執筆スタジオ' },
      h('img', { class: 'brand-mark', src: (fav && fav.getAttribute('href')) || 'icons/icon-small.png', width: 38, height: 38, alt: '' }), h('span', { class: 'brand-name' }, '夢筆')));
    ROUTES.forEach((r) => {
      nav.appendChild(h('a', {
        href: '#/' + r.id, class: 'nav-item', dataset: { route: r.id, needsProject: r.id === 'home' ? undefined : '1' },
        onclick: (e) => {
          e.preventDefault();
          if (r.id !== 'home' && !App.project) { toast('先に作品を選んでください'); return; }
          App.navigate(r.id);
        },
      }, icon(r.icon, 20), h('span', null, r.label)));
    });
    nav.appendChild(h('div', { class: 'nav-spacer' }));
    // 「質問」と「使い方」は、いつも同じ所に並べる（WCAG 2.2「Consistent Help」）。スマートフォンでは、作品の一覧と設定から
    nav.appendChild(h('a', {
      href: '#', class: 'nav-item nav-ask', title: '質問する（使い方や「こんな機能はある？」を、ことばで聞けます。無料）', onclick: (e) => { e.preventDefault(); NS.AskView.open(); },
    }, icon('ask', 20), h('span', null, '質問')));
    nav.appendChild(h('a', {
      href: '#', class: 'nav-item nav-help', title: '使い方（実際に操作しながら覚える体験レッスンと、よくある質問）', onclick: (e) => { e.preventDefault(); if (NS.Tour) NS.Tour.menu(); },
    }, icon('info', 20), h('span', null, '使い方')));
    // アプリのロックをかけているときは、すぐにロックできるように（スマートフォンでは、作品の一覧と設定から）
    if (Store.vault && Store.vault.on && NS.Lock) {
      const login = !!Store.vault.login;
      nav.appendChild(h('a', {
        href: '#', class: 'nav-item nav-lock', title: login ? '今すぐログアウトする（次に開くときに、メールアドレスとパスワードでログインします）' : '今すぐロックする（次に開くときにパスワードを聞きます）', onclick: (e) => { e.preventDefault(); NS.Lock.lockNow('manual'); },
      }, icon('lock', 20), h('span', null, login ? 'ログアウト' : 'ロック')));
    }
    nav.appendChild(h('a', {
      href: '#', class: 'nav-item nav-settings', onclick: (e) => { e.preventDefault(); App.openSettings(); },
    }, icon('sliders', 20), h('span', null, '設定')));

    const titleEl = document.getElementById('project-title');
    clear(titleEl);
    if (App.project) {
      // 題名を押すと、名前を変えるか、同じ題名がないか調べるかを選べる
      const rename = async () => {
        const v = await UI.prompt('作品名', App.project.title);
        if (v != null && v.trim()) { App.project.title = v.trim(); App.touch(); renderChrome(); }
      };
      const titleBtn = h('button', {
        type: 'button', class: 'project-title-btn', title: '作品名を変更・題名を調べる・作品の言葉',
      }, App.project.title);
      titleBtn.addEventListener('click', () => UI.menu(titleBtn, [
        { label: '作品名を変更', icon: 'pen', onClick: rename },
        { label: '題名を調べる（同じ題名がないか）', icon: 'search', onClick: () => {
          if (NS.TitleDialog) NS.TitleDialog.open({ title: App.project.title, project: App.project });
        } },
        NS.WorkLangDialog ? { label: '作品の言葉（' + NS.WorkLang.label(NS.WorkLang.of(App.project)) + '）', icon: 'globe', onClick: () => {
          NS.WorkLangDialog.open(App.project, () => renderChrome());
        } } : null,
      ].filter(Boolean)));
      titleEl.appendChild(titleBtn);
    } else {
      titleEl.appendChild(h('span', { class: 'muted' }, '作品を選んでください'));
    }
    const actions = document.getElementById('top-actions');
    clear(actions);
    actions.appendChild(h('span', { id: 'save-state', class: 'save-state', dataset: { state: App.saveState } }, App.project ? '保存済み' : ''));
    actions.appendChild(btn('', { icon: 'dict', ghost: true, title: '辞書で調べる', onClick: () => {
      if (App.route === 'write' && NS.Views.write.openDict) NS.Views.write.openDict();
      else NS.Dict.openModal('');
    } }));
    if (App.project) {
      actions.appendChild(btn('', { icon: 'book2', ghost: true, title: 'プレビュー（読者の見え方で読む）', onClick: () => {
        const c = App.currentChapter();
        NS.Preview.open({ chapterId: App.route === 'write' && c ? c.id : (App.project.lastChapterId || null) });
      } }));
      actions.appendChild(btn('', { icon: 'trophy', ghost: true, title: '作品を採点する（面白さ・奇抜さ・売れるか）', class: 'score-btn', onClick: () => { if (NS.ScoreView) NS.ScoreView.open(); } }));
      const exportBtn = btn('', { icon: 'download', ghost: true, title: '書き出し・バックアップ' });
      exportBtn.addEventListener('click', () => UI.menu(exportBtn, [
        { label: '表示中の話をテキストで書き出す', icon: 'file', onClick: () => App.exportChapterTxt() },
        { label: '全話をテキストで書き出す', icon: 'book', onClick: () => App.exportAllTxt() },
        { label: '投稿サイト用に書き出す（小説家になろう・カクヨム・アルファポリス・pixiv）', icon: 'upload', onClick: () => NS.PublishDialog.open({ chapterId: (App.currentChapter() || {}).id }) },
        { label: '新人賞に応募する（公募の一覧・応募の形）', icon: 'trophy', onClick: () => NS.PrizeDialog.open() },
        { label: '電子書籍（EPUB）で書き出す', icon: 'book2', onClick: () => NS.PublishDialog.openEpub({ chapterId: (App.currentChapter() || {}).id }) },
        { label: 'Word（.docx）で書き出す（応募書式）', icon: 'file', onClick: () => NS.PublishDialog.openDocx({ chapterId: (App.currentChapter() || {}).id }) },
        { label: '原稿用紙・応募書式で印刷（PDF）', icon: 'printer', onClick: () => NS.Manuscript.open() },
        { label: '設定資料集を印刷（PDF）', icon: 'printer', onClick: () => NS.Lore.printBook() },
        { label: '設定資料をMarkdownで書き出す', icon: 'users', onClick: () => App.exportLoreMd() },
        { label: 'プレビュー・印刷（PDF）', icon: 'printer', onClick: () => NS.Preview.open({ chapterId: (App.currentChapter() || {}).id }) },
        null,
        { label: '作品のバックアップ（.json）', icon: 'save', onClick: () => App.exportBackup() },
        { label: '書いた日の証拠を残す・見せる', icon: 'shield', onClick: () => NS.DateProofDialog.open() },
      ]));
      actions.appendChild(exportBtn);
    }
    App.setSaveState(App.saveState);
  }
  App.renderChrome = renderChrome;

  // ───── 書き出し ─────
  App.currentChapter = function () {
    const p = App.project;
    if (!p) return null;
    const id = App.params && App.params.id;
    return p.chapters.find((c) => c.id === id) || p.chapters.find((c) => c.id === p.lastChapterId) || p.chapters[0];
  };
  App.exportChapterTxt = function () {
    const c = App.currentChapter();
    if (!c) return;
    UI.download(UI.safeFilename(App.project.title + '_' + c.title) + '.txt', c.title + '\n\n' + c.body);
  };
  App.exportAllTxt = function () {
    const p = App.project;
    const parts = [p.title, ''];
    p.chapters.forEach((c) => { parts.push('', c.title, '', c.body, ''); });
    UI.download(UI.safeFilename(p.title) + '.txt', parts.join('\n'));
  };
  // ───── バックアップの書き出し（パスワードをかけられる） ─────
  // クラウド（Google ドライブ・iCloud など）やメールに置くバックアップは、パスワードで暗号化できる（js/secure.js：PBKDF2＋AES-GCM）。
  // パスワードはどこにも保存しない。読み込むときに聞く。
  // 「どこに入るか・どこへも送らないこと・見つけ方」の文は js/backupguide.js
  const BG = () => NS.BackupGuide;
  /** 書き出したことを知らせる：入った所と、見つけ方の画面（部品が無いときは、短い知らせ） */
  function backupDone(filename, count, locked, left) {
    if (BG()) BG().done({ filename, count, locked, left });
    else toast('バックアップを書き出しました' + (left && left.length ? `（読めなかった ${left.length}作品は、入っていません）` : ''));
    return true;
  }
  function askBackupLock(count) {
    const S = NS.Secure;
    if (!S || !S.supported()) return Promise.resolve('plain');
    const last = App.settings.backupLock !== false;
    return new Promise((resolve) => {
      let done = false;
      const pick = (v) => { done = true; App.settings.backupLock = v === 'locked'; App.saveSettings(); resolve(v); };
      modal({
        title: 'バックアップを書き出す',
        body: h('div', { class: 'stack-sm' },
          h('p', null, (count > 1 ? `${count}作品` : '作品') + 'の写しを1つのファイル（.tsuzuri.json）にします。'),
          BG() ? h('p', { class: 'bk-line' }, icon('shield', 18), h('span', null, UI.tf('{place}に入るだけです。', { place: BG().place(BG().device()) }), h('strong', null, UI.tf('夢筆からはどこにも送りません。')))) : null,
          h('p', { class: 'small' }, 'パスワードをかけると、中身が暗号化され、パスワードを知らない人には読めなくなります。おすすめです。クラウド（Google ドライブ・iCloud など）やメールに置くときは、かけてください。'),
          h('p', { class: 'small warn-text' }, 'パスワードを忘れると、そのバックアップは誰にも（このアプリにも）開けません。パスワードを覚えるアプリなどに控えてください。')),
        onClose: () => { if (!done) resolve(null); },
        actions: [
          { label: 'かけずに書き出す', ghost: last, primary: !last, onClick: () => pick('plain') },
          { label: 'パスワードをかけて書き出す', primary: last, ghost: !last, onClick: () => pick('locked') },
        ],
      });
    });
  }
  /** バックアップを書き出す。書き出したら true（left … 読めなくて入れられなかった作品の題） */
  App.writeBackup = async function (filename, payload, count, left) {
    const mode = await askBackupLock(count || 1);
    if (!mode) return false;
    const json = JSON.stringify(payload, null, 1);
    if (mode === 'plain') { UI.download(filename, json, 'application/json'); return backupDone(filename, count || 1, false, left); }
    const S = NS.Secure;
    const pw = await S.askNewPassword({
      title: 'バックアップにかけるパスワード',
      message: '読み込むときに、このパスワードを聞きます。',
      account: '綴り（バックアップ）',
      okLabel: 'パスワードをかけて書き出す',
      warn: 'パスワードはどこにも保存されません。忘れると、このバックアップは誰にも（このアプリにも）開けません。',
    });
    if (!pw) return false;
    const box = await S.seal(json, pw, 'backup');
    const name = filename.replace(/\.tsuzuri\.json$/, '') + '_パスワード付き.tsuzuri.json';
    UI.download(name, JSON.stringify({ app: 'tsuzuri', version: 1, encrypted: box }), 'application/json');
    return backupDone(name, count || 1, true, left);
  };
  /**
   * バックアップの中身。「書いた日の証拠」（js/dateproof.js）を残している作品があれば、いっしょに入れる（なければ、これまでと同じ形）。
   * ペンネームは、全部の作品のバックアップにだけ入れる（1つの作品のファイルは、ほかの人に渡すことがあるため）
   */
  App.backupOf = async function (what, ids) {
    const data = Object.assign({ app: 'tsuzuri', version: 1 }, what);
    try {
      const proofs = NS.DateProof ? await NS.DateProof.pack(ids) : null;
      if (proofs) data.proofs = proofs;
    } catch (e) { if (e && e.code === 'LOCKED') throw e; console.warn(e); }
    if (what.projects && NS.PenName && NS.PenName.value) data.penName = NS.PenName.value;
    // ネタのメモも、全部の作品のバックアップにだけ入れる（どの作品のものでもないため）
    if (what.projects && NS.Neta) { const neta = NS.Neta.pack(); if (neta) data.neta = neta; }
    return data;
  };
  App.exportBackup = async function () {
    const p = App.project;
    if (!await App.writeBackup(UI.safeFilename(p.title) + '_' + UI.today() + '.tsuzuri.json', await App.backupOf({ project: p }, [p.id]))) return;
    App.markBackup([p.id]);
  };

  /** アプリのロックをかけた・やめたとき（js/lock.js から）：ロックのボタンを出し入れする */
  App.onVaultChange = function (what) {
    if (what === 'enabled' || what === 'disabled' || what === 'on' || what === 'off' || what === 'unlocked' || what === 'login') {
      // ロックを外した・ログインしたあとは、ネタのメモを読み直す（ロック中は読めていない）
      if (NS.Neta) NS.Neta.load().then(() => { if (App.route === 'home') render('home', {}); });
      renderChrome();
      if (App.route === 'home' && (what === 'enabled' || what === 'disabled' || what === 'off' || what === 'login')) render('home', {});
    }
  };

  // ───── バックアップの記録と、しばらくしていないときのお知らせ ─────
  App.markBackup = function (ids) {
    const rec = UI.lsGet('tsuzuri.backups', {});
    const now = Date.now();
    ids.forEach((id) => { rec[id] = now; });
    UI.lsSet('tsuzuri.backups', rec);
  };
  App.lastBackup = function (id) { return UI.lsGet('tsuzuri.backups', {})[id] || 0; };
  /** 前回のバックアップから書いた量が多い・日数が経っていたら知らせる */
  App.backupDue = function (meta) {
    if (!meta || !meta.updatedAt) return null;
    const last = App.lastBackup(meta.id);
    if (last >= meta.updatedAt) return null;
    const days = last ? Math.floor((Date.now() - last) / 86400000) : null;
    if ((meta.chars || 0) < 3000) return null;
    if (days == null) return { days: null };
    return days >= 7 ? { days } : null;
  };
  App.exportLoreMd = function () {
    UI.download(UI.safeFilename(App.project.title) + '_設定資料.md', NS.LoreFormat.toMarkdown(App.project), 'text/markdown;charset=utf-8');
  };

  // ───── 設定画面 ─────
  App.openSettings = function (initialTab) {
    const s = App.settings;
    const tabs = [
      { id: 'view', label: '表示・入力' },
      { id: 'rules', label: '添削ルール' },
      { id: 'cons', label: '設定チェック' },
      { id: 'ai', label: 'AI' },
      { id: 'security', label: 'セキュリティ' },
      { id: 'data', label: 'データ' },
    ];
    const body = h('div', { class: 'settings' });
    const tabBar = h('div', { class: 'tabs', role: 'tablist' });
    const pane = h('div', { class: 'settings-pane' });
    const help = NS.Tour ? h('div', { class: 'row wrap settings-help' }, btn('質問する', { icon: 'ask', small: true, class: 'settings-ask', title: '使い方や「こんな機能はある？」を、ことばで聞けます（無料）', onClick: () => { document.querySelectorAll('.modal-overlay').forEach((o) => o.remove()); NS.AskView.open(); } }), btn('使い方', { icon: 'info', small: true, ghost: true, title: '体験レッスン・よくある質問・キー操作の一覧', onClick: () => { document.querySelectorAll('.modal-overlay').forEach((o) => o.remove()); NS.Tour.menu(); } }), btn('順番に見る', { icon: 'play', small: true, ghost: true, class: 'settings-runall', title: '機能ごとに、動かして見せてから練習します（途中でやめても、続きから見られます）', onClick: () => { document.querySelectorAll('.modal-overlay').forEach((o) => o.remove()); NS.Tour.runAll(); } }), App.feedbackLink({ small: true, ghost: true })) : null;
    body.append(...[help, tabBar, pane].filter(Boolean));
    const show = (id) => {
      tabBar.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === id));
      clear(pane);
      pane.appendChild(SETTINGS_PANES[id]());
      // 小さい画面では、右のタブが列の外に隠れる。選んだタブが見える所まで、列だけを横に動かす（開いてすぐは、まだ大きさが無いので、描いたあとで）
      requestAnimationFrame(() => { const t = tabBar.querySelector('.tab.active'); if (!t) return; const a = t.getBoundingClientRect(); const b = tabBar.getBoundingClientRect(); if (a.left < b.left || a.right > b.right) tabBar.scrollLeft += (a.left + a.right - b.left - b.right) / 2; });
    };
    tabs.forEach((t) => tabBar.appendChild(h('button', { type: 'button', class: 'tab', role: 'tab', dataset: { tab: t.id }, onclick: () => show(t.id) }, t.label)));

    const changed = () => {
      App.saveSettings();
      if (App.current && App.current.onSettingsChanged) App.current.onSettingsChanged();
    };
    const select = (value, options, onChange) => {
      const sel = h('select', { class: 'input', onchange: (e) => onChange(e.target.value) });
      options.forEach(([v, l]) => sel.appendChild(h('option', { value: v, selected: String(v) === String(value) }, l)));
      return sel;
    };
    const number = (value, min, max, step, onChange) => h('input', {
      class: 'input input-num', type: 'number', min, max, step, value,
      onchange: (e) => { const n = parseFloat(e.target.value); if (!isNaN(n)) onChange(n); },
    });
    const toggleList = (rules, store) => h('div', { class: 'rule-list' }, rules.map((r) => {
      const on = Object.prototype.hasOwnProperty.call(store, r.id) ? store[r.id] : r.default;
      return h('label', { class: 'rule-row' },
        h('input', { type: 'checkbox', checked: on, onchange: (e) => { store[r.id] = e.target.checked; changed(); } }),
        h('span', { class: 'rule-text' }, h('strong', null, r.name), h('span', { class: 'muted small' }, r.desc || '')));
    }));

    /** いくつかから1つを選ぶ欄（画面の形・向き・全画面）。set で、作り直さずに、選んだ印と説明を変えられる */
    const pick = (label, value, opts, hint, on, more) => {
      const btns = opts.map(([v, l]) => h('button', { type: 'button', class: 'chip', dataset: { v: String(v) }, onclick: () => on(v, v === value) }, l));
      const say = h('span', { class: 'field-hint' }, hint);
      const el = h('div', { class: 'field' }, h('span', { class: 'field-label' }, label), h('div', { class: 'chips', role: 'group', 'aria-label': label }, btns), more || null, say);
      el.set = (to, text) => {
        value = to;
        btns.forEach((b, i) => { b.classList.toggle('active', opts[i][0] === to); b.setAttribute('aria-pressed', String(opts[i][0] === to)); });
        if (text != null && say.textContent !== text) say.textContent = text;
      };
      el.set(value);
      return el;
    };
    /** 中身を描き直す。押したボタンを描き直しても、選んでいる所（フォーカス）はそのまま */
    const redraw = (box, parts) => {
      const btns = () => [...box.querySelectorAll('button')];
      const had = btns().indexOf(document.activeElement);
      clear(box); UI.append(box, parts);
      if (had >= 0 && btns()[had]) btns()[had].focus({ preventScroll: true });
    };
    /** 全画面になった・解けた・設定が変わったときに描き直す。画面から外れたら、知らせを受けるのをやめる（最初の 1 回は画面に入る前に描く） */
    const live = (box, fill) => {
      let drawn = false;
      const on = () => { if (drawn && !box.isConnected) { NS.Immersive.offChange(on); return; } drawn = true; fill(); };
      NS.Immersive.onChange(on); on();
      return box;
    };
    // 全画面（ゲームのアプリのように、スマホの下のボタンや上のバーを隠す）：js/immersive.js
    const immersiveSection = () => {
      const I = NS.Immersive;
      if (!I) return null;
      const box = h('div', { class: 'stack-sm immersive-settings' });
      const setMode = async (v, same) => {
        if (same && (I.wanted() || !I.element)) return;
        const kept = NS.Shape.chosen;
        s.immersive = v === 'app' ? true : v === 'never' ? false : 'always';
        // 向きを決められるのは、全画面の間だけ。自分から全画面になるときは、いま出ている向きを、次からも使う
        if (v === 'never') s.orient = ''; else if (I.wanted()) s.orient = NS.Shape.keep;
        changed();
        await I.apply();
        if (v === 'never' && kept) await NS.Shape.setKeep('');
        if (v === 'never' && kept) toast('全画面をやめました。画面の向きは「端末に合わせる」に戻しました', 'success');
      };
      return live(box, () => {
        const fsNow = !!I.element;
        const can = I.supported() && !I.appFullscreen() && !NS.Shape.hostFull();
        redraw(box, [
          h('h3', { class: 'form-section' }, '全画面'),
          can && I.touchDevice() ? pick('触れたら全画面にする', I.mode(), [['app', 'アプリで開いたとき'], ['always', 'いつも'], ['never', 'しない']],
            '全画面では、ゲームのアプリのように、下のボタン（ホーム・戻るなど）や上のバーが隠れます。画面の下の端から上へスワイプすると、しばらく出ます。「アプリで開いたとき」は、ホーム画面に入れた夢筆で開いたときだけ、という意味です。',
            setMode) : null,
          h('p', { class: 'small muted immersive-state', 'aria-live': 'polite' }, I.describe()),
          App.oldInstall() ? h('div', { class: 'row' }, btn('下の帯の色を直す方法', { small: true, onClick: () => App.showBarHelp() })) : null,
          // 触れれば全画面になるときは出さない（やめても、次に触れるとまた全画面になるため）
          can && !I.wanted() && !NS.Shape.asPc() ? h('div', { class: 'row' },
            btn(fsNow ? '全画面をやめる' : '今すぐ全画面にする', { small: true, icon: fsNow ? 'shrink' : 'expand', onClick: () => (fsNow ? I.exit() : I.enter()) })) : null]);
      });
    };
    // 画面の形と向き（スマートフォン・タブレットだけ）：js/shape.js
    const shapeSection = () => {
      const S = NS.Shape;
      if (!S || (!S.canPc() && !S.canKeep())) return null;
      const I = NS.Immersive;
      const NAME = { portrait: '縦画面', landscape: '横画面' };
      const named = (k) => UI.tf(NAME[k] || ''); // 画面の言葉に直してから、文に入れる
      // 選んだものを、設定に残す（向きと形は、片方を選ぶと、もう片方が戻ることがある：js/shape.js）。
      // 自分から全画面にならない開き方（ブラウザなど）で選んだ向きは、その場だけのものなので、残さない（縦を選んだら、残っていた「横画面」は消す）
      const keepShape = () => {
        s.pcForm = S.pc;
        if (!S.keep || I.wanted()) s.orient = S.keep; else if (S.keep === 'portrait' && s.orient === 'landscape') s.orient = '';
        changed(); fill();
      };
      const setForm = async (v, same) => {
        if (same) return;
        const kept = S.chosen;
        const wait = S.setPc(v);
        keepShape();
        await wait;
        App.navigate(App.route, App.params); // 後ろの画面も、新しい形に並べ直す
        fill();
        toast(!v ? UI.tf('スマホの形に戻しました') : UI.tf('パソコンの形にしました。戻すときは、「設定」の「画面の形」を「スマホの形」にします') + (kept ? UI.tf('（画面の向きは「端末に合わせる」になりました）') : ''), 'success');
      };
      // もう選んであるものを押したときも、向きを当て直す（戻る操作などで全画面が解けて、向きが戻っていることがある）
      const setTurn = async (v) => {
        const wasPc = S.pc;
        const asked = S.setKeep(v); // 全画面は、押した操作の中でしか頼めないので、先に頼む
        fill(); // 押したものに、すぐ印を付ける（画面が回り終わるのを待たない）
        const how = await asked;
        keepShape();
        if (wasPc !== S.pc) App.navigate(App.route, App.params);
        if (how === 'held') toast('いまは端末が画面を横にしています。本体を縦に持つと、縦画面になります', 'info');
        else if (how === 'no') toast(UI.tf('この端末では、ここから{name}にできませんでした。端末の「自動回転」を入れて、本体を{dir}にしてください', { name: named(v), dir: UI.tf(v === 'portrait' ? '縦' : '横') }), 'error');
        else if (wasPc && !S.pc) toast(UI.tf('{name}にしました。向きを選んでいる間は、スマホの形で表示します', { name: named(v) }), 'success');
      };
      /** いま、どちらの向きか。選んだものと違うときは、どうするとそうなるかも書く */
      const state = () => {
        const now = S.isWide() ? 'landscape' : 'portrait';
        const want = S.chosen;
        if (S.turning) return want && want !== now ? UI.tf('{name}に変えています…', { name: named(want) }) : UI.tf('いまは{name}です。', { name: named(now) });
        const why = !want ? UI.tf('端末の向きに合わせています')
          : want !== now ? UI.tf('画面に触れて全画面になると、{name}になります', { name: named(want) })
            : S.held ? (S.turned ? UI.tf('年表や地図の「横画面」のボタンで、横にしています') : UI.tf('本体を回しても、{name}のままです', { name: named(want) }))
              : I.wanted() ? UI.tf('画面に触れて全画面になると、本体を回しても縦画面のままです') : UI.tf('端末の自動回転が入っていると、本体を横にしたとき、横になります');
        return UI.tf('いまは{name}です（{why}）。', { name: named(now), why });
      };
      const hint = () => (S.pc ? '「縦画面」「横画面」を選ぶと、スマホの形に戻ります。'
        : I.wanted() ? '端末の「自動回転」を切っていても、押した向きになります。次に開いたときも、画面に触れると、この向きになります。'
          : '「横画面」の間は、全画面になります。「縦画面」に戻すと、全画面も終わります。');
      const nowLine = h('span', { class: 'small shape-now', 'aria-live': 'polite' });
      const formPick = pick('画面の形', S.pc, [[false, 'スマホの形'], [true, 'パソコンの形']],
        'パソコンの形では、一覧と中身が横に並びます。字は小さくなるので、2本の指で広げて見ます。端末の「自動回転」を入れて、本体を横にすると、もっと見やすくなります。', setForm);
      const turnPick = pick('画面の向き', S.chosen, [['', '端末に合わせる'], ['portrait', '縦画面'], ['landscape', '横画面']], '', setTurn, nowLine);
      const fill = () => {
        formPick.hidden = !S.canPc(); formPick.set(S.pc);
        turnPick.hidden = !S.canKeep(); turnPick.set(S.chosen, hint());
        const t = state(); if (nowLine.textContent !== t) nowLine.textContent = t;
      };
      const box = live(h('div', { class: 'stack-sm shape-settings' }, h('h3', { class: 'form-section' }, '画面の形と向き'), formPick, turnPick), fill);
      // 向きが変わったとき（ここで選んだ・年表のボタンで変えた・本体を回した）：印と説明を、いまの向きに合わせる。
      // 画面が回ると、見えている高さも変わるので、いま押した所が画面の外へ行かないようにする
      let shown = false;
      const off = S.onChange(() => {
        if (box.isConnected) shown = true; else if (shown) { off(); return; }
        fill();
        requestAnimationFrame(() => { if (box.isConnected && box.contains(document.activeElement)) turnPick.scrollIntoView({ block: 'nearest' }); });
      });
      return box;
    };
    // 持つ手に合わせて、メニューとボタンを寄せる側を選ぶ（js/hand.js）
    // ───── 画面の言葉（js/i18n.js） ─────
    const langSection = () => {
      const I = NS.I18N;
      if (!I) return null;
      const say = h('span', { class: 'field-hint', 'aria-live': 'polite' });
      const fill = () => {
        const now = I.now();
        btns.forEach((b) => {
          const on = b.dataset.v === now;
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        const t = I.isJa() ? I.t('日本語で表示しています。') : I.t('画面の言葉を変えました。') + '（' + I.nameOf(now) + '）';
        if (say.textContent !== t) say.textContent = t;
      };
      const btns = I.LANGS.map(([code, label, ja]) => h('button', {
        type: 'button', class: 'lang-pick', dataset: { v: code }, lang: I.HTML[code],
        onclick: async () => {
          if (I.now() === code) return;
          btns.forEach((b) => { b.disabled = true; });
          let ok = true;
          try { await I.set(code); } catch (e) { ok = false; console.warn(e); }
          btns.forEach((b) => { b.disabled = false; });
          if (!ok) { toast('言葉の表を読み込めませんでした', 'error'); return; }
          // 画面を作り直してから、設定をもう一度開く（選んだ言葉で出す）
          document.querySelectorAll('.modal-overlay').forEach((o) => o.remove());
          App.navigate(App.route, App.params);
          App.openSettings('view');
        },
        // label はその言葉そのものの書き方（日本語・English・한국어…）なので、訳さない（same）。
        // ja は「いまの画面の言葉」での呼び名。label と同じになるときは、二重に出さない。
      }, h('span', { class: 'lang-name' }, UI.same(label)), (() => { const n = UI.tf(ja); return code === 'ja' || n === label ? null : h('span', { class: 'lang-ja muted small' }, UI.same(n)); })()));
      fill();
      return h('div', { class: 'field lang-settings' },
        h('span', { class: 'field-label' }, '画面の言葉'),
        h('div', { class: 'lang-picks', role: 'group', 'aria-label': '画面の言葉' }, btns),
        say,
        h('span', { class: 'field-hint' }, '訳していない所は、日本語のまま出ます。使い方の練習・「質問する」の答え・お知らせ・採点の中身・辞書は、日本語だけです。作品に書いた文章は、訳しません。'));
    };
    const handSection = () => {
      const H = NS.Hand;
      if (!H) return null;
      const OPTS = [['', 'ふつう'], ['right', '右手で持つ'], ['left', '左手で持つ']];
      const say = h('span', { class: 'field-hint', 'aria-live': 'polite' });
      /** 小さな絵：画面のどちら側に、メニューの列とボタンが来るか（色の帯が列、丸がボタン） */
      const shot = (v) => h('span', { class: 'hand-shot' + (v ? ' is-' + v : ''), 'aria-hidden': 'true' },
        h('span', { class: 'hand-rail' }), h('span', { class: 'hand-dot' }));
      const fill = () => {
        btns.forEach((b, i) => {
          const on = OPTS[i][0] === H.side;
          b.classList.toggle('active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        const t = UI.tf(H.why(H.side)); // textContent は UI.h を通らないので、ここで画面の言葉に直す
        if (say.textContent !== t) say.textContent = t;
      };
      const btns = OPTS.map(([v, label]) => h('button', {
        type: 'button', class: 'hand-pick', dataset: { v: String(v) },
        onclick: () => { H.set(v); s.hand = H.side; changed(); fill(); },
      }, shot(v), h('span', { class: 'hand-pick-label' }, label)));
      fill();
      return h('div', { class: 'field hand-settings' },
        h('span', { class: 'field-label' }, '持つ手（メニューとボタンを寄せる側）'),
        h('div', { class: 'hand-picks', role: 'group', 'aria-label': '持つ手' }, btns),
        say,
        h('span', { class: 'field-hint' }, '動くのは、メニューの列とボタンの位置だけです。文章・地図・年表の向きや、「戻る」「元に戻す」の矢印の向きは変わりません。'));
    };
    // 書く画面では、画面を暗くしない（js/keepawake.js）
    const keepAwakeRow = () => {
      const KA = NS.KeepAwake;
      const can = !!(KA && KA.supported());
      return h('label', { class: 'rule-row' },
        h('input', { type: 'checkbox', checked: s.keepAwake !== false, disabled: !can, onchange: (e) => { s.keepAwake = e.target.checked; changed(); if (KA) KA.refresh(); } }),
        h('span', { class: 'rule-text' }, h('strong', null, '書く画面では、画面を暗くしない'),
          h('span', { class: 'muted small' }, can
            ? '書く手を止めて考えている間に、画面が暗くなったり消えたりしないようにします。最後に触れて（打って）から 5 分たつと、ふだんどおり暗くなります。電池の節約中などは、端末の設定のとおりになることがあります。'
            : 'このブラウザでは使えません（画面が暗くなるまでの時間は、端末の設定のとおりです）。')));
    };
    const SETTINGS_PANES = {
      view: () => h('div', { class: 'stack' },
        langSection(),
        UI.field('テーマ', select(s.theme, [['auto', '端末に合わせる'], ['light', 'ライト'], ['sepia', 'セピア（原稿用紙風）'], ['dark', 'ダーク']], (v) => { s.theme = v; changed(); }),
          // ホーム画面に入れたアプリの下の帯は、ページから色を変えられない（Chrome の決まった色で、端末のライト・ダークに合わせて変わる）
          App.androidApp() ? 'ホーム画面のアプリでは、下の帯（ホーム・戻るなどのボタン）の色は、端末のライト・ダークの設定に合わせて変わります（ライトは白、ダークは黒に近い色。アプリの側からは変えられません）。帯と画面の色をそろえたいときは「端末に合わせる」を選んでください。' : null),
        UI.field('本文の書体', select(s.font, [['serif', '明朝体'], ['sans', 'ゴシック体']], (v) => { s.font = v; changed(); })),
        UI.field('本文の文字サイズ（px）', number(s.fontSize, 12, 32, 1, (v) => { s.fontSize = v; changed(); })),
        UI.field('行間', number(s.lineHeight, 1.3, 3, 0.1, (v) => { s.lineHeight = v; changed(); })),
        shapeSection(),
        immersiveSection(),
        handSection(),
        h('h3', { class: 'form-section' }, '入力'),
        h('label', { class: 'rule-row' },
          h('input', { type: 'checkbox', checked: s.fullSpace !== false, onchange: (e) => { s.fullSpace = e.target.checked; changed(); } }),
          h('span', { class: 'rule-text' }, h('strong', null, 'スペースキーで全角の空白（　）を入れる'),
            h('span', { class: 'muted small' }, '本文・メモ・設定資料など、文章を書く欄で。英数字のすぐ後（New York など）は半角のまま、Shift＋スペースでいつでも半角になります。変換中のスペースは、これまでどおり変換に使います。'))),
        keepAwakeRow(),
        NS.Tips ? h('label', { class: 'rule-row' },
          h('input', { type: 'checkbox', class: 'tips-toggle', checked: NS.Tips.enabled(), onchange: (e) => NS.Tips.setEnabled(e.target.checked) }),
          h('span', { class: 'rule-text' }, h('strong', null, 'その場のヒントを出す'),
            h('span', { class: 'muted small' }, '画面をはじめて開いたときに、使い方を短いヒントで知らせます（その所は輪で囲みます。1回に1つ。キーボードが出ている間や、練習の間は出しません）。もう一度はじめから出すときは「使い方」から。'))) : null),
      rules: () => h('div', { class: 'stack' },
        h('div', { class: 'grid-3' },
          UI.field('一文の最大文字数', number(s.maxSentenceLength, 30, 400, 5, (v) => { s.maxSentenceLength = v; changed(); })),
          UI.field('一文の読点の上限', number(s.maxCommas, 1, 20, 1, (v) => { s.maxCommas = v; changed(); })),
          UI.field('同じ文末の連続', number(s.endingRepeat, 2, 10, 1, (v) => { s.endingRepeat = v; changed(); }))),
        NS.Marks ? h('p', { class: 'small settings-marks' },
          h('button', { type: 'button', class: 'link-btn', onclick: () => NS.Marks.open() },
            'かっこ・記号と読点の使い方を見る'),
          h('span', { class: 'muted' }, '　「」『』（）……――！？の使い分けと、読点（、）を打つとよい所の例です。')) : null,
        toggleList(NS.Proofread.RULES, s.rules)),
      cons: () => h('div', { class: 'stack' },
        h('p', { class: 'muted small' }, '設定資料（人物の一人称・呼び方・髪や瞳の色・年齢・登場範囲、世界観ルール）と本文を照らし合わせます。台詞の話者は「」の前後の文から推定します。'),
        toggleList(NS.Consistency.RULES, s.consistency)),
      ai: () => NS.AIPanel ? NS.AIPanel.settingsPane(changed) : h('p', null, 'AI機能を読み込めませんでした'),
      security: () => {
        const AI = NS.AI;
        const AB = NS.AutoBackup;
        const item = (level, title, desc, action) => h('li', null, h('span', { class: 'sec-dot sec-' + level, 'aria-hidden': 'true' }),
          h('div', { class: 'sec-body' }, h('strong', null, title), desc ? h('div', { class: 'small muted' }, desc) : null, action && (!Array.isArray(action) || action.some(Boolean)) ? h('div', { class: 'row wrap' }, action) : null));
        const w = AI ? AI.keyWhere() : 'local';
        // アプリのロック（作品の暗号化）：js/lock.js・js/store.js
        const V = Store.vault;
        const L = NS.Lock;
        const vaultOn = !!(V && V.on);
        const vaultReady = !!(V && V.unlocked);
        // アプリのロックで守る（キーも作品と同じ鍵で暗号化する。別のパスワードでロック中なら、そのパスワードを聞いてから）
        const toVault = (primary) => btn('アプリのロックで守る', { small: true, primary, ghost: !primary, icon: 'shield', onClick: async () => {
          try {
            if (await AI.moveKeyToVault({ ask: true })) toast('APIキーを、アプリのロックで守るようにしました', 'success');
          } catch (e) { toast('できませんでした：' + (e && e.message ? e.message : e), 'error'); }
          show('security');
        } });
        const keyItem = !AI ? null : !AI.hasKey()
          ? (AI.vaultKeyGone && AI.vaultKeyGone()
            ? item('warn', 'AIのAPIキー：開けなくなりました', 'アプリのロックをやめた（またはかけ直した）ため、前のキーを開けません。AIを使うときは、キーを入れ直してください。', btn('AIのタブへ', { small: true, onClick: () => show('ai') }))
            : item('good', 'AIのAPIキー：入っていません', 'AIを使わないなら、このままで大丈夫です。'))
          : w === 'vault' ? item('good', 'AIのAPIキー：アプリのロックで保護しています', '作品と同じ鍵で暗号化しています。夢筆のロックを外している間だけ使えます。')
            : w === 'locked' ? item('good', 'AIのAPIキー：パスワードで保護しています', (AI.isLocked() ? 'いまはロック中です（AIを使うときにパスワードを聞きます）。' : 'いまはロックを外しています（タブを閉じるか、30分使わないと、またロックします）。') +
              (vaultReady ? 'アプリのロックとは別のパスワードです。アプリのロックで守ると、パスワードが1つで済みます。' : ''),
              [AI.isLocked() ? null : btn('今すぐロック', { small: true, icon: 'lock', onClick: () => { AI.lockKey(); toast('APIキーをロックしました'); show('security'); } }), vaultReady ? toVault(false) : null])
              : w === 'session' ? item('good', 'AIのAPIキー：このタブを閉じるまで', '端末には保存していません。')
                : item('bad', 'AIのAPIキー：パスワードなしで保存しています', 'この端末を使える人なら、誰でもキーを使えます（利用料はキーの持ち主に請求されます）。' + (vaultReady ? 'アプリのロックで守ると、作品と同じ鍵で暗号化します。' : 'パスワードをかけるのがおすすめです。'),
                  vaultReady ? toVault(true) : btn('パスワードをかける', { small: true, primary: true, icon: 'lock', onClick: () => show('ai') }));
        // 開き方は「パスワードだけ」と「メールアドレスとパスワード」から選べる（あとから、もう一方に変えられる）。
        // どちらもこの端末の中だけで確かめ、メールアドレスはどこにも送らない
        const login = vaultOn && V.login;
        // ロックの設定の行（押すと、その画面が開く）
        const row = (label, flow, state) => h('button', { type: 'button', class: 'lock-row', onclick: async () => { if (await flow()) show('security'); } },
          h('span', null, label), state ? h('span', { class: 'lock-row-state small muted' }, state) : null, UI.icon('right', 16));
        // ほかの開け方（指紋・顔、復元コード）を入れてあるか。開いたときに読み直す（保存のたびには読まないため）
        const alts = vaultOn && V.alts ? V.alts : { bio: false, code: false };
        if (vaultOn && V.altLoad) V.altLoad().then((a) => { if (!!a.bio !== !!alts.bio || !!a.code !== !!alts.code) show('security'); }).catch(() => {});
        const idleField = vaultOn && L ? UI.field(login ? '自動でログアウトするまでの時間' : '自動でロックするまでの時間',
          select(s.lockIdle != null ? s.lockIdle : L.DEFAULT_IDLE, L.IDLE_CHOICES, (v) => { s.lockIdle = Math.max(0, parseInt(v, 10) || 0); changed(); }),
          '使わない時間がこれだけ続くと、自動で' + (login ? 'ログアウト' : 'ロック') + 'します。ほかのアプリに切り替えていた時間も数えます。AI の処理やスプリントの途中は、終わるまで待ちます。') : null;
        const lockItem = !L || !V ? null : !V.available
          ? item('info', 'アプリのロック：このブラウザでは使えません', '作品を保存できないブラウザか、暗号化に対応していないブラウザです。')
          : !vaultOn
            ? item('warn', 'アプリのロック：かけていません', 'いまは、この端末を使える人なら、誰でも作品を読めます。ロックをかけると、作品を暗号化して保存し、開くたびに確かめます。')
            : login
              ? item('good', 'ログイン：メールアドレスとパスワード', `作品・設定資料・地図などを、メールアドレス（${login.hint}）とパスワードから作った鍵で暗号化して保存しています。開くときと、しばらく使わなかったときに、ログインを求めます。メールアドレスは、どこにも送っていません。`,
                btn('ログアウト', { small: true, icon: 'lock', onClick: () => L.lockNow('manual') }))
              : item('good', 'アプリのロック：かけています', 'パスワードだけで開きます。メールアドレスは使っていません。作品・設定資料・地図などを、パスワードから作った鍵で暗号化して保存しています。開くときと、しばらく使わなかったときに、パスワードを聞きます。',
                btn('今すぐロック', { small: true, icon: 'lock', onClick: () => L.lockNow('manual') }));
        if (lockItem && V.available) {
          UI.append(lockItem, vaultOn ? [
            h('div', { class: 'lock-rows' }, login ? [
              row('メールアドレス・パスワードを変える', L.changeFlow),
              row('メールアドレスなしに変える', L.passwordOnlyFlow),
              row('ログインをやめる', L.disableFlow),
            ] : [
              row('パスワードを変える', L.changeFlow),
              row('メールアドレスありに変える', L.emailFlow),
              row('ロックをやめる', L.disableFlow),
            ]),
            // ほかの開け方（指紋・顔、パスワードを忘れたときの復元コード）。どちらも最初はオフ
            h('h3', { class: 'form-section' }, 'ほかの開け方'),
            h('p', { class: 'small muted' }, 'どちらも入れなくて構いません。入れないままがいちばん安全です。パスワードでは、いつでも開けます。'),
            h('div', { class: 'lock-rows' }, [
              alts.bio
                ? row('指紋・顔で開けるのをやめる', L.bioOffFlow, '登録済み')
                : row('指紋・顔・画面ロックの番号でも開けるようにする', L.bioFlow, 'オフ'),
              alts.code
                ? row('復元コードを作り直す（前のコードは使えなくなります）', L.codeFlow, '作ってあります')
                : row('パスワードを忘れたときの「復元コード」を作る', L.codeFlow, 'なし'),
              alts.code ? row('復元コードをやめる', L.codeOffFlow) : null,
            ].filter(Boolean)),
            idleField,
          ] : [L.picker(() => show('security'))]);
        }
        const abItem = !AB || AB.state === 'off' ? null : AB.locked
          ? item('good', 'フォルダへの自動バックアップ：パスワード付き', '別の端末で読み込むときに、パスワードを聞きます。')
          : item(vaultOn ? 'bad' : 'warn', 'フォルダへの自動バックアップ：パスワードなし', vaultOn
            ? 'アプリのロックで作品を暗号化していても、フォルダには誰でも読める形で書き出しています。パスワードをかけてください。'
            : 'クラウドと同期しているフォルダなら、パスワードをかけるのがおすすめです。', btn('データのタブへ', { small: true, onClick: () => show('data') }));
        const bkItem = item('info', 'バックアップの書き出し', UI.tf('書き出すたびに、パスワードをかけるか選べます（前回は「{how}」）。', { how: UI.tf(s.backupLock !== false ? 'パスワードをかける' : 'かけない') }) +
          (vaultOn ? 'アプリのロックをかけているときは、パスワードをかけるのがおすすめです。' : ''));
        const host = (name, what) => h('li', null, h('span', { class: 'sec-hosts' }, name), '：', what);
        // 開いたときに、ずっと下にある最初の入力欄（ネット辞書のチェック）まで画面が動かないように、焦点は上に置く
        return h('div', { class: 'stack sec-pane', tabindex: '-1', dataset: { focus: 'top' } },
          h('ul', { class: 'sec-list' }, [lockItem, keyItem, abItem, bkItem].filter(Boolean)),
          h('h3', { class: 'form-section' }, 'つながる先（連携）'),
          h('p', { class: 'small muted' }, '夢筆は、次のところとしか通信できないよう、ブラウザに制限（コンテンツ セキュリティ ポリシー）をかけています。作品は、AIや辞書を使ったときだけ、その分が送られます。'),
          h('ul', { class: 'small' },
            host('api.anthropic.com', 'AI（AIのボタンを押したときだけ。本文と設定資料）'),
            host('ja.wikipedia.org・ja.wiktionary.org・upload.wikimedia.org', 'ネット辞書（調べた言葉だけ）'),
            host('opentimestamps.org・eternitywall.com の記録所', '書いた日の証拠（始めた作品だけ。本文から作った短い記号だけ）'),
            host('blockstream.info・mempool.space', '書いた日の証拠の、確定した日時を確かめるとき（公開の記録の番号だけ）'),
            host('fonts.googleapis.com・fonts.gstatic.com', '文字の形（フォント）')),
          h('label', { class: 'rule-row' },
            h('input', { type: 'checkbox', checked: s.netDict !== false, onchange: (e) => { s.netDict = e.target.checked; changed(); } }),
            h('span', { class: 'rule-text' }, h('strong', null, 'ネット辞書（Wikipedia・ウィクショナリー）を使う'),
              h('span', { class: 'muted small' }, '辞書で調べた言葉だけが、ウィキメディア財団のサイトへ送られます。未発表の造語などを外へ出したくないときは切ってください（切っても、押したときだけ調べられます）。'))),
          h('h3', { class: 'form-section' }, 'このほかの守り'),
          h('ul', { class: 'small' },
            h('li', null, 'APIキーは画面に出しません（先頭と末尾4文字だけ）。作品のバックアップにも入りません。管理用のキー（Admin key）は受け付けません。'),
            h('li', null, 'パスワードはどこにも保存しません。暗号化は、ブラウザに入っている Web Crypto（PBKDF2 60万回＋AES-GCM 256ビット）で行います。'),
            h('li', null, 'パスワードを続けて5回間違えると、しばらく入れられなくなります（間違えるたびに、待つ時間が長くなります）。'),
            h('li', null, '画面に HTML を入れる所を一か所に絞り、危ないタグや属性を取り除いています（Trusted Types）。'),
            h('li', null, '読み込んだバックアップは、中身を確かめてから使います。ほかのサイトに埋め込まれて開かれたときは、作品を開きません。')));
      },
      data: () => {
        const info = h('p', { class: 'small' },
          '作品はこの端末のブラウザの中（' + ({ idb: 'IndexedDB', ls: 'localStorage', mem: 'メモリのみ・再読み込みで消えます' }[Store.mode]) +
          '）に保存しています。端末をなくしたり、ブラウザのデータを消したりすると、作品も消えます。ときどき、バックアップを書き出してください。バックアップは、作品の写しを1つのファイルにしたものです。' +
          (Store.mode === 'idb' ? (Store.persisted ? '（ブラウザに「消さないで」と頼んであります）' : '（このブラウザでは、容量が少なくなると消される場合があります）') : ''));
        const appInfo = App.standalone() ? 'アプリとして開いています。オフラインでも使えます。'
          : App.canInstall() ? 'このブラウザでは、アプリとして入れられます（ホーム画面やデスクトップから開け、オフラインでも使えます）。'
            : App.isIOS() ? 'iPhone・iPad では、Safari の共有ボタン →「ホーム画面に追加」で、アプリのように使えます。'
              : /^https?:$/.test(location.protocol) ? 'Chrome・Edge では、アドレスバーの「インストール」ボタンからアプリとして入れられます。'
                : '1ファイル版（ファイルを直接開いた状態）ではアプリとして入れられません。https のサイト（GitHub Pages など）で公開すると入れられます。';
        const AB = NS.AutoBackup;
        const abBox = h('div', { class: 'stack-sm auto-backup' });
        const renderAB = () => {
          UI.clear(abBox);
          if (!AB) return;
          // （DOM の append は null を「null」という文字にしてしまうので、UI.append で足す）
          UI.append(abBox, [h('h3', { class: 'form-section' }, 'フォルダへの自動バックアップ'),
            h('p', { class: 'small' + (AB.state === 'on' ? '' : ' muted') }, AB.statusText()),
            h('p', { class: 'muted small' }, 'パソコンのフォルダ（クラウドと同期しているフォルダでも）を選ぶと、書いている作品のバックアップを数分おきに自動で書き出します。「作品名.tsuzuri.json」はいつも最新、「日ごと」フォルダには14日分の版が残ります。ブラウザのデータが消えても、ここから「バックアップから読み込む」で戻せます。'),
            AB.supported() ? h('div', { class: 'row wrap' },
              AB.state === 'need-permission' ? btn('続ける（書き込みを許可）', { icon: 'check', primary: true, onClick: async () => { await AB.resume(); renderAB(); } }) : null,
              btn(AB.state === 'off' ? 'フォルダを選んで始める' : '別のフォルダにする', { icon: 'save', primary: AB.state === 'off', onClick: async () => { await AB.choose(); renderAB(); } }),
              AB.state === 'on' ? btn('今すぐ書き出す', { small: true, ghost: true, onClick: async () => { if (await AB.writeNow(true)) toast('バックアップを書き出しました'); renderAB(); } }) : null,
              AB.state !== 'off' ? btn('やめる', { small: true, ghost: true, onClick: async () => { await AB.stop(); renderAB(); } }) : null) : null,
            AB.supported() && AB.state !== 'off' ? h('label', { class: 'rule-row' },
              h('input', { type: 'checkbox', checked: AB.locked, onchange: async (e) => { const want = e.target.checked; if (!await AB.setLock(want)) e.target.checked = !want; else toast(want ? '自動バックアップにパスワードをかけました' : 'パスワードを外しました'); renderAB(); } }),
              h('span', { class: 'rule-text' }, h('strong', null, 'パスワードをかけて書き出す'),
                h('span', { class: 'muted small' }, 'クラウドと同期しているフォルダでも、中身を読まれないように暗号化します。これまでに書き出したファイルはそのままです（日ごとの版は14日で消えます）。'))) : null]);
        };
        renderAB();
        const guide = BG() ? BG().section() : null;
        return h('div', { class: 'stack' },
          h('div', { class: 'stack-sm bk-section' },
            h('h3', { class: 'form-section' }, 'バックアップ'),
            info,
            guide && guide.where,
            h('div', { class: 'row wrap' },
              btn('すべての作品をバックアップ', { icon: 'save', primary: true, onClick: App.exportAll }),
              btn('バックアップから読み込む', { icon: 'upload', onClick: App.importBackup })),
            guide && guide.more),
          abBox,
          NS.PenName.section(),
          NS.DateProofDialog.section(),
          h('h3', { class: 'form-section' }, 'アプリとして使う'),
          h('p', { class: 'muted small' }, appInfo),
          App.canInstall() ? h('div', { class: 'row' }, btn('アプリとして入れる', { icon: 'download', primary: true, onClick: App.install })) : null,
          NS.Update ? NS.Update.section() : null,
          NS.Maintenance ? NS.Maintenance.section() : null,
          h('h3', { class: 'form-section' }, 'プライバシー'),
          h('p', { class: 'small' },
            // 別のタブで開く（書いている画面はそのまま）。1ファイル版（ファイルを直接開いた状態）では、公開しているサイトのページを開く
            h('a', { href: /^https?:$/.test(location.protocol) ? 'privacy.html' : 'https://futenume.github.io/1843/privacy.html', target: '_blank', rel: 'noopener', class: 'privacy-link' }, 'プライバシーポリシー（データの扱い）'),
            h('span', { class: 'muted' }, '　どこに何を保存し、何を外へ送るのかをまとめています。')),
          NS.Rights.section());
      },
    };
    modal({ title: '設定', body, wide: true });
    show(tabs.some((t) => t.id === initialTab) ? initialTab : 'view');
  };

  App.exportAll = async function () {
    if (App.project) await App.saveNow();
    const list = await Store.listProjects();
    const projects = [], left = [];
    for (const m of list) {
      let p = null;
      try { p = await Store.loadProject(m.id); } catch (e) {
        if (e && e.code === 'LOCKED') return;
        // 1つ読めないだけで、ほかの作品までバックアップできなくならないように、続ける
        console.warn(e);
        if (App.project && App.project.id === m.id) p = App.project; // 保存してある分は読めないが、いま開いている
      }
      if (p) projects.push(p); else left.push(m.title || '無題');
    }
    if (left.length && !projects.length) { toast('作品を読めないので、バックアップできませんでした', 'error'); return; }
    if (!await App.writeBackup('yumefude_all_' + UI.today() + '.tsuzuri.json', await App.backupOf({ projects }, projects.map((x) => x.id)), projects.length, left)) return;
    App.markBackup(projects.map((x) => x.id));
    if (App.route === 'home') render('home', {});
  };

  // ───── 感想を送る（Google フォーム） ─────
  // 押したときだけ、作者のフォームを新しいタブで開く。アプリの側からは何も付けない（アドレスに作品の名前や版も足さない）。
  // 根拠：新しいタブで開くことは、押す前に知らせる（W3C の技法 G201、GOV.UK Design System「Links」。rel も同じ所）。
  // 画面の終わりに置き、何のために聞くのかを書く（GOV.UK Design System「Feedback」：書いている間のじゃまをしない）
  App.FEEDBACK_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSfTLJoTrgKlwA7m2_moVcFnbOiAeY6CLbxvWJYoSeCA3V-euw/viewform';
  App.feedbackLink = function (opts) {
    opts = opts || {};
    return h('a', {
      class: 'btn feedback-link' + (opts.small ? ' btn-sm' : '') + (opts.ghost ? ' btn-ghost' : ''),
      href: App.FEEDBACK_URL, target: '_blank', rel: 'noopener noreferrer',
      onclick: (e) => {
        if (navigator.onLine !== false) return;
        e.preventDefault();
        toast('インターネットにつながっていないので、フォームを開けません。つながってから、もう一度押してください', 'error');
      },
    }, icon('message'), h('span', null, '感想を送る'), icon('external', 14), h('span', { class: 'visually-hidden' }, '（Google フォームが新しいタブで開きます）'));
  };

  App.importBackup = async function () {
    const file = await UI.pickFile('.json,application/json');
    if (!file) return;
    try {
      let data = JSON.parse(await UI.readFileText(file));
      // パスワード付きのバックアップ
      if (data && data.encrypted && NS.Secure && NS.Secure.isSealed(data.encrypted)) {
        const box = data.encrypted;
        const plain = await NS.Secure.askPassword({
          title: 'パスワード付きのバックアップ',
          message: `「${file.name}」はパスワードで守られています。書き出したときのパスワードを入れてください。`,
          account: '綴り（バックアップ）',
          okLabel: '開く',
          verify: (pw) => NS.Secure.open(box, pw, 'backup'),
        });
        if (plain == null) return;
        data = JSON.parse(plain);
      }
      if (!data || typeof data !== 'object') throw new Error('作品データが見つかりません');
      const projects = data.projects || (data.project ? [data.project] : (data.chapters ? [data] : []));
      // ネタのメモだけのバックアップ（作品をまだ1つも作っていない人）も読み込める
      const hasNeta = !!(NS.Neta && data.neta);
      if (!projects.length && !hasNeta) throw new Error('作品データが見つかりません');
      const proofs = data.proofs && typeof data.proofs === 'object' ? data.proofs : {};
      let last = null, kept = 0;
      for (const p of projects) {
        const from = p && typeof p === 'object' ? p.id : '';
        last = await Store.importProject(p);
        // 「書いた日の証拠」も戻す（戻せなくても、作品は読み込めている）
        if (NS.DateProof && last && Object.prototype.hasOwnProperty.call(proofs, from)) { try { kept += await NS.DateProof.unpack(last.id, proofs[from]); } catch (e) { console.warn(e); } }
      }
      // ペンネーム：この端末でまだ決めていないときだけ、使うかどうかを聞く（決めてある名前は、書き換えない）
      const pen = NS.PenName ? NS.PenName.clean(data.penName) : '';
      if (pen && !NS.PenName.value && await UI.confirm(`このバックアップには、ペンネーム「${pen}」が入っています。この端末でも、この名前を使いますか？`, { okLabel: '使う' })) {
        try { await NS.PenName.set(pen); } catch (e) { console.warn(e); }
      }
      // ネタのメモ：同じメモは足さない（上書きもしない）
      let netaAdded = 0;
      if (hasNeta) { try { netaAdded = await NS.Neta.unpack(data.neta); } catch (e) { console.warn(e); } }
      if (!projects.length) {
        toast(netaAdded ? UI.tf('ネタのメモ {n}件を読み込みました', { n: netaAdded }) : '新しく読み込むものはありませんでした');
        if (App.route === 'home') render('home', {});
        return;
      }
      toast(projects.length + '件の作品を読み込みました' + (kept ? `（書いた日の証拠 ${kept}件も）` : '') + (netaAdded ? `（ネタのメモ ${netaAdded}件も）` : ''));
      if (App.route === 'home') render('home', {});
      if (projects.length === 1 && last) App.openProject(last.id);
    } catch (e) {
      toast('読み込めませんでした：' + e.message, 'error');
    }
  };

  // ───── 作品一覧（ホーム） ─────
  const Home = {
    async mount(view) {
      const wrap = h('div', { class: 'home' });
      view.appendChild(wrap);
      // お知らせ（更新で変わったこと）の入り口は、いつもここ。勝手には開かない（js/news.js）
      if (NS.News) wrap.appendChild(NS.News.strip());
      // 水曜のメンテナンスの知らせと、点検の結果（あるときだけ。js/maintenance.js）
      if (NS.Maintenance) wrap.appendChild(NS.Maintenance.strip());
      wrap.appendChild(h('section', { class: 'home-hero' },
        // 「むひつ」とも読めるので、読み（ゆめふで）をルビで添える
        h('h1', null, h('ruby', null, '夢筆', h('rt', null, 'ゆめふで')), h('small', null, '小説執筆スタジオ')),
        h('p', { class: 'muted' }, '原稿（縦書きでも）・添削・設定資料・設定矛盾チェック・キャラ相関図・アイデア帳（伏線・読み方）・プロット・空想地図（世界地図・国・距離と旅の日数）・プレビュー・辞書・投稿サイト用の書き出し・電子書籍（EPUB）・Word（応募書式）・原稿用紙での印刷を、ひとつの作品ごとにまとめて管理できます。データはこの端末のブラウザ内に保存されます' + (Store.vault && Store.vault.on ? (Store.vault.login ? '（メールアドレスとパスワードから作った鍵で暗号化しています）。' : '（パスワードで暗号化しています）。') : '。')),
        h('div', { class: 'row wrap' },
          btn('新しい作品', { icon: 'plus', primary: true, onClick: async () => {
            const t = await UI.prompt('新しい作品', '', { placeholder: '作品名', okLabel: '作成' });
            if (t != null) App.createProject(t.trim() || '無題の作品');
          } }),
          btn('サンプル作品を開く', { icon: 'sparkles', onClick: async (e) => {
            // サンプルの地図の地形を作るのに少し時間がかかる（スマホでは0.5秒ほど）。先に「用意しています」と出してから作る
            // （押してもしばらく何も変わらない、とならないように。web.dev「Optimize Interaction to Next Paint」）
            const b = e && e.currentTarget;
            const label = b && b.querySelector('span');
            if (b) { if (b.disabled) return; b.disabled = true; b.setAttribute('aria-busy', 'true'); }
            if (label) label.textContent = NS.UI.tf('用意しています…');
            try {
              await UI.afterPaint();
              const p = NS.Sample.create();
              await Store.saveProject(p);
              App.openProject(p.id, 'write');
            } catch (err) {
              toast('サンプル作品を開けませんでした：' + err.message, 'error');
              if (label) label.textContent = NS.UI.tf('サンプル作品を開く');
              if (b) { b.disabled = false; b.removeAttribute('aria-busy'); }
            }
          } }),
          btn('質問する', { icon: 'ask', ghost: true, class: 'home-ask', title: '使い方や「こんな機能はある？」を、ことばで聞けます（無料）', onClick: () => NS.AskView.open() }),
          btn('使い方を見る', { icon: 'info', ghost: true, title: '実際に操作しながら覚える体験レッスンと、よくある質問', onClick: () => NS.Tour && NS.Tour.menu() }),
          Store.vault && Store.vault.on && NS.Lock ? (Store.vault.login
            ? btn('ログアウト', { icon: 'lock', ghost: true, class: 'home-lock', title: '今すぐログアウトする（次に開くときに、メールアドレスとパスワードでログインします）', onClick: () => NS.Lock.lockNow('manual') })
            : btn('ロックする', { icon: 'lock', ghost: true, class: 'home-lock', title: '今すぐロックする（次に開くときにパスワードを聞きます）', onClick: () => NS.Lock.lockNow('manual') })) : null,
          NS.NetaView ? btn(NS.Neta && NS.Neta.count ? UI.tf('ネタのメモ {n}', { n: NS.Neta.count }) : 'ネタのメモ', {
            icon: 'bulb', ghost: true, class: 'home-neta',
            title: '作品を作らなくても書けるメモ。あとから、好きな作品のアイデア帳に取り込めます',
            onClick: () => NS.NetaView.open(),
          }) : null,
          btn('バックアップから読み込む', { icon: 'upload', ghost: true, onClick: App.importBackup }),
          btn('テキストを取り込む', { icon: 'file', ghost: true, title: 'ほかのアプリで書いた .txt・.md の原稿から作品を作ります', onClick: () => NS.ImportDialog.open({ mode: 'new' }) }),
          App.canInstall() ? btn('アプリとして入れる', { icon: 'download', ghost: true, title: 'ホーム画面やデスクトップから開けるアプリとして入れます（オフラインでも使えます）', onClick: App.install }) : null)));
      const listEl = h('section', { class: 'project-grid' });
      const notice = h('div');
      wrap.appendChild(notice);
      wrap.appendChild(h('h2', { class: 'section-title' }, '作品'));
      wrap.appendChild(listEl);
      const list = await Store.listProjects();
      if (NS.Maintenance) NS.Maintenance.count(list.length);
      // はじめて開いた人へ：体験レッスンのおすすめ（「あとで」を押すか、一度レッスンを終えたら出さない）
      if (NS.Tour && !UI.lsGet('tsuzuri.tourOffered', false) && !(NS.Tour.done() || []).length) {
        const card = h('div', { class: 'tour-welcome' },
          h('div', null, h('strong', null, 'はじめての方へ'), h('p', { class: 'small' }, '練習用の作品「練習帳」で、まず1分だけ、実際に書いてみましょう。あなたの作品は変わりません。くわしいレッスン（添削・設定資料・地図など）は「使い方」から。')),
          h('div', { class: 'row wrap' },
            btn('1分で試す', { icon: 'play', primary: true, small: true, onClick: () => { UI.lsSet('tsuzuri.tourOffered', true); NS.Tour.start(NS.Tour.FIRST || 'basics'); } }),
            btn('あとで', { ghost: true, small: true, onClick: () => { UI.lsSet('tsuzuri.tourOffered', true); card.remove(); } })));
        notice.appendChild(card);
      }
      if (NS.AutoBackup && NS.AutoBackup.state === 'need-permission') {
        const ab = h('div', { class: 'backup-notice' },
          h('span', null, `フォルダ（${NS.AutoBackup.folder}）への自動バックアップを続けるには、書き込みを許可してください。`),
          btn('続ける', { icon: 'check', small: true, primary: true, onClick: async () => { if (await NS.AutoBackup.resume()) { ab.remove(); toast('自動バックアップを続けます'); } } }),
          btn('やめる', { small: true, ghost: true, onClick: async () => { await NS.AutoBackup.stop(); ab.remove(); } }));
        notice.appendChild(ab);
      }
      const due = list.filter((m) => App.backupDue(m));
      if (due.length) {
        const d = App.backupDue(due[0]);
        notice.appendChild(h('div', { class: 'backup-notice' },
          h('span', null, due.length === 1
            ? `「${due[0].title}」は${d.days == null ? 'まだ一度もバックアップしていません' : `最後のバックアップから${d.days}日たっています`}。ブラウザのデータが消えると作品も消えるので、書き出しておきましょう。`
            : `${due.length}つの作品が、しばらくバックアップされていません。ブラウザのデータが消えると作品も消えるので、書き出しておきましょう。`),
          btn('すべての作品をバックアップ', { icon: 'save', small: true, primary: true, onClick: App.exportAll }),
          BG() ? btn('くわしく', { small: true, ghost: true, title: 'バックアップがどこに入るか・見つけ方・戻し方', onClick: () => BG().open() }) : null));
      }
      if (!list.length) {
        listEl.appendChild(h('div', { class: 'empty' }, h('p', null, 'まだ作品がありません。「新しい作品」か「サンプル作品を開く」から始めましょう。')));
      }
      list.forEach((m) => {
        const more = btn('', { icon: 'more', ghost: true, small: true, title: 'その他の操作' });
        more.addEventListener('click', (e) => {
          e.stopPropagation();
          UI.menu(more, [
            { label: '名前を変更', icon: 'pen', onClick: async () => {
              const p = await readWork(m.id);
              if (!p) return;
              const t = await UI.prompt('作品名', p.title);
              if (t && t.trim()) { p.title = t.trim(); await Store.saveProject(p); if (App.project && App.project.id === p.id) { App.project.title = p.title; renderChrome(); } render('home', {}); }
            } },
            { label: '題名を調べる', icon: 'search', onClick: () => {
              if (NS.TitleDialog) NS.TitleDialog.open({ title: m.title, project: { id: m.id } });
            } },
            { label: '複製', icon: 'copy', onClick: async () => {
              const p = await readWork(m.id);
              if (!p) return;
              p.id = UI.uid('p');
              p.title += '（コピー）';
              await Store.saveProject(p);
              render('home', {});
            } },
            { label: 'バックアップを書き出す', icon: 'save', onClick: async () => {
              const p = await readWork(m.id);
              if (!p) return;
              if (!await App.writeBackup(UI.safeFilename(p.title) + '_' + UI.today() + '.tsuzuri.json', await App.backupOf({ project: p }, [p.id]))) return;
              App.markBackup([p.id]);
              render('home', {});
            } },
            null,
            { label: '削除（ごみ箱へ）', icon: 'trash', danger: true, onClick: async () => {
              // 中身がもうない作品は、ごみ箱に入れて戻すことができないので、そう伝えてから、一覧の行だけを外す
              if (await Store.isGone(m.id)) {
                // 「書いた日の証拠」に、その時の本文が残っていれば、先に取り出せるようにする
                const kept = NS.DateProof ? await NS.DateProof.lastText(m.id) : null;
                if (kept && await UI.confirm(`「${m.title}」のデータはなくなっていますが、「書いた日の証拠」に、${UI.fmtDate(kept.at, true)} の本文が残っています。テキストで書き出しますか？`, { okLabel: '書き出す' })) {
                  UI.download(UI.safeFilename(m.title) + '_証拠に残っていた本文.txt', new Blob([kept.text], { type: 'text/plain;charset=utf-8' }));
                }
                if (!(await UI.confirm(`「${m.title}」は、この端末の中でデータがなくなっていて、読めません。一覧から外しますか？ バックアップのファイルがあるときは、外さずに「バックアップから読み込む」を使うと、元に戻せます。`, { danger: true, okLabel: '一覧から外す' }))) return;
                if (App.project && App.project.id === m.id) { App.project = null; renderChrome(); }
                await Store.dropGone(m.id);
                render('home', {});
                return;
              }
              if (!(await UI.confirm(`「${m.title}」をごみ箱に移します。${Store.TRASH_DAYS}日間は、ホームの「ごみ箱」から元に戻せます。`, { danger: true, okLabel: 'ごみ箱へ' }))) return;
              await App.trashProject(m.id);
            } },
          ]);
        });
        const card = h('div', {
          class: 'project-card' + (App.project && App.project.id === m.id ? ' current' : ''), tabindex: 0, role: 'button',
          onclick: () => App.openProject(m.id),
          onkeydown: (e) => { if (e.key === 'Enter') App.openProject(m.id); },
        },
        h('div', { class: 'project-card-head' }, h('h3', null, m.title), more),
        h('div', { class: 'project-card-meta' },
          NS.Tour && NS.Tour.practiceId && m.id === NS.Tour.practiceId() ? h('span', { class: 'project-badge', title: '使い方のレッスンで使う、練習用の作品です' }, '練習用') : null,
          h('span', null, UI.tf('{n}字', { n: UI.fmtNum(m.chars || 0) })),
          h('span', null, UI.tf('{n}話', { n: m.chapters || 0 })),
          h('span', null, UI.tf('更新 {t}', { t: UI.relTime(m.updatedAt) }))),
        (() => {
          const pc = App.pace({ total: m.goal, deadline: m.deadline }, m.chars);
          if (!pc) return null;
          return h('div', { class: 'project-card-pace' + (pc.late ? ' late' : pc.done ? ' done' : '') },
            pc.done ? '目標の字数に届きました' : pc.free ? (pc.late ? '締め切りを過ぎています' : `締め切りまであと${pc.daysLeft}日`)
              : pc.late ? `締め切りを過ぎています（残り${UI.fmtNum(pc.remaining)}字）` : `締め切りまであと${pc.daysLeft}日・1日${UI.fmtNum(pc.perDay)}字`,
            m.goal ? h('span', { class: 'meter' }, h('span', { style: { width: Math.min(100, Math.round((m.chars || 0) / m.goal * 100)) + '%' } })) : null);
        })());
        listEl.appendChild(card);
      });
      // ごみ箱（消した作品）
      const trash = await Store.listTrash();
      if (trash.length) {
        wrap.appendChild(h('details', { class: 'home-trash' },
          h('summary', { class: 'small muted' }, `ごみ箱（${trash.length}）— 消した作品は${Store.TRASH_DAYS}日間ここに残ります`),
          h('div', { class: 'trash-list' }, trash.map((t) => {
            const left = Math.max(0, Store.TRASH_DAYS - Math.floor((Date.now() - t.deletedAt) / 86400000));
            return h('div', { class: 'trash-row' },
              h('div', null, h('strong', null, t.title), h('span', { class: 'small muted' }, `${UI.fmtNum(t.chars || 0)}字・${UI.relTime(t.deletedAt)}に削除・あと${left}日で完全に消えます`)),
              btn('戻す', { small: true, onClick: async () => {
                try { await Store.restoreProject(t.id); } catch (e) {
                  if (e && e.code === 'LOCKED') return;
                  console.error(e);
                  toast(`「${t.title}」を、戻せませんでした：` + (Store.trouble(e) ? 'データを読めません' : (e && e.message) || e), 'error');
                  return;
                }
                render('home', {}); toast(`「${t.title}」を戻しました`);
              } }),
              btn('', { icon: 'trash', small: true, ghost: true, title: '完全に削除', onClick: async () => {
                const n = NS.DateProof ? await NS.DateProof.count(t.id) : 0;
                if (!(await UI.confirm(`「${t.title}」を完全に削除します。元に戻せません。` + (n ? `この作品の「書いた日の証拠」${n}件も消えます。取っておきたいときは、先に「戻す」を押して、証拠を書き出してください。` : ''), { danger: true, okLabel: '完全に削除' }))) return;
                await Store.purgeProject(t.id);
                render('home', {});
              } }));
          }))));
      }
      wrap.appendChild(h('section', { class: 'home-feedback', 'aria-labelledby': 'home-feedback-title' },
        h('div', null,
          h('h2', { id: 'home-feedback-title' }, '夢筆の感想を聞かせてください'),
          h('p', { class: 'small' }, '使いやすかった所、困った所、ほしい機能など、ひとことでも助かります。夢筆をよくするための参考にします。'),
          h('p', { class: 'small muted' }, 'Google フォームが、新しいタブで開きます。作品の中身は送りません。')),
        App.feedbackLink()));
      wrap.appendChild(NS.Rights.footer());
    },
  };

  // ───── アプリとして入れる（PWA） ─────
  let installEvent = null;
  // ホーム画面に入れたアプリとして開いているか（js/shape.js）
  App.standalone = () => NS.Shape.asApp();
  /** 横画面をやめる（年表の「縦に戻す」）。ボタンで横にしたときは、その前の向きに戻す。設定で「横画面」を選んでいたときは、設定も「端末に合わせる」にする */
  App.upright = async function () {
    if (NS.Shape.keep !== 'landscape') { NS.Shape.release(); return; }
    await NS.Shape.setKeep('');
    if (App.settings.orient) { App.settings.orient = ''; App.saveSettings(); }
  };
  App.canInstall = () => !!installEvent && !App.standalone();
  App.install = async function () {
    if (!installEvent) return false;
    installEvent.prompt();
    const r = await installEvent.userChoice.catch(() => null);
    installEvent = null;
    if (App.route === 'home') render('home', {});
    return !!(r && r.outcome === 'accepted');
  };
  App.isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // 前に入れたアプリ（manifest が fullscreen・theme_color が青だったころに入れたもの）の案内。
  // スマホの下の帯（ナビゲーションバー）の色と出方は、入れたときの manifest がアプリの中に残っていて、ページからは変えられない
  // （Chromium の WebappIntentDataProvider.java：入れたアプリの下の帯は manifest の theme_color、無ければ Chrome の決まった色（端末のライト・ダークに合わせる）。
  //  ImmersiveModeController.java：fullscreen で入れたアプリは、スワイプで出した帯を出したままにする）。
  // Chrome がアプリを作り直す（chrome://webapks の Update、または自動の更新）か、入れ直すと、今の manifest になる
  // （パソコンのブラウザの全画面（F11）も display-mode が fullscreen になるので、Android に限る）
  App.oldInstall = () => !!(NS.Immersive && NS.Immersive.appFullscreen()) && /Android/i.test(navigator.userAgent || '');
  /** Android のホーム画面に入れた、今の入れ方のアプリ（下の帯は Chrome の決まった色で、端末のライト・ダークに合わせて変わる） */
  App.androidApp = () => App.standalone() && !App.oldInstall() && /Android/i.test(navigator.userAgent || '');
  const copyText = async (text) => {
    try { await navigator.clipboard.writeText(text); toast('コピーしました：' + text); } catch (e) { toast('コピーできませんでした。手で入れてください：' + text, 'error'); }
  };
  App.showBarHelp = function () {
    const site = new URL('./', location.href).href;
    const code = (t) => h('code', { class: 'bar-help-code' }, t);
    modal({
      title: '下の帯の色を直す（アプリの更新）',
      body: h('div', { class: 'stack-sm bar-help' },
        h('p', null, '下の青い帯は、このアプリをホーム画面に入れたときの色が、アプリの中に残っているものです。夢筆の側からは変えられないため、Chrome にアプリを作り直してもらいます。'),
        h('p', null, '作り直すと、帯は端末のライト・ダークの設定に合わせて、ライトのときは白、ダークのときは黒に近い色になります。画面に触れるとゲームのように隠れ、下の端からスワイプしたときは、画面の上に重なって出るようになります。'),
        h('h3', { class: 'form-section' }, '方法1：Chrome で更新する（作品はそのまま・おすすめ）'),
        h('ol', null,
          h('li', null, 'Chrome を開き、アドレスバーに ', code('chrome://webapks'), ' と入れて開きます。 ',
            btn('コピー', { small: true, ghost: true, onClick: () => copyText('chrome://webapks') })),
          h('li', null, '「夢筆（ゆめふで）— 小説執筆スタジオ」の欄の、いちばん下の「Update 夢筆（ゆめふで）…」ボタンを押します（アプリの名前がまだ前の「綴り」のままなら、「綴り — 小説執筆スタジオ」の欄の「Update 綴り…」です）。'),
          h('li', null, '夢筆を閉じます（最近使ったアプリの一覧からも消します）。ホーム画面からもう一度開き、10 秒ほど待ちます。'),
          h('li', null, 'もう一度、夢筆を閉じます。数分すると、新しいアプリに入れ替わります（同じ画面の「Display Mode」が standalone になります）。')),
        h('h3', { class: 'form-section' }, '方法2：入れ直す（chrome://webapks に夢筆が無いとき）'),
        h('ol', null,
          h('li', null, 'まず作品をすべて書き出しておきます（念のため）。 ',
            btn('すべての作品をバックアップ', { small: true, icon: 'save', onClick: () => App.exportAll() })),
          h('li', null, 'ホーム画面の夢筆のアイコンを長押しして、アンインストール（削除）します。'),
          h('li', null, 'Chrome で ', code(site), ' を開き、右上のメニュー（︙）の「アプリをインストール」（または「ホーム画面に追加」）で入れ直します。 ',
            btn('コピー', { small: true, ghost: true, onClick: () => copyText(site) })),
          h('li', null, '作品は Chrome の中に保存されているので、ふつうはそのまま出ます。出ないときは、最初の画面（作品の一覧）の「バックアップから読み込む」で、書き出したファイルを読み込みます。')),
        h('p', { class: 'small muted' }, '新しいアプリの帯の色は、夢筆の「テーマ」ではなく、端末（Chrome）のライト・ダークの設定に合わせて変わります。夢筆のテーマを「端末に合わせる」にしておくと、帯と画面の色がいつもそろいます。帯をいつも出しておきたいときは、設定 → 表示・入力 →「全画面」を切ってください。')),
      actions: [{ label: '閉じる', primary: true }],
    });
  };
  /** 前に入れたアプリなら、開いたときに一度だけ案内を出す（ほかのダイアログが出ているときは、次に開いたときに回す） */
  function maybeShowBarHelp() {
    if (!App.oldInstall() || UI.lsGet('tsuzuri.barHelpShown', false)) return;
    setTimeout(() => {
      if (document.querySelector('.modal-overlay') || document.documentElement.classList.contains('touring')) return;
      UI.lsSet('tsuzuri.barHelpShown', true);
      App.showBarHelp();
    }, 700);
  }
  function setupPWA() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      installEvent = e;
      if (App.route === 'home') render('home', {});
    });
    window.addEventListener('appinstalled', () => { installEvent = null; toast('アプリとして入れました'); });
    // サービスワーカー（オフライン・新しい版の取り込み）は js/update.js（http(s) で開いたときだけ）
    if (NS.Update) NS.Update.init();
  }

  /**
   * 今、開き直す（新しい版に入れ替える）と困る処理の途中か。
   * AI の添削・相談の途中、スプリントの途中、画面ごとの途中の操作（地図の描きかけなど）
   */
  App.busy = function () {
    if (NS.AI && NS.AI.busy && NS.AI.busy()) return true;
    const W = NS.Views && NS.Views.write;
    if (W && W.sprintRunning && W.sprintRunning()) return true;
    if (App.current && typeof App.current.busy === 'function' && App.current.busy()) return true;
    return false;
  };

  // ───── 起動 ─────
  /** ほかのサイトの中（iframe）に埋め込まれていたら、作品を開かずに知らせる（だまして操作させる手口を防ぐ） */
  function framedByOtherSite() {
    let framed = false;
    try { framed = window.top !== window.self; } catch (e) { framed = true; }
    if (!framed) return false;
    const app = document.getElementById('app');
    if (app) app.remove();
    const box = h('div', { class: 'framed-warning', role: 'alert' },
      h('h1', null, '夢筆'),
      h('p', null, '安全のため、夢筆はほかのサイトの中では開けません。'),
      h('a', { href: location.href, target: '_top', rel: 'noopener' }, '夢筆を直接開く'));
    document.body.appendChild(box);
    return true;
  }

  /** p が済むか ms 経つまで待つ（読み込み画面を長く出しすぎない） */
  const settle = (p, ms) => Promise.race([Promise.resolve(p).catch((e) => console.error(e)), new Promise((r) => setTimeout(r, ms))]);

  // ───── 起動の安全網 ─────
  // 起動の途中で問題が起きても、画面に閉じ込めず、作品を守る道を出す。作品のデータには触れない（消さない・書き換えない）
  //  ・作品を開くところ（open）が最後まで済まなかった回を数える。2回続けて済まなかったとき（途中で止まった・固まった）は、
  //    前に開いていた作品を開かずに、作品の一覧から始める（同じ作品を開くたびに止まって、アプリごと使えなくなるのを防ぐ）
  //  ・起動の途中で問題が起きたときは、「作品の一覧から開き直す」「すべての作品を書き出す」「もう一度開く」を出す
  const BOOT_TRIES = 'tsuzuri.bootTries';

  function showRescue(err) {
    const old = document.getElementById('rescue');
    if (old) old.remove();
    const status = h('p', { class: 'small', role: 'status', 'aria-live': 'polite' });
    const box = h('div', { id: 'rescue', class: 'rescue', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'rescue-title' },
      h('div', { class: 'rescue-card stack' },
        h('h2', { id: 'rescue-title' }, '夢筆をうまく開けませんでした'),
        h('p', null, '書いた作品はこの端末に残っています（消えていません）。下のどれかを試してください。'),
        h('div', { class: 'rescue-actions' },
          btn('作品の一覧から開き直す', { icon: 'home', primary: true, onClick: () => { UI.lsSet(BOOT_TRIES, 2); location.reload(); } }),
          btn('すべての作品を書き出す（バックアップ）', { icon: 'save', onClick: () => rescueExport(status) }),
          btn('もう一度開く', { icon: 'rotate', ghost: true, onClick: () => location.reload() })),
        status,
        h('p', { class: 'small muted' }, '問題の内容：' + String((err && err.message) || err || '不明'))));
    document.body.appendChild(box);
    const first = box.querySelector('button');
    if (first) first.focus();
  }

  /** 開けなかったときの書き出し：保存してある作品を、整えずにそのまま書き出す（作品の一覧が壊れていても拾う） */
  async function rescueExport(status) {
    status.textContent = NS.UI.tf('書き出しています…');
    try {
      const projects = await Store.rawProjects();
      if (!projects.length) { status.textContent = NS.UI.tf('書き出せる作品が見つかりませんでした'); return; }
      const name = 'yumefude_all_' + UI.today() + '.tsuzuri.json';
      const payload = await App.backupOf({ projects }, projects.map((x) => x.id));
      let done = false;
      try { done = await App.writeBackup(name, payload, projects.length); } catch (e) {
        // パスワードを聞く画面も出せないとき：そのまま書き出す
        console.error(e);
        UI.download(name, JSON.stringify(payload, null, 1), 'application/json');
        done = true;
      }
      status.textContent = done ? projects.length + '作品を書き出しました（ダウンロードのフォルダなどに入っています）' + (projects.missed ? `。読めなかった ${projects.missed}作品は、入っていません` : '') : '';
    } catch (e) {
      status.textContent = e && e.code === 'LOCKED' ? 'アプリのロックがかかっているため書き出せません。「もう一度開く」からパスワードを入れてください'
        : '書き出せませんでした：' + String((e && e.message) || e);
    }
  }

  /** 前回うまく開けなかったので、作品の一覧から始めたことを知らせる */
  function showSafeNote() {
    const bar = h('div', { id: 'safe-start-bar', class: 'conflict-bar notice-bar', role: 'status' },
      h('span', null, '前回うまく開けなかったので、作品の一覧から始めました。作品は消えていません。'),
      btn('閉じる', { small: true, ghost: true, onClick: () => bar.remove() }));
    document.body.appendChild(bar);
  }

  /** 名前を「綴り」から「夢筆」に変えたことを、前から使っている端末に一度だけ知らせる（閉じるまで出しておく） */
  function showRenameNote() {
    const bar = h('div', { id: 'rename-bar', class: 'conflict-bar notice-bar', role: 'status' },
      h('span', null, 'アプリの名前を「夢筆（ゆめふで）」に変えました（前の名前は「綴り」）。作品と設定は、そのままです。'),
      h('div', { class: 'notice-actions' },
        btn('くわしく', { small: true, onClick: () => App.showRenameHelp() }),
        btn('閉じる', { small: true, ghost: true, onClick: () => bar.remove() })));
    document.body.appendChild(bar);
  }

  /** 名前を変えたことの説明（何が変わり、何が変わらないか） */
  App.showRenameHelp = function () {
    modal({
      title: '名前を「夢筆」に変えました',
      body: h('div', { class: 'stack-sm' },
        h('p', null, '新しい名前は「', h('ruby', null, '夢筆', h('rt', null, 'ゆめふで')), '」です。「むひつ」とも読めるので、読みを添えています。前の名前は「綴り（つづり）」でした。'),
        h('ul', null,
          h('li', null, h('strong', null, '作品・設定・ロックは、そのまま'), '使えます。この端末のブラウザの中の保存場所は変えていません。前に書き出したバックアップ（.tsuzuri.json）も、そのまま読み込めます。'),
          h('li', null, h('strong', null, 'ホーム画面のアプリ'), '（Android の Chrome）：アプリを開いたときに、Chrome が新しい名前とアイコンに替えてよいかを聞いてきます（Chrome が確かめるのは1日に1回まで）。受け入れると、充電中で Wi-Fi などにつながっているときに入れ替わるので、替わるまで1日ほどかかることがあります。'),
          h('li', null, h('strong', null, '保存したパスワード'), '：ブラウザやパスワード管理アプリに保存したロック・バックアップのパスワードは、前の名前（「綴り（アプリのロック）」など）のまま使えます。'))),
      actions: [{ label: '閉じる', primary: true }],
    });
  };

  async function start() {
    const Boot = NS.Boot;
    if (framedByOtherSite()) { if (Boot) Boot.finish(true); return; }
    let firstRun = false;
    let gated = false;
    let failed = null;
    let safe = false;
    try {
      await prepare();
      // アプリのロック：作品を読み込む前に、パスワードを聞く（js/lock.js）
      if (NS.Lock && Store.vault && Store.vault.locked) {
        // 新しい版があれば、パスワードを聞く前に取り込む（入れた直後に開き直して、もう一度聞くことのないように）
        if (NS.Update && await NS.Update.atLaunch()) return;
        if (document.fonts && document.fonts.ready) await settle(document.fonts.ready, 800);
        if (Boot) await Boot.finish();
        gated = true;
        await NS.Lock.gate();
      }
      // 作品を開くところが続けて最後まで済まなかったら、前に開いていた作品は開かずに、作品の一覧から始める
      const tries = Math.max(0, Math.floor(+UI.lsGet(BOOT_TRIES, 0) || 0));
      safe = tries >= 2;
      UI.lsSet(BOOT_TRIES, tries + 1);
      firstRun = await open(safe);
      UI.lsSet(BOOT_TRIES, 0);
      // 新しい版があれば、読み込み画面のまま取り込んで開き直す
      if (!gated && NS.Update && await NS.Update.atLaunch()) return;
      // 書体を読み込み終えてから見せる（字が途中で入れ替わって、行がずれるのを見せない。長くは待たない）
      await UI.afterPaint();
      if (document.fonts && document.fonts.ready) await settle(document.fonts.ready, 800);
    } catch (e) {
      console.error(e);
      failed = e;
    }
    // 水曜の決まった時間なら、「メンテナンス中」の画面から始める（読み込み画面が消える前に出して、書く画面をちらっと見せない）
    let care = async () => { if (!failed && NS.Maintenance) { try { await NS.Maintenance.atLaunch(firstRun); } catch (e) { console.error(e); } } };
    if (!failed && NS.Maintenance) { try { await NS.Maintenance.prepare(); } catch (e) { console.error(e); care = async () => {}; } }
    if (!gated) await care();
    if (Boot) await Boot.finish();
    if (NS.Lock) { NS.Lock.done(); NS.Lock.init(); }
    if (gated) await care();
    if (NS.Update) NS.Update.afterLaunch();
    if (failed) { showRescue(failed); return; }
    if (safe) showSafeNote();
    if (App.unread && NS.Maintenance && !NS.Maintenance.visible) {
      const row = (await Store.listProjects()).find((x) => x.id === App.unreadId);
      NS.Maintenance.cannot((row && row.title) || '', App.unread);
    }
    if (Store.mode === 'mem') toast('このブラウザでは保存できません。バックアップを書き出してください', 'error');
    // 名前を変えた知らせ：はじめの案内を出すときは、案内の中で知らせる（帯は出さない。案内の邪魔をしない）
    if (App.renameNotice && !firstRun) showRenameNote();
    if (firstRun) setTimeout(() => NS.Tour.start(NS.Tour.FIRST || 'basics', { auto: true, renewed: !!App.tutorialRenewed }), 150);
    else maybeShowBarHelp();
  }

  /** 作品を読む前の用意（色・全画面・保存の場所） */
  async function prepare() {
    setupPWA();
    // 画面の言葉（前に選んでいれば、その言葉の表を読み込む。日本語のときは何も読み込まない）
    if (NS.I18N) {
      try { await NS.I18N.init(); } catch (e) { console.warn(e); }
      // 言葉を変えたら、メニューや上の帯も作り直す（画面の中身は App.navigate が作り直す）
      NS.I18N.watch(() => { try { renderChrome(); } catch (e) { console.warn(e); } });
    }
    App.applySettings();
    installFullSpace();
    // スマホ・タブレットでは、ゲームのアプリのように全画面で使う（js/immersive.js）
    if (NS.Immersive) NS.Immersive.init(() => App.settings);
    await Store.init();
  }

  /**
   * 作品を読み込み、最初の画面を出す。はじめて開いたとき（ツアーを始めるとき）は true。
   * safe が true のときは、前に開いていた作品を開かずに、作品の一覧から始める（起動の安全網）
   */
  async function open(safe) {
    if (NS.AutoBackup) NS.AutoBackup.init().then(() => { if (App.route === 'home') render('home', {}); });
    if (NS.PenName) NS.PenName.load(); // ペンネーム（js/penname.js）
    // ネタのメモ（js/neta.js）。数だけ先に読んで、作品の一覧のボタンに出す
    if (NS.Neta) NS.Neta.load().then(() => { if (App.route === 'home') render('home', {}); });
    if (NS.DateProof && !safe) NS.DateProof.start(); // 書いた日の証拠：使っている作品があるときだけ動く
    window.addEventListener('popstate', () => {
      const r = parseHash();
      render(r.route, r.params);
    });
    window.addEventListener('storage', (e) => {
      if (e.key === 'tsuzuri.saved' && e.newValue) {
        try { onOtherTabSaved(JSON.parse(e.newValue)); } catch (err) { /* 何もしない */ }
      }
    });
    window.addEventListener('beforeunload', (e) => {
      if (App.locking) return; // ロックするために開き直すとき（保存は済ませてある）
      if (App.saveState === 'dirty' || App.saveState === 'saving' || App.conflict) {
        saveDebounced.flush();
        e.preventDefault();
        e.returnValue = '';
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && App.saveState === 'dirty') App.saveNow().then(() => { if (NS.AutoBackup) NS.AutoBackup.writeNow(); });
    });
    const lastId = safe ? null : UI.lsGet('tsuzuri.current', null);
    if (lastId) {
      try {
        const p = await Store.loadProject(lastId);
        if (p) App.project = p;
      } catch (e) {
        // その作品だけが読めないとき：作品の一覧から始めて、わけを知らせる（ほかの失敗は「起動の安全網」へ）
        App.unread = Store.trouble(e);
        if (!App.unread) throw e;
        console.warn(e);
        App.unreadId = lastId;
        if (App.unread !== 'later') UI.lsSet('tsuzuri.current', null); // もう読めない作品は、次からは開こうとしない
      }
    }
    renderChrome();
    // 使い方の案内を、読むだけのツアーから体験レッスンに作り直した（版 2）。前の版を使っていた端末では、
    // 案内の記録（終えたツアー・おすすめを出したか）だけを一度消して、新しいレッスンをもう一度おすすめする。
    // 作品（IndexedDB）・設定（tsuzuri.settings）・ロック・バックアップの記録には触れない
    // （前の版で案内を使っていたかは、記録を消す前に見ておく）
    const usedBefore = !!UI.lsGet('tsuzuri.tourAutoStarted', false) || (!!NS.Tour && (NS.Tour.done() || []).length > 0);
    // 名前を「綴り」から「夢筆（ゆめふで）」に変えた。前から使っている端末には、開いたときに一度だけ知らせる。
    // 何も消さない（この端末のブラウザの中の保存場所の名前 tsuzuri.* もそのまま）。
    // はじめて開いた端末・まだ作品のない端末には知らせない（どちらでも、次からは出さない）
    App.renameNotice = false;
    if (!safe && !UI.lsGet('tsuzuri.renameNoticed', false)) {
      // 前から使っているか：この端末に作品があるか（ロックを外したあとなので読める）
      try { App.renameNotice = (await Store.listProjects()).length > 0; } catch (e) { App.renameNotice = false; }
      UI.lsSet('tsuzuri.renameNoticed', true);
    }
    // お知らせ：前から使っている端末でだけ、新しいものを「新着」にする（はじめての人には出さない）
    if (NS.News && !NS.News.started()) {
      let used = usedBefore || !!App.project;
      if (!used) { try { used = (await Store.listProjects()).length > 0; } catch (e) { used = false; } }
      NS.News.begin(used);
    }
    if (UI.lsGet('tsuzuri.tutorialVer', 0) < 2) {
      ['tsuzuri.toursDone', 'tsuzuri.tourAutoStarted', 'tsuzuri.tourOffered'].forEach((k) => { try { localStorage.removeItem(k); } catch (e) { /* 保存できない環境 */ } });
      UI.lsSet('tsuzuri.tutorialVer', 2);
    }
    // 案内を作り直した（版 3：1分の練習・その場のヒント・スマートフォンでは打つ間1行の帯）。
    // 前の版で一度でも案内を出した端末には、開いたときに一度だけ「新しくしました」と知らせる。
    // 何も消さない（終えたレッスンの記録・作品・設定はそのまま）
    let renewed = false;
    if (UI.lsGet('tsuzuri.tutorialVer', 0) < 3) {
      renewed = !!NS.Tour && usedBefore;
      UI.lsSet('tsuzuri.tutorialVer', 3);
    }
    // 説明の文を、だれにでもわかるように書き直した（版 4：押すボタンを絵で示す・番号つきの手順・ことばの説明・「困ったとき」）。
    // 前の版で一度でも案内を出した端末には、開いたときに一度だけ「わかりやすくしました」と知らせる。何も消さない
    if (UI.lsGet('tsuzuri.tutorialVer', 0) < 4) {
      renewed = renewed || (!!NS.Tour && usedBefore);
      UI.lsSet('tsuzuri.tutorialVer', 4);
    }
    // はじめて開いたときは、1分の練習をすすめる（この端末で一度だけ。「あとで」を選んでも、次からは出さない）
    // （読み込み画面が消えてから出す）
    const firstRun = !!NS.Tour && (renewed || (!UI.lsGet('tsuzuri.tourAutoStarted', false) && !(NS.Tour.done() || []).length));
    if (firstRun) { UI.lsSet('tsuzuri.tourAutoStarted', true); UI.lsSet('tsuzuri.tourOffered', true); }
    App.tutorialRenewed = renewed;
    const r = parseHash();
    await settle(render(App.project ? r.route : 'home', r.params), 3000);
    return firstRun;
  }

  NS.App = App;
  NS.ROUTES = ROUTES;
  document.addEventListener('DOMContentLoaded', start);
})(window.Tsuzuri = window.Tsuzuri || {});
