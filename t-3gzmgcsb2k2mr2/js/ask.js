if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 「質問する」の探しかた（言葉から、用意してある答えを見つける）
 *
 * 質問の文を、この端末の中だけで調べる（どこにも送らない・お金もかからない）。答えの文は js/askdata.js、聞き方の見本は js/askwords.js。
 *
 *  1. そろえる … 大文字と小文字・全角と半角・ひらがなとカタカナ・助詞のあるなし・「ー」の書き方・かなで書いた言葉のちがいをなくす
 *  2. 特徴を取る … 2〜3文字ずつの並び・言葉の仲間（「竜」と「怪獣」は同じ仲間）・仲間の組（「話＋消す」）
 *  3. 比べる … 聞き方の見本（答え1つに10〜30個）から、「この特徴がある質問は、どの答えのものか」を数えておき、いちばん合う答えを上にする
 *  4. 決める … どれくらい当たっていそうか（0〜1）を出し、高ければ答えを、低ければ「近いもの」を、合うものがなければ「見つかりません」を返す。
 *                 分からないときに、分かったふりをしない
 *
 * 根拠：W3C「Making Content Usable for People with Cognitive and Learning Disabilities」の「Provide Search」
 *       （言葉のゆれを許す・ふつうの質問で、求めているものが見つかる）。
 *       日本語は分かち書きをしないので、文字を2つ・3つずつの並びで見る（Apache Lucene の CJKBigramFilter と同じ考え方）。
 *       比べる計算はナイーブベイズ。「その答えの見本での出やすさ」と「ほかの全部の見本での出やすさ」の差を、tf-idf で重みを付けて足す。
 *       「ほかの全部」の側も数えるのは、scikit-learn の説明にある Complement Naive Bayes の考え方
 *       （文を分ける仕事で、ふつうのナイーブベイズをよく上回る、とある）。効き目は tests/ask/measure.js で測る。
 */
