if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } // 夢筆 — 地図：「画像を貼る」の画面（「新しい地図」の中）
//  自分で描いた地図や、ほかの場所で作った・ダウンロードした地図の画像を、地図そのものとして使う。
//  貼った画像の上に、町・道・国の範囲・地名を置いたり、距離を測ったりできる。
//  画像は、作品といっしょに、その人の端末にだけ保存する（どこにも送らない）。
//  「画像から陸と海を読み取る」を選ぶと、画像は保存せず、読み取った形から夢筆の地形を作る
//  （読み取りは js/mapshape.js、設定の画面は js/views/map-shape.js）。
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, icon, btn, clear } = UI;

  /** 「画像を貼る」の画面。opts.onPick(選べたか) は「作成」を押せるかどうかが変わったときに呼ぶ */
  function pane(opts) {
    const E = NS.MapEngine;
    const PHOTO = NS.MapPhoto;
    const root = h('div', { class: 'mp' });
    let got = null; // { src, w, h, was } … 選んで、縮めた画像
    let pic = null; // 読み込んだ画像そのもの（陸と海の読み取りに使う）
    let nameTouched = false;
    let busy = false;
    const ready = () => !!got && (!reading() || !!shape.mask());
    const tell = () => { if (opts && opts.onPick) opts.onPick(ready()); };

    // ── 使い方（そのまま貼る／陸と海を読み取る） ──
    const mkUse = (value, label, hint) => {
      const input = h('input', { type: 'radio', name: 'mp-use', value });
      const el = h('label', { class: 'check mp-use' }, input, h('span', null, h('span', null, label), h('span', { class: 'small muted mp-hint' }, hint)));
      input.addEventListener('change', () => { if (input.checked) switchUse(); });
      return { el, input };
    };
    const useKeep = mkUse('keep', '画像をそのまま地図にする', '絵はそのまま。上に町・道・国の範囲・地名を置けます');
    const useRead = mkUse('read', '画像から陸と海を読み取る', '絵は残さず、夢筆の地形（海岸・山・森）に作り変えます');
    useKeep.input.checked = true;
    const reading = () => useRead.input.checked;

    const file = h('input', { type: 'file', accept: PHOTO.TYPES.join(','), class: 'visually-hidden', id: 'mp-file' });
    const name = h('input', { class: 'input', type: 'text', value: '貼った地図', maxlength: 60 });
    name.addEventListener('input', () => { nameTouched = true; });
    const palette = h('select', { class: 'input' }, Object.keys(E.PALETTES).map((k) => h('option', { value: k, selected: k === 'parchment' }, E.PALETTES[k].label)));
    const kmCell = h('input', { class: 'input', type: 'number', min: '0.1', max: '500', step: '0.1', value: '4', inputmode: 'decimal' });
    const climate = h('select', { class: 'input' }, Object.keys(E.CLIMATES).filter((k) => k !== 'world').map((k) => h('option', { value: k, selected: k === 'temperate' }, E.CLIMATES[k].label)));
    const addTowns = h('input', { type: 'checkbox' });
    const readMore = h('div', { class: 'stack' },
      UI.field('気候', climate, '地面の塗り分け（森・雪・砂漠・密林）と、木の種類が変わります'),
      h('label', { class: 'check' }, addTowns, h('span', null, '町と道も自分で置く（仮の地名つき。あとで名前を変えられます）')));

    const shot = h('canvas', { class: 'mp-shot', width: 320, height: 200 });
    const shotLabel = h('p', { class: 'muted small' }, '貼る画像');
    const shotWrap = h('div', { class: 'mp-shot-wrap' }, shot, shotLabel);
    // 読み取りの部品は、見本の canvas を作ったあとで（作るときに一度、見本を描き直すため）
    const shape = NS.MapShapePane.part({ onChange: () => { draw(); tell(); } });
    const about = h('p', { class: 'small muted mp-about' }, 'PNG・JPEG・WebP の画像を選んでください。');
    const pickBtn = btn('画像を選ぶ', { icon: 'image', onClick: () => file.click() });

    function draw() {
      if (reading()) { shape.paint(shot); return; }
      const g = shot.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#efe9da';
      g.fillRect(0, 0, shot.width, shot.height);
      if (!got) return;
      const want = got.src;
      PHOTO.load(want).then((img) => {
        // 読んでいる間に、ほかの画像を選んでいたら捨てる
        if (!got || got.src !== want) return;
        const k = Math.min(shot.width / got.w, shot.height / got.h);
        const w = got.w * k;
        const hh = got.h * k;
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, (shot.width - w) / 2, (shot.height - hh) / 2, w, hh);
      }, () => {});
    }

    /** 「そのまま貼る」と「読み取る」を切り替える */
    function switchUse() {
      const read = reading();
      shape.el.hidden = !read;
      readMore.hidden = !read;
      keepNote.hidden = read;
      readNote.hidden = !read;
      paletteField.hidden = read;
      shotLabel.textContent = read ? '読み取った形（緑＝陸・青＝海）' : '貼る画像';
      draw();
      tell();
    }

    const say = (text, bad) => {
      about.textContent = text;
      about.classList.toggle('mp-bad', !!bad);
    };

    file.addEventListener('change', async () => {
      const f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      if (busy) return;
      busy = true;
      pickBtn.disabled = true;
      say('画像を読んでいます…');
      try {
        const out = await PHOTO.fromFile(f);
        got = out;
        const grid = PHOTO.gridFor(out.w, out.h);
        const shrunk = out.was.w !== out.w || out.was.h !== out.h;
        say(`${out.was.w}×${out.was.h} の画像です。${shrunk ? `保存のために ${out.w}×${out.h} まで縮めました。` : ''}この形に合わせて、${grid.gw}×${grid.gh} マスの地図を作ります。`);
        if (!nameTouched) {
          const base = String(f.name || '').replace(/\.[^.]+$/, '').trim().slice(0, 40);
          if (base) { name.value = base; }
        }
        // 陸と海の読み取りにも、同じ画像を渡す
        pic = await PHOTO.load(out.src).catch(() => null);
        if (pic) shape.setSource(pic, out.w, out.h, grid.gw, grid.gh);
        draw();
      } catch (e) {
        got = null; pic = null;
        shape.setSource(null, 0, 0, 0, 0);
        say(String((e && e.message) || e) || '画像を読めませんでした。', true);
        draw();
      }
      busy = false;
      pickBtn.disabled = false;
      tell();
    });

    const paletteField = UI.field('配色（画像のまわりの色）', palette, '画像が地図いっぱいでないとき、余りの所に出る色です');
    const keepNote = h('div', { class: 'stack' },
      h('p', { class: 'small muted' }, '画像は、作品といっしょに、あなたの端末にだけ保存します。どこにも送りません。人が作った地図を貼るときは、使ってよいかを確かめてください。'),
      h('p', { class: 'small muted' }, '画像を貼ったあとも、「地図の設定」から濃さを変えたり、入れ替えたり、取りはずしたりできます。'));
    const readNote = h('div', { class: 'stack' },
      h('p', { class: 'small muted' }, '読み取るときは、画像そのものは保存しません。読み取った陸と海の形だけを使って、夢筆の地図を作ります。'),
      h('p', { class: 'small muted' }, '作ったあとは、ふつうの地図と同じように、陸を足したり削ったり、町・道・国の範囲・地名を置いたりできます。'));
    readNote.hidden = true;
    shape.el.hidden = true;
    readMore.hidden = true;
    root.append(
      h('div', { class: 'stack mp-lead' },
        h('p', { class: 'small' }, '自分で描いた地図や、ほかの場所で作った地図の画像を使います。絵をそのまま地図にするか、絵から陸と海の形を読み取って、夢筆の地形に作り変えるかを選べます。'),
        h('div', { class: 'row mp-pick' }, pickBtn, file),
        about,
        h('div', { class: 'stack mp-uses' }, useKeep.el, useRead.el)),
      shotWrap,
      h('div', { class: 'stack mp-form' },
        UI.field('地図の名前', name),
        paletteField,
        UI.field('1マスの距離（km）', kmCell, '距離を測るときに使います。あとから「地図の設定」で変えられます'),
        shape.el, readMore, keepNote, readNote));
    draw();
    // 見本をタップしたら、その場所の色を海にする（色で分けるとき）
    const tap = (ev) => {
      if (!reading()) return;
      const pt = ev.changedTouches ? ev.changedTouches[0] : ev;
      if (shape.pickAt(shot, pt.clientX, pt.clientY)) ev.preventDefault();
    };
    shot.addEventListener('click', tap);

    return {
      el: root,
      chosen: ready,
      busy: () => busy,
      stop: () => { shape.stop(); },
      /** 貼った画像の地図、または読み取った形の地図を作る */
      create() {
        if (!ready()) return null;
        const grid = PHOTO.gridFor(got.w, got.h);
        if (reading()) {
          // 読み取った陸と海の形から、夢筆の地形を作る（画像そのものは入れない）
          const g = shape.grid();
          const m2 = E.newMap(name.value.trim() || '読み取った地図', {
            preset: 'continent', grid: [g.gw, g.gh], landMask: shape.mask(), palette: palette.value, climate: climate.value,
            biome: true, stamps: true, rivers: true, towns: addTowns.checked, names: addTowns.checked,
            countries: false, landmarks: addTowns.checked,
          });
          const km2 = Number(kmCell.value);
          m2.style.kmPerCell = km2 > 0 ? Math.round(km2 * 100) / 100 : 4;
          return m2;
        }
        const m = E.newMap(name.value.trim() || '貼った地図', {
          preset: 'land', grid: [grid.gw, grid.gh], palette: palette.value,
          biome: false, stamps: false, rivers: false, towns: false, names: false, countries: false, landmarks: false, compass: false,
        });
        m.photo = { src: got.src, w: got.w, h: got.h };
        const km = Number(kmCell.value);
        m.style.kmPerCell = km > 0 ? Math.round(km * 100) / 100 : 4;
        // 貼った画像がよく見えるように、紙の質感と角の暗がりは切っておく（「地図の設定」で戻せる）
        m.style.texture = false;
        m.style.vignette = false;
        m.style.title = 'none';
        return m;
      },
    };
  }

  NS.MapPhotoPane = { pane };
})(window.Tsuzuri = window.Tsuzuri || {});
