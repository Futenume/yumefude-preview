if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 造語の文字・魔法陣（線の記録・組み立て・照らし合わせの計算。画面には依存しないので Node でも動く）
 *
 * ・文字：1000×1000 の枠に描いた線（点の列と太さ）として持つ。どの大きさでもくっきり描ける。
 *   読み（「ア」「火」「ファイア」など）を付けると、ふつうの文で打った言葉をその文字で書ける（長い読みから先に当てる）。
 * ・魔法陣：層（円・文字の帯・点の円・星形・巡る矢印・放射線・目盛り・印・中心・四隅の星）の重ね。1000×1000 の枠で、
 *   半径 1 が 470。線は文字の帯と点の円の中を通らないように切る（白地でも透明でも、文字に線が重ならない）。
 * ・理論から組み立てる：属性（元素）の並びと、その間の関係から形を決める。もとにした考え方（実際に読んだ資料）：
 *   - 五行：相生（生む順）は円の外周を時計回りに巡る矢印、相克（抑える）は円の内側の星形の矢印。
 *     生む順は 木→火→土→金→水、抑える順は 木→土→水→火→金（ひとつ飛ばし）。
 *     （Wikipedia「Wuxing (Chinese philosophy)」、New World Encyclopedia「Wu Xing」）
 *   - 四元素（アリストテレス『生成消滅論』）：火＝熱・乾、空気＝熱・湿、水＝冷・湿、土＝冷・乾。
 *     四角の角に元素を置くと、となりどうしは性質を一つ共有し、向かい合う火と水・空気と土は性質を共有せず対立する。
 *     （Oxford History of Science Museum「The four terrestrial elements」、Wikipedia「Classical element」）
 *   - 魔術の円：同心円の間の帯に名を書く。ヘプタメロン（三重の円・内側の円に四つの名と十字・円の外の四隅に五芒星）、
 *     ソロモンの鍵（二重の円の間に名をらせん状に書き、中心に四角）。（sacred-texts.com、esotericarchives.com）
 */
