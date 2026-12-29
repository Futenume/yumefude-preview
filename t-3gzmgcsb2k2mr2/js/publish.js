if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 投稿サイト用の書き出し
 * ルビ・傍点の記法を、各サイトの書き方に変換する。
 *   なろう：|漢字《かんじ》（傍点は「・」のルビで代用。「漢字（かな）」「ＨＰ《かな》」の意図しないルビ化を |（ |《 で防ぐ）
 *   カクヨム：|漢字《かんじ》・《《傍点》》（「《」そのものは |《）
 *   アルファポリス：#漢字__かんじ__#（傍点は「・」のルビで代用）
 *   pixiv：[[rb:漢字 > かんじ]]・[[emphasismark:傍点 > ﹅]]・[chapter:題]・[newpage]
 *   （）書き・ルビなし
 * 各サイトの決まり（2026年12月に確かめたもの）
 *   なろう：｜《 と ｜（ は｜が消えて括弧がそのまま出る。漢字・英字のあとの（かな）《かな》は縦棒なしでもルビになる。
 *           縦棒つきの親文字は10字まで、読みはかなだけなら20字・ほかの字を含むと10字まで。傍点の記法はない。
 *   カクヨム：親文字20字・ルビ50字まで。｜《 で「《」を出す。《《 》》が傍点。
 *   アルファポリス：ルビ設定ボタンが入れる #親文字__ルビ__#（縦棒は省けない）。傍点設定ボタンは #字__・__#。
 *   pixiv：2026年4月2日から傍点 [[emphasismark:文字 > ﹅]]（太字 [b:] ・斜体 [i:] も）が使える。
 * 投稿する画面（site。本人の要望 2026-12-25：「ここからそれぞれのWebサイトに、応募と同じよう飛ばす機能って作れます？」）
 *   short … ボタンに書く呼び名　url … 開くアドレス　page … 開く画面　how … 開いたあとに押す所（[どんなとき, 押す所]）
 *   each … 1話ずつ投稿するサイト　max … 1話の字数の上限（公式の説明に書いてあるものだけ）　emoji … 絵文字を保存できないことがある
 *   help … 公式の説明
 *   ほかのサイトの欄に、夢筆から書き込むことはできない。貼り付けるのも投稿するのも、使う人がそのサイトで行う。
 *   根拠は README「投稿サイト用の書き出し」。アドレスには、作品の名前などを何も足さない。
 * ブラウザでも Node でも動く純粋関数のみ（記法の分解は textstats.js の Text.tokenizeRuby を使う）。
 */
