if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /**
 * 舞台の星の計算（NS.Planet）
 * 大きさ・重力・気圧・気温・大気から分かることを、公表されている式と数で出す。画面には触らない。
 * 使う単位：気圧・重力・大きさ・重さは「地球の何倍か」、気温は℃。
 *
 * もとにした資料（くわしくは README の「舞台の星の計算」）
 *   ・水が沸く温度 … 国際水・蒸気性質協会（IAPWS）の IF97、式31
 *   ・岩・鉄・氷の星の大きさと重さ … Fortney, Marley & Barnes 2007（ApJ 659, 1661）の式7・式8
 *   ・気圧と標高 … 国際標準大気
 *   ・人が要る酸素、宇宙服なしでは持たない気圧 … NASA の資料（NASA-STD-3001 など）
 *   ・金属などが溶ける・沸く温度 … 英国王立化学会の周期表、CoolProp の物性の表、米国地質調査所（溶岩）
 */
(function (NS) {
  'use strict';

  const ATM = 101325; // 1気圧（Pa）
  const K0 = 273.15;
  /** 小さな数も大きな数も、めやすとして読みやすい桁に（0.0062 → 0.006、1.234 → 1.2、123.4 → 120） */
  const about = (v) => {
    if (!(v > 0)) return 0;
    const e = Math.floor(Math.log10(v));
    const u = Math.pow(10, e - (v < 0.1 ? 0 : 1));
    return +(Math.round(v / u) * u).toPrecision(3);
  };

  // ───── 水が沸く温度 ─────
  const TS = [0, 1167.0521452767, -724213.16703206, -17.073846940092, 12020.82470247, -3232555.0322333, 14.91510861353, -4823.2657361591, 405113.40542057, -0.23855557567849, 650.17534844798];
  /** ここより気圧が低いと、水は液体でいられない（三重点 611.657Pa） */
  const LOW = 611.657 / ATM;
  /** 臨界点（22.064MPa・約374℃）。ここより熱いと、どんなに気圧が高くても、水は液体にならない */
  const HIGH = 22.064e6 / ATM;
  const CRITICAL = 373.946;
  /** 気圧 p（地球の何倍）で、水が沸く温度（℃）。液体でいられない低い気圧なら null */
  function boilC(p) {
    if (!(p >= LOW)) return null;
    if (p >= HIGH) return CRITICAL;
    const b = Math.pow(p * ATM / 1e6, 0.25);
    const e = b * b + TS[3] * b + TS[6];
    const f = TS[1] * b * b + TS[4] * b + TS[7];
    const g = TS[2] * b * b + TS[5] * b + TS[8];
    const d = 2 * g / (-f - Math.sqrt(f * f - 4 * e * g));
    return (TS[10] + d - Math.sqrt((TS[10] + d) * (TS[10] + d) - 4 * (TS[9] + TS[10] * d))) / 2 - K0;
  }
  /** 海の水（塩分 約3.5%）が凍りはじめる温度（℃） */
  const SEA_FREEZE = -1.9;

  // ───── 気圧と標高 ─────
  /** 地球で、気圧が p 倍になる標高（m）。国際標準大気（11km までは、1km ごとに 6.5℃ 下がる。その上は −56.5℃ のまま） */
  function altitudeOf(p) {
    if (!(p > 0)) return Infinity;
    if (p >= 1) return 0;
    const top = 0.223361; // 標高 11km の気圧
    return p >= top ? 44330.8 * (1 - Math.pow(p, 1 / 5.25588)) : 11000 + 6341.62 * Math.log(top / p);
  }

  // ───── 息をする空気 ─────
  const SHARE = 0.2095; // 地球の空気の、酸素の割合
  const VAPOR = 47 / 760; // 体温（37℃）で水が沸く気圧（47mmHg）。肺の中は、いつもこのぶんの水蒸気がある
  /** 「酸素が薄い（高い山の上のよう）」… 標高 約4,000m の山の上くらい（地球の平地の6割）とする */
  const THIN = 0.6;
  /** 「酸素が濃い」… 3割くらいとする（多すぎて体に毒かを見るときだけに使う） */
  const RICH = 0.3;
  /** ずっと吸っていてよい酸素の上限（0.5気圧ぶん）と、地球の空気で窒素に酔いはじめる気圧（深さ 約30m の海の中） */
  const O2_MAX = 0.5;
  const NARCOSIS = 4;
  /**
   * 舞台の空気。{ p: 気圧（真空なら0）, none: 息をする空気がない, bad: 'no-oxygen'|'toxic'|'',
   *   eq: 息のしやすさ（地球の空気なら、気圧が何倍の所と同じか）, alt: その標高（m）, o2: 酸素の量（気圧）,
   *   lack: 'vacuum'|'deadly'|'hard'|'thin'|'', much: 'narcosis'|'oxygen'|'', fire: 'easy'|'hard'|'', boil }
   */
  function air(st) {
    const kind = st.atmosphere;
    const p = kind === 'none' ? 0 : Math.max(0, +st.pressure || 0);
    const bad = kind === 'no-oxygen' || kind === 'toxic' ? kind : '';
    let eq = p; let o2 = p * SHARE;
    if (kind === 'thin') { eq = Math.min(p, THIN); o2 = eq * SHARE; }
    // 酸素が濃い星は、割合がどれだけかを決めていないので、足りるかどうかは、いちばん多い場合（全部が酸素）で見る
    if (kind === 'rich') { eq = Math.max(p, (Math.max(0, p - VAPOR) / SHARE) + VAPOR); o2 = p * RICH; }
    if (bad) { eq = 0; o2 = 0; }
    const none = p <= VAPOR;
    // 0.53倍 … 人が一年中暮らす町でいちばん高い所（標高 約5,100m）。0.33倍 … エベレストの頂上。0.75倍 … 標高 約2,400m（高山病が出はじめる高さ）
    const lack = none ? 'vacuum' : bad ? '' : eq < 0.33 ? 'deadly' : eq < 0.53 ? 'hard' : eq < 0.75 ? 'thin' : '';
    const much = none || bad ? '' : p >= NARCOSIS && kind !== 'rich' ? 'narcosis' : o2 > O2_MAX ? 'oxygen' : '';
    // 火：空気の酸素が約15%より下では燃え続けない。3割を超えると、燃えやすさが大きく上がる
    const fire = none || bad ? '' : kind === 'rich' ? 'easy' : kind === 'thin' && o2 / p < 0.15 ? 'hard' : '';
    return { p, none, bad, eq, alt: Math.round(altitudeOf(eq) / 100) * 100, o2, lack, much, fire, boil: boilC(p) };
  }
  /** 地球の平地とくらべた、空気の重さ（同じ混ざり方なら、気圧に比例し、絶対温度に反比例する。地球は15℃） */
  const airDensity = (p, tempC) => p * (15 + K0) / Math.max(20, tempC + K0);

  // ───── 星の大きさ・重さ・重力 ─────
  const poly = (m, a, b, c) => { const l = Math.log10(m); return a * l * l + b * l + c; };
  /** 重さ m の星の大きさ。rock(m, 岩の割合)：岩と鉄の星（0 は鉄だけ）。ice(m, 氷の割合)：氷と岩の星（1 は氷だけ） */
  const rock = (m, f) => poly(m, 0.0592 * f + 0.0975, 0.2337 * f + 0.4938, 0.3102 * f + 0.7932);
  const ice = (m, f) => poly(m, 0.0912 * f + 0.1603, 0.3330 * f + 0.7387, 0.4639 * f + 1.1193);
  const EARTHLIKE = 0.67; // 地球の、岩の割合（鉄の芯が約3分の1）
  /*
   * その大きさのときの重力。式が使えるのは、重さが地球の0.01倍から。小さい星は、押しつぶされていない物の重さで出す
   * （氷 1.0・岩 3.3・鉄 7.9 g/cm³。地球は 5.51）
   */
  function gravityOf(size, radius, loose) {
    const low = loose / 5.51 * size;
    let a = 0.01; let b = 1e5;
    if (radius(a) >= size) return low;
    for (let i = 0; i < 60; i++) { const m = Math.sqrt(a * b); if (radius(m) < size) a = m; else b = m; }
    return Math.max(low, a / size / size);
  }
  const made = new Map();
  /** その大きさの星の、ありえる重力：{ ice: 氷だけ, rock: 岩だけ, earth: 地球と同じ中身, heavy: 鉄が7割, iron: 鉄だけ } */
  function gravities(size) {
    const key = Math.round(size * 1e4);
    if (!made.has(key)) {
      if (made.size > 50) made.clear();
      made.set(key, {
        ice: gravityOf(size, (m) => ice(m, 1), 1),
        rock: gravityOf(size, (m) => rock(m, 1), 3.3),
        earth: gravityOf(size, (m) => rock(m, EARTHLIKE), 4),
        heavy: gravityOf(size, (m) => rock(m, 0.3), 5.7),
        iron: gravityOf(size, (m) => rock(m, 0), 7.9),
      });
    }
    return made.get(key);
  }
  /** 地球と同じ中身の星で、重力が g 倍になる大きさ */
  function sizeFor(g) {
    let a = 0.02; let b = 6;
    for (let i = 0; i < 40; i++) { const s = (a + b) / 2; if (gravities(s).earth < g) a = s; else b = s; }
    return (a + b) / 2;
  }
  /** 星を飛び出す速さ（秒速 km）。地球は 11.19 */
  const escapeKmS = (size, g) => 11.19 * Math.sqrt(size * g);
  /**
   * 空気が、長い年月のうちに宇宙へ逃げていく星か。暖かく、重力が弱い星ほど逃げやすい。
   * 絶対温度 ÷ 飛び出す速さ で見る：地球 26・タイタン（厚い空気がある）36・火星（ほとんど失った）42・月（ない）は 100 以上。
   * 金星のように、厚い空気で地面だけが熱い星でも、空の高い所は熱くないので、57℃より上は数えない
   */
  const leaks = (size, g, tempC) => Math.min(330, Math.max(3, tempC + K0)) / escapeKmS(size, g) > 50;
  /** 一日がこれより短いと、赤道では回る勢いが重力に勝つ（時間） */
  const shortestDay = (size, g) => 1.407 * Math.sqrt(size / g);

  // ───── 水ではない液体の海 ─────
  /*
   * [言葉, 名前, 溶ける℃, 1気圧で沸く℃, 気圧で沸く温度がどれだけ変わるか, 臨界点の℃（なければ0）]
   * 5つめは、蒸発の熱 ÷（気体定数 × 沸点）。大きいほど、気圧が変わっても沸く温度が変わりにくい
   */
  const LIQUIDS = [
    [/メタン/, 'メタン', -182.5, -161.5, 9.13, -82.6],
    [/エタン/, 'エタン', -182.8, -88.6, 9.7, 32.2],
    [/液体窒素|窒素/, '窒素', -210, -195.8, 8.8, -147],
    [/アンモニア/, 'アンモニア', -77.7, -33.3, 11.8, 132.4],
    [/アルコール|エタノール|酒/, 'アルコール', -114, 78.4, 13.5, 241.6],
    [/水銀/, '水銀', -38.8, 356.6, 11.3, 0],
    [/硫黄/, '硫黄', 115.2, 444.6, 9, 0],
    [/(?:^|[^黒亜])鉛/, '鉛', 327.5, 1749, 10.5, 0],
    [/銀/, '銀', 961.8, 2162, 12.5, 0],
    [/(?:^|[^白合])金(?!属)/, '金', 1064.2, 2836, 13, 0],
    [/鉄/, '鉄', 1538, 2861, 13, 0],
    [/溶岩|マグマ/, '溶岩', 1000, 3000, 13, 0],
  ];
  /** その気圧・気温で、海の液体が液体でいられるか：{ name, state: 'solid'|'liquid'|'gas', melt, boil }。知らない物なら null */
  function liquidAt(text, tempC, p) {
    const s = String(text || '');
    if (/硫酸|塩酸|硝酸/.test(s)) return null;
    const x = LIQUIDS.find((q) => q[0].test(s));
    if (!x) return null;
    const [, name, melt, b1, k, crit] = x;
    let boil = p > 0 ? 1 / ((1 - Math.log(p) / k) / (b1 + K0)) - K0 : -K0;
    if (!Number.isFinite(boil) || boil < -K0) boil = 1e4; // とても高い気圧で、式の外に出たとき
    if (crit && boil > crit) boil = crit;
    return { name, melt, boil, state: tempC >= boil || boil <= melt && tempC > melt ? 'gas' : tempC < melt ? 'solid' : 'liquid', calm: b1 > 300 };
  }

  // ───── 体の重さ ─────
  /**
   * 陸で体を支えられる重さのめやす（kg）。骨や筋肉の強さは「太さ」（長さの2乗）、体重は「長さの3乗 × 重力」で増えるので、
   * 重力が g 倍なら、支えられる重さは g の3乗ぶんの1になる。地球での上限は、100〜1,000t と見積もられている（少ないほうを使う）
   */
  const heaviest = (g) => 1e5 / (g * g * g);

  NS.Planet = {
    LOW, CRITICAL, SEA_FREEZE, VAPOR, THIN,
    about, boilC, altitudeOf, air, airDensity, gravities, sizeFor, escapeKmS, leaks, shortestDay, liquidAt, heaviest,
  };
})(globalThis.Tsuzuri = globalThis.Tsuzuri || {});
