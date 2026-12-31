// 「変わった所を、動かして見る」案内（tools/show.js・chapters.js）を、全部の話で最後まで動かして確かめる。
//   node tests/show.js <本番の夢筆のフォルダ> [all|walk|buttons|keep]
//  ・walk：スマホの縦・横、パソコンで、「順番に動かして見る」から全部の話を続けて見る。どの場面も言ったとおりに動く・
//    見せる所が説明の札にかくれない・札が画面からはみ出さない・キーボードが出ない・動くのは練習帳の中だけ・本番の保存は1文字も変わらない
//  ・buttons：止める・つづける・画面を押すと止まるだけ（下の物は押されない）・次へ・はじめから・終わる・Esc・スマホの「戻る」・一覧に戻る・動きを減らす設定
//  ・keep：見るたびに、例がはじめの形に戻る（練習帳は増えない）。見たあとに自分で書き直したものは、残る
//  ・この browser には端末の声が入っていないので、読み上げの話（voice）のために speechSynthesis をまねたものを入れる（本物の音は出さない）
const { chromium, devices } = require('playwright');
const path = require('path');
const { serve, snapshot, settled, changes, PREFIX } = require('./lib');
const app = path.resolve(process.argv[2] || '.'); const what = process.argv[3] || 'all';
let ok = 0; let ng = 0;
const assert = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m); } else { ng++; console.log('  ✗ ' + m); } };
const TALL = Object.assign({}, devices['Galaxy S9+'], { viewport: { width: 360, height: 740 }, screen: { width: 360, height: 740 } });
const SMALL = Object.assign({}, TALL, { viewport: { width: 360, height: 640 }, screen: { width: 360, height: 640 } });
const SIDE = Object.assign({}, TALL, { viewport: { width: 780, height: 360 }, screen: { width: 780, height: 360 } });
const PC = { viewport: { width: 1280, height: 800 } };

