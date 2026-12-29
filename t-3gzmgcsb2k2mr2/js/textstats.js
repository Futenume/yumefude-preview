if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 文章解析ユーティリティ
 * 文・段落・会話文の分割、ルビ記法の処理、文字数などの統計。
 * ブラウザでも Node でも動く純粋関数のみ。
 */
(function (NS) {
  'use strict';

  // ルビ記法などを「位置を保ったまま」無視するための埋め字（私用領域の文字）
  const FILLER = '';

  const QUOTE_OPEN = '「『（(【〈〔［“';
  const PAIRS = {
    '「': '」', '『': '』', '（': '）', '(': ')', '【': '】',
    '〈': '〉', '〔': '〕', '［': '］', '“': '”', '《': '》',
  };
  const CLOSERS = {};
  Object.keys(PAIRS).forEach((k) => { CLOSERS[PAIRS[k]] = k; });

  // 縦棒なしでルビの親文字になる字（漢字。々〆〇ヵヶ と互換漢字も含める）
  const KANJI = '一-鿿㐀-䶿豈-﫿々〆〇ヵヶ';
  // ルビ・傍点の書き方（カクヨム記法と同じ。親文字は20字・ルビは50字まで）
  //   ｜《 → 「《」そのもの（ルビにしない） / 《《傍点》》 / ｜親文字《ルビ》 / 漢字《ルビ》
  // 長さに上限をつける（とても長い漢字の並びや閉じない記号でも、時間がかからないように）
  // （かっこの番号：1=｜《 の《、2=傍点、3・4=縦棒つきの親文字・ルビ、5・6=漢字の親文字・ルビ）
  const RUBY_SRC = '[|｜](《)|《《([^《》\\n]{0,200})》》|[|｜]([^|｜《》\\n]{1,20})《([^《》\\n]{1,50})》|([' + KANJI + ']{1,20})《([^《》\\n]{1,50})》';
  const RE_RUBY = new RegExp(RUBY_SRC, 'g');

  /**
   * ルビ・傍点の記法で分ける。
   * 戻り値：[{ type:'text', text, esc? } | { type:'ruby', base, reading, pipe } | { type:'em', text }]
   * esc は「｜《」と書いた「《」（ルビにしない印）。
   */
  function tokenizeRuby(text) {
    const s = String(text == null ? '' : text);
    const out = [];
    let last = 0;
    let m;
    RE_RUBY.lastIndex = 0;
    while ((m = RE_RUBY.exec(s)) !== null) {
      if (m.index > last) out.push({ type: 'text', text: s.slice(last, m.index) });
      if (m[1] != null) out.push({ type: 'text', text: '《', esc: true });
      else if (m[2] != null) out.push({ type: 'em', text: m[2] });
      else if (m[3] != null) out.push({ type: 'ruby', base: m[3], reading: m[4], pipe: true });
      else out.push({ type: 'ruby', base: m[5], reading: m[6], pipe: false });
      last = m.index + m[0].length;
    }
    if (last < s.length) out.push({ type: 'text', text: s.slice(last) });
    return out;
  }

  /**
   * 傍点（圏点）を打つ字か。空白・句読点・括弧などの約物には打たない
   * （日本語組版処理の要件の圏点の慣行、CSS Text Decoration 3 の text-emphasis と同じ。＃＆＠ などの記号には打つ）
   */
  const RE_NO_BOTEN = /[\s\p{Z}\p{P}\p{C}]/u;
  const BOTEN_SYMBOLS = '#%&@＃％＆＠§¶‰‱†‡※⁂';
  function takesBoten(c) {
    return !(RE_NO_BOTEN.test(c) && BOTEN_SYMBOLS.indexOf(c) < 0);
  }

  /** ルビ・傍点の記法を、文字位置を変えずに埋め字へ置き換える（本文の解析用。tokenizeRuby と同じ分け方） */
  function maskRuby(text) {
    return String(text == null ? '' : text).replace(RE_RUBY, (m, esc, em, pb, pr, kb, kr) => {
      if (esc != null) return FILLER + '《';
      if (em != null) return FILLER + FILLER + em + FILLER + FILLER;
      if (pb != null) return FILLER + pb + FILLER.repeat(pr.length + 2);
      return kb + FILLER.repeat(kr.length + 2);
    });
  }

  /** ルビ・傍点の記法を取り除いた素の本文 */
  function stripRuby(text) {
    // かっこが合わなかった番号は空になるので、1・2・3・5番をつなげば残す字だけになる
    return String(text == null ? '' : text).replace(RE_RUBY, '$1$2$3$5');
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /** 半角の英数字と記号を、全角にする（引用符は、そのまま） */
  const toWide = (s) => s.replace(/[!#-&(-~]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));
  // 英文・メールアドレス・URL は、間の記号もいっしょに、ひと続きで見る
  const RE_ASCII = /[0-9A-Za-z]+(?:[ ',.:;&/@_+=?#%~-]+[0-9A-Za-z]+)*[.,:;]?|[!?]{2}|[!-~]/g;
  const RE_ASCII_WIDE = /[0-9A-Za-z]+(?:[ ',.:;&/@_+=?#%~-]+[0-9A-Za-z]+)*[.,:;]?|[!！?？]{2}|[!-~]/g;
  /**
   * 縦書きでの、半角の英数字と記号の置き方。字の数は変えない（W3C「日本語組版処理の要件」2.3.2・3.2.5、JIS X 4051 4.8）
   *   1字（3・A）、大文字の略語（GDP）、3桁からの数字 … 全角にして、1字ずつまっすぐ（text）
   *   2字（12・AI・Lv）と !? … 横に並べて、1字分の所に入れる（tcy＝縦中横）。Lv10 は「Lv」と「10」
   *   英単語や英文（Hello, world.・Wi-Fi） … 半角のまま、横に寝かせる（side）
   *   そのほかの半角の記号 … 全角にする（text）
   * wide … 全角の「！？」も、縦中横にする　戻り値：[{ s, type: 'text' | 'tcy' | 'side' }]
   */
  function uprightRuns(s, wide) {
    const out = [];
    const add = (t, type) => {
      const p = out[out.length - 1];
      if (p && p.type === 'text' && type === 'text') p.s += t;
      else if (t) out.push({ s: t, type });
    };
    s = String(s == null ? '' : s);
    const re = wide ? RE_ASCII_WIDE : RE_ASCII;
    let last = 0;
    for (const m of s.matchAll(re)) {
      if (m.index > last) add(s.slice(last, m.index), 'text');
      last = m.index + m[0].length;
      const t = m[0];
      if (/^[!！?？]{2}$/.test(t)) { add(t.replace(/！/g, '!').replace(/？/g, '?'), 'tcy'); continue; }
      if (!/^[0-9A-Za-z]/.test(t)) { add(toWide(t), 'text'); continue; }
      if (/[A-Za-z]{3,}/.test(t.replace(/[A-Z]{3,}(?![a-z])/g, '-')) || (/[a-z]/.test(t) && /[0-9A-Za-z][ '-]+[0-9A-Za-z]/.test(t))) { add(t, 'side'); continue; }
      const parts = /^[0-9A-Za-z]{2}$/.test(t) ? [t] : t.match(/[0-9]+|[A-Za-z]+|[^0-9A-Za-z]+/g);
      parts.forEach((x) => { if (/^[0-9A-Za-z]{2}$/.test(x)) add(x, 'tcy'); else add(toWide(x), 'text'); });
    }
    if (last < s.length) add(s.slice(last), 'text');
    return out;
  }

  /** プレビュー用：ルビ・傍点・縦中横を HTML に変換（1 段落分） */
  function rubyToHtml(text, opts) {
    const vertical = !opts || opts.vertical !== false;
    const plain = (s) => (vertical ? uprightRuns(s, true).map((r) => (r.type === 'tcy' ? '<span class="tcy">' + escapeHtml(r.s) + '</span>' : escapeHtml(r.s))).join('') : escapeHtml(s));
    return tokenizeRuby(text).map((t) => {
      if (t.type === 'text') return plain(t.text);
      if (t.type === 'em') return '<em class="boten">' + plain(t.text) + '</em>';
      return '<ruby>' + plain(t.base) + '<rt>' + escapeHtml(t.reading) + '</rt></ruby>';
    }).join('');
  }

  /** 段落（改行区切り） */
  function splitParagraphs(text) {
    const out = [];
    let start = 0;
    for (let i = 0; i <= text.length; i++) {
      if (i === text.length || text[i] === '\n') {
        out.push({ start, end: i, text: text.slice(start, i) });
        start = i + 1;
      }
    }
    return out;
  }

  function isSpace(c) {
    return c === ' ' || c === '　' || c === '\t' || c === '\r';
  }

  // 解析で見る字の種類（開きかっこ・閉じかっこ・文末の記号）。ほかの字は表を1回引くだけで素通りする
  const CH_OPEN = 1;
  const CH_CLOSE = 2;
  const CH_END = 4;
  const CH = new Uint8Array(65536);
  for (const c of QUOTE_OPEN) CH[c.charCodeAt(0)] |= CH_OPEN;
  Object.keys(CLOSERS).forEach((c) => { if (QUOTE_OPEN.indexOf(CLOSERS[c]) >= 0) CH[c.charCodeAt(0)] |= CH_CLOSE; });
  for (const c of '。！？!?') CH[c.charCodeAt(0)] |= CH_END;
  // 最後に解析した本文とその結果。校正と設定チェックが同じ本文を続けて解析するので、2回目は解析し直さない
  // （結果は読むだけにして、書き換えないこと）
  let lastAnalysis = null;

  /**
   * 本文を解析し、段落・文・会話文の位置を返す。
   * - sentences: 地の文/会話文の「文」単位（会話を含む地の文は 1 文として扱う）
   * - dialogues: 最上位の「」『』の範囲
   * - inDialogue: 各文字が会話文の中にあるか (1/0)
   */
  function analyze(rawText) {
    if (typeof rawText === 'string' && lastAnalysis && lastAnalysis.text === rawText) return lastAnalysis;
    const res = analyzeText(rawText);
    if (typeof rawText === 'string') lastAnalysis = res;
    return res;
  }

  function analyzeText(rawText) {
    const text = maskRuby(rawText);
    const paragraphs = splitParagraphs(text);
    const sentences = [];
    const dialogues = [];
    const inDialogue = new Uint8Array(text.length);

    paragraphs.forEach((p, pIndex) => {
      const stack = [];
      let sStart = p.start;
      let dlg = null;
      const pushSentence = (end) => {
        let s = sStart;
        while (s < end && isSpace(text[s])) s++;
        if (s < end) {
          const t = text.slice(s, end);
          const first = t[0];
          let kind = 'narration';
          if ((first === '「' || first === '『') && dialogues.length) {
            const d = dialogues[dialogues.length - 1];
            if (d.start === s && d.end === end) kind = 'dialogue';
          }
          sentences.push({ start: s, end, text: t, kind, para: pIndex });
        }
        sStart = end;
      };

      for (let i = p.start; i < p.end; i++) {
        const k = CH[text.charCodeAt(i)];
        if (!k) continue;
        const c = text[i];
        if (k & CH_OPEN) {
          if (stack.length === 0 && (c === '「' || c === '『')) {
            dlg = { start: i, innerStart: i + 1, para: pIndex, open: c };
          }
          stack.push(c);
          continue;
        }
        if (k & CH_CLOSE) {
          if (stack.length && PAIRS[stack[stack.length - 1]] === c) {
            stack.pop();
            if (stack.length === 0 && dlg) {
              dlg.innerEnd = i;
              dlg.end = i + 1;
              dlg.closed = true;
              dialogues.push(dlg);
              dlg = null;
              // 会話の直後が次の会話 or 段落末なら文の区切り
              let j = i + 1;
              while (j < p.end && isSpace(text[j])) j++;
              if (j >= p.end || text[j] === '「' || text[j] === '『') {
                pushSentence(i + 1);
              }
            }
          }
          continue;
        }
        if (stack.length === 0 && (k & CH_END)) {
          let j = i + 1;
          while (j < p.end && (CH[text.charCodeAt(j)] & CH_END)) j++;
          pushSentence(j);
          i = j - 1;
        }
      }
      if (dlg) {
        dlg.innerEnd = p.end;
        dlg.end = p.end;
        dlg.closed = false;
        dialogues.push(dlg);
      }
      pushSentence(p.end);
    });

    dialogues.forEach((d) => {
      for (let i = d.start; i < d.end; i++) inDialogue[i] = 1;
    });

    return { text: rawText, masked: text, paragraphs, sentences, dialogues, inDialogue };
  }

  /** 会話文の中身を文に分割（読みやすさチェック用） */
  function innerSentences(masked, d) {
    const out = [];
    const TERM = '。！？!?';
    let s = d.innerStart;
    let i = d.innerStart;
    while (i < d.innerEnd) {
      if (TERM.indexOf(masked[i]) >= 0) {
        let j = i + 1;
        while (j < d.innerEnd && TERM.indexOf(masked[j]) >= 0) j++;
        out.push({ start: s, end: j, text: masked.slice(s, j), kind: 'dialogue-inner' });
        s = j;
        i = j;
      } else {
        i++;
      }
    }
    if (s < d.innerEnd) out.push({ start: s, end: d.innerEnd, text: masked.slice(s, d.innerEnd), kind: 'dialogue-inner' });
    return out;
  }

  function visibleLength(s) {
    let n = 0;
    for (const c of s) {
      if (c === FILLER || c === '\n' || isSpace(c)) continue;
      n++;
    }
    return n;
  }

  /** 文字数・原稿用紙換算などの統計 */
  /** ルビを除いた本文の、文字数と400字詰め原稿用紙の行数・枚数 */
  function countsOfPlain(plain) {
    const chars = plain.replace(/\n/g, '').length;
    const charsNoSpace = plain.replace(/[\s　]/g, '').length;
    const lines = plain.replace(/\n+$/, '').split('\n');
    let gridLines = 0;
    if (plain.trim()) {
      lines.forEach((line) => { gridLines += Math.max(1, Math.ceil(line.length / 20)); });
    }
    const pages = gridLines ? Math.ceil(gridLines / 20) : 0;
    return { chars, charsNoSpace, pages, gridLines };
  }

  /** 文字数と原稿用紙の枚数だけ（stats より軽い。書いている間の表示用。値は stats と同じ） */
  function counts(rawText) {
    return countsOfPlain(stripRuby(rawText || ''));
  }

  function stats(rawText) {
    const plain = stripRuby(rawText || '');
    const { chars, charsNoSpace, pages, gridLines } = countsOfPlain(plain);
    const a = analyze(plain);
    let dialogueChars = 0;
    a.dialogues.forEach((d) => { dialogueChars += visibleLength(plain.slice(d.innerStart, d.innerEnd)); });
    const kanji = (plain.match(/[一-鿿㐀-䶿々]/g) || []).length;
    const kana = (plain.match(/[ぁ-ゖァ-ヺー]/g) || []).length;
    const sentenceCount = a.sentences.length;
    const paraCount = a.paragraphs.filter((p) => p.text.trim()).length;
    return {
      chars,
      charsNoSpace,
      pages,
      gridLines,
      dialogueRatio: charsNoSpace ? dialogueChars / charsNoSpace : 0,
      kanjiRatio: kanji + kana ? kanji / (kanji + kana) : 0,
      sentences: sentenceCount,
      paragraphs: paraCount,
      avgSentence: sentenceCount ? charsNoSpace / sentenceCount : 0,
      dialogues: a.dialogues.length,
      readingMinutes: charsNoSpace / 500,
    };
  }

  const KANJI_DIGITS = { '〇': 0, '零': 0, '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };

  /** 「17」「１７」「十七」「二〇二六」などを数値に */
  function parseJaNumber(str) {
    let s = String(str).replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
    if (/^\d+$/.test(s)) return parseInt(s, 10);
    if (/^[〇零一二三四五六七八九]{2,}$/.test(s)) {
      return parseInt(Array.from(s).map((c) => KANJI_DIGITS[c]).join(''), 10);
    }
    let total = 0;
    let cur = 0;
    for (const c of s) {
      if (c in KANJI_DIGITS) cur = KANJI_DIGITS[c];
      else if (c === '十') { total += (cur || 1) * 10; cur = 0; }
      else if (c === '百') { total += (cur || 1) * 100; cur = 0; }
      else if (c === '千') { total += (cur || 1) * 1000; cur = 0; }
      else return NaN;
    }
    return total + cur;
  }

  /** 文字数（空白・改行を除く。ルビの読みは数えない）だけを速く数える。stats().charsNoSpace と同じ値 */
  function countChars(rawText) {
    return stripRuby(rawText || '').replace(/[\s　]/g, '').length;
  }

  /** 数値を漢数字に（縦書き向けの提案用） */
  function toKanjiNumber(n) {
    const digits = '〇一二三四五六七八九';
    if (!isFinite(n) || n < 0) return String(n);
    if (n === 0) return '〇';
    if (n >= 10000) return String(n).split('').map((c) => digits[+c]).join('');
    let s = '';
    [[1000, '千'], [100, '百'], [10, '十']].forEach(([u, ch]) => {
      const q = Math.floor(n / u);
      if (q) { s += (q === 1 ? '' : digits[q]) + ch; n %= u; }
    });
    if (n) s += digits[n];
    return s;
  }

  /** 二つの本文の差分位置（入力中のハイライト位置補正用） */
  function diffRange(a, b) {
    let start = 0;
    const min = Math.min(a.length, b.length);
    while (start < min && a.charCodeAt(start) === b.charCodeAt(start)) start++;
    let endA = a.length;
    let endB = b.length;
    while (endA > start && endB > start && a.charCodeAt(endA - 1) === b.charCodeAt(endB - 1)) { endA--; endB--; }
    return { start, oldEnd: endA, newEnd: endB };
  }

  /** 差分に合わせて指摘範囲をずらす（編集箇所に重なる指摘は捨てる） */
  function shiftRanges(items, diff) {
    const delta = (diff.newEnd - diff.start) - (diff.oldEnd - diff.start);
    const out = [];
    items.forEach((it) => {
      if (it.end <= diff.start) out.push(it);
      else if (it.start >= diff.oldEnd) out.push(Object.assign({}, it, { start: it.start + delta, end: it.end + delta }));
    });
    return out;
  }

  function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  NS.Text = {
    FILLER,
    PAIRS,
    KANJI,
    tokenizeRuby,
    takesBoten,
    uprightRuns,
    maskRuby,
    stripRuby,
    rubyToHtml,
    escapeHtml,
    splitParagraphs,
    analyze,
    innerSentences,
    visibleLength,
    stats,
    parseJaNumber,
    countChars,
    counts,
    toKanjiNumber,
    diffRange,
    shiftRanges,
    escapeRegExp,
  };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
