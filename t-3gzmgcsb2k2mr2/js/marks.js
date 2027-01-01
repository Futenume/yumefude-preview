if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — かっこ・記号の使い方と、読点（、）を打つとよい所
 *
 * 本人の要望（2026-12-22）：「かぎかっこはどういう時に使うのか、かっこはどういう時に使うものなのかなどが
 * 記載されている場所を作って欲しいです。」「読点をつけるおすすめの場所というもの追加してくれますか？
 * 最近これが分からない人が結構いるので」
 * 足りたこと（2027-01-01）：「読点を打つ場所のおすすめも無駄な場所は省いてくださいね」
 *                          「小説で基本的に置いた方が良いとされている場所にしてくださいね」
 *
 * 書くときに決めたこと
 *  ・おすすめを出すのは「読み違える所」と「長くて切れ目が分かりにくい所」だけ。
 *    短い主語のあと（「彼は、」）や「それで、」のような、なくても伝わる所には出さない。迷う所は出さない
 *  ・言い方は「ここは必ず」ではなく「打つと読みやすい所」。読点は書く人のくせや間の取り方でもある
 *  ・書いた人が打った読点を「まちがい」とは言わない（この部品は、足すおすすめだけを出す）
 *  ・採点の「読点の打ち方」は数の目安（地の文1文あたり 0.5〜2.5 個）。こちらは場所。役割を分ける
 *
 * 読んだ資料（全文）
 *  ・W3C「日本語組版処理の要件（JLReq）」日本語版
 *      縦組では「」を用いる。横組では“”などを用いる方法もあるが「最近は、かぎ括弧の使用が増えている」
 *      小説などで会話が多い場合の改行行頭の括弧は半角下げ。「講談社，新潮社，文藝春秋，中央公論新社，
 *      筑摩書房など文芸関係の出版社では，③の方法が採用されている」
 *      文末の「！」「？」の後ろは全角アキ。ただし後ろが終わり括弧のときは空けない
 *      2倍ダッシュ［――］・2倍三点リーダ［……］は、その間で行を分けてはいけない
 *      終わり括弧・句点・読点・長音記号・小書きの仮名は行頭に置かない（行頭禁則）
 *  ・JTF日本語標準スタイルガイド（textlint-rule-preset-JTF-style の README）
 *      和文の句読点は全角の「、」「。」。！？は全角で「和文では多用しない」、ダッシュは「原則として
 *      和文では使用しない」。※実務・翻訳の文書のための決まりなので、小説にそのまま当てはめない
 *  ・textlint-rule-max-ten：1文の読点は既定で3つまで
 *  ・文部省「くぎり符号の使ひ方」（昭和21年）／文化審議会「公用文作成の考え方」（README に記載。
 *    役所の文章のための決まりなので、小説の案内では「そういう決まりもある」としてだけ書く）
 */
