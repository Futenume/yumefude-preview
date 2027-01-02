if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } // 夢筆 — 地図：貼った画像から「陸と海」を読み取る所の画面の部品（「新しい地図」の「画像を貼る」の中）
//  読み取りそのものは js/mapshape.js。読み取った形から地形を作るのは js/mapengine.js の newMap（opts.landMask）。
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, btn } = UI;

  /**
   * 読み取りの設定と、読み取った形の見本を出す部品。
   * opts.onChange() … 読み取り直したときに呼ぶ（上の画面が見本を描き直すため）
   */
  function part(opts) {
    const SH = NS.MapShape;
    const root = h('div', { class: 'ms-part stack' });
    let img = null; let iw = 0; let ih = 0; // もとの画像
    let gw = 0; let gh = 0;                 // マス目の数
    let px = null;                          // マスごとの色（RGBA）
    let mask = null;                        // 1＝陸・0＝海
    let sea = { r: 255, g: 255, b: 255 };   // 海とみなす色
    let list = null;                        // 画像の主な色（毎回数え直さない）
    // 作っている途中は、まだ呼び出し元の変数がそろっていないので知らせない
    let live = false;
    const tell = () => { if (live && opts && opts.onChange) opts.onChange(); };

    // ── 読み取り方 ──
    const mkRadio = (value, label, hint) => {
      const input = h('input', { type: 'radio', name: 'ms-how', value });
      const el = h('label', { class: 'check ms-how' }, input, h('span', null, h('span', null, label), hint ? h('span', { class: 'small muted block' }, hint) : null));
      input.addEventListener('change', () => { if (input.checked) redo(); });
      return { el, input };
    };
    const howColour = mkRadio('colour', '色で分ける', '海の色を選びます。色を塗った地図に向いています');
    const howOutline = mkRadio('outline', '線で囲まれた内側を陸にする', '白い紙にペンで描いた地図に向いています');
    howColour.input.checked = true;
    const how = () => (howOutline.input.checked ? 'outline' : 'colour');

    // ── 海の色 ──
    const swatches = h('div', { class: 'row ms-colours' });
    const tol = h('input', { type: 'range', min: '0', max: '4', step: '1', value: '2', class: 'ms-range' });
    const tolNum = h('span', { class: 'small muted ms-num' }, SH.BIAS_LABEL[2]);
    const colourBox = h('div', { class: 'stack' },
      UI.field('海の色', h('div', { class: 'stack' }, swatches, h('p', { class: 'small muted' }, '見本をタップしても、その場所の色を海にできます')), null),
      UI.field('海と陸の分かれめ', h('div', { class: 'row ms-slider' }, tol, tolNum), 'どちらかが多すぎるときに動かします'));

    // ── 線の濃さ ──
    const ink = h('input', { type: 'range', min: '0', max: '4', step: '1', value: '2', class: 'ms-range' });
    const inkNum = h('span', { class: 'small muted ms-num' }, SH.INK_LABEL[2]);
    const outlineBox = UI.field('どこまでを線とみなすか', h('div', { class: 'row ms-slider' }, ink, inkNum), '薄い線が拾えないときや、影まで線になるときに動かします');

    // ── 手直し ──
    const tidy = h('input', { type: 'checkbox', checked: true });
    const onlyBig = h('input', { type: 'checkbox' });
    const tidyBox = h('div', { class: 'stack' },
      h('label', { class: 'check' }, tidy, h('span', null, '小さな点や、文字でできた穴を消す')),
      h('label', { class: 'check' }, onlyBig, h('span', null, 'いちばん大きい陸だけ残す')));

    const note = h('p', { class: 'small muted ms-note' }, '画像を選ぶと、陸と海を読み取ります。');

    tol.addEventListener('input', () => { tolNum.textContent = SH.BIAS_LABEL[+tol.value] || ''; redo(); });
    ink.addEventListener('input', () => { inkNum.textContent = SH.INK_LABEL[+ink.value] || ''; redo(); });
    tidy.addEventListener('change', redo);
    onlyBig.addEventListener('change', redo);

    root.append(
      UI.field('読み取り方', h('div', { class: 'stack ms-hows' }, howColour.el, howOutline.el), null),
      colourBox, outlineBox, tidyBox, note);

    /** 海の色の候補を並べる */
    function fillSwatches() {
      UI.clear(swatches);
      if (!px) return;
      const show = (list || []).slice(0, 6);
      // あたりを付けた海の色を、先頭に入れる
      if (!show.some((c) => SH.gap(c.r, c.g, c.b, sea.r, sea.g, sea.b) < 0.06)) show.unshift({ r: sea.r, g: sea.g, b: sea.b, n: 0 });
      show.slice(0, 7).forEach((c) => {
        const on = SH.gap(c.r, c.g, c.b, sea.r, sea.g, sea.b) < 0.06;
        const b = h('button', {
          type: 'button', class: 'ms-sw' + (on ? ' on' : ''), 'aria-pressed': on ? 'true' : 'false',
          style: `background:rgb(${c.r},${c.g},${c.b})`, title: `R${c.r} G${c.g} B${c.b}`, 'aria-label': `この色を海にする（R${c.r} G${c.g} B${c.b}）`,
        });
        b.addEventListener('click', () => { sea = { r: c.r, g: c.g, b: c.b }; redo(); });
        swatches.append(b);
      });
    }

    /** 読み取り直す */
    function redo() {
      const colour = how() === 'colour';
      colourBox.hidden = !colour;
      outlineBox.hidden = colour;
      if (!px) { mask = null; note.textContent = NS.UI.tf('画像を選ぶと、陸と海を読み取ります。'); note.classList.remove('ms-bad'); tell(); return; }
      let m = colour ? SH.byColour(px, gw, gh, sea, SH.BIAS[+tol.value], list) : SH.byOutline(px, gw, gh, SH.INK[+ink.value]);
      const n = gw * gh;
      if (tidy.checked || onlyBig.checked) {
        m = SH.clean(m, gw, gh, { specks: tidy.checked ? Math.max(4, Math.round(n / 2200)) : 0, fill: tidy.checked ? Math.max(4, Math.round(n / 2200)) : 0, biggest: onlyBig.checked });
      }
      mask = m;
      const st = SH.stats(m, gw, gh);
      const ok = SH.usable(st);
      note.classList.toggle('ms-bad', !ok);
      note.textContent = ok
        ? `陸は全体の ${Math.round(st.ratio * 100)}％、島は ${st.islands} つ${st.lakes ? `、囲まれた水は ${st.lakes} つ` : ''}です。緑が陸、青が海です。`
        : (st.ratio >= 0.97 ? 'ほとんど陸になりました。海の色を選び直すか、「海と陸の分かれめ」を海がわへ動かしてください。'
          : 'ほとんど海になりました。海の色を選び直すか、「海と陸の分かれめ」を陸がわへ動かしてください。');
      if (!ok) mask = null;
      tell();
    }

    /** 画像を読み込む（マスごとの色を取り出し、海の色と読み取り方のあたりを付ける） */
    function setSource(image, w, hgt, cols, rows) {
      img = image; iw = w; ih = hgt; gw = cols; gh = rows;
      if (!img || !gw || !gh) { px = null; list = null; mask = null; redo(); return; }
      const cv = document.createElement('canvas');
      cv.width = gw; cv.height = gh;
      const g = cv.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, gw, gh);
      px = g.getImageData(0, 0, gw, gh).data;
      list = SH.mainColours(px, gw, gh, 8);
      sea = SH.guessSea(px, gw, gh);
      const want = SH.suggest(px, gw, gh);
      howOutline.input.checked = want === 'outline';
      howColour.input.checked = want !== 'outline';
      fillSwatches();
      redo();
    }

    /** 見本を描く（緑＝陸・青＝海。もとの絵をうっすら残す） */
    function paint(canvas) {
      const g = canvas.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#efe9da';
      g.fillRect(0, 0, canvas.width, canvas.height);
      if (!px || !gw || !gh) return;
      const cv = document.createElement('canvas');
      cv.width = gw; cv.height = gh;
      const gg = cv.getContext('2d');
      const out = gg.createImageData(gw, gh);
      const d = out.data;
      const n = gw * gh;
      for (let i = 0; i < n; i++) {
        const k = i * 4;
        const land = mask ? mask[i] : 0;
        const tint = land ? [104, 142, 78] : [58, 104, 150];
        // もとの絵を3割だけ残して、陸と海の色を重ねる
        d[k] = Math.round(px[k] * 0.3 + tint[0] * 0.7);
        d[k + 1] = Math.round(px[k + 1] * 0.3 + tint[1] * 0.7);
        d[k + 2] = Math.round(px[k + 2] * 0.3 + tint[2] * 0.7);
        d[k + 3] = 255;
      }
      gg.putImageData(out, 0, 0);
      const s = Math.min(canvas.width / gw, canvas.height / gh);
      const w = gw * s; const hh = gh * s;
      g.imageSmoothingEnabled = false;
      g.drawImage(cv, (canvas.width - w) / 2, (canvas.height - hh) / 2, w, hh);
    }

    /** 見本のどこかをタップして、その場所の色を海にする */
    function pickAt(canvas, clientX, clientY) {
      if (!px || !gw || !gh || how() !== 'colour') return false;
      const r = canvas.getBoundingClientRect();
      const s = Math.min(canvas.width / gw, canvas.height / gh);
      const w = gw * s; const hh = gh * s;
      const cx = (clientX - r.left) / r.width * canvas.width - (canvas.width - w) / 2;
      const cy = (clientY - r.top) / r.height * canvas.height - (canvas.height - hh) / 2;
      const x = Math.floor(cx / s); const y = Math.floor(cy / s);
      if (x < 0 || y < 0 || x >= gw || y >= gh) return false;
      const k = (y * gw + x) * 4;
      sea = { r: px[k], g: px[k + 1], b: px[k + 2] };
      fillSwatches();
      redo();
      return true;
    }

    redo();
    live = true;
    return {
      el: root,
      setSource,
      paint,
      pickAt,
      mask: () => mask,
      grid: () => ({ gw, gh }),
      stats: () => (mask ? SH.stats(mask, gw, gh) : null),
      stop: () => { img = null; px = null; list = null; mask = null; },
    };
  }

  NS.MapShapePane = { part };
})(window.Tsuzuri = window.Tsuzuri || {});
