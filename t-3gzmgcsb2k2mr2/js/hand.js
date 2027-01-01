if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /**
 * 持つ手に合わせて、画面の並びを左右逆にする（js/hand.js）
 *
 * 片手でスマートフォンを持つと、親指の届く所は持つ手の側に寄る。
 * そこで、画面を切り替える列と、よく押すボタン（上の帯・ダイアログの下の段・地図の道具）を、
 * 選んだ手の側へ寄せられるようにする。
 *
 * 動かすのは、メニューとボタンの位置だけ。
 * 文章・地図・年表・縦書きの本文の向きや、「戻る」「元に戻す」の矢印の向きは変えない
 * （画面ごと鏡写しにすると、矢印の指す向きが反対の意味になってしまうため。
 *  字の流れ〔direction〕も変えない）。
 *
 * 'left'  … メニューの列とボタンを、左に寄せる（左手で持つ人）
 * 'right' … メニューの列とボタンを、右に寄せる（右手で持つ人）
 * ''      … 今までの並び（列は左、ボタンは右）。はじめはこれ
 *
 * 置き場所は設定（tsuzuri.settings の hand）。
 * 開いたとたんに当てたいので、設定を読むのは、この場で直に行う（js/shape.js と同じやり方）。
 */
(function (NS) {
  'use strict';

  const SIDES = ['left', 'right'];
  const listeners = new Set();
  let side = '';

  const root = () => document.documentElement;

  /** いまの選びを、画面に当てる */
  function apply() {
    const c = root().classList;
    c.toggle('hand-left', side === 'left');
    c.toggle('hand-right', side === 'right');
  }

  /** 選びを変える。戻り値は、当てはまった選び（知らない値は「今までの並び」にする） */
  function set(v) {
    const next = SIDES.indexOf(v) >= 0 ? v : '';
    if (next === side) { apply(); return side; }
    side = next;
    apply();
    listeners.forEach((fn) => { try { fn(side); } catch (e) { /* 1つ失敗しても、ほかに知らせる */ } });
    return side;
  }

  /** その並びの説明（設定の画面と「質問する」で使う） */
  function why(v) {
    if (v === 'right') return 'メニューの列と、よく押すボタンを、右に寄せます。右手で持つときに、親指が届きやすくなります。';
    if (v === 'left') return 'メニューの列と、よく押すボタンを、左に寄せます。左手で持つときに、親指が届きやすくなります。';
    return '今までの並びです。メニューの列は左、ダイアログのボタンは右に出ます。';
  }

  try {
    const s = JSON.parse(localStorage.getItem('tsuzuri.settings') || 'null') || {};
    if (SIDES.indexOf(s.hand) >= 0) side = s.hand;
  } catch (e) { /* 読めないときは、今までの並び */ }
  apply();

  NS.Hand = {
    SIDES,
    get side() { return side; },
    set,
    apply,
    why,
    /** 並びが変わったときに知らせる。戻り値を呼ぶと、やめる */
    onChange: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
  };
})(window.Tsuzuri = window.Tsuzuri || {});
