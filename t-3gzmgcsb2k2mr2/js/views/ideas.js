if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — アイデア帳 と プロットボード（「アイデア」の、もう1つのタブ「創作ノート」は js/views/notes.js）
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, icon, btn, clear, toast } = UI;
  const KINDS = ['アイデア', '台詞', 'シーン', '設定', '技名', '伏線', 'タイトル案', '読み方', '資料'];
  /** 名前（表記）と読みを、別の欄に書く種類 */
  const NAMED = ['技名', '読み方'];

  function P() { return NS.App.project; }
  function touch() { NS.App.touch(); }

  // ───── 伏線 ─────
  function chapterLabel(p, id) {
    if (!id) return '';
    const i = p.chapters.findIndex((c) => c.id === id);
    return i < 0 ? '（削除された話）' : `第${i + 1}話`;
  }
  function chapterSelect(p, value, label, allowEmpty) {
    return h('select', { class: 'input', 'aria-label': label },
      allowEmpty !== false ? h('option', { value: '' }, '（未定）') : null,
      p.chapters.map((c, i) => h('option', { value: c.id, selected: c.id === value }, `${i + 1}. ${c.title || '無題'}`)));
  }
  /** 伏線の状態の表示（張った話 → 回収する話） */
  function foreshadowLine(p, it) {
    const planted = chapterLabel(p, it.plantedIn);
    const payoff = chapterLabel(p, it.payoffIn);
    return h('div', { class: 'fs-line' },
      h('span', { class: 'fs-badge' + (it.resolved ? ' done' : '') }, it.resolved ? '回収済み' : '未回収'),
      h('span', { class: 'small muted' }, `${planted ? '張った：' + planted : '張った話：未設定'}${payoff ? '　→　' + (it.resolved ? '回収：' : '回収予定：') + payoff : ''}`));
  }
  // ───── 名前と読みのあるメモ（技名・読み方）─────
  /** 見出しにする言葉（技名・読み方は、その名前。ほかは、1行目） */
  const headOf = (it) => it.word || (it.body || '').split('\n')[0];
  /** 見出しのほかの中身 */
  const restOf = (it) => (it.word ? it.body || '' : (it.body || '').split('\n').slice(1).join('\n'));
  const bare = (s) => String(s || '').trim().replace(/^[|｜]/, '');
  /** 技の名前の欄が空のときは、メモの1行目を名前にする（大きな欄に名前を書いた人が、書き直さなくてすむように） */
  function skillName(word, body) {
    const text = body.trim(); const name = bare(word);
    if (name) return { name, text };
    const [first, ...rest] = text.split('\n');
    return bare(first).length <= 40 ? { name: bare(first), text: rest.join('\n').trim() } : { name: '', text };
  }
  /** 本文に書く形。読みがあればルビつき（|紅蓮斬《クリムゾンスラッシュ》） */
  const rubyOf = (it) => (it.reading ? `|${it.word}《${it.reading}》` : it.word);
  /** 人物の名前の候補（技を使う人） */
  function peopleList(p) {
    const id = UI.uid('dl');
    return [id, h('datalist', { id }, p.entries.filter((e) => e.type === 'character' && e.name).map((e) => h('option', { value: e.name })))];
  }
  const unresolvedCount = (p) => p.ideas.filter((i) => i.kind === '伏線' && !i.resolved).length;

  // ───────────── アイデア帳 ─────────────
  const Ideas = {};
  let IS = null;

  const TAB = 'tsuzuri.ideaTab';
  const TABS = [['memo', 'アイデア帳'], ['notes', '創作ノート']];
  /** params.tab … 'memo'・'notes'。なければ、前に開いていたほう（使い方の練習の間は、アイデア帳） */
  Ideas.mount = function (view, params) {
    const want = TABS.some(([k]) => params && k === params.tab) ? params.tab : ''; const lesson = NS.Tour && NS.Tour.isActive && NS.Tour.isActive();
    if (want && !lesson) UI.lsSet(TAB, want);
    IS = { view, tab: want || (!lesson && UI.lsGet(TAB, 'memo') === 'notes' ? 'notes' : 'memo'), q: '', kind: '', tag: '', pinnedOnly: false };
    build();
  };
  Ideas.unmount = function () { if (IS && IS.tab === 'notes') NS.NotesView.unmount(); IS = null; };

  /** アイデア帳と創作ノートの切り替え */
  function tabs() {
    return h('div', { class: 'tabs idea-mode', role: 'tablist', 'aria-label': 'アイデア' }, TABS.map(([k, l]) => h('button', {
      type: 'button', role: 'tab', class: 'tab' + (IS.tab === k ? ' active' : ''), 'aria-selected': String(IS.tab === k), dataset: { tab: k },
      onclick: () => { if (IS.tab === k) return; NS.App.navigate('ideas', { tab: k }); const b = document.querySelector('.idea-mode .tab.active'); if (b) b.focus({ preventScroll: true }); },
    }, l)));
  }

  function build() {
    clear(IS.view);
    const wrap = h('div', { class: 'ideas' + (IS.tab === 'notes' ? ' notes' : '') }, tabs());
    IS.view.appendChild(wrap);
    if (IS.tab === 'notes') { NS.NotesView.mount(wrap); return; }

    // すばやくメモ
    const body = h('textarea', { class: 'input quick-input', rows: 3, placeholder: HINT() });
    const kindSel = h('select', { class: 'input', 'aria-label': '種類' }, KINDS.map((k) => h('option', { value: k }, k)));
    const tags = h('input', { class: 'input', type: 'text', placeholder: 'タグ（、区切り）', 'aria-label': 'タグ' });
    // 種類「読み方」「技名」のときは、表記（名前）と読みを入れる欄を出す
    const word = h('input', { class: 'input', type: 'text' });
    const reading = h('input', { class: 'input', type: 'text' });
    const by = h('input', { class: 'input', type: 'text', placeholder: '例：リオ' });
    const [peopleId, people] = peopleList(P());
    by.setAttribute('list', peopleId);
    const readingSay = h('span', { class: 'small idea-say' });
    const line = (label, el) => h('label', { class: 'idea-line' }, h('span', { class: 'small' }, label), el);
    const wordLine = line('表記', word); const byLine = line('使う人', by);
    const readingRow = h('div', { class: 'reading-inputs', hidden: true }, readingSay, wordLine, line('読み', reading), byLine, people);
    // 技名のときだけ出す、名前の付け方のヒント（js/namehint.js）
    const skillHint = h('div', { class: 'skill-hint', hidden: true }, NS.NameHint ? NS.NameHint.details('skill', {}) : null);
    const cur = NS.App.currentChapter && NS.App.currentChapter();
    const plantSel = chapterSelect(P(), cur ? cur.id : '', '伏線を張った話');
    const payoffSel = chapterSelect(P(), '', '回収する話');
    const fsRow = h('div', { class: 'reading-inputs', hidden: true },
      h('span', { class: 'small muted' }, '伏線は「張った話」と「回収する話」を記録しておくと、未回収のものを一覧できます。'),
      h('div', { class: 'row wrap' }, h('label', { class: 'small speak-opt' }, '張った話', plantSel), h('label', { class: 'small speak-opt' }, '回収する話', payoffSel)));
    const change = () => {
      const kind = kindSel.value; const skill = kind === '技名';
      fsRow.hidden = kind !== '伏線';
      readingRow.hidden = !NAMED.includes(kind);
      byLine.hidden = !skill;
      skillHint.hidden = !skill;
      readingSay.textContent = skill ? '技や魔法の名前です。読みと使う人は、空でもかまいません。' : '普段とは違う読み方を登録すると、そのルビは添削で指摘しなくなります。';
      wordLine.firstChild.textContent = skill ? '技の名前' : '表記';
      word.placeholder = skill ? '例：紅蓮斬' : '例：足';
      reading.placeholder = skill ? '例：クリムゾンスラッシュ' : '例：アルファ';
      body.placeholder = skill ? 'どんな技か（なくても可）\n例：炎をまとった剣で斬る。使うと、しばらく腕が上がらない' : kind === '読み方' ? 'メモ（任意）：使う場面、由来など' : HINT();
    };
    kindSel.addEventListener('change', () => { change(); if (NAMED.includes(kindSel.value)) word.focus(); });
    const add = () => {
      const kind = kindSel.value; const named = NAMED.includes(kind); const skill = kind === '技名';
      const { name, text: v } = skill ? skillName(word.value, body.value) : { name: bare(word.value), text: body.value.trim() }; const yomi = reading.value.trim();
      if (skill && !name) { word.focus(); toast('技の名前を入れてください'); return; }
      if (kind === '読み方' && (!name || !yomi)) { (name ? reading : word).focus(); toast('表記と読みを入れてください'); return; }
      if (!named && !v) { body.focus(); return; }
      const twin = skill && P().ideas.some((i) => i.kind === '技名' && i.word === name); const first = skill && !P().ideas.some((i) => i.kind === '技名');
      P().ideas.unshift(Object.assign({
        id: UI.uid('i'), body: v, kind: kindSel.value, tags: splitTags(tags.value), color: '', pinned: false,
        createdAt: Date.now(), updatedAt: Date.now(),
      }, named ? { word: name, reading: yomi } : {}, skill ? { by: by.value.trim() } : {},
      kindSel.value === '伏線' ? { plantedIn: plantSel.value, payoffIn: payoffSel.value, resolved: false } : {}));
      touch();
      body.value = '';
      word.value = '';
      reading.value = '';
      by.value = '';
      renderFilters();
      renderGrid();
      (named ? word : body).focus();
      toast(twin ? `メモしました（「${name}」という技は、もう1つあります）` : first ? 'メモしました。執筆の画面の「資料」から、本文に入れられます' : 'メモしました');
    };
    body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add(); } });
    [word, reading, by].forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } }));
    wrap.appendChild(h('section', { class: 'quick-add card' },
      readingRow,
      skillHint,
      fsRow,
      body,
      h('div', { class: 'row wrap' }, kindSel, tags, btn('メモする', { icon: 'plus', primary: true, onClick: add }),
        // 作品を作らずに書いたメモ（js/neta.js）を、この作品へ取り込む
        NS.NetaView ? btn('ネタのメモ', {
          icon: 'bulb', ghost: true, class: 'idea-neta',
          title: '作品を作らなくても書けるメモ。ここから、この作品のアイデア帳に取り込めます',
          onClick: () => NS.NetaView.open(),
        }) : null)));

    IS.filters = h('div', { class: 'idea-filters' });
    IS.grid = h('div', { class: 'idea-grid' });
    wrap.append(IS.filters, IS.grid);
    renderFilters();
    renderGrid();
  }

  /** 書く欄のうすい文字（Ctrl+Enter は、キーボードのある端末にだけ書く） */
  function HINT() {
    return (window.matchMedia && window.matchMedia('(pointer: coarse)').matches ? '思いついたことをすぐメモ' : '思いついたことをすぐメモ（Ctrl+Enterで追加）') + '\n例：主人公の剣は、実は亡き師匠の形見だった';
  }

  function splitTags(s) {
    return String(s || '').split(/[、,，\s#＃]+/).map((t) => t.trim()).filter(Boolean);
  }

  function renderFilters() {
    const p = P();
    clear(IS.filters);
    const search = h('input', {
      class: 'input', type: 'search', placeholder: 'メモを検索', value: IS.q, 'aria-label': 'メモを検索',
      oninput: (e) => { IS.q = e.target.value; renderGrid(); },
    });
    const allTags = {};
    p.ideas.forEach((i) => i.tags.forEach((t) => { allTags[t] = (allTags[t] || 0) + 1; }));
    const chip = (label, active, onClick) => h('button', { type: 'button', class: 'chip' + (active ? ' active' : ''), onclick: onClick }, label);
    IS.filters.append(
      search,
      h('div', { class: 'chips' },
        chip('すべて', !IS.kind && !IS.tag && !IS.pinnedOnly && !IS.unresolved, () => { IS.kind = ''; IS.tag = ''; IS.pinnedOnly = false; IS.unresolved = false; renderFilters(); renderGrid(); }),
        chip('ピン留め', IS.pinnedOnly, () => { IS.pinnedOnly = !IS.pinnedOnly; renderFilters(); renderGrid(); }),
        unresolvedCount(p) ? chip(`未回収の伏線 ${unresolvedCount(p)}`, IS.unresolved, () => { IS.unresolved = !IS.unresolved; renderFilters(); renderGrid(); }) : null,
        KINDS.filter((k) => p.ideas.some((i) => i.kind === k)).map((k) => chip(k, IS.kind === k, () => { IS.kind = IS.kind === k ? '' : k; renderFilters(); renderGrid(); })),
        Object.keys(allTags).sort().map((t) => chip('#' + t, IS.tag === t, () => { IS.tag = IS.tag === t ? '' : t; renderFilters(); renderGrid(); }))));
  }

  function renderGrid() {
    const p = P();
    clear(IS.grid);
    const q = IS.q.trim();
    const list = p.ideas
      .filter((i) => (!q || [i.body, i.word, i.reading, i.by].filter(Boolean).join(' ').indexOf(q) >= 0 || i.tags.some((t) => t.indexOf(q) >= 0)) && (!IS.kind || i.kind === IS.kind) && (!IS.tag || i.tags.indexOf(IS.tag) >= 0) && (!IS.pinnedOnly || i.pinned) && (!IS.unresolved || (i.kind === '伏線' && !i.resolved)))
      .sort((a, b) => (b.pinned - a.pinned) || (b.updatedAt - a.updatedAt));
    if (!list.length) {
      IS.grid.appendChild(h('div', { class: 'empty' }, p.ideas.length ? '条件に合うメモはありません' : 'まだメモがありません。思いついたことは何でも上の欄に書き留めておきましょう。'));
      return;
    }
    list.forEach((it) => IS.grid.appendChild(ideaCard(it)));
  }

  /**
   * メモを設定資料の項目にする：1行目（技名・読み方は、その名前）を名前、残りを説明（人物は「経歴」、生物は「姿の特徴」）に。
   * 種類は、メモの種類やタグから見当を付けて選べるようにする。元のメモは残す
   */
  function toLore(it) {
    const p = P();
    const head = headOf(it); const skill = it.kind === '技名';
    const guess = skill ? 'term' : it.kind === '台詞' ? 'character' : /竜|獣|魔物|生き物|生物/.test(it.body) ? 'creature' : /国|町|村|城|森|山|海|都/.test(head) ? 'place' : /団|ギルド|組織|学院|教会/.test(head) ? 'org' : 'term';
    const types = [['character', '人物'], ['place', '場所'], ['term', '用語・アイテム'], ['org', '組織'], ['creature', '生物']];
    const DESC_KEY = { character: 'background', place: 'desc', term: 'desc', org: 'desc', creature: 'looks' };
    let type = guess;
    const name = h('input', { class: 'input', type: 'text', value: head.replace(/^[#＃\s]+/, '').slice(0, 40), placeholder: '名前' });
    const chips = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': '種類' }, types.map(([k, l]) => h('button', {
      type: 'button', class: 'chip' + (type === k ? ' active' : ''), 'aria-pressed': String(type === k),
      onclick: (e) => { type = k; chips.querySelectorAll('.chip').forEach((x) => { x.classList.remove('active'); x.setAttribute('aria-pressed', 'false'); }); e.currentTarget.classList.add('active'); e.currentTarget.setAttribute('aria-pressed', 'true'); },
    }, l)));
    const same = () => p.entries.find((e) => e.name === name.value.trim());
    UI.modal({
      title: '設定資料にする',
      body: h('div', { class: 'stack' },
        UI.field('名前', name), UI.field('種類', chips),
        h('p', { class: 'small idea-say' }, (it.word ? '読みとメモもいっしょに入ります。' : '2行目からは説明（人物は「経歴」、生物は「姿の特徴」）に入ります。') + 'タグは「メモ」に残します。元のメモはそのまま残ります。')),
      actions: [
        { label: 'やめる' },
        { label: '作る', primary: true, onClick: () => {
          const nm = name.value.trim();
          if (!nm) { toast('名前を入れてください', 'error'); return false; }
          if (same()) { toast(`「${nm}」はもう設定資料にあります`, 'error'); return false; }
          const e = NS.Lore.newEntry(type, nm);
          const rest = restOf(it).trim();
          if (rest) e.fields[DESC_KEY[type]] = rest;
          if (it.word && it.reading) e.reading = it.reading;
          if (skill && type === 'term') e.fields.kind = '技';
          e.notes = [skill && it.by ? '使う人：' + it.by : '', (it.tags || []).length ? 'タグ：' + it.tags.join('、') : ''].filter(Boolean).join('\n');
          p.entries.push(e);
          touch();
          toast(`設定資料の「${types.find(([k]) => k === type)[1]}」に「${nm}」を作りました`, 'success', { label: '開く', onClick: () => NS.App.navigate('lore', { id: e.id }) });
        } },
      ],
    });
    setTimeout(() => { name.focus(); name.select(); }, 50);
  }

  function ideaCard(it) {
    const p = P();
    const lines = it.body.split('\n');
    const more = btn('', { icon: 'more', ghost: true, small: true, title: 'その他' });
    more.addEventListener('click', (e) => {
      e.stopPropagation();
      UI.menu(more, [
        { label: '編集', icon: 'pen', onClick: () => editIdea(it) },
        { label: it.pinned ? 'ピン留めを外す' : 'ピン留め', icon: 'pin', onClick: () => { it.pinned = !it.pinned; touch(); renderGrid(); } },
        it.kind === '伏線' ? { label: it.resolved ? '未回収に戻す' : '回収済みにする', icon: 'check', onClick: () => { it.resolved = !it.resolved; it.updatedAt = Date.now(); touch(); renderFilters(); renderGrid(); } } : null,
        { label: 'プロットボードに送る', icon: 'columns', onClick: () => {
          p.plot.cards.push({ id: UI.uid('c'), columnId: p.plot.columns[0].id, title: headOf(it).slice(0, 40), body: restOf(it), chapterId: '', color: it.color });
          touch();
          toast('プロットボードの「' + p.plot.columns[0].title + '」に追加しました');
        } },
        { label: '設定資料にする', icon: 'users', onClick: () => toLore(it) },
        { label: '今の話のメモに追記', icon: 'pen', onClick: () => {
          const ch = NS.App.currentChapter();
          if (!ch) return;
          ch.memo = (ch.memo ? ch.memo + '\n' : '') + (it.word ? [it.word + (it.reading ? `（${it.reading}）` : ''), it.body].filter(Boolean).join('　') : it.body);
          touch();
          toast(`「${ch.title}」のメモに追記しました`);
        } },
        null,
        { label: '削除', icon: 'trash', danger: true, onClick: async () => {
          if (!(await UI.confirm('このメモを削除します。', { danger: true, okLabel: '削除' }))) return;
          p.ideas.splice(p.ideas.indexOf(it), 1);
          touch();
          renderFilters();
          renderGrid();
        } },
      ]);
    });
    return h('article', {
      class: 'idea-card' + (it.pinned ? ' pinned' : ''), tabindex: 0, style: { borderTopColor: it.color || 'transparent' },
      ondblclick: () => editIdea(it),
      onkeydown: (e) => { if (e.key === 'Enter') editIdea(it); },
    },
    h('div', { class: 'idea-head' },
      h('span', { class: 'kind-badge' }, it.kind || 'アイデア'),
      it.pinned ? icon('pin', 14) : null,
      h('span', { class: 'muted small idea-date' }, UI.relTime(it.updatedAt)),
      more),
    it.word
      ? h('div', { class: 'idea-body' }, h('div', { class: 'reading-big' + (it.reading ? '' : ' is-plain'), html: NS.Text.rubyToHtml(rubyOf(it), { vertical: false }) }),
        it.kind === '技名' && it.by ? h('div', { class: 'idea-who' }, '使う人：' + it.by) : null, it.body ? h('p', null, it.body) : null)
      : h('div', { class: 'idea-body' }, h('strong', null, lines[0]), lines.length > 1 ? h('p', null, lines.slice(1).join('\n')) : null),
    it.kind === '伏線' ? foreshadowLine(p, it) : null,
    it.tags.length ? h('div', { class: 'idea-tags' }, it.tags.map((t) => h('span', { class: 'tag' }, '#' + t))) : null);
  }

  function editIdea(it) {
    const body = h('textarea', { class: 'input', rows: 8, value: it.body });
    const word = h('input', { class: 'input', type: 'text', value: it.word || '' });
    const reading = h('input', { class: 'input', type: 'text', value: it.reading || '' });
    const kindSel = h('select', { class: 'input' }, KINDS.map((k) => h('option', { value: k, selected: it.kind === k }, k)));
    const tags = h('input', { class: 'input', type: 'text', value: it.tags.join('、') });
    const p = P();
    const plantSel = chapterSelect(p, it.plantedIn || '', '伏線を張った話');
    const payoffSel = chapterSelect(p, it.payoffIn || '', '回収する話');
    const resolved = h('input', { type: 'checkbox', checked: !!it.resolved });
    const fsBox = h('div', { class: 'grid-2' }, UI.field('張った話', plantSel), UI.field('回収する話', payoffSel), h('label', { class: 'check' }, resolved, '回収済み'));
    const by = h('input', { class: 'input', type: 'text', value: it.by || '', placeholder: 'なくても可' });
    const [peopleId, people] = peopleList(p);
    by.setAttribute('list', peopleId);
    const wordField = UI.field('表記', word); const byField = h('div', null, UI.field('使う人', by), people);
    const wordBox = h('div', { class: 'grid-2' }, wordField, UI.field('読み', reading), byField);
    const change = () => {
      const kind = kindSel.value;
      fsBox.hidden = kind !== '伏線';
      wordBox.hidden = !NAMED.includes(kind) && !it.word;
      byField.hidden = kind !== '技名';
      wordField.firstChild.textContent = kind === '技名' ? '技の名前' : '表記';
      word.placeholder = kind === '技名' && !it.word ? '空なら、メモの1行目が名前になります' : '';
    };
    kindSel.addEventListener('change', change);
    change();
    let color = it.color || '';
    const sw = h('div', { class: 'swatches' }, [''].concat(UI.SWATCHES).map((c) => h('button', {
      type: 'button', class: 'swatch' + (color === c ? ' active' : ''), style: { background: c || 'transparent' }, 'aria-label': c || '色なし',
      onclick: (e) => { color = c; sw.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active')); e.currentTarget.classList.add('active'); },
    })));
    UI.modal({
      title: 'メモを編集', wide: true,
      body: h('div', { class: 'stack' },
        wordBox,
        body, h('div', { class: 'grid-2' }, UI.field('種類', kindSel), UI.field('タグ', tags)), fsBox, UI.field('色', sw)),
      actions: [
        { label: 'キャンセル', ghost: true },
        { label: '保存', primary: true, onClick: () => {
          const kind = kindSel.value;
          const { name, text } = kind === '技名' ? skillName(word.value, body.value) : { name: bare(word.value), text: body.value.trim() };
          if (kind === '技名' && !name) { word.focus(); toast('技の名前を入れてください'); return false; }
          if (!wordBox.hidden) { it.word = name; it.reading = reading.value.trim(); }
          it.body = text || (it.word ? '' : it.body);
          it.kind = kind;
          if (kind === '技名') it.by = by.value.trim();
          if (it.kind === '伏線') { it.plantedIn = plantSel.value; it.payoffIn = payoffSel.value; it.resolved = resolved.checked; }
          it.tags = splitTags(tags.value);
          it.color = color;
          it.updatedAt = Date.now();
          touch();
          renderFilters();
          renderGrid();
        } },
      ],
    });
  }

  // ───────────── プロットボード ─────────────
  const Plot = {};
  let PS = null;

  Plot.mount = function (view) {
    PS = { view, mode: UI.lsGet('tsuzuri.plotMode', 'board') === 'outline' ? 'outline' : 'board' };
    build2();
  };
  Plot.unmount = function () { PS = null; };

  // カードの進み具合
  const STATUS = [['idea', '構想'], ['draft', '執筆中'], ['done', '完成']];
  const statusOf = (c) => (STATUS.some(([k]) => k === c.status) ? c.status : 'idea');
  /** カードに出てくる人物（設定資料の人物の名前・別名が、見出しか中身にあれば） */
  function cardPeople(c, people) {
    const text = (c.title || '') + '\n' + (c.body || '');
    return people.filter((e) => [e.name].concat(e.aliases || []).some((n) => n && n.length >= 2 && text.includes(n)));
  }
  let plotFilter = { status: '', q: '' };

  /** ボードと構成表の切り替え */
  function modeTabs() {
    return h('div', { class: 'tabs plot-mode', role: 'tablist' }, [['board', 'ボード'], ['outline', '構成表（話の一覧）']].map(([k, l]) => h('button', {
      type: 'button', role: 'tab', class: 'tab' + (PS.mode === k ? ' active' : ''), 'aria-selected': String(PS.mode === k),
      onclick: () => { PS.mode = k; UI.lsSet('tsuzuri.plotMode', k); build2(); },
    }, l)));
  }

  /**
   * 構成表：全話を一覧に。文字数・メモ（その場で書ける）・出てくる人物と場所・つないだカード・伏線
   */
  function outline() {
    const p = P();
    const C = NS.Consistency;
    const wrap = h('div', { class: 'plot outline' });
    const texts = p.chapters.map((c) => c.body || '');
    const counts = C && C.countMentionsByEntry ? C.countMentionsByEntry(texts, p.entries) : texts.map(() => ({}));
    const byId = {};
    p.entries.forEach((e) => { byId[e.id] = e; });
    const lens = p.chapters.map((c) => (NS.Text.countChars ? NS.Text.countChars(c.body) : (c.body || '').length));
    const maxLen = Math.max(1, ...lens);
    const total = lens.reduce((a, b) => a + b, 0);
    const fs = (p.ideas || []).filter((i) => i.kind === '伏線');
    const top = (cnt, type, n) => Object.keys(cnt).filter((id) => byId[id] && byId[id].type === type).sort((a, b) => cnt[b] - cnt[a]).slice(0, n);
    const rows = p.chapters.map((c, i) => {
      const cards = p.plot.cards.filter((x) => x.chapterId === c.id);
      const chars = top(counts[i] || {}, 'character', 6);
      const places = top(counts[i] || {}, 'place', 4);
      const planted = fs.filter((x) => x.plantedIn === c.id);
      const paid = fs.filter((x) => x.payoffIn === c.id);
      const memo = h('textarea', { class: 'input outline-memo', rows: 2, value: c.memo || '', placeholder: 'この話のあらすじ・メモ', 'aria-label': `第${i + 1}話のメモ`,
        oninput: (e) => { c.memo = e.target.value; touch(); } });
      return h('div', { class: 'outline-row' },
        h('div', { class: 'outline-head' },
          h('button', { type: 'button', class: 'linkish outline-title', title: 'この話を開く', onclick: () => NS.App.navigate('write', { id: c.id }) }, `第${i + 1}話　${c.title || '（無題）'}`),
          h('div', { class: 'outline-len small' }, h('span', null, `${UI.fmtNum(lens[i])}字`), h('span', { class: 'meter' }, h('span', { style: { width: Math.round(lens[i] / maxLen * 100) + '%' } })))),
        memo,
        h('div', { class: 'outline-meta small' },
          chars.length ? h('span', null, h('span', { class: 'muted' }, '人物 '), chars.map((id) => `${byId[id].name}（${counts[i][id]}）`).join('、')) : h('span', { class: 'muted' }, '人物の名前は出てきません'),
          places.length ? h('span', null, h('span', { class: 'muted' }, '場所 '), places.map((id) => byId[id].name).join('、')) : null,
          cards.length ? h('span', null, h('span', { class: 'muted' }, 'プロット '), cards.map((x) => h('span', { class: 'outline-card' }, x.title || '（無題）', h('span', { class: 'plot-st st-' + statusOf(x) }, STATUS.find(([k]) => k === statusOf(x))[1])))) : null,
          planted.length || paid.length ? h('span', null, h('span', { class: 'muted' }, '伏線 '), [planted.length ? `張る${planted.length}` : '', paid.length ? `回収${paid.length}` : ''].filter(Boolean).join('・')) : null));
    });
    // テキストで書き出す（ほかのアプリで見直したり、人に見せたりするときに）
    const exportText = () => {
      const lines = [`# ${p.title}　構成表`, '', `全${p.chapters.length}話・${UI.fmtNum(total)}字`, ''];
      p.chapters.forEach((c, i) => {
        lines.push(`## 第${i + 1}話　${c.title || '（無題）'}（${UI.fmtNum(lens[i])}字）`);
        if ((c.memo || '').trim()) lines.push('', c.memo.trim());
        const chars = top(counts[i] || {}, 'character', 8).map((id) => byId[id].name);
        if (chars.length) lines.push('', '- 人物：' + chars.join('、'));
        const places = top(counts[i] || {}, 'place', 6).map((id) => byId[id].name);
        if (places.length) lines.push('- 場所：' + places.join('、'));
        const cards = p.plot.cards.filter((x) => x.chapterId === c.id);
        if (cards.length) lines.push('- プロット：' + cards.map((x) => `${x.title || '（無題）'}［${STATUS.find(([k]) => k === statusOf(x))[1]}］`).join('、'));
        lines.push('');
      });
      UI.download(UI.safeFilename(p.title + '_構成表') + '.md', lines.join('\n'), 'text/markdown');
    };
    wrap.appendChild(h('div', { class: 'plot-head' },
      modeTabs(),
      h('p', { class: 'muted small' }, `全${p.chapters.length}話・${UI.fmtNum(total)}字。話ごとのメモはここでも書けます（執筆画面の「資料」の「この話のメモ」と同じです）。人物の（ ）は、その話に名前が出てくる回数です。`),
      h('div', { class: 'row' }, btn('テキストで書き出す', { icon: 'download', small: true, ghost: true, title: '構成表を Markdown（.md）で保存します', onClick: exportText }))));
    wrap.appendChild(h('div', { class: 'outline-list' }, rows.length ? rows : h('p', { class: 'muted' }, 'まだ話がありません。')));
    return wrap;
  }

  function build2() {
    const p = P();
    clear(PS.view);
    if (PS.mode === 'outline') { PS.view.appendChild(outline()); return; }
    const wrap = h('div', { class: 'plot' });
    // 進み具合のまとめ
    const counts = { idea: 0, draft: 0, done: 0 };
    p.plot.cards.forEach((c) => { counts[statusOf(c)]++; });
    const n = p.plot.cards.length;
    const summary = n ? h('div', { class: 'plot-summary small' },
      h('span', null, `カード${n}枚：`, STATUS.map(([k, l]) => h('span', { class: 'plot-st st-' + k }, `${l} ${counts[k]}`))),
      h('span', { class: 'meter plot-meter', title: `完成 ${counts.done} / ${n}` }, h('span', { style: { width: Math.round(counts.done / n * 100) + '%' } }))) : null;
    const search = h('input', { class: 'input plot-search', type: 'search', placeholder: '見出し・中身・人物で絞り込む', value: plotFilter.q, 'aria-label': 'カードを絞り込む',
      oninput: (e) => { plotFilter.q = e.target.value; applyFilter(); } });
    const chips = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': '進み具合で絞り込む' }, [['', 'すべて']].concat(STATUS).map(([k, l]) => h('button', {
      type: 'button', class: 'chip' + (plotFilter.status === k ? ' active' : ''), 'aria-pressed': String(plotFilter.status === k),
      onclick: () => { plotFilter.status = k; build2(); },
    }, l)));
    wrap.appendChild(h('div', { class: 'plot-head' },
      modeTabs(),
      h('p', { class: 'muted small' }, '場面や出来事をカードにして、起承転結（列）に並べます。カードはドラッグで移動でき（スマートフォンでは、カードを開いて「列」を選びます）、話と結びつけられます。カードに人物の名前を書くと、登場する人物も分かります。'),
      summary,
      h('div', { class: 'row wrap plot-tools' }, search, chips),
      h('div', { class: 'row' },
        btn('列を追加', { icon: 'plus', small: true, onClick: async () => {
          const t = await UI.prompt('列の名前', '', { placeholder: '例：序章、第二幕' });
          if (!t) return;
          p.plot.columns.push({ id: UI.uid('col'), title: t });
          touch();
          build2();
        } }))));
    const board = h('div', { class: 'plot-board' });
    p.plot.columns.forEach((col, ci) => board.appendChild(column(col, ci)));
    wrap.appendChild(board);
    PS.view.appendChild(wrap);
    applyFilter();
  }
  /** 絞り込み（文字は入力のたびに、作り直さずに隠すだけ） */
  function applyFilter() {
    if (!PS) return;
    const p = P();
    const q = plotFilter.q.trim();
    const people = p.entries.filter((e) => e.type === 'character');
    PS.view.querySelectorAll('.plot-card').forEach((el) => {
      const c = p.plot.cards.find((x) => x.id === el.dataset.id);
      if (!c) return;
      let ok = !plotFilter.status || statusOf(c) === plotFilter.status;
      if (ok && q) {
        const names = cardPeople(c, people).map((e) => e.name).join(' ');
        ok = [c.title, c.body, names].some((t) => String(t || '').includes(q));
      }
      el.hidden = !ok;
    });
  }

  function column(col, ci) {
    const p = P();
    const cards = p.plot.cards.filter((c) => c.columnId === col.id);
    const list = h('div', { class: 'plot-cards' });
    cards.forEach((c) => list.appendChild(plotCard(c)));
    list.addEventListener('dragover', (e) => {
      e.preventDefault();
      list.classList.add('drop-target');
    });
    list.addEventListener('dragleave', (e) => { if (!list.contains(e.relatedTarget)) list.classList.remove('drop-target'); });
    list.addEventListener('drop', (e) => {
      e.preventDefault();
      list.classList.remove('drop-target');
      const id = e.dataTransfer.getData('text/plain');
      const card = p.plot.cards.find((c) => c.id === id);
      if (!card) return;
      // ドロップ位置から挿入先を決める
      const siblings = Array.from(list.querySelectorAll('.plot-card')).filter((el) => el.dataset.id !== id);
      let beforeId = null;
      for (const el of siblings) {
        const r = el.getBoundingClientRect();
        if (e.clientY < r.top + r.height / 2) { beforeId = el.dataset.id; break; }
      }
      p.plot.cards.splice(p.plot.cards.indexOf(card), 1);
      card.columnId = col.id;
      if (beforeId) p.plot.cards.splice(p.plot.cards.findIndex((c) => c.id === beforeId), 0, card);
      else {
        const lastInCol = p.plot.cards.map((c, i) => (c.columnId === col.id ? i : -1)).filter((i) => i >= 0).pop();
        p.plot.cards.splice(lastInCol == null ? p.plot.cards.length : lastInCol + 1, 0, card);
      }
      touch();
      build2();
    });
    const more = btn('', { icon: 'more', ghost: true, small: true, title: '列の操作' });
    more.addEventListener('click', () => UI.menu(more, [
      { label: '名前を変更', icon: 'pen', onClick: async () => { const t = await UI.prompt('列の名前', col.title); if (t) { col.title = t; touch(); build2(); } } },
      { label: '左へ移動', icon: 'left', onClick: () => { if (ci > 0) { p.plot.columns.splice(ci - 1, 0, p.plot.columns.splice(ci, 1)[0]); touch(); build2(); } } },
      { label: '右へ移動', icon: 'right', onClick: () => { if (ci < p.plot.columns.length - 1) { p.plot.columns.splice(ci + 1, 0, p.plot.columns.splice(ci, 1)[0]); touch(); build2(); } } },
      null,
      { label: '列を削除', icon: 'trash', danger: true, onClick: async () => {
        if (p.plot.columns.length <= 1) { toast('最後の列は削除できません'); return; }
        if (!(await UI.confirm(`列「${col.title}」を削除します。カードは隣の列に移ります。`, { danger: true, okLabel: '削除' }))) return;
        const target = p.plot.columns[ci === 0 ? 1 : ci - 1];
        p.plot.cards.forEach((c) => { if (c.columnId === col.id) c.columnId = target.id; });
        p.plot.columns.splice(ci, 1);
        touch();
        build2();
      } },
    ]));
    return h('section', { class: 'plot-col' },
      h('div', { class: 'plot-col-head' }, h('h3', null, col.title), h('span', { class: 'count' }, cards.length), more),
      list,
      btn('カードを追加', { icon: 'plus', ghost: true, small: true, class: 'plot-add', onClick: () => {
        const c = { id: UI.uid('c'), columnId: col.id, title: '', body: '', chapterId: '', color: '' };
        p.plot.cards.push(c);
        touch();
        editCard(c, true);
      } }));
  }

  function plotCard(c) {
    const p = P();
    const chIndex = p.chapters.findIndex((x) => x.id === c.chapterId);
    const st = statusOf(c);
    const people = cardPeople(c, p.entries.filter((e) => e.type === 'character'));
    const chChars = chIndex >= 0 ? (NS.Text.countChars ? NS.Text.countChars(p.chapters[chIndex].body) : 0) : 0;
    const el = h('div', {
      class: 'plot-card st-' + st, draggable: true, tabindex: 0, dataset: { id: c.id }, style: { borderLeftColor: c.color || 'var(--line-strong)' },
      onclick: () => editCard(c),
      onkeydown: (e) => { if (e.key === 'Enter') editCard(c); },
    },
    h('div', { class: 'plot-card-top' }, h('strong', null, c.title || '（無題の場面）'), h('span', { class: 'plot-st st-' + st }, STATUS.find(([k]) => k === st)[1])),
    c.body ? h('p', null, c.body) : null,
    people.length ? h('div', { class: 'plot-people', title: '登場する人物' }, people.slice(0, 6).map((e) => {
      const art = e.art && NS.Creature && NS.Creature.ART_RE.test(e.art.src || '') ? e.art : null;
      return h('span', { class: 'plot-person', title: e.name, style: { background: art ? null : (e.color || '#6c7a96') } },
        art ? h('img', { src: art.src, alt: '', class: art.flip ? 'flip' : '' }) : Array.from(e.name)[0]);
    }), people.length > 6 ? h('span', { class: 'small muted' }, `+${people.length - 6}`) : null) : null,
    chIndex >= 0 ? h('span', { class: 'chapter-chip' }, icon('book', 12), `第${chIndex + 1}話 ${p.chapters[chIndex].title}`, h('span', { class: 'muted' }, `・${UI.fmtNum(chChars)}字`)) : null);
    el.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', c.id); el.classList.add('dragging'); });
    el.addEventListener('dragend', () => el.classList.remove('dragging'));
    return el;
  }

  function editCard(c, isNew) {
    const p = P();
    const title = h('input', { class: 'input', type: 'text', value: c.title, placeholder: '場面・出来事の見出し' });
    const body = h('textarea', { class: 'input', rows: 6, value: c.body, placeholder: '何が起きるか、誰が登場するか、この場面の目的など' });
    const colSel = h('select', { class: 'input' }, p.plot.columns.map((col) => h('option', { value: col.id, selected: col.id === c.columnId }, col.title)));
    let status = statusOf(c);
    const stChips = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': '進み具合' }, STATUS.map(([k, l]) => h('button', {
      type: 'button', class: 'chip' + (status === k ? ' active' : ''), 'aria-pressed': String(status === k),
      onclick: (e) => { status = k; stChips.querySelectorAll('.chip').forEach((x) => { x.classList.remove('active'); x.setAttribute('aria-pressed', 'false'); }); e.currentTarget.classList.add('active'); e.currentTarget.setAttribute('aria-pressed', 'true'); },
    }, l)));
    const chSel = h('select', { class: 'input' }, h('option', { value: '' }, '（なし）'), p.chapters.map((ch, i) => h('option', { value: ch.id, selected: ch.id === c.chapterId }, `第${i + 1}話 ${ch.title}`)));
    let color = c.color || '';
    const sw = h('div', { class: 'swatches' }, [''].concat(UI.SWATCHES).map((col) => h('button', {
      type: 'button', class: 'swatch' + (color === col ? ' active' : ''), style: { background: col || 'transparent' }, 'aria-label': col || '色なし',
      onclick: (e) => { color = col; sw.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active')); e.currentTarget.classList.add('active'); },
    })));
    let saved = false;
    const save = () => {
      c.title = title.value.trim();
      c.body = body.value;
      c.columnId = colSel.value;
      c.chapterId = chSel.value;
      c.color = color;
      c.status = status;
      saved = true;
      touch();
      build2();
    };
    UI.modal({
      title: isNew ? 'カードを追加' : 'カードを編集', wide: true,
      onClose: () => { if (isNew && !saved && !c.title && !c.body) { p.plot.cards.splice(p.plot.cards.indexOf(c), 1); build2(); } },
      body: h('div', { class: 'stack' }, title, body,
        h('div', { class: 'grid-2' }, UI.field('列', colSel), UI.field('対応する話', chSel)),
        h('div', { class: 'grid-2' }, UI.field('進み具合', stChips), UI.field('色', sw))),
      actions: [
        { label: '削除', danger: true, ghost: true, onClick: async () => {
          if (!(await UI.confirm('このカードを削除します。', { danger: true, okLabel: '削除' }))) return false;
          p.plot.cards.splice(p.plot.cards.indexOf(c), 1);
          saved = true;
          touch();
          build2();
        } },
        { label: 'この内容で話を作る', onClick: () => {
          save();
          const ch = NS.Store.newChapter(c.title || '新しい話');
          ch.memo = c.body;
          p.chapters.push(ch);
          c.chapterId = ch.id;
          if (statusOf(c) === 'idea') c.status = 'draft';
          touch();
          toast('話を作成しました');
          NS.App.navigate('write', { id: ch.id });
        } },
        { label: '保存', primary: true, onClick: save },
      ],
    });
    setTimeout(() => title.focus(), 50);
  }

  Ideas.rubyOf = rubyOf;
  NS.Views.ideas = Ideas;
  NS.Views.plot = Plot;
})(window.Tsuzuri = window.Tsuzuri || {});
