if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /**
 * 作品の言葉（その作品を、何語で書くか）
 *
 * ・作品ごとに選ぶ。はじめは日本語（今までの作品は、何も変わらない）。
 * ・日本語以外を選ぶと、日本語の決まりに合わせた働きを止める：
 *   ・日本語向けの添削ルール（ら抜き・読点・句点・ルビ・字下げなど）
 *   ・原稿用紙での印刷と、縦書き
 *   ・スペースキーで全角の空白（中国語は、段落の頭を全角の空白2つで下げるので、そのまま使えます）
 * ・文字の数え方も変える：英語・韓国語は「単語の数」も出す。
 * ・書き出し（EPUB・Word・投稿サイト用）には、その言葉のしるし（lang）を入れる。
 * ・採点・質問の答え・辞典・使い方の練習は、日本語の作品に向けて作ってあるので、そのままです。
 */
(function (NS) {
  'use strict';
  /**
   * 数や名前が入る言葉を、画面の言葉に直す。
   * util.js を読み込まない所（単体テストなど）でも動くように、無いときは {n} を中身に置きかえるだけにする。
   */
  const tf = (s, v) => (NS.UI && NS.UI.tf ? NS.UI.tf(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && k in v ? String(v[k]) : m)));
  /** 選べる言葉。[しるし, その言葉での名前, 日本語での名前, HTML の lang] */
  const LIST = [
    ['ja', '日本語', '日本語', 'ja'],
    ['en', 'English', '英語', 'en'],
    ['ko', '한국어', '韓国語', 'ko'],
    ['zhs', '简体中文', '中国語・簡体字', 'zh-Hans'],
    ['zht', '繁體中文', '中国語・繁体字', 'zh-Hant'],
  ];
  const CODES = LIST.map((l) => l[0]);
  const ok = (c) => CODES.indexOf(c) >= 0;
  const row = (c) => LIST.find((l) => l[0] === c) || LIST[0];

  /** この作品の言葉 */
  const of = (p) => (p && ok(p.lang) ? p.lang : 'ja');
  // 作品でも、言葉の印（'en' など）でも受け取る
  const isJa = (x) => (typeof x === 'string' ? (ok(x) ? x : 'ja') : of(x)) === 'ja';
  /** 書いた人に見せる名前（日本語の画面では「English（英語）」のように） */
  const label = (c) => (row(c)[1] === row(c)[2] ? row(c)[1] : row(c)[1] + '（' + row(c)[2] + '）');
  const htmlLang = (c) => row(c)[3];
  /** Word・EPUB の中で使う、国まで入れた言葉の印 */
  const MS = { ja: 'ja-JP', en: 'en-US', ko: 'ko-KR', zhs: 'zh-CN', zht: 'zh-TW' };
  const msLang = (c) => MS[ok(c) ? c : 'ja'];
  /** 字と字の間に空白を使う言葉か（単語の数を数えられる） */
  const spaced = (c) => c === 'en' || c === 'ko';
  /** 文の終わりの記号 */
  const enders = (c) => (c === 'en' || c === 'ko' ? /[.!?]+["')\]]*\s/ : /[。！？]+/);

  /** 全角の空白を入れるキーが使える言葉か（日本語と中国語は、段落の頭を下げるのに使う） */
  const fullSpace = (c) => c === 'ja' || c === 'zhs' || c === 'zht';
  /** 縦書き・原稿用紙が使える言葉か */
  const vertical = (c) => c === 'ja';
  /** ルビ（ふりがな）の決まりが使える言葉か */
  const ruby = (c) => c === 'ja';

  /** 日本語以外のときに止める添削ルール（日本語の決まりに合わせて作ってあるもの） */
  const JA_ONLY = [
    'typo', 'misuse', 'redundant', 'ranuki', 'saire', 'retasu', 'keigo2', 'inuki', 'style-mix',
    'bracket-nest', 'bracket-period', 'period', 'ellipsis', 'dash', 'exclamation-space', 'halfwidth',
    'indent', 'sentence-length', 'commas', 'comma-spot', 'ending-repeat', 'conj-repeat', 'no-chain',
    'word-repeat', 'hyouki', 'hiraku', 'style-rule', 'ruby', 'numbers',
  ];
  /** そのまま使えるもの（かっこの数が合っているか、など。どの言葉でも同じように数えられる） */
  const KEEP = ['brackets'];
  /** 止めるルールの一覧（しるし → true）。日本語のときは空 */
  function rulesOff(code) {
    const o = Object.create(null);
    if (!ok(code) || code === 'ja') return o;
    JA_ONLY.forEach((id) => { if (KEEP.indexOf(id) < 0) o[id] = true; });
    return o;
  }

  /** 数え方。日本語・中国語は字の数、英語・韓国語は単語の数も */
  function count(text, code) {
    const s = String(text == null ? '' : text);
    const chars = NS.Text && NS.Text.countChars ? NS.Text.countChars(s) : s.replace(/[\s\u3000]/g, '').length;
    const words = spaced(code) ? (s.trim() ? s.trim().split(/\s+/).length : 0) : 0;
    return { chars, words, spaced: spaced(code) };
  }
  /** 画面に出す言い方（「1,234字」「321語（1,900字）」） */
  function say(text, code) {
    const c = count(text, code);
    const n = (x) => x.toLocaleString('ja-JP');
    return c.spaced ? tf('{n}語', { n: n(c.words) }) : tf('{n}字', { n: n(c.chars) });
  }

  /** 作品に決める（そのままの値は返さない。保存は呼んだ側で） */
  function set(p, code) {
    if (!p) return 'ja';
    if (!ok(code) || code === 'ja') { delete p.lang; return 'ja'; }
    p.lang = code;
    return code;
  }

  NS.WorkLang = { LIST, CODES, of, set, isJa, label, htmlLang, msLang, spaced, enders, fullSpace, vertical, ruby, rulesOff, count, say, JA_ONLY, KEEP };
})(window.Tsuzuri = window.Tsuzuri || {});
