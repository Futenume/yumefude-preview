if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 創作ノートの画面（「アイデア」の中のタブ）
 * 本文から自動で書き出したもの（オンのときだけ）と、自分で書いたカードを、種類ごとに並べる。データと読み取りは js/notes.js
 */
(function (NS) {
  'use strict';
  const UI = NS.UI; const N = NS.Notes;
  const { h, icon, btn, clear, toast } = UI;
  const P = () => NS.App.project; const touch = () => NS.App.touch();
  /** 設定資料と同じ種類（世界の決まりは、1文ずつなので別） */
  const TYPES = N.GROUPS.filter(([k]) => k !== 'world');
  /** 一覧（UI.menu）の項目をそろえる。false … 出さない項目、null … 区切り（はじめと終わりの区切りは出さない） */
  const items = (l) => { const m = l.filter((x) => x !== false); while (m.length && !m[0]) m.shift(); while (m.length && !m[m.length - 1]) m.pop(); return m; };
  const undoToast = (msg, fn) => toast(msg, null, { label: '元に戻す', onClick: fn });

  let V = null; // いま開いている画面 { box, bar, tools, list, off, err, seen }
  /** 画面を離れても覚えておくこと（本文を見に行って、戻ってきたときのため。作品ごと） */
  const blank = (id) => ({ id, type: '', q: '', open: new Set(), more: new Set(), top: 0 });
  let keep = blank('');
  const LIMIT = { character: 24, world: 12, other: 12 };

  // ───── 小さな部品 ─────
  /** 「第1〜3・5話」。とびとびで長いときは「第1話からの12話」 */
  function chText(l) {
    if (!l.length) return ''; const runs = [];
    l.forEach((i) => { const r = runs[runs.length - 1]; if (r && r[1] === i - 1) r[1] = i; else runs.push([i, i]); });
    if (runs.length > 3) return `第${l[0] + 1}話からの${l.length}話`;
    return '第' + runs.map(([a, b]) => (a === b ? a + 1 : b === a + 1 ? `${a + 1}・${b + 1}` : `${a + 1}〜${b + 1}`)).join('・') + '話';
  }
  const subOf = (g) => (g.narrator ? '語り手・' : '') + `${UI.fmtNum(g.n)}回出てくる` + (g.chs.length ? `（${chText(g.chs)}）` : '');
  const keyOf = (g) => g.type + '\t' + g.name;

  /** 本文の、その文の所へ。書き直して場所がずれていたら、近くから探す */
  function goText(q) {
    const c = P().chapters.find((x) => x.id === q.id); if (!c) { toast('その話は、もうありません'); return; }
    let s = q.s; const len = q.raw.length;
    if (c.body.slice(s, s + len) !== q.raw) {
      let best = -1; for (let k = c.body.indexOf(q.raw); k >= 0; k = c.body.indexOf(q.raw, k + 1)) if (best < 0 || Math.abs(k - q.s) < Math.abs(best - q.s)) best = k;
      if (best < 0) { toast('その文は、もう本文にありません。書き直したあとの本文を、もう一度読みます'); refresh(); return; }
      s = best;
    }
    NS.App.navigate('write', { id: c.id }); setTimeout(() => { if (NS.Views.write.focusRange) NS.Views.write.focusRange(s, s + len); }, 60);
  }
  /** 文の中の、その言葉に印を付ける */
  function marked(text, word) {
    let w = String(word || '').replace(/（.*$/, ''); if (w && !text.includes(w)) w = w.replace(/歳$/, ''); const k = w ? text.indexOf(w) : -1;
    return k < 0 ? text : [text.slice(0, k), h('mark', { class: 'note-mark' }, w), text.slice(k + w.length)];
  }
  const goBtn = (q) => btn('本文で見る', { icon: 'right', small: true, ghost: true, onClick: () => goText(q) });

  // ───── 直す（どれも「元に戻す」がある）─────
  /** 決めたことを変えて、書き出し直す。reread … 名前の見分けに関わるので、本文を読み直す */
  function decide(change, back, msg, reread) {
    const p = P(); change(N.data(p)); touch(); const again = () => { if (!V) return; draw(); if (reread) refresh(); };
    again(); undoToast(msg, () => { if (P() !== p) return; back(N.data(p)); touch(); again(); });
  }
  const drop = (l, v) => { const i = l.indexOf(v); if (i >= 0) l.splice(i, 1); };
  function hideFact(name, k, val, msg) { const w = N.factKey(name, k, val); decide((f) => { f.hide.push(w); }, (f) => drop(f.hide, w), msg || 'この項目を消しました'); }
  function notName(g) {
    const forms = g.forms.filter((w) => !N.isNarr(w)); const f = N.data(P()); const old = JSON.stringify([f.kinds, f.same]);
    decide((d) => { forms.forEach((w) => { if (!d.ignore.includes(w)) d.ignore.push(w); delete d.kinds[w]; delete d.same[w]; }); },
      (d) => { forms.forEach((w) => drop(d.ignore, w)); [d.kinds, d.same] = JSON.parse(old); }, `「${g.name}」を、名前ではない言葉にしました`, true);
  }
  function setKind(g, type) {
    const f = N.data(P()); const old = JSON.stringify([f.kinds, f.ignore]);
    decide((d) => { g.forms.forEach((w) => { d.kinds[w] = type; drop(d.ignore, w); }); }, (d) => { [d.kinds, d.ignore] = JSON.parse(old); }, `「${g.name}」を「${N.LABEL[type]}」にしました`, true);
  }
  function sameAs(g) {
    const V0 = N.result(P()); const l = V0.people.filter((x) => x !== g && !x.nameless); if (!l.length) { toast('ほかに、まとめる相手の人物がまだいません'); return; }
    const sel = h('select', { class: 'input' }, l.map((x) => h('option', { value: x.name }, x.name)));
    UI.modal({
      title: 'ほかの人と同じにする',
      body: h('div', { class: 'stack' }, h('p', { class: 'note-say' }, `「${g.name}」は、だれのことですか？ 選んだ人のカードに、まとめます。`), UI.field('同じ人', sel)),
      actions: [{ label: 'やめる' }, { label: 'まとめる', primary: true, onClick: () => { const to = sel.value; decide((d) => { d.same[g.name] = to; }, (d) => { delete d.same[g.name]; }, `「${g.name}」を「${to}」にまとめました`, true); } }],
    });
  }

  function menuOf(anchor, g, all) {
    const p = P(); const e = N.entryOf(p, g); const first = g.first; const text = first && p.chapters[first.no];
    UI.menu(anchor, items([
      !!all && { label: '書き足す', icon: 'pen', onClick: () => extend(g) },
      !!all && !g.nameless && { label: e ? '設定資料に足す' : '設定資料に入れる', icon: 'users', onClick: () => toLore(g) },
      !!e && { label: '設定資料で開く', icon: 'users', onClick: () => NS.App.navigate('lore', { id: e.id }) },
      !!first && !!text && !g.nameless && { label: `はじめて出てくる所を見る（第${first.no + 1}話）`, icon: 'right', onClick: () => { const w = g.forms.find((f) => text.body.startsWith(f, first.s)) || g.name; goText({ id: first.id, s: first.s, raw: text.body.substr(first.s, w.length) }); } },
      null,
      g.type === 'character' && { label: 'ほかの人と同じにする', icon: 'users', onClick: () => sameAs(g) },
      !g.nameless && { label: '種類を変える', icon: 'tag', onClick: () => UI.menu(anchor, TYPES.map(([k, l]) => ({ label: l, on: g.type === k, onClick: () => { if (g.type !== k) setKind(g, k); } }))) },
      !g.nameless && { label: 'これは名前ではない', icon: 'x', danger: true, onClick: () => notName(g) },
    ]));
  }

  // ───── 本文から書き出したもののカード ─────
  /** 項目の行。中身を押すと、書いてある文が下に出る */
  function rowsBox(g, redraw) {
    const p = P(); const key = keyOf(g); const out = [];
    N.rows(p, g).forEach((r) => {
      const vals = []; const boxes = [];
      r.vals.forEach((v) => {
        const id = [key, r.k, v.val].join('\t'); const open = keep.open.has(id); const maybe = v.sure < N.SURE;
        vals.push(h('button', {
          type: 'button', class: 'note-v' + (maybe ? ' is-maybe' : ''), 'aria-expanded': String(open), title: maybe ? 'まちがいかもしれないもの' : null,
          onclick: () => { if (open) keep.open.delete(id); else keep.open.add(id); redraw(id); }, dataset: { id },
        }, v.text + (maybe ? '？' : '')));
        if (!open) return;
        boxes.push(h('div', { class: 'note-at' },
          v.at.length ? v.at.map((q) => h('div', { class: 'note-q' }, h('span', { class: 'note-no' }, `第${q.no + 1}話`), h('span', { class: 'note-qt' }, marked(q.text, v.val)), goBtn(q)))
            : h('p', { class: 'note-say small' }, r.k === 'sex' ? '「彼女」「兄」などの言葉や、呼ばれ方から見分けました。' : '地の文（台詞のほかの文）で使っている言葉です。'),
          h('div', { class: 'row wrap' }, btn('これはちがう', { icon: 'x', small: true, ghost: true, onClick: () => hideFact(g.name, r.k, v.val, `「${r.label}：${v.text}」を消しました`) }))));
      });
      out.push(h('div', { class: 'note-row' }, h('span', { class: 'note-k', onclick: () => vals[0].click() }, r.label), h('div', { class: 'note-vs' }, vals, r.two ? h('span', { class: 'note-two' }, '話によって、ちがう書き方があります') : null)), ...boxes);
    });
    const calls = g.nameless ? [] : g.calls.filter((c) => !g.forms.includes(c)); // 名前そのままの呼び方は、書くまでもない
    if (calls.length) out.push(h('div', { class: 'note-row is-text' }, h('span', { class: 'note-k' }, '呼ばれ方'), h('div', { class: 'note-vs is-text' }, calls.slice(0, 6).join('、'))));
    return out.length ? h('div', { class: 'note-rows' }, out) : null;
  }
  /** 本文の1文。押すと「本文で見る」などが出る */
  function quoteRow(id, q, word, acts, redraw) {
    const open = keep.open.has(id);
    return h('div', { class: 'note-quote' + (open ? ' is-open' : '') },
      h('button', { type: 'button', class: 'note-qb', 'aria-expanded': String(open), dataset: { id }, onclick: () => { if (open) keep.open.delete(id); else keep.open.add(id); redraw(id); } },
        h('span', { class: 'note-no' }, `第${q.no + 1}話`), h('span', { class: 'note-qt' }, marked(q.text, word))),
      open ? h('div', { class: 'row wrap note-acts' }, goBtn(q), acts) : null);
  }
  const noBtn = (fn) => btn('これはちがう', { icon: 'x', small: true, ghost: true, onClick: fn });

  /** 中身だけを作り直す（ほかのカードと、画面の位置は動かさない）。押した所に、フォーカスを残す */
  function live(cls, key, fill) {
    const box = h('article', { class: 'note-card ' + cls, dataset: { key } });
    const redraw = (id) => { clear(box); UI.append(box, fill(redraw)); if (id) { const b = [...box.querySelectorAll('[data-id]')].find((x) => x.dataset.id === id); if (b) b.focus({ preventScroll: true }); } };
    redraw(); return box;
  }
  function foundCard(g) {
    return live('is-found', keyOf(g), (redraw) => {
      const p = P(); const e = N.entryOf(p, g); const more = btn('', { icon: 'more', ghost: true, small: true, title: `「${g.name}」の、そのほかの操作`, onClick: () => menuOf(more, g, !person) }); const person = g.type === 'character'; const qs = N.quotes(p, g);
      const others = g.forms.filter((f) => f !== g.name && !N.isNarr(f));
      return [
        h('div', { class: 'note-head' }, h('h3', { class: 'note-name' }, g.name, g.reading ? h('small', null, g.reading) : null), g.kind ? h('span', { class: 'note-kind' }, g.kind) : null, more),
        h('p', { class: 'note-sub' }, subOf(g), e ? h('button', { type: 'button', class: 'note-in', title: '設定資料で開く', onclick: () => NS.App.navigate('lore', { id: e.id }) }, '設定資料にあり') : null),
        others.length ? h('p', { class: 'note-sub' }, 'ほかの呼び方：' + others.join('、')) : null,
        g.nameless ? h('p', { class: 'note-say small' }, '語り手の名前が、まだ本文に出てきません。だれなのか分かっているときは、「…」の「ほかの人と同じにする」でまとめられます。') : null,
        rowsBox(g, redraw),
        qs.length ? h('div', { class: 'note-quotes' }, qs.map((q) => quoteRow([keyOf(g), 'quote', q.text].join('\t'), q, g.name, noBtn(() => hideFact(g.name, 'quote', q.text, 'この文を消しました')), redraw))) : null,
        person ? h('div', { class: 'row wrap note-foot' }, btn('書き足す', { icon: 'pen', small: true, onClick: () => extend(g) }), g.nameless ? null : btn(e ? '設定資料に足す' : '設定資料に入れる', { icon: 'users', small: true, ghost: true, onClick: () => toLore(g) })) : null,
      ];
    });
  }

  // ───── 自分で書いたカード ─────
  function ownCard(c) {
    const box = live('is-own', c.id, (redraw) => {
      const p = P(); const g = N.foundOf(p, c); const e = N.LETTER[c.group] ? N.entryOf(p, g || { type: c.group, forms: [c.title] }) : null; const news = N.news(p, c);
      const more = btn('', { icon: 'more', ghost: true, small: true, title: `「${c.title || '無題'}」の、そのほかの操作`, onClick: () => UI.menu(more, items([
        { label: '直す', icon: 'pen', onClick: () => editCard(c) },
        { label: c.pinned ? 'ピン留めを外す' : 'ピン留め', icon: 'pin', onClick: () => { c.pinned = !c.pinned; touch(); draw(); } },
        !!N.LETTER[c.group] && { label: e ? '設定資料に足す' : '設定資料に入れる', icon: 'users', onClick: () => cardToLore(c, e) },
        !!e && { label: '設定資料で開く', icon: 'users', onClick: () => NS.App.navigate('lore', { id: e.id }) },
        null,
        { label: '消す', icon: 'trash', danger: true, onClick: () => removeCard(c) },
      ])) });
      const open = keep.open.has('auto\t' + c.id);
      return [
        h('div', { class: 'note-head' }, c.pinned ? icon('pin', 14) : null, h('h3', { class: 'note-name' }, c.title || '（無題）', c.reading ? h('small', null, c.reading) : null), h('span', { class: 'note-mine' }, '自分で書いた'), more),
        g || e ? h('p', { class: 'note-sub' }, g ? subOf(g) : null, e ? h('button', { type: 'button', class: 'note-in', title: '設定資料で開く', onclick: () => NS.App.navigate('lore', { id: e.id }) }, '設定資料にあり') : null) : null,
        c.rows.length ? h('div', { class: 'note-rows' }, c.rows.filter((r) => r.k || r.v).map((r) => h('div', { class: 'note-row is-text' }, h('span', { class: 'note-k' }, r.k), h('div', { class: 'note-vs is-text' }, r.v)))) : null,
        c.body.trim() ? h('p', { class: 'note-body' }, c.body.trim()) : null,
        g ? h('details', { class: 'note-auto', open, ontoggle: (ev) => { if (ev.target.open) keep.open.add('auto\t' + c.id); else keep.open.delete('auto\t' + c.id); } },
          h('summary', null, '本文から見つかったこと', news.length ? h('span', { class: 'note-new' }, `まだ書いていないもの ${news.length}`) : null),
          rowsBox(g, redraw), news.length ? btn('まだ書いていないものを足す', { icon: 'plus', small: true, onClick: () => addNews(c, news) }) : null) : null,
        h('div', { class: 'row wrap note-foot' }, btn('直す', { icon: 'pen', small: true, onClick: () => editCard(c) })),
      ];
    });
    if (c.color) box.style.borderTopColor = c.color; return box;
  }
  function addNews(c, news) {
    const old = JSON.stringify(c.rows);
    news.forEach((x) => { const r = c.rows.find((y) => y.k === x.label); if (r) r.v = r.v ? r.v + '、' + x.val : x.val; else c.rows.push({ k: x.label, v: x.val }); });
    const p = P(); c.updatedAt = Date.now(); touch(); draw(); undoToast(`「${c.title}」に、${news.length}つ足しました`, () => { if (P() !== p) return; c.rows = JSON.parse(old); touch(); if (V) draw(); });
  }
  async function removeCard(c) {
    if (!(await UI.confirm(`自分で書いた「${c.title || '無題'}」を消します。`, { danger: true, okLabel: '消す' }))) return;
    const p = P(); const l = N.data(p).cards; const i = l.indexOf(c); if (i < 0) return; l.splice(i, 1); touch(); if (V) draw();
    undoToast('消しました', () => { if (P() !== p) return; l.splice(Math.min(i, l.length), 0, c); touch(); if (V) draw(); });
  }
  /** 本文から見つかった人や物を、自分のカードにして書き足す */
  function extend(g) {
    const p = P(); const now = Date.now(); const rows = N.rows(p, g).map((r) => ({ k: r.label, v: r.vals.filter((v) => v.sure >= N.SURE).map((v) => v.text).join('、') })).filter((r) => r.v);
    if (g.kind) rows.unshift({ k: '種類', v: g.kind });
    editCard({ id: UI.uid('n'), group: g.type, title: g.name, reading: g.reading, rows, body: N.quotes(p, g).map((q) => q.text).join('\n'), from: g.name, color: '', pinned: false, createdAt: now, updatedAt: now }, true);
  }
  const HINTS = {
    character: ['年齢', '髪', '瞳', '見た目', '立場', '性格', '話し方', '好きなもの', '苦手なもの', '目的', 'つながり'], place: ['どこにある', '気候', '人口', '名物', '歴史'], org: ['目的', '代表', '本拠地', '人数'],
    term: ['使い方', '持ち主', '代償', '由来'], creature: ['すみか', '食べもの', '大きさ', '弱点', '鳴き声'], world: ['だれが守る', '破るとどうなる'],
  };
  const NEW = '\n';
  /** カードを書く・直す。書いたものは、その場で保存する（閉じ忘れや、画面のロックで消えないように） */
  function editCard(c, isNew) {
    const p = P(); const cards = N.data(p).cards; const before = isNew ? '' : JSON.stringify(c);
    const save = () => { c.updatedAt = Date.now(); if (!cards.includes(c)) cards.unshift(c); touch(); };
    const input = (v, set, o) => h('input', Object.assign({ class: 'input', type: 'text', value: v, oninput: (e) => { set(e.target.value); save(); } }, o || {}));
    const own = Array.from(new Set(cards.map((x) => x.group).filter((g) => g && !N.LABEL[g]))); if (c.group && !N.LABEL[c.group] && !own.includes(c.group)) own.push(c.group);
    const sel = h('select', { class: 'input' }, N.GROUPS.map(([k, l]) => h('option', { value: k, selected: c.group === k }, l)), h('option', { value: '', selected: !c.group }, 'そのほか'), own.map((g) => h('option', { value: g, selected: c.group === g }, g)), h('option', { value: NEW }, '新しい種類を作る…'));
    const fresh = input('', (v) => { c.group = v.trim().slice(0, 40); }, { placeholder: '例：魔法の詠唱、料理、ことわざ', maxlength: 40 }); const freshBox = UI.field('新しい種類の名前', fresh); freshBox.hidden = true;
    sel.addEventListener('change', () => { freshBox.hidden = sel.value !== NEW; if (sel.value === NEW) { c.group = fresh.value.trim(); fresh.focus(); } else { c.group = sel.value; save(); } hints(); });
    const rowBox = h('div', { class: 'stack-sm' }); const hintBox = h('div', { class: 'custom-sugg' });
    const rows = () => {
      clear(rowBox); c.rows.forEach((r, i) => rowBox.appendChild(h('div', { class: 'kv-row' },
        input(r.k, (v) => { r.k = v; }, { placeholder: '項目名', 'aria-label': `項目${i + 1}の名前` }), input(r.v, (v) => { r.v = v; }, { placeholder: '内容', 'aria-label': `${r.k || '項目' + (i + 1)}の内容` }),
        btn('', { icon: 'trash', small: true, ghost: true, title: `「${r.k || '項目' + (i + 1)}」を消す`, onClick: () => { c.rows.splice(i, 1); save(); rows(); hints(); if (r.v) undoToast('項目を消しました', () => { c.rows.splice(Math.min(i, c.rows.length), 0, r); save(); rows(); hints(); }); } }))));
    };
    const add = (k) => { c.rows.push({ k: k || '', v: '' }); rows(); const l = rowBox.querySelectorAll('.kv-row'); l[l.length - 1].querySelectorAll('input')[k ? 1 : 0].focus(); hints(); };
    const hints = () => {
      clear(hintBox); const have = new Set(c.rows.map((r) => r.k)); const l = []; cards.forEach((x) => { if (x !== c && x.group === c.group) x.rows.forEach((r) => { if (r.k && !l.includes(r.k)) l.push(r.k); }); });
      l.concat(HINTS[c.group] || []).filter((k, i, a) => !have.has(k) && a.indexOf(k) === i).slice(0, 8).forEach((k) => hintBox.appendChild(h('button', { type: 'button', class: 'chip', onclick: () => add(k) }, k)));
    };
    const body = h('textarea', { class: 'input note-text', rows: 6, value: c.body, placeholder: '何でも、自由に書けます', oninput: (e) => { c.body = e.target.value; save(); } });
    const sw = h('div', { class: 'swatches' }, [''].concat(UI.SWATCHES).map((x) => h('button', { type: 'button', class: 'swatch' + (c.color === x ? ' active' : ''), style: { background: x || 'transparent' }, 'aria-label': x ? '色 ' + x : '色なし', 'aria-pressed': String(c.color === x), onclick: (e) => { c.color = x; save(); sw.querySelectorAll('.swatch').forEach((s) => { s.classList.remove('active'); s.setAttribute('aria-pressed', 'false'); }); e.currentTarget.classList.add('active'); e.currentTarget.setAttribute('aria-pressed', 'true'); } })));
    const title = input(c.title, (v) => { c.title = v; }, { placeholder: '例：黒鉄の剣、竜の言い伝え' });
    rows(); hints(); const empty = () => !c.title.trim() && !c.body.trim() && !c.rows.some((r) => r.k.trim() || r.v.trim());
    UI.modal({
      title: isNew ? (c.from ? `「${c.title}」に書き足す` : '自分で書く') : 'カードを直す', wide: true, light: true,
      body: h('div', { class: 'stack' },
        h('p', { class: 'note-say small' }, c.from && isNew ? '本文から見つかったことを、はじめに入れてあります。好きなように書きかえられます（本文は変わりません）。' : '書いたものは、その場で保存されます。'),
        h('div', { class: 'grid-2' }, UI.field('見出し', title), UI.field('種類', sel)), freshBox,
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, '項目'), rowBox, h('div', { class: 'row wrap' }, btn('項目を足す', { icon: 'plus', small: true, ghost: true, onClick: () => add('') }), hintBox)),
        UI.field('自由に書く所', body), h('details', { class: 'note-extra', open: !!(c.reading || c.color) }, h('summary', null, '読みと色'), UI.field('読み', input(c.reading, (v) => { c.reading = v; }, { placeholder: 'なくても可' })), UI.field('色', sw))),
      actions: [{ label: 'できた', primary: true, onClick: () => { if (empty()) return; if (isNew && !cards.includes(c)) save(); } }],
      onClose: () => {
        c.rows = c.rows.filter((r) => r.k.trim() || r.v.trim()); if (empty()) drop(cards, c); if (cards.includes(c) && JSON.stringify(c) !== before) touch();
        if (V) { draw(); const el = [...V.list.querySelectorAll('.note-card')].find((x) => x.dataset.key === c.id); if (el) { if (isNew) el.scrollIntoView({ block: 'nearest' }); const b = el.querySelector('.note-foot .btn'); if (b) b.focus({ preventScroll: true }); } }
      },
    });
  }
  const writeNew = () => { const now = Date.now(); editCard({ id: UI.uid('n'), group: keep.type === '*' || keep.type === N.NONE ? '' : keep.type, title: '', reading: '', rows: [], body: '', from: '', color: '', pinned: false, createdAt: now, updatedAt: now }, true); };

  // ───── 設定資料へ ─────
  /** 書き出した項目 → 設定資料の欄。pre … 頭に付ける言葉 */
  const FIELD = {
    sex: ['gender'], age: ['age'], birth: ['birthday'], height: ['height'], race: ['race'], role: ['role'], hair: ['hair'], eyes: ['eyes'], build: ['looks'], looks: ['looks'], trait: ['personality'],
    like: ['personality', '好き：'], hate: ['personality', '嫌い：'], good: ['personality', '得意：'], weak: ['personality', '苦手：'], me: ['firstPerson'], speech: ['speech'], from: ['background', '出身：'],
  };
  const LONG = ['looks', 'personality', 'background', 'desc'];
  const fieldName = (type, key) => { const f = (NS.Lore.SCHEMA[type] || []).find((x) => x.key === key); return f ? f.label : key; };
  /** 「十九歳」→「19」（設定資料の年齢は、本文と照らし合わせるので数にする） */
  function ageNum(v) { const r = NS.Consistency.parseAgeSetting(v); return r ? (r.min === r.max ? String(r.min) : `${r.min}〜${r.max}`) : v; }

  /** 読み取ったものを、設定資料へ入れる形にする：[{ key, label, text, on, why }] */
  function picksOf(g, e) {
    const p = P(); const out = []; const put = (key, text, on, line) => { if (text) out.push({ key, label: fieldName(g.type, key), text, on, line }); };
    N.rows(p, g).forEach((r) => {
      if (r.k === 'rel') { r.vals.forEach((v) => out.push({ key: 'rel', label: 'つながり', text: v.text, on: v.sure >= N.SURE, rel: v.rel })); return; }
      const [key, pre] = FIELD[r.k] || []; if (!key) return;
      const vs = r.vals.filter((v) => !(r.k === 'age' && v.note)); const sure = vs.filter((v) => v.sure >= N.SURE); const l = sure.length ? sure : vs;
      const text = r.k === 'age' ? ageNum(l[0] ? l[0].val : '') : l.map((v) => v.text).join(r.k === 'me' ? '／' : '、');
      put(key, (pre || '') + text, sure.length > 0, LONG.includes(key)); r.vals.filter((v) => r.k === 'age' && v.note).forEach((v) => put(v.note === '昔' ? 'background' : 'looks', `${v.note === '昔' ? '昔は' : '見た目は'}${v.val}`, v.sure >= N.SURE, true));
    });
    if (g.type !== 'character') { if (g.kind) put('kind', g.kind, true); N.quotes(p, g).forEach((q) => put('desc', q.text, new RegExp('^.{0,3}' + g.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '.{0,3}(?:は|とは)').test(q.text), true)); }
    return out;
  }
  /** この欄に、入れられるか（空いている・長い文の欄なら、書き足せる） */
  function room(e, x) { const v = e ? String((e.fields || {})[x.key] || '').trim() : ''; return !v ? 'new' : v.includes(x.text) ? 'same' : x.line ? 'add' : 'full'; }

  function toLore(g) {
    const p = P(); const e = N.entryOf(p, g); const L = picksOf(g, e); const people = g.type === 'character';
    loreDialog({ type: g.type, name: g.name, reading: g.reading, aliases: people ? g.forms.filter((f) => f !== g.name && !N.isNarr(f)) : [], list: L, e });
  }
  /** 自分で書いたカード → 設定資料。項目名が設定資料の欄と同じならその欄へ、ちがえば「自由項目」へ */
  function cardToLore(c, e) {
    const S = NS.Lore.SCHEMA[c.group] || []; const LAB = {}; if (NS.GatherFacts) Object.keys(NS.GatherFacts.LABEL).forEach((k) => { LAB[NS.GatherFacts.LABEL[k]] = FIELD[k]; }); LAB.性別 = FIELD.sex;
    const list = c.rows.filter((r) => r.v.trim()).map((r) => {
      const s = S.find((x) => x.key && x.label === r.k && x.type !== 'entry' && x.type !== 'select'); const m = s ? [s.key] : c.group === 'character' ? LAB[r.k] : r.k === '種類' ? ['kind'] : null;
      return m ? { key: m[0], label: fieldName(c.group, m[0]), text: (m[1] || '') + (m[0] === 'age' ? ageNum(r.v) : r.v), on: true, line: LONG.includes(m[0]) } : { key: 'custom', label: r.k || '自由項目', text: r.v, on: true, k: r.k };
    });
    if (c.body.trim()) list.push({ key: 'notes', label: 'メモ', text: c.body.trim(), on: true, line: true });
    loreDialog({ type: c.group, name: c.title.trim(), reading: c.reading, aliases: [], list, e });
  }

  function loreDialog(o) {
    const p = P(); const e = o.e; const typeName = N.LABEL[o.type];
    const name = h('input', { class: 'input', type: 'text', value: e ? e.name : o.name, disabled: !!e }); const checks = [];
    const seen = {}; // 同じ欄に2つ入れるとき（1つだけの欄）は、はじめの1つだけ
    const list = o.list.map((x) => {
      let st = x.key === 'rel' || x.key === 'custom' ? 'new' : x.key === 'notes' ? (e && e.notes.includes(x.text) ? 'same' : 'add') : room(e, x);
      if (x.key === 'rel' && e && String(e.notes).includes(x.text)) st = 'same'; if (st === 'new' && !x.line && x.key !== 'rel' && x.key !== 'custom') { if (seen[x.key]) st = 'full'; seen[x.key] = true; }
      const ok = st === 'new' || st === 'add'; const c = h('input', { type: 'checkbox', checked: ok && x.on, disabled: !ok }); if (ok) checks.push([c, x]);
      return h('label', { class: 'note-pick' + (ok ? '' : ' is-off') }, c, h('span', { class: 'note-k' }, x.label), h('span', { class: 'note-pt' }, x.text, st === 'same' ? h('small', null, 'もう書いてあります') : st === 'full' ? h('small', null, e ? `設定資料は「${(e.fields || {})[x.key] || ''}」です（変えません）` : 'この欄には、1つだけ入ります') : null));
    });
    UI.modal({
      title: e ? '設定資料に足す' : '設定資料に入れる',
      body: h('div', { class: 'stack' },
        h('p', { class: 'note-say small' }, e ? `設定資料の「${typeName}」に「${e.name}」があります。空いている欄だけに入れ、もう書いてあることは変えません。` : `設定資料の「${typeName}」に、新しい項目を作ります。入れるものを選んでください。`),
        e ? null : UI.field('名前', name), list.length ? h('div', { class: 'note-picks' }, list) : h('p', { class: 'note-say small' }, '名前だけを入れます。')),
      actions: [{ label: 'やめる' }, {
        label: e ? '足す' : '入れる', primary: true, onClick: () => {
          const nm = name.value.trim(); if (!nm) { toast('名前を入れてください', 'error'); return false; }
          if (!e && p.entries.some((x) => x.name === nm)) { toast(`「${nm}」は、もう設定資料にあります`, 'error'); return false; }
          const picks = checks.filter(([c]) => c.checked).map(([, x]) => x); if (e && !picks.length) { toast('入れるものを選んでください'); return false; }
          const to = e || NS.Lore.newEntry(o.type, nm); const old = e ? JSON.stringify(e) : '';
          if (!e) { to.reading = o.reading || ''; to.aliases = o.aliases.concat(o.name !== nm ? [o.name] : []).filter((w, i, l) => w && w !== nm && l.indexOf(w) === i); p.entries.push(to); }
          put(p, to, picks); to.updatedAt = Date.now(); touch(); if (V) { draw(); refresh(); }
          toast(e ? `「${to.name}」に、${picks.length}つ足しました` : `設定資料の「${typeName}」に「${nm}」を入れました`, 'success', e ? { label: '元に戻す', onClick: () => { if (P() !== p) return; const was = JSON.parse(old); Object.keys(to).forEach((k) => { delete to[k]; }); Object.assign(to, was); touch(); if (V) { draw(); refresh(); } } } : { label: '開く', onClick: () => NS.App.navigate('lore', { id: to.id }) });
        },
      }],
    });
  }
  function put(p, e, picks) {
    const note = (t) => { e.notes = e.notes ? e.notes + '\n' + t : t; };
    picks.forEach((x) => {
      if (x.key === 'custom') { e.custom.push({ k: x.k || '', v: x.text }); return; }
      if (x.key === 'notes') { note(x.text); return; }
      if (x.key === 'rel') { // 相手も設定資料にいれば、相関図の線になるように「関係」へ。いなければメモへ
        const r = x.rel; const t = r && r.name ? p.entries.find((y) => y !== e && y.type === 'character' && [y.name].concat(y.aliases || []).includes(r.name)) : null;
        if (t && !e.relations.some((y) => y.targetId === t.id) && !(t.relations || []).some((y) => y.targetId === e.id)) e.relations.push({ targetId: t.id, kind: NS.RelMap.guessKind(r.k) || 'friend', calls: '', note: r.text.startsWith(r.name + 'の') ? `${e.name}が${r.k}` : `${t.name}が${r.k}` });
        else if (!t) note('つながり：' + x.text); return;
      }
      const v = String(e.fields[x.key] || '').trim(); e.fields[x.key] = v && x.line ? v + '\n' + x.text : v || x.text;
    });
  }

  // ───── まだ分からない言葉・直したこと ─────
  function unsureDialog() {
    const p = P(); const all = N.unsure(p); const list = all.slice(0, 40); const f = N.data(p); const picks = [];
    const row = (c) => {
      const sel = h('select', { class: 'input', 'aria-label': `「${c.name}」の種類`, onchange: (e) => { const i = picks.findIndex((x) => x[0] === c.name); if (i >= 0) picks.splice(i, 1); if (e.target.value) picks.push([c.name, e.target.value]); } },
        h('option', { value: '' }, '決めない'), TYPES.map(([k, l]) => h('option', { value: k }, l + (c.guess === k ? '（たぶん）' : ''))), h('option', { value: '-' }, '名前ではない'));
      const q = c.at[0]; return h('div', { class: 'note-un' }, h('div', null, h('strong', null, c.name), h('span', { class: 'note-sub' }, `${c.n}回`)), sel, q ? h('p', { class: 'note-qt small' }, h('span', { class: 'note-no' }, `第${q.no + 1}話　`), marked(q.text, c.name)) : null);
    };
    UI.modal({
      title: 'まだ分からない言葉', wide: true, light: true,
      body: h('div', { class: 'stack' }, h('p', { class: 'note-say small' }, '名前かもしれない言葉です。種類を選ぶと、カードになります。分からないものは、そのままでかまいません。'), h('div', { class: 'note-uns' }, list.map(row)), all.length > list.length ? h('p', { class: 'note-say small' }, `ほかに${all.length - list.length}つあります。決めたあとに、もう一度開くと出ます。`) : null),
      actions: [{ label: 'やめる' }, { label: '決める', primary: true, onClick: () => {
        if (!picks.length) return; const old = JSON.stringify([f.kinds, f.ignore]);
        decide((d) => picks.forEach(([w, k]) => { if (k === '-') d.ignore.push(w); else d.kinds[w] = k; }), (d) => { [d.kinds, d.ignore] = JSON.parse(old); }, `${picks.length}つの言葉を決めました`, true);
      } }],
    });
  }
  function fixesOf(p) {
    const f = N.of(p); const out = [];
    f.ignore.forEach((w) => out.push([`「${w}」は、名前ではない`, (d) => drop(d.ignore, w), true]));
    Object.keys(f.kinds).forEach((w) => out.push([`「${w}」は「${N.LABEL[f.kinds[w]]}」`, (d) => { delete d.kinds[w]; }, true]));
    Object.keys(f.same).forEach((w) => out.push([`「${w}」は「${f.same[w]}」と同じ人`, (d) => { delete d.same[w]; }, true]));
    f.hide.forEach((x) => { const [n, k, v] = x.split('\t'); const l = k === 'sex' ? '性別' : k === 'rel' ? 'つながり' : k === 'quote' || k === 'world' ? '' : (NS.GatherFacts && NS.GatherFacts.LABEL[k]) || ''; out.push([`${n ? `「${n}」の` : ''}「${l ? l + '：' : ''}${v}」は、ちがう`, (d) => drop(d.hide, x), false]); });
    return out;
  }
  function fixesDialog() {
    const box = h('div', { class: 'note-uns' });
    const fill = () => { clear(box); const l = fixesOf(P()); if (!l.length) box.appendChild(h('p', { class: 'note-say small' }, 'まだ、何も直していません。')); l.forEach(([t, undo, again]) => box.appendChild(h('div', { class: 'note-un' }, h('span', null, t), btn('取り消す', { small: true, ghost: true, onClick: () => { undo(N.data(P())); touch(); fill(); if (V) { draw(); if (again) refresh(); } } })))); };
    fill(); UI.modal({ title: '直したこと', body: h('div', { class: 'stack' }, h('p', { class: 'note-say small' }, '「これはちがう」「名前ではない」などと決めたことです。取り消すと、もう一度出てきます。'), box), actions: [{ label: '閉じる', primary: true }] });
  }

  // ───── 画面 ─────
  /** オンにしたときは、どのカードも閉じた形から始める */
  function setOn(on) {
    const p = P(); N.data(p).on = on; touch(); if (!on) { N.stop(); V.err = null; } else { keep.open.clear(); keep.more.clear(); } draw(); if (on) refresh(); else toast('オフにしました。自分で書いたものは、残っています');
    const b = V.bar.querySelector('.note-switch, .btn-primary'); if (b) b.focus({ preventScroll: true });
  }
  function drawBar() {
    const p = P(); const on = N.isOn(p); clear(V.bar); V.bar.classList.toggle('is-on', on); V.say = null; V.meter = null;
    if (!on) {
      UI.append(V.bar, [h('h2', { class: 'note-lead' }, '本文から自動で書き出す'),
        h('p', { class: 'note-say' }, '小説の本文を読んで、人物・場所・組織・世界の決まりなどを、ここに自動で書き出します。設定資料を作っていない作品でも使えます。'),
        h('ul', { class: 'note-list-plain' }, ['オンにするまで、本文は読みません。オフに戻しても、自分で書いたものは消えません。', 'この端末の中だけで読みます。AIは使わないので、料金はかかりません。本文をどこかへ送ることもありません。', '機械が読むので、見落としやまちがいがあります。まちがいは、あとから直せます。', 'オンの間は、見つけた名前を、添削の「同じ語の近い繰り返し」で指摘しません。'].map((t) => h('li', null, t))),
        h('div', { class: 'row wrap' }, btn('オンにする', { primary: true, icon: 'check', onClick: () => setOn(true) }))]);
      return;
    }
    V.say = h('p', { class: 'note-state', role: 'status' }); V.meter = h('div', { class: 'meter big note-meter', role: 'progressbar', 'aria-label': '本文を読んでいます', 'aria-valuemin': 0, 'aria-valuemax': 100, hidden: true }, h('span'));
    const more = btn('', { icon: 'more', ghost: true, small: true, title: '創作ノートの、そのほかの操作', onClick: () => UI.menu(more, [
      { label: 'テキストで保存', icon: 'download', onClick: saveText }, { label: `直したこと（${fixesOf(P()).length}）`, icon: 'history', onClick: fixesDialog }]) });
    UI.append(V.bar, [h('div', { class: 'note-top' }, h('button', { type: 'button', role: 'switch', class: 'note-switch', 'aria-checked': 'true', onclick: () => setOn(false) }, h('i', { 'aria-hidden': 'true' }), h('span', null, '本文から自動で書き出す'), h('b', { 'aria-hidden': 'true' }, 'オン')), more), V.meter, V.say]);
    progress();
  }
  /** 読んでいる間の、進みぐあい（本文が短いときは、ちらつかないように、棒は出さない） */
  function progress() {
    if (!V || !V.say) return; const p = P(); const at = N.progress(p); const R = N.result(p); const has = R && R.chars > 0;
    if (V.err) { clear(V.say); V.meter.hidden = true; UI.append(V.say, ['本文を読む部品を、読み込めませんでした。インターネットにつながる所で、もう一度お試しください。 ', btn('もう一度', { small: true, onClick: () => { V.err = null; refresh(); } })]); return; }
    V.meter.hidden = !(at > 0 && Date.now() - V.t0 > 400); if (at > 0) { V.meter.firstChild.style.width = Math.round(at * 100) + '%'; V.meter.setAttribute('aria-valuenow', String(Math.round(at * 100))); }
    const text = at != null ? (R ? '本文が変わったので、読み直しています…' : '本文を読んでいます…') : !R ? '' : has ? `${R.chapters}話・${UI.fmtNum(R.chars)}字を読みました。言葉を押すと、書いてある文が出ます。「？」は、まちがいかもしれないものです。` : 'まだ本文がありません。「執筆」で本文を書くと、ここに書き出します。';
    if (V.say.textContent !== text) V.say.textContent = text;
  }
  function saveText() {
    const p = P(); const t = N.toText(p); UI.download(UI.safeFilename(p.title + '_創作ノート') + '.txt', new Blob(['\ufeff' + t.replace(/\r?\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' })); toast('テキストで保存しました');
  }

  const own = (c, q) => [c.title, c.reading, c.body, c.group].concat(c.rows.map((r) => r.k + r.v)).join('\n').includes(q);
  const found = (g, q) => g.forms.concat(g.reading, g.kind, g.calls, g.facts.map((x) => x.val), g.rels.map((r) => r.text), g.quotes.map((x) => x.text)).join('\n').includes(q);

  function drawTools(S) {
    const p = P(); const T = V.tools; clear(T.row); const at = T.chips.scrollLeft; clear(T.chips); const total = S.reduce((a, s) => a + s.count, 0); const mine = N.of(p).cards.length; const un = N.unsure(p).length;
    const chip = (k, l, n) => h('button', { type: 'button', class: 'chip' + (keep.type === k ? ' active' : ''), 'aria-pressed': String(keep.type === k), dataset: { type: k }, onclick: () => { keep.type = keep.type === k ? '' : k; draw(); } }, `${l} ${n}`);
    const kinds = S.filter((s) => s.count); if (keep.type && keep.type !== '*' && !kinds.some((s) => s.type === keep.type)) keep.type = ''; if (keep.type === '*' && !mine) keep.type = '';
    UI.append(T.row, [btn('自分で書く', { icon: 'plus', primary: N.isOn(p), onClick: writeNew }), un ? btn(`まだ分からない言葉 ${un}`, { icon: 'ask', ghost: true, onClick: unsureDialog }) : null]);
    if (kinds.length > 1 || (mine && total > mine)) UI.append(T.chips, [chip('', 'すべて', total), kinds.map((s) => chip(s.type, s.label, s.count)), mine && total > mine ? chip('*', '自分で書いたもの', mine) : null]);
    T.chips.hidden = !T.chips.firstChild; T.chips.scrollLeft = at; T.find.hidden = total <= 6 && !keep.q; if (T.find.value !== keep.q) T.find.value = keep.q;
  }
  function drawList(S) {
    const p = P(); const q = keep.q.trim(); clear(V.list); let any = false;
    S.forEach((s) => {
      if (keep.type && keep.type !== '*' && s.type !== keep.type) return; const only = keep.type === '*'; const own1 = s.own.filter((c) => !q || own(c, q));
      const f = only ? [] : s.found.filter((g) => !q || found(g, q)); const names = only ? [] : s.names.filter((g) => !q || found(g, q)); const world = only ? [] : s.world.filter((w) => !q || w.text.includes(q));
      const n = own1.length + f.length + names.length + world.length; if (!n) return; any = true;
      const max = LIMIT[s.type] || LIMIT.other; const all = keep.more.has(s.type) || !!q; const show = all ? f : f.slice(0, max); const showW = all ? world : world.slice(0, max); const rest = f.length - show.length + (world.length - showW.length);
      const cards = own1.length + show.length + (showW.length ? 3 : 0) + (names.length ? 3 : 0);
      V.list.appendChild(h('section', { class: 'note-sec' + (cards < 3 ? ' n' + cards : ''), dataset: { type: s.type } }, h('h2', { class: 'note-h' }, s.label, h('span', null, String(n))),
        own1.length + show.length ? h('div', { class: 'note-cards' }, own1.map(ownCard), show.map(foundCard)) : null,
        showW.length ? worldBox(showW) : null,
        rest > 0 ? btn(`もっと見る（あと${rest}）`, { ghost: true, onClick: () => { keep.more.add(s.type); draw(); } }) : null,
        names.length ? h('div', { class: 'note-names' }, h('p', { class: 'note-sub' }, 'ほかに名前が出てくる人物'), h('div', { class: 'chips' }, names.map((g) => { const b = h('button', { type: 'button', class: 'chip', title: subOf(g), onclick: () => menuOf(b, g, true) }, g.name); return b; }))) : null));
    });
    if (!any) V.list.appendChild(h('div', { class: 'empty' }, q || keep.type ? '当てはまるものはありません' : N.isOn(p) ? (N.progress(p) != null || !N.result(p) ? '本文を読んでいます…' : '書き出せるものが、まだ見つかりません。自分で書くこともできます。') : '設定資料の欄に合わないことも、「自分で書く」から自由に書けます。例：魔法の詠唱、出てくる料理、その世界のことわざ'));
  }
  /** 世界の決まりの文を、設定資料の「世界観ルール」の設定メモに入れる（どの欄かは、本人が選ぶ） */
  function toBible(anchor, q) {
    const p = P(); const b = p.rules.bible;
    UI.menu(anchor, NS.Lore.BIBLE.map(([k, l]) => ({ label: l, on: String(b[k] || '').includes(q.text), onClick: () => {
      const old = b[k]; if (String(old || '').includes(q.text)) { toast('もう入っています'); return; }
      b[k] = old && old.trim() ? old.replace(/\s+$/, '') + '\n' + q.text : q.text; touch(); undoToast(`世界観ルールの「${l}」に入れました`, () => { if (P() !== p) return; b[k] = old; touch(); });
    } })));
  }
  /** 世界の決まり：1文ずつ */
  function worldBox(l) {
    const box = h('div', { class: 'note-card note-world' }); const bibleBtn = (q) => { const b = btn('設定資料に入れる', { icon: 'users', small: true, ghost: true, onClick: () => toBible(b, q) }); return b; };
    const redraw = (id) => {
      clear(box); l.forEach((q) => { const k = 'world\t' + q.text; box.appendChild(quoteRow(k, q, '', [btn('書き足す', { icon: 'pen', small: true, ghost: true, onClick: () => { const now = Date.now(); editCard({ id: UI.uid('n'), group: 'world', title: '', reading: '', rows: [], body: q.text, from: '', color: '', pinned: false, createdAt: now, updatedAt: now }, true); } }), bibleBtn(q), noBtn(() => hideFact('', 'world', q.text, 'この文を消しました'))], redraw)); });
      if (id) { const b = [...box.querySelectorAll('[data-id]')].find((x) => x.dataset.id === id); if (b) b.focus({ preventScroll: true }); }
    };
    redraw(); return box;
  }

  /** 全部を書き直す。画面の位置は、そのまま */
  function draw() {
    if (!V) return; const view = V.box.closest('.view'); const top = view ? view.scrollTop : 0; const S = N.sections(P()); const back = focusKey();
    drawBar(); drawTools(S); drawList(S); V.seen = N.result(P()); if (view) view.scrollTop = top; if (back) back();
  }
  /** いまフォーカスのある所を覚えて、書き直したあとに、同じ所へ戻す（キーボードや読み上げで使うとき、始めに戻らないように） */
  function focusKey() {
    const a = document.activeElement; if (!a || a === V.tools.find || !V.box.contains(a) || a.closest('.idea-mode')) return null;
    const card = a.closest('.note-card'); const key = card && card.dataset.key; const id = a.dataset.id; const type = a.dataset.type; const label = a.getAttribute('aria-label') || a.textContent;
    return () => {
      const root = key ? [...V.list.querySelectorAll('.note-card')].find((x) => x.dataset.key === key) : V.box; if (!root) return;
      const all = [...root.querySelectorAll('button, summary, a')]; const b = (id && all.find((x) => x.dataset.id === id)) || (type != null && all.find((x) => x.dataset.type === type)) || all.find((x) => (x.getAttribute('aria-label') || x.textContent) === label) || (key ? all[0] : null); if (b) b.focus({ preventScroll: true });
    };
  }
  /** 本文を読む（読んであれば、すぐ終わる） */
  function refresh() {
    if (!V || !N.isOn(P())) return; const me = V; const p = P(); V.t0 = Date.now();
    N.read(p).then((r) => { if (V !== me || P() !== p || !r) return; if (r !== V.seen) draw(); else progress(); }).catch((e) => { console.error(e); if (V !== me) return; V.err = e; progress(); });
  }

  function mount(box) {
    const p = P(); if (keep.id !== p.id) keep = blank(p.id);
    const tools = h('div', { class: 'note-tools' }); V = { box, bar: h('section', { class: 'note-bar card' }), tools, list: h('div', { class: 'note-list' }), err: null, seen: null, t0: 0 };
    // 探す欄は、書き直さない（読み直しが終わったときに、打っている途中の字が消えないように）
    tools.row = h('div', { class: 'row wrap' }); tools.find = h('input', { class: 'input note-search', type: 'search', placeholder: '創作ノートの中を探す', 'aria-label': '創作ノートの中を探す', value: keep.q, oninput: (e) => { keep.q = e.target.value; drawList(N.sections(P())); } }); tools.chips = h('div', { class: 'chips' });
    tools.append(tools.row, tools.find, tools.chips); box.append(V.bar, V.tools, V.list); draw(); V.off = N.watch(progress);
    const me = V; const view = box.closest('.view'); if (view && keep.top) view.scrollTop = keep.top;
    // 画面が出てから読みはじめる
    if (N.isOn(p)) UI.afterPaint().then(() => { if (V === me) refresh(); });
  }
  function unmount() {
    if (!V) return; const view = V.box.closest('.view'); keep.top = view ? view.scrollTop : 0; if (V.off) V.off(); V = null; N.stop();
  }

  /** 創作ノートを開いて、その言葉で探す（執筆の「資料」から） */
  function show(word) { keep = blank(P().id); keep.q = String(word || ''); NS.App.navigate('ideas', { tab: 'notes' }); }

  NS.NotesView = { mount, unmount, show };
})(window.Tsuzuri = window.Tsuzuri || {});