(function (NS) {
  'use strict';

  const isKanji = (c) => (c >= '\u3400' && c <= '\u9fff') || c === '々' || c === '〆';
  const isKata = (c) => c >= '\u30a1' && c <= '\u30fa';
  const isHira = (c) => c >= '\u3041' && c <= '\u3096';
  const isLatin = (c) => (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9');
  /** 1文字の重さ：漢字・カタカナ・英数字は中身の言葉、ひらがなは送りがなや助詞が多いので軽く */
  const weightOf = (c) => (isKanji(c) ? 1 : isKata(c) ? 0.7 : isLatin(c) ? 0.5 : isHira(c) ? 0.25 : 0);

  /** 言葉の表を、1文字目で引けるようにする（言葉が何百あっても、文の長さだけで調べられる）。words … [言葉, 値] */
  function finder(words) {
    const map = new Map();
    words.forEach(([w, v]) => { if (!w) return; if (!map.has(w[0])) map.set(w[0], []); map.get(w[0]).push([w, v]); });
    map.forEach((list) => list.sort((a, b) => b[0].length - a[0].length));
    return (t, i) => { const list = map.get(t[i]); return list ? list.filter(([w]) => t.startsWith(w, i)) : null; };
  }

  // かなだけで書いた言葉・別の書き方を、答えの「ことば」と同じ書き方にそろえる（長いものから先に）
  const SAME_LIST = [
    ['たてがき', '縦書き'], ['たて書き', '縦書き'], ['タテ書き', '縦書き'], ['縦がき', '縦書き'], ['よこがき', '横書き'], ['よこ書き', '横書き'], ['ヨコ書き', '横書き'],
    ['たてがめん', '縦画面'], ['よこがめん', '横画面'], ['よこ画面', '横画面'], ['たて画面', '縦画面'], ['よこむき', '横向き'], ['よこ向き', '横向き'], ['たてむき', '縦向き'],
    ['るび', 'ルビ'], ['ふりがな', 'ルビ'], ['フリガナ', 'ルビ'], ['振り仮名', 'ルビ'], ['振りがな', 'ルビ'], ['ふり仮名', 'ルビ'], ['ぼうてん', '傍点'], ['圏点', '傍点'],
    ['スマートフォン', 'スマホ'], ['携帯', 'スマホ'], ['ケータイ', 'スマホ'], ['パーソナルコンピュータ', 'パソコン'], ['ノートpc', 'パソコン'], ['pc', 'パソコン'],
    ['アンドロイド', 'android'], ['ギャラクシー', 'android'], ['galaxy', 'android'], ['エクスペリア', 'android'], ['xperia', 'android'], ['アクオス', 'android'], ['aquos', 'android'], ['アイフォン', 'iphone'], ['アイフォーン', 'iphone'], ['アイパッド', 'ipad'], ['グーグル', 'google'], ['クローム', 'chrome'], ['サファリ', 'safari'],
    ['じしょ', '辞書'], ['ちず', '地図'], ['マップ', '地図'], ['ねんぴょう', '年表'], ['せっていしりょう', '設定資料'], ['せってい', '設定'], ['さくひん', '作品'], ['しょうせつ', '小説'], ['ノベル', '小説'],
    ['ほんぶん', '本文'], ['じんぶつ', '人物'], ['キャラクター', 'キャラ'], ['がめん', '画面'], ['もじ', '文字'], ['ほぞん', '保存'], ['セーブ', '保存'], ['いんさつ', '印刷'], ['むりょう', '無料'], ['ゆうりょう', '有料'],
    ['おかね', 'お金'], ['りょうきん', '料金'], ['つかいかた', '使い方'], ['つかい方', '使い方'], ['つくりかた', '作り方'], ['かきかた', '書き方'], ['やりかた', 'やり方'],
    ['とうこう', '投稿'], ['しもん', '指紋'], ['よみあげ', '読み上げ'], ['読上げ', '読み上げ'], ['しめきり', '締め切り'], ['〆切', '締め切り'], ['締切', '締め切り'], ['もくひょう', '目標'], ['さいてん', '採点'],
    ['ごじだつじ', '誤字脱字'], ['ごじ', '誤字'], ['むじゅん', '矛盾'], ['ふくせん', '伏線'], ['なまえ', '名前'], ['いせかい', '異世界'], ['せかい', '世界'], ['げんこう', '原稿'],
    ['きえた', '消えた'], ['きえちゃ', '消えちゃ'], ['きえて', '消えて'], ['けしたい', '消したい'], ['けした', '消した'], ['けす', '消す'], ['もどしたい', '戻したい'], ['もどせ', '戻せ'], ['もどす', '戻す'],
    ['うごかない', '動かない'], ['ひらかない', '開かない'], ['ひらけない', '開けない'], ['おもい', '重い'], ['おもたい', '重たい'], ['おそい', '遅い'], ['わすれた', '忘れた'], ['わすれ', '忘れ'],
    ['おおきく', '大きく'], ['ちいさく', '小さく'], ['おおきさ', '大きさ'], ['かえたい', '変えたい'], ['かえる', '変える'], ['変更', '変え'], ['ついか', '追加'], ['さくじょ', '削除'], ['セリフ', '台詞'], ['せりふ', '台詞'], ['科白', '台詞'],
    ['アイディア', 'アイデア'], ['ホームぺージ', 'ホームページ'], ['出来る', 'できる'], ['出来ます', 'できます'], ['出来ない', 'できない'], ['出来ません', 'できません'], ['出来た', 'できた'], ['無い', 'ない'], ['有る', 'ある'], ['有り', 'あり'],
    ['下さい', 'ください'], ['欲しい', 'ほしい'], ['為', 'ため'], ['人工知能', 'ai'], ['生成ai', 'ai'], ['貰え', 'もらえ'], ['見れ', '見られ'], ['一太郎', '一太郎'],
  ];
  const same = finder(SAME_LIST.map(([a, b]) => [a.toLowerCase(), b]));

  // 聞き方の決まり文句。何について聞いているのかには関わらないので、質問の中身の重さには入れない
  const FILLER = ['どうやって', 'どうすれば', 'どうしたら', 'どうやれば', 'どうやったら', 'どうやる', 'どうする', 'どうしたい', 'どうなる', 'どうにか', 'どこから', 'どこで', 'どこに', 'どこ', 'いつ', 'なぜ', 'なんで',
    'やり方', '仕方', '方法', '使い方', '手順', '教えて', 'おしえて', 'ください', 'お願い', 'おねがい', 'ありますか', 'ありませんか', 'ありません', 'あります', 'ある', 'できますか', 'できません', 'できます', 'できる', 'できない',
    'したいです', 'したい', 'ほしい', '機能', '夢筆', '綴り', 'アプリ', 'サイト', '場合', '質問', '知りたい', '必要', '可能', '対応', '自分', '私', '僕', '俺', '今', '何', '時', '方', '際', '人', '事', '物', '所', '中', '気', '見', '使', '分か', '簡単', '全然', '急に', '勝手に', '普通', '本当', '結局', '一応', 'オリジナル', '独自', '自作', 'すみません', 'すいません', '思', '押', '行', '困'];
  // よくある動作の言葉。ほかの言葉で何のことか分かれば、これが説明できなくても困らないので、軽く数える
  const LIGHT = '書作見使出入変決増始足付置選読開閉切知言聞教来取持合会無有新前後全部的用意手間違確認';

  /**
   * 文を、比べやすい形にそろえる。
   * c … 文字、w … 文字ごとの重さ、o … 助詞など、あってもなくてもよい文字、k … 元がカタカナか、t … o を除いた文、m … t の何文字目が c の何文字目か
   */
  function norm(text) {
    // カタカナにはさまれた「一」「-」「―」は、「ー」の打ちまちがい（「インスト一ル」）
    const raw = String(text == null ? '' : text).normalize('NFKC').toLowerCase().replace(/([ァ-ヶー])[一\-‐‑–—―−]+(?=[ァ-ヶ])/g, '$1ー'); let s = '';
    for (let i = 0; i < raw.length;) { const hit = same(raw, i); if (hit && hit.length) { s += hit[0][1]; i += hit[0][0].length; } else { s += raw[i]; i++; } }
    // 記号と空白は取る（「ー」と「々」は言葉の一部）
    const src = [...s].filter((x) => isKanji(x) || isKata(x) || isHira(x) || isLatin(x) || x === 'ー');
    const hard = (x) => !!x && (isKanji(x) || isKata(x) || isLatin(x) || x === 'ー');
    const c = []; const w = []; const o = []; const k = [];
    let kata = false;
    const add = (x, weight, may) => { c.push(x); w.push(may ? 0 : weight); o.push(!!may); k.push(kata); };
    for (let i = 0; i < src.length; i++) {
      const x = src[i]; const prev = src[i - 1]; const next = src[i + 1];
      kata = isKata(x) || (x === 'ー' && kata);
      if (x === 'ー') {
        // 「フォルダー」と「フォルダ」を同じに：カタカナの言葉の終わりの「ー」は、前に3文字以上あれば取る（「エラー」「コピー」は残す）
        let n = 0; while (i - 1 - n >= 0 && (isKata(src[i - 1 - n]) || src[i - 1 - n] === 'ー')) n++;
        if (n >= 3 && !(next && isKata(next))) continue;
        add(x, prev && (isKata(prev) || prev === 'ー') ? 0.7 : 0.1);
        continue;
      }
      // 助詞は、あってもなくても同じに見る：「を」はいつも、ほかは漢字・カタカナ・英数字にはさまれたとき（「作品の作り方」と「作品作り方」）
      if (x === 'を') { add(x, 0, true); continue; }
      if ('のはがにでとへもや'.includes(x) && hard(prev) && hard(next)) { add(x, 0, true); continue; }
      if (('にで'.includes(x) && next === 'は') || (x === 'っ' && next === 'て')) {
        if (hard(prev) && hard(src[i + 2])) { add(x, 0, true); add(next, 0, true); i++; continue; }
      }
      add(isKata(x) ? String.fromCharCode(x.charCodeAt(0) - 0x60) : x, weightOf(x));
    }
    const m = []; let t = '';
    c.forEach((x, i) => { if (!o[i]) { t += x; m.push(i); } });
    return { c, w, o, k, t, m };
  }

  /** a の中から、b に近い所を探す（打ちまちがい max 文字まで）。見つかれば [はじめ, 終わり] */
  function near(a, b, max) {
    const n = a.length; const m = b.length;
    let prev = new Array(n + 1).fill(0); let from = Array.from({ length: n + 1 }, (_, i) => i);
    for (let j = 1; j <= m; j++) {
      const cur = [j]; const f2 = [0];
      for (let i = 1; i <= n; i++) {
        const hit = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = prev[i - 1] + hit; let s = from[i - 1];
        if (prev[i] + 1 < v) { v = prev[i] + 1; s = from[i]; }
        if (cur[i - 1] + 1 < v) { v = cur[i - 1] + 1; s = f2[i - 1]; }
        cur.push(v); f2.push(s);
      }
      prev = cur; from = f2;
    }
    let best = null;
    for (let i = 1; i <= n; i++) if (prev[i] <= max && (!best || prev[i] < best[2])) best = [from[i], i, prev[i]];
    return best && best[1] > best[0] ? best : null;
  }

  /** 打ちまちがいを何文字まで許すか。カタカナ・英字の長い言葉だけ（漢字や送りがなは、1文字ちがうと別の言葉になる：「登録したい」と「登録しない」） */
  function looseOf(word) {
    const n = [...String(word).normalize('NFKC')].filter((c) => isKata(c) || c === 'ー' || /[a-z]/i.test(c)).length;
    return n >= 9 ? 2 : n >= 5 ? 1 : 0;
  }

  const TIER = [1, 0.55, 0.3]; // 手がかり・それだけでは決め手にならない言葉・よく出る言葉

  // 点の付け方（tests/ask/measure.js で測りながら決めた）
  const P = { key: 1, one: 0.7, two: 1, three: 0.7, low: 0.2, kin: 1.5, pair: 1, in: 0.05, out: 0.3, scale: 0.05, twin: 1.5 };

  let kin = null;
  /** 文の中の、言葉の仲間（js/askwords.js の KIN）。左から順に、長い言葉を先に見る */
  function kinsOf(t) {
    if (!kin) kin = finder(Object.entries(NS.AskData.KIN || {}).flatMap(([name, words]) => words.map((w) => [norm(w).t, name])));
    const out = new Set();
    for (let i = 0; i < t.length;) { const hit = kin(t, i); if (hit && hit.length) { const n = hit[0][0].length; hit.forEach(([w, name]) => { if (w.length === n) out.add(name); }); i += n; } else i++; }
    return [...out].sort();
  }
  /** 文の特徴と、その重さ：漢字1文字・2文字ずつ・3文字ずつ（決まり文句は軽く）と、言葉の仲間・仲間の組 */
  function grams(n) {
    const body = content(n); const w = n.m.map((i) => Math.max(body[i], n.w[i] * P.low)); const t = n.t; const out = new Map();
    const put = (g, v) => { if (v > 0) out.set(g, (out.get(g) || 0) + v); };
    for (let i = 0; i < t.length; i++) {
      if (isKanji(t[i])) put(t[i], w[i] * P.one);
      if (i + 1 < t.length) put(t.slice(i, i + 2), (w[i] + w[i + 1]) / 2 * P.two);
      if (i + 2 < t.length) put(t.slice(i, i + 3), (w[i] + w[i + 1] + w[i + 2]) / 3 * P.three);
    }
    const k = kinsOf(t);
    k.forEach((x, i) => { put('@' + x, P.kin); for (let j = i + 1; j < k.length; j++) put('@' + x + '+' + k[j], P.pair); });
    return out;
  }

  const EDGE = 'って|には|では|とは|する|して|した|です|ます|は|が|を|に|で|と|の|も|へ|や|か|な|ね|よ|だ';
  const TRIM = new RegExp('^(?:' + EDGE + ')+|(?:' + EDGE + '|い)+$', 'g');
  /** 質問から決まり文句と助詞を取った、中身だけの言葉（「辞書ってある？」→「辞書」）。見本とこれが同じなら、同じことを聞いている。「できない」は別の質問なので残す */
  function core(n) {
    const body = content(n); let out = '';
    n.m.forEach((i, j) => { out += body[i] > 0 ? n.t[j] : ' '; });
    return out.split(/ +/).map((x) => (/^[\u3041-\u3096]+$/.test(x) && x.length < 3 ? '' : x.replace(TRIM, ''))).filter(Boolean).join(' ') + (/でき(?:な|ませ|ず)/.test(n.t) ? '×' : '');
  }

  let index = null; let model = null; let work = null; // work … いま用意している途中のもの
  /**
   * 見本から、特徴ごとに「どの答えのものか」を数えておく（Complement Naive Bayes）。答え1つごとに yield で区切る。
   *   model.post … 特徴 → [答えの番号, 足す点]　model.base … 特徴が見本にないときの、答えごとの点　model.idf … めずらしい特徴ほど重く
   */
  function* learn(items) {
    // いちばん後ろの1つは「夢筆と関係のない話」（天気・料理など）。これがいちばん合えば、答えを出さない
    const N = items.length + 1; const sum = Array.from({ length: N }, () => new Map());
    const cores = new Map();
    const add = (no, text, say) => {
      const n = norm(text);
      grams(n).forEach((v, k) => sum[no].set(k, (sum[no].get(k) || 0) + v));
      if (!say) return;
      const c = core(n); if (!c) return;
      if (!cores.has(c)) cores.set(c, new Map());
      cores.get(c).set(no, Math.max(say, cores.get(c).get(no) || 0));
    };
    const say = NS.AskData.SAY || {};
    for (let no = 0; no < items.length; no++) {
      const { e } = items[no];
      add(no, e.q, 2);
      (say[e.id] || []).forEach((x) => add(no, x, 1));
      e.k.split('|')[0].trim().split(/\s+/).forEach((x) => add(no, x.split('+').join('、'), 0));
      yield;
    }
    (say['-'] || []).forEach((x) => add(N - 1, x, 1));
    yield;
    // 答えが増えても1回の区切りが長くならないように、64こごとに手を止める
    const df = new Map();
    for (let no = 0; no < N; no++) { sum[no].forEach((v, k) => df.set(k, (df.get(k) || 0) + 1)); if (no % 64 === 63) yield; }
    yield;
    const idf = new Map(); df.forEach((n, k) => idf.set(k, Math.log(1 + N / n)));
    const all = new Map(); const tot = new Array(N).fill(0); let T = 0;
    yield;
    for (let no = 0; no < N; no++) {
      sum[no].forEach((v, k) => { const x = v * idf.get(k); all.set(k, (all.get(k) || 0) + x); tot[no] += x; T += x; });
      if (no % 64 === 63) yield;
    }
    const V = all.size; const post = new Map();
    yield;
    for (let no = 0; no < N; no++) {
      sum[no].forEach((v, k) => {
        const c = v * idf.get(k); const A = all.get(k);
        if (!post.has(k)) post.set(k, []);
        post.get(k).push([no, Math.log((c + P.in) / P.in) - Math.log((A - c + P.out) / (A + P.out))]);
      });
      yield;
    }
    const base = tot.map((x) => Math.log((T - x + P.out * V) / (x + P.in * V)));
    const mean = base.reduce((a, b) => a + b, 0) / N;
    model = { idf, cores, post, base: base.map((x) => x - mean), rare: Math.log(1 + N) };
  }
  /** 質問が、答えごとの見本にどれくらい合うか。known … 質問の特徴のうち、見本で見たことのあるものの割合（0〜1） */
  function match(q, count) {
    const fit = new Array(count).fill(0); let X = 0; let whole = 0;
    grams(q).forEach((v, k) => {
      const i = model.idf.get(k); whole += v * (i || model.rare);
      if (!i) return;
      const x = v * i; X += x;
      model.post.get(k).forEach(([no, d]) => { fit[no] += x * d; });
    });
    for (let no = 0; no < count; no++) fit[no] = (fit[no] + X * model.base[no]) * P.scale;
    return { fit, known: whole ? X / whole : 0, size: X };
  }

  /** 答えの「ことば」と見本を、比べる形にする（はじめて探すときに1回だけ） */
  function* make() {
    const items = [];
    for (const e of NS.AskData.LIST) {
      const keys = [];
      e.k.split('|').forEach((part, tier) => part.trim().split(/\s+/).filter(Boolean).forEach((word) => {
        const parts = word.split('+').map((x) => Object.assign(norm(x), { loose: looseOf(x) })).filter((x) => x.t);
        if (parts.length) keys.push({ parts, tier, size: parts.reduce((n, x) => n + x.w.reduce((a, b) => a + b, 0), 0) });
      }));
      // 中身の多いことばから先に見る（「主人公+何歳」を「何歳だった」より先に）
      keys.sort((a, b) => b.size - a.size);
      items.push({ e, keys, title: norm(e.q).t });
      yield;
    }
    yield* learn(items);
    index = items;
  }
  /** すぐに要るとき：残りを全部すませる */
  function build() {
    if (index) return index;
    if (!work) work = make();
    while (!work.next().done);
    work = null;
    return index;
  }
  /** 質問の画面を開いたときに、少しずつ用意しておく（1回8ミリ秒まで。打つ手をじゃましない） */
  async function prepare() {
    if (index) return;
    if (!work) work = make();
    const mine = work; let t = Date.now();
    while (work === mine && !index) {
      if (mine.next().done) { if (work === mine) work = null; return; }
      if (Date.now() - t >= 8) { await new Promise((r) => { setTimeout(r, 0); }); t = Date.now(); }
    }
  }

  const pairs = (t) => { const s = new Set(); for (let i = 0; i < t.length - 1; i++) s.add(t.slice(i, i + 2)); return s; };
  /** 2つの文が、2文字ずつでどれくらい重なるか（0〜1） */
  function dice(a, b) {
    const A = pairs(a); const B = pairs(b);
    if (!A.size || !B.size) return 0;
    let n = 0; A.forEach((x) => { if (B.has(x)) n++; });
    return 2 * n / (A.size + B.size);
  }

  let fill = null; // 決まり文句を、比べる形にしたもの（何千回も使うので、1回だけ作る）
  /** 質問の中身の重さ（決まり文句を除き、よくある動作の言葉は軽く） */
  function content(q) {
    if (!fill) fill = finder(FILLER.map((f) => [norm(f).t, 1]));
    const w = q.w.map((x, i) => (LIGHT.includes(q.c[i]) ? x * 0.4 : x));
    for (let at = 0; at < q.t.length; at++) (fill(q.t, at) || []).forEach(([x]) => { for (let i = at; i < at + x.length; i++) w[q.m[i]] = 0; });
    return w;
  }

  /** 質問 q の s 文字目から、ことば part が続いているか。続いていれば、終わりの位置。助詞は、どちらかにだけあってもよい */
  function runs(q, part, s) {
    let i = s; let j = 0; const n = q.c.length; const m = part.c.length;
    const short = part.t.length <= 2; // 2文字までのことばは、ひらがなとカタカナを分ける（「おすすめのラーメン」の「のラ」を「ノラ」と読まない）
    while (j < m) {
      if (i < n && q.c[i] === part.c[j] && !(short && q.k[i] !== part.k[j])) { i++; j++; } else if (part.o[j]) j++; else if (i < n && q.o[i] && i > s) i++; else return -1;
    }
    return i;
  }
  /** ことばを、質問の中から探す（もう数えた所 used は使わない）。返り … [はじめ, 終わり, ちがう文字の数] */
  function find(q, part, used) {
    const free = (a, b) => { for (let i = a; i < b; i++) if (used[i]) return false; return true; };
    for (let s = 0; s < q.c.length; s++) {
      if (q.o[s] || used[s]) continue;
      const e = runs(q, part, s);
      if (e > s && free(s, e)) return [s, e, 0];
    }
    if (part.loose) {
      const hit = near(q.t, part.t, part.loose);
      if (hit) { const a = q.m[hit[0]]; const b = q.m[hit[1] - 1] + 1; if (free(a, b)) return [a, b, hit[2]]; }
    }
    return null;
  }

  /** 1つの答えが、質問をどれだけ説明できるか */
  function scoreOf(item, q, body) {
    const used = new Array(q.c.length).fill(0);
    let got = 0; let cover = 0; let extra = 0; let strong = 0; const words = [];
    for (const key of item.keys) {
      const spans = []; let miss = false; const mark = used.slice();
      for (const part of key.parts) {
        const hit = find(q, part, mark);
        if (!hit) { miss = true; break; }
        for (let i = hit[0]; i < hit[1]; i++) mark[i] = 1;
        spans.push(hit);
      }
      if (miss) continue;
      let wide = 0; let typo = 0;
      spans.forEach(([s, e, err]) => {
        typo += err;
        for (let i = s; i < e; i++) {
          used[i] = 1; wide += Math.max(q.w[i], 0.1); cover += body[i];
          // 「ボタンが見当たらない」「初心者」のように、決まり文句でも手がかりになっているときは、中身に入れる
          if (key.tier === 0) { cover += q.w[i] - body[i]; extra += q.w[i] - body[i]; }
        }
      });
      const f = TIER[key.tier] * (typo ? 0.7 : 1);
      got += wide * f;
      if (key.tier === 0) strong += wide * (typo ? 0.7 : 1);
      words.push(key.parts.map((x) => x.t).join('+'));
    }
    return { got, cover, extra, strong, words };
  }

  /**
   * 質問から答えを探す。
   * 返り … { level, sure, list }
   *   level 2 … 答えが見つかった　1 … たぶん、いちばん上のもの　0 … ぴったりの答えはない（list が空でなければ、近いもの）
   *   sure … いちばん上が合っていそうな見込み（0〜1）　list … 合いそうな順の答え（{ entry, score, … }）
   */
  function search(text, max) {
    const q = norm(text);
    const none = { level: 0, list: [] };
    if (!q.t) return none;
    const body = content(q);
    const total = body.reduce((a, b) => a + b, 0);
    const items = build();
    const m = match(q, items.length + 1); const other = m.fit[items.length];
    const twin = (total && model.cores.get(core(q))) || new Map();
    const all = [];
    items.forEach((item, no) => {
      if (item.e.need && !item.e.need()) return;
      const r = scoreOf(item, q, body);
      const same = dice(q.t, item.title);
      const whole = total + r.extra;
      const share = whole ? Math.min(1, r.cover / whole) : 0;
      const raw = r.got * (0.5 + 0.5 * share) + same * 1.2;
      const key = raw / (raw + 1.5);
      all.push({ entry: item.e, score: m.fit[no] + P.key * key + (twin.has(no) ? P.twin * (twin.get(no) === 2 ? 1.5 : 1) : 0), twin: twin.get(no) || 0, key, share, strong: r.strong, same, no });
    });
    all.sort((a, b) => b.score - a.score || a.no - b.no);
    const top = all[0]; const next = all[1];
    // どれくらい当たっていそうか（0〜1）。2番目との差・見たことのある言葉の割合・説明できた割合・「関係のない話」との差から。重さは、答えを見ないで測った結果から決めた
    const gap = top.score - (next ? next.score : 0);
    const z = -6.1 + 0.4 * gap + 1.22 * m.known + 2.76 * top.share + 1.52 * Math.max(-3, Math.min(3, top.score - other));
    // 「使い方を教えて」「何ができる？」のように、決まり文句だけの質問は、見本との近さだけで決める
    const sure = total ? 1 / (1 + Math.exp(-z)) : top.twin ? 0.9 : 0.6;
    const level = sure >= 0.8 && gap >= 0.25 ? 2 : sure >= 0.5 ? 1 : 0; // 1番と2番がほとんど同じ点なら、言い切らない
    // 上の答えに比べて、ずっと合わないものは出さない。関係のない話のほうに似ていたら、何も出さない
    let list = sure < 0.15 ? [] : all.filter((x) => x.score > top.score - 4 && x.score > other - 1).slice(0, max || 5);
    // 「章」「消す」のような短い言葉だけのとき：その言葉が題か手がかりに入っている答えを、近いものとして並べる
    const word = q.t.replace(/[るすくうむつぐぶ]$/, '');
    if (!list.length && q.t.length <= 4 && /[^\u3041-\u3096]/.test(q.t)) list = all.filter((x) => items[x.no].title.includes(word) || items[x.no].keys.some((k) => k.tier === 0 && k.parts[0].t.startsWith(word))).slice(0, max || 5);
    return { level: list.length ? level : 0, sure, known: m.known, size: m.size, other, all, list };
  }

  /** 「ある？」「できる？」と聞いているか。答えの上に「あります」「できます」を大きく出すかどうかを決める */
  function asks(text) {
    const s = String(text || '').normalize('NFKC');
    if (/(ある|あります|あるの|ありますか|ないの|ない|ありません)(か|の|かな|でしょうか|んですか)?[?？。\s]*$/.test(s) && !/(でき|出来|られ|れ|が|は|消え|開か|動か|分から|わから)ない|できません/.test(s)) return 'aru';
    if (/(でき|出来|可能|対応|使え|られ|れる|れます|せる|せます|ける|けます|める|めます)/.test(s) && !/(でき|出来|られ|れ|け|せ|め)(ない|ません|なく|なか)/.test(s)) return 'dekiru';
    return '';
  }

  /** 答えの上に出す短い返事。has … 'yes' | 'no' | 'alt' | null */
  function badge(entry, text) {
    if (!entry.has) return null;
    const kind = asks(text) || asks(entry.q);
    if (entry.has === 'alt') return { kind: 'alt', text: '別のやり方でできます' };
    if (entry.has === 'no') return { kind: 'no', text: kind === 'dekiru' ? 'できません' : 'ありません' };
    if (!asks(text)) return null;
    return { kind: 'yes', text: kind === 'dekiru' ? 'できます' : 'あります' };
  }

  NS.Ask = { search, prepare, norm, content, core, asks, badge, dice, near, P, reset() { index = null; model = null; work = null; kin = null; fill = null; } };
})(window.Tsuzuri = window.Tsuzuri || {});
