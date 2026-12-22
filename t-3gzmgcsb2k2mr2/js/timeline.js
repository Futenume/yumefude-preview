if (!window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 年表を「段」（世界・時代・場所ごと）に分けて並べる計算（画面には依存しないので Node でも動く。画面は js/views/lore.js の「年表」）
 *
 * 作品のデータ（どれも、無ければこれまでどおり 1 本の年表）
 *   p.timeline     … 出来事。順番は、これまでと同じく並んでいる順
 *   p.timelineRows … 段 [{ id, name, tone, mark, pace }]。上から順。空なら、段に分けていない
 *                     tone … 段の色（TONES の名前。無ければ、上から順に決める）、mark … 段の印（MARKS の名前。'' … 付けない、無ければ、段の名前から決める）
 *                     pace … 時間の進み方が違う段だけにある（下の「目盛り」）
 *   出来事の row   … 段の id。無い・知らない id のときは、いちばん上の段として見せる（出来事を隠さない）
 *   出来事の sync  … 「同じ時期」の印。同じ印の出来事は、暦が違っても、段をまたいでそろえる
 *
 * 目盛り（どの段も、同じ1本の時間の軸）
 *   ・何も決めていなければ、どの段も同じ速さで時間が進む。だから「同じ時期」が1組あれば、暦の違う段の年どうしも比べられる
 *     （「2026年4月＝王国暦312年 春」なら、王国暦297年は 2011年ごろ）
 *   ・段の pace … 時間の進み方が違う段 { base: 1, baseUnit: 'd', own: 1, ownUnit: 'y' }（ふつうの段の1日のあいだに、この段では1年たつ）
 *   ・「同じ時期」が2組以上あれば、その間は、両方に合うように進ませる（行くたびに速さが違う物語にも合う）
 *
 * 並べ方。上のものほど強い（下のものは、上と食い違うときには使わない）
 *   1. 同じ段の中の順番（書いた人が決めた順）
 *   2. 「同じ時期」と決めた出来事
 *   3. 時期の書き方が同じ出来事（「王国暦312年 春」どうし）
 *   4. 目盛りの上の前後（同じ年・同じ月にあたれば、そろえる）
 *   5. 年表に並んでいる順
 * 横の場所 x は、札1枚の幅を 1 とする。時期が違えば、必ず別の列にする。
 * だから、縦に同じ列なら同じ時期、違う列なら違う時期になる
 */
(function (NS) {
  'use strict';

  const CARD = 1; // 札の幅
  const NEAR = 100; // 暦の名前が書いていない年は、これくらい近ければ同じ暦とみなす（「2026年」と「312年」を比べない）

  const rowsOf = (p) => (p && Array.isArray(p.timelineRows) ? p.timelineRows : []);
  const rowIndex = (rows, t) => Math.max(0, rows.findIndex((r) => r.id === t.row));
  const rowName = (rows, i) => String((rows[i] && rows[i].name) || '').trim() || `段${i + 1}`;

  // ───── 時間の進み方 ─────
  // [名前, 呼び名, 1年を1としたときの長さ]
  const UNITS = [['mi', '分', 1 / 525600], ['h', '時間', 1 / 8760], ['d', '日', 1 / 365], ['w', '週間', 7 / 365], ['m', 'か月', 1 / 12], ['y', '年', 1]];
  const unitOf = (id) => UNITS.find((u) => u[0] === id);
  const count = (v) => (typeof v === 'number' && v > 0 && v <= 1000000 ? v : 0);
  /** 段の進み方の決まり。無い・こわれているときは null（ほかの段と同じ） */
  const paceOf = (r) => { const q = r && r.pace; return q && count(q.base) && count(q.own) && unitOf(q.baseUnit) && unitOf(q.ownUnit) ? q : null; };
  /** この段の1年が、ふつうの段の何年にあたるか（1 … 同じ速さ） */
  const speedOf = (r) => { const q = paceOf(r); return q ? (q.base * unitOf(q.baseUnit)[2]) / (q.own * unitOf(q.ownUnit)[2]) : 1; };
  const amount = (n, unit) => `${n}${unitOf(unit)[1]}`;
  /** もとになる段（速さを変えていない、いちばん上の段）。無ければ -1 */
  const baseRow = (rows) => rows.findIndex((r) => !paceOf(r));
  /** もとの段の1年が、この段の k 年にあたるとき、それを切りのよい数と単位で（365 → 1日＝1年、100 → 1年＝100年）。ほとんど同じ速さなら null */
  function nicePace(k) {
    if (!(k > 0) || Math.abs(Math.log(k)) < 0.02) return null;
    const cost = { y: 0, d: 0.3, h: 0.5, m: 0.6, w: 1.5, mi: 1.5 }; // なじみのある単位ほど小さく
    let best = null;
    UNITS.forEach(([bu, , bl]) => UNITS.forEach(([ou, , ol]) => {
      const n = (k * bl) / ol; const up = n >= 1; const v = up ? n : 1 / n; const m = Math.round(v);
      const off = Math.abs(Math.log(m / v));
      const score = (off < 0.002 ? 0 : off < 0.03 ? 2 : 9) + 1.5 * Math.log10(m) + cost[bu] + cost[ou];
      if (m <= 1000000 && (!best || score < best.score - 1e-9)) best = { score, pace: { base: up ? 1 : m, baseUnit: bu, own: up ? m : 1, ownUnit: ou } };
    }));
    return best && best.pace;
  }
  /** もとになる段がなくなったとき（もとの段を消したあとなど）：いちばん上の段をもとにして、進み方を書き直した段を返す */
  function rebase(rows) {
    if (!rows.length || baseRow(rows) >= 0) return rows;
    return rows.map((r, k) => { const o = Object.assign({}, r); const q = k ? nicePace(speedOf(rows[0]) / speedOf(r)) : null; if (q) o.pace = q; else delete o.pace; return o; });
  }
  /** 長さ（年）を、ひと目で分かる言葉に：「16年」「1年3か月」「15日」「3時間」 */
  function spanText(years) {
    const y = Math.abs(years);
    if (y >= 1000) { const k = 10 ** (Math.floor(Math.log10(y)) - 1); return `${Math.round(y / k) * k}年`; }
    const mo = Math.round(y * 12);
    if (mo >= 24) return `${Math.round(y)}年`;
    if (mo >= 12) return `1年${mo > 12 ? `${mo - 12}か月` : ''}`;
    if (y * 12 >= 1.75) return `${mo}か月`;
    const d = y * 365;
    if (d >= 0.99) return `${Math.round(d)}日`;
    if (d * 24 >= 0.99) return `${Math.round(d * 24)}時間`;
    return `${Math.max(1, Math.round(d * 1440))}分`;
  }

  // ───── 段の色と印（見た目だけ。並べ方には使わない） ─────
  // 色の値は css/app.css の --tone-…。長く見ても疲れにくいように、くすませた色だけ（鮮やかな赤と青を隣り合わせにしない）。上から順に付けたとき、となりどうしの段が、色覚の違う人にも見分けやすい順にしてある（tests/timeline.test.js で確かめている）
  const TONES = [['ai', '藍鼠'], ['matsu', '抹茶'], ['fuji', '藤鼠'], ['kaki', '胡桃'], ['asagi', '青磁'], ['beni', '小豆'], ['yamabuki', 'からし'], ['sumi', '墨']];
  // [絵の名前, 呼び名, 段の名前にこの言葉があれば、はじめから付ける]。上にあるものほど先に見る
  const MARKS = [
    ['flame', '炎', /魔界|魔族|魔王|地獄|冥界|暗黒/], ['sun', '太陽', /天界|神界|天国|天上|神々|神話/], ['rocket', 'ロケット', /未来|宇宙|近未来/],
    ['building', '街', /現代|現実|現世|地球|日本|東京|都会|学園|学校|会社/], ['hourglass', '砂時計', /過去|昔|古代|前世|回想|太古/],
    ['castle', '城', /異世界|王国|帝国|王都|王宮|中世|別世界/], ['sword', '剣', /敵|勇者|騎士|戦|冒険/], ['moon', '月', /夢|夜|月|裏/], ['users', '人', /主人公|ヒロイン|人間|味方|家族|仲間/],
    ['clock', '時計', /現在|今/], ['mountain', '山', /山/], ['tree', '森', /森|妖精|エルフ/], ['wave', '海', /海|水中|人魚/], ['book', '本', /本|物語|作中/], ['star', '星', /星/],
  ];
  const TONE_KEYS = TONES.map((t) => t[0]);
  /** 段ごとの色の名前。選んでいない段には、まだ使っていない色を上から順に付ける */
  function tones(rows) {
    const free = TONE_KEYS.filter((k) => !rows.some((r) => r.tone === k));
    let n = 0;
    return rows.map((r) => (TONE_KEYS.includes(r.tone) ? r.tone : (free.length ? free : TONE_KEYS)[n++ % (free.length || TONE_KEYS.length)]));
  }
  /** 段の印（絵の名前）。付けないときは '' */
  function markOf(r) {
    if (r.mark === '' || MARKS.some((m) => m[0] === r.mark)) return r.mark;
    const hit = MARKS.find((m) => m[2].test(String(r.name || '')));
    return hit ? hit[0] : '';
  }

  // ───── 段の表の大きさ（拡大・縮小） ─────
  // 変えるのは、列の幅。小さくしても、出来事は1つも減らさない（同じ時期・同じ順番のまま、札の中身だけを減らす）。
  // min … いちばん細い列（px。題は縦書き）、slim … これより細ければ縦書き、mid … これより細ければ、メモと場所は書かない、big … ふつうの何倍を超えたら字も大きくするか
  const COL = { min: 40, slim: 84, mid: 112, big: 1.3, max: 2.2, step: 1.25 };
  /** 列の幅（px）。base … ふつうの幅、z … 何倍か */
  const colWidth = (base, z) => Math.min(base * COL.max, Math.max(COL.min, base * (z > 0 ? z : 1)));
  /** その幅のときの、札の書き方 */
  const colSize = (base, u) => (u < COL.slim ? 'slim' : u < COL.mid ? 'mid' : u > base * COL.big ? 'big' : 'usual');
  // 間の短い所（「3日後」「7日後」など）は、年の離れた所より、列を狭くする。長さにそのまま比例させると、短い間の札が読めなくなるので、
  // 狭くするのは min 倍まで。from（3日）から to（1年）までは、長さのけたに合わせて、少しずつ1倍に近づける
  const CLOSE = { min: 0.76, from: 3 / 365, to: 1 };
  /** 次の列までの間（年。分からなければ null）から、列の幅の割合 */
  const closeness = (y) => (y == null || !(y < CLOSE.to) ? 1 : CLOSE.min + ((1 - CLOSE.min) * Math.log(Math.max(y, CLOSE.from) / CLOSE.from)) / Math.log(CLOSE.to / CLOSE.from));
  /** 列ごとの幅（px）。u … ふつうの列の幅、gaps … 次の列までの間（arrange の gaps）。字を横に書ける幅（slim）は残し、縦書きになるほど小さいときは、全部同じ幅 */
  const colWidths = (u, gaps) => gaps.map((y) => Math.round(Math.max(Math.min(u, COL.slim), u * closeness(y)) * 100) / 100);
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  /** 列が、全部 room（px）に入る大きさ（何倍か）。ふつうより大きくはしない。多すぎて入らないときは、いちばん小さく */
  function fitZoom(base, gaps, room) {
    const fits = (u) => sum(colWidths(u, gaps)) <= room;
    if (fits(base)) return 1;
    let lo = colWidth(base, Math.min(1, Math.floor(room / Math.max(1, gaps.length)) / base)); // 全部同じ幅なら入る大きさ
    if (lo < COL.slim) return lo / base;
    for (let hi = base, k = 0; k < 12; k++) { const u = (lo + hi) / 2; if (fits(u)) lo = u; else hi = u; }
    return lo / base;
  }
  /** 字の幅の見当（1 … 字の大きさ）。「16年後」→ 3.2 くらい */
  const textEms = (s) => Array.from(String(s)).reduce((n, c) => n + (/[ -~]/.test(c) ? 0.6 : 1), 0);

  // ほかの出来事からの前後や、はっきりしない時期（「三日後」「翌年」「不明」など）。字が同じでも、同じ時期とは限らない
  const VAGUE = /後|前|翌|次の|その|あと|のち|やがて|しばらく|いつ|不明|未定|同じ|同日|当日|現在|今|昔|頃|ころ|ごろ|[?？]/;
  const VAGUE_ERA = /^(その|それ|これ|あれ|ここ|同|翌|約|およそ|ほぼ|今|いま|現在|昔)/;
  /** 時期を読む。key … 同じなら同じ時期（分からなければ ''）、w … 年の前後を比べられるとき（比べられなければ null） */
  function readTime(when, months) {
    const s = String(when || '').replace(/[\s　]+/g, '');
    const w = NS.WorldRules.parseWhen(when, months);
    if (!w) return { w: null, key: s && !VAGUE.test(s) ? '~' + s : '' };
    const rel = /[年月日](後|前)/.exec(s); // 「転生から3年後」は数えられる。「3年後」「10年前」は、いつからか分からない
    if (VAGUE_ERA.test(w.era) || (rel && !w.era)) return { w: null, key: '' };
    return { w: rel && rel[1] === '前' ? Object.assign({}, w, { y: -w.y }) : w, key: `${w.era}|${w.y}|${w.m}|${w.d}|${rel ? rel[1] : ''}` };
  }

  // 前の出来事から、どれだけあとか（年）。「その三日後」「翌日」のように、日付のない時期から読めるときだけ。分からなければ null
  const LATER = /(数|半|[0-9０-９〇零一二三四五六七八九十百千]+)(分|時間|日|週間?|[かヶカヵケ箇]?月)(?:ほど|くらい|ぐらい)?(?:後|のち|あと)/;
  const LATER_DAYS = { 分: 1 / 1440, 時間: 1 / 24, 日: 1, 週: 7, 週間: 7 };
  function laterBy(when) {
    const s = String(when || '').replace(/[\s　]+/g, '');
    const m = LATER.exec(s);
    if (m) { const n = m[1] === '数' ? 5 : m[1] === '半' ? 0.5 : NS.WorldRules.parseNum(m[1]); return n > 0 ? (n * (LATER_DAYS[m[2]] || 365 / 12)) / 365 : null; }
    return /翌日|翌朝|次の日|あくる日|同じ日|同日|その(日|夜|晩|夕方)/.test(s) ? 1 / 365 : /翌週|次の週/.test(s) ? 7 / 365 : /翌月|次の月/.test(s) ? 1 / 12 : null;
  }

  // ───── 目盛り ─────
  const DAYS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
  const daysBefore = (m, n) => (n === 12 ? DAYS[m] : (365 * m) / n); // 年の初めから、m か月たつまでの日数（n … 1年の月の数）
  /** 時期を、年の数に（「312年4月」→ 312.25 くらい） */
  const yearsOf = (w, n) => w.y + (w.m ? daysBefore(w.m - 1, n) + (w.d ? w.d - 1 : 0) : 0) / 365;
  /** 書いてある細かさ（年だけなら1年、月までなら1か月、日までなら1日） */
  const grainOf = (w, n) => (w.d ? 1 / 365 : w.m ? 1 / n : 1);
  const isCount = (era) => /(から|より)$/.test(era); // 「転生から3年後」のような数え方
  /** 年の数を、年と月に */
  function split(u, n) {
    const y = Math.floor(u + 1e-6); const day = (u - y) * 365 + 0.001;
    let m = 1; while (m < n && daysBefore(m, n) <= day) m++;
    return { y, m };
  }
  /** 年の数を、その暦の書き方に。month … 月まで書く */
  function dateText(c, u, months, month) {
    const { y, m } = split(u, c.n);
    if (isCount(c.era)) return `${c.era}${Math.abs(y)}年${y < 0 ? '前' : '後'}`;
    const year = y > 0 ? `${c.era}${y}年` : `紀元前${1 - y}年`;
    return month ? year + (c.era && months[m - 1] ? ` ${months[m - 1]}` : `${m}月`) : year;
  }

  /**
   * 暦を集めて、1本の目盛りにのせる。g … もう「同じ時期」だと分かっている出来事のまとまり（relations）
   * 戻り値：{ on: 出来事ごとの { c: 暦, t: 目盛りの上の場所（ふつうの段の年の数）, w: 書いてある細かさ } か null, cals }
   */
  function scale(row, time, all, rows, months, g) {
    const speed = Array.from({ length: Math.max(1, rows.length) }, (_, r) => speedOf(rows[r]));
    const long = Math.max(12, (months || []).length);
    // 名前のない年（「2026年」「312年」）の、段ごとの範囲
    const span = new Map();
    all.forEach((i) => { const w = time[i].w; if (!w || w.era) return; const s = span.get(row[i]); if (!s) span.set(row[i], [w.y, w.y]); else { s[0] = Math.min(s[0], w.y); s[1] = Math.max(s[1], w.y); } });
    // 同じ名前・同じ進み方なら、段が違っても同じ暦。名前のない年は、近い年どうしの段だけ、同じ暦とみなす
    const cals = [];
    const calOf = (r, w) => {
      const s = w.era ? null : span.get(r);
      let c = cals.find((x) => x.era === w.era && x.speed === speed[r] && (w.era || x.rows.has(r) || (s[0] - x.hi <= NEAR && x.lo - s[1] <= NEAR)));
      if (!c) cals.push(c = { era: w.era, speed: speed[r], rows: new Set(), lo: Infinity, hi: -Infinity, n: w.era ? long : 12, knots: [], group: -1 });
      c.rows.add(r);
      if (s) { c.lo = Math.min(c.lo, s[0]); c.hi = Math.max(c.hi, s[1]); if (w.m > 12) c.n = long; }
      return c;
    };
    const cal = time.map(() => null);
    all.forEach((i) => { if (time[i].w) cal[i] = calOf(row[i], time[i].w); });
    /** その暦の年の数 u → 目盛りの上の場所。結び目（同じ時期）の間は、両方に合うように。外は、段の進み方で */
    const toScale = (c, u) => {
      const k = c.knots;
      if (!k.length) return u * c.speed;
      if (u <= k[0][0]) return k[0][1] + (u - k[0][0]) * c.speed;
      const e = k[k.length - 1];
      if (u >= e[0]) return e[1] + (u - e[0]) * c.speed;
      let i = 1; while (k[i][0] < u) i++;
      return k[i - 1][1] + ((u - k[i - 1][0]) / (k[i][0] - k[i - 1][0])) * (k[i][1] - k[i - 1][1]);
    };
    const fromScale = (c, t) => {
      const k = c.knots;
      if (!k.length) return t / c.speed;
      if (t <= k[0][1]) return k[0][0] + (t - k[0][1]) / c.speed;
      const e = k[k.length - 1];
      if (t >= e[1]) return e[0] + (t - e[1]) / c.speed;
      let i = 1; while (k[i][1] < t) i++;
      return k[i - 1][0] + ((t - k[i - 1][1]) / (k[i][1] - k[i - 1][1])) * (k[i][0] - k[i - 1][0]);
    };
    // 「同じ時期」を結び目にして、暦から暦へつないでいく
    const knots = new Map();
    all.forEach((i) => { if (!cal[i]) return; const c = g.find(i); if (!knots.has(c)) knots.set(c, []); knots.get(c).push(i); });
    const ties = [...knots.values()].filter((ids) => ids.some((i) => cal[i] !== cal[ids[0]]));
    const bare = (w) => ({ y: w.y, m: 0, d: 0 });
    const join = (c, group) => {
      const pts = [];
      ties.forEach((ids) => {
        const i = ids.find((x) => cal[x] === c); const j = ids.find((x) => cal[x].group === group);
        if (i == null || j == null) return;
        const [a, b] = [time[i].w, time[j].w];
        // 片方が年だけなら、年どうしを合わせる（「2026年＝312年 秋」なら、2027年＝313年）
        const rough = c.speed === cal[j].speed && !(a.m && b.m);
        pts.push([yearsOf(rough ? bare(a) : a, c.n), toScale(cal[j], yearsOf(rough ? bare(b) : b, cal[j].n))]);
      });
      if (!pts.length) return false;
      pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      c.knots = pts.filter((p, k) => { const last = pts.slice(0, k).reduce((m, q) => (q.kept ? q : m), null); return (p.kept = !last || (p[0] > last[0] + 1e-9 && p[1] > last[1] + 1e-9)); });
      c.group = group;
      return true;
    };
    // もとにする暦：速さを変えていない、いちばん上の段のもの
    const roots = cals.slice().sort((a, b) => (a.speed !== 1) - (b.speed !== 1));
    let groups = 0;
    roots.forEach((c) => {
      if (c.group >= 0) return;
      c.group = groups++;
      for (let again = true; again;) { again = false; roots.forEach((o) => { if (o.group < 0 && join(o, c.group)) again = true; }); }
    });
    const on = time.map((o, i) => (cal[i] ? { c: cal[i], t: toScale(cal[i], yearsOf(o.w, cal[i].n)), w: grainOf(o.w, cal[i].n) * cal[i].speed } : null));
    return { on, cals, fromScale };
  }

  /**
   * いまある「同じ時期」の組から読める、r 番目の段の進み方（b … もとの段）。2組以上あって、両方の年が読めるときだけ。
   * 同じ速さくらいなら null（「2026年」と「312年 秋」のような、書き方の細かさの違いで少しずれる分は、違いとみなさない）
   */
  function paceFromTies(a, r, b, months) {
    const long = Math.max(12, (months || []).length);
    const pts = [];
    a.periods.forEach((q) => {
      const w = q.same && [b, r].map((k) => q.items.filter((m) => m.r === k).map((m) => readTime(m.t.when, months).w).find(Boolean));
      if (!w || !w[0] || !w[1]) return;
      const rough = !(w[0].m && w[1].m);
      pts.push(w.map((x) => ({ era: x.era, u: rough ? x.y : yearsOf(x, x.era ? long : 12) })));
    });
    const [p, q] = [pts[0], pts[pts.length - 1]];
    if (pts.length < 2 || p[0].era !== q[0].era || p[1].era !== q[1].era || !(q[0].u > p[0].u) || !(q[1].u > p[1].u)) return null;
    const k = (q[1].u - p[1].u) / (q[0].u - p[0].u);
    return k > 2 / 3 && k < 1.5 ? null : nicePace(k);
  }

  /** 「前後」と「同じ」の決まりを、食い違わないものだけ取り込む入れ物 */
  function relations(n) {
    const rep = Array.from({ length: n }, (_, i) => i);
    const members = rep.map((i) => [i]);
    const next = rep.map(() => new Set());
    const find = (i) => { while (rep[i] !== i) { rep[i] = rep[rep[i]]; i = rep[i]; } return i; };
    const leads = (a, b) => { // a のあとをたどると b に着くか
      const goal = find(b); const from = find(a);
      const seen = new Set([from]); const stack = [from];
      while (stack.length) {
        for (const i of members[stack.pop()]) {
          for (const j of next[i]) {
            const c = find(j);
            if (c === goal) return true;
            if (!seen.has(c)) { seen.add(c); stack.push(c); }
          }
        }
      }
      return false;
    };
    return {
      find, members, next,
      before(a, b, sure) { if (find(a) === find(b) || (!sure && leads(b, a))) return false; next[a].add(b); return true; },
      join(a, b) {
        const x = find(a); const y = find(b);
        if (x === y) return true;
        if (leads(x, y) || leads(y, x)) return false;
        rep[y] = x; members[x] = members[x].concat(members[y]); members[y] = [];
        return true;
      },
    };
  }

  /**
   * 出来事を並べる。戻り値：
   *   periods … 時期ごとの列 [{ x, w, same, items: [{ t, r, x }] }]（左から順。same … 2つ以上の段の出来事がそろっている）
   *   order   … 並べた順の出来事（もとの出来事が全部、1回ずつ入る）
   *   ends    … 段ごとの、最後の札の右の列
   *   units   … 列の数
   *   gaps    … 列ごとの、次の列までの間（年。もとになる段の時間で。分からない所と、最後の列は null）
   *   skipped … 「同じ時期」と決めてあるのに、順番が入れ違っていて、そろえられなかった出来事
   *   on(t)   … 目盛りの上の場所 { t, w, group } か null（w … 書いてある細かさ。group が同じ出来事どうしは、比べられる）
   *   here(r, q) … r 番目の段で、列 q の時期が、いつにあたるか { text: '王国暦296年ごろ', from } 。分からなければ null
   *                年や月で書けないほど近いときは text が「約15日後」になり、from に、もとにした出来事が入る
   *   apart   … いつとも比べられない段 [{ r, to }]（年の書いてある出来事があるのに、「同じ時期」が1組もなく、上の段 to とそろえられない）
   */
  function arrange(events, rows, months) {
    const n = events.length;
    const R = Math.max(1, rows.length);
    const row = events.map((t) => rowIndex(rows, t));
    const time = events.map((t) => readTime(t.when, months));
    const lanes = Array.from({ length: R }, () => []);
    for (let i = 0; i < n; i++) lanes[row[i]].push(i);
    const g = relations(n);
    // 1. 同じ段の中の順番。続いた出来事の時期が同じなら、同じ時期に横に並べる
    lanes.forEach((lane) => lane.forEach((i, k) => {
      if (!k) return;
      const j = lane[k - 1];
      if ((time[i].key && time[i].key === time[j].key) || (events[i].sync && events[i].sync === events[j].sync)) g.join(j, i); else g.before(j, i, true);
    }));
    // 段の順・段の中の順に見ていく（年表に並んでいる順が変わっても、そろえ方が変わらないように）
    const all = [].concat(...lanes);
    const gather = (keyOf, missed) => {
      const first = new Map();
      all.forEach((i) => {
        const k = keyOf(i);
        if (!k) return;
        if (!first.has(k)) first.set(k, i); else if (!g.join(first.get(k), i) && missed) missed.push(events[i]);
      });
    };
    // 2. 「同じ時期」と決めた出来事　3. 時期の書き方が同じ出来事
    const skipped = [];
    gather((i) => events[i].sync, skipped);
    const speed = (i) => speedOf(rows[row[i]]);
    gather((i) => time[i].key && `${time[i].w ? speed(i) : ''}|${time[i].key}`);
    // 進み方の違う段が、同じ暦を使っているとき（どちらも「2026年4月」など）：いちばん古い1組だけを、出発点として同じ時期にする。
    // そこから先は、同じ字でも、同じ時とは限らない。「同じ時期」と決めた組があれば、そちらを使う
    if (rows.some(paceOf)) {
      const pair = (i, j) => time[i].w.era + '|' + [speed(i), speed(j)].sort().join('|');
      const linked = new Set(); const seen = new Map();
      const dated = all.filter((i) => time[i].w).sort((a, b) => NS.WorldRules.whenRank(time[a].w) - NS.WorldRules.whenRank(time[b].w));
      g.members.forEach((ids) => { const d = ids.filter((i) => time[i].w); d.forEach((i) => { if (time[i].w.era === time[d[0]].w.era && speed(i) !== speed(d[0])) linked.add(pair(d[0], i)); }); });
      dated.forEach((i) => {
        const same = seen.get(time[i].key) || [];
        same.forEach((j) => { if (speed(i) !== speed(j) && !linked.has(pair(i, j)) && g.join(j, i)) linked.add(pair(i, j)); });
        seen.set(time[i].key, same.concat([i]));
      });
    }
    // 4. 目盛りの上の前後
    const S = scale(row, time, all, rows, months || [], g);
    const lists = new Map();
    all.forEach((i) => { const o = S.on[i]; if (o) { if (!lists.has(o.c.group)) lists.set(o.c.group, []); lists.get(o.c.group).push(i); } });
    lists.forEach((list) => {
      const on = (i) => S.on[i];
      list.sort((a, b) => on(a).t - on(b).t || on(b).w - on(a).w);
      // 同じ細かさで書いてあって、ずれが半分より小さければ、同じ時期（「2011年」と、2011年ごろにあたる「王国暦297年」）
      list.forEach((i, k) => {
        for (let q = k - 1; q >= 0 && on(i).t - on(list[q]).t < on(i).w / 2; q--) {
          const j = list[q]; const [a, b] = [on(i).w, on(j).w];
          if (row[i] !== row[j] && on(i).c !== on(j).c && Math.max(a, b) < 1.5 * Math.min(a, b) && on(i).t - on(j).t < Math.min(a, b) / 2) g.join(j, i);
        }
      });
      const past = Array.from({ length: R }, () => []); // 段ごとの、もう見た出来事（古い順）
      for (let k = 0; k < list.length;) {
        let e = k;
        while (e < list.length && on(list[e]).t - on(list[k]).t < 1e-7 && on(list[e]).w === on(list[k]).w) e++;
        const now = list.slice(k, e);
        // ほかの段の、すぐ前の出来事より後ろ。段の中の順番が年の順でなくて食い違うときは、もう少し前の出来事と比べる
        now.forEach((i) => past.forEach((ids, r) => {
          if (r === row[i]) return;
          for (let q = ids.length - 1; q >= 0 && q >= ids.length - 12; q--) if (g.find(ids[q]) === g.find(i) || g.before(ids[q], i)) break;
        }));
        now.forEach((i) => past[row[i]].push(i));
        k = e;
      }
    });
    // 5. 前後の決まりを守りながら、年表に並んでいる順に取り出す
    const heads = [];
    const waits = new Map(); const after = new Map(); const firstAt = new Map();
    for (let i = 0; i < n; i++) { const c = g.find(i); if (!firstAt.has(c)) { firstAt.set(c, i); heads.push(c); waits.set(c, 0); after.set(c, new Set()); } }
    for (let i = 0; i < n; i++) g.next[i].forEach((j) => { const a = g.find(i); const b = g.find(j); if (!after.get(a).has(b)) { after.get(a).add(b); waits.set(b, waits.get(b) + 1); } });
    const ready = heads.filter((c) => !waits.get(c));
    const periods = [];
    const ends = Array(R).fill(0);
    let x = 0;
    while (ready.length) {
      let at = 0;
      for (let k = 1; k < ready.length; k++) if (firstAt.get(ready[k]) < firstAt.get(ready[at])) at = k;
      const c = ready.splice(at, 1)[0];
      after.get(c).forEach((b) => { waits.set(b, waits.get(b) - 1); if (!waits.get(b)) ready.push(b); });
      const ids = g.members[c].slice().sort((a, b) => row[a] - row[b] || a - b);
      const seen = Array(R).fill(0);
      const items = ids.map((i) => ({ t: events[i], r: row[i], x: x + CARD * seen[row[i]]++ }));
      const w = Math.max(...seen) * CARD;
      periods.push({ x, w, same: seen.filter(Boolean).length > 1, items });
      seen.forEach((k, r) => { if (k) ends[r] = x + k * CARD; });
      x += w;
    }

    // 列ごとの、次の列までの間。矢印（同じ段の、続いた2つの出来事）の間が短ければ、その矢印がまたぐ列は、どれもそれより短い
    const index = new Map(events.map((t, i) => [t, i]));
    const gaps = Array(x).fill(null);
    const closer = (from, to, y) => { for (let k = from; k < to; k++) gaps[k] = gaps[k] == null ? y : Math.min(gaps[k], y); };
    /** 2つの出来事の間（年）。書いてある細かさより細かくは分からないので、「2026年」と「2026年4月」の間は、1年とみなす。比べられなければ null */
    const between = (i, j) => { const [a, b] = [S.on[i], S.on[j]]; return a && b && a.c.group === b.c.group ? Math.max(Math.abs(b.t - a.t), a.w, b.w) : null; };
    const spots = periods.map((q) => q.items.map((m) => ({ i: index.get(m.t), r: m.r, x: m.x })));
    const last = Array(R).fill(null);
    spots.forEach((items, k) => {
      if (k) items.forEach((b) => spots[k - 1].forEach((a) => { const y = between(a.i, b.i); if (y != null) closer(periods[k - 1].x + periods[k - 1].w - 1, periods[k].x, y); }));
      items.forEach((b) => {
        const a = last[b.r];
        if (a && a.k < k) { const y = S.on[b.i] ? between(a.i, b.i) : laterBy(events[b.i].when); if (y != null) closer(a.x, b.x, y); }
        last[b.r] = Object.assign({ k }, b);
      });
    });

    // ── 目盛りを読む ──
    const own = lanes.map((lane) => lane.filter((i) => S.on[i]).sort((a, b) => S.on[a].t - S.on[b].t));
    const here = (r, q) => {
      const src = q.items.map((m) => index.get(m.t)).filter((i) => S.on[i]);
      for (const i of src) {
        const { t, w, c: from } = S.on[i];
        const mine = own[r].filter((j) => S.on[j].c.group === from.group);
        if (!mine.length) continue;
        // この段の、すぐ前の出来事（なければ、すぐ後ろの出来事）と同じ暦で書く
        const prev = mine.filter((j) => S.on[j].t <= t + 1e-9).pop();
        const near = prev == null ? mine[0] : prev;
        const { c } = S.on[near];
        const say = (text) => ({ text, from: null });
        if (c === from) return say(String(events[i].when).trim());
        const u = S.fromScale(c, t); const grain = w / c.speed; // この段の年の数で、いつか・どのくらい細かく書いてあるか
        const gap = Math.abs(t - S.on[near].t) / c.speed; // その出来事との間
        const year = u + Math.min(grain, 1) / 2;
        const old = c.era && !isCount(c.era) && year < 1; // 名前のある暦の、始まるより前
        const byMonth = !!time[near].w.m && !isCount(c.era); // 月まで書いてある出来事のとなりなら、月で書く
        // どれだけ離れているかが、向こうの段の書き方で、はっきり分かるか（「同じ時期」にした相手から、書いてある細かさより離れている）
        const mate = g.members[g.find(near)].find((j) => S.on[j] && S.on[j].c === from);
        const clear = mate != null && Math.abs(t - S.on[mate].t) >= Math.max(w, S.on[mate].w) - 1e-9;
        if (!old && (gap >= 1 || grain >= 0.75 || (!byMonth && !clear))) return say(dateText(c, year, months || []) + 'ごろ');
        if (!old && byMonth && (gap >= 1 / c.n - 1e-6 || !clear)) return say(dateText(c, u, months || [], true) + 'ごろ');
        // 近すぎて年や月では書けないとき（進み方が違う段など）は、その出来事からどれだけたったか。もとの出来事に書いてある細かさで数える（「15年後」なら、15日後）
        const a = time[i].w; const b = split(S.fromScale(from, S.on[near].t), from.n);
        const far = a.d ? gap : (Math.abs(a.y - b.y + (a.m ? (a.m - b.m) / from.n : 0)) * from.speed) / c.speed;
        return { text: far * 525600 < 0.5 ? 'ほぼ同じころ' : `約${spanText(far)}${near === prev ? '後' : '前'}`, from: events[near] };
      }
      return null;
    };
    // いつとも比べられない段：同じ目盛りにのった段・「同じ時期」のある段を、つないでいったときの残り
    const tie = Array.from({ length: R }, (_, r) => r);
    const top = (r) => { while (tie[r] !== r) r = tie[r]; return r; };
    const connect = (rs) => rs.forEach((r) => { const [a, b] = [top(rs[0]), top(r)]; tie[Math.max(a, b)] = Math.min(a, b); });
    lists.forEach((list) => connect([...new Set(list.map((i) => row[i]))]));
    periods.forEach((q) => { if (q.same) connect(q.items.map((m) => m.r)); });
    const dated = own.map((l, r) => (l.length ? r : -1)).filter((r) => r >= 0);
    const apart = dated.filter((r) => top(r) !== top(dated[0])).map((r) => ({ r, to: dated[0] }));

    return {
      periods, order: [].concat(...periods.map((q) => q.items.map((m) => m.t))), ends, units: x, gaps, skipped, here, apart,
      on: (t) => { const o = S.on[index.get(t)]; return o ? { t: o.t, w: o.w, group: o.c.group } : null; },
    };
  }

  const periodOf = (a, t) => a.periods.findIndex((q) => q.items.some((m) => m.t === t));
  const insertAt = (list, i, t) => list.slice(0, i).concat([t], list.slice(i));

  /**
   * 出来事 t を、ふさわしい所へ入れた並びを返す（events は変えない。t がもう入っていれば、入れ直す）。上から順に、できるもの
   *   1. mate（同じ時期にする相手）があれば、そのすぐ後ろ
   *   2. 時期の書き方が同じ出来事が、ほかの段にあれば、それとそろう所
   *   3. 年が読めれば、年の順の所（同じ暦の、次に新しい出来事の前。「その三日後」のような年のない出来事は、前の出来事に付いているとみなす）
   *   4. 段のいちばん後ろ（ほかの段の札の間の、なるべく左）
   */
  function place(events, t, rows, months, mate) {
    const a = arrange(events.filter((x) => x !== t), rows, months);
    const list = a.order;
    if (mate && list.includes(mate)) return insertAt(list, list.indexOf(mate) + 1, t);
    const r = rowIndex(rows, t);
    const time = readTime(t.when, months);
    const line = arrange(list.concat([t]), rows, months); // t も入れて、目盛りの上の場所を読む（ほかの段の暦とも比べられる）
    const read = list.map((x, i) => ({ i, x, r: rowIndex(rows, x), t: readTime(x.when, months), on: line.on(x) }));
    const own = read.filter((o) => o.r === r);
    const good = (z) => { const b = arrange(z, rows, months); return b.skipped.length <= a.skipped.length && inOrder(b.order, t, rows, months) ? b : null; };
    for (const o of time.key ? read.filter((q) => q.r !== r && q.t.key === time.key).slice(0, 3) : []) {
      const z = insertAt(list, o.i + 1, t); const b = good(z);
      if (b && periodOf(b, t) === periodOf(b, o.x)) return z;
    }
    const me = line.on(t);
    if (me) {
      /** その出来事のいる列の、はじめ（last なら、終わり）の出来事の番号 */
      const edge = (x, last) => { const q = a.periods[periodOf(a, x)].items; return list.indexOf(q[last ? q.length - 1 : 0].t); };
      const later = (o) => o.t > me.t + 1e-7 || (o.t > me.t - 1e-7 && o.w < me.w - 1e-9); // 同じなら、細かく書いてあるほうが後（「2022年」→「2022年1月」）
      const byYear = (some) => {
        const dated = some.filter((o) => o.on && o.on.group === me.group);
        if (!dated.length) return [];
        const newer = dated.find((o) => later(o.on));
        const older = dated.filter((o) => !later(o.on)).pop();
        // 相手が「同じ時期」の列の途中にいて、間に入れないときは、その列の外へ
        if (newer && (!older || older.i < newer.i)) return [newer.i, edge(newer.x)];
        return [Math.max(older.i, newer || !own.length ? -1 : own[own.length - 1].i) + 1, edge(older.x, true) + 1];
      };
      // まず全部の段の年で。食い違うときは、この段の中だけで、それでも食い違うときは、この段の同じ暦だけで
      for (const at of [...byYear(read), ...byYear(own), ...byYear(own.filter((o) => o.t.w && o.t.w.era === time.w.era))]) {
        if (good(insertAt(list, at, t))) return insertAt(list, at, t);
      }
    }
    const before = a.periods.filter((q) => q.x <= a.ends[r]).reduce((sum, q) => sum + q.items.length, 0);
    return insertAt(list, before, t);
  }

  /** 年の読める出来事 t が、同じ段・同じ暦の中で、年の順の所にあるか（年が読めない・比べる相手がいないときは、あるとみなす） */
  function inOrder(events, t, rows, months) {
    const w = readTime(t.when, months).w;
    if (!w) return true;
    const rank = NS.WorldRules.whenRank; const r = rowIndex(rows, t); const at = events.indexOf(t);
    return events.every((x, i) => {
      if (x === t || rowIndex(rows, x) !== r) return true;
      const v = readTime(x.when, months).w;
      return !v || v.era !== w.era || (i < at ? rank(v) <= rank(w) : rank(v) >= rank(w));
    });
  }

  /**
   * 時期か段を書き直した出来事 t を、ふさわしい所へ動かした並びを返す。動かさなくてよければ null
   *   fresh … 足したばかりで、置く所がまだ決まっていない。そうでなければ、年の順からずれているか、書き方が同じ出来事とそろうときだけ動かす
   */
  function settle(events, t, rows, months, fresh) {
    const time = readTime(t.when, months);
    if (t.sync || !(time.w || time.key)) return null;
    const r = rowIndex(rows, t);
    const twin = (b) => !!time.key && b.periods[periodOf(b, t)].items.some((m) => m.r !== r && readTime(m.t.when, months).key === time.key);
    const a = arrange(events, rows, months);
    const fine = !fresh && inOrder(events, t, rows, months);
    if (fine && twin(a)) return null;
    const b = arrange(place(events, t, rows, months), rows, months);
    if (fine && !twin(b)) return null;
    return b.order.some((x, i) => x !== a.order[i]) ? b.order : null;
  }

  /**
   * 出来事 t を、1つ前（dir = -1）か後ろ（dir = 1）へ動かす。戻り値：{ list } か、動かせないとき { stop: 'end' | 'bound', by: 相手の出来事 }
   * 「同じ時期」や年の前後で順番が決まっているときは、動かさない
   */
  function move(events, t, dir, rows, months) {
    const a = arrange(events, rows, months);
    const at = periodOf(a, t);
    const r = rowIndex(rows, t);
    const mine = a.periods[at].items.filter((m) => m.r === r).map((m) => m.t);
    const beside = mine[mine.indexOf(t) + dir]; // 同じ時期・同じ段に並んでいる出来事とは、入れ替えるだけ
    const near = a.periods[at + dir];
    if (!beside && !near) return { stop: 'end' };
    const rest = a.order.filter((x) => x !== t);
    const by = beside || (near.items.find((m) => m.r === r) || near.items[0]).t;
    const edge = beside || near.items[dir < 0 ? 0 : near.items.length - 1].t;
    const b = arrange(insertAt(rest, rest.indexOf(edge) + (dir < 0 ? 0 : 1), t), rows, months);
    if (b.skipped.length > a.skipped.length || Math.sign(b.order.indexOf(t) - b.order.indexOf(by)) !== dir || (!beside && periodOf(b, t) === periodOf(b, by))) return { stop: 'bound', by };
    return { list: b.order };
  }

  /**
   * 出来事 t を、ほかの段の出来事 mate と「同じ時期」にする。mate が null なら、k 番目の段の出来事との「同じ時期」をやめる。
   * 同じ段にいた前の相手とは、やめる。t に、また別の段の相手がいれば、その相手とは、そろえたままにする（3段以上のとき）。
   * 戻り値：{ list }（並べ直した出来事。順番を動かしたときは moved: true）か、そろえられないとき null（何も変えない）
   */
  function link(events, t, mate, rows, months, newId, k) {
    const was = events.map((x) => x.sync);
    const base = arrange(events, rows, months).skipped.length;
    const friends = (x) => (x.sync ? events.filter((o) => o !== x && o.sync === x.sync) : []);
    const at = mate ? rowIndex(rows, mate) : k;
    friends(t).forEach((x) => { if (x !== mate && rowIndex(rows, x) === at) delete x.sync; });
    if (mate) {
      // 相手にもう仲間がいれば、その仲間に入る。いなければ、こちらの仲間に入ってもらう
      const id = friends(mate).length ? mate.sync : friends(t).length ? t.sync : newId;
      t.sync = id; mate.sync = id;
    }
    // ひとりだけ残った印は、消しておく
    const count = new Map();
    events.forEach((x) => { if (x.sync) count.set(x.sync, (count.get(x.sync) || 0) + 1); });
    events.forEach((x) => { if (x.sync && count.get(x.sync) < 2) delete x.sync; });
    const fits = (list) => { const a = arrange(list, rows, months); return !mate || (periodOf(a, t) === periodOf(a, mate) && a.skipped.length <= base) ? a.order : null; };
    const asIs = fits(events);
    if (asIs) return { list: asIs };
    const moved = fits(place(events, t, rows, months, mate));
    if (moved) return { list: moved, moved: true };
    events.forEach((x, i) => { if (was[i] == null) delete x.sync; else x.sync = was[i]; });
    return null;
  }

  /**
   * 時期の順に並べ替える：年の読める出来事だけを、段ごとに、同じ暦どうしで古い順に。読めない出来事は、その場所のまま。
   * 戻り値：{ list, dated }（dated … 並べ替えの対象が2つ以上ある段が、あるか）
   */
  function sortByTime(events, rows, months) {
    const { whenRank } = NS.WorldRules;
    const when = events.map((t) => readTime(t.when, months).w);
    const list = events.slice();
    let dated = false;
    for (let r = 0; r < Math.max(1, rows.length); r++) {
      const idx = events.map((t, i) => (when[i] && rowIndex(rows, t) === r ? i : -1)).filter((i) => i >= 0);
      if (idx.length < 2) continue;
      dated = true;
      const eras = [];
      idx.forEach((i) => { if (!eras.includes(when[i].era)) eras.push(when[i].era); });
      const sorted = idx.slice().sort((a, b) => eras.indexOf(when[a].era) - eras.indexOf(when[b].era) || whenRank(when[a]) - whenRank(when[b]) || a - b);
      idx.forEach((pos, k) => { list[pos] = events[sorted[k]]; });
    }
    return { list, dated };
  }

  /** 前の出来事（同じ段の、時期の読める出来事）との間：{ text: '15年後', back, from: 前の出来事 } か null */
  function gapBefore(events, i, rows, months) {
    const r = rowIndex(rows, events[i]);
    const now = readTime(events[i].when, months).w;
    for (let j = i - 1; now && j >= 0; j--) {
      if (rowIndex(rows, events[j]) !== r) continue;
      const w = readTime(events[j].when, months).w;
      if (w) { const g = NS.WorldRules.whenGap(w, now, (months || []).length); return g && Object.assign(g, { from: events[j] }); }
    }
    return null;
  }

  /** 並べ替えを元に戻す。そのあとで足した出来事は残し、消した出来事は戻さない */
  const restoreOrder = (before, now) => before.filter((t) => now.includes(t)).concat(now.filter((t) => !before.includes(t)));

  NS.Timeline = { CARD, TONES, MARKS, UNITS, rowsOf, rowIndex, rowName, tones, markOf, paceOf, speedOf, baseRow, nicePace, rebase, paceFromTies, amount, spanText, COL, CLOSE, colWidth, colWidths, colSize, closeness, fitZoom, laterBy, textEms, readTime, arrange, periodOf, place, inOrder, settle, move, link, sortByTime, gapBefore, restoreOrder };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
