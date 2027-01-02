if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 設定資料（人物・場所・用語・組織・世界観ルール・年表）
 */
(function (NS) {
  'use strict';
  const UI = NS.UI;
  const { h, icon, btn, clear, toast } = UI;

  const TYPE_LABEL = { character: '人物', place: '場所', term: '用語', org: '組織', creature: '生物' };
  const TYPE_ICON = { character: 'users', place: 'map', term: 'tag', org: 'flag', creature: 'paw' };
  const TABS = [
    { id: 'character', label: '人物', icon: 'users' },
    { id: 'place', label: '場所', icon: 'map' },
    { id: 'term', label: '用語・アイテム', icon: 'tag' },
    { id: 'org', label: '組織', icon: 'flag' },
    { id: 'creature', label: '生物', icon: 'paw' },
    { id: 'relmap', label: '相関図', icon: 'network' },
    { id: 'sigil', label: '文字・魔法陣', icon: 'feather' },
    { id: 'rules', label: '世界観ルール', icon: 'shield' },
    { id: 'timeline', label: '年表', icon: 'clock' },
    { id: 'cast', label: '出番表', icon: 'list' },
    { id: 'check', label: '食い違い', icon: 'search' },
  ];

  // 人物の出自（舞台の設定と照らし合わせる）
  const ORIGINS = [['', '決めていない'], ['native', 'その世界・時代の生まれ'], ['reborn', '異世界転生（前世の記憶がある）'], ['transfer', '異世界転移・召喚（体ごと来た）'], ['time', '過去・未来から来た（時間移動）'], ['reverse', '異世界から地球・日本へ来た'], ['other', 'その他']];
  /** 選ぶ欄は、保存した値ではなく見出しで書き出す */
  const fieldText = (f, v) => (f.type === 'select' ? ((f.options || []).find(([k]) => k === v) || [])[1] || '' : v);

  const SCHEMA = {
    character: [
      { section: '基本' },
      { key: 'role', label: '役割', placeholder: '主人公／ヒロイン／師匠 など', half: true },
      { key: 'gender', label: '性別', half: true },
      { key: 'age', label: '年齢', placeholder: '例：17（16〜17 のような幅も可）', hint: '本文の「〇歳」と照合します', check: true, half: true },
      { key: 'birthday', label: '誕生日', half: true },
      { key: 'height', label: '身長', half: true },
      { key: 'firstPerson', label: '一人称', placeholder: '俺 ／ 僕 など（複数は／で区切る）', hint: '台詞の一人称と照合します', check: true, half: true },
      { key: 'speech', label: '口調・口癖', type: 'textarea', placeholder: '語尾に「〜だぜ」、目上には敬語 など（AIチェックで参照します）' },
      // mean … 言葉の意味（見出しのとなりに、いつも出す）。view … js/views/people.js の部品（言葉のちがい・ギフトのカード）
      { section: '種族・民族・国籍', view: 'terms' },
      { key: 'race', label: '種族', mean: '人間・エルフ・獣人など、生きものとしての種類', placeholder: '例：エルフ' },
      { key: 'lifespan', label: '平均寿命', mean: 'その種族の人が、平均で何年生きるか', placeholder: '例：80年／1000年' },
      { key: 'humanRace', label: '人種', mean: '肌や髪の色など、体の見た目で人を分けた呼び方', placeholder: '例：北方系（白い肌に、うすい色の髪）' },
      { key: 'ethnic', label: '民族', mean: '言葉・文化・歴史を共にする人々のまとまり', placeholder: '例：森の民' },
      { key: 'nation', label: '国籍', mean: 'どの国の一員か（2つ以上も選べます）', placeholder: '例：エルミナ王国（2つ以上は「／」で区切る）', wide: true },
      { section: '外見' },
      { key: 'hair', label: '髪', placeholder: '例：黒のショートヘア', hint: '髪色の描写と照合します', check: true, half: true },
      { key: 'eyes', label: '瞳', placeholder: '例：琥珀色', hint: '瞳の色の描写と照合します', check: true, half: true },
      { key: 'looks', label: '外見の特徴', type: 'textarea', placeholder: '体格、服装、傷跡など' },
      { section: '内面・背景' },
      { key: 'personality', label: '性格', type: 'textarea' },
      { key: 'background', label: '経歴', type: 'textarea' },
      { key: 'goal', label: '目的・動機', type: 'textarea' },
      { section: '出自（どこから来たか）', hint: '舞台の設定と照らし合わせます' },
      { key: 'origin', label: '出自', type: 'select', options: ORIGINS },
      { key: 'originWorld', label: '元の世界・前世', placeholder: '例：現代の日本（前世は会社員）' },
      { key: 'arrival', label: '転生・転移した時期', placeholder: '例：王国暦327年 春（年表の時期）' },
      { section: 'ギフト・特別な力', view: 'gifts' },
    ],
    place: [
      { key: 'kind', label: '種類', placeholder: '国／都市／村／建物／地形 など', half: true },
      { key: 'parent', label: '所在地・所属', type: 'entry', entryType: 'place', half: true },
      { key: 'climate', label: '気候・地理', type: 'textarea' },
      { key: 'population', label: '人口・規模' },
      { key: 'desc', label: '説明', type: 'textarea' },
    ],
    term: [
      { key: 'kind', label: '分類', placeholder: 'アイテム／魔法／技術／用語 など' },
      { key: 'desc', label: '説明', type: 'textarea' },
      { key: 'rule', label: '制約・ルール', type: 'textarea', placeholder: '使える条件、代償、できないこと など' },
    ],
    org: [
      { key: 'kind', label: '種類', placeholder: '国家／騎士団／ギルド／学校 など', half: true },
      { key: 'base', label: '拠点', type: 'entry', entryType: 'place', half: true },
      { key: 'leader', label: '代表者', type: 'entry', entryType: 'character' },
      { key: 'members', label: '主な構成員', type: 'textarea' },
      { key: 'desc', label: '説明', type: 'textarea' },
    ],
    creature: [
      { section: '基本' },
      { key: 'kind', label: '分類', placeholder: '竜／魔獣／幻獣／精霊 など' },
      { key: 'habitat', label: 'すみか', placeholder: '北の山脈、深い森、海の底 など' },
      { key: 'diet', label: '食べもの', placeholder: '肉食／草食／魔力を食べる など', half: true },
      { key: 'lifespan', label: '寿命', half: true },
      { key: 'danger', label: '強さ・危険度', placeholder: '例：騎士団一隊でようやく互角' },
      { key: 'rarity', label: '数・珍しさ', placeholder: '世界に数頭／群れで暮らす など' },
      { section: '大きさ', hint: '図の大きさに使います' },
      { key: 'length', label: '全長', placeholder: '例：40m／旅客機ほど／象の3倍', hint: '巨人などは身長', size: true, half: true },
      { key: 'height', label: '高さ', placeholder: '例：12m', size: true, half: true },
      { key: 'wingspan', label: '翼を広げた幅', placeholder: '例：60m', size: true, half: true },
      { key: 'weight', label: '体重', placeholder: '例：80t', size: true, half: true },
      { section: '姿・能力' },
      { key: 'looks', label: '姿の特徴', type: 'textarea', placeholder: '鱗の色、角の形、目の色 など' },
      { key: 'ability', label: '能力・習性', type: 'textarea', placeholder: '火を吐く、群れで狩る、人の言葉を話す など' },
      { key: 'weakness', label: '弱点', type: 'textarea' },
      { key: 'desc', label: '人との関わり・言い伝え', type: 'textarea' },
      { section: '生態', hint: 'ふだんの暮らしぶり' },
      { key: 'active', label: '活動する時間', placeholder: '夜行性／明け方と夕暮れ／冬は眠る など' },
      { key: 'social', label: '群れ・暮らし方', type: 'textarea', placeholder: '単独で縄張りを持つ、十数頭の群れで長は雌 など' },
      { key: 'breed', label: '繁殖・子育て', type: 'textarea', placeholder: '卵を火山の熱で温める、子は三年親と過ごす など' },
      { key: 'growth', label: '成長・一生', type: 'textarea', placeholder: '幼体→若竜→成竜、脱皮のたびに色が濃くなる など' },
      { key: 'season', label: '季節の行動・渡り', type: 'textarea', placeholder: '秋に南の海へ渡る、春に角が生え変わる など' },
      { key: 'voice', label: '鳴き声・合図', type: 'textarea', placeholder: '低い唸りで仲間を呼ぶ、尾を打ち鳴らして威嚇する など' },
      { key: 'chain', label: '天敵・ほかの生き物との関係', type: 'textarea', placeholder: '幼体は大鷲に狙われる、苔鹿と共に暮らす など' },
      { key: 'body', label: '体のしくみ', type: 'textarea', placeholder: '骨が空洞で軽い、喉の袋で油を作り火を吐く など' },
    ],
  };

  function newEntry(type, name) {
    return {
      id: UI.uid('e'), type, name: name || ('新しい' + TYPE_LABEL[type]), reading: '', aliases: [], color: '',
      fields: {}, custom: [], relations: [], appear: {}, notes: '', createdAt: Date.now(), updatedAt: Date.now(),
    };
  }

  /** 地図 m に置いた物ぜんぶ（拡大したときだけ出る物も入れて） */
  const stampsOf = (m) => (NS.MapZoom ? NS.MapZoom.stampsOf(m) : m.stamps || []);
  function entryName(p, id) {
    const e = p.entries.find((x) => x.id === id);
    return e ? e.name : '';
  }

  /**
   * 生物のすみか（地図で「生き物のすみか」にした領域）を、地図の名前と方角・近くの地名で言い表す。
   * 例：「エルミナ王国全図の南東（黒霧の森のあたり）」
   */
  function habitatsOf(p, e) {
    const out = [];
    (p.maps || []).forEach((m) => {
      (m.areas || []).forEach((ar) => {
        if (ar.creature !== e.id || !Array.isArray(ar.points) || ar.points.length < 3) return;
        const W = (m.gw || 1) * (m.cell || 1); const Hh = (m.gh || 1) * (m.cell || 1);
        const cx = ar.points.reduce((a, q) => a + q[0], 0) / ar.points.length;
        const cy = ar.points.reduce((a, q) => a + q[1], 0) / ar.points.length;
        const ns = cy < Hh / 3 ? '北' : cy > Hh * 2 / 3 ? '南' : '';
        const ew = cx < W / 3 ? '西' : cx > W * 2 / 3 ? '東' : '';
        const dir = ns + ew || '中央';
        // 範囲の中か近くにある、名前のある地点
        let best = null;
        stampsOf(m).forEach((st) => {
          const nm = st.name || (st.entryId ? entryName(p, st.entryId) : '');
          if (!nm) return;
          const d = Math.hypot(st.x - cx, st.y - cy);
          if (!best || d < best.d) best = { d, nm };
        });
        const span = Math.max(...ar.points.map((q) => Math.hypot(q[0] - cx, q[1] - cy)));
        const near = best && best.d < span * 1.3 ? `（${best.nm}のあたり）` : '';
        out.push({ m, ar, text: `${m.name || '地図'}の${dir}${dir === '中央' ? '' : '部'}${near}${ar.name ? '「' + ar.name + '」' : ''}` });
      });
    });
    return out;
  }

  /** 人物のギフト・特別な力（何か書いてあるもの） */
  const giftsOf = (e) => (e.type === 'character' && NS.People ? NS.People.giftsOf(e) : []);

  /** 資料パネル用の要約 */
  function summaryList(e, p) {
    const dl = h('dl', { class: 'kv' });
    if (e.type !== 'creature' && e.art && NS.Creature && NS.Creature.ART_RE.test(e.art.src || '')) {
      dl.appendChild(h('dd', { class: 'cf-thumb-row' }, h('img', { class: 'ea-thumb' + (e.art.flip ? ' flip' : ''), src: e.art.src, alt: e.name + 'の絵' })));
    }
    if (e.type === 'creature' && NS.Creature) {
      const th = h('div', { class: 'cf-thumb', role: 'img', 'aria-label': e.name + 'の姿' });
      try { UI.setHTML(th, NS.Creature.render(e, { width: 320, height: 190, title: false, dims: false, pins: false, units: (p.rules.units && p.rules.units.list) || [] })); } catch (err) { /* 図が描けなくても資料は出す */ }
      dl.appendChild(h('dd', { class: 'cf-thumb-row' }, th));
    }
    const add = (k, v) => { if (v && String(v).trim()) dl.append(h('dt', null, k), h('dd', null, v)); };
    if (e.aliases.length) add('別名', e.aliases.join('、'));
    (SCHEMA[e.type] || []).forEach((f) => {
      if (!f.key) return;
      let v = e.fields[f.key];
      if (f.type === 'entry') v = entryName(p, v);
      else if (f.type === 'select') v = v ? fieldText(f, v) : '';
      add(f.label, v);
    });
    giftsOf(e).forEach((g) => add(NS.People.giftTitle(g), NS.People.giftBody(g) || '（内容は未記入）'));
    e.custom.forEach((c) => add(c.k, c.v));
    e.relations.forEach((r) => {
      const t = entryName(p, r.targetId);
      if (t) add('→' + t, [r.calls ? `「${r.calls}」と呼ぶ` : '', r.note].filter(Boolean).join('／'));
    });
    if (e.appear.from || e.appear.until) add('登場', `${e.appear.from ? '第' + e.appear.from + '話〜' : ''}${e.appear.until ? '第' + e.appear.until + '話で' + (e.appear.reason || '退場') : ''}`);
    if (NS.Since) NS.Since.all(p, e).forEach((r) => { if (r.no) add(`第${r.no}話から ${sinceLabel(e, r.field)}`, String(r.text || '').trim() || '（書いていない）'); });
    add('メモ', e.notes);
    return dl;
  }

  /** 「何話から」の欄の見出し（'hair' → 髪、'custom:二つ名' → 二つ名、'notes' → メモ） */
  function sinceLabel(e, key) {
    const k = String(key || '');
    if (k === 'notes') return 'メモ';
    if (k.indexOf('custom:') === 0) return k.slice(7);
    const f = (SCHEMA[e.type] || []).find((x) => x.key === k);
    return (f && f.label) || k || '設定';
  }
  /** 「何話から」を、書き出しと AI 用の行に（第10話から 髪: 短い黒髪） */
  function sinceLines(p, e, indent) {
    if (!NS.Since) return [];
    return NS.Since.all(p, e).filter((r) => r.no).map((r) => `${indent || ''}- 第${r.no}話から ${sinceLabel(e, r.field)}: ${String(r.text || '').replace(/\n/g, ' ').trim() || '（書いていない）'}`);
  }

  // ───── 書き出し・AI 用の整形 ─────
  const LoreFormat = {
    entryLines(e, p) {
      const lines = [];
      const head = `${e.name}${e.reading ? '（' + e.reading + '）' : ''}${e.aliases.length ? ' 別名: ' + e.aliases.join('、') : ''}`;
      lines.push('- ' + head);
      (SCHEMA[e.type] || []).forEach((f) => {
        if (!f.key) return;
        let v = e.fields[f.key];
        if (f.type === 'entry') v = entryName(p, v);
        else if (f.type === 'select') v = v ? fieldText(f, v) : '';
        if (v && String(v).trim()) lines.push(`  - ${f.label}: ${String(v).replace(/\n/g, ' ')}`);
      });
      giftsOf(e).forEach((g) => lines.push(`  - ${NS.People.giftTitle(g)}: ${NS.People.giftBody(g).replace(/\n/g, ' ')}`.trimEnd()));
      e.custom.forEach((c) => { if (c.k || c.v) lines.push(`  - ${c.k}: ${String(c.v || '').replace(/\n/g, ' ')}`); });
      e.relations.forEach((r) => {
        const t = entryName(p, r.targetId);
        if (t) lines.push(`  - ${t}との関係: ${[r.note, r.calls ? '呼び方「' + r.calls + '」' : ''].filter(Boolean).join('、')}`);
      });
      if (e.type === 'creature' && NS.Creature) {
        try {
          const C = NS.Creature;
          const fig = C.figureOf(e);
          if (C.artOf(e, fig)) lines.push('  - 姿: 作者が描いた絵があります');
          else {
            const ms = C.measure(fig, e.fields, (p.rules.units && p.rules.units.list) || []);
            lines.push(`  - 体の形: ${C.PRESETS[fig.preset].label}（図から見積もった体重 約${C.fmtWeight(ms.weight)}${ms.wingspan ? '、翼を広げた幅 約' + C.fmtLen(ms.wingspan) : ''}）`);
          }
          const habs = habitatsOf(p, e);
          if (habs.length) lines.push(`  - 地図に描いたすみか: ${habs.map((x) => x.text).join('／')}`);
          const notes = C.pinsOf(e).filter((q) => String(q.t || '').trim());
          if (notes.length) lines.push(`  - 図の書き込み: ${notes.map((q, i) => `${i + 1}. ${String(q.t).replace(/\n/g, ' ')}`).join('／')}`);
        } catch (err) { /* 見積もれなくても書き出す */ }
      }
      if (e.appear.from) lines.push(`  - 初登場: 第${e.appear.from}話`);
      if (e.appear.until) lines.push(`  - 第${e.appear.until}話で${e.appear.reason || '退場'}`);
      sinceLines(p, e, '  ').forEach((l) => lines.push(l)); // 話の途中で変わること
      if (e.notes) lines.push(`  - メモ: ${e.notes.replace(/\n/g, ' ')}`);
      return lines;
    },
    /** 世界観ルール（通貨・単位・暦・文明・設定メモ）を Markdown の行に */
    worldLines(p) {
      const W = NS.WorldRules;
      const r = p.rules;
      const out = [];
      const stLines = W && W.settingLines ? W.settingLines(r.setting, p) : [];
      if (stLines.length) out.push('## 舞台', '', ...stLines, '');
      const coins = (r.currency.units || []).filter((u) => u.name && u.value > 0).sort((a, b) => b.value - a.value);
      if (coins.length || r.currency.prices.some((x) => x.item && x.price)) {
        out.push('## 通貨・物価', '');
        if (coins.length) out.push('- ' + coins.map((u, i) => (i === 0 ? `${u.name}1枚` : `${u.name}${Math.round(coins[0].value / u.value * 100) / 100}枚`)).join(' ＝ '));
        coins.filter((u) => u.reading || u.note).forEach((u) => out.push(`- ${u.name}${u.reading ? '（' + u.reading + '）' : ''}${u.note ? '：' + u.note.replace(/\n/g, ' ') : ''}`));
        if (r.currency.yen > 0 && coins.length) out.push(`- ${coins[coins.length - 1].name}1枚 ≒ ${r.currency.yen}円（読者向けの目安）`);
        r.currency.prices.filter((x) => x.item && x.price).forEach((x) => out.push(`- ${x.item}：${x.price}`));
        out.push('');
      }
      const units = (r.units.list || []).filter((u) => u.name && u.amount > 0);
      if (units.length) {
        out.push('## 単位', '');
        units.forEach((u) => out.push(`- ${W.KIND_LABEL[u.kind]}：${W.describeAmount(u)}`));
        out.push('');
      }
      const c = r.calendar;
      if (c.era || c.months.length || c.weekdays.length || c.noWeek || c.noClock || c.timeNote || c.yearNote) {
        out.push('## 暦と時刻', '');
        if (c.era) out.push(`- 年の数え方：${c.era}`);
        if (c.months.length) out.push(`- 月の名前：${c.months.join('、')}`);
        if (c.weekdays.length) out.push(`- 曜日：${c.weekdays.join('、')}`);
        if (c.noWeek) out.push('- 曜日はない');
        if (c.noClock) out.push('- 時計はない');
        if (c.timeNote) out.push(`- 時刻の言い方：${c.timeNote}`);
        if (c.yearNote) out.push(`- ${c.yearNote.replace(/\n/g, ' ')}`);
        out.push('');
      }
      const t = r.tech;
      if (t.cats.length || t.loanwords || t.extra) {
        out.push('## 文明の水準（この世界にないもの）', '');
        if (W.TECH_PRESETS[t.preset]) out.push(`- 時代の目安：${W.TECH_PRESETS[t.preset].label}`);
        W.TECH.filter((x) => t.cats.includes(x.id)).forEach((x) => out.push(`- ${x.label}はない（${x.words.slice(0, 5).map((w) => w[0]).join('・')}など）`));
        if (t.extra) out.push(`- ほかにないもの：${t.extra}`);
        if (t.loanwords) out.push('- カタカナの外来語は控える');
        if (t.allow) out.push(`- この世界にはあるもの：${t.allow}`);
        out.push('');
      }
      BIBLE.forEach(([key, label]) => {
        const v = r.bible[key];
        if (v && v.trim()) out.push(`## ${label}`, '', v.trim(), '');
      });
      return out;
    },
    toMarkdown(p) {
      const out = ['# ' + p.title + '　設定資料', ''];
      if (p.synopsis) out.push('## あらすじ', '', p.synopsis, '');
      ['character', 'place', 'term', 'org', 'creature'].forEach((t) => {
        const list = p.entries.filter((e) => e.type === t);
        if (!list.length) return;
        out.push('## ' + TYPE_LABEL[t], '');
        list.forEach((e) => out.push(...LoreFormat.entryLines(e, p)));
        out.push('');
      });
      if (p.rules.world) out.push('## 世界観', '', p.rules.world, '');
      LoreFormat.worldLines(p).forEach((x) => out.push(x));
      out.push('## 語り手', '', (NS.Consistency.NARRATORS[p.rules.narrator || 'auto'] || ''), '');
      if (p.rules.ng.length) {
        out.push('## 作中で使わない言葉', '');
        p.rules.ng.forEach((r) => out.push(`- ${r.word}${r.reason ? '：' + r.reason : ''}${r.suggestion ? '（→' + r.suggestion + '）' : ''}${r.scope === 'dialogue' ? '［台詞だけ］' : r.scope === 'all' ? '［台詞も地の文も］' : ''}`));
        out.push('');
      }
      if (p.rules.style.length) {
        out.push('## 表記統一ルール', '');
        p.rules.style.forEach((r) => out.push(`- ${r.from} → ${r.to}`));
        out.push('');
      }
      if (p.timeline.length) {
        out.push('## 年表', '');
        const kindOf = (t) => NS.Timeline.kindOf(NS.Timeline.kindsOf(p), t);
        const line = (t, mates, then) => out.push(`- ${t.when || ''}　${t.title || ''}${t.place && entryName(p, t.place) ? '（' + entryName(p, t.place) + '）' : ''}${t.now ? '【物語の今】' : ''}${kindOf(t) ? `【${NS.Timeline.kindName(kindOf(t))}】` : ''}${mates ? `［同じ時期：${mates}］` : ''}${then ? `［このとき：${then}］` : ''}${t.desc ? '：' + t.desc.replace(/\n/g, ' ') : ''}`);
        const rows = NS.Timeline.rowsOf(p);
        if (!rows.length) { if (calText(p.timelineCal)) out.push(`月日：${calText(p.timelineCal)}`, ''); p.timeline.forEach((t) => line(t)); }
        // 段に分けた年表は、段ごとに。ほかの段の同じ時期の出来事と、ほかの段ではいつにあたるかを添える
        const { periods, here } = timelineLayout(p);
        rows.forEach((r, k) => {
          out.push(`### ${NS.Timeline.rowName(rows, k)}`, '');
          if (NS.Timeline.paceOf(r)) out.push(`時間の進み方：${paceText(rows, k)}`, '');
          if (calText(r.cal)) out.push(`月日：${calText(r.cal)}`, '');
          periods.forEach((q) => q.items.filter((m) => m.r === k).forEach((m) => line(m.t, q.items.filter((o) => o.r !== k).map((o) => `${NS.Timeline.rowName(rows, o.r)}「${eventName(o.t)}」`).join('・'),
            rows.map((_, r2) => (q.items.some((o) => o.r === r2) ? '' : thenOn(here(r2, q)) && `${NS.Timeline.rowName(rows, r2)}では${thenOn(here(r2, q))}`)).filter(Boolean).join('・'))));
          if (k < rows.length - 1) out.push('');
        });
        out.push('');
      }
      return out.join('\n');
    },
  };

  // ───── 画面 ─────
  const V = {};
  let S = null;
  let lastTab = 'character'; // 画面を出入りしても、開いていた分類を覚えておく
  let openedFromList = false; // 狭い画面で一覧から開いたか（戻るボタンで履歴を戻す）
  function P() { return NS.App.project; }
  function touch() { NS.App.touch(); }

  V.mount = function (view, params) {
    const p = P();
    let tab = (S && S.tab) || lastTab || 'character';
    let selected = null;
    if (params.id) {
      const e = p.entries.find((x) => x.id === params.id);
      if (e) { tab = e.type; selected = e.id; }
    } else openedFromList = false;
    if (params.tab && TABS.some((t) => t.id === params.tab)) tab = params.tab;
    S = { view, tab, selected, q: '', mentionCache: null, linesCache: null, openCircle: params.circle || null };
    build();
  };
  V.unmount = function () { if (S) lastTab = S.tab; S = null; if (tlLeave) tlLeave(); NS.CrossView.leave(); };
  /** タブの数を書き直す（「食い違い」を調べ終わったとき） */
  V.refreshTabs = function () { if (S) renderTabs(); };

  function build() {
    clear(S.view);
    const layout = h('div', { class: 'lore-layout' });
    S.tabsEl = h('nav', { class: 'lore-tabs', 'aria-label': '設定資料の分類' });
    S.listPane = h('div', { class: 'lore-list-pane' });
    S.detail = h('section', { class: 'lore-detail' });
    layout.append(h('aside', { class: 'lore-side' }, S.tabsEl, S.listPane), S.detail);
    S.view.appendChild(layout);
    renderTabs();
    renderList();
    renderDetail();
  }

  // タブの名前は、狭いときに言葉の切れ目（「・」の後ろ、「世界観｜ルール」）でだけ折り返す。
  // CSS の word-break: keep-all で日本語の途中では折らず、<wbr> の所だけで折れるようにする
  function tabLabelParts(label) {
    // 後ろを見る正規表現（(?<=…)）は古いブラウザーではファイルごと読めなくなるので使わず、区切りの印を入れてから分ける
    const parts = String(label).replace(/・/g, '・\n').replace(/(.)(ルール)$/, '$1\n$2').split('\n').filter(Boolean);
    const out = [];
    parts.forEach((s, i) => { if (i) out.push(h('wbr')); out.push(s); });
    return out;
  }

  function renderTabs() {
    const p = P();
    clear(S.tabsEl);
    TABS.forEach((t) => {
      const n = TYPE_LABEL[t.id] ? p.entries.filter((e) => e.type === t.id).length
        : t.id === 'rules' ? p.rules.ng.length + p.rules.style.length : t.id === 'sigil' ? (p.glyphs || []).length + (p.circles || []).length
          : t.id === 'relmap' || t.id === 'cast' ? 0 : t.id === 'check' ? NS.CrossView.count(p) : p.timeline.length;
      S.tabsEl.appendChild(h('button', {
        type: 'button', class: 'lore-tab' + (S.tab === t.id ? ' active' : ''),
        onclick: () => {
          S.tab = t.id; lastTab = t.id; S.selected = null; S.q = ''; S.reorder = false;
          // 詳細を開いていた（URL に項目がある）なら、一覧の URL に戻す
          if (NS.App.params && NS.App.params.id) { openedFromList = false; NS.App.navigate('lore'); return; }
          renderTabs(); renderList(); renderDetail(); toTop();
        },
      }, icon(t.icon, 16), h('span', null, ...tabLabelParts(t.label)), n ? h('span', { class: 'count' }, n) : null));
    });
    // 狭い画面（タブが横に並ぶ）では、選んでいるタブが見えるように
    const act = S.tabsEl.querySelector('.lore-tab.active');
    if (act && S.tabsEl.scrollWidth > S.tabsEl.clientWidth) {
      requestAnimationFrame(() => {
        if (!S) return;
        const l = act.offsetLeft - S.tabsEl.offsetLeft;
        if (l < S.tabsEl.scrollLeft + 8 || l + act.offsetWidth > S.tabsEl.scrollLeft + S.tabsEl.clientWidth - 8) {
          S.tabsEl.scrollLeft = l - (S.tabsEl.clientWidth - act.offsetWidth) / 2;
        }
      });
    }
  }

  function openEntry(e) {
    if (narrow()) {
      // 狭い画面では履歴に積み、端末の「戻る」で一覧に戻れるようにする
      lastTab = S.tab;
      openedFromList = true;
      NS.App.navigate('lore', { id: e.id });
      return;
    }
    S.selected = e.id;
    S.renderItems();
    renderDetail();
  }

  function backToList() {
    lastTab = S.tab;
    if (openedFromList) { openedFromList = false; history.back(); return; }
    S.selected = null;
    NS.App.navigate('lore');
  }

  /** 狭い画面では「一覧」と「詳細」を切り替えて表示する（選んでいるかどうかを枠に印す） */
  function syncLayout() {
    const layout = S.view.querySelector('.lore-layout');
    if (!layout) return;
    layout.classList.toggle('no-list', !TYPE_LABEL[S.tab]);
    layout.classList.toggle('has-selection', !!(TYPE_LABEL[S.tab] && S.selected && P().entries.some((x) => x.id === S.selected)));
  }
  const narrow = () => NS.Shape.drawers();
  /** 指で操作する端末か（ドラッグで落とす・Ctrl+V の案内は出さない） */
  const touchUI = () => !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(hover: hover)').matches);
  function toTop() { if (narrow()) S.view.scrollTop = 0; }

  function renderList() {
    const p = P();
    clear(S.listPane);
    S.listPane.hidden = !TYPE_LABEL[S.tab];
    syncLayout();
    if (!TYPE_LABEL[S.tab]) return;
    const search = h('input', {
      class: 'input', type: 'search', placeholder: '検索（説明やメモの中も）', value: S.q, 'aria-label': UI.tf('{kind}を検索（名前・読み・別名のほか、説明やメモの中も）', { kind: UI.tf(TYPE_LABEL[S.tab]) }),
      oninput: (e) => { S.q = e.target.value; renderItems(); },
    });
    const items = h('ul', { class: 'entry-list' });
    const countEl = h('span', { class: 'small muted', 'aria-live': 'polite' });
    const sortSel = h('select', {
      class: 'input lore-sort', 'aria-label': '並べ方',
      onchange: (ev) => { UI.lsSet('tsuzuri.loreSort', ev.target.value); syncOrderBtn(); renderItems(); },
    }, SORTS.map(([v, l]) => h('option', { value: v, selected: sortMode() === v }, l)));
    // 順番を変える（ドラッグではなく ↑↓ のボタンで。WCAG 2.2「2.5.7 ドラッグ操作」：ドラッグに頼らず、押すだけでできる方法を）
    const orderMsg = h('span', { class: 'visually-hidden', 'aria-live': 'polite' });
    const orderBtn = btn('順番を変える', { icon: 'list', small: true, ghost: true, class: 'lore-order-btn', title: '一覧の順番を ↑↓ で変えます（設定資料集や出番表もこの順になります）', onClick: () => {
      S.reorder = !S.reorder;
      if (S.reorder) { S.q = ''; search.value = ''; }
      syncOrderBtn();
      renderItems();
    } });
    const syncOrderBtn = () => {
      const can = sortMode() === 'added';
      if (!can) S.reorder = false;
      orderBtn.hidden = !can;
      orderBtn.setAttribute('aria-pressed', S.reorder ? 'true' : 'false');
      orderBtn.classList.toggle('active', !!S.reorder);
      const lab = orderBtn.querySelector('span');
      if (lab) lab.textContent = UI.tf(S.reorder ? '並べ終える' : '順番を変える'); // textContent は UI.h を通らないので
      search.disabled = !!S.reorder;
      items.classList.toggle('reordering', !!S.reorder);
    };
    /** 同じ分類の中で、1つ上（dir=-1）か下（dir=1）へ移す。ほかの分類の並びは変えない */
    const moveEntry = (e, dir) => {
      const same = p.entries.filter((x) => x.type === e.type);
      const k = same.indexOf(e);
      const other = same[k + dir];
      if (!other) return;
      const from = p.entries.indexOf(e);
      p.entries.splice(from, 1);
      const to = p.entries.indexOf(other);
      p.entries.splice(dir < 0 ? to : to + 1, 0, e);
      touch();
      renderItems();
      orderMsg.textContent = NS.UI.tf(dir < 0 ? '「{name}」を上へ移しました（{n}番目）' : '「{name}」を下へ移しました（{n}番目）', { name: e.name || NS.UI.tf('名前なし'), n: k + dir + 1 });
      // 続けて押せるように、同じボタンへ戻す（端まで来たら反対のボタンへ）
      const row = items.querySelector(`[data-id="${CSS.escape(e.id)}"]`);
      const again = row && (row.querySelector(dir < 0 ? '.order-up' : '.order-down'));
      const target = again && !again.disabled ? again : row && row.querySelector(dir < 0 ? '.order-down' : '.order-up');
      if (target) target.focus();
    };
    const renderItems = () => {
      clear(items);
      const q = S.reorder ? '' : S.q.trim();
      const all = p.entries.filter((e) => e.type === S.tab);
      const where = new Map();
      const hits = all.filter((e) => { const m = matchEntry(p, e, q); if (m.where) where.set(e, m.where); return m.hit; });
      const list = S.reorder ? hits : sortEntries(hits, sortMode());
      // textContent は UI.h を通らないので、ここで画面の言葉に直す
      countEl.textContent = S.reorder ? UI.tf('↑↓ で順番を変えます')
        : q ? (list.length ? UI.tf('{n}件見つかりました（{all}件中）', { n: list.length, all: all.length }) : UI.tf('{all}件中、見つかりません', { all: all.length }))
          : UI.tf('{n}件', { n: all.length });
      if (!list.length) items.appendChild(h('li', { class: 'muted small empty-li' }, q ? `「${q}」は見つかりませんでした。名前・読み・別名と、説明の欄・自由項目・メモの中を探しました。` : 'まだ登録がありません'));
      list.forEach((e, i) => {
        const sub = listSub(p, e);
        // 名前以外の欄で見つかったときは、どの欄のどこかを出す
        const hitText = where.get(e);
        const thumb = listThumb(e);
        const open = () => { if (!S.reorder) openEntry(e); };
        items.appendChild(h('li', {
          class: 'entry-item' + (S.selected === e.id ? ' active' : ''), tabindex: S.reorder ? null : 0, 'data-id': e.id,
          onclick: open,
          onkeydown: (ev) => { if (ev.target === ev.currentTarget && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); open(); } },
        },
        thumb || h('span', { class: 'color-dot', style: { background: e.color || 'var(--line-strong)' } }),
        h('span', { class: 'entry-item-text' }, h('span', { class: 'entry-item-name' }, e.name || '名前なし'),
          sub ? h('span', { class: 'muted small' }, sub) : null,
          hitText ? h('span', { class: 'small entry-item-hit' }, hitText) : null),
        S.reorder ? h('span', { class: 'order-btns' },
          btn('', { icon: 'up', small: true, ghost: true, class: 'order-up', title: `「${e.name || '名前なし'}」を上へ`, disabled: i === 0, onClick: (ev) => { ev.stopPropagation(); moveEntry(e, -1); } }),
          btn('', { icon: 'down', small: true, ghost: true, class: 'order-down', title: `「${e.name || '名前なし'}」を下へ`, disabled: i === list.length - 1, onClick: (ev) => { ev.stopPropagation(); moveEntry(e, 1); } })) : null));
      });
    };
    S.renderItems = renderItems;
    S.listPane.append(
      h('div', { class: 'row' }, search, btn('追加', { icon: 'plus', small: true, primary: true, onClick: () => {
        const e = newEntry(S.tab);
        p.entries.push(e);
        S.q = '';
        touch();
        if (narrow()) {
          openEntry(e);
        } else {
          S.selected = e.id;
          renderTabs();
          renderList();
          renderDetail();
        }
        const nameInput = S && S.detail.querySelector('.entry-name-input');
        if (nameInput) { nameInput.focus(); nameInput.select(); }
      } })),
      h('div', { class: 'row wrap lore-list-btns' }, btn('名前を考える', { icon: 'dice', small: true, ghost: true, title: '人物名・地名などの候補を出します', onClick: () => namesDialog(S.tab) }),
        S.tab === 'creature' && NS.Creature && p.entries.some((e) => e.type === 'creature')
          ? btn('大きさくらべ', { icon: 'ruler', small: true, ghost: true, title: '生物ぜんぶを人と同じ縮尺で並べた図', onClick: lineupDialog }) : null,
        orderBtn),
      h('div', { class: 'row lore-list-tools' }, countEl, sortSel),
      orderMsg,
      items);
    // ごみ箱は、中に何かあるときだけ出す（DOM の append は null を「null」という文字にしてしまうので分けて足す）
    if ((p.loreTrash || []).length) {
      S.listPane.append(h('div', { class: 'lore-trash-link-row' }, btn(`ごみ箱（${p.loreTrash.length}）`, { icon: 'trash', small: true, ghost: true, class: 'lore-trash-btn', title: `消した項目は${NS.Store.TRASH_DAYS}日間ここから戻せます`, onClick: openLoreTrash })));
    }
    syncOrderBtn();
    renderItems();
  }

  /** 一覧の2行目（人物は役割・年齢、場所は種類と所在地、組織は種類と拠点 など） */
  function listSub(p, e) {
    const f = e.fields || {};
    if (e.type === 'character') return [f.role, f.age ? f.age + (/歳|才/.test(f.age) ? '' : '歳') : ''].filter(Boolean).join('・');
    if (e.type === 'creature') return [f.kind, f.length].filter(Boolean).join('・');
    const where = e.type === 'place' ? entryName(p, f.parent) : e.type === 'org' ? entryName(p, f.base) : '';
    return [f.kind || '', where ? `（${where}）` : ''].join('').replace(/^（(.*)）$/, '$1');
  }
  /** 一覧の小さな絵（人物の立ち絵など、貼った絵があるとき）。顔が入りやすいよう、上のほうを丸く切り抜いて出す */
  function listThumb(e) {
    const C = NS.Creature;
    if (e.type === 'creature' || !e.art || !C || !C.ART_RE.test(e.art.src || '')) return null;
    return h('img', { class: 'entry-thumb' + (e.art.flip ? ' flip' : ''), src: e.art.src, alt: '', loading: 'lazy', decoding: 'async', style: { borderColor: e.color || 'var(--line)' } });
  }

  // ───── 一覧の検索と並べ方 ─────
  // 「並べた順」は、はじめは登録した順。「順番を変える」で並べ替えた順（設定資料集・出番表もこの順）
  const SORTS = [['added', '並べた順'], ['kana', '五十音順（読み）'], ['recent', '最近直した順']];
  const sortMode = () => { const v = UI.lsGet('tsuzuri.loreSort', 'added'); return SORTS.some(([k]) => k === v) ? v : 'added'; };
  // 五十音順：日本語の並べ方（MDN「Intl.Collator」）。読みがなければ名前で
  const collator = typeof Intl !== 'undefined' && Intl.Collator ? new Intl.Collator('ja') : null;
  /** 探すとき・並べるときは、大文字と小文字・全角と半角・ひらがなとカタカナの違いを気にしない */
  const fold = (s) => String(s || '').normalize('NFKC').toLowerCase().replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
  function sortEntries(list, mode) {
    if (mode === 'kana') {
      const key = (e) => fold(e.reading || e.name);
      return list.slice().sort((a, b) => (collator ? collator.compare(key(a), key(b)) : (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)));
    }
    if (mode === 'recent') return list.slice().sort((a, b) => (+b.updatedAt || +b.createdAt || 0) - (+a.updatedAt || +a.createdAt || 0));
    return list;
  }
  /**
   * 検索：名前・読み・別名のほか、役割や説明などの欄・自由項目・メモの中も探す。
   * 名前以外の欄で見つかったときは、where に「役割：主人公」のような、どの欄のどこかを入れる
   */
  function matchEntry(p, e, q) {
    const fq = fold(q);
    if (!fq) return { hit: true };
    if ([e.name, e.reading].concat(e.aliases || []).some((s) => fold(s).includes(fq))) return { hit: true };
    const fields = [];
    (SCHEMA[e.type] || []).forEach((f) => {
      if (!f.key || !e.fields[f.key]) return;
      fields.push([f.label, f.type === 'entry' ? entryName(p, e.fields[f.key]) : fieldText(f, e.fields[f.key])]);
    });
    // ギフト・特別な力は、名前（「鑑定」など）でも中身でも見つける
    giftsOf(e).forEach((g) => fields.push([NS.People.giftTitle(g), NS.People.giftBody(g), true]));
    // 自由項目は、項目名（「好きな食べ物」など）でも見つける
    (e.custom || []).forEach((c) => { if (c.k || c.v) fields.push([c.k || '自由項目', c.v || '', !!c.k]); });
    if (e.notes) fields.push(['メモ', e.notes]);
    for (const [label, val, byKey] of fields) {
      const v = String(val || '');
      const fv = fold(v);
      const k = fv.indexOf(fq);
      if (k < 0 && !(byKey && fold(label).includes(fq))) continue;
      // 見つかった所の前後を少しだけ（字数が変わる文字があるときは、欄のはじめから）
      const at = k >= 0 && fv.length === v.length ? k : 0;
      const a = Math.max(0, at - 8);
      const b = Math.min(v.length, at + fq.length + 16);
      const snip = (a > 0 ? '…' : '') + v.slice(a, b).replace(/\s+/g, ' ') + (b < v.length ? '…' : '');
      return { hit: true, where: `${label}：${snip}` };
    }
    return { hit: false };
  }

  V.openNames = function () { if (S) namesDialog(S.tab); }; // ほかの画面の「名前を考えるを開く」から（js/places.js）
  /** 名前を考える（候補から、そのまま設定資料に足せる） */
  function namesDialog(tab) {
    const p = P();
    const N = NS.Names;
    const placeTab = tab === 'place';
    const styleKeys = Object.keys(N.STYLES).filter((k) => (placeTab ? !N.STYLES[k].person : true));
    const prefs = UI.lsGet('tsuzuri.namePref', {}) || {};
    let style = styleKeys.includes(prefs[tab]) ? prefs[tab] : (placeTab ? 'placeJp' : 'jp');
    let gender = prefs.gender || 'any';
    const chips = h('div', { class: 'chips' });
    const genderBox = h('div', { class: 'chips' });
    const list = h('div', { class: 'name-list' });
    let hintOpen = false;
    const hintBox = h('div', { class: 'name-hint-box' }); // 名前の付け方のヒント（作り方を変えると、その分も入れかえる）
    const renderChips = () => {
      clear(chips);
      styleKeys.forEach((k) => chips.appendChild(h('button', { type: 'button', class: 'chip' + (style === k ? ' active' : ''), 'aria-pressed': style === k ? 'true' : 'false',
        onclick: () => { style = k; prefs[tab] = k; UI.lsSet('tsuzuri.namePref', prefs); renderChips(); roll(); } }, N.STYLES[k].label)));
      clear(hintBox);
      if (NS.NameHint) hintBox.appendChild(NS.NameHint.details(style, { open: hintOpen, onToggle: (v) => { hintOpen = v; } }));
      clear(genderBox);
      genderBox.hidden = !N.STYLES[style].person;
      [['any', 'どちらも'], ['m', '男性'], ['f', '女性']].forEach(([k, l]) => genderBox.appendChild(h('button', { type: 'button', class: 'chip' + (gender === k ? ' active' : ''),
        onclick: () => { gender = k; prefs.gender = k; UI.lsSet('tsuzuri.namePref', prefs); renderChips(); roll(); } }, l)));
    };
    const roll = () => {
      clear(list);
      const avoid = p.entries.map((e) => e.name);
      N.generate(style, { gender, count: 12, avoid }).forEach((n) => {
        const isPerson = N.STYLES[style].person;
        const type = isPerson ? 'character' : 'place';
        const addBtn = btn(isPerson ? '人物に追加' : '場所に追加', { small: true, icon: 'plus', onClick: () => {
          const e = newEntry(type, n.name);
          e.reading = (n.reading || '').replace(/\s/g, '');
          // 名だけ・姓だけで書いても同じ人物と分かるように
          if (n.given && n.family) e.aliases = [n.given, n.family].filter((a) => a && a !== n.name);
          p.entries.push(e);
          touch();
          addBtn.disabled = true;
          addBtn.textContent = NS.UI.tf('追加しました');
          if (S && S.tab === type) { renderTabs(); renderList(); }
        } });
        list.appendChild(h('div', { class: 'name-row' },
          h('div', { class: 'name-main' }, h('strong', null, n.name), n.reading ? h('span', { class: 'small muted' }, n.reading) : null),
          h('span', { class: 'small muted name-note' }, n.note || ''),
          btn('', { icon: 'copy', small: true, ghost: true, title: 'コピー', onClick: async () => {
            try { await navigator.clipboard.writeText(n.name); UI.toast('コピーしました'); } catch (err) { UI.toast('コピーできませんでした', 'error'); }
          } }),
          addBtn));
      });
    };
    renderChips();
    roll();
    UI.modal({
      title: '名前を考える', wide: true,
      body: h('div', { class: 'stack names-dlg' },
        h('p', { class: 'small muted' }, '気に入った名前は、そのまま設定資料に足せます（和名は読みと、名だけ・姓だけの呼び方も一緒に登録します）。'),
        chips, genderBox,
        list, hintBox),
      actions: [{ label: 'ほかの候補', icon: 'dice', onClick: () => { roll(); return false; } }, { label: '閉じる', primary: true }],
    });
  }

  function renderDetail() {
    NS.CrossView.leave();
    clear(S.detail);
    if (tlLeave && S.tab !== 'timeline') tlLeave();
    S.refreshFigure = null;
    syncLayout();
    S.detail.classList.toggle('full', S.tab === 'relmap' || S.tab === 'sigil');
    if (S.tab === 'relmap') { NS.RelMap.mount(S.detail); return; }
    if (S.tab === 'sigil') { NS.SigilView.mount(S.detail, { circle: S.openCircle }); S.openCircle = null; return; }
    if (S.tab === 'rules') { S.detail.appendChild(rulesPane()); return; }
    if (S.tab === 'timeline') { S.detail.appendChild(timelinePane()); return; }
    if (S.tab === 'cast') { S.detail.appendChild(castPane()); return; }
    if (S.tab === 'check') { const box = h('div'); S.detail.appendChild(box); box.replaceWith(NS.CrossView.pane()); return; }
    const p = P();
    const e = p.entries.find((x) => x.id === S.selected && x.type === S.tab);
    if (!e) {
      S.detail.appendChild(h('div', { class: 'empty big' },
        icon(TYPE_ICON[S.tab], 40),
        h('p', null, UI.tf('一覧から{kind}を選ぶか、「追加」で新しく登録します。', { kind: UI.tf(TYPE_LABEL[S.tab]) })),
        S.tab === 'character' ? h('p', { class: 'muted small' }, '一人称・呼び方・髪や瞳の色・年齢・登場範囲を入れておくと、本文との食い違いを自動でチェックします。') : null));
      return;
    }
    // 狭い画面では、一覧へ戻るボタンを付ける
    S.detail.appendChild(h('div', { class: 'lore-back-row' }, btn(`${TYPE_LABEL[S.tab]}の一覧へ`, {
      icon: 'left', small: true, ghost: true, class: 'lore-back',
      onClick: backToList,
    })));
    S.detail.appendChild(entryForm(e));
  }

  function changed(e, rerenderList) {
    e.updatedAt = Date.now();
    touch();
    if (rerenderList && S.renderItems) S.renderItems();
  }

  /** 消したものを「元に戻す」お知らせ（7秒ほど出る） */
  function undoToast(msg, onUndo) { toast(msg, null, { label: '元に戻す', onClick: onUndo }); }

  // ───── 設定資料のごみ箱（消した項目は30日間ここに残り、元の位置に戻せる） ─────
  const TRASH_MAX = 20;
  /** 項目をごみ箱へ移す。ほかの人物からの関係・地図に置いた生物の絵・すみかの印も外して、戻すときのために覚えておく */
  function trashEntry(p, e) {
    const rec = { at: Date.now(), pos: Math.max(0, p.entries.indexOf(e)), entry: e, rels: [], stamps: [], habs: [] };
    p.entries.forEach((x) => {
      if (x === e || !Array.isArray(x.relations)) return;
      const keep = [];
      x.relations.forEach((r, i) => { if (r && r.targetId === e.id) rec.rels.push({ from: x.id, i, rel: r }); else keep.push(r); });
      if (keep.length !== x.relations.length) x.relations = keep;
    });
    (p.maps || []).forEach((m) => {
      // 生物は、地図に置いた絵も外す（残すと目印の形だけが残るため）
      if (e.type === 'creature' && Array.isArray(m.stamps)) {
        const pull = (host, deep) => { const keep = []; host.stamps.forEach((st, i) => { if (st && st.a === 'creature:' + e.id) rec.stamps.push(Object.assign({ map: m.id, i, st }, deep ? { deep: true } : null)); else keep.push(st); }); if (keep.length !== host.stamps.length) host.stamps = keep; };
        pull(m); if (m.real && m.real.deep && Array.isArray(m.real.deep.stamps)) pull(m.real.deep, true); // 拡大したときだけ出る絵も
      }
      // すみかにした領域は、ふつうの領域に戻す（描いた形は残す）
      (m.areas || []).forEach((ar) => { if (ar && ar.creature === e.id) { rec.habs.push({ map: m.id, area: ar.id }); delete ar.creature; } });
    });
    const k = p.entries.indexOf(e);
    if (k >= 0) p.entries.splice(k, 1);
    p.loreTrash = (p.loreTrash || []).concat([rec]).slice(-TRASH_MAX);
    return rec;
  }
  /** ごみ箱から戻す（消したときの位置へ。ほかの人物からの関係・地図の絵・すみかの印もつなぎ直す） */
  function restoreEntry(p, rec) {
    const k = (p.loreTrash || []).indexOf(rec);
    if (k >= 0) p.loreTrash.splice(k, 1);
    const e = rec.entry;
    if (p.entries.some((x) => x.id === e.id)) e.id = UI.uid('e');
    p.entries.splice(Math.min(rec.pos, p.entries.length), 0, e);
    rec.rels.forEach(({ from, i, rel }) => {
      const x = p.entries.find((y) => y.id === from);
      if (!x || !Array.isArray(x.relations) || x.relations.includes(rel)) return;
      rel.targetId = e.id;
      x.relations.splice(Math.min(i, x.relations.length), 0, rel);
    });
    rec.stamps.forEach(({ map, i, st, deep }) => {
      const m = (p.maps || []).find((y) => y.id === map);
      if (!m) return;
      const host = deep && m.real ? m.real.deep || (m.real.deep = {}) : m;
      host.stamps = Array.isArray(host.stamps) ? host.stamps : [];
      if (stampsOf(m).some((y) => y && (y === st || (st.id && y.id === st.id)))) return;
      st.a = 'creature:' + e.id;
      host.stamps.splice(Math.min(i, host.stamps.length), 0, st);
    });
    rec.habs.forEach(({ map, area }) => {
      const m = (p.maps || []).find((y) => y.id === map);
      const ar = m && (m.areas || []).find((y) => y && y.id === area);
      if (ar && !ar.creature) ar.creature = e.id;
    });
    return e;
  }
  /** ごみ箱から戻して、その項目を開く */
  function restoreFromTrash(rec) {
    const p = P();
    if (!p || !(p.loreTrash || []).includes(rec)) return;
    const e = restoreEntry(p, rec);
    touch();
    lastTab = e.type;
    openedFromList = false;
    NS.App.navigate('lore', { id: e.id });
    toast(`「${e.name || '名前なし'}」を戻しました`);
  }
  /** ごみ箱（消した設定資料）を開く */
  function openLoreTrash() {
    const p = P();
    const list = h('div', { class: 'trash-list' });
    let closeFn = null;
    const render = () => {
      clear(list);
      const items = (p.loreTrash || []).slice().reverse();
      if (!items.length) { list.appendChild(h('p', { class: 'muted' }, 'ごみ箱は空です。')); return; }
      items.forEach((t) => {
        const e = t.entry;
        const left = Math.max(0, NS.Store.TRASH_DAYS - Math.floor((Date.now() - t.at) / 86400000));
        const extra = [t.rels.length ? UI.tf('ほかの人物からの関係{n}件', { n: t.rels.length }) : '', t.stamps.length ? UI.tf('地図の絵{n}か所', { n: t.stamps.length }) : '', t.habs.length ? 'すみか' : ''].filter(Boolean).join('・');
        list.appendChild(h('div', { class: 'trash-row lore-trash-row' },
          h('div', null,
            h('div', { class: 'lore-trash-name' }, h('span', { class: 'type-badge t-' + e.type }, TYPE_LABEL[e.type] || ''), h('strong', null, e.name || '名前なし')),
            h('span', { class: 'small muted' }, `${UI.relTime(t.at)}に削除・あと${left}日で完全に消えます${extra ? `（${extra}も一緒に戻ります）` : ''}`)),
          btn('戻す', { small: true, onClick: () => { if (closeFn) closeFn(); restoreFromTrash(t); } }),
          btn('', { icon: 'trash', small: true, ghost: true, title: '完全に削除', onClick: async () => {
            if (!(await UI.confirm(`「${e.name || '名前なし'}」を完全に削除します。元に戻せません。`, { danger: true, okLabel: '完全に削除' }))) return;
            p.loreTrash = (p.loreTrash || []).filter((x) => x !== t);
            touch();
            render();
            if (S && TYPE_LABEL[S.tab]) renderList();
          } })));
      });
    };
    render();
    closeFn = UI.modal({
      title: 'ごみ箱（消した設定資料）',
      body: h('div', { class: 'stack' }, h('p', { class: 'small muted' }, `消した項目は ${NS.Store.TRASH_DAYS}日間（新しいものから${TRASH_MAX}件まで）ここに残り、元の位置に戻せます。ほかの人物からの関係や、地図に置いた生物の絵も一緒に戻ります。`), list),
      actions: [{ label: '閉じる', primary: true }],
    });
  }

  function textInput(value, onInput, opts) {
    opts = opts || {};
    return h(opts.textarea ? 'textarea' : 'input', Object.assign({
      class: 'input' + (opts.class ? ' ' + opts.class : ''), value: value || '', placeholder: opts.placeholder || '',
      oninput: (ev) => onInput(ev.target.value),
    }, opts.textarea ? { rows: opts.rows || 3 } : { type: 'text' }));
  }

  function entrySelect(p, type, value, onChange, excludeId) {
    const sel = h('select', { class: 'input', onchange: (ev) => onChange(ev.target.value) });
    sel.appendChild(h('option', { value: '' }, '（なし）'));
    p.entries.filter((x) => x.type === type && x.id !== excludeId).forEach((x) => sel.appendChild(h('option', { value: x.id, selected: x.id === value }, x.name)));
    return sel;
  }

  function chapterSelect(p, value, onChange) {
    const sel = h('select', { class: 'input', onchange: (ev) => onChange(ev.target.value ? parseInt(ev.target.value, 10) : null) });
    sel.appendChild(h('option', { value: '' }, '（指定なし）'));
    p.chapters.forEach((c, i) => sel.appendChild(h('option', { value: i + 1, selected: +value === i + 1 }, `第${i + 1}話　${c.title}`)));
    return sel;
  }


  // ───── 設定の「何話から」（話の途中で変わること）─────
  /** 「何話から」を付けられる欄の一覧：[鍵, 見出し] */
  function sinceFields(e) {
    const out = [];
    (SCHEMA[e.type] || []).forEach((f) => { if (f.key && f.type !== 'entry') out.push([f.key, f.label]); });
    (e.custom || []).forEach((c) => { const k = String((c && c.k) || '').trim(); if (k) out.push(['custom:' + k, k]); });
    out.push(['notes', 'メモ']);
    return out;
  }
  /** どの話からかを選ぶ欄（話の番号ではなく id で覚える。並べ替えてもずれない） */
  function chapterPick(p, value, onChange) {
    const sel = h('select', { class: 'input', 'aria-label': 'どの話から', onchange: (ev) => onChange(ev.target.value) });
    sel.appendChild(h('option', { value: '' }, '（話を選ぶ）'));
    p.chapters.forEach((c, i) => sel.appendChild(h('option', { value: c.id, selected: c.id === value }, `第${i + 1}話　${c.title || '無題'}`)));
    return sel;
  }
  /**
   * 「話の途中で変わること」の欄。
   * 上の欄に書いた内容は「第1話から」の内容として、ここで選んだ話から新しい内容に変わるものとして、本文と比べます。
   */
  function sinceSection(e) {
    const p = P(); const Q = NS.Since; const box = h('div', { class: 'since-box' });
    if (!Q) return box;
    const render = () => {
      UI.clear(box);
      const rows = Q.all(p, e); const fields = sinceFields(e);
      const labelOf = (k) => (fields.find(([x]) => x === k) || [])[1] || String(k || '').replace(/^custom:/, '') || '（欄なし）';
      box.appendChild(h('p', { class: 'small muted' },
        '「第10話から髪が短い」のように、話の途中で変わることを書けます。上の欄に書いた内容が、第1話からの内容になります。'));
      if (rows.length) {
        box.appendChild(h('p', { class: 'small muted' }, '食い違いチェックは、その話の時点の設定とくらべます。変わったあとの話で前の内容が出てきたときだけ、知らせます。'));
      }
      rows.forEach((r) => {
        const row = h('div', { class: 'since-row' });
        const fsel = h('select', { class: 'input', 'aria-label': 'どの欄', onchange: (ev) => { r.field = ev.target.value; const t = e.since.find((x) => x.id === r.id); if (t) t.field = r.field; changed(e); render(); } });
        let known = false;
        fields.forEach(([k, lb]) => { if (k === r.field) known = true; fsel.appendChild(h('option', { value: k, selected: k === r.field }, lb)); });
        if (!known) fsel.insertBefore(h('option', { value: r.field, selected: true }, labelOf(r.field)), fsel.firstChild);
        row.appendChild(h('label', { class: 'since-part' }, h('span', { class: 'small muted' }, '変わる欄'), fsel));
        row.appendChild(h('label', { class: 'since-part' }, h('span', { class: 'small muted' }, 'どの話から'),
          chapterPick(p, r.ch, (v) => { const t = e.since.find((x) => x.id === r.id); if (t) t.ch = v; changed(e); render(); })));
        row.appendChild(h('label', { class: 'since-part since-text' }, h('span', { class: 'small muted' }, 'その話からの内容'),
          textInput(r.text, (v) => { const t = e.since.find((x) => x.id === r.id); if (t) t.text = v; changed(e); }, { placeholder: '例：短い黒髪（空にすると、そこから書いていないことになります）' })));
        row.appendChild(btn('', { icon: 'trash', ghost: true, small: true, title: 'この行を消す', onClick: () => { Q.remove(e, r.id); changed(e); render(); } }));
        if (!r.no) row.appendChild(h('p', { class: 'small warn-text' }, '話が見つかりません。消した話かもしれません。話を選び直すか、この行を消してください。'));
        box.appendChild(row);
      });
      box.appendChild(btn('「何話から」を足す', { icon: 'plus', small: true, ghost: true, onClick: () => {
        const cur = NS.App.currentChapter && NS.App.currentChapter();
        Q.add(e, { field: (fields[0] || [''])[0], ch: cur ? cur.id : (p.chapters[0] || {}).id || '', text: '' });
        changed(e); render();
        const last = box.querySelectorAll('.since-row .since-text input');
        if (last.length) { last[last.length - 1].focus(); }
      } }));
    };
    render();
    return box;
  }

  function entryForm(e) {
    const p = P();
    const form = h('div', { class: 'entry-form' });
    const more = btn('', { icon: 'more', ghost: true, title: 'その他' });
    more.addEventListener('click', () => UI.menu(more, [
      { label: '複製', icon: 'copy', onClick: () => {
        const copy = JSON.parse(JSON.stringify(e));
        copy.id = UI.uid('e');
        copy.name += '（複製）';
        copy.createdAt = copy.updatedAt = Date.now(); // 「最近直した順」で上に来るように
        // 複製のすぐ下に置く（並べた順で元の項目のとなり）
        const at = p.entries.indexOf(e);
        p.entries.splice(at >= 0 ? at + 1 : p.entries.length, 0, copy);
        touch();
        const focusName = () => setTimeout(() => { const el = S && S.detail.querySelector('.entry-name-input'); if (el) { el.focus(); el.select(); } }, 80);
        if (narrow()) { NS.App.navigate('lore', { id: copy.id }); focusName(); return; }
        S.selected = copy.id;
        renderTabs(); renderList(); renderDetail();
        focusName();
      } },
      { label: '本文で探す', icon: 'search', onClick: () => searchInChapters(e) },
      { label: '文章でコピー', icon: 'file', onClick: () => copyEntryText(e) },
      null,
      { label: '削除（ごみ箱へ）', icon: 'trash', danger: true, onClick: async () => {
        // ごみ箱へ移す（30日間は戻せる）。ほかの人物からの関係・地図に置いた生物の絵・すみかの印も、戻すときのために覚えておく
        // ごみ箱がいっぱいのときだけは、いちばん古いものが完全に消えるので、先に確かめる
        const tr = p.loreTrash || [];
        if (tr.length >= TRASH_MAX) {
          const oldest = tr[0].entry;
          if (!(await UI.confirm(`ごみ箱がいっぱい（${TRASH_MAX}件）です。「${e.name || '名前なし'}」をごみ箱へ移すと、いちばん古い「${oldest.name || '名前なし'}」が完全に消えます（元に戻せません）。`, { danger: true, okLabel: 'ごみ箱へ移す' }))) return;
          if (!p.entries.includes(e)) return; // 確かめている間に消えていたら何もしない
        }
        const rec = trashEntry(p, e);
        S.selected = null;
        touch();
        const onMaps = rec.stamps.length;
        toast(`「${e.name || '名前なし'}」をごみ箱に移しました（${NS.Store.TRASH_DAYS}日間は戻せます${onMaps ? `。地図に置いた${onMaps}か所の絵も一緒に` : ''}）`, null, { label: '元に戻す', onClick: () => restoreFromTrash(rec) });
        if (NS.App.params && NS.App.params.id) { lastTab = S.tab; openedFromList = false; NS.App.navigate('lore'); return; }
        renderTabs(); renderList(); renderDetail();
      } },
    ]));

    // 見出し
    const colorRow = h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': '色' }, [''].concat(UI.SWATCHES).map((c) => h('button', {
      type: 'button', class: 'swatch' + ((e.color || '') === c ? ' active' : ''), title: c ? '色' : '色なし', 'aria-label': c || '色なし',
      style: { background: c || 'transparent' },
      onclick: (ev) => { e.color = c; changed(e, true); ev.currentTarget.parentNode.querySelectorAll('.swatch').forEach((s) => s.classList.remove('active')); ev.currentTarget.classList.add('active'); },
    })));
    const dupBox = h('div', { class: 'dup-warn', role: 'status', hidden: true });
    const syncDup = () => {
      const list = nameClashes(p, e);
      clear(dupBox);
      dupBox.hidden = !list.length;
      if (!list.length) return;
      dupBox.append(icon('alert', 15), h('span', null,
        list.map((c) => `「${c.word}」は${TYPE_LABEL[c.other.type] || ''}「${c.other.name || '名前なし'}」の${c.otherIsName ? '名前' : '別名'}でもあります`).join('。') +
        '。本文で数えるときや台詞を集めるとき、どちらのことか区別できません（別名を変えるか、どちらかから外すと確かになります）。'));
    };
    const nameInput = textInput(e.name, (v) => { e.name = v; S.mentionCache = null; S.linesCache = null; changed(e, true); if (S.refreshFigure) S.refreshFigure(); syncDup(); }, { class: 'entry-name-input', placeholder: '名前' });
    // 国の名前を変えたら、その国の国籍を持つ人物も直す（書き終えたとき）
    if ((e.type === 'place' || e.type === 'org') && NS.PeopleView) nameInput.addEventListener('change', () => NS.PeopleView.follow());
    form.appendChild(h('div', { class: 'entry-head' },
      h('span', { class: 'type-badge t-' + e.type }, TYPE_LABEL[e.type]),
      nameInput,
      more));
    form.appendChild(h('div', { class: 'grid-2' },
      UI.field('読み', textInput(e.reading, (v) => { e.reading = v; changed(e); }, { placeholder: 'ふりがな' })),
      UI.field('別名・愛称', textInput(e.aliases.join('、'), (v) => { e.aliases = v.split(/[、,，\/／]/).map((s) => s.trim()).filter(Boolean); S.mentionCache = null; S.linesCache = null; changed(e); syncDup(); }, { placeholder: '、で区切る' }),
        '本文中の呼び名も登録すると検出精度が上がります')));
    form.appendChild(dupBox);
    syncDup();
    form.appendChild(UI.field('色', colorRow));
    // この項目の見出しへ飛ぶ目次（中身は最後に作る）
    const tocSlot = h('div', { class: 'form-toc-slot' });
    form.appendChild(tocSlot);
    if (e.type === 'creature' && NS.Creature) form.appendChild(creatureFigure(e));
    else if (NS.Creature) form.appendChild(entryArt(e));
    // 舞台（惑星）の設定との食い違い（生物はその生物のこと、人物は人が暮らせるか）
    if ((e.type === 'creature' || e.type === 'character') && NS.WorldRules && NS.WorldRules.settingIssues) {
      const list = NS.WorldRules.settingIssues(p, e.type === 'creature' ? { entryId: e.id } : { people: true });
      if (list.length) {
        form.appendChild(h('div', { class: 'stage-warn' },
          h('strong', null, '舞台の設定との食い違い'),
          h('ul', null, list.map((it) => h('li', { class: 'lv-' + it.level }, it.message))),
          btn('舞台の設定を開く', { small: true, ghost: true, icon: 'shield', onClick: () => { NS.App.navigate('lore', { tab: 'rules' }); setTimeout(() => { const el = document.getElementById('rules-stage'); if (el) el.scrollIntoView({ block: 'start' }); }, 300); } })));
      }
    }

    // 項目
    let grid = h('div', { class: 'grid-2' });
    form.appendChild(grid);
    // 短い欄（性別・年齢など）は、狭い画面でも2つずつ横に並べる（となり合う2つが短いときだけ組にする）
    const fieldsList = SCHEMA[e.type] || [];
    const halfKeys = new Set();
    for (let i = 0; i < fieldsList.length - 1; i++) {
      const a = fieldsList[i]; const b = fieldsList[i + 1];
      if (a.half && b.half && !a.section && !b.section) { halfKeys.add(a.key); halfKeys.add(b.key); i++; }
    }
    // 人物の、種族・民族・国籍とギフトの部品（js/views/people.js）
    const pv = e.type === 'character' && NS.PeopleView ? NS.PeopleView.forForm(e, { changed: () => changed(e), undo: undoToast, input: textInput }) : null;
    if (pv) form.addEventListener('input', pv.sync); // 年齢や種族を書きかえたら、平均寿命の下の説明なども合わせる
    fieldsList.forEach((f) => {
      if (f.section) {
        form.appendChild(h('h3', { class: 'form-section' }, f.section, f.hint ? h('span', { class: 'check-note' }, f.hint) : null));
        if (pv && f.view) form.appendChild(pv[f.view]());
        if (e.type === 'creature' && f.section === '生態') form.appendChild(ecologyAI(e));
        grid = h('div', { class: 'grid-2' });
        form.appendChild(grid);
        return;
      }
      let input;
      if (f.type === 'entry') input = entrySelect(p, f.entryType, e.fields[f.key], (v) => { e.fields[f.key] = v; changed(e, f.key === 'parent' || f.key === 'base'); }, e.id);
      else if (f.type === 'select') {
        input = h('select', { class: 'input', 'aria-label': f.label, onchange: (ev) => { if (ev.target.value) e.fields[f.key] = ev.target.value; else delete e.fields[f.key]; changed(e); } },
          (f.options || []).map(([v, l]) => h('option', { value: v, selected: (e.fields[f.key] || '') === v }, l)));
      } else {
        input = textInput(e.fields[f.key], (v) => {
          e.fields[f.key] = v;
          changed(e, f.key === 'role' || f.key === 'kind' || f.key === 'age' || f.key === 'length');
          if (e.type === 'creature' && S.refreshFigure && (f.size || f.key === 'kind' || f.key === 'looks')) S.refreshFigure();
        }, { textarea: f.type === 'textarea', placeholder: f.placeholder });
      }
      const fl = UI.field(f.mean ? [h('span', { class: 'field-word' }, f.label), h('span', { class: 'field-mean' }, f.mean)] : f.label, input, f.hint);
      if (f.check) fl.classList.add('field-checked');
      // 話の途中で変わる欄には、その印を出す（設定の「何話から」）
      const scr = NS.Since ? NS.Since.rows(p, e, f.key) : [];
      const scNote = scr.length ? h('p', { class: 'small since-note' }, '話の途中で変わります：' + scr.map((r) => `第${r.no}話から${String(r.text || '').trim() ? '「' + String(r.text).trim() + '」' : '（書いていない）'}`).join('／')) : null;
      // 欄のすぐ下に、選ぶ札など（ラベルの外に置く。札を押したとき、欄に字を打つ状態にならないように）
      const cell = pv && f.mean ? h('div', { class: 'field-cell', dataset: { field: f.key } }, fl, pv.under(f.key, input), scNote)
        : scNote ? h('div', { class: 'field-cell', dataset: { field: f.key } }, fl, scNote) : fl;
      if (f.type === 'textarea' || f.wide) cell.classList.add('span-2');
      if (halfKeys.has(f.key)) cell.classList.add('f-half');
      grid.appendChild(cell);
    });

    // 人物：関係・呼び方、登場範囲
    if (e.type === 'character') {
      form.appendChild(h('h3', { class: 'form-section' }, '関係・呼び方', h('span', { class: 'check-note' }, '台詞の呼び方と照合')));
      const relBox = h('div', { class: 'table-like' });
      const renderRel = () => {
        clear(relBox);
        relBox.appendChild(h('div', { class: 'tl-head rel-row' }, h('span', null, '相手'), h('span', null, '種類'), h('span', null, '呼び方'), h('span', null, '関係・メモ'), h('span')));
        e.relations.forEach((r, i) => {
          const kindSel = h('select', { class: 'input', onchange: (ev) => { r.kind = ev.target.value; changed(e); } },
            NS.RelMap.KINDS.map((k) => h('option', { value: k.id, selected: (r.kind || NS.RelMap.guessKind(r.note)) === k.id }, k.label)));
          // 狭い画面では見出しの行が隠れるので、欄ごとに小さな見出しを付ける（入れた後も何の欄か分かるように）
          const cell = (label, el) => h('label', { class: 'rel-cell' }, h('span', { class: 'rel-cell-label' }, label), el);
          relBox.appendChild(h('div', { class: 'rel-row' },
            cell('相手', entrySelect(p, 'character', r.targetId, (v) => { r.targetId = v; changed(e); }, e.id)),
            cell('種類', kindSel),
            cell('この人物からの呼び方', textInput(r.calls, (v) => { r.calls = v; changed(e); }, { placeholder: '例：蓮くん（複数は／）' })),
            cell('関係・メモ', textInput(r.note, (v) => { r.note = v; changed(e); }, { placeholder: '幼なじみ、師弟 など' })),
            btn('', { icon: 'trash', ghost: true, small: true, title: 'この関係を削除', onClick: () => {
              const [old] = e.relations.splice(i, 1);
              changed(e); renderRel();
              if (old && (old.targetId || old.calls || old.note)) {
                undoToast('関係を削除しました', () => { e.relations.splice(Math.min(i, e.relations.length), 0, old); changed(e); if (relBox.isConnected) renderRel(); });
              }
            } })));
        });
        relBox.appendChild(h('div', { class: 'row wrap' },
          btn('関係を追加', { icon: 'plus', small: true, ghost: true, onClick: () => { e.relations.push({ targetId: '', kind: 'friend', calls: '', note: '' }); changed(e); renderRel(); } }),
          btn('相関図で見る', { icon: 'network', small: true, ghost: true, onClick: () => { S.tab = 'relmap'; S.selected = null; renderTabs(); renderList(); renderDetail(); } })));
      };
      renderRel();
      form.appendChild(relBox);
      // つながり（ほかの人物からの呼ばれ方など）。こちらから相手への関係がまだないときは、「逆向きも足す」で1回で足せる
      const blOpts = {
        addBack: (x, r) => {
          e.relations.push({ targetId: x.id, kind: r.kind || NS.RelMap.guessKind(r.note) || 'friend', calls: '', note: '' });
          changed(e);
          renderRel();
          const nb = backlinksView(e, blOpts);
          if (blEl && nb) blEl.replaceWith(nb);
          blEl = nb;
          // 足した関係の「呼び方」の欄へ
          const rows = relBox.querySelectorAll('.rel-row:not(.tl-head)');
          const calls = rows.length && rows[rows.length - 1].querySelector('input');
          if (calls) { calls.scrollIntoView({ block: 'center' }); calls.focus(); }
          toast(`「${x.name || '名前なし'}」への関係を足しました。この人物からの呼び方を入れてください`);
        },
      };
      let blEl = backlinksView(e, blOpts);
      if (blEl) form.appendChild(blEl);

      form.appendChild(h('h3', { class: 'form-section' }, '登場範囲', h('span', { class: 'check-note' }, '退場後の発言などを検出')));
      // 退場の理由は、退場・死亡の話を選んだときだけ出す（選ぶ前に「死亡」と出ていると、死んだことになっているように見えるため）
      const reasonField = UI.field('退場の理由', (() => {
        const sel = h('select', { class: 'input', onchange: (ev) => { e.appear.reason = ev.target.value; changed(e); } });
        ['死亡', '退場', '離脱', '封印', '行方不明'].forEach((r) => sel.appendChild(h('option', { value: r, selected: (e.appear.reason || '死亡') === r }, r)));
        return sel;
      })());
      reasonField.hidden = !e.appear.until;
      const fromField = UI.field('初登場', chapterSelect(p, e.appear.from, (v) => { e.appear.from = v; changed(e); }));
      const untilField = UI.field('退場・死亡', chapterSelect(p, e.appear.until, (v) => { e.appear.until = v; changed(e); reasonField.hidden = !v; }));
      fromField.classList.add('f-half');
      untilField.classList.add('f-half');
      form.appendChild(h('div', { class: 'grid-3 appear-grid' }, fromField, untilField, reasonField));
    }

    // 地図との連携（生物：置いた地図・すみかの範囲へ）
    if (e.type === 'creature') {
      const links = [];
      p.maps.forEach((m) => stampsOf(m).forEach((mk) => { if (mk.a === 'creature:' + e.id) links.push({ m, mk }); }));
      const habs = habitatsOf(p, e);
      form.appendChild(h('h3', { class: 'form-section' }, '地図'));
      if (habs.length) {
        form.appendChild(h('p', { class: 'small habitat-note' }, 'すみか（地図に描いた範囲）：' + habs.map((x) => x.text).join('／')));
        form.appendChild(h('div', { class: 'row wrap' }, habs.slice(0, 6).map((x) => btn(`${x.m.name}のすみかを表示`, { icon: 'polygon', small: true, ghost: true, onClick: () => {
          NS.App.pendingMapFocus = { mapId: x.m.id, areaId: x.ar.id };
          NS.App.navigate('map', { id: x.m.id });
        } }))));
      }
      form.appendChild(links.length
        ? h('div', { class: 'row wrap' }, links.slice(0, 6).map(({ m, mk }) => btn(`${m.name}で表示`, { icon: 'map', small: true, onClick: () => {
          NS.App.pendingMapFocus = { mapId: m.id, stampId: mk.id };
          NS.App.navigate('map', { id: m.id });
        } })))
        : h('p', { class: 'muted small' }, '地図画面の「素材」に「生物（設定資料）」が出ます。この姿の図のまま、すみかなどに置けます。'));
      if (!habs.length) {
        // 「すみか」の欄に、地図にある地名が書いてあれば、そのまわりをすみかにできる
        const where = String(e.fields.habitat || '');
        const cands = [];
        if (where.trim()) p.maps.forEach((m) => stampsOf(m).forEach((st) => {
          const nm = st.name || (st.entryId ? entryName(p, st.entryId) : '');
          if (nm && nm.length >= 2 && where.includes(nm) && !cands.some((c) => c.m === m && c.nm === nm)) cands.push({ m, st, nm });
        }));
        if (cands.length) {
          form.appendChild(h('div', { class: 'row wrap' }, cands.slice(0, 3).map((c) => btn(`${c.nm}のまわりをすみかにする`, { icon: 'polygon', small: true, ghost: true, title: `「${c.m.name}」に、${c.nm}を囲む網かけのすみかを描きます`, onClick: () => {
            const cell = c.m.cell || 4;
            const R = cell * 11;
            const pts = [];
            for (let i = 0; i < 10; i++) {
              const a = i / 10 * Math.PI * 2;
              const rr = R * (1 + (i % 3 === 0 ? 0.12 : i % 3 === 1 ? -0.08 : 0.02));
              pts.push([Math.round(c.st.x + Math.cos(a) * rr), Math.round(c.st.y + Math.sin(a) * rr * 0.75)]);
            }
            const ar = { id: UI.uid('ar'), points: pts, color: '#5b4a78', opacity: 0.24, name: '', land: true, creature: e.id };
            c.m.areas = c.m.areas || [];
            c.m.areas.push(ar);
            changed(e);
            renderDetail();
            toast(`「${c.m.name}」に${e.name || '生物'}のすみかを描きました（地図で形を直せます）`, 'success', { label: '取り消す', onClick: () => {
              c.m.areas = (c.m.areas || []).filter((x) => x.id !== ar.id);
              touch();
              renderDetail();
            } });
          } }))));
        } else form.appendChild(h('p', { class: 'muted small' }, '地図で「領域」を描き、「生き物のすみか」でこの生物を選ぶと、すむ範囲を網かけで示せます。'));
      }
    }
    // 地図との連携（場所）
    if (e.type === 'place') {
      const links = [];
      p.maps.forEach((m) => (m.stamps ? stampsOf(m) : m.markers || []).forEach((mk) => { if (mk.entryId === e.id) links.push({ m, mk }); }));
      form.appendChild(h('h3', { class: 'form-section' }, '地図'));
      form.appendChild(links.length
        ? h('div', { class: 'row wrap' }, links.map(({ m, mk }) => btn(`${m.name}で表示`, { icon: 'map', small: true, onClick: () => {
          NS.App.pendingMapFocus = { mapId: m.id, stampId: mk.id };
          NS.App.navigate('map', { id: m.id });
        } })))
        : h('p', { class: 'muted small' }, '地図画面で城や町などの素材を置き、選択して「設定資料とつなぐ」でこの場所を選ぶと、ここから地図を開けます。'));
      // つながり（この中にある場所・拠点にする組織・ここで起きた出来事）
      const bl = backlinksView(e);
      if (bl) form.appendChild(bl);
    }

    // 組織（国）：この国の国籍を持つ人物
    if (e.type === 'org') { const bl = backlinksView(e); if (bl) form.appendChild(bl); }

    // 用語：この魔法の魔法陣（文字・魔法陣の画面で作った陣のうち、この用語と結んだもの）
    if (e.type === 'term' && NS.SigilView) form.appendChild(termCirclesView(e));

    // 自由項目
    form.appendChild(h('h3', { class: 'form-section' }, '自由項目'));
    const customBox = h('div', { class: 'table-like' });
    const renderCustom = () => {
      clear(customBox);
      e.custom.forEach((c, i) => {
        customBox.appendChild(h('div', { class: 'kv-row' },
          textInput(c.k, (v) => { c.k = v; changed(e); }, { placeholder: '項目名' }),
          textInput(c.v, (v) => { c.v = v; changed(e); }, { placeholder: '内容' }),
          btn('', { icon: 'trash', ghost: true, small: true, title: 'この項目を削除', onClick: () => {
            const [old] = e.custom.splice(i, 1);
            changed(e); renderCustom();
            if (old && (old.k || old.v)) undoToast(`「${old.k || old.v}」を削除しました`, () => { e.custom.splice(Math.min(i, e.custom.length), 0, old); changed(e); if (customBox.isConnected) renderCustom(); });
          } })));
      });
      // 足したら、すぐ書けるように入力欄へ（項目名を選んで足したときは「内容」の欄へ）
      const add = (k) => {
        e.custom.push({ k: k || '', v: '' });
        changed(e); renderCustom();
        const rows = customBox.querySelectorAll('.kv-row');
        const inp = rows.length && rows[rows.length - 1].querySelectorAll('input')[k ? 1 : 0];
        if (inp) inp.focus();
      };
      customBox.appendChild(btn('項目を追加', { icon: 'plus', small: true, ghost: true, onClick: () => add('') }));
      // ほかの同じ分類の項目で使っている項目名（多い順）と、よくある項目名。押すとその名前で足す
      const sugg = customSuggestions(p, e);
      if (sugg.length) {
        customBox.appendChild(h('div', { class: 'custom-sugg' }, h('span', { class: 'small muted' }, '項目名の候補：'),
          sugg.map((k) => h('button', { type: 'button', class: 'chip', title: UI.tf('「{name}」の項目を足す', { name: UI.tf(k) }), onclick: () => add(k) }, UI.same('＋' + UI.tf(k))))));
      }
    };
    renderCustom();
    form.appendChild(customBox);

    const memo = UI.field('メモ', textInput(e.notes, (v) => { e.notes = v; changed(e); }, { textarea: true, rows: 5, placeholder: '自由に書き留めておけます' }));
    memo.classList.add('memo-field');
    form.appendChild(memo);

    // 話の途中で変わること（設定の「何話から」）
    form.appendChild(h('h3', { class: 'form-section' }, '話の途中で変わること', h('span', { class: 'check-note' }, 'その話の時点でくらべます')));
    form.appendChild(sinceSection(e));

    // 登場箇所
    form.appendChild(h('h3', { class: 'form-section' }, '登場回数'));
    form.appendChild(mentionsView(e));
    // 人物：台詞集（口調のぶれを読み比べる）
    if (e.type === 'character') {
      form.appendChild(h('h3', { class: 'form-section' }, '台詞集', h('span', { class: 'check-note' }, '話者を推定して集めます')));
      form.appendChild(linesView(e));
    }
    buildToc(form, tocSlot);
    return form;
  }

  /** 見出しの名前（「出自（どこから来たか）」→「出自」のように、かっこの中は省く） */
  function tocLabel(el) {
    if (el.classList.contains('memo-field')) return 'メモ';
    const t = el.firstChild && el.firstChild.nodeType === 3 ? el.firstChild.textContent : el.textContent;
    return String(t || '').replace(/（[^）]*）/g, '').trim();
  }
  /**
   * 長い項目（人物・生物など）の上に、中の見出しへ飛ぶ目次を出し、いちばん下に「いちばん上へ」を付ける。
   * 絵を貼り直すなどで見出しが作り直されても飛べるよう、押したときに名前で探す
   */
  function buildToc(form, slot) {
    const targets = () => Array.from(form.querySelectorAll('h3.form-section, .memo-field'));
    const list = targets().map(tocLabel).filter(Boolean);
    if (list.length < 5) return;
    const reduce = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    // 飛んだ先へ読み上げとキーボードの位置も移す（ページ内の飛び先と同じ。見出しは tabindex=-1 で、押す所には入れない）
    const jump = (el) => {
      if (!el) return;
      el.scrollIntoView({ behavior: reduce() ? 'auto' : 'smooth', block: 'start' });
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
      try { el.focus({ preventScroll: true }); } catch (err) { /* 古いブラウザー */ }
    };
    slot.appendChild(h('nav', { class: 'form-toc', 'aria-label': 'この項目の見出し' },
      h('span', { class: 'small muted form-toc-label' }, '見出しへ'),
      list.map((label) => h('button', { type: 'button', class: 'chip form-toc-chip', onclick: () => jump(targets().find((x) => tocLabel(x) === label)) }, label))));
    form.appendChild(h('div', { class: 'form-top-row' }, btn('この項目のいちばん上へ', { icon: 'up', small: true, ghost: true, onClick: () => {
      // 動いている箱（PC は右の欄、スマホは画面）をいちばん上まで戻す（スマホの「一覧へ」も見えるように）
      let box = form.parentElement;
      while (box && box !== document.body && !(box.scrollHeight > box.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
      if (!box || box === document.body) box = document.scrollingElement;
      box.scrollTo({ top: 0, behavior: reduce() ? 'auto' : 'smooth' });
      const nm = form.querySelector('.entry-name-input');
      // PC はそのまま名前を直せるように。スマホはキーボードが開かないよう、見出しの位置だけ移す
      if (nm && !narrow()) nm.focus({ preventScroll: true });
      else {
        const head = form.querySelector('.entry-head');
        if (head) { if (!head.hasAttribute('tabindex')) head.setAttribute('tabindex', '-1'); try { head.focus({ preventScroll: true }); } catch (err) { /* 古いブラウザー */ } }
      }
    } })));
  }

  // 自由項目の名前の候補（ほかの項目で使っている名前が先。同じものは出さない）
  const CUSTOM_HINTS = {
    character: ['好きなもの', '苦手なもの', '特技', '趣味', '家族', '秘密'],
    place: ['名物・特産', '歴史', '治安', '言い伝え'],
    term: ['由来', '使える人', '手に入れ方'],
    org: ['目的', '規模', '歴史', '紋章・合言葉'],
    creature: ['名前の由来', '素材・使い道'],
  };
  function customSuggestions(p, e) {
    const have = new Set((e.custom || []).map((c) => fold(c.k).trim()).filter(Boolean));
    const counts = new Map();
    p.entries.forEach((x) => {
      if (x === e || x.type !== e.type) return;
      (x.custom || []).forEach((c) => { const k = String((c && c.k) || '').trim(); if (k && k.length <= 20) counts.set(k, (counts.get(k) || 0) + 1); });
    });
    const used = Array.from(counts.keys()).sort((a, b) => counts.get(b) - counts.get(a));
    const out = [];
    used.concat(CUSTOM_HINTS[e.type] || []).forEach((k) => {
      if (out.length < 6 && !have.has(fold(k)) && !out.some((o) => fold(o) === fold(k))) out.push(k);
    });
    return out;
  }

  /** ほかの項目と同じ名前・別名（本文で数えるとき、どちらのことか分からなくなる） */
  function nameClashes(p, e) {
    const out = [];
    const seen = new Set();
    const isDefault = (w) => Object.keys(TYPE_LABEL).some((t) => w === '新しい' + TYPE_LABEL[t]);
    [e.name].concat(e.aliases || []).forEach((w0) => {
      const w = String(w0 || '').trim();
      const fw = fold(w);
      if (!fw || seen.has(fw) || isDefault(w)) return;
      for (const x of p.entries) {
        if (x === e) continue;
        if (fold(String(x.name || '').trim()) === fw) { out.push({ word: w, other: x, otherIsName: true }); seen.add(fw); break; }
        if ((x.aliases || []).some((a) => fold(String(a || '').trim()) === fw)) { out.push({ word: w, other: x, otherIsName: false }); seen.add(fw); break; }
      }
    });
    return out.slice(0, 3);
  }

  /** この項目を文章でコピーする（ほかのメモやAIに貼れる形）。コピーできない環境では、選んでコピーできる窓を出す */
  async function copyEntryText(e) {
    const text = LoreFormat.entryLines(e, P()).join('\n');
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('nosupport');
      await navigator.clipboard.writeText(text);
      toast(`「${e.name || '名前なし'}」を文章でコピーしました`, 'success');
    } catch (err) {
      const ta = h('textarea', { class: 'input copy-text', rows: 10, readOnly: true, value: text, 'aria-label': 'コピーする文' });
      UI.modal({ title: '文章でコピー', body: h('div', { class: 'stack' }, h('p', { class: 'small muted' }, '自動ではコピーできませんでした。下の文を長押し（PC はすべて選んで Ctrl+C）でコピーしてください。'), ta), actions: [{ label: '閉じる', primary: true }] });
      setTimeout(() => { try { ta.focus(); ta.select(); } catch (er) { /* なし */ } }, 60);
    }
  }

  /**
   * つながり：ほかの項目からこの項目へのリンク（逆リンク。Obsidian の「Backlinks」と同じ考え方）。
   * 人物：ほかの人物からの関係と呼ばれ方・代表をつとめる組織・主な構成員に名前がある組織
   * 場所：この中にある場所・ここを拠点にする組織・ここで起きた出来事（年表）。国の場所と組織：この国の国籍を持つ人物
   */
  function backlinksView(e, opts) {
    opts = opts || {};
    const p = P();
    const groups = [];
    const go = (x) => { lastTab = S.tab; openedFromList = false; NS.App.navigate('lore', { id: x.id }); };
    const kindOf = (r) => {
      const RM = NS.RelMap;
      if (!RM) return '';
      const k = RM.KINDS.find((x) => x.id === (r.kind || RM.guessKind(r.note)));
      return k ? k.label : '';
    };
    if (e.type === 'character') {
      const rels = [];
      p.entries.forEach((x) => {
        if (x.type !== 'character' || x.id === e.id) return;
        (x.relations || []).forEach((r) => { if (r && r.targetId === e.id) rels.push({ x, r }); });
      });
      if (rels.length) {
        // こちらから相手への関係がまだないときは「逆向きも足す」を出す
        const has = (id) => (e.relations || []).some((q) => q && q.targetId === id);
        groups.push({ title: 'ほかの人物から（この人物の呼ばれ方）', items: rels.map(({ x, r }) => ({
          x, text: [kindOf(r), r.calls ? `「${r.calls}」と呼ぶ` : '呼び方は未記入', r.note].filter(Boolean).join('・'),
          back: opts.addBack && !has(x.id) ? () => opts.addBack(x, r) : null,
        })) });
      }
      const led = p.entries.filter((x) => x.type === 'org' && x.fields.leader === e.id);
      if (led.length) groups.push({ title: '代表をつとめる組織', items: led.map((x) => ({ x, text: x.fields.kind || '' })) });
      // 「主な構成員」の欄に名前（別名）が書いてある組織（リンクではない言及）
      const names = [e.name].concat(e.aliases || []).filter((n) => n && n.length >= 2);
      const member = p.entries.filter((x) => x.type === 'org' && x.fields.leader !== e.id && names.some((n) => String(x.fields.members || '').includes(n)));
      if (member.length) groups.push({ title: '主な構成員に名前がある組織', items: member.map((x) => ({ x, text: x.fields.kind || '' })) });
    }
    if (e.type === 'place') {
      const inner = p.entries.filter((x) => x.type === 'place' && x.id !== e.id && x.fields.parent === e.id);
      if (inner.length) groups.push({ title: 'この中にある場所', items: inner.map((x) => ({ x, text: x.fields.kind || '' })) });
      const orgs = p.entries.filter((x) => x.type === 'org' && x.fields.base === e.id);
      if (orgs.length) groups.push({ title: 'ここを拠点にする組織', items: orgs.map((x) => ({ x, text: x.fields.kind || '' })) });
      const evs = (p.timeline || []).filter((t) => t && t.place === e.id);
      if (evs.length) groups.push({ title: 'ここで起きた出来事（年表）', events: evs });
    }
    if ((e.type === 'place' || e.type === 'org') && NS.People && String(e.name || '').trim()) {
      const folk = NS.People.peopleOf(p, e.name);
      if (folk.length) groups.push({ title: '国籍がこの国の人物', items: folk.map((x) => ({ x, text: x.fields.role || '' })) });
    }
    if (!groups.length) return null;
    const box = h('section', { class: 'backlinks' },
      h('h3', { class: 'form-section' }, 'つながり', h('span', { class: 'check-note' }, 'ほかの項目から、この項目へ')));
    groups.forEach((g) => {
      box.appendChild(h('h4', { class: 'backlinks-title small' }, g.title));
      const ul = h('ul', { class: 'backlinks-list' });
      (g.items || []).forEach(({ x, text, back }) => ul.appendChild(h('li', { class: back ? 'has-back' : null },
        h('button', { type: 'button', class: 'backlink', title: `「${x.name || '名前なし'}」を開く`, onclick: () => go(x) },
          h('span', { class: 'color-dot', style: { background: x.color || 'var(--line-strong)' } }),
          h('span', { class: 'backlink-name' }, x.name || '名前なし'),
          text ? h('span', { class: 'small muted backlink-note' }, text) : null),
        back ? btn('逆向きも足す', { icon: 'plus', small: true, ghost: true, class: 'backlink-add', title: `この人物から「${x.name || '名前なし'}」への関係（呼び方）も足します`, onClick: back }) : null)));
      (g.events || []).forEach((t) => ul.appendChild(h('li', null,
        h('button', { type: 'button', class: 'backlink', title: '年表を開く', onclick: () => { lastTab = S.tab; openedFromList = false; NS.App.navigate('lore', { tab: 'timeline' }); } },
          icon('clock', 14),
          h('span', { class: 'backlink-name' }, t.title || '（名前のない出来事）'),
          t.when ? h('span', { class: 'small muted backlink-note' }, t.when) : null))));
      box.appendChild(ul);
    });
    return box;
  }

  /** 用語の項目：この魔法の魔法陣（小さな絵・開く・作る） */
  function termCirclesView(e) {
    const box = h('div', { class: 'term-circles' });
    const open = (id) => NS.App.navigate('lore', { tab: 'sigil', circle: id });
    const list = NS.SigilView.termCircles(e);
    box.append(h('h3', { class: 'form-section' }, '魔法陣', h('span', { class: 'check-note' }, '属性と理論から組み立てます')),
      list.length ? h('div', { class: 'term-circle-list' }, list.map((c) => h('button', { type: 'button', class: 'term-circle', title: '魔法陣を開く', onclick: () => open(c.id) },
        NS.SigilView.circleThumb(c, 72), h('span', null, c.name || '名前なし')))) : h('p', { class: 'muted small' }, 'この魔法（用語）を表す魔法陣を作れます。'),
      btn(list.length ? 'もう1つ作る' : '魔法陣を作る', { icon: 'compass', small: true, ghost: !!list.length, onClick: () => NS.SigilView.newCircleDialog({ name: e.name, term: e.id, onCreated: (c) => open(c.id) }) }));
    return box;
  }

  /** 台詞集：この人物の台詞を話ごとに。押すとその台詞へ */
  function linesView(e) {
    const p = P();
    if (!S.linesCache) S.linesCache = NS.Consistency.dialoguesByEntry(p.chapters.map((c) => c.body), p.entries);
    const list = S.linesCache[e.id] || [];
    if (!list.length) return h('p', { class: 'muted small' }, '台詞が見つかりません（「〜」とリオは言った／リオは「〜」／リオ「〜」のような形の台詞を、この人物の台詞として集めます）。');
    const wrap = h('div', { class: 'lines-box' });
    // 一人称と語尾のくせ（よく使う順）。前の行から推した、確かさの低い台詞は、出すと決めたときだけ数える
    // （ほかの人の台詞を取り違えて「設定にない一人称」と出すのを防ぐ）
    const fp = (e.fields.firstPerson || '').split(/[／\/、,]/).map((x) => x.trim()).filter(Boolean);
    const PRON = ['俺', '僕', '私', 'わたし', 'あたし', '儂', 'わし', 'オレ', 'ボク', 'わたくし', '我', '吾輩', 'うち', '拙者', '自分'];
    const weak = list.filter((l) => l.method === 'context').length;
    let showWeak = false;
    const summary = h('div', { class: 'lines-summary small' });
    const renderSummary = () => {
      const used = {};
      const ends = {};
      list.filter((l) => showWeak || l.method !== 'context').forEach((l) => {
        PRON.forEach((w) => { if (l.text.includes(w)) used[w] = (used[w] || 0) + 1; });
        const m = l.text.replace(/[。！？!?…―─」』\s]+$/, '').match(/(.{1,3})$/);
        if (m && l.text.length > 3) ends[m[1]] = (ends[m[1]] || 0) + 1;
      });
      const top = (o, n) => Object.keys(o).sort((a, b) => o[b] - o[a]).slice(0, n).filter((k) => o[k] >= 2);
      const pr = Object.keys(used).sort((a, b) => used[b] - used[a]);
      const odd = fp.length ? pr.filter((w) => !fp.includes(w)) : [];
      clear(summary);
      summary.append(...[
        h('span', null, `全${list.length}台詞${weak ? (showWeak ? `（うち推定の弱いもの${weak}）` : `（推定の弱い${weak}台詞は、一人称・語尾に数えていません）`) : ''}`),
        pr.length ? h('span', null, '一人称：' + pr.map((w) => `${w}（${used[w]}）`).join('、')) : null,
        top(ends, 4).length ? h('span', null, 'よく使う語尾：' + top(ends, 4).map((w) => `〜${w}`).join('、')) : null,
        odd.length ? h('span', { class: 'lines-odd' }, `設定にない一人称：${odd.join('、')}`) : null,
      ].filter(Boolean)); // DOM の append は null を「null」という文字にしてしまうので除く
    };
    renderSummary();
    wrap.appendChild(summary);
    const details = h('details', { class: 'lines-details' }, h('summary', null, '台詞を読む'));
    const body = h('div');
    const renderLines = () => {
      clear(body);
      const byCh = new Map();
      list.filter((l) => showWeak || l.method !== 'context').forEach((l) => { if (!byCh.has(l.ch)) byCh.set(l.ch, []); byCh.get(l.ch).push(l); });
      Array.from(byCh.keys()).sort((a, b) => a - b).forEach((ch) => {
      const c = p.chapters[ch];
      body.appendChild(h('div', { class: 'lines-ch muted small' }, `第${ch + 1}話　${(c.title || '').replace(/^第[〇一二三四五六七八九十百千0-9０-９]+話[\s　]*/, '')}`));
      byCh.get(ch).forEach((l) => body.appendChild(h('button', {
        type: 'button', class: 'lines-row' + (l.method === 'context' ? ' weak' : ''), title: l.method === 'context' ? '前の行の主語から推定（確かさは低め）' : 'この台詞を開く',
        onclick: () => { NS.App.navigate('write', { id: c.id }); setTimeout(() => NS.Views.write.focusRange && NS.Views.write.focusRange(l.start, l.end), 60); },
      }, `「${l.text}」`)));
      });
    };
    renderLines();
    details.appendChild(body);
    if (weak) {
      details.appendChild(h('label', { class: 'check small' }, h('input', { type: 'checkbox', onchange: (ev) => { showWeak = ev.target.checked; renderLines(); renderSummary(); } }),
        `前の行の主語から推した台詞も出して数える（${weak}・確かさは低め）`));
    }
    wrap.appendChild(details);
    return wrap;
  }

  function mentionsView(e) {
    const p = P();
    if (!S.mentionCache) S.mentionCache = NS.Consistency.countMentionsByEntry(p.chapters.map((c) => c.body), p.entries);
    const rows = [];
    let total = 0;
    S.mentionCache.forEach((counts, i) => {
      const n = counts[e.id] || 0;
      total += n;
      if (n) rows.push({ i, n });
    });
    if (!total) return h('p', { class: 'muted small' }, '本文にはまだ登場していません（名前・別名で数えています）。');
    const max = Math.max(...rows.map((r) => r.n));
    return h('div', { class: 'mention-bars' },
      h('p', { class: 'small muted' }, UI.tf('全{n}回', { n: total })),
      rows.map((r) => h('button', {
        type: 'button', class: 'mention-row', title: '本文を開く',
        onclick: () => NS.App.navigate('write', { id: p.chapters[r.i].id }),
      }, h('span', { class: 'mention-label' }, `第${r.i + 1}話`),
      h('span', { class: 'mention-bar' }, h('span', { style: { width: (r.n / max) * 100 + '%' } })),
      h('span', { class: 'mention-n' }, r.n))));
  }

  function searchInChapters(e) {
    const p = P();
    const forms = [e.name.replace(/[\s　]/g, '')].concat(e.aliases);
    const hits = [];
    p.chapters.forEach((c, i) => {
      forms.forEach((f) => {
        if (!f) return;
        let k = c.body.indexOf(f);
        while (k >= 0 && hits.length < 200) {
          hits.push({ c, i, k, f });
          k = c.body.indexOf(f, k + f.length);
        }
      });
    });
    hits.sort((a, b) => a.i - b.i || a.k - b.k);
    const list = h('div', { class: 'hit-list' }, hits.length ? hits.map((x) => h('button', {
      type: 'button', class: 'hit-row',
      onclick: () => { closeFn(); NS.App.navigate('write', { id: x.c.id }); setTimeout(() => NS.Views.write.focusRange && NS.Views.write.focusRange(x.k, x.k + x.f.length), 60); },
    }, h('span', { class: 'muted small' }, `第${x.i + 1}話`), h('span', null, x.c.body.slice(Math.max(0, x.k - 12), x.k), h('mark', null, x.f), x.c.body.slice(x.k + x.f.length, x.k + x.f.length + 16)))) : h('p', { class: 'muted' }, '見つかりませんでした'));
    const closeFn = UI.modal({ title: `「${e.name}」の登場箇所`, body: list, wide: true });
  }

  // ───── 世界観ルール ─────
  // 世界の設定メモ（AI の設定チェックでも参照する）
  const BIBLE = [
    ['magic', '魔法・特別な力', '例：誰が使えるか／使うと何を失うか（代償）／できないこと（限界）／呪文や道具は要るか'],
    ['religion', '宗教・信仰', '例：信じられている神や教え／祈りや祭りの習わし／信仰と政治の関係'],
    ['politics', '政治・身分', '例：国の治め方（王政・議会など）／身分の上下とその呼び方／税や兵役'],
    ['races', '種族・民族', '例：人間以外の種族／寿命や体の特徴／種族どうしの仲'],
    ['language', '言葉・文字', '例：話されている言葉の数／読み書きできる人の割合／方言や古い言葉'],
    ['geography', '地理・気候', '例：季節の巡り／暑い所・寒い所／旅の手段と日数（地図の「距離」で測れます）'],
    ['life', '暮らし・食べ物', '例：主食／一日の食事の回数／住まい・服装／娯楽'],
    ['law', '法律・禁忌', '例：重い罪と罰／してはいけないこと（タブー）／誰が裁くか'],
    ['manners', '呼び方・礼儀', '例：目上への呼びかけ（陛下・閣下・殿）／挨拶の仕方／名前の付け方'],
  ];
  const CURRENCY_TEMPLATES = [
    ['金貨・銀貨・銅貨（1：100：10000）', [['金貨', 10000], ['銀貨', 100], ['銅貨', 1]], 100],
    ['金貨・銀貨・銅貨（1：10：100）', [['金貨', 100], ['銀貨', 10], ['銅貨', 1]], 1000],
    ['和風（両・分・朱・文）', [['両', 4000], ['分', 1000], ['朱', 250], ['文', 1]], 25],
  ];
  const UNIT_TEMPLATES = [
    ['ファンタジー風（歩・里・斤・杯）', [['length', '歩', 0.75], ['length', '里', 4000], ['weight', '斤', 600], ['volume', '杯', 0.25]]],
    ['和風（尺・間・町・里・貫・升）', [['length', '尺', 0.303], ['length', '間', 1.818], ['length', '町', 109.1], ['length', '里', 3927], ['weight', '斤', 600], ['weight', '貫', 3750], ['volume', '合', 0.18], ['volume', '升', 1.8]]],
  ];
  const UNIT_SCALES = { length: [['m', 1], ['km', 1000], ['cm', 0.01]], weight: [['g', 1], ['kg', 1000]], volume: [['L', 1], ['mL', 0.001]] };
  const PRICE_ITEMS = ['パン1個', '酒1杯', '宿1泊（食事つき）', '剣1振り', '馬1頭', '職人の日当', '兵士のひと月の給金', '本1冊'];
  const roundShow = (v) => (v >= 100 ? UI.fmtNum(Math.round(v)) : String(Math.round(v * 100) / 100));

  /** 世界観ルール：舞台。惑星の性質と、その設定どうしの矛盾の確かめ */
  function secStage(sec) {
    const p = P();
    const W = NS.WorldRules;
    if (!p.rules.setting) p.rules.setting = W.normSetting({});
    const st = p.rules.setting;
    const body = h('div', { class: 'stack stage-body' });
    const issuesBox = h('div', { class: 'stage-issues' });
    const sel = (list, value, onChange, label) => h('select', { class: 'input', 'aria-label': label, onchange: (e) => onChange(e.target.value) }, list.map(([v, l]) => h('option', { value: v, selected: v === value }, l)));
    const num = (key, opts) => h('input', Object.assign({ class: 'input input-num', type: 'number', step: 'any', value: st[key], oninput: (e) => { if (e.target.value === '') return; st[key] = +e.target.value; touch(); later(); } }, opts || {}));
    const txt = (key, ph) => textInput(st[key], (v) => { st[key] = v; touch(); later(); }, { placeholder: ph });
    let timer = 0;
    const later = () => { clearTimeout(timer); timer = setTimeout(() => { renderIssues(); renderSummary(); }, 300); };
    const askBtn = (label, id) => btn(label, { icon: 'ask', small: true, title: `「質問する」で、${label}の説明を開く`, onClick: () => NS.AskView.open({ id: id() }) });
    const helpRow = h('div', { class: 'stage-help' }, askBtn('数字のめやす', () => (st.kind === 'space' ? 'stage-air' : 'stage-gravity')), askBtn('計算のもと', () => 'stage-calc'));
    const summary = h('div', { class: 'rule-summary stage-summary' });
    const renderSummary = () => {
      clear(summary);
      helpRow.hidden = !W.isOtherWorld(st);
      if (helpRow.hidden) return;
      const s = W.normSetting(st);
      const yr = s.yearDays * s.dayHours / (365.25 * 24);
      const pl = W.planetFacts(s);
      const globe = s.kind !== 'space'; // 宇宙船・宇宙基地には、星の大きさや地平線はない
      UI.append(summary, [
        globe ? h('div', null, `大きさ：直径 約${UI.fmtNum(pl.diameter)}km・一周 約${UI.fmtNum(pl.circumference)}km・表面積 約${pl.areaText}（地球の${pl.areaRatio}倍）`) : null,
        globe ? h('div', null, `地平線まで：約${pl.horizon}km（地球は約4.5km）・星の重さの密度：地球の${pl.densityRatio}倍（約${pl.density}g/cm³）`) : null,
        h('div', null, `空気：${W.airText(s)}`),
        h('div', null, `一年＝${UI.fmtNum(Math.round(s.yearDays * 10) / 10)}日 × ${Math.round(s.dayHours * 10) / 10}時間（地球の約${Math.round(yr * 100) / 100}年）・重力は${s.gravity === 1 ? '地球と同じ' : `地球の${s.gravity}倍（体重60kgの人が${Math.round(60 * s.gravity)}kgぶんの重さに感じる）`}`)]);
    };
    // 主人公（どこから来たか）。人物の「出自」の欄と同じもの
    const heroBox = () => {
      const people = p.entries.filter((e) => e.type === 'character');
      const box = h('div', { class: 'stage-hero' });
      if (!people.length) { box.appendChild(h('p', { class: 'small muted' }, '設定資料に人物を登録すると、主人公がその世界の生まれか、転生・転移してきたかを決められます。')); return box; }
      const hero = W.heroOf(p);
      const heroSel = sel([['', '（選ぶ）']].concat(people.map((e) => [e.id, e.name || '（名前なし）'])), hero ? hero.id : '', (v) => { if (v) st.heroId = v; else delete st.heroId; touch(); render(); }, '主人公');
      const originField = (SCHEMA.character.find((f) => f.key === 'origin') || {});
      box.appendChild(h('div', { class: 'grid-2' }, UI.field('主人公', heroSel, hero && !st.heroId ? '役割が「主人公」の人物です' : null),
        hero ? UI.field('主人公の出自', sel(originField.options, hero.fields.origin || '', (v) => { if (v) hero.fields.origin = v; else delete hero.fields.origin; touch(); render(); }, '主人公の出自'), '人物の「出自」の欄と同じです') : h('span')));
      if (hero && ['reborn', 'transfer', 'time', 'reverse'].includes(hero.fields.origin)) {
        box.appendChild(h('div', { class: 'grid-2' },
          UI.field(hero.fields.origin === 'reborn' ? '前世（元の世界）' : '元の世界・時代', textInput(hero.fields.originWorld, (v) => { hero.fields.originWorld = v; touch(); later(); }, { placeholder: '例：現代の日本（前世は会社員）' })),
          UI.field('転生・転移した時期', textInput(hero.fields.arrival, (v) => { hero.fields.arrival = v; touch(); }, { placeholder: '例：王国暦327年 春' }))));
      }
      const others = people.filter((e) => e !== hero && ['reborn', 'transfer', 'time', 'reverse'].includes(e.fields.origin));
      if (others.length) box.appendChild(h('p', { class: 'small muted' }, `ほかに転生・転移などの人物：${others.map((e) => `${e.name}（${((SCHEMA.character.find((f) => f.key === 'origin') || {}).options || []).find(([k]) => k === e.fields.origin)[1].replace(/（.*/, '')}）`).join('、')}`));
      return box;
    };
    const renderIssues = () => {
      clear(issuesBox);
      const all = W.settingIssues(p, { all: true });
      const list = all.filter((it) => !it.fine);
      const done = all.length - list.length; // 「これでよい」にした知らせ
      if (!W.isOtherWorld(st) && !all.length) return;
      issuesBox.appendChild(h('h4', { class: 'stage-issues-h' }, list.length ? UI.tf('設定の確かめ：{n}件', { n: list.length }) : done ? '設定の確かめ：ほかに、食い違いは見つかりません' : '設定の確かめ：食い違いは見つかりません'));
      if (!all.length) { issuesBox.appendChild(h('p', { class: 'small muted' }, '大気・水・重力・気温と、人物や生物の設定が合っています（本文の「月が二つ」「一日は二十四時間」なども、執筆画面の「設定チェック」で照らし合わせます）。')); return; }
      const setFine = (keys) => { if (keys.length) st.fine = keys.slice(-200); else delete st.fine; touch(); renderIssues(); };
      const focusOn = (i) => { const l = issuesBox.querySelectorAll('.stage-ok'); const b = l[Math.min(i, l.length - 1)] || issuesBox.querySelector('.stage-fine .btn'); if (b) b.focus({ preventScroll: true }); };
      issuesBox.appendChild(h('ul', { class: 'stage-issue-list' }, list.map((it, i) => {
        const e = it.entryId ? p.entries.find((x) => x.id === it.entryId) : null;
        const mp = it.mapId ? (p.maps || []).find((x) => x.id === it.mapId) : null;
        return h('li', { class: 'stage-issue lv-' + it.level },
          h('span', { class: 'stage-lv' }, { error: '矛盾', warning: '注意', info: '参考' }[it.level]),
          h('span', null, it.message),
          e ? h('button', { type: 'button', class: 'linkish', onclick: () => NS.App.navigate('lore', { id: e.id }) }, `${e.name}を開く`) : null,
          mp ? h('button', { type: 'button', class: 'linkish', onclick: () => NS.App.navigate('map', { id: mp.id }) }, `地図「${mp.name}」を開く`) : null,
          btn('これでよい', { small: true, ghost: true, icon: 'check', class: 'stage-ok', title: 'この知らせを消す（あとで、もう一度出せます）', onClick: () => { const was = st.fine || []; setFine(was.concat(it.key)); focusOn(i); undoToast('知らせを消しました', () => { setFine(was); if (issuesBox.isConnected) focusOn(i); }); } }));
      })));
      if (done) {
        issuesBox.appendChild(h('div', { class: 'stage-fine' }, h('span', null, UI.tf('「これでよい」にした知らせ：{n}件', { n: done })),
          btn('もう一度出す', { small: true, ghost: true, icon: 'undo', onClick: () => { setFine([]); focusOn(0); } })));
      }
    };
    const render = () => {
      clear(body);
      body.appendChild(UI.field('舞台', sel(W.SETTING_KINDS, st.kind, (v) => { st.kind = v; touch(); render(); }, '舞台'),
        st.kind === 'japan' || st.kind === 'japan-past' || st.kind === 'earth' ? '地球が舞台なので、重力・大気・月日などは地球と同じです' : '異世界・別の惑星・宇宙を選ぶと、重力・大気・月日などを決められます'));
      body.appendChild(heroBox());
      if (!W.isOtherWorld(st)) { renderIssues(); renderSummary(); return; }
      body.append(
        h('div', { class: 'grid-3' },
          UI.field('世界・惑星の名前', txt('name', '例：アルテア')),
          UI.field('大きさ（直径が地球の何倍）', num('size', { min: 0.01, step: 0.1 }), '月は0.27倍、火星は0.53倍'),
          UI.field('重力（地球の何倍）', num('gravity', { min: 0.01, step: 0.1 }), '月は0.17倍、火星は0.38倍')),
        h('div', { class: 'grid-3' },
          UI.field('一日の長さ（時間）', num('dayHours', { min: 0.1, step: 1 })),
          UI.field('一年の長さ（日）', num('yearDays', { min: 1, step: 1 })),
          UI.field('季節', sel([['', '決めていない'], ['yes', 'ある'], ['no', 'ない']], st.seasons, (v) => { st.seasons = v; touch(); later(); }, '季節'))),
        h('div', { class: 'grid-3' },
          UI.field('月（衛星）の数', num('moons', { min: 0, step: 1 })),
          UI.field('月の名前', txt('moonNames', '、で区切る')),
          UI.field('太陽（恒星）の数', num('suns', { min: 0, step: 1 }))),
        h('div', { class: 'grid-3' },
          UI.field('太陽の光の色', sel(W.SUN_COLORS.map((c) => [c, c || '決めていない']), st.sunColor, (v) => { st.sunColor = v; touch(); }, '太陽の光の色')),
          UI.field('平均気温（℃）', num('tempC', { step: 1 }), '星全体の平均。地球は約15℃'),
          UI.field('気圧（地球の何倍）', num('pressure', { min: 0, step: 0.1 }), '富士山の頂上は約0.63倍、火星は約0.006倍')),
        h('div', { class: 'grid-2' },
          UI.field('大気', sel(W.ATMOS, st.atmosphere, (v) => { st.atmosphere = v; touch(); later(); }, '大気'), '「酸素が薄い」は、標高約4,000mの山の上くらいとして計算します'),
          UI.field('呼吸に使う気体', txt('breath', '空欄なら酸素。例：硫化霧'), 'その星の生き物が吸うもの')),
        h('div', { class: 'grid-2' },
          UI.field('水', sel(W.WATERS, st.water, (v) => { st.water = v; touch(); render(); }, '水')),
          st.water === 'other' ? UI.field('海の液体', txt('liquid', '例：メタン、溶けた銀')) : h('span')),
        h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: st.noEarth, onchange: (e) => { st.noEarth = e.target.checked; touch(); } }), '地球・日本の地名が出てこない世界（本文の「地球」「日本」「東京」などを知らせます）'));
      // 地球にない元素・物質
      const elBox = h('div', { class: 'rule-rows' });
      const renderEl = (focusLast) => {
        clear(elBox);
        st.elements.forEach((x, i) => {
          const nameIn = textInput(x.name, (v) => { x.name = v.trim(); touch(); }, { placeholder: '例：星晶石、エーテル' });
          const registered = x.name && p.entries.some((e) => e.name === x.name);
          elBox.appendChild(h('div', { class: 'el-row' },
            h('label', { class: 'mini-field' }, h('span', { class: 'mini-label' }, '名前'), nameIn),
            h('label', { class: 'mini-field el-desc' }, h('span', { class: 'mini-label' }, '性質'), textInput(x.desc, (v) => { x.desc = v; touch(); }, { placeholder: '例：光を吸うと浮く、魔力をためる' })),
            h('div', { class: 'row-del' },
              x.name && !registered ? btn('用語に登録', { small: true, ghost: true, title: '設定資料の「用語」にも登録して、本文の表記ゆれなども確かめます', onClick: () => {
                const e = NS.Lore.newEntry('term', x.name);
                e.fields.kind = '元素・物質';
                if (x.desc) e.fields.desc = x.desc;
                p.entries.push(e); touch(); renderEl(); toast(`「${x.name}」を用語に登録しました`);
              } }) : null,
              btn('', { icon: 'trash', ghost: true, small: true, title: 'この元素・物質を削除', onClick: () => {
                const [old] = st.elements.splice(i, 1);
                touch(); renderEl();
                if (old && (old.name || old.desc)) undoToast(`「${old.name || '名前なし'}」を削除しました`, () => { st.elements.splice(Math.min(i, st.elements.length), 0, old); touch(); if (elBox.isConnected) renderEl(); });
              } }))));
          if (focusLast && i === st.elements.length - 1) nameIn.focus();
        });
        elBox.appendChild(btn('元素・物質を追加', { icon: 'plus', small: true, ghost: true, onClick: () => { st.elements.push({ name: '', desc: '' }); touch(); renderEl(true); } }));
      };
      renderEl();
      body.append(UI.field('地球にない元素・物質', elBox),
        UI.field('舞台のメモ（理由づけ）', textInput(st.note, (v) => { st.note = v; touch(); later(); }, { textarea: true, rows: 3, placeholder: '例：人はドームの街に住み、外では呼吸器を使う。海は地熱で凍らない。' }), '呼吸のしかたや、凍らない理由などを書くと、下の確かめに反映されます'));
      renderIssues();
      renderSummary();
    };
    sec.append(h('p', { class: 'muted small' }, '物語の舞台が日本か・地球か・別の惑星かを決めます。別の惑星なら、重力・一日や一年の長さ・月や太陽の数・大気・水などを決め、人物や生物の設定と食い違っていないか（大気がないのに息をする生き物がいる、など）を確かめます。'), body, summary, helpRow, issuesBox);
    render();
  }

  /**
   * 話ごとの「視点人物」の一覧。だれの視点で書いた話が何話あるかが、ひと目で分かる。
   * 三人称（一元・多元）のときだけ出す。
   */
  function povBox(p) {
    const C = NS.Consistency;
    const wrap = h('div', { class: 'stack-sm pov-box' });
    const out = h('div');
    const show = () => {
      clear(out);
      const v = p.rules.narrator || 'auto';
      if (!C.POV_KINDS[v]) { out.appendChild(h('p', { class: 'small muted' }, '語り手を「三人称・一元視点」か「三人称・多元視点」にすると、話ごとの視点人物を一覧にできます。')); return; }
      const people = p.entries.filter((e) => e.type === 'character' && e.name);
      if (!people.length) { out.appendChild(h('p', { class: 'small muted' }, '設定資料に人物を登録すると、話ごとの視点人物を調べられます。')); return; }
      if (!p.chapters.some((c) => (c.body || '').trim())) { out.appendChild(h('p', { class: 'small muted' }, '本文がまだありません。')); return; }
      const index = C.buildNameIndex(p.entries);
      const rows = NS.Pov.survey(p.chapters, { index });
      const nameOf = (id) => { const e = p.entries.find((x) => x.id === id); return e ? e.name : '？'; };
      const tally = {};
      rows.forEach((r) => { if (r.povId) tally[r.povId] = (tally[r.povId] || 0) + 1; });
      const order = Object.keys(tally).sort((x, y) => tally[y] - tally[x]);
      out.appendChild(h('p', { class: 'small' }, UI.same(order.length
        ? order.map((id) => `${nameOf(id)} ${tally[id]}話`).join('・')
        : '視点人物を読み取れませんでした')));
      out.appendChild(h('div', { class: 'hit-list' }, rows.map((r) => h('button', {
        type: 'button', class: 'hit-row',
        onclick: () => NS.App.navigate('write', { id: r.id }),
      },
      h('span', { class: 'muted small' }, UI.tf('第{n}話', { n: r.no })),
      h('span', null, UI.same((r.title || '無題') + '　')),
      h('span', { class: 'small' }, UI.same(r.povId ? nameOf(r.povId) + 'の視点' : '視点人物が読み取れません')),
      r.set ? h('span', { class: 'small muted' }, UI.same('　指定：' + nameOf(r.set))) : null,
      r.others ? h('span', { class: 'small pov-warn' }, UI.tf('　ほかの人の心の中 {n}か所', { n: r.others })) : null,
      r.scenes > 1 ? h('span', { class: 'small muted' }, UI.tf('　{n}場面', { n: r.scenes })) : null))));
      out.appendChild(h('p', { class: 'small muted' }, '「指定」は、執筆画面の「設定チェック」タブで選んだ視点人物です。指定がない話は、本文から見当をつけています。'));
    };
    wrap.append(h('div', { class: 'row' }, btn('話ごとの視点人物を調べる', { small: true, ghost: true, icon: 'eye', onClick: show })), out);
    return wrap;
  }

  function rulesPane() {
    const p = P();
    const W = NS.WorldRules;
    const box = h('div', { class: 'entry-form rules-pane' });
    box.appendChild(h('h2', { class: 'pane-title' }, '世界観ルール'));
    const nav = h('nav', { class: 'rules-nav', 'aria-label': '世界観ルールの項目' });
    box.appendChild(nav);
    box.appendChild(h('p', { class: 'muted small' }, '決めた所だけで構いません。「本文チェック」の印がある項目は、執筆画面の「設定チェック」で本文と照らし合わせ、この世界の言い方に直す案を出します。'));
    const mini = (label, input) => h('label', { class: 'mini-field' }, h('span', { class: 'mini-label' }, label), input);
    const numInput = (value, onInput, opts) => h('input', Object.assign({ class: 'input input-num', type: 'number', min: 0, step: 'any', value: value || '', oninput: (e) => onInput(+e.target.value || 0) }, opts || {}));
    const confirmRemove = async (filled, what) => !filled || UI.confirm(`この${what}を削除します。`, { danger: true, okLabel: '削除' });
    const section = (id, short, title, checked, note) => {
      const sec = h('section', { class: 'rules-sec', id: 'rules-' + id },
        h('h3', { class: 'form-section' }, title, checked ? h('span', { class: 'check-note' }, '本文チェック') : note ? h('span', { class: 'check-note' }, note) : null));
      nav.appendChild(h('button', { type: 'button', class: 'chip', onclick: () => sec.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, short));
      box.appendChild(sec);
      return sec;
    };

    // 概要と語り手
    const secBase = section('base', '概要', '世界観の説明・語り手', false);
    secBase.appendChild(UI.field('世界観の説明', textInput(p.rules.world, (v) => { p.rules.world = v; touch(); }, {
      textarea: true, rows: 5, placeholder: '例：剣と魔法の世界。火薬や電気は存在しない。魔法は詠唱が必要で、使うと体力を消耗する。…',
    }), 'AIの設定矛盾チェックで参照します'));
    const C = NS.Consistency;
    const narrHelp = h('p', { class: 'muted small' });
    const updateNarrHelp = () => {
      const v = p.rules.narrator || 'auto';
      narrHelp.textContent = UI.tf({ // textContent は UI.h を通らないので、ここで画面の言葉に直す
        auto: '話ごとに本文から判定します。地の文に「僕は」「私の」などがよく出てくれば一人称、そうでなければ三人称とみなします。',
        first: '主人公など作中の人物が語るので、地の文に出てくるNGワードや現実の単位も指摘します。',
        third: '作中の人物に寄り添った三人称なので、地の文のNGワードや現実の単位は「参考」として控えめに指摘します。作品を通してひとりの人物に寄り添うので、話の中で視点人物が変わると知らせます。',
        multi: '話や場面ごとに、寄り添う人物が変わる書き方です。場面の区切りで切り替えるのが決まりなので、同じ場面の中でほかの人の心の中が書かれていると知らせます。話ごとの視点人物は、執筆画面の「設定チェック」タブで選べます。',
        omniscient: '作品の外にいる語り手なので、地の文のNGワードや現実の単位（読者向けの「メートル」など）は指摘しません。台詞と、この世界にない物（電話など）だけチェックします。',
      }[v]);
    };
    const narrSel = h('select', {
      class: 'input', onchange: (e) => { p.rules.narrator = e.target.value; touch(); updateNarrHelp(); },
    }, Object.keys(C.NARRATORS).map((k) => h('option', { value: k, selected: (p.rules.narrator || 'auto') === k }, C.NARRATORS[k])));
    updateNarrHelp();
    secBase.appendChild(UI.field('この作品の語り手（地の文の視点）', narrSel));
    secBase.appendChild(narrHelp);
    secBase.appendChild(h('p', { class: 'muted small' }, '話ごとに語り手が違う場合は、執筆画面の「設定チェック」タブで、その話だけ変えられます。'));
    secBase.appendChild(povBox(p));
    const synIn = textInput(p.synopsis, (v) => { p.synopsis = v; touch(); synCount(); }, { textarea: true, rows: 4, placeholder: 'AIチェックの参考になります。新人賞の応募書類のあらすじにも' });
    const synLen = h('span', { class: 'small muted' });
    const synCount = () => { synLen.textContent = UI.tf('{n}字', { n: (p.synopsis || '').replace(/\s/g, '').length }); };
    synCount();
    const synChars = h('select', { class: 'input syn-chars', 'aria-label': 'あらすじの字数' }, [400, 800, 1200, 2000].map((n) => h('option', { value: n, selected: n === 800 }, `${n}字`)));
    const synBtn = btn('本文からあらすじを作る（AI）', { small: true, ghost: true, icon: 'sparkles', title: '全話の本文を読んで、結末まで書いた応募用のあらすじを作ります', onClick: async () => {
      if (!NS.AI || !NS.AI.hasKey()) { toast('AIを使うには、設定でAPIキーを入れてください', 'error'); return; }
      if (!p.chapters.some((c) => (c.body || '').trim())) { toast('本文がまだありません', 'error'); return; }
      if ((p.synopsis || '').trim() && !(await UI.confirm('今のあらすじを、AIが作ったあらすじで置き換えます（今の文章は下に残します）。', { okLabel: '作る' }))) return;
      const before = p.synopsis || '';
      synBtn.disabled = true;
      const label = synBtn.textContent;
      synBtn.textContent = NS.UI.tf('AIが読んでいます…');
      try {
        const text = await NS.AI.synopsis(p, +synChars.value, null, (snap) => { synIn.value = snap; });
        p.synopsis = text + (before.trim() ? `\n\n――（前のあらすじ）――\n${before}` : '');
        synIn.value = p.synopsis;
        touch();
        synCount();
        toast('あらすじを作りました。本文と食い違いがないか確かめてください');
      } catch (err) {
        synIn.value = before;
        toast(err.message || String(err), 'error');
      } finally {
        synBtn.disabled = false;
        synBtn.textContent = label;
      }
    } });
    secBase.appendChild(UI.field('作品のあらすじ', h('div', { class: 'stack-sm' }, synIn, h('div', { class: 'row wrap syn-row' }, synLen, synChars, synBtn))));
    if (NS.AI) secBase.appendChild(NS.AI.costLine('全話の本文と設定資料', 'synopsis'));

    // 舞台（どこの世界か・惑星の性質）と、設定どうしの食い違い
    secStage(section('stage', '舞台', '舞台（どこの世界か・惑星）', false, '設定の矛盾チェック'));

    // 通貨
    const cur = p.rules.currency;
    const secCur = section('currency', '通貨', '通貨・物価', true);
    secCur.appendChild(h('p', { class: 'muted small' }, '硬貨や紙幣の名前と、いちばん小さいお金で何枚分かを決めます。本文の「〇円」「ドル」や、決めていない硬貨（「白金貨」など）を指摘します。'));
    const curList = h('div', { class: 'rule-rows' });
    const curSummary = h('p', { class: 'rule-summary' });
    const curConv = h('div', { class: 'converter' });
    const coinList = () => cur.units.filter((u) => u.name && u.value > 0).sort((a, b) => b.value - a.value);
    const updCur = () => {
      const list = coinList();
      curSummary.textContent = list.length >= 2 ? list.map((u, i) => (i === 0 ? `${u.name}1枚` : `${u.name}${roundShow(list[0].value / u.value)}枚`)).join(' ＝ ') : '';
      renderCurConv();
    };
    const renderCur = (focusLast) => {
      clear(curList);
      cur.units.forEach((u, i) => {
        const name = textInput(u.name, (v) => { u.name = v.trim(); touch(); updCur(); }, { placeholder: '例：金貨、黒聖貨' });
        curList.appendChild(h('div', { class: 'cur-row' },
          mini('お金の名前', name),
          mini('読み（造語なら）', textInput(u.reading, (v) => { u.reading = v.trim(); touch(); }, { placeholder: '例：こくせいか' })),
          mini('最小のお金で何枚分', numInput(u.value, (v) => { u.value = v; touch(); updCur(); }, { min: 1, 'aria-label': 'いちばん小さいお金で何枚分' })),
          h('div', { class: 'row-del' }, btn('', { icon: 'trash', ghost: true, small: true, title: '削除', onClick: async () => {
            if (!(await confirmRemove(u.name, 'お金'))) return;
            cur.units.splice(i, 1); touch(); renderCur();
          } })),
          h('div', { class: 'cur-note' }, mini('メモ（素材・見た目・発行元など。なくても可）', textInput(u.note, (v) => { u.note = v; touch(); }, { placeholder: '例：黒い聖銀で作られ、王家の紋章が刻まれた最高額の硬貨' })))));
        if (focusLast && i === cur.units.length - 1) name.focus();
      });
      curList.appendChild(h('div', { class: 'row wrap' },
        btn('お金を追加', { icon: 'plus', small: true, ghost: true, onClick: () => { cur.units.push({ name: '', value: 1, reading: '', note: '' }); touch(); renderCur(true); } }),
        btn('造語のお金を考える', { icon: 'dice', small: true, ghost: true, title: '「黒聖貨」のような、この世界だけのお金の名前と換算をまとめて考えます', onClick: () => coinDialog() }),
        ...CURRENCY_TEMPLATES.map(([label, list, yen]) => btn(UI.tf('ひな形：{name}', { name: UI.tf(label) }), { small: true, ghost: true, onClick: async () => {
          if (cur.units.some((u) => u.name) && !(await UI.confirm('今のお金の設定を、ひな形で置き換えます。'))) return;
          cur.units = list.map(([name, value]) => ({ name, value, reading: '', note: '' }));
          if (!cur.yen) cur.yen = yen;
          touch(); renderCur(); renderYen();
        } }))));
      updCur();
    };
    // 造語のお金を考える（高い順に3段、読みと換算つき）
    const coinDialog = () => {
      let style = 'kanji';
      let seed = Math.floor(Math.random() * 1e6);
      const chips = h('div', { class: 'chips' });
      const listEl = h('div', { class: 'coin-sets' });
      let closeFn = null;
      const roll = () => {
        clear(chips);
        [['kanji', '漢字の造語（〜貨・読みつき）'], ['kana', 'カタカナの造語']].forEach(([k, l]) => chips.appendChild(h('button', {
          type: 'button', class: 'chip' + (style === k ? ' active' : ''), onclick: () => { style = k; roll(); } }, l)));
        clear(listEl);
        W.coinSets(style, seed, 6).forEach((set) => {
          const label = set.coins.map((c, i) => (i === 0 ? `${c.name}1枚` : `${c.name}${UI.fmtNum(set.coins[0].value / c.value)}枚`)).join(' ＝ ');
          listEl.appendChild(h('div', { class: 'coin-set' },
            h('div', { class: 'coin-set-main' },
              h('div', { class: 'coin-names' }, set.coins.map((c) => h('span', { class: 'coin-name' }, h('strong', null, c.name), c.reading ? h('span', { class: 'small muted' }, c.reading) : null))),
              h('div', { class: 'small muted' }, label)),
            btn('これにする', { small: true, primary: true, onClick: async () => {
              if (cur.units.some((u) => u.name) && !(await UI.confirm('今のお金の設定を、この組み合わせで置き換えます。'))) return;
              cur.units = set.coins.map((c) => ({ name: c.name, value: c.value, reading: c.reading, note: '' }));
              if (!cur.yen) cur.yen = set.yen;
              touch(); renderCur(); renderYen();
              if (closeFn) closeFn();
              UI.toast('お金を決めました。名前・読み・換算はあとから自由に変えられます');
            } })));
        });
      };
      roll();
      closeFn = UI.modal({
        title: '造語のお金を考える', wide: true,
        body: h('div', { class: 'stack' },
          h('p', { class: 'small muted' }, 'この世界だけのお金の名前を、高い順に3段の組み合わせで考えます。気に入ったものを選ぶと、読みと換算ごと入ります（あとで1つずつ変えられます）。'),
          chips, listEl, NS.NameHint ? NS.NameHint.details('money', {}) : null),
        actions: [{ label: 'ほかの案', onClick: () => { seed = Math.floor(Math.random() * 1e6); roll(); return false; } }, { label: '閉じる', primary: true }],
      });
    };
    const yenBox = h('div');
    const renderYen = () => {
      clear(yenBox);
      const small = coinList().slice(-1)[0];
      yenBox.appendChild(UI.field(UI.tf('{name}1枚は、およそ何円？（なくても可）', { name: small ? small.name : UI.tf('いちばん小さいお金') }),
        h('div', { class: 'row' }, numInput(cur.yen, (v) => { cur.yen = v; touch(); renderCurConv(); }, { 'aria-label': '円での目安' }), h('span', { class: 'small muted' }, '円')),
        '入れると、本文の「千円」などを、この世界のお金に換算した言い換えにします'));
    };
    // 換算の道具（入力欄は作り直さず、結果だけを書き換える。打っている途中で入力欄が消えないように）
    let convAmount = 1;
    let convCoin = '';
    const curConvSel = h('select', { class: 'input', 'aria-label': 'お金の種類', onchange: (e) => { convCoin = e.target.value; renderCurConv(); } });
    const curConvOut = h('div', { class: 'conv-out small' });
    curConv.append(h('div', { class: 'conv-in' }, h('span', { class: 'small muted' }, '換算'),
      numInput(convAmount, (v) => { convAmount = v; renderCurConv(); }, { 'aria-label': '枚数' }), curConvSel, h('span', { class: 'small muted' }, '枚は')), curConvOut);
    function renderCurConv() {
      const list = coinList();
      curConv.hidden = !list.length;
      if (!list.length) return;
      if (!list.some((u) => u.name === convCoin)) convCoin = list[0].name;
      const names = list.map((u) => u.name).join('\u0000');
      if (curConvSel.dataset.names !== names) {
        clear(curConvSel);
        list.forEach((u) => curConvSel.appendChild(h('option', { value: u.name, selected: u.name === convCoin }, u.name)));
        curConvSel.dataset.names = names;
      }
      const from = list.find((u) => u.name === convCoin);
      const base = convAmount * from.value;
      clear(curConvOut);
      list.filter((u) => u !== from).forEach((u) => curConvOut.appendChild(h('span', null, `${u.name} ${roundShow(base / u.value)}枚`)));
      if (cur.yen > 0) curConvOut.appendChild(h('span', { class: 'muted' }, `およそ ${UI.fmtNum(Math.round(base * cur.yen))}円`));
    }
    renderYen();
    renderCur();
    secCur.append(curList, curSummary, yenBox, curConv);
    // 物価の目安
    const priceBox = h('div', { class: 'rule-rows' });
    const renderPrices = () => {
      clear(priceBox);
      cur.prices.forEach((x, i) => priceBox.appendChild(h('div', { class: 'st-row' },
        textInput(x.item, (v) => { x.item = v; touch(); }, { placeholder: '品物' }),
        h('span', { class: 'st-arrow', 'aria-hidden': 'true' }, '…'),
        textInput(x.price, (v) => { x.price = v; touch(); }, { placeholder: '例：銅貨5枚' }),
        btn('', { icon: 'trash', ghost: true, small: true, title: '削除', onClick: async () => {
          if (!(await confirmRemove(x.item || x.price, '品物'))) return;
          cur.prices.splice(i, 1); touch(); renderPrices();
        } }))));
      priceBox.appendChild(h('div', { class: 'row wrap' },
        btn('品物を追加', { icon: 'plus', small: true, ghost: true, onClick: () => { cur.prices.push({ item: '', price: '' }); touch(); renderPrices(); } }),
        cur.prices.length ? null : btn('よくある品物を並べる', { small: true, ghost: true, onClick: () => { cur.prices = PRICE_ITEMS.map((item) => ({ item, price: '' })); touch(); renderPrices(); } })));
    };
    renderPrices();
    secCur.append(h('div', { class: 'mini-label' }, '物価の目安（値段がぶれないように。AIのチェックでも参照します）'), priceBox);

    // 単位
    const un = p.rules.units;
    const secUnit = section('units', '単位', '長さ・重さ・量の単位', true);
    secUnit.appendChild(h('p', { class: 'muted small' }, 'この世界の単位と、現実でいうとどれくらいかを決めます。本文の「百メートル」は「約百三十歩」、「三千メートル」は「一里足らず」のように換算した言い換えを出します（決めた種類だけをチェックします）。'));
    const unitList = h('div', { class: 'rule-rows' });
    const unitConv = h('div', { class: 'converter' });
    const renderUnits = (focusLast) => {
      clear(unitList);
      un.list.forEach((u, i) => {
        const scales = UNIT_SCALES[u.kind];
        let scale = scales.find(([, f]) => u.amount && u.amount / f >= 1 && u.amount / f < 1000) || scales[0];
        if (u.kind === 'length' && u.amount && u.amount < 1) scale = scales[2];
        const amt = numInput(u.amount ? Math.round(u.amount / scale[1] * 1000) / 1000 : '', (v) => { u.amount = v * scale[1]; touch(); renderUnitConv(); }, { 'aria-label': '現実の量' });
        const name = textInput(u.name, (v) => { u.name = v.trim(); touch(); renderUnitConv(); }, { placeholder: '例：歩' });
        unitList.appendChild(h('div', { class: 'unit-row' },
          mini('種類', h('select', { class: 'input', onchange: (e) => { u.kind = e.target.value; u.amount = 0; touch(); renderUnits(); } },
            Object.keys(W.KIND_LABEL).map((k) => h('option', { value: k, selected: u.kind === k }, W.KIND_LABEL[k])))),
          mini('単位の名前', name),
          mini('現実でいうと', h('div', { class: 'row nowrap' }, amt, h('select', { class: 'input input-unit', 'aria-label': '現実の単位', onchange: (e) => {
            const f = scales.find(([k]) => k === e.target.value);
            const shown = +amt.value || 0;
            scale = f;
            u.amount = shown * f[1];
            touch(); renderUnitConv();
          } }, scales.map(([k]) => h('option', { value: k, selected: k === scale[0] }, k))))),
          h('div', { class: 'row-del' }, btn('', { icon: 'trash', ghost: true, small: true, title: '削除', onClick: async () => {
            if (!(await confirmRemove(u.name, '単位'))) return;
            un.list.splice(i, 1); touch(); renderUnits();
          } }))));
        if (focusLast && i === un.list.length - 1) name.focus();
      });
      unitList.appendChild(h('div', { class: 'row wrap' },
        btn('単位を追加', { icon: 'plus', small: true, ghost: true, onClick: () => { un.list.push({ kind: 'length', name: '', amount: 0 }); touch(); renderUnits(true); } }),
        ...UNIT_TEMPLATES.map(([label, list]) => btn(UI.tf('ひな形：{name}', { name: UI.tf(label) }), { small: true, ghost: true, onClick: async () => {
          if (un.list.some((u) => u.name) && !(await UI.confirm('今の単位の設定を、ひな形で置き換えます。'))) return;
          un.list = list.map(([kind, name, amount]) => ({ kind, name, amount }));
          touch(); renderUnits();
        } }))));
      renderUnitConv();
    };
    let ucVal = 100;
    let ucUnit = 'm';
    const REAL_PICK = [['m', 'length', 1], ['km', 'length', 1000], ['cm', 'length', 0.01], ['g', 'weight', 1], ['kg', 'weight', 1000], ['L', 'volume', 1]];
    const unitConvSel = h('select', { class: 'input', 'aria-label': '現実の単位', onchange: (e) => { ucUnit = e.target.value; renderUnitConv(); } });
    const unitConvOut = h('div', { class: 'conv-out small' });
    unitConv.append(h('div', { class: 'conv-in' }, h('span', { class: 'small muted' }, '換算'),
      numInput(ucVal, (v) => { ucVal = v; renderUnitConv(); }, { 'aria-label': '現実の量' }), unitConvSel, h('span', { class: 'small muted' }, 'は')), unitConvOut);
    function renderUnitConv() {
      const good = un.list.filter((u) => u.name && u.amount > 0);
      unitConv.hidden = !good.length;
      if (!good.length) return;
      const kinds = new Set(good.map((u) => u.kind));
      const picks = REAL_PICK.filter(([, k]) => kinds.has(k));
      if (!picks.some(([k]) => k === ucUnit)) ucUnit = picks[0][0];
      const keys = picks.map(([k]) => k).join(',');
      if (unitConvSel.dataset.keys !== keys) {
        clear(unitConvSel);
        picks.forEach(([k]) => unitConvSel.appendChild(h('option', { value: k, selected: k === ucUnit }, k)));
        unitConvSel.dataset.keys = keys;
      }
      const [, kind, f] = picks.find(([k]) => k === ucUnit);
      clear(unitConvOut);
      W.unitTable(ucVal * f, kind, good).forEach((r) => unitConvOut.appendChild(h('span', null, `${roundShow(r.value)} ${r.name}`)));
      const said = ucVal > 0 ? W.convertUnit(ucVal * f, kind, good, true, '') : '';
      if (said) unitConvOut.appendChild(h('span', { class: 'muted' }, '本文では：' + said));
    }
    renderUnits();
    secUnit.append(unitList, unitConv);

    // 暦と時刻
    const cal = p.rules.calendar;
    const secCal = section('calendar', '暦・時刻', '暦と時刻', true);
    secCal.appendChild(h('p', { class: 'muted small' }, '年の数え方・月や曜日の名前・時計のあるなしを決めます。本文の「西暦」「月曜日」「三月」、時計のない世界の「三時」「十分後」を指摘します。'));
    const listCount = h('span', { class: 'small muted' });
    const wdCount = h('span', { class: 'small muted' });
    const splitList = (v) => String(v || '').split(/[、,，\s]+/).map((x) => x.trim()).filter(Boolean);
    const showCount = () => {
      listCount.textContent = cal.months.length ? `${cal.months.length}個${cal.months.length === 12 ? '（「一月〜十二月」をこの名前に言い換えます）' : '（12個にすると、本文の「〇月」を言い換えます）'}` : '';
      wdCount.textContent = cal.weekdays.length ? `${cal.weekdays.length}個${cal.weekdays.length === 7 ? '（月曜→1つめ…日曜→7つめに言い換えます）' : ''}` : '';
    };
    secCal.append(
      UI.field('年の数え方', textInput(cal.era, (v) => { cal.era = v.trim(); touch(); }, { placeholder: '例：王国暦' }), '入れると、本文の「西暦」「令和」などを指摘します'),
      UI.field('月の名前（「、」で区切る）', textInput(cal.months.join('、'), (v) => { cal.months = splitList(v); touch(); showCount(); }, { placeholder: '例：霜の月、雪解けの月、芽吹きの月、…（12個）' }), listCount),
      UI.field('曜日の名前（「、」で区切る）', textInput(cal.weekdays.join('、'), (v) => { cal.weekdays = splitList(v); touch(); showCount(); }, { placeholder: '例：光の日、風の日、火の日、水の日、木の日、金の日、土の日' }), wdCount),
      h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: cal.noWeek, onchange: (e) => { cal.noWeek = e.target.checked; touch(); } }), 'この世界には曜日がない'),
      h('label', { class: 'check small' }, h('input', { type: 'checkbox', checked: cal.noClock, onchange: (e) => { cal.noClock = e.target.checked; touch(); } }), 'この世界には時計がない（「三時」「十分後」「五秒」を指摘）'),
      UI.field('時刻の言い方（なくても可）', textInput(cal.timeNote, (v) => { cal.timeNote = v; touch(); }, { placeholder: '例：一日を十二の鐘で数える（一の鐘＝日の出）' })),
      UI.field('季節・一年のメモ（なくても可）', textInput(cal.yearNote, (v) => { cal.yearNote = v; touch(); }, { textarea: true, rows: 2, placeholder: '例：一年は360日。春分の日が新年。夏至に収穫祭' })),
      h('div', { class: 'row wrap' }, btn('年表の月日を決める', { icon: 'calendar', small: true, onClick: () => { NS.App.navigate('lore', { tab: 'timeline' }); const pane = document.querySelector('.tl-pane'); if (pane) pane.openMonths(); } }),
        h('span', { class: 'small muted' }, '月の名前は年表でも使います。1年の月の数・1か月の日数や、月日のない世界にするかどうかは、年表のほうで決めます。')));
    showCount();

    // 文明の水準
    const tc = p.rules.tech;
    const secTech = section('tech', '文明', '文明の水準（この世界にないもの）', true);
    secTech.appendChild(h('p', { class: 'muted small' }, 'この世界にないもの（電気・自動車・銃など）を選ぶと、本文に出てきたときに指摘します。物そのものがないので、地の文でも指摘します。'));
    const catBox = h('div', { class: 'tech-grid' });
    const renderCats = () => {
      clear(catBox);
      W.TECH.forEach((c) => catBox.appendChild(h('label', { class: 'tech-item' },
        h('input', { type: 'checkbox', checked: tc.cats.includes(c.id), onchange: (e) => {
          tc.cats = e.target.checked ? tc.cats.concat([c.id]) : tc.cats.filter((x) => x !== c.id);
          tc.preset = 'custom'; presetSel.value = 'custom'; touch();
        } }),
        h('span', null, h('strong', null, c.label + 'がない'), h('span', { class: 'small muted' }, c.words.slice(0, 6).map((w) => w[0]).join('・') + (c.words.length > 6 ? '…' : ''))))));
    };
    const presetSel = h('select', { class: 'input', 'aria-label': '文明の水準', onchange: (e) => {
      const pr = W.TECH_PRESETS[e.target.value];
      tc.preset = e.target.value;
      if (pr) { tc.cats = pr.cats.slice(); tc.loanwords = pr.loan; loanChk.checked = pr.loan; }
      touch(); renderCats();
    } }, Object.keys(W.TECH_PRESETS).map((k) => h('option', { value: k, selected: tc.preset === k }, W.TECH_PRESETS[k].label)), h('option', { value: 'custom', selected: !W.TECH_PRESETS[tc.preset] }, '自分で選ぶ'));
    const loanChk = h('input', { type: 'checkbox', checked: tc.loanwords, onchange: (e) => { tc.loanwords = e.target.checked; touch(); } });
    renderCats();
    secTech.append(
      UI.field('時代の目安', presetSel, '選ぶと、下の「ないもの」がまとめて選ばれます。あとから1つずつ変えられます'),
      catBox,
      h('label', { class: 'check small' }, loanChk, 'カタカナの外来語を控える（和風・時代もの向け。「ドア→戸・扉」「チャンス→好機」など約120語）'),
      UI.field('この世界にはある言葉（指摘しない）', textInput(tc.allow, (v) => { tc.allow = v; touch(); }, { placeholder: '例：時計、ガラス、ランプ（「、」で区切る）' })),
      UI.field('ほかにこの世界にないもの', textInput(tc.extra, (v) => { tc.extra = v; touch(); }, { placeholder: '例：紅茶、煙草、じゃがいも（「、」で区切る）' }), '食べ物や動物など、この世界にないものも足せます'));

    // NGワード・表記統一
    const secNg = section('ng', 'NGワード', '作中で使わない言葉（NGワード）', true);
    secNg.appendChild(h('p', { class: 'muted small' }, '例：中世風の世界なのに「メートル」「スマホ」、和風の世界なのに「ドア」など。言い換えを入れると一発で修正できます。台詞の中は常にチェックし、地の文は「対象」と語り手の設定に従います。'));
    const ngBox = h('div', { class: 'ng-list' });
    const SCOPES = [['auto', '台詞＋語り手しだい'], ['all', '台詞も地の文も'], ['dialogue', '台詞だけ']];
    const renderNg = (focusLast) => {
      clear(ngBox);
      if (!p.rules.ng.length) ngBox.appendChild(h('p', { class: 'muted small' }, 'まだ登録がありません。'));
      p.rules.ng.forEach((r, i) => {
        const word = textInput(r.word, (v) => { r.word = v; touch(); }, { placeholder: '言葉', class: 'ng-word' });
        ngBox.appendChild(h('div', { class: 'ng-card' },
          mini('作中で使わない言葉', word),
          mini('言い換え（なくても可）', textInput(r.suggestion, (v) => { r.suggestion = v; touch(); }, { placeholder: '言い換え' })),
          mini('チェックする範囲', h('select', { class: 'input', onchange: (e) => { r.scope = e.target.value; touch(); } },
            SCOPES.map(([v, l]) => h('option', { value: v, selected: (r.scope || 'auto') === v }, l)))),
          h('div', { class: 'ng-del' }, btn('', { icon: 'trash', ghost: true, small: true, title: '削除', onClick: async () => {
            if (!(await confirmRemove(r.word || r.reason || r.suggestion, 'NGワード'))) return;
            p.rules.ng.splice(i, 1); touch(); renderNg(); renderTabs();
          } })),
          h('div', { class: 'ng-reason' }, mini('理由・メモ（なくても可）', textInput(r.reason, (v) => { r.reason = v; touch(); }, { placeholder: '例：この世界の長さの単位は「歩」' })))));
        if (focusLast && i === p.rules.ng.length - 1) word.focus();
      });
      ngBox.appendChild(btn('NGワードを追加', { icon: 'plus', small: true, ghost: true, onClick: () => { p.rules.ng.push({ word: '', reason: '', suggestion: '', scope: 'auto' }); touch(); renderNg(true); renderTabs(); } }));
    };
    renderNg();
    secNg.appendChild(ngBox);

    const secSt = section('style', '表記統一', '表記統一ルール', false, '添削で検出');
    secSt.appendChild(h('p', { class: 'muted small' }, '作品内で表記を揃えたい語を登録します。例：「出来る→できる」「魔方陣→魔法陣」。'));
    const stBox = h('div', { class: 'table-like' });
    const renderSt = (focusLast) => {
      clear(stBox);
      if (!p.rules.style.length) stBox.appendChild(h('p', { class: 'muted small' }, 'まだ登録がありません。'));
      else stBox.appendChild(h('div', { class: 'tl-head st-row' }, h('span', null, '置き換え前'), h('span'), h('span', null, '置き換え後'), h('span')));
      p.rules.style.forEach((r, i) => {
        const from = textInput(r.from, (v) => { r.from = v; touch(); }, { placeholder: '置き換え前' });
        stBox.appendChild(h('div', { class: 'st-row' },
          from,
          h('span', { class: 'st-arrow', 'aria-hidden': 'true' }, '→'),
          textInput(r.to, (v) => { r.to = v; touch(); }, { placeholder: '置き換え後' }),
          btn('', { icon: 'trash', ghost: true, small: true, title: '削除', onClick: async () => {
            if (!(await confirmRemove(r.from || r.to, '表記統一ルール'))) return;
            p.rules.style.splice(i, 1); touch(); renderSt(); renderTabs();
          } })));
        if (focusLast && i === p.rules.style.length - 1) from.focus();
      });
      stBox.appendChild(btn('ルールを追加', { icon: 'plus', small: true, ghost: true, onClick: () => { p.rules.style.push({ from: '', to: '' }); touch(); renderSt(true); renderTabs(); } }));
    };
    renderSt();
    secSt.appendChild(stBox);


    // 世界の設定メモ
    const bible = p.rules.bible;
    const secBible = section('bible', '設定メモ', '世界の設定メモ', false, 'AIチェックで参照');
    secBible.appendChild(h('p', { class: 'muted small' }, '書きながら迷わないように、世界の決まりをまとめておく場所です。書いた項目は、AIの設定チェックで本文と照らし合わせます。空欄の項目は使いません。'));
    BIBLE.forEach(([key, label, hint]) => {
      const ta = textInput(bible[key], (v) => { bible[key] = v; touch(); }, { textarea: true, rows: 2, placeholder: hint });
      secBible.appendChild(h('details', { class: 'bible-item', open: !!(bible[key] && bible[key].trim()) },
        h('summary', null, label, bible[key] && bible[key].trim() ? h('span', { class: 'small muted' }, '（記入あり）') : null), ta));
    });

    // 全話を調べる
    const secScan = section('scan', '全話を調べる', '全話を調べる', false);
    const scanOut = h('div', { class: 'scan-out' });
    const KIND_NAME = { unit: '単位', money: 'お金', coin: '硬貨', calendar: '暦', clock: '時刻', tech: '文明', loan: '外来語', ng: 'NGワード' };
    const runScan = () => {
      clear(scanOut);
      const hits = [];
      const only = { 'ng-word': true, world: true, 'name-variant': false, 'first-person': false, calls: false, appearance: false, age: false, timeline: false };
      p.chapters.forEach((c, ci) => {
        const res = NS.Consistency.check(c.body, { entries: p.entries, rules: p.rules, chapterNo: ci + 1, narrator: c.narrator || p.rules.narrator || 'auto', enabled: only });
        res.issues.forEach((it) => hits.push({ c, ci, it, kind: it.ruleId === 'ng-word' ? 'ng' : it.worldKind }));
      });
      if (!hits.length) { scanOut.appendChild(h('p', { class: 'small' }, '世界観ルールに合わない所は見つかりませんでした。')); return; }
      const counts = {};
      hits.forEach((x) => { counts[x.kind] = (counts[x.kind] || 0) + 1; });
      scanOut.appendChild(h('p', { class: 'small' }, h('strong', null, `${hits.length}か所`), '　' + Object.keys(counts).map((k) => `${KIND_NAME[k] || k} ${counts[k]}`).join('・')));
      scanOut.appendChild(h('div', { class: 'hit-list' }, hits.slice(0, 150).map((x) => h('button', {
        type: 'button', class: 'hit-row scan-row',
        onclick: () => { NS.App.navigate('write', { id: x.c.id }); setTimeout(() => NS.Views.write.focusRange && NS.Views.write.focusRange(x.it.start, x.it.end), 80); },
      },
      h('span', { class: 'muted small' }, `第${x.ci + 1}話`),
      h('span', null, x.c.body.slice(Math.max(0, x.it.start - 10), x.it.start), h('mark', null, x.it.text), x.c.body.slice(x.it.end, x.it.end + 12),
        x.it.suggestion ? h('span', { class: 'scan-sug' }, ' → ' + x.it.suggestion) : null,
        h('span', { class: 'small muted scan-msg' }, x.it.message))))));
      if (hits.length > 150) scanOut.appendChild(h('p', { class: 'small muted' }, `ほか ${hits.length - 150}か所`));
    };
    secScan.append(h('p', { class: 'muted small' }, 'いまの世界観ルールで全話を調べ、合わない所を一覧にします。設定を変えたら、もう一度押して確かめられます。クリックすると、その場所へ移動します。'),
      btn('全話を調べる', { icon: 'search', small: true, onClick: runScan }), scanOut,
      h('p', { class: 'muted small' }, '人物・場所・年表なども合わせて調べるときは、', h('button', { type: 'button', class: 'link-btn', onclick: () => NS.App.navigate('lore', { tab: 'check' }) }, '「食い違い」のタブ'), 'へ。'));
    return box;
  }

  // ───── 年表 ─────
  // 段に分けていない作品は、縦の一覧。段（世界・時代ごと）に分けた作品は、左から右へ時間が進む「段の表」。
  // 並べ方は js/timeline.js が決める。参考にした考え方：
  // ・並んだ世界は、1つずつの段（レーン）にし、名前を段の頭に書く（vis-timeline の groups）
  // ・縦と横の両方で読む表は、表だけを横に動かせるようにし、まわりの文は画面の幅に収める（WCAG 2.2「1.4.10 リフロー」の解説）
  const TL_VIEW = 'tsuzuri.timelineView'; // 段に分けた年表の見方（この端末だけの好み）：'rows' … 段で見る、'list' … 一覧で書く
  // 段の名前の例（はじめて分けるとき）。home … いまある出来事を入れる段（書いていなければ、年の書き方から見当づける）
  const ROW_EXAMPLES = [{ names: ['現代', '異世界'] }, { names: ['過去', '現在'], home: 1 }, { names: ['人間界', '魔界'], home: 0 }, { names: ['主人公', '敵'], home: 0 }];
  const eventName = (t) => String(t.title || t.when || '').trim() || '名前なし';
  /** 段の時間の進み方を、言葉に：「「現代」の1日 ＝ この段の1年」。決めていない段は '' */
  const paceText = (rows, k) => {
    const TL = NS.Timeline; const q = TL.paceOf(rows[k]); const b = TL.baseRow(rows);
    return q ? `${b < 0 ? 'ふつうの時間' : `「${TL.rowName(rows, b)}」`}の${TL.amount(q.base, q.baseUnit)} ＝ この段の${TL.amount(q.own, q.ownUnit)}` : '';
  };
  /** 本人が決めた月日（js/timeline.js の calOf）を、言葉に：「1年＝10か月・300日（霜の月・雨の月…）」。決めていなければ '' */
  const calText = (cal) => {
    const TL = NS.Timeline; const q = TL.calOf({ cal }); if (!q) return ''; if (q.kind === 'none') return 'ない'; if (q.kind === 'earth') return '1月〜12月';
    const each = Array.isArray(q.days); const month = (m) => (q.names || [])[m] || `${m + 1}月`;
    return `1年＝${q.n}か月・${TL.yearOf(q).len}日${q.names || each ? `（${Array.from({ length: q.n }, (_, m) => month(m) + (each ? `${q.days[m]}日` : '')).join('・')}）` : ''}`;
  };
  /** その段での時期（arrange の here）を、それだけで分かる言葉に：「王国暦296年ごろ」「「生まれ変わる」の約15日後」 */
  const thenOn = (o) => (!o ? '' : !o.from ? o.text : `「${eventName(o.from)}」${/^約/.test(o.text) ? 'の' : 'と'}${o.text}`);
  /** 時期の字を、年・月・日の切れ目だけで折り返せるように分ける（「2026年4月」→ 2026年／4月、「王国暦312年 春」→ 王国暦／312年／春） */
  const whenLines = (s) => String(s || '').replace(/([0-9０-９][年月日])(?=.)/g, '$1\n').replace(/([^0-9０-９\n])(?=[0-9０-９])/g, '$1\n').split('\n');
  const whenText = (s) => [].concat(...whenLines(s).map((x, i) => (i ? [h('wbr'), x] : [x])));
  const svgEl = (tag, set) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.entries(set || {}).forEach(([k, v]) => e.setAttribute(k, v)); return e; };
  /** 出来事の種類の印（丸の色と形。js/timeline.js の KIND_SHAPES）。kind が無ければ「ふつう」＝段の色の輪。大きさは、css の --ball */
  function kindMark(kind) {
    const k = kind || { color: '', shape: 'round', line: true }; const shape = NS.Timeline.KIND_SHAPES.find((x) => x[0] === k.shape) || NS.Timeline.KIND_SHAPES[0];
    const svg = svgEl('svg', { class: 'tl-kind' + (k.color ? ' kind-' + k.color : '') + (k.line ? ' is-line' : ''), viewBox: '-14 -14 28 28', 'aria-hidden': 'true' });
    svg.append(...['on', 'halo', 'mark'].map((c) => svgEl('path', { class: c, d: shape[2] }))); return svg; // on … 内容を出しているときの、ふち
  }
  const calendarMonths = (p) => ((p.rules.calendar || {}).months || []).filter(Boolean);
  /** 年表の、段ごとの月日（js/timeline.js の bookOf）。出来事や段を書き換えたら、作り直す。段に分けていない年表は、1つの段とみなす */
  const calendarBook = (p, rows) => NS.Timeline.bookOf(p.timeline, rows.length ? rows : [{ id: '', name: '', cal: p.timelineCal }], calendarMonths(p));
  /** 段に分けた年表の並び（書き出し・印刷・画面で同じものを使う） */
  const timelineLayout = (p) => { const rows = NS.Timeline.rowsOf(p); return NS.Timeline.arrange(p.timeline, rows, calendarBook(p, rows)); };
  let tlLeave = null; // 年表を離れるときにすること（画面の向きを元に戻し、向きの見張りをやめる）
  let tlSeen = { id: '', left: 0 }; // 段の表で、横のどこを（left）、どの大きさで（size）見ていたか・どの出来事の内容を出していたか（open … id の並び）。ほかの画面から戻っても、元に戻しても、同じ所から見られるように。アプリを開き直したら、忘れる（いつも、標準の大きさで始める）

  function timelinePane() {
    const p = P();
    const W = NS.WorldRules;
    const TL = NS.Timeline;
    const rows = TL.rowsOf(p);
    const inRows = rows.length > 0;
    const tones = TL.tones(rows); // 段の色
    const asList = !inRows || UI.lsGet(TL_VIEW, 'rows') === 'list';
    const book = () => calendarBook(p, rows); // 段ごとの月日。くり返しの中では、先に1つ作っておいて使う
    const places = p.entries.filter((e) => e.type === 'place');
    const alive = () => !!S && S.tab === 'timeline' && P() === p;
    const box = h('div', { class: 'entry-form tl-pane' + (asList ? '' : ' tl-wide') + (inRows ? ' in-rows' : '') });
    box.closeDialog = () => { if (closeDialog) closeDialog(); };
    /** 段に分けた年表は、見えている順（左から右）を、そのまま年表の順にする（地図の番号や書き出しの順と合わせる） */
    const setOrder = (list) => { if (list.length === p.timeline.length && list.every((t) => p.timeline.includes(t))) p.timeline = list; };
    const tidy = () => { if (inRows) setOrder(TL.arrange(p.timeline, rows, book()).order); };
    let show = () => {}; // いまの見方（一覧か段の表）を描き直す
    let lastRow = null; // 続けて足すときの段（最後に書いた段）
    let closeDialog = null; // 開いている、書く画面・段を決める画面を閉じる
    /** 時期や段を書き直した出来事を、年の順の所や、同じ時期の出来事とそろう所へ動かす。動かしたら true */
    const settle = (t, fresh) => { const list = inRows && TL.settle(p.timeline, t, rows, book(), fresh); if (list) setOrder(list); return !!list; };

    // ── 人物の年齢：「物語の今」の年齢から、その出来事のときの年齢を出す（出来事に名前が出てくる人物を先に） ──
    const C = NS.Consistency;
    const people = () => p.entries.filter((e) => e.type === 'character').map((e) => ({ e, age: C && C.parseAgeSetting ? C.parseAgeSetting(e.fields.age) : null })).filter((x) => x.age);
    const fmtAge = (a) => (a.min === a.max ? `${a.min}歳` : `${a.min}〜${a.max}歳`);
    /** a … 段に分けているときの、並べた結果（TL.arrange）。B … 段ごとの月日（続けて何度も書くとき） */
    const fillAges = (el, t, a, B) => {
      clear(el);
      const now = p.timeline.find((x) => x.now);
      if (!W || !t || !now || now === t) return;
      const cal = a ? a.book : B || book(); const [at, nowAt] = [t, now].map((x) => cal.read(TL.rowIndex(rows, x), x.when).w);
      if (!at || !nowAt || at.era !== nowAt.era || (a && a.on(t).c !== a.on(now).c)) return; // 暦の違う年どうし（現代の「2026年」と、異世界の「312年」）は、引き算しない
      const text = (t.title || '') + ' ' + (t.desc || '');
      const all = people();
      const named = all.filter((x) => [x.e.name].concat(x.e.aliases || []).some((n) => n && n.length >= 2 && text.includes(n)));
      const main = all.filter((x) => /主人公|ヒロイン/.test(x.e.fields.role || ''));
      const list0 = (named.length ? named : main.length ? main : all).slice(0, 5);
      if (!list0.length) return;
      const items = list0.map((x) => {
        const a = W.ageAt(x.age, nowAt, at);
        if (!a) return null;
        const short = x.e.name.split(/[・＝=\s]/)[0] || x.e.name;
        if (a.max < 0) return h('span', { class: 'tl-age unborn', title: x.e.name }, `${short}：まだ生まれていない（${-a.max}年後に生まれる）`);
        return h('span', { class: 'tl-age', title: x.e.name }, `${short} ${fmtAge({ min: Math.max(0, a.min), max: a.max })}`);
      }).filter(Boolean);
      if (items.length) el.append(h('span', { class: 'muted' }, named.length ? 'このとき：' : 'このとき（主な人物）：'), ...items);
    };
    const setNow = (t, on) => { p.timeline.forEach((x) => { delete x.now; }); if (on) t.now = true; touch(); };
    const placeSelect = (t) => h('select', { class: 'input', 'aria-label': '出来事の場所', onchange: (ev) => { if (ev.target.value) t.place = ev.target.value; else delete t.place; touch(); } },
      [h('option', { value: '' }, '（名前・詳細に出てくる地名）')].concat(places.map((e) => h('option', { value: e.id, selected: t.place === e.id }, e.name || '（名前なし）'))));
    /** そろっている（同じ時期の）、ほかの段の出来事 */
    const matesOf = (a, t) => { const q = a.periods[TL.periodOf(a, t)]; const me = q && q.items.find((m) => m.t === t); return me && q.same ? q.items.filter((m) => m.r !== me.r) : []; };
    const mateText = (m) => `${TL.rowName(rows, m.r)}「${eventName(m.t)}」`;
    /** その出来事のとき、ほかの段ではいつか [{ r, text, mates }]（mates … そろっている出来事。分からない段は入れない） */
    const thenOf = (a, t) => {
      const q = a.periods[TL.periodOf(a, t)]; const me = q && q.items.find((m) => m.t === t);
      if (!me || !inRows) return [];
      return rows.map((_, r) => ({ r, mates: q.items.filter((m) => m.r === r), text: q.items.some((m) => m.r === r) ? '' : thenOn(a.here(r, q)) })).filter((o) => o.r !== me.r && (o.mates.length || o.text));
    };
    const thenText = (list) => {
      const same = [].concat(...list.map((o) => o.mates)); const when = list.filter((o) => o.text);
      return [same.length ? `同じ時期：${same.map(mateText).join('・')}` : '', when.length ? `このとき：${when.map((o) => `${TL.rowName(rows, o.r)}では${o.text}`).join('・')}` : ''].filter(Boolean).join('／');
    };

    /**
     * t を消すと、すぐあとの「3日後」が、t の1つ前から数えることになり、別の日になってしまう。同じ日のままになるように書き直した時期 { t: すぐあとの出来事, when } を返す（要らないときと、できないときは null）
     * t までの日の数が分かれば「11日後」のように、分からなければ、日付で
     */
    const recount = (t) => {
      if (!inRows) return null;
      const a = TL.arrange(p.timeline, rows, book()); const r = TL.rowIndex(rows, t); const lane = a.order.filter((x) => TL.rowIndex(rows, x) === r); const i = lane.indexOf(t); const next = lane[i + 1];
      if (!next || !TL.laterText(next.when) || TL.laterSure(next.when) !== 2) return null;
      const ax = TL.axis(a, rows); const o = ax.seq[r][i]; const by = o.sure === 2 ? Math.round(o.d) : 0; if (o.sure === 2 && !by) return null;
      const date = TL.dateOf(ax, r, ax.seq[r][i + 1].k); const when = by ? TL.shiftLater(next.when, -by) : date && TL.dayWhen([t], 0, { date, n: null });
      return when ? { t: next, when } : null;
    };
    function remove(t) {
      const i = p.timeline.indexOf(t);
      if (i < 0) return;
      const next = recount(t); const was = next && next.t.when; if (next) next.t.when = next.when;
      p.timeline.splice(i, 1);
      touch(); show(); renderTabs();
      if (!(t.when || t.title || t.desc || t.place)) return;
      undoToast(`出来事「${eventName(t)}」を削除しました${next ? `（「${eventName(next.t)}」の時期は、同じ日のままになるように「${next.when}」に書き直しました）` : ''}`, () => {
        if (next && next.t.when === next.when) next.t.when = was;
        // 戻すまでに、ほかの出来事を「今」にしていたら、そちらを残す
        if (t.now && p.timeline.some((x) => x.now)) delete t.now;
        p.timeline.splice(Math.min(i, p.timeline.length), 0, t);
        touch();
        if (box.isConnected) show();
        if (S) renderTabs();
      });
    }
    /** 前へ（-1）・後ろへ（1）。動かせないときは、そのわけを返す */
    function shift(t, dir) {
      if (!inRows) {
        const i = p.timeline.indexOf(t);
        if (i + dir < 0 || i + dir >= p.timeline.length) return '';
        p.timeline.splice(i, 1);
        p.timeline.splice(i + dir, 0, t);
        touch();
        return '';
      }
      const r = TL.move(p.timeline, t, dir, rows, book());
      if (r.stop === 'end') return dir < 0 ? 'いちばん前です' : 'いちばん後ろです';
      if (r.stop) return `「${eventName(r.by)}」より${dir < 0 ? '前' : '後ろ'}へは動かせません。時期か「同じ時期」で、順番が決まっています`;
      setOrder(r.list);
      touch();
      return '';
    }

    // ── 種類（丸の色と形） ──
    let kinds = TL.kindsOf(p); // この作品の種類。まだ決めていなければ、はじめから用意してあるもの
    /** 種類の一覧を、作品に残す（はじめから用意してある種類が、あとで変わっても、この作品の色と形は変わらないように） */
    const keepKinds = (list) => { p.timelineKinds = list.map((k) => Object.assign({}, k)); kinds = p.timelineKinds; };
    const setKind = (t, id) => { if (id) { t.kind = id; if (!p.timelineKinds) keepKinds(kinds); } else delete t.kind; touch(); };
    /** 選べる種類 [{ id, name, kind }]。先頭は「ふつう」 */
    const kindChoices = () => [{ id: '', name: TL.PLAIN_KIND, kind: null }].concat(kinds.map((k) => ({ id: k.id, name: TL.kindName(k), kind: k })));
    /** 出来事の種類を選ぶ一覧を、押したボタンのそばに出す */
    const kindMenu = (t, anchor) => {
      const now = TL.kindOf(kinds, t); const at = anchor.getAttribute('data-do');
      UI.menu(anchor, kindChoices().map((c) => ({ label: c.name, icon: kindMark(c.kind), on: c.kind === now, onClick: () => { setKind(t, c.id); show(); const b = box.querySelector(`[data-do="${at}"]`); if (b) b.focus({ preventScroll: true }); } }))
        .concat([null, { label: '種類を足す・変える', icon: 'pen', onClick: () => kindsDialog() }])).classList.add('tl-kind-menu', 'tone-' + (tones[TL.rowIndex(rows, t)] || 'none'));
    };
    /** 種類を選ぶボタンの並び（書く画面）。t の種類を変えたら after を呼ぶ */
    const kindChips = (t, after) => {
      const el = h('div', { class: 'chips', role: 'group', 'aria-label': '種類' });
      el.draw = () => {
        clear(el); const now = TL.kindOf(kinds, t); el.className = 'chips tone-' + (tones[TL.rowIndex(rows, t)] || 'none');
        kindChoices().forEach((c, i) => el.appendChild(h('button', { type: 'button', class: 'chip tl-kind-chip' + (c.kind === now ? ' active' : ''), 'aria-pressed': String(c.kind === now), onclick: () => { if (c.kind === now) return; setKind(t, c.id); el.draw(); el.children[i].focus(); after(); } }, kindMark(c.kind), c.name)));
        el.appendChild(h('button', { type: 'button', class: 'chip tl-kind-more', onclick: () => kindsDialog(() => { el.draw(); after(); el.lastElementChild.focus(); }) }, icon('pen', 14), '種類を足す・変える'));
      };
      el.draw(); return el;
    };

    // ── 縦の一覧 ──
    function listView() {
      const list = h('div', { class: 'timeline' });
      // 前の出来事との間（「15年後」など）。時期の欄を書き換えたら、その下の間も書き直す
      const fillGap = (el, i, B) => {
        clear(el);
        const g = W && i > 0 ? TL.gapBefore(p.timeline, i, rows, B) : null;
        if (!g) return;
        el.classList.toggle('tl-gap-back', g.back);
        // 段に分けていると、すぐ上の出来事が別の段のことがある。そのときは、どの出来事から数えたかを書く
        const text = !inRows || g.from === p.timeline[i - 1] ? g.text : `「${eventName(g.from)}」${/^同じ/.test(g.text) ? 'と' : 'から'}${g.text}`;
        el.append(h('span', { class: 'tl-gap-line', 'aria-hidden': 'true' }), g.back ? `${text}（前の出来事より前の時期です。順番を確かめてください）` : text);
      };
      const fillMates = (el, a, t) => { el.textContent = thenText(thenOf(a, t)); };
      const refresh = () => {
        const B = book(); const a = inRows ? TL.arrange(p.timeline, rows, B) : null;
        list.querySelectorAll('.tl-gap').forEach((el) => fillGap(el, +el.getAttribute('data-gap'), B));
        list.querySelectorAll('.tl-ages').forEach((el) => fillAges(el, p.timeline[+el.getAttribute('data-i')], a, B));
        if (a) list.querySelectorAll('.tl-mates').forEach((el) => fillMates(el, a, p.timeline[+el.getAttribute('data-i')]));
      };
      show = () => {
        clear(list);
        const step = (t, dir) => { const why = shift(t, dir); if (why) toast(why); show(); };
        p.timeline.forEach((t, i) => {
          if (i > 0) list.appendChild(h('div', { class: 'tl-gap small', 'data-gap': i }));
          list.appendChild(h('div', { class: 'tl-item' + (inRows ? ' in-row tone-' + tones[TL.rowIndex(rows, t)] : '') },
            h('div', { class: 'tl-dot' + (TL.kindOf(kinds, t) ? ' is-kind' : '') }, TL.kindOf(kinds, t) ? kindMark(TL.kindOf(kinds, t)) : null),
            h('div', { class: 'tl-fields' },
              inRows ? h('label', { class: 'tl-place small' }, h('span', { class: 'muted' }, '段'),
                h('select', { class: 'input tl-row-select', 'aria-label': '出来事の段', onchange: (ev) => { t.row = ev.target.value; settle(t); tidy(); touch(); show(); const el = list.querySelectorAll('.tl-row-select')[p.timeline.indexOf(t)]; if (el) el.focus(); } },
                  rows.map((r, k) => h('option', { value: r.id, selected: TL.rowIndex(rows, t) === k }, TL.rowName(rows, k))))) : null,
              h('div', { class: 'tl-row' },
                textInput(t.when, (v) => { t.when = v; touch(); refresh(); }, { placeholder: '時期', class: 'tl-when' }),
                textInput(t.title, (v) => { t.title = v; touch(); }, { placeholder: '出来事', class: 'tl-title' })),
              textInput(t.desc, (v) => { t.desc = v; touch(); }, { textarea: true, rows: 2, placeholder: '詳細・関係する人物など' }),
              h('div', { class: 'tl-ages small', 'data-i': i }),
              inRows ? h('div', { class: 'tl-mates small', 'data-i': i }) : null,
              h('div', { class: 'tl-more' },
                h('div', { class: 'tl-place small' }, h('span', { class: 'muted' }, '種類'), h('button', { type: 'button', class: 'tlb-kind', 'data-do': 'kind-' + t.id, title: '種類（丸の色と形）を変える', 'aria-label': `種類：${TL.kindName(TL.kindOf(kinds, t))}。押すと、変えられます`, 'aria-haspopup': 'menu', onclick: (ev) => kindMenu(t, ev.currentTarget) }, kindMark(TL.kindOf(kinds, t)), h('span', null, TL.kindName(TL.kindOf(kinds, t))), icon('chevron', 12))),
                places.length ? h('label', { class: 'tl-place small' }, h('span', { class: 'muted' }, '場所'), placeSelect(t)) : null)),
            h('div', { class: 'tl-actions' },
              h('button', { type: 'button', class: 'tl-now' + (t.now ? ' on' : ''), 'aria-pressed': String(!!t.now), title: t.now ? '物語の今（人物の年齢はこの時のもの）。もう一度押すと外します' : 'この出来事を「物語の今」にする（人物の設定の年齢を、この時の年齢として数えます）',
                onclick: () => { setNow(t, !t.now); show(); } }, '今'),
              btn('', { icon: 'up', ghost: true, small: true, title: '上へ', onClick: () => step(t, -1) }),
              btn('', { icon: 'down', ghost: true, small: true, title: '下へ', onClick: () => step(t, 1) }),
              btn('', { icon: 'trash', ghost: true, small: true, title: 'この出来事を削除', onClick: () => remove(t) }))));
        });
        if (!p.timeline.length) list.appendChild(h('p', { class: 'muted' }, 'まだ出来事がありません。'));
        refresh();
      };
      show();
      return list;
    }

    // ── 段の表 ──
    // 見せ方（README の「年表」に、読んだ資料）：
    // ・どの段も、同じ1本の時間の軸に置く。線は、ものさし。長さが時間の長さで、目もりを付け、その下に年の数を書く（「16年後」は「15年後」より、ちょうど1年分だけ長い）
    // ・長さをそのままにできないのは、丸がくっつくほど近い所（広げる）と、飛びぬけて長い所（途中を切り、波の形のしるしを付ける）だけ（js/timeline.js の LINE）
    // ・丸は、どれも同じ大きさ。中に字は書かない。見分けは、出来事の「種類」（重要・些細な事など。書く人が決める）の、色と形で付ける（色だけに頼らない：WCAG 2.2「1.4.1 色の使用」）
    // ・内容は、しまっておく。丸を押すと、表の下（横画面では右）に出て、もう一度押すまで、出たままになる。いくつでも出して、見くらべられる
    //   （GOV.UK Design System「Accordion」：見くらべたいときに向くのは、1つ開いても、ほかを閉じない形）
    // ・丸から丸へ橋をかけて、そのまん中に「16年後」を書く
    // ・開いた最初は、標準の大きさで、「物語の今」をまん中に。そこから、大きくも小さくもできる。「最小」で、端から端までを1つの画面に入れ、「標準」で、最初の大きさに戻り、「最大」で、1日が丸1つになる
    // ・小さくしていくと、近い出来事は、1週間・1か月の丸にまとまる。ほかの丸とは違う色の、二重の丸で、押すと、中の出来事が、1日ずつ一覧で出る
    // ・1日ずつの丸では、日付を丸の下に書く。まだ書いていない日は、点線の丸。押すと、その日のことを書ける
    // ・いちばん最後に出した出来事からは、全部の段を通る点線を引き、ほかの段ではいつかを、内容の所に書く
    // ・同じ時期の出来事は、上の見出しから全部の段を通る、色の付いた帯で囲む
    // ・段ごとに色を決め、名前の札・線・点をその色にする。色だけに頼らず、名前は段の頭にいつも書く
    // ・画面に入りきらないときは、上に全体の小さな図を出し、いま見えている所を枠で示す
    // ・大きさは、指2本でも、ボタンでも変えられる（WCAG 2.2「2.5.1 ポインタのジェスチャ」：2本指の操作には、1本でできる方法も用意する）
    function rowsView() {
      const wrap = h('div', { class: 'tlb', role: 'region', tabindex: '0', 'aria-label': '段に分けた年表。左から右へ、時間が進みます。縦にならぶ所は、どの段も同じころです' });
      const mini = h('div', { class: 'tlb-mini' }); // 全体の図。押した所・なぞった所へ、表を動かす（キーボードと読み上げでは、表そのものを使う）
      const guide = h('div', { class: 'tlb-guide' }); // 時間がまだそろっていない段があるときの案内
      const keys = h('div', { class: 'tlb-keys' }); // 丸の見分け方
      const legend = h('p', { class: 'tlb-legend' }); // 目もりの読み方
      const zoomBtn = (label, body, onclick) => h('button', { type: 'button', class: 'tlb-zoom', title: label, 'aria-label': label, onclick }, body);
      const pressed = (b) => b.getAttribute('aria-pressed') === 'true';
      const outBtn = zoomBtn('年表を小さくする', icon('minus', 18), () => zoomBy(-1));
      // 「最小」と「最大」は、もう一度押すと、前の大きさに戻る
      const flip = (b, go) => { if (pressed(b)) resize(back, stay()); else { if (!pressed(minBtn) && !pressed(maxBtn)) back = size; go(); } seen(); };
      const minBtn = zoomBtn('いちばん小さくする', '最小', () => flip(minBtn, () => resize('fit')));
      const stdBtn = zoomBtn('標準の大きさにする', '標準', () => { resize(1, stay()); seen(); });
      const maxBtn = zoomBtn('いちばん大きくする（1日が丸1つになる大きさ）', '最大', () => flip(maxBtn, () => toDays()));
      const inBtn = zoomBtn('年表を大きくする', icon('plus', 18), () => zoomBy(1));
      // ボタンか設定で横にしている間だけ（横画面では、上の道具が表の下に回るので、戻るボタンは、いつも見える所に置く）
      const backBtn = btn('縦に戻す', { icon: 'turn', small: true, class: 'tlb-back', title: '画面の向きを元に戻します', onClick: () => NS.App.upright() });
      // 「古い → 新しい」の矢印：線と矢じりを、1つの絵の、同じ高さに描く（別々の部品にすると、線と矢じりの先がずれる）
      const arrow = svgEl('svg', { class: 'tlb-arrow' }); const head = svgEl('svg', { x: '100%', overflow: 'visible' }); head.appendChild(svgEl('path', { d: 'M-5.5 1.5L0 6L-5.5 10.5' })); arrow.append(svgEl('line', { x1: 1, y1: 6, x2: '100%', y2: 6 }), head);
      const nav = h('div', { class: 'tlb-nav', 'aria-hidden': 'true' }, mini, h('div', { class: 'tlb-ends' }, h('span', null, '古い'), arrow, h('span', null, '新しい')));
      const { panel, fill } = cardsPanel();
      const el = h('div', { class: 'tlb-box' }, guide, h('div', { class: 'tlb-top' }, nav,
        h('div', { class: 'tlb-zooms', role: 'group', 'aria-label': '年表の大きさ' }, outBtn, minBtn, stdBtn, maxBtn, inBtn), backBtn),
      h('div', { class: 'tlb-main' }, h('div', { class: 'tlb-side' }, wrap, keys, h('div', { class: 'tlb-notes' }, legend, monthsBtn())), panel));
      const view = h('div', { class: 'tlb-mini-view' });

      let a = null; let ax = null; let sc = null; let pos = null; // 並べた結果・長さの計算に使う形・大きさごとの見せ方（TL.scales）・いまの丸の場所
      let inner = null; // 表の中身
      let dots = []; let bands = []; let lanes = []; // 出来事の丸・「同じ時期」の帯・段
      let worn = null; // いまの見せ方（sc.layer）。大きさを変えると、まとまった丸や、1日ずつの丸に変わる
      const bunches = new Map(); const blanks = new Map(); // 作ってある、まとまった丸・書いていない日の丸（大きさを変えるたびに、作り直さない）
      let nameW = 44; let total = 0; let loose = false; // 段の名前の幅・その右の、中身の幅・点線でつないだ所があるか
      let span = 0; let max = 0; // 全体の図の枠が動ける幅と、表を横に動かせる幅（max が 0 … 入りきっている）
      // 大きさ：'fit' か、標準の何倍か（標準まで）か、{ u: 1年の長さ }（標準より大きいとき。出来事を足すと「標準」が変わるので、長さで覚える）。開いた最初は、標準の大きさ
      let size = (tlSeen.id === p.id && tlSeen.size) || 1;
      let back = 1; // 「最小」「最大」をもう一度押したときに、戻る大きさ
      let z = 0; let K = null; // いまの倍率・字や余白の大きさ
      let drawn = null; // 目もりと、書いていない日の丸を、描いてある範囲
      // 内容を出しているもの。いくつでも出せる（書いていない日だけは、1つ）
      const open = new Set(tlSeen.id === p.id ? p.timeline.filter((t) => (tlSeen.open || []).includes(t.id)) : []); // 出来事
      const lists = new Set(); // 中の一覧を出している、まとまった丸
      let day = null; // 書いていない日（worn.days の1つ）
      let last = open.size ? { t: [...open].pop() } : null; // いちばん最後に出したもの（{ t } か { G } か { day: true }）。点線は、ここから引く
      let wrote = ''; // さっき書こうとした、書いていない日（書かずに閉じたら、そこへ戻る）
      const small = () => NS.Shape.low() || !!(window.matchMedia && window.matchMedia('(max-width: 759px)').matches);
      // unit … よくある間の長さ、left・right … 線の両端の余白、gap … 橋の上の「16年後」の字、no … 目もりの数の字、ball … 丸の大きさ
      const formOf = () => (small() ? { id: 's', unit: 96, wide: 1, left: 26, right: 58, gap: 11.5, no: 10.5, ball: 24 } : { id: 'w', unit: 164, wide: 1.35, left: 42, right: 74, gap: 12.5, no: 12, ball: 26 });
      const X = (k) => K.left + pos.full[k]; // もとの列（出来事ごとの列）の、画面の中での場所（段の名前の右の端から）
      const spot = (t) => dots.find((o) => o.t === t);
      const itemOf = (t) => { const o = t && spot(t); return o ? o.bunch || o : null; }; // その出来事が見えている丸（まとまっていれば、まとまった丸）
      const cur = () => (!last ? null : last.day ? day : last.G || itemOf(last.t)) || null; // いちばん最後に内容を出した丸
      const xOf = (o) => (o.k == null ? o.x : K.left + pos.xs[o.k]); // 丸の場所（k … 書いていない日の、いまの見せ方での列）

      // 字の幅は、実際の書体で測る（橋の上の字・目もりの数。どちらも太字）
      const pen = document.createElement('canvas').getContext('2d'); const sized = new Map();
      const widthOf = (text, px) => { const key = px + text; let w = sized.get(key); if (w == null) { pen.font = `700 ${px}px ${K.font}`; w = pen.measureText(text).width; sized.set(key, w); } return w; };
      // 丸の絵（大きさは css の --ball）。どれも同じ大きさ
      const circles = (name, more) => { const s = svgEl('svg', { class: 'tl-kind ' + name, viewBox: '-14 -14 28 28', 'aria-hidden': 'true' }); s.append(...['on', 'halo', 'mark'].map((c) => svgEl('circle', { class: c, r: 11 })), ...(more || [])); return s; };
      const bunchMark = () => circles('is-bunch', [svgEl('circle', { class: 'ring', r: 7.4 })]);
      const blankMark = () => circles('is-blank');
      const warn = () => h('span', { class: 'tlb-warn' }, icon('alert', 12));

      show = () => {
        const left = wrap.scrollLeft; const keep = anchor(); const were = [...lists].map((G) => G.list.map((o) => o.t)); const held = last && last.G && last.G.list[0].t;
        if (tipOff) tipOff();
        clear(wrap); clear(mini); clear(guide); dots = []; bands = []; lanes = []; drawn = null; worn = null; day = null; bunches.clear(); blanks.clear(); lists.clear();
        open.forEach((t) => { if (!p.timeline.includes(t)) open.delete(t); }); // 消した出来事
        a = TL.arrange(p.timeline, rows, book()); ax = TL.axis(a, rows);
        mini.style.setProperty('--rows', String(rows.length));
        inner = h('div', { class: 'tlb-in' + (a.periods.some((q) => q.same) ? '' : ' no-band') });
        const layer = h('div', { class: 'tlb-bands', 'aria-hidden': 'true' });
        inner.appendChild(layer);
        rows.forEach((r, k) => mini.appendChild(h('i', { class: 'tlb-mini-line tone-' + tones[k], style: { '--r': String((k + 0.5) / rows.length) } })));
        a.periods.filter((q) => q.same).forEach((q) => {
          const o = { from: q.x, to: q.x + q.w - 1, label: h('b', null, icon('link', 13), h('span', null, '同じ時期')), mini: h('i', { class: 'tlb-mini-band' }) };
          o.el = h('div', { class: 'tlb-band', 'data-col': q.x }, o.label);
          layer.appendChild(o.el); mini.appendChild(o.mini); bands.push(o);
        });
        a.apart.forEach(({ r, to }) => UI.append(guide, [h('div', { class: 'tlb-guide-item' },
          h('p', null, `「${TL.rowName(rows, r)}」の年が、「${TL.rowName(rows, to)}」のいつにあたるか、まだ分かりません。同じころに起きた出来事を1組選ぶと、時間がそろいます。`),
          btn('同じ時期を選ぶ', { icon: 'link', small: true, onClick: () => matchDialog(r, to) }))]));
        const col = new Map(); a.periods.forEach((q) => q.items.forEach((m) => col.set(m.t, m.x))); // 出来事 → 列
        const place = new Map(a.order.map((t, i) => [t, i]));
        rows.forEach((r, k) => {
          const name = TL.rowName(rows, k);
          const line = h('ol', { class: 'tlb-line' });
          // shown … いま見えている丸（出来事と、まとまった丸）、by … 1日ずつ見せている日の数（0 … 見せていない）、days … 書いていない日、near … そのうち、描いてあるもの
          const lane = { r: k, line, dots: [], hops: [], shown: [], by: 0, days: [], near: [], rule: h('div', { class: 'tlb-rule', 'aria-hidden': 'true' }), nos: h('div', { class: 'tlb-nos', 'aria-hidden': 'true' }), ink: svgEl('svg', { class: 'tlb-ink' }), sky: svgEl('svg', { class: 'tlb-hops', 'aria-hidden': 'true' }), then: h('i', { class: 'tlb-then', 'aria-hidden': 'true' }) };
          lane.paths = ['tlb-tick', 'tlb-tick is-mid', 'tlb-tick is-big', 'tlb-cut'].map((c) => lane.ink.appendChild(svgEl('path', { class: c })));
          lane.hop = lane.sky.appendChild(svgEl('path', { class: 'tlb-hop' }));
          lane.base = svgEl('svg', { class: 'tlb-base', 'aria-hidden': 'true' }); lane.wires = ['tlb-wire', 'tlb-wire is-loose'].map((c) => lane.base.appendChild(svgEl('path', { class: c })));
          lane.rule.appendChild(lane.ink);
          let was = null; let seen = null; // すぐ前の出来事と、時期の分かる、いちばん近い前の出来事
          a.periods.forEach((q) => q.items.filter((m) => m.r === k).forEach((m) => {
            const { t } = m; const kind = TL.kindOf(kinds, t);
            const g = TL.gapBefore(a.order, place.get(t), rows, a.book);
            const bad = [a.skipped.includes(t) ? '「同じ時期」の順番が入れ違っています' : '', g && g.back ? `前の出来事より${g.text}です` : ''].filter(Boolean);
            // 橋：前の出来事から、どれだけあとか。「3日後」とだけ書いてある出来事は、すぐ前の出来事から
            const rel = was && TL.laterText(t.when);
            let from = rel ? was : g && !g.back ? g.from : null; const text = rel || (from ? g.text : '');
            // 間に「3日後」の出来事があるときは、そこから引く（3日後と1年後のように、けたが違うときだけ。そうでなければ引かない）
            if (from && !rel && seen && from !== seen) { const [t0, t1, t2] = [from, seen, t].map((x) => ax.cols[col.get(x)].t); if (ax.cols[col.get(seen)].soft) from = t0 != null && t2 != null && t1 - t0 < (t2 - t0) * 0.1 ? seen : null; }
            let hop = null;
            if (from && col.get(from) < m.x) {
              hop = { text, short: text.replace(/後$/, ''), chip: h('b', { class: 'tlb-gap', 'aria-hidden': 'true' }), src: dots.find((q) => q.t === from) };
              lane.hops.push(hop);
            }
            const about = thenText(thenOf(a, t));
            const o = { t, r: k, col: m.x, same: q.same, bad, text, hop, now: !!t.now, x: 0, num: h('b', { class: 'tlb-num', 'aria-hidden': 'true', hidden: true }), date: h('span', { class: 'tlb-date' }),
              mini: h('i', { class: 'tlb-mini-dot tone-' + tones[k] + (kind && kind.color ? ' kind-' + kind.color : '') + (t.now ? ' now' : ''), style: { '--r': String((k + 0.5) / rows.length) } }) };
            if (hop) hop.dot = o;
            const label = [t.when, t.title || '（名前なし）', kind ? `種類は${TL.kindName(kind)}` : '', t.now ? '物語の今' : '', text && text !== t.when && `前の出来事から${text}`, about, ...bad].filter(Boolean).join('。');
            o.card = h('button', { type: 'button', class: 'tlb-card', 'aria-expanded': 'false', 'aria-controls': panel.id, 'aria-label': label, title: [t.when, t.title || '（名前なし）'].filter(Boolean).join('　') },
              kindMark(kind), bad.length ? warn() : null, o.num, h('span', { class: 'tlb-under', 'aria-hidden': 'true' }, t.now ? h('b', { class: 'tlb-now' }, '今') : null, o.date));
            o.card.item = o;
            o.el = h('li', { class: 'tlb-at' + (was ? '' : ' is-first'), 'data-col': m.x }, o.card);
            line.appendChild(o.el); mini.appendChild(o.mini); dots.push(o); lane.dots.push(o);
            was = t; if (ax.cols[m.x].t != null) seen = t;
          }));
          lane.more = h('li', { class: 'tlb-more' }, h('button', { type: 'button', class: 'tlb-add', title: `「${name}」に出来事を足す`, 'aria-label': `「${name}」に出来事を足す`, onclick: () => addEvent(r.id) }, icon('plus', 16), lane.dots.length ? null : h('span', null, '出来事を足す')));
          line.appendChild(lane.more);
          const mark = TL.markOf(r);
          const chars = Array.from(name); // 長い名前は、小さくして2列に。それでも入らなければ「…」（読み上げと吹き出しには、全部出す）
          inner.appendChild(h('section', { class: 'tlb-row tone-' + tones[k], 'aria-label': name },
            h('div', { class: 'tlb-label' },
              h('button', { type: 'button', class: 'tlb-name' + (chars.length > 9 ? ' is-long' : ''), style: { '--n': String(Math.ceil(Math.min(24, chars.length) / 2)) }, title: `段「${name}」の名前・色・順番を変える`, 'aria-label': chars.length > 24 ? name : null, onclick: () => rowsDialog(k) }, mark ? icon(mark, 18) : null, h('span', null, chars.length > 24 ? chars.slice(0, 23).join('') + '…' : name)),
              TL.paceOf(r) ? paceMark(k) : null),
            h('div', { class: 'tlb-lane' }, lane.then, lane.track = h('div', { class: 'tlb-track' }, lane.base, lane.rule, lane.nos, lane.sky, ...lane.hops.map((o) => o.chip), line))));
          lanes.push(lane);
        });
        mini.appendChild(view); wrap.appendChild(inner);
        K = null; z = 0; resize(size, keep);
        if (!keep) wrap.scrollLeft = left;
        // 描き直す前に、中の一覧を出していた、まとまった丸
        were.forEach((list) => { const G = list.map((t) => spot(t) && spot(t).bunch).find(Boolean); if (G) lists.add(G); }); const G = held && spot(held) && spot(held).bunch; if (last && last.G) last = G ? { G } : null; settleLast();
        drawKeys(); mark(); follow();
      };
      /** まん中（内容を出している出来事ではなく、画面のまん中）にいちばん近い出来事と、その場所。描き直しても、同じ所に見えるように */
      const anchor = () => {
        if (!K || !pos || !wrap.clientWidth) return null;
        const mid = wrap.scrollLeft + (wrap.clientWidth - nameW) / 2; const far = (o) => Math.abs(o.x - mid);
        const o = dots.filter((q) => p.timeline.includes(q.t)).map((q) => ({ t: q.t, x: (q.bunch || q).x })).reduce((m, q) => (m && far(m) <= far(q) ? m : q), null);
        return o && { x: nameW + o.x - wrap.scrollLeft, t: o.t };
      };
      /** 丸の見分け方：種類ごとの色と形。まとまった丸と、書いていない日の丸は、見えているときだけ */
      const drawKeys = () => {
        clear(keys); const one = (mark, text, cls) => h('span', { class: 'tlb-key' + (cls || '') }, mark, h('span', null, text));
        UI.append(keys, [h('span', { class: 'tlb-key-list' }, one(kindMark(null), TL.PLAIN_KIND), kinds.map((k) => one(kindMark(k), TL.kindName(k))), one(bunchMark(), '近い出来事のまとまり', ' is-some'), one(blankMark(), 'まだ書いていない日', ' is-empty')),
          btn('種類を決める', { icon: 'pen', small: true, ghost: true, class: 'tlb-kinds', title: '丸の色と形で見分ける「種類」を、足す・変える', onClick: () => kindsDialog() })]);
        showKeys();
      };
      const showKeys = () => { const [some, none] = [keys.querySelector('.is-some'), keys.querySelector('.is-empty')]; if (some && worn) { some.hidden = !worn.groups.length; none.hidden = !worn.days.length; } };

      // ── 大きさによる、見せ方の違い ──
      /** まとまった丸（作ってあれば、それを使う）。g … TL.merged の groups の1つ */
      const bunchOf = (g) => {
        const key = g.r + '|' + g.ks.join(); if (bunches.has(key)) return bunches.get(key);
        const L = lanes[g.r]; const list = L.dots.filter((o) => g.ks.includes(o.col)); const now = list.some((o) => o.now); const bad = list.some((o) => o.bad.length);
        const sp = ax.own[g.r]; const wide = g.kind === 1 ? ['1週間', '7日'] : ['1か月', '30日']; // 月を書かない段や、1か月が30日くらいではない段では、日の数で
        const G = { r: g.r, col: g.k, key, days: g.days, list, words: wide[sp.show && (g.kind === 1 || Math.abs(sp.len / sp.n - 30) < 5) ? 0 : 1], now, x: 0, num: h('b', { class: 'tlb-num', 'aria-hidden': 'true', hidden: true }) };
        G.card = h('button', {
          type: 'button', class: 'tlb-card', 'aria-expanded': 'false', 'aria-controls': panel.id, title: `${rangeOf(G)}（出来事${list.length}件）`,
          'aria-label': `${rangeOf(G)}の出来事${list.length}件を、まとめた丸（${G.words}）。${list.slice(0, 5).map((o) => `「${eventName(o.t)}」`).join('')}${list.length > 5 ? 'など' : ''}${now ? '。物語の今が入っています' : ''}。押すと、中の一覧が出ます`,
        }, bunchMark(), bad ? warn() : null, G.num, h('span', { class: 'tlb-under', 'aria-hidden': 'true' }, now ? h('b', { class: 'tlb-now' }, '今') : null));
        G.card.item = G;
        G.el = h('li', { class: 'tlb-at is-some', 'data-col': g.k }, G.card);
        L.line.insertBefore(G.el, list[0].el);
        bunches.set(key, G); return G;
      };
      const laneOf = (r) => lanes[r].dots.map((o) => o.t); // 段の出来事（古い順）
      /** 段 r の日付 d（TL.dateOf）を、近くの出来事の書き方で。書けなければ '' */
      const dateText = (r, i, d) => (d ? TL.dayWhen(laneOf(r), i, { date: d, n: null }) : '');
      const whenOf = (o) => dateText(o.r, lanes[o.r].dots.indexOf(o), TL.dateOf(ax, o.r, o.col));
      /** まとまりの、いつからいつまで：「2026年4月9日〜12日」。日付が分からなければ、はじめの出来事と、そこからの長さ */
      const rangeOf = (G) => {
        const [first, end] = [G.list[0], G.list[G.list.length - 1]]; const [s, e] = [first, end].map(whenOf);
        if (!s || !e) return `${first.t.when || `「${eventName(first.t)}」`}から${G.days < 1 ? '1日' : TL.spanText(G.days / ax.own[G.r].len, ax.own[G.r])}`;
        if (s === e) return s;
        let n = 0; while (s[n] === e[n]) n++;
        return `${s}〜${e.slice(n ? Math.max(...['年', '月', ' ', '　'].map((c) => e.lastIndexOf(c, n - 1))) + 1 : 0)}`; // 同じ年・同じ月なら、くり返さない
      };
      const dayKey = (d) => [d.r, d.prev, d.next, d.date ? `${d.date.y}.${d.date.m}.${d.date.d}` : `n${d.n}`].join('|'); // 大きさを変えても、同じ日なら同じ
      /** 書いていない日の、すぐ前と、すぐ次の出来事 */
      const beside = (d) => [d.prev, d.next].map((k) => (k < 0 ? null : lanes[d.r].dots.find((o) => o.col === k).t));
      /** その日に足す出来事の、時期の書き方 */
      const dayWhen = (d) => TL.dayWhen(laneOf(d.r), lanes[d.r].dots.findIndex((o) => o.col === d.prev), d);
      /** 書いていない日を、言葉に：「「交通事故にあう」の翌日」「「入学式」の2日前」。日付も時期も分からなければ '' */
      const dayAbout = (d) => {
        const [prev, next] = beside(d);
        return prev && d.n != null ? `「${eventName(prev)}」の${TL.laterWords(d.n)}` : next && d.ago ? `「${eventName(next)}」の${d.ago === 1 ? '前の日' : `${d.ago}日前`}` : '';
      };
      /** 丸の下に書く日付：「10」。出来事のある日・月の初め・日が飛んだあとは「4/9」。日付が分からない段では「翌日」「2日後」 */
      const dateWords = (d, n, full) => (d && d.d ? (full || d.d === 1 ? `${d.m}/${d.d}` : String(d.d)) : n >= 1 && n < 1000 ? TL.laterWords(n) : ''); // 「214128日後」のような長い字は、丸の下には書かない
      /**
       * 月に名前がある世界では、丸の下の日付も、名前で書く（「雨の月10日」）。名前を付けるのは、月の初めの日・日が飛んだあと・出来事のある日。
       * となりの字と重なるときは、同じ月の名前がすぐ近くに見えていれば「10日」、見えていなければ「6/10」
       */
      const nameDays = (L) => {
        const named = (d) => !!(d && d.d && d.sp && d.sp.names.some(Boolean)); const { days } = L; if (!L.dots.some((o) => !o.bunch && named(o.on)) && !days.some((d) => named(d.date))) return;
        const list = []; L.dots.forEach((o) => { if (o.bunch || !o.on || !o.on.d) return; const p = list[list.length - 1]; if (p && p.key === o.dayOf) { p.x = (p.x0 + o.x) / 2; p.all.push(o); } else list.push({ all: [o], key: o.dayOf, d: o.on, x: o.x, x0: o.x, dot: true, top: o.on.d === 1 }); });
        days.forEach((o) => { if (o.date) list.push({ all: [o], d: o.date, x: xOf(o), top: o.head || o.date.d === 1 }); });
        list.sort((a, b) => a.x - b.x);
        list.forEach((q) => { q.ok = named(q.d); q.text = !q.ok ? dateWords(q.d, null, q.dot || q.top) : q.dot ? `${q.d.d}日` : String(q.d.d); q.half = widthOf(q.text, K.no) / 2; });
        const fits = (q, i, half) => [list[i - 1], list[i + 1]].every((o) => !o || Math.abs(o.x - q.x) >= half + o.half + 3);
        [(q) => q.top, (q) => q.dot].forEach((turn) => list.forEach((q, i) => { // 月の初めの日と、日が飛んだあとを、先に
          if (!q.ok || q.long || !turn(q)) return; const text = `${q.d.sp.names[q.d.m - 1] || `${q.d.m}月`}${q.d.d}日`; const half = widthOf(text, K.no) / 2; if (fits(q, i, half)) Object.assign(q, { long: true, text, half });
        }));
        let near = null; // いちばん近い、左の、名前の付いた日
        list.forEach((q, i) => {
          if (q.long) near = i; const same = (o) => o.d.c === q.d.c && o.d.y === q.d.y && o.d.m === q.d.m; const next = list[i + 1];
          if (q.ok && !q.long && (q.dot || q.top) && !(near != null && i - near <= 5 && same(list[near])) && !(q.dot && next && next.long && next.d.c === q.d.c && next.d.d === 1)) q.text = `${q.d.m}/${q.d.d}`;
          q.all.forEach((o) => { if (q.dot) o.day = q.text; else o.word = q.text; });
        });
      };
      /** 見せ方が変わったとき（まとまった・1日ずつになった・元に戻った）：どの丸を見せるかを決める */
      const wear = (layer) => {
        worn = layer; dots.forEach((o) => { o.bunch = null; });
        const now = new Set(layer.groups.map(bunchOf)); now.forEach((G) => G.list.forEach((o) => { o.bunch = G; }));
        bunches.forEach((G) => { G.el.hidden = !now.has(G); if (!now.has(G)) lists.delete(G); }); // ばらばらになった丸の一覧は、しまう（その中で開いていた出来事は、1つずつの札で残る）
        lanes.forEach((L) => {
          L.by = (layer.ax.days || [])[L.r] || 0; L.shown = [...new Set(L.dots.map((o) => o.bunch || o))]; L.days = layer.days.filter((d) => d.r === L.r); L.track.classList.toggle('by-day', L.by > 0);
        });
        dots.forEach((o) => {
          o.el.hidden = !!o.bunch; o.mini.hidden = !!o.bunch && o.bunch.list[0] !== o; o.mini.classList.toggle('is-bunch', !!o.bunch);
          const d = lanes[o.r].by ? layer.num.get(o.r + '|' + o.col) : null; o.on = d; o.day = d ? dateWords(d, d.n, true) : ''; o.dayOf = d ? [d.c, d.y, d.m, d.d, d.n].join() : ''; if (!o.day) { o.date.textContent = ''; o.date.style.translate = ''; }
        });
        if (day) { const key = dayKey(day); day = layer.days.find((d) => dayKey(d) === key) || null; }
        settleLast(); showKeys();
      };

      // ── 時間の進み方 ──
      let tipOff = null; // 開いている「1日＝1年」を閉じる
      /** 時間の進み方が違う段のしるし：ふだんは砂時計だけ。押すと、「「現代」の1日 ＝ この段の1年」が、となりに出る（もう一度押す・ほかの所を押す・Esc で閉じる） */
      const paceMark = (k) => {
        const text = paceText(rows, k); const id = UI.uid();
        const tip = h('div', { class: 'tlb-tip', id, hidden: true }, h('span', null, text), btn('変える', { small: true, title: `「${TL.rowName(rows, k)}」の時間の進み方を変える`, onClick: () => { tipOff(); mark.focus({ preventScroll: true }); paceDialog(k); } }));
        const mark = h('button', { type: 'button', class: 'tlb-pace', title: text, 'aria-label': `時間の進み方：${text}`, 'aria-expanded': 'false', 'aria-controls': id, onclick: () => {
          const shut = tip.hidden; if (tipOff) tipOff(); if (!shut) return;
          tip.style.maxWidth = wrap.clientWidth - nameW - 18 + 'px'; tip.hidden = false; mark.setAttribute('aria-expanded', 'true'); tip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
          const out = (ev) => { if (!tip.contains(ev.target) && !mark.contains(ev.target)) tipOff(); };
          const key = (ev) => { if (ev.key !== 'Escape') return; ev.stopPropagation(); tipOff(); mark.focus({ preventScroll: true }); };
          document.addEventListener('pointerdown', out, true); el.addEventListener('keydown', key);
          tipOff = () => { tipOff = null; tip.hidden = true; mark.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', out, true); el.removeEventListener('keydown', key); };
        } }, icon('hourglass', 16));
        return [mark, tip];
      };

      // ── 内容を出す・しまう ──
      /** 最後に出したものが、もう出ていなければ、その前に出したものにする */
      const settleLast = () => {
        const on = last && (last.day ? !!day : last.G ? lists.has(last.G) : open.has(last.t));
        if (!on) last = day ? { day: true } : open.size ? { t: [...open].pop() } : lists.size ? { G: [...lists].pop() } : null;
      };
      /** 内容を出している札（古い順）。まとまった丸の一覧を出しているときは、その中の出来事の内容は、一覧の中に出す */
      const cards = () => {
        const at = new Map(a.order.map((t, i) => [t, i])); const list = []; const inside = new Set();
        lists.forEach((G) => { G.list.forEach((o) => inside.add(o.t)); list.push({ id: `tlc-g-${G.key.replace(/\W/g, '-')}`, r: G.r, G, n: at.get(G.list[0].t) }); });
        open.forEach((t) => { if (!inside.has(t)) list.push({ id: `tlc-${t.id}`, r: spot(t).r, t, n: at.get(t) }); });
        if (day) { const [prev, next] = beside(day); list.push({ id: 'tlc-day', r: day.r, day, n: prev ? at.get(prev) + 0.5 : at.get(next) - 0.5 }); }
        return list.sort((q, r) => q.n - r.n);
      };
      const detail = (t) => { const o = spot(t); return { t, r: o.r, text: o.text, bad: o.bad }; };
      /** 丸に、内容を出しているしるし（2つ以上なら、番号も）と点線を付けて、内容の欄を書き直す */
      const mark = () => {
        const list = cards(); const nos = new Map(); const add = (o, n) => { if (!nos.has(o)) nos.set(o, []); nos.get(o).push(n); };
        list.forEach((c, i) => add(c.day ? c.day : c.G || itemOf(c.t), i + 1));
        const paint = (o, card) => { const on = nos.get(o); card.setAttribute('aria-expanded', String(!!on && (!o.list || lists.has(o)))); card.classList.toggle('is-open', !!on); };
        lanes.forEach((L) => L.shown.forEach((o) => { paint(o, o.card); const n = list.length > 1 && nos.get(o); o.num.hidden = !n; if (n) o.num.textContent = n.join('・'); }));
        blanks.forEach((e) => paint(e.day, e.firstChild));
        // 点線を引く段：時間をくらべられる段だけ
        const o = cur(); const at = last && last.t ? last.t : o && o.list ? o.list[0].t : null;
        const met = new Set(!o ? [] : last.day ? worn.ax.cols.filter((c) => c.g === day.g).flatMap((c) => c.lanes).concat(day.r) : [o.r].concat(thenOf(a, at).map((q) => q.r)));
        lanes.forEach((L) => { L.then.hidden = !met.has(L.r); });
        layThen(); pressMax();
        fill(list.map((c, i) => Object.assign(c, { no: list.length > 1 ? i + 1 : 0, tone: tones[c.r], last: list.length > 1 && !!last && (last.day ? !!c.day : last.G ? c.G === last.G : c.t === last.t) },
          c.day ? { blank: { when: dayWhen(day), about: dayAbout(day) } }
            : c.G ? { bunch: { range: rangeOf(c.G), words: c.G.words, list: c.G.list.map((q) => Object.assign(detail(q.t), { day: whenOf(q).replace(/^.*?年[\s　]*/, '') || q.t.when || '', on: open.has(q.t) })) } }
              : { event: detail(c.t) })), { a, act });
      };
      /** 「最大」：最後に内容を出した段（なければ、どれかの段）が、1日ずつになっていれば、押した形 */
      const pressMax = () => { const o = cur(); maxBtn.setAttribute('aria-pressed', String(lanes.some((L) => L.by && (!o || o.r === L.r) && z >= sc.dayZoom(L.r) * 0.999))); };
      const seen = () => { tlSeen = { id: p.id, left: wrap.scrollLeft, size, open: [...open].map((t) => t.id) }; };
      /** 丸を、見える所まで動かす。side … 画面の端から、どれだけ内側へ */
      const bring = (o) => {
        const x = xOf(o) - wrap.scrollLeft; const wide = wrap.clientWidth - nameW; const side = Math.min(60, wide / 4);
        if (x < side || x > wide - side) wrap.scrollLeft = xOf(o) - wide / 2;
      };
      /** 札が、画面の外に隠れるときだけ、見える所まで送る。ただし、押した丸の段は、隠さない（続けて、ほかの丸も押せるように） */
      const lookAt = (id, o) => {
        const c = document.getElementById(id); if (!c) return;
        let r = c.getBoundingClientRect(); let pad = 8;
        for (let s = c.parentElement; s; s = s.parentElement) { // 札 → 内容の欄（横画面では、欄の中だけで送る） → 画面
          if (!/auto|scroll/.test(getComputedStyle(s).overflowY) || s.scrollHeight <= s.clientHeight + 1) continue;
          const v = s.getBoundingClientRect(); const page = s.contains(wrap); const top = v.top + (page ? parseFloat(getComputedStyle(s).getPropertyValue('--seen-top')) || 0 : 0) + (pad && 6);
          const d = r.bottom > v.bottom - pad ? Math.min(r.bottom - v.bottom + pad, r.top - top) : Math.min(0, r.top - top);
          s.scrollTop += page ? Math.min(d, Math.max(0, lanes[o.r].track.getBoundingClientRect().top - top)) : d;
          if (page) return;
          r = v; pad = 0; // 外側では、欄が見える所まで
        }
      };
      const cardOf = (o) => cards().find((c) => (o.k != null ? c.day === o : o.list ? c.G === o : c.t === o.t));
      /** 丸を押した：内容を出す。もう一度押すと、しまう */
      const press = (o) => {
        if (o.k != null) { day = day === o ? null : o; if (day) last = { day: true }; } // 書いていない日
        else if (o.list) { if (lists.has(o)) { lists.delete(o); o.list.forEach((q) => open.delete(q.t)); } else { lists.add(o); last = { G: o }; } } // まとまった丸
        else if (open.has(o.t)) open.delete(o.t); else { open.add(o.t); last = { t: o.t }; }
        settleLast(); mark(); settleW(!!cardOf(o)); seen();
        const c = cardOf(o); if (c) lookAt(c.id, o);
      };
      /** 横画面では、内容の欄が出ると、表の幅が変わる。すぐに合わせて、on … いま出した丸が、欄の下に隠れたら、見える所まで動かす */
      const settleW = (on) => {
        const w = wrap.clientWidth; if (!w || w === seenW) return; seenW = w; resize(size);
        const o = on && cur(); if (o && xOf(o) - wrap.scrollLeft > w - nameW - pos.ball) bring(o);
      };
      /** 出来事の内容を出す（ほかは、出したまま）。how … { focus: その丸へ移る } */
      const pick = (t, how = {}) => {
        open.add(t); last = { t }; mark(); settleW(); const o = itemOf(t); bring(o); layRules(); seen();
        if (how.focus) o.card.focus({ preventScroll: true });
        const c = cards().find((q) => q.t === t || (q.G && q.G === o)); if (c) lookAt(c.id, o);
      };
      const write = (d) => { const [prev, next] = beside(d); wrote = dayKey(d); addOn(rows[d.r], prev, next, dayWhen(d)); };
      // 札の中のボタンですること
      const act = {
        close: (c) => { const o = c.day ? blanks.get(dayKey(c.day)) : c.G || itemOf(c.t); if (c.day) day = null; else if (c.G) { lists.delete(c.G); c.G.list.forEach((q) => open.delete(q.t)); } else open.delete(c.t); settleLast(); mark(); settleW(); seen(); const b = o && (o.card || o.firstChild); if (b) b.focus({ preventScroll: true }); },
        shut: () => { open.clear(); lists.clear(); day = null; last = null; mark(); settleW(); seen(); wrap.focus({ preventScroll: true }); },
        find: (c) => { last = c.day ? { day: true } : c.G ? { G: c.G } : { t: c.t }; const o = cur(); bring(o); layRules(); mark(); const b = c.day ? blanks.get(dayKey(c.day)).firstChild : o.card; b.focus({ preventScroll: true }); wrap.scrollIntoView({ block: 'nearest', inline: 'nearest' }); },
        flip: (t) => { if (open.has(t)) open.delete(t); else open.add(t); mark(); seen(); }, // まとまった丸の一覧の中で、1つを開ける・しまう
        /** 前（-1）・次（1）の出来事に替える（内容を1つだけ出しているとき）。段をまたいで、見えている順（左から右）に */
        near: (t, dir) => a.order[a.order.indexOf(t) + dir],
        step: (t, dir) => { const to = act.near(t, dir); if (!to) return; open.delete(t); pick(to); },
        pick: (t) => pick(t, { focus: true }), days: (c) => toDays(c.G.list[0].t), write: () => write(day),
      };
      // 丸は小さいので、まわりを押したときも、いちばん近い丸を押したことにする（指で押しやすいように）
      wrap.addEventListener('click', (ev) => {
        const b = ev.target.closest('.tlb-card, .tlb-blank'); if (!b && ev.target.closest('button')) return; // 段の名前・砂時計・＋
        if (b && !ev.detail) { press(b.item); return; } // キーや読み上げで押した
        const L = lanes.find((l) => l.track.contains(ev.target)); if (!L) return;
        const r = L.track.getBoundingClientRect(); const x = ev.clientX - r.left; const far = (o) => Math.abs(xOf(o) - x);
        const near = L.shown.concat(L.near).reduce((m, o) => (m && far(m) <= far(o) ? m : o), null);
        if (near && (b || (far(near) <= 18 + pos.ball / 2 && Math.abs(ev.clientY - r.top - K.axis) <= 24))) press(near);
      });

      // ── 描く ──
      /** 丸から丸へ橋をかけて、まん中に「16年後」を書く。入りきらなければ「16年」に縮め、それでも入らなければ、橋もかけない（丸が混み合う所では、字のない橋は、どの字の橋か分からなくするので。間の長さは、内容の欄に書いてある） */
      const layHops = () => {
        const deck = K.chip / 2 + 1; // 橋の高さ（字のまん中を通る）。まっすぐ上がって、横に渡り、まっすぐ降りる
        const foot = Math.max(3, pos.ball * 0.17); // 橋の足を、丸のまん中から、どれだけ離すか（となりの橋の足と、重ならないように）
        lanes.forEach((L) => {
          const wide = (text) => widthOf(text, K.gap) + 12; const seat = (o) => o.bunch || o; let d = '';
          const list = L.hops.map((o) => {
            const [from, to] = [seat(o.src), seat(o.dot)]; if (from === to) { o.chip.hidden = true; return null; } // 1つの丸にまとまった間
            const [x1, x2] = [from.x + foot, to.x - foot]; const full = wide(o.text) <= x2 - x1 - 4;
            const way = `M${x1.toFixed(1)} ${K.axis}V${deck}H${x2.toFixed(1)}V${K.axis}`;
            return { o, way, x: (x1 + x2) / 2, w: wide(full ? o.text : o.short), lim: full ? 0 : 13, p: 10, full };
          }).filter(Boolean);
          const at = TL.seats(list, { gap: 2, lo: 1, hi: total - 1 });
          list.forEach(({ o, way }, i) => {
            let x = at[i]; o.chip.hidden = x == null; if (x == null) return;
            d += way;
            let { full } = list[i];
            if (!full && o.text !== o.short) { // となりが空いていれば、縮めずに書く
              const w = wide(o.text); const edge = (k, e) => { let j = i + e; while (at[j] === null) j += e; return at[j] != null ? at[j] - (e * list[j].w) / 2 - e * 2 : e < 0 ? 1 : total - 1; };
              const [l, r] = [edge(i, -1), edge(i, 1)];
              if (r - l >= w) { const c = Math.min(r - w / 2, Math.max(l + w / 2, list[i].x)); if (Math.abs(c - list[i].x) <= 14) { x = c; full = true; list[i].w = w; at[i] = c; } }
            }
            const text = full ? o.text : o.short; if (o.chip.textContent !== text) o.chip.textContent = text;
            o.chip.style.left = x.toFixed(1) + 'px';
          });
          L.hop.setAttribute('d', d);
        });
      };
      /** 段の線。間の長さが分からない所は、点線（長さに、時間の意味がないので）。長さの分かる所は、この上に、ものさしが乗る */
      const layBase = () => {
        const { ax } = worn; const gap = 8; loose = false;
        lanes.forEach((L) => {
          const s = TL.spanOf(ax, pos, L.r, [-K.left, total - K.left]); let end = 0; let [solid, dots] = ['', ''];
          ax.hops.forEach((o) => {
            if (o.r !== L.r || o.own != null) return;
            const [x1, x2] = [pos.xs[o.from], pos.xs[o.to]]; if (s && x1 > s[0] - 1 && x2 < s[1] + 1) return;
            const n = Math.floor((x2 - x1 - pos.ball - 6) / gap); const mid = K.left + (x1 + x2) / 2; // 点は、丸と丸のまん中から、左右に同じ数だけ
            solid += `M${end.toFixed(1)} ${K.axis}H${(K.left + x1).toFixed(1)}`; end = K.left + x2; if (n < 0) return;
            dots += `M${(mid - (n * gap) / 2).toFixed(1)} ${K.axis}h${n * gap + 0.1}`; loose = true;
          });
          L.wires[0].setAttribute('d', `${solid}M${end.toFixed(1)} ${K.axis}H${total}`); L.wires[1].setAttribute('d', dots);
        });
      };
      /** 書いていない日の丸。見えている所と、そのまわりだけを置く */
      const layBlanks = () => {
        const want = new Map();
        lanes.forEach((L) => { L.near = L.days.filter((d) => { const x = xOf(d); const out = x < drawn[0] || x > drawn[1]; const e = out && blanks.get(dayKey(d)); if (out && !(e && e.contains(document.activeElement))) return false; want.set(dayKey(d), d); return true; }); }); // キーで選んでいる日は、外へ動いても残す
        if (!want.size && !blanks.size) return;
        blanks.forEach((e, key) => { if (!want.has(key)) { e.remove(); blanks.delete(key); } });
        want.forEach((d, key) => {
          let e = blanks.get(key);
          if (!e) { e = h('li', { class: 'tlb-day' }, h('button', { type: 'button', class: 'tlb-blank', tabindex: '-1', 'aria-expanded': 'false', 'aria-controls': panel.id }, blankMark(), h('span', { class: 'tlb-under', 'aria-hidden': 'true' }))); blanks.set(key, e); lanes[d.r].line.appendChild(e); }
          const b = e.firstChild;
          if (e.day !== d) { // はじめてか、見せる日の数が変わって、組み直したとき
            e.day = d; b.item = d; const name = dayWhen(d) || dayAbout(d); b.title = name;
            b.setAttribute('aria-label', `${name}。まだ何も書いていません`); b.setAttribute('aria-expanded', String(d === day)); b.classList.toggle('is-open', d === day);
          }
          const word = d.word || dateWords(d.date, d.n, d.head); if (b.lastChild.textContent !== word) b.lastChild.textContent = word;
          e.style.transform = `translateX(${xOf(d).toFixed(1)}px)`;
        });
      };
      /** 目もりと年の数。見えている所と、そのまわりだけを描く（横に動かしたら描き足す） */
      const layRules = (again) => {
        const [lo, hi] = [wrap.scrollLeft - 40, wrap.scrollLeft + wrap.clientWidth + 40];
        if (!again && drawn && lo >= drawn[0] && hi <= drawn[1]) return;
        drawn = [lo - 600, hi + 600]; layBlanks();
        const ends = [-K.left, total - K.left]; const names = []; const { ax } = worn;
        lanes.forEach((L) => {
          while (L.nos.firstChild) L.nos.firstChild.remove();
          const s = TL.spanOf(ax, pos, L.r, ends); L.rule.hidden = !s; if (!s) return;
          L.rule.style.left = (s[0] + K.left).toFixed(1) + 'px'; L.rule.style.width = Math.max(0, s[1] - s[0]).toFixed(1) + 'px';
          const t = TL.ticksOf(ax, pos, L.r, ends, drawn[0] - K.left, drawn[1] - K.left);
          const d = ['', '', '', '']; const H = K.rule;
          const busy = L.shown.filter((o) => o.now).map((o) => o.x); // 「今」の札の所には、数を書かない
          let end = 2; // すぐ左の数の、右の端
          t.list.forEach((q) => {
            const x = (q.x - s[0]).toFixed(1);
            d[q.big ? 2 : q.mid ? 1 : 0] += `M${x} ${H}V${q.big ? 0 : q.mid ? H * 0.45 : H * 0.68}`;
            if (!q.big) return;
            const w = widthOf(q.text, K.no); const c = Math.min(total - 2 - w / 2, Math.max(2 + w / 2, q.x + K.left)); // 数は、目もりの真下に
            if (Math.abs(c - q.x - K.left) > 6 || c - w / 2 < end || busy.some((o) => Math.abs(o - c) < w / 2 + 13)) return;
            end = c + w / 2 + 6;
            L.nos.appendChild(h('span', { class: 'tlb-no', style: { left: c.toFixed(1) + 'px' } }, q.text));
          });
          pos.cuts.forEach((c) => { const x = c.x - s[0]; d[3] += [-3, 3].map((e) => `M${(x + e - 1.5).toFixed(1)} -1q4 ${H / 4 + 0.5} 1.5 ${H / 2 + 1}t1.5 ${H / 2 + 1}`).join(''); });
          L.paths.forEach((e, i) => e.setAttribute('d', d[i]));
          if (t.list.length) names.push([L.r, t.name]);
        });
        // 目もりの読み方（段によって違うときは、段ごとに）
        const one = new Set(names.map((n) => n[1])).size === 1; const short = K.id === 's';
        const unit = !names.length ? '' : one ? names[0][1] : names.map(([r, n]) => `「${TL.rowName(rows, r)}」は${n}`).join('、');
        const text = [
          worn.days.length ? '丸1つ＝1日。点線の丸を押すと、その日のことを書けます。' : worn.groups.length ? '二重の丸を押すと、中の出来事が見られます。' : '',
          unit && (short ? `目もり1つ＝${unit}。` : `線の目もり1つが、${unit}です。`), short && rows.length > 1 && !worn.key ? '縦にならぶ所は、どの段も同じころ。' : '', pos.cuts.length ? '波の形の所は長い間を縮めてあります。' : '', loose ? '点線でつないだ所は、間の長さが分かりません。' : '',
        ].join('');
        if (legend.textContent !== text) legend.textContent = text;
      };
      /** 同じ日の丸がならぶ所では、日付を1つだけ、まん中に書く（1つずつ書くと、字が重なる）。「今」の字があるときは、最初の丸の下に */
      const sameDays = (L) => {
        for (let i = 0, j; i < L.dots.length; i = j) {
          const o = L.dots[i]; for (j = i + 1; j < L.dots.length && o.day && L.dots[j].dayOf === o.dayOf; j++) L.dots[j].date.textContent = '';
          if (o.date.textContent !== o.day) o.date.textContent = o.day;
          o.date.style.translate = j > i + 1 && !L.dots.slice(i, j).some((q) => q.now) ? `${((L.dots[j - 1].x - o.x) / 2).toFixed(1)}px` : '';
        }
      };
      const draw = () => {
        const part = (x) => `${((x / total) * 100).toFixed(2)}%`; const { layer } = pos; const fresh = worn !== layer;
        inner.style.width = nameW + total + 'px'; inner.style.setProperty('--ball', pos.ball.toFixed(1) + 'px'); inner.style.setProperty('--tall', K.ball + 'px');
        if (fresh) wear(layer);
        dots.forEach((o) => { if (o.bunch) return; o.x = X(o.col); o.el.style.transform = `translateX(${o.x.toFixed(1)}px)`; o.mini.style.left = part(o.x); });
        lanes.forEach((L) => { if (L.by) { nameDays(L); sameDays(L); } });
        lanes.forEach((L) => {
          L.shown.forEach((o) => { if (!o.list) return; o.x = X(o.col); o.el.style.transform = `translateX(${o.x.toFixed(1)}px)`; o.list[0].mini.style.left = part(o.x); });
          const e = [L.shown[L.shown.length - 1], L.days[L.days.length - 1]].filter(Boolean).map(xOf); // いちばん右の丸
          L.moreX = e.length ? Math.max(...e) + K.ball / 2 + (K.id === 's' ? 23 : 36) : 14; L.more.style.transform = `translateX(${L.moreX.toFixed(1)}px)`;
        });
        const [wide, thin] = [90, 33]; const mid = (o) => (X(o.from) + X(o.to)) / 2;
        const heads = (w) => TL.seats(bands.map((o, i) => ({ x: mid(o), w: w[i], lim: w[i] / 2 - 9 })), { gap: 2, lo: 2 - nameW, hi: total - 1 });
        const full = heads(bands.map(() => wide)); const names = full.every((x) => x != null) ? full : heads(full.map((x) => (x == null ? thin : wide)));
        const side = pos.ball / 2 + 8; // 帯は、中の丸より、少し広く
        bands.forEach((o, i) => {
          const [x1, x2] = [X(o.from) - side, X(o.to) + side];
          o.el.style.transform = `translateX(${x1.toFixed(1)}px)`; o.el.style.width = (x2 - x1).toFixed(1) + 'px';
          o.el.classList.toggle('short', full[i] == null); o.label.hidden = names[i] == null;
          o.label.style.marginLeft = names[i] == null ? '' : (names[i] - mid(o)).toFixed(1) + 'px';
          o.mini.style.left = part(X(o.from)); o.mini.style.width = `${(((X(o.to) - X(o.from)) / total) * 100).toFixed(2)}%`;
        });
        layHops(); layBase(); layRules(true); layThen();
        return fresh;
      };
      const layThen = () => { const o = cur(); if (o) lanes.forEach((L) => { L.then.style.transform = `translateX(${(xOf(o) - 1).toFixed(1)}px)`; }); };
      /** 全体の図の枠と、目もりを、いま見えている所に合わせる */
      const follow = () => { if (max) view.style.transform = `translateX(${((wrap.scrollLeft / max) * span).toFixed(1)}px)`; if (pos) layRules(); };
      const measure = () => {
        max = wrap.scrollWidth - wrap.clientWidth; if (max <= 4) max = 0;
        el.classList.toggle('fits', !max);
        el.classList.toggle('none', !dots.length); // まだ出来事がないときは、大きさのボタンは出さない
        const w = Math.max(16, ((wrap.clientWidth - nameW) / Math.max(1, total)) * mini.clientWidth); // 出来事がとても多くても、つかめる幅を残す
        span = mini.clientWidth - w;
        view.style.width = w.toFixed(1) + 'px';
        const least = Math.min(...lanes.flatMap((L) => L.shown.map((o, i) => (i ? o.x - L.shown[i - 1].x : Infinity))));
        mini.classList.toggle('dense', (least * mini.clientWidth) / Math.max(1, total) < 10); // 多くて点が重なるときは、点を小さくする
        follow();
      };

      // ── 大きさ ──
      /** 表の左の端から x px の所が、いつか（大きさを変えても、同じ所を見つけられるように。TL.placeAt） */
      const timeAt = (x) => TL.placeAt(ax, pos, wrap.scrollLeft + x - nameW - K.left);
      /**
       * 大きさを決める。next … 'fit'（いちばん小さい大きさ）か、標準の何倍か、{ u: 1年の長さ }、{ z: 倍率 }。標準の大きさは、TL.scales が決める
       * hold … 画面の上で動かさない所 { x: 表の左の端から何 px か, t: そこに置いておく出来事 か at: そこに置いておく所（timeAt） }（無ければ、まん中）
       */
      const resize = (next, hold) => {
        const was = z; const form = formOf();
        const x = hold ? hold.x : (wrap.clientWidth + nameW) / 2;
        const at = hold ? hold.at : was ? timeAt(x) : null;
        if (!K || K.id !== form.id) {
          const css = getComputedStyle(wrap); const px = (name, or) => parseFloat(css.getPropertyValue(name)) || or;
          K = Object.assign(form, { rule: px('--rule', 12), axis: px('--axis', 46), chip: px('--chip', 18), font: css.fontFamily }); sc = null; worn = null;
        }
        const n = wrap.querySelector('.tlb-name'); if (n && n.offsetWidth) nameW = n.offsetWidth;
        // 横画面では、内容の欄が右に出ても、大きさは変えない（表の幅ではなく、枠の幅で決める）。標準の大きさは、縦のときと同じ（同じ長さのまま、見える所だけが広くなる）
        const low0 = NS.Shape.low(); const spare = nameW + K.left + K.right; const room = (low0 ? el.clientWidth : wrap.clientWidth) - spare; const base = low0 ? Math.min(window.screen.width, window.screen.height) - spare : 0;
        if (!sc || sc.room !== room || sc.base !== base) sc = Object.assign(TL.scales(ax, { unit: K.unit, wide: K.wide, ball: K.ball, room, base }), { room, base });
        const { low, high, std } = sc;
        z = next === 'fit' ? low : Math.min(high, Math.max(low, next && next.u ? next.u / sc.year : next && next.z ? next.z : std * (next > 0 ? next : 1)));
        size = next === 'fit' ? 'fit' : z > std * 1.001 ? { u: z * sc.year } : z / std;
        pos = sc.lay(z);
        total = Math.max(K.left + pos.end + K.right, wrap.clientWidth - nameW);
        const fresh = draw(); const o = hold && itemOf(hold.t);
        if (o) wrap.scrollLeft = o.x - (x - nameW); else if (at && (was || hold)) wrap.scrollLeft = K.left + TL.pxOf(ax, pos, at) - (x - nameW);
        measure(); if (fresh && was) mark(); // まとまった・1日ずつになった・元に戻ったときは、内容の欄も書き直す
        const dim = (b, on) => b.setAttribute('aria-disabled', String(on));
        const least = z <= low * 1.001; // 「最小」：いま、いちばん小さければ、押した形。もう一度押すと、前の大きさへ
        const say = 'いちばん小さくする' + (sc.fit ? '（全体が入る大きさ）' : ''); minBtn.title = say; minBtn.setAttribute('aria-label', say);
        dim(outBtn, least); dim(inBtn, z >= high * 0.999); minBtn.setAttribute('aria-pressed', String(least)); pressMax();
        stdBtn.setAttribute('aria-pressed', String(Math.abs(z / std - 1) < 0.002)); // 「標準」：いま、標準の大きさなら、押した形
        wrap.dataset.zoom = (z / std).toFixed(3);
      };
      /** ボタンとキーで大きさを変えるときに、画面の上で動かさない所：最後に内容を出した丸が見えていれば、その丸（端にあるときは、少し内側へ寄せる）。見えていなければ、まん中 */
      const stay = () => {
        const o = cur(); const x = o ? nameW + xOf(o) - wrap.scrollLeft : -1;
        if (x < nameW - 1 || x > wrap.clientWidth + 1) return undefined;
        const side = Math.min(72, (wrap.clientWidth - nameW) / 4); const at = Math.min(wrap.clientWidth - side, Math.max(nameW + side, x));
        return last.day ? { x: at, at: timeAt(x) } : { x: at, t: last.t || o.list[0].t };
      };
      /** 1つ大きく（1）・小さく（-1）。標準より大きくするときは、1年・1か月・1週間・1日が見やすい長さになる所まで、ひと息に。広げた先が、何もない所にならないように、近い出来事を動かさない */
      const zoomBy = (dir) => { resize({ z: sc.next(z, dir) }, stay() || (dir > 0 && z >= sc.std * 0.999 ? anchor() : undefined)); seen(); };
      /** 1日が丸1つになる大きさにする。t … その出来事を、左のほうに見せる（なければ、最後に内容を出した出来事か、まん中に近い出来事を、まん中に） */
      const toDays = (t) => {
        const hold = stay(); const near = anchor(); const at = t || (hold && (hold.t || beside(day).find(Boolean))) || (near && near.t); if (!at) return;
        const wide = wrap.clientWidth - nameW;
        resize({ z: sc.dayZoom(spot(at).r) }, { x: nameW + (t ? Math.min(90, wide / 4) : wide / 2), t: at }); mark(); seen();
      };
      show();
      // 指2本で、広げたり縮めたり（1本の指は、これまでどおり、横に動かす）。指と指のまん中にある時期が、指について動く
      let pinch = null;
      const spread = (ev) => { const [q, r] = ev.touches; return { d: Math.max(30, Math.hypot(q.clientX - r.clientX, q.clientY - r.clientY)), x: (q.clientX + r.clientX) / 2 - wrap.getBoundingClientRect().left }; };
      wrap.addEventListener('touchstart', (ev) => {
        if (ev.touches.length !== 2) return;
        ev.preventDefault(); // 画面そのものを拡大しない
        const s = spread(ev);
        pinch = { d: s.d, z, at: timeAt(s.x), now: s, frame: 0 };
      }, { passive: false });
      wrap.addEventListener('touchmove', (ev) => {
        if (!pinch || ev.touches.length !== 2) return;
        if (ev.cancelable) ev.preventDefault();
        const q = pinch; q.now = spread(ev);
        if (!q.frame) q.frame = requestAnimationFrame(() => { q.frame = 0; resize({ z: (q.z * q.now.d) / q.d }, { x: q.now.x, at: q.at }); });
      }, { passive: false });
      ['touchend', 'touchcancel'].forEach((n) => wrap.addEventListener(n, (ev) => { if (pinch && ev.touches.length < 2) { pinch = null; setTimeout(seen, 50); } }));
      // パソコンでは、Ctrl（⌘）を押しながらホイール（タッチパッドの指2本も、これで届く）。表を選んでいるときは、＋ − 0 のキーでも
      let keepLater = 0;
      wrap.addEventListener('wheel', (ev) => {
        if (!(ev.ctrlKey || ev.metaKey)) return;
        ev.preventDefault();
        const d = Math.max(-25, Math.min(25, ev.deltaY * (ev.deltaMode ? 20 : 1))); const x = ev.clientX - wrap.getBoundingClientRect().left;
        resize({ z: z * Math.exp(-d * 0.009) }, { x, at: timeAt(x) });
        clearTimeout(keepLater); keepLater = setTimeout(seen, 300);
      }, { passive: false });
      wrap.addEventListener('keydown', (ev) => {
        if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
        const dir = { ArrowLeft: -1, ArrowRight: 1 }[ev.key]; const o = dir && ev.target.item;
        if (o) { // 丸を選んでいるときは、← → で、となりの丸へ
          const L = lanes[o.r]; const all = L.shown.concat(L.days).sort((q, r) => xOf(q) - xOf(r)); const to = all[all.indexOf(o) + dir]; if (!to) return;
          ev.preventDefault(); bring(to); layRules(); (to.k == null ? to.card : blanks.get(dayKey(to)).firstChild).focus({ preventScroll: true }); return;
        }
        if (ev.target !== wrap) return;
        if (ev.key === '+' || ev.key === '=') zoomBy(1); else if (ev.key === '-') zoomBy(-1); else if (ev.key === '0') { resize(1, stay()); seen(); } else return; // 0 … 標準の大きさ
        ev.preventDefault();
      });
      // 全体の図：枠の外を押すと、そこが真ん中に来る。枠をつかんだら、つかんだ所のまま動かす（指でも押しやすいように、下の「古い → 新しい」の所も、図と同じに使える）
      let grab = null;
      const drag = (ev) => { wrap.scrollLeft = ((ev.clientX - grab - mini.getBoundingClientRect().left) / span) * max; };
      nav.addEventListener('pointerdown', (ev) => {
        if (ev.button || !max) return;
        const v = view.getBoundingClientRect();
        grab = ev.clientX >= v.left && ev.clientX <= v.right ? ev.clientX - v.left : v.width / 2;
        try { nav.setPointerCapture(ev.pointerId); } catch (e) { /* なし */ }
        ev.preventDefault(); drag(ev);
      });
      nav.addEventListener('pointermove', (ev) => { if (grab != null) drag(ev); });
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => nav.addEventListener(n, () => { grab = null; }));
      let seenW = 0; // 幅が変わったとき（向きを変えた・窓を広げた）は、大きさも決め直す
      if (window.ResizeObserver) { const watch = new ResizeObserver(() => { const w = wrap.clientWidth; if (w && w !== seenW) { const first = !seenW; seenW = w; if (!first) { requestAnimationFrame(() => resize(size)); return; } } measure(); }); [wrap, mini].forEach((e) => watch.observe(e)); } // mini … 横画面では、「縦に戻す」が出ると、全体の図だけが狭くなる
      wrap.addEventListener('scroll', follow, { passive: true });
      // 表が画面に置かれてから、さっき見ていた所へ（置く前は動かせない）
      const again = (first) => { K.id = ''; sized.clear(); if (first) z = 0; resize(size); }; // 字や余白の大きさから、読み直す（first … はじめて置くとき。まだ、見ていた所を守らなくてよい）
      if (document.fonts) document.fonts.addEventListener('loadingdone', function done() { if (alive() && wrap.isConnected) again(false); else document.fonts.removeEventListener('loadingdone', done); }); // 書体が届いたら、字の幅を測り直す
      requestAnimationFrame(() => {
        again(true); mark();
        // はじめて開いたとき：「物語の今」（なければ、いちばん前の出来事）を、まん中に
        const o = itemOf(p.timeline.find((t) => t.now) || a.order[0]);
        if (tlSeen.id === p.id) wrap.scrollLeft = tlSeen.left; else if (o) wrap.scrollLeft = o.x - (wrap.clientWidth - nameW) / 2;
        wrap.addEventListener('scroll', seen, { passive: true });
      });
      /** 出来事の丸が見える所まで横に動かして、内容を出し、そこへ戻る（ダイアログを閉じたあとなど）。書かずに閉じたときは、押した日に戻る */
      const reveal = (t) => {
        if (spot(t)) { pick(t, { focus: true }); return; }
        const d = worn.days.find((q) => dayKey(q) === wrote); wrote = '';
        if (d) { day = d; last = { day: true }; bring(d); layRules(); mark(); const e = blanks.get(dayKey(d)); if (e) e.firstChild.focus({ preventScroll: true }); } else wrap.focus({ preventScroll: true });
      };
      return { el, reveal, backBtn };
    }

    /** 段の表の、内容を出す所。丸を押すと、ここに札が出て、もう一度押すまで残る：出来事の内容・まとまった丸の中の一覧・まだ書いていない日。いくつもあれば、古い順に並べる */
    function cardsPanel() {
      let act = null; let a = null;
      const panel = h('div', { class: 'tlb-cards', id: 'tlb-cards', role: 'region', 'aria-label': '押した丸の内容' });
      const line = (label, ...what) => h('p', { class: 'tlb-fact' }, h('span', { class: 'tlb-fact-name' }, label), h('span', null, ...what));
      const now = (text) => h('b', { class: 'tlb-now' }, text);
      /** data-do … 書き直したあとも、同じボタンを選んだままにするための目印 */
      const does = (name, b) => { b.setAttribute('data-do', name); return b; };
      /** 出来事の、くわしい内容（時期と題のほか） */
      const facts = ({ t, bad, text }) => {
        const then = thenOf(a, t); const same = [].concat(...then.map((q) => q.mates)); const others = then.filter((q) => q.text);
        const ages = h('div', { class: 'tl-ages small' }); fillAges(ages, t, a); const where = t.place && entryName(p, t.place);
        return [
          t.desc ? h('p', { class: 'tlb-panel-desc' }, t.desc) : null,
          text && text !== t.when ? line('いつ', `前の出来事から${text}`) : null,
          where ? line('場所', where) : null,
          ages.childNodes.length ? ages : null,
          same.length ? line('同じ時期', same.map((m) => does('mate-' + m.t.id, h('button', { type: 'button', class: 'tlb-mate tone-' + tones[m.r], title: '内容を出す', onclick: () => act.pick(m.t) }, icon('link', 13), mateText(m))))) : null,
          others.length ? line('このとき', others.map((q) => `「${TL.rowName(rows, q.r)}」は、${q.text}`).join('／')) : null,
          ...bad.map((s) => h('p', { class: 'tlb-bad' }, icon('alert', 14), s)),
        ];
      };
      /** 種類のボタン（押すと、選べる） */
      const kindBtn = (t) => { const k = TL.kindOf(kinds, t); return does('kind-' + t.id, h('button', { type: 'button', class: 'tlb-kind', title: '種類（丸の色と形）を変える', 'aria-label': `種類：${TL.kindName(k)}。押すと、変えられます`, 'aria-haspopup': 'menu', onclick: (ev) => kindMenu(t, ev.currentTarget) }, kindMark(k), h('span', null, TL.kindName(k)), icon('chevron', 12))); };
      const editBtn = (t) => does('edit-' + t.id, btn('書き直す', { icon: 'pen', small: true, ghost: true, class: 'tlb-edit', title: 'この出来事を書き直す', onClick: () => eventDialog(t) }));
      const when = ({ t }) => (t.now || t.when ? h('p', { class: 'tlb-panel-when' }, t.when ? h('strong', null, t.when) : null, t.now ? now('物語の今') : null) : null);
      const title = (t) => h('p', { class: 'tlb-panel-title' + (t.title ? '' : ' muted') }, t.title || '（名前なし）');
      const event = (o) => [title(o.t), ...facts(o)];
      /** まとまった丸の、中の一覧。1つずつ、その場で開け閉めできる */
      const bunch = (c, { words, list }) => [
        h('p', { class: 'tlb-hint' }, `${words}の丸に、出来事が${list.length}件あります。押すと、内容が出ます。`),
        h('ol', { class: 'tlb-inside' }, list.map((o) => h('li', { class: o.on ? 'is-open' : '' },
          does('flip-' + o.t.id, h('button', { type: 'button', class: 'tlb-each', 'aria-expanded': String(o.on), onclick: () => act.flip(o.t) }, kindMark(TL.kindOf(kinds, o.t)), h('span', { class: 'tlb-each-day' }, o.day), o.t.now ? now('今') : null, h('span', { class: 'tlb-each-title' + (o.t.title ? '' : ' muted') }, o.t.title || '（名前なし）'), icon('chevron', 14))),
          o.on ? h('div', { class: 'tlb-each-body' }, o.t.when && !o.t.when.endsWith(o.day) ? when(o) : null, ...facts(o), foot(o.t)) : null))),
        h('div', { class: 'row' }, does('days', btn('1日ずつの丸で見る', { icon: 'expand', small: true, class: 'tlb-spread', onClick: () => act.days(c) }))),
      ];
      /** まだ書いていない日 */
      const blank = ({ when, about }) => [
        when && about ? h('p', { class: 'tlb-hint' }, about) : null,
        h('p', { class: 'tlb-panel-title muted' }, 'まだ何も書いていません'),
        h('div', { class: 'row' }, does('write', btn('この日に書く', { icon: 'pen', primary: true, class: 'tlb-write', onClick: () => act.write() }))),
      ];
      /** 札の下の道具。only … 札が1つだけのとき（前・次の出来事へ替えられる） */
      const foot = (t, only) => h('div', { class: 'tlb-foot' + (only ? ' is-only' : '') }, kindBtn(t), h('span', { class: 'tlb-foot-btns' },
        only ? [[-1, 'left', '前の出来事'], [1, 'right', '次の出来事']].map(([dir, ic, text]) => { const b = does('step' + dir, btn('', { icon: ic, small: true, ghost: true, title: text, onClick: () => act.step(t, dir) })); b.disabled = !act.near(t, dir); return b; }) : null, editBtn(t)));
      const card = (c, only) => {
        const strong = (text) => h('p', { class: 'tlb-panel-when' }, h('strong', null, text));
        const mark = TL.markOf(rows[c.r]); const name = TL.rowName(rows, c.r);
        return h('section', { class: 'tlb-panel tone-' + c.tone + (c.last ? ' is-last' : ''), id: c.id, 'aria-label': c.day ? '選んだ日' : c.G ? 'まとまった丸の中' : `「${eventName(c.t)}」の内容` },
          h('div', { class: 'tlb-panel-top' },
            does('find', h('button', { type: 'button', class: 'tlb-panel-row', title: 'この丸を年表で見る', 'aria-label': `${c.no ? c.no + '番。' : ''}${name}。押すと、この丸を年表で見せます`, onclick: () => act.find(c) }, c.no ? h('b', { class: 'tlb-num' }, String(c.no)) : null, mark ? icon(mark, 15) : h('i', { class: 'tl-mark' }), h('span', null, name))),
            c.day ? strong(c.blank.when || c.blank.about) : c.G ? strong(c.bunch.range) : when(c.event), does('close', btn('', { icon: 'x', small: true, ghost: true, class: 'tlb-close', title: 'しまう', onClick: () => act.close(c) }))),
          h('div', { class: 'tlb-panel-body' }, c.day ? blank(c.blank) : c.G ? bunch(c, c.bunch) : event(c.event)),
          c.t ? foot(c.t, only) : null);
      };
      const fill = (list, now) => {
        ({ act, a } = now);
        const at = document.activeElement; const had = panel.contains(at) && at.closest('[data-do]'); const was = had && [had.closest('.tlb-panel'), had.getAttribute('data-do')];
        clear(panel); panel.classList.toggle('is-hint', !list.length);
        UI.append(panel, !list.length ? [h('p', { class: 'tlb-hint' }, inRows && p.timeline.length ? ['丸を押すと、', h('span', { class: 'tlb-here' }, 'ここに'), h('span', { class: 'tlb-right' }, '右に'), '内容が出ます。もう一度押すまで、出たままなので、いくつも並べて見られます。'] : null)]
          : [list.length > 1 ? h('div', { class: 'tlb-cards-top' }, h('span', null, `${list.length}つ出しています`), does('shut', btn('全部しまう', { icon: 'x', small: true, ghost: true, onClick: () => act.shut() }))) : null, ...list.map((c) => card(c, list.length === 1))]);
        if (!was) return;
        const mine = was[0] && document.getElementById(was[0].id); const b = (mine || panel).querySelector(`[data-do="${was[1]}"]`); if (b) b.focus({ preventScroll: true });
      };
      return { panel, fill };
    }
    let board = null;

    // ── 画面の向き ──
    // 横に長い表なので、横画面のほうが、いちどに多くの時期が見える。端末の自動回転を切っていても、ボタンで横にできるようにする（js/shape.js）
    const turnBtn = btn('横画面', { icon: 'turn', small: true, ghost: true, class: 'tl-turn', title: '年表を横画面で見ます（端末の自動回転を切っていても、横になります）', onClick: async () => {
      if (!(await NS.Shape.turn('landscape')) && alive()) toast('この端末ではボタンで横にできませんでした。端末の「自動回転」を入れて、横にしてください');
    } });
    turnBtn.setAttribute('aria-label', NS.UI.tf('横画面で見る'));
    /** 横画面にした・戻したとき：横画面では、表が画面いっぱいに見える所まで送る。戻したら、いちばん上から見せる */
    function watchShape() {
      if (tlLeave) tlLeave(true);
      const low = window.matchMedia(NS.Shape.LOW);
      const label = () => { turnBtn.hidden = !NS.Shape.canTurn(); if (board) board.backBtn.hidden = !(NS.Shape.chosen === 'landscape' && NS.Shape.held); };
      const turned = () => requestAnimationFrame(() => { if (alive() && board && box.isConnected) S.view.scrollTop += low.matches ? board.el.getBoundingClientRect().top - S.view.getBoundingClientRect().top : -S.view.scrollTop; });
      const off = NS.Shape.onChange(label);
      low.addEventListener('change', turned);
      label();
      tlLeave = (stay) => { off(); low.removeEventListener('change', turned); tlLeave = null; if (!stay) NS.Shape.release(); }; // stay … 描き直すだけ。向きはそのまま
    }

    /** 出来事を足す。段の表では、書く画面を開く */
    function addEvent(rowId, mate) {
      const t = { id: UI.uid('t'), when: '', title: '', desc: '' };
      if (!inRows) { p.timeline.push(t); touch(); show(); renderTabs(); return; }
      t.row = rowId || (rows.find((r) => r.id === lastRow) || rows[0]).id;
      lastRow = t.row;
      p.timeline.push(t); p.timeline = TL.place(p.timeline, t, rows, book(), mate);
      const linked = mate && TL.link(p.timeline, t, mate, rows, book(), UI.uid('ts'));
      if (linked) setOrder(linked.list); else tidy();
      touch(); show(); renderTabs();
      if (board) eventDialog(t, true);
      else { const at = box.querySelectorAll('.tl-when')[p.timeline.indexOf(t)]; if (at) at.focus(); }
    }

    /** 1日ずつの丸の、まだ書いていない日に、出来事を足す。prev・next … その段の、すぐ前・すぐ次の出来事（なければ null）、when … 時期の書き方（「2026年4月10日」「翌日」） */
    function addOn(row, prev, next, when) {
      const t = { id: UI.uid('t'), when, title: '', desc: '', row: row.id }; lastRow = row.id;
      p.timeline.splice(prev ? p.timeline.indexOf(prev) + 1 : p.timeline.indexOf(next), 0, t);
      // すぐあとの「3日後」は、足した出来事から数えることになるので、同じ日のままになるように書き直す（「2日後」）。足した出来事の時期を変えたら、数え直す
      const was = next && next.when; let now = was;
      const recount = () => {
        if (!was || next.when !== now) return ''; // 書き直したあとに、本人が書き換えていたら、触らない
        next.when = now = was; const a = TL.arrange(p.timeline, rows, book()); const r = TL.rowIndex(rows, t); const lane = a.order.filter((x) => TL.rowIndex(rows, x) === r); const i = lane.indexOf(t); if (i < 0 || lane[i + 1] !== next) return '';
        const ax = TL.axis(a, rows); const o = ax.seq[r][i]; const sp = ax.own[r]; const to = o.sure === 2 ? TL.shiftLater(was, Math.round(o.d)) : null;
        // 「数日後」「1か月後」のような、日の数がはっきりしない書き方は、書き直せない。目に見えて動くとき（その長さの1割以上）は、知らせる
        if (!to && TL.laterText(was) && o.d >= (TL.laterBy(was, sp) * sp.len) / 10) return `すぐあとの「${eventName(next)}」（${was}）は、この出来事から数えることになります。ちがうときは、あとで時期を直してください`;
        if (!to || to === was) return '';
        next.when = now = to; return `すぐあとの「${eventName(next)}」の時期を、「${was}」から「${to}」に書き直しました（同じ日のままです）`;
      };
      const said = recount(); tidy(); touch(); show(); renderTabs();
      eventDialog(t, true, { when, said, recount, undo: () => { if (was && next.when === now) next.when = was; } });
    }

    /** 出来事を書く画面（書いたものは、そのまま保存される）。on … 書いていない日に足したとき { when: 書き入れてある時期, said: 知らせること, recount: 時期を変えたときに、すぐあとの出来事を数え直す, undo: 書かずに閉じたときに、戻すこと } */
    function eventDialog(t, isNew, on) {
      const body = h('div', { class: 'stack tl-dlg' });
      const say = h('p', { class: 'small tl-say', role: 'status' });
      const ages = h('div', { class: 'tl-ages small' });
      const mateBox = h('div', { class: 'field tl-mates-box' });
      const orderText = h('p', { class: 'small muted' });
      let next = null; // 閉じたあとに続けて開く、足した出来事
      let kindsRow = null; // 種類を選ぶボタンの並び
      const tell = (msg, bad) => { say.textContent = msg || ''; say.classList.toggle('error-text', !!bad); };
      const chips = h('div', { class: 'chips', role: 'group', 'aria-label': '段' });
      const drawChips = () => {
        clear(chips);
        rows.forEach((r, k) => {
          const on = TL.rowIndex(rows, t) === k;
          chips.appendChild(h('button', { type: 'button', class: 'chip tl-chip tone-' + tones[k] + (on ? ' active' : ''), 'aria-pressed': String(on), autofocus: on && !isNew, onclick: () => {
            if (TL.rowIndex(rows, t) === k) return;
            t.row = r.id; lastRow = r.id; settle(t); update(`「${TL.rowName(rows, k)}」の段へ移しました`); drawChips(); kindsRow.draw(); chips.children[k].focus();
          } }, h('i', { class: 'tl-mark' }), TL.rowName(rows, k)));
        });
      };
      /** 書き換えたあと：並べ直して、後ろの表とこの画面の案内を描き直す */
      const update = (msg, bad) => { tidy(); touch(); show(); renderTabs(); tell(msg, bad); drawInfo(); };
      const drawInfo = () => {
        const a = TL.arrange(p.timeline, rows, book());
        fillAges(ages, t, a);
        const at = TL.periodOf(a, t);
        const mine = TL.rowIndex(rows, t);
        // 順番
        const near = (d) => { const q = a.periods[at + d]; return q ? '「' + eventName((q.items.find((m) => m.r === mine) || q.items[0]).t) + '」' : ''; };
        const prev = near(-1); const nxt = near(1);
        orderText.textContent = prev && nxt ? `いまは、${prev}のあと、${nxt}の前です。` : prev ? `いまは、${prev}のあと、いちばん後ろです。` : nxt ? `いまは、いちばん前です。次は${nxt}。` : 'ほかの出来事は、まだありません。';
        // 同じ時期
        clear(mateBox);
        const mates = matesOf(a, t);
        let crossed = null; // 「同じ時期」にしてあるのに、順番が入れ違っていて、そろっていない相手
        mateBox.appendChild(h('span', { class: 'field-label' }, '同じ時期の出来事'));
        rows.forEach((r, k) => {
          if (k === mine) return;
          const name = TL.rowName(rows, k);
          const others = a.order.filter((x) => TL.rowIndex(rows, x) === k);
          const linked = t.sync ? others.find((x) => x.sync === t.sync) : null;
          const on = mates.some((m) => m.r === k);
          if (linked && !on) crossed = linked;
          const sel = others.length ? h('select', { class: 'input', 'data-row': k, 'aria-label': `「${name}」の、同じ時期の出来事`, onchange: (ev) => {
            const mate = ev.target.value === '' ? null : others[+ev.target.value];
            const res = TL.link(p.timeline, t, mate, rows, book(), UI.uid('ts'), k);
            if (!res) update(`「${eventName(mate)}」とは、順番が入れ違うので、そろえられません。先に「前へ」「後ろへ」で順番を直してください`, true);
            else {
              setOrder(res.list);
              const still = !mate && matesOf(TL.arrange(p.timeline, rows, book()), t).some((m) => m.r === k);
              update(mate ? `「${eventName(mate)}」と同じ時期にしました${res.moved ? '（順番も合わせました）' : ''}` : `「同じ時期」を外しました${still ? '。時期の書き方が同じなので、そろったままです' : ''}`);
            }
            const again = mateBox.querySelector(`select[data-row="${k}"]`); if (again) again.focus();
          } },
          h('option', { value: '' }, linked ? '（同じ時期にしない）' : '（選んでいない）'),
          others.map((x, i) => h('option', { value: String(i), selected: x === linked }, [x.when, eventName(x)].filter((v, n, all) => v && all.indexOf(v) === n).join('　')))) : null;
          mateBox.appendChild(h('div', { class: 'tl-mate' }, h('span', { class: 'tl-mate-row' }, h('i', { class: 'tl-mark tone-' + tones[k] }), name), sel || h('span', { class: 'small muted' }, 'まだ出来事がありません')));
          const then = on ? '' : thenOn(a.here(k, a.periods[at]));
          if (then) mateBox.appendChild(h('p', { class: 'small tl-then' }, `このとき、「${name}」では：${then}`));
          if (!on) mateBox.appendChild(h('div', null, btn(`「${name}」に、同じ時期の出来事を足す`, { icon: 'plus', small: true, onClick: () => { next = () => addEvent(r.id, t); close(); } })));
        });
        mateBox.appendChild(h('span', { class: 'field-hint' + (crossed ? ' error-text' : '') }, crossed
          ? `「${eventName(crossed)}」とは、順番が入れ違っていて、そろっていません。「前へ」「後ろへ」で順番を直してください。`
          : mates.length ? `いま、${mates.map(mateText).join('・')}と、縦にそろっています。`
            : '選んだ出来事と、縦にそろえます。暦が違っていても、かまいません。時期の書き方が同じ（どちらも「王国暦312年 春」など）なら、選ばなくてもそろいます。'));
      };
      const when = textInput(t.when, (v) => { t.when = v; touch(); }, { placeholder: '例：王国暦312年 春／2026年4月／第3話の三日後' });
      // 時期を書き終えたら、年の順の所へ動かす（年が読めないときは、動かさない）
      // （すぐに描き直すと、欄の下の高さが変わり、続けて押したボタンからずれることがあるため、1つ後の処理にする）
      when.addEventListener('change', () => setTimeout(() => {
        if (!p.timeline.includes(t)) return;
        const moved = settle(t, isNew); const said = on ? on.recount() : '';
        update(said || (moved && !isNew ? '時期の順の所へ動かしました' : ''));
      }, 0));
      const title = textInput(t.title, (v) => { t.title = v; touch(); }, { placeholder: '例：星降りの夜', autofocus: !!on && !!on.when }); // 時期が書き入れてあれば、出来事から書く
      const desc = textInput(t.desc, (v) => { t.desc = v; touch(); }, { textarea: true, rows: 3, placeholder: '詳細・関係する人物など' });
      const go = (dir) => { const why = shift(t, dir); update(why || (dir < 0 ? '1つ前へ動かしました' : '1つ後ろへ動かしました'), !!why); };
      UI.append(body, [
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, '段'), chips),
        UI.field('時期', when), UI.field('出来事', title), UI.field('詳細', desc),
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, '種類'), kindsRow = kindChips(t, () => update(''))),
        places.length ? UI.field('場所', placeSelect(t)) : null,
        ages,
        mateBox,
        h('div', { class: 'field' }, h('span', { class: 'field-label' }, '順番'),
          h('div', { class: 'row wrap' }, btn('前へ', { icon: 'left', small: true, onClick: () => go(-1) }), btn('後ろへ', { icon: 'right', small: true, onClick: () => go(1) })), orderText),
        h('div', { class: 'field' },
          h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!t.now, onchange: (ev) => { setNow(t, ev.target.checked); show(); drawInfo(); } }), h('span', null, 'この出来事を「物語の今」にする')),
          h('span', { class: 'field-hint' }, '人物の設定の年齢を、この時の年齢として数えます。')),
        say,
        h('p', { class: 'small muted' }, '書いたものはそのまま保存されます。'),
      ]);
      lastRow = rows[TL.rowIndex(rows, t)].id;
      drawChips(); drawInfo(); if (on) tell(on.said);
      const close = closeDialog = UI.modal({
        title: isNew ? '出来事を足す' : '出来事を書き直す', body,
        onClose: () => {
          closeDialog = null;
          // 足したまま何も書かなかった出来事は、残さない
          const empty = isNew && ![t.when === (on && on.when) ? '' : t.when, t.title, t.desc].some((v) => String(v || '').trim()) && !t.place;
          if (empty) { const i = p.timeline.indexOf(t); if (i >= 0) p.timeline.splice(i, 1); if (on) on.undo(); touch(); renderTabs(); }
          if (!alive() || !board) return;
          show();
          setTimeout(() => { if (next) next(); else if (board && !document.querySelector('.modal-overlay')) board.reveal(t); }, 0);
        },
        actions: [
          isNew ? null : { label: 'この出来事を削除', danger: true, ghost: true, onClick: () => remove(t) },
          { label: '閉じる', primary: true },
        ].filter(Boolean),
      });
    }

    const setCal = (cal) => { if (cal) p.timelineCal = cal; else delete p.timelineCal; }; // 段に分けていない年表の、月日
    /** 段の変更を入れる（元に戻せる） */
    function applyRows(newRows, rowFor, msg) {
      const was = { rows: p.timelineRows, old: p.timelineRowsOld, cal: p.timelineCal, order: p.timeline.slice(), row: new Map(p.timeline.map((t) => [t, t.row])) };
      p.timeline.forEach((t) => { const id = rowFor(t); if (id) t.row = id; });
      p.timelineRows = newRows;
      p.timelineRowsOld = newRows.length ? [] : rows; // やめても、段の名前と、どの段の出来事だったかは残しておく
      if (!newRows.length) { // 1本に戻すと、月日の決まりも1つ。出来事のある段が、どれも同じ決まりなら、それを使う。違えば、おまかせ
        const used = rows.filter((r, k) => p.timeline.some((t) => TL.rowIndex(rows, t) === k)); const same = new Set(used.map((r) => JSON.stringify(TL.calOf(r))));
        setCal(same.size === 1 ? used[0].cal : null);
      } else if (!rows.length) setCal(null); // 分けたら、月日は段ごとに決める（前に決めたことは、いまある出来事の段が引きつぐ。下の rowsDialog）
      if (newRows.length) setOrder(TL.arrange(p.timeline, newRows, calendarBook(p, newRows)).order);
      touch();
      if (alive()) renderDetail();
      undoToast(msg, () => {
        const pane = document.querySelector('.tl-pane'); if (pane && pane.closeDialog) pane.closeDialog(); // 書く画面を開いたまま戻したら、先に閉じる
        p.timelineRows = was.rows; p.timelineRowsOld = was.old; setCal(was.cal);
        was.row.forEach((id, t) => { if (id == null) delete t.row; else t.row = id; });
        p.timeline = TL.restoreOrder(was.order, p.timeline);
        touch();
        if (alive()) renderDetail();
      });
    }
    /** ダイアログを閉じたあと：押したボタンが画面ごと入れ替わっていたら、新しい画面の表（か、分けるボタン）へ */
    const backToPane = () => setTimeout(() => {
      if (!alive() || (document.activeElement && document.activeElement !== document.body)) return;
      const el = S.detail.querySelector('.tlb, .tl-tools .btn, .tl-split .btn'); if (el) el.focus({ preventScroll: true });
    }, 0);

    /** 時間の進み方（世界によって、時間の速さが違うとき）を決める画面。「保存」を押すまでは変えない */
    function paceDialog(focusAt) {
      const now = TL.rebase(rows); const b = TL.baseRow(now); // b … もとになる段（この段と比べて決める）
      const a = TL.arrange(p.timeline, rows, book());
      const nameOf = (k) => `「${TL.rowName(rows, k)}」`;
      const lost = (k) => { const q = a.apart.find((o) => o.r === k || o.r === b); return !!q || !a.periods.some((o) => o.same && [b, k].every((r) => o.items.some((m) => m.r === r))); };
      const num = (v) => { const n = Number(String(v).normalize('NFKC').replace(/,/g, '').trim()); return n > 0 && n <= 1000000 ? n : 0; }; // 全角の数字でも読む
      const draft = now.map((r) => { const q = TL.paceOf(r); return Object.assign({ on: !!q }, q ? { base: String(q.base), baseUnit: q.baseUnit, own: String(q.own), ownUnit: q.ownUnit } : { base: '1', baseUnit: 'd', own: '1', ownUnit: 'y' }); });
      const paceFor = (d) => (d.on && num(d.base) && num(d.own) ? { base: num(d.base), baseUnit: d.baseUnit, own: num(d.own), ownUnit: d.ownUnit } : null);
      const boxes = rows.map((_, k) => (k === b ? null : h('div', { class: 'tl-pace tone-' + tones[k], role: 'group', 'aria-label': `${nameOf(k)}の時間の進み方` })));
      const draw = (k) => {
        const d = draft[k]; const box = boxes[k];
        clear(box);
        const say = h('div', { class: 'small tl-say', role: 'status' });
        const tell = () => {
          clear(say); say.classList.remove('error-text');
          const q = paceFor(d);
          if (!q) { say.classList.add('error-text'); say.appendChild(h('p', null, '0より大きく、1000000までの数を入れてください。')); return; }
          const [from, to] = [b, k].map((r) => a.book.main(r)); // 1年の長さは、世界によって違うことがある
          const days = (from.len * q.own * TL.daysIn(to, q.ownUnit)) / (q.base * TL.daysIn(from, q.baseUnit)); // もとの段の1年のあいだに、この段でたつ日数
          say.append(h('p', null, `${nameOf(k)}で${TL.amount(q.own * 10, q.ownUnit)}すごすと、${nameOf(b)}では${TL.amount(q.base * 10, q.baseUnit)}たっています。`),
            h('p', null, `${nameOf(b)}で1年たつと、${nameOf(k)}では${TL.spanText(days / to.len, to)}たっています。`));
        };
        const set = (on) => { d.on = on; draw(k); box.querySelector('[aria-pressed=true]').focus(); };
        const chip = (on, label) => h('button', { type: 'button', class: 'chip' + (d.on === on ? ' active' : ''), 'aria-pressed': String(d.on === on), autofocus: k === (focusAt == null || focusAt === b ? boxes.findIndex(Boolean) : focusAt) && d.on === on, onclick: () => { if (d.on !== on) set(on); } }, label);
        /** 「現代」の [1] [日] */
        const part = (r, n, u, eq) => h('div', { class: 'tl-pace-part' }, eq ? h('b', null, eq) : null, h('span', null, `${nameOf(r)}の`),
          h('input', { type: 'text', inputmode: 'decimal', class: 'input', value: d[n], maxlength: '9', 'aria-label': `${nameOf(r)}の時間の数`, oninput: (ev) => { d[n] = ev.target.value; tell(); } }),
          h('select', { class: 'input', 'aria-label': `${nameOf(r)}の時間の単位`, onchange: (ev) => { d[u] = ev.target.value; tell(); } }, TL.UNITS.map(([id, label]) => h('option', { value: id, selected: d[u] === id }, label))));
        UI.append(box, [h('div', { class: 'tl-pace-name' }, h('i', { class: 'tl-mark' }), TL.rowName(rows, k)),
          h('div', { class: 'chips', role: 'group', 'aria-label': '進み方' }, chip(false, `${nameOf(b)}と同じ速さ`), chip(true, 'ちがう速さ'))]);
        if (!d.on) return;
        const tied = TL.paceFromTies(a, k, b);
        const examples = (tied ? [Object.assign({ tied: true }, tied)] : []).concat([['d', 1, 'y'], ['h', 1, 'y'], ['d', 10, 'd'], ['y', 1, 'd']].map(([baseUnit, own, ownUnit]) => ({ base: 1, baseUnit, own, ownUnit })));
        UI.append(box, [h('div', { class: 'tl-pace-row' }, part(b, 'base', 'baseUnit'), part(k, 'own', 'ownUnit', '＝')),
          h('div', { class: 'field' }, h('span', { class: 'field-hint' }, `例（押すと入ります。左が${nameOf(b)}、右が${nameOf(k)}）`),
            h('div', { class: 'chips' }, examples.map((x) => h('button', { type: 'button', class: 'chip', onclick: () => { Object.assign(d, { base: String(x.base), baseUnit: x.baseUnit, own: String(x.own), ownUnit: x.ownUnit }); draw(k); box.querySelector('.tl-pace-row .input').focus({ preventScroll: true }); } },
              `${x.tied ? 'いまの「同じ時期」から：約' : ''}${TL.amount(x.base, x.baseUnit)}＝${TL.amount(x.own, x.ownUnit)}`)))),
          say,
          lost(k) ? h('p', { class: 'small muted' }, `${nameOf(b)}と${nameOf(k)}で、同じ時期の出来事を1組選ぶと、そこを出発点にして、時間がそろいます。`) : null]);
        tell();
      };
      boxes.forEach((box, k) => { if (box) draw(k); });
      closeDialog = UI.modal({
        title: '時間の進み方',
        onClose: () => { closeDialog = null; backToPane(); },
        body: h('div', { class: 'stack tl-dlg' },
          h('p', { class: 'small' }, `「異世界の1年が、現代の1日」のように、世界によって時間の進み方が違うときに決めます。決めなければ、どの段も同じ速さです。`),
          rows.length > 2 ? h('p', { class: 'small muted' }, `${nameOf(b)}の段をもとにして、ほかの段の速さを決めます。`) : null,
          boxes),
        actions: [
          { label: 'キャンセル', ghost: true },
          { label: '保存', primary: true, onClick: () => {
            const bad = draft.findIndex((d, k) => k !== b && d.on && !paceFor(d));
            if (bad >= 0) { const el = [...boxes[bad].querySelectorAll('.tl-pace-part input')].find((x) => !num(x.value)); if (el) el.focus(); return false; }
            const next = now.map((r, k) => { const o = Object.assign({}, r); const q = k === b ? null : paceFor(draft[k]); if (q && Math.abs(TL.speedOf({ pace: q }) - 1) > 1e-9) o.pace = q; else delete o.pace; return o; });
            if (JSON.stringify(next) !== JSON.stringify(rows)) applyRows(next, () => null, '時間の進み方を変えました');
            return undefined;
          } },
        ],
      });
    }

    const monthsBtn = () => btn('月日を決める', { icon: 'calendar', small: true, ghost: true, class: 'tlb-months', title: 'その世界に月日があるかどうかと、1年の月の数・1か月の日数・月の名前を決めます', onClick: () => monthsDialog() });
    /** おまかせのとき、なぜそう書くのか（js/timeline.js の bookOf の why） */
    const WHY = {
      wrote: '出来事に「4月」のように書いてあるので、月日のある世界とみなしています。', names: '世界観ルールに月の名前があるので、その名前で書きます。',
      earth: '地球と同じとみなして、1月〜12月で書きます。', none: '月が書いていないので、月日のない世界とみなしています。年と「3日後」だけで書きます。',
    };
    /**
     * 月日を決める画面：その世界（段）に月日があるか・1年が何か月で、1か月が何日か・月の名前（js/timeline.js の calOf）。「保存」を押すまでは変えない
     * 段に分けていない年表では、年表ぜんたいで1つ（p.timelineCal）
     */
    function monthsDialog() {
      const lanes = inRows ? rows : [{ id: '', name: '', cal: p.timelineCal }]; const nameOf = (k) => (inRows ? `「${TL.rowName(rows, k)}」` : 'この年表');
      const named = calendarMonths(p); const auto = TL.bookOf(p.timeline, lanes.map((r) => Object.assign({}, r, { cal: null })), named); // named … 世界観ルールの、月の名前
      const st = p.rules.setting && W.isOtherWorld(p.rules.setting) ? p.rules.setting : null; const long = st && st.yearDays !== 365 ? st.yearDays : 0; // 「舞台」で決めてある、1年の日数
      const whole = (v, most) => { const n = Number(String(v).normalize('NFKC').trim()); return Number.isInteger(n) && n >= 1 && n <= most ? n : 0; }; // 全角の数字でも読む
      const cut = (v) => { const a = String(v || '').trim().split(/\s*[、,，]\s*|\s+/); while (a.length && !a[a.length - 1]) a.pop(); return a; }; // 「霜月、、花月」… 2月には、名前がない
      const draft = lanes.map((r, k) => {
        const q = TL.calOf(r); const own = q && q.kind === 'own' ? q : null; const n = own ? own.n : auto.main(k).n; const each = own && Array.isArray(own.days) ? own.days : null;
        return { kind: q ? q.kind : 'auto', n: String(n), days: String(each ? each[0] : own ? own.days : long % n === 0 && long / n >= 1 && long / n <= TL.CAL.days ? long / n : 30), each: each && each.map(String), names: (own ? own.names || [] : named).join('、') };
      });
      /** 書いてあるものを、年表の決まりに：{ cal }。数がおかしければ { bad: 直す欄, say: 知らせること } */
      const read = (d) => {
        if (d.kind !== 'own') return { cal: d.kind === 'auto' ? null : { kind: d.kind } };
        const n = whole(d.n, TL.CAL.months); if (!n) return { bad: 'n', say: `1年の月の数は、1から${TL.CAL.months}までの数を入れてください。` };
        const days = (d.each ? Array.from({ length: n }, (_, m) => (m in d.each ? d.each[m] : d.days)) : [d.days]).map((v) => whole(v, TL.CAL.days)); const m = days.indexOf(0);
        if (m >= 0) return { bad: d.each ? 'm' + m : 'days', say: `${d.each ? `${m + 1}か月目` : '1か月'}の日数は、1から${TL.CAL.days}までの数を入れてください。` };
        const names = cut(d.names); if (names.length > n) return { bad: 'names', say: `月の名前が${names.length}個あり、月の数（${n}）より多くなっています。`, n: names.length <= TL.CAL.months ? names.length : 0 };
        return { cal: TL.calOf({ cal: { kind: 'own', n, days: d.each ? days : days[0], names } }) };
      };
      const boxes = lanes.map((_, k) => h('div', { class: 'tl-pace tl-cal tone-' + (tones[k] || 'none'), role: 'group', 'aria-label': `${nameOf(k)}の月日` }));
      const says = [];
      /** どの世界の案内も書き直す（おまかせの段は、同じ暦の段の決まりに合わせるので、ほかの段を変えても変わる） */
      const tell = () => {
        const all = draft.map(read); const B = TL.bookOf(p.timeline, lanes.map((r, k) => Object.assign({}, r, { cal: all[k].cal || null })), named);
        draft.forEach((d, k) => {
          const el = says[k]; const { bad, say, n, cal } = all[k]; clear(el); el.classList.toggle('error-text', !!bad); const line = (text) => el.appendChild(h('p', null, text));
          if (bad) { line(say); if (n) el.appendChild(btn(`月の数を${n}にする`, { small: true, onClick: () => { d.n = String(n); draw(k); tell(); boxes[k].querySelector('[data-cal="n"]').focus(); } })); return; }
          if (!cal) { const o = B.main(k); line(o.why === 'same' ? `${nameOf(o.of)}と同じ暦なので、同じ決まりにします。` : WHY[o.why]); return; }
          if (cal.kind === 'none') { line('月は書きません。年と「3日後」だけで書きます。'); return; }
          const sp = cal.kind === 'own' ? TL.yearOf(cal) : TL.EARTH; const names = cal.names || []; const m = Math.min(4, sp.n);
          line(`1年は${sp.n}か月・${sp.len}日です。「${names[m - 1] || `${m}月`}${Math.min(10, sp.at[m] - sp.at[m - 1])}日」のように書きます。`);
          if (cal.kind !== 'own') return;
          if (sp.len !== 365) line(`地球の1年（365日）より、${Math.abs(sp.len - 365)}日${sp.len > 365 ? '長く' : '短く'}なります。`);
          if (long && sp.len !== long) line(`世界観ルールの「舞台」では、1年は${UI.fmtNum(long)}日になっています。`);
          if (names.length && names.length < sp.n) line(`月の名前は${names.length}個です。${names.length + 1}か月目からは「${names.length + 1}月」と書きます。`);
        });
      };
      const draw = (k) => {
        const d = draft[k]; const box = boxes[k]; clear(box); says[k] = h('div', { class: 'small tl-say', role: 'status' });
        UI.append(box, [inRows ? h('div', { class: 'tl-pace-name' }, h('i', { class: 'tl-mark' }), TL.rowName(rows, k)) : null,
          h('div', { class: 'chips tl-cal-kinds', role: 'group', 'aria-label': '月日' }, [['auto', 'おまかせ'], ['none', '月日はない'], ['earth', '地球と同じ'], ['own', '自分で決める']].map(([id, label]) => h('button', {
            type: 'button', class: 'chip' + (d.kind === id ? ' active' : ''), 'aria-pressed': String(d.kind === id), autofocus: !k && d.kind === id,
            onclick: () => { if (d.kind === id) return; d.kind = id; draw(k); tell(); box.querySelector('[aria-pressed=true]').focus({ preventScroll: true }); },
          }, label)))]);
        if (d.kind === 'own') {
          const num = (key, label, value, set) => h('input', { type: 'text', inputmode: 'numeric', class: 'input', maxlength: '4', value, 'data-cal': key, 'aria-label': `${nameOf(k)}の${label}`, oninput: (ev) => { set(ev.target.value); tell(); } });
          const part = (label, input, unit) => h('div', { class: 'tl-pace-part' }, h('span', null, label), input, h('span', null, unit));
          const grid = h('div', { class: 'tl-cal-days', role: 'group', 'aria-label': '月ごとの日数' });
          /** 月ごとの日数の欄。月の数を変えたら、欄を足す・減らす（書いた日数は残す） */
          const fill = () => {
            clear(grid); grid.hidden = !d.each; if (!d.each) return; const names = cut(d.names);
            Array.from({ length: whole(d.n, TL.CAL.months) }, (_, m) => { if (!(m in d.each)) d.each[m] = d.days; grid.appendChild(h('div', { class: 'tl-cal-day' }, h('span', null, names[m] || `${m + 1}月`), num('m' + m, `${m + 1}か月目の日数`, d.each[m], (v) => { d.each[m] = v; }), h('span', null, '日'))); });
          };
          const same = part('1か月は', num('days', '1か月の日数', d.days, (v) => { d.days = v; }), '日'); same.hidden = !!d.each;
          const names = textInput(d.names, (v) => { d.names = v; const a = cut(v); [...grid.children].forEach((e, m) => { e.firstChild.textContent = a[m] || `${m + 1}月`; }); use.hidden = !named.length || cut(v).join() === named.join(); tell(); }, { textarea: true, rows: 3, placeholder: '例：霜の月、雪解けの月、芽吹きの月、…' }); names.setAttribute('data-cal', 'names');
          const use = h('button', { type: 'button', class: 'chip', hidden: !named.length || cut(d.names).join() === named.join(), onclick: () => { d.names = named.join('、'); draw(k); tell(); boxes[k].querySelector('[data-cal="names"]').focus({ preventScroll: true }); } }, '世界観ルールの月の名前を使う');
          fill();
          UI.append(box, [h('div', { class: 'tl-pace-row' }, part('1年は', num('n', '1年の月の数', d.n, (v) => { d.n = v; fill(); }), 'か月'), same,
            btn(d.each ? 'どの月も同じ日数にする' : '月ごとに日数を変える', { small: true, class: 'tl-cal-each', onClick: () => { d.each = d.each ? null : Array.from({ length: whole(d.n, TL.CAL.months) }, () => d.days); draw(k); tell(); box.querySelector('.tl-cal-each').focus({ preventScroll: true }); } })),
          grid, h('div', { class: 'field' }, UI.field('月の名前（なくてもよい）', names, '1月から順に、「、」で区切って書きます。'), use)]);
        }
        box.appendChild(says[k]);
      };
      boxes.forEach((_, k) => draw(k)); tell();
      closeDialog = UI.modal({
        title: '月日を決める',
        onClose: () => { closeDialog = null; backToPane(); },
        body: h('div', { class: 'stack tl-dlg' },
          h('p', { class: 'small' }, `「4月10日」のような月日が、その世界にあるかどうかを決めます。ない世界では、年表に月を書きません。`),
          boxes,
          h('p', { class: 'small muted' }, '出来事に自分で書いた時期（「王国暦312年4月」など）は、どれを選んでも、そのまま残ります。')),
        actions: [
          { label: 'キャンセル', ghost: true },
          { label: '保存', primary: true, onClick: () => {
            const all = draft.map(read); const at = all.findIndex((q) => q.bad);
            if (at >= 0) { boxes[at].querySelector(`[data-cal="${all[at].bad}"]`).focus(); return false; }
            if (all.every((q, k) => JSON.stringify(q.cal) === JSON.stringify(TL.calOf(lanes[k])))) return undefined;
            if (inRows) { applyRows(rows.map((r, k) => { const o = Object.assign({}, r); if (all[k].cal) o.cal = all[k].cal; else delete o.cal; return o; }), () => null, '月日を変えました'); return undefined; }
            const was = p.timelineCal; const put = (cal) => { setCal(cal); touch(); if (alive()) renderDetail(); };
            put(all[0].cal); undoToast('月日を変えました', () => put(was)); return undefined;
          } },
        ],
      });
    }

    /** 時間がまだそろっていない2つの段から、同じころの出来事を1つずつ選んで、そろえる画面 */
    function matchDialog(r, to) {
      const { order } = TL.arrange(p.timeline, rows, book());
      const say = h('p', { class: 'small tl-say', role: 'status' });
      const pick = [Math.min(r, to), Math.max(r, to)].map((k, i) => {
        const list = order.filter((t) => TL.rowIndex(rows, t) === k);
        return { k, list, sel: h('select', { class: 'input', 'data-row': k, autofocus: !i, onchange: () => { say.textContent = ''; } }, h('option', { value: '' }, '（選んでください）'),
          list.map((x, n) => h('option', { value: String(n) }, [x.when, eventName(x)].filter((v, q, all) => v && all.indexOf(v) === q).join('　')))) };
      });
      closeDialog = UI.modal({
        title: '同じ時期の出来事を選ぶ',
        onClose: () => { closeDialog = null; backToPane(); },
        body: h('div', { class: 'stack tl-dlg' },
          h('p', { class: 'small' }, '同じころに起きた出来事を、それぞれの段から1つずつ選んでください。暦が違っていても、かまいません。選んだ2つを縦にそろえ、ほかの出来事の時間も、そこから数えます。'),
          pick.map((o) => UI.field(`「${TL.rowName(rows, o.k)}」の出来事`, o.sel)),
          say,
          h('p', { class: 'small muted' }, '同じころの出来事がまだないときは、出来事を押すと出る「同じ時期の出来事を足す」から作れます。')),
        actions: [
          { label: 'キャンセル', ghost: true },
          { label: '同じ時期にする', primary: true, onClick: () => {
            const none = pick.find((o) => o.sel.value === '');
            const bad = (text, el) => { say.textContent = text; say.classList.add('error-text'); el.focus(); return false; };
            if (none) return bad(`「${TL.rowName(rows, none.k)}」の出来事を選んでください。`, none.sel);
            const [x, y] = pick.map((o) => o.list[+o.sel.value]);
            const was = { order: p.timeline.slice(), sync: new Map(p.timeline.map((t) => [t, t.sync])) };
            const res = TL.link(p.timeline, x, y, rows, book(), UI.uid('ts'));
            if (!res) return bad('この2つは順番が入れ違うので、そろえられません。ほかの組を選んでください。', pick[0].sel);
            setOrder(res.list); touch(); show(); renderTabs();
            setTimeout(() => { if (board && alive()) board.reveal(y); }, 60);
            undoToast(`「${eventName(x)}」と「${eventName(y)}」を、同じ時期にしました`, () => {
              was.sync.forEach((id, t) => { if (id == null) delete t.sync; else t.sync = id; });
              p.timeline = TL.restoreOrder(was.order, p.timeline);
              touch(); if (alive()) renderDetail();
            });
            return undefined;
          } },
        ],
      });
    }

    /** 段を決める画面。はじめて分けるときと、あとで変えるときの両方で使う（「保存」を押すまでは変えない） */
    function rowsDialog(focusAt) {
      const old = inRows ? [] : p.timelineRowsOld || []; // 前に分けていた段（やめたときに残しておいたもの）
      const start = inRows ? rows : old;
      const draft = start.length ? start.map((r) => Object.assign({}, r)) : ROW_EXAMPLES[0].names.map((name) => ({ id: UI.uid('tr'), name }));
      /** 色は、順番を変えても段に付いていくように、はじめに決めておく */
      const fixTones = () => { TL.tones(draft).forEach((tone, k) => { draft[k].tone = tone; }); };
      fixTones();
      let opened = null; // 色と印を選んでいる段
      const goesTo = new Map(); // 消した段の id → 出来事が移る段の id
      const rowIdOf = (t) => (inRows ? rows[TL.rowIndex(rows, t)].id : t.row);
      const count = (id) => p.timeline.filter((t) => rowIdOf(t) === id).length;
      const loose = inRows ? 0 : p.timeline.filter((t) => !old.some((r) => r.id === t.row)).length; // 段の決まっていない出来事
      const list = h('div', { class: 'stack tl-rows-list' });
      const moved = h('div', { class: 'small tl-say', role: 'status' });
      // はじめて分けるとき：いまある出来事を入れる段。年の書き方から、現代（西暦・元号）か、別の世界かを見当づける
      const real = () => { const B = book(); const w = p.timeline.map((t) => B.read(0, t.when).w).filter(Boolean); return !w.length || w.filter((x) => x.era ? /^(令和|平成|昭和|大正|明治|西暦)$/.test(x.era) : x.y >= 1800).length * 2 >= w.length; };
      const guess = !old.length && loose && !real() ? 1 : 0;
      let home = draft[guess].id;
      const homeSel = h('select', { class: 'input', onchange: (ev) => { home = ev.target.value; } });
      const nameOf = (r, k) => r.name.trim() || `段${k + 1}`;
      const drawHome = () => { if (!loose) return; clear(homeSel); draft.forEach((r, k) => homeSel.appendChild(h('option', { value: r.id, selected: r.id === home }, nameOf(r, k)))); };
      const drawMoved = () => {
        clear(moved);
        goesTo.forEach((to, from) => { const n = count(from); if (!n) return; const k = draft.findIndex((r) => r.id === to); moved.appendChild(h('p', null, `「${TL.rowName(start, start.findIndex((r) => r.id === from))}」の出来事${n}件は、「${nameOf(draft[k], k)}」の段に移ります（消えません）。`)); });
      };
      const draw = (at) => {
        clear(list);
        draft.forEach((r, k) => {
          let picker = opened === r ? lookPicker(r, k) : null;
          const look = h('button', { type: 'button', class: 'tl-look tone-' + r.tone, 'aria-expanded': String(!!picker), onclick: () => { opened = opened === r ? null : r; draw(); list.querySelectorAll('.tl-look')[k].focus(); } });
          const paintLook = () => { const mark = TL.markOf(r); clear(look); UI.append(look, [mark ? icon(mark, 20) : null, icon('chevron', 12)]); look.title = `「${nameOf(r, k)}」の色と印を選ぶ`; look.setAttribute('aria-label', look.title); };
          paintLook();
          // 印は、選んでいなければ名前から決めるので、名前を書き換えたら描き直す
          const input = textInput(r.name, (v) => { r.name = v; paintLook(); if (picker) { const again = lookPicker(r, k); picker.replaceWith(again); picker = again; } drawHome(); drawMoved(); }, { placeholder: '段の名前' });
          input.setAttribute('aria-label', `上から${k + 1}つ目の段の名前`);
          input.maxLength = 40;
          const swap = (d) => { draft.splice(k + d, 0, draft.splice(k, 1)[0]); draw(k + d); };
          const up = btn('', { icon: 'up', ghost: true, title: `「${nameOf(r, k)}」を上へ`, onClick: () => swap(-1) }); up.disabled = k === 0;
          const down = btn('', { icon: 'down', ghost: true, title: `「${nameOf(r, k)}」を下へ`, onClick: () => swap(1) }); down.disabled = k === draft.length - 1;
          const del = btn('', { icon: 'trash', ghost: true, title: `「${nameOf(r, k)}」の段をなくす`, onClick: () => {
            draft.splice(k, 1);
            const to = draft[Math.max(0, k - 1)].id;
            goesTo.forEach((v, from) => { if (v === r.id) goesTo.set(from, to); });
            if (start.some((x) => x.id === r.id)) goesTo.set(r.id, to);
            if (home === r.id) home = to;
            draw(Math.max(0, k - 1));
          } });
          del.disabled = draft.length < 2;
          const item = h('div', { class: 'tl-rows-item' }, look, input, up, down, del);
          list.appendChild(picker ? h('div', { class: 'tl-rows-open' }, item, picker) : item);
        });
        drawHome(); drawMoved();
        if (at != null && list.children[at]) { const i = list.children[at].querySelector('input'); if (!touchUI()) i.focus(); }
      };
      /** 段の色と印を選ぶ所（段の名前の下に開く） */
      const lookPicker = (r, k) => {
        const name = nameOf(r, k);
        const pick = (group, key, value) => { r[key] = value; draw(); const b = list.querySelector(`.tl-picks[data-pick="${group}"] [aria-pressed=true]`); if (b) b.focus(); };
        const mark = TL.markOf(r);
        return h('div', { class: 'tl-looks tone-' + r.tone },
          h('div', { class: 'field-label' }, '色'),
          h('div', { class: 'tl-picks', role: 'group', 'aria-label': `「${name}」の色`, 'data-pick': 'tone' }, TL.TONES.map(([id, label]) => h('button', { type: 'button', class: 'tl-pick is-tone tone-' + id, title: label, 'aria-label': label, 'aria-pressed': String(r.tone === id), onclick: () => pick('tone', 'tone', id) }, r.tone === id ? icon('check', 18) : null))),
          h('div', { class: 'field-label' }, '印（しるし）'),
          h('div', { class: 'tl-picks', role: 'group', 'aria-label': `「${name}」の印`, 'data-pick': 'mark' }, [['', 'なし']].concat(TL.MARKS).map(([id, label]) => h('button', { type: 'button', class: 'tl-pick', title: label, 'aria-label': id ? label : '印を付けない', 'aria-pressed': String(mark === id), onclick: () => pick('mark', 'mark', id) }, id ? icon(id, 20) : 'なし'))));
      };
      const examples = start.length ? null : h('div', { class: 'chips', role: 'group', 'aria-label': '段の名前の例' }, ROW_EXAMPLES.map((x) => h('button', { type: 'button', class: 'chip', onclick: () => { x.names.forEach((name, k) => { if (draft[k]) draft[k].name = name; else draft.push({ id: UI.uid('tr'), name }); }); fixTones(); home = draft[x.home == null ? guess : x.home].id; draw(); } }, x.names.join('・'))));
      const save = () => {
        const clean = TL.rebase(draft.map((r, k) => Object.assign({ id: r.id, name: nameOf(r, k), tone: r.tone }, r.mark === undefined ? {} : { mark: r.mark }, TL.paceOf(r) ? { pace: r.pace } : {}, TL.calOf(r) ? { cal: r.cal } : {})));
        const kept = !inRows && TL.calOf({ cal: p.timelineCal }) && clean.find((r) => r.id === home && !r.cal); if (kept) kept.cal = p.timelineCal; // 分けるとき：年表で決めてあった月日は、いまある出来事の段へ（その段で決めてあれば、そちらを使う）
        const rowFor = (t) => { const id = goesTo.get(rowIdOf(t)) || rowIdOf(t); return clean.some((r) => r.id === id) ? id : home; };
        applyRows(clean, rowFor, inRows ? '段を変えました' : `年表を${clean.length}つの段に分けました`);
      };
      draw();
      closeDialog = UI.modal({
        title: inRows ? '段を編集' : '年表を段に分ける',
        onClose: () => {
          closeDialog = null;
          backToPane();
        },
        body: h('div', { class: 'stack tl-dlg' },
          // 指で操作する端末では、名前の欄ではなく、この文から始める（開いただけでキーボードが出ないように）
          h('p', { class: 'small tl-lead', tabindex: touchUI() ? '-1' : null, autofocus: touchUI() }, inRows ? '上から順に並びます。名前の左を押すと、色と印を選べます。段をなくしても、出来事は消えません。'
            : old.length ? '前に分けていた段です。出来事も、前の段に戻ります。' : '世界や時代ごとに、段を分けます。上から順に並びます。名前と、名前の左の色・印は、好きなものに変えられます。'),
          examples ? h('div', { class: 'field' }, h('span', { class: 'field-label' }, '名前の例（押すと入ります）'), examples) : null,
          list,
          btn('段を足す', { icon: 'plus', small: true, onClick: () => { draft.push({ id: UI.uid('tr'), name: '' }); fixTones(); draw(); const i = list.lastElementChild.querySelector('input'); i.focus(); } }),
          moved,
          loose ? UI.field(`${old.length ? 'あとから足した' : 'いまある'}出来事（${loose}件）を入れる段`, homeSel, 'あとから、出来事ごとに変えられます。') : null),
        actions: [
          inRows ? { label: '段に分けるのをやめる', ghost: true, onClick: () => applyRows([], () => null, '段に分けるのをやめました。出来事は、1本の年表に並んでいます') } : { label: 'キャンセル', ghost: true },
          { label: inRows ? '保存' : 'この段に分ける', primary: true, onClick: save },
        ],
      });
      if (focusAt != null && !touchUI()) setTimeout(() => { const el = list.children[focusAt] && list.children[focusAt].querySelector('input'); if (el) { el.focus(); el.select(); } }, 40);
    }

    /** 種類（丸の色と形）を決める画面。「保存」を押すまでは変えない。after … 書く画面から開いたときに、閉じたあとですること */
    function kindsDialog(after) {
      const start = kinds; const draft = kinds.map((k) => Object.assign({}, k));
      let opened = null; // 色と形を選んでいる種類
      const nameOf = (k, i) => k.name.trim() || `種類${i + 1}`;
      const list = h('div', { class: 'stack tl-rows-list' });
      const say = h('div', { class: 'small tl-say', role: 'status' });
      const examples = h('div', { class: 'chips', role: 'group', 'aria-label': '種類の例' });
      const exampleBox = h('div', { class: 'field' }, h('span', { class: 'field-label' }, '例（押すと足せます）'), examples);
      const addBtn = btn('種類を足す', { icon: 'plus', small: true, onClick: () => { opened = null; draft.push(Object.assign({ id: UI.uid('tk'), name: '' }, TL.freshLook(draft))); draw(); list.lastElementChild.querySelector('input').focus(); } });
      const same = (q, r) => q.color === r.color && q.shape === r.shape && !q.line === !r.line;
      const tell = () => {
        clear(say);
        start.filter((k) => !draft.some((d) => d.id === k.id)).forEach((k) => { const n = p.timeline.filter((t) => t.kind === k.id).length; if (n) say.appendChild(h('p', null, `「${TL.kindName(k)}」の出来事${n}件は、「${TL.PLAIN_KIND}」になります（出来事は消えません）。`)); });
        const all = [{ name: TL.PLAIN_KIND, color: '', shape: 'round', line: true }].concat(draft);
        all.forEach((k, i) => { const q = all.slice(0, i).find((r) => same(r, k)); if (q) say.appendChild(h('p', null, `「${nameOf(k, i - 1)}」は、「${nameOf(q, all.indexOf(q) - 1)}」と、色も形も同じです。どちらかを変えると、見分けられます。`)); });
      };
      const draw = (at) => {
        clear(list);
        draft.forEach((k, i) => {
          const look = h('button', { type: 'button', class: 'tl-look is-kind', 'aria-expanded': String(opened === k), onclick: () => { opened = opened === k ? null : k; draw(); list.querySelectorAll('.tl-look')[i].focus(); } }, kindMark(k), icon('chevron', 12));
          const title = () => { look.title = `「${nameOf(k, i)}」の色と形を選ぶ`; look.setAttribute('aria-label', look.title); }; title();
          const input = textInput(k.name, (v) => { k.name = v; title(); tell(); drawExamples(); }, { placeholder: '種類の名前' }); input.setAttribute('aria-label', `上から${i + 1}つ目の種類の名前`); input.maxLength = TL.KIND_NAME;
          const swap = (d) => { draft.splice(i + d, 0, draft.splice(i, 1)[0]); draw(i + d); };
          const up = btn('', { icon: 'up', ghost: true, title: `「${nameOf(k, i)}」を上へ`, onClick: () => swap(-1) }); up.disabled = i === 0;
          const down = btn('', { icon: 'down', ghost: true, title: `「${nameOf(k, i)}」を下へ`, onClick: () => swap(1) }); down.disabled = i === draft.length - 1;
          const del = btn('', { icon: 'trash', ghost: true, title: `「${nameOf(k, i)}」をなくす`, onClick: () => { draft.splice(i, 1); draw(Math.max(0, i - 1)); if (!draft.length) addBtn.focus(); } });
          const item = h('div', { class: 'tl-rows-item' }, look, input, up, down, del);
          list.appendChild(opened === k ? h('div', { class: 'tl-rows-open' }, item, looks(k, i)) : item);
        });
        if (!draft.length) list.appendChild(h('p', { class: 'small muted' }, `種類がありません。丸は、どれも「${TL.PLAIN_KIND}」になります。`));
        addBtn.disabled = draft.length >= 40; drawExamples(); tell();
        if (at != null && list.children[at] && !touchUI()) { const i = list.children[at].querySelector('input'); if (i) i.focus(); }
      };
      /** 種類の色・形・塗り方を選ぶ所（名前の下に開く） */
      const looks = (k, i) => {
        const pick = (group, set) => { Object.assign(k, set); if (!k.line) delete k.line; draw(); const b = list.querySelector(`.tl-picks[data-pick="${group}"] [aria-pressed=true]`); if (b) b.focus(); };
        const row = (group, label, items) => [h('div', { class: 'field-label' }, label), h('div', { class: 'tl-picks', role: 'group', 'aria-label': `「${nameOf(k, i)}」の${label}`, 'data-pick': group }, items.map(([on, name, set, ...body]) => h('button', { type: 'button', class: 'tl-pick is-kind', title: name, 'aria-label': name, 'aria-pressed': String(on), onclick: () => pick(group, set) }, ...body)))];
        const like = (set) => kindMark(Object.assign({}, k, set));
        return h('div', { class: 'tl-looks' },
          row('color', '色', TL.KIND_COLORS.map(([id, name]) => [k.color === id, name, { color: id }, id ? kindMark({ color: id, shape: 'round' }) : '段の色'])),
          row('shape', '形', TL.KIND_SHAPES.map(([id, name]) => [k.shape === id, name, { shape: id }, like({ shape: id })])),
          row('line', '塗り方', [[!k.line, '中を塗る', { line: false }, like({ line: false })], [!!k.line, 'ふちだけ', { line: true }, like({ line: true })]]));
      };
      const drawExamples = () => {
        clear(examples); const left = TL.KIND_EXAMPLES.filter((x) => !draft.some((k) => k.name.trim() === x.name)); exampleBox.hidden = !left.length || draft.length >= 40;
        left.forEach((x) => examples.appendChild(h('button', { type: 'button', class: 'chip tl-kind-chip', onclick: () => {
          const k = Object.assign({ id: UI.uid('tk') }, x); if (draft.some((q) => same(q, k))) Object.assign(k, TL.freshLook(draft)); // もう同じ色と形があれば、まだ使っていないものに
          draft.push(k); opened = null; draw(); const next = examples.querySelector('.chip'); (exampleBox.hidden || !next ? addBtn : next).focus();
        } }, kindMark(x), x.name)));
      };
      const save = () => {
        const next = draft.map((k, i) => Object.assign({ id: k.id, name: nameOf(k, i), color: k.color, shape: k.shape }, k.line ? { line: true } : {}));
        if (JSON.stringify(next) === JSON.stringify(start)) return;
        const was = { list: p.timelineKinds, kind: new Map(p.timeline.map((t) => [t, t.kind])) };
        p.timeline.forEach((t) => { if (t.kind && !next.some((k) => k.id === t.kind)) delete t.kind; });
        keepKinds(next); touch(); if (alive()) show();
        undoToast('種類を変えました', () => {
          const pane = document.querySelector('.tl-pane'); if (pane && pane.closeDialog) pane.closeDialog(); // 書く画面を開いたまま戻したら、先に閉じる
          if (was.list) p.timelineKinds = was.list; else delete p.timelineKinds;
          was.kind.forEach((id, t) => { if (id == null) delete t.kind; else t.kind = id; });
          touch(); if (alive()) renderDetail();
        });
      };
      draw();
      const outer = closeDialog; // 書く画面の上に開いたとき
      const close = UI.modal({
        title: '種類を決める',
        onClose: () => { closeDialog = outer; if (after) setTimeout(after, 0); else backToPane(); },
        body: h('div', { class: 'stack tl-dlg tl-kinds-dlg' },
          h('p', { class: 'small tl-lead', tabindex: touchUI() ? '-1' : null, autofocus: touchUI() }, '年表の丸を色と形で見分けるためのものです。名前は、好きなものに変えられます。名前の左を押すと、色と形を選べます。'),
          list, h('div', null, addBtn), exampleBox, say),
        actions: [{ label: 'キャンセル', ghost: true }, { label: '保存', primary: true, onClick: save }],
      });
      closeDialog = () => { close(); if (outer) outer(); };
    }

    // ── 組み立て ──
    tidy();
    box.appendChild(!inRows ? h('h2', { class: 'pane-title' }, '年表') : h('div', { class: 'tl-headrow' }, h('h2', { class: 'pane-title' }, '年表'), h('div', { class: 'tl-headbtns' },
      rows.length > 1 ? btn('時間の進み方', { icon: 'hourglass', small: true, ghost: true, title: '世界によって、時間の進み方が違うときに決めます', onClick: () => paceDialog() }) : null,
      btn('段を編集', { icon: 'pen', small: true, ghost: true, title: '段の名前・色・順番を変える、段を足す・なくす', onClick: () => rowsDialog() }))));
    // 段の表は、スマホでは、最初の画面に2段とも入るように、上の説明を1行にして、使い方は表の下に書く
    const narrow = !!(window.matchMedia && window.matchMedia('(max-width: 759px)').matches);
    const howTo = (touchUI() ? '表は指で横に動かせます。指2本で広げたり縮めたりすると、大きさが変わります。' : '') + '「最小」で、端から端までが、なるべく1つの画面に入り、近い日の出来事は、二重の丸1つにまとまります。「最大」で、丸1つが1日になり、まだ書いていない日にも書けます。「標準」で、最初の大きさに戻ります。'
      + '丸の色と形は「重要」「些細な事」などの種類です。内容の所の「種類」で変えられます。' + (rows.some(TL.paceOf) ? '砂時計を押すと、時間の進み方が出ます。' : '');
    box.appendChild(h('p', { class: 'muted small' }, inRows
      ? (asList ? '段に分けた年表を、縦の一覧で書きます。「段」で、どの世界の出来事かを選びます。' : narrow ? '線の長さが、時間の長さです。丸が、出来事です。' : `左から右へ、時間が進みます。線の長さが、時間の長さです。縦にならぶ所は、どの段も同じころです。丸が出来事で、押すと内容が出ます。${howTo}`)
      : '作中の出来事を時系列で並べます。「時期」は自由な書き方でかまいません（例：王国暦312年 春、第3話の三日後）。地図の設定で「年表の出来事」を選ぶと、出来事の場所に年代つきの印が立ちます。「今」の印を付けた出来事を物語の今として、ほかの出来事のときの人物の年齢を出します。'));
    if (inRows) {
      const view = (id, label, ic) => h('button', { type: 'button', class: 'chip' + ((id === 'list') === asList ? ' active' : ''), 'aria-pressed': String((id === 'list') === asList), onclick: () => { UI.lsSet(TL_VIEW, id); renderDetail(); } }, icon(ic, 14), label);
      box.appendChild(h('div', { class: 'row wrap tl-tools' }, h('div', { class: 'chips', role: 'group', 'aria-label': '年表の見方' }, view('rows', '段で見る', 'rows'), view('list', '一覧で書く', 'list')), asList ? null : turnBtn));
    } else {
      box.appendChild(h('div', { class: 'tl-split' }, btn('世界ごとの段に分ける', { icon: 'rows', small: true, onClick: () => rowsDialog() }),
        h('span', { class: 'small muted' }, '例：異世界転生なら、上の段を現代、下の段を異世界にして、同じ時期の出来事を縦にそろえて見られます。')));
    }
    let body;
    if (asList) body = listView(); else { board = rowsView(); body = board.el; }
    // 時期で並べ替え：「〇〇年」と読める出来事だけを、同じ暦どうしで年・月・日の順に。読めない出来事はその場所のまま
    const sortBtn = btn('時期の順に並べ替え', { icon: 'list', small: true, ghost: true, title: '「王国暦312年 春」のように年が書いてある出来事を、古い順に並べます（年の読めない出来事は動かしません）', onClick: () => {
      const { list, dated } = TL.sortByTime(p.timeline, rows, book());
      if (!dated) { toast('年の書いてある出来事が2つ以上ないと並べ替えられません'); return; }
      if (list.every((t, k) => t === p.timeline[k])) { toast('もう時期の順に並んでいます'); return; }
      const before = p.timeline.slice();
      setOrder(list);
      tidy();
      touch();
      show();
      toast('時期の順に並べ替えました', 'success', { label: '元に戻す', onClick: () => { p.timeline = TL.restoreOrder(before, p.timeline); touch(); if (alive()) renderDetail(); } });
    } });
    const addBtn = btn('出来事を追加', { icon: 'plus', onClick: () => addEvent() });
    if (asList) {
      box.appendChild(h('div', { class: 'row wrap' }, sortBtn, monthsBtn()));
      box.appendChild(body);
      box.appendChild(addBtn);
    } else {
      box.appendChild(body);
      if (narrow) box.appendChild(h('p', { class: 'muted small' }, howTo));
      box.appendChild(h('div', { class: 'row wrap tl-adds' }, addBtn, sortBtn));
    }
    watchShape();
    box.openMonths = () => monthsDialog();
    return box;
  }

  // ───── 生物の図 ─────
  let figTimer = 0;
  /** 生態の案を AI に出してもらう（空いている欄だけを埋める。取り消せる） */
  function ecologyAI(e) {
    const p = P();
    const b = btn(e.art ? '絵と設定から生態の案を出す（AI）' : '設定から生態の案を出す（AI）', { small: true, ghost: true, icon: 'sparkles', title: '空いている欄だけを埋めます。書いてある欄はそのままです', onClick: async () => {
      if (!NS.AI || !NS.AI.hasKey()) { toast('AIを使うには、設定でAPIキーを入れてください', 'error'); return; }
      const keys = Object.keys(NS.AI.ECO_KEYS);
      if (keys.every((k) => String(e.fields[k] || '').trim())) { toast('生態の欄はすべて書かれています'); return; }
      b.disabled = true;
      const label = b.textContent;
      b.textContent = NS.UI.tf('AIが考えています…');
      try {
        const res = await NS.AI.creatureEcology(p, e);
        const before = {};
        let n = 0;
        keys.forEach((k) => {
          const v = typeof res[k] === 'string' ? res[k].trim().slice(0, 1000) : '';
          if (!v || String(e.fields[k] || '').trim()) return;
          before[k] = e.fields[k];
          e.fields[k] = v;
          n++;
        });
        if (!n) { toast('新しい案はありませんでした'); return; }
        changed(e);
        renderDetail();
        toast(`生態の空いていた${n}つの欄に案を入れました`, 'success', { label: '取り消す', onClick: () => {
          Object.keys(before).forEach((k) => { if (before[k] == null) delete e.fields[k]; else e.fields[k] = before[k]; });
          changed(e);
          renderDetail();
        } });
      } catch (err) {
        toast(err.message || String(err), 'error');
      } finally {
        b.disabled = false;
        b.textContent = label;
      }
    } });
    return h('div', { class: 'stack-sm' }, h('div', { class: 'row wrap eco-ai' }, b, h('span', { class: 'small muted' }, '空いている欄だけを埋めます')),
      NS.AI ? NS.AI.costLine(e.art ? 'この生き物の設定と絵、世界観の文' : 'この生き物の設定と、世界観の文', 'eco') : null);
  }

  /**
   * 作者が描いた絵を取り込む：縮めて、（選べば）背景を透明にし、余白を切って PNG（大きければ WebP）の data URL にする
   */
  async function artFromBlob(blob, clearBg) {
    if (!blob || !/^image\//.test(blob.type || '')) throw new Error('画像ファイル（PNG・JPEG など）を選んでください');
    if (blob.size > 30e6) throw new Error('画像が大きすぎます（30MBまで）');
    const url = URL.createObjectURL(blob);
    let img;
    try {
      img = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('この画像は読み込めませんでした')); im.src = url; });
    } finally { URL.revokeObjectURL(url); }
    const C = NS.Creature;
    const w0 = img.naturalWidth; const h0 = img.naturalHeight;
    if (!w0 || !h0) throw new Error('この画像は読み込めませんでした');
    const encode = (maxSide) => {
      const s = Math.min(1, maxSide / Math.max(w0, h0));
      const cw = Math.max(1, Math.round(w0 * s)); const ch = Math.max(1, Math.round(h0 * s));
      const cv = document.createElement('canvas');
      cv.width = cw; cv.height = ch;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, cw, ch);
      const id = ctx.getImageData(0, 0, cw, ch);
      const cut = clearBg ? C.cutBackground(id.data, cw, ch) : 0;
      const b = C.alphaBox(id.data, cw, ch) || [0, 0, cw, ch];
      if (cut) ctx.putImageData(id, 0, 0);
      // 余白を切る（少しだけ残す）
      const pad = 2;
      const x0 = Math.max(0, b[0] - pad); const y0 = Math.max(0, b[1] - pad);
      const x1 = Math.min(cw, b[2] + pad); const y1 = Math.min(ch, b[3] + pad);
      const out = document.createElement('canvas');
      out.width = x1 - x0; out.height = y1 - y0;
      out.getContext('2d').drawImage(cv, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
      let src = out.toDataURL('image/png');
      if (src.length > 2400000) { const wp = out.toDataURL('image/webp', 0.9); if (/^data:image\/webp/.test(wp) && wp.length < src.length) src = wp; }
      return { src, w: out.width, h: out.height, clear: !!cut };
    };
    let res = encode(1200);
    for (let side = 900; res.src.length > 2400000 && side >= 300; side -= 300) res = encode(side);
    if (res.src.length > 2900000) throw new Error('画像が大きすぎて取り込めませんでした');
    return res;
  }

  /** 画像を受け取る：図の枠への落とし込みと、Ctrl+V（文字の入力欄に文字ごと貼るときは文字を優先） */
  function acceptImages(box, dropTarget, onBlob) {
    const imageFrom = (dt) => {
      if (!dt) return null;
      const files = Array.from(dt.files || []).filter((f) => /^image\//.test(f.type));
      if (files.length) return files[0];
      const it = Array.from(dt.items || []).find((x) => x.kind === 'file' && /^image\//.test(x.type));
      return it ? it.getAsFile() : null;
    };
    dropTarget.addEventListener('dragover', (ev) => { if (Array.from((ev.dataTransfer && ev.dataTransfer.types) || []).includes('Files')) { ev.preventDefault(); dropTarget.classList.add('drop'); } });
    dropTarget.addEventListener('dragleave', () => dropTarget.classList.remove('drop'));
    dropTarget.addEventListener('drop', (ev) => { dropTarget.classList.remove('drop'); const f = imageFrom(ev.dataTransfer); if (!f) return; ev.preventDefault(); onBlob(f); });
    const onPaste = (ev) => {
      if (!box.isConnected) { document.removeEventListener('paste', onPaste); return; }
      const f = imageFrom(ev.clipboardData);
      if (!f) return;
      const t = ev.target;
      if (t && t.closest && t.closest('.modal-overlay')) return;
      const editable = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''));
      if (editable && String(ev.clipboardData.getData('text/plain') || '').trim()) return;
      ev.preventDefault();
      onBlob(f);
    };
    document.addEventListener('paste', onPaste);
  }

  /** 人物・場所・用語・組織の絵（自分で描いた立ち絵など） */
  function entryArt(e) {
    const C = NS.Creature;
    const box = h('section', { class: 'entry-art' });
    const label = e.type === 'character' ? '人物の絵（立ち絵）' : '絵・図';
    const clearPref = () => UI.lsGet('tsuzuri.artClear', true) !== false;
    let busy = false;
    const take = async (blob) => {
      if (busy) return;
      busy = true;
      box.classList.add('busy');
      try {
        const res = await artFromBlob(blob, clearPref());
        const old = e.art;
        e.art = { src: res.src, w: res.w, h: res.h, clear: res.clear, flip: false, by: 'len' };
        changed(e, true);
        render();
        toast(old ? '絵を差し替えました' : '絵を貼りました', 'success', old ? { label: '元に戻す', onClick: () => { e.art = old; changed(e, true); if (box.isConnected) render(); } } : null);
      } catch (err) {
        toast(err.message || String(err), 'error');
      } finally {
        busy = false;
        box.classList.remove('busy');
      }
    };
    const stage = h('div', { class: 'ea-stage' });
    const render = () => {
      clear(box);
      const has = !!(e.art && C.ART_RE.test(e.art.src || ''));
      clear(stage);
      stage.classList.toggle('empty', !has);
      const pick = async () => { const f = await UI.pickFile('image/png,image/jpeg,image/webp,image/gif,image/bmp'); if (f) take(f); };
      if (has) stage.appendChild(h('img', { src: e.art.src, alt: (e.name || '') + 'の絵', class: e.art.flip ? 'flip' : '' }));
      else stage.appendChild(h('span', { class: 'small muted ea-hint' }, touchUI() ? '押すと、写真や画像を選べます' : '画像をここに落とすか、Ctrl+V で貼れます（押して選ぶこともできます）'));
      // 空の枠は、押しても画像を選べる（指でもマウスでも）
      stage.onclick = has ? null : pick;
      stage.setAttribute('role', has ? 'img' : 'button');
      if (has) { stage.removeAttribute('tabindex'); stage.setAttribute('aria-label', NS.UI.tf('{name}の絵', { name: e.name || '' })); } else { stage.tabIndex = 0; stage.setAttribute('aria-label', NS.UI.tf('絵を選んで貼る')); }
      stage.onkeydown = has ? null : (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); } };
      const btns = h('div', { class: 'stack-sm ea-btns' },
        btn(has ? '絵を差し替える' : '絵を貼る', { small: true, icon: 'image', onClick: pick }),
        btn('コピーした絵を貼る', { small: true, ghost: true, icon: 'copy', onClick: async () => {
          try {
            if (!navigator.clipboard || !navigator.clipboard.read) throw new Error('nosupport');
            for (const it of await navigator.clipboard.read()) { const ty = it.types.find((x) => /^image\//.test(x)); if (ty) { await take(await it.getType(ty)); return; } }
            toast('クリップボードに画像がありません', 'error');
          } catch (err) { toast(touchUI() ? 'このブラウザーではボタンから貼り付けられません。「絵を貼る」で画像を選んでください' : 'このブラウザーではボタンから貼り付けられません。Ctrl+V（Mac は ⌘+V）を押すか、画像ファイルを選んでください', 'error'); }
        } }),
        h('label', { class: 'cf-check small' }, h('input', { type: 'checkbox', checked: clearPref(), onchange: (ev) => UI.lsSet('tsuzuri.artClear', ev.target.checked) }), '白い紙などの背景を透明にする'),
        has ? h('div', { class: 'row wrap' },
          btn('左右を反転', { small: true, ghost: true, icon: 'flip', onClick: () => { e.art.flip = !e.art.flip; changed(e, true); render(); } }),
          btn('絵を外す', { small: true, ghost: true, icon: 'trash', onClick: () => {
            const old = e.art; delete e.art; changed(e, true); render();
            toast('絵を外しました', 'info', { label: '元に戻す', onClick: () => { e.art = old; changed(e, true); if (box.isConnected) render(); } });
          } })) : null,
        h('p', { class: 'small muted' }, e.type === 'character' ? '執筆画面の「資料」、相関図、設定資料集にも出ます。' : '執筆画面の「資料」と設定資料集にも出ます。'));
      box.append(h('h3', { class: 'form-section' }, label, h('span', { class: 'check-note' }, '自分で描いた絵を貼れます')), h('div', { class: 'ea-row' }, stage, btns));
    };
    acceptImages(box, stage, take);
    render();
    return box;
  }

  function creatureFigure(e) {
    const p = P();
    const C = NS.Creature;
    const units = () => (p.rules.units && p.rules.units.list) || [];
    const fig = () => { if (!e.figure || typeof e.figure !== 'object') e.figure = {}; return e.figure; };
    const box = h('section', { class: 'creature-fig' });
    const stage = h('div', { class: 'cf-stage', title: '' });
    const note = h('p', { class: 'small muted cf-note' });
    const tools = h('div', { class: 'cf-tools' });
    const pinList = h('ol', { class: 'cf-pins' });
    const current = () => C.figureOf(e);
    const usingArt = () => !!C.artOf(e, current());
    let pinMode = false; // 書き込みを足す（図を押した所に印）
    let movePin = -1; // 場所を直す書き込み
    let drawn = false;
    const draw = () => {
      drawn = true;
      stage.classList.remove('cf-pending');
      const f = current();
      try {
        // 狭い画面では小さめの図にして、文字が読める大きさを保つ
        const W = narrow() ? 480 : 900;
        UI.setHTML(stage, C.render({ name: e.name, fields: e.fields, figure: f, art: e.art, pins: e.pins }, { width: W, height: Math.round(W * 0.6), view: f.view || 'figure', units: units() }));
      } catch (err) {
        stage.textContent = NS.UI.tf('図を描けませんでした');
        return;
      }
      stage.classList.toggle('pin-mode', pinMode || movePin >= 0);
      const bits = [];
      const art = C.artOf(e, f);
      if (art) {
        const ms = C.measureArt(art, f, e.fields, units());
        const side = art.by === 'h' ? '高さ' : '横幅';
        if (ms.basis === 'default') bits.push(`大きさが未入力なので、仮に${ms.lengthLabel}${C.fmtLen(ms.length)}で描いています。下の「全長」に「8m」「象の3倍」のように書くと、絵の${side}がその長さになります。`);
        else bits.push(`${{ length: ms.lengthLabel, height: '高さ', wingspan: '翼を広げた幅' }[ms.basis]}の設定（${e.fields[ms.basis]}）に合わせて、絵の${ms.basis === 'length' ? side : ms.basis === 'height' ? '高さ' : '横幅'}をその長さにしています（高さ 約${C.fmtLen(ms.height)}）。`);
        if (ms.weightSet) bits.push(`体重：${C.fmtWeight(ms.weightSet)}`);
      } else {
        const ms = C.measure(f, e.fields, units());
        if (ms.basis === 'default') bits.push(`大きさが未入力なので、${C.PRESETS[f.preset].label}の目安（${C.fmtLen(ms.length)}）で描いています。下の「全長」に「40m」「旅客機ほど」「象の3倍」のように書くと、その大きさになります。`);
        else bits.push(`${{ length: ms.lengthLabel, height: '高さ', wingspan: '翼を広げた幅' }[ms.basis]}の設定（${e.fields[ms.basis]}）から描いています。`);
        bits.push(`体の大きさから見積もった体重：約${C.fmtWeight(ms.weight)}${ms.weightSet ? `（設定は${C.fmtWeight(ms.weightSet)}）` : ''}`);
        const fl = C.flightNote(ms);
        if (fl) bits.push(`飛ぶこと：${fl}`);
      }
      if (pinMode) bits.unshift('【書き込み】図の、説明を付けたい所を押してください。');
      else if (movePin >= 0) bits.unshift(`【場所を直す】${movePin + 1}番の印を置き直す所を押してください。`);
      note.textContent = bits.join('　');
      // 書き込みの文を入力している間は、一覧を作り直さない（入力中の欄から外れないように）
      if (!pinList.contains(document.activeElement)) renderPins();
    };
    const keepView = (nf) => { ['view', 'compare', 'source'].forEach((k) => { if (e.figure && e.figure[k]) nf[k] = e.figure[k]; }); return nf; };
    const set = (k, v, rebuild) => { const f = fig(); if (!f.preset) f.preset = current().preset; f[k] = v; changed(e); draw(); if (rebuild) renderTools(); };
    S.refreshFigure = () => {
      clearTimeout(figTimer);
      figTimer = setTimeout(() => { if (S && S.refreshFigure && stage.isConnected) draw(); }, 150);
    };
    // ── 自分の絵を取り込む ──
    const clearPref = () => UI.lsGet('tsuzuri.artClear', true) !== false;
    let busy = false;
    const takeArt = async (blob) => {
      if (busy) return;
      busy = true;
      stage.classList.add('busy');
      try {
        const res = await artFromBlob(blob, clearPref());
        const had = !!e.art;
        const old = e.art;
        e.art = { src: res.src, w: res.w, h: res.h, clear: res.clear, flip: false, by: (old && old.by) || (C.PRESETS[current().preset].plan === 'humanoid' ? 'h' : 'len') };
        const f = fig();
        if (!f.preset) f.preset = current().preset;
        f.source = 'art';
        changed(e);
        draw(); renderTools();
        toast(had ? '絵を差し替えました' : '絵を貼りました。大きさは「全長」などの設定に合わせます', 'success', had && old ? { label: '元に戻す', onClick: () => { e.art = old; changed(e); if (stage.isConnected) { draw(); renderTools(); } } } : null);
      } catch (err) {
        toast(err.message || String(err), 'error');
      } finally {
        busy = false;
        stage.classList.remove('busy');
      }
    };
    const imageFrom = (dt) => {
      if (!dt) return null;
      const files = Array.from(dt.files || []).filter((f) => /^image\//.test(f.type));
      if (files.length) return files[0];
      const it = Array.from(dt.items || []).find((x) => x.kind === 'file' && /^image\//.test(x.type));
      return it ? it.getAsFile() : null;
    };
    stage.addEventListener('dragover', (ev) => { if (Array.from((ev.dataTransfer && ev.dataTransfer.types) || []).includes('Files')) { ev.preventDefault(); stage.classList.add('drop'); } });
    stage.addEventListener('dragleave', () => stage.classList.remove('drop'));
    stage.addEventListener('drop', (ev) => {
      stage.classList.remove('drop');
      const f = imageFrom(ev.dataTransfer);
      if (!f) return;
      ev.preventDefault();
      takeArt(f);
    });
    // Ctrl+V：画像だけを受け取る（文字の貼り付けはそのまま）
    const onPaste = (ev) => {
      if (!box.isConnected) { document.removeEventListener('paste', onPaste); return; }
      const f = imageFrom(ev.clipboardData);
      if (!f) return;
      const t = ev.target;
      if (t && t.closest && t.closest('.modal-overlay')) return;
      // 文字の入力欄に、文字も一緒にコピーされたもの（Word の文章など）を貼るときは、文字の貼り付けを優先する
      const editable = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''));
      if (editable && String(ev.clipboardData.getData('text/plain') || '').trim()) return;
      ev.preventDefault();
      takeArt(f);
    };
    document.addEventListener('paste', onPaste);
    const pasteBtn = async () => {
      try {
        if (!navigator.clipboard || !navigator.clipboard.read) throw new Error('nosupport');
        const items = await navigator.clipboard.read();
        for (const it of items) {
          const type = it.types.find((t) => /^image\//.test(t));
          if (type) { await takeArt(await it.getType(type)); return; }
        }
        toast('クリップボードに画像がありません。絵をコピーしてから押してください', 'error');
      } catch (err) {
        toast(touchUI() ? 'このブラウザーではボタンから貼り付けられません。「自分の絵を貼る」で画像を選んでください' : 'このブラウザーではボタンから貼り付けられません。図の上で Ctrl+V（Mac は ⌘+V）を押すか、画像ファイルを選んでください', 'error');
      }
    };
    // ── 書き込み（番号つきの印） ──
    const pins = () => { if (!Array.isArray(e.pins)) e.pins = []; return e.pins; };
    const posFromEvent = (ev) => {
      const svg = stage.querySelector('svg');
      if (!svg) return null;
      const r = svg.getBoundingClientRect();
      const vb = svg.viewBox.baseVal;
      const cb = (svg.getAttribute('data-cbox') || '').split(',').map(Number);
      if (!r.width || cb.length !== 4 || !(cb[2] > 0) || !(cb[3] > 0)) return null;
      const sx = (ev.clientX - r.left) / r.width * vb.width;
      const sy = (ev.clientY - r.top) / r.height * vb.height;
      const cl = (v) => Math.round(Math.max(-0.25, Math.min(1.25, v)) * 1000) / 1000;
      return { x: cl((sx - cb[0]) / cb[2]), y: cl((sy - cb[1]) / cb[3]) };
    };
    stage.addEventListener('click', async (ev) => {
      const g = ev.target.closest && ev.target.closest('.cf-pin');
      if (!pinMode && movePin < 0) {
        if (g) { const inp = pinList.querySelectorAll('input')[+g.getAttribute('data-pin')]; if (inp) { inp.focus(); inp.select(); } }
        return;
      }
      const pos = posFromEvent(ev);
      if (!pos) return;
      if (movePin >= 0) {
        const q = pins()[movePin];
        if (q) { q.x = pos.x; q.y = pos.y; changed(e); }
        movePin = -1;
        draw(); renderTools();
        return;
      }
      const t = await UI.prompt(`書き込み ${pins().length + 1}`, '', { placeholder: '例：角は年に一度生え変わる', message: '印の説明（体のしくみ・習性など）を書いてください' });
      if (t == null || !t.trim()) return;
      pins().push({ x: pos.x, y: pos.y, t: t.trim().slice(0, 300) });
      changed(e);
      if (pins().length >= 40) pinMode = false;
      if (stage.isConnected) { draw(); renderTools(); }
    });
    const renderPins = () => {
      clear(pinList);
      const list = Array.isArray(e.pins) ? e.pins : [];
      pinList.hidden = !list.length;
      list.forEach((q, i) => {
        pinList.appendChild(h('li', { class: 'cf-pin-row' },
          h('span', { class: 'cf-pin-no', 'aria-hidden': 'true' }, String(i + 1)),
          h('input', { class: 'input', type: 'text', value: q.t, maxlength: 300, 'aria-label': `書き込み ${i + 1}`, oninput: (ev) => { q.t = ev.target.value; changed(e); S.refreshFigure && S.refreshFigure(); } }),
          btn('', { small: true, ghost: true, icon: 'pin', title: '印の場所を直す', onClick: () => { movePin = i; pinMode = false; draw(); renderTools(); stage.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }),
          btn('', { small: true, ghost: true, icon: 'trash', title: 'この書き込みを消す', onClick: () => {
            const removed = list.splice(i, 1)[0];
            if (!list.length) delete e.pins;
            changed(e); draw(); renderTools();
            toast(`書き込み ${i + 1} を消しました`, 'info', { label: '元に戻す', onClick: () => { pins().splice(i, 0, removed); changed(e); if (stage.isConnected) { draw(); renderTools(); } } });
          } })));
      });
    };
    const sel = (label, list, value, onChange) => UI.field(label, h('select', { class: 'input', onchange: (ev) => onChange(ev.target.value) },
      list.map(([v, l]) => h('option', { value: v, selected: v === value }, l))));
    const SLIDERS = [['neck', '首の長さ'], ['tail', '尾・体の長さ'], ['legs', '脚の長さ'], ['bulk', '体の太さ'], ['head', '頭の大きさ'], ['wing', '翼の大きさ']];
    const SKIP = { quad: [], biped: [], bird: [], humanoid: ['neck', 'tail'], serpent: ['legs'], fish: ['neck', 'legs'], insect: ['neck', 'tail', 'head'], spider: ['neck', 'tail', 'head'], blob: ['neck', 'tail', 'legs', 'head'] };
    let open = false;
    const renderTools = () => {
      clear(tools);
      const f = current();
      const r = C.resolve(f);
      const plan = C.PRESETS[r.preset].plan;
      const art = usingArt();
      // 絵の取り込み・切り替え
      const artRow = h('div', { class: 'cf-art' });
      if (e.art) {
        artRow.appendChild(UI.field('図にするもの', h('div', { class: 'chips', role: 'radiogroup', 'aria-label': '図にするもの' },
          [['art', '自分の絵'], ['model', '自動の図']].map(([v, l]) => h('button', {
            type: 'button', class: 'chip' + ((art ? 'art' : 'model') === v ? ' active' : ''), 'aria-pressed': String((art ? 'art' : 'model') === v),
            onclick: () => { const fo = fig(); if (!fo.preset) fo.preset = r.preset; fo.source = v; changed(e); draw(); renderTools(); },
          }, l)))));
      }
      artRow.appendChild(h('div', { class: 'row wrap cf-art-btns' },
        btn(e.art ? '絵を差し替える' : '自分の絵を貼る', { small: true, icon: 'image', title: '自分で描いた生き物の絵（PNG・JPEG など）を選びます', onClick: async () => { const file = await UI.pickFile('image/png,image/jpeg,image/webp,image/gif,image/bmp'); if (file) takeArt(file); } }),
        btn('コピーした絵を貼る', { small: true, ghost: true, icon: 'copy', title: 'クリップボードの画像を貼ります（図の上で Ctrl+V でも貼れます）', onClick: pasteBtn }),
        h('label', { class: 'cf-check small' }, h('input', { type: 'checkbox', checked: clearPref(), onchange: (ev) => UI.lsSet('tsuzuri.artClear', ev.target.checked) }), '白い紙などの背景を透明にする')));
      if (e.art && art) {
        artRow.appendChild(h('div', { class: 'cf-row' },
          sel('「全長」の測り方', [['len', '絵の横幅を全長にする'], ['h', '絵の高さを身長にする']], e.art.by === 'h' ? 'h' : 'len', (v) => { e.art.by = v; changed(e); draw(); }),
          sel('比べるもの', C.COMPARE_LIST, f.compare || 'auto', (v) => set('compare', v)),
          h('div', { class: 'row wrap cf-art-btns' },
            btn('左右を反転', { small: true, ghost: true, icon: 'flip', onClick: () => { e.art.flip = !e.art.flip; changed(e); draw(); } }),
            btn('絵を外す', { small: true, ghost: true, icon: 'trash', onClick: () => {
              const old = e.art;
              delete e.art;
              if (e.figure) delete e.figure.source;
              changed(e); draw(); renderTools();
              toast('絵を外しました（自動の図に戻りました）', 'info', { label: '元に戻す', onClick: () => { e.art = old; fig().source = 'art'; changed(e); if (stage.isConnected) { draw(); renderTools(); } } });
            } }))));
      } else if (!e.art) {
        artRow.appendChild(h('p', { class: 'small muted cf-art-hint' }, '自分で描いた絵を貼ると、その絵を「全長」などの大きさで、人や乗り物と並べて表示します。画像は図の枠に落とすか、図の上で Ctrl+V でも貼れます。'));
      }
      tools.appendChild(artRow);
      if (!art) {
        const views = h('div', { class: 'chips', role: 'radiogroup', 'aria-label': '表し方' }, C.VIEWS.map(([v, l]) => h('button', {
          type: 'button', class: 'chip' + ((f.view || 'figure') === v ? ' active' : ''), 'aria-pressed': String((f.view || 'figure') === v),
          onclick: () => set('view', v, true),
        }, l)));
        tools.appendChild(h('div', { class: 'cf-row' },
          sel('体の形', Object.keys(C.PRESETS).map((k) => [k, C.PRESETS[k].label]), f.preset, (v) => { e.figure = keepView({ preset: v }); changed(e); draw(); renderTools(); }),
          sel('比べるもの', C.COMPARE_LIST, f.compare || 'auto', (v) => set('compare', v)),
          UI.field('表し方', views)));
        // 細かな形と色
        const more = h('details', { class: 'cf-more', ontoggle: (ev) => { open = ev.target.open; } });
        if (open) more.open = true;
        more.appendChild(h('summary', null, '形や色を細かく変える'));
        const grid = h('div', { class: 'cf-sliders' });
        SLIDERS.forEach(([k, label]) => {
          if ((SKIP[plan] || []).includes(k)) return;
          if (k === 'wing' && r.wings === 'none') return;
          const val = Math.round(r[k === 'head' ? 'headSize' : k] * 100);
          const out = h('span', { class: 'small muted cf-val' }, String(val));
          grid.appendChild(h('label', { class: 'cf-slider' }, h('span', null, label),
            h('input', { type: 'range', min: 0, max: 100, step: 1, value: val,
              oninput: (ev) => { out.textContent = ev.target.value; const fo = fig(); if (!fo.preset) fo.preset = r.preset; fo[k] = +ev.target.value / 100; changed(e); draw(); } }), out));
        });
        more.appendChild(grid);
        const opts = h('div', { class: 'cf-row' });
        if (!['serpent', 'fish', 'spider', 'blob'].includes(plan)) opts.appendChild(sel('角', C.OPTIONS.horns, r.horns, (v) => set('horns', v)));
        if (['quad', 'biped', 'bird', 'humanoid'].includes(plan)) {
          opts.appendChild(sel('翼', C.OPTIONS.wings, r.wings, (v) => set('wings', v, true)));
          if (r.wings !== 'none') opts.appendChild(sel('翼の姿勢', C.OPTIONS.wingPose, r.wingPose, (v) => set('wingPose', v)));
        }
        if (['quad', 'biped', 'serpent'].includes(plan)) opts.appendChild(sel('頭の数', C.HEADS_LIST.map((n) => [String(n), n === 1 ? '1つ' : n + 'つ']), String(r.heads), (v) => set('heads', +v)));
        if (['quad', 'biped', 'serpent', 'fish'].includes(plan)) opts.appendChild(sel('背', C.OPTIONS.ridge, r.ridge, (v) => set('ridge', v)));
        if (['quad', 'biped', 'serpent'].includes(plan)) opts.appendChild(sel('尾の先', C.OPTIONS.tailTip.filter((o) => !/fluke|fin|fan/.test(o[0])), r.tailTip, (v) => set('tailTip', v)));
        if (plan === 'fish') opts.appendChild(sel('尾びれ', C.OPTIONS.tailTip.filter((o) => /fluke|fin/.test(o[0])), r.tailTip, (v) => set('tailTip', v)));
        more.appendChild(opts);
        const swatch = (key, list, cur) => h('div', { class: 'swatches', role: 'radiogroup', 'aria-label': key === 'color' ? '体の色' : '腹・模様の色' },
          list.map((col) => h('button', { type: 'button', class: 'swatch' + (cur === col ? ' active' : ''), style: { background: col }, title: col, 'aria-label': col,
            onclick: () => set(key, col, true) })),
          h('input', { type: 'color', class: 'cf-color', value: cur, title: 'ほかの色', 'aria-label': 'ほかの色', onchange: (ev) => set(key, ev.target.value, true) }));
        more.appendChild(h('div', { class: 'grid-2' }, UI.field('体の色', swatch('color', C.COLORS, r.color)), UI.field('腹・模様の色', swatch('belly', C.BELLIES, r.belly))));
        more.appendChild(h('div', { class: 'row wrap' },
          btn('ひな形に戻す', { small: true, ghost: true, icon: 'undo', onClick: () => { e.figure = keepView({ preset: r.preset }); changed(e); draw(); renderTools(); } })));
        tools.appendChild(more);
      }
      // 保存・書き込み・AI
      const aiBtn = art ? null : btn('説明から形を決める（AI）', { small: true, ghost: true, icon: 'sparkles', title: '設定の文章を読んで、体の形・角・翼・色などをAIが選びます', onClick: async () => {
        if (!NS.AI || !NS.AI.hasKey()) { toast('AIを使うには、設定でAPIキーを入れてください', 'error'); return; }
        aiBtn.disabled = true;
        const label = aiBtn.textContent;
        aiBtn.textContent = NS.UI.tf('AIが考えています…');
        try {
          const res = await NS.AI.creatureShape(p, e);
          const nf = keepView({ preset: C.PRESETS[res.preset] ? res.preset : r.preset });
          ['neck', 'tail', 'legs', 'bulk', 'head', 'wing'].forEach((k) => { if (Number.isFinite(+res[k])) nf[k] = Math.max(0, Math.min(1, +res[k])); });
          if (Number.isFinite(+res.heads) && +res.heads >= 1) nf.heads = Math.max(1, Math.min(9, Math.round(+res.heads)));
          ['horns', 'wings', 'ridge', 'tailTip'].forEach((k) => { if (typeof res[k] === 'string' && /^[a-z]{1,16}$/i.test(res[k])) nf[k] = res[k]; });
          ['color', 'belly'].forEach((k) => { if (/^#[0-9a-f]{6}$/i.test(res[k] || '')) nf[k] = res[k]; });
          e.figure = nf;
          let msg = '説明から形を決めました';
          const filled = !e.fields.length && res.length && C.parseSize(res.length, units());
          if (filled) { e.fields.length = res.length; msg += `（全長は「${res.length}」にしました）`; }
          changed(e);
          if (filled) renderDetail();
          else if (stage.isConnected) { draw(); renderTools(); }
          toast(msg);
        } catch (err) {
          toast(err.message || String(err), 'error');
        } finally {
          aiBtn.disabled = false;
          aiBtn.textContent = label;
        }
      } });
      const pinBtn = btn(pinMode ? '書き込みを終える' : '書き込みを足す', { small: true, ghost: !pinMode, icon: 'marker', title: '図の上に番号の印を置いて、体のしくみや習性の説明を書き込みます', onClick: () => { pinMode = !pinMode; movePin = -1; draw(); renderTools(); if (pinMode) stage.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } });
      if ((e.pins || []).length >= 40 && !pinMode) pinBtn.disabled = true;
      tools.appendChild(h('div', { class: 'row wrap cf-actions' },
        pinBtn,
        btn('画像で保存（PNG）', { small: true, icon: 'download', onClick: () => saveFigure(e, 'png') }),
        btn('SVGで保存', { small: true, ghost: true, icon: 'download', onClick: () => saveFigure(e, 'svg') }),
        aiBtn));
      if (aiBtn && NS.AI) tools.appendChild(NS.AI.costLine('この生き物の設定', 'shape'));
    };
    box.append(h('h3', { class: 'form-section' }, '姿の図', h('span', { class: 'check-note' }, '体の形と大きさの設定から描きます。自分の絵も貼れます')), stage, note, pinList, tools);
    renderTools();
    // 図は、項目の欄を先に画面に出してから描く（開く操作を1つの長い処理にしないため。場所は先に取っておく）
    stage.classList.add('cf-pending');
    UI.afterPaint().then(() => { if (!drawn && stage.isConnected) draw(); });
    return box;
  }

  /** 生物ぜんぶを同じ縮尺で並べた「大きさくらべ」 */
  function lineupDialog() {
    const p = P();
    const C = NS.Creature;
    const units = (p.rules.units && p.rules.units.list) || [];
    const list = p.entries.filter((e) => e.type === 'creature');
    const stage = h('div', { class: 'cf-lineup' });
    try { UI.setHTML(stage, C.lineup(list, { width: 1100, height: 560, units })); } catch (err) { stage.textContent = NS.UI.tf('図を描けませんでした'); }
    const name = UI.safeFilename((p.title || '作品') + '_生物の大きさくらべ');
    UI.modal({
      title: '生物の大きさくらべ', wide: true,
      body: h('div', { class: 'stack' }, stage, h('p', { class: 'small muted' }, `${list.length}種の生物と人を、同じ縮尺で小さい順に並べています。大きさは各生物の「全長」などの設定から決めています（自分の絵を貼った生物はその絵で描きます）。`)),
      actions: [
        { label: 'SVGで保存', onClick: () => { UI.download(name + '.svg', C.lineup(list, { width: 2200, height: 1120, units }), 'image/svg+xml'); return false; } },
        { label: '画像で保存（PNG）', primary: true, onClick: () => { svgToPng(C.lineup(list, { width: 2200, height: 1120, units }), 2200, 1120, name); return false; } },
      ],
    });
  }

  /** SVG を PNG にして保存する */
  async function svgToPng(svg, W, H, name) {
    try {
      const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('画像を作れませんでした')); img.src = url; });
      const cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      cv.getContext('2d').drawImage(img, 0, 0, W, H);
      URL.revokeObjectURL(url);
      cv.toBlob((b) => { if (b) UI.download(name + '.png', b); else toast('画像を作れませんでした', 'error'); }, 'image/png');
    } catch (err) {
      toast(err.message || '画像を作れませんでした', 'error');
    }
  }

  /** 生物の図を PNG・SVG で保存 */
  async function saveFigure(e, kind) {
    const p = P();
    const C = NS.Creature;
    const W = 1800; const H = 1080;
    const svg = C.render(e, { width: W, height: H, view: C.figureOf(e).view, notes: true, units: (p.rules.units && p.rules.units.list) || [] });
    const name = UI.safeFilename(e.name || '生物');
    if (kind === 'svg') { UI.download(name + '.svg', svg, 'image/svg+xml'); return; }
    svgToPng(svg, W, H, name);
  }
  /**
   * 出番表：人物（や場所・用語・組織）が、どの話に何回出てくるかを一覧にする。
   * 退場・死亡したあとに名前が出る話、初登場より前に出る話には印を付ける。
   */
  let castType = 'character';
  let castSort = 'order';
  function castPane() {
    const p = P();
    const box = h('div', { class: 'entry-form cast-pane' });
    box.appendChild(h('h2', { class: 'pane-title' }, '出番表'));
    box.appendChild(h('p', { class: 'muted small' }, 'どの話にだれが何回出てくるか（名前・別名で数えます）。色が濃いほど多く出ています。マスを押すとその話を開きます。'));
    if (!p.chapters.length) { box.appendChild(h('p', { class: 'muted' }, 'まだ話がありません。')); return box; }
    if (!S.mentionCache) S.mentionCache = NS.Consistency.countMentionsByEntry(p.chapters.map((c) => c.body), p.entries);
    const counts = S.mentionCache;
    const chips = h('div', { class: 'chips' });
    const sortSel = h('select', { class: 'input cast-sort', 'aria-label': '並べ方', onchange: (e) => { castSort = e.target.value; render(); } },
      [['order', '並べた順'], ['total', '多く出ている順'], ['first', '初めて出た順'], ['last', '長く出ていない順']].map(([v, l]) => h('option', { value: v, selected: castSort === v }, l)));
    const wrap = h('div', { class: 'cast-wrap' });
    const notes = h('div', { class: 'cast-notes' });
    const render = () => {
      clear(chips);
      ['character', 'place', 'term', 'org', 'creature'].forEach((t) => {
        const n = p.entries.filter((e) => e.type === t).length;
        chips.appendChild(h('button', { type: 'button', class: 'chip' + (castType === t ? ' active' : ''), 'aria-pressed': String(castType === t),
          onclick: () => { castType = t; render(); } }, UI.tf(TYPE_LABEL[t]) + (n ? ' ' + n : '')));
      });
      clear(wrap);
      clear(notes);
      const nCh = p.chapters.length;
      const rows = p.entries.filter((e) => e.type === castType).map((e, idx) => {
        const per = counts.map((c) => c[e.id] || 0);
        const total = per.reduce((a, b) => a + b, 0);
        const first = per.findIndex((n) => n > 0);
        let last = -1;
        per.forEach((n, i) => { if (n > 0) last = i; });
        return { e, idx, per, total, first, last };
      });
      if (!rows.length) { wrap.appendChild(h('p', { class: 'muted' }, UI.tf('{kind}がまだ登録されていません。', { kind: UI.tf(TYPE_LABEL[castType]) }))); return; }
      const key = { order: (r) => r.idx, total: (r) => -r.total, first: (r) => (r.first < 0 ? 1e9 : r.first), last: (r) => (r.last < 0 ? -1 : r.last) };
      rows.sort((a, b) => key[castSort](a) - key[castSort](b) || a.idx - b.idx);
      const max = Math.max(1, ...rows.map((r) => Math.max(...r.per)));
      const warn = [];
      const table = h('table', { class: 'cast-table' },
        h('thead', null, h('tr', null,
          h('th', { class: 'cast-name', scope: 'col' }, TYPE_LABEL[castType]),
          p.chapters.map((c, i) => h('th', { scope: 'col', title: `第${i + 1}話 ${c.title || ''}` }, String(i + 1))),
          h('th', { scope: 'col', class: 'cast-total' }, '計'))),
        h('tbody', null, rows.map((r) => {
          const ap = r.e.appear || {};
          const from = +ap.from || 0;
          const until = +ap.until || 0;
          return h('tr', null,
            h('th', { scope: 'row', class: 'cast-name' }, h('button', { type: 'button', class: 'linkish', title: '設定を開く', onclick: () => { S.tab = r.e.type; lastTab = r.e.type; openEntry(r.e); renderTabs(); renderList(); } },
              h('span', { class: 'color-dot', style: { background: r.e.color || 'var(--line-strong)' } }), r.e.name)),
            r.per.map((n, i) => {
              const ch = i + 1;
              const after = until && ch > until && n > 0;
              const before = from && ch < from && n > 0;
              if (after) warn.push(UI.tf('{name}：第{until}話で{why}のはずが、第{ch}話に{n}回出てきます', { name: r.e.name, until, why: UI.tf(ap.reason || '退場'), ch, n }));
              if (before) warn.push(UI.tf('{name}：初登場は第{from}話のはずが、第{ch}話に{n}回出てきます', { name: r.e.name, from, ch, n }));
              const gone = until && ch > until && !n;
              const k = n ? 0.15 + 0.85 * (n / max) : 0;
              return h('td', {
                class: 'cast-cell' + (after || before ? ' bad' : '') + (gone ? ' gone' : ''),
                style: n && !(after || before) ? { background: `color-mix(in srgb, var(--accent) ${Math.round(k * 70)}%, transparent)` } : null,
                title: UI.tf('第{ch}話 {title}：{n}回', { ch, title: p.chapters[i].title || '', n })
                  + (after ? UI.tf('（第{ch}話で{why}）', { ch: until, why: UI.tf(ap.reason || '退場') }) : before ? UI.tf('（初登場は第{ch}話）', { ch: from }) : ''),
                tabindex: n ? 0 : null,
                onclick: n ? () => NS.App.navigate('write', { id: p.chapters[i].id }) : null,
                onkeydown: n ? (ev) => { if (ev.key === 'Enter') NS.App.navigate('write', { id: p.chapters[i].id }); } : null,
              }, n ? String(n) : (gone ? '†' : ''));
            }),
            h('td', { class: 'cast-total' }, String(r.total)));
        })));
      wrap.appendChild(table);
      // 気づいたこと：長く出てこない主要人物、一度も出てこない項目、設定との食い違い
      const tips = [];
      if (castType === 'character' && nCh >= 4) {
        rows.forEach((r) => {
          if (r.total < 3 || r.last < 0) return;
          const until = +(r.e.appear && r.e.appear.until) || 0;
          if (until) return;
          const away = nCh - 1 - r.last;
          if (away >= Math.max(3, Math.ceil(nCh * 0.3))) tips.push(`${r.e.name}：第${r.last + 1}話を最後に、${away}話出てきていません`);
        });
      }
      const never = rows.filter((r) => !r.total).map((r) => r.e.name);
      if (never.length) tips.push(UI.tf('まだ本文に出てこない{kind}：{list}', { kind: UI.tf(TYPE_LABEL[castType]), list: never.slice(0, 8).join('・') + (never.length > 8 ? UI.tf(' ほか{n}', { n: never.length - 8 }) : '') }));
      if (warn.length) notes.appendChild(h('div', { class: 'cast-warn' }, h('strong', null, '設定と違う登場'), h('ul', null, warn.slice(0, 12).map((w) => h('li', null, w)))));
      if (tips.length) notes.appendChild(h('div', { class: 'cast-tips' }, h('strong', null, '気づいたこと'), h('ul', null, tips.map((w) => h('li', null, w)))));
    };
    render();
    box.append(h('div', { class: 'row wrap cast-bar' }, chips, sortSel), notes, wrap,
      h('p', { class: 'muted small' }, '†：退場・死亡したあとの話。登場範囲は人物の「初登場」「退場・死亡」で決めます。'));
    return box;
  }

  // ───── 設定資料集（印刷・PDF） ─────
  const BOOK_SECTIONS = [
    ['character', '人物'], ['place', '場所'], ['term', '用語・アイテム'], ['org', '組織'], ['creature', '生物'], ['rules', '世界観ルール'], ['timeline', '年表'],
  ];
  function printBook() {
    const p = P();
    const prefs = UI.lsGet('tsuzuri.loreBook', {}) || {};
    const on = (k) => prefs[k] !== false;
    const boxes = {};
    const counts = { character: 0, place: 0, term: 0, org: 0, creature: 0 };
    p.entries.forEach((e) => { if (counts[e.type] != null) counts[e.type]++; });
    counts.timeline = p.timeline.length;
    const list = h('div', { class: 'book-opts' }, BOOK_SECTIONS.map(([k, label]) => {
      boxes[k] = h('input', { type: 'checkbox', checked: on(k) });
      const n = counts[k];
      return h('label', { class: 'check' }, boxes[k], label + (n != null ? `（${n}）` : ''));
    }));
    boxes.figures = h('input', { type: 'checkbox', checked: prefs.figures !== false });
    UI.modal({
      title: '設定資料集を印刷・PDF',
      body: h('div', { class: 'stack' },
        h('p', { class: 'small muted' }, '設定資料を本のように読める形で印刷します。印刷画面で「PDFに保存」を選ぶとPDFになります。'),
        list,
        h('label', { class: 'check' }, boxes.figures, '生物の姿の図を入れる')),
      actions: [{ label: 'キャンセル', ghost: true }, { label: '印刷する', primary: true, icon: 'printer', onClick: () => {
        const sel = {};
        Object.keys(boxes).forEach((k) => { sel[k] = boxes[k].checked; });
        UI.lsSet('tsuzuri.loreBook', sel);
        setTimeout(() => doPrintBook(sel), 80);
      } }],
    });
  }
  function bookRoot(p, sel) {
    const root = h('div', { class: 'lore-book' });
    const units = (p.rules.units && p.rules.units.list) || [];
    root.appendChild(h('section', { class: 'book-cover' },
      h('p', { class: 'book-kicker' }, '設定資料集'),
      h('h1', null, p.title || '無題'),
      p.synopsis ? h('p', { class: 'book-synopsis' }, p.synopsis) : null,
      h('p', { class: 'book-date' }, UI.fmtDate(Date.now()))));
    const kv = (rows) => h('dl', { class: 'book-kv' }, rows.filter((r) => r[1] && String(r[1]).trim()).map(([k, v]) => [h('dt', null, k), h('dd', null, String(v))]));
    BOOK_SECTIONS.forEach(([type, label]) => {
      if (!sel[type]) return;
      if (TYPE_LABEL[type]) {
        const items = p.entries.filter((e) => e.type === type);
        if (!items.length) return;
        const sec = h('section', { class: 'book-section' }, h('h2', null, label));
        // 生物が2種以上なら、はじめに大きさくらべの図
        if (type === 'creature' && sel.figures && NS.Creature && items.length >= 2) {
          const fig = h('div', { class: 'book-figure book-lineup' });
          try { UI.setHTML(fig, NS.Creature.lineup(items, { width: 1100, height: 560, units })); sec.appendChild(fig); } catch (err) { /* 図が描けなくても文章は出す */ }
        }
        items.forEach((e) => {
          const rows = [];
          if (e.aliases.length) rows.push(['別名', e.aliases.join('、')]);
          (SCHEMA[type] || []).forEach((f) => {
            if (!f.key) return;
            let v = e.fields[f.key];
            if (f.type === 'entry') v = entryName(p, v);
            else if (f.type === 'select') v = v ? fieldText(f, v) : '';
            rows.push([f.label, v]);
          });
          giftsOf(e).forEach((g) => rows.push([NS.People.giftTitle(g), NS.People.giftBody(g, '\n') || '（内容は未記入）']));
          e.custom.forEach((c) => rows.push([c.k || '（項目）', c.v]));
          e.relations.forEach((r) => {
            const t = entryName(p, r.targetId);
            if (t) rows.push(['→ ' + t, [r.note, r.calls ? `「${r.calls}」と呼ぶ` : ''].filter(Boolean).join('／') || '（関係あり）']);
          });
          if (type === 'creature') { const habs = habitatsOf(p, e); if (habs.length) rows.push(['地図のすみか', habs.map((x) => x.text).join('\n')]); }
          if (e.appear.from || e.appear.until) rows.push(['登場', `${e.appear.from ? '第' + e.appear.from + '話から' : ''}${e.appear.until ? '　第' + e.appear.until + '話で' + (e.appear.reason || '退場') : ''}`]);
          rows.push(['メモ', e.notes]);
          const card = h('article', { class: 'book-entry' },
            h('h3', null, e.name, e.reading ? h('span', { class: 'book-reading' }, e.reading) : null));
          if (type !== 'creature' && sel.figures && e.art && NS.Creature && NS.Creature.ART_RE.test(e.art.src || '')) {
            card.appendChild(h('img', { class: 'book-portrait' + (e.art.flip ? ' flip' : ''), src: e.art.src, alt: e.name + 'の絵' }));
          }
          if (type === 'creature' && sel.figures && NS.Creature) {
            const fig = h('div', { class: 'book-figure' });
            try { UI.setHTML(fig, NS.Creature.render(e, { width: 900, height: 520, units })); card.appendChild(fig); } catch (err) { /* 図が描けなくても文章は出す */ }
            const notes = NS.Creature.pinsOf(e);
            if (notes.length) card.appendChild(h('ol', { class: 'book-pins' }, notes.map((q) => h('li', null, String(q.t || '')))));
          }
          card.appendChild(kv(rows));
          sec.appendChild(card);
        });
        root.appendChild(sec);
      } else if (type === 'rules') {
        const lines = [];
        if (p.rules.world) lines.push('## 世界観', '', p.rules.world, '');
        LoreFormat.worldLines(p).forEach((x) => lines.push(x));
        if (p.rules.ng.length) { lines.push('## 作中で使わない言葉', ''); p.rules.ng.forEach((r) => lines.push(`- ${r.word}${r.reason ? '：' + r.reason : ''}${r.suggestion ? '（→' + r.suggestion + '）' : ''}`)); }
        if (!lines.some((x) => x.trim())) return;
        const sec = h('section', { class: 'book-section' }, h('h2', null, label));
        let ul = null;
        lines.forEach((ln) => {
          if (/^## /.test(ln)) { ul = null; sec.appendChild(h('h3', null, ln.slice(3))); } else if (/^- /.test(ln)) {
            if (!ul) { ul = h('ul'); sec.appendChild(ul); }
            ul.appendChild(h('li', null, ln.slice(2)));
          } else if (ln.trim()) { ul = null; sec.appendChild(h('p', null, ln)); }
        });
        root.appendChild(sec);
      } else if (type === 'timeline') {
        if (!p.timeline.length) return;
        const rows = NS.Timeline.rowsOf(p);
        const { periods, here } = timelineLayout(p);
        const tones = NS.Timeline.tones(rows);
        const cal = (q) => (calText(q) ? h('div', { class: 'book-then' }, `月日：${calText(q)}`) : null);
        const pace = (k) => [NS.Timeline.paceOf(rows[k]) ? h('div', { class: 'book-then' }, paceText(rows, k)) : null, cal(rows[k].cal)]; // 時間の進み方と、月日の決まり
        const kindOf = (t) => NS.Timeline.kindOf(NS.Timeline.kindsOf(p), t);
        const what = (t) => [kindOf(t) ? h('span', { class: 'book-kind' }, kindMark(kindOf(t)), h('span', { class: 'book-reading' }, NS.Timeline.kindName(kindOf(t)) + '　')) : null, h('strong', null, t.title || ''), t.place && entryName(p, t.place) ? h('span', { class: 'book-reading' }, '（' + entryName(p, t.place) + '）') : null, t.desc ? h('div', null, t.desc) : null];
        const table = (list) => h('table', { class: 'book-table' }, h('tbody', null, list.map((t) => h('tr', null, h('th', null, t.when || ''), h('td', null, what(t))))));
        const sec = h('section', { class: 'book-section' }, h('h2', null, label));
        if (!rows.length) UI.append(sec, [cal(p.timelineCal), table(p.timeline)]);
        else if (rows.length <= 4) {
          // 段を横に並べた表：上から下へ時間が進み、同じ行が同じころ。出来事のない段には、いつにあたるかを薄く書く
          sec.appendChild(h('table', { class: 'book-table book-rows' },
            h('thead', null, h('tr', null, rows.map((r, k) => h('th', { scope: 'col', class: 'tone-' + tones[k] }, NS.Timeline.rowName(rows, k), ...pace(k))))),
            h('tbody', null, periods.map((q) => h('tr', { class: q.same ? 'is-same' : null }, rows.map((r, k) => h('td', null, q.items.some((m) => m.r === k) ? q.items.filter((m) => m.r === k).map((m) => h('div', { class: 'book-event' }, m.t.when ? h('div', { class: 'book-when' }, m.t.when) : null, what(m.t)))
              : h('div', { class: 'book-then' }, (here(k, q) || {}).text || ''))))))));
        } else {
          rows.forEach((r, k) => { const own = periods.reduce((all, q) => all.concat(q.items.filter((m) => m.r === k).map((m) => m.t)), []); if (own.length) UI.append(sec, [h('h3', { class: 'tone-' + tones[k] }, NS.Timeline.rowName(rows, k)), ...pace(k), table(own)]); });
        }
        root.appendChild(sec);
      }
    });
    return root;
  }
  function doPrintBook(sel) {
    const root = bookRoot(P(), sel);
    UI.printRoot(root, ['printing-lore'], { font: '16px "Noto Serif JP"' });
  }

  NS.Lore = { TYPE_LABEL, TYPE_ICON, SCHEMA, BIBLE, newEntry, summaryList, printBook, bookRoot };
  NS.LoreFormat = LoreFormat;
  // 画像の取り込み（地図の「自分の素材」でも使う）
  V.artFromBlob = artFromBlob;
  NS.Views.lore = V;
})(window.Tsuzuri = window.Tsuzuri || {});
