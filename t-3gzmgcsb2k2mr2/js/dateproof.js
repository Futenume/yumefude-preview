if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 書いた日の証拠（「この日に、この文章があった」ことを、あとから示せるように残す）
 *
 * しくみは OpenTimestamps（https://opentimestamps.org/ 。だれでも無料で使える、公開された決まり）：
 *   1. 本文を1つのテキストファイル（下の file1）にして、SHA-256 の記号（32バイト）にする
 *   2. その記号に、毎回ちがう乱数16バイトを付けて、もう一度 SHA-256 にする。外へ送るのは、この32バイトだけ
 *      （公式の道具と同じ。記録所には、本文も、題名も、同じ文章を2度送ったかどうかも分からない）
 *   3. 記録所は、集まった記号を1つにまとめて、ビットコインの取引に入れる。ブロックに入るまで、数時間から1日ほどかかる
 *      （記録所のプログラム otsd の初めの設定は、取引と取引の間が6時間以上・6回の確認を待つ）
 *   4. あとで記録所に聞くと、「送った記号 → ブロックに入った記号」の道すじが返る。それを書き足したものが、証明のファイル（.ots）
 *   5. ブロックの見出し（80バイト）を公開の台帳から読み、道すじの行き先と合うことと、ブロックの時刻を確かめる
 * 示せるのは「この時刻より前に、この文章があった」こと。だれが書いたかの証明や、裁判での保証ではない。
 *
 * 保存：作品のデータ（project:）には、何も足さない。別の名前に置く（js/store.js）
 *   dateproof:<作品の id>            … 自動で残すかどうかと、記録の一覧（日時・記号・証明）
 *   dateproofText:<作品の id>:<鍵>   … その時の、それぞれの話の本文。同じ本文は1つだけ（1話だけ直した日は、1話の分だけ増える）
 *   どちらも、アプリのロックをかけているときは暗号化される。作品を完全に消すと、いっしょに消える
 * はじめはオフ。使う人が、作品ごとに「この作品で始める」を押したときだけ動く（js/views/dateproof-dialog.js）
 */
