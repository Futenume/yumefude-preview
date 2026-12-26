/*
 * 夢筆 — 本文の読み取り：だれの台詞か（創作ノート）
 *  台詞ごとに、地の文の手がかり（「……」とだれが言ったか・前後の文の主語・呼びかけ・一人称や話し方のくせ）を点数にして、
 *  場面ぜんたいで、いちばんつじつまの合う話し手の並びを選ぶ（かわるがわる話すことが多い、など）。
 *  はっきりした手がかり → あいまいな手がかり → 並び方の順に頼るのは、小説の話し手を見分ける研究と同じ考え方。
 */
(function (NS) {
  'use strict';
  const W = NS.GatherWords;

  // ───── 一人称と、話し方のくせ ─────
  const MEW = '(?:私|僕|俺|儂|我が輩|吾輩|我輩|拙者|わたくし|わたし|あたくし|あたし|あたい|ぼく|おれ|わし|おいら|うち|オレ|ボク|ワシ|アタシ|ワタシ|ワタクシ|オイラ|わらわ|妾|朕|余|我|われ|小生|それがし|俺様|おれさま|オレ様)';
  const ME_WEAK = /^(?:うち|余|我|われ|妾)$/; const RE_KJ = /[一-龠々]/;
  const RE_ME = new RegExp('(?:俺|僕|あたし|わたし|わたくし|あたい|オレ|ボク|アタシ|ワタシ|ぼく)(?=[一-龠])|' + MEW + '(?:たち|達|ら)?(?=[はがのをにもとへでや、。！!？?…―「」\\s　]|って|[ハガノヲニモ]|だ[っけよねぜがろ]|じゃ|なら|なんか|なんて|さえ|まで|だけ|から|より|こそ|みた|みて|なりに|ひとり|くらい|ごとき|$)', 'g');
  // 台詞の出だしや、読点のうしろでだけ、一人称とみなす言葉
  const RE_MEX = /(?:^|[、。！？!?…「『　\s])(俺っち|てまえ|手前|あっし|わっち|あちき|みども|おら|オラ|わっし|拙僧|愚僧|本官|当方|自分)(?:ども|たち|達|ら)?(?=[はがもの、]|にも?[はがも一-龠]|だって|って|じゃ|なら|と、|とし)/g;
  // 話し方（台詞の文の終わり）：名前・見せるときの言い方・形・めずらしさ（1 がいちばん、その人らしい）
  const STYLES = [
    ['っす', '「〜っす」', /っす(?:か|よ|ね|けど|から|が|よね|わ|な)?$|(?:ない|いい|たい|しい|ばい)す(?:か|よ|ね|けど|よね)$/, 1],
    ['じゃ', '「〜じゃ」（年配の人や、昔ふうの話し方）', /(?:じゃ(?:よ|な|の|のう|ろう|ろ|った|ったの|ったのう|が|から|から|けど|と|わい|わ|ぞ|て)?|のじゃ|ておる|ておった|ておるの|ておるのか|おるぞ|おったぞ|ぬわ|のう|わい|まいて|せぬ|じゃろうて|くれぬか|であろう)$/, 1],
    ['ですわ', '「〜ですわ」（お嬢様ふう）', /(?:ですわ|ますわ|でしたわ|ましたわ|ですの|ますの|ませんの|ましたの|ませんわ|ですこと|ますこと|ごめんあそばせ|くてよ|てよ)(?:よ|ね)?$/, 1],
    ['にゃ', '「〜にゃ」', /にゃ(?:ん|あ|ー|の|ぞ|よ)?$/, 1],
    ['ござる', '「〜でござる」', /ござる(?:よ|な|か|ぞ)?$|ござらぬ$/, 1],
    ['なのだ', '「〜なのだ」', /なのだ(?:よ|ぞ|な)?$/, 2],
    ['関西', '関西弁', /(?:やで|やねん|やろ|やんか|やん|へん|へんで|ちゃう|ちゃうで|ねん|ねんで|まっせ|でんな|まんな|せやな|せやで|せや|あかん|あかんで|おおきに|やわ|やな|んか)$/, 1],
    ['だべ', '「〜だべ」（東北・北海道ふう）', /(?:だべ|だべさ|べさ|っぺ|んだべ|すっぺ|だっぺ)$/, 1],
    ['だぜ', '「〜だぜ」「〜だぞ」', /(?:だぜ|るぜ|たぜ|くぜ|うぜ|ないぜ|ぜ|だぞ|るぞ|たぞ|くぞ|うぞ|すぞ|ねえ|ねぇ|ねえよ|ねえな|ねえぞ|ねえか|てやる|やがる|やがって|だろうが)$/, 2],
    ['わよ', '「〜わよ」「〜かしら」', /(?:わよ|のよ|わね|わよね|かしら|だわ|なのよ|のよね|てちょうだい|るわ|たわ|いわ)$/, 2],
    ['です', 'です・ます（ていねい）', /(?:です|ます|ません|でした|ました|でしょう|ましょう|ください|くださいませ|ございます|ございません|いたします)(?:か|よ|ね|な|が|けど|けれど|から|よね|かね|し|ので|のに)?$/, 3],
  ];
  const mex = (t, f) => { let m; RE_MEX.lastIndex = 0; while ((m = RE_MEX.exec(t)) !== null) f(m[1]); };
  /** 台詞の中の、自分を呼ぶ言葉 */
  function meOf(t) {
    const o = new Set(); let m; RE_ME.lastIndex = 0;
    while ((m = RE_ME.exec(t)) !== null) { const w = m[0].replace(/(?:たち|達|ら)$/, ''); const b = t[m.index - 1] || ''; if (RE_KJ.test(b) && RE_KJ.test(w[0])) continue; if (ME_WEAK.test(w) || (/^(?:わし|おれ)$/.test(w) && /[ぁ-ん]/.test(b) && !/[はがのをにもとへでよねか]/.test(b))) continue; o.add(w); }
    mex(t, (w) => { if (w !== '自分') o.add(w); }); return o;
  }
  const partsOf = (t) => t.split(/[。！？!?…―～〜」\n]+/).map((q) => q.replace(/[、\s　ーっッ]+$/, '')).filter((u) => u.length > 1);
  /** 文の終わりのくせ → その数 */
  function endsOf(t) { const o = {}; partsOf(t).forEach((u) => { const sp = STYLES.find((z) => z[2].test(u)); if (sp) o[sp[0]] = (o[sp[0]] || 0) + 1; }); return o; }
  const LEVEL = {}; STYLES.forEach((s) => { LEVEL[s[0]] = s[3]; });

  // ───── 地の文の、手がかりの言葉 ─────
  const MALE = '男の子|男の人|男子生徒|美少年|少年|青年|大男|小男|老爺|紳士|お兄さん|おじさん|おじいさん|おやじ|男|王子|皇子|国王|皇帝|神父|執事|父親|父|兄貴|兄|弟|祖父|息子|叔父|伯父|甥|孫息子';
  const FEMALE = '女の子|女の人|女子生徒|美少女|少女|幼女|童女|美女|老婆|老女|婦人|お姉さん|おばさん|おばあさん|女将|女|王女|皇女|女王|姫|魔女|聖女|巫女|侍女|メイド|令嬢|母親|母|姉|妹|祖母|孫娘|娘|叔母|伯母|姪';
  const OTHER = '幼児|赤ん坊|赤子|若者|老人|子供|子ども|幼子|先客|客|人物|人影|旅人|騎士|剣士|兵士|戦士|魔法使い|魔術師|神官|店主|主人|店員|受付嬢?|係員|門番|衛兵|警官|刑事|医者|医師|看護師|運転手|司会|審判|番頭|手代|狼|狐|狸|猫|犬|兎|鳥|鴉|竜|龍|獣|精霊|悪魔|天使|妖精|人形|ロボット|人工知能|エルフ|ドワーフ|獣人|魔族|魔人|吸血鬼|人魚|竜人|オーク|ゴブリン|幽霊|死神|仔犬|子犬|仔猫|子猫|いぬ|ねこ|きつね|たぬき|うさぎ|おおかみ|ふくろう|からす|ねずみ|りす|もぐら|かえる|ひつじ|熊|虎|猿|鼠|蛇|梟';
  const NOUNS = Array.from(new Set((MALE + '|' + FEMALE + '|' + OTHER).split('|').concat(W.TITLE, ['先輩', '後輩', '先生', '師匠', '隊長', '親方'], Object.keys(W.KIN).filter((k) => k.length > 1)))).sort((a, b) => b.length - a.length);
  const RE_NOUN = new RegExp('(' + NOUNS.map((w) => w.replace('?', '')).join('|') + ')(?=(?:さん|様|さま|ちゃん|くん|君|たち)?(?:は|が|も(?!う|し|っ|の)|の(?:声|言葉|問い|返事|答え|叫び|ひと言|一言|質問)|の(?:手|目|顔|足|肩|頬|瞳|口|指|耳)(?:は|が)|に(?:言|話|聞|尋|た[ずづ]ね|声|呼|怒鳴|叱|促|うなが|頼|相談|電話)|を|だ[。っ]|である|であった|です|でした|。|、))', 'g');
  const RE_SEXM = new RegExp('(?:' + MALE + '|くん|君|卿|旦那|坊主|小僧|若旦那|坊ちゃん|坊ちゃま|公爵|伯爵|侯爵|子爵|男爵)$'); const RE_SEXF = new RegExp('(?:' + FEMALE + '|嬢|お嬢様|お嬢さん|夫人|奥様|奥さん|令嬢|ちゃん)$');
  const NAME_F = /[子美奈香花菜江代恵枝絵音沙華佳羽]$/; const NAME_M = /[郎男夫雄介助太斗也司志平吾一二三蔵兵衛門彦]$/;
  // 言う・答える
  const SAY = /(?:言|云)(?:[いうっ](?!きか|たげ|つけ)|え[るばたなず]|わ(?!れ|ぬ|ざ|く|ば|ん|な))|答え(?!られ|な)|応え(?!られ|な)|こたえ(?!られ|な)|言い(?:放|切|足|添|募|返)|返(?:した|し、|して|事をし)|叫[びんぶ]|怒鳴(?!られ)|どな(?:った|って)|読み上げ|読みあげ|つぶや|呟|ささや|囁|尋ね(?!られ)|たずね(?!られ)|訊(?!かれ)|聞(?:いた|いて|く。|くと|き返)|問(?:う|い(?:かけ|ただ|返)|うた|うて)|告げ(?!られ)|続け(?:た|て、|る。)|漏らし|もらし|こぼし|吐き捨て|促し|うながし|切り出|口を(?:開(?!け)|きい|はさ|挟)|声を(?:上げ|あげ|かけ|出|ひそめ|張り|荒|弾ま|落と|低)|声をかけ|呼びかけ|名乗|宣言|つけ加え|付け加え|うめ[いく]|唸|うな[っるり]|ぼや[いく]|まくしたて|説明し|挨拶|話し(?:だ|出|始|はじ|かけ|て(?:く|い))|話を(?:し|聞かせ|はじ|始|切り|つづ|続)|打ち明け|教えてくれ|教えて(?:や|い)|語[っりる]|しゃべ[っりる]|喋|頼[んむ]|命じ|注意し|たしなめ|からか[っい]|茶化|割って入|呼ん|呼び(?:止|と)|鳴い|吠え|急かし|せかし|嘆い|ため息をつ[いく]て言|と笑/;
  const NOT_SAID = /笑いそう|笑いをこら|言われ|云われ|言わ(?:な|ず)|言いかけ|答えな|答えられ|答えず|聞いて(?!み|き)|聞きなが|聞こえ|聞かれ|笑われ|呼ばれ|頼まれ|叱られ|怒鳴られ|言い返せ|話しかけられ|声をかけられ|黙っ|黙り|声が出な|返事(?:が|を)(?:でき|しな|せず)|何も言/;
  const ENTER = /顔を(?:出|のぞか|覗か|上げ|あげ)|入って(?:き|来)|入ってい?った|現れ|あらわれ|やって(?:き|来)|駆け(?:寄|よ|込|つけ)|駆けて(?:き|来)|飛び(?:込|出)|とび(?:こ|だ)|近づ|近寄|歩いて(?:き|来)|歩み寄|走って(?:き|来)|戻って(?:き|来)|手を(?:振|ふ[っり]|あげ|上げ|挙げ)|立ちはだか|身を乗り出|振り(?:返|向)|ふり(?:かえ|む)|向き直|指さ|指を(?:さ|差)|差し出|さしだ|鼻を鳴ら|首を(?:横に)?振|腕を組|舌打ち|手を(?:叩|たた|合わ)|胸を(?:張|そら|叩)|頭を(?:下げ|さげ|か[いき]|掻)|眉を/;
  const LAUGH = /笑(?![顔い声話])|笑い(?!声|話|顔)|わら[っいう]|微笑|ほほえ|ため息|溜息|苦笑|あきれ|呆れ|ふき出|吹き出|噴き出|ふきだ|肩をすくめ|にやり|にっこり|にんまり|にこにこ|にやにや|くすくす|くすり|くつくつ|けらけら|うなだれ/;
  const STATE = /(?:て|で)(?:い[たる]|お[っり]|ました|いました|いて、)|(?:が|に|も|は|と)(?:い[たる]|いました|お[っり])|(?:だ|だった|である|であった|です|でした)。?$/;
  const REACT = /顔が(?:熱|赤|青)|息を(?:のん|呑)|固まっ|黙っ|黙り|だまっ|目を(?:丸|まる|見開|みは|細め|見はっ)|驚|おどろ|びっくり|言葉を失|言葉に詰|声が出な|首を(?:かしげ|傾げ|ひね)|口を(?:開け|あけ|あんぐり|とがらせ)|ぽかん|きょとん|あんぐり|まばたき|うなず|頷|凍りつ|立ちつく|立ち尽|どきり|びくり|ぎくり|どきっと|見つめ|顔を(?:見合|しかめ|伏せ|そむけ|赤)|耳を(?:疑|傾け|澄ま)|背筋|悲鳴|飛び上が|飛びのい|後ずさ|笑いそう|涙|思っ|考え|感じ|胸が|迷っ|気が(?:し|つ)|気づ|気付/;
  const VOICE = /^の(?:声|言葉|ひと言|一言|問い|返事|答え|叫び|怒鳴り声|つぶやき|呟き|質問|せりふ|台詞|提案|説明|笑い声|軽口|誘い|忠告|挨拶|かけ声|呼びかけ)(?:に|が|は|で|を|と|、)|^に(?:そう)?(?:言われ|呼ばれ|呼びかけられ|声をかけられ|怒鳴られ|聞かれ|訊かれ|尋ねられ|たずねられ|叱られ|急かされ|せかされ|促され|うながされ|頼まれ|からかわれ|誘われ|止められ)/; const BODY = /^の(?:手|目|顔|足|肩|頬|瞳|口|唇|指|耳|眉|表情|視線|背中|体|息|胸|喉|のど|しっぽ|尻尾|口元|目元|額|眼|髪|頭|心|顔色)(?:が|は|から|も)/; const SOURCE = /^(?:から|に)、?[^。「」]{0,10}(?:聞い(?:た|て)|教わ|教えて(?:もら|くれ)|聞かされ)/;
  const OTHERS_VOICE = /声が(?:し|聞こえ|きこえ|かか|飛|響|降|返|上が|あが|割)|(?:呼び止め|声をかけ|話しかけ|呼びかけ)られ|(?:肩|背中)を(?:叩|たた)かれ/; const VOICE_WAS = /^[^。]{0,24}声(?:だ|だった|である|であった|でした|です)。/; const HEARSAY = /(?:のだという|だという|という|らしい|のだそうだ|だそうだ|とのことだ|のだとか|だとか|そうな)。?$/;
  const TOLD = /^(?:に|へ)(?:は|も|その|この|そう|こう)?[^。「」]{0,12}(?:話[すし]|聞[くい]|訊[くい]|尋ね|たずね|言[うっ]|相談|頼[むん]|電話|声をかけ|呼びかけ|問[うい])[^。、「」]{0,5}(?:と|たら|ば)、/;
  const BEFORE_SUBJ = /^(?:「[^」]*」)?(?:そう|こう)?(?:言って|言い(?:ながら|つつ|終え|残し)|言うと|言った|答えて|答えると|答えながら|つぶやいて|叫んで|叫ぶと|告げて|告げると|笑って)(?:から)?、?/;
  const AFTER_TITLE = new RegExp('^(?:' + W.alt(W.TITLE.concat(['さん', 'くん', '君', 'ちゃん', 'さま', '様', '先生', '先輩', '殿', '嬢', '神父', '姉', '兄', 'ねえさん', 'にいさん'])) + ')');
  const PART = /^(?:たち|達|ら)?(?:だけ|まで|さえ)?(は|が|も|って|には|にも|こそ|とは)/;
  const TILL = /^(?:まで|さえ|すら|だって)、/; const OWNER = /(?:声|叫び声?|呼び声)の(?:主|ぬし)は、?[^、。はが]{0,14}$/;
  const REL_END = /[うくすつぬむゆるぐずぶたいな][一-龠ァ-ヴー々]{1,8}(?:だ|だった|である|であった|です|でした|だから|なの)。?$/; const TWO = /(?:と|たら|ので|から|とき|時|ところで|まま|あいだに|間に|ば|が|けれど|けど|うちに|前に|なり)、/;
  const COP = /^(?:だけ|くらい)?(?:だ|だった|である|であった|です|でした|らしい|だという|。|$)/;
  const SEP = /^[\s　]*(?:[＊*※◇◆□■○●☆★†‡▽▼△▲・…―─━‐\-=＝~〜#＃＋+×❖♦♢⁂.．]{1,}|[*＊][\s　]*[*＊][\s　]*[*＊]?)[\s　]*$/;

  // ───── 点数（手で決めた値を、練習用の物語の台詞ごとの答え（tests/gather/speakers.txt）に合わせて直したもの） ─────
  const WT = {
    intro: 6, voc: -4.5, hon: -1.61, own: -1.44, named: -3,
    prefix: 6, wrap: 4.5, before: 2.6, beforeReact: 1.2, after: 4.52, afterMod: 3.2, afterOther: -1.5, afterNone: 2, afterPassive: -1.5,
    pSay: 2.23, pAct: 1.58, pEnter: 1.91, pLaugh: 0.8, pState: 1.3, pReact: 0.95, pCleft: 1.8, pTold: 2.4, pVoice: -0.6, pBody: 1.19, pOmit: 0.66, pSub: -0.31, pOther: -1.81, pNew: 0.52,
    bSay: 0.32, bAct: 1.05, bEnter: 0.28, bLaugh: 0.36, bState: 0.43, bReact: 0.86, bCleft: -0.02, bTold: 2, bVoice: -0.6, bBody: 1.05, bOmit: 0.2, bSub: -0.5, bOther: -1.18, bReply: 1.61,
    nSay: 2.96, nAct: 0.43, nEnter: 2.33, nLaugh: 0.36, nState: 0.99, nReact: -1.08, nCleft: 3.06, nVoice: 3, nTold: -0.8, nBody: 0.01, nOmit: 2, nSub: 1.06, nOther: -1.54, nNew: 0.75, nReply: -0.8,
    bNew: 0.04, here: 1.28, near: 0.66, narr: 0.78, pov: 0.32, hero: 0.24, called: 0.67, callee: 1.2, calleeN: 0.79, caller: 0.9,
    me: 0.93, style: 1.18, sexOk: 0.41, sexNo: -1.03, box: 1.11,
    none: -0.22,
    same: -2.21, alt: 1.28, sameN: -0.36, altN: 0.63, split: 2, ask: -0.81, cont: 0.83, contR: 0,
  };

  // ───── 用意 ─────
  const sexOf = (S, g) => {
    let m = 0; let f = 0; const see = (w, k) => { if (RE_SEXF.test(w)) f += k; else if (RE_SEXM.test(w)) m += k; };
    g.cands.forEach((c) => { Object.keys(c.hons || {}).forEach((w) => see(w, w === '君' ? 0.2 : 0.6)); Object.keys(c.titles || {}).forEach((w) => see(w, 1)); Object.keys(c.roles || {}).forEach((w) => see(w, 1)); if (/[一-龠]$/.test(c.name) && c.name.length > 1) { if (NAME_F.test(c.name)) f += 0.5; else if (NAME_M.test(c.name)) m += 0.5; } });
    return { m, f };
  };
  /** 空でない行の並びと、場面の切れ目 */
  function layout(d) {
    const a = d.a; const x = d.text; const L = []; let blank = 0; const gaps = [];
    a.paragraphs.forEach((p, i) => { const t = x.slice(p.start, p.end); if (!t.trim()) { blank++; return; } if (L.length) gaps.push(blank); L.push({ p: i, s: p.start, e: p.end, t, gap: blank, q: [], sep: SEP.test(t) }); blank = 0; });
    const share = (n) => gaps.filter((g) => g >= n).length / Math.max(1, gaps.length); const need = share(1) < 0.2 ? 1 : share(2) < 0.15 ? 2 : 3; let sc = 0;
    L.forEach((l, i) => { if (i && (l.gap >= need || L[i - 1].sep || l.sep)) sc++; l.scene = sc; }); const at = {}; L.forEach((l, i) => { at[l.p] = i; }); return { L, at };
  }
  /** 本当に話している「」か（言葉としての「」や、名札の字は、ちがう） */
  function spoken(x, g, alone) {
    if (alone) return true; const t = x.slice(g.innerStart, g.innerEnd); const post = x.slice(g.end, g.end + 24); const pun = /[。！？!?…―～]/.test(t);
    // 「僕も行くよ」リオは笑った。／リオが言った。「僕も行くよ」：前も後ろも文の切れ目なら、言葉の引用ではなく台詞
    if (g.open === '「' && t.length >= 2 && (!g.start || /[。！？!?…\n　\s」』]/.test(x[g.start - 1])) && !/^(?:は|が|を|に|の|も|へ|と|で|や|か[、。らを]|な[、。らん]|だ|、|。|・|」|から|まで|より|って|など|「|『|[0-9０-９]|　|\s)/.test(post)) return true;
    if (g.open === '「' && t.length >= 2 && /[。！？!?]$/.test(x.slice(Math.max(0, g.start - 1), g.start)) && /^(?:\n|$)/.test(post)) return true;
    if (/^と(?:いう(?!と|なり)|だけ?(?:書|あ)|書|記|あ[っる]|名付|名づけ|呼ぶ|呼ば|名乗)/.test(post) || /^という/.test(post)) return false;
    if (/^(?:と|って|、と|とだけ|とばかり)/.test(post) && (pun || t.length > 8 || (SAY.test(post) && !/^と(?:言う|いう|呼)(?:。|の)/.test(post)))) return true; if (g.open === '『') return pun && t.length > 8; return pun || t.length > 14;
  }
  const RE_OTHERS = /(?:^|[、　])[^、。「」\s　]{1,12}[はがも](?![んのし一二三])/;

  /** 名前のある人・「男」「課長」などの、地の文に出てくる所（行ごと） */
  function people(S, no, lay) {
    const d = S.docs[no]; const x = d.text; const a = d.a; const out = [];
    const push = (s, e, id, more) => { const af = x.slice(e, e + 14); const t = AFTER_TITLE.exec(af); const e2 = t ? e + t[0].length : e; const after = x.slice(e2, e2 + 40).split('\n')[0]; const p = PART.exec(after); out.push(Object.assign({ s, e: e2, id, after, subj: p ? p[1] : TILL.test(after) ? 'も' : '' }, more || {})); };
    const sign = (pos) => a.dialogues.some((g) => pos >= g.start && pos < g.end && !lay.talk.has(g.start)); S.men[no].forEach((m) => { if (!m.dlg || sign(m.start)) push(m.start, m.end + m.hon.length, m.entryId, m.dlg ? { sign: true } : null); });
    const taken = (i, j) => S.men[no].some((m) => m.start < j && m.end + m.hon.length > i); let m;
    if (d.narr) { const me = []; RE_ME.lastIndex = 0; while ((m = RE_ME.exec(x)) !== null) if (!a.inDialogue[m.index] && !RE_KJ.test(x[m.index - 1] || '')) { me.push({ start: m.index, end: m.index + m[0].length, form: m[0], entryId: d.narr, ids: [d.narr], me: true, subj: (PART.exec(x.slice(m.index + m[0].length, m.index + m[0].length + 8)) || [])[1] || '' }); push(m.index, m.index + m[0].length, d.narr, { me: true }); } d.me = me; }
    RE_NOUN.lastIndex = 0; while ((m = RE_NOUN.exec(x)) !== null) {
      const b = x[m.index - 1] || ''; const w = m[1]; if (a.inDialogue[m.index] || (/[一-龠々ァ-ヴー]/.test(b) && !/[のなたいる]/.test(b)) || (/^[ぁ-ん]/.test(w) && /[ぁ-ん]/.test(b) && !/[のなたるいはがもにをとでや]/.test(b)) || taken(m.index, m.index + w.length)) continue;
      const one = S.called ? S.called(w) : null; const many = !one && S.tagged && S.tagged(w); if (many) continue;
      if (!one && COP.test(x.slice(m.index + w.length, m.index + w.length + 8))) { let p = m.index; while (p > 0 && x[p - 1] !== '\n') p--; if (S.men[no].some((q) => !q.dlg && q.start >= p && q.start < m.index) || out.some((q) => q.s >= p && q.s < m.index)) continue; } // 「……の、大男だ」：前に出てきた人の説明
      push(m.index, m.index + w.length, one || 'n:' + w, { noun: w });
    }
    const re = /彼女(?!たち|ら)|彼(?![女ら氏岸方等])/g; while ((m = re.exec(x)) !== null) if (!a.inDialogue[m.index]) push(m.index, m.index + m[0].length, null, { pron: m[0] });
    out.sort((p, q) => p.s - q.s || q.e - p.e);
    // 「彼」「彼女」は、少し前に出てきた人
    let hist = []; out.forEach((p) => {
      if (p.id) { hist = hist.filter((h) => h.id !== p.id); hist.push(p); if (hist.length > 8) hist.shift(); return; } const want = p.pron === '彼女' ? 'f' : 'm';
      let best = null; for (let i = hist.length - 1; i >= 0 && !best; i--) { const h = hist[i]; if (h.me || p.s - h.s > 900) continue; const g = S.sex0(h.id); if (g === want) best = h; } for (let i = hist.length - 1; i >= 0 && !best; i--) { const h = hist[i]; if (h.me || p.s - h.s > 500) continue; if (!S.sex0(h.id)) best = h; } if (best) p.id = best.id;
    });
    const list = out.filter((p) => p.id); lay.L.forEach((l) => { l.m = []; }); let i = 0; list.forEach((p) => { while (i < lay.L.length - 1 && lay.L[i].e <= p.s) i++; const l = lay.L[i]; if (l && p.s >= l.s && p.s < l.e) l.m.push(p); }); return list;
  }

  /** 名前の分からなかった人（「男」「少年」）が、あとでだれだと分かるところ */
  function bindings(S, no, lay, D, Q) {
    const d = S.docs[no]; const x = d.text; const L = lay.L; const to = {}; const anon = []; const firstAt = (id) => { const g = S.who[id]; return g && g.first && g.first.ch === no ? g.first.pos : -1; };
    L.forEach((l, li) => {
      l.m.forEach((p) => {
        if (p.id.startsWith('n:')) { const o = anon.find((z) => z.id === p.id && li - z.li < 40 && l.scene - z.scene < 2); if (o) o.li = li; else anon.push({ id: p.id, li, scene: l.scene, at: p.s, noun: p.noun }); return; }
        if (p.me || firstAt(p.id) !== p.s) return; // その名前が、はじめて出てきた所だけ
        const cand = anon.filter((z) => !to[z.id + '@' + z.at] && li - z.li <= 6 && z.scene === l.scene && z.at < p.s); if (!cand.length) return; const z = cand[cand.length - 1]; const pre = x.slice(Math.max(l.s, p.s - 16), p.s); const post = p.after;
        const named = p.sign || /(?:名(?:前)?(?:は|を|も)、?|名乗った名は、?)$/.test(pre) || /^と(?:名乗|いう(?:名|らしい|。|の[がは])|申)|^という名/.test(post) || (/^(?:だ|だった|である|であった|です|でした)?。/.test(post) && /(?:^|[。　])[^。]{0,24}$/.test(pre));
        const g = S.sex0(p.id); const nf = RE_SEXF.test(z.noun) ? 'f' : RE_SEXM.test(z.noun) ? 'm' : ''; if (named && !(g && nf && g !== nf)) to[z.id + '@' + z.at] = p.id;
      });
      // 台詞の中で名乗った・紹介された（「わしは白蓮」「こっちは使い魔のジジ」「妹のこより。九歳」）
      l.q.forEach((i) => {
        const g = D[i]; const id = d.intro[i] || d.show[i] || Q[i].named; if (!id || firstAt(id) < g.start || firstAt(id) >= g.end) return; const cand = anon.filter((z) => !to[z.id + '@' + z.at] && li - z.li <= 10 && l.scene - z.scene < 1 && z.at < g.start); if (!cand.length) return;
        const g0 = S.sex0(id); const fit = cand.filter((z) => { const nf = RE_SEXF.test(z.noun) ? 'f' : RE_SEXM.test(z.noun) ? 'm' : ''; return !(g0 && nf && g0 !== nf); }); if (fit.length) { const z = fit[fit.length - 1]; to[z.id + '@' + z.at] = id; }
      });
    });
    // 「男」を、その名前の人に読みかえる
    const cur = {}; anon.forEach((z) => { const id = to[z.id + '@' + z.at]; if (id) (cur[z.id] = cur[z.id] || []).push({ at: z.at, id }); });
    L.forEach((l) => l.m.forEach((p) => { const r = p.id.startsWith('n:') && cur[p.id]; if (!r) return; const z = r.filter((q) => q.at <= p.s).pop(); if (z) p.id = z.id; }));
  }

  /** 台詞そのものから分かること：呼びかけている相手・名乗り・紹介 */
  const NAME_OK = /^(?:だ|です|である|と(?:いう|いい|申|言)|じゃ|。|、|」|』|！|!|っていう|って|$)/;
  const SELF_D = new RegExp('(?:^|[「『、。！？!?…　\\s])' + MEW + '(?:は|が|、|の名は、?|の名前は、?|こそ(?:は|が)?、?|の名を、?)[^。！？「」]{0,12}$');
  const SELF_N = /^(?:はじめまして|初めまして|どうも|やあ|よう|こんにちは|おはよう(?:ございます)?|ようこそ|あの|えっと|ええと|あらためて|改めて)?[、。！!…　]*(?:[^。、！？「」]{1,12}(?:の|、|から来た|から参りました))?、?$/; const NOT_SELF = /(?:じゃあ|じゃ|では|なら|よし|そうだ|ねえ|なあ|おい|ほら|さあ|はい|うん|ええ|いいえ|いや)、?$/;
  const KIN_OF = new RegExp('(?:' + ['妹', '弟', '姉', '兄', '娘', '息子', '母', '父', '友だち', '友人', '親友', '相棒', '部下', '弟子', '孫', '後輩', '先輩', '同僚', '幼なじみ', '使い魔', '主人', '恋人', '婚約者', '妻', '夫'].concat(Object.keys(W.KIN).filter((k) => k.length > 1)).join('|') + ')の$');
  const GREET = /はじめまして|初めまして|どうも|よろしく|失礼|お待たせ|すみません|ごめんください|こんにち[はわ]|こんばん[はわ]|おはよう|ようこそ|申し遅れ|申しおくれ|名乗|自己紹介|ご?挨拶|^(?:はい|ええ|ああ|うん|やあ|あっ|おう)、?$/;
  const RE_THIRD = new RegExp('(?:^|[、。！？!?…\\s　のこそあ])(' + W.alt(Object.keys(W.KIN).filter((k) => k.length > 1)) + '|' + W.BEAST + ')(?=は|が|も|って|を|、[^。]{2,}[がをにへ])', 'g');
  function lines(S, no, D) {
    const d = S.docs[no]; const x = d.text; const n = D.length; const Q = D.map((g) => ({ g, t: x.slice(g.innerStart, g.innerEnd), in: [], not: new Set(), third: new Set(), voc: null, reply: null })); d.intro = {}; d.show = {}; d.not = Q.map((q) => q.not); let k = 0;
    S.men[no].forEach((m) => { if (!m.dlg) return; while (k < n - 1 && D[k].end <= m.start) k++; if (D[k] && m.start >= D[k].start && m.start < D[k].end) Q[k].in.push(m); });
    Q.forEach((q, i) => {
      q.in.forEach((m) => {
        const pre = x.slice(Math.max(q.g.innerStart, m.start - 24), m.start); const gone = S.who[m.entryId]; const newest = gone && gone.first && gone.first.ch === no && gone.first.pos === m.start;
        const show = /(?:これ|こっち|こちら|この子|この人|この方|こいつ|そいつ|あれ|それ|あの子|あの人)(?:は|が)、?[^。、]{0,12}$/.test(pre) || KIN_OF.test(pre); const self = SELF_D.test(pre) && NAME_OK.test(m.after) && !show; const cp = /[^。！？!?…　]*$/.exec(x.slice(Math.max(q.g.innerStart, m.start - 90), m.start))[0]; const naming = gone && (gone.cands || []).some((c) => c.naming && c.naming.ch === no && c.naming.pos === m.start);
        if (gone && (gone.cands || []).some((c) => c.told && c.told.ch === no && c.told.pos === m.start)) { d.intro[i] = m.entryId; return; } // 「名前は？」↵「ピコ」
        if (naming) { q.not.add(m.entryId); q.voc = m.entryId; q.named = m.entryId; return; }
        const p0 = x.slice(Math.max(q.g.innerStart, m.start - 90), m.start); const lead = !cp && p0 ? /([^。！？!?…]*)[。！？!?…]+[\s　]*$/.exec(p0) : null; const greet = !lead || GREET.test(lead[1].trim());
        if (self || (!show && !m.hon && greet && SELF_N.test(cp) && !NOT_SELF.test(cp) && (/^(?:です|と申し|といい(?:ます)?|と言います|だ(?:よ)?[。！」]|っていうんだ|って(?:いう|言う)の?)/.test(m.after) || (newest && /^(?:。|」|$)/.test(m.after) && /の$/.test(cp))))) { d.intro[i] = m.entryId; return; }
        if (show && NAME_OK.test(m.after)) d.show[i] = m.entryId;
        if (/(?:^|[、。！？!?…\s　])$/.test(pre) && /^(?:[、！!？?…―ー～〜]|。|」|』)/.test(m.after)) { q.not.add(m.entryId); q.voc = m.entryId; if (m.start - q.g.innerStart < 7) q.reply = m.entryId; } else if (m.hon) { q.not.add(m.entryId); q.honed = true; } else if (/^(?:は|が|も|の|を|に|って|と|から|より|まで|なら)/.test(m.after)) q.third.add(m.entryId);
      });
      if (S.callw) S.callw(q.t, (id, at) => { q.not.add(id); if (!q.voc) q.voc = id; if (at < 6) q.reply = id; }); if (S.called) { let m; RE_THIRD.lastIndex = 0; while ((m = RE_THIRD.exec(q.t)) !== null) { const id = S.called(m[1]); if (id && !q.not.has(id)) q.third.add(id); } } q.me = meOf(q.t); q.ends = endsOf(q.t); q.n = partsOf(q.t).length; q.ask = /[？?]$|(?:か|かい|かね|の)$/.test(q.t.replace(/[。！!…\s]+$/, ''));
      const f = (q.ends.わよ || 0) + (q.ends.ですわ || 0) + (['あたし', 'わたくし', 'あたくし', 'あたい', 'わらわ', 'アタシ'].some((w) => q.me.has(w)) ? 1 : 0); const m = (q.ends.だぜ || 0) * 0.6 + (['俺', 'おれ', 'オレ', 'わし', '儂', '俺様', '拙者'].some((w) => q.me.has(w)) ? 1 : 0) + (['僕', 'ぼく', 'ボク'].some((w) => q.me.has(w)) ? 0.5 : 0); q.sex = f > m ? ['f', Math.min(1, f)] : m ? ['m', Math.min(1, m)] : null;
    });
    return Q;
  }

  const kindOf = (cl) => (SAY.test(cl) && !NOT_SAID.test(cl) ? 'Say' : REACT.test(cl) || NOT_SAID.test(cl) ? 'React' : LAUGH.test(cl) ? 'Laugh' : ENTER.test(cl) ? 'Enter' : STATE.test(cl) ? 'State' : 'Act');
  /** 1つの文の中の、人と動き（出てくる順） */
  function sentence(S, no, l, s, e) {
    const x = S.docs[no].text; const t = x.slice(s, e).trim(); const ms = l.m.filter((p) => p.s >= s && p.s < e); const o = []; if (HEARSAY.test(t) && !SAY.test(t)) return o; const used = new Set(); const put = (p, k) => { if (used.has(p.id)) return; used.add(p.id); o.push({ id: p.id, k, at: p.s }); };
    const subs = ms.filter((p) => /^(?:は|が|も|こそ)$/.test(p.subj)); const pre = BEFORE_SUBJ.test(t); const other = OTHERS_VOICE.test(t);
    ms.forEach((p) => {
      const after = x.slice(p.e, e); const before = x.slice(s, p.s);
      if (VOICE.test(after)) put(p, 'Voice'); else if (TOLD.test(after)) put(p, 'Told'); else if (SOURCE.test(after)) put(p, 'Say'); else if ((/のは、?[^、。]{0,22}$/.test(before) && COP.test(after)) || OWNER.test(before)) put(p, 'Cleft'); else if (!p.subj && /(?:言|叫|笑|答え|怒鳴|つぶや)[^、。]{0,3}$/.test(before) && /^(?:に|を|の|へ)/.test(after)) put(p, 'Say');
    });
    const voiced = o.some((z) => z.k === 'Voice');
    subs.forEach((p, i) => {
      if (used.has(p.id)) return; const nx = subs[i + 1]; const cl = x.slice(p.e, nx ? nx.s : e); if (p.subj === 'が' && !nx && REL_END.test(cl.trim()) && !/^が[^、]{0,8}$/.test(cl)) return; // 「マルタが探していた草だった」
      if (nx && p.subj === 'が' && TWO.test(cl)) { put(p, SAY.test(cl) && !NOT_SAID.test(cl) ? 'Say' : 'Sub'); return; } put(p, pre && i === 0 ? 'Say' : voiced ? 'Reply' : other && !nx ? 'Other' : nx && !/[、。]/.test(cl) ? 'Act' : kindOf(cl));
    });
    ms.forEach((p) => { if (!used.has(p.id) && BODY.test(x.slice(p.e, e))) put(p, 'Body'); });
    if (!o.length) {
      const lone = ms.filter((p) => COP.test(x.slice(p.e, e))); if (lone.length && lone[lone.length - 1].e >= e - 9) put(lone[lone.length - 1], 'State'); else if (other || VOICE_WAS.test(t)) o.push({ id: null, k: 'Other' }); else if (!RE_OTHERS.test(t) && (W.HUMAN.test(t) || SAY.test(t))) o.push({ id: null, k: 'Omit', say: (SAY.test(t) && !NOT_SAID.test(t)) || pre });
    } return o.sort((p, q) => (p.at || 0) - (q.at || 0));
  }
  const cut = (x, s, e) => { const o = []; let p = s; for (let i = s; i < e; i++) if (x[i] === '。' || x[i] === '！' || x[i] === '？') { if (x.slice(p, i + 1).trim()) o.push([p, i + 1]); p = i + 1; } if (x.slice(p, e).trim()) o.push([p, e]); return o; };

  /** 1話ぶんの、手がかり集め */
  function collect(S, no) {
    const d = S.docs[no]; const a = d.a; const x = d.text; const D = a.dialogues; const lay = layout(d); const L = lay.L; d.sceneOf = {}; L.forEach((l) => { d.sceneOf[l.p] = l.scene; }); d.speak = new Array(D.length).fill(null);
    D.forEach((g, i) => { const l = L[lay.at[g.para]]; if (l) l.q.push(i); });
    L.forEach((l) => { l.only = l.q.length === 1 && !x.slice(l.s, D[l.q[0]].start).trim() && !x.slice(D[l.q[0]].end, l.e).trim(); l.talk = l.q.filter((i) => spoken(x, D[i], l.only)); }); lay.talk = new Set(); L.forEach((l) => l.talk.forEach((i) => lay.talk.add(D[i].start)));
    const Q = lines(S, no, D); people(S, no, lay); bindings(S, no, lay, D, Q);
    const topic = []; { let t = null; let sc = -1; L.forEach((l) => { if (l.scene !== sc) { sc = l.scene; } l.m.forEach((p) => { if (p.subj && !p.id.startsWith('n:')) t = p.id; }); topic.push(t); }); } const pov = d.narr ? null : S.pov[no][0] || null; const lead = (li) => d.narr || topic[li] || pov;
    const newIn = (l, p) => { const g = S.who[p.id]; return p.id.startsWith('n:') ? !L.some((z) => z.s < l.s && z.scene === l.scene && z.m.some((q) => q.id === p.id)) : !!(g && g.first && g.first.ch === no && g.first.pos >= l.s && g.first.pos < l.e); };
    L.forEach((l, li) => l.m.forEach((p) => {
      if (p.id.startsWith('n:') || !OWNER.test(x.slice(Math.max(l.s, p.s - 24), p.s))) return; let next = null;
      for (let j = li - 1; j >= 0 && li - j <= 8 && L[j].scene === l.scene; j--) {
        const z = L[j]; if (!z.talk.length) { const o = z.m.find((q) => q.id !== p.id && q.subj && SAY.test(x.slice(q.e, z.e).split('。')[0])); next = o ? o.id : next; continue; }
        const i = z.talk[z.talk.length - 1]; if (next) { next = null; continue; } if (!Q[i].not.has(p.id)) d.owned = Object.assign(d.owned || {}, { [i]: p.id }); return;
      }
    }));
    const C = []; // 台詞の並び
    L.forEach((l, li) => l.talk.forEach((i, k) => {
      const q = Q[i]; const g = D[i]; const F = {}; const add = (id, f, v) => { if (!id) return; const o = F[id] = F[id] || {}; o[f] = (o[f] || 0) + v; }; const prev = C[C.length - 1]; const nl = (st) => { const z = L[li + st]; return z && z.scene === l.scene ? z : null; };
      const link = !prev || prev.scene !== l.scene ? 'cut' : prev.li === li ? 'split' : li - prev.li === 1 && !x.slice(l.s, g.start).trim() ? 'join' : 'gap';
      if (d.owned && d.owned[i]) add(d.owned[i], 'intro', 1); if (d.intro[i]) add(d.intro[i], 'intro', 1); q.not.forEach((id) => { if (d.intro[i] !== id) add(id, q.voc === id ? 'voc' : 'hon', 1); }); q.third.forEach((id) => { if (d.intro[i] !== id && !q.not.has(id)) add(id, 'own', 1); }); if (d.show[i]) add(d.show[i], 'named', 1);
      const cues = (rs, tag, dk, li2) => { let any = false; const list = tag === 'p' || tag === 'b' ? rs.slice().reverse() : rs; let w = 1; list.forEach((r) => { let id = r.id; if (r.k === 'Omit') { if (tag === 'n' ? !r.say : !d.narr) return; id = tag === 'n' ? lead(li2) : d.narr; } else if (r.k === 'Other' && !id) id = lead(li2); if (!id) return; if (r.k !== 'Other') any = true; add(id, (tag === 'b' && r.k === 'Omit' && !r.say ? 'p' : tag) + r.k, dk * w); if (r.k !== 'Voice' && r.k !== 'Sub' && r.k !== 'Told') w *= 0.4; }); return any; };
      // 同じ行の中の手がかり
      if (!l.only) {
        const from = k ? D[l.talk[k - 1]].end : l.s; const to = k + 1 < l.talk.length ? D[l.talk[k + 1]].start : l.e; const pre = x.slice(from, g.start); const post = x.slice(g.end, to); const ps = cut(x, from, g.start); const bare = pre.replace(/[\s　:：]/g, ''); const tied = /^(?:と|って|、と|とだけ|とばかり)/.test(post);
        const own = l.m.filter((p) => p.s >= from && p.s < g.start); const lone = own.length === 1 && bare && bare === x.slice(own[0].s, own[0].e); const skip = k > 0 && /^(?:と|って|、と|とだけ|とばかり)/.test(pre) && ps.length === 1;
        if (lone) add(own[0].id, 'prefix', 1); else if (ps.length && !skip) {
          const z = ps[ps.length - 1]; const open = !/[。！？]$/.test(x.slice(z[0], z[1]).trim()); const o = sentence(S, no, l, z[0], z[1]);
          o.forEach((r) => { if (r.k === 'Other') return; const id = r.id || (r.k === 'Omit' ? lead(li) : null); if (r.k === 'Voice' || r.k === 'Told' || r.k === 'Sub') { add(id, 'p' + r.k, 1); return; } add(id, open && tied && r.id ? 'wrap' : r.k === 'React' ? 'beforeReact' : r.k === 'Omit' ? 'pOmit' : 'before', 1); });
          if (!o.length && ps.length > 1) { const y = ps[ps.length - 2]; sentence(S, no, l, y[0], y[1]).forEach((r) => { if (r.id) add(r.id, 'before', 0.4); }); }
        }
        if (tied) {
          const stop = post.indexOf('。') >= 0 ? g.end + post.indexOf('。') + 1 : to; const cs = l.m.filter((p) => p.s >= g.end && p.s < stop); const first = cs.find((p) => /^(?:は|が|も)$/.test(p.subj)); const tail = x.slice(g.end, stop); const mod = cs.find((p) => !p.subj && /^(?:と|って)(?:、)?[^、。]{0,8}(?:言|叫|笑|答|怒鳴|つぶや|訴|頼|騒)[^、。]{0,3}$/.test(x.slice(g.end, p.s)) && /^(?:に|を|の|へ)/.test(p.after)); const passive = /^と(?:[^、。]{0,6})(?:言われ|聞かれ|呼ばれ|怒鳴られ|叱られ|尋ねられ|声をかけられ|頼まれ)/.test(tail);
          if (mod) { add(mod.id, 'afterMod', 1); if (first && first !== mod) add(first.id, 'afterOther', 1); } else if (first) add(first.id, passive ? 'afterOther' : 'after', 1); else if (passive) add(lead(li), 'afterPassive', 1); else if (!Object.keys(F).some((id) => F[id].wrap || F[id].prefix)) add(lead(li), 'afterNone', 1);
        } else if (post.trim()) { const qs = cut(x, g.end, to); if (qs.length) cues(sentence(S, no, l, qs[0][0], qs[0][1]), 'n', 0.9, li); }
      }
      // 前の行（地の文。人が出てこなければ、もう少し前まで）
      if (k === 0 && !x.slice(l.s, g.start).trim()) {
        let dk = 1; for (let st = -1; st >= -3 && dk > 0.15; st--) {
          const b = nl(st); if (!b || b.talk.length || b.sep) break; const ss = cut(x, b.s, b.e); const bb = nl(st - 1); const afterTalk = bb && bb.talk.length; let hit = false; if (st === -1) { const nw = new Set(); b.m.forEach((p) => { if (!nw.has(p.id) && newIn(b, p)) { nw.add(p.id); add(p.id, afterTalk ? 'bNew' : 'pNew', 1); } }); }
          for (let j = ss.length - 1; j >= 0 && dk > 0.12; j--) { const any = cues(sentence(S, no, b, ss[j][0], ss[j][1]), j === 0 && afterTalk ? 'b' : 'p', dk, li + st); if (any) hit = true; dk *= any ? 0.5 : 0.8; } dk *= hit ? 0.4 : 0.8;
        }
      }
      // 次の行（地の文）
      const c = nl(1); if (c && !c.talk.length && !c.sep && k === l.talk.length - 1 && !x.slice(g.end, l.e).trim()) {
        const nw = new Set(); c.m.forEach((p) => { if (!nw.has(p.id) && newIn(c, p)) { nw.add(p.id); add(p.id, 'nNew', 1); } }); const ss = cut(x, c.s, c.e); let dk = 1; for (let j = 0; j < ss.length && j < 3 && dk > 0.12; j++) { const any = cues(sentence(S, no, c, ss[j][0], ss[j][1]), 'n', dk, li); dk *= any ? 0.3 : 0.7; }
      }
      // 場面にいる人
      const seen = {}; const see = (id, f, v) => { const o = seen[id] = seen[id] || {}; if (!(o[f] >= v)) o[f] = v; };
      for (let j = li; j >= 0 && li - j <= 40 && L[j].scene === l.scene; j--) { const v = Math.exp(-(li - j) / 10); L[j].m.forEach((p) => { if (j === li && p.s > g.start) return; see(p.id, p.subj ? 'here' : 'near', v); }); if (j < li) L[j].talk.forEach((z) => { if (Q[z].voc) see(Q[z].voc, 'called', v); if (d.intro[z]) see(d.intro[z], 'here', v); }); }
      for (let j = li + 1; j < L.length && j - li <= 3 && L[j].scene === l.scene; j++) L[j].m.forEach((p) => see(p.id, 'near', 0.6));
      Object.keys(seen).forEach((id) => { const o = seen[id]; if (o.here) add(id, 'here', o.here); if (o.near && !(o.here >= o.near)) add(id, 'near', o.near); if (o.called) add(id, 'called', o.called); }); if (d.narr) add(d.narr, 'narr', 1); else { if (pov && (F[pov] || li < 12)) add(pov, 'pov', 1); if (S.hero) add(S.hero, 'hero', 1); }
      if (link !== 'cut' && link !== 'split' && prev.q.voc) add(prev.q.voc, link === 'join' ? 'callee' : 'calleeN', 1); C.push({ i, q, li, scene: l.scene, link, F, act: {}, box: g.open === '『' && l.only }); if (link === 'gap') { const c = C[C.length - 1]; Object.keys(F).forEach((id) => { const f = F[id]; const v = (f.bAct || 0) + (f.bLaugh || 0) + (f.bEnter || 0) + (f.bState || 0) + (f.bBody || 0) + (f.bSay || 0); if (v || f.bReact) c.act[id] = [Math.min(1, v), Math.min(1, f.bReact || 0)]; }); }
      if (link === 'join' && q.reply && !prev.q.not.has(q.reply)) { const o = prev.F[q.reply] = prev.F[q.reply] || {}; o.caller = 1; }
    }));
    d.chain = C; return C;
  }

  // ───── 並びを選ぶ ─────
  const NONE = '?';
  /** T … 人ごとの、一人称と話し方のくせ（まだ分からなければ null） */
  function emit(S, c, T, V) {
    const q = c.q; const o = Object.keys(c.F).map((id) => {
      const f = c.F[id]; const X = Object.assign({}, f); const g = S.sex0(id); if (q.sex && g) X[g === q.sex[0] ? 'sexOk' : 'sexNo'] = q.sex[1];
      const t = T && T.who[id]; if (t && t.n > 0.2) {
        let r = 0; q.me.forEach((k) => { r += Math.log(((t.me[k] || 0) + 1.2 * (T.me[k] || 0.02)) / (t.meAll + 1.2) / (T.me[k] || 0.02)); }); if (r) X.me = Math.max(-2.5, Math.min(2.5, r));
        let z = 0; const all = q.n || 1; Object.keys(LEVEL).forEach((k) => { const b = T.end[k]; const pr = ((t.end[k] || 0) + 3 * b) / (t.all + 3); const c1 = q.ends[k] || 0; z += c1 * Math.log(pr / b) + Math.max(0, all - c1) * 0.5 * Math.log((1 - Math.min(0.95, pr)) / (1 - b)); }); X.style = Math.max(-2, Math.min(2.5, z));
        if (T.box > 0.01 && T.box < 0.6) { const pr = (t.q + 2 * T.box) / (t.n + 2); X.box = Math.max(-1.5, Math.min(2, Math.log(c.box ? pr / T.box : (1 - pr) / (1 - T.box)))); }
      }
      let v = 0; Object.keys(X).forEach((k) => { v += (V[k] || 0) * X[k]; }); return { id, X, v };
    });
    o.sort((p, r) => r.v - p.v); const keep = o.slice(0, 9); keep.push({ id: NONE, X: { none: 1 }, v: V.none }); return keep;
  }
  /** 前向き・後ろ向きの計算で、台詞ごとに「その人である見込み」を出す。only … 答えが分かっている台詞の、許される人（学習のときだけ） */
  function infer(S, C, T, V, only) {
    const n = C.length; const E = C.map((c) => emit(S, c, T, V)); const out = []; let from = 0; const run = (lo, hi) => {
      const K = []; for (let i = lo; i < hi; i++) { let e = E[i]; if (only && only[i]) { const z = e.filter((p) => only[i].has(p.id)); if (z.length) e = z; } K.push(e); }
      const m = K.length; const A = []; const t1 = (i, a, b) => { if (a.id === NONE || b.id === NONE) return 0; const l = C[lo + i].link; if (a.id !== b.id) return 0; return l === 'join' ? V.same + (C[lo + i - 1].q.ask ? V.ask : 0) : l === 'split' ? V.split : contOf(C[lo + i], b.id, V); };
      const t2 = (i, z, a, b) => (z.id !== NONE && z.id === b.id && a.id !== b.id ? (C[lo + i].link === 'join' && C[lo + i - 1].link === 'join' ? V.alt : C[lo + i].link === 'split' || C[lo + i - 1].link === 'split' ? 0 : V.altN) : 0);
      // A[i][a][b]：i-1 番目が a、i 番目が b である見込み（対数ではなく、桁をそろえた値）
      const ex = K.map((e) => { const top = Math.max.apply(null, e.map((p) => p.v)); return e.map((p) => Math.exp(p.v - top)); }); const norm = (M) => { let s = 0; M.forEach((r) => r.forEach((v) => { s += v; })); if (!(s > 0)) s = 1; M.forEach((r) => { for (let j = 0; j < r.length; j++) r[j] /= s; }); return M; };
      const P = K.map((e) => e.map(() => 0)); if (m === 1) { const s = ex[0].reduce((p, v) => p + v, 0); ex[0].forEach((v, j) => { P[0][j] = v / s; }); return { K, P, pair: [], tri: [] }; }
      A[1] = norm(K[0].map((a, p) => K[1].map((b, r) => ex[0][p] * ex[1][r] * Math.exp(t1(1, a, b)))));
      for (let i = 2; i < m; i++) A[i] = norm(K[i - 1].map((a, p) => K[i].map((b, r) => { let s = 0; for (let z = 0; z < K[i - 2].length; z++) s += A[i - 1][z][p] * Math.exp(t2(i, K[i - 2][z], a, b)); return s * ex[i][r] * Math.exp(t1(i, a, b)); })));
      const B = []; B[m - 1] = K[m - 2].map(() => K[m - 1].map(() => 1));
      for (let i = m - 1; i >= 2; i--) B[i - 1] = norm(K[i - 2].map((z) => K[i - 1].map((a, p) => { let s = 0; for (let r = 0; r < K[i].length; r++) s += ex[i][r] * Math.exp(t1(i, a, K[i][r]) + t2(i, z, a, K[i][r])) * B[i][p][r]; return s; })));
      const pair = []; for (let i = 1; i < m; i++) { const M = norm(A[i].map((r, p) => r.map((v, q) => v * B[i][p][q]))); pair[i] = M; M.forEach((r, p) => r.forEach((v, q) => { P[i][q] += v; if (i === 1) P[0][p] += v; })); }
      return { K, P, pair, t1, t2, A, B, ex };
    };
    for (let i = 1; i <= n; i++) if (i === n || C[i].link === 'cut') { const r = run(from, i); r.lo = from; out.push(r); from = i; } return out;
  }
  /** 台詞と台詞のあいだに「Aは笑った。」とあるとき、前もAなら、同じ人が話し続けていることが多い */
  const contOf = (c, id, V) => { const a = c.act[id]; return a ? V.sameN + V.cont * a[0] + V.contR * a[1] : V.sameN; };
  function decide(S, no, T, V) {
    const d = S.docs[no]; const C = d.chain; d.speak = new Array(d.a.dialogues.length).fill(null); infer(S, C, T, V).forEach((r) => r.P.forEach((P, j) => { let b = 0; P.forEach((v, k) => { if (v > P[b]) b = k; }); const id = r.K[j][b].id; const c = C[r.lo + j]; c.p = P[b]; c.best = id; if (id !== NONE && P[b] >= 0.42) d.speak[c.i] = { id, w: Math.min(1, P[b]) }; }));
  }
  /** はっきり分かった台詞から、一人称と話し方のくせをおぼえる */
  function learn(S) {
    const T = {}; const get = (id) => T[id] = T[id] || { me: {}, end: {}, n: 0, all: 0, q: 0 };
    S.docs.forEach((d) => (d.chain || []).forEach((c) => { const sp = d.speak[c.i]; if (!sp || sp.w < 0.72) return; const o = get(sp.id); const w = (sp.w - 0.5) * 2; o.n += w; o.all += w * Math.max(1, c.q.n); if (c.box) o.q += w; c.q.me.forEach((k) => { o.me[k] = (o.me[k] || 0) + w; }); Object.keys(c.q.ends).forEach((k) => { o.end[k] = (o.end[k] || 0) + w * c.q.ends[k]; }); }));
    S.narr.forEach((r) => { const o = get(r.id); if (!Object.keys(o.me).length) { o.me[r.word] = 0.8; o.n = Math.max(o.n, 0.5); } });
    const G = { who: T, me: {}, end: {}, box: 0 }; let n = 0; let u = 0; let b = 0; let mn = 0; S.docs.forEach((d) => (d.chain || []).forEach((c) => { n++; u += Math.max(1, c.q.n); if (c.box) b++; c.q.me.forEach((k) => { G.me[k] = (G.me[k] || 0) + 1; mn++; }); Object.keys(c.q.ends).forEach((k) => { G.end[k] = (G.end[k] || 0) + c.q.ends[k]; }); }));
    Object.keys(G.me).forEach((k) => { G.me[k] = (G.me[k] + 0.3) / (mn + 2); }); Object.keys(LEVEL).forEach((k) => { G.end[k] = ((G.end[k] || 0) + (LEVEL[k] === 1 ? 0.3 : LEVEL[k] === 2 ? 0.8 : 3)) / (u + 15); }); G.box = b / Math.max(1, n);
    Object.keys(T).forEach((id) => { const o = T[id]; o.meAll = Object.keys(o.me).reduce((p, k) => p + o.me[k], 0); }); return G;
  }
  const sexFrom = (S, id) => { const g = S.R.people.find((p) => p.id === id); if (!g) return ''; const o = sexOf(S, g); return o.f > o.m ? 'f' : o.m > o.f ? 'm' : ''; };
  function begin(S) { const sx = {}; S.R.people.forEach((g) => { if (g.nameless) return; const o = sexOf(S, g); sx[g.id] = o.f > o.m ? 'f' : o.m > o.f ? 'm' : ''; }); S.sex0 = (id) => (id && id.startsWith('n:') ? (RE_SEXF.test(id) ? 'f' : RE_SEXM.test(id) ? 'm' : '') : sx[id] || ''); }
  /** 全部の話の台詞の、話し手を決める。1話ごとに区切って（yield）、画面の側が休みを入れられるようにする */
  function* steps(S, V) {
    V = V || WT; begin(S); const n = S.docs.length;
    for (let no = 0; no < n; no++) { collect(S, no); decide(S, no, null, V); yield (no + 1) / n * 0.6; }
    for (let k = 0; k < 2; k++) { S.style = learn(S); for (let no = 0; no < n; no++) { decide(S, no, S.style, V); if (no % 4 === 3) yield 0.6 + (k + (no + 1) / n) * 0.2; } }
  }
  function run(S, V) { const it = steps(S, V); while (!it.next().done) { /* 休みなしで最後まで */ } }

  NS.GatherSpeak = { sexFrom, emit, MEW, ME_WEAK, RE_ME, RE_MEX, mex, meOf, endsOf, partsOf, STYLES, MALE, FEMALE, WT, NONE, begin, collect, decide, learn, infer, steps, run };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
