if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 名前の付け方のヒント
 * 本人の要望（2026-12-31）：「名前を考えるなどに、案を書いてください。」
 *
 * ・書いてあることは、夢筆の実際の動きに合わせる
 *     「名前を考える」は、設定資料にある名前を出さない（js/views/lore.js の avoid）
 *     和名を足すと、読みと「名だけ」「姓だけ」の呼び方も入る（同 namesDialog）
 *     食い違いチェックは「別名・愛称」も同じ人として見る（js/crosscheck.js の K.names）
 *     創作ノートは「ふつうの言葉の一覧」にある語を、人物として拾わないことがある（js/gather.js の KW・CW）
 *     書く画面の検索には「全話で置換」がある（js/views/editor.js）
 *     創作辞典には伝統色の名前と由来が入っている（js/dictdata.js の COLORS）
 *     お金は「名前・読み・最小のお金で何枚分・メモ」を書く（js/views/lore.js の renderCur）
 *     世界観ルールは、設定にない硬貨や現実のお金を本文に見つけると知らせる（js/worldrules.js）
 *     技名は「アイデア」の種類で、名前・読み・使う人を書く（js/views/ideas.js の NAMED）
 * ・作り方ごとのヒントは、js/names.js が実際にしていることだけを書く
 *     造語は3〜7文字・同じ音は3つ続けない（coin）／姓が付くのは半分くらい（0.55）
 *     西洋風の「フォン・」などは3割（NOBLE）／「お菊」には姓を付けない（one）
 * ・文は短く：1文100字まで、読点は3つまで（tests/namehint.test.js で確かめる）
 * ・ブラウザでも Node でも動く（画面の部分は NS.UI があるときだけ使う）
 */
