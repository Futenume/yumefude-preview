if (!window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 年表を「段」（世界・時代・場所ごと）に分けて並べる計算（画面には依存しないので Node でも動く。画面は js/views/lore.js の「年表」）
 *
 * 作品のデータ（どれも、無ければこれまでどおり 1 本の年表）
 *   p.timeline     … 出来事。順番は、これまでと同じく並んでいる順
 *   p.timelineRows … 段 [{ id, name, tone, mark }]。上から順。空なら、段に分けていない
 *                     tone … 段の色（TONES の名前。無ければ、上から順に決める）、mark … 段の印（MARKS の名前。'' … 付けない、無ければ、段の名前から決める）
 *   出来事の row   … 段の id。無い・知らない id のときは、いちばん上の段として見せる（出来事を隠さない）
 *   出来事の sync  … 「同じ時期」の印。同じ印の出来事は、暦が違っても、段をまたいでそろえる
 *
 * 並べ方。上のものほど強い（下のものは、上と食い違うときには使わない）
 *   1. 同じ段の中の順番（書いた人が決めた順）
 *   2. 「同じ時期」と決めた出来事
 *   3. 時期の書き方が同じ出来事（「王国暦312年 春」どうし）
 *   4. 同じ暦の、年の前後
 *   5. 年表に並んでいる順
 * 横の場所 x は、札の幅の半分を 1 とする（札の幅は 2）。違う時期の札は、必ず 1 以上ずらす。
 * だから、縦にそろって見えるのは、同じ時期の出来事だけになる
 */
(function (NS) {
  'use strict';

  const CARD = 2; // 札の幅
  const NEAR = 100; // 暦の名前が書いていない年は、これくらい近ければ同じ暦とみなす（「2026年」と「312年」を比べない）

  const rowsOf = (p) => (p && Array.isArray(p.timelineRows) ? p.timelineRows : []);
  const rowIndex = (rows, t) => Math.max(0, rows.findIndex((r) => r.id === t.row));
  const rowName = (rows, i) => String((rows[i] && rows[i].name) || '').trim() || `段${i + 1}`;

  // ───── 段の色と印（見た目だけ。並べ方には使わない） ─────
  // 色の値は css/app.css の --tone-…。上から順に付けたとき、となりどうしの段が、色覚の違う人にも見分けやすい順にしてある（tests/timeline.test.js で確かめている）
  const TONES = [['ai', '藍'], ['kaki', '柿'], ['asagi', '浅葱'], ['beni', '紅'], ['matsu', '松葉'], ['fuji', '藤'], ['yamabuki', '山吹'], ['sumi', '墨']];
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
    return { w: rel && rel[1] === '前' ? null : w, key: `${w.era}|${w.y}|${w.m}|${w.d}|${rel ? rel[1] : ''}` };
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
   *   periods … 時期ごとのまとまり [{ x, w, same, items: [{ t, r, x }] }]（左から順。same … 2つ以上の段の出来事がそろっている）
   *   order   … 並べた順の出来事（もとの出来事が全部、1回ずつ入る）
   *   ends    … 段ごとの、次の札を置ける所
   *   units   … 全体の幅
   *   skipped … 「同じ時期」と決めてあるのに、順番が入れ違っていて、そろえられなかった出来事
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
    gather((i) => time[i].key);
    // 4. 同じ暦の、年の前後
    const eras = new Map();
    all.forEach((i) => { const w = time[i].w; if (w) { if (!eras.has(w.era)) eras.set(w.era, []); eras.get(w.era).push(i); } });
    const rank = (i) => NS.WorldRules.whenRank(time[i].w);
    eras.forEach((list, era) => {
      const span = Array.from({ length: R }, () => null);
      list.forEach((i) => { const y = time[i].w.y; const s = span[row[i]]; if (!s) span[row[i]] = [y, y]; else { s[0] = Math.min(s[0], y); s[1] = Math.max(s[1], y); } });
      const comparable = (a, b) => !!era || (span[a][0] - span[b][1] <= NEAR && span[b][0] - span[a][1] <= NEAR);
      const sorted = list.slice().sort((a, b) => rank(a) - rank(b));
      const last = Array(R).fill(-1);
      for (let k = 0; k < sorted.length;) {
        let e = k;
        while (e < sorted.length && rank(sorted[e]) === rank(sorted[k])) e++;
        const now = sorted.slice(k, e);
        now.forEach((i) => last.forEach((j, r) => { if (j >= 0 && r !== row[i] && comparable(r, row[i])) g.before(j, i); }));
        now.forEach((i) => { last[row[i]] = i; });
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
    let prev = -1;
    while (ready.length) {
      let at = 0;
      for (let k = 1; k < ready.length; k++) if (firstAt.get(ready[k]) < firstAt.get(ready[at])) at = k;
      const c = ready.splice(at, 1)[0];
      after.get(c).forEach((b) => { waits.set(b, waits.get(b) - 1); if (!waits.get(b)) ready.push(b); });
      const ids = g.members[c].slice().sort((a, b) => row[a] - row[b] || a - b);
      const count = Array(R).fill(0);
      ids.forEach((i) => { count[row[i]]++; });
      const wide = Math.max(...count);
      const same = count.filter(Boolean).length > 1;
      // そろえた時期の帯の中には、ほかの時期の札を入れない
      const x = Math.max(prev + 1, ...ends.filter((_, r) => same || count[r]));
      const seen = Array(R).fill(0);
      periods.push({ x, w: wide * CARD, same, items: ids.map((i) => ({ t: events[i], r: row[i], x: x + CARD * seen[row[i]]++ })) });
      count.forEach((k, r) => { if (same) ends[r] = x + wide * CARD; else if (k) ends[r] = x + k * CARD; });
      prev = same ? x + wide * CARD - 1 : x + (wide - 1) * CARD;
    }
    return { periods, order: [].concat(...periods.map((q) => q.items.map((m) => m.t))), ends, units: Math.max(0, ...ends), skipped };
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
    const read = list.map((x, i) => ({ i, x, r: rowIndex(rows, x), t: readTime(x.when, months) }));
    const own = read.filter((o) => o.r === r);
    const good = (z) => { const b = arrange(z, rows, months); return b.skipped.length <= a.skipped.length && inOrder(b.order, t, rows, months) ? b : null; };
    for (const o of time.key ? read.filter((q) => q.r !== r && q.t.key === time.key).slice(0, 3) : []) {
      const z = insertAt(list, o.i + 1, t); const b = good(z);
      if (b && periodOf(b, t) === periodOf(b, o.x)) return z;
    }
    const w = time.w;
    if (w) {
      const rank = NS.WorldRules.whenRank;
      const byYear = (some) => {
        const dated = some.filter((o) => o.t.w && o.t.w.era === w.era && (w.era || o.r === r || Math.abs(o.t.w.y - w.y) <= NEAR));
        if (!dated.length) return -1;
        const newer = dated.find((o) => rank(o.t.w) > rank(w));
        const older = dated.filter((o) => rank(o.t.w) <= rank(w)).pop();
        if (newer && (!older || older.i < newer.i)) return newer.i;
        return Math.max(older.i, newer || !own.length ? -1 : own[own.length - 1].i) + 1;
      };
      for (const some of [read, own]) { // まず全部の段の年で。食い違うときは、この段の中だけで
        const at = byYear(some);
        if (at >= 0 && good(insertAt(list, at, t))) return insertAt(list, at, t);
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
    const { parseWhen, whenRank } = NS.WorldRules;
    const when = events.map((t) => parseWhen(t.when, months));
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
    const { parseWhen, whenGap } = NS.WorldRules;
    const r = rowIndex(rows, events[i]);
    const now = parseWhen(events[i].when, months);
    for (let j = i - 1; now && j >= 0; j--) {
      if (rowIndex(rows, events[j]) !== r) continue;
      const w = parseWhen(events[j].when, months);
      if (w) { const g = whenGap(w, now, (months || []).length); return g && Object.assign(g, { from: events[j] }); }
    }
    return null;
  }

  /** 並べ替えを元に戻す。そのあとで足した出来事は残し、消した出来事は戻さない */
  const restoreOrder = (before, now) => before.filter((t) => now.includes(t)).concat(now.filter((t) => !before.includes(t)));

  NS.Timeline = { CARD, TONES, MARKS, rowsOf, rowIndex, rowName, tones, markOf, readTime, arrange, periodOf, place, inOrder, settle, move, link, sortByTime, gapBefore, restoreOrder };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