(function (NS) {
  'use strict';

  // ───── 相手のアドレス（index.html の通信の決まり〔CSP〕と、privacy.html・README にも、同じ所を書く） ─────
  /** 記号を送る所（公式の道具の、はじめの設定にある所のうち、ブラウザから送れるもの） */
  const POOLS = ['https://a.pool.opentimestamps.org', 'https://b.pool.opentimestamps.org', 'https://a.pool.eternitywall.com'];
  /** 受け取った記録所のアドレスは、返事の中に書いてある。ここに合う所にだけ、続きを聞きに行く */
  const HOMES = /^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.calendar\.(?:opentimestamps\.org|eternitywall\.com)$/;
  /** ブロックの見出しを読む、公開の台帳（1つ目がだめなら、2つ目） */
  const BOOKS = ['https://blockstream.info/api', 'https://mempool.space/api'];
  /** 公式の道具（ots stamp）と同じく、2か所が受け取れば、そろったとみなす。足りないときは、あとで残りの所にも送る */
  const ENOUGH = 2;
  const ACCEPT = 'application/vnd.opentimestamps.v1';
  const WAIT_NET = 15000;

  const bad = (m) => { const e = new Error(m); e.code = 'BAD_PROOF'; return e; };

  // ───── バイトの小道具 ─────
  const te = new TextEncoder();
  const hex = (u8) => { let s = ''; for (const b of u8) s += (b < 16 ? '0' : '') + b.toString(16); return s; };
  const unhex = (s) => {
    if (typeof s !== 'string' || s.length % 2 || !/^[0-9a-f]*$/.test(s)) throw bad('記号の形が正しくありません');
    const u = new Uint8Array(s.length / 2);
    for (let i = 0; i < u.length; i++) u[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
    return u;
  };
  const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, i + 8192)); return btoa(s); };
  const unb64 = (s) => { const t = atob(s); const u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u; };
  const join = (list) => { let n = 0; for (const x of list) n += x.length; const u = new Uint8Array(n); n = 0; for (const x of list) { u.set(x, n); n += x.length; } return u; };
  const cmp = (a, b) => { const n = Math.min(a.length, b.length); for (let i = 0; i < n; i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };
  const same = (a, b) => !!a && !!b && a.length === b.length && cmp(a, b) === 0;
  const hash = async (name, u8) => new Uint8Array(await globalThis.crypto.subtle.digest(name, u8));
  const sha256 = (u8) => hash('SHA-256', u8);

  // ───── 証明のファイル（.ots）の読み書き ─────
  // 形は、公式の部品 python-opentimestamps の core/timestamp.py・op.py・notary.py・serialize.py に合わせた（プログラムは写していない）。
  // 1本の木：節（node）に、証言（atts）と、次へ進む計算（ops）がぶら下がる
  const MAGIC = join([te.encode('\u0000OpenTimestamps\u0000\u0000Proof\u0000'), unhex('bf89e2e884e89294')]);
  const SHA256 = 0x08, APPEND = 0xf0;
  const OPS = {
    0x02: { run: (m) => hash('SHA-1', m) }, 0x03: {}, 0x08: { run: sha256 }, 0x67: {}, // 0x03（RIPEMD-160）と 0x67（Keccak）は、ブラウザでは計算できない。読むだけ
    0xf0: { arg: true, run: (m, a) => join([m, a]) }, 0xf1: { arg: true, run: (m, a) => join([a, m]) },
    0xf2: { run: (m) => m.slice().reverse() }, 0xf3: { run: (m) => te.encode(hex(m)) },
  };
  const PENDING = '83dfe30d2ef90c8e', BITCOIN = '0588960d73d71901';
  const MAX_DEPTH = 256, MAX_BYTES = 4096, MAX_REPLY = 10000, MAX_FILE = 100000;

  function reader(u8) {
    let i = 0;
    const r = {
      byte() { if (i >= u8.length) throw bad('証明が途中で切れています'); return u8[i++]; },
      take(n) { if (i + n > u8.length) throw bad('証明が途中で切れています'); i += n; return u8.slice(i - n, i); },
      uint() { let v = 0, m = 1; for (let k = 0; k < 7; k++) { const b = r.byte(); v += (b & 127) * m; if (b < 128) return v; m *= 128; } throw bad('証明の中の数が大きすぎます'); },
      bytes(max, min) { const n = r.uint(); if (n > max || n < (min || 0)) throw bad('証明の中の長さが正しくありません'); return r.take(n); },
      end() { if (i !== u8.length) throw bad('証明の終わりに、余分なものがあります'); },
    };
    return r;
  }
  const uint = (n) => { const out = []; do { const b = n % 128; n = Math.floor(n / 128); out.push(n ? b + 128 : b); } while (n); return Uint8Array.from(out); };
  const bytes = (u8) => join([uint(u8.length), u8]);

  function readTree(r, depth) {
    if (depth > MAX_DEPTH) throw bad('証明が深すぎます');
    const node = { atts: [], ops: [] };
    const one = (tag) => {
      if (tag === 0) { add(node, { atts: [{ tag: hex(r.take(8)), data: r.bytes(8192) }], ops: [] }); return; }
      const op = OPS[tag];
      if (!op) throw bad('証明に、知らない計算があります');
      const arg = op.arg ? r.bytes(MAX_BYTES, 1) : null;
      add(node, { atts: [], ops: [{ tag, arg, to: readTree(r, (depth || 0) + 1) }] });
    };
    let tag = r.byte();
    while (tag === 0xff) { one(r.byte()); tag = r.byte(); }
    one(tag);
    return node;
  }
  /** 木 b を、同じ記号から始まる木 a に合わせる */
  function add(a, b) {
    for (const x of b.atts) if (!a.atts.some((y) => y.tag === x.tag && same(y.data, x.data))) a.atts.push(x);
    for (const o of b.ops) {
      const mine = a.ops.find((y) => y.tag === o.tag && (o.arg ? same(y.arg, o.arg) : true));
      if (mine) add(mine.to, o.to); else a.ops.push(o);
    }
    return a;
  }
  /** 証言の中身：待っている（どの記録所か）／ビットコインのブロック（何番か）／ほか */
  function tell(att) {
    try {
      const r = reader(att.data);
      if (att.tag === PENDING) {
        const uri = String.fromCharCode.apply(null, r.bytes(1000)); r.end();
        if (!/^[A-Za-z0-9._/:-]*$/.test(uri)) throw bad('記録所のアドレスが正しくありません');
        return { kind: 'pending', uri: uri.replace(/\/$/, '') };
      }
      if (att.tag === BITCOIN) { const height = r.uint(); r.end(); return { kind: 'bitcoin', height }; }
    } catch (_e) { /* 形が正しくない証言は、数に入れない */ }
    return { kind: 'other' };
  }
  // 並べ方は、公式の部品と同じ（証言は、種類 → 中身。計算は、種類 → 付ける値）。同じ証明が、いつも同じファイルになるように
  const attOrder = (a, b) => {
    if (a.tag !== b.tag) return a.tag < b.tag ? -1 : 1;
    const x = tell(a), y = tell(b);
    if (x.kind === 'pending' && y.kind === 'pending') return x.uri < y.uri ? -1 : x.uri > y.uri ? 1 : 0;
    if (x.kind === 'bitcoin' && y.kind === 'bitcoin') return x.height - y.height;
    return cmp(a.data, b.data);
  };
  const opOrder = (a, b) => a.tag - b.tag || (a.arg && b.arg ? cmp(a.arg, b.arg) : 0);
  function writeTree(node, out) {
    const list = node.atts.slice().sort(attOrder).map((a) => () => out.push(Uint8Array.of(0), unhex(a.tag), bytes(a.data)))
      .concat(node.ops.slice().sort(opOrder).map((o) => () => { out.push(Uint8Array.of(o.tag)); if (o.arg) out.push(bytes(o.arg)); writeTree(o.to, out); }));
    if (!list.length) throw bad('証明が空です');
    list.forEach((fn, i) => { if (i < list.length - 1) out.push(Uint8Array.of(0xff)); fn(); });
    return out;
  }
  function readReply(u8) { const r = reader(u8); const t = readTree(r); r.end(); return t; }
  function readFile(u8) {
    const r = reader(u8);
    if (u8.length > MAX_FILE || !same(r.take(MAGIC.length), MAGIC)) throw bad('OpenTimestamps の証明のファイルではありません');
    if (r.uint() !== 1) throw bad('この証明は、新しすぎて読めません');
    if (r.byte() !== SHA256) throw bad('SHA-256 の証明だけを読めます');
    const digest = r.take(32); const tree = readTree(r); r.end();
    return { digest, tree };
  }
  const writeFile = (digest, tree) => join([MAGIC, uint(1), Uint8Array.of(SHA256), digest].concat(writeTree(tree, [])));

  /** 木の節ごとに、そこまで計算した記号（msg）を入れる。計算できない枝は null */
  async function fill(node, msg) {
    node.msg = msg;
    for (const o of node.ops) {
      let m = null;
      const run = OPS[o.tag].run;
      if (msg && run) m = await run(msg, o.arg);
      if (m && m.length > MAX_BYTES) throw bad('証明の中の計算が大きすぎます');
      await fill(o.to, m);
    }
    return node;
  }
  function walk(node, fn) { node.atts.forEach((a) => fn(node, tell(a))); node.ops.forEach((o) => walk(o.to, fn)); }
  /** まだ待っている所（聞きに行ける記録所だけ）と、ブロックに入った所 */
  function look(tree) {
    const waits = [], blocks = [];
    walk(tree, (node, a) => {
      if (!node.msg) return;
      if (a.kind === 'pending' && HOMES.test(a.uri)) waits.push({ node, uri: a.uri });
      if (a.kind === 'bitcoin' && node.msg.length === 32) blocks.push({ height: a.height, root: node.msg });
    });
    return { waits, blocks: blocks.sort((x, y) => x.height - y.height) };
  }
  /** 送る前の木：本文の記号 → 乱数を付ける → SHA-256。leaf の msg が、外へ送る32バイト */
  async function plant(digest, nonce) {
    const leaf = { atts: [], ops: [] };
    const tree = { atts: [], ops: [{ tag: APPEND, arg: nonce, to: { atts: [], ops: [{ tag: SHA256, arg: null, to: leaf }] } }] };
    await fill(tree, digest);
    return { tree, leaf };
  }

  // ───── 通信 ─────
  /** 1つ読む。大きすぎる返事は、読むのをやめる。見つからない（404）は null */
  async function talk(url, opts, max) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), WAIT_NET);
    try {
      const res = await fetch(url, Object.assign({ mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal: ctl.signal }, opts || {}));
      if (res.status === 404) return null;
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const got = []; let n = 0;
      const rd = res.body.getReader();
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        n += value.length;
        if (n > max) { rd.cancel().catch(() => {}); throw bad('返事が大きすぎます'); }
        got.push(value);
      }
      return join(got);
    } finally { clearTimeout(timer); }
  }
  /** 記号を送る。返ってきた木は、その記号から計算できて、証言が入っているものだけを受け取る */
  async function post(pool, msg) {
    const u8 = await talk(pool + '/digest', { method: 'POST', headers: { Accept: ACCEPT }, body: msg }, MAX_REPLY);
    if (!u8) throw bad('記録所が見つかりません');
    const tree = await fill(readReply(u8), msg);
    const { waits, blocks } = look(tree);
    if (!waits.length && !blocks.length) throw bad('記録所の返事に、証言がありません');
    return tree;
  }
  /** 続きを聞く。まだブロックに入っていなければ null */
  async function more(uri, msg) {
    const u8 = await talk(`${uri}/timestamp/${hex(msg)}`, { headers: { Accept: ACCEPT } }, MAX_REPLY);
    return u8 ? fill(readReply(u8), msg) : null;
  }
  /** ブロックの見出し（80バイト）から、まとめた記号と時刻を取り出す。見出しの SHA-256（2回）が、ブロックの名前と合うかも確かめる */
  async function readHeader(name, u8) {
    if (u8.length !== 80) throw bad('ブロックの見出しの長さが違います');
    if (hex((await sha256(await sha256(u8))).reverse()) !== name) throw bad('ブロックの見出しが、ブロックの名前と合いません');
    return { root: u8.slice(36, 68), time: new DataView(u8.buffer, u8.byteOffset).getUint32(68, true) };
  }
  async function block(height) {
    const text = async (url) => { const u8 = await talk(url, {}, 400); if (!u8) throw bad('ブロックが見つかりません'); return new TextDecoder().decode(u8).trim(); };
    let last = null;
    for (const book of BOOKS) {
      try {
        const name = await text(`${book}/block-height/${height}`);
        if (!/^[0-9a-f]{64}$/.test(name)) throw bad('ブロックの名前の形が違います');
        return await readHeader(name, unhex(await text(`${book}/block/${name}/header`)));
      } catch (e) { last = e; }
    }
    throw last;
  }

  // ───── 証拠にする本文のファイル ─────
  /**
   * 形 1：題名・作者（入れてあるとき）・話の題・本文を、書いたまま並べる（ルビの記号もそのまま）。BOM つき UTF-8・改行は CRLF。
   * この並べ方は、あとから変えない。1文字でも変わると、前に残した証拠と合わなくなる（変えるときは、形 2 を足して、item.fmt で分ける）
   */
  function file1(title, author, parts) {
    const out = [title];
    if (author) out.push('作者：' + author);
    parts.forEach(([name, body]) => { out.push('', '', name, '', body); });
    return te.encode('\ufeff' + (out.join('\n') + '\n').replace(/\r\n?/g, '\n').replace(/\n/g, '\r\n'));
  }
  const keyOf = async (body) => hex(await sha256(te.encode(body))).slice(0, 32);

  // ───── 記録の一覧 ─────
  const DAY = 86400000;
  const CAP = 6000000; // 1つの作品で取っておく本文の字数の目安（話ごとに、同じ本文は1つに数える）
  const Store = () => NS.Store;
  const docKey = (pid) => 'dateproof:' + pid;
  const textKey = (pid, k) => `dateproofText:${pid}:${k}`;
  const blank = () => ({ v: 1, on: false, since: 0, items: [], texts: {} });
  const isHex = (s, n) => typeof s === 'string' && s.length === n && /^[0-9a-f]+$/.test(s);
  const whole = (n, max) => (Number.isFinite(n) && n > 0 && n <= (max || 9e15) ? Math.floor(n) : 0);
  const text = (s) => (typeof s === 'string' ? s : '');

  /** 読んだ記録を、決まった形に整える（バックアップから来たものも通る） */
  function tidyItem(x) {
    if (!x || typeof x !== 'object' || typeof x.id !== 'string' || !/^[A-Za-z0-9_-]{1,80}$/.test(x.id)) return null;
    if (x.fmt !== 1 || !isHex(x.digest, 64) || !isHex(x.nonce, 32) || !Array.isArray(x.parts) || !whole(x.at)) return null;
    const parts = x.parts.filter((p) => Array.isArray(p) && isHex(p[1], 32)).map((p) => [text(p[0]), p[1]]);
    if (!parts.length || parts.length !== x.parts.length) return null;
    const ots = typeof x.ots === 'string' && x.ots.length < 200000 && /^[A-Za-z0-9+/]*={0,2}$/.test(x.ots) ? x.ots : '';
    const from = Array.isArray(x.from) ? POOLS.map((u, i) => i).filter((i) => x.from.includes(i)) : [];
    return { id: x.id, at: whole(x.at), auto: x.auto === true, fmt: 1, title: text(x.title), author: text(x.author), parts, chars: whole(x.chars), digest: x.digest, nonce: x.nonce,
      ots, from, sent: ots ? whole(x.sent) : 0, asked: whole(x.asked), block: ots ? whole(x.block, 4294967295) : 0, blockAt: ots ? whole(x.blockAt) : 0, seen: !!ots && x.seen === true };
  }
  function tidy(d) {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
    const out = blank(); const ids = new Set();
    out.on = d.on === true; out.since = whole(d.since);
    (Array.isArray(d.items) ? d.items : []).forEach((x) => { const it = tidyItem(x); if (it && !ids.has(it.id)) { ids.add(it.id); out.items.push(it); } });
    out.items.sort((a, b) => b.at - a.at);
    if (d.texts && typeof d.texts === 'object') for (const k of Object.keys(d.texts)) if (isHex(k, 32) && Number.isFinite(d.texts[k])) out.texts[k] = whole(d.texts[k]);
    return out;
  }

  /** 日・週（月曜から）・月の名前（端末の時計で数える） */
  const dayOf = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
  const weekOf = (t) => { const d = new Date(t); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return 'w' + dayOf(d.getTime()); };
  const monthOf = (t) => { const d = new Date(t); return `m${d.getFullYear()}-${d.getMonth() + 1}`; };
  /**
   * 間引く（保存場所がいっぱいにならないように）。消すのは、自動で残したものだけ：
   *  ・30日以内は1日に1つ、1年以内は1週間に1つ、それより前は1か月に1つにする（その中で、いちばん新しいものを残す）
   *  ・消すのは、新しいほうがもう確定しているとき。どちらもまだなら、新しいほうを送ってから3日たつまで、両方とも取っておく
   *  ・それでも本文が CAP を超えるときは、前後の記録との間がいちばん短いものから消す
   * いちばん古い記録、いちばん新しい記録、自分で残した記録は、消さない
   */
  function thin(items, texts, now) {
    const list = items.slice().sort((a, b) => a.at - b.at);
    const span = (t) => (now - t <= 30 * DAY ? dayOf : now - t <= 365 * DAY ? weekOf : monthOf);
    const keep = list.filter((x, i) => {
      if (i === 0 || !x.auto || !x.sent) return true;
      const of = span(x.at); const at = of(x.at);
      return !list.some((y) => y.at > x.at && y.sent && of(y.at) === at && (y.block || (!x.block && now - y.sent > 3 * DAY)));
    });
    const size = (l) => { const ks = new Set(); l.forEach((x) => x.parts.forEach((p) => ks.add(p[1]))); let n = 0; ks.forEach((k) => { n += texts[k] || 0; }); return n; };
    while (size(keep) > CAP) {
      let k = -1, gap = Infinity;
      for (let i = 1; i < keep.length - 1; i++) if (keep[i].auto && keep[i + 1].at - keep[i - 1].at < gap) { gap = keep[i + 1].at - keep[i - 1].at; k = i; }
      if (k < 0) break;
      keep.splice(k, 1);
    }
    return keep.reverse();
  }

  // ───── 保存（ほかのタブと重なっても、消し合わない） ─────
  const listeners = new Set();
  let packed = null; // フォルダへの自動バックアップ（1分半ごと）のたびに、全部を読み直さないように、1作品分を覚えておく
  const emit = (pid) => { packed = null; listeners.forEach((fn) => { try { fn(pid); } catch (e) { console.error(e); } }); };
  const usable = () => !!(Store() && Store().mode === 'idb' && globalThis.crypto && globalThis.crypto.subtle && typeof fetch === 'function');

  async function load(pid) { const v = await Store().get(docKey(pid)); return v === undefined || v === null ? null : tidy(v); }
  /** 一覧を書き換える。読んでから書くまでに、ほかのタブが書いていたら、読み直してやり直す。fn は新しい一覧か null（変えない） */
  async function amend(pid, fn) {
    const care = Store().care;
    for (let i = 0; i < 12; i++) {
      const { raw, value } = await care.read(docKey(pid));
      const doc = tidy(value) || blank();
      const next = fn(doc);
      if (!next) return doc;
      if (await care.swap(docKey(pid), raw, next)) { emit(pid); return next; }
      await new Promise((r) => setTimeout(r, 5 + i * 10));
    }
    throw new Error('ほかのタブの保存と重なり続けたため、書けませんでした');
  }
  /** 1つの記録だけを書き換える */
  const patch = (pid, id, fn) => amend(pid, (d) => { const it = d.items.find((x) => x.id === id); if (!it) return null; Object.assign(it, fn(it)); return d; });
  /** 間引いて、どの記録からも使われなくなった本文を消す（一覧を先に書く。途中で止まっても、使っている本文は残る） */
  async function sweep(pid, drop) {
    let gone = [];
    await amend(pid, (d) => {
      const items = thin(drop ? d.items.filter((x) => !drop(x)) : d.items, d.texts, Date.now());
      const used = new Set(); items.forEach((x) => x.parts.forEach((p) => used.add(p[1])));
      gone = Object.keys(d.texts).filter((k) => !used.has(k));
      if (items.length === d.items.length && !gone.length) return null;
      d.items = items; gone.forEach((k) => { delete d.texts[k]; });
      return d;
    });
    for (const k of gone) await Store().del(textKey(pid, k));
  }
  /** 残す・聞く・消すは、一度に1つずつ（ほかのタブとも）。maybe なら、だれかが使っているときは、やめる */
  let line = Promise.resolve();
  function alone(fn, maybe) {
    const L = typeof navigator !== 'undefined' ? navigator.locks : null;
    if (L && typeof L.request === 'function') return L.request('tsuzuri-dateproof', { ifAvailable: !!maybe }, (lock) => (lock ? fn() : undefined));
    const p = line.then(fn, fn); line = p.catch(() => {}); return p;
  }

  // ───── 残す ─────
  /** いまの本文の証拠を作って、送る。戻り値：{ item, why }（why … 'empty' 本文がない、'same' 前と同じ本文、'net' 送れなかった、'' 送れた） */
  async function take(p, auto) {
    const S = Store(); const pid = p.id;
    const parts = (p.chapters || []).map((c) => [text(c.title), text(c.body)]);
    if (!parts.some((x) => x[1].trim())) return { why: 'empty' };
    // 名前は、残すときのもの（作品だけの名前か、設定のペンネーム）。記録ごとに覚えるので、あとで名前を変えても、前の記録はそのまま確かめられる
    if (NS.PenName) await NS.PenName.load();
    const title = text(p.title), author = NS.PenName ? NS.PenName.of(p) : text(p.author).trim();
    const digest = hex(await sha256(file1(title, author, parts)));
    const doc = await load(pid) || blank();
    const old = doc.items.find((x) => x.digest === digest);
    if (old) return old.sent ? { item: old, why: 'same' } : send(pid, old.id);
    const keys = [], bodies = new Map();
    for (const [name, body] of parts) { const k = await keyOf(body); keys.push([name, k]); bodies.set(k, body); }
    // 本文を先に、一覧をあとに書く（途中で止まっても、本文のない記録ができないように）
    for (const [k, body] of bodies) if (!(k in doc.texts)) await S.set(textKey(pid, k), body);
    const count = NS.Text ? NS.Text.countChars : (s) => s.replace(/\s/g, '').length;
    const item = { id: NS.UI.uid('d'), at: Date.now(), auto: !!auto, fmt: 1, title, author, parts: keys, chars: parts.reduce((n, x) => n + count(x[1]), 0), digest,
      nonce: hex(globalThis.crypto.getRandomValues(new Uint8Array(16))), ots: '', from: [], sent: 0, asked: 0, block: 0, blockAt: 0, seen: false };
    await amend(pid, (d) => {
      // 送れないまま残っている自動の記録は、新しいもので置き換える（送れるのは今からなので、前のものを取っておいても、日時は早くならない）
      if (auto) d.items = d.items.filter((x) => !x.auto || x.sent); else if (!d.since) d.since = Date.now();
      d.items.unshift(item);
      bodies.forEach((body, k) => { d.texts[k] = body.length; });
      return d;
    });
    return send(pid, item.id);
  }
  /** 記号を、まだ受け取っていない記録所へ送る */
  async function send(pid, id) {
    const it = ((await load(pid)) || blank()).items.find((x) => x.id === id);
    if (!it) return { why: 'gone' };
    const digest = unhex(it.digest);
    const { tree, leaf } = await plant(digest, unhex(it.nonce));
    if (it.ots) { add(tree, readFile(unb64(it.ots)).tree); await fill(tree, digest); }
    const to = POOLS.map((u, i) => i).filter((i) => !it.from.includes(i));
    const got = await Promise.all(to.map((i) => post(POOLS[i], leaf.msg).catch((e) => { console.info('記録所に送れませんでした', POOLS[i], String((e && e.message) || e)); return null; })));
    const mine = (d) => d.items.find((x) => x.id === id);
    if (!got.some(Boolean)) return { item: mine(await patch(pid, id, (x) => ({ asked: x.sent ? x.asked : Date.now() }))), why: 'net' };
    const from = it.from.concat(to.filter((x, k) => got[k])).sort();
    got.forEach((t) => { if (t) add(leaf, t); });
    const ots = b64(writeFile(digest, tree));
    return { item: mine(await patch(pid, id, (x) => ({ ots, from, sent: x.sent || Date.now(), asked: x.sent ? x.asked : 0 }))), why: '' };
  }

  // ───── 続きを聞く・確かめる ─────
  /**
   * 記録所に続きを聞いて、ブロックに入っていたら、台帳と合うかを確かめる。
   * 戻り値：'done' 確定した　'wait' まだ　'net' つながらなくて、分からなかった
   */
  async function ask(pid, id) {
    const it = ((await load(pid)) || blank()).items.find((x) => x.id === id);
    if (!it || !it.ots) return 'wait';
    const digest = unhex(it.digest);
    const { tree } = readFile(unb64(it.ots));
    await fill(tree, digest);
    const now = { asked: Date.now() };
    const looked = new Set(); let unread = 0, lost = 0;
    /** 台帳と合うブロックがあれば true。読めなかっただけのブロックは unread に覚える */
    const check = async () => {
      for (const b of look(tree).blocks) {
        const mark = b.height + hex(b.root);
        if (looked.has(mark)) continue;
        looked.add(mark);
        let head = null;
        try { head = await block(b.height); } catch (_e) { unread = unread || b.height; continue; }
        if (same(head.root, b.root)) { Object.assign(now, { block: b.height, blockAt: head.time * 1000, seen: true }); return true; }
        console.warn('ブロックの記号と合いません', b.height);
      }
      return false;
    };
    if (!(await check()) && !unread) {
      const waits = look(tree).waits; let news = false;
      await Promise.all(waits.map(async ({ node, uri }) => {
        try { const t = await more(uri, node.msg); if (t) { add(node, t); news = true; } } catch (e) { lost++; console.info('記録所に聞けませんでした', uri, String((e && e.message) || e)); }
      }));
      if (news) { now.ots = b64(writeFile(digest, tree)); await check(); }
      lost = lost > 0 && lost === waits.length ? 1 : 0;
    }
    // 台帳を読めなかっただけのときは、記録所の言う番号を入れておく（時刻は、あとで確かめる）。読めて、合わなかったときは、確定にしない
    if (!now.seen && unread) now.block = unread;
    await patch(pid, id, () => now);
    return now.seen ? 'done' : unread || lost ? 'net' : 'wait';
  }
  /** もう聞いてよいころか（記録所の負担にならないように、間をあける） */
  function due(it, now) {
    if (!it.sent || (it.block && it.seen)) return false;
    const age = now - it.sent;
    if (it.block) return now - it.asked >= 10 * 60000;
    if (age < 2 * 3600000) return false;
    return now - Math.max(it.asked, it.sent) >= (age < 3 * DAY ? 3600000 : age < 30 * DAY ? DAY / 2 : 7 * DAY);
  }
  const open = (it) => !!it.sent && !(it.block && it.seen);
  /** まだ送れていないか、受け取った記録所が足りないもの（足りない分を送り直すのは、送った日のうちだけ） */
  const short = (it, now) => !it.sent || (!it.block && it.from.length < ENOUGH && now - it.sent < DAY);
  /**
   * 1つの作品の、送れていない分を送り直し、待っている分の続きを聞く。all なら、間をあけずに全部（ボタンを押したとき）。
   * 戻り値：{ done 確定した数, wait まだの数, net つながらなかった数 }
   * バックアップから読み込んだだけの記録（この端末で始めていない）は、ボタンを押したときだけ。選んでいないのに通信しないように
   */
  async function follow(pid, all) {
    const out = { done: 0, wait: 0, net: 0 };
    const doc = await load(pid);
    const st = me.state(pid); let now = Date.now();
    st.on = !!doc && doc.on;
    st.wait = !!doc && (all || doc.since > 0) && doc.items.some((x) => open(x) || short(x, now));
    if (!st.wait) return out;
    // 送り直し。だめなときは、5分・30分・2時間と、間をのばす
    if (all || now - st.tried >= Math.min(2 * 3600000, 5 * 60000 * Math.pow(6, st.fails))) {
      const list = doc.items.filter((x) => short(x, now)).slice(0, all ? 40 : 3); let ok = 0;
      for (const it of list) { if ((await send(pid, it.id)).why === '') ok++; else { out.net++; if (!all) break; } }
      if (list.length) { st.tried = now; st.fails = ok ? 0 : st.fails + 1; }
    }
    now = Date.now();
    const list = ((await load(pid)) || blank()).items.filter((it) => (all ? open(it) : due(it, now))).slice(0, all ? 40 : 6);
    for (const it of list) out[await ask(pid, it.id)]++;
    if (out.done) await sweep(pid);
    st.next = Date.now() + 5 * 60000;
    return out;
  }

  // ───── 自動で残す ─────
  // 残すのは、書く手が10分止まったとき・画面を閉じるとき（ほかのアプリに移ったときも）・作品を開いたとき（前に書いた分がまだなら）。
  // 前の自動の記録から30分たっていないときは、待つ。どれも、裏で静かに行い、書く画面には何も出さない
  const CALM = 10 * 60000, STILL = 20000, GAP = 30 * 60000;
  // works … 使っている作品（作品の id → いまの様子）。毎分、一覧を読まなくてすむように覚えておく：
  //   on 自動で残すか（null は、まだ見ていない）　wait 待っている分があるか　next 次に見るころ　tried・fails 送り直した時と、続けて送れなかった回数
  const me = { works: null, open: '', fresh: false, looked: '', full: false, timer: 0,
    state(pid) { if (!me.works) me.works = new Map(); if (!me.works.has(pid)) me.works.set(pid, { on: null, wait: true, next: 0, tried: 0, fails: 0 }); return me.works.get(pid); },
    /** 1つ残したあと：送れなかったら、あとで送り直す */
    did(pid, why) { const st = me.state(pid); if (why !== 'net' && why !== '') return; st.wait = true; st.tried = Date.now(); st.next = Math.min(st.next, st.tried + 5 * 60000); st.fails = why ? st.fails + 1 : 0; } };
  async function record(why) {
    const p = NS.App && NS.App.project;
    if (!p || !me.works.has(p.id) || me.full || NS.App.conflict) return;
    const st = me.state(p.id);
    if (me.open !== p.id) { me.open = p.id; me.fresh = true; }
    if (st.on === false) return;
    const now = Date.now(), mark = p.id + '|' + p.updatedAt;
    // 画面を閉じるときは、保存が終わる前に来る。そのときは印（updatedAt）がまだ前のままなので、見くらべずに進む（同じ本文なら、take が送らずに終わる）
    const unsaved = why === 'leave' && NS.App.saveState !== 'saved';
    if ((me.looked === mark && !unsaved) || (why !== 'leave' && now - (p.updatedAt || 0) < (me.fresh ? STILL : CALM))) return;
    const doc = await load(p.id);
    st.on = !!doc && doc.on;
    if (!st.on) return;
    const last = doc.items.find((x) => x.auto && x.sent);
    if (last && now - last.at < GAP) return;
    me.looked = mark; me.fresh = false;
    const r = await take(p, true);
    me.did(p.id, r.why);
    if (r.why === '') await sweep(p.id);
  }
  async function tick(why) {
    if (!usable() || !me.works || !me.works.size || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    if (Store().vault && Store().vault.locked) return;
    try {
      await alone(async () => {
        await record(why);
        if (why !== 'leave') for (const [pid, st] of me.works) if (st.wait && Date.now() >= st.next) await follow(pid);
      }, true);
    } catch (e) {
      if (e && e.code === 'LOCKED') return;
      if (e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message || '')))) me.full = true; // 保存場所が足りない：この画面では、もう自動で残さない（作品の保存を優先する）
      console.warn(e);
    }
  }
  function run() {
    if (me.timer || !me.works || !me.works.size) return;
    me.timer = setInterval(() => { if (document.visibilityState === 'visible') tick(); }, 60000);
    // 作品の保存は js/app.js がする。証拠にするのは、いま画面にある本文なので、保存が終わるのは待たない
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') tick('leave'); });
    // つながったら、すぐに送り直す
    window.addEventListener('online', () => { me.works.forEach((st) => { st.next = st.tried = st.fails = 0; }); tick(); });
  }
  /** アプリを開いたあとに1度だけ呼ぶ。使っている作品がなければ、何もしない（通信もしない） */
  async function start() {
    if (!usable()) return;
    try {
      (await Store().care.named('dateproof:')).forEach((k) => me.state(k.slice('dateproof:'.length)));
      if (me.works && me.works.size) { run(); setTimeout(() => tick(), 8000); }
    } catch (e) { console.warn(e); }
  }

  // ───── 画面（js/views/dateproof-dialog.js）から使うもの ─────
  const app = {
    POOLS, BOOKS, usable, start, tick, load,
    listen(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    get full() { return me.full; },
    /** 自動で残すのを、始める・やめる（やめても、残した記録と、確定を待っている分の続きは、そのまま） */
    async turn(pid, on) {
      const d = await amend(pid, (x) => { x.on = !!on; if (on && !x.since) x.since = Date.now(); return x; });
      me.state(pid).on = !!on; me.full = false; run();
      return d;
    },
    /** いまの本文の証拠を残す（自分で押したとき） */
    async now(p) {
      const r = await alone(() => take(p, false));
      me.did(p.id, r.why); run();
      return r;
    },
    /** 送れていない分を送り、待っている分の続きを聞く（自分で押したとき）。戻り値：{ done, wait, net } */
    follow: (pid) => alone(() => follow(pid, true)),
    remove: (pid, id) => alone(() => sweep(pid, (x) => x.id === id)),
    removeAll: (pid) => alone(async () => { await amend(pid, (d) => { d.on = false; return d; }); await sweep(pid, () => true); }),
    /** その作品の証拠の数（分からないときは 0） */
    async count(pid) { try { const d = usable() ? await load(pid) : null; return d ? d.items.length : 0; } catch (e) { console.warn(e); return 0; } },
    /** いちばん新しい証拠の本文 { at, text }。なければ null（作品のデータがなくなったときに、取り出すため） */
    async lastText(pid) {
      try {
        const d = usable() ? await load(pid) : null;
        for (const it of d ? d.items : []) { const got = await app.pair(pid, it); if (got) return { at: it.at, text: got.text }; }
      } catch (e) { console.warn(e); }
      return null;
    },
    /** その時の本文：[[話の題, 本文], …]。見つからない話は、本文が null。got … 続けて何件も読むときに、同じ本文を読み直さないように覚えておく所 */
    async bodies(pid, it, got) {
      got = got || new Map();
      for (const [, k] of it.parts) if (!got.has(k)) { const b = await Store().get(textKey(pid, k)); got.set(k, typeof b === 'string' ? b : null); }
      return it.parts.map(([name, k]) => [name, got.get(k)]);
    },
    /** 書き出す2つのファイルの中身。本文の記号が、残したときと同じかを確かめてから渡す（合わなければ null） */
    async pair(pid, it, got) {
      const parts = await app.bodies(pid, it, got);
      if (parts.some((x) => x[1] === null)) return null;
      const data = file1(it.title, it.author, parts);
      if (hex(await sha256(data)) !== it.digest) return null;
      return { text: data, ots: it.ots ? unb64(it.ots) : null };
    },
    /** その文が入っている、いちばん古い記録（ルビの記号と、空白・改行の違いは、気にしない） */
    async find(pid, words) {
      const plain = (s) => NS.Text.stripRuby(text(s)).replace(/\s+/g, '');
      const doc = await load(pid); const has = new Map(); const want = plain(words);
      if (!doc || !want) return null;
      for (const it of doc.items.slice().reverse()) {
        for (const [, k] of it.parts) {
          if (!has.has(k)) has.set(k, plain(await Store().get(textKey(pid, k))).includes(want));
          if (has.get(k)) return it;
        }
      }
      return null;
    },

    // バックアップ（作品のファイルに、いっしょに入れる）
    /** 使っている作品があれば { 作品の id: 記録と本文 }、なければ undefined。読めないものは、とばす（作品のバックアップを止めないため） */
    async pack(ids) {
      if (!usable()) return undefined;
      const out = {}; let n = 0;
      for (const pid of ids) {
        if (packed && packed.pid === pid && Date.now() - packed.at < 10 * 60000) { out[pid] = packed.data; n++; continue; }
        try {
          const doc = await load(pid);
          if (!doc || !doc.items.length) continue;
          const texts = {};
          for (const k of Object.keys(doc.texts)) { const b = await Store().get(textKey(pid, k)); if (typeof b === 'string') texts[k] = b; }
          out[pid] = Object.assign({}, doc, { texts }); n++;
          if (ids.length === 1) packed = { pid, at: Date.now(), data: out[pid] };
        } catch (e) { if (e && e.code === 'LOCKED') throw e; console.warn(e); }
      }
      return n ? out : undefined;
    },
    /** バックアップの記録を、作品 pid に足す。戻り値は、足した数。自動で残すのは、オフのまま（この端末で、あらためて選んでもらう） */
    async unpack(pid, data) {
      if (!usable()) return 0;
      const doc = tidy(Object.assign({}, data, { texts: {} }));
      const bodies = data && data.texts && typeof data.texts === 'object' ? data.texts : {};
      if (!doc || !doc.items.length) return 0;
      const good = new Map();
      for (const k of Object.keys(bodies)) if (isHex(k, 32) && typeof bodies[k] === 'string' && await keyOf(bodies[k]) === k) good.set(k, bodies[k]);
      return alone(async () => {
        const mine = await load(pid) || blank();
        const items = doc.items.filter((x) => x.parts.every((p) => good.has(p[1])) && !mine.items.some((y) => y.digest === x.digest));
        if (!items.length) return 0;
        const need = new Set(); items.forEach((x) => x.parts.forEach((p) => need.add(p[1])));
        for (const k of need) if (!(k in mine.texts)) await Store().set(textKey(pid, k), good.get(k));
        await amend(pid, (d) => {
          const ids = new Set(d.items.map((x) => x.id));
          items.forEach((x) => { if (ids.has(x.id)) x = Object.assign({}, x, { id: NS.UI.uid('d') }); d.items.push(x); });
          d.items.sort((a, b) => b.at - a.at);
          need.forEach((k) => { d.texts[k] = good.get(k).length; });
          return d;
        });
        Object.assign(me.state(pid), { wait: true, next: 0 }); run();
        return items.length;
      });
    },
    // テストで使う
    _t: { hex, unhex, b64, unb64, sha256, readFile, readReply, writeFile, fill, look, add, plant, readHeader, file1, keyOf, thin, tidy, due, take, dayOf, HOMES, CAP, me },
  };
  NS.DateProof = app;
})(typeof window !== 'undefined' ? (window.Tsuzuri = window.Tsuzuri || {}) : (globalThis.Tsuzuri = globalThis.Tsuzuri || {}));
