if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } // 夢筆 — 地図：「現実の世界から作る」の画面（「新しい地図」の中）
//  1. 場所を選ぶ（名前でさがす・よく使う場所・地域ごとの一覧）
//  2. 形の見本を見て、入れるものを選び、作る
// 形・高さ・地名のデータ（data/realmap.bin）と、地図にする部品（js/realmap.js）は、この画面を開いたときに、はじめて読み込む。
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, icon, btn, clear } = UI;

  const FILE = 'js/realmap.js';
  let ready = null;
  function load() {
    if (NS.RealMap && NS.RealMap.loaded()) return Promise.resolve();
    if (!ready) {
      ready = (async () => {
        if (!NS.RealMap) {
          // 1ファイル版（file:// では import() でファイルを読めない）は、部品を中に持っている（tools/build.mjs）
          if (typeof globalThis.__tsuzuriRealMap === 'function') globalThis.__tsuzuriRealMap();
          else await import(new URL(FILE, location.href).href + (NS.VERSION ? '?v=' + NS.VERSION.id : ''));
        }
        await NS.RealMap.load();
      })().catch((e) => { ready = null; throw e; });
    }
    return ready;
  }

  const QUICK = ['c:JPN', 'world', 'a:eu', 'a:as', 'c:USA', 'c:GBR', 'c:FRA', 'c:ITA', 'c:CHN', 'p:01', 'p:13', 'p:26', 'p:47'];
  /** 50音で並べる所（国と島）。日本・大陸は、決まった順（北から・大きい方から）のまま */
  const BY_KANA = new Set(['as', 'eu', 'af', 'na', 'sa', 'oc', 'wi', 'ji']);
  const kanaSort = (l) => { const k = (o) => NS.RealMap.norm(o.kana || o.name); return l.slice().sort((a, b) => (k(a) < k(b) ? -1 : k(a) > k(b) ? 1 : 0)); };
  /** 画面を描く間を1回あける（隠れた画面では requestAnimationFrame が来ないので、時間でも進む） */
  const breathe = () => new Promise((r) => { let done = false; const go = () => { if (!done) { done = true; setTimeout(r, 0); } }; requestAnimationFrame(go); setTimeout(go, 60); });

  /** 「現実の世界から作る」の画面。opts.onPick(選ばれているか) は「作成」を押せるかどうかが変わったときに呼ぶ */
  function pane(opts) {
    const E = NS.MapEngine;
    const root = h('div', { class: 'rm' });
    let chosen = null; let gone = false; let busy = false; let nameTouched = false; let paletteTouched = false;
    const tell = () => { if (opts && opts.onPick) opts.onPick(!!chosen); };

    // ───── 1. 場所を選ぶ ─────
    const find = h('input', { type: 'search', class: 'input rm-find', placeholder: '例：フランス、北海道、ハワイ', autocomplete: 'off', enterkeyhint: 'search', maxlength: 40, 'aria-label': '国・都道府県・島の名前でさがす' });
    const results = h('div', { class: 'rm-results' });
    const count = h('p', { class: 'visually-hidden', role: 'status' });
    const placeBtn = (it, note) => h('button', { type: 'button', class: 'chip rm-place', 'data-place': it.id, onclick: () => pick(it) }, it.name, note ? h('span', { class: 'rm-place-note' }, note) : null);
    const groupName = (it) => (NS.RealMap.GROUPS.find(([g]) => g === it.g) || [])[1] || '';
    function browse() {
      const R = NS.RealMap;
      clear(results);
      results.appendChild(h('h3', { class: 'rm-h' }, 'よく使う場所'));
      results.appendChild(h('div', { class: 'chips' }, QUICK.map((id) => R.item(id)).filter(Boolean).map((it) => placeBtn(it))));
      results.appendChild(h('h3', { class: 'rm-h' }, '地域からさがす'));
      R.GROUPS.forEach(([g, title]) => {
        const l = BY_KANA.has(g) ? kanaSort(R.list(g)) : R.list(g);
        const box = h('div', { class: 'chips' });
        const d = h('details', { class: 'rm-group', 'data-group': g }, h('summary', null, h('span', null, title), h('span', { class: 'rm-count' }, NS.UI.tf('{n}か所', { n: l.length }))), box);
        d.addEventListener('toggle', () => { if (d.open && !box.firstChild) UI.append(box, l.map((it) => placeBtn(it))); });
        results.appendChild(d);
      });
    }
    function searchNow() {
      const R = NS.RealMap; const q = find.value.trim();
      if (!q) { browse(); count.textContent = ''; return; }
      const l = R.search(q, 24); const near = R.byTown(q, 6, !!l.length).filter((t) => !l.includes(t.item)); // 場所が見つかったときは、同じ名前の町だけ
      clear(results);
      if (l.length) results.appendChild(h('div', { class: 'chips' }, l.map((it) => placeBtn(it, groupName(it)))));
      if (near.length) {
        results.appendChild(h('h3', { class: 'rm-h' }, '町の名前から'));
        results.appendChild(h('div', { class: 'chips' }, near.map((t) => placeBtn(t.item, t.town + 'のある所'))));
      }
      if (!l.length && !near.length) results.appendChild(h('p', { class: 'rm-none' }, `「${q}」は見つかりませんでした。国・都道府県・島・大陸の名前で、さがせます。`));
      count.textContent = l.length + near.length ? NS.UI.tf('{n}か所 見つかりました', { n: l.length + near.length }) : NS.UI.tf('見つかりませんでした');
    }
    find.addEventListener('input', UI.debounce(searchNow, 120));
    find.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
      e.preventDefault(); searchNow();
      const first = results.querySelector('.rm-place'); // いちばん合うものへ（そのまま Enter で選べる）
      if (find.value.trim() && first) first.focus();
    });
    const choose = h('div', { class: 'rm-choose' },
      h('h3', { class: 'rm-title', id: 'rm-title-1' }, 'どこの地図にしますか？'),
      h('p', { class: 'rm-lead' }, '国・都道府県・島・大陸を選ぶと、本当の形の地図ができます。地名・国境・地形は、あとから自由に直せます。'),
      h('label', { class: 'rm-findbox' }, icon('search', 18), find), count, results);

    // ───── 2. 見本を見て、入れるものを選ぶ ─────
    const title = h('h3', { class: 'rm-title', tabindex: -1 });
    const canvas = h('canvas', { class: 'gen-preview rm-sketch', width: 600, height: 400, role: 'img' });
    const name = h('input', { class: 'input', type: 'text', maxlength: 60 });
    name.addEventListener('input', () => { nameTouched = true; });
    const palette = h('select', { class: 'input' }, Object.keys(E.PALETTES).map((k) => h('option', { value: k }, E.PALETTES[k].label)));
    const check = (key, label) => { const el = h('input', { type: 'checkbox', 'data-opt': key }); const row = h('label', { class: 'check rm-check' }, el, label); return { key, el, row }; };
    const C = [check('around', 'まわりの国や島も描く'), check('rivers', '川と湖'), check('borders', '国境と、国の名前'), check('prefs', '都道府県の境と名前'), check('towns', '町の名前'), check('names', '山・海・島の名前')];
    const by = Object.fromEntries(C.map((c) => [c.key, c]));
    const WORDS = ['borders', 'prefs', 'towns', 'names']; // 「形だけ」のときに外すもの
    let plain = false; let kept = null;
    const kinds = h('div', { class: 'rm-kinds', role: 'radiogroup', 'aria-label': '地名を入れるか' });
    const kindBtn = (v, t, d) => h('button', { type: 'button', class: 'rm-kind', role: 'radio', 'data-plain': String(v), onclick: () => setPlain(v) }, h('b', null, t), h('span', null, d));
    UI.append(kinds, [kindBtn(false, '地名も入れる', '国や町の名前が、はじめから入ります'), kindBtn(true, '形だけにする', '名前は自分で付けていきます')]);
    kinds.addEventListener('keydown', (e) => { if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) { e.preventDefault(); setPlain(!plain); kinds.querySelector('[aria-checked="true"]').focus(); } });
    const progress = h('div', { class: 'rm-progress', role: 'status', hidden: true }, h('span', { class: 'rm-progress-text' }), h('div', { class: 'rm-bar' }, h('i')));
    const values = () => Object.fromEntries(C.map((c) => [c.key, c.el.checked && !c.row.hidden]));
    let info = null; // いまの見本（場所と「まわりの国や島」が同じなら、使い回す）

    function syncPlain() {
      kinds.querySelectorAll('.rm-kind').forEach((b) => { const on = b.dataset.plain === String(plain); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; b.classList.toggle('active', on); });
      const jp = chosen && ['japan', 'jregion', 'pref'].includes(chosen.kind); const world = chosen && chosen.kind === 'world';
      by.around.row.hidden = !!world;
      WORDS.forEach((k) => { by[k].row.hidden = plain; });
      if (!jp) by.prefs.row.hidden = true;
      if (!plain) by.borders.row.hidden = !!(info && !info.borders.length && !world);
    }
    function setPlain(v) {
      if (plain === v) return;
      plain = v;
      if (plain) { kept = values(); WORDS.forEach((k) => { by[k].el.checked = false; }); } else if (kept) WORDS.forEach((k) => { by[k].el.checked = kept[k]; });
      syncPlain(); draw();
    }
    C.forEach((c) => c.el.addEventListener('change', () => draw()));
    palette.addEventListener('change', () => { paletteTouched = true; draw(); });

    /** 形の見本を描く */
    function draw() {
      if (!chosen) return;
      const o = values(); const key = chosen.id + (o.around ? '+' : '-');
      if (!info || info.key !== key) info = Object.assign(NS.RealMap.sketch(chosen.id, { around: o.around }), { key });
      const s = info;
      const pl = E.PALETTES[palette.value] || E.PALETTES.teal; const rgb = (c, a) => (a == null ? `rgb(${c.join(',')})` : `rgba(${c.join(',')},${a})`);
      const W = 600; const k = W / s.w; const H = Math.round(s.h * k);
      if (canvas.height !== H) canvas.height = H;
      const c = canvas.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0);
      c.fillStyle = rgb(pl.deep); c.fillRect(0, 0, W, H);
      c.lineJoin = 'round'; c.lineCap = 'round';
      const path = (p, close) => { c.moveTo(p[0] * k, p[1] * k); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i] * k, p[i + 1] * k); if (close) c.closePath(); };
      // 岸の外側の、うすい海
      c.strokeStyle = rgb(pl.shallow, 0.55); c.lineWidth = 14; c.beginPath(); s.coasts.forEach((p) => path(p)); c.stroke();
      c.strokeStyle = rgb(pl.shallow); c.lineWidth = 6; c.stroke();
      const land = pl.ramp[0][1]; const dim = land.map((v, i) => Math.round(v * 0.62 + pl.deep[i] * 0.38));
      s.rings.forEach((r) => { c.fillStyle = rgb(r.t || s.world ? land : dim); if (!r.c) { c.fillRect(0, 0, W, H); return; } c.beginPath(); path(r.c, true); c.fill(); });
      if (o.rivers) {
        c.fillStyle = rgb(pl.shallow); s.lakes.forEach((p) => { c.beginPath(); path(p, true); c.fill(); });
        c.strokeStyle = rgb(pl.shallow); c.lineWidth = 1.4; c.beginPath(); s.rivers.forEach((p) => path(p)); c.stroke();
      }
      c.strokeStyle = rgb(pl.coast); c.lineWidth = 1.3; c.beginPath(); s.coasts.forEach((p) => path(p)); c.stroke();
      const dash = (l, col, w) => { if (!l.length) return; c.save(); c.setLineDash([5, 4]); c.strokeStyle = col; c.lineWidth = w; c.beginPath(); l.forEach((p) => path(p)); c.stroke(); c.restore(); };
      if (o.prefs) dash(s.prefs, pl.border, 1.1);
      if (o.borders) dash(s.borders, pl.border, 1.8);
      if (o.towns) s.towns.forEach((t) => { c.beginPath(); c.arc(t.x * k, t.y * k, t.cap ? 5 : 3, 0, 7); c.fillStyle = t.cap ? pl.border : pl.ink; c.fill(); c.lineWidth = 1.4; c.strokeStyle = '#fff'; c.stroke(); });
      canvas.setAttribute('aria-label', chosen.name + 'の形の見本');
      syncPlain();
    }

    const form = h('div', { class: 'gen-dialog rm-form' },
      h('div', { class: 'stack' }, kinds,
        h('div', { class: 'rm-checks', role: 'group', 'aria-label': '地図に入れるもの' }, C.map((c) => c.row)),
        h('div', { class: 'grid-2' }, UI.field('地図の名前', name), UI.field('配色', palette))),
      h('div', { class: 'gen-preview-wrap' }, canvas, h('p', { class: 'rm-cap' }, '形の見本です。できあがりの地図には、山や森なども入ります。'), progress));
    const settle = h('div', { class: 'rm-settle' },
      h('div', { class: 'rm-head' }, btn('場所を選び直す', { icon: 'left', small: true, ghost: true, class: 'rm-back', onClick: back }), title),
      form,
      h('p', { class: 'rm-src' }, '海岸線・国境・地名は、公開されている世界地図のデータ（Natural Earth）などを、物語の地図用に簡単にしたものです。国境は日本から見たもので、正式な地図ではありません。'));

    function pick(it) {
      if (busy) return;
      chosen = it; info = null; plain = false; kept = null;
      const d = NS.RealMap.defaults(it); C.forEach((c) => { c.el.checked = !!d[c.key]; c.row.hidden = false; });
      title.textContent = it.name;
      if (!nameTouched) name.value = it.kind === 'world' ? '世界地図' : it.name;
      if (!paletteTouched) palette.value = it.kind === 'world' ? 'watercolor' : 'teal';
      clear(root).appendChild(settle);
      draw(); tell();
      const sc = root.closest('.modal-body'); if (sc) sc.scrollTop = 0;
      title.focus({ preventScroll: true });
    }
    function back() {
      if (busy) return;
      const was = chosen; chosen = null; tell();
      clear(root).appendChild(choose);
      const b = was && results.querySelector(`[data-place="${CSS.escape(was.id)}"]`); if (b) b.focus();
    }

    // ───── 読み込み ─────
    function start() {
      clear(root).appendChild(h('div', { class: 'rm-wait', role: 'status' }, h('span', { class: 'spinner' }), '世界の形を読み込んでいます…（はじめの1回だけ・約1MB）'));
      load().then(async () => { if (gone) return; browse(); clear(root).appendChild(choose); }, (e) => {
        console.warn(e); if (gone) return;
        clear(root).appendChild(h('div', { class: 'rm-wait' }, h('p', null, '世界の形を読み込めませんでした。通信できる所で、もう一度お試しください。'), btn('もう一度', { icon: 'rotate', onClick: start })));
      });
    }

    /** 選んだ場所の地図を作る。作れたら地図を返す（やめたとき・作れなかったときは null） */
    async function create() {
      if (!chosen || busy) return null;
      busy = true; root.classList.add('rm-busy'); progress.hidden = false;
      const text = progress.querySelector('.rm-progress-text'); const bar = progress.querySelector('.rm-bar > i');
      const say = (what, f) => { text.textContent = what + 'を描いています…'; bar.style.width = Math.round(8 + f * 92) + '%'; };
      say('海岸線', 0); progress.scrollIntoView({ block: 'nearest' });
      let m = null;
      try {
        await breathe();
        m = await NS.RealMap.makeSoftly(chosen.id, Object.assign(values(), { palette: palette.value }), { wait: breathe, say, stop: () => gone });
        if (m) m.name = name.value.trim() || chosen.name;
      } catch (e) {
        console.error(e); UI.toast('地図を作れませんでした。もう一度お試しください', 'error');
      }
      busy = false; root.classList.remove('rm-busy'); progress.hidden = true;
      return gone ? null : m;
    }

    start();
    return { el: root, create, stop() { gone = true; }, chosen: () => chosen, busy: () => busy };
  }

  NS.MapReal = { pane, load };
})(window.Tsuzuri = window.Tsuzuri || {});
