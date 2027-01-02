if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 題名しらべ（同じ・似た題名が、もうあるか）
 *
 * ・調べるのは、この端末の中だけ。採点の基準にしている人気作559作と、自分の作品の題名と比べる
 * ・外の検索は、押したときだけ、その検索のページが新しい画面で開く。夢筆から自動で送ることはしない
 * ・見つからなかったときは「見つかりませんでした」とだけ言う。「どこにもない」とは言わない
 * ・ブラウザでも Node でも動く、純粋な関数だけ
 */
(function (NS) {
  'use strict';

  /** 副題の区切り（ここから後ろは、本題の外と見る） */
  const SUB = /[:：〜～—–|｜]/;
  /** 消して比べる字（空白・かぎかっこ・記号・長音） */
  const DROP = /[\s\u3000、。，．,.・…‥!！?？'"'"“”‘’「」『』（）()〔〕［］\[\]【】〈〉《》｛｝{}〜～—–\-‐―ー~^＾*＊+＋/／\\｜|#＃%％&＆@＠$＄_＿=＝<>＜＞:：;；★☆♪♡♥→←↑↓]/g;

  /** カタカナをひらがなに（長音はこのあと DROP で落とす） */
  const toHira = (s) => s.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

  /**
   * 比べるための形にそろえる。
   * 大文字小文字・全角半角・カタカナひらがな・空白・記号・長音のちがいは、同じものとして扱う。
   */
  function norm(s) {
    if (!s) return '';
    let t = String(s);
    try { t = t.normalize('NFKC'); } catch (e) { /* 古いブラウザ */ }
    t = toHira(t.toLowerCase());
    return t.replace(DROP, '');
  }

  /** 副題を落とした本題（「夢の筆：はじまりの章」→「夢の筆」）。落とすと短すぎるときは、そのまま */
  function mainPart(s) {
    const t = String(s || '').trim();
    const i = t.search(SUB);
    const head = i > 0 ? t.slice(0, i).trim() : t;
    const cut = head.replace(/[（(〔［\[【][^）)〕］\]】]*[）)〕］\]】]\s*$/, '').trim();
    const out = cut || head;
    return norm(out).length >= 2 ? out : t;
  }

  /** 2つの字の並びが、どれだけ重なっているか（0〜1）。2字ずつの組で数える */
  function dice(a, b) {
    if (!a || !b) return 0;
    if (a === b) return 1;
    if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
    const pair = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const k = s.slice(i, i + 2); m.set(k, (m.get(k) || 0) + 1); } return m; };
    const A = pair(a); const B = pair(b); let hit = 0; let na = 0; let nb = 0;
    A.forEach((n) => { na += n; });
    B.forEach((n, k) => { nb += n; hit += Math.min(n, A.get(k) || 0); });
    return (2 * hit) / (na + nb);
  }

  /** 字を入れ替える回数（レーベンシュタイン距離） */
  function dist(a, b) {
    if (a === b) return 0;
    if (!a.length || !b.length) return Math.max(a.length, b.length);
    let prev = new Array(b.length + 1);
    for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }

  /** 題名どうしの近さ（0〜1）。そろえた形で比べる */
  function sim(a, b) {
    const x = norm(a); const y = norm(b);
    if (!x || !y) return 0;
    if (x === y) return 1;
    const lev = 1 - dist(x, y) / Math.max(x.length, y.length);
    return Math.max(0, (lev + dice(x, y)) / 2);
  }

  const NEAR = 0.72; // これ以上で「とても近い」
  const PART_MIN = 3; // 「一部が同じ」と言うのに要る、短いほうの字数

  /** 片方がもう片方を丸ごと含んでいるか（短いほうが3字以上のときだけ） */
  function inside(x, y) {
    if (!x || !y || x === y) return false;
    const s = x.length <= y.length ? x : y; const l = x.length <= y.length ? y : x;
    return s.length >= PART_MIN && l.indexOf(s) >= 0;
  }

  /**
   * 題名を、手元のデータと比べる。
   *   title … 調べる題名
   *   works … 比べる本（{ title, author, label, year } の配列。ふつうは採点の基準の人気作）
   *   mine  … 自分の作品（{ id, title } の配列）。いま開いている作品は skipId で外す
   * 返り値 { title, empty, same, near, part, mine, checked }
   */
  function check(title, opts) {
    const o = opts || {};
    const t = String(title || '').trim();
    const out = { title: t, empty: !norm(t), same: [], near: [], part: [], mine: [], checked: 0 };
    if (out.empty) return out;
    const key = norm(t); const head = norm(mainPart(t));
    (o.works || []).forEach((w) => {
      const k = norm(w.title);
      if (!k) return;
      out.checked++;
      const s = sim(t, w.title);
      const row = { title: w.title, author: w.author || '', label: w.label || '', year: w.year || '', sim: Math.round(s * 100) / 100 };
      if (k === key) out.same.push(row);
      else if (s >= NEAR) out.near.push(row);
      else if (k === head || inside(key, k)) out.part.push(row);
    });
    (o.mine || []).forEach((m) => {
      if (o.skipId && m.id === o.skipId) return;
      const k = norm(m.title);
      if (!k) return;
      const s = sim(t, m.title);
      if (k === key || s >= NEAR) out.mine.push({ id: m.id, title: m.title, sim: Math.round(s * 100) / 100, same: k === key });
    });
    const by = (a, b) => b.sim - a.sim;
    out.near.sort(by); out.part.sort(by); out.mine.sort(by);
    out.part = out.part.slice(0, 8);
    out.near = out.near.slice(0, 8);
    return out;
  }

  /**
   * 外の検索を開くためのアドレス。押したときだけ開く。
   * それぞれの場所の中は、Google の「site:」で探す（各サイトの検索の作りが変わっても、ずれにくい）。
   */
  function links(title) {
    const t = String(title || '').trim();
    if (!t) return [];
    const g = (q) => 'https://www.google.com/search?q=' + encodeURIComponent(q);
    const quoted = '"' + t.replace(/"/g, '') + '"';
    return [
      { id: 'web', name: 'ウェブ全体', note: '同じ題名の小説・本・漫画・アニメがないか', url: g(quoted + ' 小説') },
      { id: 'narou', name: '小説家になろうの中', note: '投稿作品', url: g('site:ncode.syosetu.com ' + quoted) },
      { id: 'kakuyomu', name: 'カクヨムの中', note: '投稿作品', url: g('site:kakuyomu.jp ' + quoted) },
      { id: 'alphapolis', name: 'アルファポリスの中', note: '投稿作品', url: g('site:alphapolis.co.jp ' + quoted) },
      { id: 'pixiv', name: 'pixiv の中', note: '投稿作品', url: g('site:pixiv.net ' + quoted) },
      { id: 'ndl', name: '国立国会図書館サーチの中', note: '本になっている作品', url: g('site:ndlsearch.ndl.go.jp ' + quoted) },
    ];
  }

  /** それぞれの場所で、自分で検索したい人のための入り口（題名は自分で貼り付ける） */
  const SITES = [
    { id: 'narou', name: '小説家になろう', url: 'https://yomou.syosetu.com/' },
    { id: 'kakuyomu', name: 'カクヨム', url: 'https://kakuyomu.jp/' },
    { id: 'alphapolis', name: 'アルファポリス', url: 'https://www.alphapolis.co.jp/' },
    { id: 'ndl', name: '国立国会図書館サーチ', url: 'https://ndlsearch.ndl.go.jp/' },
  ];

  NS.TitleCheck = { norm, mainPart, sim, dice, dist, check, links, SITES, NEAR };
})((typeof window !== 'undefined' ? window : globalThis).Tsuzuri = (typeof window !== 'undefined' ? window : globalThis).Tsuzuri || {});
