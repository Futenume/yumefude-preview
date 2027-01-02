if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 人物の「種族・民族・国籍」と「ギフト・特別な力」の画面の部品（計算は js/people.js）
 *   ・設定資料の人物の欄（js/views/lore.js）：選ぶ札（ほかの人物が使っている言葉・地図の国）、言葉のちがいの説明、ギフトのカード
 *   ・地図の「詳細」と、設定資料の「場所」「組織」（js/views/map.js・js/views/lore.js）：この国の人物
 *   ・国の名前を変えたら、人物の国籍もいっしょに直す（follow）
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, btn, clear, toast } = UI;
  const Pe = NS.People;
  const P = () => NS.App.project;
  const text = (v) => String(v == null ? '' : v).trim();
  const nameOf = (e) => text(e && e.name) || '名前なし';

  // 種族の例。現実の日本・地球が舞台の作品では出さない
  const RACES = ['人間', 'エルフ', 'ドワーフ', '獣人', '魔族']; // 5つまで（スマホで1段に収まる数）
  const RE_HUMAN = /^(?:人間|人類|人族|ヒト|人|ヒューマン)$/;
  const WORDS = 6; // 言葉の候補を並べる数
  const NATIONS = 8; // 国を並べる数（残りは「ほか〇件」を押すと出る）

  /** 押して選ぶ札。選んでいる札は、色と aria-pressed で分かるようにする */
  function chip(label, onClick, opts) {
    opts = opts || {};
    const b = h('button', { type: 'button', class: 'chip pick-chip', 'aria-pressed': 'false', title: opts.title || null, onclick: onClick },
      opts.color ? h('span', { class: 'color-dot', style: { background: opts.color } }) : null, h('span', { class: 'pick-label' }, label));
    b.mark = (on) => { b.classList.toggle('active', !!on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); };
    return b;
  }

  /**
   * 人物の欄の部品。api：{ changed()：書きかえたとき、undo(お知らせ, 戻す処理)、input(値, 書いたとき, 欄の決めごと)：1行・複数行の欄 }
   * under(key, 欄) … 欄のすぐ下に出すもの（なければ null）、terms() … 言葉のちがい、gifts() … ギフトのカード、sync() … ほかの欄を書いたときに合わせ直す
   */
  function forForm(e, api) {
    const p = P();
    const inputs = {};
    const syncs = [];
    const sync = () => syncs.forEach((f) => f());
    const set = (key, v) => { e.fields[key] = v; inputs[key].value = v; api.changed(); sync(); };

    // ───── 種族・人種・民族：ほかの人物が使っている言葉から選ぶ ─────
    function words(key, examples) {
      const own = Pe.used(p, key, e.id).map((x) => x.value);
      const list = own.slice(0, WORDS).concat(own.length < 5 ? examples || [] : []).filter((x, i, a) => a.indexOf(x) === i).slice(0, Math.max(5, Math.min(own.length, WORDS)));
      const now = text(e.fields[key]);
      // 候補にない言葉を、もう自分で書いてあるときは出さない（書いている途中では、出したり消したりしない。下の欄が動いて、押しまちがえるため）
      if (!list.length || (now && !list.includes(now))) return null;
      const chips = list.map((w) => [w, chip(w, () => set(key, text(e.fields[key]) === w ? '' : w))]);
      const mark = () => chips.forEach(([w, b]) => b.mark(text(e.fields[key]) === w));
      syncs.push(mark);
      mark();
      return h('div', { class: 'pick-chips' }, chips.map((x) => x[1]));
    }

    // ───── 平均寿命：同じ種族の人物と同じにする・年齢を人間にあてはめると ─────
    function lives() {
      const row = h('div', { class: 'pick-chips' });
      const note = h('p', { class: 'small pick-note', 'aria-live': 'polite' });
      let made = null;
      let chips = [];
      const draw = () => {
        const race = Pe.bare(e.fields.race);
        const now = text(e.fields.lifespan);
        const list = Pe.livesOf(p, race, e.id).slice(0, 3).map((x) => [x.value, `${x.value}（${x.names[0]}と同じ）`]);
        if (!list.length && RE_HUMAN.test(race)) list.push([`約${Pe.HUMAN}年`, `約${Pe.HUMAN}年（今の日本の人間）`]);
        const key = JSON.stringify(list);
        if (key !== made) {
          made = key;
          chips = list.map(([v, label]) => [v, chip(label, () => set('lifespan', text(e.fields.lifespan) === v ? '' : v))]);
          clear(row);
          UI.append(row, chips.map((x) => x[1]));
          row.hidden = !list.length || (list.length === 1 && list[0][0] === now); // もう同じにしてあるなら、出さない
        }
        chips.forEach(([v, b]) => b.mark(now === v));
        const s = Pe.share(e.fields.age, e.fields.lifespan);
        const same = s && s.life > 60 && s.life < 110; // 人間と同じくらいの寿命なら、あてはめる計算は要らない
        note.textContent = !s ? '' : s.ratio > 1 ? '年齢が、平均寿命より上です（とても長生きな人物）。' : same ? ''
          : `いまの年齢は、人間なら${s.human < 1 ? '1歳にもならない' : `${s.human}歳くらいの`}割合です。`;
        note.hidden = !note.textContent;
      };
      syncs.push(draw);
      draw();
      return h('div', { class: 'pick-under' }, row, note);
    }

    // ───── 国籍：地図・場所にある国から選ぶ ─────
    function nations() {
      const all = Pe.countries(p, e.id);
      const on = (c) => Pe.has(e.fields.nation, c.name);
      const sure = all.filter((c) => c.rank < 2);
      const first = sure.slice(0, NATIONS).concat(sure.slice(NATIONS).concat(all.filter((c) => c.rank > 1)).filter(on));
      const rest = all.filter((c) => !first.includes(c));
      const chips = [];
      const make = (c) => {
        const b = chip(c.name, () => set('nation', Pe.toggle(e.fields.nation, c.name)), { color: c.color, title: `${c.where}にある名前` });
        chips.push([c, b]);
        b.mark(on(c));
        return b;
      };
      syncs.push(() => chips.forEach(([c, b]) => b.mark(on(c))));
      const row = h('div', { class: 'pick-chips' }, first.map(make));
      row.hidden = !first.length;
      // 国ではなさそうな地名（海・森など）と、9つめからの国は、押したら出す
      const more = rest.length ? btn(first.length ? `ほか${rest.length}件を見る` : `地図の地名から選ぶ（${rest.length}件）`, { small: true, ghost: true, onClick: () => {
        const made = rest.map(make);
        row.append(...made);
        row.hidden = false;
        more.remove();
        made[0].focus({ preventScroll: true });
      } }) : null;
      return h('div', { class: 'pick-under' },
        sure.length ? null : h('p', { class: 'small pick-note' }, '地図で国に名前を付けると、ここから選べるようになります。'),
        row,
        h('div', { class: 'row wrap' }, more, btn('地図で国を足す', { icon: 'map', small: true, ghost: true, title: '地図を開いて、国の形を囲む道具（領域）を選びます', onClick: () => {
          const maps = p.maps || [];
          const m = maps.find((x) => x.id === p.lastMapId) || maps[0];
          NS.App.pendingMapFocus = { mapId: m ? m.id : null, tool: 'area', person: e.id };
          NS.App.navigate('map', m ? { id: m.id } : undefined);
        } })));
    }

    /** 欄のすぐ下に出すもの */
    function under(key, input) {
      inputs[key] = input;
      const st = p.rules && p.rules.setting && p.rules.setting.kind;
      if (key === 'race') return words(key, ['japan', 'japan-past', 'earth'].includes(st) ? [] : RACES);
      if (key === 'humanRace' || key === 'ethnic') return words(key);
      if (key === 'lifespan') return lives();
      if (key === 'nation') return nations();
      return null;
    }

    // ───── 言葉のちがい ─────
    // 言葉の意味：デジタル大辞泉・精選版 日本国語大辞典・日本大百科全書（コトバンク「種族」「人種」「民族」「国籍」）、
    // 人種：アメリカ自然人類学会「AABA Statement on Race & Racism」（人種は、人の生物としての違いを正しく表すものではない）、
    // 平均寿命：厚生労働省「令和7（2025）年簡易生命表の概況」（男81.35年・女87.33年）
    function terms() {
      const row = (w, ...t) => h('div', null, h('dt', null, w), h('dd', null, ...t));
      return h('details', { class: 'word-help' }, h('summary', null, '種族・人種・民族・国籍のちがい'),
        h('dl', { class: 'word-list' },
          row('種族', '人間・エルフ・ドワーフ・獣人のような、生きものとしての種類です。'),
          row('人種', '肌や髪の色、顔つきなど、体の見た目で人を分けた呼び方です。今の科学では、人間を「人種」ではっきり分けることはできないと分かっています。差別に使われてきた言葉でもあるので、物語では「その世界の人が、見た目でどう呼び分けているか」を書くと、あつかいやすくなります。'),
          row('民族', '言葉・文化・歴史を共にして、「自分たちは同じ仲間だ」と感じている人々のまとまりです。同じ国に、いくつもの民族がいることもあります。'),
          row('国籍', 'どの国の一員か、という決まりです。引っこしても、手続きをしなければ変わりません。2つ持つ人や、持たない人もいます。'),
          row('平均寿命', '生まれたばかりの子が、平均で何年生きるかです。今の日本では、男の人が約81年、女の人が約87年です。年齢も書いてあると、「人間なら何歳くらいか」を計算して下に出します（育つ早さは、作品で自由に決めてかまいません）。')),
        h('p', { class: 'word-ex' }, h('strong', null, '例：'), '種族は「エルフ」、民族は「森の民」、国籍は「エルミナ王国」。同じエルフでも、海辺で育って「海の民」に入る人や、となりの国の国籍を持つ人がいてもかまいません。'),
        h('p', { class: 'word-ex' }, 'ぜんぶうめなくて大丈夫です。物語に出てくるものだけで足ります。'));
    }

    // ───── ギフト・特別な力 ─────
    function gifts() {
      const list = h('div', { class: 'gift-list' });
      const foot = h('div', { class: 'gift-foot' });
      const intro = h('p', { class: 'small gift-intro' }, '生まれ変わるとき（転生）や、別の世界に呼び出されたとき（召喚）に授かった、特別な力を書く所です。修行で身につけた技や、生まれつきの力も書けます。');
      const all = () => e.gifts || [];

      function card(g, open) {
        const kindEl = h('span', { class: 'gift-kind' });
        const nameEl = h('strong', { class: 'gift-name' });
        const lineEl = h('span', { class: 'small gift-line' });
        const mean = h('p', { class: 'small gift-mean' });
        const head = () => {
          const kind = text(g.kind);
          kindEl.textContent = kind || '種類なし';
          nameEl.textContent = text(g.name) || '（名前なし）';
          lineEl.textContent = text(g.effect).replace(/\s+/g, ' ');
          const k = Pe.GIFT_KINDS.find((x) => x[0] === kind);
          mean.textContent = k ? `${k[0]}：${k[1]}` : '';
          mean.hidden = !k;
          kinds.forEach(([w, b]) => b.mark(w === kind));
        };
        const write = (k) => (v) => { g[k] = v; api.changed(); head(); };
        const kindInput = api.input(g.kind, write('kind'), { placeholder: '例：ギフト' });
        const kinds = Pe.giftKinds(p).map((w) => [w, chip(w, () => { g.kind = text(g.kind) === w ? '' : w; kindInput.value = g.kind; api.changed(); head(); })]);
        const nameInput = api.input(g.name, write('name'), { placeholder: '例：鑑定' });
        const cell = (label, control, cls, under) => h('div', { class: 'field-cell' + (cls ? ' ' + cls : '') }, UI.field(label, control), under || null);
        const box = h('details', { class: 'gift', open: !!open, dataset: { gift: g.id } },
          h('summary', null, h('span', { class: 'gift-head' }, h('span', { class: 'gift-top' }, kindEl, nameEl), lineEl)),
          h('div', { class: 'gift-body grid-2' },
            cell('名前', nameInput),
            cell('種類（作品に合わせた呼び方でかまいません）', kindInput, '', h('div', { class: 'pick-under' }, h('div', { class: 'pick-chips' }, kinds.map((x) => x[1])), mean)),
            cell('できること', api.input(g.effect, write('effect'), { textarea: true, rows: 2, placeholder: '例：見た人や物の、名前や性質が分かる' }), 'span-2'),
            cell('だれから・いつ', api.input(g.from, write('from'), { placeholder: '例：生まれ変わるとき、女神から' })),
            cell('強さ・ランク', api.input(g.rank, write('rank'), { placeholder: '例：Sランク／はずれと言われている' })),
            cell('使う条件・できないこと', api.input(g.limit, write('limit'), { textarea: true, rows: 2, placeholder: '例：1日3回まで。自分より強い相手には使えない' }), 'span-2'),
            cell('代償・弱点', api.input(g.cost, write('cost'), { textarea: true, rows: 2, placeholder: '例：使うと、しばらく目が見えにくくなる' }), 'span-2',
              h('p', { class: 'small pick-note' }, 'できないことや代償も決めておくと、困りごとが生まれて、物語が面白くなります。')),
            h('div', { class: 'span-2 row wrap gift-end' }, btn('この力を削除', { icon: 'trash', small: true, ghost: true, danger: true, onClick: () => {
              const i = all().indexOf(g);
              if (i < 0) return;
              e.gifts.splice(i, 1);
              if (!e.gifts.length) delete e.gifts;
              api.changed(); draw();
              if (Pe.giftsOf({ gifts: [g] }).length || !['', 'ギフト'].includes(text(g.kind))) api.undo(`「${text(g.name) || text(g.kind) || '名前なし'}」を削除しました`, () => {
                e.gifts = all();
                e.gifts.splice(Math.min(i, e.gifts.length), 0, g);
                api.changed();
                if (list.isConnected) draw(g.id);
              });
            } }))));
        head();
        return box;
      }

      /** 新しく足す。名前のないものは名前の欄へ。例から足したものは、中を見せるだけ（スマホで、急にキーボードが出ないように） */
      function add(name, effect) {
        const g = { id: UI.uid('g'), name: name || '', kind: 'ギフト', effect: effect || '', from: '', rank: '', limit: '', cost: '' };
        e.gifts = all().concat([g]);
        api.changed();
        draw(g.id);
        const box = list.querySelector('.gift[open]');
        if (!box) return;
        box.scrollIntoView({ block: 'nearest' });
        if (!name) box.querySelector('input').focus();
      }

      function draw(openId) {
        const opened = new Set([...list.querySelectorAll('.gift[open]')].map((x) => x.dataset.gift));
        clear(list);
        all().forEach((g) => list.appendChild(card(g, openId ? g.id === openId : opened.has(g.id))));
        intro.hidden = !!all().length;
        clear(foot);
        const have = new Set(all().map((g) => text(g.name)));
        const ex = Pe.GIFT_EXAMPLES.filter((x) => !have.has(x[0]));
        foot.appendChild(btn(all().length ? 'もう1つ足す' : '力を足す', { icon: 'plus', small: true, onClick: () => add() }));
        if (ex.length) {
          foot.appendChild(h('div', { class: 'gift-sugg' }, h('span', { class: 'small muted' }, 'よくある例から：'),
            ex.map(([name, effect]) => h('button', { type: 'button', class: 'chip', title: UI.tf('{name}：{effect}', { name: UI.tf(name), effect: UI.tf(effect) }), onclick: () => add(name, effect) }, UI.same('＋' + UI.tf(name))))));
        }
      }
      draw();
      return h('div', { class: 'gifts' }, intro, list, foot);
    }

    return { under, terms, gifts, sync };
  }

  // ───── この国の人物（地図の国・設定資料の場所と組織） ─────
  const people = () => (P().entries || []).filter((e) => e.type === 'character');
  const open = (e) => NS.App.navigate('lore', { id: e.id });

  /** その名前の国籍を持つ人物を並べ、選び直せるようにする。国ではなさそうな名前（海・森など）のときは null */
  function residents(name, refresh) {
    const p = P();
    name = Pe.clean(name);
    const c = name && Pe.countries(p).find((x) => x.name === name);
    if (!c || c.rank > 1) return null;
    const list = Pe.peopleOf(p, name);
    return h('div', { class: 'residents' },
      h('span', { class: 'field-label' }, 'この国の人物（国籍）'),
      list.length ? h('div', { class: 'pick-chips' }, list.map((e) => h('button', { type: 'button', class: 'chip pick-chip', title: `「${nameOf(e)}」を開く`, onclick: () => open(e) },
        h('span', { class: 'color-dot', style: { background: e.color || 'var(--line-strong)' } }), h('span', { class: 'pick-label' }, nameOf(e)))))
        : h('p', { class: 'small pick-note' }, people().length ? 'まだいません。' : '設定資料に人物を登録すると、ここで選べます。'),
      people().length ? h('div', { class: 'row wrap' }, btn('人物を選ぶ', { icon: 'users', small: true, ghost: true, onClick: () => choose(name, refresh) })) : null);
  }

  /** この国の国籍を持つ人物を、まとめて選ぶ */
  function choose(name, refresh) {
    const list = people();
    const boxes = list.map((e) => [e, h('input', { type: 'checkbox', checked: Pe.has(e.fields.nation, name) })]);
    UI.modal({
      title: `国籍が「${name}」の人物`,
      body: h('div', { class: 'stack residents-pick' },
        h('p', { class: 'small' }, '選んだ人物の「国籍」に、この国が入ります。ほかの国籍は、そのまま残ります。'),
        h('div', { class: 'residents-list' }, boxes.map(([e, box]) => h('label', { class: 'check' }, box,
          h('span', { class: 'color-dot', style: { background: e.color || 'var(--line-strong)' } }), h('span', null, nameOf(e)),
          text(e.fields.nation) && !Pe.has(e.fields.nation, name) ? h('span', { class: 'small muted' }, `いまは：${text(e.fields.nation)}`) : null)))),
      actions: [{ label: 'キャンセル', ghost: true }, { label: '決める', primary: true, onClick: () => {
        const before = new Map();
        boxes.forEach(([e, box]) => {
          if (Pe.has(e.fields.nation, name) === box.checked) return;
          before.set(e, e.fields.nation);
          e.fields.nation = Pe.toggle(e.fields.nation, name);
          e.updatedAt = Date.now();
        });
        if (!before.size) return;
        NS.App.touch();
        if (refresh) refresh();
        toast(`${before.size}人の国籍を変えました`, null, { label: '元に戻す', onClick: () => {
          before.forEach((v, e) => { if (v == null) delete e.fields.nation; else e.fields.nation = v; });
          NS.App.touch();
          if (refresh) refresh();
        } });
      } }],
    });
  }

  /**
   * 人物の「地図で国を足す」から地図に来たとき：だれの国籍のためかと、人物へ戻るボタン。name は、いま描いた（選んだ）国の名前。
   * say(人物の名前) … いまの場面でひとこと言うなら（null なら、ボタンだけ）
   */
  function errand(id, name, say) {
    const e = people().find((x) => x.id === id);
    if (!e) return null;
    name = Pe.clean(name);
    const line = say ? say(nameOf(e)) : '';
    return h('div', { class: 'errand' },
      line ? h('p', { class: 'small' }, line) : null,
      name ? btn(`「${name}」を国籍にして戻る`, { icon: 'check', primary: true, small: true, onClick: () => {
        if (!Pe.has(e.fields.nation, name)) { e.fields.nation = Pe.toggle(e.fields.nation, name); e.updatedAt = Date.now(); NS.App.touch(); }
        toNation(e);
      } }) : null,
      btn(`「${nameOf(e)}」に戻る`, { icon: 'left', small: true, ghost: true, onClick: () => toNation(e) }));
  }
  /** 人物を開いて、国籍の欄が見える所へ */
  function toNation(e) {
    open(e);
    setTimeout(() => { const el = document.querySelector('.lore-detail [data-field="nation"]'); if (el) el.scrollIntoView({ block: 'center' }); }, 120);
  }

  /**
   * 国の名前（地図・場所・組織）が変わっていたら、その国の国籍を持つ人物も直して知らせる。
   * 画面を開くたび（js/app.js の render）と、名前の欄を書き終えたときに呼ぶ。開いたときの国の名前も、ここで覚える
   */
  function follow() {
    const p = P();
    if (!p) return false;
    const done = Pe.follow(p);
    if (!done.length) return false;
    NS.App.touch();
    const n = new Set(done.reduce((a, d) => a.concat(d.ids), [])).size;
    toast(`国籍もいっしょに直しました：「${done[0].from}」→「${done[0].to}」${done.length > 1 ? 'など' : ''}（${n}人）`, null, { label: '元に戻す', onClick: () => {
      if (P() !== p) return;
      Pe.unfollow(p, done);
      NS.App.touch();
      const el = document.querySelector('.lore-detail [data-field="nation"] .input'); // 開いている人物の欄も
      const e = el && (p.entries || []).find((x) => NS.App.params && x.id === NS.App.params.id);
      if (e) el.value = e.fields.nation || '';
    } });
    return true;
  }

  NS.PeopleView = { forForm, residents, errand, follow };
})(window.Tsuzuri = window.Tsuzuri || {});
