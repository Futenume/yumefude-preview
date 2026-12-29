if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 新人賞の一覧と、賞ごとの原稿の形（データと計算だけ。画面は js/views/prize-dialog.js）
 *
 * 本人の要望（2026-12-23）：「あと、ここから芥川や出版社、そういう所へ送る機能も追加してくれませんか？」→「その形でお願い」
 *   (1) 応募先の一覧を、公式ページのリンクつきで並べる
 *   (2) 賞ごとの決まり（長さ・1ページの字数と行数・ファイルの種類）に合わせて、作品を整えて保存する
 *   (3) 書き出したファイルを、自分で、その賞の公式ページから送る（夢筆からは、どこにも送らない）
 *
 * ・決まりは、どれも主催者の公式ページで確かめた（確かめた日は CHECKED。読んだページは url と more に書いてある）。
 *   公式の要項が見つからなかった所は、koubo（公募ガイド）で確かめ、more に「koubo」と書いた
 * ・締切も決まりも毎回変わる。だから画面では、いつも「送る前に、公式ページで確かめてください」と書く
 * ・見つからなかった決まりは、書かない（画面には「見つかりませんでした。公式ページで」と出る）
 * ブラウザでも Node でも動く純粋関数のみ（割り付けは js/genko.js、ルビの分解は js/textstats.js）。
 *
 * 1つの賞に書くこと
 *   round 回　by 主催　g ジャンル（GENRES）　what どんな作品か
 *   open 受付が始まる日　due 締切の日　time 締切の時刻や「消印」　next 次の回 {round, open, due, time}　terms 毎年くり返す受付　always 締切なし
 *   len 長さ {u: 'page'（form のページ数）|'genko'（400字詰めの枚数）|'char'（字数）, min, max}　also 長さのほかの決まり
 *   form [1行の字数, 1ページの行数]（決まりがないときは書かない）
 *   send 送り方：web | post（郵送） | kakuyomu | narou | novelup　word その投稿サイトで付けることば
 *   make 夢筆で作る形（前のものほどおすすめ）：docx | txt | pdf | print　accept 賞が受け付けるファイル
 *   top 本文の前のページ。1ページごとの並び：title 題 | pen ペンネーム | syn あらすじ | genko 枚数 | pages ページ数 | chars 字数 | そのほかは、あとで書き入れる欄
 *   num ページ番号：body（本文の1ページ目から）| all（はじめのページから）
 *   syn あらすじ {min, max, u: 'char'|'genko'|'page', about: だいたい, at: 'top'|'file'（別のファイル）|'form'（応募フォーム）|'tail'（本文のあと）|'tpl'（公式の用紙）|'paper'（別の紙）, end: 結末まで, say}
 *   end 本文の終わりに付ける字　ruby ルビ：paren（特別な読みだけ（ ）で）| aozora（青空文庫の形）　file・synFile ファイルの名前
 *   pre ネットにのせた作品　ai AIを使った作品　aiAt AI のことを書く所：'end' 本文の終わり | 'top' 原稿のはじめ | 'syn' あらすじの終わり　notes そのほか
 */
