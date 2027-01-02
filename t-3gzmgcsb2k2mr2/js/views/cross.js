if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 「食い違い」の画面（設定資料の中のタブ）
 * 設定資料・年表・世界観ルールに書いたことを1つずつ、全話の本文と照らし合わせた結果を並べる。調べるのは js/cross.js。
 *
 * ・どの設定も、かならず5つの様子のどれかに入れて見せる（調べられなかったものを、黙って落とさない）
 * ・本文も設定も書き換えない。「無視」と「確かめた」の印と、AI の見立てだけを、作品に付ける（どれも取り消せる）
 * ・AI に見てもらうのは、本人のキーがあって、ボタンを押したときだけ。送るのは、決められなかった設定と、関係のありそうな文だけ
 * ・開いたら調べはじめる。本文を直して戻ってくると、変わった話だけを調べ直す
 */
(function (NS) {
  'use strict';
  const UI = NS.UI; const X = NS.Cross;
  const { h, icon, btn, clear, toast } = UI;
  const P = () => NS.App.project; const touch = () => NS.App.touch();
  const TYPE = { character: '人物', place: '場所', term: '用語', org: '組織', creature: '生物', world: '世界観ルール', time: '年表' };
  const ICON = { character: 'users', place: 'map', term: 'tag', org: 'flag', creature: 'paw', world: 'shield', time: 'clock' };

  /** 様子：見出し・説明 */
  const STATE = {
    bad: ['食い違い', '設定とちがうことが、本文に書いてありそうな所です。本文か設定の、どちらかを直してください。'],
    maybe: ['食い違いかも', 'ちがう人やもののことかもしれない所です。読んで、確かめてください。'],
    look: ['見てほしい', '合っているかどうかを、機械では決められない設定です。関係のありそうな文を並べています。読んで合っていたら「確かめた」を押してください。'],
    same: ['合っている', '設定どおりに書いてある所が見つかったか、自分で確かめた設定です。'],
    none: ['まだ出てこない', '本文に関係のありそうな所が見つからなかった設定です。まだ書いていないか、機械が見落としています。'],
    hidden: ['無視した', '「無視」にした知らせです。ここから元に戻せます。'],
  };
  const PAGE = 40;

  let V = null; // いま開いている画面 { box, bar, sum, chips, list, run, busy, err }
  const blank = (id) => ({ id, res: null, state: '', type: '', open: new Set(), shut: new Set(), more: new Set(), page: PAGE, top: 0 });
  let keep = blank(''); // 画面を離れても覚えておくこと（本文を見に行って、戻ってきたときのため。作品ごと）

  let job = null; // AI に見てもらっている間 { id 作品, ac やめる合図 }。画面を離れても続ける（料金がむだにならないように）
  let said = null; // AI に見てもらった結果や、失敗のわけ { id, text, ng }

  const kindOf = (it) => (it.owner ? it.type : /^(?:timeline|pace|weekday)$/.test(it.field) ? 'time' : 'world');
  const placesOf = (q, state) => (state === 'hidden' ? q.hid : state === 'bad' ? q.bad.concat(q.maybe) : state === 'maybe' ? q.maybe : state === 'look' ? q.looks : state === 'same' ? q.same : []);
  const inState = (q, state) => (state === 'hidden' ? q.hid.length > 0 : q.state === state || (state === 'look' && q.also));

  // ───── 本文の所 ─────
  /** 本文の、その言葉の所へ。書き直して場所がずれていたら、近くから探す */
  function goText(x) {
    const c = P().chapters.find((y) => y.id === x.c); if (!c) { toast('その話はもうありません'); return; }
    let s = x.s;
    if (c.body.slice(s, s + x.raw.length) !== x.raw) {
      let best = -1; for (let k = c.body.indexOf(x.raw); k >= 0; k = c.body.indexOf(x.raw, k + 1)) if (best < 0 || Math.abs(k - x.s) < Math.abs(best - x.s)) best = k;
      if (best < 0) { toast('その文はもう本文にありません。もう一度調べます'); run(); return; } s = best;
    }
    NS.App.navigate('write', { id: c.id }); setTimeout(() => { if (NS.Views.write.focusRange) NS.Views.write.focusRange(s, s + x.raw.length); }, 60);
  }
  /** 本文 t の a〜b を、ルビ（｜親文字《ルビ》）や傍点（《《…》》）の途中で切れないように広げる */
  function ruby(t, a, b) {
    const dot = t.lastIndexOf('《《', a); const end = dot >= 0 ? t.indexOf('》》', dot) : -1; if (end >= b && !t.slice(dot, end).includes('\n')) return [dot, end + 2];
    const bar = Math.max(t.lastIndexOf('｜', a), t.lastIndexOf('|', a)); const l = bar >= 0 ? t.indexOf('《', bar) : -1; if (l >= a && !t.slice(bar, l).includes('\n')) { a = bar; b = Math.max(b, l); }
    const r = t[b] === '《' ? t.indexOf('》', b) : -1; return [a, r > 0 ? r + 1 : b];
  }
  /** その言葉のある文（長い文は、近くだけ）。言葉に印を付ける。whole … 文ぜんぶが「所」のとき（見てほしい）は、意味の近い言葉（x.w）にだけ、うすい線を引く */
  function quote(x, whole) {
    const t = (P().chapters.find((y) => y.id === x.c) || { body: '' }).body; if (t.slice(x.s, x.e) !== x.raw) return [x.raw];
    let a = x.s; let b = x.e; while (a > 0 && x.s - a < 40 && !/[\n。！？」]/.test(t[a - 1])) a--; while (b < t.length && b - x.e < 40 && !/[\n。！？」]/.test(t[b]) && !(whole && /[\n。！？」]/.test(t[b - 1]))) b++; while (/[。！？」]/.test(t[b] || '')) b++;
    const cut = (s) => NS.Text.stripRuby(s).replace(/\s*\n\s*/g, '　'); const head = (a > 0 && !/[\n。！？」]/.test(t[a - 1]) ? '…' : '') + cut(t.slice(a, x.s)).replace(/^　+/, ''); const tail = cut(t.slice(x.e, b)) + (b < t.length && !/[\n。！？」]/.test(t[b - 1] || '') && t[b] !== '\n' ? '…' : ''); const mid = cut(x.raw);
    if (whole && x.w) { const [w0, w1] = ruby(t, x.w[0], x.w[1]); if (w0 >= x.s && w1 <= x.e) return [head + cut(t.slice(x.s, w0)), h('span', { class: 'cross-word' }, cut(t.slice(w0, w1))), cut(t.slice(w1, x.e)) + tail]; }
    return whole ? [head + mid + tail] : [head, h('mark', { class: 'note-mark' }, mid), tail];
  }

  // ───── 印を付ける（どれも「元に戻す」がある）─────
  function mark(list, key, on, msg) {
    const p = P(); const i = list.indexOf(key); if (on === (i >= 0)) return; if (on) list.push(key); else list.splice(i, 1); touch(); run();
    if (msg) toast(msg, null, { label: '元に戻す', onClick: () => { if (P() === p) mark(list, key, !on, ''); } });
  }
  const ignore = (x, on) => { const c = P().chapters.find((y) => y.id === x.c); if (c) mark(c.ignored, x.key, on, on ? 'この知らせを無視にしました' : 'もう一度知らせるようにしました'); };
  /** 作品の印（name … crossOk か crossAi）を変える。「元に戻す」で、前のままに戻す */
  function change(name, fn, msg) {
    const p = P(); const before = p[name]; fn(p); touch(); run(); toast(msg, null, { label: '元に戻す', onClick: () => { if (P() !== p) return; if (before) p[name] = before; else delete p[name]; touch(); run(); } });
  }
  const confirmRow = (q, on) => change('crossOk', (p) => X.confirm(p, q, on), on ? `「${q.it.label}」を、確かめたことにしました` : `「${q.it.label}」を、まだ確かめていないことにしました`);
  const dropAi = (q) => change('crossAi', (p) => { p.crossAi = p.crossAi.filter((x) => x.k !== q.key); }, `「${q.it.label}」の、AI の見立てを消しました`);
  function openSetting(it) {
    if (it.owner) NS.App.navigate('lore', { id: it.owner }); else NS.App.navigate('lore', { tab: kindOf(it) === 'time' ? 'timeline' : 'rules' });
  }

  // ───── AI に見てもらう ─────
  async function askAI(ask) {
    const p = P(); const ac = new AbortController(); const mine = job = { id: p.id, ac, n: ask.rows.length }; said = null; draw();
    try {
      const items = await NS.AI.judgeSettings(ask.text, { signal: ac.signal }); const now = P(); if (job !== mine) return; job = null; if (!now || now.id !== p.id) return; // 別の作品を開いていたら、入れない
      const n = X.askTake(now, ask, items); touch(); said = { id: p.id, text: `AI の見立て：食い違い ${n.x}${n.x ? '（「食い違いかも」に入れました）' : ''}・合っている ${n.o}・決められない ${n.q}` }; if (V) run(); else toast(said.text);
    } catch (e) { if (job !== mine) return; job = null; said = { id: p.id, ng: true, text: ac.signal.aborted ? '途中でやめました。' : e.message || String(e) }; if (V) draw(); else if (!ac.signal.aborted) toast(said.text, 'error'); }
  }
  /** 「見てほしい」の上に出す、AI に見てもらう案内。キーが無くても、何ができるかは見せる */
  function aiBox(rows) {
    const p = P(); const on = job && job.id === p.id; const list = X.askable(rows); const last = said && said.id === p.id ? h('p', { class: 'cross-said' + (said.ng ? ' is-ng' : ''), role: 'status' }, said.text) : null; if (!NS.AI || (!on && !list.length)) return last ? h('section', { class: 'card cross-ai' }, last) : null;
    if (on) return h('section', { class: 'card cross-ai' }, h('p', { class: 'cross-said', role: 'status' }, `AI が、${job.n}件の設定を読んでいます…（ほかの画面を見ていても、続きます）`), h('div', { class: 'row wrap' }, btn('やめる', { icon: 'x', small: true, title: '途中でやめても、料金がかかることがあります', onClick: () => job && job.ac.abort() })));
    const key = NS.AI.hasKey(); const ask = X.askFor(p, list); const rest = list.length - ask.rows.length;
    return h('section', { class: 'card cross-ai' }, last, h('p', { class: 'note-say' }, 'ここの設定が本文と合っているかを、AI に読んでもらえます。AI もまちがえるので、答えは目安です。'),
      h('div', { class: 'row wrap' }, key ? btn(`AI に見てもらう（${ask.rows.length}件）`, { icon: 'sparkles', small: true, onClick: () => askAI(ask) }) : btn('AI の設定を開く', { icon: 'sliders', small: true, onClick: () => NS.App.openSettings('ai') }), rest > 0 && key ? h('span', { class: 'note-sub' }, `残りの${UI.fmtNum(rest)}件は、そのあとに（1回に${X.ASK.rows}件まで）`) : null),
      NS.AI.costLine(`設定${ask.rows.length}件と、関係のありそうな文とその前後（約${UI.fmtNum(Math.max(100, Math.round(ask.chars / 100) * 100))}字）だけ`, 'judge'));
  }

  // ───── 設定1つ ─────
  function placeBox(q, x, state) {
    const judge = state !== 'look' && state !== 'same';
    return h('div', { class: 'cross-at' }, h('span', { class: 'note-no' }, `第${x.no}話`), h('p', { class: 'note-qt' }, quote(x, state === 'look' || x.ai)),
      judge ? h('p', { class: 'cross-say' }, x.say, x.fix ? h('strong', null, `　→「${x.fix}」`) : null) : x.word ? h('p', { class: 'note-sub' }, x.word === x.mine ? `「${x.mine}」が出てくる文` : `「${x.mine}」に近い言葉：「${x.word}」`) : null,
      h('div', { class: 'row wrap cross-acts' }, btn('本文で見る', { icon: 'right', small: true, onClick: () => goText(x) }),
        state === 'hidden' ? btn('もう一度知らせる', { icon: 'undo', small: true, ghost: true, onClick: () => ignore(x, false) }) : judge ? btn('無視', { icon: 'eyeoff', small: true, ghost: true, title: 'この知らせを無視する（あとで元に戻せます）', onClick: () => ignore(x, true) }) : null));
  }
  function rowBox(q) {
    const st = keep.state; const id = `${st}\t${q.it.id}`; const all = placesOf(q, st); const first = st === 'bad' || st === 'maybe' || st === 'hidden'; const open = first ? !keep.shut.has(id) : keep.open.has(id);
    const n = st === 'same' ? q.sames : st === 'look' ? all.length + q.more : all.length; const max = keep.more.has(id) ? all.length : X.LOOK.first;
    // 話の途中で変わる設定は、どの話の分かを出す（設定の「何話から」）
    const span = q.it.from || q.it.until ? `第${q.it.from || 1}話${q.it.until ? '〜第' + (q.it.until - 1) + '話' : 'から'}` : '';
    const head = [h('span', { class: 'cross-k' }, q.it.label), span ? h('span', { class: 'since-mark' }, span) : null, h('span', { class: 'cross-v' }, q.it.text), n ? h('span', { class: 'cross-n' }, `${st === 'look' && q.again ? '新しく' : ''}${UI.fmtNum(n)}か所`, icon('chevron', 14)) : null];
    const toggle = () => { const set = first ? keep.shut : keep.open; if (set.has(id)) set.delete(id); else set.add(id); draw(id); };
    return h('div', { class: 'cross-row' + (open && n ? ' is-open' : '') },
      n ? h('button', { type: 'button', class: 'cross-q', 'aria-expanded': String(open), dataset: { id }, onclick: toggle }, head) : h('div', { class: 'cross-q' }, head),
      open && n ? h('div', { class: 'cross-ats' }, all.slice(0, max).map((x) => placeBox(q, x, st)),
        all.length > max ? btn(`もっと見る（あと${all.length - max}）`, { small: true, ghost: true, onClick: () => { keep.more.add(id); draw(id); } }) : null,
        (all.length <= max && n > all.length) ? h('p', { class: 'note-sub' }, `ほかに${UI.fmtNum(n - all.length)}か所あります。`) : null) : null,
      st === 'look' && open ? h('div', { class: 'row wrap cross-foot' }, q.again ? h('span', { class: 'note-sub' }, '前に確かめたあとに、新しく出てきた所です。') : q.ai && q.ai.v === 'q' ? h('span', { class: 'note-sub' }, 'AI にも決められませんでした。') : q.also ? h('span', { class: 'note-sub' }, q.state === 'same' ? 'ほかの所は設定どおりでした。' : 'ほかの所に食い違いがありそうです。') : null, btn('確かめた', { icon: 'check', small: true, title: '読んで、設定どおりだと確かめた（設定を書き直すと、また出ます）', onClick: () => confirmRow(q, true) })) : null,
      st === 'same' && q.ok ? h('div', { class: 'row wrap cross-foot' }, h('span', { class: 'note-sub' }, '自分で確かめた'), btn('取り消す', { small: true, ghost: true, onClick: () => confirmRow(q, false) })) : st === 'same' && q.ai && q.ai.v === 'o' && !q.same.length ? h('div', { class: 'row wrap cross-foot' }, h('span', { class: 'note-sub cross-why' }, `AI の見立て：${q.ai.why}`), btn('取り消す', { small: true, ghost: true, onClick: () => dropAi(q) })) : null);
  }
  /** 人物などの1人分（世界観ルールと年表は、それぞれ1つにまとめる） */
  function cardBox(k, list) {
    const it = list[0].it; const kind = kindOf(it); const name = it.owner ? it.name : TYPE[kind];
    return h('section', { class: 'cross-card', dataset: { key: k } }, h('div', { class: 'cross-head' }, icon(ICON[kind], 16), h('h3', { class: 'note-name' }, name, it.owner ? h('small', null, TYPE[kind]) : null), btn(it.owner ? '設定を開く' : `${TYPE[kind]}を開く`, { small: true, ghost: true, onClick: () => openSetting(it) })), list.map(rowBox));
  }

  // ───── 画面 ─────
  function drawBar() {
    clear(V.bar); V.meter = null;
    if (V.err) { UI.append(V.bar, [h('p', { class: 'note-state' }, X.unable() ? 'このブラウザは古いため、全話の照合が動きません。執筆の画面の「設定チェック」は、これまでどおり使えます。' : '調べる部品を読み込めませんでした。インターネットにつながる所で、もう一度お試しください。'), X.unable() ? null : btn('もう一度', { small: true, onClick: () => run() })]); return; }
    if (V.busy) {
      V.meter = h('div', { class: 'meter big', role: 'progressbar', 'aria-label': '全話を調べています', 'aria-valuemin': 0, 'aria-valuemax': 100 }, h('span')); V.say = h('p', { class: 'note-state', role: 'status' }, keep.res ? '変わった所を調べ直しています…' : '全話を調べています…');
      UI.append(V.bar, [V.say, V.meter]); return;
    }
    const R = keep.res; if (!R) return; const n = R.counts; const all = R.rows.length;
    const lead = !R.chars ? 'まだ本文がありません。「執筆」で書くと、ここで照らし合わせられます。' : n.bad ? `${UI.fmtNum(all)}の設定のうち、${UI.fmtNum(n.bad)}つに、食い違いがありそうです。` : n.maybe ? `はっきりした食い違いは、見つかりませんでした。${n.maybe}つは、確かめてください。` : '機械で分かる食い違いは、見つかりませんでした。';
    UI.append(V.bar, [h('p', { class: 'cross-lead', role: 'status' }, lead), h('p', { class: 'note-sub' }, UI.tf('{n}話・{c}字を調べました。', { n: R.chapters, c: UI.fmtNum(R.chars) }),
      R.off.length ? UI.tf('オフにしている項目（{list}）は、知らせていません。', { list: R.off.map((id) => UI.tf((NS.Consistency.RULE_MAP[id] || {}).name || id)).join('・') }) : ''),
      !R.near && R.chars ? h('div', { class: 'row wrap cross-nodata' }, h('p', { class: 'note-sub' }, '言葉の意味のデータを読み込めなかったので、「見てほしい」には、言葉が同じ所だけを並べています。'), btn('もう一度', { small: true, onClick: again })) : null]);
  }
  /** 言葉の意味のデータを、もう一度読み込んで、調べ直す */
  async function again(e) {
    const me = V; const b = e.currentTarget; b.disabled = true; try { await NS.WordNear.load(); if (V === me) run(); } catch (x) { if (V !== me) return; b.disabled = false; toast('読み込めませんでした。インターネットにつながる所で、もう一度お試しください。', 'error'); }
  }
  function drawChips(rows) {
    clear(V.chips); clear(V.kinds); const R = keep.res; if (!R) return; const hid = rows.filter((q) => q.hid.length).length; const n = Object.assign({ hidden: hid }, R.counts); n.look += R.also;
    if (!keep.state || (keep.state === 'hidden' && !hid)) keep.state = X.STATES.find((s) => n[s]) || 'none';
    const pick = (k, v) => { if (keep[k] === v && k === 'state') return; keep[k] = keep[k] === v ? '' : v; keep.page = PAGE; draw(); };
    X.STATES.concat(hid ? ['hidden'] : []).forEach((s) => V.chips.appendChild(h('button', { type: 'button', class: `chip cross-chip is-${s}` + (keep.state === s ? ' active' : ''), 'aria-pressed': String(keep.state === s), dataset: { state: s }, onclick: () => pick('state', s) }, h('i', { 'aria-hidden': 'true' }), STATE[s][0], h('b', null, UI.fmtNum(n[s])))));
    // 多いときは、種類でもしぼれるように
    const now = rows.filter((q) => inState(q, keep.state)); const by = {}; now.forEach((q) => { const k = kindOf(q.it); by[k] = (by[k] || 0) + 1; }); const kinds = Object.keys(TYPE).filter((k) => by[k]); if (keep.type && !by[keep.type]) keep.type = '';
    if (kinds.length > 1 && now.length > 8) kinds.forEach((k) => V.kinds.appendChild(h('button', { type: 'button', class: 'chip' + (keep.type === k ? ' active' : ''), 'aria-pressed': String(keep.type === k), dataset: { kind: k }, onclick: () => pick('type', k) }, `${TYPE[k]} ${by[k]}`)));
    V.kinds.hidden = !V.kinds.firstChild;
  }
  function drawList(rows) {
    clear(V.list); if (!keep.res) return; const now = rows.filter((q) => inState(q, keep.state) && (!keep.type || kindOf(q.it) === keep.type));
    // 「見てほしい」は、まだどこも決まっていない設定から（ほかの所で分かった設定は、そのあと）
    if (keep.state === 'look') now.sort((a, b) => (a.also ? 1 : 0) - (b.also ? 1 : 0));
    const show = now.slice(0, keep.page); const groups = new Map(); show.forEach((q) => { const k = q.it.owner || kindOf(q.it); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(q); });
    V.list.appendChild(h('p', { class: 'note-say cross-about' }, now.length ? STATE[keep.state][1] : `「${STATE[keep.state][0]}」の設定は、ありません。`));
    if (keep.state === 'look' || job) { const a = aiBox(rows); if (a) V.list.appendChild(a); }
    groups.forEach((l, k) => V.list.appendChild(cardBox(k, l)));
    if (now.length > show.length) V.list.appendChild(btn(`もっと見る（あと${UI.fmtNum(now.length - show.length)}）`, { ghost: true, onClick: () => { keep.page += PAGE; draw(); } }));
  }
  const scroller = () => { const a = V.box.closest('.lore-detail'); return a && a.scrollHeight > a.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(a).overflowY) ? a : V.box.closest('.view'); };
  /** 書き直す。画面の位置と、いま選んでいるボタンは、そのまま */
  function draw(id) {
    if (!V) return; const v = scroller(); const top = v ? v.scrollTop : 0; const a = document.activeElement; const back = !id && a && V.box.contains(a) && (a.dataset.state ? ['state', a.dataset.state] : a.dataset.kind ? ['kind', a.dataset.kind] : a.dataset.id ? ['id', a.dataset.id] : null);
    const rows = keep.res ? keep.res.rows : []; drawBar(); drawChips(rows); drawList(rows); if (v) v.scrollTop = top;
    const f = id ? ['id', id] : back; if (f) { const b = [...V.box.querySelectorAll(`[data-${f[0]}]`)].find((x) => x.dataset[f[0]] === f[1]); if (b) b.focus({ preventScroll: true }); }
  }

  /** 全話を調べる（変わっていない話は、すぐ終わる） */
  async function run() {
    if (!V) return; const me = V; const p = P(); const no = ++V.run; const live = () => V === me && V.run === no && P() === p; V.err = null; let shown = false; const t0 = Date.now();
    const tick = (t) => {
      if (!live()) return; if (!shown) { if (!t.wait && Date.now() - t0 < 300) return; shown = true; V.busy = true; drawBar(); } // すぐ終わるときは、ちらつかないように、棒を出さない
      const n = Math.round(t.part * 100); V.meter.firstChild.style.width = n + '%'; V.meter.setAttribute('aria-valuenow', String(n)); if (t.wait) V.say.textContent = NS.UI.tf('言葉の意味のデータを読み込んでいます…（はじめてのときだけ）'); else if (t.near) V.say.textContent = NS.UI.tf('意味の近い文を探しています…'); else if (p.chapters.length > 1) V.say.textContent = `${keep.res ? '調べ直しています' : '全話を調べています'}…（第${t.no}話）`;
    };
    if (!keep.res) { V.busy = true; shown = true; drawBar(); }
    try { const R = await X.sweep(p, { enabled: NS.App.settings.consistency, live, tick }); if (!live()) return; V.busy = false; if (R) keep.res = R; draw(); if (NS.Views.lore.refreshTabs) NS.Views.lore.refreshTabs(); }
    catch (e) { console.error(e); if (!live()) return; V.busy = false; V.err = e; draw(); }
  }

  /** 設定資料の「食い違い」タブの中身 */
  function pane() {
    const p = P(); if (keep.id !== p.id) keep = blank(p.id); const box = h('div', { class: 'entry-form cross-pane' });
    box.append(h('h2', { class: 'pane-title' }, '食い違いを調べる'), h('p', { class: 'note-say' }, '設定資料・年表・世界観ルールに書いたことを1つずつ、全話の本文と照らし合わせます。'));
    if (!X.has(p)) { box.append(h('div', { class: 'empty' }, h('p', null, 'まだ比べる設定がありません。人物や場所を登録すると、ここで本文と照らし合わせられます。'), btn('人物を登録する', { icon: 'users', onClick: () => NS.App.navigate('lore', { tab: 'character' }) }))); return box; }
    V = { box, bar: h('section', { class: 'cross-bar card' }), chips: h('div', { class: 'chips cross-chips', role: 'group', 'aria-label': '様子でしぼる' }), kinds: h('div', { class: 'chips cross-kinds', role: 'group', 'aria-label': '種類でしぼる', hidden: true }), list: h('div', { class: 'cross-list' }), run: 0, busy: false, err: null };
    box.append(V.bar, V.chips, V.kinds, V.list, h('p', { class: 'note-sub cross-end' }, '本文も設定も、書き換えません。この端末の中だけで調べるので、どこにも送らず、料金もかかりません（「AI に見てもらう」を押したときだけ、送ります）。はじめて開いたときだけ、言葉の意味のデータ（約1MB）を読み込みます。機械が読むので、見落としやまちがいがあります。')); const me = V; draw();
    UI.afterPaint().then(() => { if (V !== me) return; const v = scroller(); if (v && keep.top) v.scrollTop = keep.top; if (!X.fresh(P(), keep.res, NS.App.settings.consistency)) run(); });
    return box;
  }
  /** 画面を離れる前に（位置を覚えて、調べている途中ならやめる） */
  function leave() { if (!V) return; const v = scroller(); keep.top = v ? v.scrollTop : 0; V = null; }
  /** 「食い違い」タブに出す数（調べたあとだけ） */
  const count = (p) => (keep.id === p.id && keep.res ? keep.res.counts.bad : 0);

  NS.CrossView = { pane, leave, count, result: () => keep.res };
})(window.Tsuzuri = window.Tsuzuri || {});
