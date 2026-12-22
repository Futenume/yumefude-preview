/*
 * 夢筆 お試し版 — 練習帳だけ使えるようにする・お試し版だと分かるようにする（アプリのほかのファイルのあとに読み込む）
 *  ・新しい作品・取り込み・バックアップの読み込みは断る（お試し版で本当の作品を書いてしまい、本番で見つからない、とならないように）。
 *    「新しい作品」のボタンは、案内の説明が指しているので出したままにし、押したら理由を知らせる。ほかの入口は一覧に出さない
 *  ・作品の一覧の上に、ここが何か・自分の作品はどこか・今回の新しいところを書く
 *  ・画面のいちばん上に「お試し版」の札をいつも出す（押す所はふさがない）
 */
(function (NS) {
  'use strict';
  const { UI, App, Store, Tour } = NS;
  const { h, btn, toast } = UI;
  const INFO = window.OTAMESHI_INFO || {};
  const day = String(INFO.date || '').replace(/^\d+-0?(\d+)-0?(\d+)$/, '$1月$2日');
  const SORRY = 'お試し版で使えるのは、練習帳だけです。作品は、いつもの夢筆で作ってください';
  const refuse = async () => { toast(SORRY, 'info'); return null; };

  // ───── 練習帳（と、見学ツアーが使うサンプル）のほかは、作らせない・保存させない ─────
  const allowed = (p) => !!p && (p.practice === true || Tour.isPractice(p) || p.sample === true || /（サンプル）$/.test(p.title || ''));
  const save = Store.saveProject;
  Store.saveProject = function (p, ...rest) {
    if (!allowed(p)) return Promise.reject(new Error(SORRY));
    return save.call(this, p, ...rest);
  };
  Store.importProject = () => Promise.reject(new Error(SORRY));
  App.createProject = refuse;
  App.importBackup = refuse;
  App.canInstall = () => false; // ホーム画面に入れるのは、本番だけ
  if (NS.ImportDialog) {
    const open = NS.ImportDialog.open;
    NS.ImportDialog.open = function (opts, ...rest) { return opts && opts.mode === 'new' ? refuse() : open.call(this, opts, ...rest); };
  }

  // ───── 作品の一覧 ─────
  const HIDE = ['サンプル作品を開く', 'バックアップから読み込む', 'テキストを取り込む', 'アプリとして入れる'];
  const isNew = (b) => !!b && b.textContent.trim() === '新しい作品';
  async function fresh() {
    const ok = await UI.confirm('はじめて開いた人と同じ画面から始めます。いまの練習帳は、もう開けなくなります。いつもの夢筆の作品は変わりません。', { okLabel: 'はじめから試す' });
    if (ok) window.OTAMESHI.fresh();
  }
  /** 練習帳に入れる、例の年表（上の段が現代、下の段が異世界） */
  function exampleTimeline(p) {
    const now = UI.uid('tr'); const other = UI.uid('tr'); const same = UI.uid('ts');
    p.timelineRows = [{ id: now, name: '現代' }, { id: other, name: '異世界' }];
    p.timeline = [
      [other, '王国暦297年', '魔王が封じられる'],
      [now, '2010年', '佐藤蓮、生まれる'],
      [now, '2026年4月', '交通事故にあう', '高校の入学式の帰り道。', same],
      [other, '王国暦312年 春', '写本師の家に生まれ変わる', '前世の記憶を持ったまま、リオとして生まれる。', same],
      [now, '2030年', '友人たちが墓参りをする'],
      [other, '王国暦327年 秋', '王都の写本工房に弟子入り', '', '', true],
      [other, '王国暦330年', '封印がゆるむ'],
    ].map(([row, when, title, desc, sync, nowAt]) => Object.assign({ id: UI.uid('t'), when, title, desc: desc || '', row }, sync ? { sync } : {}, nowAt ? { now: true } : {}));
  }
  /** 時間の進み方が違う世界の、例の年表（現代の1日＝異世界の1年。図書室と王都で、2回つながる） */
  function examplePace(p) {
    const now = UI.uid('tr'); const other = UI.uid('tr'); const go = UI.uid('ts'); const back = UI.uid('ts');
    p.timelineRows = [{ id: now, name: '現代' }, { id: other, name: '異世界', pace: { base: 1, baseUnit: 'd', own: 1, ownUnit: 'y' } }];
    p.timeline = [
      [other, '王国暦305年', '王女が生まれる'],
      [now, '2026年7月20日', '図書室で光に包まれる', '夏休みの初日。', go],
      [other, '王国暦312年', '王都の広場で目をさます', '言葉が、なぜか分かる。', go],
      [now, '2026年7月23日', '家族が捜しはじめる'],
      [other, '王国暦315年', '騎士見習いになる'],
      [other, '王国暦319年', '王女の近衛騎士になる', '', '', true],
      [now, '2026年7月30日', '図書室で見つかる', '10日しかたっていない。', back],
      [other, '王国暦322年', '元の世界へ帰る', '10年がすぎていた。', back],
    ].map(([row, when, title, desc, sync, nowAt]) => Object.assign({ id: UI.uid('t'), when, title, desc: desc || '', row }, sync ? { sync } : {}, nowAt ? { now: true } : {}));
  }
  /** 例を入れた、もう1冊の練習帳を開く（ふだんの練習帳には、手を付けない）。前に作っていれば、書き直したまま開く */
  async function openPace() {
    const KEY = 'tsuzuri.otameshiPace';
    const id = UI.lsGet(KEY, null);
    let p = id ? await Store.loadProject(id) : null;
    const made = !p;
    if (!p) {
      p = Store.newProject('練習帳：時間の進み方が違う世界'); p.practice = true;
      examplePace(p);
      await Store.saveProject(p); UI.lsSet(KEY, p.id);
    }
    await App.openProject(p.id, 'lore');
    App.navigate('lore', { tab: 'timeline' });
    if (NS.Tips) NS.Tips.hide();
    if (made) toast('例の年表を、別の練習帳に作りました。自由に書き直せます', 'info');
  }
  // 今回の新しいところへ、すぐ行けるボタン（make.mjs の --try で選ぶ）
  const TRY = {
    feedback: ['「感想を送る」ボタンを見る', 'message', () => {
      const a = document.querySelector('.home-feedback'); if (!a) return;
      if (NS.Tips) NS.Tips.hide(); // 下に出るヒントが、ボタンに重ならないように
      a.scrollIntoView({ block: 'center' }); const b = a.querySelector('a'); if (b) b.focus({ preventScroll: true });
    }],
    timeline: ['段に分けた年表を見る', 'rows', async () => {
      const p = await Tour.openPractice('lore'); if (!p) return;
      const empty = !p.timeline.length && !(p.timelineRows || []).length; // もう書いてあれば、そのまま開く
      if (empty) { exampleTimeline(p); App.touch(); }
      App.navigate('lore', { tab: 'timeline' });
      if (NS.Tips) NS.Tips.hide();
      if (empty) toast('練習帳に、例の年表を入れました。自由に書き直せます', 'info');
    }],
    pace: ['時間の進み方が違う世界の例を見る', 'clock', openPace],
    backup: ['練習帳のバックアップを書き出してみる', 'download', async () => {
      const p = await Tour.openPractice('write'); if (!p) return;
      if (NS.Tips) NS.Tips.hide();
      App.exportBackup(); // 書き出す前の画面 → ファイルができる → 入った所と見つけ方の画面
    }],
    aikey: ['AI のキーの注意書きを見る', 'alert', () => App.openSettings('ai')],
    login: ['ログインの選び方を見る', 'lock', () => App.openSettings('security')],
  };
  function note() {
    const news = String(INFO.label || '').split('|').map((x) => x.trim()).filter(Boolean);
    return h('section', { class: 'otameshi-note', 'aria-label': 'お試し版について' },
      h('h2', null, 'お試し版です'),
      h('p', null, '新しい版を、本番に出す前にさわってみる所です。使えるのは練習帳だけです。'),
      h('p', null, h('strong', null, 'あなたの作品は、いつもの夢筆にそのままあります。'), 'ここには出ません。ここで何を書いても、消しても、変わりません。'),
      h('p', { class: 'otameshi-warn' }, UI.icon('alert', 16), h('span', null, 'ただし、ブラウザの設定から「このサイトのデータ」を消すことだけは、しないでください。いつもの夢筆の作品も、一緒に消えます。')),
      news.length ? h('div', { class: 'otameshi-new' }, h('span', null, '今回の新しいところ' + (day ? `（${day}）` : '')), h('ul', null, news.map((t) => h('li', null, t)))) : null,
      h('div', { class: 'row wrap' },
        (INFO.tries || []).filter((k) => TRY[k]).map((k) => btn(TRY[k][0], { icon: TRY[k][1], onClick: TRY[k][2] })),
        btn('1分で試す', { icon: 'play', primary: true, onClick: () => Tour.start(Tour.FIRST || 'basics') }),
        btn('はじめて開いた画面から試す', { icon: 'rotate', onClick: fresh })));
  }
  function dress() {
    const hero = document.querySelector('#view .home-hero');
    if (!hero || hero.dataset.otameshi) return;
    hero.dataset.otameshi = '1';
    hero.querySelectorAll('button.btn').forEach((b) => { if (HIDE.includes(b.textContent.trim())) b.hidden = true; });
    hero.parentNode.insertBefore(note(), hero);
  }
  function emptyText() {
    const p = document.querySelector('#view .project-grid .empty p');
    if (p && !p.dataset.otameshi) { p.dataset.otameshi = '1'; p.textContent = 'まだ練習帳がありません。「1分で試す」を押すと、作られます。'; }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const view = document.getElementById('view');
    new MutationObserver(() => { dress(); emptyText(); }).observe(view, { childList: true, subtree: true });
    // 「新しい作品」：作品名をたずねる前に断る（#view で先に受ける。案内とヒントが見ている document の合図は、そのまま届く）
    view.addEventListener('click', (e) => {
      if (!isNew(e.target.closest('.home-hero button'))) return;
      e.preventDefault(); e.stopPropagation(); refuse();
    }, true);
    document.body.appendChild(h('div', { class: 'otameshi-badge', 'aria-hidden': 'true' }, 'お試し版'));
  });
  window.OTAMESHI_UI = 1; // ここまで来たら、練習帳だけになっている（guard.js が、アプリを始める前に確かめる）
})(window.Tsuzuri);
