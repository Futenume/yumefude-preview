if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 世界観ルール（通貨・単位・暦と時刻・文明の水準・外来語）
 * 設定資料に書いた「この世界の決まり」をもとに、本文の中の“この世界にないもの”を見つける。
 *   ・現実の単位（メートル・キロ・グラム…）→ この世界の単位に換算した言い換え（百メートル → 約百三十歩）
 *   ・現実のお金（〇円・ドル）→ この世界の通貨に換算（千円 → 銅貨十枚）。設定にない硬貨（白金貨など）
 *   ・現実の曜日・元号・西暦、決めた月の名前、時計のない世界の「〇時・〇分」
 *   ・文明の水準：電気・自動車・銃・時計・写真など、この世界にないもの
 *   ・和風・時代ものでの、カタカナの外来語（ドア → 戸・扉）
 * ブラウザでも Node でも動く純粋関数のみ。
 */
(function (NS) {
  'use strict';

  // ───── 数（算用数字・漢数字） ─────
  const KD = { '〇': 0, '零': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '壱': 1, '弐': 2, '参': 3 };
  const toHalf = (s) => String(s).replace(/[０-９．，]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));

  function parseSmall(s) {
    // 千以下の漢数字（「二〇二」のような並びも）
    if (/^[〇零一二三四五六七八九]{2,}$/.test(s)) return parseInt(Array.from(s).map((c) => KD[c]).join(''), 10);
    let total = 0;
    let cur = 0;
    let any = false;
    for (const c of s) {
      if (c in KD) { cur = KD[c]; any = true; } else if (c === '十') { total += (cur || 1) * 10; cur = 0; any = true; } else if (c === '百') { total += (cur || 1) * 100; cur = 0; any = true; } else if (c === '千') { total += (cur || 1) * 1000; cur = 0; any = true; } else return NaN;
    }
    return any ? total + cur : NaN;
  }
  /** 「250」「２５０」「1.5」「二百五十」「一万二千」「三億」などを数に。読めなければ NaN */
  function parseNum(str) {
    const s = toHalf(str).replace(/,/g, '');
    if (/^\d+(\.\d+)?$/.test(s)) return parseFloat(s);
    let total = 0;
    let rest = s;
    for (const [mark, mul] of [['億', 1e8], ['万', 1e4]]) {
      const i = rest.indexOf(mark);
      if (i >= 0) {
        const head = rest.slice(0, i);
        const v = head ? (/^\d+$/.test(head) ? parseInt(head, 10) : parseSmall(head)) : 1;
        if (isNaN(v)) return NaN;
        total += v * mul;
        rest = rest.slice(i + 1);
      }
    }
    if (rest) {
      const v = /^\d+$/.test(rest) ? parseInt(rest, 10) : parseSmall(rest);
      if (isNaN(v)) return NaN;
      total += v;
    }
    return total;
  }
  function kanji(n) {
    n = Math.round(n);
    if (n === 0) return '〇';
    const D = '〇一二三四五六七八九';
    const small = (v) => {
      let s = '';
      [[1000, '千'], [100, '百'], [10, '十']].forEach(([u, ch]) => { const q = Math.floor(v / u); if (q) { s += (q === 1 ? '' : D[q]) + ch; v %= u; } });
      return s + (v ? D[v] : '');
    };
    let s = '';
    const oku = Math.floor(n / 1e8);
    const man = Math.floor((n % 1e8) / 1e4);
    const rest = n % 1e4;
    if (oku) s += small(oku) + '億';
    if (man) s += small(man) + '万';
    if (rest) s += small(rest);
    return s;
  }
  /** 本で使いやすい、きりのよい数に（大きい数は上から2けた） */
  function roundNice(v) {
    if (!(v > 0)) return 0;
    if (v >= 100) { const p = Math.pow(10, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; }
    if (v >= 10) return Math.round(v);
    if (v >= 1) return Math.round(v * 2) / 2;
    return Math.max(0.1, Math.round(v * 10) / 10);
  }
  /** 元の書き方（漢数字・算用数字・全角数字）に合わせて数を書く。漢数字は整数にする */
  function fmt(v, useKanji) {
    if (useKanji === true) return kanji(Math.max(1, Math.round(v)));
    const t = Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10);
    return useKanji === 'wide' ? t.replace(/[0-9.]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xFEE0)) : t;
  }
  // 数の書き方：漢数字なら true、全角数字なら 'wide'、半角なら false
  const numStyle = (s) => (isKanjiNum(s) ? true : /[０-９]/.test(s) ? 'wide' : false);
  function isKanjiNum(s) { return /^[〇零一二三四五六七八九十百千万億壱弐参]+$/.test(s); }

  // 数のあとに単位が続く形
  const NUM = '[0-9０-９]+(?:[.．][0-9０-９]+)?|[〇零一二三四五六七八九十百千万億]+|数十|数百|数千|十数|数';
  const VAGUE = new Set(['数', '数十', '数百', '数千', '十数']);
  // カタカナの語は、前後に別のカタカナが続かないとき（「センチメンタル」「インチキ」「マイルド」を拾わない）
  const KB = '(?<![ァ-ヴー])';
  const KA = '(?![ァ-ヴー])';

  // ───── 現実の単位（基本の単位：長さ m・重さ g・量 L） ─────
  const REAL_UNITS = [
    ['キロメートル', 'length', 1000], ['センチメートル', 'length', 0.01], ['ミリメートル', 'length', 0.001], ['メートル', 'length', 1],
    ['マイル', 'length', 1609.344], ['フィート', 'length', 0.3048], ['インチ', 'length', 0.0254], ['ヤード', 'length', 0.9144],
    ['キログラム', 'weight', 1000], ['グラム', 'weight', 1], ['トン', 'weight', 1e6], ['ポンド', 'weight', 453.6], ['オンス', 'weight', 28.35],
    ['ミリリットル', 'volume', 0.001], ['リットル', 'volume', 1],
    ['センチ', 'length', 0.01], ['ミリ', 'length', 0.001], ['キロ', 'kilo', 1000],
  ];
  // 数がなくても指摘する語（短い語は数があるときだけ）
  const NEEDS_NUMBER = new Set(['センチ', 'ミリ', 'キロ', 'トン', 'インチ', 'ポンド', 'オンス']);
  const LATIN_UNITS = { km: ['length', 1000], cm: ['length', 0.01], mm: ['length', 0.001], kg: ['weight', 1000], mg: ['weight', 0.001] };
  const KIND_LABEL = { length: '長さ', weight: '重さ', volume: '量' };
  const BASE_LABEL = { length: 'm', weight: 'g', volume: 'L' };

  /** この世界の単位への換算。units: [{ kind, name, amount（基本の単位で） }] */
  function convertUnit(value, kind, units, useKanji, vague) {
    const list = units.filter((u) => u.kind === kind && u.amount > 0).sort((a, b) => b.amount - a.amount);
    if (!list.length) return null;
    if (vague) {
      // 「数メートル」→ 近い大きさの単位があれば「数歩」。大きさが2倍以上違うと意味が変わるので、案は出さない
      let best = list[0];
      list.forEach((u) => { if (Math.abs(Math.log(u.amount / value)) < Math.abs(Math.log(best.amount / value))) best = u; });
      return Math.abs(Math.log(best.amount / value)) <= Math.log(2) ? vague + best.name : null;
    }
    // いちばん小さい単位よりずっと小さい量（「一ミリ」など）は、単位で言い換えない
    if (value / list[list.length - 1].amount < 0.2) return null;
    // 大きい単位で1以上になるもの（「半里」と言える半分以上も可）
    const u = list.find((x) => value / x.amount >= (useKanji === true ? 0.45 : 1)) || list[list.length - 1];
    const exact = value / u.amount;
    if (useKanji === true && exact < 10) {
      // 漢数字は「一里半」「半里」のように半分まで。半分の刻みから離れているときは「一里あまり」「一里足らず」
      const say = (r) => { const whole = Math.floor(r); const half = r - whole === 0.5; return whole ? kanji(whole) + u.name + (half ? '半' : '') : '半' + u.name; };
      const near = Math.max(0.5, Math.round(exact * 2) / 2);
      if (Math.abs(near - exact) <= exact * 0.08) return (Math.abs(near - exact) > exact * 1e-6 ? '約' : '') + say(near);
      const down = Math.floor(exact * 2) / 2;
      const up = Math.ceil(exact * 2) / 2;
      if (down < 0.5 || Number.isInteger(up)) return say(up) + '足らず';
      return say(down) + 'あまり';
    }
    const r = roundNice(exact);
    const shown = useKanji === true ? Math.max(1, Math.round(r)) : r;
    const approx = Math.abs(shown - exact) > exact * 1e-6; // 丸めたら「約」
    return (approx ? '約' : '') + fmt(shown, useKanji) + u.name;
  }
  function describeAmount(u) {
    const base = BASE_LABEL[u.kind];
    let v = u.amount;
    let unit = base;
    if (u.kind === 'length' && v >= 1000) { v /= 1000; unit = 'km'; } else if (u.kind === 'length' && v < 1) { v *= 100; unit = 'cm'; }
    if (u.kind === 'weight' && v >= 1000) { v /= 1000; unit = 'kg'; }
    if (u.kind === 'volume' && v < 1) { v *= 1000; unit = 'mL'; }
    return `${u.name}（約${Math.round(v * 100) / 100}${unit}）`;
  }

  // ───── お金 ─────
  const REAL_MONEY = ['ドル', 'ユーロ', 'セント', 'ペニー', 'ペンス'];
  // お金にまつわる、ふつうの言葉（硬貨の名前ではない）
  const COMMON_MONEY = new Set(['通貨', '雑貨', '百貨', '外貨', '硬貨', '財貨', '邦貨', '奇貨', '滞貨', '良貨', '悪貨', '正貨', '金銭', '小銭', '釣銭', '身銭', '賽銭', '口銭', '日銭', '悪銭', '古銭', '銅銭', '銀銭', '金貨銭', '寛永通宝', '一文銭', '借銭', '路銭', '餞銭', '湯銭', '木戸銭', '渡し銭', '駄賃銭']);

  // ───── 造語のお金を考える ─────
  // 高い順に3段。名前は「〜貨」、読みは音読みで
  const COIN_TIERS = [
    [['黒聖', 'こくせい'], ['星晶', 'せいしょう'], ['竜鱗', 'りゅうりん'], ['天輝', 'てんき'], ['皇', 'こう'], ['聖', 'せい'], ['金冠', 'きんかん'], ['翠晶', 'すいしょう'], ['紅玉', 'こうぎょく'], ['蒼星', 'そうせい'], ['陽', 'よう'], ['神鋼', 'しんこう']],
    [['白銀', 'はくぎん'], ['月', 'げつ'], ['銀環', 'ぎんかん'], ['銀', 'ぎん'], ['青銀', 'せいぎん'], ['銀葉', 'ぎんよう'], ['真銀', 'しんぎん'], ['月輪', 'げつりん'], ['銀鱗', 'ぎんりん'], ['白鋼', 'はっこう']],
    [['赤銅', 'しゃくどう'], ['銅', 'どう'], ['青銅', 'せいどう'], ['鉄', 'てつ'], ['灰', 'かい'], ['石', 'せき'], ['銅葉', 'どうよう'], ['角', 'かく'], ['錫', 'すず'], ['黒鉄', 'くろがね']],
  ];
  const COIN_KANA = {
    syl: 'ル ミ セ ラ ディ オ ソ ペ ク レ ヴァ フィ エ リ ア カ テ マ ロ'.split(' '),
    end: ['ナ', 'ス', 'ル', 'ド', 'ン', 'ラ', 'リン', 'ール', 'ム', 'ト', 'ア'],
  };
  const COIN_RATES = [[10000, 100, 1], [100, 10, 1], [1000, 50, 1], [400, 20, 1]];
  /**
   * 造語のお金の組み合わせを考える。style: 'kanji'（〜貨・読みつき）| 'kana'（カタカナ）
   * 戻り値：[{ coins: [{ name, reading, value }]（高い順）, yen }]
   */
  function coinSets(style, seed, count) {
    let a = (seed >>> 0) || 1;
    const rnd = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const out = [];
    const seen = new Set();
    for (let t = 0; out.length < (count || 6) && t < 200; t++) {
      const rates = pick(COIN_RATES);
      let coins;
      if (style === 'kana') {
        const used = new Set();
        coins = rates.map((value) => {
          let w = '';
          for (let k = 0; k < 30; k++) {
            const parts = [];
            const n = 1 + Math.floor(rnd() * 2);
            for (let i = 0; i < n; i++) parts.push(pick(COIN_KANA.syl));
            parts.push(pick(COIN_KANA.end));
            w = parts.join('');
            const len = Array.from(w).length;
            // 同じ音が続かない・3〜5文字・先頭の音がほかの段と重ならない
            const okSound = parts.every((x, i) => i === 0 || x !== parts[i - 1]) && !/(.)\1/.test(w);
            if (okSound && len >= 3 && len <= 5 && !used.has(w) && !Array.from(used).some((u) => u[0] === w[0])) break;
          }
          used.add(w);
          return { name: w, reading: '', value };
        });
      } else {
        coins = COIN_TIERS.map((tier, i) => { const [n, r] = pick(tier); return { name: n + '貨', reading: r + 'か', value: rates[i] }; });
        // 同じ字が続きすぎないように（「銀貨・銀環貨」など）
        if (new Set(coins.map((c) => c.name[0])).size < coins.length) continue;
      }
      const key = coins.map((c) => c.name).join('/');
      if (seen.has(key)) continue;
      seen.add(key);
      // 円の目安：いちばん安いお金1枚が10〜100円くらいになるように
      out.push({ coins, yen: rates[0] >= 10000 ? 100 : rates[0] >= 1000 ? 50 : 10 });
    }
    return out;
  }
  function coinPhrase(name, n, useKanji, approx) {
    const num = (approx ? '約' : '') + fmt(n, useKanji);
    return /[貨札玉幣]$/.test(name) ? `${name}${num}枚` : `${num}${name}`;
  }
  /** 円の金額を、この世界の硬貨に。currency: { units:[{name,value}], yen }（value は一番小さい硬貨を1とした値、yen は一番小さい硬貨1枚の円） */
  function convertYen(yen, currency, useKanji) {
    const units = (currency.units || []).filter((u) => u.name && u.value > 0).sort((a, b) => b.value - a.value);
    if (!units.length || !(currency.yen > 0)) return null;
    const base = yen / currency.yen;
    const u = units.find((x) => base / x.value >= 1) || units[units.length - 1];
    const exact = base / u.value;
    if (exact < 0.75) return null; // いちばん小さいお金1枚にも満たない額は、言い換えを出さない（文を考え直す）
    const r = Math.max(1, exact >= 10 ? roundNice(exact) : Math.round(exact));
    return coinPhrase(u.name, r, useKanji, Math.abs(r - exact) > exact * 1e-6);
  }

  // ───── 暦と時刻 ─────
  const WEEKDAYS = '月火水木金土日';
  const REAL_ERAS = ['西暦', '紀元前', '紀元後', '令和', '平成', '昭和', '大正', '明治'];

  // ───── 文明の水準（この世界にないもの） ─────
  const TECH = [
    { id: 'electric', label: '電気・電化製品', words: [['携帯電話', '伝令', '使い'], ['電話', '伝令', '使い'], ['電気', ''], ['電灯', 'ランプ', '行灯'], ['電球', 'ランプ', '行灯'], ['電池', ''], ['停電', ''], ['充電', ''], ['スマートフォン', ''], ['スマホ', ''], ['テレビ', ''], ['ラジオ', ''], ['パソコン', ''], ['コンピューター', ''], ['コンピュータ', ''], ['インターネット', ''], ['メール', '手紙', '文'], ['エアコン', ''], ['冷蔵庫', '氷室'], ['掃除機', ''], ['エレベーター', '昇降機', '昇降機']] },
    { id: 'vehicle', label: '自動車・鉄道・飛行機', words: [['自動車', '馬車', '駕籠'], ['電車', '馬車', '駕籠'], ['列車', '馬車', '駕籠'], ['汽車', '馬車', '駕籠'], ['新幹線', ''], ['地下鉄', ''], ['線路', ''], ['自転車', '馬', '馬'], ['バイク', '馬', '馬'], ['飛行機', ''], ['ヘリコプター', ''], ['トラック', '荷馬車', '大八車'], ['タクシー', '辻馬車', '駕籠'], ['ガソリン', '']] },
    { id: 'firearm', label: '火薬・銃', words: [['手榴弾', ''], ['ダイナマイト', ''], ['ミサイル', ''], ['ピストル', ''], ['ライフル', ''], ['拳銃', ''], ['鉄砲', '弩'], ['大砲', '投石機'], ['火薬', ''], ['爆弾', ''], ['弾丸', '矢'], ['銃', '弩']] },
    { id: 'clock', label: '機械の時計', words: [['時計', '']] },
    { id: 'record', label: '写真・録音・映像', words: [['写真', '肖像画', '絵姿'], ['カメラ', ''], ['映画', '芝居', '芝居'], ['録音', ''], ['録画', ''], ['ビデオ', '']] },
    { id: 'material', label: '近代の素材・道具', words: [['プラスチック', ''], ['ビニール', ''], ['ナイロン', ''], ['コンクリート', '石', '石'], ['アスファルト', '石畳', '石畳'], ['ペットボトル', ''], ['ボールペン', '羽根ペン', '筆'], ['マッチ', '火打ち石'], ['ライター', '火打ち石'], ['缶詰', '']] },
    { id: 'medicine', label: '近代の医療', words: [['抗生物質', ''], ['ワクチン', ''], ['レントゲン', ''], ['注射', '']] },
    { id: 'paper', label: '紙幣・カード', words: [['クレジットカード', ''], ['紙幣', '金貨', '小判']] },
  ];
  const TECH_PRESETS = {
    none: { label: '現代・制限なし', cats: [], loan: false },
    medieval: { label: '中世風（電気・機械・火薬なし）', cats: ['electric', 'vehicle', 'firearm', 'clock', 'record', 'material', 'medicine', 'paper'], loan: false },
    early: { label: '近世風（銃・時計・紙幣はある）', cats: ['electric', 'vehicle', 'record', 'material', 'medicine'], loan: false },
    steam: { label: '蒸気の時代（汽車はある・電気はない）', cats: ['electric', 'record', 'material', 'medicine'], loan: false },
    japanese: { label: '和風・時代もの（外来語も控える）', cats: ['electric', 'vehicle', 'record', 'material', 'medicine', 'paper'], loan: true },
  };
  // 「砂時計」「日時計」「水時計」「花時計」「腹時計」は、時計がない世界でも使える
  const TECH_EXCEPT = { 時計: /[砂日水花腹]$/ };

  // ───── 外来語（和風・時代もの向け） ─────
  const LOANWORDS = [
    ['ドア', '戸・扉'], ['テーブル', '卓・机'], ['ベッド', '寝床・寝台'], ['カーテン', '帳・幕'], ['コップ', '湯呑み・杯'], ['スプーン', '匙'], ['ナイフ', '小刀'],
    ['フォーク', '箸'], ['ケーキ', '菓子'], ['ミルク', '乳'], ['スープ', '汁・吸い物'], ['ワイン', '葡萄酒'], ['ビール', '麦酒'], ['コーヒー', '茶'], ['ジュース', '果汁'],
    ['チャンス', '好機'], ['タイミング', '頃合い'], ['スピード', '速さ'], ['パワー', '力'], ['エネルギー', '力・気力'], ['ショック', '衝撃'], ['イメージ', '印象・姿'],
    ['ミス', 'しくじり・誤り'], ['ペース', '調子・足取り'], ['リズム', '拍子'], ['テンション', '気分'], ['ストレス', '気苦労'], ['プレッシャー', '重圧'],
    ['リーダー', '頭・首領'], ['メンバー', '仲間'], ['チーム', '組・一団'], ['グループ', '一団・組'], ['ルール', '決まり・掟'], ['ゲーム', '遊び・勝負'],
    ['スタート', '始まり'], ['ゴール', '行き着く先'], ['ポイント', '要所'], ['プラン', '策・計画'], ['アイデア', '案・思いつき'], ['アイディア', '案・思いつき'], ['ヒント', '手がかり'],
    ['トラブル', '揉め事'], ['ピンチ', '窮地'], ['ライバル', '好敵手'], ['パートナー', '相棒'], ['ボス', '親玉・頭目'], ['ターゲット', '標的・的'], ['ミッション', '務め・任務'],
    ['プライド', '誇り'], ['ハート', '心'], ['ベスト', '最善'], ['ラスト', '最後'], ['サイン', '合図'], ['メッセージ', '言付け'], ['ニュース', '知らせ'],
    ['スケジュール', '予定'], ['ルート', '道筋'], ['コース', '道筋'], ['スタイル', '様式・姿'], ['デザイン', '意匠'], ['カラー', '色'], ['サイズ', '大きさ'],
    ['キッチン', '台所'], ['トイレ', '厠'], ['シャワー', '行水'], ['タオル', '手拭い'], ['ポケット', '懐・袂'], ['バッグ', '袋・包み'], ['ノート', '帳面'], ['メモ', '書き付け'],
    ['ページ', '丁'], ['リスト', '一覧・目録'], ['パーティー', '宴'], ['プレゼント', '贈り物'], ['サービス', 'もてなし'], ['ホテル', '宿・旅籠'], ['レストラン', '料理屋'],
    ['ベンチ', '腰掛け'], ['ロープ', '縄・綱'], ['ハンマー', '槌'], ['シャツ', '肌着'], ['ズボン', '袴'], ['スカート', '裳'], ['ブーツ', '長靴'], ['コート', '外套・羽織'],
    ['ハンカチ', '手拭い'], ['リボン', '紐・帯'], ['ネックレス', '首飾り'], ['ドレス', '衣装'], ['カード', '札'], ['ボール', '毬・球'], ['ベル', '鈴・鐘'], ['ゲート', '門'],
    ['タワー', '塔'], ['ストーリー', '物語'], ['ヒーロー', '英雄'], ['モンスター', '化け物・妖'], ['パニック', '恐慌・混乱'], ['ダメージ', '痛手'], ['ガード', '守り'],
    ['アタック', '攻め'], ['スキル', '技・腕前'], ['レベル', '腕前・格'], ['ランク', '位・等級'], ['ポジション', '持ち場'], ['オフィス', '詰所・役所'], ['ルーム', '部屋'],
    ['ショップ', '店'], ['マーケット', '市'], ['ランプ', '行灯・灯'], ['ライト', '明かり'], ['ガラス', 'ぎやまん・玻璃'], ['ボタン', '留め具'], ['ペン', '筆'], ['インク', '墨'],
  ];

  /** 設定に「あり」と書いた言葉（「、」や空白区切り） */
  const splitWords = (s) => String(s || '').split(/[\s、,，・／/]+/).map((x) => x.trim()).filter(Boolean);
  const escRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /** 世界観ルールに、本文で調べることが1つでもあるか */
  function active(rules) {
    if (!rules) return false;
    const c = rules.currency || {};
    const u = rules.units || {};
    const cal = rules.calendar || {};
    const t = rules.tech || {};
    return !!((c.units && c.units.length) || (u.list && u.list.length) || cal.era || (cal.months && cal.months.length) || (cal.weekdays && cal.weekdays.length) || cal.noWeek || cal.noClock ||
      (t.cats && t.cats.length) || t.loanwords || (t.extra && splitWords(t.extra).length) || settingActive(rules.setting));
  }

  /**
   * 本文を調べる。text は ruby などを伏せた本文（位置は元の本文と同じ）。
   * 戻り値：[{ start, end, kind, message, suggestion, scope: 'auto'|'all', severity: 'warning'|'info' }]（重なる指摘は長い方だけ）
   */
  function scan(text, rules, opts) {
    opts = opts || {};
    const out = [];
    if (!rules) return out;
    const s = String(text || '');
    const units = ((rules.units && rules.units.list) || []).filter((x) => x && x.name && x.amount > 0 && KIND_LABEL[x.kind]);
    const currency = rules.currency || {};
    const coins = (currency.units || []).filter((x) => x && x.name && x.value > 0);
    const cal = rules.calendar || {};
    const tech = rules.tech || {};
    const allowed = new Set(splitWords(tech.allow));
    (opts.names || []).forEach((n) => allowed.add(n));
    const push = (f) => out.push(f);
    const each = (re, fn) => { re.lastIndex = 0; let m; while ((m = re.exec(s)) !== null) { fn(m); if (m[0] === '') re.lastIndex++; } };

    // 現実の単位
    if (units.length) {
      const kinds = new Set(units.map((x) => x.kind));
      const listOf = (kind) => units.filter((x) => x.kind === kind).map(describeAmount).join('・');
      const words = REAL_UNITS.map((r) => r[0]).sort((a, b) => b.length - a.length).map(escRe).join('|');
      const re = new RegExp('(' + NUM + ')?[ 　]?' + KB + '(' + words + ')' + KA, 'g');
      each(re, (m) => {
        const [, num, word] = m;
        if (!num && NEEDS_NUMBER.has(word)) return;
        const def = REAL_UNITS.find((r) => r[0] === word);
        let kind = def[1];
        if (kind === 'kilo') {
          // 「キロ」は、あとに続く言葉から距離か重さかを決める（「十キロの荷物」「五キロもある」は重さ）
          const after = s.slice(m.index + m[0].length, m.index + m[0].length + 8);
          const heavy = /^(?:の|も|は|ほど|近い|近く|以上|もの)?(?:荷|重|体重|米|肉|鉄|石|砂|袋|樽|箱|塊|岩|鎧|剣|斧|槌|小麦|麦|ある|あった|量|超え)/.test(after);
          kind = kinds.has('weight') && (heavy || !kinds.has('length')) ? 'weight' : 'length';
        }
        const factor = word === 'キロ' && kind === 'weight' ? 1000 : def[2];
        if (!kinds.has(kind)) return; // この種類の単位を決めていなければ指摘しない
        let suggestion = null;
        if (num) {
          const vague = VAGUE.has(num) ? num : '';
          const v = vague ? 1 : parseNum(num);
          if (vague || v > 0) suggestion = convertUnit(vague ? factor : v * factor, kind, units, vague ? true : numStyle(num), vague);
          // 「一ミリも動かない」→「少しも動かない」
          if (!suggestion && !vague && s[m.index + m[0].length] === 'も' && v * factor <= 0.05) suggestion = '少し';
        }
        push({ start: m.index, end: m.index + m[0].length, kind: 'unit', scope: 'auto', severity: 'warning',
          message: `この世界の${KIND_LABEL[kind]}の単位は ${listOf(kind)} です${word === 'キロ' && kinds.has('length') && kinds.has('weight') ? `（「キロ」を${KIND_LABEL[kind]}として換算しました）` : ''}`, suggestion });
      });
      const reL = /([0-9０-９]+(?:[.．][0-9０-９]+)?)[ 　]?(km|cm|mm|kg|mg|ｋｍ|ｃｍ|ｍｍ|ｋｇ)(?![A-Za-zＡ-Ｚａ-ｚ])/g;
      each(reL, (m) => {
        const key = toHalf(m[2]).replace(/[ａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
        const [kind, factor] = LATIN_UNITS[key] || [];
        if (!kind || !kinds.has(kind)) return;
        push({ start: m.index, end: m.index + m[0].length, kind: 'unit', scope: 'auto', severity: 'warning',
          message: `この世界の${KIND_LABEL[kind]}の単位は ${listOf(kind)} です`, suggestion: convertUnit(parseNum(m[1]) * factor, kind, units, numStyle(m[1]), '') });
      });
    }

    // 現実のお金・設定にない硬貨
    if (coins.length) {
      const names = coins.slice().sort((a, b) => b.value - a.value).map((c) => c.name);
      const msg = `この世界のお金は ${names.join('・')} です`;
      const reYen = new RegExp('(?<![〇一二三四五六七八九十百千万億0-9０-９])(' + NUM + ')(万|億)?円(?![形周滑満熟盤弧柱錐陣卓舞])|[¥￥][ 　]?([0-9０-９,，]+)', 'g');
      if (!names.includes('円')) each(reYen, (m) => { // 「円」をお金に決めている世界（現代の日本など）では、円はそのまま
        const num = m[1] || m[3];
        // 「関東一円」「辺り一円」（その辺り一帯）は、お金ではない
        if (m[1] === '一' && !m[2] && /[一-龯り]$/.test(s.slice(Math.max(0, m.index - 1), m.index))) return;
        let suggestion = null;
        if (currency.yen > 0 && !VAGUE.has(num)) {
          const yen = parseNum(num) * (m[2] === '万' ? 1e4 : m[2] === '億' ? 1e8 : 1);
          if (yen > 0) suggestion = convertYen(yen, currency, numStyle(num));
        }
        push({ start: m.index, end: m.index + m[0].length, kind: 'money', scope: 'auto', severity: 'warning', message: msg + (currency.yen > 0 ? `（${names[names.length - 1]}1枚＝およそ${currency.yen}円として換算）` : ''), suggestion });
      });
      const foreign = REAL_MONEY.filter((w) => !names.includes(w));
      if (foreign.length) each(new RegExp(KB + '(' + foreign.join('|') + ')' + KA, 'g'), (m) => {
        push({ start: m.index, end: m.index + m[0].length, kind: 'money', scope: 'auto', severity: 'warning', message: msg, suggestion: null });
      });
      // 設定にない硬貨（「〜貨」「〜銭」の硬貨を決めているとき。造語の「黒聖貨」なども）
      const suffixes = Array.from(new Set(names.map((n) => n.slice(-1)).filter((c) => c === '貨' || c === '銭')));
      if (suffixes.length) {
        // 似た名前（「黒聖貨」と「黒星貨」など）なら、言い換えの案に
        const similar = (w) => names.find((n) => n.length === w.length && n.slice(-1) === w.slice(-1) && Array.from(n).filter((c, i) => c !== w[i]).length === 1);
        each(new RegExp('(?<![一-龯々])([一-龯々]{1,3}[' + suffixes.join('') + '])(?![一-龯々])', 'g'), (m) => {
          const w = m[1];
          if (names.includes(w) || allowed.has(w) || COMMON_MONEY.has(w)) return;
          // 「六十銭」は、「銭」という名前のお金を数えている
          if (names.includes(w.slice(-1)) && /^[〇零一二三四五六七八九十百千万億数何幾]+$/.test(w.slice(0, -1))) return;
          const near = similar(w);
          push({ start: m.index, end: m.index + w.length, kind: 'coin', scope: 'all', severity: 'info',
            message: near ? `「${w}」は設定資料のお金にありません。「${near}」の書き間違いでなければ、新しいお金として設定資料に足してください（この世界のお金：${names.join('・')}）` : `「${w}」は設定資料のお金にありません（${names.join('・')}）。新しいお金なら、設定資料に足してください`,
            suggestion: near || null });
        });
      }
    }

    // 暦と時刻
    const weekdays = (cal.weekdays || []).filter(Boolean);
    if (weekdays.length || cal.noWeek) {
      each(/([月火水木金土日])曜日?/g, (m) => {
        const i = '月火水木金土日'.indexOf(m[1]);
        const sug = weekdays.length === 7 ? weekdays[i] : null;
        push({ start: m.index, end: m.index + m[0].length, kind: 'calendar', scope: 'auto', severity: 'warning',
          message: cal.noWeek ? 'この世界には曜日がありません' : `この世界の曜日は ${weekdays.join('・')} です`, suggestion: sug });
      });
    }
    if (cal.era) {
      each(new RegExp('(' + REAL_ERAS.join('|') + ')', 'g'), (m) => {
        push({ start: m.index, end: m.index + m[0].length, kind: 'calendar', scope: 'auto', severity: 'warning', message: `この世界の年の数え方は「${cal.era}」です`, suggestion: m[1] === '紀元前' || m[1] === '紀元後' ? null : cal.era });
      });
    }
    const months = (cal.months || []).filter(Boolean);
    if (months.length === 12) {
      each(new RegExp('(?<![〇一二三四五六七八九十百0-9０-９ヶか])(' + '[0-9０-９]{1,2}|十[一二]?|[一二三四五六七八九]' + ')月(?![曜間]|ほど|ばかり|あまり|余り|も|後|前|ぶり|経|が経|半|分)', 'g'), (m) => {
        const n = parseNum(m[1]);
        if (!(n >= 1 && n <= 12)) return;
        push({ start: m.index, end: m.index + m[0].length, kind: 'calendar', scope: 'auto', severity: 'info', message: `この世界の${n}番目の月は「${months[n - 1]}」です（暦の月の名前）`, suggestion: months[n - 1] });
      });
    }
    if (cal.noClock) {
      const note = `この世界には時計がありません${cal.timeNote ? `（時刻の言い方：${cal.timeNote}）` : ''}`;
      // 「一時」は「一時的・一時は」などが多いので除く。「十分」は「十分後」のように時間のときだけ
      each(new RegExp('(?<![〇一二三四五六七八九十百0-9０-９])(' + NUM + ')(時(?![代間期点折計刻限差速雨化局勢世節頃中的]))', 'g'), (m) => {
        if (m[1] === '一' || VAGUE.has(m[1])) return;
        push({ start: m.index, end: m.index + m[0].length, kind: 'clock', scope: 'auto', severity: 'warning', message: note, suggestion: null });
      });
      each(new RegExp('(?<![〇一二三四五六七八九十百0-9０-９])(' + NUM + ')(分(?=後|前|間|ほど|程|おき|ごと|過ぎ|足らず|も経|が経)|秒)', 'g'), (m) => {
        push({ start: m.index, end: m.index + m[1].length + 1, kind: 'clock', scope: 'auto', severity: 'warning', message: note, suggestion: null });
      });
    }

    // 文明の水準（この世界にないもの）
    const cats = new Set(tech.cats || []);
    const techWords = [];
    TECH.forEach((c) => { if (cats.has(c.id)) c.words.forEach(([w, sug, ja]) => techWords.push({ w, sug, ja, label: c.label })); });
    splitWords(tech.extra).forEach((w) => techWords.push({ w, sug: '', label: '' }));
    techWords.filter((t) => !allowed.has(t.w)).sort((a, b) => b.w.length - a.w.length).forEach((t) => {
      const kata = /^[ァ-ヴー]+$/.test(t.w);
      each(new RegExp((kata ? KB : '') + escRe(t.w) + (kata ? KA : ''), 'g'), (m) => {
        const ex = TECH_EXCEPT[t.w];
        if (ex && ex.test(s.slice(Math.max(0, m.index - 1), m.index))) return;
        // 1文字の語が熟語の一部のとき（「銃眼」など）は、置き換えると別の語になるので案を出さない
        const inCompound = t.w.length === 1 && /[一-龯]/.test(s[m.index + 1] || '');
        const sug = (tech.loanwords && t.ja) || t.sug;
        push({ start: m.index, end: m.index + t.w.length, kind: 'tech', scope: 'all', severity: 'warning',
          message: `「${t.w}」はこの世界にありません${t.label ? `（文明の水準：${t.label}なし）` : ''}${sug ? `。言い換え例：「${sug}」` : ''}`, suggestion: inCompound ? null : (sug || null) });
      });
    });

    // 外来語（和風・時代もの）
    if (tech.loanwords) {
      const map = new Map(LOANWORDS.filter(([w]) => !allowed.has(w)));
      each(/[ァ-ヴー]+/g, (m) => {
        const alt = map.get(m[0]);
        if (!alt) return;
        push({ start: m.index, end: m.index + m[0].length, kind: 'loan', scope: 'auto', severity: 'info',
          message: `カタカナの外来語「${m[0]}」（和風・時代ものの世界では、言い換え例：「${alt}」）`, suggestion: alt.split('・')[0] });
      });
    }

    // 舞台（惑星）：月・太陽の数、一日・一年の長さ、季節、地球の地名
    scanSetting(s, rules.setting, push, each, opts);

    // 重なる指摘は、長い方（先に見つけた方）だけ残す
    out.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
    const kept = [];
    let lastEnd = -1;
    out.forEach((f) => { if (f.start >= lastEnd) { kept.push(f); lastEnd = f.end; } });
    return kept;
  }

  // ───── 舞台（どこの世界か・惑星の性質） ─────
  const SETTING_KINDS = [
    ['', '決めていない'],
    ['japan', '現代の日本'],
    ['japan-past', '昔の日本（時代もの・架空の歴史）'],
    ['earth', '地球（日本以外の国・架空の国）'],
    ['isekai', '地球によく似た別の世界（異世界）'],
    ['planet', '地球ではない惑星'],
    ['space', '宇宙（宇宙船・宇宙基地）'],
  ];
  const ATMOS = [['earth', '地球と同じ（酸素がある）'], ['thin', '酸素が薄い（高い山の上のよう）'], ['rich', '酸素が濃い'], ['no-oxygen', '酸素がない（二酸化炭素・窒素など）'], ['toxic', '有毒（硫黄・メタンなど）'], ['none', '大気がない（真空）']];
  const WATERS = [['sea', '海がある（液体の水）'], ['little', '水が少ない（砂漠の星）'], ['ice', '水は凍っている（氷の星）'], ['none', '水がない'], ['other', '水ではない液体の海（メタンなど）']];
  const SUN_COLORS = ['', '白', '黄', 'オレンジ', '赤', '青'];
  /** 舞台が惑星（地球以外の世界）か：重力・大気などの項目を使う */
  const isOtherWorld = (st) => !!st && ['isekai', 'planet', 'space'].includes(st.kind);
  const numOr = (v, d, lo, hi) => (Number.isFinite(+v) && v !== '' && v !== null ? Math.max(lo, Math.min(hi, +v)) : d);
  /** 保存するときの形に揃える（読み込んだ作品の変な値も直す） */
  function normSetting(raw) {
    const o = raw && typeof raw === 'object' ? raw : {};
    const str = (v, n) => (typeof v === 'string' ? v.slice(0, n || 200) : '');
    const pick = (v, list, d) => (list.some(([k]) => k === v) ? v : d);
    const fine = [...new Set((Array.isArray(o.fine) ? o.fine : []).filter((x) => typeof x === 'string' && /^[a-z0-9]{1,12}$/.test(x)))].slice(-200); // 「これでよい」にした知らせの印
    return {
      kind: pick(o.kind, SETTING_KINDS, ''),
      name: str(o.name, 60),
      gravity: numOr(o.gravity, 1, 0.01, 50),
      size: numOr(o.size, 1, 0.001, 500),
      heroId: typeof o.heroId === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(o.heroId) ? o.heroId : '',
      dayHours: numOr(o.dayHours, 24, 0.1, 100000),
      yearDays: numOr(o.yearDays, 365, 1, 1000000),
      moons: Math.round(numOr(o.moons, 1, 0, 99)),
      moonNames: str(o.moonNames, 200),
      suns: Math.round(numOr(o.suns, 1, 0, 9)),
      sunColor: SUN_COLORS.includes(o.sunColor) ? o.sunColor : '',
      seasons: ['yes', 'no'].includes(o.seasons) ? o.seasons : '',
      tempC: numOr(o.tempC, 15, -273, 1000),
      atmosphere: pick(o.atmosphere, ATMOS, 'earth'),
      pressure: numOr(o.pressure, 1, 0, 1000),
      breath: str(o.breath, 40),
      water: pick(o.water, WATERS, 'sea'),
      liquid: str(o.liquid, 40),
      noEarth: !!o.noEarth,
      note: str(o.note, 4000),
      elements: (Array.isArray(o.elements) ? o.elements : []).filter((x) => x && typeof x === 'object').slice(0, 50).map((x) => ({ name: str(x.name, 40), desc: str(x.desc, 400) })),
      ...(fine.length ? { fine } : {}),
    };
  }
  /** 本文で調べることがあるか（地球の時間と違う・月や太陽の数が違う・季節がない・地球の地名を出さない） */
  function settingActive(st) {
    if (!isOtherWorld(st)) return false;
    return st.dayHours !== 24 || st.yearDays !== 365 || st.moons !== 1 || st.suns !== 1 || st.seasons === 'no' || st.noEarth;
  }
  const KNUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, ふた: 2, み: 3, よ: 4 };
  const toCount = (w) => { const h = toHalf(w || ''); return /^\d+$/.test(h) ? +h : KNUM[w] || parseSmall(w) || 0; };
  const fmtH = (n) => (Math.round(n * 10) / 10).toString();
  /** 本文の、月や太陽の数・一日や一年の長さ・季節・地球の地名を、舞台の設定と照らし合わせる */
  function scanSetting(s, st, push, each, opts) {
    if (!isOtherWorld(st)) return;
    const earthlings = !!(opts && opts.earthlings);
    const CN = '([0-9０-９]+|[一二三四五六七八九十])';
    const countRe = (thing) => new RegExp(`${CN}つの${thing}|${thing}が${CN}つ|(双子|ふたご|ふたつ|二連)の${thing}`, 'g');
    const where = st.name ? `「${st.name}」` : 'この世界';
    // 月の数
    each(countRe('月'), (m) => {
      const n = m[3] ? 2 : toCount(m[1] || m[2]);
      if (n && n !== st.moons) push({ start: m.index, end: m.index + m[0].length, kind: 'setting', scope: 'all', severity: 'warning', message: `${where}の月（衛星）は${st.moons}つの設定です（本文：「${m[0]}」）`, suggestion: null });
    });
    if (st.moons === 0) {
      each(/満月|新月|三日月|半月|月明かり|月光|月夜|月の光|月が(?:昇|のぼ|沈|出|輝|照|浮か|雲)/g, (m) => {
        push({ start: m.index, end: m.index + m[0].length, kind: 'setting', scope: 'all', severity: 'warning', message: `${where}には月（衛星）がない設定です（本文：「${m[0]}」）`, suggestion: null });
      });
    }
    // 太陽の数
    each(countRe('太陽'), (m) => {
      const n = m[3] ? 2 : toCount(m[1] || m[2]);
      if (n && n !== st.suns) push({ start: m.index, end: m.index + m[0].length, kind: 'setting', scope: 'all', severity: 'warning', message: `${where}の太陽（恒星）は${st.suns}つの設定です（本文：「${m[0]}」）`, suggestion: null });
    });
    // 一日・一年の長さ
    if (st.dayHours !== 24) {
      each(/(?:一日|1日|１日)(?:は|が|の長さは|中|じゅう)?[^。\n]{0,8}?(二十四|24|２４)時間|(二十四|24|２４)時間(?:で|が)?[^。\n]{0,4}?(?:一日|1日|１日)/g, (m) => {
        push({ start: m.index, end: m.index + m[0].length, kind: 'setting', scope: 'all', severity: 'warning', message: `${where}の一日は${fmtH(st.dayHours)}時間の設定です（本文：「${m[0]}」）`, suggestion: null });
      });
    }
    if (st.yearDays !== 365) {
      each(/(三百六十五|365|３６５)日/g, (m) => {
        push({ start: m.index, end: m.index + m[0].length, kind: 'setting', scope: 'all', severity: 'warning', message: `${where}の一年は${fmtH(st.yearDays)}日の設定です（本文：「${m[0]}」）`, suggestion: null });
      });
    }
    // 季節がない
    if (st.seasons === 'no') {
      each(/四季|季節が(?:巡|めぐ|移|変わ)|季節の変わり目|(?:春|夏|秋|冬)(?:が来|が訪れ|がやって|になっ|になる|めい|らし|の(?:日差し|陽射し|風|夜|朝|空|終わり|訪れ|花|雨|雪|宵))/g, (m) => {
        push({ start: m.index, end: m.index + m[0].length, kind: 'setting', scope: 'all', severity: 'info', message: `${where}には季節がない設定です（本文：「${m[0]}」）`, suggestion: null });
      });
    }
    // 地球・日本の地名
    if (st.noEarth) {
      each(/地球|日本(?!語)|東京|大阪|京都|アメリカ|イギリス|フランス|ドイツ|中国|ヨーロッパ|ロシア/g, (m) => {
        push({ start: m.index, end: m.index + m[0].length, kind: 'setting', scope: earthlings ? 'all' : 'auto', severity: earthlings ? 'info' : 'warning',
          message: `${where}は地球と関わりのない世界の設定ですが、「${m[0]}」が出てきます${earthlings ? '（地球から来た人物の回想や台詞なら問題ありません）' : ''}`, suggestion: null });
      });
    }
  }

  /**
   * 惑星の大きさから分かること：直径・一周・表面積、重力から求めた星の密度、地平線までの距離。
   * 表面の重力は「密度 × 半径」に比例するので、密度＝地球の密度 × 重力 ÷ 大きさ
   */
  function planetFacts(st) {
    const size = st && st.size > 0 ? st.size : 1;
    const g = st && st.gravity > 0 ? st.gravity : 1;
    const r = 6371 * size;
    const round = (v, d) => Math.round(v * Math.pow(10, d)) / Math.pow(10, d);
    const densityRatio = g / size;
    return {
      diameter: Math.round(2 * r), circumference: Math.round(2 * Math.PI * r), radius: Math.round(r),
      areaMkm2: Math.round(4 * Math.PI * r * r / 10000), areaRatio: round(size * size, 2),
      areaText: (() => { const a = 4 * Math.PI * r * r; return a >= 1e8 ? `${round(a / 1e8, 1)}億km²` : `${Math.round(a / 1e4).toLocaleString('ja-JP')}万km²`; })(),
      densityRatio: round(densityRatio, 2), density: round(5.51 * densityRatio, 1),
      horizon: round(Math.sqrt(2 * r * 0.0016), 1), // 目の高さ 1.6m
    };
  }
  /** 主人公：舞台で選んだ人物、なければ役割が「主人公」の人物 */
  function heroOf(project) {
    const people = ((project && project.entries) || []).filter((e) => e.type === 'character');
    const st = project && project.rules && project.rules.setting;
    return (st && st.heroId && people.find((e) => e.id === st.heroId)) || people.find((e) => /主人公/.test((e.fields || {}).role || '')) || null;
  }
  const EARTH_BODY = ['transfer', 'time']; // 地球の体のまま来た
  const FROM_EARTH = ['reborn', 'transfer', 'time']; // 地球の記憶がある

  /**
   * 舞台の設定どうしの食い違い（生き物が生きられない・水がないのに海の生き物がいる・重力で飛べない など）。
   * project：作品（entries と rules.setting を使う）。戻り値：[{ level: 'error'|'warning'|'info', message, entryId? }]
   */
  /** 地図と舞台：世界地図の横幅（＝赤道一周）が星の大きさと合うか、水のない星に川がないか */
  function mapIssues(project, raw, out) {
    const st = normSetting(raw);
    if (!st.kind || st.kind === 'space') return;
    const other = isOtherWorld(st);
    const circ = planetFacts(other ? st : { size: 1, gravity: 1 }).circumference;
    const where = other ? (st.name ? `「${st.name}」` : 'この星') : '地球';
    const fmt = (v) => Math.round(v).toLocaleString('ja-JP');
    (project.maps || []).forEach((m) => {
      if (!m || !(m.gw > 0)) return;
      const nm = `地図「${m.name || '地図'}」`;
      const kpc = (m.style && m.style.kmPerCell) || 4;
      const width = m.gw * kpc;
      const world = m.style && (m.style.world || (m.style.grid === 'latlon' && !m.real && !m.region)); // 国や地方の地図は、線を出していても、星全体の地図ではない（js/mapengine.js の isWorld と同じ考え方）
      if (world && Math.abs(width / circ - 1) > 0.1) out.push({ level: 'info', mapId: m.id, message: `${nm}は世界地図ですが、横幅（約${fmt(width)}km）が${where}の赤道一周（約${fmt(circ)}km）と合っていません。地図の設定の「惑星の大きさに合わせる」で揃えると、距離や旅の日数が${where}の大きさで出ます` });
      else if (!world && width > circ * 0.5) out.push({ level: 'warning', mapId: m.id, message: `${nm}の横幅（約${fmt(width)}km）が、${where}の一周（約${fmt(circ)}km）の半分を超えています。縮尺（1マス＝何km）を確かめてください` });
      if (other && st.water === 'none') {
        const rivers = (m.lines || []).filter((ln) => ln && (ln.kind === 'river' || ln.kind === 'stream')).length;
        if (rivers && !/川|流れ|液|溶岩|砂の/.test(st.note || '')) out.push({ level: 'warning', mapId: m.id, message: `${where}は水がない星ですが、${nm}に川が${rivers}本あります。水ではないもの（溶岩・砂など）の流れなら、舞台のメモに書いておきましょう` });
      }
    });
  }
  const deg = (t) => `${String(Math.round(t * 10) / 10).replace('-', '−')}℃`;
  /**
   * 星そのものの食い違い（海が液体でいられるか・空気が残るか・大きさと重力が合うか）。
   * A：Planet.air の結果。because(re, k)：舞台のメモなどに、その理由が書いてあるか（k … TOLD の、どの話か）。crowd：人物がいるか（いれば、息のことは人物のほうで言う）
   */
  function starIssues(st, A, where, because, LIQ_OK, crowd, out) {
    const Pl = NS.Planet;
    const t = st.tempC;
    const say = (level, message) => out.push({ level, message });
    // 海
    if (st.water === 'sea' && st.atmosphere === 'none') say('warning', '大気がない（真空の）星では、液体の水は蒸発するか凍るかして、海のままではいられません');
    else if (st.water === 'sea' && !because(LIQ_OK, 'sea')) {
      if (A.boil == null) say('warning', `${where}の気圧（地球の${st.pressure}倍）は低すぎて、液体の水の海は残れません（氷から、じかに水蒸気になります。水が液体でいられるのは、地球の約0.006倍からです）`);
      else if (t >= Pl.CRITICAL) say('warning', `${where}の平均気温は${deg(t)}です。約374℃より熱いと、気圧がどんなに高くても、液体の水の海は残れません`);
      else if (t >= A.boil) say('warning', `${where}の平均気温は${deg(t)}ですが、気圧が地球の${st.pressure}倍の星では、水は約${Math.round(A.boil)}℃で沸いてしまいます。液体の水の海があるなら、気圧をもっと高くするか、海の場所だけ涼しいなどの理由が要ります`);
      else if (t <= -10) say('warning', `${where}の平均気温は${deg(t)}ですが、液体の水の海があります。海の水は約−2℃で凍ります（地球の計算では、星全体の平均が0℃を下回るころから、海のほとんどが凍っていくとされます）。凍らない理由（地熱で温かい・海の場所だけ暖かいなど）を舞台のメモに書いておきましょう`);
      else if (t < 0) say('info', `${where}の平均気温は${deg(t)}で、海の多くが氷におおわれる寒さです（地球の平均は約15℃）。赤道の近くだけ凍らずに残る、などと決めておけます`);
    }
    if (st.water === 'ice' && t > 0 && !because(/魔|呪|溶けな|融けな|とけな|理由/, 'sea')) say('warning', `${where}の水は凍っている設定ですが、平均気温は${deg(t)}です。0℃より暖かい所では氷はとけるので、平均気温を0℃より下にするとそろいます（地球の平均は約15℃）`);
    if (st.water === 'other') {
      const q = Pl.liquidAt(st.liquid, t, A.p);
      if (st.atmosphere === 'none' && !(q && q.calm)) say('warning', `大気がない（真空の）星では、${st.liquid || 'メタン'}のような蒸発しやすい液体は、海のままではいられません（溶岩や溶けた金属のように、蒸発しにくい物なら残れます）`);
      else if (q && q.state === 'solid' && !because(/熱|火山|魔|理由/, 'sea')) say('info', `${where}の平均気温は${deg(t)}ですが、${q.name}は約${deg(Math.round(q.melt))}より冷たいと固まります。${q.name}の海があるなら、海の下から熱が出ているなどの理由があると、説得力が増します`);
      else if (q && q.state === 'gas' && !q.calm && !because(/魔|理由/, 'sea')) say('warning', q.boil > q.melt
        ? `${where}の平均気温は${deg(t)}ですが、この気圧では、${q.name}は約${deg(Math.round(q.boil))}で気体になります。${q.name}の海にするなら、平均気温を${deg(Math.round(q.melt))}〜${deg(Math.round(q.boil))}にするとそろいます`
        : `${where}の気圧（地球の${st.pressure}倍）は低すぎて、${q.name}は液体の海でいられません`);
    }
    // 空気
    if (st.atmosphere !== 'none' && A.none && !crowd) say('info', `${where}の気圧は地球の${st.pressure}倍しかなく、人の体にとっては、大気がないのとほぼ同じです（火星は約0.006倍）`);
    if (A.p >= 0.1 && Pl.leaks(st.size, st.gravity, t) && !because(/魔|結界|ドーム|人工|装置|機械|補[うっわ]|空気を(?:作|つく|生み)|作り続け|作られ続け|[わ湧]き出|噴き出|吹き出|吐き出|留め|とどめ|閉じ込め|逃げな|空気が残|理由/)) say('info', `${where}は、大きさと重力から、空気が宇宙へ逃げやすい星です（星を飛び出す速さが秒速 約${Pl.about(Pl.escapeKmS(st.size, st.gravity))}km。地球は約11km、空気のほとんどを失った火星は約5km）。空気が残っている理由があると、説得力が増します`);
    // 大きさと重力（星が何でできているか）
    if (st.size !== 1 || st.gravity !== 1) {
      const q = Pl.gravities(st.size);
      const g = st.gravity;
      const both = `大きさ（地球の${st.size}倍）`;
      const fit = Pl.about(Pl.sizeFor(g));
      if (g > q.iron * 1.1) { if (!because(/中性子|縮退|人工重力|魔力|魔[法術](?:で|によ|の力|のおかげ)|理由/)) say('warning', `${both}に対して、重力（${g}倍）が強すぎます。鉄だけでできた星でも、この大きさなら重力は約${Pl.about(q.iron)}倍までで、岩や鉄の星ではありえない重さです（地球のような岩の星にするなら、大きさを約${fit}倍にするとそろいます）`); }
      else if (g > q.heavy) { if (!because(/鉄|金属|重い|人工重力|魔力|魔[法術](?:で|によ|の力|のおかげ)|理由/)) say('info', `${both}と重力（${g}倍）から、${where}は、ほとんど鉄でできた重い星になります（地球のような岩の星にするなら、大きさは約${fit}倍がめやすです）`); }
      else if (g < q.ice * 0.9) { if (!because(/ガス|雲|浮|空中|空洞|人工重力|魔力|魔[法術](?:で|によ|の力|のおかげ)|理由/)) say('warning', `${both}に対して、重力（${g}倍）が弱すぎます。${5.51 * g / st.size < 1 ? '水より軽い星になり' : '水や氷だけの星よりも軽く'}、地面のない、ガスの星の重さです（地球のような岩の星にするなら、大きさを約${fit}倍にするとそろいます）`); }
      else if (g < q.rock * 0.9 && !because(/氷|水の星|水が多|ガス|空洞|軽い|人工重力|魔力|魔[法術](?:で|によ|の力|のおかげ)|理由/)) say('info', `${both}の岩の星なら、重力は約${Pl.about(q.rock)}〜${Pl.about(q.earth)}倍になります。重力が${g}倍の${where}は、水や氷がとても多いか、厚いガスをまとった、軽い星です（地球のような岩の星にするなら、大きさは約${fit}倍がめやすです）`);
    }
    const least = Pl.shortestDay(st.size, st.gravity);
    if (st.dayHours < least && !because(/魔|理由/)) say('warning', `一日が${fmtH(st.dayHours)}時間だと、赤道では回る勢いが重力に勝って、地面の物が飛んでいってしまいます（${where}では、約${Pl.about(least)}時間が限りです）`);
  }
  /** 舞台の空気を、ひと言で（「酸素は地球の平地の約50%ぶん（標高 約5,500mと同じくらい）・水は約82℃で沸く」） */
  function airText(raw) {
    const st = normSetting(raw);
    const A = NS.Planet.air(st);
    const water = A.boil == null ? '水は液体でいられない' : `水は約${Math.round(A.boil)}℃で沸く`;
    if (st.atmosphere === 'none') return '空気がない（真空）。音は伝わらず、火も燃えない・' + water;
    const ox = A.bad ? (A.bad === 'toxic' ? '体に毒の空気' : '酸素がない（火も燃えない）')
      : A.none ? '人の体には、空気がないのとほぼ同じ'
        : st.atmosphere === 'rich' ? '酸素が地球より濃い'
          : Math.abs(A.eq - 1) < 0.02 ? '酸素は地球の平地と同じ'
            : A.eq > 1 ? `酸素は地球の平地の約${NS.Planet.about(A.eq)}倍ぶん`
              : `酸素は地球の平地の約${Math.round(A.eq * 100)}%ぶん（標高 約${A.alt.toLocaleString('ja-JP')}mと同じくらい）`;
    return [ox, water, A.fire === 'easy' ? '火がつきやすく、燃え広がりやすい' : A.fire === 'hard' ? '酸素の割合が低いので、火は燃えにくい' : ''].filter(Boolean).join('・');
  }
  // ───── 「わけ」が書いてあるか（書いてあれば、知らせない）─────
  // 知らせの文で「こう書けます」と勧めた言葉は、必ずここにも入れる（tests/planet.test.js で確かめている）
  /** 息をする道具・場所・魔法（だれでも助かるもの） */
  const BREATH_AID = '真空|宇宙服|防護服|ドーム|呼吸器|呼吸用|マスク|防毒|ガスマスク|酸素ボンベ|ボンベ|結界|加護|魔[力法術]で(?:生き|息|呼吸|守|空気)|魔[力法術]の(?:膜|泡|空気)|空気の(?:膜|泡|玉|層)';
  /** 息をしなくてよい・慣れている体（その体の人や生き物だけのもの） */
  const BREATH_BODY = '呼吸しない|呼吸を?必要としない|呼吸が?(?:いら|要ら)ない|息をしない|息を?しなくて|適応|慣れ|体の(?:しくみ|仕組み|つくり)が|を吸(?:って|い|う)|光合成|鉱物の体|結晶の体|機械の体|人工の体|(?:空気|酸素|呼吸)[をがは]?(?:あまり|ほとんど)?(?:必要とし|いら|要ら)な|(?:薄い空気|少ない酸素|毒)(?:の中)?でも|毒(?:に(?:耐|強|慣)|が(?:効|き)か)';
  const BREATH_OK = new RegExp(`${BREATH_AID}|${BREATH_BODY}`);
  const BREATH_AID_RE = new RegExp(BREATH_AID);
  const FLY_OK = /魔力|魔法|浮く|浮か|浮遊|ガス袋|気嚢|反重力|風を操/;
  const STRONG_OK = /骨が太|骨は太|太い骨|背が低|背は低|がっしり|頑丈|丈夫|重力に|水中|水の中|海で暮ら|魔力|魔法|低い姿勢|慣れ|四つ足|四足|四本足|車輪|車いす|車椅子|強化服|外骨格|人工重力/;
  const COLD_OK = /寒|氷|雪|冬眠|毛皮|凍|地熱|温泉|暖|温か|あたたか|特別な服/;
  const HEAT_OK = /暑|熱|冷|涼|日陰|地下|夜/;
  const LIQ_OK = /地熱|塩分?が濃|塩辛|塩から|温泉|火山|魔力|魔[法術](?:で|によ|の力|のおかげ)|暖か|温か|あたたか|涼し|凍らな|沸[かき]な|理由/;
  const MIX_OK = /混ざり方|割合|窒素|ヘリウム|慣れ/;
  // その話をしている文か
  const AIR = /空気|大気|息|呼吸|酸素|気圧|真空|外に出|外で/;
  const WEIGHT = /重力|体重|重い|重く|重さ|軽い|軽く|体つき|体の/;
  const ALL = /空気|大気|息|呼吸|酸素|気圧|真空|重力|重い|重さ|軽い|海|水|湖|氷|凍|沸|気温|暑|寒|熱/;
  /*
   * 「舞台のメモ（理由づけ）」は、わけを書くための欄。決まった言葉でなくても、わけと読めれば、書いてあると見る。
   * [その話をしている文か, 同じ文の中の、わけらしい言葉（〜ので・〜だけ・道具・暮らし方）, それだけで、わけと分かる言葉]
   */
  const LINK = 'ので|だから|[いたるう]から[、。]|ため[、にの]|おかげ|せい[でか、]|ように|ぶん[、だ]|だけ|しか(?:な|い)|限られ|でも|ても|平気|平然|大丈夫|問題[なは]|なじ|慣|に強[いく]|耐|適応|進化|守|防|浄|装置|道具|機械|仕掛|薬|首飾|指輪|魔法|魔術|魔力|魔石|精霊|加護|呪|人工|特別|打ち消|弱め|分解|無害|置きか|作[らりるっ]';
  const TOLD = {
    air: [/空気|大気|息|呼吸|酸素|気圧|外[にへではを]|毒|瘴気|霧/, new RegExp(`${LINK}|服|面をつけ|面を着け|袋|缶|布|吐き出|[がを]出[るすし]|きれい|満た|まとわ|こして|温室|地下|洞窟|谷|低地|塔|天井|屋根|内側|部屋|基地|風車|持ち歩|背負`), /地下|地の底|土の下|洞窟|トンネル|天井|屋根|(?:丸い|透明な|光の|薄い)?膜|殻の|壁の[内中]|密閉|気密|温室|(?:船|艦|基地|施設|建物|部屋|塔|城)の中|船で暮ら|谷の?底|低地|高い塔|肺[がはをに]|血[がは]濃|機械に?(?:置き|変え|なっ)|機械の(?:体|人)|人形|体を作り[変か]え|空気[のがもは]?濃|酸素[のがもは]?(?:濃|多)|峡谷|低い土地|岩の中|(?:びん|瓶)の中|管を通|頭巾|幽霊|霊体|(?:空気|酸素)の(?:実|びん|瓶|井戸|袋|石|部屋)|何ともな|毒[^。]{0,8}(?:食べる|栄養|遠の|消え|禁じ)/],
    sea: [/海|波|氷|凍|沸|蒸発/, /ので|だから|[いたるう]から[、。]|ため[、に]|おかげ|せい[でか、]|ように|熱|火山|魔力|魔法|魔術|呪|精霊|加護|装置|機械|人工|塩|しょっぱ|成分|まじ|混[ざじ]|固まらな|凍らな|沸[かき]な|蒸発しな|とけ|溶け|融け|ぬるい|暖|温|あたたか|涼|昼の側|片面|赤道|だけ[^。]{0,8}(?:凍|開|残|液|海|光)|かき[回混]|引力|油|(?:氷|海面|表面)[^。]{0,14}下/, /(?!)/],
    cold: [/(?!)/, /(?!)/, /火[をのでが]|炎|薪|たきび|焚|毛|脂肪|地の底|土の下|地下|洞窟|火山|赤道|低地|谷|太陽の石|着込|厚着|南[にの]/],
    heat: [/(?!)/, /(?!)/, /土の下|洞窟|極地|極の|果て|北[のに]|高台|高地|山の上|高い山|谷|風の通|布|日よけ|日傘|うろこ|鱗|焼けな|水辺|オアシス|海辺|(?:朝|夕)[^。]{0,8}(?:働|動|出|歩|起き|だけ)/],
    weight: [/重力|重さ|体重|体を|体[がは]/, new RegExp(`${LINK}|石[をがで]|軽く|浮`), /床を?は[っい]|這|はって進|橇|そりに|乗り物|装甲|補助具|(?:水|湖|海)の中|泳いで|横にな|寝たまま|筋肉|筋力|背骨|鍛え|(?:骨|体|足|腕|腰|首)[^。]{0,8}(?:太|短|強|頑丈|丈夫|低|二本|四本|六本|金属|鉄)|[四六八]本の?足|平屋|腹ばい|背[がは][^。]{0,14}(?:低|しかな|子ども)|空に浮/],
  };
  /** 空気の薄さの「せいで起きること」（空はいつも黒い、など）は、息ができるわけではないので、除いてから読む */
  const memoOf = (note) => String(note || '').replace(/ため息|息をの[むみん]/g, '').replace(/(?:空気|大気|酸素)[がはも](?:ほとんど|まったく)?(?:な|薄|うす|少な)[いく](?:ので|から|ため)/g, '').split(/[。\n！？!?]/);
  const toldIn = (memo, k) => memo.some((s) => (TOLD[k][0].test(s) && TOLD[k][1].test(s)) || TOLD[k][2].test(s));
  /** 知らせの印（「これでよい」にしたものを覚えておく）。名前や人数が変わっても同じ印、数字が変わったら別の印になる */
  function issueKey(it, words) {
    let s = it.message; words.forEach((w) => { if (w) s = s.split(w).join('＿'); });
    s = `${it.entryId || it.mapId || ''}|${s.replace(/（\d+人）|\d+種の生き物/g, '')}`;
    let a = 0x811c9dc5; let b = 5381;
    for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193) >>> 0; b = (Math.imul(b, 33) + c) >>> 0; }
    return (a.toString(36) + b.toString(36)).slice(0, 12);
  }

  /*
   * opts（なくてよい）：{ people: true } で人物にかかわるもの（about: 'people'）だけ、
   * { entryId } でその項目にかかわるもの（entryId が同じ）だけを返す。
   * 人物や生物の欄を開くときに、ほかの生き物の体の大きさまで計算しないため。
   * 「これでよい」にした知らせは返さない。{ all: true } なら、fine: true を付けて返す。
   */
  function settingIssues(project, opts) {
    const out = [];
    const raw = project && project.rules && project.rules.setting;
    if (!raw) return out;
    const st = normSetting(raw); // 書きかけの変な値（0より小さい重力など）でも、計算できるように
    opts = opts || {};
    const entries = (project.entries || []);
    const place = st.name ? `「${st.name}」` : st.kind !== 'space' ? 'この星' : 'この場所';
    const want = (list) => {
      const l = opts.people ? list.filter((it) => it.about === 'people') : opts.entryId ? list.filter((it) => it.entryId === opts.entryId) : list;
      const fine = new Set(st.fine || []);
      const nameOf = (it) => { const e = it.entryId ? entries.find((x) => x.id === it.entryId) : null; return e && e.name; };
      l.forEach((it) => { it.key = issueKey(it, [place, nameOf(it)]); if (fine.has(it.key)) it.fine = true; });
      return opts.all ? l : l.filter((it) => !it.fine);
    };
    // 出自と舞台（地球が舞台なのに異世界へ転生・転移した、など）は、どの舞台でも確かめる
    const chars = entries.filter((e) => e.type === 'character');
    const onEarth = ['japan', 'japan-past', 'earth'].includes(st.kind);
    chars.forEach((e) => {
      const o = (e.fields || {}).origin;
      const nm = e.name || '（名前のない人物）';
      if (onEarth && (o === 'reborn' || o === 'transfer')) out.push({ about: 'people', entryId: e.id, level: 'warning', message: `舞台が地球（日本）なのに、${nm}は異世界へ転生・転移した設定です。物語が異世界で進むなら舞台を「異世界」に、地球に来たのなら出自を「異世界から地球・日本へ来た」にしましょう` });
      if (isOtherWorld(st) && o === 'reverse') out.push({ about: 'people', entryId: e.id, level: 'warning', message: `舞台が異世界なのに、${nm}は「異世界から地球・日本へ来た」設定です。物語が地球で進むなら舞台を「現代の日本」などに` });
      if (st.kind === 'japan' && o === 'time' && /未来|過去/.test((e.fields || {}).originWorld || '') === false) out.push({ about: 'people', entryId: e.id, level: 'info', message: `${nm}は時間を移動してきた人物です。「元の世界・前世」の欄に、いつの時代から来たかを書いておきましょう` });
    });
    mapIssues(project, st, out);
    if (!isOtherWorld(st)) return want(out);
    const Cr = NS.Creature;
    const Pl = NS.Planet;
    const globe = st.kind !== 'space'; // 宇宙船・宇宙基地なら、星としての計算（海・空気が逃げるか・星の重さ）はしない
    const where = place;
    const reasons = [st.note, project.rules.world].join('\n');
    const has = (text, re) => re.test(String(text || ''));
    // 理由は、「舞台のメモ」と世界観の説明のほか、「世界の設定メモ」（魔法・気候など）に書いてあってもよい。ただし、同じ文の中で、その話をしているとき
    const notes = Object.values(project.rules.bible || {}).filter((x) => typeof x === 'string').join('\n').split(/[。\n！？!?]/);
    const memo = memoOf(st.note);
    const told = (k) => toldIn(memo, k);
    const why = (re, topic) => has(reasons, re) || notes.some((s) => topic.test(s) && re.test(s));
    const text = (e) => [e.name, ...Object.values(e.fields || {}), e.notes, ...((e.custom || []).map((c) => c.k + ' ' + c.v)), ...((e.gifts || []).map((g) => [g.name, g.effect, g.limit].join(' ')))].join('\n');
    const creatures = entries.filter((e) => e.type === 'creature');
    const atm = st.atmosphere;
    const A = Pl.air(st);
    // 1. 惑星そのもの
    if (globe) starIssues(st, A, where, (re, k) => why(re, ALL) || !!k && told(k), LIQ_OK, chars.length > 0, out);
    // 2. 人物
    const people = chars;
    // 地球から体ごと来た人物（転移・時間移動）は、地球の体のまま（その星の人の体のことは、わけにならない）
    const others = memo.filter((s) => !/肺|血|体|慣|適応|進化|生まれ|育つ|住民|種族|人形|平気|耐/.test(s));
    chars.filter((e) => EARTH_BODY.includes((e.fields || {}).origin)).forEach((e) => {
      const t = text(e);
      const nm = e.name || '（名前のない人物）';
      const ok = has(t, BREATH_OK) || why(BREATH_AID_RE, AIR) || toldIn(others, 'air');
      if ((A.none || A.bad) && !ok) out.push({ about: 'people', entryId: e.id, level: 'error', message: `地球から体ごと来た${nm}は、${where}の大気（${atm === 'none' ? '真空' : A.none ? '気圧がほとんどない' : atm === 'toxic' ? '有毒' : '酸素がない'}）では息ができません（召喚の魔法で守られている、などの理由を書いておきましょう）` });
      else if ((A.lack === 'deadly' || A.lack === 'hard') && !ok) out.push({ about: 'people', entryId: e.id, level: 'warning', message: `${where}の酸素は、地球の平地の約${Math.round(A.eq * 100)}%ぶんしかなく、地球から体ごと来た${nm}は、${A.lack === 'deadly' ? '助けがなければ、長くは生きられません' : '慣れても、長くは暮らせません'}（召喚の魔法で守られている、などの理由を書いておきましょう）` });
      else if (A.lack === 'thin' && !ok) out.push({ about: 'people', entryId: e.id, level: 'info', message: `${where}は酸素が薄く、地球から来た${nm}ははじめ息苦しく感じるはずです` });
      if (st.gravity >= 1.4) out.push({ about: 'people', entryId: e.id, level: 'info', message: `地球の重力に慣れた${nm}には、${where}（重力${st.gravity}倍）では体が重く感じられます（体重60kgなら${Math.round(60 * st.gravity)}kgぶん）` });
      else if (st.gravity <= 0.6) out.push({ about: 'people', entryId: e.id, level: 'info', message: `地球の重力に慣れた${nm}は、${where}（重力${st.gravity}倍）では軽く高く跳べるはずです` });
      if (Math.abs(st.dayHours - 24) >= 2) out.push({ about: 'people', entryId: e.id, level: 'info', message: `一日が${fmtH(st.dayHours)}時間の${where}では、地球から来た${nm}の体の時計（約24時間）が合わず、眠くなる時間が毎日ずれていくはずです（時差ぼけのような描写のきっかけに）` });
    });
    // 地球の記憶がある人物と「地球の地名が出てこない世界」
    const earthlings = chars.filter((e) => FROM_EARTH.includes((e.fields || {}).origin));
    if (st.noEarth && earthlings.length) out.push({ about: 'people', level: 'info', message: `「地球・日本の地名が出てこない世界」にしていますが、${earthlings.map((e) => e.name).join('、')}は地球の記憶がある人物です。回想や台詞では地球・日本が出てきても自然なので、本文の知らせは「参考」として出します` });
    if (people.length) {
      // 「呼吸に使う気体」に酸素ではないものが書いてあれば、何を吸って生きるかは、もう決めてある（空気がない星は別）
      const other = !!st.breath && !/^(?:酸素|空気|普通の空気|ふつうの空気|O2|O₂)$/i.test(st.breath.trim());
      const peopleOk = why(BREATH_OK, AIR) || told('air') || people.some((e) => has(text(e), BREATH_OK)) || other && !A.none;
      if (atm === 'none' && !peopleOk) out.push({ about: 'people', level: 'error', message: `${where}には大気がなく、人は外で息ができません。人物（${people.length}人）が外でどう過ごすか（宇宙服・ドームの街・魔法など）を舞台のメモに書いておきましょう` });
      else if (A.none && !peopleOk) out.push({ about: 'people', level: 'error', message: `${where}の気圧は地球の${st.pressure}倍しかなく、体温で体の水分が沸いてしまう低さなので、人は宇宙服なしでは外に出られません。人物（${people.length}人）が外でどう過ごすか（宇宙服・ドームの街・魔法など）を舞台のメモに書いておきましょう` });
      else if (A.bad && !peopleOk) out.push({ about: 'people', level: 'warning', message: `${where}の大気は${atm === 'toxic' ? '有毒で' : '酸素がなく'}、地球の人は息ができません。人物が何を吸って生きるか（その星の人の体のしくみ・呼吸器など）を書いておきましょう` });
      else if (A.lack && !peopleOk) {
        const how = `${where}の酸素は、地球の平地の約${Math.round(A.eq * 100)}%ぶん`;
        if (A.lack === 'deadly') out.push({ about: 'people', level: 'warning', message: `${how}です。エベレストの頂上（約33%ぶん）より少なく、地球の人は長くは生きられません。人物がどうやって補うか（その星の人の体のしくみ・呼吸器など）を書いておきましょう` });
        else if (A.lack === 'hard') out.push({ about: 'people', level: 'warning', message: `${how}（標高 約${A.alt.toLocaleString('ja-JP')}mと同じくらい）です。地球で人が一年中暮らす町は標高 約5,100mまでで、それより薄い所では、慣れても長くは暮らせないとされます（その星で生まれた人なら、体のしくみがちがう、と書いておけます）` });
        else out.push({ about: 'people', level: 'info', message: `${how}（標高 約${A.alt.toLocaleString('ja-JP')}mの山の上くらい）で、地球の人なら息苦しくなります（その星で生まれた人なら、体が慣れている、と書いておけます）` });
      } else if (A.much && !peopleOk && !why(MIX_OK, AIR)) {
        if (A.much === 'narcosis') out.push({ about: 'people', level: 'warning', message: `気圧が地球の${st.pressure}倍の${where}は、深さ約${Pl.about((st.pressure - 1) * 10).toLocaleString('ja-JP')}mの海の中と同じです。地球の空気と同じ混ざり方なら、窒素で酔ったように頭が働かなくなり、酸素も多すぎて体に毒です（空気の混ざり方がちがう、などと舞台のメモに書いておきましょう）` });
        else out.push({ about: 'people', level: 'info', message: `${where}の空気は、${atm === 'rich' ? '酸素が濃いうえに気圧も高く' : `酸素が地球の平地の約${Pl.about(A.eq)}倍ぶんあり`}、地球の人がずっと吸い続けると肺を痛めるとされる多さです（その星で生まれた人なら、体が慣れている、と書いておけます）` });
      }
      const strong = why(STRONG_OK, WEIGHT) || told('weight');
      if (st.gravity >= 4 && !strong) out.push({ about: 'people', level: 'warning', message: `重力が地球の${st.gravity}倍あります。よく鍛えた人でも、歩けるのは約4倍までと見積もられていて、地球の人は立って暮らせません。その星の人の体のつくり（背が低い・骨が太いなど）を決めておきましょう` });
      else if (st.gravity >= 2 && !strong) out.push({ about: 'people', level: 'info', message: `重力が地球の${st.gravity}倍あり、体重60kgの人なら、いつも約${Math.round(60 * (st.gravity - 1))}kgの荷物を背負っているようなものです。その星の人の体のつくり（背が低い・骨が太いなど）を決めておきましょう` });
      else if (st.gravity <= 0.3) out.push({ about: 'people', level: 'info', message: `重力が地球の${st.gravity}倍しかなく、人は軽く跳ねるように歩きます。物を投げる・落とす場面の描き方に気をつけましょう` });
      if (st.tempC <= -20 && !why(COLD_OK, ALL) && !told('cold')) out.push({ about: 'people', level: 'info', message: `${where}の平均気温は${deg(st.tempC)}です。とても寒い町として知られるシベリアのベルホヤンスクでも、一年の平均は約−14℃です。人が寒さをしのぐ方法（暖かい街・特別な服など）を決めておきましょう` });
      if (st.tempC >= 35 && !why(HEAT_OK, ALL) && !told('heat')) out.push({ about: 'people', level: 'info', message: `${where}の平均気温は${deg(st.tempC)}です。地球で人が暮らした、いちばん暑い土地でも、一年の平均は約34℃です。人が暑さをしのぐ方法（涼しい土地だけに住む・地下の街・夜に動くなど）を決めておきましょう` });
    }
    // 3. 生き物
    let coldN = 0;
    creatures.forEach((e) => {
      if (opts.people || (opts.entryId && e.id !== opts.entryId)) return; // 求められていない生き物は調べない（結果から除かれるので）
      const t = text(e);
      const nm = e.name || '（名前のない生物）';
      const fig = Cr ? Cr.figureOf(e) : {};
      const plan = Cr && Cr.PRESETS[fig.preset] ? Cr.PRESETS[fig.preset].plan : '';
      const aquatic = plan === 'fish' || /^(whale|fish)$/.test(fig.preset || '') || /海|湖|川|水中|沼|深海|水辺|泳/.test((e.fields || {}).habitat || '');
      const breathOk = has(t, BREATH_OK) || aquatic && atm !== 'none' && st.water !== 'none';
      if ((atm === 'none' || A.none && !A.bad) && !breathOk) out.push({ level: 'error', entryId: e.id, message: `${atm === 'none' ? '大気の' : '気圧がほとんど'}ない${where}で、${nm}は息ができません（体のしくみの欄に「呼吸しない」などのしくみを書くと消えます）` });
      else if ((atm === 'no-oxygen' || atm === 'toxic') && !breathOk && !st.breath) out.push({ level: 'warning', entryId: e.id, message: `${where}の大気は${atm === 'toxic' ? '有毒' : '酸素がない'}設定です。${nm}が何を吸って生きるかを、体のしくみの欄か「呼吸に使う気体」に書いておきましょう` });
      if (aquatic && st.water === 'none') out.push({ level: 'error', entryId: e.id, message: `水のない${where}に、水の中・水辺で暮らす${nm}がいます` });
      else if (aquatic && st.water === 'ice' && !has(t, /氷の下|氷の中|地底湖|温泉|地熱/)) out.push({ level: 'warning', entryId: e.id, message: `${where}の水は凍っている設定ですが、${nm}は水の中で暮らします（氷の下の海・地底湖など、暮らせる場所を書いておきましょう）` });
      else if (aquatic && st.water === 'other' && !has(t, /しくみ|仕組み|耐え|平気|暮らせる/) && !(st.liquid ? t.includes(st.liquid) : /メタン/.test(t))) out.push({ level: 'info', entryId: e.id, message: `${where}の海は${st.liquid || '水ではない液体'}です。${nm}がその中で暮らせるしくみを書いておくと説得力が増します` });
      // 体の重さと翼（重力が強い・空気が薄いと飛びにくい）。どちらでもない星なら、下の2つの知らせは出ないので、体の大きさの計算もしない
      const dense = Math.max(0.05, Pl.airDensity(A.p, st.tempC));
      if (Cr && (st.gravity / dense > 1.1 || st.gravity >= 1.2)) {
        let ms = null;
        try { ms = Cr.artOf && Cr.artOf(e, fig) ? null : Cr.measure(fig, e.fields || {}); } catch (err) { ms = null; }
        const weight = ms ? (ms.weightSet || ms.weight) : (Cr.parseWeight ? Cr.parseWeight((e.fields || {}).weight) : 0);
        if (ms && ms.wingArea && A.none && !has(t, FLY_OK)) out.push({ level: 'warning', entryId: e.id, message: `${atm === 'none' ? '空気の' : '空気がほとんど'}ない${where}では、${nm}は翼で飛べません（翼は空気を押して飛ぶものなので、空気がないと役に立ちません。魔力で浮くなどの理由を、能力か体のしくみの欄に書くと消えます）` });
        else if (ms && ms.wingArea && st.gravity / dense > 1.1 && !has(t, FLY_OK)) {
          const load = weight * st.gravity / (ms.wingArea * dense);
          const loadEarth = weight / ms.wingArea;
          if (load > 25 && loadEarth <= 25 * 1.6) out.push({ level: 'warning', entryId: e.id, message: `重力（地球の${st.gravity}倍）と空気の濃さ（地球の約${Pl.about(dense)}倍）の${where}では、この翼の大きさで${nm}が飛ぶのは難しそうです（魔力で浮くなどの理由を、能力か体のしくみの欄に書くと消えます）` });
        }
        if (weight > Pl.heaviest(st.gravity) && st.gravity >= 1.2 && !aquatic && !has(t, STRONG_OK)) out.push({ level: 'warning', entryId: e.id, message: `重力が地球の${st.gravity}倍の${where}で、${nm}（約${Math.round(weight / 1000)}t）が体を支えるのは難しそうです（骨が太い・水の中で暮らすなどの理由があれば書いておきましょう）` });
      }
      if (st.tempC <= -20 && !has(t, COLD_OK)) coldN++;
    });
    if (coldN) out.push({ level: 'info', message: `平均${deg(st.tempC)}の${where}で、${coldN}種の生き物の寒さへの備え（毛皮・冬眠・地熱の近くに住むなど）がまだ書かれていません` });
    const order = { error: 0, warning: 1, info: 2 };
    return want(out).sort((a, b) => order[a.level] - order[b.level]);
  }

  /** 舞台の設定を文章に（AI・設定資料集・Markdown 用） */
  function settingLines(st, project) {
    if (!st) return [];
    const lines = [];
    if (st.kind) {
      const label = (SETTING_KINDS.find(([k]) => k === st.kind) || [])[1] || '';
      lines.push(`- 舞台：${label}${st.name ? `（${st.name}）` : ''}`);
    }
    const hero = project ? heroOf(project) : null;
    const ORIGIN_LABEL = { native: 'その世界・時代の生まれ', reborn: '異世界転生（前世の記憶がある）', transfer: '異世界転移・召喚（体ごと来た）', time: '過去・未来から来た', reverse: '異世界から地球・日本へ来た', other: 'その他' };
    if (hero && hero.fields.origin) lines.push(`- 主人公：${hero.name}（${ORIGIN_LABEL[hero.fields.origin] || ''}${hero.fields.originWorld ? `・元の世界：${hero.fields.originWorld}` : ''}${hero.fields.arrival ? `・${hero.fields.arrival}` : ''}）`);
    if (!lines.length) return [];
    if (isOtherWorld(st)) {
      const pf = planetFacts(st);
      if (st.kind !== 'space') lines.push(`- 大きさ：直径が地球の${st.size}倍（約${pf.diameter}km・一周約${pf.circumference}km）`);
      const atm = (ATMOS.find(([k]) => k === st.atmosphere) || [])[1];
      const wat = (WATERS.find(([k]) => k === st.water) || [])[1];
      lines.push(`- 重力：地球の${st.gravity}倍／一日：${fmtH(st.dayHours)}時間／一年：${fmtH(st.yearDays)}日（地球の約${fmtH(st.yearDays * st.dayHours / (365.25 * 24))}年）`);
      lines.push(`- 月（衛星）：${st.moons}つ${st.moonNames ? `（${st.moonNames}）` : ''}／太陽：${st.suns}つ${st.sunColor ? `（${st.sunColor}い光）`.replace('黄い', '黄色い').replace('オレンジい', 'オレンジ色の') : ''}／季節：${st.seasons === 'yes' ? 'ある' : st.seasons === 'no' ? 'ない' : '決めていない'}／平均気温：${st.tempC}℃`);
      lines.push(`- 大気：${atm}${st.atmosphere === 'none' ? '' : `（気圧：地球の${st.pressure}倍。${airText(st)}）`}${st.breath ? `／呼吸に使う気体：${st.breath}` : ''}／水：${wat}${st.water === 'other' && st.liquid ? `（${st.liquid}）` : ''}`);
      st.elements.filter((x) => x.name).forEach((x) => lines.push(`- 地球にない元素・物質「${x.name}」${x.desc ? '：' + x.desc.replace(/\n/g, ' ') : ''}`));
      if (st.noEarth) lines.push('- 地球・日本の地名は出てこない世界');
    }
    if (st.note) lines.push(`- 舞台のメモ：${st.note.replace(/\n/g, ' ')}`);
    return lines;
  }

  /** 換算表（設定資料の画面用）。amount を kind の基本単位で */
  function unitTable(amount, kind, units) {
    return units.filter((u) => u.kind === kind && u.amount > 0).map((u) => ({ name: u.name, value: amount / u.amount }));
  }

  // ───── 年表の時期 ─────
  const WHEN_NUM = '[0-9０-９]+|[〇零一二三四五六七八九十百千万]+';
  /**
   * 年表の「時期」を読む：「王国暦312年 春」「328年秋」「王国暦三百二十八年 五月三日」「霜月十日」など。
   * 戻り値：{ era, y, m, d } （m・d は分からなければ 0）。年が読めなければ null
   * 元号と紀元前は、西暦の年の数にして返す（令和8年 → 2026年。元年は1年。紀元前1年 → 0、紀元前44年 → -43）
   * months：この世界の月の名前（暦の設定）。year：この世界の1年の月の数（書かなければ12）
   * 季節は、12か月の年なら 春3月・夏6月・秋9月・冬12月。ほかの年では、1年の同じところにあたる月（10か月の年の春は 2.67月）
   */
  const ERA_YEARS = { 明治: 1867, 大正: 1911, 昭和: 1925, 平成: 1988, 令和: 2018 };
  function parseWhen(when, months, year) {
    const s = String(when || '').trim();
    const ym = new RegExp('^(.*?)(' + WHEN_NUM + '|元)\\s*年').exec(s);
    if (!ym) return null;
    let y = ym[2] === '元' ? 1 : parseNum(ym[2]);
    if (!Number.isFinite(y)) return null;
    let era = ym[1].replace(/[\s　]+/g, '').replace(/^(西暦|紀元後|AD)$/, '');
    if (Object.prototype.hasOwnProperty.call(ERA_YEARS, era)) { y += ERA_YEARS[era]; era = ''; } else if (/^(紀元前|BC)$/.test(era)) { y = 1 - y; era = ''; }
    const rest = s.slice(ym.index + ym[0].length);
    let m = 0; let d = 0;
    const mm = new RegExp('(' + WHEN_NUM + ')\\s*月').exec(rest);
    if (mm) m = parseNum(mm[1]) || 0;
    else {
      const names = (months || []).map((x) => String(x || '').trim()).filter(Boolean);
      const k = names.findIndex((n) => rest.includes(n));
      if (k >= 0) m = k + 1;
      else {
        m = /春/.test(rest) ? 3 : /夏/.test(rest) ? 6 : /秋/.test(rest) ? 9 : /冬/.test(rest) ? 12 : 0;
        if (m && year > 0 && year !== 12) m = ((m - 1) / 12) * year + 1;
      }
    }
    const dd = new RegExp('(' + WHEN_NUM + ')\\s*日').exec(rest);
    if (dd) d = parseNum(dd[1]) || 0;
    if (m > 24) m = 0;
    return { era, y, m, d };
  }
  const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  /**
   * 2つの時期の間（「15年後」「1年6か月後」「3か月後」「同じ年」）。比べられなければ null。前に戻っていれば back: true
   * year：1年の月の数（書かなければ12）か、その世界の月日 { n: 月の数, at: 月の始まりまでの日数の並び, len: 1年の日数, show: 月を書くか }（js/timeline.js の暦の帳面）
   */
  function whenGap(a, b, year) {
    if (!a || !b || a.era !== b.era) return null;
    const sp = year && typeof year === 'object' ? year : null;
    if (sp && sp.show === false) return gapInDays(a, b, sp);
    const mpy = sp ? sp.n : year > 0 ? year : 12;
    const daysIn = (m) => (sp ? Math.round(sp.at[m] - sp.at[m - 1]) || Math.round(sp.len / mpy) : mpy === 12 ? MONTH_DAYS[m - 1] || 30 : Math.round(365 / mpy));
    if (a.m && b.m) {
      const total = Math.round((b.y - a.y) * mpy + (b.m - a.m)); // 12か月でない年の季節は、月の数が半端になる（2.67月）
      const n = Math.abs(total);
      const yy = Math.floor(n / mpy); const mo = n % mpy;
      const dd = total === 0 && a.d && b.d ? b.d - a.d : 0;
      if (total === 0) return dd ? { text: `${Math.abs(dd)}日${dd > 0 ? '後' : '前'}`, back: dd < 0 } : { text: '同じ月', back: false };
      if (n < mpy && a.d && b.d) { // 日まで分かるとき。月の日数は、その世界の月日で（数だけのときは、12か月の暦ならふつうの月、ほかは1年を月の数で割った日数）
        const [p, q] = total > 0 ? [a, b] : [b, a]; const len = daysIn(p.m); const days = len - p.d + q.d;
        // 月をまたいでいても、1か月に満たなければ、日で（7月30日 → 8月2日 は「3日後」）。それより長ければ、いちばん近い月の数で（7月30日 → 9月2日 は「1か月後」）
        const text = n === 1 && days > 0 && days < len ? `${days}日` : Math.round(n + (q.d - p.d) / len) + 'か月';
        return { text: text + (total > 0 ? '後' : '前'), back: total < 0 };
      }
      const t = `${yy ? yy + '年' : ''}${mo ? mo + 'か月' : ''}`;
      return { text: t + (total > 0 ? '後' : '前'), back: total < 0 };
    }
    return gapInYears(a, b);
  }
  function gapInYears(a, b) {
    const dy = b.y - a.y;
    if (dy === 0) return { text: '同じ年', back: false };
    return { text: `${Math.abs(dy)}年${dy > 0 ? '後' : '前'}`, back: dy < 0 };
  }
  /** 月日のない世界での、2つの時期の間。「か月」を使わずに、年と日で（「15年半後」「半年後」「約90日後」）。どちらも日まで分かれば、ちょうどの日数で（「12日後」「同じ日」） */
  function gapInDays(a, b, sp) {
    if (!a.m || !b.m) return gapInYears(a, b);
    const at = (w) => { const k = Math.min(Math.floor(w.m), sp.n); const from = sp.at[k - 1]; return w.y * sp.len + from + (w.d ? w.d - 1 : (w.m % 1) * (sp.at[k] - from)); };
    const days = at(b) - at(a); const n = Math.abs(days); const y = n / sp.len; const back = days < 0;
    const say = (text) => ({ text: text + (back ? '前' : '後'), back });
    if (a.d && b.d && y < 0.9) return Math.round(n) ? say(`${Math.round(n)}日`) : { text: '同じ日', back: false };
    if (n < 10) return { text: '同じころ', back: false }; // 同じ季節など。日は分からない
    if (y < 0.9) return say(y >= 0.42 && y <= 0.58 ? '半年' : `約${Math.round(n / 10) * 10}日`);
    const whole = Math.floor(y); const rest = y - whole;
    return say(rest < 0.3 ? `${whole}年` : rest <= 0.7 && whole ? `${whole}年半` : `${whole + 1}年`);
  }
  /**
   * 「物語の今」の年齢 age（{ min, max }）の人が、時期 at のとき何歳か。暦が違えば null。
   * 月が両方わかるときは、年をまたいだ分だけ数える（誕生日は分からないので年の差で）
   */
  function ageAt(age, now, at) {
    if (!age || !now || !at || now.era !== at.era) return null;
    const dy = at.y - now.y;
    return { min: age.min + dy, max: age.max + dy };
  }
  /** 並べ替えの順番（同じ数え方の年どうし）。月は24まで、日は400までの世界があり、季節の月は半端になる */
  function whenRank(w) { return w.y * 1e6 + (w.m || 0) * 1e3 + (w.d || 0); }

  NS.WorldRules = {
    parseNum, parseWhen, whenGap, whenRank, ageAt, SETTING_KINDS, ATMOS, WATERS, SUN_COLORS, normSetting, settingIssues, settingLines, airText, isOtherWorld, planetFacts, heroOf, kanji, roundNice, convertUnit, convertYen, describeAmount, unitTable, scan, active, coinSets,
    REAL_UNITS, TECH, TECH_PRESETS, LOANWORDS, KIND_LABEL, BASE_LABEL, REAL_ERAS,
  };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
