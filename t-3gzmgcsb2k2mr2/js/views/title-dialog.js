if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 「題名を調べる」の画面（しらべるのは js/titlecheck.js）
 * 本人の要望（#280）：小説のタイトルと同じ・似たものが、もうあるかを調べる
 *
 * ・まず、この端末の中だけで調べる（採点の基準にしている人気作と、自分の作品の題名）。通信はしない
 * ・外の検索は、ボタンを押したときだけ、その検索のページが新しいタブで開く。押す前に、何が送られるかを画面に書く
 * ・本文・設定・ペンネームは、どこにも送らない。投稿サイトの中身を、夢筆が自動で読み取ることもしない
 * ・見つからなかったときは「見つかりませんでした」とだけ書く。「どこにもない」とは書かない
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, icon, btn, clear } = UI;

  const newTab = () => h('span', { class: 'visually-hidden' }, '（新しいタブで開きます）');

  /** 調べた結果の、1つ分の札 */
  function card(r, kind) {
    const sub = [];
    if (r.author) sub.push(r.author);
    if (r.year) sub.push(r.year + '年');
    if (r.label) sub.push(r.label);
    return h('div', { class: 'tt-hit tt-' + kind },
      h('strong', null, r.title),
      sub.length ? h('div', { class: 'muted small' }, sub.join('・')) : null);
  }

  /** 結果のまとまり（同じ題名・とても近い・一部が同じ） */
  function group(title, note, rows, kind) {
    if (!rows.length) return null;
    return h('div', { class: 'tt-group' },
      h('h4', null, title, h('span', { class: 'muted small' }, UI.tf('　{n}件', { n: rows.length }))),
      note ? h('p', { class: 'muted small' }, note) : null,
      h('div', { class: 'tt-hits' }, ...rows.map((r) => card(r, kind))));
  }

  /**
   * 題名を調べる画面を出す。
   *   title … 最初に入れておく題名　project … 今の作品（自分の作品の比べから外す）
   */
  async function open(opts) {
    const o = opts || {};
    const TC = NS.TitleCheck;
    if (!TC) { UI.toast('題名しらべを読み込めませんでした'); return; }
    const works = (NS.ScoringWorks && NS.ScoringWorks.WORKS) || [];
    let mine = [];
    try { mine = (await NS.Store.listProjects()) || []; } catch (e) { mine = []; }

    const input = h('input', { type: 'text', class: 'tt-input', value: o.title || '', placeholder: '調べたい題名', 'aria-label': '調べたい題名' });
    const out = h('div', { class: 'tt-out', role: 'status', 'aria-live': 'polite' });
    const outside = h('div', { class: 'tt-outside' });

    /** 外の検索のボタンを作り直す（題名が変わったら、アドレスも変える） */
    function drawOutside(t) {
      clear(outside);
      const ls = TC.links(t);
      if (!ls.length) { outside.appendChild(h('p', { class: 'muted small' }, '題名を入れると、外の検索のボタンが出ます。')); return; }
      outside.appendChild(h('p', { class: 'tt-warn' }, icon('alert', 14),
        h('span', null, '押すと、その検索のページが新しいタブで開き、', h('strong', null, '題名だけ'), 'が、その検索サイトに送られます。本文・設定・ペンネームは送りません。夢筆から自動で送ることは、ありません。')));
      outside.appendChild(h('div', { class: 'tt-links' }, ...ls.map((l) => h('a', {
        class: 'btn btn-sm tt-link', href: l.url, target: '_blank', rel: 'noopener noreferrer', title: l.note,
      }, l.name, icon('external', 13), newTab()))));
      outside.appendChild(h('div', { class: 'tt-self' },
        btn('題名をコピー', {
          icon: 'copy', small: true, ghost: true,
          onClick: async () => {
            try { await navigator.clipboard.writeText(t); UI.toast('題名をコピーしました'); }
            catch (e) { UI.toast('コピーできませんでした。題名の欄から選んで、コピーしてください'); }
          },
        }),
        h('span', { class: 'muted small' }, '　それぞれの場所で、自分で探すとき：'),
        ...TC.SITES.map((s) => h('a', { class: 'tt-site', href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.name, icon('external', 12), newTab()))));
    }

    /** この端末の中だけで調べて、結果を出す */
    function run() {
      const t = input.value.trim();
      clear(out);
      drawOutside(t);
      if (!t) { out.appendChild(h('p', { class: 'muted' }, '調べたい題名を入れてください。')); return; }
      const r = TC.check(t, { works, mine, skipId: o.project && o.project.id });
      const hits = r.same.length + r.near.length + r.part.length + r.mine.length;
      out.appendChild(h('p', { class: 'tt-sum' + (hits ? ' tt-sum-hit' : '') },
        icon(hits ? 'alert' : 'check', 15),
        h('span', null, hits
          ? `「${t}」と、同じか近い題名が ${hits} 件ありました。`
          : UI.tf('夢筆の中では、「{title}」と同じ題名は見つかりませんでした。', { title: t }))));
      if (!hits) {
        out.appendChild(h('p', { class: 'muted small' }, `調べたのは、採点の基準にしている人気作 ${r.checked} 作と、あなたの作品の題名だけです。これは「どこにもない」という意味ではありません。下のボタンで、外の検索も見てみてください。`));
      }
      const put = (el) => { if (el) out.appendChild(el); };
      put(group('自分の作品の中に、同じ題名があります', '同じ名前の作品が2つあると、どちらか分からなくなります。', r.mine.map((m) => ({ title: m.title, author: '', year: '', label: m.same ? '同じ題名' : 'とても近い' })), 'mine'));
      put(group('同じ題名の本', 'かな・記号・空白のちがいは、同じものとして数えています。', r.same, 'same'));
      put(group('とても近い題名の本', '1〜2字ちがいなど、まちがえられやすい題名です。', r.near, 'near'));
      put(group('一部が同じ題名の本', '題名の一部が、そのまま入っています。', r.part, 'part'));
      if (hits) {
        out.appendChild(h('details', { class: 'tt-advice' }, h('summary', null, '同じ題名があったとき、どうするか'),
          h('ul', { class: 'small' },
            h('li', null, '同じ題名でも、出せないとは限りません。ただ、探してもらいにくくなったり、ほかの作品とまちがえられたりすることがあります。'),
            h('li', null, 'よく知られている作品と同じ題名は、避けたほうが安心です。'),
            h('li', null, '副題（「〜」のあと）を足す、言い方を変える、人物や場所の名前を入れる、という直し方があります。'),
            h('li', null, '新人賞に応募するときは、その賞の決まりに、題名の注意が書かれていることがあります。送る前に、公式ページで確かめてください。'))));
      }
    }

    let timer = 0;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); run(); } });

    const body = h('div', { class: 'tt-body' },
      h('p', { class: 'muted small' }, '同じ題名や、よく似た題名の作品が、もうあるかを調べます。調べるのは、押したときだけです。'),
      h('div', { class: 'tt-row' }, input, btn('調べる', { icon: 'search', primary: true, onClick: run })),
      out,
      h('h4', { class: 'tt-h' }, '外の検索でも調べる'),
      outside);

    let close = null;
    close = UI.modal({
      title: '題名を調べる',
      body,
      wide: true,
      typing: true,
      actions: [btn('閉じる', { onClick: () => { if (close) close(); } })],
    });
    run();
    setTimeout(() => { try { input.focus(); } catch (e) { /* スマホでキーボードが出ないことがある */ } }, 60);
    return close;
  }

  NS.TitleDialog = { open };
})(window.Tsuzuri = window.Tsuzuri || {});
