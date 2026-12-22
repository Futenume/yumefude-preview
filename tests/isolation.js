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
  if (await pv.evaluate(() => (OTAMESHI_INFO.tries || []).includes('timeline'))) {
    const open = async () => {
      await pv.evaluate(() => Tsuzuri.App.navigate('home')); await pv.locator('.otameshi-note .btn', { hasText: '年表を見る' }).click(); await pv.waitForSelector('.tlb-card');
      return pv.evaluate(() => ({ practice: Tsuzuri.Tour.isPractice(Tsuzuri.App.project), cards: [...document.querySelectorAll('.tlb-title')].map((e) => e.textContent), rows: [...document.querySelectorAll('.tlb-name')].map((e) => e.textContent).join(), same: document.querySelectorAll('.tlb-band').length }));
    };
    const a = await open();
    assert(a.practice && a.cards.length === 7 && a.rows === '現代,異世界' && a.same === 1, '「段に分けた年表を見る」で、練習帳の年表（例の出来事7つ）が開く');
    await pv.evaluate(async () => { Tsuzuri.App.project.timeline[0].title = '書き直した出来事'; Tsuzuri.App.touch(); await Tsuzuri.App.saveNow(); });
    const b = await open();
    assert(b.cards.length === 7 && b.cards.includes('書き直した出来事'), 'もう一度押しても、書き直した年表のまま');
    await pv.evaluate(async () => { await Tsuzuri.App.saveNow(); Tsuzuri.App.navigate('home'); });
    await same('年表のボタンを押して、書き直した');
  }
  if (await pv.evaluate(() => (OTAMESHI_INFO.tries || []).includes('pace'))) {
    const n0 = await pv.evaluate(async () => ({ n: (await Tsuzuri.Store.listProjects()).length, id: Tsuzuri.Tour.practiceId() }));
    const open = async () => {
      await pv.evaluate(() => Tsuzuri.App.navigate('home')); await pv.locator('.otameshi-note .btn', { hasText: '時間の進み方が違う世界の例を見る' }).click();
      await pv.waitForFunction(() => document.querySelectorAll('.tlb-card').length === 8, null, { timeout: 15000 });
      return pv.evaluate(async () => ({ practice: Tsuzuri.Tour.isPractice(Tsuzuri.App.project), title: Tsuzuri.App.project.title, first: Tsuzuri.App.project.timeline[0].title, bands: document.querySelectorAll('.tlb-band').length, pace: [...document.querySelectorAll('.tlb-pace')].map((e) => e.textContent.trim()).join('／'), here: [...document.querySelectorAll('.tlb-here')].map((e) => e.textContent.trim()).filter(Boolean).length, n: (await Tsuzuri.Store.listProjects()).length, id: Tsuzuri.Tour.practiceId() }));
    };
    const a = await open();
    assert(a.practice && a.bands === 3 && /「現代」の1日 ＝ この段の1年/.test(a.pace) && a.here > 0 && a.n === n0.n + 1 && a.id === n0.id, '「時間の進み方が違う世界の例を見る」で、別の練習帳に例の年表ができる（' + a.pace + '・ふだんの練習帳はそのまま）');
    await pv.evaluate(async () => { Tsuzuri.App.project.timeline[0].title = '書き直した出来事'; Tsuzuri.App.touch(); await Tsuzuri.App.saveNow(); });
    const b = await open();
    assert(b.n === a.n && b.first === '書き直した出来事', 'もう一度押しても、同じ練習帳が、書き直したまま開く');
    await pv.evaluate(async () => { await Tsuzuri.App.saveNow(); Tsuzuri.App.navigate('home'); });
    await same('時間の進み方の例を開いて、書き直した');
  }

  if (await pv.evaluate(() => (OTAMESHI_INFO.tries || []).includes('backup'))) {
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await pv.locator('.otameshi-note .btn', { hasText: 'バックアップを書き出してみる' }).click();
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
  if (await pv.evaluate(() => (OTAMESHI_INFO.tries || []).includes('aikey'))) {
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await pv.locator('.otameshi-note .btn', { hasText: 'AI のキーの注意書きを見る' }).click();
    await pv.waitForSelector('.modal .key-care');
    assert(/人に見せないでください/.test(await pv.locator('.modal .key-care').textContent()), '「AI のキーの注意書きを見る」で、設定の「AI」が開く');
    await pv.keyboard.press('Escape');
  }

  if (await pv.evaluate(() => (OTAMESHI_INFO.tries || []).includes('login'))) {
    await pv.evaluate(() => Tsuzuri.App.navigate('home')); await pv.locator('.otameshi-note .btn', { hasText: 'ログインの選び方を見る' }).click();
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
  assert(home.btns.join() === '新しい作品,使い方を見る' && home.cards.every((t) => /練習帳/.test(t)), '作品の一覧に出るのは「' + home.btns.join('・') + '」と、練習帳だけ');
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
    for (const k of ['localStorage', 'sessionStorage', 'BroadcastChannel', 'caches', 'OTAMESHI']) { try { delete window[k]; Object.defineProperty(window, k, { value: 1 }); r[k] = '書き換えられた'; } catch (e) { /* 変えられない（よい） */ } }
    try { IDBFactory.prototype.open = null; } catch (e) { /* なし */ } r.idb = typeof IDBFactory.prototype.open;
    return r;
  });
  assert(!wipe.sw && wipe.caches === 'undefined' && wipe.dir === 'undefined' && wipe.cookie === '' && !wipe.localStorage && !wipe.OTAMESHI && wipe.idb === 'function' && wipe.proto === '断られた', 'サービスワーカー・Cache・フォルダへの保存・cookie は使えず、保存場所の分け方を後から変えることもできない');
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
    await main(browser, base, { viewport: { width: 1280, height: 800 } }, 'パソコン');
  } catch (e) { console.log('  ✗ 途中で止まりました：' + e.stack); ng++; }
  await browser.close(); await srv.close();
  console.log(`\n${ng ? '不合格' : '合格'}：${ok} 件が合格・${ng} 件が不合格`); process.exit(ng ? 1 : code);
})();
