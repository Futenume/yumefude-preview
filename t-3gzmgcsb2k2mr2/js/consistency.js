if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 設定矛盾チェック（ルールベース）
 * 設定資料（人物・場所・用語・世界観ルール）と本文を照らし合わせ、
 * 名前の表記ゆれ・一人称・呼び方・外見・年齢・退場後の登場・世界観NGワードなどを検出する。
 */
(function (NS) {
  'use strict';
  const T = NS.Text;

  const RULES = [
    { id: 'ng-word', name: '世界観NGワード', severity: 'warning', default: true, fix: true,
      desc: '設定資料の「世界観ルール」に登録した、作中に存在しない言葉を検出します。台詞は常に、地の文は語り手（一人称・三人称・神視点）に合わせてチェックします。' },
    { id: 'world', name: '世界観ルール（通貨・単位・暦・文明）', severity: 'warning', default: true, fix: true,
      desc: '設定資料の「世界観ルール」で決めた通貨・単位・暦・文明の水準に合わない言葉（メートル・〇円・月曜日・電話など）を検出し、この世界の言い方に換算した言い換えを提案します。' },
    { id: 'name-variant', name: '固有名詞の表記ゆれ', severity: 'error', default: true, fix: true,
      desc: '「斎藤／斉藤」「ヴァイス／バイス」など、登録名と表記が違う固有名詞を検出します。' },
    { id: 'first-person', name: '一人称の食い違い', severity: 'warning', default: true,
      desc: '台詞の話者を推定し、設定した一人称と違う一人称を検出します。' },
    { id: 'calls', name: '呼び方の食い違い', severity: 'info', default: true,
      desc: '人物同士の「呼び方」設定と違う呼び方をしている台詞を検出します。' },
    { id: 'appearance', name: '外見の食い違い（髪・瞳）', severity: 'warning', default: true,
      desc: '設定した髪色・瞳の色と違う描写を検出します。' },
    { id: 'age', name: '年齢の食い違い', severity: 'info', default: true,
      desc: '設定年齢と違う「〇歳」の表記を検出します。' },
    { id: 'size', name: '生物の大きさの食い違い', severity: 'info', default: true,
      desc: '「全長十メートルの黒竜」のような大きさの描写が、設定資料の生物の全長・高さ・翼の幅と大きく違うときに知らせます（この世界の単位も換算します）。' },
    { id: 'timeline', name: '登場範囲の食い違い', severity: 'warning', default: true,
      desc: '退場（死亡）したはずの人物の発言や、初登場前の発言を検出します。' },
    { id: 'cross-person', name: '人物の設定との食い違い', severity: 'warning', default: true,
      desc: '誕生日・身長・左右のちがい・髪形・家族・出身・職業・性格・好ききらい・できないこと・人との関係などが、人物の設定と違うときに知らせます。' },
    { id: 'cross-thing', name: '場所・用語・組織・生物の食い違い', severity: 'warning', default: true,
      desc: '方角・かかる日数・人口・天気・色・数・制約・拠点・食べもの・すみか・弱点などが、設定と違うときに知らせます。' },
    { id: 'cross-world', name: '世界の決まりとの食い違い', severity: 'warning', default: true,
      desc: '魔法や宗教の決まり・物の値段・一年の月の数・月や太陽の数・気温や空気などが、世界観ルールと違うときに知らせます。' },
    { id: 'pov-inside', name: '視点人物以外の心の中', severity: 'warning', default: true,
      desc: '三人称の一元視点・多元視点では、いま寄り添っている人（視点人物）以外の心の中は、地の文に書きません。ほかの人の「思った」「内心」などを見つけて知らせます。神視点と一人称では調べません。' },
    { id: 'pov-scene', name: '場面ごとの視点人物', severity: 'info', default: true,
      desc: '場面の途中や、話の中で視点人物が変わっているときに知らせます。三人称・多元視点では、場面や章の区切りで切り替えるのが決まりです。' },
    { id: 'cross-time', name: '年表との食い違い', severity: 'warning', default: true,
      desc: '出来事の年月・何年前か・続いた長さ・時間の進み方などが、年表と違うときに知らせます。' },
  ];
  const RULE_MAP = {};
  RULES.forEach((r) => { RULE_MAP[r.id] = r; });

  const HONORIFICS = ['お兄ちゃん', 'お姉ちゃん', '兄ちゃん', '姉ちゃん', '兄さん', '姉さん', 'にいさん', 'ねえさん', 'さん', 'くん', '君', 'ちゃん',
    '様', 'さま', '殿', 'どの', '先輩', '先生', 'せんせい', '氏', 'たん', 'っち', '兄', '姉', '卿', '嬢', '師匠', '陛下', '殿下', '閣下'];
  const RE_HONORIFIC = new RegExp('^(?:' + HONORIFICS.slice().sort((a, b) => b.length - a.length).map(T.escapeRegExp).join('|') + ')');

  // ───── 一人称 ─────
  const PRONOUN_FAMILIES = [
    { key: '俺様', forms: ['俺様', 'オレ様', 'おれ様'] },
    { key: '私', forms: ['私', 'わたし', 'ワタシ', 'わたくし', 'ワタクシ'] },
    { key: 'あたし', forms: ['あたし', 'アタシ'] },
    { key: 'あたい', forms: ['あたい', 'アタイ'] },
    { key: '僕', forms: ['僕', 'ぼく', 'ボク'] },
    { key: '俺', forms: ['俺', 'おれ', 'オレ'] },
    { key: '儂', forms: ['儂', 'わし', 'ワシ'] },
    { key: '我', forms: ['我', 'われ', 'ワレ'], weak: true },
    { key: '吾輩', forms: ['吾輩', '我輩', 'わがはい', 'ワガハイ'] },
    { key: '拙者', forms: ['拙者'] },
    { key: '某', forms: ['某', 'それがし'], weak: true },
    { key: '小生', forms: ['小生'] },
    { key: 'わらわ', forms: ['わらわ', '妾'] },
    { key: '余', forms: ['余'], weak: true },
    { key: '朕', forms: ['朕'] },
    { key: 'おいら', forms: ['おいら', 'オイラ'] },
    { key: 'うち', forms: ['うち', 'ウチ'], weak: true },
    { key: '自分', forms: ['自分'], weak: true },
  ];
  const PRONOUN_INDEX = {};
  PRONOUN_FAMILIES.forEach((f) => f.forms.forEach((form) => { PRONOUN_INDEX[form] = f; }));
  const FOLLOW = '(?=[はがのをにもとへでやっ、。！？!?…―─」』\\s\\u3000ねよさだ]|たち|達|ら|ども|$)';
  function pronounPattern(form) {
    let core;
    if (/^[一-鿿]/.test(form)) core = '(?<![\\u4E00-\\u9FFF々])' + form;
    else if (/^[ァ-ヴ]/.test(form)) core = '(?<![ァ-ヴー])' + form + '(?![ァ-ヴー])';
    else core = '(?<![ぁ-ん])' + form;
    if (form === '我') core += '(?!に返)';
    if (/様$/.test(form)) return core;
    return core + FOLLOW;
  }
  const RE_PRONOUN = new RegExp(
    Object.keys(PRONOUN_INDEX).sort((a, b) => b.length - a.length).map((f) => '(?:' + pronounPattern(f) + ')').join('|'),
    'g'
  );

  function parsePronounSetting(v) {
    const out = new Set();
    String(v || '').split(/[\/／、,，・\s　（）()]+/).forEach((tok) => {
      if (!tok) return;
      const fam = PRONOUN_INDEX[tok];
      if (fam) out.add(fam.key);
      else out.add('raw:' + tok);
    });
    return out;
  }

  // ───── 色 ─────
  const COLORS = [
    ['黒', ['漆黒', '真っ黒', '黒', 'ブラック', '濡れ羽', '濡羽', '烏羽']],
    ['白', ['純白', '真っ白', '白', 'ホワイト', '雪色']],
    ['銀', ['白銀', '銀', 'シルバー', 'プラチナ']],
    ['金', ['黄金', '金', 'こがね', 'ブロンド', 'ゴールド', '蜂蜜色', 'はちみつ色']],
    ['茶', ['焦げ茶', 'こげ茶', '茶', '栗色', '亜麻色', '鳶色', 'とび色', 'ブラウン', '褐色', '胡桃色']],
    ['赤', ['真紅', '深紅', '紅', '赤', '朱', '緋', '茜', '臙脂', 'ワインレッド', 'レッド', 'ルビー', '紅玉']],
    ['青', ['群青', '紺碧', '紺', '藍', '蒼', '青', '碧', '空色', '水色', '瑠璃', 'サファイア', 'ブルー', 'アクアマリン']],
    ['緑', ['翡翠', '翠', '緑', '碧', 'エメラルド', '若草', '新緑', 'グリーン', '深緑', '萌黄']],
    ['紫', ['紫', '菫', 'すみれ色', '藤色', 'アメジスト', 'バイオレット', 'パープル', '葡萄色', 'ラベンダー']],
    ['灰', ['灰', '鈍色', '鼠色', 'グレー', 'グレイ', '鉛色']],
    ['桃', ['桃色', '桜色', 'ピンク', '薄紅', '珊瑚']],
    ['黄', ['黄', '山吹', 'レモン色', 'イエロー']],
    ['琥珀', ['琥珀', 'アンバー', '鼈甲', 'べっこう']],
    ['橙', ['橙', 'オレンジ', '蜜柑色', '柑子色']],
  ];
  /** もので言う色：「夕焼け色」「夕焼けの色」「夕焼けのような色」 */
  const LIKE_COLORS = { 赤: '夕焼け 夕日 夕陽 炎 血', 橙: '夕焼け 夕日 夕陽 炎', 黒: '墨 夜 闇', 白: '雪', 青: '空 海', 緑: '若葉 海', 紫: '葡萄 すみれ', 桃: '桜 桃' };
  COLORS.forEach(([g, words]) => String(LIKE_COLORS[g] || '').split(' ').filter(Boolean).forEach((x) => ['色', 'の色', 'のような色', 'みたいな色'].forEach((t) => { if (!words.includes(x + t)) words.push(x + t); })));
  const COLOR_WORDS = {};
  COLORS.forEach(([g, words]) => words.forEach((w) => {
    (COLOR_WORDS[w] = COLOR_WORDS[w] || new Set()).add(g);
  }));
  const RE_COLOR = new RegExp(Object.keys(COLOR_WORDS).sort((a, b) => b.length - a.length).map(T.escapeRegExp).join('|'), 'g');
  const COLOR_EXCLUDE = ['金属', '金具', '金貨', '金額', '金庫', '金銭', '金曜', 'お金', '青年', '青春', '赤ん', '紅茶', 'お茶', '喫茶', '抹茶',
    '茶碗', '茶屋', '茶会', '緑茶', '白紙', '白状', '白昼', '黒幕', '灰皿', '黄昏', '真っ赤な嘘', '赤の他人', '白黒', '紺色の制服'];
  const COMPAT = [['白', '銀'], ['金', '黄'], ['琥珀', '金'], ['琥珀', '茶'], ['琥珀', '橙'], ['黒', '灰']];
  function colorGroupsIn(s) {
    const out = new Set();
    RE_COLOR.lastIndex = 0;
    let m;
    while ((m = RE_COLOR.exec(s)) !== null) COLOR_WORDS[m[0]].forEach((g) => out.add(g));
    return out;
  }
  function compatible(found, setting) {
    for (const f of found) {
      if (setting.has(f)) return true;
      for (const [x, y] of COMPAT) {
        if ((f === x && setting.has(y)) || (f === y && setting.has(x))) return true;
      }
    }
    return false;
  }

  // ───── 異体字・誤変換しやすい字 ─────
  const KANJI_VARIANTS = {
    '斎': '斉齋齊', '斉': '斎齋齊', '齋': '斎斉', '辺': '邊邉', '邊': '辺邉', '邉': '辺邊', '沢': '澤', '澤': '沢',
    '浜': '濱', '濱': '浜', '島': '嶋嶌', '嶋': '島', '崎': '﨑嵜碕', '﨑': '崎', '高': '髙', '髙': '高', '竜': '龍', '龍': '竜',
    '桜': '櫻', '櫻': '桜', '国': '國', '國': '国', '広': '廣', '廣': '広', '真': '眞', '眞': '真', '恵': '惠', '惠': '恵',
    '栄': '榮', '実': '實', '寿': '壽', '徳': '德', '富': '冨', '冨': '富', '藤': '籐', '籐': '藤', '堀': '掘', '掘': '堀',
    '瀬': '瀨', '祐': '佑裕', '佑': '祐裕', '裕': '祐佑', '輔': '介助', '介': '輔助', '助': '介輔', '弥': '彌', '彌': '弥',
    '遥': '遙', '遙': '遥', '凛': '凜', '凜': '凛', '剣': '劍剱劔', '黒': '黑', '円': '圓', '亜': '亞', '智': '知', '知': '智',
    '奈': '菜那', '菜': '奈', '那': '奈', '綾': '彩', '彩': '綾', '涼': '凉', '晃': '光', '光': '晃', '伸': '信', '信': '伸',
    '一': '壱', '壱': '一', '嵐': '蘭', '蘭': '嵐', '響': '晌', '沙': '紗砂', '紗': '沙', '玲': '怜', '怜': '玲', '陽': '暘',
  };

  function normKana(s) {
    return s.replace(/ヴァ/g, 'バ').replace(/ヴィ/g, 'ビ').replace(/ヴェ/g, 'ベ').replace(/ヴォ/g, 'ボ').replace(/ヴ/g, 'ブ')
      .replace(/[ァィゥェォャュョヮ]/g, (c) => ({ 'ァ': 'ア', 'ィ': 'イ', 'ゥ': 'ウ', 'ェ': 'エ', 'ォ': 'オ', 'ャ': 'ヤ', 'ュ': 'ユ', 'ョ': 'ヨ', 'ヮ': 'ワ' }[c]))
      .replace(/[ー・＝=\s　ッ]/g, '').replace(/ヂ/g, 'ジ').replace(/ヅ/g, 'ズ');
  }

  function levenshtein(a, b) {
    if (a === b) return 0;
    const m = a.length;
    const n = b.length;
    if (Math.abs(m - n) > 2) return 3;
    let prev = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      const cur = [i];
      for (let j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }

  const LOANWORDS = new Set(('ドア テーブル ベッド カーテン コーヒー ミルク パン ケーキ チョコ チョコレート ジュース ビール ワイン グラス カップ スプーン フォーク ナイフ ' +
    'テレビ ラジオ スマホ スマートフォン パソコン メール メッセージ ニュース ゲーム アニメ マンガ カメラ ノート ペン ボールペン シャツ スカート ズボン コート ' +
    'ジャケット セーター ブーツ スニーカー ポケット バッグ カバン リュック ハンカチ タオル シャワー トイレ キッチン リビング ソファ ソファー クッション ランプ ' +
    'ライト スイッチ エレベーター ビル マンション アパート ホテル レストラン カフェ コンビニ スーパー デパート バス タクシー トラック バイク ボート ' +
    'ホーム ベンチ ポスト ページ メモ リスト データ システム プログラム コンピュータ コンピューター エネルギー パワー スピード タイミング チャンス ピンチ ' +
    'ミス リズム メロディ メロディー ピアノ ギター ドラム ダンス スポーツ サッカー テニス ボール チーム メンバー クラス グループ リーダー キャプテン ' +
    'マネージャー スタッフ サービス イベント パーティー パーティ プレゼント カード チケット ポイント レベル スキル ステータス モンスター ドラゴン スライム ' +
    'ゴブリン オーク エルフ ドワーフ ギルド クエスト ダンジョン アイテム ポーション スクロール ソード シールド アーマー マジック ゴーレム ヒーロー ヒロイン ' +
    'ストーリー シーン ラスト スタート ゴール ライン ルール ゲート ドラマ ファン アイドル プロ イメージ ショック ストレス トラブル プレッシャー ペース ' +
    'ルート コース エリア ゾーン スペース サイズ カラー ピンク オレンジ グレー ブルー グリーン レッド ホワイト ブラック ゴールド シルバー ブラウン ' +
    'ハート キス デート ジョーク センス マナー ルーム ベランダ フロア ロビー カウンター ガラス プラスチック コンクリート ロープ チェーン ハンマー ' +
    'アクセサリー ネックレス ピアス リボン スカーフ マスク メガネ サングラス ヘルメット タバコ ライター ガス エンジン ハンドル ブレーキ タイヤ ' +
    'シート ベルト ロック キー ネット インターネット サイト アプリ ボタン ウィンドウ モニター スクリーン ポスター ステージ ライブ コンサート ショー ' +
    'チャイム ベル サイレン アラーム ノック カーペット マット パジャマ シーツ クローゼット ナイト モード タイプ ケース パターン ポーズ サイン ' +
    'ストップ ジャンプ ダメージ ヒット ミッション ターゲット チェック セット ピース マップ ルーン ブレス ブレード ランク ギア ハンター ソロ ペア ' +
    'ウイルス ワクチン ベテラン ゲスト ホスト オーナー マスター ボス プリンセス プリンス クイーン キング ナイフ ピストル ライフル スナイパー ' +
    'シャッター ガード タワー ホール ロビー トンネル ルーキー ジム プール ビーチ リゾート テント キャンプ ハイキング ランチ ディナー スープ サラダ ' +
    'ステーキ パスタ ピザ アイス クッキー キャンディ チーズ バター ソース ハム ソーセージ ベーコン トマト レモン メロン バナナ リンゴ イチゴ').split(/\s+/));

  function isKatakana(s) {
    return /^[ァ-ヴー・]+$/.test(s);
  }

  /** 設定資料から名前の索引を作る */
  /** 世界観ルールのお金を、用語として名前の一覧に加える（表記ゆれの検出・未登録の候補から外すため） */
  function coinEntries(rules, entries) {
    const units = rules && rules.currency && rules.currency.units;
    if (!units || !units.length) return [];
    const have = new Set((entries || []).map((e) => e && e.name));
    return units.filter((u) => u && u.name && u.name.trim().length >= 2 && !have.has(u.name.trim())).map((u, i) => ({
      id: 'coin-' + i, type: 'term', name: u.name.trim(), reading: u.reading || '', aliases: [], fields: { kind: 'お金' }, custom: [], relations: [], appear: {}, notes: '', virtual: true,
    }));
  }

  function buildNameIndex(entries) {
    const forms = new Map(); // form -> [entryId]
    const byId = {};
    (entries || []).forEach((e) => {
      if (!e || !e.name) return;
      byId[e.id] = e;
      const set = new Set();
      const full = e.name.trim();
      const compact = full.replace(/[\s　]/g, '');
      if (compact) set.add(compact);
      const parts = full.split(/[\s　・＝=]+/).filter(Boolean);
      // 姓・名に分けた形も登録（1文字の名は漢字のみ。前後が漢字でない場合だけ一致させる）
      if (parts.length > 1) parts.forEach((p) => { if (p.length >= 2 || /^[\u4E00-\u9FFF々]$/.test(p)) set.add(p); });
      if (/・|＝/.test(compact)) set.add(compact.replace(/[・＝=]/g, ''));
      (e.aliases || []).forEach((al) => {
        const a2 = String(al || '').trim();
        if (a2) set.add(a2.replace(/[\s　]/g, ''));
      });
      set.forEach((f) => {
        if (!forms.has(f)) forms.set(f, []);
        if (forms.get(f).indexOf(e.id) < 0) forms.get(f).push(e.id);
      });
    });
    const list = Array.from(forms.keys()).sort((a, b) => b.length - a.length);
    let re = null;
    if (list.length) {
      re = new RegExp(list.map((f) => {
        const ef = T.escapeRegExp(f);
        if (isKatakana(f)) return '(?<![ァ-ヴー])' + ef + '(?![ァ-ヴー])';
        if (/^[ぁ-ん]+$/.test(f)) return (f.length > 2 ? '(?:(?<![ぁ-ん])|(?<=ない|った|いた|した|れた|きた|えた|んだ|いる|する|れる|てる|きな|うな|いな))' : '(?<![ぁ-ん])') + ef + '(?=[はがのをにもとへでやっさくちねよ、。！？!?…」』\\s\\u3000]|$)';
        if (f.length === 1) return '(?<![\\u4E00-\\u9FFF々])' + ef + '(?![\\u4E00-\\u9FFF々])';
        return ef;
      }).join('|'), 'g');
    }
    const normKanaMap = new Map();
    list.forEach((f) => { if (isKatakana(f) && !normKanaMap.has(normKana(f))) normKanaMap.set(normKana(f), f); });
    return { forms, list, re, byId, normKanaMap };
  }

  function findMentions(masked, index) {
    const out = [];
    if (!index.re) return out;
    index.re.lastIndex = 0;
    let m;
    while ((m = index.re.exec(masked)) !== null) {
      const ids = index.forms.get(m[0]) || [];
      out.push({ start: m.index, end: m.index + m[0].length, form: m[0], ids, entryId: ids.length === 1 ? ids[0] : null });
    }
    return out;
  }

  /**
   * 位置で並んだ言及の並び（findMentions の結果とその一部。左から順に探すので、位置の順に並び、重ならない）の中で、
   * start が s0 以上の最初の番号（二分探索。台詞ごと・文ごとに全部の言及を見ない：長い話で遅くならないように）
   */
  function firstFrom(list, s0) {
    let lo = 0;
    let hi = list.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].start < s0) lo = mid + 1; else hi = mid;
    }
    return lo;
  }
  /** start が s0 以上で、end が e1 以下の言及（並びは元のまま） */
  function mentionsIn(list, s0, e1) {
    const out = [];
    for (let i = firstFrom(list, s0); i < list.length && list[i].start < e1; i++) if (list[i].end <= e1) out.push(list[i]);
    return out;
  }
  /** start がちょうど pos の言及（なければ undefined） */
  function mentionAt(list, pos) {
    const i = firstFrom(list, pos);
    return i < list.length && list[i].start === pos ? list[i] : undefined;
  }

  /** 名前の後ろの敬称を含めた終端と、その直後の文字 */
  function afterName(masked, end) {
    const rest = masked.slice(end, end + 8);
    const h = rest.match(RE_HONORIFIC);
    const e2 = end + (h ? h[0].length : 0);
    return { end: e2, next: masked[e2] || '', honorific: h ? h[0] : '' };
  }

  // 設定資料にない「別の主語」（彼女が・少年は・僕が など）。これが間にあると、話者を名前から推定しない
  const RE_OTHER_SUBJECT = /(?:彼女|彼|あいつ|こいつ|そいつ|奴|やつ|少女|少年|男|女|老人|老婆|子供|子ども|誰か|皆|みんな|二人|全員|俺|僕|私|わたし|あたし|おれ|ぼく|自分)(?:たち|達|ら)?[はがも]/;

  /** 台詞の話者を推定する */
  function attributeSpeakers(a, mentions) {
    const m = a.masked;
    const out = [];
    const narrMentions = mentions.filter((x) => !a.inDialogue[x.start] && x.entryId);
    // 台詞のある行・行ごとの文（台詞ごとに全部の台詞・文を見ない）
    const dlgParas = new Set(a.dialogues.map((x) => x.para));
    const sentsByPara = new Map();
    a.sentences.forEach((x) => { if (!sentsByPara.has(x.para)) sentsByPara.set(x.para, []); sentsByPara.get(x.para).push(x); });
    a.dialogues.forEach((d, di) => {
      const para = a.paragraphs[d.para];
      let prevEnd = para.start;
      for (let k = di - 1; k >= 0; k--) {
        if (a.dialogues[k].para !== d.para) break;
        prevEnd = a.dialogues[k].end;
        break;
      }
      let speaker = null;
      let method = null;
      // (a) 台本形式：太郎「……」
      const beforeTrim = m.slice(prevEnd, d.start).replace(/[\s　:：]/g, '');
      const pre = mentionsIn(narrMentions, prevEnd, d.start);
      if (beforeTrim && pre.length === 1 && beforeTrim === pre[0].form) {
        speaker = pre[0].entryId;
        method = 'prefix';
      }
      // (b) 台詞の後：「……」と太郎は言った
      if (!speaker && d.closed) {
        let stop = para.end;
        const nextQ = m.slice(d.end, para.end).search(/[「『]/);
        if (nextQ >= 0) stop = Math.min(stop, d.end + nextQ);
        const nextP = m.slice(d.end, para.end).search(/。/);
        if (nextP >= 0) stop = Math.min(stop, d.end + nextP + 1);
        const after = m.slice(d.end, stop);
        if (/^(?:と|って|、と|とだけ|という)/.test(after)) {
          const cands = [];
          for (let i = firstFrom(narrMentions, d.end); i < narrMentions.length && narrMentions[i].start < d.end + 24; i++) if (narrMentions[i].end <= stop) cands.push(narrMentions[i]);
          for (const c of cands) {
            // 「……」と彼女が言うと、太郎は頷いた → 話者は太郎ではない
            if (RE_OTHER_SUBJECT.test(m.slice(d.end, c.start))) break;
            const an = afterName(m, c.end);
            if (/[はがも]/.test(an.next)) { speaker = c.entryId; method = 'after'; break; }
          }
        }
      }
      // (c) 台詞の前の地の文：太郎は振り返った。「……」
      if (!speaker) {
        const cands = mentionsIn(narrMentions, Math.max(prevEnd, d.start - 60), d.start);
        for (let k = cands.length - 1; k >= 0; k--) {
          const an = afterName(m, cands[k].end);
          if (/[はがも]/.test(an.next)) {
            // 太郎が言いかけたとき、彼女が「……」 → 話者は太郎ではない
            if (!RE_OTHER_SUBJECT.test(m.slice(an.end + 1, d.start))) { speaker = cands[k].entryId; method = 'before'; }
            break;
          }
        }
      }
      // (d) 台詞だけの行の次の行：「……」↵　太郎は呆れたように言った。
      if (!speaker && d.closed && !m.slice(d.end, para.end).replace(/[\s　]/g, '') && d.para + 1 < a.paragraphs.length) {
        const np = a.paragraphs[d.para + 1];
        const lead = m.slice(np.start, np.end).match(/^[\s　]*/)[0].length;
        const c = mentionAt(narrMentions, np.start + lead);
        if (c) {
          const an = afterName(m, c.end);
          const rest = m.slice(an.end + 1, Math.min(np.end, an.end + 24));
          const clause = rest.split(/[。]/)[0];
          const sv = RE_SPEECH_VERB.exec(clause);
          // 「返事を返す間もなく」「答えることもできず」のように、話さなかったことを言う形は除く
          const spoke = sv && !/^.{0,4}(間もなく|ことなく|ことも|暇も|余裕も|ずに|なかっ|られず|かけて)/.test(clause.slice(sv.index + sv[0].length));
          if (/[はが]/.test(an.next) && !/[「『]/.test(clause) && spoke) { speaker = c.entryId; method = 'next'; }
        }
      }
      // (e) 台詞で始まる行の前の行（地の文だけ）の最後の文の主語：太郎は窓の外を見た。↵「……」
      if (!speaker && !m.slice(para.start, d.start).replace(/[\s　]/g, '') && d.para > 0) {
        const pp = a.paragraphs[d.para - 1];
        const hasDialogue = dlgParas.has(d.para - 1);
        if (!hasDialogue && pp.end > pp.start) {
          // 行の中で最後に「名前は／名前が」で始まる文を探し、その後に別の主語が出てこなければ、その人物を話者とみなす
          const sents = sentsByPara.get(d.para - 1) || [];
          for (let k = sents.length - 1; k >= 0; k--) {
            const st = sents[k];
            const lead = m.slice(st.start, st.end).match(/^[\s　]*/)[0].length;
            const c = mentionAt(narrMentions, st.start + lead);
            if (!c) continue;
            const an = afterName(m, c.end);
            if (!/[はが]/.test(an.next)) break;
            const rest = m.slice(an.end + 1, pp.end);
            const otherName = mentionsIn(narrMentions, an.end + 1, pp.end).some((x) => x.entryId !== c.entryId && /[はがも]/.test(afterName(m, x.end).next));
            if (!RE_OTHER_SUBJECT.test(rest) && !otherName) { speaker = c.entryId; method = 'context'; }
            break;
          }
        }
      }
      if (speaker) out.push({ start: d.start, end: d.end, innerStart: d.innerStart, innerEnd: d.innerEnd, entryId: speaker, method });
    });
    return out;
  }
  const RE_SPEECH_VERB = /(?:言[っうい]|答え|応え|叫|呟|つぶや|返し|返す|尋ね|訊|聞き返|怒鳴|囁|ささや|笑っ|微笑|続け|告げ|促し|頷|うなず|ぼやい|漏ら|吐き捨て)/;

  function sentenceAt(a, pos) {
    // 二分探索
    let lo = 0;
    let hi = a.sentences.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const s = a.sentences[mid];
      if (pos < s.start) hi = mid - 1;
      else if (pos >= s.end) lo = mid + 1;
      else return s;
    }
    return null;
  }

  function splitList(v) {
    return String(v || '').split(/[\/／、,，]+/).map((s) => s.trim()).filter(Boolean);
  }

  function parseAgeSetting(v) {
    const nums = (String(v || '').match(/[0-9０-９]+|[一二三四五六七八九十百]+/g) || []).map(T.parseJaNumber).filter((n) => !isNaN(n));
    if (!nums.length) return null;
    return { min: Math.min.apply(null, nums), max: Math.max.apply(null, nums) };
  }

  // ───── 語り手（地の文の視点） ─────
  const NARRATORS = {
    auto: '自動（本文から判定）',
    first: '一人称（作中の人物が語る）',
    third: '三人称・一元視点（作中の人物に寄り添って語る）',
    multi: '三人称・多元視点（話や場面ごとに、寄り添う人物が変わる）',
    omniscient: '三人称・神視点（作品の外から語る）',
  };
  const NARRATOR_SHORT = { first: '一人称', third: '三人称（一元視点）', multi: '三人称（多元視点）', omniscient: '神視点' };
  /** 視点人物に寄り添う語り（この2つだけ、視点のブレを調べる） */
  const POV_KINDS = { third: 1, multi: 1 };
  // 地の文の一人称（「私立」「僕ら」などの語の一部は除く）
  const RE_NARR_FP = /(私|わたくし|わたし|あたくし|あたし|あたい|僕|ぼく|ボク|俺|おれ|オレ|おいら|儂|わし|わらわ|拙者|我輩|吾輩)(?=[はがもをにへとのやでだっ、。…―]|たち|達|ら[はがもをにのと、])/g;

  /** 地の文に一人称がよく出てくるかで、一人称の語りかどうかを判定する */
  function detectNarrator(text, analyzed) {
    const a = analyzed || T.analyze(text || '');
    const m = a.masked;
    let count = 0;
    let narrChars = 0;
    const words = {};
    for (let i = 0; i < m.length; i++) if (!a.inDialogue[i] && !/\s/.test(m[i])) narrChars++;
    // （俺はどうすれば……）のような、かっこの中の心の声は、地の文の語りに数えない
    const thought = [];
    { const re = /（[^（）\n]{4,}）/g; let t; while ((t = re.exec(m)) !== null) thought.push([t.index, t.index + t[0].length]); }
    let ti = 0;
    RE_NARR_FP.lastIndex = 0;
    let mm;
    while ((mm = RE_NARR_FP.exec(m)) !== null) {
      if (a.inDialogue[mm.index]) continue;
      while (ti < thought.length && thought[ti][1] <= mm.index) ti++;
      if (ti < thought.length && thought[ti][0] < mm.index) continue;
      // 「私立」「僕の」などの直前が漢字の語（「公私」など）は数えない
      if (mm.index > 0 && /[一-龠々]/.test(m[mm.index - 1]) && mm[1] === '私') continue;
      // 「いわしの」「しおれと」など、ほかの言葉の一部も数えない
      if (mm.index > 0 && /^(?:わし|おれ|ぼく)$/.test(mm[1]) && /[ぁ-ん]/.test(m[mm.index - 1]) && !/[はがのをにもとへでやよねかてたるなら]/.test(m[mm.index - 1])) continue;
      count++;
      words[mm[1]] = (words[mm[1]] || 0) + 1;
    }
    const per1000 = narrChars ? (count * 1000) / narrChars : 0;
    const first = count >= 2 && per1000 >= 1.2;
    let top = '';
    Object.keys(words).forEach((w) => { if (!top || words[w] > words[top]) top = w; });
    return { kind: first ? 'first' : 'third', count, pronoun: top, narrChars };
  }

  /**
   * 設定との矛盾をチェックする。
   * @param {string} text 本文
   * @param {object} ctx { entries, rules:{ng:[{word,reason,suggestion,scope}]}, chapterNo, enabled:{id:bool}, ignore:Set,
   *                       narrator:'auto'|'first'|'third'|'omniscient'（地の文の語り手） }
   */
  function check(text, ctx) {
    ctx = ctx || {};
    const enabled = isOn(ctx);
    const a = T.analyze(text || '');
    const m = a.masked;
    const entries = (ctx.entries || []).concat(coinEntries(ctx.rules, ctx.entries));
    const index = ctx.index || buildNameIndex(entries);
    const mentions = findMentions(m, index);
    const issues = [];
    const add = adder(text, issues);
    const nameOf = (id) => (index.byId[id] ? index.byId[id].name : '？');

    // 語り手
    const narrSetting = NARRATORS[ctx.narrator] ? ctx.narrator : 'auto';
    const detected = narrSetting === 'auto' ? detectNarrator(text, a) : null;
    const narrator = { setting: narrSetting, effective: detected ? detected.kind : narrSetting, detected };
    // 視点人物（だれに寄り添っているか）。三人称の一元・多元のときだけ調べる
    if (POV_KINDS[narrator.effective] && NS.Pov && (enabled('pov-inside') || enabled('pov-scene'))) {
      narrator.pov = checkPov(text, { analysis: a, mentions, index, pov: ctx.pov || '', setting: narrSetting, nameOf, enabled, add });
    }

    // 台詞は常に。地の文は「範囲」と語り手しだい（NGワードと世界観ルールで共通）
    const levelAt = (pos, scope) => {
      const inDlg = !!a.inDialogue[pos];
      if (inDlg) return { severity: 'warning', note: '（台詞）', inDlg };
      if (scope === 'all') return { severity: 'warning', note: '（地の文）', inDlg };
      if (scope === 'dialogue') return null;
      if (narrator.effective === 'first') return { severity: 'warning', note: detected ? `（一人称「${detected.pronoun}」の語りの地の文）` : '（一人称の語りの地の文）', inDlg };
      if (POV_KINDS[narrator.effective]) return { severity: 'info', note: '（三人称の地の文。視点人物に寄り添う語りなら言い換えを。作品の外から語る神視点なら、語り手を「神視点」にするとこの指摘は出ません）', inDlg };
      return null;
    };

    // 世界観NGワード
    const ngRanges = [];
    if (enabled('ng-word')) {
      ((ctx.rules && ctx.rules.ng) || []).forEach((r) => {
        if (!r || !r.word) return;
        const scope = r.scope === 'all' || r.scope === 'dialogue' ? r.scope : 'auto';
        const re = new RegExp(T.escapeRegExp(r.word), 'g');
        const base = `世界観NGワード「${r.word}」${r.reason ? '：' + r.reason : ''}${r.suggestion ? `（言い換え例：「${r.suggestion}」）` : ''}`;
        let mm;
        while ((mm = re.exec(m)) !== null) {
          const lv = levelAt(mm.index, scope);
          if (!lv) continue;
          ngRanges.push([mm.index, mm.index + mm[0].length]);
          add('ng-word', mm.index, mm.index + mm[0].length, base + lv.note, r.suggestion || null, { severity: lv.severity, inDialogue: lv.inDlg, word: r.word });
        }
      });
    }

    // 世界観ルール（通貨・単位・暦と時刻・文明の水準・外来語）
    if (enabled('world') && NS.WorldRules && ctx.rules && NS.WorldRules.active(ctx.rules)) {
      const earthlings = (ctx.entries || []).some((e) => e && e.type === 'character' && ['reborn', 'transfer', 'time'].includes((e.fields || {}).origin));
      NS.WorldRules.scan(m, ctx.rules, { names: index.list, earthlings }).forEach((f) => {
        if (ngRanges.some(([s0, e0]) => f.start < e0 && f.end > s0)) return; // NGワードと同じ所は1つにまとめる
        const lv = levelAt(f.start, f.scope);
        if (!lv) return;
        const severity = f.severity === 'info' || lv.severity === 'info' ? 'info' : 'warning';
        add('world', f.start, f.end, f.message + (f.scope === 'all' && !lv.inDlg ? '' : lv.note), f.suggestion, { severity, inDialogue: lv.inDlg, worldKind: f.kind });
      });
    }

    // 固有名詞の表記ゆれ
    if (enabled('name-variant') && index.list.length) {
      const registered = new Set(index.list);
      const seenVariant = new Set();
      index.list.forEach((form) => {
        if (isKatakana(form)) return;
        const chars = Array.from(form);
        chars.forEach((c, i) => {
          const vs = KANJI_VARIANTS[c];
          if (!vs) return;
          Array.from(vs).forEach((v) => {
            const variant = chars.slice(0, i).concat([v], chars.slice(i + 1)).join('');
            if (registered.has(variant) || seenVariant.has(variant)) return;
            seenVariant.add(variant);
            let pos = m.indexOf(variant);
            while (pos >= 0) {
              add('name-variant', pos, pos + variant.length,
                `「${variant}」は設定資料では「${form}」と表記されています`, form, { entryId: (index.forms.get(form) || [])[0] });
              pos = m.indexOf(variant, pos + variant.length);
            }
          });
        });
      });
      // カタカナ名
      const runs = {};
      const reRun = /[ァ-ヴ][ァ-ヴー・]{2,}/g;
      let mm;
      while ((mm = reRun.exec(m)) !== null) {
        (runs[mm[0]] = runs[mm[0]] || []).push(mm.index);
      }
      Object.keys(runs).forEach((run) => {
        if (registered.has(run)) return;
        const nk = normKana(run);
        const exact = index.normKanaMap.get(nk);
        if (exact && exact !== run) {
          runs[run].forEach((pos) => add('name-variant', pos, pos + run.length,
            `「${run}」は設定資料では「${exact}」と表記されています`, exact, { severity: 'warning', entryId: (index.forms.get(exact) || [])[0] }));
          return;
        }
        // 似た名前（誤字の可能性）
        if (run.length < 4 || runs[run].length >= 3 || LOANWORDS.has(run)) return;
        // 登録名の前方一致・後方一致（「アレン」→「アレンス」等）は別名の可能性が高いので除外
        for (const [nf, form] of index.normKanaMap) {
          if (form.length < 4) continue;
          if (run.indexOf(form) >= 0 || form.indexOf(run) >= 0) continue;
          if (levenshtein(nk, nf) === 1) {
            runs[run].forEach((pos) => add('name-variant', pos, pos + run.length,
              `「${run}」は登録名「${form}」の誤字ではありませんか？`, form, { severity: 'info', entryId: (index.forms.get(form) || [])[0] }));
            break;
          }
        }
      });
    }

    // 話者推定
    const speakers = attributeSpeakers(a, mentions);
    const flash = ctx.cross && NS.CrossCheck ? NS.CrossCheck.flashAt(a) : null; // 回想の場面の台詞は、登場範囲の外でもよい

    speakers.forEach((sp) => {
      const e = index.byId[sp.entryId];
      if (!e) return;
      const f = e.fields || {};
      const inner = m.slice(sp.innerStart, sp.innerEnd).replace(/『[^』]*』/g, (s) => T.FILLER.repeat(s.length));
      const methodNote = '（推定話者）';
      // 前の行の主語から推定したもの（確度が低い）は控えめに出す
      const weakSev = sp.method === 'context' ? { severity: 'info' } : {};

      // 一人称
      if (enabled('first-person') && f.firstPerson && f.firstPerson.trim()) {
        const allowed = parsePronounSetting(f.firstPerson);
        RE_PRONOUN.lastIndex = 0;
        let pm;
        while ((pm = RE_PRONOUN.exec(inner)) !== null) {
          const fam = PRONOUN_INDEX[pm[0]];
          if (!fam) continue;
          const pos = sp.innerStart + pm.index;
          if (allowed.has(fam.key)) {
            // 同じ一人称で表記違い（俺／オレ）
            const rawForms = Array.from(allowed).filter((x) => x.indexOf('raw:') !== 0);
            const settingForms = splitList(f.firstPerson.replace(/[\s　・]/g, '/'));
            if (settingForms.length && settingForms.indexOf(pm[0]) < 0 && rawForms.length) {
              const same = settingForms.find((sf) => PRONOUN_INDEX[sf] === fam);
              if (same) {
                add('first-person', pos, pos + pm[0].length,
                  `${e.name}${methodNote}の一人称は設定では「${same}」です（表記ゆれ：「${pm[0]}」）`, same,
                  { severity: 'info', entryId: e.id });
              }
            }
            continue;
          }
          if (fam.weak) continue;
          add('first-person', pos, pos + pm[0].length,
            `${e.name}${methodNote}の一人称は設定では「${f.firstPerson}」ですが、「${pm[0]}」が使われています`, null,
            Object.assign({ entryId: e.id }, weakSev));
        }
      }

      // 呼び方
      if (enabled('calls') && Array.isArray(e.relations)) {
        e.relations.forEach((rel) => {
          if (!rel || !rel.targetId || !rel.calls) return;
          const calls = splitList(rel.calls);
          if (!calls.length) return;
          mentionsIn(mentions, sp.innerStart, sp.innerEnd).forEach((mt) => {
            if (mt.entryId !== rel.targetId) return;
            const an = afterName(m, mt.end);
            const said = m.slice(mt.start, an.end);
            if (calls.indexOf(said) >= 0) return;
            if (calls.some((c) => c.length > said.length && m.slice(mt.start, mt.start + c.length) === c)) return;
            add('calls', mt.start, an.end,
              `設定では${e.name}は${nameOf(rel.targetId)}を「${calls.join('／')}」と呼びます（本文：「${said}」）${methodNote}`,
              calls[0], Object.assign({ entryId: e.id, targetId: rel.targetId, fixable: false }, weakSev));
          });
        });
      }

      // 登場範囲
      if (enabled('timeline') && ctx.chapterNo && e.appear && !(flash && flash(sp.start))) {
        const until = parseInt(e.appear.until, 10);
        const from = parseInt(e.appear.from, 10);
        if (until && ctx.chapterNo > until) {
          add('timeline', sp.start, sp.end,
            `${e.name}は第${until}話で${e.appear.reason || '退場'}していますが、第${ctx.chapterNo}話で発言しています${methodNote}`, null,
            { entryId: e.id });
        } else if (from && ctx.chapterNo < from) {
          add('timeline', sp.start, sp.end,
            `${e.name}の初登場は第${from}話の設定ですが、第${ctx.chapterNo}話で発言しています${methodNote}`, null,
            { severity: 'info', entryId: e.id });
        }
      }
    });

    if (ctx.cross && NS.CrossCheck) {
      // 設定ぜんぶとの照合（髪・瞳・年齢・大きさも、こちらで調べる）。結果は js/cross.js が先に作っておく（ここでは待たせない）
      const K = ctx.cross.K;
      addCross(text, { K, hits: ctx.cross.hits || NS.CrossCheck.check(text, K, { analysis: a, speakers, chapterNo: ctx.chapterNo, narrator: narrator.effective, pronoun: detected && detected.pronoun }).hits }, enabled, add);
    } else {
      // 外見（髪・瞳）
      if (enabled('appearance')) checkAppearance(a, mentions, index, add);
      // 年齢
      if (enabled('age')) checkAge(a, mentions, index, add);
      // 生物の大きさ
      if (enabled('size')) checkSize(a, mentions, index, add, ctx.rules);
    }

    return {
      issues: settle(text, issues, ctx),
      speakers: speakers.map((s) => Object.assign({ name: nameOf(s.entryId) }, s)),
      mentions,
      candidates: findCandidates(m, index),
      narrator,
    };
  }

  /** 項目のオン・オフ */
  const isOn = (ctx) => (id) => (ctx.enabled && Object.prototype.hasOwnProperty.call(ctx.enabled, id) ? !!ctx.enabled[id] : RULE_MAP[id].default);
  const adder = (text, issues) => (ruleId, start, end, message, suggestion, extra) => {
    const r = RULE_MAP[ruleId];
    issues.push(Object.assign({
      ruleId, rule: r.name, category: '設定', severity: r.severity, start, end,
      text: text.slice(start, end), message, suggestion: suggestion == null ? null : suggestion,
      fixable: suggestion != null && !!r.fix, source: 'consistency',
    }, extra || {}));
  };
  /**
   * 視点人物のチェック。js/pov.js が読み取った結果を、指摘に直す。
   * @returns {object} 画面で使う読み取り結果（場面ごとの視点人物）
   */
  function checkPov(text, o) {
    const r = NS.Pov.read(text, { analysis: o.analysis, mentions: o.mentions, index: o.index, pov: o.pov });
    const add = o.add;
    const name = (id) => o.nameOf(id);
    if (o.enabled('pov-inside')) {
      r.scenes.forEach((sc) => {
        if (!sc.povId) return;
        sc.others.forEach((x) => {
          add('pov-inside', x.at, x.at + x.word.length,
            `${name(x.id)}の心の中が、地の文に書かれています（この場面は${name(sc.povId)}の視点です）。ほかの人の気持ちは、様子・しぐさ・言葉から読み取れるように書くか、場面を分けてください。`);
        });
      });
    }
    if (o.enabled('pov-scene')) {
      r.scenes.forEach((sc) => {
        if (!sc.shift || !sc.povId) return;
        const head = Math.min(sc.start + 12, sc.end);
        add('pov-scene', sc.start, head,
          `この場面は${name(sc.povId)}の視点で書かれていますが、この話の視点人物は${name(sc.shift)}になっています。どちらかに合わせてください。`);
      });
      // 一元視点なのに、話の中で視点人物が変わっている
      const ids = [];
      r.scenes.forEach((sc) => { if (sc.povId && ids.indexOf(sc.povId) < 0) ids.push(sc.povId); });
      if (ids.length >= 2 && !o.pov) {
        const sc = r.scenes.find((x) => x.povId === ids[1]);
        const head = Math.min(sc.start + 12, sc.end);
        if (o.setting === 'third') {
          add('pov-scene', sc.start, head,
            `この話の中で、視点人物が${ids.map(name).join('→')}と変わっています。一元視点では、ひとりの人物に寄り添ったまま書きます。場面や話を分けるか、語り手を「三人称・多元視点」にしてください。`);
        } else if (o.setting === 'auto') {
          add('pov-scene', sc.start, head,
            `場面ごとに視点人物が変わっているようです（${ids.map(name).join('→')}）。「設定資料 → 世界観ルール → 語り手」を「三人称・多元視点」にすると、場面ごとに視点を確かめます。`);
        }
      }
    }
    return r;
  }

  /** 照合の結果 cross … { K, hits } を、指摘にする */
  function addCross(text, cross, enabled, add) {
    const X = NS.CrossCheck; const K = cross.K;
    cross.hits.forEach((h) => {
      if (h.level === 'same') return; const id = X.ruleOf(h.fact, K); if (!enabled(id)) return;
      add(id, h.start, h.end, X.say(h, K), null, { severity: h.level === 'bad' ? 'warning' : 'info', entryId: h.fact.owner || undefined, crossed: true, key: X.keyOf(h, K, text.slice(h.start, h.end)) });
    });
  }
  /** 照合だけが新しくなったとき：同じ本文の結果 res の、照合の分だけを入れかえる（ほかは調べ直さない） */
  function recross(text, res, ctx) {
    const issues = res.issues.filter((x) => !x.crossed && !/^(?:appearance|age|size)$/.test(x.ruleId)).map((x) => Object.assign({}, x));
    addCross(text, ctx.cross, isOn(ctx), adder(text, issues)); return Object.assign({}, res, { issues: settle(text, issues, ctx) });
  }
  /** 並べて、同じものを1つにし、「無視」にしたものを除く */
  function settle(text, issues, ctx) {
    const out = [];
    const seen = new Set();
    // 退場したあとに出てくる人は、名前と台詞の両方で見つかる。同じ行のものは、照合のほう（名前）だけを出す
    const gone = issues.filter((x) => x.crossed && x.ruleId === 'timeline'); const line = (i) => text.lastIndexOf('\n', i - 1);
    issues.filter((x) => x.crossed || x.ruleId !== 'timeline' || !gone.some((g) => g.entryId === x.entryId && line(g.start) === line(x.start))).sort((x, y) => x.start - y.start || y.end - x.end).forEach((it) => {
      const k = it.ruleId + ':' + it.start + ':' + it.end;
      if (seen.has(k)) return;
      seen.add(k);
      const old = it.ruleId + '|' + it.text; if (!it.key) it.key = old; // 照合の指摘は、設定ごとの印（X.keyOf）。前からの印で消してあるものも、消したまま
      if (ctx.ignore && ctx.ignore.has && (ctx.ignore.has(it.key) || ctx.ignore.has(old))) return;
      out.push(it);
    });
    return out;
  }

  function nearestCharacter(mentions, index, from, to, pos) {
    let best = null;
    mentionsIn(mentions, from, to).forEach((mt) => {
      if (!mt.entryId) return;
      const e = index.byId[mt.entryId];
      if (!e || e.type !== 'character') return;
      if (mt.end <= pos) {
        if (!best || best.after || mt.end > best.mt.end) best = { mt, after: false };
      } else if (!best) {
        if (mt.start - pos < 24) best = { mt, after: true };
      }
    });
    return best ? best.mt : null;
  }

  function checkAppearance(a, mentions, index, add) {
    const m = a.masked;
    const parts = [
      { field: 'hair', label: '髪', re: /髪|ヘア|赤毛|毛先/g },
      { field: 'eyes', label: '瞳', re: /瞳|双眸|眸|眼(?![鏡差前下中科力球光])|目(?![的標指覚立線安撃印次録上下玉頭元配処盛尻])/g },
    ];
    parts.forEach((part) => {
      part.re.lastIndex = 0;
      let km;
      while ((km = part.re.exec(m)) !== null) {
        const kw = km[0];
        const kwStart = km.index;
        const kwEnd = kwStart + kw.length;
        const s = sentenceAt(a, kwStart);
        if (!s) continue;
        const sent = m.slice(s.start, s.end);
        if (/染め|染ま|ウィッグ|かつら|カツラ|変装|カラコン|コンタクト|白髪(?:交じ|まじ|が増)|幻|夢の中|見間違/.test(sent)) continue;
        let found = null;
        let foundStart = -1;
        if (kw === '赤毛') { found = new Set(['赤']); foundStart = kwStart; }
        const strict = kw === '目' || kw === '眼';
        if (!found) {
          const winStart = Math.max(s.start, kwStart - (strict ? 6 : 10));
          const win = m.slice(winStart, kwStart);
          let last = null;
          RE_COLOR.lastIndex = 0;
          let cm;
          while ((cm = RE_COLOR.exec(win)) !== null) last = { w: cm[0], i: cm.index };
          if (last) {
            const tail = win.slice(last.i + last.w.length);
            const ok = strict ? /^(?:色)?(?:の|い|な)?$/.test(tail) : !/[、。」』]/.test(tail);
            if (ok) { found = COLOR_WORDS[last.w]; foundStart = winStart + last.i; }
          }
        }
        if (!found && !strict) {
          const after = m.slice(kwEnd, Math.min(s.end, kwEnd + 12));
          const am = after.match(/^(?:の色)?[はがも]、?/);
          if (am) {
            const rest = after.slice(am[0].length);
            RE_COLOR.lastIndex = 0;
            const cm = RE_COLOR.exec(rest);
            if (cm && cm.index <= 4 && !/^(?:では|じゃ)な/.test(rest.slice(cm.index + cm[0].length).replace(/^色/, ''))) {
              found = COLOR_WORDS[cm[0]];
              foundStart = kwEnd + am[0].length + cm.index;
            }
          }
        }
        if (!found) continue;
        // 慣用句・別の意味の除外
        const ctxStr = m.slice(Math.max(0, foundStart - 2), Math.min(m.length, kwEnd + 4));
        if (COLOR_EXCLUDE.some((x) => ctxStr.indexOf(x) >= 0)) continue;
        if (part.field === 'eyes') {
          if (/白い目で|白目|目を白黒|目の前が真っ|色目/.test(m.slice(Math.max(0, foundStart - 2), kwEnd + 4))) continue;
          if (found.has('赤') && /泣|涙|充血|寝不足|腫ら|擦/.test(sent)) continue;
        }
        const ch = nearestCharacter(mentions, index, s.start, s.end, Math.min(foundStart, kwStart));
        if (!ch) continue;
        const e = index.byId[ch.entryId];
        const setting = e.fields && e.fields[part.field];
        if (!setting) continue;
        const settingGroups = colorGroupsIn(setting);
        if (!settingGroups.size) continue;
        if (compatible(found, settingGroups)) continue;
        const start = Math.min(foundStart, kwStart);
        const end = Math.max(kwEnd, foundStart + 1);
        add('appearance', start, end,
          `設定では${e.name}の${part.label}は「${setting}」です（本文：「${m.slice(start, end)}」）`, null, { entryId: e.id });
      }
    });
  }

  function checkAge(a, mentions, index, add) {
    const m = a.masked;
    const re = /([0-9０-９]{1,3}|[一二三四五六七八九十百]{1,4})(?:歳|才)(?!年上|年下|上|下|差|違|以上|以下|未満|くらい|ぐらい|前後|頃|ごろ|から|まで|の頃|の時|のとき|の子|児)/g;
    let mm;
    while ((mm = re.exec(m)) !== null) {
      const age = T.parseJaNumber(mm[1]);
      if (isNaN(age)) continue;
      const s = sentenceAt(a, mm.index);
      if (!s) continue;
      const end = mm.index + mm[0].length;
      let ch = null;
      // 「十七歳の太郎」
      const afterM = m.slice(end, end + 3);
      if (/^の/.test(afterM)) {
        ch = mentions.find((x) => x.entryId && x.start >= end + 1 && x.start <= end + 2 && index.byId[x.entryId].type === 'character') || null;
      }
      // 「太郎は十七歳」
      if (!ch) {
        const cands = mentions.filter((x) => x.entryId && x.start >= s.start && x.end <= mm.index && index.byId[x.entryId].type === 'character');
        for (let k = cands.length - 1; k >= 0; k--) {
          const an = afterName(m, cands[k].end);
          if (/[はがも]/.test(an.next) && mm.index - an.end <= 12) { ch = cands[k]; break; }
        }
      }
      if (!ch) continue;
      const e = index.byId[ch.entryId];
      const set = parseAgeSetting(e.fields && e.fields.age);
      if (!set) continue;
      if (age >= set.min && age <= set.max) continue;
      add('age', mm.index, end,
        `設定では${e.name}は${e.fields.age}${/歳|才/.test(e.fields.age) ? '' : '歳'}です（本文：「${mm[0]}」）`, null, { entryId: e.id });
    }
  }

  /**
   * 生物の大きさ：「全長十メートルの黒竜」「黒竜は翼を広げると百歩にもなる」のような描写を、設定の全長・高さ・翼の幅と比べる。
   * 「十メートル先」のような距離は見ない。設定のどれかに近ければ（±35%）よしとする
   */
  function checkSize(a, mentions, index, add, rules) {
    const Cr = NS.Creature;
    if (!Cr) return;
    const creatures = mentions.filter((x) => x.entryId && index.byId[x.entryId] && index.byId[x.entryId].type === 'creature');
    if (!creatures.length) return;
    const m = a.masked;
    const units = ((rules && rules.units && rules.units.list) || []).filter((u) => u && u.kind === 'length' && u.name && u.amount > 0);
    const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const unitRe = units.map((u) => esc(u.name)).concat(['キロメートル', 'センチメートル', 'メートル', 'キロ', 'センチ', 'km', 'ｋｍ', 'cm', 'ｃｍ', 'm(?![a-zA-Z])', 'ｍ', '尺', '丈', 'フィート']).join('|');
    const re = new RegExp('([0-9０-９]+(?:[.．][0-9０-９]+)?|[〇一二三四五六七八九十百千万]+)\\s*(' + unitRe + ')', 'g');
    const KEY = /全長|体長|身長|体高|背丈|身の丈|大きさ|翼開長|翼を広げ|翼の幅|両翼|巨体|頭から尾|鼻先から|尾の先まで|高さ/;
    const FAR = /^(?:ほど|ばかり|くらい|ぐらい)?(?:先|離|向こう|下|上空|の距離|手前|後ろ|奥|四方|以内|範囲|進|歩い|走|飛ん|落ち|潜)/;
    const BIG = /^(?:も|は)?(?:ある|あろう|を超え|超え|近い|にも|もの|ほどの|ほどもある|はあろう)/;
    let mm;
    while ((mm = re.exec(m)) !== null) {
      const end = mm.index + mm[0].length;
      const after = m.slice(end, end + 8);
      if (FAR.test(after)) continue;
      const s = sentenceAt(a, mm.index);
      if (!s) continue;
      const sentence = m.slice(s.start, s.end);
      if (!KEY.test(sentence) && !BIG.test(after)) continue;
      // 同じ文の中の、いちばん近い生物（なければ、すぐ前の文に出てきた生物：「霧狼だ。体長は十歩を超える」）
      let cands = creatures.filter((x) => x.start >= s.start && x.end <= s.end);
      if (!cands.length && s.start > 0) {
        const prev = sentenceAt(a, Math.max(0, s.start - 2));
        if (prev && prev.start < s.start) {
          const inPrev = creatures.filter((x) => x.start >= prev.start && x.end <= prev.end);
          if (new Set(inPrev.map((x) => x.entryId)).size === 1) cands = inPrev;
        }
      }
      if (!cands.length) continue;
      cands.sort((x, y) => Math.abs(x.start - mm.index) - Math.abs(y.start - mm.index));
      const e = index.byId[cands[0].entryId];
      const f = e.fields || {};
      const found = Cr.parseSize(mm[0], units);
      if (!found) continue;
      const dims = [['length', '全長'], ['height', '高さ'], ['wingspan', '翼を広げた幅']]
        .map(([k, label]) => ({ k, label, text: f[k], v: Cr.parseSize(f[k], units) })).filter((d) => d.v);
      if (!dims.length) continue;
      if (dims.some((d) => found >= d.v / 1.35 && found <= d.v * 1.35)) continue;
      // 文の言葉から比べる寸法を選ぶ（翼・高さ・それ以外は全長）
      const want = /翼/.test(sentence) ? 'wingspan' : /高さ|身長|体高|背丈|身の丈/.test(sentence) ? 'height' : 'length';
      const d = dims.find((x) => x.k === want) || dims[0];
      const approx = (v) => Cr.fmtLen(v);
      add('size', mm.index, end,
        `設定では${e.name}の${d.label}は「${d.text}」（約${approx(d.v)}）です。本文の「${mm[0]}」は約${approx(found)}で、${found > d.v ? '大きすぎ' : '小さすぎ'}ます`, null, { entryId: e.id });
    }
  }

  /** 設定資料に未登録の固有名詞らしき語（カタカナ語・「〇〇王国」など） */
  function findCandidates(m, index) {
    const counts = {};
    const registeredNorm = new Set(Array.from(index.normKanaMap.keys()));
    const registered = new Set(index.list);
    const reRun = /[ァ-ヴ][ァ-ヴー・]{2,}/g;
    let mm;
    while ((mm = reRun.exec(m)) !== null) {
      const w = mm[0].replace(/・+$/, '');
      if (w.length < 3) continue;
      if (LOANWORDS.has(w) || registered.has(w) || registeredNorm.has(normKana(w))) continue;
      if (/^(.{1,3})\1+$/.test(w) || /ッ$/.test(w)) continue;
      if (Array.from(registered).some((r) => isKatakana(r) && w.indexOf(r) >= 0)) continue;
      counts[w] = counts[w] || { word: w, count: 0, kind: 'katakana' };
      counts[w].count++;
    }
    const rePlace = /((?:[一-鿿々]{2,4})|(?:[ァ-ヴー]{2,}))(王国|帝国|公国|共和国|連邦|皇国|村|町|市|城|山|川|湖|森|島|学園|高校|学院|騎士団|教会|神殿|ギルド|商会|一族|領|街|砦|港|大陸|海)/g;
    while ((mm = rePlace.exec(m)) !== null) {
      const w = mm[0];
      if (registered.has(w) || registered.has(mm[1])) continue;
      if (/^(?:この|その|あの|大きな|小さな)/.test(w)) continue;
      counts[w] = counts[w] || { word: w, count: 0, kind: 'place' };
      counts[w].count++;
    }
    return Object.values(counts)
      .filter((c) => c.count >= 2 || c.kind === 'place')
      .sort((x, y) => y.count - x.count)
      .slice(0, 20);
  }

  /** 各話での人物・用語の登場回数（設定資料の「登場箇所」用） */
  function countMentionsByEntry(texts, entries) {
    const index = buildNameIndex(entries);
    return texts.map((t) => {
      const counts = {};
      findMentions(T.maskRuby(t || ''), index).forEach((mt) => {
        mt.ids.forEach((id) => { counts[id] = (counts[id] || 0) + 1; });
      });
      return counts;
    });
  }

  /**
   * 人物ごとの台詞集：各話の台詞の話者を推定し、{ 人物ID: [{ ch（0から）, start, end, text, method }] } にまとめる。
   * method が 'context' のもの（前の行の主語からの推定）は確かさが低い
   */
  function dialoguesByEntry(texts, entries) {
    const index = buildNameIndex(entries);
    const out = {};
    texts.forEach((t, ch) => {
      const a = T.analyze(t || '');
      const mentions = findMentions(a.masked, index);
      attributeSpeakers(a, mentions).forEach((sp) => {
        const e = index.byId[sp.entryId];
        if (!e || e.type !== 'character') return;
        const inner = T.stripRuby((t || '').slice(sp.innerStart, sp.innerEnd));
        if (!inner.trim()) return;
        (out[sp.entryId] = out[sp.entryId] || []).push({ ch, start: sp.start, end: sp.end, text: inner, method: sp.method });
      });
    });
    return out;
  }

  NS.Consistency = {
    LOANWORDS,
    RULES, RULE_MAP, check, recross, buildNameIndex, detectNarrator, NARRATORS, NARRATOR_SHORT, POV_KINDS, findMentions, attributeSpeakers, countMentionsByEntry, dialoguesByEntry,
    normKana, levenshtein, colorGroupsIn, parsePronounSetting, PRONOUN_FAMILIES, parseAgeSetting, RE_COLOR, COLOR_WORDS, colorsFit: compatible, afterName,
  };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
