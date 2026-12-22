/*
 * 夢筆 お試し版 — いつも、置いてあるいちばん新しい版を出す（tools/make.mjs が、info.js のすぐあとに入れる）
 *
 * お試し版にはサービスワーカーを置かない（本番だけ）ので、ブラウザに残っていた前のページや、開いたままにしていたタブが、
 * そのまま出ることがある（「直っていない」と見えてしまう）。そこで、開いたとき・画面に戻ったときに、置いてある版を確かめる。
 *  ・新しい版があって、まだ何もさわっていないとき：読み込み画面のまま、新しい版で開き直す
 *  ・もう使い始めているとき：下に知らせを出す。押すと、書きかけを保存してから、新しい版で開く
 *  ・つながらないとき・返事が遅いとき：待たずに、いまの版で始める
 *  ・開き直しても版が変わらないとき（置き直している途中など）：くり返さず、知らせだけを出す
 */
(function () {
  'use strict';
  const meta = document.querySelector('meta[name="otameshi-build"]');
  if (!window.OTAMESHI || !meta) return;
  const MINE = meta.content;    // このページの版（index.html に書いてある）
  const WAIT = 1500;            // 開いたとき、返事を待って読み込み画面を出しておく長さ
  const GAP = 60 * 1000;        // 画面に戻ったときに確かめる間隔（これより短い間には確かめない）
  const AGAIN = 2 * 60 * 1000;  // この間に、同じ版へ自動で開き直していたら、自動ではしない
  const KEY = 'otameshiReload'; // sessionStorage（guard.js が、お試し版の名前を付ける）
  const page = location.pathname + location.search;
  const folder = location.pathname.replace(/[^/]*$/, '');
  let used = false;     // 指・マウス・キーで、何かした
  let last = 0;
  let going = false;
  let bar = null;
  ['pointerdown', 'keydown'].forEach((t) => window.addEventListener(t, (e) => { if (e.isTrusted) used = true; }, { capture: true, passive: true }));

  /** 置いてある版の印。分からないとき（つながらない など）は、いまの版と同じとみなす */
  async function latest() {
    last = Date.now();
    try {
      const r = await fetch(folder + 'otameshi/info.js', { cache: 'no-store' });
      const m = r.ok && /"build":"([0-9a-f]+)"/.exec(await r.text());
      return m ? m[1] : MINE;
    } catch (e) { return MINE; }
  }
  const log = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  const loops = (to) => { const l = log(); return l.to === to && Date.now() - l.at < AGAIN; };

  /** 新しい版で開き直す（書きかけは、先に保存する） */
  async function go(to) {
    if (going) return;
    going = true;
    const NS = window.Tsuzuri || {}; const App = NS.App;
    if (bar) bar.hidden = true;
    if (NS.Boot) { if (App && App.route) NS.Boot.show('新しいお試し版にしています…'); else NS.Boot.status('新しいお試し版にしています…'); }
    try {
      if (App && App.project && App.saveState !== 'saved') await App.saveNow();
      if (App && App.project && App.saveState !== 'saved') throw new Error('保存できません');
    } catch (e) {
      going = false;
      if (NS.Boot) NS.Boot.finish(true);
      if (NS.UI) NS.UI.toast('書きかけを保存できなかったため、いまの版のままにしました', 'error');
      return;
    }
    try { sessionStorage.setItem(KEY, JSON.stringify({ to, at: Date.now() })); } catch (e) { /* 数えられなくても続ける */ }
    try { await fetch(page, { cache: 'reload' }); } catch (e) { /* 開き直しで、もう一度取りに行く */ }
    location.reload();
  }
  function tell(to) {
    const UI = window.Tsuzuri && window.Tsuzuri.UI;
    if (!UI || !document.body) return;
    if (!bar) { bar = UI.h('div', { class: 'update-bar otameshi-fresh', role: 'status' }); document.body.appendChild(bar); }
    UI.clear(bar);
    bar.append(UI.icon('rotate', 18), UI.h('span', { class: 'update-bar-text' }, '新しいお試し版があります'), UI.btn('新しい版で開く', { small: true, primary: true, onClick: () => go(to) }), UI.btn('', { small: true, ghost: true, icon: 'x', title: '閉じる', onClick: () => { bar.hidden = true; } }));
    bar.hidden = false;
  }

  // ── 開いたとき：アプリが「新しい版があるか」を確かめる所（本番は js/update.js の atLaunch）で、いっしょに確かめる。
  //    ここで true を返すと、アプリは読み込み画面を出したまま、開き直されるのを待つ
  const first = latest();
  const pause = (ms) => new Promise((ok) => setTimeout(() => ok(null), ms));
  document.addEventListener('DOMContentLoaded', () => {
    const U = window.Tsuzuri && window.Tsuzuri.Update;
    if (!U || !U.atLaunch || !U.afterLaunch) return;
    const { atLaunch, afterLaunch } = U;
    U.atLaunch = async function () {
      const to = await Promise.race([first, pause(Math.max(0, WAIT - performance.now()))]);
      if (to && to !== MINE && !loops(to)) { await go(to); if (going) return true; }
      return atLaunch.call(this);
    };
    // 返事が間に合わなかったとき・開き直しても変わらなかったとき
    U.afterLaunch = function () {
      const r = afterLaunch.call(this);
      first.then((to) => { if (to === MINE || going) return; if (used || loops(to)) tell(to); else go(to); });
      return r;
    };
  });

  // ── 画面に戻ったとき（ほかのタブやアプリから・「戻る」で）
  async function back() {
    if (document.visibilityState !== 'visible' || going || Date.now() - last < GAP) return;
    used = false;
    const to = await latest();
    if (to === MINE || going) return;
    const NS = window.Tsuzuri || {};
    const quiet = !used && NS.App && NS.App.route === 'home' && !document.querySelector('.modal-overlay, .popover, .popmenu, .tour-layer');
    if (quiet && !loops(to)) go(to); else tell(to);
  }
  document.addEventListener('visibilitychange', back);
  window.addEventListener('pageshow', (e) => { if (e.persisted) { last = 0; back(); } });
})();
