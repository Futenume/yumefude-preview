// 本番の夢筆（Futenume/1843）の写しから、お試し版を組み立てる。依存パッケージなし。
//   node tools/make.mjs --src <夢筆のフォルダ> --out <お試し版を置くフォルダ> --label "ほかに変わったこと" [--date 2026-12-22] [--show news,people,gift] [--live people,gift] [--try feedback]
//   --show は、動かして見せる話（chapters.js の key を「,」で区切る）。--live は、そのうち、もう本番に出したもの（一覧の下のほうに、分けて並べる）。
//   --label は、そのほかに変わったこと（「|」で区切ると、箇条書きになる）。
//   --try は、すぐ行けるボタン（ui.js の TRY の名前を「,」で区切る）
//
// すること
//  ・アプリが使うファイル（本番の sw.js の一覧。FILES と、初めて使うときに読む LATER）だけを写す。manifest と sw.js は置かない（入れるアプリと、裏の更新は本番だけ）
//  ・index.html：いちばん先に otameshi/guard.js（保存場所を分ける）、最後に otameshi/ui.js（練習帳だけ・お試し版の札）を入れる。
//    検索に出さない印（noindex）を付け、本番を指す情報（canonical・共有用の情報・Search Console の確認）を外す
//  ・どの js も、先頭で「保存場所が分かれているか」を確かめる。guard.js が読み込めなかったときは、アプリを動かさない
//  ・js・css のアドレスに「?v=中身のハッシュ」を付ける（置き直したあとに、古いファイルが混ざらないように）
//  ・otameshi/fresh.js が、開いたときに otameshi/info.js の印（build）を確かめて、いつも新しい版を出す
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; };
const src = resolve(arg('src', '.'));
const out = resolve(arg('out', ''));
const label = arg('label', '');
const date = arg('date', '');
const tries = arg('try', '').split(',').filter(Boolean);
const shows = arg('show', '').split(',').filter(Boolean);
const live = arg('live', '').split(',').filter(Boolean);
if (live.some((k) => !shows.includes(k))) throw new Error('--live に、--show に無い話があります');
if (!arg('out')) throw new Error('--out を付けてください');
if (out === src || src.startsWith(out + '/')) throw new Error('--out が、写しの元と重なっています');
// 作り直すとき：前に自分で作ったフォルダ（otameshi/guard.js がある）だけを入れ替える
if (existsSync(out)) {
  if (!existsSync(join(out, 'otameshi', 'guard.js'))) throw new Error(out + ' は、お試し版のフォルダではありません（消さずに止めました）');
  rmSync(out, { recursive: true });
}

const put = (p, data) => { const f = join(out, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, data); };
const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 10);
const once = (s, re, to, what) => { const m = s.match(new RegExp(re.source, re.flags.replace('g', '') + 'g')); if (!m || m.length !== 1) throw new Error(`index.html の「${what}」が ${m ? m.length : 0} 個あります（1個のはず）`); return s.replace(re, to); };

