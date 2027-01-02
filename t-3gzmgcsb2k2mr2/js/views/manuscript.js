if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 原稿用紙・応募書式での印刷（画面）
 * 書式を選ぶと、実際の割り付けを見ながら印刷（PDF 保存）できる。
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, btn, clear, toast } = UI;
  const G = NS.Genko;

  const FORMATS = {
    genko: { label: '原稿用紙（20字×20行・マス目つき）', chars: 20, lines: 20, grid: true, hashira: true },
    a4_40x30: { label: 'A4横・40字×30行（応募でよくある書式）', chars: 40, lines: 30, grid: false },
    a4_42x34: { label: 'A4横・42字×34行', chars: 42, lines: 34, grid: false },
    custom: { label: '字数と行数を指定する', chars: 30, lines: 40, grid: false },
  };
  const PREF = Object.assign({ format: 'genko', chars: 30, lines: 40, grid: false, title: true, chapterTitles: true, pageBreak: false, ruby: 'drop', range: '*' }, UI.lsGet('tsuzuri.genkoPref', {}));
  const savePref = () => UI.lsSet('tsuzuri.genkoPref', PREF);

  // A4 横（mm）
  const PAGE = { w: 297, h: 210, mx: 14, top: 12, bottom: 18 };

  function geometry(f) {
    const usableW = PAGE.w - PAGE.mx * 2;
    const usableH = PAGE.h - PAGE.top - PAGE.bottom;
    const cols = f.lines + (f.hashira ? 1 : 0);
    let cell;
    let pitch;
    if (f.grid) {
      cell = Math.min(usableH / f.chars, usableW / (cols * 1.45));
      pitch = cell * 1.45;
    } else {
      cell = Math.min(usableH / f.chars, usableW / (cols * 1.5));
      pitch = Math.min(usableW / cols, cell * 2.1);
    }
    const bodyW = pitch * cols;
    const bodyH = cell * f.chars;
    return { cell, pitch, bodyW, bodyH, right: (PAGE.w - bodyW) / 2, top: PAGE.top + (usableH - bodyH) / 2 };
  }

  function currentFormat() {
    const base = FORMATS[PREF.format] || FORMATS.genko;
    if (PREF.format !== 'custom') return base;
    return Object.assign({}, base, { chars: clampInt(PREF.chars, 10, 60), lines: clampInt(PREF.lines, 5, 60), grid: !!PREF.grid });
  }
  function clampInt(v, a, b) { return Math.max(a, Math.min(b, Math.round(+v || a))); }

  function mm(v) { return v.toFixed(3) + 'mm'; }

  // 続けて並べれば、1字がちょうど1マスになる字（かな・漢字・全角の記号）。長い作品でも軽いように、これは続けて1つの文字列にする。
  // 「…」「―」や半角の英数字などは、字体によって幅が変わるので、1つずつマスに入れる
  const FULL = /[\u3000-\u3002\u3005-\u3011\u3014\u3015\u3041-\u3096\u309d\u309e\u30a1-\u30fe\u3400-\u9fff\uf900-\ufaff\uff01-\uff5d]/;
  function fillLine(el, ln) {
    const cells = ln.hang ? ln.cells.concat([Object.assign({ hang: true }, ln.hang)]) : ln.cells;
    let last = cells.length;
    while (last > 0 && !cells[last - 1].t) last--;
    let run = '';
    const flush = () => { if (run) el.appendChild(document.createTextNode(run)); run = ''; };
    for (let k = 0; k < last; k++) {
      const c = cells[k];
      const t = c.t || '　';
      if (t.length === 1 && !c.boten && !c.hang && FULL.test(t)) { run += t; continue; }
      flush();
      const s = document.createElement('span');
      if (c.side) {
        // 横に寝かせる英文は、続きをまとめて、字の間が自然になるようにする（2字で1マス分の長さは、そのまま）
        let word = t; let n = 1;
        while (k + 1 < last && cells[k + 1].side && !cells[k + 1].hang && !cells[k + 1].boten === !c.boten) { word += cells[++k].t; n++; }
        s.className = 'gc side' + (c.boten ? ' boten' : '');
        s.style.inlineSize = `calc(var(--gc) * ${n})`;
        s.textContent = word;
        el.appendChild(s);
        continue;
      }
      // ぶら下げが2つ（「。」」など）のときは、半分の大きさで1マスに収める
      s.className = 'gc' + (c.tcy ? ' tcy' : '') + (c.boten ? ' boten' : '') + (c.hang ? ' hang' : '') + (c.two ? ' two' : '');
      s.textContent = t;
      el.appendChild(s);
    }
    flush();
  }

  /** 1枚を作る。label … ページ番号 */
  function renderPage(lines, f, g, label) {
    const page = h('div', { class: 'genko-page' + (f.grid ? ' genko-grid' : '') });
    const body = h('div', { class: 'genko-body', style: { right: mm(g.right), top: mm(g.top), height: mm(g.bodyH), width: mm(g.bodyW) } });
    body.style.setProperty('--gc', mm(g.cell));
    body.style.setProperty('--gp', mm(g.pitch));
    for (let i = 0; i < f.lines; i++) {
      if (f.hashira && i === f.lines / 2) body.appendChild(h('div', { class: 'genko-hashira' }));
      const el = h('div', { class: 'genko-line' });
      if (lines[i]) fillLine(el, lines[i]);
      body.appendChild(el);
    }
    page.append(body, h('div', { class: 'genko-no' }, label || ''));
    return page;
  }
  /** ページ番号（1枚だけのときは付けない） */
  const label = (no, total) => (total > 1 ? `${no} / ${total}` : '');

  /** ページを並べて印刷する。pages … [{ lines, no }]（lines は js/genko.js の layout の1ページ）　f … { chars, lines, grid, hashira }　name … PDF にするときのファイルの名前 */
  function print(pages, f, name) {
    const g = geometry(f);
    const root = h('div', { class: 'genko-print' });
    pages.forEach((x) => root.appendChild(renderPage(x.lines, f, g, x.no)));
    return UI.printRoot(root, ['printing', 'printing-genko'], { css: '@media print { @page { size: A4 landscape; margin: 0; } }', font: '16px "Noto Serif JP"', title: name });
  }
  /** はじめの数ページの見本（小さくして横に並べる） */
  function strip(pages, f) {
    const g = geometry(f);
    return h('div', { class: 'genko-strip' }, pages.map((x) => h('div', { class: 'genko-thumb' }, renderPage(x.lines, f, g, x.no))));
  }
  /** 見本の大きさを、枠の幅に合わせる（紙の幅は 297mm。1ページがちょうど入り、となりのページのはしが少し見える） */
  function fit(box) {
    const s = box && box.querySelector('.genko-strip');
    if (!s || !box.clientWidth) return;
    const small = Math.min(0.36, Math.max(0.18, (box.clientWidth - 36) / (297 / 25.4 * 96))).toFixed(4);
    if (s.style.getPropertyValue('--small') !== small) s.style.setProperty('--small', small);
  }

  function chaptersFor(p) {
    return PREF.range === '*' ? p.chapters : p.chapters.filter((c) => c.id === PREF.range);
  }

  function compute(p) {
    const f = currentFormat();
    const r = G.layout(chaptersFor(p), {
      chars: f.chars, lines: f.lines, title: PREF.title ? p.title : '', author: PREF.title ? NS.PenName.of(p) : '',
      chapterTitles: PREF.chapterTitles, pageBreak: PREF.pageBreak, ruby: PREF.ruby,
    });
    return { f, r };
  }

  function open() {
    const p = NS.App.project;
    if (!p) return;
    if (NS.Views.write && NS.Views.write.chapter && NS.Views.write.chapter()) {
      const cur = NS.Views.write.chapter();
      const text = NS.Views.write.getText();
      if (cur && text !== cur.body) { cur.body = text; NS.App.touch(); }
    }
    if (PREF.range !== '*' && !p.chapters.some((c) => c.id === PREF.range)) PREF.range = '*';
    const fmt = h('select', { class: 'input', 'aria-label': '書式' }, Object.keys(FORMATS).map((k) => h('option', { value: k, selected: PREF.format === k }, FORMATS[k].label)));
    const chars = h('input', { class: 'input input-num', type: 'number', min: 10, max: 60, value: PREF.chars, 'aria-label': '1行の字数' });
    const lines = h('input', { class: 'input input-num', type: 'number', min: 5, max: 60, value: PREF.lines, 'aria-label': '1枚の行数' });
    const grid = h('input', { type: 'checkbox', checked: !!PREF.grid });
    const custom = h('div', { class: 'row wrap small' }, '1行', chars, '字 ×', lines, '行', h('label', { class: 'check' }, grid, 'マス目'));
    const range = h('select', { class: 'input', 'aria-label': '印刷する範囲' }, h('option', { value: '*' }, `全話（${p.chapters.length}話）`),
      p.chapters.map((c, i) => h('option', { value: c.id, selected: PREF.range === c.id }, `${i + 1}. ${c.title || '無題'}だけ`)));
    const ruby = h('select', { class: 'input', 'aria-label': 'ルビ' }, h('option', { value: 'drop', selected: PREF.ruby === 'drop' }, 'ルビは外す（漢字だけ）'), h('option', { value: 'paren', selected: PREF.ruby === 'paren' }, 'ルビは（）で書く'));
    const chk = (key, label) => h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: !!PREF[key], onchange: (e) => { PREF[key] = e.target.checked; savePref(); update(); } }), label);
    const info = h('div', { class: 'small genko-info' });
    const prevBox = h('div', { class: 'genko-preview', tabindex: '0', role: 'img', 'aria-label': 'はじめの2枚の見本' });

    function update() {
      PREF.format = fmt.value;
      PREF.chars = clampInt(chars.value, 10, 60);
      PREF.lines = clampInt(lines.value, 5, 60);
      PREF.grid = grid.checked;
      PREF.range = range.value;
      PREF.ruby = ruby.value;
      savePref();
      custom.hidden = PREF.format !== 'custom';
      const { f, r } = compute(p);
      clear(info);
      const n400 = chaptersFor(p).reduce((a, c) => a + NS.Text.countChars(c.body), 0);
      info.append(h('strong', null, UI.tf('この書式で {n}枚', { n: r.pages.length })), h('span', { class: 'muted' }, UI.tf('（本文 {c}字・400字詰め換算 {n}枚の目安）', { c: UI.fmtNum(n400), n: Math.ceil(n400 / 400) })));
      clear(prevBox);
      prevBox.appendChild(strip(r.pages.slice(0, 2).map((lines, i) => ({ lines, no: label(i + 1, r.pages.length) })), f));
      fit(prevBox);
    }
    [fmt, chars, lines, grid, range, ruby].forEach((el) => el.addEventListener('change', update));

    UI.modal({
      title: '原稿用紙・応募書式で印刷',
      wide: true,
      body: h('div', { class: 'stack' },
        h('p', { class: 'small muted' }, '新人賞などに応募するときの書式で、縦書きに割り付けて印刷します。印刷の画面で「PDFに保存」を選ぶと PDF になります（用紙は A4 横）。'),
        h('div', { class: 'grid-2' }, UI.field('書式', fmt), UI.field('範囲', range)),
        custom,
        h('div', { class: 'grid-2' }, UI.field('ルビ', ruby), h('div', { class: 'stack-sm' }, chk('title', '題と名前を最初に入れる'), chk('chapterTitles', '話の題を入れる'), chk('pageBreak', '話ごとに新しい紙から'))),
        info,
        prevBox,
        h('p', { class: 'small muted' }, '句読点や閉じ括弧が行の頭に来るときは前の行の下にぶら下げ、開き括弧は行の終わりに置かない、2桁の数字は1マスに横に並べる、といった縦書きの決まりで割り付けます。応募先の規定（字数・行数・ページ番号など）も確かめてください。'),
        NS.PublishDialog.toPrize()),
      actions: [
        { label: 'キャンセル', ghost: true },
        { label: '印刷・PDF', primary: true, onClick: () => { setTimeout(() => doPrint(p), 80); } },
      ],
    });
    update();
    if (window.ResizeObserver) new ResizeObserver(() => fit(prevBox)).observe(prevBox); // 端末を横にしたとき
  }

  function doPrint(p) {
    const { f, r } = compute(p);
    print(r.pages.map((lines, i) => ({ lines, no: label(i + 1, r.pages.length) })), f);
    toast(`${r.pages.length}枚を印刷します`);
  }

  NS.Manuscript = { open, FORMATS, geometry, print, strip, fit };
})(window.Tsuzuri = window.Tsuzuri || {});