async function open(browser, base, dev, { rate = 0.05, calm = false } = {}) {
  const ctx = await browser.newContext(Object.assign({}, dev, calm ? { reducedMotion: 'reduce' } : {}));
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await ctx.addInitScript((rate) => {
    if (!/^http/.test(location.protocol)) return;
    window.OTAMESHI_SHOW_RATE = rate; if (localStorage.getItem('otameshi1:test')) return; localStorage.setItem('otameshi1:test', '1');
    for (const k of ['tourAutoStarted', 'tourOffered', 'tipsOff', 'renameNoticed']) localStorage.setItem('otameshi1:tsuzuri.' + k, 'true'); localStorage.setItem('otameshi1:tsuzuri.tutorialVer', '4');
  }, rate);
  // 端末の読み上げのまね（この browser には声が入っていないため。本物の音は出さない。1つ読むのに 1.2 秒かかるものとして、自分で読み終わる）
  await ctx.addInitScript(() => {
    if (!/^http/.test(location.protocol)) return;
    const V = window.__sp = { said: [], cur: null, timer: 0, paused: false, voices: [{ name: 'ja-A', lang: 'ja-JP', localService: true, default: true }, { name: 'ja-B', lang: 'ja-JP', localService: true }] };
    class U extends EventTarget {
      constructor(text) { super(); this.text = text; this.lang = 'ja-JP'; this.rate = 1; this.pitch = 1; this.voice = null; this.onend = null; this.onerror = null; }
    }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, writable: true, value: U });
    const done = () => { const u = V.cur; V.cur = null; V.timer = 0; if (u && u.onend) u.onend({}); };
    const fake = {
      getVoices: () => V.voices,
      speak(u) {
        V.said.push({ text: u.text, rate: u.rate, pitch: u.pitch, voice: u.voice ? u.voice.name : '' });
        V.cur = u; V.paused = false; V.timer = setTimeout(done, 1200);
      },
      cancel() { clearTimeout(V.timer); V.timer = 0; V.cur = null; V.paused = false; },
      pause() { if (V.cur && V.timer) { clearTimeout(V.timer); V.timer = 0; } V.paused = true; },
      resume() { if (V.cur && V.paused && !V.timer) V.timer = setTimeout(done, 1200); V.paused = false; },
      addEventListener() {},
      removeEventListener() {},
      get speaking() { return !!V.cur; },
      get paused() { return !!V.paused; },
    };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => fake });
  });
  const t = { ctx, touch: !!dev.hasTouch, errs: [] };
  t.page = await ctx.newPage(); t.page.on('pageerror', (e) => t.errs.push(e.message));
  t.page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load/.test(m.text())) t.errs.push(m.text()); });
  await t.page.goto(base + PREFIX); await t.page.waitForSelector('.otameshi-note'); await t.page.waitForFunction(() => !document.querySelector('.boot'));
  /** 押す。一覧が描き直されて、押すものがちょうど入れかわったときは、もう一度さがして押す */
  t.press = async (sel) => {
    const l = typeof sel === 'string' ? t.page.locator(sel).first() : sel;
    for (let i = 0; ; i++) {
      try { await l.scrollIntoViewIfNeeded(); break; } catch (e) { if (i > 4 || !/not attached/.test(e.message)) throw e; await t.page.waitForTimeout(150); }
    }
    if (t.touch) await l.tap(); else await l.click();
  };
  t.state = () => t.page.evaluate(() => OTAMESHI_SHOW.state());
  t.until = (f, arg, ms) => t.page.waitForFunction(f, arg, { timeout: ms || 60000 }).then(() => true, () => false);
  /** f の場面まで進むのを待つ */
  t.step = (i) => t.until((i) => { const s = OTAMESHI_SHOW.state(); return s && !s.loading && !s.intro && s.i === i; }, i);
  t.list = () => t.page.evaluate(async () => (await Tsuzuri.Store.listProjects()).map((p) => p.title).sort());
  return t;
}
/** 動いている間の様子を、ページの中で見張る（札と見せる所の重なり・はみ出し・入力欄に入っていないか・練習帳か） */
const watch = (page) => page.evaluate(() => {
  const W = window.__w = { over: [], out: [], typed: [], other: [], says: {}, steps: 0 }; let last = '';
  const see = () => {
    const s = OTAMESHI_SHOW.state(); if (!s || s.loading) return;
    const at = s.key + (s.i + 1); const c = document.querySelector('.show-card').getBoundingClientRect(); const ring = document.querySelector('.show-ring');
    if (/^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) W.typed.push(at);
    if (Tsuzuri.App.project && !Tsuzuri.App.project.practice) W.other.push(at);
    if (s.done || s.intro) return;
    W.says[at] = s.say; if (at !== last) { last = at; W.steps++; }
    const now = document.querySelector('.show-card').getAnimations().length; if (now) return; // 札が動いている途中は、数えない
    if (c.left < 0 || c.top < 0 || c.right > innerWidth + 1 || c.bottom > innerHeight + 1) W.out.push(at + ` ${Math.round(c.left)},${Math.round(c.top)},${Math.round(c.right)},${Math.round(c.bottom)}`);
    if (!ring.hidden) { const r = ring.getBoundingClientRect(); const x = Math.min(r.right, c.right) - Math.max(r.left, c.left); const y = Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top); if (x > 4 && y > 4 && x * y > r.width * r.height * 0.25) W.over.push(`${at} ${Math.round(x)}×${Math.round(y)}`); }
  };
  window.__t = setInterval(see, 25);
});

