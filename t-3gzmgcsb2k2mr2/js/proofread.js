if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 添削エンジン（ルールベース）
 * 誤字・慣用句の誤用・重言・ら抜き/い抜き・記号の作法・読みやすさ・表記ゆれ などを検出する。
 * すべてブラウザ内で完結し、外部に本文を送らない。
 */
(function (NS) {
  'use strict';
  const T = NS.Text;
  const FILLER = T.FILLER;

  const RULES = [
    { id: 'typo', name: '誤字・誤変換', category: '誤字', severity: 'error', default: true, fix: true,
      desc: '「完壁」「絶対絶命」などのよくある誤字、「、、」「をを」のような重複を検出します。' },
    { id: 'misuse', name: '慣用句の誤用', category: '語法', severity: 'warning', default: true, fix: true,
      desc: '「的を得る」「汚名挽回」など、誤用とされやすい慣用表現を検出します。' },
    { id: 'redundant', name: '重複表現（重言）', category: '語法', severity: 'warning', default: true, fix: true,
      desc: '「頭痛が痛い」「違和感を感じる」など、意味が重なる表現を検出します。' },
    { id: 'ranuki', name: 'ら抜き言葉', category: '語法', severity: 'warning', default: true, fix: true,
      desc: '「見れる」「来れる」などを検出します。台詞で意図的に使う場合は無視してください。' },
    { id: 'saire', name: 'さ入れ言葉', category: '語法', severity: 'warning', default: true, fix: true,
      desc: '「読まさせていただく」「行かさせる」など、五段活用の動詞に余分な「さ」が入った形を検出します（文化庁「国語に関する世論調査」で取り上げられる言葉の乱れ）。' },
    { id: 'retasu', name: 'れ足す言葉', category: '語法', severity: 'warning', default: true, fix: true,
      desc: '「行けれる」「書けれる」など、可能の形に余分な「れ」が足された形を検出します。' },
    { id: 'keigo2', name: '二重敬語', category: '語法', severity: 'info', default: true, fix: true,
      desc: '「おっしゃられる」「ご覧になられる」など、同じ種類の敬語を重ねた形を検出します（文化庁『敬語の指針』。「お召し上がりになる」「お伺いする」など習慣として定着したものは対象外）。台詞で人物の話し方として使うときは無視してください。' },
    { id: 'inuki', name: 'い抜き言葉（地の文）', category: '語法', severity: 'info', default: true, fix: true,
      desc: '地の文の「してる」「見てた」などを検出します（会話文は対象外）。' },
    { id: 'style-mix', name: '敬体・常体の混在（地の文）', category: '語法', severity: 'info', default: true,
      desc: '地の文の文末が「です・ます」（敬体）と「だ・である・〜た」（常体）で混ざっているとき、少ない方の文体の文を示します（会話文・（）の中は対象外。JTF日本語標準スタイルガイド「本文の文体は敬体か常体のどちらかで統一し、混在させない」）。手紙や語り手のつぶやきなど、わざと変えている所は無視してください。' },
    { id: 'brackets', name: '括弧の対応', category: '記号', severity: 'error', default: true,
      desc: '閉じ忘れ・開き忘れ・種類の食い違った括弧を検出します。' },
    { id: 'bracket-nest', name: '括弧の中の括弧', category: '記号', severity: 'info', default: true, fix: true,
      desc: '「」の中でさらに「」を使っている所を検出し、内側を『』にするよう提案します（会話の中の引用など）。' },
    { id: 'bracket-period', name: '閉じ括弧前の句点', category: '記号', severity: 'warning', default: true, fix: true,
      desc: '「〜。」のように閉じ括弧の直前にある句点を検出します（小説では省くのが一般的）。' },
    { id: 'period', name: '句点の付け忘れ', category: '記号', severity: 'warning', default: true, fix: true,
      desc: 'かぎかっこの外の文が、「。」を付けないまま行の終わりに来ている所を見つけます。「！」「？」「……」「――」で終わる行、見出し、場面の区切り、歌や詩、いま書いている行は見ません。' },
    { id: 'ellipsis', name: '三点リーダーの作法', category: '記号', severity: 'warning', default: true, fix: true,
      desc: '「…」の単独使用や「・・・」「...」を「……」に揃えます。' },
    { id: 'dash', name: 'ダッシュの作法', category: '記号', severity: 'warning', default: true, fix: true,
      desc: '「―」の単独使用や欧文ダッシュを「――」に揃えます。' },
    { id: 'exclamation-space', name: '！？の後の全角スペース', category: '記号', severity: 'info', default: true, fix: true,
      desc: '文中の「！」「？」の後に全角スペースを入れる作法をチェックします。' },
    { id: 'halfwidth', name: '半角文字の混在', category: '記号', severity: 'warning', default: true, fix: true,
      desc: '半角カナ、和文中の半角「!?」や半角スペースを検出します。' },
    { id: 'indent', name: '段落の字下げ', category: '体裁', severity: 'info', default: true, fix: true,
      desc: '段落頭の全角スペースの有無を、作品全体の書き方に合わせてチェックします。' },
    { id: 'sentence-length', name: '長すぎる文', category: '読みやすさ', severity: 'info', default: true,
      desc: '設定した文字数を超える一文を検出します。' },
    { id: 'commas', name: '読点の多い文', category: '読みやすさ', severity: 'info', default: true,
      desc: '一文の中の読点（、）が多すぎる箇所を検出します。' },
    { id: 'comma-spot', name: '読点があると読みやすい所', category: '読みやすさ', severity: 'info', default: true, fix: true,
      desc: '読み違えそうな所と、長くて切れ目が分かりにくい所に、読点のおすすめを出します（足す提案だけで、打った読点を誤りとは言いません）。' },
    { id: 'ending-repeat', name: '同じ文末の連続', category: '読みやすさ', severity: 'info', default: true,
      desc: '「〜た。〜た。〜た。」のように同じ文末が続く箇所を検出します。' },
    { id: 'conj-repeat', name: '接続詞の連続', category: '読みやすさ', severity: 'info', default: true,
      desc: '近い位置で同じ接続詞（しかし、そして…）が繰り返される箇所を検出します。' },
    { id: 'no-chain', name: '「の」の連続', category: '読みやすさ', severity: 'info', default: true,
      desc: '「私の父の友人の家」のように「の」が続く箇所を検出します。' },
    { id: 'word-repeat', name: '同じ語の近い繰り返し', category: '読みやすさ', severity: 'info', default: true,
      desc: '地の文で、同じ言葉（漢字2字以上・カタカナ3字以上）が同じ文や隣の文ですぐに繰り返される箇所を検出します。人物名など設定資料の名前は除きます。' },
    { id: 'hyouki', name: '表記ゆれ', category: '表記', severity: 'info', default: true, fix: true,
      desc: '「出来る／できる」「子供／子ども」など、作品内で表記が揺れている語を検出します。' },
    { id: 'hiraku', name: '補助動詞・形式名詞をひらく', category: '表記', severity: 'info', default: false, fix: true,
      desc: '「〜して下さい」「〜て見る」「〜て行く」「する事」「出来る」「その時」「〜の様に」などを、小説や出版でよく使われるひらがなの書き方（ください・てみる・ていく・こと・できる・とき・ように）にする提案をします。オンにすると、これらの語は「表記ゆれ」では数えません。' },
    { id: 'style-rule', name: '表記統一ルール', category: '表記', severity: 'warning', default: true, fix: true,
      desc: '設定資料の「表記統一ルール」に登録した置き換えをチェックします。' },
    { id: 'ruby', name: 'ルビの確認', category: '表記', severity: 'info', default: true, fix: true,
      desc: '空のルビ、普段と違う読み（当て字）、同じ語のルビの揺れを確認します。アイデア帳に「読み方」として登録した読み（例：足《アルファ》）は指摘しません。' },
    { id: 'numbers', name: '算用数字（縦書き向け）', category: '表記', severity: 'info', default: false, fix: true,
      desc: '縦書き原稿向けに、算用数字を漢数字にする提案をします。' },
  ];
  const RULE_MAP = {};
  RULES.forEach((r) => { RULE_MAP[r.id] = r; });

  // [正規表現, 置換（$1 可、null なら提案なし）, メッセージ]
  const TYPO_DICT = [
    ['完壁', '完璧', '「璧（たま）」です'],
    ['絶対絶命', '絶体絶命', ''],
    ['危機一発', '危機一髪', ''],
    ['五里夢中', '五里霧中', ''],
    ['意味深重', '意味深長', ''],
    ['異句同音', '異口同音', ''],
    ['短刀直入', '単刀直入', ''],
    ['自我自賛', '自画自賛', ''],
    ['無我無中', '無我夢中', ''],
    ['責任転化', '責任転嫁', ''],
    ['興味深々', '興味津々', ''],
    ['一同に会', '一堂に会', ''],
    ['厚顔無知', '厚顔無恥', ''],
    ['温古知新', '温故知新', ''],
    ['有頂点', '有頂天', ''],
    ['既製事実', '既成事実', ''],
    ['専問', '専門', ''],
    ['講議', '講義', ''],
    ['感違い', '勘違い', ''],
    ['異和感', '違和感', ''],
    ['除々に', '徐々に', ''],
    ['晴天の霹靂', '青天の霹靂', ''],
    ['ご多聞に漏れず', 'ご多分に漏れず', ''],
    ['極め付け', '極め付き', ''],
    ['新規巻き直し', '新規蒔き直し', ''],
    ['、{2,}', '、', '読点が重なっています'],
    ['。{2,}(?![」』])', '。', '句点が重なっています'],
    ['(?<![ァ-ヴー])をを', 'を', '助詞が重なっています'],
    ['(?<![ァ-ヴー])がが(?!が)', 'が', '助詞が重なっています'],
    ['(?!日に日に|度に度に)([一-龠々]{1,4}[はがをにでと])\\1', '$1', '同じ語が重なっています'],
  ];

  const MISUSE_DICT = [
    ['汚名挽回', '汚名返上', '「汚名返上」または「名誉挽回」が本来の形です'],
    ['的を得', '的を射', ''],
    ['足元をすくわれ', '足をすくわれ', ''],
    ['足もとをすくわれ', '足をすくわれ', ''],
    ['押しも押されぬ', '押しも押されもせぬ', ''],
    ['取り付く暇', '取り付く島', ''],
    ['取りつく暇', '取りつく島', ''],
    ['二の舞を踏', '二の舞を演じ', '「二の舞を演じる」「二の足を踏む」が本来の形です'],
    ['怒り心頭に達', '怒り心頭に発', ''],
    ['舌の先の乾かぬ', '舌の根の乾かぬ', ''],
    ['愛想を振りま', '愛嬌を振りま', ''],
    ['寸暇を惜しまず', '寸暇を惜しんで', ''],
    ['明るみになっ', '明るみに出', '「明るみに出る」「明らかになる」が本来の形です'],
    ['存亡の危機', '存亡の機', ''],
    ['頭をかしげ', '首をかしげ', ''],
    ['雪辱を晴ら', '雪辱を果た', '「雪辱を果たす」「屈辱を晴らす」が本来の形です'],
    ['照準を当て', '照準を合わせ', ''],
    ['熱にうなされ', '熱に浮かされ', ''],
    ['上や下への大騒ぎ', '上を下への大騒ぎ', ''],
    ['濡れ手に粟', '濡れ手で粟', ''],
    ['口先三寸', '舌先三寸', ''],
    ['眉をしかめ', '眉をひそめ', '「眉をひそめる」「顔をしかめる」が本来の形です'],
    ['間が持てな', '間が持たな', ''],
    ['腹が煮えくり返', 'はらわたが煮えくり返', ''],
    ['物議を醸し出', '物議を醸', ''],
    ['笑顔がこぼれ', '笑みがこぼれ', ''],
    ['火蓋を切って落と', '火蓋を切', '「火蓋を切る」「幕を切って落とす」が本来の形です'],
    ['火蓋が切って落とされ', '火蓋が切られ', '「火蓋が切られる」「幕が切って落とされる」が本来の形です'],
    ['采配を振るっ', null, '「采配を振る」が本来の形とされます'],
    ['声を荒げ', '声を荒らげ', '「荒らげる（あららげる）」が本来の形です'],
    ['公算が強い', '公算が大きい', ''],
    ['論戦を張', '論陣を張', ''],
  ];

  const REDUNDANT_DICT = [
    ['頭痛が痛', '頭が痛', ''],
    ['馬から落馬', '落馬', ''],
    ['違和感を感じ', '違和感を覚え', ''],
    ['(?:一番|いちばん)最初', '最初', ''],
    ['(?:一番|いちばん)最後', '最後', ''],
    ['(?:後で|あとで)後悔', '後悔', ''],
    ['返事を返', '返事をす', ''],
    ['被害を(?:被|こうむ)', '被害を受け', ''],
    ['炎天下の下', '炎天下', ''],
    ['まず最初に', 'まず', ''],
    ['過半数を超え', '過半数を占め', ''],
    ['犯罪を犯', '罪を犯', ''],
    ['今の現状', '現状', ''],
    ['元旦の朝', '元旦', '「元旦」は元日の朝のことです'],
    ['必ず必要', '必要', ''],
    ['余分な贅肉', '贅肉', ''],
    ['製造メーカー', 'メーカー', ''],
    ['最後の切り札', '切り札', ''],
    ['古来から', '古来', ''],
    ['従来から', '従来', ''],
    ['挙式を挙げ', '式を挙げ', ''],
    ['思いがけないハプニング', 'ハプニング', ''],
    ['(?:あらかじめ|予め)予(約|定)', '予$1', ''],
    ['食事を食べ', '食事をと', ''],
    ['一応念のため', '念のため', ''],
    ['尽力を尽く', '尽力し', ''],
    ['学校に登校', '登校', ''],
    ['家に帰宅', '帰宅', ''],
    ['車に乗車', '乗車', ''],
    ['席に着席', '着席', ''],
    ['後ろ(?:に|へ)後退', '後退', ''],
    ['前(?:に|へ)前進', '前進', ''],
    ['まだ未(定|熟|完|知|解決)', '未$1', ''],
    ['すべてを網羅', '網羅', ''],
    ['過信しすぎ', '過信し', ''],
    ['約[0-9０-９一二三四五六七八九十百千万]+[^\\s、。」]{0,3}?(?:ほど|程|くらい|ぐらい)', null, '「約」と「ほど／くらい」が重なっています'],
    ['もう一度再', null, '「もう一度」と「再」が重なっています'],
    ['新年明けまして', '明けまして', ''],
    ['お体(?:を)?ご自愛', 'ご自愛', '「ご自愛」に体をいたわる意味が含まれます'],
  ];

  function compileDict(dict) {
    return dict.map(([src, rep, msg]) => ({ re: new RegExp(src, 'g'), rep, msg }));
  }
  const TYPO = compileDict(TYPO_DICT);
  const MISUSE = compileDict(MISUSE_DICT);
  const REDUNDANT = compileDict(REDUNDANT_DICT);

  // ら抜き言葉：一段動詞・カ変の語幹
  const RANUKI_STEMS = [
    '見', '来', '着', '寝', '出',
    '食べ', '起き', '考え', '決め', '覚え', '信じ', '感じ', '投げ', '逃げ', '止め', '辞め', '借り', '生き',
    '降り', '落ち', '浴び', '答え', '教え', '変え', '調べ', '比べ', '集め', '始め', '受け', '続け', '助け',
    '避け', '開け', '付け', '着替え', '耐え', '超え', '越え', '燃え', '見せ', '任せ', '乗せ', '伸び', '用い',
    '認め', '求め', '眺め', '勤め', '努め', '諦め', '確かめ', '閉じ', '演じ', '応じ', '過ぎ', '見つけ',
    '片付け', '出かけ', '出掛け',
  ];
  const RE_RANUKI = new RegExp(
    '(' + RANUKI_STEMS.slice().sort((a, b) => b.length - a.length).join('|') + ')れ(?=(?:る|ない|なく|なかっ|ます|ません|まし|た|て|そう|ず))',
    'g'
  );
  // ひらがな表記（誤検出を避けるため活用形を絞る）
  const RE_RANUKI_KANA = /(こ|(?<![まするさ])み|たべ|おき)れ(?=(?:る|ない|なく|なかっ|ます|ません|まし))/g;

  // さ入れ言葉の対象にする五段動詞の未然形（「〜さす」の形の動詞は、もとから「〜させる」が正しいので入れない）
  const SAIRE_STEMS = ['書か', '読ま', '行か', '休ま', '帰ら', '言わ', '歌わ', '使わ', '待た', '遊ば', '呼ば', '飲ま', '頼ま', '選ば', '送ら', '作ら', '取ら', '走ら', '座ら', '終わら', '手伝わ', '払わ', '会わ', '歩か', '聞か', '働か', '急が', '泳が', '持た', '立た', '勝た', '打た', '踊ら', '黙ら', '頑張ら', '帰ら', '笑わ', '習わ', '思わ', '願わ', '飾ら', '切ら', '売ら', '貼ら', '守ら', '祈ら', '語ら', '触ら', '登ら', '渡ら', '乗ら', '眠ら', '泣か', '書かか'].filter((v, i, a) => a.indexOf(v) === i && v !== '書かか');
  const RE_SAIRE = new RegExp('(' + SAIRE_STEMS.sort((a, b) => b.length - a.length).join('|') + ')させ(?=(?:て|る|ら|ない|なか|ま|た|よ|ず))', 'g');
  // れ足す言葉の対象にする五段動詞の可能形
  const RETASU_STEMS = ['行け', '書け', '読め', '飲め', '帰れ', '言え', '会え', '使え', '歩け', '聞け', '働け', '待て', '持て', '泳げ', '遊べ', '呼べ', '選べ', '休め', '走れ', '作れ', '取れ', '送れ', '歌え', '買え', '話せ', '出せ', '飛べ', '登れ', '乗れ', '眠れ', '笑え', '思え', '戦え', '守れ', '勝て', '泣け', '描け', '貸せ', '探せ', '動け', '住め'];
  const RE_RETASU = new RegExp('(' + RETASU_STEMS.join('|') + ')れ(?=(?:る|ない|なく|なかっ|ます|ません|まし|た|て|ば|そう))', 'g');
  // 二重敬語：尊敬語（おっしゃる・いらっしゃる・なさる・召し上がる・お〜になる・ご〜になる）に「れる」を重ねた形
  const RE_KEIGO2 = /(おっしゃ|いらっしゃ|なさ|召し上が|お(?:越し|帰り|見え|読み|書き|待ち|聞き|使い|出かけ|休み|呼び|歩き|話し|求め|考え|喜び)にな|ご(?:覧|利用|理解|確認|説明|検討|出席|参加|到着|来場|心配|存知)にな)られ(る|た|て|ます|ました|ません|ない|なかった)/g;
  function keigoFix(base, suf) {
    const special = /^(おっしゃ|いらっしゃ|なさ)$/.test(base); // 「〜います」になる動詞
    const map = { る: 'る', た: 'った', て: 'って', ます: special ? 'います' : 'ります', ました: special ? 'いました' : 'りました', ません: special ? 'いません' : 'りません', ない: 'らない', なかった: 'らなかった' };
    return base + (map[suf] || 'る');
  }
  // 謙譲語どうしの重なり（直し方は文によるので、知らせるだけ）
  const KEIGO2_HUMBLE = [
    { re: /拝見させていただ/g, msg: '「拝見」はすでに謙譲語です。「拝見します」「拝見いたします」でじゅうぶんです' },
    { re: /拝読させていただ/g, msg: '「拝読」はすでに謙譲語です。「拝読します」でじゅうぶんです' },
    { re: /お伺いさせていただ/g, msg: '「伺う」はすでに謙譲語です。「伺います」でじゅうぶんです' },
    { re: /ご拝読/g, rep: '拝読', msg: '「拝読」は謙譲語なので「ご」を付けると尊敬と謙譲が混ざります' },
  ];
  const RE_INUKI = /((?:[しっいきちびみりえけげせぜてべめれじ]|見|着|寝|出|来|居)(て)|[んい](で))(る|た(?!ま)|ます|ません|まし|ない|なかっ|なく)/g;

  // 表記ゆれグループ（先頭が推奨表記。同数のときは先頭に寄せる）
  const HYOUKI_GROUPS = [
    ['できる', [['でき', '(?<![ぁ-んァ-ヶ一-龠])でき(?=[るたなまずれ])|(?<=[がはもをに])でき(?=[るたなまずれ])'], ['出来', '出来(?=[るたなまずれ])']]],
    ['こと', [['こと', '(?<=[ぁ-ん])こと(?=[がをはにもだでな。、])'], ['事', '(?<=[ぁ-ん])事(?=[がをはにもだでな。、])']]],
    ['とき', [['とき', '(?<=[のたるい])とき(?=[、にはのも])'], ['時', '(?<=[のたるい])時(?=[、にはのも])']]],
    ['ため', [['ため', '(?<=[のるたい])ため(?=[にのだ、])'], ['為', '(?<=[のるたい])為(?=[にのだ、])']]],
    ['ように', [['よう', '(?<=[のるたいな])よう(?=[にな])'], ['様', '(?<=[のるたいな])様(?=[にな])']]],
    ['すべて', [['すべて', 'すべて'], ['全て', '全て']]],
    ['ほとんど', [['ほとんど', 'ほとんど'], ['殆ど', '殆ど']]],
    ['たくさん', [['たくさん', 'たくさん'], ['沢山', '沢山']]],
    ['いっしょ', [['一緒', '一緒'], ['いっしょ', 'いっしょ']]],
    ['きれい', [['きれい', 'きれい'], ['綺麗', '綺麗'], ['奇麗', '奇麗']]],
    ['わかる', [['わか', 'わか(?=[るりらっ])'], ['分か', '分か(?=[るりらっ])'], ['解', '解(?=[るりらっ])'], ['判', '判(?=[るりらっ])']]],
    ['ください', [['くださ', 'くださ(?=[いる])'], ['下さ', '下さ(?=[いる])']]],
    ['いただく', [['いただ', 'いただ(?=[くきけかい])'], ['頂', '頂(?=[くきけかい])']]],
    ['〜ている', [['い', '(?<=[てで])い(?=[るたなまれ])'], ['居', '(?<=[てで])居(?=[るたなまれ])']]],
    ['〜てみる', [['み', '(?<=て)み(?=[るたよまな])'], ['見', '(?<=て)見(?=[るたよまな])']]],
    ['〜ていく', [['い', '(?<=て)い(?=[くかきけこっ])'], ['行', '(?<=て)行(?=[くかきけこっ])']]],
    ['〜てくる', [['くる', '(?<=て)くる'], ['来る', '(?<=て)来る']]],
    ['〜てしまう', [['しま', '(?<=[てで])しま(?=[うっいわえお])'], ['仕舞', '(?<=[てで])仕舞(?=[うっいわえお])']]],
    ['〜ておく', [['お', '(?<=[てで])お(?=[くきかけこい])'], ['置', '(?<=[てで])置(?=[くきかけこい])']]],
    ['〜てほしい', [['ほし', '(?<=[てで])ほし(?=[いくかけ])'], ['欲し', '(?<=[てで])欲し(?=[いくかけ])']]],
    ['子ども', [['子ども', '子ども'], ['子供', '子供']]],
    ['なぜ', [['なぜ', 'なぜ'], ['何故', '何故']]],
    ['どこ', [['どこ', 'どこ'], ['何処', '何処']]],
    ['だれ', [['誰', '誰'], ['だれ', '(?<!な)だれ(?![るた])']]],
    ['ひとり', [['一人', '一人(?![称前っ])'], ['ひとり', 'ひとり(?!でに)']]],
    ['ふたり', [['二人', '二人'], ['ふたり', 'ふたり']]],
    ['ひとつ', [['一つ', '一つ'], ['ひとつ', 'ひとつ']]],
    ['気づく', [['気づ', '気づ'], ['気付', '気付']]],
    ['いったん', [['いったん', 'いったん'], ['一旦', '一旦']]],
    ['さまざま', [['さまざま', 'さまざま'], ['様々', '様々']]],
    ['いろいろ', [['いろいろ', 'いろいろ'], ['色々', '色々']]],
    ['おとなしい', [['おとなし', 'おとなし'], ['大人し', '大人し']]],
    ['すばらしい', [['素晴らし', '素晴らし'], ['すばらし', 'すばらし']]],
    ['ころ', [['頃', '(?<=[のた])頃'], ['ころ', '(?<=[のた])ころ']]],
    ['はず', [['はず', '(?<=[るたいの])はず'], ['筈', '(?<=[るたいの])筈']]],
    ['うなずく', [['頷', '頷'], ['うなず', 'うなず']]],
    ['つぶやく', [['呟', '呟'], ['つぶや', 'つぶや']]],
    ['ほほえむ', [['微笑', '微笑(?=[まみむめん])'], ['ほほえ', 'ほほえ(?=[まみむめん])']]],
    ['ため息', [['ため息', 'ため息'], ['溜息', '溜息'], ['溜め息', '溜め息']]],
    ['まぶしい', [['眩し', '眩し'], ['まぶし', 'まぶし']]],
    ['さらに', [['さらに', 'さらに'], ['更に', '更に']]],
    ['すでに', [['すでに', 'すでに'], ['既に', '既に']]],
    ['振り返る', [['振り返', '振り返'], ['振りかえ', '振りかえ'], ['ふりかえ', 'ふりかえ'], ['振返', '振返']]],
    ['ありがとう', [['ありがとう', 'ありがとう'], ['有難う', '有難う'], ['有り難う', '有り難う']]],
    ['眼鏡', [['眼鏡', '眼鏡'], ['メガネ', 'メガネ'], ['めがね', 'めがね']]],
    ['かもしれない', [['かもしれ', 'かもしれ'], ['かも知れ', 'かも知れ']]],
    ['ちょうど', [['ちょうど', 'ちょうど'], ['丁度', '丁度']]],
    ['もちろん', [['もちろん', 'もちろん'], ['勿論', '勿論']]],
    ['たとえ', [['たとえ', 'たとえ(?!る|て|た|ら|れ)'], ['例え', '例え(?!る|て|た|ら|れ)']]],
    ['すぐ', [['すぐ', 'すぐ(?![れるさ])'], ['直ぐ', '直ぐ']]],
    ['少し', [['少し', '少し'], ['すこし', 'すこし']]],
    ['本当', [['本当', '本当'], ['ほんとう', 'ほんとう']]],
  ].map(([label, variants]) => ({
    label,
    variants: variants.map(([form, src]) => ({ form, re: new RegExp(src, 'g') })),
  }));

  // ひらがなにひらくことが多い語（補助動詞・形式名詞など）。表記ゆれのグループの見出しで指定する
  const HIRAKU = new Set(['できる', 'こと', 'とき', 'ため', 'ように', 'ください', 'いただく', '〜ている', '〜てみる', '〜ていく', '〜てくる', '〜てしまう', '〜ておく', '〜てほしい', 'はず', 'ほとんど', 'かもしれない']);
  const isKana = (s) => /^[ぁ-ゖー]+$/.test(s);

  const CONJUNCTIONS = ['しかし', 'だが', 'そして', 'それから', 'けれど', 'けれども', 'でも', 'ところが', 'また', 'さらに',
    'つまり', 'だから', 'なので', 'ただ', 'すると', 'それでも', 'とはいえ', 'そのため', 'ところで', 'やがて'];

  function eachMatch(re, text, fn) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      fn(m);
    }
  }

  function expand(rep, m) {
    if (rep == null) return null;
    return rep.replace(/\$(\d)/g, (_, n) => m[+n] || '');
  }

  function isJa(c) {
    return !!c && /[぀-ヿ一-鿿㐀-䶿\uFF61-\uFF9F々〆ー。、「」『』…―]/.test(c);
  }

  /**
   * 本文を添削する。
   * @param {string} text
   * @param {object} opts { rules:{id:bool}, maxSentenceLength, maxCommas, endingRepeat,
   *                       styleRules:[{from,to}], corpus:[string] (表記ゆれ集計用の作品全文), ignore:Set }
   */
  function proofread(text, opts) {
    opts = opts || {};
    // 作品の言葉が日本語でないときは、日本語だけのルール（ら抜き・敬体常体など）を止める（かっこの対応だけ残す）
    const off = (opts.lang && opts.lang !== 'ja' && NS.WorkLang && NS.WorkLang.rulesOff) ? NS.WorkLang.rulesOff(opts.lang) : null;
    const enabled = (id) => (off && off[id] ? false
      : (opts.rules && Object.prototype.hasOwnProperty.call(opts.rules, id) ? !!opts.rules[id] : RULE_MAP[id].default));
    const a = T.analyze(text || '');
    const m = a.masked;
    const issues = [];

    const add = (ruleId, start, end, message, suggestion, extra) => {
      const r = RULE_MAP[ruleId];
      issues.push(Object.assign({
        ruleId,
        rule: r.name,
        category: r.category,
        severity: r.severity,
        start,
        end,
        text: text.slice(start, end),
        message,
        suggestion: suggestion == null ? null : suggestion,
        fixable: suggestion != null && !!r.fix,
        source: 'proofread',
      }, extra || {}));
    };

    const dict = (ruleId, list, label) => {
      if (!enabled(ruleId)) return;
      list.forEach(({ re, rep, msg }) => {
        eachMatch(re, m, (mm) => {
          const sug = expand(rep, mm);
          const message = sug
            ? `${label}：「${mm[0]}」→「${sug}」${msg ? '。' + msg : ''}`
            : `${label}：「${mm[0]}」${msg ? '。' + msg : ''}`;
          add(ruleId, mm.index, mm.index + mm[0].length, message, sug);
        });
      });
    };
    dict('typo', TYPO, '誤字の可能性');
    dict('misuse', MISUSE, '慣用句の誤用');
    dict('redundant', REDUNDANT, '重複表現');

    if (enabled('ranuki')) {
      [RE_RANUKI, RE_RANUKI_KANA].forEach((re) => {
        eachMatch(re, m, (mm) => {
          const stem = mm[1];
          add('ranuki', mm.index, mm.index + mm[0].length, `ら抜き言葉：「${stem}れ」→「${stem}られ」`, stem + 'られ');
        });
      });
    }

    // さ入れ言葉：五段動詞の未然形＋「させ」（正しくは「せ」）。よく使う動詞だけを見る（「話させる」「動かさせる」などの正しい形は拾わない）
    if (enabled('saire')) {
      eachMatch(RE_SAIRE, m, (mm) => {
        const stem = mm[1];
        add('saire', mm.index, mm.index + stem.length + 2, `さ入れ言葉：「${stem}させ」→「${stem}せ」`, stem + 'せ');
      });
    }
    // れ足す言葉：五段動詞の可能形＋「れる」（正しくは「行ける」「書ける」）
    if (enabled('retasu')) {
      eachMatch(RE_RETASU, m, (mm) => {
        const stem = mm[1];
        add('retasu', mm.index, mm.index + stem.length + 1, `れ足す言葉：「${stem}れ」→「${stem}」`, stem);
      });
    }
    // 二重敬語（『敬語の指針』で習慣として定着したとされる「お召し上がりになる」「お伺いする」などは除く）
    if (enabled('keigo2')) {
      eachMatch(RE_KEIGO2, m, (mm) => {
        const fix = keigoFix(mm[1], mm[2]);
        add('keigo2', mm.index, mm.index + mm[0].length, `二重敬語：「${mm[0]}」→「${fix}」（「${mm[1].replace(/にな$/, 'になる')}${/^(おっしゃ|いらっしゃ|なさ|召し上が)$/.test(mm[1]) ? 'る' : ''}」はすでに尊敬語です）`, fix);
      });
    }
    dict('keigo2', KEIGO2_HUMBLE, '二重敬語');

    if (enabled('inuki')) {
      eachMatch(RE_INUKI, m, (mm) => {
        if (a.inDialogue[mm.index]) return;
        const te = mm[2] || mm[3];
        const teIndex = mm.index + mm[1].length - 1;
        const before2 = m.slice(Math.max(0, teIndex - 2), teIndex + 1);
        if (before2 === 'なんで' || before2 === 'ないで') return;
        const end = mm.index + mm[0].length;
        const suffix = mm[4];
        add('inuki', teIndex, end, `い抜き言葉：「${te}${suffix}」→「${te}い${suffix}」（地の文）`, te + 'い' + suffix);
      });
    }

    if (enabled('brackets')) checkBrackets(a, add);
    if (enabled('bracket-nest')) checkNested(a, add);

    if (enabled('bracket-period')) {
      eachMatch(/。(?=[」』])/g, m, (mm) => {
        add('bracket-period', mm.index, mm.index + 1, '閉じ括弧の直前の句点は省くのが一般的です', '');
      });
    }

    if (enabled('ellipsis')) {
      eachMatch(/…+/g, m, (mm) => {
        if (mm[0].length % 2 === 1) {
          const sug = '…'.repeat(mm[0].length + 1);
          add('ellipsis', mm.index, mm.index + mm[0].length, `三点リーダーは2つ重ねて「${sug}」とするのが一般的です`, sug);
        }
      });
      eachMatch(/・{2,}|\.{3,}|．{3,}|‥+/g, m, (mm) => {
        add('ellipsis', mm.index, mm.index + mm[0].length, `「${mm[0]}」は三点リーダー「……」にするのが一般的です`, '……');
      });
    }

    if (enabled('dash')) {
      eachMatch(/[―─]+/g, m, (mm) => {
        if (mm[0].length === 1) {
          add('dash', mm.index, mm.index + 1, 'ダッシュは2つ重ねて「――」とするのが一般的です', mm[0] + mm[0]);
        }
      });
      eachMatch(/[—–]+/g, m, (mm) => {
        add('dash', mm.index, mm.index + mm[0].length, '欧文ダッシュは和文用の「――」に揃えるのが一般的です', '――');
      });
    }

    if (enabled('exclamation-space')) {
      eachMatch(/[！？!?]+/g, m, (mm) => {
        const next = m[mm.index + mm[0].length];
        if (next === undefined || next === '\n') return;
        if (/[\s　」』）)】〉》〕］”…―─]/.test(next)) return;
        add('exclamation-space', mm.index, mm.index + mm[0].length,
          '文中の「！」「？」の後には全角スペースを入れるのが一般的です', mm[0].replace(/!/g, '！').replace(/\?/g, '？') + '　');
      });
    }

    if (enabled('halfwidth')) {
      eachMatch(/[｡-ﾟ]+/g, m, (mm) => {
        add('halfwidth', mm.index, mm.index + mm[0].length, '半角カナが使われています', mm[0].normalize('NFKC'), { severity: 'error' });
      });
      eachMatch(/[!?]+/g, m, (mm) => {
        const prev = m[mm.index - 1];
        if (!isJa(prev)) return;
        const sug = mm[0].replace(/!/g, '！').replace(/\?/g, '？');
        add('halfwidth', mm.index, mm.index + mm[0].length, '和文中の半角「!?」は全角にするのが一般的です', sug);
      });
      eachMatch(/ +/g, m, (mm) => {
        const prev = m[mm.index - 1];
        const next = m[mm.index + mm[0].length];
        if (!isJa(prev) || !isJa(next)) return;
        add('halfwidth', mm.index, mm.index + mm[0].length, '和文中に半角スペースがあります', '　', { severity: 'info' });
      });
    }

    if (enabled('period')) checkPeriod(a, text || '', add, opts);
    if (enabled('indent')) checkIndent(a, add);

    if (enabled('style-mix')) checkStyleMix(a, add);

    const maxLen = opts.maxSentenceLength || 100;
    const maxCommas = opts.maxCommas || 4;
    const readable = [];
    a.sentences.forEach((s) => {
      if (s.kind === 'narration') readable.push(s);
    });
    a.dialogues.forEach((d) => {
      T.innerSentences(m, d).forEach((s) => readable.push(s));
    });
    if (enabled('sentence-length')) {
      readable.forEach((s) => {
        const len = T.visibleLength(s.text);
        if (len > maxLen) {
          add('sentence-length', s.start, s.end, `一文が${len}文字あります（目安：${maxLen}文字以内）。分けると読みやすくなります`, null);
        }
      });
    }
    if (enabled('commas')) {
      readable.forEach((s) => {
        const n = (s.text.match(/[、，]/g) || []).length;
        if (n > maxCommas) {
          add('commas', s.start, s.end, `一文に読点が${n}個あります（目安：${maxCommas}個以内）`, null);
        }
      });
    }

    // 読点を打つと読みやすい所（js/marks.js）。読み違えそうな所と、長くて切れ目が分かりにくい所だけ
    if (enabled('comma-spot') && NS.Marks) {
      const src = String(text || '');
      NS.Marks.commaSpots(src, { long: opts.commaLong || 45 }).forEach((sp) => {
        // 直せるのは、場所が決まるものだけ。ひらがなが続く所は、場所を示さずに知らせる
        const fix = sp.at == null ? null
          : src.slice(sp.from, sp.at) + '、' + src.slice(sp.at, sp.to);
        add('comma-spot', sp.from, sp.to, sp.why, fix, { kind: sp.kind });
      });
    }

    if (enabled('ending-repeat')) checkEndingRepeat(a, add, opts.endingRepeat || 3);
    if (enabled('conj-repeat')) checkConjunctions(a, add);
    if (enabled('no-chain')) {
      a.sentences.forEach((s) => {
        const pos = [];
        for (let i = s.start; i < s.end - 1; i++) {
          if (m[i] === 'の' && /[一-鿿々ァ-ヶ]/.test(m[i + 1]) && !/[こそあどもか]/.test(m[i - 1] || '')) pos.push(i);
        }
        for (let k = 0; k + 2 < pos.length; k++) {
          if (pos[k + 2] - pos[k] <= 16 && !/[、，]/.test(m.slice(pos[k], pos[k + 2]))) {
            let last = k + 2;
            while (last + 1 < pos.length && pos[last + 1] - pos[last] <= 8 && !/[、，]/.test(m.slice(pos[last], pos[last + 1]))) last++;
            const start = Math.max(s.start, pos[k] - 4);
            const end = Math.min(s.end, pos[last] + 3);
            add('no-chain', start, end, `「の」が${last - k + 1}回続いています。言い換えると読みやすくなります`, null);
            k = last;
          }
        }
      });
    }

    if (enabled('word-repeat')) checkWordRepeat(a, m, add, opts.names, opts.found);
    if (enabled('hiraku')) checkHiraku(m, add);
    if (enabled('hyouki')) checkHyouki(m, add, opts.corpus, text || '', enabled('hiraku') ? HIRAKU : null);

    if (enabled('style-rule') && Array.isArray(opts.styleRules)) {
      opts.styleRules.forEach((r) => {
        if (!r || !r.from || r.from === r.to) return;
        const re = new RegExp(T.escapeRegExp(r.from), 'g');
        eachMatch(re, m, (mm) => {
          add('style-rule', mm.index, mm.index + mm[0].length,
            r.to ? `表記統一ルール：「${r.from}」→「${r.to}」` : `表記統一ルール：「${r.from}」は使わない設定です`,
            r.to != null ? r.to : null);
        });
      });
    }

    if (enabled('ruby')) checkRuby(text, add, opts);

    if (enabled('numbers')) {
      eachMatch(/[0-9０-９]+/g, m, (mm) => {
        const prev = m[mm.index - 1] || '';
        const next = m[mm.index + mm[0].length] || '';
        if (/[A-Za-z.．,:：]/.test(prev) || /[A-Za-z.．:：%]/.test(next)) return;
        const n = T.parseJaNumber(mm[0]);
        add('numbers', mm.index, mm.index + mm[0].length, '縦書きでは漢数字が一般的です', T.toKanjiNumber(n));
      });
    }

    return finalize(issues, opts.ignore, m);
  }

  /** 「」の中の「」：内側は『』にするのが原稿の決まり（段落をまたぐ会話は見ない） */
  function checkNested(a, add) {
    const m = a.masked;
    a.paragraphs.forEach((p) => {
      const stack = [];
      for (let i = p.start; i < p.end; i++) {
        const c = m[i];
        if (c === '「') stack.push(i);
        else if (c === '」' && stack.length) {
          const open = stack.pop();
          if (stack.length) {
            add('bracket-nest', open, open + 1, '「」の中の括弧は『』にするのが一般的です', '『');
            add('bracket-nest', i, i + 1, '「」の中の括弧は『』にするのが一般的です', '』');
          }
        }
      }
    });
  }

  // 括弧の字の表（1=開き括弧・2=閉じ括弧）。1字ごとに括弧の組を全部見比べないように（長い話で重い）
  let BRACKET_CODE = null;
  function bracketCodes() {
    if (!BRACKET_CODE) {
      BRACKET_CODE = new Uint8Array(65536);
      Object.keys(T.PAIRS).forEach((k) => { BRACKET_CODE[k.charCodeAt(0)] |= 1; BRACKET_CODE[T.PAIRS[k].charCodeAt(0)] |= 2; });
    }
    return BRACKET_CODE;
  }

  function checkBrackets(a, add) {
    const m = a.masked;
    const code = bracketCodes();
    a.paragraphs.forEach((p) => {
      const stack = [];
      for (let i = p.start; i < p.end; i++) {
        const k0 = code[m.charCodeAt(i)];
        if (!k0) continue;
        const c = m[i];
        if (k0 & 1) {
          stack.push({ c, i });
        } else {
          if (stack.length && T.PAIRS[stack[stack.length - 1].c] === c) {
            stack.pop();
          } else {
            // 一つ下の階層と対応していれば、間の開き括弧が閉じられていない
            let found = -1;
            for (let k = stack.length - 1; k >= 0; k--) {
              if (T.PAIRS[stack[k].c] === c) { found = k; break; }
            }
            if (found >= 0) {
              for (let k = stack.length - 1; k > found; k--) {
                add('brackets', stack[k].i, stack[k].i + 1, `「${stack[k].c}」が閉じられていません`, null);
              }
              stack.length = found;
            } else {
              add('brackets', i, i + 1, `対応する開き括弧のない「${c}」があります`, null);
            }
          }
        }
      }
      stack.forEach((s) => {
        add('brackets', s.i, s.i + 1, `「${s.c}」が段落内で閉じられていません`, null);
      });
    });
  }

  // ---- 句点の付け忘れ ----
  // 「マルは文の終止にうつ」（文部省『くぎり符号の使ひ方〔句読法〕（案）』）。かぎかっこの外の文が、句点も、ほかの終わりの記号も無いまま、
  // 行の終わりに来ている所を見つける。見出し・場面の区切り・箇条書き・ひと言の説明（翌朝、王都の外れ …）・歌や詩・次の行へ続く行には、
  // 句点が無くてよいので、「文が終わっている」と分かる行だけを指摘して、分からない行は、だまっておく
  /** この字で終わる行は、句点が無くてもよい（！ ？ …… ――、閉じかっこ、読点、記号） */
  const RE_END_MARK = /[。．.！？!?‼⁇⁈⁉…‥・―─—–\-〜～~、，,：:；;」』）)】〉》〕］\]｝}”’"'〟♪♫♬♡♥☆★◇◆□■○●◎△▲▽▼※＊*＃#＝=＿_／\/＼|｜→←↑↓]$|ー{2,}$|[wWｗＷ]$|\p{Extended_Pictographic}\uFE0F?$/u;
  const NUM = '[0-9０-９一二三四五六七八九十百千〇零]+';
  /** 見出し・箇条書き・記録の行（中身が文の形でも、句点を付けない） */
  const RE_HEADLINE = new RegExp('^(?:第' + NUM + '(?:[話章節部幕回編篇巻場夜](?=$|[\\s　、：:「（])|(?=$|[\\s　：:「（])|の[一-龥]{1,3}$)|' + NUM + '(?:[話章節部幕回編篇巻場](?=$|[\\s　：:「])|[\\s　)）．.:：]|、(?!' + NUM + ')|$)|[（(]' + NUM + '[)）]|[①-⓿❶-➓Ⅰ-ⅿ]|(?:その|其の)' + NUM
    + '|(?:プロローグ|エピローグ|序章|終章|序幕|終幕|幕間|間章|断章|閑話|番外編|外伝|あとがき|まえがき|前書き|後書き|登場人物|目次|追記|追伸|注)(?=$|[\\s　:：0-9０-９])'
    + '|[＃#◆◇■□●○◎★☆※＊*▼▽▲△♦♢♣♠♥♡〇・▶▷►→＞>＝=〜～~+＋]|[-－](?![-－])|(?:chapter|act|side|scene|part|episode|ep|no|vol)[\\s　.:：0-9]|[^\\s　、。「」『』（）]{1,12}[：:＝=]'
    + '|[^、。]{0,14}[へに](?:つづく|続く)$|(?:つづく|続く|おわり|終わり|おしまい|完|終|了|未完)$)', 'i');
  /** 詩・歌・ほかの行へ続く行（助詞や「〜て」で終わる） */
  const RE_UNFINISHED = /(?:[はがをにへとでやのもなばずつ]|から|まで|より|ので|て|ながら|たら|なら|など|なんて|または|そして|しかし|だから|でも)$/;
  /** 言い切りの形（た・だ・る・です・ない …）。漢字の並びは、その漢字で始まる動詞・形容詞 */
  const RE_DONE = new RegExp('(?:[ただるすぬぶむぐ]|せん|でしょう|ましょう|だろう|だろ|まい|べし|ごとし|けり'
    + '|[言云思想笑嗤問会合遭逢違戦闘払祓吸買追負失従願歌唄謳迷扱伺窺嫌奪誘救酔雇漂伴拾縫這舞味祝呪誓争補抗競償装庇弔慕請乞構叶敵通添沿揃匂狂襲習繕行]う'
    + '|(?:向か|しま|もら|ちが|ねが|わら|うた|まよ|おも|ただよ|さそ|つか|使|とい|おそ|なら|うしな|かよ|そろ|にお|くる|賑わ|にぎわ|ふる|振る|とま|戸惑|まと|手伝|てつだ|つた|あ|かろ|たろ|ひろ|すく|うば|くら|食ら|くいちが|むか|した|ゆ|い|そ|ま|さまよ|彷徨|ならわ|やしな|養|見計ら|ためら|はら|ほほえみあ|よう)う'
    + '|(?:[一-龥][かこごそとのぼもろ]|[いかたこなゆの]こ|かえろ|もどろ|やろ|なろ|あろ|とろ|しよ|みよ|[一-龥ぁ-ん][べせめけげえてれねじちみいび]よ|[見来寝着出居]よ)う'
    + '|[行往逝聞聴訊書描泣鳴啼歩動続届開引置着付就点吐咲働響輝煌驚頷肯呟囁叩抱磨裂割除覗退招傾築効利解説溶炊焚突衝敷履掃弾轢拭吹噴剥向焼妬沸湧嘆欺導背赴貫巻蒔撒空漉透梳乾渇砕懐頂戴曳轟蠢浮]く'
    + '|(?:(?:^|[てでとにくきへをはがも、\\s　])い|てゆ|でゆ|てお|でお|気づ|きづ|近づ|ちかづ|つまづ|つまず|うなず|うなづ|つぶや|ささや|たた|うご|ある|つづ|とど|ひら|かがや|ひび|はたら|おどろ|もが|なげ|えが|みちび|まね|かたむ|のぞ|しりぞ|くだ|ふりむ|そむ|あざむ|つらぬ|ざわめ|きらめ|よろめ|ひしめ|うめ|ときめ|はため|うごめ|とりつ|いだ|みが|つ|ひ|ふ|む)く'
    + '|[立経建発絶断裁待持打撃討放保育勝穿撃]つ|(?:[たうもあなわ]|わか|はな|けな)つ'
    + '|[早速長高低深浅近遠強弱重軽暗赤青蒼碧紅白黒寒暑熱悪良善怖痛辛甘苦臭眠若古広狭太細厚薄硬固堅丸円鋭鈍遅醜酷凄濃淡尊貴賢渋憎脆緩儚旨巧幼荒粗眩潔狡易難偉酸緩無欲熱]い'
    + '|(?:明る|明かる|悪る|冷た|温か|暖か|柔らか|軟らか|大き|小さ|少な|危な|汚|黄色|茶色|四角|細か|短|多|重た|平た|な|し|た|ぽ|やす|にく|づら|よ|い|ひど|すご|うま|まず|ずる|うるさ|こわ|つら|ちいさ|おおき|あかる|かわい|可愛|くださ|下さ|なさ|くさ|だる|ゆる|かゆ|ふか|たか|とお|なが|あつ|さむ|おも|かる|つよ|よわ|わる|はや|おそ|えら|もろ|はかな|ぬる|しつこ|みにく|こころよ|快|心地よ|心細|こ|でか|やば|きつ|しんど|ださ|うざ|きも|しぶ|ごつ|けだる|めでた|ありがた|ねむ|くど|あら|ほそ|ふと|まる|せま|ひろ|うす)い'
    + '|(?:知ら|いら|たまら|あか|わから|分から|なら|いか|じゃ|や|へ|ねえ|でき|すま|くだら|つまら|かまわ|構わ|もら|おら|いるも)ん'
    + '|(?:[にとをく、]しろ|見ろ|みろ|逃げろ|にげろ|やめろ|止めろ|起きろ|食べろ|覚えろ|考えろ|信じろ|消えろ|生きろ|思い出せ|走れ|急げ|待て|止まれ|黙れ|戦え|守れ)'
    + '|のよう|[いきしちりびみぎけせてべめれなさ]そう|みたい)$');
  /** 言い切りの形に見えるけれど、文の終わりではない言葉（あなた・まだ・すぐ・いったい …） */
  const RE_NOT_DONE = /(?:[あかこひは]なた|彼方|貴方|いまだ|未だ|(?:^|[^まろ])まだ|また|ただ|かた|うた|あした|あいだ|なみだ|はだ|(?:^|[^まか])えだ|からす|すぐ|[直っ]ぐ|ぜんぶ|じょうぶ|しょうぶ|いったい|ぜったい|だいたい|たいてい|くらい|ぐらい|せい|ごちそう|たいそう|いっそう|いっしょう|いよいよ|(?:^|[、\s　のは])(?:ひる|よる|はる|まる|さる|つる|いぬ|きぬ)|(?:^|[、\s　])(?:よう|そう|いう|ある|うむ|ひく|むく|ふく|つく))$/;
  /** 言い切りの後ろに付く言葉。前が言い切りなら、文が終わっている（〜だよ、〜のか、〜だね）。後ろ半分は、文が続くこともある（〜だけど、〜のに） */
  const RE_TAIL = /(?:かしら|もんか|ものか|かな|っけ|とも|もの|もん|よね|よな|ねえ|ねぇ|なあ|なぁ|[よねなかさわぞぜのや])$/;
  const RE_TAIL_OPEN = /(?:けれども|けれど|けども|けど|くせに|のに|ので|から|が|し)$/;
  /** 言い切りの後ろに付いて、文を結ぶ名詞（〜するはず、〜するばかり） */
  const RE_TAIL_NOUN = /(?:はず|筈|つもり|わけ|訳|だけ|ばかり|のみ|ところ|こと|くらい|ぐらい)$/;
  const RE_OUGHT = /(?:なければ|なきゃ|ねば|なくては|なくちゃ|なければならず)$/;
  /** 「〜は」「〜には、」のように、話の中心を示す言葉のある文（体言止めでも、文と分かる：机の上には、冷めた紅茶） */
  const RE_TOPIC = /(?:には|では|とは|のは|からは|までは|へは|は、|[一-龥々ァ-ヶーらのれちたさんまで]は(?=[一-龥ァ-ヶ「『]))./;
  /** 次の行が、この行を引用している（〜と書かれていた） */
  const RE_QUOTING = /^[\s　]*(?:と(?:[言書叫呟囁思考聞答告返続刻記表示映出読頼命問尋願祈]|い[うっ]|だけ|つぶや|ささや|さけ|あ[っる]|の[^ち])|って|なんて|などと)/;

  /** 行の終わりの文 s は、終わっているか（2：終わっている　1：終わっているが、次の行へ続くこともある　0：分からない） */
  function doneness(s, depth) {
    if (!s || (depth || 0) > 3) return 0;
    if (RE_DONE.test(s) && !RE_NOT_DONE.test(s)) return 2;
    if (RE_OUGHT.test(s)) return 1;
    const next = (depth || 0) + 1; let t = s.replace(RE_TAIL, '');
    if (t !== s && doneness(t, next) === 2 && !RE_NOT_DONE.test(s)) return 2;
    t = s.replace(RE_TAIL_OPEN, ''); if (t !== s && doneness(t, next) === 2) return 1;
    t = s.replace(RE_TAIL_NOUN, ''); if (t !== s && s.length >= 8 && doneness(t, next)) return 2;
    return 0;
  }

  /**
   * 句点の付け忘れ。opts.writing は、いま書いている所（その行は、書き終わるまで待つ。待った行は opts.onWait(はじめ, おわり) で知らせる）。
   * opts.title は、話の題（同じ言葉の行は、見出しと見なす）
   */
  function checkPeriod(a, text, add, opts) {
    const m = a.masked; const ps = a.paragraphs; const plain = (from, to) => m.slice(from, to).split(FILLER).join('');
    const rows = ps.map((p) => plain(p.start, p.end).trim());
    const next = (i, step) => { let k = i + step; while (k >= 0 && k < rows.length && !rows[k]) k += step; return k >= 0 && k < rows.length ? k : -1; };
    const open = (r) => r && !RE_END_MARK.test(r) && !/^[「『（(]/.test(r); const bare = (r) => open(r) && r.length <= 18 && !/[。！？「」]/.test(r) && !RE_HEADLINE.test(r);
    const last = new Map(); a.sentences.forEach((s, k) => last.set(s.para, k));
    // 文の途中で行を変える書き方か（「僕は」「君に」のような行が、いくつもある）
    let broken = 0; rows.forEach((r, i) => { if (open(r) && /(?:[はがをにへの]|[^っん]て)$/.test(r) && rows[i + 1] && !/^[「『（(]/.test(rows[i + 1])) broken++; });
    // 何行にもわたる会話の中か
    const inside = new Uint8Array(rows.length); let from = -1; let sign = '';
    rows.forEach((r, i) => {
      if (from >= 0 && r.includes(sign === '「' ? '」' : '』')) { if (!r.slice(0, r.indexOf(sign === '「' ? '」' : '』')).includes(sign)) for (let k = from; k < i; k++) inside[k] = 1; from = -1; }
      const x = /([「『])[^」』]*$/.exec(r); if (x) { from = i; sign = x[1]; } else if (from >= 0 && i - from > 40) from = -1;
    });
    // 続いた短い行に、句点が1つも無いところ（歌や詩）
    const poem = new Uint8Array(rows.length);
    for (let i = 0; i < rows.length; i++) {
      let k = i; let n = 0; let told = 0; const at = [];
      while (k < rows.length && (!rows[k] ? k > i && k + 1 < rows.length && rows[k + 1] : bare(rows[k]) || (rows[k].length <= 18 && /[、♪〜～]$/.test(rows[k])))) { if (rows[k]) { n++; at.push(k); if (/(?:た|だ|です|ます|せん|ない)$/.test(rows[k])) told++; } k++; }
      if (n >= 3 && told * 2 < n) at.forEach((x) => { poem[x] = 1; }); if (k > i) i = k;
    }
    const first = rows.findIndex((r) => r); const gaps = rows.filter((r, i) => i > 0 && i < rows.length - 1 && !r).length;
    ps.forEach((p, i) => {
      const r = rows[i]; if (!r || RE_END_MARK.test(r) || !/[ぁ-ん]/.test(r) || inside[i] || poem[i]) return;
      if (RE_HEADLINE.test(r) || r === String(opts.title || '').trim()) return;
      const si = last.get(i); if (si == null) return; const s = a.sentences[si]; let end = p.end; while (end > p.start && /[\s　]/.test(m[end - 1])) end--;
      const line = plain(s.start, end).replace(/^[\s　―─—…]+/, ''); if (/[「『（(【〈《][^」』）)】〉》]*$/.test(line)) return; // かっこが閉じていない（ほかの決まりが見る）
      const j = next(i, 1); const after = j < 0 ? '' : rows[j]; const near = j === i + 1; const quote = /^[「『]/.test(after); const aside = /^[（(【〈《]/.test(after);
      if (after && RE_QUOTING.test(after)) return;
      if (quote) { const q = next(j, 1); if (q >= 0 && /^(?:の|という|といった|って|なる|とかいう)/.test(rows[q]) && /[」』]$/.test(after)) return; }
      let d = doneness(line);
      if (!d && line.length >= (/は、/.test(line) ? 6 : 7) && !RE_UNFINISHED.test(line) && RE_TOPIC.test(line)) d = quote ? 0 : 2;
      const indented = j >= 0 && /^[　 ]/.test(ps[j].text);
      // 同じ段落に、句点で終わった文がある：見出しや説明の行ではないので、文の終わりの形でなくても（水晶が光った。青、赤、緑）、付け忘れと分かる
      if (!d && (quote ? line.length >= 14 && !RE_UNFINISHED.test(line) && !RE_NOT_DONE.test(line) : indented || !near || !RE_UNFINISHED.test(line))) for (let k = si - 1; k >= 0 && a.sentences[k].para === i && !d; k--) { const t = a.sentences[k]; if (m[t.end - 1] === '。' && doneness(plain(t.start, t.end - 1)) === 2) d = 2; }
      if (!d) return;
      if (near && !quote && !aside && !indented && (d === 1 || broken >= 2)) return; // 次の行へ続いている
      if (d === 1 && quote) return;
      if (i === first && j > i + 1 && r.length <= 20 && !/、/.test(r) && gaps * 2 < rows.length - 1) return; // 本文の頭に書いた題
      if (opts.writing != null && opts.writing >= p.start && opts.writing <= p.end) { if (opts.onWait) opts.onWait(p.start, p.end); return; } // いま書いている行
      // 印は、文のおわりの、ひとまとまりに付ける
      let x = end; const ruby = m[x - 1] === FILLER; while (x > s.start && m[x - 1] === FILLER) x--;
      const same = (c, e) => (/[一-龥々]/.test(c) && /[一-龥々]/.test(e)) || (/[ァ-ヶー]/.test(c) && /[ァ-ヶー]/.test(e));
      const head = () => x < end && /[一-龥々ァ-ヶー]/.test(m[x]) && !same(m[x - 1], m[x]); // 「魔王だった」のように、言葉の頭から
      const stop = (n) => n >= 14 || (n >= 4 && head() && (n >= 8 || /[はがをにのへともでや]/.test(m[x - 1])));
      for (let n = 0; x > s.start && m[x - 1] !== FILLER && !/[、\s　」』]/.test(m[x - 1]) && !stop(n); n++) x--;
      if (ruby && m[x - 1] === FILLER) x--;
      add('period', x, end, '文の終わりに「。」がありません', text.slice(x, end) + '。', { tail: '。', ctx: line.slice(-40) }); // 「無視」は、この文だけ
    });
  }

  function checkIndent(a, add) {
    const m = a.masked;
    const narr = [];
    const dlg = [];
    a.paragraphs.forEach((p) => {
      const t = p.text;
      if (!t.trim()) return;
      const first = t[0];
      const firstVisible = t.replace(/^[\s　]+/, '')[0] || '';
      if (/[◇◆■□○●＊*※☆★〜~＝=－\-#]/.test(firstVisible) && t.trim().length <= 12) return; // 場面転換記号
      if (firstVisible === '「' || firstVisible === '『' || firstVisible === '（' || firstVisible === '(') {
        dlg.push({ p, indented: first === '　' || first === ' ' });
      } else {
        narr.push({ p, indented: first === '　', half: first === ' ' });
      }
    });
    if (narr.length >= 2) {
      const ratio = narr.filter((x) => x.indented || x.half).length / narr.length;
      if (ratio >= 0.3) {
        narr.forEach((x) => {
          if (x.half) {
            let e = x.p.start;
            while (m[e] === ' ') e++;
            add('indent', x.p.start, e, '段落頭は半角ではなく全角スペースで字下げするのが一般的です', '　');
          } else if (!x.indented) {
            add('indent', x.p.start, x.p.start + 1, '段落の先頭が字下げされていません', '　' + a.text[x.p.start]);
          }
        });
      }
    }
    if (dlg.length >= 2) {
      const ratio = dlg.filter((x) => x.indented).length / dlg.length;
      if (ratio < 0.5) {
        dlg.forEach((x) => {
          if (x.indented) {
            let e = x.p.start;
            while (m[e] === '　' || m[e] === ' ') e++;
            add('indent', x.p.start, e, '会話文の鉤括弧の前は字下げしないのが一般的です', '');
          }
        });
      }
    }
  }

  function endingKey(sentText) {
    const t = sentText.replace(/[。！？!?\s　]+$/g, '');
    const last = t[t.length - 1];
    return last || '';
  }

  function checkEndingRepeat(a, add, threshold) {
    let run = [];
    let key = null;
    const flush = () => {
      if (run.length >= threshold) {
        for (let i = threshold - 1; i < run.length; i++) {
          const s = run[i];
          const k = endingKey(s.text);
          const endPos = s.end - 1;
          add('ending-repeat', Math.max(s.start, endPos - 2), s.end,
            `「〜${k}。」で終わる文が${i + 1}回続いています。文末に変化をつけると単調さが和らぎます`, null);
        }
      }
      run = [];
      key = null;
    };
    a.sentences.forEach((s) => {
      if (s.kind !== 'narration' || !/。$/.test(s.text)) { flush(); return; }
      const k = endingKey(s.text);
      if (k === key) run.push(s);
      else { flush(); run = [s]; key = k; }
    });
    flush();
  }

  // ───── 敬体・常体の混在（地の文） ─────
  // JTF日本語標準スタイルガイド 1.1.1「本文の文体は、敬体(ですます調)あるいは常体(である調)のどちらかで統一します。敬体と常体を混在させないようにします」。
  // textlint の no-mix-dearu-desumasu と同じく、文末の言い切りだけを見て、多く使われている方に揃える（「〜であったが、」のような文中の形は見ない）。
  // 小説の会話文は人物の話し方なので数えない。（）の中（心の声など）や、会話で終わる文も数えない
  const RE_POLITE_END = /(?:です|ます|でした|ました|ません|でしょう|ましょう|ございます|ございました|ください)(?:か|ね|よ|わ|の|な)*$/;
  // 常体は確かな言い切りだけ（体言止めや「〜けど。」は数えない。「願い。」のような名詞を形容詞と取り違えないよう、「い」は しい・たい・ない などだけ）
  const RE_PLAIN_END = /(?:だ|である|であった|だった|だろう|であろう|た|ない|なかった|ぬ|ず|まい|る|う|く|す|つ|む|ぶ|ぐ|しい|たい|かった)(?:か|ね|よ|わ|な|ぞ|ぜ|さ)*$/;
  const STYLE_TRAIL = '。！？!?…‥―─、 　\t\uE000';
  const STYLE_CLOSE = '」』）)】〉〕］”’';
  function checkStyleMix(a, add) {
    const m = a.masked;
    const found = [];
    a.sentences.forEach((s) => {
      if (s.kind !== 'narration' || !/[。！？!?][\s　]*$/.test(s.text)) return;
      let e = s.end;
      while (e > s.start && STYLE_TRAIL.indexOf(m[e - 1]) >= 0) e--;
      if (e <= s.start || STYLE_CLOSE.indexOf(m[e - 1]) >= 0 || a.inDialogue[e - 1]) return;
      const tail = m.slice(Math.max(s.start, e - 14), e).replace(/\uE000/g, '');
      const pm = RE_POLITE_END.exec(tail);
      if (pm) { found.push({ s, e, style: 'polite', len: pm[0].length }); return; }
      const qm = RE_PLAIN_END.exec(tail);
      if (qm) found.push({ s, e, style: 'plain', len: Math.max(2, qm[0].length) });
    });
    const nP = found.filter((f) => f.style === 'polite').length;
    const nN = found.length - nP;
    // はっきり多い方があるときだけ（半々に近ければ、わざと混ぜていると考える）
    const major = nN >= nP ? 'plain' : 'polite';
    const nMajor = Math.max(nP, nN); const nMinor = Math.min(nP, nN);
    if (!nMinor || nMajor < 3 || nMinor / (nP + nN) > 0.3) return;
    found.filter((f) => f.style !== major).forEach((f) => {
      const st = Math.max(f.s.start, f.e - f.len);
      const end = f.e;
      add('style-mix', st, end, major === 'plain'
        ? `地の文の文体：ほかの地の文は常体（だ・である・〜た）で書かれていますが、ここは敬体（「〜${m.slice(st, end).replace(/\uE000/g, '')}」）です。どちらかに揃えると読みやすくなります（地の文の常体 ${nN}文・敬体 ${nP}文）`
        : `地の文の文体：ほかの地の文は敬体（です・ます）で書かれていますが、ここは常体（「〜${m.slice(st, end).replace(/\uE000/g, '')}」）です。どちらかに揃えると読みやすくなります（地の文の敬体 ${nP}文・常体 ${nN}文）`, null);
    });
  }

  function checkConjunctions(a, add) {
    const starts = [];
    const sorted = CONJUNCTIONS.slice().sort((x, y) => y.length - x.length);
    a.sentences.forEach((s, idx) => {
      if (s.kind !== 'narration') return;
      const lead = s.text.replace(/^[\s　]+/, '');
      const offset = s.text.length - lead.length;
      for (const c of sorted) {
        if (lead.startsWith(c) && /[、，\s　]/.test(lead[c.length] || '')) {
          starts.push({ c, idx, pos: s.start + offset });
          break;
        }
      }
    });
    for (let i = 1; i < starts.length; i++) {
      for (let j = i - 1; j >= 0; j--) {
        if (starts[i].idx - starts[j].idx > 3) break;
        if (starts[j].c === starts[i].c) {
          add('conj-repeat', starts[i].pos, starts[i].pos + starts[i].c.length,
            `接続詞「${starts[i].c}」が近い位置で繰り返されています`, null);
          break;
        }
      }
    }
  }

  // 数を表す語（一人・二度・三本など）は繰り返しても気にならないので除く
  const RE_COUNT_WORD = /^[一二三四五六七八九十百千万億何数幾両半]+[人度回つ本枚個匹頭羽年月日時分秒歩里]?$/;
  const RE_CONTENT_WORD = /[一-龠々〆ヵヶ]{2,}|[ァ-ヴ][ァ-ヴー]{2,}/g;

  // 名前のあとに続く呼び方（「広田先生」は、まとめて1つの漢字のまとまりになる）
  const RE_CALL = /^(?:先生|先輩|後輩|君|様|殿|氏|嬢|卿|兄|姉|夫人|婦人|教授|博士|校長|部長|課長|社長|会長|店長|隊長|団長|将軍|刑事|警部|王子|王女|姫|陛下|殿下|閣下)$/;
  /**
   * 創作ノートが本文から見つけた名前（found）が、本文 m（ルビの記号は FILLER に置きかえたもの）の pos から始まる語 w に当たるか。
   * 場所まで見る：「赤シャツ」（あだ名）の「シャツ」は当たるが、着ている「シャツ」は当たらない
   */
  function nameFinder(m, found) {
    const at = new Map(); // 語 → [[名前, 名前の中での位置], …]
    (found || []).forEach((n) => {
      const str = String(n || ''); let x; const re = new RegExp(RE_CONTENT_WORD.source, 'g');
      while ((x = re.exec(str)) !== null) { if (!at.has(x[0])) at.set(x[0], []); at.get(x[0]).push([str, x.index]); }
    });
    const bare = (s, e) => m.slice(Math.max(0, s), e).split(FILLER).join('');
    return (w, pos) => (at.get(w) || []).some(([n, k]) => (!k || bare(pos - k - 40, pos).endsWith(n.slice(0, k))) && bare(pos, pos + n.length + 40).startsWith(n.slice(k)));
  }

  /** 地の文で、同じ語が同じ文か隣の文で近くに繰り返される箇所 */
  function checkWordRepeat(a, m, add, names, found) {
    const here = nameFinder(m, found);
    const isName = (w, pos) => {
      if (skip.has(w) || here(w, pos)) return true;
      for (let k = w.length - 1; k >= 2; k--) if (RE_CALL.test(w.slice(k)) && (skip.has(w.slice(0, k)) || here(w.slice(0, k), pos))) return true;
      return false;
    };
    const skip = new Set();
    // 名前そのものと、名前に含まれる漢字・カタカナのまとまり（黒霧の森 → 黒霧）は除く
    (names || []).forEach((n) => {
      const str = String(n || '');
      str.split(/[・\s　=＝]+/).forEach((part) => { if (part) skip.add(part); });
      (str.match(RE_CONTENT_WORD) || []).forEach((part) => skip.add(part));
    });
    const last = new Map(); // 語 → { pos, si }
    a.sentences.forEach((s, si) => {
      if (s.kind !== 'narration') return;
      RE_CONTENT_WORD.lastIndex = 0;
      const seg = m.slice(s.start, s.end);
      let mm;
      while ((mm = RE_CONTENT_WORD.exec(seg)) !== null) {
        const w = mm[0];
        const pos = s.start + mm.index;
        if (RE_COUNT_WORD.test(w) || isName(w, pos)) continue;
        const prev = last.get(w);
        // 「友人だ。いや、友人というには」のような言い直し・定義は意図した繰り返しなので除く
        const follow = m.slice(pos + w.length, pos + w.length + 4);
        const rephrase = /^(?:という|とは|って|と呼|とい|なんて|なんか)/.test(follow);
        if (prev && !rephrase && si - prev.si <= 1 && pos - prev.pos <= 80) {
          add('word-repeat', pos, pos + w.length,
            `「${w}」が${prev.si === si ? '同じ文の中' : 'すぐ前の文'}でも使われています。言い換えるか、片方を省くと読みやすくなります`, null);
        }
        last.set(w, { pos, si });
      }
    });
  }

  /** 文字列ごとの集計結果を覚えておく（長編で毎回全話を数え直さないため） */
  function memo(limit) {
    const cache = new Map();
    return (key, fn) => {
      if (cache.has(key)) {
        const hit = cache.get(key);
        cache.delete(key); // 最近使ったものを後ろへ（古いものから捨てる）
        cache.set(key, hit);
        return hit;
      }
      const v = fn();
      if (cache.size >= limit) cache.delete(cache.keys().next().value);
      cache.set(key, v);
      return v;
    };
  }
  const hyoukiMemo = memo(400);
  const rubyMemo = memo(400);

  /** 1つの文章での表記ゆれの各形の出現数（グループ順の配列） */
  function hyoukiCounts(t) {
    return hyoukiMemo(t, () => {
      const masked = T.maskRuby(t || '');
      return HYOUKI_GROUPS.map((g) => g.variants.map((v) => {
        v.re.lastIndex = 0;
        const mm = masked.match(v.re);
        return mm ? mm.length : 0;
      }));
    });
  }

  /** 補助動詞・形式名詞をひらく：漢字で書いた所に、ひらがなの書き方を提案する */
  function checkHiraku(m, add) {
    HYOUKI_GROUPS.forEach((g) => {
      if (!HIRAKU.has(g.label)) return;
      const kana = g.variants.find((v) => isKana(v.form));
      if (!kana) return;
      g.variants.forEach((v) => {
        if (v === kana) return;
        eachMatch(v.re, m, (mm) => {
          add('hiraku', mm.index, mm.index + mm[0].length, `「${g.label}」は、ひらがなで書くことが多い言葉です（補助動詞・形式名詞）`, kana.form);
        });
      });
    });
  }

  function checkHyouki(m, add, corpus, text, skip) {
    const texts = Array.isArray(corpus) && corpus.length ? corpus : [text];
    const per = texts.map(hyoukiCounts);
    HYOUKI_GROUPS.forEach((g, gi) => {
      if (skip && skip.has(g.label)) return;
      const counts = g.variants.map((_, vi) => per.reduce((a, c) => a + c[gi][vi], 0));
      const used = counts.filter((n) => n > 0).length;
      if (used < 2) return;
      let best = 0;
      counts.forEach((n, i) => { if (n > counts[best]) best = i; });
      const summary = g.variants.map((v, i) => `「${v.form}」${counts[i]}回`).filter((_, i) => counts[i] > 0).join('・');
      g.variants.forEach((v, i) => {
        if (i === best) return;
        eachMatch(v.re, m, (mm) => {
          add('hyouki', mm.index, mm.index + mm[0].length,
            `表記ゆれ（${g.label}）：${summary}。多い方の「${g.variants[best].form}」に揃えますか？`,
            g.variants[best].form);
        });
      });
    });
  }

  /** ルビ：空のルビ・登録と違う読み・揺れ・当て字（登録済みの読みは指摘しない） */
  function checkRuby(text, add, opts) {
    const R = NS.Readings;
    if (!R) return;
    const reg = opts.readings instanceof Map ? opts.readings : R.index(opts.readings || []);
    const corpusR = new Map();
    (Array.isArray(opts.corpus) && opts.corpus.length ? opts.corpus : [text]).forEach((t) => {
      // 文章ごとの「親文字→読み→回数」を覚えておき、足し合わせる
      const local = rubyMemo(t || '', () => {
        const out = [];
        R.findRubies(t || '').forEach((r) => { if (r.reading.trim()) out.push([r.base, R.normReading(r.reading), r.reading]); });
        return out;
      });
      local.forEach(([base, n, reading]) => {
        if (!corpusR.has(base)) corpusR.set(base, new Map());
        const mm = corpusR.get(base);
        const v = mm.get(n) || { count: 0, reading };
        v.count++;
        mm.set(n, v);
      });
    });
    R.findRubies(text).forEach((r) => {
      if (!r.reading.trim()) {
        add('ruby', r.start, r.end, `「${r.base}」のルビが空です`, null, { severity: 'error' });
        return;
      }
      const n = R.normReading(r.reading);
      const entry = reg.get(r.base);
      if (entry) {
        if (entry.readings.has(n)) return; // 登録済みの読み → 指摘しない
        if (R.looksSpecial(r.base, r.reading) || entry.items.some((it) => R.looksSpecial(it.base, it.reading))) {
          const want = entry.items[0].reading;
          add('ruby', r.readingStart, r.readingEnd, `「${r.base}」は「${want}」と読む設定です（本文：「${r.reading}」）`, want, { severity: 'warning' });
        }
        return;
      }
      const variants = corpusR.get(r.base);
      if (variants && variants.size > 1) {
        let best = null;
        variants.forEach((v, k) => { if (!best || v.count > best.count) best = { k, count: v.count, reading: v.reading }; });
        if (best.k !== n) {
          const list = Array.from(variants.values()).map((v) => `「${v.reading}」${v.count}回`).join('・');
          add('ruby', r.readingStart, r.readingEnd,
            `ルビの揺れ：「${r.base}」に${list}。意図した使い分けなら、アイデア帳に読み方を登録すると指摘しなくなります`,
            best.reading, { action: { type: 'register-reading', base: r.base, reading: r.reading } });
          return;
        }
      }
      if (R.looksSpecial(r.base, r.reading)) {
        add('ruby', r.start, r.end,
          `特殊な読み：「${r.base}」を「${r.reading}」と読ませています。意図した読みなら、アイデア帳に「読み方」として登録すると、この指摘は出なくなります`,
          null, { action: { type: 'register-reading', base: r.base, reading: r.reading } });
      }
    });
  }

  function issueKey(it) {
    return it.ruleId + '|' + (it.ctx || it.text);
  }

  function finalize(issues, ignore, masked) {
    const seen = new Set();
    const out = [];
    issues.sort((x, y) => x.start - y.start || y.end - x.end);
    issues.forEach((it) => {
      const k = it.ruleId + ':' + it.start + ':' + it.end;
      if (seen.has(k)) return;
      seen.add(k);
      it.key = issueKey(it);
      if (ignore && ignore.has && ignore.has(it.key)) return;
      if (it.ruleId !== 'ruby' && it.ruleId !== 'period' && masked && masked.slice(it.start, it.end).indexOf(FILLER) >= 0 && it.suggestion != null) {
        it.suggestion = null;
        it.fixable = false;
      }
      out.push(it);
    });
    return out;
  }

  /** 修正を一括適用する（後ろから順に）。おわりに字を足すだけの直し（tail。「。」など）は、足す所だけで見るので、同じ言葉のほかの直しとぶつからない */
  function applyFixes(text, issues) {
    const from = (it) => (it.tail ? it.end : it.start);
    const list = issues.filter((it) => it.suggestion != null).sort((x, y) => from(y) - from(x) || (x.tail ? 1 : 0) - (y.tail ? 1 : 0));
    let out = text;
    let lastStart = Infinity;
    list.forEach((it) => {
      if (it.end > lastStart) return; // 重なる修正は飛ばす
      if (out.slice(it.start, it.end) !== it.text) return;
      out = out.slice(0, from(it)) + (it.tail || it.suggestion) + out.slice(it.end);
      lastStart = from(it);
    });
    return out;
  }

  /** 確かめ終わった指摘から、名前（found）への「同じ語の近い繰り返し」だけを取りのぞく（名前があとから分かったとき） */
  function dropNames(text, issues, found) {
    if (!found || !found.length || !issues.some((x) => x.ruleId === 'word-repeat')) return issues;
    const m = NS.Text.analyze(text || '').masked; const here = nameFinder(m, found);
    return issues.filter((x) => {
      if (x.ruleId !== 'word-repeat') return true; const w = m.slice(x.start, x.end); if (here(w, x.start)) return false;
      for (let k = w.length - 1; k >= 2; k--) if (RE_CALL.test(w.slice(k)) && here(w.slice(0, k), x.start)) return false;
      return true;
    });
  }

  NS.Proofread = { RULES, RULE_MAP, proofread, dropNames, applyFixes, issueKey, HYOUKI_GROUPS };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
