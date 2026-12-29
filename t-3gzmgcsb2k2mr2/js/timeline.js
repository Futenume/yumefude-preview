if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 年表を「段」（世界・時代・場所ごと）に分けて並べる計算（画面には依存しないので Node でも動く。画面は js/views/lore.js の「年表」）
 *
 * 作品のデータ（どれも、無ければこれまでどおり 1 本の年表）
 *   p.timeline     … 出来事。順番は、これまでと同じく並んでいる順
 *   p.timelineRows … 段 [{ id, name, tone, mark, pace, cal }]。上から順。空なら、段に分けていない
 *                     tone … 段の色（TONES の名前。無ければ、上から順に決める）、mark … 段の印（MARKS の名前。'' … 付けない、無ければ、段の名前から決める）
 *                     pace … 時間の進み方が違う段だけにある（下の「目盛り」）
 *                     cal  … その世界の月日（1年が何か月か・1か月が何日か・月の名前か、「月日はない」）。本人が決めた段だけにある（下の「月日」）
 *   p.timelineCal  … 段に分けていない年表の月日（段の cal と同じ形）
 *   出来事の row   … 段の id。無い・知らない id のときは、いちばん上の段として見せる（出来事を隠さない）
 *   出来事の sync  … 「同じ時期」の印。同じ印の出来事は、暦が違っても、段をまたいでそろえる
 *   p.timelineKinds … 出来事の種類（「重要」「些細な事」など。本人が決める）[{ id, name, color, shape, line }]。無ければ、はじめから用意してある種類（DEFAULT_KINDS）
 *   出来事の kind  … 種類の id。無い・知らない id のときは「ふつう」
 *
 * 目盛り（どの段も、同じ1本の時間の軸）
 *   ・何も決めていなければ、どの段も同じ速さで時間が進む。だから「同じ時期」が1組あれば、暦の違う段の年どうしも比べられる
 *     （「2026年4月＝王国暦312年 春」なら、王国暦297年は 2011年ごろ）
 *   ・段の pace … 時間の進み方が違う段 { base: 1, baseUnit: 'd', own: 1, ownUnit: 'y' }（ふつうの段の1日のあいだに、この段では1年たつ）
 *   ・1年の日数が違う世界（段の cal）でも、進み方を決めていなければ、1日の長さは同じとして数える。目盛りの1年は、365日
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
  /** 単位1つ分の日数（sp … その世界の月日。1か月・1年の長さは、世界によって違う） */
  const daysIn = (sp, unit) => (unit === 'y' ? sp.len : unit === 'm' ? sp.len / sp.n : unitOf(unit)[2] * 365);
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
  /** 長さ（年）を、ひと目で分かる言葉に：「16年」「1年3か月」「15日」「3時間」。sp … その世界の月日（下の「月日」。無ければ、1年が12か月・365日）。月を書かない世界では「1年半」「半年」「90日」 */
  function spanText(years, sp) {
    const y = Math.abs(years); const { n, len, show } = sp && sp.len ? sp : EARTH;
    if (y >= 1000) { const k = 10 ** (Math.floor(Math.log10(y)) - 1); return `${Math.round(y / k) * k}年`; }
    const d = y * len;
    if (show === false) {
      if (y >= 1.7) return `${Math.round(y)}年`;
      if (y >= 0.9) return y < 1.3 ? '1年' : '1年半';
      if (y >= 0.42 && y <= 0.58) return '半年';
      if (d >= 60) return `${Math.round(d / 10) * 10}日`;
    } else {
      const mo = Math.round(y * n);
      if (mo >= 2 * n) return `${Math.round(y)}年`;
      if (mo >= n) return `1年${mo > n ? `${mo - n}か月` : ''}`;
      if (y * n >= 1.75) return `${mo}か月`;
    }
    if (d >= 0.99) return `${Math.round(d)}日`;
    if (d * 24 >= 0.99) return `${Math.round(d * 24)}時間`;
    return `${Math.max(1, Math.round(d * 1440))}分`;
  }

  // ───── 月日（世界ごと） ─────
  // 異世界には、月や日付の数え方が、無いこともある。だから、線の目もりなどに月を書くのは、月があると分かる世界だけ。無ければ、年と「3日後」だけで書く
  // 段の cal … 本人が決めたとき：{ kind: 'none' } 月日はない、{ kind: 'earth' } 1月〜12月、{ kind: 'own', n: 1年の月の数, days: 1か月の日数（数か、月ごとの数の並び）, names: 月の名前（書いていない月は「4月」） } この世界の月日
  // 無ければ、おまかせ：出来事に「4月」のように書いてあるか、地球の年（西暦・元号など）か、世界観ルールに月の名前があれば、書く。「312年 春」のような季節だけでは、月があるとは、みなさない
  const DAYS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365];
  /** 地球の月日。n … 1年の月の数、at … 年の初めから、月の初めまでの日数、len … 1年の日数、key … 同じなら、同じ数え方 */
  const EARTH = { n: 12, at: DAYS, len: 365, key: '' };
  /** 1年（365日）を、同じ長さの n か月に分けた月日（月の名前の数だけが分かっているとき） */
  const evenly = (n) => (n === 12 ? EARTH : { n, at: Array.from({ length: n + 1 }, (_, m) => (365 * m) / n), len: 365, key: '' });
  const CAL = { months: 24, days: 400, name: 20 }; // 決められる、いちばん多い月の数・1か月の日数・月の名前の字の数
  /** 段の月日の決まりを、正しい形にして返す。無い・こわれているときは null（おまかせ） */
  function calOf(r) {
    const q = r && r.cal; const whole = (v, most) => Number.isInteger(v) && v >= 1 && v <= most;
    if (!q || typeof q !== 'object') return null;
    if (q.kind === 'none' || q.kind === 'earth') return { kind: q.kind };
    if (q.kind !== 'own' || !whole(q.n, CAL.months)) return null;
    const days = Array.isArray(q.days) ? q.days.slice(0, q.n) : Array(q.n).fill(q.days);
    if (days.length !== q.n || !days.every((d) => whole(d, CAL.days))) return null;
    const names = (Array.isArray(q.names) ? q.names : []).slice(0, q.n).map((x) => (typeof x === 'string' ? Array.from(x.trim()).slice(0, CAL.name).join('') : ''));
    return Object.assign({ kind: 'own', n: q.n, days: days.every((d) => d === days[0]) ? days[0] : days }, names.some(Boolean) ? { names } : {});
  }
  /** 「この世界の月日」を、数える形に */
  function yearOf(q) {
    const at = [0]; for (let m = 0; m < q.n; m++) at.push(at[m] + (Array.isArray(q.days) ? q.days[m] : q.days));
    return at.join() === DAYS.join() ? EARTH : { n: q.n, at, len: at[q.n], key: 'y' + at.join() };
  }
  // 段の名前から分かる、地球の世界（MODERN は、別の世界にもありそうな言葉）と、別の世界
  const EARTHLY = /現代|現実|現世|地球|日本|東京|令和|平成|昭和|大正|明治|幕末|江戸|戦国|室町|鎌倉|平安|奈良/; const MODERN = /都会|学園|学校|会社/;
  const OTHERLY = /異世界|別世界|王国|帝国|王都|魔界|魔族|魔王|天界|神界|冥界|地獄|精霊|妖精|竜宮/;
  // 明治より前の元号（Unicode の CLDR にある、日本の暦のデータから）。「天保3年」は、名前のある暦でも、地球の年
  const OLD_ERAS = '・大化・白雉・白鳳・朱鳥・大宝・慶雲・和銅・霊亀・養老・神亀・天平・天平感宝・天平勝宝・天平宝字・天平神護・神護景雲・宝亀・天応・延暦・大同・弘仁・天長・承和・嘉祥・仁寿・斉衡・天安・貞観・元慶・仁和・寛平・昌泰・延喜・延長・承平・天慶・天暦・天徳・応和・康保・安和・天禄・天延・貞元・天元・永観・寛和・永延・永祚・正暦・長徳・長保・寛弘・長和・寛仁・治安・万寿・長元・長暦・長久・寛徳・永承・天喜・康平・治暦・延久・承保・承暦・永保・応徳・寛治・嘉保・永長・承徳・康和・長治・嘉承・天仁・天永・永久・元永・保安・天治・大治・天承・長承・保延・永治・康治・天養・久安・仁平・久寿・保元・平治・永暦・応保・長寛・永万・仁安・嘉応・承安・安元・治承・養和・寿永・元暦・文治・建久・正治・建仁・元久・建永・承元・建暦・建保・承久・貞応・元仁・嘉禄・安貞・寛喜・貞永・天福・文暦・嘉禎・暦仁・延応・仁治・寛元・宝治・建長・康元・正嘉・正元・文応・弘長・文永・建治・弘安・正応・永仁・正安・乾元・嘉元・徳治・延慶・応長・正和・文保・元応・元亨・正中・嘉暦・元徳・元弘・建武・延元・興国・正平・建徳・文中・天授・康暦・弘和・元中・至徳・嘉慶・康応・明徳・応永・正長・永享・嘉吉・文安・宝徳・享徳・康正・長禄・寛正・文正・応仁・文明・長享・延徳・明応・文亀・永正・大永・享禄・天文・弘治・永禄・元亀・天正・文禄・慶長・元和・寛永・正保・慶安・承応・明暦・万治・寛文・延宝・天和・貞享・元禄・宝永・正徳・享保・元文・寛保・延享・寛延・宝暦・明和・安永・天明・寛政・享和・文化・文政・天保・弘化・嘉永・安政・万延・文久・元治・慶応・';
  // 「4月」と書いてあるか。「三月後」「3か月後」のような長さは、数えない
  const MONTH = /(?:[0-9０-９]+|[〇零一二三四五六七八九十]+)[\s　]*月(?!間|後(?!半)|前(?!半)|のち|あと)/;
  /** 地球の年か：西暦・元号・紀元前（parseWhen で、暦の名前が '' になる）と、近ごろの年（「2026年」）。「312年」は、分からないので、数えない */
  const earthYear = (when, w) => !w.era && (w.y >= 1800 || w.y < 1 || /西暦|紀元|AD|BC|明治|大正|昭和|平成|令和/.test(when));
  /**
   * 段ごとの月日をまとめた「暦の帳面」。arrange などの months には、月の名前（世界観ルールの、暦の設定）か、これを渡す（続けて何度も使うときは、先に作っておくと速い）
   *   at(r, era)   … 段 r の、暦 era の月日 { n, at, len, key, show: 月を書くか, names: 書くときの月の名前, read: 読むときの月の名前, speed: 1年が、目盛りの何年（365日）にあたるか, day: 1日が、目盛りの何年にあたるか, why }
   *                  why … 'set' 本人が決めた、'same' 同じ暦の段（of）に合わせた、'earth' 地球の年、'wrote' 月が書いてある、'names' 世界観ルールに月の名前がある、'none' どれでもない（月は書かない）
   *   main(r)      … 段 r で、いちばん多く使っている暦の月日
   *   read(r, when) … その段の月日で、時期を読む（readTime）
   */
  function bookOf(events, rows, months) {
    if (months && months.isBook) return months;
    const names = (months || []).map((x) => String(x == null ? '' : x).trim()); const known = names.filter(Boolean).length;
    const set = Array.from({ length: Math.max(1, rows.length) }, (_, r) => calOf(rows[r])); const title = (r) => String((rows[r] && rows[r].name) || '');
    // どの段の、どの暦に、どんな時期が書いてあるか。名前のある暦は、段をまたいで1つに数える（同じ暦の月の数が、段によって変わらないように）
    const lanes = set.map(() => ({ eras: new Map(), loose: false })); const all = new Map(); // loose … 年のない「4月の祭り」
    const tell = (map, era, r, o) => { if (!map.has(era)) map.set(era, { n: 0, earth: 0, most: 0, wrote: false, rows: new Set() }); const e = map.get(era); e.n++; e.earth += o.earth; e.most = Math.max(e.most, o.month); e.wrote = e.wrote || o.wrote; e.rows.add(r); };
    (events || []).forEach((t) => {
      const r = rowIndex(rows, t); const when = String(t.when || ''); const { w } = readTime(when, []); const rest = w ? when.slice(when.indexOf('年') + 1) : when;
      const digit = MONTH.test(when); const wrote = digit || names.some((x) => x && (w || x.length > 1) && rest.includes(x));
      if (!w) { if (wrote) lanes[r].loose = true; return; }
      const o = { wrote, month: digit ? w.m : 0, earth: earthYear(when, w) ? 1 : 0 }; tell(lanes[r].eras, w.era, r, o); if (w.era) tell(all, w.era, r, o);
    });
    const from = new Map(); set.forEach((q, r) => { if (q) lanes[r].eras.forEach((_, era) => { if (era && !from.has(era)) from.set(era, r); }); }); // 名前のある暦 → 月日を決めてある段
    const made = new Map(); const mains = []; const kept = new Map(); const base = baseRow(rows);
    const plain = (sp) => !sp.key && sp.n === 12;
    const rate = (r, sp) => {
      const q = paceOf(rows[r]); if (!q) return plain(sp) ? 1 : sp.len / 365;
      const b = base >= 0 ? main(base) : EARTH; return plain(sp) && plain(b) ? speedOf(rows[r]) : (((q.base * daysIn(b, q.baseUnit)) / (q.own * daysIn(sp, q.ownUnit))) * sp.len) / 365;
    };
    const fixed = (q) => (q.kind === 'own' ? Object.assign({}, yearOf(q), { show: true, names: q.names || [], read: q.names || names, why: 'set' }) : Object.assign({}, EARTH, { show: q.kind !== 'none', names: [], read: names, why: 'set' }));
    /** 別の世界の暦か（名前のある暦は、昔の元号でも、地球の段だけで使っているのでもないとき。名前のない年は、段の名前と、年の大きさから） */
    const foreign = (r, era) => {
      const e = (era ? all : lanes[r].eras).get(era); const earthly = (k) => EARTHLY.test(title(k)) && !OTHERLY.test(title(k));
      return era ? !OLD_ERAS.includes(`・${era}・`) && !(e ? [...e.rows] : [r]).every(earthly) : OTHERLY.test(title(r)) || (!EARTHLY.test(title(r)) && !MODERN.test(title(r)) && !!e && e.earth * 2 < e.n);
    };
    const mixed = known > 0 && lanes.some((L, r) => [...L.eras.keys()].some((era) => foreign(r, era))); // 月の名前は、別の世界があれば、その世界のもの
    const guess = (r, era) => {
      const e = (era ? all : lanes[r].eras).get(era); const other = foreign(r, era); const wrote = lanes[r].loose || (!!e && e.wrote); const most = e ? e.most : 0;
      // 月の数：月の名前の数（4つより少なければ、まだ全部は決めていないとみなす）か、書いてある、いちばん大きい月
      return Object.assign({}, evenly(!other ? 12 : known >= 4 && names.length >= most ? names.length : Math.max(12, most)), { show: wrote || !other || known > 0, names: other || (era && !mixed && names.length === 12) ? names : [], read: names, why: !other ? 'earth' : wrote ? 'wrote' : known ? 'names' : 'none' });
    };
    const at = (r, era) => {
      const id = `${r}|${era}`; let sp = made.get(id); if (sp) return sp;
      sp = set[r] ? fixed(set[r]) : era && from.has(era) ? Object.assign({}, at(from.get(era), era), { why: 'same', of: from.get(era) }) : guess(r, era);
      sp.speed = rate(r, sp); sp.day = sp.speed / sp.len; made.set(id, sp); return sp;
    };
    const main = (r) => mains[r] || (mains[r] = at(r, ([...lanes[r].eras].sort((p, q) => q[1].n - p[1].n)[0] || [''])[0]));
    const read = (r, when) => {
      const id = `${r}|${when}`; let o = kept.get(id); if (o) return o;
      o = readTime(when, []); if (o.w) { const sp = at(r, o.w.era); if (sp.read.length || sp.n !== 12) o = readTime(when, sp.read, sp.n); }
      kept.set(id, o); return o;
    };
    return { isBook: true, at, main, read };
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

  // ───── 出来事の種類（丸の色と形） ─────
  // 丸の中に字を書かない代わりに、色と形で見分ける。並べ方には使わない
  // 色の値は css/app.css の --kind-…（明るい・暗い・セピア）。たがいに、段の色とも、まとまった丸の紫とも見分けられるように、離れ方を計算して選んだ（赤と緑が見分けにくい人の見え方でも。tests/timeline.test.js）
  // 似て見える色どうしでも、形で見分けられるように、色だけの種類は、はじめからは作らない（WCAG 2.2「1.4.1 色の使用」）
  const KIND_COLORS = [['red', '赤'], ['orange', 'だいだい'], ['green', '緑'], ['sky', '水色'], ['blue', '青'], ['pink', '桃'], ['gray', '灰'], ['', '段と同じ色']];
  // [名前, 呼び名, 形]。まん中が 0 で、半径 12 の丸と同じくらいの大きさ。横へは 13 まで（となりの丸にかからないように）
  const KIND_SHAPES = [
    ['round', '丸', 'M-11 0A11 11 0 1 1 11 0A11 11 0 1 1 -11 0Z'],
    ['square', '四角', 'M-9.4 -9.4H9.4V9.4H-9.4Z'],
    ['diamond', 'ひし形', 'M0 -12.6L12.2 0L0 12.6L-12.2 0Z'],
    ['tri', '三角', 'M0 -11.6L12 9.2H-12Z'],
    ['star', '星', 'M0 -12.4L3.6 -4.3L12.7 -3.5L5.9 2.4L7.8 11.3L0 6.7L-7.8 11.3L-5.9 2.4L-12.7 -3.5L-3.6 -4.3Z'],
    ['heart', 'ハート', 'M0 11.2C-4.4 7.4 -12 3 -12 -3.6C-12 -7.8 -9 -10.2 -6 -10.2C-3.4 -10.2 -1.2 -8.6 0 -6.4C1.2 -8.6 3.4 -10.2 6 -10.2C9 -10.2 12 -7.8 12 -3.6C12 3 4.4 7.4 0 11.2Z'],
    ['flower', '花', 'M3.9 -5.3A5.1 5.1 0 1 1 6.3 2A5.1 5.1 0 1 1 0 6.6A5.1 5.1 0 1 1 -6.3 2A5.1 5.1 0 1 1 -3.9 -5.3A5.1 5.1 0 1 1 3.9 -5.3Z'],
    ['burst', 'ギザギザ', 'M0 -12.4L2.9 -7L8.8 -8.8L7 -2.9L12.4 0L7 2.9L8.8 8.8L2.9 7L0 12.4L-2.9 7L-8.8 8.8L-7 2.9L-12.4 0L-7 -2.9L-8.8 -8.8L-2.9 -7Z'],
    ['shield', '盾', 'M0 -11.8L10 -8.6V-0.6C10 5.6 5.6 9.6 0 12C-5.6 9.6 -10 5.6 -10 -0.6V-8.6Z'],
    ['drop', 'しずく', 'M0 -12.6C3.6 -7 9.2 -2.2 9.2 3.4A9.2 8.6 0 0 1 -9.2 3.4C-9.2 -2.2 -3.6 -7 0 -12.6Z'],
    ['cross', '十字', 'M-4.2 -11.4H4.2V-4.2H11.4V4.2H4.2V11.4H-4.2V4.2H-11.4V-4.2H-4.2Z'],
    ['moon', '月', 'M3.2 -11.2A11.6 11.6 0 1 0 11.2 4.4A9.4 9.4 0 0 1 3.2 -11.2Z'],
  ];
  // line … 中を塗らずに、ふちだけ（「重要」より目立たせたくない種類に）
  const DEFAULT_KINDS = [{ id: 'major', name: '重要', color: 'red', shape: 'star' }, { id: 'minor', name: '些細な事', color: 'gray', shape: 'diamond', line: true }];
  // 種類を足すときの例
  const KIND_EXAMPLES = [
    { name: '伏線', color: 'sky', shape: 'square' }, { name: '戦い', color: 'orange', shape: 'burst' }, { name: '出会い', color: 'pink', shape: 'heart' },
    { name: '別れ', color: 'blue', shape: 'drop' }, { name: '旅', color: 'green', shape: 'tri' }, { name: '秘密', color: '', shape: 'moon' },
  ];
  const KIND_NAME = 20; // 名前の長さ（字）
  const PLAIN_KIND = 'ふつう'; // 種類を決めていない出来事の呼び名（丸は、段の色の輪）
  const kindsOf = (p) => (p && Array.isArray(p.timelineKinds) ? p.timelineKinds : DEFAULT_KINDS);
  const kindOf = (kinds, t) => (t && t.kind && kinds.find((k) => k.id === t.kind)) || null;
  const kindName = (k) => (k ? String(k.name || '').trim() || '名前なし' : PLAIN_KIND);
  /** 保存してある種類を、正しい形だけにする（知らない色は段と同じ色に、知らない形は丸に）。newId … id が無い・重なっているときに付ける */
  function cleanKinds(list, okId, newId) {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).filter((k) => k && typeof k === 'object').slice(0, 40).map((k) => {
      const id = okId(k.id) && !seen.has(k.id) ? k.id : newId(); seen.add(id);
      const out = { id, name: (typeof k.name === 'string' || typeof k.name === 'number' ? String(k.name) : '').slice(0, KIND_NAME), color: KIND_COLORS.some((c) => c[0] === k.color) ? k.color : '', shape: KIND_SHAPES.some((c) => c[0] === k.shape) ? k.shape : 'round' };
      if (k.line === true) out.line = true;
      return out;
    });
  }
  /** 新しく足す種類の、色と形：まだ使っていない色と形から（使いきったら、いちばん少ないもの。ただし、同じ組にはしない） */
  function freshLook(kinds) {
    const used = (key, v) => kinds.filter((k) => k[key] === v).length; const same = (c, s) => kinds.some((k) => k.color === c && k.shape === s);
    const colors = KIND_COLORS.map((c) => c[0]); const shapes = KIND_SHAPES.map((c) => c[0]).filter((s) => s !== 'round'); let best = null;
    shapes.forEach((shape, i) => colors.forEach((color, j) => { const n = (same(color, shape) ? 1000 : 0) + (used('shape', shape) + used('color', color)) * 10 + (color ? 0 : 5) + i * 0.1 + j * 0.01; if (!best || n < best.n) best = { n, color, shape }; }));
    return { color: best.color, shape: best.shape };
  }

  // ───── 段の表の線（ものさし） ─────
  // 線の長さが、時間の長さ。どの段も同じものさしを使うので、「16年後」は「15年後」より、ちょうど1年分だけ長い。
  // 長さをそのままにできないのは、次の2つだけ：
  // ・近すぎて丸が重なる所（「3日後」など）は、丸がくっつかない間まで広げる。広げた所でも、長い間ほど少し長くして、「3日」と「3年」が同じ長さにならないようにする
  // ・ほかの間とくらべて、飛びぬけて長い所（300年など）は、途中を切って短くする（切った所には、画面でしるしを付ける）
  // unit … ふつうの大きさ（1倍）のときに、この作品でよくある間を、何 px にするか。これで、1年の長さを決める
  // 丸の大きさは、どの丸も同じ。年表を小さくしたときは、たくさん入るように、全部の丸が、そろって少し小さくなる（ballAt）
  // 大きさで、見せ方が変わる（merged・daily）：
  // ・標準より小さくしていくと、近い出来事が、1週間・1か月の丸にまとまる（いつかが、はっきり分かるものだけ。出来事は減らさず、押せば中が見られる）
  // ・標準より大きくしていくと、伸びるのは1年の長さだけ。長い間は、まん中を縮めたまま、両側を本当の長さで見せる。1日が丸1つ分の長さになったら、書いていない日にも丸を置く
  const LINE = {
    long: 2.1, // いちばん長い間（飛びぬけたものは除く）は、unit の何倍までにするか
    cut: 2.4, // unit の何倍より長くなったら、途中を切るか
    apart: 5.5, // 次に長い間の何倍を超えたら、「飛びぬけて長い」とみなすか
    ball: 24, // 丸の大きさ（直径。px）。指で押せて、形の違いも分かる大きさ（WCAG 2.2「2.5.8 押す所の大きさ」の 24px）
    dot: 18, // 同じ段の、続いた丸のまん中からまん中までの、いちばん短い長さ（px。1倍のとき。標準では、その2倍くらい）
  };
  const ZOOM = { min: 0.03, start: 3, step: 1.25 }; // 大きさ（ふつうの何倍か）。start … 標準（開いた最初の大きさ）。ここから、大きくも小さくもできる
  // まとまり [何日までか, どれだけはっきり分かっている間だけか（2 … 日まで、1 … 月まで）, 標準の何倍より小さくしたら, 何日分が丸1つより狭くなったら]。1週間・1か月の順
  const BUNCH = [[7, 2, 0.85, 7], [31, 1, 0.55, 30.4]];
  // 1日ずつの丸（日の数と px）：plain … 標準の大きさでは、1日を、これより長くしない、from … 1日がこの長さになったら置く、most … いちばん大きくしたとき、side … 長い間の、出来事のあと・前に見せる日、all … この日数までの間は、全部の日を見せる
  const DAY = { plain: 36, from: 36, most: 48, side: 8, all: 31 };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  /** 大きさ z のときの、丸の大きさ（px）。std … 標準の大きさ。標準の3分の1（ふつうの大きさ）より小さくしていくと、少しずつ小さくなる（いちばん小さくて3分の2） */
  const ballAt = (z, std, ball) => (ball || LINE.ball) * clamp((std ? (z * ZOOM.start) / std : z) ** 0.25, 2 / 3, 1);
  const touch = (ball) => 1.375 * ball - 4; // 丸と丸のまん中どうしの間が、これより短くはならない（すき間は、大きい丸で 5px、小さい丸で 2px）
  /** 広げた所で、長い間ほど少しだけ広くする分（px。1倍のとき）。y … 間の年の数（分からなければ null） */
  function longer(y) {
    const k = y == null ? 0.5 : clamp(Math.log(Math.max(y, 3 / 365) / (3 / 365)) / Math.log(365 / 3), 0, 1);
    return 8 * k + (y > 1 ? Math.min(8, 4 * Math.log10(y)) : 0);
  }
  /**
   * 並べた結果（arrange）を、長さの計算に使う形にする。
   *   cols … 列ごと { t: 時刻（もとになる段の年の数。分からなければ null）, g: 比べられるまとまり, band: 「同じ時期」の列か, q: 何番目の時期か, lanes: 出来事のある段 }
   *   hops … 同じ段の、続いた2つの丸 { r, from, to, y: もとになる段の年でどれだけ, own: その段の年でどれだけ }（分からなければ null）
   *   rules … 段ごとの、目もりを付けられる所 { parts: [{ from, to, a, b }], first, last }（from 列から to 列まで。その段の年の数で a から b）。年の書いてある出来事がない段は null
   *   seq  … 段ごとの、出来事の並び [{ k: 列, d: 前の出来事から何日か（その段の日の数。分からなければ null）, sure: その間が、どれだけはっきりしているか（2 … 日まで、1 … 月まで、0 … それより粗い）, w: その出来事の時期の細かさ（その段の年の数。前の出来事から数えるときは、数える元の細かさ。読めなければ Infinity） }]
   *   ruleOf(cols) … 別の列の並びでの rules、years … 段ごとの、年の数え方（arrange の yearsIn）
   *   speed … 段ごとの、1年が目盛りの何年か、day … 段ごとの、1日が目盛りの何年か、own … 段ごとの、おもな月日
   */
  function axis(a, rows) {
    const cols = []; const later = []; const B = a.book; const own = rows.map((_, r) => B.main(r)); // own … 段ごとの、おもな月日
    a.periods.forEach((q, n) => { for (let k = 0; k < q.w; k++) { cols[q.x + k] = { t: null, g: -1, soft: false, band: q.same, q: n, lanes: [] }; later[q.x + k] = []; } q.items.forEach((m) => { cols[m.x].lanes.push(m.r); later[m.x][m.r] = laterBy(m.t.when, B.main(m.r)); }); });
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
    const speed = own.map((sp) => sp.speed); const day = own.map((sp) => sp.day);
    // 年の分からない出来事のあとの「3日後」「2年後」は、その出来事を 0 として数える（いつかは分からなくても、間の長さは分かるので）
    const seen = []; cols.forEach((c, k) => c.lanes.forEach((r) => {
      const p = seen[r]; seen[r] = k; if (c.t != null || p == null || later[k][r] == null) return;
      if (cols[p].t == null) cols.forEach((o) => { if (o.q === cols[p].q) Object.assign(o, { t: 0, g: 'v' + p }); });
      Object.assign(c, { t: cols[p].t + later[k][r] * speed[r], g: cols[p].g, soft: true });
    }));
    cols.forEach((c) => { if (c.t == null) return; if (c.soft && last.has(c.g)) c.t = Math.max(c.t, last.get(c.g)); last.set(c.g, c.t); });
    const hops = []; const prev = [];
    cols.forEach((c, k) => c.lanes.forEach((r) => {
      const p = prev[r]; prev[r] = k;
      if (p == null) return;
      const y = c.t != null && cols[p].t != null && cols[p].g === c.g ? c.t - cols[p].t : later[k][r] == null ? null : later[k][r] * speed[r];
      hops.push({ r, from: p, to: k, y, own: y == null ? null : y / speed[r] });
    }));
    // どれだけ細かく分かっているか。「3日後」のような出来事は、数える元の出来事と同じ
    const into = new Map(hops.map((o) => [o.r + '|' + o.to, o])); const seq = rows.map(() => []);
    a.periods.forEach((q) => q.items.forEach(({ t, r, x: k }) => {
      const o = into.get(r + '|' + k); const was = seq[r][seq[r].length - 1]; const on = a.on(t); const rel = !on && was && later[k][r] != null ? laterSure(t.when) : null;
      const { n, len } = own[r]; const w = on ? on.w / speed[r] : rel != null ? Math.max(was.w, [1, 1 / n, 1 / len][rel]) : Infinity;
      const both = (was ? Math.max(was.w, w) : Infinity) * len; // 日の数
      seq[r].push({ k, d: o && o.own != null ? o.own * len : null, sure: !o || o.own == null ? 0 : rel != null ? rel : both <= 1.01 ? 2 : both < 47.5 ? 1 : 0, w });
    }));
    // 日まで分かっている列：日付のある出来事の列（「同じ時期」で結んだ相手の日付でもよい）と、そこから「3日後」のように数えた出来事の列
    cols.forEach((c, k) => { c.fine = c.lanes.some((r) => { const i = seq[r].findIndex((o) => o.k === k); const o = seq[r][i]; return o.w * own[r].len <= 1.01 || (i > 0 && o.sure === 2 && cols[seq[r][i - 1].k].fine); }); });
    const years = rows.map((_, r) => a.yearsIn(r));
    const ruleOf = (cols) => years.map((y) => {
      if (!y) return null;
      const ks = cols.map((c, k) => k).filter((k) => cols[k].t != null && cols[k].g === y.g);
      if (!ks.length) return null;
      const part = (from, to) => { const [ta, tb] = [cols[from].t, cols[to].t]; const c = y.cal(ta); return { from, to, c, a: y.at(c, ta), b: y.at(c, tb) }; };
      return { first: part(ks[0], ks[0]), last: part(ks[ks.length - 1], ks[ks.length - 1]), parts: ks.slice(1).map((k, n) => part(ks[n], k)), style: y.style };
    });
    return { cols, hops, rules: ruleOf(cols), ruleOf, years, seq, speed, day, own, plain: rows.map((r) => !paceOf(r)) };
  }

  const NEAR_DAY = 0.02; // 日の数を整数にするときに、計算のずれを見こむ分（日）
  /** 段 r の出来事 o（seq の1つ）が、その段の暦で何日目か { cal, day, t0: その日の初めの時刻 }。日まで書いていないか、月日を書かない世界なら null */
  function dayAt(ax, r, o) {
    const c = ax.cols[o.k]; const y = ax.years[r]; if (!y || c.t == null || c.g !== y.g || o.w * ax.own[r].len > 1.01) return null;
    const cal = y.cal(c.t); if (!y.style(cal).show) return null; const v = y.at(cal, c.t) * cal.len; const day = Math.floor(v + NEAR_DAY); return { cal, day, t0: c.t - Math.max(0, v - day) * ax.day[r] };
  }
  /** 段 r の、列 k の出来事の日付 { c: 暦, y, m, d, sp: その段の月日 }。「3日後」も、数える元の日付が分かれば出す。分からなければ null */
  function dateOf(ax, r, k) { const o = ax.seq[r].find((q) => q.k === k); const q = o && dayAt(ax, r, o); return q ? ax.years[r].date(q.cal, q.day) : null; }

  // ───── 小さくしたとき：近い出来事を、1週間・1か月の丸にまとめる ─────
  /**
   * 段の出来事の並び（seq）を、まとまりに分ける。level … 1 なら1週間まで、2 なら1か月まで
   * 近いものどうしから順にまとめる。先に1週間のまとまりを作り、それを合わせて1か月にするので、大きさを変えても、まとまりが組み直されない
   * まとめないもの：間がはっきり分からない出来事・「同じ時期」の帯2つ（帯は、どれも見えたままにする）
   * 戻り値：[{ a: 何番目から, b: 何番目まで, days: 端から端までの日の数 }]（1つだけのものも入る）
   */
  function bunches(list, level, bandAt) {
    let out = list.map((o, i) => ({ a: i, b: i, days: 0, band: bandAt(o.k) ? 1 : 0 }));
    BUNCH.slice(0, level).forEach(([most, sure]) => {
      const gap = (i) => list[out[i].a]; const fits = (i) => gap(i).d != null && gap(i).sure >= sure && out[i - 1].band + out[i].band < 2 && out[i - 1].days + gap(i).d + out[i].days <= most + 0.05;
      for (;;) {
        let best = 0; for (let i = 1; i < out.length; i++) if (fits(i) && (!best || gap(i).d < gap(best).d - 1e-9)) best = i;
        if (!best) return;
        const [p, q] = [out[best - 1], out[best]]; out.splice(best - 1, 2, { a: p.a, b: q.b, days: p.days + gap(best).d + q.days, band: p.band + q.band });
      }
    });
    return out;
  }
  /**
   * まとめたあとの軸。levels … 段ごとの level（0 … まとめない）
   * 戻り値：{ ax: lay に渡す軸, at: もとの列 → この軸の列, groups: まとまり [{ r, k: 丸を置くもとの列, ks: 中の出来事のもとの列, days, kind: 1（1週間）か 2（1か月） }] }。まとまるものがなければ null
   * 丸は、いちばん前の出来事の所に置く（「同じ時期」の出来事が入っていれば、帯の所に）
   */
  function merged(ax, levels) {
    const groups = []; const gone = new Set(); const id = (r, k) => r + '|' + k;
    ax.seq.forEach((list, r) => { if (levels[r]) bunches(list, levels[r], (k) => ax.cols[k].band).forEach((b) => {
      if (b.a === b.b) return;
      const some = list.slice(b.a, b.b + 1); const k = (some.find((o) => ax.cols[o.k].band) || some[0]).k;
      groups.push({ r, k, ks: some.map((o) => o.k), days: b.days, kind: b.days > BUNCH[0][0] + 0.05 || some.slice(1).some((o) => o.sure < BUNCH[0][1]) ? 2 : 1 });
      some.forEach((o) => { if (o.k !== k) gone.add(id(r, o.k)); });
    }); });
    if (!groups.length) return null;
    const cols = []; const at = [];
    ax.cols.forEach((c, k) => { const lanes = c.lanes.filter((r) => !gone.has(id(r, k))); if (lanes.length) cols.push(Object.assign({}, c, { lanes })); at[k] = Math.max(0, cols.length - 1); });
    const hops = [];
    ax.seq.forEach((list, r) => {
      let p = null; let sum = 0; // sum … 前の丸からの日の数（分からない間があれば null）
      list.forEach((o) => {
        sum = sum == null || o.d == null ? null : sum + o.d;
        if (gone.has(id(r, o.k))) return;
        if (p != null) {
          const [a, b] = [ax.cols[p], ax.cols[o.k]]; const y = a.t != null && b.t != null && a.g === b.g ? b.t - a.t : sum == null ? null : sum * ax.day[r];
          hops.push({ r, from: at[p], to: at[o.k], y, own: y == null ? null : y / ax.speed[r] });
        }
        p = o.k; sum = 0;
      });
    });
    return { ax: { cols, hops, rules: ax.ruleOf(cols), speed: ax.speed, day: ax.day, own: ax.own, plain: ax.plain }, at, groups };
  }

  // ───── 大きくしたとき：1日ずつ、丸を置く ─────
  /**
   * 書いていない日にも、列を作る。side … 段ごとの、長い間の、出来事のあと・前に何日ずつ見せるか（0 … この段では、1日ずつは見せない）
   * 日付の分かる段は、暦の日で。分からない段は、その出来事から何日後かで数える（「2026年」だけの出来事のあとも、「翌日」「2日後」…）
   * 戻り値：{ ax, at: もとの列 → この軸の列, days: 書いていない日 [{ r, k: この軸の列, prev・next: 前と次の出来事のもとの列（なければ -1）, n: 前の出来事から何日か（前がないか、数えられなければ null）, ago: 数えられないときの、次の出来事の何日前か, date: { c: 暦, y, m, d } か null, head: 続きのはじめ（長い間のあと）か }],
   *           num: 出来事の日（段と列 'r|k' ごと。{ y, m, d } か、日付のない出来事から数えて { n: 何日後 }。分からなければ null） }
   */
  function daily(ax, side) {
    const id = (r, k) => r + '|' + k; const near = NEAR_DAY;
    const cols = ax.cols.map((c, k) => Object.assign({}, c, { empty: [] }, c.t == null ? { t: 0, g: 'n' + k } : {})); const num = new Map();
    /** 出来事が、何日目か。frame … 数え方（同じなら、引き算で間の日の数が分かる）、v・day … 何日目か、t0 … その日の初め */
    const place = (r, o, was) => {
      const q = dayAt(ax, r, o); if (q) return Object.assign(q, { frame: 'c' });
      const c = cols[o.k]; const s = ax.day[r];
      if (was && was.frame !== 'c' && o.d != null && o.sure === 2) { const v = was.v + o.d; const day = Math.floor(v + near); return { frame: was.frame, v, day, t0: c.t - Math.max(0, v - day) * s }; }
      return { frame: 'e' + o.k, v: 0, day: 0, t0: c.t };
    };
    const want = new Map(); // まとまり → 書いていない日
    ax.seq.forEach((list, r) => {
      const K = side[r]; if (!K) return;
      const s = ax.day[r]; const at = []; list.forEach((o, i) => { at.push(place(r, o, at[i - 1])); });
      let end = null; // いちばん近い、左の日（続きのはじめを見分ける）
      const add = (i, g, t, n, day, cal, late) => { if (!want.has(g)) want.set(g, []); want.get(g).push({ r, g, t, n, prev: i < 0 ? -1 : list[i].k, next: i + 1 < list.length ? list[i + 1].k : -1, date: cal ? ax.years[r].date(cal, day) : null, head: end == null || day !== end + 1, late: !!late, ago: late || null }); end = day; };
      list.forEach((o, i) => {
        const p = at[i]; const c = cols[o.k]; const q = at[i + 1]; const e = q && cols[list[i + 1].k]; const cal = p.frame === 'c' ? p.cal : null;
        num.set(id(r, o.k), cal ? ax.years[r].date(cal, p.day) : p.day ? { n: p.day } : null);
        if (!i && cal) for (let n = K; n; n--) add(-1, c.g, p.t0 - n * s, null, p.day - n, cal, n);
        end = p.day;
        if (q && q.frame === p.frame && (!cal || q.cal === cal)) { // 間の日の数が、はっきり分かる
          const all = q.day - p.day; const step = all > 0 && e.g === c.g ? (q.t0 - p.t0) / all : s;
          for (let n = 1; n < all; n++) if (all <= DAY.all || n <= K || all - n <= K) add(i, c.g, p.t0 + n * step, n, p.day + n, cal);
          return;
        }
        const stop = e && e.g === c.g ? e.t - s / 2 : Infinity; let last = p.t0;
        for (let n = 1; n <= K && p.t0 + n * s < stop; n++) add(i, c.g, last = p.t0 + n * s, n, p.day + n, cal);
        if (q && q.frame === 'c') { end = null; for (let n = K; n; n--) { const t = q.t0 - n * s; if (e.g !== c.g || t > last + s / 2) add(i, e.g, t, null, q.day - n, q.cal, n); } }
      });
    });
    // どの列のあとに入れるか（at）。同じまとまりの中では時刻の順に、同じ段では前の出来事と次の出来事の間に。決まりが食い違って入れられない日は、見せない
    const slots = cols.map(() => []); const head = []; // head … いちばん前の列より、さらに前
    want.forEach((l, g) => {
      l.sort((a, b) => a.t - b.t); const ks = cols.map((c, k) => k).filter((k) => cols[k].g === g); let j = -1; let low = -1;
      const ok = l.filter((o) => {
        while (j + 1 < ks.length && cols[ks[j + 1]].t <= o.t + near * ax.day[o.r]) j++;
        o.lo = Math.max(o.prev, j < 0 ? -1 : ks[j], low); o.hi = Math.min(o.next < 0 ? cols.length - 1 : o.next - 1, j + 1 < ks.length ? ks[j + 1] - 1 : cols.length - 1); if (o.lo > o.hi) return false;
        low = o.lo; return true;
      });
      for (let i = ok.length - 1, top = cols.length; i >= 0; i--) { top = ok[i].late ? Math.min(ok[i].hi, top) : ok[i].lo; (top < 0 ? head : slots[top]).push(ok[i]); }
    });
    // 列の間の、日の並べ方：まとまりごとに時刻の順。同じ段では、前の出来事のあとの日が先
    const out = []; const at = []; const days = []; let q = -1;
    const fill = (l, had) => { // had … すぐ前の列（同じ時なら、いっしょに入れる）
      const groups = new Map(); l.reverse().sort((a, b) => a.t - b.t).forEach((o) => { if (!groups.has(o.g)) groups.set(o.g, []); groups.get(o.g).push(o); }); const lists = [...groups.values()]; const left = new Map(); l.forEach((o) => { if (!o.late) left.set(o.r, (left.get(o.r) || 0) + 1); });
      while (lists.some((x) => x.length)) {
        const free = lists.filter((x) => x.length && !(x[0].late && left.get(x[0].r))); const from = free.find((x) => !x[0].late) || free[0]; if (!from) { lists.find((x) => x.length).shift(); continue; }
        const o = from.shift(); if (!o.late) left.set(o.r, left.get(o.r) - 1);
        if (!had || had.g !== o.g || Math.abs(o.t - had.t) > near * ax.day[o.r] || had.lanes.includes(o.r)) out.push(had = { t: o.t, g: o.g, soft: false, band: false, q: q--, lanes: [], empty: [] });
        had.lanes.push(o.r); had.empty.push(o);
      }
    };
    fill(head, null); cols.forEach((c, k) => { at[k] = out.length; const mine = Object.assign({}, c, { lanes: c.lanes.slice() }); out.push(mine); fill(slots[k], mine); });
    const hops = []; const last = [];
    out.forEach((c, k) => {
      c.empty.forEach((o) => { o.k = k; days.push(o); });
      c.lanes.forEach((r) => {
        const p = last[r]; last[r] = k; if (p == null) return;
        const y = out[p].g === c.g ? c.t - out[p].t : null; hops.push({ r, from: p, to: k, y, own: y == null ? null : y / ax.speed[r] });
      });
    });
    return { ax: { cols: out, hops, rules: ax.ruleOf(out), speed: ax.speed, day: ax.day, own: ax.own, plain: ax.plain, days: side }, at, days, num };
  }
  /** ふつうの大きさのときの、1年の長さ（px）。よくある間（長いほうから3分の1くらいの所）を unit にし、いちばん長い間も、長くしすぎない */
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
   * 丸の場所を決める。z … ふつうの何倍か、opt … { unit: よくある間の長さ（1倍のとき）, wide: 丸の間を少し広く取る割合（パソコン）, ball: 丸の大きさ, std: 標準の大きさ（これより大きくすると、伸びるのは1年の長さだけ）, year: 1倍のときの1年の長さ（まとめた軸・1日ずつの軸では、もとの軸のもの） }
   * 戻り値：{ xs: 列ごとの場所（丸のまん中。最初の列が 0）, u: 1年の長さ, cuts: 途中を切った所 [{ from, to, x, soft: 両側は、本当の長さか }], end: いちばん右の丸, ball: 丸の大きさ, soft }
   */
  function lay(ax, z, opt) {
    const { cols, hops, days } = ax; const n = cols.length; const ball = ballAt(z, opt.std, opt.ball);
    const zz = opt.std ? Math.min(z, opt.std) : z; const far = !!opt.std && z > opt.std * (1 + 1e-9); const u = (opt.year || yearWidth(ax, opt.unit)) * z;
    const free = opt.unit * Math.max(zz / 4, 0.2); // いつか分からない出来事との間。長さに意味がないので、短く（画面では点線でつなぐ）
    const one = days ? Math.max(...ax.day.map((s, r) => (days[r] ? u * s : 0))) : 0; // 1日ずつ見せている段の、1日の長さ
    const full = LINE.cut * opt.unit * zz; const cap = days ? Math.min(full, 1.5 * one) : full;
    const into = cols.map(() => []); hops.forEach((o) => into[o.to].push(o));
    /** 同じ段の、前の丸との間に、少なくとも空ける長さ。1日ずつ見せているときは、どの日も同じ間 */
    const grow = (opt.wide || 1) * zz ** 0.6; const near = Math.max(touch(ball), LINE.dot * grow); const space = (o) => (days ? touch(ball) : near + longer(o.own) * grow);
    /** となりの列との間に、少なくとも空ける長さ：違う時期の丸が、縦にそろって見えない分。「同じ時期」の帯のとなりは、帯のふち（丸より 8px 外）にかからない分。日まで同じなら、縦にそろえる */
    const sameDay = (a, b) => a.fine && b.fine && a.g === b.g && Math.abs(a.t - b.t) < 1e-7;
    const beside = (a, b) => (a.q === b.q || sameDay(a, b) ? 0 : a.band && b.band ? ball + 20 : a.band || b.band ? ball + 11 : ball / 3);
    /** 長すぎる間（px）を、何 px に縮めるか。most … 切らない間の、いちばん長い長さ */
    const wave = days ? Math.max(1.15 * opt.unit, 1.2 * Math.min(one, full)) : 0; const blend = far ? Math.min(1, Math.log(z / opt.std) / Math.log(8)) : 0;
    const press = (px, most) => {
      if (days) return wave * (1 + 0.05 * Math.log(px / cap));
      if (!far) return most * (1.15 + 0.05 * Math.log(px / cap));
      // 標準より大きくしたとき：標準で切っていなかった間は、そこから少しずつしか伸びない。切っていた間は、だんだん同じ長さに近づける
      const soft = cap * (1 + 0.05 * Math.log(px / cap)); const px0 = (px * opt.std) / z; if (px0 <= cap) return soft;
      const shut = most * (1.15 + 0.05 * Math.log(px0 / cap)); return shut + Math.max(0, soft - shut) * blend;
    };
    /** 左の列から順に置く。切った間は、most より少し長くする */
    const put = (most) => {
      const xs = Array(n).fill(0); const cuts = []; const known = new Map(); let wait = [];
      /** k 番目の列の、いちばん左の場所。loose … いつか分からない出来事を、free だけ離して置く */
      const floor = (k, loose) => {
        if (!k) return 0;
        let low = xs[k - 1] + beside(cols[k - 1], cols[k]); into[k].forEach((o) => { low = Math.max(low, xs[o.from] + (loose ? Math.max(free, space(o)) : space(o))); });
        for (let c = k - 2; c >= 0 && xs[c] > low - ball - 20; c--) if (cols[c].band || cols[k].band) low = Math.max(low, xs[c] + beside(cols[c], cols[k])); // 1つ前の列が細くても、その前の帯にかからないように
        return low;
      };
      for (let k = 0; k < n; k++) {
        const c = cols[k];
        if (c.t == null) { wait.push(k); xs[k] = floor(k, !known.size); continue; }
        const p = known.get(c.g); const low = floor(k, p == null && !!k); let x = low;
        if (p != null) {
          const px = (c.t - cols[p].t) * u; const short = px > cap ? press(px, most) : px;
          x = Math.max(low, xs[p] + Math.min(px, short));
          // 間にある、いつか分からない出来事は、広がった分だけ、同じ割合で広げる
          const from = xs[p]; const grow = low > from ? (x - from) / (low - from) : 1;
          wait.forEach((i) => { if (i > p) xs[i] = from + (xs[i] - from) * grow; });
          if (short < px) cuts.push({ from: k - 1, to: k, soft: far && !days, hard: !days && (!far || (px * opt.std) / z > cap) });
        }
        xs[k] = x; known.set(c.g, k); wait = [];
      }
      wait.forEach((k) => { xs[k] = floor(k, true); }); // さいごの、いつか分からない出来事
      return { xs, cuts };
    };
    let most = 1.1 * opt.unit * Math.max(zz, 0.2); let at = put(most);
    // 切った間が、切っていない間より短く見えないように（「300年」が「200年」より短くならないように）
    if (at.cuts.some((o) => o.hard)) {
      const shut = cols.map(() => 0); at.cuts.forEach((o) => { if (o.hard) shut[o.to] = 1; }); shut.forEach((v, k) => { if (k) shut[k] += shut[k - 1]; });
      hops.forEach((o) => { const px = at.xs[o.to] - at.xs[o.from]; if (o.y != null && ax.plain[o.r] && shut[o.to] === shut[o.from] && px <= (far ? 1.6 : 1) * cap) most = Math.max(most, px); });
      at = put(most);
    }
    const { xs, cuts } = at; cuts.forEach((o) => { o.x = (xs[o.from] + xs[o.to]) / 2; });
    return { xs, u, cuts, end: n ? Math.max(...xs) : 0, ball, soft: far && !days };
  }
  /** 丸が全部、room（px）に入る大きさ（何倍か）。lo から hi まで。入りきらなければ lo */
  function fitZoom(ax, room, opt, lo, hi) { return fitIn((z) => lay(ax, z, opt).end <= room, lo, hi); }
  function fitIn(fits, lo, hi) {
    if (fits(hi)) return hi;
    if (!fits(lo)) return lo;
    let [a, b] = [lo, hi];
    for (let k = 0; k < 14; k++) { const m = (a + b) / 2; if (fits(m)) a = m; else b = m; }
    return a;
  }

  // ───── 大きさごとの見せ方 ─────
  /**
   * 大きさ（z）から、見せ方と丸の場所を決める入れ物。opt … { unit, wide, ball, room: 線を置ける幅, base: 標準の大きさを決めるときの幅（横画面で、縦のときと同じ大きさにする。なければ room）, day: 1日ずつの丸の決まり（DAY の一部を変えるとき） }
   *   std       … 標準の大きさ（開いた最初）、low・high … いちばん小さい・大きい大きさ。low は、出来事が全部、幅に入る大きさ。high は、1日が丸1つになる大きさ
   *   lay(z)    … lay の戻り値に、full: もとの列の場所、layer: 見せ方 { at: もとの列 → 列（同じなら null）, groups: まとまり, days: 書いていない日, num } を足したもの
   *   next(z, dir) … ＋（1）か −（-1）を押したときの、次の大きさ。dayZoom(r) … 段 r で、1日ずつ見る大きさ
   */
  function scales(ax, opt) {
    const D = Object.assign({}, DAY, opt.day); const year = yearWidth(ax, opt.unit); const all = ax.speed.map((_, r) => r); const some = all.filter((r) => ax.seq[r].length); const mine = some.length ? some : all;
    const dayPx = (z, r) => year * z * ax.day[r]; const zoomFor = (px, r) => px / (year * ax.day[r]);
    // ふつうの大きさ（1倍）：全体が（まとめずに）入って、せまくないなら、その大きさ。長い年表なら、よくある間が unit になる大きさ。標準は、その3倍
    const base0 = opt.base > 0 ? Math.min(opt.base, opt.room) : opt.room; const whole = base0 > 0 ? fitZoom(ax, base0, Object.assign({}, opt, { year, std: 0 }), ZOOM.min, 1.6) : 1; const usual = whole >= 0.7 ? whole : 1;
    // 何日かおきの年表では、1日を、丸1つ分くらいまでにする（1日より短い間が多いときは、そのまま）
    const fine = Math.max(...mine.map((r) => zoomFor(D.plain, r))); const daysApart = opt.unit / (year * Math.min(...mine.map((r) => ax.day[r]))); const std = daysApart >= 0.9 ? Math.min(usual * ZOOM.start, fine) : usual * ZOOM.start;
    const how = Object.assign({}, opt, { year, std });
    const base = { ax, at: null, key: '', groups: [], days: [], num: null }; const kept = new Map();
    const keep = (key, make) => { let l = kept.get(key); if (!l) { const o = make(); l = o ? Object.assign({ groups: [], days: [], num: null }, o, { key }) : base; kept.set(key, l); } return l; };
    const layer = (z) => {
      const side = all.map((r) => { const px = dayPx(z, r); return z > std * 1.001 && px >= D.from - 1e-6 && ax.seq[r].length ? clamp(Math.round((D.side * D.most) / px), 1, D.side) : 0; });
      if (side.some(Boolean)) return keep('d' + side.join(), () => daily(ax, side));
      const wide = touch(ballAt(z, std, opt.ball)); const level = all.map((r) => BUNCH.reduce((m, [, , k, n], i) => (z < k * std && n * dayPx(z, r) < wide ? i + 1 : m), 0));
      return level.some(Boolean) ? keep('m' + level.join(), () => merged(ax, level)) : base;
    };
    const lays = (z) => { const l = layer(z); const pos = lay(l.ax, z, how); return Object.assign(pos, { layer: l, full: l.at ? l.at.map((k) => pos.xs[k]) : pos.xs }); };
    // 全体が入る大きさ（標準の3分の1より小さく）：まとまり方が変わる所で分けて、大きいほうから調べる（まとまると、急にせまい幅に入るので）
    const hi = std / ZOOM.start;
    const turn = (r, i) => { const [, , k, n] = BUNCH[i]; let v = k * std; for (let j = 0; j < 12; j++) v = Math.min(k * std, zoomFor(touch(ballAt(v, std, opt.ball)) / n, r)); return v; }; // r 番目の段が、1週間（i＝0）・1か月（1）にまとまり始める大きさ
    const turns = [].concat(...all.map((r) => BUNCH.map((_, i) => turn(r, i)))).filter((v) => v > ZOOM.min && v < hi).sort((a, b) => b - a); const fits = (z) => lays(z).end <= opt.room;
    let low = opt.room > 0 ? null : hi; let top = hi; [...turns, ZOOM.min].forEach((v) => { if (low == null && v <= top && fits(v)) low = fitIn(fits, v, top); top = v * (1 - 1e-9); });
    const fit = low != null;
    if (!fit) { const least = lays(ZOOM.min).end * 1.1; low = fitIn((z) => lays(z).end <= least, ZOOM.min, hi); } // 丸が多くて、どうしても入らないとき：それ以上小さくしても、ほとんど短くならない所まで
    // 短い年表は、まとめなくても全部が入る。そのときも、近い出来事が1週間・1か月にまとまる所までは、小さくできるように。gather … まとまり方が変わる大きさ
    const whole0 = low; const gather = [];
    mine.forEach((r) => { let had = ''; BUNCH.forEach((_, i) => { const m = merged(ax, all.map((q) => (q === r ? i + 1 : 0))); const now = m ? m.groups.map((g) => g.ks.join()).join('/') : ''; if (now !== had) gather.push(turn(r, i) * (1 - 1e-6)); had = now; }); });
    low = Math.min(low, ...gather);
    const high = Math.max(1.3 * std, ...mine.map((r) => zoomFor(D.most, r)));
    // 標準より上で、＋ と − が止まる所：1年・1か月・1週間が、見やすい長さになる所と、1日ずつの丸になる所
    const alike = (r) => [ax.day[r], ax.own[r].len, ax.own[r].n].join(); const stops = mine.filter((r, i) => mine.findIndex((q) => alike(q) === alike(r)) === i).reduce((l, r) => { const { n, len } = ax.own[r]; return l.concat([[80 / len, 0], [(80 * n) / len, 0], [80 / 7, 0], [D.most, 1]].map(([px, main]) => ({ z: zoomFor(px, r), main }))); }, []).filter((o) => o.z > std * 1.12 && o.z < high * 0.999).concat({ z: high, main: 1 })
      .sort((a, b) => a.z - b.z).filter((o, i, l) => o.main || !l.some((q) => q !== o && q.z > o.z / 1.12 && q.z < o.z * 1.12 && (q.main || q.z > o.z))).map((o) => o.z);
    // 標準より下で止まる所：標準から step 倍ずつ小さくした所と、全体が入る大きさ。そこから先は、1週間・1か月にまとまる所（＋ でも − でも、同じ所を通る）
    const under = gather.concat(low).filter((v) => v < whole0 / 1.12).sort((a, b) => a - b).filter((v, i, l) => !i || v > l[i - 1] * 1.12); const steps = [whole0]; for (let v = std / ZOOM.step; v > whole0 * 1.1; v /= ZOOM.step) steps.splice(1, 0, v); under.push(...steps);
    const next = (z, dir) => {
      if (dir > 0 ? z < std * 0.999 : z <= std * 1.001) return dir > 0 ? under.find((v) => v > z * 1.08) || std : under.filter((v) => v < z / 1.08).pop() || low; // 1.08 … 指で変えた半端な大きさから、ほとんど変わらない所へは止まらない
      const { step } = ZOOM; const to = dir > 0 ? z * step : z / step;
      const stop = dir > 0 ? stops.find((v) => v > z * 1.02) || high : [std, ...stops].filter((v) => v < z * 0.98).pop() || std; const slow = stops.length < 2; // slow … 標準と、いちばん大きい大きさの間に、止まる所がない：少しずつ
      return dir > 0 ? (slow && to < stop / 1.12 ? to : stop) : slow && to > stop * 1.12 ? to : stop;
    };
    return { low, high, std, usual, stops, year, fit, layer, lay: lays, next, dayPx, dayZoom: (r) => clamp(zoomFor(D.most, r), std * 1.05, high) };
  }
  /** 続いた2つの列（k と k + 1）の間：{ gap, cut: 途中を切ってあるか, L・R: 切ってあるとき、両側の、本当の長さの所（px）, T: 年の数（分からなければ null） } */
  function between(ax, pos, k) {
    const { layer, full, xs } = pos; const [a, b] = layer.at ? [layer.at[k], layer.at[k + 1]] : [k, k + 1]; const [p, q] = [ax.cols[k], ax.cols[k + 1]]; const gap = full[k + 1] - full[k];
    const T = p.t != null && q.t != null && p.g === q.g ? q.t - p.t : null; const cuts = pos.cuts.filter((c) => c.from >= a && c.to <= b); if (!cuts.length) return { gap, cut: false, L: 0, R: 0, T };
    const [c, e] = [cuts[0], cuts[cuts.length - 1]]; const half = (o) => (o.soft ? (xs[o.to] - xs[o.from]) / 2 : 0);
    return { gap, cut: true, L: xs[c.from] + half(c) - full[k], R: full[k + 1] - xs[e.to] + half(e), T };
  }
  /**
   * 横の場所 px（最初の列を 0 とする）が、どこか。大きさを変えたあとの同じ所を、pxOf で出す（指で広げている所が、指の下から動かないように）
   * 戻り値：{ k: すぐ左の列, all・l・m・r: 切っていない間での割合・切ってある間の左側（年）・まん中での割合・右側（年） }、両端の外なら { k, out: px, y: 年 }
   */
  function placeAt(ax, pos, px) {
    const xs = pos.full; const n = xs.length; if (!n) return null;
    let k = -1; while (k < n - 1 && xs[k + 1] <= px) k++;
    if (k < 0 || k === n - 1) { const i = Math.max(0, k); return { k: i, out: px - xs[i], y: pos.soft || pos.layer.days.length ? (px - xs[i]) / pos.u : null }; }
    const { gap, cut, L, R, T } = between(ax, pos, k); const d = px - xs[k];
    if (!cut) return { k, all: gap ? d / gap : 0, T };
    return d <= L ? { k, l: d / pos.u } : gap - d <= R ? { k, r: (gap - d) / pos.u } : { k, m: (d - L) / (gap - L - R), l: L / pos.u, r: R / pos.u };
  }
  function pxOf(ax, pos, at) {
    const xs = pos.full; const n = xs.length; const k = Math.min(at.k, n - 1); const { u } = pos;
    if (at.out != null || k === n - 1) return xs[k] + (at.y != null ? at.y * u : at.out || 0);
    const { gap, cut, L, R, T } = between(ax, pos, k); const mid = (f) => xs[k] + L + f * (gap - L - R);
    if (at.all != null) { // もとは、切っていない間
      const y = at.all * T; if (!cut || T == null) return xs[k] + at.all * gap;
      return y * u <= L ? xs[k] + y * u : (T - y) * u <= R ? xs[k] + gap - (T - y) * u : mid((y * u - L) / (T * u - L - R));
    }
    const l = cut ? Math.min(at.l * u, L) : T > 0 ? (gap * at.l) / T : Math.min(at.l * u, gap / 2); const r = cut ? Math.min(at.r * u, R) : T > 0 ? (gap * at.r) / T : Math.min(at.r * u, gap / 2);
    return at.m != null ? (cut ? mid(at.m) : xs[k] + l + at.m * (gap - l - r)) : at.l != null ? xs[k] + l : xs[k] + gap - r;
  }
  // 目もり … [間（年）, 呼び名, 数を書いてよい間（目もり何本ごとか）]。1年より短い目もりは、その世界の月日で（finer）
  const TICKS = [
    [1, '1年', [1, 2, 5, 10, 20, 50]], [5, '5年', [1, 2, 4, 10, 20]], [10, '10年', [1, 2, 5, 10, 20]], [50, '50年', [1, 2, 4, 10, 20]],
    [100, '100年', [1, 2, 5, 10, 20]], [500, '500年', [1, 2, 4, 10, 20]], [1000, '1000年', [1, 2, 5, 10, 20]], [10000, '1万年', [1, 2, 5, 10, 20, 50, 100, 1000, 10000]],
  ];
  const TICK = { least: 4.5, number: 46, letter: 12 }; // 目もりの間と、数を書く間の、いちばん短い長さ・月の名前の1字の幅（px）
  /** 1年より短い目もり。月のある世界は、1日と1か月（月の初めに）。月のない世界は、1日と、1年を4つに分けた所 */
  const finer = (sp) => {
    if (!sp.show) return [[1 / sp.len, '1日', [1], 'd'], [1 / 4, '1年の4分の1', [4, 8, 20, 40], 'q']];
    const { n } = sp; const by = (list) => list.filter((k) => k < n && n % k === 0); const some = n === 12 ? [3, 6] : n > 8 ? by([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) : by([1, 2, 3, 4]); // 数を書く月は、1年を同じ数ずつに分ける所。分けられない数（13か月など）なら、3か月・6か月ごと
    return [[1 / sp.len, '1日', [1, 5, 10], 'd'], [1 / n, '1か月', (some.length || n <= 8 ? some : [3, 6]).concat([1, 2, 5, 10].map((k) => k * n)), 'm']];
  };
  /** その段の1年が、画面で何 px か。時間の進み方が違う段は、丸の間を広げてあるので、よくある間から数える */
  function pace(ax, pos, r) {
    const v = pos.u * ax.speed[r]; if (pos.soft) return v;
    const mine = ax.plain[r] ? [] : ax.hops.filter((o) => o.r === r && o.own > 0); const far = mine.filter((o) => o.own >= 0.98); // 1年に満たない間は、丸がくっつかないように、とても広げてあるので、数えない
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
   * 丸の間が広がっている所では、目もりの間も同じだけ広がる（だから、数えれば、いつも正しい）。途中を切った所と、いつか分からない所には付けない（標準より大きくしているときは、切った所の両側にも、本当の長さで付ける）
   * 1日ずつの丸がある段には、付けない（丸が、1日の目もりになる）
   */
  function ticksOf(ax, pos, r, ends, lo, hi) {
    const rule = ax.rules[r]; if (!rule) return null;
    if (ax.days && ax.days[r]) return { name: '', list: [] };
    const v = pace(ax, pos, r); const mine = ax.own[r]; const word = Math.max(0, ...mine.names.map((x) => x.length)) * TICK.letter; // word … いちばん長い、月の名前の幅
    const [step, name, sets, kind] = finer(mine).concat(TICKS).find((o) => o[0] * v >= TICK.least * (o[3] === 'q' ? 3 : 1)) || TICKS[TICKS.length - 1]; // 4つに分けた目もりは、月のある段が1か月の目もりになるのと、同じころから
    const every = sets.find((n) => n * step * v >= Math.max(TICK.number, kind === 'm' && word ? word + 10 : 0)) || sets[sets.length - 1]; const short = !!word && every * step * v < word + 2.6 * TICK.letter + 10;
    const list = []; const cut = new Map(pos.cuts.map((o) => [o.to, o])); const { first, last } = rule; const [x0, x1] = spanOf(ax, pos, r, ends);
    const start = first.a - Math.max(0, pos.xs[first.from] - x0) / v; // 段の、いちばん左の端の時期
    /** 月の名前を書かない「10日」でも、段でいちばん左の数なら、何月か分かるように名前を付ける（右の数と重ならないとき） */
    const lead = (c, d, i, sp) => c === first.c && Math.max(i - d + 1, i - every) / c.len < start - 1e-9 && every * step * v >= (((sp.names[dayOf(c, i / c.len).m - 1] || '').length + 5.2) / 2) * TICK.letter + 6;
    // a から b まで（右の端も入れる。左の端は、すぐ左から続いているときは、もう付いているので入れない）
    const mark = (c, a, b, xa, xb, fresh) => {
      const px = (xb - xa) / (b - a); const one = kind === 'd' ? 1 / c.len : kind === 'm' ? 1 / c.n : step; // px … 1年が何 px か
      if (!(b > a) || one * px < 3) return;
      const from = Math.max(a, a + (lo - xa) / px); const to = Math.min(b, a + (hi - xa) / px); const sp = rule.style(c);
      const put = (u, big, mid, text) => list.push({ x: xa + (u - a) * px, big, mid, text: big ? text : '' });
      if (kind === 'm') { // 月の初めに。1か月の長さは、月によって違ってもよい。次の年のすぐ手前の月には、数を書かない（字が重なるので）
        for (let y = Math.floor(from + 1e-7); y <= to + 1e-7; y++) for (let m = 1; m <= c.n; m++) {
          const u = y + c.at[m - 1] / c.len; if (u > to + 1e-7) break; if ((fresh ? u < from - 1e-7 : u <= from + 1e-7) || (m > 1 && !sp.show)) continue;
          const big = every > c.n ? m === 1 && y % Math.round(every / c.n) === 0 : (m - 1) % every === 0 && (m === 1 || c.n - m + 1 >= 0.6 * every); put(u, big, false, big && yearText(c, u, sp, 'm'));
        }
        return;
      }
      for (let i = fresh ? Math.ceil(from / one - 1e-6) : Math.floor(from / one + 1e-6) + 1; i <= to / one + 1e-6; i++) {
        if (kind !== 'd') { put(i * one, i % every === 0, step === 1 && i % 5 === 0, i % every ? '' : yearText(c, i * one, sp)); continue; }
        // 日の目もりの数は、1日・5日・10日…に（月の終わりの近くは、次の月の「1日」と重なるので書かない）。月のない世界では、年の初めにだけ
        const { d, left } = dayOf(c, i * one); if (!sp.show) { const k = i - Math.round(Math.floor(i * one + 1e-6) * c.len); put(i * one, !k, k % 10 === 0, k ? '' : yearText(c, i * one, sp)); continue; }
        const big = d === 1 || (d % every === 0 && (every === 1 || left >= 0.6 * every - 1e-9)); put(i * one, big, d % 5 === 0, big && yearText(c, i * one, sp, 'd', short && d > 1 && !lead(c, d, i, sp)));
      }
    };
    if (x0 < pos.xs[first.from]) mark(first.c, first.a - (pos.xs[first.from] - x0) / v, first.a, x0, pos.xs[first.from]);
    const fresh = (k) => cut.has(k) && !cut.get(k).soft; // すぐ左が切ってあって、まだ目もりが付いていない所
    rule.parts.forEach((o) => {
      const [xa, xb] = [pos.xs[o.from], pos.xs[o.to]]; const c = cut.get(o.to); if (!c) { mark(o.c, o.a, o.b, xa, xb, fresh(o.from)); return; }
      if (!c.soft) return;
      const side = (xb - pos.xs[c.from]) / 2 - 16; if (side < 8) return; // 16 … 切ったしるしのまわり
      if (c.from === o.from) mark(o.c, o.a, o.a + side / v, xa, xa + side, false);
      mark(o.c, o.b - side / v, o.b, xb - side, xb, true);
    });
    if (x1 > pos.xs[last.to]) mark(last.c, last.b, last.b + (x1 - pos.xs[last.to]) / v, pos.xs[last.to], x1, fresh(last.to));
    return { name, list };
  }
  /**
   * 橋の上の「15年後」の置き場所（「同じ時期」の見出しも、これで置く）。list … 左から順の [{ x: 橋のまん中, w: 字の幅, lim: 左右に何 px までずらせるか, p: 隠すときの惜しさ }]
   * opt … { gap: となりとの間, lo, hi: 置ける範囲 }。入りきらない字は置かない（丸を押せば、「前の出来事から15年後」と出る）
   * 戻り値：list と同じ順の、字のまん中の場所（px）か、null（置かない）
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
    // 左へ詰めた並びと、右へ詰めた並びの、まん中に置く。そのあと、動ける字は、橋のまん中へ寄せる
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
  /** 時期を読む。months … 月の名前、year … 1年の月の数（無ければ12）。key … 同じなら同じ時期（分からなければ ''）、w … 年の前後を比べられるとき（比べられなければ null） */
  function readTime(when, months, year) {
    const s = String(when || '').replace(/[\s　]+/g, '');
    const w = NS.WorldRules.parseWhen(when, months, year);
    if (!w) return { w: null, key: s && !VAGUE.test(s) ? '~' + s : '' };
    const rel = /[年月日](後|前)/.exec(s); // 「転生から3年後」は数えられる。「3年後」「10年前」は、いつからか分からない
    if (VAGUE_ERA.test(w.era) || (rel && !w.era)) return { w: null, key: '' };
    return { w: rel && rel[1] === '前' ? Object.assign({}, w, { y: -w.y }) : w, key: `${w.era}|${w.y}|${w.m}|${w.d}|${rel ? rel[1] : ''}` };
  }

  // 前の出来事から、どれだけあとか（年）。「その三日後」「翌日」のように、日付のない時期から読めるときだけ。分からなければ null
  const LATER = /(数|半|[0-9０-９〇零一二三四五六七八九十百千]+)(分|時間|日|週間?|[かヶカヵケ箇]?月|年)(?:間|ほど|くらい|ぐらい)?(?:後|のち|あと)/;
  const LATER_DAYS = { 分: 1 / 1440, 時間: 1 / 24, 日: 1, 週: 7, 週間: 7 };
  function laterBy(when, sp) {
    const { n: many, len } = sp && sp.len ? sp : EARTH; // sp … その世界の月日（1年の月の数と日数。無ければ、12か月・365日）
    const s = String(when || '').replace(/[\s　]+/g, '');
    const m = LATER.exec(s);
    if (m) { const n = m[1] === '数' ? 5 : m[1] === '半' ? 0.5 : NS.WorldRules.parseNum(m[1]); return n > 0 ? (n * (LATER_DAYS[m[2]] || (m[2] === '年' ? len : len / many))) / len : null; }
    return /翌日|翌朝|次の日|あくる日/.test(s) ? 1 / len : /同じ日|同日|その(日|夜|晩|夕方)/.test(s) ? 0.4 / len : /翌週|次の週/.test(s) ? 7 / len : /翌月|次の月/.test(s) ? 1 / many : /翌年|次の年|あくる年/.test(s) ? 1 : null;
  }
  /** その間が、どれだけはっきり書いてあるか（2 … 日まで、1 … 月まで、0 … それより粗い）。laterBy で読めるときだけに使う。「数日後」「3日ほど後」は、日まではっきりしているとは、みなさない */
  function laterSure(when) {
    const s = String(when || '').replace(/[\s　]+/g, ''); const m = LATER.exec(s); const day = (d) => (d <= 7.01 ? 2 : d < 32 ? 1 : 0);
    if (!m) return /翌週|次の週|翌月|次の月/.test(s) ? 1 : /翌年|次の年|あくる年/.test(s) ? 0 : 2;
    if (/年/.test(m[2])) return 0;
    const vague = m[1] === '数' || m[1] === '半' || /ほど|くらい|ぐらい/.test(m[0]) || /(約|およそ|だいたい)$/.test(s.slice(0, m.index)); if (/月/.test(m[2])) return m[1] === '数' ? 0 : 1;
    return vague ? Math.min(1, day(laterBy(when) * 365)) : 2;
  }
  /** 時期が「3日後」「翌日」だけの出来事なら、その言葉（矢印の上に書く）。「第3話の三日後」のように、ほかのものから数えるときは '' */
  const laterText = (when) => { const m = /^(?:その|それから|そこから|あれから|さらに)?((?:数|半|[0-9０-９〇零一二三四五六七八九十百千]+)(?:分|時間|日|週間?|[かヶカヵケ箇]?月|年)(?:間|ほど|くらい|ぐらい)?(?:後|のち|あと)|翌[日朝週月年]|次の[日週月年]|あくる[日年]|数日後)$/.exec(String(when || '').replace(/[\s　]+/g, '')); return m ? m[1] : ''; };

  // ───── 1日ずつの丸に、出来事を足す・消すときの、時期の書き方 ─────
  const DIGITS = '[0-9０-９]+|[〇零一二三四五六七八九十百千万]+';
  /** 数の書き方を、近くの時期に合わせる（半角・全角・漢数字・「二〇二六」のような並び） */
  const styleOf = (...texts) => { for (const t of texts) { const m = new RegExp(`(${DIGITS})\\s*(?=年|月|日|週|時|分|[かヶカヵケ箇])`).exec(String(t || '')); if (m) return /[0-9]/.test(m[1]) ? 'half' : /[０-９]/.test(m[1]) ? 'wide' : /〇|零/.test(m[1]) || (m[1].length > 1 && !/[十百千万]/.test(m[1])) ? 'row' : 'kanji'; } return 'half'; };
  const numIn = (n, style) => (style === 'kanji' ? NS.WorldRules.kanji(n) : style === 'row' ? String(n).replace(/\d/g, (c) => '〇一二三四五六七八九'[c]) : style === 'wide' ? String(n).replace(/\d/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xFEE0)) : String(n));
  /** 前の出来事から n 日後の書き方（「翌日」「2日後」）。like … 数の書き方を合わせる、近くの時期 */
  const laterWords = (n, ...like) => { const style = styleOf(...like); return n < 1 ? '同じ日' : n === 1 ? '翌日' : `${numIn(n, style === 'row' ? 'kanji' : style)}日後`; };
  /**
   * 「3日後」と書いてある出来事の、すぐ前に出来事が入った・すぐ前の出来事が消えたとき、日にちが変わらないように書き直す。by … 数える元が、何日あとに動いたか
   * 日の数がはっきり分かる書き方だけ。書き直せないものは null（「第3話の三日後」「数日後」「3か月後」など）
   */
  function shiftLater(when, by, ...like) {
    const s = String(when || '').replace(/[\s　]+/g, ''); const word = laterText(s); if (!word || laterSure(s) !== 2 || !by) return null;
    const d = laterBy(s) * 365; const left = Math.round(d) - by; if (Math.abs(d - Math.round(d)) > 0.02 || left < 1) return null;
    const text = laterWords(left, word, ...like); return s.slice(0, s.length - word.length) + (word === '翌朝' && left > 1 ? `${text}の朝` : text);
  }
  const REAL = [['明治', 1868, 1, 25], ['大正', 1912, 7, 30], ['昭和', 1926, 12, 25], ['平成', 1989, 1, 8], ['令和', 2019, 5, 1]]; // 元号の初めの日
  /** 日付 to（{ y, m, d }）を、近くの出来事の書き方（「令和8年4月9日」「王国暦三百十二年 霜月十日」など）に合わせて書く。読み直して、同じ日にならなければ null */
  function dateLike(like, to, months, year) {
    const { parseNum } = NS.WorldRules; const parse = (v) => NS.WorldRules.parseWhen(v, months, year); const text = String(like || '').trim(); const was = parse(text); const m = was && new RegExp(`^(.*?)(${DIGITS}|元)(\\s*年)([\\s　]*)(.*)$`, 's').exec(text); if (!m) return null;
    const same = (v) => { const w = parse(v); return w && w.era === was.era && w.y === to.y && w.m === to.m && w.d === to.d ? v : null; };
    const n = m[2] === '元' ? 1 : parseNum(m[2]); let y = was.y === 1 - n && n !== was.y ? 1 - to.y : to.y - (was.y - n); let head = m[1]; // 紀元前は、数が逆に進む。元号は、西暦との差を引く
    const style = m[2] === '元' ? styleOf(m[5]) : styleOf(m[2] + '年'); const small = style === 'row' ? (styleOf(m[5]) === 'row' ? 'row' : 'kanji') : style;
    const real = !was.era && REAL.find((o) => head.endsWith(o[0])); if (real) { const day = (o) => o[0] * 400 + o[1] * 32 + o[2]; const now = REAL.filter((o) => day(o.slice(1)) <= day([to.y, to.m, to.d])).pop(); if (now) { head = head.slice(0, -2) + now[0]; y = to.y - now[1] + 1; } }
    const names = (months || []).map((x) => String(x || '').trim()); const named = names.some((v) => v && m[5].includes(v)) && names[to.m - 1];
    const gap = /月([\s　]+)/.exec(m[5]); const month = named || `${numIn(to.m, small)}月`; const era = !was.era && to.y < 1 ? '紀元前' : was.era;
    return (y >= 1 && same(`${head}${y === 1 && (m[2] === '元' || (real && head !== m[1])) ? '元' : numIn(y, style)}${m[3]}${m[4]}${month}${gap ? gap[1] : ''}${numIn(to.d, small)}日`)) || same(`${era}${!was.era && to.y < 1 ? 1 - to.y : to.y}年${to.m}月${to.d}日`);
  }
  /**
   * 書いていない日 day（daily の days の1つ）に足す出来事の、時期の書き方。lane … その段の出来事（古い順）、i … すぐ前の出来事が何番目か（なければ -1）
   * 日付の分かる段なら日付で、分からなければ「翌日」「2日後」で
   */
  function dayWhen(lane, i, day) {
    const near = lane.map((t, k) => ({ t, far: Math.abs(k - i - 0.5) })).sort((p, q) => p.far - q.far).map((o) => o.t.when);
    if (day.date) for (const like of near) { const { read, n } = day.date.sp; const { w } = readTime(like, read, n); const v = w && w.era === day.date.c.era ? dateLike(like, day.date, read, n) : null; if (v) return v; }
    return day.n == null ? '' : laterWords(day.n, ...near.filter((v) => laterText(v)), ...near);
  }

  // ───── 目盛り ─────
  // 1年の月と日の数は、暦ごとの月日（sp か、暦 c。n … 月の数、at … 月の初めまでの日数、len … 1年の日数）で数える
  /** 時期を、年の数に（「312年4月」→ 312.25 くらい）。m が半端な数（季節）なら、その月の途中 */
  const yearsOf = (w, sp) => { if (!w.m) return w.y; const k = Math.min(Math.floor(w.m), sp.n + 1); const a = sp.at[k - 1]; return w.y + (a + (w.d ? w.d - 1 : (w.m % 1) * ((k > sp.n ? sp.len : sp.at[k]) - a))) / sp.len; };
  /** 書いてある細かさ（年だけなら1年、月までなら1か月、日までなら1日） */
  const grainOf = (w, sp) => (w.d ? 1 / sp.len : w.m ? 1 / sp.n : 1);
  const isCount = (era) => /(から|より)$/.test(era); // 「転生から3年後」のような数え方
  /** 年 0 の初めから n 日目の、日付（月の初めは、yearsOf の置き方に合わせて切り捨てる） */
  function dateAt(c, n) { const y = Math.floor(n / c.len); const r = n - y * c.len; let m = 1; while (m < c.n && Math.floor(c.at[m] + 1e-6) <= r) m++; return { c, y, m, d: r - Math.floor(c.at[m - 1] + 1e-6) + 1 }; }
  /** 年の数を、年と月に */
  function split(u, c) {
    const y = Math.floor(u + 1e-6); const day = (u - y) * c.len + 0.001;
    let m = 1; while (m < c.n && c.at[m] <= day) m++;
    return { y, m };
  }
  /** 年の数を、年・月・日に。left … その月の、残りの日数 */
  const dayOf = (c, u) => { const { y, m } = split(u + 0.0365 / c.len, c); const d = Math.round((u - y) * c.len - c.at[m - 1]) + 1; return { y, m, d, left: Math.round(c.at[m] - c.at[m - 1]) - d }; };
  /** 年の数を、その暦の書き方に。sp … その段の月日、month … 月まで書く */
  function dateText(c, u, sp, month) {
    const { y, m } = split(u, c);
    if (isCount(c.era)) return `${c.era}${Math.abs(y)}年${y < 0 ? '前' : '後'}`;
    const year = y > 0 ? `${c.era}${y}年` : `紀元前${1 - y}年`;
    return month ? year + (sp.names[m - 1] ? ` ${sp.names[m - 1]}` : `${m}月`) : year;
  }
  /** 線の目もりに書く字。kind … 'd' 日の目もり、'm' 月の目もり（無ければ、年）。short … 月の名前を書かずに「10日」だけ */
  function yearText(c, u, sp, kind, short) {
    const year = (y) => (isCount(c.era) ? `${Math.abs(y)}年${y < 0 ? '前' : '後'}` : y > 0 ? `${y}年` : `前${1 - y}年`);
    if (!kind) return year(Math.round(u));
    const { y, m, d } = dayOf(c, u); const month = sp.names[m - 1] || `${m}月`;
    return kind === 'd' ? (short ? '' : month) + `${d}日` : m === 1 ? year(y) : month;
  }

  /**
   * 暦を集めて、1本の目盛りにのせる。g … もう「同じ時期」だと分かっている出来事のまとまり（relations）
   * 戻り値：{ on: 出来事ごとの { c: 暦, t: 目盛りの上の場所（ふつうの段の年の数）, w: 書いてある細かさ } か null, cals }
   */
  function scale(row, time, all, rows, B, g) {
    // 名前のない年（「2026年」「312年」）の、段ごとの範囲
    const span = new Map();
    all.forEach((i) => { const w = time[i].w; if (!w || w.era) return; const s = span.get(row[i]); if (!s) span.set(row[i], [w.y, w.y]); else { s[0] = Math.min(s[0], w.y); s[1] = Math.max(s[1], w.y); } });
    // 同じ名前・同じ進み方・同じ月日の数え方なら、段が違っても同じ暦。名前のない年は、近い年どうしの段だけ、同じ暦とみなす
    const cals = [];
    const pick = (r, w) => {
      const s = w.era ? null : span.get(r); const { n, at, len, key, speed } = B.at(r, w.era);
      let c = cals.find((x) => x.era === w.era && x.speed === speed && x.key === key && x.n === n && (w.era || x.rows.has(r) || (s[0] - x.hi <= NEAR && x.lo - s[1] <= NEAR)));
      if (!c) cals.push(c = { era: w.era, speed, key, n, at, len, paced: !!paceOf(rows[r]), rows: new Set(), lo: Infinity, hi: -Infinity, knots: [], group: -1 });
      c.rows.add(r);
      if (s) { c.lo = Math.min(c.lo, s[0]); c.hi = Math.max(c.hi, s[1]); }
      return c;
    };
    const cal = time.map(() => null);
    all.forEach((i) => { if (time[i].w) cal[i] = pick(row[i], time[i].w); });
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
        const rough = (c.speed === cal[j].speed || !(c.paced || cal[j].paced)) && !(a.m && b.m);
        pts.push([yearsOf(rough ? bare(a) : a, c), toScale(cal[j], yearsOf(rough ? bare(b) : b, cal[j]))]);
      });
      if (!pts.length) return false;
      pts.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      c.knots = pts.filter((p, k) => { const last = pts.slice(0, k).reduce((m, q) => (q.kept ? q : m), null); return (p.kept = !last || (p[0] > last[0] + 1e-9 && p[1] > last[1] + 1e-9)); });
      c.group = group;
      return true;
    };
    // もとにする暦：速さを変えていない、いちばん上の段のもの
    const roots = cals.slice().sort((a, b) => a.paced - b.paced);
    let groups = 0;
    roots.forEach((c) => {
      if (c.group >= 0) return;
      c.group = groups++;
      for (let again = true; again;) { again = false; roots.forEach((o) => { if (o.group < 0 && join(o, c.group)) again = true; }); }
    });
    const on = time.map((o, i) => (cal[i] ? { c: cal[i], t: toScale(cal[i], yearsOf(o.w, cal[i])), w: grainOf(o.w, cal[i]) * cal[i].speed } : null));
    return { on, cals, fromScale };
  }

  /**
   * いまある「同じ時期」の組から読める、r 番目の段の進み方（b … もとの段）。2組以上あって、両方の年が読めるときだけ。
   * 同じ速さくらいなら null（「2026年」と「312年 秋」のような、書き方の細かさの違いで少しずれる分は、違いとみなさない）
   */
  function paceFromTies(a, r, b) {
    const B = a.book; const pts = [];
    a.periods.forEach((q) => {
      const w = q.same && [b, r].map((k) => q.items.filter((m) => m.r === k).map((m) => B.read(k, m.t.when).w).find(Boolean));
      if (!w || !w[0] || !w[1]) return;
      const rough = !(w[0].m && w[1].m);
      pts.push(w.map((x, k) => ({ era: x.era, sp: B.at(k ? r : b, x.era), u: rough ? x.y : yearsOf(x, B.at(k ? r : b, x.era)) })));
    });
    const [p, q] = [pts[0], pts[pts.length - 1]];
    if (pts.length < 2 || p[0].era !== q[0].era || p[1].era !== q[1].era || !(q[0].u > p[0].u) || !(q[1].u > p[1].u)) return null;
    const k = (q[1].u - p[1].u) / (q[0].u - p[0].u); const days = (k * p[1].sp.len) / p[0].sp.len; // days … もとの段の1日のあいだに、この段では何日たつか
    return days > 2 / 3 && days < 1.5 ? null : nicePace(k);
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
   *   on(t)   … 目盛りの上の場所 { t, w, group, c } か null（w … 書いてある細かさ。group が同じ出来事どうしは、比べられる。c … どの暦か。同じなら、年を引き算できる）
   *   here(r, q) … r 番目の段で、列 q の時期が、いつにあたるか { text: '王国暦296年ごろ', from } 。分からなければ null
   *                年や月で書けないほど近いときは text が「約15日後」になり、from に、もとにした出来事が入る
   *   apart   … いつとも比べられない段 [{ r, to }]（年の書いてある出来事があるのに、「同じ時期」が1組もなく、上の段 to とそろえられない）
   *   book    … 使った、暦の帳面（bookOf）
   */
  function arrange(events, rows, months) {
    const n = events.length;
    const R = Math.max(1, rows.length); const B = bookOf(events, rows, months);
    const row = events.map((t) => rowIndex(rows, t));
    const time = events.map((t, i) => B.read(row[i], t.when));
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
    const calOn = (i) => (time[i].w ? B.at(row[i], time[i].w.era) : B.main(row[i])); // その出来事の時期を書いた、月日
    const mode = events.map((_, i) => { const { speed, key, n: m } = calOn(i); return `${speed}|${key}|${m}`; }); // 数え方（進み方と月日）。違えば、同じ字の時期でも、同じ時とは限らない
    gather((i) => time[i].key && `${time[i].w ? mode[i] : ''}|${time[i].key}`);
    // 進み方や月日の違う段が、同じ暦を使っているとき（どちらも「2026年4月」など）：いちばん古い1組だけを、出発点として同じ時期にする。
    // そこから先は、同じ字でも、同じ時とは限らない。「同じ時期」と決めた組があれば、そちらを使う
    if (new Set(mode).size > 1) {
      const pair = (i, j) => time[i].w.era + '|' + [mode[i], mode[j]].sort().join('|');
      const linked = new Set(); const seen = new Map();
      const dated = all.filter((i) => time[i].w).sort((a, b) => NS.WorldRules.whenRank(time[a].w) - NS.WorldRules.whenRank(time[b].w));
      g.members.forEach((ids) => { const d = ids.filter((i) => time[i].w); d.forEach((i) => { if (time[i].w.era === time[d[0]].w.era && mode[i] !== mode[d[0]]) linked.add(pair(d[0], i)); }); });
      dated.forEach((i) => {
        const same = seen.get(time[i].key) || [];
        same.forEach((j) => { if (mode[i] !== mode[j] && !linked.has(pair(i, j)) && g.join(j, i)) linked.add(pair(i, j)); });
        seen.set(time[i].key, same.concat([i]));
      });
    }
    // 4. 目盛りの上の前後
    const S = scale(row, time, all, rows, B, g); const speed = (i) => B.main(row[i]).speed; const paced = (i) => !!paceOf(rows[row[i]]);
    /** 同じ時期の出来事の中で、いちばん細かく書いてあるものの、目盛りの上の場所 */
    const surest = (ids) => { const i = ids.filter((j) => S.on[j]).sort((a, b) => S.on[a].w - S.on[b].w || paced(a) - paced(b))[0]; return i == null ? null : S.on[i]; };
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
    const soft = new Map(); const later = []; const virtual = new Set();
    lanes.forEach((lane) => lane.forEach((i, k) => { const y = k && !S.on[i] ? laterBy(events[i].when, B.main(row[i])) : null; if (y != null) later.push({ i, p: lane[k - 1], y: y * speed(i) }); }));
    const add = (o, from) => { soft.set(o.i, { c: from.c, t: from.t + o.y, w: 0 }); return true; };
    const known = (i) => { const c = g.find(i); const j = soft.has(i) ? i : g.members[c].find((x) => soft.has(x)); return surest(g.members[c]) || (j == null ? null : soft.get(j)); };
    for (let more = true, turn = 0; more && turn <= R; turn++) { more = false; later.forEach((o) => { const from = !soft.has(o.i) && known(o.p); if (from) more = add(o, from); }); }
    // 年の分からない出来事のあとの「3日後」「10日後」どうしは、その出来事を 0 として、前後が分かる
    later.forEach((o) => {
      if (soft.has(o.i)) return;
      if (!known(o.p)) { const c = g.find(o.p); const zero = { c: { group: 'v' + c }, t: 0, w: 0 }; virtual.add(zero.c.group); g.members[c].forEach((j) => soft.set(j, zero)); }
      if (!soft.has(o.i)) add(o, known(o.p));
    });
    if (soft.size) {
      const on = (i) => soft.get(i) || S.on[i]; const tick = (i) => Math.round(on(i).t * 1e6);
      const sort = (list, group) => queue(list.concat(all.filter((i) => soft.has(i) && soft.get(i).c.group === group)).sort((a, b) => tick(a) - tick(b) || on(b).w - on(a).w), on);
      lists.forEach(sort); virtual.forEach((group) => sort([], group));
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
      if (!o) ids.some((i) => { const y = laterBy(events[i].when, B.main(row[i])); const p = before[row[i]]; if (y != null && p) o = { t: p.t + y * speed(i), w: 0, g: p.g, soft: true }; return !!o; });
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
        const { c } = S.on[near]; const sp = B.at(r, c.era);
        const say = (text) => ({ text, from: null });
        if (c === from) return say(String(events[i].when).trim());
        const u = S.fromScale(c, t); const grain = w / c.speed; // この段の年の数で、いつか・どのくらい細かく書いてあるか
        const gap = Math.abs(t - S.on[near].t) / c.speed; // その出来事との間
        const year = u + Math.min(grain, 1) / 2;
        const old = c.era && !isCount(c.era) && year < 1; // 名前のある暦の、始まるより前
        const byMonth = !!time[near].w.m && !isCount(c.era) && sp.show; // 月まで書いてある出来事のとなりなら、月で書く（月のない世界では、書かない）
        // どれだけ離れているかが、向こうの段の書き方で、はっきり分かるか（「同じ時期」にした相手から、書いてある細かさより離れている）
        const mate = g.members[g.find(near)].find((j) => S.on[j] && S.on[j].c === from);
        const clear = mate != null && Math.abs(t - S.on[mate].t) >= Math.max(w, S.on[mate].w) - 1e-9;
        if (!old && (gap >= 1 || grain >= 0.75 || (!byMonth && !clear))) return say(dateText(c, year, sp) + 'ごろ');
        if (!old && byMonth && (gap >= 1 / c.n - 1e-6 || !clear)) return say(dateText(c, u, sp, true) + 'ごろ');
        // 近すぎて年や月では書けないとき（進み方が違う段など）は、その出来事からどれだけたったか。もとの出来事に書いてある細かさで数える（「15年後」なら、15日後）
        const a = time[i].w; const b = split(S.fromScale(from, S.on[near].t), from);
        const far = a.d ? gap : (Math.abs(a.y - b.y + (a.m ? (a.m - b.m) / from.n : 0)) * from.speed) / c.speed;
        return { text: far * 525600 < 0.5 ? 'ほぼ同じころ' : `約${spanText(far, sp)}${near === prev ? '後' : '前'}`, from: events[near] };
      }
      return null;
    };
    /**
     * 段 r の線の、年の数え方。年の書いてある出来事がなければ null
     *   g … まとまり、cal(from) … from のころに使っている暦、at(c, t) … 時刻 t が、その暦の年でいくつか、date(c, n) … 年 0 の初めから n 日目の日付、style(c) … その暦の、この段での月日
     */
    const yearsIn = (r) => {
      if (!own[r] || !own[r].length) return null;
      const many = new Map(); own[r].forEach((i) => { const { group } = S.on[i].c; many.set(group, (many.get(group) || 0) + 1); });
      const best = [...many].sort((p, q) => q[1] - p[1])[0][0];
      const mine = own[r].filter((i) => S.on[i].c.group === best);
      return {
        g: best,
        cal: (from) => { let k = 0; while (k < mine.length - 1 && S.on[mine[k + 1]].t <= from + 1e-9) k++; return S.on[mine[k]].c; },
        at: S.fromScale,
        date: (c, n) => Object.assign(dateAt(c, n), { sp: B.at(r, c.era) }),
        style: (c) => B.at(r, c.era),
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
      periods, order: [].concat(...periods.map((q) => q.items.map((m) => m.t))), ends, units: x, times, skipped, here, yearsIn, apart, book: B,
      on: (t) => { const o = S.on[index.get(t)]; return o ? { t: o.t, w: o.w, group: o.c.group, c: o.c } : null; },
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
    const B = bookOf(events.includes(t) ? events : events.concat([t]), rows, months);
    const a = arrange(events.filter((x) => x !== t), rows, B);
    const list = a.order;
    if (mate && list.includes(mate)) return insertAt(list, list.indexOf(mate) + 1, t);
    const r = rowIndex(rows, t);
    const time = B.read(r, t.when);
    const line = arrange(list.concat([t]), rows, B); // t も入れて、目盛りの上の場所を読む（ほかの段の暦とも比べられる）
    const read = list.map((x, i) => ({ i, x, r: rowIndex(rows, x), t: B.read(rowIndex(rows, x), x.when), on: line.on(x) }));
    const own = read.filter((o) => o.r === r);
    const good = (z) => { const b = arrange(z, rows, B); return b.skipped.length <= a.skipped.length && inOrder(b.order, t, rows, B) ? b : null; };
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
    const B = bookOf(events, rows, months); const r = rowIndex(rows, t); const { w } = B.read(r, t.when);
    if (!w) return true;
    const rank = NS.WorldRules.whenRank; const at = events.indexOf(t);
    return events.every((x, i) => {
      if (x === t || rowIndex(rows, x) !== r) return true;
      const v = B.read(r, x.when).w;
      return !v || v.era !== w.era || (i < at ? rank(v) <= rank(w) : rank(v) >= rank(w));
    });
  }

  /**
   * 時期か段を書き直した出来事 t を、ふさわしい所へ動かした並びを返す。動かさなくてよければ null
   *   fresh … 足したばかりで、置く所がまだ決まっていない。そうでなければ、年の順からずれているか、書き方が同じ出来事とそろうときだけ動かす
   */
  function settle(events, t, rows, months, fresh) {
    const B = bookOf(events, rows, months); const r = rowIndex(rows, t); const time = B.read(r, t.when);
    if (t.sync || !(time.w || time.key)) return null;
    const twin = (b) => !!time.key && b.periods[periodOf(b, t)].items.some((m) => m.r !== r && B.read(m.r, m.t.when).key === time.key);
    const a = arrange(events, rows, B);
    const fine = !fresh && inOrder(events, t, rows, B);
    if (fine && twin(a)) return null;
    const b = arrange(place(events, t, rows, B), rows, B);
    if (fine && !twin(b)) return null;
    return b.order.some((x, i) => x !== a.order[i]) ? b.order : null;
  }

  /**
   * 出来事 t を、1つ前（dir = -1）か後ろ（dir = 1）へ動かす。戻り値：{ list } か、動かせないとき { stop: 'end' | 'bound', by: 相手の出来事 }
   * 「同じ時期」や年の前後で順番が決まっているときは、動かさない
   */
  function move(events, t, dir, rows, months) {
    const B = bookOf(events, rows, months); const a = arrange(events, rows, B);
    const at = periodOf(a, t);
    const r = rowIndex(rows, t);
    const mine = a.periods[at].items.filter((m) => m.r === r).map((m) => m.t);
    const beside = mine[mine.indexOf(t) + dir]; // 同じ時期・同じ段に並んでいる出来事とは、入れ替えるだけ
    const near = a.periods[at + dir];
    if (!beside && !near) return { stop: 'end' };
    const rest = a.order.filter((x) => x !== t);
    const by = beside || (near.items.find((m) => m.r === r) || near.items[0]).t;
    const edge = beside || near.items[dir < 0 ? 0 : near.items.length - 1].t;
    const b = arrange(insertAt(rest, rest.indexOf(edge) + (dir < 0 ? 0 : 1), t), rows, B);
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
    const B = bookOf(events, rows, months); const base = arrange(events, rows, B).skipped.length;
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
    const fits = (list) => { const a = arrange(list, rows, B); return !mate || (periodOf(a, t) === periodOf(a, mate) && a.skipped.length <= base) ? a.order : null; };
    const asIs = fits(events);
    if (asIs) return { list: asIs };
    const moved = fits(place(events, t, rows, B, mate));
    if (moved) return { list: moved, moved: true };
    events.forEach((x, i) => { if (was[i] == null) delete x.sync; else x.sync = was[i]; });
    return null;
  }

  /**
   * 時期の順に並べ替える：年の読める出来事だけを、段ごとに、同じ暦どうしで古い順に。読めない出来事は、その場所のまま。
   * 戻り値：{ list, dated }（dated … 並べ替えの対象が2つ以上ある段が、あるか）
   */
  function sortByTime(events, rows, months) {
    const { whenRank } = NS.WorldRules; const B = bookOf(events, rows, months);
    const when = events.map((t) => B.read(rowIndex(rows, t), t.when).w);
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
    const r = rowIndex(rows, events[i]); const B = bookOf(events, rows, months);
    const now = B.read(r, events[i].when).w;
    for (let j = i - 1; now && j >= 0; j--) {
      if (rowIndex(rows, events[j]) !== r) continue;
      const w = B.read(r, events[j].when).w;
      if (w) { const g = NS.WorldRules.whenGap(w, now, B.at(r, now.era)); return g && Object.assign(g, { from: events[j] }); }
    }
    return null;
  }

  /** 並べ替えを元に戻す。そのあとで足した出来事は残し、消した出来事は戻さない */
  const restoreOrder = (before, now) => before.filter((t) => now.includes(t)).concat(now.filter((t) => !before.includes(t)));

  NS.Timeline = { CARD, TONES, MARKS, UNITS, rowsOf, rowIndex, rowName, tones, markOf, paceOf, speedOf, baseRow, nicePace, rebase, EARTH, CAL, calOf, yearOf, bookOf, paceFromTies, amount, daysIn, spanText, KIND_COLORS, KIND_SHAPES, DEFAULT_KINDS, KIND_EXAMPLES, KIND_NAME, PLAIN_KIND, kindsOf, kindOf, kindName, cleanKinds, freshLook, LINE, ZOOM, DAY, BUNCH, ballAt, touch, longer, axis, bunches, merged, daily, dateOf, scales, placeAt, pxOf, yearWidth, lay, fitZoom, spanOf, ticksOf, seats, laterBy, laterSure, laterText, laterWords, shiftLater, dateLike, dayWhen, readTime, arrange, periodOf, place, inOrder, settle, move, link, sortByTime, gapBefore, restoreOrder };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
