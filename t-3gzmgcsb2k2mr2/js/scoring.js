if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 作品の採点（面白さ・奇抜さ・売れるか）
 *
 * 3つを10点満点（小数点1けた）で採点し、「売れるか」が5.0点以上なら「売れる可能性あり」とする。
 *
 * ・この採点（端末の中だけで計算し、外へは何も送らない）は、本文の形と設定資料から見積もる「目安」。
 *   筋の面白さそのものは読めないので、新人賞の下読みや編集者が見るといわれる点のうち、文章に表れるものを数える：
 *   冒頭の引き・会話と地の文の釣り合い・読みやすさ・感情や対立の起伏・話の終わりの引き・人物の立ち方（以上「面白さ」）、
 *   題材の珍しさ・世界の決まりと代償・定番の型の多さ・言葉の幅・語り方の工夫（以上「奇抜さ」）、
 *   面白さ・つかみ（冒頭と題名・あらすじ）・題材の需要・新しさの程よさ・人物・読みやすさ・分量（以上「売れるか」）。
 *   くわしい採点は、AI（Claude）が原稿を読んで理由つきで行う（js/ai.js の scoreNovel）。
 *
 * 参考にした資料（README にリンクあり）
 *   読みやすさ：森岡健二（1952）の目安（一文の平均が60字以上は難しく35字以下はやさしい、漢字が35%以上は難しく20%以下はやさしい）を、
 *     宮原（広島大学）・筑波大学の論文の引用で確かめた
 *   編集者・下読みの見る点：公募ガイド「新人賞の選考現場と編集者が見るポイント」「予選委員が語る新人賞のリアル」
 *     「予選を突破できるか」など（新しさ・設定の面白さ・人物が立っているか・展開、冒頭の誤字や読みにくさで読むのをやめられる、既視感は不利）
 *   人気作（WORKS。js/scoring-works.js）：本屋大賞・直木賞・芥川賞と、ミステリー・SF・ホラー・ファンタジー・児童文学の賞の受賞作、
 *     「このライトノベルがすごい！」の上位作、累計部数の大きいライトノベル・Web 発の作品。
 *     受賞歴・部数は、それぞれの出典（src）が発表した時点のもの。あらすじと「売れた理由」は、この採点のために自分の言葉でまとめた分析。
 *   読者の感想（要旨）と、映像化などの追加の事実（js/scoring-voices.js）：感想は、読書メーター・ブクログの感想ページを検索で読んで
 *     多かった声の傾向をまとめた要旨（引用ではない）。追加の事実は、1つずつ読んだページを出典に付けた。
 */
