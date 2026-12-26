if (!window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — お知らせ（更新で、何がどう変わったか）
 * 本人の要望（2026-12-24）：「アプデでどう変わったのか知らせるお知らせの場所」
 *
 * 書き方の決まり（下の資料を読んで決めた）
 *  ・機械の記録ではなく、人が読むもの。新しい日付を上に置き、変わった所ごとにまとめ、1行ずつ「追加」「変更」「修正」を付ける
 *    （Keep a Changelog 1.1.0「変更履歴は機械のためではなく人間のためにあります」「最新版は先頭」「同じ種類の変更をまとめる」）
 *  ・機能の名前ではなく、できるようになったことを書く。1行は60字くらいまで
 *  ・勝手に開かない。読んでいないものがあるときだけ、小さく「新着」と出す
 *    （Carbon Design System「Notifications」：relevant to the user and as minimally disruptive as possible）
 *  ・行くところがあるときは、その場所を開くボタンを付ける
 *
 * 公開するときは、NEWS の一番上に1つ足す（id は公開した日。同じ日に2つ目を出すときは 2026-12-24-2 のように続ける）。
 * 中身の確かめ（並び・長さ・開く先の名前）は tests/news.test.js、画面の確かめは tests/e2e-news.js
 *
 * この端末に覚えるのは「どこまで読んだか」だけ（localStorage の tsuzuri.newsSeen）。作品や設定には触れない。通信もしない
 */
(function (NS) {
  'use strict';

  const KEY = 'tsuzuri.newsSeen';
  const KINDS = { add: '追加', change: '変更', fix: '修正' };

  // 新しいものが上。id … 公開した日（この文字の順で、新しい・古いを決める）
  // topics … 変わった所ごと。name＝所の名前、at＝開く先（js/places.js の名前。無くてもよい）、lines＝[種類, 文]
  const NEWS = [
    {
      id: '2026-12-26-2',
      title: 'アイデアに「技名」を足しました',
      topics: [
        { name: 'アイデアの「技名」', at: 'ideas', lines: [
          ['add', '種類で「技名」を選ぶと、名前・読み・使う人を書いておけます。'],
          ['add', '執筆の「資料」で技の名前を押すと、読みのついた形で本文に入ります。'],
          ['add', '「設定資料にする」を押すと、「用語・アイテム」に入ります。'],
        ] },
        { name: '執筆の「資料」', lines: [
          ['change', 'スマートフォンでは、本文に入れるとパネルが閉じて、入った所が見えます。'],
        ] },
        { name: 'アイデアの「読み方」', lines: [
          ['fix', 'スマートフォンで、欄が枠の右にはみ出していたのを直しました。'],
          ['fix', '「設定資料にする」で、名前が空になっていたのを直しました。'],
        ] },
      ],
    },
    {
      id: '2026-12-26',
      title: '新人賞の応募と、投稿サイトのボタン',
      topics: [
        { name: '新人賞に応募する', at: 'prize', lines: [
          ['add', 'ラノベや文芸の新人賞52を、締切の近い順に見られます。'],
          ['add', '選んだ賞の決まりに合わせて、応募のファイルを作れます。'],
          ['add', 'ページ数や長さが決まりに合っているかを、作る前に確かめます。'],
          ['add', '送るのは、賞の公式ページから、自分で行います。夢筆からは、どこにも送りません。'],
          ['add', '締切と決まりは、12月25日に調べたものです。送る前に、公式ページでも見てください。'],
        ] },
        { name: '投稿サイト用に書き出す', at: 'publish', lines: [
          ['add', '「コピーして、なろうを開く」のボタンで、投稿サイトをすぐ開けます。'],
          ['add', '開いたあとにどこを押すかを、サイトごとに書きました。'],
        ] },
        { name: '地図の陸の消し方', at: 'map', lines: [
          ['add', '陸は「海・湖」でなぞると消えることを、「消す」を選んだときに出します。'],
        ] },
        { name: '縦書きと印刷', lines: [
          ['fix', '縦書きで、1桁や3桁の数字が横にたおれていたのを直しました。'],
          ['fix', 'スマートフォンで印刷すると、白いページになることがあったのを直しました。'],
        ] },
      ],
    },
    {
      id: '2026-12-25-3',
      title: '使い方を聞ける「質問する」',
      topics: [
        { name: '質問する', at: 'ask', lines: [
          ['add', '「縦書きで書ける？」のように、ふだんの言葉で、使い方を聞けます。'],
          ['add', '答えのボタンを押すと、その機能の場所が、そのまま開きます。'],
          ['add', '用意した答えから探すので、無料です。質問は、どこにも送りません。'],
          ['add', 'ぴったりの答えがないときは、近い答えを並べます。'],
          ['add', 'キーを入れた人は、AIにも聞けます。料金と送るものは、押す前に読めます。'],
        ] },
        { name: 'スマートフォンの画面', lines: [
          ['fix', '幅のせまい画面で、下の列の「設定」が切れていたのを直しました。'],
        ] },
      ],
    },
    {
      id: '2026-12-25-2',
      title: '年表の月日と、AIの料金の見せ方',
      topics: [
        { name: '年表の月日', at: 'timeline', lines: [
          ['add', '「月日を決める」で、月の数・日数・月の名前を、世界ごとに決められます。'],
          ['change', '月があると分かる世界にだけ、月を書きます。季節だけの世界には、月を書きません。'],
        ] },
        { name: '設定の「AI」', at: 'ai', lines: [
          ['add', 'キーを入れていなければ、いちばん上に大きく「いまは 0円」と出ます。'],
          ['add', '無料のものと有料のもの、だれが払うのかを、表で見られます。'],
          ['add', '今月この端末で使った分の目安を、円で見られます。'],
          ['add', '選べるAIに、新しい「5.6」を足しました。いま選んでいるAIは、そのままです。'],
          ['add', 'キーを入れなければAIが動かないことを、AIを選ぶ所に書きました。'],
        ] },
        { name: 'AIのボタン', lines: [
          ['add', '押すと何が送られ、だれに料金がかかるのかを、ボタンのそばに書きました。'],
        ] },
      ],
    },
    {
      id: '2026-12-25',
      title: '「お知らせ」ができました',
      topics: [
        { name: 'お知らせ', lines: [
          ['add', '夢筆が新しくなったとき、何が変わったかを、ここで読めます。'],
          ['add', 'まだ読んでいないものがあると、作品の一覧に「新着」と出ます。'],
        ] },
      ],
    },
    {
      id: '2026-12-24',
      title: '人物の新しい欄と、丸を押して読む年表',
      topics: [
        { name: '人物', at: 'person', lines: [
          ['add', '種族・平均寿命・人種・民族・国籍を書けます。それぞれの意味は、欄のとなりに出ます。'],
          ['add', '地図で作った国を、国籍に選べます。人物の画面から、地図に国を足すこともできます。'],
          ['add', 'ギフト・スキル・加護などの特別な力を、1つずつ分けて書けます。'],
        ] },
        { name: '年表（世界ごとの段に分けた表）', at: 'timeline', lines: [
          ['add', '出来事に「重要」「些細な事」などの種類を付けると、丸の色と形が変わります。'],
          ['add', '「最大」を押すと、1日が丸1つになります。何もない日の丸からも、書き足せます。'],
          ['add', '「最小」を押すと、近い日の出来事が、紫の丸にまとまります。'],
          ['change', '丸は、どれも同じ大きさです。内容は丸を押すと出て、いくつも並べて見られます。'],
          ['change', '段から段へ渡る線は、角ばった橋の形になりました。'],
        ] },
        { name: '画面の向き', at: 'shape', lines: [
          ['fix', '横画面から縦画面に戻しても、全画面のままになることがあったのを直しました。'],
          ['fix', '向きを変えても、設定の印が前のままになることがあったのを直しました。'],
        ] },
      ],
    },
    {
      id: '2026-12-23',
      title: '横画面と、長さで時間が分かる年表',
      topics: [
        { name: '画面の形と向き', at: 'shape', lines: [
          ['add', 'スマートフォンを横にしても、どの画面も使えます。'],
          ['add', '設定で「横画面」「縦画面」に決めておけます。スマートフォンで、パソコンの形の画面も使えます。'],
        ] },
        { name: '年表（世界ごとの段に分けた表）', at: 'timeline', lines: [
          ['add', '段ごとに、時間の進み方を決められます（例：現代の1日 ＝ 異世界の1年）。'],
          ['add', '表を大きくしたり、小さくしたりできます。スマートフォンでは、指2本でも変えられます。'],
          ['change', '線の長さが、そのまま時間の長さになりました。'],
          ['change', '段に、目に優しい色と、街や城などの印が付きました。'],
        ] },
        { name: '造語の文字', at: 'glyph', lines: [
          ['add', '「きれいに整える」で、手で描いた線を整えられます。描いたままにも戻せます。'],
          ['add', '書き順が、番号と矢印で出ます。「動かして見る」で、書かれていく様子も見られます。'],
        ] },
        { name: 'ほかの画面', lines: [
          ['fix', 'プロットの「構成表」を、下まで動かせないことがあったのを直しました。'],
          ['fix', '打つ欄が、画面のキーボードに隠れることがあったのを直しました。'],
          ['fix', '字の色が薄くて読めない所を直しました。'],
        ] },
      ],
    },
    {
      id: '2026-12-22',
      title: '世界ごとの段に分ける年表と、ロックの選び方',
      topics: [
        { name: '年表', at: 'timeline', lines: [
          ['add', '「現代」「異世界」のように、世界ごとの段に分けられます。同じ時期の出来事は、縦にそろいます。'],
        ] },
        { name: 'アプリのロック', at: 'security', lines: [
          ['add', '「パスワードだけ」か「メールアドレスとパスワード」かを選べます。あとからも変えられます。'],
        ] },
        { name: 'バックアップ', at: 'data', lines: [
          ['add', 'どこに入るか、どう見つけるか、どう戻すかを、書き出す画面と設定に書きました。'],
        ] },
        { name: 'AI', at: 'ai', lines: [
          ['add', 'キーを入れる欄の前に、人に見せないことなどの注意を書きました。'],
          ['change', '月の上限に達したときは、分かりやすい言葉で知らせます。'],
        ] },
        { name: '使い方の練習', at: 'help', lines: [
          ['change', 'やってみる間は、説明が左の端に小さくたたまれます。できたら、大きな説明に戻ります。'],
        ] },
        { name: '感想を送る', lines: [
          ['add', '作品の一覧のいちばん下・設定・「使い方」から、感想を送れます。'],
        ] },
      ],
    },
    {
      id: '2026-12-21',
      title: '名前が「夢筆（ゆめふで）」になりました',
      topics: [
        { name: '名前とアイコン', at: 'rename', lines: [
          ['change', '前の名前は「綴り」です。作品・設定・ロックは、そのまま使えます。'],
        ] },
        { name: '設定資料', at: 'lore', lines: [
          ['add', '消した項目は「ごみ箱」に入り、30日の間は戻せます。'],
          ['add', '説明やメモの中まで探せます。並べ方も選べます。'],
          ['change', 'スマートフォンでは、短い欄を2つずつ並べ、長い文の欄は書いた分だけ伸びます。'],
        ] },
        { name: '使い方の案内', at: 'help', lines: [
          ['change', 'はじめの練習を、1分で終わる短いものにしました。'],
          ['add', 'はじめて開いた画面で、短いヒントが出ます。「使い方」で、出さないようにもできます。'],
        ] },
        { name: '採点', at: 'score', lines: [
          ['add', '「採点のしかた」に、点は参考程度に、という注意を書きました。'],
        ] },
      ],
    },
    {
      id: '2026-12-20',
      title: '造語の文字と、魔法陣を描けるようになりました',
      topics: [
        { name: '文字・魔法陣', at: 'glyph', lines: [
          ['add', '造語の文字を手で描いて、読みと意味を付けられます。打った言葉を、その文字で書けます。'],
          ['add', '属性の並びや関係を選んで、魔法陣を組み立てられます。'],
        ] },
        { name: 'アプリのロック', at: 'security', lines: [
          ['add', 'メールアドレスとパスワードで、ログインする形にできます。どちらも、外へは送りません。'],
          ['change', 'パスワードは、8文字から決められます。'],
        ] },
        { name: '書く画面', at: 'write', lines: [
          ['add', '一度にたくさん消すと、消す前の本文を「版の履歴」に残し、「元に戻す」を出します。'],
        ] },
        { name: '採点', at: 'score', lines: [
          ['add', '参考にした人気作に、読者の感想のまとめを付けました。ほめる声も、批判する声もあります。'],
        ] },
      ],
    },
    {
      id: '2026-12-19',
      title: '採点が、くわしくなりました',
      topics: [
        { name: '採点', at: 'score', lines: [
          ['change', '51の細かい項目に分け、どこで点が取れて、どこで引かれたかが分かるようにしました。'],
          ['change', '参考にする人気作を、27作から134作に増やしました。'],
        ] },
        { name: '書く画面', at: 'write', lines: [
          ['add', '書いている間は、画面が暗くなりません（最後に触れてから5分まで）。設定で切れます。'],
        ] },
        { name: 'ダイアログ', lines: [
          ['change', 'スマートフォンの「戻る」で、上から1つずつ閉じます。'],
          ['change', '字を打ったあとは、外側に触れても閉じません。'],
        ] },
      ],
    },
    {
      id: '2026-12-15',
      title: '採点・ロック・体験レッスンができました',
      topics: [
        { name: '採点', at: 'score', lines: [
          ['add', '「面白さ」「奇抜さ」「売れるか」を、10点満点で採点します。'],
        ] },
        { name: 'アプリのロック', at: 'security', lines: [
          ['add', 'パスワードを入れないと、開けないようにできます。'],
        ] },
        { name: '使い方', at: 'help', lines: [
          ['change', '読むだけの案内から、実際に操作しながら覚える「体験レッスン」に変わりました。'],
        ] },
        { name: 'スマートフォンの画面', lines: [
          ['add', 'ゲームのアプリのように、全画面で使えます。'],
          ['change', 'キーボードが出ている間は、上の帯などをしまって、本文を広く見せます。'],
        ] },
      ],
    },
    {
      id: '2026-12-14',
      title: '書く画面が軽くなりました',
      topics: [
        { name: '書く画面', at: 'write', lines: [
          ['change', '長い話でも、軽く打てるようにしました。'],
          ['add', 'スペースキーで、全角の空白が入ります。'],
        ] },
        { name: '更新', at: 'data', lines: [
          ['add', '新しい版があると、開いたときに自動で新しくなります。'],
        ] },
      ],
    },
  ];

  // ───── どこまで読んだか ─────
  let seen = null; // 保存できない環境でも、開いている間は覚えておく
  /** この端末で最後に読んだ id。毎回、保存した所から読む（ほかのタブで読んだら、このタブの「新着」も、次に一覧を出したときに消える） */
  const load = () => { const v = NS.UI ? NS.UI.lsGet(KEY, null) : null; return typeof v === 'string' ? v : seen; };
  const save = (id) => { seen = id; if (NS.UI) NS.UI.lsSet(KEY, id); };

  /**
   * 起動のとき（作品を読んだあと）に一度呼ぶ。「お知らせ」ができる前から使っている端末では、新しいほうから2つを新着にする
   * （「お知らせ」ができたことと、その前の更新の中身。それより前のものは、たたんで並べておく）。
   * はじめて使う人には、変わったことではなく、はじめからあるものなので、新着は出さない
   */
  function begin(usedBefore) {
    if (load() != null) return;
    save(usedBefore ? (NEWS[2] || { id: '' }).id : NEWS[0].id);
  }
  /** この端末で、お知らせの記録をもう始めているか */
  const started = () => load() != null;
  /** まだ読んでいないもの（新しい順） */
  function unread() {
    const s = load();
    return s == null ? [] : NEWS.filter((e) => e.id > s);
  }
  const markRead = () => { if (load() !== NEWS[0].id) save(NEWS[0].id); };

  /** 「12月24日」（今年でなければ、年も付ける） */
  function day(id, now) {
    const [y, m, d] = String(id).split('-').map(Number);
    return (y === (now || new Date()).getFullYear() ? '' : `${y}年`) + `${m}月${d}日`;
  }

  // ───── 画面 ─────
  const fresh = () => NS.UI.h('span', { class: 'news-new' }, '新着');

  /** 作品の一覧に置く、お知らせの入り口（いちばん新しいものの題も出す） */
  function strip() {
    const { h, icon } = NS.UI;
    const isNew = unread().length > 0;
    return h('button', { type: 'button', class: 'home-news' + (isNew ? ' is-new' : ''), onclick: () => open() },
      h('span', { class: 'home-news-name' }, icon('bell', 18), h('strong', null, 'お知らせ'), isNew ? fresh() : null),
      h('span', { class: 'home-news-head' }, h('span', { class: 'home-news-day' }, day(NEWS[0].id)), NEWS[0].title),
      icon('right', 16));
  }

  function topic(t, close) {
    const { h } = NS.UI;
    return h('section', { class: 'news-topic' },
      h('h4', null, t.name),
      h('ul', { class: 'news-lines' }, t.lines.map(([k, s]) => h('li', null, h('span', { class: 'news-kind is-' + k }, KINDS[k]), h('span', null, s)))),
      t.at ? NS.Places.button(t.at, close, { class: 'news-go', whereClass: 'news-where' }) : null);
  }

  /** お知らせの一覧を開く。読んでいないものと、いちばん新しいものは、開いた形で出す */
  function open() {
    const { h, modal } = NS.UI;
    const news = unread();
    let shut = () => {};
    const close = () => shut(); // 行き先を開く前に、お知らせを閉じる
    const list = NEWS.map((e, i) => {
      const isNew = news.includes(e);
      return h('details', { class: 'news-entry' + (isNew ? ' is-new' : ''), open: isNew || i === 0, dataset: { news: e.id } },
        h('summary', null,
          h('span', { class: 'news-when' }, h('span', { class: 'news-day' }, day(e.id)), isNew ? fresh() : null),
          h('span', { class: 'news-title' }, e.title)),
        h('div', { class: 'news-body' }, e.topics.map((t) => topic(t, close))));
    });
    shut = modal({
      title: 'お知らせ',
      wide: true,
      body: h('div', { class: 'news' },
        h('p', { class: 'small news-lead', tabindex: '-1', dataset: { focus: 'top' } }, '変わったことを、新しい順に並べています。'),
        list),
    });
    markRead();
    // 開いたら読んだことにする。うしろの「新着」は、閉じたときには消えている（入り口は作り直さない。閉じたあと、そこへ戻れるように）
    document.querySelectorAll('.home-news.is-new').forEach((el) => { el.classList.remove('is-new'); el.querySelectorAll('.news-new').forEach((x) => x.remove()); });
  }

  NS.News = { NEWS, KINDS, KEY, started, begin, unread, markRead, day, strip, open };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
