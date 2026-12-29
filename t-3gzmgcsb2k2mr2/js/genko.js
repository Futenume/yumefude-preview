if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 原稿用紙・応募書式の割り付け
 * 本文を「1行◯字 × ◯行」のマスに割り付ける（原稿用紙の書き方に沿って）。
 *   ・題は4マス目から、名前は行の終わりを1マス空けて、そのあと1行空ける
 *   ・句読点や閉じ括弧が行の頭に来るときは、前の行の下にぶら下げる（「。」」「』」」のように2つ続くときは、2つまとめて）
 *   ・開き括弧が行の最後のマスに来るときは、次の行へ送る
 *   ・「……」「――」は2マスで1つなので、行をまたいで分けない（行の最後のマスに1つだけ残るなら、2つとも次の行へ）
 *   ・小さい「っ」「ゃ」や「ー」は、原稿用紙では1マスに書くので、行の頭に来てもよい（JIS X 4051 でも処理系にまかされている）
 *   ・半角の英数字は、縦書きの決まりに合わせる（Text.uprightRuns）：1字・大文字の略語・3桁からの数字は1字ずつ1マス、2字と !? は横に並べて1マス、英単語は横に寝かせて2字で1マス
 * ブラウザでも Node でも動く純粋関数のみ（ルビ・傍点の分解は Text.tokenizeRuby を使う）。
 */
