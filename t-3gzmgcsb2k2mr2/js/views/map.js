if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 空想地図エディタ（Inkarnate / Wonderdraft 風）
 * 陸・海のブラシ、起伏、地面の質感、素材（山・木・町・城…）のスタンプと散布ブラシ、消しゴム、
 * 川・道・国境などの線（クリックでもフリーハンドでも）、領域、曲線・縦書きの文字、レイヤー、
 * 複数選択、元に戻す/やり直す、設定資料（場所）との連携、高解像度の PNG 書き出し。
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, icon, btn, clear, toast } = UI;
  const E = NS.MapEngine;
  const A = NS.Areas; // 領域（国など）の計算（js/areas.js）
  const AS = NS.MapAssets;
  const PHOTO = NS.MapPhoto; // 貼った地図の画像（js/mapphoto.js）
  const FULL = NS.MapFull; // 地図だけの横画面と、画面いっぱい（js/mapfull.js）

  const TOOLS = [
    { id: 'select', label: '選択', icon: 'cursor', key: 'v', hint: 'クリックで選択、ドラッグで移動。何もない所をドラッグで範囲選択（Shift で追加）。Delete で削除' },
    { id: 'pan', label: '移動', icon: 'hand', key: 'h', hint: 'ドラッグで地図を動かします（スペースキー・中ボタン・2本指でも可）' },
    { id: 'land', label: '陸', icon: 'brush', key: 'b', brush: true, terrain: true, hint: 'なぞった所を陸地にします。海や湖を消すときも、これでなぞります' },
    { id: 'water', label: '海・湖', icon: 'wave', key: 'n', brush: true, terrain: true, hint: 'なぞった所を海や湖にします。陸を消すときも、これでなぞります' },
    { id: 'relief', label: '起伏', icon: 'mountain', key: 'r', brush: true, terrain: true, hint: '土地を高く・低く・なだらかにします（陰影が変わります）' },
    { id: 'ground', label: '地面', icon: 'layers', key: 'g', brush: true, hint: '森の地面・砂漠・雪原・農地などの質感を塗ります' },
    { id: 'stamp', label: '素材', icon: 'tree', key: 's', hint: 'クリックした所に素材を置きます。Q/E で回転、[ ] で大きさ' },
    { id: 'scatter', label: '散布', icon: 'sparkles', key: 'f', brush: true, hint: 'なぞった所に森や山脈をまとめて描きます' },
    { id: 'erase', label: '消す', icon: 'eraser', key: 'x', brush: true, hint: 'なぞった所の素材（山・木・町など）を消します。陸は消えません。陸を消すときは「海・湖」でなぞります' },
    { id: 'path', label: '道・川', icon: 'route', key: 'l', hint: 'ドラッグでフリーハンド、クリックで点を打ってダブルクリック／Enterで確定' },
    { id: 'area', label: '領域', icon: 'polygon', key: 'a', hint: 'ドラッグで囲むか、クリックで頂点を打ち、始点をクリック／Enterで確定' },
    { id: 'label', label: '文字', icon: 'text', key: 't', hint: 'クリックした所に地名などの文字を置きます' },
    { id: 'measure', label: '距離', icon: 'ruler', key: 'm', hint: 'クリックで点を打つか、ドラッグで道をなぞると、道のりと旅の日数を表示します。ダブルクリック／Enter で終わり、Esc で消します' },
  ];

  // 旅の速さ（1日に進む距離と、1時間に進む距離）。道具の設定で変えられる
  const TRAVEL = [
    { id: 'walk', label: '徒歩', kmd: 30, kmh: 4 },
    { id: 'horse', label: '馬', kmd: 60, kmh: 10 },
    { id: 'cart', label: '馬車・隊商', kmd: 25, kmh: 4 },
    { id: 'ship', label: '帆船', kmd: 150, kmh: 7 },
  ];

  const PATH_KINDS = {
    river: { label: '川', wobble: 0.55 },
    stream: { label: '小川', wobble: 0.6 },
    highway: { label: '街道', wobble: 0.12 },
    road: { label: '道', wobble: 0.18 },
    trail: { label: '小道', wobble: 0.3 },
    rail: { label: '鉄道', wobble: 0 },
    border: { label: '国境・境界', wobble: 0.2 },
    wall: { label: '城壁・長城', wobble: 0.05 },
    route: { label: '航路', wobble: 0.08 },
  };

  const FONTS = {
    serif: { label: '明朝', family: '"Noto Serif JP", "Hiragino Mincho ProN", "Yu Mincho", serif' },
    shippori: { label: 'しっぽり明朝', family: '"Shippori Mincho", "Noto Serif JP", serif' },
    antique: { label: '古風（Zen Antique）', family: '"Zen Antique", "Noto Serif JP", serif' },
    brush: { label: '筆文字（佑字肅）', family: '"Yuji Syuku", "Noto Serif JP", serif' },
    klee: { label: '手書き（クレー）', family: '"Klee One", "Noto Sans JP", sans-serif' },
    sans: { label: 'ゴシック', family: '"Noto Sans JP", "Hiragino Sans", sans-serif' },
    dela: { label: '極太（Dela Gothic）', family: '"Dela Gothic One", "Noto Sans JP", sans-serif' },
  };

  const LABEL_STYLES = {
    region: { label: '国名', font: 'shippori', size: 30, weight: 700, spacing: 0.55, color: 'ink' },
    area: { label: '地方・領地', font: 'shippori', size: 18, weight: 600, spacing: 0.4, color: 'ink' },
    // 水の名前（海・湖・川）は、地図のならわしどおり水の色の斜体（国土地理院の図式の「傾斜体」、海外の地形図の青い italic）
    sea: { label: '海・湖', font: 'shippori', size: 20, weight: 500, spacing: 0.7, color: 'water', slant: 0.21 },
    range: { label: '山脈・森', font: 'antique', size: 15, weight: 600, spacing: 0.35, color: 'glyph' },
    river: { label: '川', font: 'serif', size: 11, weight: 500, spacing: 0.2, color: 'water', slant: 0.21 },
    city: { label: '都市', font: 'serif', size: 13, weight: 700, spacing: 0.08, color: 'ink' },
    place: { label: '小さな地名', font: 'serif', size: 10.5, weight: 500, spacing: 0.05, color: 'ink' },
    title: { label: '題字', font: 'brush', size: 40, weight: 400, spacing: 0.15, color: 'ink' },
  };
  const LABEL_COLORS = [['', '既定'], ['#3a2e24', '墨'], ['#4c7aa3', '青'], ['#8c3b2a', '赤茶'], ['#2f6b3b', '緑'], ['#6a4f9a', '紫'], ['#b8892a', '金'], ['#ffffff', '白']];
  const AREA_COLORS = ['#c8553d', '#d9a441', '#6a994e', '#3d7ea6', '#5f4b8b', '#b5838d', '#2a9d8f', '#7f5539'];

  // 道具の設定（画面を切り替えても保つ）
  const PREF = Object.assign({
    tool: 'select', brush: { size: 6, strength: 0.7 }, relief: 'raise', biome: 1,
    stamp: { a: 'castle', cat: '町・建物', s: 1, r: 0, randVar: true, randFlip: true },
    scatter: { set: 'forest', size: 22, density: 1, scale: 1 }, erase: { size: 16 },
    path: { kind: 'river', w: 1 }, area: { color: AREA_COLORS[0], opacity: 0.22 }, label: { style: 'region' },
    travel: {}, countryHeraldry: true,
  }, UI.lsGet('tsuzuri.mapPref', null) || {});
  if (!PREF.travel || typeof PREF.travel !== 'object') PREF.travel = {};
  function savePref() { UI.lsSet('tsuzuri.mapPref', PREF); }

  function P() { return NS.App.project; }

  // ───── 国などの範囲（道具「領域」・選んだ国を光らせる）：js/views/map-nation.js ─────
  const NAT = NS.MapNation.make({
    m: () => M, pref: PREF, savePref, colors: AREA_COLORS,
    era: () => (eraAt() ? String(M.map.style.era) : ''), visible: (o) => aliveAt(o, eraAt()),
    creatureName: (id) => { const c = P().entries.find((x) => x.id === id); return c ? (c.name || '生き物') + 'のすみか' : ''; },
    areaKm2: (ar) => areaKm2(ar), fmtArea: (v) => fmtArea(v), subRowKm2, scaleSig,
    view: () => curView(), fresh: pictureFresh, layerHidden: (k) => layerHidden(k), layerLocked: (k) => layerLocked(k),
    finishDraft: () => finishDraft(), renderInspector: () => renderInspector(), updateHint: () => updateHint(), draw: (v) => draw(v), setTool: (id, u) => setTool(id, u), setSheet: (v) => setSheet(v),
    pushUndo: () => pushUndo(), undo: () => undo(), range: (...a) => range(...a), countriesDialog: () => countriesDialog(),
    look: () => M.map.style.areaStyle || pal().areaStyle || 'fill', setLook: (v) => { pushUndo(); M.map.style.areaStyle = v; commit(); draw(); renderInspector(); },
    tall: (v) => sheetTall(v), center: () => { const c = viewCenter(); return [(c.cx - M.ox) / M.zoom, (c.cy - M.oy) / M.zoom]; }, changed: natChanged, clearSel: () => { M.sel = []; M.vertex = null; }, select: selectNation, newPane: newAreaPane, newBox: () => newAreaBox(), errandBox: () => errandBox(), reveal,
  });
  // ───── 拡大すると、くわしい地図に替わる（「現実の世界」から作った地図）：js/views/map-zoom.js ─────
  const ZOOM = NS.MapZoom.make({
    m: () => M, tool: () => PREF.tool, coarse: () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches,
    draw: (v) => draw(v), renderInspector: () => renderInspector(), updateHint: () => updateHint(), viewCenter: () => viewCenter(), halt: () => haltJobs(),
    hidden: (d) => { const at = eraAt(); return at ? d.map.areas.filter((a) => !aliveAt(a, at)).map((a) => a.id) : []; },
    steps: (ctx, view, opts) => renderSteps(ctx, view, opts), cap: (W, Hpx, low) => capOf(W, Hpx, low), budget: (n) => sliceBudget(n), used: (t0) => sliceUsed(t0), handOn: (ms) => handOn(ms), flush: (c) => flushCanvas(c), freeLayer: (n) => freeSliceLayer(n), sceneEnv: () => sceneEnv(),
    boost: (v) => { if (v !== undefined) pathBoost = v; return pathBoost; }, fill: () => (M.map.style.areaStyle || pal().areaStyle || 'fill') === 'fill',
  });
  // ───── 指で動かしている間・広げている間は、描いてある絵をずらす・のばすだけにする：js/views/map-glide.js ─────
  const GLIDE = NS.MapGlide.make({ m: () => M, under: (m) => ZOOM.under(m) });
  /** こまに分けている仕事を、全部やめる（見せている地図を入れ替える前に） */
  function haltJobs() {
    cancelSceneJob(); cancelViewJob();
    stopJob();
    if (M.detailJob) { M.detailJob.cancel = true; M.detailJob = null; }
    clearTimeout(M.detailTimer); clearTimeout(M.sceneTimer); clearTimeout(M.prepTimer); M.detailTimer = 0; M.sceneTimer = 0; M.prepTimer = 0;
  }
  /** 小マスの上から y 番目の行の、小マス1つの広さ（km²）。世界地図（と切り出した地図）は、緯度で東西が縮む */
  function subRowKm2() {
    const m = M.map; const g = geoOf(m); const kc = (m.style.kmPerCell || 4) / A.SUB; const px = m.cell / A.SUB;
    const cts = g ? Math.cos(g.ts * Math.PI / 180) : 1;
    return (y) => kc * kc * (g ? Math.cos(E.geoAt(m, g, 0, (y + 0.5) * px)[1] * Math.PI / 180) / cts : 1);
  }
  function scaleSig() { const m = M.map; return [m.style.kmPerCell, m.style.world, m.style.grid, m.region ? JSON.stringify(m.region.geo || 0) : ''].join('|'); }
  /** 画面に出ている地図の絵が、いまの中身どおりか */
  function pictureFresh() {
    if (M.shown === 'scene') return !M.sceneDirty;
    const V = M.vcache;
    return M.shown === 'view' && !!V && V.key === liveKey(curView()) + '|' + (M.contentRev || 0) + '|' + (M.terrainView || 0);
  }
  /** 国の範囲を直した：新しい絵ができるまでは、前の絵を見せておく（一度に描き直して止まらないように。なぞった所の色は、上に重ねてある） */
  function natChanged() {
    commit();
    draw();
    M.sceneStandIn = true;
    if (M.vcache && M.vcache.view) M.vcache.rev = M.contentRev;
  }
  function selectNation(key) {
    const a = M.map.areas.find((x) => A.keyOf(x) === key && aliveAt(x, eraAt())) || M.map.areas.find((x) => A.keyOf(x) === key);
    M.sel = a ? [{ k: 'area', id: a.id }] : [];
    M.vertex = null;
    renderInspector();
    draw(true);
  }
  /** 地図の範囲 b（x0, y0, x1, y1）が見える所に来るよう、地図を動かす（もう見えていれば、そのまま。大きすぎれば引き、小さすぎれば寄る） */
  function reveal(b) {
    const vh = viewCenter().cy * 2; const pad = 18;
    const w = Math.max(1, b[2] - b[0]); const hh = Math.max(1, b[3] - b[1]);
    const x0 = M.ox + b[0] * M.zoom; const y0 = M.oy + b[1] * M.zoom;
    const small = Math.max(w, hh) * M.zoom < 56;
    if (!small && x0 >= 0 && y0 >= 0 && x0 + w * M.zoom <= M.cw && y0 + hh * M.zoom <= vh) return;
    const fitZ = Math.min((M.cw - pad * 2) / w, (vh - pad * 2) / hh);
    M.zoom = clamp(small ? Math.min(fitZ, 90 / Math.max(w, hh)) : Math.min(M.zoom, fitZ), 0.1, 16);
    centerOn((b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
  }
  /**
   * 色調（地図全体のフィルター）：画面では地図のキャンバスに SVG の色の行列をかけ、書き出しでは画素に同じ計算をする
   */
  function applyScreenGrade() {
    if (!M || !M.canvas || !M.map) return;
    const g = M.map.style && M.map.style.grade;
    if (!g || E.gradeIsNone(g)) { M.canvas.style.filter = ''; return; }
    let svg = document.getElementById('tsuzuri-grade-defs');
    if (!svg) {
      const NSV = 'http://www.w3.org/2000/svg';
      svg = document.createElementNS(NSV, 'svg');
      svg.setAttribute('id', 'tsuzuri-grade-defs');
      svg.setAttribute('width', '0');
      svg.setAttribute('height', '0');
      svg.setAttribute('aria-hidden', 'true');
      svg.style.position = 'absolute';
      const f = document.createElementNS(NSV, 'filter');
      f.setAttribute('id', 'tsuzuri-map-grade');
      f.setAttribute('color-interpolation-filters', 'sRGB');
      const cm = document.createElementNS(NSV, 'feColorMatrix');
      cm.setAttribute('type', 'matrix');
      f.appendChild(cm);
      svg.appendChild(f);
      document.body.appendChild(svg);
    }
    svg.querySelector('feColorMatrix').setAttribute('values', E.gradeMatrix(g).map((v) => Math.round(v * 10000) / 10000).join(' '));
    M.canvas.style.filter = 'url(#tsuzuri-map-grade)';
  }

  /** 山・丘・木の素材は、地図の「山・森の大きさ」に合わせて置く（世界地図は小さく） */
  function natScale(aid) {
    const a = AS.BY_ID[aid];
    return a && (a.cat === '山・丘' || a.cat === '木・植物') && M && M.map ? E.symbolScale(M.map) : 1;
  }
  /**
   * 舞台（設定資料 › 世界観ルール › 舞台）の惑星。世界地図の縮尺（横幅＝赤道一周）と気候を合わせるのに使う。
   * 舞台を決めていない・宇宙が舞台のときは null。
   */
  function stagePlanet() {
    const W = NS.WorldRules;
    const raw = P() && P().rules && P().rules.setting;
    if (!W || !W.normSetting || !raw || !raw.kind) return null;
    const st = W.normSetting(raw);
    if (!st.kind || st.kind === 'space') return null;
    const other = W.isOtherWorld(st);
    const f = W.planetFacts(other ? st : { size: 1, gravity: 1 });
    const tempC = other ? st.tempC : 15;
    const water = other ? st.water : 'sea';
    const climate = !other ? '' : (water === 'little' || water === 'none') ? 'dry' : (water === 'ice' || tempC <= 4) ? 'cold' : tempC >= 24 ? 'warm' : 'temperate';
    const waterText = { sea: '海がある', little: '水が少ない', ice: '水は凍っている', none: '水がない', other: (st.liquid || '水ではない液体') + 'の海' }[water] || '';
    return { st, other, name: st.name || (other ? 'この星' : '地球'), circumference: f.circumference, diameter: f.diameter, tempC, water, waterText, climate, dayHours: other ? st.dayHours : 24 };
  }
  const V = {};
  let M = null;

  V.mount = function (view, params) {
    const p = P();
    M = {
      view, draft: null, freehand: null, sel: [], vertex: null, drag: null, undo: [], redo: [], pointers: new Map(),
      hover: null, space: false, labelBoxes: new Map(), clipboard: null, userMoved: false,
    };
    const id = params.id || p.lastMapId;
    // 設定資料の生物と、作者が読み込んだ画像（自分の素材）を、地図に置ける素材にする
    AS.syncCreatures(p.entries, onCreatureArt);
    AS.syncImages(p.mapImages, onCreatureArt);
    const map = p.maps.find((m) => m.id === id) || p.maps[0];
    if (!map) { renderEmpty(); return; }
    openMap(map);
  };

  /** 生物の絵が読み込めたら、地図と素材の一覧を描き直す */
  function onCreatureArt() {
    if (!M || !M.ctx) return;
    // 取っておいた画像（元に戻すとき用）は、読み込む前の絵なので使わない
    dropKept();
    draw();
    const ae = document.activeElement;
    if (M.inspector && M.inspector.querySelector('.asset-grid') && !(ae && M.inspector.contains(ae) && /INPUT|TEXTAREA|SELECT/.test(ae.tagName))) renderInspector();
  }

  V.unmount = function () {
    document.documentElement.classList.remove('on-map');
    document.documentElement.style.removeProperty('--sheet-h');
    if (!M) return;
    if (M.toolBefore && PREF.tool === 'area') { PREF.tool = M.toolBefore; savePref(); }
    ZOOM.close();
    if (M.raf) cancelAnimationFrame(M.raf);
    GLIDE.close();
    keepLast();
    stopJob();
    NS.MapLand.close();
    if (M.ro) M.ro.disconnect();
    if (M.onKey) { document.removeEventListener('keydown', M.onKey); document.removeEventListener('keyup', M.onKeyUp); }
    if (M.onKbd) window.removeEventListener('tsuzuri:keyboard', M.onKbd);
    if (M.offShape) M.offShape();
    if (M.offFull) M.offFull();
    if (M.offHand) M.offHand();
    // 地図だけの横画面・画面いっぱいは、地図の画面を出たら元に戻す。
    // 地図を切り替えたときも、いったんここを通って開き直すので、次の画面が決まってから確かめる（js/app.js の render）
    setTimeout(() => { if (NS.App.route !== 'map') FULL.leave(); }, 0);
    document.querySelectorAll('.popover').forEach((x) => x.remove());
    M = null;
  };

  // ───── 地図がないとき ─────
  function renderEmpty() {
    document.documentElement.classList.remove('on-map');
    FULL.leave(); // 地図が 1 つも無い画面では、帯を隠したままにしない（戻す札も出ないため）
    clear(M.view);
    M.view.appendChild(h('div', { class: 'map-empty' },
      h('div', { class: 'empty big' },
        icon('map', 48),
        h('h2', null, '空想地図をつくる'),
        h('p', null, '大陸や島を自動で生成し、山・森・町・城などの素材を置いたり、ブラシでまとめて描いたりして地図を仕上げます。地名は設定資料の「場所」とつなげられます。'),
        h('p', null, '日本・ヨーロッパ・北海道など、現実の国や島の形から始めることもできます。'),
        h('div', { class: 'map-empty-btns' },
          btn('新しい地図', { icon: 'plus', primary: true, onClick: () => newMapDialog() }),
          btn('現実の世界から作る', { icon: 'globe', onClick: () => newMapDialog(false, 'real') })))));
  }

  /** 新しい地図（空想の地形を作る／現実の世界から作る）・地形の作り直し。way が 'real' なら、現実の世界の方を開いて始める */
  function newMapDialog(regenerate, way) {
    const name = h('input', { class: 'input', type: 'text', value: regenerate ? M.map.name : '世界地図' });
    const preset = h('select', { class: 'input' }, Object.keys(E.PRESETS).map((k) => h('option', { value: k }, E.PRESETS[k].label)));
    const size = h('select', { class: 'input' }, [['s', '小'], ['m', '中'], ['l', '大'], ['w', '世界（横長 2:1）']].map(([v, l]) => h('option', { value: v, selected: v === 'm' }, l)));
    const palette = h('select', { class: 'input' }, Object.keys(E.PALETTES).map((k) => h('option', { value: k, selected: regenerate ? M.map.style.palette === k : k === 'teal' }, E.PALETTES[k].label)));
    const planet = stagePlanet();
    const climate0 = regenerate ? (M.map.style.climate || 'temperate') : ((planet && planet.climate) || 'temperate');
    const climate = h('select', { class: 'input' }, Object.keys(E.CLIMATES).map((k) => h('option', { value: k, selected: climate0 === k }, E.CLIMATES[k].label)));
    // 舞台の惑星に合わせること（世界地図：気候帯と縮尺／国や地方の地図：気候の初めの選択）
    const planetNote = h('p', { class: 'small muted planet-note' });
    const planetOpt = planet && planet.other ? { tempC: planet.tempC, water: planet.water } : null;
    const syncPlanetNote = () => {
      const pr = E.PRESETS[preset.value] || {};
      if (!planet) { planetNote.hidden = true; return; }
      const facts = `${planet.other ? `平均${planet.tempC}℃・${planet.waterText}・` : ''}赤道一周 約${UI.fmtNum(planet.circumference)}km`;
      planetNote.hidden = false;
      planetNote.textContent = pr.world
        ? `舞台「${planet.name}」（${facts}）に合わせて、${planet.other ? '気候帯（雪・森・砂漠の広さ）と、' : ''}縮尺（横幅＝赤道一周）を決めます。`
        : (planet.other && !regenerate && climate.value === climate0 ? `気候は、舞台「${planet.name}」（平均${planet.tempC}℃・${planet.waterText}）から「${(E.CLIMATES[climate0] || {}).label || ''}」を選んでいます。` : '');
      if (!planetNote.textContent) planetNote.hidden = true;
    };
    const land = h('input', { type: 'range', min: 10, max: 80, value: 42, class: 'range' });
    const landOut = h('span', { class: 'muted small range-out' }, '42%');
    land.addEventListener('input', () => { landOut.textContent = land.value + '%'; });
    // 世界地図を選んだら、横長の大きさ・地図帳の配色・陸の割合をそれらしく（自分で変えた項目はそのまま）
    let paletteTouched = !!regenerate;
    let sizeTouched = false;
    let nameTouched = !!regenerate;
    palette.addEventListener('change', () => { paletteTouched = true; });
    size.addEventListener('change', () => { sizeTouched = true; });
    name.addEventListener('input', () => { nameTouched = true; });
    preset.addEventListener('change', () => {
      const pr = E.PRESETS[preset.value] || {};
      if (!nameTouched) name.value = pr.world ? '世界地図' : '新しい地図';
      if (pr.world) {
        if (!sizeTouched) size.value = 'w';
        if (!paletteTouched) palette.value = 'watercolor';
        // 水の少ない星は陸が広い
        const wet = planetOpt ? ({ little: 0.6, none: 0.8, ice: 0.45 }[planetOpt.water] || 0) : 0;
        land.value = Math.round(Math.max(pr.land || 0.3, wet) * 100);
      } else {
        if (!sizeTouched && size.value === 'w') size.value = 'm';
        if (!paletteTouched) palette.value = 'teal';
        land.value = Math.round((pr.land || 0.42) * 100);
      }
      landOut.textContent = land.value + '%';
    });
    const seed = h('input', { class: 'input input-num', type: 'number', value: Math.floor(Math.random() * 99999) });
    const autoB = h('input', { type: 'checkbox', checked: true });
    const autoS = h('input', { type: 'checkbox', checked: true });
    const autoR = h('input', { type: 'checkbox', checked: true });
    const autoT = h('input', { type: 'checkbox', checked: true });
    const autoTLabel = h('span', null, '町と道を置く（仮の地名つき。あとで名前を変えられます）');
    const autoC = h('input', { type: 'checkbox', checked: false });
    // 名所：峠や国境の砦、岬の灯台、山すその鉱山、人里離れた神殿・遺跡・洞窟・塔（町と道に合わせて置くので、町を置くときだけ）
    const autoL = h('input', { type: 'checkbox', checked: true });
    autoT.addEventListener('change', () => { autoL.disabled = !autoT.checked; });
    // 世界地図の町と点線の道（参考の手描きの世界地図のように）
    const autoWT = h('input', { type: 'checkbox', checked: true });
    let autoCTouched = false;
    autoC.addEventListener('change', () => { autoCTouched = true; });
    const preview = h('canvas', { class: 'gen-preview', width: 300, height: 195, 'aria-label': 'プレビュー' });
    const drawPreview = () => {
      const isWorld = !!(E.PRESETS[preset.value] || {}).world;
      const tmp = E.newMap('p', { preset: preset.value, size: isWorld ? 'w' : 's', seed: +seed.value || 1, land: land.value / 100, palette: palette.value, climate: climate.value, planet: planetOpt, biome: autoB.checked, stamps: autoS.checked, rivers: autoR.checked, towns: !regenerate && (isWorld ? autoWT.checked : autoT.checked), names: !regenerate && autoT.checked, countries: !regenerate && autoC.checked, landmarks: autoL.checked, compass: false });
      const ph = Math.round(300 * tmp.gh / tmp.gw);
      if (preview.height !== ph) preview.height = ph;
      const n = tmp.gw * tmp.gh;
      const H = E.decodeHeights(tmp.height, n);
      const B = E.decodeBiomes(tmp.biome, n);
      const ctx = preview.getContext('2d');
      const res = preview.width / (tmp.gw * tmp.cell);
      const img = ctx.createImageData(preview.width, preview.height);
      E.renderTerrain(tmp, H, B, img, 0, 0, preview.width, preview.height, res);
      ctx.putImageData(img, 0, 0);
      if (tmp.areas.length) {
        // 国の塗り（陸の形で切り抜く）
        const lay = document.createElement('canvas');
        lay.width = preview.width;
        lay.height = preview.height;
        const lc = lay.getContext('2d');
        lc.setTransform(res, 0, 0, res, 0, 0);
        tmp.areas.forEach((ar) => {
          lc.beginPath();
          traceRings(lc, A.ringsOf(ar, 12));
          lc.fillStyle = hexA(ar.color, 0.32);
          lc.fill();
        });
        const mimg = lc.getImageData(0, 0, lay.width, lay.height);
        for (let y = 0; y < lay.height; y++) {
          for (let x = 0; x < lay.width; x++) {
            if (E.sampleH(H, tmp.gw, tmp.gh, tmp.cell, x / res, y / res) <= 0) mimg.data[(y * lay.width + x) * 4 + 3] = 0;
          }
        }
        lc.putImageData(mimg, 0, 0);
        ctx.drawImage(lay, 0, 0);
      }
      const pk = E.PALETTES[palette.value].assets;
      // 川（見本なので簡単に）
      const plt = E.PALETTES[palette.value];
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      tmp.lines.forEach((ln) => {
        ctx.beginPath();
        ln.points.forEach((pt, i) => (i ? ctx.lineTo(pt[0] * res, pt[1] * res) : ctx.moveTo(pt[0] * res, pt[1] * res)));
        if (ln.kind === 'river' || ln.kind === 'stream') {
          ctx.strokeStyle = `rgb(${plt.coast.join(',')})`;
          ctx.lineWidth = (ln.kind === 'river' ? 2.2 : 1.4) * res * 1.6;
          ctx.stroke();
          ctx.strokeStyle = `rgb(${plt.shallow.join(',')})`;
          ctx.lineWidth = (ln.kind === 'river' ? 2.2 : 1.4) * res;
        } else if (ln.kind === 'border') {
          ctx.strokeStyle = 'rgba(80,40,40,0.8)';
          ctx.lineWidth = 0.8;
          ctx.setLineDash([2.5, 2]);
        } else {
          ctx.strokeStyle = plt.road;
          ctx.lineWidth = Math.max(0.6, (ln.kind === 'highway' ? 2.4 : 1.4) * res);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      });
      tmp.stamps.forEach((st) => {
        const sp = AS.sprite(st.a, st.v, pk, 1, st.tint);
        const k = st.s * res;
        ctx.setTransform(k * (st.f ? -1 : 1), 0, 0, k, st.x * res, st.y * res);
        ctx.drawImage(sp.canvas, sp.x0, sp.y0, sp.w, sp.h);
      });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };
    const redraw = UI.debounce(drawPreview, 150);
    [preset, palette, climate, land, seed, autoB, autoS, autoR, autoT, autoC, autoL, autoWT].forEach((el) => { el.addEventListener('input', redraw); el.addEventListener('change', redraw); });
    const syncTownLabel = () => {
      const pr = E.PRESETS[preset.value] || {};
      autoTLabel.textContent = pr.world ? '大陸と海に仮の名前を付ける（あとで変えられます）' : '町と道を置く（仮の地名つき。あとで名前を変えられます）';
      climate.closest('.field').hidden = !!pr.world;
      syncPlanetNote();
      autoT.closest('label').hidden = !!pr.blank || !!regenerate;
      autoC.closest('label').hidden = !!pr.blank || !!regenerate;
      autoL.closest('label').hidden = !!pr.blank || !!regenerate || !!pr.world;
      autoWT.closest('label').hidden = !pr.world || !!regenerate;
      if (!autoCTouched) autoC.checked = !!pr.world; // 世界地図は国に分けて始める
    };
    preset.addEventListener('change', syncTownLabel);
    climate.addEventListener('change', syncPlanetNote);

    // 作り方の切り替え：空想の地形／現実の世界（国・島・大陸の形）（js/views/map-real.js）
    const KINDS = [['fantasy', '空想の地形', 'dice'], ['real', '現実の世界', 'globe'], ['photo', '画像を貼る', 'image']];
    const HOST = { real: 'gen-real', photo: 'gen-photo' };
    let kind = 'fantasy';
    let real = null;
    let photo = null;
    const realHost = h('div', { class: 'gen-real', id: 'gen-real', role: 'tabpanel', 'aria-label': KINDS[1][1], hidden: true });
    const photoHost = h('div', { class: 'gen-photo', id: 'gen-photo', role: 'tabpanel', 'aria-label': KINDS[2][1], hidden: true });
    const tabs = regenerate ? null : h('div', { class: 'gen-kind', role: 'tablist', 'aria-label': '地図の作り方' }, KINDS.map(([k, label, ic]) => h('button', {
      type: 'button', class: 'gen-kind-btn', role: 'tab', 'data-kind': k, 'aria-controls': HOST[k] || 'gen-fantasy', onclick: () => setKind(k),
    }, icon(ic, 18), h('span', null, label))));
    const setKind = (k, focus) => {
      kind = k;
      tabs.querySelectorAll('.gen-kind-btn').forEach((b) => { const on = b.dataset.kind === k; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
      fantasy.hidden = k !== 'fantasy';
      realHost.hidden = k !== 'real';
      photoHost.hidden = k !== 'photo';
      if (k === 'real' && !real) { real = NS.MapReal.pane({ onPick: syncGo }); realHost.appendChild(real.el); }
      if (k === 'photo' && !photo) { photo = NS.MapPhotoPane.pane({ onPick: syncGo }); photoHost.appendChild(photo.el); }
      syncGo();
    };
    if (tabs) tabs.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      const ks = KINDS.map(([k]) => k);
      const i = ks.indexOf(kind);
      setKind(ks[(i + (e.key === 'ArrowRight' ? 1 : ks.length - 1)) % ks.length], true);
    });
    // 現実の世界の方は場所を選んでから、画像を貼る方は画像を選んでから「作成」が出る
    const syncGo = () => { go.hidden = (kind === 'real' && !(real && real.chosen())) || (kind === 'photo' && !(photo && photo.chosen())); };
    const addMap = (m) => {
      if (m.areas.length && !m.style.areaStyle) m.style.areaStyle = 'fill'; // 国の範囲が、開いた時から分かるように（「地図の設定」で変えられる）
      P().maps.push(m);
      // 新しい地図は、いつも「選択」から始める（前の地図で「陸」などを使っていたとき、町や国を押そうとして、陸を描いてしまわないように）
      if (PREF.tool !== 'select') { PREF.tool = 'select'; savePref(); }
      NS.App.touch();
      NS.App.navigate('map', { id: m.id });
    };
    const go = btn(regenerate ? '作り直す' : '作成', { primary: true, onClick: async () => {
      if (kind === 'photo') {
        if (photo.busy()) return;
        const pm = photo.create();
        if (!pm) return;
        close();
        addMap(pm);
        toast(`「${pm.name}」を作りました。画像の上に、町や地名を置けます`);
        return;
      }
      if (kind !== 'real') { make(); close(); return; }
      if (real.busy()) return;
      go.disabled = true;
      const m = await real.create();
      go.disabled = false;
      if (!m) return;
      close();
      addMap(m);
      toast(`「${m.name}」の地図を作りました。地名や町は、押すと直せます`);
    } });
    const fantasy = h('div', { class: 'gen-dialog', id: 'gen-fantasy', role: regenerate ? null : 'tabpanel', 'aria-label': regenerate ? null : KINDS[0][1] },
        h('div', { class: 'stack' },
          regenerate ? h('p', { class: 'muted small' }, '陸地・地面と、山・木などの自然の素材を作り直します。町や城などの素材、名前を付けた素材、線、領域、文字はそのまま残ります（元に戻すこともできます）。') : UI.field('地図の名前', name),
          h('div', { class: 'grid-2' }, UI.field('地形', preset), regenerate ? UI.field('配色', palette) : UI.field('大きさ', size)),
          regenerate ? null : UI.field('配色', palette),
          UI.field('気候', climate, '地面の塗り分け（森・雪・砂漠・密林）と、木の種類が変わります'),
          planetNote,
          UI.field('陸の割合', h('div', { class: 'row' }, land, landOut)),
          UI.field('シード（同じ数なら同じ地形）', h('div', { class: 'row' }, seed, btn('', { icon: 'dice', ghost: true, title: 'ランダム', onClick: () => { seed.value = Math.floor(Math.random() * 99999); drawPreview(); } }))),
          h('label', { class: 'check' }, autoB, '地面（森・砂漠・雪原など）を自動で塗る'),
          h('label', { class: 'check' }, autoS, '山・丘・森の素材を自動で置く'),
          h('label', { class: 'check' }, autoR, '川を自動で引く（山から海へ）'),
          h('label', { class: 'check' }, autoT, autoTLabel),
          h('label', { class: 'check' }, autoC, '国に分ける（国境・国名・首都。あとで作り直せます）'),
          h('label', { class: 'check' }, autoL, '名所を置く（峠の砦・岬の灯台・鉱山・神殿・遺跡・洞窟など。物語の舞台の種に）'),
          h('label', { class: 'check' }, autoWT, '町と点線の道を置く（大陸ごとに町を散らし、地形に沿った道で結ぶ）')),
        h('div', { class: 'gen-preview-wrap' }, preview, h('p', { class: 'muted small' }, 'プレビュー')));
    const make = () => {
      if (regenerate) {
        pushUndo();
        const m = M.map;
        const sd = +seed.value || 1;
        const prw = !!(E.PRESETS[preset.value] || {}).world;
        M.H = E.generate(m.gw, m.gh, { preset: preset.value, seed: sd, land: land.value / 100 });
        if (!prw) m.style.climate = climate.value;
        M.B = autoB.checked ? E.autoBiome(M.H, m.gw, m.gh, sd, prw ? 'world' : climate.value, planetOpt, { kmPerCell: m.style.kmPerCell || 4 }) : new Uint8Array(m.gw * m.gh);
        m.style.ice = prw && E.planetIce(planetOpt);
        if (prw && planetOpt) m.style.iceEdge = E.planetIceEdge(planetOpt); else delete m.style.iceEdge;
        m.seed = sd;
        const natural = new Set(['山・丘', '木・植物']);
        // 自然の素材と、自動で置いた波は、新しい地形に合わせて置き直す
        m.stamps = m.stamps.filter((st) => !(AS.BY_ID[st.a] && (natural.has(AS.BY_ID[st.a].cat) || st.a === 'wave') && !st.name));
        if (autoR.checked) {
          // 名前のない川は新しい地形に合わせて引き直す
          m.lines = m.lines.filter((ln) => !((ln.kind === 'river' || ln.kind === 'stream') && !ln.name)).concat(E.autoRivers(m, M.H, sd, 0, { B: M.B }));
        }
        if (autoS.checked) m.stamps = m.stamps.concat(E.autoStamps(m, M.H, M.B, sd));
        sortStamps();
        m.style.palette = palette.value;
        M.sel = [];
        renderTerrainFull();
        commit(true);
        renderInspector();
        return;
      }
      const m = E.newMap(name.value.trim() || '地図', { preset: preset.value, size: size.value, seed: +seed.value || 1, land: land.value / 100, palette: palette.value, climate: climate.value, planet: planetOpt, circumference: planet ? planet.circumference : 0, biome: autoB.checked, stamps: autoS.checked, rivers: autoR.checked, towns: (E.PRESETS[preset.value] || {}).world ? autoWT.checked : autoT.checked, names: autoT.checked, countries: autoC.checked, landmarks: autoL.checked });
      addMap(m);
    };
    const close = UI.modal({
      title: regenerate ? '地形を作り直す' : '新しい地図', wide: true,
      onClose: () => { if (real) real.stop(); if (photo) photo.stop(); },
      body: tabs ? h('div', { class: 'gen-all' }, tabs, fantasy, realHost, photoHost) : fantasy,
      actions: [{ label: 'キャンセル', ghost: true }, go],
    });
    if (tabs) setKind(way === 'real' || way === 'photo' ? way : 'fantasy');
    // 新しい地図は「世界地図」から（作り直しは今の地図の形に近い「大陸」から）
    preset.value = regenerate ? 'continent' : 'world';
    preset.dispatchEvent(new Event('change'));
    syncTownLabel();
    setTimeout(drawPreview, 30);
  }

  // ───── 閉じた地図の絵を、少しの間だけ覚えておく（執筆の画面と行き来するたびに、描き直して待たせない） ─────
  // 覚えるのは、最後に閉じた1枚だけ。10分たったとき・ほかのアプリに移ったときは、忘れる（スマートフォンのメモリを空ける）。端末には保存しない
  const LAST_MS = 10 * 60 * 1000;
  let last = null;
  let lastTimer = 0;
  /** 高さと地面のほかに、地形の絵を決めるもの */
  const landLook = (m) => JSON.stringify([m.gw, m.gh, m.cell, m.seed, m.style, m.region || null, photoKey(m)]);
  /** 貼った画像の見分け（中身そのものではなく、長さと濃さ・出す / 隠すだけ） */
  const photoKey = (m) => (m && m.photo && m.photo.src ? [m.photo.src.length, m.photo.w, m.photo.h, m.photo.op || 1, m.photo.show !== false] : null);
  function dropLast() { last = null; clearTimeout(lastTimer); }
  function keepLast() {
    dropLast();
    const m = M.map;
    if (!m || !M.base || M.job || M.tpart || M.drag || M.low || document.hidden) return;
    // 地名や素材まで入った絵は、いまの中身どおりのときだけ
    last = { id: m.id, height: m.height, biome: m.biome, look: landLook(m), H: M.H, B: M.B, base: M.base, mask: M.mask, scene: sceneExact() ? M.scene : null };
    lastTimer = setTimeout(dropLast, LAST_MS);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) dropLast(); });

  // ───── 地図を開く ─────
  function openMap(map) {
    const p = P();
    document.documentElement.classList.add('on-map'); // 知らせを、下にある道具の列の上に出す（css の html.on-map）
    p.lastMapId = map.id;
    E.migrate(map);
    M.map = map;
    setTimeout(applyScreenGrade, 0);
    M.reach = null;
    const n = map.gw * map.gh;
    const was = last && last.id === map.id && last.height === map.height && last.biome === map.biome && last.look === landLook(map) ? last : null;
    dropLast();
    M.H = was ? was.H : map.height ? E.decodeHeights(map.height, n) : E.generate(map.gw, map.gh, { preset: 'continent', seed: map.seed || 1 });
    M.B = was ? was.B : map.biome ? E.decodeBiomes(map.biome, n) : new Uint8Array(n);
    M.W = map.gw * map.cell;
    M.Hpx = map.gh * map.cell;
    M.res = E.pickRes(M.W, M.Hpx);
    M.base = was ? was.base : document.createElement('canvas');
    if (!was) { M.base.width = Math.round(M.W * M.res); M.base.height = Math.round(M.Hpx * M.res); }
    M.baseCtx = M.base.getContext('2d');
    M.img = M.baseCtx.createImageData(M.base.width, M.base.height);
    // 陸地マスク（川を海岸で切るため）
    M.mask = was ? was.mask : document.createElement('canvas');
    if (!was) { M.mask.width = M.base.width; M.mask.height = M.base.height; }
    M.maskCtx = M.mask.getContext('2d');
    M.maskImg = M.maskCtx.createImageData(M.base.width, M.base.height);
    M.maskRev = (M.maskRev || 0) + 1;
    loadPhoto(map, !!was);
    if (!was) { M.baseCtx.fillStyle = '#e9e2d0'; M.baseCtx.fillRect(0, 0, M.base.width, M.base.height); }
    build();
    if (!was) renderTerrainFull();
    else {
      // 前に閉じたときの絵を、すぐに見せる。地名や素材は、ほかの画面で変わっているかもしれないので、裏で作り直して入れ替える
      M.scene = was.scene; M.sceneStandIn = !!was.scene;
      if (!was.scene) { M.progress.textContent = NS.UI.tf('地名や素材を描いています…'); M.progress.hidden = false; }
      drawTerrain();
    }
    fit();
    ZOOM.open();
    const focus = NS.App.pendingMapFocus;
    if (focus && focus.tool && (!focus.mapId || focus.mapId === map.id)) {
      // 人物の「国籍」の「地図で国を足す」から：国の形を囲む道具を選んで待つ（js/views/people.js）
      NS.App.pendingMapFocus = null;
      M.errand = focus.person || null;
      M.toolBefore = PREF.tool; // 用が済んだら、もとの道具に戻しておく（次に地図をさわったとき、思わず囲んでしまわないように）
      setTool(focus.tool, true);
      const on = M.toolbar.querySelector('.map-tool.active');
      if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
    } else if (focus && focus.mapId === map.id) {
      NS.App.pendingMapFocus = null;
      const st = map.stamps.find((x) => x.id === (focus.stampId || focus.markerId));
      const far = !st && focus.stampId && NS.MapZoom.stampsOf(map).find((x) => x.id === focus.stampId); // 拡大したときだけ出る物：出てくる倍率まで寄る
      const ar = focus.areaId ? map.areas.find((x) => x.id === focus.areaId) : null;
      // 先に「詳細」を開いてから寄せる（スマートフォンでは、寄せた物が「詳細」の上の見える所の真ん中に来る）
      if (st) { M.sel = [{ k: 'stamp', id: st.id }]; setSheet(true); renderInspector(); centerOn(st.x, st.y, 2.5); } else if (far) { setSheet(true); renderInspector(); centerOn(far.x, far.y, ZOOM.wish(far)); } else if (ar) { const c = centroid(ar.points); M.sel = [{ k: 'area', id: ar.id }]; setSheet(true); renderInspector(); centerOn(c[0], c[1], 1.6); }
    }
  }

  /**
   * 「横画面」「画面いっぱい」のボタンと、画面いっぱいのときの札を、いまの様子に合わせる（js/mapfull.js）。
   * 本体を回したとき・全画面が外から解けたときにも呼ばれる
   */
  function syncScreen() {
    if (!M || !M.turnBtn) return;
    const canTurn = FULL.canTurn();
    const turned = FULL.turnedNow();
    const full = FULL.full;
    const label = (b, text) => { const sp = b.querySelector('span'); if (sp) sp.textContent = text; };
    M.turnBtn.hidden = !canTurn;
    label(M.turnBtn, turned ? '縦に戻す' : '横画面');
    M.turnBtn.title = turned
      ? '画面を縦に戻します（ほかの画面の向きは変えていません）'
      : '地図だけを横画面で見ます。端末の「自動回転」を切っていても横になり、地図を出れば元の向きに戻ります';
    M.turnBtn.setAttribute('aria-pressed', turned ? 'true' : 'false');
    label(M.bigBtn, full ? 'もとの画面' : '画面いっぱい');
    M.bigBtn.title = full
      ? '上の帯と、画面を切り替える列を、もう一度出します（Esc キーでも戻ります）'
      : `地図だけを画面いっぱいに出し、自分で戻すまで、そのままにします。${FULL.why()}`;
    M.bigBtn.setAttribute('aria-pressed', full ? 'true' : 'false');
    if (M.fullBar) M.fullBar.hidden = !full;
    if (M.fullTurn) { M.fullTurn.hidden = !canTurn; label(M.fullTurn, turned ? '縦に戻す' : '横画面'); }
    syncFold();
  }

  /** たたむボタンの絵・名前と、札のたたんだ形を合わせる（「持つ手」で札が左に寄るときは、矢印も左右逆に） */
  function syncFold() {
    if (!M || !M.fullFold) return;
    const left = document.documentElement.classList.contains('hand-left');
    const look = FULL.foldLook(left);
    clear(M.fullFold);
    M.fullFold.appendChild(icon(look.icon, 18));
    M.fullFold.title = look.title;
    M.fullFold.setAttribute('aria-label', look.label);
    M.fullFold.setAttribute('aria-expanded', look.folded ? 'false' : 'true');
    if (M.fullBar) M.fullBar.classList.toggle('folded', look.folded);
  }

  function build() {
    if (M.ro) M.ro.disconnect();
    if (M.onKey) { document.removeEventListener('keydown', M.onKey); document.removeEventListener('keyup', M.onKeyUp); }
    if (M.onKbd) window.removeEventListener('tsuzuri:keyboard', M.onKbd);
    if (M.offShape) { M.offShape(); M.offShape = null; }
    if (M.offFull) { M.offFull(); M.offFull = null; }
    if (M.offHand) { M.offHand(); M.offHand = null; }
    clear(M.view);
    const p = P();
    const mapSel = h('select', { class: 'input map-select', 'aria-label': '地図を選ぶ', onchange: (e) => {
      if (e.target.value === '__new') { e.target.value = M.map.id; newMapDialog(); return; }
      NS.App.navigate('map', { id: e.target.value });
    } }, p.maps.map((m) => h('option', { value: m.id, selected: m.id === M.map.id }, m.name)), h('option', { value: '__new' }, '＋ 新しい地図…'));

    M.undoBtn = btn('', { icon: 'undo', ghost: true, title: '元に戻す（Ctrl+Z）', onClick: undo });
    M.redoBtn = btn('', { icon: 'redo', ghost: true, title: 'やり直す（Ctrl+Shift+Z）', onClick: redo });
    const layersBtn = btn('レイヤー', { icon: 'layers', small: true, ghost: true, title: 'レイヤーの表示・ロック' });
    layersBtn.addEventListener('click', () => UI.popover(layersBtn, layersPane()));

    // ── 地図だけの横画面・地図を画面いっぱいに（js/mapfull.js） ──
    // スマートフォンの縦画面では、上の帯と下の切り替えの間にはさまれて、地図が画面の一部にしか出ない。
    // 横にする・帯を隠す、の 2 つを別々にも、いっしょにも使えるようにする
    M.turnBtn = btn('横画面', { icon: 'turn', small: true, ghost: true, class: 'map-turn zoom-ok', onClick: async () => {
      if (FULL.turnedNow()) { FULL.upright(); syncScreen(); return; }
      if (!(await FULL.turn())) { if (M) toast('この端末では、ボタンで横にできませんでした。端末の「自動回転」を入れて、本体を横にしてください'); }
      syncScreen();
    } });
    M.bigBtn = btn('画面いっぱい', { icon: 'expand', small: true, ghost: true, class: 'map-big zoom-ok', onClick: () => {
      const on = FULL.toggleFull(M.fullBar);
      syncScreen();
      if (M) resize();
      // できないことは、画面にも正直に書く（端末のバーまでは隠せないとき）
      if (on && !FULL.canFull()) toast(FULL.why());
    } });
    const top = h('div', { class: 'map-topbar' },
      mapSel,
      h('div', { class: 'toolbar-group zoom-ok' }, M.undoBtn, M.redoBtn),
      btn('地図の設定', { icon: 'sliders', small: true, class: 'map-set zoom-ok', title: '国の色の塗り方・配色・縮尺・題名など、この地図の設定を開く', onClick: openMapSettings }),
      h('div', { class: 'toolbar-group' },
        btn('', { icon: 'minus', ghost: true, class: 'zoom-ok', title: '縮小（-）', onClick: () => zoomBy(0.8) }),
        btn('', { icon: 'plus', ghost: true, class: 'zoom-ok', title: '拡大（+）', onClick: () => zoomBy(1.25) }),
        btn('全体', { ghost: true, small: true, title: '全体を表示（0）', onClick: fit })),
      h('div', { class: 'toolbar-group map-screen' }, M.turnBtn, M.bigBtn),
      h('div', { class: 'toolbar-group' },
        layersBtn,
        btn('画像で保存', { icon: 'image', small: true, title: '地図を画像（PNG・JPEG）にして保存する', onClick: exportDialog }),
        btn('詳細', { ghost: true, small: true, class: 'zoom-ok', title: 'パネルを表示/隠す', onClick: toggleSheet }),
        btn('', { icon: 'info', ghost: true, class: 'map-keys zoom-ok', title: 'キー操作の一覧（?）', onClick: showShortcuts })));

    M.toolbar = h('div', { class: 'map-tools', role: 'toolbar', 'aria-label': '地図の道具' });
    TOOLS.forEach((t) => M.toolbar.appendChild(h('button', {
      type: 'button', class: 'map-tool' + (PREF.tool === t.id ? ' active' : ''), dataset: { tool: t.id }, title: `${t.label}（${t.key.toUpperCase()}）— ${t.hint}`,
      'aria-pressed': PREF.tool === t.id ? 'true' : 'false',
      onclick: () => setTool(t.id, true),
    }, icon(t.icon, 20), h('span', null, t.label))));

    M.canvas = h('canvas', { class: 'map-canvas', tabindex: 0, 'aria-label': '地図キャンバス', dataset: { tool: PREF.tool } });
    M.ctx = M.canvas.getContext('2d');
    // 端末の都合で canvas の中身が消えたとき（GPU のリセットなど）は、全体を描き直す（変わった所だけ貼り直すことはしない）
    M.canvas.addEventListener('contextrestored', () => { if (M && M.canvas) { M.screen = null; draw(true); } });
    M.hint = h('div', { class: 'map-hint' });
    M.draftBar = h('div', { class: 'map-draftbar', hidden: true });
    M.progress = h('div', { class: 'map-progress', hidden: true });
    M.zoomBar = ZOOM.bar();
    M.pad = GLIDE.build();
    // 画面いっぱいのときに出す札。戻し方をいつも画面に出しておく（Esc と Android の「戻る」でも戻る。js/mapfull.js）
    // 細い画面では文字を隠して絵だけにするので（css の mapfull-bar）、読み上げと長押しのために題（title）を付けておく
    M.fullTurn = btn('横画面', { icon: 'turn', small: true, ghost: true, title: '地図だけを横画面にします', onClick: () => M.turnBtn.click() });
    M.fullOut = btn('もとの画面', { icon: 'shrink', small: true, class: 'mapfull-out', title: 'もとの画面に戻ります', onClick: () => { FULL.setFull(false); syncScreen(); if (M) resize(); } });
    // 上の帯を隠している間も拡大・縮小できるように、この札にもボタンを置く（指 2 本でも広げられる）
    // 札が地図の題名などに重なるときのために、たためるようにする（たたむと、小さな丸いボタン 1 つだけになる）
    M.fullFold = btn('', { icon: 'right', ghost: true, small: true, class: 'mapfull-fold', title: '札をたたみます', onClick: () => { FULL.toggleFold(M.fullBar); syncFold(); } });
    M.fullBar = h('div', { class: 'mapfull-bar', hidden: true, role: 'group', 'aria-label': '地図だけの表示' },
      M.fullFold,
      h('span', { class: 'mapfull-note' }, '地図だけ'),
      btn('', { icon: 'minus', ghost: true, small: true, title: '縮小（-）', onClick: () => zoomBy(0.8) }),
      btn('', { icon: 'plus', ghost: true, small: true, title: '拡大（+）', onClick: () => zoomBy(1.25) }),
      btn('全体', { icon: 'expand', ghost: true, small: true, title: '全体を表示（0）', onClick: fit }),
      M.fullTurn, M.fullOut);
    M.stage = h('div', { class: 'map-stage' }, M.canvas, M.pad, M.hint, M.draftBar, M.progress, M.zoomBar, M.fullBar);
    M.inspector = h('aside', { class: 'map-inspector', 'aria-label': '地図の詳細' });
    M.layout = h('div', { class: 'map-layout' + (NS.Shape.drawers() ? '' : ' sheet-open') }, M.toolbar, M.stage, M.inspector);
    M.view.append(top, M.layout);

    bindEvents();
    // 画面の向き・画面いっぱいが変わったら、ボタンの文と札を合わせ、地図を描き直す
    M.offShape = NS.Shape.onChange(syncScreen);
    M.offFull = FULL.onChange(() => { syncScreen(); if (M) resize(); });
    M.offHand = NS.Hand.onChange(syncFold); // 「持つ手」を変えると、札の寄る側が変わるので、矢印も合わせる
    FULL.rearm(M.fullBar); // 画面いっぱいのまま描き直したとき：「戻る」の見張りを、新しい札につなぎ直す
    syncScreen();
    M.ro = new ResizeObserver(() => resize());
    M.ro.observe(M.stage);
    // スマートフォンで地名などを打つとき（キーボードが出た・しまった）、打っている欄と、選んだ所が見えるようにする。
    // キーボードが出ている間は、上の道具の帯と下の道具の列をしまう（CSS の html.kbd-up）。欄は「詳細」の中で見える所へ送る
    M.onKbd = () => requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!M || !M.inspector) return;
      const a = document.activeElement;
      if (!(a && a !== M.inspector && M.inspector.contains(a))) return;
      const ir = M.inspector.getBoundingClientRect();
      const ar = a.getBoundingClientRect();
      if (ar.bottom > ir.bottom - 8) M.inspector.scrollTop += ar.bottom - ir.bottom + 12;
      else if (ar.top < ir.top + 44) M.inspector.scrollTop -= ir.top + 44 - ar.top; // 上の「詳細」の帯の下に
      if (M.sheetY != null) keepAboveSheet(M.sheetY);
    }));
    window.addEventListener('tsuzuri:keyboard', M.onKbd);
    resize();
    // 狭い画面では詳細のパネルは閉じているので、中身（素材の一覧・地図の設定・物語の足どりの道のりなど）は、
    // 地図の最初の絵を出してから作る（開いた直後の待ちを短く。web.dev「Optimize long tasks」）
    if (M.layout.classList.contains('sheet-open')) renderInspector();
    else {
      const m0 = M;
      requestAnimationFrame(() => setTimeout(() => { if (M === m0 && M.inspector && !M.inspector.firstChild) renderInspector(); }, 0));
    }
    updateHint();
    updateUndoButtons();
  }

  function setSheet(open) {
    if (!open) sheetTall(false);
    M.layout.classList.toggle('sheet-open', !!open);
    setTimeout(refitForSheet, 0);
  }
  /** スマートフォンの「詳細」を、一覧や設定が見える高さにする（自動で高くした分は、物を選ぶ・道具を替える・閉じると、低く戻る） */
  function sheetTall(on) {
    if (on ? M.sheetFull : !M.sheetAuto) return;
    M.sheetFull = !!on; M.sheetAuto = !!on;
  }
  /** 上の「詳細」：開け閉め。何も選んでいなければ、タブの中身が見える高さで開く */
  function toggleSheet() {
    const open = !M.layout.classList.contains('sheet-open');
    if (open && inspTab()) { sheetTall(true); renderInspector(); }
    setSheet(open);
  }
  /** 「詳細」の × ：選んで光らせていた国は、選びを外す（地図が暗いままにならないように） */
  function closeSheet() {
    if (PREF.tool !== 'area' && NAT.litKey()) { M.sel = []; M.vertex = null; renderInspector(); draw(true); }
    setSheet(false);
  }
  /** 上の「地図の設定」：選んだ物や、ほかの道具から離れて、「詳細」の「地図の設定」を開く。もう出ているときは、閉じずに、ここだと分かるように一度だけ光らせる */
  function openMapSettings() {
    if (M.layout.classList.contains('sheet-open') && inspTab() === 'map') {
      const box = M.inspector;
      box.classList.remove('here'); void box.offsetWidth; box.classList.add('here');
      setTimeout(() => box.classList.remove('here'), 1200);
    }
    PREF.tab = 'map'; savePref();
    sheetTall(true); // スマートフォンでは、設定がたくさん見える高さで
    if (M.draft) finishDraft();
    M.sel = []; M.vertex = null;
    if (PREF.tool !== 'select' && PREF.tool !== 'pan') setTool('select'); else { renderInspector(); draw(true); }
    M.inspector.scrollTop = 0;
    setSheet(true);
  }
  /** 「詳細」の開け閉め・高さの切り替えのあと。地図の大きさが変わらなくても、自分で動かしていなければ、見えている所に収め直す */
  function refitForSheet() {
    if (!M) return;
    resize();
    if (NS.Shape.drawers() && !M.userMoved && M.zoom != null) fit(true);
    liftToast();
  }
  /** 下に出す知らせを、開いている「詳細」の上に（名前の欄やボタンに重ならないように）。css の --sheet-h */
  function liftToast() {
    const up = M && M.layout.classList.contains('sheet-open') && NS.Shape.drawers() && !NS.Shape.low() ? M.inspector.getBoundingClientRect().height : 0;
    if (up) document.documentElement.style.setProperty('--sheet-h', Math.round(up) + 'px'); else document.documentElement.style.removeProperty('--sheet-h');
  }
  /** スマートフォンで下の「詳細」を開いたとき、地図の座標 y の所が「詳細」に隠れるなら、地図を上へずらして見せる（地図アプリで、選んだ所が下のパネルに隠れないのと同じ） */
  function keepAboveSheet(wy, wx) {
    M.sheetY = wy;
    if (!NS.Shape.drawers() || !M.inspector || !M.layout.classList.contains('sheet-open')) return;
    if (NS.Shape.low()) { // 横向きのスマートフォン：「詳細」は右に開き、地図の幅が縮む。押した所が切れるなら、左へずらす
      const limit = M.stage.clientWidth - 48; const sx = M.ox + wx * M.zoom;
      if (wx == null || sx <= limit) return;
      M.ox -= sx - limit; M.userMoved = true; draw(true);
      return;
    }
    const cr = M.stage.getBoundingClientRect();
    const ir = M.inspector.getBoundingClientRect();
    if (!(ir.height > 0) || ir.top <= cr.top + 80 || ir.top >= cr.bottom) return;
    const limit = ir.top - cr.top - 56; // 「詳細」の少し上
    const sy = M.oy + wy * M.zoom;
    if (sy <= limit) return;
    M.oy -= sy - limit;
    M.userMoved = true;
    draw(true);
  }

  function setTool(id, fromUser) {
    if (M.draft) finishDraft();
    ZOOM.tool(id); // もとの地図に描く道具（陸・海・消す・領域など）なら、もとの地図へ戻る
    if (fromUser) sheetTall(false);
    if (id !== 'measure' && id !== 'pan') M.measure = null;
    if (id !== 'area') M.newArea = null;
    M.newWhy = '';
    PREF.tool = id;
    savePref();
    if (id === 'area') NAT.enter();
    M.toolbar.querySelectorAll('.map-tool').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === id);
      b.setAttribute('aria-pressed', b.dataset.tool === id ? 'true' : 'false');
    });
    M.canvas.dataset.tool = id;
    // 道具の列が横に長いとき（スマートフォン）：いまの道具が、列の見えている所に来るように
    const on = M.toolbar.querySelector('.map-tool.active');
    if (on && M.toolbar.scrollWidth > M.toolbar.clientWidth + 1) {
      const a = on.offsetLeft - M.toolbar.offsetLeft; const b = a + on.offsetWidth; const v = M.toolbar.scrollLeft;
      if (a < v || b > v + M.toolbar.clientWidth) M.toolbar.scrollLeft = a - (M.toolbar.clientWidth - on.offsetWidth) / 2;
    }
    if (id !== 'select') { M.sel = []; M.vertex = null; }
    if (fromUser && NS.Shape.drawers() && !['select', 'pan', 'erase', 'measure'].includes(id)) setSheet(true);
    renderInspector();
    updateHint();
    draw(true);
    if (TERRAIN_TOOLS.includes(id)) scheduleLivePrep();
    else freeLiveSpare();
  }

  // 指で操作する端末向けの説明（キー操作の話をしない）
  const TOUCH_HINTS = {
    select: '指でなぞると地図が動きます（2本指で拡大）。タップで選び、選んだ物をなぞると動かせます。角の四角で大きさ、上の丸で向きを変えられます',
    pan: '指でなぞって地図を動かします。2本指で拡大・縮小',
    stamp: 'タップした所に素材を置きます。大きさ・向きは下の設定で変えられます',
    path: '指でなぞって線を描くか、タップで点を打って「確定」',
    area: '指で囲むか、タップで頂点を打って「確定」',
    label: 'タップした所に文字を置きます',
    measure: 'タップで点を打つか、指で道をなぞると、道のりと旅の日数を表示します',
  };
  function updateHint() {
    const t = TOOLS.find((x) => x.id === PREF.tool);
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    M.hint.textContent = t ? ((t.id === 'area' && NAT.hint(coarse)) || (t.id === 'select' && NAT.has() && (coarse ? '国を押すと、その範囲が光ります。町や文字も、押すと選べます。指でなぞると地図が動きます（2本指で拡大）' : '国をクリックすると、その範囲が光ります。町・文字・道も、クリックで選べます')) || (coarse && TOUCH_HINTS[t.id]) || t.hint) + (ZOOM.away() ? '（この道具は、もとの地図に描きます）' : '') : '';
    clear(M.draftBar);
    if (M.regionPick) {
      M.draftBar.hidden = false;
      M.draftBar.append(h('span', { class: 'small measure-sum' }, '詳しい地図にしたい範囲を、ドラッグで囲んでください'),
        btn('取消', { small: true, ghost: true, onClick: () => { M.regionPick = false; updateHint(); draw(true); } }));
      return;
    }
    M.draftBar.hidden = !M.draft && !(M.measure && M.measure.pts.length);
    if (!M.draft && M.measure && M.measure.pts.length) {
      const ms = M.measure;
      const info = ms.pts.length >= 2 ? routeInfo(ms.pts) : null;
      const sum = !info ? '次の点をクリック' : info.landKm < 0.5 ? `${fmtKm(info.km)}・帆船 ${fmtTrip(info.km, TRAVEL[3])}`
        : `${fmtKm(info.km)}・${TRAVEL.slice(0, 2).map((t) => t.label + ' ' + fmtTrip(info.eff, t)).join('・')}`;
      M.draftBar.append(...[
        h('span', { class: 'small measure-sum' }, sum),
        ms.done ? null : btn('終わり', { small: true, primary: true, icon: 'check', onClick: () => { ms.done = true; updateHint(); renderInspector(); draw(true); } }),
        ms.pts.length >= 2 && !layerLocked('paths') ? btn('道にする', { small: true, title: 'この経路を「道」として地図に残す', onClick: measureToPath }) : null,
        btn('消す', { small: true, ghost: true, onClick: () => { M.measure = null; updateHint(); renderInspector(); draw(true); } }),
      ].filter(Boolean));
      return;
    }
    if (M.draft) {
      M.draftBar.append(
        h('span', { class: 'small' }, PREF.tool === 'path' ? `点 ${M.draft.length}個` : `頂点 ${M.draft.length}個`),
        btn('確定', { small: true, primary: true, icon: 'check', onClick: finishDraft }),
        btn('1点戻す', { small: true, onClick: () => { M.draft.pop(); if (!M.draft.length) M.draft = null; updateHint(); draw(true); } }),
        btn('取消', { small: true, ghost: true, onClick: () => { M.draft = null; updateHint(); draw(true); } }));
    }
  }

  // ───── 表示 ─────
  function resize() {
    if (!M || !M.stage) return;
    const r = M.stage.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    // 指で使う端末は、画面の1点を3画素近くで描くものが多い。地図は1点を2画素までにする（見た目はほとんど同じで、描く量は半分近くになる）
    M.coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const dpr = Math.min(window.devicePixelRatio || 1, M.coarse ? 2 : 4);
    const w = Math.round(r.width * dpr);
    const hh = Math.round(r.height * dpr);
    // 大きさが変わらないとき（スマホで下のパネルを開け閉めしたときなど）は何もしない。
    // canvas の大きさを入れ直すと、同じ値でも絵が消えて描き直しになる
    if (M.dpr === dpr && M.cw === r.width && M.ch === r.height && M.canvas.width === w && M.canvas.height === hh) return;
    M.dpr = dpr;
    M.cw = r.width;
    M.ch = r.height;
    // canvas の大きさを変えると絵が消えるので、次のこまは全体を描く
    M.screen = null;
    if (M.canvas.width !== w) M.canvas.width = w;
    if (M.canvas.height !== hh) M.canvas.height = hh;
    M.canvas.style.width = M.cw + 'px';
    M.canvas.style.height = M.ch + 'px';
    if (M.zoom == null || !M.userMoved) fit(true);
    // 中身は変わらない（場面の画像は地図の座標で取ってあるので、倍率が同じならそのまま使える）。見え方だけ描き直す
    draw(true);
    if (TERRAIN_TOOLS.includes(PREF.tool)) scheduleLivePrep();
  }

  function fit(auto) {
    if (!M.cw) return;
    ZOOM.leave();
    const pad = M.cw < 500 ? 8 : 24;
    // スマートフォンで下の「詳細」が開いているときは、その上の見えている所に収める
    // （地図アプリが、地図に重ねたパネルの分だけ地図の余白を取って、地図をパネルの上に収めるのと同じ）
    const vh = viewCenter().cy * 2;
    M.zoom = Math.min((M.cw - pad * 2) / M.W, (vh - pad * 2) / M.Hpx);
    M.ox = (M.cw - M.W * M.zoom) / 2;
    M.oy = (vh - M.Hpx * M.zoom) / 2;
    if (auto !== true) M.userMoved = false;
    draw(true);
  }

  function centerOn(x, y, zoom) {
    if (zoom) M.zoom = Math.max(M.zoom || 1, zoom);
    const c = viewCenter();
    M.ox = c.cx - x * M.zoom;
    M.oy = c.cy - y * M.zoom;
    M.userMoved = true;
    draw(true);
  }
  /** 地図のうち、見えている所の真ん中（スマートフォンで下の「詳細」が開いているときは、その上の所。真ん中に寄せた物が「詳細」に隠れないように） */
  function viewCenter() {
    let hh = M.ch;
    if (M.layout && M.layout.classList.contains('sheet-open') && NS.Shape.drawers() && M.inspector) {
      const cr = M.stage.getBoundingClientRect();
      const ir = M.inspector.getBoundingClientRect();
      if (ir.height > 0 && ir.top > cr.top + 80 && ir.top < cr.bottom) hh = ir.top - cr.top;
    }
    return { cx: M.cw / 2, cy: hh / 2 };
  }

  function zoomBy(f, sx, sy) {
    if (sx == null) { sx = M.cw / 2; sy = M.ch / 2; }
    const z = clamp(M.zoom * f, ...ZOOM.limits());
    const wx = (sx - M.ox) / M.zoom;
    const wy = (sy - M.oy) / M.zoom;
    M.zoom = z;
    M.ox = sx - wx * z;
    M.oy = sy - wy * z;
    M.userMoved = true;
    glide();
  }

  function toWorld(e) {
    const r = M.stage.getBoundingClientRect(); // canvas は、動かしている間はずらしてある（地図の枠といつも同じ所にあるのは、stage）
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;
    return { x: (sx - M.ox) / M.zoom, y: (sy - M.oy) / M.zoom, sx, sy };
  }

  // ───── 地形の描画（重いので少しずつ） ─────
  /**
   * こまに分けた仕事の、1こまの持ち時間（ミリ秒）。指やマウスが動いている間・地図を動かしている間は短く（操作のこまを先に）、
   * 止まっている間は長めにして早く仕上げる（それでも 50 ミリ秒の「長い処理」にはしない。web.dev「Optimize long tasks」）。
   * 持ち時間は、同じこま（requestAnimationFrame の1回分）に動く仕事（地形の描き直し・場面の画像・画面の絵・細かい地形・
   * 紙の質感）みんなで分け合う（仕事ごとに持ち時間を使うと、同じこまに重なって長くなる）。使った時間は sliceUsed で足す。
   * 残りがなければ 0（その仕事は次のこまに回す）
   */
  const frameUse = { t: NaN, used: 0 };
  function sliceBudget(short, calm) {
    const busy = !!(M && (M.navigating || M.drag || performance.now() - (M.lastInput || 0) < 300));
    const total = busy ? short : calm || 30;
    // 同じこまの requestAnimationFrame の中では、document.timeline.currentTime（こまの時刻）が同じ。
    // 使えない環境（NaN・null）では分け合わない
    const ft = typeof document !== 'undefined' && document.timeline ? document.timeline.currentTime : NaN;
    if (ft == null || ft !== frameUse.t) { frameUse.t = ft; frameUse.used = 0; }
    return Math.max(0, total - frameUse.used);
  }
  /** こまに分けた仕事が、t0（performance.now()）から使った時間を、この こまの分に足す */
  function sliceUsed(t0) { frameUse.used += performance.now() - t0; }
  /** 地形の絵を作っている途中なら、やめる */
  function stopJob() { const j = M.job; if (!j) return; j.cancel = true; if (j.stop) j.stop(); M.job = null; }
  /**
   * 地形の絵を、全部描く。画面の裏で、手分けして描いてもらう（js/views/map-land.js）。
   * 頼めないとき（1ファイル版・古いブラウザ）は、画面の側で、少しずつ描く
   */
  // ───── 貼った地図の画像（自分で描いた地図・ダウンロードした地図を、地面の代わりに敷く） ─────
  /**
   * 地図の画像を読み込む。読めたら、地形の絵（M.base）の上に重ねて、画面を描き直す。
   * again が true のときは、前に閉じたときの絵（画像を重ねたあとの絵）をそのまま使うので、重ね直さない
   */
  function loadPhoto(map, again) {
    M.photoImg = null;
    M.photoFor = '';
    if (!PHOTO.has(map)) return;
    const want = map.photo.src;
    PHOTO.load(want).then((img) => {
      // 読んでいる間に、ほかの地図へ移ったり、画像を替えたりしていたら捨てる
      if (!M || !M.map || M.map.id !== map.id || !M.map.photo || M.map.photo.src !== want) return;
      M.photoImg = img;
      M.photoFor = want;
      if (again) return;
      if (M.job) return; // 地形を描いている途中なら、描き終わるときに重なる
      photoOnBase();
      M.sceneDirty = true;
      M.scene = null;
      M.consistent = false;
      drawTerrain();
      paint();
    }, () => {
      if (!M || !M.map || M.map.id !== map.id) return;
      toast('貼った地図の画像を読めませんでした。「地図の設定」から入れ直してください');
    });
  }

  /**
   * 貼った画像を、地形の絵（M.base）の上に重ねる。
   * x0〜x1・y0〜y1 は M.base の画素の範囲（省くと全部）。
   * 地形を少しずつ描いているときは、描けた帯の分だけ重ねる
   */
  function photoOnBase(x0, y0, x1, y1) {
    if (!M || !M.photoImg || !PHOTO.isOn(M.map) || layerHidden('terrain')) return false;
    const g = M.baseCtx;
    const l = x0 == null ? 0 : Math.max(0, Math.floor(x0));
    const tp = y0 == null ? 0 : Math.max(0, Math.floor(y0));
    const rt = x1 == null ? M.base.width : Math.min(M.base.width, Math.ceil(x1));
    const bt = y1 == null ? M.base.height : Math.min(M.base.height, Math.ceil(y1));
    if (rt <= l || bt <= tp) return false;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.beginPath();
    g.rect(l, tp, rt - l, bt - tp);
    g.clip();
    g.setTransform(M.res, 0, 0, M.res, 0, 0);
    PHOTO.paint(g, M.map, M.photoImg);
    g.restore();
    return true;
  }

  /** 画像を替えた・濃さを変えた・出す / 隠すを変えたあと、地形から描き直す */
  function photoChanged() {
    M.photoImg = null;
    M.photoFor = '';
    dropLast();
    if (PHOTO.has(M.map)) loadPhoto(M.map, false);
    renderTerrainFull();
    commit(true);
  }

  function renderTerrainFull() {
    invalidateDetail();
    stopJob();
    // 一部だけを描き直している途中なら、それも含めて全体を描く
    M.tpart = null;
    exactPart();
    const job = { y: 0, cancel: false, rows: 4, stop: null };
    M.job = job;
    const iw = M.base.width;
    const ih = M.base.height;
    M.progress.hidden = false;
    /** y0〜y1 の行の色が決まった：地形の絵と、陸の形の絵に写す。n … いままでにできた行の数 */
    const put = (y0, y1, n) => {
      M.baseCtx.putImageData(M.img, 0, 0, 0, y0, iw, y1 - y0);
      photoOnBase(0, y0, iw, y1);
      M.maskCtx.putImageData(M.maskImg, 0, 0, 0, y0, iw, y1 - y0);
      M.maskRev++;
      markLive(0, y0 / M.res, M.W, y1 / M.res);
      M.progress.textContent = NS.UI.tf('地形を描いています… {p}%', { p: Math.round((n / ih) * 100) });
      if (n < ih) return;
      // 描き終えたら、陸地の形に合わせる領域の塗りや川も含めて、場面の画像をこまに分けて作り直す。
      // それまでは、前の地図の絵（作り直したとき）か、地形だけの絵（開いたとき）を見せておく
      M.job = null;
      M.live = null;
      if (M.scene) { M.progress.hidden = true; M.sceneStandIn = true; }
      else M.progress.textContent = NS.UI.tf('地名や素材を描いています…');
    };
    const step = () => {
      if (job.cancel || !M) return;
      // この こまの持ち時間を、ほかの仕事が使い切っていたら、次のこまに回す
      const budget = sliceBudget(10);
      if (budget <= 0) { requestAnimationFrame(step); return; }
      const t0 = performance.now();
      // 地形の傾き・海岸からの距離など（地図全体の計算）は、開いた最初の1回だけ重いので、それだけで1こまにする
      if (!job.fields) {
        job.fields = true;
        E.terrainFields(M.H, M.map.gw, M.map.gh, M.map.cell);
        sliceUsed(t0);
        requestAnimationFrame(step);
        return;
      }
      const y0 = job.y;
      // 1回に描く行の数は、かかった時間に合わせて変える（遅い端末で、1回で1こまを長く止めない。1回6ミリ秒ほど）
      while (job.y < ih && performance.now() - t0 < budget) {
        const y1 = Math.min(ih, job.y + job.rows);
        const t1 = performance.now();
        E.renderTerrain(M.map, M.H, M.B, M.img, 0, job.y, iw, y1, M.res, M.maskImg);
        job.rows = Math.max(1, Math.min(64, Math.round(((y1 - job.y) * 6) / Math.max(0.25, performance.now() - t1))));
        job.y = y1;
      }
      sliceUsed(t0);
      put(y0, job.y, job.y);
      if (job.y < ih) requestAnimationFrame(step);
      drawTerrain();
    };
    // 1こま目は、地図の枠と紙だけを先に見せる（開いた直後の待ちを短く）。地形は次のこまから描く
    const here = () => requestAnimationFrame(() => { if (!job.cancel) requestAnimationFrame(step); });
    const H0 = M.H.slice(); const B0 = M.B.slice(); let n = 0; let last = null;
    job.stop = NS.MapLand.paint({ key: ZOOM.landKey(M), map: M.map, H: H0, B: B0, res: M.res, w: iw, h: ih, mask: true, raw: true, fields: true }, {
      band: (y0, y1, img, mask) => {
        if (job.cancel || !M) return;
        M.img.data.set(img, y0 * iw * 4); M.maskImg.data.set(mask, y0 * iw * 4); n += y1 - y0;
        if (n < ih) { put(y0, y1, n); drawTerrain(); } else last = [y0, y1];
      },
      done: (F) => {
        if (job.cancel || !M) return;
        job.stop = null;
        // 描いてもらっている間に、筆などで地形を変えていたら、変えた後の形で描き直す
        if (H0.some((v, i) => v !== M.H[i]) || B0.some((v, i) => v !== M.B[i])) { put(last[0], last[1], n - 1); renderTerrainFull(); return; }
        E.giveFields(M.H, F);
        put(last[0], last[1], n);
        drawTerrain();
      },
      fail: (why) => { console.warn('画面の裏では地形を描けないので、画面の側で描きます', why); job.stop = null; if (!job.cancel && M) here(); },
    });
    if (job.stop) warmScene(job); else here();
  }
  /** 地形を描いてもらっている間に、木や町の絵と、地名の幅を用意しておく（そのあとの、地名や素材の絵が早くできる） */
  function warmScene(job) {
    if (M.scene) return;
    const m = viewMap(); const pk = palKey(); const g = document.createElement('canvas').getContext('2d'); let i = 0;
    const step = () => {
      if (!M || M.job !== job) return;
      const budget = sliceBudget(8); const t0 = performance.now();
      while (i < m.stamps.length && performance.now() - t0 < budget) {
        const s = m.stamps[i++]; const a = AS.BY_ID[s.a]; if (!a) continue;
        AS.sprite(s.a, s.v, pk, AS.lineScaleFor(s.s), s.tint);
        const name = stampName(s); if (name) { const f = stampLabelFont(s, a); measureLabel(g, name, f.size, f.weight, 'serif', 0); }
      }
      sliceUsed(t0);
      if (i < m.stamps.length) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  /**
   * 高さを変えたマスから、地形の絵が変わりうる所までの幅（地図の座標）。海岸からの距離（波線・海岸の影・海の深さの色）は
   * 変わったマスから FIELD_REACH マス先まで変わり、傾き・崖の計算と、マスの間をなめらかにつなぐ分（2マス）を足す
   */
  function fieldPad() { return (E.FIELD_REACH + 3) * M.map.cell + 2; }
  // 描き直す所は、8マス四方の区画ごとに印をつけて覚える（筆の跡が長く斜めでも、跡のまわりだけを描き直す）
  const TILE = 8;
  function tileMask() {
    const tw = Math.ceil(M.map.gw / TILE);
    const th = Math.ceil(M.map.gh / TILE);
    return { tw, th, a: new Uint8Array(tw * th) };
  }
  /** 地図の座標の範囲にかかる区画に印をつける */
  function tileRect(T, wx0, wy0, wx1, wy1) {
    const s = TILE * M.map.cell;
    const x0 = Math.max(0, Math.floor(wx0 / s));
    const x1 = Math.min(T.tw - 1, Math.floor((wx1 - 1e-6) / s));
    const y0 = Math.max(0, Math.floor(wy0 / s));
    const y1 = Math.min(T.th - 1, Math.floor((wy1 - 1e-6) / s));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) T.a[y * T.tw + x] = 1;
  }
  /** 地形のエンジンの「値が変わったマス」の印を消し、その場を控える（筆で塗り始める前・元に戻す前に呼ぶ） */
  function fieldsMark() {
    const F = E.terrainFields(M.H, M.map.gw, M.map.gh, M.map.cell);
    F.chg.fill(0);
    return F;
  }
  /** fieldsMark で控えた場が、今も同じ（地図全体で計算し直していない）なら、それを今の高さに合わせて返す（印が使える）。違えば null */
  function fieldsSince(F0) {
    if (!F0) return null;
    const F = E.terrainFields(M.H, M.map.gw, M.map.gh, M.map.cell);
    return F === F0 ? F : null;
  }
  /**
   * 地形の絵が変わりうる区画に印をつける。地形の絵の1画素は、まわり2マスまでのマスの値（高さ・地面・傾き・崖・
   * 海岸からの距離・近い海岸の点）を読む（地面の色の境目をゆらす分）ので、値が変わったマスから3マスの所までの区画。
   * 高さ・地面は前（H0・B0）と今（H1・B1）を比べ、ほかの値は地形のエンジンがつけた印（F.chg）を見る
   * （海岸の形が変わっても、波線などが本当に変わる所だけを描き直す）。F がなければ、広めに取る（tileChangesWide）
   */
  function tileChanges(T, H0, B0, H1, B1, F) {
    if (!F) return tileChangesWide(T, H0, B0, H1, B1);
    const gw = M.map.gw;
    const K = 3;
    const chg = F.chg;
    let any = false;
    for (let i = 0; i < H1.length; i++) {
      if (H0[i] === H1[i] && B0[i] === B1[i] && !chg[i]) continue;
      any = true;
      const x = i % gw;
      const y = (i - x) / gw;
      const tx0 = Math.max(0, Math.floor((x - K) / TILE));
      const tx1 = Math.min(T.tw - 1, Math.floor((x + K) / TILE));
      const ty0 = Math.max(0, Math.floor((y - K) / TILE));
      const ty1 = Math.min(T.th - 1, Math.floor((y + K) / TILE));
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) T.a[ty * T.tw + tx] = 1;
    }
    return any;
  }
  /**
   * 高さ（H）・地面（B）が変わったマスのまわりの区画に印をつける。海岸線にかかるマス（前か後で、まわりに陸と海の
   * 両方がある）の高さが変わると、海岸からの距離と近い海岸の点が変わるので、波線などが届く所まで（fieldPad）。
   * それ以外（陸の中・海の中の高さ、地面の色）は、傾きと崖が変わる筆と同じ3マス（となりの区画まで）。変わったマスがあれば true
   */
  function tileChangesWide(T, H0, B0, H1, B1) {
    const gw = M.map.gw;
    const gh = M.map.gh;
    const hT = new Uint8Array(T.a.length);
    const bT = new Uint8Array(T.a.length);
    const coastal = (H, x, y) => {
      const s = H[y * gw + x] > 0;
      for (let yy = Math.max(0, y - 1); yy <= Math.min(gh - 1, y + 1); yy++) for (let xx = Math.max(0, x - 1); xx <= Math.min(gw - 1, x + 1); xx++) if ((H[yy * gw + xx] > 0) !== s) return true;
      return false;
    };
    let any = false;
    for (let i = 0; i < H1.length; i++) {
      const hd = H0[i] !== H1[i];
      if (!hd && B0[i] === B1[i]) continue;
      const x = i % gw;
      const y = (i - x) / gw;
      const t = Math.floor(y / TILE) * T.tw + Math.floor(x / TILE);
      if (hd && (coastal(H0, x, y) || coastal(H1, x, y))) hT[t] = 1; else bT[t] = 1;
      any = true;
    }
    const grow = (src, k) => {
      for (let ty = 0; ty < T.th; ty++) {
        for (let tx = 0; tx < T.tw; tx++) {
          if (!src[ty * T.tw + tx]) continue;
          for (let y = Math.max(0, ty - k); y <= Math.min(T.th - 1, ty + k); y++) for (let x = Math.max(0, tx - k); x <= Math.min(T.tw - 1, tx + k); x++) T.a[y * T.tw + x] = 1;
        }
      }
    };
    grow(hT, Math.ceil(fieldPad() / (TILE * M.map.cell)));
    grow(bT, 1);
    return any;
  }
  /** 印をつけた区画を、横につながる帯ごとに、上から順に、こまに分けて描き直す */
  function renderTiles(T) {
    const s = TILE * M.map.cell;
    for (let ty = 0; ty < T.th; ty++) {
      let tx = 0;
      while (tx < T.tw) {
        if (!T.a[ty * T.tw + tx]) { tx++; continue; }
        const a = tx;
        while (tx < T.tw && T.a[ty * T.tw + tx]) tx++;
        renderTerrainPart(a * s, ty * s, tx * s, (ty + 1) * s);
      }
    }
  }
  /**
   * 地形の一部（地図の座標の範囲）を、上から帯に分けて、こまごとに描き直す（筆で変えた地形を元に戻す・やり直すとき、
   * 筆で塗り終えた後に、海岸の波線などが届く所まで仕上げるとき）。地図全体は描き直さず、地名や素材の絵は取っておいた
   * ものを重ねるので、筆で塗るときと同じように、変わった所が見えていく。描く範囲は順番に並べ、重なる範囲はまとめる
   */
  function renderTerrainPart(wx0, wy0, wx1, wy1) {
    const r = { x0: Math.max(0, wx0), x1: Math.min(M.W, wx1), y: Math.max(0, wy0), y1: Math.min(M.Hpx, wy1) };
    if (r.x1 <= r.x0 || r.y1 <= r.y) return;
    const o = M.tpart;
    if (o) {
      // 描き直している途中の範囲と重なれば、まとめる（重なった所を2度描かない。描き残しは、まとめた範囲で描く。
      // となり合うだけの帯はまとめない：まとめると、筆の跡を囲む大きな四角を描き直すことになる）
      for (let i = 0; i < o.rects.length; i++) {
        const q = o.rects[i];
        if (q.x0 < r.x1 && r.x0 < q.x1 && q.y < r.y1 && r.y < q.y1) {
          r.x0 = Math.min(r.x0, q.x0); r.x1 = Math.max(r.x1, q.x1); r.y = Math.min(r.y, q.y); r.y1 = Math.max(r.y1, q.y1);
          o.rects.splice(i, 1);
          i = -1;
        }
      }
      o.rects.push(r);
      return;
    }
    // rate：1ミリ秒に描ける画素の数（はじめは少なめに見積もり、描いた時間から見直す）
    const job = { rects: [r], rate: 100 };
    M.tpart = job;
    const step = () => {
      if (!M || M.tpart !== job) return;
      // 指やマウスで押している間（筆で塗る・物を動かす・線をなぞる・範囲を囲む・距離を測る・地図を動かす・拡大する）は休む
      // （操作のこまを先に描く。web.dev「Optimize long tasks」：急がない仕事は、操作への応答の後に回す）。手を離したら続ける。
      // 押した直後（まだ動かしていない）も休む（なぞり始めのこまに重ねない）。
      // 地形より上の層（陸の形に合わせた川・領域の塗り）をこまに分けて用意している間も休む（そちらを先に。1こまに重い仕事を重ねない）
      if (M.drag || M.pinch || M.navigating || (M.viewJob && M.viewJob.live)) { requestAnimationFrame(step); return; }
      // この こまの持ち時間を、ほかの仕事が使い切っていたら、次のこまに回す
      const budget = sliceBudget(10);
      if (budget <= 0) { requestAnimationFrame(step); return; }
      const t0 = performance.now();
      let el;
      while (job.rects.length && (el = performance.now() - t0) < budget) {
        const q = job.rects[0];
        // 1回に描く行の数は、帯の幅と描く速さから、1回6ミリ秒ほど（持ち時間の残りが少なければ、その分）になるように決める
        // （幅の広い帯で長く止めない）
        const wpx = Math.max(1, (q.x1 - q.x0) * M.res);
        const rows = Math.max(1, Math.min(64, Math.floor((job.rate * Math.min(6, budget - el)) / wpx)));
        const y2 = Math.min(q.y1, q.y + rows / M.res);
        const t1 = performance.now();
        // 陸地マスクが変わったか（筆で塗った後の仕上げでは、下書きでもマスクは正しく描いてあるので、ふつうは変わらない）
        if (terrainRect(q.x0, q.y, q.x1, y2, 1, true)) job.maskCh = true;
        const rate = (wpx * (y2 - q.y) * M.res) / Math.max(0.25, performance.now() - t1);
        job.rate = job.rate * 0.5 + rate * 0.5;
        q.y = y2;
        if (q.y >= q.y1) job.rects.shift();
      }
      sliceUsed(t0);
      if (job.rects.length) { requestAnimationFrame(step); drawTerrain(false); return; }
      M.tpart = null;
      exactPart();
      // 描き終えたら、陸地マスクが変わっていれば、その版を1回だけ上げる（マスクで切り抜く川・領域の塗りなどを描き直す。
      // 途中で上げると、そのたびに取っておいた層や作りかけの絵を捨てることになる）
      if (job.maskCh) M.maskRev++;
      drawTerrain(!!job.maskCh);
    };
    requestAnimationFrame(step);
  }

  /**
   * 地形の絵の一部（地図の座標の範囲）を描き直す。step：2 なら下書き。
   * keep：陸地マスクが変わったかを調べ、変わったときだけマスクの画像を直す（版は上げない。呼んだ側が、まとめて上げる）。
   * 返り値：陸地マスクが変わったか（keep のときだけ。そうでなければ、いつも版を上げて true）
   */
  function terrainRect(wx0, wy0, wx1, wy1, step, keep) {
    const r = M.res;
    const x0 = Math.max(0, Math.floor(wx0 * r));
    const y0 = Math.max(0, Math.floor(wy0 * r));
    const x1 = Math.min(M.base.width, Math.ceil(wx1 * r));
    const y1 = Math.min(M.base.height, Math.ceil(wy1 * r));
    if (x1 <= x0 || y1 <= y0) return false;
    const IW = M.maskImg.width;
    const md = M.maskImg.data;
    const w = x1 - x0;
    let before = null;
    if (keep) {
      before = new Uint8Array(w * (y1 - y0));
      for (let y = y0, k = 0; y < y1; y++) for (let i = (y * IW + x0) * 4 + 3, e = i + w * 4; i < e; i += 4) before[k++] = md[i];
    }
    E.renderTerrain(M.map, M.H, M.B, M.img, x0, y0, x1, y1, r, M.maskImg, 0, 0, step);
    M.baseCtx.putImageData(M.img, 0, 0, x0, y0, x1 - x0, y1 - y0);
    photoOnBase(x0, y0, x1, y1);
    punchDetail(x0 / r, y0 / r, x1 / r, y1 / r);
    let changed = true;
    if (before) {
      changed = false;
      for (let y = y0, k = 0; y < y1 && !changed; y++) for (let i = (y * IW + x0) * 4 + 3, e = i + w * 4; i < e; i += 4) if (before[k++] !== md[i]) { changed = true; break; }
    }
    if (changed) M.maskCtx.putImageData(M.maskImg, 0, 0, x0, y0, x1 - x0, y1 - y0);
    if (!keep) M.maskRev++;
    markLive(x0 / r, y0 / r, x1 / r, y1 / r);
    return changed;
  }

  function applyBrush(wx, wy) {
    const m = M.map;
    const tool = PREF.tool;
    if (tool === 'scatter') { scatterAt(wx, wy); return; }
    if (tool === 'erase') { eraseAt(wx, wy); return; }
    const cx = wx / m.cell - 0.5;
    const cy = wy / m.cell - 0.5;
    const r = PREF.brush.size;
    const st = PREF.brush.strength;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(m.gw - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(m.gh - 1, Math.ceil(cy + r));
    const H = M.H;
    const B = M.B;
    const gw = m.gw;
    const src = tool === 'relief' && PREF.relief === 'smooth' ? H.slice() : null;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d > 1) continue;
        // 中心はしっかり、縁はやわらかく
        const w = (d < 0.6 ? 1 : 1 - (d - 0.6) / 0.4) * st;
        const i = y * gw + x;
        const n = E.hash2(x, y, 77) - 0.5;
        if (tool === 'land') {
          const target = 0.1 + n * 0.05;
          if (H[i] < target) H[i] += (target - H[i]) * Math.min(1, w * 1.2);
        } else if (tool === 'water') {
          const target = -0.28 + n * 0.05;
          if (H[i] > target) H[i] += (target - H[i]) * Math.min(1, w * 1.2);
        } else if (tool === 'relief') {
          if (PREF.relief === 'raise') { if (H[i] > 0) H[i] = Math.min(1, H[i] + w * (0.08 + n * 0.05)); }
          else if (PREF.relief === 'lower') { if (H[i] > 0.02) H[i] = Math.max(0.02, H[i] - w * 0.08); }
          else {
            let s = 0;
            let c = 0;
            for (let yy = -1; yy <= 1; yy++) for (let xx = -1; xx <= 1; xx++) {
              const X = x + xx;
              const Y = y + yy;
              if (X < 0 || Y < 0 || X >= gw || Y >= m.gh) continue;
              s += src[Y * gw + X]; c++;
            }
            H[i] += (s / c - H[i]) * Math.min(1, w);
          }
        } else if (tool === 'ground') {
          if (w > 0.15 || d < 0.85) B[i] = PREF.biome;
        }
      }
    }
    const pad = 3 * m.cell + 2;
    markTerrain(x0 * m.cell - pad, y0 * m.cell - pad, (x1 + 1) * m.cell + pad, (y1 + 1) * m.cell + pad);
    drawTerrain();
  }

  // ───── 素材の散布・消しゴム ─────
  function buildHash(cellSize) {
    const grid = new Map();
    const key = (x, y) => Math.floor(x / cellSize) + ',' + Math.floor(y / cellSize);
    M.map.stamps.forEach((st) => {
      const k = key(st.x, st.y);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(st);
    });
    return { grid, cellSize, add(st) { const k = key(st.x, st.y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(st); } };
  }

  function nearAny(hash, x, y, r) {
    const cs = hash.cellSize;
    const ix = Math.floor(x / cs);
    const iy = Math.floor(y / cs);
    const n = Math.ceil(r / cs) + 1;
    for (let dy = -n; dy <= n; dy++) {
      for (let dx = -n; dx <= n; dx++) {
        const list = hash.grid.get((ix + dx) + ',' + (iy + dy));
        if (!list) continue;
        for (const st of list) {
          const a = AS.BY_ID[st.a];
          const rr = Math.max(r * 0.55, a ? a.size * 0.32 * st.s : 4);
          if (Math.abs(st.x - x) < rr && Math.abs(st.y - y) < rr * 0.7) return true;
        }
      }
    }
    return false;
  }

  function scatterAt(wx, wy) {
    const set = AS.SCATTER.find((s) => s.id === PREF.scatter.set) || AS.SCATTER[0];
    const R = PREF.scatter.size;
    const spacing = set.spacing / PREF.scatter.density * PREF.scatter.scale * natScale(set.assets[0]);
    if (!M.drag.hash) M.drag.hash = buildHash(Math.max(4, spacing));
    const tries = Math.max(2, Math.round((Math.PI * R * R) / (spacing * spacing) * 0.35));
    const m = M.map;
    let added = 0;
    const keys = [];
    for (let k = 0; k < tries; k++) {
      const a = Math.random() * Math.PI * 2;
      const rr = Math.sqrt(Math.random()) * R;
      const x = wx + Math.cos(a) * rr;
      const y = wy + Math.sin(a) * rr * 0.85;
      if (x < 2 || y < 2 || x > M.W - 2 || y > M.Hpx - 2) continue;
      const hh = E.sampleH(M.H, m.gw, m.gh, m.cell, x, y);
      if (set.land && hh <= 0.01) continue;
      if (set.water && hh > -0.02) continue;
      if (nearAny(M.drag.hash, x, y, spacing)) continue;
      const aid = set.assets[Math.floor(Math.random() * set.assets.length)];
      const st = { id: E.sid(), a: aid, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, s: Math.round(PREF.scatter.scale * natScale(aid) * (0.85 + Math.random() * 0.3) * 100) / 100, r: 0, f: Math.random() < 0.5, v: Math.floor(Math.random() * 8) };
      m.stamps.push(st);
      M.drag.hash.add(st);
      // まいた素材は、筆を離すまで、取っておいた絵（または場面の画像）の上に重ねて描く
      (M.drag.added || (M.drag.added = new Set())).add('stamp:' + st.id);
      keys.push('stamp:' + st.id);
      added++;
    }
    if (added) { M.drag.changed = true; sortStamps(); markAdd(keys); draw(); }
  }

  function eraseAt(wx, wy) {
    if (layerLocked('stamps')) return;
    if (!M.drag.changed && M.drag.under !== 'line') M.drag.under = eraseMiss(wx, wy) || M.drag.under;
    const R = PREF.erase.size;
    const gone = [];
    M.map.stamps = M.map.stamps.filter((st) => { const keep = Math.hypot(st.x - wx, (st.y - wy) * 1.1) > R; if (!keep) gone.push(st); return keep; });
    if (gone.length) {
      M.drag.changed = true;
      // 消した素材は、こまごとに、その所だけ絵を描き直す（erasePatch）
      (M.drag.erased || (M.drag.erased = [])).push(...gone);
      draw();
    }
  }

  /** 消しゴムの下にある、「消す」では消えない物：'line'（道・川・文字）か 'land'（陸） */
  function eraseMiss(wx, wy) {
    const it = hitTest(wx, wy, false, true);
    if (it && it.k !== 'stamp' && it.k !== 'area') return 'line';
    return E.sampleH(M.H, M.map.gw, M.map.gh, M.map.cell, wx, wy) > 0 ? 'land' : null;
  }

  /**
   * 「消す」でなぞったのに、消える物がなかったとき：何の道具なら消えるかを、その場で知らせる
   * （本人の声 2026-12-25：「地図機能で、陸とかって消せなくなってません？」「説明で書いてくれると嬉しいです」）。
   * 木を1本ずつ消していて、少し外しただけのときに何度も出ないよう、しばらく（1分）は出さない
   */
  let eraseTold = 0; // 前に知らせた時刻
  function tellErase(d) {
    if (!d.under || d.changed) return;
    const now = Date.now();
    if (now - eraseTold < 60000) return;
    eraseTold = now;
    if (d.under === 'line') toast('道・川・文字は「消す」では消えません。「選択」で選んで削除します', null, { label: '「選択」にする', onClick: () => { if (M && M.map) setTool('select', true); } });
    else toast('陸は「消す」では消えません。「海・湖」でなぞると消えます', null, { label: '「海・湖」にする', onClick: () => { if (M && M.map) setTool('water', true); } });
  }

  /** 素材の描く順：前後の指定（z）→ 奥（上）から手前（下）へ */
  function sortStamps() { M.map.stamps.sort((a, b) => ((a.z || 0) - (b.z || 0)) || (a.y - b.y)); }
  function setStampZ(obj, where) {
    const zs = M.map.stamps.map((x) => x.z || 0);
    obj.z = where === 'front' ? Math.max(0, ...zs) + 1 : where === 'back' ? Math.min(0, ...zs) - 1 : 0;
    if (!obj.z) delete obj.z;
    sortStamps();
  }

  // ───── 元に戻す ─────
  function snapshot() {
    const d = M.low || M; // くわしい地図を見せている間も、控えるのは、もとの地図（と、見せている地図の物）
    const m = d.map;
    const s = {
      H: d.H.slice(), B: d.B.slice(), v: JSON.stringify({ stamps: m.stamps, lines: m.lines, areas: m.areas, labels: m.labels, style: m.style, layers: m.layers, seed: m.seed, name: m.name }),
      // 場面の画像が、この中身どおりに描き終えてあるときは、その画像の版（この中身に戻すとき、取っておいた画像を使える）
      gen: !M.low && sceneExact() ? M.sceneGen || 0 : -1,
    };
    if (m.real) s.real = JSON.stringify(m.real);
    if (M.low) s.sheet = ZOOM.snap();
    return s;
  }
  /** 場面の画像が、今の中身・地形どおりに描き終えてある */
  function sceneExact() { return !!(M.scene && !M.sceneDirty && !M.sceneStandIn && !M.job && !M.tpart); }
  /** 中身（元に戻すの写し）のほかに、場面の画像の絵を左右するもの（到達圏の表示・画面の画素の細かさ） */
  function sceneEnv() { const r = M.reach; return M.dpr + '|' + (r ? r.stampId + ':' + r.mode : ''); }

  // 元に戻す・やり直すときに地図全体を描き直さない（川や木が多いと、スマホでは描き直しで画面が止まる）ように、
  // 操作する前の中身の場面の画像を取っておく。同じ写し（snap）に戻ったときだけ使う。
  // 新しい順に4枚・合わせて800万画素まで（スマホのメモリを使いすぎない。1枚が大きすぎるものは取っておかない）
  function keepScene(s) {
    if (!s || !(s.gen >= 0) || s.gen !== (M.sceneGen || 0) || !M.scene || !spareOk(M.scene.canvas)) return;
    const list = (M.kept || []).concat([{ snap: s, canvas: M.scene.canvas, scale: M.scene.scale, env: M.scene.env }]);
    const seen = new Set();
    let px = 0;
    let from = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      const c = list[i].canvas;
      if (!seen.has(c)) { seen.add(c); px += c.width * c.height; }
      if (seen.size > 4 || px > 8e6) { from = i + 1; break; }
    }
    setKept(list.slice(from));
  }
  function isKept(c) { return !!(M.kept && M.kept.some((k) => k.canvas === c)); }
  /** 取っておく画像を入れ替える（使わなくなった画像は、場面の画像を作り直すときの予備にする） */
  function setKept(list) {
    const old = M.kept || [];
    M.kept = list;
    for (const k of old) {
      const c = k.canvas;
      if (!M.sceneSpare && c !== (M.scene && M.scene.canvas) && !isKept(c)) M.sceneSpare = spareOk(c);
    }
  }
  /** 元に戻す・やり直すの写しにもうない中身の画像は手放す */
  function pruneKept() {
    if (!M.kept || !M.kept.length) return;
    const live = new Set(M.undo.concat(M.redo));
    setKept(M.kept.filter((k) => live.has(k.snap)));
  }
  /** 地図の絵そのものが変わった（字の形や素材の絵を読み込んだ）：取っておいた画像は、もう使えない */
  function dropKept() { if (M && M.kept && M.kept.length) setKept([]); }
  /**
   * 写し s の中身に戻した直後（地形・見た目は変わらないとき）：取っておいた画像があれば、それを場面の画像にする
   * （地図全体を描き直さない）。今の場面の画像（cur の中身どおりなら）は、やり直す・元に戻すときのために取っておく
   */
  function useKept(s, cur) {
    const K = M.kept && M.kept.find((k) => k.snap === s);
    keepScene(cur);
    if (!K || !M.scene || M.job || M.tpart || K.env !== sceneEnv()) return;
    cancelSceneJob();
    const old = M.scene.canvas;
    if (K.canvas !== old) {
      M.scene.canvas = K.canvas;
      if (!M.sceneSpare && !isKept(old)) M.sceneSpare = spareOk(old);
    }
    M.scene.scale = K.scale;
    M.scene.env = K.env;
    M.sceneGen = (M.sceneGen || 0) + 1;
    M.sceneRev = M.contentRev;
    sceneFresh();
    // 取っておいた層の絵は、戻す前の中身なので手放す
    if (M.live && liveOld(M.live)) M.live = null;
    M.livePending = null;
    if (TERRAIN_TOOLS.includes(PREF.tool)) scheduleLivePrep();
  }
  function restore(s, cur) {
    if (M.low) {
      // くわしい地図の上でしたことを、同じ地図の上で戻す。ほかの所でしたことなら、もとの地図に戻ってから
      if (ZOOM.restore(s, sameArr)) { M.sel = M.sel.filter((x) => findObj(x.k, x.id)); M.vertex = null; renderInspector(); draw(); return; }
      ZOOM.leave(true);
    }
    restoreBase(s, cur);
    // 拡大のための控えも戻す（地形を戻したことが、「本人が変えた所」に数えられないように、あとで）
    if (s.real) M.map.real = JSON.parse(s.real);
  }
  function restoreBase(s, cur) {
    const m = M.map;
    const terrainChanged = !sameArr(M.H, s.H) || !sameArr(M.B, s.B);
    // 筆で地形を変えただけの操作を元に戻す・やり直すとき（ほかの中身は同じ）：変わったマスのまわりだけを、
    // こまに分けて描き直す（筆で塗るときと同じ。地図全体を描き直して、しばらく前の絵のままになることがない）
    if (terrainChanged && cur && cur.v === s.v && !M.job && M.H.length === s.H.length && M.B.length === s.B.length) {
      // 高さが変わったマスのまわりは、海岸の波線などが届く所まで描き直す（地面の色だけなら、筆と同じ幅で足りる）
      const T = tileMask();
      const fm = fieldsMark();
      const H0 = M.H.slice();
      const B0 = M.B.slice();
      // 高さの配列はそのまま使い続ける（海岸からの距離などを、変わった所のまわりだけ計算し直せる）
      M.H.set(s.H);
      M.B.set(s.B);
      tileChanges(T, H0, B0, M.H, M.B, fieldsSince(fm));
      commit(true);
      renderTiles(T);
      // 地名や素材などの層を取っておいていないときは、新しい絵をこまに分けて作り終えるまで、前の絵のままにしておく
      // （地図全体を一度に描き直して止まらない。変わるのは筆で塗った所だけ）
      M.sceneStandIn = true;
      renderInspector();
      return;
    }
    const look = (st) => st.palette + st.hillshade + st.ripples;
    const before = look(m.style);
    const v = JSON.parse(s.v);
    // 手を離した後に、取っておいた絵に動かした物・まいた物を重ねて見せている間：元に戻して変わる物が、その重ねている物だけなら、
    // 戻した後も同じ絵に重ねて見せ、場面の画像はこまに分けて作り直す（元に戻した瞬間に地図全体を一度に描き直して止まらないように）
    const P = M.livePending;
    const rev0 = M.contentRev || 0;
    const ch = terrainChanged ? null : changedKeys(m, v);
    const onLive = !!(ch && P && M.live && M.live.drag === P.drag && P.rev === rev0 && M.live.key === liveKey(curView())
      && [...ch.keys].every((k) => P.only.has(k)));
    // 地形が同じなら、高さの配列はそのまま使う（新しい配列にすると、海岸からの距離などの計算を地図全体でやり直すことになる）
    if (terrainChanged) {
      M.H = s.H.slice();
      M.B = s.B.slice();
    }
    Object.assign(m, v);
    // 元に戻した後も、まだあるものは選んだままにする
    M.sel = M.sel.filter((x) => findObj(x.k, x.id));
    if (M.sel.length !== 1) M.vertex = null;
    const lookChanged = before !== look(m.style);
    if (terrainChanged || lookChanged) renderTerrainFull();
    commit(terrainChanged);
    applyScreenGrade();
    renderInspector();
    // 物が足されるだけ（消した物を元に戻す・まいた物をやり直す）：物を置いたときと同じく、今の絵に足した物を重ねて見せ、
    // 場面の画像はこまに分けて作り直す
    if (!onLive && ch && ch.keys.size && ch.adds === ch.keys.size) markAdd([...ch.keys]);
    draw();
    if (onLive && !lookChanged && M.livePending === P) P.rev = M.contentRev;
    // 地形も見た目も変わらないとき：この中身の場面の画像を取っておいてあれば、それに差し替える（すぐ戻る）
    if (!terrainChanged && !lookChanged) useKept(s, cur);
  }
  /**
   * 今の中身（m）から写しの中身（v）に戻すときに変わる物の印 keys（'stamp:id' など。足される・消される物も）と、
   * そのうち足される物の数 adds。素材・線・領域・文字のほか（配色・表示の設定・名前など）や、重なりの順が変わるときは null
   */
  function changedKeys(m, v) {
    const js = (x) => JSON.stringify(x === undefined ? null : x);
    if (js(m.style) !== js(v.style) || js(m.layers) !== js(v.layers) || m.seed !== v.seed || m.name !== v.name) return null;
    const keys = new Set();
    let adds = 0;
    for (const k of ['stamp', 'path', 'area', 'label']) {
      const list = listOf(k);
      const a = m[list] || [];
      const b = v[list] || [];
      const bm = new Map(b.map((o) => [o.id, o]));
      const am = new Set(a.map((o) => o.id));
      for (const o of a) {
        const q = bm.get(o.id);
        if (!q || js(q) !== js(o)) keys.add(k + ':' + o.id);
      }
      for (const o of b) if (!am.has(o.id)) { keys.add(k + ':' + o.id); adds++; }
      // 変わらない物どうしの重なりの順が違う（前へ・後ろへ出した、など）：重ねるだけでは描けない。
      // 変わる物（動かした物など）は、作り直すまで上に重ねて描くので、その順は問わない（素材は南北の位置で並べ直すので、動かすと順が変わる）
      const same = (o) => bm.has(o.id) && am.has(o.id) && !keys.has(k + ':' + o.id);
      const oa = a.filter(same).map((o) => o.id);
      const ob = b.filter(same).map((o) => o.id);
      if (oa.join('\n') !== ob.join('\n')) return null;
    }
    return { keys, adds };
  }
  function sameArr(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
    return true;
  }
  function pushUndo(snap) {
    const s = snap || snapshot();
    M.undo.push(s);
    if (M.undo.length > 40) M.undo.shift();
    M.redo = [];
    // 操作する前の場面の画像（まだ描き直していなければ）を、元に戻すときのために取っておく
    keepScene(s);
    pruneKept();
    updateUndoButtons();
  }
  function undo() {
    if (!M.undo.length) return;
    const cur = snapshot();
    M.redo.push(cur);
    restore(M.undo.pop(), cur);
    pruneKept();
    updateUndoButtons();
  }
  function redo() {
    if (!M.redo.length) return;
    const cur = snapshot();
    M.undo.push(cur);
    restore(M.redo.pop(), cur);
    pruneKept();
    updateUndoButtons();
  }
  function updateUndoButtons() {
    if (M.undoBtn) M.undoBtn.disabled = !M.undo.length;
    if (M.redoBtn) M.redoBtn.disabled = !M.redo.length;
  }

  function commit(terrain) {
    if (M.low) { ZOOM.commit(); return; } // くわしい地図の上で直した：もとの地図へ書き戻す
    const m = M.map;
    M.editRev = (M.editRev || 0) + 1;
    if (terrain) M.terrainRev = (M.terrainRev || 0) + 1;
    if (terrain) {
      if (m.real) ZOOM.ground(m.height, m.biome);
      m.height = E.encodeHeights(M.H);
      m.biome = E.encodeBiomes(M.B);
    }
    m.updatedAt = Date.now();
    NS.App.touch();
  }

  // ───── レイヤー ─────
  const LAYERS = [['terrain', '地形'], ['areas', '領域'], ['paths', '道・川'], ['stamps', '素材'], ['labels', '文字'], ['deco', '枠・縮尺・題名・重ねる線']];
  function layerHidden(k) { return !!(M.map.layers[k] && M.map.layers[k].hidden); }
  function layerLocked(k) { return !!(M.map.layers[k] && (M.map.layers[k].locked || M.map.layers[k].hidden)); }
  function layersPane() {
    const box = h('div', { class: 'layers-pane' }, h('div', { class: 'small muted' }, 'レイヤー（目＝表示、鍵＝ロック）'));
    LAYERS.forEach(([k, label]) => {
      const L = M.map.layers[k] = M.map.layers[k] || {};
      const row = h('div', { class: 'layer-row' + (L.hidden ? ' off' : '') }, h('span', null, label));
      const eye = btn('', { icon: L.hidden ? 'eyeoff' : 'eye', ghost: true, small: true, title: L.hidden ? '表示する' : '隠す' });
      const lock = btn('', { icon: L.locked ? 'lock' : 'unlock', ghost: true, small: true, title: L.locked ? 'ロックを外す' : 'ロック（選択・編集できなくする）' });
      eye.addEventListener('click', () => { L.hidden = !L.hidden; commit(); draw(); clear(eye).appendChild(icon(L.hidden ? 'eyeoff' : 'eye', 18)); row.classList.toggle('off', !!L.hidden); });
      lock.addEventListener('click', () => { L.locked = !L.locked; commit(); clear(lock).appendChild(icon(L.locked ? 'lock' : 'unlock', 18)); });
      row.append(k === 'terrain' || k === 'deco' ? h('span') : lock, eye);
      box.appendChild(row);
    });
    return box;
  }

  // ───── 入力 ─────
  function bindEvents() {
    // 動かしている間は、受け皿（M.pad）が canvas の上に出る。どちらにさわっても、同じように動く
    const on = (name, fn, opts) => [M.canvas, M.pad].forEach((c) => c.addEventListener(name, fn, opts));
    on('pointerdown', onDown);
    on('pointermove', onMove);
    on('pointerup', onUp);
    on('pointercancel', onUp);
    M.canvas.addEventListener('pointerleave', () => { M.hover = null; if (!GLIDE.on()) draw(true); }); // 動かしている間なら、止まったときに描き直す
    on('contextmenu', (e) => e.preventDefault());
    on('dblclick', (e) => {
      if (M.draft) { e.preventDefault(); finishDraft(); return; }
      if (PREF.tool === 'measure' && M.measure && !M.measure.done) {
        e.preventDefault();
        M.measure.done = true;
        updateHint();
        renderInspector();
        draw(true);
      }
    });
    on('wheel', (e) => {
      e.preventDefault();
      ZOOM.wheel();
      const w = toWorld(e);
      if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        zoomBy(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), w.sx, w.sy);
      } else {
        M.ox -= e.deltaX;
        M.userMoved = true;
        glide();
      }
    }, { passive: false });
    M.onKey = onKey;
    M.onKeyUp = (e) => { if (e.key === ' ' && M) { M.space = false; if (M.canvas) M.canvas.classList.remove('panning'); } };
    document.addEventListener('keydown', M.onKey);
    document.addEventListener('keyup', M.onKeyUp);
  }

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /** キー操作の一覧 */
  function showShortcuts() {
    const rows = (list) => h('table', { class: 'kbd-table' }, h('tbody', null, list.map(([k, d]) => h('tr', null,
      h('td', null, k.split(' / ').map((x, i) => [i ? ' / ' : '', h('kbd', null, x)])), h('td', null, d)))));
    UI.modal({
      title: '地図のキー操作',
      wide: true,
      body: h('div', { class: 'kbd-grid' },
        h('section', null, h('h3', { class: 'panel-h' }, '道具'), rows(TOOLS.map((t) => [t.key.toUpperCase(), t.label]))),
        h('section', null, h('h3', { class: 'panel-h' }, '編集'), rows([
          ['Ctrl+Z', '元に戻す'], ['Ctrl+Shift+Z / Ctrl+Y', 'やり直す'], ['Ctrl+C / Ctrl+V', 'コピー・貼り付け'], ['Ctrl+D', '複製'],
          ['Ctrl+A', '素材をすべて選ぶ'], ['Delete', '選んだものを消す'], ['矢印', '1ずつ動かす（Shift で10）'], ['Q / E', '15°ずつ回す'],
          ['[ / ]', 'ブラシ・素材の大きさ'], ['Esc', '選択や描きかけの線を取り消す'], ['Enter', '描いている線・領域を確定'],
        ])),
        h('section', null, h('h3', { class: 'panel-h' }, '表示'), rows([
          ['ホイール / ピンチ', '拡大・縮小'], ['スペース+ドラッグ', '地図を動かす（中ボタン・2本指でも）'], ['+ / -', '拡大・縮小'], ['0', '全体を表示'], ['?', 'この一覧'],
        ]), h('p', { class: 'small muted' }, '選んだ素材・文字は、角の四角をドラッグで大きさ、上の丸をドラッグで向きを変えられます（Shift で15°刻み）。'))),
      actions: [{ label: '閉じる', primary: true }],
    });
  }

  function onKey(e) {
    if (!M || !M.map) return;
    const tag = (e.target && e.target.tagName) || '';
    const typing = /INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable);
    const mod = e.ctrlKey || e.metaKey;
    if (document.querySelector('.modal-overlay')) return;
    if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); redo(); return; }
    if (typing) return;
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSel(); return; }
    if (mod && e.key.toLowerCase() === 'c') { copySel(); return; }
    if (mod && e.key.toLowerCase() === 'v') { pasteSel(); return; }
    if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); ZOOM.leave(true); M.sel = M.map.stamps.map((s) => ({ k: 'stamp', id: s.id })); renderInspector(); draw(true); return; }
    if (e.key === ' ') { M.space = true; M.canvas.classList.add('panning'); e.preventDefault(); return; }
    if (M.regionPick && e.key === 'Escape') { M.regionPick = false; M.drag = null; updateHint(); draw(true); return; }
    if (M.measure && PREF.tool === 'measure') {
      if (e.key === 'Escape') { M.measure = null; updateHint(); renderInspector(); draw(true); return; }
      if (e.key === 'Enter') { M.measure.done = true; updateHint(); renderInspector(); draw(true); return; }
      if (e.key === 'Backspace' || e.key === 'Delete') {
        e.preventDefault();
        M.measure.pts.pop();
        M.measure.done = false;
        if (!M.measure.pts.length) M.measure = null;
        updateHint(); renderInspector(); draw(true);
        return;
      }
    }
    if (e.key === 'Escape') {
      // 下書き・選んだ物を先に終わらせ、ほかに終わらせるものが無いときだけ、画面いっぱいをやめる
      if (M.draft) { M.draft = null; updateHint(); draw(true); } else if (PREF.tool === 'area' && NAT.escape()) draw(true);
      else if (M.sel.length || M.vertex) { M.sel = []; M.vertex = null; renderInspector(); draw(true); }
      else if (FULL.full) { FULL.setFull(false); syncScreen(); resize(); }
      else { M.sel = []; M.vertex = null; renderInspector(); draw(true); }
      return;
    }
    if (e.key === 'Enter' && M.draft) { finishDraft(); return; }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      if (M.draft) { M.draft.pop(); if (!M.draft.length) M.draft = null; updateHint(); draw(true); e.preventDefault(); return; }
      if (M.sel.length) { deleteSelection(); e.preventDefault(); return; }
    }
    if (e.key.startsWith('Arrow') && M.sel.length) {
      e.preventDefault();
      const d = e.shiftKey ? 10 : 1;
      const dx = e.key === 'ArrowLeft' ? -d : e.key === 'ArrowRight' ? d : 0;
      const dy = e.key === 'ArrowUp' ? -d : e.key === 'ArrowDown' ? d : 0;
      if (selObjs().every((o) => (o.k === 'area' && A.fixed(o.obj)) || ZOOM.fixed(o))) return;
      pushUndo();
      moveSel(dx, dy);
      commit();
      draw();
      return;
    }
    if (e.key === '?') { showShortcuts(); return; }
    if (e.key === '+' || e.key === '=') { zoomBy(1.25); return; }
    if (e.key === '-') { zoomBy(0.8); return; }
    if (e.key === '0') { fit(); return; }
    if (e.key === 'q' || e.key === 'e') {
      const da = e.key === 'q' ? -15 : 15;
      if (PREF.tool === 'stamp') { PREF.stamp.r = ((PREF.stamp.r + da) % 360 + 360) % 360; savePref(); renderInspector(); draw(); return; }
      const items = selObjs().filter((o) => o.k === 'stamp' || o.k === 'label');
      if (items.length) {
        pushUndo();
        items.forEach((o) => { if (o.k === 'stamp') o.obj.r = (((o.obj.r || 0) + da) % 360 + 360) % 360; else o.obj.rotation = clamp((o.obj.rotation || 0) + da, -90, 90); });
        commit();
        renderInspector();
        draw();
      }
      return;
    }
    if (e.key === '[' || e.key === ']') {
      const f = e.key === '[' ? 1 / 1.15 : 1.15;
      if (PREF.tool === 'stamp') PREF.stamp.s = clamp(PREF.stamp.s * f, 0.2, 6);
      else if (PREF.tool === 'scatter') PREF.scatter.size = clamp(PREF.scatter.size * f, 4, 200);
      else if (PREF.tool === 'erase') PREF.erase.size = clamp(PREF.erase.size * f, 3, 200);
      else if (PREF.tool === 'area') { if (!NAT.ring()) return; NAT.sizeBy(f); }
      else PREF.brush.size = clamp(Math.round(PREF.brush.size * f) || 1, 1, 40);
      savePref();
      renderInspector();
      draw();
      return;
    }
    if (!mod && !e.altKey) {
      const t = TOOLS.find((x) => x.key === e.key.toLowerCase());
      if (t) setTool(t.id);
    }
  }

  function onDown(e) {
    M.canvas.focus({ preventScroll: true });
    try { M.canvas.setPointerCapture(e.pointerId); } catch (err) { /* 無視 */ }
    const w = toWorld(e);
    M.pointers.set(e.pointerId, { sx: w.sx, sy: w.sy });
    if (M.pointers.size === 2) {
      const [a, b] = Array.from(M.pointers.values());
      M.pinch = { d: Math.hypot(a.sx - b.sx, a.sy - b.sy) || 1, cx: (a.sx + b.sx) / 2, cy: (a.sy + b.sy) / 2, zoom: M.zoom, ox: M.ox, oy: M.oy };
      if (M.drag && M.drag.kind === 'stroke') endStroke();
      NAT.cancel(); // 国の範囲をなぞりかけていたら、やめる（2本指で地図を動かしたいだけのことが多い）
      M.drag = null;
      M.freehand = null;
      return;
    }
    if (M.pointers.size > 2) return;
    if (M.regionPick) { M.drag = { kind: 'region', start: w, end: w }; return; }
    const tool = PREF.tool;
    if (e.button === 1 || e.button === 2 || tool === 'pan' || M.space) {
      M.drag = { kind: 'pan', sx: w.sx, sy: w.sy, ox: M.ox, oy: M.oy };
      return;
    }
    const def = TOOLS.find((t) => t.id === tool);
    if (def && def.brush) {
      if ((def.terrain || tool === 'ground') && layerLocked('terrain')) { toast('地形レイヤーが隠れているか、ロックされています'); return; }
      if ((tool === 'scatter' || tool === 'erase') && layerLocked('stamps')) { toast('素材レイヤーが隠れているか、ロックされています'); return; }
      M.drag = { kind: 'stroke', last: w, snap: snapshot(), changed: false };
      // 地形の筆：地形の絵が読む値（傾き・海岸からの距離など）が変わったマスを、ここから覚えておく（手を離したら、そのまわりだけ仕上げる）
      if (TERRAIN_TOOLS.includes(tool)) M.drag.fm = fieldsMark();
      if (tool === 'scatter') adoptLive(M.drag);
      // 消しゴム：消し始める前に、画面に出ている地図の絵の元を控える（消した所だけ描き直すため）
      if (tool === 'erase') M.drag.base0 = grabBase();
      applyBrush(w.x, w.y);
      if (def.terrain || tool === 'ground') M.drag.changed = true;
      return;
    }
    if (tool === 'stamp') {
      if (layerLocked('stamps')) { toast('素材レイヤーが隠れているか、ロックされています'); return; }
      pushUndo();
      const a = AS.BY_ID[PREF.stamp.a] || AS.ASSETS[0];
      const st = {
        id: E.sid(), a: a.id, x: round1(w.x), y: round1(w.y), s: Math.round(PREF.stamp.s * natScale(a.id) * 100) / 100, r: PREF.stamp.r,
        f: PREF.stamp.randFlip && !a.anchor && a.cat !== '地図記号' ? Math.random() < 0.5 : false,
        v: PREF.stamp.randVar ? Math.floor(Math.random() * a.variants) : 0,
      };
      M.map.stamps.push(st);
      sortStamps();
      commit();
      markAdd(['stamp:' + st.id]);
      draw();
      return;
    }
    if (tool === 'area' && NAT.down(w)) { draw(true); return; }
    if (tool === 'path' || tool === 'area') {
      if (layerLocked(tool === 'path' ? 'paths' : 'areas')) { toast('レイヤーが隠れているか、ロックされています'); return; }
      if (M.draft) {
        if (tool === 'area' && M.draft.length >= 3) {
          const f = M.draft[0];
          if (Math.hypot(f[0] - w.x, f[1] - w.y) * M.zoom < 12) { finishDraft(); return; }
        }
        M.draft.push([round1(w.x), round1(w.y)]);
        updateHint();
        draw(true);
        return;
      }
      M.freehand = { start: w, pts: [[round1(w.x), round1(w.y)]], active: false };
      M.drag = { kind: 'freehand' };
      return;
    }
    if (tool === 'measure') {
      M.drag = { kind: 'measure', start: w, active: false, pts: [[round1(w.x), round1(w.y)]] };
      return;
    }
    if (tool === 'label') {
      if (layerLocked('labels')) { toast('文字レイヤーが隠れているか、ロックされています'); return; }
      pushUndo();
      const st = LABEL_STYLES[PREF.label.style] || LABEL_STYLES.region;
      const lb = { id: UI.uid('lb'), x: round1(w.x), y: round1(w.y), text: PREF.label.style === 'title' ? M.map.name : '地名', style: PREF.label.style, size: st.size, rotation: 0, vertical: false, curve: 0 };
      M.map.labels.push(lb);
      setTool('select');
      M.sel = [{ k: 'label', id: lb.id }];
      commit();
      setSheet(true);
      renderInspector(true);
      markAdd(['label:' + lb.id]);
      draw();
      return;
    }
    // 選択：まず取っ手（大きさ・向き）
    const hd = handleAt(w, e.pointerType === 'touch');
    if (hd) {
      const o = hd.tb.obj;
      M.drag = {
        kind: hd.kind, start: w, moved: false, k: hd.tb.k, id: o.id, cx: hd.tb.cx, cy: hd.tb.cy,
        d0: Math.max(1e-3, Math.hypot(w.x - hd.tb.cx, w.y - hd.tb.cy)), a0: Math.atan2(w.y - hd.tb.cy, w.x - hd.tb.cx),
        s0: hd.tb.k === 'stamp' ? o.s : (o.size || (LABEL_STYLES[o.style] || LABEL_STYLES.region).size),
        r0: hd.tb.deg, snap: snapshot(), orig0: hd.tb.k === 'stamp' ? Object.assign({}, o) : null, base0: grabBase(),
      };
      return;
    }
    M.finger = e.pointerType === 'touch';
    const before = M.sel;
    let hit = hitTest(w.x, w.y);
    // 光っている国の、同じ所をもう一度押した：そこにある木や山などを選ぶ（なければ、国のまま）
    const again = M.tapAt && Math.hypot(w.x - M.tapAt[0], w.y - M.tapAt[1]) * M.zoom < 14;
    M.tapAt = [w.x, w.y];
    if (again && hit && hit.k === 'area' && !e.shiftKey && NAT.litKey() && NAT.litKey() === A.keyOf(findObj('area', hit.id))) {
      const low = hitTest(w.x, w.y, true, true);
      if (low && low.k !== 'area') hit = low;
    }
    // 指で、選んでいる物の枠の中を押したとき：上に別の物が重なっていても、選んでいる物をつかむ
    // （「タップで選んでから、なぞって動かす」ときに、重なった別の物に取られて地図が動いてしまわないように）
    if (e.pointerType === 'touch' && !e.shiftKey && M.sel.length === 1 && !(hit && hit.k === M.sel[0].k && hit.id === M.sel[0].id)) {
      const tb = transformBox();
      if (tb) {
        const c = tb.corners;
        const side = (a, b) => (b[0] - a[0]) * (w.y - a[1]) - (b[1] - a[1]) * (w.x - a[0]);
        const s0 = side(c[0], c[1]); const s1 = side(c[1], c[2]); const s2 = side(c[2], c[3]); const s3 = side(c[3], c[0]);
        const inside = (s0 >= 0 && s1 >= 0 && s2 >= 0 && s3 >= 0) || (s0 <= 0 && s1 <= 0 && s2 <= 0 && s3 <= 0);
        if (inside) hit = { k: M.sel[0].k, id: M.sel[0].id };
      }
    }
    // 文字（地名）の下に素材が重なっているとき：文字を選んでいて同じ所をもう一度押したら、下の素材を選ぶ（指を離したとき）。
    // 選んでいる素材が文字の下にあれば、そこを押してもその素材のまま（つかんで動かせる）
    let under = null;
    let cycle = null;
    if (hit && hit.k === 'label' && !e.shiftKey) {
      under = hitTest(w.x, w.y, true);
      if (under && under.k !== 'stamp') under = null;
      if (under && M.sel.length === 1 && M.sel[0].k === 'stamp' && M.sel[0].id === under.id) hit = under;
      else if (under && M.sel.length === 1 && M.sel[0].k === 'label' && M.sel[0].id === hit.id) cycle = under;
    }
    if (hit && hit.inside && !e.shiftKey) {
      // 領域（国など）の中は、押すと選ぶだけ。なぞっても、領域は動かさない（指なら地図が動き、マウスなら囲んで選ぶ）。
      // 国は陸いっぱいに広がるので、見る所を変えたいだけのときに、国の範囲をずらしてしまわないように。動かすのは、縁をつかんだとき
      const pick = { k: hit.k, id: hit.id, vertex: null };
      if (e.pointerType === 'touch') M.drag = { kind: 'pan', sx: w.sx, sy: w.sy, ox: M.ox, oy: M.oy, start: w, tapSel: pick, sheet: NS.Shape.drawers() };
      else {
        M.sel = [{ k: hit.k, id: hit.id }];
        M.vertex = null;
        M.drag = { kind: 'box', start: w, end: w, pick, sheet: NS.Shape.drawers() };
      }
    } else if (hit && e.pointerType === 'touch' && !e.shiftKey && !M.sel.some((s) => s.k === hit.k && s.id === hit.id)) {
      // 指では、まだ選んでいない物（道・山・町など）の上から なぞっても、物は動かさずに地図を動かす（見る所を変えたいだけのときに、
      // 物を動かしてしまわないように）。動かさずに離したら（タップ）、それを選ぶ。選んだ物は、なぞると動かせる
      // （地図アプリで、指でなぞると地図が動き、印を動かすのは決まった操作をしたときだけなのと同じ）
      if (under && !UI.lsGet('tsuzuri.map.underHint', false) && !document.documentElement.classList.contains('touring')) {
        UI.lsSet('tsuzuri.map.underHint', true);
        toast('文字の下に素材があります。同じ所をもう一度押すと、下の素材を選べます', 'info');
      }
      M.drag = { kind: 'pan', sx: w.sx, sy: w.sy, ox: M.ox, oy: M.oy, start: w, tapSel: { k: hit.k, id: hit.id, vertex: hit.vertex != null ? hit.vertex : null }, sheet: NS.Shape.drawers() };
    } else if (hit) {
      const already = M.sel.some((s) => s.k === hit.k && s.id === hit.id);
      // はじめて文字の下の素材に出会ったとき、一度だけ知らせる（使い方の案内の間は、案内の吹き出しが知らせる）
      if (under && !already && hit.k === 'label' && !UI.lsGet('tsuzuri.map.underHint', false) && !document.documentElement.classList.contains('touring')) {
        UI.lsSet('tsuzuri.map.underHint', true);
        toast(`文字の下に素材があります。同じ所をもう一度${e.pointerType === 'touch' ? '押す' : 'クリックする'}と、下の素材を選べます`, 'info');
      }
      if (e.shiftKey) {
        if (already) M.sel = M.sel.filter((s) => !(s.k === hit.k && s.id === hit.id));
        else M.sel.push({ k: hit.k, id: hit.id });
      } else if (!already || hit.vertex != null) {
        M.sel = [{ k: hit.k, id: hit.id }];
      }
      M.vertex = hit.vertex != null ? hit.vertex : null;
      // スマホでは、詳細のパネルは指を離したときに開く（つかんで動かす間に、地図の下半分を覆わないように）
      const still = selObjs().filter((o) => ZOOM.fixed(o)).length;
      if (still && still === M.sel.length) {
        // くわしい地図の、もとのデータから描いた川や国境：形は、もとの地図でだけ直せる。なぞったら、地図を動かす
        M.drag = { kind: 'pan', sx: w.sx, sy: w.sy, ox: M.ox, oy: M.oy, start: w, tapSel: { k: hit.k, id: hit.id, vertex: null }, sheet: NS.Shape.drawers() };
      } else M.drag = { kind: 'move', start: w, moved: false, orig: selObjs().filter((o) => !(o.k === 'area' && A.fixed(o.obj)) && !ZOOM.fixed(o)).map((o) => ({ k: o.k, id: o.id, data: JSON.parse(JSON.stringify(o.obj)) })), base0: grabBase(), sheet: NS.Shape.drawers(), cycle };
    } else if (e.pointerType === 'touch') {
      M.drag = { kind: 'pan', sx: w.sx, sy: w.sy, ox: M.ox, oy: M.oy, clearSel: !e.shiftKey };
    } else {
      if (!e.shiftKey) { M.sel = []; M.vertex = null; }
      M.drag = { kind: 'box', start: w, end: w };
    }
    // 指で地図を動かし始めただけなら、選んでいる物は変わっていないので、「詳細」は作り直さない（国の一覧の広さの計算などで、動き始めが止まる）
    if (M.drag.kind !== 'pan' || M.sel !== before) renderInspector();
    draw(true);
  }

  function onMove(e) {
    M.lastInput = performance.now();
    const w = toWorld(e);
    if (M.pointers.has(e.pointerId)) M.pointers.set(e.pointerId, { sx: w.sx, sy: w.sy });
    if (M.pinch && M.pointers.size === 2) {
      const [a, b] = Array.from(M.pointers.values());
      const d = Math.hypot(a.sx - b.sx, a.sy - b.sy);
      const cx = (a.sx + b.sx) / 2;
      const cy = (a.sy + b.sy) / 2;
      const z = clamp(M.pinch.zoom * d / M.pinch.d, ...ZOOM.limits());
      const wx = (M.pinch.cx - M.pinch.ox) / M.pinch.zoom;
      const wy = (M.pinch.cy - M.pinch.oy) / M.pinch.zoom;
      M.zoom = z;
      M.ox = cx - wx * z;
      M.oy = cy - wy * z;
      M.userMoved = true;
      glide();
      return;
    }
    M.hover = w;
    const d = M.drag;
    if (!d) {
      if (PREF.tool === 'select') {
        const hd = handleAt(w, e.pointerType === 'touch');
        const cur = hd ? (hd.kind === 'rotate' ? 'grab' : 'nwse-resize') : '';
        if (M.canvas.style.cursor !== cur) M.canvas.style.cursor = cur;
      }
      if (M.draft || (PREF.tool === 'measure' && M.measure && !M.measure.done) || ['stamp', 'scatter', 'erase', 'land', 'water', 'relief', 'ground'].includes(PREF.tool) || NAT.ring()) draw(true);
      return;
    }
    if (d.kind === 'nation') { NAT.move(w); return; }
    if (d.kind === 'scale' || d.kind === 'rotate') {
      const obj = findObj(d.k, d.id);
      if (!obj) return;
      if (!d.moved) {
        if (Math.hypot(w.x - d.start.x, w.y - d.start.y) * M.zoom < 2) return;
        d.moved = true;
        pushUndo(d.snap);
      }
      if (d.kind === 'scale') {
        const f = Math.hypot(w.x - d.cx, w.y - d.cy) / d.d0;
        if (d.k === 'stamp') obj.s = Math.round(clamp(d.s0 * f, 0.15, 8) * 100) / 100;
        else obj.size = Math.round(clamp(d.s0 * f, 5, 160) * 10) / 10;
      } else {
        let deg = d.r0 + (Math.atan2(w.y - d.cy, w.x - d.cx) - d.a0) * 180 / Math.PI;
        if (e.shiftKey) deg = Math.round(deg / 15) * 15;
        deg = ((Math.round(deg) % 360) + 540) % 360 - 180;
        if (d.k === 'stamp') obj.r = deg; else obj.rotation = clamp(deg, -90, 90); // 文字は逆さまにしない
      }
      draw();
      return;
    }
    if (d.kind === 'pan') {
      if (Math.hypot(w.sx - d.sx, w.sy - d.sy) > 4) d.moved = true;
      M.ox = d.ox + (w.sx - d.sx);
      M.oy = d.oy + (w.sy - d.sy);
      M.userMoved = true;
      glide();
    } else if (d.kind === 'stroke') {
      const dist = Math.hypot(w.x - d.last.x, w.y - d.last.y);
      const radius = PREF.tool === 'scatter' ? PREF.scatter.size : PREF.tool === 'erase' ? PREF.erase.size : PREF.brush.size * M.map.cell;
      const step = Math.max(1, radius * 0.35);
      if (dist >= step) {
        const n = Math.floor(dist / step);
        for (let i = 1; i <= n; i++) {
          const t = i / n;
          applyBrush(d.last.x + (w.x - d.last.x) * t, d.last.y + (w.y - d.last.y) * t);
        }
        d.last = w;
      } else {
        draw(true);
      }
    } else if (d.kind === 'freehand') {
      const f = M.freehand;
      if (!f) return;
      if (!f.active && Math.hypot(w.sx - f.start.sx, w.sy - f.start.sy) > 6) f.active = true;
      if (f.active) {
        // 描いている間は、地形の仕上げなどの後回しにできる仕事を休む（線を描くこまを先に）
        d.moved = true;
        const last = f.pts[f.pts.length - 1];
        if (Math.hypot(w.x - last[0], w.y - last[1]) * M.zoom > 4) f.pts.push([round1(w.x), round1(w.y)]);
        draw(true);
      }
    } else if (d.kind === 'move') {
      const dx = w.x - d.start.x;
      const dy = w.y - d.start.y;
      if (!d.moved && (!d.orig.length || Math.hypot(dx, dy) * M.zoom < 3)) return;
      if (!d.moved) {
        if (d.orig.some((o) => layerLocked(layerOf(o.k)))) return;
        d.moved = true;
        const snap = snapshot();
        const v = JSON.parse(snap.v);
        d.orig.forEach((o) => {
          const list = v[listOf(o.k)];
          const i = list.findIndex((x) => x.id === o.id);
          if (i >= 0) list[i] = o.data;
        });
        const v0 = snap.v;
        snap.v = JSON.stringify(v);
        // 押した時から中身が変わっていたら、今の場面の画像はこの写しの絵ではない（元に戻すときに使わない）
        if (snap.v !== v0) snap.gen = -1;
        pushUndo(snap);
      }
      d.orig.forEach((o) => {
        const obj = findObj(o.k, o.id);
        if (!obj) return;
        if (o.k === 'stamp' || o.k === 'label') {
          obj.x = round1(o.data.x + dx);
          obj.y = round1(o.data.y + dy);
        } else if (M.vertex != null && d.orig.length === 1) {
          obj.points[M.vertex] = [round1(o.data.points[M.vertex][0] + dx), round1(o.data.points[M.vertex][1] + dy)];
        } else {
          obj.points = o.data.points.map((pt) => [round1(pt[0] + dx), round1(pt[1] + dy)]);
        }
      });
      draw();
    } else if (d.kind === 'box') {
      d.end = w;
      if (d.pick && Math.hypot(w.x - d.start.x, w.y - d.start.y) * M.zoom > 4) { d.pick = null; M.sel = []; renderInspector(); } // 領域の中から囲み始めた
      d.moved = true;
      draw(true);
    } else if (d.kind === 'region') {
      d.end = w;
      d.moved = true;
      draw(true);
    } else if (d.kind === 'measure') {
      if (!d.active && Math.hypot(w.sx - d.start.sx, w.sy - d.start.sy) > 6) d.active = true;
      if (d.active) {
        d.moved = true;
        const last = d.pts[d.pts.length - 1];
        if (Math.hypot(w.x - last[0], w.y - last[1]) * M.zoom > 4) d.pts.push([round1(w.x), round1(w.y)]);
        draw(true);
      }
    }
  }

  function onUp(e) {
    M.pointers.delete(e.pointerId);
    if (M.pointers.size < 2) M.pinch = null;
    if (M.navigating && !M.pointers.size) navigating(60); // 指が離れた：待たずに、すぐ描き直す
    const d = M.drag;
    if (!d) return;
    if (d.kind === 'stroke') { endStroke(); return; }
    if (d.kind === 'nation' && e.type === 'pointercancel') { NAT.cancel(); draw(true); return; }
    M.drag = null;
    if (d.kind === 'nation') { NAT.up(d); return; }
    if (d.kind === 'pan') {
      if (d.clearSel && !d.moved) { M.sel = []; M.vertex = null; renderInspector(); draw(true); }
      // 指で、選んでいない物を動かさずに押して離した（タップ）：それを選ぶ
      if (d.tapSel && !d.moved) {
        M.sel = [{ k: d.tapSel.k, id: d.tapSel.id }];
        M.vertex = d.tapSel.vertex;
        renderInspector();
        draw(true);
        if (d.sheet) { setSheet(true); keepAboveSheet(d.start.y, d.start.x); }
      }
    } else if (d.kind === 'freehand') {
      const f = M.freehand;
      M.freehand = null;
      let made = false;
      if (f && f.active && f.pts.length >= 2) {
        const pts = simplify(f.pts, 1.2 / Math.max(0.3, M.zoom) + 0.6);
        if (PREF.tool === 'path' && pts.length >= 2) { createPath(pts); made = true; }
        else if (PREF.tool === 'area' && pts.length >= 3) { createArea(pts); made = true; }
      } else if (f) {
        M.draft = [f.pts[0]];
        updateHint();
      }
      draw(!made);
    } else if (d.kind === 'region') {
      const rect = { x0: Math.min(d.start.x, d.end.x), y0: Math.min(d.start.y, d.end.y), x1: Math.max(d.start.x, d.end.x), y1: Math.max(d.start.y, d.end.y) };
      const cells = Math.min(rect.x1 - rect.x0, rect.y1 - rect.y0) / M.map.cell;
      if (cells < 8) { toast('もう少し大きく囲んでください'); draw(true); return; }
      M.regionPick = false;
      updateHint();
      draw(true);
      regionDialog(rect);
    } else if (d.kind === 'measure') {
      if (d.active && d.pts.length >= 2) {
        // なぞった道のり：続きから足す（終わっていれば新しく測る）
        const pts = simplify(d.pts, 0.8 / Math.max(0.3, M.zoom) + 0.3);
        if (!M.measure || M.measure.done) M.measure = { pts, done: true };
        else { M.measure.pts = M.measure.pts.concat(pts); M.measure.done = true; }
      } else {
        const pt = d.pts[0];
        if (!M.measure || M.measure.done) M.measure = { pts: [pt], done: false };
        else {
          const last = M.measure.pts[M.measure.pts.length - 1];
          if (Math.hypot(last[0] - pt[0], last[1] - pt[1]) * M.zoom > 3) M.measure.pts.push(pt);
        }
      }
      updateHint();
      renderInspector();
      draw(true);
    } else if (d.kind === 'scale' || d.kind === 'rotate') {
      if (d.moved) { commit(); renderInspector(); } else tapUnderHandle(d.start);
      draw(!d.moved);
      if (d.moved) keepLive(d);
    } else if (d.kind === 'move') {
      if (d.moved) {
        if (d.orig.some((o) => o.k === 'stamp')) sortStamps();
        commit();
        renderInspector();
        // 動かしている間は、動かした物を上に重ねていた。正しい重なりの絵は、手が止まってから作り直す
        draw();
        keepLive(d);
      } else {
        // 選んでいた文字を、動かさずにもう一度押した：文字の下の素材を選ぶ
        if (d.cycle) { M.sel = [{ k: 'stamp', id: d.cycle.id }]; M.vertex = null; renderInspector(); draw(true); }
        if (d.sheet) { setSheet(true); keepAboveSheet(d.start.y, d.start.x); } // タップで選んだとき。押した所が「詳細」に隠れないように
      }
    } else if (d.kind === 'box') {
      const x0 = Math.min(d.start.x, d.end.x);
      const x1 = Math.max(d.start.x, d.end.x);
      const y0 = Math.min(d.start.y, d.end.y);
      const y1 = Math.max(d.start.y, d.end.y);
      if ((x1 - x0) * M.zoom > 4 || (y1 - y0) * M.zoom > 4) {
        const inside = (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
        const vm = viewMap();
        if (!layerLocked('stamps')) vm.stamps.forEach((st) => { if (inside(st.x, st.y)) M.sel.push({ k: 'stamp', id: st.id }); });
        if (!layerLocked('labels')) vm.labels.forEach((lb) => { if (inside(lb.x, lb.y)) M.sel.push({ k: 'label', id: lb.id }); });
        if (!layerLocked('paths')) M.map.lines.forEach((ln) => { if (ln.points.every((pt) => inside(pt[0], pt[1]))) M.sel.push({ k: 'path', id: ln.id }); });
        if (!layerLocked('areas')) vm.areas.forEach((ar) => { if (!A.fixed(ar) && ar.points.every((pt) => inside(pt[0], pt[1]))) M.sel.push({ k: 'area', id: ar.id }); });
        const seen = new Set();
        M.sel = M.sel.filter((s) => { const k = s.k + s.id; if (seen.has(k)) return false; seen.add(k); return true; });
      }
      renderInspector();
      draw(true);
      if (d.pick && d.sheet) { setSheet(true); keepAboveSheet(d.start.y, d.start.x); } // 領域の中を押して選んだとき
    }
  }

  function endStroke() {
    const d = M.drag;
    M.drag = null;
    if (!d) return;
    if (PREF.tool === 'erase') tellErase(d);
    flushTerrain(d.kind === 'stroke' ? d : null);
    const terrain = TERRAIN_TOOLS.includes(PREF.tool);
    if (d.changed) {
      pushUndo(d.snap);
      commit(terrain);
    }
    // 塗っている間は、筆のまわり3マスだけを、下書きで描いている（こまを軽くするため）。手を離したら、下書きの所と、
    // 高さを変えたマスから海岸の波線などが届く所までを、細かく、こまに分けて描き直す（新しい海岸に合わせた波線が途中で切れない）
    const T = d.tiles || (terrain && d.changed ? tileMask() : null);
    if (T) {
      if (terrain && d.changed && d.snap) tileChanges(T, d.snap.H, d.snap.B, M.H, M.B, fieldsSince(d.fm));
      renderTiles(T);
    }
    // 塗っている間に速い描き方で重ねた所は、全体と同じ描き方で重ね直す（取っておいた絵を、全体を描いた絵と同じにする）。
    // 仕上げが続くときは、仕上げが終わってから（そのときまでは速い描き方を続け、最後に1回だけ重ね直す）
    if (!M.tpart) exactPart();
    // 地形の筆なら、地名や素材の絵は描き直さない（場面の画像は、手を止めてから作り直す）。
    // 陸の形に合わせる川・領域の塗りなどの層は、手を止めたらすぐ、こまに分けて描き直す（別の画像に描くので、続けて塗り始めても止まらない）
    if (terrain) { drawTerrain(); scheduleLivePrep(); }
    else if (PREF.tool === 'scatter') {
      // まいた素材は、まくたびに「足した物」として印をつけてある（ここで描き直しても、場面の画像＋足した物のまま）
      markAdd([]);
      draw();
      keepLive(d);
    } else {
      draw();
      // 消しゴム：消し終えた絵（消した所だけ描き直したもの）を、場面の画像・画面の絵を作り直すまで使う
      const L = M.live;
      if (L && L.erase && L.drag === d) {
        erasePatch(L, curView(), d);
        L.drag = null;
        L.rev = M.contentRev;
        L.tv = M.terrainView || 0;
        L.t = performance.now();
      }
    }
  }

  function layerOf(k) { return k === 'stamp' ? 'stamps' : k === 'label' ? 'labels' : k === 'path' ? 'paths' : 'areas'; }
  function listOf(k) { return k === 'stamp' ? 'stamps' : k === 'label' ? 'labels' : k === 'path' ? 'lines' : 'areas'; }

  /** 線を間引く（Ramer–Douglas–Peucker） */
  function simplify(pts, eps) {
    if (pts.length < 3) return pts;
    const keep = new Uint8Array(pts.length);
    keep[0] = 1;
    keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop();
      let maxD = 0;
      let idx = -1;
      for (let i = a + 1; i < b; i++) {
        const d = distToSeg(pts[i][0], pts[i][1], pts[a], pts[b]);
        if (d > maxD) { maxD = d; idx = i; }
      }
      if (maxD > eps && idx > 0) { keep[idx] = 1; stack.push([a, idx], [idx, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }

  /** 川は高い方から低い方へ流れる（下流ほど太く描く）ように向きをそろえる */
  function orientDownhill(pts) {
    if (pts.length < 2) return pts;
    const m = M.map;
    const hAt = (p) => E.sampleH(M.H, m.gw, m.gh, m.cell, p[0], p[1]);
    const a = hAt(pts[0]);
    const b = hAt(pts[pts.length - 1]);
    return a < b - 0.01 ? pts.slice().reverse() : pts;
  }

  function createPath(pts) {
    pushUndo();
    const kind = PREF.path.kind;
    if (kind === 'river' || kind === 'stream') pts = orientDownhill(pts);
    const ln = { id: UI.uid('ln'), kind, points: pts, name: '', w: PREF.path.w, wobble: (PATH_KINDS[kind] || {}).wobble || 0 };
    M.map.lines.push(ln);
    commit();
    renderInspector();
    markAdd(['path:' + ln.id]);
  }

  function createArea(pts) {
    pushUndo();
    const ar = { id: UI.uid('ar'), points: pts, color: PREF.area.color, opacity: PREF.area.opacity, name: '' };
    if (landShare(pts) >= 0.4) ar.land = true; // おもに陸を囲んだ：海にはみ出した所は塗らない（「陸だけを塗る」で変えられる）
    if (!M.map.areas.length && !M.map.style.areaStyle) M.map.style.areaStyle = 'fill'; // はじめての領域：範囲がはっきり見える塗り方で
    M.map.areas.push(ar);
    commit();
    M.newWhy = '';
    M.newArea = ar.id; // 「詳細」のいちばん上に、名前の欄を出す（道具はそのままなので、続けて次の領域も描ける）
    renderInspector();
    markAdd(['area:' + ar.id]);
    // 「詳細」を閉じて描いていたときは、名前を付ける所をお知らせで
    const box = M.inspector.querySelector('.area-new');
    if (box && !(box.getBoundingClientRect().height > 0)) toast('領域を描きました', null, { label: '名前を付ける', onClick: () => { if (!M || M.newArea !== ar.id) return; setSheet(true); renderInspector(true); } });
  }
  /** 輪の中の、陸の割合（0〜1。およそ） */
  function landShare(pts) {
    const m = M.map;
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    pts.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
    let n = 0; let land = 0;
    for (let j = 0; j < 36; j++) {
      for (let i = 0; i < 36; i++) {
        const x = x0 + (x1 - x0) * (i + 0.5) / 36; const y = y0 + (y1 - y0) * (j + 0.5) / 36;
        if (!A.inRing(x, y, pts)) continue;
        n++;
        if (E.sampleH(M.H, m.gw, m.gh, m.cell, x, y) > 0) land++;
      }
    }
    return n ? land / n : 0;
  }
  /** いま描いた領域に、名前を付ける欄（国の名前なら、人物の「国籍」で選べるようになる） */
  function newAreaBox() {
    const ar = M.newArea && M.map.areas.find((a) => a.id === M.newArea);
    if (!ar) return null;
    const folk = h('div', { class: 'area-new-more' });
    // 人物の国籍のために描いたとき：名前を書くと「国籍にして戻る」が出る
    const more = () => { clear(folk); const el = M.errand && NS.PeopleView ? NS.PeopleView.errand(M.errand, ar.name, (who) => (ar.name.trim() ? '' : `名前を書くと、「${who}」の国籍にできます。`)) : null; if (el) folk.appendChild(el); };
    let undoPushed = false;
    // 下に別の国があるとき：上に重ねたままにするか、切り取って独立した国にするか（名前より先に聞く）
    const cut = !ar.creature && M.newKept !== ar.id && NAT.overlap(ar) > 0.15 ? h('div', { class: 'area-new-cut' }, h('p', { class: 'small' }, '下にほかの国があります。どちらにしますか？'),
      h('div', { class: 'row wrap' },
        btn('独立した国にする', { icon: 'flag', small: true, primary: true, title: '下の国から切り取って、新しい国にする', onClick: () => NAT.carveOut(ar) }),
        btn('重ねたままにする', { small: true, title: '国の中の地方・森・交易の範囲など', onClick: () => { M.newKept = ar.id; renderInspector(); } }))) : null;
    const box = h('div', { class: 'area-new' }, cut,
      UI.field(M.newWhy === 'split' ? '分けてできた国の名前' : M.newWhy === 'carve' ? '新しい国の名前' : 'いま描いた領域の名前', h('input', { class: 'input', type: 'text', value: ar.name || '', dataset: { focus: '1' }, placeholder: '例：エルミナ王国', enterkeyhint: 'done',
        oninput: (e) => { if (!undoPushed) { pushUndo(); undoPushed = true; } NAT.rename(A.keyOf(ar), e.target.value); commit(); draw(); more(); },
        onchange: () => nationNamed(ar),
        onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) e.target.blur(); } }),
        M.errand ? null : '国の名前にすると、人物の「国籍」で選べます'), folk);
    more();
    return box;
  }
  /** 国の名前を書き終えたとき：もう国籍に使っている名前なら、人物の国籍もいっしょに直す。はじめて付けた国なら、選べるようになったと知らせる */
  const told = new WeakSet();
  /**
   * 「詳細」に出す、この国の人物（人物の国籍のために来たときは、国籍にして戻るボタンも）。名前を書いている間も合わせる。
   * name()：いまの名前。draw()：描き直す。書き終えたときは、押したボタンが消えないよう、少し待ってから描き直す
   */
  function nationSlot(name) {
    const slot = h('div', { class: 'nation-slot' });
    const drawSlot = () => {
      clear(slot);
      if (!M || !NS.PeopleView) return;
      const er = M.errand ? NS.PeopleView.errand(M.errand, name(), (who) => (NS.People.clean(name()) ? '' : `名前を書くと、「${who}」の国籍にできます。`)) : null;
      const folk = NS.PeopleView.residents(name(), drawSlot);
      if (er) slot.appendChild(er);
      if (folk) slot.appendChild(folk);
    };
    drawSlot();
    return { slot, draw: drawSlot, later: () => setTimeout(() => { if (slot.isConnected) drawSlot(); }, 300) };
  }
  function nationNamed(o) {
    if (!NS.PeopleView || NS.PeopleView.follow()) return;
    const name = NS.People.clean(o.name != null ? o.name : o.text);
    if (!name || told.has(o)) return;
    const c = NS.People.countries(P()).find((x) => x.name === name);
    if (!c || c.rank > 1) return; // 「黒霧の森」のような、国ではなさそうな名前
    told.add(o);
    if (!M || !M.errand) toast(`「${name}」を、人物の「国籍」で選べるようになりました`); // 国籍のために来たときは、すぐ下に「国籍にして戻る」が出ている
  }

  function finishDraft() {
    const pts = M.draft;
    M.draft = null;
    updateHint();
    if (!pts) return;
    const clean = [];
    pts.forEach((pt) => {
      const last = clean[clean.length - 1];
      if (!last || Math.hypot(last[0] - pt[0], last[1] - pt[1]) > 1) clean.push(pt);
    });
    if (PREF.tool === 'path' && clean.length >= 2) createPath(clean);
    else if (PREF.tool === 'area' && clean.length >= 3) createArea(clean);
    else toast(PREF.tool === 'path' ? '線には2点以上が必要です' : '領域には3点以上が必要です');
    draw();
  }

  function round1(v) { return Math.round(v * 10) / 10; }

  // ───── 距離と旅の日数 ─────
  const NO_GEO = new WeakSet();
  /**
   * 地図の経緯の範囲（世界地図・世界地図から切り出した地図。なければ null）。
   * 経緯を持たない以前の切り出した地図は、元の世界地図と切り出した範囲から求めて地図に覚えさせる
   */
  function geoOf(m) {
    m = m || M.map;
    if (!m) return null;
    const g = E.mapGeo(m);
    if (g || !m.region || m.region.geo || !m.region.rect || NO_GEO.has(m)) return g;
    const src = ((P() && P().maps) || []).find((x) => x.id === m.region.from);
    const lg = src ? E.legacyRegionGeo(m, src) : null;
    if (!lg) { NO_GEO.add(m); return null; }
    m.region.geo = lg;
    return E.mapGeo(m);
  }
  /** 2点間の距離（km）。世界地図と、世界地図から切り出した地図は、経度・緯度から球面上の最短距離（大圏距離）で測る */
  function kmBetween(a, b) {
    const m = M.map;
    const g = geoOf(m);
    if (g) return E.greatCircleKm(E.geoRadius(m, g), E.geoAt(m, g, a[0], a[1]), E.geoAt(m, g, b[0], b[1]));
    return Math.hypot(b[0] - a[0], b[1] - a[1]) * (m.style.kmPerCell || 4) / m.cell;
  }
  function routeKm(pts) {
    let km = 0;
    for (let i = 1; i < pts.length; i++) km += kmBetween(pts[i - 1], pts[i]);
    return km;
  }
  function speedOf(t) {
    const v = PREF.travel[t.id] || {};
    return { kmd: v.kmd > 0 ? v.kmd : t.kmd, kmh: v.kmh > 0 ? v.kmh : t.kmh };
  }
  function fmtKm(km) {
    if (km < 1) return Math.round(km * 1000) + ' m';
    if (km < 10) return (Math.round(km * 10) / 10) + ' km';
    return Math.round(km).toLocaleString('ja-JP') + ' km';
  }
  /** 「約3時間」「約2.5日」「約2か月」 */
  function fmtTrip(km, t) {
    const sp = speedOf(t);
    const days = km / sp.kmd;
    if (days < 1) {
      const hr = km / sp.kmh;
      if (hr < 1) return NS.UI.tf('約{n}分', { n: Math.max(1, Math.round(hr * 60)) });
      return '約' + (hr < 10 ? Math.round(hr * 2) / 2 : Math.round(hr)) + '時間';
    }
    if (days < 10) return '約' + (Math.round(days * 2) / 2) + '日';
    if (days < 60) return '約' + Math.round(days) + '日';
    return '約' + (Math.round(days / 30 * 2) / 2) + 'か月';
  }
  // 地形ごとの歩きにくさ（道の上を1とした倍率）
  const TERRAIN = {
    road: { label: '道', color: '#b0793b' },
    plain: { label: '平地', color: '#a9c27a' },
    forest: { label: '森', color: '#3f7a46' },
    rough: { label: '湿地・砂漠・雪など', color: '#c9b27e' },
    hill: { label: '丘', color: '#9b8a62' },
    mtn: { label: '山', color: '#6d5a4a' },
    sea: { label: '海・湖', color: '#5d8fb8' },
  };
  const BIOME_COST = [1.2, 1.5, 1.4, 2.0, 1.6, 2.0, 1.2, 1.5, 1.1, 1.3];
  const ROAD_KINDS = ['highway', 'road', 'trail', 'rail'];
  /** 山や森の絵の上に描く線：道と、「山や森の上に描く」にした国境（現実の地図の境など） */
  const overLine = (ln) => ROAD_KINDS.includes(ln.kind) || (ln.kind === 'border' && !!ln.over);
  /** 山・木の素材（町や建物より先に、道より下に描く。下の層に入る） */
  const NATURAL_CATS = { '山・丘': 1, '木・植物': 1 };
  const THIN_KINDS = { river: 1, stream: 1, border: 1 };
  /** 地形を描く筆（地名や素材の絵は変えない） */
  const TERRAIN_TOOLS = ['land', 'water', 'relief', 'ground'];
  /** 線の形の目印（点を1つ動かしても変わる。描き直しの要否に使う） */
  function linesSig(lines, filter) {
    let a = 0; let n = 0;
    lines.forEach((l, li) => {
      if (filter && !filter(l)) return;
      n++;
      a += (li + 1) * 0.618 + (l.w || 1) * 3.1 + (l.kind || '').length;
      l.points.forEach((p0, i) => { a += p0[0] * (1 + (i % 7) * 0.013) + p0[1] * (1.7 + (i % 5) * 0.011); });
    });
    return n + ':' + a.toFixed(2);
  }
  function roadHash() {
    const lines = M.map.lines;
    const key = linesSig(lines, (l) => ROAD_KINDS.includes(l.kind) && l.points.length > 0);
    if (M.roadHashKey === key && M.roadHash) return M.roadHash;
    const hs = new Map();
    const cs = 8;
    lines.forEach((l) => {
      if (!ROAD_KINDS.includes(l.kind) || l.points.length < 2) return;
      sampleSpline(l.points, false, 3).forEach((pt) => {
        const k = Math.floor(pt[0] / cs) + ',' + Math.floor(pt[1] / cs);
        if (!hs.has(k)) hs.set(k, []);
        hs.get(k).push(pt);
      });
    });
    M.roadHash = { hs, cs };
    M.roadHashKey = key;
    return M.roadHash;
  }
  function nearRoad(rh, x, y, r) {
    const cx = Math.floor(x / rh.cs);
    const cy = Math.floor(y / rh.cs);
    const n = Math.ceil(r / rh.cs);
    for (let j = cy - n; j <= cy + n; j++) {
      for (let i = cx - n; i <= cx + n; i++) {
        const list = rh.hs.get(i + ',' + j);
        if (list && list.some((pt) => Math.hypot(pt[0] - x, pt[1] - y) <= r)) return true;
      }
    }
    return false;
  }
  /** 経路が通る地形を調べ、地形を考えた「実際に歩く距離（倍率をかけた距離）」を出す */
  function routeInfo(pts, allRoad) {
    const m = M.map;
    const parts = { road: 0, plain: 0, forest: 0, rough: 0, hill: 0, mtn: 0, sea: 0 };
    let eff = 0;
    const rh = allRoad ? null : roadHash();
    const rr = Math.max(4, m.cell * 0.9);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const segKm = kmBetween(a, b);
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (m.cell * 0.5)));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const x = a[0] + (b[0] - a[0]) * t;
        const y = a[1] + (b[1] - a[1]) * t;
        const km = segKm / n;
        const hh = E.sampleH(M.H, m.gw, m.gh, m.cell, x, y);
        if (hh <= 0) { parts.sea += km; continue; }
        const gx = Math.max(0, Math.min(m.gw - 1, Math.floor(x / m.cell)));
        const gy = Math.max(0, Math.min(m.gh - 1, Math.floor(y / m.cell)));
        const bio = M.B[gy * m.gw + gx] || 0;
        const relief = hh > 0.42 ? 'mtn' : hh > 0.3 ? 'hill' : '';
        const onRoad = allRoad || nearRoad(rh, x, y, rr);
        let f;
        if (onRoad) {
          f = relief === 'mtn' ? 1.5 : relief === 'hill' ? 1.15 : 1;
          parts.road += km;
        } else {
          f = (BIOME_COST[bio] || 1.2) * (relief === 'mtn' ? 2.2 : relief === 'hill' ? 1.3 : 1);
          const cat = relief || (bio === 1 || bio === 5 ? 'forest' : [2, 3, 4, 7, 9].includes(bio) ? 'rough' : 'plain');
          parts[cat] += km;
        }
        eff += km * Math.min(4, f);
      }
    }
    const total = Object.keys(parts).reduce((a, k) => a + parts[k], 0);
    return { km: total, parts, eff, landKm: total - parts.sea, seaKm: parts.sea };
  }
  /** 通る地形の割合の帯 */
  function terrainBar(info) {
    const keys = Object.keys(TERRAIN).filter((k) => info.parts[k] > info.km * 0.005);
    const bar = h('div', { class: 'terrain-bar', role: 'img', 'aria-label': '通る地形：' + keys.map((k) => TERRAIN[k].label + Math.round(info.parts[k] / info.km * 100) + '%').join('、') },
      keys.map((k) => h('span', { style: { width: (info.parts[k] / info.km * 100) + '%', background: TERRAIN[k].color }, title: TERRAIN[k].label })));
    const legend = h('div', { class: 'terrain-legend small' }, keys.map((k) => h('span', null,
      h('i', { style: { background: TERRAIN[k].color } }), `${TERRAIN[k].label} ${Math.round(info.parts[k] / info.km * 100)}%`)));
    return h('div', { class: 'terrain-box' }, bar, legend);
  }
  /** 旅の日数の表（道具の設定と、選んだ道の詳細に出す） */
  function tripTable(info, only) {
    const list = (only ? TRAVEL.filter((t) => only.includes(t.id)) : TRAVEL);
    const rows = [];
    list.forEach((t) => {
      const sp = speedOf(t);
      if (t.id === 'ship') {
        if (info.seaKm < 0.5 && info.landKm > 0) return;
        rows.push(h('tr', null, h('th', null, t.label), h('td', null, h('b', null, fmtTrip(info.seaKm || info.km, t)), info.landKm > 0.5 ? h('div', { class: 'muted' }, `海・湖の区間 ${fmtKm(info.seaKm)}`) : null)));
        return;
      }
      if (info.landKm < 0.5) return;
      const flat = fmtTrip(info.landKm, t);
      const real = fmtTrip(info.eff, t);
      rows.push(h('tr', null, h('th', null, t.label), h('td', null, h('b', null, real), real !== flat ? h('div', { class: 'muted' }, `平らな道なら${flat}`) : null)));
    });
    const box = h('div', { class: 'trip-box' }, h('table', { class: 'trip-table small' }, h('tbody', null, rows)));
    if (info.seaKm >= 0.5 && info.landKm >= 0.5 && !(only && !only.includes('ship'))) box.appendChild(h('p', { class: 'small muted' }, '陸の旅の日数には、海・湖の上は含めていません。'));
    else if (info.seaKm >= 0.5 && info.landKm >= 0.5) box.appendChild(h('p', { class: 'small muted' }, `うち海・湖の上 ${fmtKm(info.seaKm)}（日数には含めていません）`));
    box.appendChild(h('p', { class: 'small muted' }, '1日に進む距離：' + list.map((t) => t.label + speedOf(t).kmd + 'km').join('・')));
    return box;
  }
  /** 面積（km²）。陸だけを塗る領域は陸の部分だけ。世界地図（と切り出した地図）は緯度で面積が縮むのも考える */
  function areaKm2(ar) {
    const m = M.map;
    if (!ar.points || ar.points.length < 3) return 0;
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    ar.points.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
    const gx0 = Math.max(0, Math.floor(x0 / m.cell));
    const gy0 = Math.max(0, Math.floor(y0 / m.cell));
    const gx1 = Math.min(m.gw - 1, Math.ceil(x1 / m.cell));
    const gy1 = Math.min(m.gh - 1, Math.ceil(y1 / m.cell));
    const span = (gx1 - gx0 + 1) * (gy1 - gy0 + 1);
    const step = span > 40000 ? 3 : span > 10000 ? 2 : 1;
    const kc = m.style.kmPerCell || 4;
    // 正距円筒図法の1マスの東西の長さは、縮尺の正しい緯度 ts（世界地図は赤道）から離れるほど cos φ / cos φts に縮む
    const g = geoOf(m);
    const cts = g ? Math.cos(g.ts * Math.PI / 180) : 1;
    let sum = 0;
    for (let gy = gy0; gy <= gy1; gy += step) {
      const wy = (gy + 0.5) * m.cell;
      const f = g ? Math.cos(E.geoAt(m, g, 0, wy)[1] * Math.PI / 180) / cts : 1;
      for (let gx = gx0; gx <= gx1; gx += step) {
        const wx = (gx + 0.5) * m.cell;
        if (ar.land && M.H[gy * m.gw + gx] <= 0) continue;
        if (A.inside(wx, wy, ar)) sum += kc * kc * f * step * step;
      }
    }
    return sum;
  }
  function fmtArea(km2) {
    if (km2 >= 1e4) return (km2 >= 1e6 ? Math.round(km2 / 1e4) : Math.round(km2 / 1e3) / 10).toLocaleString('ja-JP') + '万 km²';
    return Math.round(km2).toLocaleString('ja-JP') + ' km²';
  }

  function measureToPath() {
    if (!M.measure || M.measure.pts.length < 2) return;
    if (layerLocked('paths')) { toast('道・川のレイヤーが隠れているか、ロックされています'); return; }
    pushUndo();
    const ln = { id: UI.uid('ln'), kind: 'road', points: M.measure.pts.map((p) => p.slice()), name: '', w: 1, wobble: PATH_KINDS.road.wobble };
    M.map.lines.push(ln);
    M.measure = null;
    commit();
    setTool('select');
    M.sel = [{ k: 'path', id: ln.id }];
    renderInspector();
    markAdd(['path:' + ln.id]);
    draw();
    toast('道にしました。「選択」で種類（街道・小道・航路など）を変えられます');
  }

  function findObj(k, id) {
    return (M.map[listOf(k)] || []).find((x) => x.id === id) || null;
  }
  function selObjs() {
    return M.sel.map((s) => ({ k: s.k, id: s.id, obj: findObj(s.k, s.id) })).filter((o) => o.obj);
  }

  function moveSel(dx, dy) {
    selObjs().forEach(({ k, obj }) => {
      if ((k === 'area' && A.fixed(obj)) || ZOOM.fixed({ k, obj })) return; // 国は、境をほかの国と分け合っているので、丸ごとは動かさない
      if (k === 'stamp' || k === 'label') { obj.x = round1(obj.x + dx); obj.y = round1(obj.y + dy); }
      else obj.points = obj.points.map((pt) => [round1(pt[0] + dx), round1(pt[1] + dy)]);
    });
    sortStamps();
  }

  function deleteSelection() {
    let items = selObjs();
    if (M.low && items.some((o) => (o.k === 'area' && A.fixed(o.obj)) || (o.k === 'path' && M.vertex != null && ZOOM.fixed(o)))) { ZOOM.leave(true); items = selObjs(); } // 国は、もとの地図でなくす
    if (!items.length) return;
    pushUndo();
    if (items.length === 1 && M.vertex != null && (items[0].k === 'path' || items[0].k === 'area')) {
      const o = items[0].obj;
      if (o.points.length > (items[0].k === 'path' ? 2 : 3)) {
        o.points.splice(M.vertex, 1);
        M.vertex = null;
        commit();
        renderInspector();
        draw();
        return;
      }
    }
    const ids = new Set(items.map((o) => o.k + ':' + o.id));
    const nations = Array.from(new Set(items.filter((o) => o.k === 'area' && A.fixed(o.obj)).map((o) => A.keyOf(o.obj))));
    if (nations.length) NAT.removeKeys(nations); // 国は、飛び地・国境・名前もいっしょに
    M.map.stamps = M.map.stamps.filter((x) => !ids.has('stamp:' + x.id));
    M.map.labels = M.map.labels.filter((x) => !ids.has('label:' + x.id));
    M.map.lines = M.map.lines.filter((x) => !ids.has('path:' + x.id));
    M.map.areas = M.map.areas.filter((x) => !ids.has('area:' + x.id));
    M.sel = [];
    M.vertex = null;
    commit();
    renderInspector();
    draw();
  }

  function copySel() {
    const items = selObjs().filter((o) => !(o.k === 'area' && A.fixed(o.obj))); // 国は写せない（同じ所に2つの国は置けない）
    if (items.length) { M.clipboard = items.map((o) => ({ k: o.k, data: JSON.parse(JSON.stringify(o.obj)) })); M.clipFrom = ZOOM.place(); }
  }
  function pasteSel() {
    if (!M.clipboard || !M.clipboard.length) return;
    pushUndo();
    const off = 12;
    M.sel = [];
    // くわしい地図の上で写した物を、もとの地図（や、ほかの倍率）に貼るときも、同じ場所に
    const to = ZOOM.mover(M.clipFrom); const move = (pt) => { const q = to(pt[0], pt[1]); return [q[0] + off, q[1] + off]; };
    M.clipboard = M.clipboard.map(({ k, data }) => ({ k, data: Object.assign({}, data, k === 'stamp' || k === 'label' ? (([x, y]) => ({ x, y }))(move([data.x, data.y])) : { points: data.points.map(move) }, data.holes ? { holes: data.holes.map((r) => r.map(move)) } : null) }));
    M.clipFrom = ZOOM.place();
    M.clipboard.forEach(({ k, data }) => {
      const o = JSON.parse(JSON.stringify(data));
      o.id = k === 'stamp' ? E.sid() : UI.uid(k === 'label' ? 'lb' : k === 'path' ? 'ln' : 'ar');
      if (k === 'stamp') delete o.entryId;
      // 複製は別の物として扱う（自動で作った国の一部でなくなる）
      ['gen', 'group', 'nameLabel', 'key', 'lv', 'only'].forEach((q) => { delete o[q]; });
      M.map[listOf(k)].push(o);
      M.sel.push({ k, id: o.id });
    });
    sortStamps();
    commit();
    renderInspector();
    draw();
  }
  function duplicateSel() { copySel(); pasteSel(); }

  // ───── 当たり判定 ─────
  function distToSeg(px, py, a, b) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l2 = dx * dx + dy * dy || 1;
    let t = ((px - a[0]) * dx + (py - a[1]) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
  }

  function stampHit(st, x, y, tol) {
    const sp = AS.sprite(st.a, st.v, palKey(), 1, st.tint);
    let dx = x - st.x;
    let dy = y - st.y;
    if (st.r) {
      const a = -st.r * Math.PI / 180;
      const rx = dx * Math.cos(a) - dy * Math.sin(a);
      const ry = dx * Math.sin(a) + dy * Math.cos(a);
      dx = rx;
      dy = ry;
    }
    dx /= st.s * (st.f ? -1 : 1);
    dy /= st.s;
    const t = tol / st.s;
    if (dx < sp.x0 - t || dx > sp.x0 + sp.w + t || dy < sp.y0 - t || dy > sp.y0 + sp.h + t) return false;
    // 透明な部分はすり抜ける
    if (sp.alpha === undefined) {
      try { sp.alpha = sp.canvas.getContext('2d').getImageData(0, 0, sp.canvas.width, sp.canvas.height).data; } catch (e) { sp.alpha = null; }
    }
    if (!sp.alpha) return true;
    const kx = sp.canvas.width / sp.w;
    const ky = sp.canvas.height / sp.h;
    const r = Math.max(1, Math.round(t * kx));
    const cx = Math.round((dx - sp.x0) * kx);
    const cy = Math.round((dy - sp.y0) * ky);
    const stepPx = Math.max(1, Math.round(r / 2));
    for (let yy = cy - r; yy <= cy + r; yy += stepPx) {
      for (let xx = cx - r; xx <= cx + r; xx += stepPx) {
        if (xx < 0 || yy < 0 || xx >= sp.canvas.width || yy >= sp.canvas.height) continue;
        if (sp.alpha[(yy * sp.canvas.width + xx) * 4 + 3] > 40) return true;
      }
    }
    return false;
  }

  /**
   * (x, y) にある物（文字・素材・道・領域の順）。skipLabels：文字は飛ばして、その下を探す。
   *
   * 国や領域の中を押したときは、国が選ばれやすいようにする（「国を押すと、その範囲が光る」のに、いつも山や木が選ばれてしまわないように）：
   *  ・画面で小さく見えている、名前のない山や木と、細く見えている川・国境は飛ばす（大きくして見ているときは選べる。飛ばした物も、同じ所をもう一度押すと選べる）
   *  ・町・川などは、その上を押したときだけ（押しそこねの幅を狭く）。文字は、字そのものを押したときだけ
   *    （字の間が広い名前や、となりの国へはみ出した名前の四角で、押した所の国が選べなくならないように）
   * 文字の四角が重なっているときは、押した所にいちばん近い字の名前を選ぶ。
   * bare：この決まりを使わず、いちばん上にある物をそのまま
   */
  function hitTest(x, y, skipLabels, bare) {
    const m = viewMap();
    const home = bare || layerLocked('areas') ? '' : NAT.pickAt(x, y, (M.finger ? 8 : 3) / M.zoom); // 押した所の国（海岸のすぐ外や、小さな島の国も）
    const tol = 6 / M.zoom;
    const slim = home ? (M.finger ? 3 : 2) / M.zoom : tol;
    const mine = (k, id) => M.sel.some((q) => q.k === k && q.id === id); // 選んでいる物は、いつもどおりつかめる
    const tiny = (st) => {
      if (!home || mine('stamp', st.id) || stampName(st) || st.entryId) return false;
      const ad = AS.BY_ID[st.a];
      if (!ad || !NATURAL_CATS[ad.cat]) return false;
      const sp = AS.sprite(st.a, st.v, palKey(), 1, st.tint);
      return Math.max(sp.w, sp.h) * st.s * M.zoom < (M.finger ? 34 : 26);
    };
    if (!skipLabels && !layerLocked('labels')) {
      let best = null;
      for (let i = m.labels.length - 1; i >= 0; i--) {
        const lb = m.labels[i];
        const box = M.labelBoxes.get(lb.id);
        if (!box) continue;
        const a = -(lb.rotation || 0) * Math.PI / 180;
        const [bx, by] = labelBoxCenter(lb, box);
        const dx = x - bx;
        const dy = y - by;
        const rx = dx * Math.cos(a) - dy * Math.sin(a);
        const ry = dx * Math.sin(a) + dy * Math.cos(a);
        if (Math.abs(rx) > box.w / 2 + tol || Math.abs(ry) > box.h / 2 + tol) continue;
        if (bare) return { k: 'label', id: lb.id };
        const own = mine('label', lb.id);
        let d = Infinity; // いちばん近い字の真ん中まで（字の大きさの何倍か）
        const at = E.labelGlyphs(lb);
        const half = at.length / 2;
        if (half > 0 && Number.isInteger(half)) at.push([0, 1].map((c) => (at[half - 1][c] + at[half][c]) / 2)); // 名前の真ん中（字が偶数だと、字と字のすき間になる）を押したときも、その名前
        at.forEach(([gx, gy]) => { d = Math.min(d, Math.hypot(x - gx, y - gy) / (lb.size || 16)); });
        if (home && !own && d > 0.7 && NAT.keyOfLabel(lb) !== home) continue;
        if (own) d -= 0.5;
        if (!best || d < best.d) best = { d, id: lb.id };
      }
      if (best) return { k: 'label', id: best.id };
    }
    if (!layerLocked('stamps')) {
      for (let i = m.stamps.length - 1; i >= 0; i--) {
        const st = m.stamps[i];
        if (stampHit(st, x, y, mine('stamp', st.id) ? tol : slim) && !tiny(st)) return { k: 'stamp', id: st.id };
      }
    }
    const one = M.sel.length === 1 ? M.sel[0] : null;
    const kinds = [['path', 'lines', 'paths'], ['area', 'areas', 'areas']];
    for (const [k, prop, layer] of kinds) {
      if (layerLocked(layer)) continue;
      const list = m[prop];
      for (let i = list.length - 1; i >= 0; i--) {
        const it = list[i];
        if (k === 'area' && A.fixed(it)) continue; // 国の縁はつかまない（中を押すと選べる）
        if (one && one.k === k && one.id === it.id) {
          for (let v = 0; v < it.points.length; v++) {
            if (Math.hypot(x - it.points[v][0], y - it.points[v][1]) <= tol * 1.4) return { k, id: it.id, vertex: v };
          }
        }
        const n = it.points.length;
        if (home && THIN_KINDS[it.kind] && (it.w || 1) * M.zoom < (M.low ? 0.5 : 0.9) && !mine(k, it.id)) continue; // M.low … 拡大した所の、くわしい地図（線は細めに描いてある）
        const reach = home && !mine(k, it.id) ? (it.kind === 'border' ? 0.5 : 1) * slim + (it.w || 1) : tol + 2.5 * (it.w || 1);
        for (let v = 0; v < n - (k === 'path' ? 1 : 0); v++) {
          if (distToSeg(x, y, it.points[v], it.points[(v + 1) % n]) <= reach) return { k, id: it.id };
        }
      }
    }
    if (!layerLocked('areas')) {
      const onLand = E.sampleH(M.H, m.gw, m.gh, m.cell, x, y) > 0;
      for (let i = m.areas.length - 1; i >= 0; i--) {
        const ar = m.areas[i];
        if (ar.land && !onLand) continue; // 陸だけを塗る領域は、海をクリックしても選ばない
        if (A.inside(x, y, ar)) return { k: 'area', id: ar.id, inside: true };
      }
      const by = home && m.areas.find((q) => A.keyOf(q) === home && A.fixed(q));
      if (by) return { k: 'area', id: by.id, inside: true };
    }
    return null;
  }

  // ───── 描画 ─────
  function palKey() { return (E.PALETTES[M.map.style.palette] || E.PALETTES.parchment).assets; }
  function pal() { return E.PALETTES[M.map.style.palette] || E.PALETTES.parchment; }

  /**
   * 再描画を予約する。viewOnly＝見え方（拡大・移動・カーソル）だけが変わったときは、
   * 地図全体を1枚に描いておいた「場面の画像」を使って速く描く。中身が変わったら描き直す。
   */
  function draw(viewOnly) {
    if (!M || !M.ctx) return;
    M.mustDraw = true;
    if (!viewOnly) {
      const rev0 = M.contentRev || 0;
      const add = M.adding;
      M.adding = null;
      // 物を足しただけ（素材を置く・まく、線や領域を引く、文字を置く）で、画面が「場面の画像＋足した物」のままなら、
      // 場面の画像を作り直す間も、それに足した物を重ねて見せられる（作り直しは、こまに分けて進める）。
      // 地形を仕上げている間などに見せている、間に合わせの場面の画像のときも同じ
      const onScene = !!(add && (M.consistent || (M.sceneStandIn && M.shown === 'scene')));
      M.sceneDirty = true;
      if (!onScene) M.sceneStandIn = false;
      M.contentRev = rev0 + 1;
      const S0 = M.sceneAdds || (M.sceneAdds = new Set());
      if (onScene) add.forEach((k) => S0.add(k));
      else {
        M.consistent = false;
        // 画面が取っておいた層の絵のときは、足した物をその上に重ねる（足した瞬間に地図全体を描き直して止まらないように）
        if (add) addOnLive(add, rev0);
      }
    }
    if (M.raf) return;
    M.raf = requestAnimationFrame(frame);
  }
  /** 次の draw() は、これらの物（'stamp:id' など）を足しただけの変更 */
  function markAdd(keys) { if (M) M.adding = keys; }
  /**
   * 物を足したとき、取っておいた層（足す前の中身どおり）があれば、それを使い続け、足した物はその上に描く
   * （散布し終えた後と同じ「手を離した後に重ねる物」として。正しい重なりの絵は、手が止まってから作り直す）。
   * rev0：足す前の中身の版
   */
  function addOnLive(keys, rev0) {
    const L = M.live;
    if (!keys.length || !L || L.flat || !L.mid || L.key !== liveKey(curView())) return;
    const P = M.livePending;
    if (P && L.drag === P.drag) {
      // 動かし終えた・まき終えた物を重ねている間に足した：重ねる物に加える
      if (P.rev !== rev0) return;
      keys.forEach((k) => P.only.add(k));
      P.rev = M.contentRev;
      return;
    }
    if (L.drag || L.rev !== rev0) return;
    const d = { kind: 'add', added: new Set(keys) };
    L.drag = d;
    M.livePending = { drag: d, only: d.added, trips: false, rev: M.contentRev };
  }
  /**
   * 地形（陸・海・起伏・地面の絵）だけが変わったときの再描画。地名や素材などの絵は描き直さず、
   * 取っておいた「地形より上の絵」を新しい地形に重ねる（場面の画像は、手を止めてから作り直す）
   */
  function drawTerrain(maskChanged) {
    if (!M || !M.ctx) return;
    M.mustDraw = true;
    M.sceneDirty = true;
    M.terrainView = (M.terrainView || 0) + 1;
    // 陸地マスクが変わった（陸の形が変わった）ときは、取っておいた層の川・領域の塗りが古くなる（手が止まったら用意し直す）。
    // 地形の色だけを仕上げたとき（maskChanged＝false）は、層はそのまま使える
    if (M.live && maskChanged !== false) M.live.stale = true;
    if (M.raf) return;
    M.raf = requestAnimationFrame(frame);
  }
  /** 筆で変えた地形の範囲を覚えておき、1こまに1回だけまとめて描く（筆の1回の動きで何度も描き直さない） */
  function markTerrain(x0, y0, x1, y1) {
    const r = M.tdirty;
    M.tdirty = r ? [Math.min(r[0], x0), Math.min(r[1], y0), Math.max(r[2], x1), Math.max(r[3], y1)] : [x0, y0, x1, y1];
  }
  /**
   * d（筆で塗っている途中）があり、地図を縮めて見ているときは、2×2 画素ずつの下書きで描き、描いた所を覚えておく
   * （手を離したら細かく描き直す）。地形の絵は1画素ずつ計算するので重く、縮めて見ているときは指の少しの動きで広い所を
   * 塗るので、細かく描くと こまが追いつかない。下書きの2×2 画素が画面で1.5画素より大きくなる倍率（拡大して見ている
   * とき）は、粗さが見えるので細かく描く（このときは指の動きで塗る所がせまいので、細かく描いても軽い）
   */
  function flushTerrain(d) {
    const r = M && M.tdirty;
    if (!r) return;
    M.tdirty = null;
    if (d && M.dpr * M.zoom * 2 <= M.res * 1.5) {
      if (!d.tiles) d.tiles = tileMask();
      tileRect(d.tiles, r[0], r[1], r[2], r[3]);
      terrainRect(r[0], r[1], r[2], r[3], 2);
    } else terrainRect(r[0], r[1], r[2], r[3]);
  }

  /** 拡大・移動で、見え方だけが変わった。止まるまでは、描いてある絵をずらす・のばす（描き直さない） */
  function glide() {
    navigating();
    if (!M.raf) M.raf = requestAnimationFrame(frame);
  }
  /** 拡大・移動の操作中（止まってから少しして、くっきり描き直す）。ms … 止まったとみなすまでの時間（指を離したときは短く） */
  function navigating(ms) {
    M.navigating = true;
    clearTimeout(M.navTimer);
    M.navTimer = setTimeout(() => { if (!M) return; M.navigating = false; draw(true); ZOOM.look(); if (TERRAIN_TOOLS.includes(PREF.tool)) scheduleLivePrep(); }, ms || 170);
  }

  /** 場面の画像の最大の細かさ（大きすぎる画像は端末の負担になる）。low … 拡大した所の、くわしい地図の紙（せまい範囲なので、もう少しこまかく） */
  function capOf(W, Hpx, low) { const k = Math.min(low ? 3.4 : 3, 3200 / Math.max(W, Hpx)); return M.coarse ? Math.min(k, Math.sqrt((low ? 7e6 : 5e6) / (W * Hpx))) : k; }
  function sceneCap() { return capOf(M.W, M.Hpx, !!M.low); }
  /**
   * 倍率 S（1単位を何画素で見せているか）のときの、場面の画像の細かさ。最大の細かさを越えて拡大しているときは、地図を
   * 動かす間の下絵だけに使うので、指で使う端末では粗くてよい（描く量とメモリを減らす。はっきりした絵は、見えている所だけ別に描く）
   */
  function sceneCs(S) { const cap = sceneCap(); return M.coarse && S > cap + 1e-6 ? Math.min(cap, Math.max(1, S * 0.5)) : Math.min(S, cap); }

  function buildScene(cs) {
    cancelSceneJob();
    const w = Math.max(1, Math.ceil(M.W * cs));
    const hh = Math.max(1, Math.ceil(M.Hpx * cs));
    if (!M.scene) M.scene = { canvas: document.createElement('canvas'), scale: 0 };
    else if (isKept(M.scene.canvas)) {
      // 元に戻すときのために取っておいた画像には描かない（予備の画像か、新しい画像に描く）
      const sp = M.sceneSpare;
      M.sceneSpare = null;
      M.scene.canvas = sp && !isKept(sp) ? sp : document.createElement('canvas');
    }
    const c = M.scene.canvas;
    if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; }
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, hh);
    renderMap(g, { scale: cs, tx: 0, ty: 0, w, h: hh, editing: true, scene: true }, { underCache: 'scene' });
    M.scene.scale = cs;
    M.scene.env = sceneEnv();
    M.sceneGen = (M.sceneGen || 0) + 1;
    M.sceneRev = M.contentRev;
    sceneFresh(!!M.tpart);
  }
  /**
   * 場面の画像が今の中身どおりになった。terrainOld：地形だけは仕上げの途中の絵（地形を描き終えたら作り直す。
   * それまでは、ほかに見せる絵がないときの間に合わせ）
   */
  function sceneFresh(terrainOld) {
    M.sceneDirty = !!terrainOld;
    M.consistent = true;
    M.sceneStandIn = !!terrainOld;
    if (M.sceneAdds) M.sceneAdds.clear();
    // 開いた直後に見せていた「地形だけの絵」は、もう使わない（画面と同じ大きさの画像なので手放す）
    if (M.bare) { M.bare.comp.width = 0; M.bare.comp.height = 0; M.bare = null; }
    // （画像の書き出し中は、その進み具合を出しているので消さない）
    if (!M.job && !M.exporting && M.progress && !M.progress.hidden) M.progress.hidden = true;
  }

  /**
   * 場面の画像の作り直しを、こまごとに少しずつ進める（1こまで8ミリ秒まで）。描いている間は前の場面の画像を見せておき、
   * 描き終えたら入れ替える（web.dev「Optimize long tasks」・「Rendering performance」：1こま16ミリ秒の中に収める）。
   * 中身が変わったら描きかけは捨てる。動かしている間・地図を動かしている間は休む
   */
  function startSceneJob(cs) {
    cancelSceneJob();
    // 急がない作り直し：画面はもう正しい絵（地図を動かすときの下絵・足した物を重ねて見せている間）。
    // マウスや指が動いている間は休む（筆の輪を動かす間などに重ならないように）。倍率が変わって ぼやけているときは急ぐ
    // 開いた直後（場面の画像がまだなく、地形だけを見せている）も急ぐ
    const S = M.dpr * M.zoom;
    const urgent = !M.scene || !!(Math.abs(M.scene.scale - cs) > 1e-6 && S <= sceneCap() + 1e-6);
    M.sceneJob = { cs, urgent, rev: M.contentRev, maskRev: M.maskRev, it: null, canvas: null, boost: pathBoost, raf: 0 };
    const J = M.sceneJob;
    J.raf = requestAnimationFrame(() => stepSceneJob(J));
  }
  function stepSceneJob(J) {
    if (!M || !M.ctx || M.sceneJob !== J) return;
    J.raf = 0;
    // 地形の一部を描き直している間（筆で塗った後の仕上げ・元に戻す）：場面の画像の中身が今どおりで、変わったのが地形だけなら、
    // 描き直し終えるまで待つ（2度作らない）。その間は、地形より上の層を今の中身で用意しておき、場面の画像の代わりに使う。
    // 中身を変えたとき（塗った後すぐに散布する・素材を動かす・物を足す・元に戻すなど）は待たずに作る（地形は仕上げの途中の絵になるので、
    // 地形を描き終えたら、もう一度作る）。物を消す・元に戻すときなどに、地図全体を一度に描き直すことになっても、軽く済むように
    if (M.tpart && M.scene && M.sceneRev === J.rev) {
      if (!M.viewJob && !M.prepTimer && !M.drag && !liveFresh(curView())) scheduleLivePrep();
      J.raf = requestAnimationFrame(() => stepSceneJob(J));
      return;
    }
    if (J.rev !== M.contentRev || J.maskRev !== M.maskRev) { cancelSceneJob(); draw(true); return; }
    const busy = !J.urgent && performance.now() - (M.lastInput || 0) < 300;
    if (sceneCanWait() || restFirst(J.cs)) { J.raf = requestAnimationFrame(() => stepSceneJob(J)); return; }
    // 画面の絵を作り直している間は休む（見えている絵が先。場面の画像は地図を動かすときの下絵）
    if (M.navigating || (M.drag && M.drag.kind !== 'pan') || M.job || busy || (M.viewJob && !J.urgent)) { J.raf = requestAnimationFrame(() => stepSceneJob(J)); return; }
    // この こまの持ち時間を、ほかの仕事が使い切っていたら、次のこまに回す
    // 開いた直後（まだ地形しか出ていない）は、少し長めに（早く仕上げる）
    const budget = sliceBudget(J.urgent ? 12 : 8, M.scene ? 30 : 42);
    if (budget <= 0) { J.raf = requestAnimationFrame(() => stepSceneJob(J)); return; }
    const t0 = performance.now();
    if (!J.canvas) {
      // 大きな画像の場所を取って消すのは、それだけで1歩にする
      const w = Math.max(1, Math.ceil(M.W * J.cs));
      const hh = Math.max(1, Math.ceil(M.Hpx * J.cs));
      const c = M.sceneSpare && (!M.scene || M.sceneSpare !== M.scene.canvas) ? M.sceneSpare : document.createElement('canvas');
      M.sceneSpare = null;
      if (c.width !== w || c.height !== hh) { c.width = w; c.height = hh; }
      const g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, hh);
      flushCanvas(c);
      J.canvas = c;
      sliceUsed(t0);
      J.raf = requestAnimationFrame(() => stepSceneJob(J));
      return;
    }
    if (!J.it) {
      const g = J.canvas.getContext('2d');
      // 描き始めたときの地形の版（描いている間に地形が変わったら、でき上がりは地形だけが古い絵）
      J.tv = M.terrainView || 0;
      // 到達圏の表示などを変えると中身の版が変わる（描きかけは捨てる）ので、描き始めたときのものが、でき上がりの絵のもの
      J.env = sceneEnv();
      J.it = renderSteps(g, { scale: J.cs, tx: 0, ty: 0, w: J.canvas.width, h: J.canvas.height, editing: true, scene: true }, { underCache: 'scene', slice: 'scene' });
    }
    // 道の太さの倍率は、ほかの描画と共用なので、この仕事の分を出し入れする
    const saved = pathBoost;
    pathBoost = J.boost;
    let done = false;
    try {
      while (performance.now() - t0 < budget) {
        const r = J.it.next();
        if (r.done) { done = true; break; }
        // canvas の命令は、ためておいて後でまとめて描かれる（画面に出すときに一度に描くと、そのこまが止まる）。
        // 一区切りごとに、描いている画像の写しを取らせて、その場で描き終えさせる（かかった時間がこの こまに入る）
        flushCanvas(r.value);
      }
    } finally {
      J.boost = pathBoost;
      pathBoost = saved;
      sliceUsed(t0);
    }
    if (!done) { J.raf = requestAnimationFrame(() => stepSceneJob(J)); return; }
    M.sceneJob = null;
    freeSliceLayer('scene');
    if (!M.scene) M.scene = { canvas: J.canvas, scale: J.cs };
    else {
      // 前の場面の画像は予備にする（元に戻すときのために取っておいた画像なら、そのまま取っておく）
      if (!isKept(M.scene.canvas)) M.sceneSpare = spareOk(M.scene.canvas);
      M.scene.canvas = J.canvas;
      M.scene.scale = J.cs;
    }
    M.scene.env = J.env;
    M.sceneGen = (M.sceneGen || 0) + 1;
    M.sceneRev = J.rev;
    if (M.tpart || J.tv !== (M.terrainView || 0)) {
      // 中身は今どおりだが、地形は仕上げの途中の絵：地形を描き終えたら作り直す（それまでは間に合わせ）。
      // 取っておいた層の絵（新しい地形の上に描いた絵）を見せているときは、それを使い続ける（見え方を行き来させない）
      sceneFresh(true);
      draw(true);
      return;
    }
    sceneFresh();
    // 手を離した後・地形を変えた後に取っておいた絵は、ここで手放す（手が止まってから用意した新しい絵は、そのまま使う）
    if (M.live && liveOld(M.live)) M.live = null;
    M.livePending = null;
    draw(true);
    if (TERRAIN_TOOLS.includes(PREF.tool)) scheduleLivePrep();
  }
  function flushCanvas(c) {
    if (!c || typeof createImageBitmap !== 'function') return;
    try { createImageBitmap(c, 0, 0, 1, 1).then((b) => b.close(), () => {}); } catch (e) { /* 写しが取れない環境では、そのまま */ }
  }
  function cancelSceneJob() {
    const J = M && M.sceneJob;
    if (!J) return;
    if (J.raf) cancelAnimationFrame(J.raf);
    M.sceneJob = null;
    freeSliceLayer('scene');
    if (J.canvas) M.sceneSpare = spareOk(J.canvas);
  }
  /** 予備に取っておく画像：大きすぎるもの（拡大して作った場面の画像など）は手放す（スマホのメモリを使いすぎない） */
  function spareOk(c) { return c && c.width * c.height <= 4e6 ? c : null; }

  /** くわしい地図（紙）を待っている間は、倍率だけがちがう場面の画像の作り直しを待つ（紙が出れば、この倍率の絵は要らない） */
  function sceneCanWait() { return !!M.scene && !M.sceneDirty && !M.tpart && ZOOM.wanted(); }
  /**
   * 指で使う端末で、倍率だけが変わったとき：指を離してから少しの間は、場面の画像の作り直しを始めない（続けて動かす・
   * 拡大することが多い。それまでは、前の絵を伸ばして見せる）。前の絵を縮めて見せているときは、ぼやけないので、もっと待つ
   */
  function restFirst(cs) {
    if (!M.coarse || !M.scene || M.sceneDirty || M.tpart) return false;
    const k = cs / M.scene.scale; return handOn(k < 1 && k > 0.45 ? 1500 : 380);
  }
  /** 指で使う端末で、指がふれているか、離してから ms ミリ秒たっていないか */
  function handOn(ms) { return !!M.coarse && (M.pointers.size > 0 || performance.now() - (M.lastInput || 0) < ms); }

  function scheduleSceneBuild() {
    if (M.sceneTimer || M.sceneJob) return;
    // 拡大して見ているとき（場面の画像は地図を動かすときの下絵だけに使う）は、作り直しを長めに待つ（続けて描く間に重ならないように）
    const wait = M.dpr * M.zoom > sceneCap() + 1e-6 ? 1200 : 260;
    M.sceneTimer = setTimeout(() => {
      if (!M) return;
      M.sceneTimer = 0;
      if (M.navigating || (M.drag && M.drag.kind !== 'pan') || M.job || sceneCanWait()) { scheduleSceneBuild(); return; }
      const cs = sceneCs(M.dpr * M.zoom);
      // 場面の画像の細かさを越えて拡大しているとき（場面の画像は地図を動かす間の下絵だけ）：中身が同じで、
      // 細かさが足りていれば作り直さない（拡大のたびに、地図全体の大きな画像を描き直さない）
      const fine = !!(M.scene && M.dpr * M.zoom > sceneCap() + 1e-6 && M.scene.scale >= cs * 0.75);
      let changed = false;
      if (M.sceneDirty || !M.scene || (Math.abs(M.scene.scale - cs) > 1e-6 && !fine)) {
        // こまに分けて作り直す（描き終えたら、取っておいた絵を手放して入れ替える。前の場面の画像がないときは、
        // 地形だけの絵を見せておく）。同じ細かさ・同じ中身で作っている途中なら、それを続ける
        const J = M.sceneJob;
        if (!(J && Math.abs(J.cs - cs) < 1e-6 && J.rev === M.contentRev)) startSceneJob(cs);
        return;
      }
      // 取っておいた「地形より上の絵」は、古くなっていれば、ここで手放す（地形を変えた後の陸地の形に合わせた領域の塗りも、ここで描き直る）
      if (M.live && liveOld(M.live)) { M.live = null; changed = true; }
      M.livePending = null;
      if (changed) draw(true);
      if (TERRAIN_TOOLS.includes(PREF.tool)) scheduleLivePrep();
    }, wait);
  }

  // ───── 描き直しを減らす仕組み（MDN「Optimizing canvas」：変わらない絵は別の画像に描いておき、変わった所だけ描く） ─────
  function curView() {
    const S = M.dpr * M.zoom;
    return { scale: S, tx: M.dpr * M.ox, ty: M.dpr * M.oy, w: M.canvas.width, h: M.canvas.height, editing: true };
  }
  function liveKey(view) { return view.scale + ',' + view.tx + ',' + view.ty + ',' + view.w + ',' + view.h; }
  function viewBox(view) { return { scale: view.scale, tx: view.tx, ty: view.ty, w: view.w, h: view.h }; }
  /**
   * 「取っておいた絵＋変わる物だけ」で描けるときは { drag, only } を返す（only＝その場で描く物の印 'stamp:id' など）。
   *   ・地形の筆／地形を少しずつ描いている間（開いたとき・作り直し）：地形より上の絵は変わらない
   *   ・素材・文字・道・領域を動かす・大きさや向きを変える間：動かしている物だけを描く
   *   ・散布の筆：まいた素材だけを描く
   *   ・地形の筆を止めた直後（場面の画像を作り直すまで）：取っておいた絵がそのまま使える間は使う
   * 消しゴムは、消えた素材を取っておいた絵から消せないので、今までどおり全体を描く（null）
   */
  function liveSpec(view) {
    const d = M.drag;
    if (d && d.kind === 'stroke') {
      if (TERRAIN_TOOLS.includes(PREF.tool)) {
        // 動かし終えた・足した物を重ねている間に塗り始めたら、それを続けて使う（地形は層の下なので、変わった所だけ重ね直せる。
        // 塗り始めに地形より上の絵を全部描き直して止まらないように）
        const P0 = M.livePending;
        const L0 = M.live;
        if (P0 && L0 && !L0.flat && L0.drag === P0.drag && P0.rev === M.contentRev && L0.key === liveKey(view)) return { drag: P0.drag, only: P0.only, trips: P0.trips };
        return { drag: null, only: null };
      }
      if (PREF.tool === 'scatter') return addOnScene(view) ? null : { drag: d, only: d.added || (d.added = new Set()), trips: !!d.trips };
      if (PREF.tool === 'erase' && eraseLive(view, d)) return { drag: d, only: null, erase: true };
      return null;
    }
    if (d && d.moved && (d.kind === 'move' || d.kind === 'scale' || d.kind === 'rotate')) {
      if (!d.live) d.live = movingKeys(d);
      return { drag: d, only: d.live.keys, trips: d.live.trips };
    }
    const L = M.live;
    // 動かし終えた・散布し終えた直後：ほかに何も変わっていなければ、場面の画像を作り直すまで（手が止まるまで）、
    // 取っておいた絵に、動かした物・まいた素材を重ねて描く（離した瞬間に地図全体を描き直して止まらないように）。
    // 次の物をつかんだだけ（まだ動かしていない）・範囲を囲んでいる間なども、中身と見る位置が同じなら続けて使う
    // （つかんだ瞬間に地図全体を描き直して止まらないように。中身を変える操作は、上で別に扱っている）
    const P = M.livePending;
    if (P && !M.job && L && L.drag === P.drag && P.rev === M.contentRev && M.sceneDirty && L.key === liveKey(view)) return { drag: P.drag, only: P.only, trips: P.trips };
    // 地形を描いている途中に拡大・移動するときは、場面の画像で間に合わせる（こまごとに取っておく絵を作り直さない）
    if (M.job) return M.navigating ? null : { drag: null, only: null };
    if (L && !L.drag && M.sceneDirty && L.rev === M.contentRev && L.key === liveKey(view)) return { drag: null, only: null };
    return null;
  }
  /** 画面が「場面の画像＋足した物」のままで、場面の画像が今の倍率どおり：足す操作は、それに重ねて描ける */
  function addOnScene(view) {
    return !!(M.consistent && M.scene && Math.abs(M.scene.scale - view.scale) < 1e-6 && view.scale <= sceneCap() + 1e-6);
  }
  /** 手を離した後も、取っておいた絵を使い続けてよいことを覚えておく（draw() の後に呼ぶ：中身の版をここで控える） */
  function keepLive(d) {
    const L = M.live;
    const only = d.live ? d.live.keys : d.added;
    M.livePending = L && L.drag === d && only && only.size ? { drag: d, only, trips: d.live ? d.live.trips : !!d.trips, rev: M.contentRev } : null;
  }
  /**
   * 散布し始めるとき：前に散布した・動かした・足した物を重ねている取っておいた絵があれば、それを引き継ぎ、
   * 重ねていた物も一緒に上に描く（描き始めに作り直さない）
   */
  function adoptLive(d) {
    const P = M.livePending;
    const L = M.live;
    const view = curView();
    if (P && L && L.drag === P.drag && P.rev === M.contentRev && L.key === liveKey(view)) {
      d.added = new Set(P.only);
      d.trips = !!P.trips;
      L.drag = d;
      M.livePending = null;
      return;
    }
    // 地形の筆で塗った直後など、場面の画像がまだ古く、今の中身どおりの層（動かしている物なし）を取ってあるときは、
    // それを引き継いで、まいた素材をその上に描く（まき始めに、地形より上の絵を全部描き直して止まらないように）
    if (!P && L && !L.drag && !L.flat && L.mid && L.rev === M.contentRev && L.key === liveKey(view) && !addOnScene(view)) {
      d.added = new Set();
      L.drag = d;
    }
  }
  /**
   * 動かしている物の印（keys）。物語の足どり・年表の出来事に使われている場所（名前や設定資料とつながった素材）を
   * 動かすときは trips＝true：足どりの線と出来事の印も、取っておく絵には入れず、こまごとに描く（場所と一緒に動く）。
   * 到達圏は、動かしている間は前の結果のまま（updateReach）なので、取っておく絵に入れてよい
   */
  function movingKeys(d) {
    const st = M.map.style;
    const list = d.orig || [{ k: d.k, id: d.id }];
    const keys = new Set();
    let trips = false;
    for (const o of list) {
      if (o.k === 'stamp' && (st.journey || st.history)) {
        const s = findObj('stamp', o.id);
        if (s && (s.entryId || stampName(s))) trips = true;
      }
      keys.add(o.k + ':' + o.id);
    }
    return { keys, trips };
  }
  /**
   * 地形より上の絵（'mid'）と、縮尺・凡例・題名・枠（'top'）を、画面と同じ大きさの画像に描いて取っておき、
   * 紙と影・地形・紙の質感まで重ねた「でき上がりの絵」（comp）も作っておく
   */
  function buildLive(view, spec) {
    // 層をこまに分けて用意している途中なら、それはやめて、ここで描く（同じ画像に描くので）
    if (M.viewJob && M.viewJob.live) cancelViewJob();
    const d = spec.drag;
    if (d && d.upatch === undefined) d.upatch = underPatchInfo(d);
    if (d && d.upatch && d.upatch.natural && !spec.trips && spec.only && spec.only.size) {
      const F = buildLiveFlat(view, spec, d.upatch, d.base0);
      if (F) return F;
    }
    const buf = M.liveBuf || (M.liveBuf = { mid: document.createElement('canvas'), top: document.createElement('canvas'), comp: document.createElement('canvas') });
    const except = spec.only && spec.only.size ? new Set(spec.only) : null;
    const size = (c) => { if (c.width !== view.w || c.height !== view.h) { c.width = view.w; c.height = view.h; } };
    [['mid', { part: 'mid', except, noTrips: !!spec.trips, underCache: 'view', underPatch: except && d ? d.upatch : null }], ['top', { part: 'top' }]].forEach(([k, o]) => {
      const c = buf[k];
      size(c);
      const g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      renderMap(g, view, o);
    });
    size(buf.comp);
    M.live = { key: liveKey(view), view: viewBox(view), drag: spec.drag, rev: M.contentRev, tv: M.terrainView || 0, t: performance.now(), stale: false, mid: buf.mid, top: buf.top, comp: buf.comp, detail: liveDetail(view) };
    M.liveDirty = null;
    composeRegion(M.live, view, null);
    return M.live;
  }
  /**
   * 下の層（陸の領域の塗り・方位線・川・航路や国境・山や木）が読む物の指紋。
   * 町や建物・文字・道を動かしたり、名前を変えたりしても変わらない（下の層を描き直さずに貼れる）。
   * 素材の一覧・線・領域・配色・表示の設定・陸地マスクの版から、2つの32ビットの値を作る。
   * orig（素材の id → 元の中身）を渡すと、その素材は元の位置・大きさ・向きとして数える（動かし始める前の指紋）
   */
  function underSig(m, orig) {
    let a = 0x811c9dc5 | 0;
    let b = 0x2545f491 | 0;
    const int = (x) => { a = Math.imul(a ^ x, 16777619); b = Math.imul(b ^ x, 0x5bd1e995); b ^= b >>> 13; };
    const num = (v) => int(Math.round((+v || 0) * 1000) | 0);
    const str = (t) => { const q = t == null ? '' : String(t); int(q.length); for (let i = 0; i < q.length; i++) int(q.charCodeAt(i)); };
    str(palKey());
    str(JSON.stringify(m.style));
    ['areas', 'deco', 'terrain', 'paths', 'stamps'].forEach((k) => int(layerHidden(k) ? 1 : 0));
    num(M.maskRev || 0);
    num(M.map.cell);
    // 方位線は方位記号から引く
    const comp = M.map.stamps.find((q) => q.a === 'compass' || q.a === 'compass-simple');
    if (comp) { num(comp.x); num(comp.y); } else int(-1);
    m.areas.forEach((ar) => { str(JSON.stringify(ar)); int(habitatOf(ar) ? 1 : 0); });
    // 川は注ぐ先・分かれる元の川の形に合わせて描く（どちらも道ではない線なので、ここに入る）
    m.lines.forEach((ln) => { if (!ROAD_KINDS.includes(ln.kind)) str(JSON.stringify(ln)); });
    for (const q0 of m.stamps) {
      const q = (orig && orig.get(q0.id)) || q0;
      const ad = AS.BY_ID[q.a];
      if (!ad || !NATURAL_CATS[ad.cat]) continue;
      str(q.a); num(q.v); num(q.x); num(q.y); num(q.s); num(q.r); int(q.f ? 1 : 0); str(q.tint);
    }
    return (a >>> 0).toString(36) + '.' + (b >>> 0).toString(36);
  }
  /**
   * 下の層の画像（slot：'scene'＝場面の画像と同じ地図全体 / 'view'＝画面と同じ大きさ）。中身の指紋と位置が同じなら作り直さない。
   * 画面の大きさの層は、同じ細かさの場面の下の層があれば、場面の画像を画面に貼るのと同じように貼って作る（描き直さない）。
   * fresh：こまに分けて描くとき。描いている途中の画像を使われないよう、別の画像に描いてから入れ替える
   */
  function* underImageSteps(view, slot, opts, m, fresh) {
    const S = view.scale;
    const key = slot === 'scene' ? 'scene:' + S + ':' + view.w + 'x' + view.h : liveKey(view);
    const sig = underSig(m);
    const C = M.under || (M.under = {});
    let U = C[slot];
    if (U && U.key === key && U.sig === sig) return U.canvas;
    if (slot === 'view' && opts.underPatch) { const pc = patchUnderView(view, key, sig, opts, C); if (pc) return pc; }
    if (!U) U = C[slot] = { canvas: document.createElement('canvas'), spare: null, key: '', sig: '', scale: 0 };
    const c = fresh ? (U.spare || (U.spare = document.createElement('canvas'))) : U.canvas;
    if (c.width !== view.w || c.height !== view.h) { c.width = view.w; c.height = view.h; }
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, c.width, c.height);
    // こまに分けて描くとき：大きな画像の場所を取るだけで1歩にする
    if (fresh) yield c;
    const SC = C.scene;
    // ox, oy：この画像の地図の原点の位置（画面の画素）。場面の分を写したときは、画素の境目にそろえた位置
    let ox = view.tx;
    let oy = view.ty;
    if (slot === 'view' && SC && SC.sig === sig && Math.abs(SC.scale - S) < 1e-6) {
      // 場面の分は同じ細かさで描いてあるので、拡大・縮小せず画素の境目にそろえて写す（補間でにじませない）
      ox = Math.round(view.tx);
      oy = Math.round(view.ty);
      g.drawImage(SC.canvas, ox, oy);
    } else {
      yield* renderSteps(g, view, { part: 'under', except: opts.except, slice: fresh ? opts.slice : null });
    }
    if (fresh) { U.spare = spareOk(U.canvas); U.canvas = c; }
    U.key = key;
    U.sig = sig;
    U.scale = S;
    U.ox = ox;
    U.oy = oy;
    return c;
  }
  /**
   * 動かしている物のうち下の層に入るのが山や木（素材）だけのとき、その元の中身（id → 中身）。
   * 領域・川や航路など道でない線・方位記号（方位線が地図全体で変わる）を含むときは null（下の層を全部描き直す）
   */
  function underPatchInfo(d) {
    let list = null;
    if (d.kind === 'move') list = d.orig;
    else if ((d.kind === 'scale' || d.kind === 'rotate') && d.orig0) list = [{ k: d.k, id: d.id, data: d.orig0 }];
    if (!list) return null;
    const orig = new Map();
    // natural：動かす物がすべて名前のない山や木（地名の置き場所はこれを避けないので、ほかの絵は何も変わらない）
    let natural = true;
    for (const o of list) {
      if (o.k === 'area') return null;
      if (o.k === 'path') { if (ROAD_KINDS.includes(o.data.kind)) { natural = false; continue; } return null; }
      if (o.k !== 'stamp') { natural = false; continue; }
      if (o.data.a === 'compass' || o.data.a === 'compass-simple') return null;
      const ad = AS.BY_ID[o.data.a];
      if (ad && NATURAL_CATS[ad.cat]) { orig.set(o.id, o.data); if (stampName(o.data)) natural = false; } else natural = false;
    }
    return orig.size ? { orig, natural } : null;
  }
  /**
   * 山や木を動かし始めたときの「下の層」：動かす前の下の層の画像（画面の分か、同じ細かさの場面の分）を写し、
   * 動かしている山や木があった所だけを、それを除いて描き直す（MDN「Optimizing canvas」：変わった所だけ描く）。
   * 地図全体の領域の塗り・方位線・川を描き直さないので、つかんだ瞬間に止まらない。使えないときは null
   */
  function patchUnderView(view, key, sig, opts, C) {
    const P = opts.underPatch;
    const S = view.scale;
    const sig0 = underSig(viewMap(), P.orig);
    const U0 = C.view;
    const SC = C.scene;
    const fromView = !!(U0 && U0.key === key && U0.sig === sig0);
    if (!fromView && !(SC && SC.sig === sig0 && Math.abs(SC.scale - S) < 1e-6)) return null;
    // 元の画像の地図の原点の位置（場面の分を写すときは、画素の境目にそろえる）。描き直す所も、同じ画素の並びで描く
    const ox = fromView ? U0.ox : Math.round(view.tx);
    const oy = fromView ? U0.oy : Math.round(view.ty);
    // 元の山や木の絵がかかっていた範囲（画面の画素）。広い範囲（遠く離れた山をまとめて動かすときなど）は、全部描き直した方が早い
    const R = stampsRect(P.orig, view, ox, oy);
    if (!R) return null;
    const [x0, y0, x1, y1] = R;
    const on = x1 > x0 && y1 > y0;
    let U = U0;
    if (!U) U = C.view = { canvas: document.createElement('canvas'), spare: null, key: '', sig: '', scale: 0 };
    const c = U.canvas;
    const g = c.getContext('2d');
    if (!fromView) {
      if (c.width !== view.w || c.height !== view.h) { c.width = view.w; c.height = view.h; }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.drawImage(SC.canvas, ox, oy);
    }
    if (on) patchRect(g, R, S, ox, oy, { part: 'under', except: opts.except });
    U.key = key;
    U.sig = sig;
    U.scale = S;
    U.ox = ox;
    U.oy = oy;
    return c;
  }
  /**
   * 素材（山や木）の絵がかかる範囲 [x0, y0, x1, y1]（画面の画素。地図の原点が ox, oy の画像で）。
   * 画面の外なら空の範囲、画面の35%より広ければ null（一部だけ描き直すより、全部描き直した方が早い）
   */
  function stampsRect(stamps, view, ox, oy) {
    const S = view.scale;
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    const pk = palKey();
    stamps.forEach((s) => {
      const sp = AS.sprite(s.a, s.v, pk, AS.lineScaleFor(s.s), s.tint);
      const k = S * s.s;
      const fx = s.f ? -1 : 1;
      const a = (s.r || 0) * Math.PI / 180;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const ex = ox + s.x * S;
      const ey = oy + s.y * S;
      for (const [px, py] of [[sp.x0, sp.y0], [sp.x0 + sp.w, sp.y0], [sp.x0, sp.y0 + sp.h], [sp.x0 + sp.w, sp.y0 + sp.h]]) {
        const X = k * ca * fx * px - k * sa * py + ex;
        const Y = k * sa * fx * px + k * ca * py + ey;
        if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
      }
    });
    x0 = Math.max(0, Math.floor(x0) - 2);
    y0 = Math.max(0, Math.floor(y0) - 2);
    x1 = Math.min(view.w, Math.ceil(x1) + 2);
    y1 = Math.min(view.h, Math.ceil(y1) + 2);
    if (x1 > x0 && y1 > y0 && (x1 - x0) * (y1 - y0) > view.w * view.h * 0.35) return null;
    return [x0, y0, x1, y1];
  }
  /**
   * 画像 g の範囲 R（画面の画素）だけを描き直す：まわりに余白をつけた小さな画像に、同じ画素の並び（地図の原点 ox, oy）で
   * 描き（にじみや影のぼかしが縁で切れないように）、真ん中だけを写す。o：renderSteps に渡す指定（描く層・除く物など）
   */
  function patchRect(g, R, S, ox, oy, o) {
    const [x0, y0, x1, y1] = R;
    const pad = 24;
    const pw = x1 - x0 + pad * 2;
    const ph = y1 - y0 + pad * 2;
    const pc = M.patchCanvas || (M.patchCanvas = document.createElement('canvas'));
    if (pc.width !== pw || pc.height !== ph) { pc.width = pw; pc.height = ph; }
    const pg = pc.getContext('2d');
    pg.setTransform(1, 0, 0, 1, 0, 0);
    pg.clearRect(0, 0, pw, ph);
    const sub = { scale: S, tx: ox - (x0 - pad), ty: oy - (y0 - pad), w: pw, h: ph, editing: true };
    const it = renderSteps(pg, sub, Object.assign({ visPad: 240 }, o));
    while (!it.next().done) { /* 描き切る */ }
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(x0, y0, x1 - x0, y1 - y0);
    g.drawImage(pc, pad, pad, x1 - x0, y1 - y0, x0, y0, x1 - x0, y1 - y0);
    g.restore();
  }
  /**
   * 動かし始める前に、画面に出ている地図の絵の元（場面の画像か、画面の絵）を控える。
   * 山や木だけを動かすときは、これを写して元の所だけ描き直せば、つかんだ瞬間に地図全体を描き直さずに済む
   */
  function flatBase() {
    const S = M.dpr * M.zoom;
    const view = curView();
    const key = liveKey(view);
    if (!M.sceneDirty && M.scene && Math.abs(M.scene.scale - S) < 1e-6 && S <= sceneCap() + 1e-6) return { kind: 'scene', canvas: M.scene.canvas, key };
    const V = M.vcache;
    if (V && V.key && V.key === key + '|' + (M.contentRev || 0) + '|' + (M.terrainView || 0)) return { kind: 'view', canvas: V.canvas, vkey: V.key, detail: V.detail, key };
    return null;
  }
  /**
   * 名前のない山や木だけを動かすときの「取っておく絵」：動かす前の地図の絵を写し、動かしている物の元の所だけを、
   * それを除いて描き直す（地名などはこの物を避けていないので、ほかの所の絵は動かす前と同じ）。使えないときは null
   */
  function buildLiveFlat(view, spec, P, B) {
    const S = view.scale;
    // 地形を仕上げている途中（M.tpart）でも使える：仕上げの仕事は押している間は休むので、動かしている間に地形は変わらない
    // （手を離して地形が変われば、この絵は使わずに描き直す）
    if (!B || B.key !== liveKey(view)) return null;
    let ox = view.tx;
    let oy = view.ty;
    const buf = M.liveBuf || (M.liveBuf = { mid: document.createElement('canvas'), top: document.createElement('canvas'), comp: document.createElement('canvas') });
    const c = buf.comp;
    if (B.kind === 'live') {
      // 取っておいたでき上がりの絵に、そのまま描き直す（写さない。層とは合わなくなるので、層は使わない）
      if (!M.live || M.live.comp !== B.canvas || c !== B.canvas || M.live.key !== B.key) return null;
    } else if (B.kind === 'scene') {
      if (!M.scene || M.scene.canvas !== B.canvas || Math.abs(M.scene.scale - S) > 1e-6) return null;
      ox = Math.round(view.tx);
      oy = Math.round(view.ty);
    } else if (!M.vcache || M.vcache.canvas !== B.canvas || M.vcache.key !== B.vkey) return null;
    const R = stampsRect(P.orig, view, ox, oy);
    if (!R) return null;
    if (M.viewJob && M.viewJob.live) cancelViewJob();
    if (c.width !== view.w || c.height !== view.h) { if (B.kind === 'live') return null; c.width = view.w; c.height = view.h; }
    const g = c.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (B.kind !== 'live') g.clearRect(0, 0, view.w, view.h);
    if (B.kind === 'live') { /* もう画面と同じ絵がある */ } else if (B.kind === 'scene') {
      // 画面に出していたのと同じ：紙の影 → 場面の画像（画素の境目にそろえて等倍で）
      paperUnder(g, view);
      g.drawImage(B.canvas, ox, oy);
    } else g.drawImage(B.canvas, 0, 0);
    if (R[2] > R[0] && R[3] > R[1]) patchRect(g, R, S, ox, oy, { part: 'all', except: new Set(spec.only), detail: B.kind === 'scene' ? null : B.detail || null });
    M.live = { key: liveKey(view), view: viewBox(view), drag: spec.drag, rev: M.contentRev, tv: M.terrainView || 0, t: performance.now(), stale: false, mid: null, top: null, comp: c, detail: liveDetail(view), flat: true };
    M.liveDirty = null;
    return M.live;
  }
  /**
   * 物をつかんで動かし始める・消しゴムで消し始める前の、画面に出ている地図の絵の元：場面の画像・画面の絵（flatBase）か、
   * 今の中身どおりの、取っておいたでき上がりの絵（地形を仕上げている途中は、たいていこれ）。
   * どれもなければ null（そのときは、つかんだ瞬間に画面の層を描き直す）
   */
  function grabBase() {
    const B = flatBase();
    if (B) return B;
    const view = curView();
    const L = M.live;
    if (!L || L.drag || L.stale || !L.comp || L.key !== liveKey(view) || L.rev !== M.contentRev) return null;
    if (L.flat) {
      if (M.liveDirty || L.tv !== (M.terrainView || 0)) return null;
    } else {
      // 層に分けた絵：筆で変えた地形（仕上げの途中で描き直した所）を、まだ重ね直していなければ、ここで重ね直す
      if (!L.mid || liveDetail(view) !== L.detail) return null;
      if (M.liveDirty) { const r = M.liveDirty; M.liveDirty = null; composeRegion(L, view, r); }
    }
    return { kind: 'live', canvas: L.comp, key: L.key, detail: L.detail };
  }
  /**
   * 消しゴムの「取っておく絵」：消し始める前の地図の絵を写し（取っておいたでき上がりの絵なら、そのまま使う）、
   * こまごとに、消した素材の所だけを描き直す（MDN「Optimizing canvas」：変わった所だけ描く）。使えないときは null
   */
  function eraseLive(view, d) {
    const L0 = M.live;
    if (L0 && L0.erase && L0.drag === d) return L0.key === liveKey(view) ? L0 : null;
    const B = d.base0;
    d.base0 = null;
    if (!B || B.key !== liveKey(view)) return null;
    const S = view.scale;
    let ox = view.tx;
    let oy = view.ty;
    let detail = null;
    const buf = M.liveBuf || (M.liveBuf = { mid: document.createElement('canvas'), top: document.createElement('canvas'), comp: document.createElement('canvas') });
    const c = buf.comp;
    if (M.viewJob && M.viewJob.live) cancelViewJob();
    if (B.kind === 'live') {
      // 取っておいたでき上がりの絵に、そのまま描き直していく（層とは合わなくなるので、層は使わない）
      if (!L0 || L0.comp !== B.canvas || c !== B.canvas || L0.key !== B.key) return null;
      detail = B.detail || null;
    } else {
      if (B.kind === 'scene') {
        if (!M.scene || M.scene.canvas !== B.canvas || Math.abs(M.scene.scale - S) > 1e-6) return null;
        ox = Math.round(view.tx);
        oy = Math.round(view.ty);
      } else if (!M.vcache || M.vcache.canvas !== B.canvas || M.vcache.key !== B.vkey) return null;
      else detail = B.detail || null;
      if (c.width !== view.w || c.height !== view.h) { c.width = view.w; c.height = view.h; }
      const g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, view.w, view.h);
      if (B.kind === 'scene') {
        // 画面に出していたのと同じ：紙の影 → 場面の画像（画素の境目にそろえて等倍で）
        paperUnder(g, view);
        g.drawImage(B.canvas, ox, oy);
      } else g.drawImage(B.canvas, 0, 0);
    }
    M.live = { key: liveKey(view), view: viewBox(view), drag: d, rev: M.contentRev, tv: M.terrainView || 0, t: performance.now(), stale: false, mid: null, top: null, comp: c, detail, flat: true, erase: true, ox, oy };
    M.liveDirty = null;
    return M.live;
  }
  /**
   * 消しゴムで消した素材の所だけ、絵を描き直す。名前のない山や木だけなら、その絵があった所だけ（地名の置き場所は
   * これを避けないので、ほかの所の絵は変わらない）。名前のある物・町や建物など（地名の置き場所が変わる）・広い範囲は、画面全体を描き直す
   */
  function erasePatch(L, view, d) {
    const list = d.erased;
    if (!L || !list || !list.length) return;
    d.erased = [];
    const S = view.scale;
    const natural = list.every((s) => { const ad = AS.BY_ID[s.a]; return !!(ad && NATURAL_CATS[ad.cat]) && !stampName(s) && !s.entryId; });
    const R = natural ? stampsRect(list, view, L.ox, L.oy) : null;
    const g = L.comp.getContext('2d');
    if (!R) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, view.w, view.h);
      // 下の層（山や木・領域の塗り・川）は、変わっていなければ取っておいた画像を貼る（町などを消したとき）
      renderMap(g, view, { detail: L.detail, underCache: 'view' });
      L.ox = view.tx;
      L.oy = view.ty;
      return;
    }
    if (R[2] > R[0] && R[3] > R[1]) patchRect(g, R, S, L.ox, L.oy, { part: 'all', detail: L.detail });
  }
  /** 拡大しているときに重ねる、細かく描いた地形（できていれば） */
  function liveDetail(view) {
    const dt = M.detail;
    return view.scale > M.res * 1.4 && dt && dt.ready ? dt : null;
  }
  /** 速い描き方（composeRegion）で重ねた所を、全体と同じ描き方で重ね直すように印をつける */
  function exactPart() {
    const a = M.partArea;
    if (!a) return;
    M.partArea = null;
    markLive(a[0], a[1], a[2], a[3]);
  }
  /** 地形が変わった範囲（地図の座標）を覚えておく。でき上がりの絵は、その範囲だけ重ね直す */
  function markLive(x0, y0, x1, y1) {
    const r = M.liveDirty;
    M.liveDirty = r ? [Math.min(r[0], x0), Math.min(r[1], y0), Math.max(r[2], x1), Math.max(r[3], y1)] : [x0, y0, x1, y1];
  }
  /**
   * でき上がりの絵を重ねる：紙と影 → 地形 → 取っておいた絵 → 紙の質感・暗がり → 縮尺など（'all' で描いたのと同じ絵）。
   * rect（地図の座標）を渡すと、その範囲だけ重ね直す（MDN「Optimizing canvas」：変わった所だけ描く）
   */
  /** 全体を、画像 c に重ねる（区切りながら。こまに分けて進めるときも、一度に描くときも、同じ絵になる） */
  function* composeSteps(L, view, c) {
    const g = c.getContext('2d');
    const S = view.scale;
    const px = () => g.setTransform(1, 0, 0, 1, 0, 0);
    const world = () => g.setTransform(S, 0, 0, S, view.tx, view.ty);
    px();
    g.clearRect(0, 0, view.w, view.h);
    world();
    paperUnder(g, view);
    drawTerrainImage(g, null, L.detail);
    yield c;
    if (L.mid) { px(); g.drawImage(L.mid, 0, 0); yield c; }
    if (!layerHidden('deco')) { world(); drawFinish(g, M.map.style, L.noTex); yield c; }
    px();
    if (L.top) { g.drawImage(L.top, 0, 0); yield c; }
  }
  /**
   * 細かい地形ができたとき（指で使う端末）：でき上がりの絵を、別の画像に少しずつ重ねて、できたら入れ替える。それまでは前の絵を見せておく
   * （画面と同じ大きさの絵を何枚も一度に重ねると、そのこまが止まる）
   */
  function recompose(L, view, dt) {
    const R = M.recomp;
    if (R && R.L === L && R.dt === dt && R.cv === L.cv) return;
    if (R && R.raf) cancelAnimationFrame(R.raf);
    const J = M.recomp = { L, dt, cv: L.cv, it: null, raf: 0 };
    const v = { scale: view.scale, tx: view.tx, ty: view.ty, w: view.w, h: view.h, editing: true };
    const step = () => {
      J.raf = 0;
      if (!M || M.recomp !== J) return;
      // 見る所や中身が変わったら、やめる（次に描くこまで、決め直す）
      if (M.live !== L || L.cv !== J.cv || M.drag || M.liveDirty || liveDetail(v) !== dt) { M.recomp = null; draw(true); return; }
      const budget = sliceBudget(10);
      if (M.navigating || budget <= 0) { J.raf = requestAnimationFrame(step); return; }
      const t0 = performance.now(); let done = false;
      if (!J.it) J.it = composeSteps({ mid: L.mid, top: L.top, noTex: L.noTex, detail: dt }, v, compSpare(v));
      while (!done && performance.now() - t0 < budget) { const r = J.it.next(); if (r.done) done = true; else flushCanvas(r.value); }
      sliceUsed(t0);
      if (!done) { J.raf = requestAnimationFrame(step); return; }
      M.recomp = null;
      swapComp(L);
      L.detail = dt;
      draw(true);
    };
    J.raf = requestAnimationFrame(step);
  }
  /** でき上がりの絵の予備（画面と同じ大きさの画像1枚） */
  function compSpare(view) {
    const c = M.compSpare || (M.compSpare = document.createElement('canvas'));
    if (c.width !== view.w || c.height !== view.h) { c.width = view.w; c.height = view.h; }
    return c;
  }
  /** 予備に重ね終えた絵と、いまの「でき上がりの絵」を入れ替える */
  function swapComp(L) {
    const c = M.compSpare;
    M.compSpare = M.liveBuf.comp;
    M.liveBuf.comp = c;
    L.comp = c;
    L.cv = (L.cv || 0) + 1;
    M.screen = null;
  }
  /** 取っておいた絵（L.comp）の rect（地図の座標。null なら全体）を重ね直す。返り値：重ね直した画面の画素の範囲（なければ null） */
  function composeRegion(L, view, rect) {
    if (!rect) { L.cv = (L.cv || 0) + 1; for (const c of composeSteps(L, view, L.comp)) if (!c) break; return { x0: 0, y0: 0, x1: view.w, y1: view.h }; }
    const g = L.comp.getContext('2d');
    const S = view.scale;
    let out = { x0: 0, y0: 0, x1: view.w, y1: view.h };
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    {
      // 画面の画素にそろえて切り抜く（縁がにじまないように）
      const x0 = Math.max(0, Math.floor(rect[0] * S + view.tx) - 1);
      const y0 = Math.max(0, Math.floor(rect[1] * S + view.ty) - 1);
      const x1 = Math.min(view.w, Math.ceil(rect[2] * S + view.tx) + 1);
      const y1 = Math.min(view.h, Math.ceil(rect[3] * S + view.ty) + 1);
      if (x1 <= x0 || y1 <= y0) { g.restore(); return null; }
      out = { x0, y0, x1, y1 };
      g.beginPath();
      g.rect(x0, y0, x1 - x0, y1 - y0);
      g.clip();
      g.clearRect(x0, y0, x1 - x0, y1 - y0);
    }
    // 取っておいた絵の版（画面に貼った絵と同じかを確かめるため）
    L.cv = (L.cv || 0) + 1;
    g.setTransform(S, 0, 0, S, view.tx, view.ty);
    // 地形の筆で塗っている間と、塗った後に地形を仕上げている間（地形の絵を、こまごとに書き換えている間）は、速い描き方にする：
    // 紙と影は地図の縁のまわりだけに描き（地図の中は、地形の絵が覆う）、地形は変わった所のまわりだけを写して縮める。
    // どちらも、全体を描いたときと色がごくわずかに違うこと（平均0.5段階ほど）があるので、塗り終えて仕上げも終わったら、
    // その範囲を全体と同じ描き方で重ね直す（endStroke・仕上げの終わり）
    const fast = !!((M.drag && M.drag.kind === 'stroke') || M.tpart);
    if (!fast || !insideSheet(out, view)) paperUnder(g, view);
    if (fast) {
      drawTerrainPart(g, view, out, L.detail);
      const a = M.partArea;
      M.partArea = a ? [Math.min(a[0], rect[0]), Math.min(a[1], rect[1]), Math.max(a[2], rect[2]), Math.max(a[3], rect[3])] : rect.slice();
    } else drawTerrainImage(g, null, L.detail);
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (L.mid) g.drawImage(L.mid, 0, 0);
    if (!layerHidden('deco')) {
      g.setTransform(S, 0, 0, S, view.tx, view.ty);
      drawFinish(g, M.map.style, L.noTex);
      g.setTransform(1, 0, 0, 1, 0, 0);
    }
    if (L.top) g.drawImage(L.top, 0, 0);
    g.restore();
    return out;
  }
  /** 画面の画素の範囲 R が、地図の紙の内側（縁から少し内）にあるか */
  function insideSheet(R, view) {
    const S = view.scale;
    // 地形の絵の縁は、拡大して描くと数画素ぶんにじむので、そのぶん内側だけ
    const m = 2 + 3 * Math.max(1, S / M.res);
    return R.x0 >= view.tx + m && R.y0 >= view.ty + m && R.x1 <= view.tx + M.W * S - m && R.y1 <= view.ty + M.Hpx * S - m;
  }
  /**
   * 地形の絵の、画面の画素の範囲 out の所だけを重ねる（g は地図の座標で描く向き）。地形の絵を書き換えた直後に、大きな地形の絵を
   * そのまま縮めて描くと、縮めて描くための小さな版（ミップマップ）を絵全体について作り直すので、変わった所が小さくても毎こま重い
   * （CPU を4倍遅くしたスマートフォン相当で1こま約9ms）。そこで、その所のまわりだけを小さな画像に写してから縮める（約1.6ms）。
   * 写す所の左上は4画素ごとにそろえ、まわりに余白を取る（縮めたときの色の混ぜ方が、全体を縮めて描いたときと同じになるように）
   */
  function drawTerrainPart(g, view, out, dt) {
    if (layerHidden('terrain')) { drawTerrainImage(g, null, dt); return; }
    const S = view.scale;
    // 地形の絵の1画素の大きさ（地図の座標）。絵の幅・高さは画素の整数に丸めてあるので、M.res の逆数ではなく、
    // 全体を描くとき（drawTerrainImage：絵全体を地図の幅・高さに合わせる）と同じ対応にする
    const ux = M.W / M.base.width;
    const uy = M.Hpx / M.base.height;
    const pad = 12;
    const sx0 = Math.max(0, (Math.floor((out.x0 - view.tx) / (S * ux)) - pad) & ~3);
    const sy0 = Math.max(0, (Math.floor((out.y0 - view.ty) / (S * uy)) - pad) & ~3);
    const sx1 = Math.min(M.base.width, Math.ceil((out.x1 - view.tx) / (S * ux)) + pad);
    const sy1 = Math.min(M.base.height, Math.ceil((out.y1 - view.ty) / (S * uy)) + pad);
    // 地図の外（紙の影だけの所）
    if (sx1 <= sx0 || sy1 <= sy0) return;
    // 小さな画像の幅・高さの偶数・奇数は、地形の絵全体と同じにする（縮めて描くための版を作るときの、色の混ぜ方の向きがそろう）
    let sw = sx1 - sx0;
    let sh = sy1 - sy0;
    if ((sw & 1) !== (M.base.width & 1)) sw += sx0 + sw < M.base.width ? 1 : -1;
    if ((sh & 1) !== (M.base.height & 1)) sh += sy0 + sh < M.base.height ? 1 : -1;
    if (sw <= 0 || sh <= 0) return;
    // 広い所なら、そのまま全体を縮めて描く（写す手間の分、得にならない）
    if (sw * sh > M.base.width * M.base.height * 0.25) { drawTerrainImage(g, null, dt); return; }
    const t = M.partTmp || (M.partTmp = document.createElement('canvas'));
    if (t.width !== sw || t.height !== sh) { t.width = sw; t.height = sh; }
    const tg = t.getContext('2d');
    tg.drawImage(M.base, sx0, sy0, sw, sh, 0, 0, sw, sh);
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(t, sx0 * ux, sy0 * uy, sw * ux, sh * uy);
    if (dt && dt.ready) g.drawImage(dt.canvas, dt.x, dt.y, dt.w, dt.h);
  }
  /** 画面の画素の範囲 a・b を合わせた範囲（どちらかが null なら、もう一方） */
  function unionRect(a, b) {
    if (!a) return b;
    if (!b) return a;
    return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
  }
  /** 筆の輪の半径（地図の座標。輪を出さない道具なら 0） */
  function ringRadius() {
    const t = PREF.tool;
    if (t === 'land' || t === 'water' || t === 'relief' || t === 'ground') return PREF.brush.size * M.map.cell;
    if (t === 'scatter') return PREF.scatter.size;
    if (t === 'erase') return PREF.erase.size;
    if (t === 'area') return NAT.ring();
    return 0;
  }
  /** 画面に出している筆の輪が覆う、画面の画素の範囲（線の太さとにじみの分を足す。輪がなければ null） */
  function ringRect(view) {
    if (!M.hover || M.space || (M.drag && M.drag.kind === 'pan')) return null;
    const r = ringRadius();
    if (!r) return null;
    const S = view.scale;
    const cx = view.tx + M.hover.x * S;
    const cy = view.ty + M.hover.y * S;
    // 外側の輪は半径 r＋1.2/zoom（画面で r×S＋1.2×dpr）、線の太さは 1.2×dpr。余裕を持たせる
    const R = r * S + 3 * M.dpr + 2;
    const x0 = Math.max(0, Math.floor(cx - R));
    const y0 = Math.max(0, Math.floor(cy - R));
    const x1 = Math.min(view.w, Math.ceil(cx + R));
    const y1 = Math.min(view.h, Math.ceil(cy + R));
    return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null;
  }
  /** 地図の上に重ねる印（drawOverlay）が、筆の輪だけ（または何もない）か */
  function ringOnlyOverlay() {
    if (M.sel.length || M.measure || M.regionPick || (M.draft && M.draft.length) || (M.freehand && M.freehand.active)) return false;
    const d = M.drag;
    if (d && (d.kind === 'box' || d.kind === 'region' || d.kind === 'measure')) return false;
    if (NAT.busy()) return false;
    return PREF.tool !== 'stamp';
  }
  /** 画面を全部消す（画面に何を貼ってあるかの控えも消す） */
  function clearScreen(ctx) {
    M.screen = null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, M.canvas.width, M.canvas.height);
  }
  /** 取っておいた絵（L.comp）＋筆の輪だけを画面に描いたときは、そのことを控えておく（次のこまで、変わった所だけ貼り直すため） */
  function rememberLiveScreen(view, spec) {
    const L = M.live;
    M.screen = L && !L.flat && !spec.erase && !(spec.only && spec.only.size) && ringOnlyOverlay()
      ? { L, cv: L.cv || 0, key: liveKey(view), w: M.canvas.width, h: M.canvas.height, ring: ringRect(view) } : null;
  }
  /**
   * 画面が前のこまのまま「取っておいた絵（L.comp）＋筆の輪」なら、画面全体を貼り直さず、取っておいた絵の変わった所と、
   * 筆の輪の前の所・今の所だけを貼り直す（MDN「Optimizing canvas」：画面の違う所だけを描く。地形の筆で塗っている間、
   * 1こまに画面全体の大きな画像を写さない）。できないとき（絵を作り直す・全体を重ね直す・ほかの印がある）は false
   */
  function livePatch(ctx, view, spec) {
    const sc = M.screen;
    const L = M.live;
    if (!sc || !L || sc.L !== L || sc.cv !== (L.cv || 0) || sc.key !== liveKey(view) || sc.w !== M.canvas.width || sc.h !== M.canvas.height) return false;
    if (spec.erase || (spec.only && spec.only.size) || !ringOnlyOverlay()) return false;
    // composeLive がそのまま使う場合だけ（作り直す・倍率で細かい地形を替えて全体を重ね直すときは、いつもどおり）
    if (L.flat || L.key !== liveKey(view) || L.drag !== spec.drag || !(spec.drag || L.rev === M.contentRev) || liveDetail(view) !== L.detail) return false;
    let R = null;
    if (M.liveDirty) {
      const r = M.liveDirty;
      M.liveDirty = null;
      R = composeRegion(L, view, r);
      sc.cv = L.cv || 0;
    }
    const ring = ringRect(view);
    R = unionRect(unionRect(R, sc.ring), ring);
    sc.ring = ring;
    if (!R) return true;
    const w = R.x1 - R.x0;
    const h = R.y1 - R.y0;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(R.x0, R.y0, w, h);
    ctx.drawImage(L.comp, R.x0, R.y0, w, h, R.x0, R.y0, w, h);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.tx, view.ty);
    drawOverlay(ctx);
    return true;
  }
  /**
   * 地形だけの絵（紙と影・地形・紙の質感）。地図を開いて、地形を少しずつ描いている間と、描き終えて場面の画像を
   * こまに分けて作っている間に見せる（地名や素材などの層を一度に描くと、開いた直後に画面が止まる。
   * web.dev「Optimize long tasks」）。画面と同じ大きさの画像に描いておき、地形を描き足した帯だけ重ね直す
   */
  function drawBare(ctx, view) {
    const key = liveKey(view);
    let B = M.bare;
    if (!B) B = M.bare = { comp: document.createElement('canvas'), key: '', mid: null, top: null, detail: null, noTex: false };
    // 紙の質感の画像がまだなければ、こまに分けて作り始め、それまでは質感なしで描く（できたら描き直す）
    if (!paperCanvas) { warmPaper(); if (!B.noTex) { B.noTex = true; B.key = ''; } } else if (B.noTex) { B.noTex = false; B.key = ''; }
    if (B.key !== key) {
      const c = B.comp;
      if (c.width !== view.w || c.height !== view.h) { c.width = view.w; c.height = view.h; }
      B.key = key;
      if (!M.live) M.liveDirty = null;
      composeRegion(B, view, null);
    } else if (M.liveDirty && !M.live) {
      const r = M.liveDirty;
      M.liveDirty = null;
      composeRegion(B, view, r);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(B.comp, 0, 0);
  }
  /**
   * 取っておいたでき上がりの絵を貼り、動かしている物だけをその上に描く。
   * 地形の筆のときは、地形が変わった所だけでき上がりの絵を重ね直す（画面全体の地形の拡大・紙の質感を、こまごとに描き直さない）。
   * 動かしている物は、手を離すまで、紙の質感の上に重ねて描く（離したら、正しい重なりで描き直す）
   */
  function composeLive(ctx, view, spec) {
    let L = M.live;
    if (spec.erase) {
      // 消しゴム：消した素材の所だけ描き直した絵を貼る
      erasePatch(L, view, spec.drag);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(L.comp, 0, 0);
      return;
    }
    const same = L && L.key === liveKey(view) && L.drag === spec.drag && (spec.drag || L.rev === M.contentRev);
    // 層に分けていない絵（flat）は、地形が変わった所を重ね直せない。ただし、手を離した後に、場面の画像を作り直すまでの
    // 間に合わせに使っているときは、地形の仕上げ（筆の後の細かな描き直し）が進んでも作り直さない（作り直すと、仕上げが
    // 1歩進むたびに画面全体を写し直して止まる。仕上げの違いは、場面の画像ができるまでの少しの間だけ）。陸の形が変わったら作り直す
    const terrainOld = !!(L && L.flat && (M.liveDirty || L.tv !== (M.terrainView || 0)));
    const ok = same && (!terrainOld || (!L.erase && !L.stale && !!spec.drag && spec.drag !== M.drag));
    if (!ok) L = buildLive(view, spec);
    else if (L.flat) { /* 写して元の所だけ直した絵（層に分けていないので、重ね直さずにそのまま使う） */ }
    else if (liveDetail(view) !== L.detail) { L.detail = liveDetail(view); M.liveDirty = null; composeRegion(L, view, null); }
    else if (M.liveDirty) { const r = M.liveDirty; M.liveDirty = null; composeRegion(L, view, r); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(L.comp, 0, 0);
    if (spec.only && spec.only.size) renderMap(ctx, view, { part: 'objects', only: spec.only, trips: !!spec.trips });
  }
  /**
   * 取っておいた絵が古い：動かした物・まいた物を重ねている途中、中身が変わった後。
   * 地形の筆の後の絵（陸の形に合わせる塗りや川だけが少し古い）は、新しい絵を用意できるまで、続けて塗るときに使う（描き始めに作り直さない）
   */
  function liveOld(L) { return !!(L.drag || L.rev !== M.contentRev); }
  /** 取っておいた層が、今の位置・中身どおりにそろっている（地形の筆を選んでいる間は、これがそのまま画面の絵） */
  function liveFresh(view) {
    const L = M.live;
    return !!(L && !L.drag && !L.flat && !L.stale && L.mid && L.rev === M.contentRev && L.key === liveKey(view));
  }
  /**
   * 今の中身どおりに描いてある「画面の絵」（見る位置・倍率は描いたときのもの）：{ canvas, view }。なければ null。
   * 拡大・移動の間や、手を止めた後に新しい絵を描き終えるまで、場面の画像の上に位置を合わせて重ねて間に合わせる
   * （中身を変えられるのは見えている所だけなので、その外は、少し古い場面の画像でも合っている）
   */
  function currentPicture() {
    const V = M.vcache;
    // 地形の一部だけを描き直したとき（元に戻す・やり直す）は、新しい絵ができるまで、前の画面の絵で間に合わせる
    if (V && V.view && V.canvas && V.rev === M.contentRev && (V.tv === (M.terrainView || 0) || M.sceneStandIn)) return V;
    const L = M.live;
    // 層に分けていない絵（flat）は、動かしている物がなく、地形も同じときだけ（地形を重ね直せないので）
    if (L && L.view && L.comp && !L.drag && !M.job && L.rev === M.contentRev && !(L.flat && L.tv !== (M.terrainView || 0))) {
      // 筆で変えた地形を、まだ重ね直していなければ、ここで（層に分けていない絵は、重ね直せないので使わない）
      if (M.liveDirty) {
        if (L.flat) return null;
        const r = M.liveDirty;
        M.liveDirty = null;
        composeRegion(L, L.view, r);
      }
      return { canvas: L.comp, view: L.view };
    }
    return null;
  }
  /** 地形の筆を選んでいるときは、手が止まっている間に「地形より上の絵」を用意しておく（描き始めの引っかかりをなくす） */
  function scheduleLivePrep() {
    clearTimeout(M.prepTimer);
    M.prepTimer = setTimeout(() => {
      if (M) M.prepTimer = 0;
      if (!M || !M.ctx || M.drag || M.navigating || M.job) return;
      // 地形の筆を選んでいる間と、筆で塗った後の地形を仕上げている間（場面の画像を作り直せない間。どの道具でも）
      if (!TERRAIN_TOOLS.includes(PREF.tool) && !M.tpart) return;
      const view = curView();
      // 取っておく層は地形の絵によらないので、地形を描き直しても（terrainView が変わっても）作り直さない
      const key = liveKey(view) + '|' + (M.contentRev || 0);
      const J = M.viewJob;
      if (J && J.live && J.key === key) return;
      // 画面の絵をこまに分けて作り直している間は待つ（終わったら、作り直した下の層を使って軽く用意できる）
      if (J) { scheduleLivePrep(); return; }
      if (liveFresh(view)) return;
      // こまに分けて用意する（一度に描くと、手を止めた直後に画面が止まる。web.dev「Optimize long tasks」）
      startViewJob(view, key, liveDetail(view), true);
    }, 150);
  }
  /**
   * 見えている所だけを描く（拡大していて、場面の画像では粗いとき）。描いた絵は取っておき、
   * カーソル・筆の輪・選択の枠だけが動いたこまでは、それを貼るだけにする
   */
  function drawView(ctx, view, detail, editing) {
    if (editing) { if (M.vcache) M.vcache.key = ''; renderMap(ctx, view, { detail, underCache: 'view' }); return; }
    const key = liveKey(view) + '|' + (M.contentRev || 0) + '|' + (M.terrainView || 0);
    let V = M.vcache;
    if (!V || V.key !== key || V.detail !== detail) {
      if (!V) V = M.vcache = { canvas: document.createElement('canvas'), key: '', detail: null };
      const c = V.canvas;
      if (c.width !== view.w || c.height !== view.h) { c.width = view.w; c.height = view.h; }
      const g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      renderMap(g, view, { detail, underCache: 'view' });
      V.key = key;
      V.detail = detail;
      V.view = { scale: view.scale, tx: view.tx, ty: view.ty, w: view.w, h: view.h };
      V.rev = M.contentRev;
      V.tv = M.terrainView || 0;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(V.canvas, 0, 0);
  }

  /**
   * 拡大して見ているときの画面の絵：見る位置・倍率や細かい地形が変わったときは、前の絵（場面の画像を拡大したもの＋
   * 今の中身どおりの前の画面の絵）で間に合わせ、新しい絵はこまに分けて描いてから入れ替える
   * （手を止めた瞬間に画面全体を一度に描いて止まらない。web.dev「Optimize long tasks」）。
   * 前の画面の絵がなくても、場面の画像が今の中身どおりなら、それを拡大して間に合わせる。
   * 地形の筆を選んでいる間は、新しい絵の代わりに「取っておく層」を描く（描き始めにすぐ使え、同じ絵を2度描かない）。
   * 間に合わせられる絵がないときだけ、その場で描く
   */
  function drawViewSoon(ctx, view, detail) {
    const key = liveKey(view) + '|' + (M.contentRev || 0) + '|' + (M.terrainView || 0);
    const V = M.vcache;
    if (V && V.key === key && V.detail === detail) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(V.canvas, 0, 0); return; }
    const L = M.live;
    // 指で使う端末では、どの道具でも層に分けて描く：細かい地形が後からできたとき、上の絵を描き直さず、重ね直すだけで済む
    const terrainTool = M.coarse || TERRAIN_TOOLS.includes(PREF.tool);
    // 地形の筆を選んでいる間：取っておいた層がそろっていれば、それがそのまま画面の絵（細かい地形ができたら重ね直すだけ）
    if (terrainTool && liveFresh(view)) {
      if (M.liveDirty) { const r = M.liveDirty; M.liveDirty = null; composeRegion(L, view, r); }
      const dt = liveDetail(view);
      if (dt !== L.detail) {
        if (dt && M.coarse && !M.tpart && !M.drag) recompose(L, view, dt);
        else { L.detail = dt; composeRegion(L, view, null); }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(L.comp, 0, 0);
      return;
    }
    // 地形の筆の後など：取っておいた「でき上がりの絵」が同じ位置・同じ中身なら、それで間に合わせる
    let liveOk = !!(L && !L.drag && L.comp && L.key === liveKey(view) && L.rev === M.contentRev && !(L.flat && L.tv !== (M.terrainView || 0)));
    if (liveOk && M.liveDirty) {
      if (L.flat) liveOk = false;
      else { const r = M.liveDirty; M.liveDirty = null; composeRegion(L, view, r); }
    }
    // 今の中身どおりの前の画面の絵（場面の画像の上に、位置・倍率を合わせて重ねる）
    const pic = !liveOk && M.scene ? currentPicture() : null;
    // 場面の画像が今の中身どおりなら、それを拡大しただけでも間に合う（場面の画像の細かさを初めて越えて拡大したときなど）
    // 配色や海面を変えて地形を描き直した後は、新しい絵ができるまで、前の地図の絵のままにしておく
    const sceneOk = !!(M.scene && (!M.sceneDirty || M.sceneStandIn) && M.scene.scale > 0);
    if (!liveOk && !pic && !sceneOk) { drawView(ctx, view, detail, false); return; }
    // 新しい絵は、こまに分けて描いてから入れ替える（地形の筆を選んでいる間は、取っておく層として描く。
    // 取っておく層の印には、地形の版を入れない：地形だけを描き直しても、層を作り直さない）
    const jd = terrainTool ? liveDetail(view) : detail;
    const jk = terrainTool ? liveKey(view) + '|' + (M.contentRev || 0) : key;
    const J = M.viewJob;
    if (!J || J.key !== jk || J.detail !== jd || J.live !== terrainTool) startViewJob(view, jk, jd, terrainTool);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (liveOk) { ctx.drawImage(L.comp, 0, 0); return; }
    const v0 = pic ? pic.view : null;
    if (v0 && Math.abs(v0.scale - view.scale) < 1e-9 && v0.tx === view.tx && v0.ty === view.ty && v0.w === view.w && v0.h === view.h) {
      // 同じ位置・倍率（細かい地形ができただけ）：前の画面の絵のまま
      ctx.drawImage(pic.canvas, 0, 0);
      return;
    }
    // 場面の画像を拡大して下に敷き、前の画面の絵（あれば）を、位置・倍率を合わせて重ねる（重ねた絵が覆う所には敷かない）
    const P = pic ? picPlace(view, pic) : null;
    drawSceneImage(ctx, view, P && P.hole);
    if (P) P.draw(ctx);
  }
  /**
   * 今の中身どおりの前の画面の絵 pic（{ canvas, view }）を、今の位置・倍率に合わせて重ねるときの置き方。
   * hole：pic が地図を覆う所（画面の画素の範囲。そこには下の場面の画像を写さなくてよい）。draw(ctx)：pic を重ねる。
   * 同じ倍率（地図を動かしているだけ）なら、画素の境目にそろえて等倍で写す（拡大・縮小しないので軽く、にじまない）。
   * 拡大・縮小して重ねるときは、縁のにじみの分、hole を1画素内側にする（下の絵を残す）
   */
  function picPlace(view, pic) {
    const S = view.scale;
    const v0 = pic.view;
    const k = S / v0.scale;
    const same = Math.abs(k - 1) < 1e-9;
    const ox = same ? Math.round(view.tx - v0.tx) : view.tx - v0.tx * k;
    const oy = same ? Math.round(view.ty - v0.ty) : view.ty - v0.ty * k;
    const w = v0.w * k;
    const h = v0.h * k;
    const e = same ? 0 : 1;
    // pic の中の地図の範囲は、今の地図の範囲と同じ所に来る（等倍で写すときは、画素にそろえた分だけずれる）
    const mx = same ? ox + v0.tx : view.tx;
    const my = same ? oy + v0.ty : view.ty;
    const x0 = Math.ceil(Math.max(mx, ox) + e);
    const y0 = Math.ceil(Math.max(my, oy) + e);
    const x1 = Math.floor(Math.min(mx + M.W * S, ox + w) - e);
    const y1 = Math.floor(Math.min(my + M.Hpx * S, oy + h) - e);
    return {
      hole: x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null,
      draw(ctx) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        if (same) ctx.drawImage(pic.canvas, ox, oy);
        else ctx.drawImage(pic.canvas, ox, oy, w, h);
      },
    };
  }
  /**
   * 紙の影と、場面の画像（今の倍率に合わせて。同じ倍率なら画素の境目にそろえて等倍で）。
   * hole（画面の画素の範囲 {x0, y0, x1, y1}）があれば、そこには場面の画像を写さない（上に別の絵を重ねる所）。
   * そのまわりの見えている所だけを、上下左右の帯に分けて写す
   */
  function drawSceneImage(ctx, view, hole) {
    const S = view.scale;
    paperUnder(ctx, view);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const c = M.scene.canvas;
    const same = Math.abs(M.scene.scale - S) < 1e-6;
    // ちょうどの細かさの画像は、拡大・縮小せずに画素の境目にそろえて写す（並べ直すだけなので軽く、にじまない）。
    // 画像の幅は画素の切り上げなので、地図の幅（M.W * S）に合わせて縮めると、細かい補間で毎こま重くなる
    const k = same ? 1 : S / M.scene.scale;
    const x = same ? Math.round(view.tx) : view.tx;
    const y = same ? Math.round(view.ty) : view.ty;
    if (!same) {
      ctx.imageSmoothingEnabled = true;
      // 指で使う端末では、つなぎの絵（はっきりした絵を描き終えるまで）は軽い伸ばし方で。大きく縮めるときだけは、線が欠けないように
      ctx.imageSmoothingQuality = M.navigating ? 'low' : M.coarse ? (k < 0.6 ? 'medium' : 'low') : 'high';
    }
    if (!hole) {
      if (same) ctx.drawImage(c, x, y);
      else ctx.drawImage(c, x, y, c.width * k, c.height * k);
      return;
    }
    // 画面に見えている、場面の画像の範囲
    const X0 = Math.max(0, Math.floor(x));
    const Y0 = Math.max(0, Math.floor(y));
    const X1 = Math.min(view.w, Math.ceil(x + c.width * k));
    const Y1 = Math.min(view.h, Math.ceil(y + c.height * k));
    const hx0 = Math.max(X0, Math.min(X1, hole.x0));
    const hx1 = Math.max(hx0, Math.min(X1, hole.x1));
    const hy0 = Math.max(Y0, Math.min(Y1, hole.y0));
    const hy1 = Math.max(hy0, Math.min(Y1, hole.y1));
    const band = (dx0, dy0, dx1, dy1) => {
      if (dx1 <= dx0 || dy1 <= dy0) return;
      // 画像の中の範囲（画像の外にはみ出さないように）
      const sx0 = Math.max(0, (dx0 - x) / k);
      const sy0 = Math.max(0, (dy0 - y) / k);
      const sx1 = Math.min(c.width, (dx1 - x) / k);
      const sy1 = Math.min(c.height, (dy1 - y) / k);
      if (sx1 <= sx0 || sy1 <= sy0) return;
      ctx.drawImage(c, sx0, sy0, sx1 - sx0, sy1 - sy0, x + sx0 * k, y + sy0 * k, (sx1 - sx0) * k, (sy1 - sy0) * k);
    };
    band(X0, Y0, X1, hy0); // 上
    band(X0, hy1, X1, Y1); // 下
    band(X0, hy0, hx0, hy1); // 左
    band(hx1, hy0, X1, hy1); // 右
  }
  /** live：地形の筆を選んでいる間は、画面の絵の代わりに「取っておく層」（buildLive と同じもの）をこまに分けて描く */
  function startViewJob(view, key, detail, live) {
    cancelViewJob();
    const J = { key, detail, live: !!live, rev: M.contentRev, tv: M.terrainView || 0, maskRev: M.maskRev, view: { scale: view.scale, tx: view.tx, ty: view.ty, w: view.w, h: view.h, editing: true }, it: null, canvas: null, raf: 0, boost: pathBoost };
    M.viewJob = J;
    J.raf = requestAnimationFrame(() => stepViewJob(J));
  }
  function cancelViewJob() {
    const J = M && M.viewJob;
    if (!J) return;
    if (J.raf) cancelAnimationFrame(J.raf);
    M.viewJob = null;
    freeSliceLayer('view');
    // 取っておく層は別の画像に描いているので、描きかけでやめても、今の層・でき上がりの絵はそのまま使える
    if (!J.live && J.canvas && !M.viewSpare) M.viewSpare = J.canvas;
  }
  function stepViewJob(J) {
    if (!M || !M.ctx || M.viewJob !== J) return;
    J.raf = 0;
    // くわしい地図の絵を先に（でき上がれば、この絵は要らない）。続けて動かしている間（指を離してすぐ）も、まだ描き始めない
    if (ZOOM.wanted() || (!M.drag && !J.it && handOn(260))) { J.raf = requestAnimationFrame(() => stepViewJob(J)); return; }
    // 中身・見る位置が変わったら、描きかけは捨てる（新しい位置で描き直すかは、次のこまで決める）。
    // 取っておく層（live）は地形の絵によらないので、地形を描き直しても続ける
    const lk = liveKey(curView()) + '|' + (M.contentRev || 0);
    const now = J.live ? lk : lk + '|' + (M.terrainView || 0);
    // 地形の一部を描き直している間は、地形を含む画面の絵は待つ（描き直すたびに作りかけを捨てない）
    if (M.tpart && !J.live) { J.raf = requestAnimationFrame(() => stepViewJob(J)); return; }
    if (J.key !== now || J.maskRev !== M.maskRev) { cancelViewJob(); draw(true); return; }
    // 筆で塗る・物を動かす・線をなぞる・範囲を囲む間は休む（操作のこまを先に）。押しただけの間は続ける
    // （手を離して線を足したときは、用意してあった層の上に重ねて描く）
    const d = M.drag;
    if (M.navigating || (d && d.kind !== 'pan' && (d.kind === 'stroke' || d.moved)) || M.job) { J.raf = requestAnimationFrame(() => stepViewJob(J)); return; }
    // この こまの持ち時間を、ほかの仕事が使い切っていたら、次のこまに回す
    const budget = sliceBudget(10);
    if (budget <= 0) { J.raf = requestAnimationFrame(() => stepViewJob(J)); return; }
    const t0 = performance.now();
    if (!J.it) {
      if (J.live) {
        // 取っておく層は、今の層とは別の画像に描いて、描き終えてから入れ替える（それまでは前の層・絵のまま使える）
        J.it = liveSteps(J.view, J);
      } else {
        const c = M.viewSpare || document.createElement('canvas');
        M.viewSpare = null;
        if (c.width !== J.view.w || c.height !== J.view.h) { c.width = J.view.w; c.height = J.view.h; }
        const g = c.getContext('2d');
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, c.width, c.height);
        J.canvas = c;
        J.it = renderSteps(g, J.view, { detail: J.detail, underCache: 'view', slice: 'view' });
      }
    }
    const saved = pathBoost;
    pathBoost = J.boost;
    let done = false;
    try {
      while (performance.now() - t0 < budget) {
        const r = J.it.next();
        if (r.done) { done = true; break; }
        flushCanvas(r.value);
      }
    } finally {
      J.boost = pathBoost;
      pathBoost = saved;
      sliceUsed(t0);
    }
    if (!done) { J.raf = requestAnimationFrame(() => stepViewJob(J)); return; }
    // 描き終えたら入れ替える
    M.viewJob = null;
    freeSliceLayer('view');
    if (J.live) {
      // 描き終えた層と今の層を入れ替え、紙と影・地形・層・紙の質感を重ねて、でき上がりの絵を作る（buildLive と同じ）
      const buf = M.liveBuf || (M.liveBuf = { mid: document.createElement('canvas'), top: document.createElement('canvas'), comp: document.createElement('canvas') });
      const sp = M.liveSpare;
      [buf.mid, sp.mid] = [sp.mid, buf.mid];
      [buf.top, sp.top] = [sp.top, buf.top];
      const c = buf.comp;
      if (c.width !== J.view.w || c.height !== J.view.h) { c.width = J.view.w; c.height = J.view.h; }
      const dirty = !!M.liveDirty;
      if (J.comp) J.comp.dirty = J.comp.dirty || dirty;
      M.live = { key: liveKey(J.view), view: viewBox(J.view), drag: null, rev: J.rev, tv: J.tv, t: performance.now(), stale: false, mid: buf.mid, top: buf.top, comp: c, detail: liveDetail(J.view) };
      M.liveDirty = null;
      // 新しい層には、離した後に上に重ねていた物（動かした物・まいた素材）も入っている
      M.livePending = null;
      // でき上がりの絵も、こまに分けて重ねてある（重ねている間に地形が変わったときだけ、重ね直す）
      if (J.comp && J.comp.tv === (M.terrainView || 0) && J.comp.dt === M.live.detail && !J.comp.dirty && !M.tpart) swapComp(M.live);
      else composeRegion(M.live, J.view, null);
      // 地形の筆以外（地形を仕上げている間に用意したとき）は、予備を手放す（スマホのメモリを使い続けない）。
      // 指で使う端末では、動かすたびに描き直すので、取っておく（場所を取り直すのも重い）
      if (!M.coarse && !TERRAIN_TOOLS.includes(PREF.tool)) freeLiveSpare();
      draw(true);
      return;
    }
    let V = M.vcache;
    if (!V) V = M.vcache = { canvas: null, key: '', detail: null };
    if (V.canvas && V.canvas.width === J.canvas.width && V.canvas.height === J.canvas.height) M.viewSpare = V.canvas;
    V.canvas = J.canvas;
    V.key = J.key;
    V.detail = J.detail;
    V.view = J.view;
    V.rev = J.rev;
    V.tv = J.tv;
    draw(true);
    if (TERRAIN_TOOLS.includes(PREF.tool)) scheduleLivePrep();
  }
  /**
   * 取っておく層（地形より上の絵 'mid' と、縮尺・凡例・題名・枠 'top'）を、こまに分けて描く。
   * 今使っている層とは別の2枚に描く（描き終えたら入れ替える）：途中で筆を使い始めても、今の層のまま止まらずに塗れる
   */
  function* liveSteps(view, J) {
    const sp = M.liveSpare || (M.liveSpare = { mid: document.createElement('canvas'), top: document.createElement('canvas') });
    for (const [k, o] of [['mid', { part: 'mid', underCache: 'view' }], ['top', { part: 'top' }]]) {
      const c = sp[k];
      // 大きな画像の場所を取り直すときは、それだけで1歩にする
      if (c.width !== view.w || c.height !== view.h) { c.width = view.w; c.height = view.h; yield c; }
      const g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      yield* renderSteps(g, view, Object.assign({ slice: 'view' }, o));
    }
    // 最後に、地形や紙の質感と重ねた「でき上がりの絵」も、予備の画像に
    J.comp = { tv: M.terrainView || 0, dt: liveDetail(view), dirty: !!M.liveDirty };
    const c = compSpare(view);
    yield c;
    yield* composeSteps({ mid: sp.mid, top: sp.top, detail: J.comp.dt }, view, c);
  }

  /** 地形の筆から持ち替えたら、層を描き直すための予備の2枚を手放す（画面と同じ大きさの画像なので、スマホのメモリを使い続けない） */
  function freeLiveSpare() {
    const sp = M.liveSpare;
    if (!sp) return;
    if (M.viewJob && M.viewJob.live) cancelViewJob();
    if (M.compSpare) { M.compSpare.width = 0; M.compSpare.height = 0; M.compSpare = null; M.recomp = null; }
    sp.mid.width = 0;
    sp.mid.height = 0;
    sp.top.width = 0;
    sp.top.height = 0;
    M.liveSpare = null;
  }

  /** 見えている範囲（少し広め）の地形を細かい解像度で描く。重いので少しずつ */
  function scheduleDetail(x0, y0, x1, y1, res) {
    if (M.low && ZOOM.detail(x0, y0, x1, y1, res)) return; // くわしい地図は、画面の裏で計算する
    if (!M.low && ZOOM.wanted()) return; // もうすぐ、くわしい地図に替わる（替わらなかったときは、もう一度描くので、そのとき呼ばれる）
    if (!M.low && ZOOM.fine(x0, y0, x1, y1, res)) return; // もとの地図でも、画面の裏で計算する（使えない所だけ、下で少しずつ描く）
    // カーソルが動くたびに呼ばれても、同じ範囲を描いている途中・待っている途中なら、やり直さない
    // （やり直すと、マウスを動かし続ける間いつまでも細かい地形ができない）
    const j = M.detailJob;
    if (j && !j.cancel && j.res >= res * 0.7 && j.x0 <= x0 && j.y0 <= y0 && j.x1 >= x1 && j.y1 >= y1) return;
    const req = [x0, y0, x1, y1, res * 10].map(Math.round).join(',');
    if (M.detailTimer && M.detailReq === req) return;
    M.detailReq = req;
    clearTimeout(M.detailTimer);
    M.detailTimer = setTimeout(() => {
      if (!M) return;
      M.detailTimer = 0;
      if (M.navigating) return;
      const r = ZOOM.room(M, x0, y0, x1, y1, res);
      if (!r || r.res < M.res * 1.15) return; // 基本の絵と、こまかさがほとんど変わらない
      const k = r.res;
      const rx = r.x0;
      const ry = r.y0;
      const pw = Math.ceil((r.x1 - rx) * k);
      const ph = Math.ceil((r.y1 - ry) * k);
      const job = { cancel: false, x0: rx, y0: ry, x1: r.x1, y1: r.y1, res: k };
      if (M.detailJob) M.detailJob.cancel = true;
      M.detailJob = job;
      const canvas = document.createElement('canvas');
      canvas.width = pw;
      canvas.height = ph;
      const g = canvas.getContext('2d');
      const img = g.createImageData(pw, ph);
      const gen = M.terrainGen;
      let y = 0;
      // 1回に描く行の数は、かかった時間に合わせて変える（遅い端末で、1回で1こまを長く止めない）
      let rows = Math.max(1, Math.min(12, Math.round(6000 / pw)));
      const step = () => {
        if (!M || job.cancel || gen !== M.terrainGen) return;
        // 地図を動かしている間・筆や素材を動かしている間は休む（その こまを先に描く）。くわしい地図を待っている間も
        if (M.navigating || M.drag || (!M.low && ZOOM.wanted())) { requestAnimationFrame(step); return; }
        // この こまの持ち時間を、ほかの仕事が使い切っていたら、次のこまに回す
        const budget = sliceBudget(8);
        if (budget <= 0) { requestAnimationFrame(step); return; }
        const t0 = performance.now();
        while (y < ph && performance.now() - t0 < budget) {
          const y2 = Math.min(ph, y + rows);
          const t1 = performance.now();
          E.renderTerrain(M.map, M.H, M.B, img, 0, y, pw, y2, k, null, rx, ry);
          rows = Math.max(1, Math.min(48, Math.round(((y2 - y) * 4) / Math.max(0.25, performance.now() - t1))));
          y = y2;
        }
        sliceUsed(t0);
        if (y < ph) { requestAnimationFrame(step); return; }
        g.putImageData(img, 0, 0);
        // 貼った地図の画像は、この細かい絵にも重ねる（重ねないと、拡大したとき画像が消える）
        if (M.photoImg && PHOTO.isOn(M.map) && !layerHidden('terrain')) {
          g.save();
          g.setTransform(k, 0, 0, k, -rx * k, -ry * k);
          PHOTO.paint(g, M.map, M.photoImg);
          g.restore();
        }
        M.detail = { canvas, x: rx, y: ry, w: pw / k, h: ph / k, res: k, ready: true };
        M.detailJob = null;
        draw(true);
      };
      requestAnimationFrame(step);
    }, 160);
  }
  /**
   * 筆で地形を変えた所だけ、細かい地形の画像に穴をあける（そこは基本の地形の画像が見える）。
   * 細かい地形を全部捨てると、描き始めに画面全体の絵を重ね直すことになり、重い。穴は、手を止めた後に描き直す
   */
  function punchDetail(wx0, wy0, wx1, wy1) {
    // 描いている途中の細かい地形は、変える前の高さで描いているので捨てる
    M.terrainGen = (M.terrainGen || 0) + 1;
    if (M.detailJob) M.detailJob.cancel = true;
    const dt = M.detail;
    if (!dt || !dt.ready) return;
    const k = dt.res;
    const x0 = Math.max(0, Math.floor((wx0 - dt.x) * k) - 1);
    const y0 = Math.max(0, Math.floor((wy0 - dt.y) * k) - 1);
    const x1 = Math.min(dt.canvas.width, Math.ceil((wx1 - dt.x) * k) + 1);
    const y1 = Math.min(dt.canvas.height, Math.ceil((wy1 - dt.y) * k) + 1);
    if (x1 <= x0 || y1 <= y0) return;
    if (!dt.canvas.getContext) { // 裏の作業場から届いた画像は、書き換えられないので、写してから
      const c = document.createElement('canvas');
      c.width = dt.canvas.width;
      c.height = dt.canvas.height;
      c.getContext('2d').drawImage(dt.canvas, 0, 0);
      dt.canvas = c;
    }
    dt.canvas.getContext('2d').clearRect(x0, y0, x1 - x0, y1 - y0);
    dt.holes = true;
  }
  /** 地形が変わったら、細かい地形を作り直す */
  function invalidateDetail() {
    M.terrainGen = (M.terrainGen || 0) + 1;
    M.detail = null;
    if (M.detailJob) M.detailJob.cancel = true;
  }

  function frame() {
    if (!M || !M.ctx) return;
    M.raf = 0;
    ZOOM.tick();
    if (!M.mustDraw && GLIDE.move()) return; // 見え方だけが変わった：描いてある絵をずらす
    M.mustDraw = false;
    paint();
    GLIDE.drawn();
  }
  /** 画面の絵を描く */
  function paint() {
    // 筆で変えた地形を、このこまの分だけまとめて描く（塗っている間は下書き）
    flushTerrain(M.drag && M.drag.kind === 'stroke' ? M.drag : null);
    const ctx = M.ctx;
    const S = M.dpr * M.zoom;
    const cap = sceneCap();
    const view = curView();
    // 画面を消すのは、下の描き方ごとに（地形の筆で塗っている間などは、消さずに変わった所だけを貼り直す）
    // 地形を少しずつ描いている間（地図を開いたとき・配色や海面を変えたとき）は、地名や素材などの層を作り直さない
    // （層を一度に描くと、そのたびに画面が止まる。web.dev「Optimize long tasks」）。前の地図の絵（場面の画像）が
    // あればそれを、なければ地形だけの絵を見せる。描き終えたら、場面の画像をこまに分けて作ってから入れ替える
    const d0 = M.drag;
    const editing0 = !!(d0 && (d0.kind === 'stroke' || (d0.moved && (d0.kind === 'move' || d0.kind === 'scale' || d0.kind === 'rotate'))));
    if (!editing0 && (M.job || !M.scene)) {
      clearScreen(ctx);
      if (M.scene) {
        drawSceneImage(ctx, view);
        if (M.sceneAdds && M.sceneAdds.size) renderMap(ctx, view, { part: 'objects', only: M.sceneAdds });
        M.consistent = true;
        M.shown = 'scene';
      } else {
        drawBare(ctx, view);
        M.shown = 'bare';
        if (!M.job && !M.sceneJob) startSceneJob(sceneCs(S));
      }
      ctx.setTransform(S, 0, 0, S, view.tx, view.ty);
      drawOverlay(ctx);
      return;
    }
    const spec = liveSpec(view);
    if (spec) {
      // 中身の一部だけが変わり続けている間：変わらない絵は取っておいたものを重ね、変わる物だけを描く。
      // 画面が前のこまのまま（取っておいた絵＋筆の輪だけ）なら、変わった所と筆の輪の所だけを貼り直す
      const patched = livePatch(ctx, view, spec);
      if (!patched) {
        clearScreen(ctx);
        composeLive(ctx, view, spec);
      }
      // 画面は場面の画像より先の絵になった（場面の画像に戻すときは、作り直してから）
      M.consistent = false;
      M.shown = 'live';
      scheduleSceneBuild();
      if (!patched) {
        ctx.setTransform(S, 0, 0, S, view.tx, view.ty);
        drawOverlay(ctx);
        rememberLiveScreen(view, spec);
      }
      return;
    }
    clearScreen(ctx);
    // 消しゴムなどで中身が変わり続けている間は、見えている所だけを直接描く（場面の画像は後で作る）
    const d = M.drag;
    // 散布の筆（素材を足すだけ）は、場面の画像に足した物を重ねて描く
    const adding = !!(d && d.kind === 'stroke' && PREF.tool === 'scatter' && addOnScene(view));
    const editingLive = !adding && !!(d && (d.kind === 'stroke' || (d.moved && (d.kind === 'move' || d.kind === 'scale' || d.kind === 'rotate'))));
    let stale = false;
    let overlay = null;
    if (!editingLive) {
      // 全体が場面の画像に収まる倍率なら、ちょうどの細かさで作り直して使う
      if (!M.navigating && S <= cap + 1e-6 && (M.sceneDirty || !M.scene || Math.abs(M.scene.scale - S) > 1e-6)) {
        // 倍率が変わっただけ・物を足しただけなら、前の場面の画像（＋足した物）を見せたまま、こまに分けて作り直す（止まらない）。
        // 地形の筆の後に地図を動かしたときなども、今の中身どおりの前の画面の絵があれば、それを重ねて間に合わせる
        // （止まった瞬間に、地図全体を一度に描き直さない）
        if (M.scene && !M.consistent) overlay = currentPicture();
        if (M.scene && (M.consistent || overlay || M.sceneStandIn)) {
          stale = true;
          const J = M.sceneJob;
          if (!d && (!J || Math.abs(J.cs - S) > 1e-6 || J.rev !== M.contentRev)) startSceneJob(S);
        } else {
          buildScene(S);
          // 地形の仕上げの途中に作ったときは、地形だけが少し古い（仕上げ終えたら作り直す）。それでも、ここではこれを見せる
          stale = true;
        }
      }
      // 拡大・移動を始めたときに中身が変わっていたら、1回だけ作り直して、操作の間はそれを使う（こまごとに全体を描かない）
      // （足しただけなら、前の場面の画像に足した物を重ねて間に合わせる。拡大して描いた直後なら、前の場面の画像に、
      //  見えていた所の新しい絵（画面の絵）を重ねて間に合わせる：動かし始めた瞬間に、地図全体を描き直して止まらない）
      else if (M.navigating && (!M.scene || (M.sceneDirty && !M.job && !M.consistent))) {
        overlay = M.scene ? currentPicture() : null;
        if (!overlay) buildScene(sceneCs(S));
      }
    }
    // 地形を少しずつ描いている途中の拡大・移動は、少し前の場面の画像で間に合わせる（止まったら描き直す）
    const useScene = M.scene && (stale || overlay || !M.sceneDirty || (M.navigating && (M.job || M.consistent) && !editingLive)) && (stale || M.navigating || M.scene.scale >= S - 1e-6);
    if (useScene) {
      // 前の画面の絵（今の中身どおり）を重ねるときは、その絵が覆う地図の所には場面の画像を描かない（見えるのは重ねた絵。
      // 場面の画像は、地図を動かして新しく見えた所だけを、帯に分けて写す。1こまで画面全体の大きな画像を2枚描かない）。
      // 重ねる絵は地図の所では不透明（紙・地形まで描いてある）。
      // 切り抜き（clip）は使わない（形で切り抜くと、写すたびに切り抜きの形を1画素ずつ確かめることになり、かえって重い）
      const P = overlay ? picPlace(view, overlay) : null;
      // 地図の下の影と、場面の画像（重ねた絵が覆う所を除く）
      drawSceneImage(ctx, view, P && P.hole);
      // 何を見せているか（物を足したとき、見せている絵に重ねて描けるかを決める）。前の画面の絵を重ねたときは、場面の画像だけではない
      M.shown = overlay ? 'overlay' : 'scene';
      // 場面の画像を作ってから足した物（作り直し終えるまで、上に重ねる）
      if (M.sceneDirty && M.sceneAdds && M.sceneAdds.size) renderMap(ctx, view, { part: 'objects', only: M.sceneAdds });
      if (P) P.draw(ctx);
    } else {
      // 地形の基本の画像より細かく拡大しているとき：見えている範囲の細かい地形を使う（なければ作る）
      let detail = null;
      if (S > M.res * 1.4 && !editingLive) {
        const vx0 = -view.tx / S;
        const vy0 = -view.ty / S;
        const vx1 = vx0 + view.w / S;
        const vy1 = vy0 + view.h / S;
        const dt = M.detail;
        if (dt && dt.ready && !dt.holes && dt.x <= vx0 && dt.y <= vy0 && dt.x + dt.w >= vx1 && dt.y + dt.h >= vy1 && dt.res >= Math.min(S, 3) * 0.7) detail = dt;
        else if (!M.navigating) scheduleDetail(vx0, vy0, vx1, vy1, Math.min(S, 3));
        if (!detail && dt && dt.ready) detail = dt; // 一部でも重なれば、その分は細かく見せる
      }
      if (!editingLive && S > cap + 1e-6) drawViewSoon(ctx, view, detail);
      else drawView(ctx, view, detail, editingLive);
      M.shown = 'view';
      if (M.sceneDirty) M.consistent = false;
      if (S > cap || editingLive) scheduleSceneBuild();
    }
    ctx.setTransform(S, 0, 0, S, view.tx, view.ty);
    drawOverlay(ctx);
  }

  let paperCanvas = null;
  let paperWarm = null;
  /**
   * 紙の質感：向きのない細かな粒と、いろいろな向きの短い繊維、ところどころの淡いしみ。
   * 作るのに少し時間がかかるので、行ごとに進められるようにしてある（地図を開いた直後は、こまに分けて作る）
   */
  function paperTexture() {
    if (paperCanvas) return paperCanvas;
    paperRows(paperJob(), Infinity);
    return paperCanvas;
  }
  function paperJob() {
    if (paperWarm) return paperWarm;
    const N = 384;
    const c = document.createElement('canvas');
    c.width = N;
    c.height = N;
    const ctx = c.getContext('2d');
    paperWarm = { c, ctx, img: ctx.createImageData(N, N), y: 0, N, running: false };
    return paperWarm;
  }
  /** 紙の質感を、until（performance.now() の時刻）まで行ごとに作る。でき上がったら true */
  function paperRows(J, until) {
    const N = J.N;
    const img = J.img;
    // 継ぎ目が見えないよう、端でつながるノイズ（周期 N）
    const tile = (x, y, f) => {
      const a = E.vnoise(x * f, y * f);
      const b = E.vnoise((x - N) * f, y * f);
      const c2 = E.vnoise(x * f, (y - N) * f);
      const d = E.vnoise((x - N) * f, (y - N) * f);
      const u = x / N;
      const v = y / N;
      return (a * (1 - u) + b * u) * (1 - v) + (c2 * (1 - u) + d * u) * v;
    };
    while (J.y < N && performance.now() < until) {
      const y = J.y;
      for (let x = 0; x < N; x++) {
        const n = tile(x, y, 0.035) * 0.55 + tile(x + 31, y + 17, 0.12) * 0.25 + E.hash2(x, y, 5) * 0.2;
        const v = 255 - Math.max(0, n - 0.38) * 70;
        const o = (y * N + x) * 4;
        img.data[o] = v;
        img.data[o + 1] = v - 3;
        img.data[o + 2] = v - 10;
        img.data[o + 3] = 255;
      }
      J.y++;
    }
    if (J.y < N) return false;
    const ctx = J.ctx;
    ctx.putImageData(img, 0, 0);
    // 繊維
    const rnd = AS.mulberry32(77);
    ctx.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const x = rnd() * N;
      const y = rnd() * N;
      const a = rnd() * Math.PI;
      const L = 3 + rnd() * 9;
      ctx.strokeStyle = `rgba(120,96,70,${0.05 + rnd() * 0.07})`;
      ctx.lineWidth = 0.6 + rnd() * 0.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + (rnd() - 0.5) * 2, y + Math.sin(a) * L * 0.5 + (rnd() - 0.5) * 2, x + Math.cos(a) * L, y + Math.sin(a) * L);
      ctx.stroke();
    }
    paperCanvas = J.c;
    paperWarm = null;
    return true;
  }
  /**
   * 紙の質感を、こまに分けて作っておく（ほかの こまに分けた仕事と、1こまの持ち時間を分け合う）。
   * できたら、地形だけの絵を質感つきで描き直す
   */
  function warmPaper() {
    if (paperCanvas) return;
    const J = paperJob();
    if (J.running) return;
    J.running = true;
    const step = () => {
      if (paperCanvas) return;
      const budget = sliceBudget(8);
      if (budget <= 0) { requestAnimationFrame(step); return; }
      const t0 = performance.now();
      const done = paperRows(J, t0 + budget);
      sliceUsed(t0);
      if (!done) { requestAnimationFrame(step); return; }
      if (M && M.bare) { M.bare.key = ''; draw(true); }
    };
    requestAnimationFrame(step);
  }

  /** 地図本体を描く（編集画面と書き出しで共通） */
  // ───── 時代の切り替え ─────
  const calMonths = () => (((P().rules || {}).calendar || {}).months || []).filter(Boolean);
  /** 地図の設定で選んだ時代（読めなければ null＝すべて表示） */
  function eraAt() {
    const e = M.map.style.era;
    return e && NS.WorldRules ? NS.WorldRules.parseWhen(e, calMonths()) : null;
  }
  /** その時代にあるか（いつから・いつまでが同じ暦で読めるときだけ判断する） */
  function aliveAt(o, at) {
    if (!at || !o || (!o.from && !o.until)) return true;
    const W = NS.WorldRules;
    const cmp = (a, b) => (a.m && b.m ? W.whenRank(a) - W.whenRank(b) : a.y - b.y);
    const f = o.from ? W.parseWhen(o.from, calMonths()) : null;
    const u = o.until ? W.parseWhen(o.until, calMonths()) : null;
    if (f && f.era === at.era && cmp(at, f) < 0) return false;
    if (u && u.era === at.era && cmp(at, u) > 0) return false;
    return true;
  }
  /**
   * 描く・選ぶときの地図（選んだ時代にないものを除く。中身は元の地図と同じもの）。
   * only / except：'stamp:id'・'label:id'・'path:id'・'area:id' の集まり（それだけ描く／それを除いて描く）
   */
  function viewMap(only, except) {
    const m = M.map;
    const at = eraAt();
    if (!at && !only && !except) return m;
    const on = only && kindIds(only);
    const ex = except && kindIds(except);
    const keep = (k) => (o) => aliveAt(o, at) && (!on || on[k].has(o.id)) && (!ex || !ex[k].has(o.id));
    return Object.assign(Object.create(m), { stamps: m.stamps.filter(keep('stamp')), areas: m.areas.filter(keep('area')), labels: m.labels.filter(keep('label')), lines: m.lines.filter(keep('path')) });
  }
  /** 'stamp:id' などの印の集まりを、種類ごとの id の集まりに分けておく（こまごとに文字列を作って比べない） */
  const kindIdCache = new WeakMap();
  function kindIds(set) {
    let r = kindIdCache.get(set);
    if (r && r.size === set.size) return r;
    r = { size: set.size, stamp: new Set(), label: new Set(), path: new Set(), area: new Set() };
    set.forEach((key) => { const i = key.indexOf(':'); const s = r[key.slice(0, i)]; if (s) s.add(key.slice(i + 1)); });
    kindIdCache.set(set, r);
    return r;
  }
  /** 地形の絵（拡大しているときは、見えている所だけ細かく描いた地形を重ねる） */
  function drawTerrainImage(ctx, base, dt) {
    if (layerHidden('terrain')) { ctx.fillStyle = '#f4efe2'; ctx.fillRect(0, 0, M.W, M.Hpx); return; }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (!coversAll(ctx, dt)) ctx.drawImage(base || M.base, 0, 0, M.W, M.Hpx);
    if (dt && dt.ready) ctx.drawImage(dt.canvas, dt.x, dt.y, dt.w, dt.h);
  }
  /** 細かい地形 dt が、ctx の画像に映る所をすっかり覆うか（覆うなら、下に粗い地形を敷かなくてよい） */
  function coversAll(ctx, dt) {
    if (!dt || !dt.ready || dt.holes) return false;
    const T = ctx.getTransform();
    if (T.b || T.c || !(T.a > 0) || !(T.d > 0)) return false;
    const e = 3 / dt.res;
    return -T.e / T.a > dt.x + e && -T.f / T.d > dt.y + e && (ctx.canvas.width - T.e) / T.a < dt.x + dt.w - e && (ctx.canvas.height - T.f) / T.d < dt.y + dt.h - e;
  }
  /** 編集画面の地図の下の、白い紙と影。くわしい地図を見せているときは、そのまわりに、もとの地図の絵を続ける */
  function paperUnder(g, view) {
    // 見えているのが地図の中だけなら、紙も影も、まわりの地図も、地形の絵に隠れて見えない（広い所の影は重いので、描かない）
    if (insideSheet({ x0: 0, y0: 0, x1: view.w, y1: view.h }, view)) return;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (M.low) ZOOM.backdrop(g, view);
    else {
      g.shadowColor = 'rgba(0,0,0,0.25)';
      g.shadowBlur = 18 * M.dpr;
      g.fillStyle = '#fff';
      g.fillRect(view.tx, view.ty, M.W * view.scale, M.Hpx * view.scale);
    }
    g.restore();
  }
  /**
   * 地図本体を描く。opts.part で一部だけ描ける（描き直しを減らすため。重ねると 'all' と同じ絵になる）：
   *   'all'＝全部（書き出し・場面の画像） / 'mid'＝地形より上で、紙の質感より下 / 'top'＝縮尺・凡例・題名・経緯線の度数・枠 /
   *   'objects'＝opts.only の素材・文字・道・領域だけ（動かしている物を、取っておいた絵に重ねるとき） /
   *   'under'＝下の層だけ（陸の領域の塗り・方位線・川・航路や国境・山や木。'mid' の最初に描く物）。
   * opts.underCache（'scene'＝場面の画像 / 'view'＝画面の大きさ）を渡すと、下の層は取っておいた画像を貼る。
   * opts.plain：文字も目盛りの線も描かない（くわしい地図の下に敷く、地形だけの絵。js/views/map-far.js）
   */
  function renderMap(ctx, view, opts) {
    const it = renderSteps(ctx, view, opts);
    while (!it.next().done) { /* 一度に全部描く */ }
  }
  /**
   * renderMap の中身。描く物の区切りごと（と素材200個ごと）に一息つく（yield）。
   * 場面の画像を作り直すときは、こまごとに少しずつ進めて、合間に入力や画面の描画を通す
   * （web.dev「Optimize long tasks」：長い仕事を分けて、メインスレッドを譲る）
   */
  function* renderSteps(ctx, view, opts) {
    opts = opts || {};
    const part = opts.part || 'all';
    const ALL = part === 'all';
    const OBJ = part === 'objects';
    const MID = ALL || part === 'mid';
    const TOP = ALL || part === 'top';
    const UNDER = part === 'under';
    // 物語の足どり・年表の出来事の印：場所を動かしている間は、取っておく絵（'mid'）に入れず、動かしている物と一緒に描く
    const TRIPS = (MID && !opts.noTrips) || (OBJ && !!opts.trips);
    const m = viewMap(opts.only, opts.except);
    const st = m.style;
    const pl = pal();
    const S = view.scale;
    const setWorld = () => ctx.setTransform(S, 0, 0, S, view.tx, view.ty);
    setWorld();
    // 見える範囲（素材は、ここから外れたものは描かない。小さな範囲だけ描き直すときは、大きな素材がはみ出してくる分も含めて広めに）
    const vp = opts.visPad || 60;
    const vis = { x0: -view.tx / S - vp, y0: -view.ty / S - vp, x1: (view.w - view.tx) / S + vp, y1: (view.h - view.ty) / S + vp };
    // こまに分けて描くとき（場面の画像の作り直し）は、画像全体にかかる重い仕事（地形の絵・陸の形での切り抜き・紙の質感）を
    // 横の帯に分けて、1歩が1こまに収まるようにする（約50万画素ずつ。web.dev「Optimize long tasks」）
    // opts.slice：こまに分けて描く仕事の名前（'scene'・'view'）。作業用の画像を仕事ごとに分ける
    const NB = opts.slice ? Math.max(1, Math.ceil((view.w * view.h) / (M.coarse ? 3e5 : 5e5))) : 1;
    const BANDS = bandsOf(view.h, NB);
    const banded = function* (fn) {
      if (BANDS.length === 1) { fn(); return; }
      for (const [y0, y1] of BANDS) { clipBand(ctx, view.w, y0, y1); fn(); ctx.restore(); yield ctx.canvas; }
    };
    // 紙と影（場面の画像では地形の絵に隠れ、影は画像の外になるので描かない。画面に出すときに描く）
    if (view.editing && ALL && !view.scene) paperUnder(ctx, view);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (ALL) { yield* banded(() => drawTerrainImage(ctx, opts.base, opts.detail)); yield ctx.canvas; }
    // 下の層：取っておいた画像があれば貼る（なければ、ここで描く）。到達圏を出しているときは、帯が間に入るので使わない
    const underImg = MID && opts.underCache && !M.reach ? yield* underImageSteps(view, opts.underCache, opts, m, !!opts.slice) : null;
    const drawU = UNDER || (MID && !underImg);
    if (underImg) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(underImg, 0, 0);
      ctx.restore();
      yield ctx.canvas;
    }
    if ((drawU || OBJ) && !layerHidden('areas')) {
      const landAreas = m.areas.filter((ar) => ar.land);
      if (landAreas.length) yield* drawLandAreas(ctx, landAreas, layerHidden('terrain') ? null : (opts.mask || M.mask), st.areaStyle || pl.areaStyle || 'fill', NB, opts.slice, !!view.editing);
      m.areas.forEach((ar) => { if (!ar.land) drawArea(ctx, ar); });
      yield ctx.canvas;
    }
    // 方位線（海図のように、方位記号から放射状にのびる細い線。海の上だけ）
    if (drawU && st.rhumb && !layerHidden('deco')) { yield* drawRhumb(ctx, pl, layerHidden('terrain') ? null : (opts.mask || M.mask), NB, opts.slice); yield ctx.canvas; }
    // 到達圏（ここから何日で行けるか）
    const reach = MID && M.reach ? updateReach() : null;
    if (reach) drawReach(ctx, pl, reach, 'bands');
    // 道の太さ：縮小して見ているときは、細くなりすぎないよう少し太く（書き出しは少しだけ）
    const cssScale = view.editing ? view.css || S / (M.dpr || 1) : 1; // view.css … 見せるときの大きさが、描く細かさとちがう絵（まわりの下絵）
    pathBoost = view.editing ? (cssScale < 1 ? Math.min(1.8, Math.pow(1 / cssScale, 0.6)) : 1) : 1.15;
    const order = ['river', 'stream', 'route', 'trail', 'road', 'highway', 'rail', 'wall', 'border'];
    const sorted = layerHidden('paths') || TOP && !MID ? [] : m.lines.slice().sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
    if (sorted.length && (drawU || OBJ)) {
      const rivers = sorted.filter((ln) => ln.kind === 'river' || ln.kind === 'stream');
      // 川は陸の上だけに描き、海や湖に入ったら水面に溶け込ませる
      if (rivers.length) yield* drawRivers(ctx, rivers, pl, layerHidden('terrain') ? null : (opts.mask || M.mask), NB, opts.slice);
      // 航路・国境・城壁は素材の下。道は山や森の上に描く（森や山の陰に隠れないように）
      sorted.forEach((ln) => { if (ln.kind !== 'river' && ln.kind !== 'stream' && !overLine(ln)) drawPath(ctx, ln, pl); });
      yield ctx.canvas;
    }
    // 素材は2回に分けて描く：山・木 → 道 → 町・建物など（道が町の絵の上を横切らないように）
    const isNatural = (s) => { const a = AS.BY_ID[s.a]; return !!(a && NATURAL_CATS[a.cat]); };
    const drawRoads = () => { sorted.forEach((ln) => { if (overLine(ln)) drawPath(ctx, ln, pl); }); if (!layerHidden('paths')) drawBridges(ctx, m.lines, pl); };
    // 素材の影（Inkarnate の「影」のように、建物・遺跡・船などの右下に落ちる、やわらかい影）
    const SHADOW_CATS = { '町・建物': 1, '和風': 1, '不思議・遺跡': 1, '紋章・旗': 1, '海': 1 };
    const shadowOn = st.stampShadow !== false && !view.thumb;
    if (TOP && !MID) { /* 縮尺・枠などだけ */ } else if (layerHidden('stamps')) { if (!UNDER) drawRoads(); }
    else for (let pass = 0; pass < 2; pass++) {
      // 山・木は下の層（取っておいた画像を貼ったときは描かない）。道と町などは、下の層だけ描くときは描かない
      if (pass === 0 && !(drawU || OBJ)) continue;
      if (pass === 1 && UNDER) continue;
      if (pass === 1) { drawRoads(); yield ctx.canvas; }
      const pk = palKey();
      let drawn = 0;
      for (const s of m.stamps) {
        if (isNatural(s) === (pass === 1)) continue;
        if (s.x < vis.x0 || s.x > vis.x1 || s.y < vis.y0 || s.y > vis.y1 + 40) continue;
        if (++drawn % 100 === 0) yield ctx.canvas;
        const sp = AS.sprite(s.a, s.v, pk, AS.lineScaleFor(s.s), s.tint);
        const k = S * s.s;
        const fx = s.f ? -1 : 1;
        const ad = AS.BY_ID[s.a];
        const sh = shadowOn && ad && SHADOW_CATS[ad.cat] && s.a !== 'wave';
        if (sh) {
          ctx.shadowColor = ad.cat === '海' ? 'rgba(8,24,30,0.4)' : 'rgba(26,18,10,0.48)';
          ctx.shadowBlur = Math.max(1, 2.6 * k);
          ctx.shadowOffsetX = 2.4 * k;
          ctx.shadowOffsetY = 1.5 * k;
        }
        if (s.r) {
          const a = s.r * Math.PI / 180;
          const c = Math.cos(a);
          const sn = Math.sin(a);
          ctx.setTransform(k * c * fx, k * sn * fx, -k * sn, k * c, view.tx + s.x * S, view.ty + s.y * S);
        } else {
          ctx.setTransform(k * fx, 0, 0, k, view.tx + s.x * S, view.ty + s.y * S);
        }
        ctx.drawImage(sp.canvas, sp.x0, sp.y0, sp.w, sp.h);
        if (sh) { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }
      }
      setWorld();
      yield ctx.canvas;
    }
    if (MID && st.grid && st.grid !== 'none' && !opts.plain && !layerHidden('deco')) drawGrid(ctx, st, pl);
    // 到達圏の区切りの線は、森や山の絵の上に（文字の下）
    if (reach) drawReach(ctx, pl, reach, 'lines');
    if (TRIPS && st.journey && !layerHidden('paths')) drawJourney(ctx, pl);
    yield ctx.canvas;
    const textRects = [];
    if ((MID || OBJ) && !opts.plain && !layerHidden('labels')) {
      const shown = new Set(); let words = 0; // 字は、縁取りと中身で2回描くので重い。少しずつ区切る
      for (const ar of m.areas) {
        const title = layerHidden('areas') ? '' : areaTitle(ar);
        if (!title) continue;
        if (ar.nameLabel != null && ar.nameLabel !== '') continue; // 国名は「文字」として置いてある
        if (ar.group) { if (shown.has(ar.group)) continue; shown.add(ar.group); }
        const c = centroid(ar.points);
        // すみかは、国名より小さく控えめに、範囲の下の縁の内側へ（真ん中の地名や絵と重ならないように）
        if (habitatOf(ar)) {
          const bottom = Math.max(...ar.points.map((q) => q[1]));
          drawText(ctx, title, c[0], Math.max(c[1], bottom - 12), { size: 12, weight: 600, color: hexA(ar.color, 0.95), spacing: 0.2, halo: pl.halo });
        }
        else drawText(ctx, title, c[0], c[1], { size: 16, weight: 700, color: hexA(ar.color, 0.95), spacing: 0.4, halo: pl.halo, font: 'shippori' });
        if (++words % 10 === 0) yield ctx.canvas;
      }
      if (!layerHidden('stamps')) {
        // 地名どうし・文字・町の絵と重ならない向きを選んでから描く。字の幅を測る・縁取りをして描くのは重いので、少しずつ
        const named = m.stamps.filter((s) => AS.BY_ID[s.a] && stampName(s)); let n = 0;
        if (st.declutter !== false) for (const s of named) { const f = stampLabelFont(s, AS.BY_ID[s.a]); measureLabel(ctx, stampName(s), f.size, f.weight, 'serif', 0); if (++n % 10 === 0) yield null; }
        const plan = st.declutter === false ? null : planStampLabels(ctx, layerHidden('areas'), m);
        yield null;
        for (const s of named) { const r = drawStampLabel(ctx, s, stampName(s), pl, plan && plan.get(s.id)); if (r) textRects.push(r); if (++n % 10 === 0) yield ctx.canvas; }
      }
      for (const lb of m.labels) {
        if (++words % 8 === 0) yield ctx.canvas;
        const sty = LABEL_STYLES[lb.style] || LABEL_STYLES.region;
        // 暗い海の配色では、海の名前は淡い色で（濃い縁取りは付けない）
        const seaPale = lb.style === 'sea' && pl.seaLabel;
        const color = lb.color || (seaPale ? pl.seaLabel : sty.color === 'water' ? pl.water : sty.color === 'glyph' ? pl.glyph : pl.ink);
        // 海の名前の縁取りは、紙の色の太い縁ではなく、海の色に合わせて細く（波線や経緯線だけを切り、縁取りそのものは目立たせない：
        // Esri「Polishing your halo」・Penn State GEOG486）。そのぶん字の色は、沖の海の色と3：1以上の差がつく濃さに。
        // 字の色だけでは差がつかない配色（地図帳の濃い海など）は、今までどおり紙の色の縁取りで読ませる。
        // 小さな海峡・湾の名前は、細い斜体が縁に埋もれないよう少し太く
        const ink = lb.style === 'sea' && !seaPale && !lb.color ? seaInk(pl) : null;
        const size0 = lb.size || sty.size;
        const box = drawText(ctx, lb.text, lb.x, lb.y, {
          size: size0, weight: lb.style === 'sea' && size0 <= 16 ? Math.max(sty.weight, 600) : sty.weight, color: ink ? ink.color : color, spacing: lb.spacing != null ? lb.spacing : sty.spacing,
          halo: lb.halo === false ? null : (seaPale ? pl.seaHalo : ink ? ink.halo : pl.halo), haloW: ink ? 0.15 : 0,
          rotation: lb.rotation || 0, vertical: lb.vertical, curve: lb.curve || 0, font: lb.font || sty.font,
          slant: st.waterSlant === false ? 0 : (sty.slant || 0),
        });
        if (view.editing) M.labelBoxes.set(lb.id, box);
        if (box && box.w) {
          // 回転・曲線の文字は、ゆとりをもった外接の四角で
          const a = Math.abs((lb.rotation || 0) * Math.PI / 180);
          const ex = (Math.abs(Math.cos(a)) * box.w + Math.abs(Math.sin(a)) * box.h) / 2 + (lb.curve ? box.h * 0.4 : 0);
          const ey = (Math.abs(Math.sin(a)) * box.w + Math.abs(Math.cos(a)) * box.h) / 2 + (lb.curve ? Math.abs(lb.curve) * 0.25 : 0);
          const [bx, by] = labelBoxCenter(lb, box);
          textRects.push({ x0: bx - ex, x1: bx + ex, y0: by - ey, y1: by + ey });
        }
      }
    }
    if (reach) drawReachLabels(ctx, pl, reach, textRects);
    yield ctx.canvas;
    // 出来事の印・日数の札は、地名を避けて置く（動かしている物だけ描くときは、取っておいた絵の地名も避ける）
    const avoid = OBJ ? (M.lastTextRects || []).concat(textRects) : textRects;
    if (TRIPS && st.history && !layerHidden('labels')) drawHistory(ctx, pl, avoid);
    if (TRIPS && st.journey && !layerHidden('paths')) drawJourneyBadges(ctx, pl, avoid);
    // 地名の場所は、縁の度数の置き場所を決めるのに使う（'top' だけ描くときのために取っておく）
    if (MID && view.editing && !opts.plain) M.lastTextRects = textRects;
    if (!layerHidden('deco')) {
      if (ALL) { yield* banded(() => drawFinish(ctx, st)); yield ctx.canvas; }
      if (TOP && !M.low) {
        const furniture = [];
        if (st.scale) furniture.push(drawScale(ctx, pl));
        if (st.legend) furniture.push(drawLegend(ctx, pl));
        if (st.title && st.title !== 'none' && m.name) furniture.push(drawTitle(ctx, m.name + (st.era && eraAt() && st.eraTitle !== false ? `（${st.era}）` : ''), st.title, pl));
        // 経緯線の度数は、題名・縮尺・凡例・方位記号・地名を避けて、地図の縁に
        const lines = geoLines(st);
        if (lines) drawGeoLabels(ctx, st, pl, lines, furniture.concat(MID ? textRects : (M.lastTextRects || []), compassRects()));
        drawFrame(ctx, st.frame || 'simple', pl);
      }
    }
  }

  /** 紙の質感と、周りの暗がり（地図全体に重ねる。描かれるのは見えている所だけ） */
  const paperPats = new WeakMap();
  function drawFinish(ctx, st, noTex) {
    if (st.texture && !noTex) {
      ctx.save();
      ctx.globalAlpha = st.palette === 'atlas' ? 0.2 : 0.35;
      ctx.globalCompositeOperation = 'multiply';
      // 模様は描く先ごとに1回だけ作る（こまごとに作り直さない）
      let pat = paperPats.get(ctx);
      if (!pat) {
        pat = ctx.createPattern(paperTexture(), 'repeat');
        // 紙の目は地図より細かく（拡大しても粗くならないよう、1単位に約1.7画素）
        if (pat && pat.setTransform && typeof DOMMatrix === 'function') pat.setTransform(new DOMMatrix().scale(0.6));
        if (pat) paperPats.set(ctx, pat);
      }
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, M.W, M.Hpx);
      ctx.restore();
    }
    const all = M.low || M; // くわしい地図でも、暗がりは、もとの地図のまわりに
    if (all.map.style.vignette) {
      const [cx, cy] = ZOOM.toSheet(all.W / 2, all.Hpx / 2);
      const f = M.low ? M.sheet.f : 1;
      const g = ctx.createRadialGradient(cx, cy, Math.min(all.W, all.Hpx) * 0.35 * f, cx, cy, Math.hypot(all.W, all.Hpx) * 0.55 * f);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, st.palette === 'night' ? 'rgba(0,0,0,0.5)' : 'rgba(70,45,20,0.32)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, M.W, M.Hpx);
    }
  }

  /**
   * 海の名前の字と縁取りの色（配色ごと）。沖の海（深い所の色）と字の明るさの差（WCAG のコントラスト比）が3：1以上になるよう、
   * 水の色を濃くした色を使い、縁取りは岸近くの海の色で細く。夜の地図のような暗い海では、明るい字に暗い海の色の縁取り。
   * どちらでも差がつかなければ null（紙の色の縁取りのまま）
   */
  const SEA_INK = new Map();
  function seaInk(pl) {
    if (SEA_INK.has(pl)) return SEA_INK.get(pl);
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const cr = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const mm = /^#([0-9a-f]{6})$/i.exec(pl.water || '');
    let out = null;
    if (mm && pl.deep && pl.shallow) {
      const n = parseInt(mm[1], 16);
      const w = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
      const rgb = (c) => `rgb(${c.map((v) => Math.round(v)).join(',')})`;
      if (cr(w, pl.deep) >= 3 && cr(w, pl.shallow) >= 3) {
        out = { color: pl.water, halo: `rgba(${(lum(w) > lum(pl.deep) ? pl.deep : pl.shallow).join(',')},0.82)` };
      } else if (lum(pl.deep) > lum(w)) {
        for (let f = 0.95; f >= 0.55; f -= 0.05) {
          const c = w.map((v) => v * f);
          if (cr(c, pl.deep) >= 3) { out = { color: rgb(c), halo: `rgba(${pl.shallow.join(',')},0.82)` }; break; }
        }
      }
    }
    SEA_INK.set(pl, out);
    return out;
  }

  function hexA(hex, a) {
    const mm = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!mm) return `rgba(120,120,120,${a})`;
    const n = parseInt(mm[1], 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  function centroid(pts) {
    let x = 0;
    let y = 0;
    pts.forEach((p) => { x += p[0]; y += p[1]; });
    return [x / pts.length, y / pts.length];
  }

  function sampleSpline(pts, closed, step) {
    const n = pts.length;
    if (n < 2) return pts.slice();
    const out = [];
    const get = (i) => (closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
    const segs = closed ? n : n - 1;
    for (let i = 0; i < segs; i++) {
      const p0 = get(i - 1);
      const p1 = get(i);
      const p2 = get(i + 1);
      const p3 = get(i + 2);
      const k = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
      for (let j = 0; j < k; j++) {
        const t = j / k;
        const t2 = t * t;
        const t3 = t2 * t;
        out.push([
          0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
        ]);
      }
    }
    if (!closed) out.push(pts[n - 1].slice());
    return out;
  }

  function wobble(pts, amount, seed) {
    if (!amount || pts.length < 3) return pts;
    const out = [];
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const q = pts[Math.min(pts.length - 1, i + 1)];
      const o = pts[Math.max(0, i - 1)];
      const dx = q[0] - o[0];
      const dy = q[1] - o[1];
      const L = Math.hypot(dx, dy) || 1;
      if (i > 0) s += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const n = (E.vnoise(s * 0.06 + seed, seed * 0.37) - 0.5) * amount * 9 + (E.vnoise(s * 0.25 + seed, 3.1) - 0.5) * amount * 2.4;
      const fade = Math.min(1, i / 4, (pts.length - 1 - i) / 4);
      out.push([p[0] - (dy / L) * n * fade, p[1] + (dx / L) * n * fade]);
    }
    return out;
  }

  function strokePoly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.stroke();
  }

  function seedOf(id) { return (AS.hashStr(String(id)) % 1000) / 10; }

  // ───── 橋：道が川を渡る所に、道の向きに沿った橋を架ける（描くときに求める） ─────
  const drawnPts = new Map();
  /** 地図の線を id で探す */
  function lineById(id) {
    const lines = M && M.map && M.map.lines;
    return lines ? lines.find((l) => l.id === id) || null : null;
  }
  /**
   * 線の端を、別の線（描く形）の上にぴったり乗せる。支流の終わりは本流の上、三角州の分流の始まりは本流の上。
   * 端が 10px より離れていれば（描き直された線など）そのまま。端の近く（8px）をなめらかに寄せる
   */
  function snapEnd(pts, onto, atStart) {
    if (pts.length < 2 || !onto || onto.length < 2) return pts;
    const e = atStart ? pts[0] : pts[pts.length - 1];
    let best = null;
    for (let i = 0; i + 1 < onto.length; i++) {
      const a = onto[i]; const b = onto[i + 1];
      const dx = b[0] - a[0]; const dy = b[1] - a[1];
      const L2 = dx * dx + dy * dy;
      const f = L2 > 0 ? Math.max(0, Math.min(1, ((e[0] - a[0]) * dx + (e[1] - a[1]) * dy) / L2)) : 0;
      const x = a[0] + dx * f; const y = a[1] + dy * f;
      const d = Math.hypot(x - e[0], y - e[1]);
      if (!best || d < best.d) best = { x, y, d };
    }
    if (!best || best.d > 10 || best.d < 0.01) return pts;
    const out = pts.slice();
    const mx = best.x - e[0]; const my = best.y - e[1];
    const n = pts.length;
    let acc = 0;
    for (let q = 0; q < n; q++) {
      const i = atStart ? q : n - 1 - q;
      if (q > 0) { const j = atStart ? i - 1 : i + 1; acc += Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]); }
      const w = 1 - acc / 8;
      if (w <= 0) break;
      const k = w * w * (3 - 2 * w);
      out[i] = [pts[i][0] + mx * k, pts[i][1] + my * k];
    }
    return out;
  }
  function lineKey(ln) {
    let sum = 0;
    ln.points.forEach((p0) => { sum += p0[0] * 1.3 + p0[1] * 0.7; });
    return ln.points.length + ':' + sum.toFixed(2) + ':' + (ln.wobble != null ? ln.wobble : '') + ':' + ln.kind;
  }
  /** 線の描く形（なめらかにして揺らした点列）。形が変わるまで覚えておく */
  function renderedPts(ln, depth) {
    const dp = depth || 0;
    let key = lineKey(ln);
    // 注ぐ先の川（into）・分かれる元の川（from）の形が変わったら、描き直す
    const into = ln.into && dp < 4 ? lineById(ln.into) : null;
    const from = ln.from && dp < 4 ? lineById(ln.from) : null;
    const intoPts = into && into.points.length > 1 ? renderedPts(into, dp + 1) : null;
    const fromPts = from && from.points.length > 1 ? renderedPts(from, dp + 1) : null;
    if (intoPts) key += '>' + drawnPts.get(into.id).key;
    if (fromPts) key += '<' + drawnPts.get(from.id).key;
    const c = drawnPts.get(ln.id);
    if (c && c.key === key) return c.pts;
    let pts = wobble(sampleSpline(ln.points, false, 3), ln.wobble != null ? ln.wobble : (PATH_KINDS[ln.kind] || {}).wobble || 0, seedOf(ln.id));
    if (intoPts) pts = snapEnd(pts, intoPts, false);
    if (fromPts) pts = snapEnd(pts, fromPts, true);
    drawnPts.set(ln.id, { key, pts });
    return pts;
  }
  /**
   * 川の太さの位置（0＝源・細い〜1＝河口・太い）を、線の長さに沿って求める。t0：始まりの太さ（湖から流れ出る川など）。
   * 自動でつくった川（jn を持つ）は、流域の広さに合わせて太くなり、支流が合わさる所で一段太くなる（E.riverProfile）
   */
  function riverTs(ln, pts) {
    const n = pts.length;
    const t0 = Math.max(0, Math.min(0.9, +ln.t0 || 0));
    const cum = new Float64Array(n);
    for (let i = 1; i < n; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const total = cum[n - 1] || 1;
    const out = new Float64Array(n);
    // 詳しい地図に切り出した川の切れ端は、元の川の区間 tr（0〜1）の太さで描く
    const tr = E.riverRange ? E.riverRange(ln.tr) : [0, 1];
    const span = tr[1] - tr[0];
    const fAt = (i) => tr[0] + span * (cum[i] / total);
    if (Array.isArray(ln.jn) && E.riverProfile) {
      // 太さが変わる区間はおよそ 14px（短い線では線の長さの 12% まで。元の川の長さに直して）
      const prof = E.riverProfile(ln.jn, t0, Math.min(0.12, 14 / total) * span);
      for (let i = 0; i < n; i++) out[i] = prof(fAt(i));
      return out;
    }
    for (let i = 0; i < n; i++) out[i] = t0 + (1 - t0) * fAt(i);
    return out;
  }
  function findBridges(lines) {
    const rivers = lines.filter((ln) => (ln.kind === 'river' || ln.kind === 'stream') && ln.points.length > 1);
    const roads = lines.filter((ln) => ROAD_KINDS.includes(ln.kind) && ln.points.length > 1);
    if (!rivers.length || !roads.length) return [];
    // 川の区間をマスに分けて探す
    const G = 24;
    const grid = new Map();
    rivers.forEach((rv) => {
      const pts = renderedPts(rv);
      const n = pts.length;
      const ts = riverTs(rv, pts);
      for (let i = 0; i < n - 1; i++) {
        const a = pts[i]; const b = pts[i + 1];
        const gx0 = Math.floor(Math.min(a[0], b[0]) / G); const gx1 = Math.floor(Math.max(a[0], b[0]) / G);
        const gy0 = Math.floor(Math.min(a[1], b[1]) / G); const gy1 = Math.floor(Math.max(a[1], b[1]) / G);
        for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
          const k = gx + ',' + gy;
          if (!grid.has(k)) grid.set(k, []);
          grid.get(k).push({ rv, i, n, a, b, t: (ts[i] + ts[i + 1]) / 2 });
        }
      }
    });
    const out = [];
    roads.forEach((rd) => {
      const pts = renderedPts(rd);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i]; const b = pts[i + 1];
        const gx0 = Math.floor(Math.min(a[0], b[0]) / G); const gx1 = Math.floor(Math.max(a[0], b[0]) / G);
        const gy0 = Math.floor(Math.min(a[1], b[1]) / G); const gy1 = Math.floor(Math.max(a[1], b[1]) / G);
        const seen = new Set();
        for (let gy = gy0; gy <= gy1; gy++) for (let gx = gx0; gx <= gx1; gx++) {
          (grid.get(gx + ',' + gy) || []).forEach((sg) => {
            const id = sg.rv.id + ':' + sg.i;
            if (seen.has(id)) return;
            seen.add(id);
            const r = segX(a, b, sg.a, sg.b);
            if (!r) return;
            const x = a[0] + (b[0] - a[0]) * r;
            const y = a[1] + (b[1] - a[1]) * r;
            if (out.some((q) => q.road === rd && Math.hypot(q.x - x, q.y - y) < 10)) return;
            const t = sg.t;
            const rw = sg.rv.kind === 'river' ? 0.7 + 2.5 * t : 0.5 + 0.9 * t;
            const dx = b[0] - a[0]; const dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1;
            const rdx = sg.b[0] - sg.a[0]; const rdy = sg.b[1] - sg.a[1]; const rl = Math.hypot(rdx, rdy) || 1;
            // 川と道のなす角が浅いほど、橋は長く
            const sin = Math.max(0.35, Math.abs((dx * rdy - dy * rdx) / (l * rl)));
            out.push({ road: rd, x, y, ux: dx / l, uy: dy / l, span: (rw * (sg.rv.w || 1) + 1.4) / sin });
          });
        }
      }
    });
    return out;
  }
  /** 2つの線分が交われば、1本目の上の位置（0〜1）を返す */
  function segX(a, b, c, d) {
    const r1x = b[0] - a[0]; const r1y = b[1] - a[1];
    const r2x = d[0] - c[0]; const r2y = d[1] - c[1];
    const den = r1x * r2y - r1y * r2x;
    if (Math.abs(den) < 1e-9) return null;
    const t = ((c[0] - a[0]) * r2y - (c[1] - a[1]) * r2x) / den;
    const u = ((c[0] - a[0]) * r1y - (c[1] - a[1]) * r1x) / den;
    return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
  }
  let bridgeCache = { key: '', list: [] };
  function drawBridges(ctx, lines, pl) {
    const key = linesSig(lines, (l) => ROAD_KINDS.includes(l.kind) || l.kind === 'river' || l.kind === 'stream');
    if (bridgeCache.key !== key) bridgeCache = { key, list: findBridges(lines) };
    if (!bridgeCache.list.length) return;
    const ink = inkOf(pl);
    const dark = pl === E.PALETTES.night;
    const deck = dark ? '#5b5044' : (pl.roadStyle === 'light' ? '#efe4c8' : '#e9dcc0');
    ctx.save();
    ctx.lineCap = 'round';
    bridgeCache.list.forEach((b) => {
      const rw = (b.road.w || 1) * pathBoost;
      const half = ({ highway: 2.5, road: 1.9, trail: 1.5, rail: 1.8 }[b.road.kind] || 1.9) * rw;
      const len = b.span / 2 + 1.6 * rw;
      const ux = b.ux; const uy = b.uy; const nx = -uy; const ny = ux;
      const P = (s, t) => [b.x + ux * s + nx * t, b.y + uy * s + ny * t];
      const corners = [P(-len, -half), P(len, -half), P(len, half), P(-len, half)];
      // 影
      ctx.fillStyle = 'rgba(20,14,8,0.25)';
      ctx.beginPath();
      corners.forEach(([x, y], i) => (i ? ctx.lineTo(x + 0.5, y + 0.7) : ctx.moveTo(x + 0.5, y + 0.7)));
      ctx.closePath();
      ctx.fill();
      // 床
      ctx.fillStyle = deck;
      ctx.beginPath();
      corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.fill();
      // 板目
      ctx.strokeStyle = hexA(ink, 0.3);
      ctx.lineWidth = 0.3;
      for (let s = -len + 1.2; s < len - 0.6; s += 1.3) { const a = P(s, -half); const c = P(s, half); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }
      // 欄干（両わきの線）と、端の柱
      ctx.strokeStyle = ink;
      ctx.lineWidth = 0.75;
      [[-half, -half], [half, half]].forEach(([t0]) => { const a = P(-len - 0.6, t0); const c = P(len + 0.6, t0); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); });
      ctx.fillStyle = ink;
      [[-len - 0.6, -half], [len + 0.6, -half], [-len - 0.6, half], [len + 0.6, half]].forEach(([s0, t0]) => { const q = P(s0, t0); ctx.beginPath(); ctx.arc(q[0], q[1], 0.6, 0, Math.PI * 2); ctx.fill(); });
    });
    ctx.restore();
  }
  function inkOf(pl) { return pl.ink === '#f2ead8' ? '#1a1a1a' : pl.ink; }

  /**
   * 川・陸の領域・方位線を、陸地マスクで切り抜くための作業用の画像（3つとも順に使うだけなので、1枚を共用して
   * 端末のメモリを節約する。描く先と同じ大きさにそろえる）
   */
  let maskLayer = null;
  const sliceLayers = {};
  function maskLayerFor(cw, ch, slice) {
    // 帯に分けてこまをまたいで描くとき（場面の画像・画面の絵の作り直し）は、仕事ごとに専用の1枚を使う：
    // 途中で、ほかの描画に作業用の画像を消されないように（slice：'scene'・'view' など、仕事の名前）。
    // その画像は帯1本の高さだけ（地図全体の大きさの画像を取らない：場所を取る時間とメモリを減らす）
    if (slice) {
      let c = sliceLayers[slice];
      if (!c) c = sliceLayers[slice] = document.createElement('canvas');
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
      return c;
    }
    if (!maskLayer) maskLayer = document.createElement('canvas');
    if (maskLayer.width !== cw || maskLayer.height !== ch) { maskLayer.width = cw; maskLayer.height = ch; }
    return maskLayer;
  }
  /** 帯に分けて描く仕事が終わったら、その仕事の作業用の画像を手放す（大きな画像なので、スマホのメモリを使い続けない） */
  function freeSliceLayer(slice) {
    const c = sliceLayers[slice];
    if (!c) return;
    c.width = 0;
    c.height = 0;
    delete sliceLayers[slice];
  }
  /** 高さ ch の画像を nb 本の横の帯に分けた [y0, y1] の並び（こまに分けて描くとき、画像全体の重ね合わせを少しずつ進める） */
  function bandsOf(ch, nb) {
    const out = [];
    const bh = Math.max(1, Math.ceil(ch / Math.max(1, nb)));
    for (let y = 0; y < ch; y += bh) out.push([y, Math.min(ch, y + bh)]);
    return out;
  }
  /**
   * 点の並びの上下の範囲（画面の画素。座標の変換 T、まわりに pad（地図の単位）の余白）。
   * 帯に分けて描くとき、その帯にかからない物を描かずに済ませる（回転のある変換では、全部を描く）
   */
  function ySpanOf(pts, T, pad) {
    if (T.b || T.c || !pts || !pts.length) return [-Infinity, Infinity];
    let a = Infinity;
    let b = -Infinity;
    for (const q of pts) { if (q[1] < a) a = q[1]; if (q[1] > b) b = q[1]; }
    const k = Math.abs(T.d) || 1;
    return [Math.min(T.d * a, T.d * b) + T.f - pad * k, Math.max(T.d * a, T.d * b) + T.f + pad * k];
  }
  /** 点の並びが、画像（幅 cw・高さ ch）の上にかかるか（変換 T、余白 pad。回転のある変換では、かかるとみなす） */
  function onCanvas(pts, T, pad, cw, ch) {
    if (T.b || T.c || !pts || !pts.length) return true;
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const q of pts) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
    const kx = Math.abs(T.a) || 1;
    const ky = Math.abs(T.d) || 1;
    const X0 = Math.min(T.a * x0, T.a * x1) + T.e - pad * kx;
    const X1 = Math.max(T.a * x0, T.a * x1) + T.e + pad * kx;
    const Y0 = Math.min(T.d * y0, T.d * y1) + T.f - pad * ky;
    const Y1 = Math.max(T.d * y0, T.d * y1) + T.f + pad * ky;
    return X1 >= 0 && Y1 >= 0 && X0 <= cw && Y0 <= ch;
  }
  /** 帯（画素の行 y0 から）用の作業用の画像に描くための変換：T を y0 だけ上へずらす（作業用の画像は帯の高さだけ） */
  function bandShift(o, T, y0) { o.setTransform(T.a, T.b, T.c, T.d, T.e, T.f - y0); }
  /**
   * いくつかの点の並び（items の pts）が画像の上でかかる範囲 [x0, y0, x1, y1]（画素の整数。まわりに pad（地図の単位）と
   * にじみの 2 画素を足し、0〜cw・0〜ch に収める）。陸地マスクで切り抜く作業を、この範囲だけで済ませる
   * （1本の川・1つの領域だけを描き足すとき、画面全体の画像を消す・切り抜く・重ねることをしない）。回転のある変換では画像全体
   */
  function boxOfPts(items, ptsOf, padOf, T, cw, ch) {
    if (T.b || T.c) return [0, 0, cw, ch];
    const kx = Math.abs(T.a) || 1;
    const ky = Math.abs(T.d) || 1;
    let X0 = Infinity; let Y0 = Infinity; let X1 = -Infinity; let Y1 = -Infinity;
    for (const it of items) {
      const pts = ptsOf(it);
      if (!pts || !pts.length) continue;
      let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
      for (const q of pts) { if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
      const pad = padOf(it);
      X0 = Math.min(X0, Math.min(T.a * x0, T.a * x1) + T.e - pad * kx);
      X1 = Math.max(X1, Math.max(T.a * x0, T.a * x1) + T.e + pad * kx);
      Y0 = Math.min(Y0, Math.min(T.d * y0, T.d * y1) + T.f - pad * ky);
      Y1 = Math.max(Y1, Math.max(T.d * y0, T.d * y1) + T.f + pad * ky);
    }
    if (!(X1 > X0)) return [0, 0, 0, 0];
    return [Math.max(0, Math.floor(X0) - 2), Math.max(0, Math.floor(Y0) - 2), Math.min(cw, Math.ceil(X1) + 2), Math.min(ch, Math.ceil(Y1) + 2)];
  }
  /**
   * 作業用の画像 o（帯の画素の行 y0〜y1 の分）に paint で描いて、陸地マスクで切り抜き、ctx の同じ所に重ねる。
   * 範囲 box（画素。boxOfPts）の外は何もしない（切り抜き（destination-in）は画像全体にかかる重ね方なので、四角で範囲を絞る）。
   * slow：こまに分けて描くとき。作業用の画像に描き終えた所で、一区切りする
   */
  function* maskedBand(ctx, o, layer, T, mask, box, y0, y1, paint, slow) {
    const lx = box[0];
    const lw = box[2] - box[0];
    const ry0 = Math.max(y0, box[1]);
    const lh = Math.min(y1, box[3]) - ry0;
    if (lw <= 0 || lh <= 0) return;
    const ly = ry0 - y0;
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = 'source-over';
    o.clearRect(lx, ly, lw, lh);
    o.save();
    o.beginPath();
    o.rect(lx, ly, lw, lh);
    o.clip();
    bandShift(o, T, y0);
    paint(o);
    o.globalCompositeOperation = 'destination-in';
    o.imageSmoothingEnabled = true;
    o.drawImage(mask, 0, 0, M.W, M.Hpx);
    o.restore();
    o.setTransform(1, 0, 0, 1, 0, 0);
    if (slow) yield layer;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, lx, ly, lw, lh, lx, ry0, lw, lh);
    ctx.restore();
  }
  /** 描く範囲を、画素の行 y0〜y1 の帯に絞る（save してから切り抜く。座標の変換はそのまま。restore で戻す） */
  function clipBand(c, w, y0, y1) {
    const T = c.getTransform();
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.beginPath();
    c.rect(0, y0, w, y1 - y0);
    c.clip();
    c.setTransform(T);
  }
  let pathBoost = 1;
  /** 縁の色の帯（look が 'edge' のとき）：太さと、重ねる数・1回分の濃さ */
  const EDGE = { steps: 7, width: (cell) => Math.max(6, cell * 3.2), alpha: (op) => Math.min(0.15, op * 0.27), fill: 0.22 };
  function edgeBands(c, ar, path, i0, i1) {
    const op = ar.opacity != null ? ar.opacity : 0.22;
    c.lineJoin = 'round';
    c.strokeStyle = hexA(ar.color, EDGE.alpha(op));
    for (let i = i0; i < i1; i++) { c.lineWidth = EDGE.width(M.map.cell) * 2 * (1 - i / EDGE.steps); c.stroke(path); }
  }
  /** 領域の輪を、何度も使える道筋（Path2D）に。gap（地図の単位）より近い点は省く（粗い画像に描くとき） */
  function ringPath(rings, gap) {
    const p = new Path2D();
    traceRings(p, !gap ? rings : rings.map((r) => {
      const out = [r[0]]; let [x, y] = r[0];
      for (let i = 1; i < r.length; i++) if (Math.abs(r[i][0] - x) + Math.abs(r[i][1] - y) >= gap) { out.push(r[i]); [x, y] = r[i]; }
      return out.length > 2 ? out : r;
    }));
    return p;
  }
  /**
   * 国などの、縁のやわらかい色の帯（外から内へうすれていく）だけを、粗い画像に描いておいたもの。ぼんやりした絵なので、
   * 伸ばして貼っても見た目は変わらない。場面の画像を作り直すたびに、海岸線の長い国の太い線を何本も引くのが、いちばん
   * 重かったので、領域か陸の形が変わったときだけ描き直す（拡大・縮小では描き直さない）
   */
  const SOFT = 0.75; // 地図の1単位を、何画素で描くか
  function* softEdges(areas, mask) {
    // いまの中身の版と、描く領域の顔ぶれが同じなら、指紋を取り直すまでもない（指紋は、すべての点を読むので軽くない）
    const list = areas.filter((ar) => ar.points.length > 2 && !habitatOf(ar)); const was = M.soft;
    const now = [M.contentRev || 0, M.maskRev || 0, M.W, M.Hpx].join() + ':' + list.map((ar) => ar.id).join();
    if (was && was.now === now) return was.canvas;
    let a = 0x811c9dc5 | 0; const add = (t) => { for (let i = 0; i < t.length; i++) a = Math.imul(a ^ t.charCodeAt(i), 16777619); };
    list.forEach((ar) => add(JSON.stringify([ar.id, ar.color, ar.opacity, ar.points, ar.holes || 0]))); add([list.length, M.maskRev || 0, M.map.cell, M.W, M.Hpx].join());
    const key = (a >>> 0).toString(36) + ':' + list.length;
    if (was && was.key === key) { was.now = now; return was.canvas; }
    yield null;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.ceil(M.W * SOFT));
    c.height = Math.max(1, Math.ceil(M.Hpx * SOFT));
    const g = c.getContext('2d');
    g.setTransform(SOFT, 0, 0, SOFT, 0, 0);
    for (const ar of list) {
      const path = ringPath(A.ringsOf(ar), 1 / SOFT);
      g.save();
      g.fillStyle = hexA(ar.color, (ar.opacity != null ? ar.opacity : 0.22) * EDGE.fill);
      g.fill(path);
      g.clip(path);
      for (let i = 0; i < EDGE.steps; i++) { edgeBands(g, ar, path, i, i + 1); yield c; }
      g.restore();
    }
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(mask, 0, 0, M.W, M.Hpx);
    yield c;
    M.soft = { key, now, canvas: c };
    return c;
  }
  /** 陸だけを塗る領域（国など）：塗りと、内側の縁取りを、陸の形で切り抜いて描く */
  function* drawLandAreas(ctx, areas, mask, look, nb, slice, fast) {
    // なめらかにした輪郭は1回だけ求める（帯に分けて描くときも使い回す）
    const shapes = [];
    // 画像にかからない領域は描かない（拡大しているとき・一部だけ描き直すとき）
    const T0 = ctx.getTransform();
    const cw0 = ctx.canvas.width;
    const ch0 = ctx.canvas.height;
    areas.forEach((ar) => {
      if (ar.points.length < 3) return;
      const rings = A.ringsOf(ar);
      const pts = rings[0];
      if (onCanvas(pts, T0, M.map.cell + 4, cw0, ch0)) shapes.push({ ar, pts, rings, path: ringPath(rings) });
    });
    if (!shapes.length) return;
    // 画面に出す絵では、縁のやわらかい帯を、描いておいた粗い画像から貼る（はっきりした細い線は、ここで引く）。保存する画像では、すべて描く
    const soft = fast && mask && look === 'edge' && !T0.b && !T0.c && T0.a <= 3.6 ? shapes.filter(({ ar }) => !habitatOf(ar)) : [];
    const under = soft.length ? yield* softEdges(areas, mask) : null;
    const paint = (c, y0, y1) => {
      shapes.forEach(({ ar, rings, path, span }) => {
        // 帯に分けて描くとき：この帯にかからない領域は描かない
        if (span && (span[1] < y0 || span[0] > y1)) return;
        c.save();
        const op = ar.opacity != null ? ar.opacity : 0.22;
        if (habitatOf(ar)) { c.beginPath(); traceRings(c, rings); hatchArea(c, ar, rings); c.restore(); return; }
        if (look === 'edge') {
          // 境の内側だけを、外から内へうすれていく色の帯で示す（中はほとんど塗らず、地形の絵を活かす）。
          // 帯は控えめに（地形の絵が主役。参考の手描き地図では国の色は淡いにじみ程度）
          if (!under) { c.fillStyle = hexA(ar.color, op * EDGE.fill); c.fill(path); }
          c.clip(path);
          if (!under) edgeBands(c, ar, path, 0, EDGE.steps);
          c.lineJoin = 'round';
          c.strokeStyle = hexA(ar.color, Math.min(0.62, op * 1.7));
          c.lineWidth = Math.max(1.2, M.map.cell * 0.42);
          c.stroke(path);
          c.restore();
          return;
        }
        c.fillStyle = hexA(ar.color, op);
        c.fill(path);
        // 国の形がわかるよう、境の内側をはっきりした色の帯で縁取る（地図帳の国の塗り分けのように）
        c.clip(path);
        c.lineJoin = 'round';
        const bw = Math.max(4, M.map.cell * 2.2);
        c.strokeStyle = hexA(ar.color, Math.min(0.6, op * 1.5));
        c.lineWidth = bw * 2;
        c.stroke(path);
        c.strokeStyle = hexA(ar.color, Math.min(0.9, op * 2.4));
        c.lineWidth = bw * 0.7;
        c.stroke(path);
        c.restore();
      });
    };
    if (!mask) { paint(ctx, -Infinity, Infinity); return; }
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    // こまに分けて描くとき（nb＞1）は、横の帯ごとに塗り・切り抜き・重ね合わせをして、帯ごとに区切る
    // （作業用の画像は帯の高さだけ。帯ごとに、その帯にかかる領域だけを描く）
    const B = bandsOf(ch, nb || 1);
    const banded = B.length > 1;
    const T = ctx.getTransform();
    if (banded) { const pad = M.map.cell + 4; shapes.forEach((sh) => { sh.span = ySpanOf(sh.pts, T, pad); }); }
    const areaLayer = maskLayerFor(cw, banded ? B[0][1] - B[0][0] : ch, banded ? slice : null);
    const o = areaLayer.getContext('2d');
    const pad = M.map.cell + 4;
    for (const [y0, y1] of B) {
      if (under) {
        clipBand(ctx, cw, y0, y1);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'medium';
        ctx.drawImage(under, 0, 0, under.width / SOFT, under.height / SOFT);
        ctx.restore();
        if (banded) yield ctx.canvas;
      }
      // この帯にかかる領域が覆う所だけを描いて切り抜く
      const here = banded ? shapes.filter((sh) => !(sh.span[1] < y0 || sh.span[0] > y1)) : shapes;
      if (here.length) yield* maskedBand(ctx, o, areaLayer, T, mask, boxOfPts(here, (sh) => sh.pts, () => pad, T, cw, ch), y0, y1, (c) => paint(c, y0, y1), banded);
      if (banded) yield ctx.canvas;
    }
  }
  /** 川をまとめて別の層に描き、陸地マスクで切り抜いてから重ねる */
  function* drawRivers(ctx, rivers, pl, mask, nb, slice) {
    // 合流点で支流の縁取りが本流の水面にかからないよう、すべての川の縁取りを先に、水面を後に描く
    const both = (c, list) => { list.forEach((ln) => drawPath(c, ln, pl, 'edge')); list.forEach((ln) => drawPath(c, ln, pl, 'fill')); };
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    // 画像にかからない川は描かない（拡大しているとき・一部だけ描き直すとき）
    const T0 = ctx.getTransform();
    rivers = rivers.filter((ln) => onCanvas(ln.points, T0, 24 + 4 * (ln.w || 1), cw, ch));
    if (!rivers.length) return;
    if (!mask) { both(ctx, rivers); return; }
    // こまに分けて描くとき：帯ごとに、その帯にかかる川だけを、帯の高さの作業用の画像に描いて、切り抜いて重ねる
    const B = bandsOf(ch, nb || 1);
    const banded = B.length > 1;
    const T = ctx.getTransform();
    const spans = banded ? rivers.map((ln) => ySpanOf(ln.points, T, 24 + 4 * (ln.w || 1))) : null;
    const riverLayer = maskLayerFor(cw, banded ? B[0][1] - B[0][0] : ch, banded ? slice : null);
    const o = riverLayer.getContext('2d');
    for (const [y0, y1] of B) {
      const list = banded ? rivers.filter((ln, i) => spans[i][1] >= y0 && spans[i][0] <= y1) : rivers;
      // この帯にかかる川が覆う所だけを描いて切り抜く
      if (list.length) yield* maskedBand(ctx, o, riverLayer, T, mask, boxOfPts(list, (ln) => ln.points, (ln) => 24 + 4 * (ln.w || 1), T, cw, ch), y0, y1, (c) => both(c, list), banded);
      if (banded) yield ctx.canvas;
    }
    o.setTransform(1, 0, 0, 1, 0, 0);
  }

  /**
   * 方位線：方位記号（なければ地図の中心）から32方位に細い線をのばし、地図の中心には大きな円を描く。
   * 主な8方位は濃く、その間は淡く。陸の上は消して、海の上だけに見せる
   */
  function* drawRhumb(ctx, pl, mask, nb, slice) {
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    // こまに分けて描くとき：帯の高さの作業用の画像に、帯ごとに線を描いて（線は少ないので軽い）、切り抜いて重ねる
    const B = bandsOf(ch, nb || 1);
    const banded = B.length > 1;
    const T = ctx.getTransform();
    const rhumbLayer = maskLayerFor(cw, banded ? B[0][1] - B[0][0] : ch, banded ? slice : null);
    const o = rhumbLayer.getContext('2d');
    for (const [y0, y1] of B) {
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.globalCompositeOperation = 'source-over';
      o.clearRect(0, 0, cw, y1 - y0);
      bandShift(o, T, y0);
      paintRhumb(o, pl);
      if (mask) {
        o.globalCompositeOperation = 'destination-out';
        o.drawImage(mask, 0, 0, M.W, M.Hpx);
        o.globalCompositeOperation = 'source-over';
      }
      o.setTransform(1, 0, 0, 1, 0, 0);
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(rhumbLayer, 0, 0, cw, y1 - y0, 0, y0, cw, y1 - y0);
      ctx.restore();
      if (banded) yield ctx.canvas;
    }
    o.setTransform(1, 0, 0, 1, 0, 0);
  }
  /** 方位線の線と円（今の変換のまま、地図の座標で描く） */
  function paintRhumb(o, pl) {
    // 線は地図の枠の中だけに（枠の外の余白へはみ出さない）
    o.save();
    o.beginPath();
    o.rect(0, 0, M.W, M.Hpx);
    o.clip();
    const comp = M.map.stamps.find((q) => q.a === 'compass' || q.a === 'compass-simple');
    const cx = comp ? comp.x : M.W / 2;
    const cy = comp ? comp.y : M.Hpx / 2;
    const L = Math.hypot(M.W, M.Hpx) * 1.1;
    const col = pl.ripple || [120, 140, 150];
    const rgba = (a) => `rgba(${col[0]},${col[1]},${col[2]},${a})`;
    const ink = pl.roadStyle === 'light' || pl === E.PALETTES.night ? null : inkOf(pl);
    o.lineCap = 'butt';
    for (let k = 0; k < 32; k++) {
      const a = (k / 32) * Math.PI * 2;
      const major = k % 4 === 0;
      const half = k % 2 === 0;
      o.strokeStyle = ink ? (major ? hexA(ink, 0.3) : half ? hexA(ink, 0.2) : hexA(ink, 0.13)) : rgba(major ? 0.75 : half ? 0.5 : 0.32);
      o.lineWidth = major ? 0.8 : half ? 0.6 : 0.45;
      o.setLineDash(major || half ? [] : [6, 4]);
      o.beginPath();
      o.moveTo(cx, cy);
      o.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L);
      o.stroke();
    }
    o.setLineDash([]);
    // 地図の中心の大きな円と目盛り
    const R = Math.min(M.W, M.Hpx) * 0.42;
    const mx = M.W / 2;
    const my = M.Hpx / 2;
    o.strokeStyle = ink ? hexA(ink, 0.22) : rgba(0.55);
    o.lineWidth = 0.7;
    o.beginPath();
    o.arc(mx, my, R, 0, Math.PI * 2);
    o.stroke();
    o.lineWidth = 0.45;
    o.beginPath();
    o.arc(mx, my, R - 4, 0, Math.PI * 2);
    o.stroke();
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * Math.PI * 2;
      const r0 = R - (k % 6 === 0 ? 4 : 2);
      o.beginPath();
      o.moveTo(mx + Math.cos(a) * r0, my + Math.sin(a) * r0);
      o.lineTo(mx + Math.cos(a) * R, my + Math.sin(a) * R);
      o.stroke();
    }
    o.restore();
  }

  // ───── 物語の足どり：話ごとに、本文に出てくる場所を順につなぐ ─────
  let journeyCache = { key: '', list: [] };
  /** 地図の上の場所（設定資料の「場所」とつないだ素材、または同じ名前の素材）を、本文に出てくる順に並べる */
  function storyJourney() {
    const p = P();
    const m = viewMap();
    // 場所の名前・別名、本文、置いた素材のどれかが変われば作り直す
    let es = 0;
    p.entries.forEach((e) => { if (e.type === 'place') es += (e.name + '|' + (e.aliases || []).join('|')).length * 31 + (e.name.charCodeAt(0) || 0); });
    const chs = p.chapters.map((c) => { const b0 = c.body || ''; return b0.length + ':' + b0.charCodeAt(b0.length >> 1) + ':' + b0.charCodeAt(b0.length >> 2); }).join(',');
    // 素材は、場所になりうる物（設定資料とつないだ物・名前のある物）だけを数える（名前のない木や山を消したり、まいたりしても作り直さない）
    let ns = 0;
    let sum = 0;
    for (const q of m.stamps) {
      if (!q.entryId && !q.name) continue;
      ns++;
      sum += q.x + q.y + (q.entryId ? q.entryId.length : 0) + (q.name ? q.name.length * 7 : 0);
    }
    const key = m.id + ':' + ns + ':' + p.entries.length + ':' + es + ':' + chs + ':' + sum.toFixed(1);
    if (journeyCache.key === key) return journeyCache.list;
    const places = p.entries.filter((e) => e.type === 'place');
    const spots = new Map();
    m.stamps.forEach((st) => {
      let e = st.entryId ? places.find((x) => x.id === st.entryId) : null;
      if (!e && st.name) e = places.find((x) => x.name === st.name);
      if (e && !spots.has(e.id)) spots.set(e.id, { e, st });
    });
    const visits = [];
    if (spots.size) {
      p.chapters.forEach((ch, ci) => {
        const body = ch.body || '';
        const found = [];
        spots.forEach(({ e, st }) => {
          let pos = -1;
          [e.name].concat(e.aliases || []).forEach((n) => {
            if (!n || n.length < 2) return;
            const i = body.indexOf(n);
            if (i >= 0 && (pos < 0 || i < pos)) pos = i;
          });
          if (pos >= 0) found.push({ pos, e, st });
        });
        found.sort((a, b) => a.pos - b.pos).forEach(({ e, st }) => {
          const last = visits[visits.length - 1];
          if (last && last.id === e.id) { if (!last.chapters.includes(ci + 1)) last.chapters.push(ci + 1); return; }
          visits.push({ id: e.id, name: e.name, x: st.x, y: st.y, s: st.s || 1, stampId: st.id, chapters: [ci + 1] });
        });
      });
    }
    journeyCache = { key, list: visits };
    return visits;
  }
  // ───── 旅の道すじ（地形と道を考えた、いちばん楽な道を探す） ─────
  let roadMaskCache = { key: '', mask: null };
  /** 道（街道・道・小道・鉄道）が通るマス */
  function roadMask() {
    const m = M.map;
    const rh = roadHash();
    if (roadMaskCache.key === M.roadHashKey + ':' + m.gw && roadMaskCache.mask) return roadMaskCache.mask;
    const mask = new Uint8Array(m.gw * m.gh);
    rh.hs.forEach((list) => list.forEach((pt) => {
      const gx = Math.floor(pt[0] / m.cell); const gy = Math.floor(pt[1] / m.cell);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = gx + dx; const y = gy + dy;
        if (x >= 0 && y >= 0 && x < m.gw && y < m.gh) mask[y * m.gw + x] = 1;
      }
    }));
    roadMaskCache = { key: M.roadHashKey + ':' + m.gw, mask };
    return mask;
  }
  /** マスの歩きにくさ（道の上はいちばん楽。海は船でないと渡れないので、とても高く） */
  function cellCost(i, mask) {
    const hh = M.H[i];
    if (hh <= 0) return 30;
    const relief = hh > 0.42 ? 2.2 : hh > 0.3 ? 1.3 : 1;
    if (mask[i]) return 0.8 * (relief > 2 ? 1.5 : relief > 1 ? 1.15 : 1);
    return (BIOME_COST[M.B[i] || 0] || 1.2) * relief;
  }
  // A* の作業用の配列（毎回作り直さず、印の番号で使い回す）
  const astar = { N: 0, g: null, from: null, mark: null, closed: null, gen: 0, cost: null, costKey: '' };
  // 道を引くときの川（渡る手間・川岸）と道のゆらぎ（自動の町と道と同じ考え。川・地形・縮尺が変わるまで覚えておく）
  let roadDrawCache = { key: '', riv: null, near: null, wig: null };
  function roadDrawExtra() {
    const m = M.map;
    const key = linesSig(m.lines, (l) => l.kind === 'river' || l.kind === 'stream') + ':' + m.gw + 'x' + m.gh + ':' + (m.style.kmPerCell || 4) + ':' + (M.terrainRev || 0);
    if (roadDrawCache.key !== key) {
      const rx = E.riverCrossCells(m, m.style.kmPerCell || 4);
      const wg = E.roadWiggle(m.gw, m.gh, ((m.seed >>> 0) || 1) + 29, 0.9);
      roadDrawCache = { key, riv: rx.riv, near: rx.near, wig: wg.wig };
    }
    return roadDrawCache;
  }
  /**
   * a から b へ、地形と道を考えた楽な道（A*）。戻り値：ワールド座標の点列。
   * opt.rivers：新しく道を引くとき。川は渡るたびに手間がかかるので同じ川を何度も渡らず、川岸のすぐ隣は少し避け、
   * 平らな所もゆるく曲がる（道のある所は、橋があるものとして手間なし）
   */
  function findTrail(a, b, opt) {
    const m = M.map;
    const W = m.gw; const Hh = m.gh;
    const ci = (p0) => Math.max(0, Math.min(Hh - 1, Math.floor(p0[1] / m.cell))) * W + Math.max(0, Math.min(W - 1, Math.floor(p0[0] / m.cell)));
    const s0 = ci(a); const g0 = ci(b);
    if (s0 === g0) return [a, b];
    const mask = roadMask();
    const ex = opt && opt.rivers && E.riverCrossCells ? roadDrawExtra() : null;
    const N = W * Hh;
    if (astar.N !== N) {
      Object.assign(astar, { N, g: new Float32Array(N), from: new Int32Array(N), mark: new Uint32Array(N), closed: new Uint32Array(N), gen: 0, cost: new Float32Array(N), costKey: '' });
    }
    // マスの歩きにくさは、地形と道が変わるまで覚えておく
    const ck = (M.terrainRev || 0) + ':' + (M.roadHashKey || '');
    if (astar.costKey !== ck) { for (let i = 0; i < N; i++) astar.cost[i] = cellCost(i, mask); astar.costKey = ck; }
    astar.gen++;
    const gen = astar.gen;
    const G = astar.g; const FR = astar.from; const MK = astar.mark; const CL = astar.closed; const CO = astar.cost;
    const gScore = { get: (i) => (MK[i] === gen ? G[i] : Infinity) };
    const setG = (i, v, f) => { MK[i] = gen; G[i] = v; FR[i] = f; };
    const closed = { has: (i) => CL[i] === gen, add: (i) => { CL[i] = gen; } };
    const fromOf = (i) => (MK[i] === gen ? FR[i] : -1);
    const gx = g0 % W; const gy = (g0 / W) | 0;
    const hEst = (i) => Math.hypot((i % W) - gx, ((i / W) | 0) - gy) * 0.8;
    // 二分ヒープ
    const heap = []; const prio = [];
    const push = (i, f) => { heap.push(i); prio.push(f); let k = heap.length - 1; while (k > 0) { const pk = (k - 1) >> 1; if (prio[pk] <= prio[k]) break; [heap[pk], heap[k]] = [heap[k], heap[pk]]; [prio[pk], prio[k]] = [prio[k], prio[pk]]; k = pk; } };
    const pop = () => {
      const top = heap[0]; const lastI = heap.pop(); const lastP = prio.pop();
      if (heap.length) {
        heap[0] = lastI; prio[0] = lastP;
        let k = 0;
        for (;;) {
          const l = k * 2 + 1; const r = l + 1; let mn = k;
          if (l < heap.length && prio[l] < prio[mn]) mn = l;
          if (r < heap.length && prio[r] < prio[mn]) mn = r;
          if (mn === k) break;
          [heap[mn], heap[k]] = [heap[k], heap[mn]]; [prio[mn], prio[k]] = [prio[k], prio[mn]]; k = mn;
        }
      }
      return top;
    };
    setG(s0, 0, -1);
    push(s0, hEst(s0));
    const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    let guard = 0;
    while (heap.length && guard++ < N * 4) {
      const cur = pop();
      if (cur === g0) break;
      if (closed.has(cur)) continue;
      closed.add(cur);
      const cx = cur % W; const cy = (cur / W) | 0;
      const c0 = CO[cur];
      const gc = gScore.get(cur);
      for (const [dx, dy, dl] of D) {
        const x = cx + dx; const y = cy + dy;
        if (x < 0 || y < 0 || x >= W || y >= Hh) continue;
        const nI = y * W + x;
        if (closed.has(nI)) continue;
        let g = gc + dl * (c0 + CO[nI]) / 2;
        if (ex && !mask[nI]) g = gc + dl * (c0 + CO[nI]) / 2 * ex.wig[nI] + (ex.near[nI] ? 0.5 : 0) + ex.riv[nI];
        if (g < gScore.get(nI)) { setG(nI, g, cur); push(nI, g + hEst(nI)); }
      }
    }
    if (fromOf(g0) < 0) return [a, b];
    const cells = [];
    for (let i = g0; i >= 0 && i !== s0; i = fromOf(i)) cells.push(i);
    cells.push(s0);
    cells.reverse();
    const pts = cells.map((i) => [((i % W) + 0.5) * m.cell, (((i / W) | 0) + 0.5) * m.cell]);
    pts[0] = a.slice(); pts[pts.length - 1] = b.slice();
    if (opt && opt.raw) return { pts, onRoad: cells.map((i) => !!mask[i]) };
    return simplifyPts(pts, m.cell * 1.2);
  }
  // ───── 到達圏（選んだ場所から、何日で行けるか） ─────
  const REACH_LEVELS = [0.25, 0.5, 1, 2, 3, 5, 7, 10, 14, 20, 30, 45, 60, 90, 120];
  function reachTravel(r) { const t = TRAVEL.find((x) => x.id === r.mode) || TRAVEL[0]; return { t, sp: speedOf(t) }; }
  /** 日数の見出し（1日より短いときは、その乗り物で進む時間） */
  function fmtReach(days, sp) {
    if (days < 1) return `約${Math.max(1, Math.round(days * sp.kmd / sp.kmh))}時間`;
    return `${Math.round(days * 10) / 10}日`;
  }
  /** 到達圏を（必要なら）計算し直す。場所・地形・道・縮尺・速さが変わったときだけ */
  function updateReach() {
    const r = M.reach;
    const m = M.map;
    const st = m.stamps.find((x) => x.id === r.stampId);
    if (!st) { M.reach = null; return null; }
    const road = roadMask();
    const { sp } = reachTravel(r);
    const key = [Math.round(st.x), Math.round(st.y), r.mode, sp.kmd, M.terrainRev || 0, M.roadHashKey || '', m.style.kmPerCell || 4, m.gw].join(':');
    if (r.key === key) return r;
    if (r.days && (M.drag || M.navigating)) return r; // 動かしている間は、前の結果のまま
    const W = m.gw; const Hh = m.gh;
    let gx = Math.max(0, Math.min(W - 1, Math.floor(st.x / m.cell)));
    let gy = Math.max(0, Math.min(Hh - 1, Math.floor(st.y / m.cell)));
    // 港などで海の上に置いた場所は、いちばん近い陸から
    if (!(M.H[gy * W + gx] > 0)) {
      let best = null;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const x = gx + dx; const y = gy + dy;
        if (x < 0 || y < 0 || x >= W || y >= Hh || !(M.H[y * W + x] > 0)) continue;
        const d = dx * dx + dy * dy;
        if (!best || d < best.d) best = { d, x, y };
      }
      if (best) { gx = best.x; gy = best.y; }
    }
    const kpc = m.style.kmPerCell || 4;
    const days = E.reachDays(M.H, M.B, W, Hh, gy * W + gx, { kmPerCell: kpc, kmd: sp.kmd, road, cost: BIOME_COST });
    // 区切り：地図の陸のおよそ9割に届く日数を目安に、3段（短い・中くらい・長い）
    const vals = [];
    for (let i = 0; i < days.length; i++) if (days[i] < Infinity) vals.push(days[i]);
    vals.sort((a, b) => a - b);
    const p90 = vals.length ? vals[Math.floor(vals.length * 0.9)] : 0;
    const pick = (lim) => REACH_LEVELS.filter((v) => v <= lim).pop();
    let levels = r.levels && r.custom ? r.levels : [];
    if (!r.custom) {
      const l3 = pick(Math.max(0.25, p90 * 0.85)) || 0.25;
      const l2 = pick(l3 / 2.2);
      const l1 = pick(l3 / 5);
      levels = [l1, l2, l3].filter((v, i, a) => v && a.indexOf(v) === i);
    }
    // 帯の画像（マス1つが1画素）と、区切りの線
    const img = document.createElement('canvas');
    img.width = W; img.height = Hh;
    const g = img.getContext('2d');
    const id = g.createImageData(W, Hh);
    const dark = m.style.palette === 'night';
    const col = dark ? [255, 154, 134] : [176, 68, 44];
    const alphas = [0.34, 0.22, 0.13];
    const stats = levels.map(() => 0);
    for (let i = 0; i < days.length; i++) {
      const d = days[i];
      if (d === Infinity) continue;
      const b = levels.findIndex((L) => d <= L);
      if (b < 0) continue;
      for (let j = b; j < levels.length; j++) stats[j]++;
      id.data[i * 4] = col[0]; id.data[i * 4 + 1] = col[1]; id.data[i * 4 + 2] = col[2]; id.data[i * 4 + 3] = Math.round(255 * alphas[Math.min(b, 2)]);
    }
    g.putImageData(id, 0, 0);
    const lines = levels.map((L) => E.isolines(days, W, Hh, L)
      .map((ln) => simplifyPts(ln.map((q) => [q[0] * m.cell, q[1] * m.cell]), m.cell * 0.3))
      .filter((ln) => ln.length >= 3));
    // 名前のある場所まで何日か
    const places = m.stamps.filter((x) => x.id !== st.id && stampName(x)).map((x) => {
      const cx = Math.max(0, Math.min(W - 1, Math.floor(x.x / m.cell))); const cy = Math.max(0, Math.min(Hh - 1, Math.floor(x.y / m.cell)));
      let d = days[cy * W + cx];
      // 海辺の港などは、まわりのいちばん近い陸で
      if (d === Infinity) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const v = days[Math.max(0, Math.min(Hh - 1, cy + dy)) * W + Math.max(0, Math.min(W - 1, cx + dx))]; if (v < d) d = v; }
      return { name: stampName(x), days: d, stamp: x };
    }).filter((x) => x.days < Infinity).sort((a, b) => a.days - b.days);
    Object.assign(r, { key, days, levels, lines, img, stats: stats.map((n) => n * kpc * kpc), places, color: col, sp, origin: st });
    return r;
  }
  /** 帯と区切りの線 */
  function drawReach(ctx, pl, r, part) {
    const m = M.map;
    ctx.save();
    if (part === 'bands') {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(r.img, 0, 0, M.W, M.Hpx);
      ctx.restore();
      return;
    }
    const c = r.color;
    const u = Math.max(1, Math.min(2.4, M.W / 900));
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    r.lines.forEach((list, i) => {
      const lw = Math.max(1.4, m.cell * 0.5) * u * (1 - i * 0.18);
      // 下に紙の色の縁を敷いて、森や山の上でも見えるように
      list.forEach((ln) => {
        ctx.beginPath();
        ctx.moveTo(ln[0][0], ln[0][1]);
        for (let k = 1; k < ln.length - 1; k++) ctx.quadraticCurveTo(ln[k][0], ln[k][1], (ln[k][0] + ln[k + 1][0]) / 2, (ln[k][1] + ln[k + 1][1]) / 2);
        ctx.lineTo(ln[ln.length - 1][0], ln[ln.length - 1][1]);
        ctx.setLineDash([]);
        ctx.strokeStyle = pl === E.PALETTES.night ? 'rgba(0,0,0,0.45)' : 'rgba(251,246,234,0.55)';
        ctx.lineWidth = lw * 2.2;
        ctx.stroke();
        ctx.setLineDash([lw * 3.2, lw * 1.8]);
        ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},${0.95 - i * 0.15})`;
        ctx.lineWidth = lw;
        ctx.stroke();
      });
    });
    // 出発点の印
    ctx.setLineDash([]);
    ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},0.95)`;
    ctx.lineWidth = Math.max(1.5, m.cell * 0.45) * u;
    ctx.beginPath();
    ctx.arc(r.origin.x, r.origin.y, m.cell * 2.4 * u, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  /** 区切りの線に「1日」「3日」などの札（地名などと重ならない所に） */
  function drawReachLabels(ctx, pl, r, rects) {
    const c = r.color;
    // 出発点の絵の上には札を置かない
    const sp0 = AS.BY_ID[r.origin.a];
    const os = (r.origin.s || 1);
    const ob = sp0 ? { x0: r.origin.x + sp0.box[0] * os - 4, x1: r.origin.x + sp0.box[2] * os + 4, y0: r.origin.y + sp0.box[1] * os - 4, y1: r.origin.y + sp0.box[3] * os + 4 } : null;
    const hit = (b) => rects.concat(ob ? [ob] : []).some((q) => b.x0 < q.x1 && b.x1 > q.x0 && b.y0 < q.y1 && b.y1 > q.y0);
    r.lines.forEach((list, i) => {
      if (!list.length) return;
      const text = (i === 0 ? r.sp && reachTravel(r).t.label : '') + fmtReach(r.levels[i], r.sp);
      const ln = list.slice().sort((a, b) => b.length - a.length)[0];
      const ls = Math.max(1, Math.min(2.2, M.W / 900));
      const w = (text.length * 12 + 10) * ls; const hh = 18 * ls;
      let chosen = null;
      for (const f of [0.12, 0.88, 0.3, 0.7, 0.5, 0.05, 0.95, 0.2, 0.8, 0.4, 0.6]) {
        const q = ln[Math.floor((ln.length - 1) * f)];
        const b = { x0: q[0] - w / 2, x1: q[0] + w / 2, y0: q[1] - hh / 2, y1: q[1] + hh / 2 };
        if (b.x0 < 4 || b.y0 < 4 || b.x1 > M.W - 4 || b.y1 > M.Hpx - 4) continue;
        if (!hit(b)) { chosen = { q, b }; break; }
      }
      if (!chosen) return;
      drawText(ctx, text, chosen.q[0], chosen.q[1], { size: 12 * Math.max(1, Math.min(2.2, M.W / 900)), weight: 700, color: `rgb(${Math.round(c[0] * 0.8)},${Math.round(c[1] * 0.8)},${Math.round(c[2] * 0.8)})`, halo: pl.halo });
      rects.push(chosen.b);
    });
  }
  /** 選んだ場所の到達圏の操作（詳細パネル） */
  function reachPane(obj) {
    const on = M.reach && M.reach.stampId === obj.id;
    const mode = (M.reach && M.reach.mode) || PREF.reachMode || 'walk';
    const modeSel = h('select', { class: 'input', 'aria-label': '移動の手段', onchange: (e) => {
      PREF.reachMode = e.target.value; savePref();
      if (on) { M.reach = { stampId: obj.id, mode: e.target.value }; draw(); renderInspector(); }
    } }, TRAVEL.filter((t) => t.id !== 'ship').map((t) => h('option', { value: t.id, selected: t.id === mode }, `${t.label}（1日${speedOf(t).kmd}km）`)));
    const box = h('div', { class: 'stack-sm reach-pane', dataset: { base: '1' } },
      UI.field('ここから何日で行けるか', modeSel, '道は速く、森・湿地・山は遅く、海は渡らずに数えます'),
      btn(on ? '到達圏を消す' : '到達圏を表示', { icon: 'route', small: true, ghost: on, onClick: () => {
        M.reach = on ? null : { stampId: obj.id, mode: modeSel.value };
        draw();
        renderInspector();
      } }));
    if (on) {
      const r = updateReach();
      if (r && r.levels.length) {
        box.appendChild(h('ul', { class: 'reach-list small' }, r.levels.map((L, i) => {
          const near = r.places.filter((x) => x.days <= L && (i === 0 || x.days > r.levels[i - 1]));
          return h('li', null, h('strong', null, `${fmtReach(L, r.sp)}以内`), `　約${UI.fmtNum(Math.round(r.stats[i]))} km²`,
            near.length ? h('div', { class: 'muted' }, near.slice(0, 8).map((x) => `${x.name}（${fmtReach(x.days, r.sp)}）`).join('、') + (near.length > 8 ? ` ほか${near.length - 8}か所` : '')) : null);
        })));
        const far = r.places.filter((x) => x.days > r.levels[r.levels.length - 1]);
        if (far.length) box.appendChild(h('p', { class: 'small muted' }, 'もっと先：' + far.slice(0, 6).map((x) => `${x.name}（${fmtReach(x.days, r.sp)}）`).join('、')));
      }
    }
    return box;
  }

  /** 選んだ素材（場所）を、地形に沿った道で順につなぐ */
  function connectStamps(list, kind) {
    if (layerLocked('paths')) { toast('道・川のレイヤーが隠れているか、ロックされています'); return; }
    // 選んだ順（M.sel の順）。2か所なら近い方から
    const pts = list.map((st) => [st.x, st.y]);
    pushUndo();
    const made = [];
    let km = 0;
    let reused = 0;
    let sea = false;
    const add = (list) => {
      if (list.length < 2) return;
      const pts2 = simplifyPts(list, M.map.cell * 1.2).map((q) => [round1(q[0]), round1(q[1])]);
      if (routeKm(pts2) < 0.01) return;
      const ln = { id: UI.uid('ln'), kind, points: pts2, name: '', w: 1, wobble: (PATH_KINDS[kind] || {}).wobble || 0 };
      M.map.lines.push(ln);
      made.push(ln);
      km += routeKm(pts2);
    };
    for (let i = 1; i < pts.length; i++) {
      if (kind === 'route') { add([pts[i - 1], pts[i]]); continue; }
      const r = findTrail(pts[i - 1], pts[i], { raw: true, rivers: true });
      if (Array.isArray(r)) { add(r); continue; }
      if (routeInfo(r.pts).seaKm > routeKm(r.pts) * 0.3) sea = true;
      // すでに道がある区間はそのまま使い、道のない区間だけ新しく引く（つなぎ目は1マス重ねる）
      let run = [];
      r.pts.forEach((q, k) => {
        const off = !r.onRoad[k] || k === 0 || k === r.pts.length - 1;
        if (off) {
          if (!run.length && k > 0) run.push(r.pts[k - 1]);
          run.push(q);
        } else {
          if (run.length) { run.push(q); add(run); run = []; }
          reused++;
        }
      });
      add(run);
    }
    commit();
    M.sel = made.map((ln) => ({ k: 'path', id: ln.id }));
    renderInspector();
    if (made.length) markAdd(made.map((ln) => 'path:' + ln.id));
    draw();
    if (!made.length) toast('選んだ場所はもう道でつながっています');
    else toast(`${PATH_KINDS[kind].label}でつなぎました（新しく引いた道 約${fmtKm(km)}${reused ? '・ある道も使っています' : ''}）${sea ? '。海を渡る所は航路でつなげます' : ''}`);
  }

  /** 点列を間引く（ダグラス・ポイカー） */
  function simplifyPts(pts, tol) {
    if (pts.length < 3) return pts;
    // 閉じた線（始点と終点が同じ）は、始点からいちばん遠い点で2つに分けて間引く（そのままだと2点に潰れる）
    const f0 = pts[0]; const fl = pts[pts.length - 1];
    if (pts.length > 4 && Math.hypot(f0[0] - fl[0], f0[1] - fl[1]) < 1e-6) {
      let far = 1; let fd = -1;
      pts.forEach((q, i) => { const d = Math.hypot(q[0] - f0[0], q[1] - f0[1]); if (d > fd) { fd = d; far = i; } });
      const a = simplifyPts(pts.slice(0, far + 1), tol);
      const b = simplifyPts(pts.slice(far), tol);
      return a.concat(b.slice(1));
    }
    const keep = new Uint8Array(pts.length);
    keep[0] = 1; keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [i0, i1] = stack.pop();
      const a = pts[i0]; const b = pts[i1];
      const dx = b[0] - a[0]; const dy = b[1] - a[1]; const L = Math.hypot(dx, dy) || 1;
      let best = -1; let bd = tol;
      for (let i = i0 + 1; i < i1; i++) {
        const d = Math.abs((pts[i][0] - a[0]) * dy - (pts[i][1] - a[1]) * dx) / L;
        if (d > bd) { bd = d; best = i; }
      }
      if (best > 0) { keep[best] = 1; stack.push([i0, best], [best, i1]); }
    }
    return pts.filter((_, i) => keep[i]);
  }
  /** 足どりの各区間：道すじ・道のり・旅の日数の目安 */
  function journeyLegs() {
    const v = storyJourney();
    roadHash();
    const key = journeyCache.key + ':' + (M.roadHashKey || '') + ':' + (M.terrainRev || 0) + ':' + (M.map.style.kmPerCell || 4);
    if (journeyCache.legsKey === key && journeyCache.legs) return journeyCache.legs;
    const legs = [];
    // 同じ2か所の道すじは1回だけ探す（帰り道は往きの逆）。道すじは地形と道だけで決まるので、
    // 足どりの場所が変わっても（素材を消した・元に戻した）、変わらない区間は探し直さない
    // （開いている間だけ覚えておく：地形の版の番号は、開き直すと0から数え直すため）
    const tkey = (M.roadHashKey || '') + ':' + (M.terrainRev || 0) + ':' + (M.map.style.kmPerCell || 4);
    if (!M.trailCache || M.trailCache.key !== tkey) M.trailCache = { key: tkey, map: new Map() };
    const trails = M.trailCache.map;
    for (let i = 1; i < v.length; i++) {
      const a = [v[i - 1].x, v[i - 1].y]; const b = [v[i].x, v[i].y];
      const k1 = a.join(',') + '>' + b.join(','); const k2 = b.join(',') + '>' + a.join(',');
      let hit = trails.get(k1);
      if (!hit && trails.has(k2)) { const r = trails.get(k2); hit = { trail: r.trail.slice().reverse(), info: r.info }; }
      if (!hit) {
        // 日数は、間引く前のマスの並びで「到達圏」と同じ数え方をする（間引いた直線で道を外れて数えないように）
        const raw = findTrail(a, b, { raw: true });
        const trail = Array.isArray(raw) ? raw : simplifyPts(raw.pts, M.map.cell * 1.2);
        const info = routeInfo(trail);
        if (!Array.isArray(raw)) Object.assign(info, cellTrailInfo(raw.pts));
        hit = { trail, info };
        trails.set(k1, hit);
      }
      legs.push({ from: v[i - 1], to: v[i], trail: hit.trail, info: hit.info, chapter: v[i].chapters[0] });
    }
    journeyCache.legs = legs;
    journeyCache.legsKey = key;
    return legs;
  }
  /** マスの並び（道すじ）の陸・海の距離と、歩きにくさを掛けた距離（到達圏と同じ数え方） */
  function cellTrailInfo(pts) {
    const m = M.map;
    const mask = roadMask();
    const ci = (q) => Math.max(0, Math.min(m.gh - 1, Math.floor(q[1] / m.cell))) * m.gw + Math.max(0, Math.min(m.gw - 1, Math.floor(q[0] / m.cell)));
    const fac = (i) => E.travelFactor(M.H[i], M.B[i] || 0, !!mask[i], BIOME_COST);
    let eff = 0; let landKm = 0; let seaKm = 0;
    for (let k = 1; k < pts.length; k++) {
      const km = kmBetween(pts[k - 1], pts[k]);
      const fa = fac(ci(pts[k - 1])); const fb = fac(ci(pts[k]));
      if (fa < Infinity && fb < Infinity) { landKm += km; eff += km * (fa + fb) / 2; } else if (fa === Infinity && fb === Infinity) seaKm += km; else { landKm += km / 2; seaKm += km / 2; eff += km / 2 * Math.min(fa, fb); }
    }
    return { eff, landKm, seaKm };
  }
  /** 区間の日数の目安（陸は選んだ旅の仕方、海は帆船） */
  function legTrip(info) {
    const mode = M.map.style.journeyTravel || 'walk';
    if (mode === 'none') return '';
    const t = TRAVEL.find((x) => x.id === mode) || TRAVEL[0];
    const ship = TRAVEL.find((x) => x.id === 'ship');
    const parts = [];
    if (info.landKm >= 0.5) parts.push(t.label + fmtTrip(info.eff, t));
    if (info.seaKm >= 0.5) parts.push('船' + fmtTrip(info.seaKm, ship));
    return parts.join('＋');
  }

  /** 足どり { v 場所, legs 道すじ } を、見せている地図の座標で */
  function journeyHere() {
    if (!M.low) { const v = storyJourney(); return { v, legs: v.length ? journeyLegs() : [] }; }
    const r = ZOOM.withBase(() => { const v = storyJourney(); return { v, legs: v.length ? journeyLegs() : [] }; });
    const pad = 160; const f = M.sheet.f;
    const near = (q) => q[0] > -pad && q[1] > -pad && q[0] < M.W + pad && q[1] < M.Hpx + pad;
    const move = (q) => { const [x, y] = ZOOM.toSheet(q.x, q.y); const st = M.map.stamps.find((s) => s.id === q.stampId); return Object.assign({}, q, { x: st ? st.x : x, y: st ? st.y : y, s: (st && st.s) || q.s }); };
    const to = new Map(r.v.map((q) => [q, move(q)]));
    const legs = [];
    r.legs.forEach((leg) => {
      // 道すじのうち、見せている地図のまわりだけ（ずっと拡大していると、ぜんぶ描くのは重い）
      const pts = leg.trail.map((q) => ZOOM.toSheet(q[0], q[1]));
      let run = [];
      const end = () => { if (run.length > 1) legs.push(Object.assign({}, leg, { from: to.get(leg.from), to: to.get(leg.to), trail: run })); run = []; };
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1]; const b = pts[i]; const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / Math.max(60, 4 * f)));
        for (let k = i > 1 ? 1 : 0; k <= n; k++) { const q = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; if (near(q)) run.push(q); else end(); }
      }
      end();
    });
    return { v: Array.from(to.values()).filter((q) => near([q.x, q.y])), legs };
  }
  /** 地図に出す年表の出来事を、見せている地図の座標で */
  function historyHere() {
    if (!M.low) return historyEvents();
    const at = (s) => { const q = M.map.stamps.find((o) => o.id === s.id); if (q) return q; const [x, y] = ZOOM.toSheet(s.x, s.y); return x > 0 && y > 0 && x < M.W && y < M.Hpx ? Object.assign({}, s, { x, y }) : null; };
    return ZOOM.withBase(() => historyEvents()).map((ev) => Object.assign({}, ev, { st: at(ev.st) })).filter((ev) => ev.st);
  }

  /** 話の番号を短く（1・2・3 → 1〜3） */
  function chapterRuns(list) {
    const out = [];
    for (let i = 0; i < list.length; i++) {
      let j = i;
      while (j + 1 < list.length && list[j + 1] === list[j] + 1) j++;
      out.push(j > i + 1 ? `${list[i]}〜${list[j]}` : j === i + 1 ? `${list[i]}・${list[j]}` : String(list[i]));
      i = j;
    }
    return out.join('・');
  }
  function drawJourney(ctx, pl) {
    const { v, legs } = journeyHere();
    if (!v.length && !legs.length) return;
    const dark = pl === E.PALETTES.night;
    const red = dark ? '#ff9a86' : '#9b2d24';
    const u = Math.max(1, Math.min(2, M.W / 1100)) * (pathBoost > 1 ? Math.min(1.5, pathBoost) : 1);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 道すじ：地形と道を考えた楽な道に沿った赤い破線と、途中の矢印。往きと帰りは道の左右に分けて描く
    const pairSeen = new Set();
    legs.forEach((leg) => {
      const a = leg.from; const b = leg.to;
      // 同じ2か所を行き来するときは、日数の文字を道すじの別の所に
      const pair = [a.id, b.id].sort().join('|');
      const at = pairSeen.has(pair) ? 0.7 : 0.4;
      pairSeen.add(pair);
      let pts = sampleSpline(leg.trail, false, 3);
      if (pts.length < 2) return;
      // 進む向きの右側へ少しずらす（往きと帰りが重ならない）
      const off = 2.6 * u;
      pts = pts.map((q, i) => {
        const p0 = pts[Math.max(0, i - 1)]; const p1 = pts[Math.min(pts.length - 1, i + 1)];
        const dx = p1[0] - p0[0]; const dy = p1[1] - p0[1]; const l = Math.hypot(dx, dy) || 1;
        return [q[0] - dy / l * off, q[1] + dx / l * off];
      });
      // 端は町の絵にかからないように切る
      const cut = (list, r, cx, cy) => { let k = 0; while (k < list.length - 2 && Math.hypot(list[k][0] - cx, list[k][1] - cy) < r) k++; return list.slice(k); };
      pts = cut(pts, 12 * a.s, a.x, a.y);
      pts = cut(pts.slice().reverse(), 12 * b.s, b.x, b.y).reverse();
      if (pts.length < 2) return;
      const stroke = () => { ctx.beginPath(); pts.forEach((q, k) => (k ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.stroke(); };
      ctx.strokeStyle = dark ? 'rgba(10,10,14,0.55)' : 'rgba(251,246,234,0.8)';
      ctx.lineWidth = 4 * u;
      ctx.setLineDash([]);
      stroke();
      ctx.strokeStyle = red;
      ctx.lineWidth = 1.9 * u;
      ctx.setLineDash([6 * u, 4 * u]);
      stroke();
      ctx.setLineDash([]);
      // 矢印と日数（道すじの中ほど）
      let total = 0;
      const segL = [];
      for (let k = 1; k < pts.length; k++) { const d = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); segL.push(d); total += d; }
      let acc = 0; let k = 0;
      while (k < segL.length - 1 && acc + segL[k] < total * at) { acc += segL[k]; k++; }
      const m0 = pts[k]; const m1 = pts[k + 1];
      const ang = Math.atan2(m1[1] - m0[1], m1[0] - m0[0]);
      const mid = [(m0[0] + m1[0]) / 2, (m0[1] + m1[1]) / 2];
      const L = 7 * u;
      ctx.fillStyle = red;
      ctx.beginPath();
      ctx.moveTo(mid[0] + Math.cos(ang) * L * 0.5, mid[1] + Math.sin(ang) * L * 0.5);
      ctx.lineTo(mid[0] - Math.cos(ang - 0.5) * L, mid[1] - Math.sin(ang - 0.5) * L);
      ctx.lineTo(mid[0] - Math.cos(ang + 0.5) * L, mid[1] - Math.sin(ang + 0.5) * L);
      ctx.closePath();
      ctx.fill();
      const trip = legTrip(leg.info);
      if (trip && total > 40 * u) {
        ctx.save();
        ctx.font = `italic 600 ${9.5 * u}px "Noto Serif JP", "Hiragino Mincho ProN", serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        // 進む向きの右側（線をずらした側）の、さらに外に
        const tx = mid[0] - Math.sin(ang) * 12 * u; const ty = mid[1] + Math.cos(ang) * 12 * u;
        ctx.lineWidth = 3 * u;
        ctx.strokeStyle = dark ? 'rgba(10,10,14,0.7)' : 'rgba(251,246,234,0.92)';
        ctx.strokeText(trip, tx, ty);
        ctx.fillStyle = red;
        ctx.fillText(trip, tx, ty);
        ctx.restore();
      }
    });
    ctx.restore();
  }

  /** 川の色：海岸近くの海と同じ色にして、河口で海につながって見えるようにする */
  function riverColors(pl) {
    const mixc = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
    const fill = mixc(pl.shallow, pl.glow, 0.35);
    return { fill: `rgb(${fill.join(',')})`, edge: `rgba(${pl.coast.join(',')},0.9)` };
  }

  /** 道の下に敷く、地面から浮かせる淡い縁取り */
  function roadCasing(ctx, pts, pl, width, dash, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha != null ? alpha : (pl === E.PALETTES.night ? 0.75 : 0.82);
    ctx.strokeStyle = pl.halo;
    ctx.lineWidth = width;
    if (dash) ctx.setLineDash(dash);
    strokePoly(ctx, pts);
    ctx.restore();
  }

  /** 2本線の道の、線の間の色（紙の色） */
  function roadCore(pl) { return pl === E.PALETTES.night ? 'rgba(40,34,28,0.95)' : pl === E.PALETTES.atlas ? '#fffdf7' : 'rgba(251,245,228,0.98)'; }

  /** 線を描く。phase：川だけ 'edge'（縁取り）・'fill'（水面）に分けて描ける */
  function drawPath(ctx, ln, pl, phase) {
    if (ln.points.length < 2) return;
    const roadLike = ROAD_KINDS.includes(ln.kind) || ln.kind === 'route';
    const w = (ln.w || 1) * (roadLike ? pathBoost : 1);
    const pts = ln.id ? renderedPts(ln) : wobble(sampleSpline(ln.points, false, 3), ln.wobble != null ? ln.wobble : (PATH_KINDS[ln.kind] || {}).wobble || 0, seedOf(ln.id));
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 明るい道（白い点線・破線）の配色：暗い色の影を少しずらして敷き、地面から浮かせる
    if (pl.roadStyle === 'light' && ROAD_KINDS.includes(ln.kind) && ln.kind !== 'rail') {
      const dots = (lw, dash, shadowA) => {
        ctx.setLineDash(dash);
        ctx.save();
        ctx.translate(0.35 * w, 0.45 * w);
        ctx.strokeStyle = `rgba(20,14,8,${shadowA})`;
        ctx.lineWidth = lw * 1.25;
        strokePoly(ctx, pts);
        ctx.restore();
        ctx.strokeStyle = pl.road;
        ctx.lineWidth = lw;
        strokePoly(ctx, pts);
      };
      if (ln.kind === 'highway') {
        ctx.strokeStyle = 'rgba(28,20,12,0.32)';
        ctx.lineWidth = 3.6 * w;
        strokePoly(ctx, pts);
        ctx.lineCap = 'butt';
        dots(1.7 * w, [5.5 * w, 2.4 * w], 0);
      } else if (ln.kind === 'road') {
        dots(1.6 * w, [0.01, 3.1 * w], 0.45);
      } else {
        dots(1.15 * w, [0.01, 3.8 * w], 0.4);
      }
      ctx.restore();
      return;
    }
    switch (ln.kind) {
      case 'river':
      case 'stream': {
        const max = (ln.kind === 'river' ? 3.2 : 1.4) * w;
        const min = (ln.kind === 'river' ? 0.7 : 0.5) * w;
        const n = pts.length;
        const rc = riverColors(pl);
        // 太さは線の長さに沿って変える（点の間隔がまちまちでも、なめらかに太くなる）
        const ts = riverTs(ln, pts);
        for (let pass = phase === 'fill' ? 1 : 0; pass < (phase === 'edge' ? 1 : 2); pass++) {
          ctx.strokeStyle = pass ? rc.fill : rc.edge;
          for (let i = 0; i < n - 1; i++) {
            const t = (ts[i] + ts[i + 1]) / 2;
            ctx.lineWidth = min + (max - min) * t + (pass ? 0 : 0.9);
            ctx.beginPath();
            ctx.moveTo(pts[i][0], pts[i][1]);
            ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
            ctx.stroke();
          }
        }
        break;
      }
      case 'highway':
        // 街道：古地図の「2本の細い線」。うすい縁取りで森や山の上でも読め、線の間は紙の色
        roadCasing(ctx, pts, pl, 5.4 * w, null, 0.6);
        ctx.strokeStyle = pl.road;
        ctx.lineWidth = 3.1 * w;
        strokePoly(ctx, pts);
        ctx.strokeStyle = roadCore(pl);
        ctx.lineWidth = 1.9 * w;
        strokePoly(ctx, pts);
        break;
      case 'road':
        // 道：細い線を長めの破線に（地図の上で「道」と分かる、昔ながらの描き方）
        roadCasing(ctx, pts, pl, 3.8 * w, null, 0.55);
        ctx.strokeStyle = pl.road;
        ctx.lineWidth = 1.35 * w;
        ctx.lineCap = 'butt';
        ctx.setLineDash([6.5 * w, 2.4 * w]);
        strokePoly(ctx, pts);
        break;
      case 'trail':
        // 小道：まるい点を並べた点線
        roadCasing(ctx, pts, pl, 3.2 * w, null, 0.5);
        ctx.strokeStyle = pl.road;
        ctx.lineWidth = 1.45 * w;
        ctx.setLineDash([0.01, 2.9 * w]);
        strokePoly(ctx, pts);
        break;
      case 'rail':
        // 鉄道：細い黒の線に、白黒交互の目盛り
        roadCasing(ctx, pts, pl, 4.6 * w, null, 0.6);
        ctx.lineCap = 'butt';
        ctx.strokeStyle = inkOf(pl);
        ctx.lineWidth = 2.4 * w;
        strokePoly(ctx, pts);
        ctx.strokeStyle = roadCore(pl);
        ctx.lineWidth = 1.3 * w;
        ctx.setLineDash([4.5 * w, 4.5 * w]);
        strokePoly(ctx, pts);
        break;
      case 'border':
        ctx.strokeStyle = hexA(pl.border, 0.2);
        ctx.lineWidth = 6 * w;
        strokePoly(ctx, pts);
        ctx.strokeStyle = pl.border;
        ctx.lineWidth = 1.5 * w;
        ctx.setLineDash([7 * w, 3 * w, 1.5 * w, 3 * w]);
        strokePoly(ctx, pts);
        break;
      case 'wall':
        ctx.strokeStyle = inkOf(pl);
        ctx.lineWidth = 3.8 * w;
        strokePoly(ctx, pts);
        ctx.strokeStyle = '#cfc5b3';
        ctx.lineWidth = 2.4 * w;
        strokePoly(ctx, pts);
        ctx.strokeStyle = hexA(inkOf(pl), 0.45);
        ctx.lineCap = 'butt';
        ctx.lineWidth = 2.4 * w;
        ctx.setLineDash([1.2 * w, 2.4 * w]);
        strokePoly(ctx, pts);
        break;
      case 'route':
        ctx.strokeStyle = hexA(inkOf(pl), 0.6);
        ctx.lineWidth = 1.2 * w;
        ctx.setLineDash([5 * w, 4 * w]);
        strokePoly(ctx, pts);
        break;
      default:
        ctx.strokeStyle = inkOf(pl);
        ctx.lineWidth = 1.4 * w;
        strokePoly(ctx, pts);
    }
    ctx.restore();
  }

  /** 領域が「生き物のすみか」なら、その生物（設定資料）を返す */
  function habitatOf(ar) {
    if (!ar || !ar.creature) return null;
    const e = P().entries.find((x) => x.id === ar.creature);
    return e && e.type === 'creature' ? e : null;
  }
  /** 領域の名前（すみかで名前がなければ「〇〇のすみか」） */
  function areaTitle(ar) {
    if (ar.name) return ar.name;
    const e = habitatOf(ar);
    return e && e.name ? e.name + 'のすみか' : '';
  }
  /**
   * すみかの塗り：斜線の網かけと点線のふち（国の塗り分けの上に重ねても見分けられるように）。
   * c にはすでに領域の形の道筋がある
   */
  function hatchArea(c, ar, rings) {
    const pts = rings[0];
    const op = ar.opacity != null ? ar.opacity : 0.22;
    const cell = M.map.cell;
    const shape = new Path2D();
    traceRings(shape, rings);
    c.save();
    c.fillStyle = hexA(ar.color, op * 0.35);
    c.fill(shape);
    c.clip(shape);
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    pts.forEach((q) => { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); });
    const gap = Math.max(5, cell * 1.6);
    c.strokeStyle = hexA(ar.color, Math.min(0.8, 0.25 + op * 2.2));
    c.lineWidth = Math.max(0.9, cell * 0.3);
    const lines = new Path2D();
    for (let t = x0 - (y1 - y0); t < x1; t += gap) { lines.moveTo(t, y1); lines.lineTo(t + (y1 - y0), y0); }
    c.stroke(lines);
    c.restore();
    // ふちは丸い点の列
    c.save();
    c.setLineDash([0.01, Math.max(4, cell * 1.3)]);
    c.lineCap = 'round';
    c.lineWidth = Math.max(2, cell * 0.65);
    c.strokeStyle = hexA(ar.color, 0.9);
    c.stroke(shape);
    c.restore();
  }
  /** 領域の輪（外の輪と穴。A.ringsOf）を、いまの path に入れる。穴は逆まわりなので、そのまま塗ると抜ける */
  function traceRings(c, rings) {
    rings.forEach((r) => {
      c.moveTo(r[0][0], r[0][1]);
      for (let i = 1; i < r.length; i++) c.lineTo(r[i][0], r[i][1]);
      c.closePath();
    });
  }
  function drawArea(ctx, ar) {
    if (ar.points.length < 3) return;
    const rings = A.ringsOf(ar);
    ctx.save();
    ctx.beginPath();
    traceRings(ctx, rings);
    if (habitatOf(ar)) { hatchArea(ctx, ar, rings); ctx.restore(); return; }
    ctx.fillStyle = hexA(ar.color, ar.opacity != null ? ar.opacity : 0.22);
    ctx.fill();
    ctx.setLineDash([6, 3.5]);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = hexA(ar.color, 0.85);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 経緯線の線を引く（今の path を）。暗い海の上でも明るい陸の上でも見えるよう、紙の色の淡い縁の上に細い濃い線
   * （文字の縁取りと同じ考え方。夜の地図は明るい線だけ）
   */
  function strokeGraticule(ctx, st, pl, width) {
    const op = st.gridOpacity != null ? st.gridOpacity : 0.35;
    if (st.palette !== 'night') {
      ctx.globalAlpha = Math.min(1, op * 1.3);
      ctx.strokeStyle = pl.halo;
      ctx.lineWidth = width + 1.6;
      ctx.stroke();
    }
    ctx.globalAlpha = op;
    ctx.strokeStyle = st.palette === 'night' ? 'rgba(255,255,255,0.75)' : 'rgba(40,32,24,0.9)';
    ctx.lineWidth = width;
    ctx.stroke();
  }
  /** 経緯線（世界地図）：緯線・経線を30°ごと、赤道は太く、回帰線と極圏は点線。端に度数 */
  function drawLatLon(ctx, st, pl) {
    const W = M.W;
    const Hh = M.Hpx;
    const yOf = (lat) => (90 - lat) / 180 * Hh;
    const xOf = (lon) => (lon + 180) / 360 * W;
    const ink = st.palette === 'night' ? 'rgba(255,255,255,0.75)' : 'rgba(40,32,24,0.9)';
    ctx.save();
    ctx.beginPath();
    for (let lat = -60; lat <= 60; lat += 30) { if (lat) { ctx.moveTo(0, yOf(lat)); ctx.lineTo(W, yOf(lat)); } }
    for (let lon = -150; lon <= 150; lon += 30) { ctx.moveTo(xOf(lon), 0); ctx.lineTo(xOf(lon), Hh); }
    strokeGraticule(ctx, st, pl, 0.6);
    ctx.beginPath();
    ctx.moveTo(0, yOf(0)); ctx.lineTo(W, yOf(0));
    strokeGraticule(ctx, st, pl, 1.3);
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    [23.44, -23.44, 66.56, -66.56].forEach((lat) => { ctx.moveTo(0, yOf(lat)); ctx.lineTo(W, yOf(lat)); });
    strokeGraticule(ctx, st, pl, 0.7);
    ctx.restore();
    const lab = (t, x, y, align) => drawText(ctx, t, 0, 0, { size: Math.max(8, W / 190), weight: 500, color: ink, halo: pl.halo, align, x, y });
    [60, 30, 0, -30, -60].forEach((lat) => lab(lat === 0 ? '0°' : `${Math.abs(lat)}°${lat > 0 ? 'N' : 'S'}`, 6, yOf(lat) - 6, 'left'));
    for (let lon = -150; lon <= 150; lon += 30) {
      lab(lon === 0 ? '0°' : `${Math.abs(lon)}°${lon > 0 ? 'E' : 'W'}`, xOf(lon) + 3, Hh - 40, 'left');
    }
  }

  /** いまの地図に引く、緯度と経度の線（世界地図の一部と、国や地方の現実の地図。js/mapengine.js の graticule）。線を出していない・世界地図のときは null */
  function geoLines(st) {
    if (st.grid !== 'geo' && st.grid !== 'latlon') return null;
    const g = geoOf(M.map);
    return g && g.whole ? null : E.graticule(M.map, g);
  }
  /**
   * 緯度と経度の線（世界地図の一部と、国や地方の現実の地図）：きりのよい間隔（長い方の向きに7本ほど）。
   * 赤道は太く、回帰線と極圏は点線（世界地図の経緯線と同じ描き方）。度数は drawGeoLabels で地図の縁に
   */
  function drawGeoGrid(ctx, st, pl, q) {
    const pen = (list, width, dash) => {
      if (!list.length) return;
      ctx.setLineDash(dash);
      ctx.beginPath();
      list.forEach((l) => l.runs.forEach((r) => r.forEach((p, i) => { if (i) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); })));
      strokeGraticule(ctx, st, pl, width);
    };
    ctx.save();
    pen(q.lines.filter((l) => l.axis === 'lon' || l.v), 0.6, []);
    pen(q.marks.filter((l) => !l.v), 1.3, []);
    pen(q.marks.filter((l) => l.v), 0.7, [6, 5]);
    ctx.restore();
  }
  /**
   * 経緯線の度数を、地図の縁の内側に（ref0 の古地図のように、緯度は左の縁・経度は上と下の縁。
   * Esri ArcGIS Pro の経緯線も、度数は経緯線が地図の縁に届く所に付ける）。
   * 題名・縮尺・凡例・方位記号・地名と重なる所は省き、左の縁で省いた緯度は右の縁に
   */
  function drawGeoLabels(ctx, st, pl, q, avoid) {
    const W = M.W;
    const Hh = M.Hpx;
    const frame = st.frame || 'simple';
    const inset = frame === 'none' ? 4 : frame === 'ornate' ? 20 : 8;
    const fs = Math.max(9, Math.min(13, Math.min(W, Hh) / 70));
    ensureFont('serif', 600);
    ctx.save();
    ctx.font = `600 ${fs}px ${FONTS.serif.family}`;
    const placed = [];
    const out = [];
    const hit = (r, q) => r.x0 < q.x1 && r.x1 > q.x0 && r.y0 < q.y1 && r.y1 > q.y0;
    const put = (t, x, y, align, slant) => {
      const w = ctx.measureText(t).width * (slant ? 1.05 : 1);
      const lx = align === 'right' ? x - w : x;
      const r = { x0: lx - 2, x1: lx + w + 2, y0: y - fs * 0.62, y1: y + fs * 0.62 };
      if (r.x0 < inset || r.x1 > W - inset || r.y0 < inset || r.y1 > Hh - inset) return false;
      if (avoid.some((q) => q && hit(r, q)) || placed.some((q) => hit(r, q))) return false;
      placed.push(r);
      out.push([t, x, y, align, slant]);
      return true;
    };
    /** 線が、縦の位置（k = 1）や横の位置（k = 0）の v を通る所 */
    const at = (runs, k, v) => {
      for (const r of runs) for (let i = 1; i < r.length; i++) { const a = r[i - 1]; const b = r[i]; if (a[k] !== b[k] && (a[k] - v) * (b[k] - v) <= 0) return a[1 - k] + (b[1 - k] - a[1 - k]) * (v - a[k]) / (b[k] - a[k]); }
      return null;
    };
    /** 横の位置 x から、文字の幅だけの間で、線のいちばん上（しるしは -1）か、いちばん下（1）。曲がった線に、文字が重ならないように */
    const edge = (runs, x, w, side) => { const l = [at(runs, 0, x), at(runs, 0, x + w)].filter((v) => v != null); return l.length ? (side < 0 ? Math.min(...l) : Math.max(...l)) : null; };
    q.lines.filter((l) => l.axis === 'lon').forEach((l) => {
      const t = E.fmtGeo(l.v, 'lon');
      [Hh - inset - fs * 0.75, inset + fs * 0.75].forEach((y) => { const x = at(l.runs, 1, y); if (x != null) put(t, x + 3, y, 'left'); });
    });
    q.lines.filter((l) => l.axis === 'lat').forEach((l) => {
      const t = E.fmtGeo(l.v, 'lat'); const w = ctx.measureText(t).width;
      const a = edge(l.runs, inset + 4, w, -1); const b = edge(l.runs, W - inset - 4 - w, w, -1);
      if (a == null || !put(t, inset + 4, a - fs * 0.72, 'left')) { if (b != null) put(t, W - inset - 4, b - fs * 0.72, 'right'); }
    });
    // 赤道（太い線）・回帰線と極圏（点線）には、線の名前を小さな斜体で（地図帳のならわし）。右の縁の近く、だめなら左の縁
    q.marks.forEach((l) => {
      const t = MARK_NAME[l.v]; const w = ctx.measureText(t).width * 1.05; const far = (y) => y != null && y >= inset + fs * 2 && y <= Hh - inset - fs * 2;
      const a = edge(l.runs, W - inset - 6 - w, w, -1); const b = edge(l.runs, inset + 6, w, 1);
      if (!far(a) || !put(t, W - inset - 6, a - fs * 0.72, 'right', 0.18)) { if (far(b)) put(t, inset + 6, b + fs * 0.78, 'left', 0.18); }
    });
    ctx.restore();
    const ink = st.palette === 'night' ? '#e8dcc0' : '#3a2e24';
    out.forEach(([t, x, y, align, slant]) => drawText(ctx, t, 0, 0, { size: slant ? fs * 0.95 : fs, weight: slant ? 500 : 600, color: ink, halo: pl.halo, align, x, y, slant: slant || 0 }));
  }
  /** 方位記号（コンパス）の絵の外枠（経緯線の度数を重ねない） */
  function compassRects() {
    if (layerHidden('stamps')) return [];
    return M.map.stamps.filter((s) => s.a === 'compass').map((s) => {
      const sp = AS.sprite(s.a, s.v, palKey(), 1, s.tint);
      const k = s.s || 1;
      return { x0: s.x + sp.x0 * k, x1: s.x + (sp.x0 + sp.w) * k, y0: s.y + sp.y0 * k, y1: s.y + (sp.y0 + sp.h) * k };
    });
  }

  function drawGrid(ctx, st, pl) {
    if (st.grid === 'latlon' || st.grid === 'geo') { const q = geoLines(st); if (q) drawGeoGrid(ctx, st, pl, q); else if (st.grid === 'latlon') drawLatLon(ctx, st, pl); return; }
    const s = M.low ? M.sheet : { f: 1, X0: 0, Y0: 0 }; // くわしい地図でも、もとの地図と同じマス
    const size = (st.gridSize || 12) * M.map.cell * s.f;
    const ox = s.X0 * M.map.cell; const oy = s.Y0 * M.map.cell;
    ctx.save();
    ctx.strokeStyle = st.palette === 'night' ? 'rgba(255,255,255,0.6)' : 'rgba(50,40,30,0.85)';
    ctx.globalAlpha = st.gridOpacity != null ? st.gridOpacity : 0.25;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    if (st.grid === 'hex') {
      const r = size / 2;
      const w = Math.sqrt(3) * r;
      for (let row = Math.max(0, Math.floor((oy - r) / (r * 1.5))), y = row * r * 1.5 - oy; y < M.Hpx + r; row++, y += r * 1.5) {
        for (let x = (row % 2) * w / 2 + Math.max(0, Math.floor((ox - w) / w)) * w - ox; x < M.W + w; x += w) {
          for (let k = 0; k < 3; k++) {
            const a0 = Math.PI / 6 + k * Math.PI / 3;
            const a1 = a0 + Math.PI / 3;
            ctx.moveTo(x + r * Math.cos(a0), y + r * Math.sin(a0));
            ctx.lineTo(x + r * Math.cos(a1), y + r * Math.sin(a1));
          }
        }
      }
    } else {
      for (let x = size * (Math.floor(ox / size) + 1) - ox; x < M.W; x += size) { ctx.moveTo(x, 0); ctx.lineTo(x, M.Hpx); }
      for (let y = size * (Math.floor(oy / size) + 1) - oy; y < M.Hpx; y += size) { ctx.moveTo(0, y); ctx.lineTo(M.W, y); }
    }
    ctx.stroke();
    ctx.restore();
    // 番地（列は A・B・C…、行は 1・2・3…）。「黒霧の森は F7」のように場所を言える
    if (st.grid === 'square' && st.gridLabels) {
      const inset = (st.frame || 'simple') === 'none' ? 6 : (st.frame === 'ornate' ? 22 : 12);
      const fs = Math.max(7, Math.min(16, size * 0.3));
      const col = (i) => { let t = ''; i += 1; while (i > 0) { const r = (i - 1) % 26; t = String.fromCharCode(65 + r) + t; i = Math.floor((i - 1) / 26); } return t; };
      const ink = st.palette === 'night' ? '#e8dcc0' : '#3a2e24';
      const lab = (t, x, y) => drawText(ctx, t, x, y, { size: fs, weight: 700, color: ink, halo: pl.halo });
      if (M.low) {
        // くわしい地図：縁が見えないので、マスごとの左上に「F7」のように書く
        for (let j = Math.floor(oy / size); j * size - oy < M.Hpx; j++) for (let i = Math.floor(ox / size); i * size - ox < M.W; i++) lab(col(i) + (j + 1), i * size - ox + fs * 1.5, j * size - oy + fs);
        return;
      }
      for (let i = 0; i * size < M.W; i++) {
        const cx = Math.min(i * size + size / 2, M.W - inset - fs);
        if (cx < inset + fs * 0.6) continue;
        lab(col(i), cx, inset + fs * 0.7);
      }
      for (let j = 0; j * size < M.Hpx; j++) {
        const cy = Math.min(j * size + size / 2, M.Hpx - inset - fs);
        if (cy < inset + fs * 2.4) continue; // 左上の角は列の文字と重なるので省く
        lab(String(j + 1), inset + fs * 0.8, cy);
      }
    }
  }
  /** 地図の上の位置の番地（マス目が方眼のとき。例：F7） */
  function gridRef(x, y) {
    const st = M.map.style;
    if (st.grid !== 'square') return '';
    const size = (st.gridSize || 12) * M.map.cell;
    let i = Math.floor(x / size) + 1; let t = '';
    while (i > 0) { const r = (i - 1) % 26; t = String.fromCharCode(65 + r) + t; i = Math.floor((i - 1) / 26); }
    return t + (Math.floor(y / size) + 1);
  }

  function stampName(s) {
    if (s.name) return s.name;
    if (s.entryId) {
      const e = P().entries.find((x) => x.id === s.entryId);
      if (e) return e.name;
    }
    return '';
  }

  const MAJOR_STAMPS = ['sym-capital', 'castle', 'city', 'jcastle'];
  /** 人の住む所（名前の場所を、砦や神殿などより先に決める） */
  const SETTLE_STAMPS = /^(sym-)?(capital|city|town|village|castle|port)$|^(house|jvillage|jcastle)$/;
  /** 素材の名前の大きさと太さ */
  function stampLabelFont(s, a) {
    const big = a.cat === '町・建物' || a.cat === '和風';
    // 地図の広さに合わせた大きさ（全体表示でも読めるように）×「地名の大きさ」の設定
    const unit = Math.max(9, Math.min(18, M.W / 92)) * (M.map.style.labelScale || 1);
    const major = MAJOR_STAMPS.includes(s.a);
    return { size: s.ls || unit * (major ? 1.25 : a.cat === '地図記号' ? 0.95 : big ? 1.05 : 0.9), weight: major ? 700 : 600, major };
  }
  /** 名前を pos（below / right / left / above）に置いたときの、文字の中心 */
  function stampLabelAnchor(s, a, sp, size, pos, w) {
    const sideY = s.y + (a.anchor === 'center' ? 0 : -sp.h * s.s * 0.3);
    if (pos === 'right') { const x = s.x + (sp.x0 + sp.w) * s.s + 3; return { x: x + w / 2, y: sideY, left: x }; }
    if (pos === 'left') { const x = s.x + sp.x0 * s.s - 3; return { x: x - w / 2, y: sideY, left: x - w }; }
    if (pos === 'above') return { x: s.x, y: s.y + sp.y0 * s.s - size * 0.7 };
    return { x: s.x, y: s.y + (sp.y0 + sp.h) * s.s + size * 0.75 };
  }
  const measureCache = new Map();
  function measureLabel(ctx, text, size, weight, font, spacing) {
    const k = text + '\u0000' + size.toFixed(2) + weight + (font || '') + (spacing || 0);
    let w = measureCache.get(k);
    if (w == null) {
      ctx.save();
      ctx.font = `${weight || 500} ${size}px ${(FONTS[font || 'serif'] || FONTS.serif).family}`;
      const chars = Array.from(text);
      w = chars.reduce((acc, c) => acc + ctx.measureText(c).width, 0) + (spacing || 0) * size * Math.max(0, chars.length - 1);
      ctx.restore();
      if (measureCache.size > 4000) measureCache.clear();
      measureCache.set(k, w);
    }
    return w;
  }
  function overlapArea(a, b) {
    const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
    if (w <= 0) return 0;
    const hh = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
    return hh > 0 ? w * hh : 0;
  }
  /**
   * 地名の自動配置：大事な地名（首都・城・都市）から順に、下 → 右 → 左 → 上 の中で
   * ほかの地名・置いた文字・町の絵と重ならず、地図の外にはみ出さない向きを選ぶ。
   * 向きを自分で決めた素材（s.lp）はそのまま。戻り値：素材の id → 向き
   */
  function planStampLabels(ctx, areasHidden, vm) {
    const m = vm || viewMap();
    const plan = new Map();
    const placed = [];
    const pad = 1.5;
    // 先に、置いてある文字（国名・海の名前など）と、領域の名前を障害物にする
    m.labels.forEach((lb) => {
      const sty = LABEL_STYLES[lb.style] || LABEL_STYLES.region;
      const size = lb.size || sty.size;
      const spacing = lb.spacing != null ? lb.spacing : sty.spacing;
      const n = Array.from(lb.text || '').length;
      let w = lb.vertical ? size * 1.15 : measureLabel(ctx, lb.text || '', size, sty.weight, lb.font || sty.font, spacing);
      let hh = lb.vertical ? n * size * (1 + (spacing || 0)) : size * 1.25;
      if (lb.rotation) {
        const r = Math.abs(lb.rotation * Math.PI / 180);
        const ww = Math.abs(Math.cos(r)) * w + Math.abs(Math.sin(r)) * hh;
        hh = Math.abs(Math.sin(r)) * w + Math.abs(Math.cos(r)) * hh;
        w = ww;
      }
      if (lb.curve) hh += w * 0.12;
      placed.push([lb.x - w / 2, lb.y - hh / 2, lb.x + w / 2, lb.y + hh / 2]);
    });
    if (!areasHidden) {
      const seen = new Set();
      m.areas.forEach((ar) => {
        if (!ar.name || (ar.nameLabel != null && ar.nameLabel !== '')) return;
        if (ar.group) { if (seen.has(ar.group)) return; seen.add(ar.group); }
        const c = centroid(ar.points);
        const w = measureLabel(ctx, ar.name, 16, 700, 'shippori', 0.4);
        placed.push([c[0] - w / 2, c[1] - 10, c[0] + w / 2, c[1] + 10]);
      });
    }
    // 町や建物の絵（山や木は数が多いので避けない）
    const icons = [];
    const pk = palKey();
    const items = [];
    m.stamps.forEach((s) => {
      const a = AS.BY_ID[s.a];
      if (!a) return;
      const sp = AS.sprite(s.a, s.v, pk, 1, s.tint);
      const box = [s.x + sp.x0 * s.s, s.y + sp.y0 * s.s, s.x + (sp.x0 + sp.w) * s.s, s.y + (sp.y0 + sp.h) * s.s];
      const natural = a.cat === '山・丘' || a.cat === '木・植物' || a.id === 'wave';
      if (!natural) icons.push({ s, box });
      const name = stampName(s);
      if (!name || s.lp === 'none' || a.labelPos === 'none') return;
      const f = stampLabelFont(s, a);
      // 首都・城・都市 → 町・村・港 → 砦や神殿などの建物・記号 → そのほか（遺跡・洞窟など）の順に場所を決める
      const rank = f.major ? 0 : SETTLE_STAMPS.test(s.a) ? 1 : (a.cat === '町・建物' || a.cat === '和風' || a.cat === '地図記号') ? 2 : 3;
      items.push({ s, a, sp, name, f, rank });
    });
    items.sort((p1, p2) => p1.rank - p2.rank || p2.f.size - p1.f.size);
    const W = M.W;
    const Hh = M.Hpx;
    items.forEach((it) => {
      const { s, a, sp, name, f } = it;
      const w = measureLabel(ctx, name, f.size, f.weight, 'serif', 0);
      const hh = f.size * 1.2;
      const def = a.labelPos || 'below';
      const cands = s.lp ? [s.lp] : [def].concat(['below', 'right', 'left', 'above'].filter((q) => q !== def));
      let best = null;
      // 近接の決まり：ほかの名前と1字ぶんより近いと、続けて一つの名前に読まれる（「クグド ヴァアン鉱山」）。
      // 重なりほどではないが避ける。上下に並ぶと2行の名前に見えるので、上下も半字ぶんあける
      const gx = f.size * 0.9; const gy = f.size * 0.45;
      cands.forEach((pos, i) => {
        const c = stampLabelAnchor(s, a, sp, f.size, pos, w);
        const box = [c.x - w / 2 - pad, c.y - hh / 2, c.x + w / 2 + pad, c.y + hh / 2];
        const near = [box[0] - gx, box[1] - gy, box[2] + gx, box[3] + gy];
        let score = i * 0.04 * w * hh; // 迷ったら元の向き
        placed.forEach((b) => { score += overlapArea(box, b) * 10 + overlapArea(near, b) * 1.5; });
        icons.forEach((ic) => { if (ic.s !== s) score += overlapArea(box, ic.box) * 3; });
        const out = Math.max(0, -box[0]) + Math.max(0, box[2] - W) + Math.max(0, -box[1]) + Math.max(0, box[3] - Hh);
        score += out * hh * 12;
        if (!best || score < best.score) best = { pos, box, score };
      });
      plan.set(s.id, best.pos);
      placed.push(best.box);
    });
    return plan;
  }

  function drawStampLabel(ctx, s, name, pl, planned) {
    const a = AS.BY_ID[s.a];
    if (!a || s.lp === 'none' || a.labelPos === 'none') return;
    const pos = s.lp || planned || a.labelPos || 'below';
    const { size, weight } = stampLabelFont(s, a);
    const sp = AS.sprite(s.a, s.v, palKey(), 1, s.tint);
    const ink = pl.ink;
    const c = stampLabelAnchor(s, a, sp, size, pos, 0);
    let r;
    if (pos === 'right') { r = drawText(ctx, name, 0, 0, { size, weight, color: ink, halo: pl.halo, align: 'left', x: c.left, y: c.y }); return { x0: c.left, x1: c.left + r.w, y0: c.y - r.h / 2, y1: c.y + r.h / 2 }; }
    if (pos === 'left') { r = drawText(ctx, name, 0, 0, { size, weight, color: ink, halo: pl.halo, align: 'right', x: c.left, y: c.y }); return { x0: c.left - r.w, x1: c.left, y0: c.y - r.h / 2, y1: c.y + r.h / 2 }; }
    r = drawText(ctx, name, c.x, c.y, { size, weight, color: ink, halo: pl.halo });
    return { x0: c.x - r.w / 2, x1: c.x + r.w / 2, y0: c.y - r.h / 2 + (r.cy || 0), y1: c.y + r.h / 2 + (r.cy || 0) };
  }

  const fontLoaded = new Set();
  function ensureFont(key, weight) {
    const f = FONTS[key];
    if (!f || fontLoaded.has(key + weight) || typeof document === 'undefined' || !document.fonts) return;
    fontLoaded.add(key + weight);
    // 字が読み込めたら描き直す（取っておいた画像は前の字の形なので、もう使わない）
    document.fonts.load(`${weight || 400} 20px ${f.family}`, '地図あア国').then(() => { measureCache.clear(); dropKept(); draw(); }).catch(() => {});
  }

  /** 文字を描く（字間・縦書き・回転・曲線・縁取り）。戻り値は当たり判定用の大きさ */
  function drawText(ctx, text, cx, cy, o) {
    text = String(text || '');
    if (!text) return { w: 0, h: 0 };
    const size = o.size || 14;
    const fkey = o.font || 'serif';
    ensureFont(fkey, o.weight);
    const family = (FONTS[fkey] || FONTS.serif).family;
    ctx.save();
    ctx.font = `${o.weight || 500} ${size}px ${family}`;
    ctx.textBaseline = 'middle';
    const chars = Array.from(text);
    const spacing = (o.spacing || 0) * size;
    const widths = chars.map((c) => ctx.measureText(c).width);
    let w;
    let hh;
    let cyOff = 0;
    if (o.vertical) {
      w = size * 1.15;
      hh = chars.length * (size + spacing) - spacing;
    } else {
      w = widths.reduce((a, b) => a + b, 0) + spacing * Math.max(0, chars.length - 1);
      hh = size * 1.25;
    }
    if (o.align === 'left' || o.align === 'right') {
      ctx.translate(o.align === 'right' ? o.x - w : o.x, o.y);
    } else {
      ctx.translate(cx, cy);
      if (o.rotation) ctx.rotate(o.rotation * Math.PI / 180);
    }
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    const passes = [];
    if (o.halo) passes.push((c, x, y) => { ctx.strokeStyle = o.halo; ctx.lineWidth = o.haloW ? Math.max(1.6, size * o.haloW) : Math.max(2, size * 0.26); ctx.strokeText(c, x, y); });
    passes.push((c, x, y) => { ctx.fillStyle = o.color || '#222'; ctx.fillText(c, x, y); });
    const curve = !o.vertical && o.curve ? o.curve * Math.PI / 180 : 0;
    // 縦書きの弧：字の列を左右にゆるく曲げる（＋は右へふくらむ「）」の形）。川に沿う縦書きの名前など
    const vcurve = o.vertical && o.curve ? Math.max(-Math.PI, Math.min(Math.PI, o.curve * Math.PI / 180)) : 0;
    let cxOff = 0;
    // 斜体（水の名前など）：字ごとに、字の真ん中を軸に上を右へ傾ける（地図の水部の注記は青の斜体がならわし）
    const slant = !o.vertical && o.slant ? Math.max(-0.4, Math.min(0.4, +o.slant || 0)) : 0;
    if (curve) {
      const R = w / Math.abs(curve);
      const k = Math.sign(curve);
      passes.forEach((fn) => {
        let s = 0;
        chars.forEach((c, i) => {
          const phi = (s + widths[i] / 2 - w / 2) / R;
          ctx.save();
          ctx.translate(R * Math.sin(phi), k * R * (1 - Math.cos(phi)));
          ctx.rotate(k * phi);
          if (slant) ctx.transform(1, 0, -slant, 1, 0, 0);
          ctx.textAlign = 'center';
          fn(c, 0, 0);
          ctx.restore();
          s += widths[i] + spacing;
        });
      });
      const sag = R * (1 - Math.cos(Math.abs(curve) / 2));
      hh += sag;
      cyOff = k * sag / 2;
    } else {
      passes.forEach((fn) => {
        if (o.vertical && vcurve) {
          ctx.textAlign = 'center';
          const R = hh / Math.abs(vcurve);
          const k = Math.sign(vcurve);
          let y = -hh / 2 + size / 2;
          chars.forEach((c) => {
            const phi = y / R;
            ctx.save();
            ctx.translate(-k * R * (1 - Math.cos(phi)), R * Math.sin(phi));
            ctx.rotate(k * phi);
            fn(c, 0, 0);
            ctx.restore();
            y += size + spacing;
          });
        } else if (o.vertical) {
          ctx.textAlign = 'center';
          let y = -hh / 2 + size / 2;
          chars.forEach((c) => { fn(c, 0, y); y += size + spacing; });
        } else if (slant) {
          ctx.textAlign = 'center';
          let x = o.align === 'left' || o.align === 'right' ? 0 : -w / 2;
          chars.forEach((c, i) => {
            ctx.save();
            ctx.translate(x + widths[i] / 2, 0);
            ctx.transform(1, 0, -slant, 1, 0, 0);
            fn(c, 0, 0);
            ctx.restore();
            x += widths[i] + spacing;
          });
        } else {
          ctx.textAlign = 'left';
          let x = o.align === 'left' || o.align === 'right' ? 0 : -w / 2;
          chars.forEach((c, i) => { fn(c, x, 0); x += widths[i] + spacing; });
        }
      });
    }
    if (vcurve) {
      const sag = (hh / Math.abs(vcurve)) * (1 - Math.cos(Math.abs(vcurve) / 2));
      w += sag;
      cxOff = -Math.sign(vcurve) * sag / 2;
    }
    ctx.restore();
    return { w, h: hh, cy: cyOff, cx: cxOff };
  }
  /** 文字の当たりの四角の真ん中（弧の文字は、ふくらみの分ずらす。ずれは文字の向きに回す） */
  function labelBoxCenter(lb, box) {
    const ox = (box && box.cx) || 0;
    const oy = (box && box.cy) || 0;
    const a = (lb.rotation || 0) * Math.PI / 180;
    return [lb.x + ox * Math.cos(a) - oy * Math.sin(a), lb.y + ox * Math.sin(a) + oy * Math.cos(a)];
  }

  // ───── 凡例 ─────
  // 町・建物は大事な順に。ここにないもの（山・木・海の飾り）は凡例に出さない
  const LEGEND_STAMPS = ['castle', 'jcastle', 'city', 'town', 'village', 'jvillage', 'port', 'fort', 'tower', 'temple', 'church', 'shrine', 'pagoda', 'torii', 'lighthouse', 'windmill', 'farm', 'camp', 'bridge',
    'market', 'monastery', 'arena', 'mine', 'graveyard', 'ruins', 'cave', 'stones', 'crystal', 'obelisk', 'portal', 'giant-tree', 'dragon', 'battlefield', 'skull',
    'volcano', 'waterfall', 'oasis', 'whirlpool', 'serpent', 'kraken', 'whale'];
  const LEGEND_LINES = ['highway', 'road', 'trail', 'rail', 'river', 'wall', 'border', 'route'];
  /** 地図で使っているものから、凡例の行を作る */
  function legendRows() {
    const m = viewMap();
    const rows = [];
    const usedA = new Set(m.stamps.map((s) => s.a));
    LEGEND_STAMPS.forEach((a) => { if (usedA.has(a) && AS.BY_ID[a]) rows.push({ kind: 'stamp', a, label: AS.BY_ID[a].label }); });
    m.stamps.forEach((s) => { if (/^sym-/.test(s.a) && AS.BY_ID[s.a] && !rows.some((r) => r.a === s.a)) rows.push({ kind: 'stamp', a: s.a, label: AS.BY_ID[s.a].label }); });
    const usedL = new Set(m.lines.map((l) => (l.kind === 'stream' ? 'river' : l.kind)));
    LEGEND_LINES.forEach((k) => { if (usedL.has(k)) rows.push({ kind: 'line', line: k, label: (PATH_KINDS[k] || {}).label || k }); });
    if (m.style.journey && storyJourney().length > 1) rows.push({ kind: 'journey', label: '物語の足どり' });
    if (m.style.history && historyEvents().length) rows.push({ kind: 'history', label: '年表の出来事（番号は年表の順）' });
    if (M.reach && M.reach.levels && M.reach.origin) rows.push({ kind: 'reach', color: M.reach.color, label: `${stampName(M.reach.origin) || 'ここ'}から${reachTravel(M.reach).t.label}で${M.reach.levels.map((L) => fmtReach(L, M.reach.sp)).join('・')}` });
    // 国・領域（名前のあるものを、色つきで）
    const seen = new Set();
    m.areas.forEach((ar) => {
      const key = ar.group || ar.id;
      if (!ar.name || habitatOf(ar) || seen.has(key) || seen.size >= 10) return;
      seen.add(key);
      rows.push({ kind: 'area', color: ar.color, label: ar.name });
    });
    // 生き物のすみか（網かけ）
    const seenC = new Set();
    m.areas.forEach((ar) => {
      const e = habitatOf(ar);
      if (!e || seenC.has(e.id) || seenC.size >= 8) return;
      seenC.add(e.id);
      rows.push({ kind: 'habitat', color: ar.color, label: (e.name || '生物') + 'のすみか' });
    });
    return rows;
  }
  /** 凡例を描き、その外枠を返す（経緯線の度数を重ねないため） */
  function drawLegend(ctx, pl) {
    const rows = legendRows();
    if (!rows.length) return null;
    const u = Math.max(1, Math.min(2, M.W / 1100)); // 大きな地図では少し大きく
    const fs = 11 * u;
    const rowH = 19 * u;
    const icon = 26 * u;
    const pad = 10 * u;
    const ink = inkOf(pl);
    ctx.save();
    ctx.font = `500 ${fs}px "Noto Serif JP", "Hiragino Mincho ProN", serif`;
    const textW = Math.max(ctx.measureText('凡例').width * 1.3, ...rows.map((r) => ctx.measureText(r.label).width));
    const bw = pad * 2 + icon + 8 * u + textW;
    const bh = pad * 2 + 18 * u + rows.length * rowH;
    const pos = M.map.style.legendPos || 'br';
    const margin = 22;
    const bx = pos[1] === 'r' ? M.W - margin - bw : margin;
    const by = pos[0] === 'b' ? M.Hpx - margin - bh - (pos === 'bl' && M.map.style.scale ? 40 : 0) : margin + (pos === 'tl' || pos === 'tr' ? 0 : 0);
    // 枠
    ctx.fillStyle = pl === E.PALETTES.night ? 'rgba(20,24,30,0.86)' : 'rgba(251,246,234,0.92)';
    ctx.strokeStyle = hexA(ink.length === 7 ? ink : '#3a2e24', 0.85);
    ctx.lineWidth = 1.2 * u;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 4 * u); else ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.stroke();
    ctx.strokeRect(bx + 3 * u, by + 3 * u, bw - 6 * u, bh - 6 * u);
    ctx.fillStyle = pl.ink;
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${fs * 1.15}px "Shippori Mincho", "Noto Serif JP", serif`;
    ctx.textAlign = 'center';
    ctx.fillText('凡　例', bx + bw / 2, by + pad + 7 * u);
    ctx.textAlign = 'left';
    ctx.font = `500 ${fs}px "Noto Serif JP", "Hiragino Mincho ProN", serif`;
    rows.forEach((r, i) => {
      const cy = by + pad + 18 * u + i * rowH + rowH / 2;
      const ix = bx + pad;
      if (r.kind === 'stamp') {
        const sp = AS.sprite(r.a, 0, palKey());
        const k = Math.min(icon / sp.w, (rowH * 1.05) / sp.h);
        ctx.drawImage(sp.canvas, ix + (icon - sp.w * k) / 2, cy - (sp.h * k) / 2, sp.w * k, sp.h * k);
      } else if (r.kind === 'line') {
        ctx.save();
        // 明るい色の道（白い点線）は、淡い下地では見えないので、陸の色の小さな帯の上に描く
        if (pl.roadStyle === 'light' && ROAD_KINDS.includes(r.line)) {
          const lc = pl.ramp[1][1];
          ctx.fillStyle = `rgb(${lc[0]},${lc[1]},${lc[2]})`;
          ctx.fillRect(ix - 1 * u, cy - 5 * u, icon + 2 * u, 10 * u);
        }
        drawPath(ctx, { id: 'legend-' + r.line, kind: r.line, points: [[ix + 1 * u, cy], [ix + icon - 1 * u, cy]], w: r.line === 'river' ? 0.8 * u : u, wobble: 0 }, pl);
        ctx.restore();
      } else if (r.kind === 'journey') {
        ctx.save();
        ctx.strokeStyle = pl === E.PALETTES.night ? '#ff9a86' : '#9b2d24';
        ctx.lineWidth = 1.8 * u;
        ctx.setLineDash([5 * u, 3.5 * u]);
        ctx.beginPath();
        ctx.moveTo(ix + 1 * u, cy + 3 * u);
        ctx.quadraticCurveTo(ix + icon / 2, cy - 6 * u, ix + icon - 1 * u, cy + 3 * u);
        ctx.stroke();
        ctx.restore();
      } else if (r.kind === 'history') {
        const dark = pl === E.PALETTES.night;
        const x0 = ix + 4 * u; const y0 = cy - 7 * u; const dW = icon - 8 * u; const dH = 14 * u;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x0, y0); ctx.lineTo(x0 + dW, y0); ctx.lineTo(x0 + dW - 4 * u, y0 + dH / 2); ctx.lineTo(x0 + dW, y0 + dH); ctx.lineTo(x0, y0 + dH); ctx.closePath();
        ctx.fillStyle = dark ? '#3a2c12' : '#f4e2b0'; ctx.fill();
        ctx.strokeStyle = dark ? '#f0d79a' : '#5a3d12'; ctx.lineWidth = 1.1 * u; ctx.stroke();
        ctx.fillStyle = dark ? '#f0d79a' : '#5a3d12'; ctx.textAlign = 'center'; ctx.font = `700 ${9 * u}px serif`;
        ctx.fillText('1', x0 + (dW - 4 * u) / 2, cy + 0.5 * u);
        ctx.restore();
      } else if (r.kind === 'reach') {
        const c = r.color;
        ctx.save();
        [0.1, 0.18, 0.3].forEach((a, k) => {
          ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${a})`;
          ctx.beginPath();
          ctx.ellipse(ix + icon / 2, cy, (icon / 2 - 1 * u) * (1 - k * 0.3), 6.5 * u * (1 - k * 0.3), 0, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.setLineDash([3 * u, 2 * u]);
        ctx.strokeStyle = `rgba(${c[0]},${c[1]},${c[2]},0.9)`;
        ctx.lineWidth = 1.1 * u;
        ctx.beginPath();
        ctx.ellipse(ix + icon / 2, cy, icon / 2 - 1 * u, 6.5 * u, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (r.kind === 'habitat') {
        ctx.save();
        ctx.beginPath();
        ctx.rect(ix + 3 * u, cy - 6 * u, icon - 6 * u, 12 * u);
        ctx.fillStyle = hexA(r.color, 0.12);
        ctx.fill();
        ctx.clip();
        ctx.strokeStyle = hexA(r.color, 0.8);
        ctx.lineWidth = 1 * u;
        ctx.beginPath();
        for (let t = -12 * u; t < icon; t += 4 * u) { ctx.moveTo(ix + t, cy + 6 * u); ctx.lineTo(ix + t + 12 * u, cy - 6 * u); }
        ctx.stroke();
        ctx.restore();
        ctx.save();
        ctx.setLineDash([0.01, 3 * u]);
        ctx.lineCap = 'round';
        ctx.lineWidth = 2 * u;
        ctx.strokeStyle = hexA(r.color, 0.9);
        ctx.strokeRect(ix + 3 * u, cy - 6 * u, icon - 6 * u, 12 * u);
        ctx.restore();
      } else {
        ctx.fillStyle = hexA(r.color, 0.45);
        ctx.strokeStyle = hexA(r.color, 0.9);
        ctx.lineWidth = 1.2 * u;
        ctx.fillRect(ix + 3 * u, cy - 6 * u, icon - 6 * u, 12 * u);
        ctx.strokeRect(ix + 3 * u, cy - 6 * u, icon - 6 * u, 12 * u);
      }
      ctx.fillStyle = pl.ink;
      ctx.fillText(r.label, ix + icon + 8 * u, cy + 0.5 * u);
    });
    ctx.restore();
    return { x0: bx, y0: by, x1: bx + bw, y1: by + bh };
  }

  function drawScale(ctx, pl) {
    const m = M.map;
    const kmPerPx = (m.style.kmPerCell || 4) / m.cell;
    const u = Math.max(1, Math.min(2, M.W / 1100)); // 大きな地図では少し大きく
    const target = 150 * u * kmPerPx;
    const pow = Math.pow(10, Math.floor(Math.log10(target)));
    const nice = [1, 2, 2.5, 5, 10].map((k) => k * pow).reverse().find((v) => v <= target) || pow;
    const len = nice / kmPerPx;
    const n = 4;
    const x = 26 * u;
    const y = M.Hpx - 30 * u;
    const bh = 5 * u;
    const ink = inkOf(pl);
    const fmt = (v) => (nice >= 1 ? String(Math.round(v * 100) / 100) : String(Math.round(v * 1000)));
    ctx.save();
    // 下地（淡い紙の帯と細い枠）
    ctx.fillStyle = pl.halo;
    ctx.strokeStyle = hexA(ink, 0.5);
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.rect(x - 10 * u, y - 18 * u, len + 44 * u, 34 * u);
    ctx.fill();
    ctx.stroke();
    // 目盛りの帯：白と色を交互に。上下に細い線
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 ? '#fbf7ee' : (pl.roadStyle === 'light' ? '#7a2a22' : ink);
      ctx.fillRect(x + (len / n) * i, y, len / n, bh);
    }
    ctx.strokeStyle = ink;
    ctx.lineWidth = 0.8;
    ctx.strokeRect(x, y, len, bh);
    ctx.lineWidth = 0.5;
    for (let i = 0; i <= n; i++) {
      const tx = x + (len / n) * i;
      ctx.beginPath();
      ctx.moveTo(tx, y - 2.5 * u);
      ctx.lineTo(tx, y + bh + 1.5 * u);
      ctx.stroke();
    }
    ctx.restore();
    for (let i = 0; i <= n; i += (n === 4 ? 2 : 1)) {
      drawText(ctx, fmt((nice / n) * i), x + (len / n) * i, y - 9 * u, { size: 9.5 * u, color: pl.ink, weight: 500 });
    }
    drawText(ctx, nice >= 1 ? 'km' : 'm', 0, 0, { size: 9.5 * u, color: pl.ink, align: 'left', x: x + len + 6 * u, y: y + bh / 2 });
    return { x0: x - 10 * u, y0: y - 18 * u, x1: x + len + 34 * u, y1: y + 16 * u };
  }

  function drawTitle(ctx, name, kind, pl) {
    const size = 26;
    ensureFont('brush', 400);
    ctx.save();
    ctx.font = `400 ${size}px ${FONTS.brush.family}`;
    const chars = Array.from(name);
    const tw = chars.reduce((a, c) => a + ctx.measureText(c).width, 0) + size * 0.15 * (chars.length - 1);
    ctx.restore();
    const cx = M.W / 2;
    const cy = 36;
    if (kind === 'banner') {
      const w = tw + 70;
      const hgt = 40;
      const x0 = cx - w / 2;
      const x1 = cx + w / 2;
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#3a2e24';
      ctx.lineWidth = 1.3;
      [-1, 1].forEach((dir) => {
        const xe = dir < 0 ? x0 + 8 : x1 - 8;
        ctx.beginPath();
        ctx.moveTo(xe, cy - hgt / 2 + 8);
        ctx.lineTo(xe + dir * 30, cy - hgt / 2 + 8);
        ctx.lineTo(xe + dir * 20, cy + 4);
        ctx.lineTo(xe + dir * 30, cy + hgt / 2 + 8);
        ctx.lineTo(xe, cy + hgt / 2 + 8);
        ctx.closePath();
        ctx.fillStyle = '#d9c9a2';
        ctx.fill();
        ctx.stroke();
      });
      ctx.beginPath();
      ctx.moveTo(x0, cy - hgt / 2);
      ctx.quadraticCurveTo(cx, cy - hgt / 2 - 8, x1, cy - hgt / 2);
      ctx.lineTo(x1, cy + hgt / 2);
      ctx.quadraticCurveTo(cx, cy + hgt / 2 - 8, x0, cy + hgt / 2);
      ctx.closePath();
      ctx.fillStyle = '#f1e6c8';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      drawText(ctx, name, cx, cy - 3, { size, weight: 400, color: '#3a2e24', spacing: 0.15, font: 'brush' });
      return { x0: x0 - 24, x1: x1 + 24, y0: cy - hgt / 2 - 10, y1: cy + hgt / 2 + 10 };
    } else if (kind === 'plaque') {
      // 額：二重線の長方形に、角を少し切り落とした飾り
      const w = tw + 64;
      const hgt = 44;
      const x0 = cx - w / 2;
      const y0 = cy - hgt / 2 - 2;
      const cut = 7;
      const plate = (inset) => {
        const ax = x0 + inset;
        const ay = y0 + inset;
        const bx = x0 + w - inset;
        const by = y0 + hgt - inset;
        const c = Math.max(2, cut - inset * 0.6);
        ctx.beginPath();
        ctx.moveTo(ax + c, ay); ctx.lineTo(bx - c, ay); ctx.lineTo(bx, ay + c); ctx.lineTo(bx, by - c); ctx.lineTo(bx - c, by);
        ctx.lineTo(ax + c, by); ctx.lineTo(ax, by - c); ctx.lineTo(ax, ay + c); ctx.closePath();
      };
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.25)';
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 2;
      plate(0);
      ctx.fillStyle = '#efe4c8';
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.strokeStyle = '#3a2e24';
      ctx.lineWidth = 1.6;
      plate(0);
      ctx.stroke();
      ctx.lineWidth = 0.6;
      plate(4);
      ctx.stroke();
      // 左右の小さな菱形
      [x0 + 10, x0 + w - 10].forEach((dx) => {
        ctx.beginPath();
        ctx.moveTo(dx, cy - 5); ctx.lineTo(dx + 3, cy - 2); ctx.lineTo(dx, cy + 1); ctx.lineTo(dx - 3, cy - 2); ctx.closePath();
        ctx.fillStyle = '#3a2e24';
        ctx.fill();
      });
      ctx.restore();
      drawText(ctx, name, cx, cy - 2, { size, weight: 400, color: '#3a2e24', spacing: 0.15, font: 'brush' });
      return { x0: x0 - 2, x1: x0 + w + 2, y0: y0 - 2, y1: y0 + hgt + 8 };
    }
    drawText(ctx, name, cx, cy, { size, weight: 400, color: pl.ink, spacing: 0.15, halo: pl.halo, font: 'brush' });
    return { x0: cx - tw / 2 - 6, x1: cx + tw / 2 + 6, y0: cy - size * 0.75, y1: cy + size * 0.75 };
  }

  function drawFrame(ctx, kind, pl) {
    if (kind === 'none') return;
    const ink = pl.ink === '#f2ead8' ? '#d8ccb4' : pl.ink;
    ctx.save();
    ctx.strokeStyle = ink;
    if (kind === 'ornate') {
      // 古地図の額縁：紙の色の帯に、白黒交互の目盛り・細かい目盛り・四隅の星の飾り
      const b = 16;
      const paper = '#eee2c4';
      ctx.fillStyle = paper;
      ctx.fillRect(0, 0, M.W, b);
      ctx.fillRect(0, M.Hpx - b, M.W, b);
      ctx.fillRect(0, 0, b, M.Hpx);
      ctx.fillRect(M.W - b, 0, b, M.Hpx);
      // 白黒交互の目盛り（外側の帯）
      ctx.fillStyle = ink;
      const seg = 30;
      for (let x = b, i = 0; x < M.W - b; x += seg, i++) {
        if (i % 2) continue;
        ctx.fillRect(x, 4, Math.min(seg, M.W - b - x), 3.5);
        ctx.fillRect(x, M.Hpx - 7.5, Math.min(seg, M.W - b - x), 3.5);
      }
      for (let y = b, i = 0; y < M.Hpx - b; y += seg, i++) {
        if (i % 2) continue;
        ctx.fillRect(4, y, 3.5, Math.min(seg, M.Hpx - b - y));
        ctx.fillRect(M.W - 7.5, y, 3.5, Math.min(seg, M.Hpx - b - y));
      }
      // 細かい目盛り（内側の縁）
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      for (let x = b, i = 0; x <= M.W - b; x += seg / 5, i++) {
        const L = i % 5 === 0 ? 4 : 2;
        ctx.moveTo(x, b); ctx.lineTo(x, b - L);
        ctx.moveTo(x, M.Hpx - b); ctx.lineTo(x, M.Hpx - b + L);
      }
      for (let y = b, i = 0; y <= M.Hpx - b; y += seg / 5, i++) {
        const L = i % 5 === 0 ? 4 : 2;
        ctx.moveTo(b, y); ctx.lineTo(b - L, y);
        ctx.moveTo(M.W - b, y); ctx.lineTo(M.W - b + L, y);
      }
      ctx.stroke();
      ctx.lineWidth = 1.8;
      ctx.strokeRect(1, 1, M.W - 2, M.Hpx - 2);
      ctx.lineWidth = 1.2;
      ctx.strokeRect(b, b, M.W - b * 2, M.Hpx - b * 2);
      ctx.lineWidth = 0.5;
      ctx.strokeRect(3, 3, M.W - 6, M.Hpx - 6);
      ctx.strokeRect(8.5, 8.5, M.W - 17, M.Hpx - 17);
      ctx.strokeRect(b + 2.5, b + 2.5, M.W - b * 2 - 5, M.Hpx - b * 2 - 5);
      // 四隅：四角に、4つの角のある星
      [[0, 0], [M.W - b, 0], [0, M.Hpx - b], [M.W - b, M.Hpx - b]].forEach(([x, y]) => {
        ctx.fillStyle = paper;
        ctx.fillRect(x, y, b, b);
        ctx.lineWidth = 0.8;
        ctx.strokeRect(x + 1.5, y + 1.5, b - 3, b - 3);
        const cx = x + b / 2;
        const cy = y + b / 2;
        const r = b * 0.36;
        ctx.beginPath();
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2 - Math.PI / 2;
          const rr = k % 2 ? r * 0.32 : r;
          const px = cx + Math.cos(ang) * rr;
          const py = cy + Math.sin(ang) * rr;
          if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = ink;
        ctx.fill();
      });
    } else {
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, M.W - 2, M.Hpx - 2);
      ctx.lineWidth = 0.7;
      ctx.strokeRect(5, 5, M.W - 10, M.Hpx - 10);
    }
    ctx.restore();
  }

  // ───── 選んだ素材・文字の、大きさと向きの取っ手 ─────
  /** 1つだけ選んでいる素材・文字の外枠（回転を含む）と取っ手の位置（ワールド座標） */
  function transformBox() {
    if (M.sel.length !== 1) return null;
    const { k, obj } = selObjs()[0] || {};
    if (!obj || (k !== 'stamp' && k !== 'label') || layerLocked(layerOf(k))) return null;
    let cx; let cy; let x0; let y0; let x1; let y1; let deg;
    if (k === 'stamp') {
      const sp = AS.sprite(obj.a, obj.v, palKey(), 1, obj.tint);
      cx = obj.x; cy = obj.y; deg = obj.r || 0;
      x0 = obj.f ? -(sp.x0 + sp.w) * obj.s : sp.x0 * obj.s;
      x1 = obj.f ? -sp.x0 * obj.s : (sp.x0 + sp.w) * obj.s;
      y0 = sp.y0 * obj.s; y1 = (sp.y0 + sp.h) * obj.s;
    } else {
      const box = M.labelBoxes.get(obj.id);
      if (!box) return null;
      [cx, cy] = labelBoxCenter(obj, box); deg = obj.rotation || 0;
      x0 = -box.w / 2; x1 = box.w / 2; y0 = -box.h / 2; y1 = box.h / 2;
    }
    const z = M.zoom;
    const pad = 3 / z;
    x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const a = deg * Math.PI / 180;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const tw = (lx, ly) => [cx + lx * ca - ly * sa, cy + lx * sa + ly * ca];
    return {
      k, obj, cx, cy, deg,
      corners: [tw(x0, y0), tw(x1, y0), tw(x1, y1), tw(x0, y1)],
      rot: tw((x0 + x1) / 2, y0 - 22 / z),
      rotBase: tw((x0 + x1) / 2, y0),
    };
  }

  /** 取っ手（大きさ・向き）を、動かさずに押しただけのとき：そこに素材があれば、その素材を選ぶ。
   *  指で押す取っ手は大きく取ってあるので、選んだ文字の取っ手が、文字の下の素材に重なることがある（同じ所をもう一度押すと下の素材を選べる、のとそろえる） */
  function tapUnderHandle(w) {
    const st = hitTest(w.x, w.y, true);
    if (!st || st.k !== 'stamp') return;
    if (M.sel.length === 1 && M.sel[0].k === 'stamp' && M.sel[0].id === st.id) return;
    M.sel = [{ k: 'stamp', id: st.id }];
    M.vertex = null;
    renderInspector();
    if (NS.Shape.drawers()) { setSheet(true); keepAboveSheet(w.y, w.x); }
  }

  /** 取っ手の上か（touch は少し広め） */
  function handleAt(w, touch) {
    const tb = transformBox();
    if (!tb) return null;
    const tol = (touch ? 16 : 8) / M.zoom;
    // 指では、取っ手の周りを広く取る。ただし小さな物では、取っ手の輪が物の真ん中まで届くので、
    // 物の真ん中より取っ手に近い所を押したときだけ取っ手にする（真ん中を押してなぞれば、物を動かせるように）
    const dc = Math.hypot(w.x - (tb.corners[0][0] + tb.corners[2][0]) / 2, w.y - (tb.corners[0][1] + tb.corners[2][1]) / 2); // 枠の真ん中から
    const near = (p) => { const d = Math.hypot(w.x - p[0], w.y - p[1]); return d <= tol && (!touch || d < dc); };
    if (near(tb.rot)) return { kind: 'rotate', tb };
    for (let i = 0; i < 4; i++) {
      if (near(tb.corners[i])) return { kind: 'scale', tb, corner: i };
    }
    return null;
  }

  function drawHandles(ctx) {
    const tb = transformBox();
    if (!tb) return;
    const z = M.zoom;
    ctx.save();
    ctx.setLineDash([]);
    ctx.lineWidth = 1.4 / z;
    ctx.strokeStyle = '#2f6fed';
    ctx.beginPath();
    ctx.moveTo(tb.rotBase[0], tb.rotBase[1]);
    ctx.lineTo(tb.rot[0], tb.rot[1]);
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(tb.rot[0], tb.rot[1], 5 / z, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    tb.corners.forEach((c) => {
      ctx.fillStyle = '#fff';
      ctx.fillRect(c[0] - 4 / z, c[1] - 4 / z, 8 / z, 8 / z);
      ctx.strokeRect(c[0] - 4 / z, c[1] - 4 / z, 8 / z, 8 / z);
    });
    ctx.restore();
  }

  function drawOverlay(ctx) {
    const z = M.zoom;
    NAT.drawUnder(ctx); // 選んだ国の範囲を光らせる・なぞっている所の色
    ctx.save();
    ctx.lineWidth = 1.5 / z;
    selObjs().forEach(({ k, obj }) => {
      if (k === 'area' && M.sel.length === 1 && A.fixed(obj)) return; // 国は、範囲が光っているので、ふちの印や頂点は出さない
      ctx.strokeStyle = '#2f6fed';
      ctx.setLineDash([4 / z, 3 / z]);
      if (k === 'stamp') {
        const sp = AS.sprite(obj.a, obj.v, palKey(), 1, obj.tint);
        ctx.save();
        ctx.translate(obj.x, obj.y);
        if (obj.r) ctx.rotate(obj.r * Math.PI / 180);
        const bx = obj.f ? -(sp.x0 + sp.w) * obj.s : sp.x0 * obj.s;
        ctx.strokeRect(bx - 2 / z, sp.y0 * obj.s - 2 / z, sp.w * obj.s + 4 / z, sp.h * obj.s + 4 / z);
        ctx.restore();
      } else if (k === 'label') {
        const box = M.labelBoxes.get(obj.id);
        if (box) {
          ctx.save();
          const [bx, by] = labelBoxCenter(obj, box);
          ctx.translate(bx, by);
          ctx.rotate((obj.rotation || 0) * Math.PI / 180);
          ctx.strokeRect(-box.w / 2 - 4 / z, -box.h / 2 - 3 / z, box.w + 8 / z, box.h + 6 / z);
          ctx.restore();
        }
      } else {
        const pts = sampleSpline(obj.points, k === 'area', 4);
        ctx.beginPath();
        pts.forEach((pt, i) => (i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
        if (k === 'area') ctx.closePath();
        ctx.stroke();
        if (M.sel.length === 1 && obj.points.length <= 160) {
          ctx.setLineDash([]);
          obj.points.forEach((pt, i) => {
            ctx.fillStyle = M.vertex === i ? '#2f6fed' : '#fff';
            ctx.fillRect(pt[0] - 3.5 / z, pt[1] - 3.5 / z, 7 / z, 7 / z);
            ctx.strokeRect(pt[0] - 3.5 / z, pt[1] - 3.5 / z, 7 / z, 7 / z);
          });
        }
      }
    });
    ctx.setLineDash([]);
    if (!M.drag || M.drag.kind === 'scale' || M.drag.kind === 'rotate') drawHandles(ctx);
    if (M.drag && M.drag.kind === 'box') {
      const d = M.drag;
      const x = Math.min(d.start.x, d.end.x);
      const y = Math.min(d.start.y, d.end.y);
      ctx.fillStyle = 'rgba(47,111,237,0.08)';
      ctx.strokeStyle = '#2f6fed';
      ctx.fillRect(x, y, Math.abs(d.end.x - d.start.x), Math.abs(d.end.y - d.start.y));
      ctx.strokeRect(x, y, Math.abs(d.end.x - d.start.x), Math.abs(d.end.y - d.start.y));
    }
    const drafting = M.draft && M.draft.length ? M.draft.concat(M.hover ? [[M.hover.x, M.hover.y]] : []) : M.freehand && M.freehand.active ? M.freehand.pts : null;
    if (drafting) {
      ctx.setLineDash(M.freehand ? [] : [5 / z, 4 / z]);
      ctx.strokeStyle = PREF.tool === 'area' ? PREF.area.color : '#2f6fed';
      ctx.lineWidth = 2 / z;
      ctx.beginPath();
      drafting.forEach((pt, i) => (i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1])));
      if (PREF.tool === 'area' && drafting.length > 2) ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
      (M.draft || []).forEach((pt) => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(pt[0], pt[1], 3.5 / z, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); });
    }
    drawMeasure(ctx);
    if (M.drag && M.drag.kind === 'region') {
      const d = M.drag;
      const x = Math.min(d.start.x, d.end.x);
      const y = Math.min(d.start.y, d.end.y);
      const w2 = Math.abs(d.end.x - d.start.x);
      const h2 = Math.abs(d.end.y - d.start.y);
      ctx.save();
      // 囲んだ外側を暗く
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.rect(0, 0, M.W, M.Hpx);
      ctx.rect(x, y, w2, h2);
      ctx.fill('evenodd');
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2 / z;
      ctx.setLineDash([6 / z, 4 / z]);
      ctx.strokeRect(x, y, w2, h2);
      ctx.restore();
      const kmW = w2 / M.map.cell * (M.map.style.kmPerCell || 4);
      const kmH = h2 / M.map.cell * (M.map.style.kmPerCell || 4);
      if (w2 * z > 40) measureTag(ctx, [x + w2, y], `${fmtKm(kmW)} × ${fmtKm(kmH)}`, false);
    }
    if (M.hover && !M.space && !(M.drag && M.drag.kind === 'pan')) {
      const t = PREF.tool;
      // 輪の大きさは ringRect（変わった所だけ貼り直すときの範囲）と同じ
      const r = ringRadius();
      if (r) {
        ctx.strokeStyle = 'rgba(20,20,20,0.75)';
        ctx.lineWidth = 1.2 / z;
        ctx.beginPath(); ctx.arc(M.hover.x, M.hover.y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath(); ctx.arc(M.hover.x, M.hover.y, r + 1.2 / z, 0, Math.PI * 2); ctx.stroke();
      }
      if (t === 'stamp' && !M.drag) {
        const a = AS.BY_ID[PREF.stamp.a];
        if (a) {
          const sp = AS.sprite(a.id, 0, palKey());
          ctx.save();
          ctx.globalAlpha = 0.6;
          ctx.translate(M.hover.x, M.hover.y);
          if (PREF.stamp.r) ctx.rotate(PREF.stamp.r * Math.PI / 180);
          ctx.scale(PREF.stamp.s * natScale(a.id), PREF.stamp.s * natScale(a.id));
          ctx.drawImage(sp.canvas, sp.x0, sp.y0, sp.w, sp.h);
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  /** 距離を測っている線と、合計の道のり */
  function drawMeasure(ctx) {
    const z = M.zoom;
    const ms = M.measure;
    const d = M.drag && M.drag.kind === 'measure' && M.drag.active ? M.drag : null;
    let pts = ms ? ms.pts.slice() : [];
    if (d) pts = (ms && !ms.done ? pts : []).concat(d.pts);
    else if (ms && !ms.done && M.hover && PREF.tool === 'measure') pts.push([M.hover.x, M.hover.y]);
    if (!pts.length) return;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const line = () => { ctx.beginPath(); pts.forEach((pt, i) => (i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1]))); ctx.stroke(); };
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 5 / z;
    line();
    ctx.strokeStyle = '#c4382a';
    ctx.lineWidth = 2.2 / z;
    ctx.setLineDash([7 / z, 5 / z]);
    line();
    ctx.setLineDash([]);
    // 打った点と、途中までの距離
    let acc = 0;
    const fixed = ms ? ms.pts : [];
    fixed.forEach((pt, i) => {
      if (i) acc += kmBetween(fixed[i - 1], pt);
      ctx.fillStyle = i === 0 ? '#c4382a' : '#fff';
      ctx.strokeStyle = '#c4382a';
      ctx.lineWidth = 1.6 / z;
      ctx.beginPath();
      ctx.arc(pt[0], pt[1], (i === 0 ? 4.5 : 3.5) / z, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (i && i < fixed.length - 1 && fixed.length <= 12) measureTag(ctx, pt, fmtKm(acc), true);
    });
    if (pts.length >= 2) {
      const info = routeInfo(pts);
      const trip = info.landKm < 0.5 ? TRAVEL[3].label + fmtTrip(info.km, TRAVEL[3]) : TRAVEL[0].label + fmtTrip(info.eff, TRAVEL[0]);
      measureTag(ctx, pts[pts.length - 1], fmtKm(info.km) + '・' + trip, false);
    }
    ctx.restore();
  }
  function measureTag(ctx, pt, text, small) {
    const z = M.zoom;
    const fs = (small ? 10 : 12.5) / z;
    ctx.save();
    ctx.font = `${small ? 500 : 700} ${fs}px "Noto Sans JP", "Hiragino Sans", sans-serif`;
    const w = ctx.measureText(text).width;
    const pad = 5 / z;
    // 画面の右端からはみ出すときは、点の左側に出す
    const viewRight = (M.cw - M.ox) / z;
    const x = pt[0] + 9 / z + w + pad * 2 > viewRight - 4 / z ? pt[0] - 9 / z - w - pad * 2 : pt[0] + 9 / z;
    const y = pt[1] - (small ? 8 : 14) / z;
    ctx.fillStyle = small ? 'rgba(255,255,255,0.88)' : '#c4382a';
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1 / z;
    const hgt = fs + pad * 1.4;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y - hgt / 2, w + pad * 2, hgt, 4 / z); else ctx.rect(x, y - hgt / 2, w + pad * 2, hgt);
    ctx.fill();
    if (small) ctx.stroke();
    ctx.fillStyle = small ? '#7a2219' : '#fff';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + pad, y + fs * 0.05);
    ctx.restore();
  }

  // ───── 書き出し ─────
  function exportDialog() {
    // 長い辺の画素数から倍率を決める（印刷：300dpi で A4 は 3508px、A3 は 4961px）
    const long = Math.max(M.W, M.Hpx);
    const opts = [
      ['1', 1, '1倍（画面用）'], ['2', 2, '2倍'], ['3', 3, '3倍'], ['4', 4, '4倍'],
      ['a4', 3508 / long, '印刷：A4（300dpi）'], ['a3', 4961 / long, '印刷：A3（300dpi）'],
    ];
    const sizeLabel = (k) => `${Math.round(M.W * k).toLocaleString('ja-JP')}×${Math.round(M.Hpx * k).toLocaleString('ja-JP')}px`;
    const sel = h('select', { class: 'input', 'aria-label': '大きさ' }, opts.map(([v, k, l]) => h('option', { value: v, selected: v === '2' }, `${l}　${sizeLabel(k)}`)));
    const fmt = h('select', { class: 'input', 'aria-label': '形式' },
      h('option', { value: 'png' }, 'PNG（きれい・ファイルは大きめ）'), h('option', { value: 'jpeg' }, 'JPEG（ファイルが小さい・投稿や共有向け）'));
    const warn = h('p', { class: 'small muted' });
    const upd = () => {
      const k = opts.find(([v]) => v === sel.value)[1];
      const px = M.W * k * M.Hpx * k;
      warn.textContent = px > 16e6 ? 'とても大きな画像です。保存に時間がかかり、スマートフォンでは失敗することがあります（そのときは小さい大きさを選んでください）。' : '大きいほどきれいですが、保存に時間がかかります。';
    };
    sel.addEventListener('change', upd);
    upd();
    UI.modal({
      title: '地図を画像で保存',
      body: h('div', { class: 'stack' }, h('div', { class: 'grid-2' }, UI.field('大きさ', sel), UI.field('形式', fmt)), warn,
        h('p', { class: 'muted small' }, '隠しているレイヤーは、画像に入りません。枠・題名・縮尺・凡例は「地図の設定」で選べます。印刷するときは、用紙の向きを地図に合わせてください。')),
      actions: [{ label: 'キャンセル', ghost: true }, { label: '保存する', primary: true, onClick: () => { exportPng(opts.find(([v]) => v === sel.value)[1], fmt.value); } }],
    });
  }

  async function exportPng(scale, type) {
    type = type === 'jpeg' ? 'jpeg' : 'png';
    const iw = Math.round(M.W * scale);
    const ih = Math.round(M.Hpx * scale);
    const base = document.createElement('canvas');
    base.width = iw;
    base.height = ih;
    const bctx = base.getContext('2d');
    const img = bctx.createImageData(iw, ih);
    const mask = document.createElement('canvas');
    mask.width = iw;
    mask.height = ih;
    const mctx = mask.getContext('2d');
    const mimg = mctx.createImageData(iw, ih);
    M.progress.hidden = false;
    M.exporting = true;
    for (let y = 0; y < ih; y += 48) {
      E.renderTerrain(M.map, M.H, M.B, img, 0, y, iw, Math.min(ih, y + 48), scale, mimg);
      if (y % 240 === 0) {
        M.progress.textContent = NS.UI.tf('画像を作っています… {p}%', { p: Math.round((y / ih) * 100) });
        await new Promise((r) => setTimeout(r, 0));
        if (!M) return;
      }
    }
    bctx.putImageData(img, 0, 0);
    // 貼った地図の画像（隠しているときと、「地形」の層を隠しているときは入れない）
    if (M.photoImg && PHOTO.isOn(M.map) && !layerHidden('terrain')) {
      bctx.save();
      bctx.setTransform(scale, 0, 0, scale, 0, 0);
      PHOTO.paint(bctx, M.map, M.photoImg);
      bctx.restore();
    }
    mctx.putImageData(mimg, 0, 0);
    const c = document.createElement('canvas');
    c.width = iw;
    c.height = ih;
    const ctx = c.getContext('2d');
    renderMap(ctx, { scale, tx: 0, ty: 0, w: iw, h: ih, editing: false }, { base, mask });
    // 色調（地図全体のフィルター）を画素にかける（帯に分けて）
    const grade = M.map.style && M.map.style.grade;
    if (grade && !E.gradeIsNone(grade)) {
      for (let y = 0; y < ih; y += 512) {
        const hh = Math.min(512, ih - y);
        const im = ctx.getImageData(0, y, iw, hh);
        E.applyGrade(im.data, grade);
        ctx.putImageData(im, 0, y);
      }
    }
    M.exporting = false;
    M.progress.hidden = true;
    if (type === 'jpeg') {
      // JPEG は透明にできないので、下を紙の色で塗っておく
      const bg = document.createElement('canvas');
      bg.width = iw;
      bg.height = ih;
      const g = bg.getContext('2d');
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, iw, ih);
      g.drawImage(c, 0, 0);
      bg.toBlob((blob) => {
        if (!blob) { toast('保存できませんでした（画像が大きすぎる可能性があります）', 'error'); return; }
        UI.download(UI.safeFilename(M.map.name) + '.jpg', blob);
        toast('画像（JPEG）を保存しました');
      }, 'image/jpeg', 0.92);
      return;
    }
    c.toBlob((blob) => {
      if (!blob) { toast('保存できませんでした（画像が大きすぎる可能性があります）', 'error'); return; }
      UI.download(UI.safeFilename(M.map.name) + '.png', blob);
      toast('画像（PNG）を保存しました');
    }, 'image/png');
  }

  // ───── パネル ─────
  function renderInspector(focusName) {
    if (!M || !M.inspector) return;
    ZOOM.pane(aboutWhole(), () => buildInspector(focusName));
  }
  /** 「詳細」に出すのが、地図全体のこと（国・領域、地名、地図の設定）か、選んだ国や川・国境か（くわしい地図を見せている間も、もとの地図の中身で作る） */
  function aboutWhole() {
    if (!M.sel.length) return !!inspTab();
    const [o, more] = selObjs();
    return !!o && !more && (o.k === 'area' || (o.k === 'label' && !!NAT.keyOfLabel(o.obj)) || ZOOM.fixed(o));
  }
  function buildInspector(focusName) {
    const box = M.inspector;
    if (M.sel.length || !inspTab()) sheetTall(false);
    clear(box);
    // スマートフォン：下の「詳細」は、ふだんは低く出して地図を広く見せ、「大きくする」で高くする
    // （Apple HIG「Sheets」：In an iPhone app, consider supporting the medium detent to allow progressive disclosure of the sheet's content.）
    box.classList.toggle('sheet-full', !!M.sheetFull);
    const grow = btn(M.sheetFull ? '小さくする' : '大きくする', {
      ghost: true, small: true, class: 'sheet-grow', title: '「詳細」の高さを変える（地図を広く見る／設定を全部見る）',
      onClick: () => { M.sheetFull = !M.sheetFull; M.sheetAuto = false; box.classList.toggle('sheet-full', M.sheetFull); grow.querySelector('span').textContent = M.sheetFull ? '小さくする' : '大きくする'; grow.setAttribute('aria-expanded', M.sheetFull ? 'true' : 'false'); setTimeout(refitForSheet, 0); },
    });
    grow.setAttribute('aria-expanded', M.sheetFull ? 'true' : 'false');
    box.appendChild(h('div', { class: 'sheet-handle' }, h('span', { class: 'small muted' }, '詳細'), grow, btn('', { icon: 'x', ghost: true, small: true, title: 'パネルを閉じる', onClick: closeSheet })));
    const items = selObjs();
    if (items.length) box.appendChild(selectionPane(items));
    else {
      // 到達圏を出したまま選択を外したときも、ここから消せるように
      if (M.reach && M.reach.origin) {
        box.appendChild(h('div', { class: 'reach-note row wrap' }, h('span', { class: 'small' }, `到達圏を表示中：${stampName(M.reach.origin) || 'ここ'}から${reachTravel(M.reach).t.label}`),
          btn('選ぶ', { small: true, ghost: true, onClick: () => { M.sel = [{ k: 'stamp', id: M.reach.stampId }]; renderInspector(); draw(true); } }),
          btn('消す', { small: true, ghost: true, icon: 'x', onClick: () => { M.reach = null; draw(); renderInspector(); } })));
      }
      const tab = inspTab();
      if (tab) {
        box.appendChild(h('div', { class: 'tabs insp-tabs', role: 'tablist', 'aria-label': '地図の詳細' }, INSP_TABS.map(([id, label]) => h('button', {
          type: 'button', class: 'tab' + (id === tab ? ' active' : ''), role: 'tab', 'aria-selected': String(id === tab), dataset: { tab: id },
          onclick: () => { PREF.tab = id; savePref(); sheetTall(true); renderInspector(); setTimeout(refitForSheet, 0); },
        }, label))));
        box.appendChild(tab === 'nation' ? section(null, ...NAT.tab()) : tab === 'place' ? placesPane() : mapPane());
      } else box.appendChild(toolPane());
    }
    const about = items.length ? NAT.litKey() || M.sel.map((q) => q.k + q.id).join() : inspTab() || PREF.tool + (PREF.tool === 'area' ? NAT.mode() + NAT.key : '');
    if (M.about !== about) { M.about = about; box.scrollTop = 0; }
    setTimeout(liftToast, 0);
    box.classList.toggle('sheet-tool', PREF.tool === 'area'); // 国の範囲を直すとき：直し方・直している国・筆の大きさが、いっしょに見える高さに
    if (box.parentElement) box.parentElement.classList.toggle('nat-on', !!box.querySelector('.nat-head, .nat-modes')); // 横向きの画面では、「詳細」に同じ説明が出ている間、地図の下の説明をしまう
    box.classList.toggle('sheet-ask', !!box.querySelector('.area-new, .nat-intro')); // 描いた領域の名前と、次に押すボタンが、いっしょに見える高さに
    if (focusName) {
      const f = box.querySelector('[data-focus]');
      if (f) setTimeout(() => { f.focus(); if (f.select) f.select(); }, 30);
    }
  }

  /** 「選択」「移動」で何も選んでいないときの「詳細」のタブ。ほかの道具を使っている・何かを選んでいるときは '' */
  const INSP_TABS = [['nation', '国・領域'], ['place', '地名'], ['map', '地図の設定']];
  function inspTab() {
    if (M.sel.length || (PREF.tool !== 'select' && PREF.tool !== 'pan')) return '';
    return INSP_TABS.some(([id]) => id === PREF.tab) ? PREF.tab : NAT.has() ? 'nation' : 'map';
  }

  function section(title, ...children) {
    return h('section', { class: 'insp-section' }, title ? h('h3', null, title) : null, ...children);
  }

  function range(value, min, max, step, onInput, fmt) {
    const out = h('span', { class: 'muted small range-out' }, fmt ? fmt(value) : value);
    const r = h('input', { type: 'range', class: 'range', min, max, step, value, oninput: (e) => { const v = parseFloat(e.target.value); out.textContent = fmt ? fmt(v) : v; onInput(v); } });
    return h('div', { class: 'row' }, r, out);
  }

  function assetGrid(ids, activeId, onPick) {
    const pk = palKey();
    return h('div', { class: 'asset-grid' }, ids.map((id) => {
      const a = AS.BY_ID[id];
      return h('button', {
        type: 'button', class: 'asset-btn' + (id === activeId ? ' active' : ''), title: a.label, 'aria-label': a.label,
        onclick: () => onPick(id),
      }, AS.thumb(id, pk, 40), h('span', null, a.label));
    }));
  }

  /**
   * 自分の素材：作者が読み込んだ画像を、地図の素材として置く（Inkarnate・Wonderdraft の自作素材のように）。
   * 背景は自動で抜く（残すこともできる）。地面に立つ絵か、平らに置く印かを選べる
   */
  function imageAssetsPane(pick) {
    const p = P();
    const box = h('div', { class: 'stack image-assets' });
    const ids = AS.syncImages(p.mapImages, onCreatureArt);
    const clearPref = () => UI.lsGet('tsuzuri.mapImgClear', true) !== false;
    const add = async (blob) => {
      if (!blob) return;
      const L = NS.Views.lore;
      if (!L || !L.artFromBlob) { toast('画像を読み込めませんでした', 'error'); return; }
      if ((p.mapImages || []).length >= 60) { toast('自分の素材は60個までです。使わないものを消してください', 'error'); return; }
      try {
        const res = await L.artFromBlob(blob, clearPref());
        if (res.src.length > 1200000) throw new Error('画像が大きすぎます（小さくしてから読み込んでください）');
        const name = String(blob.name || '素材').replace(/\.[a-z0-9]+$/i, '').slice(0, 40) || '素材';
        const item = { id: UI.uid('mi'), name, src: res.src, w: res.w, h: res.h, clear: !res.clear, flat: false };
        p.mapImages = (p.mapImages || []).concat([item]);
        NS.App.touch();
        AS.syncImages(p.mapImages, onCreatureArt);
        pick('img:' + item.id);
        toast(`「${name}」を自分の素材に加えました。地図をクリックして置けます`, 'success');
      } catch (e) {
        toast((e && e.message) || '画像を読み込めませんでした', 'error');
      }
    };
    box.appendChild(h('p', { class: 'small muted' }, '自分で描いた絵や紋章などの画像（PNG・JPEG・WebP）を、地図の素材として何度でも置けます。背景は自動で抜きます。'));
    box.appendChild(h('div', { class: 'row wrap' },
      btn('画像を読み込む', { icon: 'image', small: true, onClick: async () => add(await UI.pickFile('image/png,image/jpeg,image/webp')) }),
      h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: clearPref(), onchange: (e) => UI.lsSet('tsuzuri.mapImgClear', e.target.checked) }), '背景を自動で抜く')));
    if (!ids.length) {
      box.appendChild(h('p', { class: 'small muted' }, 'まだありません。画像をこの欄に落とすか、「画像を読み込む」を押してください。'));
    } else {
      box.appendChild(assetGrid(ids, PREF.stamp.a, pick));
      const cur = (p.mapImages || []).find((x) => 'img:' + x.id === PREF.stamp.a);
      if (cur) {
        const usedNow = () => p.maps.reduce((n, m) => n + m.stamps.filter((st) => st.a === 'img:' + cur.id).length, 0);
        const resync = () => { AS.syncImages(p.mapImages, onCreatureArt); NS.App.touch(); draw(); };
        box.appendChild(h('div', { class: 'stack image-asset-edit' },
          UI.field('名前', h('input', { class: 'input', type: 'text', value: cur.name, maxlength: 40, onchange: (e) => { cur.name = e.target.value.trim().slice(0, 40) || '素材'; resync(); renderInspector(); } })),
          h('label', { class: 'check small', title: '紋章・印・文字の飾りなどは、地面の影を付けずに、置いた所を真ん中にして描きます' },
            h('input', { type: 'checkbox', checked: !!cur.flat, onchange: (e) => { cur.flat = e.target.checked; resync(); } }), '平らに置く（紋章・印など。地面の影なし）'),
          btn('この素材を消す', { small: true, ghost: true, icon: 'trash', onClick: async () => {
            const used = usedNow();
            const ok = await UI.confirm(used ? `「${cur.name}」を消します。地図に置いた ${used} 個も消えます。` : `「${cur.name}」を消します。`, { okLabel: '消す', danger: true });
            if (!ok) return;
            pushUndo();
            p.maps.forEach((m) => { m.stamps = m.stamps.filter((st) => st.a !== 'img:' + cur.id); });
            p.mapImages = p.mapImages.filter((x) => x !== cur);
            AS.syncImages(p.mapImages, onCreatureArt);
            PREF.stamp.a = 'castle';
            commit();
            draw();
            renderInspector();
          } })));
      }
    }
    // 画像をこの欄に落として加える
    box.addEventListener('dragover', (ev) => { if (Array.from((ev.dataTransfer && ev.dataTransfer.types) || []).includes('Files')) { ev.preventDefault(); box.classList.add('drop'); } });
    box.addEventListener('dragleave', () => box.classList.remove('drop'));
    box.addEventListener('drop', (ev) => {
      box.classList.remove('drop');
      const f = Array.from((ev.dataTransfer && ev.dataTransfer.files) || []).find((x) => /^image\//.test(x.type));
      if (!f) return;
      ev.preventDefault();
      add(f);
    });
    return box;
  }

  /** 「消す」で消えない物の消し方：押すと、その道具に替わる */
  function eraseWays() {
    const way = (what, id, label, first) => {
      const t = TOOLS.find((x) => x.id === id);
      return h('li', null, h('span', null, what), btn(label, { icon: t.icon, small: true, onClick: () => { if (first) first(); setTool(id, true); } }));
    };
    return h('div', { class: 'erase-ways' },
      h('p', { class: 'small' }, h('b', null, 'ほかの物を消すとき')),
      h('ul', null,
        way('陸', 'water', '海・湖でなぞる'),
        way('海・湖', 'land', '陸でなぞる'),
        way('道・川・文字など', 'select', '選択して削除'),
        way('地面の色', 'ground', '草原でなぞる', () => { PREF.biome = 0; savePref(); })));
  }

  function toolPane() {
    const t = TOOLS.find((x) => x.id === PREF.tool) || TOOLS[0];
    const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
    const parts = t.id === 'area' ? [] : [h('p', { class: 'muted small tool-hint' }, (coarse && TOUCH_HINTS[t.id]) || t.hint)]; // 領域は、やり方ごとの説明が下に出る
    const brushSize = () => UI.field('ブラシの大きさ（[ ]）', range(PREF.brush.size, 1, 40, 1, (v) => { PREF.brush.size = v; savePref(); draw(); }));
    const strength = () => UI.field('強さ', range(PREF.brush.strength, 0.1, 1, 0.05, (v) => { PREF.brush.strength = v; savePref(); }, (v) => Math.round(v * 100) + '%'));
    if (t.id === 'land' || t.id === 'water') parts.push(brushSize(), strength());
    if (t.id === 'relief') {
      parts.push(h('div', { class: 'chips' }, [['raise', '高く'], ['lower', '低く'], ['smooth', 'なだらかに']].map(([k, l]) => h('button', {
        type: 'button', class: 'chip' + (PREF.relief === k ? ' active' : ''), onclick: () => { PREF.relief = k; savePref(); renderInspector(); },
      }, l))), brushSize(), strength());
    }
    if (t.id === 'ground') {
      const pl = pal();
      parts.push(h('div', { class: 'swatch-grid' }, E.BIOMES.map((b) => {
        const col = b.id ? pl.biome[b.id] : pl.ramp[0][1];
        return h('button', { type: 'button', class: 'swatch-btn' + (PREF.biome === b.id ? ' active' : ''), onclick: () => { PREF.biome = b.id; savePref(); renderInspector(); } },
          h('span', { class: 'swatch', style: { background: `rgb(${col.map(Math.round).join(',')})` } }), b.label);
      })), brushSize());
    }
    if (t.id === 'stamp') {
      const creatureIds = AS.syncCreatures(P().entries);
      const imageIds = AS.syncImages(P().mapImages, onCreatureArt);
      const cats = AS.CATEGORIES.concat(creatureIds.length ? [AS.CREATURE_CAT] : [], [AS.IMAGE_CAT]);
      if (!cats.includes(PREF.stamp.cat)) PREF.stamp.cat = cats[0];
      const allAssets = () => AS.ASSETS.concat(creatureIds.map((x) => AS.BY_ID[x]).filter(Boolean), imageIds.map((x) => AS.BY_ID[x]).filter(Boolean));
      const pick = (id) => {
        PREF.stamp.a = id;
        // 最近使った素材（先頭に）
        PREF.recent = [id].concat((PREF.recent || []).filter((x) => x !== id && AS.BY_ID[x])).slice(0, 8);
        savePref();
        renderInspector();
      };
      const gridBox = h('div');
      const showGrid = () => {
        clear(gridBox);
        const q = (M.assetQ || '').trim();
        if (q) {
          const qs = q.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60));
          const hits = allAssets().filter((a) => (a.label + ' ' + a.cat + ' ' + a.id).indexOf(q) >= 0 || a.label.replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60)).indexOf(qs) >= 0);
          gridBox.appendChild(hits.length ? assetGrid(hits.map((a) => a.id), PREF.stamp.a, pick) : h('p', { class: 'small muted' }, '見つかりません'));
        } else {
          if (PREF.stamp.cat === AS.IMAGE_CAT) { gridBox.appendChild(imageAssetsPane(pick)); return; }
          gridBox.appendChild(assetGrid(allAssets().filter((a) => a.cat === PREF.stamp.cat).map((a) => a.id), PREF.stamp.a, pick));
          if (PREF.stamp.cat === AS.CREATURE_CAT) gridBox.appendChild(h('p', { class: 'small muted' }, '設定資料の「生物」を、その姿の図のまま地図に置けます。形や色は設定資料で変えると、地図の絵も変わります。'));
        }
      };
      const search = h('input', {
        class: 'input', type: 'search', placeholder: '素材を探す（例：城、木、塔）', value: M.assetQ || '', 'aria-label': '素材を探す',
        oninput: (e) => { M.assetQ = e.target.value; showGrid(); },
      });
      parts.push(search);
      const recent = (PREF.recent || []).filter((x) => AS.BY_ID[x]);
      if (recent.length) parts.push(h('div', { class: 'small muted' }, '最近使った素材'), assetGrid(recent, PREF.stamp.a, pick));
      parts.push(h('div', { class: 'chips' }, cats.map((c) => h('button', {
        type: 'button', class: 'chip' + (PREF.stamp.cat === c && !(M.assetQ || '').trim() ? ' active' : ''), onclick: () => { PREF.stamp.cat = c; M.assetQ = ''; savePref(); renderInspector(); },
      }, c))));
      showGrid();
      parts.push(gridBox);
      parts.push(UI.field('大きさ（[ ]）', range(PREF.stamp.s, 0.2, 4, 0.05, (v) => { PREF.stamp.s = v; savePref(); draw(); }, (v) => Math.round(v * 100) + '%')));
      parts.push(UI.field('回転（Q / E）', range(PREF.stamp.r, 0, 345, 15, (v) => { PREF.stamp.r = v; savePref(); draw(); }, (v) => v + '°')));
      parts.push(h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: PREF.stamp.randVar, onchange: (e) => { PREF.stamp.randVar = e.target.checked; savePref(); } }), '置くたびに形を少し変える'));
      parts.push(h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: PREF.stamp.randFlip, onchange: (e) => { PREF.stamp.randFlip = e.target.checked; savePref(); } }), 'ランダムに左右反転'));
    }
    if (t.id === 'scatter') {
      parts.push(h('div', { class: 'asset-grid' }, AS.SCATTER.map((s) => h('button', {
        type: 'button', class: 'asset-btn' + (PREF.scatter.set === s.id ? ' active' : ''), onclick: () => { PREF.scatter.set = s.id; savePref(); renderInspector(); },
      }, AS.thumb(s.assets[0], palKey(), 40), h('span', null, s.label)))));
      parts.push(UI.field('ブラシの大きさ（[ ]）', range(PREF.scatter.size, 4, 120, 1, (v) => { PREF.scatter.size = v; savePref(); draw(); })));
      parts.push(UI.field('密度', range(PREF.scatter.density, 0.4, 2, 0.1, (v) => { PREF.scatter.density = v; savePref(); }, (v) => Math.round(v * 100) + '%')));
      parts.push(UI.field('素材の大きさ', range(PREF.scatter.scale, 0.4, 3, 0.05, (v) => { PREF.scatter.scale = v; savePref(); }, (v) => Math.round(v * 100) + '%')));
    }
    if (t.id === 'erase') parts.push(UI.field('消しゴムの大きさ（[ ]）', range(PREF.erase.size, 3, 120, 1, (v) => { PREF.erase.size = v; savePref(); draw(); })), eraseWays());
    if (t.id === 'path') {
      parts.push(h('div', { class: 'swatch-grid' }, Object.keys(PATH_KINDS).map((k) => h('button', {
        type: 'button', class: 'swatch-btn' + (PREF.path.kind === k ? ' active' : ''), onclick: () => { PREF.path.kind = k; savePref(); renderInspector(); },
      }, h('span', { class: 'line-sample ls-' + k }), PATH_KINDS[k].label))));
      parts.push(UI.field('太さ', range(PREF.path.w, 0.4, 4, 0.1, (v) => { PREF.path.w = v; savePref(); }, (v) => Math.round(v * 100) + '%')));
    }
    if (t.id === 'area') parts.push(...NAT.pane());
    if (t.id === 'measure') {
      const ms = M.measure;
      if (ms && ms.pts.length >= 2) {
        const info = routeInfo(ms.pts);
        parts.push(h('div', { class: 'measure-total' }, h('span', { class: 'muted small' }, '道のり'), h('strong', null, fmtKm(info.km))), terrainBar(info), tripTable(info),
          h('p', { class: 'small muted' }, '日数は通る地形（山・森・湿地など）と、描いてある道を通るかどうかを考えた目安です。'));
        const gm = geoOf(M.map);
        if (gm && gm.whole) {
          const pl = stagePlanet();
          parts.push(h('p', { class: 'small muted' }, `世界地図では、${pl && pl.other ? `舞台「${pl.name}」（赤道一周 約${UI.fmtNum(Math.round(M.map.gw * (M.map.style.kmPerCell || 4)))}km）` : '地球のような球'}の上での距離として測ります（高緯度ほど、地図の見た目より近くなります）。`));
        } else if (gm) {
          parts.push(h('p', { class: 'small muted' }, `世界地図から切り出した地図なので、経度・緯度から球の上の距離として測ります（赤道一周 約${UI.fmtNum(Math.round(E.geoRadius(M.map, gm) * 2 * Math.PI))}km）。`));
        }
      } else {
        parts.push(h('p', { class: 'small' }, '出発地をクリックし、曲がり角ごとにクリックしていくと、道のりと旅の日数が出ます。'));
      }
      const speedRow = (tr) => {
        const sp = speedOf(tr);
        return h('label', { class: 'speed-row small' }, h('span', null, tr.label), h('input', {
          class: 'input input-num', type: 'number', min: 1, max: 2000, step: 1, value: sp.kmd, 'aria-label': tr.label + '：1日に進む距離（km）',
          onchange: (e) => {
            const v = Math.round(+e.target.value);
            PREF.travel[tr.id] = Object.assign({}, PREF.travel[tr.id], { kmd: v > 0 && v <= 2000 ? v : tr.kmd });
            savePref();
            renderInspector();
            updateHint();
            draw();
          },
        }), h('span', { class: 'muted' }, 'km／日'));
      };
      const det = h('details', { class: 'speed-box' }, h('summary', { class: 'small' }, '旅の速さを変える'), ...TRAVEL.map(speedRow),
        h('p', { class: 'small muted' }, '目安：徒歩は1日30km前後、馬は乗り継がなければ60km前後、荷を積んだ馬車や隊商は25km前後、帆船は風しだいで1日100〜200km。'),
        dayNote(),
        btn('標準に戻す', { small: true, ghost: true, onClick: () => { PREF.travel = {}; savePref(); renderInspector(); updateHint(); draw(); } }));
      parts.push(det);
      parts.push(h('p', { class: 'small muted' }, `この地図の縮尺：1マス＝${M.map.style.kmPerCell || 4}km（地図の設定で変えられます）`));
    }
    if (t.id === 'label') {
      parts.push(h('div', { class: 'swatch-grid' }, Object.keys(LABEL_STYLES).map((k) => h('button', {
        type: 'button', class: 'swatch-btn' + (PREF.label.style === k ? ' active' : ''), onclick: () => { PREF.label.style = k; savePref(); renderInspector(); },
      }, LABEL_STYLES[k].label))));
    }
    const sec = section('道具：' + t.label, ...parts);
    if (t.id === 'area' || parts.some((x) => x && x.matches && x.matches('.area-new, .errand'))) sec.classList.add('insp-ask'); // 低い「詳細」では、見出しより先に、いま聞いていることを見せる
    return sec;
  }
  const byHand = () => (matchMedia('(pointer: coarse)').matches ? '指でなぞって' : 'ドラッグで');
  /** 人物の「国籍」のために来たとき：だれのために、何をするか（「詳細」のいちばん上に） */
  function errandBox() { return NS.PeopleView ? NS.PeopleView.errand(M.errand, '', (who) => `国の形を${byHand()}囲み、名前を付けると、「${who}」の国籍にできます。`) : null; }
  /** 道具「領域」の「新しく作る」：囲んで描く。made：描いたばかりの領域の名前の欄が、もう上に出ている（色と濃さは、その領域のもの） */
  function newAreaPane(made) {
    const ar = made && M.map.areas.find((a) => a.id === M.newArea);
    let undoPushed = false;
    const paint = (k, v) => { PREF.area[k] = v; savePref(); if (ar) { if (!undoPushed) { pushUndo(); undoPushed = true; } NAT.areasOf(A.keyOf(ar)).forEach((a) => { a[k] = v; }); natChanged(); } };
    return [
      made || M.errand ? null : h('p', { class: 'small' }, `国や領地を${byHand()}囲むと、名前を付けられます。`),
      UI.field(ar ? 'この領域の色' : 'これから描く領域の色', h('div', { class: 'swatches' }, AREA_COLORS.map((c) => h('button', {
        type: 'button', class: 'swatch' + ((ar ? ar.color : PREF.area.color) === c ? ' active' : ''), style: { background: c }, 'aria-label': c,
        onclick: () => { paint('color', c); renderInspector(); },
      })))),
      UI.field('塗りの濃さ', range(ar && ar.opacity != null ? ar.opacity : PREF.area.opacity, 0, 0.7, 0.02, (v) => paint('opacity', v), (v) => Math.round(v * 100) + '%')),
    ];
  }

  function selectionPane(items) {
    const p = P();
    const parts = [];
    let undoPushed = false;
    const beginEdit = () => { if (!undoPushed) { pushUndo(); undoPushed = true; } };
    const changed = (redrawInsp) => { commit(); draw(); if (redrawInsp) renderInspector(); };
    const actions = h('div', { class: 'row wrap' },
      btn('削除', { icon: 'trash', small: true, danger: true, ghost: true, onClick: deleteSelection }),
      btn('複製', { icon: 'copy', small: true, ghost: true, onClick: duplicateSel }),
      btn('選択を解除', { small: true, ghost: true, onClick: () => { M.sel = []; M.vertex = null; renderInspector(); draw(true); } }));
    if (items.length > 1) {
      const stamps = items.filter((o) => o.k === 'stamp');
      parts.push(h('p', null, `${items.length}個を選択中（素材 ${stamps.length}）`));
      if (stamps.length) {
        const bases = stamps.map((o) => o.obj.s);
        parts.push(UI.field('大きさをまとめて変える', range(100, 30, 300, 5, (v) => {
          beginEdit();
          stamps.forEach((o, i) => { o.obj.s = Math.round(bases[i] * v) / 100; });
          changed();
        }, (v) => v + '%')));
      }
      if (stamps.length >= 2 && stamps.length <= 12) {
        // 選んだ場所を、地形に沿った道でつなぐ（選んだ順に）
        const kindSel = h('select', { class: 'input', 'aria-label': '道の種類' }, [['highway', '街道'], ['road', '道'], ['trail', '小道'], ['route', '航路（海の上）']].map(([v, l]) => h('option', { value: v, selected: v === 'road' }, l)));
        parts.push(h('div', { class: 'stack-sm' },
          UI.field('道でつなぐ', kindSel, '山や湿地を避け、ある道はなるべく通って、選んだ順につなぎます'),
          btn('選んだ場所を道でつなぐ', { icon: 'route', small: true, onClick: () => connectStamps(stamps.map((o) => o.obj), kindSel.value) })));
      }
      parts.push(actions);
      return section('複数選択', ...parts);
    }
    const { k, obj } = items[0];
    if (k === 'stamp') {
      const a = AS.BY_ID[obj.a] || AS.ASSETS[0];
      const entry = obj.entryId ? p.entries.find((x) => x.id === obj.entryId) : null;
      parts.push(h('div', { class: 'row' }, AS.thumb(obj.a, palKey(), 44), h('div', null, h('strong', null, a.label), h('div', { class: 'muted small' }, a.cat))));
      parts.push(UI.field('名前（地図に表示）', h('input', {
        class: 'input', type: 'text', value: obj.name || '', placeholder: entry ? entry.name : '例：王都ルーネ', dataset: { focus: '1' },
        oninput: (e) => { beginEdit(); obj.name = e.target.value; changed(); },
      })));
      parts.push(h('div', { class: 'grid-2' },
        UI.field('名前の位置', h('select', { class: 'input', onchange: (e) => { beginEdit(); obj.lp = e.target.value; changed(); } },
          [['', '自動'], ['below', '下'], ['right', '右'], ['above', '上'], ['left', '左'], ['none', '表示しない']].map(([v, l]) => h('option', { value: v, selected: (obj.lp || '') === v }, l)))),
        UI.field('種類', h('select', { class: 'input', onchange: (e) => { beginEdit(); obj.a = e.target.value; obj.v = 0; changed(true); } },
          (a.creature ? Object.values(AS.BY_ID).filter((x) => x.creature) : AS.ASSETS.filter((x) => x.cat === a.cat)).map((x) => h('option', { value: x.id, selected: x.id === obj.a }, x.label))))));
      if (a.tintable) {
        // 紋章・旗：図柄と色
        parts.push(UI.field('図柄', h('div', { class: 'herald-picker', role: 'radiogroup', 'aria-label': '図柄' },
          a.designs.map((d, i) => h('button', {
            type: 'button', class: 'herald-opt' + ((obj.v || 0) % a.variants === i ? ' on' : ''), title: d.label, 'aria-label': d.label,
            'aria-pressed': String((obj.v || 0) % a.variants === i),
            onclick: () => { beginEdit(); obj.v = i; changed(true); },
          }, AS.thumb(obj.a, palKey(), 30, i, obj.tint))))));
        const cur = (obj.tint || AS.TINTS[(obj.v || 0) % AS.TINTS.length]).toLowerCase();
        const colorIn = h('input', { type: 'color', class: 'herald-color', value: cur, 'aria-label': '色を選ぶ', onchange: (e) => { beginEdit(); obj.tint = e.target.value; changed(true); } });
        parts.push(UI.field('色', h('div', { class: 'swatches herald-colors' },
          AS.TINTS.concat(E.COUNTRY_COLORS || []).filter((c, i, arr) => arr.indexOf(c) === i).slice(0, 12).map((c) => h('button', {
            type: 'button', class: 'swatch' + (cur === c.toLowerCase() ? ' active' : ''), style: { background: c }, title: c, 'aria-label': '色 ' + c,
            onclick: () => { beginEdit(); obj.tint = c; changed(true); },
          })), colorIn)));
      }
      parts.push(UI.field('大きさ', range(obj.s, 0.2, 5, 0.05, (v) => { beginEdit(); obj.s = v; changed(); }, (v) => Math.round(v * 100) + '%')));
      parts.push(UI.field('回転', range(obj.r || 0, 0, 359, 1, (v) => { beginEdit(); obj.r = v; changed(); }, (v) => v + '°')));
      parts.push(h('div', { class: 'row wrap' },
        btn('左右反転', { icon: 'flip', small: true, onClick: () => { beginEdit(); obj.f = !obj.f; changed(); } }),
        a.variants > 1 && !a.tintable ? btn('形を変える', { icon: 'dice', small: true, onClick: () => { beginEdit(); obj.v = ((obj.v || 0) + 1) % a.variants; changed(); } }) : null),
      h('div', { class: 'row wrap' },
        btn('最前面へ', { icon: 'up', small: true, ghost: true, title: 'ほかの素材より手前に描く', onClick: () => { beginEdit(); setStampZ(obj, 'front'); changed(true); } }),
        btn('最背面へ', { icon: 'down', small: true, ghost: true, title: 'ほかの素材より奥に描く', onClick: () => { beginEdit(); setStampZ(obj, 'back'); changed(true); } }),
        obj.z ? btn('前後を自動に戻す', { small: true, ghost: true, title: '上にあるものほど奥に描く、ふつうの順に戻す', onClick: () => { beginEdit(); setStampZ(obj, 'auto'); changed(true); } }) : null));
      const creature = a.creature ? p.entries.find((x) => x.id === a.creature) : null;
      if (creature) {
        // 生物の素材：その生物の設定を出す
        parts.push(h('div', { class: 'linked-entry' }, NS.Lore.summaryList(creature, p),
          btn('設定資料を開く', { small: true, icon: 'paw', onClick: () => NS.App.navigate('lore', { id: creature.id }) })));
        parts.push(UI.field('メモ', h('textarea', { class: 'input', rows: 2, value: obj.note || '', oninput: (e) => { obj.note = e.target.value; commit(); } })));
        parts.push(actions);
        return section('素材', ...parts);
      }
      const places = p.entries.filter((x) => x.type === 'place');
      parts.push(UI.field('設定資料とつなぐ', h('select', {
        class: 'input', onchange: (e) => { beginEdit(); obj.entryId = e.target.value; changed(true); },
      }, h('option', { value: '' }, '（つながっていない）'), places.map((x) => h('option', { value: x.id, selected: x.id === obj.entryId }, x.name)))));
      if (entry) {
        parts.push(h('div', { class: 'linked-entry' }, NS.Lore.summaryList(entry, p),
          btn('設定資料を開く', { small: true, icon: 'users', onClick: () => NS.App.navigate('lore', { id: entry.id }) })));
      } else {
        parts.push(btn('この地点を設定資料に登録', { small: true, icon: 'plus', onClick: () => {
          const name = obj.name || a.label;
          const e = NS.Lore.newEntry('place', name);
          e.fields.kind = a.label;
          if (obj.note) e.fields.desc = obj.note;
          p.entries.push(e);
          // 設定資料の項目は地図の「元に戻す」では消えないので、取り消しは知らせの「取り消す」で
          const hadName = !!obj.name;
          obj.entryId = e.id;
          if (!obj.name) obj.name = name;
          changed(true);
          toast(`「${name}」を設定資料の「場所」に登録しました`, null, { label: '取り消す', onClick: () => {
            p.entries = p.entries.filter((x) => x.id !== e.id);
            const on = M && M.map && !ZOOM.leave(true) ? obj : (M && M.map && findObj('stamp', obj.id)) || obj; // くわしい地図を閉じたら、もとの地図の同じ物を
            [obj, on].forEach((q) => { if (q.entryId === e.id) q.entryId = ''; if (!hadName) q.name = ''; });
            if (M && M.map) { commit(); draw(); renderInspector(); } else NS.App.touch();
          } });
        } }));
      }
      parts.push(UI.field('メモ', h('textarea', { class: 'input', rows: 2, value: obj.note || '', oninput: (e) => { obj.note = e.target.value; commit(); } })));
      const deep = ZOOM.deepRow(obj, beginEdit, () => { draw(); renderInspector(); });
      if (deep) parts.push(deep);
      if (!deep || !ZOOM.isDeep(obj)) parts.push(reachPane(obj));
    } else if (k === 'label' && NAT.keyOfLabel(obj)) {
      parts.push(...nationParts(NAT.keyOfLabel(obj), obj, beginEdit, changed));
    } else if (k === 'label') {
      const folk = obj.style === 'region' ? nationSlot(() => obj.text) : null;
      parts.push(UI.field('文字', h('input', { class: 'input', type: 'text', value: obj.text, dataset: { focus: '1' }, oninput: (e) => { beginEdit(); obj.text = e.target.value; changed(); if (folk) folk.draw(); },
        onchange: () => { if (folk) { nationNamed(obj); folk.later(); } } }), folk ? '国の名前にすると、人物の「国籍」で選べます' : null));
      if (folk) parts.push(folk.slot);
      parts.push(...labelLook(obj, beginEdit, changed));
    } else if (k === 'path') {
      parts.push(UI.field('種類', h('select', { class: 'input', onchange: (e) => { beginEdit(); obj.kind = e.target.value; changed(); } },
        Object.keys(PATH_KINDS).map((x) => h('option', { value: x, selected: obj.kind === x }, PATH_KINDS[x].label)))));
      parts.push(UI.field('太さ', range(obj.w || 1, 0.3, 5, 0.1, (v) => { beginEdit(); obj.w = v; changed(); }, (v) => Math.round(v * 100) + '%')));
      parts.push(UI.field('自然な揺らぎ', range(obj.wobble != null ? obj.wobble : 0.3, 0, 1.5, 0.05, (v) => { beginEdit(); obj.wobble = v; changed(); }, (v) => Math.round(v * 100) + '%')));
      parts.push(UI.field('名前（メモ）', h('input', { class: 'input', type: 'text', value: obj.name || '', oninput: (e) => { obj.name = e.target.value; commit(); } }), '地図に名前を書くには「文字」道具を使います'));
      const sp = sampleSpline(obj.points, false, 4);
      const isRoad = ROAD_KINDS.includes(obj.kind);
      const info = routeInfo(sp, isRoad);
      if (obj.kind === 'route') { info.seaKm = info.km; info.landKm = 0; }
      parts.push(h('div', { class: 'measure-total' }, h('span', { class: 'muted small' }, '長さ'), h('strong', null, '約' + fmtKm(info.km))),
        ['border', 'wall', 'river', 'stream'].includes(obj.kind) ? null : tripTable(info, obj.kind === 'route' ? ['ship'] : ['walk', 'horse', 'cart']));
      const still = ZOOM.fixed(items[0]) || ZOOM.inside();
      parts.push(h('p', { class: 'muted small' }, still ? 'もとのデータから描いた線です。形は、縮小して、もとの地図で直せます。' : `頂点 ${obj.points.length}個。頂点をドラッグで動かし、選んで Delete で削除できます。`));
      if (!still) parts.push(btn('向きを反転（川の上流・下流）', { small: true, onClick: () => { beginEdit(); obj.points.reverse(); changed(); } }));
    } else if (k === 'area') {
      parts.push(...nationParts(A.keyOf(obj), null, beginEdit, changed));
    }
    const nation = k === 'area' ? A.keyOf(obj) : k === 'label' ? NAT.keyOfLabel(obj) : '';
    if (nation) {
      // 国が「いつから・いつまで」あるかは、範囲（飛び地も）と国の名前の文字に、いっしょに付ける
      const own = NAT.areasOf(nation); const lb = NAT.labelOf(nation);
      parts.push(lifePane(own[0], own.concat(lb || [], k === 'label' && obj !== lb ? obj : []), beginEdit, changed));
      const single = k === 'area' && !A.fixed(obj); // 自分で囲んだだけの範囲：これまでどおり、動かす・複製もできる
      parts.push(single ? actions : h('div', { class: 'row wrap' },
        btn(obj.creature ? 'この範囲をなくす' : 'この国をなくす', { icon: 'trash', small: true, danger: true, ghost: true, onClick: () => NAT.removeAsk(nation) }),
        k === 'label' ? btn('名前の文字だけ消す', { small: true, ghost: true, onClick: deleteSelection }) : null,
        btn('選択を解除', { small: true, ghost: true, onClick: () => { M.sel = []; M.vertex = null; renderInspector(); draw(true); } })));
      const sec = section('国・領域', ...parts);
      sec.classList.add('insp-ask'); // 低い「詳細」では、見出しより先に、国の名前と、範囲を直すボタンを見せる
      return sec;
    }
    parts.push(lifePane(obj, [obj], beginEdit, changed));
    parts.push(actions);
    const title = { stamp: '素材', label: '文字', path: '線：' + ((PATH_KINDS[obj.kind] || {}).label || '') }[k];
    return section(title, ...parts);
  }

  /**
   * 国・領域の設定。国の範囲を選んだときも、国の名前の文字を選んだときも、同じものを出す（key：国。lb：選んでいる文字）。
   * 飛び地（島など）と、地図に置いた国の名前も、いっしょに変わる
   */
  function nationParts(key, lb, beginEdit, changed) {
    const mates = () => NAT.areasOf(key);
    const obj = mates()[0];
    const text = lb || NAT.labelOf(key);
    const parts = [NAT.head(key)];
    const folk = obj.creature ? null : nationSlot(() => (mates()[0] || obj).name);
    parts.push(UI.field('名前', h('input', { class: 'input', type: 'text', value: obj.name || '', dataset: { focus: '1' }, placeholder: '例：エルミナ王国', oninput: (e) => {
      beginEdit();
      NAT.rename(key, e.target.value);
      if (lb) lb.text = e.target.value;
      changed();
      if (folk) folk.draw();
    }, onchange: () => { nationNamed(mates()[0] || obj); if (folk) folk.later(); } }), (text ? '地図の国名（文字）も変わります。' : '') + (obj.creature ? '' : '国の名前にすると、人物の「国籍」で選べます')));
    if (!text && obj.name && obj.nameLabel) parts.push(btn('地図に名前を出す', { icon: 'text', small: true, onClick: () => { beginEdit(); NAT.showName(key); changed(true); } })); // 名前の文字だけを消したとき
    const swatchColors = AREA_COLORS.concat(E.COUNTRY_COLORS || []).filter((c, i, a) => a.indexOf(c) === i);
    parts.push(UI.field('色', h('div', { class: 'swatches' }, swatchColors.map((c) => h('button', {
      type: 'button', class: 'swatch' + (obj.color === c ? ' active' : ''), style: { background: c }, 'aria-label': c,
      onclick: () => { beginEdit(); mates().forEach((a) => { a.color = c; }); changed(true); },
    })))));
    parts.push(UI.field('塗りの濃さ', range(obj.opacity != null ? obj.opacity : 0.22, 0, 0.8, 0.02, (v) => { beginEdit(); mates().forEach((a) => { a.opacity = v; }); changed(); }, (v) => Math.round(v * 100) + '%')));
    if (obj.gen !== 'country') {
      parts.push(h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: !!obj.land, onchange: (e) => { beginEdit(); mates().forEach((a) => { a.land = e.target.checked; }); changed(true); } }),
        '陸だけを塗る（海にはみ出さない）'));
    }
    // 生き物のすみか：設定資料の生物とつなぐと、網かけで描き、凡例と設定資料にも出る
    const creatures = P().entries.filter((x) => x.type === 'creature');
    if ((creatures.length && obj.gen !== 'country') || obj.creature) {
      const hab = habitatOf(obj);
      parts.push(UI.field('生き物のすみか', h('select', { class: 'input', onchange: (e) => {
        beginEdit();
        const v = e.target.value;
        mates().forEach((a) => { if (v) a.creature = v; else delete a.creature; });
        changed(true);
      } }, [h('option', { value: '' }, '（すみかにしない）')].concat(creatures.map((c) => h('option', { value: c.id, selected: obj.creature === c.id }, c.name || '（名前なし）')))),
      hab ? `斜線の網かけで描きます。名前が空なら「${hab.name}のすみか」と表示します` : '設定資料の生物を選ぶと、その生き物がすむ範囲（分布）として描きます'));
    }
    if (folk) parts.push(folk.slot);
    if (text) parts.push(h('details', { class: 'nat-look', open: !!M.natLook, ontoggle: (e) => { M.natLook = e.target.open; } }, h('summary', null, '名前の文字の大きさ・向き・色'), h('div', { class: 'stack' }, ...labelLook(text, beginEdit, changed))));
    return parts;
  }

  /** 文字の見た目（種類・書体・大きさ・字間・回転・曲げる・色） */
  function labelLook(obj, beginEdit, changed) {
    const parts = [];
    const sty = LABEL_STYLES[obj.style] || LABEL_STYLES.region;
    parts.push(h('div', { class: 'grid-2' },
      UI.field('種類', h('select', { class: 'input', onchange: (e) => { beginEdit(); obj.style = e.target.value; obj.size = LABEL_STYLES[obj.style].size; delete obj.font; changed(true); } },
        Object.keys(LABEL_STYLES).map((s) => h('option', { value: s, selected: obj.style === s }, LABEL_STYLES[s].label)))),
      UI.field('書体', h('select', { class: 'input', onchange: (e) => { beginEdit(); obj.font = e.target.value; changed(); } },
        Object.keys(FONTS).map((f) => h('option', { value: f, selected: (obj.font || sty.font) === f }, FONTS[f].label))))));
    parts.push(UI.field('大きさ', range(obj.size || sty.size, 6, 96, 1, (v) => { beginEdit(); obj.size = v; changed(); })));
    // 字間は字の大きさの何倍か。森や砂漠のような広い面の名前は字の間を広げる（地図の作法の上限は字の高さの4倍）
    parts.push(UI.field('字間', range(obj.spacing != null ? obj.spacing : sty.spacing, 0, 4, 0.05, (v) => { beginEdit(); obj.spacing = v; changed(); })));
    parts.push(UI.field('回転', range(obj.rotation || 0, -90, 90, 1, (v) => { beginEdit(); obj.rotation = v; changed(); }, (v) => v + '°')));
    parts.push(UI.field(obj.vertical ? '曲げる（弧・縦書きは左右に）' : '曲げる（弧）', range(obj.curve || 0, -180, 180, 5, (v) => { beginEdit(); obj.curve = v; changed(); }, (v) => v + '°')));
    parts.push(UI.field('色', h('div', { class: 'swatches' }, LABEL_COLORS.map(([c, l]) => h('button', {
      type: 'button', class: 'swatch' + ((obj.color || '') === c ? ' active' : ''), title: l, 'aria-label': l, style: { background: c || 'transparent' },
      onclick: () => { beginEdit(); obj.color = c; changed(true); },
    })))));
    parts.push(h('div', { class: 'check-grid' },
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!obj.vertical, onchange: (e) => { beginEdit(); obj.vertical = e.target.checked; changed(); } }), '縦書き'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: obj.halo !== false, onchange: (e) => { beginEdit(); obj.halo = e.target.checked; changed(); } }), '縁取り')));
    return parts;
  }

  /** 年表の時期の候補（入力欄の候補に使う） */
  function timelineWhens() {
    const seen = new Set();
    return (P().timeline || []).map((t) => String(t.when || '').trim()).filter((w) => w && !seen.has(w) && seen.add(w));
  }
  function whenList(id) {
    return h('datalist', { id }, timelineWhens().map((w) => h('option', { value: w })));
  }
  /** 地図の設定：時代（この年の姿で表示） */
  function eraPane() {
    const m = M.map;
    const st = m.style;
    const id = 'era-list';
    const timed = m.stamps.concat(m.areas, m.labels, m.lines).filter((o) => o.from || o.until);
    const at = eraAt();
    const hidden = at ? timed.filter((o) => !aliveAt(o, at)).length : 0;
    const input = h('input', { class: 'input', type: 'text', list: id, value: st.era || '', placeholder: 'すべての時代（例：王国暦312年）', maxlength: 40, onchange: (e) => {
      beginEditStyle();
      const v = e.target.value.trim();
      if (v) st.era = v; else delete st.era;
      commit(); draw(); renderInspector();
    } });
    return h('div', { class: 'stack-sm era-pane' },
      UI.field('時代（この年の姿で表示）', h('div', { class: 'row' }, input, st.era ? btn('', { icon: 'x', ghost: true, small: true, title: 'すべての時代を表示', onClick: () => { beginEditStyle(); delete st.era; commit(); draw(); renderInspector(); } }) : null),
        !timed.length ? '素材・領域・文字・道を選んで「あった時期」を書くと、年ごとに国や町の移り変わりを見せられます' : st.era && !at ? '「〇〇年」と読める書き方にしてください' : at ? `この時代になかった${hidden}個を隠しています（題名にも年が入ります）` : `「あった時期」のあるものが${timed.length}個あります。年を選ぶと、その時代の姿になります`),
      whenList(id),
      st.era ? h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: st.eraTitle !== false, onchange: (e) => { beginEditStyle(); st.eraTitle = e.target.checked; commit(); draw(); } }), '題名に年を入れる') : null);
  }
  /** いつから・いつまであったか（時代の切り替えで使う） */
  function lifePane(obj, mates, beginEdit, changed) {
    const id = 'when-' + Math.random().toString(36).slice(2, 8);
    const inp = (key, ph) => h('input', { class: 'input', type: 'text', list: id, value: obj[key] || '', placeholder: ph, maxlength: 40, oninput: (e) => {
      beginEdit();
      const v = e.target.value.trim();
      mates.forEach((o) => { if (v) o[key] = v; else delete o[key]; });
      changed();
      hint.textContent = lifeHint(obj);
    } });
    const hint = h('p', { class: 'small muted' }, lifeHint(obj));
    const det = h('details', { class: 'life-pane' }, h('summary', { class: 'small' }, obj.from || obj.until ? `あった時期：${obj.from || '？'}〜${obj.until || ''}` : 'あった時期（時代の切り替え）'),
      h('div', { class: 'grid-2' }, UI.field('いつから', inp('from', '例：王国暦300年')), UI.field('いつまで', inp('until', '例：王国暦320年'))), whenList(id), hint);
    if (obj.from || obj.until) det.open = true;
    return det;
  }
  function lifeHint(obj) {
    const W = NS.WorldRules;
    const bad = ['from', 'until'].filter((k) => obj[k] && !(W && W.parseWhen(obj[k], calMonths())));
    if (bad.length) return '「〇〇年」のように年を書くと、地図の設定の「時代」でその年にあるものだけを表示できます（読めない書き方は、いつでも表示します）';
    return '地図の設定の「時代」で年を選ぶと、その年になかったものは隠れます（年表の時期から選べます）';
  }

  function placesPane() {
    const named = M.map.stamps.filter((s) => s.name || s.entryId);
    const at = eraAt();
    const list = h('div', { class: 'marker-list' }, named.length ? named.map((s) => h('button', {
      type: 'button', class: 'marker-row' + (aliveAt(s, at) ? '' : ' gone'), title: aliveAt(s, at) ? '' : '選んだ時代にはないので、地図では隠れています', onclick: () => { M.sel = [{ k: 'stamp', id: s.id }]; renderInspector(); M.userMoved = true; refitForSheet(); centerOn(s.x, s.y); },
    }, AS.thumb(s.a, palKey(), 22), h('span', null, stampName(s) || '（名前なし）', aliveAt(s, at) ? null : h('span', { class: 'small muted' }, '（この時代にない）')), s.entryId ? icon('link', 14) : h('span'))) : h('p', { class: 'muted small' }, '名前の付いた地点はまだありません。「素材」で城や町を置き、選択して名前を付けます。'));
    const todo = placeNamesToRegister();
    return section('地名の一覧',
      named.filter((st) => stampName(st)).length >= 2 ? btn('道のり表（何日かかるか）', { small: true, ghost: true, icon: 'route', title: '地名どうしの地形と道を考えた旅の日数を表にします', onClick: distanceTable }) : null,
      todo.length ? h('div', { class: 'stack' },
      h('p', { class: 'small muted' }, `設定資料にまだない地名が${todo.length}件あります（町・城・国・川・山脈・森・砂漠・砦や遺跡などの名所）。`),
      btn('地名をまとめて設定資料に登録', { small: true, icon: 'plus', onClick: () => registerPlaceNames(todo) })) : null,
      named.length ? h('p', { class: 'small nat-lit' }, '押すと、地図のその場所へ動きます。') : null, list);
  }

  // ───── 道のり表 ─────
  /** 表に入れる地名（町・城などを先に。名前の重なりは1つに） */
  function tablePlaces() {
    const RANK = { 'sym-capital': 0, castle: 0, jcastle: 0, city: 1, port: 1, town: 2, fort: 2, village: 3 };
    const seen = new Set();
    return M.map.stamps.map((st) => ({ st, name: stampName(st) }))
      .filter((x) => x.name && !seen.has(x.name) && seen.add(x.name))
      .sort((a, b) => (RANK[a.st.a] != null ? RANK[a.st.a] : 4) - (RANK[b.st.a] != null ? RANK[b.st.a] : 4));
  }
  /**
   * 地名どうしの日数を求める。陸で行ける所は各地名からの到達圏（ダイクストラ）で、
   * 海を渡らないと行けない所は、海を船で渡る道すじ（足どりと同じ数え方）で
   */
  async function travelMatrix(places, mode, onProgress) {
    const m = M.map;
    const t = TRAVEL.find((x) => x.id === mode) || TRAVEL[0];
    const sp = speedOf(t);
    const ship = speedOf(TRAVEL.find((x) => x.id === 'ship'));
    const road = roadMask();
    const kpc = m.style.kmPerCell || 4;
    const cellOf = (st) => {
      let gx = Math.max(0, Math.min(m.gw - 1, Math.floor(st.x / m.cell))); let gy = Math.max(0, Math.min(m.gh - 1, Math.floor(st.y / m.cell)));
      if (!(M.H[gy * m.gw + gx] > 0)) {
        let best = null;
        for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
          const x = gx + dx; const y = gy + dy;
          if (x < 0 || y < 0 || x >= m.gw || y >= m.gh || !(M.H[y * m.gw + x] > 0)) continue;
          if (!best || dx * dx + dy * dy < best.d) best = { d: dx * dx + dy * dy, x, y };
        }
        if (best) { gx = best.x; gy = best.y; }
      }
      return gy * m.gw + gx;
    };
    const cells = places.map((p) => cellOf(p.st));
    const n = places.length;
    const out = Array.from({ length: n }, () => new Array(n).fill(null));
    for (let i = 0; i < n; i++) {
      const days = E.reachDays(M.H, M.B, m.gw, m.gh, cells[i], { kmPerCell: kpc, kmd: sp.kmd, road, cost: BIOME_COST });
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const d = days[cells[j]];
        if (d < Infinity) out[i][j] = { days: d, sea: 0 };
      }
      if (onProgress) onProgress((i + 1) / n);
      await new Promise((r) => setTimeout(r, 0)); // 画面が固まらないように
      if (!M) return out;
    }
    // 陸では行けない組：海を渡る道すじで
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (out[i][j]) continue;
        const raw = findTrail([places[i].st.x, places[i].st.y], [places[j].st.x, places[j].st.y], { raw: true });
        if (Array.isArray(raw)) continue;
        const info = cellTrailInfo(raw.pts);
        const v = { days: info.eff / sp.kmd + info.seaKm / ship.kmd, sea: info.seaKm / ship.kmd };
        out[i][j] = v; out[j][i] = v;
      }
    }
    return out;
  }
  function fmtDays(d, sp) {
    if (d < 1) return `約${Math.max(1, Math.round(d * sp.kmd / sp.kmh))}時間`;
    if (d < 10) return `約${Math.round(d * 2) / 2}日`;
    if (d < 60) return `約${Math.round(d)}日`;
    return `約${Math.round(d / 30 * 2) / 2}か月`;
  }
  function distanceTable() {
    const all = tablePlaces();
    const MAX = 14;
    const places = all.slice(0, MAX);
    let mode = PREF.reachMode || 'walk';
    const box = h('div', { class: 'stack dist-table-box' });
    const status = h('p', { class: 'small muted' });
    const wrap = h('div', { class: 'dist-wrap' });
    let result = null;
    const t0 = () => TRAVEL.find((x) => x.id === mode) || TRAVEL[0];
    const render = () => {
      clear(wrap);
      if (!result) return;
      const sp = speedOf(t0());
      const table = h('table', { class: 'dist-table' },
        h('thead', null, h('tr', null, h('th', null, ''), places.map((p) => h('th', { scope: 'col' }, h('span', null, p.name))))),
        h('tbody', null, places.map((p, i) => h('tr', null, h('th', { scope: 'row' }, p.name), places.map((q, j) => {
          if (i === j) return h('td', { class: 'self' }, '—');
          const v = result[i][j];
          const km = kmBetween([p.st.x, p.st.y], [q.st.x, q.st.y]);
          if (!v) return h('td', { class: 'none', title: '道すじが見つかりません' }, '×');
          return h('td', { title: `${p.name} → ${q.name}：${fmtDays(v.days, sp)}${v.sea ? `（うち船 ${fmtDays(v.sea, speedOf(TRAVEL[3]))}）` : ''}・直線 ${fmtKm(km)}` },
            h('strong', null, fmtDays(v.days, sp).replace('約', '')), v.sea ? h('span', { class: 'dist-sea' }, '船') : null, h('span', { class: 'dist-km' }, fmtKm(km)));
        })))));
      wrap.appendChild(table);
    };
    const run = async () => {
      result = null;
      render();
      status.textContent = NS.UI.tf('計算しています…');
      try {
        result = await travelMatrix(places, mode, (f) => { status.textContent = NS.UI.tf('計算しています… {p}%', { p: Math.round(f * 100) }); });
      } catch (err) { status.textContent = NS.UI.tf('計算できませんでした'); return; }
      const sp = speedOf(t0());
      status.textContent = NS.UI.tf('{mode}（1日{km}km）で、地形と道を考えた日数です。海を渡る所は帆船（船の印）。小さい数字は直線の距離。', { mode: t0().label, km: sp.kmd })
        + (all.length > MAX ? NS.UI.tf('地名が多いので、町や城を先に{max}か所まで出しています。', { max: MAX }) : '');
      render();
    };
    const modeSel = h('select', { class: 'input', 'aria-label': '旅の仕方', onchange: (e) => { mode = e.target.value; PREF.reachMode = mode; savePref(); run(); } },
      TRAVEL.filter((t) => t.id !== 'ship').map((t) => h('option', { value: t.id, selected: t.id === mode }, `${t.label}（1日${speedOf(t).kmd}km）`)));
    const csv = () => {
      const sp = speedOf(t0());
      const esc = (v) => /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
      const rows = [[''].concat(places.map((p) => p.name))].concat(places.map((p, i) => [p.name].concat(places.map((q, j) => (i === j ? '' : result && result[i][j] ? Math.round(result[i][j].days * 10) / 10 + '日' : '')))));
      return { text: rows.map((r) => r.map(esc).join(',')).join('\n'), sp };
    };
    box.append(UI.field('旅の仕方', modeSel), status, wrap);
    UI.modal({
      title: `道のり表（${M.map.name}）`, wide: true, body: box,
      actions: [
        { label: 'CSVで保存', onClick: () => { if (!result) return false; UI.download(UI.safeFilename(M.map.name + '_道のり表') + '.csv', '﻿' + csv().text, 'text/csv'); return false; } },
        { label: '閉じる', primary: true },
      ],
    });
    run();
  }

  /** 話の番号の札：地名の文字や、ほかの札と重ならない所に置く */
  function drawJourneyBadges(ctx, pl, rects) {
    const { v } = journeyHere();
    if (!v.length) return;
    const dark = pl === E.PALETTES.night;
    const red = dark ? '#ff9a86' : '#9b2d24';
    const u = Math.max(1, Math.min(2, M.W / 1100)) * (pathBoost > 1 ? Math.min(1.5, pathBoost) : 1);
    ctx.save();
    ctx.font = `700 ${10.5 * u}px "Noto Serif JP", "Hiragino Mincho ProN", serif`;
    // 場所ごとに、来た順の札をひとつの帯にまとめる
    const groups = new Map();
    v.forEach((q) => { if (!groups.has(q.id)) groups.set(q.id, { q, texts: [] }); groups.get(q.id).texts.push(chapterRuns(q.chapters)); });
    const taken = rects.slice();
    const hit = (r) => taken.some((o) => r.x0 < o.x1 + 2 && r.x1 > o.x0 - 2 && r.y0 < o.y1 + 2 && r.y1 > o.y0 - 2);
    groups.forEach(({ q, texts }) => {
      const hh = 15 * u; const gap = 3 * u;
      const ws = texts.map((t) => Math.max(15 * u, ctx.measureText(t).width + 9 * u));
      const W = ws.reduce((x, y) => x + y, 0) + gap * (ws.length - 1);
      const sx = 10 * q.s; const sy = 26 * q.s;
      // 置き場所の候補：左上・右上・左・右・上・左下
      const cands = [[q.x - sx - W, q.y - sy], [q.x + sx, q.y - sy], [q.x - sx - W - 4 * u, q.y - sy * 0.35], [q.x + sx + 4 * u, q.y - sy * 0.35], [q.x - W / 2, q.y - sy - hh], [q.x - sx - W, q.y + 6 * u]];
      let pos = cands[0];
      for (const c of cands) { const r = { x0: c[0], x1: c[0] + W, y0: c[1] - hh / 2, y1: c[1] + hh / 2 }; if (!hit(r)) { pos = c; break; } }
      taken.push({ x0: pos[0], x1: pos[0] + W, y0: pos[1] - hh / 2, y1: pos[1] + hh / 2 });
      let x = pos[0];
      texts.forEach((text, i) => {
        const w = ws[i];
        const y = pos[1];
        ctx.fillStyle = dark ? '#2a1c1a' : '#fbf6ea';
        ctx.strokeStyle = red;
        ctx.lineWidth = 1.3 * u;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y - hh / 2, w, hh, hh / 2); else ctx.rect(x, y - hh / 2, w, hh);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = red;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x + w / 2, y + 0.5 * u);
        x += w + gap;
      });
    });
    ctx.restore();
  }

  // ───── 年表の出来事（歴史地図） ─────
  /**
   * 年表の出来事を、地図の上の場所に結びつける。
   * 年表で場所を選んだ出来事はその場所、選んでいなければ出来事の名前・詳細に出てくる地名（地図にある素材の名前）
   */
  function historyEvents() {
    const p = P();
    const m = viewMap();
    const named = m.stamps.map((st) => ({ st, name: stampName(st) })).filter((x) => x.name && x.name.length >= 2);
    const out = [];
    (p.timeline || []).forEach((t, i) => {
      let hit = null; let auto = false;
      if (t.place) {
        const e = p.entries.find((x) => x.id === t.place);
        if (e) {
          const names = [e.name].concat(e.aliases || []).filter(Boolean);
          const st = m.stamps.find((x) => x.entryId === e.id) || (named.find((x) => names.includes(x.name)) || {}).st;
          if (st) hit = { st, name: e.name };
        }
      } else {
        // 名前を先に、なければ詳細から。長い名前を優先（「王都ルーネ」と「ルーネ」なら前者）
        for (const text of [t.title || '', t.desc || '']) {
          const found = named.filter((x) => text.includes(x.name)).sort((a, b) => b.name.length - a.name.length || text.indexOf(a.name) - text.indexOf(b.name))[0];
          if (found) { hit = { st: found.st, name: found.name }; auto = true; break; }
        }
      }
      if (hit) out.push({ n: i + 1, t, st: hit.st, place: hit.name, auto });
    });
    return out;
  }
  /** 出来事の番号の札（菱形の印）と、年代・出来事の短い文 */
  function drawHistory(ctx, pl, rects) {
    const evs = historyHere();
    if (!evs.length) return;
    const dark = pl === E.PALETTES.night;
    const ink = dark ? '#f0d79a' : '#5a3d12';
    const fill = dark ? '#3a2c12' : '#f4e2b0';
    const u = Math.max(1, Math.min(2, M.W / 1100));
    // 同じ場所の出来事はまとめる
    const groups = new Map();
    evs.forEach((ev) => { if (!groups.has(ev.st.id)) groups.set(ev.st.id, []); groups.get(ev.st.id).push(ev); });
    const taken = rects.slice();
    const hit = (r) => taken.some((o) => r.x0 < o.x1 + 2 && r.x1 > o.x0 - 2 && r.y0 < o.y1 + 2 && r.y1 > o.y0 - 2);
    ctx.save();
    groups.forEach((list) => {
      const st = list[0].st;
      const a = AS.BY_ID[st.a];
      const sc = st.s || 1;
      const top = a ? st.y + a.box[1] * sc : st.y - 20;
      const right = a ? st.x + a.box[2] * sc : st.x + 12;
      const left = a ? st.x + a.box[0] * sc : st.x - 12;
      const nums = list.map((ev) => ev.n).join('・');
      ctx.font = `700 ${10 * u}px "Noto Serif JP", "Hiragino Mincho ProN", serif`;
      const dW = Math.max(16 * u, ctx.measureText(nums).width + 12 * u); const dH = 16 * u;
      // 印：絵の右上、だめなら左上・真上
      const cands = [[right + 2 * u, top + dH * 0.2], [left - dW - 2 * u, top + dH * 0.2], [st.x - dW / 2, top - dH - 2 * u], [right + 2 * u, st.y - dH]];
      let pos = cands[0];
      for (const c of cands) { const r = { x0: c[0], x1: c[0] + dW, y0: c[1], y1: c[1] + dH }; if (!hit(r)) { pos = c; break; } }
      taken.push({ x0: pos[0], x1: pos[0] + dW, y0: pos[1], y1: pos[1] + dH });
      // 旗の形（左に三角の切れ込み）
      const [x0, y0] = pos;
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(x0 + dW, y0); ctx.lineTo(x0 + dW - 4 * u, y0 + dH / 2); ctx.lineTo(x0 + dW, y0 + dH); ctx.lineTo(x0, y0 + dH); ctx.closePath();
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = ink; ctx.lineWidth = 1.2 * u; ctx.stroke();
      ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(nums, x0 + (dW - 4 * u) / 2, y0 + dH / 2 + 0.5 * u);
      // 短い文（いちばん古い出来事）：「312年 星降りの夜」
      const ev = list[0];
      const when = String(ev.t.when || '').replace(/^(王国暦|帝国暦|聖暦|新暦|旧暦|暦)/, '').trim();
      let text = [when, ev.t.title].filter(Boolean).join(' ');
      if (list.length > 1) text += ` ほか${list.length - 1}件`;
      if (text.length > 18) text = text.slice(0, 17) + '…';
      if (!text) return;
      ctx.font = `600 ${10.5 * u}px "Noto Serif JP", "Hiragino Mincho ProN", serif`;
      const tw = ctx.measureText(text).width;
      const onRight = pos[0] >= st.x;
      const tx = onRight ? x0 + dW + 3 * u : x0 - 3 * u - tw;
      const r = { x0: tx, x1: tx + tw, y0: y0, y1: y0 + dH };
      if (hit(r) || r.x0 < 4 || r.x1 > M.W - 4) return;
      taken.push(r);
      drawText(ctx, text, tx + tw / 2, y0 + dH / 2, { size: 10.5 * u, weight: 600, color: ink, halo: pl.halo });
    });
    ctx.restore();
    taken.slice(rects.length).forEach((r) => rects.push(r));
  }
  /** 年表の出来事の一覧（地図の設定） */
  function historyPane() {
    const p = P();
    const evs = historyEvents();
    const unplaced = (p.timeline || []).length - evs.length;
    const rows = NS.Timeline.rowsOf(p); // 世界ごとの段に分けていれば、段の名前と色を添える
    const tones = NS.Timeline.tones(rows);
    if (!(p.timeline || []).length) return h('p', { class: 'small muted' }, '設定資料の「年表」に出来事を書くと、地図のその場所に年代つきの印を立てられます。');
    return h('div', { class: 'journey-list' },
      h('p', { class: 'small muted' }, '年表の出来事を、年表で選んだ場所（選んでいなければ、出来事の名前・詳細に出てくる地図の地名）に、年表の順の番号で示します。'),
      evs.map((ev) => h('div', { class: 'journey-row' },
        h('span', { class: 'journey-ch history-no' }, String(ev.n)),
        h('span', null, rows.length ? h('span', { class: 'muted small' }, h('i', { class: 'tl-mark tone-' + tones[NS.Timeline.rowIndex(rows, ev.t)] }), `${NS.Timeline.rowName(rows, NS.Timeline.rowIndex(rows, ev.t))}　`) : null, h('strong', null, ev.t.when || ''), ' ', ev.t.title || '（名前なし）', '　',
          h('button', { type: 'button', class: 'linkish', onclick: () => { M.sel = [{ k: 'stamp', id: ev.st.id }]; centerOn(ev.st.x, ev.st.y); renderInspector(); draw(true); } }, ev.place),
          ev.auto ? h('span', { class: 'muted small' }, '（文から）') : null,
          gridRef(ev.st.x, ev.st.y) ? h('span', { class: 'muted small' }, `［${gridRef(ev.st.x, ev.st.y)}］`) : null))),
      unplaced > 0 ? h('p', { class: 'small muted' }, `場所の分からない出来事が${unplaced}件あります（設定資料の「年表」で場所を選べます）。`,
        btn('年表を開く', { small: true, ghost: true, icon: 'clock', onClick: () => { NS.App.navigate('lore', { tab: 'timeline' }); } })) : null);
  }

  /** 物語の足どりの一覧（話ごとの行き先。押すとその場所へ） */
  function journeyPane() {
    const v = storyJourney();
    if (!v.length) {
      return h('p', { class: 'small muted' }, '本文に出てくる場所が、まだ地図とつながっていません。城や町の素材を選んで「設定資料とつなぐ」で場所を選ぶか、設定資料の「場所」と同じ名前を付けると、本文に出てくる順に道すじが引かれます。');
    }
    const byCh = new Map();
    v.forEach((q) => q.chapters.forEach((c) => { if (!byCh.has(c)) byCh.set(c, []); byCh.get(c).push(q); }));
    const p = P();
    const legs = journeyLegs();
    const mode = M.map.style.journeyTravel || 'walk';
    const travelSel = UI.field('旅の日数の目安', h('select', { class: 'input', onchange: (e) => { beginEditStyle(); M.map.style.journeyTravel = e.target.value; commit(); draw(); renderInspector(); } },
      TRAVEL.filter((t) => t.id !== 'ship').map((t) => h('option', { value: t.id, selected: mode === t.id }, `${t.label}（1日${speedOf(t).kmd}km）`)).concat([h('option', { value: 'none', selected: mode === 'none' }, '地図に出さない')])),
      '地形（山・森・湿地など）と道を考えた、いちばん楽な道すじで測ります。海を渡る所は帆船の日数です');
    const legRows = legs.length ? h('div', { class: 'journey-legs' }, legs.map((lg) => {
      const trip = legTrip(lg.info);
      // 同じ話の中での長い移動（時間の流れを確かめるきっかけに）
      const t = TRAVEL.find((x) => x.id === mode) || TRAVEL[0];
      const days = lg.info.eff / speedOf(t).kmd + lg.info.seaKm / speedOf(TRAVEL.find((x) => x.id === 'ship')).kmd;
      const sameCh = lg.from.chapters.includes(lg.chapter);
      return h('div', { class: 'journey-leg' },
        h('span', { class: 'journey-ch' }, `第${lg.chapter}話`),
        h('span', null, `${lg.from.name} → ${lg.to.name}`),
        h('span', { class: 'muted' }, `約${fmtKm(lg.info.km)}${trip ? '・' + trip.replace(/^(徒歩|馬|馬車・隊商)/, '$1 ') : ''}`),
        sameCh && mode !== 'none' && days >= 1.5 ? h('span', { class: 'journey-warn' }, `第${lg.chapter}話の中に、${trip.replace(/^(徒歩|馬|馬車・隊商)/, '')}かかるほど離れた2か所が出てきます。旅の場面なら、時間の流れや地図の縮尺（1マス＝${M.map.style.kmPerCell || 4}km）を確かめてください`) : null);
    })) : null;
    return h('div', { class: 'journey-list' },
      h('p', { class: 'small muted' }, '本文に出てくる順に、地図の場所をつないでいます（設定資料の「場所」とつないだ素材、または同じ名前の素材）。'),
      Array.from(byCh.keys()).sort((a, b) => a - b).map((c) => h('div', { class: 'journey-row' },
        h('span', { class: 'journey-ch' }, `第${c}話`),
        h('span', { class: 'journey-places' }, byCh.get(c).map((q, i) => [i ? h('span', { class: 'muted' }, ' → ') : null,
          h('button', { type: 'button', class: 'linkish', title: (p.chapters[c - 1] || {}).title || '', onclick: () => { M.sel = [{ k: 'stamp', id: q.stampId }]; centerOn(q.x, q.y); renderInspector(); draw(true); } }, q.name)])))),
      legRows ? h('h4', { class: 'journey-h' }, '道のりと日数') : null, legRows, travelSel);
  }
  function beginEditStyle() { pushUndo(); }

  /** 地図の地名のうち、設定資料の「場所」にまだないもの（町や城の名前と、国・川・山脈・森・砂漠・湿原・海などの文字） */
  function placeNamesToRegister() {
    const p = P();
    const m = M.map;
    const have = new Set(p.entries.map((e) => e.name));
    const out = [];
    const seen = new Set();
    const KIND = { region: '国', area: '地方', sea: '海', river: '川', city: '都市', place: '地名' };
    m.stamps.forEach((s) => {
      if (!s.name || s.entryId || have.has(s.name) || seen.has(s.name)) return;
      const a = AS.BY_ID[s.a];
      if (!a || a.creature) return;
      seen.add(s.name);
      out.push({ kind: /^王都/.test(s.name) ? '王都' : a.label, name: s.name, x: s.x, y: s.y, stamp: s });
    });
    m.labels.forEach((lb) => {
      const t = (lb.text || '').trim();
      if (!t || lb.style === 'title' || have.has(t) || seen.has(t) || t.length > 16) return;
      let kind = KIND[lb.style] || '';
      if (/山脈$/.test(t)) kind = '山脈'; else if (/(森|森林|樹海)$/.test(t)) kind = '森'; else if (/密林$/.test(t)) kind = '密林'; else if (/砂漠$/.test(t)) kind = '砂漠'; else if (/(湿原|湿地|沼地)$/.test(t)) kind = '湿原'; else if (/川$/.test(t)) kind = '川'; else if (/[湖沼池]$/.test(t)) kind = '湖'; else if (/(海峡|水道)$/.test(t)) kind = '海峡'; else if (/湾$/.test(t)) kind = '湾'; else if (/[海洋]$/.test(t)) kind = '海'; else if (/大陸$/.test(t)) kind = '大陸';
      if (!kind && lb.style === 'range') kind = '地形';
      if (!kind) return;
      seen.add(t);
      out.push({ kind, name: t, x: lb.x, y: lb.y, label: lb });
    });
    return out;
  }
  async function registerPlaceNames(todo) {
    const p = P();
    const m = M.map;
    const kinds = {};
    todo.forEach((t) => { kinds[t.kind] = (kinds[t.kind] || 0) + 1; });
    const sum = Object.keys(kinds).map((k) => `${k}${kinds[k]}`).join('、');
    if (!(await UI.confirm(`地図の地名${todo.length}件（${sum}）を、設定資料の「場所」に登録します。国の中にある地名は、その国を「所在地」にします。`, { okLabel: '登録する' }))) return;
    // 設定資料の項目は地図の「元に戻す」では消えないので、取り消しは知らせの「取り消す」で
    const madeIds = [];
    const linked = [];
    // 国を先に作り、ほかの地名の所在地にする
    const countryOf = (x, y) => {
      const ar = m.areas.find((a) => a.name && a.points && a.points.length > 2 && A.inside(x, y, a));
      if (!ar) return '';
      const e = p.entries.find((q) => q.type === 'place' && q.name === ar.name);
      return e ? e.id : '';
    };
    const sorted = todo.slice().sort((a, b) => (b.kind === '国') - (a.kind === '国'));
    sorted.forEach((t) => {
      const e = NS.Lore.newEntry('place', t.name);
      e.fields.kind = t.kind;
      if (!/^(国|海|海峡|湾|大陸)$/.test(t.kind)) e.fields.parent = countryOf(t.x, t.y);
      if (t.stamp && t.stamp.note) e.fields.desc = t.stamp.note;
      p.entries.push(e);
      madeIds.push(e.id);
      if (t.stamp) { t.stamp.entryId = e.id; linked.push(t.stamp); }
    });
    commit();
    draw();
    renderInspector();
    toast(`${todo.length}件の地名を設定資料の「場所」に登録しました`, null, { label: '取り消す', onClick: () => {
      const ids = new Set(madeIds);
      p.entries = p.entries.filter((e) => !ids.has(e.id));
      linked.forEach((st) => { if (ids.has(st.entryId)) st.entryId = ''; });
      if (M && M.map) { commit(); draw(); renderInspector(); } else NS.App.touch();
      toast('登録を取り消しました');
    } });
  }

  // 地形に合わせて、山・丘・森などの自然の素材を置き直す（町や建物、文字はそのまま）
  const NATURE = new Set(['mountain', 'mountain-tall', 'mountain-snow', 'mountain-range', 'hill', 'tree-round', 'tree-conifer', 'tree-snow', 'tree-jungle', 'tree-palm', 'reeds', 'dune', 'rocks']);
  const MOUNTAINS = new Set(['mountain', 'mountain-tall', 'mountain-snow', 'mountain-range', 'hill']);
  function replantDialog() {
    const m = M.map;
    const cM = m.stamps.filter((x) => MOUNTAINS.has(x.a)).length;
    const cT = m.stamps.filter((x) => NATURE.has(x.a) && !MOUNTAINS.has(x.a)).length;
    const chM = h('input', { type: 'checkbox', checked: true });
    const chT = h('input', { type: 'checkbox', checked: false });
    UI.modal({
      title: '山・森を置き直す',
      body: h('div', { class: 'stack' },
        h('p', { class: 'small muted' }, '今の地形（高さ・地面の種類）に合わせて、自然の素材を自動で置き直します。町・建物・文字・道などはそのままです。手で置いた山や木も置き直されます（「元に戻す」で戻せます）。'),
        h('label', { class: 'check' }, chM, `山・丘（今 ${cM}個）`),
        h('label', { class: 'check' }, chT, `森・湿地・砂丘・岩（今 ${cT}個）`)),
      actions: [
        { label: 'キャンセル', ghost: true },
        { label: '置き直す', primary: true, onClick: () => {
          if (!chM.checked && !chT.checked) return;
          pushUndo();
          const planted = E.autoStamps(m, M.H, M.B, (m.seed || 1) + Date.now() % 997);
          const fresh = m.real ? E.thinTrees(planted, m.gw, m.cell, M.B, m.seed || 1, E.symbolScale(m)) : planted; // 現実の地図は森が広いので、木の数をおさえる
          const want = (a) => (MOUNTAINS.has(a) ? chM.checked : NATURE.has(a) ? chT.checked : false);
          const added = fresh.filter((x) => want(x.a)); const Z = m.real && m.real.own && NS.RealZoom; const was = Z ? NS.RealMap.KIT.wildBlocks(m).bits : null;
          m.stamps = m.stamps.filter((x) => !want(x.a)).concat(added);
          if (Z) Z.replanted(m, added, was, chM.checked && chT.checked); // 拡大したとき、「本人が植えた木」と取りちがえないように
          sortStamps();
          M.sel = [];
          commit();
          draw();
          renderInspector();
          toast('置き直しました');
        } },
      ],
    });
  }

  // 見本のために読み込んだ画像を、少しの間だけ覚えておく（同じ画像を何度も読まない）
  const photoMem = new Map();
  /**
   * 貼った画像を返す。まだ読めていなければ null を返し、読めたら again() を呼ぶ
   * （呼んだ側が、見本を描き直す）
   */
  function previewPhoto(src, again) {
    const got = photoMem.get(src);
    if (got) return got === 'ng' || got === 'wait' ? null : got;
    photoMem.set(src, 'wait');
    PHOTO.load(src).then((im) => {
      photoMem.set(src, im);
      // 覚えるのは3枚まで（古いものから忘れる）
      if (photoMem.size > 3) photoMem.delete(photoMem.keys().next().value);
      if (again) again();
    }, () => { photoMem.set(src, 'ng'); });
    return null;
  }

  /** 地図データの小さな見本を描く（地形・線・素材） */
  function drawMapPreview(canvas, m) {
    const n = m.gw * m.gh;
    const H = E.decodeHeights(m.height, n);
    const B = E.decodeBiomes(m.biome, n);
    const ph = Math.round(canvas.width * m.gh / m.gw);
    if (canvas.height !== ph) canvas.height = ph;
    const ctx = canvas.getContext('2d');
    const res = canvas.width / (m.gw * m.cell);
    const img = ctx.createImageData(canvas.width, canvas.height);
    E.renderTerrain(m, H, B, img, 0, 0, canvas.width, canvas.height, res);
    ctx.putImageData(img, 0, 0);
    // 貼った地図の画像。まだ読めていないときは、読めてから見本を描き直す
    // （線や素材より先に重ねないと、上下が入れ替わってしまうため）
    if (PHOTO.isOn(m)) {
      const im = previewPhoto(m.photo.src, () => { if (canvas.isConnected) drawMapPreview(canvas, m); });
      if (im) {
        ctx.save();
        ctx.setTransform(res, 0, 0, res, 0, 0);
        PHOTO.paint(ctx, m, im);
        ctx.restore();
      }
    }
    const plt = E.PALETTES[m.style.palette] || E.PALETTES.parchment;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    m.lines.forEach((ln) => {
      ctx.beginPath();
      ln.points.forEach((pt, i) => (i ? ctx.lineTo(pt[0] * res, pt[1] * res) : ctx.moveTo(pt[0] * res, pt[1] * res)));
      if (ln.kind === 'river' || ln.kind === 'stream') { ctx.strokeStyle = `rgb(${plt.shallow.join(',')})`; ctx.lineWidth = Math.max(0.8, 2 * res); ctx.setLineDash([]); }
      else if (ln.kind === 'border') { ctx.strokeStyle = 'rgba(80,40,40,0.8)'; ctx.lineWidth = 0.8; ctx.setLineDash([2.5, 2]); }
      else { ctx.strokeStyle = plt.road; ctx.lineWidth = Math.max(0.7, 1.6 * res); ctx.setLineDash([]); }
      ctx.stroke();
    });
    ctx.setLineDash([]);
    const pk = plt.assets;
    m.stamps.forEach((st) => {
      const sp = AS.sprite(st.a, st.v, pk, 1, st.tint);
      const k = st.s * res;
      ctx.setTransform(k * (st.f ? -1 : 1), 0, 0, k, st.x * res, st.y * res);
      ctx.drawImage(sp.canvas, sp.x0, sp.y0, sp.w, sp.h);
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#2b2118';
    ctx.font = '600 10px "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    m.labels.forEach((lb) => ctx.fillText(lb.text, lb.x * res, lb.y * res));
  }

  /** 囲んだ範囲を、詳しい地図にする */
  function regionDialog(rect) {
    const src = M.map;
    // 範囲の中のいちばん大きな国名・地名を、新しい地図の名前に
    const inside = src.labels.filter((lb) => lb.x >= rect.x0 && lb.x <= rect.x1 && lb.y >= rect.y0 && lb.y <= rect.y1 && (lb.style === 'region' || lb.style === 'area'))
      .sort((a, b) => (b.size || 0) - (a.size || 0));
    const name = h('input', { class: 'input', type: 'text', value: inside.length ? inside[0].text + '全図' : src.name + '（詳細）', 'aria-label': '新しい地図の名前' });
    const rivers = h('input', { type: 'checkbox', checked: true });
    const preview = h('canvas', { class: 'gen-preview', width: 300, height: 200, 'aria-label': 'プレビュー' });
    const info = h('p', { class: 'small' });
    let seed = Math.floor(Math.random() * 1e6);
    let result = null;
    const run = () => {
      try {
        result = E.regionMap(src, M.H, M.B, rect, { name: name.value.trim(), seed, rivers: rivers.checked });
      } catch (e) { info.textContent = e.message; result = null; return; }
      drawMapPreview(preview, result.map);
      const m = result.map;
      // 世界地図から切り出すとき：経緯の範囲と、高緯度で横に伸びた形を直す東西の縮め方
      const g = m.region && m.region.geo;
      const sg = g && E.mapGeo(src);
      const kx = sg ? Math.cos(g.ts * Math.PI / 180) * ((sg.lon1 - sg.lon0) / src.gw) / ((sg.lat0 - sg.lat1) / src.gh) : 1;
      const geoTxt = g ? `範囲は${geoRangeText(E.mapGeo(m))}です。` + (Math.abs(kx - 1) >= 0.05 ? `緯度${E.fmtGeo(g.ts, 'lat')}で縮尺が正しくなるよう、東西を${Math.round(kx * 100)}%に${kx < 1 ? '縮め' : '広げ'}て、元の地図で${kx < 1 ? '横に伸びて' : '横につぶれて'}いた形を直します。` : '') : '';
      info.textContent = NS.UI.tf('約{z}倍に詳しくします（{w}×{h}マス・1マス＝{km}km）。{geo}町・城・道・川・国境・名前を引き継ぎ、山や森は新しい地形に合わせて置き直します。',
        { z: Math.round(result.zoom * 10) / 10, w: m.gw, h: m.gh, km: m.style.kmPerCell, geo: geoTxt });
    };
    rivers.addEventListener('change', run);
    UI.modal({
      title: '範囲を詳しい地図にする', wide: true,
      body: h('div', { class: 'gen-dialog' },
        h('div', { class: 'stack' },
          UI.field('新しい地図の名前', name),
          info,
          h('label', { class: 'check' }, rivers, '小さな川を足す（元の地図になかった支流など）'),
          btn('別の細かさで', { icon: 'dice', small: true, title: '入り江や起伏などの細部を、別の形で作り直します', onClick: () => { seed = Math.floor(Math.random() * 1e6); run(); } }),
          h('p', { class: 'small muted' }, '元の地図はそのまま残ります。新しい地図は地図の一覧に加わり、「地図の設定」から元の地図へ戻れます。')),
        h('div', { class: 'gen-preview-wrap' }, preview, h('p', { class: 'muted small' }, 'プレビュー'))),
      actions: [
        { label: 'キャンセル', ghost: true },
        { label: '詳しい地図を作る', primary: true, onClick: () => {
          if (!result) return false;
          result.map.name = name.value.trim() || result.map.name;
          P().maps.push(result.map);
          NS.App.touch();
          NS.App.navigate('map', { id: result.map.id });
          toast(`「${result.map.name}」を作りました`);
          return undefined;
        } },
      ],
    });
    setTimeout(run, 20);
  }

  /** 国に分ける（自動で作った国は、作り直すと入れ替わる。自分で描いた領域・国境・文字はそのまま） */
  function countriesDialog() {
    const m = M.map;
    const had = m.areas.some((a) => a.gen === 'country') || m.lines.some((l) => l.gen === 'country') || m.labels.some((l) => l.gen === 'country');
    const count = h('select', { class: 'input' }, h('option', { value: 0 }, '自動（陸の広さに合わせる）'),
      [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 20].map((n) => h('option', { value: n }, n + 'か国')));
    let seed = (m.seed || 1) + (M.countrySeed || 0);
    const names = h('input', { type: 'checkbox', checked: true });
    const caps = h('input', { type: 'checkbox', checked: !m.stamps.some((s) => s.a === 'castle' && s.name) });
    const herald = h('input', { type: 'checkbox', checked: !!PREF.countryHeraldry });
    const preview = h('canvas', { class: 'gen-preview', width: 300, height: Math.round(300 * m.gh / m.gw), 'aria-label': 'プレビュー' });
    let result = null;
    const run = () => {
      result = E.autoCountries(m, M.H, M.B, seed, { count: +count.value, names: names.checked, capitals: caps.checked, heraldry: herald.checked });
      // プレビュー：今の地図の上に国を塗る
      const ctx = preview.getContext('2d');
      const k = preview.width / M.W;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, preview.width, preview.height);
      ctx.drawImage(M.base, 0, 0, preview.width, preview.height);
      const lay = document.createElement('canvas');
      lay.width = preview.width;
      lay.height = preview.height;
      const lc = lay.getContext('2d');
      lc.setTransform(k, 0, 0, k, 0, 0);
      result.areas.forEach((ar) => {
        lc.beginPath();
        traceRings(lc, A.ringsOf(ar, 12));
        lc.closePath();
        lc.fillStyle = hexA(ar.color, 0.45);
        lc.fill();
      });
      lc.setTransform(1, 0, 0, 1, 0, 0);
      lc.globalCompositeOperation = 'destination-in';
      lc.drawImage(M.mask, 0, 0, preview.width, preview.height);
      ctx.drawImage(lay, 0, 0);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.strokeStyle = 'rgba(60,30,30,0.85)';
      ctx.lineWidth = 1 / k;
      ctx.setLineDash([3 / k, 2 / k]);
      result.borders.forEach((ln) => { ctx.beginPath(); ln.points.forEach((pt, i) => (i ? ctx.lineTo(pt[0], pt[1]) : ctx.moveTo(pt[0], pt[1]))); ctx.stroke(); });
      ctx.setLineDash([]);
      ctx.fillStyle = '#2b2118';
      ctx.font = '600 9px "Noto Sans JP", sans-serif';
      ctx.textAlign = 'center';
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      result.labels.forEach((lb) => ctx.fillText(lb.text, lb.x * k, lb.y * k));
      info.textContent = NS.UI.tf('{n}か国：', { n: result.count }) + result.labels.map((lb) => lb.text).join('・');
    };
    const info = h('p', { class: 'small muted' });
    [count, names, caps, herald].forEach((el) => el.addEventListener('change', run));
    herald.addEventListener('change', () => { PREF.countryHeraldry = herald.checked; savePref(); });
    UI.modal({
      title: '国に分ける', wide: true,
      body: h('div', { class: 'gen-dialog' },
        h('div', { class: 'stack' },
          h('p', { class: 'small muted' }, '陸を、山の尾根や大きな川を境にしながら国に分け、色・国境・国名を付けます。国名は仮のカタカナで、あとで「選択」から変えられます。'),
          UI.field('国の数', count),
          h('label', { class: 'check' }, names, '国名を付ける'),
          h('label', { class: 'check' }, caps, '首都の印を置く'),
          h('label', { class: 'check' }, herald, '国名の横に紋章の旗を置く（国の色・図柄は選んで変えられます）'),
          btn('別の分け方', { icon: 'dice', small: true, onClick: () => { seed = Math.floor(Math.random() * 1e6); run(); } }),
          had ? h('p', { class: 'small warn' }, '前に自動で作った国（塗り・国境・国名・首都）は、新しいものに入れ替わります。自分で描いた領域や文字はそのままです。') : null),
        h('div', { class: 'gen-preview-wrap' }, preview, info)),
      actions: [
        { label: 'キャンセル', ghost: true },
        { label: had ? '入れ替える' : '国に分ける', primary: true, onClick: () => {
          if (!result) return;
          pushUndo();
          if (!m.areas.length && !m.style.areaStyle) m.style.areaStyle = 'fill'; // はじめて国に分けた：範囲がはっきり見える塗り方で
          m.areas = m.areas.filter((a) => a.gen !== 'country').concat(result.areas);
          m.lines = m.lines.filter((l) => l.gen !== 'country').concat(result.borders);
          m.labels = m.labels.filter((l) => l.gen !== 'country').concat(result.labels);
          const caps2 = result.stamps;
          if (caps2.length) {
            const near = (st) => caps2.some((c) => Math.hypot(c.x - st.x, c.y - st.y) < 16) && AS.BY_ID[st.a] && ['山・丘', '木・植物'].includes(AS.BY_ID[st.a].cat) && !st.name;
            m.stamps = m.stamps.filter((st) => st.gen !== 'country' && !near(st)).concat(caps2);
          } else {
            m.stamps = m.stamps.filter((st) => st.gen !== 'country');
          }
          sortStamps();
          M.sel = [];
          commit();
          renderInspector();
          draw();
          toast(`${result.count}か国に分けました。${names.checked ? '人物の「国籍」でも選べます' : '国を選ぶと、名前・色・面積を確認できます'}`);
        } },
      ],
    });
    setTimeout(run, 20);
  }


  /** 舞台の星の1日が地球と違うとき、旅の「1日」の数え方の注意 */
  function dayNote() {
    const pl = stagePlanet();
    if (!pl || !pl.other || Math.abs(pl.dayHours - 24) < 2) return null;
    const r = Math.round(pl.dayHours / 24 * 100) / 100;
    return h('p', { class: 'small planet-day-note' }, `舞台「${pl.name}」の1日は${pl.dayHours}時間（地球の約${r}倍）です。旅の日数は「1日に進む距離」で数えるので、この星の1日で歩ける距離に直しておきましょう（目安：徒歩なら${Math.round(30 * Math.min(2, Math.max(0.5, r)))}km前後）。`);
  }

  /**
   * 海面の高さ（Wonderdraft の「海面を上げる・下げる」のように）：地形はそのままに、海の高さを変えて
   * 海岸線を自動で引き直す。下げると浅い海が陸に、上げると低い陸が海に（低い所から沈む）
   */
  function seaLevelRow() {
    const m = M.map;
    let land = 0;
    for (let i = 0; i < M.H.length; i++) if (M.H[i] > 0) land++;
    const pct = Math.round(land / M.H.length * 100);
    const shift = (d) => {
      pushUndo();
      for (let i = 0; i < M.H.length; i++) M.H[i] = Math.max(-1, Math.min(1, M.H[i] + d));
      // 沈んだ所の山や木（名前のないもの）は取り除く
      m.stamps = m.stamps.filter((st) => {
        const a = AS.BY_ID[st.a];
        if (!a || !(a.cat === '山・丘' || a.cat === '木・植物') || st.name || st.entryId) return true;
        return E.sampleH(M.H, m.gw, m.gh, m.cell, st.x, st.y) > 0.005;
      });
      renderTerrainFull();
      commit(true);
      draw();
      renderInspector();
    };
    return h('div', { class: 'row wrap sea-level' },
      h('span', { class: 'small' }, `海面（陸 ${pct}%）`),
      btn('下げる（陸を広げる）', { icon: 'down', small: true, title: '海面を少し下げて、浅い海を陸にします', onClick: () => shift(0.025) }),
      btn('上げる（陸をせばめる）', { icon: 'up', small: true, title: '海面を少し上げて、低い陸を海に沈めます', onClick: () => shift(-0.025) }));
  }

  /** 色調（地図全体のフィルター）の欄：決まった色調と、細かい調整 */
  function gradeField(st, set) {
    const cur = E.normGrade(st.grade);
    const keyOf = () => Object.keys(E.GRADES).find((k) => { const g = E.GRADES[k]; return ['sat', 'bright', 'contrast', 'warm'].every((q) => Math.abs(g[q] - cur[q]) < 1e-3); }) || 'custom';
    const k0 = keyOf();
    const live = (q, v) => {
      // つまみを動かしている間は画面だけ変え、離したら保存する
      st.grade = Object.assign({}, E.normGrade(st.grade), { [q]: v });
      applyScreenGrade();
    };
    let started = false;
    const slider = (q, label, min, max, step, fmt) => {
      const out = h('span', { class: 'muted small range-out' }, fmt(cur[q]));
      const r = h('input', { type: 'range', class: 'range', min, max, step, value: cur[q], 'aria-label': label,
        oninput: (e) => { if (!started) { pushUndo(); started = true; } const v = parseFloat(e.target.value); out.textContent = fmt(v); live(q, v); },
        onchange: () => { started = false; const g = E.normGrade(st.grade); if (E.gradeIsNone(g)) delete st.grade; else st.grade = g; commit(); applyScreenGrade(); renderInspector(); } });
      return UI.field(label, h('div', { class: 'row' }, r, out));
    };
    const pct = (v) => Math.round(v * 100) + '%';
    return h('div', { class: 'grade-box' },
      UI.field('色調（地図全体のフィルター）', h('select', { class: 'input', onchange: (e) => {
        const g = E.GRADES[e.target.value];
        if (!g) return;
        set('grade', e.target.value === 'none' ? undefined : { sat: g.sat, bright: g.bright, contrast: g.contrast, warm: g.warm });
        if (e.target.value === 'none') delete st.grade;
        applyScreenGrade();
        renderInspector();
      } }, Object.keys(E.GRADES).map((k) => h('option', { value: k, selected: k === k0 }, E.GRADES[k].label)).concat(k0 === 'custom' ? [h('option', { value: 'custom', selected: true, disabled: true }, '自分で調整')] : [])),
      '画面と書き出す画像の両方にかかります'),
      h('details', { class: 'grade-detail' }, h('summary', { class: 'small' }, '細かく調整（彩度・明るさ・コントラスト・色温度）'),
        slider('sat', '彩度', 0, 2, 0.02, pct), slider('bright', '明るさ', 0.6, 1.4, 0.01, pct), slider('contrast', 'コントラスト', 0.6, 1.4, 0.01, pct),
        slider('warm', '色温度（青み ⇔ 黄み）', -1, 1, 0.05, (v) => (v > 0.02 ? '暖かい ' : v < -0.02 ? '冷たい ' : '') + Math.round(Math.abs(v) * 100))));
  }

  /** 経緯の範囲を日本語で（例：北緯21°〜86°・西経148°〜60°） */
  function geoRangeText(g) {
    const dp = Math.max(g.lon1 - g.lon0, g.lat0 - g.lat1) >= 10 ? 0 : 1;
    const f = (v) => String(Math.round(Math.abs(v) * 10 ** dp) / 10 ** dp);
    // lo＜hi。同じ側どうしは赤道（本初子午線）に近い方から、またぐときは南（西）から
    const rng = (lo, hi, pos, neg) => {
      if (lo >= 0) return `${pos}${f(lo)}°〜${f(hi)}°`;
      if (hi <= 0) return `${neg}${f(hi)}°〜${f(lo)}°`;
      return `${neg}${f(lo)}°〜${pos}${f(hi)}°`;
    };
    return `${rng(g.lat1, g.lat0, '北緯', '南緯')}・${rng(g.lon0, g.lon1, '東経', '西経')}`;
  }
  /** 地図の縮尺を、舞台の惑星の大きさと比べる（世界地図は横幅＝赤道一周に合わせられる） */
  function planetScaleRow() {
    const pl = stagePlanet();
    const m = M.map;
    if (!pl || !m) return null;
    const kpc = m.style.kmPerCell || 4;
    const widthKm = m.gw * kpc;
    const circ = pl.circumference;
    const where = `舞台「${pl.name}」`;
    if (E.isWorld(m)) {
      const want = E.cellKm(circ / m.gw);
      const ratio = widthKm / circ;
      if (Math.abs(ratio - 1) < 0.03) return h('p', { class: 'small muted planet-scale ok' }, `${where}の赤道一周（約${UI.fmtNum(circ)}km）と同じ縮尺です。距離や旅の日数は、この星の大きさで測られます。`);
      return h('div', { class: 'planet-scale warn' },
        h('p', { class: 'small' }, `この世界地図の横幅（約${UI.fmtNum(Math.round(widthKm))}km）は、${where}の赤道一周（約${UI.fmtNum(circ)}km）の${Math.round(ratio * 100) / 100}倍です。世界地図は、横幅をちょうど一周にすると、距離や旅の日数が正しく出ます。`),
        btn(`惑星の大きさに合わせる（1マス＝${want}km）`, { small: true, icon: 'ruler', onClick: () => { pushUndo(); m.style.kmPerCell = want; commit(); draw(); renderInspector(); UI.toast(`縮尺を1マス＝${want}kmにしました（横幅＝${pl.name}の一周）`, 'success'); } }));
    }
    if (widthKm > circ * 0.5) {
      return h('div', { class: 'planet-scale warn' }, h('p', { class: 'small' }, `この地図の横幅（約${UI.fmtNum(Math.round(widthKm))}km）は、${where}の一周（約${UI.fmtNum(circ)}km）の半分を超えています。国や地方の地図なら縮尺を小さくし、星全体の地図なら「マス目」を「経緯線（世界地図）」にしてください。`));
    }
    return null;
  }
  const MARK_NAME = { 66.56: '北極圏', 23.44: '北回帰線', 0: '赤道', '-23.44': '南回帰線', '-66.56': '南極圏' };
  /** 「35°30′N」を「北緯35度30分」に */
  function geoWords(v, axis) {
    const a = Math.round(Math.abs(v) * 60); const n = `${Math.floor(a / 60)}度${a % 60 ? a % 60 + '分' : ''}`;
    return (axis === 'lat' ? (v > 0 ? '北緯' : '南緯') : (((v + 180) % 360 + 360) % 360 - 180 > 0 ? '東経' : '西経')) + n;
  }
  /**
   * 「地図に重ねる線」：緯度と経度の線・マス目。はじめは「なし」。
   * 緯度と経度の線は、何の線かを、線の見本（細い線・太い線・点線）といっしょに、その場で書く。この地図に出ている線だけ
   */
  function linesPart(m, set) {
    const st = m.style; const geo = geoOf(m); const q = geo && geo.whole ? null : E.graticule(m, geo);
    const kind = q ? 'geo' : 'latlon'; const cur = st.grid === 'latlon' || st.grid === 'geo' ? kind : st.grid || 'none';
    const list = [['none', 'なし'], [kind, '緯度と経度の線' + (q || st.world ? '' : '（星全体の地図として）')], ['square', '方眼（四角いマス目）'], ['hex', '六角形のマス目（ヘックス）']];
    const pick = h('select', { class: 'input', onchange: (e) => {
      const v = e.target.value;
      pushUndo();
      if (v === kind && !(st.gridOpacity >= 0.35)) st.gridOpacity = 0.35;
      st.grid = v;
      commit(); draw(); renderInspector();
    } }, list.map(([v, l]) => h('option', { value: v, selected: v === cur }, l)));
    return [
      UI.field('地図に重ねる線', pick, cur === 'none' ? '緯度と経度の線や、マス目を、地図の上に重ねられます。' + (st.rhumb ? '海に広がる細い線は、飾りの「方位線」です。下の「方位線」の印を外すと消えます。' : '') : null),
      cur === kind ? lineNote(m, q) : null,
      cur === 'square' || cur === 'hex' ? UI.field('マスの大きさ', h('input', { class: 'input input-num', type: 'number', min: 2, max: 80, value: st.gridSize || 12, onchange: (e) => set('gridSize', Math.max(2, parseInt(e.target.value, 10) || 12)) })) : null,
      cur === 'square' ? h('label', { class: 'check', title: '方眼の列に A・B・C…、行に 1・2・3… の番地を振ります（「黒霧の森は F7」のように場所を言えます）' },
        h('input', { type: 'checkbox', checked: !!st.gridLabels, onchange: (e) => set('gridLabels', e.target.checked) }), 'マス目に番地（A1・B2…）を付ける') : null,
    ];
  }
  /** 緯度と経度の線の見方 */
  function lineNote(m, q) {
    const has = (v) => !q || q.marks.some((l) => l.v === v);
    const both = (a, b) => [a, b].filter(has).map((v) => MARK_NAME[v]).join('・');
    const row = (look, ...text) => h('li', null, h('i', { class: 'line-look' + (look ? ' ' + look : ''), 'aria-hidden': 'true' }), h('span', null, ...text));
    const tropic = both(23.44, -23.44); const polar = both(66.56, -66.56);
    const lat = q ? (q.lines.find((l) => l.axis === 'lat' && l.v) || {}).v : 30; const lon = q ? (q.lines.find((l) => l.axis === 'lon' && Math.abs(l.v % 180) > 1e-6) || {}).v : 150;
    const eg = [[lat, 'lat'], [lon, 'lon']].filter(([v]) => v).map(([v, axis]) => `「${E.fmtGeo(v, axis)}」は${geoWords(v, axis)}`);
    const earth = !!(m.real || (m.region && m.region.laea)); // 現実の世界の地図か（空想の世界では「地球」と書かない）
    const day = has(23.44) ? (has(-23.44) ? '夏至や冬至の日' : '夏至の日') : '冬至の日';
    return h('div', { class: 'line-key small' },
      h('p', null, `緯度と経度の線です。${earth ? '地球の上' : '世界の中'}の位置を表す目印で、国境や道ではありません。`),
      h('ul', null,
        row('', '細い線：横が緯度（北か南か）、縦が経度（東か西か）'),
        has(0) ? row('thick', '太い線：赤道（北極と南極の、ちょうど真ん中）') : null,
        tropic ? row('dash', `点線：${tropic}（${day}に、太陽が真上に来る所）`) : null,
        polar ? row('dash', `点線：${polar}の境目（ここより${has(66.56) ? (has(-66.56) ? '北や南' : '北') : '南'}では、太陽が1日じゅう沈まない日があります）`) : null),
      eg.length ? h('p', null, `地図のはしの数字は、${eg.join('、')}のことです。`) : null,
      q && q.bent ? h('p', null, '丸い地球を平らに写しているので、線は少し曲がります。') : null,
      !earth && (tropic || polar) ? h('p', null, '点線の場所は地球と同じくらい傾いた星として、引いています。') : null,
      h('p', null, '消すときは上の欄で「なし」を選びます。枠や題名は、そのまま残ります。'));
  }
  /**
   * 「地図の設定」の中の「貼った地図の画像」。
   * 濃さを変える・出す / 隠す・入れ替える・取りはずす
   */
  /**
   * 貼った画像から陸と海を読み取り、夢筆の地形の「新しい地図」を作る（読み取りは js/mapshape.js）。
   * 今の地図はそのまま残す（置いた町・道・国の範囲・地名を失わないため）。
   */
  function readShape(m) {
    if (!m || !m.photo || !m.photo.src) return;
    const shot = h('canvas', { class: 'mp-shot', width: 320, height: 200 });
    const name = h('input', { class: 'input', type: 'text', value: (m.name || '地図') + '（地形）', maxlength: 60 });
    const climate = h('select', { class: 'input' }, Object.keys(E.CLIMATES).filter((k) => k !== 'world').map((k) => h('option', { value: k, selected: k === (m.style && m.style.climate) || (k === 'temperate' && !(m.style && m.style.climate)) }, E.CLIMATES[k].label)));
    const addTowns = h('input', { type: 'checkbox' });
    const go = btn('この形で地図を作る', { icon: 'check', primary: true, onClick: () => {
      const mask = shape.mask();
      if (!mask) return;
      const g = shape.grid();
      const made = E.newMap(name.value.trim() || '読み取った地図', {
        preset: 'continent', grid: [g.gw, g.gh], landMask: mask,
        palette: (m.style && m.style.palette) || 'parchment', climate: climate.value,
        biome: true, stamps: true, rivers: true, towns: addTowns.checked, names: addTowns.checked, countries: false, landmarks: addTowns.checked,
      });
      if (m.style && m.style.kmPerCell > 0) made.style.kmPerCell = m.style.kmPerCell;
      close();
      shape.stop();
      P().maps.push(made);
      NS.App.touch();
      NS.App.navigate('map', { id: made.id });
      toast(`「${made.name}」を作りました。元の地図は、そのまま残っています`);
    } });
    go.disabled = true;
    let shape = null;
    shape = NS.MapShapePane.part({ onChange: () => { if (!shape) return; shape.paint(shot); go.disabled = !shape.mask(); } });
    const close = UI.modal({
      title: '画像から陸と海を読み取る', wide: true,
      onClose: () => shape.stop(),
      body: h('div', { class: 'mp' },
        h('div', { class: 'stack mp-lead' },
          h('p', { class: 'small' }, '貼った画像の色や線から、陸と海の形を読み取って、夢筆の地形（海岸・山・森）の地図を新しく作ります。'),
          h('p', { class: 'small muted' }, 'いまの地図はそのまま残ります。置いた町・道・国の範囲・地名も、そのままです。')),
        h('div', { class: 'mp-shot-wrap' }, shot, h('p', { class: 'muted small' }, '読み取った形（緑＝陸・青＝海）')),
        h('div', { class: 'stack mp-form' },
          UI.field('新しい地図の名前', name),
          shape.el,
          UI.field('気候', climate, '地面の塗り分け（森・雪・砂漠・密林）と、木の種類が変わります'),
          h('label', { class: 'check' }, addTowns, h('span', null, '町と道も自分で置く（仮の地名つき。あとで名前を変えられます）')))),
      actions: [{ label: 'キャンセル', ghost: true }, go],
    });
    shot.addEventListener('click', (ev) => { if (shape.pickAt(shot, ev.clientX, ev.clientY)) ev.preventDefault(); });
    const grid = PHOTO.gridFor(m.photo.w, m.photo.h);
    PHOTO.load(m.photo.src).then((img) => shape.setSource(img, m.photo.w, m.photo.h, grid.gw, grid.gh), () => {});
  }

  function photoPart(m) {
    const box = h('div', { class: 'map-photo-part' });
    const file = h('input', { type: 'file', accept: PHOTO.TYPES.join(','), class: 'visually-hidden' });
    const note = h('p', { class: 'small muted' });
    let keep = false;
    file.onchange = async () => {
      const f = file.files && file.files[0];
      file.value = '';
      if (!f) return;
      note.classList.remove('mp-bad');
      note.textContent = NS.UI.tf('画像を読んでいます…');
      const had = !!(m.photo && m.photo.src);
      try {
        const out = await PHOTO.fromFile(f);
        pushUndo();
        const was = m.photo || {};
        m.photo = { src: out.src, w: out.w, h: out.h };
        if (keep && was.op) m.photo.op = was.op;
        if (keep && was.show === false) m.photo.show = false;
        photoChanged();
        renderInspector();
        toast(had ? '地図の画像を入れ替えました' : '地図に画像を貼りました');
      } catch (e) {
        note.classList.add('mp-bad');
        note.textContent = String((e && e.message) || e) || '画像を読めませんでした。';
      }
    };
    const pick = (again) => { keep = !!again; file.click(); };
    const build = () => {
      clear(box);
      const ph = m.photo;
      if (!ph || !ph.src) {
        box.append(
          h('p', { class: 'small muted' }, '自分で描いた地図や、ダウンロードした地図の画像を貼って、その上に町・道・国の範囲・地名を置けます。'),
          h('div', { class: 'row' }, btn('画像を貼る', { icon: 'image', small: true, onClick: () => pick(false) }), file),
          note,
          h('p', { class: 'small muted' }, '画像は、作品といっしょにあなたの端末にだけ保存します。人が作った地図を貼るときは、使ってよいかを確かめてください。'),
          h('p', { class: 'small muted' }, '貼ったあと、「陸と海を読み取る」で、絵の形から夢筆の地形の地図を新しく作ることもできます。'));
        return;
      }
      const op = h('input', { type: 'range', min: 20, max: 100, step: 5, value: Math.round(PHOTO.opacity(ph) * 100), class: 'range' });
      const opOut = h('span', { class: 'muted small range-out' }, Math.round(PHOTO.opacity(ph) * 100) + '%');
      op.addEventListener('input', () => { opOut.textContent = op.value + '%'; });
      op.addEventListener('change', () => {
        pushUndo();
        const v = Math.min(100, Math.max(20, +op.value || 100)) / 100;
        if (v >= 1) delete m.photo.op; else m.photo.op = Math.round(v * 100) / 100;
        photoChanged();
      });
      box.append(
        h('p', { class: 'small muted' }, `貼った画像：${ph.w}×${ph.h}・${PHOTO.size(Math.round(ph.src.length * 0.75))}`),
        UI.field('画像の濃さ', h('div', { class: 'row' }, op, opOut), '薄くすると、下の地形や、自分で塗った陸・海が透けて見えます'),
        // どういうときに使うものかが分からない、という知らせへの直し（2027-01-02）。
        // スマートフォンでは場所が狭いので、ふだんは 1 行だけにして、押したときに出す
        h('details', { class: 'hint-details' }, h('summary', { class: 'small' }, 'どういうときに使う？'),
          h('ul', { class: 'hint-list small muted' },
            h('li', null, '濃いまま（100%）：貼った絵を、そのまま地図として使うとき'),
            h('li', null, '薄くする：絵を下絵にして、「陸」「海・湖」でなぞって塗るとき。絵と同じ形の、夢筆の地図が作れます'),
            h('li', null, '塗り終わったら、下の「画像を出す」のチェックを外すと、絵だけが消えて、塗った形が残ります'),
            h('li', null, '「陸と海を読み取る」でうまく形が取れなかった所を、自分で直すときにも使えます'))),
        h('label', { class: 'check' }, h('input', {
          type: 'checkbox', checked: ph.show !== false, onchange: (e) => { pushUndo(); if (e.target.checked) delete m.photo.show; else m.photo.show = false; photoChanged(); renderInspector(); },
        }), '画像を出す'),
        h('div', { class: 'row' },
          btn('入れ替える', { icon: 'image', small: true, ghost: true, onClick: () => pick(true) }),
          btn('陸と海を読み取る', { icon: 'map', small: true, ghost: true, onClick: () => readShape(m) }),
          btn('取りはずす', { icon: 'trash', small: true, ghost: true, onClick: async () => {
            const yes = await UI.confirm('貼った地図の画像を、この地図から取りはずします。地図に置いた町・道・国の範囲・地名は残ります。', { title: '画像を取りはずしますか', okLabel: '取りはずす', danger: true });
            if (!yes) return;
            pushUndo();
            delete m.photo;
            photoChanged();
            renderInspector();
            toast('地図の画像を取りはずしました');
          } }),
          file),
        note,
        h('p', { class: 'small muted' }, '「地形」の層を隠すと、画像も隠れます（「レイヤー」で切り替えます）。'),
        h('p', { class: 'small muted' }, '「陸と海を読み取る」を押すと、絵の形から夢筆の地形の地図を新しく作ります。いまの地図はそのまま残ります。'));
    };
    build();
    return box;
  }

  function mapPane() {
    const p = P();
    const m = M.map;
    const st = m.style;
    const set = (k, v, terrain) => { pushUndo(); st[k] = v; if (terrain) renderTerrainFull(); commit(); draw(); };
    const toggle = (k, label, terrain) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!st[k], onchange: (e) => set(k, e.target.checked, terrain) }), label);
    const sel = (k, opts, label) => UI.field(label, h('select', { class: 'input', onchange: (e) => { set(k, e.target.value); renderInspector(); } }, opts.map(([v, l]) => h('option', { value: v, selected: String(st[k]) === v }, l))));
    const from = m.region && p.maps.find((x) => x.id === m.region.from);
    const geo = geoOf(m);
    const regionNote = from ? h('p', { class: 'small muted region-note' }, `「${from.name}」の一部を約${m.region.zoom}倍に詳しくした地図です。` + (geo && !geo.whole ? `範囲は${geoRangeText(geo)}です。` : ''),
      btn('元の地図を開く', { small: true, ghost: true, onClick: () => NS.App.navigate('map', { id: from.id }) })) : null;
    const realNote = m.real ? h('p', { class: 'small muted' }, '現実の世界の形から作った地図です。もとのデータは Natural Earth などの公開データで、国境は日本から見たものです。') : null;
    return section('地図の設定', regionNote, realNote,
      UI.field('貼った地図の画像', photoPart(m)),
      UI.field('名前', h('input', { class: 'input', type: 'text', value: m.name, onchange: (e) => {
        m.name = e.target.value || '地図';
        commit();
        draw();
        const o = M.view.querySelector('.map-select option[value="' + m.id + '"]');
        if (o) o.textContent = m.name;
      } })),
      UI.field('配色', h('select', { class: 'input', onchange: (e) => { set('palette', e.target.value, true); renderInspector(); } },
        Object.keys(E.PALETTES).map((k) => h('option', { value: k, selected: st.palette === k }, E.PALETTES[k].label)))),
      h('div', { class: 'grid-2' },
        sel('title', [['none', 'なし'], ['plain', '文字だけ'], ['banner', '帯（リボン）'], ['plaque', '額（飾り枠）']], '題名'),
        sel('frame', [['none', 'なし'], ['simple', 'シンプル'], ['ornate', '古地図風']], '枠')),
      linesPart(m, set),
      UI.field('国・領域の塗り方', h('select', { class: 'input', onchange: (e) => { set('areaStyle', e.target.value); renderInspector(); } },
        [['fill', '中まで塗る'], ['edge', 'ふちだけ塗る（うすれる色の帯）']].map(([v, l]) => h('option', { value: v, selected: (st.areaStyle || (E.PALETTES[st.palette] || {}).areaStyle || 'fill') === v }, l)))),
      UI.field('地名の大きさ', h('select', { class: 'input', onchange: (e) => { set('labelScale', parseFloat(e.target.value)); renderInspector(); } },
        [[0.65, 'とても小さく'], [0.8, '小さめ'], [1, 'ふつう'], [1.25, '大きめ'], [1.55, 'とても大きく']].map(([v, l]) => h('option', { value: v, selected: (st.labelScale || 1) === v }, l)))),
      UI.field('縮尺（1マス＝何km）', h('input', { class: 'input input-num', type: 'number', min: 0.01, step: 0.5, value: st.kmPerCell, onchange: (e) => { set('kmPerCell', Math.max(0.01, parseFloat(e.target.value) || 1)); renderInspector(); } }),
        `地図の横幅 ≒ ${UI.fmtNum(Math.round(m.gw * st.kmPerCell))} km`),
      planetScaleRow(),
      h('div', { class: 'grid-2' },
        UI.field('海岸の効果', h('select', { class: 'input', onchange: (e) => { set('coastFx', e.target.value, true); renderInspector(); } },
          [['glow', '明るいにじみ（Inkarnate 風）'], ['shadow', '濃い影（Wonderdraft 風）'], ['none', 'なし']].map(([v, l]) => h('option', { value: v, selected: (st.coastFx || 'glow') === v }, l)))),
        UI.field('海の水彩のしみ', h('select', { class: 'input', onchange: (e) => { set('stain', parseFloat(e.target.value), true); renderInspector(); } },
          (() => {
            const cur = st.stain != null ? +st.stain : ((E.PALETTES[st.palette] || {}).stain || 0);
            const opts = [[0, 'なし'], [0.2, 'うすく'], [0.35, 'ふつう'], [0.5, 'こく'], [0.7, 'とてもこく']];
            const near = opts.reduce((b, o) => (Math.abs(o[0] - cur) < Math.abs(b[0] - cur) ? o : b), opts[0]);
            return opts.map(([v, l]) => h('option', { value: v, selected: v === near[0] }, l));
          })()))),
      gradeField(st, set),
      UI.field('山・森の大きさ', h('select', { class: 'input', onchange: (e) => { set('symbolScale', parseFloat(e.target.value)); renderInspector(); } },
        (() => {
          const cur = E.symbolScale(m);
          const opts = [[0.4, 'とても小さく（大陸を細かく）'], [0.5, '小さく（世界地図）'], [0.7, 'やや小さく'], [1, 'ふつう（国・地方の地図）'], [1.3, '大きく']];
          const near = opts.reduce((b, o) => (Math.abs(o[0] - cur) < Math.abs(b[0] - cur) ? o : b), opts[0]);
          return opts.map(([v, l]) => h('option', { value: v, selected: v === near[0] }, l));
        })()), '自動で置く山・丘・木と、新しく置く山や木の大きさです。今ある山や森は「山・森を置き直す」で変わります'),
      h('div', { class: 'check-grid' },
        toggle('hillshade', '起伏の陰影', true), toggle('ripples', '海の波紋', true),
        toggle('scale', '縮尺'), toggle('vignette', '周辺を暗く'), toggle('texture', '紙の質感'), toggle('ice', '極地の氷', true), toggle('rhumb', '方位線'),
        h('label', { class: 'check', title: '町・城・遺跡・船などの右下に、やわらかい影を落とします' }, h('input', { type: 'checkbox', checked: st.stampShadow !== false, onchange: (e) => set('stampShadow', e.target.checked) }), '素材の影'),
        h('label', { class: 'check', title: '山や丘が海に迫る海岸に、崖の記号（岩の帯と、崖の上の縁から海へ向かうけば）を描きます' }, h('input', { type: 'checkbox', checked: st.cliffs !== false, onchange: (e) => set('cliffs', e.target.checked, true) }), '海岸の崖'),
        h('label', { class: 'check', title: '各話の本文に出てくる場所を、出てくる順に赤い点線でつなぎ、話の番号を付けます' }, h('input', { type: 'checkbox', checked: !!st.journey, onchange: (e) => { set('journey', e.target.checked); renderInspector(); } }), '物語の足どり'),
        h('label', { class: 'check', title: '設定資料の年表の出来事を、その場所に年代つきの印で示します' }, h('input', { type: 'checkbox', checked: !!st.history, onchange: (e) => { set('history', e.target.checked); renderInspector(); } }), '年表の出来事'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!st.legend, onchange: (e) => { set('legend', e.target.checked); renderInspector(); } }), '凡例'),
        h('label', { class: 'check', title: '町や城の名前が、ほかの名前・文字・町の絵と重ならないよう、下・右・左・上から置き場所を自動で選びます（名前の位置を決めた素材はそのまま）' },
          h('input', { type: 'checkbox', checked: st.declutter !== false, onchange: (e) => set('declutter', e.target.checked) }), '地名を重ねない'),
        h('label', { class: 'check', title: '海・湖・川の名前を、地図のならわしどおり斜めの字（斜体）にします（国土地理院の図式の傾斜体・海外の地形図の青い斜体）' },
          h('input', { type: 'checkbox', checked: st.waterSlant !== false, onchange: (e) => set('waterSlant', e.target.checked) }), '水の名前を斜体に')),
      st.legend ? sel('legendPos', [['br', '右下'], ['bl', '左下'], ['tr', '右上'], ['tl', '左上']], '凡例の位置') : null,
      st.ice && E.isWorld(m) ? UI.field('極の氷の広さ', h('select', { class: 'input', onchange: (e) => { set('iceEdge', parseFloat(e.target.value), true); renderInspector(); } },
        (() => {
          const cur = st.iceEdge > 0 ? st.iceEdge : 0.86;
          const opts = [[0.93, 'せまい'], [0.86, '地球くらい'], [0.72, '広い（寒い星）'], [0.55, 'とても広い（氷河期の星）'], [0.25, 'ほとんど氷（凍った星）']];
          if (!opts.some(([v]) => Math.abs(v - cur) < 0.005)) opts.push([cur, `舞台の星に合わせた広さ（緯度${Math.round(cur * 90)}度から）`]);
          return opts.sort((a, b) => b[0] - a[0]).map(([v, l]) => h('option', { value: v, selected: Math.abs(v - cur) < 0.005 }, l));
        })()), stagePlanet() && stagePlanet().other ? `舞台「${stagePlanet().name}」の平均気温は${stagePlanet().tempC}℃です` : '') : null,
      st.journey ? journeyPane() : null,
      st.history ? historyPane() : null,
      eraPane(),
      seaLevelRow(),
      h('div', { class: 'row wrap' },
        btn('山・森を置き直す', { icon: 'mountain', small: true, title: '今の地形（高さ・地面）に合わせて、山・丘・森などを自動で置き直します', onClick: replantDialog }),
        m.real ? null : btn('地形を作り直す', { icon: 'dice', small: true, onClick: () => newMapDialog(true) }), // 現実の形の地図では、空想の地形に置きかわってしまうので出さない
        btn('自動で国に分ける', { icon: 'flag', small: true, title: '陸を山や川を境にして国に分け、国境・国名・首都を付けます', onClick: countriesDialog }),
        btn('範囲を詳しい地図に', { icon: 'search', small: true, title: '地図の一部を囲んで、その範囲を拡大した詳しい地図を新しく作ります（世界地図 → 国 → 地方）', onClick: () => {
          M.regionPick = true;
          M.sel = [];
          setTool('pan');
          M.regionPick = true;
          if (NS.Shape.drawers()) setSheet(false);
          updateHint();
          draw();
        } }),
        btn('画像で保存', { icon: 'image', small: true, onClick: exportDialog })),
      h('div', { class: 'row wrap' },
        btn('地図を複製', { icon: 'copy', small: true, ghost: true, onClick: () => {
          const copy = JSON.parse(JSON.stringify(m));
          copy.id = UI.uid('m');
          copy.name += '（複製）';
          p.maps.push(copy);
          NS.App.touch();
          NS.App.navigate('map', { id: copy.id });
        } }),
        btn('地図を削除', { icon: 'trash', small: true, danger: true, ghost: true, onClick: async () => {
          if (!(await UI.confirm(`地図「${m.name}」を削除します。元に戻せません。`, { danger: true, okLabel: '削除' }))) return;
          p.maps.splice(p.maps.indexOf(m), 1);
          NS.App.touch();
          NS.App.navigate('map', p.maps[0] ? { id: p.maps[0].id } : {});
        } })),
      h('details', { class: 'hint-details' }, h('summary', { class: 'small' }, '操作のヒント'), h('ul', { class: 'hint-list small muted' },
        h('li', null, 'ホイール／ピンチで拡大縮小、スペース＋ドラッグ・2本指で移動'),
        h('li', null, '道具のキー：V 選択・H 移動・B 陸・N 海・R 起伏・G 地面・S 素材・F 散布・X 消す・L 道川・A 領域・T 文字・M 距離'),
        h('li', null, 'Q / E で回転、[ ] で大きさ、Ctrl+D で複製、Ctrl+Z で元に戻す'),
        h('li', null, '何もない所をドラッグで範囲選択、Shift+クリックで追加選択'),
        h('li', null, '地名の文字の下にある素材は、文字を選んだあと、同じ所をもう一度押す（クリック）と選べます'))));
  }

  V.TOOLS = TOOLS;
  /** 描きかけ（道・川・領域の点を打っている途中、距離を測っている途中、ドラッグ中）か。開き直すと消えるため */
  V.busy = () => !!(M && (M.draft || M.drag || (M.measure && !M.measure.done)));
  /** テストや外からの操作用：素材を選ぶ */
  V.selectStamps = function (ids) {
    if (!M || !M.map) return;
    if (M.low && !ids.every((id) => M.map.stamps.some((st) => st.id === id))) ZOOM.leave();
    M.sel = ids.filter((id) => M.map.stamps.some((st) => st.id === id)).map((id) => ({ k: 'stamp', id }));
    renderInspector();
    draw();
  };
  /** 使い方の案内用：開いている地図と、選んでいるもの（読むだけ） */
  V.current = () => (M && ZOOM.base()) || null;
  /** いま画面に出している地図（拡大している間は、くわしい地図） */
  V.shown = () => (M && M.map) || null;
  /** 拡大して、くわしい地図を見せているか（テストや案内用） */
  V.zoomed = () => (M ? ZOOM.state() : null);
  /** 動かしている間に、絵をずらしただけの回数と、描き直した回数（試験用） */
  V.glided = () => (M ? Object.assign({ on: GLIDE.on() }, GLIDE.count()) : null);
  /** もとの地図の座標 → 画面（ブラウザの窓）の座標（テストや案内用） */
  V.toScreen = (x, y) => {
    if (!M || !M.map || !M.canvas) return null;
    const [a, b] = ZOOM.toSheet(x, y); const r = M.stage.getBoundingClientRect();
    return [r.left + M.ox + a * M.zoom, r.top + M.oy + b * M.zoom];
  };
  V.selection = () => (M && M.sel ? M.sel.slice() : []);
  /** 地図の座標 (x, y) を押すと、何が選ばれるか（{ k, id }。何もなければ null） */
  V.hitAt = (x, y, finger) => { if (!M) return null; M.finger = !!finger; return hitTest(x, y); };
  /** 道具「領域」の、いまの様子：key 直している国・mode やり方・lit 光っている国・paint なぞった色がまだ出ているか */
  V.nation = () => (M ? { key: NAT.key, mode: NAT.mode(), lit: NAT.litKey(), paint: NAT.painting() } : null);
  /** 素材を、見せている地図の座標で（くわしい地図に出ていない物は、もとの地図から） */
  function stampHere(id) {
    const st = M.map.stamps.find((s) => s.id === id);
    if (st || !M.low) return st;
    const q = M.low.map.stamps.find((s) => s.id === id);
    if (!q) return undefined;
    const [x, y] = ZOOM.toSheet(q.x, q.y);
    return Object.assign({}, q, { x, y });
  }
  /** 使い方の案内用：素材が画面（ブラウザの窓）のどこに描かれているか（向きは考えない、おおよその枠） */
  V.stampRect = function (id) {
    if (!M || !M.map || !M.canvas) return null;
    const st = stampHere(id);
    if (!st) return null;
    const sp = AS.sprite(st.a, st.v, palKey(), 1, st.tint);
    const k = st.s || 1;
    let xa = sp.x0 * k;
    let xb = (sp.x0 + sp.w) * k;
    if (st.f) { const t = xa; xa = -xb; xb = -t; }
    const cr = M.stage.getBoundingClientRect();
    const left = cr.left + M.ox + (st.x + xa) * M.zoom;
    const right = cr.left + M.ox + (st.x + xb) * M.zoom;
    const top = cr.top + M.oy + (st.y + sp.y0 * k) * M.zoom;
    const bottom = cr.top + M.oy + (st.y + (sp.y0 + sp.h) * k) * M.zoom;
    return { left, top, right, bottom, width: right - left, height: bottom - top, cx: cr.left + M.ox + st.x * M.zoom, cy: cr.top + M.oy + st.y * M.zoom };
  };
  /** 使い方の案内用：素材が見えていなければ（画面の外や、スマートフォンの「詳細」の下）、見える所の真ん中へ動かす */
  V.revealStamp = function (id, opts) {
    if (!M || !M.map) return;
    const st = stampHere(id);
    const r = st && V.stampRect(id);
    if (!r) return;
    // 画面の縦の範囲 zone（使い方の案内の吹き出しのない所）の中に見えるよう、地図を上下に動かす（入らないときは false）
    const zone = opts && opts.zone;
    if (zone) {
      // 地図の見えている所（スマートフォンで下の「詳細」が開いているときは、その上まで）
      const zr = M.stage.getBoundingClientRect();
      const seenBottom = Math.min(zr.bottom, zr.top + viewCenter().cy * 2);
      const t = Math.max(zone.top, zr.top) + 8; const b = Math.min(zone.bottom, seenBottom) - 8;
      if (b - t < r.bottom - r.top) return false;
      if (r.top < t || r.bottom > b) {
        M.oy += (t + b) / 2 - (r.top + r.bottom) / 2;
        M.userMoved = true;
        draw(true);
      }
      return true;
    }
    // 指で押しにくいほど小さく描かれているときは、押しやすい大きさ（minPx）まで拡大して、真ん中に寄せる
    const minPx = (opts && opts.minPx) || 0;
    const size = Math.max(r.width, r.height);
    if (minPx && size > 0 && size < minPx && M.zoom < 16) {
      const wx = st.x + ((r.left + r.right) / 2 - r.cx) / M.zoom;
      const wy = st.y + ((r.top + r.bottom) / 2 - r.cy) / M.zoom;
      centerOn(wx, wy, Math.min(16, M.zoom * minPx / size));
      return;
    }
    const cr = M.stage.getBoundingClientRect();
    const vc = viewCenter();
    const bottom = cr.top + vc.cy * 2;
    if (r.cx < cr.left + 24 || r.cx > cr.right - 24 || r.cy < cr.top + 24 || r.cy > bottom - 24) centerOn(st.x, st.y);
  };
  NS.Views.map = V;
})(window.Tsuzuri = window.Tsuzuri || {});
