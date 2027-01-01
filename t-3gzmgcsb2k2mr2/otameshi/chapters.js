/*
 * 夢筆 お試し版 — 動かして見せる話（章）の中身。動かし方は show.js、例を開く所は ui.js
 *
 *  1つの話：{ key, name（短い名前）, title, what（一覧に出す説明）, icon, own（自分でさわるボタンの名前。ui.js の TRY）, open, close, steps }
 *  1つの場面：{ say 説明, at 見せる所, act 'tap'（押す）か、動かし方, then 押したあとに変わった所, ok うまく動いたか（テスト用）, wait 見せておく時間, slow 見せる所が出るまで待つ時間, below 下にあけておく高さ（下にメニューが開くボタン） }
 *
 *  ・説明は、3行に収まる長さ（56字まで）。場面は6つまで（長い案内は、さいごまで見てもらえないため）
 *  ・場面は、どの端末（スマホの縦・横、パソコン）でも同じように動くこと
 */
window.OTAMESHI_CHAPTERS = function (ex) {
  'use strict';
  const NS = window.Tsuzuri; const { q, spot } = window.OTAMESHI_SHOW;
  const all = (sel) => [...document.querySelectorAll('#view ' + sel)];
  const txt = (el) => (el && el.textContent) || '';
  const by = (sel, word) => all(sel).find((e) => e.textContent.replace(/^＋/, '').trim().startsWith(word)) || null;

  // ───── 辞書（あとから読み込む辞典） ─────
  const din = (sel) => [...document.querySelectorAll('.modal ' + sel)];
  const dhit = (sel, word) => din(sel).find((e) => e.textContent.trim().startsWith(word)) || null;
  const PACK = 'ものの始まり';

  // ───── 人物 ─────
  const cell = (key) => all(`.field-cell[data-field="${key}"]`)[0] || null;
  const chip = (key, word) => by(`.field-cell[data-field="${key}"] .pick-chip`, word);
  const written = (key) => { const el = cell(key); const box = el && el.querySelector('input'); return box ? box.value : ''; };
  const gift = (word) => all('.gift').find((e) => { const n = e.querySelector('.gift-name'); return n && n.textContent === word; }) || null;

  // ───── 地図 ─────
  /** 地図の中の位置を、画面の位置に直す（置いてある2つの素材の、画面の位置から計算する） */
  function onMap() {
    const V = NS.Views.map; const m = V.current(); const s = (m && m.stamps) || []; if (s.length < 2) return null;
    const a = s[0]; const b = s.reduce((x, y) => (Math.abs(y.x - a.x) > Math.abs(x.x - a.x) ? y : x), s[1]);
    const [A, B] = [a, b].map((x) => V.stampRect(x.id)); const z = (B.cx - A.cx) / (b.x - a.x);
    return ([x, y]) => [A.cx + (x - a.x) * z, A.cy + (y - a.y) * z];
  }
  // 例の地図（seed 11）の、東の半島の海岸をなぞる点（地図の中の位置）。海岸を一回りして、付け根で閉じる
  const COAST = [[876, 170], [862, 184], [851, 202], [838, 220], [822, 238], [806, 252], [798, 266], [812, 276], [838, 282], [866, 286], [894, 284], [918, 278], [934, 264], [936, 244], [932, 224], [922, 208], [906, 196], [890, 186], [880, 176], [876, 170]];
  /** 点と点の間を、細かく分ける（指でなめらかになぞるように） */
  const fine = (pts) => pts.flatMap((p, i) => (i ? [1, 2, 3].map((k) => [0, 1].map((d) => pts[i - 1][d] + (p[d] - pts[i - 1][d]) * k / 3)) : [p]));
  const peninsula = () => {
    const to = onMap(); if (!to || !q('.map-canvas') || q('.map-progress')) return null; // 地図を描き終わってから
    return spot(() => { const p = COAST.map(to); const [xs, ys] = [0, 1].map((d) => p.map((v) => v[d])); const [left, top, right, bottom] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; return { left, top, right, bottom, width: right - left, height: bottom - top }; });
  };
  const LAND = 'ミナト共和国';

  // ───── 年表 ─────
  const ball = (word) => all('.tlb-card').find((b) => (b.title || '').includes(word)) || null;
  const size = (word) => all('.tlb-zoom').find((b) => b.textContent.trim() === word) || null;
  const lit = (word) => { const b = size(word); return !!b && b.getAttribute('aria-pressed') === 'true'; };
  const opened = (b) => !!b && b.getAttribute('aria-expanded') === 'true';
  const cards = () => all('.tlb-cards .tlb-panel');
  const kinds = () => document.querySelector('.tl-kind-menu');
  /** 年表の見えている所の、まん中にいちばん近いもの */
  const middle = (list) => { const wrap = list[0] && list[0].closest('.tlb'); if (!wrap) return null; const w = wrap.getBoundingClientRect(); const far = (b) => { const r = b.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - w.left - w.width / 2); }; return list.reduce((a, b) => (far(b) < far(a) ? b : a)); };

  // ───── 年表の月日 ─────
  const MONTHS = '霜月、花月、火月、穂月';
  /** 年表の段と、その目もりの字（年と月）のうち、見えているもの */
  const lane = (name) => all('.tlb .tlb-lane')[NS.App.project.timelineRows.findIndex((r) => r.name === name)];
  const marks = (name) => { const w = all('.tlb')[0].getBoundingClientRect(); return [...lane(name).querySelectorAll('.tlb-no')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.left >= w.left && r.right <= w.right; }); };
  const named = () => marks('異世界').filter((e) => /[霜花火穂]月/.test(e.textContent));
  /** 「月日を決める」の画面の、異世界の所 */
  const world = () => [...document.querySelectorAll('.modal .tl-cal')].find((e) => e.textContent.includes('異世界')) || null;
  const own = (key) => { const e = world(); return e && e.querySelector(`[data-cal="${key}"]`); };

  // ───── お知らせ ─────
  const entries = () => [...document.querySelectorAll('.news-entry')];
  const goTo = (word) => (d) => [...d.querySelectorAll('.news-go')].find((b) => b.textContent.includes(word)) || null;
  /** たたんである前のもののうち、いちばん新しくて、年表のことが書いてあるもの（開いたあとも、同じものを指す） */
  let old = null; const oldOne = () => { if (!old || !old.isConnected) old = entries().find((d) => !d.open && goTo('年表')(d)) || null; return old; };

  // ───── 質問する ─────
  const asked = () => q('.modal .ask-card');
  const hinted = () => { const e = q('.modal .ask-item[data-id="ruby"]'); return e && e.closest('.ask-block'); }; // 打っている間に出る候補
  // ───── 新人賞・投稿サイト ─────
  const menuItem = (word) => [...document.querySelectorAll('.popmenu-item')].find((b) => b.textContent.includes(word)) || null;
  const prize = (sel) => q('.modal .prize-one ' + sel);
  const PEN = '夢野 筆';

  /** 投稿サイトの札（「カクヨム」など） */
  const siteChip = (word) => [...document.querySelectorAll('.modal .publish .chip, .modal .chips .chip')].find((b) => b.textContent.trim() === word);
  // ───── 書いた日の証拠 ─────
  /** 「権利と、使うときの決まり」の、その見出しの所 */
  const rule = (head) => [...document.querySelectorAll('.modal .rights-list > div')].find((d) => d.querySelector('dt').textContent === head) || null;
  const proof = (word) => [...document.querySelectorAll('.modal .dp .btn')].find((b) => b.textContent.trim() === word && seen(b)) || null;
  const firm = () => [...document.querySelectorAll('.modal .dp-item')].find((e) => e.querySelector('.dp-chip.is-done')) || null;

  // ───── 句点の付け忘れ ─────
  /** 本文の、その言葉に付いた波線（下線の写しの中のしるし） */
  const wave = (word) => [...document.querySelectorAll('.editor-backdrop .mk')].find((e) => e.textContent === word) || null;
  /** 本文の、その言葉がある行（下線の写しの、同じ行） */
  const row = (word) => { const b = q('.editor-backdrop'); return b && [...b.children].find((e) => e.textContent.includes(word)) || null; };
  /** 本文の、その言葉だけの所 */
  const words = (word) => { const e = row(word); const n = e && document.createTreeWalker(e, NodeFilter.SHOW_TEXT).nextNode(); const i = n ? n.data.indexOf(word) : -1; if (i < 0) return null; const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + word.length); return spot(() => r.getBoundingClientRect()); };
  /** その波線を押す（本文の欄に入らずに、押した所だけを伝える。スマホで、キーボードを出さないため） */
  const poke = async (el, a) => {
    if (!(await a.press(el))) return false;
    const t = q('.editor-input'); const i = t.value.indexOf(el.textContent); if (i < 0) return false;
    t.setSelectionRange(i + 1, i + 1); t.dispatchEvent(new MouseEvent('click', { bubbles: true })); return true;
  };
  const hint = () => seen(q('.issue-bar'));
  const mend = () => { const b = hint(); return b && [...b.querySelectorAll('button')].find((e) => e.textContent.includes('。」にする')) || null; };
  const FORGOT = '見上げた';

  // ───── 設定との食い違い ─────
  const side = (route) => seen(q(`#sidebar .nav-item[data-route="${route}"]`));
  const crossChip = (state) => seen(q(`#view .cross-chip[data-state="${state}"]`));
  /** 「食い違い」の画面の、その設定の行 */
  const crossRow = (word) => all('.cross-row').find((e) => { const v = e.querySelector('.cross-v'); return v && v.textContent.startsWith(word); }) || null;
  const crossOk = () => { const r = crossRow('無口'); return r && [...r.querySelectorAll('.btn')].find((b) => b.textContent.trim() === '確かめた') || null; };

  // ───── 技名 ─────
  const SK = { name: '紅蓮斬', yomi: 'クリムゾンスラッシュ', by: 'リオ' };
  const line = (word) => { const l = all('.quick-add .idea-line').find((e) => e.textContent.trim().startsWith(word)); return l && l.querySelector('input'); };
  const lines = () => ['技の名前', '読み', '使う人'].map(line);
  const choose = async (el, a, word) => { if (!(await a.press(el))) return false; el.value = word; el.dispatchEvent(new Event('change', { bubbles: true })); return true; };
  const seen = (e) => (e && e.getClientRects().length ? e : null);
  const refTab = () => { const e = seen(q('.panel-tabs .tab[data-tab="ref"]')); const r = e && e.getBoundingClientRect(); return r && r.left >= 0 && r.right <= innerWidth ? e : null; };
  const skillBox = () => seen(q('.panel-body .skill-box'));
  const skillRow = () => { const b = skillBox(); return b && b.open ? [...b.querySelectorAll('.reading-row')].find((e) => e.textContent.includes(SK.name)) : null; };
  /** 例の本文の、技の名前を入れる所（「」の中）に、カーソルを置いておく */
  const hollow = () => { const t = q('.editor-input'); const i = t.value.indexOf('「」'); if (i >= 0) t.setSelectionRange(i + 1, i + 1); };
  const novel = () => { const e = q('.editor-input'); return e ? e.value : ''; };

  // ───── 創作ノート ─────
  const modeTab = (id) => seen(q(`#view .idea-mode .tab[data-tab="${id}"]`));
  const noteCard = (name) => all('.note-card').find((e) => { const n = e.querySelector('.note-name'); return n && n.firstChild && n.firstChild.textContent === name; }) || null;
  const fact = (name, word) => { const c = noteCard(name); return c && [...c.querySelectorAll('.note-v')].find((e) => e.textContent.includes(word)) || null; };
  const under = (name, word) => { const c = noteCard(name); return c && [...c.querySelectorAll('.note-at')].find((e) => e.textContent.includes(word)) || null; };
  const inCard = (name, word) => { const c = noteCard(name); return c && [...c.querySelectorAll('.btn')].find((e) => e.textContent.includes(word)) || null; };
  const noteDlg = () => { const m = [...document.querySelectorAll('.modal')].pop(); return m && m.querySelector('.note-picks') ? m : null; };
  const dlgBtn = (word) => { const m = noteDlg(); return m && [...m.querySelectorAll('.modal-footer .btn')].find((e) => e.textContent.trim() === word) || null; };

  // ───── 水曜のメンテナンス ─────
  const project = (word) => all('.project-card').find((e) => e.textContent.includes(word)) || null;
  const dataTab = () => q('.modal .tab[data-tab="data"]');

  // ───── 地図の消し方 ─────
  const tool = (id) => q(`.map-tool[data-tool="${id}"]`);
  // 例の島（seed 5）の、東の岬を、指で塗りつぶすようになぞる点（地図の中の位置）。岬がぜんぶ消える線を、高さを調べて選んだ
  const CAPE = [[896, 284], [880, 296], [900, 302], [872, 314], [904, 320], [856, 332], [906, 338], [842, 346], [908, 354], [830, 360], [904, 368], [838, 374], [902, 382], [852, 386], [884, 390]];
  const cape = (pts) => spot(() => { const to = onMap(); const p = (pts || CAPE).map(to); const [xs, ys] = [0, 1].map((d) => p.map((v) => v[d])); const [left, top, right, bottom] = [Math.min(...xs) - 8, Math.min(...ys) - 8, Math.max(...xs) + 8, Math.max(...ys) + 8]; return { left, top, right, bottom, width: right - left, height: bottom - top }; }, true);
  const dry = ([x, y]) => { const m = NS.Views.map.current(); const E = NS.MapEngine; return E.sampleH(E.decodeHeights(m.height, m.gw * m.gh), m.gw, m.gh, m.cell, x, y) > 0; };

  // ───── 現実の世界の地図 ─────
  const place = (id) => seen(q(`.modal .rm-place[data-place="${id}"]`));
  const footer = (word) => seen([...document.querySelectorAll('.modal-footer .btn')].find((b) => b.textContent.trim() === word));
  const drawn = () => { const c = seen(q('.map-stage canvas')); const g = q('.map-progress'); return c && !q('.modal') && (!g || g.hidden || !g.getClientRects().length) && onMap() ? c : null; };
  const TOWN = 'ローマ'; const RENAMED = '月の都';
  const town = (name) => { const m = NS.Views.map.current(); return (m && m.stamps.find((x) => x.name === name)) || null; };
  /** 地図の中の、その町の印と名前の所 */
  const townAt = (name) => { const s = town(name); const r = s && NS.Views.map.stampRect(s.id); return r ? { left: r.cx - 16, top: r.cy - 16, right: r.cx + 88, bottom: r.cy + 16, width: 104, height: 32, cx: r.cx, cy: r.cy } : null; };
  /** その町のあたりを大きくして、地名を読めるようにする */
  const closer = (name) => { const s = town(name); if (s) NS.Views.map.revealStamp(s.id, { minPx: 24 }); };
  const nameBox = () => { const f = [...document.querySelectorAll('.map-inspector .field')].find((e) => { const l = e.querySelector('.field-label'); return l && l.textContent.trim().startsWith('名前（地図に'); }); return f && seen(f.querySelector('input')); };

  // ───── 国の範囲 ─────
  const REALM = 'ターン王国'; const NEXT = 'ボソド帝国';
  const nation = () => NS.Views.map.nation();
  // ───── 地図の拡大 ─────
  const sheet = () => { const V = NS.Views.map; const z = V.zoomed && V.zoomed(); return (z && !z.waiting && z.sheet) || null; };
  /** 経度・緯度の所（画面の位置） */
  const lonlat = ([lon, lat]) => { const V = NS.Views.map; const m = V.current && V.current(); if (!m || !m.real || !NS.RealZoom) return null; const p = [0, 0]; NS.RealZoom.ground(m).to(lon, lat, p); return V.toScreen(p[0] * 4, p[1] * 4); };
  const ground = (at, pad) => (drawn() && lonlat(at) ? spot(() => { const [x, y] = lonlat(at) || [0, 0]; return { left: x - pad, top: y - pad, right: x + pad, bottom: y + pad, width: pad * 2, height: pad * 2 }; }, true) : null);
  /** 指で広げる代わりに、そこを真ん中に、なめらかに広げる。goal … もとの地図の1が、画面で何画素になるまでか（画面の大きさで、はじめの大きさがちがうため） */
  const widen = async (at, goal, a) => { const c = q('.map-canvas'); const V = NS.Views.map; const f = goal / ((V.toScreen(100, 0)[0] - V.toScreen(0, 0)[0]) / 100); const n = 16; for (let i = 0; i < n; i++) { const [x, y] = lonlat(at); c.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x, clientY: y, deltaY: -Math.log(f) / n / 0.0015 })); await a.rest(70); } };
  /** いま見えている地図（拡大した所の、くわしい地図）の町 */
  const near = (name) => { const m = NS.Views.map.shown && NS.Views.map.shown(); return (m && m.stamps.find((x) => x.name === name)) || null; };
  const nearAt = (name) => { const s = near(name); const r = s && NS.Views.map.stampRect(s.id); if (!r) return null; const side = s.lp === 'left' ? [66, 14] : s.lp === 'right' || !s.lp ? [14, 66] : [36, 36]; return { left: r.cx - side[0], top: r.cy - 16, right: r.cx + side[1], bottom: r.cy + 16, width: side[0] + side[1], height: 32, cx: r.cx, cy: r.cy }; }; // 名前の出ている側もかこむ
  const small = () => { const m = NS.Views.map.shown && NS.Views.map.shown(); return m ? m.stamps.filter((x) => x.gen === 'town').length : 0; };
  const CITY = [139.72, 35.69]; const WARD = '新宿区'; const WARD2 = '霧の宿';
  // ───── 地図の線・地図の動き ─────
  const AFRICA = [-6, 11]; // 西アフリカ（海と陸と国境がある所）
  const lineField = () => { const f = [...document.querySelectorAll('.map-inspector .field')].find((e) => { const l = e.querySelector('.field-label'); return l && l.textContent.trim() === '地図に重ねる線'; }); return f && seen(f.querySelector('select')); };
  const gridNow = () => NS.Views.map.current().style.grid;
  const lineNote = () => seen(q('.map-inspector .line-key'));
  /** くわしい地図が出そろって、しばらく変わらなくなったら、地図を返す（動かした直後は、前のくわしい地図がまだ残っていることがある） */
  const calm = () => { let since = 0; return () => { if (!sheet()) { since = 0; return null; } since = since || performance.now(); return performance.now() - since > 700 ? q('.map-canvas') : null; }; };
  /** 画面の真ん中から、右（左）へなぞる線 */
  const swipe = (dx) => { const r = q('.map-canvas').getBoundingClientRect(); const d = Math.min(r.width * 0.34, 300) * dx; const [x, y] = [r.left + r.width / 2 - d, r.top + r.height * 0.45]; return Array.from({ length: 14 }, (_, i) => [x + (d * 2) * i / 13, y]); };
  const realm = (name) => { const a = NS.Views.map.current().areas.find((x) => x.name === name); return a && NS.Areas.keyOf(a); };
  /** その国の広さ（升の数） */
  const wide = (name) => { const m = NS.Views.map.current(); const E = NS.MapEngine; const t = NS.Areas.table(m, E.decodeHeights(m.height, m.gw * m.gh)); return NS.Areas.counts(t)[t.list.findIndex((g) => g.name === name)]; };
  // 例の大陸（seed 12）の、ターン王国の何もない所と、南の国境を内から外へなぞる点（地図の中の位置）
  const INSIDE = [340, 356]; const EDGE = [[348, 376], [345, 410], [338, 442], [318, 452], [318, 424], [316, 398], [296, 402], [296, 430], [290, 450], [272, 440], [272, 412]]; // 筆が細いパソコンでも、真ん中に穴が残らないように往復する
  /** 地図の中の点の並びを囲む四角 */
  const around = (pts, pad) => (drawn() ? spot(() => { const p = pts.map(onMap()); const [xs, ys] = [0, 1].map((d) => p.map((v) => v[d])); const [left, top, right, bottom] = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad]; return { left, top, right, bottom, width: right - left, height: bottom - top }; }, true) : null);
  const tile = (word) => seen([...document.querySelectorAll('.map-inspector .nat-tile')].find((b) => b.textContent.trim() === word));
  const nationTab = () => seen(q('.map-inspector .insp-tabs .tab[data-tab="nation"]'));
  let wideWas = 0; // 広げる前の広さ

  // ───── 舞台の星の計算 ─────
  /** 「舞台」の欄（気圧・舞台のメモなど） */
  const stage = (word) => { const f = [...document.querySelectorAll('.stage-body .field')].find((e) => { const l = e.querySelector('.field-label'); return l && l.textContent.trim().startsWith(word); }); return f && seen(f.querySelector('input, textarea')); };
  const airLine = () => seen([...document.querySelectorAll('.stage-summary > div')].find((e) => /酸素は|空気がない/.test(e.textContent)));
  const thin = () => seen([...document.querySelectorAll('.stage-issue')].find((e) => /の酸素は、地球の平地の約/.test(e.textContent)));
  const guideBtn = () => seen([...document.querySelectorAll('.stage-help .btn')].find((e) => e.textContent.includes('数字のめやす')));

  /** 質問を打って、「調べる」を押す */
  const wonder = async (el, a, text) => (await a.type(el, text)) && a.press(q('.modal .ask-submit'));

  return [
    {
      key: 'maint', name: 'メンテナンス', title: '水曜のメンテナンス：夢筆が自分で点検する', icon: 'wrench', own: 'maint',
      what: '毎週水曜の朝4時に、作品と夢筆のファイルを自分で点検して、直せるものを直します。',
      open: () => ex.maint.open(), close: () => ex.maint.end(),
      steps: [
        { say: '毎週水曜の朝4時に、夢筆が自分で点検します。近づくと、ここで知らせます。', at: () => q('.mt-strip-main'), act: 'tap', then: () => q('.modal .mt-report .mt-list'), wait: 1600, ok: () => !!q('.modal .mt-report') },
        { say: 'することが、ここで読めます。作品や書いた文章は、消したり、書き換えたりしません。', at: () => q('.modal .mt-report .mt-list'), ok: () => /消したり書き換えたりしません/.test(q('.modal .mt-report').textContent) },
        { say: '時間になると、この画面が出ます。ためしに、作品を1つ、一覧から抜いておきました。', at: () => q('.modal-footer .btn', '閉じる'), act: async (el, a) => { if (!(await a.press(el))) return false; a.clear(); ex.maint.begin(); return !!(await a.find(() => q('.mt-screen .mt-result'), 12000)); }, then: () => q('.mt-screen .mt-result'), wait: 900, ok: () => !!q('.mt-screen .mt-result') },
        { say: '抜けていた作品を見つけて、一覧に戻しました。「夢筆を使う」を押すと、すぐ使えます。', at: () => q('.mt-screen .mt-result'), act: (el, a) => a.press(q('.mt-screen .mt-go')), then: () => project('夜明けの郵便局'), wait: 2400, ok: () => !q('.mt-screen') && !!project('夜明けの郵便局') },
        { say: '書いている途中なら、画面は出しません。下で知らせて、「始める」か「あとで」を選べます。', at: () => seen(q('#sidebar .nav-item[data-route="write"]')), act: async (el, a) => { if (!(await a.press(el))) return false; a.clear(); await ex.maint.writing(); return true; }, then: () => q('.mt-bar'), wait: 3400, ok: () => NS.App.route === 'write' && !!q('.mt-bar') && !q('.mt-screen') },
        { say: '設定の「データ」の「今すぐ点検する」で、いつでも自分で点検できます。', at: () => seen(q('#sidebar .nav-settings')), act: async (el, a) => { await ex.maint.end(); if (!(await a.press(el))) return false; const t = await a.find(dataTab); return !!t && a.press(t); }, then: () => q('.modal .mt-now'), wait: 2400, ok: () => !!q('.modal .mt-section .mt-now') && !q('.mt-bar') },
      ],
    },
    {
      key: 'notes', name: '創作ノート', title: '創作ノート：本文から、人物や場所を書き出す', icon: 'book', own: 'notes',
      what: '設定を書かずに始めた小説の人物・場所・決まりを、本文から自動で書き出します。オンにしたときだけ、動きます。',
      open: () => ex.notes(), close: () => ex.seal('notes'),
      steps: [
        { say: '「アイデア」に「創作ノート」を足しました。この小説は、設定を何も書いていません。', at: () => modeTab('notes'), act: 'tap', then: () => by('.btn', 'オンにする'), wait: 2200, ok: () => !!by('.btn', 'オンにする') && !all('.note-card.is-found').length },
        { say: '「オンにする」を押すと、本文を読んで、人物や場所のカードを作ります。', at: () => by('.btn', 'オンにする'), act: 'tap', then: () => noteCard('ナギ'), slow: 8000, wait: 3200, ok: () => !!noteCard('ナギ') && !!noteCard('ルーベ') },
        { say: '言葉を押すと、それが書いてある文が出ます。', at: () => fact('ナギ', '十五歳'), act: 'tap', then: () => under('ナギ', '十五歳'), wait: 2600, ok: () => /灯台守の見習い/.test(under('ナギ', '十五歳').textContent) },
        { say: '機械が読むので、まちがいもあります。そのときは「これはちがう」で消せます。', at: () => { const e = under('ナギ', '十五歳'); return e && [...e.querySelectorAll('.btn')].find((b) => b.textContent.includes('これはちがう')); }, ok: () => !!under('ナギ', '十五歳') },
        { say: '気に入ったものは、「設定資料に入れる」で、設定資料に移せます。', at: () => inCard('ナギ', '設定資料に入れる'), act: 'tap', then: noteDlg, wait: 2600, ok: () => !!noteDlg() && /灯台守の見習い/.test(noteDlg().textContent) },
        { say: '入れるものを選んで「入れる」を押すと、設定資料の人物になります。', at: () => dlgBtn('入れる'), act: 'tap', then: () => noteCard('ナギ') && noteCard('ナギ').querySelector('.note-in'), wait: 2800, ok: () => NS.App.project.entries.some((e) => e.name === 'ナギ' && e.fields.role === '灯台守の見習い') },
      ],
    },
    {
      key: 'namehint', name: '名前の付け方', title: '名前を考える：名前の付け方のヒント', icon: 'dice', own: 'namehint',
      what: '「名前を考える」の中に、名前の決め方のコツを入れました。選んでいる作り方に合わせたヒントも出ます。',
      open: () => ex.namehint(), close: () => ex.seal('people'),
      steps: [
        { say: '人物の一覧に「名前を考える」があります。押してみます。', at: () => by('.lore-list-btns .btn', '名前を考える'), act: 'tap', then: () => q('.names-dlg'), wait: 1800, ok: () => !!q('.names-dlg') },
        { say: '候補の下に「名前の付け方のヒント」があります。開いてみます。', at: () => q('.names-dlg .name-hint-wrap summary'), act: 'tap', then: () => q('.names-dlg .name-hint-now'), wait: 1800, ok: () => !!q('.names-dlg .name-hint-now') },
        { say: 'いちばん上は、いま選んでいる作り方に合わせたヒントです。', at: () => q('.names-dlg .name-hint-now'), wait: 2600, ok: () => !!q('.names-dlg .name-hint-now li') },
        { say: '作り方を変えると、ここも変わります。「優美（エルフ風）」にしてみます。', at: () => q('.names-dlg .chip', '優美'), act: 'tap', then: () => q('.names-dlg .name-hint-now'), wait: 2400, ok: () => /造語/.test(txt(q('.names-dlg .name-hint-now'))) },
        { say: '花や色の意味から決めるコツも、書いてあります。', at: () => q('.names-dlg .name-hint-sec', '言葉の意味から決める'), wait: 2600, ok: () => !!q('.names-dlg .name-hint-sec', '言葉の意味から決める') },
        { say: '技名を書く所と「造語のお金を考える」にも、その場所に合うヒントがあります。', at: () => q('.names-dlg .name-hint'), wait: 2800, ok: () => document.querySelectorAll('.names-dlg .name-hint-sec').length >= 8 },
      ],
    },
    {
      key: 'skill', name: '技の名前', title: '技名：技の名前をためて、本文に入れる', icon: 'sword', own: 'skill',
      what: '「アイデア」の種類に「技名」を足しました。読みや使う人も書けて、本文にルビつきで入れられます。',
      open: () => ex.skill(), close: () => ex.seal('skill'),
      steps: [
        { say: '「アイデア」の種類に、「技名」を足しました。選んでみます。', at: () => q('#view .quick-add select'), act: (el, a) => choose(el, a, '技名'), then: lines, ok: () => !!seen(line('技の名前')) && !!seen(line('使う人')) },
        { say: '名前・読み・使う人を書きます。名前のほかは、空のままでも大丈夫です。', at: lines, more: 3000, act: async (el, a) => (await a.type(line('技の名前'), SK.name)) && (await a.type(line('読み'), SK.yomi)) && a.type(line('使う人'), SK.by), ok: () => line('技の名前').value === SK.name && line('使う人').value === SK.by },
        { say: '「メモする」を押すと、技の札ができます。', at: () => [...document.querySelectorAll('#view .quick-add .btn')].find((b) => b.textContent.includes('メモする')), act: 'tap', then: () => all('.idea-card')[0], wait: 2200, ok: () => all('.idea-card')[0].textContent.includes(SK.name) },
        { say: '書くときは、「執筆」の画面から使えます。', at: () => seen(q('#sidebar .nav-item[data-route="write"]')), act: 'tap', then: () => q('.editor-toolbar'), wait: 1200, ok: () => NS.App.route === 'write' && !!q('.editor-input') },
        { say: '「資料」を開くと、下のほうの「技名」に、ためた技が並んでいます。', at: () => refTab() || q('.editor-toolbar button[title="添削パネルを表示/隠す"]'), more: 2400,
          act: async (el, a) => { if (!el.matches('.tab') && !(await a.press(el))) return false; const tab = await a.find(refTab); if (!tab || !(await a.press(tab))) return false; const b = await a.find(skillBox); if (!b) return false; b.scrollIntoView({ block: 'center' }); await a.rest(500); return b.open || a.press(b.querySelector('summary')); }, then: skillRow, ok: () => !!skillRow() },
        { say: '押すと、本文のカーソルの所に、ルビつきで入ります。', at: skillRow, act: (el, a) => { hollow(); return a.press(el); }, wait: 3000, ok: () => novel().includes(`「|${SK.name}《${SK.yomi}》」`) },
      ],
    },
    {
      key: 'prize', name: '新人賞', title: '新人賞：賞の形のファイルを作る', icon: 'trophy', own: 'prize',
      what: '52の新人賞を、締切の近い順に見られます。賞を選ぶと、その賞の形の Word や PDF を作れます。',
      open: () => ex.prize(), close: () => ex.seal('novel'),
      steps: [
        { say: '作品を開いて、右上の「↓」を押すと、書き出しの一覧が出ます。', at: () => q('#top-actions button[title="書き出し・バックアップ"]'), act: 'tap', then: () => menuItem('新人賞に応募する'), ok: () => !!menuItem('新人賞に応募する') },
        { say: '「新人賞に応募する」を足しました。押すと、賞が、締切の近い順に並びます。', at: () => menuItem('新人賞に応募する'), act: 'tap', then: () => q('.modal .prize-item'), ok: () => document.querySelectorAll('.modal .prize-item').length > 40 },
        { say: 'のこりの日数と、いまの長さが合うかが分かります。電撃小説大賞を開いてみます。', at: () => q('.modal .prize-item[data-id="dengeki"]'), act: 'tap', then: () => prize('.prize-step[data-step="1"] h3'), ok: () => !!q('.modal .prize-one[data-id="dengeki"]') },
        { say: 'はじめに、公式ページで決まりを確かめます。下に、まとめも出ます。', at: () => prize('.prize-links'), ok: () => !!prize('a.prize-official, .prize-official a') || !!prize('.prize-official') },
        { say: 'ペンネームやあらすじを入れると、この賞の形になります。見本も、すぐに変わります。', at: () => prize('.prize-names .field:last-child'), act: (el, a) => a.type(el.querySelector('input'), PEN), then: () => { const e = prize('.prize-sample'); return e && /夢野/.test(e.textContent) ? e : null; }, wait: 2600, ok: () => /夢野/.test(prize('.prize-sample').textContent) },
        { say: 'ファイルを保存して、公式ページから、自分で送ります。夢筆からは、送りません。', at: () => prize('.prize-outs'), ok: () => !!prize('[data-make="docx"]') && !!prize('[data-make="pdf"]') },
      ],
    },
    {
      key: 'sites', name: '投稿サイトを開く', title: '投稿サイト：コピーしてすぐ開く', icon: 'upload', own: 'sites',
      what: '小説家になろう・カクヨム・アルファポリス・pixiv の、投稿の画面を開くボタンを足しました。',
      open: () => ex.sites(), close: () => ex.seal('novel'),
      steps: [
        { say: '右上の「↓」→「投稿サイト用に書き出す」の画面です。下に、新しいボタンがあります。', at: () => q('.modal .publish-go'), ok: () => /小説家になろうを開く/.test(q('.modal .publish-go').textContent) },
        { say: 'サイトを選ぶと、ボタンも変わります。「カクヨム」を押してみます。', at: () => siteChip('カクヨム'), act: 'tap', then: () => q('.modal .publish-go'), ok: () => /カクヨムを開く/.test(q('.modal .publish-go').textContent) },
        { say: '押すと、文章がコピーされて、カクヨムの画面が新しいタブで開きます（いまは押しません）。', at: () => q('.modal .publish-go') },
        { say: '開いたあとにどこを押すかは、ここで読めます。貼り付けと投稿は、自分で行います。', at: () => q('.modal .publish-guide summary'), act: 'tap', then: () => q('.modal .publish-guide ul'), wait: 3000, ok: () => q('.modal .publish-guide details').open },
      ],
    },
    {
      key: 'period', name: '句点の付け忘れ', title: '添削：「。」の付け忘れを知らせる', icon: 'pen', own: 'period',
      what: 'かぎかっこの外の文で、終わりの「。」を忘れると、波線で知らせます。押すと、その場で足せます。',
      open: () => ex.period(), close: () => ex.seal('period'),
      steps: [
        { say: 'かぎかっこの外の文で、終わりの「。」を忘れた所に、波線が付きます。', at: () => wave(FORGOT), wait: 1200, ok: () => !!wave(FORGOT) && !!wave('何かが光った') && document.querySelectorAll('.editor-backdrop .mk').length === 2 },
        { say: '波線を押すと、理由と直し方が出ます。', at: () => wave(FORGOT), act: poke, then: hint, wait: 2400, ok: () => /句点の付け忘れ/.test(hint().textContent) && !!mend() },
        { say: '「見上げた。」にする、を押すと、その場で「。」が足されます。', at: mend, act: 'tap', then: () => row(FORGOT), wait: 1600, ok: () => novel().includes('見上げた。\n') && !wave(FORGOT) },
        { say: '「！」「？」「……」「――」で終わる行や、かぎかっこの中には、付きません。', at: () => words('そして――'), ok: () => !row('そして――').querySelector('.mk') && !row('日が……').querySelector('.mk') },
        { say: 'いま書いている行は、次の行へ移るまで待ちます。書いているときに、じゃまをしません。', at: () => q('.editor-input'), ring: false, ok: () => true },
      ],
    },
    {
      key: 'cross', name: '食い違いのチェック', title: '設定と食い違う文を知らせる', icon: 'search', own: 'cross',
      what: '設定資料や年表に書いたことと、本文がちがっていたら、波線で知らせます。全部の設定を、全部の話と照らし合わせることもできます。',
      open: () => ex.cross(), close: () => ex.seal('cross'),
      steps: [
        { say: '設定資料では、ハルの瞳は「緑」です。本文に「青い瞳」と書いたので、波線が付きました。', at: () => wave('青い瞳'), wait: 2000, slow: 8000, ok: () => !!wave('青い瞳') && !!wave('冬') },
        { say: '波線を押すと、設定にどう書いてあるかが出ます。直すか「無視」するかは、自分で選べます。', at: () => wave('青い瞳'), act: poke, then: hint, wait: 2800, ok: () => /設定では「緑」/.test(hint().textContent) },
        { say: '年表とのちがいも分かります。橋が落ちたのは「夏」なのに、「冬」と書いた所です。', at: () => wave('冬'), act: poke, then: hint, wait: 2800, ok: () => /年表/.test(hint().textContent) && /夏/.test(hint().textContent) },
        { say: '設定資料の「食い違い」を開くと、全部の設定を、全部の話と照らし合わせます。', at: () => side('lore'), act: async (el, a) => { if (!(await a.press(el))) return false; a.clear(); NS.App.navigate('lore', { tab: 'check' }); return !!(await a.find(() => crossChip('look'))); }, then: () => q('#view .cross-bar'), wait: 2800, ok: () => /3つに、食い違いがありそうです/.test(q('#view .cross-lead').textContent) },
        { say: '機械では決められない設定は、「見てほしい」に並べます。黙って見落とさないためです。', at: () => crossChip('look'), act: 'tap', then: () => crossRow('無口'), wait: 2200, ok: () => !!crossRow('無口') },
        { say: '押すと、近い文が出ます。読んで合っていたら「確かめた」。本文も設定も、書き換えません。', at: () => { const r = crossRow('無口'); return r && r.querySelector('.cross-q'); }, act: 'tap', then: () => crossRow('無口'), wait: 3000, ok: () => /トマは黙って/.test(crossRow('無口').textContent) && !!crossOk() },
      ],
    },
    {
      key: 'near', name: '食い違いのチェック', title: '見てほしい：意味の近い文も並ぶ', icon: 'search', own: 'near',
      what: '設定と同じ言葉が本文に出てこなくても、意味の近い言葉のある文を「見てほしい」に並べます。見落としを減らすためです。',
      open: () => ex.near(), close: () => ex.seal('near'),
      steps: [
        { say: '設定では、黒霧の森は「一年中、霧が晴れない」。でも本文では、日ざしが届いています。', at: () => q('.editor-input'), wait: 2600, slow: 8000, ok: () => /日ざし/.test(q('.editor-input').value) },
        { say: '同じ言葉が1つも出てこないので、波線は付きません。「食い違い」を開いてみます。', at: () => side('lore'), act: async (el, a) => { if (!(await a.press(el))) return false; a.clear(); NS.App.navigate('lore', { tab: 'check' }); return !!(await a.find(() => crossChip('look'), 20000)); }, then: () => q('#view .cross-bar'), wait: 2200, slow: 30000, ok: () => !!crossChip('look') },
        { say: '「見てほしい」に、意味の近い文も並ぶようになりました。', at: () => crossChip('look'), act: 'tap', then: () => crossRow('一年中'), wait: 1800, ok: () => !!crossRow('一年中') },
        { say: '押すと、その文と、どの言葉が近いかが出ます。「晴れる」と「日ざし」です。', at: () => { const r = crossRow('一年中'); return r && r.querySelector('.cross-q'); }, act: 'tap', then: () => crossRow('一年中'), wait: 2800, ok: () => /「晴れる」に近い言葉：「日ざし」/.test(crossRow('一年中').textContent) },
        { say: '「泳げない」リオが、湖を渡っている文も出ます。食い違いかどうかは、読んで自分で決めます。', at: () => { const r = crossRow('泳げない'); return r && r.querySelector('.cross-q'); }, act: 'tap', then: () => crossRow('泳げない'), wait: 3000, ok: () => /湖へ飛びこんで/.test(crossRow('泳げない').textContent) },
      ],
    },
    {
      key: 'proof', name: '書いた日の証拠', title: '書いた日の証拠：先に書いたことを残す', icon: 'shield', own: 'proof',
      what: '「この日に、この文章があった」ことを、あとから示せるように残します。はじめはオフで、本文は外へ送りません。',
      open: () => ex.proof.open(), close: () => ex.proof.end(),
      steps: [
        { say: '作品を開いて、右上の「↓」を押すと、いちばん下に、新しいボタンがあります。', at: () => q('#top-actions button[title="書き出し・バックアップ"]'), act: 'tap', then: () => menuItem('書いた日の証拠'), ok: () => !!menuItem('書いた日の証拠を残す・見せる') },
        { say: '押すと、外へ送るもの（短い記号だけ）が先に読めます。始めるまで、何も送りません。', at: () => menuItem('書いた日の証拠'), act: 'tap', then: () => q('.modal .dp-box'), wait: 3000, ok: () => /本文・題名・ペンネームは送りません/.test(q('.modal .dp').textContent) },
        { say: '始めるボタンの上に、サンプル作品では使わないで、と書きました。ここでは、見本を出します。', at: () => q('.modal .dp-mine'), act: async (el, a) => { a.clear(); return !!(await ex.proof.sample()) && !!(await a.find(firm)); }, then: () => q('.modal .dp-list'), wait: 2000, ok: () => document.querySelectorAll('.modal .dp-item').length === 3 },
        { say: '残してから、数時間〜1日ほどで「確定待ち」が「確定」に変わります。', at: firm, wait: 1200, ok: () => /公開の記録に入りました/.test(firm().textContent) },
        { say: '「書き出す」を押すと、その時の本文と証明が、1つの zip になります。相手に渡せます。', at: () => { const e = firm(); return e && [...e.querySelectorAll('.btn')].find((b) => b.textContent.trim() === '書き出す'); }, ok: () => !!firm() },
        { say: '見せ方は「証拠の使い方」で読めます。裁判での保証ではないことも、書いてあります。', at: () => proof('証拠の使い方'), act: async (el, a) => { if (!(await a.press(el)) || !(await a.find(() => q('.modal .dp-guide')))) return false; await ex.proof.clear(); return true; }, then: () => q('.modal .dp-guide'), wait: 3000, ok: () => !!q('.modal .dp-guide') && !document.querySelector('.modal .dp-item') },
      ],
    },
    {
      key: 'book', name: 'まとめて見せる', title: '書いた日の証拠：まとめて見せる', icon: 'rows', own: 'proof',
      what: '書いている途中で残した証拠を、「何日に何文字」の一覧にして、1つのファイルで人に見せられます。',
      open: () => ex.proof.book(), close: () => ex.proof.end(),
      steps: [
        { say: '証拠が2つ以上になると、「並べて見る・書き出す」が出ます。ここでは、見本を出しています。', at: () => proof('並べて見る・書き出す'), act: 'tap', then: () => q('.modal .dp-bars'), wait: 2200, ok: () => document.querySelectorAll('.modal .dp-bar').length === 7 },
        { say: '「何日に何文字」が、古い順に並びます。少しずつ書いていった様子が、ひと目で分かります。', at: () => q('.modal .dp-bars'), wait: 1600, ok: () => /夢野 筆/.test(q('.modal .dp-book-name').textContent) },
        { say: '前の記録から何文字増えたか（減ったか）と、確定したかも、1つずつ出ます。', at: () => [...document.querySelectorAll('.modal .dp-bar')].slice(2, 5), ok: () => /＋/.test(q('.modal .dp-bars').textContent) && /−/.test(q('.modal .dp-bars').textContent) },
        { say: '「1つのファイルに書き出す」で、この一覧と、全部の証拠を、まとめて人に渡せます。', at: () => [...document.querySelectorAll('.modal .btn')].find((b) => b.textContent.trim() === '1つのファイルに書き出す'), ok: () => !!q('.modal .dp-book') },
        { say: 'だれが書いたかの証明や、裁判での保証ではないことも、書いてあります。', at: () => q('.modal .dp-book .dp-limit'), ok: () => /だれが書いたかの証明や/.test(q('.modal .dp-book .dp-limit').textContent) },
      ],
    },
    {
      key: 'pen', name: 'ペンネーム', title: 'ペンネーム：決めると、証拠に入る', icon: 'pen', own: 'pen',
      what: '設定で1回決めた名前が、証拠・電子書籍・応募の原稿などに、自動で入ります。変えても、前の証拠はそのままです。',
      open: () => ex.pen.open(), close: () => ex.pen.end(),
      steps: [
        { say: '設定の「データ」に、「ペンネーム」ができました。ここで、1回だけ決めます。', at: () => q('.modal .pen-go'), act: 'tap', then: () => q('.modal .pen-edit'), ok: () => !!q('.modal .pen-edit') },
        { say: '投稿サイトや X と同じ名前にすると、証拠を見せるときに、つながりが伝わりやすくなります。', at: () => q('.modal .pen-edit input[type=text]'), act: (el, a) => a.type(el, PEN), ok: () => q('.modal .pen-edit input[type=text]').value === PEN },
        { say: '「決める」を押すと、証拠・電子書籍・応募の原稿などに、自動で入るようになります。', at: () => [...document.querySelectorAll('.modal .modal-footer .btn')].find((b) => b.textContent.trim() === '決める') || q('.modal .pen-now'), act: 'tap', then: () => q('.modal .pen-now'), wait: 1800, ok: () => q('.modal .pen-now').textContent === PEN && !q('.modal .pen-edit') },
        { say: '「書いた日の証拠」の画面にも、証拠に入る名前が出ます。ここからも変えられます。', at: () => q('.modal .pen-name'), act: async (el, a) => { a.clear(); q('.modal .modal-header button[title="閉じる"]').click(); await NS.DateProofDialog.open(); return !!(await a.find(() => q('.modal .dp-who'))); }, then: () => q('.modal .dp-who'), wait: 2200, ok: () => q('.modal .dp-who').textContent.includes(PEN) },
        { say: '名前を変えても、前に残した証拠は、その時の名前のまま、これからも使えます。', at: () => q('.modal .dp-pen'), ok: () => /名前を変える/.test(q('.modal .dp-pen').textContent) },
        { say: '自分で入れる名前なので、だれが書いたかの証明にはなりません。そのことも書いてあります。', at: () => [...document.querySelectorAll('.modal .dp li, .modal .dp-limit')].find((e) => /だれが書いたかの証明/.test(e.textContent)) },
      ],
    },
    {
      key: 'declare', name: 'AI の知らせ方', title: '投稿サイト：AI を使ったときの知らせ方', icon: 'info', own: 'sites',
      what: 'AI を使った作品を、投稿サイトにどう知らせるかを、サイトごとに出します。公式の決まりへのリンクもあります。',
      open: () => ex.sites(), close: () => ex.seal('novel'),
      steps: [
        { say: '「投稿サイト用に書き出す」の画面です。AI を使ったときの知らせ方が、1行で出ます。', at: () => q('.modal .publish-ai-say'), ok: () => /自分で選びます/.test(q('.modal .publish-ai-say').textContent) },
        { say: '「カクヨム」を押すと、カクヨムの決まりに変わります。', at: () => siteChip('カクヨム'), act: 'tap', then: () => q('.modal .publish-ai-say'), wait: 1800, ok: () => /タグを付ける/.test(q('.modal .publish-ai-say').textContent) },
        { say: '「AI を使ったときは、どうする？」を押すと、どれを選ぶかの目安が読めます。', at: () => q('.modal .publish-ai summary'), act: 'tap', then: () => q('.modal .publish-ai ul'), wait: 3400, ok: () => q('.modal .publish-ai').open },
        { say: 'いちばん下には、夢筆が投稿サイトの公式アプリではないことを書きました。', at: () => q('.modal .publish-notice'), ok: () => /公式アプリではありません/.test(q('.modal .publish-notice').textContent) },
      ],
    },
    {
      key: 'terms', name: '責任について', title: '権利：責任について', icon: 'info', own: 'rights',
      what: '「権利と、使うときの決まり」に、責任についての文を入れました。',
      open: () => ex.rights(),
      steps: [
        { say: '作品の一覧のいちばん下の「権利と、使うときの決まり」を押します。', at: () => q('.home-rights .link-btn'), act: 'tap', then: () => q('.modal .rights-list'), wait: 1600, ok: () => !!q('.modal .rights-list') },
        { say: '「責任について」が、ここに入りました。読みやすいように、1文ずつ分けています。', at: () => rule('責任について'), wait: 4200, ok: () => /端末に保存していて、作者は写しを持っていません/.test(rule('責任について').textContent) && /損害の責任を負いかねます/.test(rule('責任について').textContent) },
      ],
    },
    {
      key: 'rights', name: '権利', title: '権利：© と、使うときの決まり', icon: 'book', own: 'rights',
      what: '「© 2026 不貞腐ヌメラ 無断での複製・再配布はご遠慮ください」と、使うときの決まりを入れました。',
      open: () => ex.rights(),
      steps: [
        { say: '作品の一覧のいちばん下に、© の文を入れました。', at: () => q('.home-rights .rights-line'), ok: () => /不貞腐ヌメラ/.test(q('.home-rights .rights-line').textContent) },
        { say: '「権利と、使うときの決まり」を押すと、短い説明が開きます。', at: () => q('.home-rights .link-btn'), act: 'tap', then: () => q('.modal .rights-list'), wait: 1600, ok: () => !!q('.modal .rights-list') },
        { say: '書いた作品は、書いた人のものです。夢筆への連絡も、お金も要りません。', at: () => q('.modal .rights-list > div'), ok: () => /あなたのものです/.test(q('.modal .rights-list > div').textContent) },
        { say: '夢筆の写しを、人に配ったり、別のサイトに置いたりするのは、ご遠慮ください、と書きました。', at: () => rule('夢筆の写し'), ok: () => /ご遠慮ください/.test(rule('夢筆の写し').textContent) },
      ],
    },
    {
      key: 'nations', name: '国の範囲', title: '地図：国の範囲を見る・直す', icon: 'polygon', own: 'nations',
      what: '国を押すと、どこからどこまでがその国かが光ります。国境も、なぞって直せます。',
      open: () => ex.nations(), close: () => ex.seal('nations'),
      steps: [
        { say: '国の中か、国の名前を押すと、その国の範囲だけが、明るく光ります。', at: () => around([INSIDE], 26), slow: 30000, act: (s, a) => { const p = onMap()(INSIDE); return a.trace(q('.map-canvas'), [p, p]); }, wait: 3400, ok: () => nation().lit === realm(REALM) },
        { say: '広さも出ます。範囲を直すときは、下のボタンを押します。「広げる」を押してみます。', at: () => tile('広げる'), act: 'tap', wait: 1200, ok: () => nation().mode === 'grow' && /km²/.test(q('.map-inspector').textContent) },
        { say: '国の中から外へ、国境をなぞります。なぞった所が、この国になります。', at: () => around(EDGE, 14), more: 3000, act: async (s, a) => { wideWas = wide(REALM); return a.trace(q('.map-canvas'), fine(EDGE).map(onMap())); }, wait: 3000, ok: () => wide(REALM) > wideWas * 1.05 },
        { say: '国境の線と広さも、いっしょに直ります。やりすぎても、「元に戻す」で戻せます。', at: () => q('.map-topbar button[title^="元に戻す"]'), act: 'tap', wait: 2200, ok: () => wide(REALM) === wideWas },
        { say: '「地図の設定」は、名前つきで、上に置きました。「国・領域」には、国の一覧もあります。', at: () => q('.map-topbar .map-set'), act: async (el, a) => { if (!(await a.press(el))) return false; a.clear(); const t = await a.find(nationTab); return !!t && a.press(t); }, then: () => seen(q('.map-inspector .nat-list')), wait: 2400, ok: () => document.querySelectorAll('.map-inspector .nat-row').length === 8 },
        { say: `一覧から選んでも、光ります。「${NEXT}」を押してみます。`, at: () => [...document.querySelectorAll('.map-inspector .nat-row')].find((b) => b.textContent.includes(NEXT)), act: 'tap', wait: 3000, ok: () => nation().lit === realm(NEXT) },
      ],
    },
    {
      key: 'real', name: '現実の世界の地図', title: '地図：現実の国や島の形から作る', icon: 'globe', own: 'real',
      what: '日本・外国・島・大陸の本物の形から、地図を作れます。モルディブやツバルのような、小さな島の国も入りました。',
      open: () => ex.real(), close: () => ex.seal('real'),
      steps: [
        { say: '地図の画面に「現実の世界から作る」ができました。', at: () => q('.map-empty-btns .btn', '現実の世界から作る'), act: 'tap', then: () => place('c:JPN'), wait: 1600, ok: () => !!place('c:JPN') },
        { say: '国や島の名前で、さがします。「ローマ」のような町の名前からでも、見つかります。', at: () => q('.modal .rm-find'), act: (el, a) => a.type(el, 'イタリア'), more: 1200, then: () => place('c:ITA'), ok: () => !!place('c:ITA') },
        { say: '選ぶと、形の見本が出ます。地名・川・国境を入れるかも、ここで選べます。', at: () => place('c:ITA'), act: 'tap', then: () => seen(q('.modal .rm-sketch')), wait: 2600, ok: () => !!q('.modal .rm-sketch') && !!footer('作成') },
        { say: '「作成」を押すと、海岸線・山・川・町の入った地図ができます。', at: () => footer('作成'), act: async (el, a) => { if (!(await a.press(el))) return false; a.clear(); if (!(await a.find(drawn, 40000))) return false; await a.rest(1800); closer(TOWN); return !!(await a.find(drawn)); }, then: drawn, more: 5800, wait: 1600, ok: () => !!drawn() && NS.Views.map.current().real.id === 'c:ITA' && NS.Views.map.current().stamps.length > 1000 },
        { say: 'できた地図は、いつもの地図と同じです。町や海の名前は、押すと変えられます。', at: () => (townAt(TOWN) ? spot(() => townAt(TOWN) || townAt(RENAMED)) : null), act: async (s, a) => { const r = townAt(TOWN); if (!(await a.trace(q('.map-canvas'), [[r.cx, r.cy], [r.cx, r.cy]]))) return false; a.clear(); const box = await a.find(nameBox, 4000); return !!box && a.type(box, RENAMED); }, more: 2400, then: nameBox, wait: 2200, ok: () => !!town(RENAMED) && !town(TOWN) },
        { say: '陸を足す・海にする・山や町を置くのも、同じ道具でできます。', at: () => tool('land'), act: 'tap', wait: 1600, ok: () => tool('land').getAttribute('aria-pressed') === 'true' },
      ],
    },
    {
      key: 'zoom', name: '地図の拡大', title: '地図：拡大すると、くわしい地図に', icon: 'search', own: 'zoom',
      what: '現実の世界から作った地図は、拡大した所が、くわしい地図に替わります。日本では、市区町村も出ます。',
      open: () => ex.zoom(), close: () => ex.seal('zoom'),
      steps: [
        { say: '現実の世界から作った、日本の地図です。小さな町は、入りきらないので出ていません。', at: () => ground(CITY, 46), slow: 40000, wait: 1200, ok: () => !!drawn() && !sheet() && !near('前橋') },
        { say: '見たい所を、2本の指で広げます。少し待つと、くわしい地図に替わります。', at: () => ground(CITY, 46), act: async (s, a) => { await widen(CITY, 2.7, a); a.clear(); return !!(await a.find(() => (sheet() ? q('.map-canvas') : null), 40000)); }, then: () => (sheet() ? ground(CITY, 90) : null), more: 5200, wait: 3600, ok: () => !!sheet() && !!near('前橋') && small() > 10 },
        { say: 'もっと広げると、東京の区も出ます。左上は、いまの大きさの目盛りです。', at: () => ground(CITY, 46), act: async (s, a) => { const n = sheet() && sheet().no; await widen(CITY, 19, a); a.clear(); return !!(await a.find(() => (sheet() && sheet().no !== n && near(WARD) ? q('.map-canvas') : null), 40000)); }, then: () => seen(q('.map-zoombar')), more: 5200, wait: 3600, ok: () => !!near(WARD) && ['渋谷区', '港区', '品川区', '世田谷区', '大田区'].some((w) => near(w)) }, // 画面の大きさで、出る区が少しちがう
        { say: `拡大したまま、名前も直せます。「${WARD}」を、物語の町の名前にしてみます。`, at: () => (nearAt(WARD) ? spot(() => nearAt(WARD) || nearAt(WARD2)) : null), act: async (s, a) => { const r = nearAt(WARD); if (!(await a.trace(q('.map-canvas'), [[r.cx, r.cy], [r.cx, r.cy]]))) return false; a.clear(); const box = await a.find(nameBox, 4000); return !!box && a.type(box, WARD2); }, more: 2400, then: nameBox, wait: 2200, ok: () => !!near(WARD2) && !near(WARD) },
        { say: '「全体」を押すと、もとの地図に戻ります。直したことは、残っています。', at: () => q('.map-topbar button', '全体'), act: 'tap', then: () => (sheet() ? null : drawn()), wait: 2400, ok: () => !sheet() && !!drawn() },
        { say: '道路や建物は、もとのデータに無いので出ません。空想の地図は、今までどおりです。', at: () => ground(CITY, 60), wait: 1800, ok: () => !!drawn() },
      ],
    },
    {
      key: 'planet', name: '舞台の星の計算', title: '舞台：星の数字を計算し直した', icon: 'globe', own: 'planet',
      what: '世界観ルールの「舞台」で、酸素や気圧などを決めたときに出る計算を、全部やり直して、まちがいを直しました。',
      open: () => ex.planet(), close: () => ex.seal('planet'),
      steps: [
        { say: '別の惑星が舞台の話です。数字を決めると、空気や重さのことを計算して、下に出します。', at: airLine, wait: 1600, ok: () => /地球の平地と同じ/.test(airLine().textContent) && !thin() },
        { say: '気圧を、地球の半分にしてみます。前は、息のことを、何も知らせませんでした。', at: () => stage('気圧'), act: (el, a) => a.type(el, '0.5'), then: thin, wait: 1400, ok: () => !!thin() },
        { say: '酸素の量、何mの山の上と同じか、水が何℃で沸くかが出ます。', at: airLine, wait: 3000, more: 2600, ok: () => /約50%ぶん（標高 約5,500m/.test(airLine().textContent) && /約82℃で沸く/.test(airLine().textContent) },
        { say: 'このままでは無理のある所は、知らせます。', at: thin, wait: 2600, more: 2400, ok: () => /^注意/.test(thin().textContent.trim()) },
        { say: 'わけがあって、そのままでよいときは、「これでよい」を押すと消えます。', at: () => (thin() ? seen(thin().querySelector('.stage-ok')) : null), act: 'tap', then: () => seen(q('.stage-fine .btn')), wait: 1800, ok: () => !thin() && /1件/.test(q('.stage-fine').textContent) },
        { say: '「数字のめやす」を押すと、どのくらいの数字にすればいいかが読めます。', at: guideBtn, act: 'tap', then: () => seen(q('.modal .ask-main')), wait: 3000, ok: () => /星の大きさと重力/.test(q('.modal .ask-main').textContent) },
      ],
    },
    {
      key: 'lines', name: '地図の線', title: '地図の線：何の線か分かる', icon: 'globe', own: 'lines',
      what: '地図の上のまっすぐな線は、緯度と経度の線です。新しい地図では最初は出ません。出す所に、説明を付けました。',
      open: () => ex.world(), close: () => ex.seal('world'),
      steps: [
        { say: '現実の世界地図です。新しく作った地図には、緯度や経度の線がありません。', at: () => ground([-30, 5], 60), slow: 40000, wait: 1600, ok: () => !!drawn() && gridNow() === 'none' },
        { say: '線を出したいときは、「地図の設定」を押します。', at: () => q('.map-topbar button.map-set'), act: 'tap', then: lineField, wait: 1800, ok: () => !!lineField() && !lineNote() },
        { say: '「地図に重ねる線」で、「緯度と経度の線」を選びます。', at: lineField, act: async (el, a) => { if (!(await a.press(el))) return false; const o = [...el.options].find((x) => x.textContent === '緯度と経度の線'); el.value = o.value; el.dispatchEvent(new Event('change', { bubbles: true })); a.clear(); return !!(await a.find(lineNote)); }, then: lineNote, wait: 2600, ok: () => gridNow() !== 'none' && !!lineNote() },
        { say: 'すぐ下に、何の線かの説明が出ます。太い線は赤道、点線は北回帰線などです。', at: lineNote, wait: 3600, more: 3600, ok: () => /国境や道ではありません/.test(lineNote().textContent) && /赤道/.test(lineNote().textContent) && /北回帰線/.test(lineNote().textContent) },
        { say: '「なし」にすると、線だけが消えます。枠や題名は、そのまま残ります。', at: lineField, act: async (el, a) => { if (!(await a.press(el))) return false; el.value = 'none'; el.dispatchEvent(new Event('change', { bubbles: true })); a.clear(); return !!(await a.find(lineField)); }, then: lineField, wait: 2400, ok: () => gridNow() === 'none' && !lineNote() },
      ],
    },
    {
      key: 'move', name: '地図の動き', title: '地図：開く・動かすのを軽く', icon: 'hand', own: 'move',
      what: '広げている間を、なめらかにしました。開くのを早くして、横へ動かしたときの粗い絵も、出ないようにしました。',
      open: () => ex.world(), close: () => ex.seal('world'),
      steps: [
        { say: '現実の世界地図です。見たい所を、2本の指で広げます。', at: () => ground(AFRICA, 46), slow: 40000, act: async (s, a) => { await widen(AFRICA, 9, a); a.clear(); return !!(await a.find(() => (sheet() ? q('.map-canvas') : null), 40000)); }, then: () => (sheet() ? ground(AFRICA, 90) : null), more: 5200, wait: 3200, ok: () => !!sheet() },
        { say: '広げたまま、横へ動かします。まず「移動」を選びます。', at: () => tool('pan'), act: 'tap', wait: 900, ok: () => tool('pan').getAttribute('aria-pressed') === 'true' },
        { say: '前は、ここで、もとの地図の大きな粗い絵が出ていました。いまは、同じ大きさの絵が続きます。', at: () => (onMap() && sheet() ? q('.map-canvas') : null), ring: false, act: async (el, a) => { for (const d of [-1, -1]) { if (!(await a.trace(el, swipe(d)))) return false; await a.rest(500); } a.clear(); return !!(await a.find(calm(), 40000)); }, more: 3400, wait: 2600, ok: () => !!sheet() },
        { say: '開くのも、早くしました。ほかの画面に行って、戻ってみます。', at: () => side('write'), act: 'tap', then: () => side('map'), wait: 1200, ok: () => NS.App.route === 'write' },
        { say: '「地図」を押すと、閉じたばかりの地図は、待たずに出ます。', at: () => side('map'), act: 'tap', then: drawn, wait: 2200, ok: () => NS.App.route === 'map' && !!drawn() },
      ],
    },
    {
      key: 'erase', name: '地図の消し方', title: '地図：陸の消し方', icon: 'eraser', own: 'erase',
      what: '「消す」で消えるのは、山や木などの素材だけです。陸の消し方を、画面に書きました。',
      open: () => ex.island(), close: () => ex.seal('island'),
      steps: [
        { say: '「消す」を選ぶと、消える物と、陸の消し方が出ます。', at: () => tool('erase'), slow: 30000, act: 'tap', then: () => q('.map-hint'), wait: 3200, ok: () => /海・湖/.test(q('.map-hint').textContent) },
        { say: '陸を消したいときは、「海・湖」を選びます。', at: () => tool('water'), act: 'tap', wait: 1200, ok: () => tool('water').getAttribute('aria-pressed') === 'true' },
        { say: '陸をなぞると、そこが海になります。東の岬を、なぞってみます。', at: () => (onMap() ? cape() : null), more: 3500, act: (s, a) => a.trace(q('.map-canvas'), fine(CAPE).map(onMap())), wait: 1800, ok: () => CAPE.every((p) => !dry(p)) },
        { say: '消しすぎても、上の「元に戻す」で戻せます。陸を足すときは、「陸」でなぞります。', at: () => q('.map-toolbar button[title^="元に戻す"], .map-bar button[title^="元に戻す"]') || [...document.querySelectorAll('#view button')].find((b) => /^元に戻す/.test(b.title)), act: 'tap', wait: 1600, ok: () => dry([872, 346]) },
      ],
    },
    {
      key: 'ask', name: '質問する', title: '質問する：聞くと答えが出る', icon: 'ask', own: 'ask',
      what: '「どうやって使うの？」「こんな機能はある？」に、その場で答えます。無料です。',
      open: () => ex.ask(), close: () => ex.seal('timeline'),
      steps: [
        { say: '作品の一覧に「質問する」を置きました。スマホは「設定」の中、パソコンは左の列にもあります。', at: () => q('.home-ask'), act: 'tap', then: () => q('.modal .ask-form'), ok: () => !!q('.modal .ask-form') },
        { say: '聞きたいことを、ふだんの言葉で打ちます。打っている間に、候補も出ます。', at: () => q('.modal .ask-input'), act: (el, a) => a.type(el, 'ルビはどうやって付ける？'), more: 1600, then: hinted, ok: () => q('.modal .ask-input').value.length === 12 && !!hinted() },
        { say: '「調べる」を押すと、答えが出ます。無料で、質問はどこにも送りません。', at: () => q('.modal .ask-submit'), act: 'tap', then: asked, ok: () => !!asked() && asked().dataset.id === 'ruby' },
        { say: '下のボタンで、その場所をそのまま開けます。練習のあるものは、ここから始められます。', at: () => q('.modal .ask-card .ask-go'), ok: () => q('.modal .ask-card .ask-go').querySelectorAll('button').length === 2 },
        { say: 'できないことは「できません」と答えます。代わりのやり方があれば、それも書きます。', at: () => q('.modal .ask-input'), act: (el, a) => wonder(el, a, '友だちと一緒に書ける？'), more: 1600, then: asked, ok: () => !!asked() && asked().dataset.id === 'collab' && !!asked().querySelector('.ask-badge.is-no') },
        { say: 'AI にも聞けます。お金のことは、押す前にここで読めます。キーがなければ、ずっと0円です。', at: () => q('.modal .ask-ai > summary'), act: 'tap', then: () => q('.modal .ask-ai-in'), wait: 3200, ok: () => q('.modal .ask-ai').open && /0円/.test(q('.modal .ask-ai-in').textContent) && !q('.modal .ask-ai-go') },
      ],
    },
    {
      key: 'months', name: '年表の月日', title: '年表：世界ごとに決める月日', icon: 'calendar', own: 'months',
      what: '月があると分かる世界にだけ、月を書くようになりました。その世界だけの月も、自分で決められます。',
      open: () => ex.months(), close: () => ex.seal('months'),
      steps: [
        { say: '下の「異世界」の段には、もう「4月」「7月」のような月を書きません。月があるか、分からないためです。', at: () => lane('異世界'), ok: () => marks('現代').some((e) => /月/.test(e.textContent)) && marks('異世界').length > 0 && !marks('異世界').some((e) => /月/.test(e.textContent)) },
        { say: 'その世界に月があるときは、自分で決められます。「月日を決める」を押してみます。', at: () => all('.tlb-months')[0], act: 'tap', then: world, ok: () => !!world() },
        { say: '世界ごとに選べます。異世界は「自分で決める」にしてみます。', at: () => [...world().querySelectorAll('.chip')].find((b) => b.textContent === '自分で決める'), act: 'tap', then: () => world().querySelector('.tl-pace-row'), ok: () => !!own('n') },
        { say: '月の数と、1か月の日数を変えられます。ここでは、4か月・90日にしてみます。', at: () => world().querySelector('.tl-pace-row'), act: async (el, a) => (await a.type(own('n'), '4')) && a.type(own('days'), '90'), then: () => world().querySelector('.tl-say'), ok: () => /1年は4か月・360日/.test(world().textContent) },
        { say: '月の名前も付けられます（なくても大丈夫です）。', at: () => own('names'), act: (el, a) => a.type(el, MONTHS), then: () => world().querySelector('.tl-say'), ok: () => own('names').value === MONTHS && /穂月10日/.test(world().textContent) },
        { say: '「保存」を押すと、その名前の月が、異世界の段に並びます。書いた出来事は、変わりません。', at: () => [...document.querySelectorAll('.modal .btn')].find((b) => b.textContent.trim() === '保存'), act: 'tap', then: named, wait: 2600, ok: () => !world() && named().length > 0 },
      ],
    },
    {
      key: 'aicost', name: 'AIの料金', title: 'AI：いくらかかって、だれが払うか', icon: 'yen', own: 'aicost',
      what: '設定の「AI」を開くと、いまの料金と、だれが払うかが、ひと目で分かります。新しい AI「5.6」も選べます。',
      open: () => ex.ai(), close: () => {},
      steps: [
        { say: '設定の「AI」です。キーを入れていない人には、いちばん上に「いまは 0円」と出ます。', at: () => q('.modal .ai-bill'), ok: () => /いまは 0円/.test(q('.modal .ai-bill').textContent) },
        { say: '無料のものと、有料のものです。書くことや、AI を使わない添削は、いつでも無料です。', at: () => q('.modal .ai-fee'), ok: () => q('.modal .ai-fee').querySelectorAll('.is-free').length === 2 },
        { say: '払うのは、キーを入れて使った人だけです。夢筆を作った人や、ほかの人には、請求されません。', at: () => q('.modal .ai-who') },
        { say: 'くわしい決まりは、ここを押すと読めます。', at: () => q('.modal .ai-more > summary'), act: 'tap', then: () => q('.modal .ai-more li'), wait: 2600, ok: () => q('.modal .ai-more').open },
        { say: '使う AI に、新しい「5.6」を足しました。選んであるのは、前と同じ AI です。', at: () => [...document.querySelectorAll('.modal .ai-model')].slice(0, 2), ok: () => q('.modal .ai-model input:checked').value === NS.AICost.FIRST },
        { say: '「5.6」では、送った文章が30日間保存されます。選ぶ前に、ここで読めます。', at: () => q('.modal .ai-model-keep') },
      ],
    },
    {
      key: 'news', name: 'お知らせ', title: 'お知らせ：変わったことが読める', icon: 'bell', own: 'news',
      what: '夢筆が新しくなったとき、何が変わったかを読める場所です。変わった所へ、そのまま行けます。',
      open: () => ex.news(), close: () => ex.seal('timeline'),
      steps: [
        { say: '「お知らせ」は、作品の一覧のいちばん上にあります。読んでいないものがあると「新着」と出ます。', at: () => q('.home-news'), act: 'tap', then: () => entries()[0], ok: () => entries().length > 3 },
        { say: '新しい順に並びます。1行ずつ「追加」「変更」「修正」が付きます。一度開くと「新着」は消えます。', at: () => entries()[0], ok: () => entries()[0].open && !!q('.news-kind') },
        { say: '前のものは、たたんであります。題を押すと開きます。', at: () => oldOne().querySelector('summary'), act: 'tap', then: oldOne, ok: () => oldOne().open },
        { say: 'このボタンで、変わった所へそのまま行けます。年表を開いてみます。', at: () => goTo('年表')(oldOne()), act: 'tap', then: () => all('.tlb')[0], wait: 2200, ok: () => NS.App.route === 'lore' && !q('.news') && !!all('.tlb')[0] },
      ],
    },
    {
      key: 'people', name: '人物の新しい欄', title: '人物：種族・平均寿命・国籍の欄', icon: 'users', own: 'people',
      what: '種族・平均寿命・人種・民族・国籍を書けるようになりました。言葉の意味も、その場で読めます。',
      open: () => ex.people('ex-sylph', '種族・民族・国籍'), close: () => ex.seal('people'),
      steps: [
        { say: 'エルフのシルフィです。種族は、下の札を押すだけで入ります。「ドワーフ」を押してみます。', at: () => chip('race', 'ドワーフ'), act: 'tap', then: () => cell('race'), ok: () => written('race') === 'ドワーフ' },
        { say: '「ドワーフ」に変わりました。もとの「エルフ」に戻します。', at: () => chip('race', 'エルフ'), act: 'tap', ok: () => written('race') === 'エルフ' },
        { say: '平均寿命を書くと、いまの年齢が、人間なら何歳くらいかが下に出ます。', at: () => cell('lifespan'), ok: () => /人間なら/.test(cell('lifespan').textContent) },
        { say: '種族・人種・民族・国籍のちがいは、ここを押すと読めます。', at: () => all('.word-help > summary')[0], act: 'tap', then: () => all('.word-list')[0], wait: 3200, ok: () => all('.word-help')[0].open },
        { say: '国籍は、地図にある国が札になっています。「ガラン帝国」を押すと、2つめの国籍になります。', at: () => chip('nation', 'ガラン帝国'), act: 'tap', then: () => cell('nation'), ok: () => /エルミナ王国.*ガラン帝国/.test(written('nation')) },
      ],
    },
    {
      key: 'nation', name: '地図で国を足す', title: '地図で国を足して、そのまま国籍に', icon: 'map', own: 'people',
      what: '人物の欄から地図へ行き、国を囲んで名前を付けると、そのまま国籍に入ります。',
      open: () => ex.people('ex-mio', '種族・民族・国籍'), close: () => ex.seal('people'),
      steps: [
        { say: 'ミオの国籍は、まだ空です。「地図で国を足す」を押すと、地図が開きます。', at: () => by('.field-cell[data-field="nation"] .btn', '地図で国を足す'), act: 'tap', wait: 1500, ok: () => NS.App.route === 'map' },
        { say: '国にしたい所を、指でぐるっと囲みます。ここでは、東の半島を囲みます。', at: peninsula, slow: 30000, more: 3500, act: (s, a) => a.trace(q('.map-canvas'), fine(COAST).map(onMap())), wait: 1500, ok: () => !!q('.area-new input') },
        { say: `囲むと、名前を書く欄が出ます。「${LAND}」と書いてみます。`, at: () => q('.area-new input'), more: 800, act: (el, a) => a.type(el, LAND), ok: () => q('.area-new input').value === LAND },
        { say: '下に、ほかの国があると、こう聞かれます。「独立した国にする」を押します。', at: () => by('.area-new .btn', '独立した国にする'), act: 'tap', then: () => by('.area-new .btn', `「${LAND}」を国籍に`), ok: () => !!by('.area-new .btn', `「${LAND}」を国籍に`) && !by('.area-new .btn', '独立した国にする') },
        { say: 'このボタンを押すと、国籍に入って、人物の画面に戻ります。', at: () => by('.area-new .btn', `「${LAND}」を国籍に`), act: 'tap', then: () => cell('nation'), wait: 1500, ok: () => written('nation') === LAND },
        { say: 'ミオの国籍に入りました。ほかの人物も、この国を札で選べるようになっています。', at: () => cell('nation'), ok: () => !!chip('nation', LAND) },
      ],
    },
    {
      key: 'gift', name: 'ギフトの欄', title: '人物：ギフト（特別な力）の欄', icon: 'star', own: 'gift',
      what: '鑑定・言語理解のような力を、1つずつの札に書けます。よくある例から足すこともできます。',
      open: () => ex.people('ex-ren', 'ギフト・特別な力'), close: () => ex.seal('people'),
      steps: [
        { say: '主人公レンの、特別な力です。「鑑定」の札を押すと、中身が開きます。', at: () => gift('鑑定').querySelector('summary'), act: 'tap', ok: () => gift('鑑定').open },
        { say: 'できること・だれからもらったか・使う条件・代償を、分けて書けます。', at: () => gift('鑑定'), wait: 1500 },
        { say: 'よくある力は、下の例から足せます。「アイテムボックス」を押してみます。', at: () => by('.gift-sugg .chip', 'アイテムボックス'), act: 'tap', then: () => gift('アイテムボックス'), ok: () => gift('アイテムボックス').open },
        { say: '名前と、できることが入りました。あとは、物語に合わせて書き直すだけです。', at: () => gift('アイテムボックス').querySelector('.gift-body') },
      ],
    },
    {
      key: 'dots', name: '年表の丸と種類', title: '年表：丸を押すと内容が出る', icon: 'rows', own: 'timeline',
      what: '丸には文字を書かず、押すと内容が出ます。「重要」「些細な事」などの種類で、丸の色と形が変わります。',
      open: () => ex.timeline(), close: () => ex.seal('timeline'),
      steps: [
        { say: '内容は、丸を押したときだけ出ます。赤い星の丸を押してみます。', at: () => ball('交通事故にあう'), act: 'tap', then: cards, ok: () => opened(ball('交通事故にあう')) },
        { say: '内容は、出したままになります。別の丸も押すと、いっしょに見られます。', at: () => ball('写本師の家に'), act: 'tap', then: cards, ok: () => opened(ball('交通事故にあう')) && opened(ball('写本師の家に')) },
        { say: '同じ丸をもう一度押すと、しまえます。', at: () => ball('交通事故にあう'), act: 'tap', ok: () => !opened(ball('交通事故にあう')) },
        { say: '丸の色と形は、出来事の「種類」です。見分け方は、ここに出ています。', at: () => all('.tlb-keys')[0] },
        { say: '種類は、内容の下のボタンで変えられます。', at: () => all('.tlb-cards .tlb-kind')[0], below: 262, act: 'tap', then: kinds, ok: () => !!kinds() },
        { say: '「重要」を選ぶと、ふつうの丸が、赤い星に変わります。', at: () => [...kinds().querySelectorAll('.popmenu-item')].find((b) => b.textContent.includes('重要')), act: 'tap', then: () => ball('写本師の家に'), wait: 2200, ok: () => NS.App.project.timeline.find((t) => t.title.startsWith('写本師の家に')).kind === 'major' },
      ],
    },
    {
      key: 'sizes', name: '年表の大きさ', title: '年表：1日ずつの丸と、まとまった丸', icon: 'clock', own: 'days',
      what: '「最大」で1日が丸1つになり、「最小」で近い日が紫の丸にまとまります。',
      open: () => ex.days(), close: () => ex.seal('days'),
      steps: [
        { say: '「最大」を押すと、1日が、丸1つになります。', at: () => size('最大'), act: 'tap', then: () => all('.tlb-main .tlb')[0] || all('.tlb')[0], wait: 2200, ok: () => lit('最大') && all('.tlb-blank').length > 0 },
        { say: '何もない日の、小さい丸も押せます。その日の出来事を、ここから書けます。', at: () => middle(all('.tlb-blank')), act: 'tap', then: cards, ok: () => !!by('.tlb-cards .btn', 'この日に書く') },
        { say: '「最小」を押すと、近い日の出来事が、紫の丸にまとまります。', at: () => size('最小'), act: 'tap', then: () => all('.is-some .tlb-card')[0], wait: 2200, ok: () => lit('最小') && all('.is-some .tlb-card').length > 0 },
        { say: '紫の丸を押すと、中の出来事が、日の順に並びます。', at: () => all('.is-some .tlb-card')[0], act: 'tap', then: cards, ok: () => all('.tlb-each').length > 1 },
        { say: '1つ押すと、その内容が開きます。', at: () => all('.tlb-each')[0], act: 'tap', then: () => all('.tlb-inside > li')[0], ok: () => opened(all('.tlb-each')[0]) },
        { say: '「標準」で、ふだんの大きさに戻ります。「−」「＋」なら、少しずつ変えられます。', at: () => size('標準'), act: 'tap', ok: () => lit('標準') },
      ],
    },
    {
      key: 'marks', name: 'かっこ・記号と読点', title: 'かっこ・記号と読点の使い方', icon: 'info', own: 'marks',
      what: '「」『』（）……――！？の使い分けと、読点（、）を打つとよい所を、例つきで見られます。',
      open: () => ex.marks(),
      steps: [
        { say: '「使い方」の中に、かっこ・記号の説明を入れました。', at: () => q('.modal .marks > p'), ok: () => /正解はありません/.test(txt(q('.modal .marks > p'))) },
        { say: '記号を押すと、例と、小説での書き方が出ます。', at: () => q('.marks-item > summary'), act: 'tap', then: () => q('.marks-item[open] .marks-body'), ok: () => !!q('.marks-item[open]') },
        { say: '何の資料を見て書いたかも、1つずつ出しています。', at: () => q('.marks-item[open] .marks-src'), ok: () => /資料/.test(txt(q('.marks-item[open] .marks-src'))) },
        { say: '下には、読点（、）を打つとよい所が4つ。これは、2通りに読めてしまう例です。', at: () => q('.marks-comma[data-kind="amb"]'), ok: () => /黒い/.test(txt(q('.marks-comma[data-kind="amb"]'))) },
        { say: '「打たなくてよい所」も書きました。短い主語のあとには、夢筆は知らせません。', at: () => q('.marks-no > summary'), act: 'tap', then: () => q('.marks-no dl'), ok: () => !!q('.marks-no[open]') },
      ],
    },
    {
      key: 'photo', name: '貼った地図の画像', title: '自分で描いた地図を、貼って使う', icon: 'image', own: 'photo',
      what: '自分で描いた地図や、ダウンロードした地図の画像を、地図そのものとして貼れます。薄くして、なぞり書きの下絵にもできます。',
      open: () => ex.photo(),
      steps: [
        { say: '手で描いた絵を貼った地図です。「新しい地図」の「画像を貼る」で作れます。', at: () => q('.map-canvas'), ok: () => !!(NS.App.project.maps[0] && NS.App.project.maps[0].photo) },
        { say: '上の「地図の設定」に、「貼った地図の画像」の欄があります。', at: () => q('.btn', '地図の設定'), act: 'tap', then: () => q('.map-photo-part'), slow: 2000, ok: () => !!q('.map-photo-part') },
        { say: '「画像の濃さ」で、貼った絵を薄くできます。下の「どういうときに使う？」を押します。', at: () => q('.map-photo-part summary', 'どういうときに使う'), act: 'tap', then: () => q('.map-photo-part details[open]'), ok: () => !!q('.map-photo-part details[open]') },
        { say: '「画像を出す」を外すと、画像だけを隠せます。置いた町や地名は残ります。', at: () => q('.map-photo-part .check'), ok: () => /画像を出す/.test(txt(q('.map-photo-part .check'))) },
        { say: '「取りはずす」は、押すと確かめる画面が出ます。まちがって消えません。', at: () => q('.map-photo-part .btn', '取りはずす'), ok: () => !!q('.map-photo-part .btn', '取りはずす') },
        { say: '貼った絵の上に、町・道・国の範囲・地名を置けます。距離も測れます。', at: () => q('.map-tools'), ok: () => !!q('.map-tools') },
      ],
    },
    {
      key: 'readshape', name: '絵から陸と海を読み取る', title: '描いた絵から、夢筆の地形の地図を作る', icon: 'map', own: 'photo',
      what: '貼った絵の色や線から、陸と海の形を読み取って、海岸・山・森のある夢筆の地図を新しく作れます。',
      open: () => ex.photo(),
      close: () => { const b = [...document.querySelectorAll('.modal-footer .btn')].find((e) => e.textContent.trim() === 'キャンセル'); if (b) b.click(); },
      steps: [
        { say: '手で描いた絵を貼った地図です。上の「地図の設定」を開きます。', at: () => q('.btn', '地図の設定'), act: 'tap', then: () => q('.map-photo-part'), slow: 2000, ok: () => !!q('.map-photo-part') },
        { say: '「陸と海を読み取る」を押します。いまの地図は、消えません。', at: () => q('.map-photo-part .btn', '陸と海を読み取る'), act: 'tap', then: () => q('.modal .ms-note'), slow: 2500, ok: () => !!q('.modal .ms-part') },
        { say: '緑が陸、青が海です。描いた形のとおりに読み取れたかが、ひと目で分かります。', at: () => q('.modal .mp-shot-wrap'), ok: () => /陸は全体の|ほとんど/.test(txt(q('.modal .ms-note'))) },
        { say: '読み取り方は2つ。色で分けるか、線で囲まれた内側を陸にするかです。', at: () => q('.modal .ms-hows'), ok: () => document.querySelectorAll('.modal input[name="ms-how"]').length === 2 },
        { say: '海の色は、選び直せます。見本をタップしても、その場所の色を海にできます。', at: () => q('.modal .ms-colours'), ok: () => document.querySelectorAll('.modal .ms-sw').length > 1 },
        { say: 'どちらかが多すぎるときは、「海と陸の分かれめ」を動かします。', at: () => q('.modal .ms-slider'), ok: () => !!q('.modal .ms-range') },
        { say: '「この形で地図を作る」を押すと、山・森・川の入った地図が1枚ふえます。', at: () => q('.modal-footer .btn-primary'), ok: () => !!q('.modal-footer .btn-primary') },
      ],
    },
    {
      key: 'mapbig', name: '地図を画面いっぱいに', title: '地図だけを、横画面や画面いっぱいで見る', icon: 'expand', own: 'mapbig',
      what: '上の帯と下の切り替えを隠して、地図だけを画面いっぱいに出せます。地図の画面だけを横向きにもできます。右上の札は、たためます。',
      open: () => ex.island(),
      close: () => { if (window.Tsuzuri && Tsuzuri.MapFull) { Tsuzuri.MapFull.setFolded(false, document.querySelector('.mapfull-bar')); Tsuzuri.MapFull.setFull(false); } },
      steps: [
        { say: 'スマートフォンでは、上の帯と下の切り替えにはさまれて、地図が狭くなります。「画面いっぱい」を押します。', at: () => q('.btn', '画面いっぱい'), act: 'tap', then: () => q('.mapfull-bar'), slow: 1800, ok: () => document.documentElement.classList.contains('map-full') },
        { say: '上の帯も下の切り替えも消えました。道具の列は残るので、選ぶ・動かすは使えます。', at: () => q('.map-stage'), ok: () => getComputedStyle(document.getElementById('topbar')).display === 'none' && getComputedStyle(q('.map-tools')).display !== 'none' },
        { say: '戻し方は、いつも右上に出ています。拡大・縮小・全体も、ここから使えます。', at: () => q('.mapfull-bar'), ok: () => document.querySelectorAll('.mapfull-bar .btn').length >= 4 },
        { say: '札が地図の題名に重なるときは、札の左端の「>」を押します。', at: () => q('.mapfull-fold'), act: 'tap', then: () => q('.mapfull-bar.folded'), slow: 1200, ok: () => document.querySelector('.mapfull-bar').classList.contains('folded') },
        { say: '小さな丸いボタンだけになり、下の地図が見えます。もう一度押すと開きます。', at: () => q('.mapfull-fold'), act: 'tap', then: () => q('.mapfull-bar .btn', 'もとの画面'), slow: 1200, ok: () => !document.querySelector('.mapfull-bar').classList.contains('folded') },
        { say: '「もとの画面」で戻ります。Esc キーや、Android の「戻る」でも戻ります。', at: () => q('.mapfull-bar .btn', 'もとの画面'), act: 'tap', then: () => q('.map-topbar'), slow: 1800, ok: () => !document.documentElement.classList.contains('map-full') },
      ],
    },
    {
      key: 'handside', name: '持つ手に合わせる', title: 'メニューとボタンを、左右逆にもできる', icon: 'hand', own: 'hand',
      what: '左手で持つ人と右手で持つ人が、メニューとボタンを押しやすい側に寄せられます。',
      open: () => ex.hand(),
      close: () => { if (window.Tsuzuri && Tsuzuri.Hand) Tsuzuri.Hand.set(''); },
      steps: [
        { say: '設定の「表示・入力」に「持つ手」を足しました。', at: () => q('.modal .hand-settings .field-label'), ok: () => /持つ手/.test(txt(q('.modal .hand-settings .field-label'))) },
        { say: '小さな絵で、メニューとボタンがどちら側に寄るかが分かります。', at: () => q('.modal .hand-picks'), ok: () => document.querySelectorAll('.modal .hand-pick .hand-shot').length === 3 },
        { say: '「右手で持つ」を押します。', at: () => q('.modal .hand-pick[data-v="right"]'), act: 'tap', then: () => q('.modal .hand-pick[data-v="right"].active'), ok: () => document.documentElement.classList.contains('hand-right') },
        { say: '下の説明も、右手のものに変わります。', at: () => q('.modal .hand-settings .field-hint'), ok: () => /右/.test(txt(q('.modal .hand-settings .field-hint'))) },
        { say: '設定を閉じると、もう並びが変わっています。', at: () => q('.modal .modal-header button[title="閉じる"]'), act: 'tap', then: () => q('#sidebar'), slow: 1200, ok: () => !document.querySelector('.modal') },
        { say: 'メニューの列が、右の端へ。文章や矢印の向きは変えません。', at: () => q('#sidebar'), ok: () => document.documentElement.classList.contains('hand-right') && getComputedStyle(document.documentElement).direction === 'ltr' },
      ],
    },
    {
      key: 'dict', name: 'ものの始まりの辞典', title: 'ものの始まり・伝説・歴史の辞典', icon: 'dict', own: 'dict',
      what: '辞書に、ものの始まり・伝説・神話・歴史の出来事の辞典を足しました。押したときだけ取ってきます。',
      open: () => ex.dict(),
      steps: [
        { say: '辞書に「ものの始まり」「伝説・神話」「歴史の出来事」を足しました。', at: () => dhit('.chips .chip', PACK), ok: () => !!dhit('.chips .chip', PACK) },
        { say: '夢筆を開くときには読み込みません。書く画面は重くなりません。', at: () => dhit('.chips .chip', PACK), act: 'tap', then: () => dhit('.dict-list button', 'この辞典を読み込む'), ok: () => !!dhit('.dict-list button', 'この辞典を読み込む') },
        { say: 'このボタンを押したときだけ、辞典を取ってきます。', at: () => dhit('.dict-list button', 'この辞典を読み込む'), act: 'tap', then: () => q('.modal .dict-pack-item'), slow: 4000, ok: () => din('.dict-pack-item').length >= 3 },
        { say: 'いつ・その前は何を使っていたか・諸説・見た資料が出ます。', at: () => q('.modal .dict-pack-item > summary'), act: 'tap', then: () => q('.modal .dict-pack-item[open] .dict-pack-body'), ok: () => !!q('.modal .dict-pack-item[open]') },
        { say: '下の「辞書のデータ」に、取ってある大きさが出ます（お試し版では0のまま）。', at: () => q('.modal .dict-data'), ok: () => /辞書のデータ/.test(txt(q('.modal .dict-data'))) },
        { say: '重くなったら、ここで消せます。作品や設定資料は消えません。', at: () => dhit('.dict-data button', '辞書のデータを消す'), ok: () => /作品.*消えません/s.test(txt(q('.modal .dict-data'))) },
      ],
    },
  ];
};
