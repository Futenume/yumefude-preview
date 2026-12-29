if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 使い方の練習で「決めた言葉が書けたか」を見分ける部品（画面にはふれない。npm test で確かめる）
 *
 * 前の版は「5文字以上増えたら、できた」と数えていた。そのため、短い言葉（4文字以下）や、前の文を消して書き直したときに反応しなかった。
 * いまは、書く言葉を1つに決めて、その言葉が書けたら「できた」にする。
 *
 * 読んだ資料
 *  - W3C「Making Content Usable for People with Cognitive and Learning Disabilities」：
 *    I need inputs to accept different formats and not mark them as mistakes.
 *    → 漢字でも、ひらがなでも、全角でも、半角でも、「。」を付けなくても、書けたことにする
 *  - Diátaxis「Tutorials」：At every stage, when you ask your student to do something, they must see the result you promise.
 *  - MDN「compositionend」：日本語の変換（IME）が終わったとき・取り消したときに出る知らせ → 変換の途中では、決めるのを待つ
 */
(function (NS) {
  'use strict';

  // あってもなくてもよい字（句読点・感嘆符・中黒・三点リーダー）
  const OPTIONAL = /[。、.,!?・…‥]/g;
  const isOptional = (ch) => /^[。、．，.,！？!?・…‥]$/.test(ch);

  /** 比べるための形にそろえる：全角の数字→半角、半角カナ→全角、カタカナ→ひらがな、大文字→小文字、空白を除く（keep＝句読点は残す） */
  function norm(s, keep) {
    s = String(s == null ? '' : s).normalize('NFKC').toLowerCase()
      .replace(/[\s\u200b\u200c\u200d\ufeff]/g, '')
      .replace(/[『｢]/g, '「').replace(/[』｣]/g, '」')
      .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
    return keep ? s : s.replace(OPTIONAL, '');
  }

  /**
   * 書く言葉（{見せる形|ほかの書き方|…} で、ほかの書き方も受け付ける）を読む。例：'{朝|あさ}になった。'
   * 戻り値：show（見せる形）・cells（見せる1字ずつ）・forms（受け付ける書き方。s＝比べる形、k＝句読点も残した形、
   * at[i]＝比べる形の i 字目まで書けたとき、見せる字は何字目まで書けたことになるか）
   */
  function parse(spec) {
    const segs = [];
    let last = 0;
    const src = String(spec == null ? '' : spec);
    for (const m of src.matchAll(/\{([^{}]+)\}/g)) {
      if (m.index > last) segs.push([src.slice(last, m.index)]);
      segs.push(m[1].split('|'));
      last = m.index + m[0].length;
    }
    if (last < src.length) segs.push([src.slice(last)]);
    const show = segs.map((a) => a[0]).join('');
    const cells = Array.from(show);
    // 書き方の組み合わせ（多くても数十通り）
    let forms = [{ s: '', k: '', at: [0], n: 0 }];
    segs.forEach((alts) => {
      const len = Array.from(alts[0]).length; // 見せる字の数
      const next = [];
      forms.forEach((f) => alts.forEach((alt, ai) => {
        const g = { s: f.s, k: f.k + norm(alt, true), at: f.at.slice(), n: f.n + len };
        if (ai === 0) {
          // 見せる形：1字ずつ、書けたところまで明るくする
          Array.from(alt).forEach((ch, i) => { const t = norm(ch); g.s += t; for (let j = 0; j < t.length; j++) g.at.push(f.n + i + 1); });
        } else {
          // ほかの書き方：その言葉を書き終えたら、見せる字をまとめて明るくする
          const t = norm(alt);
          g.s += t;
          for (let j = 0; j < t.length; j++) g.at.push(j === t.length - 1 ? f.n + len : f.n);
        }
        next.push(g);
      }));
      forms = next;
    });
    const seen = new Set();
    forms = forms.filter((f) => (seen.has(f.k) ? false : seen.add(f.k)));
    return { show, cells, forms };
  }

  const countOf = (hay, needle) => {
    if (!needle) return 0;
    let n = 0;
    for (let i = hay.indexOf(needle); i >= 0; i = hay.indexOf(needle, i + needle.length)) n++;
    return n;
  };

  /**
   * 書き始めたときの文（base）を覚えておき、そのあと書いた字だけを取り出す。
   * 前からある字を消したら、その分は覚えから外す（前の文を消して、同じ言葉を書き直したときも、新しく書いたことになる）
   */
  function tracker(base) {
    base = String(base == null ? '' : base);
    let cur = base;
    let added = '';
    return {
      update(text) {
        text = String(text == null ? '' : text);
        if (text === cur) return added;
        cur = text;
        const max = Math.min(base.length, cur.length);
        let p = 0;
        while (p < max && base[p] === cur[p]) p++;
        let s = 0;
        while (s < max - p && base[base.length - 1 - s] === cur[cur.length - 1 - s]) s++;
        added = cur.slice(p, cur.length - s);
        if (p + s < base.length) base = base.slice(0, p) + base.slice(base.length - s);
        return added;
      },
      base: () => base,
      text: () => cur,
      added: () => added,
    };
  }

  /**
   * どこまで書けたか。target＝parse の結果、typed＝書いた字（tracker の added や、欄の中身）。
   * o.whole＝欄の中身がその言葉だけのとき「できた」（名前の欄など）。o.text・o.base＝本文のぜんぶと、書き始めの文（数を比べて見分ける）
   * 戻り値：n（見せる字の何字目まで書けたか）・done（できた）・full（「。」なども書けた）・same（見せる形のとおりに書けた）
   *         wrong（ちがう字を書いている）・next（次に書く字）
   */
  function check(target, typed, o) {
    o = o || {};
    const t = norm(typed);
    const k = norm(typed, true);
    const all = o.text == null ? null : norm(o.text);
    const allK = o.text == null ? null : norm(o.text, true);
    const base = o.text == null ? null : norm(o.base);
    const baseK = o.text == null ? null : norm(o.base, true);
    const total = target.cells.length;
    let n = 0; let end = 0; let any = 0; let done = false; let full = false; let same = false;
    const showK = norm(target.show, true);
    target.forms.forEach((f) => {
      const hit = o.whole ? t === f.s : t.includes(f.s) || (all != null && countOf(all, f.s) > countOf(base, f.s));
      if (hit && f.s) {
        done = true;
        const hitK = o.whole ? k === f.k : k.includes(f.k) || (allK != null && countOf(allK, f.k) > countOf(baseK, f.k));
        if (hitK) full = true;
        // 見せる形（漢字など）のとおりに書けたか
        if (f === target.forms[0] || showK === f.k) same = true;
      }
      // いま書いている所：書いた字のおしまいが、言葉の頭と何字合っているか。
      // 「」のボタンは、閉じるかっこも先に入れる。中を書いている途中は、おしまいの閉じるかっこを除いて見る
      const last = f.s.slice(-1);
      const e = !hit && /[」》）)]/.test(last) && t.endsWith(last) ? t.slice(0, -1) : t;
      for (let len = Math.min(f.s.length, e.length); len > 0; len--) {
        if (e.endsWith(f.s.slice(0, len))) { end = Math.max(end, f.at[len]); break; }
      }
      // どこかに、言葉の頭が何字まであるか（途中でちがう字を書いたときも、書けた所は明るいままにする）
      let lo = 0;
      for (let len = 1; len <= f.s.length; len++) { if (!t.includes(f.s.slice(0, len))) break; lo = len; }
      any = Math.max(any, f.at[lo]);
    });
    if (done) n = full ? total : lastSolid(target, total);
    else n = Math.max(end, any);
    // 句読点は、その次の字が書けたら、書けたことにする
    return {
      n, total, done, full, same,
      wrong: !done && t.length > 0 && (end < any || end === 0),
      next: done ? '' : (target.cells.slice(n).find((ch) => !isOptional(ch)) || ''),
    };
  }
  /** おしまいの「。」などを除いた、見せる字の数 */
  function lastSolid(target, total) {
    let n = total;
    while (n > 0 && isOptional(target.cells[n - 1])) n--;
    return n;
  }

  /**
   * 打つ手を止めてから、「できた」にするまでの時間（ミリ秒）。
   *  - 「。」まで書けた：すぐ（0.5秒）。「。」がまだ：これから打つかもしれないので、少し待つ
   *  - 変換の途中（composing）：変換を決めるのを待つ。見せる形のとおりなら短く、読みがなのままなら長く
   */
  function restMs(r, composing) {
    if (composing) return r.same ? (r.full ? 1000 : 1800) : 3000;
    return r.full ? 500 : 1500;
  }

  NS.WordCheck = { norm, parse, tracker, check, restMs, isOptional };
})((typeof window !== 'undefined' ? window : globalThis).Tsuzuri = (typeof window !== 'undefined' ? window : globalThis).Tsuzuri || {});
