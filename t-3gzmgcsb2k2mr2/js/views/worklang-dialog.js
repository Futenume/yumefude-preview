if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /**
 * 作品の言葉（js/worklang.js）を選ぶ画面。
 *
 * ここで選ぶのは「この作品を、どの言葉で書くか」です。画面の言葉（設定 → 表示・入力 → 画面の言葉）とは別です。
 * 書いた文章そのものは、どちらを選んでも訳しません。変わるのは、数え方（字か語か）・添削のルール・段落の字下げ・
 * 縦書きが使えるか・書き出したファイルの言葉の印だけです。
 */
(function (NS) {
  'use strict';
  const { h, modal, toast } = NS.UI;
  const WL = NS.WorkLang;

  /** この言葉にすると、何が変わるかの説明（実際に作ってある分だけを書く） */
  function changes(code) {
    const lines = [];
    if (WL.spaced(code)) {
      lines.push('文字数のほかに、語数（単語の数）も出します。');
      lines.push('スペースキーは、半角の空白を入れます（全角の空白は入れません）。');
    } else {
      lines.push('文字数で数えます。');
    }
    if (WL.fullSpace(code)) lines.push(NS.UI.tf(code === 'ja' ? '段落の頭は、全角の空白一つで字下げします。' : '段落の頭は、全角の空白二つで字下げします。'));
    else lines.push(NS.UI.tf('段落の頭は、字下げしません。'));
    lines.push(WL.vertical(code) ? '縦書きで書けます。'
      : '書く画面は横書きだけになります（縦書きのボタンは出ません）。Word・電子書籍（EPUB）の書き出しも横書きになります。');
    lines.push(WL.ruby(code) ? 'ルビ（ふりがな）を振れます。' : 'ルビ（ふりがな）は使いません。');
    const off = Object.keys(WL.rulesOff(code)).length;
    lines.push(off ? '添削は、かっこの対応だけを見ます（ら抜き言葉・敬体常体など、日本語だけのルールは出しません）。'
      : '添削は、すべてのルールを見ます。');
    return lines;
  }

  /**
   * 作品の言葉を選ぶ画面を開く。
   * @param {object} p 作品
   * @param {function} [onDone] 選んだあとに呼ぶ
   */
  function open(p, onDone) {
    if (!p) return;
    const now = WL.of(p);
    const say = h('p', { class: 'wl-say small' });
    const list = h('ul', { class: 'wl-changes small' });
    let pick = now;
    const fill = () => {
      btns.forEach((b) => {
        const on = b.dataset.v === pick;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      say.textContent = NS.UI.tf('{lang} で書きます。', { lang: NS.UI.tf(WL.label(pick)) }); // textContent は UI.h を通らないので
      NS.UI.clear(list);
      changes(pick).forEach((t) => list.appendChild(h('li', null, t)));
    };
    const btns = WL.LIST.map(([code, label, ja]) => h('button', {
      type: 'button', class: 'lang-pick', dataset: { v: code }, lang: WL.htmlLang(code),
      onclick: () => { pick = code; fill(); },
    }, h('span', { class: 'lang-name' }, label), code === 'ja' ? null : h('span', { class: 'lang-ja muted small' }, ja)));
    fill();
    modal({
      title: '作品の言葉',
      body: h('div', { class: 'wl-body' },
        h('p', { class: 'small muted' }, 'この作品を、どの言葉で書くかを選びます。画面の言葉（設定 → 表示・入力）とは別です。'),
        h('div', { class: 'lang-picks', role: 'group', 'aria-label': '作品の言葉' }, btns),
        say, list,
        h('p', { class: 'small muted' }, '書いた文章そのものは、訳しません。今まで書いた文は、そのまま残ります。')),
      actions: [
        { label: 'この言葉にする', primary: true, onClick: () => {
          WL.set(p, pick);
          NS.App.touch();
          NS.App.navigate(NS.App.route, NS.App.params);
          toast(WL.label(pick) + ' で書く設定にしました');
          if (onDone) onDone(pick);
        } },
        { label: 'やめる', ghost: true },
      ],
    });
  }

  NS.WorkLangDialog = { open, changes };
})(window.Tsuzuri = window.Tsuzuri || {});
