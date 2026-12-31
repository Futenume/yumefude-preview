if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — AI の種類と料金（だれに、いくらかかるか）
 * 本人の要望（2026-12-25）：「夢筆のモデルは無料ですか？」「みんなも使う場合、このモデルに金を取られるってことですか？」
 *   「そしたらひと目でわかるように変えてくれませんか？説明も加えて」「5.6が1番高性能ですよね。アプリにも足してください」
 *
 * ここは、計算と言葉だけ（画面は js/ai.js）。通信はしない。覚えるのは、この端末で今月使った料金の合計と回数だけ（localStorage の tsuzuri.aiSpend）
 *
 * 根拠（2026-12-25 に読んだ、Anthropic の公式の資料）
 *  ・Models overview：Opus 5.6 の名前（claude-opus-5-6）。「どれを使うか迷ったら、たいていの用事は Opus 5.6 から始める」
 *
 * 根拠の追加（2027-01-01 に読んだ、Anthropic の公式の資料。本人の要望で Sonnet 5.6 を足したとき）
 *  ・Models overview・Sonnet のページ：名前は claude-sonnet-5-6。「速さと賢さのいちばん良い組み合わせ」。
 *    ふだんの作業・範囲のはっきりした用事に向く。考える量は、何も指定しないと medium
 *  ・Pricing：送る分 2ドル／答え 10ドル（100万トークン）。キャッシュは書き 2.5ドル・読み 0.1ドル。長い文章で高くなる決まりは無い
 *  ・API and data retention：30日間保存される AI の一覧（Fable 5・Mythos 5・Opus 5.6）に、Sonnet 5.6 は入っていない＝ふつうは保存されない
 *  ・Server-side fallback：Sonnet 5.6 も、ほかの AI が代わりに答える仕組みに対応している（beta の印 server-side-fallback-2026-07-01）
 *  ・Pricing：下の PRICE。Haiku 5.5 だけ、送る分が10万トークンを超えると高くなる。無料のお試しは無い。いちばん少ない買い方は5ドル
 *  ・Server-side fallback pricing・Refusals and fallback pricing：ほかの AI が代わりに答えたときは、1回ごとに、その AI の料金になる。
 *    断られた分は、答えの途中ならかかる。答えが出る前なら、決まった種類のときだけかかる
 *  ・API and data retention：送った文章と答えは、ふつうは保存されない。Opus 5.6 などの決まった AI では、30日間保存される。学習には、許可しないかぎり使われない
 *  ・How do I pay for my Claude API usage?：先に買った分（クレジット）だけ使える。使い切ると止まる。買ってから1年で期限が切れる。
 *    失敗した分は請求されない。途中でつながりを切ったときは、請求されることがある
 *  ・API credits for subscribers：Claude の Max・Ultra・Team の人には、毎月の API クレジットがある（Free・Pro・Enterprise には無い）
 */