async function walk(browser, base, dev, name) {
  console.log('全部の話を、続けて見る（' + name + '）');
  const t = await open(browser, base, dev); const { page } = t;
  const prod = await t.ctx.newPage(); await prod.goto(base + '/1843/index.html'); await prod.waitForFunction(() => window.Tsuzuri && Tsuzuri.App && Tsuzuri.App.route);
  await prod.locator('.tour-welcome-pop .tour-later').click({ timeout: 8000 }).catch(() => {});
  await prod.evaluate(async () => { const p = Tsuzuri.Store.newProject('本番の大事な作品'); p.chapters[0].body = '消えてはいけない。'; await Tsuzuri.Store.saveProject(p); });
  await prod.waitForTimeout(500); await prod.close(); const before = await settled(t.ctx, base); await page.bringToFront();
  const list = await page.evaluate(() => ({ all: document.querySelector('.show-all').textContent, li: [...document.querySelectorAll('.show-list li')].map((l) => ({ key: l.dataset.show, h: Math.min(...[...l.querySelectorAll('.btn')].map((b) => b.getBoundingClientRect().height)), n: l.querySelectorAll('.btn').length, what: l.querySelector('.show-what').textContent })), live: OTAMESHI_INFO.live || [], shows: OTAMESHI_INFO.shows, wide: document.documentElement.scrollWidth <= innerWidth }));
  const keys = list.li.map((l) => l.key);
  assert(keys.length === list.shows.length && list.li.every((l) => l.n === 2 && l.h >= 44 && l.what) && list.wide, `一覧に ${keys.length} 個の話が並び、どれも「動かして見る」「自分でさわる」が選べる`);
  const first = keys.findIndex((k) => list.live.includes(k));
  const head = first > 0 ? keys.slice(0, first) : keys; const tail = first > 0 ? keys.slice(first) : []; // 新しいもの → もう本番に出たもの（別の組）
  assert(list.all.includes(`（${head.length}${head.length < 10 ? 'つ' : '個'}・`), `上のボタンは、新しいものだけを続けて見せる（${list.all}）`);
  const none = await page.locator('.show-none').count();
  if (first === 0) assert(none === 1 && keys.every((k) => list.live.includes(k)) && await page.locator('.show-live').count() === 0 && !/変わった所/.test(list.all), '動かして見る案内に新しいものがないときは、その旨（新しいところは文で書いてある／いまは何もない）が出る');
  else assert(!none && (first < 0 || keys.slice(first).every((k) => list.live.includes(k)) && await page.locator('.show-live').count() === 1), '今回の新しいものが先・もう本番に出たものは、分けて下に並ぶ');
  await watch(page); await t.press('.show-all');
  for (const [i, key] of keys.entries()) {
    if (tail[0] === key) { await t.press('.show-home'); await page.waitForSelector('.show-list'); await t.press(`.show-list li[data-show=${key}] .show-go`); }
    const done = await t.until((k) => { const s = OTAMESHI_SHOW.state(); return !s || (s.key === k && s.done); }, key, 90000); const s = await t.state();
    assert(done && s && s.done && s.key === key && s.log.length === s.n && s.log.every(Boolean), `「${key}」が、最後まで、言ったとおりに動く（${s ? s.log.map((x) => (x ? '○' : '×')).join('') : '途中で終わった'}）`);
    if (!s) break;
    const next = page.locator('.show-next'); if (i < keys.length - 1 && i !== head.length - 1) await t.press(next); else assert(await next.count() === 0, `「${key}」で終わり。「次」は出ない`);
  }
  const w = await page.evaluate(() => { clearInterval(window.__t); return window.__w; }); const uniq = (a) => [...new Set(a)];
  assert(!w.out.length, '説明の札は、いつも画面の中にある ' + uniq(w.out).slice(0, 4).join(' / '));
  assert(!w.over.length, '見せる所が、説明の札にかくれない ' + uniq(w.over).slice(0, 6).join(' / '));
  assert(!w.typed.length && !w.other.length, '書く欄に勝手に入らない（スマホのキーボードが出ない）・動くのは練習帳だけ ' + uniq(w.typed.concat(w.other)).join());
  const long = Object.entries(w.says).filter(([, s]) => s.length > 56 || !/。$/.test(s)); assert(!long.length && w.steps >= keys.length * 3, `説明は、どれも56字まで（${w.steps}場面）` + long.map(([k, s]) => ` ${k} ${s.length}字`).join());
  await t.press('.show-home'); await page.waitForSelector('.show-list');
  const end = await page.evaluate(() => ({ seen: document.querySelectorAll('.show-seen .icon').length, over: !!document.querySelector('.show-root'), top: Math.round(document.querySelector('.otameshi-new').getBoundingClientRect().top), pads: [...document.querySelectorAll('[style*="padding-bottom"]')].length, all: document.querySelector('.show-all').textContent }));
  assert(end.seen === keys.length && !end.over && end.pads === 0 && /順番に/.test(end.all), `一覧に戻ると、${end.seen}つとも「見ました」になり、案内の跡が残らない`);
  assert(!(await page.locator('.home-news.is-new').count()), '「お知らせ」の「新着」も消えている');
  const now = await snapshot(t.ctx, base); assert(now.prod === before.prod, '本番の保存は、1文字も変わらない ' + (now.prod === before.prod ? '' : changes(before.prod, now.prod).join(' / ')));
  assert(!t.errs.length, 'エラーなし ' + uniq(t.errs).join(' / ')); await t.ctx.close();
}

