if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 創作ノート（「アイデア」の中）のデータと、本文の読み取りの進め方。画面は js/views/notes.js
 *
 * ・はじめはオフ。オンにするまで、本文は読まない（読み取りの部品 ENGINE も読み込まない）。オンとオフは作品ごと
 * ・読み取りは、この端末の中だけで行う（AI は使わない。どこにも送らない）
 * ・読み取った結果は保存しない。開くたびに、いまの本文から作り直す（書き直した本文と、ずれないように）
 *   保存するのは、自分で書いたカードと、本人が直した記録（p.free。形は js/store.js の normFree）
 *     on … オン　cards … 自分で書いたカード　names … はっきり名前と分かったもの（添削で使う。前に読んだときのもの）
 *     ignore … 名前ではない言葉　kinds … { 言葉: 種類 }　same … { 別の呼び方: 名前 }　hide … ちがう、とした項目（「名前⇥項目⇥中身」）
 */
(function (NS) {
  'use strict';
  /** 読み取りの部品（合わせて約760KB。使うときに、この順で読み込む。tools/build.mjs もこの一覧を使う） */
  const ENGINE = ['js/vendor/ja-names.js', 'js/vendor/ja-words.js', 'js/jaread.js', 'js/gather-words.js', 'js/gather.js', 'js/gather-speak.js', 'js/gather-facts.js'];
  /** カードの種類（設定資料の種類と同じ言葉＋世界の決まり） */
  const GROUPS = [['character', '人物'], ['place', '場所'], ['org', '組織'], ['term', '用語・アイテム'], ['creature', '生物'], ['world', '世界の決まり']];
  const LABEL = {}; GROUPS.forEach(([k, l]) => { LABEL[k] = l; });
  const LETTER = { character: 'p', place: 'l', org: 'o', term: 't', creature: 'b' };
  const LISTS = [['places', 'place'], ['orgs', 'org'], ['things', 'term'], ['creatures', 'creature']];
  /** 種類を決めていないカード（「そのほか」）の印。画面の種類の名前と、ぶつからないように */
  const NONE = '\n';
  /** この値より下の「確かさ」は、「もしかすると」に入れる */
  const SURE = 0.7;
  /** 続けて動かす長さ（ミリ秒）。これを過ぎたら、画面に順番をゆずる */
  const SLICE = 24;

  const blank = () => ({ on: false, cards: [], ignore: [], kinds: {}, same: {}, hide: [], names: [] });
  const EMPTY = Object.freeze(blank());
  /** 読むとき */
  const of = (p) => (p && p.free) || EMPTY;
  /** 書くとき（無ければ作る） */
  const data = (p) => { if (!p.free) p.free = blank(); return p.free; };
  const isOn = (p) => of(p).on === true;
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  // ───── 読み取りの部品を読み込む ─────
  let ready = null;
  function load() {
    if (NS.GatherFacts) return Promise.resolve();
    if (!ready) {
      ready = (async () => {
        // 1ファイル版（file:// では import() でファイルを読めない）は、部品を中に持っている（tools/build.mjs）
        if (typeof globalThis.__tsuzuriGather === 'function') { globalThis.__tsuzuriGather(); return; }
        const url = (f) => new URL(f, location.href).href + (NS.VERSION ? '?v=' + NS.VERSION.id : '');
        ENGINE.forEach((f) => { try { const l = document.createElement('link'); l.rel = 'modulepreload'; l.href = url(f); document.head.appendChild(l); } catch (e) { /* 先に取り寄せられなくても、下で読み込む */ } });
        for (const f of ENGINE) await import(url(f));
      })().then(() => { if (!NS.GatherFacts) throw new Error('読み取りの部品がそろいません'); }).catch((e) => { ready = null; throw e; });
    }
    return ready;
  }

  /** 読み取りの部品が、もう読み込んである */
  const loaded = () => !!NS.GatherFacts;

  // ───── 読み取りに渡すもの ─────
  /** 設定資料にある名前と、本人が決めたこと */
  function options(p) {
    const f = of(p); const kinds = {}; const same = {};
    (p.entries || []).forEach((e) => {
      const k = LETTER[e.type]; const name = String(e.name || '').trim(); if (!k || !name) return;
      if (!has(kinds, name)) kinds[name] = k;
      (e.aliases || []).forEach((a) => { const w = String(a || '').trim(); if (w && w !== name && !has(kinds, w)) { kinds[w] = k; if (k === 'p') same[w] = name; } });
    });
    Object.keys(f.kinds).forEach((w) => { if (LETTER[f.kinds[w]]) kinds[w] = LETTER[f.kinds[w]]; });
    Object.keys(f.same).forEach((w) => { if (!isNarr(w)) same[w] = f.same[w]; });
    f.ignore.forEach((w) => { delete kinds[w]; });
    return { kinds, same, ignore: f.ignore.slice() };
  }
  /** 名前の分からない語り手（「語り手（おれ）」） */
  const isNarr = (w) => /^語り手（/.test(w);

  // ───── 読み取り ─────
  // 最後に読んだもの（1つの作品の分だけ覚える。本文は、作品のデータと同じ文字列を指すだけ）
  let last = null; // { id, texts, opts, view }
  let job = null;  // { p, texts, opts, at, stop, promise }
  const watchers = new Set();
  const tell = () => watchers.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });

  const textsOf = (p) => (p.chapters || []).map((c) => ({ id: c.id, title: c.title || '', body: c.body || '' }));
  const sameTexts = (a, b) => a.length === b.length && a.every((c, i) => c.id === b[i].id && c.title === b[i].title && c.body === b[i].body);
  const optKey = (p) => JSON.stringify(options(p));

  /** 最後に読んだ結果（この作品のものだけ。本文が変わったあとの、古いものも返す） */
  const result = (p) => (last && p && last.id === p.id ? last.view : null);
  /** 最後に読んだときから、本文も、決めたことも変わっていない */
  const fresh = (p) => !!result(p) && last.opts === optKey(p) && sameTexts(last.texts, textsOf(p));
  const progress = (p) => (job && p && job.p.id === p.id ? job.at : null);

  const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const rest = () => new Promise((r) => setTimeout(r, 0));

  /** 全話を読む。もう読んであれば、それを返す。途中で stop() されたら null */
  function read(p, opt) {
    if (!isOn(p)) return Promise.resolve(null);
    const force = opt && opt.force; const texts = textsOf(p); const opts = optKey(p);
    if (!force && fresh(p)) return Promise.resolve(last.view);
    if (job && job.p.id === p.id && !job.stop && job.opts === opts && sameTexts(job.texts, texts)) return job.promise;
    if (job) job.stop = true;
    const me = job = { p, texts, opts, at: 0, stop: false };
    me.promise = (async () => {
      try {
        await rest(); await load(); if (me.stop) return null;
        const it = NS.GatherFacts.reader(texts, JSON.parse(opts)); let t = now(); let r = it.next();
        while (!r.done) {
          if (now() - t > SLICE) { me.at = r.value; tell(); await rest(); if (me.stop) return null; t = now(); }
          r = it.next();
        }
        await rest(); if (me.stop) return null; // まとめ・画面を作るのは、それぞれ別の番に（1回の仕事を長くしない）
        const view = digest(r.value, texts, p); await rest(); if (me.stop) return null;
        last = { id: p.id, texts, opts, view };
        if (isOn(p)) data(p).names = sureNames(view); // 次に添削で使う（保存は、次に作品を保存するとき）
        return view;
      } finally { if (job === me) job = null; tell(); }
    })();
    tell();
    return me.promise;
  }
  /** 読むのをやめる（画面を離れたとき など） */
  function stop() { if (job) { job.stop = true; job = null; } }
  function forget() { stop(); last = null; }

  // ───── 結果を、画面に出す形にする ─────
  const tidy = (s) => String(s || '').replace(/[\s　]*\n+[\s　]*/g, ' ').replace(/^[\s　]+|[\s　]+$/g, '');

  function digest(R, texts, p) {
    const G = NS.Gather; const LAB = NS.GatherFacts.LABEL;
    /** 本文の、書いてある所。位置は、もとの本文（ルビの記号も数える）での位置 */
    const spot = (w) => {
      const d = R.docs[w.ch]; let s = w.s; let e = w.e;
      if (!(e > s)) { const x = d.text; s = Math.max(x.lastIndexOf('\n', w.s - 1), x.lastIndexOf('。', w.s - 1)) + 1; const z = x.slice(w.s).search(/[。\n]/); e = z < 0 ? x.length : w.s + z + 1; if (w.s === 0 && w.e === 0) return null; }
      while (s < e && /[\s　]/.test(d.text[s])) s++;
      const text = tidy(d.text.slice(s, e)); if (!text) return null;
      const rs = G.rawPos(d, s); const re = G.rawPos(d, e); return { id: texts[w.ch].id, no: w.ch, s: rs, e: re, text, raw: texts[w.ch].body.slice(rs, re) }; // raw … もとの本文のまま（書き直したあとに、探すとき）
    };
    const spots = (l) => { const out = []; (l || []).slice().sort((a, b) => a.ch - b.ch || a.s - b.s).forEach((w) => { if (out.length >= 4) return; const q = spot(w); if (q && !out.some((z) => z.no === q.no && z.s < q.e && q.s < z.e)) out.push(q); }); return out; };
    const ORDER = NS.GatherFacts.ORDER; const byId = {}; R.people.forEach((g) => { byId[g.id] = g; });
    const people = R.people.map((g) => {
      const facts = g.sex ? [{ k: 'sex', label: '性別', val: g.sex, norm: g.sex, note: '', sure: 1, at: [] }] : [];
      ORDER.forEach((k) => (g.facts[k] || []).forEach((f) => { facts.push({ k, label: LAB[k], val: valText(f, k), norm: f.norm, note: f.was ? '昔' : f.seems ? '見た目' : '', sure: f.sure, at: spots(f.at) }); }));
      return {
        type: 'character', name: g.name, forms: g.forms.slice(), reading: g.reading || '', n: g.n, sure: !!g.sure, nameless: !!g.nameless, narrator: !!g.narrator || !!g.nameless, sex: g.sex || '',
        chs: g.chs.slice(), first: g.first ? { id: texts[g.first.ch].id, no: g.first.ch, s: G.rawPos(R.docs[g.first.ch], g.first.pos) } : null,
        facts, rels: relsOf(g, byId, spots), calls: (g.calls || []).map((c) => c[0]), quotes: spots(g.quotes),
      };
    });
    const V = { at: Date.now(), chars: texts.reduce((a, c) => a + NS.Text.countChars(c.body), 0), chapters: texts.length, people, world: [], maybe: R.maybe.map((c) => ({ name: c.name, n: c.n, at: c.first ? spots([{ ch: c.first.ch, s: c.first.pos, e: c.first.pos }]) : [] })) };
    LISTS.forEach(([k, type]) => { V[k] = R[k].map((c) => ({ type, name: c.name, forms: [c.name], n: c.n, sure: !!c.sure, kind: c.kind || '', chs: c.chs.slice(), first: c.first ? { id: texts[c.first.ch].id, no: c.first.ch, s: G.rawPos(R.docs[c.first.ch], c.first.pos) } : null, facts: [], rels: [], calls: [], quotes: spots(c.quotes) })); });
    V.world = R.world.map((w) => spot(w)).filter(Boolean).sort((a, b) => a.no - b.no || a.s - b.s);
    // 名前の分からない語り手を、本人が「この人」と決めてある
    const same = of(p).same;
    V.people.filter((g) => g.nameless && has(same, g.name)).forEach((g) => { const to = V.people.find((h) => h !== g && h.forms.includes(same[g.name])); if (to) absorb(V, to, g); });
    return V;
  }
  const valText = (f, k) => String(f.val || '') + (k === 'age' && /[0-9０-９〇一二三四五六七八九十百千]$/.test(f.val) ? '歳' : '') + (f.lived && !/生き/.test(f.val) ? '（生きてきた長さ）' : '');
  function absorb(V, to, g) {
    g.facts.forEach((f) => { const o = to.facts.find((z) => z.k === f.k && String(z.norm) === String(f.norm)); if (o) { o.sure = Math.max(o.sure, f.sure); o.at = o.at.concat(f.at).slice(0, 4); } else to.facts.push(f); });
    const ORDER = ['sex'].concat(NS.GatherFacts.ORDER); if (to.facts.filter((f) => f.k === 'sex').length > 1) to.facts.splice(to.facts.findIndex((f) => f.k === 'sex'), 1);
    to.facts.sort((a, b) => ORDER.indexOf(a.k) - ORDER.indexOf(b.k));
    g.rels.forEach((r) => { if (r.name !== to.name && !to.rels.some((z) => z.name === r.name)) to.rels.push(r); }); to.n += g.n; to.narrator = true; to.merged = (to.merged || []).concat(g.name); if (!to.sex) to.sex = g.sex;
    to.chs = Array.from(new Set(to.chs.concat(g.chs))).sort((a, b) => a - b); V.people.splice(V.people.indexOf(g), 1);
    V.people.forEach((h) => { h.rels = h.rels.filter((r) => !(h === to && r.name === g.name)); h.rels.forEach((r) => { if (r.name === g.name) { r.text = r.text.replace(g.name, to.name); r.name = to.name; } }); });
  }
  // 「マルタ（師匠）」と「マルタの弟子」は、同じこと
  const BACK = [['師匠', '弟子'], ['先生', '生徒|教え子'], ['兄|姉', '弟|妹'], ['父|母|父親|母親', '息子|娘|子|長男|長女|次男|次女'], ['祖父|祖母', '孫'], ['おじ|おば|叔父|叔母|伯父|伯母', '甥|姪'], ['主人|主|主君', '従者|執事|侍女|部下|家臣|召使い'], ['上司', '部下'], ['先輩', '後輩'], ['夫', '妻']].map(([a, b]) => [new RegExp('^(?:' + a + ')$'), new RegExp('^(?:' + b + ')$')]);
  const mirror = (a, b) => a === b || BACK.some(([x, y]) => (x.test(a) && y.test(b)) || (x.test(b) && y.test(a)));
  /** つながり：ほかの人が先（「マルタ（師匠）」）。同じ相手の、裏返しの言い方は1つにする */
  function relsOf(g, byId, spots) {
    const out = []; const add = (r) => { const z = r.name && out.find((o) => o.name === r.name && mirror(o.k, r.k)); if (z) { z.at = z.at.concat(r.at).slice(0, 4); z.sure = Math.max(z.sure, r.sure); } else out.push(r); };
    g.rels.forEach((r) => { if (r.b === g.id && byId[r.a]) add({ name: byId[r.a].name, k: r.k, text: `${byId[r.a].name}（${r.k}）`, sure: r.sure, at: spots(r.at) }); });
    g.rels.forEach((r) => { if (r.a !== g.id) return; const b = r.b && byId[r.b]; add(b ? { name: b.name, k: r.k, text: `${b.name}の${r.k}`, sure: r.sure, at: spots(r.at) } : { name: '', k: r.k, text: `だれかの${r.k}`, sure: Math.min(r.sure, SURE - 0.01), at: spots(r.at) }); });
    return out;
  }

  // ───── 画面と添削で使う ─────
  /** ふつうの言葉でもある名前（「大学」「マダム」）は、人のあだ名として何度も出てくるときだけ、名前とみなす（添削の知らせを、消しすぎないように） */
  const plain = (w, n, person) => !!(NS.Gather && NS.Gather.common(w)) && !(person && n >= 5);
  const sureNames = (V) => { const s = new Set(); V.people.filter((g) => g.sure && !g.nameless).forEach((g) => g.forms.forEach((f) => { if (f.length > 1 && !isNarr(f) && !plain(f, g.n, true)) s.add(f); })); LISTS.forEach(([k]) => V[k].forEach((c) => { if (c.sure && c.name.length > 1 && !plain(c.name)) s.add(c.name); })); return Array.from(s).slice(0, 600); };
  const factKey = (name, k, val) => [name, k, val].join('\t');
  const hidden = (p, g, k, val) => of(p).hide.some((h) => { const [n, a, b] = h.split('\t'); return a === k && b === val && g.forms.includes(n); });
  const entryOf = (p, g) => { const l = (p.entries || []).filter((e) => [e.name].concat(e.aliases || []).some((w) => w && g.forms.includes(w))); return l.find((e) => e.type === g.type) || null; };
  const cardOf = (p, g) => of(p).cards.find((c) => c.from && c.group === g.type && g.forms.includes(c.from)) || null;

  /** 本文から抜き出した文（「これはちがう」とした文は出さない） */
  const quotes = (p, g) => g.quotes.filter((q) => !hidden(p, g, 'quote', q.text));

  /**
   * 種類ごとの、画面に出すもの
   * { type, label, found: [読み取ったもの（まだ書き足していない）], own: [自分で書いたカード], names: [名前だけの人物] }
   */
  function sections(p) {
    const f = of(p); const V = f.on ? result(p) : null; const out = [];
    const cards = f.cards.slice().sort((a, b) => (b.pinned - a.pinned) || (b.updatedAt - a.updatedAt));
    const list = { character: 'people' }; LISTS.forEach(([k, t]) => { list[t] = k; });
    GROUPS.forEach(([type, label]) => {
      const own = cards.filter((c) => c.group === type); const all = V && list[type] ? V[list[type]].filter((g) => g.sure && !f.ignore.includes(g.name) && !cardOf(p, g)) : [];
      const facts = (g) => g.facts.filter((x) => x.k !== 'sex' && !hidden(p, g, x.k, x.val)).length + g.rels.filter((r) => !hidden(p, g, 'rel', r.text)).length + quotes(p, g).length;
      const found = type === 'character' ? all.filter((g) => facts(g) || g.nameless) : all; const names = type === 'character' ? all.filter((g) => !facts(g) && !g.nameless) : [];
      const world = V && type === 'world' ? V.world.filter((q) => !f.hide.includes(factKey('', 'world', q.text)) && !own.some((c) => c.body.includes(q.text))) : [];
      out.push({ type, label, own, found, names, world, count: own.length + found.length + names.length + world.length });
    });
    const more = []; cards.forEach((c) => { if (!LABEL[c.group] && !more.includes(c.group)) more.push(c.group); });
    more.forEach((g) => { const own = cards.filter((c) => c.group === g); out.push({ type: g || NONE, label: g || 'そのほか', own, found: [], names: [], world: [], free: true, count: own.length }); });
    return out;
  }
  /** まだ種類の分からない言葉（読み取りが、はっきり決められなかったもの） */
  function unsure(p) {
    const V = isOn(p) ? result(p) : null; if (!V) return []; const f = of(p); const out = [];
    [['people', 'character']].concat(LISTS).forEach(([k, type]) => V[k].forEach((g) => { if (!g.sure && !g.nameless) out.push({ name: g.name, n: g.n, guess: type, at: (g.quotes.length ? g.quotes : g.facts.reduce((a, x) => a.concat(x.at), [])).slice(0, 1), first: g.first }); }));
    V.maybe.forEach((c) => out.push({ name: c.name, n: c.n, guess: '', at: c.at, first: null }));
    return out.filter((c) => !f.ignore.includes(c.name) && !has(f.kinds, c.name)).sort((a, b) => b.n - a.n);
  }
  /** 書き足したカードにまだ無い、本文から見つかったこと */
  function news(p, card) {
    const g = foundOf(p, card); if (!g) return [];
    const text = card.rows.map((r) => r.v).concat(card.body).join('\n'); const known = (v) => text.includes(v.replace(/（昔）|（見た目）/g, ''));
    return g.facts.filter((x) => x.sure >= SURE && !hidden(p, g, x.k, x.val) && !known(x.val)).map((x) => ({ label: x.label, val: x.val + (x.note ? `（${x.note}）` : '') }))
      .concat(g.rels.filter((r) => r.sure >= SURE && !hidden(p, g, 'rel', r.text) && !known(r.text)).map((r) => ({ label: 'つながり', val: r.text })));
  }
  /** 書き足したカードの元になった、本文から見つかったもの */
  function foundOf(p, card) {
    const V = isOn(p) ? result(p) : null; if (!V || !card.from || !LETTER[card.group]) return null;
    const l = card.group === 'character' ? V.people : V[LISTS.find(([, t]) => t === card.group)[0]]; return l.find((x) => x.forms.includes(card.from)) || null;
  }

  // ───── 添削で使う名前 ─────
  let skimmed = { body: null, key: '', names: [] };
  /** いま書いている話だけを、すぐ読む（名前だけ。1話なら一瞬）。部品がまだ読み込まれていなければ null */
  function skim(p, body) {
    if (!isOn(p) || !NS.Gather) return null; const key = optKey(p); if (skimmed.body === body && skimmed.key === key) return skimmed.names;
    const G = NS.Gather; const o = JSON.parse(key); const bag = new Map(); const d = G.prepare({ id: 'x', title: '', body }, 0); G.scan(d, bag, { people: new Map(), titles: '' }); G.known([d], bag, o.kinds);
    const R = G.settle(bag, [d], o); const s = new Set(); R.people.forEach((g) => { if (g.sure) g.forms.forEach((f) => { if (f.length > 1 && !(g.guard || []).includes(f) && !plain(f, g.n, true)) s.add(f); }); }); LISTS.forEach(([k]) => R[k].forEach((c) => { if (c.sure && c.name.length > 1 && !plain(c.name)) s.add(c.name); }));
    skimmed = { body, key, names: Array.from(s) }; return skimmed.names;
  }
  /** はっきり名前と分かったもの（オンのときだけ。オフなら空）。body … いま書いている話の本文も読む（読み取りの部品が、もう読み込んであるとき） */
  function names(p, body) {
    if (!isOn(p)) return []; const f = of(p); const s = new Set(f.names); (body != null && skim(p, body) || []).forEach((w) => s.add(w)); Object.keys(f.kinds).forEach((w) => s.add(w)); f.ignore.forEach((w) => s.delete(w)); return Array.from(s);
  }

  // ───── テキスト ─────
  function toText(p) {
    const f = of(p); const out = [`${p.title || '無題'}　創作ノート`, '']; const V = f.on ? result(p) : null;
    if (V) out.push('夢筆が本文を読んで自動で書き出したものと、自分で書いたものです。', '自動の分には、見落としやまちがいもあります。「？」は、はっきりしないものです。', '');
    const ch = (q) => `第${q.no + 1}話`; const head = (name, yomi, note) => `■ ${name || '（無題）'}${yomi ? `（${yomi}）` : ''}${note ? '　' + note : ''}`;
    sections(p).forEach((s) => {
      if (!s.count) return; out.push(`【${s.label}】`, '');
      s.own.forEach((c) => { out.push(head(c.title, c.reading, '')); c.rows.forEach((r) => { if (r.k || r.v) out.push(`　${r.k || '（項目）'}：${r.v.replace(/\n/g, '\n　　')}`); }); if (c.body.trim()) out.push(c.body.trim()); out.push(''); });
      s.found.forEach((g) => {
        out.push(head(g.name, g.reading, g.kind)); rows(p, g).forEach((r) => out.push(`　${r.label}：${r.vals.map((v) => v.text + (v.sure < SURE ? '？' : '')).join('、')}`));
        if (g.calls.length) out.push(`　呼ばれ方：${g.calls.join('、')}`); quotes(p, g).forEach((q) => out.push(`　「${q.text}」（${ch(q)}）`)); out.push('');
      });
      if (s.names.length) out.push('ほかに名前が出てくる人物：' + s.names.map((g) => g.name).join('、'), '');
      s.world.forEach((q) => out.push(`・${q.text}（${ch(q)}）`)); if (s.world.length) out.push('');
    });
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }
  /** 1人（1つ）の、項目ごとの行。確かなものが先、「もしかすると」はあと */
  function rows(p, g) {
    const out = []; const row = (k, label) => { let r = out.find((x) => x.k === k); if (!r) { r = { k, label, vals: [] }; out.push(r); } return r; };
    g.facts.forEach((x) => { if (!hidden(p, g, x.k, x.val)) row(x.k, x.label).vals.push({ text: x.val + (x.note ? `（${x.note}）` : ''), val: x.val, norm: x.norm, note: x.note, sure: x.sure, at: x.at }); });
    g.rels.forEach((r) => { if (!hidden(p, g, 'rel', r.text)) row('rel', 'つながり').vals.push({ text: r.text, val: r.text, norm: r.text, note: '', sure: r.sure, at: r.at, rel: r }); });
    // 年齢や瞳の色のように、1つに決まるはずのことが2通り書いてある
    out.forEach((r) => { if (!['age', 'birth', 'height', 'eyes'].includes(r.k)) return; const u = new Set(r.vals.filter((v) => v.sure >= SURE && !v.note).map((v) => String(v.norm))); r.two = u.size > 1; });
    return out;
  }

  NS.Notes = { ENGINE, GROUPS, LABEL, LETTER, SURE, NONE, of, data, isOn, load, ready: loaded, read, stop, forget, result, fresh, progress, watch: (fn) => { watchers.add(fn); return () => watchers.delete(fn); }, options, sections, unsure, news, foundOf, rows, quotes, names, skim, sureNames, entryOf, cardOf, factKey, hidden, toText, isNarr };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
