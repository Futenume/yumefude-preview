/*
 * 夢筆 — 言葉の意味の近さ。データ（data/words.bin）は、使うときに読み込む
 *
 * ・「早起き」と「寝坊」、「お金」と「硬貨」のように、ちがう言葉で書いてあっても、同じ事について書いた文を見つけるのに使う（js/crossfind.js・js/cross.js）
 * ・反対の意味の言葉も、同じ事についての言葉なので「近い」になる。合っているか、ちがっているかは、これでは決められない
 * ・この端末の中だけで動く。本文も設定も、どこにも送らない
 * ・データの作り方と、もとにしたものの使用条件は tools/words/README.md
 */
(function (NS) {
  'use strict';
  const DATA = 'data/words.bin';
  let N = 0; let DIM = 0; let WORD = []; let KIND = null; let RANK = null; let VEC = null; let LEN = null; let KEY = new Map(); let HEAD = new Map();
  const KAN = /[一-龠々]/; const KATA = /[ァ-ヴー]/; const HIRA = /^[ぁ-んー]+$/; const EDGE = /[^ぁ-ん]|[はがをにのともでへやだな]/;
  const COUNT = /[0-9０-９〇一二三四五六七八九十百千万数何半両]/; const TAIL = /[風的性者人用中家員長場室所物度力感化式型系面側内外上下前後際分代部品料費金級界国語師士手方目日年月時回店屋]/; // 数のあと（三本・十匹）と、漢字のすぐあとの「〜風」「〜的」などは、その1字の意味ではない
  /** 活用の種類（data/words.bin の番号）ごとの、語幹のすぐあとに来る字。これが続くときだけ、その語とみる（「開」のあとが「か・き・く…」なら「開く」） */
  const NEXT = ['', 'るたてならよまずんつ', 'わいうえおっ', 'かきくけこい', 'がぎぐげごい', 'さしすせそ', 'たちつてとっ', 'なにぬねのん', 'ばびぶべぼん', 'まみむめもん', 'らりるれろっ', 'いくかけさしそみがげす'];
  const rest = () => new Promise((r) => setTimeout(r, 0));

  /** データの中身を、使える形にする。wait … 間に画面を描く番を入れる */
  async function open(buf, wait) {
    let b = buf instanceof Uint8Array ? buf : new Uint8Array(buf); if (b[0] === 31 && b[1] === 139) b = new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); const d = new DataView(b.buffer, b.byteOffset, b.byteLength); if (b.length < 16 || String.fromCharCode(b[0], b[1], b[2], b[3]) !== 'YWN1') throw new Error('言葉のデータの形がちがいます');
    const n = d.getUint32(4, true); const dim = d.getUint32(8, true); const len = d.getUint32(12, true); const at = 16 + len; if (b.length !== at + n * 2 + n * dim / 2) throw new Error('言葉のデータが、とちゅうで切れています');
    const lines = new TextDecoder().decode(b.subarray(16, at)).split('\n'); const kind = b.subarray(at, at + n); const word = new Array(n); const key = new Map(); const head = new Map();
    // 同じ見出しの語（名詞の「上」と「上る」、「行く」と「行う」）は、ぜんぶ覚えておき、あとに続く字で見分ける（名詞は、いちばんあと）
    const put = (k, i, c) => { if (!k || (k.length < 3 && HIRA.test(k))) return; const x = i * 16 + c; const old = key.get(k); if (!old) key.set(k, [x]); else if (!old.some((y) => (y & 15) === c)) { if (c) old.unshift(x); else old.push(x); } if (k.length > (head.get(k[0]) || 0)) head.set(k[0], k.length); };
    for (let turn = 0; turn < 2; turn++) for (let i = 0; i < n; i++) { // もとの書き方を先に、ほかの書き方（昇る・登る＝上る）は、そのあとに
      const l = lines[i]; const t = l.indexOf('\t'); const c = kind[i]; const cut = (s) => (c ? s.slice(0, -1) : s);
      if (!turn) { word[i] = t < 0 ? l : l.slice(0, t); put(cut(word[i]), i, c); } else if (t >= 0) l.slice(t + 1).split('\t').forEach((x) => put(cut(x), i, c));
      if (wait && i % 6000 === 5999) await rest();
    }
    const v = new Int8Array(n * dim); const q = b.subarray(at + n * 2); const size = new Float32Array(n); for (let i = 0, j = 0; i < q.length; i++) { v[j++] = (q[i] & 15) - 8; v[j++] = (q[i] >> 4) - 8; } if (wait) await rest();
    for (let i = 0; i < n; i++) { let s = 0; for (let j = i * dim, e = j + dim; j < e; j++) s += v[j] * v[j]; size[i] = Math.sqrt(s) || 1; }
    KIND = b.slice(at, at + n); RANK = b.slice(at + n, at + n * 2); WORD = word; KEY = key; HEAD = head; VEC = v; LEN = size; DIM = dim; N = n;
  }

  // ───── 読み込む ─────
  let going = null;
  const ready = () => N > 0;
  function load() {
    if (ready()) return Promise.resolve();
    if (!going) {
      going = (async () => {
        const el = document.getElementById('words-data'); // 1ファイル版は、データを中に持っている（tools/build.mjs）
        if (el) { const s = atob(el.textContent.trim()); const b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return open(b, true); }
        const r = await fetch(new URL(DATA, location.href).href + (NS.VERSION ? '?v=' + NS.VERSION.id : '')); if (!r.ok) throw new Error('言葉のデータを読み込めません（' + r.status + '）'); return open(await r.arrayBuffer(), true);
      })().catch((e) => { going = null; throw e; });
    }
    return going;
  }

  // ───── 使う ─────
  /** 文の中の語を、[語の番号, はじめ, おわり, …] と並べて返す（長い語から） */
  function words(s) {
    const out = []; let i = 0;
    while (i < s.length) {
      let end = 0;
      for (let n = Math.min(HEAD.get(s[i]) || 0, s.length - i); n > 0; n--) {
        const k = s.substr(i, n); const l = KEY.get(k); if (!l) continue; const nx = s[i + n] || ''; const x = l.find((y) => !(y & 15) || (nx && NEXT[y & 15].includes(nx))); if (x === undefined) continue; const pv = s[i - 1] || '';
        if (!(x & 15)) { if (n === 1 && (COUNT.test(pv) || (KAN.test(pv) && TAIL.test(k)))) continue; if (HIRA.test(k) && (KAN.test(pv) || (n < 5 && nx && !EDGE.test(nx)) || (n < 5 && /[いしっん]$/.test(k) && /[てでただ]/.test(nx)))) continue; } // 「高いところ」の「いとこ」、「ふさいで」の「夫妻」は拾わない
        if ((KATA.test(k[n - 1]) && KATA.test(nx)) || (KATA.test(k[0]) && KATA.test(pv))) continue;
        out.push(x >> 4, i, i + n); end = i + n; break;
      }
      i = end || i + 1;
    }
    return out;
  }
  /** 語 a と、list の語それぞれとの近さ（−1〜1。大きいほど近い）を、out に入れて返す */
  function row(a, list, out) {
    const r = out || new Float32Array(list.length); const p = a * DIM;
    for (let i = 0; i < list.length; i++) { const q = list[i] * DIM; let s = 0; for (let j = 0; j < DIM; j += 4) s += VEC[p + j] * VEC[q + j] + VEC[p + j + 1] * VEC[q + j + 1] + VEC[p + j + 2] * VEC[q + j + 2] + VEC[p + j + 3] * VEC[q + j + 3]; r[i] = s / (LEN[a] * LEN[list[i]]); }
    return r;
  }
  const word = (i) => WORD[i];
  /** 本文に s と書いてあった語 i を、言い切りの形にしたもの（「訊」いた → 訊く）。書き方は、本文のまま */
  const form = (i, s) => (KIND[i] ? s + WORD[i].slice(-1) : s);
  const find = (w) => { const l = words(w); if (l.length === 3 && l[1] === 0 && l[2] >= w.length - 1) return l[0]; return WORD.indexOf(w); };

  NS.WordNear = { DATA, open, load, ready, words, row, word, form, find, size: () => N, rank: (i) => RANK[i] };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
