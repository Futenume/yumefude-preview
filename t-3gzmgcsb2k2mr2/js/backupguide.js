if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — バックアップの説明（どこに入るか・どこへも送らないこと・見つけ方・作り方・戻し方）
 * 本人の要望（2026-12-22）：「そのバックアップがどこに送られてるかも書いた方がいい」「書かないと分からない」
 * 書き出した直後の画面・設定の「データ」・作品の一覧のお知らせ・「使い方」のよくある質問で、同じ言葉を使えるように、文はここに集める
 *
 *  ・実際の動き：ページの中でファイルを作り、ブラウザの「ダウンロード」に渡すだけ（js/util.js の download）。通信はしない
 *    （tests/e2e-backup.js で、書き出す間に通信が1つも無いことを確かめている）
 *  ・ブラウザは、保存し終えたかどうかをページに知らせない。だから「保存しました」とは言い切らず「書き出しました」と言い、見つけ方を書く
 *  ・見つけ方の根拠
 *      Chrome（Android）：右上の ︙（その他）→「ダウンロード」。全部のファイルは、ファイルのアプリで見る（Google Chrome ヘルプ「ファイルをダウンロードする」）
 *      Galaxy：「マイファイル」の「ダウンロード」（サムスン「ダウンロードしたファイルの保存場所を教えてください。」）
 *      iPhone・iPad：「ファイル」アプリの「ダウンロード」。iCloud Drive か、端末の中かは、Safari の設定で変わる
 *        （Apple サポート「iPhone や iPad のダウンロードの保存先」「Safari の設定をカスタマイズする」）
 *  ・端末の側の働きで、クラウドにも写ることがある（夢筆が送るのではない）。言わないと「どこにも送りません」が正しくなくなるので、そのことも書く
 *      Android：「ダウンロード」を自分の Google ドライブへ写す設定ができた（2026年2月〜。はじめは切ってある）
 *      iPhone・iPad：保存先を iCloud Drive にしていると、自分の iCloud に入る
 *  ・書き出した直後の画面は、GOV.UK Design System「Confirmation pages」（終わったことを知らせ、次に何をするかを示す）に合わせる
 */
