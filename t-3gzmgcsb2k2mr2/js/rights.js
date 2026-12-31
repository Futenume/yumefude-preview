if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 権利（© の表示と、使うときの決まり）
 *
 * © の文は、どこでも同じに書く（tests/rights.test.js が、そろっているかを確かめる）：
 *   作品の一覧のいちばん下・設定の「データ」・README・プライバシーポリシーのページ・index.html の先頭（1ファイル版にも入る）
 * ほかの人が作った部品の決まり（js/vendor/THIRD_PARTY_LICENSES.txt）は、1ファイル版では、埋め込んだ文（id="third-party"。tools/build.mjs）を見せる。
 */
(function (NS) {
  'use strict';

  const OWNER = '© 2026 不貞腐ヌメラ';
  const ASK = '無断での複製・再配布はご遠慮ください';
  const PARTS = 'js/vendor/THIRD_PARTY_LICENSES.txt';

  /** 責任についての文。作者が決めた文なので、1字も変えない（README にも同じ文を書く。tests/rights.test.js が確かめる） */
  const DUTY = '夢筆は、個人が無料で公開しているアプリです。気をつけて作っていますが、いつでも正しく動くことや、作品が消えないことは、お約束できません。作品はあなたの端末に保存していて、作者は写しを持っていません。大切な作品は、ときどきバックアップを書き出してください。わざとや大きな不注意があった場合を除き、作者は損害の責任を負いかねます。';

  /** 使うときの決まり（見出しと文）。README の「権利」と、「質問する」の答えにも、同じことを書く */
  const RULES = [
    ['あなたの作品', 'あなたが夢筆で書いた作品（本文・設定資料・地図・図など）の権利は、あなたのものです。投稿や販売に使うとき、夢筆への連絡や支払いは要りません。'],
    ['責任について', DUTY],
    ['夢筆の写し', '自分で使うために、夢筆を1つのファイルにした「1ファイル版」などを、自分の端末に取っておくのは、かまいません。ほかの人に配ることや、別のサイトに置くことは、ご遠慮ください。'],
    ['ほかの人が作った部品', '夢筆の一部は、ほかの人が作った部品です。その部品には、それぞれの決まりがあります。'],
    ['読み上げの AI', '人物ごとに声を変える読み上げでは、Zyphra 社の「ZONOS3-Mini」を使うことができます。プログラム（js/vendor/zonos/）の決まりは MIT、声を作る本体（モデル。押したときだけ、この端末に受け取ります）は、公式のモデルページ（Zyphra/ZONOS3-Mini）で Apache License 2.0 と示されています。声は、この AI に最初から入っているものだけを使い、実在の人の声は入れていません。'],
  ];

  const h = (...a) => NS.UI.h(...a);

  /** © の1行（せまい画面では、2つに分けて折り返す） */
  const line = () => h('p', { class: 'rights-line' }, h('span', null, OWNER), ' ', h('span', null, ASK));

  /** ほかの人が作った部品の決まりを開く所 */
  function parts() {
    const text = document.getElementById('third-party');
    const say = '部品の決まりを読む（英語）';
    if (text) {
      return h('button', { type: 'button', class: 'link-btn', onclick: () => NS.UI.modal({
        title: 'ほかの人が作った部品の決まり', wide: true,
        body: h('pre', { class: 'rights-parts', tabindex: '0', 'data-focus': 'top' }, text.textContent.trim()),
      }) }, say);
    }
    return h('a', { href: PARTS, target: '_blank', rel: 'noopener' }, say, NS.UI.icon('external', 13), h('span', { class: 'visually-hidden' }, '（新しいタブで開きます）'));
  }

  /** 決まりの一覧 */
  function list() {
    const [work, duty, copy, part, voice] = RULES;
    const row = ([head, say], more) => h('div', null, h('dt', null, head), h('dd', null, say, more ? h('span', { class: 'rights-more' }, more) : null));
    /** 長い文は、1文ずつ行を分ける（文は変えない） */
    const says = (head, list) => h('div', null, h('dt', null, head), h('dd', null, list.map((t) => h('span', { class: 'rights-say' }, t))));
    return h('dl', { class: 'rights-list' }, row(work), says(duty[0], duty[1].match(/[^。]+。/g)), row(copy), row(part, parts()), row(voice), says('投稿サイト', NS.Publish.NOTICE));
  }

  /** 設定の「データ」に出す */
  const section = () => h('div', { class: 'stack-sm rights' }, h('h3', { class: 'form-section' }, '権利'), line(), list());

  /** 作品の一覧のいちばん下に出す */
  const footer = () => h('footer', { class: 'home-rights' }, line(),
    h('button', { type: 'button', class: 'link-btn', onclick: () => open() }, '権利と、使うときの決まり'));

  /** 小さな画面で出す */
  function open() {
    return NS.UI.modal({ title: '権利と、使うときの決まり', body: h('div', { class: 'stack-sm rights', tabindex: '-1', 'data-focus': 'top' }, line(), list()) });
  }

  NS.Rights = { OWNER, ASK, LINE: `${OWNER} ${ASK}`, DUTY, PARTS, RULES, section, footer, open };
})(window.Tsuzuri = window.Tsuzuri || {});
