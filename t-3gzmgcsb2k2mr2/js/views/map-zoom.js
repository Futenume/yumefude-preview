if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 地図の拡大：「現実の世界」から作った地図を拡大すると、その所のくわしい地図（町・川・山・海岸・地名）に替わる
 *
 *   ・作品に保存するのは、もとの地図だけ。拡大して見ている間、画面の中身を、見えている所のこまかい地図（紙）に入れ替える。
 *     紙は保存しない（もとの地図とデータから、いつでも同じものを作れる）
 *   ・紙を作る計算は、画面の裏（js/realwork.js）で。絵も少しずつ描いて、でき上がってから入れ替える。
 *     それまでは、もとの地図を大きくした絵のまま（地図を動かす指は、止まらない）
 *   ・拡大したまま直したことは、もとの地図へ書き戻す（js/realzoom.js の back）
 *   ・地形や国の範囲を直す道具・距離を測る道具などは、もとの地図に戻ってから使う（TOOLS にない道具）
 *
 * 地図の画面（js/views/map.js）から、使う部品（kit）を受け取って働く：NS.MapZoom.make(kit)
 *   m.low … くわしい地図を見せている間の、もとの地図の控え（見せていなければ null）　m.sheet … その紙の番地
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const h = UI.h;
  const CELL = 4;
  /** 倍率 k（もとの地図の 2^k 倍）の紙は、画面での大きさが START〜その2倍のあいだ使う。境目で行ったり来たりしないよう、STAY の間は替えない */
  const START = 0.82;
  const STAY = [0.62, 1.95];
  /** くわしい地図の上で使える道具。ほかの道具は、もとの地図に描く */
  const TOOLS = new Set(['select', 'pan', 'stamp', 'label', 'path']);
  const LIST = { stamp: 'stamps', label: 'labels', path: 'lines', area: 'areas' };
  /** 紙ごとに別々に持つもの（js/views/map.js の M の中の名前）。ここにないもの（画面・道具・元に戻すの控えなど）は、紙を替えても続けて使う */
  const DOC = ['map', 'H', 'B', 'W', 'Hpx', 'res', 'base', 'baseCtx', 'img', 'mask', 'maskCtx', 'maskImg', 'detail', 'detailJob', 'detailReq', 'detailTimer',
    'scene', 'sceneDirty', 'sceneAdds', 'consistent', 'sceneStandIn', 'sceneRev', 'sceneJob', 'sceneTimer', 'vcache', 'viewJob', 'live', 'livePending', 'liveDirty', 'tpart', 'job',
    'reach', 'roadHash', 'roadHashKey', 'trailCache', 'countrySeed', 'kept', 'labelBoxes', 'lastTextRects', 'bare', 'tdirty', 'under', 'soft', 'partArea', 'sel', 'shown', 'nat',
    'editRev', 'contentRev', 'terrainView', 'terrainRev', 'terrainGen', 'sceneGen', 'maskRev'];
  const KINDS = ['stamps', 'lines', 'areas', 'labels'];
  /** 地図 m に置いた物ぜんぶ（拡大したときだけ出る物も入れて）。設定資料から、つないだ場所や生物をさがすときに使う */
  const stampsOf = (m) => { const l = (m && m.stamps) || []; const d = m && m.real && m.real.deep && m.real.deep.stamps; return Array.isArray(d) && d.length ? l.concat(d) : l; };
  /** 場所から決めて植えた木や山（数が多い）の id。直すと、ふつうの id に変わる（js/realzoom.js の back） */
  const natural = (id) => id.charCodeAt(0) === 122 && id.charCodeAt(1) === 110;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  let ready = null;
  /** 計算の部品を読み込む（大きなデータは、計算をする所が読む） */
  function load() {
    if (NS.RealZoom) return Promise.resolve();
    if (!ready) {
      ready = (async () => {
        // 1ファイル版（file:// では import() でファイルを読めない）は、部品を中に持っている（tools/build.mjs）
        for (const [name, file, inside] of [['RealMap', 'js/realmap.js', '__tsuzuriRealMap'], ['RealZoom', 'js/realzoom.js', '__tsuzuriRealZoom']]) {
          if (NS[name]) continue;
          if (typeof globalThis[inside] === 'function') globalThis[inside]();
          else await import(new URL(file, location.href).href + (NS.VERSION ? '?v=' + NS.VERSION.id : ''));
        }
      })().catch((e) => { ready = null; throw e; });
    }
    return ready;
  }

  function make(kit) {
    const M = () => kit.m();
    /** 開いている地図ごとの控え：map もとの地図、asked いま頼んでいる紙、job 絵を描いている紙、spare すぐ戻れるように残した紙 … */
    let Q = null;

    // ───── 中身の入れ替え ─────
    const take = (m) => { const d = {}; for (const k of DOC) d[k] = m[k]; return d; };
    const give = (m, d) => { for (const k of DOC) m[k] = d[k]; };
    /** 画面に出していない紙 d で、fn を動かす（終わったら、画面の紙に戻す） */
    function withDoc(d, fn) {
      const m = M(); const up = take(m); const low = m.low; const sheet = m.sheet;
      give(m, d); m.low = low || up; m.sheet = d.sheet;
      try { return fn(); } finally { Object.assign(d, take(m)); give(m, up); m.low = low; m.sheet = sheet; }
    }
    /** もとの地図の中身で、fn を動かす（国や地図全体の設定のパネルを作るときなど） */
    function withBase(fn) {
      const m = M(); if (!m || !m.low) return fn();
      const low = m.low; const s = m.sheet; const v = [m.zoom, m.ox, m.oy]; const b = baseView(m); const sel = down(m); const up = take(m);
      give(m, low); m.low = null; m.sheet = null; m.zoom = b.zoom; m.ox = b.ox; m.oy = b.oy; m.sel = sel; Q.inside = (Q.inside || 0) + 1;
      try { return fn(); } finally { Object.assign(low, take(m)); give(m, up); m.low = low; m.sheet = s; [m.zoom, m.ox, m.oy] = v; Q.inside--; }
    }
    /** もとの地図で数えた、見え方 */
    function baseView(m) {
      const s = m.sheet; if (!m.low || !s) return { zoom: m.zoom, ox: m.ox, oy: m.oy };
      return { zoom: m.zoom * s.f, ox: m.ox - s.X0 * CELL * m.zoom, oy: m.oy - s.Y0 * CELL * m.zoom };
    }
    const root = (m) => (m.low ? m.low.map : m.map);
    /** もとの地図の中身の版（変わったら、紙を作り直す） */
    const rev = (m) => { const d = m.low || m; return [d.editRev || 0, d.terrainRev || 0, d.map.style.era || ''].join('/'); };

    /** 紙で選んでいる物 → もとの地図の物（なければ、はずす） */
    function down(m) {
      const r = m.low.map; const src = m.map.sheet.src; const A = NS.Areas; const out = [];
      m.sel.forEach((q) => {
        const list = r[LIST[q.k]];
        if (list.some((o) => o.id === q.id)) { out.push({ k: q.k, id: q.id }); return; }
        if (q.k === 'area') { const a = m.map.areas.find((o) => o.id === q.id); const b = a && list.find((o) => A.keyOf(o) === A.keyOf(a)); if (b) out.push({ k: 'area', id: b.id }); return; }
        const from = src[q.id]; const id = from && from[1].find((x) => list.some((o) => o.id === x)); if (id) { out.push({ k: q.k, id }); return; }
        const l = q.k === 'label' && m.map.labels.find((o) => o.id === q.id); const b = l && l.group && r.areas.find((o) => A.keyOf(o) === l.group); if (b) out.push({ k: 'area', id: b.id }); // 紙にだけ出した国名：その国を
      });
      return out;
    }
    /** もとの地図（または前の紙）で選んでいた物 → 紙の物 */
    function up(sel, r, map) {
      const src = map.sheet.src; const A = NS.Areas; const out = [];
      sel.forEach((q) => {
        const list = map[LIST[q.k]];
        if (list.some((o) => o.id === q.id)) { out.push({ k: q.k, id: q.id }); return; }
        if (q.k === 'area') { const a = r.areas.find((o) => o.id === q.id); const b = a && list.find((o) => A.keyOf(o) === A.keyOf(a)); if (b) out.push({ k: 'area', id: b.id }); return; }
        const o = list.find((s) => src[s.id] && src[s.id][1].includes(q.id)); if (o) out.push({ k: q.k, id: o.id });
      });
      return out;
    }

    /** 紙 d（絵まで描き終えたもの）を、画面に出す */
    function enter(d) {
      const m = M(); const b = baseView(m); const had = m.sel.length; const r = root(m);
      let sel = up(m.sel.filter((q) => !natural(q.id)), r, d.map); const wish = Q.wish; const found = !!wish && d.map[LIST[wish.k]].some((o) => o.id === wish.id);
      if (found) { sel = [wish]; Q.wish = null; }
      kit.halt();
      if (!m.low) {
        m.low = take(m); // もとの地図は、下に敷く絵だけを残して、ほかの大きな絵は手放す
        ['vcache', 'live', 'livePending', 'liveDirty', 'detail', 'bare', 'under', 'soft', 'nat'].forEach((k) => { m.low[k] = null; }); m.low.kept = [];
      } else free(take(m));
      give(m, d); const s = m.sheet = d.sheet;
      m.zoom = b.zoom / s.f; m.ox = b.ox + s.X0 * CELL * m.zoom; m.oy = b.oy + s.Y0 * CELL * m.zoom;
      m.sel = sel; fresh(m); if (Q.spare !== d) forget(); Q.spare = null; quit(Q);
      kit.draw(true);
      if (had || found) kit.renderInspector();
      kit.updateHint();
      if (!UI.lsGet('tsuzuri.map.zoomSeen', false) && !document.documentElement.classList.contains('touring')) { UI.lsSet('tsuzuri.map.zoomSeen', true); UI.toast('拡大した所の、くわしい地図に替わりました。ここで直したことも、もとの地図に残ります', 'info'); }
    }
    /** すぐ戻れるように残しておいた紙を、手放す */
    function forget() { if (Q.spare) free(Q.spare); Q.spare = null; }
    /** もとの地図に戻る。quiet … 「詳細」は、そのまま（開いているボタンを、続けて動かすとき） */
    function leave(quiet) {
      const m = M(); if (!Q || !m || !m.low) return false;
      const b = baseView(m); const had = m.sel.length; const sel = down(m); const s = m.sheet;
      FAR.leave(); kit.halt(); const d = take(m); d.sheet = s; d.vcache = null; d.detail = null; d.sel = []; d.nat = null;
      give(m, m.low); m.low = null; m.sheet = null; m.zoom = b.zoom; m.ox = b.ox; m.oy = b.oy; m.sel = sel; fresh(m);
      forget(); if (s.rev === rev(m) && !d.sceneDirty) Q.spare = d; else free(d); // 中身が同じ間は、すぐ戻れるように残しておく
      kit.draw(true);
      if (!quiet && had) kit.renderInspector();
      kit.updateHint();
      return true;
    }
    /** 前の紙に合わせてあった、画面の上の印を忘れる */
    function fresh(m) { m.vertex = null; m.hover = null; m.tapAt = null; m.screen = null; m.adding = null; }
    /** 使わなくなった紙の、大きな絵を手放す */
    function free(d) { [d.base, d.mask].forEach((c) => { if (c && c.close) c.close(); else if (c) { c.width = 0; c.height = 0; } }); const pics = [d.scene && d.scene.canvas, d.soft && d.soft.canvas]; Object.values(d.under || {}).forEach((u) => pics.push(u.canvas, u.spare)); pics.forEach((c) => { if (c) { c.width = 0; c.height = 0; } }); d.under = null; d.soft = null; }

    // ───── いつ、どの紙がいるか ─────
    /** 見えている所に合う紙：{ k, f, x0, y0, x1, y1（見えている範囲。その倍率のマスで）, W, H }。もとの地図のままでよければ null */
    function want(m) {
      const Z = NS.RealZoom; const r = root(m); const b = baseView(m); const c = kit.viewCenter(); const p = [0, 0];
      Q.ground.from(clamp((c.cx - b.ox) / b.zoom / CELL, 0, r.gw), clamp((c.cy - b.oy) / b.zoom / CELL, 0, r.gh), p);
      const deep = Z.deepest(r, p[0], p[1]); const now = m.low ? m.sheet.k : 0; const q = b.zoom / 2 ** now;
      let k = Math.min(now, deep);
      if (!now || q < STAY[0] || (q >= STAY[1] && now < deep)) k = clamp(Math.floor(Math.log2(b.zoom / START)), 0, deep);
      if (!k) return null;
      const f = 2 ** k; const z = b.zoom / f * CELL; const W = r.gw * f; const H = r.gh * f;
      const w = { k, f, W, H, x0: clamp(-b.ox / z, 0, W), y0: clamp(-b.oy / z, 0, H), x1: clamp((m.cw - b.ox) / z, 0, W), y1: clamp((m.ch - b.oy) / z, 0, H) };
      return w.x1 - w.x0 > 1 && w.y1 - w.y0 > 1 ? w : null;
    }
    /** いま見せている紙が、見えている所を覆っているか */
    const covered = () => { const m = M(); const w = m.low && want(m); return !!w && covers(m.sheet, w, 1); };
    const covers = (s, w, e) => !!s && s.k === w.k && s.X0 <= w.x0 + e && s.Y0 <= w.y0 + e && s.X0 + s.gw >= w.x1 - e && s.Y0 + s.gh >= w.y1 - e;
    /** 紙の範囲：見えている所と、そのまわり g（画面の何倍か。少し動かしても、作り直さなくてよいように）。8マスずつ */
    function planOf(w, g) {
      const vw = w.x1 - w.x0; const vh = w.y1 - w.y0; const most = kit.coarse() ? 6e4 : 11e4;
      while (g > 0.02 && vw * vh * (1 + 2 * g) ** 2 > most) g -= 0.01;
      const lo = (v) => Math.floor(v / 8) * 8; const hi = (v) => Math.ceil(v / 8) * 8;
      const X0 = clamp(lo(w.x0 - vw * g), 0, w.W); const Y0 = clamp(lo(w.y0 - vh * g), 0, w.H);
      return { k: w.k, X0, Y0, gw: Math.min(w.W, Math.max(hi(w.x1 + vw * g), X0 + 40)) - X0, gh: Math.min(w.H, Math.max(hi(w.y1 + vh * g), Y0 + 40)) - Y0 };
    }
    /** 欄に打っている途中か（つまみや印は、のぞく。選ぶ欄は、選び終わるまで） */
    const typing = (m) => {
      const a = document.activeElement; if (!a || !m.inspector || !m.inspector.contains(a)) return false;
      return a.tagName === 'SELECT' ? a !== Q.picked : a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !/^(range|checkbox|radio|color|button)$/.test(a.type));
    };
    /** 地図の上でホイールを回した：打っていた欄は、打ち終わったことにする（地図を押したときと同じ） */
    function wheel() { const m = M(); if (Q && m && m.canvas && typing(m)) m.canvas.focus({ preventScroll: true }); }
    /** 紙を替えてよいときか（指で動かしている間・描きかけの間・つまみを動かしている間・欄に打っている間・窓が開いている間は、替えない） */
    const idle = (m) => !busy(m);
    function busy(m) {
      if (Q.press.size || performance.now() - Q.touch < 240) return 'press';
      if (m.drag || m.pinch || m.pointers.size || m.navigating) return 'move';
      if (m.draft || m.freehand || m.regionPick) return 'draw';
      return typing(m) ? 'type' : document.querySelector('.modal-overlay, .popover, .popmenu') ? 'dialog' : '';
    }
    const again = (ms) => { if (!Q.timer) Q.timer = setTimeout(look, ms); };

    /** 絵を描くたびに呼ばれる：目盛りを合わせ、少しおいて、紙がいるかを確かめる */
    function tick() { if (!Q) return; ruler(); again(140); }
    function look() {
      if (!Q) return; Q.timer = 0; const m = M(); if (!m || !m.map || Q.map !== root(m) || !Q.ready || Q.off) return;
      const w = want(m); const on = !!w && TOOLS.has(kit.tool()) && !(m.low || m).reach && !m.measure;
      if (away() !== !!Q.away) { Q.away = !Q.away; kit.updateHint(); }
      if (Q.spare && Q.spare.sheet.rev !== rev(m)) forget();
      if (!on) { drop(); if (m.low) { if (idle(m)) leave(); else again(200); } return; }
      const same = m.low && m.sheet.rev === rev(m);
      if (same && covers(m.sheet, w, 1)) { drop(); if (FAR.short(w)) { if (idle(m) && FAR.calm(m.lastInput || 0) && !m.viewJob && !m.sceneJob) FAR.ask(w); else again(300); } return; }
      if (Q.spare && !m.low) { if (Q.spare.sheet.rev === rev(m) && covers(Q.spare.sheet, w, 1)) { if (idle(m)) { drop(); enter(Q.spare); } else again(120); return; } }
      if (Q.done) { swap(m, w); return; }
      const a = Q.asked; if (a && a.rev === rev(m) && covers(a.plan, w, 1)) return; // もう頼んである
      const hand = m.navigating || m.drag || m.pinch; if ((hand && !early(m, w)) || m.job || m.tpart || !(m.low || m).scene || Q.wait > performance.now()) { again(hand ? 90 : 200); return; }
      if (!root(m).real.own) { adopt(m); return; }
      if (older(m)) { renew(m); return; }
      ask(m, w);
    }
    /**
     * 指を離す前から頼んでおくか。もっとくわしい紙がいる所まで広げたら、広げている途中でも頼む（計算は画面の裏なので、指の動きは重くならない）。
     * 広げていく間、見えている所はせまくなっていくので、途中で頼んだ紙の中に、たいてい収まる（そのぶん、まわりは少しだけにする。広いほど、できるのが遅くなる）
     */
    const early = (m, w) => !!m.pinch && w.k > (m.low ? m.sheet.k : 0) && m.zoom > m.pinch.zoom && Q.sent === rev(m) && !!Q.worker && root(m).real.own;
    /** 頼んでいた紙を、取りやめる */
    function drop() {
      if (!Q) return; if (Q.asked && Q.worker) { Q.worker.postMessage({ t: 'stop' }); FAR.halt(true); }
      if (Q.job) { cancelAnimationFrame(Q.job.raf); free(Q.job.doc); Q.job.canvas.width = 0; Q.job = null; kit.freeLayer('sheet'); }
      if (Q.done) { free(Q.done); Q.done = null; }
      if (Q.asked && M()) { unask(); kit.draw(true); } // いまの地図のまま：待たせていた、細かい絵を描く
      unask(); note('');
    }
    /** 描き終えた紙 Q.done を、よいときに画面に出す */
    function swap(m, w) {
      const d = Q.done; const s = d.sheet;
      if (s.rev !== rev(m) || s.k !== w.k || !near(s, w)) { drop(); again(0); return; } // 待つ間に、見る所や中身が変わった
      if (!idle(m)) { again(120); return; }
      Q.done = null; Q.asked = null; note(''); enter(d); again(60);
    }
    /** 見えている所の半分より多くを、覆っているか */
    const near = (s, w) => { const a = Math.min(s.X0 + s.gw, w.x1) - Math.max(s.X0, w.x0); const b = Math.min(s.Y0 + s.gh, w.y1) - Math.max(s.Y0, w.y0); return a > 0 && b > 0 && a * b > (w.x1 - w.x0) * (w.y1 - w.y0) * 0.5; };

    // ───── 計算を頼む ─────
    /** 計算をする所（画面とは別に動く）。使えない所（1ファイル版など）では null */
    function helper() {
      if (Q.worker || Q.slow) return Q.worker || null;
      try {
        const w = NS.MapLand.crew(); const q = Q;
        w.onmessage = (e) => { if (Q === q) got(e.data); };
        w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); if (Q !== q) return; w.terminate(); q.worker = null; q.slow = true; q.sent = ''; unask(); again(0); };
        Q.worker = w; Q.sent = '';
      } catch (e) { Q.slow = true; }
      return Q.worker || null;
    }
    function send(m) {
      const r = rev(m); if (Q.sent === r) return r; const d = m.low || m; const H = d.H.slice(); const B = d.B.slice();
      Q.worker.postMessage({ t: 'map', rev: r, map: Object.assign({}, d.map, { height: null, biome: null }), H, B }, [H.buffer, B.buffer]); Q.sent = r; return r;
    }
    function ask(m, w) {
      const no = Q.no = ++count; if (Q.job || Q.done) drop(); unask(); FAR.halt(true); const plan = planOf(w, m.pinch ? 0.04 : 0.25); Q.asked = { no, plan, rev: rev(m), k: w.k }; note('くわしい地図を作っています…', 0, FAR.fits(w) ? 1500 : 0);
      const hide = kit.hidden(m.low || m); const res = kit.coarse() ? 1.25 : 1.5;
      if (helper()) Q.worker.postMessage({ t: 'sheet', no, rev: send(m), plan, hide }); else slowly(m, no, plan, hide, res);
    }
    /** 画面の中で計算する（1段ごとに、画面を描く間をあける） */
    async function slowly(m, no, plan, hide, res) {
      const q = Q; const off = () => Q !== q || !q.asked || q.asked.no !== no; const breathe = () => new Promise((r) => { setTimeout(r, 12); }); const E = NS.MapEngine;
      try {
        await NS.RealMap.load(); if (off()) return; const d = m.low || m; const it = NS.RealZoom.derive(d.map, d.H, d.B, plan, { hide }); let r;
        for (;;) { r = it.next(); if (r.done) break; await breathe(); if (off()) return; }
        const s = r.value; const { H, B } = s; delete s.H; delete s.B; const pw = Math.round(s.gw * CELL * res); const ph = Math.round(s.gh * CELL * res); const img = new ImageData(pw, ph); const mask = new ImageData(pw, ph); let rows = 12;
        for (let y = 0; y < ph;) {
          const t = performance.now(); const y1 = Math.min(ph, y + rows); E.renderTerrain(s, H, B, img, 0, y, pw, y1, res, mask); rows = clamp(Math.round((y1 - y) * 14 / Math.max(1, performance.now() - t)), 2, 200); y = y1;
          await new Promise((k) => requestAnimationFrame(k)); if (off()) return;
        }
        got({ t: 'sheet', no, rev: q.asked.rev, sheet: s, H, B, res, w: pw, h: ph, img: img.data, mask: mask.data });
      } catch (e) { if (Q === q) got({ t: 'error', of: 'sheet', no, message: String((e && e.message) || e) }); }
    }
    /** はじめのころに作った地図（控えのないもの）に、控えを付ける（どれが、もとのデータのままかを見分けるため） */
    function adopt(m) {
      if (Q.adopting) return; Q.adopting = true; note('くわしい地図を作っています…');
      if (helper()) Q.worker.postMessage({ t: 'adopt', rev: send(m) });
      else { const q = Q; NS.RealMap.load().then(() => { if (Q === q) { const d = m.low || m; const r = NS.RealZoom.adopt(d.map, d.H, d.B); got({ t: 'adopt', rev: rev(m), real: r && r.real, ids: r && r.ids }); } }).catch((e) => { if (Q === q) got({ t: 'error', of: 'adopt', no: 0, message: String(e) }); }); }
    }
    /** 前の版（国境の線とは別の作り方）で作った地図か。国の色の帯を、新しい形に取りかえたい */
    const older = (m) => { if (!Q || Q.noRenew) return false; const r = root(m).real; return !!r.own && !((r.ver || 0) >= (NS.RealZoom.SHAPE_VER || 0)); };
    /**
     * 前の版で作った地図の、自動で作った国の色の帯を、新しい形（国境の線とぴったり同じ形）に取りかえる。
     * 本人が足した物・動かした物・消した物には、さわらない（地図を開いたときに、一度だけ）
     */
    function renew(m) {
      if (Q.renewing) return; Q.renewing = true; note('国の形を、新しくしています…');
      if (helper()) Q.worker.postMessage({ t: 'renew', rev: send(m) });
      else { const q = Q; NS.RealMap.load().then(() => { if (Q === q) { const d = m.low || m; const r = NS.RealZoom.recolor(d.map, d.H, d.B); got({ t: 'renew', rev: rev(m), areas: r && r.areas, own: r && r.own, ver: (r && r.ver) || 0 }); } }).catch((e) => { if (Q === q) got({ t: 'error', of: 'renew', no: 0, message: String((e && e.message) || e) }); }); }
    }
    /** 作業場を開けて、もとの地図とデータを、先に渡しておく（はじめて拡大したときに、待たせない）。地図を開いて、手が止まっているときに */
    function warm(q) {
      if (Q !== q || q.worker || q.slow || q.off) return; const m = M();
      if (!m || !m.map || m.low || m.job || !m.scene || m.sceneJob || kit.handOn(700) || document.hidden) { setTimeout(() => warm(q), 400); return; }
      if (root(m).real.own && helper()) { send(m); q.worker.postMessage({ t: 'warm' }); FAR.warm(); }
      if (older(m) && helper()) renew(m); // 前の版で作った地図は、ここで国の形を取りかえる
    }
    let count = 0; // 紙の番号（地図を替えても、重ならないように）
    /** 頼んでいた紙は、もう待たない */
    function unask() { const a = Q.asked; Q.asked = null; if (a && a.stop) a.stop(); }

    function got(d) {
      const m = M(); if (!m || !m.map || Q.map !== root(m)) return;
      if (d.t === 'say' || FAR.got(d)) return;
      if (d.t === 'error') {
        // データが取り寄せられなかった（通信のない所で、はじめて拡大した）など。少しおいて、もう一度やってみる
        console.warn('くわしい地図：' + d.message);
        if (d.of === 'sheet' && (!Q.asked || Q.asked.no !== d.no)) return;
        Q.adopting = false; Q.renewing = false; unask(); Q.bad = (Q.bad || 0) + 1; if (!m.low) kit.draw(true); note(navigator.onLine === false ? 'くわしい地図は、通信できる所で出ます' : 'くわしい地図を作れませんでした', 5000);
        if (Q.bad >= 4) { Q.off = true; return; } // 何度やっても作れない：もとの地図を大きくした絵のまま（通信が戻ったら、また試す）
        Q.wait = performance.now() + 5000 * Q.bad; again(5000 * Q.bad + 100); return;
      }
      if (d.t === 'renew') {
        Q.renewing = false; note('');
        if (d.rev !== rev(m)) { again(0); return; } // その間に地図が変わった：次に開いたときに、もう一度
        const r = root(m);
        if (d.areas && d.own) {
          const was = new Set(r.areas.map((a) => a.id)); const now = new Set(d.areas.map((a) => a.id));
          r.areas = d.areas; r.real.own = d.own;
          if (m.sel.some((q) => was.has(q.id) && !now.has(q.id))) { m.sel.length = 0; kit.renderInspector(); } // 選んでいた帯が入れ替わった
          else if (m.sel.length) { m.sel.forEach((q, i) => { const a = d.areas.find((x) => x.id === q.id); if (a) m.sel[i] = a; }); kit.renderInspector(); }
        }
        if (d.ver) { r.real.ver = d.ver; NS.App.touch(); Q.sent = ''; if (!m.low) kit.draw(true); }
        else Q.noRenew = true; // 作れなかった：この地図を開いている間は、もう試さない（次に開いたときに、もう一度）
        again(0); return;
      }
      if (d.t === 'adopt') {
        Q.adopting = false; if (d.rev !== rev(m)) { again(0); return; }
        if (!d.real) { Q.off = true; note(''); return; }
        const r = root(m); const ids = new Map(d.ids || []); Object.assign(r.real, d.real);
        ['stamps', 'lines', 'areas', 'labels'].forEach((k) => r[k].forEach((o) => { if (ids.has(o.id)) o.id = ids.get(o.id); })); m.sel.forEach((q) => { if (ids.has(q.id)) q.id = ids.get(q.id); });
        NS.App.touch(); Q.sent = ''; if (m.sel.length) kit.renderInspector(); again(0); return;
      }
      if (d.t !== 'sheet' || !Q.asked || Q.asked.no !== d.no) return;
      if (d.rev !== rev(m)) { unask(); again(0); return; }
      Q.bad = 0; if (d.img) { draw(m, d); return; }
      land(d); const w = want(m); if (w) FAR.ask(w); // 計算する所があいたので、続けて、まわりの下絵も
    }
    const blank = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    /** 紙の地形の絵を、画面の裏で、手分けして描いてもらう（js/views/map-land.js）。できたら、紙の絵へ */
    function land(d) {
      const q = Q; const a = q.asked; const s = d.sheet; d.res = kit.coarse() ? 1.25 : 1.5; d.w = Math.round(s.gw * CELL * d.res); d.h = Math.round(s.gh * CELL * d.res);
      d.img = blank(d.w, d.h); d.mask = blank(d.w, d.h); const g = d.img.getContext('2d'); const k = d.mask.getContext('2d'); const mine = () => Q === q && q.asked === a;
      const fail = () => { if (!mine()) return; if (q.worker) q.worker.terminate(); q.worker = null; q.slow = true; q.sent = ''; unask(); again(0); }; // 画面の側で、計算からやり直す
      a.stop = NS.MapLand.paint({ key: 's' + d.no, map: s, H: d.H, B: d.B, res: d.res, w: d.w, h: d.h, mask: true }, {
        band: (y0, y1, img, mask) => { NS.MapLand.put(g, img, y0, d.w, y1 - y0); NS.MapLand.put(k, mask, y0, d.w, y1 - y0); },
        done: () => { const m = M(); if (mine() && m) { a.stop = null; draw(m, d); } }, fail,
      });
      if (!a.stop) fail();
    }
    /** 裏で作った絵（画素の列か、そのまま貼れる画像）→ 貼れる画像 */
    function picture(img, w, hh) {
      if (!(img instanceof Uint8ClampedArray)) return img;
      const c = document.createElement('canvas'); c.width = w; c.height = hh; c.getContext('2d').putImageData(new ImageData(img, w, hh), 0, 0); return c;
    }

    // ───── 紙の絵を、画面に出す前に描いておく ─────
    /** 計算した紙 d の、画面に出すときの中身 */
    function docOf(d) {
      const s = d.sheet; const n = d.no * 1e6; const doc = {}; DOC.forEach((k) => { doc[k] = undefined; });
      // 版の数は、紙ごとにちがう所から始める（前の紙の絵と、取りちがえないように）
      Object.assign(doc, { map: s, H: d.H, B: d.B, W: s.gw * CELL, Hpx: s.gh * CELL, res: d.res, base: picture(d.img, d.w, d.h), mask: picture(d.mask, d.w, d.h), reach: null, labelBoxes: new Map(), sel: [], kept: [], sceneAdds: new Set(), contentRev: n, terrainView: n, terrainRev: n, terrainGen: n, sceneGen: n, maskRev: n });
      doc.sheet = { no: d.no, k: s.sheet.k, f: s.sheet.f, X0: s.sheet.X0, Y0: s.sheet.Y0, gw: s.gw, gh: s.gh, km: s.sheet.km, rev: d.rev, was: null, wood: null };
      return doc;
    }
    function draw(m, d) {
      const s = d.sheet; const doc = docOf(d); const { W, Hpx } = doc;
      const cs = Math.min(m.dpr * baseView(m).zoom / s.sheet.f, kit.cap(W, Hpx, true)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(W * cs)); c.height = Math.max(1, Math.ceil(Hpx * cs));
      const J = Q.job = { doc, cs, canvas: c, it: null, shoot: shoot(s, doc.sheet), boost: 1, raf: 0 }; J.raf = requestAnimationFrame(() => step(J));
    }
    /** 紙の物の写しを、少しずつ取る（直したとき、何が変わったかを調べるため）。was … 種類ごとに id → 写し、wood … 木や山の写し（元に戻すとき用） */
    function* shoot(s, to) {
      const was = {}; const wood = new Map();
      for (const kind of KINDS) { const o = was[kind] = new Map(); let n = 0; for (const q of s[kind]) { const v = JSON.stringify(q); o.set(q.id, v); if (natural(q.id)) wood.set(q.id, v); if (++n % 150 === 0) yield; } }
      to.was = was; to.wood = wood;
    }
    function step(J) {
      const m = M(); if (!Q || Q.job !== J || !m) return; const later = () => { J.raf = requestAnimationFrame(() => step(J)); };
      if (J.doc.sheet.rev !== rev(m)) { drop(); again(0); return; }
      if (m.navigating || (m.drag && m.drag.kind !== 'pan') || m.pinch || m.job || kit.handOn(80)) { later(); return; }
      const budget = kit.budget(12); if (budget <= 0) { later(); return; }
      const t0 = performance.now(); let done = false;
      while (J.shoot && performance.now() - t0 < budget) if (J.shoot.next().done) J.shoot = null;
      if (J.shoot) { kit.used(t0); later(); return; }
      withDoc(J.doc, () => {
        const boost = kit.boost(); kit.boost(J.boost);
        try {
          if (!J.it) { J.env = kit.sceneEnv(); J.it = kit.steps(J.canvas.getContext('2d'), { scale: J.cs, tx: 0, ty: 0, w: J.canvas.width, h: J.canvas.height, editing: true, scene: true }, { underCache: 'scene', slice: 'sheet' }); }
          while (performance.now() - t0 < budget) { const r = J.it.next(); if (r.done) { done = true; break; } kit.flush(r.value); }
        } finally { J.boost = kit.boost(); kit.boost(boost); }
      });
      kit.used(t0); if (!done) { later(); return; }
      kit.freeLayer('sheet'); const d = J.doc; Q.job = null;
      Object.assign(d, { scene: { canvas: J.canvas, scale: J.cs, env: J.env }, sceneGen: d.sceneGen + 1, sceneRev: d.contentRev, sceneDirty: false, consistent: true, sceneStandIn: false });
      Q.done = d; if (Q.timer) { clearTimeout(Q.timer); Q.timer = 0; } look();
    }
    const coming = () => !!(Q && (Q.asked || Q.job || Q.done));
    /** くわしい地図に替わる所を見ているか（これから頼むときも。替わるなら、もとの地図の絵を、この大きさで描き直すのは無駄になる） */
    function wanted() {
      if (coming()) return true; const m = M(); if (!Q || !m || !m.map || Q.map !== root(m) || !Q.ready || Q.off || Q.wait > performance.now()) return false;
      if (!TOOLS.has(kit.tool()) || (m.low || m).reach || m.measure) return false;
      const w = want(m); return !!w && !(m.low && m.sheet.rev === rev(m) && covers(m.sheet, w, 1));
    }
    /** くわしい地図の絵を、いま描いているか（その間、いま見せている地図の絵を作り直すのは待つ） */
    const drawing = () => !!(Q && Q.job);

    /** 紙の一部の地形を、もっとこまかく（計算は、裏で）。頼めないときは false */
    function detail(x0, y0, x1, y1, res) {
      const m = M(); if (!Q || !m.low || !Q.worker || !NS.MapLand.usable()) return false; if (coming()) return true; // もうすぐ、もっとくわしい紙に替わる
      const r = room(m, x0, y0, x1, y1, res); if (!r || r.res < m.res * 1.15) return true; const k = r.res;
      const f = Q.fine; if (f && f.sheet === m.sheet.no && f.res >= k * 0.85 && f.x0 <= Math.max(0, x0) && f.y0 <= Math.max(0, y0) && f.x1 >= Math.min(m.W, x1) && f.y1 >= Math.min(m.Hpx, y1)) return true;
      quit(Q); const f2 = Q.fine = Object.assign(r, { sheet: m.sheet.no, timer: 0, stop: null }); const q = Q;
      f2.timer = setTimeout(() => {
        const n = M(); if (Q !== q || q.fine !== f2 || !n || !n.low || n.sheet.no !== f2.sheet) return;
        f2.stop = grain('s' + f2.sheet, n, f2, (pic) => { const t = M(); if (Q !== q || q.fine !== f2 || !t || !t.low || t.sheet.no !== f2.sheet) return; f2.stop = null; f2.done = true; t.detail = pic; kit.draw(true); });
      }, 160); return true;
    }

    // ───── もとの地図の、細かい地形（空想の地図も） ─────
    /**
     * 細かい地形を描く範囲と、こまかさ { x0, y0, x1, y1, res }。見えている所のまわりに、25％の余白を付ける（少し動かしただけでは、描き直さない）。
     * 描き始めは、画素の境目にそろえる（いつ描いた絵も、同じ所なら同じ絵になる）
     */
    function room(m, x0, y0, x1, y1, res) {
      const px = (x1 - x0) * 0.25; const py = (y1 - y0) * 0.25; const l = Math.max(0, x0 - px); const t = Math.max(0, y0 - py); const r = Math.min(m.W, x1 + px); const b = Math.min(m.Hpx, y1 + py);
      if (r <= l || b <= t) return null; const k = Math.min(res, Math.sqrt(5e6 / ((r - l) * (b - t)))); return { x0: Math.floor(l * k) / k, y0: Math.floor(t * k) / k, x1: r, y1: b, res: k };
    }
    /** こまかい地形を頼むのを、やめる。a … { fine } を持つ物 */
    function quit(a) { const f = a.fine; a.fine = null; if (!f) return; clearTimeout(f.timer); if (f.stop) f.stop(); }
    /** 地図 d の、f（x0, y0, x1, y1）の地形を、こまかさ f.res で描いてもらい、1枚の絵にして ok に渡す。返り値：とりやめる関数 */
    function grain(key, d, f, ok) {
      const w = Math.ceil((f.x1 - f.x0) * f.res); const hh = Math.ceil((f.y1 - f.y0) * f.res); const c = blank(w, hh); const g = c.getContext('2d');
      return NS.MapLand.paint({ key, map: d.map, H: d.H, B: d.B, res: f.res, x: f.x0, y: f.y0, w, h: hh }, {
        band: (y0, y1, img) => NS.MapLand.put(g, img, y0, w, y1 - y0),
        done: () => ok({ canvas: c, x: f.x0, y: f.y0, w: w / f.res, h: hh / f.res, res: f.res, ready: true }), fail: () => kit.draw(true), // 次からは、画面の側で
      });
    }
    const L = { fine: null, map: null }; // もとの地図の分：fine … 頼んでいる所、map … どの地図の控えか
    function landClear() { quit(L); L.map = null; }
    /** もとの地図の (x0, y0)〜(x1, y1) の地形を、こまかさ res で、画面の裏で描いてもらう。頼めないときは false（画面の側で、少しずつ描く） */
    function fine(x0, y0, x1, y1, res) {
      const m = M(); if (m.low || !NS.MapLand.usable()) return false; if (L.map !== m.map) { landClear(); L.map = m.map; } const gen = m.terrainGen || 0;
      const r = room(m, x0, y0, x1, y1, res); if (!r || r.res < m.res * 1.15) return true; const k = r.res;
      const a = L.fine; if (a && a.gen === gen && a.res >= k * 0.85 && a.x0 <= Math.max(0, x0) && a.y0 <= Math.max(0, y0) && a.x1 >= Math.min(m.W, x1) && a.y1 >= Math.min(m.Hpx, y1)) return true;
      quit(L); const f = L.fine = Object.assign(r, { gen, timer: 0, stop: null });
      const live = () => { const n = M(); if (L.fine !== f || !n || n.low || n.map !== L.map) return null; if ((n.terrainGen || 0) !== gen) { quit(L); kit.draw(true); return null; } return n; };
      f.timer = setTimeout(() => { const n = live(); if (n) f.stop = grain(landKey(n), n, f, (pic) => { const t = live(); if (!t) return; f.stop = null; t.detail = pic; kit.draw(true); }); }, 160);
      return true;
    }
    /** もとの地図の、いまの地形の版（同じなら、裏の作業場に、もう渡してある） */
    const landKey = (m) => 'b' + m.map.id + ':' + (m.terrainGen || 0);

    // ───── 紙のまわり：下絵を、同じ場所に同じ大きさで敷く（js/views/map-far.js） ─────
    const FAR = NS.MapFar.make({ kit, m: M, q: () => Q, rev, root, baseView, withDoc, withBase, docOf, free, blank, send, busy, coming, covered, drawing: () => !!(Q && (Q.job || Q.done)), next: () => ++count });
    /** g … 画面の画素のままの向きで（呼ぶ側が、あとで元に戻す） */
    function backdrop(g, view) {
      const m = M(); const low = m.low; const s = m.sheet; const S = view.scale;
      if (view.tx <= 0 && view.ty <= 0 && view.tx + m.W * S >= view.w && view.ty + m.Hpx * S >= view.h) return; // 紙が、画面をぜんぶ覆っている
      const B = S * s.f; const x = view.tx - s.X0 * CELL * S; const y = view.ty - s.Y0 * CELL * S; const e = 40 * (m.dpr || 1);
      const x0 = Math.max(x, -e); const y0 = Math.max(y, -e); const x1 = Math.min(x + low.W * B, view.w + e); const y1 = Math.min(y + low.Hpx * B, view.h + e); if (x1 <= x0 || y1 <= y0) return;
      g.shadowColor = 'rgba(0,0,0,0.25)'; g.shadowBlur = 18 * (m.dpr || 1); g.fillStyle = '#fff'; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.shadowColor = 'transparent'; g.shadowBlur = 0;
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = m.navigating ? 'low' : 'medium'; const D = m.dpr || 1; const dx = view.tx - m.ox * D; const dy = view.ty - m.oy * D;
      FAR.under(m).forEach(({ canvas: c, k, x: cx, y: cy }) => {
        const q = 1 / (k * D); const px = cx * D + dx; const py = cy * D + dy; // 絵の1画素の大きさの逆数と、左上（画面の画素で）
        const sx = clamp(-(px + e) * q, 0, c.width); const sy = clamp(-(py + e) * q, 0, c.height); const sw = clamp((view.w + e - px) * q, 0, c.width) - sx; const sh = clamp((view.h + e - py) * q, 0, c.height) - sy; if (sw <= 0 || sh <= 0) return;
        g.drawImage(c, sx, sy, sw, sh, px + sx / q, py + sy / q, sw / q, sh / q);
      });
    }

    // ───── 直したこと・元に戻す ─────
    /** もとの地図を直した：下に敷いた絵は古くなった。紙は、もう直した後の姿 */
    function saved(m) {
      const low = m.low; low.editRev = (low.editRev || 0) + 1; low.contentRev = (low.contentRev || 0) + 1; low.sceneDirty = true; low.consistent = false; low.sceneStandIn = true; low.kept = [];
      m.sheet.rev = rev(m); low.map.updatedAt = Date.now(); NS.App.touch();
    }
    /** 紙の上で直したことを、もとの地図へ書き戻す */
    function commit() {
      const m = M(); const sel = new Set(m.sel.map((q) => q.id)); const ids = NS.RealZoom.back(m.low.map, m.map, m.sheet.was, (id) => !natural(id) || sel.has(id)); if (!ids) { NS.App.touch(); return; }
      m.sel.forEach((q) => { if (ids.has(q.id)) q.id = ids.get(q.id); }); saved(m);
    }
    /** 「元に戻す」の写しに入れる、紙の姿。木や山は数が多いので、どれがあるかだけ（姿は wood にある） */
    function snap() {
      const m = M(); const s = m.map; const wood = []; const rest = []; s.stamps.forEach((q) => { if (natural(q.id)) wood.push(q.id); else rest.push(q); });
      return { no: m.sheet.no, wood, v: JSON.stringify({ stamps: rest, lines: s.lines, areas: s.areas, labels: s.labels, src: s.sheet.src }) };
    }
    /** 写し s に戻す。いまの紙のままで戻せるときだけ（戻せなければ false。もとの地図で戻して、紙は作り直す） */
    function restore(s, same) {
      const m = M(); const low = m.low; const r = low.map; if (!s.sheet || s.sheet.no !== m.sheet.no || !same(low.H, s.H) || !same(low.B, s.B)) return false;
      const v = JSON.parse(s.v); if (JSON.stringify([v.style, v.layers, v.seed, v.name]) !== JSON.stringify([r.style, r.layers, r.seed, r.name])) return false;
      Object.assign(r, v); if (s.real) r.real = JSON.parse(s.real);
      const w = JSON.parse(s.sheet.v); const { was, wood } = m.sheet; const now = new Map(m.map.stamps.filter((q) => natural(q.id)).map((q) => [q.id, q]));
      w.stamps = w.stamps.concat(s.sheet.wood.map((id) => now.get(id) || JSON.parse(wood.get(id)))).sort((a, b) => ((a.z || 0) - (b.z || 0)) || (a.y - b.y));
      m.map.sheet.src = w.src; delete w.src; Object.assign(m.map, w);
      KINDS.forEach((kind) => { was[kind] = new Map(m.map[kind].map((q) => [q.id, natural(q.id) ? wood.get(q.id) : JSON.stringify(q)])); });
      saved(m); return true;
    }
    /** もとのデータから描いた川や国境か（紙の上では、形を直せない） */
    const fixed = (o) => { const m = M(); return !!(o && o.k === 'path' && m && m.low && m.map.sheet.src[o.obj.id]); };
    /** くわしい地図を見せたまま、もとの地図の中身で「詳細」を作っているところか */
    const inside = () => !!(Q && Q.inside);
    const isDeep = (s) => { const m = M(); return !!(m && m.low && NS.RealZoom.isDeep(m.map, s)); };
    /** 素材の欄に足す、「いつも出す」か「拡大したときだけ出す」か（紙の上の物だけ。設定資料とつないだ物は、いつも出す） */
    function deepRow(obj, begin, done) {
      const m = M(); if (!m || !m.low || natural(obj.id) || obj.entryId) return null; const on = isDeep(obj);
      const pick = h('select', { class: 'input', 'aria-label': '出し方', onchange: (e) => {
        const v = e.target.value === '1'; if (v === isDeep(obj)) return; begin();
        if (NS.RealZoom.depth(m.low.map, m.map, obj, v ? m.sheet.k : 0)) { m.sheet.was.stamps.set(obj.id, JSON.stringify(obj)); saved(m); }
        done();
      } }, [['0', 'いつも出す'], ['1', '拡大したときだけ出す']].map(([v, t]) => h('option', { value: v, selected: (v === '1') === on }, t)));
      return UI.field('出し方', pick, on ? 'いまは、このくらい拡大したときだけ出ます' : '縮小して見たときに込み合うなら、「拡大したときだけ出す」に');
    }
    /** もとの地図の地形を変えた。変わったマスを覚えておき、拡大したとき、もとのデータで塗りつぶさない（height・biome … 変える前の控え） */
    function earth(height, biome) {
      if (!Q || !height || !biome) return; if (!NS.RealZoom) { Q.before = Q.before || [height, biome]; return; }
      const m = M(); const n = m.map.gw * m.map.gh; const E = NS.MapEngine; NS.RealZoom.touched(m.map, { H: E.decodeHeights(height, n), B: E.decodeBiomes(biome, n) }, m.H, m.B);
    }

    // ───── 画面のボタンと、もとの地図 ─────
    /**
     * くわしい地図を見せている間に、もとの地図の中身を使うボタンや欄（国・地図の設定・書き出しなど）にさわったら、
     * その動きの前に、もとの地図へ戻る（欄は、もとの地図の中身で作ってある）
     */
    function guard(e) {
      const m = M(); if (!Q || !m) return; Q.touch = performance.now(); const t = e.target; if (e.type === 'change') Q.picked = t; if (!m.low || !(t instanceof Element) || !t.closest('button, select, input, textarea, label')) return;
      if (m.stage.contains(t) || t.closest('.map-tools, .sheet-handle, .insp-tabs, .zoom-ok')) return;
      if (m.inspector.contains(t) && Q.pane !== 'base' && !t.closest('[data-base]')) return;
      leave(true);
    }
    /** 「詳細」の中身を作る。くわしい地図を見せていて、国や地図全体のことなら（whole）、もとの地図の中身で */
    function pane(whole, fn) {
      const m = M(); if (!Q) { fn(); return; }
      if (!m.low) { if (!Q.inside) Q.pane = m.sel.length || whole ? 'base' : ''; fn(); return; }
      const base = whole && (!m.sel.length || down(m).length > 0); Q.pane = base ? 'base' : ''; if (base) withBase(fn); else fn();
    }

    // ───── 目盛りと知らせ（右下） ─────
    function bar() {
      const line = h('span', { class: 'zoom-line' }); const len = h('span', { class: 'zoom-len' }); const say = h('span', { class: 'zoom-say', role: 'status' });
      const el = h('div', { class: 'map-zoombar', hidden: true }, say, h('span', { class: 'zoom-rule', hidden: true }, len, line)); el._ = { line, len, say, rule: el.lastChild }; return el;
    }
    /** 知らせ text を出す（'' なら消す）。ms … 出しておく時間（0 なら、消すまで）、wait … 出すまで待つ時間（すぐ済むなら、出さずに終わる） */
    function note(text, ms, wait) {
      const m = M(); const el = m && m.zoomBar; if (!el) return; clearTimeout(Q && Q.noteTimer); if (text && wait && Q) { Q.noteTimer = setTimeout(() => note(text, ms), wait); return; }
      const put = (v) => { if (el._.say.textContent !== v) el._.say.textContent = v; el._.say.hidden = !v; el.hidden = !v && !el._.text; };
      put(text); if (text && ms && Q) Q.noteTimer = setTimeout(() => put(''), ms);
    }
    /** くわしい地図を見せている間、右下に、いまの大きさの目盛りを出す */
    function ruler() {
      const m = M(); const el = m && m.zoomBar; if (!el) return; const _ = el._; let text = ''; let w = 0;
      if (m.low && Q.ground) {
        const r = m.low.map; const b = baseView(m); const p = [0, 0]; Q.ground.from(r.gw / 2, clamp((m.ch / 2 - b.oy) / b.zoom / CELL, 0, r.gh), p);
        const km = (+r.style.kmPerCell || r.real.km) / CELL / b.zoom * (r.real.world ? Math.max(0.05, Math.cos(p[1] * Math.PI / 180)) : 1); // 画面の1画素（km）
        const most = km * 96; const ten = 10 ** Math.floor(Math.log10(most)); const n = [5, 2, 1].find((q) => q * ten <= most) * ten; w = Math.round(n / km); text = n >= 1 ? UI.fmtNum(n) + ' km' : Math.round(n * 1000) + ' m';
      }
      if (_.text === text && _.w === w) return; _.text = text; _.w = w; _.len.textContent = text; _.line.style.width = w + 'px'; _.rule.hidden = !text; el.hidden = !text && !_.say.textContent;
    }

    // ───── 開く・閉じる ─────
    function open() {
      close(); const m = M(); if (!m || !m.map || !m.map.real || !m.map.real.id) return;
      const q = Q = { map: m.map, no: 0, ready: false, asked: null, job: null, done: null, spare: null, sent: '', wait: 0, pane: '', press: new Set(), touch: 0, ears: [] };
      const hear = (on, name, fn) => { on.addEventListener(name, fn, true); q.ears.push(() => on.removeEventListener(name, fn, true)); }; const up1 = (e) => { q.press.delete(e.pointerId); q.touch = performance.now(); };
      ['click', 'input', 'change'].forEach((name) => hear(m.view, name, guard));
      hear(m.view, 'pointerdown', (e) => { if (e.isPrimary) q.press.clear(); q.press.add(e.pointerId); q.touch = performance.now(); q.picked = null; q.wish = null; }); hear(m.view, 'keydown', () => { q.picked = null; }); hear(window, 'pointerup', up1); hear(window, 'pointercancel', up1);
      hear(window, 'online', () => { q.bad = 0; q.off = false; q.wait = 0; clearTimeout(q.timer); q.timer = 0; again(0); }); // 待っている間でも、すぐに試す
      setTimeout(() => {
        if (Q === q) load().then(() => { if (Q !== q) return; q.ground = NS.RealZoom.ground(q.map); q.ready = true; if (q.before) { earth(...q.before); q.before = null; } again(0); warm(q); }, (e) => { console.warn('くわしい地図の部品を読み込めません', e); });
      }, 300);
    }
    function close() {
      landClear(); FAR.close(); if (!Q) return; const m = M(); const q = Q; clearTimeout(q.timer); clearTimeout(q.noteTimer); quit(q); unask(); if (q.worker) q.worker.terminate();
      if (q.job) { cancelAnimationFrame(q.job.raf); kit.freeLayer('sheet'); }
      q.ears.forEach((off) => off()); Q = null;
      if (m && m.low) { kit.halt(); give(m, m.low); m.low = null; m.sheet = null; }
    }
    /** 拡大したときだけ出る物 s を、出てきたら選ぶ。返り値：それが出てくる、画面の倍率 */
    function wish(s) { if (Q) Q.wish = { k: 'stamp', id: s.id }; return START * 2 ** (s.lv || 1) * 1.3; }
    /** 道具を替えた：もとの地図に描く道具なら、もとの地図へ */
    function tool(id) { if (!Q) return; const m = M(); if (m.low && !TOOLS.has(id)) leave(true); }
    /** もとの地図に描く道具を、大きく拡大した所で使っているか（説明を足すため） */
    function away() { const m = M(); return !!(Q && Q.ready && m && !m.low && !TOOLS.has(kit.tool()) && want(m)); }
    /** 画面の倍率の、下と上のはし */
    function limits() {
      const m = M(); let lo = 0.1; let hi = 16; if (!Q || !Q.ready) return [lo, hi];
      const r = root(m); const b = baseView(m); const p = [0, 0]; Q.ground.from(clamp((m.cw / 2 - b.ox) / b.zoom / CELL, 0, r.gw), clamp((m.ch / 2 - b.oy) / b.zoom / CELL, 0, r.gh), p);
      hi = Math.max(16, 2 ** NS.RealZoom.deepest(r, p[0], p[1]) * 6); if (m.low) { lo /= m.sheet.f; hi /= m.sheet.f; } return [lo, hi];
    }
    /** もとの地図の座標 → いま見せている紙の座標 */
    function toSheet(x, y) { const m = M(); if (!m.low) return [x, y]; const s = m.sheet; return [x * s.f - s.X0 * CELL, y * s.f - s.Y0 * CELL]; }

    /** いま見せている地図の、場所の数え方（もとの地図なら null） */
    function place() { const m = M(); return m && m.low ? { f: m.sheet.f, X0: m.sheet.X0, Y0: m.sheet.Y0 } : null; }
    /** 数え方 a（place() で控えたもの）の座標 → いま見せている地図の座標 */
    function mover(a) { return (x, y) => toSheet(...(a ? [(x + a.X0 * CELL) / a.f, (y + a.Y0 * CELL) / a.f] : [x, y])); }

    return { open, close, landKey, room, under: FAR.under, wish, tick, wheel, look: () => { if (Q) again(0); }, leave, withBase, pane, bar, backdrop, commit, snap, restore, detail, fine, drawing, coming, wanted, tool, away, limits, toSheet, place, mover, fixed, inside, isDeep, deepRow, ground: earth, base: () => { const m = M(); return m && m.low ? m.low.map : (m && m.map) || null; }, state: () => (Q ? { ready: Q.ready, off: !!Q.off, slow: !!Q.slow, waiting: coming() || !!Q.adopting, busy: M() ? busy(M()) : '', far: FAR.state(), sheet: M() && M().low ? { no: M().sheet.no, k: M().sheet.k, X0: M().sheet.X0, Y0: M().sheet.Y0, gw: M().sheet.gw, gh: M().sheet.gh } : null } : null) };
  }

  NS.MapZoom = { make, load, stampsOf, TOOLS };
})(window.Tsuzuri = window.Tsuzuri || {});
