if (typeof document !== 'undefined' && !window.OTAMESHI) { if (!window.__otameshiStop) { window.__otameshiStop = 1; document.addEventListener('DOMContentLoaded', function () { document.body.textContent = 'お試し版を開けませんでした。本番の作品と保存場所を分けられなかったため、動かさないようにしています。'; }); } throw new Error('otameshi: 保存場所が分かれていません'); } /**
 * 視点人物（だれに寄り添って語っているか）を、本文から読み取って確かめる部品。
 *
 * 三人称の小説には、だいたい次の書き方があります。
 *  ・一元視点 … 作品を通して、ひとりの人物に寄り添う
 *  ・多元視点 … 話や場面ごとに、寄り添う人物が変わる
 *  ・神視点   … 作品の外から語る（だれの心の中でも書ける）
 *
 * 一元視点と多元視点では「いま寄り添っている人以外の、心の中は書かない」のが決まりです。
 * 書いてしまうと、読む人は「今はだれの目で見ているのか」を見失います（これを「視点のブレ」と呼びます）。
 * ここでは、
 *  1) 本文を「場面」に分け、
 *  2) 場面ごとに、だれの心の中が書かれているかを数えて視点人物を決め、
 *  3) その人以外の心の中が書かれている所を知らせます。
 *
 * 根拠にした考え方（複数の創作講座・公募の解説に共通していたもの）：
 *  ・場面や章の始まりで「だれの視点か」を示し、切り替えるときは段落や章で区切る
 *  ・視点人物以外の内面・感情・思考は、地の文では書かない（見えた様子や推測として書く）
 *  ・視点人物が知覚できないこと（自分の顔つき、離れた場所の出来事）は書かない
 */