(function (NS) {
  'use strict';

  // 100万トークンあたりのドル。in … 送る分、out … 答え（考える分も入る）、write … キャッシュに書く分、read … キャッシュから読む分
  // over … 送る分がこの数を超えたときは、long の料金になる
  const PRICE = {
    'claude-opus-5-6': { in: 4, out: 20, write: 5, read: 0.2 },
    'claude-opus-5-5': { in: 4, out: 20, write: 5, read: 0.2 },
    'claude-opus-5': { in: 5, out: 25, write: 6.25, read: 0.5 },
    'claude-opus-4-8': { in: 5, out: 25, write: 6.25, read: 0.5 },
    'claude-sonnet-5-6': { in: 2, out: 10, write: 2.5, read: 0.1 },
    'claude-sonnet-5-5': { in: 2, out: 10, write: 2.5, read: 0.1 },
    'claude-sonnet-5': { in: 2, out: 10, write: 2.5, read: 0.2 },
    'claude-haiku-5-5': { in: 0.1, out: 0.5, write: 0.125, read: 0.01, over: 100000, long: { in: 0.5, out: 2.5, write: 0.625, read: 0.05 } },
  };
  const FIRST = 'claude-opus-5-5'; // はじめに選んである AI（本人が選び直すまで、変えない）
  // 選べる AI。tag … 名前の横の印、what … どんなときに向くか、price … ほかとくらべた料金、keep … 送った文章が保存される日数
  const MODELS = [
    { id: 'claude-opus-5-6', name: 'Claude Opus 5.6', tag: '新しい', what: 'いちばん新しい Opus。Anthropic が「迷ったら、まずこれ」としている AI です。', price: 'この中では高め（Opus 5.5 と同じ）', keep: 30 },
    { id: FIRST, name: 'Claude Opus 5.5', tag: 'はじめの設定', what: '細かい添削や、むずかしい相談に向いています。', price: 'この中では高め' },
    { id: 'claude-sonnet-5-6', name: 'Claude Sonnet 5.6', tag: '新しい', what: 'いちばん新しい Sonnet。速さと賢さのつり合いが良く、ふだんの作業に向いています。', price: 'Opus の半分（Sonnet 5.5 と同じ）' },
    { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', what: '速くて、Opus より安い AI です。', price: 'Opus の半分' },
    { id: 'claude-haiku-5-5', name: 'Claude Haiku 5.5', what: 'いちばん安い AI です。かんたんな確かめに向いています。', price: 'Opus の40分の1（とても長い文章を送るときは8分の1）' },
  ];
  const modelOf = (id) => MODELS.find((m) => m.id === id) || MODELS.find((m) => m.id === FIRST);

  const YEN = 160; // 1ドルを何円として計算するか。円は目安（請求はドル）。日本銀行の公表では、2026年12月16日の17時に162円台

  const count = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
  /** 1回ぶんの usage（送った・答えたトークンの数）の料金（ドル）。料金を知らない AI なら null */
  function priceOf(model, u) {
    const p = PRICE[model]; if (!p || !u) return null;
    const put = count(u.input_tokens); const write = count(u.cache_creation_input_tokens); const read = count(u.cache_read_input_tokens);
    const q = p.over && put + write + read > p.over ? p.long : p;
    return (put * q.in + write * q.write + read * q.read + count(u.output_tokens) * q.out) / 1e6;
  }
  // 断られた（refusal）とき、答えが出る前でも料金がかかる種類（Refusals and fallback pricing の表）。ほかの種類と、種類の無いものは、かからない
  const BILLED = new Set(['bio', 'frontier_llm', 'reasoning_extraction']);
  const free = (u, why) => !count(u.output_tokens) && !BILLED.has(String((why && why.category) || ''));
  /**
   * AI の返事（msg）から、かかった料金の目安（ドル）を出す。分からないときは null（でたらめな数を出さない）
   * ほかの AI が代わりに答えたときは、usage.iterations に1回ずつ入っているので、足し合わせる（上の usage は、答えた1回ぶんだけ）。
   * 断られた回は、料金がかからなくても数が入っている。答えが出る前に断られた回は、種類を見て、かかるものだけを足す
   */
  function costOf(msg) {
    const u = msg && msg.usage; if (!u || typeof u !== 'object') return null;
    const all = Array.isArray(u.iterations) ? u.iterations.filter((t) => t && typeof t === 'object') : [];
    const turns = all.length ? all : [u];
    // 断られた理由は、その回のあとに入る「fallback」の印（content の中）の trigger に書いてある。最後の回は stop_details
    const why = (Array.isArray(msg.content) ? msg.content : []).filter((b) => b && b.type === 'fallback').map((b) => b.trigger);
    const each = turns.map((t, i) => {
      const last = i === turns.length - 1;
      if ((!last || msg.stop_reason === 'refusal') && free(t, last ? msg.stop_details : why[i])) return 0;
      return priceOf(t.model || msg.model, t);
    });
    return each.some((c) => c == null) ? null : each.reduce((a, b) => a + b, 0);
  }

  /** ドルを、円の目安の言葉に：0円・1円未満・約13円・約1,200円 */
  function yen(usd) {
    const y = count(usd) * YEN;
    if (!y) return '0円';
    return y < 1 ? '1円未満' : `約${Math.round(y).toLocaleString('ja-JP')}円`;
  }

  // ───── この端末で、今月使った分 ─────
  const KEY = 'tsuzuri.aiSpend';
  const monthOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  /** { usd: 合計のドル, n: 回数, blind: 料金が分からなかった回数 }。月が変わっていれば、0 から */
  function spent(now) {
    const v = NS.UI ? NS.UI.lsGet(KEY, null) : null; const m = monthOf(now || new Date());
    return v && typeof v === 'object' && v.m === m ? { usd: count(v.usd), n: Math.floor(count(v.n)), blind: Math.floor(count(v.blind)) } : { usd: 0, n: 0, blind: 0 };
  }
  /** 1回ぶんを足す（usd が null なら、回数だけ） */
  function add(usd, now) {
    const s = spent(now); const next = { m: monthOf(now || new Date()), usd: s.usd + count(usd), n: s.n + 1, blind: s.blind + (usd == null ? 1 : 0) };
    if (NS.UI) NS.UI.lsSet(KEY, next);
    return next;
  }

  NS.AICost = { PRICE, MODELS, FIRST, YEN, KEY, modelOf, priceOf, costOf, yen, spent, add };
})(globalThis.Tsuzuri = globalThis.Tsuzuri || {});