// アプリのファイルの一覧（本番の sw.js に書いてあるもの）
const sw = readFileSync(join(src, 'sw.js'), 'utf8');
const list = JSON.parse(/const FILES = (\{[\s\S]*?\});/.exec(sw)[1]);
// 初めて使うときに読むデータ（現実の世界の地図など）。本番では裏の更新が端末に取っておく。お試し版では、使うたびにふつうに読む
const later = /const LATER = (\{[\s\S]*?\});/.exec(sw); if (later) Object.assign(list, JSON.parse(later[1]));
let html = readFileSync(join(src, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map((m) => m[1]);
const styles = [...html.matchAll(/<link rel="stylesheet" href="(css\/[^"]+)">/g)].map((m) => m[1]);

// 保存場所が分かれていなければ、どのファイルも動かさない（行の数を変えないよう、1行目の頭に続けて書く）
const STOP = "if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } ";

const v = {};
for (const f of Object.keys(list)) {
  if (f === 'index.html' || f === 'manifest.webmanifest') continue;
  if (scripts.includes(f)) { const t = STOP + readFileSync(join(src, f), 'utf8'); put(f, t); v[f] = hash(t); continue; }
  mkdirSync(dirname(join(out, f)), { recursive: true });
  copyFileSync(join(src, f), join(out, f));
  v[f] = hash(readFileSync(join(src, f)));
}
for (const f of ['guard.js', 'fresh.js', 'show.js', 'chapters.js', 'ui.js', 'ui.css']) { const t = readFileSync(join(here, f)); put('otameshi/' + f, t); v['otameshi/' + f] = hash(t); }
// build … 置いたもの全部の印。index.html の中（meta）と、info.js の両方に書く。開いているページの印と、置いてある info.js の印が
// 違えば、新しい版がある（fresh.js）。印を index.html に書くのは、前の index.html だけがブラウザに残っていることがあるため
const build = hash(JSON.stringify([v, html, label, date, tries, shows, live]));
const info = `window.OTAMESHI_INFO = Object.freeze(${JSON.stringify({ label, date, tries, shows, live, build, version: /id: '([0-9a-f]+)'/.exec(readFileSync(join(src, 'js/version.js'), 'utf8'))[1] })});\n`;
put('otameshi/info.js', info); v['otameshi/info.js'] = hash(info);

// index.html
const NOINDEX = '<meta name="robots" content="noindex, nofollow, noarchive">';
html = html.replace(/<!--[\s\S]*?-->\n?/g, '');
html = once(html, /<link rel="canonical"[^>]*>\n?/, '', 'canonical');
html = html.replace(/<meta property="og:[^>]*>\n?/g, '').replace(/<meta name="google-site-verification"[^>]*>\n?/g, '').replace(/<meta name="description"[^>]*>\n?/g, '').replace(/<meta name="robots"[^>]*>\n?/g, '');
html = once(html, /<link rel="manifest"[^>]*>\n?/, '', 'manifest');
html = html.replace(/(<meta name="apple-mobile-web-app-title" content=")[^"]*"/, '$1夢筆 お試し"');
html = once(html, /<title>[^<]*<\/title>/, '<title>お試し版｜夢筆（ゆめふで）</title>', 'title');
html = once(html, /(<meta http-equiv="Content-Security-Policy"[^>]*>\n)/, (m) => m + `${NOINDEX}\n<meta name="otameshi-build" content="${build}">\n<script src="otameshi/guard.js?v=${v['otameshi/guard.js']}"></script>\n<script src="otameshi/info.js?v=${v['otameshi/info.js']}"></script>\n<script src="otameshi/fresh.js?v=${v['otameshi/fresh.js']}"></script>\n`, 'CSP');
html = html.replace(/<script src="(js\/[^"]+)"><\/script>/g, (m, f) => `<script src="${f}?v=${v[f]}"></script>`);
html = html.replace(/<link rel="stylesheet" href="(css\/[^"]+)">/g, (m, f) => `<link rel="stylesheet" href="${f}?v=${v[f]}">`);
html = once(html, /<\/head>/, `<link rel="stylesheet" href="otameshi/ui.css?v=${v['otameshi/ui.css']}">\n</head>`, 'head の終わり');
html = once(html, /<\/body>/, `${['show.js', 'chapters.js', 'ui.js'].map((f) => `<script src="otameshi/${f}?v=${v['otameshi/' + f]}"></script>\n`).join('')}</body>`, 'body の終わり');
if (scripts.some((f) => !v[f]) || styles.some((f) => !v[f])) throw new Error('写していない js・css があります');
if (html.indexOf('otameshi/guard.js') > html.search(/<script src="js\//)) throw new Error('guard.js が、アプリより先に入っていません');
if (/futenume\.github\.io/.test(html)) throw new Error('index.html に、本番のアドレスが残っています');
put('index.html', html);
// プライバシーポリシーのページにも、検索に出さない印を付ける
const priv = readFileSync(join(src, 'privacy.html'), 'utf8').replace(/<link rel="canonical"[^>]*>\n?/, '').replace(/<meta name="robots"[^>]*>\n?/, '');
put('privacy.html', once(priv, /(<meta charset="utf-8">\n?)/i, (m) => m + NOINDEX + '\n', 'privacy.html の charset'));
console.log(`お試し版を作りました：${out}（${Object.keys(v).length + 2} ファイル）`);
