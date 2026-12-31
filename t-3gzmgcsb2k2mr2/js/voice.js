if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — 読み上げの声（台詞を、人物ごとの声で読む）
 *
 * ・かぎかっこ（「」『』）の台詞は、話す人物ごとに声を変えて読む
 * ・地の文は、落ち着いた声（少し低く、少しゆっくり）で読む
 * ・だれの台詞か分からないものは、共通の声で読む
 * ・話し手は夢筆が予想する（js/consistency.js の attributeSpeakers を使う。設定資料の人物の名前が手がかり）
 *   予想が違っていたら、読み上げの帯から押して直せる。直した分は、この端末に覚えておく
 * ・声の作り方は、端末に入っている声（無料のもの）と、その「高さ（pitch）」「速さ（rate）」だけで分ける
 *   ダウンロードして使う AI の声は使わない。どこにも送らない（読み上げは、すべてこの端末の中で行う）
 *
 * 画面に依存しないので Node でも動く（tests/voice.test.js）。画面の側は js/views/editor.js
 */
(function (NS) {
  'use strict';

  /** 声の高さ（pitch）の決まり。SpeechSynthesis の pitch は 0〜2、ふつうは 1 */
  const PITCH_MIN = 0.6;
  const PITCH_MAX = 1.6;
  /** 速さの微調整（読み上げの速さ×この値）。人物どうしを聞き分けやすくする */
  const RATE_STEPS = [1, 0.95, 1.05, 0.92, 1.08, 0.97, 1.03];
  /** 人物の中での、高さのずらし方（同じ性別の人が続いても、同じ声にならないように） */
  const PITCH_STEPS = [0, 0.1, -0.1, 0.2, -0.2, 0.05, -0.05, 0.15, -0.15, 0.25];
  /** 地の文の声（落ち着いた声） */
  const NARR = { pitch: 0.95, rate: 0.95 };
  /** だれの台詞か分からないときの、共通の声 */
  const ANY = { pitch: 1.05, rate: 1 };

  const str = (v) => (v == null ? '' : String(v));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const round2 = (v) => Math.round(v * 100) / 100;

  // ───── 人物の声を決める ─────
  /** 性別の書き方から、男女を読む（「男」「男性」「♂」「女」「女性」「♀」。「男装の女性」は女性） */
  function sexOf(text) {
    const t = str(text).replace(/[\s　]/g, '');
    if (!t) return '';
    if (/女|♀|雌|メス| female|girl|woman/i.test(t)) return 'f';
    if (/男|♂|雄|オス|male|boy|man/i.test(t)) return 'm';
    return '';
  }
  /** 年齢の書き方から、おおよその年を読む（「17」「17歳」「16〜17」→ 17／16。数が無ければ null） */
  function ageOf(text) {
    const t = str(text).replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
    const m = /\d+/.exec(t);
    if (!m) return null;
    const n = parseInt(m[0], 10);
    return Number.isFinite(n) && n >= 0 && n < 1000 ? n : null;
  }
  /** 人物の、声の高さの基準（女性は高め・男性は低め・子どもは高め・年配は低め） */
  function basePitch(person) {
    const sex = sexOf(person && person.gender);
    const age = ageOf(person && person.age);
    let p = sex === 'f' ? 1.15 : sex === 'm' ? 0.85 : 1;
    if (age != null) {
      if (age <= 12) p += 0.15;
      else if (age >= 60) p -= 0.1;
    }
    return p;
  }

  /**
   * 人物ごとの声を決める。
   *  people … [{ id, name, gender, age }]（設定資料の人物。並び順のとおりに配る）
   *  voices … 端末に入っている声 [{ name, lang, localService, default }]（日本語のものだけ渡す）
   *  手で選んだ分（pick）があれば、それを優先する
   * 返り値 … { 人物ID: { voice, pitch, rate, why } }＋ narration と unknown
   */
  function cast(people, voices, pick) {
    const list = (voices || []).map((v) => (typeof v === 'string' ? { name: v } : v)).filter((v) => v && v.name);
    const std = list.find((v) => v.default) || list.find((v) => v.localService) || list[0] || null;
    const out = {};
    const used = {};
    (people || []).forEach((g, i) => {
      if (!g || !g.id) return;
      const sex = sexOf(g.gender);
      const base = basePitch(g);
      // 同じ基準の人が何人目か（高さをずらす順番）
      const key = sex + '|' + (base >= 1.2 ? 'hi' : base <= 0.8 ? 'lo' : 'mid');
      const nth = used[key] = (used[key] || 0) + 1;
      const pitch = clamp(base + PITCH_STEPS[(nth - 1) % PITCH_STEPS.length], PITCH_MIN, PITCH_MAX);
      const rate = RATE_STEPS[i % RATE_STEPS.length];
      const voice = list.length > 1 ? list[i % list.length].name : (std ? std.name : '');
      out[g.id] = { voice, pitch: round2(pitch), rate: round2(rate), sex, name: str(g.name) };
    });
    out.narration = { voice: std ? std.name : '', pitch: NARR.pitch, rate: NARR.rate, name: '地の文' };
    out.unknown = { voice: std ? std.name : '', pitch: ANY.pitch, rate: ANY.rate, name: 'だれの台詞か分からないとき' };
    // 手で選んだ分で上書き（声の名前・高さ・速さのどれでも）
    Object.keys(pick || {}).forEach((id) => {
      const p = pick[id];
      if (!p || !out[id]) return;
      if (p.voice && list.some((v) => v.name === p.voice)) out[id].voice = p.voice;
      if (Number.isFinite(p.pitch)) out[id].pitch = clamp(p.pitch, PITCH_MIN, PITCH_MAX);
      if (Number.isFinite(p.rate)) out[id].rate = clamp(p.rate, 0.5, 1.5);
      out[id].own = true;
    });
    return out;
  }

  // ───── 台詞と地の文に分ける ─────
  /** 直した話し手を覚えておくための印（本文が動いても分かるように、台詞の中身で覚える） */
  function fixKey(inner, nth) {
    return str(inner).replace(/[\s　]+/g, ' ').trim().slice(0, 24) + '#' + (nth || 1);
  }

  /**
   * 本文を「地の文」と「台詞」に分ける。
   *  a … Tsuzuri.Text.analyze(text) の結果
   *  speak … [{ start, end, entryId, method }]（Consistency.attributeSpeakers の結果。無くてもよい）
   *  fix … { 印: 人物ID または ''（分からない） }
   * 返り値 … [{ start, end, kind:'narr'|'line', who, sure, key }]（本文の順）
   */
  function split(a, speak, fix) {
    const out = [];
    const D = (a && a.dialogues) || [];
    const by = {};
    (speak || []).forEach((s) => { by[s.start] = s; });
    // 台詞ごとの印を、本文の順に先に作る（同じ台詞が2回あっても分けて覚えられるように）
    const seen = {};
    const keys = D.map((d) => {
      const inner = str(a.text || '').slice(d.innerStart, d.innerEnd);
      const k = inner.replace(/[\s　]+/g, ' ').trim().slice(0, 24);
      seen[k] = (seen[k] || 0) + 1;
      return fixKey(inner, seen[k]);
    });
    (a && a.sentences ? a.sentences : []).forEach((s) => {
      let at = s.start;
      D.forEach((d, di) => {
        if (d.end <= s.start || d.start >= s.end) return;
        const ds = Math.max(d.start, s.start);
        const de = Math.min(d.end, s.end);
        if (ds > at) out.push({ start: at, end: ds, kind: 'narr', who: null, sure: 1, key: '' });
        const sp = by[d.start];
        const key = keys[di];
        let who = sp ? sp.entryId : null;
        let sure = sp ? (sp.method === 'turn' || sp.method === 'near' ? 0.5 : sp.method === 'context' ? 0.6 : 1) : 0;
        if (key && fix && Object.prototype.hasOwnProperty.call(fix, key)) { who = fix[key] || null; sure = 2; }
        out.push({ start: ds, end: de, kind: 'line', who, sure, key, di });
        at = de;
      });
      if (at < s.end) out.push({ start: at, end: s.end, kind: 'narr', who: null, sure: 1, key: '' });
    });
    return out.filter((x) => x.end > x.start);
  }

  /**
   * 名前が書いていない台詞を、話の流れから予想して足す（確かさは低め：method 'turn'／'near'）
   *  ・同じ行の中で続く台詞は、同じ人が話していることが多い
   *  ・行が変わる台詞は、ふたりの会話なら、かわるがわる話していることが多い
   *  ・台詞だけの行が続くかたまりで、話し手が1人しか分からないときは、1つ飛ばしでその人にし、
   *    あいだは共通の声にする（かわるがわる話していることが多いため）
   *  ・だれも分からないかたまりは、すぐ前の地の文で「〇〇は（が）」と書かれている人を当てにする
   * 小説の話し手を見分けるときに昔から使われている考え方で、js/gather-speak.js の並びの見方と同じです。
   * まちがえることもあるので、確かさは低め（画面では「たぶん」）にし、押して直せるようにしています。
   */
  function turns(a, speak, mentions) {
    const D = (a && a.dialogues) || [];
    if (!D.length) return speak;
    const by = {};
    (speak || []).forEach((s) => { by[s.start] = s; });
    const who = D.map((d) => (by[d.start] ? by[d.start].entryId : null));
    const add = [];
    const put = (k, id, how) => { who[k] = id; add.push({ start: D[k].start, end: D[k].end, entryId: id, method: how || 'turn' }); };
    // その行は、台詞だけでできているか（地の文がまじっていないか）
    const paras = (a && a.paragraphs) || [];
    const onlyPara = paras.map((pa, pi) => {
      let rest = '';
      let at = pa.start;
      D.forEach((d) => { if (d.para !== pi) return; if (d.start > at) rest += String(a.text || '').slice(at, d.start); at = Math.max(at, d.end); });
      if (at < pa.end) rest += String(a.text || '').slice(at, pa.end);
      return !rest.replace(/[\s　]/g, '');
    });
    // 地の文で「〇〇は（が）」と書かれている人（行ごとに、最後に出てきた人）
    const C = NS.Consistency;
    const subjPara = {};
    (mentions || []).forEach((m) => {
      if (!m || !m.entryId || (a.inDialogue && a.inDialogue[m.start])) return;
      const an = C && C.afterName ? C.afterName(a.masked, m.end) : null;
      if (an && !/[はがも]/.test(an.next)) return;
      for (let i = 0; i < paras.length; i++) if (m.start >= paras[i].start && m.start < paras[i].end) { subjPara[i] = m.entryId; break; }
    });
    let i = 0;
    while (i < D.length) {
      let j = i;
      while (j + 1 < D.length && D[j + 1].para - D[j].para <= 1) j++;
      const only = true;
      let allOnly = true;
      for (let k = i; k <= j; k++) if (!onlyPara[D[k].para]) allOnly = false;
      // 同じ行で続く台詞は、同じ人
      for (let k = i + 1; k <= j; k++) if (!who[k] && who[k - 1] && D[k].para === D[k - 1].para) put(k, who[k - 1]);
      const known = [];
      for (let k = i; k <= j; k++) if (who[k] && known.indexOf(who[k]) < 0) known.push(who[k]);
      if (known.length === 2) {
        // ふたりの会話：かわるがわる
        for (let k = i; k <= j; k++) {
          if (who[k]) continue;
          if (k > i && who[k - 1]) put(k, known[0] === who[k - 1] ? known[1] : known[0]);
          else if (k === i && who[k + 1]) put(k, known[0] === who[k + 1] ? known[1] : known[0]);
        }
      } else if (allOnly && j - i >= 2 && only) {
        // 台詞だけの行が3つ以上続くかたまり
        let base = -1;
        for (let k = i; k <= j; k++) if (who[k]) { base = k; break; }
        if (base < 0) {
          // だれも分からない：すぐ前の地の文の「〇〇は（が）」を当てにする
          const pa = D[i].para;
          const id = subjPara[pa - 1] != null ? subjPara[pa - 1] : subjPara[pa - 2];
          if (id) { put(i, id, 'near'); base = i; }
        }
        if (base >= 0 && known.length <= 1) {
          const id = who[base];
          for (let k = i; k <= j; k++) if (!who[k] && ((k - base) % 2 === 0)) put(k, id, 'near');
        }
      }
      i = j + 1;
    }
    return (speak || []).concat(add);
  }

  /** 話し手を予想して、分けるところまで（画面から呼ぶ入り口） */
  function plan(text, a, entries, fix, opt) {
    const C = NS.Consistency;
    let speak = [];
    if (C && entries && entries.length) {
      try {
        const index = C.buildNameIndex(entries.filter((e) => e && e.type === 'character'));
        const mentions = C.findMentions(a.masked, index);
        speak = C.attributeSpeakers(a, mentions);
        if (!opt || opt.turns !== false) speak = turns(a, speak, mentions);
      } catch (e) { speak = []; }
    }
    return split(Object.assign({ text }, a), speak, fix);
  }

  /** その区切りで使う声（cast の結果から選ぶ） */
  function voiceFor(seg, C) {
    if (!seg) return C.narration;
    if (seg.kind === 'narr') return C.narration;
    if (seg.who && C[seg.who]) return C[seg.who];
    return C.unknown;
  }

  /** 声の説明（画面に出す短い文） */
  function why(v) {
    if (!v) return '';
    const p = v.pitch >= 1.2 ? '高め' : v.pitch <= 0.85 ? '低め' : 'ふつう';
    const r = v.rate > 1.02 ? '少し速め' : v.rate < 0.98 ? '少しゆっくり' : 'ふつうの速さ';
    return '高さ' + p + '・' + r;
  }

  NS.Voice = { cast, split, plan, turns, voiceFor, why, sexOf, ageOf, basePitch, fixKey, NARR, ANY, PITCH_MIN, PITCH_MAX, RATE_STEPS, PITCH_STEPS };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
