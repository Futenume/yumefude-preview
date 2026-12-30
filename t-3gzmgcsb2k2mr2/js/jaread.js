/*
 * 夢筆 — 文の読み取り（照合のための、小さな読み取り器）
 *  文を「ことばのまとまり」に分けて、色・左右・数・長さ・期間・親族などが「だれの・何の」ことかを読む。
 *  設定の文も本文の文も、同じ読み方で読む（js/crosscheck.js が使う）。
 */
(function (NS) {
  'use strict';
  const T = NS.Text;

  // ───── 数 ─────
  const NUM = '(?:[0-9０-９][0-9０-９,，]*(?:[.．][0-9０-９]+)?[十百千万億]*|[〇零一二三四五六七八九十百千万億]+)';
  const KD = { '〇': 0, '零': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
  const TSU = { ひとつ: 1, ふたつ: 2, みっつ: 3, よっつ: 4, いつつ: 5, むっつ: 6, ななつ: 7, やっつ: 8, ここのつ: 9, とお: 10, ひとり: 1, ふたり: 2, はたち: 20 };
  function toNum(str) {
    let s = String(str || '').replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[,，]/g, '');
    if (TSU[s] != null) return TSU[s];
    if (/^\d+(?:\.\d+)?$/.test(s)) return parseFloat(s);
    if (/^[〇零一二三四五六七八九]{2,}$/.test(s)) return parseInt(Array.from(s).map((c) => KD[c]).join(''), 10);
    let total = 0; let sec = 0; let cur = 0; let m;
    while (s) {
      if ((m = /^\d+(?:\.\d+)?/.exec(s))) { cur = parseFloat(m[0]); s = s.slice(m[0].length); continue; }
      const c = s[0]; s = s.slice(1);
      if (c in KD) cur = cur * (cur ? 10 : 1) + KD[c];
      else if (c === '十') { sec += (cur || 1) * 10; cur = 0; } else if (c === '百') { sec += (cur || 1) * 100; cur = 0; } else if (c === '千') { sec += (cur || 1) * 1000; cur = 0; } else if (c === '万') { total += ((sec + cur) || 1) * 1e4; sec = 0; cur = 0; } else if (c === '億') { total += ((sec + cur) || 1) * 1e8; sec = 0; cur = 0; } else return NaN;
    }
    return total + sec + cur;
  }
  /** 数の前後の言葉から、幅にする（「五十を過ぎ」「二十ほど」「三十足らず」） */
  function spanOf(n, before, after) {
    const a = after || ''; const b = before || '';
    if (/^(?:を|も|は)?(?:ゆうに|はるかに|優に|とうに|とっくに|もう|すでに)?(?:超え|越え|超す|越す|こえ|上回|過ぎ|すぎ|余り|あまり|以上|は下らな|回っ|まわっ)/.test(a)) return { lo: n, hi: n * 1.5, open: true };
    if (/^(?:に|にも|に少し|にわずかに|には)?(?:満たな|足りな|足らず|届かな|とどかな|及ばな|およばな)|^(?:未満|以下|弱|足らず|そこそこ|にもならな|にもなってな|にもなら|を切|を下回)/.test(a)) return { lo: n * 0.6, hi: n, open: true };
    if (/^(?:に)?(?:近く|近い|迫る|手前)/.test(a)) return { lo: n * 0.85, hi: n * 1.02, about: true };
    if (/^(?:ほど|くらい|ぐらい|前後|ばかり|内外|か(?=[一-龠]))/.test(a) || /(?:約|およそ|おおよそ|ざっと|ほぼ|かれこれ)$/.test(b)) return { lo: n * 0.8, hi: n * 1.25, about: true };
    return { lo: n, hi: n };
  }

  // ───── ことばのまとまり ─────
  // 名前の言葉のうしろに付く言葉。並べてよい順だけを読む（「をに」「のや」のような並びは無いので、「を＋にらんで」「の＋やせた」と切れる）
  const SUF = '(?:だけ|しか|ほど|くらい|ぐらい|ばかり|など|なんか|なんて|のみ|きり|っきり|ごと|ずつ|たち|ども|ら|さん|くん|ちゃん|さま|どうし)';
  const CASE = '(?:とともに|にとって|として|による|によって|により|によると|によれば|について|において|における|に対して|に対する|に対し|に向かって|にむかって|をめぐって|をめぐる|のため|のために|のせい|のせいで|のおかげで|のような|のように|のようだ|のようで|のよう|みたいな|みたいに|みたいだ|みたいで|にしては|にしても|にして|のうち|のまま|のままの|のくせに|のほか|のほう|の|が|は|を|に|で|と|も|へ|や|か|まで|から|より|こそ|さえ|すら|でも|とも|には|では|とは|へは|からは|までは|よりは|にも|へも|からも|までも|よりも|での|との|への|からの|までの|よりの|のは|のが|のを|のに|のも|のと|ので|のか|にしか|からこそ|にこそ|にさえ|でさえ|までが|までを|までに|だけに|だけで|からが|からで|とか|やら|なり|だの|にかけて|にわたって|にわたり|にわたる|をもって|ならでは)';
  const COP = '(?:だ|だった|だったら|であった|である|であり|であって|であれば|です|でした|なら|ならば|だろう|でしょう|らしい|らしく|な|なの|なのだ|なのだった|なのである|なのに|なので|なんだ|なんです|だよ|だね|だぞ|だぜ|だな|だが|だけど|だけれど|だったが|だったけど|だから|だと|だという|だそうだ|だってば|だって|という|といった|って|ね|よ|さ|かな|かしら|かも|じゃ|じゃあ)';
  const PIECE = `(?:${SUF}|${CASE}|${COP})`;
  const RE_NTAIL = new RegExp(`^${SUF}*(?:${CASE})?${SUF}*(?:は|も|が|を|に|で|の|と|へ)?(?:${COP})*$`);
  const RE_CHAIN = new RegExp(`^(?:${SUF}+|${SUF}*${CASE}${SUF}*(?:は|も|が|を|に|で|の)?)$`);
  // 「傷がある」「髪のない」「…という」：助詞のあとに続く、ひらがなの言葉の出だし（長い助詞と、短い助詞＋言葉の、どちらで切るかを決める）
  const HW = new RegExp('^(?:' + ('あ[るりっろれいげずせけたまきふらわび] い[るたてなまうっわけくちつそぬやら] な[いくかっりるれろがでどげさまめら] し[たてなよろまかずばぼ] す[るれすくぐむみべわえが] さ[れせっすまわがらず] せ[ずよまめ] で[きはかる] う[まつごなけた] み[えせたなつちどるん] も[つっちらうどと] つ[いけくかなぶまづれらがた] お[りるおきかよびちどいこしぼ] や[っるせぶわさがまめ] く[るれぐずらち] き[たてまこれらず] こ[ならすぼとのえわもぼん] わ[かけたらずざ] か[かけぶながすじさくら] よ[るりっくいごこけぎみ] ま[たるみでじとだいさわぶ] ほ[どぼとっかお] ぶ[らつ] ひ[くいかろとそねらどざ] と[るりっまどうてもきお] の[びぞむみぼるったこ] ち[がらぎい] た[っつべまたどめだし] ど[こううれ] ふ[たるくさとりれえ] む[っかすしずけ] そ[のこれむびうっろ] ず[っい] ゆ[っるらがれだ] ら[しく] ろ[く] え[ぐ] は[いっじずるなしや] に[らぎじ] ね[むじら] ぬ[れぐら] め[っずぐく] へ[たこ] ぎ[ゅり] ぐ[っる] げ[っ] ご[と] ざ[わ] じ[っり] ぜ[ん] ぞ[ろ] だ[きまん] ば[た] べ[っ] ぼ[ん] ぱ[た] ぴ[っくん] ぽ[つ]').split(' ').join('|') + ')');
  const RE_CONTENT = /[一-龠々〆ヶヵ〇ァ-ヴーA-Za-zＡ-Ｚａ-ｚ0-9０-９.．%％]/;
  const RE_HIRA = /[ぁ-ゖー]/;
  const RE_NUMEND = /[0-9０-９〇零一二三四五六七八九十百千万億]$/;
  /** ひらがなで書かれることの多い、体や家族の言葉（ひらがなの中でも、名前の言葉として読む） */
  const HNOUN = '(?:おとうさん|おかあさん|おにいさん|おねえさん|おにいちゃん|おねえちゃん|おじいさん|おばあさん|おじいちゃん|おばあちゃん|とうさん|かあさん|にいさん|ねえさん|にいちゃん|ねえちゃん|じいちゃん|ばあちゃん|じいさん|ばあさん|おじさん|おばさん|おやじ|おふくろ|こいぬ|こねこ|いぬ|ねこ|きつね|たぬき|うさぎ|おおかみ|ふくろう|からす|はりねずみ|ねずみ|りす|もぐら|かえる|ひつじ|こぶた|うわさ話|ゆうびん屋さん|ゆうびん屋|まほう使い|わたし|わたくし|あたし|あたい|ぼく|おれ|わし|おいら|ひざ|ひじ|ほお|ほほ|あご|まぶた|まつげ|まゆ|うなじ|みみ|くちびる|おでこ|かかと|てのひら|こぶし|おなか|ふくらはぎ|太もも|あざ|ほくろ|やけど|めがね|かつら|きょうだい|いとこ|おじ|おば|せがれ|むすめ|むすこ|こども|子ども|たてがみ|うろこ|しっぽ|しま|ひげ|かぶと|よろい)';
  const RE_HNOUN = new RegExp('^' + HNOUN + '(?=' + PIECE + '|[、。」』！？…\\s　]|$)');

  // 送りがなをはさむ名前の言葉（「使い魔」「水売り」「幼なじみ」）。ここで切れないように、まとめて読む
  const RE_OKURI = /岡っ引き|下っ引き|目明かし|使いっ走り|火消し|渡し守|人買い|鳥追い|瓦版売り|三味線弾き|太鼓持ち|若い衆|雇われ[一-龠]{1,2}|通い[一-龠]{1,2}|住み込み|使い魔|使い手|飼い[猫犬主]|幼なじみ|幼馴染み|跡取り(?:息子|娘)?|見習い(?:[一-龠々]{1,3})?|踊り子|売り子|教え子|生き残り|語り部|占い師|殺し屋|雇い主|付き人|召し使い|物売り|物乞い|見張り番?|名付け親|育ての[親母父]|顔なじみ|顔見知り|知り合い|働き者|怠け者|変わり者|嫌われ者|乱暴者|切れ者|遊び人|連れ合い|[一-龠々ァ-ヴー]{1,4}(?:使い|売り|守り|見習い|作り|造り|歌い|担ぎ|弾き|吹き|打ち)(?=[のだ、。！？!?」』《ァ-ヴー一-龠]|で[はすあも、]|じゃ|は|が|を|に|と|も|$)/y;

  const RE_NOKURI = /(?:生き物|食べ物|飲み物|乗り物|買い物|贈り物|忘れ物|落とし物|読み物|入れ物|編み物|焼き物|洗い物|持ち物|化け物|着物|贈りもの|帰り道|別れ道|曲がり角|行き先|[一-龠々]{0,3}(?:飾り|灯り|明かり|祈り|香り|踊り|祭り|誇り|便り|残り|眠り|狩り|釣り|周り|辺り|怒り|実り|彩り|偽り|限り|頼り|悟り|語り|曇り|通り|握り|願い|思い|想い|匂い|臭い|誓い|呪い|戦い|争い|勢い|笑い|装い|救い|疑い|違い|占い|手伝い|見舞い|祝い|悩み|痛み|悲しみ|憎しみ|苦しみ|哀しみ|楽しみ|恨み|望み|頼み|歩み|温もり|重み|深み|暗がり|群れ|流れ|汚れ|疲れ|別れ|恐れ|憧れ|揺れ|教え|答え|考え|構え|支え|備え|蓄え|訴え|怯え|震え|始まり|終わり|集まり|固まり|生き残り))(?=が|を|は|の|に(?!な[っりる])|も|と|へ|や|から|まで|より|だ|で[すあはも]|[。」』]|$)/y;

  // 送りがなのある名前の言葉（その2：食べ物・道具・人の様子など）と、ひらがなで書かれることの多い名前の言葉。照合（opt.nouns）のときだけ使う
  const AFTERN = '(?=が|を|は|の|に(?!な[っりる])|も|と|へ|や|から|まで|より|だ|で[すあはも、]|で(?![きは])|しか|だけ|ばかり|など|って|[、。」』！？!?…\\s　]|$)';
  const RE_NOKURI2 = new RegExp('(?:泣きぼくろ|泣き黒子|付けぼくろ|油揚げ|唐揚げ|から揚げ|揚げ物|[玉卵]子?焼き|目玉焼き|焼き(?:鳥|芋|魚|栗|菓子|印|豚|肉)|すき焼き|お好み焼き|たこ焼き|鯛焼き|塩焼き|照り焼き|生姜焼き|煮付け|漬け物|梅干し|干し(?:柿|肉|魚|芋|草|葡萄)|握り飯|炊き込みご飯|お握り|賭け事|賭博|作り話|笑い話|言い伝え|打ち上げ花火|押し花|生け花|折り(?:紙|鶴)|塗り絵|切り(?:絵|傷|株)|[張貼]り紙|[擦す]り傷|引っかき傷|ひっかき傷|向こう傷|独り言|朝寝坊|寝坊|早起き|夜更かし|居眠り|昼寝|立ち読み|日焼け|しもやけ|人混み|人込み|人だかり|お化け|お守り|おしゃべり|お喋り|打ち身|耳鳴り|立ちくらみ|船酔い|車酔い|乗り物酔い|前掛け|肩掛け|膝掛け|手提げ|手拭い|割り箸|引き戸|落とし穴|抜け(?:穴|道)|逃げ道|[登上下]り坂|渡し[舟船]|釣り[舟船]|見張り台|吊り橋|つり橋|跳ね橋|[石木]造り|煉瓦造り|掘っ立て小屋|生まれ(?:つき|故郷)?|育ち|跡継ぎ|跡取り|末っ子|一人っ子|ひとりっ子|双子|三つ子|左利き|右利き|両利き|物忘れ|方向音痴|[一-龠]{1,2}嫌い|[一-龠]{1,2}好き|手作り|手編み|二日酔い|荷運び|荷揚げ|水汲み|薪割り|畑仕事|針仕事|縫い物|洗い場|使い道|乗り場|船着き場|溜まり場|踊り場|焼け跡|焼け野原|茶飲み友達|飲み仲間|見習い(?!の))' + AFTERN, 'y');
  const RE_HNOUN2 = new RegExp('(?:そろばん|えくぼ|そばかす|かんざし|りんご|みかん|いちご|ぶどう|すいか|うどん|おにぎり|おむすび|おでん|まんじゅう|せんべい|にんじん|ごぼう|きのこ|たけのこ|きゅうり|さんま|うなぎ|すずめ|つばめ|とんぼ|かまきり|こおろぎ|ろうそく|ちょうちん|ふすま|たんす|ふとん|まくら|ざぶとん|はしご|のれん|わらじ|ぞうり|きせる|たばこ|おもちゃ|ぬいぐるみ|かるた|おはじき|おまじない|まじない|ほうき|しゃぼん玉|けん玉|お手玉|めだか|ひよこ|にわとり|ふくろう|みみずく|かもめ|かたつむり|てんとう虫|たんぽぽ|すみれ|ひまわり|あじさい|あさがお|つくし|どんぐり|さくらんぼ|ほうれん草|とうもろこし|じゃがいも|さつまいも|かぼちゃ|わさび|からし|みそ汁|みりん|しょう油|くしゃみ|しゃっくり|げっぷ|いびき|よだれ|めまい|つむじ|こめかみ|わき腹|みぞおち|うぶ毛|もみあげ|おさげ|おかっぱ|ちょんまげ|おくるみ|おむつ|ゆりかご|こたつ|いろり|かまど|やかん|どんぶり|おちょこ|とっくり|しゃもじ|まな板|ふるさと|いなか|たからもの|ふところ)' + AFTERN, 'y');

  // 送りがなのある名詞の一覧（js/vendor/ja-okuri.js があるときだけ）。「持ち主」「裏通り」「張り紙」を、1つの言葉として読む
  let OKN = null;
  const MOREN = '水たまり 日だまり 足あと 手がかり 傷あと 置き土産 見張り番 作り手 酔っ払い 酔っぱらい 泥棒よけ 住み家 見舞い客 見物人 渡し場 物見やぐら 火の見やぐら 雨宿り 雨上がり 夜明け前 日暮れ時 夕暮れ時 立ち位置 立ち話 立ち姿 座り心地 書きかけ 食べかけ 飲みかけ 食べ残し 使い古し 生まれ故郷 生まれ育ち 育ち盛り 働き盛り 女盛り 男盛り';
  const RE_AFTERW = new RegExp('^(?:[一-龠々ァ-ヴー]|' + PIECE.slice(3, -1) + '|に(?!な[っりる])|[、。」』！？!?…\\s　]|$)');
  const RE_AFTERK = /^(?:が|を|は(?!し)|の(?!め|ん)|に(?=は|も|、|あ|い)|も(?!せ|し)|と(?=は|も|い|同)|から|まで|より|だ|で(?=す|あ|は|も|、)|しか|だけ|ばかり|など|。|」|$)/;
  function okuriAt(str, i) {
    if (!OKN) { OKN = new Map(); ((NS.JaOkuri ? NS.JaOkuri.nouns + ' ' : '') + MOREN).split(' ').forEach((w) => { if (!w) return; const l = OKN.get(w[0]); if (l) l.push(w); else OKN.set(w[0], [w]); }); OKN.forEach((l) => l.sort((a, b) => b.length - a.length)); }
    const l = OKN.get(str[i]); if (!l) return 0;
    for (const w of l) {
      if (str[i + 1] !== w[1] || !str.startsWith(w, i)) continue;
      const rest = str.slice(i + w.length, i + w.length + 12);
      // 漢字で終わる言葉（持ち主）は、うしろに助詞か漢字が続けばよい。かなで終わる言葉（驚き・引き上げ）は、動きの言葉の途中の形と同じなので、助詞をきびしく見る
      if (/[一-龠々]$/.test(w) ? RE_AFTERW.test(rest) : RE_AFTERK.test(rest)) return w.length;
    }
    return 0;
  }

  const PERSON = '(?:男|女|少年|少女|青年|若者|若者たち|老人|老婆|老爺|子|子供|子ども|児|幼児|赤子|赤ん坊|人|人々|人間|者|奴|兵|兵士|騎士|村長|町長|市長|店主|主人|女主人|女将|客|旅人|商人|職人|農夫|農民|漁師|医者|医師|先生|教師|先輩|後輩|部下|上司|同僚|友人|友|友だち|友達|仲間|敵|相手|彼|彼女|誰|皆|王|国王|女王|王子|王女|姫|皇帝|貴族|平民|奴隷|神官|司祭|魔法使い|魔法使|魔術師|剣士|戦士|使者|役人|門番|衛兵|盗賊|山賊|海賊|狩人|鍛冶屋|占い師|父|母|兄|姉|弟|妹|祖父|祖母|叔父|伯父|叔母|伯母|息子|娘|妻|夫|親|両親|孫|甥|姪|従兄|従妹|従弟|従姉|家族|選手|部員|生徒|学生|店員|駅員|社員|係員|隊員|団員|隊長|団長|副団長|部長|会長|社長|班長|委員長|司令|将軍|大臣|執事|侍女|召使|従者|弟子|師匠|師|名人|達人|同級生|英雄|勇者|魔王|女神|天使|悪魔|亡霊|幽霊|住人|住民|村人|市民|国民|囚人|番人|巨人|小人|術者|術師|使い手|持ち主|主|親方|旦那|奥さん|婦人|紳士|淑女|令嬢|坊主|僧|僧侶|尼|巫女|騎手|御者|船長|船員|水夫|隊商|傭兵|勇士|武士|侍|浪人|忍者|刺客|暗殺者|科学者|学者|博士|助手|記者|作家|画家|詩人|歌手|役者|俳優|探偵|刑事|警官|警察官|看護師|運転手|乗客|司会|審判|監督|コーチ|マネージャー|キャプテン|リーダー|メイド|ウェイトレス|アイドル|クラスメイト|ライバル)';
  const RE_PERSON = new RegExp('(?:^|[一-龠々ァ-ヴー])' + PERSON + '$');
  const RE_PRON = /^(?:彼女|彼|奴)$/;
  // 「だけ」「だの」「でも」「よりも」「さん」は、言い切りではない。「蕎麦屋で酒を」の「で」も同じ（isCop で、まとまりごとに見る）
  const COPULA = /^(?:だ(?!け(?!ど|れど)|らけ|の|って(?![。、！？!?さ]|$))|だった|である|であった|です|でした|で(?=$|[、。い]|な[いかくけ]|あ[るっりれろ]|ござ|は(?:な[いかくけ]|あり|ある|あっ)|も(?:な[いかくけ]|あり|ある|あっ))|であり|であって|だろう|らしい|なのだ|なのである|なのだった|とのこと|だが|だけど|だけれど|だから|だし|だったが|ではある|でもある|でもあった|だよ|だね|だぞ|だぜ|だな|よ(?=$|[。、！？!?ね])|ね(?=$|[。、！？!?え])|さ(?=$|[。、！？!?])|なの|なんだ|なんです|じゃ|だという|だそうだ|だといえ|だったという|だったそうだ|ならでは)/;

  const RE_HON = /^(?:お兄ちゃん|お姉ちゃん|お兄さん|お姉さん|お兄様|お姉様|兄さん|姉さん|兄ちゃん|姉ちゃん|兄上|姉上|兄様|姉様|叔父さん|叔母さん|伯父さん|伯母さん|叔父上|叔母上|叔父|叔母|伯父|伯母|おじさん|おばさん|じいさん|ばあさん|爺さん|婆さん|さん|くん|君|ちゃん|様|さま|殿下|陛下|閣下|殿|先輩|先生|氏|卿|嬢|師匠|警部補|警部|警視|刑事|巡査|副?部長|課長|副?社長|専務|店長|校長|教頭|教授|博士|副?隊長|副?団長|将軍|大佐|中佐|少佐|大尉|中尉|少尉|軍曹|提督|艦長|船長|神父|牧師|司祭|王子|王女|女王|国王|皇帝|皇后|王妃|皇太子|皇子|皇女|大公|姫|公爵|侯爵|伯爵|子爵|男爵|夫人|選手|記者|大臣|老人|親方|委員長|会長)/;
  /** 文 str（本文の base から始まる）をまとまりに分ける。ments … その文の中の、登録した名前 */
  function chunk(str, base, ments, opt) {
    const C = []; const n = str.length;
    const at = new Map(); (ments || []).forEach((m) => at.set(m.start - base, m));
    let i = 0;
    const push = (o) => { o.i = C.length; C.push(o); return o; };
    while (i < n) {
      const c = str[i]; const m = at.get(i);
      let o = null;
      if (m) {
        let e = m.end - base; o = { s: i, ent: m.entryId || null, ents: m.ids, form: m.form };
        const h = RE_HON.exec(str.slice(e, e + 7)); if (h && !(/[一-龠]$/.test(h[0]) && /^[一-龠]/.test(str[e + h[0].length] || ''))) e += h[0].length;
        o.ce = e; i = e;
      } else if (RE_CONTENT.test(c)) {
        let e = i + 1; while (e < n && RE_CONTENT.test(str[e]) && !at.has(e)) e++;
        RE_OKURI.lastIndex = i; const ok = RE_OKURI.exec(str); if (ok && i + ok[0].length > e) { let clear = true; for (let q = i + 1; q < i + ok[0].length; q++) if (at.has(q)) clear = false; if (clear) e = i + ok[0].length; }
        if (opt && opt.nouns) { RE_NOKURI.lastIndex = i; const nk = RE_NOKURI.exec(str); if (nk && i + nk[0].length > e) { let clear = true; for (let q = i + 1; q < i + nk[0].length; q++) if (at.has(q)) clear = false; if (clear) e = i + nk[0].length; }
          RE_NOKURI2.lastIndex = i; const n2 = RE_NOKURI2.exec(str); if (n2 && i + n2[0].length > e) { let clear = true; for (let q = i + 1; q < i + n2[0].length; q++) if (at.has(q)) clear = false; if (clear) e = i + n2[0].length; }
          const w3 = Math.max(okuriAt(str, i), NS.CrossFolk ? NS.CrossFolk.wordAt(str, i) : 0); if (i + w3 > e) { let clear = true; for (let q = i + 1; q < i + w3; q++) if (at.has(q)) clear = false; if (clear) { e = i + w3; while (e < n && RE_CONTENT.test(str[e]) && !at.has(e)) e++; } } }
        o = { s: i, ent: null };
        if (RE_NUMEND.test(str.slice(i, e)) && str[e] === 'つ' && !/^つ[かきくけこ]/.test(str.slice(e, e + 2))) e++;
        o.ce = e; i = e;
      } else if (RE_HIRA.test(c)) {
        const rest = str.slice(i); let hm = RE_HNOUN.exec(rest); if (!hm && opt && opt.nouns) { RE_HNOUN2.lastIndex = i; hm = RE_HNOUN2.exec(str); } const fk = !hm && opt && opt.nouns && NS.CrossFolk ? NS.CrossFolk.hiraAt(str, i) : 0; if (fk) hm = [str.slice(i, i + fk)];
        o = { s: i, ent: null };
        if (hm) { o.ce = i + hm[0].length; i = o.ce; } else {
          const tm = /^(?:ひとつ|ふたつ|みっつ|よっつ|いつつ|むっつ|ななつ|やっつ|ここのつ|ひとり|ふたり|はたち)/.exec(rest);
          if (tm) { o.ce = i + tm[0].length; i = o.ce; } else o.ce = i;
        }
      } else { if (C.length && !/[・＝]/.test(c)) C[C.length - 1].brk = C[C.length - 1].brk === '。' ? '。' : (/[。！？!?\n]/.test(c) ? '。' : '、'); i++; continue; }
      o.c = str.slice(o.s, o.ce);
      // うしろのひらがな（送りがな・助詞）。途中に、ひらがなの名前の言葉や登録した名前があれば、そこで切る
      const h2 = (q) => { if (!opt || !opt.nouns) return false; RE_HNOUN2.lastIndex = q; return RE_HNOUN2.test(str) || !!NS.CrossFolk && NS.CrossFolk.hiraAt(str, q) > 0; };
      let e = o.ce; while (e < n && RE_HIRA.test(str[e]) && !at.has(e) && !(e > o.ce && (RE_HNOUN.test(str.slice(e)) || h2(e)))) e++;
      o.e = e; o.t = str.slice(o.ce, e); i = e;
      // 「お嬢さんも」「母さんが」：「さん」は助詞の前から外して読む
      if (!o.ent && o.c) { const h = /^(?:さん|さま|ちゃん|くん)(?:たち)?(?=[はがもをにでとのへやかだじよね]|$)/.exec(o.t); if (h) { o.hon = h[0]; o.t = o.t.slice(h[0].length); } }
      tail(o);
      push(o);
    }
    for (let k = 0; k < C.length; k++) C[k].next = C[k + 1] || null;
    return C;
  }
  const VERB1 = /^(?:言|行|持|待|打|立|切|取|乗|買|思|知|使|会|合|追|笑|歌|吸|払|拾|洗|狙|迷|誓|願|祝|失|装|扱|救|匂|舞|酔|縫|這|吐|貰|飼|覆|襲|戦|向|従|習|振|座|入|帰|走|降|登|昇|握|殴|蹴|送|売|作|残|回|渡|守|止|集|始|終|閉|変|当|折|割|触|眠|黙|怒|照|光|曇|積|凍|断|放|刺|話|返|貸|出|消|押|指|示|探|隠|許|渡)$/;
  function tail(o) {
    const t = o.t; o.p = ''; o.x = '';
    if (!t) { o.kind = 'n'; return; }
    if (/^って/.test(t) && !o.ent && VERB1.test(o.c.slice(-1))) { o.kind = 'v'; o.x = t; return; }
    if (!o.c) { o.kind = 'h'; o.x = t; return; }
    if (/^(?:な|の)(?:い|く|か)/.test(t) && !/^(?:の)/.test(t) && !o.ent && !/^なく/.test(t)) { o.kind = 'v'; o.x = t; return; }
    // 「泳がない」「動かした」は動き。「髪がない」は、名前の言葉＋「ない」
    if (!o.ent && /^(?:が|か|も|に)(?:ない|なか|ず|れ|せ|さ|し|す|ん|っ|る|り|ろ)/.test(t) && /[泳急騒防稼脱注嗅継塞漕研剥繋仰担描書聞動泣歩引弾置焼開抱叩働着突付欠抜浮行届響続輝築砕除盛積籠死]$/.test(o.c) && !/^が(?:ない|なか)/.test(t)) { o.kind = 'v'; o.x = t; return; }
    if (!o.ent && /^が(?:ない|なか|ず|れ|せ)/.test(t) && /[泳急騒防稼脱注嗅継塞漕研剥繋仰担]$/.test(o.c)) { o.kind = 'v'; o.x = t; return; }
    if (RE_NTAIL.test(t)) { o.kind = 'n'; o.p = t; return; }
    // 助詞＋ひらがなの言葉。長い助詞から順に、残りが言葉の出だしに見える所で切る。どれも合わなければ、いちばん短い助詞で切る
    const noun = o.ent || o.c.length > 1 || /^(?:を|は|の|へ|や|が|に|で|と|も|から|まで|より|(?:だけ|しか|ばかり)(?:が|は|を|も|に|で|の|$))/.test(t);
    let short = 0;
    if (noun) for (let k = t.length - 1; k > 0; k--) {
      if (!RE_CHAIN.test(t.slice(0, k))) continue;
      if (HW.test(t.slice(k))) { o.kind = 'n'; o.p = t.slice(0, k); o.x = t.slice(k); return; }
      short = k;
    }
    if (short) { o.kind = 'n'; o.p = t.slice(0, short); o.x = t.slice(short); return; }
    if (o.ent || /^(?:ひざ|ひじ)/.test(o.c)) { o.kind = 'n'; o.x = t; return; }
    o.kind = 'v'; o.x = t;
  }

  const RE_KU = /[吐泣歩動輝響続開咲書聞描招導築抱働届引弾焼置解裂突着付抜除驚傾渇砕貫嘆欺向剥巻磨湧行浮叩]$/;
  const RE_ADV = /^(?:もう|まだ|また|そう|こう|どう|ただ|すぐ|よく|ようやく|しばらく|まったく|なんとなく|まもなく|とうとう|だいたい|たいてい|いっせい|いつ|いま|いまだ|たぶん|まず|たいそう|いっそう|ずいぶん|おそらく|もちろん|あいにく|おおむね|ことごとく|さすが|なる(?:たけ|べく)|ふだん|いったい)$/;
  /** ひらがなだけの、様子の言葉（「まっすぐな」「つややかな」「さらさらの」「やわらかい」「ほっそりした」） */
  const RE_HADJ = /^(?!い(?:な|る|た)|な(?:い|か|く)|あ(?:る|った)|する|した|でき|もつ|もら|くれ|そば|あと|まえ|となり|うえ|なか|ほう|ため|とき|ころ|こと|もの|ところ|うち|よう|みたい|かたち|しらな|いう)(?:[ぁ-ん]{2,7}な|([ぁ-ん]{2})\1の|[ぁ-ん]{2,4}(?:しい|かい|たい|るい|さい|ない|ごい)|(?:[ぁ-ん]{3,4}|([ぁ-ん]{2})\2)(?:と)?した)$/;
  /** まとまり c が、すぐ次のまとまりにかかるか： 'g' くっついている・'の'・'rel' 動きや様子の言葉が次の名前の言葉を飾る・'' かからない */
  function link(c) {
    const n = c.next;
    if (!n || c.brk || n.kind === 'h') return '';
    if (c.kind === 'n' && c.x && RE_ADV.test(c.x)) return '';
    if (c.ent && c.x && c.p === 'の' && RE_HADJ.test(c.x)) return 'の'; // 「ニナのまっすぐな黒髪」
    if (c.kind === 'n' && !c.x) {
      if (!c.t) return 'g';
      return /(?:の|な|である|だった|であった|らしい|のような|みたいな)$/.test(c.p) ? 'の' : '';
    }
    if (n.kind === 'v' && !/^(?:い|き|しい)$/.test(n.t)) { if (!/(?:い|な|の|る|た|だ)$/.test(c.t)) return ''; }
    if (/(?:い|る|た|だ|う|く|ぐ|す|つ|ぬ|ぶ|む|な|の|という|といった)$/.test(c.t) && !/(?:ように|ながら|ために|そうに)$/.test(c.t)) {
      if (/[く]$/.test(c.t) && n.kind === 'v' && !(c.t === 'く' && RE_KU.test(c.c) && /^(?:い|き|しい)$/.test(n.t))) return '';
      return 'rel';
    }
    return '';
  }
  const isPerson0 = (c) => isPerson(c);
  const ME = /^(?:私|僕|俺|儂|我|余|拙者|吾輩|我輩|自分|わたし|わたくし|あたし|あたい|ぼく|おれ|わし|おいら|うち|オレ|ボク|ワシ|アタシ|ワタシ)$/;
  const isKnown = (w) => !!(w && NS.GatherWords && NS.GatherWords.PEOPLE.has(w) && !/^(?:受付|アルバイト|バイト|パート)$|.屋$/.test(w));
  const RE_KINH = /^(?:おとうさん|おかあさん|おにいさん|おねえさん|おにいちゃん|おねえちゃん|おじいさん|おばあさん|おじいちゃん|おばあちゃん|とうさん|かあさん|にいさん|ねえさん|にいちゃん|ねえちゃん|じいちゃん|ばあちゃん|じいさん|ばあさん|おじさん|おばさん|おやじ|おふくろ)$/;
  const isPerson = (c) => !c.ent && RE_KINH.test(c.c) || !c.ent && ME.test(c.c) || !c.ent && ((c.kind !== 'v' && (RE_PERSON.test(c.c) || isKnown(c.c))) || /^(?:子)$/.test(c.c) && /^ども/.test(c.t) || /^(?:やつ|あいつ|こいつ|そいつ|みんな|わたし|ぼく|おれ|あたし|だれか)/.test(c.t) && !c.c);
  /** まとまり c が言い切り（述語）か。「蕎麦屋で酒を飲む」の「で」は、言い切りではない */
  const isCop = (c) => COPULA.test(c.t) && !((c.t === 'で' && !c.brk || c.t === 'だって') && !!c.next);
  const isSubj = (c) => c.kind === 'n' && /^(?:たち|ら)?(?:は|が|も|には|にも|では|こそ|だけが|だけは|とは|からは|までは|にとって)/.test(c.p);

  /**
   * まとまり i の言葉が「だれの・何の」ことかを読む。
   * 返り値： { id, how: 'adn'（十八歳のリオ）|'rel'（〜を生きてきたアイラ）|'pos'（リオの髪）|'subj'（リオは…）|'carry'（前の文から）, sure }、
   *          { other: true, who }（登録していない人・物のこと）、分からなければ null
   */
  function owner(S, i, opt) {
    const C = S.C; opt = opt || {}; const isPerson = S.folk ? (c) => isPerson0(c) || S.folk(c) : isPerson0; // S.folk … 登録していない人らしい言葉の見分け（設定と本文の照合のときだけ）
    const ok = (id) => !opt.types || opt.types(id);
    const pron = (c) => ((RE_PRON.test(c.c) || ME.test(c.c)) && S.pron ? S.pron(c.c) : null);
    const seen = []; let j = i; let guard = 0;
    if (C[i].ent && C[i].x && ok(C[i].ent) && isSubj(C[i])) return { id: C[i].ent, how: 'subj', at: i, sure: 1 }; // 「嘉助はやせぎすの、」
    // 1. 右へ：かかっていく先
    const toRight = () => {
      while (guard++ < 10) {
        const c = C[j]; const l = link(c); if (!l) return null;
        const n = C[j + 1]; j++;
        if (n.ent && ok(n.ent)) return { id: n.ent, how: l === 'rel' ? 'rel' : 'adn', at: j, sure: 1 };
        if (n.ents && n.ents.length > 1 && !n.ent) return { other: true, who: n.c };
        if (isPerson(n)) {
          const l2 = link(n); const q = C[j + 1];
          if (q && q.ent && ok(q.ent) && (l2 === 'g' || l2 === 'の' || (n.brk === '、' && !n.t))) return { id: q.ent, how: 'adn', at: j + 1, sure: 1 };
          if (l2 === 'の' && !/^(?:彼|彼女)$/.test(n.c)) { seen.push(n); return { other: true, who: n.c, at: j }; }
          if (n.kind === 'n' && COPULA.test(n.t) && !opt.strictNoun) return null; // 「リオは十八歳の少年だ」→ 主語をさがす
          const pr = pron(n); if (pr) return { id: pr, how: 'adn', at: j, sure: 0.6 };
          return { other: true, who: n.c, at: j };
        }
        seen.push(n);
      }
      return null;
    };
    let r = toRight(); if (r) return r;
    // 同格：「右腕を失った男、ガルド」「城壁のない街、ルーネ。」
    if (C[j].brk === '、' && !C[j].t && C[j + 1] && C[j + 1].ent && ok(C[j + 1].ent)) return { id: C[j + 1].ent, how: 'adn', at: j + 1, sure: 1 };
    const head = C[j]; const headAt = j;
    // 2. この言葉を受ける動きの言葉が、すぐあとの名前を飾っているか（「三百年を生きてきたアイラ」「傷のある男」）
    if (head.kind === 'n' && !isCop(head) && !isSubjWa(head)) { // 「素手で切符をつかんだ湊を」の「で」は、言い切りではない
      let k = j; let hop = 0;
      while (k < C.length && hop++ < 5) {
        const c = C[k];
        const pred = (c.kind === 'v' && !(/く$/.test(c.t) && c.next && c.next.kind === 'v')) || (c.kind === 'n' && c.x) || c.kind === 'h';
        if (pred && link(c) === 'rel') {
          const save = j; j = k; guard = 0; r = toRight();
          if (r) { r.how = r.other ? r.how : 'rel'; return r; }
          j = save; break;
        }
        if (pred && link(c) !== 'rel' && !(c.next && c.next.kind === 'v' && !c.brk)) break;
        if (c.brk && pred) break;
        k++;
      }
    }
    // 3. 左へ：持ち主（「リオの黒い髪」「ガルドの右腕」）
    let q = i;
    if (opt.pred) while (q > 0 && !C[q - 1].brk && link(C[q - 1])) q--; // 「越後屋の番頭だ」：番頭なのは、越後屋ではなく主語の人
    else while (q > 0) {
      const p = C[q - 1]; if (p.brk) break;
      const l = link(p); if (!l) break;
      if (p.ent && l !== 'rel') return ok(p.ent) ? { id: p.ent, how: 'pos', at: q - 1, sure: 1 } : { other: true, who: p.c };
      if (isPerson(p) && (l === 'の' || l === 'g')) { const pr = pron(p); return pr ? { id: pr, how: 'pos', at: q - 1, sure: 0.7 } : { other: true, who: p.c }; }
      if (l === 'の' && !p.ent && /^(?:誰か|その|あの|この|自分|相手)$/.test(p.c)) break;
      q--;
    }
    // 4. 主語
    let crossed = 0;
    for (let k = q - 1; k >= 0; k--) {
      const c = C[k];
      if (c.brk === '。') break;
      if (!isSubj(c)) { if (c.brk) crossed++; continue; }
      if (c.ent && ok(c.ent)) {
        const pv = C[k - 1];
        return { id: c.ent, how: 'subj', p: c.p, at: k, sure: crossed > 2 ? 0.8 : 1, via: pv };
      }
      if (c.ent && !ok(c.ent)) { if (/^(?:は|が|も)/.test(c.p)) return { other: true, who: c.c }; continue; }
      if (S.folk && !c.ent && /^(?:たち|ら)?が/.test(c.p) && !pron(c) && C.slice(k + 1, i).some((x) => x.brk && x.kind !== 'n' && /(?:と|ので|から|ば|たら|なら|けど|けれども?|し|のに|まま|ながら)$/.test(x.t))) continue; // 「健太が見ていると、」の健太は、そのあとの主語ではない
      if (isPerson(c)) {
        // 「リオの母は…」：リオではなく、その家族のこと
        const pr = pron(c); if (pr && !(C[k - 1] && link(C[k - 1]))) return { id: pr, how: 'subj', at: k, sure: 0.7 };
        return { other: true, who: c.c, at: k };
      }
      // 「リオの髪は黒い」「リオは髪が黒い」：物の言葉が主語のときは、その持ち主へ
      if (/^(?:は|が|も)/.test(c.p)) {
        let z = k; let got = null;
        while (z > 0 && !C[z - 1].brk && link(C[z - 1])) { const p = C[z - 1]; if (p.ent && ok(p.ent) && link(p) !== 'rel') { got = { id: p.ent, how: 'pos', at: z - 1, sure: 1 }; break; } if (isPerson(p) && link(p) !== 'rel') { const pr = pron(p); got = pr ? { id: pr, how: 'pos', at: z - 1, sure: 0.7 } : { other: true, who: p.c }; break; } z--; }
        if (got) return got;
        k = z;
        if (!opt.things || !opt.things(c.c)) { if (/^は/.test(c.p) && opt.strictThing) return { other: true, who: c.c }; }
      }
    }
    // 5. うしろにある主語（「短く刈り込んだ銀髪を、セレナは手でなでつけた」）
    if (!isSubjWa(head)) {
      for (let k = headAt + 1; k < C.length; k++) {
        const c = C[k]; if (C[k - 1].brk === '。') break;
        if (!isSubj(c)) continue;
        if (c.ent && ok(c.ent)) { if (link(C[k - 1] || {}) === 'の' && 0) break; return { id: c.ent, how: 'subj', p: c.p, at: k, sure: 0.8 }; }
        if (S.folk && !c.ent && !pron(c) && /(?:[、。]|[たるいだう])と、?$/.test(S.str.slice(0, c.s))) continue; // 「…、と看護婦は思った」
        if (isPerson(c)) { const pr = pron(c); return pr ? { id: pr, how: 'subj', at: k, sure: 0.6 } : { other: true, who: c.c }; }
        break;
      }
    }
    // 6. 前の文から続く話題
    const cr = S.carry && ok(S.carry.id) ? S.carry : (S.carries || []).find((x) => ok(x.id)); if (cr) return { id: cr.id, how: 'carry', sure: cr.sure };
    return null;
  }
  function isSubjWa(c) { return c.kind === 'n' && /^(?:は|も)/.test(c.p); }

  /** 位置 pos を含むまとまりの番号（なければ、すぐあとのもの） */
  function chunkAt(C, pos) {
    let lo = 0; let hi = C.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (C[mid].e <= pos) lo = mid + 1; else hi = mid; }
    return lo;
  }
  /** まとまり i から右へたどった、名前の言葉の並び（「赤い縁の眼鏡」の 赤 → [縁, 眼鏡]） */
  function headsFrom(C, i) {
    const out = []; let j = i; let guard = 0;
    while (guard++ < 6) { const l = link(C[j]); if (!l) break; j++; const c = C[j]; if (c.kind === 'n' || (c.kind === 'v' && !/^(?:い|かった|く|き|しい)/.test(c.t) && l === 'の')) out.push(c); }
    return out;
  }

  // ───── 語のそろえ方 ─────
  const SYN = {};
  [['目', '瞳 眼 双眸 眸 両目 左目 右目 左眼 右眼 両眼 片目 隻眼 眼球 目玉'], ['髪', '髪の毛 頭髪 黒髪 銀髪 金髪 白髪 茶髪 赤毛 赤髪 毛髪 おぐし 栗毛 青髪 緑髪 紫髪'], ['毛', '毛並み 毛並 毛皮 体毛 被毛 毛色'], ['肌', '皮膚 素肌 地肌 柔肌'],
    ['頬', 'ほお ほほ ほっぺた 頬っぺた 左頬 右頬'], ['膝', 'ひざ 膝頭 左膝 右膝'], ['肘', 'ひじ'], ['足', '脚 左足 右足 左脚 右脚 両足'], ['耳', 'みみ 左耳 右耳 両耳'], ['腕', '左腕 右腕 両腕'], ['手', '左手 右手 両手'], ['肩', '左肩 右肩 両肩'],
    ['傷', '傷跡 傷痕 傷あと 古傷 切り傷 刀傷 向こう傷 傷口 縫い跡 手術の跡 手術跡 手術痕 手術 跡'], ['痣', 'あざ'], ['刺青', '入れ墨 タトゥー'], ['火傷', 'やけど'], ['耳飾り', 'ピアス イヤリング 耳輪 耳環 耳飾'], ['眼鏡', 'めがね メガネ'], ['縁', 'フレーム ふち'],
    ['鱗', 'うろこ'], ['尾', 'しっぽ 尻尾'], ['翼', '羽 羽根 羽毛'], ['角', 'つの'], ['制服', '隊服 団服 軍服 征服'], ['灯台', '燈台'], ['首飾り', 'ネックレス ペンダント'], ['腕輪', 'ブレスレット'], ['指輪', 'リング'], ['外套', 'マント コート'], ['炎', '火炎 焔 ほのお'], ['人口', '住民 住人 人びと'],
  ].forEach(([k, v]) => v.split(' ').forEach((w) => { SYN[w] = k; }));
  const norm = (w) => { const s = String(w || '').replace(/[\s　]/g, ''); return SYN[s] || s; };
  /** 同じものを指す言葉か（「灯台」と「白灯台」、「制服」と「隊の制服」） */
  const sameHead = (a, b) => { const x = norm(a); const y = norm(b); return !!x && !!y && (x === y || (x.length >= 2 && y.length >= 2 && (x.endsWith(y) || y.endsWith(x)))); };

  NS.JaRead = { ME, NUM, TSU, toNum, spanOf, chunk, link, owner, chunkAt, headsFrom, isPerson, isSubj, PERSON, RE_PERSON, COPULA, isCop, norm, sameHead };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
