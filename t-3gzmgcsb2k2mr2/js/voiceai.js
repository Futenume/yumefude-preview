if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — AI の声（人間らしい声で読み上げる）
 *
 * ・声は ZONOS3-Mini（Zyphra, Inc.）に最初から入っているものだけを使う
 *   － 実在の人の声は入れない。夢筆が使う声は、下の CATALOG に書いたものだけ
 *   － 置き場所から返ってきた声でも、CATALOG に無いものは出さない
 * ・AI の本体（約1GB）は、押したときだけ読み込む。2回目からは端末に残ったものを使う
 * ・読み上げも声づくりも、すべてこの端末の中で行う（本文はどこにも送らない）
 * ・動かない端末・まだ読み込んでいないときは、端末に入っている声で読む（js/voice.js）
 *
 * 画面に依存しない所（CATALOG・match・assign・sayOf）は Node でも動く（tests/voiceai.test.js）。
 * 画面の側は js/views/editor.js
 */
(function (NS) {
  'use strict';

  /** AI の本体の置き場所（公式の置き場所。設定で変えられる） */
  const BASE = 'https://huggingface.co/Zyphra/ZONOS3-Mini/resolve/main/web/';
  /** はじめて読み込む大きさ（本体＋声を音にする所。実測は models の確認ページで出す） */
  const SIZE = '約1GB';
  /** 組み立てた読み上げの部品（js/vendor/zonos/。決まりは js/vendor/THIRD_PARTY_LICENSES.txt） */
  const ENGINE = 'js/vendor/zonos/engine.js';

  /**
   * 夢筆で使う声。key は公式の一覧の名前（label）と合わせる。
   * sex は 'm'（男の人）'f'（女の人）。order が小さいほど先に割りあてる。
   * 並びは「となりどうしがはっきり違って聞こえる順」にしてある。
   */
  const CATALOG = [
    { key: 'Cillian', name: 'シリアン', sex: 'm', note: '落ち着いた男の人' },
    { key: 'Jett', name: 'ジェット', sex: 'm', note: '元気な男の人' },
    { key: 'Thaddeus', name: 'サディアス', sex: 'm', note: 'よく通る低い声' },
    { key: 'Wyatt', name: 'ワイアット', sex: 'm', note: '若い男の人' },
    { key: 'Rupert', name: 'ルパート', sex: 'm', note: 'かための男の人' },
    { key: 'American Male', name: 'アメリカの男の人', sex: 'm', note: 'ふつうの男の人' },
    { key: 'Imogen', name: 'イモージェン', sex: 'f', note: '落ち着いた女の人' },
    { key: 'Sakura', name: 'サクラ', sex: 'f', note: 'アニメ風の高い声' },
    { key: 'Morgana', name: 'モルガナ', sex: 'f', note: '低めの女の人' },
    { key: 'Savannah', name: 'サヴァンナ', sex: 'f', note: '明るい女の人' },
    { key: 'Willow', name: 'ウィロー', sex: 'f', note: 'ささやくような声' },
    { key: 'American Female', name: 'アメリカの女の人', sex: 'f', note: 'ふつうの女の人' },
    { key: 'British Female', name: 'イギリスの女の人', sex: 'f', note: '落ち着いた女の人' },
  ];

  /** 声を選ぶときに聴く、短い見本 */
  const SAMPLE = 'こんにちは。わたしの声は、これくらいの高さです。';

  const str = (v) => (v == null ? '' : String(v));
  /** 名前くらべ用に、小文字にして記号と空白を取る */
  const flat = (v) => str(v).toLowerCase().replace(/[\s_\-()（）]/g, '');

  /**
   * 置き場所から返ってきた声の一覧を、夢筆で使う形にする。
   * CATALOG に無い声（実在の人の名前が付いたものなど）は、ここで落とす。
   * list … [{ id, label }]（ZONOS3 の /v2/speakers が返す形）
   */
  function match(list) {
    const out = [];
    const used = {};
    (Array.isArray(list) ? list : []).forEach((v) => {
      if (!v || !v.id) return;
      const label = flat(v.label || v.name || '');
      if (!label) return;
      const hit = CATALOG.find((c) => {
        const k = flat(c.key);
        return label === k || label.indexOf(k) === 0;
      });
      if (!hit || used[hit.key]) return;
      used[hit.key] = true;
      out.push({ id: String(v.id), key: hit.key, name: hit.name, sex: hit.sex, note: hit.note });
    });
    out.sort((a, b) => CATALOG.findIndex((c) => c.key === a.key) - CATALOG.findIndex((c) => c.key === b.key));
    return out;
  }

  /** 男女べつの入れもの（順番は CATALOG のまま） */
  function pools(voices) {
    return { m: voices.filter((v) => v.sex === 'm'), f: voices.filter((v) => v.sex === 'f') };
  }

  /**
   * 人物ごとに、AI の声を割りあてる。
   * people … [{ id, name, gender, age }]（js/voice.js の sexOf・ageOf で男女と年を読む）
   * voices … match() の結果
   * pick   … 自分で選び直した分 { 人物ID: 声のID, narration: …, unknown: … }
   * 返り   … { narration, unknown, [人物ID]: { id, name, note, sex } }
   */
  function assign(people, voices, pick) {
    const V = NS.Voice || {};
    const sexOf = V.sexOf || (() => '');
    const ageOf = V.ageOf || (() => null);
    const list = Array.isArray(voices) ? voices : [];
    const out = {};
    if (!list.length) return out;
    const P = pools(list);
    const byId = (id) => list.find((v) => v.id === id) || null;
    const chosen = {};
    // 地の文と、だれの台詞か分からないとき（人物より先に決める。人物とは別の声にする）
    const narr = byId((pick || {}).narration) || P.m[0] || P.f[0];
    out.narration = narr;
    chosen[narr.id] = true;
    const un = byId((pick || {}).unknown) || list.find((v) => !chosen[v.id]) || narr;
    out.unknown = un;
    chosen[un.id] = true;
    // 人物（女の人は女の人の声、男の人は男の人の声から。足りなくなったら、また先頭から）
    const turn = { m: 0, f: 0 };
    const next = (sex) => {
      const pool = P[sex] && P[sex].length ? P[sex] : list;
      for (let n = 0; n < pool.length; n++) {
        const v = pool[(turn[sex] + n) % pool.length];
        if (!chosen[v.id]) { turn[sex] = (turn[sex] + n + 1) % pool.length; return v; }
      }
      const v = pool[turn[sex] % pool.length];
      turn[sex] = (turn[sex] + 1) % pool.length;
      return v;
    };
    (Array.isArray(people) ? people : []).forEach((p, i) => {
      if (!p || !p.id) return;
      const own = byId((pick || {})[p.id]);
      if (own) { out[p.id] = Object.assign({}, own, { name2: p.name }); chosen[own.id] = true; return; }
      let sex = sexOf(p.gender);
      const age = ageOf(p.age);
      // 男女が書いていない人は、交ごに当てる（子どもは、高いほうの声から）
      if (!sex) sex = (age != null && age <= 12) ? 'f' : (i % 2 ? 'f' : 'm');
      const v = next(sex);
      out[p.id] = Object.assign({}, v, { name2: p.name });
      chosen[v.id] = true;
    });
    return out;
  }

  /** その区切りで使う声（assign の結果から選ぶ。js/voice.js の voiceFor と同じ考え方） */
  function voiceFor(seg, cast) {
    if (!cast) return null;
    if (!seg || seg.kind === 'narr') return cast.narration || null;
    if (seg.who && cast[seg.who]) return cast[seg.who];
    return cast.unknown || cast.narration || null;
  }

  /** 声の説明（画面に出す短い文） */
  function why(v) {
    if (!v) return '';
    return v.name + (v.note ? '（' + v.note + '）' : '');
  }

  // ───── ここから下は、画面のある所だけで動く（AI の本体を読み込んで、声にする） ─────

  const state = { step: 'none', error: '', voices: [], mod: null, loading: null, gpu: null, gpuWhy: '' };
  /** 作った音を、少しだけ覚えておく（同じ文は作り直さない） */
  const CACHE_MAX = 60;
  const cache = new Map();

  const can = () => typeof window !== 'undefined' && typeof navigator !== 'undefined';
  /** この端末で使えるか（WebGPU が要る。1ファイル版では使えない） */
  function usable() {
    if (!can()) return false;
    if (window.location && window.location.protocol === 'file:') return false;
    return !!navigator.gpu;
  }
  /** 使えない理由（画面に出す文） */
  function whyNot() {
    if (!can()) return '';
    if (window.location && window.location.protocol === 'file:') return '1ファイル版では、AI の声は使えません。アプリや、サイトから開いたときに使えます。';
    if (!navigator.gpu) return 'この端末のブラウザは、AI の声に対応していません（WebGPU がありません）。Chrome を新しくすると、使えることがあります。';
    return state.gpuWhy;
  }

  /**
   * この端末の画面の部品（GPU）が、本当に使えるかを確かめる。
   * 約1GB を受け取る前に確かめるので、使えない端末で、むだな読み込みをしない。
   */
  async function check() {
    if (!can() || state.gpu !== null) return whyNot();
    const why = whyNot();
    if (why) return why;
    try {
      const ad = await navigator.gpu.requestAdapter();
      state.gpu = !!ad;
      if (!ad) state.gpuWhy = 'この端末の画面の部品（GPU）が、まだ対応していないようです。端末の声で読み上げます。';
    } catch (e) {
      state.gpu = false;
      state.gpuWhy = jp(e);
    }
    return state.gpuWhy;
  }

  /** 読み込みの失敗を、日本語にする */
  function jp(e) {
    const m = str(e && e.message ? e.message : e);
    if (/WebGPU is not available/i.test(m)) return 'この端末のブラウザは、AI の声に対応していません（WebGPU がありません）。';
    if (/No WebGPU adapter/i.test(m)) return 'この端末の画面の部品（GPU）が、まだ対応していないようです。';
    if (/Failed to fetch|NetworkError|Load failed|ERR_/i.test(m)) return 'AI の本体を受け取れませんでした。回線をつなぎ直して、もう一度お試しください。';
    if (/quota|Quota|space|storage/i.test(m)) return '端末の空きが足りないようです。いらないものを消してから、お試しください。';
    return m || '読み込めませんでした。';
  }

  /**
   * AI の本体（約1GB）を読み込む。押したときだけ呼ぶ。
   * onProgress … { loaded, total, fetched } を受け取る
   */
  function load(onProgress, opt) {
    if (state.step === 'ready') return Promise.resolve(state.voices);
    if (state.loading) return state.loading;
    const why = whyNot();
    if (why) { state.step = 'error'; state.error = why; return Promise.reject(new Error(why)); }
    state.step = 'loading';
    state.error = '';
    state.loading = (async () => {
      const bad = await check();
      if (bad) throw new Error(bad);
      const base = (opt && opt.base) || BASE;
      // 読み上げの部品（engine.js）。worker.js と codec-worker.js は、engine.js が隣から読み込む
      const url = new URL(ENGINE, location.href).href + (NS.VERSION ? '?v=' + NS.VERSION.id : '');
      const mod = state.mod || (state.mod = await import(url));
      await mod.engine.init((p) => { if (onProgress) onProgress(p); }, { base, cache: true });
      const r = await mod.localFetch('/v2/speakers');
      if (!r.ok) throw new Error('声の一覧を読めませんでした（' + r.status + '）');
      const j = await r.json();
      state.voices = match(j && j.data ? j.data : j);
      if (!state.voices.length) throw new Error('使える声が、置き場所にありませんでした。');
      state.step = 'ready';
      return state.voices;
    })().catch((e) => {
      state.step = 'error';
      state.error = jp(e);
      state.loading = null;
      throw e;
    });
    return state.loading.then((v) => { state.loading = null; return v; });
  }

  /** 1文を、その声で音にする（返り＝再生できるアドレス）。同じ文は作り直さない */
  async function say(text, voiceId, opt) {
    if (state.step !== 'ready' || !state.mod) throw new Error('まだ読み込んでいません。');
    const t = str(text).trim();
    if (!t) throw new Error('読む文がありません。');
    const key = voiceId + '\n' + t;
    if (cache.has(key)) return cache.get(key);
    const body = {
      text: t, language: 'ja', format: 'wav', stream: false,
      speaker_mode: 'reference', speaker_embedding_id: voiceId,
    };
    const r = await state.mod.localFetch('/v2/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-tts-session-id': 'yumefude' },
      body: JSON.stringify(body),
      signal: opt && opt.signal,
    });
    if (!r.ok) {
      let d = 'HTTP ' + r.status;
      try { const j = await r.json(); d = str((j && (j.error || j.message)) || d); } catch (e) { /* そのまま */ }
      throw new Error(d);
    }
    const url = URL.createObjectURL(await r.blob());
    cache.set(key, url);
    if (cache.size > CACHE_MAX) {
      const old = cache.keys().next().value;
      try { URL.revokeObjectURL(cache.get(old)); } catch (e) { /* 何もしない */ }
      cache.delete(old);
    }
    return url;
  }

  /** 覚えている音を捨てる（声を変えたときなど） */
  function clear() {
    cache.forEach((url) => { try { URL.revokeObjectURL(url); } catch (e) { /* 何もしない */ } });
    cache.clear();
  }

  NS.VoiceAI = {
    BASE, SIZE, ENGINE, CATALOG, SAMPLE,
    match, assign, voiceFor, why, pools, jp,
    usable, whyNot, check, load, say, clear,
    state,
    get step() { return state.step; },
    get error() { return state.error; },
    get voices() { return state.voices; },
  };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