(function (NS) {
  'use strict';

  const CHECKED = '2026-12-25'; // 公式ページで確かめた日

  const GENRES = [
    ['ln', 'ライトノベル'], ['chara', 'キャラ文芸'], ['lit', '純文学・文芸'], ['ent', 'エンタメ'], ['mys', 'ミステリー・ホラー'],
    ['sf', 'SF・ファンタジー'], ['kids', '児童書'], ['short', '短編'], ['site', '投稿サイトから'],
  ];
  const SITES = {
    kakuyomu: { name: 'カクヨム', format: 'kakuyomu', tag: 'タグ' },
    narou: { name: '小説家になろう', format: 'narou', tag: 'キーワード' },
    // ルビは｜《》で同じ。傍点《《》》は、本文の欄の上の「傍点置換」で、ノベルアップ＋の形に直せる（公式ヘルプ「入力補助機能について」）。1話は7万字まで（「新しい作品を書く」）
    novelup: { name: 'ノベルアップ＋', short: 'ノベルアップ＋', format: 'kakuyomu', tag: 'タグ', each: true, max: 70000, after: 'はりつけたあと、本文の欄の上にある「傍点置換」を押すと、傍点がノベルアップ＋の形になります。' },
  };

  // 使うときにはじめて組み立てる（夢筆を開くときに、重くならないように）
  const make = () => [
    // ───── ライトノベル ─────
    {
      id: 'dengeki', name: '電撃小説大賞', round: '第34回', by: 'KADOKAWA', g: 'ln chara site', due: '2027-04-10', time: '23:59まで',
      len: { u: 'page', min: 80, max: 130 }, form: [42, 34], also: '短編は、15〜30ページです。', send: 'web kakuyomu',
      make: 'docx txt pdf', accept: 'txt・doc・docx・odt・jtd・pdf（10MBまで。txt のほかは縦書き）',
      top: [['title', 'pen', 'syn']], syn: { max: 800, at: 'top' }, aiAt: 'end',
      pre: '営利目的でない個人のサイトや同人誌にのせた作品は、出せます（サイト名を書きます）。カクヨムは、公開したままで大丈夫です。ほかのサイトでは、取りやめるか、非公開にします。',
      ai: 'AI は補助（誤字の確認・言い回しの調整・アイデア出し）だけに使えます。使ったら、ツールの名前と目的を、作品の最後に書きます。',
      notes: ['一度送ると、直したり消したりできません。', 'ほかの賞に応募中の作品は、出せません。', 'カクヨムから出すときは、長編が10万〜15万字、短編が1万〜3万字の、完結した作品です。'],
      url: 'https://dengekitaisho.jp/novel/apply.html', more: [['よくある質問', 'https://dengekitaisho.jp/novel/question.html']],
    },
    {
      id: 'mfj', name: 'MF文庫Jライトノベル新人賞', round: '第23回', by: 'KADOKAWA', g: 'ln', due: '2026-12-31', time: '23:59まで',
      next: { round: '第24回', open: '2027-08-01', due: '2027-12-31', time: '' },
      len: { u: 'page', min: 80, max: 150 }, form: [40, 34], send: 'web', make: 'pdf txt', accept: 'pdf・txt（Word の文書は、PDF にしてから）',
      top: [['syn']], num: 'all', syn: { max: 1000, about: true, at: 'top' },
      pre: '営利目的でないサイトにのせた作品は、出せます。受賞したあとに、取り下げを頼まれることがあります。',
      ai: 'AI は補助だけに使えます。使ったら、備考欄に、ツールの名前と目的を書きます。',
      notes: ['あらすじを1ページ目に、本文を2ページ目からにして、1つのファイルにします。', 'ページ番号がいります。', '3作品まで出せます。', '一度送ると、直せません。'],
      url: 'https://mfbunkoj.jp/rookie/award/apply/', more: [['よくある質問', 'https://mfbunkoj.jp/rookie/award/faq/'], ['次の回のお知らせ', 'https://mfbunkoj.jp/rookie/award/']],
    },
    {
      id: 'ga', name: 'GA文庫大賞', by: 'SBクリエイティブ', g: 'ln', terms: [['前期', '12-01', '05-31'], ['後期', '06-01', '11-30']],
      len: { u: 'page', min: 80, max: 130 }, form: [42, 34], send: 'web', make: 'txt', accept: 'txt だけ', ruby: 'paren',
      syn: { max: 1000, at: 'form', end: true, say: '空白と改行も、字数に入ります。' },
      pre: '営利目的でない個人のサイトや投稿サイトにのせた作品は、出せます。応募のときは、取り下げなくて大丈夫です。',
      ai: 'AI は、校正とアイデア出しだけに使えます。使ったら、備考欄に書きます。',
      notes: ['応募には、ユーザー登録がいります。', '42字ごとの改行は、いりません。', '一度送ると、直せません。', 'ほかの賞に応募中の作品は、出せません。'],
      url: 'https://ga.sbcr.jp/novel/taisyo/guide.html', more: [['よくある質問', 'https://ga.sbcr.jp/novel/taisyo/faq.html'], ['基本のき', 'https://ga.sbcr.jp/novel/taisyo/kihon.html']],
    },
    {
      id: 'gagaga', name: '小学館ライトノベル大賞', round: '第22回', by: '小学館（ガガガ文庫）', g: 'ln', due: '2027-09-30', time: '23:59まで',
      len: { u: 'page', min: 70, max: 150 }, form: [42, 34], send: 'web', make: 'docx txt', accept: 'doc・docx（縦書き）・txt（横書き）',
      top: [['title', 'pen', 'syn']], syn: { max: 800, at: 'top', say: '題とペンネームは、字数に入りません。' },
      ai: 'AI は、校正・ブラッシュアップ・アイデア出しまでです。',
      notes: ['スマートフォンからは応募できません。パソコンから送ります。', 'Word の文書は、作品の1ページ目からページ番号を付けます。'],
      url: 'https://gagagabunko.jp/grandprix/',
    },
    {
      id: 'fantasia', name: 'ファンタジア大賞', round: '第40回 後期', by: 'KADOKAWA', g: 'ln', due: '2027-02-28', time: '23:59まで',
      len: { u: 'page', min: 200, max: 270 }, form: [40, 16], send: 'web', make: 'txt', accept: 'txt だけ', ruby: 'paren',
      syn: { max: 5, u: 'page', about: true, at: 'file', end: true }, file: 'fantasiataisho_story', synFile: 'fantasiataisho_outline',
      pre: '無料でのせただけの作品は、出せます。備考欄に、サイト名と URL を書きます。選考の間は、投稿サイトにのせたり、更新したりできません。',
      notes: ['本文とあらすじを、別のファイルにします。ファイルの名前は、英数字です。', '一度送ると、直せません。', 'ほかの賞と同時には出せません。'],
      url: 'https://www.fantasiataisho.com/guideline/', more: [['よくある質問', 'https://www.fantasiataisho.com/qa/']],
    },
    {
      id: 'sneaker', name: 'スニーカー大賞', round: '第32回', by: 'KADOKAWA', g: 'ln site', open: '2026-04-01', due: '2026-09-30', time: '23:59まで',
      len: { u: 'page', min: 100, max: 130 }, form: [40, 32], send: 'web kakuyomu', make: 'txt docx',
      ai: 'AI は補助だけに使えます。使ったら、備考欄か作品の説明に書きます。', notes: ['ザ・スニーカーWEB か、カクヨムから出します。郵送はできません。', 'カクヨムから出すときは、10万〜15万字の作品です。', '一度送ると、直したり消したりできません。'],
      url: 'https://sneakerbunko.jp/award/guide/guidelines.html', more: [['よくある質問', 'https://sneakerbunko.jp/award/Q%26A.html']],
    },
    {
      id: 'overlap', name: 'オーバーラップ文庫大賞', round: '第14回 第2ターン', by: 'オーバーラップ', g: 'ln', due: '2026-12-31', time: '',
      len: { u: 'page', min: 80, max: 150 }, form: [40, 34], also: '7万〜15万字くらいです。', send: 'web', make: 'txt', accept: 'txt（横書きでよい）', ruby: 'paren',
      syn: { max: 1000, about: true, at: 'form', end: true },
      pre: '営利目的でないサイトや同人誌にのせた作品は、出せます。備考欄に、サイトか同人誌の名前を書きます。消さなくて大丈夫です。',
      ai: 'AI に書かせた作品は、対象外です。',
      notes: ['応募には、メンバー登録（無料）がいります。', '1冊で完結する作品です。', '一度送ると、直せません。'],
      url: 'https://over-lap.co.jp/bunko/award/award02.aspx', more: [['オンライン応募の質問', 'https://over-lap.co.jp/bunko/award/award03.aspx']],
    },
    {
      id: 'dash', name: '集英社ライトノベル新人賞', by: '集英社（ダッシュエックス文庫）', g: 'ln',
      len: { u: 'page', min: 50, max: 200 }, form: [42, 34], also: '王道部門の長さです。ジャンル部門は50〜120枚、IP小説部門は20枚までです。', send: 'web', make: 'docx txt', accept: 'docx・txt',
      syn: { max: 800, about: true, at: 'file' },
      notes: ['公式ページに「リニューアル中」と書いてあります。次の締切は、まだ見つかりません。', '本文とあらすじを、別のファイルにします。', '同じ作品を、2つの部門には出せません。'],
      url: 'https://dash.shueisha.co.jp/award/', more: [['応募要項', 'https://dash.shueisha.co.jp/award/guideline.php']],
    },
    {
      id: 'lanove', name: '講談社ラノベ文庫新人賞', round: '第25回', by: '講談社', g: 'ln', due: '2027-05-10', time: '23:59まで',
      len: { u: 'page', min: 80, max: 150 }, form: [40, 34], send: 'web', make: 'docx pdf txt', accept: 'txt・doc・docx・odt・jtd・pdf',
      top: [['title', 'syn']], syn: { max: 1, u: 'page', at: 'top', end: true, say: '1行目に題、2行目からあらすじを書きます。' }, file: '{title}',
      pre: '営利目的でないサイトや同人誌にのせた作品は、出せます。サイト名を書きます。',
      ai: 'AI を補助に使ったら、「略歴、応募歴など」の欄に書きます。主な部分を AI が作った作品は、対象外です。',
      notes: ['公式ページに、Word と一太郎の応募用の用紙があります。', 'ほかの賞に応募中の作品は、出せません。'],
      url: 'https://lanove.kodansha.co.jp/award/rookie/',
    },
    {
      id: 'hj', name: 'HJ小説大賞', round: '第7回 後期', by: 'ホビージャパン', g: 'ln site', open: '2026-11-02', due: '2027-02-28', time: '',
      len: { u: 'char', min: 80000 }, also: '公開中の本文の字数です。連載中でも、完結していても出せます。', send: 'novelup', word: '第7回HJ大賞',
      ai: 'AI で書いた作品は、対象外です（前期・中期の要項）。', notes: ['ジャンルは問いません。二次創作は、対象外です。', '前期は小説家になろう、中期は原稿のファイルで受け付けていました。'],
      url: 'https://novelup.plus/event/novelaward-2026/', more: [['前期・中期・後期の一覧', 'https://firecross.jp/award']],
    },
    {
      id: 'kakuyomu', name: 'カクヨムコンテスト 長編', round: '第12回', by: 'KADOKAWA（カクヨム）', g: 'ln ent site', open: '2026-12-01', due: '2027-02-01', time: '11:59まで',
      len: { u: 'char', min: 100000 }, also: '完結していなくても、出せます。', send: 'kakuyomu', notes: ['カクヨムに公開した作品の、応募の欄でコンテストを選びます。部門は9つです。'],
      url: 'https://kakuyomu.jp/contests/kakuyomu_contest_12/detail',
    },
    {
      id: 'kakuyomu-s', name: 'カクヨムコンテスト 短編', round: '第12回', by: 'KADOKAWA（カクヨム）', g: 'short site', open: '2026-12-01', due: '2027-02-01', time: '11:59まで',
      len: { u: 'char', min: 400, max: 10000 }, send: 'kakuyomu', notes: ['カクヨムに公開した作品の、応募の欄でコンテストを選びます。'],
      url: 'https://kakuyomu.jp/contests/kakuyomu_contest_short_12/detail',
    },
    {
      id: 'netcon', name: 'ネット小説大賞', round: '第15回', by: 'クラウドゲート', g: 'ln ent site', open: '2026-10-14', due: '2027-01-13', time: '',
      free: true, also: '字数もジャンルも、決まりはありません。', send: 'narou', word: 'ネトコン15', notes: ['「ネトコン15」のほかに、部門のキーワードも付けます。', '二次創作は、対象外です。'],
      url: 'https://www.cg-con.com/novel/vol15/',
    },
    {
      id: 'esn', name: 'アース・スターノベル大賞', round: '第11回', by: 'アース・スター エンターテイメント', g: 'ln site', open: '2026-07-17', due: '2026-11-16', time: '23:59まで',
      free: true, also: '字数もジャンルも、決まりはありません。連載中でも出せます。', send: 'narou', word: 'ＥＳＮ大賞１１', notes: ['キーワードは、全角の文字で付けます。', '1人で何作品でも出せます。', 'ほかのコンテストと同時に出せます。'],
      url: 'https://earthstar-novel.com/esn-award/aw-11/', more: [['小説家になろうのお知らせ', 'https://blog.syosetu.com/article/view/article_id/5205/']],
    },

    // ───── キャラ文芸 ─────
    {
      id: 'orange', name: '集英社ノベル大賞', round: '2027年', by: '集英社（オレンジ文庫）', g: 'chara', due: '2027-01-10', time: '23:59まで',
      len: { u: 'page', min: 80, max: 130 }, form: [40, 32], send: 'web', make: 'docx txt', accept: 'docx・txt',
      syn: { min: 800, max: 2000, about: true, at: 'file' },
      pre: 'Web にのせた作品は、出せます。本として売った作品は、出せません。', notes: ['3作品まで出せます。', '郵送はできません。'],
      url: 'https://orangebunko.shueisha.co.jp/novel-award/outline', more: [['よくある質問', 'https://orangebunko.shueisha.co.jp/novel-award/outline/faq']],
    },
    {
      id: 'chara', name: '角川文庫キャラクター小説大賞', round: '第13回', by: 'KADOKAWA', g: 'chara site', due: '2027-05-07', time: '23:59まで',
      len: { u: 'page', min: 100, max: 140 }, form: [38, 34], also: '本文は、9万〜12万字です。', send: 'web kakuyomu', make: 'docx', accept: 'doc・docx・docm',
      syn: { at: 'tpl', say: '38字×35〜51行で書きます。' },
      ai: 'AI は補助だけに使えます。使ったら備考欄に書き、使った記録を残しておきます。',
      notes: ['公式ページに、Word の応募用の用紙（原稿の扉・本文・あらすじ）があります。', 'マス目のある用紙は、使えません。', '3作品まで出せます（1回に1作品ずつ）。'],
      url: 'https://kadobun.jp/awards/character-novels/guidelines/',
    },
    {
      id: 'fujimi', name: '富士見ノベル大賞', round: '第9回', by: 'KADOKAWA（富士見L文庫）', g: 'chara', due: '2026-05-07', time: '正午まで',
      len: { u: 'page', min: 100, max: 150 }, form: [40, 32], send: 'web kakuyomu', word: '第9回富士見ノベル大賞', make: 'docx txt', accept: 'Word・テキスト・一太郎',
      syn: { min: 1200, max: 2000, at: 'form', end: true, say: '空白も、字数に入ります。' },
      notes: ['原稿の扉と本文を、1つのファイルにします。', 'カクヨムから出すときは、あらすじも入れて9万〜12万字です。あらすじは、最後の話に書きます。', '郵送はできません。'],
      url: 'https://lbunko.kadokawa.co.jp/award/', more: [['よくある質問', 'https://lbunko.kadokawa.co.jp/award/faq.html']],
    },

    // ───── エンタメ ─────
    {
      id: 'poplar', name: 'ポプラ社小説新人賞', round: '第17回', by: 'ポプラ社', g: 'ent', due: '2027-06-30', time: '23:59まで',
      len: { u: 'genko', min: 200, max: 500 }, send: 'web', make: 'docx', accept: 'Word の文書', file: '{title}',
      pre: '同人誌やネットにのせた作品も、出せます。',
      ai: '設定の整理・調べもの・誤字の確認などに AI を使うのは、想定のうちです。使った記録を求められることがあります。',
      notes: ['1人1作品までです。', 'ほかの賞と同時に出すと、失格です。'],
      url: 'https://www.poplar.co.jp/award/award1/', more: [['よくある質問', 'https://www.poplar.co.jp/award/award1/question.html']],
    },
    {
      id: 'futaba', name: '双葉文庫ルーキー大賞', by: '双葉社', g: 'ent mys', what: '広い意味のミステリー・エンタメ・時代小説', always: true,
      len: { u: 'genko', min: 200, max: 400 }, send: 'web', make: 'txt', accept: 'txt だけ（2MBまで）',
      pre: 'Web にのせた作品は、出せます。本や電子書籍にした作品（自費出版・同人誌も）は、出せません。',
      notes: ['受賞のときは、応募から6か月以内に連絡が来ます。', 'ほかの賞と同時には出せません。'],
      url: 'https://www.futabasha.co.jp/rookie_taisho/',
    },
    {
      id: 'shosubaru', name: '小説すばる新人賞', round: '第40回', by: '集英社', g: 'ent', due: '2027-03-31', time: '24時まで',
      len: { u: 'page', min: 66, max: 167 }, form: [40, 30], also: '400字詰めで、200〜500枚くらいです。', send: 'web', make: 'docx', accept: 'docx だけ',
      syn: { max: 1, u: 'page', at: 'file' }, num: 'body',
      pre: 'Web サイトや同人誌にのせた作品は、出せません。', ai: 'AI を一部に使ったら、フォームの備考欄に書きます。',
      notes: ['ページ番号がいります。', '応募用の用紙が公式ページにあります（使わなくてもよい）。', '郵送はできません。'],
      url: 'https://syousetsu-subaru.shueisha.co.jp/sinjinsyo/', more: [['応募フォーム', 'https://award.shueisha.co.jp/ShousetsuSubaru/Form/SSS/40']],
    },
    {
      id: 'shogen', name: '小説現代長編新人賞', round: '第21回', by: '講談社', g: 'ent', due: '2026-07-31', time: '',
      len: { u: 'genko', min: 250, max: 500 }, form: [30, 40], also: '長さと1ページの形は、第17回の要項のものです。', send: 'web post', make: 'pdf docx txt', accept: 'pdf（おすすめ）・doc・docx・txt',
      top: [['title', 'genko', 'pen', '本名', '住所', '年齢', '略歴', 'メールアドレス', 'AI利用について'], ['syn']], syn: { min: 800, max: 1200, about: true, at: 'top' },
      notes: ['1枚目に書くことは、14あります。残りは、公式ページで確かめてください。', '小説を商業出版したことがない人だけの賞です。', '1人1作品までです。', 'ほかの新人賞に出した作品は、書き直しても出せません。'],
      url: 'https://tree-novel.com/works/episode/274af9c165169d91c206397fb6619cc7.html', more: [['よくある質問', 'https://tree-novel.com/works/episode/6fd332a0b8fdefe9c26897fc5829dbe8.html']],
    },
    {
      id: 'yasei', name: '小説 野性時代 新人賞', round: '第18回', by: 'KADOKAWA', g: 'ent', due: '2027-08-27', time: '郵送は消印、Web は23:59まで',
      len: { u: 'genko', min: 200, max: 400 }, form: [40, 40], send: 'web post', make: 'docx txt', accept: 'txt・Word・一太郎',
      syn: { max: 2000, at: 'tpl' }, aiAt: 'end',
      ai: 'AI は、補助なら使えます。使い方を、本文の終わりに書きます。',
      notes: ['扉・あらすじ・個人の情報は、公式ページにある用紙に書きます。', '1人1作品までです。', 'ほかの賞と同時には出せません。'],
      url: 'https://kadobun.jp/awards/yaseijidai/',
    },
    {
      id: 'seicho', name: '松本清張賞', round: '第34回', by: '日本文学振興会（文藝春秋）', g: 'ent', open: '2026-06-01', due: '2026-09-30', time: '24時まで',
      len: { u: 'page', min: 100, max: 200 }, form: [40, 30], send: 'web', make: 'docx', accept: 'Word の文書がおすすめ',
      top: [['title', 'pen', '本名', '住所', '年齢', '現職', '略歴', 'AI利用の有無']],
      pre: 'ネットに公開した作品や、自費出版の作品は、出せません。',
      url: 'https://www.bunshun.co.jp/shinkoukai/award/matsumoto/info.html',
    },
    {
      id: 'fnovel', name: '日本ファンタジーノベル大賞', round: '2028', by: '新潮社', g: 'sf ent', open: '2027-06-01', due: '2027-06-30', time: '消印まで',
      len: { u: 'genko', min: 300, max: 500 }, form: [40, 30], send: 'post', make: 'print docx',
      syn: { max: 2000, about: true, at: 'paper' }, notes: ['登場人物の一覧も付けます。', '400字詰めで何枚になるかを書きます。', '未発表の作品だけです。'],
      url: 'https://www.shinchosha.co.jp/prizes/fantasy/2027/',
    },
    {
      id: 'haruki', name: '角川春樹小説賞', by: '角川春樹事務所', g: 'ent',
      len: { u: 'genko', min: 300, max: 550 }, form: [30, 40], also: '1ページは、20〜40行です。', send: 'post', make: 'print docx',
      top: [['title', 'pen', 'genko', '本名', '年齢', '住所', '電話番号', '略歴']], syn: { min: 800, max: 1200, about: true, at: 'paper' },
      notes: ['第18回の要項です。次の締切は、見つかりませんでした。', '未発表の長編だけです。'],
      url: 'http://www.kadokawaharuki.co.jp/newcomer/',
    },

    // ───── 純文学・文芸 ─────
    {
      id: 'bungakukai', name: '文學界新人賞', round: '第133回', by: '文藝春秋', g: 'lit', due: '2027-09-30', time: '郵送は消印、Web は24時まで',
      len: { u: 'genko', min: 70, max: 150 }, send: 'post web', make: 'docx print',
      top: [['title', 'genko', 'pen', '本名', '住所', '電話番号', 'メールアドレス', '年齢', '現職', '略歴']],
      pre: '同人誌や自費出版で発表した作品は、出せません。', ai: 'AI を使ったら、何に使ったかを、略歴の欄に書きます。', notes: ['くわしい決まりは、雑誌「文學界」にのります。', 'ほかの賞に出した作品は、出せません。'],
      url: 'https://www.bunshun.co.jp/contact/', more: [['くわしい要項（koubo）', 'https://koubo.jp/contest/419926']],
    },
    {
      id: 'gunzo', name: '群像新人文学賞', round: '第70回', by: '講談社', g: 'lit', due: '2026-10-31', time: '郵送は消印、Web は10月15日まで',
      len: { u: 'genko', min: 70, max: 250 }, send: 'post web', make: 'docx print', accept: 'doc・docx・docm',
      pre: 'ネットに公開した作品は、出せません。',
      ai: '著作権を侵すような、生成AI の使い方は、禁止です。最終候補になると、使ったかどうかを聞かれます。',
      url: 'https://gunzou.kodansha.co.jp/awards',
    },
    {
      id: 'shincho', name: '新潮新人賞', round: '第59回', by: '新潮社', g: 'lit', due: '2027-03-31', time: '郵送は消印、Web は24時まで',
      len: { u: 'genko', min: 50, max: 250 }, send: 'post web', make: 'docx txt print', accept: 'doc・docx・jtd・txt・pdf',
      top: [['title', 'genko', 'pen', '本名', '住所', '電話番号', 'メールアドレス', '年齢', '職業', '略歴']],
      pre: '同人誌で発表した作品は、出せません。', notes: ['題名や連絡先などを書いた紙を、別に1枚付けます。', 'ほかの新人賞に出した作品は、出せません。'],
      url: 'https://www.shinchosha.co.jp/prizes/shinjinsho/',
    },
    {
      id: 'bungei', name: '文藝賞', round: '第64回', by: '河出書房新社', g: 'lit', due: '2027-03-31', time: '消印まで',
      len: { u: 'genko', min: 100, max: 400 }, send: 'post web', make: 'docx pdf txt', accept: 'doc・docx・txt・pdf',
      top: [['title', 'genko', 'pen', '本名', '生年月日', '年齢', '住所', '電話番号', '略歴']], num: 'all',
      pre: 'ネットに公開した作品や、自費出版の作品は、出せません。', ai: '生成AI を使ったら、使い方を、略歴に書きます。',
      notes: ['縦書きで、通しの番号を付けます。', 'ほかの賞に出した作品は、出せません。'],
      url: 'https://www.kawade.co.jp/np/bungei.html',
    },
    {
      id: 'subaru', name: 'すばる文学賞', round: '第51回', by: '集英社', g: 'lit', due: '2027-03-31', time: '24時まで',
      len: { u: 'genko', min: 100, max: 300, about: true }, form: [30, 40], send: 'web', make: 'docx', accept: 'docx だけ',
      pre: 'ネットに公開した作品は、出せません。', notes: ['公式ページに、応募用の用紙があります。', '縦書きで、通しの番号を付けます。', '郵送はできません。'],
      url: 'https://subaru.shueisha.co.jp/bungakusho/', more: [['応募のページ', 'https://award.shueisha.co.jp/Subaru/']],
    },
    {
      id: 'dazai', name: '太宰治賞', round: '第43回', by: '筑摩書房・三鷹市', g: 'lit', due: '2026-12-10', time: '消印まで',
      len: { u: 'genko', min: 50, max: 300 }, send: 'post', make: 'print docx', num: 'all',
      pre: '未発表の作品だけです。同人誌など、商業出版でない形でその年に発表した、活字の作品は、対象になります。',
      notes: ['1人2作品までです。', '通しの番号を付けて、右の肩をとじます。', '1枚目に使う用紙が、公式ページにあります。'],
      url: 'https://www.chikumashobo.co.jp/dazai/', more: [['第43回の要項', 'https://www.chikumashobo.co.jp/dazai/article/111350/']],
    },
    {
      id: 'hayashi', name: '林芙美子文学賞', round: '第13回', by: '北九州市立文学館', g: 'lit short', due: '2026-09-11', time: '消印まで',
      len: { u: 'genko', min: 70, max: 120 }, form: [40, 30], also: 'A4 横・40字×30行なら、23〜40ページです。', send: 'post', make: 'print docx',
      syn: { max: 400, at: 'paper' }, notes: ['応募用紙に書いて、作品とあらすじといっしょに送ります。', 'あらすじ・参考文献・生成AI の使用の記載は、枚数に入りません。', '要項は、例年6月ごろに出ます。'],
      url: 'https://www.kitakyushucity-bungakukan.jp/award_cat/hayashi-entry/',
    },
    {
      id: 'kitanihon', name: '北日本文学賞', round: '第61回', by: '北日本新聞社', g: 'lit short', due: '2026-08-31', time: '消印まで',
      len: { u: 'genko', min: 30, max: 30 }, form: [20, 20], send: 'post', make: 'print',
      pre: 'ネットや同人誌にのせた作品は、出せません。', notes: ['1人1編です。'],
      url: 'https://webun.jp/articles/-/991761',
    },

    // ───── ミステリー・ホラー ─────
    {
      id: 'konomys', name: '『このミステリーがすごい！』大賞', round: '第26回', by: '宝島社', g: 'mys', due: '2027-05-31', time: '消印まで',
      len: { u: 'page', min: 100, max: 163 }, form: [40, 40], send: 'post', make: 'print docx',
      syn: { max: 1600, about: true, at: 'paper' },
      ai: 'AI が作った文章を使った原稿は、出せません。補助に使ったら、応募書類の終わりに、使い方を書きます。',
      notes: ['書留の郵便か、宅配便で送ります。', 'A4 横長の片面に印刷します。マス目やけい線の用紙・手書きは、使えません。', '応募書類と、30字までの売り文句もいります。', 'ほかの賞と同時に出すと、失格です。'],
      url: 'https://konomys.jp/outline/',
    },
    {
      id: 'mephisto', name: 'メフィスト賞', by: '講談社', g: 'mys ent', due: '2027-02-28', time: '23:59まで',
      len: { u: 'page', min: 90 }, form: [40, 40], also: '5万字以上です。長さの上限はありません。', send: 'web', make: 'pdf', accept: 'pdf だけ',
      top: [['title', 'pen']], syn: { max: 800, about: true, at: 'form' }, aiAt: 'syn',
      ai: 'AI を使ったら、あらすじの最後に書きます。', notes: ['1ページ目に題とペンネーム、本文は2ページ目からです。', '1人1作品までです。', 'フォームに、キャッチコピーと略歴も書きます。'],
      url: 'https://tree-novel.com/works/episode/760115873d434f0d227fa80bd23e0dfb.html', more: [['応募フォームのページ', 'https://tree-novel.com/works/episode/b9a3222d8ab76a44c30cbe7d67193661.html']],
    },
    {
      id: 'rampo', name: '江戸川乱歩賞', round: '第73回', by: '日本推理作家協会・講談社', g: 'mys', due: '2027-01-31', time: '郵送は消印まで',
      len: { u: 'page', min: 115, max: 185 }, form: [30, 40], also: '400字詰めなら、350〜550枚です。', send: 'web post', make: 'docx pdf txt', accept: 'docx・pdf・txt（一太郎は使えません）',
      top: [['title']], syn: { min: 1200, max: 2000, at: 'form', say: '郵送のときは、400字詰めで3〜5枚です。' }, aiAt: 'top',
      ai: 'AI を補助に使ったら、応募する原稿のはじめに、使い方を書きます。', notes: ['応募フォームは、途中で保存できません。', '枚数が外れると、失格です。'],
      url: 'https://tree-novel.com/works/episode/d12d3d33d5a7c475ae5c8a59a8d16771.html',
    },
    {
      id: 'yokomizo', name: '横溝正史ミステリ＆ホラー大賞', round: '第48回', by: 'KADOKAWA', g: 'mys site', due: '2027-09-30', time: '郵送は消印、Web は23:59まで',
      len: { u: 'page', min: 75, max: 150 }, form: [40, 40], also: '400字詰めなら、300〜600枚です。', send: 'web post kakuyomu', make: 'docx', accept: 'doc・docx・docm',
      syn: { min: 1200, max: 2000, at: 'tpl', end: true, say: '40字×30〜50行です。' },
      pre: '自分で直したり消したりできる、営利目的でない投稿サイトにのせた作品は、出せます。サイト名を書きます。',
      ai: 'AI は、補助なら使えます。応募者の情報の欄に書きます。', notes: ['公式ページに、Word の応募用の用紙（原稿の扉・本文・あらすじ）があります。', 'Web からは、3つのファイルを zip にまとめて送ります。郵送は、USB か CD-R に入れて送ります。', 'A4 横・縦書きです。手書きは使えません。', 'ほかの賞と同時には出せません。'],
      url: 'https://kadobun.jp/awards/yokomizo/',
    },
    {
      id: 'christie', name: 'アガサ・クリスティー賞', round: '第17回', by: '早川書房', g: 'mys', due: '2027-02-28', time: '郵送は消印まで',
      len: { u: 'genko', min: 300, max: 800 }, form: [40, 30], send: 'web post', make: 'pdf print', accept: 'Web からは pdf だけ',
      syn: { max: 5, u: 'genko', about: true, at: '' }, aiAt: 'syn',
      num: 'all', pre: 'Web や、少ない部数の同人誌にのせた作品は、書き直せば出せます。選考の間は、Web で読めないようにします。自費出版の作品は、出せません。',
      ai: 'AI を使ったら、使い方を、あらすじの終わりに書きます。使った記録も残しておきます。', notes: ['A4・縦書きで、通しの番号を付けます。'],
      url: 'https://www.hayakawa-online.co.jp/literary_prize/christie', more: [['AI の決まり', 'https://www.hayakawa-online.co.jp/news/detail/131']],
    },
    {
      id: 'ayukawa', name: '鮎川哲也賞', round: '第37回', by: '東京創元社', g: 'mys', due: '2026-10-31', time: '郵送は消印まで',
      len: { u: 'genko', min: 360, max: 650 }, form: [40, 40], send: 'web post', make: 'txt print', accept: 'Web からは txt だけ（5MBまで）', ruby: 'aozora', file: '{title}_{pen}',
      top: [['title', 'pen']], end: '了', syn: { max: 1, u: 'page', at: 'tail', head: 'シノプシス', end: true }, aiAt: 'syn',
      ai: '使ったら、応募の画面で印を付け、シノプシスの終わりにも書きます。ほとんどを AI に作らせた作品は、出せません。',
      notes: ['シノプシス（あらすじ）は、作品の終わりから3行あけて書きます。', 'ルビをたくさん使う作品は、郵送がすすめられています。', '郵送のときは、表紙を付けません。', '1人3作品までです。', 'ほかの賞と同時には出せません。'],
      url: 'https://www.tsogen.co.jp/award/ayukawa/',
    },
    {
      id: 'sogenmys', name: '創元ミステリ短編賞', round: '第5回', by: '東京創元社', g: 'mys short', due: '2027-03-31', time: '郵送は消印まで',
      len: { u: 'page', min: 8, max: 25 }, form: [40, 40], send: 'web post', make: 'txt print', accept: 'Web からは txt だけ', ruby: 'aozora', file: '{title}_{pen}',
      top: [['title', 'pen']], end: '了', syn: { at: '', say: 'シノプシス（あらすじ）の書き方は、公式ページで確かめてください。' }, aiAt: 'syn',
      ai: '使ったら、どこでどう使ったかを、シノプシスの終わりに続けて書きます。ほとんどを AI に作らせた作品は、出せません。使った記録も残しておきます。', notes: ['1人3作品までです。', 'ルビの書き方の決まりは、見つかりませんでした。同じ会社のほかの賞に合わせて、青空文庫の形にします。'],
      url: 'https://www.tsogen.co.jp/award/sogenmystery/',
    },
    {
      id: 'shinmys', name: '新潮ミステリー大賞', round: '第14回', by: '新潮社', g: 'mys', open: '2027-01-01', due: '2027-03-31', time: '消印まで',
      len: { u: 'genko', min: 350 }, also: '長さの上限はありません。', send: 'post', make: 'print docx',
      syn: { max: 2000, about: true, at: 'paper' }, aiAt: 'syn', ai: 'AI を使ったら、あらすじの最後に書きます。',
      notes: ['A4 の用紙に縦書きで印刷し、通しの番号を付けます。', '登場人物の一覧も付けます。'],
      url: 'https://www.shinchosha.co.jp/prizes/mystery/',
    },
    {
      id: 'keisatsu', name: '警察小説新人賞', round: '第6回', by: '小学館', g: 'mys', due: '2027-02-15', time: '郵送は消印、Web は23:59まで',
      len: { u: 'genko', min: 200, max: 500 }, form: [40, 40], send: 'web post', make: 'docx txt print', accept: 'doc・docx・txt がおすすめ',
      syn: { max: 800, about: true, at: '' }, num: 'all',
      pre: 'Web にのせた作品は、出せません。', notes: ['A4 横・縦書きで、通しの番号を付けます。'],
      url: 'https://shosetsu-maru.com/pr/keisatsu-shosetsu/',
    },
    {
      id: 'fukuyama', name: 'ばらのまち福山ミステリー文学新人賞', round: '第20回', by: '広島県福山市', g: 'mys', due: '2027-05-10', time: '消印まで',
      len: { u: 'genko', min: 350, max: 650, about: true }, form: [40, 40], send: 'post', make: 'print docx', top: [['title']], num: 'all',
      syn: { max: 2000, at: 'paper' }, ai: 'AI を使ったかどうかを、申告します。',
      notes: ['印刷した原稿のほかに、原稿のデータ・プロフィール・あらすじを送ります。', '1枚目は題だけにします。右の肩をとじます。', 'ほかの賞と同時には出せません。落選した作品は、書き直せば出せます。'],
      url: 'https://www.city.fukuyama.hiroshima.jp/koho-detail02/koho-202606/363889.html',
    },
    {
      id: 'suiri', name: '小説推理新人賞', round: '第49回', by: '双葉社', g: 'mys short', what: '広い意味のミステリーの短編', due: '2026-11-30', time: '消印まで',
      len: { u: 'genko', max: 80 }, send: 'post web', make: 'docx print',
      top: [['title', 'genko', 'pen', '本名', '年齢', '住所', '電話番号', 'メールアドレス', '略歴', '受賞歴', 'syn']], syn: { max: 400, at: 'top' },
      notes: ['新人だけの賞です。', '未発表の作品だけです。'],
      url: 'https://fr.futabasha.co.jp/special/suiri_award/',
    },
    {
      id: 'tokuma', name: '徳間書店小説新人賞', round: '第1回', by: '徳間書店', g: 'mys ent short', what: '広い意味のミステリーを土台にしたエンタメの短編', due: '2026-04-25', time: '消印まで',
      len: { u: 'genko', min: 50, max: 80 }, send: 'post web', make: 'docx print',
      top: [['title', 'pen', '本名', '住所', '年齢', '生年月日', '電話番号', 'メールアドレス', '職業と略歴']], num: 'all',
      notes: ['大藪春彦新人賞を新しくした賞です。', '通しのページ番号を付けます。', 'ほかの賞と同時には出せません。'],
      url: 'https://www.tokuma.jp/company/cc2347.html',
    },

    // ───── SF ─────
    {
      id: 'hayasf', name: 'ハヤカワSFコンテスト', round: '第15回', by: '早川書房', g: 'sf', due: '2027-03-31', time: '郵送は消印まで',
      len: { u: 'genko', min: 100, max: 800 }, form: [40, 30], send: 'web post', make: 'pdf print', accept: 'Web からは pdf だけ（5MBまで）',
      top: [['title', 'pen', 'syn']], num: 'all', syn: { max: 5, u: 'genko', at: 'top' }, aiAt: 'syn',
      pre: 'Web や、少ない部数の同人誌にのせた作品は、書き直せば出せます。',
      ai: 'AI を使ったら、あらすじの終わりに書きます。使った記録も残しておきます。', notes: ['あらすじと本文を、1つのファイルにします。', '1人1作品までです。'],
      url: 'https://www.hayakawa-online.co.jp/literary_prize/sf',
    },
    {
      id: 'sogensf', name: '創元SF短編賞', round: '第18回', by: '東京創元社', g: 'sf short', what: '広い意味の SF の短編', due: '2027-01-12', time: '必着',
      len: { u: 'page', min: 10, max: 20 }, form: [40, 40], send: 'web post', make: 'txt print', accept: 'Web からは txt だけ', ruby: 'aozora', file: '{title}_応募',
      top: [['title', 'pen']], end: '了', syn: { max: 1, u: 'page', at: 'tail', head: '梗概', end: true }, aiAt: 'syn',
      ai: '使ったら、どこでどう使ったかを、あらすじのあとに書き、応募の画面でも印を付けます。ほとんどを AI に作らせた作品は、1人1作品までです。',
      notes: ['あらすじは、作品の終わりから3行あけて書きます。', 'ほかの賞と同時に出すと、失格です。', '一度送ると、直したり取り下げたりできません。'],
      url: 'https://www.tsogen.co.jp/award/sfss/18th/',
    },

    // ───── 児童書 ─────
    {
      id: 'tsubasa', name: '角川つばさ文庫小説賞 一般部門', round: '第15回', by: 'KADOKAWA', g: 'kids site', due: '2026-08-31', time: '',
      len: { u: 'page', min: 65, max: 85 }, form: [40, 30], also: '4万〜7万字くらいです。', send: 'web kakuyomu', make: 'docx txt',
      top: [['title', 'pen', 'chars'], ['syn']], syn: { max: 800, about: true, at: 'top' },
      notes: ['受付は、例年7月1日から8月31日までです。', '表紙・あらすじ・本文を、1つのファイルにします。', '題とペンネームには、ふりがなを付けます。', '子どもが応募できる「こども部門」もあります。'],
      url: 'https://tsubasabunko.jp/award/ippan.html', more: [['こども部門', 'https://tsubasabunko.jp/award/kodomo.html']],
    },
    {
      id: 'jido', name: '講談社児童文学新人賞', round: '第68回', by: '講談社', g: 'kids', open: '2027-03-01', due: '2027-03-31', time: '23:59まで',
      len: { u: 'page', min: 7, max: 100 }, form: [40, 30], send: 'web', make: 'pdf', accept: 'pdf だけ',
      top: [['title', 'pages', 'pen'], ['syn']], syn: { min: 400, max: 800, at: 'top', end: true },
      ai: 'AI を補助に使ったら、フォームに書きます。', notes: ['自作で、未発表の作品だけです。', 'ほかの賞と同時には出せません。', '郵送はできません。'],
      url: 'https://cocreco.kodansha.co.jp/cocreco/general/books/award/XvARu',
    },
    {
      id: 'mirai', name: '集英社みらい文庫大賞', round: '第16回', by: '集英社', g: 'kids', open: '2026-12-01', due: '2027-01-29', time: '郵送は消印、Web は13:00まで',
      len: { u: 'page', min: 50, max: 70 }, form: [40, 28], also: 'テキストなら、3万〜5万字です。', send: 'web post', make: 'docx txt print', accept: 'Web からは doc・docx・txt',
      top: [['本名', 'pen', '住所', '年齢', '職業', '連絡先', '応募歴'], ['title', 'pen', 'syn']], num: 'all', syn: { max: 800, about: true, at: 'top' },
      pre: 'ネットや同人誌にのせた作品は、出せます。本として売った作品（Kindle の自費出版も）は、出せません。',
      notes: ['本文は、3ページ目からです。1つのファイルにまとめます。', 'A4 横・縦書きで、ページ番号を付けます。手書きは使えません。'],
      url: 'https://miraibunko.jp/award/',
    },

    // ───── とても短い作品 ─────
    {
      id: 'hoshi', name: '星新一賞', round: '第14回', by: '日本経済新聞社', g: 'sf short', due: '2026-10-06', time: '17:00まで',
      len: { u: 'char', max: 10000 }, send: 'web', make: 'docx txt', accept: 'doc・docx・txt・rtf（2MBまで。縦書きがおすすめ）', end: '＜了＞', syn: { max: 200, about: true, at: 'form' },
      ai: '使ったら、AI の名前と、どう作ったかを、応募フォームに500字までで書きます。作っている途中の記録も、残しておきます。',
      notes: ['作品の終わりに「＜了＞」か「＜終＞」を入れます。', 'ファイルの名前は、作品の名前だけにします。', '1人1作品までです。'],
      url: 'https://hoshiaward.nikkei.co.jp/',
    },
    {
      id: 'bocchan', name: '坊っちゃん文学賞', round: '第23回', by: '愛媛県松山市', g: 'short', what: 'ショートショート', due: '2026-09-30', time: '必着',
      len: { u: 'char', max: 4000 }, send: 'web post', make: 'docx txt print', notes: ['受付は、例年5月1日から9月30日までです。'],
      url: 'https://bocchan-shortshort-matsuyama.jp/', more: [['松山市のお知らせ', 'https://www.city.matsuyama.ehime.jp/hodo/202604/155901202604141.html']],
    },
  ];

  let list = null;
  const all = () => list || (list = make());
  const byId = (id) => all().find((z) => z.id === id) || null;

  /** 応募できない賞のこと（日本文学振興会の「よくあるご質問」） */
  const NOT_OPEN = { name: '芥川賞・直木賞', url: 'https://www.bunshun.co.jp/shinkoukai/faq/index.html' };

  // ───── いつまでに送るか ─────
  const dayNo = (s) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const WEEK = '日月火水木金土';
  /** '2027-04-10' → '2027年4月10日（土）' */
  function dateText(s) {
    const [y, m, d] = s.split('-').map(Number);
    return `${y}年${m}月${d}日（${WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}）`;
  }
  /** 毎年くり返す受付から、今日の受付（なければ、次の受付）を選ぶ */
  function termOf(z, today) {
    const y = +today.slice(0, 4);
    const out = [];
    for (let k = -1; k <= 1; k++) z.terms.forEach(([round, a, b]) => out.push({ round, open: `${y + k}-${a}`, due: `${a <= b ? y + k : y + k + 1}-${b}`, time: '' }));
    return out.filter((t) => t.due >= today).sort((a, b) => (a.due < b.due ? -1 : 1))[0];
  }
  /**
   * 今日の受付のようす。today … 'YYYY-MM-DD'
   * kind：open 受付中（days＝あと何日。0 は今日まで） | soon まだ始まっていない（days＝始まるまで） | always 締切なし | over 終わった | unknown 締切が分からない
   */
  function state(z, today) {
    if (z.always) return { kind: 'always', round: z.round || '' };
    let t = z.terms ? termOf(z, today) : { round: z.round || '', open: z.open, due: z.due, time: z.time || '' };
    if (t.due && t.due < today && z.next) t = Object.assign({ time: '' }, z.next);
    if (!t.due) return Object.assign({ kind: 'unknown' }, t);
    if (t.due < today) return Object.assign({ kind: 'over' }, t);
    if (t.open && t.open > today) return Object.assign({ kind: 'soon', days: dayNo(t.open) - dayNo(today) }, t);
    return Object.assign({ kind: 'open', days: dayNo(t.due) - dayNo(today) }, t);
  }
  const ORDER = { open: 0, always: 1, soon: 2, unknown: 3, over: 4 };
  /** 締切の近い順に並べる。[{ z, st }] */
  function sorted(today, genre) {
    return all().filter((z) => !genre || z.g.split(' ').includes(genre)).map((z) => ({ z, st: state(z, today) })).sort((a, b) => {
      if (a.st.kind !== b.st.kind) return ORDER[a.st.kind] - ORDER[b.st.kind];
      const key = (x) => (x.st.kind === 'soon' ? x.st.open : x.st.due) || '';
      return key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0;
    });
  }

  // ───── 長さ ─────
  /** 賞の書式。決まりがない賞は、よくある形（40字×30行）にする（given … 賞の決まりかどうか） */
  const formOf = (z) => ({ chars: z.form ? z.form[0] : 40, lines: z.form ? z.form[1] : 30, given: !!z.form });
  /** 作品の長さを測る。{ chars 字数, pages(1行の字数, 1ページの行数) ページ数 } */
  function measure(chapters, o) {
    const n = chapters.reduce((a, c) => a + NS.Text.countChars(c.body), 0);
    const count = NS.Genko.counter(chapters, { chapterTitles: !o || o.titles !== false, pageBreak: !!(o && o.breaks), ruby: o && o.ruby === 'paren' ? 'paren' : 'drop' });
    const memo = {};
    return { chars: n, pages: (w, l) => memo[w + 'x' + l] || (memo[w + 'x' + l] = count(w, l)) };
  }
  const UNIT = { char: '字', genko: '枚', page: 'ページ' };
  /** 賞の決まりの長さと比べる。kind：ok ちょうどよい | short 足りない | long 多い（diff＝いくつ）。比べられないときは null */
  function fit(z, m) {
    const L = z.len;
    if (!L || !m || !m.chars) return null;
    const f = formOf(z);
    const n = L.u === 'char' ? m.chars : L.u === 'genko' ? m.pages(20, 20) : m.pages(f.chars, f.lines);
    const out = { n, unit: UNIT[L.u] };
    if (L.min && n < L.min) return Object.assign(out, { kind: 'short', diff: L.min - n });
    if (L.max && n > L.max) return Object.assign(out, { kind: 'long', diff: n - L.max });
    return Object.assign(out, { kind: 'ok' });
  }
  const num = (n) => { const m = n >= 10000 && n % 10000 === 0 ? n / 10000 + '万' : n.toLocaleString('ja-JP'); return m; };
  /** 「42字×34行で、80〜130ページ」 */
  function lenText(z) {
    const L = z.len;
    if (!L) return '';
    const u = UNIT[L.u];
    const r = L.min && L.max ? (L.min === L.max ? num(L.min) + u : `${num(L.min)}〜${num(L.max)}${u}`) : L.min ? `${num(L.min)}${u}以上` : `${num(L.max)}${u}まで`;
    return (L.u === 'page' ? `${z.form[0]}字×${z.form[1]}行で、` : L.u === 'genko' ? '400字詰めの原稿用紙で、' : '') + r + (L.about ? 'くらい' : '');
  }
  /** 「800字まで」 */
  function synText(z) {
    const S = z.syn;
    if (!S || !(S.min || S.max)) return '';
    const u = S.u || 'char';
    const r = S.min && S.max ? `${num(S.min)}〜${num(S.max)}` : num(S.max);
    return (u === 'genko' ? '400字詰めで' : '') + r + UNIT[u] + (S.about ? 'くらい' : S.min ? '' : 'まで') + (S.end ? '。結末まで書きます' : '');
  }

  // ───── 原稿の中身 ─────
  const OPENERS = '「『（(【〈《〔［“‘';
  /** 字下げをしない行か（空いている・もう下がっている・括弧で始まる・「＊＊＊」のような区切りの印だけ） */
  function noIndent(ln) {
    if (!ln.trim() || /^[ 　\t]/.test(ln)) return true;
    const t = NS.Text.tokenizeRuby(ln)[0];
    const c = (t.type === 'ruby' ? t.base : t.text).charAt(0);
    return OPENERS.includes(c) || !/[ぁ-んァ-ヶ一-龠々〆〇A-Za-z0-9Ａ-Ｚａ-ｚ０-９]/.test(ln);
  }
  const linesOf = (s) => String(s || '').replace(/\r\n?/g, '\n').split('\n');
  /** 段落のはじめが下がっていない作品か（地の文の半分より多くが下がっていない） */
  function needsIndent(chapters) {
    let yes = 0; let no = 0;
    chapters.forEach((c) => linesOf(c.body).forEach((ln) => { if (!ln.trim()) return; if (/^[ 　\t]/.test(ln)) yes++; else if (!noIndent(ln)) no++; }));
    return no > yes;
  }
  /** 段落と段落の間を、いつも1行あけて書いてある作品か（ネットの小説に多い形） */
  function isLoose(chapters) {
    let one = 0; let none = 0;
    chapters.forEach((c) => {
      const ls = linesOf(c.body);
      for (let i = 1; i < ls.length; i++) {
        if (!ls[i].trim()) continue;
        if (ls[i - 1].trim()) none++;
        else if (i > 1 && ls[i - 2].trim()) one++;
      }
    });
    return one >= 8 && one > none;
  }
  /** 1行だけの空きをつめる。2行以上の空き（場面の区切り）は、1行にして残す */
  function tighten(ls) {
    const out = [];
    for (let i = 0; i < ls.length;) {
      if (ls[i].trim()) { out.push(ls[i++]); continue; }
      let k = i;
      while (k < ls.length && !ls[k].trim()) k++;
      if (k - i >= 2 && out.length && k < ls.length) out.push('');
      i = k;
    }
    return out;
  }
  /** 本文を整える。o … { indent 段落のはじめを1字下げる, tight 空行をつめる } */
  function tidy(chapters, o) {
    return chapters.map((c) => {
      let ls = linesOf(c.body);
      if (o && o.tight) ls = tighten(ls);
      if (o && o.indent) ls = ls.map((ln) => (noIndent(ln) ? ln : '　' + ln));
      return { title: String(c.title || ''), body: ls.join('\n').replace(/\s+$/, '') };
    });
  }
  /** あらすじ。AI で作り直したときに下に残る「前のあらすじ」は、入れない */
  const synopsis = (s) => String(s || '').split(/\n*――（前のあらすじ）――/)[0].replace(/\r\n?/g, '\n').trim();
  /** あらすじの長さ（賞の決まりの数え方で）と、決まりに合うか。字数は、空白と改行も入れて数える（多めに数えるので、はみ出さない） */
  function synFit(z, s) {
    const S = z.syn;
    const t = synopsis(s);
    if (!S || !t) return null;
    const u = S.u || 'char';
    const f = formOf(z);
    const n = u === 'char' ? Array.from(t).length : NS.Genko.counter([{ title: '', body: t }])(u === 'genko' ? 20 : f.chars, u === 'genko' ? 20 : f.lines);
    const out = { n, unit: UNIT[u] };
    if (S.max && n > S.max) return Object.assign(out, { kind: 'long', diff: n - S.max });
    if (S.min && n < S.min) return Object.assign(out, { kind: 'short', diff: S.min - n });
    return Object.assign(out, { kind: 'ok' });
  }

  const LABEL = { title: '題名', pen: 'ペンネーム', genko: '枚数', pages: '総ページ数', chars: '文字数' };
  /** 1枚目などに、あとで書き入れる欄（本名・住所など）の名前 */
  const blanks = (z) => [...new Set((z.top || []).flat().filter((k) => !LABEL[k] && k !== 'syn'))];
  /** AI のことを、ファイルの中に書く賞か（どこに書くか） */
  const AI_AT = { end: '作品の最後', top: '原稿のはじめ', syn: 'あらすじの終わり' };

  /** 「了」「（了）」のような、終わりの印が、もう書いてあるか（「完了」のような、文の終わりの字は数えない） */
  function ended(body, end) {
    const mark = end === '了' ? '了' : '[了終]';
    return new RegExp('(?:[（(「＜<〈《【]' + mark + '[）)」＞>〉》】]|(?:^|\\n)[ 　]*' + mark + ')[ 　]*$').test(body);
  }

  /**
   * 賞の形に合わせた原稿。どの形のファイルも、これをもとに作る
   * p … 作品　o … { pen ペンネーム, syn あらすじ, fill {欄の名前: 書くこと}, aiNote, ruby, indent, tight, titles 話の題, breaks 話ごとに改ページ, size もう測ってあれば、その長さ（measure の戻り値） }
   * 戻り値：{ top [[行…]…] 本文の前のページ, lead 題と名前を本文の頭に置くか, chapters, titles, breaks, num, form, title, pen }
   */
  function manuscript(z, p, o) {
    o = o || {};
    const title = String(p.title || '無題').trim();
    const pen = String(o.pen != null ? o.pen : p.author || '').trim();
    const syn = synopsis(o.syn != null ? o.syn : p.synopsis);
    const note = String(o.aiNote || '').trim();
    const S = z.syn || {};
    const f = formOf(z);
    const chapters = tidy(p.chapters || [], o);
    const last = chapters[chapters.length - 1];
    if (last) {
      const tail = [];
      if (z.end && !ended(last.body, z.end)) tail.push(z.end);
      if (note && z.aiAt === 'end') tail.push('', note);
      // 作品の終わりから3行あけて、「作品名　梗概　ペンネーム」の行からあらすじを始める（東京創元社の賞）
      if (S.at === 'tail') tail.push('', '', '', [title, S.head, pen].filter(Boolean).join('　'), ...(syn ? syn.split('\n') : []), ...(note && z.aiAt === 'syn' ? ['', note] : []));
      if (tail.length) last.body += '\n' + tail.join('\n');
    }
    const titles = o.titles !== false;
    // 長さは、いるときにだけ測る。own … あらすじや「了」を入れない、本文だけの長さ
    let own = null;
    const body = () => own || (own = o.size || measure(tidy(p.chapters || [], o), { titles, breaks: o.breaks, ruby: o.ruby }));
    const VAL = {
      title: () => title, pen: () => pen, genko: () => `400字詰め原稿用紙換算　${body().pages(20, 20)}枚`,
      pages: () => `${body().pages(f.chars, f.lines)}ページ`, chars: () => `${body().chars.toLocaleString('ja-JP')}字`,
    };
    const top = (z.top || []).map((items) => {
      const plain = items.every((k) => k === 'title' || k === 'pen' || k === 'syn'); // 題・名前・あらすじだけのページには、見出しを付けない
      const out = [];
      items.forEach((k, i) => {
        if (k === 'syn') {
          if (out.length && items[i - 1] !== 'title') out.push('');
          if (!plain) out.push('あらすじ');
          if (syn) out.push(...syn.split('\n'));
          if (note && z.aiAt === 'syn') out.push('', note);
          return;
        }
        const v = VAL[k] ? VAL[k]() : String((o.fill || {})[k] || '').trim();
        if (plain) { if (v) out.push(v); } else out.push(`${LABEL[k] || k}　${v}`);
      });
      return out;
    });
    if (note && z.aiAt === 'top' && top.length) top[0].push('', note);
    return { title, pen, top, lead: !top.length, chapters, titles, breaks: !!o.breaks, num: z.num || 'body', form: f };
  }
  /** 別のファイルや、応募フォームに入れるあらすじ */
  function synopsisText(z, p, o) {
    o = o || {};
    const note = z.aiAt === 'syn' ? String(o.aiNote || '').trim() : '';
    return [synopsis(o.syn != null ? o.syn : p.synopsis), note].filter(Boolean).join('\n\n');
  }

  // ───── ファイルにする ─────
  /** 1行を、テキストの書き方にする。ruby … paren（ ）で書く | none 外す | aozora 青空文庫の形（｜親文字《ルビ》・［＃「文字」に傍点］） */
  function plainLine(ln, ruby) {
    return NS.Text.tokenizeRuby(ln).map((t) => {
      if (t.type === 'ruby') return ruby === 'aozora' ? `｜${t.base}《${t.reading}》` : ruby === 'none' ? t.base : `${t.base}（${t.reading}）`;
      if (t.type === 'em') return ruby === 'aozora' ? `${t.text}［＃「${t.text}」に傍点］` : t.text;
      return ruby === 'aozora' ? t.text.replace(/《/g, '※［＃始め二重山括弧、1-1-52］').replace(/》/g, '※［＃終わり二重山括弧、1-1-53］') : t.text;
    }).join('');
  }
  /** テキスト（.txt）。ms … manuscript の戻り値 */
  function toText(ms, ruby) {
    const line = (s) => linesOf(s).map((ln) => plainLine(ln, ruby)).join('\n');
    const parts = ms.top.map((page) => page.map(line).join('\n'));
    if (ms.lead) parts.push([ms.title, ms.pen].filter(Boolean).map(line).join('\n'));
    const many = ms.chapters.length > 1;
    const body = ms.chapters.map((c) => (ms.titles && c.title && (many || c.title !== '本文') ? line(c.title) + '\n\n' : '') + line(c.body)).join('\n\n\n');
    parts.push(body);
    return parts.join('\n\n\n') + '\n';
  }
  const pageOpts = (ms, ruby) => ({ chars: ms.form.chars, lines: ms.form.lines, ruby: ruby === 'paren' ? 'paren' : 'drop' });
  const bodyOpts = (ms, ruby) => Object.assign({ title: ms.lead ? ms.title : '', author: ms.lead ? ms.pen : '', chapterTitles: ms.titles, pageBreak: ms.breaks }, pageOpts(ms, ruby));
  const frontPages = (ms, ruby) => [].concat(...ms.top.map((page) => NS.Genko.layout([{ title: '', body: page.join('\n') }], Object.assign({ chapterTitles: false }, pageOpts(ms, ruby))).pages)).map((lines) => ({ lines, front: true }));
  function numbered(ms, pages) {
    let n = 0;
    pages.forEach((x) => { x.no = x.front && ms.num !== 'all' ? '' : String(++n); });
    return pages;
  }
  /** 印刷・PDF のページ。[{ lines（js/genko.js の layout の1ページ）, no（ページ番号。付けないときは ''）}] */
  function toPages(ms, ruby) {
    return numbered(ms, frontPages(ms, ruby).concat(NS.Genko.layout(ms.chapters, bodyOpts(ms, ruby)).pages.map((lines) => ({ lines }))));
  }
  /** はじめの n ページ（見本）と、全部のページ数。{ pages, total }　全部は組まずに数えるだけなので、長い作品でも速い */
  function look(ms, ruby, n) {
    const front = frontPages(ms, ruby);
    let left = n * (ms.form.chars + 2) * ms.form.lines * 4; // 見本に入りきる長さ（ルビの記号の分も、多めに）
    const some = [];
    for (const c of ms.chapters) {
      if (left <= 0) break;
      some.push({ title: c.title, body: c.body.slice(0, left) });
      left -= c.body.length + 1;
    }
    if (some.length === 1 && ms.chapters.length > 1) some.push({ title: '', body: '' }); // 話がいくつもある作品の組み方のままにする
    const o = bodyOpts(ms, ruby);
    const body = NS.Genko.layout(some, o).pages.map((lines) => ({ lines }));
    return { pages: numbered(ms, front.concat(body).slice(0, n)), total: front.length + NS.Genko.counter(ms.chapters, o)(o.chars, o.lines) };
  }
  /** ファイルの名前（終わりの .docx などは付けない）。what … 'syn' のときは、あらすじのファイル */
  function fileName(z, p, o, what) {
    const title = String(p.title || '無題').trim();
    const pen = String((o && o.pen != null ? o.pen : p.author) || '').trim();
    const t = what === 'syn' ? z.synFile || '{title}_あらすじ' : z.file || '{title}';
    return t.replace('{title}', () => title).replace('_{pen}', () => (pen ? '_' + pen : '')).replace('{pen}', () => pen);
  }
  /** 端末に入れるときの名前：使えない字は _ にし、長すぎるときは題を短くする（うしろに付ける「_応募」などの決まりの字は、切らない） */
  function safeName(z, p, o, what) {
    const safe = (s) => Array.from(String(s || '').trim().replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_'));
    const pen = safe(o && o.pen != null ? o.pen : p.author).slice(0, 20).join('');
    const rest = Array.from(fileName(z, { title: '題' }, { pen }, what)).length - 1;
    return fileName(z, { title: safe(p.title || '無題').slice(0, Math.max(10, 60 - rest)).join('') }, { pen }, what);
  }
  /**
   * そのファイルでの、ルビの書き方。choice … auto おまかせ | paren（ ）で書く | none 外す　kind … docx | txt | pdf | print
   * 戻り値：word（Word のルビ）| paren | none | aozora（青空文庫の形。テキストだけ）
   */
  function rubyOf(z, choice, kind) {
    if (choice === 'none') return 'none';
    if (z.ruby === 'aozora' && kind === 'txt' && choice !== 'paren') return 'aozora';
    return kind === 'docx' && !z.ruby && choice !== 'paren' ? 'word' : 'paren';
  }

  NS.Prizes = {
    CHECKED, GENRES, SITES, NOT_OPEN, UNIT, LABEL, AI_AT, get LIST() { return all(); }, byId,
    state, sorted, dateText, formOf, measure, fit, lenText, synText, synFit, synopsis, blanks,
    needsIndent, isLoose, tidy, manuscript, synopsisText, plainLine, toText, toPages, look, fileName, safeName, rubyOf,
  };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
