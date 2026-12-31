if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 執筆画面
 * 話の一覧・本文エディタ（指摘のハイライト付き）・添削/設定チェック/AI/資料/統計パネル・縦書きプレビュー・検索置換・履歴。
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, icon, btn, clear, toast } = UI;
  const T = NS.Text;
  const SEV_ORDER = { error: 3, warning: 2, info: 1 };
  const SEV_LABEL = { error: '要修正', warning: '注意', info: '提案' };

  const V = {};
  let S = null; // 画面の状態
  // 話を切り替えても保つ表示設定
  const PREF = Object.assign({ panelTab: 'proof', hideChapters: null, hidePanel: null, vertical: false, typewriter: true }, UI.lsGet('tsuzuri.editorPref', {}));
  const savePref = () => UI.lsSet('tsuzuri.editorPref', PREF);
  // この画面を開いている間の、話ごとのスクロール位置とカーソル
  // 話ごとの、前に見ていた位置（カーソルとスクロール）。開き直しても続きから書けるよう、この端末に覚えておく
  const VIEWPOS = new Map(Object.entries(UI.lsGet('tsuzuri.viewpos', {}) || {}).filter(([, v]) => v && typeof v === 'object'));
  let posTimer = 0;
  function persistPos() {
    clearTimeout(posTimer);
    posTimer = 0;
    const list = Array.from(VIEWPOS.entries()).sort((a, b) => (b[1].at || 0) - (a[1].at || 0)).slice(0, 300);
    UI.lsSet('tsuzuri.viewpos', Object.fromEntries(list));
  }
  /** 今の位置を覚える（すぐに書き込まず、少しまとめてから） */
  function rememberPos(now) {
    if (!S || !S.scroll || !S.textarea) return;
    VIEWPOS.set(S.ch.id, { scroll: S.scroll.scrollTop, scrollX: S.scroll.scrollLeft, caret: S.textarea.selectionStart, at: Date.now() });
    if (now) persistPos();
    else if (!posTimer) posTimer = setTimeout(persistPos, 1200);
  }
  // 話ごとの文字数のキャッシュ
  const COUNT = new Map();
  function countOf(c, body) {
    const b = body == null ? c.body : body;
    const hit = COUNT.get(c.id);
    if (hit && hit.body === b) return hit.n;
    const n = T.countChars ? T.countChars(b) : T.stats(b).charsNoSpace;
    COUNT.set(c.id, { body: b, n });
    return n;
  }

  function App() { return NS.App; }
  function P() { return NS.App.project; }

  V.mount = function (view, params) {
    const p = P();
    let ch = p.chapters.find((c) => c.id === params.id);
    if (!ch) ch = p.chapters.find((c) => c.id === p.lastChapterId) || p.chapters[0];
    p.lastChapterId = ch.id;
    const narrow = NS.Shape.drawers();
    S = {
      view, ch, issues: [], cons: null, active: -1, panelTab: PREF.panelTab || 'proof',
      filter: 'all', find: { open: false, q: '', r: '', matches: [], cur: -1 }, preview: false,
      lastText: ch.body, openedBody: ch.body, openedAt: Date.now(),
      hideChapters: narrow ? true : (PREF.hideChapters != null ? PREF.hideChapters : false),
      hidePanel: narrow ? true : (PREF.hidePanel != null ? PREF.hidePanel : window.innerWidth < 1200),
      aiIssues: [],
    };
    build();
    runAnalysis();
    if (NS.Notes.isOn(p) && S.issues.some(isRepeat)) askNames();
    const pos = VIEWPOS.get(ch.id);
    if (pos) {
      requestAnimationFrame(() => {
        if (!S || S.ch.id !== ch.id) return;
        if (S.vertical) S.scroll.scrollLeft = pos.scrollX || 0; else S.scroll.scrollTop = pos.scroll || 0;
        const c = Math.max(0, Math.min(S.textarea.value.length, pos.caret || 0));
        try { S.textarea.setSelectionRange(c, c); } catch (e) { /* 無視 */ }
      });
    }
    // スクロール・カーソルが動いたら覚える。閉じるときにも
    S.scroll.addEventListener('scroll', () => rememberPos(), { passive: true });
    S.textarea.addEventListener('keyup', () => rememberPos());
    S.textarea.addEventListener('click', () => rememberPos());
    S.onHide = (ev) => { if (document.visibilityState === 'hidden' || (ev && ev.type === 'pagehide')) rememberPos(true); };
    document.addEventListener('visibilitychange', S.onHide);
    window.addEventListener('pagehide', S.onHide);
    // 書く手を止めて考えている間に、画面が暗くならないように（最後に触れてから 5 分まで。js/keepawake.js）
    if (NS.KeepAwake) NS.KeepAwake.start();
  };

  V.unmount = function () {
    if (!S) return;
    if (NS.KeepAwake) NS.KeepAwake.stop();
    stopSpeak(true);
    rememberPos(true);
    if (S.onHide) { document.removeEventListener('visibilitychange', S.onHide); window.removeEventListener('pagehide', S.onHide); }
    autoSnapshot();
    setFocusMode(false);
    if (S.analysisTimer) clearTimeout(S.analysisTimer);
    if (S.onKey) document.removeEventListener('keydown', S.onKey);
    if (S.onKbd) window.removeEventListener('tsuzuri:keyboard', S.onKbd);
    if (S.ro) S.ro.disconnect();
    document.documentElement.classList.remove('on-write');
    S = null;
  };

  V.onSettingsChanged = function () {
    if (S) runAnalysis(true);
  };

  V.state = function () { return S; };

  // ───── レイアウト ─────
  function build() {
    const view = S.view;
    clear(view);
    const layout = h('div', { class: 'write-layout' });
    S.layout = layout;
    layout.classList.toggle('hide-chapters', S.hideChapters);
    layout.classList.toggle('hide-panel', S.hidePanel);

    // 話の一覧
    S.chapterList = h('ul', { class: 'chapter-list', role: 'list' });
    const chapters = h('aside', { class: 'chapters', 'aria-label': '話の一覧' },
      h('div', { class: 'pane-head' },
        h('h2', null, '話'),
        btn('', { icon: 'plus', ghost: true, small: true, title: '新しい話を追加', onClick: addChapter }),
        btn('', { icon: 'upload', ghost: true, small: true, title: 'テキスト（.txt・.md）から話を取り込む', onClick: () => { syncBody(); NS.ImportDialog.open(); } }),
        btn('', { icon: 'x', ghost: true, small: true, class: 'only-mobile', title: '閉じる', onClick: () => toggleChapters(true) })),
      S.chapterList,
      S.chapterTotal = h('div', { class: 'pane-foot muted small' }));

    // 本文
    S.titleInput = h('input', {
      class: 'chapter-title-input', type: 'text', value: S.ch.title, 'aria-label': '話のタイトル', placeholder: '話のタイトル',
      oninput: (e) => { S.ch.title = e.target.value; S.ch.updatedAt = Date.now(); App().touch(); renderChapterList(); },
    });
    const toolbar = h('div', { class: 'editor-toolbar' },
      btn('', { icon: 'sidebar', ghost: true, title: '話の一覧を表示/隠す', onClick: () => toggleChapters() }),
      S.titleInput,
      h('div', { class: 'toolbar-group' },
        tbtn('「」', '鉤括弧', () => wrapOrInsert('「', '」')),
        tbtn('『』', '二重鉤括弧', () => wrapOrInsert('『', '』')),
        tbtn('……', '三点リーダー', () => insertText('……')),
        tbtn('――', 'ダッシュ', () => insertText('――')),
        tbtn('ルビ', 'ルビを振る（|漢字《かんじ》）', insertRuby),
        tbtn('傍点', '傍点（《《強調》》）', () => wrapOrInsert('《《', '》》')),
        // スマートフォンで本文を書いている間だけ出る（css の kbd-close）。iPhone には本文のキーボードを閉じるボタンがないため
        h('button', { type: 'button', class: 'btn btn-ghost btn-text kbd-close', title: 'キーボードをしまう', 'aria-label': 'キーボードをしまう', onclick: () => S.textarea.blur() }, '完了')),
      h('div', { class: 'toolbar-group' },
        btn('', { icon: 'search', ghost: true, title: '検索・置換（Ctrl+F）', onClick: () => openFind() }),
        btn('', { icon: 'book2', ghost: true, title: 'プレビュー（読者の見え方で表示）', onClick: () => { syncBody(); NS.Preview.open({ chapterId: S.ch.id }); } }),
        btn('', { icon: 'dict', ghost: true, title: '辞書で調べる（選んだ語）', onClick: () => openDict() }),
        btn('', { icon: 'volume', ghost: true, title: '読み上げ（カーソルの位置から。耳で読み返す）', onClick: () => toggleSpeak() }),
        btn('', { icon: 'history', ghost: true, title: '版の保存と履歴', onClick: openHistory }),
        S.vBtn = btn('', { icon: 'vertical', ghost: true, title: '縦書きで書く（もう一度押すと横書き）', onClick: () => setVertical(!S.vertical) }),
        btn('', { icon: 'eye', ghost: true, title: '集中モード（本文だけを大きく表示。Esc で戻る）', onClick: () => setFocusMode(true) }),
        btn('', { icon: 'panel', ghost: true, title: '添削パネルを表示/隠す', onClick: () => togglePanel() })));

    S.findBar = h('div', { class: 'findbar', hidden: true });

    S.backdrop = h('div', { class: 'editor-backdrop', 'aria-hidden': 'true' });
    S.textarea = h('textarea', {
      class: 'editor-input', spellcheck: false, 'aria-label': '本文', placeholder: 'ここに本文を書きます。\n\n段落の頭は全角スペースで字下げ、会話は「」で囲みます。ルビは |漢字《かんじ》 、傍点は《《強調》》と書けます。',
    });
    S.textarea.value = S.ch.body;
    S.sheet = h('div', { class: 'editor-sheet' }, S.backdrop, S.textarea);
    S.scroll = h('div', { class: 'editor-scroll' }, S.sheet);
    S.issueBar = h('div', { class: 'issue-bar', hidden: true });
    S.status = h('div', { class: 'editor-status' });

    S.speakBar = h('div', { class: 'speak-bar', hidden: true, role: 'region', 'aria-label': '読み上げ' });
    S.focusBar = h('div', { class: 'focus-bar', hidden: true });
    // 道具の列のボタンは、押しても本文から離れない（離れるとキーボードが閉じて、また開き、画面が跳ねる）
    const keepFocus = (e) => { if (e.target.closest && e.target.closest('button')) e.preventDefault(); };
    toolbar.addEventListener('pointerdown', keepFocus);
    toolbar.addEventListener('mousedown', keepFocus);
    // 指摘の帯のボタン（［「頭が痛」にする］など）も同じ。スマートフォンで書きながら直しても、キーボードが閉じたり開いたりしない
    S.issueBar.addEventListener('pointerdown', keepFocus);
    S.issueBar.addEventListener('mousedown', keepFocus);
    const main = h('section', { class: 'editor-main' }, toolbar, S.findBar, S.scroll, S.speakBar, S.issueBar, S.status, S.focusBar);

    // パネル
    S.panelTabs = h('div', { class: 'tabs panel-tabs', role: 'tablist' });
    [['proof', '添削'], ['cons', '設定チェック'], ['ai', 'AI'], ['dict', '辞書'], ['ref', '資料'], ['stats', '統計']].forEach(([id, label]) => {
      S.panelTabs.appendChild(h('button', {
        type: 'button', role: 'tab', class: 'tab', dataset: { tab: id },
        onclick: () => { S.panelTab = id; PREF.panelTab = id; savePref(); renderPanel(); },
      }, label, h('span', { class: 'tab-badge', dataset: { badge: id } })));
    });
    S.panelBody = h('div', { class: 'panel-body' });
    const panel = h('aside', { class: 'side-panel', 'aria-label': '添削・チェック' },
      h('div', { class: 'pane-head' }, S.panelTabs,
        btn('', { icon: 'x', ghost: true, small: true, class: 'only-mobile', title: '閉じる', onClick: () => togglePanel(true) })),
      S.panelBody);

    layout.append(chapters, main, panel, h('div', { class: 'drawer-scrim', onclick: () => { toggleChapters(true); togglePanel(true); } }));
    view.appendChild(layout);

    // イベント
    S.textarea.addEventListener('input', onInput);
    // 書いている間は、打った行がキーボードの裏に入らないように見張る
    S.textarea.addEventListener('input', () => { if (S && S.layout.classList.contains('typing-body')) queueKeep(); });
    S.textarea.addEventListener('scroll', () => { S.backdrop.scrollTop = S.textarea.scrollTop; });
    // 波線を押した（クリックした）ときは、書いている間（スマートフォンでキーボードが出ている間）も、指摘の帯を出す。
    // 文字を打って印の上をカーソルが通るだけのときは出さない（打っている間に、帯が出たり消えたりしないように）
    S.textarea.addEventListener('click', () => { onCaret(); S.layout.classList.toggle('issue-tapped', S.active >= 0); });
    S.textarea.addEventListener('input', () => S.layout.classList.remove('issue-tapped'));
    S.textarea.addEventListener('keyup', (e) => { if (/Arrow|Home|End|Page|Shift/.test(e.key)) onCaret(); });
    S.textarea.addEventListener('select', updateSelHint);
    S.textarea.addEventListener('mouseup', () => setTimeout(updateSelHint, 0));
    S.onKey = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); App().saveNow().then(() => toast('保存しました')); }
      else if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); openFind(); }
      else if (e.key === 'Escape' && S.find.open && document.activeElement && S.findBar.contains(document.activeElement)) closeFind();
      else if (e.key === 'Escape' && document.documentElement.classList.contains('focus-writing') && !document.querySelector('.modal-overlay')) setFocusMode(false);
    };
    document.addEventListener('keydown', S.onKey);
    S.ro = new ResizeObserver(() => fitTextarea());
    S.ro.observe(S.sheet);

    S.textarea.addEventListener('input', typewriter);
    S.textarea.addEventListener('keyup', (e) => { if (/Arrow|Enter|Page/.test(e.key)) typewriter(); });
    // 画面のキーボード（js/keyboard.js）：書く画面では上の並びを変えない（on-write）。本文を書いている間は、キーボードの裏になる下の列だけをしまう
    document.documentElement.classList.add('on-write');
    S.onKbd = () => syncTyping();
    window.addEventListener('tsuzuri:keyboard', S.onKbd);
    S.textarea.addEventListener('focus', S.onKbd);
    S.textarea.addEventListener('blur', S.onKbd);
    S.textarea.addEventListener('blur', wrote);

    renderChapterList();
    renderStatus();
    // 隠れている添削パネル（スマホではふつう隠れている）は、開いたときに作る。話を切り替えるたびに、見えない一覧を作り直さない
    if (panelShown()) renderPanel();
    else { S.panelStale = true; renderBadges(); }
    // 下線の写し（renderBackdrop）と高さ合わせ（fitTextarea）は、すぐ後の runAnalysis（applyAnalysis）で、指摘の印ごと1回だけ行う
    // （ここでも行うと、話を開くたびに写しを2回作り、画面の組み立て（レイアウト）を余分に2回させてしまう）
    // 縦書きで書けるかの確かめ（画面を組み立て直させる）は、縦書きにするときだけ
    setVertical(!!PREF.vertical && supportsVertical(), true, true);
  }

  // ───── 縦書きで書く ─────
  let verticalOK = null;
  /** テキストエリアを縦書きにできるブラウザか（古いブラウザでは、下線の位置がずれるので使わない） */
  function supportsVertical() {
    if (verticalOK != null) return verticalOK;
    try {
      const t = document.createElement('textarea');
      t.cols = 20;
      t.rows = 2;
      t.style.cssText = 'writing-mode:vertical-rl;position:absolute;visibility:hidden;left:-9999px;top:0';
      document.body.appendChild(t);
      verticalOK = getComputedStyle(t).writingMode === 'vertical-rl' && t.offsetHeight > t.offsetWidth;
      t.remove();
    } catch (e) { verticalOK = false; }
    return verticalOK;
  }
  function setVertical(on, quiet, noFit) {
    if (on && !supportsVertical()) { toast('このブラウザでは縦書きで書けません。プレビューで縦書きを確かめてください', 'error'); on = false; }
    const caret = S.textarea.selectionStart;
    S.vertical = !!on;
    S.scroll.classList.toggle('vertical', S.vertical);
    S.layout.classList.toggle('writing-vertical', S.vertical);
    if (S.vBtn) { S.vBtn.setAttribute('aria-pressed', S.vertical ? 'true' : 'false'); S.vBtn.classList.toggle('active', S.vertical); }
    S.textarea.style.width = '';
    S.textarea.style.height = '';
    if (!quiet) { PREF.vertical = S.vertical; savePref(); }
    if (!noFit) fitTextarea();
    if (!quiet) {
      S.textarea.focus({ preventScroll: true });
      try { S.textarea.setSelectionRange(caret, caret); } catch (e) { /* 無視 */ }
      requestAnimationFrame(() => scrollToPos(caret));
    }
  }

  /** 本文の位置（文字の番号）の画面上の四角。下線用の写しの文字から測る（写しを作り直さない） */
  function caretRect(pos) {
    const walker = document.createTreeWalker(S.backdrop, NodeFilter.SHOW_TEXT);
    let acc = 0;
    let node;
    let last = null;
    while ((node = walker.nextNode())) {
      const len = node.nodeValue.length;
      // 区切りちょうどの位置は、後ろの文字で測る（段落の箱は改行で終わるので、前の文字で測ると前の行になる）
      if (pos < acc + len) {
        const r = document.createRange();
        const off = pos - acc;
        r.setStart(node, off);
        r.setEnd(node, off + 1);
        const rects = r.getClientRects();
        return rects.length ? rects[rects.length - 1] : r.getBoundingClientRect();
      }
      acc += len;
      last = node;
    }
    if (last && last.length) {
      const r = document.createRange();
      r.setStart(last, last.length - 1);
      r.setEnd(last, last.length);
      const rects = r.getClientRects();
      return rects.length ? rects[rects.length - 1] : r.getBoundingClientRect();
    }
    return last ? last.parentNode.getBoundingClientRect() : null;
  }
  /** その位置が見えるようにスクロールする（横書きは上から1/3、縦書きは右から1/3の所へ） */
  function scrollToPos(pos, frac) {
    const r = caretRect(pos);
    if (!r) return;
    const box = S.scroll.getBoundingClientRect();
    if (S.vertical) S.scroll.scrollLeft += r.right - (box.right - box.width * (frac != null ? frac : 1 / 3));
    else S.scroll.scrollTop += r.top - (box.top + box.height * (frac != null ? frac : 1 / 3));
  }

  // ───── 執筆スプリント（時間を決めて書く）─────
  // 画面を移っても続く（作品をまたいでは続けない）
  const SPRINT = { end: 0, start: 0, startChars: 0, mins: 0, goal: 0, timer: 0, projectId: '' };
  function writtenChars() {
    const p = P();
    if (!p) return 0;
    let n = 0;
    p.chapters.forEach((c) => { n += countOf(c, S && c.id === S.ch.id && S.textarea ? S.textarea.value : c.body); });
    return n;
  }
  function sprintChip() {
    const slot = h('span', { class: 'sprint-slot' });
    fillSprintSlot(slot);
    return slot;
  }
  function fillSprintSlot(slot) {
    clear(slot);
    if (!SPRINT.end) {
      const b = btn('スプリント', { small: true, ghost: true, icon: 'clock', title: '時間を決めて集中して書く（執筆スプリント）' });
      b.addEventListener('click', () => sprintMenu(b));
      slot.appendChild(b);
      return;
    }
    const left = Math.max(0, SPRINT.end - Date.now());
    const mm = Math.floor(left / 60000);
    const ss = Math.floor(left / 1000) % 60;
    const done = writtenChars() - SPRINT.startChars;
    const pct = SPRINT.goal ? Math.max(0, Math.min(100, Math.round(done / SPRINT.goal * 100))) : 0;
    slot.appendChild(h('button', { type: 'button', class: 'sprint-chip', title: 'スプリント中（クリックで終える）', onclick: () => endSprint(true) },
      icon('clock', 14), h('strong', null, `${mm}:${String(ss).padStart(2, '0')}`),
      h('span', null, `${done >= 0 ? '+' : ''}${UI.fmtNum(done)}字${SPRINT.goal ? ' / ' + UI.fmtNum(SPRINT.goal) : ''}`),
      SPRINT.goal ? h('span', { class: 'meter' }, h('span', { style: { width: pct + '%' } })) : null));
  }
  function tickSprint() {
    document.querySelectorAll('.sprint-slot').forEach(fillSprintSlot);
    if (SPRINT.end && Date.now() >= SPRINT.end) endSprint(false);
  }
  function sprintMenu(anchor) {
    let goal = Math.max(0, Math.round(+UI.lsGet('tsuzuri.sprintGoal', 0) || 0));
    const goalIn = h('input', { class: 'input input-num', type: 'number', min: 0, step: 100, value: goal || '', placeholder: 'なし', 'aria-label': '目標の文字数',
      oninput: (e) => { goal = Math.max(0, Math.round(+e.target.value || 0)); UI.lsSet('tsuzuri.sprintGoal', goal); } });
    const start = (mins) => {
      document.querySelectorAll('.popover').forEach((m) => m.remove());
      Object.assign(SPRINT, { start: Date.now(), end: Date.now() + mins * 60000, mins, goal, startChars: writtenChars(), projectId: P().id });
      clearInterval(SPRINT.timer);
      SPRINT.timer = setInterval(tickSprint, 1000);
      tickSprint();
      toast(`${mins}分のスプリントを始めました。時間になったら知らせます`);
      if (S) S.textarea.focus({ preventScroll: true });
    };
    const best = bestSprint();
    UI.popover(anchor, h('div', { class: 'sprint-menu' },
      h('div', { class: 'small muted' }, '時間を決めて、その間は書くことだけに集中します'),
      h('div', { class: 'chips' }, [10, 15, 25, 45, 60].map((m) => h('button', { type: 'button', class: 'chip', onclick: () => start(m) }, m + '分'))),
      h('label', { class: 'row small' }, '目標（なくても可）', goalIn, '字'),
      best ? h('div', { class: 'small muted' }, `これまでの最高：1時間あたり ${UI.fmtNum(best.rate)}字（${best.mins}分で${UI.fmtNum(best.chars)}字）`) : null));
  }
  // ブラウザに残した記録（壊れていても動くように、形を確かめてから使う）
  function sprintLog() {
    const v = UI.lsGet('tsuzuri.sprints', []);
    return Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && Number.isFinite(+x.chars) && Number.isFinite(+x.mins) && +x.mins > 0).map((x) => ({ at: +x.at || 0, mins: +x.mins, chars: +x.chars })) : [];
  }
  function bestSprint() {
    const list = sprintLog();
    let best = null;
    list.forEach((x) => { const rate = Math.round(x.chars / Math.max(1, x.mins) * 60); if (x.chars > 0 && (!best || rate > best.rate)) best = Object.assign({ rate }, x); });
    return best;
  }
  function chime() {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ac = new AC();
      [0, 0.18].forEach((t, i) => {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.type = 'sine';
        o.frequency.value = i ? 1046 : 784;
        g.gain.setValueAtTime(0.0001, ac.currentTime + t);
        g.gain.exponentialRampToValueAtTime(0.12, ac.currentTime + t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.9);
        o.connect(g).connect(ac.destination);
        o.start(ac.currentTime + t);
        o.stop(ac.currentTime + t + 1);
      });
      setTimeout(() => ac.close(), 1600);
    } catch (e) { /* 音が出せなくても続ける */ }
  }
  function endSprint(early) {
    if (!SPRINT.end) return;
    const p = P();
    const samePj = p && p.id === SPRINT.projectId;
    const chars = samePj ? writtenChars() - SPRINT.startChars : 0;
    const mins = early ? Math.max(1, Math.round((Date.now() - SPRINT.start) / 60000)) : SPRINT.mins;
    const goal = SPRINT.goal;
    clearInterval(SPRINT.timer);
    Object.assign(SPRINT, { end: 0, timer: 0 });
    tickSprint();
    if (early && mins < 2 && chars <= 0) { toast('スプリントをやめました'); return; }
    const prevBest = bestSprint();
    const list = sprintLog().concat([{ at: Date.now(), mins, chars }]).slice(-50);
    UI.lsSet('tsuzuri.sprints', list);
    const rate = Math.round(chars / Math.max(1, mins) * 60);
    if (!early) chime();
    const lines = [h('p', { class: 'sprint-result' }, h('strong', null, UI.fmtNum(Math.max(0, chars))), '字', h('span', { class: 'muted' }, `（${mins}分・1時間あたり ${UI.fmtNum(Math.max(0, rate))}字）`))];
    if (goal) lines.push(h('p', null, chars >= goal ? `目標の ${UI.fmtNum(goal)}字 を達成しました。` : `目標の ${UI.fmtNum(goal)}字 まで、あと ${UI.fmtNum(goal - chars)}字でした。`));
    if (prevBest && rate > prevBest.rate && chars > 0) lines.push(h('p', null, 'これまでで一番の速さです。'));
    UI.modal({ title: early ? 'スプリントを終えました' : 'スプリント終了', body: h('div', null, lines), actions: [{ label: '閉じる', primary: true }] });
  }

  // ───── 集中モード ─────
  let focusFull = false; // 集中モードが、全画面にしたか
  function setFocusMode(on) {
    const root = document.documentElement;
    if (!on) {
      if (!root.classList.contains('focus-writing')) return;
      root.classList.remove('focus-writing');
      if (S && S.focusBar) S.focusBar.hidden = true;
      if (S && S.panelStale && panelShown()) renderPanel();
      // 集中モードが全画面にしたときだけ、全画面をやめる（前から全画面だったとき・全画面で使う設定（js/immersive.js）のときは、そのまま）
      const mine = focusFull; focusFull = false;
      const keep = NS.Immersive && NS.Immersive.wanted();
      if (mine && !keep && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
      if (S) requestAnimationFrame(fitTextarea);
      return;
    }
    root.classList.add('focus-writing');
    S.focusStart = T.countChars(S.textarea.value);
    renderFocusBar();
    S.focusBar.hidden = false;
    try {
      if (document.documentElement.requestFullscreen && !NS.Shape.drawers() && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().then(() => { focusFull = root.classList.contains('focus-writing'); }).catch(() => {});
      }
    } catch (e) { /* 全画面にできなくても続ける */ }
    requestAnimationFrame(() => { fitTextarea(); S.textarea.focus({ preventScroll: true }); typewriter(true); });
  }
  function renderFocusBar() {
    if (!S || !S.focusBar) return;
    const now = T.countChars(S.textarea.value);
    const diff = now - (S.focusStart || 0);
    clear(S.focusBar);
    S.focusBar.append(
      h('span', { class: 'focus-count' }, h('strong', null, UI.fmtNum(now)), '字', diff ? h('span', { class: 'muted' }, `（${diff > 0 ? '+' : ''}${UI.fmtNum(diff)}）`) : null),
      sprintChip(),
      h('label', { class: 'check small', title: '書いている行を、いつも画面の同じ高さに保ちます' },
        h('input', { type: 'checkbox', checked: !!PREF.typewriter, onchange: (e) => { PREF.typewriter = e.target.checked; savePref(); typewriter(true); } }), 'タイプライター'),
      btn('戻る', { small: true, ghost: true, title: '集中モードを終える（Esc）', onClick: () => setFocusMode(false) }));
  }
  /** タイプライター：書いている行を画面の真ん中あたりに保つ（集中モードのとき） */
  function typewriter(force) {
    if (!S || !document.documentElement.classList.contains('focus-writing')) return;
    if (S.twRaf) cancelAnimationFrame(S.twRaf);
    S.twRaf = requestAnimationFrame(() => {
      S.twRaf = 0;
      if (!S) return;
      renderFocusBar();
      if (!PREF.typewriter && force !== true) return;
      if (!PREF.typewriter) return;
      // 写し（下線用）が新しい本文に追いつくのを待たずに、カーソル位置を測る
      if (S.bdText !== S.textarea.value) renderBackdrop();
      scrollToPos(S.textarea.selectionStart, S.vertical ? 0.5 : 0.45);
    });
  }

  // ───── 画面のキーボード（スマートフォン） ─────
  /** 本文を書いている間（キーボードが出ていて、本文にいる）：上の並びはそのままにして、キーボードの裏になる下の列だけをしまう */
  function syncTyping() {
    if (!S) return;
    const on = !!(NS.Keyboard && NS.Keyboard.isUp()) && document.activeElement === S.textarea;
    if (on === S.layout.classList.contains('typing-body')) return;
    S.layout.classList.toggle('typing-body', on);
    // 本文の見える所が狭くなったので、カーソルのある行を見える所へ
    if (on) requestAnimationFrame(() => requestAnimationFrame(keepCaret));
  }
  let keepRaf = 0;
  function queueKeep() { if (!keepRaf) keepRaf = requestAnimationFrame(() => { keepRaf = 0; keepCaret(); }); }
  /** カーソルのある行が、本文の見える所（キーボードの上）から外れていたら、見える所へ動かす */
  function keepCaret() {
    if (!S || document.activeElement !== S.textarea) return;
    if (S.bdText !== S.textarea.value) renderBackdrop();
    const r = caretRect(S.textarea.selectionEnd);
    if (!r) return;
    const box = S.scroll.getBoundingClientRect();
    // 全画面では、キーボードの上の端が実際より下に伝わる端末がある（本文の下の端が少し隠れる）ので、カーソルを少し上に保つ
    const pad = document.documentElement.classList.contains('is-immersive') ? 56 : 8;
    if (S.vertical) {
      if (r.left < box.left + 8 || r.right > box.right - 8) scrollToPos(S.textarea.selectionEnd, 0.5);
    } else if (r.top < box.top + 8) {
      scrollToPos(S.textarea.selectionEnd, 0.3);
    } else if (r.bottom > box.bottom - pad) {
      // 下へはみ出したら、はみ出した分だけ送る（大きく跳ばさない）
      S.scroll.scrollTop += r.bottom - (box.bottom - pad) + 4;
    }
  }

  function tbtn(label, title, fn) {
    return h('button', { type: 'button', class: 'btn btn-ghost btn-text', title, 'aria-label': title, onclick: fn }, label);
  }

  function toggleChapters(forceHide) {
    S.hideChapters = forceHide === true ? true : !S.hideChapters;
    S.layout.classList.toggle('hide-chapters', S.hideChapters);
    if (NS.Shape.drawers()) {
      if (!S.hideChapters) { S.hidePanel = true; S.layout.classList.add('hide-panel'); }
    } else { PREF.hideChapters = S.hideChapters; savePref(); }
  }
  /** 指で操作する機器か（css の (pointer: coarse) と同じ） */
  const coarse = () => typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;

  function togglePanel(forceHide) {
    S.hidePanel = forceHide === true ? true : !S.hidePanel;
    S.layout.classList.toggle('hide-panel', S.hidePanel);
    if (S.panelStale && panelShown()) renderPanel();
    if (NS.Shape.drawers()) {
      if (!S.hidePanel) { S.hideChapters = true; S.layout.classList.add('hide-chapters'); }
    } else { PREF.hidePanel = S.hidePanel; savePref(); }
  }

  // テキストエリアの高さを本文に合わせる（スクロールは外側の .editor-scroll が担当）
  function fitTextarea() {
    if (!S) return;
    if (S.vertical) {
      // 縦書き：高さは画面に合わせ、行が増えると左へ伸びる
      S.textarea.style.height = '';
      S.textarea.style.width = S.backdrop.offsetWidth + 'px';
      if (S.textarea.scrollWidth > S.textarea.clientWidth + 2) S.textarea.style.width = S.textarea.scrollWidth + 'px';
      return;
    }
    S.textarea.style.width = '';
    S.textarea.style.height = S.backdrop.offsetHeight + 'px';
    if (S.textarea.scrollHeight > S.textarea.clientHeight + 2) S.textarea.style.height = S.textarea.scrollHeight + 'px';
  }

  // ───── 話の一覧 ─────
  function renderChapterList() {
    const p = P();
    clear(S.chapterList);
    let total = 0;
    p.chapters.forEach((c, i) => {
      const n = countOf(c, c.id === S.ch.id && S.textarea ? S.textarea.value : c.body);
      total += n;
      const more = btn('', { icon: 'more', ghost: true, small: true, title: 'その他の操作' });
      more.addEventListener('click', (e) => { e.stopPropagation(); chapterMenu(more, c, i); });
      const li = h('li', {
        class: 'chapter-item' + (c.id === S.ch.id ? ' active' : ''), draggable: true, tabindex: 0,
        onclick: () => switchChapter(c.id),
        onkeydown: (e) => { if (e.key === 'Enter') switchChapter(c.id); },
        ondblclick: () => renameChapter(c),
      },
      h('span', { class: 'chapter-no' }, String(i + 1)),
      h('span', { class: 'chapter-name' }, c.title || '無題'),
      h('span', { class: 'chapter-count' }, UI.fmtNum(n)),
      more);
      li.addEventListener('dragstart', (e) => { e.dataTransfer.setData('text/plain', c.id); li.classList.add('dragging'); });
      li.addEventListener('dragend', () => li.classList.remove('dragging'));
      li.addEventListener('dragover', (e) => { e.preventDefault(); li.classList.add('drop-target'); });
      li.addEventListener('dragleave', () => li.classList.remove('drop-target'));
      li.addEventListener('drop', (e) => {
        e.preventDefault();
        li.classList.remove('drop-target');
        const id = e.dataTransfer.getData('text/plain');
        const from = p.chapters.findIndex((x) => x.id === id);
        if (from < 0 || from === i) return;
        const [moved] = p.chapters.splice(from, 1);
        p.chapters.splice(i, 0, moved);
        App().touch();
        renderChapterList();
        runAnalysis(true);
      });
      S.chapterList.appendChild(li);
    });
    clear(S.chapterTotal);
    S.chapterTotal.append(`全${p.chapters.length}話・${UI.fmtNum(total)}字`);
    if (p.trash && p.trash.length) S.chapterTotal.appendChild(h('button', { type: 'button', class: 'trash-link', onclick: openTrash }, `ごみ箱（${p.trash.length}）`));
  }

  function chapterMenu(anchor, c, i) {
    const p = P();
    UI.menu(anchor, [
      { label: '名前を変更', icon: 'pen', onClick: () => renameChapter(c) },
      { label: '上へ移動', icon: 'up', onClick: () => moveChapter(i, -1) },
      { label: '下へ移動', icon: 'down', onClick: () => moveChapter(i, 1) },
      { label: '複製', icon: 'copy', onClick: () => {
        syncBody();
        const copy = NS.Store.newChapter(c.title + '（複製）', c.body);
        copy.memo = c.memo;
        p.chapters.splice(i + 1, 0, copy);
        App().touch();
        renderChapterList();
      } },
      { label: 'テキストで書き出す', icon: 'download', onClick: () => { syncBody(); UI.download(UI.safeFilename(c.title) + '.txt', c.title + '\n\n' + c.body); } },
      { label: '投稿サイト用に書き出す', icon: 'upload', onClick: () => { syncBody(); NS.PublishDialog.open({ chapterId: c.id }); } },
      null,
      { label: '削除（ごみ箱へ）', icon: 'trash', danger: true, onClick: () => {
        if (p.chapters.length <= 1) { toast('最後の話は削除できません'); return; }
        syncBody();
        p.chapters.splice(i, 1);
        p.trash = (p.trash || []).concat([{ at: Date.now(), pos: i, chapter: c }]).slice(-30);
        App().touch();
        if (c.id === S.ch.id) App().navigate('write', { id: p.chapters[Math.max(0, i - 1)].id });
        else renderChapterList();
        toast(`「${c.title}」をごみ箱に移しました`, null, { label: '元に戻す', onClick: () => restoreChapter(c.id) });
      } },
    ]);
  }

  /** ごみ箱から話を戻す（消したときの位置へ） */
  function restoreChapter(id) {
    const p = P();
    const k = (p.trash || []).findIndex((t) => t.chapter.id === id);
    if (k < 0) return;
    const t = p.trash.splice(k, 1)[0];
    const ch = t.chapter;
    if (p.chapters.some((x) => x.id === ch.id)) ch.id = UI.uid('ch');
    p.chapters.splice(Math.min(t.pos, p.chapters.length), 0, ch);
    App().touch();
    App().navigate('write', { id: ch.id });
    toast(`「${ch.title}」を戻しました`);
  }
  function openTrash() {
    const p = P();
    const list = h('div', { class: 'trash-list' });
    let closeFn = null;
    const render = () => {
      clear(list);
      const items = (p.trash || []).slice().reverse();
      if (!items.length) { list.appendChild(h('p', { class: 'muted' }, 'ごみ箱は空です。')); return; }
      items.forEach((t) => {
        const left = Math.max(0, NS.Store.TRASH_DAYS - Math.floor((Date.now() - t.at) / 86400000));
        list.appendChild(h('div', { class: 'trash-row' },
          h('div', null, h('strong', null, t.chapter.title || '無題'),
            h('span', { class: 'small muted' }, `${UI.fmtNum(countOf(t.chapter))}字・${UI.relTime(t.at)}に削除・あと${left}日で完全に消えます`)),
          btn('戻す', { small: true, onClick: () => { if (closeFn) closeFn(); restoreChapter(t.chapter.id); } }),
          btn('', { icon: 'trash', small: true, ghost: true, title: '完全に削除', onClick: async () => {
            if (!(await UI.confirm(`「${t.chapter.title}」を完全に削除します。元に戻せません。`, { danger: true, okLabel: '完全に削除' }))) return;
            p.trash = p.trash.filter((x) => x !== t);
            App().touch();
            render();
            renderChapterList();
          } })));
      });
    };
    render();
    closeFn = UI.modal({ title: 'ごみ箱（消した話）', body: h('div', { class: 'stack' }, h('p', { class: 'small muted' }, `消した話は ${NS.Store.TRASH_DAYS}日間ここに残り、元の位置に戻せます。`), list), actions: [{ label: '閉じる', primary: true }] });
  }

  function moveChapter(i, d) {
    const p = P();
    const j = i + d;
    if (j < 0 || j >= p.chapters.length) return;
    const [c] = p.chapters.splice(i, 1);
    p.chapters.splice(j, 0, c);
    App().touch();
    renderChapterList();
    runAnalysis(true);
  }

  async function renameChapter(c) {
    const t = await UI.prompt('話のタイトル', c.title);
    if (t == null) return;
    c.title = t;
    if (c.id === S.ch.id) S.titleInput.value = t;
    App().touch();
    renderChapterList();
  }

  function addChapter() {
    const p = P();
    syncBody();
    const c = NS.Store.newChapter('第' + T.toKanjiNumber(p.chapters.length + 1) + '話');
    const idx = p.chapters.findIndex((x) => x.id === S.ch.id);
    p.chapters.splice(idx + 1, 0, c);
    App().touch();
    App().navigate('write', { id: c.id });
  }

  function switchChapter(id) {
    if (S && id === S.ch.id) { if (NS.Shape.drawers()) toggleChapters(true); return; }
    syncBody();
    App().navigate('write', { id });
  }

  function syncBody() {
    if (!S) return;
    if (S.ch.body !== S.textarea.value) {
      S.ch.body = S.textarea.value;
      S.ch.updatedAt = Date.now();
      App().touch();
    }
  }

  // ───── 読み上げ（耳で読み返す） ─────
  // 台詞は人物ごとの声、地の文は落ち着いた声で読みます。声の作り方は js/voice.js
  /** 読み上げ用の文：ルビは読みで、傍点・記号は外す */
  function speakableText(t) {
    return NS.Publish.tokenize(t).map((x) => (x.type === 'ruby' ? x.reading : x.text)).join('')
      .replace(/[―─—]{2,}/g, '、').replace(/[|｜]/g, '').trim();
  }

  /** 端末に入っている日本語の声（無ければ、端末の標準の声） */
  function jaVoices() {
    const all = window.speechSynthesis.getVoices() || [];
    const ja = all.filter((v) => /^ja/i.test(v.lang));
    return ja.length ? ja : all.slice(0, 1);
  }

  function pickVoice() {
    const ja = jaVoices();
    if (PREF.speakVoice) {
      const v = ja.find((x) => x.name === PREF.speakVoice);
      if (v) return v;
    }
    return ja.find((v) => v.localService) || ja[0] || null;
  }

  /** 今の作品の人物（設定資料の「人物」） */
  function castPeople() {
    return P().entries.filter((e) => e && e.type === 'character' && e.name);
  }
  /** 人物ごとの声の割りあて */
  function castNow() {
    const people = castPeople().map((e) => ({ id: e.id, name: e.name, gender: (e.fields || {}).gender, age: (e.fields || {}).age }));
    return NS.Voice.cast(people, jaVoices(), PREF.speakPick || {});
  }
  /** 人物ごとの声で読むか（最初はオン。人物が1人もいない作品では、ひとつの声で読む） */
  const castOn = () => PREF.speakCast !== false && !!NS.Voice && castPeople().length > 0;

  // ───── AI の声（人間らしい声。js/voiceai.js。約1GB を、押したときだけ読み込む） ─────
  /** いま AI の声で読めるか（読み込みが終わっていて、オンのとき） */
  const aiOn = () => !!(PREF.speakAi && NS.VoiceAI && NS.VoiceAI.step === 'ready' && NS.VoiceAI.voices.length);
  /** AI の声の、人物ごとの割りあて */
  function aiCast() {
    if (!NS.VoiceAI) return null;
    const people = castPeople().map((e) => ({ id: e.id, name: e.name, gender: (e.fields || {}).gender, age: (e.fields || {}).age }));
    if (!PREF.speakAiPick || typeof PREF.speakAiPick !== 'object') PREF.speakAiPick = {};
    return NS.VoiceAI.assign(people, NS.VoiceAI.voices, PREF.speakAiPick);
  }
  /** 今の声を止める・再開する（AI の声でも、端末の声でも） */
  function speakPause(sp) {
    if (sp && sp.ai && sp.audio) { try { sp.audio.pause(); } catch (e) { /* 何もしない */ } return; }
    try { window.speechSynthesis.pause(); } catch (e) { /* 何もしない */ }
  }
  function speakResume(sp) {
    if (sp && sp.ai && sp.audio) { const go = sp.audio.play(); if (go && go.catch) go.catch(() => { /* 何もしない */ }); return; }
    try { window.speechSynthesis.resume(); } catch (e) { /* 何もしない */ }
  }

  // 話し手を直した分は、この端末に覚えておく（作品ID｜話ID｜台詞の印 → { i: 人物ID, at: 直した時刻 }）
  const fixStore = () => {
    if (!PREF.speakFix || typeof PREF.speakFix !== 'object') PREF.speakFix = {};
    return PREF.speakFix;
  };
  const fixHead = () => P().id + '|' + S.ch.id + '|';
  /** 今の話の分だけ取り出す（台詞の印 → 人物ID。''＝分からない、にした分） */
  function fixesNow() {
    const out = {};
    const head = fixHead();
    const st = fixStore();
    Object.keys(st).forEach((k) => { if (k.indexOf(head) === 0 && st[k]) out[k.slice(head.length)] = String(st[k].i || ''); });
    return out;
  }
  function rememberFix(key, entryId) {
    const st = fixStore();
    st[fixHead() + key] = { i: entryId || '', at: Date.now() };
    const keys = Object.keys(st);
    if (keys.length > 400) {
      keys.sort((a, b) => ((st[a] || {}).at || 0) - ((st[b] || {}).at || 0)).slice(0, keys.length - 400).forEach((k) => { delete st[k]; });
    }
    savePref();
  }

  function toggleSpeak() {
    if (S.speak) stopSpeak();
    else startSpeak();
  }

  /** 読み上げる区切りを作る（人物ごとの声のときは台詞と地の文に分け、そうでなければ文ごと） */
  function speakPlan(text, from, to) {
    const a = T.analyze(text);
    const segs = castOn()
      ? NS.Voice.plan(text, a, P().entries, fixesNow())
      : a.sentences.map((s) => ({ start: s.start, end: s.end, kind: 'narr', who: null, sure: 1, key: '' }));
    return segs.filter((s) => s.end > from && s.start < to);
  }

  function startSpeak(at) {
    if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance !== 'function') {
      toast('このブラウザは読み上げに対応していません', 'error');
      return;
    }
    const text = S.textarea.value;
    let from = S.textarea.selectionStart === text.length ? 0 : S.textarea.selectionStart;
    let to = S.textarea.selectionEnd > S.textarea.selectionStart ? S.textarea.selectionEnd : text.length;
    if (at != null) { from = at; to = text.length; }
    const list = speakPlan(text, from, to);
    if (!list.length) { toast('読み上げる文がありません'); return; }
    window.speechSynthesis.cancel();
    S.speak = { list, i: 0, paused: false, cur: null, cast: castOn() ? castNow() : null, ai: aiOn() ? aiCast() : null, audio: null, making: false };
    renderSpeakBar();
    speakNext();
  }

  /** 今の場所から読み直す（声の割りあてや話し手を直したあと） */
  function respeak(at) {
    const sp = S.speak;
    const pos = at != null ? at : (sp && sp.list[Math.min(sp.i, sp.list.length - 1)] || {}).start;
    stopSpeak(true);
    if (pos == null) return;
    startSpeak(pos);
  }

  function speakNext() {
    const sp = S && S.speak;
    if (!sp) return;
    if (sp.i >= sp.list.length) { stopSpeak(); toast('読み上げが終わりました'); return; }
    const s = sp.list[sp.i];
    sp.cur = { start: s.start, end: s.end };
    renderBackdrop();
    renderSpeakBar();
    const mk = S.backdrop.querySelector('.mk-speak');
    if (mk) {
      const r = mk.getBoundingClientRect();
      const box = S.scroll.getBoundingClientRect();
      if (S.vertical) { if (r.left < box.left + 40 || r.right > box.right - 40) S.scroll.scrollLeft += r.right - (box.right - box.width / 3); }
      else if (r.top < box.top + 40 || r.bottom > box.bottom - 40) S.scroll.scrollTop += r.top - box.top - box.height / 3;
    }
    const say = speakableText(S.textarea.value.slice(s.start, s.end));
    if (!/[^\s　…・「」『』（）()、。！？!?]/.test(say)) { sp.i++; speakNext(); return; }
    if (sp.ai) { speakAi(sp, s, say); return; }
    const u = new window.SpeechSynthesisUtterance(say);
    u.lang = 'ja-JP';
    const base = PREF.speakRate || 1;
    const v = sp.cast ? NS.Voice.voiceFor(s, sp.cast) : null;
    u.rate = Math.min(3, Math.max(0.3, base * ((v && v.rate) || 1)));
    if (v && Number.isFinite(v.pitch)) u.pitch = v.pitch;
    const vo = v && v.voice ? jaVoices().find((x) => x.name === v.voice) : null;
    const use = vo || pickVoice();
    if (use) u.voice = use;
    const token = {};
    sp.token = token;
    u.onend = () => { if (S && S.speak === sp && sp.token === token) { sp.i++; speakNext(); } };
    u.onerror = (e) => {
      if (!S || S.speak !== sp || sp.token !== token) return;
      if (e && (e.error === 'interrupted' || e.error === 'canceled')) return;
      stopSpeak();
      toast('読み上げできませんでした' + (e && e.error ? '（' + e.error + '）' : ''), 'error');
    };
    window.speechSynthesis.speak(u);
  }

  /**
   * AI の声で、1つ読む。音を作ってから鳴らす（最初の1文は、数秒かかることがある）。
   * 作れなかったときは、その読み上げの間だけ、端末の声に戻す。
   */
  function speakAi(sp, s, say) {
    const V = NS.VoiceAI;
    const v = (sp.cast ? V.voiceFor(s, sp.ai) : sp.ai.narration) || {};
    const token = {};
    sp.token = token;
    sp.making = true;
    sp.audio = null;
    renderSpeakBar();
    V.say(say, v.id).then((url) => {
      if (!S || S.speak !== sp || sp.token !== token) return;
      sp.making = false;
      const audio = new Audio(url);
      audio.playbackRate = Math.min(3, Math.max(0.5, PREF.speakRate || 1));
      sp.audio = audio;
      const go2next = () => { if (S && S.speak === sp && sp.token === token) { sp.i++; speakNext(); } };
      audio.onended = go2next;
      audio.onerror = go2next;
      renderSpeakBar();
      const go = audio.play();
      if (go && go.catch) go.catch(() => { /* 鳴らせないときは、次へ */ });
      aiPrefetch(sp);
    }).catch((e) => {
      if (!S || S.speak !== sp || sp.token !== token) return;
      sp.making = false;
      sp.ai = null;
      toast('AI の声で読めませんでした（' + V.jp(e) + '）。端末の声で読みます。', 'error');
      speakNext();
    });
  }

  /** 次の区切りの音を、鳴らしている間に作っておく（待ち時間を短くする） */
  function aiPrefetch(sp) {
    const nx = sp.list[sp.i + 1];
    if (!nx || !sp.ai || !NS.VoiceAI) return;
    const say = speakableText(S.textarea.value.slice(nx.start, nx.end));
    if (!/[^\s　…・「」『』（）()、。！？!?]/.test(say)) return;
    const v = (sp.cast ? NS.VoiceAI.voiceFor(nx, sp.ai) : sp.ai.narration) || {};
    NS.VoiceAI.say(say, v.id).catch(() => { /* あとで作り直す */ });
  }

  function stopSpeak(silent) {
    if (!S || !S.speak) return;
    const au = S.speak.audio;
    S.speak = null;
    if (au) { try { au.onended = null; au.onerror = null; au.pause(); } catch (e) { /* 何もしない */ } }
    try { window.speechSynthesis.cancel(); } catch (e) { /* 何もしない */ }
    if (silent) return;
    renderBackdrop();
    renderSpeakBar();
  }

  /** 今読んでいる台詞の、話し手の名前（予想のときは「たぶん」を付ける） */
  function speakWho(sp, s) {
    if (!sp.cast || !s) return '';
    if (s.kind !== 'line') return '地の文';
    const name = s.who && sp.cast[s.who] ? sp.cast[s.who].name : '';
    if (!name) return 'だれの台詞か分からないとき';
    return name + (s.sure >= 2 ? '' : s.sure >= 1 ? '' : '（たぶん）');
  }

  /** 話し手を直す（この台詞だけ。選んだ人で読み直す） */
  function fixSpeaker() {
    const sp = S && S.speak;
    if (!sp) return;
    const s = sp.list[Math.min(sp.i, sp.list.length - 1)];
    if (!s || s.kind !== 'line' || !s.key) { toast('台詞を読んでいるときに押してください'); return; }
    const was = sp.paused;
    if (!was) { speakPause(sp); sp.paused = true; renderSpeakBar(); }
    const line = S.textarea.value.slice(s.start, s.end).slice(0, 40);
    let closeFn = null;
    const choose = (id) => {
      rememberFix(s.key, id);
      if (closeFn) closeFn();
      respeak(s.start);
    };
    const chips = h('div', { class: 'chips' }, castPeople().map((e) => btn(e.name, {
      small: true, ghost: s.who !== e.id, onClick: () => choose(e.id),
    })).concat([btn('分からない（共通の声）', { small: true, ghost: !!s.who, onClick: () => choose('') })]));
    closeFn = UI.modal({
      title: 'この台詞を話している人',
      body: h('div', { class: 'stack' },
        h('p', { class: 'speak-line' }, line),
        h('p', { class: 'small muted' }, '選んだ人の声で、この台詞から読み直します。直した分は、この端末に覚えておきます（作品には書き込みません）。'),
        chips),
      actions: [{ label: 'やめる', onClick: () => { if (!was && S && S.speak) { speakResume(S.speak); S.speak.paused = false; renderSpeakBar(); } } }],
    });
  }

  /**
   * この端末に入っている日本語の声の数を、そのまま伝える。
   * 1つしかない端末では、声色（声そのもの）は変えられず、高さと速さだけの違いになる。
   * それを隠さずに書き、声を足す場所も案内する（名前は端末ごとにちがうので、断定しない）。
   */
  function voiceCount(list) {
    if (!list || !list.length) return null;
    const names = list.map((v) => v.name).filter(Boolean).join('、');
    if (list.length === 1) {
      return h('div', { class: 'card small' },
        h('p', null, `この端末に入っている日本語の声は、1つだけです（${names}）。`),
        h('p', null, '声そのもの（声色）は取りかえられないので、人物のちがいは「高さ」と「速さ」だけになります。'),
        h('p', null, '端末の設定の「音声読み上げ」（「テキスト読み上げ」などの名前のこともあります）で日本語の声を足すと、人物ごとに別の声で読めるようになります。置き場所の名前は、端末によってちがいます。'));
    }
    return h('p', { class: 'small muted' }, `この端末に入っている日本語の声は、${list.length}つです（${names}）。人物ごとに、別の声を選べます。`);
  }

  /** 声の割りあてを見る・変える（AI の声と、端末の声） */
  function openVoiceSet() {
    const V = NS.VoiceAI;
    const list = jaVoices();
    const pick = PREF.speakPick && typeof PREF.speakPick === 'object' ? PREF.speakPick : (PREF.speakPick = {});
    const aiPick = () => {
      if (!PREF.speakAiPick || typeof PREF.speakAiPick !== 'object') PREF.speakAiPick = {};
      return PREF.speakAiPick;
    };
    const box = h('div', { class: 'stack-sm' });
    const rows = h('div', { class: 'voice-rows' });
    /** 端末の声の見本 */
    const test = (id) => {
      const v = (castNow())[id];
      if (!v) return;
      try { window.speechSynthesis.cancel(); } catch (e) { /* 何もしない */ }
      const name = id === 'narration' ? '地の文は、この声で読みます。' : id === 'unknown' ? 'だれの台詞か分からないときは、この声です。' : 'こんにちは。' + v.name + 'です。';
      const u = new window.SpeechSynthesisUtterance(name);
      u.lang = 'ja-JP';
      u.rate = Math.min(3, Math.max(0.3, (PREF.speakRate || 1) * (v.rate || 1)));
      if (Number.isFinite(v.pitch)) u.pitch = v.pitch;
      const vo = v.voice ? list.find((x) => x.name === v.voice) : null;
      const use = vo || pickVoice();
      if (use) u.voice = use;
      window.speechSynthesis.speak(u);
    };
    /** AI の声の見本（短い文を、その声で鳴らす） */
    let playing = null;
    const testAi = (voice, el) => {
      if (!voice || !V) return;
      if (playing) { try { playing.pause(); } catch (e) { /* 何もしない */ } }
      if (el) el.textContent = '作っています…';
      V.say(V.SAMPLE, voice.id).then((url) => {
        if (el) el.textContent = '見本';
        playing = new Audio(url);
        const go = playing.play();
        if (go && go.catch) go.catch(() => { /* 何もしない */ });
      }).catch((e) => {
        if (el) el.textContent = '見本';
        toast('見本を作れませんでした（' + V.jp(e) + '）', 'error');
      });
    };

    /** AI の声を読み込む（押したときだけ。約1GB） */
    const loadAi = async (prog) => {
      const ok = await UI.confirm(
        'この端末に、読み上げの AI（' + V.SIZE + '）を読み込みます。Wi-Fi をおすすめします。\n'
        + '2回目からは、読み込み直しません。読み上げは、すべてこの端末の中で行います（本文はどこにも送りません）。',
        { okLabel: '読み込む', title: 'AI の声を読み込む' });
      if (!ok) return;
      const fmt = (n) => (n >= 1073741824 ? (n / 1073741824).toFixed(2) + 'GB' : Math.round(n / 1048576) + 'MB');
      const t0 = Date.now();
      if (prog) prog.textContent = '受け取っています…';
      try {
        await V.load((p) => {
          if (!prog) return;
          const pct = p.total ? Math.min(100, Math.round(p.loaded / p.total * 100)) : 0;
          prog.textContent = pct + '%（' + fmt(p.loaded) + ' / ' + fmt(p.total) + '）　'
            + Math.round((Date.now() - t0) / 1000) + '秒';
        });
        PREF.speakAi = true;
        savePref();
        draw();
        if (S && S.speak) respeak();
        toast('AI の声を読み込みました');
      } catch (e) {
        draw();
      }
    };

    /** AI の声の案内（使えるか・読み込むか・使うか） */
    const drawBox = () => {
      clear(box);
      if (!V) return;
      const why = V.whyNot();
      if (why) {
        box.appendChild(h('div', { class: 'card small' },
          h('p', null, 'AI の声（人間らしい声）は、この端末では使えません。'),
          h('p', { class: 'muted' }, why),
          h('p', { class: 'muted' }, 'この端末に入っている声で読み上げます。')));
        return;
      }
      if (V.step === 'ready') {
        const on = !!PREF.speakAi;
        const sw = btn(on ? 'AI の声で読む' : '端末の声で読む', {
          small: true, ghost: !on,
          title: on ? 'いまは AI の声です。押すと、端末の声に戻します' : 'いまは端末の声です。押すと、AI の声で読みます',
          onClick: () => { PREF.speakAi = !on; savePref(); draw(); if (S && S.speak) respeak(); },
        });
        sw.setAttribute('aria-pressed', on ? 'true' : 'false');
        box.appendChild(h('div', { class: 'card small' },
          h('p', null, 'AI の声は、読み込み済みです（' + V.voices.length + 'つ）。'),
          h('p', { class: 'muted' }, '声は、この AI に最初から入っているものです。実在の人の声は入れていません。'),
          sw));
        return;
      }
      const prog = h('p', { class: 'muted' }, V.step === 'error' ? V.error : '');
      const go = btn(V.step === 'error' ? 'もう一度ためす' : 'AI の声を読み込む', {
        title: 'AI の本体（' + V.SIZE + '）を、この端末に読み込みます',
        small: true, onClick: () => { drawBox(); loadAi(prog); },
      });
      if (V.step === 'loading') { go.disabled = true; go.textContent = '読み込んでいます…'; }
      box.appendChild(h('div', { class: 'card small' },
        h('p', null, 'AI の声（人間らしい声）で読むこともできます。'),
        h('p', { class: 'muted' }, '押すと、この端末に AI の本体（' + V.SIZE + '）を読み込みます。Wi-Fi をおすすめします。2回目からは、読み込み直しません。'),
        h('p', { class: 'muted' }, '読み上げは、すべてこの端末の中で行います。本文はどこにも送りません。'),
        go, prog));
    };

    /** 人物ごとの行（AI の声のときは、声そのものを選ぶ） */
    const draw = () => {
      drawBox();
      clear(rows);
      const people = castPeople().map((e) => [e.id, e.name]).concat([['narration', '地の文'], ['unknown', 'だれの台詞か分からないとき']]);
      if (V && V.step === 'ready' && PREF.speakAi) {
        const C = aiCast() || {};
        const picks = aiPick();
        people.forEach(([id, label]) => {
          const v = C[id] || {};
          const sel = h('select', {
            class: 'input', 'aria-label': label + 'の声',
            onchange: (e) => {
              picks[id] = e.target.value;
              savePref();
              draw();
              if (S && S.speak) respeak();
            },
          }, V.voices.map((x) => h('option', { value: x.id, selected: x.id === v.id }, x.name + '（' + x.note + '）')));
          const label2 = h('span', null, '見本');
          rows.appendChild(h('div', { class: 'voice-row' },
            h('span', { class: 'voice-name' }, label),
            h('label', { class: 'small' }, '声', sel),
            btn(label2, { small: true, ghost: true, onClick: () => testAi(C[id], label2) }),
            picks[id] ? btn('自動に戻す', { small: true, ghost: true, onClick: () => { delete picks[id]; savePref(); draw(); if (S && S.speak) respeak(); } }) : null));
        });
        return;
      }
      const C2 = castNow();
      people.forEach(([id, label]) => {
        const v = C2[id] || {};
        const own = pick[id] || {};
        const sel = (key, opts, now) => h('select', {
          class: 'input', 'aria-label': label + 'の' + (key === 'pitch' ? '声の高さ' : key === 'rate' ? '読む速さ' : '声'),
          onchange: (e) => {
            pick[id] = Object.assign({}, pick[id]);
            if (key === 'voice') pick[id].voice = e.target.value;
            else pick[id][key] = +e.target.value;
            savePref();
            draw();
            if (S && S.speak) respeak();
          },
        }, opts.map(([val, text]) => h('option', { value: val, selected: String(now) === String(val) }, text)));
        rows.appendChild(h('div', { class: 'voice-row' },
          h('span', { class: 'voice-name' }, label),
          h('label', { class: 'small' }, '高さ', sel('pitch', [[0.7, 'とても低い'], [0.85, '低い'], [1, 'ふつう'], [1.15, '高い'], [1.3, 'とても高い']], v.pitch)),
          h('label', { class: 'small' }, '速さ', sel('rate', [[0.9, 'ゆっくり'], [0.95, '少しゆっくり'], [1, 'ふつう'], [1.05, '少し速い'], [1.1, '速い']], v.rate)),
          list.length > 1 ? h('label', { class: 'small' }, '声', sel('voice', list.map((x) => [x.name, x.name]), v.voice)) : null,
          btn('ためす', { small: true, ghost: true, onClick: () => test(id) }),
          own.pitch != null || own.rate != null || own.voice ? btn('自動に戻す', { small: true, ghost: true, onClick: () => { delete pick[id]; savePref(); draw(); if (S && S.speak) respeak(); } }) : null));
      });
    };
    draw();
    // 画面の部品（GPU）が使えるかを、受け取る前に確かめる（分かったら、案内を書き直す）
    if (V && V.usable() && V.step !== 'ready') V.check().then((why) => { if (why) drawBox(); });
    UI.modal({
      title: '声の割りあて',
      wide: true,
      body: h('div', { class: 'stack' },
        h('p', { class: 'small muted' }, '台詞は人物ごとの声、地の文は落ち着いた声で読みます。'),
        h('p', { class: 'small muted' }, '性別と年齢を設定資料に書いておくと、女性は女性の声・男性は男性の声に、自動で割りあてます。あとから選び直せます。'),
        box,
        (!V || V.step !== 'ready' || !PREF.speakAi) ? voiceCount(list) : null,
        (!V || V.step !== 'ready' || !PREF.speakAi) && !list.length ? h('p', { class: 'small' }, 'この端末には日本語の声が見つかりません。端末の設定で日本語の音声を入れると、人物ごとに声を変えられます。') : null,
        rows),
      actions: [{ label: '閉じる', primary: true }],
    });
  }

  function renderSpeakBar() {
    const bar = S.speakBar;
    clear(bar);
    const sp = S.speak;
    bar.hidden = !sp;
    if (!sp) return;
    const rate = h('select', {
      class: 'input', 'aria-label': '読み上げの速さ',
      onchange: (e) => { PREF.speakRate = +e.target.value; savePref(); if (sp.audio) sp.audio.playbackRate = Math.min(3, Math.max(0.5, PREF.speakRate || 1)); },
    }, [0.8, 1, 1.2, 1.5, 2].map((r) => h('option', { value: r, selected: (PREF.speakRate || 1) === r }, `${r}倍`)));
    const voices = jaVoices();
    const voiceSel = !sp.cast && voices.length > 1 ? h('select', {
      class: 'input', 'aria-label': '声',
      onchange: (e) => { PREF.speakVoice = e.target.value; savePref(); },
    }, voices.map((v) => h('option', { value: v.name, selected: (pickVoice() || {}).name === v.name }, v.name))) : null;
    const pauseBtn = btn(sp.paused ? '再開' : '一時停止', {
      icon: sp.paused ? 'play' : 'pause', small: true,
      onClick: () => {
        if (sp.paused) speakResume(sp); else speakPause(sp);
        sp.paused = !sp.paused;
        renderSpeakBar();
      },
    });
    const seg = sp.list[Math.min(sp.i, sp.list.length - 1)];
    const who = speakWho(sp, seg);
    let cast = null;
    if (castPeople().length) {
      cast = btn(sp.cast ? '人物ごとの声' : 'ひとつの声', {
        small: true, ghost: !sp.cast,
        title: sp.cast ? 'いまは、人物ごとの声です。押すと、ひとつの声で読みます' : 'いまは、ひとつの声です。押すと、人物ごとの声で読みます',
        onClick: () => { PREF.speakCast = !sp.cast; savePref(); respeak(); },
      });
      cast.setAttribute('aria-pressed', sp.cast ? 'true' : 'false');
    }
    bar.append(...[
      h('span', { class: 'speak-state' }, h('span', { class: 'speak-dot' + (sp.paused ? ' paused' : '') }), `読み上げ中　${Math.min(sp.i + 1, sp.list.length)} / ${sp.list.length}`),
      who ? h('span', { class: 'speak-who' + (seg && seg.kind === 'line' ? ' line' : '') }, who) : null,
      seg && seg.kind === 'line' && sp.cast ? btn('ちがう人', { small: true, ghost: true, title: '話している人を選び直す', onClick: () => fixSpeaker() }) : null,
      pauseBtn,
      btn('止める', { icon: 'stop', small: true, onClick: () => stopSpeak() }),
      h('label', { class: 'small speak-opt' }, '速さ', rate),
      voiceSel ? h('label', { class: 'small speak-opt' }, '声', voiceSel) : null,
      cast,
      sp.cast ? btn('声の割りあて', { small: true, ghost: true, onClick: () => openVoiceSet() }) : null,
      !voices.length ? h('span', { class: 'small muted' }, '日本語の声が見つからないため、端末の標準の声で読みます') : null].filter(Boolean));
  }
  // ───── 入力とハイライト ─────
  function onInput(ev) {
    const text = S.textarea.value;
    // 本文の変わらない input は何もしない（複数行を一度に入れると、ブラウザが行の数だけ input を続けて出すことがある）
    if (text === S.lastText) return;
    if (S.speak) stopSpeak();
    if (ev) S.typed = true;
    const diff = T.diffRange(S.lastText, text);
    // 一度にたくさん消えたとき（すべて選んで消した・上から打ち替えた など）は、消す前の本文を版の履歴に残す
    // （打つ・貼る・消すなど、本文の欄の操作のときだけ。アプリが書き換えるとき（版に戻す・まとめて直す）は、その前に版を残している）
    if (ev && bigDrop(S.lastText, diff)) guardDrop(S.lastText, text, ev);
    const n0 = S.issues.length; const was = S.issues[S.active];
    S.issues = T.shiftRanges(S.issues, diff);
    if (was && S.issues.length !== n0) { S.active = S.issues.findIndex((x) => x.idx === was.idx); if (S.active < 0) renderIssueBar(); } // 前の指摘が消えて番号がずれても、選んでいるものは同じ
    S.aiIssues = T.shiftRanges(S.aiIssues || [], diff);
    if (S.find.open) computeFind();
    // 指摘の印に重ならない所を打ったとき（ふだん書き進めるとき）：写し（下線用）は、打った所の文字だけを直す。
    // 写し全体を作り直すと、長い話では1文字ごとに本文全体の組版をやり直して重くなる
    const patched = !S.find.open && S.issues.length === n0 && patchBackdrop(diff, text);
    S.lastText = text;
    S.ch.body = text;
    S.ch.updatedAt = Date.now();
    App().touch();
    if (!patched) renderBackdrop();
    fitTextarea();
    scheduleAnalysis();
    renderStatusSoon();
  }

  const renderStatusSoon = UI.debounce(() => { if (S) { renderStatus(); renderChapterList(); } }, 500);

  function scheduleAnalysis() {
    if (S.analysisTimer) clearTimeout(S.analysisTimer);
    S.analysisTimer = setTimeout(() => runAnalysisInSteps(), 450);
  }

  /** いま書いている所（打ってから、まだ本文の欄にいるとき）。書いている途中の行に「句点がない」と言わないために使う */
  function writingAt() { return S.typed && document.activeElement === S.textarea ? S.textarea.selectionStart : null; }
  /** 書き終わるのを待っていた行から離れたら、確かめ直す */
  function wrote() {
    if (!S || !S.waitLine) return; const at = writingAt();
    if (at == null || at < S.waitLine[0] || at > S.waitLine[1]) { S.waitLine = null; scheduleAnalysis(); }
  }
  /** 本文 text の添削（校正） */
  function proofOf(text) {
    const p = P();
    const st = App().settings;
    S.waitLine = null;
    try {
      return NS.Proofread.proofread(text, {
        rules: st.rules, maxSentenceLength: st.maxSentenceLength, maxCommas: st.maxCommas, endingRepeat: st.endingRepeat,
        styleRules: p.rules.style, corpus: p.chapters.map((c) => (c.id === S.ch.id ? text : c.body)), ignore: new Set(S.ch.ignored),
        readings: NS.Readings ? NS.Readings.index(NS.Readings.collect(p)) : null,
        names: p.entries.reduce((a, e) => a.concat([e.name], e.aliases || []), []),
        found: NS.Notes.names(p), // 創作ノートが本文から見つけた名前（オンのときだけ。前に読んだときのもの）
        title: S.ch.title, writing: writingAt(), onWait: (from, to) => { S.waitLine = [from, to]; },
      });
    } catch (e) { console.error(e); return []; }
  }
  const isRepeat = (x) => x.ruleId === 'word-repeat';
  /**
   * 創作ノートがオンなら、いま書いている話の名前も読んで、名前への「同じ語の近い繰り返し」を取り消す（書いたばかりで、まだ創作ノートを
   * 開いていない名前のため。1話なら一瞬で済む）。読み取りの部品がまだなら、読み込みを頼んで、いまはそのまま返す
   */
  function withoutNames(proof, text) {
    const p = P();
    if (!NS.Notes.isOn(p) || !proof.some(isRepeat)) return proof;
    if (!NS.Notes.ready()) { askNames(); return proof; }
    try { return NS.Proofread.dropNames(text, proof, NS.Notes.skim(p, text)); } catch (e) { console.error(e); return proof; }
  }
  /** 手のあいたときに */
  const whenIdle = (fn) => { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 5000 }); else setTimeout(fn, 1200); };
  /** 手のあいたときに、読み取りの部品を読み込んで、いま出ている指摘を見直す（1回だけ。書くのを待たせない） */
  function askNames() {
    if (S.namesAsked) return; S.namesAsked = true; const s0 = S;
    const go = () => {
      if (S !== s0 || S.bdText !== S.textarea.value) return; // 打っている途中なら、手が止まったあとの確かめ（runAnalysisInSteps）にまかせる
      const text = S.textarea.value; const left = withoutNames(S.issues, text); if (left.length === S.issues.length) return;
      applyAnalysis(text, left.filter((x) => x.source === 'proofread'), S.cons); refreshIssuePanel();
    };
    whenIdle(() => { if (S === s0) NS.Notes.load().then(() => whenIdle(go)).catch(() => { /* 読み込めなくても、前に見つけた名前だけで動く */ }); });
  }
  /** 本文 text の設定チェック */
  function consOf(text) {
    try { return NS.Consistency.check(text, consWith(text)); } catch (e) { console.error(e); return { issues: [], speakers: [], candidates: [] }; }
  }
  function consWith(text) {
    const p = P();
    return {
      entries: p.entries, rules: p.rules, chapterNo: p.chapters.findIndex((c) => c.id === S.ch.id) + 1,
      enabled: App().settings.consistency, ignore: new Set(S.ch.ignored), narrator: S.ch.narrator || p.rules.narrator || 'auto',
      cross: NS.Cross.quick(p, S.ch, text), // 設定ぜんぶとの照合の、前に調べた分（まだなら null。前からの調べ方だけで調べる）
    };
  }

  /**
   * 設定ぜんぶとの照合（js/cross.js）を、少しずつ進める。終わったら、指摘に入れる。本文が変わったら、そこでやめる
   * （打つ手がまた止まったら、調べ直す）。それまでは、前に調べた分を、いまの位置に直して出しておく
   */
  function crossLater(text) {
    const p = P(); const ch = S.ch; const s0 = S;
    if (!NS.Cross.has(p, App().settings.consistency)) return;
    if (!NS.Cross.ready()) { askCross(); return; }
    const old = NS.Cross.quick(p, ch, text); if (old && old.exact) return;
    const run = S.crossRun = (S.crossRun || 0) + 1; const live = () => S === s0 && S.crossRun === run && S.textarea.value === text;
    NS.Cross.read(p, ch, text, { live }).then((got) => {
      if (!got || !live()) return; const cons = NS.Consistency.recross(text, S.cons, consWith(text));
      const mark = (l) => l.map((x) => `${x.start} ${x.end} ${x.key} ${x.severity}`).join('\n'); if (mark(cons.issues) === mark(S.cons.issues)) { S.cons = cons; return; } // 出ているものと同じなら、描き直さない
      applyAnalysis(text, S.issues.filter((x) => x.source === 'proofread'), cons); refreshIssuePanel();
    }).catch((e) => console.error(e));
  }
  /** 照合の部品を、手のあいたときに読み込む（1回だけ。書くのを待たせない） */
  function askCross() {
    if (S.crossAsked || NS.Cross.unable()) return; S.crossAsked = true; const s0 = S;
    whenIdle(() => { if (S === s0) NS.Cross.load().then(() => whenIdle(() => { if (S === s0) crossLater(S.textarea.value); })).catch(() => { /* 読み込めなくても、前からの調べ方だけで動く */ }); });
  }

  function runAnalysis(refreshPanel) {
    if (!S) return;
    S.anaRun = (S.anaRun || 0) + 1; // 分けて進めている確かめがあれば、そこでやめる
    const text = S.textarea.value; const proof = proofOf(text);
    // 開いた最初だけは、名前の見直しを待たせない（すぐあとの askNames が、手のあいたときにする）
    applyAnalysis(text, S.anaRun > 1 ? withoutNames(proof, text) : proof, consOf(text));
    refreshIssuePanel(refreshPanel);
    crossLater(text);
  }

  /**
   * 打つ手を止めた後の確かめは、校正・設定チェック・表示・指摘の一覧に分けて、間に画面を描く番を入れる（長い話でも1回の仕事を
   * 短くして、その間に打ち始めても待たせない：web.dev「Optimize long tasks」）。途中で本文が変わったら、そこでやめる
   * （打つ手がまた止まったら、確かめ直す）
   */
  function runAnalysisInSteps() {
    if (!S) return;
    const s0 = S;
    const run = S.anaRun = (S.anaRun || 0) + 1;
    const text = S.textarea.value;
    const live = () => S === s0 && S.anaRun === run && S.textarea.value === text;
    const next = (fn) => setTimeout(() => { if (live()) fn(); }, 0);
    const proof = proofOf(text);
    next(() => {
      const cons = consOf(text);
      next(() => {
        applyAnalysis(text, withoutNames(proof, text), cons);
        next(() => { refreshIssuePanel(); crossLater(text); });
      });
    });
  }

  /** 確かめの結果を、指摘の一覧（S.issues）・本文の下線・数の表示に入れる（text は今の本文） */
  function applyAnalysis(text, proof, cons) {
    const was = S.issues && S.issues[S.active];
    S.cons = cons;
    const ai = (S.aiIssues || []).filter((x) => text.slice(x.start, x.end) === x.text);
    S.aiIssues = ai;
    S.issues = proof.concat(cons.issues, ai).sort((a, b) => a.start - b.start || SEV_ORDER[b.severity] - SEV_ORDER[a.severity]);
    S.issues.forEach((it, i) => { it.idx = i; });
    // 選んでいた指摘は、選んだままにする（ほかの指摘が増えたり減ったりすると、番号がずれるため）
    if (was) {
      let k = -1; const far = (i) => Math.abs(S.issues[i].start - was.start);
      S.issues.forEach((it, i) => { if (it.source === was.source && it.ruleId === was.ruleId && it.text === was.text && (k < 0 || far(i) < far(k))) k = i; });
      S.active = k; const now = S.issues[k]; if (!now || now.start !== was.start || now.message !== was.message) renderIssueBar();
    } else if (S.active >= S.issues.length) S.active = -1;
    renderBackdrop();
    fitTextarea();
    renderBadges();
  }
  /** 添削・設定チェックのパネルを、新しい指摘で作り直す */
  function refreshIssuePanel(refreshPanel) {
    if (refreshPanel !== false && (S.panelTab === 'proof' || S.panelTab === 'cons' || refreshPanel)) {
      // パネルが隠れているとき（スマートフォンではふだん隠れている・集中モード）は、指摘の一覧を作らずに、開いたときに作る
      if (panelShown()) renderPanel(); else S.panelStale = true;
    }
  }
  /** 添削パネルが画面に出ているか */
  function panelShown() { return !!S && !S.hidePanel && !document.documentElement.classList.contains('focus-writing'); }

  V.addAiIssues = function (items, chapterId) {
    if (!S || (chapterId && chapterId !== S.ch.id)) return;
    S.aiIssues = (S.aiIssues || []).concat(items);
    runAnalysis();
  };
  V.clearAiIssues = function (chapterId) {
    if (!S || (chapterId && chapterId !== S.ch.id)) return;
    S.aiIssues = [];
    runAnalysis();
  };
  V.getText = function () { return S ? S.textarea.value : ''; };
  V.getSelection = function () {
    if (!S) return null;
    const { selectionStart: a, selectionEnd: b } = S.textarea;
    return a !== b ? { start: a, end: b, text: S.textarea.value.slice(a, b) } : null;
  };
  V.chapter = function () { return S ? S.ch : null; };
  /** カーソルのある所（画面の上での四角。縦書きでも測れる）。下線用の写しが本文に追いついていないときは null（写しは作り直さない） */
  V.caretRect = function () {
    if (!S || !S.textarea || !S.backdrop || S.bdText !== S.textarea.value) return null;
    const r = caretRect(S.textarea.selectionEnd);
    return r && (r.width || r.height) ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
  };
  /** 本文の start〜end の字がある所（画面の上での四角）。使い方の案内で、その字を輪で囲む。写しが追いついていないときは null */
  V.rangeRect = function (start, end) {
    if (!S || !S.textarea || !S.backdrop || S.bdText !== S.textarea.value) return null;
    const a = bdPoint(start, true);
    const b = bdPoint(end, false);
    if (!a || !b) return null;
    const r = document.createRange();
    r.setStart(a.node, a.offset);
    r.setEnd(b.node, b.offset);
    const rs = Array.from(r.getClientRects()).filter((x) => x.width > 0 && x.height > 0);
    if (!rs.length) return null;
    const left = Math.min(...rs.map((x) => x.left)); const top = Math.min(...rs.map((x) => x.top));
    const right = Math.max(...rs.map((x) => x.right)); const bottom = Math.max(...rs.map((x) => x.bottom));
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  };
  V.focusRange = function (start, end) { focusRange(start, end); };
  V.replaceRange = function (start, end, text, opts) { replaceRange(start, end, text, opts); };

  /**
   * 重なりのある指摘を平坦化して、ハイライト用の写し（本文と同じ文字を透明にして、指摘の所に印 mark を付けたもの）を作る。
   * 写しは段落ごとの箱（div）に分ける。箱の中は「印のない文字」と「印」の並びで、段落の終わりの改行も箱に入れる（最後の箱には
   * 改行と幅のない空白を足す）。1字直したときの組版がその段落の中だけで済む（写しが1つの長い行の流れだと、長い話では直すたびに
   * 全体の行分けをやり直して重い）。前の写しと同じ段落はそのままにして、違う段落だけを作り直す（本文を打って変わった所は
   * patchBackdrop が先に直している）
   */
  function renderBackdrop() {
    const text = S.textarea.value;
    const marks = [];
    S.issues.forEach((it) => {
      if (it.end > it.start) marks.push({ s: it.start, e: it.end, cls: 'mk sev-' + it.severity + (it.source === 'ai' ? ' mk-ai' : ''), i: it.idx, pri: SEV_ORDER[it.severity] * 10 });
    });
    if (S.find.open) {
      S.find.matches.forEach((m, i) => marks.push({ s: m.start, e: m.end, cls: 'mk-find' + (i === S.find.cur ? ' cur' : ''), i: -1, pri: 100 }));
    }
    if (S.speak && S.speak.cur) marks.push({ s: S.speak.cur.start, e: S.speak.cur.end, cls: 'mk-speak', i: -1, pri: 200 });
    const bounds = new Set([0, text.length]);
    marks.forEach((m) => { bounds.add(Math.max(0, Math.min(text.length, m.s))); bounds.add(Math.max(0, Math.min(text.length, m.e))); });
    const pts = Array.from(bounds).sort((a, b) => a - b);
    // 区間ごとに優先度の高い印を選ぶ（指摘数が多くても速いよう開始位置で並べて走査）
    marks.sort((a, b) => a.s - b.s);
    // 写しの並び：{ s, e, cls（印のない文字は null）, i, tail（最後の改行と幅のない空白を足す） }。印のない文字が続くときは1つにまとめる
    const toks = [];
    let mi = 0;
    const activeSet = [];
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k];
      const b = pts[k + 1];
      while (mi < marks.length && marks[mi].s <= a) { activeSet.push(marks[mi]); mi++; }
      for (let j = activeSet.length - 1; j >= 0; j--) if (activeSet[j].e <= a) activeSet.splice(j, 1);
      if (!activeSet.length) {
        const last = toks[toks.length - 1];
        if (last && last.cls == null) last.e = b; else toks.push({ s: a, e: b, cls: null, i: -1 });
        continue;
      }
      let best = activeSet[0];
      activeSet.forEach((m) => {
        if (m.pri > best.pri || (m.pri === best.pri && (m.e - m.s) < (best.e - best.s))) best = m;
      });
      const isActive = best.i >= 0 && best.i === S.active;
      toks.push({ s: a, e: b, cls: best.cls + (isActive ? ' active' : ''), i: best.i });
    }
    // 最後に改行と幅のない空白を足す（本文の最後の行が空でも、写しの高さが本文と同じになるように）
    const last = toks[toks.length - 1];
    if (last && last.cls == null) last.tail = true; else toks.push({ s: text.length, e: text.length, cls: null, i: -1, tail: true });
    syncBackdrop(bdParas(toks, text), text);
    S.bdText = text;
  }
  /** 並び toks を段落（改行の後ろ）で区切る。戻り値は段落ごとの並びの配列（改行はその段落の終わりに入る） */
  function bdParas(toks, text) {
    const nls = [];
    for (let k = text.indexOf('\n'); k >= 0; k = text.indexOf('\n', k + 1)) nls.push(k);
    const paras = [];
    let cur = [];
    let ni = 0;
    toks.forEach((t) => {
      let s = t.s;
      while (ni < nls.length && nls[ni] < t.e) {
        const e = nls[ni++] + 1;
        cur.push({ s, e, cls: t.cls, i: t.i });
        paras.push(cur);
        cur = [];
        s = e;
      }
      if (s < t.e || t.tail) cur.push({ s, e: t.e, cls: t.cls, i: t.i, tail: t.tail });
    });
    if (cur.length) paras.push(cur);
    return paras;
  }
  const BD_TAIL = '\n​';
  function bdNode(t, text) {
    if (t.cls == null) return document.createTextNode(text.slice(t.s, t.e) + (t.tail ? BD_TAIL : ''));
    const mk = document.createElement('mark');
    mk.className = t.cls;
    mk.setAttribute('data-i', String(t.i));
    mk.textContent = text.slice(t.s, t.e);
    return mk;
  }
  function bdBlock(items, text) {
    const d = document.createElement('div');
    items.forEach((t) => d.appendChild(bdNode(t, text)));
    return d;
  }
  /** 写しの子 n が、並びの t と同じか（写しが今の本文どおりで、前後がそろっているとき、文字は長さだけ比べればよい） */
  function bdSame(n, t) {
    if (t.cls == null) return n.nodeType === 3 && n.data.length === t.e - t.s + (t.tail ? BD_TAIL.length : 0);
    return n.nodeType === 1 && n.tagName === 'MARK' && n.className === t.cls && n.getAttribute('data-i') === String(t.i) && n.textContent.length === t.e - t.s;
  }
  /** 段落の箱 blk の中身が、段落の並び items と同じか */
  function bdBlockSame(blk, items) {
    if (blk.nodeType !== 1 || blk.tagName !== 'DIV') return false;
    const ns = blk.childNodes;
    if (ns.length !== items.length) return false;
    for (let k = 0; k < items.length; k++) if (!bdSame(ns[k], items[k])) return false;
    return true;
  }
  /** 写しを段落の並び paras どおりにする（前と後ろから同じ段落を除いて、間の段落だけを入れ替える） */
  function syncBackdrop(paras, text) {
    const bd = S.backdrop;
    const frag = document.createDocumentFragment();
    if (S.bdText !== text) {
      paras.forEach((items) => frag.appendChild(bdBlock(items, text)));
      bd.replaceChildren(frag);
      return;
    }
    const old = Array.from(bd.childNodes);
    let p = 0;
    while (p < old.length && p < paras.length && bdBlockSame(old[p], paras[p])) p++;
    let q = 0;
    while (q < old.length - p && q < paras.length - p && bdBlockSame(old[old.length - 1 - q], paras[paras.length - 1 - q])) q++;
    if (p === old.length && p === paras.length) return;
    for (let k = p; k < paras.length - q; k++) frag.appendChild(bdBlock(paras[k], text));
    const ref = q ? old[old.length - q] : null;
    for (let k = p; k < old.length - q; k++) old[k].remove();
    bd.insertBefore(frag, ref);
  }
  /**
   * 本文の位置 pos が、写しのどの文字の何文字目か（Range で場所を測る。写しが今の本文どおりのときだけ）。
   * after のときは、区切りちょうどの位置を後ろの文字の頭として返す（前の文字の終わりにすると、そこで行が折り返していると
   * 前の行の端で測ってしまう）
   */
  function bdPoint(pos, after) {
    const w = document.createTreeWalker(S.backdrop, NodeFilter.SHOW_TEXT);
    let at = 0;
    for (let t = w.nextNode(); t; t = w.nextNode()) {
      const len = t.data.length;
      if (pos < at + len || (!after && pos === at + len)) return { node: t, offset: pos - at };
      at += len;
    }
    return null;
  }

  /**
   * 写しの文字を、本文の変わった所（diff：T.diffRange の結果）だけ直す。変わった所が、1つの段落の中の、指摘の印の外の
   * ひと続きの文字の中に収まるときだけ（印は T.shiftRanges で、編集に重なるものは消え、ほかはずれるだけなので、作り直した
   * 写しと同じになる。改行を打った・消したときは段落の箱が変わるので直さない）。直せたら true（直せないときは何も変えない）
   */
  function patchBackdrop(diff, text) {
    if (S.bdText !== S.lastText) return false;
    if (text.slice(diff.start, diff.newEnd).indexOf('\n') >= 0 || S.lastText.slice(diff.start, diff.oldEnd).indexOf('\n') >= 0) return false;
    // 変わった所のある段落（その前の改行の数番目の箱）と、その段落の始まり
    let k = 0;
    let pos = 0;
    for (let nl = text.indexOf('\n'); nl >= 0 && nl < diff.start; nl = text.indexOf('\n', nl + 1)) { k++; pos = nl + 1; }
    const blk = S.backdrop.childNodes[k];
    if (!blk || blk.nodeType !== 1 || blk.tagName !== 'DIV') return false;
    for (let n = blk.firstChild; n; n = n.nextSibling) {
      const end = pos + (n.nodeType === 3 ? n.data.length : n.textContent.length);
      if (n.nodeType === 3 && pos <= diff.start && diff.oldEnd <= end) {
        n.replaceData(diff.start - pos, diff.oldEnd - diff.start, text.slice(diff.start, diff.newEnd));
        S.bdText = text;
        return true;
      }
      if (end > diff.start) return false;
      pos = end;
    }
    return false;
  }

  function onCaret() {
    updateSelHint(); wrote();
    const pos = S.textarea.selectionStart;
    let found = -1;
    let best = 0;
    S.issues.forEach((it, i) => {
      if (pos >= it.start && pos <= it.end && SEV_ORDER[it.severity] > best) { found = i; best = SEV_ORDER[it.severity]; }
    });
    setActive(found, false);
  }

  function setActive(i, scroll) {
    const prev = S.active;
    S.active = i;
    if (i < 0) S.layout.classList.remove('issue-tapped');
    // 写しは作り直さず、選んだ指摘の印の色だけを替える（カーソルを動かすたびに長い本文全体を組み直さない）
    if (prev !== i) {
      S.backdrop.querySelectorAll('mark.active').forEach((m) => m.classList.remove('active'));
      if (i >= 0) S.backdrop.querySelectorAll('mark[data-i="' + i + '"]').forEach((m) => m.classList.add('active'));
    }
    renderIssueBar();
    S.panelBody.querySelectorAll('.issue-card').forEach((c) => c.classList.toggle('active', +c.dataset.i === i));
    if (i >= 0) {
      const card = S.panelBody.querySelector('.issue-card[data-i="' + i + '"]');
      if (card && !scroll) card.scrollIntoView({ block: 'nearest' });
    }
  }

  /** 本文の start〜end を選んで、見える所まで動かす。opts.focus === false：本文へフォーカスを移さない（スマートフォンでキーボードを出さない） */
  function focusRange(start, end, opts) {
    if (!(opts && opts.focus === false)) S.textarea.focus({ preventScroll: true });
    S.textarea.setSelectionRange(start, end);
    // ハイライトの位置を使ってスクロール
    const text = S.textarea.value;
    let pr = null;
    // 写しが今の本文どおりなら、写しの文字の上で場所を測る（写しを作り直さない：長い話でも重くならない）
    const p0 = S.bdText === text ? bdPoint(start, true) : null;
    const p1 = p0 && end > start ? bdPoint(end, false) : p0;
    if (p0 && p1) {
      const r = document.createRange();
      r.setStart(p0.node, p0.offset);
      r.setEnd(p1.node, p1.offset);
      // 文字のある最初の四角（なければ、幅か高さのある四角）
      let any = null;
      for (const rc of r.getClientRects()) {
        if (rc.width > 0 && rc.height > 0) { pr = rc; break; }
        if (!any && (rc.width > 0 || rc.height > 0)) any = rc;
      }
      if (!pr) pr = any || r.getBoundingClientRect();
    }
    // 測れなかったとき（幅も高さもない四角）は、前と同じく、写しを区切って測る
    if (!pr || (!pr.height && !pr.width)) {
      const probe = document.createElement('span');
      S.backdrop.textContent = text.slice(0, start);
      S.bdText = null;
      probe.textContent = text.slice(start, end) || '​';
      S.backdrop.appendChild(probe);
      pr = probe.getBoundingClientRect();
      renderBackdrop();
    }
    const box = S.scroll.getBoundingClientRect();
    if (S.vertical) S.scroll.scrollLeft += pr.right - (box.right - box.width / 3);
    else S.scroll.scrollTop += pr.top - (box.top + box.height / 3);
  }

  /**
   * 本文の start〜end を str に置き換える。opts.focus === false：本文にいないときは、本文へフォーカスを移さずに置き換える
   * （スマートフォンで、パネルの指摘カードやお手本から直すとき、キーボードが出て、見ていたパネルや案内が隠れないように）
   */
  function replaceRange(start, end, str, opts) {
    const ta = S.textarea;
    if (opts && opts.focus === false && document.activeElement !== ta) {
      ta.setRangeText(str, start, end, 'end');
      ta.dispatchEvent(new Event('input'));
      return;
    }
    ta.focus({ preventScroll: true });
    ta.setSelectionRange(start, end);
    let ok = false;
    // （アプリが入れる文字なので、スペースキーの全角化はしない。置換で半角の空白に直すときなど）
    const A = App();
    A.programmaticInput = (A.programmaticInput || 0) + 1;
    try {
      ok = str === '' ? document.execCommand('delete') : document.execCommand('insertText', false, str);
    } catch (e) { ok = false; } finally { A.programmaticInput--; }
    if (!ok || ta.value.slice(start, start + str.length) !== str) {
      if (ta.value.slice(start, start + str.length) !== str) {
        ta.setRangeText(str, start, end, 'end');
        ta.dispatchEvent(new Event('input'));
      }
    }
  }

  /**
   * パネルの指摘を押したとき：本文のその所へ動いて、印を選ぶ。
   * 指で操作する機器では、本文にフォーカスを移さない（キーボードが出て画面の半分が隠れないように）。
   * 引き出しになっているパネル（狭い画面）は閉じて、本文の印と、下の帯（直し方の案）を見せる
   */
  function jumpToIssue(it) {
    setActive(it.idx, true);
    if (!coarse()) { focusRange(it.start, it.end); return; }
    if (NS.Shape.drawers() && !S.hidePanel) togglePanel(true);
    focusRange(it.start, it.end, { focus: false });
  }

  function applyIssue(it, opts) {
    const text = S.textarea.value;
    if (it.suggestion == null) return;
    if (text.slice(it.start, it.end) !== it.text) { toast('本文が変わったため適用できません。再チェックします'); runAnalysis(); return; }
    replaceRange(it.start, it.end, it.suggestion, opts);
    S.active = -1;
    renderIssueBar();
    runAnalysis();
  }

  function ignoreIssue(it) {
    if (S.ch.ignored.indexOf(it.key) < 0) S.ch.ignored.push(it.key);
    App().touch();
    toast(`「${it.text.slice(0, 12)}」の指摘をこの話で無視します`);
    S.active = -1;
    renderIssueBar();
    runAnalysis();
  }

  function disableRule(it) {
    const st = App().settings;
    if (it.source === 'consistency') st.consistency[it.ruleId] = false;
    else st.rules[it.ruleId] = false;
    App().saveSettings();
    toast(`「${it.rule}」を無効にしました（設定から戻せます）`);
    runAnalysis();
  }

  function renderIssueBar() {
    const it = S.issues[S.active];
    clear(S.issueBar);
    if (!it) { S.issueBar.hidden = true; return; }
    S.issueBar.hidden = false;
    S.issueBar.append(
      h('span', { class: 'sev-dot sev-' + it.severity }),
      h('span', { class: 'issue-bar-msg' }, h('strong', null, it.rule), '　', it.message),
      h('span', { class: 'issue-bar-acts' }, // ひとまとまりにする（狭い画面では、まとめて下の行に回る）
        it.suggestion != null ? btn(it.suggestion === '' ? '削除する' : `「${trunc(it.suggestion, 10)}」にする`, { small: true, primary: true, onClick: () => applyIssue(it) }) : null,
        actionButton(it),
        btn('無視', { small: true, ghost: true, onClick: () => ignoreIssue(it) }),
        btn('', { icon: 'x', small: true, ghost: true, title: '閉じる', onClick: () => setActive(-1) })));
  }

  function trunc(s, n) {
    s = String(s).replace(/\n/g, '↵');
    return s.length > n ? s.slice(0, n) + '…' : s;
  }

  // ───── 挿入系 ─────
  function insertText(str) {
    const ta = S.textarea;
    replaceRange(ta.selectionStart, ta.selectionEnd, str);
  }

  /**
   * 「資料」のパネルから、本文に入れる。引き出しになっているパネル（狭い画面）は本文にかぶさっていて、入った所が見えないので、
   * しまってから入れて、入った所まで送る（つづけて書けるように、カーソルは入れた言葉のうしろ）
   */
  function putIn(str) {
    const over = NS.Shape.drawers() && !S.hidePanel;
    if (over) togglePanel(true);
    insertText(str);
    if (over) focusRange(S.textarea.selectionStart, S.textarea.selectionStart);
  }

  function wrapOrInsert(open, close) {
    const ta = S.textarea;
    const a = ta.selectionStart;
    const b = ta.selectionEnd;
    const sel = ta.value.slice(a, b);
    replaceRange(a, b, open + sel + close);
    const caret = sel ? a + open.length + sel.length + close.length : a + open.length;
    ta.setSelectionRange(caret, caret);
  }

  // ルビ：親文字（ルビを振る字）と読みを、別々の欄に打って入れる。
  // スマホでは「|」と「《》」の間へカーソルを動かすのが難しく、全画面ではキーボードが文字に重なりやすいため、
  // 選ばずに押しても、選んで押しても、同じ小さな画面で入れられるようにする（選んだ字は親文字の欄に入れておく）。
  async function insertRuby() {
    const ta = S.textarea;
    let a = ta.selectionStart;
    const b = ta.selectionEnd;
    let sel = ta.value.slice(a, b);
    // 行をまたいで選んだときは、選んだ文を消さないよう、選んだ所の後ろに入れる
    if (sel.indexOf('\n') >= 0) { a = b; sel = ''; }
    const r = await rubyDialog(sel);
    if (!r) return;
    replaceRange(a, b, '|' + r.base + '《' + r.reading + '》');
  }

  function rubyDialog(base) {
    return new Promise((resolve) => {
      let done = false;
      const field = (label, input) => h('label', { class: 'ruby-field' }, h('span', { class: 'small muted' }, label), input);
      const baseIn = h('input', { class: 'input', type: 'text', value: base || '', placeholder: '例：夜空', autocomplete: 'off', enterkeyhint: 'next', 'aria-label': '親文字（ルビを振る字）' });
      const readIn = h('input', { class: 'input', type: 'text', value: '', placeholder: '例：よぞら', autocomplete: 'off', enterkeyhint: 'done', 'aria-label': '読み（ルビ）' });
      const preview = h('p', { class: 'small muted ruby-preview', 'aria-live': 'polite' });
      const show = () => { preview.textContent = '入る字：|' + (baseIn.value.trim() || '親文字') + '《' + (readIn.value.trim() || 'よみ') + '》'; };
      const ok = () => {
        const bv = baseIn.value.trim();
        const rv = readIn.value.trim();
        if (!bv) { baseIn.focus(); toast('ルビを振る字（親文字）を入れてください'); return false; }
        if (!rv) { readIn.focus(); toast('読み（ルビ）を入れてください'); return false; }
        done = true;
        resolve({ base: bv, reading: rv });
        return true;
      };
      baseIn.addEventListener('input', show);
      readIn.addEventListener('input', show);
      // Enter：親文字の欄なら読みの欄へ、読みの欄なら入れる（変換を決める Enter では動かない）
      baseIn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); readIn.focus(); } });
      readIn.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (ok()) closeFn(); } });
      show();
      const closeFn = UI.modal({
        title: 'ルビを振る',
        typing: true,
        body: h('div', { class: 'stack' }, field('ルビを振る字（親文字）', baseIn), field('読み', readIn), preview),
        onClose: () => { if (!done) resolve(null); },
        actions: [
          { label: 'キャンセル', ghost: true },
          { label: '入れる', primary: true, onClick: () => ok() },
        ],
      });
      // 字を選んであれば読みの欄から、なければ親文字の欄から
      setTimeout(() => { (base ? readIn : baseIn).focus(); }, 40);
    });
  }

  // ───── 検索・置換 ─────
  function openFind() {
    S.find.open = true;
    S.findBar.hidden = false;
    const sel = V.getSelection();
    if (sel && sel.text.length < 40 && sel.text.indexOf('\n') < 0) S.find.q = sel.text;
    renderFindBar();
    computeFind();
    renderBackdrop();
    const inp = S.findBar.querySelector('input');
    inp.focus();
    inp.select();
  }

  function closeFind() {
    S.find.open = false;
    S.findBar.hidden = true;
    renderBackdrop();
    S.textarea.focus();
  }

  function computeFind() {
    const q = S.find.q;
    const text = S.textarea.value;
    S.find.matches = [];
    if (q) {
      let i = text.indexOf(q);
      while (i >= 0 && S.find.matches.length < 2000) {
        S.find.matches.push({ start: i, end: i + q.length });
        i = text.indexOf(q, i + q.length);
      }
    }
    if (S.find.cur >= S.find.matches.length) S.find.cur = S.find.matches.length ? 0 : -1;
    const c = S.findBar.querySelector('.find-count');
    if (c) c.textContent = S.find.matches.length ? `${S.find.cur + 1}/${S.find.matches.length}` : (q ? '0件' : '');
  }

  function findStep(d) {
    const n = S.find.matches.length;
    if (!n) return;
    S.find.cur = (S.find.cur + d + n) % n;
    const m = S.find.matches[S.find.cur];
    computeFind();
    focusRange(m.start, m.end);
    S.findBar.querySelector('input').focus();
  }

  function renderFindBar() {
    clear(S.findBar);
    const q = h('input', {
      class: 'input', type: 'search', value: S.find.q, placeholder: '検索', 'aria-label': '検索する語',
      oninput: (e) => { S.find.q = e.target.value; S.find.cur = 0; computeFind(); renderBackdrop(); },
      onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); findStep(e.shiftKey ? -1 : 1); } },
    });
    const r = h('input', {
      class: 'input', type: 'text', value: S.find.r, placeholder: '置換後', 'aria-label': '置換後の語',
      oninput: (e) => { S.find.r = e.target.value; },
    });
    S.findBar.append(
      q, h('span', { class: 'find-count muted small' }),
      btn('', { icon: 'up', ghost: true, small: true, title: '前へ', onClick: () => findStep(-1) }),
      btn('', { icon: 'down', ghost: true, small: true, title: '次へ', onClick: () => findStep(1) }),
      r,
      btn('置換', { small: true, onClick: () => {
        const m = S.find.matches[S.find.cur];
        if (!m) return;
        replaceRange(m.start, m.end, S.find.r);
        computeFind();
        findStep(0);
      } }),
      btn('この話ですべて置換', { small: true, onClick: () => replaceAll(false) }),
      btn('全話で置換', { small: true, onClick: () => replaceAll(true) }),
      btn('', { icon: 'x', ghost: true, small: true, title: '閉じる', onClick: closeFind }));
  }

  async function replaceAll(allChapters) {
    const q = S.find.q;
    if (!q) return;
    const rep = S.find.r;
    const p = P();
    syncBody();
    let count = 0;
    const targets = allChapters ? p.chapters : [S.ch];
    targets.forEach((c) => { count += c.body.split(q).length - 1; });
    if (!count) { toast('見つかりませんでした'); return; }
    if (!(await UI.confirm(`${allChapters ? '全話' : 'この話'}の「${q}」${count}件を「${rep}」に置き換えます。`, { okLabel: '置換' }))) return;
    targets.forEach((c) => {
      if (c.body.indexOf(q) < 0) return;
      // 一括置換は Ctrl+Z で戻せないので、置換前の版を残しておく
      pushSnapshot(c, '置換前（' + q + '→' + rep + '）', true);
      c.body = c.body.split(q).join(rep);
      c.updatedAt = Date.now();
    });
    S.textarea.value = S.ch.body;
    S.lastText = S.ch.body;
    App().touch();
    computeFind();
    runAnalysis();
    renderChapterList();
    toast(count + '件を置換しました（置換前の版を履歴に残しました）');
  }

  // ───── たくさん消したときの保険 ─────
  // 一度の操作で多くの字が消えたら、消す前の本文を版の履歴に「大きく消す前」として残す。
  // 自動保存はすぐに走るので、ここで残さないと、開き直したあとは元に戻せない（ブラウザの「元に戻す」は閉じると使えず、
  // スマホのキーボードには「元に戻す」が無いことも多い）。お知らせの「元に戻す」で、すぐに戻すこともできる
  const BIG_DROP = 200;   // 一度に消えた字数がこれ以上なら残す
  const BIG_SHARE = 0.5;  // または、本文の半分以上が一度に消えたら残す（短い話でも守る）
  const BIG_MIN = 20;     // ただし、もとの本文がこれより短いときは残さない
  /** before から diff（T.diffRange）のように変わったとき、たくさん消えたか */
  function bigDrop(before, diff) {
    const removed = diff.oldEnd - diff.start;
    if (removed <= 0 || before.length < BIG_MIN) return false;
    return removed >= BIG_DROP || removed >= before.length * BIG_SHARE;
  }
  /** 消す前の本文を版に残して知らせる（切り取ったとき（移すためのことが多い）と、Ctrl+Z などで戻した・やり直したときは、版に残すだけで知らせない） */
  function guardDrop(before, after, ev) {
    const ch = S.ch;
    // （同じ本文の版がすでにいちばん上にあるときは、版を増やさない。その版は残っているので、知らせは出す）
    pushSnapshot(ch, '大きく消す前', true, before, { guard: true });
    if (ev && /^(deleteByCut|historyUndo|historyRedo)$/.test(ev.inputType || '')) return;
    toast('たくさんの字が消えました。消す前の本文は「版の履歴」に残してあります', '', { label: '元に戻す', onClick: () => {
      if (!S || S.ch !== ch) return;
      // そのあと書き足していたら、どの版に戻すかを履歴で選んでもらう（書き足した分を黙って捨てない）
      if (S.textarea.value !== after) { openHistory(); return; }
      S.textarea.value = before;
      onInput();
      runAnalysis();
      toast('消す前の本文に戻しました');
    } });
  }

  // ───── 版の保存（履歴） ─────
  /** 版を1つ残す。body を渡すと、今の本文ではなくその本文を残す（extra は版に足す印） */
  function pushSnapshot(c, label, auto, body, extra) {
    const b = body != null ? body : c.body;
    const last = c.snapshots[0];
    if (last && last.body === b) return false;
    c.snapshots.unshift(Object.assign({ id: UI.uid('s'), at: Date.now(), label: label || '', body: b, auto: !!auto, chars: T.countChars(b) }, extra || {}));
    // 自動保存分から古い順に間引く
    while (c.snapshots.length > 30) {
      let k = -1;
      for (let i = c.snapshots.length - 1; i >= 0; i--) if (c.snapshots[i].auto) { k = i; break; }
      c.snapshots.splice(k >= 0 ? k : c.snapshots.length - 1, 1);
    }
    App().touch();
    return true;
  }

  function autoSnapshot() {
    if (!S) return;
    syncBody();
    const c = S.ch;
    if (c.body === S.openedBody) return;
    const lastAuto = c.snapshots.find((s) => s.auto);
    // 10分以内なら、前の自動保存の版を今の本文に書き換える（版が増えすぎないように）。
    // ただし「大きく消す前」の版と、前の版から大きく消えたときは書き換えない（消す前の本文が履歴から消えてしまう）
    if (lastAuto && !lastAuto.guard && Date.now() - lastAuto.at < 10 * 60 * 1000 && c.snapshots[0] === lastAuto &&
        !bigDrop(lastAuto.body, T.diffRange(lastAuto.body, c.body))) {
      lastAuto.body = c.body;
      lastAuto.at = Date.now();
      lastAuto.chars = T.countChars(c.body);
      App().touch();
      return;
    }
    pushSnapshot(c, '自動保存', true);
  }

  function openHistory() {
    syncBody();
    const c = S.ch;
    const list = h('div', { class: 'snapshot-list' });
    const render = () => {
      clear(list);
      if (!c.snapshots.length) list.appendChild(h('p', { class: 'muted' }, 'まだ保存した版はありません。'));
      c.snapshots.forEach((s, i) => {
        list.appendChild(h('div', { class: 'snapshot' },
          h('div', { class: 'snapshot-meta' },
            h('strong', null, s.label || (s.auto ? '自動保存' : '手動保存')),
            h('span', { class: 'muted small' }, UI.fmtDate(s.at, true) + '・' + UI.fmtNum(s.chars || 0) + '字')),
          h('div', { class: 'row' },
            btn('見る', { small: true, ghost: true, onClick: () => UI.modal({ title: s.label || UI.fmtDate(s.at, true), wide: true, body: h('pre', { class: 'snapshot-text' }, s.body) }) }),
            btn('今と比べる', { small: true, ghost: true, title: 'この版から今の本文までに変えた所を表示します', onClick: () => compareDialog(s.body, S.textarea.value, (s.label || UI.fmtDate(s.at, true)), '今の本文') }),
            btn('この版に戻す', { small: true, onClick: async () => {
              if (!(await UI.confirm('今の本文を版として保存してから、この版に戻します。'))) return;
              pushSnapshot(c, '復元前の状態', false);
              S.textarea.value = s.body;
              onInput();
              runAnalysis();
              closeFn();
              toast('復元しました');
            } }),
            btn('', { icon: 'trash', small: true, ghost: true, title: '削除', onClick: () => { c.snapshots.splice(i, 1); App().touch(); render(); } }))));
      });
    };
    render();
    const closeFn = UI.modal({
      title: '版の保存と履歴：' + c.title, wide: true,
      body: h('div', { class: 'stack' },
        h('p', { class: 'muted small' }, '大きく書き直す前に「今の版を保存」しておくと、いつでも戻せます。話を切り替えたときや、一度にたくさん消したとき（消す前の本文）にも自動で保存されます（最大30件）。'),
        h('div', { class: 'row' }, btn('今の版を保存', { icon: 'save', primary: true, onClick: async () => {
          const label = await UI.prompt('版の名前（任意）', '', { placeholder: '例：初稿、推敲前' });
          if (label == null) return;
          if (pushSnapshot(c, label, false)) toast('保存しました'); else toast('前回の版から変更がありません');
          render();
        } })),
        list,
        h('div', { class: 'dp-from' }, h('p', { class: 'small' }, '「この日に、この文章があった」ことを、ほかの人にも示せるように残すこともできます。'),
          h('button', { type: 'button', class: 'link-btn', onclick: () => NS.DateProofDialog.open() }, icon('shield', 15), '書いた日の証拠を開く'))),
    });
  }

  /** 2つの本文を比べて、消した所（赤い取り消し線）と足した所（緑の下線）を表示する */
  function compareDialog(oldText, newText, oldLabel, newLabel) {
    const r = NS.Diff.diffText(oldText, newText);
    let onlyChanged = true;
    const out = h('div', { class: 'diff-view', 'aria-live': 'polite' });
    const render = () => {
      clear(out);
      if (!r.blocks) { out.appendChild(h('p', { class: 'muted' }, '違いはありません。')); return; }
      r.segs.forEach((sg, i) => {
        if (sg.type === 'eq') {
          let t = sg.text;
          if (onlyChanged) {
            // 変わった所の前後2行だけ残し、あいだは「……」でまとめる
            const lines = t.split('\n');
            const keepHead = i > 0 ? 2 : 0;
            const keepTail = i < r.segs.length - 1 ? 2 : 0;
            if (lines.length > keepHead + keepTail + 2) {
              const head = lines.slice(0, keepHead + (keepHead ? 1 : 0)).join('\n');
              const tail = lines.slice(lines.length - keepTail - (keepTail ? 1 : 0)).join('\n');
              if (head) out.appendChild(document.createTextNode(head));
              out.appendChild(h('span', { class: 'diff-fold' }, `……（変わっていない ${lines.length - keepHead - keepTail - 1}行）……`));
              if (tail) out.appendChild(document.createTextNode(tail));
              return;
            }
          }
          out.appendChild(document.createTextNode(t));
        } else {
          out.appendChild(h(sg.type === 'del' ? 'del' : 'ins', { class: 'diff-' + sg.type }, sg.text.replace(/\n/g, '↵\n')));
        }
      });
    };
    render();
    UI.modal({
      title: '版を比べる', wide: true,
      body: h('div', { class: 'stack' },
        h('div', { class: 'diff-summary small' },
          h('span', null, h('span', { class: 'diff-label-old' }, oldLabel), ' → ', h('span', { class: 'diff-label-new' }, newLabel)),
          h('span', null, `変えた所 ${r.blocks}か所`),
          h('span', { class: 'diff-plus' }, `＋${UI.fmtNum(r.added)}字`),
          h('span', { class: 'diff-minus' }, `−${UI.fmtNum(r.removed)}字`)),
        h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { onlyChanged = e.target.checked; render(); } }), '変わった所の前後だけ表示'),
        out),
      actions: [{ label: '閉じる', primary: true }],
    });
  }

  // ───── 状態表示 ─────
  function renderStatus() {
    // 文字数と枚数だけ（会話の割合などまで数える T.stats は、長い話では重い）
    const st = T.counts(S.textarea.value);
    const p = P();
    const today = App().todayWritten();
    const goal = p.goal.daily || 0;
    const pct = goal ? Math.min(100, Math.round((today / goal) * 100)) : 0;
    clear(S.status);
    // append は null を「null」という文字にしてしまうので、出さないものは除いてから並べる
    const parts = [
      h('span', { title: '空白・改行を除く文字数' }, h('strong', null, UI.fmtNum(st.charsNoSpace)), '字'),
      h('span', { title: '400字詰め原稿用紙換算' }, '原稿用紙 ', h('strong', null, st.pages), '枚'),
      h('span', { class: 'status-today', title: '今日書いた文字数 / 1日の目標' },
        '今日 ', h('strong', null, (today >= 0 ? '+' : '') + UI.fmtNum(today)), goal ? ' / ' + UI.fmtNum(goal) : '',
        goal ? h('span', { class: 'meter' }, h('span', { style: { width: pct + '%' } })) : null),
      S.selHint = h('span', { class: 'status-sel' }),
      (() => {
        const pc = App().pace(p.goal, NS.Store.totalChars(p), p.log);
        if (!pc) return null;
        return h('span', { class: 'status-pace' + (pc.late ? ' late' : ''), title: App().paceText(pc) }, pc.done ? '目標に到達' : pc.late ? '締め切りを過ぎています' : `締切まで${pc.daysLeft}日` + (pc.free ? '' : `・1日${UI.fmtNum(pc.perDay)}字`));
      })(),
      sprintChip(),
      h('span', { class: 'status-issues' }, issueSummary())];
    S.status.append(...parts.filter((x) => x != null));
    updateSelHint();
  }

  function updateSelHint() {
    if (!S || !S.selHint) return;
    clear(S.selHint);
    const w = selectedWord();
    if (w) S.selHint.appendChild(h('button', { type: 'button', class: 'link-btn', onclick: openDict }, icon('dict', 14), `「${w.length > 10 ? w.slice(0, 10) + '…' : w}」を調べる`));
  }

  function issueSummary() {
    const c = { error: 0, warning: 0, info: 0 };
    S.issues.forEach((i) => { c[i.severity]++; });
    return h('span', null,
      h('span', { class: 'sev-dot sev-error' }), c.error, ' ',
      h('span', { class: 'sev-dot sev-warning' }), c.warning, ' ',
      h('span', { class: 'sev-dot sev-info' }), c.info);
  }

  function renderBadges() {
    const proof = S.issues.filter((i) => i.source === 'proofread').length;
    const cons = S.issues.filter((i) => i.source === 'consistency').length;
    const ai = S.issues.filter((i) => i.source === 'ai').length;
    S.panelTabs.querySelectorAll('[data-badge]').forEach((b) => {
      const n = { proof, cons, ai }[b.dataset.badge];
      b.textContent = n ? String(n) : '';
    });
    renderStatusSoon();
  }

  // ───── パネル ─────
  function renderPanel() {
    if (!S) return;
    S.panelStale = false;
    S.panelTabs.querySelectorAll('.tab').forEach((t) => {
      t.classList.toggle('active', t.dataset.tab === S.panelTab);
      t.setAttribute('aria-selected', t.dataset.tab === S.panelTab ? 'true' : 'false');
    });
    // 狭い画面でタブが横にはみ出すとき、選んだタブが見えるように
    const act = S.panelTabs.querySelector('.tab.active');
    if (act && S.panelTabs.scrollWidth > S.panelTabs.clientWidth) {
      const l = act.offsetLeft - S.panelTabs.offsetLeft;
      if (l < S.panelTabs.scrollLeft || l + act.offsetWidth > S.panelTabs.scrollLeft + S.panelTabs.clientWidth) S.panelTabs.scrollLeft = l - 16;
    }
    clear(S.panelBody);
    const fn = { proof: panelProof, cons: panelCons, ai: panelAI, dict: panelDict, ref: panelRef, stats: panelStats }[S.panelTab] || panelProof;
    S.panelBody.appendChild(fn());
    renderBadges();
  }

  function issueCard(it) {
    const text = S.textarea.value;
    const before = text.slice(Math.max(0, it.start - 14), it.start).replace(/\n/g, '↵');
    const after = text.slice(it.end, it.end + 14).replace(/\n/g, '↵');
    const more = btn('', { icon: 'more', ghost: true, small: true, title: 'その他' });
    more.addEventListener('click', (e) => {
      e.stopPropagation();
      UI.menu(more, [
        { label: 'この指摘を無視', icon: 'eye', onClick: () => ignoreIssue(it) },
        it.entryId && P().entries.some((e) => e.id === it.entryId) ? { label: '設定資料で開く', icon: 'users', onClick: () => App().navigate('lore', { id: it.entryId }) } : null,
        it.source !== 'ai' ? { label: `「${it.rule}」を無効にする`, icon: 'x', onClick: () => disableRule(it) } : null,
      ].filter(Boolean));
    });
    return h('div', {
      class: 'issue-card' + (it.idx === S.active ? ' active' : ''), dataset: { i: it.idx }, tabindex: 0,
      onclick: () => jumpToIssue(it),
      onkeydown: (e) => { if (e.key === 'Enter') { setActive(it.idx, true); focusRange(it.start, it.end); } },
    },
    h('div', { class: 'issue-head' },
      h('span', { class: 'sev-dot sev-' + it.severity, title: SEV_LABEL[it.severity] }),
      h('span', { class: 'issue-rule' }, it.rule),
      h('span', { class: 'issue-cat' }, it.category),
      more),
    h('div', { class: 'issue-excerpt' }, h('span', { class: 'ctx' }, before), h('mark', null, trunc(it.text, 40) || '　'), h('span', { class: 'ctx' }, after)),
    h('div', { class: 'issue-msg' }, it.message),
    it.suggestion != null || it.action ? h('div', { class: 'issue-actions' },
      it.suggestion != null ? btn(it.suggestion === '' ? '削除する' : `「${trunc(it.suggestion, 14)}」にする`, {
        small: true, onClick: (e) => { e.stopPropagation(); applyIssue(it, { focus: !coarse() }); },
      }) : null,
      actionButton(it)) : null);
  }

  /** 指摘に付いた追加の操作（読み方の登録など） */
  function actionButton(it) {
    if (!it.action || it.action.type !== 'register-reading') return null;
    return btn('読み方として登録', {
      small: true, icon: 'bulb', onClick: (e) => { if (e) e.stopPropagation(); registerReading(it.action.base, it.action.reading); },
    });
  }

  function registerReading(base, reading) {
    const p = P();
    p.ideas.unshift({
      id: UI.uid('i'), kind: '読み方', word: base, reading, body: '', tags: ['読み方'], color: '', pinned: false,
      createdAt: Date.now(), updatedAt: Date.now(),
    });
    App().touch();
    S.active = -1;
    renderIssueBar();
    runAnalysis(true);
    toast(`アイデア帳に読み方「${base}《${reading}》」を登録しました。以後このルビは指摘しません`);
  }

  function issueList(items, empty) {
    const box = h('div', { class: 'issue-list' });
    if (!items.length) { box.appendChild(h('div', { class: 'empty small' }, empty)); return box; }
    items.slice(0, 400).forEach((it) => box.appendChild(issueCard(it)));
    if (items.length > 400) box.appendChild(h('p', { class: 'muted small' }, `ほか${items.length - 400}件`));
    return box;
  }

  function panelProof() {
    const all = S.issues.filter((i) => i.source === 'proofread');
    const cats = ['all'].concat(Array.from(new Set(all.map((i) => i.category))));
    const items = S.filter === 'all' || cats.indexOf(S.filter) < 0 ? all : all.filter((i) => i.category === S.filter);
    const fixable = all.filter((i) => i.fixable && i.ruleId !== 'hyouki');
    const chips = h('div', { class: 'chips' }, cats.map((c) => h('button', {
      type: 'button', class: 'chip' + ((S.filter === c || (c === 'all' && cats.indexOf(S.filter) < 0)) ? ' active' : ''),
      onclick: () => { S.filter = c; renderPanel(); },
    }, c === 'all' ? `すべて ${all.length}` : `${c} ${all.filter((i) => i.category === c).length}`)));
    return h('div', { class: 'stack-sm' },
      h('div', { class: 'panel-intro' },
        h('p', { class: 'small muted' }, '本文を書くと自動でチェックします。指摘を' + (coarse() ? '押す' : 'クリックする') + 'と、本文の該当箇所へ移動します。'),
        fixable.length ? btn(`記号・表記をまとめて修正（${fixable.length}件）`, { small: true, icon: 'check', onClick: async () => {
          if (!(await UI.confirm(`誤字・記号の作法・表記など、提案のある${fixable.length}件をまとめて修正します。（表記ゆれは対象外）`, { okLabel: '修正' }))) return;
          syncBody();
          pushSnapshot(S.ch, '一括修正前', true);
          const fixed = NS.Proofread.applyFixes(S.textarea.value, fixable);
          S.textarea.value = fixed;
          onInput();
          runAnalysis();
          toast('まとめて修正しました（履歴から元に戻せます）');
        } }) : null),
      chips,
      issueList(items, all.length ? 'この分類の指摘はありません' : '指摘はありません。'));
  }

  /** 世界観ルール・NGワードの言い換えを、1つずつ確かめてからまとめて直す */
  function bulkWorldFix(list) {
    syncBody();
    const text = S.textarea.value;
    const picked = new Set(list.map((_, i) => i));
    const rows = h('div', { class: 'bulk-list' }, list.map((it, i) => h('label', { class: 'bulk-row' },
      h('input', { type: 'checkbox', checked: true, onchange: (e) => { if (e.target.checked) picked.add(i); else picked.delete(i); } }),
      h('span', { class: 'bulk-ctx' }, text.slice(Math.max(0, it.start - 12), it.start).replace(/\n/g, '↵'),
        h('del', { class: 'diff-del' }, it.text), h('ins', { class: 'diff-ins' }, it.suggestion),
        text.slice(it.end, it.end + 12).replace(/\n/g, '↵')))));
    UI.modal({
      title: 'この世界の言い方にまとめて直す', wide: true,
      body: h('div', { class: 'stack' },
        h('p', { class: 'small muted' }, '直したくない所はチェックを外してください。直す前の本文は「版の保存と履歴」に残るので、あとから戻せます。'),
        rows),
      actions: [
        { label: 'キャンセル', ghost: true },
        { label: '直す', primary: true, onClick: () => {
          const chosen = list.filter((_, i) => picked.has(i));
          if (!chosen.length) return undefined;
          pushSnapshot(S.ch, '世界観ルールでまとめて直す前', true);
          S.textarea.value = NS.Proofread.applyFixes(S.textarea.value, chosen);
          onInput();
          runAnalysis();
          toast(`${chosen.length}か所を直しました（履歴から元に戻せます）`);
          return undefined;
        } },
      ],
    });
  }

  /** この話の語り手（地の文の視点）。世界観NGワードを地の文でチェックするかが変わる */
  function narratorRow() {
    const p = P();
    const C = NS.Consistency;
    const nar = (S.cons && S.cons.narrator) || { setting: 'auto', effective: 'third' };
    const projSetting = p.rules.narrator || 'auto';
    const detectedText = !nar.detected ? ''
      : nar.detected.kind === 'first' ? `自動判定：地の文に「${nar.detected.pronoun}」が${nar.detected.count}回`
        : '自動判定：地の文に一人称がほとんどないため';
    const inherit = `作品の設定に従う（${projSetting === 'auto' ? '自動' : C.NARRATOR_SHORT[projSetting]}）`;
    const sel = h('select', {
      class: 'input', 'aria-label': 'この話の語り手',
      onchange: (e) => { S.ch.narrator = e.target.value; App().touch(); runAnalysis(true); },
    }, [['', inherit]].concat(Object.keys(C.NARRATORS).filter((k) => k !== 'auto').map((k) => [k, C.NARRATORS[k]])).map(([v, l]) => h('option', { value: v, selected: (S.ch.narrator || '') === v }, l)));
    const effLabel = nar.detected ? (nar.detected.kind === 'first' ? '一人称' : '三人称') : (C.NARRATOR_SHORT[nar.effective] || '');
    const note = nar.effective === 'omniscient' ? '地の文の世界観NGワードは指摘しません（台詞だけチェック）'
      : nar.effective === 'first' ? '語り手が作中の人物なので、地の文の世界観NGワードも指摘します'
        : '地の文の世界観NGワードは「参考」として控えめに指摘します（神視点にすると指摘しません）';
    const box = h('details', { class: 'sub-section narrator-box', open: S.narrOpen != null ? S.narrOpen : (!S.ch.narrator && projSetting === 'auto' && nar.effective !== 'first') },
      h('summary', null, `語り手：${effLabel}`, detectedText ? h('span', { class: 'muted small' }, '　' + detectedText) : null),
      h('div', { class: 'stack-sm' },
        UI.field('この話の語り手（地の文の視点）', sel),
        h('p', { class: 'small muted' }, note + '。作品全体の設定は「設定資料 → 世界観ルール」で変えられます。')));
    box.addEventListener('toggle', () => { S.narrOpen = box.open; });
    return box;
  }

  function panelCons() {
    const p = P();
    const items = S.issues.filter((i) => i.source === 'consistency');
    const wrap = h('div', { class: 'stack-sm' });
    if (!p.entries.length && !p.rules.ng.length && !(NS.WorldRules && NS.WorldRules.active(p.rules))) {
      wrap.appendChild(h('div', { class: 'empty' },
        h('p', null, '設定資料に人物・場所・用語を登録すると、名前の表記ゆれ、一人称や呼び方、髪や瞳の色、年齢、退場後の登場などの食い違いをチェックします。世界観ルールに通貨・単位・暦・文明の水準を決めると、この世界にない言葉も見つけます。'),
        btn('設定資料を開く', { icon: 'users', onClick: () => App().navigate('lore') })));
    }
    wrap.appendChild(narratorRow());
    if (NS.Cross.has(p)) wrap.appendChild(h('div', { class: 'row wrap' }, btn('全話を調べる', { small: true, icon: 'search', title: '設定資料の「食い違い」を開いて、全話をまとめて調べます', onClick: () => App().navigate('lore', { tab: 'check' }) })));
    // 世界観ルール・NGワードの言い換えを、まとめて
    const worldFix = items.filter((i) => (i.ruleId === 'world' || i.ruleId === 'ng-word') && i.suggestion != null && i.suggestion !== '');
    if (worldFix.length >= 2) wrap.appendChild(btn(`この世界の言い方にまとめて直す（${worldFix.length}件）`, { small: true, icon: 'check', onClick: () => bulkWorldFix(worldFix) }));
    wrap.appendChild(issueList(items, '設定との食い違いは見つかりませんでした。'));

    // 話者推定
    const sp = (S.cons && S.cons.speakers) || [];
    const dCount = T.analyze(S.textarea.value).dialogues.length;
    if (dCount) {
      const counts = {};
      sp.forEach((s) => { counts[s.name] = (counts[s.name] || 0) + 1; });
      wrap.appendChild(h('details', { class: 'sub-section', open: true },
        h('summary', null, `台詞の話者（推定） ${sp.length}/${dCount}`),
        h('p', { class: 'small muted' }, '「」の直前・直後の「〇〇は」「〇〇が」や「〇〇「…」」の形、台詞だけの行なら次の行の「〇〇は言った」や前の行の主語から推定しています。一人称・呼び方のチェックはこの推定に基づきます（前の行の主語からの推定は確度が低いため「参考」として出します）。'),
        h('div', { class: 'chips' }, Object.keys(counts).map((n) => h('span', { class: 'chip static' }, `${n} ${counts[n]}`)),
          dCount - sp.length > 0 ? h('span', { class: 'chip static muted' }, `不明 ${dCount - sp.length}`) : null),
        h('div', { class: 'speaker-list' }, sp.slice(0, 60).map((s) => h('button', {
          type: 'button', class: 'speaker-row', onclick: () => focusRange(s.start, s.end),
        }, h('span', { class: 'speaker-name' }, s.name), h('span', { class: 'speaker-line' }, trunc(S.textarea.value.slice(s.start, s.end), 30)))))));
    }

    // 未登録の固有名詞
    const cands = (S.cons && S.cons.candidates) || [];
    if (cands.length) {
      wrap.appendChild(h('details', { class: 'sub-section', open: true },
        h('summary', null, `設定資料に未登録の固有名詞（候補） ${cands.length}`),
        h('p', { class: 'small muted' }, 'クリックすると設定資料に登録できます。'),
        h('div', { class: 'chips' }, cands.map((c) => {
          const b = h('button', { type: 'button', class: 'chip' }, `${c.word} ${c.count}`);
          b.addEventListener('click', () => UI.menu(b, [
            { label: '人物として登録', icon: 'users', onClick: () => registerEntry(c.word, 'character') },
            { label: '場所として登録', icon: 'map', onClick: () => registerEntry(c.word, 'place') },
            { label: '用語・アイテムとして登録', icon: 'tag', onClick: () => registerEntry(c.word, 'term') },
            { label: '組織として登録', icon: 'flag', onClick: () => registerEntry(c.word, 'org') },
            { label: '生物として登録', icon: 'paw', onClick: () => registerEntry(c.word, 'creature') },
            null,
            { label: '本文で探す', icon: 'search', onClick: () => { S.find.q = c.word; openFind(); } },
          ]));
          return b;
        }))));
    }
    return wrap;
  }

  function registerEntry(name, type) {
    const p = P();
    const e = NS.Lore.newEntry(type, name);
    p.entries.push(e);
    App().touch();
    toast(`「${name}」を${NS.Lore.TYPE_LABEL[type]}として登録しました`);
    runAnalysis(true);
  }

  function panelAI() {
    if (!NS.AIPanel) return h('p', null, 'AI機能を読み込めませんでした');
    const chId = S.ch.id;
    return NS.AIPanel.render({
      getText: () => S.textarea.value,
      getSelection: V.getSelection,
      chapter: S.ch,
      project: P(),
      chapterNo: P().chapters.findIndex((c) => c.id === S.ch.id) + 1,
      addIssues: (items) => V.addAiIssues(items, chId),
      clearIssues: () => V.clearAiIssues(chId),
      focusRange,
      apply: (it) => applyIssue(it),
      aiIssues: () => (S.aiIssues || []),
      rerender: () => { if (S && S.panelTab === 'ai') renderPanel(); },
    });
  }

  /** 辞書タブ（選んでいる語をそのまま調べる） */
  function panelDict() {
    const q = S.dictQuery || '';
    S.dictQuery = '';
    return NS.Dict.render({
      query: q,
      compact: true,
      onInsert: (text) => {
        const ta = S.textarea;
        replaceRange(ta.selectionStart, ta.selectionEnd, text);
        toast(`「${text}」を入れました`);
      },
      onJump: (chapterId, start, end) => {
        if (chapterId === S.ch.id) { focusRange(start, end); return; }
        switchChapter(chapterId);
        setTimeout(() => V.focusRange(start, end), 80);
      },
    });
  }

  function selectedWord() {
    const sel = V.getSelection();
    if (!sel) return '';
    const t = sel.text.trim();
    return t.length <= 30 && t.indexOf('\n') < 0 ? t : '';
  }

  /** 右のパネルを、そのタブで開く（閉じていれば出す） */
  function openPanel(tab) {
    S.panelTab = tab;
    PREF.panelTab = tab;
    savePref();
    if (S.hidePanel) togglePanel();
    renderPanel();
  }
  function openDict() {
    S.dictQuery = selectedWord();
    openPanel('dict');
  }
  V.openDict = function () { if (S) openDict(); };
  // ほかの画面の「〇〇を開く」から使う（js/places.js）。集中モードのときは、もとの画面に戻してから開く
  const shown = (fn) => (arg) => { if (!S) return; setFocusMode(false); fn(arg); };
  V.openPanel = shown(openPanel);
  V.openChapters = shown(() => { if (S.hideChapters) toggleChapters(); });
  V.openFind = shown(openFind);
  V.openHistory = shown(openHistory);
  /** ほかの画面で締め切りやあらすじを変えたとき：画面の下の残りの日数と、開いているパネルを書き直す */
  V.refreshStatus = function () { if (!S) return; renderStatus(); if (S.panelTab === 'stats' || S.panelTab === 'ref') renderPanel(); };

  function panelRef() {
    const p = P();
    const memo = h('textarea', {
      class: 'input memo', rows: 5, value: S.ch.memo, placeholder: 'この話のメモ（プロット、書きたい場面、伏線など）',
      oninput: (e) => { S.ch.memo = e.target.value; App().touch(); },
    });
    const results = h('div', { class: 'ref-list' });
    const search = h('input', { class: 'input', type: 'search', placeholder: '人物・場所・用語・生物を検索', 'aria-label': '設定資料を検索' });
    const render = () => {
      clear(results);
      const q = search.value.trim();
      const list = p.entries.filter((e) => !q || e.name.indexOf(q) >= 0 || (e.reading || '').indexOf(q) >= 0 || e.aliases.some((a) => a.indexOf(q) >= 0));
      if (!list.length) results.appendChild(h('p', { class: 'muted small' }, p.entries.length ? '見つかりません' : '設定資料はまだありません'));
      // この話に出てくる項目を上に（多く出てくる順）。出てこない項目はその下に
      let here = {};
      try { here = (NS.Consistency.countMentionsByEntry([S.ch.body || ''], p.entries)[0]) || {}; } catch (err) { here = {}; }
      const order = list.map((e, i) => ({ e, i, n: here[e.id] || 0 })).sort((a, b) => (b.n > 0) - (a.n > 0) || b.n - a.n || a.i - b.i);
      let divided = false;
      const anyHere = order.some((o) => o.n > 0);
      if (anyHere && !q) results.appendChild(h('div', { class: 'ref-divider small muted' }, 'この話に出てくる'));
      order.slice(0, 50).forEach(({ e, n }) => {
        if (anyHere && !q && !n && !divided) { divided = true; results.appendChild(h('div', { class: 'ref-divider small muted' }, 'この話には出てこない')); }
        results.appendChild(h('details', { class: 'ref-item' },
          h('summary', null,
            h('span', { class: 'type-badge t-' + e.type }, NS.Lore.TYPE_LABEL[e.type]),
            h('strong', null, e.name), e.reading ? h('span', { class: 'muted small' }, ' ' + e.reading) : null,
            n ? h('span', { class: 'ref-count', title: 'この話に出てくる回数（名前・別名）' }, n + '回') : null),
          h('div', { class: 'ref-body' },
            NS.Lore.summaryList(e, p),
            h('div', { class: 'row' },
              btn('本文に挿入', { small: true, onClick: () => putIn(e.name.replace(/[\s　]/g, '')) }),
              btn('開く', { small: true, ghost: true, onClick: () => App().navigate('lore', { id: e.id }) })))));
      });
    };
    search.addEventListener('input', render);
    render();
    const readings = NS.Readings ? NS.Readings.collect(p) : [];
    const readingBox = h('details', { class: 'sub-section' },
      h('summary', null, `登録した読み方（ルビ） ${readings.length}`),
      h('p', { class: 'small muted' }, 'アイデア帳に種類「読み方」で書いたもの、メモ中の 足《アルファ》 のような記法、設定資料の「読み」から集めています。ここにある読みのルビは添削で指摘しません。'),
      readings.length ? h('div', { class: 'reading-list' }, readings.map((r) => h('button', {
        type: 'button', class: 'reading-row', title: '本文に挿入', onclick: () => putIn('|' + r.base + '《' + r.reading + '》'),
      }, h('span', { html: T.rubyToHtml('|' + r.base + '《' + r.reading + '》', { vertical: false }) }), h('span', { class: 'muted small' }, r.source === 'lore' ? '設定資料' : 'アイデア帳')))) : null,
      btn('アイデア帳を開く', { small: true, ghost: true, icon: 'bulb', onClick: () => App().navigate('ideas', { tab: 'memo' }) }));
    // 技名（アイデア帳の種類「技名」）：押すと、ルビつきで本文に入る
    const skills = p.ideas.filter((i) => i.kind === '技名' && i.word);
    const skillBox = skills.length ? h('details', { class: 'sub-section skill-box' },
      h('summary', null, `技名 ${skills.length}`),
      h('p', { class: 'small idea-say' }, '押すと、本文に入ります（読みがあれば、ルビつき）。'),
      h('div', { class: 'reading-list' }, skills.map((i) => h('button', {
        type: 'button', class: 'reading-row', title: '本文に挿入', onclick: () => putIn(NS.Views.ideas.rubyOf(i)),
      }, h('span', { html: T.rubyToHtml(NS.Views.ideas.rubyOf(i), { vertical: false }) }), i.by ? h('span', { class: 'muted small' }, i.by) : null)))) : null;
    // 伏線（アイデア帳の種類「伏線」）
    const fs = p.ideas.filter((i) => i.kind === '伏線');
    const here = fs.filter((i) => i.plantedIn === S.ch.id || i.payoffIn === S.ch.id);
    const open = fs.filter((i) => !i.resolved);
    const chNo = (id) => { const k = p.chapters.findIndex((c) => c.id === id); return k < 0 ? '' : `第${k + 1}話`; };
    const fsRow = (i) => h('div', { class: 'fs-item' },
      h('label', { class: 'check small', title: '回収済みにする' }, h('input', {
        type: 'checkbox', checked: !!i.resolved, onchange: (e) => { i.resolved = e.target.checked; i.updatedAt = Date.now(); App().touch(); renderPanel(); },
      }), h('span', { class: i.resolved ? 'fs-done' : '' }, (i.body || '').split('\n')[0] || '（無題）')),
      h('span', { class: 'muted small' }, [i.plantedIn ? '張：' + chNo(i.plantedIn) : '', i.payoffIn ? '回収：' + chNo(i.payoffIn) : ''].filter(Boolean).join('　')));
    const fsBox = h('details', { class: 'sub-section', open: here.length > 0 },
      h('summary', null, `伏線　この話 ${here.length}・未回収 ${open.length}`),
      here.length ? h('div', { class: 'stack-sm' }, h('div', { class: 'small muted' }, 'この話で張る・回収する伏線'), here.map(fsRow)) : null,
      open.filter((i) => here.indexOf(i) < 0).length ? h('div', { class: 'stack-sm' }, h('div', { class: 'small muted' }, 'ほかの未回収の伏線'), open.filter((i) => here.indexOf(i) < 0).slice(0, 20).map(fsRow)) : null,
      !fs.length ? h('p', { class: 'small muted' }, 'アイデア帳で種類「伏線」としてメモし、張った話・回収する話を選ぶと、ここで確認できます。') : null,
      btn('アイデア帳を開く', { small: true, ghost: true, icon: 'bulb', onClick: () => App().navigate('ideas', { tab: 'memo' }) }));
    // 創作ノート：自分で書いたカードと、本文から書き出したもの（ここでは本文を読まない。前に創作ノートを開いたときの分を出す）
    const N = NS.Notes;
    const notes = N.sections(p).flatMap((s) => s.own.map((c) => ({ label: s.label, name: c.title || '（無題）', mine: true, rows: c.rows.map((r) => [r.k, r.v]), body: c.body.trim() }))
      .concat(s.found.map((g) => ({ label: s.label, name: g.name, rows: N.rows(p, g).map((r) => [r.label, r.vals.map((v) => v.text + (v.sure < N.SURE ? '？' : '')).join('、')]), body: N.quotes(p, g).map((q) => q.text).join('\n') }))));
    const noteBox = notes.length || N.isOn(p) ? h('details', { class: 'sub-section note-box' },
      h('summary', null, `創作ノート ${notes.length}`),
      h('div', { class: 'ref-list' }, notes.slice(0, 60).map((c) => h('details', { class: 'ref-item' },
        h('summary', null, h('span', { class: 'type-badge' }, c.label), h('strong', null, c.name), c.mine ? h('span', { class: 'note-mine' }, '自分で書いた') : null),
        h('div', { class: 'ref-body' },
          c.rows.length ? h('div', { class: 'note-rows' }, c.rows.map(([k, v]) => h('div', { class: 'note-row is-text' }, h('span', { class: 'note-k' }, k), h('div', { class: 'note-vs is-text' }, v)))) : null,
          c.body ? h('p', { class: 'note-body' }, c.body) : null,
          h('div', { class: 'row' }, btn('本文に挿入', { small: true, onClick: () => putIn(c.name.replace(/[\s　]/g, '')) }), btn('開く', { small: true, ghost: true, onClick: () => NS.NotesView.show(c.name) })))))),
      N.isOn(p) && !N.result(p) ? h('p', { class: 'small note-say' }, '本文から書き出したものは、創作ノートを一度開くと、ここにも出ます。') : null,
      btn('創作ノートを開く', { small: true, ghost: true, icon: 'bulb', onClick: () => App().navigate('ideas', { tab: 'notes' }) })) : null;
    return h('div', { class: 'stack-sm' }, h('h3', { class: 'panel-h' }, 'この話のメモ'), memo, fsBox, h('h3', { class: 'panel-h' }, '設定資料'), search, results, noteBox, skillBox, readingBox);
  }

  function panelStats() {
    const p = P();
    const st = T.stats(S.textarea.value);
    let total = 0;
    const rows = p.chapters.map((c, i) => {
      const n = countOf(c, c.id === S.ch.id ? S.textarea.value : c.body);
      total += n;
      return { i, c, n };
    });
    const pct = (v) => Math.round(v * 100) + '%';
    const goalTotal = p.goal.total || 0;
    const days = Object.keys(p.log).sort().slice(-14);
    const maxDay = Math.max(1, ...days.map((d) => Math.max(0, p.log[d].last - p.log[d].start)));
    const goalInput = (key, label) => UI.field(label, h('input', {
      class: 'input input-num', type: 'number', min: 0, step: 100, value: p.goal[key],
      onchange: (e) => { p.goal[key] = Math.max(0, parseInt(e.target.value, 10) || 0); App().touch(); renderStatus(); renderPanel(); },
    }));
    return h('div', { class: 'stack-sm' },
      h('h3', { class: 'panel-h' }, 'この話'),
      h('dl', { class: 'stat-grid' },
        stat('文字数（空白除く）', UI.fmtNum(st.charsNoSpace) + '字'),
        stat('原稿用紙換算', st.pages + '枚'),
        stat('会話文の割合', pct(st.dialogueRatio)),
        stat('漢字の割合', pct(st.kanjiRatio)),
        stat('文の数', UI.fmtNum(st.sentences)),
        stat('平均の文の長さ', st.avgSentence.toFixed(1) + '字'),
        stat('段落数', UI.fmtNum(st.paragraphs)),
        stat('読了目安', Math.max(1, Math.round(st.readingMinutes)) + '分')),
      h('p', { class: 'small muted' }, '漢字の割合は3割前後が読みやすいと言われます。'),
      h('h3', { class: 'panel-h' }, '作品全体'),
      h('div', { class: 'goal' },
        h('div', { class: 'goal-row' }, h('span', null, UI.fmtNum(total) + '字'), goalTotal ? h('span', { class: 'muted small' }, '目標 ' + UI.fmtNum(goalTotal) + '字') : null),
        goalTotal ? h('div', { class: 'meter big' }, h('span', { style: { width: Math.min(100, (total / goalTotal) * 100) + '%' } })) : null),
      h('div', { class: 'grid-2' }, goalInput('daily', '1日の目標（字）'), goalInput('total', '作品の目標（字）')),
      UI.field('締め切り', h('div', { class: 'row' },
        h('input', { class: 'input', type: 'date', value: p.goal.deadline || '', 'aria-label': '締め切りの日', onchange: (e) => {
          if (/^\d{4}-\d{2}-\d{2}$/.test(e.target.value)) p.goal.deadline = e.target.value; else delete p.goal.deadline;
          App().touch(); renderStatus(); renderPanel();
        } }),
        p.goal.deadline ? btn('', { icon: 'x', ghost: true, small: true, title: '締め切りを消す', onClick: () => { delete p.goal.deadline; App().touch(); renderStatus(); renderPanel(); } }) : null),
        '応募や更新の締め切り。作品の目標の字数まで、1日何字書けば間に合うかを出します'),
      (() => { const pc = App().pace(p.goal, total, p.log); return pc ? h('p', { class: 'pace-note small' + (pc.late ? ' late' : '') }, App().paceText(pc)) : null; })(),
      days.length ? h('div', null,
        h('h3', { class: 'panel-h' }, '最近の執筆量'),
        h('div', { class: 'day-bars', role: 'img', 'aria-label': '日ごとの執筆文字数' }, days.map((d) => {
          const v = Math.max(0, p.log[d].last - p.log[d].start);
          return h('div', { class: 'day-bar', title: d + '：' + UI.fmtNum(v) + '字' },
            h('span', { class: 'day-bar-fill', style: { height: Math.round((v / maxDay) * 100) + '%' } }),
            h('span', { class: 'day-bar-label' }, d.slice(8)));
        }))) : null,
      h('h3', { class: 'panel-h' }, '話ごとの文字数'),
      h('table', { class: 'mini-table' }, h('tbody', null, rows.map((r) => h('tr', { class: r.c.id === S.ch.id ? 'current' : '' },
        h('td', null, r.i + 1), h('td', null, r.c.title), h('td', { class: 'num' }, UI.fmtNum(r.n)))))));
  }

  function stat(label, value) {
    return h('div', { class: 'stat' }, h('dt', null, label), h('dd', null, value));
  }

  /** スプリントの途中か（新しい版に入れ替えて開き直すと、途中の記録が消えるため） */
  V.sprintRunning = () => !!SPRINT.end;
  NS.Views.write = V;
})(window.Tsuzuri = window.Tsuzuri || {});