async function buttons(browser, base) {
  console.log('案内のボタン（スマートフォン）');
  let t = await open(browser, base, TALL, { rate: 0.35 }); const { page } = t;
  const go = async (key) => { await page.evaluate(() => { OTAMESHI_SHOW.stop(); Tsuzuri.App.navigate('home'); }); await t.press(`.show-list li[data-show=${key}] .show-go`); await t.until(() => { const s = OTAMESHI_SHOW.state(); return s && !s.loading; }); };
  await go('dots'); let s = await t.state();
  assert(s.intro && /ひとりでに動きます/.test(await page.locator('.show-say').textContent()), 'はじめて見るときは、これから何が起きるかを、先に言う');
  await t.press('.show-skip'); assert(await t.step(0), '「次へ」で、すぐ始まる');
  // 止める → 進まない → つづける
  await t.press('.show-play'); s = await t.state(); const open0 = await page.locator('.tlb-panel').count(); await page.waitForTimeout(2500); let s2 = await t.state();
  assert(s.paused && s2.paused && s2.i === s.i && await page.locator('.tlb-panel').count() === open0 && await page.locator('.show-play').textContent() === '続ける', '「止める」で止まる（待っても、進まない）');
  const sizes = await page.evaluate(() => [...document.querySelectorAll('.show-tools .btn')].map((b) => { const r = b.getBoundingClientRect(); return [Math.round(r.height), Math.round(r.top)]; }));
  assert(sizes.every((x) => x[0] >= 44) && new Set(sizes.map((x) => x[1])).size === 1, '4つのボタンは、360px の画面でも1列に収まり、どれも 44px 以上');
  await t.press('.show-play'); assert(await t.until(() => document.querySelectorAll('.tlb-panel').length === 1), '「続ける」で、止めた所から続く');
  // 動いている間に、画面を押す
  await t.step(1); const tap = await page.evaluate(() => {
    // いま見えていて、まだ開いていない丸（案内が次に押す丸ではないもの）
    const ring = document.querySelector('.show-ring').getBoundingClientRect();
    const c = [...document.querySelectorAll('#view .tlb-card[aria-expanded=false]')].find((e) => { const r = e.getBoundingClientRect(); const x = r.left + r.width / 2; const y = r.top + r.height / 2; const over = document.elementsFromPoint(x, y).some((o) => o === e || e.contains(o)); return over && Math.abs(x - ring.left - ring.width / 2) > 30; });
    if (!c) return null; window.__c = c; const r = c.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2];
  });
  await page.touchscreen.tap(...(tap || [180, 300])); await page.waitForTimeout(300); s = await t.state();
  assert(tap && s.paused && await page.evaluate(() => window.__c.getAttribute('aria-expanded') === 'false'), '動いている間に画面を押すと、止まるだけ（指の下にある丸は、開かない）');
  // はじめから
  await t.press('.show-again'); await t.until(() => { const x = OTAMESHI_SHOW.state(); return x && !x.loading && x.i === 0; }); s = await t.state();
  assert(s.i === 0 && !s.paused && !s.intro && await page.locator('.tlb-panel').count() === 0, '「はじめから」で、例も、はじめの形に戻って始まる（前置きは、くり返さない）');
  // 終わる → そのままさわれる
  await t.step(1); await t.press('.show-stop'); await page.waitForTimeout(300);
  assert(await t.state() === null && await page.locator('.show-root').count() === 0 && await page.evaluate(() => Tsuzuri.App.route) === 'lore', '「終わる」で、案内だけが消える。画面はそのまま');
  await page.touchscreen.tap(...(await page.evaluate(() => { const e = [...document.querySelectorAll('#view .tlb-zoom')].find((x) => x.textContent.trim() === '最大'); e.scrollIntoView({ block: 'center', behavior: 'instant' }); const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })));
  assert(await t.until(() => [...document.querySelectorAll('#view .tlb-zoom')].find((x) => x.textContent.trim() === '最大').getAttribute('aria-pressed') === 'true', null, 3000), '終わったあとは、ふつうにさわれる');
  // Esc と、スマホの「戻る」：お知らせを開いたところで終わらせても、案内だけが終わる
  await go('news'); if (await page.evaluate(() => OTAMESHI_SHOW.state().intro)) await t.press('.show-skip');
  await t.step(1); await page.keyboard.press('Escape'); await page.waitForTimeout(200);
  assert(await t.state() === null && await page.locator('.news').count() === 1, 'Esc で、案内だけが終わる（開いている「お知らせ」は、そのまま）');
  await page.evaluate(() => document.querySelectorAll('.modal-overlay').forEach((o) => o.remove()));
  await go('dots'); const back = await page.evaluate(() => { const w = document.querySelector('.show-root')._closeWatcher; if (!w) return 'なし'; const at = Tsuzuri.App.route; w.requestClose(); return at + '→' + Tsuzuri.App.route + (OTAMESHI_SHOW.state() ? '（続いている）' : ''); });
  assert(back === 'lore→lore', 'スマホの「戻る」でも、案内だけが終わる（前の画面へは戻らない） ' + back);
  // 設定を開く話：終わったあとは設定が開いたまま（自分でさわれる）。次の話に進むときと、一覧に戻るときは、閉じてから
  const open1 = () => page.evaluate(() => [document.querySelectorAll('.modal-overlay').length, (document.querySelector('.modal-overlay h2') || {}).textContent || ''].join());
  await page.evaluate(() => { window.OTAMESHI_SHOW_RATE = 0.05; }); await go('aicost'); await t.until(() => { const s = OTAMESHI_SHOW.state(); return s && s.done; }); const st1 = await open1();
  await t.press('.show-next'); await t.until(() => { const s = OTAMESHI_SHOW.state(); return s && s.key === 'news' && !s.loading; }); const st2 = await page.evaluate(() => [...document.querySelectorAll('.modal-overlay h2')].map((e) => e.textContent).join());
  await go('aicost'); await t.until(() => { const s = OTAMESHI_SHOW.state(); return s && s.done; }); await t.press('.show-home'); await page.waitForSelector('.show-list'); await page.waitForTimeout(200); const st3 = await open1();
  assert(st1 === '1,設定' && !/設定/.test(st2) && st3 === '0,', `設定を開く話のあと、設定は開いたまま。次の話・一覧に移るときは、閉じる（${[st1, st2 || '-', st3].join(' → ')}）`);
  await page.evaluate(() => { window.OTAMESHI_SHOW_RATE = 0.35; });
  // 途中で画面が変わったとき（ほかのタブでの操作など）は、おかしな所を押さずに終わる
  await go('dots'); await t.step(0); await page.evaluate(() => Tsuzuri.App.navigate('home'));
  assert(await t.until(() => !OTAMESHI_SHOW.state(), null, 20000) && /画面が変わった/.test(await page.evaluate(() => (document.querySelector('#toast') || {}).textContent || '')), '途中で画面が変わったら、知らせて終わる（関係のない所を押さない）');
  // 自分でさわる
  await page.evaluate(() => Tsuzuri.App.navigate('home')); await t.press('.show-list li[data-show=dots] .show-own'); await page.waitForSelector('#view .tlb-card');
  assert(await t.state() === null && await page.evaluate(() => Tsuzuri.App.project.practice && /年表/.test(Tsuzuri.App.project.title)), '「自分でさわる」は、同じ例を、動かさずに開く');
  assert(!t.errs.filter((e) => !/見つかりませんでした/.test(e)).length, 'エラーなし ' + t.errs.join(' / ')); await t.ctx.close();

  console.log('動きを減らす設定の端末');
  t = await open(browser, base, TALL, { rate: 0.3, calm: true });
  await t.press('.show-list li[data-show=dots] .show-go'); await t.until(() => { const s = OTAMESHI_SHOW.state(); return s && !s.loading; }); await t.press('.show-skip');
  await t.until(() => !document.querySelector('.show-hand').hidden); const moves = new Set();
  for (let i = 0; i < 40; i++) moves.add(await t.page.evaluate(() => { const r = document.querySelector('.show-hand').getBoundingClientRect(); return Math.round(r.left / 6) + ',' + Math.round(r.top / 6); }));
  assert(moves.size <= 4, `指の印は、すべらずに、押す所に出る（位置の数 ${moves.size}）`); await t.ctx.close();

  console.log('キーボードだけ（パソコン）');
  t = await open(browser, base, PC, { rate: 0.4 }); await t.page.locator('.show-list li[data-show=dots] .show-go').focus(); await t.page.keyboard.press('Enter');
  await t.until(() => { const s = OTAMESHI_SHOW.state(); return s && !s.loading; });
  await t.page.keyboard.press('Tab'); const f1 = await t.page.evaluate(() => document.activeElement.className); await t.page.keyboard.press('Enter'); await t.page.waitForTimeout(150);
  assert(/show-play/.test(f1) && (await t.state()).paused, 'Tab で「止める」に行き、Enter で止まる');
  await t.page.keyboard.press('Enter'); await t.page.waitForTimeout(100); assert(!(await t.state()).paused, 'もう一度 Enter で、続く（目印は、同じボタンに残る）');
  await t.page.keyboard.press('Tab'); await t.page.keyboard.press('Enter'); assert(await t.step(0), 'Tab で「次へ」に行ける'); await t.ctx.close();
}

