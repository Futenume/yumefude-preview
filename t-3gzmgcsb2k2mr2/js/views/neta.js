if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — ネタのメモの画面（中身は js/neta.js）
 *
 * 開く所 … 「作品」の一覧の「ネタのメモ」・アイデア帳の「ネタのメモ」
 * できること … 作品を作らずに書く／探す／直す／消す／好きな作品のアイデア帳へ取り込む（新しい作品を作って入れることもできる）
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, btn, clear, toast } = UI;
  const Neta = () => NS.Neta;

  let S = null; // { close, box, q, kind, picked:Set }

  /** 1行目を見出しにする（空なら「（空）」） */
  const head = (it) => (it.body.split('\n')[0] || '').trim() || '（空）';
  const rest = (it) => it.body.split('\n').slice(1).join('\n').trim();

  /** 取り込む先に選べる作品（ごみ箱のものは出さない） */
  async function works() {
    try { return await NS.Store.listProjects(); } catch (e) { return []; }
  }

  // ───────────── 取り込む ─────────────
  /**
   * メモを作品のアイデア帳に入れる。p は作品の中身（Store.loadProject したもの）。入れた数を返す
   * いま開いている作品のときは、画面の持っている中身をそのまま書き換える（保存の取りちがえを起こさないため）
   */
  async function putInto(p, items) {
    const open = NS.App.project && NS.App.project.id === p.id ? NS.App.project : null;
    const target = open || p;
    if (!Array.isArray(target.ideas)) target.ideas = [];
    items.forEach((it) => target.ideas.unshift(Neta().toIdea(it)));
    if (open) NS.App.touch(); else { target.updatedAt = Date.now(); await NS.Store.saveProject(target); }
    // どの作品に入れたかを、メモに残す（同じものを二度入れてしまわないように）
    for (const it of items) {
      const into = it.into.indexOf(target.title) >= 0 ? it.into : it.into.concat([target.title]);
      await Neta().edit(it.id, { into });
    }
    return items.length;
  }

  /** 入れる先を選んでもらう。選ばなければ null */
  async function pickWork(n) {
    const cur = NS.App.project;
    const all = await works();
    const others = all.filter((m) => !cur || m.id !== cur.id);
    return new Promise((done) => {
      let answered = false;
      const pick = (v) => { if (answered) return; answered = true; close(); done(v); };
      const row = (label, sub, fn, primary) => h('button', {
        type: 'button', class: 'neta-pick' + (primary ? ' primary' : ''), onclick: fn,
      }, h('span', { class: 'neta-pick-name' }, label), sub ? h('span', { class: 'small muted' }, sub) : null);
      const body = h('div', { class: 'neta-picks' },
        h('p', { class: 'small muted' }, UI.tf('メモ {n}件を、どの作品のアイデア帳に入れますか。', { n })),
        cur ? row(cur.title, 'いま開いている作品', () => pick({ id: cur.id })) : null,
        others.map((m) => row(m.title, UI.relTime(m.updatedAt), () => pick({ id: m.id }))),
        row('新しい作品を作って入れる', '作品名はあとから変えられます', () => pick({ fresh: true })));
      const close = UI.modal({ title: '取り込む先', body, actions: [{ label: 'やめる', ghost: true, onClick: () => pick(null) }], onClose: () => pick(null) });
    });
  }

  /** 選んだメモを取り込む（入れ先を聞いてから） */
  async function importThem(items) {
    if (!items.length) return;
    const where = await pickWork(items.length);
    if (!where) return;
    try {
      let p;
      if (where.fresh) {
        const t = await UI.prompt('新しい作品', head(items[0]).slice(0, 30), { placeholder: '作品名', okLabel: '作って入れる' });
        if (t == null) return;
        p = NS.Store.newProject(t.trim() || '無題の作品');
        NS.Store.normalize(p);
      } else {
        p = await NS.Store.loadProject(where.id);
        if (!p) { toast('その作品を開けませんでした', 'error'); return; }
      }
      const n = await putInto(p, items);
      if (where.fresh) await NS.Store.saveProject(p);
      if (S) { S.picked.clear(); render(); }
      if (NS.App.route === 'home') NS.App.refreshHome();
      if (NS.App.route === 'ideas' && NS.App.project && NS.App.project.id === p.id) NS.App.navigate('ideas', { tab: 'memo' });
      toast(UI.tf('{n}件を「{t}」のアイデア帳に入れました', { n, t: p.title }), null, {
        label: 'その作品を開く', onClick: () => { if (S) S.close(); NS.App.openProject(p.id, 'ideas'); },
      });
    } catch (e) {
      toast('取り込めませんでした：' + e.message, 'error');
    }
  }

  // ───────────── 画面 ─────────────
  function quickAdd() {
    const body = h('textarea', {
      class: 'input neta-input', rows: 3,
      placeholder: '作品を作らなくても、思いついたことをここに。\n例：雨の日にしか開かない古本屋の話',
    });
    const kind = h('select', { class: 'input', 'aria-label': '種類' }, Neta().KINDS.map((k) => h('option', { value: k }, k)));
    const tags = h('input', { class: 'input', type: 'text', placeholder: 'タグ（、区切り・なくてもよい）', 'aria-label': 'タグ' });
    const add = async () => {
      if (!body.value.trim()) { body.focus(); return; }
      try {
        await Neta().add(body.value, kind.value, tags.value);
        body.value = ''; tags.value = '';
        render(); body.focus();
        toast('メモしました');
      } catch (e) { toast('メモできませんでした：' + e.message, 'error'); }
    };
    body.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); add(); } });
    return h('section', { class: 'neta-add card' }, body,
      h('div', { class: 'row wrap' }, kind, tags, btn('メモする', { icon: 'plus', primary: true, onClick: add })));
  }

  /** メモ1つの札 */
  function card(it) {
    const on = S.picked.has(it.id);
    const check = h('input', {
      type: 'checkbox', checked: on, 'aria-label': '選ぶ：' + head(it),
      onchange: (e) => { if (e.target.checked) S.picked.add(it.id); else S.picked.delete(it.id); render(); },
    });
    const more = rest(it);
    return h('article', { class: 'neta-card card' + (on ? ' picked' : '') + (it.pinned ? ' pinned' : '') },
      h('label', { class: 'neta-check' }, check),
      h('div', { class: 'neta-main' },
        h('div', { class: 'neta-head' }, head(it)),
        more ? h('div', { class: 'neta-rest small' }, more) : null,
        h('div', { class: 'neta-meta small muted' },
          h('span', { class: 'chip static' }, it.kind),
          it.tags.map((t) => h('span', { class: 'chip static' }, '#' + t)),
          h('span', null, UI.relTime(it.updatedAt)),
          it.into.length ? h('span', { class: 'neta-into' }, UI.tf('取り込み済み：{t}', { t: it.into.join('・') })) : null)),
      h('div', { class: 'neta-acts' },
        btn('', { icon: 'pin', ghost: true, small: true, title: it.pinned ? 'ピン留めをやめる' : '上に留める', class: it.pinned ? 'on' : '', onClick: async () => { await Neta().edit(it.id, { pinned: !it.pinned }); render(); } }),
        btn('', { icon: 'pen', ghost: true, small: true, title: '書き直す', onClick: () => editOne(it) }),
        btn('取り込む', { icon: 'download', small: true, title: '作品のアイデア帳に入れる', onClick: () => importThem([it]) }),
        btn('', { icon: 'trash', ghost: true, small: true, title: '消す', onClick: () => removeThem([it]) })));
  }

  /** 書き直す */
  function editOne(it) {
    const body = h('textarea', { class: 'input', rows: 8, value: it.body });
    const kind = h('select', { class: 'input', 'aria-label': '種類' }, Neta().KINDS.map((k) => h('option', { value: k, selected: k === it.kind }, k)));
    const tags = h('input', { class: 'input', type: 'text', value: it.tags.join('、'), 'aria-label': 'タグ' });
    UI.modal({
      title: 'メモを書き直す', typing: true,
      body: h('div', { class: 'stack' }, body, h('div', { class: 'row wrap' }, kind, tags)),
      actions: [
        { label: 'やめる', ghost: true },
        { label: '直す', primary: true, onClick: async () => {
          if (!body.value.trim()) { toast('中身を書いてください'); return false; }
          await Neta().edit(it.id, { body: body.value, kind: kind.value, tags: tags.value });
          render(); toast('直しました');
        } },
      ],
    });
    setTimeout(() => body.focus(), 0);
  }

  /** 消す（かならず先に確かめる） */
  async function removeThem(items) {
    if (!items.length) return;
    const one = items.length === 1;
    const ok = await UI.confirm(
      (one ? UI.tf('メモ「{t}」を消します。', { t: head(items[0]).slice(0, 30) }) : UI.tf('選んだメモ {n}件を消します。', { n: items.length }))
        + '消したメモは元に戻せません。作品のアイデア帳に取り込んだものは、そちらに残ります。',
      { title: 'メモを消す', okLabel: '消す', danger: true });
    if (!ok) return;
    const n = await Neta().remove(items.map((x) => x.id));
    items.forEach((x) => S.picked.delete(x.id));
    render();
    if (NS.App.route === 'home') NS.App.refreshHome();
    toast(UI.tf('{n}件消しました', { n }));
  }

  function shown() {
    const all = Neta().list || [];
    const q = S.q.trim();
    return all
      .filter((it) => (!S.kind || it.kind === S.kind)
        && (!q || it.body.indexOf(q) >= 0 || it.tags.some((t) => t.indexOf(q) >= 0)))
      .sort((a, b) => (b.pinned - a.pinned) || (b.updatedAt - a.updatedAt));
  }

  function render() {
    if (!S) return;
    clear(S.box);
    const all = Neta().list;
    if (!all) {
      S.box.appendChild(h('div', { class: 'empty' }, 'メモを読み込めませんでした。アプリにロックをかけているときは、先にロックを外してください。'));
      return;
    }
    S.box.appendChild(quickAdd());

    const list = shown();
    const chip = (label, active, onClick) => h('button', { type: 'button', class: 'chip' + (active ? ' active' : ''), onclick: onClick }, label);
    const search = h('input', {
      class: 'input', type: 'search', placeholder: 'メモを探す', value: S.q, 'aria-label': 'メモを探す',
      oninput: (e) => { S.q = e.target.value; render(); },
    });
    if (all.length) {
      S.box.appendChild(h('div', { class: 'neta-filters' }, search,
        h('div', { class: 'chips' },
          chip('すべて', !S.kind, () => { S.kind = ''; render(); }),
          Neta().KINDS.filter((k) => all.some((it) => it.kind === k)).map((k) => chip(k, S.kind === k, () => { S.kind = S.kind === k ? '' : k; render(); })))));
    }

    // 選んだものへの、まとめた操作
    const picked = list.filter((it) => S.picked.has(it.id));
    if (picked.length) {
      S.box.appendChild(h('div', { class: 'neta-bar' },
        h('span', null, UI.tf('{n}件を選んでいます', { n: picked.length })),
        btn('まとめて取り込む', { icon: 'download', primary: true, small: true, onClick: () => importThem(picked) }),
        btn('まとめて消す', { icon: 'trash', ghost: true, small: true, danger: true, onClick: () => removeThem(picked) }),
        btn('選ぶのをやめる', { ghost: true, small: true, onClick: () => { S.picked.clear(); render(); } })));
    }

    if (!list.length) {
      S.box.appendChild(h('div', { class: 'empty' }, all.length
        ? '探している言葉のメモはありません。'
        : 'まだメモがありません。作品を作る前の思いつきを、ここに置いておけます。あとから、好きな作品のアイデア帳に入れられます。'));
      return;
    }
    const grid = h('div', { class: 'neta-grid' });
    list.forEach((it) => grid.appendChild(card(it)));
    S.box.appendChild(grid);
  }

  /** 画面を開く */
  async function open() {
    if (S && S.box.isConnected) return;       // もう開いている
    // 開いたまま、ダイアログだけ外されることがある（ほかの画面を閉じるときなど）。その時は開き直す
    if (S) { try { S.close(); } catch (e) { /* もう無い */ } S = null; }
    const box = h('div', { class: 'neta' }, h('div', { class: 'empty' }, '読み込んでいます…'));
    const close = UI.modal({
      title: 'ネタのメモ', body: box, wide: true,
      onClose: () => { S = null; if (NS.App.route === 'home') NS.App.refreshHome(); },
    });
    S = { close, box, q: '', kind: '', picked: new Set() };
    await Neta().load();
    render();
  }

  NS.NetaView = { open, render };
})(window.Tsuzuri = window.Tsuzuri || {});
