if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /*
 * 夢筆 — UI ユーティリティ（DOM 生成・アイコン・モーダル・トーストなど）
 */
(function (NS) {
  'use strict';

  // ───── HTML を画面に入れる入口（Trusted Types） ─────
  // CSP の require-trusted-types-for 'script' により、innerHTML などへ文字列をそのまま入れるとブラウザが止める
  // （DOM の XSS を防ぐしくみ。MDN「Trusted Types API」）。HTML を入れるのは setHTML だけにして、
  // ①スクリプトが動かない場所（template）で組み立て、②危ないタグ・属性（script・iframe・on〜=・javascript: など）を取り除いてから、
  // ③できた要素を画面へ移す。作品の文字はもともとエスケープしてから HTML にしているので、ここは念のための二重の守り。
  const TT = typeof window !== 'undefined' && window.trustedTypes && window.trustedTypes.createPolicy ? window.trustedTypes : null;
  const inertPolicy = TT ? TT.createPolicy('tsuzuri-html', { createHTML: (s) => String(s) }) : null;
  const swPolicy = TT ? TT.createPolicy('tsuzuri-sw', {
    createScriptURL: (u) => {
      const x = new URL(u, location.href);
      if (x.origin === location.origin && /\/(sw|js\/realwork)\.js$/.test(x.pathname)) return x.href;
      throw new TypeError('読み込めないスクリプトです');
    },
  }) : null;
  const BAD_TAGS = new Set(['script', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet', 'link', 'meta', 'base', 'form', 'input', 'button', 'textarea', 'select',
    'template', 'noscript', 'style', 'foreignobject', 'animate', 'set', 'animatemotion', 'animatetransform', 'handler', 'listener', 'portal']);
  const URL_ATTRS = new Set(['href', 'src', 'xlink:href', 'action', 'formaction', 'srcset', 'background', 'poster', 'data', 'codebase']);
  const BAD_URL = /^\s*(javascript|vbscript|data:(?!image\/(png|jpe?g|gif|webp|avif|svg\+xml)[;,]))/i;
  let blocked = 0;
  function cleanTree(root) {
    const walker = document.createTreeWalker(root, 1 /* NodeFilter.SHOW_ELEMENT */);
    const drop = [];
    for (let el = walker.nextNode(); el; el = walker.nextNode()) {
      if (BAD_TAGS.has(el.localName.toLowerCase())) { drop.push(el); continue; }
      for (let i = el.attributes.length - 1; i >= 0; i--) {
        const a = el.attributes[i];
        const n = a.name.toLowerCase();
        if (n.startsWith('on') || (URL_ATTRS.has(n) && BAD_URL.test(a.value.replace(/[\u0000-\u001f]/g, '')))) { el.removeAttribute(a.name); blocked++; }
      }
    }
    drop.forEach((el) => { el.remove(); blocked++; });
  }
  /** HTML（自分で組み立てたもの）を el の中身にする */
  function setHTML(el, html) {
    const t = document.createElement('template');
    t.innerHTML = inertPolicy ? inertPolicy.createHTML(html) : String(html);
    const before = blocked;
    cleanTree(t.content);
    if (blocked !== before && typeof console !== 'undefined') console.warn('夢筆：安全でない HTML の一部を取り除きました');
    el.replaceChildren(t.content);
    return el;
  }
  /** ほかのサイトから来た HTML を、表示せずに読む（DOMParser の文書ではスクリプトも画像も動かない） */
  function parseHTMLDoc(html) {
    return new DOMParser().parseFromString(inertPolicy ? inertPolicy.createHTML(html) : String(html), 'text/html');
  }
  /** 画面とは別に動くスクリプトの URL（このサイトの sw.js と、地図の計算をする js/realwork.js だけ） */
  function swURL(u) { return swPolicy ? swPolicy.createScriptURL(u) : u; }

  // ───── 画面の言葉（js/i18n.js） ─────
  // 画面に出す文字は、ここを通る。選んだ言葉の表にあれば、その言葉にする（無ければ日本語のまま）。
  // 作品の題名・設定資料の名前など、書いた人の言葉は same() で包み、訳さない。
  const tr = (s) => (NS.I18N && NS.I18N.t ? NS.I18N.t(s) : s);
  /**
   * 数や名前が入る言葉。「{n}字」のように書いておくと、訳してから {n} を中身に置きかえる。
   * 例：UI.tf('{n}字', { n: UI.fmtNum(8) }) → 日本語「8字」／英語「8 characters」
   */
  const tf = (s, vals) => {
    if (NS.I18N && NS.I18N.f) return NS.I18N.f(s, vals);
    let out = String(s);
    if (vals) Object.keys(vals).forEach((k) => { out = out.split('{' + k + '}').join(String(vals[k])); });
    return out;
  };
  /** 書いた人の言葉（訳さずに、そのまま出す） */
  function same(text) { return document.createTextNode(text == null ? '' : String(text)); }
  /** 言葉の表で置きかえる、しるしの名前 */
  const TR_ATTR = { title: 1, placeholder: 1, 'aria-label': 1, 'aria-description': 1, alt: 1 };

  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    if (props) {
      for (const k in props) {
        const v = props[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.keys(v).forEach((sk) => { if (sk.startsWith('--')) el.style.setProperty(sk, v[sk]); else el.style[sk] = v[sk]; });
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (k === 'html') setHTML(el, v);
        else if (k === 'value') el.value = v;
        else if (k === 'checked' || k === 'selected' || k === 'disabled' || k === 'readOnly' || k === 'multiple') el[k] = !!v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else if ((k === 'href' || k === 'src') && /^\s*(javascript|vbscript|data:text\/html)/i.test(String(v).replace(/[\u0000-\u001f]/g, ''))) continue; // 危ない URL は付けない
        else if (v === true) el.setAttribute(k, '');
        else if (TR_ATTR[k]) el.setAttribute(k, tr(String(v)));
        else el.setAttribute(k, v);
      }
    }
    append(el, children);
    return el;
  }

  // 中身を足す（null や false は飛ばす）。ブラウザの el.append(...) は null を文字の「null」にしてしまうので、
  // 「あるときだけ出す」物をまぜるときは、こちらを使う。
  function put(el, ...children) {
    append(el, children);
    return el;
  }

  function append(el, children) {
    children.forEach((c) => {
      if (c == null || c === false) return;
      if (Array.isArray(c)) append(el, c);
      else if (c instanceof Node) el.appendChild(c);
      else el.appendChild(document.createTextNode(tr(String(c))));
    });
  }

  function clear(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
    return el;
  }

  const ICONS = {
    pen: 'M12 20h9|M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
    book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5v14Z|M6.5 17A2.5 2.5 0 0 0 4 19.5 2.5 2.5 0 0 0 6.5 22H20v-5',
    users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z|M22 21v-2a4 4 0 0 0-3-3.87|M16 3.13a4 4 0 0 1 0 7.75',
    user: 'M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2|M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
    bulb: 'M9 18h6|M10 22h4|M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z',
    columns: 'M3 3h18v18H3z|M9 3v18|M15 3v18',
    map: 'M9 3 3 6v15l6-3 6 3 6-3V3l-6 3-6-3z|M9 3v15|M15 6v15',
    sliders: 'M4 21v-7|M4 10V3|M12 21v-9|M12 8V3|M20 21v-5|M20 12V3|M1 14h6|M9 8h6|M17 16h6',
    home: 'M3 10.5 12 3l9 7.5|M5 9v12h14V9',
    wrench: 'M20.6 7.2a5.4 5.4 0 0 1-7.1 6.5L6.9 20.3a2.2 2.2 0 0 1-3.2-3.2l6.6-6.6a5.4 5.4 0 0 1 6.5-7.1L13.7 6.5l.6 3.2 3.2.6z',
    plus: 'M12 5v14|M5 12h14',
    minus: 'M5 12h14',
    trash: 'M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z|M21 21l-4.3-4.3',
    download: 'M12 3v12|M7 10l5 5 5-5|M5 21h14',
    upload: 'M12 21V9|M7 14l5-5 5 5|M5 3h14',
    check: 'M20 6 9 17l-5-5',
    x: 'M18 6 6 18|M6 6l12 12',
    expand: 'M4 9V4h5|M20 9V4h-5|M4 15v5h5|M20 15v5h-5',
    shrink: 'M9 4v5H4|M15 4v5h5|M9 20v-5H4|M15 20v-5h5',
    trophy: 'M8 21h8|M12 17v4|M7 4h10v5a5 5 0 0 1-10 0z|M17 5h3v2a3 3 0 0 1-3 3|M7 5H4v2a3 3 0 0 0 3 3',
    rows: 'M3 4h18v6H3z|M3 14h18v6H3z',
    turn: 'M4 9h7v12H4z|M14 14h7v7h-7|M11 3h3a6 6 0 0 1 6 6v1|M17.5 7.8L20 10.3l2.5-2.5',
    message: 'M4 4h16v12H11l-5 4.5V16H4z|M8 8.5h8|M8 12h5',
    external: 'M14 4h6v6|M20 4l-9 9|M18 13.5V20H4V6h6.5',
    left: 'M15 18l-6-6 6-6',
    right: 'M9 18l6-6-6-6',
    up: 'M12 19V5|M5 12l7-7 7 7',
    down: 'M12 5v14|M19 12l-7 7-7-7',
    chevron: 'M6 9.5l6 6 6-6',
    undo: 'M9 14 4 9l5-5|M4 9h11a5 5 0 0 1 0 10h-3',
    redo: 'M15 14l5-5-5-5|M20 9H9a5 5 0 0 0 0 10h3',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z|M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    sparkles: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z|M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
    pin: 'M12 17v5|M9 3h6l-1 6 3 3v2H7v-2l3-3z',
    history: 'M3 12a9 9 0 1 0 3-6.7L3 8|M3 3v5h5|M12 7v5l3 2',
    menu: 'M4 6h16|M4 12h16|M4 18h16',
    more: 'M5 12h.01|M12 12h.01|M19 12h.01',
    vertical: 'M17 4v16|M12 4v16|M7 4v10',
    grip: 'M9 5h.01|M9 12h.01|M9 19h.01|M15 5h.01|M15 12h.01|M15 19h.01',
    hand: 'M18 11V6a2 2 0 0 0-4 0v5|M14 10V4a2 2 0 0 0-4 0v6|M10 10.5V6a2 2 0 0 0-4 0v8|M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.9-6-2.4l-3.6-3.6a2 2 0 0 1 2.8-2.8L7 15',
    cursor: 'M4 4l7 17 2.5-7.5L21 11z',
    mountain: 'M3 20 9.5 8l4 7 2.5-4L21 20z',
    brush: 'M18.4 2.6a2 2 0 0 1 3 3L12 15l-3-3z|M9 12c-2 0-4 1.5-4 4 0 1.5-1 2.5-2 3 1 1 3 1.5 5 1.5 3 0 4-2 4-4.5',
    tree: 'M12 22v-6|M12 3 6 12h3l-4 5h14l-4-5h3z',
    wave: 'M2 8c2-2 4-2 6 0s4 2 6 0 4-2 6 0|M2 16c2-2 4-2 6 0s4 2 6 0 4-2 6 0',
    route: 'M5 21a2 2 0 1 0 0-4 2 2 0 0 0 0 4z|M19 7a2 2 0 1 0 0-4 2 2 0 0 0 0 4z|M6.5 17.5C9 12 12 13 13 10s3-4 4.5-4.5',
    polygon: 'M12 3l9 6-3.5 11h-11L3 9z',
    marker: 'M12 22s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z|M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    text: 'M5 7V4h14v3|M12 4v16|M9 20h6',
    dice: 'M4 4h16v16H4z|M8.5 8.5h.01|M15.5 15.5h.01|M15.5 8.5h.01|M8.5 15.5h.01|M12 12h.01',
    image: 'M3 5h18v14H3z|M3 16l5-5 4 4 3-3 6 6|M15 9h.01',
    layers: 'M12 3 2 8l10 5 10-5z|M2 13l10 5 10-5',
    copy: 'M8 8h12v12H8z|M4 16V4h12',
    link: 'M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1|M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1',
    alert: 'M12 3 2 21h20z|M12 10v5|M12 18h.01',
    bell: 'M18 16.5V11a6 6 0 0 0-12 0v5.5L4.5 18.5h15z|M10 21.5h4',
    info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 11v6|M12 7.5h.01',
    ask: 'M4 4h16v12.5H11.5L7 20.5v-4H4z|M9.7 8.6a2.3 2.3 0 0 1 4.5.6c0 1.5-2.2 1.9-2.2 3.2|M12 14.3h.01',
    star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
    tag: 'M3 12V3h9l9 9-9 9z|M7.5 7.5h.01',
    save: 'M5 3h11l3 3v15H5z|M8 3v5h7|M8 21v-7h8v7',
    file: 'M14 3H6v18h12V7z|M14 3v4h4|M9 13h6|M9 17h6',
    clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M12 7v5l3 2',
    yen: 'M6 4l6 8 6-8|M12 12v8|M7.5 12.5h9|M7.5 16.5h9',
    sidebar: 'M3 4h18v16H3z|M9 4v16',
    panel: 'M3 4h18v16H3z|M15 4v16',
    compass: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M16 8l-2 6-6 2 2-6z',
    shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z|M9 12l2 2 4-4',
    globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z|M3 12h18|M12 3c2.5 2.5 3.5 5.5 3.5 9s-1 6.5-3.5 9c-2.5-2.5-3.5-5.5-3.5-9s1-6.5 3.5-9z',
    flag: 'M5 21V4|M5 4h11l-2 4 2 4H5',
    castle: 'M4 21V6h3v3h3V6h4v3h3V6h3v15z|M10 21v-5a2 2 0 0 1 4 0v5|M12 6V2l3 1.5-3 1.5',
    flame: 'M12 3c1 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2.4 1.2-4 2.5-5.2.3 1.7 1 2.6 2 3C11 8.5 10.5 6 12 3z',
    sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z|M12 2v2.5|M12 19.5V22|M2 12h2.5|M19.5 12H22|M4.9 4.9l1.8 1.8|M17.3 17.3l1.8 1.8|M4.9 19.1l1.8-1.8|M17.3 6.7l1.8-1.8',
    moon: 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z',
    calendar: 'M4 5.5h16V21H4z|M4 10.5h16|M8.5 3v5|M15.5 3v5',
    sword: 'M20 3l-9.5 9.5|M20 3v4.5L12.5 15l-3.5-3.5L16.5 3H20|M6.5 11l6.5 6.5|M9 15l-5.5 5.5',
    hourglass: 'M6 3h12|M6 21h12|M7.5 3v3.5L12 12l4.5-5.5V3|M7.5 21v-3.5L12 12l4.5 5.5V21',
    rocket: 'M12 2.5c3 2.2 4.5 5.5 4.5 9.5L15 17H9l-1.5-5c0-4 1.5-7.3 4.5-9.5z|M12 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z|M7.6 12.5 5 15.5V19l4-2|M16.400 12.5l2.6 3V19l-4-2|M12 17v4',
    box: 'M3 7l9-4 9 4v10l-9 4-9-4z|M3 7l9 4 9-4|M12 11v10',
    building: 'M4 21V5l8-3v19|M12 8h8v13|M7 8h2|M7 12h2|M7 16h2|M15 12h2|M15 16h2',
    list: 'M8 6h13|M8 12h13|M8 18h13|M3 6h.01|M3 12h.01|M3 18h.01',
    feather: 'M20 4C10 4 5 10 5 19|M5 19l4-4|M20 4c0 8-5 12-11 12',
    paw: 'M4.4 9a1.6 2 0 1 0 3.2 0a1.6 2 0 1 0-3.2 0|M8.4 5.5a1.6 2 0 1 0 3.2 0a1.6 2 0 1 0-3.2 0|M12.4 5.5a1.6 2 0 1 0 3.2 0a1.6 2 0 1 0-3.2 0|M16.4 9a1.6 2 0 1 0 3.2 0a1.6 2 0 1 0-3.2 0|M7.5 17.5c0-3.2 2.2-5.5 4.5-5.5s4.5 2.3 4.5 5.5c0 2-1.8 3-4.5 3s-4.5-1-4.5-3z',
    eraser: 'M20 20H9l-6-6 10-10 8 8-7 8|M11 6l8 8',
    lock: 'M6 11h12v10H6z|M8 11V7a4 4 0 0 1 8 0v4',
    unlock: 'M6 11h12v10H6z|M8 11V7a4 4 0 0 1 7.6-1.8',
    eyeoff: 'M3 3l18 18|M10.6 10.6a2 2 0 0 0 2.8 2.8|M9.9 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.2|M6.6 6.6C3.9 8.3 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6',
    flip: 'M12 3v18|M8 7l-5 5 5 5|M16 7l5 5-5 5',
    rotate: 'M21 12a9 9 0 1 1-3-6.7L21 8|M21 3v5h-5',
    book2: 'M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z|M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z',
    network: 'M12 5a2 2 0 1 0 0 .01|M5 18a2 2 0 1 0 0 .01|M19 18a2 2 0 1 0 0 .01|M12 7v4|M12 11l-6 5|M12 11l6 5',
    play: 'M6 4l14 8-14 8z',
    volume: 'M11 5L6 9H2v6h4l5 4z|M15.5 8.5a5 5 0 0 1 0 7|M19 5a10 10 0 0 1 0 14',
    stop: 'M6 6h12v12H6z',
    pause: 'M7 5h3v14H7z|M14 5h3v14h-3z',
    printer: 'M6 9V3h12v6|M6 18H4v-7h16v7h-2|M6 14h12v7H6z',
    dict: 'M4 4h11a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z|M4 17a3 3 0 0 1 3-3h11|M9 8h5',
    ruler: 'M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.4 2.4 0 0 1 0-3.4l2.6-2.6a2.4 2.4 0 0 1 3.4 0Z|M14.5 12.5l2-2|M11.5 9.5l2-2|M8.5 6.5l2-2|M17.5 15.5l2-2',
  };

  function icon(name, size) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', size || 18);
    svg.setAttribute('height', size || 18);
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', name === 'more' || name === 'grip' ? '3' : '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('icon');
    (ICONS[name] || ICONS.info).split('|').forEach((d) => {
      const p = document.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    });
    return svg;
  }

  function btn(label, opts) {
    opts = opts || {};
    const b = h('button', {
      type: 'button',
      class: 'btn' + (opts.primary ? ' btn-primary' : '') + (opts.danger ? ' btn-danger' : '') + (opts.ghost ? ' btn-ghost' : '') +
        (opts.small ? ' btn-sm' : '') + (!label ? ' btn-icon' : '') + (opts.class ? ' ' + opts.class : ''),
      title: opts.title || null,
      // 表示される文字があるときは、それをそのまま読み上げ名にする
      'aria-label': label ? null : (opts.title || null),
      onclick: opts.onClick,
      disabled: opts.disabled,
    }, opts.icon ? icon(opts.icon, opts.iconSize) : null, label ? h('span', null, label) : null);
    return b;
  }

  let toastTimer = null;
  /** 短いお知らせ。action: { label, onClick } を渡すと「元に戻す」などのボタンが付く（少し長く出す） */
  function toast(msg, kind, action) {
    let el = document.getElementById('toast');
    if (!el) {
      el = h('div', { id: 'toast', role: 'status', 'aria-live': 'polite' });
      document.body.appendChild(el);
    }
    el.textContent = tr(msg);
    if (action && action.label) {
      el.appendChild(h('button', { type: 'button', class: 'toast-action', onclick: () => { el.className = ''; action.onClick(); } }, action.label));
    }
    el.className = 'show' + (kind ? ' ' + kind : '') + (action ? ' has-action' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = ''; }, action ? 7000 : 2600);
  }
  /** 出しているお知らせを消す（「用意しています…」など、済んだらすぐ消したいとき） */
  function hideToast() {
    clearTimeout(toastTimer);
    const el = document.getElementById('toast');
    if (el) el.className = '';
  }

  // ───── 戻るボタン（Android）で、出ているダイアログ・メニューを閉じる ─────
  // ブラウザの CloseWatcher を使う。Chrome は戻るボタンを、ページの CloseWatcher → 履歴を戻る → アプリを閉じる、の順に渡す
  // （Chromium の ChromeActivity.java が CloseListenerManager を BackPressHandler.Type.CLOSE_WATCHER として登録。
  //  ホーム画面に入れたアプリも ChromeActivity なので同じ）。いちばん上に出ているものから 1 つずつ閉じる。
  // 履歴は増やさないので、閉じたあとの戻るボタンは今までどおり前の画面に戻る。CloseWatcher の無いブラウザでは何もしない
  const watching = new Set();
  let watchObserver = null;
  // 戻り値：見張りをやめる関数（el を画面に残したまま隠すとき用。外したときは、下の watchObserver が自動でやめる）
  function closeOnBack(el, onClose) {
    if (typeof window.CloseWatcher !== 'function' || !document.body) return () => {};
    let w;
    try { w = new window.CloseWatcher(); } catch (e) { return () => {}; }
    w.onclose = () => { watching.delete(el); if (el.isConnected) onClose(); };
    el._closeWatcher = w;
    watching.add(el);
    if (!watchObserver) {
      // ×・外側・コードから外す、のどの閉じ方でも、外れたものの見張りをやめる（やめないと、次の戻るボタンが空振りする）
      watchObserver = new MutationObserver(() => {
        watching.forEach((x) => {
          if (x.isConnected) return;
          watching.delete(x);
          try { x._closeWatcher.destroy(); } catch (e) { /* 済み */ }
        });
      });
      watchObserver.observe(document.body, { childList: true });
    }
    return () => { watching.delete(el); try { w.destroy(); } catch (e) { /* 済み */ } };
  }
  // 字を打つ欄（ここに打った字があるダイアログは、外側に触れただけでは閉じない）
  const TEXT_FIELD = 'textarea, [contenteditable=""], [contenteditable="true"], input:not([type]), input[type="text"], input[type="search"], ' +
    'input[type="url"], input[type="email"], input[type="password"], input[type="tel"], input[type="number"]';

  /** モーダル。actions: [{label, primary, danger, onClick(close) -> false で閉じない}]。light … 打った字が消えても困らない（外側に触れたら閉じる） */
  function modal(opts) {
    const prevFocus = document.activeElement;
    // typing：字を打つ小さなダイアログ。スマホでは画面の上に出す（css の modal-type。全画面ではキーボードが出ても
    // 画面が縮まないことがあり、下に出すとキーボードの裏に隠れるため）
    const overlay = h('div', { class: 'modal-overlay' + (opts.typing ? ' modal-type' : '') });
    let closed = false;
    const close = () => {
      if (closed) return; // ×・Esc・戻るボタンが重なっても、閉じる処理は 1 度だけ
      closed = true;
      overlay.remove();
      document.removeEventListener('keydown', onKey, true);
      if (opts.onClose) opts.onClose();
      if (prevFocus && prevFocus.focus) prevFocus.focus();
    };
    const isTop = () => {
      const all = document.querySelectorAll('.modal-overlay');
      return all[all.length - 1] === overlay;
    };
    // Esc は、いちばん上のダイアログだけを閉じる（重なっているとき、下のダイアログまで一緒に閉じない）。
    // 日本語の変換中の Esc（変換の取り消し）では閉じない。preventDefault で、ブラウザの「閉じる要求」が続けて下を閉じるのも止める
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229 || !isTop()) return;
      e.preventDefault();
      e.stopPropagation();
      close();
    };
    const footer = h('div', { class: 'modal-footer' });
    (opts.actions || []).forEach((a) => {
      if (a && a.nodeType) { footer.appendChild(a); return; } // でき上がったボタンやリンクは、そのまま並べる
      footer.appendChild(btn(a.label, {
        primary: a.primary, danger: a.danger, ghost: a.ghost,
        onClick: async () => {
          const r = a.onClick ? await a.onClick(close) : undefined;
          if (r !== false) close();
        },
      }));
    });
    const box = h('div', { class: 'modal' + (opts.wide ? ' modal-wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': opts.title },
      h('div', { class: 'modal-header' },
        h('h2', null, opts.title || ''),
        btn('', { icon: 'x', ghost: true, title: '閉じる', onClick: close })),
      h('div', { class: 'modal-body' }, opts.body),
      opts.actions && opts.actions.length ? footer : null);
    overlay.appendChild(box);
    // 字を打ったダイアログは、外側に触れただけでは閉じない（打った字が消えないように）。閉じるときは ×・キャンセル・戻るボタン
    let typed = false;
    box.addEventListener('input', (e) => { if (e.target && e.target.matches && e.target.matches(TEXT_FIELD)) typed = true; }, true);
    overlay.addEventListener('mousedown', (e) => {
      if (e.target !== overlay) return;
      if (typed && !opts.light) { nudge(box); return; }
      close();
    });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(overlay);
    closeOnBack(overlay, close);
    // 最初の入力欄へ。パスワード管理ソフト向けの隠れた欄（tabindex="-1"・aria-hidden）には行かない
    // （もう中の欄で打ち始めているときは動かさない。重い端末ではこの待ちが遅れ、打った字が前の欄に入ってしまうため）
    setTimeout(() => {
      const a = document.activeElement;
      if (a && a !== box && box.contains(a)) return;
      // 読み始める所（data-focus="top"）が決めてあれば、そこへ。画面は動かさない（ずっと下の入力欄まで動いて、上のタブや説明が隠れないように）
      const top = box.querySelector('[data-focus="top"]');
      if (top) { top.focus({ preventScroll: true }); return; }
      const f = box.querySelector('[autofocus]') || [...box.querySelectorAll('input, textarea, select')]
        .find((x) => x.type !== 'hidden' && x.tabIndex >= 0 && !x.closest('[aria-hidden="true"]'));
      if (f) f.focus();
    }, 30);
    return close;
  }
  /** 書きかけのダイアログの外側に触れたとき：閉じずに、小さく揺らして知らせる */
  function nudge(box) {
    box.classList.remove('modal-nudge');
    void box.offsetWidth; // 続けて触れたときも、もう一度揺らす
    box.classList.add('modal-nudge');
    setTimeout(() => box.classList.remove('modal-nudge'), 500);
    toast('書きかけの内容があるので、閉じませんでした。閉じるときは「×」を押してください');
  }

  function prompt(title, value, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      let done = false;
      const input = opts.multiline
        ? h('textarea', { class: 'input', rows: 4, value: value || '', placeholder: opts.placeholder || '' })
        : h('input', { class: 'input', type: 'text', value: value || '', placeholder: opts.placeholder || '' });
      const body = h('div', { class: 'stack' }, opts.message ? h('p', { class: 'muted' }, opts.message) : null, input);
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (!opts.multiline || e.ctrlKey || e.metaKey) && !e.isComposing) {
          e.preventDefault();
          done = true;
          resolve(input.value);
          closeFn();
        }
      });
      const closeFn = modal({
        title,
        typing: true,
        body,
        onClose: () => { if (!done) resolve(null); },
        actions: [
          { label: 'キャンセル', ghost: true },
          { label: opts.okLabel || 'OK', primary: true, onClick: () => { done = true; resolve(input.value); } },
        ],
      });
      setTimeout(() => { input.focus(); if (input.select) input.select(); }, 40);
    });
  }

  function confirm(message, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      let done = false;
      modal({
        title: opts.title || '確認',
        body: h('p', null, message),
        onClose: () => { if (!done) resolve(false); },
        actions: [
          { label: 'キャンセル', ghost: true },
          { label: opts.okLabel || 'OK', primary: !opts.danger, danger: !!opts.danger, onClick: () => { done = true; resolve(true); } },
        ],
      });
    });
  }

  /** ポップアップメニュー。items: [{label, icon, onClick, danger}] or null(区切り) */
  function menu(anchor, items) {
    document.querySelectorAll('.popmenu').forEach((m) => m.remove());
    const m = h('div', { class: 'popmenu', role: 'menu' });
    items.forEach((it) => {
      if (!it) { m.appendChild(h('div', { class: 'popmenu-sep' })); return; }
      m.appendChild(h('button', {
        type: 'button', role: it.on == null ? 'menuitem' : 'menuitemradio', class: 'popmenu-item' + (it.danger ? ' danger' : ''), 'aria-checked': it.on == null ? null : String(!!it.on),
        onclick: () => { m.remove(); it.onClick && it.onClick(); },
      }, it.icon instanceof Node ? it.icon : it.icon ? icon(it.icon, 16) : h('span', { class: 'icon-spacer' }), it.label, it.on ? icon('check', 16) : null));
    });
    document.body.appendChild(m);
    closeOnBack(m, () => m.remove());
    const r = anchor.getBoundingClientRect();
    const mw = m.offsetWidth;
    const mh = m.offsetHeight;
    let left = r.right - mw;
    if (left < 8) left = Math.min(r.left, window.innerWidth - mw - 8);
    let top = r.bottom + 4;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 4);
    m.style.left = Math.max(8, left) + 'px';
    m.style.top = top + 'px';
    const off = (e) => {
      if (!m.contains(e.target)) { m.remove(); document.removeEventListener('mousedown', off, true); }
    };
    setTimeout(() => document.addEventListener('mousedown', off, true), 0);
    const first = m.querySelector('[aria-checked=true]') || m.querySelector('button');
    if (first) first.focus();
    m.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); m.remove(); } });
    return m;
  }

  /** 任意の中身を持つポップオーバー */
  function popover(anchor, content, opts) {
    opts = opts || {};
    document.querySelectorAll('.popover').forEach((m) => m.remove());
    const m = h('div', { class: 'popover', role: 'dialog' }, content);
    document.body.appendChild(m);
    const r = anchor.getBoundingClientRect();
    const mw = m.offsetWidth;
    const mh = m.offsetHeight;
    let left = opts.alignLeft ? r.left : r.right - mw;
    left = Math.max(8, Math.min(left, window.innerWidth - mw - 8));
    let top = r.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = Math.max(8, r.top - mh - 6);
    m.style.left = left + 'px';
    m.style.top = top + 'px';
    const close = () => { m.remove(); document.removeEventListener('mousedown', off, true); document.removeEventListener('keydown', onKey, true); };
    const off = (e) => { if (!m.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) close(); };
    const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
    setTimeout(() => { document.addEventListener('mousedown', off, true); document.addEventListener('keydown', onKey, true); }, 0);
    closeOnBack(m, close);
    return close;
  }

  function debounce(fn, ms) {
    let t = null;
    const d = function () {
      const args = arguments;
      clearTimeout(t);
      t = setTimeout(() => fn.apply(null, args), ms);
    };
    d.flush = () => { clearTimeout(t); fn(); };
    d.cancel = () => clearTimeout(t);
    return d;
  }

  function uid(prefix) {
    return (prefix || '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /**
   * 画面の代わりに、root だけを印刷する（印刷の画面で「PDF に保存」もできる）
   * cls … 印刷の間、body に付ける名前（見た目は css/app.css の @media print）
   * opts … { css 用紙の決まり（@page）, font 使う字体（字の形を、先に読み込んでおく） }
   *
   * スマホでは、印刷が終わっても片づけずにおき、次に画面をさわったときに片づける。Android の Chrome（143 まで）は、印刷の画面を出すと
   * すぐに「終わった」（afterprint）と知らせてきて、中身を取りに来るのはそのあと。用紙を選び直すたびに、もう一度取りに来る。
   * 先に片づけると、原稿ではなく、夢筆の画面が印刷されてしまう（Chromium の printing_context_android.cc と print_render_frame_helper.cc で確かめた）
   */
  let dropPrint = null;
  async function printRoot(root, cls, opts) {
    opts = opts || {};
    if (dropPrint) dropPrint();
    const phone = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1);
    const style = opts.css ? h('style', null, opts.css) : null;
    let back = 0; // 印刷の画面から戻った時刻
    let title = null;
    const touched = () => { if (back && Date.now() - back > 700) done(); };
    function done() {
      if (dropPrint !== done) return;
      dropPrint = null;
      document.body.classList.remove(...cls);
      root.remove();
      if (style) style.remove();
      if (title != null && document.title === opts.title) document.title = title;
      window.removeEventListener('afterprint', after);
      ['pointerdown', 'keydown'].forEach((t) => document.removeEventListener(t, touched, true));
    }
    const after = () => { if (!phone) done(); };
    dropPrint = done;
    // 画面に出ていない字の形は、まだ読み込まれていないことがある。先に読み込まないと、その字だけ別の字体で印刷される
    if (opts.font && document.fonts && document.fonts.load) {
      const wait = setTimeout(() => toast('印刷の用意をしています…'), 400);
      const chars = [...new Set(root.textContent)].join('');
      await Promise.race([document.fonts.load(opts.font, chars).catch(() => null), new Promise((ok) => setTimeout(ok, 8000))]);
      clearTimeout(wait);
      if (dropPrint !== done) return; // 待っている間に、別の印刷を始めた
    }
    if (style) document.head.appendChild(style);
    // PDF に保存するときの、はじめのファイルの名前は、ページの題になる
    if (opts.title) { title = document.title; document.title = opts.title; }
    document.body.appendChild(root);
    document.body.classList.add(...cls);
    window.addEventListener('afterprint', after);
    await new Promise((ok) => setTimeout(ok, 60));
    window.print();
    back = Date.now();
    if (phone) ['pointerdown', 'keydown'].forEach((t) => document.addEventListener(t, touched, true));
    else setTimeout(done, 1500); // afterprint を送らないブラウザのため
  }

  function download(filename, content, type) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: type || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function pickFile(accept) {
    return new Promise((resolve) => {
      const input = h('input', { type: 'file', accept: accept || '' });
      input.addEventListener('change', () => resolve(input.files && input.files[0] ? input.files[0] : null));
      input.click();
    });
  }

  function readFileText(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = () => reject(r.error);
      r.readAsText(file);
    });
  }

  function fmtDate(ts, withTime) {
    if (!ts) return '';
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0');
    const s = `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
    return withTime ? `${s} ${pad(d.getHours())}:${pad(d.getMinutes())}` : s;
  }

  function relTime(ts) {
    if (!ts) return '';
    const diff = (Date.now() - ts) / 1000;
    if (diff < 60) return tr('たった今');
    if (diff < 3600) return tf('{n}分前', { n: Math.floor(diff / 60) });
    if (diff < 86400) return tf('{n}時間前', { n: Math.floor(diff / 3600) });
    if (diff < 86400 * 7) return tf('{n}日前', { n: Math.floor(diff / 86400) });
    return fmtDate(ts);
  }

  function today() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  // 数の書式は1つ作って使い回す（toLocaleString('ja-JP') は呼ぶたびに書式を作り直すので、打つたびの文字数の表示などで重い。結果は同じ）
  let numFmt = null;
  function fmtNum(n) {
    if (!numFmt) numFmt = new Intl.NumberFormat('ja-JP');
    return numFmt.format(Math.round(n));
  }

  function safeFilename(s) {
    return String(s || '無題').replace(/[\\/:*?"<>|\n\r]+/g, '_').slice(0, 60);
  }

  /** フォーム行（ラベル + 入力） */
  function field(label, input, hint) {
    return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input, hint ? h('span', { class: 'field-hint' }, hint) : null);
  }

  function lsGet(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch (e) {
      return fallback;
    }
  }

  function lsSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  const SWATCHES = ['#c8553d', '#d9a441', '#6a994e', '#3d7ea6', '#5f4b8b', '#b5838d', '#6c757d', '#2b9348'];

  /**
   * 次の画面の描き替えが済んでから続ける（重い処理の前に、押した手応え（ボタンの様子・お知らせ）を先に画面に出す。
   * web.dev「Optimize Interaction to Next Paint」：描画の機会を譲ってから重い処理をする。requestAnimationFrame の後の setTimeout は、そのこまを描いた後に動く）
   */
  function afterPaint() {
    return new Promise((r) => {
      if (typeof requestAnimationFrame !== 'function' || document.hidden) { setTimeout(r, 0); return; }
      requestAnimationFrame(() => setTimeout(r, 0));
    });
  }

  NS.UI = {
    h, same, tf, append, put, clear, setHTML, parseHTMLDoc, swURL, icon, btn, toast, modal, prompt, confirm, menu, popover, debounce, uid, download, printRoot, pickFile, readFileText,
    fmtDate, relTime, today, fmtNum, safeFilename, field, lsGet, lsSet, SWATCHES, afterPaint, hideToast, closeOnBack,
    /** その名前の絵があるか（ない名前は icon() が「i」の絵で代わりに描く。説明の文のボタンの絵を確かめるのに使う） */
    hasIcon: (name) => Object.prototype.hasOwnProperty.call(ICONS, name),
  };
})(window.Tsuzuri = window.Tsuzuri || {});
