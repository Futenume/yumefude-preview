// お試し版が、本番の夢筆の保存（作品・設定・ロック・オフライン用の保存）に一切触れないことを確かめる。
//   node tests/isolation.js <本番の夢筆のフォルダ>
// 本番と同じく、1つのアドレスの下に両方を置き、同じブラウザの中で両方を開いて比べる
const { chromium, devices } = require('playwright');
const path = require('path');
const { serve, snapshot, settled, changes, PREFIX } = require('./lib');
const app = path.resolve(process.argv[2] || '.');
let ok = 0; let ng = 0;
const assert = (c, m) => { if (c) { ok++; console.log('  ✓ ' + m); } else { ng++; console.log('  ✗ ' + m); } };
const SORRY = /練習帳だけ/;
/** 新しいところへ行けるボタン：上に並ぶボタン（tries）か、「動かして見る」の話に付く「自分でさわる」（題は title にある） */
const OWN = { zoom: 'zoom', near: 'near', planet: 'planet', lines: 'lines', move: 'move', period: 'period', proof: 'proof', book: 'book', pen: 'pen', rights: 'rights', terms: 'rights', nations: 'nations', real: 'real', maint: 'maint', notes: 'notes', months: 'months', aicost: 'aicost', news: 'news', people: 'people', nation: 'nation', gift: 'gift', timeline: 'dots', days: 'sizes' };
const has = (pv, key) => pv.evaluate(([k, s]) => (OTAMESHI_INFO.tries || []).includes(k) || (OTAMESHI_INFO.shows || []).includes(s), [key, OWN[key] || '']);
const button = (pv, label) => pv.locator('.otameshi-note .btn', { hasText: label }).or(pv.locator(`.otameshi-note .show-own[title="${label}"]`)).first();

async function seed(page, base, opts) {
  await page.goto(base + '/1843/index.html');
  await page.waitForFunction(() => window.Tsuzuri && Tsuzuri.App && Tsuzuri.App.route, null, { timeout: 30000 });
  await page.locator('.tour-welcome-pop .tour-later').click({ timeout: 8000 }).catch(() => {});
  await page.evaluate(async (o) => {
    const T = Tsuzuri; const p = T.Store.newProject('本番の大事な作品');
    p.chapters[0].title = '第一話'; p.chapters[0].body = '　本番の本文です。消えてはいけません。\n「だいじょうぶ」\n';
    p.entries.push({ id: 'e1', type: 'character', name: 'アキラ', reading: 'あきら', memo: '主人公' });
    await T.Store.saveProject(p); await T.App.openProject(p.id, 'write');
    const q = T.Store.newProject('もう1つの作品'); await T.Store.saveProject(q);
    const z = T.Store.newProject('ごみ箱に入れた作品'); await T.Store.saveProject(z); await T.Store.deleteProject(z.id);
    T.App.settings.theme = 'sepia'; if (T.App.saveSettings) T.App.saveSettings(); else T.UI.lsSet('tsuzuri.settings', T.App.settings);
    localStorage.setItem('tsuzuri.apiKey', 'test-key-honban');
    if (o.lock) await T.Store.vault.enable(o.lock);
  }, opts || {});
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 1)).catch(() => {});
  await page.waitForTimeout(1200);
}
const boot = (page) => page.waitForFunction(() => window.Tsuzuri && Tsuzuri.App && Tsuzuri.App.route, null, { timeout: 30000 });