(function (NS) {
  'use strict';

  const T = () => NS.Text;

  const FORMATS = {
    narou: { label: '小説家になろう', note: 'ルビは |漢字《かんじ》、傍点はルビの「・」で代用します。「漢字（かな）」などが勝手にルビになるのを |（ で防ぎます。親文字は10字、読みは20字（かな以外を含むと10字）までです。',
      site: { short: '小説家になろう', url: 'https://syosetu.com/usernovel/list/', page: '小説家になろうの「作品の作成・編集」', each: true, max: 70000, emoji: true,
        how: [['はじめての作品', '「新しい作品を作成」→「保存して本文を書く」'], ['続きの話', '作品を選んで、「新しいエピソードを追加」']],
        help: 'https://syosetu.com/helpcenter/helppage/helppageid/31',
        ai: { tell: 'AI を使ったかどうかは、投稿のときに、自分で選びます（使っていないときも）。',
          rows: [['AI を使っていない', '「AI不使用」'], ['アイデア出し・調べもの・誤字のチェックにだけ使った', '「AI補助的利用」'], ['AI が作った筋書きをもとに書いた。AI の文を材料にして、全体を自分で書き直した', '「AI間接利用」'], ['AI の文を、ほとんどそのまま使った所がある', '「AI直接使用」']],
          lead: '作品の「設定」→「作品設定」の「AI利用状況」で、いちばん近いものを選びます。選ばないと、投稿できません。',
          own: '夢筆の AI で、誤字を直したり、案を聞いたりしただけなら、「AI補助的利用」が目安です。AI が書いた文や筋書きを作品に入れたときは、「AI間接利用」か「AI直接使用」になります。',
          url: 'https://syosetu.com/site/ai/' } } },
    kakuyomu: { label: 'カクヨム', note: 'ルビ |漢字《かんじ》 と傍点 《《傍点》》 をそのまま使えます（親文字20字・ルビ50字まで）。「《」そのものは |《 にします。',
      site: { short: 'カクヨム', url: 'https://kakuyomu.jp/my', page: 'カクヨムの「ワークスペース」', each: true,
        how: [['はじめての作品', '「新しい小説を作成」→「新しいエピソードを書く」'], ['続きの話', '小説を選んで、「次のエピソードを執筆」']],
        help: 'https://kakuyomu.jp/help/entry/works_new',
        ai: { tell: 'AI を使った作品には、決まったタグを付けることが、すすめられています。',
          rows: [['本文の半分以上が、AI の文', '「AI本文利用」'], ['本文の一部が、AI の文', '「AI本文一部利用」'], ['AI の案や資料をもとに、自分で書いた。校正を、AI に任せた', '「AI補助利用」']],
          lead: '作品のタグに、近いものを付けます。カクヨムコンテストに出す作品では、かならず付けます。',
          own: '夢筆の AI で、誤字を直したり、案を聞いたりしただけなら、「AI補助利用」が目安です。AI が書いた文を本文に入れたときは、ほかの2つから選びます。',
          url: 'https://kakuyomu.jp/legal/guideline' } } },
    alphapolis: { label: 'アルファポリス', note: 'ルビは #漢字__かんじ__#（ルビ設定ボタンと同じ形）、傍点は1字ずつ #字__・__# にします。',
      site: { short: 'アルファポリス', url: 'https://www.alphapolis.co.jp/mypage/content', page: 'アルファポリスの「マイページ」', each: true, max: 100000,
        how: [['はじめての作品', '「小説・漫画の投稿」→「小説を投稿する」→「新しい話を追加する」'], ['続きの話', '作品を選んで、「新しい話を追加する」']],
        help: 'https://www.alphapolis.co.jp/novel/guide',
        ai: { tell: '文章をおもに AI で作った作品には、できないことがあります。',
          rows: [['文章を、おもに AI で作った', 'コンテストへの応募と、出版申請ができません'], ['話の案の相談や、文の校正にだけ使った', 'AI で作った作品には、当たりません']],
          lead: '',
          own: '夢筆の AI で、誤字を直したり、案を聞いたりしただけなら、AI で作った作品には当たりません。',
          url: 'https://www.alphapolis.co.jp/guidelines' } } },
    pixiv: { label: 'pixiv', note: 'ルビは [[rb:漢字 > かんじ]]、傍点は [[emphasismark:傍点 > ﹅]]、話の題は [chapter:題]、話の区切りは [newpage] にします。',
      site: { short: 'pixiv', url: 'https://www.pixiv.net/novel/upload.php', page: 'pixiv の、小説を投稿する画面',
        how: [['本文', '開いた画面の、本文の欄に貼り付ける'], ['続きもの', '投稿の形で「シリーズ」を選ぶ']],
        help: 'https://www.pixiv.help/hc/ja/articles/235584228',
        ai: { tell: 'おもに AI で作った作品は、投稿の画面の「AI生成作品」を「はい」にします。',
          rows: [['作る作業のすべて、またはほとんどを、AI が行った', '「はい」'], ['さし絵だけに使ったなど、手伝いに使った', '「はい」にしなくてよい']],
          lead: '投稿の画面のいちばん下に、選ぶ所があります。',
          own: '夢筆の AI で、誤字を直したり、案を聞いたりしただけなら、「はい」にしなくてよいほうに入ります。',
          url: 'https://www.pixiv.help/hc/ja/articles/11866194231577' } } },
    paren: { label: 'ルビを（）書き', note: '漢字（かんじ）の形にします。傍点の記号は外します。メールや、ルビが使えない場所向け。' },
    plain: { label: 'ルビなし', note: 'ルビと傍点の記号を外した本文だけにします。' },
  };

  /** 投稿サイトとの関係（「投稿サイト用に書き出す」の終わりと、「権利」に出す）。登録商標の書き方は、2つの会社の、商標の決まりのとおり */
  const NOTICE = [
    '夢筆は、投稿サイトの公式アプリではありません。小説家になろう・カクヨム・アルファポリス・pixiv の会社が、作ったり配ったりしているものではありません。',
    '「小説家になろう」は、株式会社ヒナプロジェクトの登録商標です。「pixiv」は、ピクシブ株式会社の登録商標です。',
  ];
  /** 上の ai（AI を使った作品の決まり）を確かめた月。決まりは変わるので、いつの決まりかも出す */
  const AI_CHECKED = '2026年12月';

  /** 1行をテキスト・ルビ・傍点に分ける（Text.tokenizeRuby と同じ） */
  function tokenize(line) {
    return T().tokenizeRuby(line);
  }

  const isBlankChar = (c) => c === ' ' || c === '　' || c === '\t';
  /** 1字ずつ「・」のルビにする（空白・句読点・括弧には打たない） */
  const dotEach = (s, fn) => Array.from(s).map((c) => (isBlankChar(c) || !T().takesBoten(c) ? c : fn(c))).join('');

  // なろうが縦棒なしでルビにする形：漢字・英字のすぐあとの（かな）《かな》（読みはかな・ー・中黒・空白で20字まで）
  // 「|」を前に置くと、｜は消えて括弧がそのまま出る。
  const NAROU_KANA = 'ぁ-ゖゝゞァ-ヺヽヾー・ 　';
  const NAROU_BASE = '一-鿿㐀-䶿豈-﫿々〆〇ヵヶA-Za-zＡ-Ｚａ-ｚ';
  const RE_NAROU_PAREN = new RegExp('([' + NAROU_BASE + '])([（(])(?=[' + NAROU_KANA + ']{1,20}[）)])', 'g');
  const RE_NAROU_ANGLE = new RegExp('([' + NAROU_BASE + '])《(?=[' + NAROU_KANA + ']{1,20}》)', 'g');
  const RE_KANA_ONLY = new RegExp('^[' + NAROU_KANA + ']+$');

  /** なろうで表示できるルビか（縦棒つき：親文字10字まで、読みはかなだけなら20字・ほかを含むと10字まで） */
  function narouRubyOk(base, reading) {
    if (Array.from(base).length > 10) return false;
    return Array.from(reading).length <= (RE_KANA_ONLY.test(reading) ? 20 : 10);
  }

  function renderLine(line, format, st) {
    const toks = tokenize(line);
    return toks.map((t) => {
      if (t.type === 'text') {
        if (t.esc) {
          // 「｜《」と書いた「《」：ルビにならないように
          if (format === 'narou' || format === 'kakuyomu') { st.escapes++; return '|《'; }
          return '《';
        }
        if (format === 'narou') {
          return t.text
            .replace(RE_NAROU_PAREN, (all, k, open) => { st.parenGuard++; return k + '|' + open; })
            .replace(RE_NAROU_ANGLE, (all, k) => { st.escapes++; return k + '|《'; });
        }
        return t.text;
      }
      if (t.type === 'ruby') {
        if (format === 'narou') {
          if (!narouRubyOk(t.base, t.reading)) st.longRuby.push(t.base + '《' + t.reading + '》');
          return '|' + t.base + '《' + t.reading + '》';
        }
        if (format === 'kakuyomu') return '|' + t.base + '《' + t.reading + '》';
        if (format === 'alphapolis') return '#' + t.base + '__' + t.reading + '__#';
        if (format === 'pixiv') return '[[rb:' + t.base + ' > ' + t.reading + ']]';
        if (format === 'paren') return t.base + '（' + t.reading + '）';
        return t.base;
      }
      // 傍点
      st.emphasis++;
      if (format === 'kakuyomu') return '《《' + t.text + '》》';
      if (format === 'narou') return dotEach(t.text, (c) => '|' + c + '《・》');
      if (format === 'alphapolis') return dotEach(t.text, (c) => '#' + c + '__・__#');
      if (format === 'pixiv') return '[[emphasismark:' + t.text + ' > ﹅]]';
      return t.text;
    }).join('');
  }

  const OPENERS = '「『（(【〈《〔［“‘';

  /** 読者に見える最初の字（ルビは親文字、傍点は中身） */
  function firstVisible(line) {
    const t = tokenize(line)[0];
    if (!t) return '';
    return (t.type === 'ruby' ? t.base : t.text).charAt(0);
  }

  /** 1行を変換して、字下げ・全角の！？をそろえる（字下げを付けるかは元の行の最初の字で決める） */
  function convertLine(line, format, opts, st) {
    let src = line;
    if (opts.indent === 'remove' || opts.indent === 'add') src = src.replace(/^[ 　\t]+/, '');
    let s = renderLine(src, format, st);
    if (opts.fullwidthMarks) s = s.replace(/!/g, '！').replace(/\?/g, '？');
    if (opts.indent === 'add' && src && OPENERS.indexOf(firstVisible(src)) < 0) s = '　' + s;
    return s;
  }

  const newStats = () => ({ parenGuard: 0, escapes: 0, emphasis: 0, longRuby: [] });

  /**
   * 本文を変換する。
   * opts: { indent:'keep'|'add'|'remove', blankLines:bool, fullwidthMarks:bool }
   * 戻り値：{ text, stats:{ parenGuard, escapes, emphasis, longRuby:[] } }
   */
  function convert(text, format, opts, st) {
    opts = opts || {};
    st = st || newStats();
    const fmt = FORMATS[format] ? format : 'plain';
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').map((ln) => convertLine(ln, fmt, opts, st));
    let out;
    if (opts.blankLines) {
      // 段落と段落の間に空行（もともとの空行は1つにまとめる）
      out = [];
      lines.forEach((ln) => {
        if (!ln.trim()) { if (out.length && out[out.length - 1] !== '') out.push(''); return; }
        if (out.length && out[out.length - 1] !== '') out.push('');
        out.push(ln);
      });
      while (out.length && out[out.length - 1] === '') out.pop();
      out = out.join('\n');
    } else {
      out = lines.join('\n');
    }
    return { text: out, stats: st };
  }

  /** 複数の話をまとめて変換する */
  function convertChapters(chapters, format, opts) {
    opts = opts || {};
    const st = newStats();
    const parts = chapters.map((c) => {
      const body = convert(c.body || '', format, opts, st).text;
      if (!opts.includeTitle) return body;
      if (format === 'pixiv') return '[chapter:' + (c.title || '') + ']\n' + body;
      return (c.title || '') + '\n\n' + body;
    });
    const sep = format === 'pixiv' ? '\n[newpage]\n' : '\n\n\n';
    return { text: parts.join(sep), stats: st };
  }

  /** 変換後の文字数（記法を除いた、読者に見える文字数の目安） */
  function visibleLength(text, format) {
    let s = String(text || '');
    if (format === 'pixiv') {
      s = s.replace(/\[\[(?:rb|emphasismark):[ 　]*([^>\]\n]*?)[ 　]*>[^\]\n]*\]\]/g, '$1').replace(/\[chapter:[^\]\n]*\]|\[newpage\]/g, '');
    } else if (format === 'alphapolis') {
      s = s.replace(/#([^#\n]{1,20}?)__[^#\n]{1,50}?__#/g, '$1');
    } else if (format === 'narou' || format === 'kakuyomu') {
      s = s.replace(/[|｜]([^|｜《》\n]{1,20})《[^《》\n]{0,50}》/g, '$1').replace(/《《([^《》\n]{0,200})》》/g, '$1').replace(/[|｜](?=[《（(])/g, '');
    }
    return Array.from(s.replace(/[\s　]/g, '')).length;
  }

  /**
   * 投稿する前に知らせておくこと：[{ text, warn（直さないと、つまずくこと） }]
   * n … 書き出した話の数。字数は、サイトの数え方が分からないので、記号と空白も入れて数える（多めに出る）
   */
  function siteNotes(text, format, n, other) {
    const f = FORMATS[format];
    const site = other || (f && f.site);
    if (!site) return [];
    const out = [];
    const s = String(text || '');
    const len = Array.from(s.replace(/\n/g, '')).length;
    if (site.each && n > 1) out.push({ text: '全話をまとめてコピーします。1話ずつ投稿するときは、「書き出す話」で選んでください' });
    if (site.max && len > site.max) out.push({ warn: true, text: `${site.short}は、1話 ${site.max.toLocaleString('ja-JP')}字までです（いまは、記号と空白も入れて ${len.toLocaleString('ja-JP')}字）` });
    const emoji = site.emoji ? (s.match(/[\u{1F000}-\u{1FAFF}]/gu) || []).length : 0;
    if (emoji) out.push({ warn: true, text: `絵文字が ${emoji}つあります。${site.short}では、保存できないことがあります` });
    return out;
  }

  NS.Publish = { FORMATS, NOTICE, AI_CHECKED, tokenize, convert, convertChapters, visibleLength, narouRubyOk, siteNotes };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
