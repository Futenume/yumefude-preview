if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 「質問する」の画面
 * 本人の要望（2026-12-25）：「この機能はどうやって使ったらいい？や、こんな機能はある？などに適した回答をしてくれるもの」
 *                          「一応、AIにも対応できるようにしといてください」「そのボタンにも後で何か言われないよう説明を加えといてください」
 *
 * ・まず、用意してある答え（js/askdata.js）から探す（js/ask.js）。この端末の中だけで探し、どこにも送らない。無料。
 *   ぴったりの答えがないときは、近いものを並べるか、「見つかりませんでした」と正直に出す
 * ・AI には、「AIに聞く」を押したときだけ聞く。押すボタンのすぐ上に、だれが・いくら払うか、何を送るかを、いつも書いておく
 *
 * 根拠（W3C「Making Content Usable for People with Cognitive and Learning Disabilities」）
 *  ・Provide Search … 打つ間に候補を出す・いろいろな言い方で探せる・結果に分かる題を付ける・長い一覧にしない
 *  ・Make It Easy to Find Help and Give Feedback … 困ったどの画面からも行ける・そこから作者に伝えられる
 *  ・Notify Users of Fees and Charges at the Start of a Task … お金がかかることと、その額（幅があるときは、いちばん多い額と、変わる理由）を、始める前に、やさしい言葉ではっきり見せる
 *  WCAG 2.2「Consistent Help」… 入り口は、いつも同じ所に置く
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, icon, btn, clear } = UI;
  const A = () => NS.App;

  const MAX = 200; // 質問の長さ。AI に送る量（料金）が、これで決まる
  const fits = (e) => !e.need || e.need();
  const byId = (id) => NS.AskData.LIST.find((e) => e.id === id && fits(e)) || null;
  const touch = () => !!(NS.Shape && NS.Shape.touchDevice()) || matchMedia('(pointer: coarse)').matches;

  // はじめに見せる質問の例。いま開いている画面のことを先に（WCAG 2.2「Help」：いまの機能の助けを出す）
  const EXAMPLES = {
    home: ['first', 'new-work', 'import', 'where-saved', 'install', 'free'],
    write: ['ruby', 'boten', 'vertical', 'find', 'history', 'typo'],
    lore: ['person', 'relmap', 'gift', 'names', 'timeline', 'world'],
    ideas: ['idea', 'idea-find', 'foreshadow', 'reading', 'idea-lore', 'plot'],
    plot: ['plot', 'plot-ch', 'outline', 'foreshadow', 'ch-order', 'idea-lore'],
    map: ['map-new', 'map-land', 'map-stamp', 'map-range', 'map-road', 'map-dist'],
  };
  const TL = ['tl-rows', 'tl-months', 'tl-pace', 'tl-same', 'tl-kind', 'age']; // 設定資料の年表を開いているとき
  function examples() {
    const r = A() && A().route;
    const at = r === 'lore' && document.querySelector('.tlb, .tl-head, .tl-headrow') ? TL : EXAMPLES[r] || EXAMPLES.home;
    return at.map(byId).filter(Boolean);
  }

  // 夢筆を開いている間だけ覚えておくもの（保存しない）。「〇〇を開く」で見に行って、戻ってきたときのため
  let recent = []; // さっき見た答え
  const paid = new Map(); // 質問 → AI の答え。お金を払った答えなので、画面を閉じても、もう一度見られるようにする
  function keep(q, res) { paid.delete(q); paid.set(q, res); if (paid.size > 5) paid.delete(paid.keys().next().value); }

  // ───── 答えの文 ─────
  /** {nav}・{help} を、この画面の形に合わせた言い方に */
  const where = (s) => { const w = NS.Tour.where(); return s.replace(/\{nav\}/g, w.nav).replace(/\{help\}/g, w.help); };
  /** 答えの全文（{{絵:名前}} の印つき） */
  const textOf = (e) => { const s = e.say ? e.say() : ''; return where(e.full && s ? s : [e.a, s].filter(Boolean).join('\n')); };
  /** 答えを、段落・番号つきの手順・箇条書きに組む（「使い方」の「よくある質問」でも使う） */
  const answer = (e) => NS.Tour.rich(textOf(e));

  // ───── AI に渡す文 ─────
  const MARK = { no: '（この機能はない）', alt: '（別のやり方でできる）' };
  /** 全部の答えの題と、質問に近い答え10個の全文。作品や設定資料は入れない */
  function docsFor(q) {
    const all = NS.AskData.LIST.filter(fits);
    const near = (NS.Ask.search(q, 5).all || []).slice(0, 10).map((x) => x.entry);
    return {
      titles: all.map((e) => [e.id, e.q, MARK[e.has] || '']),
      entries: near.map((e) => [e.id, e.q, NS.Tour.plain(textOf(e).replace(/\{\{(?:[a-z0-9]+:)?([^{}]+)\}\}/g, '「$1」'))]),
    };
  }

  /**
   * 開く。opts … { q: '質問' }（すぐに探す）・{ id: '答えの名前' }（その答えを出す）
   */
  function open(opts) {
    opts = opts || {};
    let shut = () => {};
    let alive = true;
    let job = null; // 動いている AI（AbortController）
    const stopAi = () => { if (job) job.abort(); job = null; };
    const close = () => shut();
    const trail = []; // 見てきた順。「戻る」で1つ前へ

    const input = h('input', {
      type: 'search', class: 'input ask-input', enterkeyhint: 'search', autocomplete: 'off', maxlength: MAX,
      placeholder: '例：縦書きで書ける？', 'aria-label': '質問', autofocus: !touch(),
    });
    const say = h('p', { class: 'visually-hidden', role: 'status' }); // 結果を読み上げる所
    const main = h('div', { class: 'ask-main' });
    const list = h('div', { class: 'ask-groups' });

    // ───── 部品 ─────
    /** 質問の題を並べる。押すと、その答えを出す */
    const items = (es) => h('ul', { class: 'ask-list' }, es.map((e) => h('li', null,
      h('button', { type: 'button', class: 'ask-item', dataset: { id: e.id }, onclick: (ev) => go({ e, from: ev.currentTarget }) }, h('span', null, e.q), icon('right', 16)))));

    /** 1つの答え。text … 聞いたことば（「あります」「できます」を選ぶのに使う） */
    function card(e, text) {
      const b = NS.Ask.badge(e, text || e.q);
      const L = e.lesson && NS.Tour.LESSONS[e.lesson];
      const tour = L && NS.Tour.TOURS_ORDER.includes(e.lesson);
      return h('article', { class: 'ask-card', dataset: { id: e.id } },
        h('h3', { class: 'ask-title' }, b ? h('span', { class: 'ask-badge is-' + b.kind }, b.text) : null, h('span', null, e.q)),
        h('div', { class: 'ask-text' }, answer(e)),
        e.at || L ? h('div', { class: 'row wrap ask-go' },
          e.at === 'feedback' ? A().feedbackLink({ small: true }) : e.at ? NS.Places.button(e.at, close, { whereClass: 'ask-where' }) : null,
          L ? btn(tour ? `見学ツアーで見る（約${L.minutes}分）` : `練習してみる（約${L.minutes}分）`, { icon: 'play', small: true, ghost: true, class: 'ask-lesson', onClick: () => {
            close();
            document.querySelectorAll('.modal-overlay').forEach((o) => { if (o.querySelector('.settings')) o.remove(); });
            NS.Tour.start(e.lesson);
          } }) : null) : null);
    }
    const seen = (e) => { recent = [e.id, ...recent.filter((x) => x !== e.id)].slice(0, 3); };
    const relatives = (e) => (e.more || []).map(byId).filter(Boolean);
    const block = (title, node, cls) => h('section', { class: 'ask-block' + (cls ? ' ' + cls : '') }, h('h3', { class: 'ask-h' }, title), node);
    const tell = () => h('div', { class: 'ask-tell' },
      h('p', { class: 'small' }, 'ほしい機能や、分かりにくい所は、作者に伝えられます。Google フォームが、新しいタブで開きます。'), A().feedbackLink({ small: true }));

    // ───── 聞く前 ─────
    function start() {
      clear(main);
      const asked = [...paid.keys()].reverse().slice(0, 3);
      if (asked.length) {
        main.appendChild(block('さっきの AI の答え（見直しは無料）', h('ul', { class: 'ask-list' }, asked.map((q) => h('li', null,
          h('button', { type: 'button', class: 'ask-item', dataset: { q }, onclick: () => go({ q }) }, h('span', null, `「${q}」`), icon('right', 16)))))));
      }
      const old = recent.map(byId).filter(Boolean);
      if (old.length) main.appendChild(block('さっき見た答え', items(old)));
      main.appendChild(block('たとえば', items(examples()), 'ask-examples'));
    }
    /** はじめの形へ。質問の欄も空にする */
    function home() { stopAi(); trail.length = 0; input.value = ''; start(); say.textContent = ''; }
    /** 打っている間の候補（いちばん下の一覧は動かさない。答えの所に、入れかえて出す）。AI の答えを待っている間は、そのまま */
    function hint() {
      if (job) return;
      const q = input.value.trim();
      if (!q) { home(); return; }
      const r = NS.Ask.search(q, 5);
      if (!r.list.length) return;
      clear(main);
      main.appendChild(block('もしかして', items(r.list.map((x) => x.entry)), 'ask-hints'));
    }

    // ───── 答えを出す ─────
    /** view … { q: 聞いたことば } か { e: 答え, from: 押した所 }。typed … そのとき質問の欄にあったことば */
    function go(view) {
      if (view.q) input.value = view.q;
      view.typed = input.value;
      trail.push(view); if (trail.length > 30) trail.shift();
      show(view);
    }
    function back() {
      const gone = trail.pop();
      const prev = trail[trail.length - 1];
      if (prev) { input.value = prev.typed; show(prev); } else home();
      // 下の一覧から開いたときは、押した所へ戻る
      if (gone && gone.from && gone.from.isConnected) gone.from.focus();
      else if (!prev) { bodyOf().scrollTop = 0; top.focus({ preventScroll: true }); }
    }
    function show(view) {
      stopAi(); clear(main);
      const head = h('div', { class: 'ask-head', tabindex: '-1' },
        h('p', { class: 'ask-asked' }, view.q ? ['「', h('strong', null, view.q), '」の答え'] : '選んだ質問の答え'),
        btn('戻る', { icon: 'left', small: true, ghost: true, class: 'ask-back', onClick: back }));
      main.appendChild(head);
      if (view.e) {
        seen(view.e);
        main.appendChild(card(view.e));
        const more = relatives(view.e);
        if (more.length) main.appendChild(block('いっしょに見るとよい答え', items(more)));
        say.textContent = view.e.q;
      } else found(view.q);
      land(head);
    }
    function found(q) {
      const r = NS.Ask.search(q, 5);
      const es = r.list.map((x) => x.entry);
      const top1 = r.level ? es[0] : null;
      if (top1) {
        seen(top1);
        if (r.level === 1) main.appendChild(h('p', { class: 'ask-maybe' }, 'たぶんこれのことです。ちがうときは、下の「近い答え」も見てください。'));
        main.appendChild(card(top1, q));
        const more = relatives(top1);
        const rest = es.slice(1).filter((e) => !more.includes(e));
        if (r.level === 1) {
          if (rest.length) main.appendChild(block('近い答え', items(rest)));
          if (more.length) main.appendChild(block('いっしょに見るとよい答え', items(more)));
        } else {
          if (more.length) main.appendChild(block('いっしょに見るとよい答え', items(more)));
          if (rest.length) main.appendChild(h('details', { class: 'ask-rest' }, h('summary', null, `ほかに近い答え（${rest.length}）`), items(rest)));
        }
        say.textContent = (r.level === 1 ? 'たぶんこれのことです。' : '答えが見つかりました。') + top1.q;
      } else if (es.length) {
        main.appendChild(h('p', { class: 'ask-none' }, 'ぴったりの答えは、見つかりませんでした。近いものは、こちらです。'));
        main.appendChild(items(es));
        say.textContent = NS.UI.tf('ぴったりの答えは、見つかりませんでした。近いものを並べました。');
      } else {
        main.appendChild(h('div', { class: 'ask-none' },
          h('p', null, h('strong', null, '見つかりませんでした。'), '用意してある答えの中に、合うものがありません。'),
          h('ul', { class: 'tour-bullets' },
            h('li', null, '「ルビ」「印刷」のような、短いことばでも探せます。'),
            h('li', null, '下の「一覧から選ぶ」には、答えが全部並んでいます。'))));
        say.textContent = NS.UI.tf('見つかりませんでした。');
      }
      main.appendChild(ai(q, r.level === 2));
      if (!top1) main.appendChild(tell());
    }

    // ───── AI に聞く ─────
    /** 押す前の説明と「AIに聞く」。答えが見つかっているとき（folded）と、キーがないときは、たたんでおく（ボタンは、いつも説明といっしょに出る） */
    function ai(q, folded) {
      const box = h('div', { class: 'ask-ai-in' });
      const has = NS.AI && NS.AI.hasKey();
      const had = paid.get(q);
      const wrap = (folded && !had) || !has
        ? h('details', { class: 'ask-ai' }, h('summary', null, icon('sparkles', 16), h('span', null, has ? 'この答えで分からないときは、AI にも聞けます（お金がかかります）' : 'AI にも聞けます（キーを入れた人だけ。お金がかかります）')), box)
        : h('section', { class: 'ask-ai' }, h('h3', { class: 'ask-h' }, icon('sparkles', 16), h('span', null, 'AI にも聞けます（お金がかかります）')), box);
      if (!has) {
        box.append(
          h('p', null, h('strong', null, 'いまはAI は動きません。0円です。'), 'AI に聞けるのは、設定の「AI」に、自分の APIキーを入れた人だけです。'),
          h('p', null, 'キーを入れて AI に聞くと、使った分のお金がかかります。キーを入れた人が、Anthropic（AI の会社）に払います。'),
          h('p', null, '上の答えと、下の一覧は、ずっと無料です。'),
          h('div', { class: 'row wrap' }, NS.Places.button('ai', close)));
        return wrap;
      }
      const m = NS.AICost.modelOf(A().settings.aiModel);
      const docs = docsFor(q);
      const most = Math.max(1, Math.ceil(NS.AI.helpMost(q, docs) * NS.AICost.YEN));
      const now = h('p', { class: 'ask-ai-now' }, NS.AI.costNow('help'));
      const out = h('div', { class: 'ask-ai-out' });
      const state = h('p', { class: 'ask-ai-state', role: 'status' });
      const row = h('div', { class: 'row wrap' });
      const ready = () => { clear(row); row.append(btn('AIに聞く', { icon: 'sparkles', primary: true, class: 'ask-ai-go', onClick: run })); };
      /** AI の答えと、そのもとにした夢筆の説明 */
      function put(res) {
        clear(out);
        const es = res.items.map(byId).filter(Boolean);
        const got = h('section', { class: 'ask-ai-answer', tabindex: '-1' },
          h('p', { class: 'ask-ai-mark' }, icon('sparkles', 15), h('span', null, 'AI が作った文です。まちがうことがあります。大事なことは、下の説明や画面で確かめてください。')),
          res.answer.split(/\n+/).filter((t) => t.trim()).map((t) => h('p', { class: 'ask-ai-text' }, t)));
        out.append(got);
        if (es.length) out.append(block('夢筆の説明（作者が用意した答え）', h('div', { class: 'ask-cards' }, es.map((e) => card(e)))));
        return got;
      }
      async function run() {
        stopAi();
        const mine = new AbortController(); job = mine;
        clear(row);
        row.append(btn('やめる', { icon: 'x', class: 'ask-ai-stop', onClick: () => mine.abort() }));
        row.firstChild.focus();
        state.textContent = NS.UI.tf('AI に聞いています…');
        try {
          const res = await NS.AI.askHelp(q, docs, { signal: mine.signal });
          keep(q, res);
          if (!alive || job !== mine) return;
          state.textContent = NS.UI.tf('AI の答えが届きました。');
          const got = put(res);
          got.focus({ preventScroll: true });
          got.scrollIntoView({ block: 'nearest' });
        } catch (e) {
          if (!alive || job !== mine) return;
          state.textContent = e.message;
        } finally {
          if (job === mine) { job = null; ready(); now.textContent = NS.AI.costNow('help'); }
        }
      }
      box.append(
        h('p', { class: 'ask-ai-fee' }, icon('yen', 18), h('span', null, h('strong', null, '押すと、お金がかかります。'), `1回で、多くても約${most.toLocaleString('ja-JP')}円です。`)),
        h('ul', { class: 'tour-bullets' },
          h('li', null, '払うのはAPIキーを入れた人（あなた）です。使った分を、Anthropic（AI の会社）に払います。'),
          h('li', null, '押さなければ、0円です。上の答えと、下の一覧は、ずっと無料です。'),
          h('li', null, '送るのは質問のことばと、夢筆の説明の文だけです。作品や設定資料は送りません。', m.keep ? `送った文は、${m.keep}日間、Anthropic に保存されます。` : ''),
          h('li', null, 'AI の答えは、まちがうことがあります。')),
        h('p', { class: 'ask-ai-note' }, `使う AI は ${m.name} です（設定の「AI」で変えられます）。円は、1ドル${NS.AICost.YEN}円で計算した目安です。質問が長いほど、少し高くなります。`),
        now, row, state, out);
      ready();
      if (had) { state.textContent = NS.UI.tf('さっきの AI の答えです。見直すだけなら、お金はかかりません。'); put(had); }
      return wrap;
    }

    // ───── 一覧から選ぶ ─────
    const all = NS.AskData.LIST.filter(fits);
    NS.AskData.GROUPS.forEach((g) => {
      const mine = all.filter((e) => e.group === g.id);
      const d = h('details', { class: 'ask-group', ontoggle: () => { if (d.open && d.children.length === 1) d.appendChild(items(mine)); } },
        h('summary', null, icon(g.icon, 18), h('span', { class: 'ask-group-name' }, h('strong', null, g.name), h('span', null, g.what)), h('span', { class: 'ask-group-n' }, String(mine.length))));
      list.appendChild(d);
    });

    // ───── 組み立て ─────
    const top = h('p', { class: 'ask-lead', tabindex: '-1', dataset: touch() ? { focus: 'top' } : {} },
      '使い方や、「こんな機能はある？」を、ことばで聞いてください。', h('span', null, '答えは無料です。'));
    let timer = 0;
    const form = h('form', { class: 'ask-form', role: 'search', onsubmit: (e) => {
      e.preventDefault(); clearTimeout(timer);
      const q = input.value.trim();
      if (!q) { input.focus(); return; }
      if (touch()) input.blur(); // キーボードをしまって、答えを広く見せる
      go({ q });
    } }, input, btn('調べる', { icon: 'search', primary: true, class: 'ask-submit' }));
    form.querySelector('.ask-submit').type = 'submit';
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(() => { if (alive) hint(); }, 220); });
    const root = h('div', { class: 'ask' }, top, form, say, main, h('h3', { class: 'ask-h ask-all' }, UI.tf('一覧から選ぶ（{n}の答え）', { n: all.length })), list);
    const bodyOf = () => root.closest('.modal-body') || root;
    /** 答えの頭を見える所へ。質問の欄もいっしょに見えるなら、いちばん上のまま */
    function land(head) {
      const b = bodyOf(); if (!root.isConnected) return;
      b.scrollTop = 0;
      const a = head.getBoundingClientRect(); const r = b.getBoundingClientRect();
      if (a.top - r.top > r.height * 0.3) b.scrollTop += a.top - r.top - 6;
      head.focus({ preventScroll: true });
    }

    start();
    shut = UI.modal({ title: '質問する', wide: true, light: true, body: root, onClose: () => { alive = false; clearTimeout(timer); stopAi(); } });
    // 探す用意は、画面を描いたあとで少しずつ
    UI.afterPaint().then(() => { if (alive) NS.Ask.prepare(); });
    const e0 = opts.id && byId(opts.id);
    if (e0) go({ e: e0 }); else if (opts.q) go({ q: String(opts.q).trim().slice(0, MAX) });
    return close;
  }

  NS.AskView = { open, answer, textOf, docsFor, byId, examples };
})(window.Tsuzuri = window.Tsuzuri || {});