async function main(browser, base, dev, name) {
  console.log(name);
  const ctx = await browser.newContext(dev);
  await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const prod = await ctx.newPage(); const errs = [];
  await seed(prod, base);
  const before = await settled(ctx, base);
  const keys = JSON.parse(before.prod);
  assert(Object.keys(keys.idb).includes('tsuzuri') && keys.idb.tsuzuri.stores.kv.length >= 4 && Object.keys(keys.local).length >= 5 && Object.keys(keys.caches).length >= 1 && keys.sw.length === 1,
    `本番に、作品・設定・鍵・オフライン用の保存を入れた（作品の保存 ${keys.idb.tsuzuri.stores.kv.length}件・設定 ${Object.keys(keys.local).length}件・Cache ${Object.keys(keys.caches).length}個）`);
  const same = async (what) => { const now = await snapshot(ctx, base); assert(now.prod === before.prod, `本番の保存は1文字も変わっていない（${what}）` + (now.prod === before.prod ? '' : ' ' + changes(before.prod, now.prod).join(' / '))); return now; };

  // ── お試し版を、本番のタブを開いたまま、別のタブで開く
  const pv = await ctx.newPage(); pv.on('pageerror', (e) => errs.push(e.message));
  await pv.goto(base + PREFIX); await boot(pv);
  await pv.waitForSelector('.tour-welcome-pop .tour-title', { timeout: 15000 });
  assert(/ようこそ/.test(await pv.locator('.tour-welcome-pop .tour-title').textContent()), 'お試し版は、はじめて開いた画面（ようこそ）から始まる');
  const seen = await pv.evaluate(async () => ({ list: (await Tsuzuri.Store.listProjects()).length, trash: (await Tsuzuri.Store.listTrash()).length, key: localStorage.getItem('tsuzuri.apiKey'), theme: Tsuzuri.App.settings.theme, dbs: (await indexedDB.databases()).map((d) => d.name), names: Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)) }));
  assert(seen.list === 0 && seen.trash === 0 && seen.key === null && seen.theme !== 'sepia', 'お試し版から、本番の作品・ごみ箱・設定・鍵は見えない');
  assert(seen.dbs.length <= 1 && seen.names.every((k) => k.startsWith('tsuzuri.')), 'お試し版から見える保存は、自分のものだけ（' + seen.dbs.join('・') + '）');
  const robots = await pv.evaluate(() => ({ r: document.querySelector('meta[name=robots]').content, c: !!document.querySelector('link[rel=canonical],link[rel=manifest],meta[property^="og:"],meta[name=google-site-verification]'), t: document.title }));
  assert(/noindex/.test(robots.r) && !robots.c && /お試し版/.test(robots.t), '検索に出さない印（noindex）があり、本番を指す情報や、アプリとして入れる情報はない');
  await same('お試し版を開いただけ');

  // ── ふつうに使う：1分の練習を始めて書く・設定を変える・練習帳を捨てる
  await pv.locator('.tour-welcome-pop .tour-next').click();
  await pv.waitForFunction(() => { const s = Tsuzuri.Tour.state(); return s && s.id === 'first'; }, null, { timeout: 15000 });
  await pv.evaluate(async () => {
    const T = Tsuzuri; T.Tour.stop(); T.App.project.chapters[0].body = 'お試し版で書いた文。'; T.App.touch(); await T.App.saveNow();
    T.App.settings.theme = 'dark'; if (T.App.saveSettings) T.App.saveSettings(); else T.UI.lsSet('tsuzuri.settings', T.App.settings);
    localStorage.setItem('tsuzuri.apiKey', 'otameshi-key');
  });
  const now1 = await same('練習帳を作って書き、設定を変えた');
  assert(now1.own.idb.length === 1 && now1.own.idb[0].startsWith('otameshi1:') && now1.own.local.length > 3 && now1.own.local.every((k) => /^otameshi(1:|\.n$)/.test(k)), 'お試し版の保存は、すべて「otameshi1:」の名前で別に入っている（' + now1.own.idb.join() + '・' + now1.own.local.length + '件）');

  // ── 新しいところへ行けるボタン（いまの版に付けているものだけ）
  // 例は、いつもはじめの形で開く。書き直したものは消さずに残し、新しい例をもう1冊作る
  const EXAMPLES = [
    ['timeline', '段に分けた年表を見る', '年表', '.tlb-card', () => ({ n: document.querySelectorAll('.tlb-card').length, first: Tsuzuri.App.project.timeline[0].title, look: [...document.querySelectorAll('.tlb-name')].map((e) => e.textContent).join() + '・同じ時期' + document.querySelectorAll('.tlb-band').length }), 8, '現代,異世界・同じ時期1', () => { Tsuzuri.App.project.timeline[0].title = '書き直した出来事'; }],
    ['days', '1日ずつの丸と、まとまった丸を見る', '何日かおきの例', '.tlb-blank', async () => {
      // 開くと「最大」（1日が丸1つ）になっている。「最小」を押すと、近い日の出来事が1つの丸にまとまる
      const z = [...document.querySelectorAll('.tlb-zoom')]; const on = () => (z.find((b) => b.getAttribute('aria-pressed') === 'true') || { textContent: '' }).textContent.trim(); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const first = on() + '：まだ書いていない日' + (document.querySelectorAll('.tlb-day').length > 20 ? 'も丸' : 'なし'); z.find((b) => b.textContent.trim() === '最小').click(); await wait(200);
      const some = document.querySelectorAll('.tlb-at.is-some').length; const small = on() + '：まとまった丸' + (some >= 3 ? 'あり' : some); z.find((b) => b.textContent.trim() === '標準').click(); await wait(200);
      return { n: document.querySelectorAll('.tlb-at:not([hidden]) > .tlb-card').length, first: Tsuzuri.App.project.timeline[0].title, look: first + '・' + small + '・種類' + Tsuzuri.App.project.timelineKinds.map((k) => k.name).join('と') };
    }, 13, '最大：まだ書いていない日も丸・最小：まとまった丸あり・種類重要と些細な事と伏線', () => { Tsuzuri.App.project.timelineKinds.pop(); }],
    ['months', '世界ごとの月日を決めてみる', '月日の例', '.tlb-months', () => {
      // 現代の段には月が並び、異世界の段には、年だけが並ぶ
      const say = (i) => [...document.querySelectorAll('.tlb .tlb-nos')[i].children].map((e) => e.textContent).join('');
      return { n: Tsuzuri.App.project.timeline.length, first: Tsuzuri.App.project.timeline[0].title, look: `現代は月${/\d月/.test(say(0)) ? 'あり' : 'なし'}・異世界は${/年/.test(say(1)) ? '年' : ''}${/月/.test(say(1)) ? 'と月' : 'だけ'}` };
    }, 8, '現代は月あり・異世界は年だけ', () => { Tsuzuri.App.project.timelineRows[1].cal = { kind: 'earth' }; }],
    ['pace', '時間の進み方が違う世界の例を見る', '時間の進み方の例', '.tlb-pace', async () => {
      // 段の頭には砂時計だけが見え、押したときだけ、となりに速さが出る
      const all = [...document.querySelectorAll('.tlb-pace')]; const seen = all.map((e) => e.textContent.trim()).join('') + (document.querySelector('.tlb-tip:not([hidden])') ? '（はじめから出ている）' : '');
      all[0].click(); await new Promise((r) => setTimeout(r, 120));
      const tip = document.querySelector('.tlb-tip:not([hidden])'); const said = tip ? tip.textContent.replace(/変える$/, '').trim() : '';
      all[0].click(); await new Promise((r) => setTimeout(r, 120));
      return { n: document.querySelectorAll('.tlb-card').length, first: Tsuzuri.App.project.timeline[0].title, look: `砂時計${all.length}${seen}・押すと${said}・同じ時期${document.querySelectorAll('.tlb-band').length}` };
    }, 8, '砂時計1・押すと「現代」の1日 ＝ この段の1年・同じ時期3', () => { delete Tsuzuri.App.project.timelineRows[1].pace; }],
    ['people', '種族・民族・国籍の欄を見る', '人物の例', '.field-cell[data-field=nation] .pick-chip', () => {
      // エルフのシルフィが開き、地図にある国が、国籍の札に並ぶ（いまの国籍に色が付く）
      const el = [...document.querySelectorAll('.form-section')].find((e) => e.textContent.startsWith('種族・民族・国籍')); const r = el.getBoundingClientRect(); const v = (k) => document.querySelector(`.field-cell[data-field=${k}] input`).value;
      return { n: document.querySelectorAll('.field-cell[data-field=nation] .pick-chip').length, first: v('race') + v('lifespan'), look: `${document.querySelector('.entry-name-input').value}・${v('race')}・${v('lifespan')}・${v('ethnic')}・${v('nation')}・見出しが${r.top >= 0 && r.top < innerHeight / 2 ? '見える' : '見えない'}` };
    }, 4, 'シルフィ・エルフ・1000年・森の民・エルミナ王国・見出しが見える', () => { Tsuzuri.App.project.entries.find((e) => e.id === 'ex-sylph').fields.race = 'ハーフエルフ'; }],
    ['glyph', '造語の文字を整えて、書き順を見る', '造語の文字の例', '.sg-pad', () => ({ n: document.querySelectorAll('.sg-gallery .sg-card').length, first: String(Tsuzuri.App.project.glyphs[0].strokes.length), look: Tsuzuri.App.project.glyphs.map((g) => g.ch).join('') }), 4, 'ほしぞら', () => { Tsuzuri.App.project.glyphs[0].strokes.pop(); }],
  ];
  for (const [key, label, what, wait, read, n, look, spoil] of EXAMPLES) {
    if (!(await has(pv, key))) continue;
    const start = await pv.evaluate(async () => ({ list: (await Tsuzuri.Store.listProjects()).length, mine: Tsuzuri.Tour.practiceId() }));
    const open = async () => {
      await pv.evaluate(() => Tsuzuri.App.navigate('home')); await button(pv, label).click();
      await pv.waitForFunction(() => Tsuzuri.App.route === 'lore' && /^練習帳：/.test(Tsuzuri.App.project.title)); await pv.waitForSelector(wait); await pv.waitForTimeout(250);
      const a = await pv.evaluate(read);
      return Object.assign(a, await pv.evaluate(async () => ({ practice: Tsuzuri.Tour.isPractice(Tsuzuri.App.project), id: Tsuzuri.App.project.id, title: Tsuzuri.App.project.title, list: (await Tsuzuri.Store.listProjects()).length, mine: Tsuzuri.Tour.practiceId(), over: document.documentElement.scrollWidth - innerWidth })));
    };
    const a = await open();
    assert(a.practice && a.n === n && a.look === look && a.list === start.list + 1 && a.mine === start.mine && a.over <= 1, `「${label}」で、別の練習帳に例ができる（${a.title}・${a.look}・ふだんの練習帳はそのまま）`);
    const b = await open();
    assert(b.id === a.id && b.list === a.list && b.first === a.first, `何も変えずにもう一度押すと、同じ${what}が開く（練習帳は増えない）`);
    await pv.evaluate(spoil); await pv.evaluate(async () => { Tsuzuri.App.touch(); await Tsuzuri.App.saveNow(); });
    const c = await open();
    const old = await pv.evaluate(async (id) => { const p = await Tsuzuri.Store.loadProject(id); return p ? JSON.stringify([p.timelineRows, p.timeline, p.glyphs, p.entries]) : ''; }, a.id);
    assert(c.id !== a.id && c.n === n && c.look === look && c.first === a.first && c.list === a.list + 1 && /（2）$/.test(c.title) && old.length > 50, `書き直したあとに押しても、最初からはじめの形の${what}が出る。書き直したほうは、作品の一覧に残る`);
    await pv.evaluate(async () => { await Tsuzuri.App.saveNow(); Tsuzuri.App.navigate('home'); });
    await same(what + 'を開いて、書き直した');
  }
  if (await has(pv, 'maint')) {
    // 「メンテナンス中」の画面：一覧から抜いておいた例の作品が、戻る。閉じると、点検の時計も記録も元どおり。本番の点検の記録には触れない
    const state = () => pv.evaluate(async () => { const T = Tsuzuri; const M = T.Maintenance; return { keys: [M.KEY, M.SKIP, M.SEEN].map((k) => JSON.stringify(T.UI.lsGet(k, null))).join(), rep: JSON.stringify(M.last()), now: Math.abs(M.clock() - Date.now()) < 5000, lost: (await T.Store.listProjects()).filter((p) => p.title.includes('夜明けの郵便局')).length }; });
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); const was = await state();
    for (const how of ['「夢筆を使う」', '「先に使う」']) {
      await pv.evaluate(() => Tsuzuri.App.navigate('home')); await button(pv, '「メンテナンス中」の画面を出してみる').click();
      let said = '';
      if (how === '「先に使う」') await pv.locator('.mt-screen .mt-skip').click({ timeout: 15000 });
      else { await pv.waitForSelector('.mt-screen .mt-result', { timeout: 20000 }); said = await pv.locator('.mt-screen .mt-result').textContent(); await pv.waitForTimeout(700); await pv.locator('.mt-screen .mt-go').click(); }
      await pv.waitForFunction(() => !document.querySelector('.mt-screen') && Math.abs(Tsuzuri.Maintenance.clock() - Date.now()) < 5000, null, { timeout: 20000 }); await pv.waitForTimeout(400);
      const w = await state(); const shown = await pv.evaluate(() => [...document.querySelectorAll('.project-card h3')].filter((e) => e.textContent.includes('夜明けの郵便局')).length);
      assert((how === '「先に使う」' || /夜明けの郵便局/.test(said)) && w.lost === 1 && shown === 1 && w.now && w.keys === was.keys && w.rep === was.rep, `「メンテナンス中」の画面を出して${how}を押すと、抜けていた例の作品が一覧に戻り、点検の時計も記録も元に戻る`);
    }
    await same('「メンテナンス中」の画面を出した');
  }
  if (await has(pv, 'real')) {
    // 現実の世界の地図：地図のない練習帳から、町の名前でさがして作る。データは、お試し版のフォルダの中からだけ読む
    const asked = []; const hear = (r) => { if (/realmap/.test(r.url())) asked.push(new URL(r.url()).pathname); }; pv.on('request', hear);
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await button(pv, '現実の世界から地図を作ってみる').click(); await pv.waitForSelector('.map-empty-btns');
    await pv.locator('.map-empty-btns .btn', { hasText: '現実の世界から作る' }).click(); await pv.locator('.modal .rm-find').fill('札幌'); await pv.locator('.modal .rm-place[data-place="p:01"]').first().click();
    await pv.waitForSelector('.modal .rm-sketch'); await pv.locator('.modal-footer .btn', { hasText: '作成' }).click(); await pv.waitForFunction(() => !document.querySelector('.modal') && Tsuzuri.Views.map.current(), null, { timeout: 60000 }); await pv.waitForTimeout(400);
    const w = await pv.evaluate(async () => { await Tsuzuri.App.saveNow(); const m = Tsuzuri.Views.map.current(); return { name: m.name, towns: m.stamps.filter((s) => s.name).length, practice: Tsuzuri.App.project.practice === true, over: document.documentElement.scrollWidth - innerWidth }; });
    assert(w.name === '北海道' && w.towns >= 10 && w.practice && w.over <= 1 && asked.length === 2 && asked.every((u) => u.startsWith(PREFIX)), `「現実の世界から地図を作ってみる」で、町の名前からさがして地図を作れる（${w.name}・町${w.towns}・読んだデータ${asked.length}つは、お試し版の中のもの）`);
    pv.off('request', hear); await pv.evaluate(() => Tsuzuri.App.navigate('home')); await same('現実の世界の地図を作った');
  }
  if (await has(pv, 'zoom')) {
    // 地図の拡大：日本の地図の練習帳を開いて広げると、くわしい地図になる。計算の部品（画面の裏で動く）も、データも、お試し版のフォルダの中からだけ読む
    const asked = []; const hear = (r) => { if (/real|mapengine|areas/.test(r.url())) asked.push(new URL(r.url()).pathname); }; ctx.on('request', hear); const crew = []; const born = (w) => crew.push(new URL(w.url()).pathname); pv.on('worker', born);
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await button(pv, '日本の地図を、拡大してみる').click();
    await pv.waitForFunction(() => Tsuzuri.App.route === 'map' && Tsuzuri.Views.map.current() && /^練習帳：日本の地図を拡大/.test(Tsuzuri.App.project.title) && document.querySelector('.map-stage canvas'), null, { timeout: 90000 }); await pv.waitForTimeout(900);
    const at = await pv.evaluate(() => { const V = Tsuzuri.Views.map; const m = V.current(); const s = m.stamps.find((q) => q.name === '東京'); const r = V.stampRect(s.id); return [r.cx, r.cy]; });
    await pv.mouse.move(at[0], at[1]); await pv.evaluate(([x, y]) => { const c = document.querySelector('.map-canvas'); for (let i = 0; i < 20; i++) c.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: x, clientY: y, deltaY: -90 })); }, at);
    await pv.waitForFunction(() => { const z = Tsuzuri.Views.map.zoomed(); return z && z.sheet && !z.waiting; }, null, { timeout: 60000 });
    const w = await pv.evaluate(async () => { await Tsuzuri.App.saveNow(); const V = Tsuzuri.Views.map; return { towns: V.shown().stamps.filter((s) => s.gen === 'town').length, slow: V.zoomed().slow, practice: Tsuzuri.App.project.practice === true, over: document.documentElement.scrollWidth - innerWidth }; });
    assert(w.towns > 5 && !w.slow && w.practice && w.over <= 1 && crew.length >= 1 && crew.every((u) => u.startsWith(PREFIX)) && asked.length >= 3 && asked.every((u) => u.startsWith(PREFIX)), `「日本の地図を、拡大してみる」で、拡大した所の、くわしい地図が出る（町${w.towns}・計算は画面の裏の${crew.length}つで・読んだ部品とデータ${asked.length}つは、お試し版の中のもの）`);
    ctx.off('request', hear); pv.off('worker', born); await pv.evaluate(() => Tsuzuri.App.navigate('home')); await same('地図を拡大した');
  }
  if (await has(pv, 'nations')) {
    // 国の範囲：国が8つある例の地図。国を選ぶと、範囲が光る。直した地図は残して、もう一度押すと、はじめの形の例が出る
    const open = async () => {
      await pv.evaluate(() => Tsuzuri.App.navigate('home')); await button(pv, '国の範囲を見て、直してみる').click();
      await pv.waitForFunction(() => Tsuzuri.App.route === 'map' && Tsuzuri.Views.map.current() && /^練習帳：国が8つ/.test(Tsuzuri.App.project.title) && document.querySelector('.map-stage canvas'), null, { timeout: 60000 }); await pv.waitForTimeout(700);
      return pv.evaluate(async () => { await Tsuzuri.App.saveNow(); const m = Tsuzuri.Views.map.current(); return { id: Tsuzuri.App.project.id, title: Tsuzuri.App.project.title, n: new Set(m.areas.map((r) => r.group || r.id)).size, look: m.style.areaStyle, tool: (document.querySelector('.map-tool[aria-pressed="true"]') || { dataset: {} }).dataset.tool, practice: Tsuzuri.App.project.practice === true, list: (await Tsuzuri.Store.listProjects()).length, over: document.documentElement.scrollWidth - innerWidth }; });
    };
    const was = await pv.evaluate(async () => (await Tsuzuri.Store.listProjects()).length); const a = await open();
    assert(a.n === 8 && a.look === 'fill' && a.tool === 'select' && a.practice && a.list === was + 1 && a.over <= 1, `「国の範囲を見て、直してみる」で、国が${a.n}つある地図が、別の練習帳に開く（はじめから中まで塗ってある・道具は「選択」）`);
    await pv.locator('.map-topbar .map-set').click(); await pv.locator('.insp-tabs .tab[data-tab="nation"]').click(); await pv.locator('.nat-row').first().click();
    await pv.waitForFunction(() => Tsuzuri.Views.map.nation().lit, null, { timeout: 15000 });
    assert(/光っている所が範囲です/.test(await pv.locator('.nat-lit').first().textContent()), '国を選ぶと、範囲が光る');
    const b = await open(); assert(b.id === a.id && b.list === a.list, '何も変えずにもう一度押すと、同じ地図が開く（練習帳は増えない）');
    await pv.evaluate(async () => { const m = Tsuzuri.Views.map.current(); const k = (r) => r.group || r.id; const last = k(m.areas[m.areas.length - 1]); m.areas = m.areas.filter((r) => k(r) !== last); Tsuzuri.App.touch(); await Tsuzuri.App.saveNow(); });
    const c = await open(); const left = await pv.evaluate(async (id) => { const p = await Tsuzuri.Store.loadProject(id); return new Set(p.maps[0].areas.map((r) => r.group || r.id)).size; }, a.id);
    assert(c.id !== a.id && c.n === 8 && c.list === a.list + 1 && left === 7, '直したあとに押しても、はじめの形の地図が出る。直したほうは残る');
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await same('国の範囲の例を見て、直した');
  }
  if (await has(pv, 'period')) {
    // 句点の付け忘れ：例の練習帳にだけ波線が付き、押すと直せる。もう一度開くと、はじめの形で出る（直したほうは残る）
    const open = async () => { await pv.evaluate(() => Tsuzuri.App.navigate('home')); await button(pv, '句点の付け忘れを直してみる').click(); await pv.waitForSelector('.editor-backdrop .mk'); await pv.waitForTimeout(300); return pv.evaluate(async () => ({ id: Tsuzuri.App.project.id, title: Tsuzuri.App.project.title, marks: [...document.querySelectorAll('.editor-backdrop .mk')].map((e) => e.textContent).join(), list: (await Tsuzuri.Store.listProjects()).length })); };
    const a = await open(); assert(/^練習帳：句点の付け忘れ/.test(a.title) && a.marks === '見上げた,何かが光った', `「句点の付け忘れを直してみる」で、例の練習帳が開き、「。」のない2つの行に波線が付く（${a.marks}）`);
    await pv.evaluate(() => { const t = document.querySelector('.editor-input'); const i = t.value.indexOf('見上げた'); t.setSelectionRange(i + 1, i + 1); t.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await pv.locator('.issue-bar button', { hasText: '。」にする' }).click(); await pv.waitForFunction(() => document.querySelectorAll('.editor-backdrop .mk').length === 1); await pv.evaluate(() => Tsuzuri.App.saveNow());
    const body = await pv.evaluate(async (id) => (await Tsuzuri.Store.loadProject(id)).chapters[0].body, a.id); const b = await open();
    assert(/空を見上げた。\n「日が……消えた？」/.test(body) && b.id !== a.id && b.marks === a.marks && b.list === a.list + 1, '波線から「。」を足せて、保存される。もう一度開くと、はじめの形で出て、直したほうは残る');
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await same('句点の付け忘れの例を直した');
  }
  if (await has(pv, 'proof')) {
    // 書いた日の証拠：案内は、見本を出すだけで、外へ何も送らない（見本は消える）。自分で始めたときは、記号だけを送り、記録はお試し版の中だけに残る
    const POOLS = ['a.pool.opentimestamps.org', 'b.pool.opentimestamps.org', 'a.pool.eternitywall.com']; const sent = []; const HOSTS = /opentimestamps\.org|eternitywall\.com|blockstream\.info|mempool\.space/;
    const uri = Buffer.from('https://alice.btc.calendar.opentimestamps.org'); // 記録所のまね：「受け取った。あとで、ここに聞きに来て」という返事
    const reply = Buffer.concat([Buffer.from([0xf0, 4, 1, 2, 3, 4, 0x08, 0x00]), Buffer.from('83dfe30d2ef90c8e', 'hex'), Buffer.from([uri.length + 1, uri.length]), uri]);
    await pv.route(HOSTS, (r) => { const q = r.request(); sent.push({ host: new URL(q.url()).hostname, n: (q.postDataBuffer() || '').length }); return r.fulfill({ status: 200, body: reply, headers: { 'Access-Control-Allow-Origin': '*' } }); });
    const all = () => pv.evaluate(async () => { const T = Tsuzuri; const o = []; for (const m of await T.Store.listProjects()) { const d = await T.DateProof.load(m.id); if (d) o.push([m.title, d.on, d.items.length, d.items.filter((x) => x.sent).length].join()); } return o; });
    const play = async (key) => {
      await pv.evaluate(() => { window.OTAMESHI_SHOW_RATE = 0.05; Tsuzuri.App.navigate('home'); }); await pv.locator(`.show-list li[data-show=${key}] .show-go`).click();
      const good = await pv.waitForFunction((key) => { const s = OTAMESHI_SHOW.state(); return s && s.key === key && s.done; }, key, { timeout: 60000 }).then(() => pv.evaluate(() => OTAMESHI_SHOW.state().log.every(Boolean)), () => false);
      await pv.locator('.show-home').click(); await pv.waitForSelector('.show-list'); await pv.waitForTimeout(300); return good;
    };
    for (const [key, name] of [['proof', '証拠'], ['book', 'まとめて見せる']]) {
      if (!(await has(pv, key))) continue;
      const good = await play(key); const left = await all(); assert(good && !sent.length && left.every((x) => /,false,0,0$/.test(x)), `「${name}」の案内は、外へ何も送らない。見本は、終わると消える（送った数 ${sent.length}・残り ${left.join(' / ') || 'なし'}）`);
    }
    if (await has(pv, 'pen')) {
      // ペンネーム：案内は、見本の名前を入れて見せるだけ。終わったとき・途中で閉じたときは、前の名前に戻る。決めた名前は、お試し版の中だけ
      const name = () => pv.evaluate(async () => { const v = await Tsuzuri.Store.get('penName'); return [v ? v.name : '', Tsuzuri.PenName.value].join('/'); });
      const first = [await play('pen'), await name()].join();
      await button(pv, 'ペンネームを決めてみる').click(); await pv.locator('.modal .pen-go').click(); await pv.locator('.pen-edit input[type=text]').fill('ためしの名前'); await pv.locator('.modal-footer .btn-primary', { hasText: '決める' }).click(); await pv.waitForFunction(() => document.querySelector('.modal .pen-now').textContent === 'ためしの名前');
      await pv.locator('.modal-header button[title="閉じる"]').last().click(); const mine = await name(); const again = [await play('pen'), await name()].join();
      await pv.evaluate(() => { window.OTAMESHI_SHOW_RATE = 1; }); await pv.locator('.show-list li[data-show=pen] .show-go').click(); await pv.waitForFunction(() => Tsuzuri.PenName.value === '' && document.querySelector('.modal .pen-go')); const mid = await name();
      await pv.reload(); await pv.waitForFunction(() => window.Tsuzuri && Tsuzuri.PenName && document.querySelector('#view > *') && !document.getElementById('boot')); await pv.waitForFunction(() => Tsuzuri.PenName.value === 'ためしの名前', null, { timeout: 8000 }).catch(() => {}); const cut = await name(); // 開き直すと、前の画面（案内で開いた練習帳）が出る。一覧へ戻らなくても、名前は戻る
      assert(first === 'true,/' && mine === 'ためしの名前/ためしの名前' && again === 'true,' + mine && mid === '/' && cut === mine && !sent.length, `ペンネームの案内は、終わっても、途中で閉じても、前の名前に戻る（はじめ ${first}・決めた ${mine}・もう一度 ${again}・途中 ${mid}・閉じたあと ${cut}）`);
      await pv.evaluate(() => Tsuzuri.PenName.set('')); await same('ペンネームを決めた');
    }
    await pv.evaluate(() => { delete window.OTAMESHI_SHOW_RATE; Tsuzuri.App.navigate('home'); }); await button(pv, '書いた日の証拠を、ほんとうに残してみる').click(); await pv.waitForSelector('.modal .dp-go'); await pv.waitForTimeout(300);
    const quiet = sent.length; await pv.locator('.modal .dp-go .btn').click(); await pv.waitForSelector('.modal .dp-item', { timeout: 20000 }); await pv.waitForTimeout(300);
    const got = await all(); const mine = got.filter((x) => !/,false,0,0$/.test(x));
    assert(!quiet && sent.length === 3 && POOLS.every((h) => sent.some((x) => x.host === h)) && sent.every((x) => x.n === 32) && mine.length === 1 && /^練習帳：書いた日の証拠,true,1,1$/.test(mine[0]) && /確定待ち/.test(await pv.locator('.modal .dp-item').textContent()),
      `「この作品で始める」を押したときだけ、32バイトの記号を3か所へ送り、「確定待ち」で残る（${sent.map((x) => x.host + ' ' + x.n).join('・')}・${mine.join(' / ')}）`);
    await pv.locator('.modal-header button[title="閉じる"]').last().click(); await pv.evaluate(async () => { await Tsuzuri.DateProof.turn(Tsuzuri.App.project.id, false); Tsuzuri.App.navigate('home'); }); await pv.unroute(HOSTS); await same('書いた日の証拠を残した');
  }
  if (await has(pv, 'rights')) {
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await button(pv, '権利と、使うときの決まりを読む').click(); const say = await pv.locator('.modal .rights-list').textContent();
    assert(/あなたのものです/.test(say) && /公式アプリではありません/.test(say), '「権利と、使うときの決まりを読む」で、決まりの画面が開く'); await pv.locator('.modal-header button[title="閉じる"]').last().click();
  }
  if (await has(pv, 'aicost')) {
    // AI の料金の画面：キーを入れていなければ「いまは 0円」。本番のキーは見えない・変わらない
    await pv.evaluate(() => { localStorage.removeItem('tsuzuri.apiKey'); Tsuzuri.App.navigate('home'); }); await button(pv, 'AI の料金の画面を見る').click(); await pv.waitForSelector('.modal .ai-bill');
    const w = await pv.evaluate(() => ({ bill: document.querySelector('.modal .ai-bill').textContent, key: [...document.querySelectorAll('.modal input')].map((e) => e.value).join(' '), ai: [...document.querySelectorAll('.modal .ai-model')].map((e) => e.querySelector('strong').textContent).join() }));
    assert(/いまは 0円/.test(w.bill) && !/key/i.test(w.key) && /5\.6/.test(w.ai), `「AI の料金の画面を見る」で、設定の「AI」が開く（${w.bill.slice(0, 6)}・選べる AI：${w.ai}）`);
    await pv.locator('.modal-header button[title="閉じる"]').last().click(); await same('AI の料金の画面を見た');
  }
  if (await has(pv, 'timeline')) {
    // 「3年後」の線は、A（角ばった線）だけ。見くらべる切り替えは、もう出さない
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await button(pv, '段に分けた年表を見る').click(); await pv.waitForSelector('.tlb-hop'); await pv.waitForTimeout(300);
    const hop = await pv.evaluate(() => ({ d: [...document.querySelectorAll('.tlb-hop')].map((e) => e.getAttribute('d')).join(''), swap: document.querySelectorAll('.otameshi-hop').length }));
    assert(hop.d.length > 20 && !/[^MVH\d. -]/.test(hop.d) && !hop.swap, '年表の「3年後」の線は、A（角ばった線）だけになっている（切り替えは出ない）');
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await same('年表の線の形を見た');
  }
  if (await has(pv, 'news')) {
    // 「お知らせ」は、お試し版の中の「新着」を付け直して開く。本番の「どこまで読んだか」は変わらない
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await button(pv, 'お知らせを開く').click(); await pv.waitForSelector('.news-entry'); await pv.waitForTimeout(250);
    const w = await pv.evaluate(() => ({ n: document.querySelectorAll('.news-entry').length, fresh: document.querySelectorAll('.news-entry.is-new[open]').length, go: !!document.querySelector('.news-go'), over: document.documentElement.scrollWidth - innerWidth }));
    assert(w.n >= 9 && w.fresh === 2 && w.go && w.over <= 1, `「お知らせを開く」で、変わったことが新しい順に出る（${w.n}件・まだ読んでいないもの${w.fresh}件）`);
    await pv.locator('.modal-header button[title="閉じる"]').last().click(); await pv.evaluate(() => Tsuzuri.App.navigate('home')); await same('お知らせを開いた');
  }
  if (await has(pv, 'gift')) {
    // ギフトのボタンは、種族・国籍のボタンと同じ練習帳の、レンの「ギフト・特別な力」を開く
    const count = () => pv.evaluate(async () => (await Tsuzuri.Store.listProjects()).length); const before = await count();
    await button(pv, 'ギフト（特別な力）の欄を見る').click(); await pv.waitForSelector('.gift[open]'); await pv.waitForTimeout(300);
    const g = await pv.evaluate(() => { const o = document.querySelector('.gift[open]'); const head = [...document.querySelectorAll('.form-section')].find((e) => e.textContent.startsWith('ギフト・特別な力')).getBoundingClientRect(); return { who: document.querySelector('.entry-name-input').value, n: document.querySelectorAll('.gift').length, open: document.querySelectorAll('.gift[open]').length, name: o.textContent.includes('鑑定'), seen: head.top >= 0 && head.top < innerHeight / 2, over: document.documentElement.scrollWidth - innerWidth }; });
    assert(g.who === '佐藤レン' && g.n === 3 && g.open === 1 && g.name && g.seen && g.over <= 1 && await count() === before, '「ギフト（特別な力）の欄を見る」で、同じ練習帳の、レンのギフトが見える（鑑定の札が開いている・練習帳は増えない）');
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await same('ギフトの欄を見た');
  }
  if (await has(pv, 'shape')) {
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await pv.waitForSelector('.otameshi-note');
    const go = button(pv, '画面の形と向きを選ぶ');
    if (dev.hasTouch) {
      await go.click(); await pv.waitForSelector('.modal .shape-settings'); await pv.waitForTimeout(500);
      const box = await pv.locator('.modal .shape-settings').boundingBox(); const vh = pv.viewportSize().height;
      assert(box.y >= 0 && box.y + Math.min(box.height, 60) <= vh, '「画面の形と向きを選ぶ」で、設定のその所が見える位置で開く');
      await pv.keyboard.press('Escape');
      const size = pv.viewportSize(); await pv.setViewportSize({ width: size.height > 800 ? 780 : size.height, height: 340 }); await pv.waitForTimeout(300);
      await go.click(); await pv.waitForSelector('.modal .shape-settings'); await pv.waitForTimeout(500);
      const b2 = await pv.locator('.modal .shape-settings').boundingBox();
      assert(b2.y >= 0 && b2.y + 60 <= 340, '横画面でも、その所が見える位置で開く');
      await pv.keyboard.press('Escape'); await pv.setViewportSize(size); await pv.waitForTimeout(300);
    } else assert(await go.count() === 0, 'パソコンでは、「画面の形と向きを選ぶ」のボタンを出さない（指で使う端末にだけある設定のため）');
  }

  if (await has(pv, 'backup')) {
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await button(pv, 'バックアップを書き出してみる').click();
    const plain = pv.getByRole('button', { name: 'かけずに書き出す' }); await plain.waitFor();
    const ask = await pv.locator('.modal').last().textContent();
    const [dl] = await Promise.all([pv.waitForEvent('download'), plain.click()]);
    await pv.locator('.modal', { hasText: 'バックアップを書き出しました' }).waitFor();
    const done = await pv.locator('.modal').last().textContent();
    const file = JSON.parse(require('fs').readFileSync(await dl.path(), 'utf8'));
    assert(/夢筆からは、どこにも送りません/.test(ask) && /送った先：なし/.test(done) && /見つけ方/.test(done) && /練習帳/.test(file.project.title), '「バックアップを書き出してみる」で、練習帳だけを書き出し、入った所と見つけ方が出る（' + file.project.title + '）');
    await pv.keyboard.press('Escape');
    await same('練習帳のバックアップを書き出した');
  }
  if (await has(pv, 'aikey')) {
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await button(pv, 'AI のキーの注意書きを見る').click();
    await pv.waitForSelector('.modal .key-care');
    assert(/人に見せないでください/.test(await pv.locator('.modal .key-care').textContent()), '「AI のキーの注意書きを見る」で、設定の「AI」が開く');
    await pv.keyboard.press('Escape');
  }

  if (await has(pv, 'login')) {
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await button(pv, 'ログインの選び方を見る').click();
    await pv.waitForSelector('.modal .lock-pick-card');
    const cards = await pv.locator('.modal .lock-pick-card strong').allTextContents();
    await pv.locator('.modal .lock-pick-card').first().click();
    await pv.locator('.lock-explain input[type=checkbox]').check(); await pv.locator('.lock-explain .btn-primary').click();
    const box = pv.locator('form.pw-form input[autocomplete="new-password"]'); await box.first().waitFor();
    for (const i of [0, 1]) await box.nth(i).fill('otameshi no aikotoba desu');
    await pv.locator('form.pw-form button[type=submit]').click();
    await pv.waitForFunction(() => Tsuzuri.Store.vault.on && document.querySelector('.modal .lock-rows'), null, { timeout: 20000 });
    const on = await pv.evaluate(() => ({ login: Tsuzuri.Store.vault.login, text: document.querySelector('.modal .sec-pane').textContent }));
    assert(cards.join() === 'パスワードだけ,メールアドレスとパスワード' && !on.login && /メールアドレスありに変える/.test(on.text), '「ログインの選び方を見る」で、2つから選べる。「パスワードだけ」でロックをかけられる');
    await same('お試し版で、パスワードだけのログインを決めた');
    await pv.evaluate(async () => { await Tsuzuri.Store.vault.disable('otameshi no aikotoba desu'); });
    assert(await pv.evaluate(() => !Tsuzuri.Store.vault.on), '確かめのロックは、外しておく');
    await pv.keyboard.press('Escape');
    await same('お試し版のログインをやめた');
  }

  // ── 作れるのは練習帳だけ
  const refused = await pv.evaluate(async () => {
    const T = Tsuzuri; const r = {}; const n0 = (await T.Store.listProjects()).length;
    await T.App.createProject('お試し版で作ろうとした作品'); r.toast = (document.getElementById('toast') || {}).textContent || '';
    try { await T.Store.saveProject(T.Store.newProject('じかに保存')); r.save = 'できた'; } catch (e) { r.save = e.message; }
    try { await T.Store.importProject({ title: '取り込み', chapters: [] }); r.imp = 'できた'; } catch (e) { r.imp = e.message; }
    await T.App.importBackup(); await T.ImportDialog.open({ mode: 'new' }); r.dialog = !!document.querySelector('.modal-overlay');
    r.n = (await T.Store.listProjects()).length - n0; return r;
  });
  assert(refused.n === 0 && SORRY.test(refused.toast) && SORRY.test(refused.save) && SORRY.test(refused.imp) && !refused.dialog, '新しい作品・取り込み・バックアップの読み込みは断る（「' + refused.toast.slice(0, 24) + '…」）');
  await pv.evaluate(() => Tsuzuri.App.navigate('home')); await pv.waitForSelector('.otameshi-note');
  const home = await pv.evaluate(() => ({ btns: [...document.querySelectorAll('.home-hero button')].filter((b) => b.getClientRects().length).map((b) => b.textContent.trim()), note: document.querySelector('.otameshi-note').textContent, news: String(OTAMESHI_INFO.label).split('|').map((t) => t.trim()).filter(Boolean), cards: [...document.querySelectorAll('.project-card h3')].map((x) => x.textContent), badge: (() => { const b = document.querySelector('.otameshi-badge'); const r = b.getBoundingClientRect(); return r.top === 0 && r.height <= 16 && r.width > 40 && getComputedStyle(b).pointerEvents === 'none'; })() }));
  assert(home.btns.join() === '新しい作品,質問する,使い方を見る' && home.cards.every((t) => /練習帳/.test(t)), '作品の一覧に出るのは「' + home.btns.join('・') + '」と、練習帳だけ');
  await pv.evaluate(() => { const t = document.getElementById('toast'); if (t) t.textContent = ''; });
  const had = await pv.evaluate(async () => (await Tsuzuri.Store.listProjects()).length);
  await pv.locator('.home-hero button', { hasText: '新しい作品' }).click();
  const press = await pv.evaluate(async () => ({ toast: (document.getElementById('toast') || {}).textContent || '', modal: !!document.querySelector('.modal'), n: (await Tsuzuri.Store.listProjects()).length }));
  assert(SORRY.test(press.toast) && !press.modal && press.n === had, '「新しい作品」を押すと、名前をたずねる前に、練習帳だけだと知らせる');
  assert(/お試し版です/.test(home.note) && /いつもの夢筆にそのままあります/.test(home.note) && /このサイトのデータ/.test(home.note) && home.news.length && home.news.every((t) => home.note.includes(t)) && home.badge, 'お試し版だと分かる説明・今回の新しいところ・上の「お試し版」の札が出る（押す所はふさがない）');

  // ── わざと全部消そうとする
  const wipe = await pv.evaluate(async () => {
    const r = {}; localStorage.clear(); sessionStorage.clear();
    try { Storage.prototype.clear.call(localStorage); r.proto = 'できた'; } catch (e) { r.proto = '断られた'; }
    localStorage.removeItem('tsuzuri.settings'); localStorage.setItem('tsuzuri.settings', '{"theme":"こわす"}');
    await new Promise((ok) => { const q = indexedDB.deleteDatabase('tsuzuri'); q.onsuccess = q.onerror = q.onblocked = () => ok(); });
    r.sw = 'serviceWorker' in navigator; r.caches = typeof caches; r.dir = typeof showDirectoryPicker; document.cookie = 'otameshi=1'; r.cookie = document.cookie;
    r.cred = 'credentials' in navigator; r.pk = typeof window.PublicKeyCredential;
    try { await navigator.credentials.create({ publicKey: {} }); r.made = 'できた'; } catch (e) { r.made = '断られた'; }
    for (const k of ['localStorage', 'sessionStorage', 'BroadcastChannel', 'caches', 'OTAMESHI']) { try { delete window[k]; Object.defineProperty(window, k, { value: 1 }); r[k] = '書き換えられた'; } catch (e) { /* 変えられない（よい） */ } }
    try { IDBFactory.prototype.open = null; } catch (e) { /* なし */ } r.idb = typeof IDBFactory.prototype.open;
    return r;
  });
  assert(!wipe.sw && wipe.caches === 'undefined' && wipe.dir === 'undefined' && wipe.cookie === '' && !wipe.localStorage && !wipe.OTAMESHI && wipe.idb === 'function' && wipe.proto === '断られた', 'サービスワーカー・Cache・フォルダへの保存・cookie は使えず、保存場所の分け方を後から変えることもできない');
  assert(!wipe.cred && wipe.pk === 'undefined' && wipe.made === '断られた', 'パスキー（指紋・顔）は、お試し版では作れない（本番と同じアドレスに残さない）');
  await same('お試し版から「全部消す」を、わざと試した');
  assert((await ctx.cookies()).length === 0, 'cookie も残らない');
  const held = await pv.evaluate(() => navigator.locks.request('tsuzuri-vault', async () => (await navigator.locks.query()).held.map((l) => l.name)));
  assert(held.includes('otameshi1:tsuzuri-vault') && !held.includes('tsuzuri-vault'), '順番待ち（Web Locks）の名前も分かれている');

  // ── 本番のタブは、いつもどおり
  const alive = await prod.evaluate(async () => { const T = Tsuzuri; const l = (await T.Store.listProjects()).map((m) => m.title); return { l, body: T.App.project && T.App.project.chapters[0].body, conflict: !!T.App.conflict, theme: T.App.settings.theme, toast: (document.getElementById('toast') || {}).textContent || '' }; });
  assert(alive.l.length === 2 && /消えてはいけません/.test(alive.body) && !alive.conflict && alive.theme === 'sepia', '開いたままの本番のタブも、いつもどおり（' + alive.l.join('・') + '）');
  const pv2 = await ctx.newPage(); await pv2.goto(base + PREFIX + 'privacy.html'); // 素のページから、お試し版の名前で書いてみる
  await pv.evaluate(() => { window.__ev = []; window.addEventListener('storage', (e) => window.__ev.push(e.key)); });
  await prod.evaluate(async () => { const T = Tsuzuri; T.App.project.chapters[0].body += '本番で書き足した。'; T.App.touch(); await T.App.saveNow(); });
  await pv2.evaluate(() => { localStorage.setItem('otameshi1:tsuzuri.testEvent', '1'); localStorage.removeItem('otameshi1:tsuzuri.testEvent'); }); await pv2.close();
  await pv.waitForTimeout(300);
  const ev = await pv.evaluate(() => window.__ev);
  assert(ev.length >= 1 && ev.every((k) => k === 'tsuzuri.testEvent'), '本番のタブが書いた知らせは届かず、お試し版どうしの知らせだけが届く（' + [...new Set(ev)].join('・') + '）');
  assert(await pv.evaluate(async () => (await Tsuzuri.Store.listProjects().catch(() => [])).every((m) => /練習帳/.test(m.title))), '本番で書いても、お試し版には出ない');
  await prod.reload(); await boot(prod);
  const again = await prod.evaluate(async () => { const T = Tsuzuri; const m = (await T.Store.listProjects()).find((x) => x.title === '本番の大事な作品'); return (await T.Store.loadProject(m.id)).chapters[0].body; });
  assert(/本番で書き足した。$/.test(again), '本番を開き直しても、作品がそのまま読める');

  // ── はじめから試す：まっさらな場所へ移る（前の練習帳も、本番も、消さない）
  const mid = await settled(ctx, base);
  await pv.goto(base + PREFIX); await boot(pv);
  await pv.locator('.tour-welcome-pop .tour-later').click({ timeout: 8000 }).catch(() => {});
  await pv.locator('.otameshi-note button', { hasText: 'はじめて開いた画面から試す' }).click();
  await pv.locator('.modal .btn', { hasText: 'はじめから試す' }).click();
  await pv.waitForFunction(() => window.OTAMESHI && OTAMESHI.n === 2 && window.Tsuzuri && Tsuzuri.App && Tsuzuri.App.route, null, { timeout: 15000 });
  await pv.waitForSelector('.tour-welcome-pop .tour-title', { timeout: 15000 });
  const end = await snapshot(ctx, base);
  assert(end.prod === mid.prod && end.own.idb.some((d) => d.startsWith('otameshi2:')) && end.own.local.some((k) => k.startsWith('otameshi1:')), '「はじめて開いた画面から試す」は、別のまっさらな場所へ移るだけ（本番も、前の練習帳の保存も消さない）');
  assert(errs.length === 0, 'エラーなし ' + errs.join(' / '));
  await ctx.close();
}

async function lockCase(browser, base) {
  console.log('本番にパスワードのロックをかけているとき');
  const ctx = await browser.newContext(); await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const prod = await ctx.newPage(); await seed(prod, base, { lock: 'honban-no-aikotoba-2026' });
  const before = await settled(ctx, base);
  assert(!/消えてはいけません/.test(before.prod) && /vault/.test(before.prod), '本番の作品は、暗号化されて入っている');
  const pv = await ctx.newPage(); await pv.goto(base + PREFIX); await boot(pv);
  assert(await pv.evaluate(async () => !Tsuzuri.Store.vault.on && (await Tsuzuri.Store.listProjects()).length === 0), 'お試し版は、本番のロックに関係なく開く（本番の中身は見えない）');
  await pv.locator('.tour-welcome-pop .tour-next').click();
  await pv.waitForFunction(() => { const s = Tsuzuri.Tour.state(); return s && s.id === 'first'; }, null, { timeout: 15000 });
  await pv.evaluate(async () => { const T = Tsuzuri; T.Tour.stop(); await T.App.saveNow(); await T.Store.vault.enable('otameshi-no-aikotoba-1'); await T.App.saveNow(); });
  await pv.evaluate(() => { try { return Tsuzuri.Lock && Tsuzuri.Lock.lockNow('manual'); } catch (e) { return null; } }).catch(() => {});
  await prod.waitForTimeout(1500);
  const now = await snapshot(ctx, base);
  assert(now.prod === before.prod, 'お試し版でロックをかけても、本番のロックと作品は1文字も変わらない ' + (now.prod === before.prod ? '' : changes(before.prod, now.prod).join(' / ')));
  assert(now.own.idb.length === 1 && now.own.local.length > 3, 'お試し版のロックは、お試し版の場所にだけ入っている');
  assert(await prod.evaluate(async () => (await Tsuzuri.Store.listProjects()).length === 2 && !document.querySelector('.lock-screen, #lock')).catch(() => false), '開いたままの本番のタブは、お試し版のロックにつられない');
  await ctx.close();
}

/** 新しい版を置いたら、前のページが残っていても、いつも新しい版が出る */
async function freshCase() {
  console.log('新しい版を置いたとき');
  // page.route を使うと、ブラウザに残したページ（HTTP キャッシュ）が使われなくなるので、書体の通信は別のやり方で止める
  const browser = await chromium.launch({ args: ['--host-resolver-rules=MAP fonts.googleapis.com 127.0.0.1:9,MAP fonts.gstatic.com 127.0.0.1:9'] });
  let on = null; const seen = { page: 0 };
  // 「新しい版」：同じ中身で、印（build）と、見分けるための印（meta）だけを変えたもの
  const tweak = (rel, f) => {
    if (rel === 'index.html') seen.page++;
    if (!on) return null;
    if (rel === 'otameshi/info.js') return require('fs').readFileSync(f, 'utf8').replace(/"build":"[0-9a-f]+"/, `"build":"${on.build}"`);
    if (rel === 'index.html' && on.page) return require('fs').readFileSync(f, 'utf8').replace(/info\.js\?v=[0-9a-f]+/, 'info.js?v=' + on.build).replace(/(name="otameshi-build" content=")[0-9a-f]+/, '$1' + on.build).replace('</title>', `</title>\n<meta name="otameshi-test" content="${on.build}">`);
    return null;
  };
  const srv = await serve(app, 0, { tweak }); const base = `http://127.0.0.1:${srv.port}`;
  const mark = (p) => p.evaluate(() => { const m = document.querySelector('meta[name="otameshi-test"]'); return m ? m.content : '前の版'; });
  const ready = (p) => p.waitForFunction(() => window.Tsuzuri && Tsuzuri.App && Tsuzuri.App.route && !document.querySelector('#boot:not(.boot-out)'), null, { timeout: 30000 });
  const calm = async (ctx) => { await ctx.addInitScript(() => { for (const k of ['tourAutoStarted', 'tourOffered', 'tipsOff', 'renameNoticed']) if (localStorage.getItem('otameshi1:tsuzuri.' + k) === null) localStorage.setItem('otameshi1:tsuzuri.' + k, 'true'); if (localStorage.getItem('otameshi1:tsuzuri.tutorialVer') === null) localStorage.setItem('otameshi1:tsuzuri.tutorialVer', '4'); }); };
  try {
    const ctx = await browser.newContext(Object.assign({}, devices['Pixel 7'])); await calm(ctx); const errs = [];
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message));
    await p.goto(base + PREFIX); await ready(p);
    assert(await mark(p) === '前の版' && seen.page === 1 && !(await p.locator('.otameshi-fresh').count()), '新しい版がないときは、開き直さず、知らせも出さない');
    // 前のページがブラウザに残っている（max-age=600）ところへ、新しい版を置く
    on = { build: 'aaaa000001', page: true };
    const q = await ctx.newPage(); q.on('pageerror', (e) => errs.push(e.message)); const views = []; q.on('framenavigated', (f) => { if (f === q.mainFrame()) views.push(f.url()); });
    const shown = []; await q.exposeFunction('__shown', (m) => shown.push(m));
    await q.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const m = document.querySelector('meta[name="otameshi-test"]'); const id = m ? m.content : '前の版'; const t = setInterval(() => { if (document.querySelector('.otameshi-note') && !document.querySelector('#boot:not(.boot-out)')) { clearInterval(t); window.__shown(id); } }, 20); }); });
    await q.goto(base + PREFIX); await q.waitForFunction(() => document.querySelector('meta[name="otameshi-test"]'), null, { timeout: 15000 }); await ready(q); await q.waitForTimeout(600);
    assert(await mark(q) === 'aaaa000001' && views.length === 2, `前のページが残っていても、開いたときに新しい版へ1回だけ開き直す（開いた回数 ${views.length}）`);
    assert(shown.length === 1 && shown[0] === 'aaaa000001', '前の版の画面は、途中でも見せない（読み込み画面のまま入れ替わる）');
    await q.close();
    // 開いたままのタブ：書いている途中で戻ってきたとき
    await p.evaluate(async () => { await Tsuzuri.Tour.openPractice('write'); Tsuzuri.Tour.stop(); });
    await p.waitForSelector('.editor-main textarea, .editor-main [contenteditable]');
    await p.evaluate(() => { const T = Tsuzuri; T.App.project.chapters[0].body = '書きかけの文。'; T.App.touch(); window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })); });
    await p.locator('.otameshi-fresh').waitFor({ timeout: 8000 });
    assert(await mark(p) === '前の版', '書いている画面では、勝手に開き直さず、下に「新しいお試し版があります」と出す');
    const bar = await p.evaluate(() => { const b = document.querySelector('.otameshi-fresh').getBoundingClientRect(); return { in: b.left >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1, h: [...document.querySelectorAll('.otameshi-fresh button')].map((x) => Math.round(x.getBoundingClientRect().height)) }; });
    assert(bar.in, '知らせは画面の中に収まる（ボタンの高さ ' + bar.h.join('・') + '）');
    await p.locator('.otameshi-fresh .btn', { hasText: '新しい版で開く' }).click();
    await p.waitForFunction(() => document.querySelector('meta[name="otameshi-test"]'), null, { timeout: 15000 }); await ready(p);
    assert(await p.evaluate(async () => { const id = Tsuzuri.Tour.practiceId(); return (await Tsuzuri.Store.loadProject(id)).chapters[0].body === '書きかけの文。'; }), '押すと、書きかけを保存してから、新しい版で開く');
    // 一覧を見ているだけのタブに戻ったとき
    await p.evaluate(() => Tsuzuri.App.navigate('home')); on = { build: 'aaaa000002', page: true };
    await p.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true })));
    await p.waitForFunction(() => { const m = document.querySelector('meta[name="otameshi-test"]'); return m && m.content === 'aaaa000002'; }, null, { timeout: 15000 }); await ready(p);
    assert(true, '作品の一覧を見ているだけのときは、戻ってきたら新しい版に開き直す');
    // 置き直している途中：印だけ新しく、ページはまだ前のまま
    on = { build: 'aaaa000003', page: false }; const n0 = seen.page;
    const r = await ctx.newPage(); r.on('pageerror', (e) => errs.push(e.message)); const turns = []; r.on('framenavigated', (f) => { if (f === r.mainFrame()) turns.push(1); });
    await r.goto(base + PREFIX); await r.locator('.otameshi-fresh').waitFor({ timeout: 20000 }); await r.waitForTimeout(2500);
    assert(turns.length === 2 && seen.page - n0 <= 4, `開き直しても変わらないときは、くり返さず、知らせだけを出す（開いた回数 ${turns.length}）`);
    // つながらないとき
    on = { build: 'aaaa000004', page: true }; await r.evaluate(() => { document.querySelector('.otameshi-fresh').hidden = true; });
    await ctx.setOffline(true); await r.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }))); await r.waitForTimeout(1200);
    assert(await r.evaluate(() => document.querySelector('.otameshi-fresh').hidden && Tsuzuri.App.route === 'home'), 'つながらないときは、いまの版のまま使える'); await ctx.setOffline(false);
    // 返事がとても遅いとき：待たずに始める
    await ctx.route(/otameshi\/info\.js$/, async (x) => { await new Promise((ok) => setTimeout(ok, 4000)); await x.continue().catch(() => {}); });
    const s = await ctx.newPage(); const t0 = Date.now(); await s.goto(base + PREFIX); await ready(s); const took = Date.now() - t0;
    assert(took < 4000, `返事が遅いときは、待ちつづけずに始める（${(took / 1000).toFixed(1)}秒で始まった。返事は4秒後）`);
    assert(errs.length === 0, 'エラーなし ' + errs.join(' / '));
    await ctx.close();
  } finally { await browser.close(); await srv.close(); }
}

