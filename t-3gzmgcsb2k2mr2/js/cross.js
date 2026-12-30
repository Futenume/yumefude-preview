if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 設定と本文の照合（食い違いのチェック）の進め方。比べる部品は js/crosscheck.js など（下の ENGINE）、画面は js/views/cross.js
 *
 * ・部品は、使うときだけ読み込む（書く画面で手のあいたとき・照合の画面を開いたとき）。古いブラウザで読み込めなければ、前からの調べ方のまま動く
 * ・長い話でも画面を待たせないように、少しずつ（1回に SLICE ミリ秒まで）進める。本文や設定が変わったら、そこでやめる
 * ・この端末の中だけで動く（AI は使わない。どこにも送らない）。本文も設定も書き換えない。結果は保存しない（いつも、いまの本文から作る）
 */
(function (NS) {
  'use strict';
  /** 比べる部品（合わせて約1.4MB。うち約0.5MBは、創作ノートの部品と同じもの。使うときに、この順で読み込む。tools/build.mjs もこの一覧を使う） */
  const ENGINE = ['js/vendor/ja-okuri.js', 'js/vendor/ja-names.js', 'js/vendor/ja-words.js', 'js/jaread.js', 'js/gather-words.js', 'js/crosswords.js', 'js/crossfolk.js', 'js/crossgen.js', 'js/crossact.js', 'js/crossmore.js', 'js/crosslife.js', 'js/crosscheck.js', 'js/crossfind.js'];
  /** 続けて動かす長さ（ミリ秒）。これを過ぎたら、画面に順番をゆずる */
  const SLICE = 24;

  // ───── 部品を読み込む ─────
  let wait = null; let broken = false;
  const ready = () => !!(NS.CrossCheck && NS.CrossFind);
  function load() {
    if (ready()) return Promise.resolve();
    if (!wait) {
      wait = (async () => {
        // 1ファイル版（file:// では import() でファイルを読めない）は、部品を中に持っている（tools/build.mjs）
        if (typeof globalThis.__tsuzuriCross === 'function') { globalThis.__tsuzuriCross(); return; }
        const url = (f) => new URL(f, location.href).href + (NS.VERSION ? '?v=' + NS.VERSION.id : '');
        ENGINE.forEach((f) => { try { const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = url(f); document.head.appendChild(l); } catch (e) { /* 先に取り寄せられなくても、下で読み込む */ } });
        for (const f of ENGINE) await import(url(f));
      })().then(() => { if (!ready()) throw new Error('照合の部品がそろいません'); }).catch((e) => { wait = null; if (e instanceof SyntaxError) broken = true; throw e; });
    }
    return wait;
  }
  /** このブラウザでは動かせない（部品の書き方が新しすぎる）と分かった */
  const unable = () => broken;

  /** 比べるものがある（設定資料・年表・世界の決まり）。enabled … 設定チェックの項目のオン・オフ（全部オフなら、調べない） */
  function has(p, enabled) {
    const on = (id) => !enabled || enabled[id] !== false; if (!['cross-person', 'cross-thing', 'cross-world', 'cross-time', 'appearance', 'age', 'size', 'timeline'].some(on)) return false;
    const r = p.rules || {}; return !!((p.entries || []).length || (p.timeline || []).length || (NS.WorldRules && NS.WorldRules.active(r)) || (r.bible && Object.keys(r.bible).some((k) => String(r.bible[k] || '').trim())));
  }

  // ───── 設定を、比べられる形にする ─────
  /** 設定の、比べるのに使う所だけを書き出したもの。同じなら、前に作った形をそのまま使う */
  function sigOf(p) {
    const point = (s) => (s && s.entryId ? [s.entryId, s.x, s.y] : 0);
    return JSON.stringify([
      (p.entries || []).map((e) => [e.id, e.type, e.name, e.aliases, e.fields, e.custom, e.notes, e.relations, e.gifts, e.appear, e.reading]),
      p.rules, p.timeline, p.timelineRows, p.timelineCal,
      (p.maps || []).map((m) => [m.name, m.gw, m.cell, (m.stamps || []).map(point).filter(Boolean), (m.labels || []).map(point).filter(Boolean)]),
    ]);
  }
  let book = null; // { id, sig, K, step, done } … いまの作品の設定（1つだけ覚える）
  /** いまの設定。はじめて、または変わったときは作り直しを始める（bookStep で少しずつ進める） */
  function bookOf(p) {
    const sig = sigOf(p); if (book && book.id === p.id && book.sig === sig) return book;
    const r = NS.CrossCheck.prepare(p); book = { id: p.id, sig, K: r.K, r, done: false }; kept.clear(); return book;
  }
  const bookStep = (b, ms) => { if (!b.done && b.r.step(ms)) { b.done = true; b.r = null; } return b.done; };

  // ───── 1話ずつ調べる ─────
  /** 調べ終わった話：話の id → { text, nar, no, hits, touches, seen, count }（作品と設定が同じ間だけ。no … 何話目か） */
  const kept = new Map();
  const narOf = (p, c) => (c && c.narrator) || (p.rules && p.rules.narrator) || 'auto';
  const noOf = (p, c) => p.chapters.findIndex((x) => x.id === c.id) + 1;
  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const rest = () => new Promise((r) => setTimeout(r, 0));

  /**
   * 話 c の本文 text を調べる。間に画面を描く番を入れる。
   * opt.live … まだ続けてよいか（false なら、そこでやめて null を返す）　opt.wide … 機械が決められない所も集める（照合の画面）
   * opt.tick(進んだ割合) … 途中の知らせ
   */
  async function read(p, c, text, opt) {
    const o = opt || {}; const live = o.live || (() => true); const nar = narOf(p, c);
    if (!ready()) return null; let b = bookOf(p); let t0 = now();
    while (!bookStep(b, SLICE)) { await rest(); if (!live()) return null; if (book !== b) return null; t0 = now(); }
    const no = noOf(p, c); const old = kept.get(c.id); if (old && old.text === text && old.nar === nar && old.no === no && (old.touches || !o.wide)) return old;
    const how = { chapterNo: no, narrator: nar };
    if (now() - t0 > SLICE / 2) { await rest(); if (!live() || book !== b) return null; }
    const run = o.wide ? NS.CrossFind.begin(text, b.K, how) : NS.CrossCheck.begin(text, b.K, how);
    while (!run.step(SLICE)) { if (o.tick) o.tick(run.total ? run.at / run.total : 0); await rest(); if (!live() || book !== b) return null; }
    const got = { text, nar, no, hits: run.hits, touches: o.wide ? run.touches : null, seen: o.wide ? run.seen : null, count: o.wide ? run.count() : 0 };
    kept.set(c.id, got); b = null; return got;
  }

  /**
   * 前に調べた結果を、いまの本文 text の位置に直したもの（打っている途中・設定が同じ間だけ）。書き直した所にかかるものは入れない。
   * まだ調べていなければ null。返すもの：{ K, hits, exact … 本文がまったく同じ }
   */
  function quick(p, c, text) {
    if (!ready() || !book || book.id !== p.id || !book.done || book.sig !== sigOf(p)) return null;
    const old = kept.get(c.id); if (!old || old.nar !== narOf(p, c) || old.no !== noOf(p, c)) return null; if (old.text === text) return { K: book.K, hits: old.hits, exact: true };
    const a = old.text; const n = Math.min(a.length, text.length); let s = 0; while (s < n && a.charCodeAt(s) === text.charCodeAt(s)) s++;
    let e = 0; while (e < n - s && a.charCodeAt(a.length - 1 - e) === text.charCodeAt(text.length - 1 - e)) e++;
    const end = a.length - e; const by = text.length - a.length; const hits = [];
    old.hits.forEach((h) => { if (h.end <= s) hits.push(h); else if (h.start >= end) hits.push(Object.assign({}, h, { start: h.start + by, end: h.end + by })); });
    return { K: book.K, hits, exact: false };
  }

  // ───── 全話を調べる ─────
  /** 設定の様子：bad … 食い違い　maybe … 食い違いかも　look … 機械では決められない（見てほしい）　same … 合っている　none … まだ本文に出てこない */
  const STATES = ['bad', 'maybe', 'look', 'same', 'none'];
  /** 「見てほしい」に入れる、関係のありそうな所の確からしさ（js/crossfind.js の score。low … はっきり近い所が少ないときだけ並べる、うすい所。だれか・何かの設定だけで、手がかりの言葉があるもの）と、設定ひとつに、はじめに出す数・出せる数 */
  const LOOK = { score: 0.8, low: 0.5, first: 3, most: 10 };
  const RULES = ['appearance', 'age', 'size', 'timeline', 'first-person', 'calls', 'name-variant', 'ng-word', 'world', 'cross-person', 'cross-thing', 'cross-world', 'cross-time'];

  /**
   * 全話を調べて、設定ひとつずつの様子をまとめる。途中でやめたら null。前に調べて、本文も設定も変わっていない話は、調べ直さない。
   * opt.live … まだ続けてよいか　opt.tick({ no, title, part 0〜1 }) … 途中の知らせ　opt.enabled … 設定チェックの項目のオン・オフ
   */
  async function sweep(p, opt) {
    const o = opt || {}; await load(); const list = p.chapters.slice(); const total = list.reduce((a, c) => a + (c.body || '').length + 200, 0) || 1; let done = 0; const got = [];
    for (let i = 0; i < list.length; i++) {
      const c = list[i]; const size = (c.body || '').length + 200; const tell = (x) => { if (o.tick) o.tick({ no: i + 1, title: c.title || '', part: (done + x * size) / total }); }; tell(0);
      const r = await read(p, c, c.body || '', { wide: true, live: o.live, tick: tell }); if (!r) return null; if (!r.part) { await rest(); if (o.live && !o.live()) return null; r.part = partOf(p, book, r); }
      got.push({ c, r }); done += size; if (i % 8 === 7) await rest(); if (o.live && !o.live()) return null;
    }
    return book ? gather(p, book, got, o.enabled || {}) : null;
  }

  /** 一覧にする設定（人物などの名前そのものも、1つの設定とみなす）と、その引き方 */
  function listOf(b) {
    if (b.list) return b.list; const K = b.K; const items = []; const own = Object.create(null); const world = Object.create(null); K.items.forEach((it) => { if (it.owner) (own[it.owner] = own[it.owner] || []).push(it); });
    K.entries.forEach((e) => { items.push({ id: 'name:' + e.id, owner: e.id, type: e.type, name: K.name(e.id), field: 'name', label: '名前', text: K.names(e.id).join('・'), how: 'old' }, ...(own[e.id] || [])); });
    K.items.forEach((it) => { if (it.owner) return; items.push(it); if (it.field === 'world') (world[it.label] = world[it.label] || []).push(it); });
    const words = { id: 'world:words', owner: null, type: '', name: '', field: 'world', label: '世界の言葉', text: '世界観ルールに合わない言葉を使わない', how: 'old' };
    const first = (id, f) => { const it = (own[id] || []).find(f); return it ? it.id : 'name:' + id; };
    return (b.list = {
      items, words, world, person: (id) => first(id, (it) => it.field === 'firstPerson'), exit: (id) => first(id, (it) => it.field === 'appear'), rel: (id, to) => first(id, (it) => it.field === 'relation' && it.to === to),
      ng: (w) => ((world['使わない言葉'] || []).find((it) => it.text === w) || words).id,
      kind: (k) => { const l = { unit: ['単位'], money: ['お金'], coin: ['お金'], calendar: ['年号', '月の名前', '曜日'], clock: ['時刻の言い方'], tech: ['文明の水準'], loan: ['文明の水準'] }[k] || []; const x = l.find((n) => world[n]); return x ? world[x][0].id : words.id; },
    });
  }

  /** 1話分の結果を、「どの設定の・どこが・どうか」にする（オン・オフと「無視」は、あとで見る） */
  function partOf(p, b, r) {
    const K = b.K; const X = NS.CrossCheck; const L = listOf(b); const text = r.text; const out = []; const put = (id, how, s, e, more) => { if (more && out.some((x) => x.id === id && x.s === s && x.e === e && x.say === more.say)) return; out.push(Object.assign({ id, how, s, e }, more)); }; const line = (i) => text.lastIndexOf('\n', i - 1);
    // 1. 照合で見つけたもの
    r.hits.forEach((h) => { if (h.level === 'same') put(h.fact.item, 'same', h.start, h.end); else put(h.fact.item, h.level, h.start, h.end, { rule: X.ruleOf(h.fact, K), key: X.keyOf(h, K, text.slice(h.start, h.end)), say: X.say(h, K) }); });
    // 2. 前からある調べ方（名前の表記ゆれ・一人称・呼び方・登場範囲・使わない言葉・世界の言葉）
    const old = NS.Consistency.check(text, { entries: p.entries, rules: p.rules, chapterNo: r.no, narrator: r.nar, enabled: {}, cross: { K, hits: [] } });
    old.issues.forEach((x) => {
      const id = x.ruleId === 'name-variant' ? 'name:' + x.entryId : x.ruleId === 'first-person' ? L.person(x.entryId) : x.ruleId === 'timeline' ? L.exit(x.entryId) : x.ruleId === 'calls' ? L.rel(x.entryId, x.targetId) : x.ruleId === 'ng-word' ? L.ng(x.word) : x.ruleId === 'world' ? L.kind(x.worldKind) : '';
      if (!id || (x.ruleId === 'timeline' && out.some((y) => y.id === id && y.rule === 'timeline' && line(y.s) === line(x.start)))) return; put(id, x.severity === 'info' ? 'maybe' : 'bad', x.start, x.end, { rule: x.ruleId, key: x.key, say: x.message, fix: x.suggestion || '' });
    });
    // 3. 設定どおりに書いてあった所（名前・一人称・呼び方・年号や単位）
    const n = Object.create(null); old.mentions.forEach((m) => { if (!m.entryId) return; const k = 'name:' + m.entryId; n[k] = (n[k] || 0) + 1; if (n[k] <= 3) put(k, 'same', m.start, m.end); });
    const parts = (s) => String(s || '').split(/[／/、,，・\s（）()]+/).filter(Boolean); const FAM = NS.Consistency.PRONOUN_FAMILIES;
    old.speakers.forEach((s) => {
      const e = K.byId[s.entryId]; if (!e) return; const say = text.slice(s.start, s.end); const has = (w) => { const i = say.indexOf(w); return i < 0 ? null : [s.start + i, s.start + i + w.length]; };
      if (e.fields && e.fields.firstPerson) { const l = parts(e.fields.firstPerson); const w = l.concat(...FAM.filter((f) => l.some((x) => f.forms.includes(x))).map((f) => f.forms)).map(has).find(Boolean); if (w) put(L.person(e.id), 'same', w[0], w[1]); }
      (e.relations || []).forEach((q) => { if (!q || !q.calls || !K.byId[q.targetId]) return; const w = parts(q.calls).map(has).find(Boolean); if (w) put(L.rel(e.id, q.targetId), 'same', w[0], w[1]); });
    });
    ['年号', '単位', '曜日'].forEach((l) => (L.world[l] || []).forEach((it) => parts(it.text).forEach((w) => { const i = w.length > 1 || l === '年号' ? text.indexOf(w) : -1; if (i >= 0) put(it.id, 'same', i, i + w.length); })));
    out.count = n; return out;
  }

  /** 全話の結果を、設定ごとにまとめる */
  function gather(p, b, got, enabled) {
    const K = b.K; const F = NS.CrossFind; const L = listOf(b); const on = (id) => enabled[id] !== false; const row = Object.create(null); const make = (it) => (row[it.id] = { it, state: 'none', bad: [], maybe: [], same: [], sames: 0, looks: [], more: 0, hid: [] });
    const rows = L.items.map(make); const seen = Object.create(null); let count = 0; got.forEach(({ r }) => { count += r.count; Object.keys(r.seen).forEach((k) => { seen[k] = (seen[k] || 0) + r.seen[k]; }); });
    got.forEach(({ c, r }) => {
      const skip = new Set(c.ignored || []); const busy = Object.create(null); const at = (s, e, more) => Object.assign({ c: c.id, no: r.no, s, e, raw: r.text.slice(s, e) }, more); Object.keys(r.part.count).forEach((k) => { if (row[k]) row[k].sames += r.part.count[k]; });
      r.part.forEach((x) => {
        const q = row[x.id] || (x.id === L.words.id && (rows.push(make(L.words)), row[x.id])); if (!q) return; (busy[x.id] = busy[x.id] || []).push(x);
        if (x.how === 'same') { if (q.it.field !== 'name') q.sames++; if (q.same.length < LOOK.most) q.same.push(at(x.s, x.e)); return; }
        if (!on(x.rule)) return; const a = at(x.s, x.e, { rule: x.rule, key: x.key, say: x.say, fix: x.fix || '' }); const old = `${x.rule}|${a.raw}`; // 前の形の「無視」の印
        if (skip.has(x.key) || skip.has(old)) { if (!skip.has(x.key)) a.key = old; q.hid.push(a); } else q[x.how].push(a);
      });
      // 機械では決められない、関係のありそうな所（もう答えの出た文は除く）
      Object.keys(r.touches).forEach((id) => {
        const q = row[id]; if (!q) return; const l = []; r.touches[id].forEach((t) => { if ((busy[id] || []).some((x) => x.s < t.end && x.e > t.start)) return; const n = F.score(q.it, t, K, seen, count); if (n >= LOOK.score || (q.it.owner && n >= LOOK.low && t.keys.some((k) => k !== 'f:'))) l.push(at(t.start, t.end, { score: n })); });
        // 台詞と、その台詞をふくむ文のように重なる所は、関係のはっきりしている方だけにする（長い作品でも、ならべて1回見るだけで済むように）
        l.sort((x, y) => x.s - y.s || y.e - x.e); let z = null; l.forEach((x) => { if (z && x.s < z.e) { if (x.score > z.score) z = x; return; } if (z) q.looks.push(z); z = x; }); if (z) q.looks.push(z);
      });
    });
    const ok = new Map((p.crossOk || []).map((x) => { const [k, h] = x.split(' '); return [k, h || '']; })); const ai = new Map((p.crossAi || []).map((x) => [x.k, x])); const text = new Map(got.map(({ c, r }) => [c.id, [r, new Set(c.ignored || [])]]));
    const counts = { bad: 0, maybe: 0, look: 0, same: 0, none: 0 }; let also = 0;
    rows.forEach((q) => {
      q.key = okKey(q.it); q.ok = ok.has(q.key); q.looks.sort((x, y) => y.score - x.score || x.no - y.no || x.s - y.s);
      // はっきり近い所（score 以上）が少ないときは、うすい所も、近い順に first 件まで並べる（黙って落とさない）
      q.looks = q.looks.slice(0, Math.max(q.looks.filter((x) => x.score >= LOOK.score).length, LOOK.first)); q.saw = q.looks.slice(0, SAW).map((x) => hash(x.raw)).join('.'); const word = q.it.field === 'world' && /^(?:使わない言葉|文明の水準|世界の言葉)$/.test(q.it.label);
      // AI の見立て。もとにした文が、もう本文に無ければ、使わない
      const a = ai.get(q.key); const [r, skip] = (a && text.get(a.c)) || []; const i = r && a.t ? r.text.indexOf(a.t) : -1; q.ai = a && (a.v === 'q' || i >= 0) ? { v: a.v, why: a.w } : null;
      if (q.ai && a.v === 'x' && q.ok) q.ai = null; else if (q.ai && a.v === 'x') { const x = { c: a.c, no: r.no, s: i, e: i + a.t.length, raw: a.t, rule: 'ai', ai: true, key: `ai|${q.key}|${hash(a.t)}`, say: `AI の見立て：${a.w}`, fix: '' }; if (skip.has(x.key)) { q.hid.push(x); q.ai.v = 'q'; } else q.maybe.push(x); } // 「無視」にした見立ては、無かったことにする
      // 「確かめた」や AI の見立てのあとで、本文に新しく出てきた所だけを、もう一度見てもらう
      const seen1 = q.ok ? ok.get(q.key) : q.ai ? a.h : null; q.fresh = q.looks.length > 0; q.again = false;
      if (seen1 != null) { const s = new Set(seen1.split('.')); const l = q.looks.slice(0, SAW).filter((x) => !s.has(hash(x.raw))); q.fresh = l.length > 0; if (q.ok || q.ai.v !== 'q') { q.looks = l; q.again = q.fresh; } }
      q.more = Math.max(0, q.looks.length - LOOK.most); q.looks = q.looks.slice(0, LOOK.most); const sure = (q.ok || (q.ai && q.ai.v === 'o')) && !q.looks.length;
      q.state = q.bad.length ? 'bad' : q.maybe.length ? 'maybe' : sure || q.same.length || word ? 'same' : q.looks.length ? 'look' : 'none'; counts[q.state]++;
      // ほかの所で「合っている」「食い違い」と分かった設定でも、はっきり近いのに決められない所が残っていれば、「見てほしい」にも並べる（黙って落とさない）
      if (q.state !== 'look') { q.looks = q.looks.filter((x) => x.score >= LOOK.score); q.also = q.looks.length > 0; if (q.also) also++; else q.more = 0; }
    });
    return { id: p.id, sig: b.sig, at: Date.now(), rows, counts, also, chapters: got.length, chars: got.reduce((a, x) => a + (x.r.chars == null ? (x.r.chars = NS.Text.countChars(x.r.text)) : x.r.chars), 0), off: offOf(enabled), marks: marksOf(p, enabled), bodies: got.map((x) => [x.c.id, x.r.text]) };
  }
  const offOf = (enabled) => RULES.filter((id) => enabled && enabled[id] === false);
  /** 「無視」「確かめた」の印と、オフにしている項目（ほかの画面で変えたとき、一覧も作り直すため） */
  const marksOf = (p, enabled) => [offOf(enabled).join(' '), (p.crossOk || []).join('\t'), (p.crossAi || []).map((x) => x.k + x.v + x.h).join('\t')].concat(p.chapters.map((c) => (c.ignored || []).join('\t'))).join('\n');
  /** 前に調べた結果 res が、いまの作品（本文・設定・印）のものか */
  const fresh = (p, res, enabled) => !!res && res.id === p.id && res.bodies.length === p.chapters.length && res.bodies.every(([id, t], i) => p.chapters[i].id === id && p.chapters[i].body === t) && res.sig === sigOf(p) && res.marks === marksOf(p, enabled);
  /** 短い印（同じ文か・同じ設定かを見分けるため） */
  const hash = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };
  /** 設定ひとつの印。設定の中身を書き直したら、変わる（また見てもらうため） */
  const okKey = (it) => `${it.owner || 'world'}|${hash([it.owner || '', it.field, it.label, it.text].join('\n'))}`;
  const SAW = 40; // 「確かめた」とき・AI に見てもらったときに、覚えておく文の数（設定ひとつにつき）

  /** 「確かめた」の印を、付ける・取る（project.crossOk：設定の印と、そのとき見た文の印） */
  function confirm(p, q, on) { const l = (Array.isArray(p.crossOk) ? p.crossOk : []).filter((x) => x.split(' ')[0] !== q.key); if (on) { const had = (p.crossOk || []).find((x) => x.split(' ')[0] === q.key); l.push(`${q.key} ${[...new Set([...(had ? had.split(' ')[1] || '' : '').split('.'), ...q.saw.split('.')].filter(Boolean))].slice(-SAW * 2).join('.')}`); } p.crossOk = l; }

  // ───── AI に見てもらう（本人のキーで、ボタンを押したときだけ。送るのは js/ai.js の judgeSettings） ─────
  /** 1回に送る量の上限：設定の数・設定ひとつにつき見せる文の数・文の字数の合計 */
  const ASK = { rows: 40, places: 8, chars: 16000 };
  const TYPE = { character: '人物', place: '場所', term: '用語', org: '組織', creature: '生物' };
  /** まだ AI に見てもらっていない（または、見てもらったあとに新しい文が出てきた）「見てほしい」の設定 */
  const askable = (rows) => rows.filter((q) => (q.state === 'look' || q.also) && (!q.ai || q.fresh));
  /** その文と、前後の1文ずつ（だれの・何の話かが分かるように） */
  function around(t, s, e) {
    const end = /[。！？」』\n]/; let a = s; while (a > 0 && s - a < 80 && !(end.test(t[a - 1]) && t.slice(a, s).trim())) a--; let b = e; while (b < t.length && b - e < 80 && !(end.test(t[b]) && t.slice(e, b).trim())) b++; if (b < t.length && t[b] !== '\n') b++;
    const cut = (x) => NS.Text.stripRuby(x).replace(/\s*\n\s*/g, '／').replace(/^[／\s　]+|[／\s　]+$/g, ''); return `${cut(t.slice(a, s))}【${cut(t.slice(s, e))}】${cut(t.slice(e, b))}`;
  }
  /** AI に渡す文を作る。多すぎるときは、入る所まで（rows に入った分だけが、今回の分） */
  function askFor(p, list) {
    const rows = []; const places = []; const at = new Map(); const body = new Map(p.chapters.map((c) => [c.id, c.body || ''])); const lines = []; const marks = []; let chars = 0; const K = book && book.id === p.id ? book.K : null;
    for (const q of list) {
      if (rows.length >= ASK.rows || (rows.length && chars >= ASK.chars)) break; const nos = [];
      q.looks.slice(0, ASK.places).forEach((x) => { const k = `${x.c}\t${x.s}`; if (!at.has(k)) { const w = around(body.get(x.c) || '', x.s, x.e); places.push(x); at.set(k, places.length); marks.push(`P${places.length}［第${x.no}話］${w}`); chars += w.length; } nos.push('P' + at.get(k)); });
      rows.push(q); const it = q.it; const aka = it.owner && K ? K.names(it.owner).filter((n) => n !== it.name) : [];
      const who = it.owner ? `${it.name}（${TYPE[it.type] || ''}${aka.length ? `。別の呼び方：${aka.join('・')}` : ''}）` : it.field === 'timeline' ? '年表' : '世界観ルール'; const line = `S${rows.length} ${who}／${it.label}：${it.text.replace(/\s*\n\s*/g, '　')}　→ 見る文：${nos.join('・')}`; lines.push(line); chars += line.length;
    }
    return { rows, places, chars, text: `## 設定\n${lines.join('\n')}\n\n## 原稿から抜き出した文（【 】の中が、見てほしい文。前後は、話のつながり）\n${marks.join('\n')}` };
  }
  /** AI の答えを、作品に書きとめる（project.crossAi）。返すもの：{ x（食い違い）, o（合っている）, q（決められない） } の数 */
  function askTake(p, ask, items) {
    const V = { contradicts: 'x', matches: 'o', unclear: 'q' }; const n = { x: 0, o: 0, q: 0 }; const by = new Map(); (Array.isArray(items) ? items : []).forEach((x) => { const m = /^S?(\d+)$/.exec(String((x && x.setting) || '').trim()); if (m && !by.has(+m[1])) by.set(+m[1], x); });
    const add = ask.rows.map((q, i) => {
      const x = by.get(i + 1) || {}; const m = /(\d+)/.exec(String(x.place || '')); const at = m ? ask.places[+m[1] - 1] : null; let v = V[x.verdict] || 'q'; const why = String(x.reason || '').replace(/\s+/g, ' ').trim().slice(0, 200); if (v !== 'q' && (!at || !why)) v = 'q'; // もとにした文か、わけが無い答えは、使わない
      n[v]++; return { k: q.key, v, c: v === 'q' ? '' : at.c, t: v === 'q' ? '' : at.raw, w: v === 'q' ? '' : why, h: q.saw };
    });
    const now = new Set(add.map((x) => x.k)); p.crossAi = (Array.isArray(p.crossAi) ? p.crossAi : []).filter((x) => !now.has(x.k)).concat(add).slice(-3000); return n;
  }

  /** 覚えているものを忘れる（作品を閉じたとき） */
  function forget() { book = null; kept.clear(); }

  NS.Cross = { ENGINE, SLICE, load, ready, unable, has, read, quick, sweep, fresh, STATES, LOOK, ASK, okKey, confirm, askable, askFor, askTake, forget, sigOf, book: () => book };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
