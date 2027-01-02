if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /**
 * 画面の言葉（日本語・英語・韓国語・中国語）
 *
 * ・言葉の表は、選んだときだけ読み込む（はじめは日本語なので、何も読み込まない）。
 * ・表に無い言葉は、日本語のまま出す。「全部の言葉を訳してある」とは言わない。
 * ・訳すのは画面の言葉（メニュー・ボタン・見出し・短い説明）だけ。
 *   使い方の練習・質問の答え・お知らせ・採点の中身・辞典は、日本語のままにしてある。
 * ・作品の本文・設定資料・題名など、書いた人の言葉には手を触れない（js/util.js の same() を使う）。
 */
(function (NS) {
  'use strict';
  const KEY = 'tsuzuri.lang';
  /** 選べる言葉。[しるし, その言葉での名前, 日本語での名前] */
  const LANGS = [
    ['ja', '日本語', '日本語'],
    ['en', 'English', '英語'],
    ['ko', '한국어', '韓国語'],
    ['zhs', '简体中文', '中国語・簡体字'],
    ['zht', '繁體中文', '中国語・繁体字'],
  ];
  /** 使うときに読み込む表（tools/build.mjs が、この一覧を見て、いっしょに保存します） */
  const ENGINE = ['js/lang-en.js', 'js/lang-ko.js', 'js/lang-zhs.js', 'js/lang-zht.js'];
  const FILE = { en: 'js/lang-en.js', ko: 'js/lang-ko.js', zhs: 'js/lang-zhs.js', zht: 'js/lang-zht.js' };
  /** HTML の lang（ブラウザの読み上げ・字の形が、その言葉に合うように） */
  const HTML = { ja: 'ja', en: 'en', ko: 'ko', zhs: 'zh-Hans', zht: 'zh-Hant' };
  const CODES = LANGS.map((l) => l[0]);

  const packs = Object.create(null); // しるし → { 日本語: その言葉 }
  const loading = Object.create(null);
  let lang = 'ja';
  let words = null; // いま使っている表（日本語のときは null）
  const watchers = new Set();

  const ok = (c) => CODES.indexOf(c) >= 0;
  const nameOf = (c) => (LANGS.find((l) => l[0] === c) || LANGS[0])[1];
  const jaNameOf = (c) => (LANGS.find((l) => l[0] === c) || LANGS[0])[2];

  /** 言葉の表を入れる（js/lang-*.js が呼びます） */
  function pack(code, table) {
    if (!ok(code) || !table || typeof table !== 'object') return;
    const o = packs[code] || (packs[code] = Object.create(null));
    Object.keys(table).forEach((k) => { const v = table[k]; if (typeof v === 'string' && v) o[k] = v; });
    if (code === lang) words = o;
  }

  /** 1つの言葉を訳す。表に無ければ、日本語のまま返す */
  function t(s) {
    if (!words) return s;
    const v = words[s];
    return typeof v === 'string' && v ? v : s;
  }

  /**
   * 数や名前が入る言葉を訳す。「{n}字」のような形のまま表に入れておき、{n} を中身に置きかえる。
   * （「8字」のように先につないでしまうと、表と見比べられなくなるため）
   */
  function f(s, vals) {
    let out = t(s);
    if (vals) Object.keys(vals).forEach((k) => { out = out.split('{' + k + '}').join(String(vals[k])); });
    return out;
  }

  /** 表を読み込む（1ファイル版は、中に埋め込んである） */
  function load(code) {
    if (!ok(code) || code === 'ja' || packs[code]) return Promise.resolve();
    if (loading[code]) return loading[code];
    const file = FILE[code];
    loading[code] = (async () => {
      const inside = globalThis.__tsuzuriLang;
      if (inside && typeof inside[file] === 'function') { inside[file](); return; }
      const url = new URL(file, location.href).href + (NS.VERSION ? '?v=' + NS.VERSION.id : '');
      await import(url);
    })().catch((e) => { delete loading[code]; throw e; });
    return loading[code];
  }

  /** 言葉を決める。読み込みが終わってから、画面を作り直してください */
  async function set(code) {
    if (!ok(code)) code = 'ja';
    if (code !== 'ja') await load(code);
    lang = code;
    words = code === 'ja' ? null : (packs[code] || null);
    try { NS.UI.lsSet(KEY, code); } catch (e) { /* 保存できなくても、その場では使える */ }
    apply();
    watchers.forEach((fn) => { try { fn(code); } catch (e) { /* 1つで止めない */ } });
    return code;
  }

  /** <html lang> と、字の形のための印を合わせる */
  /**
   * index.html に直接書いてある aria-label などを、選んだ言葉に直す。
   * （この部分は UI.h を通らないので、ほうっておくと日本語のまま残る）
   * もとの日本語は data-ja0 に取っておき、言葉を変えるたびに、そこから引き直す。
   */
  const STATIC = ['#sidebar', '.boot-bar'];
  function applyStatic() {
    STATIC.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        const ja = el.dataset.ja0 || el.getAttribute('aria-label') || '';
        if (!ja) return;
        el.dataset.ja0 = ja;
        el.setAttribute('aria-label', t(ja));
      });
    });
  }

  function apply() {
    try {
      const el = document.documentElement;
      el.setAttribute('lang', HTML[lang] || 'ja');
      el.dataset.lang = lang;
      applyStatic();
    } catch (e) { /* 画面が無いとき（テストなど） */ }
  }

  /** 開いたときに呼ぶ。前に選んだ言葉があれば、それで始める */
  function init() {
    let saved = '';
    try { saved = NS.UI.lsGet(KEY) || ''; } catch (e) { saved = ''; }
    if (!ok(saved) || saved === 'ja') { lang = 'ja'; words = null; apply(); return Promise.resolve('ja'); }
    return set(saved).catch(() => { lang = 'ja'; words = null; apply(); return 'ja'; });
  }

  NS.I18N = {
    LANGS, CODES, ENGINE, FILE, HTML, KEY,
    t, f, set, load, init, pack, apply,
    now: () => lang,
    isJa: () => lang === 'ja',
    nameOf, jaNameOf,
    /** その言葉の表に、いくつ入っているか（「訳した数」を画面に出すため） */
    size: (code) => (packs[code || lang] ? Object.keys(packs[code || lang]).length : 0),
    has: (code) => !!packs[code],
    watch: (fn) => { watchers.add(fn); return () => watchers.delete(fn); },
  };
})(window.Tsuzuri = window.Tsuzuri || {});
