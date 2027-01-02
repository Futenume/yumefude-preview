if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — Word（.docx）の書き出し
 * 新人賞の応募書式（A4・縦書き・40字×34行 など）に合わせた文書を作る。
 * ルビ（Word のルビ）・傍点（圏点）・縦中横（!? や2桁の数字。Text.uprightRuns）、扉（題と名前）、話ごとの改ページ。
 * ZIP は EPUB と同じ自前のもの（無圧縮）を使う。ブラウザでも Node でも動く純粋関数のみ。
 */
(function (NS) {
  'use strict';

  const clean = (s) => String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, '');
  const esc = (s) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // ルビ・傍点の書き方は本文と同じ（Text.tokenizeRuby。｜《 は「《」そのもの）
  /** 1行を、ふつうの文字・ルビ・傍点のかたまりに分ける */
  function tokens(line) {
    return NS.Text.tokenizeRuby(line).map((t) => {
      if (t.type === 'ruby') return { t: 'ruby', s: t.base, r: t.reading };
      if (t.type === 'em') return { t: 'em', s: t.text };
      return { t: 'text', s: t.text };
    });
  }

  /** 縦書きのとき、2桁の半角数字と !? などを縦中横のかたまりに分ける（1字の数字や略語は、まっすぐ置くために全角になる） */
  function tcySplit(s, vertical) {
    if (!vertical) return [{ s, tcy: false }];
    return NS.Text.uprightRuns(s, true).map((r) => ({ s: r.s, tcy: r.type === 'tcy' }));
  }

  function run(text, rPr) {
    if (!text) return '';
    return '<w:r>' + (rPr ? '<w:rPr>' + rPr + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + esc(text) + '</w:t></w:r>';
  }

  /** 本文1行を、Word の段落の中身（w:r の並び）にする */
  function lineRuns(line, o) {
    const out = [];
    let tcyId = o.tcyId || 1;
    const plain = (s, extra) => tcySplit(s, o.vertical).forEach((seg) => {
      const rp = (extra || '') + (seg.tcy ? `<w:eastAsianLayout w:id="${tcyId++}" w:vert="1" w:vertCompress="1"/>` : '');
      out.push(run(seg.s, rp));
    });
    tokens(clean(line)).forEach((tk) => {
      if (tk.t === 'text') plain(tk.s);
      else if (tk.t === 'em') {
        // 傍点は句読点・括弧などには打たない（日本語組版処理の要件、本文の表示と同じ）
        const em = `<w:em w:val="${o.vertical ? 'comma' : 'dot'}"/>`;
        let seg = '';
        let on = null;
        Array.from(tk.s).forEach((c) => {
          const k = NS.Text.takesBoten(c);
          if (on !== null && k !== on) { plain(seg, on ? em : ''); seg = ''; }
          seg += c;
          on = k;
        });
        if (seg) plain(seg, on ? em : '');
      }
      else if (o.ruby === 'paren') plain(tk.s + '（' + tk.r + '）');
      else if (o.ruby === 'none') plain(tk.s);
      else {
        const hps = Math.max(8, Math.round(o.sizeHalf / 2));
        out.push('<w:r><w:ruby><w:rubyPr><w:rubyAlign w:val="distributeSpace"/><w:hps w:val="' + hps + '"/><w:hpsRaise w:val="' + Math.round(o.sizeHalf * 0.9) + '"/><w:hpsBaseText w:val="' + o.sizeHalf + '"/><w:lid w:val="ja-JP"/></w:rubyPr>' +
          '<w:rt><w:r><w:rPr><w:sz w:val="' + hps + '"/><w:szCs w:val="' + hps + '"/></w:rPr><w:t xml:space="preserve">' + esc(tk.r) + '</w:t></w:r></w:rt>' +
          '<w:rubyBase><w:r><w:t xml:space="preserve">' + esc(tk.s) + '</w:t></w:r></w:rubyBase></w:ruby></w:r>');
      }
    });
    o.tcyId = tcyId;
    return out.join('');
  }

  const PAGE = { A4: [11906, 16838], B5: [10318, 14570] }; // 縦向きの幅・高さ（twip）

  /**
   * 用紙と字数・行数から、余白と文字の間隔を決める。
   * 縦書きは用紙を横向きにし、1行は上から下へ（用紙の高さ方向）、行は右から左へ並ぶ。
   */
  function layout(o) {
    const [pw0, ph0] = PAGE[o.paper] || PAGE.A4;
    const land = o.vertical ? o.landscape !== false : !!o.landscape;
    const pw = land ? ph0 : pw0;
    const ph = land ? pw0 : ph0;
    // 1行の長さの方向（縦書き＝用紙の高さ、横書き＝用紙の幅）
    const lineLenMax = (o.vertical ? ph : pw) - 2 * 1134; // 余白は最低20mm
    const stackMax = (o.vertical ? pw : ph) - 2 * 1134;
    // 文字の大きさ：基本10.5pt。字数が多くて入らなければ小さく（最小8pt）
    let pt = o.size || 10.5;
    const fit = lineLenMax / o.chars / 20; // 1字に使える大きさ（pt）
    if (fit < pt) pt = Math.max(8, Math.floor(fit * 2) / 2);
    const pitch = Math.min(fit, pt * 1.5); // 1字の送り（pt）
    const lineLen = Math.round(pitch * 20 * o.chars);
    const linePitch = Math.max(Math.round(pt * 20 * 1.15), Math.min(Math.round(stackMax / o.lines), Math.round(pt * 20 * 2.6)));
    const stack = linePitch * o.lines;
    // 余白は、ぴったりより少しだけ（両側で1ポイント）せまくする。ぴったりだと、端数の丸めで、最後の1字や1行が入らないソフトがある
    const mLine = Math.max(567, Math.floor(((o.vertical ? ph : pw) - lineLen) / 2) - 10);
    const mStack = Math.max(567, Math.floor(((o.vertical ? pw : ph) - stack) / 2) - 10);
    return {
      pw, ph, land, pt, sizeHalf: Math.round(pt * 2), linePitch,
      charSpace: Math.floor((pitch - pt) * 4096),
      top: o.vertical ? mLine : mStack, bottom: o.vertical ? mLine : mStack,
      left: o.vertical ? mStack : mLine, right: o.vertical ? mStack : mLine,
    };
  }

  /** 用紙の決まり。part … { front: 本文の前のページ（番号を付けない）, start: ここから番号を1にする } */
  function sectPr(L, o, part) {
    const x = part || {};
    return '<w:sectPr>' +
      (o.pageNumbers && !x.front ? '<w:footerReference w:type="default" r:id="rIdFooter"/>' : '') +
      `<w:pgSz w:w="${L.pw}" w:h="${L.ph}"${L.land ? ' w:orient="landscape"' : ''}/>` +
      `<w:pgMar w:top="${L.top}" w:right="${L.right}" w:bottom="${L.bottom}" w:left="${L.left}" w:header="567" w:footer="567" w:gutter="0"/>` +
      (x.start ? '<w:pgNumType w:start="1"/>' : '') +
      (o.vertical ? '<w:textDirection w:val="tbRl"/>' : '') +
      `<w:docGrid w:type="linesAndChars" w:linePitch="${L.linePitch}" w:charSpace="${L.charSpace}"/>` +
      '</w:sectPr>';
  }

  // 作品の言葉（Word の中の言葉の印）
  let docLang = 'ja-JP';
  function stylesXml(L, fontName) {
    const f = esc(fontName);
    const font = `<w:rFonts w:ascii="${f}" w:eastAsia="${f}" w:hAnsi="${f}" w:cs="${f}"/>`;
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
      '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:docDefaults><w:rPrDefault><w:rPr>' + font + `<w:kern w:val="2"/><w:sz w:val="${L.sizeHalf}"/><w:szCs w:val="${L.sizeHalf}"/><w:lang w:val="${docLang === 'ja-JP' ? 'en-US' : docLang}" w:eastAsia="${docLang}" w:bidi="ar-SA"/></w:rPr></w:rPrDefault>` +
      '<w:pPrDefault><w:pPr><w:widowControl w:val="0"/><w:snapToGrid w:val="1"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      // 字の大きさは「標準」のスタイルにも書く（LibreOffice は、ここに書かないと、1行の字数を12ポイントの字として数えてしまう）
      `<w:style w:type="paragraph" w:default="1" w:styleId="a"><w:name w:val="Normal"/><w:qFormat/><w:rPr><w:sz w:val="${L.sizeHalf}"/><w:szCs w:val="${L.sizeHalf}"/></w:rPr></w:style>` +
      '<w:style w:type="paragraph" w:styleId="1"><w:name w:val="heading 1"/><w:basedOn w:val="a"/><w:next w:val="a"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="a"/><w:next w:val="a"/><w:qFormat/><w:pPr><w:jc w:val="center"/></w:pPr><w:rPr><w:b/><w:sz w:val="' + Math.round(L.sizeHalf * 1.6) + '"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="a"/><w:pPr><w:jc w:val="center"/></w:pPr></w:style>' +
      '</w:styles>';
  }

  /**
   * 作品を Word 文書にする。
   * opts: { title, author, chapters（既定は全話）, vertical（既定 true）, paper（'A4'|'B5'）, chars（1行の字数）, lines（1枚の行数）,
   *         ruby（'word'＝Word のルビ｜'paren'＝（）書き｜'none'＝外す）, font（'mincho'｜'gothic'）, titlePage（扉を付ける）, chapterBreak（話ごとに改ページ）, pageNumbers, date,
   *         front（本文の前のページ。[[行…]…]。題・名前・あらすじなど。扉の代わりに使う）, frontNumbers（前のページから番号を付ける。付けないときは、本文の1ページ目が1になる）,
   *         lead（扉を付けず、本文の頭に題と名前を書く。原稿用紙と同じ書き方） }
   * 戻り値：{ data: Uint8Array, files: [名前…], layout }
   */
  function build(project, opts) {
    opts = opts || {};
    // 作品の言葉：日本語のときだけ縦書き・原稿用紙の形にできる
    const wlang = NS.WorkLang ? NS.WorkLang.of(project) : 'ja';
    docLang = NS.WorkLang ? NS.WorkLang.msLang(wlang) : 'ja-JP';
    const o = {
      vertical: opts.vertical !== false && (!NS.WorkLang || NS.WorkLang.vertical(wlang)),
      paper: opts.paper === 'B5' ? 'B5' : 'A4',
      chars: Math.max(10, Math.min(60, +opts.chars || 40)),
      lines: Math.max(5, Math.min(60, +opts.lines || 34)),
      ruby: ['word', 'paren', 'none'].includes(opts.ruby) ? opts.ruby : 'word',
      titlePage: opts.titlePage !== false,
      chapterBreak: opts.chapterBreak !== false,
      pageNumbers: opts.pageNumbers !== false,
      landscape: opts.landscape,
    };
    const L = layout(o);
    o.sizeHalf = L.sizeHalf;
    const title = clean(opts.title || project.title || '無題');
    const author = clean(opts.author != null ? opts.author : (project.author || ''));
    const chapters = (opts.chapters || project.chapters || []).filter((c) => c);
    const date = opts.date || new Date();
    const body = [];
    const para = (inner, pPr) => '<w:p>' + (pPr ? '<w:pPr>' + pPr + '</w:pPr>' : '') + inner + '</w:p>';
    const pageBreak = '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    const front = (Array.isArray(opts.front) ? opts.front : []).map((ls) => (ls.length ? ls : ['']));
    const apart = front.length > 0 && !opts.frontNumbers; // 前のページだけ、番号のない用紙にする（Word の「セクション」を分ける）
    if (front.length) {
      front.forEach((ls, i) => ls.forEach((ln, k) => {
        const end = apart && i === front.length - 1 && k === ls.length - 1;
        body.push(para(ln.trim() ? lineRuns(ln, o) : '', (i > 0 && k === 0 ? '<w:pageBreakBefore/>' : '') + (end ? sectPr(L, o, { front: true }) : '')));
      }));
      if (!apart && chapters.length) body.push(pageBreak);
    } else if (opts.lead) {
      body.push(para(lineRuns('　　　' + title, o)));
      if (author) body.push(para(run(author + '　'), '<w:jc w:val="right"/>'));
      body.push(para(''));
    } else if (o.titlePage) {
      body.push(para('', ''), para('', ''));
      body.push(para(lineRuns(title, o), '<w:pStyle w:val="Title"/>'));
      body.push(para('', ''));
      if (author) body.push(para(run(author), '<w:jc w:val="' + (o.vertical ? 'right' : 'center') + '"/>'));
      if (chapters.length) body.push(pageBreak);
    }
    chapters.forEach((c, i) => {
      if (i > 0) body.push(o.chapterBreak ? pageBreak : para('', ''));
      if (c.title) body.push(para(lineRuns(c.title, o), '<w:pStyle w:val="1"/>'), para('', ''));
      String(c.body || '').replace(/\r\n?/g, '\n').split('\n').forEach((ln) => {
        body.push(para(ln.trim() ? lineRuns(ln, o) : ''));
      });
    });
    const NSW = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    const doc = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ' + NSW + '><w:body>' + body.join('') + sectPr(L, o, { start: apart }) + '</w:body></w:document>';
    const footer = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:ftr ' + NSW + '><w:p><w:pPr><w:pStyle w:val="Footer"/><w:jc w:val="center"/></w:pPr>' +
      '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>';
    const settings = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
      '<w:defaultTabStop w:val="840"/><w:characterSpacingControl w:val="compressPunctuation"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>';
    const iso = date.toISOString().replace(/\.\d{3}Z$/, 'Z');
    const files = [
      { name: '[Content_Types].xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
        '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>' +
        (o.pageNumbers ? '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>' : '') +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>' },
      { name: '_rels/.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
        '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>' },
      { name: 'docProps/core.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        '<dc:title>' + esc(title) + '</dc:title>' + (author ? '<dc:creator>' + esc(author) + '</dc:creator>' : '') + '<dc:language>' + docLang + '</dc:language>' +
        '<dcterms:created xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:modified></cp:coreProperties>' },
      { name: 'docProps/app.xml', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>夢筆</Application></Properties>' },
      { name: 'word/_rels/document.xml.rels', data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
        '<Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>' +
        (o.pageNumbers ? '<Relationship Id="rIdFooter" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' : '') +
        '</Relationships>' },
      { name: 'word/document.xml', data: doc },
      { name: 'word/styles.xml', data: stylesXml(L, opts.fontName || (opts.font === 'gothic' ? 'ＭＳ ゴシック' : 'ＭＳ 明朝')) },
      { name: 'word/settings.xml', data: settings },
    ];
    if (o.pageNumbers) files.push({ name: 'word/footer1.xml', data: footer });
    return { data: NS.Epub.zip(files, date), files: files.map((f) => f.name), layout: L };
  }

  /** 何枚になるかの目安（行の頭の禁則などは考えない）。題・扉・話ごとの改ページは数える */
  function estimatePages(chapters, opts) {
    const chars = Math.max(10, +opts.chars || 40);
    const lines = Math.max(5, +opts.lines || 34);
    const strip = (t) => NS.Text.stripRuby(String(t || ''));
    let pages = opts.titlePage !== false ? 1 : 0;
    let used = 0;
    chapters.forEach((c, i) => {
      if (i > 0 && opts.chapterBreak !== false && used > 0) { pages += Math.ceil(used / lines); used = 0; } else if (i > 0) used += 1;
      if (c.title) used += 2;
      strip(c.body).replace(/\r\n?/g, '\n').split('\n').forEach((ln) => { used += Math.max(1, Math.ceil(ln.length / chars)); });
    });
    return pages + Math.ceil(used / lines);
  }

  NS.Docx = { build, tokens, layout, estimatePages };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
