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
 * 並べた結果の x は「何番目の列か」。時期が違えば、必ず別の列にする。だから、縦に同じ列なら同じ時期、違う列なら違う時期になる
 * 列を画面のどこに置くか（px）は、そのあとで lay が決める。線の長さが、時間の長さになるように（下の「段の表の線」）
 */
(function (NS) {
  'use strict';

  const CARD = 1; // 出来事1つ分の列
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

  // ───── 段の表の線（ものさし） ─────
  // 線の長さが、時間の長さ。どの段も同じものさしを使うので、「16年後」は「15年後」より、ちょうど1年分だけ長い。
  // 長さをそのままにできないのは、次の2つだけ：
  // ・近すぎて丸が重なる所（「3日後」など）は、丸がくっつかない間（least）まで広げる。1年に満たない間なら、丸を大きくして、「3日後」の字を丸の中に収める（bead）
  // ・ほかの間とくらべて、飛びぬけて長い所（300年など）は、途中を切って短くする（切った所には、画面でしるしを付ける）
  // unit … 札1枚分の長さ（px）。ふつうの大きさ（1倍）のとき、この作品でよくある間が、これくらいになるように、1年の長さを決める
  const LINE = {
    long: 2.1, // いちばん長い間（飛びぬけたものは除く）は、札何枚分までにするか
    cut: 2.4, // 札何枚分より長くなったら、途中を切るか
    apart: 5.5, // 次に長い間の何倍を超えたら、「飛びぬけて長い」とみなすか
    dot: 18, // 同じ段の丸と丸の間の、いちばん短い長さ（px）。丸だけでは押しにくいほど近いので、下の札でも、前へ・後ろへのボタンでも、同じ出来事を開けるようにする（WCAG 2.2「2.5.8 押す所の大きさ」の「同等のもの」）
    cross: 6, // 違う段の、違う時期の丸を、縦にそろって見えないように、ずらす長さ（px）
    band: 25, // 「同じ時期」の帯と、帯の外の丸との間（px）
    ball: 8, // ふつうの丸の、半径（px）
    bead: 5, // 字を収めた大きな丸と、となりの丸との間（px。中身を出している丸に付く、外側の輪の分も）
  };
  const ZOOM = { min: 0.15, start: 3, max: 12, step: 1.25 }; // 大きさ（ふつうの何倍か）。start … 標準（開いた最初の大きさ）。ここから、大きくも小さくもできる
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  /** 同じ段の、続いた丸と丸の間に、少なくとも空ける長さ（px）。y … 間の年の数（分からなければ null）。長い間ほど少しだけ広くして、「3日」と「3年」が同じ長さにならないようにする */
  function least(y) {
    const k = y == null ? 0.5 : clamp(Math.log(Math.max(y, 3 / 365) / (3 / 365)) / Math.log(365 / 3), 0, 1);
    return LINE.dot + 8 * k + (y > 1 ? Math.min(8, 4 * Math.log10(y)) : 0);
  }
  /**
   * 並べた結果（arrange）を、長さの計算に使う形にする。
   *   cols … 列ごと { t: 時刻（もとになる段の年の数。分からなければ null）, g: 比べられるまとまり, band: 「同じ時期」の列か, q: 何番目の時期か, lanes: 出来事のある段 }
   *   hops … 同じ段の、続いた2つの丸 { r, from, to, y: もとになる段の年でどれだけ, own: その段の年でどれだけ }（分からなければ null）
   *   rules … 段ごとの、目もりを付けられる所 { parts: [{ from, to, a, b }], first, last }（from 列から to 列まで。その段の年の数で a から b）。年の書いてある出来事がない段は null
   */
  function axis(a, rows) {
    const cols = []; const later = [];
    a.periods.forEach((q, n) => { for (let k = 0; k < q.w; k++) { cols[q.x + k] = { t: null, g: -1, soft: false, band: q.same, q: n, lanes: [] }; later[q.x + k] = []; } q.items.forEach((m) => { cols[m.x].lanes.push(m.r); later[m.x][m.r] = laterBy(m.t.when); }); });
    // 前より古い時期は、順番が決まりと食い違っているので、分からないものとして置く。「2026年4月」のあとの「2026年」のように、書き方が粗いだけなら、前と同じ所から
    const top = new Map();
    a.times.forEach((o, k) => {
      if (!o || o.soft) return;
      const low = top.has(o.g) ? top.get(o.g) : -Infinity;
      if (o.t < low - 1e-9 && o.t + o.w <= low + 1e-9) return;
      const t = Math.max(o.t, low); top.set(o.g, t); Object.assign(cols[k], { t, g: o.g });
    });
    // 「3日後」のような時期は、次の、年の書いてある出来事を追いこさないように
    const next = new Map(); const last = new Map();
    for (let k = cols.length - 1; k >= 0; k--) { const o = a.times[k]; if (cols[k].t != null) next.set(cols[k].g, cols[k].t); else if (o && o.soft) Object.assign(cols[k], { t: Math.min(o.t, next.has(o.g) ? next.get(o.g) : Infinity), g: o.g, soft: true }); }
    cols.forEach((c) => { if (c.t == null) return; if (c.soft && last.has(c.g)) c.t = Math.max(c.t, last.get(c.g)); last.set(c.g, c.t); });
    const speed = rows.map(speedOf);
    const hops = []; const prev = [];
    cols.forEach((c, k) => c.lanes.forEach((r) => {
      const p = prev[r]; prev[r] = k;
      if (p == null) return;
      const y = c.t != null && cols[p].t != null && cols[p].g === c.g ? c.t - cols[p].t : later[k][r] == null ? null : later[k][r] * speed[r];
      hops.push({ r, from: p, to: k, y, own: y == null ? null : y / speed[r] });
    }));
    const rules = rows.map((_, r) => {
      const y = a.yearsIn(r); if (!y) return null;
      const ks = cols.map((c, k) => k).filter((k) => cols[k].t != null && cols[k].g === y.g);
      if (!ks.length) return null;
      const part = (from, to) => { const [ta, tb] = [cols[from].t, cols[to].t]; const c = y.cal(ta); return { from, to, c, a: y.at(c, ta), b: y.at(c, tb) }; };
      return { first: part(ks[0], ks[0]), last: part(ks[ks.length - 1], ks[ks.length - 1]), parts: ks.slice(1).map((k, n) => part(ks[n], k)), text: y.text, day: y.day };
    });
    return { cols, hops, rules, speed, plain: rows.map((r) => !paceOf(r)) };
  }
  /** ふつうの大きさのときの、1年の長さ（px）。よくある間（長いほうから3分の1くらいの所）を札1枚分にし、いちばん長い間も、長くしすぎない */
  function yearWidth(ax, unit) {
    const size = (list) => list.filter((y) => y > 1e-9).sort((p, q) => p - q);
    let gaps = size(ax.hops.filter((o) => ax.plain[o.r]).map((o) => o.y)); // 進み方の違う段は、もとになる段の時間では、とても短い間ばかりになるので、数えない
    if (!gaps.length) { const dated = ax.cols.filter((c) => c.t != null); gaps = size(ax.hops.map((o) => o.y).concat(dated.map((c, k) => (k && dated[k - 1].g === c.g ? c.t - dated[k - 1].t : 0)))); }
    if (!gaps.length) return unit;
    let big = gaps.length - 1;
    while (big && gaps.length - big <= gaps.length / 2 && gaps[big - 1] >= 1 && gaps[big] > LINE.apart * gaps[big - 1]) big--;
    return Math.min(unit / gaps[Math.min(big, Math.floor(0.67 * (big + 1)))], (LINE.long * unit) / gaps[big]);
  }
  /**
   * 丸の場所を決める。z … ふつうの何倍か、opt … { unit: 札1枚分の長さ, wide: 丸の間を少し広く取る割合（パソコン） }
   * ax.hops の bead … その間の言葉（「3日後」）を中に収めた丸の、幅（px。画面の側で、字の幅から決めて入れておく。なければ、ふつうの丸）
   * 戻り値：{ xs: 列ごとの場所（最初の列が 0）, u: 1年の長さ, cuts: 途中を切った所 [{ from, to, x }], end: いちばん右の丸（大きな丸なら、その分も）, beads: 間（hops）ごとの、字を収めた丸の幅（ふつうの丸なら 0） }
   */
  function lay(ax, z, opt) {
    const { cols, hops } = ax; const n = cols.length;
    const u = yearWidth(ax, opt.unit) * z; const cap = LINE.cut * opt.unit * z; const free = opt.unit * Math.max(z, 0.45);
    const near = (y) => Math.max(LINE.dot, least(y) * (opt.wide || 1) * z ** 0.6);
    const into = cols.map(() => []); hops.forEach((o) => into[o.to].push(o));
    // 字を丸に収める間：1年に満たなくて、本当の長さのままでは、前の丸にくっつく間。小さく見ているとき（1倍より小さいとき）は、場所がないので、ふつうの丸にする
    const beads = hops.map((o) => (o.bead && z >= 1 && o.own != null && o.own < 0.98 && o.y * u < LINE.ball + LINE.bead + o.bead / 2 ? o.bead : 0));
    const half = new Map(); const more = cols.map(() => 0); // half … 丸の半径（列と段ごと。ふつうの丸は入れない）、more … その列の丸が、ふつうの丸より、左右にどれだけ大きいか
    beads.forEach((w, i) => { if (w) { half.set(hops[i], w / 2); more[hops[i].to] = Math.max(more[hops[i].to], w / 2 - LINE.ball); } });
    const big = beads.some(Boolean); const before = new Map(); if (big) { const last = []; hops.forEach((o) => { before.set(o, last[o.r]); last[o.r] = o; }); } // before … 同じ段の、1つ前の間
    /** 前の丸との間に、少なくとも空ける長さ。字を収めた丸は、どれだけたったかが読めるので、広げて見ているときも、前の丸のすぐとなりに置く */
    const space = (o) => { const a = big && half.get(before.get(o)); const b = big && half.get(o); return a || b ? Math.max(b ? least(o.own) * (opt.wide || 1) : near(o.own), (a || LINE.ball) + LINE.bead + (b || LINE.ball)) : near(o.own); };
    /** 左の列から順に置く。most … 切らない間の、いちばん長い長さ（px）。切った間は、それより少し長くする */
    const put = (most) => {
      const xs = Array(n).fill(0); const cuts = []; const known = new Map(); let wait = [];
      /** k 番目の列の、いちばん左の場所。loose … いつか分からない出来事を、札の入る間で置く */
      const floor = (k, loose) => {
        if (!k) return 0;
        const step = cols[k].q === cols[k - 1].q ? 0 : cols[k].band || cols[k - 1].band ? LINE.band : LINE.cross;
        let low = Math.max(xs[k - 1] + step, ...into[k].map((o) => xs[o.from] + (loose ? Math.max(free, space(o)) : space(o))));
        // 大きな丸は、「同じ時期」の帯（全部の段を通る）にも、かからないように
        if (big) for (let c = k - 1; c >= 0 && xs[c] > low - 3 * LINE.band; c--) if (cols[c].q !== cols[k].q && (cols[c].band || cols[k].band)) low = Math.max(low, xs[c] + LINE.band + more[c] + more[k]);
        return low;
      };
      for (let k = 0; k < n; k++) {
        const c = cols[k];
        if (c.t == null) { wait.push(k); xs[k] = floor(k, !known.size); continue; }
        const p = known.get(c.g); const low = floor(k, p == null && !!k); let x = low;
        if (p != null) {
          const px = (c.t - cols[p].t) * u; const short = px > cap ? most * (1.15 + 0.05 * Math.log(px / cap)) : px;
          x = Math.max(low, xs[p] + Math.min(px, short));
          // 間にある、いつか分からない出来事は、広がった分だけ、同じ割合で広げる
          const from = xs[p]; const grow = low > from ? (x - from) / (low - from) : 1;
          wait.forEach((i) => { if (i > p) xs[i] = from + (xs[i] - from) * grow; });
          if (short < px) cuts.push({ from: k - 1, to: k });
        }
        xs[k] = x; known.set(c.g, k); wait = [];
      }
      wait.forEach((k) => { xs[k] = floor(k, true); }); // さいごの、いつか分からない出来事
      return { xs, cuts };
    };
    let most = 1.1 * free; let at = put(most);
    // 切った間が、切っていない間より短く見えないように（「300年」が「200年」より短くならないように）
    if (at.cuts.length) {
      const shut = cols.map(() => 0); at.cuts.forEach((o) => { shut[o.to] = 1; }); shut.forEach((v, k) => { if (k) shut[k] += shut[k - 1]; });
      hops.forEach((o) => { const px = at.xs[o.to] - at.xs[o.from]; if (o.y != null && ax.plain[o.r] && shut[o.to] === shut[o.from] && px <= cap) most = Math.max(most, px); });
      at = put(most);
    }
    const { xs, cuts } = at; cuts.forEach((o) => { o.x = (xs[o.from] + xs[o.to]) / 2; });
    return { xs, u, cuts, end: n ? Math.max(...xs.map((x, k) => x + more[k])) : 0, beads };
  }
  /** 丸が全部、room（px）に入る大きさ（何倍か）。lo から hi まで。入りきらなければ lo */
  function fitZoom(ax, room, opt, lo, hi) {
    const fits = (z) => lay(ax, z, opt).end <= room;
    if (fits(hi)) return hi;
    if (!fits(lo)) return lo;
    let [a, b] = [lo, hi];
    for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (fits(m)) a = m; else b = m; }
    return a;
  }
  // 目もり … [間（年）, 呼び名, 数を書いてよい間（目もり何本ごとか）]
  const TICKS = [
    [1 / 365, '1日', [1, 5, 10]], [1 / 12, '1か月', [3, 6, 12]], [1, '1年', [1, 2, 5, 10, 20, 50]], [5, '5年', [1, 2, 4, 10, 20]], [10, '10年', [1, 2, 5, 10, 20]], [50, '50年', [1, 2, 4, 10, 20]],
    [100, '100年', [1, 2, 5, 10, 20]], [500, '500年', [1, 2, 4, 10, 20]], [1000, '1000年', [1, 2, 5, 10, 20]], [10000, '1万年', [1, 2, 5, 10, 20, 50, 100, 1000, 10000]],
  ];
  const TICK = { least: 4.5, number: 46 }; // 目もりの間と、数を書く間の、いちばん短い長さ（px）
  /** その段の1年が、画面で何 px か。時間の進み方が違う段は、丸の間を広げてあるので、よくある間から数える */
  function pace(ax, pos, r) {
    const v = pos.u * ax.speed[r];
    const mine = ax.plain[r] ? [] : ax.hops.filter((o) => o.r === r && o.own > 0); const far = mine.filter((o) => !pos.beads[ax.hops.indexOf(o)]);
    const own = (far.length ? far : mine).map((o) => (pos.xs[o.to] - pos.xs[o.from]) / o.own).sort((p, q) => p - q);
    return own.length ? Math.max(v, own[own.length >> 1]) : v;
  }
  /** 段 r の線のうち、長さの分かる所 [左の端, 右の端]（px）。いつか分からない出来事が外側にあれば、そこまでは伸ばさない。どこも分からなければ null */
  function spanOf(ax, pos, r, ends) {
    const rule = ax.rules[r]; if (!rule) return null;
    return [rule.first.from ? pos.xs[rule.first.from] : ends[0], rule.last.to < ax.cols.length - 1 ? pos.xs[rule.last.to] : ends[1]];
  }
  /**
   * 段 r の線に付ける目もり { name: '1年'（目もり1つ分）, list: [{ x, big: 数を書く目もり, mid: 少し長い目もり, text }] }。lo・hi … 描く範囲（px。最初の列を 0 とする）、ends … 線の両端
   * 丸の間が広がっている所では、目もりの間も同じだけ広がる（だから、数えれば、いつも正しい）。途中を切った所と、いつか分からない所には付けない
   */
  function ticksOf(ax, pos, r, ends, lo, hi) {
    const rule = ax.rules[r]; if (!rule) return null;
    const v = pace(ax, pos, r);
    const [step, name, sets] = TICKS.find((o) => o[0] * v >= TICK.least) || TICKS[TICKS.length - 1];
    const every = sets.find((n) => n * step * v >= TICK.number) || sets[sets.length - 1];
    const list = []; const cut = new Set(pos.cuts.map((o) => o.to));
    // a から b まで（右の端も入れる。左の端は、すぐ左から続いているときは、もう付いているので入れない）
    const mark = (c, a, b, xa, xb, fresh) => {
      const px = (xb - xa) / (b - a); // 1年が何 px か
      if (!(b > a) || step * px < 3) return;
      const from = Math.max(a, a + (lo - xa) / px); const to = Math.min(b, a + (hi - xa) / px);
      for (let i = fresh ? Math.ceil(from / step - 1e-6) : Math.floor(from / step + 1e-6) + 1; i <= to / step + 1e-6; i++) {
        // 日の目もりの数は、1日・5日・10日…に。月と年は、切りのよい所に
        const d = step < 1 / 300 ? rule.day(c, i * step) : 0;
        const big = d ? d === 1 || (d % every === 0 && d < 30) : i % every === 0;
        list.push({ x: xa + (i * step - a) * px, big, mid: d ? d % 5 === 0 : step === 1 ? i % 5 === 0 : false, text: big ? rule.text(c, i * step, step) : '' });
      }
    };
    const { first, last } = rule; const [x0, x1] = spanOf(ax, pos, r, ends);
    if (x0 < pos.xs[first.from]) mark(first.c, first.a - (pos.xs[first.from] - x0) / v, first.a, x0, pos.xs[first.from]);
    rule.parts.forEach((o) => { if (!cut.has(o.to)) mark(o.c, o.a, o.b, pos.xs[o.from], pos.xs[o.to], cut.has(o.from)); });
    if (x1 > pos.xs[last.to]) mark(last.c, last.b, last.b + (x1 - pos.xs[last.to]) / v, pos.xs[last.to], x1, cut.has(last.to));
    return { name, list };
  }
  /**
   * 丸の下に付ける札（と、矢印の上の「15年後」）の置き場所。list … 左から順の [{ x: 丸の場所, w: 幅, lim: 左右に何 px までずらせるか, p: 隠すときの惜しさ }]
   * opt … { gap: となりとの間, lo, hi: 置ける範囲 }。入りきらない札は置かない（丸だけになる。押せば、中身が出る）
   * 戻り値：list と同じ順の、札のまん中の場所（px）か、null（置かない）
   */
  function seats(list, { gap, lo, hi }) {
    // 左から順に「置く・置かない」をためし、惜しさの合計がいちばん小さい組み合わせを選ぶ。e … いちばん左へ詰めたときの、右の端
    let states = [{ e: lo - gap, cost: 0, back: null, on: false }];
    list.forEach((o) => {
      const to = []; const right = Math.min(o.x + o.lim, hi - o.w / 2);
      states.forEach((s) => {
        const c = Math.max(s.e + gap + o.w / 2, o.x - o.lim);
        if (c <= right + 1e-9) to.push({ e: c + o.w / 2, cost: s.cost + Math.max(0, c - o.x) * 0.02, back: s, on: true });
        to.push({ e: s.e, cost: s.cost + (o.p || 10), back: s, on: false });
      });
      to.sort((p, q) => p.cost - q.cost || p.e - q.e);
      states = [];
      to.forEach((s) => { if (states.length < 12 && !(states.length && states[states.length - 1].e <= s.e)) states.push(s); }); // 惜しさが同じか小さくて、もっと左に詰まるものがあれば、要らない
    });
    const on = []; for (let s = states[0]; s && s.back; s = s.back) on.unshift(s.on);
    const shown = list.map((o, i) => i).filter((i) => on[i]); const at = list.map(() => null);
    // 左へ詰めた並びと、右へ詰めた並びの、まん中に置く。そのあと、動ける札は、丸の真下へ寄せる
    let e = lo - gap; shown.forEach((i) => { const o = list[i]; at[i] = Math.max(e + gap + o.w / 2, o.x - o.lim); e = at[i] + o.w / 2; });
    e = hi + gap; shown.slice().reverse().forEach((i) => { const o = list[i]; const c = Math.min(e - gap - o.w / 2, o.x + o.lim); at[i] = (at[i] + c) / 2; e = c - o.w / 2; });
    for (let turn = 0; turn < 2; turn++) {
      e = lo - gap;
      shown.forEach((i, k) => {
        const o = list[i]; const n = shown[k + 1]; const stop = n == null ? hi + gap : at[n] - list[n].w / 2; const least = e + gap + o.w / 2;
        at[i] = clamp(clamp(o.x, least, Math.max(least, stop - gap - o.w / 2)), o.x - o.lim, o.x + o.lim);
        e = at[i] + o.w / 2;
      });
    }
    return at;
  }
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
  const LATER = /(数|半|[0-9０-９〇零一二三四五六七八九十百千]+)(分|時間|日|週間?|[かヶカヵケ箇]?月|年)(?:間|ほど|くらい|ぐらい)?(?:後|のち|あと)/;
  const LATER_DAYS = { 分: 1 / 1440, 時間: 1 / 24, 日: 1, 週: 7, 週間: 7, 年: 365 };
  function laterBy(when) {
    const s = String(when || '').replace(/[\s　]+/g, '');
    const m = LATER.exec(s);
    if (m) { const n = m[1] === '数' ? 5 : m[1] === '半' ? 0.5 : NS.WorldRules.parseNum(m[1]); return n > 0 ? (n * (LATER_DAYS[m[2]] || 365 / 12)) / 365 : null; }
    return /翌日|翌朝|次の日|あくる日|同じ日|同日|その(日|夜|晩|夕方)/.test(s) ? 1 / 365 : /翌週|次の週/.test(s) ? 7 / 365 : /翌月|次の月/.test(s) ? 1 / 12 : /翌年|次の年|あくる年/.test(s) ? 1 : null;
  }
  /** 時期が「3日後」「翌日」だけの出来事なら、その言葉（矢印の上に書く）。「第3話の三日後」のように、ほかのものから数えるときは '' */
  const laterText = (when) => { const m = /^(?:その|それから|そこから|あれから|さらに)?((?:数|半|[0-9０-９〇零一二三四五六七八九十百千]+)(?:分|時間|日|週間?|[かヶカヵケ箇]?月|年)(?:間|ほど|くらい|ぐらい)?(?:後|のち|あと)|翌[日朝週月年]|次の[日週月年]|あくる[日年]|数日後)$/.exec(String(when || '').replace(/[\s　]+/g, '')); return m ? m[1] : ''; };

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
   *   times   … 列ごとの、目盛りの上の場所 { t: もとになる段の年の数, w: 書いてある細かさ, g: 比べられるまとまり, soft: 「3日後」のような、前の出来事から数えたもの }（分からなければ null）
   *   yearsIn(r) … 段 r の線に、年を書くときの数え方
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
    /** 同じ時期の出来事の中で、いちばん細かく書いてあるものの、目盛りの上の場所 */
    const surest = (ids) => { const i = ids.filter((j) => S.on[j]).sort((a, b) => S.on[a].w - S.on[b].w || (speed(a) !== 1) - (speed(b) !== 1))[0]; return i == null ? null : S.on[i]; };
    /** 古い順の出来事 list を、ほかの段の、すぐ前の出来事より後ろに置く（on … 出来事ごとの場所） */
    const queue = (list, on) => {
      const past = Array.from({ length: R }, () => []); // 段ごとの、もう見た出来事（古い順）
      for (let k = 0; k < list.length;) {
        let e = k;
        while (e < list.length && on(list[e]).t - on(list[k]).t < 1e-7 && on(list[e]).w === on(list[k]).w) e++;
        const now = list.slice(k, e);
        // 段の中の順番が年の順でなくて食い違うときは、もう少し前の出来事と比べる
        now.forEach((i) => past.forEach((ids, r) => {
          if (r === row[i]) return;
          for (let q = ids.length - 1; q >= 0 && q >= ids.length - 12; q--) if (g.find(ids[q]) === g.find(i) || g.before(ids[q], i)) break;
        }));
        now.forEach((i) => past[row[i]].push(i));
        k = e;
      }
    };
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
      queue(list, on);
    });
    // 「3日後」のような、年のない出来事も、すぐ前の出来事から数えれば、いつごろか分かる。ほかの段の出来事との前後を、それで決める（年で決めた順番と食い違うときは、年のほうを守る）
    const soft = new Map();
    lanes.forEach((lane) => lane.forEach((i, k) => {
      const y = k && !S.on[i] ? laterBy(events[i].when) : null; if (y == null) return;
      const o = soft.get(lane[k - 1]) || surest(g.members[g.find(lane[k - 1])]);
      if (o) soft.set(i, { c: o.c, t: o.t + y * speed(i), w: 0 });
    }));
    if (soft.size) {
      const on = (i) => soft.get(i) || S.on[i]; const tick = (i) => Math.round(on(i).t * 1e6);
      lists.forEach((list, group) => queue(list.concat(all.filter((i) => soft.has(i) && soft.get(i).c.group === group)).sort((a, b) => tick(a) - tick(b) || on(b).w - on(a).w), on));
    }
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

    // 列ごとの、目盛りの上の場所。年の書いてある出来事のうち、いちばん細かく書いてあるもので決める。「3日後」のような時期は、同じ段の、すぐ前の出来事から数える
    const index = new Map(events.map((t, i) => [t, i]));
    const times = Array(x).fill(null); const before = Array(R).fill(null);
    periods.forEach((q) => {
      const ids = q.items.map((m) => index.get(m.t));
      const sure = surest(ids);
      let o = sure && { t: sure.t, w: sure.w, g: sure.c.group, soft: false };
      if (!o) ids.some((i) => { const y = laterBy(events[i].when); const p = before[row[i]]; if (y != null && p) o = { t: p.t + y * speed(i), w: 0, g: p.g, soft: true }; return !!o; });
      for (let k = q.x; k < q.x + q.w; k++) times[k] = o;
      ids.forEach((i) => { before[row[i]] = o; });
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
    /**
     * 段 r の線の、年の数え方。年の書いてある出来事がなければ null
     *   g … まとまり、cal(from) … from のころに使っている暦、at(c, t) … 時刻 t が、その暦の年でいくつか、day(c, 年の数) … 月の何日か、text(c, 年の数, 目もりの細かさ) … 線に書く字
     */
    const dayOf = (c, u) => { const { y, m } = split(u + 1e-4, c.n); return { y, m, d: Math.round((u - y) * 365 - daysBefore(m - 1, c.n)) + 1 }; };
    const yearsIn = (r) => {
      if (!own[r] || !own[r].length) return null;
      const many = new Map(); own[r].forEach((i) => { const { group } = S.on[i].c; many.set(group, (many.get(group) || 0) + 1); });
      const best = [...many].sort((p, q) => q[1] - p[1])[0][0];
      const mine = own[r].filter((i) => S.on[i].c.group === best);
      return {
        g: best,
        cal: (from) => { let k = 0; while (k < mine.length - 1 && S.on[mine[k + 1]].t <= from + 1e-9) k++; return S.on[mine[k]].c; },
        at: S.fromScale,
        day: (c, u) => dayOf(c, u).d,
        text: (c, u, step) => {
          if (step >= 1) { const y = Math.round(u); return isCount(c.era) ? `${Math.abs(y)}年${y < 0 ? '前' : '後'}` : y > 0 ? `${y}年` : `前${1 - y}年`; }
          const { y, m, d } = dayOf(c, u);
          return step < 1 / 300 ? `${(c.era && months && months[m - 1]) || `${m}月`}${d}日` : m === 1 ? `${y}年` : `${m}月`;
        },
      };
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
      periods, order: [].concat(...periods.map((q) => q.items.map((m) => m.t))), ends, units: x, times, skipped, here, yearsIn, apart,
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

  NS.Timeline = { CARD, TONES, MARKS, UNITS, rowsOf, rowIndex, rowName, tones, markOf, paceOf, speedOf, baseRow, nicePace, rebase, paceFromTies, amount, spanText, LINE, ZOOM, least, axis, yearWidth, lay, fitZoom, spanOf, ticksOf, seats, laterBy, laterText, readTime, arrange, periodOf, place, inOrder, settle, move, link, sortByTime, gapBefore, restoreOrder };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