(function (NS) {
  'use strict';
  const T = NS.Text;

  // ───── 基準にした人気作（js/scoring-works.js。読み込まれていなければ空） ─────
  const WORKS = (NS.ScoringWorks && Array.isArray(NS.ScoringWorks.WORKS)) ? NS.ScoringWorks.WORKS : [];

  // ───── 売れた理由の内訳と、読者の感想（要旨） ─────
  // 各作品に reasons（売れた理由を、事実の種類ごとに分けたもの）と voices（読者の感想の要旨と、もとにした感想ページ）を付ける。
  // 追加の事実と感想は js/scoring-voices.js（読み込まれていなければ、facts を分けたものだけ）
  const SV = NS.ScoringVoices || {};
  const REASON_GROUPS = [
    { id: 'award', label: '受賞・ランキング' },
    { id: 'sales', label: '部数' },
    { id: 'origin', label: 'デビュー・書籍化' },
    { id: 'media', label: '映像化・舞台化など（確認できたもの）' },
    { id: 'other', label: 'そのほか' },
  ];
  /** 事実の1文の種類。origin（Web 発・デビュー）、sales（部数）、award（受賞・順位）、other の順に見る */
  function factKind(t) {
    if (/小説家になろう|カクヨム|Web ?小説|投稿から|連載から|デビュー/.test(t)) return 'origin';
    if (/\d[\d,，]*万?部(?!門)|初版/.test(t)) return 'sales';
    if (/賞|位|ランキング|ベスト|すごい|三冠|連覇|候補/.test(t)) return 'award';
    return 'other';
  }
  /**
   * facts（受賞歴・部数などをまとめた文）を、1つずつの事実に分ける。「。」と、賞・順位どうしをつなぐ「・」で分け、
   * かっこの中（「本格ミステリ・ベスト10」）や、名前の中（「アガサ・クリスティー賞」「総合・文庫・新作文庫の3部門」）の「・」では分けない
   */
  function splitFacts(facts) {
    const AW = /賞|位|ベスト|本屋/;
    const out = [];
    let parts = [''];
    let depth = 0;
    const flush = () => {
      let acc = parts[0];
      for (let i = 1; i < parts.length; i++) {
        if (AW.test(acc) && AW.test(parts[i])) { out.push(acc); acc = parts[i]; } else acc += '・' + parts[i];
      }
      out.push(acc);
      parts = [''];
    };
    for (const ch of String(facts || '')) {
      if ('「（〈『(['.includes(ch)) depth++;
      else if ('」）〉』)]'.includes(ch)) depth = Math.max(0, depth - 1);
      if (depth === 0 && ch === '。') flush();
      else if (depth === 0 && ch === '・') parts.push('');
      else parts[parts.length - 1] += ch;
    }
    flush();
    return out.map((t) => t.trim()).filter(Boolean).map((t) => ({ k: factKind(t), t }));
  }
  /**
   * 売れた理由の内訳：facts を分けたもの（出典は作品の src）と、追加の事実（1つずつ出典 s つき）を、種類ごとにまとめる。
   * 追加の事実の k：award・rank → 受賞・ランキング、sales → 部数、なし → 映像化・舞台化など
   */
  function reasonsOf(w, extra) {
    const items = splitFacts(w.facts).map((x) => ({ k: x.k, t: x.t, s: null }));
    (Array.isArray(extra) ? extra : []).forEach((x) => {
      if (!x || typeof x.t !== 'string' || !x.t) return;
      const k = x.k === 'award' || x.k === 'rank' ? 'award' : x.k === 'sales' ? 'sales' : 'media';
      items.push({ k, t: x.t, s: x.s && typeof x.s.u === 'string' && /^https:\/\//.test(x.s.u) ? { t: x.s.t, u: x.s.u } : null });
    });
    return REASON_GROUPS.map((g) => ({ id: g.id, label: g.label, items: items.filter((x) => x.k === g.id).map((x) => ({ t: x.t, s: x.s })) }))
      .filter((g) => g.items.length);
  }
  WORKS.forEach((w) => {
    const v = SV.VOICES && SV.VOICES[w.id];
    w.voices = v && typeof v === 'object' && Array.isArray(v.praise) && Array.isArray(v.critique) ? v : null;
    w.reasons = reasonsOf(w, SV.FACTS && SV.FACTS[w.id]);
  });

  // ───── 題材の見分け方 ─────
  // words：その題材にはっきり結びつく言葉（1回1点）、weak：ほかの話にも出やすい言葉（1回0.3点）
  // common：よく見る題材か（0〜1。高いほど「定番」）、demand：その題材の読者の多さの目安（0〜1。上の人気作の分布と、Web 小説の人気の題材から決めた）
  const TAGS = {
    isekai: { label: '異世界転生・転移', common: 0.95, demand: 0.9,
      words: ['異世界', '転生', '生まれ変わ', '前世', '召喚され', '転移', '元の世界', '死に戻'], weak: ['召喚', '神様'] },
    fantasy: { label: '剣と魔法のファンタジー', common: 0.85, demand: 0.85,
      words: ['魔法', '魔術', '魔力', '魔王', '勇者', '騎士', '聖女', '精霊', 'ドラゴン', 'エルフ', 'ギルド', '冒険者', '詠唱', '結界', 'ダンジョン', '迷宮', '魔物', '魔獣', '王都'], weak: ['剣', '王国', '竜', '城'] },
    game: { label: 'ゲーム・仮想現実', common: 0.7, demand: 0.75,
      words: ['ログイン', 'ログアウト', 'ステータス', 'レベルアップ', 'クエスト', 'NPC', 'プレイヤー', 'アバター', 'VR', '仮想現実', 'ゲームの中', '経験値', 'スキルツリー', 'ダンジョン攻略', 'ドロップ品', 'リスポーン', '運営'], weak: ['スキル', 'レベル', 'ゲーム', '装備', '攻略', '討伐'] },
    school: { label: '学園', common: 0.85, demand: 0.75,
      words: ['教室', '放課後', '生徒会', '部活', '担任', '文化祭', '体育祭', '校舎', '屋上', '転校', 'クラスメイト', '授業', '高校生', '中学生'], weak: ['先輩', '後輩', '学校', '先生', '高校', '中学'] },
    romance: { label: '恋愛', common: 0.85, demand: 0.85,
      words: ['恋', '初恋', '片思い', 'デート', 'キス', '頬が熱', '胸が高鳴', '付き合', '恋人', '愛して', '婚約', '心臓が跳ね', '見とれ', '見惚れ', 'ときめ', '美少女', 'ヒロイン', '二人きり', '相合傘', 'ドキッ', 'どきり'],
      weak: ['好き', '告白', '結婚', '照れ', '赤くな', '笑顔に'] },
    mystery: { label: 'ミステリー・謎解き', common: 0.65, demand: 0.85,
      words: ['犯人', '死体', '刑事', '探偵', '推理', '密室', 'アリバイ', '証拠', '容疑者', '殺人', '動機', 'トリック', '警察'], weak: ['事件', '謎'] },
    sf: { label: 'SF', common: 0.45, demand: 0.6,
      words: ['宇宙', '惑星', '人工知能', 'アンドロイド', 'ロボット', '量子', '光年', '宇宙船', '星系', 'ワープ', 'サイボーグ', 'クローン', 'タイムマシン', '未来人', '宇宙人', '超能力者'], weak: ['機械', '研究所'] },
    war: { label: '戦争・戦記', common: 0.4, demand: 0.55,
      words: ['戦場', '部隊', '兵士', '戦車', '司令', '作戦', '前線', '狙撃', '戦線', '小隊', '進軍', '軍人', '銃弾', 'スパイ', '諜報'], weak: ['軍', '兵', '戦争'] },
    horror: { label: 'ホラー・怪異', common: 0.45, demand: 0.6,
      words: ['幽霊', '怪異', '呪い', '祟り', '怨念', '心霊', '化け物', '亡霊', '悪霊', '怪談'], weak: ['霊', '不気味'] },
    work: { label: 'お仕事・専門の題材', common: 0.4, demand: 0.65,
      words: ['職人', '工房', '編集部', '調律', '薬師', '料理人', '医師', '看護師', '弁護士', '職場', '同僚', '上司', '依頼人', '店主', '辞書', '家政婦', '家事代行', '修理', '納期', '取引先', '出勤', '残業'], weak: ['仕事', '会社', '客', '道具'] },
    family: { label: '家族', common: 0.55, demand: 0.6,
      words: ['母さん', '父さん', 'お母さん', 'お父さん', '母親', '父親', '祖母', '祖父', '家族', '親子'], weak: ['姉', '兄', '妹', '弟', '娘', '息子'] },
    coming: { label: '青春・成長', common: 0.6, demand: 0.65,
      words: ['成長', '挑戦', '練習', '努力', '卒業', '青春', '悔しい', '目標', '一人前'], weak: ['夢', '仲間', '友達', '約束'] },
    daily: { label: '日常', common: 0.5, demand: 0.55,
      words: ['いつもの朝', '朝ごはん', '休日', '散歩', '買い物', '近所', '商店街', 'コンビニ', '日常'], weak: ['いつもの', '帰り道'] },
    court: { label: '宮廷・後宮', common: 0.5, demand: 0.8,
      words: ['後宮', '皇帝', '妃', '宦官', '女官', '宮廷', '王妃', '皇后', '侍女', '陛下', '殿下', '公爵', '令嬢', '舞踏会', '貴妃', '宮女', '側室', '太后', '皇太子', '東宮'], weak: ['王子', '王女', '王宮'] },
    wa: { label: '和風・あやかし', common: 0.45, demand: 0.7,
      words: ['あやかし', '式神', '陰陽', '神社', '巫女', '天狗', '帝都', '華族', '妖怪', '異能の家', '江戸', '長屋', '奉行所', '同心', '岡っ引き', '浪人', '旗本', '遊郭', '行灯', '囲炉裏', '大店', '女将', '町娘', '祠', '参道', '狐火', '祓い', '怨霊'], weak: ['鬼', '狐', '神様', '刀', '侍', '武士', '藩', '提灯', '障子', '羽織'] },
    history: { label: '歴史', common: 0.35, demand: 0.55,
      words: ['藩', '幕府', '侍', '武士', '戦国', '江戸', '城下', '大名', '奉行', '独ソ戦', '大戦'], weak: ['将軍', '殿'] },
    music: { label: '音楽・芸術', common: 0.3, demand: 0.55,
      words: ['ピアノ', '演奏', '楽譜', '旋律', 'コンクール', 'オーケストラ', 'バイオリン', 'ギター', 'バンド', '画家', 'キャンバス', '舞台', '役者', '水墨', 'ダンス', '吹奏楽'], weak: ['歌', '絵', '音楽'] },
    food: { label: '料理・食', common: 0.4, demand: 0.6,
      words: ['料理', '味噌汁', '台所', '包丁', '食卓', '献立', 'レシピ', '弁当', '煮込', '出汁', '厨房', '食堂', '定食', '居酒屋', '板前', '下ごしらえ', '味付け', '食材', '喫茶'], weak: ['美味し', 'おいし', '鍋', '菓子', '調理'] },
    ability: { label: '異能・能力バトル', common: 0.65, demand: 0.7,
      words: ['異能', '能力者', '超能力', '覚醒', '能力を', '発動', '異能力', '念動', '読心', '時を止め', '能力に目覚'], weak: ['能力', '力が', '超常'] },
    loop: { label: 'ループ・やり直し', common: 0.45, demand: 0.7,
      words: ['ループ', 'やり直し', '巻き戻', '死に戻', '同じ日を', '何度目', 'タイムリープ', '時間が戻', '何周目', '前の周', '同じ朝', '前回の記憶'], weak: ['繰り返'] },
    deathgame: { label: 'デスゲーム・頭脳戦', common: 0.5, demand: 0.7,
      words: ['デスゲーム', 'ゲームマスター', '脱落', '頭脳戦', '駆け引き', '特別試験', '退学', '脱出ゲーム', '命懸けの', '裏切り者', '参加者たち'], weak: ['生き残', '勝者', '敗者', 'ルール', 'ポイント', '投票'] },
    nation: { label: '国づくり・領地経営', common: 0.55, demand: 0.75,
      words: ['領地', '領主', '開拓', '村づくり', '国づくり', '建国', '内政', '交易', '領民', '年貢', '代官', '治水', '関所', '砦', '徴税'], weak: ['税', '街道', '村', '国王', '政'] },
    illness: { label: '病・余命', common: 0.45, demand: 0.65,
      words: ['余命', '病室', '入院', '手術', '発作', '治療', '余命宣告', '難病'], weak: ['病気', '病院'] },
    sports: { label: 'スポーツ・競技', common: 0.45, demand: 0.6,
      words: ['陸上部', '陸上競技', '駅伝', '野球', '甲子園', 'サッカー', 'バスケ', 'バレーボール', 'テニス', '試合', '大会', '監督', 'コーチ', '部員', 'ロードレース', '自転車競技', 'リレー', '短距離', '将棋', '対局', '棋士', '早押し', 'グラウンド', 'ユニフォーム', '練習試合', '予選', '決勝', '合宿', '部活動', '選手権'],
      weak: ['チーム', '記録', '勝負', 'ゴール', 'クイズ', 'レース'] },
    medical: { label: '医療', common: 0.45, demand: 0.65,
      words: ['医師', '医者', '看護師', '患者', '診察', '救急', 'カルテ', '病棟', '外科', '内科', '研修医', '手術室', '執刀', 'ホスピス', '診療', '処方', '投薬', '救命', '集中治療', '薬剤師', '病名'], weak: ['病院', '白衣', '看護', '入院', '検査'] },
    crime: { label: '犯罪・ノワール', common: 0.45, demand: 0.6,
      words: ['麻薬', '密売', '暴力団', 'ヤクザ', '組長', '抗争', '殺し屋', '売人', '詐欺', '横領', '借金', '闇金', '密輸', 'マフィア', 'カルテル', '強盗', '恐喝', '脅迫', '裏社会', '前科', '共犯', '証拠隠滅'], weak: ['組織', '取引', '大金', '刑務所'] },
    society: { label: '社会・いまの問題', common: 0.35, demand: 0.6,
      words: ['SNS', '炎上', 'ネットニュース', '世間', '差別', '貧困', '虐待', '格差', '推し', 'ファンダム', '配信者', 'カルト', '誘拐事件'], weak: ['ニュース', 'ネット', 'ファン'] },
  };
  // よく見る組み合わせ（この組み合わせだけでは「珍しい」とは数えない）
  const COMMON_PAIRS = ['isekai+fantasy', 'fantasy+romance', 'romance+school', 'ability+school', 'isekai+nation', 'court+romance',
    'fantasy+game', 'fantasy+school', 'mystery+school', 'family+romance', 'coming+school', 'isekai+game', 'isekai+romance', 'family+coming',
    'coming+romance', 'ability+fantasy', 'daily+school', 'daily+family'];

  // ───── 定番の型（よくある展開・言い回し）。多いほど既視感が出やすい（Web では探しやすさにもなる） ─────
  // min：何回出たら数えるか
  const TROPES = [
    { label: 'トラックにはねられて転生', re: /トラック[^。\n]{0,20}(?:轢|はね|撥ね)|(?:轢|はね|撥ね)[^。\n]{0,20}トラック/g, min: 1 },
    { label: '目が覚めると知らない場所', re: /知らない天井|見知らぬ天井|目が覚めると、?(?:そこは|見知らぬ|知らない)/g, min: 1 },
    { label: 'ステータス画面', re: /ステータス(?:オープン|画面|ウィンドウ|ボード)/g, min: 1 },
    { label: 'チート・最強・無双', re: /チート|無双|最強/g, min: 2 },
    { label: '追放・ざまぁ', re: /追放|ざまぁ|ざまあ/g, min: 2 },
    { label: '婚約破棄・悪役令嬢', re: /婚約破棄|悪役令嬢/g, min: 1 },
    { label: 'ハーレム', re: /ハーレム/g, min: 1 },
    { label: 'スローライフ', re: /スローライフ/g, min: 1 },
    { label: '鑑定スキル', re: /鑑定(?:スキル|眼|魔法)|を鑑定/g, min: 2 },
    { label: '勇者召喚・魔王討伐', re: /勇者召喚|魔王討伐|魔王を倒/g, min: 1 },
    { label: 'レベルアップ', re: /レベルアップ|レベルが上が/g, min: 2 },
    { label: '溺愛', re: /溺愛/g, min: 1 },
    { label: '記憶喪失', re: /記憶喪失|記憶を失/g, min: 1 },
  ];

  // 気持ち・対立・五感の言葉（起伏の目安）と、引きの言葉
  const EMOTION = ['涙', '泣', '笑', '怒', '叫', '震え', '震わ', '胸が', '痛', '怖', '恐', '嬉し', '悲し', '寂し', '悔し', '憎', '愛し', '驚', '息を呑', '鼓動', '心臓', '不安', '焦', '苛立', '安堵', '戸惑', '切な', '恥ずかし', '照れ', '緊張', '絶望', '希望', '後悔', '孤独', 'ほっと', 'ぞっと', '頬を赤', '頬が赤'];
  const CONFLICT = ['戦', '争', '敵', '殺', '死', '血', '傷', '斬', '撃', '襲', '逃げ', '追', '奪', '裏切', '罠', '危険', '爆', '壊', '炎', '銃', '殴', '脅', '嘘', '秘密', '罪', '対決', '勝負', '試合', '賭け', '期限', '間に合わ', '許さ', '守る', '失敗', '負け', '崩れ'];
  const SENSE = ['匂', '香', '音', '響', '光', '影', '冷た', '温か', '熱', '柔らか', '硬', 'ざらつ', '甘', '苦', '味', '風', '雨', '雪', '湿', '眩', '静寂', '囁', '肌', '指先', '汗', '軋', 'ぬくもり', 'まぶし', '暗', '闇', '輝'];
  const HOOK = ['死', '殺', '消え', '嘘', '秘密', '突然', '血', '叫', '最後', '事件', '謎', '奇妙', '不思議', '二度と', '誰も', 'なぜ', 'どうして', 'まさか', '運命', '呪', '罪', '犯人', '約束', '別れ', '失っ', '失う', '失わ', 'あの日', '知らなかった', '気づかなかった', '戻れ', '違和感', 'おかしい', 'いなくなっ', '忘れられない', '異変', '予感', 'ありえない', 'あり得ない', '本当の'];
  // 残りの時間や回数（「あと二日」「残り三回」）は、先を読ませる引きになる
  const COUNTDOWN = /(?:あと|残り)[一二三四五六七八九十百千0-9０-９]+(?:日|時間|分|秒|年|か月|ヶ月|カ月|週間|回|人)/g;
  const SIMILE = /ような|ように|みたいな|みたいに|まるで|かのよう|さながら/g;
  const COST = /代償|対価|引き換え|条件|制約|できない|代わりに|失う|寿命|一度しか|一日に|回まで|使えない|禁忌|反動/;

  // ───── 採点の決まり ─────
  // 短い文章は良さを確かめきれないので、この字数（原稿用紙50枚）に届くまで、良い点を割り引く
  const FULL_CHARS = 20000;
  // 「ふつう」とみなす項目の値。短い文章では、これより上の分を割り引く
  const PRIOR = 0.45;
  // 項目の平均を、この累乗で10点満点にする（平均6割で約4.9点、8割で約7.3点、9割で約8.6点。人気作の水準を8点台とするため、厳しめ）
  const CURVE = 1.4;

  // ───── 小さな道具 ─────
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const clamp01 = (v) => clamp(Number.isFinite(v) ? v : 0, 0, 1);
  const round1 = (v) => Math.round(clamp(v, 0, 10) * 10) / 10;
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // 線の上を区切りで結ぶ（x が a 以下で va、b 以上で vb、その間はまっすぐ）
  const ramp = (x, a, b, va, vb) => (x <= a ? va : x >= b ? vb : va + (vb - va) * ((x - a) / (b - a)));
  const visLen = (s) => s.replace(/[\s　]/g, '').length;
  const reCache = new Map();
  function wordsRe(words) {
    const key = words.join('\u0001');
    let re = reCache.get(key);
    if (!re) {
      re = new RegExp([...words].sort((a, b) => b.length - a.length).map(escRe).join('|'), 'g');
      reCache.set(key, re);
    }
    re.lastIndex = 0;
    return re;
  }
  /** 言葉のリストのうち、本文に出た回数と、出た言葉の種類の数 */
  function wordHits(text, words) {
    if (!text || !words || !words.length) return { n: 0, distinct: 0 };
    const re = wordsRe(words);
    const seen = new Set();
    let n = 0;
    let mm;
    while ((mm = re.exec(text))) { n++; seen.add(mm[0]); }
    return { n, distinct: seen.size };
  }
  const countWords = (text, words) => wordHits(text, words).n;
  function countRe(text, re) {
    re.lastIndex = 0;
    let n = 0;
    while (re.exec(text)) n++;
    return n;
  }
  /** 会話（「」『』の中）を除いた地の文 */
  function narrationOf(text, analysis) {
    const a = analysis || T.analyze(text);
    if (!a.dialogues.length) return text;
    let out = '';
    let pos = 0;
    a.dialogues.forEach((d) => { out += text.slice(pos, d.start); pos = Math.max(pos, d.end); });
    return out + text.slice(pos);
  }

  /** 採点する範囲の本文を集める（opts.chapterId があればその話だけ） */
  function collect(project, opts) {
    const chs = (project && Array.isArray(project.chapters) ? project.chapters : []).filter((c) => c && typeof c === 'object');
    const pick = opts && opts.chapterId ? chs.filter((c) => c.id === opts.chapterId) : chs;
    return pick.map((c) => {
      const raw = typeof c.body === 'string' ? c.body : '';
      return { id: c.id, title: String(c.title || ''), raw, plain: T.stripRuby(raw), narrator: c.narrator || '' };
    });
  }

  /** 語彙の豊かさ：単語に分けて、100語ずつの窓の中の「違う語の割合」の平均（MATTR）。Intl.Segmenter が無いときは2文字ずつで数える */
  function vocabRichness(text) {
    const sample = text.slice(0, 40000);
    let tokens = [];
    try {
      if (typeof Intl !== 'undefined' && Intl.Segmenter) {
        const seg = new Intl.Segmenter('ja', { granularity: 'word' });
        for (const s of seg.segment(sample)) { if (s.isWordLike) tokens.push(s.segment); if (tokens.length >= 8000) break; }
      }
    } catch (e) { tokens = []; }
    let unit = 'word';
    if (tokens.length < 150) {
      unit = 'bigram';
      tokens = [];
      const t = sample.replace(/[\s　、。「」『』（）！？!?…―]/g, '');
      for (let i = 0; i + 1 < t.length && tokens.length < 8000; i += 2) tokens.push(t.slice(i, i + 2));
    }
    const W = 100;
    if (tokens.length < W) return { value: null, unit, tokens: tokens.length };
    const counts = new Map();
    let distinct = 0;
    let sum = 0;
    let windows = 0;
    for (let i = 0; i < tokens.length; i++) {
      const add = tokens[i];
      const c = counts.get(add) || 0;
      if (!c) distinct++;
      counts.set(add, c + 1);
      if (i >= W) {
        const rem = tokens[i - W];
        const r = counts.get(rem) - 1;
        if (!r) { counts.delete(rem); distinct--; } else counts.set(rem, r);
      }
      if (i >= W - 1) { sum += distinct / W; windows++; }
    }
    return { value: sum / windows, unit, tokens: tokens.length };
  }

  const PRONOUN_RE = /(わたくし|あたし|わたし|ぼく|おれ|僕|俺|私|うち|儂|わし|拙者|吾輩|我輩|自分|おいら|あーし|小生|余)(?=は|が|の|を|に|も|と|へ|だ|って|、|。|」|！|？)/g;
  const NARR_PRONOUN_RE = /(わたくし|あたし|わたし|ぼく|おれ|僕|俺|私|うち)(?=は|が|の|を|に|も|と|へ|だけ|まで|って)/g;
  const ENDINGS = ['ですわ', 'ますわ', 'かしら', 'のじゃ', 'じゃ', 'でござる', 'ござる', 'ですの', 'なのだ', 'のだ', 'っす', 'っすよ', 'だべ', 'やん', 'やで', 'へん', 'っしょ', 'なのです', 'であります', 'だぜ', 'ぜ', 'ぞ', 'わよ', 'のよ', 'だわ', 'ですぅ', 'にゃ', 'だっちゃ', 'でち', 'じゃん', 'ねぇ', 'だよ', 'だね', 'よね', 'かな', 'だろ', 'だろう', 'なさい', 'ません', 'ます', 'です', 'でしょう'];
  const NAME_RE = /([一-龥々]{1,4}|[ァ-ヴー]{2,8})(?:さん|くん|君|ちゃん|様|さま|先輩|先生|殿)/g;
  const NAME_STOP = new Set(['皆', '神', '王', '姉', '兄', '母', '父', '奥', '客', '女王', '嬢', '叔母', '叔父', '伯母', '伯父', '爺', '婆', '坊', '旦那', '大将', '親父', '皆様', '仏', '奥様', '王子', '王女', '姫', '先', '彼', '彼女', 'お', '主', '殿', '上', '天', '人', '家', '店', '社長', '部長', '課長', '院長', '校長', '博士', '教授', '医者', '看護師', '刑事', '探偵', '兵隊', '騎士', 'お姉', 'お兄', 'お母', 'お父', 'お嬢', 'お客', 'お子', 'お隣', '勇者', '聖女', '魔王', '神様']);

  /** 本文と設定資料から、採点に使う値を測る */
  function measure(project, opts) {
    opts = opts || {};
    project = project || {};
    const chs = collect(project, opts);
    const plain = chs.map((c) => c.plain).join('\n\n');
    const raw = chs.map((c) => c.raw).join('\n\n');
    const chars = visLen(plain);
    const a = T.analyze(plain);
    const st = T.stats(plain);
    const m = { chars, chapters: chs.length, dialogueRatio: st.dialogueRatio, dialogues: a.dialogues.length };
    m.reliability = clamp01(Math.sqrt(chars / FULL_CHARS));

    // 文の長さ（地の文）と、読みやすさ
    const narr = a.sentences.filter((s) => s.kind === 'narration').map((s) => visLen(s.text)).filter((n) => n > 0);
    const mean = narr.length ? narr.reduce((x, y) => x + y, 0) / narr.length : 0;
    const sd = narr.length > 1 ? Math.sqrt(narr.reduce((x, y) => x + (y - mean) * (y - mean), 0) / (narr.length - 1)) : 0;
    m.avgSentence = mean;
    m.narrSentences = narr.length;
    m.sentenceCV = mean ? sd / mean : 0;
    m.longShare = narr.length ? narr.filter((n) => n > 80).length / narr.length : 0;
    m.shortShare = narr.length ? narr.filter((n) => n <= 10).length / narr.length : 0;
    const kanji = (plain.match(/[一-鿿㐀-䶿々]/g) || []).length;
    const letters = (plain.match(/[一-鿿㐀-䶿々ぁ-ゖァ-ヺーA-Za-zＡ-Ｚａ-ｚ0-9０-９]/g) || []).length;
    m.kanjiShare = letters ? kanji / letters : 0;
    const paras = a.paragraphs.map((p) => p.text).filter((t) => t.trim() && !/^[\s　]*[「『]/.test(t)).map(visLen);
    m.avgParagraph = paras.length ? paras.reduce((x, y) => x + y, 0) / paras.length : 0;
    // 同じ形の続きすぎ：会話を挟まず地の文だけが続く長さ（字）と、地の文を挟まず会話だけが続く段落の数。長いものだけを残す
    // （会話で始まる段落＝会話、「」『』を含まない段落＝地の文、地の文の中に会話がある段落は、どちらの続きも切る）
    m.narrRunLens = [];
    m.dlgRunLens = [];
    {
      let nRun = 0;
      let dRun = 0;
      const flushN = () => { if (nRun >= 1000) m.narrRunLens.push(nRun); nRun = 0; };
      const flushD = () => { if (dRun >= 8) m.dlgRunLens.push(dRun); dRun = 0; };
      a.paragraphs.forEach((pp) => {
        const tx = pp.text;
        if (!tx || !tx.trim()) return;
        if (/^[\s　]*[「『]/.test(tx)) { flushN(); dRun++; } else if (/[「『]/.test(tx)) { flushN(); flushD(); } else { flushD(); nRun += visLen(tx); }
      });
      flushN();
      flushD();
    }
    // 文末の変化：地の文の「。」で終わる文の、終わりの字（〜た。〜る。など）。いちばん多い字の割合と、3回以上続いた所の数
    {
      const ends = a.sentences.filter((s) => s.kind === 'narration' && /。$/.test(s.text)).map((s) => {
        const tx = s.text.replace(/[。！？!?\s　]+$/g, '');
        return tx[tx.length - 1] || '';
      }).filter(Boolean);
      const cnt = new Map();
      ends.forEach((k) => cnt.set(k, (cnt.get(k) || 0) + 1));
      const top = [...cnt.entries()].sort((x, y) => y[1] - x[1])[0];
      m.endSentences = ends.length;
      m.endTopKey = top ? top[0] : '';
      m.endTopShare = top && ends.length ? top[1] / ends.length : 0;
      let runs = 0;
      let run = 1;
      for (let i = 1; i <= ends.length; i++) {
        if (i < ends.length && ends[i] === ends[i - 1]) { run++; continue; }
        if (run >= 3) runs++;
        run = 1;
      }
      m.endRuns = runs;
    }

    // 表記の誤り（添削の「誤り」と「注意」）。長い作品は先頭の6万字まで
    m.proof = { errors: 0, warnings: 0, chars: 0, openErrors: 0, openWarnings: 0, checked: false, byRule: {} };
    if (opts.proofread !== false && NS.Proofread) {
      try {
        let budget = 60000;
        chs.forEach((c, i) => {
          if (budget <= 0 || !c.raw) return;
          const body = c.raw.slice(0, budget);
          budget -= body.length;
          const issues = NS.Proofread.proofread(body, {});
          m.proof.chars += visLen(T.stripRuby(body));
          issues.forEach((x) => {
            if (x.severity === 'error') m.proof.errors++;
            else if (x.severity === 'warning') m.proof.warnings++;
            if (x.ruleId) m.proof.byRule[x.ruleId] = (m.proof.byRule[x.ruleId] || 0) + 1;
            if (c === chs.find((y) => visLen(y.plain) > 0) && x.start < 2000) {
              if (x.severity === 'error') m.proof.openErrors++;
              else if (x.severity === 'warning') m.proof.openWarnings++;
            }
          });
        });
        m.proof.checked = true;
      } catch (e) { /* 添削が使えないときは数えない */ }
    }
    m.proof.per1000 = m.proof.chars ? ((m.proof.errors + 0.5 * m.proof.warnings) * 1000) / m.proof.chars : 0;

    // 人物（設定資料）
    const entries = Array.isArray(project.entries) ? project.entries.filter((e) => e && typeof e === 'object') : [];
    const people = entries.filter((e) => e.type === 'character');
    const peopleNames = [].concat(...people.map((e) => [e.name, ...(Array.isArray(e.aliases) ? e.aliases : [])]))
      .map((n) => String(n || '').trim()).filter((n) => n.length >= 2 || /[一-龥]/.test(n));

    // 冒頭（範囲の最初の話の、はじめの400字＝文庫本の1ページほど）
    const first = chs.find((c) => visLen(c.plain) > 0);
    const headAll = first ? first.plain.replace(/^[\s　]+/, '') : '';
    const head = headAll.slice(0, 400);
    const ha = T.analyze(head);
    const firstSentence = (ha.sentences[0] || { text: '' }).text;
    const headNarr = narrationOf(head, ha);
    NAME_RE.lastIndex = 0;
    m.opening = {
      dialogueStart: /^[「『]/.test(headAll),
      firstLen: visLen(firstSentence),
      firstHook: countWords(firstSentence, HOOK) > 0 || countRe(firstSentence, COUNTDOWN) > 0 || /[？！?!]|……|――/.test(firstSentence),
      hooks: countWords(head, HOOK) + countRe(head, COUNTDOWN),
      question: /[？?]/.test(headNarr) || /なぜ|どうして|誰が|何が|何者/.test(head),
      senses: countWords(head, SENSE),
      named: peopleNames.some((n) => head.includes(n)) || NAME_RE.test(head),
      cliche: /^.{0,60}(?:目が覚め|目を覚ま|目覚まし|ジリリ|アラームが)/.test(headAll.replace(/\n/g, '')) || /(?:俺|僕|私|わたし|あたし)の名前は/.test(headAll.slice(0, 200)),
      when: /朝|昼|夜|夕|明け方|真夜中|春|夏|秋|冬|時|分|昨日|今日|明日|翌|季節|午前|午後/.test(head),
      place: /室|家|校|庭|街|村|町|都|城|森|山|海|川|駅|店|宿|道|部屋|廊下|厨房|工房|神殿|塔|船|島/.test(head),
      desire: /たい[。、！」]|なりたい|ねばならない|なければ|目指|願い|誓|決めた|決意|探さ|取り戻/.test(head),
      errors: m.proof.openErrors,
      warnings: m.proof.openWarnings,
    };

    // 人物：設定資料・会話の一人称と語尾・呼び名
    const KEYS = ['role', 'firstPerson', 'speech', 'personality', 'goal', 'background', 'looks', 'age'];
    const filled = (e, k) => e.fields && String(e.fields[k] || '').trim();
    m.people = people.length;
    m.wellDefined = people.filter((e) => KEYS.filter((k) => filled(e, k)).length >= 4).length;
    const hero = people.find((e) => /主人公/.test(String((e.fields && e.fields.role) || '')));
    m.heroGoal = !!(hero && filled(hero, 'goal'));
    m.anyGoal = people.some((e) => filled(e, 'goal'));
    m.namesInText = people.filter((e) => [e.name, ...(Array.isArray(e.aliases) ? e.aliases : [])].filter((n) => n && String(n).length >= 1).some((n) => plain.split(String(n)).length - 1 >= 3)).length;
    const nameCount = new Map();
    let mm;
    NAME_RE.lastIndex = 0;
    while ((mm = NAME_RE.exec(plain))) { const n = mm[1]; if (!NAME_STOP.has(n)) nameCount.set(n, (nameCount.get(n) || 0) + 1); }
    m.honorificNames = [...nameCount.values()].filter((v) => v >= 2).length;
    let dlgText = '';
    a.dialogues.forEach((d) => { dlgText += plain.slice(d.innerStart, d.innerEnd) + '\n'; });
    const pron = new Map();
    PRONOUN_RE.lastIndex = 0;
    while ((mm = PRONOUN_RE.exec(dlgText))) pron.set(mm[1], (pron.get(mm[1]) || 0) + 1);
    m.voicePronouns = [...pron.entries()].filter(([, v]) => v >= 2).map(([k]) => k);
    const endCount = new Map();
    a.dialogues.forEach((d) => {
      const s = plain.slice(d.innerStart, d.innerEnd).replace(/[！？!?。…―〜ー\s　]+$/, '');
      const hit = ENDINGS.find((e) => s.endsWith(e));
      if (hit) endCount.set(hit, (endCount.get(hit) || 0) + 1);
    });
    // 語尾の種類（です・ます・だよ…）が多いほど、話し方の描き分けがある
    m.voiceEndings = [...endCount.entries()].filter(([, v]) => v >= 2).map(([k]) => k);
    m.desireEarly = /たい[。、！」]|なりたい|目指|願い|誓|決めた|決意/.test(plain.slice(0, 4000));

    // 人物どうしのつながり（設定資料の「関係」）
    m.relationPeople = people.filter((e) => Array.isArray(e.relations) && e.relations.length).length;

    // 冒頭に出てくる名前の数（設定資料に登録した名前＋「○○さん」などで呼ばれる名前。多すぎると1ページで覚えきれない）
    const headNames = new Set();
    entries.forEach((e) => {
      [e.name, ...(Array.isArray(e.aliases) ? e.aliases : [])].forEach((n) => {
        const t = String(n || '').trim();
        if (t.length >= 2 && head.includes(t)) headNames.add(t);
      });
    });
    NAME_RE.lastIndex = 0;
    let hn;
    while ((hn = NAME_RE.exec(head))) if (!NAME_STOP.has(hn[1])) headNames.add(hn[1]);
    m.openingNames = headNames.size;

    // 場面の切り替えの目印（空行だけの区切り・◇などの記号・「翌日」などの書き出し）
    const SCENE_MARK = /^[\s　]*(?:[◇◆＊※〇○●■□]{1,5}|[―ー－—]{2,}|\*(?:[\s　]*\*){1,4})[\s　]*$/;
    const TIMEJUMP = /^(?:翌日|翌朝|翌晩|翌月|翌年|その夜|その日の夜|その翌日|数日後|数週間後|数か月後|数ヶ月後|数年後|一週間後|一か月後|一年後|しばらくして|やがて|次の日|それから[一二三四五六七八九十0-9]+)/;
    let breaks = 0;
    chs.forEach((c) => {
      const lines = String(c.plain || '').split('\n');
      let blank = 0;
      lines.forEach((ln, i) => {
        const t = ln.replace(/[\s　]+$/, '');
        if (!t.replace(/[\s　]/g, '')) { blank++; return; }
        if (SCENE_MARK.test(t)) breaks++;
        else if (blank >= 1 && i > 1 && TIMEJUMP.test(t.replace(/^[\s　]+/, ''))) breaks++;
        blank = 0;
      });
    });
    m.sceneBreaks = breaks;
    m.sceneBreakPer10k = chars ? (breaks * 10000) / chars : 0;

    // 話ごとの長さのそろい（300字以上の話が3つ以上あるときだけ）
    const chLens = chs.map((c) => visLen(c.plain)).filter((n) => n >= 300);
    const chMean = chLens.length ? chLens.reduce((x, y) => x + y, 0) / chLens.length : 0;
    m.chapterCount = chLens.length;
    m.chapterSpread = chLens.length >= 3 && chMean
      ? Math.sqrt(chLens.reduce((x, y) => x + (y - chMean) * (y - chMean), 0) / chLens.length) / chMean : null;

    // 起伏：本文を区切って、気持ち・対立・五感の言葉の濃さを比べる
    const segLen = Math.max(800, Math.min(4000, Math.round(plain.length / 12)));
    const segs = [];
    for (let i = 0; i < plain.length; i += segLen) {
      const s = plain.slice(i, i + segLen);
      const n = visLen(s);
      if (n < segLen * 0.4 && segs.length) break;
      const hits = countWords(s, EMOTION) + countWords(s, CONFLICT) + 0.7 * countWords(s, SENSE);
      segs.push(n ? (hits * 1000) / n : 0);
    }
    m.intensity = segs;
    m.intensityMean = segs.length ? segs.reduce((x, y) => x + y, 0) / segs.length : 0;
    const peak = segs.length ? segs.indexOf(Math.max(...segs)) : -1;
    m.peakAt = segs.length > 2 ? peak / (segs.length - 1) : null;
    m.intensityRange = segs.length > 2 ? (Math.max(...segs) - Math.min(...segs)) / (m.intensityMean + 1) : null;
    // 気持ち・対立・五感の言葉を、それぞれ1000字あたりで（どれかに偏っていないかを見る）
    const per1000 = chars ? 1000 / chars : 0;
    m.emotionDensity = countWords(plain, EMOTION) * per1000;
    m.conflictDensity = countWords(plain, CONFLICT) * per1000;
    m.senseDensity = countWords(plain, SENSE) * per1000;

    // 話の終わりの引き（300字以上の話）
    m.chapterEnds = chs.filter((c) => visLen(c.plain) >= 300).map((c) => {
      const t = c.plain.replace(/[\s　]+$/, '');
      const tail = t.slice(-140);
      const sents = T.analyze(tail).sentences;
      const last = sents.length ? sents[sents.length - 1].text.trim() : tail;
      if (/[？?]|……|――/.test(tail.slice(-60)) || countWords(tail, HOOK) > 0 || countRe(tail, COUNTDOWN) > 0) return 1;
      if (/(?:知った|気づいた|気付いた|わかった|分かった|思い知った|悟った)。?$/.test(last)) return 0.8;
      if (/[」』]$/.test(t)) return 0.5;
      if (visLen(last) <= 15) return 0.45;
      return 0.2;
    });


    // ───── ここから、細かい項目を増やすために測るもの（くわしくは README の「採点のしかた」） ─────
    // 段落：いちばん長い地の文の段落・空行の割合・字下げ（原稿用紙の使い方）
    m.paraMax = paras.length ? Math.max(...paras) : 0;
    {
      const lines = plain.split('\n');
      const blank = lines.filter((l) => !l.replace(/[\s　]/g, '')).length;
      m.blankShare = lines.length ? blank / lines.length : 0;
      const body = a.paragraphs.map((p) => p.text).filter((t) => t.trim() && !/^[\s　]*[「『（(]/.test(t));
      m.indentShare = body.length ? body.filter((t) => /^　/.test(t)).length / body.length : 0;
      m.indentParas = body.length;
    }
    // 冒頭（はじめの400字）の中で、いちばん長い地の文の段落（説明の固まりから入ると、読み飛ばされやすい）
    {
      const hp = head.split('\n').filter((t) => t.trim() && !/^[\s　]*[「『]/.test(t)).map(visLen);
      m.headParaMax = hp.length ? Math.max(...hp) : 0;
    }
    // 読点：地の文1文あたりの読点の数と、読点のない長い文（「くぎり符号の使ひ方」＝テンは文の切れ目にうつ）
    {
      const ns = a.sentences.filter((s) => s.kind === 'narration');
      const commas = ns.reduce((x, s) => x + (s.text.match(/、/g) || []).length, 0);
      m.commaPerSentence = ns.length ? commas / ns.length : 0;
      m.longSentences = ns.filter((s) => visLen(s.text) >= 45).length;
      m.noCommaLong = ns.filter((s) => visLen(s.text) >= 45 && !/、/.test(s.text)).length;
    }
    // カタカナ語の割合（かな・漢字・カタカナの中で、2文字以上のカタカナ語が占める分）
    {
      const kata = (plain.match(/[ァ-ヺ][ァ-ヺー]+/g) || []).join('').length;
      const kletters = (plain.match(/[一-鿿㐀-䶿々ぁ-ゖァ-ヺー]/g) || []).length;
      m.kataShare = kletters ? kata / kletters : 0;
    }
    // 記号の形：三点リーダー「…」とダッシュ「―」を2つずつにそろえているか（添削の決まりと同じ数え方）
    {
      m.markAll = (plain.match(/…+|―+/g) || []).length;
      m.markOdd = (plain.match(/…+|―+/g) || []).filter((s) => s.length % 2 === 1).length;
    }
    // 五感の種類（音・匂い・光や色・手ざわり・味のうち、いくつ書いたか）
    {
      const KIND = [
        ['音', /音|声|響|鳴|きし|軋|静寂|ざわめ|足音|鼓動/],
        ['匂い', /匂い|におい|香り|薫|臭|かおり/],
        ['光・色', /光|影|輝|まぶし|眩し|薄暗|赤い|青い|白い|黒い|金色|茜/],
        ['手ざわり', /冷た|温か|あたたか|熱|痛|ざらつ|すべすべ|硬い|柔らか|やわらか|湿/],
        ['味', /味|甘|苦|辛|酸|しょっぱ|旨|香ばし/],
      ];
      m.senseKinds = KIND.filter(([, re]) => re.test(plain)).map(([k]) => k);
    }
    // しぐさ・体の動きの言葉（1000字あたり）
    m.bodyDensity = countRe(plain, /(?:手|指|腕|肩|胸|背|足|膝|首|目|瞳|眉|唇|頬|息|髪)を[^。]{0,8}(?:た|る|だ)|(?:うなず|頷|振り向|見上げ|見下ろ|立ち上が|腰を|息を[のつ]|ため息|微笑|笑っ|眉を|肩を)/g) * (chars ? 1000 / chars : 0);
    // 起伏の谷（いちばん薄い所が、平均のどのくらいか。静かな場面があるか）
    m.valley = m.intensity.length > 2 && m.intensityMean ? Math.min(...m.intensity) / m.intensityMean : null;
    // 話の終わり方の内訳（m.chapterEnds の点ごとの割合）
    {
      const e = m.chapterEnds;
      const share = (v) => (e.length ? e.filter((x) => x === v).length / e.length : 0);
      m.endKinds = { cliff: share(1), aha: share(0.8), line: share(0.5), short: share(0.45), flat: share(0.2), n: e.length };
    }
    // 人物：見た目を書いた人数と、本文で台詞のそばに名前が出る人数
    {
      const fld = (e, k) => String((e.fields && e.fields[k]) || '').trim();
      m.looksFilled = people.filter((e) => fld(e, 'looks')).length;
      m.roleFilled = people.filter((e) => fld(e, 'role') || fld(e, 'age')).length;
      const near = (n) => {
        const w = String(n || '').trim();
        if (w.length < 2) return false;
        let from = 0;
        for (let i = 0; i < 40; i++) {
          const at = plain.indexOf(w, from);
          if (at < 0) return false;
          if (/[「『]/.test(plain.slice(Math.max(0, at - 30), at + 30))) return true;
          from = at + 1;
        }
        return false;
      };
      m.voiceLines = people.filter((e) => near(e.name) || (Array.isArray(e.aliases) && e.aliases.some(near))).length;
    }

    // 題材：言葉の濃さ（1万字あたり。短い文章が大げさにならないよう、3,000字未満は3,000字として数える）
    const per10k = 10000 / Math.max(chars, 3000);
    const tagHits = {};
    Object.keys(TAGS).forEach((k) => {
      const tg = TAGS[k];
      const s1 = wordHits(plain, tg.words);
      const s2 = wordHits(plain, tg.weak || []);
      const n = s1.n + 0.3 * s2.n;
      // 1つの言葉ばかりの時は、その題材とは言い切れない（2種類以上の言葉が出て、はじめて数える）
      tagHits[k] = n * per10k * (s1.distinct + (s2.distinct ? 0.5 : 0) >= 2 ? 1 : 0.35);
    });
    // 題名とあらすじは、作者が選んだ「看板」なので、題材の手がかりとして強めに数える
    const title0 = String(project.title || '');
    const syn0 = String(project.synopsis || '');
    Object.keys(TAGS).forEach((k) => {
      const tg = TAGS[k];
      tagHits[k] += Math.min(12, 8 * wordHits(title0, tg.words).distinct + 4 * wordHits(syn0, tg.words).distinct);
    });
    // 設定資料からの手がかり（舞台・出自）
    const setting = (project.rules && project.rules.setting) || {};
    const origins = people.map((e) => String((e.fields && e.fields.origin) || ''));
    if (origins.some((o) => o === 'reborn' || o === 'transfer' || o === 'reverse')) tagHits.isekai += 12;
    if (setting.kind === 'isekai') tagHits.fantasy += 6;
    if (setting.kind === 'planet' || setting.kind === 'space') tagHits.sf += 10;
    if (setting.kind === 'japan-past') tagHits.history += 6;
    const strength = {};
    Object.keys(tagHits).forEach((k) => { strength[k] = clamp01(ramp(tagHits[k], 4, 30, 0, 1)); });
    m.tags = Object.keys(strength).filter((k) => strength[k] >= 0.25).sort((x, y) => strength[y] - strength[x]).slice(0, 5)
      .map((k) => ({ id: k, label: TAGS[k].label, strength: strength[k] }));
    m.tagStrength = strength;

    // 定番の型
    m.tropes = TROPES.filter((tp) => countRe(plain, tp.re) >= tp.min).map((tp) => tp.label);
    if (m.opening.cliche) m.tropes.push('目覚めや自己紹介から始まる冒頭');

    // 世界の作り込み
    const lore = entries.filter((e) => ['term', 'org', 'creature', 'place'].includes(e.type));
    m.loreEntries = lore.length;
    const rulesText = [String((project.rules && project.rules.world) || '')]
      .concat(entries.filter((e) => e.type === 'term').map((e) => String((e.fields && e.fields.rule) || '') + ' ' + String((e.fields && e.fields.desc) || '')));
    m.costRules = rulesText.filter((t) => COST.test(t)).length;
    const rubies = new Set();
    T.tokenizeRuby(raw).forEach((tk) => { if (tk.type === 'ruby' && tk.base && tk.reading) rubies.add(tk.base + '《' + tk.reading); });
    m.rubyDistinct = rubies.size;
    const rr = project.rules || {};
    m.worldFilled = [
      rr.currency && Array.isArray(rr.currency.units) && rr.currency.units.length,
      rr.calendar && Array.isArray(rr.calendar.months) && rr.calendar.months.filter(Boolean).length,
      rr.units && Array.isArray(rr.units.list) && rr.units.list.length,
      setting.kind && setting.kind !== 'japan',
      rr.bible && typeof rr.bible === 'object' && Object.values(rr.bible).some((v) => String(v || '').trim()),
    ].filter(Boolean).length;


    // ───── 奇抜さ・売りやすさの、細かい項目のために測るもの ─────
    // 設定資料：種類の広さ・説明の濃さ・本文にも出てくる名前
    {
      const kinds = ['term', 'org', 'creature', 'place'].filter((t) => entries.some((e) => e.type === t));
      m.loreKinds = kinds.length;
      const txt = (e) => String((e.fields && (e.fields.desc || e.fields.rule)) || '') + ' ' + String(e.note || '');
      m.loreDesc = lore.filter((e) => visLen(txt(e)) >= 40).length;
      const named = lore.map((e) => String(e.name || '').trim()).filter((w) => w.length >= 2);
      m.loreNamed = named.length;
      m.loreInText = named.filter((w) => plain.indexOf(w) >= 0).length;
      // 題名やあらすじに、その作品だけの言葉（設定資料の名前）が入っているか
      const head2 = String(project.title || '') + ' ' + String(project.synopsis || '');
      m.titleOwn = named.some((w) => head2.indexOf(w) >= 0);
    }
    // 題名が、よくある形（「〜したら〜だった」「〜ですが、何か」など）かどうか
    {
      const syn = String(project.synopsis || '').replace(/^[\s　]+/, '');
      const line = (syn.split(/\n|(?<=。)/)[0] || '').trim();
      m.synFirst = visLen(line);
    }
    m.titleShape = /(?:し|れ|だっ|っ)たら|た件|のようです|ですが、|ですが？|らしいです|みたいです|なりました|はじめました|始めました|することにした|したのに|ですけど|だったので/.test(String(project.title || ''));
    // 定番の肩書き（人物の設定や、はじめの400字に出てくるもの）
    {
      const roles = people.map((e) => String((e.fields && (e.fields.role || e.fields.job || e.fields.gift)) || '')).join(' ');
      const COMMON_ROLE = /勇者|聖女|悪役令嬢|公爵令嬢|冒険者|魔王|賢者|剣聖|神官|ギルド|チート|最強|追放|転生|転移|スキル|ステータス|レベル/;
      m.heroCommon = COMMON_ROLE.test(roles) || COMMON_ROLE.test(head);
    }
    // 擬音・擬態語（同じかなのくり返し。ざわざわ・どきどき など）
    m.onoma = countRe(plain, /([ぁ-んァ-ヴ]{2})\1/g) * (chars ? 1000 / chars : 0);
    // 先の予告（伏線らしい書き方）
    m.foreshadow = countRe(plain, /このとき.{0,6}(?:知らな|気づかな|気付かな)|あとで.{0,4}分かる|後に.{0,4}知る|思いもしな|とは、?まだ|予感|虫の知らせ|伏線/g);
    // 始まりと終わりの呼応（最初の一文と最後の一文に、同じ言葉があるか）
    {
      const ss = a.sentences.map((x) => x.text).filter((t) => visLen(t) >= 8);
      m.ring = false;
      if (ss.length >= 4) {
        const words = (t) => (t.match(/[一-鿿㐀-䶿々]{2,}|[ァ-ヺ]{3,}/g) || []);
        const first = new Set(words(ss[0]));
        m.ring = words(ss[ss.length - 1]).some((w) => first.has(w));
      }
    }
    // 話の題名と、1話あたりの長さ
    {
      const named = chs.filter((c) => String(c.title || '').trim() && !/^第?\d+[話章]?$/.test(String(c.title).trim()));
      m.chapterTitled = chs.length ? named.length / chs.length : 0;
      m.chapterMean = m.chapterCount ? Math.round(chars / Math.max(1, chs.filter((c) => visLen(c.plain) >= 300).length)) : 0;
    }

    // 言葉の幅・たとえ
    const vr = vocabRichness(plain);
    m.vocab = vr.value;
    m.vocabUnit = vr.unit;
    m.simile = chars ? (countRe(plain, SIMILE) * 1000) / chars : 0;

    // 語り方：章ごとの語り手（地の文の一人称）・時間の行き来・手紙や日記の形
    const narrators = new Set();
    chs.forEach((c) => {
      const nt = narrationOf(c.plain);
      const cnt = new Map();
      NARR_PRONOUN_RE.lastIndex = 0;
      let x;
      while ((x = NARR_PRONOUN_RE.exec(nt))) { const k = x[1].replace('ぼく', '僕').replace('おれ', '俺').replace('わたし', '私'); cnt.set(k, (cnt.get(k) || 0) + 1); }
      const best = [...cnt.entries()].sort((p, q) => q[1] - p[1])[0];
      const len = visLen(nt);
      if (best && len && best[1] >= Math.max(3, len / 1500)) narrators.add(best[0]);
      else if (len > 1500) narrators.add('三人称');
    });
    const chNarr = new Set(chs.map((c) => c.narrator).filter(Boolean));
    m.narrators = Math.max(narrators.size, chNarr.size);
    m.multiNarrator = narrators.size >= 2 || chNarr.size >= 2;
    m.timeShifts = countRe(plain, /年前|年後|数年後|翌年|あの頃|回想|十年|二十年|過去の/g);
    m.unusualForm = /拝啓|敬具|前略|草々/.test(plain) || countRe(plain, /^[\s　]*\d{1,2}月\d{1,2}日|^[\s　]*[一二三四五六七八九十]{1,3}月[一二三四五六七八九十]{1,3}日。/gm) >= 3 || /^[\s　]*あなたは/m.test(narrationOf(plain.slice(0, 3000)));

    // 作品の顔：題名・あらすじ
    const title = String(project.title || '').trim();
    m.title = title;
    m.titleDefault = !title || /^無題/.test(title);
    const titleHints = [].concat(...Object.keys(TAGS).map((k) => TAGS[k].words), peopleNames, lore.map((e) => String(e.name || '')).filter((n) => n.length >= 2));
    m.titleTells = !m.titleDefault && titleHints.some((w) => w && title.includes(w));
    // 題名に入っている「定番語」（よくある言葉だけで作られていないかを見る）
    const TITLE_COMMON = ['転生', '転移', '最強', 'チート', '無双', '悪役令嬢', '婚約破棄', '追放', 'ざまぁ', 'スキル', 'スローライフ',
      '勇者', '魔王', '聖女', 'ハーレム', '異世界', 'ダンジョン', 'レベル', '無能', '底辺', '最弱', '成り上がり', '辺境'];
    m.titleCommon = m.titleDefault ? [] : TITLE_COMMON.filter((w) => title.includes(w));
    m.synopsis = visLen(String(project.synopsis || ''));
    m.goalTotal = project.goal && Number(project.goal.total) > 0 ? Number(project.goal.total) : 100000;
    m.whole = !opts.chapterId;

    // 作品の傾向（ライトノベル・Web 寄りか、一般文芸寄りか）
    let lt = 0;
    if (m.dialogueRatio > 0.35) lt++;
    if (m.avgParagraph && m.avgParagraph < 70) lt++;
    if (m.tags.some((t) => ['isekai', 'game', 'ability', 'fantasy', 'deathgame'].includes(t.id) && t.strength >= 0.4)) lt++;
    if (title.length >= 15) lt++;
    if (narrators.has('俺')) lt += 0.5;
    m.kind = lt >= 2 ? 'light' : 'general';
    return m;
  }

  // ───── 採点 ─────
  const KIND_LABEL = { light: 'ライトノベル・Web 小説寄り', general: '一般文芸寄り' };
  const pct = (v) => Math.round(v * 100) + '%';

  /**
   * 細かい項目。w：配点（項目の中の割合。0〜1）、v：できている割合（0〜1）、detail：数えた中身、tip：その所の直し方。
   * neg：減点の項目（w×v を引く）。alt：足さずに、項目の値と「高いほう」をくらべる別の数え方
   */
  function sub(key, label, w, v, detail, tip, flags) {
    return Object.assign({ key, label, w, v: clamp01(v), detail: detail || '', tip: tip || '' }, flags || {});
  }
  /** はじめの点（base）に、細かい項目の点を足し引きして、項目の値（0〜1）にする */
  function fromSubs(base, subs) {
    return clamp01(subs.reduce((x, s) => (s.alt ? x : x + (s.neg ? -1 : 1) * s.w * s.v), base));
  }

  /** 採点の項目。sure：短い文章でも割り引かない項目（冒頭・読みやすさなど、短くても確かめられるもの）。more：{ subs, base, note } */
  function part(key, label, weight, value, detail, tip, ref, sure, more) {
    const mo = more || {};
    return {
      key, label, weight, value: clamp01(value), raw: clamp01(value), detail, tip, ref: ref || null, sure: !!sure, shrunk: false,
      subs: Array.isArray(mo.subs) ? mo.subs : [], base: Number.isFinite(mo.base) ? mo.base : 0, note: mo.note || '',
    };
  }

  /** 短い文章では、「ふつう」より上の分を割り引く */
  function discount(parts, r) {
    parts.forEach((p) => {
      if (p.sure || p.raw <= PRIOR) return;
      p.value = PRIOR + (p.raw - PRIOR) * r;
      p.shrunk = p.raw - p.value >= 0.03;
    });
    return parts;
  }

  /** 項目の重みつき平均を、厳しめの曲線で10点満点に */
  function total(parts) {
    const w = parts.reduce((x, p) => x + p.weight, 0);
    const avg = parts.reduce((x, p) => x + p.weight * p.value, 0) / (w || 1);
    return round1(10 * Math.pow(clamp01(avg), CURVE));
  }

  function scoreFun(m) {
    const o = m.opening;
    const light = m.kind === 'light';

    // 冒頭の引き（はじめの400字）：はじめの点20%に、5つの良い所を足し、2つの悪い所を引く
    const opSubs = [
      sub('first', '最初の一文', 0.18, (o.firstLen && o.firstLen <= 30 ? 0.25 : 0) + (o.firstHook ? 0.75 : 0),
        o.firstLen ? `${o.firstLen}字（30字以内が目安）${o.firstHook ? '・引きあり' : '・引きの言葉なし'}` : '本文がありません',
        '最初の一文は短めに（30字以内が目安）。事件・謎・違和感・強い感情のどれかを入れて、次の文を読ませましょう。'),
      sub('head', 'はじめの400字の引き', 0.26, [0, 0.5, 0.833, 1][Math.min(3, o.hooks)],
        `引きの言葉（死・秘密・突然・あと二日 など）${o.hooks}個（3個で満点）`,
        '文庫本の1ページ（400字）ほどの中に、事件・秘密・残り時間など「先が気になる」言葉を2〜3個置きましょう。'),
      sub('question', '謎・問いかけ', 0.08, o.question ? 1 : 0, o.question ? 'あり' : 'なし',
        '冒頭に「なぜ？」「誰が？」と思わせる謎や問いかけを一つ置きましょう。'),
      sub('senses', '五感の描写', 0.08, o.senses >= 2 ? 1 : o.senses ? 0.5 : 0, `音・匂い・光・手ざわりなどの言葉 ${o.senses}個（2個で満点）`,
        '冒頭に音・匂い・光・手ざわりなどを一つ二つ入れると、場面がすぐ立ち上がります。'),
      sub('when', 'いつ・どこの話か', 0.06, (o.when ? 0.5 : 0) + (o.place ? 0.5 : 0),
        [o.when ? '時を表す言葉あり' : '', o.place ? '場所を表す言葉あり' : ''].filter(Boolean).join('・') || 'なし',
        '冒頭にいつ（朝・夜・季節）と、どこ（部屋・学校・王都）が分かる言葉を一つずつ置くと、場面がすぐ見えます。'),
      sub('desire', '主人公の望み', 0.04, o.desire ? 1 : 0, o.desire ? 'あり（〜したい・決めた など）' : 'なし',
        '冒頭に「〜したい」「〜しなければ」を一つ入れると、読む人が主人公と同じ方を向いて読み進められます。'),
      sub('headpara', '冒頭の説明の固まり', 0.15, m.headParaMax > 200 ? 1 : m.headParaMax > 120 ? 0.5 : 0,
        `冒頭でいちばん長い地の文の段落 ${m.headParaMax}字（120字までが目安）`,
        '冒頭に長い説明の固まりを置くと、読み飛ばされやすくなります。説明は、場面や会話の中に少しずつ混ぜましょう。', { neg: true }),
      sub('people', '人物・会話の登場', 0.1, (o.dialogueStart ? 0.5 : 0) + (o.named ? 0.5 : 0),
        [o.dialogueStart ? '会話で始まる' : '', o.named ? '名前のある人物が出る' : ''].filter(Boolean).join('・') || 'なし',
        '冒頭で名前のある人物を出すか、会話を入れて、誰の話なのかを早めに見せましょう。'),
      sub('cliche', 'よく見る書き出し', 0.2, o.cliche ? 1 : 0, o.cliche ? '目覚め・自己紹介から始まる' : 'なし',
        '目覚めや自己紹介から始める冒頭は、新人賞の下読みでよく見る形です。事件の途中から始めるなど、入り方を変えてみましょう。', { neg: true }),
      sub('crowd', '冒頭の名前の多さ', 0.15, m.openingNames >= 5 ? 1 : m.openingNames === 4 ? 0.5 : 0,
        `はじめの400字に出てくる名前 ${m.openingNames}人（3人までが目安）`,
        'はじめの1ページに名前がたくさん出ると、読む人は覚えきれません。顔を出すのは2〜3人までにして、残りはあとの場面で出しましょう。', { neg: true }),
      sub('errors', '冒頭の誤り・注意', 0.4, Math.min(0.4, o.errors * 0.12 + o.warnings * 0.05) / 0.4,
        `誤り ${o.errors}件・注意 ${o.warnings}件（はじめの2,000字）`,
        '冒頭の誤字や読みにくさで、読むのをやめられることがあります。「添削」で冒頭を直しましょう。', { neg: true }),
    ];
    const op = fromSubs(0.2, opSubs);
    const opDetail = [`最初の一文 ${o.firstLen}字${o.firstHook ? '（引きあり）' : ''}`, `はじめの400字の引きの言葉 ${o.hooks}個`, o.question ? '謎・問いかけあり' : '', o.senses >= 2 ? '五感の描写あり' : '',
      o.cliche ? '目覚め・自己紹介から始まる' : '', o.errors + o.warnings ? `冒頭の誤り・注意 ${o.errors + o.warnings}件` : ''].filter(Boolean).join('・');

    // 会話と地の文の釣り合い：会話の割合に、段落の長さと「同じ形の続きすぎ」の減点
    const lo = light ? 0.3 : 0.15;
    const hi = light ? 0.55 : 0.4;
    const ratioV = m.dialogueRatio < lo ? ramp(m.dialogueRatio, lo - 0.25, lo, 0.2, 1) : m.dialogueRatio > hi ? ramp(m.dialogueRatio, hi, hi + 0.3, 1, 0.3) : 1;
    const paraLimit = light ? 120 : 200;
    const narrLimit = light ? 1500 : 3000;
    const dlgLimit = light ? 20 : 12;
    const longN = m.narrRunLens.filter((n) => n > narrLimit).length;
    const longD = m.dlgRunLens.filter((n) => n > dlgLimit).length;
    const runsPer10k = ((longN + longD) * 10000) / Math.max(m.chars, 10000);
    const tempoSubs = [
      sub('ratio', '会話の割合', 0.8, ratioV, `会話 ${pct(m.dialogueRatio)}（${light ? 'ライトノベル' : '一般文芸'}の目安 ${pct(lo)}〜${pct(hi)}）`,
        m.dialogueRatio < lo ? '会話が少なめです。説明の一部を台詞に置きかえたり、人物どうしのやりとりを増やしたりしましょう。' : '会話が多めです。地の文で、場面・表情・気持ちを書き足しましょう。'),
      sub('para', '地の文の段落の長さ', 0.2, ramp(m.avgParagraph, paraLimit, paraLimit * 1.6, 0, 1),
        `地の文の段落 平均${Math.round(m.avgParagraph)}字（${paraLimit}字を超えると減点）`,
        '地の文の段落を短めに区切ると、ページが詰まって見えず、テンポよく読めます。', { neg: true }),
      sub('scene', '場面の切り替えの目印', 0.1,
        m.chars < 2000 ? PRIOR : clamp01(m.sceneBreakPer10k / 1.5),
        m.chars < 2000 ? '本文が短いので数えていません' : `場面の変わり目の印（空行＋記号や「翌日」など）${m.sceneBreaks}か所（1万字に1〜2か所が目安）`,
        '場面や日が変わる所で、空行や「◇」を入れたり、「翌日」から書き始めたりすると、読む人が迷いません。'),
      sub('narrrun', '地の文が続きすぎる所', 0.1, ramp((longN * 10000) / Math.max(m.chars, 10000), 0.3, 2, 0, 1),
        `会話を挟まず地の文が${narrLimit.toLocaleString()}字を超えて続く所 ${longN}か所`,
        '地の文だけが長く続く所には、会話や人物の動きを挟みましょう。', { neg: true }),
      sub('dlgrun', '会話が続きすぎる所', 0.05, ramp((longD * 10000) / Math.max(m.chars, 10000), 0.3, 2, 0, 1),
        `地の文を挟まず会話が${dlgLimit}段落を超えて続く所 ${longD}か所`,
        '会話だけが続く所には、しぐさや表情の地の文を一行挟むと、だれの台詞か分かりやすくなります。', { neg: true }),
      sub('paramax', 'いちばん長い段落', 0.1, m.paraMax > paraLimit * 3 ? 1 : m.paraMax > paraLimit * 2 ? 0.5 : 0,
        `いちばん長い地の文の段落 ${m.paraMax}字（${paraLimit * 2}字を超えると減点）`,
        'とくに長い段落は、話の切れ目で二つに分けましょう。スマートフォンでは、段落が長いほど読みにくくなります。', { neg: true }),
      sub('blank', '空行の使い方', 0.1,
        m.chars < 2000 ? PRIOR : m.blankShare >= 0.45 ? 0 : m.blankShare >= 0.3 ? 0.5 : 1,
        m.chars < 2000 ? '本文が短いので数えていません' : `空行 ${pct(m.blankShare)}（行のうち。30%を超えると減点）`,
        '空行は場面の切り替えに使い、一行ごとに空けるのは避けましょう（投稿サイトの体裁に合わせたいときは、書き出しで整えられます）。'),
    ];
    const tempo = fromSubs(0, tempoSubs);
    const tempoDetail = `会話 ${pct(m.dialogueRatio)}（${light ? 'ライトノベル' : '一般文芸'}の目安 ${pct(lo)}〜${pct(hi)}）・地の文の段落 平均${Math.round(m.avgParagraph)}字`;

    // 読みやすさ・表記
    const sl = m.avgSentence;
    const sScore = sl <= 0 ? 0.5 : sl < 12 ? 0.6 : sl <= 40 ? 1 : sl <= 60 ? ramp(sl, 40, 60, 1, 0.4) : 0.2;
    const k = m.kanjiShare;
    const kScore = k < 0.15 ? 0.6 : k <= 0.35 ? 1 : k <= 0.45 ? ramp(k, 0.35, 0.45, 1, 0.3) : 0.2;
    const corr = m.proof.checked ? ramp(m.proof.per1000, 0.3, 3, 1, 0.2) : 0.7;
    const cv = m.sentenceCV;
    const fewSent = m.narrSentences < 10;
    const rhythm = fewSent ? 0.7 : cv < 0.4 ? ramp(cv, 0.2, 0.4, 0.3, 1) : cv <= 1 ? 1 : ramp(cv, 1, 1.6, 1, 0.6);
    const readSubs = [
      sub('sentence', '一文の長さ', 0.24, sScore, `地の文の一文の平均 ${Math.round(sl)}字（35字前後が目安。60字を超えると読みにくい）`,
        sl > 40 ? '長い文は二つに分けましょう。一文の平均は35字前後が目安です（森岡 1952）。' : '短い文ばかりが続くと、幼く見えることがあります。ときどき文をつないで、長さに変化をつけましょう。'),
      sub('kanji', '漢字の割合', 0.16, kScore, `漢字 ${pct(k)}（20〜35%が目安）`,
        k > 0.35 ? '漢字を開く（ひらがなにする）所を増やしましょう（「事」→「こと」、「出来る」→「できる」など）。漢字は20〜35%が目安です。' : 'ひらがなが多すぎると、言葉の切れ目が分かりにくくなります。漢字にする所を見直しましょう。'),
      sub('long', '長すぎる文', 0.12, clamp01(1 - m.longShare * 5), `80字を超える文 ${pct(m.longShare)}（20%で0点）`,
        '80字を超える文は、読点（、）でつなぐより、文を二つに分けましょう。'),
      sub('proof', '表記の誤り', 0.2, corr, m.proof.checked ? `誤り ${m.proof.errors}件／注意 ${m.proof.warnings}件（1000字あたり${m.proof.per1000.toFixed(1)}）` : '数えられませんでした（ふつうとして数えます）',
        '表記の誤りは「添削」で一覧にして直せます。'),
      sub('comma', '読点の打ち方', 0.1,
        m.narrSentences < 10 ? PRIOR : (m.commaPerSentence < 0.4 ? 0.4 : m.commaPerSentence <= 2.5 ? 1 : ramp(m.commaPerSentence, 2.5, 4, 1, 0.3))
          * (m.longSentences ? clamp01(1 - (m.noCommaLong / m.longSentences) * 0.5) : 1),
        m.narrSentences < 10 ? '文が少ないので測れません（ふつうとして数えます）'
          : `地の文1文あたり読点 ${m.commaPerSentence.toFixed(1)}個（0.5〜2.5個が目安）・読点のない45字以上の文 ${m.noCommaLong}／${m.longSentences}`,
        '読点（、）は、文の切れ目と、読み違えそうな所に打ちます（「くぎり符号の使ひ方」）。長い文に読点がないと、息つぎができません。'),
      sub('kata', 'カタカナ語の多さ', 0.1, m.kataShare >= 0.2 ? 1 : m.kataShare >= 0.12 ? 0.5 : 0,
        `カタカナ語 ${pct(m.kataShare)}（かな・漢字の中で。12%を超えると減点）`,
        'カタカナ語が多いと、字面が固くなります。日本語で言える言葉は日本語にしましょう（造語の名前は、読み方を登録しておくと指摘しません）。', { neg: true }),
      sub('indent', '段落の字下げ', 0.05,
        m.indentParas < 5 ? PRIOR : clamp01(m.indentShare),
        m.indentParas < 5 ? '段落が少ないので測れません（ふつうとして数えます）' : `地の文の段落のうち、字下げしてあるもの ${pct(m.indentShare)}`,
        '地の文の段落の先頭は、全角の空白ひとつ分だけ下げます（原稿用紙の使い方）。「投稿サイト用に書き出す」でも、まとめて整えられます。'),
      sub('marks', '記号の形', 0.05, m.markAll < 3 ? PRIOR : clamp01(1 - m.markOdd / m.markAll),
        m.markAll < 3 ? '記号が少ないので測れません（ふつうとして数えます）' : `「…」「―」${m.markAll}か所のうち、2つずつでない所 ${m.markOdd}か所`,
        '三点リーダー「……」とダッシュ「――」は、2つずつ重ねるのがふつうです（「添削」でまとめて直せます）。'),
      sub('rhythm', '文のリズム', 0.08, rhythm, fewSent ? '文が少ないので測れません（ふつうとして数えます）' : `文の長さのばらつき ${cv.toFixed(2)}（0.4〜1.0が目安。小さいと単調）`,
        cv < 0.4 ? '同じくらいの長さの文が続いています。短い文と長い文を混ぜると、リズムが生まれます。' : '文の長さの差が大きすぎます。極端に長い文を分けましょう。'),
    ];
    const read = fromSubs(0, readSubs);
    const readDetail = `一文の平均 ${Math.round(sl)}字・漢字 ${pct(k)}・80字を超える文 ${pct(m.longShare)}` +
      (m.proof.checked ? `・表記の誤り ${m.proof.errors}件／注意 ${m.proof.warnings}件` : '') + '（目安：一文35字前後、漢字20〜35%）';

    // 感情・対立の起伏：気持ち・対立・五感の言葉の濃さと、山と谷・山場の位置
    const vividSubs = [
      sub('emotion', '気持ちの言葉', 0.16, ramp(m.emotionDensity, 0.8, 5, 0.15, 1), `1000字に${m.emotionDensity.toFixed(1)}個（涙・怒り・不安・安堵 など。5個で満点）`,
        '人物の気持ちの揺れ（驚き・不安・喜び・後悔）を、表情や体の反応と一緒に書き込みましょう。'),
      sub('conflict', '対立・危機の言葉', 0.16, ramp(m.conflictDensity, 0.5, 4, 0.15, 1), `1000字に${m.conflictDensity.toFixed(1)}個（敵・嘘・秘密・失敗・期限 など。4個で満点）`,
        '人物どうしのぶつかり合い、隠しごと、迫る期限など、「思いどおりにいかないこと」を置きましょう。'),
      sub('sense', '五感の言葉', 0.1, ramp(m.senseDensity, 1.5, 7, 0.15, 1), `1000字に${m.senseDensity.toFixed(1)}個（音・匂い・光・手ざわり など。7個で満点）`,
        '見たものだけでなく、音・匂い・温度・手ざわりを書くと、場面が立ち上がります。'),
      sub('sensekind', '五感の種類', 0.08, [0, 0.25, 0.5, 0.75, 1, 1][Math.min(5, m.senseKinds.length)],
        `書いた五感 ${m.senseKinds.length ? m.senseKinds.join('・') : 'なし'}（4種類で満点）`,
        '音・匂い・光や色・手ざわり・味のうち、足りないものを一つ入れてみましょう。とくに匂いと手ざわりは、場面の空気を変えます。'),
      sub('body', 'しぐさ・体の動き', 0.08, ramp(m.bodyDensity, 0.5, 4, 0.15, 1),
        `1000字に${m.bodyDensity.toFixed(1)}個（手を伸ばす・うなずく・息をのむ など。4個で満点）`,
        '気持ちは「悲しかった」と書くより、しぐさ（目を伏せる・肩を落とす・息をのむ）で見せると伝わります。'),
      sub('quiet', '静かな場面', 0.06,
        m.valley == null ? PRIOR : m.valley <= 0.6 ? 1 : ramp(m.valley, 0.6, 1, 1, 0.3),
        m.valley == null ? '短いので測れません（ふつうとして数えます）' : `いちばん薄い所は、平均の ${Math.round(m.valley * 100)}%（60%以下が目安）`,
        '激しい場面ばかりだと、山場が山場に見えません。息をつける静かな場面を、間にはさみましょう。'),
      sub('range', '山と谷', 0.24, m.intensityRange == null ? PRIOR : ramp(m.intensityRange, 0.2, 1.0, 0.3, 1),
        m.intensityRange == null ? '短いので測れません（ふつうとして数えます）' : `いちばん濃い所と薄い所の差 ${m.intensityRange.toFixed(2)}（1.0以上で満点）`,
        '静かな場面と激しい場面の差をつけましょう。ずっと同じ調子だと、山場が山場に見えません。'),
      sub('climax', '山場の位置', 0.12, m.peakAt == null ? PRIOR : m.peakAt >= 0.55 ? 1 : 0.5,
        m.peakAt == null ? '短いので測れません（ふつうとして数えます）' : `いちばんの山は ${Math.round(m.peakAt * 100)}% のあたり（55%より後が目安）`,
        'いちばん大きな山場は、後半（全体の半分より後）に置くと、読む勢いが最後まで続きます。'),
    ];
    const vivid = fromSubs(0, vividSubs);
    const vividDetail = `気持ち・対立・五感の言葉 1000字に${m.intensityMean.toFixed(1)}個` + (m.intensityRange != null ? `・山と谷の差 ${m.intensityRange.toFixed(2)}` : '') + (m.peakAt != null ? `・いちばんの山は ${Math.round(m.peakAt * 100)}% のあたり` : '');

    // 話の終わりの引き
    const ends = m.chapterEnds;
    const hooks = ends.length ? ends.reduce((x, y) => x + y, 0) / ends.length : PRIOR;
    // 終わり方の内訳（割合）を、そのまま細かい項目にする。足し合わせると、上の hooks と同じ値になる
    const ek = m.endKinds;
    const noEnd = !ek.n;
    const share = (v) => (noEnd ? 0 : v);
    const hookSubs = [
      sub('cliff', '謎・危機・予告で終わる話', 1, share(ek.cliff),
        noEnd ? '300字以上の話がないので数えていません' : `${Math.round(ek.cliff * 100)}%（${ek.n}話のうち）`,
        '話の終わりに謎・危機・残り時間のどれかを置くと、次の話を読みたくなります（Web の連載ではとくに効きます）。'),
      sub('aha', '気づきで終わる話', 0.8, share(ek.aha),
        noEnd ? '300字以上の話がないので数えていません' : `${Math.round(ek.aha * 100)}%（「〜と気づいた」などで終わる話）`,
        '「そうか、あの人は——」のような気づきで終わるのも、次への引きになります。'),
      sub('line', '台詞で終わる話', 0.5, share(ek.line),
        noEnd ? '300字以上の話がないので数えていません' : `${Math.round(ek.line * 100)}%`,
        '台詞で終わる形は読みやすいぶん、続けすぎると平らになります。謎や危機と混ぜましょう。'),
      sub('short', '短い一文で終わる話', 0.45, share(ek.short),
        noEnd ? '300字以上の話がないので数えていません' : `${Math.round(ek.short * 100)}%（15字以内の一文で終わる話）`,
        '短い一文の終わりは余韻が出ます。そこに謎や予告をひとつ足すと、もっと引きが強くなります。'),
      sub('flat', '説明で終わる話', 0.2, share(ek.flat),
        noEnd ? '300字以上の話がないので数えていません' : `${Math.round(ek.flat * 100)}%（引きの言葉がない終わり方）`,
        '説明で終わる話が多いと、読む手が止まります。最後の一行を、謎・危機・台詞のどれかに書きかえてみましょう。'),
    ];
    const hooksDetail = ends.length ? `${ends.length}話のうち、謎・危機・気づきで終わる話 ${ends.filter((v) => v >= 0.8).length}・台詞で終わる話 ${ends.filter((v) => v === 0.5).length}` : '300字以上の話がないので測れません（ふつうとして数えます）';

    const ch = characterScore(m);

    const parts = discount([
      part('opening', '冒頭の引き', 0.2, op, opDetail,
        '書き出しの数行（文庫本の1ページほど）で、事件・謎・違和感のどれかを見せましょう。新人賞の下読みでは、冒頭の誤字や読みにくさで読むのをやめられることがあります。目覚めや自己紹介から始める冒頭は、よく見る形です。', 'kokuhaku', true,
        { subs: opSubs, base: 0.2 }),
      part('tempo', '会話と地の文の釣り合い', 0.1, tempo, tempoDetail,
        light ? '会話を増やし、地の文の段落を短めに区切ると、テンポよく読めます。' : '会話と地の文の割合を見直しましょう（会話だけが続く所、地の文だけが長く続く所を減らす）。', light ? 'haruhi' : null, true,
        { subs: tempoSubs }),
      part('read', '読みやすさ・表記', 0.1, read, readDetail,
        '長い文は二つに分け、漢字を開く（ひらがなにする）所を増やしましょう。一文の平均は35字前後、漢字は20〜35%が目安です（森岡 1952）。表記の誤りは「添削」で直せます。', null, true,
        { subs: readSubs }),
      part('vivid', '感情・対立の起伏', 0.25, vivid, vividDetail,
        '人物の気持ちの揺れや、ぶつかり合い・危機を書き込みましょう。山場は後半に置くと、読む勢いが続きます。', 'mitsubachi', false,
        { subs: vividSubs }),
      part('hooks', '話の終わりの引き', 0.1, hooks, hooksDetail,
        '話の終わりに「次が気になる」一文（謎・危機・意外な一言・残り時間）を置きましょう。Web の連載では特に効きます。', 'rezero', false,
        { subs: hookSubs, base: noEnd ? PRIOR : 0 }),
      part('chara', '人物の立ち方', 0.25, ch.value, ch.detail,
        '人物ごとに、一人称・口調・口ぐせ・目的を決め、台詞だけで誰か分かるようにしましょう（設定資料の人物に書いておくと、採点にも使います）。', 'naruse', false,
        { subs: ch.subs }),
    ], m.reliability);
    return { score: total(parts), parts, read, chara: parts[5].value, opening: op };
  }

  function characterScore(m) {
    const names = Math.max(m.namesInText, m.honorificNames);
    const pr = m.voicePronouns.length;
    const en = m.voiceEndings.length;
    const few = m.dialogues < 5;
    const subs = [
      sub('lore', '人物の作り込み', 0.16, m.people ? clamp01(m.wellDefined / 3) : 0.7 * clamp01(names / 4),
        m.people ? `設定資料の人物 ${m.people}人（4項目以上くわしく書いた人 ${m.wellDefined}人。3人で満点）` : '設定資料に人物がないので、本文の名前から見積もりました',
        '主な人物を設定資料に登録し、役割・一人称・口調・性格・目的などを4項目以上書いておきましょう。'),
      sub('names', '名前で呼ばれる人物', 0.12, clamp01(names / 4), `本文で名前がくり返し出る人物 ${names}人（4人で満点）`,
        '主な人物には名前を付け、本文で名前を呼ばせましょう（「彼」「少女」だけだと、人物が立ちにくくなります）。'),
      sub('pronoun', '台詞の一人称の描き分け', 0.17, few ? 0.3 : [0, 0.35, 0.7, 1][Math.min(3, pr)],
        few ? '台詞が少ないので測れません' : `台詞の一人称 ${pr ? m.voicePronouns.join('・') : 'なし'}（3種類で満点）`,
        '人物ごとに一人称（私・僕・俺・あたし など）を決めて、台詞だけで誰か分かるようにしましょう。'),
      sub('ending', '台詞の語尾の描き分け', 0.14, few ? 0.3 : [0.2, 0.4, 0.6, 0.8, 1][Math.min(4, en)],
        few ? '台詞が少ないので測れません' : `台詞の語尾 ${en ? m.voiceEndings.slice(0, 6).join('・') : 'なし'}（4種類で満点）`,
        '人物ごとに口調や語尾（〜です・〜だよ・〜じゃ など）や口ぐせを決めましょう。'),
      sub('relation', '人物どうしのつながり', 0.09,
        m.people >= 2 ? clamp01(m.relationPeople / Math.min(4, m.people)) : (m.people ? 0.5 : 0.25),
        m.people >= 2 ? `設定資料で関係を書いた人物 ${m.relationPeople}人／${m.people}人` : '設定資料の人物が1人以下です',
        '設定資料の人物の「関係」に、だれとだれがどうつながっているかを書きましょう（相関図にも出ます）。関係がはっきりすると、人物が動きやすくなります。'),
      sub('look', '見た目の書き分け', 0.05, m.people ? clamp01(m.looksFilled / Math.min(3, m.people)) : 0.3,
        m.people ? `設定資料で見た目を書いた人物 ${m.looksFilled}人／${m.people}人（3人で満点）` : '設定資料に人物がありません',
        '主な人物の「見た目」を一行でも書いておくと、本文でも書き分けやすくなります（髪・目・背丈・服の癖など）。'),
      sub('voice', '台詞のある人物', 0.05, m.people ? clamp01(m.voiceLines / Math.min(3, m.people)) : 0.3,
        m.people ? `本文で台詞のそばに名前が出る人物 ${m.voiceLines}人／${m.people}人（3人で満点）` : '設定資料に人物がありません',
        '設定資料に書いた人物に、本文でも台詞を言わせましょう。名前だけ出て話さない人物は、読む人の記憶に残りません。'),
      sub('role', '立場・年ごろ', 0.03, m.people ? clamp01(m.roleFilled / Math.min(3, m.people)) : 0.3,
        m.people ? `設定資料で立場か年齢を書いた人物 ${m.roleFilled}人／${m.people}人（3人で満点）` : '設定資料に人物がありません',
        '人物の立場（主人公・友人・敵など）か年ごろを決めておくと、台詞の言葉づかいがぶれません。'),
      sub('goal', '目的・願い', 0.19, m.heroGoal ? 1 : m.anyGoal ? 0.7 : m.desireEarly ? 0.55 : 0.25,
        m.heroGoal ? '主人公の目的あり（設定資料）' : m.anyGoal ? '目的のある人物あり（設定資料）' : m.desireEarly ? '序盤に願い・決意の言葉あり' : 'まだ見えません',
        '主人公が「何をしたいのか」を序盤ではっきりさせましょう（設定資料の人物の「目的」に書くと、採点にも使います）。'),
    ];
    const value = fromSubs(0, subs);
    const detail = [`設定資料の人物 ${m.people}人（くわしく書いた人 ${m.wellDefined}人）`, `台詞の一人称 ${pr ? m.voicePronouns.join('・') : 'なし'}`,
      `台詞の語尾 ${en ? m.voiceEndings.slice(0, 6).join('・') : 'なし'}`, m.heroGoal ? '主人公の目的あり' : m.anyGoal ? '目的のある人物あり' : m.desireEarly ? '序盤に願い・決意あり' : '目的はまだ'].join('・');
    return { value, detail, subs };
  }

  // 「専門の厚み」として数える題材（現代ものの、仕事・芸術・競技・歴史など）
  const SPECIALTY = ['work', 'music', 'food', 'history', 'society', 'court', 'sports', 'medical'];

  function scoreNovelty(m) {
    // 題材の珍しさ
    const top = m.tags.filter((t) => t.strength >= 0.35).slice(0, 4);
    let common = null;
    let combo = 0;
    const rare = [];
    if (top.length) {
      const wsum = top.reduce((x, t) => x + t.strength, 0);
      common = top.reduce((x, t) => x + t.strength * TAGS[t.id].common, 0) / wsum;
      const strong = top.filter((t) => t.strength >= 0.5);
      // 「珍しい」かどうかは、基準の人気作にあるかないかではなく、何作あるかで見る。
      // 作品を足すと「ない組み合わせ」が減って、同じ原稿の点が下がってしまうため（基準が139作→559作になったときの直し、2027-01-02）。
      // 目安は基準の作品の1%（100作に1作）。基準が100作より少ないときは、1作もない組み合わせだけを数える
      const thin = Math.max(1, WORKS.length / 100);
      for (let i = 0; i < strong.length; i++) {
        for (let j = i + 1; j < strong.length; j++) {
          const key = [strong[i].id, strong[j].id].sort().join('+');
          const n = WORKS.reduce((x, w) => x + (w.tags.includes(strong[i].id) && w.tags.includes(strong[j].id) ? 1 : 0), 0);
          if (n < thin && !COMMON_PAIRS.includes(key)) { combo += 0.12; rare.push(`${TAGS[strong[i].id].label}×${TAGS[strong[j].id].label}（${n}作）`); }
        }
      }
    }
    // 定番の型が多い時は、組み合わせの珍しさを数えない
    const manyTropes = m.tropes.length >= 3 && combo > 0;
    if (manyTropes) combo = 0;
    const conceptSubs = [
      sub('rarity', '定番から離れているか', 0.7, common == null ? (PRIOR - 0.1) / 0.7 : 1 - common,
        common == null ? 'はっきりした題材を読み取れませんでした（ふつうとして数えます）' : `題材：${top.map((t) => t.label).join('・')}（よく見る題材ほど低い）`,
        '定番の題材にひとつ「ずらし」を入れましょう（意外な主人公・珍しい職業・ふつうは組み合わせない題材）。'),
      sub('combo', '珍しい組み合わせ', 0.2, Math.min(0.3, combo) / 0.3,
        manyTropes ? 'よく見る型が多いので数えません'
          : rare.length ? `基準の人気作${WORKS.length}作に、ほとんどない組み合わせ：${rare.join('、')}`
            : `なし（どの組み合わせも、基準の人気作${WORKS.length}作に何作もあります）`,
        '基準の人気作にほとんどない題材の組み合わせを探してみましょう（例：後宮×薬の知識、辞書作り×恋愛）。'),
    ];
    conceptSubs.push(sub('own', 'その作品だけの言葉', 0.1, m.titleOwn ? 1 : 0,
      m.titleOwn ? '題名かあらすじに、設定資料の名前が入っています' : 'なし（題名・あらすじに、作品だけの言葉がありません）',
      '題名かあらすじに、その作品だけの言葉（土地・道具・制度の名前）をひとつ入れると、ほかの作品と見分けがつきます。'));
    conceptSubs.push(sub('mix', '題材の数', 0.1, [0.2, 0.6, 1, 1][Math.min(3, top.length)],
      top.length ? `はっきりした題材 ${top.length}個：${top.map((t) => t.label).join('・')}（2個以上が目安）` : 'はっきりした題材を読み取れませんでした',
      '題材がひとつだけだと、似た作品に埋もれやすくなります。もうひとつ、別の題材を重ねてみましょう。'));
    conceptSubs.push(sub('title', '題名によくある言葉', 0.1,
      m.titleCommon.length ? 1 : 0,
      m.titleDefault ? 'なし（無題）' : m.titleCommon.length ? `題名によくある言葉：${m.titleCommon.join('・')}` : 'よくある言葉は入っていません',
      '題名に「転生」「最強」「悪役令嬢」などの定番語だけを並べると、ほかの作品にうもれます。ひとつは、その作品だけの言葉を入れましょう。', { neg: true }));
    const concept = fromSubs(0.1, conceptSubs);
    const conceptDetail = common == null ? 'はっきりした題材を読み取れませんでした（ふつうとして数えます）' : `題材：${top.map((t) => t.label).join('・')}` + (combo ? '（人気作に少ない組み合わせあり）' : '');

    // 世界の決まり・専門の厚み：設定の作り込みと、専門の題材の濃さの、高いほう
    const spTag = SPECIALTY.slice().sort((x, y) => (m.tagStrength[y] || 0) - (m.tagStrength[x] || 0))[0];
    const specialty = m.tagStrength[spTag] || 0;
    const worldSubs = [
      sub('lore', '用語・場所などの設定', 0.25, clamp01(m.loreEntries / 8), `設定資料の用語・組織・生き物・場所 ${m.loreEntries}件（8件で満点）`,
        '作品の中だけの用語・組織・場所を、設定資料に登録しながら作り込みましょう。'),
      sub('cost', '代償・制約のある決まり', 0.25, clamp01(m.costRules / 2), `代償や制約（できないこと・引き換え）のある決まり ${m.costRules}件（2件で満点）`,
        '能力や世界の決まりに「代償」や「できないこと」を決めると、独自の緊張が生まれます（設定資料の用語の「決まり」や、世界観ルールに書く）。'),
      sub('ruby', '作中の言葉（ルビ）', 0.15, clamp01(m.rubyDistinct / 10), `作中のルビ ${m.rubyDistinct}種（10種で満点）`,
        '作品ならではの言葉にルビを振ると、世界の手ざわりが出ます（振りすぎには注意）。'),
      sub('rules', '世界の決まりの記入', 0.08, clamp01(m.worldFilled / 2), `通貨・暦・単位・舞台などの記入 ${m.worldFilled}項目（2項目で満点）`,
        '設定資料の「世界観ルール」に、通貨・暦・単位・舞台を書いておくと、矛盾のチェックにも使えます。'),
      sub('kinds', '設定の種類の広さ', 0.07, clamp01(m.loreKinds / 3),
        `用語・組織・生き物・場所のうち、書いた種類 ${m.loreKinds}（3種類で満点）`,
        '用語だけでなく、場所・組織・生き物も書いておくと、世界が立体になります。'),
      sub('desc', '設定の説明の濃さ', 0.12, m.loreEntries ? clamp01(m.loreDesc / Math.min(4, m.loreEntries)) : 0.25,
        m.loreEntries ? `40字以上の説明がある設定 ${m.loreDesc}件／${m.loreEntries}件（4件で満点）` : '設定資料に用語・場所などがありません',
        '名前だけでなく、「どう動くか」「何ができないか」を40字くらい書いておくと、本文でも使えます。'),
      sub('intext', '本文にも出てくる設定', 0.08, m.loreNamed ? clamp01(m.loreInText / Math.min(5, m.loreNamed)) : 0.25,
        m.loreNamed ? `本文に出てくる設定の名前 ${m.loreInText}件／${m.loreNamed}件（5件で満点）` : '設定資料に用語・場所などがありません',
        '設定資料に書いた名前は、本文でも使いましょう。設定だけで本文に出てこないと、読む人には伝わりません。'),
      sub('special', '専門の題材の濃さ', 0.9, specialty, specialty >= 0.25 ? `${TAGS[spTag].label}の言葉が濃い（${pct(specialty)}）` : '仕事・芸術・競技などの専門の言葉は少なめ',
        '現代ものなら、仕事・競技・芸術などの専門の題材を深く調べて書き込みましょう。', { alt: true }),
    ];
    const build = fromSubs(0, worldSubs);
    const world = Math.max(build, 0.9 * specialty, 0.2);
    const worldDetail = `設定資料の用語・場所など ${m.loreEntries}件・代償や制約のある決まり ${m.costRules}件・作中のルビ ${m.rubyDistinct}種` + (0.9 * specialty >= 0.3 && 0.9 * specialty > build ? '・専門の題材が濃い' : '');

    // 定番の型の少なさ：はじめの点80%から、型1つにつき15%（4つまで）を引く
    const nt = m.tropes.length;
    const tropeSubs = [
      sub('found', 'よく見る型', 0.6, Math.min(4, nt) / 4, nt ? `${nt}個：${m.tropes.join('・')}（1個につき15%、4個まで）` : '見つかりませんでした',
        'よく見る展開や言い回しは、Web では読者が探しやすい反面、新人賞では既視感と受け取られがちです。使うなら一ひねりを。', { neg: true }),
      sub('shape', '題名の形', 0.05, m.titleShape ? 1 : 0,
        m.titleShape ? 'よくある形（「〜したら〜だった」など）' : 'よくある形ではありません',
        '「〜したら〜だった」のような形は多いので、ひとつだけ別の言い方にしてみましょう。', { neg: true }),
      sub('twist', 'ずらしの工夫', 0.15, (rare.length ? 0.6 : 0) + (m.costRules ? 0.4 : 0),
        [rare.length ? '珍しい組み合わせあり' : '', m.costRules ? '代償・制約のある決まりあり' : ''].filter(Boolean).join('・') || 'なし',
        '定番の型を使うなら、「代償」や「珍しい組み合わせ」をひとつ足すと、同じ型でも別の話になります。'),
      sub('hero', '定番の肩書き', 0.1, m.heroCommon ? 1 : 0,
        m.heroCommon ? '勇者・悪役令嬢・冒険者などの定番の肩書きあり' : 'なし',
        '主人公の肩書きを、ひとつずらしてみましょう（勇者→勇者の荷物持ち、令嬢→令嬢の侍女 など）。', { neg: true }),
      sub('many', '型がとても多い', 0.1, nt >= 6 ? 1 : 0, nt >= 6 ? '6個以上' : '5個以下', '型を減らすか、型そのものをずらしましょう。', { neg: true }),
    ];
    const trope = fromSubs(0.8, tropeSubs);
    const tropeDetail = nt ? `よく見る型：${m.tropes.join('・')}` : 'よく見る型は見つかりませんでした（見つからない＝独自、とは限りません）';

    // 言葉の幅・たとえ・文末の変化
    const vocabS = m.vocab == null ? PRIOR : m.vocabUnit === 'word' ? ramp(m.vocab, 0.62, 0.8, 0.3, 1) : ramp(m.vocab, 0.75, 0.92, 0.3, 1);
    const simS = m.simile <= 0.05 ? 0.4 : m.simile <= 3 ? 1 : ramp(m.simile, 3, 6, 1, 0.6);
    const fewEnds = m.endSentences < 20;
    const endS = fewEnds ? PRIOR : ramp(m.endTopShare, 0.6, 0.9, 1, 0.3);
    const exprSubs = [
      sub('vocab', '語彙の幅', 0.4, vocabS, m.vocab == null ? '短いので測れません（ふつうとして数えます）' : `100語の中の違う語の割合 ${pct(m.vocab)}`,
        '同じ言葉のくり返しを減らし、言いかえを増やしましょう。'),
      sub('simile', 'たとえ', 0.25, simS, `「〜のような」などのたとえ 1000字に${m.simile.toFixed(1)}回（3回までが目安）`,
        m.simile > 3 ? 'たとえが多すぎます。ここぞという所に絞りましょう。' : 'その作品ならではの、たとえや言い回しを増やしましょう。'),
      sub('endrun', '同じ語尾の連続', 0.1, clamp01((m.endRuns * 10000) / Math.max(m.chars, 10000) / 3),
        `同じ語尾が3つ以上続く所 ${m.endRuns}か所`,
        '「〜た。〜た。〜た。」と続く所は、ひとつを体言止めや問いかけに変えましょう。', { neg: true }),
      sub('repeat', '同じ語の近い繰り返し', 0.1,
        clamp01(((m.proof.byRule['word-repeat'] || 0) * 10000) / Math.max(m.proof.chars || m.chars, 10000) / 8),
        m.proof.checked ? `添削の「同じ語の近い繰り返し」${m.proof.byRule['word-repeat'] || 0}件` : '添削を動かしていないので数えていません',
        '近い所で同じ言葉が続くときは、言いかえるか、思いきって省きましょう（「添削」で一覧にできます）。', { neg: true }),
      sub('nochain', '「の」の連続', 0.05,
        clamp01(((m.proof.byRule['no-chain'] || 0) * 10000) / Math.max(m.proof.chars || m.chars, 10000) / 4),
        m.proof.checked ? `添削の「「の」の連続」${m.proof.byRule['no-chain'] || 0}件` : '添削を動かしていないので数えていません',
        '「〜の〜の〜の」と続くと読みにくくなります。ひとつを言いかえましょう。', { neg: true }),
      sub('onoma', '擬音・擬態語', 0.1, ramp(m.onoma, 0.2, 2, 0.2, 1),
        `1000字に${m.onoma.toFixed(1)}個（ざわざわ・どきどき など。2個で満点）`,
        '擬音・擬態語をひとつ入れると、場面の音や手ざわりが出ます（入れすぎると幼く見えるので、ほどほどに）。'),
      sub('short', '短い一文の使い方', 0.1,
        m.narrSentences < 10 ? PRIOR : m.shortShare < 0.02 ? 0.4 : m.shortShare <= 0.2 ? 1 : ramp(m.shortShare, 0.2, 0.4, 1, 0.4),
        m.narrSentences < 10 ? '文が少ないので測れません（ふつうとして数えます）' : `10字以内の短い文 ${pct(m.shortShare)}（2〜20%が目安）`,
        '大事な所で短い一文を置くと、そこだけ強く響きます。短い文ばかりだと、落ち着きがなくなります。'),
      sub('endings', '文末の変化', 0.15, endS,
        fewEnds ? '文が少ないので測れません（ふつうとして数えます）' : `地の文でいちばん多い文末「〜${m.endTopKey}。」が ${pct(m.endTopShare)}（60%までが目安）・同じ文末が3回以上続く所 ${m.endRuns}か所`,
        '「〜た。〜た。〜た。」のように同じ文末が続くと単調になります。「〜る。」・体言止め・「〜のだ。」などを混ぜましょう。'),
    ];
    const expr = fromSubs(0, exprSubs);
    const exprDetail = (m.vocab == null ? '語彙：短いので測れません' : `語彙の幅（100語の中の違う語の割合）${pct(m.vocab)}`) + `・たとえ 1000字に${m.simile.toFixed(1)}回`;

    // 語り方の工夫
    const structSubs = [
      sub('narrators', '語り手の交代', 0.35, m.multiNarrator ? 1 : 0, m.multiNarrator ? `語り手が替わる（${m.narrators}人）` : '語り手は一人',
        '章ごとに語り手（視点）を替えると、同じ出来事の見え方が変わる驚きを作れます。'),
      sub('time', '時間の行き来', 0.12, m.timeShifts >= 3 ? 1 : 0, `「〜年前」「あの頃」「回想」などの言葉 ${m.timeShifts}回（3回以上で数える）`,
        '過去と現在を行き来させると、謎や因縁を少しずつ明かせます。'),
      sub('chapters', '話の分け方', 0.08, m.chapterCount >= 5 ? 1 : m.chapterCount >= 3 ? 0.7 : m.chapterCount >= 1 ? 0.4 : 0.2,
        `300字以上の話 ${m.chapterCount}話（5話以上で満点）`,
        '話を分けると、読む人が区切りで休めます。場面が変わる所で「話を追加」しましょう。'),
      sub('foreshadow', '先の予告', 0.08, clamp01(((m.foreshadow * 10000) / Math.max(m.chars, 10000)) / 2),
        `「このときはまだ知らなかった」などの先ぶれ ${m.foreshadow}か所`,
        '「このときはまだ知らなかった」のような先ぶれを置くと、読む人は先を知りたくなります（置きすぎには注意）。'),
      sub('ring', '始まりと終わりの呼応', 0.05, m.ring ? 1 : 0, m.ring ? '最初と最後に同じ言葉あり' : 'なし',
        '最初の一文に出した言葉を、最後の一文でもう一度使うと、読み終わりがきれいにまとまります。'),
      sub('form', '手紙・日記・二人称などの形', 0.22, m.unusualForm ? 1 : 0, m.unusualForm ? 'あり' : 'なし',
        '手紙・日記・記録・二人称（あなたは〜）などの形を一部に入れると、語り方で驚きを作れます。'),
    ];
    const struct = fromSubs(0.25, structSubs);
    const structDetail = [m.multiNarrator ? `語り手が替わる（${m.narrators}人）` : '語り手は一人', m.timeShifts >= 3 ? '時間の行き来あり' : '', m.unusualForm ? '手紙・日記・二人称などの形あり' : ''].filter(Boolean).join('・');

    const parts = discount([
      part('concept', '題材の珍しさ', 0.3, concept, conceptDetail,
        '定番の題材にひとつ「ずらし」を入れましょう（意外な主人公・珍しい職業・ふつうは組み合わせない題材）。', 'tensura', false,
        { subs: conceptSubs, base: 0.1 }),
      part('world', '世界の決まり・専門の厚み', 0.25, world, worldDetail,
        '能力や世界の決まりに「代償」や「できないこと」を決めると、独自の緊張が生まれます。現代ものなら、仕事や専門の題材を深く調べて書き込みましょう。', 'sao', true,
        { subs: worldSubs, note: '設定の作り込み（上の4つの合計）と、専門の題材の濃さ×0.9の、高いほうで数えます（いちばん低くて20%）。' }),
      part('trope', '定番の型の少なさ', 0.15, trope, tropeDetail,
        'よく見る展開や言い回しは、Web では読者が探しやすい反面、新人賞では既視感と受け取られがちです。使うなら一ひねりを。', 'overlord', false,
        { subs: tropeSubs, base: 0.8, note: '型が見つからなくても独自とは限らないので、はじめの点は80%です。' }),
      part('expr', '言葉の幅・たとえ', 0.15, expr, exprDetail,
        '同じ言葉のくり返しを減らし、その作品ならではのたとえや言い回しを増やしましょう。', 'hitsuji', false,
        { subs: exprSubs }),
      part('struct', '語り方の工夫', 0.15, struct, structDetail,
        '章ごとに語り手を替える、時間を行き来する、手紙や記録の形を入れるなど、語り方で驚きを作れます。', 'kokuhaku', false,
        { subs: structSubs, base: 0.25 }),
    ], m.reliability);
    return { score: total(parts), parts };
  }

  function scoreMarket(m, fun, novelty) {
    const light = m.kind === 'light';
    // つかみ：冒頭・題名・あらすじ
    const titleS = m.titleDefault ? 0 : 0.5 + (m.titleTells ? 0.25 : 0) + ((light ? m.title.length >= 6 : m.title.length >= 2 && m.title.length <= 20) ? 0.25 : 0);
    const synS = m.synopsis >= 80 ? 1 : m.synopsis > 0 ? 0.5 : 0.2;
    const hookSubs = [
      sub('opening', '冒頭の引き', 0.5, clamp01(fun.opening), `面白さの「冒頭の引き」${pct(clamp01(fun.opening))}`,
        '書き出しの数行で、事件・謎・違和感のどれかを見せましょう。'),
      sub('title', '題名', 0.15, titleS, m.titleDefault ? 'なし（無題）' : `「${m.title}」${m.titleTells ? '・内容が伝わる言葉あり' : '・内容が伝わる言葉なし'}`,
        light ? '題名で「どんな話か」が伝わるようにしましょう（ライトノベル・Web 小説では、長めの説明的な題名もよく使われます）。' : '題名に作品の中心（人物・場所・題材）を表す言葉を入れましょう。'),
      sub('chaptitle', '各話の題名', 0.08, m.chapters ? (m.chapterTitled >= 0.8 ? 1 : m.chapterTitled >= 0.4 ? 0.6 : 0.2) : 0.2,
        m.chapters ? `題名を付けた話 ${Math.round(m.chapterTitled * 100)}%（「第1話」だけの題名は数えません）` : '話がありません',
        '各話に短い題名を付けると、投稿サイトの一覧で中身が見え、読む人が選びやすくなります。'),
      sub('titlelen', '題名の長さ', 0.06,
        m.titleDefault ? 0 : m.title.length <= 2 ? 0.3 : m.title.length <= 40 ? 1 : m.title.length <= 60 ? 0.7 : 0.4,
        m.titleDefault ? 'なし（無題）' : `${m.title.length}字（40字までが読みやすい目安）`,
        '題名が長すぎると、投稿サイトの一覧や応募の用紙で切れてしまいます。40字くらいまでにおさめましょう。'),
      sub('synfirst', 'あらすじの1行目', 0.06,
        !m.synopsis ? 0 : m.synFirst < 10 ? 0.4 : m.synFirst <= 60 ? 1 : 0.6,
        m.synopsis ? `1行目 ${m.synFirst}字（10〜60字が目安）` : 'あらすじなし',
        'あらすじの1行目は、一覧でまず目に入る所です。「だれが・何をする話か」を一文で書きましょう。'),
      sub('synopsis', 'あらすじ', 0.15, synS, m.synopsis ? `${m.synopsis}字（80字以上で満点）` : 'なし',
        '作品の「あらすじ」に、主人公・目的・障害が分かる文を80字以上書きましょう（投稿サイトや新人賞の応募でも必要になります）。'),
    ];
    const hook = fromSubs(0, hookSubs);
    const hookDetail = `冒頭の引き ${pct(clamp01(fun.opening))}・題名${m.titleDefault ? 'なし' : `「${m.title}」${m.titleTells ? '（内容が伝わる）' : ''}`}・あらすじ ${m.synopsis ? m.synopsis + '字' : 'なし'}`;

    // 題材の需要：題材ごとの読者の多さの目安と、同じ傾向・同じ題材の人気作の数
    const top = m.tags.filter((t) => t.strength >= 0.35).slice(0, 2);
    const ws = top.reduce((x, t) => x + t.strength, 0);
    // 同じ題材の人気作の数：同じ傾向（一般文芸／ラノベ）はそのまま、もう一方の傾向は半分、近い題材は1/4で数える
    const same = (id) => WORKS.filter((w) => w.tags.includes(id)).reduce((x, w) => x + (w.kind === m.kind ? 1 : 0.5), 0)
      + (NEAR_TAGS[id] || []).reduce((x, u) => x + 0.25 * WORKS.filter((w) => w.kind === m.kind && w.tags.includes(u)).length, 0);
    const readers = top.length ? top.reduce((x, t) => x + t.strength * TAGS[t.id].demand, 0) / ws : 0.55;
    const proven = top.length ? top.reduce((x, t) => x + t.strength * clamp01(same(t.id) / 4), 0) / ws : 0.55;
    // 同じ題材の人気作のうち、近年（2018年以降）のものの割合と、同じ傾向（ラノベ／一般文芸）のものの割合
    const yearShare = (id) => {
      const list = WORKS.filter((w) => w.tags.includes(id));
      return list.length ? list.filter((w) => (w.year || 0) >= 2018).length / list.length : 0.5;
    };
    const kindShare = (id) => {
      const list = WORKS.filter((w) => w.tags.includes(id));
      return list.length ? list.filter((w) => w.kind === m.kind).length / list.length : 0.5;
    };
    const recent = top.length ? top.reduce((x, t) => x + t.strength * yearShare(t.id), 0) / ws : 0.5;
    const fit = top.length ? top.reduce((x, t) => x + t.strength * kindShare(t.id), 0) / ws : 0.5;
    const demandSubs = [
      sub('readers', '読者の多さの目安', 0.45, readers, top.length ? `${top.map((t) => `${t.label} ${pct(TAGS[t.id].demand)}`).join('・')}（題材ごとの目安）` : '題材を読み取れないので、ふつうとして数えます',
        '読者の多い題材（恋愛・ミステリー・異世界・後宮など）と、自分の強みを組み合わせる手もあります。'),
      sub('recent', '近年も出ている題材', 0.15, clamp01(recent / 0.6),
        top.length ? `基準の人気作のうち2018年以降のもの ${Math.round(recent * 100)}%（${top.map((t) => t.label).join('・')}）` : '題材を読み取れないため、ふつうとして数えます',
        '同じ題材で近年も作品が出ているほど、いま読者がいる題材です（下の「基準にした人気作」で年を確かめられます）。'),
      sub('fit', '書き方と題材の相性', 0.15, clamp01(fit / 0.7),
        top.length ? `同じ題材の人気作のうち、${KIND_LABEL[m.kind]}のもの ${Math.round(fit * 100)}%` : '題材を読み取れないため、ふつうとして数えます',
        'いまの書き方（ライトノベル寄り／一般文芸寄り）と題材の組み合わせで売れた作品が少ない場合は、書き方か題材のどちらかを寄せる手もあります。'),
      sub('proven', '同じ題材の人気作', 0.25, proven, top.length ? `基準の人気作のうち同じ題材と近い題材：${top.map((t) => `${t.label} ${Math.round(same(t.id) * 10) / 10}作ぶん`).join('・')}（${light ? 'ライトノベル・Web 発' : '一般文芸'}は1作、もう一方の傾向は0.5作、近い題材は0.25作として数え、4作ぶんで満点）` : '題材を読み取れないので、ふつうとして数えます',
        '同じ傾向・同じ題材で売れた作品を読み、読者が何を楽しみにしているかを確かめましょう（下の「基準にした人気作」で題材ごとに見られます）。'),
    ];
    const demand = fromSubs(0, demandSubs);
    const demandDetail = top.length ? `${top.map((t) => t.label).join('・')}（読者の多い題材・人気作に多い題材ほど高い）` : '題材を読み取れないので、ふつうとして数えます';

    const n = novelty.score;
    const sweet = n <= 2 ? 0.3 : n < 6 ? ramp(n, 2, 6, 0.3, 1) : n <= 8 ? 1 : ramp(n, 8, 10, 1, 0.8);
    const sweetDetail = `奇抜さ ${n.toFixed(1)}点（6〜8点がいちばん売りやすい目安：低いと既視感、高すぎると読む人を選ぶ）`;
    // 読む人の入口：いちばんなじみのある題材（まったく新しい題材だけだと、手に取る理由が見えにくい）
    const known = top.length ? Math.max(...top.map((t) => TAGS[t.id].common)) : null;
    const sweetSubs = [
      sub('sweet', '奇抜さの程よさ', 0.8, sweet, sweetDetail,
        n < 6 ? '「よくある話」と思われないよう、ひとつ新しい要素を足しましょう。' : '新しすぎる所は、分かりやすい入口（なじみのある題材や関係）とセットにしましょう。'),
      sub('known', 'なじみのある入口', 0.2, known == null ? PRIOR : known >= 0.5 ? 1 : known >= 0.3 ? 0.7 : 0.4,
        known == null ? '題材を読み取れないため、ふつうとして数えます' : `いちばんなじみのある題材：${top.map((t) => t.label).join('・')}（なじみ ${pct(known)}）`,
        '新しい題材だけだと、読む人に手に取る理由が見えにくくなります。なじみのある題材や関係（学校・家族・恋愛など）をひとつ重ねましょう。'),
    ];
    const sweet2 = fromSubs(0, sweetSubs);

    const comp0 = m.whole ? clamp01(Math.sqrt(m.chars / m.goalTotal)) : 0.6 * clamp01(m.chars / 3000);
    const compDetail = m.whole ? `${m.chars.toLocaleString()}字（目標 ${m.goalTotal.toLocaleString()}字）` : `1話だけの採点（${m.chars.toLocaleString()}字）`;
    const lenSubs = [
      sub('total', '書けている量', 0.6, comp0, compDetail,
        '本にするには物語を最後まで書き上げることが必要です（目標の字数は「目標」で変えられます）。'),
      sub('chaplen', '1話の長さ', 0.15,
        !m.chapterCount ? 0.3 : m.chapterMean < 1000 ? 0.5 : m.chapterMean <= 5000 ? 1 : ramp(m.chapterMean, 5000, 10000, 1, 0.5),
        m.chapterCount ? `1話あたり約${m.chapterMean.toLocaleString()}字（2,000〜4,000字がスマートフォンで読みやすい目安）` : '300字以上の話がありません',
        '1話が長すぎると、途中で閉じられやすくなります。場面の切れ目で分けましょう。'),
      sub('count', '話数', 0.15,
        m.chapterCount >= 10 ? 1 : m.chapterCount >= 5 ? 0.8 : m.chapterCount >= 3 ? 0.6 : m.chapterCount >= 1 ? 0.4 : 0.2,
        `300字以上の話 ${m.chapterCount}話（10話以上で満点）`,
        '話数が増えるほど、投稿サイトでは読む人の目に触れます。短くてもいいので、続けて出しましょう。'),
      sub('even', '話ごとの長さのそろい', 0.1,
        m.chapterSpread == null ? PRIOR : ramp(m.chapterSpread, 0.3, 0.75, 1, 0),
        m.chapterSpread == null ? `300字以上の話が ${m.chapterCount}話（3話以上あるとき、そろいを見ます）`
          : `話の長さのばらつき ${Math.round(m.chapterSpread * 100)}%（30%くらいまでがそろっている目安）`,
        '1話の長さがそろっていると、読む人は「あと1話だけ」の見当をつけやすくなります。長すぎる話は2つに分けましょう。'),
    ];
    const comp = fromSubs(0, lenSubs);

    const parts = [
      part('fun', '面白さ', 0.3, fun.score / 10, `面白さ ${fun.score.toFixed(1)}点`, '「面白さ」の項目を伸ばすのが、いちばんの近道です。', null, true),
      part('hook', 'つかみ（冒頭・題名・あらすじ）', 0.15, hook, hookDetail,
        '題名とあらすじで「どんな話か」が一目で伝わるようにしましょう（作品名と、作品の「あらすじ」）。', 'alya', true, { subs: hookSubs }),
      part('demand', '題材の需要', 0.1, demand, demandDetail,
        '読者の多い題材（恋愛・ミステリー・異世界・後宮など）と、自分の強みを組み合わせる手もあります。', 'kusuriya', true, { subs: demandSubs }),
      part('sweet', '新しさの程よさ', 0.1, sweet2, sweetDetail,
        n < 6 ? '「よくある話」と思われないよう、ひとつ新しい要素を足しましょう。' : '新しすぎる所は、分かりやすい入口（なじみのある舞台や感情）で包みましょう。', n < 6 ? 'honzuki' : 'kagami', true, { subs: sweetSubs }),
      part('chara', '人物', 0.1, fun.chara, '面白さの「人物の立ち方」と同じ', '印象に残る主人公は、続きを読ませる一番の力です。', 'haruhi', true),
      part('read', '読みやすさ', 0.05, fun.read, '面白さの「読みやすさ・表記」と同じ', '読みやすさは、最後まで読んでもらう土台です。', null, true),
      part('length', '分量', 0.15, comp, compDetail, '本にするには物語を最後まで書き上げることが必要です（目標の字数は「目標」で変えられます）。', null, true,
        { subs: lenSubs }),
    ];
    return { score: total(parts), parts };
  }

  /** 似ている人気作（題材の重なりで選ぶ） */
  /**
   * 「近い題材」の表：同じ題材の人気作が少ないとき、ここに書いた題材の作品も参考に出す。
   * （どれも読んだ人が「この題材が好きなら、こちらも」と並べて語ることの多い組み合わせ）
   */
  const NEAR_TAGS = {
    isekai: ['fantasy', 'game', 'ability'],
    game: ['isekai', 'sf', 'ability'],
    ability: ['fantasy', 'sf', 'school'],
    deathgame: ['mystery', 'horror', 'ability'],
    loop: ['sf', 'mystery'],
    court: ['history', 'romance', 'society'],
    wa: ['history', 'horror', 'family'],
    nation: ['history', 'war', 'society'],
    crime: ['mystery', 'society'],
    sports: ['coming', 'school'],
    food: ['work', 'daily', 'family'],
    medical: ['work', 'society', 'illness'],
    illness: ['family', 'romance', 'medical'],
    music: ['coming', 'school', 'work'],
    war: ['history', 'nation', 'sf'],
    horror: ['mystery', 'wa', 'deathgame'],
    daily: ['family', 'work', 'food'],
  };

  /** 題材が近い人気作（同じ傾向の作品を先に。同じ題材が少ない題材では「近い題材」からも出す） */
  function similarWorks(m, limit) {
    const lim = Number.isFinite(limit) ? limit : 6;
    const st = m.tagStrength;
    // 近い題材を、半分の強さで数える
    const near = {};
    Object.keys(st).forEach((t) => {
      if ((st[t] || 0) < 0.25) return;
      (NEAR_TAGS[t] || []).forEach((u) => { if ((st[u] || 0) < 0.25) near[u] = Math.max(near[u] || 0, st[t] * 0.5); });
    });
    const list = WORKS.map((w) => {
      const shared = w.tags.filter((t) => (st[t] || 0) >= 0.25);
      const nearTags = shared.length ? [] : w.tags.filter((t) => near[t]);
      let s = shared.length
        ? shared.reduce((x, t) => x + st[t], 0) / Math.sqrt(w.tags.length)
        : nearTags.reduce((x, t) => x + near[t], 0) / Math.sqrt(w.tags.length);
      if ((shared.length || nearTags.length) && w.kind === m.kind) s += 0.15;
      if ((shared.length || nearTags.length) && m.multiNarrator && w.multi) s += 0.1;
      return {
        work: w, score: s,
        shared: shared.map((t) => TAGS[t].label),
        near: nearTags.map((t) => TAGS[t].label),
      };
    }).filter((x) => x.shared.length || x.near.length).sort((a, b) => b.score - a.score);
    // 同じ傾向（一般文芸／ライトノベル・Web 発）の作品を先に入れる
    const mine = list.filter((x) => x.work.kind === m.kind);
    const others = list.filter((x) => x.work.kind !== m.kind);
    const keep = Math.min(mine.length, Math.max(lim - 2, 3));
    return mine.slice(0, keep).concat(others.slice(0, Math.max(0, lim - keep)))
      .sort((a, b) => b.score - a.score).slice(0, lim);
  }

  const WORK_BY_ID = new Map(WORKS.map((w) => [w.id, w]));

  /** 伸ばすとよい所の参考作：その項目が良い（good）人気作のうち、題材と傾向が近いもの。なければ項目ごとの決まった作品 */
  function refWork(key, m, fallback) {
    const top = new Set(m.tags.filter((t) => t.strength >= 0.35).map((t) => t.id));
    let best = null;
    let bestS = -1;
    WORKS.forEach((w) => {
      if (!Array.isArray(w.good) || !w.good.includes(key)) return;
      const s = (w.tags.some((t) => top.has(t)) ? 2 : 0) + (w.kind === m.kind ? 1 : 0) + (w.anchor ? 0.5 : 0);
      if (s > bestS) { best = w; bestS = s; }
    });
    return best || (fallback ? WORK_BY_ID.get(fallback) : null) || null;
  }

  /**
   * 参考になりそうな作家：端末の中の人気作の一覧（WORKS）だけから選ぶ（通信はしない）。
   *   near：いま書いている題材と傾向が近い人（3人まで）
   *   gap ：いま点の低い項目が強い人（2人まで）
   *   wide：同じ傾向で、いまとは違う題材の人（1人）
   * 同じ作家は一度だけ。作家ごとに、一覧に入っているその人の作品を2作まで添える。
   */
  function authorPicks(m, tips, limit) {
    const lim = Number.isFinite(limit) ? Math.max(1, limit) : 6;
    const st = m.tagStrength || {};
    const strong = (m.tags || []).filter((t) => t.strength >= 0.3).map((t) => t.id);
    const byAuthor = new Map();
    WORKS.forEach((w) => {
      let a = byAuthor.get(w.author);
      if (!a) { a = { author: w.author, works: [], kinds: [], tags: [] }; byAuthor.set(w.author, a); }
      a.works.push(w);
      if (a.kinds.indexOf(w.kind) < 0) a.kinds.push(w.kind);
      (w.tags || []).forEach((t) => { if (a.tags.indexOf(t) < 0) a.tags.push(t); });
    });
    const authors = Array.from(byAuthor.values());
    const label = (t) => (TAGS[t] ? TAGS[t].label : t);
    // その作家の作品のうち、いまの傾向・題材・（あれば）項目に合うものから2作
    const pickWorks = (a, keys) => {
      const sc = (w) => ((keys || []).length ? (w.good || []).filter((g) => keys.indexOf(g) >= 0).length * 3 : 0)
        + (w.kind === m.kind ? 1 : 0)
        + ((w.tags || []).some((t) => strong.indexOf(t) >= 0) ? 2 : 0)
        + (w.anchor ? 0.5 : 0) + w.year / 100000;
      return a.works.slice().sort((x, y) => sc(y) - sc(x)).slice(0, 2)
        .map((w) => ({ id: w.id, title: w.title, author: w.author, year: w.year, label: w.label, kind: w.kind }));
    };
    const out = [];
    const used = new Set();
    const add = (a, reason, why, keys, tagIds) => {
      if (!a || used.has(a.author) || out.length >= lim) return;
      used.add(a.author);
      out.push({ author: a.author, reason, why, tags: (tagIds || []).map(label), works: pickWorks(a, keys) });
    };
    // ① 題材と傾向が近い人
    const near = authors.map((a) => {
      const shared = a.tags.filter((t) => strong.indexOf(t) >= 0);
      return {
        a,
        shared,
        s: shared.reduce((x, t) => x + (st[t] || 0), 0) + (a.kinds.indexOf(m.kind) >= 0 ? 0.4 : 0)
          + Math.min(0.3, 0.15 * (a.works.length - 1)),
      };
    }).filter((x) => x.shared.length).sort((x, y) => y.s - x.s);
    near.slice(0, 3).forEach((x) => {
      const names = x.shared.slice(0, 2).map(label).join('・');
      add(x.a, 'near', `いま書いている題材（${names}）に近い作品を書いている人です。同じ題材で、どこを見せ場にしているかを読み取れます。`,
        null, x.shared.slice(0, 3));
    });
    // ② いま点の低い項目が強い人
    const keys = [];
    (tips || []).forEach((t) => { if (t.key && keys.indexOf(t.key) < 0) keys.push(t.key); });
    keys.slice(0, 3).forEach((key) => {
      if (out.filter((x) => x.reason === 'gap').length >= 2) return;
      const tip = (tips || []).filter((t) => t.key === key)[0] || {};
      const cand = authors.map((a) => {
        const hit = a.works.filter((w) => (w.good || []).indexOf(key) >= 0);
        return {
          a,
          hit,
          s: hit.length + (a.kinds.indexOf(m.kind) >= 0 ? 0.5 : 0)
            + (hit.some((w) => (w.tags || []).some((t) => strong.indexOf(t) >= 0)) ? 1 : 0),
        };
      }).filter((x) => x.hit.length && !used.has(x.a.author)).sort((x, y) => y.s - x.s)[0];
      if (cand) add(cand.a, 'gap', `いま点の低い「${tip.label || ''}」が強い人です。その作り方を見ると、同じ所を直しやすくなります。`, [key]);
    });
    // ③ 同じ傾向で、いまとは違う題材の人
    const wide = authors.filter((a) => !used.has(a.author) && a.kinds.indexOf(m.kind) >= 0
      && !a.tags.some((t) => strong.indexOf(t) >= 0))
      .sort((x, y) => y.works.length - x.works.length || y.works[0].year - x.works[0].year)[0];
    if (wide) {
      add(wide, 'wide', `同じ傾向（${KIND_LABEL[m.kind]}）で、いまとは違う題材を書いている人です。書き方の幅を広げたいときの参考に。`,
        null, wide.tags.slice(0, 2));
    }
    return out;
  }

  /** 「項目：細かい項目」の名前（項目名のかっこ書きは省く。同じ名前なら一つだけ） */
  function subLabel(p, s) {
    const head = p.label.replace(/（[^（）]*）$/, '');
    return !s || s.label === head || s.label === p.label ? head : `${head}：${s.label}`;
  }

  /** 細かい項目の「伸びしろ」：良い所は配点のうち取れていない分、減点の所は引かれた分 */
  const gapOf = (s) => (s.neg ? s.w * s.v : s.w * (1 - s.v));

  /** 作品を採点する。opts.chapterId で1話だけ */
  function score(project, opts) {
    opts = opts || {};
    const m = measure(project || {}, opts);
    const fun = scoreFun(m);
    const novelty = scoreNovelty(m);
    const market = scoreMarket(m, fun, novelty);
    // 「売れるか」の面白さ・人物・読みやすさは、面白さの項目と同じなので、伸ばす所・良い所には出さない
    const all = [].concat(fun.parts.map((p) => ({ axis: 'fun', p })), novelty.parts.map((p) => ({ axis: 'novelty', p })), market.parts.filter((p) => !['fun', 'chara', 'read'].includes(p.key)).map((p) => ({ axis: 'market', p })));

    // 伸ばすとよい所：項目ごとに、いちばん伸びしろの大きい細かい項目を選び、伸びしろ×重みの大きい順に5つ（割り引く前の値で選ぶ）
    const cands = [];
    all.forEach(({ axis, p }) => {
      if (!p.tip || p.raw >= 0.75) return;
      let best = null;
      p.subs.forEach((s) => {
        if (s.alt || !s.tip) return;
        const g = gapOf(s);
        if (g > 0.001 && (!best || g > best.g)) best = { s, g };
      });
      const gain = p.weight * (best ? Math.min(best.g, 1 - p.raw) : 1 - p.raw);
      if (p.raw < 0.6 || gain >= 0.04) cands.push({ axis, p, s: best ? best.s : null, gain });
    });
    const tips = cands.sort((a, b) => b.gain - a.gain).slice(0, 5).map((x) => {
      const w = refWork(x.p.key, m, x.p.ref);
      return {
        axis: x.axis, key: x.p.key, sub: x.s ? x.s.key : '', label: subLabel(x.p, x.s),
        text: x.s && x.s.tip ? x.s.tip : x.p.tip, detail: x.s ? x.s.detail : x.p.detail,
        ref: w ? { id: w.id, title: w.title, why: w.why } : null,
      };
    });

    // 良いところ：よくできている細かい項目（配点の大きいものから4つ）
    const strong = [];
    all.forEach(({ axis, p }) => {
      if (p.subs.length) {
        p.subs.forEach((s) => { if (!s.neg && !s.alt && s.w >= 0.15 && s.v >= 0.85) strong.push({ axis, label: subLabel(p, s), detail: s.detail, s: p.weight * s.w * s.v }); });
      } else if (p.raw >= 0.75) strong.push({ axis, label: p.label, detail: p.detail, s: p.weight * p.raw });
    });
    const strengths = strong.sort((a, b) => b.s - a.s).slice(0, 4).map((x) => ({ axis: x.axis, label: x.label, detail: x.detail }));

    const confidence = m.chars < 5000 ? 'low' : m.chars < FULL_CHARS ? 'medium' : 'high';
    const notes = [];
    if (m.reliability < 1) notes.push(`短い文章は良さを確かめきれないため、${FULL_CHARS.toLocaleString()}字に届くまで、良い点を割り引いて数えています（今は${Math.round(m.reliability * 100)}%）。`);
    if (!m.chars) notes.push('本文がまだありません。');
    const parts = { fun: fun.parts, novelty: novelty.parts, market: market.parts };
    const items = [].concat(fun.parts, novelty.parts, market.parts).reduce((x, p) => x + (p.subs.length || 1), 0);
    return {
      version: 2,
      at: Date.now(),
      scope: opts.chapterId ? 'chapter' : 'all',
      chars: m.chars,
      chapters: m.chapters,
      kind: m.kind,
      kindLabel: KIND_LABEL[m.kind],
      confidence,
      scores: { fun: fun.score, novelty: novelty.score, market: market.score },
      verdict: verdict(market.score),
      parts,
      items,
      tags: m.tags,
      tropes: m.tropes,
      similar: similarWorks(m).map((x) => ({ id: x.work.id, title: x.work.title, author: x.work.author, year: x.work.year, label: x.work.label, shared: x.shared, near: x.near, kind: x.work.kind, why: x.work.why, facts: x.work.facts, src: x.work.src })),
      tips,
      authors: authorPicks(m, tips, 6),
      strengths,
      notes,
      metrics: m,
    };
  }

  /**
   * AI の採点に一緒に送る人気作：物差しにする作品（anchor）と、端末の採点で読み取った題材が近い作品（limit 作まで）。
   * 全部を送ると長くなりすぎる（料金がかさむ）ので、しぼって送る
   */
  function aiWorks(result, limit) {
    const lim = Number.isFinite(limit) ? Math.max(0, limit) : 25;
    const st = (result && result.metrics && result.metrics.tagStrength) || {};
    const kind = result && result.kind;
    // 近い題材も半分の強さで数える（同じ題材の作品が少ない題材でも、近い作品が送られるように）
    const near = {};
    Object.keys(st).forEach((t) => {
      if ((st[t] || 0) < 0.25) return;
      (NEAR_TAGS[t] || []).forEach((u) => { if ((st[u] || 0) < 0.25) near[u] = Math.max(near[u] || 0, st[t] * 0.5); });
    });
    const rest = WORKS.map((w, i) => ({ w, i })).filter((x) => !x.w.anchor).map((x) => ({
      w: x.w, i: x.i,
      s: x.w.tags.reduce((a, t) => a + (st[t] || 0) + (near[t] || 0), 0) / Math.sqrt(x.w.tags.length) + (x.w.kind === kind ? 0.15 : 0),
    })).sort((a, b) => b.s - a.s || a.i - b.i).slice(0, lim).map((x) => x.w);
    return WORKS.filter((w) => w.anchor).concat(rest);
  }

  const THRESHOLD = 5;
  /** 「売れるか」の点から判定（5.0点以上で売れる可能性あり） */
  function verdict(market) {
    const v = Number(market);
    const ok = Number.isFinite(v) && v >= THRESHOLD;
    return { ok, label: ok ? '売れる可能性あり' : 'まだ「売れる可能性あり」に届いていません', gap: ok ? 0 : Math.round((THRESHOLD - (Number.isFinite(v) ? v : 0)) * 10) / 10 };
  }

  // ───── AI（Claude）の採点結果を、保存・表示できる形にそろえる（長さを切り、数を0〜10に収める） ─────
  const TITLES = new Set(WORKS.map((w) => w.title));
  const AXES = { fun: '面白さ', novelty: '奇抜さ', market: '売れるか' };
  function sanitizeAi(r) {
    if (!r || typeof r !== 'object') return null;
    const s = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, n) : '');
    const list = (v, k, n) => (Array.isArray(v) ? v.map((x) => s(x, n)).filter(Boolean).slice(0, k) : []);
    const ax = (o) => {
      const v = o && typeof o === 'object' && o.score !== null && o.score !== '' ? Number(o.score) : NaN;
      return Number.isFinite(v) ? { score: round1(v), reason: s(o.reason, 800) } : null;
    };
    const out = { fun: ax(r.fun), novelty: ax(r.novelty), market: ax(r.market) };
    if (!out.fun || !out.novelty || !out.market) return null;
    return Object.assign(out, {
      at: Number.isFinite(+r.at) && +r.at > 0 ? +r.at : Date.now(),
      scope: r.scope === 'chapter' ? 'chapter' : 'all',
      chapter: s(r.chapter, 80),
      chars: Number.isFinite(+r.chars) ? Math.max(0, Math.round(+r.chars)) : 0,
      logline: s(r.logline, 200),
      strengths: list(r.strengths, 6, 300),
      weaknesses: list(r.weaknesses, 6, 300),
      advice: list(r.advice, 8, 400),
      similar: (Array.isArray(r.similar) ? r.similar : []).filter((x) => x && typeof x === 'object' && TITLES.has(x.title)).slice(0, 3).map((x) => ({ title: x.title, why: s(x.why, 300) })),
      target: s(r.target, 300),
      confidence: ['low', 'medium', 'high'].includes(r.confidence) ? r.confidence : 'medium',
      note: s(r.note, 400),
    });
  }

  NS.Scoring = { WORKS, TAGS, TROPES, THRESHOLD, FULL_CHARS, CURVE, AXES, REASON_GROUPS, score, measure, verdict, round1, sanitizeAi, aiWorks, splitFacts, reasonsOf, authorPicks, KIND_LABEL };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
