if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 残した証拠を、まとめて見せる（「何日に何文字」の一覧）
 *
 * 画面と書き出しは js/views/dateproof-dialog.js。ここは、一覧の行と、いっしょに渡す説明・一覧のページを作る所
 * ・1行が、残した証拠1つ。古い順に並べ、前の記録から何文字増えたかを出す
 * ・日時は2つある。「残した日時」は書いた人の端末の時計、「確定した日時」は公開の記録（台帳）の時刻。ほかの人が確かめられるのは、確定した日時のほう
 * ・一覧のページは、ほかの人が開く。外から何も読み込まず、動く部品（スクリプト）も入れない。題名や名前は、必ずただの文字として入れる
 * ・書くときの決まり：「少しずつ書いた様子が伝わる」まで。「本人が書いた証明」とは書かない
 */
(function (NS) {
  'use strict';
  const SITE = 'https://opentimestamps.org/';
  const two = (n) => String(n).padStart(2, '0');
  const day = (t) => { const d = new Date(t); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
  const clock = (t) => { const d = new Date(t); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
  const jp = (t) => { const d = new Date(t); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`; };
  const num = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ',');
  /** 前の記録からの増え方：＋1,638／−120／±0 */
  const gain = (n) => (n > 0 ? '＋' + num(n) : n < 0 ? '−' + num(-n) : '±0');
  /** 端末の時計が、世界の標準の時刻から何時間ずれているか（日本は UTC+9） */
  const zone = (t) => { const m = -new Date(t).getTimezoneOffset(), a = Math.abs(m); return `UTC${m < 0 ? '−' : '+'}${Math.floor(a / 60)}${a % 60 ? ':' + two(a % 60) : ''}`; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /** 記録（js/dateproof.js の items）を、古い順の行にする。dir は、書き出すときのフォルダの名前 */
  function rows(items) {
    const list = items.slice().sort((a, b) => a.at - b.at), w = Math.max(2, String(list.length).length), last = list[list.length - 1];
    return list.map((it, i) => ({ it, no: i + 1, at: it.at, chars: it.chars, diff: i ? it.chars - list[i - 1].chars : null,
      state: !it.sent ? 'wait' : it.seen ? 'done' : 'sent',
      // いちばん新しい記録と、題名や名前が違うときだけ、その時のものを書く
      note: [it.title !== last.title ? `題名：${it.title}` : '', it.author !== last.author ? `名前：${it.author || 'なし'}` : ''].filter(Boolean).join('・'),
      dir: `${String(i + 1).padStart(w, '0')}_${day(it.at)}_${it.chars}字` }));
  }
  /** まとめ：何日から何日まで・何日分・何件 */
  function sum(list) {
    const first = list[0], last = list[list.length - 1];
    return { n: list.length, from: first.at, to: last.at, days: new Set(list.map((r) => day(r.at))).size, chars: last.chars, title: last.it.title || '無題', name: last.it.author,
      top: Math.max(1, ...list.map((r) => r.chars)), done: list.filter((r) => r.state === 'done').length };
  }
  /** 何日から何日まで（同じ年なら、2つ目の年は書かない） */
  const span = (s) => {
    const a = jp(s.from), b = jp(s.to), y = a.slice(0, a.indexOf('年') + 1);
    return (a === b ? a : `${a}から${b.startsWith(y) ? b.slice(y.length) : b}まで`) + `・${s.days}日分・${s.n}件`;
  };
  const stateText = (r) => (r.state === 'done' ? `${day(r.it.blockAt)} ${clock(r.it.blockAt)} ごろ` : r.state === 'sent' ? '確定待ち' : 'まだ送れていません');

  const LIMIT = 'だれが書いたかの証明や、裁判での保証ではありません。';
  const WHAT = ['1つの作品を、書いている途中で何回か残した記録です。', '記録の1つずつに、「確定した日時には、この文章がもうあった」ことを示す証明が付いています。', '並べて見ると、文章が少しずつ増えていった様子が分かります。', LIMIT];
  const TIMES = ['「残した日時」は、書いた人の端末の時計です。', '「確定した日時」は、公開の記録（ビットコインの台帳）の時刻です。あとから書きかえるのが、とても難しい記録です。ほかの人が確かめられるのは、こちらの日時です。'];
  const CHECK = [`${SITE} を開きます（英語のページです）。`, '「Stamp & Verify」の所に、確かめたいフォルダの「本文.txt.ots」を入れます。', '続けて、同じフォルダの「本文.txt」を入れます。', '「SUCCESS!」と出たら、いっしょに出る日付には、その文章がもうありました。'];
  const PENDING = '「pending」と出たときは、まだ確定していません。1日ほどたってから、もう一度試してください。ページの言葉は、変わることがあります。';
  const KEEP = '「本文.txt」は、1文字でも（空白や改行でも）変わると、合わなくなります。上書き保存はしないでください。';

  /** いっしょに渡す説明（パソコンのメモ帳でも読めるように、BOM つき UTF-8・改行は CRLF） */
  function readme(list) {
    const s = sum(list);
    return '\ufeff' + ['書き進めた記録（夢筆で書き出したもの）', '', `作品：${s.title}`, s.name ? `名前：${s.name}（書いた人が、自分で入れた名前です）` : null, `記録：${span(s)}`, '',
      '■ これは何か', ...WHAT, '',
      '■ 入っているもの', '・記録の一覧.html … 「何日に何文字」の一覧（ブラウザで開けます）', '・番号の付いたフォルダ … 記録1つずつ。「本文.txt」がその時の題名・名前・本文、「本文.txt.ots」がその証明（OpenTimestamps の形）です', KEEP, '',
      '■ 日時のこと', ...TIMES, '',
      '■ 確かめ方（記録1つずつ。だれでも、無料で確かめられます。夢筆は要りません）', ...CHECK.map((t, i) => `${i + 1}. ${t}`), PENDING, '',
      `■ 一覧（時刻は ${zone(s.to)}）`, ...list.map((r) => `${r.dir.split('_')[0]}　${day(r.at)} ${clock(r.at)}　${num(r.chars)}字${r.diff === null ? '' : `（${gain(r.diff)}）`}　確定した日時：${stateText(r)}${r.note ? `　${r.note}` : ''}`), '',
    ].filter((x) => x !== null).join('\r\n');
  }

  /** ブラウザで開ける一覧。1枚の紙にも印刷できる */
  const CSS = `:root{color-scheme:light}*{box-sizing:border-box}
body{margin:0;background:#fff;color:#1f2430;font:16px/1.8 "Hiragino Sans","Noto Sans JP","Yu Gothic UI","Meiryo",sans-serif}
main{max-width:860px;margin:0 auto;padding:28px 20px 48px}h1{margin:0;font-size:22px}h2{margin:32px 0 6px;font-size:16px}
p,ol{margin:6px 0}ol{padding-left:1.5em}a{color:#2c5d8f}.who{margin-top:12px;font-size:18px}.who b{margin-right:14px}.sub{color:#4c5566}
table{width:100%;margin-top:20px;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{padding:7px 10px 7px 0;border-bottom:1px solid #dfe3ea;text-align:left;vertical-align:top}
th{color:#4c5566;font-size:13px;font-weight:600;white-space:nowrap}td{white-space:nowrap}.r{text-align:right}.wide{width:34%;white-space:normal}.dir{font-size:13px;color:#4c5566}
.bar{display:block;height:7px;margin-top:11px;border-radius:0 4px 4px 0;background:#3f6fa3}.note{display:block;color:#4c5566;font-size:13px;white-space:normal}
@media(max-width:640px){thead{position:absolute;clip-path:inset(50%)}tr{display:grid;grid-template-columns:1fr auto auto;gap:0 12px;padding:9px 0;border-bottom:1px solid #dfe3ea}td{padding:0;border:0}.no{display:none}.wide{grid-column:1/-1;width:auto}.bar{margin-top:5px}.done::before{content:"確定 "}.done,.dir{grid-column:1/-1;font-size:13px;color:#4c5566}}
@media print{main{max-width:none;padding:0}tr{break-inside:avoid}.bar{print-color-adjust:exact;-webkit-print-color-adjust:exact}}`;
  function page(list) {
    const s = sum(list);
    const body = list.map((r) => `<tr><td class="no r">${r.no}</td><td>${day(r.at)} ${clock(r.at)}${r.note ? `<span class="note">${esc(r.note)}</span>` : ''}</td><td class="r">${num(r.chars)}字</td><td class="r">${r.diff === null ? '' : gain(r.diff)}</td>`
      + `<td class="wide"><span class="bar" style="width:${(r.chars / s.top * 100).toFixed(1)}%"></span></td><td class="done">${esc(stateText(r))}</td><td class="dir">${esc(r.dir)}</td></tr>`).join('\n');
    return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>書き進めた記録：${esc(s.title)}</title>
<style>
${CSS}
</style>
</head>
<body>
<main>
<h1>書き進めた記録</h1>
<p class="who"><b>${esc(s.title)}</b>${s.name ? `<span>名前：${esc(s.name)}</span>` : ''}</p>
<p>${span(s)}。いちばん新しい記録は、${num(s.chars)}字です。</p>
<table>
<thead><tr><th class="r">番号</th><th>残した日時</th><th class="r">文字数</th><th class="r">前より</th><th aria-label="文字数の線"></th><th>確定した日時</th><th>フォルダ</th></tr></thead>
<tbody>
${body}
</tbody>
</table>
<p class="sub">時刻は、書いた人の端末の時計（${zone(s.to)}）で書いています。文字数に、空白と改行は入りません。</p>
<h2>これは何か</h2>
${WHAT.map((t) => `<p>${esc(t)}</p>`).join('\n')}${s.name ? '\n<p>名前は、書いた人が自分で入れたものです。</p>' : ''}
<h2>日時のこと</h2>
${TIMES.map((t) => `<p>${esc(t)}</p>`).join('\n')}
<h2>確かめ方（だれでも、無料で確かめられます）</h2>
<ol>
<li><a href="${SITE}" rel="noopener noreferrer">OpenTimestamps の公式サイト</a>を開きます（英語のページです）。</li>
${CHECK.slice(1).map((t) => `<li>${esc(t)}</li>`).join('\n')}
</ol>
<p>${esc(PENDING)}</p>
<p>${esc(KEEP)}</p>
<p class="sub">この一覧は、フォルダの中の記録を見やすく並べたものです。証拠になるのは、フォルダの中の2つのファイルです。</p>
</main>
</body>
</html>
`;
  }

  NS.ProofBook = { rows, sum, span, page, readme, gain, day, clock, num, stateText, LIMIT };
})(typeof window !== 'undefined' ? (window.Tsuzuri = window.Tsuzuri || {}) : (globalThis.Tsuzuri = globalThis.Tsuzuri || {}));
