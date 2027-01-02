if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 作品の採点の画面（面白さ・奇抜さ・売れるか）
 * 開くとすぐ、端末の中で文章の形から採点する（NS.Scoring）。「AI でくわしく採点」で Claude に原稿を読んでもらうこともできる（NS.AI.scoreNovel）。
 * 「売れるか」が5.0点以上なら「売れる可能性あり」。採点の記録は作品に30件まで残す（project.scoreLog・project.scoreAi）。
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, icon, btn, clear, toast } = UI;

  const AXES = [
    { id: 'fun', label: '面白さ', desc: '冒頭の引き・会話の釣り合い・読みやすさ・起伏・話の終わり・人物' },
    { id: 'novelty', label: '奇抜さ', desc: '題材・世界の決まり・定番の型・言葉・語り方' },
    { id: 'market', label: '売れるか', desc: '面白さ・つかみ・題材の需要・新しさの程よさ・分量' },
  ];
  const CONF = { low: '低い（短い・途中まで）', medium: 'ふつう', high: '高い' };
  const fmt = (v) => (Number.isFinite(v) ? v.toFixed(1) : '—');
  const pts = (x) => Math.round(x * 100);

  /** 0〜10 の棒。tick：5.0点（売れる可能性ありの線）の目盛りを付ける */
  function bar(value, tick, label) {
    return h('div', { class: 'sc-bar', role: 'img', 'aria-label': label || `10点中${fmt(value)}点` },
      h('span', { class: 'sc-fill', style: { width: Math.max(0, Math.min(100, value * 10)) + '%' } }),
      tick ? h('span', { class: 'sc-tick', title: '5.0点（売れる可能性ありの線）' }) : null);
  }

  function card(axis, value, sub) {
    return h('div', { class: 'sc-card' + (axis.id === 'market' ? ' sc-card-market' : '') },
      h('div', { class: 'sc-card-label' }, axis.label),
      h('div', { class: 'sc-num' }, h('span', { class: 'sc-big' }, fmt(value)), h('span', { class: 'sc-of' }, '／10')),
      bar(value, axis.id === 'market', `${axis.label}：10点中${fmt(value)}点`),
      h('div', { class: 'sc-card-desc' }, sub || axis.desc));
  }

  function verdictBox(market) {
    const v = NS.Scoring.verdict(market);
    return h('div', { class: 'sc-verdict ' + (v.ok ? 'ok' : 'ng'), role: 'status' },
      icon(v.ok ? 'trophy' : 'info', 24),
      h('div', null,
        h('strong', null, v.label),
        h('div', { class: 'small' }, v.ok ? `「売れるか」${fmt(market)}点（5.0点以上で「売れる可能性あり」）` : `「売れるか」${fmt(market)}点。あと${fmt(v.gap)}点で「売れる可能性あり」（5.0点以上）`)));
  }

  const srcLink = (s) => h('a', { href: s.u, target: '_blank', rel: 'noopener noreferrer' }, s.t);

  function workLinks(w) {
    return h('span', { class: 'sc-src' }, '出典：', ...(w.src || []).map((s, i) => [i ? '／' : '', srcLink(s)]).flat());
  }

  /** 開いたときに中身を作る折りたたみ（134作の一覧を開いても重くならないように） */
  function lazyDetails(cls, summary, build) {
    const d = h('details', { class: cls }, h('summary', null, summary));
    let built = false;
    d.addEventListener('toggle', () => {
      if (!d.open || built) return;
      built = true;
      d.append(h('div', { class: 'sc-more-body' }, build()));
    });
    return d;
  }

  /**
   * 売れた理由：受賞・ランキング／部数／デビュー・書籍化／映像化・舞台化などの事実（出典つき）と、夢筆の分析（推測を含む）。
   * 事実と分析を分けて見せる（映像化は売れたあとに決まることも多いので、そう書き添える）
   */
  function reasonsBox(w) {
    const groups = Array.isArray(w.reasons) ? w.reasons : [];
    const n = groups.reduce((a, g) => a + g.items.length, 0);
    if (!n && !w.why) return null;
    return lazyDetails('sc-more sc-reasons', n ? `売れた理由（事実${n}件と分析）` : '売れた理由（分析）', () => [
      groups.map((g) => h('div', { class: 'sc-more-sec', dataset: { group: g.id } },
        h('h6', null, g.label),
        h('ul', null, g.items.map((x) => h('li', null, x.t, x.s ? h('span', { class: 'sc-more-src' }, '（出典：', srcLink(x.s), '）') : null))))),
      w.why ? h('div', { class: 'sc-more-sec sc-analysis' }, h('h6', null, '夢筆の分析（推測を含む）'), h('p', null, w.why)) : null,
      h('p', { class: 'sc-more-note' }, [
        groups.some((g) => g.items.some((x) => !x.s)) ? '出典を書いていない事実は、カードの下の「出典」によるもの。' : '',
        '数や順位はそれぞれの出典が発表した時点のものです。',
        groups.some((g) => g.id === 'media') ? '映像化・舞台化は売れたあとに決まることも多く、売れた原因とは限りません。' : '',
      ].join('')),
    ]);
  }

  /** 読者の感想（要旨）：ほめる声と批判的な声、もとにした感想ページ */
  function voicesBox(w) {
    const v = w.voices;
    if (!v) return null;
    const np = v.praise.length;
    const nc = v.critique.length;
    return lazyDetails('sc-more sc-voices', np || nc ? `読者の感想（要旨）：ほめる声${np}・批判的な声${nc}` : '読者の感想（要旨）', () => [
      v.note ? h('p', { class: 'sc-more-lead' }, v.note) : null,
      np ? h('div', { class: 'sc-more-sec sc-praise' }, h('h6', null, 'ほめる声'), h('ul', null, v.praise.map((x) => h('li', null, x)))) : null,
      nc ? h('div', { class: 'sc-more-sec sc-critique' }, h('h6', null, '批判的な声'), h('ul', null, v.critique.map((x) => h('li', null, x)))) : null,
      v.none ? h('p', { class: 'sc-more-lead' }, v.none) : null,
      (v.pages || []).length ? h('p', { class: 'sc-more-src' }, '感想ページ：', ...v.pages.map((s, i) => [i ? '／' : '', srcLink(s)]).flat()) : null,
      h('p', { class: 'sc-more-note' }, (v.series ? 'シリーズの後の巻の感想も合わせて読みました。' : '') +
        '読書メーター・ブクログの感想ページを検索で読み、多かった声の傾向を、ネタバレを避けて夢筆がまとめた要旨です（感想そのものの引用ではありません）。'),
    ]);
  }

  /** 「参考になりそうな作家」を選んだ理由の札 */
  const PICK_WHY = { near: '題材が近い', gap: '点の低い項目が強い', wide: '書き方の幅を広げる' };

  let worksById = null;
  /** 題材の近い作品（採点の結果）は作品の一部の項目しか持たないので、基準の一覧の作品に置きかえる */
  function fullWork(w) {
    if (!worksById) worksById = new Map(NS.Scoring.WORKS.map((x) => [x.id, x]));
    return (w && worksById.get(w.id)) || w;
  }

  function workCard(w0, extra) {
    const w = fullWork(w0);
    return h('div', { class: 'sc-work', dataset: { work: w.id || '' } },
      h('div', { class: 'sc-work-title' }, h('strong', null, `『${w.title}』`), h('span', { class: 'muted small' }, ` ${w.author}（${w.label}・${w.year}年）`)),
      extra || null,
      w.facts ? h('p', { class: 'small muted' }, w.facts) : null,
      reasonsBox(w),
      voicesBox(w),
      workLinks(w));
  }

  /** 細かい項目の1行：配点のうち取れた点（減点の項目は引かれた点）と、短い棒・説明 */
  function subRow(s) {
    const got = pts(s.w * s.v);
    const score = s.alt ? `${pts(s.v)}%（別の数え方）` : s.neg ? (got ? `−${got}（減点・最大${pts(s.w)}）` : `減点なし（最大${pts(s.w)}）`) : `${got}／${pts(s.w)}`;
    return h('li', { class: 'sc-subrow' + (s.neg ? ' neg' + (got ? ' hit' : '') : '') + (s.alt ? ' alt' : '') },
      h('div', { class: 'sc-sub-head' }, h('span', null, s.label), h('span', { class: 'sc-sub-pts' }, score)),
      h('span', { class: 'sc-minibar', 'aria-hidden': 'true' }, h('span', { style: { width: pts(s.v) + '%' } })),
      s.detail ? h('div', { class: 'sc-sub-detail' }, s.detail) : null);
  }

  /** 項目の箱：値・重み・棒と、細かい項目の内訳（はじめの点＋足し引き） */
  function partBox(pt) {
    const subs = Array.isArray(pt.subs) ? pt.subs : [];
    return h('div', { class: 'sc-part' },
      h('div', { class: 'sc-part-head' }, h('span', null, pt.label), h('span', { class: 'sc-part-w muted' }, `${pts(pt.value)}%・重み${pts(pt.weight)}`)),
      bar(pt.value * 10, false, `${pt.label}：${pts(pt.value)}%`),
      h('div', { class: 'small muted' }, pt.detail),
      subs.length ? h('ul', { class: 'sc-subs', 'aria-label': `${pt.label}の細かい項目` },
        pt.base ? h('li', { class: 'sc-subrow base' }, h('div', { class: 'sc-sub-head' }, h('span', null, 'はじめの点'), h('span', { class: 'sc-sub-pts' }, String(pts(pt.base))))) : null,
        subs.map(subRow)) : null,
      pt.note ? h('div', { class: 'small muted sc-part-note' }, pt.note) : null,
      pt.shrunk ? h('div', { class: 'small muted' }, `短いので割り引き（${pts(pt.raw)}% → ${pts(pt.value)}%）`) : null);
  }

  function list(items, cls) {
    return h('ul', { class: 'sc-list' + (cls ? ' ' + cls : '') }, items.map((x) => h('li', null, x)));
  }

  /** 採点の記録に足す（端末の採点は、前回と同じ結果なら足さない） */
  function record(p, entry) {
    if (!Array.isArray(p.scoreLog)) p.scoreLog = [];
    if (entry.kind === 'quick') {
      const last = [...p.scoreLog].reverse().find((x) => x.kind === 'quick' && x.scope === entry.scope && x.chapter === entry.chapter);
      if (last && last.chars === entry.chars && last.fun === entry.fun && last.novelty === entry.novelty && last.market === entry.market) return;
    }
    p.scoreLog.push(entry);
    if (p.scoreLog.length > 30) p.scoreLog.splice(0, p.scoreLog.length - 30);
    NS.App.touch();
  }

  function open(opts) {
    const App = NS.App;
    const p = App.project;
    if (!p || !NS.Scoring) return;
    opts = opts || {};
    const cur = App.currentChapter ? App.currentChapter() : null;
    // ふだんは全話を採点する（表示中の話だけにも切り替えられる）
    let scope = opts.scope === 'chapter' && cur ? 'chapter' : 'all';
    let controller = null;
    let quick = null;

    const body = h('div', { class: 'score' });
    const scopeRow = h('div', { class: 'sc-scope chips', role: 'radiogroup', 'aria-label': '採点する範囲' });
    const quickBox = h('section', { class: 'sc-quick', 'aria-live': 'polite' });
    const aiBox = h('section', { class: 'sc-ai' });
    const histBox = h('section', { class: 'sc-hist' });
    const refBox = h('section', { class: 'sc-ref' });
    body.append(scopeRow, quickBox, aiBox, histBox, refBox);
    UI.modal({ title: '作品の採点', wide: true, body, onClose: () => { if (controller) controller.abort(); } });

    const chapterOpt = () => (scope === 'chapter' && cur ? { chapterId: cur.id } : {});
    const chapterNo = cur ? p.chapters.indexOf(cur) + 1 : 0;

    function drawScope() {
      clear(scopeRow);
      const total = p.chapters.reduce((n, c) => n + (NS.Text.countChars ? NS.Text.countChars(c.body || '') : (c.body || '').length), 0);
      const opt = (id, label) => h('button', {
        type: 'button', class: 'chip' + (scope === id ? ' active' : ''), role: 'radio', 'aria-checked': String(scope === id),
        onclick: () => { if (scope === id || (controller && !controller.signal.aborted)) return; scope = id; drawScope(); runQuick(); drawAi(); },
      }, label);
      scopeRow.append(h('span', { class: 'small muted' }, '範囲：'), opt('all', `全話（${p.chapters.length}話・${UI.fmtNum(total)}字）`));
      if (cur) scopeRow.append(opt('chapter', `表示中の話（第${chapterNo}話「${cur.title || ''}」）`));
    }

    async function runQuick() {
      clear(quickBox);
      // 結果が出た瞬間に画面が大きくなって、右上の「閉じる」が動くと、押そうとした指が空振りする。待つ間から、結果が出たあとと同じ大きさにしておく
      const some = (chapterOpt().chapterId ? [cur] : p.chapters).some((c) => (c.body || '').trim());
      quickBox.append(h('p', { class: 'muted small' + (some ? ' sc-wait' : '') }, '採点しています…'));
      await UI.afterPaint();
      let r;
      try {
        r = NS.Scoring.score(p, chapterOpt());
      } catch (e) {
        clear(quickBox);
        quickBox.append(h('p', { class: 'sc-error' }, '採点できませんでした：' + (e && e.message ? e.message : e)));
        return;
      }
      quick = r;
      clear(quickBox);
      if (!r.chars) {
        quickBox.append(h('div', { class: 'empty small' }, icon('pen', 22), h('p', null, 'まだ本文がありません。少し書いてから採点してみましょう。')));
        return;
      }
      record(p, { at: r.at, kind: 'quick', scope: r.scope, chapter: r.scope === 'chapter' && cur ? cur.title || '' : '', chars: r.chars, fun: r.scores.fun, novelty: r.scores.novelty, market: r.scores.market });
      UI.put(quickBox,
        h('h3', null, '端末での採点', h('span', { class: 'sc-sub' }, '（文章の形から数えた目安・この端末の中だけで計算）')),
        verdictBox(r.scores.market),
        h('div', { class: 'sc-cards' }, AXES.map((a) => card(a, r.scores[a.id]))),
        h('p', { class: 'small muted sc-meta' }, `${UI.fmtNum(r.chars)}字・${r.chapters}話・${r.kindLabel}・確かさ：${CONF[r.confidence]}` + (r.tags.length ? `・題材：${r.tags.map((t) => t.label).join('、')}` : '')),
        r.notes.length ? h('div', { class: 'sc-notes small' }, r.notes.map((n) => h('p', null, icon('info', 14), ' ', n))) : null,
        r.tips.length ? h('div', { class: 'sc-block' }, h('h4', null, '伸ばすとよい所'), list(r.tips.map((t) => [
          h('strong', null, t.label), h('span', { class: 'sc-axis' }, NS.Scoring.AXES[t.axis]), h('div', null, t.text),
          t.detail ? h('div', { class: 'small muted' }, `いま：${t.detail}`) : null,
          t.ref ? h('div', { class: 'small muted' }, `参考：『${t.ref.title}』— ${t.ref.why}`) : null,
        ]))) : null,
        r.strengths.length ? h('div', { class: 'sc-block' }, h('h4', null, '良いところ'), list(r.strengths.map((s) => [h('strong', null, s.label), h('span', { class: 'small muted' }, `（${s.detail}）`)]))) : null,
        r.similar.length ? h('div', { class: 'sc-block' }, h('h4', null, '題材が近い人気作'),
          h('p', { class: 'small muted' }, '同じ傾向（一般文芸か、ライトノベル・Web 発）の作品を先に出します。同じ題材の作品が少ないときは、「近い題材」の作品も出します。'),
          h('div', { class: 'sc-works' }, r.similar.map((w) => workCard(w, h('div', { class: 'chips' },
            w.shared.map((t) => h('span', { class: 'chip static' }, t)),
            (w.near || []).map((t) => h('span', { class: 'chip static muted' }, `近い題材：${t}`))))))) : null,
        (r.authors || []).length ? h('div', { class: 'sc-block' }, h('h4', null, '参考になりそうな作家'),
          h('p', { class: 'small muted' }, 'いまの題材・傾向と、点の低い項目に合わせて、下の人気作の一覧から選びました。端末の中だけで選んでいて、通信はしません。'),
          h('div', { class: 'sc-authors' }, r.authors.map((a) => h('div', { class: 'sc-author' },
            h('div', { class: 'sc-author-head' },
              h('strong', null, a.author),
              h('span', { class: 'sc-axis' }, PICK_WHY[a.reason] || '参考になりそうな人')),
            h('p', { class: 'small' }, a.why),
            (a.tags || []).length ? h('div', { class: 'chips' }, a.tags.map((t) => h('span', { class: 'chip static' }, t))) : null,
            h('div', { class: 'sc-author-works' }, (a.works || []).map((w) => lazyDetails('sc-more sc-author-work',
              `『${w.title}』${w.label}・${w.year}年`, () => [workCard(w)])))))),
          h('p', { class: 'sc-note small muted' }, 'まねをするためではなく、「同じ題材で、どこを見せ場にしているか」を見るための一覧です。読むかどうかは自由です。')) : null,
        h('details', { class: 'sc-block sc-parts' }, h('summary', null, `項目ごとの内訳（細かい項目 ${r.items || 0}）`),
          h('p', { class: 'small muted' }, '項目の値（0〜100%）は、「はじめの点」に細かい項目の点を足し引きしたもの（「15／30」は配点30のうち15点）。項目の値に重みを掛けて平均し、厳しめの曲線で10点満点にしています（平均6割で約4.9点、8割で約7.3点、9割で約8.6点）。'),
          h('div', { class: 'sc-parts-grid' }, AXES.map((a) => h('div', { class: 'sc-part-col' },
            h('h5', null, `${a.label} ${fmt(r.scores[a.id])}`),
            r.parts[a.id].map(partBox))))));
    }

    function drawAi() {
      clear(aiBox);
      const AI = NS.AI;
      aiBox.append(h('h3', null, 'AI でくわしく採点', h('span', { class: 'sc-sub' }, '（Claude が原稿を読んで、理由つきで採点）')));
      const last = p.scoreAi && (scope === 'all' ? p.scoreAi.scope === 'all' : p.scoreAi.scope === 'chapter' && cur && p.scoreAi.chapter === (cur.title || ''));
      if (!AI || !AI.hasKey()) {
        aiBox.append(h('p', { class: 'small muted' }, 'AI で採点するには、Anthropic の API キーを登録してください（設定 → AI）。キーはこの端末にだけ保存します。料金は使った分だけ、キーを入れた人にかかります。上の採点は、AI を使わないので無料です。'),
          btn('API キーを登録する', { icon: 'lock', small: true, onClick: () => { document.querySelectorAll('.modal-overlay').forEach((o) => o.remove()); App.openSettings('ai'); } }));
      } else {
        const status = h('div', { class: 'small muted sc-ai-status', 'aria-live': 'polite' });
        const go = btn(last ? 'AI でもう一度採点する' : 'AI でくわしく採点する', { icon: 'sparkles', primary: !last, small: true });
        const stop = btn('中止', { small: true, ghost: true, onClick: () => controller && controller.abort() });
        stop.hidden = true;
        go.addEventListener('click', async () => {
          if (controller) return;
          if (!quick || !quick.chars) { toast('採点する本文がありません'); return; }
          controller = new AbortController();
          go.disabled = true;
          stop.hidden = false;
          status.textContent = NS.UI.tf('AI が原稿を読んでいます…（長い作品は数分かかることがあります）');
          let n = 0;
          try {
            const res = await AI.scoreNovel(p, Object.assign({ quick, signal: controller.signal, onText: (snap) => { n = snap.length; status.textContent = NS.UI.tf('AI が採点を書いています…（{n}字）', { n: UI.fmtNum(n) }); } }, chapterOpt()));
            p.scoreAi = res;
            record(p, { at: res.at, kind: 'ai', scope: res.scope, chapter: res.chapter, chars: res.chars, fun: res.fun.score, novelty: res.novelty.score, market: res.market.score });
            App.touch();
            toast('AI の採点が届きました');
            drawAi();
            drawHist();
          } catch (e) {
            status.textContent = '';
            const msg = e && e.message ? e.message : String(e);
            if (!/キャンセル/.test(msg)) toast('AI で採点できませんでした：' + msg, 'error');
          } finally {
            controller = null;
            if (go.isConnected) { go.disabled = false; stop.hidden = true; }
          }
        });
        aiBox.append(AI.costLine('本文と設定資料', 'score'), h('p', { class: 'small ai-note' }, `長い作品は、話ごとに途中を省いて送ります。基準にした人気作のうち、物差しにする${NS.Scoring.WORKS.filter((w) => w.anchor).length}作と、題材の近い作品（最大25作）の一覧（あらすじ・受賞歴などの事実・読者の声の要旨）も一緒に送り、物差しにしてもらいます。`),
          h('div', { class: 'row sc-ai-actions' }, go, stop), status);
      }
      if (last) aiBox.append(aiResult(p.scoreAi));
    }

    function aiResult(a) {
      const byTitle = new Map(NS.Scoring.WORKS.map((w) => [w.title, w]));
      return h('div', { class: 'sc-ai-result' },
        h('p', { class: 'small muted' }, `${UI.fmtDate(a.at, true)} の AI 採点・${a.scope === 'chapter' ? `「${a.chapter}」` : '全話'}・${UI.fmtNum(a.chars)}字・確かさ：${CONF[a.confidence]}`),
        verdictBox(a.market.score),
        h('div', { class: 'sc-cards' }, AXES.map((x) => card(x, a[x.id].score, a[x.id].reason))),
        a.logline ? h('p', { class: 'sc-logline' }, h('span', { class: 'muted small' }, 'ひと言でいうと：'), a.logline) : null,
        a.strengths.length ? h('div', { class: 'sc-block' }, h('h4', null, '良いところ'), list(a.strengths)) : null,
        a.weaknesses.length ? h('div', { class: 'sc-block' }, h('h4', null, '弱いところ'), list(a.weaknesses)) : null,
        a.advice.length ? h('div', { class: 'sc-block' }, h('h4', null, '直し方の提案'), list(a.advice)) : null,
        a.similar.length ? h('div', { class: 'sc-block' }, h('h4', null, '近い人気作'), h('div', { class: 'sc-works' }, a.similar.map((s) => {
          const w = byTitle.get(s.title);
          return w ? workCard(w, h('p', { class: 'small' }, h('span', { class: 'muted' }, '近いところ：'), s.why)) : null;
        }))) : null,
        a.target ? h('p', { class: 'small' }, h('span', { class: 'muted' }, '合う読者と出し方：'), a.target) : null,
        a.note ? h('p', { class: 'small muted' }, a.note) : null);
    }

    function drawHist() {
      clear(histBox);
      const log = Array.isArray(p.scoreLog) ? p.scoreLog.slice().reverse().slice(0, 12) : [];
      if (!log.length) return;
      histBox.append(h('details', { class: 'sc-block' }, h('summary', null, `これまでの採点（${p.scoreLog.length}件）`),
        h('div', { class: 'sc-table-wrap' }, h('table', { class: 'sc-table' },
          h('thead', null, h('tr', null, ['日時', '採点', '範囲', '字数', '面白さ', '奇抜さ', '売れるか'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', null, log.map((x) => h('tr', null,
            h('td', null, UI.fmtDate(x.at, true)), h('td', null, x.kind === 'ai' ? 'AI' : '端末'), h('td', null, x.scope === 'chapter' ? x.chapter || '1話' : '全話'),
            h('td', { class: 'num' }, UI.fmtNum(x.chars)), h('td', { class: 'num' }, fmt(x.fun)), h('td', { class: 'num' }, fmt(x.novelty)),
            h('td', { class: 'num' + (x.market >= NS.Scoring.THRESHOLD ? ' sc-pass' : '') }, fmt(x.market)))))))));
    }

    function drawRef() {
      clear(refBox);
      const S = NS.Scoring;
      const W = S.WORKS;
      let kind = 'all';
      let tag = '';
      const kindRow = h('div', { class: 'chips sc-ref-kind', role: 'radiogroup', 'aria-label': '種類でしぼる' });
      const tagSel = h('select', { class: 'input sc-ref-tag', 'aria-label': '題材でしぼる' });
      const countLine = h('p', { class: 'small muted sc-ref-count', 'aria-live': 'polite' });
      const grid = h('div', { class: 'sc-works' });
      // 基準の作品が559作に増えたので、札を一度に全部作ると、スマートフォンで重くなる。
      // そこで、40作ずつ出し、残りは「もっと見る」で足す（2027-01-02）
      const PAGE = 40;
      let shownN = PAGE;
      const moreBtn = btn('もっと見る', { small: true, ghost: true, onClick: () => { shownN += PAGE; drawList(true); } });
      const allBtn = btn('すべて見る', { small: true, ghost: true, onClick: () => { shownN = Infinity; drawList(true); } });
      const moreRow = h('div', { class: 'sc-ref-more' }, moreBtn, allBtn);
      const tagIds = Object.keys(S.TAGS).filter((id) => W.some((w) => w.tags.includes(id)));
      const shown = () => W.filter((w) => (kind === 'all' || w.kind === kind) && (!tag || w.tags.includes(tag)));
      function drawList(keep) {
        if (!keep) shownN = PAGE;
        const list = shown();
        const end = Math.min(list.length, shownN);
        clear(grid);
        grid.append(...list.slice(0, end).map((w) => workCard(w, [h('p', { class: 'small' }, w.hook),
          h('div', { class: 'chips sc-work-tags' }, w.tags.map((t) => h('span', { class: 'chip static' }, S.TAGS[t] ? S.TAGS[t].label : t)))])));
        const rest = list.length - end;
        countLine.textContent = rest > 0 ? `${end}作を表示（あと${rest}作。全${W.length}作）` : `${list.length}作を表示（全${W.length}作）`;
        moreRow.hidden = rest <= 0;
        const mb = moreBtn.querySelector('span');
        if (mb) mb.textContent = NS.UI.tf('もっと見る（あと{n}作）', { n: rest });
      }
      function drawKinds() {
        clear(kindRow);
        [['all', 'すべて'], ['general', '一般文芸'], ['light', 'ライトノベル・Web']].forEach(([id, label]) => {
          const n = id === 'all' ? W.length : W.filter((w) => w.kind === id).length;
          kindRow.append(h('button', {
            type: 'button', class: 'chip' + (kind === id ? ' active' : ''), role: 'radio', 'aria-checked': String(kind === id),
            onclick: () => { if (kind === id) return; kind = id; drawKinds(); drawList(); },
          }, `${label}（${n}）`));
        });
      }
      tagSel.append(h('option', { value: '' }, '題材：すべて'),
        ...tagIds.map((id) => h('option', { value: id }, `${S.TAGS[id].label}（${W.filter((w) => w.tags.includes(id)).length}）`)));
      tagSel.addEventListener('change', () => { tag = tagSel.value; drawList(); });
      drawKinds();
      // 札は、「基準にした人気作」を開いたときに作る（採点の画面を開くだけでは作らない）
      let listDrawn = false;
      const drawOnce = () => { if (!listDrawn) { listDrawn = true; drawList(); } };
      const refDet = h('details', { class: 'sc-block', ontoggle: () => { if (refDet.open) drawOnce(); } },
        h('summary', null, `基準にした人気作（${W.length}作）`),
          h('p', { class: 'small muted' }, '本屋大賞・直木賞・芥川賞と、ミステリー・SF・ホラー・ファンタジー・児童文学の賞の受賞作・上位作、「このライトノベルがすごい！」の上位作、ライトノベルの新人賞の受賞作、累計部数の大きいライトノベル・Web 発の作品です。受賞歴・部数は、それぞれの出典が発表した時点のもの。'),
          h('p', { class: 'small muted' }, `各作品の「売れた理由」は、受賞・ランキング、部数、デビュー・書籍化のきっかけ、映像化・舞台化などの事実（出典つき）と、夢筆の分析（推測を含む）を分けて載せています。「読者の感想（要旨）」は、読書メーター・ブクログの感想ページを検索で読み、ほめる声と批判的な声の傾向を、ネタバレを避けてまとめたものです（感想そのものの引用ではありません）。感想のまとめがあるのは${W.filter((w) => w.voices).length}作で、ほかの作品には、受賞や部数などの事実と出典だけを載せています。良い所も悪い所も知って、書く作品に生かすための参考です。`),
          h('div', { class: 'sc-ref-filter' }, kindRow, tagSel), countLine, grid, moreRow);
      refBox.append(refDet,
        h('details', { class: 'sc-block' }, h('summary', null, '採点のしかた'),
          // 注意書き（本人の言葉をもとに）：点は目安。書いた本人にとって良い作品なら、それがいちばん
          h('div', { class: 'sc-notes sc-caution small', role: 'note' },
            h('p', null, icon('info', 14), ' ', h('strong', null, '注意'), '　必ずしも、この採点が正しいとは限りません。あなたにとって、作品が良いものであるのなら、それが一番です。点数や助言は、参考程度に留めておくのが安心です。')),
          list([
            '「面白さ」は、冒頭の引き（はじめの400字）・会話と地の文の釣り合い・読みやすさと表記・感情や対立の起伏・話の終わりの引き・人物の立ち方を数えます。',
            '「奇抜さ」は、題材の珍しさ（よく見る題材ほど低い）・世界の決まりと代償、または専門の題材の厚み・よく見る型（転生のきっかけ、ステータス画面など）の少なさ・言葉の幅とたとえ・語り方の工夫を数えます。',
            '「売れるか」は、面白さ・つかみ（冒頭・題名・あらすじ）・題材の需要・新しさの程よさ（奇抜さ6〜8点がいちばん売りやすい目安）・人物・読みやすさ・分量を合わせます。5.0点以上で「売れる可能性あり」です。',
            '項目の多くは、さらに細かい項目に分けて数えます（たとえば冒頭の引きは、書き出しの一文・はじめの400字の引きの言葉・問いかけ・五感・人物の登場と、決まり文句や誤りの減点）。どこで点が取れて、どこで引かれたかは「項目ごとの内訳」で見られます。',
            '「伸ばすとよい所」は、細かい項目のうち、伸ばすと点がいちばん上がりそうな所です。参考の作品は、基準にした人気作のうち、その項目が良く、題材と種類が近いものを選びます。',
            '「題材が近い人気作」は6作まで。同じ傾向（一般文芸か、ライトノベル・Web 発）の作品を先に出し、同じ題材の作品が少ない題材では「近い題材」の作品も出します（例：和風・あやかしには歴史やホラー、異世界ものにはファンタジーやゲームもの）。',
            '読みやすさの目安は、一文の平均35字前後・漢字20〜35%（森岡健二の目安）。編集者や新人賞の下読みが見る点（冒頭の誤字や読みにくさで読むのをやめられる、既視感は不利、人物が立っているか）を参考にしました。',
            `短い文章は良さを確かめきれないので、${UI.fmtNum(S.FULL_CHARS)}字に届くまで良い点を割り引きます。人気作の水準を8点台とするため、点は厳しめです。`,
            '端末での採点は、文章の形から数えた目安です。筋の面白さそのものは読めません。くわしくは「AI でくわしく採点」を使ってください。',
          ])));
    }

    drawScope();
    runQuick().then(() => { drawAi(); drawHist(); });
    drawRef();
  }

  NS.ScoreView = { open };
})(window.Tsuzuri = window.Tsuzuri || {});