(function (NS) {
  'use strict';

  /** どの名前にも当てはまるヒント。{ title, lines } */
  const COMMON = [
    { title: '見分けやすさを、いちばんに', lines: [
      '主な人物どうしは、名前の最初の文字と、音の数をずらします。',
      '「はると」と「はるな」のように似ていると、読む人が取りちがえます。',
      '「名前を考える」は、設定資料にもう入っている名前は出しません。似ている名前までは見ないので、そこは自分で選びます。',
    ] },
    { title: '声に出して読んでみる', lines: [
      '読みにくい名前は、読む人の頭の中でもつっかえます。',
      '長い名前には短い呼び名も決めておくと、台詞が書きやすくなります。',
      '呼び名は人物の「別名・愛称」に入れておきます。食い違いチェックが、同じ人として見てくれます。',
    ] },
    { title: '読み方を先に決めておく', lines: [
      '読み方が分かれる名前は、「読み」の欄に入れておきます。',
      '和名は {{plus:人物に追加}} で足すと、読みと「名だけ」「姓だけ」の呼び方も、一緒に入ります。',
      '本文でルビを振りたい読み方は、アイデアの「特別な読み」に登録しておきます。',
    ] },
    { title: 'その世界に合わせる', lines: [
      '同じ国の人なのに、和風とカタカナが混ざると、読む人は理由をさがします。',
      '国や種族ごとに音の決まりを作ると、名前だけで出身が分かります。',
      '地名は地形や言い伝えから付けると、世界が広がります。',
    ] },
    { title: 'ふつうの言葉と同じ名前は、気をつける', lines: [
      '「森」「光」のように言葉でもある名前は、本文の中で言葉と見分けにくくなります。',
      '創作ノートの読み取りも、ふつうの言葉の一覧にある名前は、人物として拾えないことがあります。',
      '使いたいときは、姓を付ける、呼び名を変えるなど、本文での書き方を決めておきます。',
    ] },
    { title: '言葉の意味から決める', lines: [
      '花・宝石・星・色の名前には、その土地ごとの意味や言い伝えがあります。',
      '気に入った意味の言葉を、名前の音や字に入れると、由来のある名前になります。',
      '意味は国や本によって違うことがあるので、使う前に手元の辞書や本で確かめてください。',
      '創作辞典（{{dict:辞書で調べる}}）には、伝統色の名前と、その色の由来が入っています。',
      '決めた由来は人物の「メモ」や、用語・アイテムに書いておくと、あとで思い出せます。',
    ] },
    { title: '実在の人や、商品の名前は避ける', lines: [
      '有名な人と同じ名前は、読む人に別の顔を思い出させます。',
      'その世界に無いはずの言葉（現実の国名や商品名）も、同じように引っかかります。',
    ] },
    { title: '決まらないときは、仮の名前で書く', lines: [
      '「A」「少女」のような仮の名前で書き進めて、あとから直せます。',
      '書く画面の {{search:検索・置換}} を開き、「全話で置換」を押すと、全部の話をまとめて直せます。',
      '候補は {{dice:ほかの候補}} で、何度でも出し直せます。',
    ] },
  ];

  /** 作り方ごとのヒント。キーは js/names.js の STYLES と同じ */
  const BY_STYLE = {
    jp: [
      '姓と名で音の数を整えると落ち着きます（3音＋2音など）。',
      '同じ字が姓と名に入ると（「桜井」と「桜」）、読みにくくなります。',
    ],
    jpOld: [
      '「お菊」のような呼び名には、姓を付けません。',
      '身分や立場で呼び方が変わる世界では、だれをどう呼ぶかを先に決めておくと、ぶれません。',
    ],
    west: [
      '「フォン・」「ド・」は、3回に1回くらい付きます。貴族だけに付けると、重みが出ます。',
      '姓はその家が治めた土地の名前にすると、地図とつながります。',
    ],
    elf: [
      '音を組み合わせた造語です。3〜7文字に収め、同じ音は3つ続けません。',
      '姓が付くのは半分くらいです。付かない名前は、平民や一人きりの人物に向きます。',
    ],
    dwarf: [
      '音を組み合わせた造語です。3〜7文字に収め、同じ音は3つ続けません。',
      '濁る音が多いので、やわらかい名前の人物と並べると、違いが立ちます。',
    ],
    arcane: [
      '音を組み合わせた造語です。3〜7文字に収め、同じ音は3つ続けません。',
      '古い言葉や、神の名として使うと、ほかの名前と役目が分かれます。',
    ],
    placeJp: [
      '「白」＋「沢」のように、色や生き物と、地形を組み合わせています。',
      '読みは続けると変わることがあります（「谷」は「たに」「だに」）。気になるときは、読みの欄で直してください。',
    ],
    placeKana: [
      '造語のあとに、「の森」「湖」などが付くことがあります。',
      '同じ世界の地名は、終わりの音をそろえると、ひとつの言葉づかいに見えます。',
    ],
  };

  /** 名前を付ける、ほかの所のヒント（作り方ではなく、場所ごと） */
  const BY_KIND = {
    skill: [
      '技名は台詞や本文で声に出す言葉です。長いほど、言いにくくなります。',
      '「アイデア」で種類を「技名」にすると、名前・読み・使う人を書いておけます。',
      '読みを入れておくと、書く画面の「技名」から、ルビつきで本文に入れられます。',
      '同じ技を別の言い方で書くと、読む人は別の技だと思います。言い方は1つに決めます。',
      '使う人ごとに漢字かカタカナかを分けると、名前だけでだれの技か分かります。',
    ],
    money: [
      '高い順に3段そろえると、安い物から高い物まで、値段を書き分けられます。',
      '本文で何度も書く言葉なので、短い名前のほうが読みやすくなります。',
      '造語のお金には、読みも入れておきます。ルビを振るときに使えます。',
      '「いちばん安いお金で何枚分」を決めると、物の値段を書くときに迷いません。',
      '設定にないお金や、現実のお金（円・ドル）を本文に書くと、世界観ルールが知らせます。',
    ],
  };

  /** 見出し（作り方のときは「この作り方のヒント」） */
  const TITLE = { skill: '技名のヒント', money: 'お金の名前のヒント' };

  /** その作り方・その場所のヒント（無いときは空） */
  function forStyle(style) {
    const a = BY_STYLE[style] || BY_KIND[style];
    return a ? a.slice() : [];
  }

  /** 文字だけの形（テスト・書き出し用） */
  function text(style) {
    const out = COMMON.map((s) => '■ ' + s.title + '\n' + s.lines.map((l) => '・' + l.replace(/\{\{[a-z0-9]+:([^}]+)\}\}/g, '「$1」')).join('\n'));
    const s = forStyle(style);
    if (s.length) out.push('■ ' + (TITLE[style] || 'この作り方のヒント') + '\n' + s.map((l) => '・' + l).join('\n'));
    return out.join('\n\n');
  }

  const G = NS.NameHint = { COMMON, BY_STYLE, BY_KIND, TITLE, forStyle, text };

  // ───── ここから下は画面 ─────
  const UI = () => NS.UI;

  /** 文の中の {{絵:名前}} を、画面のボタンと同じ絵と名前にする */
  function line(s) {
    const { h, icon } = UI();
    const out = []; let last = 0;
    for (const m of String(s).matchAll(/\{\{([a-z0-9]+):([^}]+)\}\}/g)) {
      if (m.index > last) out.push(s.slice(last, m.index));
      out.push(h('span', { class: 'bk-chip' }, icon(m[1], 14), h('span', null, m[2])));
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push(s.slice(last));
    return out;
  }

  /** ヒントの中身。style を渡すと、その作り方のヒントも付く */
  G.body = function (style) {
    const { h } = UI();
    const mine = forStyle(style);
    return h('div', { class: 'name-hint' },
      mine.length ? h('div', { class: 'name-hint-now' },
        h('h4', null, TITLE[style] || 'この作り方のヒント'),
        h('ul', null, mine.map((l) => h('li', null, line(l))))) : null,
      COMMON.map((sec) => h('div', { class: 'name-hint-sec' },
        h('h4', null, sec.title),
        h('ul', null, sec.lines.map((l) => h('li', null, line(l)))))));
  };

  /** 「名前を考える」の中に置く、開いて読む形。opts: { open, onToggle } */
  G.details = function (style, opts) {
    const { h } = UI();
    const o = opts || {};
    const d = h('details', { class: 'name-hint-wrap' },
      h('summary', null, '名前の付け方のヒント'),
      G.body(style));
    if (o.open) d.open = true;
    // 作り方を変えても、開いたままにしておく
    if (o.onToggle) d.addEventListener('toggle', () => o.onToggle(d.open));
    return d;
  };

  /** 単独で開く（ほかの画面から呼ぶとき） */
  G.open = function (style) {
    const { h, modal } = UI();
    return modal({ title: '名前の付け方のヒント', wide: true,
      body: h('div', { class: 'stack-sm' }, G.body(style)),
      actions: [{ label: '閉じる', primary: true }] });
  };
})(globalThis.Tsuzuri = globalThis.Tsuzuri || {});
