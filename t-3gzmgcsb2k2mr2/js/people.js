if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 人物の「種族・民族・国籍」と「ギフト・特別な力」の計算（画面には依存しないので Node でも動く。画面は js/views/people.js）
 *
 * 国籍に選べる国は、作品の中から集める
 *   ・地図の国（名前のある「領域」と、種類が「国名」の文字）。地図で国を足せば、すぐに選べる
 *   ・設定資料の「場所」と「組織」のうち、国のもの（種類が「国」「王国」「国家」など）
 *   ・舞台が日本なら「日本」、ほかの人物の国籍に書いてある国
 * 国籍は、国の名前をそのまま文字で持つ。書き出し・印刷・検索・AI でそのまま読めて、地図から国を消しても、書いた国籍は残る。
 * 国の名前を変えたときは、国籍もいっしょに変わる（follow）。どの国のことかは、開いている間だけ覚えておく（作品のデータには足さない）
 */
(function (NS) {
  'use strict';

  const str = (v) => (v == null ? '' : String(v));
  const isChar = (e) => !!e && e.type === 'character';

  // ───── 国籍の書き方（2つ以上は「／」で区切る） ─────
  /** 「エルミナ王国／日本（もとは、ガラン帝国）」→ 2つ。かっこの中の「、」では区切らない */
  function split(v) {
    const out = [];
    let depth = 0;
    let cur = '';
    for (const c of str(v)) {
      if (/[（(「『]/.test(c)) depth++;
      else if (/[）)」』]/.test(c)) depth = Math.max(0, depth - 1);
      if (!depth && /[／\/、,，\n]/.test(c)) { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur);
    return out.map((s) => s.trim()).filter(Boolean);
  }
  const join = (list) => list.join('／');
  /** 「日本（生まれはガラン帝国）」→「日本」。国の名前として比べるときに使う */
  const bare = (s) => str(s).replace(/（[^）]*）|\([^)]*\)/g, '').trim();
  /** 国籍に、その国が入っているか */
  const has = (v, name) => !!name && split(v).some((s) => bare(s) === name);
  /** 国籍に、その国を足す・外す（ほかに書いてあることは、そのまま残す。「なし」「無国籍」「不明」だけのときは、置きかえる） */
  function toggle(v, name) {
    const list = split(v);
    if (has(v, name)) return join(list.filter((s) => bare(s) !== name));
    return join(list.filter((s) => !/^(?:なし|無し|無国籍|不明|未定)$/.test(bare(s))).concat([name]));
  }
  /** 地図の国名は、字の間の空白や改行を取って比べる（英字の名前では、空白を1つ残す） */
  const clean = (name) => { const t = str(name).trim(); return /[A-Za-z]/.test(t) ? t.replace(/[\s　]+/g, ' ') : t.replace(/[\s　]+/g, ''); };

  // ───── 国を集める ─────
  // 国らしい名前（先に出す）と、国ではなさそうな土地の名前（後ろに回す。名前だけでは決められないので、消しはしない）
  const NATION = /(?:国|連邦|連合|同盟|自治領|自治区|公領|王領|皇領|幕府|王朝)$/;
  const LAND = /(?:大陸|地方|諸島|列島|群島|半島|山脈|山地|山|丘|峰|高原|平原|草原|平野|盆地|砂漠|荒野|湿原|湿地|沼地|沼|森林|森|樹海|密林|林|渓谷|谷|川|河|湖|海|洋|湾|海峡|岬|遺跡|迷宮|洞窟|すみか|縄張り)$/;
  const rankOf = (name, sure) => (sure || NATION.test(name) ? 0 : LAND.test(name) ? 2 : 1);
  /** 設定資料の「場所」「組織」が、国かどうか（種類の欄で見る。種類が空なら、名前の終わりで見る。「商人同盟」のような組織は国にしない） */
  function isNation(e) {
    if (!e || (e.type !== 'place' && e.type !== 'org')) return false;
    const kinds = str(e.fields && e.fields.kind).split(/[／\/・、,，\s　]+/).map(bare).filter(Boolean);
    if (kinds.length) return kinds.some((k) => /(?:国|国家|連邦|自治領|自治区|幕府|王朝)$/.test(k) && !/^天国$/.test(k));
    return /(?:国|連邦|幕府)$/.test(str(e.name)) && !/^(?:異国|外国|他国|天国|四国|全国)$/.test(str(e.name));
  }

  /**
   * 国籍に選べる国の一覧。同じ名前の国は1つにまとめる
   * → [{ name, rank, from:'stage'|'map'|'place'|'org'|'person', refs:[国の印], color, where, mapId, areaId, labelId, entryId }]
   * 国らしい順（rank 0 → 2）。同じ rank の中は、見つけた順（地図 → 場所 → 組織 → ほかの人物）
   */
  function countries(p, exceptId) {
    const list = [];
    const byName = new Map();
    const add = (name, rec, ref) => {
      name = clean(name);
      if (!name || name.length > 40) return;
      let c = byName.get(name);
      if (!c) { c = Object.assign({ name, refs: [] }, rec); byName.set(name, c); list.push(c); }
      else {
        c.rank = Math.min(c.rank, rec.rank);
        ['color', 'mapId', 'areaId', 'labelId', 'entryId'].forEach((k) => { if (!c[k] && rec[k]) c[k] = rec[k]; });
      }
      if (ref && !c.refs.includes(ref)) c.refs.push(ref);
    };
    const st = p.rules && p.rules.setting;
    if (st && (st.kind === 'japan' || st.kind === 'japan-past')) add('日本', { rank: 0, from: 'stage', where: '舞台の設定' });
    (p.maps || []).forEach((m) => {
      if (!m) return;
      const where = `地図「${str(m.name) || '名前なし'}」`;
      (m.areas || []).forEach((a) => {
        if (!a || a.creature || !clean(a.name)) return; // 生き物のすみかは国ではない
        add(a.name, { rank: rankOf(clean(a.name), a.gen === 'country' || !!a.nameLabel), from: 'map', where, color: a.color, mapId: m.id, areaId: a.id }, `area:${m.id}:${a.group || a.id}`);
      });
      (m.labels || []).forEach((l) => {
        if (!l || l.style !== 'region' || clean(l.text) === '地名') return; // 「地名」は、置いたばかりの文字
        add(l.text, { rank: LAND.test(clean(l.text)) ? 2 : 0, from: 'map', where, mapId: m.id, labelId: l.id }, `label:${m.id}:${l.id}`);
      });
    });
    ['place', 'org'].forEach((type) => (p.entries || []).forEach((e) => {
      if (e && e.type === type && isNation(e)) add(e.name, { rank: 0, from: type, where: type === 'org' ? '設定資料の「組織」' : '設定資料の「場所」', entryId: e.id }, `entry:${e.id}`);
    }));
    (p.entries || []).forEach((e) => {
      if (!isChar(e) || e.id === exceptId) return;
      split(e.fields && e.fields.nation).map(bare).filter(Boolean).forEach((n) => add(n, { rank: 0, from: 'person', where: `${str(e.name) || '名前なし'}の国籍` }));
    });
    return list.map((c, i) => [c, i]).sort((a, b) => a[0].rank - b[0].rank || a[1] - b[1]).map((x) => x[0]);
  }
  /** その国の国籍を持つ人物 */
  const peopleOf = (p, name) => (p.entries || []).filter((e) => isChar(e) && has(e.fields && e.fields.nation, clean(name)));

  // ───── 国の名前が変わったら、国籍も変える ─────
  // 作品ごとに「名前 → 国の印」を覚えておき、名前がなくなったのに国は残っているとき、名前が変わったと分かる
  const known = new Map(); // 作品の id → Map(名前 → [国の印])
  /**
   * 国の名前が変わっていたら、その国の国籍を持つ人物も直す。直したものを返す [{ from, to, ids, before }]
   * まだ同じ名前の国がほかに残っているとき（別の地図・場所など）は、変えない
   */
  function follow(p) {
    if (!p || !p.id) return [];
    const list = countries(p).filter((c) => c.refs.length);
    const now = new Map(list.map((c) => [c.name, c.refs]));
    const nameOf = new Map();
    list.forEach((c) => c.refs.forEach((r) => nameOf.set(r, c.name)));
    const old = known.get(p.id) || new Map();
    const done = [];
    old.forEach((refs, from) => {
      if (now.has(from)) return;
      const to = refs.map((r) => nameOf.get(r)).find(Boolean);
      if (!to) { now.set(from, refs); return; } // 消した・名前を空にした国。あとで名前が付いたら、そのとき直す
      const who = peopleOf(p, from);
      if (!who.length) return;
      const before = new Map(who.map((e) => [e.id, e.fields.nation]));
      who.forEach((e) => { e.fields.nation = join(split(e.fields.nation).map((s) => (bare(s) === from ? s.replace(from, () => to) : s)).filter((s, i, a) => a.indexOf(s) === i)); });
      done.push({ from, to, ids: who.map((e) => e.id), before });
    });
    known.set(p.id, now);
    return done;
  }
  /** follow で直した国籍を、元の書き方に戻す（そのあとで書き直した人物は、そのままにする） */
  function unfollow(p, done) {
    done.forEach((d) => (p.entries || []).forEach((e) => {
      if (isChar(e) && d.before.has(e.id) && has(e.fields.nation, d.to)) e.fields.nation = d.before.get(e.id);
    }));
  }

  // ───── 候補（この作品で、もう使っている言葉） ─────
  /** ほかの人物が、その欄に書いた言葉（多い順）→ [{ value, names }] */
  function used(p, key, exceptId) {
    const m = new Map();
    (p.entries || []).forEach((e) => {
      if (!isChar(e) || e.id === exceptId) return;
      const v = str(e.fields && e.fields[key]).trim();
      if (!v || v.length > 20) return;
      if (!m.has(v)) m.set(v, []);
      m.get(v).push(str(e.name) || '名前なし');
    });
    return [...m.entries()].map(([value, names], i) => ({ value, names, i })).sort((a, b) => b.names.length - a.names.length || a.i - b.i);
  }
  /** 同じ種族の平均寿命（ほかの人物・同じ名前の生物に書いてあるもの）→ [{ value, names }] */
  function livesOf(p, race, exceptId) {
    race = bare(race);
    if (!race) return [];
    const m = new Map();
    (p.entries || []).forEach((e) => {
      if (!e || e.id === exceptId) return;
      const f = e.fields || {};
      if (!(isChar(e) ? bare(f.race) === race : e.type === 'creature' && str(e.name).trim() === race)) return;
      const v = str(f.lifespan).trim();
      if (!v || v.length > 20) return;
      if (!m.has(v)) m.set(v, []);
      m.get(v).push(str(e.name) || '名前なし');
    });
    return [...m.entries()].map(([value, names]) => ({ value, names }));
  }

  // ───── 年齢と平均寿命 ─────
  // 日本人の平均寿命は、男 81.35年・女 87.33年（厚生労働省「令和7（2025）年簡易生命表」）。くらべるときの目安に、まん中の84年を使う
  const HUMAN = 84;
  const N = '[0-9]+(?:,[0-9]{3})*(?:\\.[0-9]+)?[万千百]?|[〇一二三四五六七八九十百千万]+';
  const U = '年|歳|才|[かヶカヵケ箇]?月|週間|日';
  const RE_YEARS = new RegExp(`(${N})\\s*(${U})?\\s*(?:[〜~\\-–—−]|から|ないし)\\s*(${N})\\s*(${U})|(${N})\\s*(${U})`, 'g');
  const RE_BARE = new RegExp(`^(?:約|およそ|だいたい|大体)?\\s*(${N})(?:\\s*(?:[〜~\\-–—−]|から)\\s*(${N}))?\\s*(?:ほど|くらい|ぐらい|前後|以上|以下|強|弱)?$`);
  const YEAR_OF = (u) => (/月/.test(u) ? 1 / 12 : u === '週間' ? 7 / 365.25 : u === '日' ? 1 / 365.25 : 1);
  function num(s) {
    const t = s.replace(/,/g, '');
    const m = t.match(/^(\d+(?:\.\d+)?)([万千百])?$/);
    if (m) return parseFloat(m[1]) * ({ 万: 1e4, 千: 1e3, 百: 1e2 }[m[2]] || 1);
    return NS.WorldRules ? NS.WorldRules.parseNum(t) : NaN;
  }
  /** 「80年ほど」「300〜400年」「三か月」→ { lo, hi }（年）。「不老不死」→ { endless: true }。「数百年」「人間の3倍」のように読めないものは null */
  function years(v) {
    const s = str(v).normalize('NFKC').trim();
    if (/不死|不老|永遠|無限|死なない|寿命(?:が|は)?(?:ない|無い|なし)/.test(s)) return { endless: true };
    const got = [];
    let m;
    RE_YEARS.lastIndex = 0;
    while ((m = RE_YEARS.exec(s))) {
      if (/[数何幾]$/.test(s.slice(0, m.index))) return null; // いくつか分からない
      if (m[1]) got.push(num(m[1]) * YEAR_OF(m[2] || m[4]), num(m[3]) * YEAR_OF(m[4])); else got.push(num(m[5]) * YEAR_OF(m[6]));
    }
    if (!got.length && (m = s.match(RE_BARE))) { got.push(num(m[1])); if (m[2]) got.push(num(m[2])); }
    if (!got.length || got.some((x) => !(x > 0))) return null;
    return { lo: Math.min(...got), hi: Math.max(...got) };
  }
  /** 年齢が、平均寿命のどのくらいか → { ratio, human（人間なら何歳くらいの割合か） }。どちらかが読めないときは null */
  function share(age, life) {
    // 「見た目は17歳（実年齢320歳）」は、実年齢のほうで
    const t = str(age);
    const at = t.search(/実年齢|実際|本当/);
    const a = years(at >= 0 ? t.slice(at) : t);
    const b = years(life);
    // 「人間は80年、エルフは1000年」のように、かけ離れた数が並ぶときは、どれのことか分からない
    if (!a || !b || a.endless || b.endless || a.hi > a.lo * 3 || b.hi > b.lo * 3) return null;
    const ratio = (a.lo + a.hi) / (b.lo + b.hi);
    return { ratio, human: Math.round(ratio * HUMAN), life: (b.lo + b.hi) / 2 };
  }

  // ───── ギフト・特別な力（異世界に生まれ変わるときなどに授かる力・スキル・生まれつきの力） ─────
  // 人物の gifts に [{ id, name, kind, effect, from, rank, limit, cost }]（全部、文字）で持つ
  // 種類の分け方は作品によって違うので、種類は自由に書ける。ここにあるのは、よく使われる呼び方と、その意味
  const GIFT_KINDS = [
    ['ギフト', '神様などから授かった力'],
    ['スキル', '練習や経験で身につけた力'],
    ['生まれつきの力', '生まれたときから持っている力'],
    ['加護', '神様や精霊に、続けて守られていること'],
  ];
  /** よくある力の例（名前・できること）。足したあとで、自分の作品に合わせて書き直せる */
  const GIFT_EXAMPLES = [
    ['鑑定', '見た人や物の、名前・性質・強さが分かる'],
    ['アイテムボックス', '別の空間に、物をしまったり取り出したりできる'],
    ['言語理解', '知らない言葉でも、聞いて、話して、読める'],
    ['全属性魔法', '火・水・風・土など、すべての属性の魔法を使える'],
  ];
  const GIFT_FIELDS = [['effect', 'できること'], ['from', 'だれから・いつ'], ['rank', '強さ・ランク'], ['limit', '使う条件・できないこと'], ['cost', '代償・弱点']];
  const giftText = (g, k) => str(g && g[k]).trim();
  /** 名前か中身が書いてある力だけ（種類を選んだだけのものは、まだ何の力か分からないので、一覧や書き出しには出さない） */
  const giftsOf = (e) => ((e && Array.isArray(e.gifts) && e.gifts) || []).filter((g) => g && ['name'].concat(GIFT_FIELDS.map((f) => f[0])).some((k) => giftText(g, k)));
  /** 「ギフト「鑑定」」「スキル」 */
  const giftTitle = (g) => (giftText(g, 'kind') || 'ギフト') + (giftText(g, 'name') ? `「${giftText(g, 'name')}」` : '');
  /** 「見た人や物の…が分かる／使う条件・できないこと：1日3回まで」。「できること」は、見出しを付けずに先頭に置く */
  const giftBody = (g, sep) => GIFT_FIELDS.map(([k, label]) => [k, label, giftText(g, k)]).filter((x) => x[2]).map(([k, label, v]) => (k === 'effect' ? v : `${label}：${v}`)).join(sep || '／');
  /** ほかの人物の力で使っている種類（多い順）と、よくある種類 */
  function giftKinds(p) {
    const n = new Map();
    (p.entries || []).forEach((e) => { if (isChar(e)) giftsOf(e).forEach((g) => { const k = giftText(g, 'kind'); if (k && k.length <= 20) n.set(k, (n.get(k) || 0) + 1); }); });
    const own = [...n.keys()].filter((k) => !GIFT_KINDS.some((x) => x[0] === k)).sort((a, b) => n.get(b) - n.get(a));
    return GIFT_KINDS.map((x) => x[0]).concat(own.slice(0, 4));
  }

  NS.People = {
    HUMAN, split, join, bare, clean, has, toggle, isNation, countries, peopleOf, follow, unfollow, used, livesOf, years, share,
    GIFT_KINDS, GIFT_EXAMPLES, GIFT_FIELDS, giftsOf, giftTitle, giftBody, giftKinds,
  };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
