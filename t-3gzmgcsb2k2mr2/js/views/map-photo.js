if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } // 夢筆 — 地図：「画像を貼る」の画面（「新しい地図」の中）
//  自分で描いた地図や、ほかの場所で作った・ダウンロードした地図の画像を、地図そのものとして使う。
//  貼った画像の上に、町・道・国の範囲・地名を置いたり、距離を測ったりできる。
//  画像は、作品といっしょに、その人の端末にだけ保存する（どこにも送らない）。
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
    let nameTouched = false;
    let busy = false;
    const tell = () => { if (opts && opts.onPick) opts.onPick(!!got); };

    const file = h('input', { type: 'file', accept: PHOTO.TYPES.join(','), class: 'visually-hidden', id: 'mp-file' });
    const name = h('input', { class: 'input', type: 'text', value: '貼った地図', maxlength: 60 });
    name.addEventListener('input', () => { nameTouched = true; });
    const palette = h('select', { class: 'input' }, Object.keys(E.PALETTES).map((k) => h('option', { value: k, selected: k === 'parchment' }, E.PALETTES[k].label)));
    const kmCell = h('input', { class: 'input', type: 'number', min: '0.1', max: '500', step: '0.1', value: '4', inputmode: 'decimal' });

    const shot = h('canvas', { class: 'mp-shot', width: 320, height: 200 });
    const shotWrap = h('div', { class: 'mp-shot-wrap' }, shot, h('p', { class: 'muted small' }, '貼る画像'));
    const about = h('p', { class: 'small muted mp-about' }, 'PNG・JPEG・WebP の画像を選んでください。');
    const pickBtn = btn('画像を選ぶ', { icon: 'image', onClick: () => file.click() });

    const draw = () => {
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
    };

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
        draw();
      } catch (e) {
        got = null;
        say(String((e && e.message) || e) || '画像を読めませんでした。', true);
        draw();
      }
      busy = false;
      pickBtn.disabled = false;
      tell();
    });

    root.append(
      h('div', { class: 'stack mp-lead' },
        h('p', { class: 'small' }, '自分で描いた地図や、ほかの場所で作った地図の画像を、地図そのものとして貼ります。貼った画像の上に、町・道・国の範囲・地名を置いたり、距離を測ったりできます。'),
        h('div', { class: 'row mp-pick' }, pickBtn, file),
        about),
      shotWrap,
      h('div', { class: 'stack mp-form' },
        UI.field('地図の名前', name),
        UI.field('配色（画像のまわりの色）', palette, '画像が地図いっぱいでないとき、余りの所に出る色です'),
        UI.field('1マスの距離（km）', kmCell, '距離を測るときに使います。あとから「地図の設定」で変えられます'),
        h('p', { class: 'small muted' }, '画像は、作品といっしょに、あなたの端末にだけ保存します。どこにも送りません。人が作った地図を貼るときは、使ってよいかを確かめてください。'),
        h('p', { class: 'small muted' }, '画像を貼ったあとも、「地図の設定」から濃さを変えたり、入れ替えたり、取りはずしたりできます。')));
    draw();

    return {
      el: root,
      chosen: () => !!got,
      busy: () => busy,
      stop: () => {},
      /** 貼った画像の地図を作る */
      create() {
        if (!got) return null;
        const grid = PHOTO.gridFor(got.w, got.h);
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