async function noGuard(browser, base) {
  console.log('保存場所を分ける部品が読み込めなかったとき');
  const ctx = await browser.newContext(); await ctx.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  const prod = await ctx.newPage(); await seed(prod, base); await settled(ctx, base); await prod.close();
  const before = await snapshot(ctx, base);
  await ctx.route(/otameshi\/guard\.js/, (r) => r.fulfill({ status: 404, body: '' }));
  const pv = await ctx.newPage(); await pv.goto(base + PREFIX); await pv.waitForTimeout(1500);
  const r = await pv.evaluate(() => ({ t: document.body.textContent, app: !!(window.Tsuzuri && window.Tsuzuri.App) }));
  assert(/お試し版を開けませんでした/.test(r.t) && !r.app, 'アプリを動かさず、「お試し版を開けませんでした」と出す（本番の保存場所のまま動かない）');
  await ctx.unroute(/otameshi\/guard\.js/); await ctx.route(/otameshi\/ui\.js/, (q) => q.fulfill({ status: 404, body: '' }));
  const pv3 = await ctx.newPage(); await pv3.goto(base + PREFIX); await pv3.waitForTimeout(1500);
  const u = await pv3.evaluate(() => ({ t: document.body.textContent, route: window.Tsuzuri && Tsuzuri.App && Tsuzuri.App.route }));
  assert(/お試し版を開けませんでした/.test(u.t) && !u.route, '「練習帳だけ」にする部品が読み込めなかったときも、アプリを始めない');
  assert((await snapshot(ctx, base)).prod === before.prod, 'どちらのときも、本番の保存は1文字も変わらない');
  await ctx.close();
}

(async () => {
  const srv = await serve(app); const base = `http://127.0.0.1:${srv.port}`;
  const browser = await chromium.launch(); let code = 0;
  try {
    await Promise.all([main(browser, base, Object.assign({}, devices['Pixel 7']), 'スマートフォン'), lockCase(browser, base), noGuard(browser, base)]);
    await freshCase();
    await main(browser, base, { viewport: { width: 1280, height: 800 } }, 'パソコン');
  } catch (e) { console.log('  ✗ 途中で止まりました：' + e.stack); ng++; }
  await browser.close(); await srv.close();
  console.log(`\n${ng ? '不合格' : '合格'}：${ok} 件が合格・${ng} 件が不合格`); process.exit(ng ? 1 : code);
})();