(function (NS) {
  'use strict';

  /** 端末とブラウザを見分ける。env は navigator の代わり（テスト用） */
  function device(env) {
    const n = env || (typeof navigator !== 'undefined' ? navigator : {});
    const ua = String(n.userAgent || '');
    const android = /Android/i.test(ua);
    // iPad の Safari は、ふだん Mac のふりをする（指で触れる Mac は無いので、触れる点の数で見分ける）
    const ipad = !android && (/iPad/.test(ua) || (n.platform === 'MacIntel' && n.maxTouchPoints > 1));
    const os = android ? 'android' : ipad || /iPhone|iPod/.test(ua) ? 'ios' : /Windows/i.test(ua) ? 'windows' : /Mac OS X|Macintosh/i.test(ua) ? 'mac' : 'other';
    const browser = /SamsungBrowser/i.test(ua) ? 'samsung' : /Firefox|FxiOS/i.test(ua) ? 'firefox' : /Edg(A|iOS)?\//i.test(ua) ? 'edge'
      : /CriOS|Chrome\//i.test(ua) ? 'chrome' : /Safari\//i.test(ua) ? 'safari' : 'other';
    return { os, browser, ipad };
  }

  const isPhone = (d) => d.os === 'android' || d.os === 'ios';
  /** ファイルが入る所（文の途中に置ける形で） */
  function place(d) { return (isPhone(d) ? 'この端末' : 'このパソコン') + 'の「ダウンロード」フォルダ'; }

  /**
   * 見つけ方の並び。1つ目が、いちばん早い方法。{ title, steps: [文] }
   * opts.app：ホーム画面に入れたアプリとして開いている（ブラウザのメニューが画面に無いので、先にブラウザを開く）
   */
  function find(d, opts) {
    const app = !!(opts && opts.app);
    if (d.os === 'android') {
      const chrome = d.browser === 'chrome';
      return [
        chrome
          ? { title: 'Chrome で見る', steps: [app ? 'ホーム画面から、Chrome を開きます。' : '', '右上の ︙ を押します。', '「ダウンロード」を選びます。新しいものほど、上にあります。'].filter(Boolean) }
          : { title: 'ブラウザで見る', steps: [app ? 'ホーム画面から、いつものブラウザを開きます。' : '', 'ブラウザのメニュー（︙ や ≡）を開きます。', '「ダウンロード」を選びます。新しいものほど、上にあります。'].filter(Boolean) },
        { title: 'ファイルのアプリで見る', steps: ['ファイルのアプリを開きます（Galaxy は「マイファイル」、ほかの機種は「Files」など）。', '「ダウンロード」を選びます。'] },
      ];
    }
    if (d.os === 'ios') {
      return [
        { title: '「ファイル」アプリで見る', steps: ['「ファイル」アプリを開きます。', `「ダウンロード」フォルダを開きます（「iCloud Drive」か「この ${d.ipad ? 'iPad' : 'iPhone'} 内」の中にあります）。`] },
        app ? null : { title: 'Safari で見る', steps: ['書き出したすぐあとなら、アドレス欄のそばに、下向きの矢印（ダウンロード）が出ます。それを押します。'] },
      ].filter(Boolean);
    }
    return [
      { title: 'フォルダで見る', steps: ['パソコンの「ダウンロード」フォルダを開きます。'] },
      d.os === 'windows' && (d.browser === 'chrome' || d.browser === 'edge')
        ? { title: 'ブラウザで見る', steps: ['ブラウザの画面で、Ctrl ＋ J を押します。新しいものほど、上にあります。'] }
        : { title: 'ブラウザで見る', steps: ['ブラウザのメニューから「ダウンロード」を開きます。'] },
    ];
  }

  /** 端末の側の設定で、クラウドにも写ることがあるとき（夢筆が送るのではない）。無ければ空 */
  function cloudNote(d) {
    if (d.os === 'android') return 'スマホの設定で、「ダウンロード」を自分の Google ドライブへ写すようにしているときだけ、そこにも入ります（はじめは切ってあります）。これはスマホの働きで、夢筆が送るのではありません。';
    if (d.os === 'ios') return `${d.ipad ? 'iPad' : 'iPhone'} の設定で、保存先が「iCloud Drive」になっているときは、自分の iCloud にも入ります（設定 → アプリ → Safari → ダウンロード で変えられます）。これは ${d.ipad ? 'iPad' : 'iPhone'} の働きで、夢筆が送るのではありません。`;
    return '';
  }

  const NOWHERE = '夢筆にはサーバーがないので、作者にも、ほかの人にも届きません。';
  const KEEP = '作品の中身が全部入ったファイルです。人に渡さないでください。';
  const make = ['作品を開いて、画面の上の {{download:書き出し・バックアップ}} を押します。', '「作品のバックアップ（.json）」を選びます。', '「パスワードをかけて書き出す」を押して、パスワードを決めます（かけずに書き出すこともできます）。'];
  const back = ['作品の一覧の {{upload:バックアップから読み込む}} を押します。', '「ダウンロード」の中の、名前の終わりが .tsuzuri.json のファイルを選びます。', 'パスワードをかけたファイルなら、書き出したときのパスワードを入れます。'];
  const care = [
    KEEP,
    '同じ端末の中だけだと、端末をなくしたり壊したりしたときに、バックアップも一緒になくなります。ときどき、パソコンや、自分だけが使うクラウド（Google ドライブ・iCloud など）にも写しておくと安心です。そのときは、パスワードをかけたファイルにしてください。',
    'パスワードを忘れると、そのファイルは誰にも（夢筆にも）開けません。',
  ];

  /** 「使い方」のよくある質問の答え（js/tour.js の rich で組む：1行＝1つの文、「1. 」は手順、「・」は箇条書き） */
  function faq(d, opts) {
    const first = find(d, opts)[0];
    return [
      `どこにも送りません。${place(d)}に、ファイルとして入ります。${NOWHERE}`,
      first.title.replace(/で見る$/, 'で見るとき') + '：',
      ...first.steps.map((s, i) => `${i + 1}. ${s}`),
      cloudNote(d),
      KEEP,
      'くわしい説明は、設定の「データ」にあります。',
    ].filter(Boolean).join('\n');
  }

  const G = NS.BackupGuide = { device, place, find, cloudNote, faq, make, back, care, NOWHERE, KEEP };

  // ───── ここから下は画面 ─────
  const UI = () => NS.UI;
  const env = () => ({ d: device(), o: { app: !!(NS.App && NS.App.standalone && NS.App.standalone()) } });

  /** 文の中の {{絵:名前}} を、画面のボタンと同じ絵と名前にする */
  function line(s) {
    const { h, icon } = UI();
    const out = [];
    let last = 0;
    for (const m of String(s).matchAll(/\{\{([a-z0-9]+):([^}]+)\}\}/g)) {
      if (m.index > last) out.push(s.slice(last, m.index));
      out.push(h('span', { class: 'bk-chip' }, icon(m[1], 14), h('span', null, m[2])));
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push(s.slice(last));
    return out;
  }
  const steps = (list) => UI().h('ol', { class: 'bk-steps' }, list.map((s) => UI().h('li', null, UI().h('span', null, line(s)))));
  const ways = (e) => find(e.d, e.o).map((w) => UI().h('div', { class: 'bk-way' }, UI().h('p', { class: 'bk-way-title' }, w.title), steps(w.steps)));

  /** 「どこに入る？ どこへ送る？」の答え。done：書き出したあとの言い方にする */
  function where(done) {
    const { h, icon } = UI();
    const { d } = env();
    const cloud = cloudNote(d);
    return h('div', { class: 'bk-where' },
      h('div', { class: 'bk-where-row' }, icon('box', 18), h('div', null, h('strong', null, done ? '入った所' : '入る所'), h('p', { class: 'bk-place' }, place(d)))),
      h('div', { class: 'bk-where-row' }, icon('shield', 18), h('div', null, h('strong', null, done ? '送った先：なし' : '送り先：なし'),
        h('p', null, (done ? '夢筆からは、どこにも送っていません。' : '夢筆からは、どこにも送りません。') + NOWHERE),
        cloud ? h('p', { class: 'small muted' }, cloud) : null)));
  }

  /** くわしい説明（作り方・見つけ方・戻し方・気をつけること） */
  function details() {
    const { h } = UI();
    const e = env();
    return h('div', { class: 'bk-guide' },
      h('h4', null, '作り方'), steps(make),
      h('p', { class: 'small' }, 'すべての作品をまとめて書き出すときは、設定の「データ」の「すべての作品をバックアップ」を押します。'),
      h('h4', null, '見つけ方'), ways(e),
      h('p', { class: 'small muted' }, 'ブラウザの設定で保存先を変えているときは、その場所に入ります。'),
      h('h4', null, '戻し方'), steps(back),
      h('p', { class: 'small' }, '今ある作品は消えません。同じ作品があるときは、名前に「（読み込み）」が付いて、別の作品として加わります。'),
      h('h4', null, '気をつけること'), h('ul', { class: 'bk-notes' }, care.map((s) => h('li', null, s))));
  }

  // ほかの画面（「新人賞に応募する」など）でも使う：保存したファイルが入る所と、見つけ方
  G.placeNow = () => place(env().d);
  G.ways = () => ways(env());

  /** 説明の画面を開く（作品の一覧のお知らせの「くわしく」など） */
  G.open = function () {
    const { h, modal } = UI();
    return modal({ title: 'バックアップの説明', body: h('div', { class: 'stack-sm bk-dialog' }, where(false), details()), actions: [{ label: '閉じる', primary: true }] });
  };

  /**
   * 書き出したあとの画面。info：{ filename, count, locked }
   * 前のダイアログ（パスワードをかけるか）が閉じてから出す：閉じるときに、前にいた所へ戻るので、先に出すとキー操作の場所がずれる
   */
  G.done = function (info) {
    const { h, icon, modal } = UI();
    setTimeout(() => {
      const e = env();
      const w = ways(e);
      modal({
        title: 'バックアップを書き出しました',
        body: h('div', { class: 'stack-sm bk-dialog bk-done' },
          h('p', { class: 'bk-file' }, icon('file', 18), h('span', null, info.filename + (info.count > 1 ? `（${info.count}作品）` : ''))),
          info.left && info.left.length ? h('p', { class: 'warn-text bk-left' }, `読めなかったので、入っていない作品：${info.left.map((t) => `「${t}」`).join('、')}`) : null,
          where(true),
          h('h4', null, '見つけ方'), w[0],
          w.length > 1 ? h('details', { class: 'bk-more small' }, h('summary', null, 'ほかの見つけ方'), w.slice(1)) : null,
          h('p', { class: 'small warn-text' }, (info.locked ? '開くには、いま決めたパスワードがいります。' : 'パスワードをかけていないので、このファイルがあれば、だれでも作品を読めます。') + KEEP),
          h('p', { class: 'small' }, line('戻すときは、作品の一覧の {{upload:バックアップから読み込む}} で、このファイルを選びます。'))),
        actions: [{ label: '閉じる', primary: true }],
      });
      // 読み上げの人にも、終わったことがすぐ伝わるように、このダイアログの中へ移る
      const all = document.querySelectorAll('.modal-overlay');
      const b = all[all.length - 1] && all[all.length - 1].querySelector('.modal-footer .btn-primary');
      if (b) b.focus();
    }, 0);
  };

  /** 設定の「データ」に置く説明（「どこに入る・送り先」はいつも見せ、作り方などは開いて読む） */
  G.section = function () {
    const { h } = UI();
    return { where: where(false), more: h('details', { class: 'bk-more' }, h('summary', null, '作り方・見つけ方・戻し方'), details()) };
  };
})(globalThis.Tsuzuri = globalThis.Tsuzuri || {});
