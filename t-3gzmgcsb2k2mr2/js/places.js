if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 画面の「ある所」と、そこを開くこと
 *
 * 「お知らせ」（js/news.js）と「質問する」（js/views/ask.js）の、「〇〇を開く」のボタンで使う。
 * 1つの所：path … どこにあるか（ボタンに書く。画面のタブやボタンと同じ言葉）
 *          work … 作品を開いているときだけ行ける
 *          go … 開く　label … ボタンの文（無ければ「〇〇を開く」）
 */
(function (NS) {
  'use strict';

  const A = () => NS.App;
  const lore = (tab) => () => A().navigate('lore', { tab });
  const settings = (tab) => () => A().openSettings(tab);
  /** 執筆の画面にして（もう出ていれば、そのまま）、続きをする */
  const write = (then) => () => {
    if (A().route !== 'write') A().navigate('write');
    if (then) then(NS.Views.write);
  };
  const panel = (tab) => write((W) => W.openPanel(tab));
  /** いま開いている話（書き出しの画面に渡す） */
  const chapter = () => ({ chapterId: (A().currentChapter() || {}).id });

  const LIST = {
    home: { path: '「作品」の一覧', go: () => A().navigate('home') },
    news: { path: '「お知らせ」', go: () => NS.News.open() },
    help: { path: '「使い方」', go: () => NS.Tour.menu() },
    ask: { path: '「質問する」', go: () => NS.AskView.open() },
    rights: { path: '「権利と、使うときの決まり」', go: () => NS.Rights.open() },
    marks: { path: '「使い方」の「かっこ・記号と読点の使い方」', label: 'かっこ・記号と読点の使い方を開く', go: () => NS.Marks.open() },
    commaspot: { path: '「使い方」の「かっこ・記号と読点の使い方」', label: '読点のおすすめを開く', go: () => NS.Marks.open('comma') },
    rename: { path: '名前のこと', label: '名前のことをくわしく', go: () => A().showRenameHelp() },
    import: { path: '「テキストを取り込む」', go: () => NS.ImportDialog.open({ mode: 'new' }) },
    neta: { path: '「作品」の一覧の「ネタのメモ」', go: () => NS.NetaView.open() },

    // 執筆
    write: { path: '「執筆」', work: true, go: write() },
    chapters: { path: '執筆の「話の一覧」', work: true, go: write((W) => W.openChapters()) },
    find: { path: '執筆の「検索・置換」', work: true, go: write((W) => W.openFind()) },
    history: { path: '執筆の「版の保存と履歴」', work: true, go: write((W) => W.openHistory()) },
    proof: { path: '執筆の「添削」', work: true, go: panel('proof') },
    cons: { path: '執筆の「設定チェック」', work: true, go: panel('cons') },
    aipanel: { path: '執筆の「AI」', work: true, go: panel('ai') },
    refpanel: { path: '執筆の「資料」', work: true, go: panel('ref') },
    stats: { path: '執筆の「統計」', work: true, go: panel('stats') },
    preview: { path: 'プレビュー', work: true, go: () => NS.Preview.open(chapter()) },
    dict: { path: '辞書', go: () => { if (A().route === 'write' && NS.Views.write.openDict) NS.Views.write.openDict(); else NS.Dict.openModal(''); } },

    // 設定資料
    lore: { path: '「設定資料」', work: true, go: () => A().navigate('lore') },
    person: { path: '設定資料の「人物」', work: true, go: () => {
      // 人物がいれば、1人目を開く（新しい欄は、人物の画面の中にあるため）
      const one = (A().project.entries || []).find((e) => e.type === 'character');
      A().navigate('lore', one ? { id: one.id } : { tab: 'character' });
    } },
    since: { path: '設定資料 → 人物などを開く →「話の途中で変わること」', work: true, label: '話の途中で変わること', go: () => {
      // 設定を1つ開く（「話の途中で変わること」は、設定の中にあるため）
      const one = (A().project.entries || []).find((e) => e.type === 'character') || (A().project.entries || [])[0];
      A().navigate('lore', one ? { id: one.id } : { tab: 'character' });
      setTimeout(() => { const el = document.querySelector('.since-box'); if (el) el.scrollIntoView({ block: 'start' }); }, 80); // 欄の下のほうにあるので、そこまで動かす
    } },
    place: { path: '設定資料の「場所」', work: true, go: lore('place') },
    term: { path: '設定資料の「用語」', work: true, go: lore('term') },
    org: { path: '設定資料の「組織」', work: true, go: lore('org') },
    creature: { path: '設定資料の「生物」', work: true, go: lore('creature') },
    relmap: { path: '設定資料の「相関図」', work: true, go: lore('relmap') },
    glyph: { path: '設定資料の「文字・魔法陣」', work: true, go: lore('sigil') },
    rules: { path: '設定資料の「世界観ルール」', work: true, go: lore('rules') },
    timeline: { path: '設定資料の「年表」', work: true, go: lore('timeline') },
    cast: { path: '設定資料の「出番表」', work: true, go: lore('cast') },
    check: { path: '設定資料の「食い違い」', work: true, go: lore('check') },
    names: { path: '設定資料の「名前を考える」', work: true, go: () => { lore('character')(); NS.Views.lore.openNames(); } },

    // ほかの画面
    ideas: { path: '「アイデア」', work: true, go: () => A().navigate('ideas', { tab: 'memo' }) },
    notes: { path: '「アイデア」の「創作ノート」', work: true, go: () => A().navigate('ideas', { tab: 'notes' }) },
    plot: { path: '「プロット」', work: true, go: () => A().navigate('plot') },
    map: { path: '「地図」', work: true, go: () => A().navigate('map') },
    score: { path: '「採点」', work: true, go: () => NS.ScoreView.open() },
    titlecheck: { path: '画面の上の題名 →「題名を調べる」', work: true, go: () => NS.TitleDialog.open({ title: (A().project || {}).title, project: A().project }) },
    worklang: { path: '画面の上の題名 →「作品の言葉」', work: true, label: '作品の言葉', go: () => NS.WorkLangDialog.open(A().project) },

    // 書き出し
    export: { path: '「書き出し・バックアップ」', work: true, go: () => {
      // 画面の上のボタンを押したのと同じ（一覧は、そのボタンの下に出る）
      const b = document.querySelector('#top-actions [title="書き出し・バックアップ"]');
      if (b) b.click();
    } },
    publish: { path: '「投稿サイト用に書き出す」', work: true, go: () => NS.PublishDialog.open(chapter()) },
    docx: { path: '「Word（.docx）で書き出す」', work: true, go: () => NS.PublishDialog.openDocx(chapter()) },
    epub: { path: '「電子書籍（EPUB）で書き出す」', work: true, go: () => NS.PublishDialog.openEpub(chapter()) },
    manuscript: { path: '「原稿用紙・応募書式で印刷」', work: true, go: () => NS.Manuscript.open() },
    prize: { path: '「新人賞に応募する」', go: () => NS.PrizeDialog.open() },
    dateproof: { path: '「書いた日の証拠」', work: true, go: () => NS.DateProofDialog.open() },

    // 設定
    view: { path: '設定の「表示・入力」', go: settings('view') },
    shape: { path: '設定の「表示・入力」', go: () => {
      A().openSettings('view');
      // 設定を開くと、少しあとに最初の欄へ移る（js/util.js の modal）。そのあとで、「画面の形と向き」まで動かす（スマートフォンだけにある）
      setTimeout(() => { const el = document.querySelector('.shape-settings'); if (el) el.scrollIntoView({ block: 'start' }); }, 80);
    } },
    proofset: { path: '設定の「添削ルール」', go: settings('rules') },
    consset: { path: '設定の「設定チェック」', go: settings('cons') },
    ai: { path: '設定の「AI」', go: settings('ai') },
    security: { path: '設定の「セキュリティ」', go: settings('security') },
    data: { path: '設定の「データ」', go: settings('data') },
    penname: { path: '設定の「データ」の「ペンネーム」', label: '「ペンネーム」を開く', go: () => {
      A().openSettings('data');
      setTimeout(() => { const el = document.querySelector('.modal .pen-name'); if (el) el.scrollIntoView({ block: 'start' }); }, 80); // 上の shape と同じ
    } },
  };

  /** いま行ける所か（作品を開いていないと行けない所がある） */
  const can = (id) => !!LIST[id] && (!LIST[id].work || !!A().project);

  /**
   * 「〇〇を開く」のボタン。いま行けないときは「ある所：〇〇（作品を開くと使えます）」の文。
   * close … 行く前に、今の画面（ダイアログ）を閉じる。opts … { class, whereClass }
   */
  function button(id, close, opts) {
    const p = LIST[id]; if (!p) return null;
    const o = opts || {};
    if (!can(id)) return NS.UI.h('p', { class: 'small ' + (o.whereClass || 'place-where') }, 'ある所：' + p.path + '（作品を開くと使えます）');
    return NS.UI.btn(p.label || p.path + 'を開く', { icon: 'right', small: true, class: 'place-go ' + (o.class || ''), onClick: () => {
      close();
      // 設定の中から開いたときは、設定も閉じる。行き先が、その裏に隠れないように
      document.querySelectorAll('.modal-overlay').forEach((x) => { if (x.querySelector('.settings')) x.remove(); });
      p.go();
    } });
  }

  NS.Places = { LIST, can, button };
})(globalThis.Tsuzuri = globalThis.Tsuzuri || {});