(function (NS) {
  'use strict';

  const HEAD_NG = '、。，．」』）】〕〉》］｝’”';
  const TAIL_NG = '「『（【〔〈《［｛‘“';
  // 2マスで1つの記号（分けない）
  const PAIRED = '…‥―';

  /** 1段落の文字列をマスの並びに */
  function cellsOf(line, opts) {
    const toks = NS.Text.tokenizeRuby(line);
    const out = [];
    // 傍点は句読点・括弧・！？などの約物には打たない（日本語組版処理の要件。表示の text-emphasis と同じ）
    const pushText = (s, em) => NS.Text.uprightRuns(s).forEach((r) => {
      if (r.type === 'tcy') { out.push({ t: r.s, tcy: true, boten: em && NS.Text.takesBoten(r.s[0]) }); return; }
      if (r.type === 'side') { for (let i = 0; i < r.s.length; i += 2) out.push({ t: r.s.slice(i, i + 2), side: true, boten: em }); return; }
      for (const c of r.s) {
        if (c === ' ' || c === '\t') out.push({ t: '　' });
        else out.push(em && NS.Text.takesBoten(c) ? { t: c, boten: true } : { t: c });
      }
    });
    toks.forEach((t) => {
      if (t.type === 'text') pushText(t.text, false);
      else if (t.type === 'em') pushText(t.text, true);
      else {
        pushText(t.base, false);
        if (opts.ruby === 'paren') pushText('（' + t.reading + '）', false);
      }
    });
    return out;
  }

  /**
   * 割り付け。chapters: [{ title, body }]
   * opts: { chars（1行の字数）, lines（1枚の行数）, title, author, chapterTitles（話の題を入れる）, pageBreak（話ごとに改ページ）, ruby: 'drop'|'paren' }
   * 戻り値：{ pages: [[{ cells: [{t,tcy,side,boten}], hang }]], used（使ったマス） }
   */
  function layout(chapters, opts) {
    opts = Object.assign({ chars: 20, lines: 20, chapterTitles: true, pageBreak: false, ruby: 'drop' }, opts || {});
    const W = Math.max(5, Math.round(opts.chars));
    const L = Math.max(5, Math.round(opts.lines));
    const lines = [];
    let cur = null;
    let used = 0;
    const newLine = () => { cur = { cells: [], hang: null }; lines.push(cur); return cur; };
    const place = (cell, next) => {
      const one = cell.t.length === 1;
      if (cur.cells.length >= W) {
        // 行の頭に来てはいけない記号は、前の行の下にぶら下げる。すでに1つぶら下げていれば、2つまで同じマスに
        if (one && HEAD_NG.includes(cell.t)) {
          if (!cur.hang) { cur.hang = cell; used++; return; }
          if (cur.hang.t.length === 1) { cur.hang = Object.assign({}, cur.hang, { t: cur.hang.t + cell.t, two: true }); return; }
        }
        newLine();
      }
      // 開き括弧が行の最後のマスに来るなら、次の行へ
      if (one && TAIL_NG.includes(cell.t) && cur.cells.length === W - 1) newLine();
      // 「……」「――」の1つめが行の最後のマスに来るなら、2つとも次の行へ
      else if (one && PAIRED.includes(cell.t) && next && next.t === cell.t && cur.cells.length === W - 1) newLine();
      cur.cells.push(cell);
      used++;
    };
    const writeLine = (cells, indent) => {
      newLine();
      for (let i = 0; i < (indent || 0); i++) cur.cells.push({ t: '' });
      cells.forEach((c, i) => {
        // 「……」の1つめを置いた直後は、2つめを同じ行に置く（ぶら下げや改行の判定は2つで1つとして）
        place(c, cells[i + 1]);
      });
    };
    const blank = () => newLine();
    const toPageTop = () => { while (lines.length % L !== 0) lines.push({ cells: [], hang: null }); };
    const str = (s) => Array.from(String(s || '')).map((t) => ({ t }));

    // 題と名前
    if (opts.title) {
      writeLine(cellsOf(opts.title, opts), 3);
      if (opts.author) {
        const a = cellsOf(opts.author, opts).slice(0, W - 1);
        const pad = Math.max(0, W - 1 - a.length);
        writeLine(a, pad);
      }
      blank();
    }
    const multi = chapters.length > 1;
    chapters.forEach((c, ci) => {
      if (ci > 0 && opts.pageBreak) toPageTop();
      if (opts.chapterTitles && c.title && (multi || c.title !== '本文')) {
        if (ci > 0 && !opts.pageBreak) blank();
        writeLine(str(c.title), 2);
        blank();
      }
      const paras = String(c.body || '').replace(/\r\n?/g, '\n').split('\n');
      // 話の終わりの空行は詰める
      while (paras.length && !paras[paras.length - 1].trim()) paras.pop();
      paras.forEach((p) => {
        if (!p.trim()) { blank(); return; }
        writeLine(cellsOf(p, opts), 0);
      });
    });
    if (!lines.length) newLine();
    const pages = [];
    for (let i = 0; i < lines.length; i += L) pages.push(lines.slice(i, i + L));
    return { pages, used, chars: W, lines: L };
  }

  /**
   * 何ページになるかだけを、いろいろな書式で数える（layout と同じ決まり。マスは作らないので、長い作品でも速い）
   * chapters・opts は layout と同じ。戻り値：(1行の字数, 1枚の行数) => 枚数
   */
  function counter(chapters, opts) {
    opts = Object.assign({ chapterTitles: true, pageBreak: false, ruby: 'drop' }, opts || {});
    // ルビの記号・半角の英数字・2つで1字の字（絵文字など）がない段落は、マスに分けずに、字の番号だけで調べる（小説のほとんどの段落はこれで済む）
    const table = new Uint8Array(65536);
    [[HEAD_NG, 1], [TAIL_NG, 2], [PAIRED, 3]].forEach(([s, v]) => { for (const c of s) table[c.charCodeAt(0)] = v; });
    const quick = (s) => {
      const out = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) {
        const c = s.charCodeAt(i);
        const k = table[c];
        if (k) out[i] = k < 3 ? k : c === s.charCodeAt(i + 1) ? 2 : 0;
      }
      return out;
    };
    const kindOf = (s) => (/[《!-~\ud800-\udfff]/.test(s) ? kind(cellsOf(s, opts)) : quick(s));
    const kind = (cells) => {
      const out = new Uint8Array(cells.length);
      for (let i = 0; i < cells.length; i++) {
        const t = cells[i].t;
        if (t.length !== 1) continue;
        if (HEAD_NG.includes(t)) out[i] = 1;
        else if (TAIL_NG.includes(t)) out[i] = 2;
        else if (PAIRED.includes(t) && cells[i + 1] && cells[i + 1].t === t) out[i] = 2; // 「……」の1つめも、行の終わりに置けない
      }
      return out;
    };
    const multi = chapters.length > 1;
    const head = opts.title ? kind(cellsOf(opts.title, opts)) : null;
    const list = chapters.map((c) => {
      const paras = String(c.body || '').replace(/\r\n?/g, '\n').split('\n');
      while (paras.length && !paras[paras.length - 1].trim()) paras.pop();
      const titled = opts.chapterTitles && c.title && (multi || c.title !== '本文');
      return {
        title: titled ? kind(Array.from(String(c.title)).map((t) => ({ t }))) : null,
        paras: paras.map((p) => (p.trim() ? kindOf(p) : null)),
      };
    });
    /** 1段落が何行になるか */
    const rows = (k, indent, W) => {
      if (k.length + indent < W) return 1; // 1行に収まる段落（会話など）
      let n = 1; let len = indent; let hang = 0;
      for (let i = 0; i < k.length; i++) {
        if (len >= W) {
          if (k[i] === 1 && hang < 2) { hang++; continue; }
          n++; len = 0; hang = 0;
        }
        if (k[i] === 2 && len === W - 1) { n++; len = 0; hang = 0; }
        len++;
      }
      return n;
    };
    return (chars, lines) => {
      const W = Math.max(5, Math.round(chars));
      const L = Math.max(5, Math.round(lines));
      let n = head ? rows(head, 3, W) + (opts.author ? 1 : 0) + 1 : 0; // 題・名前（いつも1行に収める）・空き
      list.forEach((c, ci) => {
        if (ci > 0 && opts.pageBreak) n = Math.ceil(n / L) * L;
        if (c.title) n += (ci > 0 && !opts.pageBreak ? 1 : 0) + rows(c.title, 2, W) + 1;
        c.paras.forEach((k) => { n += k ? rows(k, 0, W) : 1; });
      });
      return Math.max(1, Math.ceil(n / L));
    };
  }

  NS.Genko = { layout, counter, cellsOf, HEAD_NG, TAIL_NG, PAIRED };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