(function (NS) {
  'use strict';

  /** 場面の区切りに使われる、記号だけの行（「◆」「＊＊＊」「───」など） */
  const RE_MARK_LINE = /^[\s　]*[*＊★☆◆◇■□●○▲△▼▽♦＋+\-―ー−─━=＝~〜※#＃_＿.．・]{1,30}[\s　]*$/;

  /** 主語らしい助詞（「は」「が」「も」…）。「リオの」「リオに」は主語として数えない */
  const RE_SUBJ_P = /^(?:は|が|も|とは|には|にも|こそ|だけは|までは|だって)/;

  /**
   * 心の中（内面）を言い切っている言葉。
   * 「嬉しそうだった」「驚いたように」のように、外から見た様子として書いてあるものは、別に除く。
   */
  const INSIDE = [
    // 思う・考える
    '思った', '思っていた', 'おもった', '考えた', '考えていた', '感じた', '感じていた', '感じとった', '感じ取った',
    '気づいた', '気がついた', '気付いた', '悟った', '確信した', '疑った', '疑っていた', '納得した',
    '決めた', '決意した', '決心した', '覚悟した', '願った', '祈った', '後悔した', '期待した', '予感がした',
    '思い出した', '思いついた', '知っていた', '知らなかった', 'わかっていた', '分かっていた', '察した',
    // 気持ち
    '嬉しかった', 'うれしかった', '悲しかった', 'かなしかった', '怖かった', 'こわかった', '恐ろしかった',
    '悔しかった', 'くやしかった', '寂しかった', 'さびしかった', '情けなかった', '誇らしかった', '恥ずかしかった',
    '安心した', 'ほっとした', '驚いた', '戸惑った', 'とまどった', '焦った', 'あせった', '苛立った', 'いらだった',
    '落ち込んだ', '腹が立った', '不安だった', '心配だった', '満足した', '幻滅した', '絶望した',
    // 心の中そのもの
    '内心', '心の中で', '心の中では', '胸の内で', '胸の内では', '心中で', '腹の中で',
  ];
  /** 長い言葉から先に当てる（「思い出した」が「思った」より先） */
  const RE_INSIDE = new RegExp('(' + INSIDE.slice().sort((a, b) => b.length - a.length).join('|') + ')', 'g');

  /**
   * 「〜たかった」（願い）も心の中。動詞の後ろだけを見る（「冷たかった」「重たかった」は気持ちではない）。
   */
  const RE_WANT = /[きぎしじちにひびみりいえけせてねへめれげぜでべ]たかった/g;

  /**
   * 外から見た様子として書いてある印。これが内面の言葉のすぐ後ろ（または前）にあれば、視点のブレではない。
   * 例：「マルタは嬉しそうだった」「驚いたように目を見開いた」「安心したらしい」
   */
  const RE_HEDGE_AFTER = /^(?:そう|よう|ような|ように|みたい|らしい|らしかった|げ|のだろう|のかもしれ|かもしれ|に違いない|はずだ|はずだった|と見え|ふう|風)/;
  // 「ように感じた」「らしく見えた」のような形だけ。「そう思った」は視点人物自身の心の中なので外さない
  const RE_HEDGE_BEFORE = /(?:ように|ようで|ような|みたいに|みたいな|らしく|風に|ふうに)$/;

  /** 言葉の切れ目（「帰りたかった」の前を探すとき、ここで止める） */
  const RE_STOP = /[\s　、。，．！？…―「」『』（）()\n はがをにへともでやのかずてづ]/;

  /** 見る・聞く（知覚）。心の中ほど強くはないが、視点人物の手がかりになる */
  const PERCEIVE = ['見た', '見つめた', '見回した', '見上げた', '見下ろした', '眺めた', '目をやった', '目を向けた',
    '視線を向けた', '聞いた', '聞こえた', '耳にした', '振り返った', '嗅いだ', '味わった'];
  const RE_PERCEIVE = new RegExp('(' + PERCEIVE.slice().sort((a, b) => b.length - a.length).join('|') + ')', 'g');

  /**
   * 1行あきが「段落の区切り」か「場面の区切り」かを見分ける。
   * 投稿サイト向けの書き方では、段落ごとに1行あけることが多い。その作品では、
   * 1行あきを場面の変わり目と見なすと、場面が細かくなりすぎる。
   * @returns {'single'|'double'} single … 1行あきが場面の区切り、double … 2行以上あけた所だけ
   */
  function breakMode(paras) {
    let blank = 0;
    let body = 0;
    paras.forEach((p) => { if (p.text.trim() === '') blank++; else body++; });
    if (body < 4) return 'single';
    return blank >= body * 0.6 ? 'double' : 'single';
  }

  /**
   * 本文を「場面」に分ける。
   * @param {string} text 本文
   * @param {object} a NS.Text.analyze の結果
   * @returns {Array<{no:number,start:number,end:number}>}
   */
  function scenesOf(text, a) {
    const paras = a.paragraphs || [];
    if (!paras.length) return [{ no: 1, start: 0, end: (text || '').length }];
    const mode = breakMode(paras);
    const out = [];
    let start = -1;
    let end = 0;
    let blankRun = 0;
    const close = () => { if (start >= 0) { out.push({ no: out.length + 1, start, end }); start = -1; } };
    paras.forEach((p) => {
      const t = p.text.trim();
      if (t === '') {
        blankRun++;
        if (mode === 'single' || blankRun >= 2) close();
        return;
      }
      blankRun = 0;
      if (RE_MARK_LINE.test(p.text)) { close(); return; }
      if (start < 0) start = p.start;
      end = p.end;
    });
    close();
    return out.length ? out : [{ no: 1, start: 0, end: text.length }];
  }

  /** 文のうち、いちばん前にある「名前＋は／が」を、その文の主語とみなす */
  function subjectOf(masked, sent, ms, from, inDlg) {
    for (let i = from; i < ms.length; i++) {
      const mm = ms[i];
      if (mm.start >= sent.end) break;
      if (mm.start < sent.start) continue;
      if (!mm.entryId) continue;                                   // だれの名前か決まらないものは使わない
      if (inDlg && inDlg[mm.start]) continue;                      // 台詞の中の名前は、地の文の主語ではない
      if (RE_SUBJ_P.test(masked.slice(mm.end, mm.end + 4))) return mm;
    }
    return null;
  }

  /** 内面の言葉を、文の中から探す。外から見た様子の印（そう・ように…）が付くものは外す */
  function insideIn(s) {
    const out = [];
    const scan = (re) => {
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(s)) !== null) {
        const word = m[1] || m[0];
        const after = s.slice(m.index + word.length);
        const before = s.slice(Math.max(0, m.index - 4), m.index);
        if (RE_HEDGE_AFTER.test(after)) continue;
        if (RE_HEDGE_BEFORE.test(before)) continue;
        out.push({ at: m.index, word });
        if (re === RE_WANT) {                          // 「帰りたかった」のように、動詞ごと見せる
          const x = out[out.length - 1];
          let k = m.index;
          while (k > 0 && m.index - k < 4 && !RE_STOP.test(s[k - 1])) k--;
          x.at = k;
          x.word = s.slice(k, m.index + word.length);
        }
      }
    };
    scan(RE_INSIDE);
    scan(RE_WANT);
    return out;
  }

  function perceiveIn(masked, from, to, inDlg) {
    const s = masked.slice(from, to);
    RE_PERCEIVE.lastIndex = 0;
    let m;
    while ((m = RE_PERCEIVE.exec(s)) !== null) if (!inDlg[from + m.index]) return true;
    return false;
  }

  /**
   * 場面ごとに、視点人物と「ほかの人の心の中」を読み取る。
   * @param {string} text 本文
   * @param {object} opt { analysis, mentions, index, pov（この話の視点人物の entryId） }
   * @returns {{scenes:Array, counts:Object, povId:string}}
   */
  function read(text, opt) {
    const o = opt || {};
    const a = o.analysis || NS.Text.analyze(text || '');
    const masked = a.masked;
    const ms = o.mentions || [];
    const scenes = scenesOf(text || '', a);
    const counts = {};
    let si = 0;  // 言及の読み取り位置（位置の順に並んでいるので、前から順に見る）

    scenes.forEach((sc) => {
      sc.inside = [];     // { id, at, word, sentStart, sentEnd }
      sc.perceive = {};   // id -> 回数
      sc.subjects = {};   // id -> 回数
      a.sentences.forEach((sent) => {
        if (sent.end <= sc.start || sent.start >= sc.end) return;
        if (sent.kind === 'dialogue') return;
        while (si < ms.length && ms[si].start < sent.start) si++;
        const subj = subjectOf(masked, sent, ms, si, a.inDialogue);
        if (!subj) return;
        const id = subj.entryId;
        sc.subjects[id] = (sc.subjects[id] || 0) + 1;
        // 主語より後ろだけを見る（「リオは、マルタが来ると思った」の「思った」はリオのもの）
        const rest = masked.slice(subj.end, sent.end);
        if (perceiveIn(masked, subj.end, sent.end, a.inDialogue)) sc.perceive[id] = (sc.perceive[id] || 0) + 1;
        insideIn(rest).forEach((x) => {
          const at = subj.end + x.at;
          if (a.inDialogue[at]) return;   // 台詞の中の「うれしかった」は、その人が自分で言った言葉
          sc.inside.push({ id, at, word: x.word, sentStart: sent.start, sentEnd: sent.end, name: subj.form });
        });
      });
      // この場面の視点人物 … 指定があればそれ。なければ、心の中・知覚・主語の数から見当をつける
      sc.score = {};
      Object.keys(sc.subjects).forEach((id) => { sc.score[id] = sc.subjects[id] * 0.5; });
      Object.keys(sc.perceive).forEach((id) => { sc.score[id] = (sc.score[id] || 0) + sc.perceive[id]; });
      sc.inside.forEach((x) => { sc.score[x.id] = (sc.score[x.id] || 0) + 3; });
      let top = '';
      Object.keys(sc.score).forEach((id) => { if (!top || sc.score[id] > sc.score[top]) top = id; });
      sc.guess = top;
      // 指定した視点人物がこの場面に出ていなければ、その場面は「見当づけた人」の視点として読む。
      // （多元視点では場面ごとに変わるので、1か所ずつ指摘せず「場面の視点人物が違う」と1回だけ知らせる）
      const shown = o.pov && sc.score[o.pov] !== undefined ? o.pov : '';
      sc.povId = shown || top;
      sc.shift = o.pov && sc.povId !== o.pov ? o.pov : '';
      sc.others = sc.inside.filter((x) => x.id !== sc.povId);
      if (sc.povId) counts[sc.povId] = (counts[sc.povId] || 0) + 1;
    });

    let povId = '';
    Object.keys(counts).forEach((k) => { if (!povId || counts[k] > counts[povId]) povId = k; });
    return { scenes, counts, povId };
  }

  /** 話ごとの「視点人物」を、一覧のために調べる（画面用。指摘は作らない） */
  function survey(chapters, opt) {
    const o = opt || {};
    return (chapters || []).map((c, i) => {
      const text = String((c && c.body) || '');
      const a = NS.Text.analyze(text);
      const mentions = NS.Consistency.findMentions(a.masked, o.index);
      const r = read(text, { analysis: a, mentions, index: o.index, pov: (c && c.pov) || '' });
      return {
        no: i + 1, id: c && c.id, title: (c && c.title) || '', set: (c && c.pov) || '',
        povId: r.povId, scenes: r.scenes.length,
        others: r.scenes.reduce((n, s) => n + s.others.length, 0),
        perScene: r.scenes.map((s) => ({ no: s.no, povId: s.povId, others: s.others.length, start: s.start })),
      };
    });
  }

  NS.Pov = {
    INSIDE, PERCEIVE, scenesOf, breakMode, subjectOf, insideIn, read, survey,
  };
}(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {})));