async function keep(browser, base) {
  console.log('例が、見るたびにはじめの形に戻る・自分で書いたものは残る');
  const t = await open(browser, base, TALL); const { page } = t;
  // 案内を終わらせ、開いたままの窓を上から閉じて、一覧に戻る
  const shut = () => page.evaluate(async () => { OTAMESHI_SHOW.stop(); for (let i = 0; i < 6; i++) { const x = [...document.querySelectorAll('.modal-header button[title="閉じる"]')].pop(); if (!x) break; x.click(); await new Promise((r) => setTimeout(r, 120)); } Tsuzuri.App.navigate('home'); });
  const run = async (key, half) => {
    await shut(); await t.press(`.show-list li[data-show=${key}] .show-go`);
    if (half) { await t.step(half); await t.press('.show-stop'); await page.waitForTimeout(400); return null; }
    await t.until((k) => { const s = OTAMESHI_SHOW.state(); return !s || (s.done && s.key === k); }, key, 90000); const s = await t.state(); return s && s.log.every(Boolean);
  };
  const now = () => page.evaluate(() => { const p = Tsuzuri.App.project; const e = (id) => (p.entries || []).find((x) => x.id === id); return { id: p.id, title: p.title, nation: e('ex-sylph') ? e('ex-sylph').fields.nation : '', mio: e('ex-mio') ? e('ex-mio').fields.nation || '' : '', gifts: e('ex-ren') ? e('ex-ren').gifts.length : 0, areas: ((p.maps[0] || {}).areas || []).filter((a) => a.name).map((a) => a.name) }; });
  const own = async () => { await page.evaluate(() => { OTAMESHI_SHOW.stop(); Tsuzuri.App.navigate('home'); }); await t.press('.show-list li[data-show=people] .show-own'); await page.waitForFunction(() => Tsuzuri.App.route === 'lore' && document.querySelector('.field-cell[data-field=nation]')); await page.waitForTimeout(200); return now(); };
  assert(await run('people'), '人物の話を、最後まで見た'); const a = await now(); const n1 = await t.list();
  assert(/ガラン帝国/.test(a.nation) && n1.length === 1, '見終わったときは、動かした結果が残っている（' + a.nation + '）');
  const b = await own(); assert(b.id === a.id && b.nation === 'エルミナ王国' && (await t.list()).length === 1, '「自分でさわる」は、はじめの形で開く（練習帳は増えない）');
  assert(await run('gift') && (await now()).gifts === 4 && await run('nation') && (await now()).mio === 'ミナト共和国', '同じ例を使う、ほかの話も動く');
  assert(await run('nation'), '地図の話を、もう一度見ても、最後まで動く'); const c = await now();
  assert(c.gifts === 3 && c.areas.filter((x) => x === 'ミナト共和国').length === 1 && (await t.list()).length === 1, '前に足した力や国が、重ならない。練習帳は1冊のまま');
  await run('people', 2); const d = await own(); assert(d.id === a.id && d.nation === 'エルミナ王国' && (await t.list()).length === 1, '途中で終わっても、次は、はじめの形で開く');
  // 見たあとに、自分で書き直す
  await run('people'); await t.press('.show-touch'); await page.evaluate(async () => { const e = Tsuzuri.App.project.entries.find((x) => x.id === 'ex-sylph'); e.fields.race = 'ハーフエルフ'; Tsuzuri.App.touch(); await Tsuzuri.App.saveNow(); });
  assert(await run('people'), '書き直したあとでも、話は最後まで動く'); const f = await now(); const titles = await t.list();
  const mine = await page.evaluate(async (id) => (await Tsuzuri.Store.loadProject(id)).entries.find((x) => x.id === 'ex-sylph').fields.race, a.id);
  assert(f.id !== a.id && titles.length === 2 && titles.some((x) => /（2）$/.test(x)) && mine === 'ハーフエルフ', `自分で書き直した練習帳は、そのまま残る（新しい例は、もう1冊に）：${titles.join('・')}`);
  // 年表も同じ
  assert(await run('months') && await run('months') && await page.evaluate(() => Tsuzuri.App.project.timelineRows.map((r) => (r.cal ? r.cal.kind : '-')).join()) === '-,own', '月日の話は、もう一度見ても、はじめの形（月日なし）から始まる');
  assert(await run('dots') && await run('dots') && await run('sizes') && await run('news'), '年表・大きさ・お知らせの話も、くり返し見られる'); assert((await t.list()).length === 5, '年表の例は1冊ずつ（全部で ' + (await t.list()).length + ' 冊）');
  // 本文を使う話（新人賞・投稿サイト）と、地図を描きかえる話
  const only = async (word) => (await t.list()).filter((x) => x.includes(word));
  assert(await run('prize') && await run('sites') && await run('prize') && await run('sites') && (await only('見習い騎士')).length === 1, '新人賞・投稿サイトの話は、同じ1冊を使う（名前を入れても、次は、はじめの形）');
  await run('sites'); await shut(); await page.evaluate(() => Tsuzuri.App.navigate('write')); await page.waitForSelector('.editor-input');
  await page.evaluate(async () => { const e = document.querySelector('.editor-input'); e.setRangeText('\n自分で足した行。', e.value.length, e.value.length, 'end'); e.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => setTimeout(r, 1200)); await Tsuzuri.App.saveNow(); });
  const words = () => page.evaluate(async () => { const all = await Tsuzuri.Store.listProjects(); const out = []; for (const x of all) { const p = await Tsuzuri.Store.loadProject(x.id); if (/自分で足した行/.test(p.chapters.map((c) => c.body).join())) out.push(p.title); } return out; });
  assert(await run('prize') && (await words()).length === 1 && (await only('見習い騎士')).length === 2, '練習帳の本文に自分で書き足したものは、そのまま残る（新しい例は、もう1冊に）');
  assert(await run('erase') && await run('erase') && (await only('島の地図')).length === 1, '地図の消し方の話も、くり返し見られる（元の島に戻って始まる）');
  // 現実の世界の地図：見るたびに、地図のない所から始まる。自分で直した地図は残る
  const lands = () => page.evaluate(() => (Tsuzuri.App.project.maps || []).map((m) => m.name + (m.stamps.some((s) => s.name === '月の都') ? '・月の都' : '')).join('／'));
  assert(await run('real') && (await lands()) === 'イタリア・月の都' && await run('real') && (await lands()) === 'イタリア・月の都' && (await only('現実の世界の地図')).length === 1, '現実の世界の地図の話も、くり返し見られる（地図のない所から始まる・練習帳は増えない）');
  await page.evaluate(async () => { Tsuzuri.App.project.maps[0].name = '自分の国'; Tsuzuri.App.touch(); await Tsuzuri.App.saveNow(); });
  const mymaps = () => page.evaluate(async () => { const out = []; for (const x of await Tsuzuri.Store.listProjects()) { const p = await Tsuzuri.Store.loadProject(x.id); if ((p.maps || []).some((m) => m.name === '自分の国')) out.push(p.title); } return out; });
  assert(await run('real') && (await mymaps()).length === 1 && (await only('現実の世界の地図')).length === 2, '自分で直した地図は、そのまま残る（新しい例は、もう1冊に）');
  // 地図の拡大：見るたびに、だれも直していない日本の地図から始まる。拡大した所で自分で直したものは残る
  const wards = () => page.evaluate(() => { const m = Tsuzuri.App.project.maps[0]; return [m.name, Object.values(m.real.edit || {}).map((e) => (e && e.name) || '消した').join('・'), ((m.real.deep || {}).stamps || []).map((s) => s.name).join('・')].join('／'); });
  const w1 = await run('zoom') && await wards(); const w2 = await run('zoom') && await wards();
  assert(/霧の宿/.test(w1) && w1 === w2 && (await only('日本の地図を拡大')).length === 1, `地図の拡大の話も、くり返し見られる（はじめの地図から始まる・練習帳は増えない）：${w1}`);
  await page.evaluate(async () => { const m = Tsuzuri.App.project.maps[0]; m.real.edit = Object.assign({}, m.real.edit, { 'jJ13,J14': 0 }); Tsuzuri.App.touch(); await Tsuzuri.App.saveNow(); });
  assert(await run('zoom') && (await only('日本の地図を拡大')).length === 2, '拡大した所で自分で直した地図は、そのまま残る（新しい例は、もう1冊に）');
  // アイデアのメモを使う話（技の名前）
  const ideas = () => page.evaluate(() => (Tsuzuri.App.project.ideas || []).map((i) => i.word || i.body));
  assert(await run('skill') && (await ideas()).join() === '紅蓮斬,流星斬' && await run('skill') && (await ideas()).join() === '紅蓮斬,流星斬' && (await only('技の名前')).length === 1, '技の名前の話は、もう一度見ても、はじめの形から始まる（技が重ならない）');
  await page.evaluate(async () => { Tsuzuri.App.project.ideas.unshift(Object.assign({}, Tsuzuri.App.project.ideas[0], { id: 'mine1', word: '自分の技' })); Tsuzuri.App.touch(); await Tsuzuri.App.saveNow(); });
  const kept = () => page.evaluate(async () => { const out = []; for (const x of await Tsuzuri.Store.listProjects()) { const p = await Tsuzuri.Store.loadProject(x.id); if ((p.ideas || []).some((i) => i.word === '自分の技')) out.push(p.title); } return out; });
  assert(await run('skill') && (await kept()).length === 1 && (await only('技の名前')).length === 2, '自分でメモした技は、そのまま残る（新しい例は、もう1冊に）');
  // 創作ノートの話：見るたびに、オフ・設定資料なしから始まる。自分で書いたカードは残る
  const note = () => page.evaluate(() => { const p = Tsuzuri.App.project; return [p.free && p.free.on ? 'オン' : 'オフ', p.entries.map((e) => e.name).join('・')].join('／'); });
  assert(await run('notes') && (await note()) === 'オン／ナギ' && await run('notes') && (await note()) === 'オン／ナギ' && (await only('設定を書かずに')).length === 1, '創作ノートの話は、もう一度見ても、はじめの形（オフ・設定資料なし）から始まる');
  await shut(); await t.press('.show-list li[data-show=notes] .show-own'); await page.waitForSelector('#view .ideas.notes');
  assert((await note()) === 'オフ／' && !(await page.evaluate(() => document.querySelector('.note-card.is-found'))) && (await only('設定を書かずに')).length === 1, '「自分でさわる」は、オフの創作ノートを開く');
  await page.evaluate(async () => { const n = Date.now(); Tsuzuri.Notes.data(Tsuzuri.App.project).cards.unshift({ id: 'mine2', group: '', title: '自分のカード', reading: '', rows: [], body: '霧の歌', from: '', color: '', pinned: false, createdAt: n, updatedAt: n }); Tsuzuri.App.touch(); await Tsuzuri.App.saveNow(); });
  const mycards = () => page.evaluate(async () => { const out = []; for (const x of await Tsuzuri.Store.listProjects()) { const p = await Tsuzuri.Store.loadProject(x.id); if (((p.free || {}).cards || []).some((c) => c.title === '自分のカード' && c.body === '霧の歌')) out.push(p.title); } return out; });
  assert(await run('notes') && (await mycards()).length === 1 && (await only('設定を書かずに')).length === 2, '創作ノートに自分で書いたカードは、そのまま残る（新しい例は、もう1冊に）');
  // 水曜のメンテナンスの話：くり返し見られる。どこで終わっても、例の作品は一覧にあり、点検の時計も記録も元に戻る
  const care = () => page.evaluate(async () => { const T = Tsuzuri; const M = T.Maintenance; return [[M.KEY, M.SKIP, M.SEEN].map((k) => JSON.stringify(T.UI.lsGet(k, null))).join(), JSON.stringify(M.last()), Math.abs(M.clock() - Date.now()) < 5000, !document.querySelector('.mt-screen, .mt-bar, .mt-under'), !document.querySelector('#app').inert].join('｜'); });
  await shut(); const care0 = await care(); const twice = [];
  for (let i = 0; i < 2; i++) twice.push(await run('maint') && (await care()) === care0 && (await only('夜明けの郵便局')).length === 1);
  assert(twice.join() === 'true,true', '水曜のメンテナンスの話は、くり返し見られる。見終わると、点検の時計も記録も元に戻る' + (twice.every(Boolean) ? '' : ` ${twice.join()} ${care0} → ${await care()}`));
  const cut = []; for (const at of [1, 2, 3, 4, 5]) { await run('maint', at); await page.waitForFunction(() => Math.abs(Tsuzuri.Maintenance.clock() - Date.now()) < 5000 && !document.querySelector('.mt-screen'), null, { timeout: 12000 }).catch(() => {}); await page.waitForTimeout(500); if ((await care()) !== care0) cut.push(at + '：' + await care()); }
  await shut(); await page.waitForTimeout(300);
  assert(!cut.length, 'どの場面で終わっても、「メンテナンス中」の画面は残らず、点検の時計も記録も元に戻る ' + cut.join(' / '));
  assert(await run('maint') && (await only('夜明けの郵便局')).length === 1, '途中で終わったあとも、話は最後まで動く（抜いた例の作品は、一覧に戻っている）');
  assert(!t.errs.length, 'エラーなし ' + t.errs.join(' / ')); await t.ctx.close();
}

(async () => {
  const srv = await serve(app); const base = `http://127.0.0.1:${srv.port}`; const browser = await chromium.launch(); const on = (k) => what === 'all' || what === k;
  const safe = (p) => p.catch((e) => { console.log('  ✗ 途中で止まりました：' + e.stack); ng++; });
  if (on('walk')) { await safe(walk(browser, base, TALL, 'スマートフォン・縦')); await safe(walk(browser, base, SIDE, 'スマートフォン・横')); await safe(walk(browser, base, PC, 'パソコン')); await safe(walk(browser, base, SMALL, '小さいスマートフォン・縦')); }
  if (on('buttons')) await safe(buttons(browser, base));
  if (on('keep')) await safe(keep(browser, base));
  await browser.close(); await srv.close();
  console.log(`\n${ng ? '不合格' : '合格'}：${ok} 件が合格・${ng} 件が不合格`); process.exit(ng ? 1 : 0);
})();
