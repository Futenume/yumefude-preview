/*
 * 夢筆 — 本文の読み取り：人物や場所などについて「書いてあること」を拾う（創作ノート）
 *  年齢・背丈・髪・瞳・見た目・種族・立場・性格・好き嫌い・一人称・話し方・つながりと、場所やものの説明の文、世界の決まり。
 *  拾ったことには、必ず、その文がどこにあるか（何話の、どこからどこまで）を付ける。本文に無いことは書かない。
 *  言い切れないものは「もしかすると」（sure が低い）に分ける。
 */
(function (NS) {
  'use strict';
  const W = NS.GatherWords; const J = NS.JaRead; const Con = NS.Consistency;
  const { chunk, link, owner, chunkAt, toNum, NUM } = J;
  const words = (s) => s.trim().split(/\s+/);

  // ───── 言葉の一覧 ─────
  const MALE = '男の子|男の人|男子生徒|美少年|少年|青年|大男|小男|老爺|紳士|お兄さん|おじさん|おじいさん|男|王子|皇子|国王|皇帝|神父|執事|父親|父|兄貴|兄|弟|祖父|息子|叔父|伯父|甥|孫息子';
  const FEMALE = '女の子|美少女|少女|幼女|童女|美女|老婆|老女|婦人|お姉さん|おばさん|おばあさん|女|王女|皇女|女王|姫|魔女|聖女|巫女|侍女|メイド|女将|令嬢|母親|母|姉|妹|祖母|孫娘|娘|叔母|伯母|姪|女の人|女子生徒';
  const NEUTER = '幼児|赤ん坊|赤子|若者|老人|子供|子ども|幼子|先客|客|人物|人影|旅人|騎士|剣士|兵士|戦士|魔法使い|魔術師|神官|店主|主人|浪人|侍|盗賊|商人|医者|医師|警官|刑事|記者|猟師|漁師|画家|僧侶|冒険者|狩人|傭兵|看護師|転校生|新入生|留学生|仔犬|子犬|仔猫|子猫|猫|犬|竜|狼|狐|狸|兎|熊|虎|猿|鴉|たぬき|きつね|うさぎ|おおかみ|ふくろう|からす|ねずみ|りす|もぐら|こいぬ|こねこ';
  const RE_BEASTEND = new RegExp('(?:' + W.BEAST + ')(?:だ|だった|である|であった|です|でした)[。…]?[\\s　]*$');
  const RE_NOUNROLE = /^(?:執事|メイド|侍女|王子|皇子|王女|皇女|国王|女王|皇帝|神父|魔女|聖女|巫女|女将|騎士|剣士|兵士|戦士|魔法使い|魔術師|神官|店主|浪人|侍|盗賊|商人|医者|医師|警官|刑事|記者|猟師|漁師|画家|僧侶|冒険者|狩人|傭兵|看護師)$/;
  const RE_BEASTN = new RegExp('^(?:' + W.BEAST + ')$');
  const RE_MALE = new RegExp('(?:' + MALE + ')$'); const RE_FEMALE = new RegExp('(?:' + FEMALE + ')$');
  const RE_ANON = new RegExp('(?:' + MALE + '|' + FEMALE + '|' + NEUTER + ')$');
  const K = NS.GatherSpeak; const { MEW, ME_WEAK, RE_ME, mex } = K; const SPEECH = K.STYLES;
  const RE_IS = new RegExp('(?:^|[、。　\\s])' + MEW + '(?:は|が|も)'); const RE_ISD = new RegExp('(?:^|[、。　\\s])(?:' + MEW + '|てまえ|手前|あっし|わっち|おら|オラ|拙僧)(?:ども)?(?:は|が|も|、|って)');
  // 文のうしろの、敬称
  const HON = new RegExp('^(?:' + W.alt(W.HONOR.concat(W.TITLE, ['さん', '校長', '部長', '課長', '社長', '店長', '団長', '隊長', '会長', '王子', '王女', '姫', '将軍', '先輩'])) + ')');
  const SUBJ = /^(?:たち|達|ら)?(?:だけ|まで|さえ)?(は|が|も|って|には|にも|こそ|とは)/;
  const TILL = /^(?:まで|さえ|すら|だって)、/;
  const COP_END = /^(?:だけ|一人|ひとり|自身|本人)?(?:だ|だった|である|であった|です|でした|じゃ|だという|なのだ|なのである|だったのだ|なの|らしい)?(?:ね|よ|な|が|けど|から|し|そうだ|って)?[。！!？?…]*[\s　]*$/;

  // 髪
  const HAIR_SELF = '白金髪|黒髪|金髪|銀髪|白髪|茶髪|赤髪|青髪|緑髪|紫髪|桃髪|栗毛|赤毛|癖毛|くせっ毛|くせ毛|猫っ毛|巻き毛|巻毛|縮れ毛|直毛|長髪|短髪|断髪|総髪|丸坊主|坊主頭|丸刈り|角刈り|五分刈り|禿頭|禿げ頭|はげ頭|ハゲ頭|白髪頭|ざんぎり頭|ポニーテール|ツインテール|サイドテール|三つ編み|おさげ髪|おさげ|お下げ|おかっぱ|ショートカット|ショートヘア|ロングヘアー?|ショートボブ|ボブカット|シニヨン|お団子頭|リーゼント|モヒカン|スキンヘッド|オールバック|縦ロール|ちょんまげ|丁髷';
  const RE_HAIR = new RegExp('(' + HAIR_SELF + ')|(前髪|後ろ髪|髪の毛|髪)(?![飾留結油型形束切際])', 'g');
  const HAIR_STYLE = /ショート|ロング|ボブ|ウェーブ|ストレート|縦ロール|長|短|くせ|癖|巻|まっすぐ|真っ直ぐ|さらさら|サラサラ|ぼさぼさ|ボサボサ|つややか|艶|ふわふわ|ふわりと|波打|うねる|縮れ|細い|硬い|柔らか|やわらか|腰まで|腰に届|肩まで|肩に届|背中まで|切りそろえ|切り揃え|束ね|結っ|結わ|編ん|編み|刈|逆立|なでつけ|撫でつけ|白髪交じり|白髪まじり/;
  const HAIR_TMP = /濡|ぬれ|乱れ|みだれ|揺れ|ゆれ|なびく|なびか|風に|雨に|汗|汚れ|血|照らされ|光る|振り乱|自分|その|この|あの|同じ|寝ぐせ|寝癖|解け|ほどけ|落ちた|焦げ/;
  // 瞳
  const RE_EYE = /碧眼|双眸|瞳|眸|(?:両目|両眼|片目|目|眼)(?![標的次前線元尻立玉覚下上安印配論頭当利撃指差深科医差し鏡帯球光病孔底窩力福処録隠薬礼蓋障減敏地張付方盛途])/g;
  const EYE_SHAPE = /大き|つぶら|切れ長|つり|吊り|垂れ|たれ|きりっと|くりっと|ぱっちり|涼しげ|眠たげ|糸のよう|細い|丸い|まるい|鋭い|澄んだ|色違い|三白|二重|一重|小さ/;
  const EYE_TMP = /泣|涙|寝不足|充血|腫|血走|怒|驚|冷た|優し|やさし|虚ろ|うつろ|うるん|潤ん|輝|疑|見開|細め|据わ|死んだ|自分|その|この|あの|同じ|開い|閉じ/;
  const RE_CM = new RegExp('(' + NUM + ')(?:センチ(?:メートル)?|㎝|cm|ｃｍ)(' + NUM + 'ミリ)?', 'g');
  const RE_M = new RegExp('(' + NUM + ')(?:メートル|ｍ)(?:(' + NUM + ')(?:センチ)?)?|(' + NUM + ')尺(?:(' + NUM + ')寸)?', 'g');
  const RE_AGE = new RegExp('(' + NUM + ')(?:[、,，・〜～]|から|か)?(' + NUM + ')?(?:歳|才(?![能覚気色女知人媛]))|(二十歳|はたち(?!ま|[のが](?:悪|わる|良|よ|い)|悪))', 'g');
  const TSU = '一つ|二つ|三つ|四つ|五つ|六つ|七つ|八つ|九つ|ひとつ|ふたつ|みっつ|よっつ|いつつ|むっつ|ななつ|やっつ|ここのつ|十';
  const RE_TSU = new RegExp('(' + TSU + ')(?=に(?:なった|なったばかり|なる)|の(?:子(?!供達)|娘|息子|男の子|女の子|少年|少女|弟|妹|女児|男児))', 'g');
  const RE_DAI = /(十|二十|三十|四十|五十|六十|七十|八十|九十|[1-9１-９][0０])代(の?(?:前半|後半|半ば|なかば))?|(二十|三十|四十|五十|六十|七十|八十|九十)(がらみ|絡み|過ぎ|すぎ|手前|そこそこ|前後|を過ぎたばかり|を越えたばかり|を超えたばかり|を過ぎた|を越えた|を超えた|近い)(?=(?:の(?:[^。、「」]{0,12}(?:な|い|た|る|の))?)?(?:男|女|老|夫|婦|紳|人|農|職|商|旅|店|大男|小男|巨漢|美女|小柄|、|。|だ|で|に見))/g;
  // 「年は二十五」「十七の、鈴を張ったような目をした娘」
  const RE_NEN = new RegExp('(?:^|[、。　\\s「はもが])(?:お?年|歳|とし|年齢|年の頃|年のころ|年頃|よわい|齢)(?:は|なら|も|こそ|の頃は)?、?(?:もう|まだ|ちょうど|たしか|確か|今年で|今年|当年とって|数えで|やっと|せいぜい|人間で(?:いえば|言えば|いうと|言うと|は)|見たところ)?、?(?:[^。、「」]{1,8}より(?:も)?(?:' + TSU + '|' + NUM + ')(?:歳|才)?(?:年)?[上下]の)?(' + NUM + ')(?![年人月日度番回枚本時分歳才代つ一-龠過]|を|がらみ|すぎ|そこそこ)', 'g');
  const RE_JU = new RegExp('(?:^|[、。　\\s「は])(' + NUM + ')(?:の(?!字|段|年|時|日)|になる|になった|になったばかりの)、?([^。、「」]{0,22}?)(娘|少女|少年|若者|青年|男の子|女の子|子供|子ども|若造|小僧|美少女|美少年|小娘|子(?![供ど]))(?=だ|で|が|は|に|を|。|、|も|と|の|さ)', 'g');
  const RE_KOTOSHI = new RegExp('(?:今年で?|この春で|この夏で|この秋で|この冬で|来月で|来年で|もうすぐ|まもなく|数えで|当年とって|明日で|今日で)、?(' + NUM + ')(?=に(?:なる|なった|なり|なっ)|だ[。、っとがけよ]|です|。|、)', 'g');
  const RE_OVER = new RegExp('(?:^|[、。　\\s「は]|もう|とうに|すでに|年は|齢は)(' + NUM + ')を(?:とうに|とっくに|とうの昔に|少し|いくつか|もう|いくらか|はるかに)?(?:過ぎ|越え|超え|すぎ|こえ)(?:て(?:いる|いた|いて|なお|も)|た(?:ばかり)?)(?=のに|が、|はず|だろう|という|。|、|と)', 'g');
  const RE_NATTA = new RegExp('(' + NUM + ')に(?:なった|なったばかりの|なる)(?=[一-龠ァ-ヴー])', 'g');
  const RE_NOWN = new RegExp('(?:^|[、。　\\s「はがもに])(' + NUM + ')に(?:なった(ばかり)|なって(間もない|まもない)|なった|なる|なります|なりました)(?=だ|で|の|。|、|が|けど|んだ|ん|」|よ|$)', 'g');
  const RE_LIVED = new RegExp('(' + NUM + ')(年)(?:も|以上|あまり|近く|ほど)?(?:を|は)?(生きて(?:き|い)[たる]|生きた|生き続け)', 'g');
  const RE_LOOK = new RegExp('(狐の面|鬼の面|般若の面|能面|猿の面|' + W.LOOKS + ')', 'g');
  const RE_BUILD = new RegExp('(' + W.alt(Object.keys(W.BUILD)) + ')', 'g');
  const RE_RACE = new RegExp('(?:' + W.RACES + ')', 'g');
  const RE_TRAIT = new RegExp('(' + W.alt(Object.keys(W.TRAITS)) + ')', 'g');
  const RE_LIKE = /(が|は|を|も|の|って)?(、)?(お|大|だい|一番|いちばん|何より|なにより|とても|あまり|昔から|ちょっと|少し|すこし|本当に)?(好物|好き|すき(?![まじやな])|嫌い|きらい|苦手|得意|不得意|不得手|不得手|下手|上手)(?=[だでなのじ、。！？!?…」かよねさっじ]|です|らしい|みたい|$)/g;
  const WEAR0 = 'エプロン|割烹着|つなぎ|パーカー|帽子|フード|頭巾|ベール|制服|外套|羽織|ジャージ|ブレザー|ワンピース|眼帯|甲冑|袴|浴衣';
  const RE_TRIG = new RegExp([HAIR_SELF, '髪', '瞳|眸|目|眼', '歳|才|はたち|二十歳|十代|十がらみ|十絡み|十過ぎ|十すぎ|十手前|十そこそこ|十前後|十を|十近い|耳|毛[のがを並]|' + TSU, 'センチ|㎝|cm|ｃｍ|メートル|[一二三四五六七八九十]尺', '年.{0,6}生き', W.LOOKS, W.alt(Object.keys(W.BUILD)), W.RACES, W.alt(Object.keys(W.TRAITS)), '好き|すきな|好物|嫌い|きらい|苦手|にがて|得意|下手|上手', 'スカーフ|マフラー|リボン|バンダナ|首輪|鈴|誕生日|数えれば|の名前', 'の面', '(?:料理|計算|魔法|魔術|剣)(?:が|は|も)[^。、]{0,5}(?:でき|出来)ない', 'の腕|うまい|上手い|巧い|うまく|達者|育っ|弱い|弱く|目がな|泳げ|踊れ|歌え|読めない|書けない|飲めない|食べられない|使えない|乗れない|話せない|足|手先|耳|頭|記憶力|物覚え|勘|歌|運動神経|器用|職業|仕事|役目|クラス|ジョブ|身分|肩書|元は|もとは|元々は|かつては|以前は|とがった|尖った|年は|年の頃|年のころ|よわい|齢|趣味|特技|出身|生まれ|育ち|誕生日|眼鏡|めがね|メガネ', '用の|眉|焼けた|色白|色黒|浅黒|だけは|ばかりは|に?になる|になった|今年で|数えで|当年とって', WEAR0, W.ROLE_END, 'エース|キャプテン|補欠|レギュラー|看板娘|稼ぎ頭|古株|新入り|幹事|書記|会計|委員|当番|担当|組', '(?:' + '服|着物|スーツ|ローブ|マント|鎧|コート|姿|ドレス|白衣|着' + ')(?:の|を|に)', NUM + '(?:の、?|になる|になった)'].join('|'));

  // 立場
  const RE_ROLE = new RegExp('(?:' + W.ROLE_END + ')$');
  const ROLE_ORG = /(?:部|課|班|組|隊|団|係|科|室|支部|本部|派|軍|家|社|校|学園|学院|高校|中学|大学|ギルド|商会|店|番隊|騎士団)$/;
  const EXTRA_ROLE = /^(?:悪役|脇役|端役|敵役|憎まれ役|嫌われ役|攻略対象|ヒロイン|.{0,6}(?:エース|キャプテン|主将|補欠|レギュラー|センター|リベロ|キーパー|ピッチャー|キャッチャー|マネージャー|新入り|古株|看板娘|跡取り娘|一人息子|稼ぎ頭|幹事|書記|会計|委員|当番|係|担当|[一二三四五六]年[A-Z一二三四五六0-9０-９]組)|NPC|ＮＰＣ)$/;
  const RE_NOROLE = /(?:大丈夫|丈夫|影法師|達者|小屋|部屋|長屋|母屋|楽屋|家屋|廃屋|工夫|若い者|愚か者|馬鹿者|臆病者|慌て者|変わり者|人気者|嫌われ者|裏切り者|裏切者|日陰者|日蔭者|余所者|よそ者|何者|若輩者|未熟者|正直者|働き者|怠け者|お調子者|果報者|幸せ者|不届き者|無法者|ならず者|卑怯者|邪魔者|厄介者|小心者|田舎者|食わせ者|切れ者|手の者|家の者|村の者|土地の者|同様|[〇一二三四五六七八九十百千0-9０-９]{2,}年)$/;
  const NOT_ROLES = new Set(words('子 大学 今日 昨日 明日 今 昔 前 後 次 隣 となり 横 奥 上 下 左 右 中 外 目 本物 偽物 噂 例 当 当時 最初 最後 先 先頭 一番 全員 二人 三人 四人 五人 一人 数人 一行 皆 みんな 相手 自分 本人 当人 話 名 名前 声 顔 姿 こと もの 所 時 とき ため よう 方 ほう 人 者 人間 人々 主人公 敵 味方 相変 事 物 主 友 日 夜 朝 家 部屋 街 町 村 国 学校 店 会社 世界 地元 天才 問題 肝心 当の 噂 憧 愛 恋 二人目 一人目 三人目 双子 同じ 他 別 残 普段 いつも 本来 実 実際 生前 晩年 幼い頃 子供時代 全盛期 主役 正体 犯人 被害者 馬鹿 バカ 阿呆 他人 立派 大丈夫 丈夫 工夫 手 口 無事 元気 平気 本気 上手 下手 大人 不思議 病気 迷惑'));
  const NOT_ROLE = { has: (w) => NOT_ROLES.has(w) || RE_NOROLE.test(w) };
  const RE_GENERIC = new RegExp('^(?:' + MALE + '|' + FEMALE + '|若者|老人|子供|子ども|人|者|奴|人間|人物|方|本人)$'); const RE_JOBLIKE = /^(?:侍女|メイド|執事|王子|皇子|国王|皇帝|神父|王女|皇女|女王|姫|魔女|聖女|巫女|女将|令嬢)$/; const GENERIC = { test: (w) => RE_GENERIC.test(w) && !RE_JOBLIKE.test(w) };

  // つながり（相手から見たときの言い方。どちらの札にも出すので、逆の言い方は作らない）
  const KIN_KEYS = Object.keys(W.KIN).sort((a, b) => b.length - a.length);
  const RE_KIN = new RegExp('(?:' + KIN_KEYS.filter((k) => k.length > 1).join('|') + ')$|(?:^|[実義亡老長次])(?:' + KIN_KEYS.filter((k) => k.length === 1).join('|') + ')$');
  const kinOf = (w) => { const m = RE_KIN.exec(w); return m ? W.KIN[m[0]] || W.KIN[m[0].slice(1)] || '' : ''; };
  // 「隣の席の後輩」「同じ部の先輩」：場所などが前に付いていても、話題の人とのつながり
  const KIN_NEAR = /^(?:先輩|後輩|同期|同僚|幼なじみ|友人|親友|同級生|上司|部下|相棒|仲間|恋人|婚約者|ライバル|宿敵|恩人|使い魔|飼い猫|飼い犬|愛馬)$/;
  const KIN_SPOKEN = { お兄ちゃん: '兄', お兄さん: '兄', 兄さん: '兄', 兄ちゃん: '兄', 兄上: '兄', 兄様: '兄', お姉ちゃん: '姉', お姉さん: '姉', 姉さん: '姉', 姉ちゃん: '姉', 姉上: '姉', 姉様: '姉', お父さん: '父', 父さん: '父', 父上: '父', パパ: '父', お母さん: '母', 母さん: '母', 母上: '母', ママ: '母', おじいちゃん: '祖父', じいちゃん: '祖父', おばあちゃん: '祖母', ばあちゃん: '祖母' };

  // 世界の決まり
  const WORLD = '(?:世界|国|街|町|村|島|大陸|都|星|惑星|土地|地|地方|時代|学園|学院|学校|高校|ゲーム|城|塔|森|谷|砂漠|一族|里|業界|宇宙|都市|帝国|王国|領地|辺境|迷宮|ダンジョン|船|寮|ギルド|騎士団|教団|組織|家)';
  const RE_WORLD = new RegExp('(?:この|その)' + WORLD + '(?:で(?:は|も)|に(?:は|も)|の(?:人間?|者|民|掟|決まり|きまり|法律?|しきたり|習わし|風習)(?:は|では)|は、)');
  const RE_RULE = /掟|おきて|しきたり|習わし|ならわし|決まり(?!が悪|悪|文句)|きまり(?!が悪|悪|わるい|文句)|規則|法律|定め(?:られ|だ|である|が)|禁じられ|禁忌|禁術|禁止|なければならない|なければいけない|ねばならない|ねばならぬ|なくてはならない|てはならない|てはならぬ|てはいけない|ことになっている|ことになっていた|と(?:決まって|され|言われ|いわれ|伝えられ)て(?:いる|いた)|しか(?:使え|なれ|でき|入れ|持て|生まれ)ない|なければ(?:使え|入れ|なれ|でき)ない|誓いを立て|誓約|契約/; const RE_FATE = /(?:運命|羽目|宿命|つもり|気が|気持ち)/;
  const RE_GENERAL = /(?:[うくすつぬむゆるぐずぶ]|ない|だ|である|だという|という|のだ|からだ|のである|のことである|ている|ていた|とされる|といわれる|いわれている|言われている|られる|られた|です|ます|んだ|のよ|んだよ|んだね|のさ|なんじゃ|のじゃ|んじゃ|じゃよ|のです|んです)[。！]?$/;
  const RE_ANYONE = /誰も|だれも|誰でも|すべての|全ての|どんな|必ず|かならず|者は|人は|人間は|生まれつき|生まれた(?:とき|時)|一生|代々|古くから|昔から/;

  const RE_NORI = /(?:のが|ことが|のは|ことは)、?[^。、]{0,8}(?:決まり|きまり|掟|おきて|しきたり|習わし|ならわし|ルール|規則|作法)(?:だ(?!った)|です|である|なのだ|になって|とされ|で、)/;
  const RE_MYRULE = new RegExp('(?:^|[、。　\\sがは])' + MEW + '(?:たち|達|ら)?の');
  const RE_THATRULE = /^[\s　]*(?:それが|これが|それは)、?(?:[^。、「」]{0,12}の)?(?:掟|おきて|決まり(?:ごと)?|きまり(?:ごと)?|しきたり|習わし|ならわし|風習|ルール|規則)(?:だ|だった|である|であった|です|でした|なのだ|なんだ|なのです|なの|じゃ|よ)(?:よ|ね|な|から)?[。！]?[\s　]*$/;
  const RE_RULEON = /(?:ならわし|習わし|しきたり|掟|おきて|決まり(?:ごと)?|きまり(?:ごと)?|言い伝え|いいつたえ|約束ごと|約束事|ルール|禁忌|風習)が、?(?:[^。、]{0,8})(?:ある|あった|あります|ありました|残って|伝わって|いくつか)[^。]{0,8}。?$/;
  // 「噛まれた人間は、半日で起き上がる。」：その世界のだれにでも当てはまる、今の形の文
  const RE_KINDOF = /^[\s　]*[^。、「」はが]{1,14}[たるいなのぬ](?:人間|者|人|家|魂|死者|赤子|子ども|子供|女|男|獣|魔物)は、[^。「」]{3,40}(?:[くぐすつぬぶむる]|ない)。$/; const RE_KINDNOT = /(?:てい|でい|てあ|であ|[^ぁ-ん]い|は、?い|も、?い|が、?い|に、?い|、あ|があ|もあ|てく|でく)る。$|(?:はい|もい|がい|てい|でい|て|で|は)ない。$/;
  // 名前のうしろに付いて、つながりを表す呼び方（「ヴィクトル兄上」）
  const KIN_HON = { 兄上: '兄', 姉上: '姉', 兄様: '兄', 姉様: '姉', 兄さま: '兄', 姉さま: '姉', 兄さん: '兄', 姉さん: '姉', 兄ちゃん: '兄', 姉ちゃん: '姉', にいさん: '兄', ねえさん: '姉', にいちゃん: '兄', ねえちゃん: '姉', お兄様: '兄', お姉様: '姉', お兄ちゃん: '兄', お姉ちゃん: '姉', 叔父さん: 'おじ', 叔母さん: 'おば', 伯父さん: 'おじ', 伯母さん: 'おば', 叔父上: 'おじ', 叔母上: 'おば', 叔父: 'おじ', 叔母: 'おば', 伯父: 'おじ', 伯母: 'おば' };
  // 自分の家族を呼ぶ言い方（「父上の」「母さんの」）。「ぼく」で語る話では、語り手の家族
  const KIN_MINE = /^(?:お?(?:父|母|兄|姉)(?:上|さん|様|さま|ちゃん)|親父|おやじ|おふくろ|お?(?:じい|ばあ)ちゃん|おじいさん|おばあさん|兄貴|姉貴|うちの(?:父|母|兄|姉|弟|妹|娘|息子))$/;
  // 生まれた順
  const ORD = { 長男: [1, 'm'], 次男: [2, 'm'], 二男: [2, 'm'], 三男: [3, 'm'], 四男: [4, 'm'], 五男: [5, 'm'], 六男: [6, 'm'], 長女: [1, 'f'], 次女: [2, 'f'], 二女: [2, 'f'], 三女: [3, 'f'], 四女: [4, 'f'], 五女: [5, 'f'], 末っ子: [99, ''], 末娘: [99, 'f'], 末弟: [99, 'm'], 末妹: [99, 'f'] };
  // 着ているもの（「メイド服の女」のように、だれかを見分けるために書いてあるときだけ）
  const WEAR = '(?:メイド服|執事服|作業服|作業着|白衣|制服|軍服|礼服|喪服|道着|袴|浴衣|着物|和服|背広|学ラン|セーラー服|ブレザー|ジャージ|ドレス|ワンピース|スーツ|ローブ|マント|外套|コート|鎧|甲冑|法衣|袈裟|修道服|エプロン|割烹着|つなぎ|パーカー|帽子|フード|頭巾|ベール|仮面|お面|眼帯|眼鏡|めがね|メガネ|サングラス)';
  const RE_WEAR = new RegExp('((?:(?:[一-龠]{1,3}(?:色の|い)|(?:黒|白|赤|青|紺)い?|[一-龠]{1,2}な|古びた|汚れた|よれよれの|ぼろぼろの|ぶかぶかの|立派な)、?)?' + WEAR + ')(?:姿)?(?:の|を(?:着た|まとった|羽織った|はおった|かぶった|被った|かけた|掛けた|つけた|着けた|着込んだ)|に身を包んだ|をかぶる|姿の)', 'g');
  const RE_WEAR2 = new RegExp('((?:[一-龠々ァ-ヴーぁ-ん]{1,6}(?:の|い|な|た))?(?:[一-龠々ァ-ヴー]{1,4}(?:色の|い|の))?' + WEAR + ')を、?(?:まだ|いつも|きちんと|きっちり|ゆるく|すっぽり)?、?(?:着|つけ|着け|かけ|掛け|かぶっ|被っ|羽織っ|はおっ|まとっ|しめ|締め|身につけ|身に着け|着込ん)(?:て|で)(?:いる|いた|い、|おり)', 'g');
  const RE_MACH = /([一-龠ァ-ヴー]{2,6}用)の(?:機体|人形|自動人形|機械人形|ロボット|アンドロイド|機械|人工知能)(?=だ|である|です|。|、|で)/g;
  const RE_BROW = /((?:真っ)?白い|太い|濃い|細い|長い|薄い|ふさふさの|りりしい|凛々しい|げじげじの|八の字の)眉(?!間|をひそ|を寄せ|をしか|をつり|を上げ|を下げ|根)/g;
  const RE_SKIN = /日に(?:焼けた|やけた)|日焼けした|よく焼けた(?=肌|顔|腕)|色白|色黒|浅黒い/g;
  const RE_SKILL = /([^。、「」\s　はがも]{1,8}?)の腕(?:が|は)、?(?:立つ|立ち|いい|良い|よい|確か|たしか|一流|抜群|すご|超一流)|([^。、「」\s　はもが]{1,10}?)(?:が|は)、?(?:とても|なかなか|誰より|だれより|すごく|本当に)?(?:うまい|上手い|巧い|うまく|達者)(?=。|、|し|ので|んだ|よ|の?だ|と評判|$)/g;
  const RE_SOFT = /([^。、「」\s　はがも]{1,8}?)に(?:は|も)?、?(?:めっぽう|とても|からきし|滅法|とんと)?、?(?:弱(?:い|く、|くて|かった)(?!ら)|(目がな(?:い|く|かった)))/g; const RE_CANT = /(?:(?:^|[、。　\sはも])(泳げ|踊れ|歌え)(ない|なかった|ません)|((?:字|文字|酒|お酒|肉|魚|料理|魔法|魔術|剣|車|馬|自転車|パソコン|言葉|計算)(?:が|は|も))(?:まったく|全く|一切|ほとんど|あまり)?(?:読めない|書けない|飲めない|食べられない|できない|出来ない|使えない|乗れない|話せない|喋れない))(?=。|、|し|ので|んだ|の[だで]|から|」|$)/g;
  const RE_APT = /(足|手先|耳|鼻|目|頭|記憶力|物覚え|勘|歌|字|運動神経|口)(?:が|は|も)、?(?:とても|誰より|だれより|人一倍|すごく|やけに|妙に)?(速い|早い|器用|いい|良い|よく利く|利く|よくきく|きく|切れる|回る|うまい|上手)(?=。|、|し|ので|んだ|の[だで]|から|だ|で|な?[一-龠ァ-ヴー]|」|$)/g;
  const RE_BORN = /((?:[一-龠々ァ-ヴーぁ-ん]{1,14}?))で(生まれ育っ|生まれた|生まれ、|生まれて|育っ)(?:た|て|、)?/g;
  const RE_WEAKONLY = /([^。、「」\s　]{1,12}?)(?:だけ|ばかり)は、?(?:どうにも|どうしても|昔から|からっきし|まるで|いまだに|ほんとうに|本当に)?、?(?:だめ|ダメ|駄目|無理|食べられな|飲めな|いただけな)/g;
  // 「好きなものは」「得意なことといえば」
  const RE_LIKE2 = /((?:好|す)きな(?:もの|物|こと|の|食べ物|食べもの|たべもの|飲み物|のみもの|科目|色|教科)|大?好物|趣味|特技|得意(?:な(?:もの|物|こと|の|科目|教科|分野|料理|魔法|技)|技|科目|教科|分野|料理|魔法)|(?:苦手|にがて)な(?:もの|物|こと|の|食べ物|食べもの|たべもの|科目|教科)|(?:嫌|きら)いな(?:もの|物|こと|の|食べ物|食べもの|たべもの|科目|教科))(?:と?いえば|と言えば|といったら|は|が)、?(?:なんといっても|何といっても|やはり|やっぱり)?、?((?:[^。、「」！？!?]{1,14}[とや]、){0,2}[^。、「」！？!?]{1,18}?)(?:くらい|ぐらい|だけ)?(?:だ(?!け)|である|です|だった|なの|らしい|で、|。|！|$)/g;
  const RE_FROM = /(?:^|[、。　\s「はもが])((?:[一-龠々ァ-ヴーぁ-ん]{1,12}?))(?:の出身|出身|生まれ(?!た|て|る|変|つき|ながら|落)|の生まれ|の出(?=だ|で|の|、|。|な[のん])|育ち)(?=だ|で|の|、|。|らしい|」|と|な[のん]|$)/g;
  const RE_BIRTH = new RegExp('(?:誕生日|生まれた日)(?:は|が|、|：|:)、?((?:' + NUM + ')月(?:' + NUM + ')日)|((?:' + NUM + ')月(?:' + NUM + ')日)(?:生まれ|が(?:誕生日|生まれた日)|に(?:生まれ|産まれ))', 'g');
  const RE_BIRTH2 = new RegExp('((?:' + NUM + ')月(?:' + NUM + ')日)(?:は|が)、?(?=[^。、「」]{1,14}の誕生日(?:だ|で|。|、))', 'g');
  const RE_PUT = /(首|頭|肩|腰|腕|背中|背|耳|胸|手首|足首|しっぽ|尻尾)に(?:は|も)?、?([^。、「」]{0,10}?)(スカーフ|マフラー|リボン|バンダナ|首輪|鈴|ネックレス|ペンダント|首飾り|耳飾り|ピアス|イヤリング|ベール|はちまき|鉢巻き?|包帯|腕章|花飾り|髪飾り|腕輪|えりまき|襟巻き?|手ぬぐい|てぬぐい|長剣|大剣|短剣|剣|刀|弓)を(?:まい|巻い|つけ|付け|着け|さげ|下げ|かけ|掛け|結ん|結び|むすん|差し|さし|差した|ぶら下げ|かぶ|垂ら|背負|帯び|佩|光らせ|して)/g;
  const RE_FUR = /((?:[一-龠]{1,3}色|[黒白赤茶]|真っ[黒白赤])(?:い|の)?)毛(?=の|並み|なみ|が|を)(?!の(?:服|靴|糸|布|もの))/g;
  const NONE = /^(?:なし|無し|無|ナシ|不明|未設定|未定|秘密|ひみつ|[？?ー―－-]+)$/;
  const RE_MIRROR = /鏡の(?:中|なか|向こう)(?:に|で|には|では|の)|(?:鏡|水面|ガラス窓?|窓)(?:に|へ)(?:は|も)?(?:映|写|うつ)/; const RE_MIRROR2 = /(?:鏡|鏡台|姿見)の(?:前|まえ)(?:に|へ|で)(?:立|座|すわ|腰)|(?:鏡|鏡台|手鏡|姿見)を(?:のぞ|覗|見る|見た|見て|みる|みた|みて)/;

  // 説明の文
  const DESC_NAME = /^[」』》】]?(?:とは|という|と(?:呼ばれ|よばれ|いわれ|言われ)|って(?:いう|言う|の?は))/;

  // ───── 用意 ─────
  const RE_KJ = /[一-龠々]/;
  /** docs … Gather.prepare の結果、R … Gather.settle の結果 */
  function start(docs, R) {
    const S = { docs, R, men: docs.map(() => []), all: docs.map(() => []), who: {}, facts: [], rels: [], desc: {}, world: [], lines: {}, call: {}, gender: {}, narr: [], anon: [], bind: {} };
    const put = (c, id) => { const a = c.at || []; for (let k = 0; k < a.length; k += 3) S.all[a[k]].push({ start: a[k + 1], end: a[k + 2], form: c.name, entryId: id, ids: [id] }); };
    R.people.forEach((g, i) => { g.id = 'p' + i; S.who[g.id] = g; g.cands.forEach((c) => put(c, g.id)); });
    [['places', 'l'], ['orgs', 'o'], ['things', 't'], ['creatures', 'b']].forEach(([k, z]) => R[k].forEach((c, i) => { c.id = z + i; S.who[c.id] = c; put(c, c.id); }));
    docs.forEach((d, no) => {
      const x = d.text; const a = S.all[no].sort((p, q) => p.start - q.start || q.end - p.end); const out = []; let last = -1;
      a.forEach((m) => {
        if (m.start < last) return; const g = S.who[m.entryId]; const next = x.slice(m.end, m.end + 10); const h = HON.exec(next); m.hon = h ? h[0] : '';
        m.dlg = d.a.inDialogue[m.start] === 1; m.after = next.slice(m.hon.length); const sj = SUBJ.exec(m.after); m.subj = sj ? sj[1] : TILL.test(m.after) ? 'も' : '';
        if (g.guard && g.guard.indexOf(m.form) >= 0 && !h) { // 「光」「空」のような名前は、人の動きのときだけ
          if (m.dlg ? !(/[「『、。！？\s　]$/.test(x.slice(Math.max(0, m.start - 1), m.start)) && /^[、。！？!?…」』]/.test(m.after)) : !(m.subj && W.HUMAN.test(x.slice(m.end, m.end + 26).split(/[。「\n]/)[0]))) return;
        }
        out.push(m); last = m.end;
      });
      S.all[no] = out; S.men[no] = out.filter((m) => m.entryId[0] === 'p');
    });
    shareOut(S); aliases(S); narrators(S); tags(S);
    const all = {}; const per = docs.map((d, no) => { const c = {}; S.men[no].forEach((m) => { if (!m.dlg && m.subj) { const w = m.subj === 'は' ? 1.5 : 1; c[m.entryId] = (c[m.entryId] || 0) + w; all[m.entryId] = (all[m.entryId] || 0) + w; } }); return c; });
    S.pov = docs.map((d, no) => { const c = per[no]; const l = Object.keys(all).sort((a, b) => ((c[b] || 0) * 3 + all[b]) - ((c[a] || 0) * 3 + all[a])).slice(0, 4); return d.narr ? [d.narr] : l; });
    // 物語ぜんたいの中心の人（いちばん多く動きが書かれている人。同じくらいなら、先に出てきた人）
    { const ids = Object.keys(all); let b = null; ids.forEach((id) => { if (!b || all[id] > all[b]) b = id; }); let f = null; S.men.some((l) => l.some((m) => { if (m.dlg || !m.subj) return false; f = m.entryId; return true; })); S.hero = f && b && f !== b && all[f] + 1.5 >= all[b] ? f : b; }
    return S;
  }

  /** 「真山」という名字の人が2人いるとき：直前に出てきた方の「真山」（まだ出ていなければ、次に出てくる方） */
  function shareOut(S) {
    const share = {}; S.R.people.forEach((g) => (g.shared || []).forEach((w) => { const l = S.R.people.filter((h) => h === g || h.cands.some((c) => c.parts && c.parts.indexOf(w) >= 0)).map((h) => h.id); if (l.length > 1) share[w] = l; }));
    const ws = Object.keys(share); if (!ws.length) return; const seq = []; S.men.forEach((l) => l.forEach((m) => seq.push(m))); const to = (m, id) => { m.entryId = id; m.ids = [id]; };
    ws.forEach((w) => {
      const set = new Set(share[w]); let told = null; let last = null; const wait = [];
      seq.forEach((m) => { if (m.form === w) { if (told || last) to(m, told || last); else wait.push(m); return; } if (!set.has(m.entryId)) return; last = m.entryId; if (!m.dlg) told = last; wait.splice(0).forEach((z) => to(z, last)); });
      share[w].forEach((id) => { const g = S.who[id]; const has = seq.some((m) => m.entryId === id && m.form === w); const i = g.forms.indexOf(w); if (has && i < 0) g.forms.push(w); else if (!has && i >= 0 && g.forms.length > 1) g.forms.splice(i, 1); });
    });
    firsts(S);
  }
  const firsts = (S) => { const f = {}; S.men.forEach((l, no) => l.forEach((m) => { if (!f[m.entryId]) f[m.entryId] = { ch: no, pos: m.start }; })); Object.keys(f).forEach((id) => { const g = S.who[id]; if (g.first && (g.shared || g.forms.length > 1)) g.first = f[id]; }); };
  /** もう1つの名前（「健吾。ゲームの中では、ケンという名前になっている」）は、同じ人としてあつかう */
  const RE_ALIAS = /^[」』]?(?:という(?:名前|名|呼び名|あだ名|通り名|通称|偽名|芸名|源氏名)(?:に|で|を|だ|が)|と(?:呼ばれて|よばれて)いる)/;
  function aliases(S) {
    S.alias = []; S.docs.forEach((d, no) => S.men[no].forEach((m) => {
      if (m.dlg || m.subj) return; const g = S.who[m.entryId]; if (!g || g.forms.length !== 1 || !g.first || g.first.ch !== no || g.first.pos !== m.start || !RE_ALIAS.test(d.text.slice(m.end + m.hon.length, m.end + m.hon.length + 16))) return;
      const from = d.text.lastIndexOf('\n', m.start) + 1; const l = S.men[no].filter((q) => !q.dlg && q.entryId !== m.entryId && q.start >= from && q.start < m.start); const to = l.filter((q) => q.subj === 'は').pop() || l.pop(); if (!to) return; S.bind[m.entryId] = to.entryId; S.alias.push([m.entryId, to.entryId]);
    })); if (S.alias.length) S.men.concat(S.all).forEach((l) => l.forEach((m) => { if (S.bind[m.entryId]) { m.entryId = S.bind[m.entryId]; m.ids = [m.entryId]; } }));
  }

  /** 「隊長」「父上」と呼ばれる人が、だれなのか（1人に決まるときだけ） */
  const CALLW = W.TITLE.concat(['先生', '師匠', '親方', '大将', '殿下', '陛下', '閣下', '姫様', '王子様', '王様', '若様', '若', '旦那様', '旦那', '奥様', '先輩', 'マスター', 'リーダー', 'キャプテン', 'ボス', 'シスター', '親分', '校長先生', '神父様', '社長さん', '店長さん', '大家さん', '刑事さん', '女将さん', '坊ちゃま', '坊ちゃん', '坊っちゃん', 'お嬢様', 'お嬢さん', 'お嬢'], Object.keys(W.KIN).filter((k) => KIN_MINE.test(k)));
  const RE_CALLW = new RegExp('(?:^|[、。！？!?…　])(?:(?:はい|ええ|いえ|いや|うん|おい|ねえ|なあ|あの|あっ|えっ|ああ|おお|おはよう|お?ありがとう)(?:ございます)?、?)?(' + W.alt(Array.from(new Set(CALLW))) + ')(?=[、。！？!?…ーっ～〜」』]|$)', 'g');
  const RE_TAGB = new RegExp('(' + W.alt(Array.from(new Set(CALLW.concat(Object.keys(W.KIN))))) + ')(?:の|、)?$');
  const tagOf = (w) => { if (W.KIN[w]) return 'K:' + W.KIN[w]; const b = W.beastOf(w); return b ? 'B:' + b : w.replace(/(?:様|さま|さん|先生)$/, '') || w; };
  const RE_BEASTB = new RegExp('((?:[一-龠ぁ-ん]{0,2})' + W.BEAST + ')の$'); const RE_KINNAME = new RegExp('^(?:は|が)、?[^。、「」]{0,10}?(' + W.alt(Object.keys(W.KIN).filter((k) => k.length > 1)) + ')の名(?:前)?(?:だ|で|。)');
  function tags(S) {
    const T = new Map(); const put = (w, id) => { if (!w) return; const k = tagOf(w); if (!T.has(k)) T.set(k, new Set()); T.get(k).add(id); };
    S.R.people.forEach((g) => g.cands.forEach((c) => { Object.keys(c.titles || {}).forEach((t) => put(t, g.id)); Object.keys(c.roles || {}).forEach((t) => put(t, g.id)); Object.keys(c.hons || {}).forEach((t) => { if (/先生|師匠|殿下|陛下|閣下|先輩/.test(t)) put(t, g.id); }); }));
    S.docs.forEach((d, no) => S.men[no].forEach((m) => { const r = RE_TAGB.exec(d.text.slice(Math.max(0, m.start - 8), m.start)); if (r) put(r[1], m.entryId); const b = RE_BEASTB.exec(d.text.slice(Math.max(0, m.start - 9), m.start)); if (b) put(W.beastOf(b[1]) ? b[1] : '', m.entryId); const n = RE_KINNAME.exec(d.text.slice(m.end + m.hon.length, m.end + m.hon.length + 30)); if (n) put(n[1], m.entryId); }));
    { const INV = { 孫: ['祖父', '祖母'], 娘: ['父', '母'], 息子: ['父', '母'], 弟: ['兄', '姉'], 妹: ['兄', '姉'] }; const all = S.docs.map((d) => d.text).join('\n'); const has = (w) => ({ 祖父: /祖父|じいちゃん|じいさん|じい様/, 祖母: /祖母|ばあちゃん|ばあさん|ばあ様/, 父: /父/, 母: /母/, 兄: /兄/, 姉: /姉/ }[w]).test(all);
      S.docs.forEach((d, no) => { if (d.narr) return; S.men[no].forEach((m, k) => {
        if (m.dlg) return; const r = RE_TAGB.exec(d.text.slice(Math.max(0, m.start - 8), m.start)); const inv = r && INV[W.KIN[r[1]]]; if (!inv) return; let y = null; for (let i = k - 1; i >= 0 && !y; i--) { const p = S.men[no][i]; if (m.start - p.start > 420) break; if (!p.dlg && p.entryId[0] === 'p' && p.entryId !== m.entryId && /^[はも]$/.test(p.subj)) y = p.entryId; } if (!y) return;
        const g = K.sexFrom(S, y); const w = inv.filter((z, i) => (g ? (g === 'm') === (i === 0) : true) && has(z)); if (w.length === 1 && !(T.get('K:' + w[0]) || new Set()).size) put(w[0], y);
      }); }); }
    S.tags = T; S.called = (w) => called(S, w); S.tagged = (w) => { const s = T.get(tagOf(w)); return !!s && s.size > 1; };
    S.callw = (t, f) => { let m; RE_CALLW.lastIndex = 0; while ((m = RE_CALLW.exec(t)) !== null) { const id = called(S, m[1]); if (id) f(id, m.index); } };
  }
  const called = (S, w) => { const s = S.tags.get(tagOf(w)); return s && s.size === 1 ? s.values().next().value : null; };

  /** 「ぼく」「わたし」で語る話の、語り手はだれか */
  const SELF_N = new RegExp('(?:^|[、。　\\s「（]|そして|また|つまり|しかし|だが|この)' + MEW + '(?:は|、|こと|こそ、?|の名(?:前)?は、?|の名(?:前)?を、?|は名を|の本名は、?)[^。「」\\nにをがでとへもはて]{0,14}$');
  const SELF_A = new RegExp('(?:^|[、。　\\s（]|そして|また|つまり|しかし|だが|この)' + MEW + '(?:、|こと、?|――|──)$');
  const NAME_N = /(?:^|[、。　\s（])(?:プレイヤー名|キャラクター名|キャラ名|本名|あだ名|名前|名)は、?$/;
  const NAME_OK = /^(?:だ|です|である|と(?:いう|いい|申|言)|じゃ|。|、|」|』|！|!|っていう|って)/;
  /** 「おやじだ。名はボルグというらしい」：ほかの人の名前を言っている */
  function aboutOther(S, no, x, m) {
    if (/^という(?:らしい|そうだ|ことだ|のだそう|のだという|話だ)|^と(?:いう|言う)(?:らしい|そう)|^(?:らしい|だそう|だという)/.test(m.after)) return true;
    const p = x.lastIndexOf('\n', m.start) + 1; const t = x.slice(p, m.start); if (new RegExp('(?:^|[、。　\\s])' + MEW + '(?:は|が|も|の)').test(t)) return false;
    return S.men[no].some((q) => q !== m && q.start >= p && q.start < m.start) || new RegExp('(?:' + MALE + '|' + FEMALE + '|' + NEUTER + '|' + W.ROLE_END + '|彼女|彼)(?:だ|だった|である|であった|です|でした|が|は)').test(t);
  }
  /** 「私は…」が一部にかたまっていて、ほかは名前で書かれた人の動きなら、その人の心の声（語り手ではない） */
  function onlyVoice(S, no, w, n) {
    if (!w || n.narrChars < 1200) return false; const d = S.docs[no]; const B = 12; const len = d.text.length; const b = new Uint8Array(B); let i = -1; while ((i = d.text.indexOf(w, i + 1)) >= 0) if (!d.a.inDialogue[i]) b[Math.min(B - 1, Math.floor(i * B / len))] = 1;
    if (b.reduce((p, q) => p + q, 0) / B >= 0.42) return false; const act = {}; const seen = {}; S.men[no].forEach((m) => { if (!m.dlg && /^[はがも]$/.test(m.subj)) { act[m.entryId] = (act[m.entryId] || 0) + 1; (seen[m.entryId] = seen[m.entryId] || new Set()).add(Math.floor(m.start * B / len)); } });
    return Object.keys(act).some((id) => act[id] >= 5 && seen[id].size >= 5);
  }
  const RE_MIND = /(?:と|を)(?:思っ|思う|考え|感じ|信じ)|気がし|気づい|気付い|気がつい|気が付い|わかっ|分かっ|知っ|思い出し|胸が/;
  const RE_INBOOK = /(?:ゲーム|小説|物語|漫画|マンガ|アニメ|原作|作中|シナリオ|ラノベ|本)の(?:中の)?[^。、]{0,14}(?:悪役|令嬢|令息|主人公|ヒロイン|キャラ|登場人物|脇役|モブ|ライバル|当て馬|ヒーロー|ラスボス|敵役)/;
  function narrators(S) {
    const groups = new Map();
    const tot = {}; let chars = 0; const ns = S.docs.map((d) => { const n = Con.detectNarrator(d.text, d.a); chars += n.narrChars; if (n.pronoun) tot[n.pronoun] = (tot[n.pronoun] || 0) + n.count; return n; });
    S.docs.forEach((d, no) => { const n = ns[no]; const w = n.pronoun; d.first = (n.kind === 'first' || (w && n.count && tot[w] >= 2 && tot[w] * 1000 / Math.max(1, chars) >= 1.2)) && !onlyVoice(S, no, w, n) ? w : ''; if (d.first) { if (!groups.has(d.first)) groups.set(d.first, []); groups.get(d.first).push(no); } });
    groups.forEach((nos, word) => {
      const pt = {}; const own = {}; const acts = {}; nos.forEach((no) => S.men[no].forEach((m) => { if (!m.dlg && /^[はがも]$/.test(m.subj)) acts[m.entryId] = (acts[m.entryId] || 0) + 1; }));
      nos.forEach((no) => {
        const x = S.docs[no].text; const mine = {};
        S.men[no].forEach((m) => {
          const pre = x.slice(Math.max(0, m.start - 24), m.start); let v = 0;
          if (!m.dlg) {
            if ((SELF_N.test(pre) && NAME_OK.test(m.after)) || (SELF_A.test(pre) && /^(?:は|が|も|、)/.test(m.after))) v = 8; else if (NAME_N.test(pre) && NAME_OK.test(m.after)) v = aboutOther(S, no, x, m) ? -2 : 5; else v = m.subj ? (RE_INBOOK.test(x.slice(m.end, m.end + 60).split(/[。\n]/)[0]) ? 1.5 : -2.5) : -0.4;
          } else if (/[「『、。！？!?…\s　]$/.test(pre) && /^[、。！？!?…―ー～〜」』]/.test(m.after)) v = 1.2; else if (m.hon) v = 0.3;
          if (v >= 5 && (acts[m.entryId] || 0) > 3 + nos.length) v = -2; mine[m.entryId] = (mine[m.entryId] || 0) + v; if (v >= 5) own[no] = m.entryId;
        });
        Object.keys(mine).forEach((k) => { pt[k] = (pt[k] || 0) + Math.max(-8, Math.min(8, mine[k])); });
      });
      const best = Object.keys(pt).sort((a, b) => pt[b] - pt[a]); const top = best[0]; const ok = top && pt[top] >= 1.2 && (!best[1] || pt[top] > pt[best[1]] * 1.15 || pt[top] - pt[best[1]] >= 1);
      nos.forEach((no) => {
        let id = own[no] || (ok ? top : null); const d = S.docs[no]; if (!id) { // 名前が分からない語り手：「語り手（おれ）」として、1枚にまとめる
          id = 'p-' + word; if (!S.who[id]) { const g = { id, name: '語り手（' + word + '）', forms: [], cands: [], n: 0, sure: true, first: { ch: no, pos: 0 }, nameless: true }; S.R.people.push(g); S.who[id] = g; } d.narr = id; d.narrSure = 1; S.narr.push({ no, id, word, nameless: true }); return; } d.narr = id; d.narrSure = own[no] || pt[top] >= 3 ? 1 : 0.7;
        S.narr.push({ no, id, word });
      });
    });
    // 「ぼく」が1度も出てこない話も、ほかの話がみな同じ人の語りなら、その人が語っている
    const by = {}; S.narr.forEach((r) => { (by[r.id] = by[r.id] || []).push(r); }); const main = Object.keys(by).sort((p, q) => by[q].length - by[p].length)[0]; if (!main || by[main].length * 2 < S.docs.length) return;
    S.docs.forEach((d, no) => {
      if (d.narr || ns[no].narrChars < 1 || ns[no].count) return; const own = S.men[no].filter((m) => !m.dlg && /^[はがも]$/.test(m.subj)); if (own.some((m) => m.entryId === main || RE_MIND.test(d.text.slice(m.end, m.end + 60).split(/[。\n]/)[0]))) return;
      d.narr = main; d.narrSure = 0.6; S.narr.push({ no, id: main, word: by[main][0].word, carried: true });
    });
  }

  // ───── 事実を足す ─────
  const RE_RACE1 = new RegExp('^(?:' + W.RACES + ')$');
  function put(S, id, key, val, norm, sure, no, s, e, more) {
    if (key === 'role') val = val.replace(/^[^、。]{1,12}(?:髪|瞳|眼|肌|ひげ|髭|[いなのた]目)の(?=.{2})/, ''); // 「ピンクの髪の男爵令嬢」：髪のことは、髪の欄に出る
    if (!id || (key === 'role' && RE_RACE1.test(val))) return; S.facts.push(Object.assign({ id, key, val, norm, sure: Math.max(0.2, Math.min(1, sure)), ch: no, s, e }, more || {}));
  }

  /** 「長い金髪」「縁なしの眼鏡」：言葉 i の前にかかっている、かざりの言葉 */
  function adorn(C, str, i, headAt, max) {
    let k = i; const parts = [];
    while (k > 0) {
      const p = C[k - 1]; const l = p.brk ? '' : link(p); const own = p.ent || (p.kind === 'n' && J.isPerson(p));
      if (l && !own) { parts.unshift([p.s, p.e]); k--; continue; }
      if (!p.brk && k !== i && C[k].kind === 'v' && /^(?:短|長|細|高|低|きつ|ゆる|軽|太)$/.test(p.c) && /^く$/.test(p.t)) { parts.unshift([p.s, p.e]); k--; continue; } // 「短く切った」
      // 「肩で切りそろえた」の「肩で」
      if (!p.brk && k < i + 1 && k !== i && (C[k].kind === 'v') && p.kind === 'n' && !p.x && !own && /^(?:に|で|を|が|と|から|まで|の)$/.test(p.p)) { parts.unshift([p.s, p.e]); k--; continue; }
      break;
    }
    let from = parts.length ? parts[0][0] : C[i].s; if (max) while (parts.length && headAt - from > max) { parts.shift(); from = parts.length ? parts[0][0] : C[i].s; }
    return { from, text: str.slice(from, headAt), k: parts.length };
  }
  /** この言葉（の並び）がかかる、いちばん近い「もの」の言葉 */
  function headOf(C, i) { const l = J.headsFrom(C, i); return l.length ? l[0] : null; }
  const BODYISH = /(?:体|体つき|身体|体格|姿|影|人影|後ろ姿|顔|顔立ち|顔つき|横顔|頭|目|瞳|眼|目元|口元|頬|額|肌|手|腕|足|脚|肩|胸|背中|首|耳|髪|笑顔|表情|印象|雰囲気|声|男|女|人|子|娘|奴|者|風貌|容貌|容姿|見た目|外見|格好|いでたち|美貌)$/;
  function aims(C, i) {
    let j = i; let g = 0;
    while (g++ < 5) {
      const c = C[j]; const n = C[j + 1]; if (!n) return null; const l = link(c);
      if (!l) { if (!c.brk && c.kind === 'n' && !c.x && /^(?:の|が|を|に|で|と)?$/.test(c.p) && (n.kind === 'v' || n.x) && link(n) === 'rel') { j++; continue; } return null; }
      j++; if (/^誕生日$/.test(n.c)) return null; if (n.kind === 'n' && !n.ent && /^(?:な|かな|やかな|らかな|的な|げな)$/.test(n.t)) continue; if (n.kind === 'n') { if (n.ent) return n.ent[0] === 'p' || n.ent[0] === 'a' ? null : n; if (RE_BEASTN.test(n.c) && /^(?:を|に|と|へ|から|より)/.test(n.t)) return n; if (J.isPerson(n) || RE_ANON.test(n.c) || BODYISH.test(n.c)) return null; return n; }
    }
    return null;
  }
  function profile(C, i) {
    let j = i; let g = 0;
    while (j > 0 && g++ < 6) { const p = C[j - 1]; if (p.brk === '。') return null; if (!p.brk) { if (link(p) && !p.ent) { j--; continue; } return null; } if (p.t || p.x) return null; if (p.ent) return p.ent[0] === 'p' ? { id: p.ent, sure: 0.95, how: 'pos' } : null; if (p.kind !== 'n') return null; j--; }
    return null;
  }
  const RE_BEAST = /(?:鳥|鷺|烏|鴉|鷹|鷲|鶴|馬|犬|猫|牛|羊|山羊|兎|狐|狸|狼|熊|虎|獅子|鹿|猿|鼠|蛇|竜|龍|魚|虫|獣|魔物|魔獣|怪物|人形|像|仏像|彫像|石像|月|星|神|鬼|天使|悪魔|写真|肖像|肖像画)$/;
  /** 「鷺の眼」「人形の髪」のように、ほかのものの体のことを書いている */
  function foreign(C, i, n) { for (let k = i - n; k < i; k++) { const c = C[k]; if (c && c.kind === 'n' && !c.ent && c.t === 'の' && RE_BEAST.test(c.c)) return true; } return false; }
  const colors = (s) => Array.from(Con.colorGroupsIn(s)).sort().join('・');

  // ───── 地の文（と台詞）の1文から、人物について書いてあることを拾う ─────
  /** 「いちごのジャムと、雨の音」→ 2つに分ける（「猫と遊ぶこと」は、分けない） */
  function splitList(v) { let l = v.split(/[とや]、/); if (l.length === 1 && !/(?:こと|とき|の)$/.test(v)) { const m = /^([^とや]{2,10})[とや]([^とや]{2,10})$/.exec(v); if (m && /[一-龠ァ-ヴー々]$/.test(m[1]) && /[一-龠ァ-ヴー々ぁ-ん]$/.test(m[2]) && !/[うくすつぬむるたて]$/.test(m[2])) l = [m[1], m[2]]; } return l.map((w) => w.trim()).filter(Boolean); }
  /** X = { S, no, str, base, C, own(i, opt) → {id, sure}|null, sure, dlg } */
  function readFacts(X) {
    const { S, no, str, base, C } = X; const all = (re) => { const o = []; let m; re.lastIndex = 0; while ((m = re.exec(str)) !== null) { o.push(m); if (!m[0]) re.lastIndex++; } return o; };
    const q = (m) => [base + m.index, base + m.index + m[0].length];
    const add = (i, key, val, norm, sure, m, opt, more) => { if (aims(C, i)) return null; const o = X.own(i, opt); if (!o) return null; put(S, o.id, key, val, norm, sure * o.sure * X.sure, no, base, base + str.length, Object.assign({ at: q(m)[0] }, more)); return o; };

    // 年齢
    all(RE_AGE).forEach((m) => {
      const s = m.index; const e = s + m[0].length; const af = str.slice(e); const be = str.slice(0, s); if (m[3] === 'はたち' && /[一-龠々ァ-ヴーぁ-ん]$/.test(be) && !/[のはもうだで]$/.test(be)) return;
      if (/^(?:年?[上下]|違い|ちがい|離れ|差|年長|年少|の差|も(?:上|下|年|若|離)|ほど(?:上|下|年|若|離)|ばかり(?:上|下|年|若)|くらい(?:上|下|年)|若返|若い|若く|老け|児|未満|以[上下])/.test(af) || /[一-龠]$/.test(be) && /(?:満|数|当)$/.test(be) === false && /(?:第|約)$/.test(be) === false && /[年月日回]$/.test(be)) return;
      if (/^(?:に(?:なる|なれ|なっ(?:たら|ても)|なるまで)|まで|未満|から)/.test(af) && !/今年(?:で)?、?$/.test(be) && !/^に(?:なる|なった)(?:ばかり)?(?:の|息子|娘|少|子|男|女|[一-龠ァ-ヴ])/.test(af)) return;
      const past = /^(?:の(?:とき|時|頃|ころ|春|夏|秋|冬|誕生日|年)|ごろ|頃|ころ|にして)/.test(af) || /^で(?![、。もはあす]|し[たょ])/.test(af);
      const n1 = m[3] ? 20 : toNum(m[1]); if (!Number.isFinite(n1) || n1 > 5000) return;
      if (past && !(/^の誕生日/.test(af) && (/(?:今日|きょう|本日|明日|あした|あす)(?:は|が|で)[^。]{0,12}$/.test(be) || /^の誕生日を、?(?:迎え|むかえ|祝)/.test(af)))) return; if (/(?:数えれば|数えると|数えたら|換算(?:すれば|すると|したら)|としたら|とすれば|だったら|ならば)、?[^。、]{0,6}$/.test(be)) return;
      const seems = /(?:人間(?:で|に)(?:いえば|言えば|いうと|たとえれば)|見た目|見かけ|外見|見たところ|どう見ても|せいぜい|見積もっ|見た感じ|年の頃|年のころ|年頃は|おそらく|たぶん|多分)[^。]*$/.test(be) || /^(?:くらい|ぐらい|ほど|前後|そこそこ|か、|だろう|かもしれ|に(?:しか)?見え|といった|らしい|と(?:いった|見)|なのに)/.test(af);
      add(chunkAt(C, s), 'age', (seems && !/ほど|くらい/.test(af.slice(0, 3)) ? '見た目は' : '') + m[0] + ((/^(?:くらい|ぐらい|ほど|前後|そこそこ)/.exec(af) || [''])[0]), n1, seems ? 0.7 : 1, m, null, { seems });
    });
    // 「今年で八十九になる」「二十六になった千鶴」
    all(RE_KOTOSHI).forEach((m) => { const n = toNum(m[1]); if (!(n >= 1 && n <= 130)) return; const o = X.own(chunkAt(C, m.index + m[0].length - 1), { pred: true }) || X.own(chunkAt(C, m.index + m[0].length - 1)); if (o) put(S, o.id, 'age', m[1], n, 0.92 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    all(RE_NATTA).forEach((m) => { const n = toNum(m[1]); if (!(n >= 3 && n <= 130)) return; const h = C[chunkAt(C, m.index + m[0].length - 1) + 1]; if (h && h.ent && h.ent[0] === 'p' && h.s === m.index + m[0].length) put(S, h.ent, 'age', m[1], n, 0.9 * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    all(RE_NOWN).forEach((m) => { const n = toNum(m[1]); if (!(n >= 4 && n <= 130)) return; const i = chunkAt(C, m.index + m[0].indexOf(m[1])); const o = X.own(i, { pred: true }) || X.own(i); if (o && (m[2] || o.how === 'subj')) put(S, o.id, 'age', m[1], n, (m[2] ? 0.92 : 0.8) * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    all(RE_TSU).forEach((m) => { const i = chunkAt(C, m.index); if (!/(?:^|[、。　\s「（はもでう])$/.test(str.slice(0, m.index))) return; { const h = /^に(?:なった|なる)(?=[一-龠々ァ-ヴー])/.test(str.slice(m.index + m[0].length)) && C[i + 1]; if (h && !h.ent && !J.isPerson(h) && !RE_ANON.test(h.c)) return; } const o = X.own(i); if (!o) return; put(S, o.id, 'age', m[0].replace('十', 'とお'), toNum({ 一つ: '一', 二つ: '二', 三つ: '三', 四つ: '四', 五つ: '五', 六つ: '六', 七つ: '七', 八つ: '八', 九つ: '九' }[m[1]] || m[1]), 0.95 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    all(RE_DAI).forEach((m) => { if (/[第数十]$/.test(str.slice(0, m.index)) || /^(?:目|の頃|のころ|のとき|の時)/.test(str.slice(m.index + m[0].length))) return; add(chunkAt(C, m.index), 'age', m[0].replace(/^の/, ''), toNum(m[1] || m[3]) + 5, 0.85, m, null, { about: true }); });
    all(RE_NEN).forEach((m) => { const n = toNum(m[1]); if (!(n >= 3 && n <= 130)) return; const z = str.slice(m.index + m[0].length); add(chunkAt(C, m.index + m[0].length - 1), 'age', (/人間で/.test(m[0]) ? '人間でいえば' : '') + m[1] + (/^(?:ほど|くらい|ぐらい|前後|ばかり)/.exec(z) || [''])[0], n, /^(?:ほど|くらい|ぐらい|前後|か)/.test(z) ? 0.8 : 0.95, m); });
    all(RE_JU).forEach((m) => { const n = toNum(m[1]); if (!(n >= (/^子/.test(m[3]) ? 4 : 8) && n <= (/^子/.test(m[3]) ? 19 : 40))) return; const i = chunkAt(C, m.index + m[0].length - 1); const o = X.own(i, { pred: true }) || X.own(i); if (o) put(S, o.id, 'age', m[1], n, 0.9 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    all(RE_OVER).forEach((m) => { const n = toNum(m[1]); if (!(n >= 20 && n <= 100)) return; const i = chunkAt(C, m.index + m[0].indexOf(m[1])); const o = X.own(i, { pred: true }) || X.own(i); if (o) put(S, o.id, 'age', m[1] + '過ぎ', n, 0.85 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0], about: true }); });
    all(RE_LIVED).forEach((m) => { const n = toNum(m[1]); if (n < 100) return; add(chunkAt(C, m.index), 'age', m[1] + '年' + (/生きてきた|生きてき/.test(m[0]) ? '生きてきた' : '生きている'), n, 0.9, m, null, { lived: true }); });

    // 着ているもの
    all(RE_WEAR).forEach((m) => { const last = chunkAt(C, m.index + m[0].length - 1); const h = headOf(C, last); if (!h || !(h.ent && h.ent[0] === 'p' || J.isPerson(h) || RE_ANON.test(h.c))) return; const p = str.slice(h.s, h.e); if (/^(?:人々|人たち|男たち|女たち|者たち|学生たち|生徒たち)/.test(p)) return; add(last, 'looks', m[1].replace('、', ''), m[1].replace(/^.*?(?:い|の|な|た)、?/, ''), 0.85, m, null, { wear: true }); const job = /(メイド|執事|看護師|シスター)服$|(割烹着)$/.exec(m[1]); if (job && job[1]) add(last, 'role', job[1], job[1], 0.75, m); });
    // 出身・誕生日
    all(RE_FROM).forEach((m) => { const w = m[1].replace(/^.*(?:は|が|も|、)/, ''); if (!w || w.length > 10 || /^(?:昨日|今日|明日|今|昔|同じ|この|その|あの|どこ|ここ|そこ|私|僕|俺|みな|皆|早|遅|先|後|お|一人|二人|年|月|日|春|夏|秋|冬|.*(?:年|月|日|時代|組|番))$/.test(w) || /[うくすつぬむるたて]$/.test(w)) return; add(chunkAt(C, m.index + m[0].indexOf(m[1])), 'from', w + (/育ち$/.test(m[0]) ? '育ち' : /出身$/.test(m[0]) ? '出身' : 'の生まれ'), w, 0.9, m); });
    all(RE_BIRTH).forEach((m) => { const v = m[1] || m[2]; add(chunkAt(C, m.index), 'birth', v, v, 0.95, m); });
    all(RE_BIRTH2).forEach((m) => { const i = chunkAt(C, m.index + m[0].length - 1); const c = C[i]; const p = c && c.ent ? c : C[i - 1]; const h = [c, C[i + 1], p].find((z) => z && z.ent && z.ent[0] === 'p'); if (h && /の誕生日$|誕生日/.test(str.slice(h.s, h.s + 24))) put(S, h.ent, 'birth', m[1], m[1], 0.95 * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    all(RE_LIKE2).forEach((m) => { const v = m[2].replace(/^(?:の|は)/, '').trim(); if (!v || /^(?:何|なに|何か|ない|なかっ|特に|とくに|それ|これ|あれ|秘密|誰|だれ|どれ|いろいろ|色々|たくさん|別|違)/.test(v) || /[？?]/.test(str.slice(m.index + m[0].length, m.index + m[0].length + 1)) || /(?:では|じゃ)な/.test(str.slice(m.index + m[0].length - 2, m.index + m[0].length + 3))) return; const key = /苦手|にがて/.test(m[1]) ? 'weak' : /嫌い|きらい/.test(m[1]) ? 'hate' : /得意|特技/.test(m[1]) ? 'good' : 'like'; const i = chunkAt(C, m.index); const o = X.own(i, { part: true }) || X.own(i, { like: true }); if (o) splitList(v).forEach((w) => put(S, o.id, key, w, w, 0.92 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] })); });

    // 背丈
    const tall = (m, val, n) => { const be = str.slice(Math.max(0, m.index - 16), m.index); const af = str.slice(m.index + m[0].length, m.index + m[0].length + 10); const near = /(?:身長|背丈|上背|身の丈|背)(?:は|が|も|の高さ)?[^。]{0,10}$/.exec(be); if (!near && !/^(?:も|は|を|近い|ほど|くらい|ある|超|あまり|に(?:近い|届)|の)[^。、]{0,6}(?:長身|身長|背丈|大男|巨体|巨漢|巨躯|男|女)/.test(af)) { if (!(n >= 80 && n <= 260 && /^(?:も|は|近く|ほど|くらい|以上)?(?:ある|あった|あり|だ。|だった|です|で、)/.test(af))) return; const o = X.own(chunkAt(C, m.index), { pred: true }); if (!o || o.how !== 'subj' || !/^[pa]/.test(o.id)) return; put(S, o.id, 'height', val, n, 0.85 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] }); return; } const i = near ? chunkAt(C, m.index - be.length + near.index) : chunkAt(C, m.index); add(i, 'height', val, n, 1, m); };
    all(RE_CM).forEach((m) => tall(m, m[1] + 'センチ', toNum(m[1])));
    all(RE_M).forEach((m) => { if (m[3]) tall(m, m[0], Math.round(toNum(m[3]) * 30.3 + (m[4] ? toNum(m[4]) * 3.03 : 0))); else tall(m, m[0], Math.round(toNum(m[1]) * 100 + (m[2] ? toNum(m[2]) : 0))); });
    all(RE_BUILD).forEach((m) => {
      const i = chunkAt(C, m.index); const last = chunkAt(C, m.index + m[0].length - 1); let h = headOf(C, last); while (h && !h.ent && !J.isPerson(h) && /髪|毛$|瞳|目$|顔|肌/.test(h.c) && link(h) === 'の' && h.next) h = h.next; if (h && !h.ent && !J.isPerson(h) && !/(?:体|体つき|身体|体格|姿|影|人影|後ろ姿|シルエット|肩|肩幅|胸板|腕|背中|男|女|人|子)$/.test(h.c)) return; if (/^(?:く(?:ない|見え|なっ|なり)|さ)/.test(str.slice(m.index + m[0].length))) return;
      add(last, 'build', W.BUILD[m[1]], W.BUILD[m[1]], 0.9, m);
    });

    // 髪
    all(RE_HAIR).forEach((m) => {
      const s = m.index; const e = s + m[0].length; const i = chunkAt(C, s); const c = C[i]; const af = str.slice(e); if (/^(?:一本|色(?!は|が|の|を))/.test(af) || /間一$/.test(str.slice(0, s))) return;
      const ad = adorn(C, str, i, s, 18); let pre = str.slice(ad.from, s).replace(/^[、\s　]+/, ''); if (c.s < s && ad.from === c.s) pre = str.slice(c.s, s);
      if (foreign(C, i, ad.k)) return; if (HAIR_TMP.test(pre)) { const cs = /((?:[一-龠ぁ-んァ-ヴー]{1,6})(?:色の|い))$/.exec(pre); pre = cs && colors(cs[1]) && !HAIR_TMP.test(cs[1]) ? cs[1] : ''; }
      pre = pre.replace(/^(?:小柄|大柄|細身|長身|背の高い|背の低い|華奢|きゃしゃ|色白|若い|幼い|美しい|見事な|きれいな|綺麗な|痩せた|やせた|太った)(?:な|の|で)?、?/, ''); const whole = pre + m[0]; const col = colors(whole.replace(/白髪(?:交|ま)じり/, '白')); let val = ''; let norm = '';
      if (m[1] || col || HAIR_STYLE.test(pre)) { val = whole; norm = col || m[0]; }
      if (aims(C, i)) return; const o = X.own(i, { part: true }); if (!o) return; const sure = o.sure * X.sure;
      if (val) put(S, o.id, 'hair', val, norm, sure, no, base, base + str.length, { at: base + s });
      if (/^に(?:は|も)?、?(?:ところどころ|だいぶ|少し|すこし|わずかに|かなり)?、?白(?:い(?:もの|物|毛)|髪|髪の?もの)が、?(?:だいぶ|少し|すこし)?(?:混じ|まじ|交じ|目立)/.test(af)) { put(S, o.id, 'hair', '白髪まじりの髪', '白', sure * 0.95, no, base, base + str.length, { at: base + s }); return; }
      if (!val || !col) { // 髪は黒い・髪が長い
        const p = /^(?:の?色)?(?:は|が|も)、?([^。、「」]{1,18})/.exec(af); if (p && !HAIR_TMP.test(p[1])) {
          const pc = /((?:真っ)?[黒白赤青]い?|[一-龠ァ-ヴー]{1,4}色|金|銀|栗色|茶)/.exec(p[1]); const pcol = colors(p[1]);
          if (pcol && pc) { const w = /[黒白赤青]い?$/.test(pc[1]) ? pc[1].replace(/い$/, '') + 'い髪' : pc[1].replace(/色$/, '') + '色の髪'; put(S, o.id, 'hair', w, pcol, sure, no, base, base + str.length, { at: base + s }); } else { const l = /(?:腰|肩|背中|耳)(?:まで|に届く|にかかる)|長[いくか]|短[いくか]/.exec(p[1]); if (l) { const w = /^長/.test(l[0]) ? '長い髪' : /^短/.test(l[0]) ? '短い髪' : l[0] + (/まで$/.test(l[0]) ? 'の' : '') + '髪'; put(S, o.id, 'hair', w, w, sure * 0.9, no, base, base + str.length, { at: base + s }); } }
        }
      }
      const z = /^を、?([^。、「」]{0,14}?)(束ね|結っ|結わえ|編ん|編み|刈っ|刈り|切りそろえ|切り揃え|なでつけ|撫でつけ|まとめ)(た|て(?:いる|いた|い)|、|込ん)/.exec(af);
      if (z && (z[3] !== '、' || val)) { const v = { 束ね: '束ねた', 結っ: '結った', 結わえ: '結わえた', 編ん: '編んだ', 編み: '編んだ', 刈っ: '刈った', 刈り: '刈った', 切りそろえ: '切りそろえた', 切り揃え: '切り揃えた', なでつけ: 'なでつけた', 撫でつけ: '撫でつけた', まとめ: 'まとめた' }[z[2]]; put(S, o.id, 'hair', z[1] + v + '髪', z[1] + z[2], sure * 0.85, no, base, base + str.length, { at: base + s, style: true }); }
    });

    // 瞳
    all(RE_EYE).forEach((m) => {
      const s = m.index; if (/[目眼]/.test(m[0]) && m[0] !== '碧眼' && s && /[一-龠々0-9０-９ァ-ヴーおびつ]/.test(str[s - 1])) return; const e = s + m[0].length; const i = chunkAt(C, s); const af = str.slice(e); const ad = adorn(C, str, i, s, 16); let pre = str.slice(ad.from, s).replace(/^[、\s　]+/, ''); { const z = /(?:まっ|真っ)$/.exec(str.slice(0, ad.from)); if (z && /^[黒白赤青]/.test(pre)) pre = z[0] + pre; } pre = pre.replace(/^.*(?:髪|毛)(?:に|で|と|、)/, '').replace(/^.*(?:眉|眉毛|髪|帽子|フード|頭巾|眼鏡|めがね|メガネ|まつげ|睫毛|まぶた|包帯|仮面|ひさし|布)の(?:下|奥|間|あいだ|向こう|むこう|かげ|陰|すきま|隙間)の/, ''); { const z = /(?:切れ長|つり|吊り|垂れ|たれ)(?:の|な)$/.exec(str.slice(0, s)); if (z && !/切れ長|つり|吊り|垂れ|たれ/.test(pre)) pre = z[0]; } const plain = /^(?:目|眼|両目|両眼|片目)$/.test(m[0]); if (foreign(C, i, ad.k)) return;
      if (EYE_TMP.test(pre) || (plain && !(/[青緑金銀紫茶灰碧蒼翠黒]|琥珀|ブルー|グリーン/.test(pre) && !/充血|涙|泣/.test(af.slice(0, 8))) && EYE_TMP.test(af.slice(0, 8)))) return;
      const cs = m[0] === '碧眼' ? '青' : colors(pre); let ok = !!cs; if (plain && cs && /(?:赤い|白い|赤く|真っ赤な)$/.test(pre)) ok = /^(?:をした|の[一-龠]|を持|をもつ|、|。|に、)/.test(af);
      if (!ok && EYE_SHAPE.test(pre) && /^(?:に、|の[一-龠ァ-ヴ]|。|、|をし[たて]|を(?:持つ|もつ|持った|もった)|が(?:印象|特徴)|$)/.test(af)) ok = true;
      if (!(plain && /^の色(?:は|が)/.test(af)) && aims(C, i)) return; if (ok) { const o = X.own(i, { part: true }); if (o) put(S, o.id, 'eyes', pre + m[0], cs || pre, o.sure * X.sure, no, base, base + str.length, { at: base + s }); return; }
      if (plain && !pre) { const p = /^(?:が|は|の色は|の色が)、?(?:深い|明るい|薄い|淡い|濃い|澄んだ|きれいな|綺麗な)?((?:真っ)?[黒青]い|青く|緑(?=だ|で|、|。)|(?:緑|茶色|金色|灰色|紫|琥珀色?|水色|翡翠色?|[一-龠ァ-ヴー]{1,4}色)(?=の|で|だ|を|に|、|。))/.exec(af); const pc = p && colors(p[1]); if (pc) { const o = X.own(i, { part: true }); if (o) put(S, o.id, 'eyes', p[1].replace(/く$/, 'い').replace(/色$/, '色の') + m[0], pc, 0.95 * o.sure * X.sure, no, base, base + str.length, { at: base + s }); } return; }
      if (!plain && !pre) { const p = /^(?:の色)?は、?([^。、「」]{1,14})/.exec(af); const pc = p && colors(p[1]); if (pc) { const o = X.own(i, { part: true }); const w = /((?:真っ)?[黒白赤青]|[一-龠ァ-ヴー]{1,4}色|金|銀)/.exec(p[1]); if (o && w) put(S, o.id, 'eyes', /[黒白赤青]$/.test(w[1]) ? w[1] + 'い' + m[0] : w[1].replace(/色$/, '') + '色の' + m[0], pc, o.sure * X.sure, no, base, base + str.length, { at: base + s }); } }
    });

    // 見た目の特徴
    all(RE_LOOK).forEach((m) => {
      const s = m.index; const e = s + m[0].length; const w = m[1]; const af = str.slice(e); const be = str.slice(0, s); const i = chunkAt(C, s); let val = w; if (/^[ぁ-ん]/.test(w) && /[ぁ-ん]$/.test(be) && !/[のにはがをいなたともや]$/.test(be)) return; if (/^(?:えら|つの|きば|ひげ|しっぽ|うろこ|つばさ)$/.test(w) && !/^(?:の(?!間|ま)|が|を|は|に|も|と|、|。|呼吸)/.test(af)) return;
      if (/^(?:屋|をはず|を外し|を剃|をそ[っり]|を(?:拾|買|見つけ|みつけ|取り出|とりだ|受け取|手に|渡|わたし|壊|こわ|割っ|落とし|おとし|なくし|失くし|忘れ|探し|さがし|置い|置き|ふい|拭い|拭き|みがい|磨い)|が(?:痛|う[ずづ]|開)|を(?:負|受け|つけら|作|舐|なめ|むい|剥|研|巻い|休め|伸ば|広げて逃)|だらけになっ|がな[いか]|はな[いか]|もな[いか]|一つな|ひとつな|つき(?!の)|物)/.test(af)) return; if (w === '眼鏡' || w === 'めがね' || w === 'メガネ') { const z = /^の(?:奥|向こう|むこう|レンズ|つる|ふち|縁|ブリッジ)/.test(af) ? /((?:銀|金|黒|赤|丸い?|細い?|太い?|分厚い|四角い)(?:縁の|ぶちの|フレームの)?)?$/.exec(be) : null; if (z) { add(i, 'looks', (z[1] || '') + w, w, 0.9, m, { part: true }); return; } }
      if (/^(?:傷|火傷|やけど|痣|あざ)$/.test(w) && !/^(?:の(?:跡|あと|痕|ある|残る)|跡|痕|あと|が(?:ある|あった|あり|あって|残|走|目立|見え|斜め))/.test(af) && !/(?:古い|大きな|深い|縦に走る|斜めの|三日月の|星形の)$/.test(be)) return;
      if (/^(?:角|つの)$/.test(w)) { if (!/^(?:の(?:ある|生えた|はえた)|が(?:生え|はえ|あ[るっ]|二本|一本)|を(?:生や|はやし|持つ|もつ|持った))/.test(af) || /[一-龠]$/.test(be)) return; }
      if (/^(?:翼|鱗|牙|えら|尻尾|しっぽ|水かき)$/.test(w) && /[一-龠]$/.test(be)) return;
      if (w === '仮面' && /^(?:劇|舞|ライダー|の下|夫婦)/.test(af)) return; if (w === '眼鏡' && /色$/.test(be)) return;
      const part = /((?:左右|両|左|右)?(?:の)?(?:目|瞳|頬|ほお|ほほ|耳|腕|手首|手の甲|手|肩|額|首筋|首|胸元|胸|背中|背|口元|目元|顎|あご|鼻|頭|脚|足|眉|まぶた|瞼|唇|こめかみ|顔|喉|のど|腹|脇腹|太もも|目尻|目の下|うなじ)(?:の(?:上|下|横|脇|わき))?)(に|の)(?:は|、)?((?:[^、。のにはを]{0,8}?(?:な|い|の|た))?)$/.exec(be);
      if (part) val = part[1] + 'に' + part[3] + w; else { const ad = adorn(C, str, i, s, 14); const pre = str.slice(ad.from, s).replace(/^[、\s　]+/, ''); if (!/(?:その|この|あの|自分|同じ|濡|割れ|壊れ|曇|ずれ|新しい|いつもの)/.test(pre)) val = pre + w; if (/(?:置い|落ち|落と|転が|拾|買|借り|貸|忘れ|作っ|売|並べ|並ん|飾|預|渡|差し出)/.test(pre)) return; }
      if (/^(?:傷|火傷|やけど)$/.test(w)) { const t = /^の?(?:跡|あと|痕)/.exec(af); if (t) val += t[0]; }
      add(i, 'looks', val, w, 0.95, m, { part: true });
    });
    { const m = /耳の?(?:先)?[のが](とがった|尖った|長い|とがって|尖って|たれて|垂れて|たれた|垂れた)|(長い)耳/.exec(str); if (m) { const w = m[1] || m[2]; const v = /長/.test(w) ? '長い耳' : /[た垂]れ/.test(w) ? 'たれた耳' : 'とがった耳'; add(chunkAt(C, m.index), 'looks', v, v, 0.95, m, { part: true }); } }
    all(RE_BROW).forEach((m) => { const o = X.own(chunkAt(C, m.index + m[1].length), { part: true }); if (o) put(S, o.id, 'looks', m[1] + '眉', '眉', 0.9 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    all(RE_SKIN).forEach((m) => { const i = chunkAt(C, m.index); const last = chunkAt(C, m.index + m[0].length - 1); const h = headOf(C, last); if (h && !h.ent && !J.isPerson(h) && !RE_ANON.test(h.c) && !/(?:肌|顔|腕|手|首|うなじ|頬|ほお|体|身体|足|脚|額|男|女|人|子)$/.test(h.c)) return; const v = /焼け|やけ/.test(m[0]) ? '日に焼けた肌' : /黒/.test(m[0]) ? '色黒' : '色白'; add(i, 'looks', v, v, 0.85, m, { part: true }); });
    all(RE_WEAR2).forEach((m) => { const w = m[1].replace(/^(?:その|この|あの|店の|自分の|いつもの|同じ)/, ''); if (/(?:その|この|あの|自分|同じ|借り|新しい)/.test(w) || /^(?:か|？|\?|と(?:ころ|き))/.test(str.slice(m.index + m[0].length))) return; add(chunkAt(C, m.index + m[1].length - 1), 'looks', w, w.replace(/^.*(?:い|の|な|た)(?=.)/, ''), 0.62, m, null, { wear: true }); });
    all(RE_PUT).forEach((m) => { const w = m[3]; if (/(?:その|この|あの|自分|同じ)/.test(m[2])) return; add(chunkAt(C, m.index), 'looks', m[1] + 'に' + m[2].replace(/、$/, '') + w, w, 0.85, m, { part: true }, { wear: true }); });
    all(RE_FUR).forEach((m) => { const c = colors(m[1]); if (c) add(chunkAt(C, m.index + m[1].length), 'hair', m[1] + '毛', c, 0.85, m, { part: true }); });

    all(RE_MACH).forEach((m) => { const i = chunkAt(C, m.index); const o = X.own(chunkAt(C, m.index + m[0].length - 1), { pred: true }) || X.own(i, { pred: true }); if (o) put(S, o.id, 'role', m[0], m[1], 0.85 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    // 種族
    all(RE_RACE).forEach((m) => {
      const s = m.index; const e = s + m[0].length; const i = chunkAt(C, s); const c = C[i]; if (base + 0 >= 0 && c.ent) return; if (!c.c.endsWith(m[0])) return; const af = str.slice(e);
      if (/^(?:じゃな|ではな|でな|じゃあ|たち|達|族の|の(?:村|国|里|森|街|町|都|言葉|剣|血|弓|王国|伝|秘|技|薬|人々|民|者たち|集落))/.test(af)) return;
      const l = link(c); const h = l ? C[i + 1] : null; const cop = J.COPULA.test(c.t) || (!c.t && (!c.next || c.brk));
      if (h && (h.ent || J.isPerson(h) || RE_ANON.test(h.c))) { add(i, 'race', m[0], W.beastOf(m[0]) || m[0], 1, m, { noSubj: true }); return; }
      if (cop && !(X.dlg && /^(?:か|？|\?|だろう|なの[かね？])/.test(af))) add(i, 'race', m[0], W.beastOf(m[0]) || m[0], 0.9, m, { pred: true });
    });

    // 性格
    all(RE_TRAIT).forEach((m) => {
      const s = m.index; const e = s + m[0].length; const last = chunkAt(C, e - 1); const c = C[last]; const af = str.slice(e); const w = m[1]; if (/[一-龠]$/.test(str.slice(0, s)) && RE_KJ.test(w[0]) && !/[はがのにもをと、]$/.test(str.slice(0, s))) return;
      const adj = /(?:し|明る|冷た|気むずかし|気難し|悪|強|弱|短|少な|もろ|堅|っぽ|がい|のい|がよ|がな|のな|らか)$/.test(w) && !/(?:らか)$/.test(w); const rest = af;
      if (adj ? !/^(?:い|かった|くて、|く、|くない)/.test(rest) : !/^(?:な|で、|だ|である|です|じゃ|の(?=[一-龠])|と(?:した|している)|。|、|$|なの|者|屋|だっ|が(?:激し|はげし|ひど|強))/.test(rest)) return;
      if (/^(?:くない|じゃな|ではな|でな)/.test(rest)) return;
      const h = link(c) || /^(?:い|な|の|とした|かった)/.test(rest) ? headOf(C, last) : null;
      if (h && !h.ent && !J.isPerson(h) && !/(?:性格|性分|気性|人柄|性質|質|気質|性根|人|子|男|女|奴|やつ|者|ところ|所|面|一面|たち|タイプ|顔|娘|青年|少年|少女)$/.test(h.c || h.t)) return;
      if (!h && adj && /^い(?!(?:。|、|が|けど|けれど|から|し|ので|んだ|です|らしい|$))/.test(rest)) return;
      if (!h) { let k = last - 1; while (k >= 0 && !C[k].brk && !J.isSubj(C[k])) k--; const z = C[k]; if (z && !C[k].ent && J.isSubj(z) && /^は/.test(z.p) && RE_BEASTN.test(z.c)) return; } const o = X.own(last, { trait: true }); if (!o) return; const good = h || o.how === 'subj' || o.how === 'adn' || o.how === 'pos'; if (o.how === 'subj' && /^[^。]{0,10}と(?:思|言|云|いう|感じ|考え|呼|いっ)/.test(af)) return; put(S, o.id, 'trait', W.TRAITS[w], W.TRAITS[w], (good ? 0.9 : !X.dlg && /^(?:い|だ|である|だった|かった|な男|な女)?[。、]/.test(rest) ? 0.78 : 0.55) * o.sure * X.sure, no, base, base + str.length, { at: base + s });
    });

    all(RE_SKILL).forEach((m) => { const v = (m[1] || m[2]).replace(/^(?:が|は|も|の|を|に|と)/, ''); if (!v || /(?:それ|これ|あれ|こと|もの|の|誰|だれ|何|話|言い方|口|嘘|うそ|酒|飯|水|空気|ここ|そこ|あいつ|彼|彼女|相当|かなり)$/.test(v)) return; const i = chunkAt(C, m.index + m[0].indexOf(v)); if (!C[i] || C[i].ent) return; const o = X.own(i, { like: true }); if (o && (o.how === 'subj' || o.how === 'adn' || o.how === 'pos')) put(S, o.id, 'good', v, v, 0.85 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    all(RE_SOFT).forEach((m) => { const v = m[1]; if (/(?:それ|これ|こと|もの|誰|何|私|俺|僕|彼|彼女|人|自分|相手|敵|とき|時|今|今日)$/.test(v)) return; const i = chunkAt(C, m.index); if (!C[i] || C[i].ent) return; const o = X.own(i, { like: true }); if (o && (o.how === 'subj' || o.how === 'rel' || o.how === 'adn')) put(S, o.id, m[2] ? 'like' : 'weak', v, v, 0.85 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    all(RE_CANT).forEach((m) => { const v = m[1] ? m[1] + 'ない' : m[0].replace(/(?:まったく|全く|一切|ほとんど|あまり)/, ''); if (/(?:今|今日|今夜|もう|まだ|なかなか|うまく|誰も|だれも|それ以上|これ以上|とても|もはや)[^。]*$/.test(str.slice(0, m.index)) || /(?:それ|これ|こと|もの|誰|何)/.test(v)) return; const i = chunkAt(C, m.index + (m[1] ? m[0].indexOf(m[1]) : 0)); if (!C[i] || C[i].ent) return; const o = X.own(i, { like: true }); if (o && o.how === 'subj') put(S, o.id, 'weak', v, v, 0.72 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    all(RE_APT).forEach((m) => { const i = chunkAt(C, m.index); const last = chunkAt(C, m.index + m[0].length - 1); const h = headOf(C, last); if (h && !h.ent && !J.isPerson(h) && !RE_ANON.test(h.c)) return; const o = X.own(i, { part: true }) || X.own(i, { like: true }); const v = m[1] + 'が' + m[2].replace(/早い/, '速い').replace(/^いい$|^良い$/, 'いい'); if (o && (o.how === 'subj' || o.how === 'pos' || o.how === 'adn' || o.how === 'rel')) put(S, o.id, 'good', v, v, 0.85 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    all(RE_BORN).forEach((m) => { const w = m[1].replace(/^.*(?:は|が|も|、)/, ''); if (!w || w.length > 12 || /(?:ここ|そこ|あそこ|どこ|同じ|この|その|あの|家|うち|病院|中|下|上|前|後|年|月|日|春|夏|秋|冬|気持ち|環境|手|腕|力|気|形|もと|元|所|ところ|一人|二人|みんな)$/.test(w) || /(?:この|その|あの|私|僕|俺)/.test(w)) return; if (/生まれた/.test(m[2])) { const h = headOf(C, chunkAt(C, m.index + m[0].length - 1)); if (h && !h.ent && !J.isPerson(h) && !RE_ANON.test(h.c)) return; if (h && RE_BEASTN.test(h.c)) return; } const o = X.own(chunkAt(C, m.index + m[0].indexOf(w)), { pred: true }) || X.own(chunkAt(C, m.index + m[0].indexOf(w))); if (o && /^[pa]/.test(o.id)) put(S, o.id, 'from', w + (/育/.test(m[2]) && !/生/.test(m[2]) ? '育ち' : 'の生まれ'), w, 0.85 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    all(RE_WEAKONLY).forEach((m) => { const v = m[1].replace(/^(?:が|は|も|の|を|に)/, ''); if (!v || /(?:それ|これ|あれ|こと|もの|の|今|今日|私|僕|俺|君|お前|彼|彼女|人|女|男|子|時|とき)$/.test(v) || C[chunkAt(C, m.index)].ent) return; const o = X.own(chunkAt(C, m.index), { like: true }); if (o) put(S, o.id, 'weak', v, v, 0.85 * o.sure * X.sure, no, base, base + str.length, { at: q(m)[0] }); });
    // 好き・苦手・得意
    all(RE_LIKE).forEach((m) => {
      const s = m.index; const e = s + m[0].length; const af = str.slice(e); const k = m[4]; if (!m[1] || (m[1] === 'の' && !/好物/.test(k)) || /^(?:な(?:だけ|ように|よう|とき|時|こと|もの|人|ところ|の(?!だ|で|か|よ|ね|、|。|は)|子|ほう|方)|に(?:し|なっ|なる|なれ|すれ)|勝手|嫌い|好んで)/.test(af) || /^(?:じゃな|ではな|でな|でもな|くな|だった(?:んだ|の)？|なの(?:か|やら)|か(?:どうか|、)|だか|だ(?:と|なんて|とは|とまで)は?、?(?:言|い[いっうわ]|云|思|限)[^。、]{0,6}(?:ない|ません|なかっ|ぬ|ん)|(?:な|という)わけ(?:では|じゃ)な)/.test(af) || (/得意/.test(k) && /^(?:少し|すこし|ちょっと)$/.test(m[3] || ''))) return;
      const be = str.slice(0, s); const i = chunkAt(C, Math.max(0, s - 1)); if (!C[i] || C[i].ent || J.isPerson(C[i]) || J.ME.test(C[i].c)) return;
      // 「早起きも居残りも苦手」：並んだ言葉も拾う
      const got = []; let j = i; let guard = 0; let from = -1; let head = -1;
      while (j >= 0 && guard++ < 4) {
        const c = C[j]; const seg = str.slice(c.s, Math.min(c.e, s + (m[1] ? m[1].length : 0))).replace(/(?:が|は|を|も|の|って)$/, ''); if (c.kind === 'v' && !/(?:こと|もの|の|とこ|ところ|やつ)$/.test(seg) && !/[一-龠々](?:き|り|い|し|え|み|ち|び|ぎ|げ|け|せ|め|れ)$/.test(seg)) break;
        const ad = adorn(C, str, j, c.s, 12); let v = str.slice(ad.from, c.e).replace(/(?:が|は|も|を|って|の)、?$/, '').replace(/^[、\s　]+/, ''); if (c.e > s) v = str.slice(ad.from, Math.min(c.e, s)); v = v.replace(/(?:なの|のこと)$/, '');
        if (!/(?:もの|物)$/.test(v) && (/(?:こと|の|とこ|ところ|やつ)$/.test(v) || (c.kind !== 'n' && !/[一-龠々](?:き|り|い|し|え|み|ち|び|ぎ|げ|け|せ|め|れ)$/.test(v)))) { let k2 = j - ad.k; while (k2 > 0 && !C[k2 - 1].brk && !J.isSubj(C[k2 - 1]) && !/(?:から|ので|けど|が|て|ば|と|し)$/.test(C[k2 - 1].t) && c.e - C[k2 - 1].s <= 20) k2--; v = str.slice(C[k2].s, Math.min(c.e, s)).replace(/(?:が|は|も|を|って)、?$/, '').replace(/の$/, 'こと'); if (/^(?:こと|ある|する|どう|そう|こう|言う|いう|思う)/.test(v)) return; }
        else if (/^(?:言葉|もの|物|人|所|名|話|歌|本|店|曲|食べ物|花|色|女|男|作家|作品|感じ|考え)$/.test(v) && C[j - 1] && !C[j - 1].brk && /(?:という|っていう|といった)$/.test(C[j - 1].t)) { let k2 = j - 1; while (k2 > 0 && !C[k2 - 1].brk && link(C[k2 - 1]) && c.e - C[k2 - 1].s <= 16) k2--; v = str.slice(C[k2].s, c.ce); }
        else if (/[おご]$/.test(str.slice(0, ad.from)) && !/[ぁ-ん][おご]$/.test(str.slice(0, ad.from).replace(/[はがをにもの][おご]$/, ''))) { v = str[ad.from - 1] + v; if (/^お前$/.test(v)) return; }
        if (!v || /^(?:それ|これ|あれ|何|なに|どれ|こう|そう|誰|だれ|ここ|そこ|彼|人|女|男|お前|君|あんた|あなた|話|私|僕|俺|おれ|ぼく|わたし|こと|もの|の|方|ほう|昔|今|とても|本当|みんな|皆|もしく|あるい|また|ただ|実|時|では|それで)$/.test(v) || v.length > 14) { if (!got.length) return; break; }
        got.unshift(v); from = j - ad.k; head = ad.from; const before = C[j - ad.k - 1]; if (!(before && !before.brk && /も$/.test(c.t) && /も$/.test(before.t))) break; j = j - ad.k - 1;
      }
      const key = /苦手|不得|下手/.test(k) ? 'weak' : /嫌い|きらい/.test(k) ? 'hate' : /得意|上手/.test(k) ? 'good' : 'like';
      { const n = /^な/.test(af) && C[chunkAt(C, s + m[0].length) + 1]; if (n && !n.ent && RE_BEASTN.test(n.c) && /^(?:を|に|と|へ|から|より)/.test(n.t)) return; } // 「雷が苦手な犬を抱き上げた」：犬のこと
      const z = got.length === 1 && /好|すき|嫌|きら|苦手/.test(k) && m[1] !== 'の' ? C[from - 1] : null; let o = null;
      if (z && !z.brk && (z.ent ? z.ent[0] === 'p' : J.isPerson(z) && !J.ME.test(z.c)) && (/^の$/.test(z.p) || (/^が$/.test(z.p) && C[from].kind === 'v'))) { // 「リオは、マルタの作るパンが好きだ」：好きなのはリオで、マルタではない
        const w = str.slice(z.s, head) + got[0]; if (w.length > 18) return; got[0] = w; const nx = /^な/.test(af) ? C[chunkAt(C, e) + 1] : null; if (nx && (nx.ent || J.isPerson(nx))) { if (!nx.ent || nx.ent[0] !== 'p') return; o = { id: nx.ent, sure: 0.9 }; } else {
          let q = from - 2; while (q >= 0 && !(J.isSubj(C[q]) && (C[q].ent || J.isPerson(C[q])))) q--; const t = C[q];
          if (t) { if (t.ent) o = t.ent[0] === 'p' || t.ent[0] === 'a' ? { id: t.ent, sure: 0.95 } : null; else if (J.ME.test(t.c)) o = X.me ? { id: X.me, sure: 0.9 } : null; } else if (!/(?:は|が)、?[^。]{0,12}$/.test(str.slice(0, z.s)) && !new RegExp('^[^。]{0,12}と、?[^。、]{0,10}(?:は|が)').test(af)) o = X.carry && X.carry.id !== z.ent ? { id: X.carry.id, sure: X.carry.sure * 0.75 } : null;
        }
      } else o = X.own(i, { like: true });
      if (!o) return; got.forEach((v) => put(S, o.id, key, v, v, 0.9 * o.sure * X.sure, no, base, base + str.length, { at: base + s }));
      void be;
    });
  }

  // ───── 立場 ─────
  const PRE_ROLE = /(?:今日|昨日|さっき|先ほど|いつも|あの|この|その|どの|例|噂|うわさ|本物|昔|最後|最初|隣|となり|目の前|前|当時|今|先日|問題|肝心)の?$/;
  /** 名前（まとまり k）の前に付いている「薬師の」「二年の」「水売りの少女」 */
  function roleBefore(C, str, k) {
    const p = C[k - 1]; if (!p || p.ent || J.ME.test(p.c) || /^(?:彼|彼女|自分)$/.test(p.c)) return null; const l = p.brk ? (p.brk === '、' && p.t === 'の' ? 'の' : '') : link(p); const comma = p.brk === '、' && !p.t; if (!(l === 'の' || l === 'g' || comma) || p.x || p.kind !== 'n') return null;
    const w = p.c.replace(/^(?:元|故)(?=.{2,})/, ''); if (NOT_ROLE.has(p.c) || /^[〇一二三四五六七八九十0-9０-９]+(?:人|名|歳|才|番|回|度|つ|日|月|時|分)?$/.test(p.c) || PRE_ROLE.test(p.c)) return null;
    const kin = RE_KIN.exec(w); const person = kin || RE_ROLE.test(w) || W.PEOPLE.has(w) || RE_ANON.test(w) || /^(?:NPC|ＮＰＣ|頭|頭領|長|若頭|受付|番台|使い魔|相棒|主|あるじ|見習い|卵|新入り|新人|古株|端くれ|生き残り|末裔|跡取り|総大将|黒幕|張本人)$/.test(w) || /(?:見習い|使い|売り|守り|作り|造り|歌い|踊り子|頭|長|担当|係|役|代理|候補|補佐|代表)$/.test(w) && w.length >= 2 || /^[一二三四五六1-6１-６]年[A-Z一二三四五六0-9０-９]?組?$/.test(w); const org = !person && l === 'の' && ROLE_ORG.test(w) && w.length >= 2;
    if (!person && !org) return null; if (comma && !person) return null;
    // 前にかかる言葉（「盾役の重戦士」「鍛冶屋の息子」）
    let from = p.s; let j = k - 1; let holder = null;
    while (j > 0) { const c = C[j - 1]; if (c.brk || c.x || c.kind !== 'n') break; if (c.ent || J.ME.test(c.c) || /^(?:彼|彼女|自分)$/.test(c.c)) { if (link(c)) holder = c; break; } const lk = link(c); if (lk !== 'の' && lk !== 'g') break; if (NOT_ROLE.has(c.c) || PRE_ROLE.test(c.c) || !/^(?:の)?$/.test(c.p) || p.e - c.s > 16) break; from = c.s; j--; }
    return { chunk: p, from, text: str.slice(from, p.ce), last: p.c, kin: kinOf(w), org, holder, plain: from === p.s, comma, i: k - 1 };
  }

  // ───── 地の文を順にたどる（話題になっている人をおぼえながら） ─────
  /** 「だが中身は、…」：ほかのことを話題にしている文 */
  const otherTopic = (t) => { const m = /([一-龠ぁ-んァ-ヴー]{1,6})は、?/.exec(t); return !!m && !/(?:それ|これ|あれ|男|女|人|主|者|少年|少女|青年|老人|彼|彼女|相手|正体|声|影|名)$/.test(m[1]); };
  const KINS = W.alt(Object.keys(W.KIN).filter((k) => k.length > 1)); const RE_KINNAME1 = new RegExp('(' + KINS + ')の名(?:前)?は、?[「『]?$'); const RE_KINNAME2 = new RegExp('^[」』]?(?:は|が)、?([^。、「」]{0,10}?の)?(' + KINS + ')の名(?:前)?(?:だ|で(?!は)|。)'); const RE_KINROLE = new RegExp('([一-龠ァ-ヴー]{2,6})の(' + KINS + ')(?:が|は|も|と|を|に|、|。)');
  const RE_NAMED = /^[」』]?と(?:名乗|申し|申す|いう|いった|いい|言い|言っ|呼ば)/;
  const RE_ONLYRACE = new RegExp('^[\\s　]*(' + W.RACES + ')(?:だ|だった|である|であった|です|でした)。?[\\s　]*$');
  const RE_YOUR = new RegExp('(?:お前|おまえ|君|きみ|あなた|あんた|貴様|キミ|アンタ|オマエ)(?:は|って|が)?、?(?:その|あいつの|あの人の|彼の|彼女の)?(' + W.alt(Object.keys(W.KIN).filter((k) => /^(?:兄|姉|弟|妹|父|母|息子|娘|孫|弟子|師匠|恋人|婚約者|妻|夫|友人|親友|友だち|友達|いとこ|後輩|先輩)$/.test(k))) + ')(?:な|だ|か|？|!|！|\\?)');
  const RE_IAM = new RegExp('(?:^|[、。　\\s])' + MEW + '(?:は|こそは?|が)、?([一-龠ァ-ヴー]{0,4}?(?:の)?)(' + W.BEAST + ')(?=[ァ-ヴー]|だ|である|です|じゃ|なり|。|、|の[一-龠ァ-ヴー]|$)');
  const RE_LATER = /(?:こと|の|とき|時|ところ)(?:に|を|が|で)?は?、|(?:だ|くらい|ぐらい|ほど|である|だった|です)と、/;
  function chapter(S, no) {
    const d = S.docs[no]; const x = d.text; const a = d.a; const ments = S.all[no]; if (!S.heard) { K.run(S); S.heard = true; }
    const items = []; a.sentences.forEach((t) => { if (t.kind === 'narration') items.push({ start: t.start, end: t.end, para: t.para, rank: 1 }); }); a.dialogues.forEach((g, i) => items.push({ start: g.innerStart, end: g.innerEnd, para: g.para, g: i, rank: 0 }));
    items.sort((p, q) => p.start - q.start || p.rank - q.rank);
    let ruleOn = null; let said = null; let mirrorAt = null; let mi = 0; let topic = null; let prev = null; let topicAt = -9; let anon = null; let tail = null; let scene = null; const pov = (not) => S.pov[no].find((id) => id !== not) || null;
    const setTopic = (id, para) => { if (!id) return; if (!topic || topic !== id) { if (topic) prev = topic; } topic = id; topicAt = para; };
    const newAnon = (noun, pos, para) => { const o = { id: 'a' + S.anon.length, noun: [noun], no, pos, para }; S.anon.push(o); S.who[o.id] = o; anon = o; return o; };
    const anonOf = (noun, pos, para) => { // 「その男」：少し前に出てきた、名前の分からない人
      for (let i = S.anon.length - 1; i >= 0 && S.anon[i].no >= no - 1; i--) { const o = S.anon[i]; if (o.noun.indexOf(noun) >= 0 && (o.no === no ? para - o.para < 60 : para < 12 && !S.bind[o.id] && a0Last(no - 1) - o.para < 40)) return o; } return null;
    };
    const a0Last = (k) => S.docs[k].a.paragraphs.length;
    const real = (id) => { let z = id; let g = 0; while (z && S.bind[z] && g++ < 5) z = S.bind[z]; return z; };
    const bindTo = (o, id) => { if (!o || S.bind[o.id]) return; S.bind[o.id] = id; if (topic === o.id) topic = id; if (anon === o) anon = null; const w = o.noun[0]; const p = a.paragraphs[o.para]; if (o.no === no && p && (RE_BEASTN.test(w) || /生$/.test(w) || RE_NOUNROLE.test(w))) { const at = x.indexOf(w, o.pos); put(S, id, RE_BEASTN.test(w) ? 'race' : 'role', w, RE_BEASTN.test(w) ? W.beastOf(w) : w, 0.85, no, o.pos, Math.max(o.pos, x.indexOf('。', at) + 1 || p.end), { at }); } };
    const seenAt = {}; S.men[no].forEach((m) => { if (seenAt[m.entryId] == null) seenAt[m.entryId] = m.start; });
    const fresh = (id, pos) => { if (!id || id[0] !== 'p') return 1; const f = firstAt(id); if (pos >= f && pos - f < 420) return 1; const z = seenAt[id]; const near = z != null && pos >= z && pos - z < 260; return S.pov[no][0] === id ? (near ? 0.72 : 0.55) : near ? 0.92 : 0.8; };
    const firstAt = (id) => { const g = S.who[id]; return g && g.first ? (g.first.ch - no) * 1e9 + g.first.pos : 0; };

    items.forEach((it) => {
      const s0 = it.start; const e0 = it.end; if (e0 <= s0) return;
      while (mi < ments.length && ments[mi].end <= s0) mi++; const ms = []; for (let j = mi; j < ments.length && ments[j].start < e0; j++) if (ments[j].start >= s0 && ments[j].end <= e0) ms.push(ments[j]);
      const isD = it.g != null; let str = x.slice(s0, e0);
      { const sc = d.sceneOf ? d.sceneOf[it.para] : null; if (sc != null && sc !== scene) { if (scene != null) { topic = null; prev = null; anon = null; topicAt = -9; } scene = sc; } }
      let mine = ms;
      if (!isD) { // 地の文の中の台詞は、読まない（短い「」は、言葉としてそのまま読む）
        str = str.replace(/[「『][^「」『』]*[」』]/g, (z) => (z.length > 12 || /[。！？!?…]/.test(z) || /^.{0,2}(?:」|』)$/.test(z) ? '　'.repeat(z.length) : z)); mine = ms.filter((m) => str[m.start - s0] !== '　');
      }
      if (isD) dialogue(it, str, s0, mine, ms); else narration(it, str, s0, mine);
    });

    { let stat = null; let gap = 0; const re = /(?:^|[【［[〈《■◆◇●○・\s　/／])(名前|氏名|プレイヤー名|キャラクター名|年齢|種族|職業|クラス|ジョブ|性別|身長|称号|所属|役職)[ 　]*([】］\]〉》])?[ 　]*([：:＝=])?[ 　]*([^【［[〈《：:＝=\s　/／、。「」]{1,18})/g;
      a.paragraphs.forEach((p) => {
        const t = x.slice(p.start, p.end); if (!t.trim()) return; re.lastIndex = 0; let m; let got = false;
        while ((m = re.exec(t)) !== null) {
          if (!m[2] && !m[3]) continue; got = true; const k = m[1]; const v = m[4].replace(/[】］\]〉》]+$/, ''); const at = p.start + m.index + m[0].length - m[4].length; re.lastIndex = m.index + m[0].length;
          if (/名/.test(k)) { const w = S.men[no].find((q) => q.start >= at - 1 && q.start <= at + 1); stat = w ? w.entryId : null; gap = 0; continue; }
          const id = stat; if (!id || !v || NONE.test(v)) continue; const say = (key, val, norm) => put(S, id, key, val, norm, 1, no, p.start, p.end, { at, stat: true });
          if (k === '年齢') { const z = new RegExp(NUM).exec(v); const n = z ? toNum(z[0]) : NaN; if (Number.isFinite(n)) say('age', z[0] + '歳', n); } else if (k === '身長') { const z = new RegExp(NUM).exec(v); const n = z ? toNum(z[0]) : NaN; if (n > 30) say('height', z[0] + 'センチ', n); } else if (k === '性別') { if (/男|女/.test(v)) sex(id, /女/.test(v) ? 'f' : 'm', 3); } else if (k === '種族') say('race', v, v); else S.facts.push({ id, key: 'role', val: v, norm: v, sure: 1, ch: no, s: p.start, e: p.end, at, stat: true, org: k === '所属' });
        }
        if (!got && stat && ++gap > 6) stat = null;
      }); }

    function chunksOf(str, s0, ms) { return chunk(str, s0, ms); }
    function narration(it, str, s0, ms) {
      if (/^[\s　]*（[^（）]{4,}[）]?[\s　]*$/.test(str)) return; // （心の声）
      const para = it.para; const people = ms.filter((m) => m.entryId[0] === 'p' || m.entryId[0] === 'b'); const end = str.replace(/[\s　]+$/, '').length;
      // だれの話か
      let sj = null; people.forEach((m) => { if (sj) return; if (m.subj === 'は' || (m.subj === 'も' && !sj)) sj = m; });
      const meS = d.narr && new RegExp('(?:^|[、。　\\s])' + MEW + '(?:は|が|も)').exec(str); let subj = sj ? sj.entryId : null;
      if (!subj && meS) subj = d.narr;
      const glass = mirrorAt && mirrorAt.para === para && s0 - mirrorAt.end <= 1 && !people.length && !/(?:は|が)、/.test(str) && /(?:髪|瞳|目|眼|顔|肌|ひげ|髭)/.test(str); if (RE_MIRROR2.test(str)) mirrorAt = { para, end: it.end }; const mirror = !people.length && (RE_MIRROR.test(str) || glass) ? d.narr || (topic && topic[0] === 'p' ? real(topic) : null) : null; if (mirror) subj = mirror; // 「鏡の中には、銀髪の幼児がいた」
      if (!subj) { const g = people.filter((m) => m.subj === 'が' || m.subj === 'も' || m.subj === 'こそ'); if (g.length) subj = g[g.length - 1].entryId; }
      const lastM = people[people.length - 1]; const cop = lastM && COP_END.test(str.slice(lastM.end - s0 + lastM.hon.length)) && lastM.end - s0 >= end - 14 ? lastM : null;
      const gen = new RegExp('(' + MALE + '|' + FEMALE + '|' + NEUTER + ')(?:は|が)(?!っ)', 'g'); let gm; let gs = null; while ((gm = gen.exec(str)) !== null) { if (/[一-龠々ァ-ヴー]$/.test(str.slice(0, gm.index)) && gm[1].length < 2) continue; if (ms.some((m) => m.start - s0 <= gm.index && m.end - s0 > gm.index)) continue; if (!gs || /は$/.test(gm[0]) && !/は$/.test(gs[0])) gs = gm; } if (mirror) gs = null;
      if (gs && RE_BEASTN.test(gs[1])) { const id = S.called(gs[1]); if (id) { if (!subj) subj = id; gs = null; } }

      { const z = new RegExp('自分のことを、?[「『]?(' + MEW + ')[」』]?と(?:言|呼|い)').exec(x.slice(s0, it.end)); if (z) { const w = sj ? sj.entryId : topic ? real(topic) : null; if (w) S.facts.push({ id: w, key: 'me', val: z[1], norm: z[1], sure: 1, ch: no, s: s0, e: it.end, at: s0 }); } }
      let lord = null;
      // 名前の分からない人が、だれなのか分かる文
      people.forEach((m) => {
        const pre = str.slice(0, m.start - s0); const post = str.slice(m.end - s0 + m.hon.length);
        const who = new RegExp('(' + MALE + '|' + FEMALE + '|' + NEUTER + '|彼女|彼)(?:は|が)、?(?:自分を|自らを|みずからを|名を)?[「『]?$').exec(pre);
        if (who && RE_NAMED.test(post)) { bindTo(anonOf(who[1], s0, para) || (/^彼/.test(who[1]) ? anon : anon && para - anon.para < 12 ? anon : null), m.entryId); subj = m.entryId; return; }
        const nm = new RegExp('(' + MALE + '|' + FEMALE + '|' + NEUTER + '|彼女|彼)の名(?:前)?は、?[「『]?$').exec(pre) || (/(?:^|[、。])(?:その)?名(?:前)?[をは]、?[「『]?$/.test(pre) ? ['', ''] : null);
        if (nm && (nm[1] || !d.narr || m.entryId !== d.narr)) { bindTo((nm[1] && anonOf(nm[1], s0, para)) || anon, m.entryId); subj = m.entryId; return; }
        if (/(?:名札|名刺|ネームプレート|胸の札|表札|首輪|札)(?:には|にも|に|の文字は|は)、?[「『]?$/.test(pre) && /^[」』]?(?:と(?:あ|書|記|だけ|刻|彫)|。|$)/.test(post) && anon && para - anon.para <= 3 && firstAt(m.entryId) >= anon.pos) { bindTo(anon, m.entryId); subj = m.entryId; return; }
        if (/(?:声|足音|人影|影|手|言葉)の(?:主|ぬし)は、?[「『]?$/.test(pre)) { if (anon && para - anon.para <= 3 && firstAt(m.entryId) >= anon.pos) bindTo(anon, m.entryId); subj = m.entryId; lord = m.entryId; return; }
        const ap = new RegExp('(' + MALE + '|' + FEMALE + '|' + NEUTER + ')(?:、|――|──|——|―)$').exec(pre); if (ap && firstAt(m.entryId) >= s0 - 2) { const o = anonOf(ap[1], s0, para); if (o) bindTo(o, m.entryId); }
      });
      people.forEach((m) => {
        if (m.entryId[0] !== 'p') return; const kn = RE_KINNAME1.exec(str.slice(0, m.start - s0)); const me = d.narr && d.narr !== m.entryId ? d.narr : null; let to = null; let w = ''; let at = 0;
        if (kn) { w = kn[1]; at = kn.index; const h = people.find((q) => q !== m && q.end - s0 <= kn.index + 1 && q.end - s0 >= kn.index - 2); to = h ? h.entryId : me || (topic && topic[0] === 'p' && real(topic) !== m.entryId ? real(topic) : null); } else { const z = RE_KINNAME2.exec(str.slice(m.end - s0 + m.hon.length)); if (z) { w = z[2]; at = m.start - s0; const b0 = m.end + m.hon.length; const h = people.find((q) => q !== m && q.start >= b0 && q.start < b0 + z[0].length); to = h ? h.entryId : me || (topic && topic[0] === 'p' && real(topic) !== m.entryId ? real(topic) : null); } }
        if (!w || !kinOf(w)) return; relate(m.entryId, to ? real(to) : null, kinOf(w), 0.95, s0 + at, s0, str.length); const r = S.kinRole && S.kinRole[kinOf(w)]; if (r) put(S, m.entryId, 'role', r.v, r.v, 0.9, r.ch, r.s, r.e, { at: r.at });
      });
      { const z = RE_KINROLE.exec(str); if (z && RE_ROLE.test(z[1]) && !GENERIC.test(z[1]) && !NOT_ROLE.has(z[1])) (S.kinRole = S.kinRole || {})[kinOf(z[2])] = { v: z[1], ch: no, s: s0, e: s0 + str.length, at: s0 + z.index }; }
      // 誕生日（「今日は私の十九歳の誕生日だ」）。話の題に日づけがあれば、その日
      { const z = /(?:今日|きょう|本日)(?:は|が)、?([^。、「」]{0,12}?)の?(?:[〇一二三四五六七八九十0-9０-９]+(?:歳|才|回目)の)?誕生日(?:だ|です|である|だった|でした|なの|。)/.exec(str); const day = /[〇一二三四五六七八九十0-9０-９]+月[〇一二三四五六七八九十0-9０-９]+日/.exec(d.title || ''); if (z && day) { const h = people.find((q) => q.start - s0 >= z.index && q.start - s0 < z.index + z[0].length); const id = h ? h.entryId : J.ME.test(z[1].replace(/の$/, '')) ? d.narr : !z[1] && topic ? real(topic) : null; if (id) put(S, id, 'birth', day[0], day[0], 0.9, no, s0, s0 + str.length, { at: s0 }); } }
      // 「グレゴールという名の、のんびりした老人だ」
      if (anon && para - anon.para <= 3 && people.length && firstAt(people[0].entryId) >= anon.pos && people[0].entryId[0] === 'p' && /^[\s　「『]*$/.test(str.slice(0, people[0].start - s0)) && /^[」』]?という(?:名(?:前)?の|、?[^。、]{0,8}(?:男|女|人|者|子|少年|少女|青年|老人|老婆|娘|騎士|剣士|神父|医者|刑事|兵士))/.test(str.slice(people[0].end - s0))) { bindTo(anon, people[0].entryId); subj = people[0].entryId; }
      if (cop && !sj && !meS && (!gs || !/は$/.test(gs[0])) && anon && para - anon.para <= 8 && firstAt(cop.entryId) >= anon.pos && !/(?:名前|名|声|こと|の)(?:は|が)[^。]{0,12}$/.test(str.slice(0, cop.start - s0)) && !otherTopic(str.slice(0, cop.start - s0))) { bindTo(anon, cop.entryId); }
      if (cop && !subj) subj = cop.entryId;
      if (!subj) { const b = people.find((m) => m.entryId[0] === 'p' && /^[」』]?(?:という|といった|っていう)[^。、「」]{1,18}(?:が(?:い[たる]|いて|おり|住ん|暮らし|やって|入って|現れ|立って|あった)|だ|だった|である|であった|です|でした)/.test(str.slice(m.end - s0 + m.hon.length))); if (b) subj = b.entryId; }
      if (!subj) { const b = people.find((m) => /^の(?:声|手|足|顔|目|瞳|頬|肩|背中?|胸|口|唇|体|身体|表情|視線|指|腕|髪|耳|首|眉|額|返事|言葉|足音|笑顔|涙|心|頭)(?:は|が|も)/.test(m.after)); if (b) subj = b.entryId; }

      const carry = topic && para - topicAt <= 6 ? { id: real(topic), sure: para - topicAt <= 1 ? 0.95 : 0.8 } : null;
      const hit = RE_TRIG.test(str); const kinHit = people.length && people.some((m) => { const c1 = str.slice(Math.max(0, m.start - s0 - 12), m.start - s0); return /(?:の|、|[一-龠々ァ-ヴー]|である|だった|――|──)$/.test(c1); }); const elder = /のは、?[^。]*[のいただな]、?(おやじ|オヤジ|親父|おっさん|おっちゃん|じいさん|ばあさん|爺さん|婆さん|おかみ|大将|親方|女主人)(?:さん)?(?:だ|だった|である|であった|です|でした)[。…]?$/.exec(str.trim()); const genTail = !!elder || new RegExp('(?:' + MALE + '|' + FEMALE + '|' + NEUTER + '|人)(?:だ|だった|である|であった|です|でした)?[。…]?$').test(str.trim());
      let C = null; let made = null;
      if (hit || kinHit || genTail || gs || RE_BEASTEND.test(str)) {
        C = chunksOf(str, s0, ms); if (!C.length) return;
        const Sx = { C, carry: subj && !people.some((m) => m.entryId === subj) ? { id: subj, sure: 0.95 } : carry, pron: (w) => (J.ME.test(w) ? d.narr || null : carry ? carry.id : null) };
        const types = (id) => id[0] === 'p' || id[0] === 'a' || id[0] === 'b';
        const own = (i, opt) => {
          opt = opt || {}; const pf = !opt.noSubj && profile(C, i); if (pf) return { id: real(pf.id), sure: pf.sure, how: pf.how };
          let r = owner(Sx, i, { types, strictThing: !!opt.like, pred: !!opt.pred });
          if (r && r.how === 'subj' && r.at > i && RE_LATER.test(str.slice(C[i].s, C[r.at].s))) r = Sx.carry ? { id: Sx.carry.id, how: 'carry', sure: 0.7 } : null; // 「狐の耳があることに、あかりは」
          if (!r) return null;
          if (r.other) {
            if (lord && /^(?:主|ぬし)$/.test(String(r.who || ''))) return { id: real(lord), sure: 0.95, how: 'subj' };
            if (mirror) return { id: mirror, sure: 0.9, how: 'adn' }; const w = String(r.who || ''); if (opt.part && Sx.carry && genTail && !gs && Sx.carry.id[0] === 'p') return { id: Sx.carry.id, sure: Sx.carry.sure * 0.95, how: 'carry' }; const am = RE_ANON.exec(w); if (!am || /(?:たち|達|ら)$/.test(w)) return null; const o = anonOf(am[0], s0, para); if (o) return { id: o.id, sure: 0.9, how: 'adn' };
            if (Sx.carry && !gs && genTail) return { id: Sx.carry.id, sure: Sx.carry.sure, how: 'carry' }; // 「（戸田は）背の高い人だ」
            if (!made) made = newAnon(am[0], s0, para); return { id: made.id, sure: 0.9, how: 'adn' };
          }
          const rid = real(r.id); return { id: rid, sure: r.how === 'carry' ? r.sure * (subj && real(subj) === rid ? 1 : fresh(rid, s0)) : Math.max(0.75, r.sure || 0.9), how: r.how };
        };
        // 名前のない人が出てくる（「戸口に、男が立っていた」「耳のとがった男である」）
        if (gs && !people.some((m) => m.start - s0 >= gs.index && m.start - s0 <= gs.index + gs[0].length + 2)) { const o = anonOf(gs[1], s0, para); if (o) { made = o; if (!S.bind[o.id]) anon = o; } else if (!/(?:どんな|誰|何人|大勢の|すべての|若い)$/.test(str.slice(0, gs.index))) { made = newAnon(gs[1], s0, para); const z = /(受付|カウンター|番台|レジ|帳場)(?:の(?:奥|中|向こう|むこう))?(?:には|に|で)、?/.exec(str.slice(0, gs.index)); if (z && /^[^。]{0,14}(?:立っ|座っ|すわっ|腰かけ|い[たる]|控え)/.test(str.slice(gs.index + gs[0].length))) put(S, made.id, 'role', z[1] === 'カウンター' ? 'カウンターの人' : z[1], z[1], 0.88, no, s0, s0 + str.length, { at: s0 + z.index }); } } else if (genTail && !subj) {
          const g1 = new RegExp('(' + MALE + '|' + FEMALE + '|' + NEUTER + ')(?:だ|だった|である|であった|です|でした)?[。…]?$').exec(str.trim()) || elder;
          if (g1 && anon && para - anon.para <= 2) { if (anon.noun.indexOf(g1[1]) < 0) anon.noun.push(g1[1]); made = anon; } else if (g1 && (!carry || (carry.id === d.narr && !meS) || /(?:た|る)のは、?[^はがも。]*[。…]?$/.test(str.trim()) || /(?:見上げ|見下ろ|見やっ|振り(?:返|向)|ふり(?:かえ|む)|顔を上げ|目を(?:上げ|やっ|やる|向け|開け)|見ると|見れば|開けると|あけると|そこに(?:は|い))/.test(str.slice(0, 24)))) made = newAnon(g1[1], s0, para);
        }
        if (made && made.id[0] === 'a' && !S.bind[made.id] && /^(?:猫|犬|竜)$/.test(made.noun[0])) { const pet = S.facts.concat(S.rels).filter((f) => f.ch === no && f.id[0] === 'p' && /使い魔|飼い猫|飼い犬|愛馬|愛犬|愛猫|ペット/.test(f.k || f.val || '') && s0 - f.s < 600).pop(); if (pet) bindTo(made, pet.id); }
        if (!subj && !gs && !(made && made.id[0] === 'a')) { const z = RE_ONLYRACE.exec(str); if (z) made = newAnon(z[1], s0, para); }
        if (made && !subj) { Sx.carry = { id: real(made.id), sure: 0.9 }; }
        const X = { S, no, str, base: s0, C, own, sure: 1, dlg: false, me: d.narr ? real(d.narr) : null, carry: Sx.carry ? { id: real(Sx.carry.id), sure: Sx.carry.sure } : null };
        if (hit) readFacts(X);
        roles(X, people, subj, carry);
      }
      const def = describe(it, str, s0, ms, subj, tail);
      if (!def) worldRule(it, str, s0);
      // 話題を進める
      if (subj) setTopic(real(subj), para); else if (made) setTopic(real(made.id), para); else if (topic && ms.length && ms[0].entryId[0] !== 'p' && ms[0].subj === 'は') { /* ものの話になっても、人の話題はおぼえておく */ }
      if (subj && subj[0] === 'p') { const g = S.who[subj]; if (/^彼女/.test(str) && !S.gender[g.id]) S.gender[g.id] = { f: 0.5 }; }
    }

    // 立場・つながり（地の文と台詞で同じ）
    function roles(X, people, subj, carry) {
      const { C, str, base } = X; const spk = X.speaker;
      people.forEach((m) => { const k = KIN_HON[m.hon]; const to = X.dlg ? spk : d.narr; if (k && to && to !== m.entryId && !/^の/.test(m.after || '')) relate(m.entryId, real(to), k, X.dlg ? 0.75 : 0.9, m.start, base, str.length); });
      // 「佐吉という錠前師がいた」
      C.forEach((c, k) => {
        if (!c.ent || c.ent[0] !== 'p') return; const z = /^[」』]?(?:という|といった|っていう)(?:名(?:前)?の、?)?/.exec(str.slice(c.ce, c.ce + 12)); if (!z) return; const from = c.ce + z[0].length; let q = k + 1; while (q < C.length && C[q].s < from) q++; if (q >= C.length) return;
        let e = q; while (e < C.length - 1 && link(C[e]) && !C[e].brk && C[e].ce - C[q].s < 18) e++; const h = C[e]; if (h.ent || h.kind !== 'n' || !RE_ROLE.test(h.c) || GENERIC.test(h.c) || NOT_ROLE.has(h.c)) return; const v = str.slice(C[q].s, h.ce); put(S, real(c.ent), 'role', v.length > 14 ? h.c : v, h.c, 0.95 * X.sure, no, base, base + str.length, { at: base + C[q].s });
      });
      C.forEach((c, k) => {
        if (!c.ent || c.ent[0] !== 'p') return; const p0 = C[k - 1]; if (p0 && !p0.ent && !p0.brk && link(p0) === 'の' && W.beastOf(p0.c)) put(S, c.ent, 'race', p0.c, W.beastOf(p0.c), 0.95 * X.sure, no, base, base + str.length, { at: base + p0.s });
        const r = roleBefore(C, str, k); if (!r || W.beastOf(r.last)) return; const id = c.ent; const sure = X.sure * (r.comma ? 0.85 : 1); const at = base + r.from;
        const g = RE_MALE.test(r.last) ? 'm' : RE_FEMALE.test(r.last) ? 'f' : ''; if (g) sex(id, g, sure);
        if (r.kin && !r.plain && !r.holder && !KIN_NEAR.test(r.kin)) { put(S, id, 'role', r.text, r.last, sure, no, base, base + str.length, { at }); return; } // 「鍛冶屋の息子」
        if (r.kin) { // だれの弟か
          let to = null; let s2 = 0.9; const ord = ORD[r.last];
          if (ord) { (S.ord = S.ord || {})[id] = ord; if (!r.holder) { put(S, id, 'role', r.last, r.last, sure, no, base, base + str.length, { at }); return; } }
          if (!r.holder && !X.dlg && d.narr && d.narr !== id && KIN_MINE.test(r.last)) { relate(id, d.narr, r.kin, sure * 0.95, at, base, str.length); return; }
          if (r.holder) { const h = r.holder; if (h.ent) { if (h.ent[0] === 'p') to = h.ent; else { put(S, id, 'role', str.slice(h.s, r.chunk.ce), r.last, sure, no, base, base + str.length, { at }); return; } } else if (J.ME.test(h.c)) { to = X.dlg ? spk : d.narr; } else to = carry ? carry.id : null; s2 = 1; } else if (X.dlg) { to = spk; s2 = 0.85; } else {
            const near = people.filter((m) => m.entryId !== id && m.entryId[0] === 'p' && m.end - base <= r.from).pop(); to = subj && subj !== id ? subj : near ? near.entryId : carry && carry.id !== id ? carry.id : prev && prev !== id ? prev : null; s2 = to === d.narr ? 0.95 : 0.85; if (near && to === near.entryId && /^と(?:、|$)/.test(near.after)) { const v = pov(id); if (v && v !== to && people.some((m) => m.entryId === v && /^と/.test(m.after))) to = v; }
            if (d.narr && d.narr !== id && !(to && to !== d.narr && carry && carry.sure > 0.9)) { to = d.narr; s2 = 0.9; }
            if (!to || (to[0] === 'a' && !S.bind[to])) { const v = pov(id); if (v) { to = v; s2 = 0.6; } }
          }
          relate(id, to ? real(to) : null, r.kin, sure * (to ? s2 : 0.5), at, base, str.length); return;
        }
        if (GENERIC.test(r.last)) { // 「水売りの少女ナジャ」→ 水売り
          if (r.plain) return; const t = str.slice(r.from, r.chunk.s).replace(/の$/, ''); if (t && !NOT_ROLE.has(t) && !PRE_ROLE.test(t)) { const isRole = RE_ROLE.test(t) || /(?:売り|使い|守り|作り|見習い|屋|師|士|員|長|生)$/.test(t); put(S, id, 'role', t, t, sure * (isRole ? 0.95 : 0.5), no, base, base + str.length, { at }); } return;
        }
        if (r.org) { if (/^(?:大学|学校|会社|店|家|高校|中学|小学校|病院|社|校|部|課|組|隊)$/.test(r.text)) return; put(S, id, 'role', r.text, r.text, sure * 0.9, no, base, base + str.length, { at, org: true }); return; }
        put(S, id, 'role', r.text, r.last, sure, no, base, base + str.length, { at });
      });
      // 「村の薬師をしている」「生徒会長を務める」「薬師として働く」
      C.forEach((c, k) => {
        if (c.kind !== 'n' || c.ent) return; const af = str.slice(c.ce, c.ce + 16); const z = /^を、?(?:して(?:い|お)|やって(?:い|お)|務め|つとめ|勤め|営ん|営む|なりわい|生業|任さ|まかさ|仰せつか)|^として、?(?:働|勤|つと|仕え|暮ら|生き|雇|名を|名の|有名|知られ|腕を|そばに|側に)|^の(?:仕事|職)(?:を|に)(?:し|やっ|就|つ)|^に(?:なって|なり)(?:から)?、?(?:もう|まだ|そろそろ|はや|ようやく|まる|丸)?[一二三四五六七八九十0-9０-９半数]{1,3}(?:年|か月|ヶ月|カ月|月|週間|日)/.exec(af); if (!z || !(RE_ROLE.test(c.c) || EXTRA_ROLE.test(c.c)) || GENERIC.test(c.c) || NOT_ROLE.has(c.c) || /[？?]/.test(str) || /(?:ない|ません|なかった|たい|つもり)/.test(af.slice(z[0].length))) return;
        const o = X.own(k, { pred: true }); if (!o || !o.id || !/^[pa]/.test(o.id) || (X.dlg && o.how !== 'subj')) return; const r = roleSpan(C, str, k, 0); if (r.holder && !r.holder.ent) return; if (RE_KIN.test(c.c) && !ORD[c.c]) return; put(S, o.id, 'role', r.text, c.c, 0.92 * o.sure * X.sure, no, base, base + str.length, { at: base + r.from });
      });
      // 台詞の中の「リオは薬師なの」
      if (X.dlg && people.length === 1 && /^(?:は|って|が)$/.test(people[0].subj) && !/[？?]/.test(str) && people[0].entryId !== spk) {
        const m = people[0]; const l = C[C.length - 1]; const from = m.end - base + m.hon.length + m.subj.length; if (l && l.kind === 'n' && !l.ent && l.s >= from && l.s - from <= 14 && !/[はが、]/.test(str.slice(from, l.s).replace(/^、/, '')) && (J.COPULA.test(l.t) || !l.t || /^(?:なの|なんだ|なのよ|だよ|だぞ|さ|よ|だって|なんだよ|なのさ)/.test(l.t)) && !/^(?:か|だろう|かも|じゃな|ではな|みたい|らし)/.test(l.t) && (RE_ROLE.test(l.c) || EXTRA_ROLE.test(l.c)) && !GENERIC.test(l.c) && !NOT_ROLE.has(l.c) && !RE_KIN.test(l.c)) { const r = roleSpan(C, str, l.i, 0); if (!r.holder) put(S, m.entryId, 'role', r.text, l.c, 0.8 * X.sure, no, base, base + str.length, { at: base + r.from }); }
      }
      // 「ナジャは水売りだ」「職業は盾役の重戦士」「入社五年目」
      const L = C[C.length - 1]; if (!X.dlg || X.selfRole) {
        C.forEach((c, k) => {
          if (c === L || (c.ent && !(c.ent[0] === 'o' && EXTRA_ROLE.test(c.c))) || c.kind !== 'n' || c.x || c.brk !== '、' || !(/^(?:で|であり|だが|だけど|だし|だから)$/.test(c.t) || (!c.t && !subj && !X.dlg && k < 4))) return;
          if (!(RE_ROLE.test(c.c) || W.PEOPLE.has(c.c) || EXTRA_ROLE.test(c.c)) || GENERIC.test(c.c) || NOT_ROLE.has(c.c)) return; if (!c.t && (RE_KIN.test(c.c) && !ORD[c.c])) return; const r = roleSpan(C, str, k, 0); if (r.holder && !r.holder.ent) return;
          const nx = C[k + 1]; if (!c.t && nx && nx.ent) return; // 「主人、惣兵衛は」は、名前の前の役目として読む
          const o = X.own(k, { pred: true }); if (!o || !o.id || (o.id[0] !== 'p' && o.id[0] !== 'a')) return; if (RE_KIN.test(c.c) && !ORD[c.c]) { if (!X.dlg && KIN_NEAR.test(c.c) && d.narr && o.id !== d.narr && !(r.holder && r.holder.ent)) relate(o.id, d.narr, kinOf(c.c), 0.9 * o.sure, base + c.s, base, str.length); return; } if (ORD[c.c]) (S.ord = S.ord || {})[o.id] = ORD[c.c];
          put(S, o.id, 'role', r.text, c.c, (c.t ? 0.88 : 0.72) * o.sure * X.sure, no, base, base + str.length, { at: base + r.from });
        });
        const job = /(職業|仕事|役職|身分|肩書き?|クラス|ジョブ|正体|役目)は、?/.exec(str); const k0 = job ? chunkAt(C, job.index + job[0].length) : -1;
        const last = job ? C.slice(Math.max(0, k0)).filter((c) => c.kind === 'n' && (!c.ent || c.ent[0] === 't') && (J.COPULA.test(c.t) || !c.t)).pop() : L;
        if (last && last.kind === 'n' && (!last.ent || job) && (J.COPULA.test(last.t) || !last.t) && !/^(?:では|じゃな|でな|ではな|の?よう|みたい|だろう|か)/.test(last.t) && (job ? true : (RE_ROLE.test(last.c) || RE_ROLE.test(last.c.replace(/さん$/, '')) || EXTRA_ROLE.test(last.c) || /^(?:[一二三四五六]年生?|主)$/.test(last.c)) && !GENERIC.test(last.c)) && (!NOT_ROLE.has(last.c) || (last.c === '主' && C[last.i - 1] && link(C[last.i - 1]) === 'の' && !C[last.i - 1].brk))) {
          const kin = RE_KIN.exec(last.c); const r = roleSpan(C, str, last.i, job ? k0 : 0); const o = job ? (X.own(chunkAt(C, job.index), { part: true }) || (carry ? { id: carry.id, sure: 0.8 } : null)) : X.own(last.i, { pred: true });
          if (o && o.id && (o.id[0] === 'p' || o.id[0] === 'a')) {
            if (kin && r.holder && r.holder.ent && r.holder.ent[0] === 'p') { if (r.holder.ent !== o.id) relate(o.id, r.holder.ent, kinOf(last.c), 0.95 * o.sure * X.sure, base + last.s, base, str.length); } else if (kin && !X.dlg && KIN_NEAR.test(last.c) && d.narr && o.id !== d.narr && !r.holder) relate(o.id, d.narr, kinOf(last.c), 0.9 * o.sure, base + last.s, base, str.length); else if (!kin || r.text !== last.c) { if (!(r.holder && !r.holder.ent)) put(S, o.id, 'role', r.text, last.c, (job ? 1 : 0.9) * o.sure * X.sure, no, base, base + str.length, { at: base + r.from }); }
          }
        }
        else if (last && !job && last.kind === 'n' && !last.ent && /^(?:孫?娘|息子|倅|せがれ|令嬢|令息|御曹司|若旦那|跡取り(?:娘|息子)?)$/.test(last.c) && (J.COPULA.test(last.t) || !last.t || /^よ/.test(last.t)) && C[last.i - 1] && !C[last.i - 1].brk && link(C[last.i - 1]) === 'の' && (C[last.i - 1].ent ? C[last.i - 1].ent[0] === 'o' : C[last.i - 1].kind === 'n' && !NOT_ROLE.has(C[last.i - 1].c) && (RE_ROLE.test(C[last.i - 1].c) || /.(?:屋|商会|商店|店|宿|堂|亭|軒|工房|組|社|院|寺|神社|道場|家|家主)$/.test(C[last.i - 1].c)))) { const p = C[last.i - 1]; const o = X.own(last.i, { pred: true }); if (o && o.id && (o.id[0] === 'p' || o.id[0] === 'a')) put(S, o.id, 'role', p.c + 'の' + last.c, last.c, 0.9 * o.sure * X.sure, no, base, base + str.length, { at: base + p.s }); }
        else if (last && !job && last.kind === 'n' && !last.ent && (GENERIC.test(last.c) || last.c === '子') && (J.COPULA.test(last.t) || !last.t)) { const z = C[last.i - 1]; const p = last.c === '子' && z && z.t === 'の' && /^[男女]$/.test(z.c) ? C[last.i - 2] : z; if (p && !p.ent && !p.brk && p.kind === 'n' && link(p) === 'の' && (RE_ROLE.test(p.c) || /^[一二三四五六]年生?$/.test(p.c)) && !NOT_ROLE.has(p.c) && !RE_KIN.test(p.c)) { const o = X.own(last.i, { pred: true }); const r = roleSpan(C, str, p.i, 0); if (o && o.id && (o.id[0] === 'p' || o.id[0] === 'a') && !(r.holder && !r.holder.ent)) put(S, o.id, 'role', r.text, p.c, 0.9 * o.sure * X.sure, no, base, base + str.length, { at: base + r.from }); } }
        if (last && !job && last.kind === 'n' && (!last.ent || last.ent[0] === 'b') && J.COPULA.test(last.t) && !/^(?:では|じゃな|でな|ではな|の?よう|みたい|だろう|か)/.test(last.t) && W.beastOf(last.c) && !(C[last.i - 1] && link(C[last.i - 1])) && !X.dlg) { const o = X.own(last.i, { pred: true }); if (o && o.how === 'subj' && /^p/.test(o.id) && people.some((m) => real(m.entryId) === o.id && m.subj === 'は')) put(S, o.id, 'race', last.c, W.beastOf(last.c), 0.9 * o.sure, no, base, base + str.length, { at: base + last.s }); }
        const was = /(?:元は|もとは|元々は|もともとは|かつては|以前は|昔は)、?([^。、]{1,16}?)(?:だった|であった|で、|である|だ。|だが)/.exec(str); if (was && (RE_ROLE.test(was[1]) || /(?:頭|長|主|役)$/.test(was[1])) && !/[はがを]/.test(was[1])) { const o = X.own(chunkAt(C, was.index + was[0].indexOf(was[1])), {}); if (o) put(S, o.id, 'role', '元は' + was[1], was[1], 0.95 * o.sure * X.sure, no, base, base + str.length, { at: base + was.index, was: true }); }
      }
      void L;
    }
    function roleSpan(C, str, i, min) {
      let from = C[i].s; let j = i; let holder = null; { const c = C[i - 1]; if (c && c.ent && !c.brk && i > min && /^の(?:ただ|たった)?(?:ひとり|一人|唯一|最初|最後|一番|いちばん)の$/.test(c.t)) return { from, text: C[i].c, holder: c }; }
      while (j > min) { const c = C[j - 1]; if (c.brk || c.x || c.kind !== 'n') break; const lk = link(c); if (!lk) break; if (c.ent || J.ME.test(c.c) || /^(?:彼|彼女|自分)$/.test(c.c)) { holder = c; if (c.ent && c.ent[0] !== 'p') from = c.s; break; } if (/^(?:この|その|あの|ここ|隣|一人|ひとり|ただ|今)$/.test(c.c) || /(?:歳|才|がらみ|すぎ|過ぎ|前後)$/.test(c.c) || C[i].ce - c.s > 18) break; from = c.s; j--; }
      return { from, text: str.slice(from, C[i].ce).replace(/^(?:この|その|あの)/, ''), holder };
    }
    function sex(id, g, w) { const o = S.gender[id] = S.gender[id] || {}; o[g] = (o[g] || 0) + w; }
    function relate(id, to, k, sure, at, s, len) { if (id === to) return; S.rels.push({ id, to, k, sure: Math.min(1, sure), ch: no, s, e: s + len, at }); const g = RE_MALE.test(k) ? 'm' : RE_FEMALE.test(k) ? 'f' : ''; if (g) sex(id, g, 1); }

    function dialogue(it, str, s0, ms) {
      const g = it.g; let sp = d.speak[g]; const intro = d.intro[g]; if (sp && sp.id.startsWith('n:')) { const o = anonOf(sp.id.slice(2), s0, it.para) || (anon && it.para - anon.para <= 1 ? anon : null) || (sp.w >= 0.6 ? newAnon(sp.id.slice(2), s0, it.para) : null); sp = o ? { id: real(o.id), w: sp.w * 0.9 } : null; } const people = ms.filter((m) => m.entryId[0] === 'p');
      // 名前の分からなかった人が、名乗った
      if (intro && anon && it.para - anon.para <= 14 && firstAt(intro) >= anon.pos) bindTo(anon, intro);
      if (intro && firstAt(intro) >= s0) setTopic(intro, it.para);
      const id = sp ? sp.id : null; (d.heard = d.heard || [])[g] = id ? { id, w: sp.w } : null; if (id) { (S.lines[id] = S.lines[id] || []).push({ no, s: s0, e: it.end, w: sp.w }); } else if (anon && it.para - anon.para <= 2) (S.lines[anon.id] = S.lines[anon.id] || []).push({ no, s: s0, e: it.end, w: 0.3 });
      people.forEach((m) => { const nm = x.slice(m.start, m.end + m.hon.length); const o = S.call[m.entryId] = S.call[m.entryId] || {}; if (id !== m.entryId) o[nm] = (o[nm] || 0) + 1; });
      // 台詞の中に書いてあること（名前のある人の話か、自分の話だけを読む）
      const parts = []; let p0 = 0; const re = /[。！？!?…]+|\n/g; let m; while ((m = re.exec(str)) !== null) { parts.push([p0, m.index + m[0].length]); p0 = m.index + m[0].length; } if (p0 < str.length) parts.push([p0, str.length]);
      let selfOn = false; let about = null; let roleWait = null; let kinWait = null;
      parts.forEach(([a0, b0]) => {
        const t = str.slice(a0, b0); const at = s0 + a0; if (!t.trim()) return; const mm = ms.filter((q) => q.start >= at && q.end <= at + t.length); if (intro && mm.some((q) => q.entryId === intro)) selfOn = true; const pp = mm.filter((q) => q.entryId[0] === 'p'); const me = new RegExp('(?:^|[、。　\\s])' + MEW + '(?:は|が|も|、|って)').test(t); const hit = RE_TRIG.test(t);
        if (!(hit || pp.length || ((me || selfOn) && id))) { describe({ start: at, end: at + t.length, para: it.para, dlg: true }, t, at, mm, null, null); worldRule({ dlg: true, para: it.para }, t, at); return; }
        if (id && me && !/[？?]/.test(t)) { const z = RE_IAM.exec(t); if (z && W.beastOf(z[2])) put(S, real(id), 'race', z[1] + z[2], W.beastOf(z[2]), 0.92 * Math.max(0.8, sp.w), no, at, at + t.length, { at }); }
        const C = chunksOf(t, at, mm); if (!C.length) return; const ask = /[？?]/.test(t) || (/(?:か|かい|かね|の)$/.test(t.replace(/[。！？!?…\s]+$/, '')) && !(selfOn && /^[^はがも、。]{1,20}(?:な|です)の。?$/.test(t))); // 名乗ったすぐあとの「薬師なの」は、たずねていない
       
        const Sx = { C, carry: null, pron: (w) => (J.ME.test(w) ? id : null) };
        const own = (i, opt) => {
          const pf = profile(C, i); if (pf) return { id: pf.id, sure: 0.9, how: pf.how };
          if (opt && opt.pred && id && (me || (selfOn && !ask)) && !pp.some((q) => q.entryId !== id && q.subj)) return { id, sure: sp.w * 0.95, how: 'subj' };
          const r = owner(Sx, i, { types: (z) => z[0] === 'p', strictThing: true }); if (r && !r.other) { if (r.id === id && !me && !pp.some((q) => q.entryId === id)) return null; return { id: r.id, sure: (r.id === id ? sp.w * 0.95 : 0.85) * (ask ? 0.8 : 1), how: r.how }; } if (r && r.other) return null;
          if (id && (me || (selfOn && !ask)) && !pp.some((q) => q.entryId !== id && q.subj)) return { id, sure: sp.w * (me ? 0.95 : 0.9), how: 'subj' };
          if (about && !me && !ask && !pp.length && !/(?:は|が|も)[、一-龠ァ-ヴー]/.test(t.slice(0, 14))) return { id: about, sure: 0.8, how: 'carry' };
          if (id && opt && opt.like && !ask && !/(?:さん|あの人|あいつ|彼|彼女|みんな)(?:は|が|も|って)/.test(t)) return { id, sure: sp.w * 0.7, how: 'subj' };
          return null;
        };
        const X = { S, no, str: t, base: at, C, own, sure: 1, dlg: true, me: id, carry: id && !ask ? { id, sure: sp.w * 0.8 } : null, speaker: id, selfRole: selfOn || me || !!(about && !pp.length) };
        if (hit) readFacts(X); roles(X, pp, null, null);
        { const z = RE_YOUR.exec(t); const you = z && (d.chain || []).find((c) => c.i === g); const last = z && ms.filter((q) => q.entryId[0] === 'p' && q.end <= at + z.index).pop(); if (z && last && you && !pp.length) { const pv = (d.heard || [])[g - 1]; const y = you.q.voc && you.q.voc !== last.entryId ? you.q.voc : pv && pv.w >= 0.5 && (!id || real(pv.id) !== id) ? real(pv.id) : null; if (y && y[0] === 'p' && y !== last.entryId) relate(y, last.entryId, kinOf(z[1]), 0.85, at + z.index, at, t.length); } }
        // 「それから、弟の専務。桐生浩二といいます」
        if (roleWait && pp.length === 1 && /^と(?:いい|申し|言い)ます|^って(?:いう|言う)|^という(?:んだ|んです|者|男|女)?[。」]?$/.test(t.slice(pp[0].end - at + pp[0].hon.length))) put(S, pp[0].entryId, 'role', roleWait.v, roleWait.v, 0.85, no, roleWait.s, at + t.length, { at: roleWait.s });
        if (kinWait && id && pp.length === 1 && pp[0].entryId !== real(id) && !t.slice(0, pp[0].start - at).trim() && /^(?:と(?:いい|申し|言い)ます|って(?:いう|言う)|です|だ[。よけ])/.test(t.slice(pp[0].end - at + pp[0].hon.length))) relate(pp[0].entryId, real(id), kinWait.k, 0.95 * Math.max(0.7, sp.w), kinWait.s, kinWait.s, at + t.length - kinWait.s); { const z = !pp.length && /^[^。]{0,8}?(?:^|[、　]|うちの|僕の|ぼくの|俺の|私の|わたしの)(お?(?:父|母|兄|姉|弟|妹|祖父|祖母|叔父|叔母|伯父|伯母|娘|息子|夫|妻)(?:さん|親)?)(?:が|は|も)/.exec(t); kinWait = z && kinOf(z[1]) && !ask ? { k: kinOf(z[1]), s: at } : null; }
        { const z = !pp.length && /(?:^|[、。　])([^、。はがを]{1,14}?)(?:(?:です|だ|でございます|じゃ)(?:よ|ね|わ|な|ぜ|けど)*)?[。]$/.exec(t); roleWait = z && RE_ROLE.test(z[1]) ? { v: z[1].replace(/^.*の/, ''), s: at } : null; }
        { const l = pp[pp.length - 1]; const z = l && t.slice(l.end - at + l.hon.length); if (l && (pp.length === 1 || /^(?:は|が)$/.test(l.subj) || /^、/.test(z)) && l.entryId !== id && (/^(?:は|、[^。]*(?:歳|才)|(?:です|だ|である|でした)?[。！]?$)/.test(z))) about = l.entryId; else if (pp.length || me) about = null; }
        describe({ start: at, end: at + t.length, para: it.para, dlg: true }, t, at, mm, null, null); worldRule({ dlg: true, para: it.para }, t, at);
      });
    }

    // ───── 場所・もの・生き物などの、説明の文 ─────
    function describe(it, str, s0, ms, subj, before) {
      const t = str.replace(/[\s　]+$/, ''); const list = ms.filter((m) => m.entryId[0] !== 'p' || true); let main = null; let best = 0;
      list.forEach((m) => {
        const pre = t.slice(0, m.start - s0); const post = t.slice(m.end - s0 + m.hon.length); let v = 0; const cop = /(?:だ|である|だった|であった|です|でした|という|といわれる|と呼ばれる|ている|ていた|。|のことである|らしい|ある|あった|する|した)[。！…]?$/.test(t);
        if (/^[」』》】]?とは[、一-龠ァ-ヴーぁ-ん]/.test(post) && !/^[」』》】]?とは(?:違|別|話|いえ|言え|思え)/.test(post)) v += 4; else if (/^[」』》】]?は[、]?/.test(post) && m.entryId[0] !== 'p') v += /(?:だ|である|だった|であった|です|という|いわれて|言われて|呼ばれて|ている|の[一-龠]{1,4}。?)[。！]?$/.test(t) ? 3 : 1; else if (DESC_NAME.test(post)) v += 3;
        if (m.entryId[0] === 'p') { if (v < 3 || it.dlg) return; }
        if (/(?:ここ|そこ|あそこ|それ|これ|あれ|名|名前|街の名|村の名)(?:は|が|こそ)、?[^。]{0,16}$/.test(pre) || (!pre.trim() && COP_END.test(post) && post.length <= 6)) v += 3;
        const mod = /([^、。「」]{3,24})(?:の|な|た|る|い)(?:[一-龠]{1,3})?$/.exec(pre.replace(/[「『《]$/, '')); if (mod && !/(?:その|この|あの)$/.test(pre)) v += 1.2;
        if (S.who[m.entryId].first && S.who[m.entryId].first.ch === no && S.who[m.entryId].first.pos === m.start) v += 1;
        if (!cop) v -= 0.5; if (t.length > 110) v -= 1; if (it.dlg) v -= 0.8;
        (S.desc[m.entryId] = S.desc[m.entryId] || []).push({ v, ch: no, s: s0, e: s0 + t.length, para: it.para }); if (v > best) { best = v; main = m.entryId; }
      });
      // 名前の出てこない続きの文（「大陸じゅうから魔法使いの卵が集まる、三百年の歴史をもつ学校だ。」）
      if (!it.dlg && !list.length && !subj && tail && tail.para === it.para && s0 - tail.end <= 1 && /(?:だ|である|だった|であった|です|という|らしい|ている|いた)[。！]?$/.test(t) && !/^(?:だが|しかし|そして|それから|すると|でも|けれど|私|僕|俺|おれ|ぼく|わたし)/.test(t)) { const l = S.desc[tail.id]; const z = l && l[l.length - 1]; if (z && z.e === tail.end && z.e - z.s + t.length < 150) { z.e = s0 + t.length; z.v += 1; tail = { id: tail.id, para: it.para, end: s0 + t.length }; return; } }
      if (!it.dlg) tail = main && best >= 2 && main[0] !== 'p' ? { id: main, para: it.para, end: s0 + t.length } : null; void before; return !!main && main[0] !== 'p' && best >= 5 && !RE_WORLD.test(t);
    }
    function worldRule(it, str, s0) {
      const t = str.replace(/[\s　]+$/, ''); const pre = said; said = { t, s: s0, e: s0 + t.length, para: it.para, dlg: !!it.dlg };
      if (RE_THATRULE.test(t) && pre && pre.dlg === !!it.dlg && it.para - pre.para <= 1 && s0 - pre.e <= 4 && pre.t.length >= 8 && pre.t.length <= 160 && !/[？?]$/.test(pre.t) && ((RE_GENERAL.test(pre.t.replace(/[」』]$/, '')) && !/た[。！]?$/.test(pre.t)) || RE_RULE.test(pre.t)) && !S.men[no].some((m) => m.entryId[0] === 'p' && m.start >= s0 && m.end <= s0 + t.length) && !RE_MYRULE.test(t)) {
        const b = S.world[S.world.length - 1]; if (b && b.ch === no && b.e === pre.e) { b.e = s0 + t.length; b.v += 2; } else S.world.push({ v: 4.5, ch: no, s: pre.s, e: s0 + t.length, para: pre.para, dlg: !!it.dlg }); return;
      }
      if (!it.dlg && RE_RULEON.test(t)) { ruleOn = { para: it.para, end: s0 + t.length }; if (t.length < 28) return; } else if (ruleOn && ruleOn.para === it.para && !it.dlg && t.length >= 10 && t.length <= 160) { const near = s0 - ruleOn.end <= 90; if (!near) ruleOn = null; } if (t.length < 10 || t.length > 160 || (/^[\s　]*[^、。はがを]{1,14}とは、/.test(t) && !RE_WORLD.test(t))) return; let h = RE_WORLD.exec(t); if (h && h.index && /[どそあこ]$/.test(t.slice(0, h.index))) h = null; const r = RE_RULE.test(t.replace(/取り決まり/g, '')) && !RE_FATE.test(t); const kindOf = !it.dlg && !h && !r && RE_KINDOF.test(t) && !RE_KINDNOT.test(t); if (!h && !r && !kindOf && !(ruleOn && ruleOn.para === it.para && !it.dlg)) return; const g = RE_GENERAL.test(t.replace(/[」』]$/, '')); const any = RE_ANYONE.test(t); if (!h && !it.dlg && /(?:(?:と|ように)[^。、]{0,14}(?:思|考え|言|感じ|信じ|見え)[^。、]{0,8}|こと(?:に|と)?(?:なる|なります|なった|なりました|した|しました))。?$/.test(t)) return;
      let v = (h ? 3 : 0) + (r ? 2 : 0) + (g ? 1 : 0) + (any ? 1.5 : 0) + (it.dlg ? -0.5 : 0); if (h && /見(?:ない|かけない|慣れない)顔|来た(?:ばかり|の)|初めて|はじめて|生きて(?:いけ|いく)|暮らして|会(?:った|う)|仕事|住んで/.test(t) && !r) v -= 2; if (!it.dlg && ruleOn && ruleOn.para === it.para && s0 - ruleOn.end <= 90 && (r || /(?:ない|ぬ|という|そうだ|る)。?$/.test(t))) { v += r ? 2.2 : 1.5; ruleOn.end = s0 + t.length; } if (kindOf) v += 1.2; if (/[？?]$/.test(t)) v -= 2; if (h && !g) v -= 1; if (!h && !any) v -= 1.2; { const who = S.men[no].some((m) => m.entryId[0] === 'p' && m.start >= s0 && m.end <= s0 + t.length); if (RE_NORI.test(t) && !who && !new RegExp('(?:^|[、。　\\s])' + MEW + '(?:は|が|の|に)').test(t)) v += 2.5; if (who && /しか(?:いない|おらぬ|おらん|いなかった|知らない|知らぬ)/.test(t)) v -= 3; }
      const L = S.world[S.world.length - 1]; if (v >= 3.5) S.world.push({ v, ch: no, s: s0, e: s0 + t.length, para: it.para, dlg: !!it.dlg }); void L;
    }
    // 「生徒は卒業するまで、寮を変えることができない。」：決まりの文のすぐあとに続く、決まりの文
    S.world.filter((w) => w.ch === no && !w.dlg).forEach((w) => { const p = a.paragraphs[w.para]; const rest = x.slice(w.e, p.end); const m = /^[^。「」]{8,80}。/.exec(rest); if (m && /(?:できない|られない|ならない|いけない|決まり|からだ|ためだ|だけだ)。$/.test(m[0]) && !S.world.some((z) => z.ch === no && z.s === w.e)) w.e += m[0].length; });
  }

  // ───── まとめ ─────
  const LABEL = { age: '年齢', birth: '誕生日', from: '出身', height: '身長', build: '体つき', hair: '髪', eyes: '瞳', looks: '見た目', race: '種族', role: '立場', trait: '性格', like: '好き', hate: '嫌い', good: '得意', weak: '苦手', me: '一人称', speech: '話し方' };
  const ORDER = Object.keys(LABEL);
  function finish(S) {
    const real = (id) => { let z = id; let g = 0; while (z && S.bind[z] && g++ < 5) z = S.bind[z]; return z; };
    const P = {}; S.R.people.forEach((g) => { P[g.id] = { id: g.id, name: g.name, forms: g.forms.slice(), reading: g.reading || '', n: 0, sure: g.sure, chs: [], first: g.first, facts: {}, rels: [], quotes: [], g }; });
    (S.alias || []).forEach(([a, b]) => { const p = P[a]; const q = P[real(b)]; if (!p || !q || p === q) return; q.forms = q.forms.concat(p.forms); if (p.g.n > q.g.n) { q.name = p.name; q.reading = p.reading || q.reading; } q.sure = q.sure || p.sure; p.gone = true; });
    S.men.forEach((l, no) => l.forEach((m) => { const p = P[real(m.entryId)]; if (!p) return; p.n++; if (p.chs[p.chs.length - 1] !== no) p.chs.push(no); }));
    S.R.people.forEach((g) => { if (!g.nameless) return; const p = P[g.id]; p.nameless = true; S.docs.forEach((d, no) => { if (d.narr === g.id) { p.n += (d.me || []).length; p.chs.push(no); } }); });
    // 肩書き（「アガサ校長」「ラシード将軍」）
    S.R.people.forEach((g) => g.cands.forEach((c) => { if (!c.first) return; Object.keys(c.titles || {}).forEach((t) => { if (!/^(?:先輩|後輩|少年|少女|老人|青年|君|さん)$/.test(t)) S.facts.push({ id: g.id, key: 'role', val: t, norm: t, sure: 0.95, ch: c.first.ch, s: c.first.pos, e: c.first.pos, at: c.first.pos, title: true, count: c.titles[t] }); }); Object.keys(c.roles || {}).forEach((t) => { if (!W.KIN[t] && !GENERIC.test(t) && !NOT_ROLE.has(t)) S.facts.push({ id: g.id, key: 'role', val: t, norm: t, sure: 0.9, ch: c.first.ch, s: c.first.pos, e: c.first.pos, at: c.first.pos, title: true, count: c.roles[t] }); }); if (c.hons && c.hons.先生) S.facts.push({ id: g.id, key: 'role', val: '先生', norm: '先生', sure: 0.85, ch: c.first.ch, s: c.first.pos, e: c.first.pos, at: c.first.pos, title: true, count: c.hons.先生 }); }));
    const by = {};
    S.facts.forEach((f) => { const id = real(f.id); const p = P[id]; if (!p) return; const k = id + '\t' + f.key + '\t' + f.norm; const o = by[k]; const w = { ch: f.ch, s: f.s, e: f.e, at: f.at }; if (o) { o.count += f.count || 1; if (!f.title) o.at.push(w); else if (!o.at.length) o.at.push(w); if (f.sure > o.sure) { o.sure = f.sure; if (!f.title && f.val.length <= 18) o.val = o.val.length >= f.val.length ? o.val : f.val; } else if (f.val.length > o.val.length && f.val.length <= 18 && !f.title) o.val = f.val; return; } by[k] = { key: f.key, val: f.val, norm: f.norm, sure: f.sure, count: f.count || 1, at: [w], seems: f.seems, about: f.about, lived: f.lived, org: f.org, style: f.style, was: f.was }; (p.facts[f.key] = p.facts[f.key] || []).push(by[k]); });
    // 同じことの言いかえを、1つにまとめる
    Object.keys(P).forEach((id) => {
      const F = P[id].facts; Object.keys(F).forEach((k) => {
        let l = F[k]; l.forEach((f) => { f.sure = Math.min(1, f.sure + 0.12 * Math.min(3, f.count - 1)); }); { const cut = P[id].n >= 40 ? 0.7 : P[id].n >= 15 ? 0.6 : 0.4; l = l.filter((f) => f.sure >= cut); }
        if (k === 'role') l = l.filter((f) => !l.some((g) => g !== f && g.sure >= f.sure - 0.25 && g.val.length > f.val.length && (g.val.endsWith(f.val) || g.norm === f.norm)));
        if (k === 'age') { const say = l.filter((f) => !f.seems && !f.about && !f.lived); if (say.length) l = l.filter((f) => !f.about || say.every((g) => Math.abs(g.norm - f.norm) > 6)); }
        if (k === 'build') { const OPP = [/高い|長身/, /低い|小柄/, /やせ|細身|きゃしゃ/, /太|ふくよか|がっしり|大柄/]; l.forEach((f) => { const z = OPP.findIndex((r) => r.test(f.norm)); if (z < 0) return; const o = l.find((g) => g !== f && OPP[z ^ 1].test(g.norm) && g.sure * g.count >= f.sure * f.count); if (o) f.sure *= 0.6; }); }
        if (k === 'trait' || k === 'build' || k === 'looks') l = l.filter((f) => !l.some((g) => g !== f && g.norm.length > f.norm.length && g.norm.endsWith(f.norm) && g.sure >= f.sure - 0.2));
        l.sort((a, b) => b.sure * Math.min(3, b.count) - a.sure * Math.min(3, a.count) || a.at[0].ch - b.at[0].ch || a.at[0].s - b.at[0].s); F[k] = l;
      });
    });
    voices(S, P, real);
    if (S.ord) { const o = {}; Object.keys(S.ord).forEach((k) => { o[real(k)] = S.ord[k]; }); Array.from(new Set(S.narr.map((r) => real(r.id)))).forEach((n) => { if (!o[n]) return; Object.keys(o).forEach((k) => { if (k === n || !P[k] || o[k][1] !== o[n][1] || o[k][0] === o[n][0]) return; const older = o[k][0] < o[n][0]; const f = (P[k].facts.role || []).find((z) => ORD[z.norm]); if (!f) return; const w = f.at[0]; S.rels.push({ id: k, to: n, k: older ? (o[k][1] === 'f' ? '姉' : '兄') : o[k][1] === 'f' ? '妹' : '弟', sure: 0.85, ch: w.ch, s: w.s, e: w.e, at: w.at }); }); }); }
    // つながり
    const seen = {}; S.rels.forEach((r) => {
      const a = real(r.id); const b = r.to ? real(r.to) : null; if (!P[a] || (b && !P[b]) || a === b) return; const k = a + '\t' + (b || '') + '\t' + r.k; const w = { ch: r.ch, s: r.s, e: r.e, at: r.at };
      if (seen[k]) { seen[k].count++; seen[k].at.push(w); seen[k].sure = Math.min(1, Math.max(seen[k].sure, r.sure) + 0.1); return; } const o = { a, b, k: r.k, sure: r.sure, count: 1, at: [w] }; seen[k] = o;
    });
    Object.keys(seen).map((k) => seen[k]).sort((p, q) => q.sure * q.count - p.sure * p.count).forEach((o) => {
      if (!o.b && Object.keys(seen).some((k) => seen[k] !== o && seen[k].a === o.a && seen[k].k === o.k && seen[k].b)) return;
      if (o.b && Object.keys(seen).some((k) => { const z = seen[k]; return z !== o && z.a === o.a && z.k === o.k && z.b && z.sure * z.count > o.sure * o.count * 1.6; })) return; // 「だれの妹か」が分かれたら、よりはっきりしている方
      P[o.a].rels.push(o); if (o.b) P[o.b].rels.push(o);
    });
    Object.keys(P).forEach((id) => { const p = P[id]; const g = S.gender[id]; if (g) { const m = g.m || 0; const f = g.f || 0; if (Math.max(m, f) >= 0.8 && Math.max(m, f) > Math.min(m, f) * 2) p.sex = m > f ? '男性' : '女性'; } const c = Object.assign({}, S.call[id] || {}); (S.alias || []).forEach(([a, b]) => { if (real(b) === id) Object.keys(S.call[a] || {}).forEach((w) => { c[w] = (c[w] || 0) + S.call[a][w]; }); }); p.calls = Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, 6).map((w) => [w, c[w]]); });
    const quotes = (l) => { const u = []; (l || []).slice().sort((a, b) => b.v - a.v || a.ch - b.ch || a.s - b.s).forEach((q) => { if (u.length < 3 && (q.v >= 1.9 || !u.length) && !u.some((z) => z.ch === q.ch && z.s < q.e && q.s < z.e)) u.push(q); }); return u.sort((a, b) => a.ch - b.ch || a.s - b.s); };
    Object.keys(P).forEach((id) => { P[id].quotes = quotes(S.desc[id]).filter((q) => q.v >= 2.9); });
    // 「銀座の。」のような短すぎる文は、そのまわりの文もつなげて見せる
    const widen = (q) => {
      if (q.e - q.s >= 14) return q; const d = S.docs[q.ch]; const g = d.a.dialogues.find((z) => z.innerStart <= q.s && q.e <= z.innerEnd + 1); const p = g ? { start: g.innerStart, end: g.innerEnd } : d.a.paragraphs[q.para]; if (!p || p.start > q.s || p.end < q.e - 1) return q;
      if (p.end - p.start <= 70) return g || !/[「『]/.test(d.text.slice(p.start, p.end)) ? Object.assign({}, q, { s: p.start, e: p.end }) : q; let s = q.s; let e = q.e;
      for (let i = 0; i < 3 && e - s < 14; i++) { const m = /^[\s　]*[^。！？!?「『\n]{1,60}[。！？!?…]+/.exec(d.text.slice(e, p.end)); if (m) { e += m[0].length; continue; } const b = d.text.slice(p.start, s).replace(/[。！？!?…\s　]+$/, ''); if (!b || /[」』]$/.test(b)) break; const k = Math.max(b.lastIndexOf('。'), b.lastIndexOf('？'), b.lastIndexOf('！'), b.lastIndexOf('」'), b.lastIndexOf('…')); if (s - (p.start + k + 1) > 70) break; s = p.start + k + 1; }
      return Object.assign({}, q, { s, e });
    };
    const others = (l) => l.map((c) => { const at = []; S.all.forEach((q, no) => q.forEach((m) => { if (m.entryId === c.id) at.push(no); })); return { id: c.id, name: c.name, n: at.length || c.n, sure: c.sure, chs: Array.from(new Set(at)), first: c.first, kind: c.kind || '', quotes: quotes(S.desc[c.id]).map(widen) }; });
    return { people: S.R.people.map((g) => P[g.id]).filter((p) => !p.gone).sort((p, q) => q.n - p.n), places: others(S.R.places), orgs: others(S.R.orgs), things: others(S.R.things), creatures: others(S.R.creatures), world: S.world.slice(), narrators: S.narr.slice(), maybe: (S.R.maybe || []).slice(0, 60).map((c) => ({ name: c.name, n: c.n, first: c.first })) };
  }

  /** 台詞から、一人称と話し方をまとめる */
  function voices(S, P, real) {
    const L = {}; Object.keys(S.lines).forEach((id) => { const z = real(id); if (P[z]) L[z] = (L[z] || []).concat(S.lines[id]); });
    // 地の文の「ぼく」は、語り手の一人称
    const nar = {}; S.narr.forEach((r) => { const o = nar[r.id] = nar[r.id] || {}; o[r.word] = (o[r.word] || 0) + 1; });
    Object.keys(P).forEach((id) => {
      const me = {}; const ends = {}; let total = 0; const why = {}; const p = P[id];
      (L[id] || []).forEach((l) => {
        const t = S.docs[l.no].text.slice(l.s, l.e); let m; const got = new Set(); RE_ME.lastIndex = 0;
        while ((m = RE_ME.exec(t)) !== null) { const w = m[0].replace(/(?:たち|達|ら)$/, ''); const b = t[m.index - 1] || ''; if (RE_KJ.test(b) && RE_KJ.test(w[0])) continue; if (ME_WEAK.test(w) && !/^(?:は|が|、|も)/.test(t.slice(m.index + m[0].length))) continue; if (w === 'うち' && /[のたるいな]$/.test(t.slice(0, m.index))) continue; if (/^(?:われ|わし|おれ)$/.test(w) && /[ぁ-ん]/.test(b) && !/[はがのをにもとへでよねか]/.test(b)) continue; got.add(w); }
        mex(t, (w) => got.add(w)); got.forEach((w) => { me[w] = (me[w] || 0) + l.w * (w === '自分' ? 0.5 : ME_WEAK.test(w) ? 0.8 : 1); if (!why[w] || l.w > why[w].w) why[w] = { ch: l.no, s: l.s, e: l.e, at: l.s, w: l.w }; });
        t.split(/[。！？!?…―～〜」\n]+/).forEach((q) => { const u = q.replace(/[、\s　ーっッ]+$/, ''); if (u.length < 2) return; total += l.w; SPEECH.some((sp) => { if (!sp[2].test(u)) return false; const o = ends[sp[0]] = ends[sp[0]] || { w: 0, n: 0, sp, at: [] }; o.w += l.w; o.n++; if (o.at.length < 3) o.at.push({ ch: l.no, s: l.s, e: l.e, at: l.s, w: l.w }); return true; }); });
      });
      const nw = nar[id] && Object.keys(nar[id]).sort((a, b) => nar[id][b] - nar[id][a])[0];
      const said = (p.facts.me || []).filter((f) => f.sure >= 1); if (said.length) p.facts.me = said.slice(0, 1); else if (nw) { const r = S.narr.find((q) => q.id === id); p.facts.me = [{ key: 'me', val: nw, norm: nw, sure: S.docs[r.no].narrSure || 0.8, count: 1, at: [{ ch: r.no, s: 0, e: 0, at: 0 }], narr: true }]; p.narrator = true; } else {
        const ws = Object.keys(me).sort((a, b) => me[b] - me[a]); const sum = ws.reduce((a, w) => a + me[w], 0);
        if (ws.length && me[ws[0]] >= 0.35 && me[ws[0]] >= sum * 0.55) p.facts.me = [{ key: 'me', val: ws[0], norm: ws[0], sure: Math.min(1, me[ws[0]] / 1.2 + 0.1), count: Math.round(me[ws[0]]) || 1, at: [why[ws[0]]] }];
      }
      const es = Object.keys(ends).map((k) => ends[k]).filter((o) => { const rate = o.w / Math.max(0.5, total); const lv = o.sp[3]; return lv === 1 ? (rate >= 0.18 && o.w >= 0.35) : lv === 2 ? (rate >= 0.3 && o.n >= 2 && o.w >= 1) : (rate >= 0.6 && o.n >= 2 && o.w >= 1); }).sort((a, b) => a.sp[3] - b.sp[3] || b.w - a.w);
      if (es.length) p.facts.speech = es.slice(0, 2).map((o) => ({ key: 'speech', val: o.sp[1], norm: o.sp[0], sure: Math.min(1, o.w / 1.2 + 0.15), count: o.n, at: o.at }));
      p.lines = (L[id] || []).length;
    });
  }

  /** 全部の話を読む。短く区切って（yield で進みぐあい 0〜1）、画面の側が休みを入れられるようにする。最後に、読み取ったことを返す
   *  chapters: [{ id, title, body }]　opt: { fixed … } は js/gather.js の settle にそのまま渡す */
  function* reader(chapters, opt) {
    const G = NS.Gather; const bag = new Map(); const extra = { people: new Map(), titles: chapters.map((c) => c.title || '').join('\n') }; const n = Math.max(1, chapters.length); const docs = [];
    for (let i = 0; i < chapters.length; i++) { const d = G.prepare(chapters[i], i); docs.push(d); G.scan(d, bag, extra); yield (i + 1) / n * 0.42; }
    if (opt && opt.kinds) G.known(docs, bag, opt.kinds); const R = G.settle(bag, docs, opt || {}); yield 0.44; const S = start(docs, R); yield 0.47;
    const it = K.steps(S); for (let r = it.next(); !r.done; r = it.next()) yield 0.47 + r.value * 0.2; S.heard = true;
    for (let i = 0; i < docs.length; i++) { chapter(S, i); yield 0.67 + (i + 1) / n * 0.31; }
    return Object.assign(finish(S), { docs, bag, st: S });
  }

  NS.GatherFacts = { start, chapter, finish, reader, LABEL, ORDER };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
