if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — ネタのメモ（どの作品にも入れない、思いつきの置き場）
 *
 * アイデア帳（js/views/ideas.js）は作品ごとです。まだ作品にしていない思いつきは、置く所がありませんでした。
 * ここは作品を作らなくても書けて、あとから好きな作品のアイデア帳へ取り込めます。
 *
 * 置く所 … 作品と同じ、端末の中の保存場所（Store の 'neta'）。アプリにロックをかけているときは、
 *          作品と同じように暗号化されます。外へは送りません。
 * 画面   … js/views/neta.js（「作品」の一覧と、アイデア帳から開く）
 */
(function (NS) {
  'use strict';
  const KEY = 'neta';
  /** 取り込んだときに、そのままアイデア帳の種類になる。作品の中身（話・人物）を指す種類は、ここには置かない */
  const KINDS = ['アイデア', '台詞', 'シーン', '設定', 'タイトル案', '資料'];
  const MAX_BODY = 20000;
  const MAX_ITEMS = 2000;
  const MAX_TAGS = 20;

  const listeners = new Set();
  let list = null;   // 読めていないときは null（ロック中など）
  let loading = null;

  const tell = () => listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  const now = () => Date.now();
  const uid = () => (NS.UI && NS.UI.uid ? NS.UI.uid('n') : 'n' + now().toString(36) + Math.random().toString(36).slice(2, 8));

  /** 見えない記号や、行の向きを変える記号を外す（1行の言葉に使う） */
  function oneLine(s, max) {
    const t = (typeof s === 'string' ? s : '')
      .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, ' ').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();
    return [...t].slice(0, max || 40).join('').trim();
  }
  /**
   * メモの本文：改行はそのまま。長すぎるものは切る。
   * 字の向きを変える記号（見た目と中身が食い違う）と、見えない記号は外す
   */
  function cleanBody(s) {
    const t = (typeof s === 'string' ? s : '').replace(/\r\n?/g, '\n')
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u2028\u2029]/g, '')
      .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
    return [...t].slice(0, MAX_BODY).join('').replace(/\s+$/, '');
  }
  const cleanKind = (k) => (KINDS.indexOf(k) >= 0 ? k : KINDS[0]);
  function cleanTags(v) {
    const from = Array.isArray(v) ? v : String(v == null ? '' : v).split(/[、,，\s#＃]+/);
    const out = [];
    from.forEach((t) => { const s = oneLine(t, 24); if (s && out.indexOf(s) < 0 && out.length < MAX_TAGS) out.push(s); });
    return out;
  }
  /** 取り込んだ作品の名前をそろえる。作品名には読点も空白も入るので、タグのようには分けない */
  function cleanInto(v) {
    if (!Array.isArray(v)) return [];
    const out = [];
    v.forEach((x) => { const s = oneLine(x, 60); if (s && out.indexOf(s) < 0 && out.length < 20) out.push(s); });
    return out;
  }
  /** 保存してあった形を、いまの形にそろえる（こわれていた所は、そのまま捨てずに直す） */
  function normItem(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const body = cleanBody(v.body);
    if (!body) return null;
    const t = Number(v.createdAt) || now();
    return {
      id: typeof v.id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(v.id) ? v.id : uid(),
      body, kind: cleanKind(v.kind), tags: cleanTags(v.tags), pinned: !!v.pinned,
      createdAt: t, updatedAt: Number(v.updatedAt) || t,
      // 取り込んだ作品の名前（いつ・どこへ入れたかが分かるように。作品を消しても、この字は残る）
      into: cleanInto(v.into),
    };
  }
  function normList(v) {
    const from = Array.isArray(v) ? v : (v && typeof v === 'object' && Array.isArray(v.list) ? v.list : []);
    const seen = new Set(); const out = [];
    for (const x of from) {
      const it = normItem(x);
      if (!it || seen.has(it.id)) continue;
      seen.add(it.id); out.push(it);
      if (out.length >= MAX_ITEMS) break;
    }
    return out;
  }

  /** 保存場所から読む。読めないとき（ロック中など）は null のまま */
  function load() {
    if (loading) return loading;
    loading = (async () => {
      try {
        list = normList(await NS.Store.get(KEY));
      } catch (e) {
        if (!e || e.code !== 'LOCKED') console.warn(e);
        list = null;
      }
      loading = null;
      tell();
      return list;
    })();
    return loading;
  }
  async function save() {
    if (!list) return;
    if (list.length) await NS.Store.set(KEY, { v: 1, list });
    else await NS.Store.del(KEY);
    tell();
  }

  const Neta = {
    KINDS,
    MAX_BODY,
    /** いま覚えているメモ（読めていなければ null）。画面は、これをそのまま書き換えず add/edit/remove を使う */
    get list() { return list; },
    get count() { return list ? list.length : 0; },
    load,
    on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    normList,
    cleanBody,
    cleanTags,

    /** 1つ足す（新しいものが上）。足したメモを返す */
    async add(body, kind, tags) {
      if (!list) await load();
      if (!list) throw new Error('メモを読み込めませんでした');
      const text = cleanBody(body);
      if (!text) return null;
      if (list.length >= MAX_ITEMS) throw new Error(`ネタのメモは ${MAX_ITEMS} 件までです。いらないものを消すか、作品に取り込んでください`);
      const it = { id: uid(), body: text, kind: cleanKind(kind), tags: cleanTags(tags), pinned: false, createdAt: now(), updatedAt: now(), into: [] };
      list.unshift(it);
      await save();
      return it;
    },
    /** 書き直す。patch は body・kind・tags・pinned・into のどれか */
    async edit(id, patch) {
      const it = list && list.find((x) => x.id === id);
      if (!it) return null;
      if ('body' in patch) { const b = cleanBody(patch.body); if (!b) return null; it.body = b; }
      if ('kind' in patch) it.kind = cleanKind(patch.kind);
      if ('tags' in patch) it.tags = cleanTags(patch.tags);
      if ('pinned' in patch) it.pinned = !!patch.pinned;
      if ('into' in patch) it.into = cleanInto(patch.into);
      it.updatedAt = now();
      await save();
      return it;
    },
    /** 消す（呼ぶ前に、本人に確かめること）。消した数を返す */
    async remove(ids) {
      if (!list) return 0;
      const set = new Set(Array.isArray(ids) ? ids : [ids]);
      const before = list.length;
      list = list.filter((x) => !set.has(x.id));
      if (list.length === before) return 0;
      await save();
      return before - list.length;
    },
    /** 作品のアイデア帳に入れる形にする（js/views/neta.js の「取り込む」で使う） */
    toIdea(it) {
      return {
        id: (NS.UI && NS.UI.uid ? NS.UI.uid('i') : 'i' + now().toString(36)),
        body: it.body, kind: it.kind, tags: it.tags.slice(), color: '', pinned: false,
        createdAt: it.createdAt, updatedAt: now(),
      };
    },
    /** バックアップに入れる形（メモが無いときは null） */
    pack() { return list && list.length ? { v: 1, list: list.map((x) => Object.assign({}, x, { tags: x.tags.slice(), into: x.into.slice() })) } : null; },
    /**
     * バックアップから戻す。同じ id のメモは、そのまま残す（上書きしない）。足した数を返す
     */
    async unpack(data) {
      const add = normList(data);
      if (!add.length) return 0;
      if (!list) await load();
      if (!list) throw new Error('メモを読み込めませんでした');
      const have = new Set(list.map((x) => x.id));
      const fresh = add.filter((x) => !have.has(x.id)).slice(0, Math.max(0, MAX_ITEMS - list.length));
      if (!fresh.length) return 0;
      list = list.concat(fresh);
      await save();
      return fresh.length;
    },
  };

  NS.Neta = Neta;
})(window.Tsuzuri = window.Tsuzuri || {});
