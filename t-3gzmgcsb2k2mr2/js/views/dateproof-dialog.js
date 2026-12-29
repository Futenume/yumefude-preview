if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 「書いた日の証拠」の画面（しくみは js/dateproof.js）
 *
 * 開く所：「書き出し・バックアップ」のメニュー、「版の保存と履歴」、設定の「データ」、「質問する」
 * はじめて開いたとき … 何が残り、何が外へ送られるかを先に見せて、「この作品で始める」を押すまで何も送らない
 * 始めたあと … 自動で残すかどうか・残した証拠の一覧・書き出し
 * 書くときの決まり：「証明できる」「裁判で勝てる」のように、できること以上に言わない（LIMIT の文を、どちらの画面にも出す）
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, btn, icon, toast, modal, clear } = UI;
  const D = () => NS.DateProof;

  const SITE = 'https://opentimestamps.org/';
  const NOTARY = 'https://www.koshonin.gr.jp/notary/ow10';
  const LIMIT = 'この日に、この文章があったことを示すものです。だれが書いたかの証明や、裁判での保証ではありません。';
  const MINE = '夢筆のサンプル作品では、使わないでください。自分で書いた作品で使ってください。';
  const TIME = '数時間から、長いと1日ほど';
  const FIRST = 8; // はじめに出す件数

  const out = (href, text) => h('a', { href, target: '_blank', rel: 'noopener noreferrer', class: 'dp-link' }, h('span', null, text), icon('external', 13), h('span', { class: 'visually-hidden' }, '（新しいタブで開きます）'));
  const steps = (list) => h('ol', { class: 'bk-steps' }, list.map((t) => h('li', null, h('span', null, t))));
  const notes = (list) => h('ul', { class: 'bk-notes' }, list.map((t) => h('li', null, t)));
  const when = (t) => UI.fmtDate(t, true);

  // ───── 説明 ─────
  const how = () => steps([
    '本文から、短い記号を作ります。記号から、本文は読めません。',
    'その記号だけを、外の記録所へ送ります。本文・題名・作者名は送りません。',
    `記録所が、あとから書きかえるのがとても難しい、公開の記録に入れます。${TIME}かかります。`]);
  const where = () => h('div', { class: 'stack-sm' },
    h('p', null, '送る先は、OpenTimestamps（オープン・タイムスタンプス）という、だれでも無料で使えるしくみの記録所です（3か所）。公開の記録は、ビットコインの台帳です。お金はかからず、ビットコインを持つこともありません。'),
    h('p', null, '通信のとき、ほかのサイトを開くときと同じように、IPアドレス（インターネットでの番号）・ブラウザの種類・夢筆から来たことは、相手に伝わります。公開の記録に入った記号は、あとから消せません。'),
    h('p', null, '夢筆は、OpenTimestamps の公式アプリではありません。'),
    h('p', null, out(SITE, 'OpenTimestamps の公式サイト（英語）')));
  /** 使う作品についてのお願い（始めるボタン・「いま残す」のすぐ上に、いつも出す） */
  const mine = () => h('p', { class: 'dp-mine' }, icon('alert', 16), h('span', null, MINE));
  const more = (title, ...body) => h('details', { class: 'bk-more dp-more' }, h('summary', null, title), h('div', { class: 'stack-sm' }, body));

  /** 証拠の使い方 */
  function guide() {
    return modal({
      title: '証拠の使い方',
      body: h('div', { class: 'stack-sm dp dp-guide', tabindex: '-1', 'data-focus': 'top' },
        steps([
          '見せたい文章が入った証拠の「書き出す」を押します。zip（ジップ）のファイルが1つ、できます。',
          'zip の中には、「本文.txt」と、証明の「本文.txt.ots」と、「読んでください.txt」が入っています。zip のまま、相手に渡せます。',
          '相手は、OpenTimestamps の公式サイトに、本文.txt.ots、本文.txt の順に入れると、日付を確かめられます。夢筆は要りません。']),
        h('h4', null, '気をつけること'),
        notes([
          '2つのファイルは、いつもいっしょに取っておきます。どちらかだけでは、証拠になりません。',
          '本文.txt は、1文字でも変わると合わなくなります。開いても、上書き保存はしないでください。',
          '作品のバックアップには、証拠もいっしょに入ります。機種を変える前に、バックアップしてください。']),
        h('h4', null, 'もっとしっかりした証拠が要るとき'),
        h('p', null, '公証役場（こうしょうやくば）の「確定日付」という方法があります。紙に印刷した文章に、その日の日付の印をもらいます（1件700円）。これも、その日にその文章があったことを示すものです。'),
        h('p', null, out(NOTARY, '日本公証人連合会「確定日付」')),
        h('p', null, out(SITE, 'OpenTimestamps の公式サイト（英語）'))),
      actions: [{ label: '閉じる', primary: true }],
    });
  }

  // ───── 書き出し ─────
  /** 証拠といっしょに入れる説明（パソコンのメモ帳でも読めるように、BOM つき UTF-8・改行は CRLF） */
  function readme(it) {
    const jp = (t) => { const d = new Date(t); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    return '\ufeff' + ['書いた日の証拠（夢筆で書き出したもの）', '',
      `作品：${it.title}`,
      `残した日時：${jp(it.at)}（書いた人の端末の時計）`,
      it.block && it.seen ? `確定した日時：${jp(it.blockAt)} ごろ（ビットコインのブロック 第${it.block}番）` : '確定した日時：まだ確定していません（1日ほどたってから、下の方法で確かめてください）', '',
      '■ これは何か',
      '「本文.txt」と同じ文章が、確定した日時には、もうあったことを示すものです。',
      'だれが書いたかの証明や、裁判での保証ではありません。', '',
      '■ 入っているもの',
      '・本文.txt … その時の、題名と本文',
      '・本文.txt.ots … 証明のファイル（OpenTimestamps の形）',
      'この2つは、いつもいっしょに取っておいてください。どちらかだけでは、証拠になりません。',
      '「本文.txt」は、1文字でも（空白や改行でも）変わると、合わなくなります。上書き保存はしないでください。', '',
      '■ 確かめ方（だれでも、無料で確かめられます。夢筆は要りません）',
      `1. ${SITE} を開きます（英語のページです）。`,
      '2. 「Stamp & Verify」の所に、本文.txt.ots を入れます。',
      '3. 続けて、本文.txt を入れます。',
      '4. 「SUCCESS!」と出たら、いっしょに出る日付には、この文章がもうありました。',
      '「pending」と出たときは、まだ確定していません。1日ほどたってから、もう一度試してください。',
      'ページの言葉は、変わることがあります。', ''].join('\r\n');
  }
  async function save(pid, it) {
    if (!it.seen && !(await UI.confirm(`まだ確定していません。確定は、${TIME}かかります。確定してから書き出すのがおすすめです。`, { title: '確定する前の証拠', okLabel: 'いま書き出す' }))) return;
    const pair = await D().pair(pid, it);
    if (!pair || !pair.ots) { toast('この証拠は、取っておいた本文と合わないので、書き出せませんでした', 'error'); return; }
    const d = new Date(it.at);
    const zip = NS.Epub.zip([
      { name: '本文.txt', data: pair.text }, { name: '本文.txt.ots', data: pair.ots },
      { name: '読んでください.txt', data: new TextEncoder().encode(readme(it)) }], d);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    UI.download(`${UI.safeFilename(it.title || '無題')}_証拠_${day}.zip`, new Blob([zip], { type: 'application/zip' }));
    toast('書き出しました。本文と証明が、1つの zip に入っています', 'success');
  }

  // ───── 画面 ─────
  /** 状態の名前と、ひとこと */
  function state(it) {
    if (!it.sent) return { id: 'wait', name: 'まだ送れていません', say: '本文は取ってあります。つながったときに、送り直します。' };
    if (it.seen) return { id: 'done', name: '確定', say: `${when(it.blockAt)} ごろの、公開の記録に入りました（ビットコイン 第${it.block}番）。` };
    if (it.block) return { id: 'sent', name: '確定待ち', say: '公開の記録に入りました。日時を確かめています。' };
    return { id: 'sent', name: '確定待ち', say: '' };
  }
  /** 失敗したとき：作品には関わりがないことを、いっしょに知らせる */
  function sorry(e) {
    if (e && e.code === 'LOCKED') return;
    console.warn(e);
    const full = e && (e.name === 'QuotaExceededError' || /quota/i.test(String(e.message || '')));
    toast((full ? '端末の保存場所が足りないので、証拠を残せませんでした' : '証拠を残せませんでした：' + ((e && e.message) || e)) + '。作品は、そのままです', 'error');
  }
  let working = 0; // 送っている間は、裏からの描き直しをしない（押したボタンが入れ替わって、もう一度押せてしまうため）
  /** ボタンを押せなくして、終わるまで待つ（送るのに、数秒かかることがある） */
  async function busy(b, label, fn) {
    if (b.disabled) return;
    working++;
    const s = b.querySelector('span'), old = s && s.textContent;
    b.disabled = true; b.setAttribute('aria-busy', 'true'); if (s) s.textContent = label;
    try { await fn(); } catch (e) { sorry(e); } finally { working--; if (b.isConnected) { b.disabled = false; b.removeAttribute('aria-busy'); if (s) s.textContent = old; } }
  }

  async function open() {
    const app = NS.App, p = app.project;
    if (!p) { toast('作品を開いてから、使えます', 'error'); return; }
    if (!D().usable()) {
      modal({ title: '書いた日の証拠', body: h('p', null, 'この開き方では使えません。作品を端末に取っておけるブラウザで、開き直してください。'), actions: [{ label: '閉じる', primary: true }] });
      return;
    }
    let doc = null;
    try { doc = await D().load(p.id); } catch (e) { sorry(e); return; }
    const box = h('div', { class: 'stack dp' });
    let shown = FIRST, mark = '', view = null;

    /** いまの本文を残す。はじめて押したときも、ここを通る（begin） */
    async function keep(begin) {
      if (app.saveState !== 'saved') await app.saveNow();
      const r = await D().now(p);
      toast({ '': `残しました。${TIME}で確定します`, same: '前に残した時から、本文が変わっていません', empty: begin ? '始めました。まだ本文がないので、書き始めたら残します' : 'まだ本文がないので、残せません',
        net: 'いまは送れませんでした。本文は取っておいたので、つながったときに送ります' }[r.why] || '残せませんでした', r.why === '' || (begin && r.why === 'empty') ? 'success' : r.why === 'net' ? 'error' : null);
    }

    function intro() {
      const go = btn('この作品で始める', { icon: 'check', primary: true, onClick: () => busy(go, '送っています…', async () => { await D().turn(p.id, true); await keep(true); await draw(); }) });
      return [
        h('p', { class: 'dp-lead' }, '「この日に、この文章があった」ことを、あとから示せるように残します。無料で、登録も要りません。'),
        h('section', { class: 'dp-box' }, h('h3', null, icon('sparkles'), 'どうやって残すか'), how()),
        h('section', { class: 'dp-box' }, h('h3', null, icon('info'), '先に知っておいてください'), notes([
          LIMIT, '前に書いた文章も、証拠の日付は、残した日になります。', '証拠には、その時の本文も要るので、この端末にいっしょに取っておきます。', '残るのは、題名・作者名・本文です。設定資料や地図は入りません。'])),
        more('送る先について、くわしく', where()),
        mine(),
        h('div', { class: 'dp-go' }, go, h('p', { class: 'small' }, 'いまの本文を残し、そのあとも、書いている間に自動で残します。いつでもやめられます。'))];
    }

    function row(it) {
      const st = state(it);
      const act = it.sent ? btn('書き出す', { icon: 'download', small: true, onClick: () => save(p.id, it).catch(sorry) })
        : btn('もう一度送る', { icon: 'upload', small: true, onClick: (e) => busy(e.currentTarget, '送っています…', check) });
      return h('div', { class: 'dp-item' + (it.id === mark ? ' is-hit' : ''), 'data-id': it.id },
        h('div', { class: 'dp-head' }, h('strong', null, when(it.at)), h('span', { class: 'dp-chip is-' + st.id }, st.id === 'done' ? icon('check', 13) : null, st.name)),
        h('p', { class: 'small dp-sub' }, `${UI.fmtNum(it.chars)}字・${it.auto ? '自動で残した' : '自分で残した'}`),
        st.say ? h('p', { class: 'small dp-say' }, st.say) : null,
        h('div', { class: 'row wrap' }, act,
          btn('見る', { icon: 'eye', small: true, ghost: true, title: 'その時の本文を見る', onClick: async () => {
            const pair = await D().pair(p.id, it);
            if (!pair) { toast('取っておいた本文が見つかりません', 'error'); return; }
            modal({ title: when(it.at) + ' の本文', wide: true, body: h('pre', { class: 'snapshot-text', tabindex: '-1', 'data-focus': 'top' }, new TextDecoder().decode(pair.text).trim()) });
          } }),
          btn('', { icon: 'trash', small: true, ghost: true, title: 'この証拠を消す', onClick: async () => {
            if (!(await UI.confirm(`${when(it.at)} の証拠を消します。元に戻せません。作品は、そのままです。`, { danger: true, okLabel: '消す' }))) return;
            try { await D().remove(p.id, it.id); } catch (e) { sorry(e); }
            await draw();
          } })));
    }
    /** 送れていない分を送り、確定したかを聞く */
    async function check() {
      if (navigator.onLine === false) { toast('インターネットにつながっていません。つながってから、もう一度押してください', 'error'); return; }
      const r = await D().follow(p.id);
      toast(r.done ? `${r.done}件が確定しました` : r.net ? 'つながりませんでした。少したってから、もう一度押してください' : r.wait ? `まだ確定していません。残してから、${TIME}かかります` : 'どれも、もう確定しています', r.done ? 'success' : r.net ? 'error' : null);
      await draw();
    }
    function main() {
      const items = doc.items, open_ = items.filter((x) => !x.seen);
      const auto = h('input', { type: 'checkbox', checked: doc.on, onchange: async (e) => {
        const on = e.target.checked;
        try { await D().turn(p.id, on); toast(on ? 'これから、自動で残します' : '自動で残すのを、やめました。残した証拠は、そのままです'); if (on) await D().tick(); } catch (err) { sorry(err); }
        await draw();
      } });
      const now = btn('いま残す', { icon: 'check', primary: true, onClick: () => busy(now, '送っています…', async () => { await keep(); await draw(); }) });
      const ask = btn('確定したか、確かめる', { icon: 'rotate', onClick: () => busy(ask, '確かめています…', check) });
      return [
        h('section', { class: 'dp-box' },
          h('label', { class: 'rule-row dp-auto' }, auto, h('span', { class: 'rule-text' }, h('strong', null, '書いている間、自動で残す'),
            h('span', { class: 'small' }, '書く手が止まったときや、画面を閉じるときに残します。1日に1つずつにまとめ、古いものは少しずつ間引きます。'))),
          D().full ? h('p', { class: 'small dp-warn' }, '端末の保存場所が足りないので、いまは自動で残していません。') : null,
          mine(),
          h('div', { class: 'row wrap' }, now, open_.length ? ask : null)),
        h('p', { class: 'small dp-limit' }, LIMIT),
        h('section', { class: 'stack-sm' },
          h('h3', { class: 'dp-title' }, `残した証拠（${items.length}件）`),
          items.length ? null : h('p', { class: 'small' }, 'まだありません。'),
          open_.some((x) => x.sent) ? h('p', { class: 'small' }, `「確定待ち」は、残してから、${TIME}で確定します。夢筆を開いたときに、自動で確かめます。`) : null,
          h('div', { class: 'dp-list' }, items.slice(0, shown).map(row)),
          items.length > shown ? btn(`ほかの ${items.length - shown}件も見る`, { small: true, ghost: true, onClick: () => { shown = Infinity; draw(); } }) : null),
        h('div', { class: 'row wrap' },
          btn('証拠の使い方', { icon: 'ask', onClick: guide }),
          items.length > 1 ? btn('文でさがす', { icon: 'search', onClick: async () => {
            const w = await UI.prompt('文でさがす', '', { message: 'その文が入っている、いちばん古い証拠をさがします。', placeholder: '本文の中の、1つの文', okLabel: 'さがす' });
            if (!w || !w.trim()) return;
            const it = await D().find(p.id, w);
            if (!it) { toast('その文が入っている証拠は、ありませんでした'); return; }
            mark = it.id; shown = Infinity; await draw();
            const el = box.querySelector('.dp-item.is-hit'); if (el) el.scrollIntoView({ block: 'center' });
            toast(`いちばん古いのは、${when(it.at)} の証拠です`);
          } }) : null),
        more('しくみと、送る先', how(), where()),
        items.length ? more('残した証拠を、全部消す',
          h('p', null, 'この作品の証拠と、いっしょに取っておいた本文を消します。元に戻せません。作品は、そのままです。'),
          h('div', { class: 'row' }, btn('証拠を全部消す', { icon: 'trash', small: true, danger: true, onClick: async () => {
            if (!(await UI.confirm(`この作品の証拠 ${items.length}件を、全部消します。元に戻せません。`, { danger: true, okLabel: '全部消す' }))) return;
            try { await D().removeAll(p.id); } catch (e) { sorry(e); }
            await draw();
          } }))) : null];
    }
    async function draw() {
      if (!box.isConnected && box.dataset.on) return;
      try { doc = await D().load(p.id); } catch (e) { sorry(e); return; }
      const next = doc && (doc.on || doc.items.length) ? main : intro;
      // 同じ画面を描き直すときは、見ている所を動かさない。説明の画面から一覧に変わったときは、いちばん上から見せる
      const body = box.closest('.modal-body'), top = body && next === view ? body.scrollTop : 0;
      const opened = [...box.querySelectorAll('details[open] > summary')].map((x) => x.textContent);
      clear(box);
      UI.append(box, next()); view = next;
      box.querySelectorAll('details > summary').forEach((x) => { if (opened.includes(x.textContent)) x.parentNode.open = true; });
      if (body) body.scrollTop = top;
    }
    await draw();
    box.dataset.on = '1';
    // 裏で確定したり、残したりしたときに、開いたままの一覧も新しくする
    const again = UI.debounce(() => { if (!working) draw(); }, 150);
    const stop = D().listen((pid) => { if (pid === p.id) again(); });
    modal({ title: '書いた日の証拠', wide: true, body: box, onClose: stop });
  }

  /** 設定の「データ」に出す */
  function section() {
    const p = NS.App.project;
    return h('div', { class: 'stack-sm dp' },
      h('h3', { class: 'form-section' }, '書いた日の証拠'),
      h('p', { class: 'small' }, '「この日に、この文章があった」ことを、あとから示せるように残します。はじめはオフです。作品ごとに、選んで始めます。外へ送るのは、本文から作った短い記号だけです。'),
      p ? h('div', { class: 'row' }, btn('書いた日の証拠を開く', { icon: 'shield', onClick: open })) : h('p', { class: 'small' }, '作品を開いてから、設定のここか、「書き出し・バックアップ」で始められます。'));
  }

  NS.DateProofDialog = { open, section, guide, LIMIT, SITE, NOTARY, readme };
})(window.Tsuzuri = window.Tsuzuri || {});
