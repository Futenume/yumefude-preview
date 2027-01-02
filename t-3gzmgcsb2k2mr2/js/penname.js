if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — ペンネーム（書く人の名前。設定の「データ」で、1つ決めておく）
 *
 * 入る所 … 「書いた日の証拠」・電子書籍（EPUB）・Word・原稿用紙・プレビューの印刷・「新人賞に応募する」
 * 作品だけの名前（作品の author）があるときは、そちらを使う（別の名前で書いている作品のため）
 * 置く所 … 作品と同じ、端末の中の保存場所。アプリにロックをかけているときは、作品と同じように暗号化される。外へは送らない
 * 書くときの決まり：自分で入れる名前なので、「本人の証明」とは書かない
 */
(function (NS) {
  'use strict';
  /**
   * 数や名前が入る言葉を、画面の言葉に直す。
   * util.js を読み込まない所（単体テストなど）でも動くように、無いときは {n} を中身に置きかえるだけにする。
   */
  const tf = (s, v) => (NS.UI && NS.UI.tf ? NS.UI.tf(s, v) : String(s).replace(/\{(\w+)\}/g, (m, k) => (v && k in v ? String(v[k]) : m)));
  const KEY = 'penName';
  const MAX = 100;
  const listeners = new Set();
  let name = '';

  /** 1行の名前にそろえる：改行やタブは空白にし、文字の向きを変える、見えない記号は入れない */
  function clean(s) {
    const t = (typeof s === 'string' ? s : '')
      .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
    return [...t].slice(0, MAX).join('').trim();
  }
  /** 作品だけの名前（なければ ''） */
  const own = (p) => (p && typeof p.author === 'string' ? p.author.trim() : '');
  /** その作品で使う名前：作品だけの名前があれば、それ。なければ、ペンネーム */
  const of = (p) => own(p) || name;
  const tell = () => listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });

  /** 保存場所から読む（アプリを開いたとき・証拠を残すとき・別のタブから戻ったとき）。読めないときは、いま覚えている名前のまま */
  async function load() {
    try {
      const v = await NS.Store.get(KEY); const got = clean(v && typeof v === 'object' ? v.name : '');
      if (got !== name) { name = got; tell(); }
    } catch (e) { if (!e || e.code !== 'LOCKED') console.warn(e); }
    return name;
  }
  async function set(s) {
    const next = clean(s);
    if (next) await NS.Store.set(KEY, { v: 1, name: next }); else await NS.Store.del(KEY);
    name = next; tell();
    return name;
  }
  /** 書き出しの画面で入れた名前を覚える：作品にまだ名前がなく、ペンネームとも違うときだけ、その作品の名前にする */
  function learn(p, s) {
    const v = clean(s);
    if (!p || !v || own(p) || v === name) return;
    p.author = v; NS.App.touch();
  }

  // ───── 画面 ─────
  /** 名前を決める・変える。p … いま開いている作品（あれば「この作品だけで使う」も選べる）。変えたら true */
  function edit(p) {
    const UI = NS.UI, { h, toast } = UI;
    const mine = own(p);
    const only = p ? h('input', { type: 'checkbox', checked: !!mine && !!name && mine !== name }) : null;
    // 印を付けたり外したりしたら、欄の中も、その名前に替える（打ちかえたあとは、そのまま）
    const start = () => (only && only.checked ? mine || name : name || mine);
    let shown = start();
    const input = h('input', { class: 'input', type: 'text', value: shown, maxlength: MAX, placeholder: '例：夜野ことり', autocomplete: 'off', enterkeyhint: 'done' });
    if (only) only.addEventListener('change', () => { if (input.value === shown) { shown = start(); input.value = shown; } });
    return new Promise((done) => {
      let changed = false, close = null;
      const save = async () => {
        const v = clean(input.value);
        try {
          if (only && only.checked) {
            changed = v !== mine;
            if (changed) { p.author = v; NS.App.touch(); toast(v ? `「${p.title}」で使う名前を「${v}」にしました` : `「${p.title}」だけの名前を、やめました`, 'success'); }
          } else {
            changed = v !== name || !!mine;
            if (v !== name) await set(v);
            if (mine) { p.author = ''; NS.App.touch(); }
            if (changed) toast(v ? `ペンネームを「${v}」にしました` : 'ペンネームを消しました', 'success');
          }
        } catch (e) { changed = false; toast('ペンネームを保存できませんでした：' + ((e && e.message) || e), 'error'); return false; }
        if (changed) tell();
        return true;
      };
      input.addEventListener('keydown', async (e) => {
        if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
        e.preventDefault();
        if (await save()) close();
      });
      close = UI.modal({
        title: 'ペンネーム', typing: true, onClose: () => done(changed),
        body: h('div', { class: 'stack pen-edit' },
          UI.field('ペンネーム', input),
          only ? h('label', { class: 'check' }, only, h('span', null, `「${p.title}」だけで使う`)) : null,
          h('ul', { class: 'bk-notes' }, [
            '「書いた日の証拠」・電子書籍・Word・原稿用紙・新人賞の応募に、自動で入ります。',
            '投稿サイトや X と同じ名前にすると、証拠を見せるときに、つながりが伝わりやすくなります。',
            '自分で入れる名前なので、だれが書いたかの証明にはなりません。',
            'この端末の中だけに置きます。外へは送りません。'].map((t) => h('li', null, t)))),
        actions: [{ label: 'キャンセル', ghost: true }, { label: '決める', primary: true, onClick: save }],
      });
    });
  }

  /** 設定の「データ」に出す */
  function section() {
    const { h, btn } = NS.UI;
    // 変わるのは中の文字だけ（ボタンを作り直すと、決めたあとに、キーボードの位置が戻れない）
    const now = h('strong', { class: 'pen-now' }), only = h('p', { class: 'small' });
    const go = btn('ペンネームを決める', { icon: 'pen', small: true, class: 'pen-go', onClick: () => edit(NS.App.project) });
    const box = h('div', { class: 'stack-sm pen-name' },
      h('h3', { class: 'form-section' }, 'ペンネーム'), h('div', { class: 'pen-row' }, now, go), only,
      h('p', { class: 'small' }, '「書いた日の証拠」・電子書籍・Word・原稿用紙・新人賞の応募に、自動で入ります。この端末の中だけに置き、外へは送りません。'));
    const draw = () => {
      const p = NS.App.project, mine = own(p);
      now.textContent = name || tf('まだ決めていません');
      go.querySelector('span').textContent = tf(name ? '変える' : 'ペンネームを決める');
      only.hidden = !mine || mine === name;
      only.textContent = only.hidden ? '' : tf('いま開いている「{title}」には、この作品だけの名前「{name}」が入ります。', { title: p.title, name: mine });
    };
    draw();
    // 画面から外れたら、知らせを受けるのをやめる（最初の1回は、画面に入る前に描く）
    const on = () => { if (!box.isConnected) { listeners.delete(on); return; } draw(); };
    listeners.add(on);
    return box;
  }

  /** 書き出しの画面の、名前の欄の下に出すひとこと（決めてあるときは、何も出さない） */
  const hint = () => (name ? undefined : '設定の「データ」で「ペンネーム」を決めておくと、いつも入ります。');

  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && NS.App && NS.App.route) load(); });

  NS.PenName = { KEY, MAX, load, set, clean, own, of, learn, edit, section, hint, get value() { return name; }, listen(fn) { listeners.add(fn); return () => listeners.delete(fn); } };
})(typeof window !== 'undefined' ? (window.Tsuzuri = window.Tsuzuri || {}) : (globalThis.Tsuzuri = globalThis.Tsuzuri || {}));