(function (NS) {
  'use strict';

  const SIZE = 1000;          // 枠の大きさ（文字も魔法陣も）
  const C = SIZE / 2;         // 中心
  const R = 470;              // 魔法陣の半径 1 の長さ
  const D2R = Math.PI / 180;
  const ID_RE = /^[A-Za-z0-9_-]{1,80}$/;

  // 上限（壊れたデータや大きすぎるデータで重くならないように）
  const LIMITS = { glyphs: 300, strokes: 80, points: 800, circles: 60, ink: 400, layers: 40, labels: 24, text: 400 };

  const num = (v, d) => (v === null || v === '' || v === undefined || !Number.isFinite(+v) ? d : +v);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const str = (v, max) => (v == null ? '' : String(v)).slice(0, max || 200);
  const round1 = (v) => Math.round(v * 10) / 10;
  const f = (v) => String(round1(v)); // SVG に書く数
  function gcd(a, b) { a = Math.abs(a); b = Math.abs(b); while (b) { [a, b] = [b, a % b]; } return a; }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // ───── 線（ストローク） ─────
  /** 点の列を間引く（Ramer–Douglas–Peucker 法）。始点と終点は残す */
  function simplify(d, tol) {
    const n = d.length / 2;
    if (n <= 2) return d.slice();
    tol = tol == null ? 1.5 : tol;
    const keep = new Uint8Array(n);
    keep[0] = 1;
    keep[n - 1] = 1;
    const stack = [[0, n - 1]];
    while (stack.length) {
      const [a, b] = stack.pop();
      const ax = d[a * 2];
      const ay = d[a * 2 + 1];
      const bx = d[b * 2];
      const by = d[b * 2 + 1];
      const dx = bx - ax;
      const dy = by - ay;
      const L = Math.hypot(dx, dy);
      let best = -1;
      let bi = -1;
      for (let i = a + 1; i < b; i++) {
        const px = d[i * 2];
        const py = d[i * 2 + 1];
        const dist = L < 1e-9 ? Math.hypot(px - ax, py - ay) : Math.abs(dy * px - dx * py + bx * ay - by * ax) / L;
        if (dist > best) { best = dist; bi = i; }
      }
      if (best > tol && bi > 0) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
    }
    const out = [];
    for (let i = 0; i < n; i++) if (keep[i]) out.push(d[i * 2], d[i * 2 + 1]);
    return out;
  }

  /** 点の列を、なめらかな線の SVG パスにする（点と点の中点を通る2次曲線）。点が1つなら小さな点 */
  function strokeD(d) {
    const n = d.length / 2;
    if (n < 1) return '';
    if (n === 1) return `M${f(d[0])} ${f(d[1])}l0.1 0`;
    if (n === 2) return `M${f(d[0])} ${f(d[1])}L${f(d[2])} ${f(d[3])}`;
    let s = `M${f(d[0])} ${f(d[1])}`;
    for (let i = 1; i < n - 1; i++) {
      const x = d[i * 2];
      const y = d[i * 2 + 1];
      const mx = (x + d[i * 2 + 2]) / 2;
      const my = (y + d[i * 2 + 3]) / 2;
      s += `Q${f(x)} ${f(y)} ${f(mx)} ${f(my)}`;
    }
    return s + `L${f(d[n * 2 - 2])} ${f(d[n * 2 - 1])}`;
  }

  /** 対称に描いた線（rep 回まわす・mir で左右反転も）を、実際に描く点の列の組にする */
  function strokeCopies(s) {
    const rep = Math.max(1, s.rep || 1);
    const out = [];
    const base = [s.d];
    if (s.mir) base.push(s.d.map((v, i) => (i % 2 === 0 ? SIZE - v : v)));
    for (let k = 0; k < rep; k++) {
      const a = (k * 2 * Math.PI) / rep;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      base.forEach((d) => {
        if (k === 0) { out.push(d); return; }
        const r = new Array(d.length);
        for (let i = 0; i < d.length; i += 2) {
          const x = d[i] - C;
          const y = d[i + 1] - C;
          r[i] = C + x * ca - y * sa;
          r[i + 1] = C + x * sa + y * ca;
        }
        out.push(r);
      });
    }
    return out;
  }

  /** 点 (x, y) が線に触れているか（消しゴム）。tol は線の太さの半分に足すゆとり */
  function hitStroke(s, x, y, tol) {
    const lim = (s.w || 0) / 2 + (tol || 0);
    return strokeCopies(s).some((d) => {
      if (d.length === 2) return Math.hypot(d[0] - x, d[1] - y) <= lim;
      for (let i = 0; i + 3 < d.length; i += 2) {
        if (segDist(x, y, d[i], d[i + 1], d[i + 2], d[i + 3]) <= lim) return true;
      }
      return false;
    });
  }
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const L2 = dx * dx + dy * dy;
    let t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
    t = clamp(t, 0, 1);
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  // ───── 読み込んだデータの安全確認 ─────
  function normStroke(s) {
    if (!s || typeof s !== 'object' || !Array.isArray(s.d)) return null;
    const d = [];
    for (let i = 0; i + 1 < s.d.length && d.length < LIMITS.points * 2; i += 2) {
      const x = +s.d[i];
      const y = +s.d[i + 1];
      if (!Number.isFinite(x) || !Number.isFinite(y) || s.d[i] === null || s.d[i + 1] === null) continue;
      d.push(clamp(Math.round(x), -200, SIZE + 200), clamp(Math.round(y), -200, SIZE + 200));
    }
    if (!d.length) return null;
    const out = { w: clamp(Math.round(num(s.w, 40)), 2, 200), d };
    const rep = Math.round(num(s.rep, 1));
    if (rep > 1) out.rep = Math.min(24, rep);
    if (s.mir === true) out.mir = true;
    return out;
  }
  const normStrokes = (v, max) => (Array.isArray(v) ? v : []).map(normStroke).filter(Boolean).slice(-max);

  function normGlyphs(v, mkId) {
    const seen = new Set();
    return (Array.isArray(v) ? v : []).filter((g) => g && typeof g === 'object').slice(0, LIMITS.glyphs).map((g) => {
      let id = typeof g.id === 'string' && ID_RE.test(g.id) && !seen.has(g.id) ? g.id : mkId('gl');
      while (seen.has(id)) id = mkId('gl');
      seen.add(id);
      return { id, ch: str(g.ch, 12).replace(/[\r\n]/g, ''), name: str(g.name, 60), note: str(g.note, 1000), strokes: normStrokes(g.strokes, LIMITS.strokes) };
    });
  }

  // 層の種類と、変えられる値（[キー, 見出し, 最小, 最大, 刻み]）。画面の操作もこの表から作る
  const LAYER_TYPES = {
    ring: { label: '円', icon: 'polygon', defaults: { r: 0.8, w: 4 }, params: [['r', '半径', 0.05, 1.05, 0.01], ['w', '太さ', 1, 30, 1]] },
    band: {
      label: '文字の帯', icon: 'text', defaults: { r: 0.8, h: 0.12, text: '', rep: true, script: true, w: 3 },
      params: [['r', '外側の半径', 0.12, 1.05, 0.01], ['h', '帯の幅', 0.04, 0.3, 0.01], ['w', '線の太さ', 1, 20, 1], ['text', '文字', 'text'], ['rep', 'くり返して一周させる', 'check'], ['script', '造語の文字で書く', 'check']],
    },
    nodes: {
      label: '点の円（属性）', icon: 'sparkles', defaults: { r: 0.9, n: 6, s: 0.085, rot: 0, w: 4, labels: [], script: true },
      params: [['r', '半径', 0.1, 1.05, 0.01], ['n', '数', 1, 24, 1], ['s', '大きさ', 0.03, 0.2, 0.005], ['rot', '回転（度）', -180, 180, 1], ['w', '線の太さ', 1, 20, 1], ['labels', '中の文字（・で区切る）', 'list'], ['script', '造語の文字で書く', 'check']],
    },
    star: {
      label: '星形・多角形', icon: 'star', defaults: { r: 0.9, n: 5, k: 2, rot: 0, w: 3, arrow: false, dash: false },
      params: [['r', '半径', 0.05, 1.05, 0.01], ['n', '頂点の数', 3, 24, 1], ['k', '飛ばす数（1で多角形）', 1, 11, 1], ['rot', '回転（度）', -180, 180, 1], ['w', '太さ', 1, 20, 1], ['arrow', '矢印（向き）を付ける', 'check'], ['dash', '点線にする', 'check']],
    },
    flow: { label: '巡る矢印', icon: 'rotate', defaults: { r: 0.9, n: 6, rot: 0, rev: false }, params: [['r', '半径', 0.1, 1.05, 0.01], ['n', '数', 2, 24, 1], ['rot', '回転（度）', -180, 180, 1], ['rev', '反時計回り', 'check']] },
    spokes: { label: '放射線', icon: 'sliders', defaults: { r0: 0.2, r1: 0.9, n: 8, rot: 0, w: 3 }, params: [['r0', '内側の半径', 0, 1, 0.01], ['r1', '外側の半径', 0.05, 1.05, 0.01], ['n', '本数', 1, 48, 1], ['rot', '回転（度）', -180, 180, 1], ['w', '太さ', 1, 20, 1]] },
    ticks: { label: '目盛り', icon: 'ruler', defaults: { r: 0.6, n: 36, len: 0.03, w: 2, rot: 0 }, params: [['r', '半径', 0.05, 1.05, 0.01], ['n', '数', 2, 180, 1], ['len', '長さ', 0.005, 0.15, 0.005], ['w', '太さ', 1, 12, 1], ['rot', '回転（度）', -180, 180, 1]] },
    marks: {
      label: '印・言葉', icon: 'marker', defaults: { r: 0.4, n: 4, rot: 0, off: false, shape: 'cross', s: 0.05, labels: [], script: true, w: 3 },
      params: [['r', '半径', 0, 1.05, 0.01], ['n', '数', 1, 24, 1], ['rot', '回転（度）', -180, 180, 1], ['off', '半分ずらす（点と点の間に置く）', 'check'], ['shape', '形', 'select', [['cross', '十字'], ['dot', '点'], ['tri', '三角'], ['star', '星'], ['none', 'なし（文字だけ）']]], ['s', '大きさ', 0.02, 0.15, 0.005], ['labels', '文字（・で区切る）', 'list'], ['script', '造語の文字で書く', 'check'], ['w', '線の太さ', 1, 12, 1]],
    },
    core: {
      label: '中心', icon: 'compass', defaults: { shape: 'circle', s: 0.2, text: '', script: true, w: 4, rot: 0 },
      params: [['shape', '形', 'select', [['none', 'なし'], ['circle', '円'], ['square', '四角'], ['tri', '三角'], ['hex', '六角'], ['star', '五芒星']]], ['s', '大きさ', 0.05, 0.5, 0.01], ['rot', '回転（度）', -180, 180, 1], ['text', '中の文字', 'text'], ['script', '造語の文字で書く', 'check'], ['w', '線の太さ', 1, 20, 1]],
    },
    corners: { label: '四隅の星', icon: 'star', defaults: { s: 0.09, w: 3 }, params: [['s', '大きさ', 0.03, 0.15, 0.005], ['w', '太さ', 1, 12, 1]] },
  };
  const SHAPES = { marks: ['cross', 'dot', 'tri', 'star', 'none'], core: ['none', 'circle', 'square', 'tri', 'hex', 'star'] };

  function normLayer(l) {
    if (!l || typeof l !== 'object' || !LAYER_TYPES[l.t]) return null;
    const T = LAYER_TYPES[l.t];
    const out = { t: l.t };
    T.params.forEach(([k, , lo, hi, step]) => {
      const dflt = T.defaults[k];
      if (lo === 'text') out[k] = str(l[k], LIMITS.text).replace(/[\r\n]+/g, ' ');
      else if (lo === 'check') out[k] = typeof l[k] === 'boolean' ? l[k] : !!dflt;
      else if (lo === 'list') out[k] = (Array.isArray(l[k]) ? l[k] : []).slice(0, LIMITS.labels).map((x) => str(x, 24).replace(/[\r\n]/g, ''));
      else if (lo === 'select') out[k] = SHAPES[l.t].includes(l[k]) ? l[k] : dflt;
      else {
        let v = clamp(num(l[k], dflt), lo, hi);
        if (step >= 1) v = Math.round(v);
        out[k] = v;
      }
    });
    return out;
  }

  const THEORY_DEFAULT = { elements: [], flow: true, curb: false, oppose: false, rays: true, between: [], chant: '', ward: '', core: '', coreShape: 'circle', dirs: false, corners: false, script: true, source: '' };
  function normTheory(t) {
    t = t && typeof t === 'object' ? t : {};
    const list = (v) => (Array.isArray(v) ? v : []).slice(0, LIMITS.labels).map((x) => str(x, 24).replace(/[\r\n]/g, '').trim()).filter(Boolean);
    return {
      elements: list(t.elements),
      flow: typeof t.flow === 'boolean' ? t.flow : THEORY_DEFAULT.flow,
      curb: t.curb === true,
      oppose: t.oppose === true,
      rays: typeof t.rays === 'boolean' ? t.rays : THEORY_DEFAULT.rays,
      between: list(t.between),
      chant: str(t.chant, LIMITS.text).replace(/[\r\n]+/g, ' '),
      ward: str(t.ward, LIMITS.text).replace(/[\r\n]+/g, ' '),
      core: str(t.core, 24).replace(/[\r\n]+/g, ''),
      coreShape: SHAPES.core.includes(t.coreShape) ? t.coreShape : THEORY_DEFAULT.coreShape,
      dirs: t.dirs === true,
      corners: t.corners === true,
      script: typeof t.script === 'boolean' ? t.script : true,
      source: ['terms', 'world', 'setting', 'preset', ''].includes(t.source) ? t.source : '',
    };
  }

  const BGS = ['paper', 'night', 'none'];
  function normCircles(v, mkId) {
    const seen = new Set();
    return (Array.isArray(v) ? v : []).filter((c) => c && typeof c === 'object').slice(0, LIMITS.circles).map((c) => {
      let id = typeof c.id === 'string' && ID_RE.test(c.id) && !seen.has(c.id) ? c.id : mkId('mc');
      while (seen.has(id)) id = mkId('mc');
      seen.add(id);
      const out = {
        id,
        name: str(c.name, 60),
        note: str(c.note, 2000),
        term: typeof c.term === 'string' && ID_RE.test(c.term) ? c.term : '',
        color: typeof c.color === 'string' && /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '',
        bg: BGS.includes(c.bg) ? c.bg : 'paper',
        rot: clamp(Math.round(num(c.rot, 0)), -180, 180),
        theory: normTheory(c.theory),
        layers: (Array.isArray(c.layers) ? c.layers : []).map(normLayer).filter(Boolean).slice(0, LIMITS.layers),
        ink: normStrokes(c.ink, LIMITS.ink),
      };
      if (c.manual === true) out.manual = true;
      return out;
    });
  }

  // ───── 言葉を文字に分ける ─────
  /** 読みをくらべる形（ひらがなはカタカナに、英字は小文字に、空白はつめる） */
  function key(s) {
    return String(s || '').normalize('NFKC').replace(/[\u3041-\u3096]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60)).toLowerCase().replace(/[\s\u3000]+/g, '');
  }
  /** 文を、文字（読みの一致する造語の文字）に分ける。長い読みから先に当てる。合わない字は missing */
  function segment(text, glyphs) {
    const map = new Map();
    let maxLen = 0;
    (glyphs || []).forEach((g) => {
      const k = key(g.ch);
      if (!k || map.has(k) || !g.strokes || !g.strokes.length) return;
      map.set(k, g);
      maxLen = Math.max(maxLen, Array.from(k).length);
    });
    const chars = Array.from(String(text || ''));
    // 空白は、どの読みにも含めない（読みが空白をまたいで当たらないように）
    const keys = chars.map((c) => (/^[\s\u3000]$/.test(c) ? '\u0000' : key(c)));
    const out = [];
    let i = 0;
    while (i < chars.length) {
      const c = chars[i];
      if (/^[\s\u3000]$/.test(c)) { out.push({ space: true, ch: c }); i++; continue; }
      let hit = null;
      for (let len = Math.min(maxLen, chars.length - i); len >= 1 && !hit; len--) {
        const k = keys.slice(i, i + len).join('');
        if (map.has(k)) hit = { glyph: map.get(k), len };
      }
      if (hit) { out.push({ glyph: hit.glyph, ch: chars.slice(i, i + hit.len).join('') }); i += hit.len; } else { out.push({ ch: c, missing: true }); i++; }
    }
    return out;
  }
  /** 文字がまだない字（重ならないように） */
  function missingChars(text, glyphs) {
    const seen = new Set();
    segment(text, glyphs).forEach((x) => { if (x.missing && !/^[・、。,.!?！？「」『』（）()\-ー〜~…]$/.test(x.ch)) seen.add(x.ch); });
    return Array.from(seen);
  }

  // ───── 設定から属性（元素）を集める ─────
  const KANJI_NUM = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
  function parseCount(s) {
    if (/^\d+$/.test(s)) return +s;
    if (s === '十') return 10;
    const m = /^([一二三四五六七八九])?十([一二三四五六七八九])?$/.exec(s);
    if (m) return (m[1] ? KANJI_NUM[m[1]] : 1) * 10 + (m[2] ? KANJI_NUM[m[2]] : 0);
    return KANJI_NUM[s] || 0;
  }
  const KIND_RE = /属性|元素|エレメント|精霊|系統|元素霊/;
  // 「七属性」「四大元素」「五種類の精霊」など（「第二属性」や「二つの属性を持つ」は数に入れない）
  const COUNT_RE = /(?<![第\d一二三四五六七八九十])(\d{1,2}|[一二三四五六七八九十]{1,3})(?:大|種類の)?(属性|元素|精霊|系統)/g;
  /** 文の中の「火・水・風・土の四大元素」「七属性」などを読む（並び・数） */
  function readElementText(text) {
    const s = String(text || '');
    const lists = [];
    const counts = [];
    let m;
    COUNT_RE.lastIndex = 0;
    while ((m = COUNT_RE.exec(s))) {
      const n = parseCount(m[1]);
      if (n >= 2 && n <= 24) counts.push({ n, word: m[0] });
    }
    // 「A・B・C(の)(N)(大)属性」：・で区切った並びのすぐあとに属性・元素などが続くもの
    const LIST_RE = /((?:[^\s、。・,，「」『』（）()]{1,8}・){1,23}[^\s、。・,，「」『』（）()]{1,8}?)(?:の|という|といった)?(?:\d{1,2}|[一二三四五六七八九十]{1,3})?(?:つの|種類の|大|種の)?(?:属性|元素|精霊|系統)/g;
    while ((m = LIST_RE.exec(s))) {
      const names = m[1].split('・').map((x) => x.trim()).filter(Boolean);
      // 最初の名前の前に付いた文（「この世界には火」の「この世界には」）を除く
      if (names.length) names[0] = names[0].replace(/^.*[はにがをもへでとや](?=[^\u3041-\u3096]+$)/, '');
      if (names.length >= 2) lists.push(names);
    }
    return { lists, counts };
  }
  /** 作品の設定から、属性（元素）の候補を出す。[{ from, label, names }] */
  function elementSources(p) {
    const out = [];
    if (!p) return out;
    const terms = (p.entries || []).filter((e) => e.type === 'term' && KIND_RE.test((e.fields && e.fields.kind) || '') && e.name);
    if (terms.length >= 2) out.push({ from: 'terms', label: '用語（分類が属性・元素など）', names: terms.slice(0, LIMITS.labels).map((e) => e.name.slice(0, 24)) });
    const texts = [['world', '世界観メモ', (p.rules && p.rules.world) || '']];
    (p.entries || []).filter((e) => e.type === 'term').forEach((e) => texts.push(['world', '用語「' + e.name + '」', [(e.fields && e.fields.desc) || '', (e.fields && e.fields.rule) || ''].join('\n')]));
    texts.forEach(([from, label, t]) => {
      readElementText(t).lists.forEach((names) => {
        if (!out.some((o) => o.names.join('・') === names.join('・'))) out.push({ from, label, names: names.slice(0, LIMITS.labels) });
      });
    });
    const st = p.rules && p.rules.setting;
    if (st && Array.isArray(st.elements)) {
      const names = st.elements.map((x) => x && x.name).filter(Boolean);
      if (names.length >= 2) out.push({ from: 'setting', label: '舞台の「地球にない元素・物質」', names: names.slice(0, LIMITS.labels) });
    }
    return out;
  }
  /** 設定の文に書かれた属性の数（「七属性」など）。食い違いの照らし合わせ用 */
  function settingCounts(p, c) {
    const out = [];
    if (!p) return out;
    const add = (where, t) => readElementText(t).counts.forEach((x) => { if (!out.some((o) => o.n === x.n && o.where === where)) out.push({ n: x.n, word: x.word, where }); });
    add('世界観メモ', (p.rules && p.rules.world) || '');
    const term = c && c.term ? (p.entries || []).find((e) => e.id === c.term) : null;
    if (term) add('用語「' + term.name + '」', [term.fields.desc || '', term.fields.rule || ''].join('\n'));
    return out;
  }

  // 属性のひな形（並び順が「巡る」順）。四元素は、となりが性質を一つ共有し、向かい合う元素が対立する並び
  const PRESETS = [
    { id: 'four', label: '四元素（火・空気・水・土）', elements: ['火', '空気', '水', '土'], between: ['熱', '湿', '冷', '乾'], flow: false, curb: false, oppose: true, rays: false,
      note: 'アリストテレスの四元素。火＝熱・乾、空気＝熱・湿、水＝冷・湿、土＝冷・乾。となりどうしは性質を一つ共有し（あいだの言葉）、向かい合う火と水・空気と土は対立する。' },
    { id: 'wuxing', label: '五行（木・火・土・金・水）', elements: ['木', '火', '土', '金', '水'], between: [], flow: true, curb: true, oppose: false, rays: false,
      note: '五行。外周の矢印が相生（木→火→土→金→水と生む順に巡る）、内側の星形の矢印が相克（ひとつ飛ばしの相手を抑える：木→土→水→火→金）。' },
    { id: 'six', label: '六属性（火・風・光・水・土・闇）', elements: ['火', '風', '光', '水', '土', '闇'], between: [], flow: false, curb: false, oppose: true, rays: false,
      note: '向かい合う属性どうし（火と水・風と土・光と闇）が対立する並び。物語でよく使われる組み合わせの一例。' },
  ];

  /** ひな形の、理論に入れる分 */
  function presetTheory(pr) {
    return { elements: pr.elements.slice(), between: pr.between.slice(), flow: pr.flow, curb: pr.curb, oppose: pr.oppose, rays: pr.rays, source: 'preset' };
  }

  // ───── 理論から層を作る ─────
  /** 理論（属性の並び・関係・詠唱など）から、魔法陣の層を組み立てる */
  function fromTheory(th) {
    th = normTheory(th);
    const els = th.elements;
    const n = els.length;
    const L = [];
    const rN = 0.9; // 属性の点を置く円（いちばん外の円）
    L.push({ t: 'ring', r: 1.0, w: 3 });
    L.push({ t: 'ring', r: rN, w: 5 });
    // 守りの名：外の円のすぐ内側の帯（ソロモンの鍵・ヘプタメロンの円は、円と円の間に名を書く）
    const wardR = n >= 2 ? rN - 0.1 : rN - 0.02;
    if (th.ward) L.push({ t: 'band', r: wardR, h: 0.12, text: th.ward, rep: true, script: th.script, w: 3 });
    const chantR = th.ward ? wardR - 0.2 : wardR - 0.08;
    if (th.chant) L.push({ t: 'band', r: chantR, h: 0.1, text: th.chant, rep: true, script: th.script, w: 3 });
    const innerR = th.chant ? chantR - 0.16 : chantR - 0.06;
    if (n >= 2) {
      if (th.oppose && n % 2 === 0) L.push({ t: 'star', r: rN, n, k: n / 2, rot: 0, w: 3, arrow: false, dash: true });
      if (th.curb && n >= 5) L.push({ t: 'star', r: rN, n, k: 2, rot: 0, w: 3, arrow: true, dash: false });
      // 中心からの線は、対立の線（直径）と重なるので、対立を描くときは描かない
      if (th.rays && !(th.oppose && n % 2 === 0)) L.push({ t: 'spokes', r0: th.coreShape === 'none' && !th.core ? 0 : 0.2, r1: rN, n, rot: 0, w: 3 });
      if (th.flow) L.push({ t: 'flow', r: rN, n, rot: 0, rev: false });
      if (th.between.length) L.push({ t: 'marks', r: rN + 0.055, n, rot: 0, off: true, shape: 'none', s: 0.045, labels: th.between.slice(0, n), script: th.script, w: 3 });
      L.push({ t: 'nodes', r: rN, n, s: n > 12 ? 0.055 : 0.085, rot: 0, w: 4, labels: els.slice(), script: th.script });
    }
    if (th.dirs) L.push({ t: 'marks', r: Math.max(0.3, innerR), n: 4, rot: 0, off: false, shape: 'cross', s: 0.045, labels: [], script: th.script, w: 3 });
    if (th.core || th.coreShape !== 'none') L.push({ t: 'core', shape: th.coreShape, s: 0.2, rot: 0, text: th.core, script: th.script, w: 4 });
    if (th.corners) L.push({ t: 'corners', s: 0.09, w: 3 });
    return L.map(normLayer).filter(Boolean);
  }

  function newCircle(mkId, opts) {
    opts = opts || {};
    const preset = PRESETS.find((x) => x.id === opts.preset);
    const theory = normTheory(Object.assign({}, THEORY_DEFAULT, preset ? presetTheory(preset) : {}, opts.theory || {}));
    const c = { id: mkId('mc'), name: opts.name || '新しい魔法陣', note: '', term: opts.term || '', color: '', bg: 'paper', rot: 0, theory, layers: [], ink: [] };
    if (opts.blank) c.layers = [normLayer({ t: 'ring', r: 0.95, w: 4 })];
    else c.layers = fromTheory(theory);
    return c;
  }

  // ───── 図形を作る（1000×1000 の枠の座標） ─────
  const polar = (rr, deg) => [C + rr * Math.cos(deg * D2R), C + rr * Math.sin(deg * D2R)];
  /** i 番目の点の角度（度）。0 番目が真上、時計回り */
  const angleOf = (i, n, rot, off) => -90 + rot + ((i + (off ? 0.5 : 0)) * 360) / n;

  /** 線分 A→B から、穴（円板・輪）の中にある部分を取り除き、残りの線分を返す */
  function cutSegment(ax, ay, bx, by, holes) {
    let keep = [[0, 1]];
    const dx = bx - ax;
    const dy = by - ay;
    const A = dx * dx + dy * dy;
    if (A < 1e-9) return [];
    holes.forEach((hh) => {
      // |P(t) - c|^2 が r0^2 以上 r1^2 以下の t の範囲を取り除く
      const ox = ax - hh.cx;
      const oy = ay - hh.cy;
      const Bq = 2 * (ox * dx + oy * dy);
      const Cq = ox * ox + oy * oy;
      const inside = (rr) => { // |P|^2 <= rr^2 となる t の区間
        const disc = Bq * Bq - 4 * A * (Cq - rr * rr);
        if (disc <= 0) return null;
        const s = Math.sqrt(disc);
        return [(-Bq - s) / (2 * A), (-Bq + s) / (2 * A)];
      };
      const outer = inside(hh.r1);
      if (!outer) return;
      const inner = hh.r0 > 0 ? inside(hh.r0) : null;
      const cuts = inner ? [[outer[0], inner[0]], [inner[1], outer[1]]] : [outer];
      cuts.forEach(([c0, c1]) => {
        const next = [];
        keep.forEach(([k0, k1]) => {
          if (c1 <= k0 || c0 >= k1) { next.push([k0, k1]); return; }
          if (c0 > k0) next.push([k0, c0]);
          if (c1 < k1) next.push([c1, k1]);
        });
        keep = next;
      });
    });
    return keep.filter(([t0, t1]) => t1 - t0 > 1e-4).map(([t0, t1]) => [ax + dx * t0, ay + dy * t0, ax + dx * t1, ay + dy * t1]);
  }

  function arrowHead(x, y, deg, size) {
    const a = deg * D2R;
    const ux = Math.cos(a);
    const uy = Math.sin(a);
    const px = -uy;
    const py = ux;
    const tip = [x + ux * size * 0.6, y + uy * size * 0.6];
    const b1 = [x - ux * size * 0.4 + px * size * 0.42, y - uy * size * 0.4 + py * size * 0.42];
    const b2 = [x - ux * size * 0.4 - px * size * 0.42, y - uy * size * 0.4 - py * size * 0.42];
    return `M${f(tip[0])} ${f(tip[1])}L${f(b1[0])} ${f(b1[1])}L${f(b2[0])} ${f(b2[1])}Z`;
  }
  /** 正多角形・星形の頂点（中心 cx,cy・半径 rr・回転 deg） */
  function regular(cx, cy, rr, n, deg) {
    const pts = [];
    for (let i = 0; i < n; i++) { const a = (deg - 90 + (i * 360) / n) * D2R; pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); }
    return pts;
  }
  const polyD = (pts, close) => pts.map((p, i) => (i ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1])).join('') + (close ? 'Z' : '');
  function pentagramD(cx, cy, rr, deg) {
    const v = regular(cx, cy, rr, 5, deg || 0);
    return polyD([v[0], v[2], v[4], v[1], v[3]], true);
  }

  /** 文字（造語の文字か、ふつうの字）を置く */
  function placeText(prims, text, x, y, size, rot, glyphs, script) {
    const items = script ? segment(text, glyphs) : Array.from(String(text || '')).map((ch) => ({ ch, missing: true }));
    const cells = items.filter((it) => !it.space);
    if (!cells.length) return;
    // 短い言葉は1つの枠に横に並べる（点の円の中・中心の文字）
    const w = size / Math.max(1, cells.length === 1 ? 1 : cells.length * 0.82);
    const step = w * 0.95;
    const start = -((cells.length - 1) * step) / 2;
    const ca = Math.cos(rot * D2R);
    const sa = Math.sin(rot * D2R);
    cells.forEach((it, i) => {
      const dx = start + i * step;
      const px = x + dx * ca;
      const py = y + dx * sa;
      if (it.glyph) prims.push({ k: 'glyph', x: px, y: py, size: w, rot, strokes: it.glyph.strokes });
      else prims.push({ k: 'text', x: px, y: py, size: w * 0.86, rot, s: it.ch });
    });
  }

  /** 魔法陣を図形の列にする。glyphs：造語の文字（読みで当てる） */
  function scene(c, glyphs) {
    const prims = [];
    const holes = []; // 線を通さない所（文字の帯・点の円）
    const layers = c.layers || [];
    const baseRot = c.rot || 0;
    // まず、穴を集める
    layers.forEach((l) => {
      if (l.t === 'band') holes.push({ cx: C, cy: C, r0: (l.r - l.h) * R, r1: l.r * R });
      if (l.t === 'nodes') for (let i = 0; i < l.n; i++) { const [x, y] = polar(l.r * R, angleOf(i, l.n, baseRot + l.rot)); holes.push({ cx: x, cy: y, r0: 0, r1: l.s * R }); }
      if (l.t === 'core' && l.shape !== 'none') holes.push({ cx: C, cy: C, r0: 0, r1: l.s * R * (l.shape === 'circle' ? 1 : 0.98) });
    });
    const line = (x1, y1, x2, y2, w, dash) => {
      cutSegment(x1, y1, x2, y2, holes).forEach(([a, b, cc, d]) => prims.push({ k: 'line', x1: a, y1: b, x2: cc, y2: d, w, dash }));
    };
    // 円の線も、点の円の中は通さない（円を細かい弧に分けて切る）
    const ring = (rr, w) => {
      const nodeHoles = holes.filter((hh) => hh.r0 === 0 && !(hh.cx === C && hh.cy === C));
      const crossing = nodeHoles.filter((hh) => Math.abs(Math.hypot(hh.cx - C, hh.cy - C) - rr) < hh.r1);
      if (!crossing.length) { prims.push({ k: 'circle', cx: C, cy: C, r: rr, w }); return; }
      // 穴にかかる角度の範囲を除いた弧を描く
      const gaps = crossing.map((hh) => {
        const dc = Math.hypot(hh.cx - C, hh.cy - C);
        const mid = Math.atan2(hh.cy - C, hh.cx - C) / D2R;
        // 2つの円の交点の角度（余弦定理）
        const cosA = clamp((rr * rr + dc * dc - hh.r1 * hh.r1) / (2 * rr * dc), -1, 1);
        const half = Math.acos(cosA) / D2R;
        return [mid - half, mid + half];
      }).map(([a, b]) => { const s = ((a % 360) + 360) % 360; return [s, s + (b - a)]; }).sort((p, q) => p[0] - q[0]);
      // 0〜360 を回って、すき間でない所を弧にする
      let at = gaps[0][1];
      const arcs = [];
      for (let i = 1; i <= gaps.length; i++) {
        const g = i < gaps.length ? gaps[i] : [gaps[0][0] + 360, gaps[0][1] + 360];
        if (g[0] > at) arcs.push([at, g[0]]);
        at = Math.max(at, g[1]);
      }
      arcs.forEach(([a0, a1]) => {
        const [x0, y0] = polar(rr, a0);
        const [x1, y1] = polar(rr, a1);
        const large = a1 - a0 > 180 ? 1 : 0;
        prims.push({ k: 'path', d: `M${f(x0)} ${f(y0)}A${f(rr)} ${f(rr)} 0 ${large} 1 ${f(x1)} ${f(y1)}`, w });
      });
    };

    layers.forEach((l) => {
      const rot = baseRot + (l.rot || 0);
      if (l.t === 'ring') ring(l.r * R, l.w);
      else if (l.t === 'band') {
        ring(l.r * R, l.w);
        ring((l.r - l.h) * R, l.w);
        bandText(prims, l, baseRot, glyphs);
      } else if (l.t === 'nodes') {
        for (let i = 0; i < l.n; i++) {
          const [x, y] = polar(l.r * R, angleOf(i, l.n, rot));
          prims.push({ k: 'circle', cx: x, cy: y, r: l.s * R, w: l.w });
          const lab = l.labels[i] || '';
          if (lab) placeText(prims, lab, x, y, l.s * R * 1.15, 0, glyphs, l.script);
        }
      } else if (l.t === 'star') {
        const n = l.n;
        const k = clamp(l.k, 1, Math.max(1, n - 1));
        const pts = [];
        for (let i = 0; i < n; i++) pts.push(polar(l.r * R, angleOf(i, n, rot)));
        const seenEdge = new Set();
        for (let i = 0; i < n; i++) {
          const j = (i + k) % n;
          const id = i < j ? i + '-' + j : j + '-' + i;
          if (seenEdge.has(id)) continue; // 真向かい（k = n/2）は1本に
          seenEdge.add(id);
          const [x1, y1] = pts[i];
          const [x2, y2] = pts[j];
          line(x1, y1, x2, y2, l.w, l.dash);
          if (l.arrow) {
            // 矢印は線の真ん中より少し先（穴で切れていない所）に
            const segs = cutSegment(x1, y1, x2, y2, holes);
            if (segs.length) {
              const longest = segs.reduce((a, b) => (Math.hypot(b[2] - b[0], b[3] - b[1]) > Math.hypot(a[2] - a[0], a[3] - a[1]) ? b : a));
              const mx = (longest[0] + longest[2]) / 2;
              const my = (longest[1] + longest[3]) / 2;
              prims.push({ k: 'path', d: arrowHead(mx, my, Math.atan2(y2 - y1, x2 - x1) / D2R, Math.max(14, l.w * 6)), w: 0, fill: true });
            }
          }
        }
      } else if (l.t === 'flow') {
        for (let i = 0; i < l.n; i++) {
          const a = angleOf(i, l.n, rot, true);
          const [x, y] = polar(l.r * R, a);
          prims.push({ k: 'path', d: arrowHead(x, y, a + (l.rev ? -90 : 90), 22), w: 0, fill: true });
        }
      } else if (l.t === 'spokes') {
        for (let i = 0; i < l.n; i++) {
          const a = angleOf(i, l.n, rot);
          const [x1, y1] = polar(l.r0 * R, a);
          const [x2, y2] = polar(l.r1 * R, a);
          line(x1, y1, x2, y2, l.w, false);
        }
      } else if (l.t === 'ticks') {
        for (let i = 0; i < l.n; i++) {
          const a = angleOf(i, l.n, rot);
          const [x1, y1] = polar((l.r - l.len / 2) * R, a);
          const [x2, y2] = polar((l.r + l.len / 2) * R, a);
          line(x1, y1, x2, y2, l.w, false);
        }
      } else if (l.t === 'marks') {
        for (let i = 0; i < l.n; i++) {
          const a = angleOf(i, l.n, rot, l.off);
          const [x, y] = polar(l.r * R, a);
          const s = l.s * R;
          const lab = l.labels[i] || '';
          if (l.shape === 'cross') {
            const ux = Math.cos(a * D2R);
            const uy = Math.sin(a * D2R);
            prims.push({ k: 'line', x1: x - ux * s, y1: y - uy * s, x2: x + ux * s, y2: y + uy * s, w: l.w });
            prims.push({ k: 'line', x1: x + uy * s, y1: y - ux * s, x2: x - uy * s, y2: y + ux * s, w: l.w });
          } else if (l.shape === 'dot') prims.push({ k: 'circle', cx: x, cy: y, r: s * 0.35, w: 0, fill: true });
          else if (l.shape === 'tri') prims.push({ k: 'path', d: polyD(regular(x, y, s, 3, a + 90), true), w: l.w });
          else if (l.shape === 'star') prims.push({ k: 'path', d: pentagramD(x, y, s, a + 90), w: l.w });
          if (lab) {
            const off = l.shape === 'none' ? 0 : s * 1.9;
            const [lx, ly] = polar(l.r * R + off, a);
            placeText(prims, lab, lx, ly, s * 1.5, a + 90, glyphs, l.script);
          }
        }
      } else if (l.t === 'core') {
        const s = l.s * R;
        if (l.shape === 'circle') prims.push({ k: 'circle', cx: C, cy: C, r: s, w: l.w });
        else if (l.shape === 'square') prims.push({ k: 'path', d: polyD(regular(C, C, s, 4, rot + 45), true), w: l.w });
        else if (l.shape === 'tri') prims.push({ k: 'path', d: polyD(regular(C, C, s, 3, rot), true), w: l.w });
        else if (l.shape === 'hex') prims.push({ k: 'path', d: polyD(regular(C, C, s, 6, rot), true), w: l.w });
        else if (l.shape === 'star') prims.push({ k: 'path', d: pentagramD(C, C, s, rot), w: l.w });
        if (l.text) placeText(prims, l.text, C, C, s * (l.shape === 'tri' ? 0.75 : l.shape === 'none' ? 1.6 : 1.05), 0, glyphs, l.script);
      } else if (l.t === 'corners') {
        const s = l.s * SIZE * 0.6;
        const m = s + 14;
        [[m, m], [SIZE - m, m], [m, SIZE - m], [SIZE - m, SIZE - m]].forEach(([x, y]) => {
          prims.push({ k: 'circle', cx: x, cy: y, r: s, w: l.w });
          prims.push({ k: 'path', d: pentagramD(x, y, s * 0.92, 0), w: l.w });
        });
      }
    });
    return prims;
  }

  /** 帯の中に文字を並べる（文字の上を外に向け、真上から時計回り） */
  function bandText(prims, l, baseRot, glyphs) {
    const items = (l.script ? segment(l.text, glyphs) : Array.from(String(l.text || '')).map((ch) => (/^[\s\u3000]$/.test(ch) ? { space: true, ch } : { ch, missing: true })));
    let cells = items.filter((it, i) => !(it.space && (i === 0 || items[i - 1].space))); // 空白は1つに
    while (cells.length && cells[cells.length - 1].space) cells.pop();
    if (!cells.length) return;
    const rMid = (l.r - l.h / 2) * R;
    const size0 = l.h * R * 0.74;
    const adv = size0 * 0.96;
    const circ = 2 * Math.PI * rMid;
    let list = cells;
    if (l.rep) {
      // 区切りの点を入れて、一周に入るだけくり返す
      const unit = cells.concat([{ sep: true }]);
      const times = Math.max(1, Math.floor(Math.floor(circ / adv) / unit.length));
      list = [];
      for (let t = 0; t < times; t++) list = list.concat(unit);
    }
    // 1回分も一周に入らないときは、入るように小さく詰める
    const size = list.length * adv > circ ? circ / (list.length * 0.96) : size0;
    const step = 360 / list.length;
    list.forEach((it, i) => {
      const a = -90 + baseRot + i * step;
      const [x, y] = polar(rMid, a);
      if (it.sep) prims.push({ k: 'circle', cx: x, cy: y, r: Math.max(2.5, size * 0.09), w: 0, fill: true });
      else if (it.space) { /* 空白 */ } else if (it.glyph) prims.push({ k: 'glyph', x, y, size: size * 0.95, rot: a + 90, strokes: it.glyph.strokes });
      else prims.push({ k: 'text', x, y, size: size * 0.8, rot: a + 90, s: it.ch });
    });
  }

  /** 帯の文字の詰まりぐあい（1回分が一周に入るか） */
  function bandFit(l, glyphs) {
    const items = (l.script ? segment(l.text, glyphs) : Array.from(String(l.text || '')).map((ch) => ({ ch }))).filter((x) => !x.space);
    const rMid = (l.r - l.h / 2) * R;
    const adv = l.h * R * 0.74 * 0.96;
    const cap = Math.floor((2 * Math.PI * rMid) / adv);
    return { count: items.length + (l.rep ? 1 : 0), capacity: cap };
  }

  // ───── SVG の文字列にする ─────
  const PALETTE = { paper: { bg: '#fffdf8', ink: '#2a2521' }, night: { bg: '#0f1424', ink: '#8fd3ff' }, none: { bg: '', ink: '#2a2521' } };
  function colorsOf(c) {
    const pal = PALETTE[c.bg] || PALETTE.paper;
    return { bg: pal.bg, ink: c.color || pal.ink };
  }
  function glyphG(g, ink) {
    // 1000×1000 の文字を、中心 (x,y)・大きさ size の枠に置く
    const s = g.size / SIZE;
    const t = `translate(${f(g.x)} ${f(g.y)}) rotate(${f(g.rot || 0)}) scale(${s.toFixed(4)}) translate(-500 -500)`;
    return `<g transform="${t}">` + g.strokes.map((st) => strokeCopies(st).map((d) => `<path d="${strokeD(d)}" stroke-width="${f(st.w)}"/>`).join('')).join('') + '</g>';
  }
  function primsSvg(prims, ink) {
    return prims.map((p) => {
      if (p.k === 'circle') return p.fill ? `<circle cx="${f(p.cx)}" cy="${f(p.cy)}" r="${f(p.r)}" fill="${ink}" stroke="none"/>` : `<circle cx="${f(p.cx)}" cy="${f(p.cy)}" r="${f(p.r)}" stroke-width="${f(p.w)}"/>`;
      if (p.k === 'line') return `<line x1="${f(p.x1)}" y1="${f(p.y1)}" x2="${f(p.x2)}" y2="${f(p.y2)}" stroke-width="${f(p.w)}"${p.dash ? ` stroke-dasharray="${f(p.w * 3)} ${f(p.w * 3)}"` : ''}/>`;
      if (p.k === 'path') return p.fill ? `<path d="${p.d}" fill="${ink}" stroke="none"/>` : `<path d="${p.d}" stroke-width="${f(p.w)}"/>`;
      if (p.k === 'text') return `<text x="0" y="0" transform="translate(${f(p.x)} ${f(p.y)}) rotate(${f(p.rot || 0)})" font-size="${f(p.size)}" fill="${ink}" stroke="none" text-anchor="middle" dominant-baseline="central">${esc(p.s)}</text>`;
      if (p.k === 'glyph') return glyphG(p, ink);
      return '';
    }).join('');
  }
  const FONT = 'font-family="\'Noto Serif JP\',\'Hiragino Mincho ProN\',\'Yu Mincho\',serif"';
  /** 魔法陣の SVG（書き出し・テスト用）。opts.size：書き出す大きさ、opts.transparent：背景なし */
  function circleSvg(c, glyphs, opts) {
    opts = opts || {};
    const { bg, ink } = colorsOf(c);
    const px = opts.size || SIZE;
    const back = bg && !opts.transparent ? `<rect width="${SIZE}" height="${SIZE}" fill="${bg}"/>` : '';
    const inkLayer = (c.ink || []).map((st) => strokeCopies(st).map((d) => `<path d="${strokeD(d)}" stroke-width="${f(st.w)}"/>`).join('')).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${px}" height="${px}">${back}` +
      `<g fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round" ${FONT}>${primsSvg(scene(c, glyphs), ink)}${inkLayer}</g></svg>`;
  }
  /** 1文字の SVG */
  function glyphSvg(g, opts) {
    opts = opts || {};
    const px = opts.size || 200;
    const ink = opts.ink || '#2a2521';
    const back = opts.bg ? `<rect width="${SIZE}" height="${SIZE}" fill="${opts.bg}"/>` : '';
    const body = (g.strokes || []).map((st) => strokeCopies(st).map((d) => `<path d="${strokeD(d)}" stroke-width="${f(st.w)}"/>`).join('')).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}" width="${px}" height="${px}">${back}<g fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
  }
  /** 言葉を造語の文字で書いた SVG（横書き・縦書き）。文字のない字はうすく、ふつうの字で */
  function wordLayout(text, glyphs, opts) {
    opts = opts || {};
    const vertical = !!opts.vertical;
    const cell = opts.cell || 120;
    const gap = cell * 0.08;
    const items = segment(text, glyphs);
    // opts.max … 1行（縦書きでは1列）に入れる文字の数。こえたら折り返す（縦書きは、右の列から左へ）
    const lim = opts.max > 0 ? Math.max(1, Math.floor(opts.max)) * (cell + gap) - gap : Infinity;
    const pitch = cell * 1.3;
    const spots = [];
    let at = 0;
    let row = 0;
    let len = cell;
    items.forEach((it) => {
      const adv = it.space ? cell * 0.5 : cell + gap;
      if (at > 0 && at + (it.space ? adv : cell) > lim + 0.01) { row++; at = 0; if (it.space) return; }
      if (!it.space) { spots.push({ it, at, row }); len = Math.max(len, at + cell); }
      at += adv;
    });
    const prims = spots.map(({ it, at: a, row: r }) => {
      const cx = vertical ? (row - r) * pitch + cell / 2 : a + cell / 2;
      const cy = vertical ? a + cell / 2 : r * pitch + cell / 2;
      return it.glyph ? { k: 'glyph', x: cx, y: cy, size: cell, rot: 0, strokes: it.glyph.strokes } : { k: 'text', x: cx, y: cy, size: cell * 0.62, rot: 0, s: it.ch, missing: true };
    });
    const wide = row * pitch + cell;
    return { prims, width: vertical ? wide : len, height: vertical ? len : wide, rows: row + 1, missing: items.filter((x) => x.missing).length };
  }
  function wordSvg(text, glyphs, opts) {
    opts = opts || {};
    const ink = opts.ink || '#2a2521';
    const L = wordLayout(text, glyphs, opts);
    const pad = (opts.cell || 120) * 0.25;
    const W = L.width + pad * 2;
    const H = L.height + pad * 2;
    const back = opts.bg ? `<rect x="${-pad}" y="${-pad}" width="${f(W)}" height="${f(H)}" fill="${opts.bg}"/>` : '';
    const body = L.prims.map((p) => (p.k === 'text' ? primsSvg([p], opts.missingInk || '#a39a8e') : primsSvg([p], ink))).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(-pad)} ${f(-pad)} ${f(W)} ${f(H)}" width="${f(W * (opts.scale || 1))}" height="${f(H * (opts.scale || 1))}">${back}` +
      `<g fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round" ${FONT}>${body}</g></svg>`;
  }

  /** 文字表（すべての文字と読み・意味の一覧）の SVG */
  function chartSvg(glyphs, opts) {
    opts = opts || {};
    const list = (glyphs || []).filter((g) => g.strokes && g.strokes.length);
    const cols = Math.max(1, Math.min(opts.cols || 6, list.length || 1));
    const cw = 170;
    const chh = 214;
    const pad = 30;
    const top = opts.title ? 84 : 24;
    const rows = Math.max(1, Math.ceil(list.length / cols));
    const W = pad * 2 + cols * cw;
    const H = top + rows * chh + pad;
    const ink = opts.ink || '#2a2521';
    let body = opts.title ? `<text x="${pad + 8}" y="${pad + 26}" font-size="28" font-weight="700" fill="${ink}" stroke="none">${esc(opts.title)}</text>` : '';
    list.forEach((g, i) => {
      const x = pad + (i % cols) * cw;
      const y = top + Math.floor(i / cols) * chh;
      const box = cw - 16;
      body += `<rect x="${x + 8}" y="${y}" width="${box}" height="${box}" rx="12" fill="none" stroke="#d8d0c2" stroke-width="1.5"/>`;
      body += glyphG({ x: x + cw / 2, y: y + box / 2, size: box * 0.86, rot: 0, strokes: g.strokes }, ink);
      body += `<text x="${x + cw / 2}" y="${y + box + 30}" font-size="24" text-anchor="middle" fill="${ink}" stroke="none">${esc(g.ch || '')}</text>`;
      if (g.name) body += `<text x="${x + cw / 2}" y="${y + box + 52}" font-size="15" text-anchor="middle" fill="#887f74" stroke="none">${esc(Array.from(g.name).slice(0, 10).join(''))}</text>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fffdf8"/>` +
      `<g fill="none" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round" ${FONT}>${body}</g></svg>`;
  }

  // ───── 設定と照らし合わせる ─────
  /** 魔法陣が、理論・設定・造語の文字と合っているか。[{ level: 'warn'|'info', msg }] */
  function check(c, glyphs, p) {
    const out = [];
    const th = c.theory || normTheory({});
    const els = th.elements;
    const n = els.length;
    const layers = c.layers || [];
    const nodes = layers.filter((l) => l.t === 'nodes');
    // 属性の数と、点の円の数
    if (n >= 2 && nodes.length && !nodes.some((l) => l.n === n)) out.push({ level: 'warn', msg: `点の円の数（${nodes.map((l) => l.n).join('・')}）が、理論の属性の数（${n}）と合いません。` });
    // 関係が描けるか
    if (th.oppose && n % 2 === 1) out.push({ level: 'warn', msg: `属性が${n}つ（奇数）なので、真向かいの相手がいません。「対立」は、属性が偶数のときに描けます。` });
    if (th.curb && n > 0 && n < 5) out.push({ level: 'warn', msg: n === 4 ? '属性が4つだと、ひとつ飛ばしの「抑える」相手は真向かいになり、「対立」と同じ形になります。' : `属性が${n}つだと、ひとつ飛ばしの「抑える」は形になりません（5つ以上で星形になります）。` });
    layers.filter((l) => l.t === 'star' && l.k > 1).forEach((l) => {
      const k = Math.min(l.k, l.n - l.k);
      const g = gcd(l.n, k);
      if (k * 2 === l.n) return;
      if (g > 1) out.push({ level: 'info', msg: `星形 {${l.n}/${l.k}} は一筆では描けず、${l.n / g}角の形が${g}つ重なった形です（例：{6/2} は三角形2つの六芒星）。` });
    });
    // 設定の文に書かれた数（「七属性」など）
    settingCounts(p, c).forEach((x) => {
      if (n >= 2 && x.n !== n) out.push({ level: 'warn', msg: `${x.where}に「${x.word}」とありますが、この陣の属性は${n}つです。` });
    });
    // 設定の属性（用語）が増えた・減った
    if (th.source === 'terms' && p) {
      const src = elementSources(p).find((s) => s.from === 'terms');
      const now = src ? src.names : [];
      const added = now.filter((x) => !els.includes(x));
      const gone = els.filter((x) => !now.includes(x));
      if (added.length) out.push({ level: 'warn', msg: `設定資料（用語）に、陣にない属性があります：${added.join('・')}` });
      if (gone.length) out.push({ level: 'warn', msg: `陣の属性のうち、設定資料（用語）にないもの：${gone.join('・')}` });
    }
    // 造語の文字で書けない字・帯に入りきらない文
    const hasGlyphs = (glyphs || []).some((g) => g.ch && g.strokes && g.strokes.length);
    const missing = new Set();
    layers.forEach((l) => {
      const texts = l.t === 'band' || l.t === 'core' ? [l.text] : l.t === 'nodes' || l.t === 'marks' ? l.labels : [];
      if (l.script && hasGlyphs) texts.forEach((t) => missingChars(t, glyphs).forEach((ch) => missing.add(ch)));
      if (l.t === 'band' && l.text && !l.rep) {
        const fit = bandFit(l, glyphs);
        if (fit.count > fit.capacity) out.push({ level: 'warn', msg: `帯の文字（${fit.count}字）が一周（${fit.capacity}字ほど）に入りきらないので、小さく詰めています。帯を太くするか、帯を足して分けると読みやすくなります。` });
      }
    });
    if (missing.size) out.push({ level: 'info', msg: `造語の文字がまだない字は、ふつうの字で描いています：${Array.from(missing).slice(0, 20).join('・')}${missing.size > 20 ? ' ほか' : ''}` });
    if (!hasGlyphs && layers.some((l) => l.script && ((l.t === 'band' && l.text) || ((l.t === 'nodes' || l.t === 'marks') && l.labels.some(Boolean))))) out.push({ level: 'info', msg: '「文字」で造語の文字を描いて読みを付けると、帯や点の円の文字がその文字で描かれます。' });
    return out;
  }

  NS.Sigil = {
    SIZE, R, LIMITS, LAYER_TYPES, PRESETS, THEORY_DEFAULT, PALETTE,
    simplify, strokeD, strokeCopies, hitStroke, normStroke, normGlyphs, normCircles, normLayer, normTheory,
    key, segment, missingChars, readElementText, elementSources, settingCounts, parseCount,
    fromTheory, newCircle, presetTheory, cutSegment, scene, bandFit, colorsOf, circleSvg, glyphSvg, wordLayout, wordSvg, chartSvg, check, esc, gcd,
  };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