(function (NS) {
  'use strict';

  const KANA = 'ぁ-んァ-ヶーｦ-ﾟ';
  const WORD = '一-龥々〆ヵヶ' + KANA;
  /** 文の終わり。かぎかっこの中は、閉じるまでひとまとまりにする */
  const ENDS = /[。！？!?]+[」』）】〉》”’]*/;

  /** 本文を文に分ける。{ text, start } の並び */
  function sentences(text) {
    const out = [];
    let i = 0, depth = 0, from = 0;
    while (i < text.length) {
      const c = text[i];
      if ('「『（【〈《“‘'.indexOf(c) >= 0) depth++;
      else if ('」』）】〉》”’'.indexOf(c) >= 0) depth = Math.max(0, depth - 1);
      else if (depth === 0 && '。！？!?\n'.indexOf(c) >= 0) {
        let j = i + 1;
        while (j < text.length && '。！？!?」』）】〉》”’'.indexOf(text[j]) >= 0) j++;
        const t = text.slice(from, j);
        if (t.trim()) out.push({ text: t, start: from });
        from = j; i = j; continue;
      }
      i++;
    }
    if (text.slice(from).trim()) out.push({ text: text.slice(from), start: from });
    return out;
  }

  /** その位置が、かぎかっこの中か */
  function inQuote(s, at) {
    let d = 0;
    for (let i = 0; i < at; i++) {
      if ('「『'.indexOf(s[i]) >= 0) d++;
      else if ('」』'.indexOf(s[i]) >= 0) d = Math.max(0, d - 1);
    }
    return d > 0;
  }

  /** 文頭の接続詞・副詞。ここには、おすすめを出さない */
  const HEAD = /^[　\s]*(それで|そして|それから|それに|しかし|だが|でも|だから|つまり|ところが|ただ|また|やがて|やはり|もちろん|たしかに|確かに|さらに|なお|では|じゃあ|すると)/;

  /** 形容詞の形（「黒い」「新しい」「やさしい」「大きな」「きれいな」）。動詞まで飲みこまないように形を決める */
  const ADJ = '(?:[一-龥々]{1,3}[ぁ-ん]{0,3}|[ぁ-ん]{1,5})[いな]';
  /** 名詞の続き（漢字・カタカナ）。ひらがなを入れると助詞まで飲みこんでしまう */
  const NOUN = '一-龥ァ-ヶー々〆';
  /** 名詞の終わりだと分かる形（助詞か、区切りの記号か、文の終わり） */
  const AFTER = /^(?:[はがをにへとでもやかねよ]|から|まで|より|こそ|さえ|だけ|など|ほど|[、。，．！？「」『』（）〈〉《》…―\s]|$)/;
  /** 言葉の頭になりやすい字。切れ目のうしろがこれなら、言葉の途中ではない */
  const NEXT = /^[一-龥ァ-ヶ々〆「『（〈《]/;

  /** 切れ目になりやすい所（助詞・活用の切れ目）。ここの直後に読点を置くと収まりがよい */
  const BREAK = new RegExp('(?:' + [
    'ので', 'のに', 'から', 'けれど', 'けれども', 'ものの', 'ながら', 'たり', 'つつ',
    'ても', 'でも', 'ては', 'れば', 'なら', 'たら', 'ると', 'ると', 'とき', 'ために', 'ように',
    'が', 'し', 'て', 'で', 'と', 'ば',
  ].join('|') + ')', 'g');

  /**
   * 読点を打つと読みやすくなりそうな所を探す。
   * 返すもの：[{ at, why, kind, text }]　at は text の中の位置（そこに「、」を入れる）
   * opts.long … 読点のない文が、これより長いときに見る（既定 45。採点の決まりと同じ）
   */
  function commaSpots(text, opts) {
    const o = opts || {};
    const long = o.long || 45;
    const out = [];
    sentences(String(text || '')).forEach((s) => {
      const t = s.text;
      const head = (t.match(/^[　\s]*/) || [''])[0].length;
      const body = t.slice(head);
      if (body.length < 12) return;
      const commas = (t.match(/[、，]/g) || []).length;
      const put = (spot) => { out.push(Object.assign({ sentence: s.start }, spot)); return true; };

      // 1. かかり先が2通りに読める所：「黒い目の大きな少女」
      //    〈形容詞〉〈名詞〉の〈形容詞〉〈名詞〉の形。前の形容詞が、すぐ後ろにも、先の名詞にもかかる
      const amb = new RegExp('(' + ADJ + ')([一-龥ァ-ヶ][' + WORD + ']{0,5})の(' + ADJ + ')([一-龥ァ-ヶ][' + NOUN + ']{0,5})', 'g');
      let m = amb.exec(t);
      if (m) {
        const at = m.index + m[1].length;
        // 知らせる所は、2つめの形容詞（「大きな」）の終わりまで。そこから先は言葉の切れ目が分からない
        const end = m.index + m[1].length + m[2].length + 1 + m[3].length;
        if (t[at] !== '、' && t[at - 1] !== '、') {
          // うしろの名詞は、そのあとが助詞か区切りのときだけ名前を出す（「少女が」の「少女」は出し、「子ども」の「子」は出さない）
          const far = AFTER.test(t.slice(end + m[4].length)) ? '「' + m[3] + m[4] + '」' : '「' + m[3] + '」のほう';
          return put({ at: s.start + at, from: s.start + m.index, to: s.start + end, kind: 'amb', text: t.slice(m.index, end),
            why: '「' + m[1] + '」が、すぐ後ろの「' + m[2] + '」にかかるのか、先の' + far + 'にかかるのかが、2通りに読めます。読点を打つと、どちらかに決まります。' });
        }
      }

      // 2. ひらがなだけが長く続く所：どこで切れるのかが見えない
      //    どこで切れるかは機械には分からないので、場所は示さずに、その所だけを知らせる
      const run = new RegExp('[' + KANA + ']{14,}', 'g');
      m = run.exec(t);
      if (m && !/[、，]/.test(m[0])) {
        // 直前の漢字・カタカナは、同じ言葉の頭であることが多いので、そこから知らせる
        let st = m.index;
        while (st > 0 && m.index - st < 6 && /[一-龥ァ-ヶー々〆]/.test(t[st - 1])) st--;
        return put({ at: null, from: s.start + st, to: s.start + m.index + m[0].length, kind: 'kana', text: t.slice(st, m.index + m[0].length),
          why: 'ひらがなが' + m[0].length + '字つづいていて、どこで切れるのかが見えにくくなっています。意味の切れ目に読点を打つか、漢字にできる言葉を漢字にすると読みやすくなります。' });
      }

      // 3. 読点のない長い文：いちばん自然な切れ目に1つ
      if (!commas && body.length >= long && !HEAD.test(body)) {
        const rel = pickBreak(body, Math.floor(body.length / 2));
        if (rel != null) {
          return put({ at: s.start + head + rel, from: s.start + head, to: s.start + t.length, kind: 'long', text: body,
            why: '読点のないまま' + body.length + '字つづいています。意味の切れ目に1つ打つと、息つぎの所が分かります。' });
        }
      }

      // 4. 長い主語のあと：どこまでが主語かが分かりにくい
      if (!commas && body.length >= 30 && !HEAD.test(body)) {
        const sub = subject(body);
        if (sub) {
          const at = head + sub[1].length + sub[2].length;
          return put({ at: s.start + at, from: s.start + head, to: s.start + at, kind: 'subject', text: sub[1] + sub[2],
            why: '「' + sub[1] + sub[2] + '」までが主語で、' + (sub[1].length + 1) + '字あります。どこまでが主語かが分かりにくいので、そのあとで切ると読みやすくなります。' });
        }
      }
    });
    return out;
  }

  /**
   * 文の頭から 10〜24 字の所にある「は」「が」を探す。
   * 言葉の途中の「は」「が」（「思い出してがっかり」など）を主語の切れ目と取りちがえないように、
   * 直前が名詞の終わり（漢字・カタカナ・閉じかっこ）で、直後が小さい字でないものだけを返す。
   */
  function subject(body) {
    const re = /(は|が)(?=[^、。])/g;
    let m;
    while ((m = re.exec(body))) {
      const pre = body.slice(0, m.index);
      if (pre.length > 24) return null;
      if (pre.length < 10) continue;
      // 直前は、名詞の終わり（漢字・カタカナ・閉じかっこ）だけ。
      // ひらがなで終わる所は、言葉の途中の「は」「が」と見分けがつかない（「できあがり」「思い出して」など）
      if (!/[一-龥ァ-ヶー々〆）」』]$/.test(pre)) continue;
      if (/^[っゃゅょぁぃぅぇぉんー]/.test(body.slice(m.index + 1))) continue;
      return [pre + m[1], pre, m[1]];
    }
    return null;
  }

  /** seg の中で、near にいちばん近い切れ目（その直後の位置）を返す。無ければ null */
  function pickBreak(seg, near) {
    const spots = [];
    let m;
    BREAK.lastIndex = 0;
    while ((m = BREAK.exec(seg))) {
      const end = m.index + m[0].length;
      // 端すぎる所は、切っても読みやすくならない
      if (end < 6 || end > seg.length - 5) continue;
      // うしろが漢字・カタカナで始まるときだけ。「すてき」の「て」や「ところ」の「と」で切らない
      if (!NEXT.test(seg.slice(end))) continue;
      spots.push(end);
    }
    if (!spots.length) return null;
    spots.sort((a, b) => Math.abs(a - near) - Math.abs(b - near));
    return spots[0];
  }

  /** おすすめを1つ、文の形にして返す（「〜のあとに読点を打つと読みやすくなります」） */
  function sample(text, spot) {
    const s = String(text);
    if (spot.at == null) return s.slice(spot.from, spot.to);
    const from = Math.max(0, spot.at - 12), to = Math.min(s.length, spot.at + 12);
    return s.slice(from, spot.at) + '、' + s.slice(spot.at, to);
  }

  /* ───────── かっこ・記号の使い方（画面に出す説明） ─────────
     「こう決まっている」と言い切れるのは、組版（文字の並べ方）の所だけ。
     どの記号を選ぶかは作品と書く人によるので、「よく使われる」「〜する人が多い」と書く */
  const MARKS = [
    { mark: '「」', name: 'かぎかっこ',
      use: '会話に使います。心の中の声に使う人もいます。',
      ex: ['「行こう」と彼は言った。', '「待って」——声は、風にまぎれた。'],
      note: ['縦書きでは「」を使います。横書きでは “” を使う書き方もありますが、いまはかぎかっこのほうが増えています。',
             '会話だけの行は、行のはじめの1字を空けない書き方が多く使われています。文芸の出版社（講談社・新潮社・文藝春秋・中央公論新社・筑摩書房など）でも、この書き方が使われています。',
             '会話の終わりに「。」を打たない書き方が、小説ではよく使われます（「行こう」。ではなく「行こう」と書く）。夢筆の添削は、かぎかっこの外の文が「。」で終わっているかだけを見ます。'],
      src: 'jlreq' },
    { mark: '『』', name: '二重かぎかっこ',
      use: 'かぎかっこの中で、さらに引用や会話を囲むとき。本・作品・新聞などの題名にも使います。',
      ex: ['「あの子が『行かない』と言ったんだ」', '父の本棚に『銀河鉄道の夜』があった。'],
      note: ['会話の中の会話に使うのが、いちばん多い使い方です。題名に使うか、かぎかっこで済ませるかは、作品ごとに決めて、同じにそろえると読みやすくなります。'],
      src: 'jtf' },
    { mark: '（）', name: '丸かっこ（パーレン）',
      use: '言葉の意味や、短い補いを添えるとき。',
      ex: ['ラズ（彼の幼なじみ）が、門の前に立っていた。'],
      note: ['地の文で多く使うと、読む人の目がそこで止まります。小説では、かっこに入れずに文で書いたほうが、流れが切れません。'],
      src: 'jtf' },
    { mark: '【】', name: 'すみつきかっこ',
      use: '見出しや、札のように目立たせたいとき。',
      ex: ['【第一章】', '【注意】この先、道はない。'],
      note: ['本文の中ではあまり使いません。見出しや、ゲームの画面のような文に向いています。'],
      src: 'jtf' },
    { mark: '〈〉《》', name: '山かっこ・二重山かっこ',
      use: 'その世界だけの言葉や、特別な意味を持たせた言葉を囲むとき。',
      ex: ['〈門〉の向こうには、誰も行ったことがない。'],
      note: ['夢筆では、ルビ（ふりがな）を「足《アルファ》」のように《　》で書きます。本文で《》をかっことして使うと、ルビと見分けが付かなくなるので、〈〉のほうが安全です。'],
      src: 'app' },
    { mark: '……', name: '三点リーダ',
      use: '言いよどみ、間、言葉が続かないとき。',
      ex: ['「それは……」', '答えはなかった……。'],
      note: ['2つ重ねて「……」と書くのが、ふつうの書き方です。「・・・」や「...」ではなく「…」（三点リーダ）を使います。',
             '夢筆の添削は、1つだけの「…」や「・・・」を「……」に直せます。'],
      src: 'jlreq' },
    { mark: '――', name: 'ダッシュ',
      use: '言いさし、場面の切りかえ、音や時間の伸び。',
      ex: ['「だから、おれは――」', '——そして、朝になった。'],
      note: ['2つ重ねて「――」と書くのが、ふつうの書き方です。長音記号「ー」や罫線「─」とは別の字です。',
             '実務の文書では「和文では使わない」とされますが、小説では昔からよく使われます。'],
      src: 'jlreq' },
    { mark: '！　？', name: '感嘆符・疑問符',
      use: '強い気持ちや、問いかけ。',
      ex: ['「やめろ！」', '「どうして？」', '「まさか！　そんなはずはない」'],
      note: ['文の終わりに使ったとき、そのあとに全角の空白を1つ入れる書き方があります。ただし、すぐ後ろが「」などの閉じるかっこのときは、空けません。',
             '夢筆の添削は、この全角の空白を入れるかどうかを見られます（切ることもできます）。',
             '実務の文書では「多く使わない」とされますが、小説では会話で当たり前に使います。'],
      src: 'jlreq' },
    { mark: '・', name: '中点（なかぐろ）',
      use: '同じ種類のものを並べるとき。外国の人の名前の区切り。',
      ex: ['剣・槍・弓のどれかを選ぶ。', 'アン・シャーリー'],
      note: ['「と」「や」で書けるときは、そちらのほうが文が流れます。'],
      src: 'jtf' },
    { mark: '、　。', name: '読点・句点',
      use: '「、」は文の中の切れ目、「。」は文の終わり。',
      ex: ['雨が降っていた。'],
      note: ['どちらも全角で書きます。和文では「,」「.」は使いません。',
             '会話のかぎかっこの中の終わりには「。」を打たない書き方が、小説ではよく使われます。',
             '「、」を打つ場所は、下の「読点（、）を打つとよい所」に書きました。'],
      src: 'jtf' },
  ];

  /** 記号を並べない所の決まり（組版。夢筆が自動でやっていること） */
  const LAYOUT = [
    '「」などの閉じるかっこ、「。」「、」、長音記号「ー」、小さい「っ」「ゃ」は、行のいちばん上に置きません（行頭禁則）。夢筆の縦書きの表示と、原稿用紙の印刷は、これに合わせています。',
    '「……」「――」は、2つでひとまとまりなので、その間で行を分けません。',
  ];

  /** 読点（、）を打つとよい所。commaSpots が見るものと、同じ順に書く */
  const COMMA = [
    { kind: 'amb', head: '2通りに読めてしまう所', lead: 'ここがいちばん大事です。',
      bad: '黒い目の大きな少女', good: ['黒い、目の大きな少女（「黒い」のは少女）', '黒い目の、大きな少女（「黒い」のは目）'],
      say: '読点がないと、「黒い」がどこにかかるのかが決まりません。どちらの意味かを読点で決められます。' },
    { kind: 'subject', head: '主語が長いとき、そのあと',
      bad: 'ずっと昔から川のそばに立っていた一本の大きな木は去年の嵐で倒れてしまった。',
      good: ['ずっと昔から川のそばに立っていた一本の大きな木は、去年の嵐で倒れてしまった。'],
      say: 'どこまでが主語かが見えます。「彼は、」のように短い主語のあとは、打たなくても分かるので、夢筆は知らせません。' },
    { kind: 'long', head: '読点のないまま長く続くとき',
      bad: '村のはずれにある古い水車小屋をたずねたのは雪のふる夕方のことでそこには誰もいなかった。',
      good: ['村のはずれにある古い水車小屋をたずねたのは、雪のふる夕方のことで、そこには誰もいなかった。'],
      say: '息つぎの所が分かります。夢筆の採点では、地の文1文あたり0.5〜2.5個を目安にしています。' },
    { kind: 'kana', head: 'ひらがなばかりが続くとき',
      bad: 'そこではやくあるいていった',
      good: ['そこで、はやくあるいていった', 'そこで速く歩いていった（漢字にする）'],
      say: 'どこで切れるのかが見えません。読点を打つか、漢字にできる言葉を漢字にすると読みやすくなります。' },
  ];

  /** 打たなくてよい所（夢筆が知らせない所） */
  const NO_COMMA = [
    ['短い主語のあと', '彼は走った。', '「彼は、走った。」としなくても伝わります。'],
    ['文のはじめの「それで」「そして」「しかし」のあと', 'それで彼は立ち止まった。', '打つ人も打たない人もいます。どちらでも読めるので、夢筆は知らせません。'],
    ['短い文の中', '雨が降っている。', '切れ目を作らなくても、ひと息で読めます。'],
  ];

  const SRC = {
    jlreq: 'W3C「日本語組版処理の要件」（日本語版）',
    jtf: 'JTF日本語標準スタイルガイド（実務・翻訳の文書のための決まり）',
    app: '夢筆のきまり',
  };

  /** 説明の画面を開く */
  function open(focus) {
    const UI = NS.UI, h = UI.h;
    const ex = (list) => h('ul', { class: 'marks-ex' }, list.map((e) => h('li', null, e)));
    const item = (d) => h('details', { class: 'marks-item', dataset: { mark: d.name } },
      h('summary', null, h('span', { class: 'marks-sign' }, d.mark), h('span', { class: 'marks-name' }, d.name),
        h('span', { class: 'marks-use small muted' }, d.use)),
      h('div', { class: 'marks-body' },
        ex(d.ex),
        d.note.map((n) => h('p', { class: 'small' }, n)),
        h('p', { class: 'small muted marks-src' }, '見た資料：', SRC[d.src])));
    const commaItem = (c) => h('div', { class: 'marks-comma', dataset: { kind: c.kind } },
      h('h4', null, c.head),
      c.lead ? h('p', { class: 'small marks-lead' }, c.lead) : null,
      h('p', { class: 'marks-bad' }, h('span', { class: 'marks-tag' }, '読点なし'), c.bad),
      h('ul', { class: 'marks-good' }, c.good.map((g) => h('li', null, g))),
      h('p', { class: 'small' }, c.say));
    const body = h('div', { class: 'stack-sm marks', tabindex: '-1', 'data-focus': 'top' },
      h('p', { class: 'small muted' }, '記号の選び方にただ1つの正解はありません。ここに書いたのは小説でよく使われている書き方と、文字の並べ方の決まりです。自分の作品で同じにそろえることのほうが、どれを選ぶかより大事です。'),
      h('h3', null, 'かっこ・記号は、どういうときに使うか'),
      h('div', { class: 'marks-list' }, MARKS.map(item)),
      h('details', { class: 'marks-layout' }, h('summary', null, '行の中での並べ方（夢筆が自動でやっていること）'),
        h('ul', null, LAYOUT.map((s) => h('li', { class: 'small' }, s))),
        h('p', { class: 'small muted' }, '見た資料：', SRC.jlreq)),
      h('h3', { id: 'marks-comma-head' }, '読点（、）を打つとよい所'),
      h('p', { class: 'small' }, '読点は打つ人のくせや間の取り方でもあります。「ここは必ず」というものではありません。夢筆が知らせるのは読み違えそうな所と、長くて切れ目が分かりにくい所だけです。'),
      h('div', { class: 'marks-commas' }, COMMA.map(commaItem)),
      h('details', { class: 'marks-no' }, h('summary', null, '打たなくてよい所（夢筆は知らせません）'),
        h('dl', null, NO_COMMA.map(([head, sample, say]) => h('div', null, h('dt', null, head),
          h('dd', null, h('span', { class: 'marks-bad' }, sample), h('span', { class: 'small muted' }, say)))))),
      h('p', { class: 'small muted' }, '書いた人が打った読点を、夢筆が「まちがい」と言うことはありません。足すおすすめだけを出します。'));
    const close = UI.modal({ title: 'かっこ・記号と読点の使い方', wide: true, body });
    if (focus === 'comma') {
      const el = body.querySelector('#marks-comma-head');
      if (el && el.scrollIntoView) setTimeout(() => el.scrollIntoView({ block: 'start' }), 0);
    }
    return close;
  }

  NS.Marks = { sentences, commaSpots, pickBreak, sample, inQuote, open, MARKS, COMMA, NO_COMMA, LAYOUT, SRC };
})(globalThis.Tsuzuri = globalThis.Tsuzuri || {});
