if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /**
 * 設定の「何話から」（話の途中で変わること）
 *   例：「第10話から髪が短い」「第20話で敵から仲間になる」
 *
 * 設定の中の持ち方： e.since = [{ id, field, ch, text }]
 *   field … どの欄か（'hair' などの欄の名前。自由に足した項目は 'custom:項目名'、メモは 'notes'）
 *   ch    … どの話からか（話の番号ではなく、話の id。並べ替えてもずれないように）
 *   text  … その話からの内容（空なら、そこから「書いていない」ことになる）
 *
 * 欄にいま書いてある内容は「第1話からの内容」として扱い、
 * ここで決めた話から、新しい内容に変わるものとして、本文と比べます。
 */
(function (NS) {
  'use strict';
  const KEY = 'since';
  const str = (v) => (v == null ? '' : String(v)).trim();
  const listOf = (e) => (e && Array.isArray(e[KEY]) ? e[KEY].filter((r) => r && typeof r === 'object') : []);

  /** その作品で、その話が何話目か（1から数える。見つからなければ 0） */
  function no(p, chId) {
    if (!p || !chId) return 0;
    const i = (p.chapters || []).findIndex((c) => c && c.id === chId);
    return i < 0 ? 0 : i + 1;
  }
  /** その話の名前（「第10話 出会い」） */
  function label(p, chId) {
    const n = no(p, chId); if (!n) return '';
    const c = p.chapters[n - 1]; const t = str(c && c.title);
    return `第${n}話` + (t ? '　' + t : '');
  }
  /** 「第10話から」（話が見つからないときは空） */
  const fromLabel = (p, chId) => (no(p, chId) ? `第${no(p, chId)}話から` : '');

  /** 設定ぜんぶの行（画面に出す順＝欄ごと・話の順） */
  function all(p, e) {
    return listOf(e).map((r) => Object.assign({}, r, { no: no(p, r.ch) })).sort((a, b) => (a.no || 9e9) - (b.no || 9e9));
  }
  /** その欄の行（話の順。話が消えている行は入れない） */
  function rows(p, e, field) {
    const f = str(field);
    return listOf(e).filter((r) => str(r.field) === f).map((r) => Object.assign({}, r, { no: no(p, r.ch) }))
      .filter((r) => r.no > 0).sort((a, b) => a.no - b.no);
  }
  /** その設定に「何話から」が付いているか */
  const has = (e, field) => (field == null ? listOf(e).length > 0 : listOf(e).some((r) => str(r.field) === str(field)));
  /** 数（画面の見出しに出す） */
  const count = (e) => listOf(e).length;

  /**
   * 本文と比べるための区切り。
   *   base … その欄にいま書いてある内容（第1話からの内容）
   *   返すもの：[{ from, until, text, ch }]　from … 何話目から（0 … 最初から）　until … 何話目の前まで（0 … 最後まで）
   */
  function spans(p, e, field, base) {
    const R = rows(p, e, field); const out = [];
    const first = R.length ? R[0].no : 0;
    if (!first || first > 1) out.push({ from: 0, until: first, text: str(base), ch: '' });
    R.forEach((r, i) => {
      const next = R[i + 1] ? R[i + 1].no : 0;
      if (next && next <= r.no) return; // 同じ話に2つあるときは、あとの行だけを使う
      out.push({ from: r.no, until: next, text: str(r.text), ch: r.ch });
    });
    return out.filter((x) => x.text);
  }
  /** その話の時点での内容（画面に出す用。no … 何話目か） */
  function at(p, e, field, base, n) {
    let v = str(base);
    rows(p, e, field).forEach((r) => { if (!n || r.no <= n) v = str(r.text); });
    return v;
  }
  /** その話で、設定が変わるか（本文の画面の知らせに使う） */
  const changesAt = (p, e, n) => all(p, e).filter((r) => r.no === n);

  /** その話のときに見るものか（item や fact に付けた from・until で決める。n が 0（何話目か分からない）なら、ぜんぶ見る） */
  const inChapter = (x, n) => !x || !n || ((!x.from || n >= x.from) && (!x.until || n < x.until));

  /** 行を足す（id を付けて返す） */
  function add(e, row) {
    if (!e) return null;
    if (!Array.isArray(e[KEY])) e[KEY] = [];
    const r = { id: (NS.UI && NS.UI.uid ? NS.UI.uid('sc') : 'sc' + Date.now().toString(36)), field: str(row && row.field), ch: str(row && row.ch), text: str(row && row.text) };
    e[KEY].push(r); return r;
  }
  /** 行を消す */
  function remove(e, id) {
    if (!e || !Array.isArray(e[KEY])) return false;
    const i = e[KEY].findIndex((r) => r && r.id === id);
    if (i < 0) return false;
    e[KEY].splice(i, 1); if (!e[KEY].length) delete e[KEY]; return true;
  }
  /** 作品を書き出すときの1行（「髪：短い（第10話から）」） */
  const line = (p, r, labelOf) => `${labelOf ? labelOf(r.field) : r.field}：${str(r.text) || '（書いていない）'}（${fromLabel(p, r.ch) || '話が見つかりません'}）`;

  NS.Since = { KEY, no, label, fromLabel, all, rows, has, count, spans, at, changesAt, inChapter, add, remove, line };
})(window.Tsuzuri);
