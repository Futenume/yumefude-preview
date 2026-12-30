/*
 * 夢筆 — 照合の、広くきく読み方・その2（文の形と、振る舞い）
 *   1. 「〜のは、…だ」の形の文を、ふつうの並びに直して読む（「蛟が目を覚ますのは、満月の夜だ」＝「満月の夜に、蛟が目を覚ます」）
 *   2. すると言い切った設定と、しないと言う本文（凍る ↔ 凍らない）　3. だけ・しか（巫女しか乗れない ↔ 若者が乗った）
 *   4. 家族（兄弟の順・人数・独り身・先立たれた妻）　5. 経験（見たことがある ↔ 一度もない）・元の仕事
 *   6. 背くらべ・左右の様子・左右で違う目の色　7. 所在・本拠・率いる人・だれも住んでいない
 *   8. 道具の決まり（一度きり・行き先・「〜すると…になる」）　9. 生き物（食べもの・弱点・出会う場所）　10. 世の中のならわし・時代
 */
(function (NS) {
  'use strict';
  NS.CrossAct = function (X) {
    const { memo, ownerOf, all, re, esc, str, RE_NEGAFTER, verbs, sameVerb, VKEY, counts, objFit, NEG, sides, lengths, sentence, GEN, RE_DEATH, inGroup } = X;
    const J = NS.JaRead; const W = NS.CrossWords; const { link, headsFrom, isSubj, isPerson, chunkAt, sameHead, COPULA, toNum, NUM } = J;
    const personWord = (w) => !!w && (J.isPerson({ c: w, t: '', kind: 'n' }) || /(?:人|者|師|士|員|手|家|兵|屋|娘|子|男|女|使い|巫女|様|長)$/.test(w));
    const about = GEN.about;
    const thinObj = /^(?:こと|もの|物|者|人|何|誰|それ|これ|とき|時|所|気|様子|方|自分)$/;
    const mineAt = (S, f, pos, loose) => { const o = about(S, f, pos, loose); if (o) S.o = o; return o; };
    const has = (S, id) => S.M.some((m) => m.entryId === id) || (S.prons || []).includes(id);

    // ───── 1. 「〜のは、…だ」 ─────
    const RE_WHEN = /(?:日|夜|朝|昼|晩|夕方|夕暮れ|明け方|年|月|時|頃|ころ|ごろ|春|夏|秋|冬|前|後|あと|のち|とき|週|満月|新月|昨日|今日|明日|去年|先月|先週|昔|最近|つい先ごろ|目|(?:[月年春夏秋冬週]|休み)の(?:終わり|初め|はじめ|半ば|なかば|末)|上旬|中旬|下旬|年末|月末|年始|休み|さなか|最中|直前|直後|翌日|翌年|翌月|翌週|前日)$/;
    const RE_WHERE = /(?:上|下|中|外|隣|奥|底|裏|表|そば|近く|向こう|縁|際|ほとり|畔|場|所|場所|橋|寺|村|町|街|都|城|山|川|湖|海|森|谷|島|塔|家|店|門|駅|港|館|部屋|校|園|宿|里|国|地|岸|辺|道|通り|北|南|東|西|向かい|裏手|外れ|真ん中|中央)$/;
    /** 倒置を直した文（なければ null）。map で、もとの文の位置にもどせる */
    function uncleft(S) {
      return memo(S, 'uncleft', () => {
        const C = S.C; let cut = -1; let ce = 0;
        for (let i = 0; i < C.length - 1; i++) { const c = C[i]; if (c.brk === '。') break; const t = S.str.slice(c.ce, c.e); const m = /^(.*?[うくぐすつづぬぶむるただい])(のは|のが|のも)(?:、)?$/.exec(t) || (c.kind === 'h' && /^(.*?[うくぐすつづぬぶむるた])(のは|のが)(?:、)?$/.exec(S.str.slice(c.s, c.e))); if (m && (c.kind === 'v' || c.kind === 'h' || /^(?:を|が|に)?(?:する|した|して(?:い)?る|していた|され|でき)/.test(t))) { cut = i; ce = c.e - (m[2].length + (/、$/.test(S.str.slice(c.s, c.e)) ? 1 : 0)); break; } }
        if (cut < 0) return null;
        let bs = C[cut].e; while (/[、\s　]/.test(S.str[bs] || '')) bs++; let B = S.str.slice(bs); const q = /[。！？!?…]/.exec(B); if (q) B = B.slice(0, q.index);
        if (/(?:では|じゃ)な|(?:から|ため|せい|おかげ|ので)(?:だ|で|か|$)|ほか|無理|簡単|難し|楽し|うれし|嬉し|初めて|はじめて|珍し|めずらし|当然|本当|確か|事実/.test(B)) return null;
        B = B.replace(/(?:と(?:いう|いわれて(?:い)?る|言われて(?:い)?る|聞いた|聞いて(?:い)?る))(?:こと|話)?$/, '').replace(/(?:だ(?:った)?|で(?:ある|あった|す|した|ございます)|だよ|だね|だぜ|だろう|でしょう|なの(?:だ|です)?|よ|らしい|そうだ|さ)+$/, '').replace(/(?:と(?:いう|いわれて(?:い)?る|言われて(?:い)?る))$/, '').replace(/(?:だ(?:った)?|で(?:ある|あった|す|した))$/, '').replace(/(?:のこと|の話|の時期)$/, '');
        if (!B || !/[一-龠ァ-ヴ〇0-9０-９]/.test(B) || B.length > 40) return null; const be = bs + B.length; if (/(?:[うくぐすつぬぶむる]|た|て|い)$/.test(B) && !/(?:一人|だけ|ころ|くらい|から|まで|より|つい|ひとり)$/.test(B)) return null;
        const A = S.str.slice(0, ce); const last = C.filter((c) => c.s >= bs && c.s < be).pop(); const inA = C.slice(0, cut + 1); const only = /(?:だけ|のみ)$/.test(B); const core = only ? B.replace(/(?:だけ|のみ)$/, '') : B;
        const lastEnt = last && last.ent; const sub = inA.some((c) => isSubj(c) && /^(?:は|が|も)/.test(c.p)); let pt;
        if (/(?:から|まで|より|ころ|ほど)$/.test(core)) pt = ''; else if (lastEnt && X.type(lastEnt) !== 'place' || !lastEnt && last && isPerson(last)) pt = sub ? 'を' : 'が'; else if (RE_WHEN.test(core)) pt = 'に'; else if (!inA.some((c) => /^(?:に|へ)/.test(c.p)) && !(!lastEnt && last && isPerson(last)) && /(?:通|行|来|向か|着|入|勤め|属|泊ま|住ん|住む|出かけ|訪れ|帰|戻|集ま)[^、。一-龠]{0,6}$/.test(A)) pt = 'に'; else if (lastEnt || RE_WHERE.test(core)) pt = /(?:あ|い|住|棲|生|立|着|向|行)[るうたつっくんいえき]?[^、。]{0,3}$/.test(A) ? 'に' : 'で'; else if (inA.some((c) => /^を/.test(c.p))) pt = sub ? 'に' : 'が'; else pt = sub ? 'を' : 'が';
        const str2 = B + pt + '、' + A + '。'; const n1 = B.length; const n2 = n1 + pt.length + 1;
        const M = S.M.map((m) => { const s = m.start - S.base; const e = m.end - S.base; if (s >= bs && e <= be) return Object.assign({}, m, { start: s - bs, end: e - bs }); if (e <= ce) return Object.assign({}, m, { start: s + n2, end: e + n2 }); return null; }).filter(Boolean).sort((a, b) => a.start - b.start);
        const U = sentence(str2, 0, M, { carry: S.carry, carries: S.carries || [], head: S.head, dlg: S.dlg, speaker: S.speaker, asked: false, near: S.near || new Set(), ch: S.ch, pron: S.pron, setting: S.setting, flash: S.flash, xfeat: S.xfeat, cleft: true });
        U.past = S.past; U.unreal = S.unreal; U.map = (s, e) => { if (s < n1) return [bs + s, bs + Math.min(e, n1)]; const a = Math.max(0, s - n2); return [a, Math.max(a + 1, Math.min(ce, e - n2))]; };
        return U;
      });
    }

    // ───── 2. する ↔ しない ─────
    const WEAKV = /^(?:有|居|成|言|呼|知|持|見|思|出|入|来|行|取|付|続|違|分|合|話|聞|書|作|受|置|立|過|掛|上|下|始|終|終わ|つ|する|でき|できな|過ご|暮ら|住|暮|含|当|加|及)$/;
    const TODAY = /今日|今夜|今朝|今回|まだ|もう|その(?:日|夜|朝|時)|この(?:日|夜|朝|時|とき)|なぜか|めずらしく|珍しく|いつもなら|いつもは|ふだんは|普段は|ここ(?:数|しばらく)|しばらく|途中|はず|なかなか|とうとう|結局/;
    const keysOf = (S, h) => h.objs.filter((o) => !o.ent && o.c && !thinObj.test(o.c)).map((o) => o.w || o.c).concat(S.C.filter((c) => c.kind === 'n' && !c.ent && c.c && isSubj(c) && c.i < h.i && !thinObj.test(c.c)).map((c) => c.c));
    const polFact = (d) => ({
      kind: 'すること', key: `pol:${VKEY(d.v)}:${d.keys[0] || ''}`, gate: /な[いかくけ]|ず|ぬ|ませ/,
      judge(S, f, K, out) {
        if (S.unreal || S.past) return;
        verbs(S).forEach((h) => {
          if (!sameVerb(d.v, h.v) || h.neg !== true) return; const aft = S.str.slice(h.vs, h.e + 4); if (h.cond || /なくな[るっりら]|な(?:ければ|きゃ|いと(?:い|、)|い(?:限り|うちに|よう|ため|で(?!す)|とも)|いか)|ずに(?:は|い)|かもしれ/.test(aft)) return;
          const ks = keysOf(S, h); const none = h.objs.some((o) => /^(?:何|何一つ|何ひとつ|一切)$/.test(o.c || '') && /^も?/.test(o.p)) || /何も$|何ひとつ$|何一つ$|一切$/.test(S.str.slice(0, h.vs)); const hit = none || d.keys.some((k) => ks.some((q) => sameHead(k, q) || objFit(k, q))); if (d.keys.length ? !hit : !has(S, f.owner)) return; if (!f.owner && d.near.length && !d.near.some((k) => S.C.some((c) => sameHead(c.c, k)))) return;
          const o = mineAt(S, f, h.vs, true); if (!o) return; if (TODAY.test(S.str)) return;
          out(/決して|けっして|一度も|まったく|全く|めったに|ことは?ない|誰も|何も|どこにも|一切|いっさい/.test(S.str) || !h.past ? 'bad' : 'maybe', h.s, h.e);
        });
      },
    });

    // ───── 3. だけ・しか ─────
    const APPEAR = /^(?:現|浮|見|出|姿|来|訪|起|目|覚|動|光|咲|開|実|鳴|始|始ま|行|集|歌|飛|泳)/;
    const TIMEK = /^(?:月の形|時|季節|天気|旧暦)$/;
    const verbNext = (S, i) => { for (let k = i + 1; k < S.C.length; k++) { const c = S.C[k]; if (c.kind === 'v' || (c.kind === 'n' && c.x)) return c; if (c.brk === '。') return null; } return null; };
    /** 設定の「N だけ」「N しか」 */
    const onlys = (S) => memo(S, 'only', () => {
      const out = []; const C = S.C;
      C.forEach((c, i) => {
        const t = S.str.slice(c.ce, c.e); const m = /^(?:に|で|から|の|を|が)?(だけ|しか|のみ|以外)(?:は|が|に|を|で|の|も)?(?:、)?/.exec(t) || /^(?:に|で|から)?(だけ|しか|のみ)/.exec(t); if (!m || !c.c && !c.ent) return; const v = C.find((x, k) => k > i && x.kind === 'v' && link(x) !== 'rel' && !/^[いく]/.test(x.t) && !C.slice(i + 1, k).some((z) => z.brk === '。')) || verbNext(S, i) || (c.kind === 'n' && c.x ? c : null); if (!v) { if (S.cleft) return; }
        if (!v) return; const vt = v.kind === 'v' ? v.t : v.x; const neg = NEG.test(vt + (v.brk ? '、' : '')) || /な(?:い|く|か)/.test(vt.slice(0, 8)); if (/しか|以外/.test(m[1]) && !neg || /だけ|のみ/.test(m[1]) && neg) return;
        let z = i; while (z > 0 && link(C[z - 1]) && !/。/.test(C[z - 1].brk || '')) z--; const w = c.ent ? c.c : S.str.slice(C[z].s, c.ce); out.push({ i, c, w, word: c.c, ent: c.ent, v: v.kind === 'v' ? v.c : v.c, s: C[z].s, e: c.e, vi: v.i });
      }); return out;
    });
    const kindOf = (w) => { const l = W.locate(w, 0); const x = l.find((q) => q.head) || l[l.length - 1]; return x ? x.ks : []; };
    const onlyWho = (d) => ({
      kind: 'できる人', key: `only:who:${VKEY(d.v)}`, gate: null,
      judge(S, f, K, out) {
        if (S.unreal || (f.owner ? !has(S, f.owner) && !(S.carry && S.carry.id === f.owner) && !(S.carries || []).some((x) => x.id === f.owner) : !d.obj)) return; const okId = (id) => id === d.ent || (K.text[id] || '').includes(d.word) || (d.word.length > 2 && (K.text[id] || '').includes(d.word.slice(-2)));
        verbs(S).forEach((h) => {
          if (h.neg || h.cond || !(sameVerb(d.v, h.v) || (h.v2 && sameVerb(d.v, h.v2)))) return; if (!f.owner && !h.objs.some((o) => (o.ent ? K.name(o.ent) === d.obj : sameHead(o.w || o.c, d.obj) || objFit(d.obj, o.w || o.c)))) return; if (/(?:よう|おう|そう|ろう)とし|たい|たか|そうに/.test(h.t)) return;
          const sb = S.C.filter((c) => c.i < h.i && isSubj(c) && /^(?:は|が|も)/.test(c.p)).pop() || (h.i > 0 && S.C.find((c) => c.i > h.i && link(S.C[h.j == null ? h.i : h.j]) === 'rel' && c.i === (h.j == null ? h.i : h.j) + 1)); if (!sb) return; const who = sb.ent && K.isPerson(sb.ent) ? sb.ent : !sb.ent ? S.pron(sb.c) : null;
          if (who) { S.o = { id: f.owner, how: 'subj', sure: 0.9 }; const g = inGroup(who, d.word, d.ent, K); out(g || g == null && okId(who) ? 'same' : g === false || f.owner && K.text[who] ? 'bad' : 'maybe', h.s, h.e); return; }
          if (!sb.ent && isPerson(sb) && !sameHead(sb.c, d.word) && !sb.c.includes(d.word) && !/^(?:者|人|誰|みんな|皆)$/.test(sb.c)) { S.o = { id: f.owner, how: 'subj', sure: 0.7 }; out('maybe', sb.s, h.e); }
        });
      },
    });
    const onlyWhat = (d) => ({
      kind: 'するもの', key: `only:what:${VKEY(d.v)}`, gate: null,
      judge(S, f, K, out) {
        if (S.unreal || S.past) return;
        verbs(S).forEach((h) => {
          if (h.neg || h.cond || !sameVerb(d.v, h.v)) return; const o = h.objs.find((x) => /^を/.test(x.p)) || h.objs.find((x) => /^も/.test(x.p) && !x.ent); if (!o || o.ent) return; const w = o.w || o.c; if (thinObj.test(o.c) || !mineAt(S, f, h.vs)) return;
          if (sameHead(d.word, w) || objFit(d.word, w) || d.w.includes(o.c)) { out('same', S.C[o.i].s, h.e); return; } out(kindOf(w).length ? 'bad' : 'maybe', S.C[o.i].s, h.e);
        });
        // 「コーヒーを片手に」「コーヒーをすすり」
        if (VKEY(d.v) === '飲') all(/([一-龠ァ-ヴー]{1,8})(?:を|の(?:カップ|湯呑み?|湯飲み|マグ|マグカップ|グラス|缶|入ったカップ)を)(?:、)?(?:(片手に|すすり|すすっ|すする|口に運|口に含|飲み干)|手に|注文|頼(?:み|ん))/g, S.str).forEach((m) => { const w = m[1]; if (!kindOf(w).some((k) => k.k === '飲み物') || verbs(S).some((h) => h.neg && h.s < m.index + m[0].length && h.e > m.index) || !mineAt(S, f, m.index)) return; const e = m.index + m[0].length; if (sameHead(d.word, w) || objFit(d.word, w)) out('same', m.index, e); else out(m[2] ? 'bad' : 'maybe', m.index, e); });
      },
    });
    const onlyWhen = (d) => ({
      kind: '時期', key: `only:when:${d.ks[0].k}`, gate: null,
      judge(S, f, K, out) {
        if (S.unreal || S.past) return; if (!S.C.some((c) => (c.kind === 'v' && (sameVerb(d.v, c.c) || APPEAR.test(d.v) && APPEAR.test(c.c))) || (c.kind === 'n' && c.x && sameVerb(d.v, c.c)))) return;
        S.C.forEach((c) => { if (c.ent || !c.c) return; W.locate(c.c, c.s).forEach((x) => { let r = ''; d.ks.forEach((a) => x.ks.forEach((b) => { if (a.k !== b.k) return; const q = W.relOf(a, b); if (q === 'same' || (q && r !== 'same')) r = q; })); if (!r || (!f.owner ? !d.near.some((w) => S.C.some((y) => sameHead(y.c, w))) : !mineAt(S, f, x.s, true))) return; const v = verbNext(S, c.i); if (v && NEG.test((v.x || v.t) + (v.brk ? '、' : ''))) return; if (!/^(?:に|の|は|、|も|だけ|から|で|$)/.test(S.str.slice(x.e, x.e + 2)) && !/^(?:の)?(?:夜|日|朝|空|晩|頃|ころ)/.test(S.str.slice(x.e))) return; out(r === 'same' ? 'same' : 'bad', x.s, x.e); }); });
      },
    });

    // ───── 4. 家族 ─────
    const ORDER = '長男|次男|三男|四男|五男|長女|次女|三女|四女|五女|末っ子|末の(?:子|弟|妹|息子|娘)|一人っ子|ひとりっ子|一人息子|一人娘|双子|真ん中';
    const RE_SIBN = re(`(${NUM})人(?:の)?(兄弟姉妹|兄弟|姉妹|兄妹|姉弟|きょうだい)`); const ELDER = /^(?:兄|姉|兄貴|姉貴|長兄|次兄|長姉)$/; const YOUNG = /^(?:弟|妹|末弟|末妹)$/;
    const sibFact = (d) => ({
      kind: 'きょうだい', key: 'siborder', gate: re(`${ORDER}|兄|姉|弟|妹|きょうだい`, ''),
      judge(S, f, K, out) {
        if (S.unreal) return; const no = d.order;
        all(re(ORDER), S.str).forEach((m) => {
          const e = m.index + m[0].length; const w = m[0].replace(/^ひとりっ子$/, '一人っ子'); const c = S.C[chunkAt(S.C, m.index)]; const aft = S.str.slice(e); if (RE_NEGAFTER.test(aft)) return; if (!/^(?:として|らしく|だ|で(?!は)|の|に(?:生|あた)|、|。|$|と(?:して|い)|な)/.test(aft)) return; if (/^の/.test(aft) && c && c.next && !(c.next.ent === f.owner)) return;
          const o = mineAt(S, f, m.index, true); if (!o || o.how === 'carry' && o.sure < 0.7) return; if (w === no) { out('same', m.index, e); return; }
          const fam = /[男女]$/; const clash = (/^一人/.test(w) && (d.n > 1 || /次|三|四|末/.test(no))) || (/^一人/.test(no) && !/^双子/.test(w)) || (fam.test(w) && fam.test(no) && w.slice(-1) === no.slice(-1)) || (/^末/.test(w) && /^長/.test(no)) || (/^末/.test(no) && /^長/.test(w)) || (/^次/.test(no) && /^長/.test(w)); if (clash) out('bad', m.index, e);
        });
        all(RE_SIBN, S.str).forEach((m) => { if (!d.n || !mineAt(S, f, m.index, true)) return; out(toNum(m[1]) === d.n ? 'same' : 'bad', m.index, m.index + m[0].length); });
        // 「妹たちの世話」「姉が一人いるきり」
        S.C.forEach((c, i) => {
          const w = c.c.replace(/(?:たち|達|さん|ちゃん|様)$/, ''); if (c.ent || !(ELDER.test(w) || YOUNG.test(w))) return; if (/^(?:分|弟子|貴分)/.test(S.str.slice(c.s + w.length))) return; const p = S.C[i - 1]; if (p && !p.brk && link(p) === 'の' && p.ent !== f.owner && !J.ME.test(p.c)) return; if (/^の/.test(c.p) && c.next && c.next.ent && c.next.ent !== f.owner) return;
          const o = mineAt(S, f, c.s, true); if (!o || o.how === 'near' && !/^(?:の)$/.test((p && p.t) || '')) { if (!(o && o.how === 'near' && S.M.length === 1)) return; }
          const n = counts(S).find((x) => x.ctr === '人' && (x.beforeAt === i || x.s >= c.e && x.s - c.e <= 3)); if (n && d.n && /きり|だけ|しか|のみ/.test(S.str.slice(n.e, n.e + 8)) && n.n !== d.n - 1) { out('bad', c.s, n.e); return; }
          if (/^末/.test(no) && YOUNG.test(w) && !/^末/.test(w)) out('bad', c.s, c.ce); else if (no === '長男' && w === '兄' || no === '長女' && w === '姉' || no === '長子' && ELDER.test(w)) out('bad', c.s, c.ce);
        });
      },
    });
    /** 連れ合いを亡くした人が、その人と暮らしている */
    const SPW = { 妻: '妻|女房|家内|細君|かみさん|おかみさん|奥さん|奥方|嫁', 夫: '夫|旦那|亭主|主人|連れ合い' }; const WITH = /^が[^。]*(?:て|で)い(?:る|た)(?:。|$)|囲まれ|と(?:二人で|一緒に|並んで|ともに|共に|連れ立って|腕を組|食|話|暮ら|笑)|が(?:待|迎え|出迎え|笑|言|作|呼|声|茶|顔を|走|立|来|座|怒)|に(?:叱|怒ら|言わ|頼ま|見送)|を(?:連れ|呼|迎え)|の(?:作|待つ|手料理|笑い声|小言)/;
    const widowFact = (k) => ({
      kind: '連れ合い', key: 'widow:' + k, gate: new RegExp(SPW[k]),
      judge(S, f, K, out) { if (S.unreal || S.past || RE_DEATH.test(S.str) || /墓|位牌|仏壇|思い出|面影|遺|形見|写真|先立|後添|後妻|再婚|再び|新し/.test(S.str)) return; all(re(`(?<![一-龠])(?:${SPW[k]})(?![一-龠])`), S.str).forEach((m) => { const e = m.index + m[0].length; const o = mineAt(S, f, m.index, true); if (!o || S.C[chunkAt(S.C, m.index)].i > 0 && link(S.C[chunkAt(S.C, m.index) - 1]) === 'の' && S.C[chunkAt(S.C, m.index) - 1].ent !== f.owner) return; const z = S.str.slice(e); if (WITH.test(z) || /^(?:さん)?(?:が|は)(?:、)?[^。]{0,30}?(?:届け|来|帰っ|作っ|出迎|笑っ|話し|言っ|呼ん|待っ|運ん|座っ|立っ|歩い|怒っ|叱っ|迎え|入っ|料理|差し出|手を振|尋ね|訊|聞い)[^、。]{0,6}(?:た|る|う|く|す|て|だ|ない)(?:。|$)/.test(z) && !/(?:だった|好きだ|生前|昔|よく)/.test(z)) out('bad', m.index, e); }); },
    });

    // ───── 5. 経験 ─────
    const RE_EXPP = /たことが(?:ある|あり|あっ)|だことが(?:ある|あり|あっ)/; const RE_EXPN = /[ただ]こと(?:が|は|も|など(?:は)?(?:、)?|なんて|すら|さえ)(?:、)?(?:一度も|いちども|まだ|まったく|全く|ほとんど)?(?:、)?(?:な[いかくけ]|ありませ|あらず)/;
    const exps = (S) => memo(S, 'exps', () => { const out = []; [[RE_EXPN, false], [RE_EXPP, true]].forEach(([r, v]) => { const m = r.exec(S.str); if (!m) return; const h = verbs(S).find((x) => x.vs < m.index + 1 && x.e >= m.index) || verbs(S).filter((x) => x.vs <= m.index).pop(); if (!h || out.length) return; const o = h.objs.find((x) => /^(?:を|に|が|は|も)/.test(x.p) && !(!x.ent && /^(?:一度|二度|何度|一回|今|今まで|これまで|誰|一人|実際|本当|生まれて|まだ)$/.test(x.c)) && !(isSubj(S.C[x.i]) && x.ent && X.type(x.ent) === 'character' && h.objs.length > 1)); out.push({ has: v, v: h.v, obj: o ? (o.ent ? o.ent : o.w || o.c) : '', ent: o && o.ent, s: h.s, e: Math.min(S.str.length, m.index + m[0].length) }); }); return out; });
    const sameObj = (d, o, K) => { if (!d.obj) return !o; if (!o) return false; if (d.ent && o.ent) return d.ent === o.ent; const nm = (x) => (x.ent ? K.name(x.ent) : x.obj || x.w || x.c || ''); const a = nm(d); const b = nm(o); return sameHead(a, b) || objFit(a, b) || (d.ent && K.selfWords[d.ent] && K.selfWords[d.ent].has(b)) || (o.ent && K.selfWords[o.ent] && K.selfWords[o.ent].has(a)); };
    const expFact = (d) => ({
      kind: '経験', key: `exp:${VKEY(d.v)}:${d.ent || d.obj}`, gate: null,
      judge(S, f, K, out) {
        if (S.unreal) return; let done = false; exps(S).forEach((x) => { if (!sameVerb(d.v, x.v) || !sameObj(d, x, K) || !mineAt(S, f, x.s, true)) return; done = true; out(x.has === d.has ? 'same' : 'bad', x.s, x.e); });
        if (done || d.has) return; verbs(S).forEach((h) => { if (h.neg || h.cond || !h.past || !sameVerb(d.v, h.v) || !h.objs.some((o) => sameObj(d, o, K)) || !mineAt(S, f, h.vs) || /はじめて|初めて|生まれて初|ついに|とうとう|ようやく|いつか/.test(S.str)) return; out('maybe', h.s, h.e); });
      },
    });
    /** 元○○（軍人・役者…）なのに「軍にいたことはない」 */
    /** 仕事と、その仕事の畑（指揮者 → 音楽） */
    const AREA = [[/刑事|警官|警察官|警部|巡査|警視/, '警察|刑事|捜査'], [/指揮者|ピアニスト|歌手|音楽家|作曲家|奏者|楽士|楽師|バイオリニスト|ヴァイオリニスト|歌い手/, '音楽|楽器|演奏|指揮'], [/料理人|板前|シェフ|コック|料理長/, '料理|包丁|厨房'], [/騎士|剣士|剣客|剣豪|侍|武士/, '剣|刀|剣術'], [/漁師|船乗り|船長|水夫|船員|航海士|海賊/, '船|海|漁'], [/医師|医者|薬師|看護師|治療師/, '医術|治療|医学|病院|薬'], [/画家|絵師|絵描き/, '絵|絵筆|筆'], [/狩人|猟師|弓兵|射手/, '弓|狩り|猟'], [/兵士|軍人|兵隊|傭兵|将軍|将校/, '軍|戦場|戦|兵'], [/教師|先生|教授/, '学校|教壇|教職'], [/役者|俳優|女優/, '舞台|芝居'], [/神父|僧侶|神官|尼僧|巫女|司祭/, '教会|寺|神殿']];
    const areaOf = (w) => { const a = AREA.find((x) => x[0].test(w)); return a ? a[1] : ''; };
    /** 達人・得意・元プロなのに「握ったこともない」「経験がまるでない」 */
    const masterFact = (w, area) => { const obj = `(?:${esc(w)}${area ? '|' + area : ''})`; const r = new RegExp(`${obj}の(?:経験|心得|素養|知識|腕)(?:が|は|も|など)(?:、)?(?:まるで|まったく|全く|一切|少しも|何も|ほとんど)?(?:、)?な[いかくけ]|${obj}(?:を|に|も|など|なんて)(?:、)?[^、。]{0,6}(?:握っ|触っ|触れ|習っ|学ん|持っ|やっ|弾い|吹い|立っ|乗っ|扱っ|読ん)[ただ]こと(?:が|も|は|さえ|すら)?(?:、)?(?:一度も|まだ)?な[いかくけ]|${obj}(?:は|が)(?:、)?(?:からきし|さっぱり|まるで|まったく|全く)(?:だめ|ダメ|できな|苦手|下手|使えな)|${obj}(?:に|は)(?:、)?(?:ずぶの)?素人`); return {
      kind: '腕前', key: 'master:' + w, gate: /な[いかくけ]|だめ|ダメ|苦手|下手|素人/,
      judge(S, f, K, out) { if (S.unreal || S.past && !/こと/.test(S.str)) return; const m = r.exec(S.str); if (m && mineAt(S, f, m.index, true)) out('bad', m.index, m.index + m[0].length); },
    }; };
    const formerNever = (w) => ({
      kind: '前の仕事', key: 'formernever', gate: /な[いかくけ]|ありませ/,
      judge(S, f, K, out) { if (S.unreal) return; const stem = w.replace(/(?:人|士|員|者|師|家|兵|手|屋)$/, ''); const area = areaOf(w); const r = new RegExp(`(?:${esc(w)}|${stem ? esc(stem) : esc(w)}${area ? '|' + area : ''})[^、。]{0,8}?(?:いた|だった|入った|勤めた|なった|所属した|籍を置いた|働いた)こと(?:など|は|が|も|なんて)?(?:、)?[^。]{0,8}?な[いかく]`); const m = r.exec(S.str); if (m && mineAt(S, f, m.index, true)) out('bad', m.index, m.index + m[0].length); },
    });

    // ───── 6. 背くらべ・左右の様子・左右の目 ─────
    const TALLER = /背(?:が|は|の)[^、。]{0,3}?高|長身|大柄/; const SHORTER = /背(?:が|は|の)[^、。]{0,3}?低|小柄|背(?:が|の)小さ/;
    const tallFact = () => ({
      kind: '背の高さ', key: 'reltall', gate: /背|長身|小柄|大柄|見上げ|見下ろ/,
      judge(S, f, K, out) {
        if (S.unreal || S.past) return; const P = S.M.filter((m) => m.entryId && K.tall[m.entryId]); if (new Set(P.map((m) => m.entryId)).size !== 2) return; const aft = (m) => S.str.slice(X.afterName(S.str, m.end - S.base).end);
        const base = P.find((m) => /^よりも?/.test(aft(m))); if (!base) return; const sub = P.find((m) => m.entryId !== base.entryId); const p = TALLER.exec(S.str); const n = SHORTER.exec(S.str); if (!p === !n) return; const x = p || n; if (RE_NEGAFTER.test(S.str.slice(x.index + x[0].length)) || /^(?:く|く)な[いか]/.test(S.str.slice(x.index + x[0].length))) return;
        const d = K.tall[sub.entryId] - K.tall[base.entryId]; if (Math.abs(d) < 0.02) return; S.o = { id: f.owner, how: 'world', sure: 1 }; out((d > 0) === !!p ? 'same' : 'bad', x.index, x.index + x[0].length, `設定では、${K.name(sub.entryId)}は${Math.round(K.tall[sub.entryId] * 100)}cm、${K.name(base.entryId)}は${Math.round(K.tall[base.entryId] * 100)}cmです`);
      },
    });
    /** 「左の耳が垂れている」「左足を引きずる」：左右と、その様子の言葉 */
    const STATEV = /^(?:垂|引|曲|折|欠|切|裂|焼|腫|痺|しび|動|見|聞|麻痺|潰|つぶ|震|痛|閉|開|光|尖|ちぎ|痩|伸|縮|白|黒|不自由|利)$/;
    const sideStates = (S) => memo(S, 'sidest', () => sides(S).map((h) => {
      if (h.side === '両') return null; const i = chunkAt(S.C, h.s); let k = i; let v = null; while (k < S.C.length) { const c = S.C[k]; if (c.e > h.e && c.kind === 'v' && !(/^(?:少|僅|軽|強|重|酷|大|固|深|浅|絶|時|微)$/.test(c.c) && c.next && !c.brk)) { v = c; break; } if (c.kind === 'n' && c.x && c.i >= i && /^(?:引き|ひき|ちぎ|しび|ちぎれ|だらり)/.test(c.x)) { v = c; break; } if (c.brk || (c.i > i + 3)) break; k++; } if (!v) return null; const p = S.str.slice(h.e, h.e + 3); if (!/^(?:が|は|を|も|だけ|の先|ばかり)/.test(p)) return null;
      const st = (v.kind === 'v' ? v.c : '').slice(-1) || v.x.slice(0, 2); if (!STATEV.test(st) && !STATEV.test(v.c)) return null; return { side: h.side, part: h.part, st, neg: NEG.test(v.kind === 'v' ? v.t + (v.brk ? '、' : '') : v.x), s: h.s, e: h.e };
    }).filter(Boolean));
    const sideStFact = (d) => ({
      kind: '左右', key: `sidest:${d.part}:${d.st}`, gate: /左|右/,
      judge(S, f, K, out) { if (S.unreal || S.past || /怪我|(?<!だ)けが|ひねっ|くじい|撃たれ|斬られ|今日|さっき/.test(S.str)) return; sideStates(S).forEach((x) => { if (x.st !== d.st || x.neg !== d.neg || !X.partFit(x.part, d.part)) return; if (!mineAt(S, f, x.s, true)) return; out(x.side === d.side ? 'same' : 'bad', x.s, x.e); }); },
    });
    /** 右は青、左は金 */
    const oddEyes = (d) => ({
      kind: '左右の目の色', key: 'oddeyes', gate: /目|瞳|眼/,
      judge(S, f, K, out) {
        if (S.unreal) return; const L = X.colors(S); const same = /(?:両目|両眼|左右の(?:目|瞳|眼)|二つの(?:目|瞳|眼)|両の(?:目|瞳|眼))(?:は|とも|が|も)(?:、)?(?:[^、。]{0,6})?(?:同じ|揃って|そろって)|(?:左右|両目|両眼)(?:とも|で)(?:、)?同じ/.exec(S.str); if (same && !S.past && mineAt(S, f, same.index, true)) { out('bad', same.index, same.index + same[0].length); return; } if (!L.length) return;
        all(/(左|右)(?:の|側の)?(?:[^、。]{0,4}?)?(?:目|瞳|眼)|(左|右)(?:は|が)/g, S.str).forEach((m) => { const sd = m[1] || m[2]; const e = m.index + m[0].length; const c = L.filter((x) => (x.s >= m.index && x.s < e) || (x.s >= e && x.s - e <= 8 && !/、|左|右/.test(S.str.slice(e, x.s).replace(/^(?:は|が)、/, '')))).shift(); if (!c || !mineAt(S, f, m.index, true)) return; out(X.colorFit(c.g, d[sd]) ? 'same' : 'bad', Math.min(m.index, c.s), Math.max(e, c.e)); });
      },
    });

    // ───── 7. 場所・組織 ─────
    const LAND = (w) => W.locate(w, 0).some((x) => x.head && x.w === w && x.ks.length && x.ks.every((k) => /^(?:県|国)$/.test(k.k) && k.path));
    const PROPER = (w) => LAND(w) || w.length >= 2 && /^[一-龠ァ-ヴー]+$/.test(w) && !W.WORDS.has(w) && !W.locate(w, 0).some((x) => x.head && x.w === w) && !/(?:側|辺|所|場|中|前|後|上|下|外|内|奥|裏|表|隅|端|麓|頂上|中心|中央|近く|郊外|一角|一等地|向かい|隣|地下|地上|坂|道|通り|裏通り|丘|高台|斜面|森|林|谷|崖)$/.test(w);
    const RE_AT = /^(?:の[^、。はがを]{1,8})?に(?:は)?(?:ある|あった|あり|建つ|建って|建てられ|立って|位置|広がっ|本部|拠点|本社|本店|構え|置か)/;
    const locFact = (d) => ({
      kind: d.kind || '所在地', key: 'loc', gate: /に|の/,
      judge(S, f, K, out) {
        if (S.unreal || S.past || !has(S, f.owner)) return; const hq = d.hq; if (hq && !/本部|拠点|本拠地?|根城|本店|本社|総本山|アジト|本陣/.test(S.str)) return; const sb = S.C.find((c) => c.ent === f.owner); if (!sb || !(hq ? /^(?:の|は|が|も)/.test(sb.p) : isSubj(sb) && /^(?:は|が|も)/.test(sb.p))) return;
        S.C.forEach((c) => {
          if (c.i <= sb.i) return; const aft = S.str.slice(c.ce); if (!RE_AT.test(aft)) return; let w = c.ent ? K.name(c.ent) : c.c; let s = c.s; if (/^の/.test(aft) === false && !c.ent) { const p = S.C[c.i - 1]; if (p && link(p) === 'の' && p.i > sb.i && (p.ent || PROPER(p.c))) { w = p.ent ? K.name(p.ent) : p.c; s = p.s; if (p.ent) { judge2(p.ent, w, s, p.ce); return; } } }
          judge2(c.ent, w, s, s + w.length);
          function judge2(ent, name, a, b) { S.o = { id: f.owner, how: 'subj', sure: 1 }; if (d.names.some((x) => x.includes(name) || name.includes(x))) { out('same', a, b); return; } if (ent) { if (K.type(ent) !== 'place' || ent === f.owner) return; if (d.ids.some((x) => K.within(ent, x) || K.within(x, ent))) out('same', a, b); else out('bad', a, b); } else if (PROPER(name)) out(hq ? 'bad' : 'maybe', a, b); }
        });
      },
    });
    const leadFact = (id) => ({
      kind: '率いる人', key: 'lead', gate: /率い|束ね|仕切|治め|まとめ役|頭|長|リーダー|トップ|首領|統率/,
      judge(S, f, K, out) {
        if (S.unreal || S.past || !has(S, f.owner)) return; const v = verbs(S).find((h) => /率|束|統率/.test(h.v) && !h.neg) || (/(?:団長|隊長|首領|頭領|頭目|リーダー|ボス|総長|当主|盟主|代表|会長|社長|トップ|長)(?:は|が|である|だ|の|を)/.test(S.str) ? { s: S.str.search(/団長|隊長|首領|頭領|頭目|リーダー|ボス|総長|当主|盟主|代表|会長|社長|トップ|長(?:は|が|である|だ|の|を)/), role: true } : null); if (!v) return;
        const w = S.C.find((c) => c.ent && K.isPerson(c.ent) && (v.role ? /^(?:は|が|だ|で(?:あ|す)|。|$)/.test(S.str.slice(c.ce)) || c.next && link(c) === '' : isSubj(c) && /^(?:は|が|も)/.test(c.p))); if (!w) return; if (v.role) { const o = S.C.find((c) => c.ent === f.owner); if (!o || !/^の/.test(o.p) || /副|補佐|元|前/.test(S.str.slice(Math.max(0, v.s - 2), v.s))) return; }
        S.o = { id: f.owner, how: 'subj', sure: v.role ? 0.8 : 1 }; out(w.ent === id ? 'same' : 'bad', w.s, w.ce);
      },
    });
    /** だれかが住んでいる所に「誰もいない」 */
    const liveInFact = () => ({
      kind: '住んでいるもの', key: 'livein', gate: /誰|だれ|無人|何も|人気/,
      judge(S, f, K, out) { if (S.unreal || S.past || !has(S, f.owner)) return; const m = /(?:誰|だれ|何者|何)(?:ひとり|一人)?も(?:、)?(?:住んで|棲んで|暮らして|い)(?:い)?な[いかく]|無人(?:の|だ|で)/.exec(S.str); if (!m || S.M.some((q) => q.entryId && q.entryId !== f.owner && f.types(q.entryId))) return; S.o = { id: f.owner, how: 'near', sure: 0.7 }; out(/住|棲|暮|無人/.test(m[0]) ? 'bad' : 'maybe', m.index, m.index + m[0].length); },
    });
    /** 女はいない・男しかいない組織に、いるはずのない人 */
    const FEM = '女|少女|娘|婦人|女性|くノ一|女戦士|女剣士|女騎士|老婆|彼女'; const MAS = '男|少年|青年|男性|老人|大男|若者';
    const memSex = (no) => ({
      kind: '構成員', key: 'memsex', gate: new RegExp(no === '女' ? FEM : MAS),
      judge(S, f, K, out) { if (S.unreal || S.past || !has(S, f.owner)) return; const i = S.C.findIndex((c) => c.ent === f.owner); if (i < 0) return; const c = S.C[i]; const n = c.next; const rx = new RegExp(`^(?:${no === '女' ? FEM : MAS})(?:たち)?$`); if (link(c) === 'の' && n && !n.ent && rx.test(n.c)) { S.o = { id: f.owner, how: 'pos', sure: 1 }; out('bad', n.s, n.ce); return; } S.M.forEach((m) => { if (!m.entryId || K.gender[m.entryId] !== no) return; const t = S.str.slice(X.afterName(S.str, m.end - S.base).end); if (new RegExp(`^(?:は|が|も)(?:、)?(?:[^、。]{0,6})?$`).test(S.str.slice(X.afterName(S.str, m.end - S.base).end, c.s)) && /^の(?:一員|一人|ひとり|仲間|メンバー|団員|隊員|忍び)/.test(S.str.slice(c.ce)) && t) { S.o = { id: f.owner, how: 'pos', sure: 1 }; out('bad', m.start - S.base, c.ce + 3); } }); },
    });

    // ───── 8. 道具の決まり ─────
    const RE_ONCE = /使(?:う|え|った|用する)(?:と|ば|ら)(?:、)?(?:すぐに?|その場で|粉々に|跡形もなく)?(?:砕|壊|消え|なくな|割れ|燃え尽|灰に|崩れ|溶け)|(?:一度|いちど|一回|一度き?り)(?:しか|だけ|きり|限り|のみ)(?:しか)?[^。]{0,6}(?:使|効)|使い捨て|(?:一度|一回)(?:使う|使え|使った)(?:と|ば|ら)/;
    const onceFact = () => ({
      kind: '使える回数', key: 'once', gate: /何度|何回|繰り返|くり返|二度|二回|三度|再び|また|もう一度|使い回/,
      judge(S, f, K, out) { if (S.unreal || S.past) return; const m = /(?:何度|何回)(?:でも|も)(?:[^、。]{0,6})?使|(?:繰|く)り返し[^、。]{0,4}使|使い回|(?:二度目|二回目|三度目)(?:に|の|を)?[^、。]{0,8}使|(?:二度|二回|三度|三回)(?:も)?(?:、)?(?:続けて)?使っ|もう一度[^、。]{0,8}使(?:っ|う|え(?!な))/.exec(S.str); if (m && mineAt(S, f, m.index, true)) out('bad', m.index, m.index + m[0].length); },
    });
    const BATTLE = /剣(?:を|が|で)|刃|爪(?:を|が)|牙|矢(?:が|を)|敵|攻撃|斬|突(?:き|い)|かわし|よけ|避け|受け止め|魔物|戦い|戦闘|襲(?:い|わ|っ)|追(?:い|わ)|乱戦|炎を吐|とどめ/;
    const situFact = (v) => ({
      kind: '使える時', key: 'situ', gate: BATTLE, soft: true,
      judge(S, f, K, out) { if (S.unreal || S.past || !has(S, f.owner)) return; verbs(S).forEach((h) => { if (h.neg || h.cond || !sameVerb(v, h.v) || /(?:よう|おう|そう)とし|たい|たか/.test(h.t)) return; if (!h.objs.some((o) => o.ent === f.owner)) return; if (/戦いが終|戦いのあと|戦いの後|倒したあと|倒した後|終わって|誰もいな/.test(S.str)) return; S.o = { id: f.owner, how: 'pos', sure: 1 }; out('maybe', h.s, h.e); }); },
    });
    /** 「街に戻れる石」「月へ通じる扉」 */
    const RE_DEST = /(?:に|へ)(?:一瞬で|すぐに|必ず)?(?:戻|帰|飛|行|移動|転移|通じ|つなが|繋が|続|着|運)/;
    const destFact = (d) => ({
      kind: '行き先', key: 'dest', gate: /に|へ/,
      judge(S, f, K, out) {
        if (S.unreal || S.past || !has(S, f.owner) && !(S.carries || []).some((x) => x.id === f.owner && x.sure > 0.5)) return;
        S.C.forEach((c) => { const wild = !c.ent && /(?:都|町|街|村|里|港|城|砦|神殿|塔|森|山|島|国|砂漠|洞窟|迷宮|駅|屋敷|家)$/.test(c.c) && !(K.selfWords[d] && K.selfWords[d].has(c.c)); if (!wild && (!c.ent || K.type(c.ent) !== 'place')) return; const aft = S.str.slice(c.ce); if (!/^(?:の[^、。はがを]{1,8})?(?:に|へ)(?:は)?(?:、)?(?:[^、。]{0,6})?(?:立って|出(?:た|て)|着い|飛ばされ|飛ん|降り立|いた|戻(?:っ|れ|る)|帰(?:っ|れ|る)|通じ|つなが|繋が|続い|続く|移っ|運ば|現れ)/.test(aft)) return; S.o = { id: f.owner, how: 'near', sure: 0.7 }; if (wild) { if (!S.M.some((q) => q.entryId === d)) out('maybe', c.s, c.ce); return; } out(K.within(c.ent, d) || K.within(d, c.ent) ? 'same' : 'bad', c.s, c.ce); });
      },
    });
    /** 「嘘をつくと曇る」：同じことをしたのに、逆の結果 */
    const TURN = [['澄み方', /曇|くも(?:る|り|っ)|濁/, /澄|透き通|輝|きらめ|晴れ/], ['灯り', /光|輝|灯|ともる/, /消え|光を失|暗/], ['開き方', /開/, /閉|開か(?:な|ず)/], ['天気', /晴/, /雨|嵐|雷|曇/], ['雨', /雨(?:が|を)|嵐/, /晴れ|青空|雲(?:ひとつ|一つ)な|からりと/], ['熱さ', /熱(?:く|を)|温か/, /冷た|冷え|凍/], ['硬さ', /硬/, /柔らか|やわらか|溶け/], ['生き死に', /枯れ|しおれ|死ぬ/, /咲|芽吹|よみがえ|蘇/], ['大きさ', /大きく|膨ら|伸び/, /縮|小さく|しぼ/], ['音', /鳴/, /鳴ら(?:な|ず)|音(?:も|は)し(?:な|ま)|沈黙/], ['重さ', /重く/, /軽く/], ['眠り', /眠/, /目を覚ま|目が(?:冴|覚)|眠れな/], ['回復', /治|癒|ふさが|戻|回復/, /悪化|治ら(?:な|ず)|癒え(?:な|ず)|ふさがら|戻ら(?:な|ず)/], ['動き', /止ま/, /動き出|動い|回り出/]];
    const condOf = (S) => memo(S, 'condof', () => { const m = /^(.{2,24}?(?:る|う|く|す|つ|ぬ|ぶ|む|ぐ|た|だ|え|せ|て|れ|め|べ|け|げ|ね))(?:と|ば|ら|たびに|度に)(?:、)?(?=[^、。]{1,30})/.exec(S.str.replace(/^[^、]{1,10}(?:は|が)、/, (x) => ' '.repeat(x.length)).trimStart()); if (!m) return null; const s = S.str.indexOf(m[1]); const C = S.C.filter((c) => c.s < s + m[1].length && c.c && !c.ent && !thinObj.test(c.c)); return { words: C.filter((c) => c.kind === 'n' || c.kind === 'v').map((c) => ({ w: c.c, k: c.kind })), e: s + m[0].length }; });
    const turnFact = (d) => ({
      kind: '起きること', key: 'turn:' + d.ax, gate: null,
      judge(S, f, K, out) {
        if (S.unreal || S.past) return; const t = TURN.find((x) => x[0] === d.ax); const r = d.v > 0 ? t[2] : t[1]; const m = r.exec(S.str.slice(d.at0 || 0)); if (!m) return; const vs = d.words.filter((x) => x.k === 'v'); const ns = d.words.filter((x) => x.k === 'n'); const hitV = !vs.length || vs.some((x) => verbs(S).some((h) => sameVerb(x.w, h.v) && !h.neg)); const hitN = !ns.length || ns.some((x) => S.C.some((c) => sameHead(c.c, x.w)) || X.clsHit(x.w, S.str)); if (!hitV || !hitN) return;
        const o = mineAt(S, f, m.index, true); if (!o) return; if (NEG.test(S.str.slice(m.index, m.index + m[0].length + 4)) && !/な|ず/.test(m[0])) { out('same', m.index, m.index + m[0].length); return; } out('bad', m.index, m.index + m[0].length);
      },
    });

    // ───── 9. 生き物 ─────
    const PLANT = '草|葉|木の実|果実|果物|実|花|蜜|樹液|野菜|穀物|苔|藻|種|芽|根|果汁'; const MEAT = '肉|血|人|人間|獲物|家畜|羊|牛|馬|鹿|兎|うさぎ|魚|虫|鼠|骨|内臓|死骸|生き血|獣|鳥|旅人|子ども';
    /** 草を食べるものが、獲物をくわえている */
    const PREY = /(?:トカゲ|とかげ|蜥蜴|蛙|カエル|蛇|ヘビ|鼠|ネズミ|ねずみ|兎|ウサギ|うさぎ|リス|小鳥|鳥|魚|鹿|羊|獲物|死骸|肉)を(?:、)?(?:くわえ|咥え)(?!よう|たが)/;
    const eatFact = (g) => ({
      kind: '食べもの', key: 'eat', gate: /食|喰|吸|すす|むさぼ|貪|かじ|齧|啜|平らげ|餌|好物|頬張|食らい|くわえ/,
      judge(S, f, K, out) { if (S.unreal || S.past) return; if (g === '草' && !/わが子|我が子|子どもを|雛/.test(S.str)) { const m = PREY.exec(S.str); if (m && mineAt(S, f, m.index)) out(/骨ごと|かみくだ|噛み砕|飲みこ|飲み込|むさぼ|食い/.test(S.str) ? 'bad' : 'maybe', m.index, m.index + m[0].length); } const ng = g === '草' ? MEAT : PLANT; const ok = g === '草' ? PLANT : MEAT; verbs(S).forEach((h) => { if (h.neg || !/食|喰|吸|啜|貪|齧|飲|平|頬張|漁|かじ|すす/.test(h.v) && !(h.v === '荒' && /[食喰]い荒/.test(S.str.slice(Math.max(0, h.s - 3), h.e)))) return; const o = h.objs.find((x) => /^(?:を|が|ばかり|だけ|も)/.test(x.p) && !(x.ent === f.owner)); if (!o || !mineAt(S, f, h.vs)) return; const w = o.w || o.c; if (new RegExp(`(?:${ok})$`).test(w)) out('same', S.C[o.i].s, h.e); else if (new RegExp(`(?:${ng})$`).test(w) || o.ent && K.type(o.ent) === 'character' && g === '草') out('bad', S.C[o.i].s, h.e); }); },
    });
    const TOUGH = /^(?:を|の[^、。]{1,6}を|など|で[^、。]{0,6}(?:切|斬|突|殴|叩|撃|打)[^、。]{0,6}ても|を(?:浴び|受け|かけられ|当てられ|突きつけられ)て?も?)(?:、)?(?:[^。]{0,14}?)(?:噛みちぎ|かみちぎ|噛み砕|引きちぎ|砕い|へし折|はね返|跳ね返|弾き返|ものともせ|ものともし|平気|びくとも|平然|涼しい顔|溶かし|握りつぶ|踏みつぶ|構わず|かまわず|効かな|きかな)/;
    const toughFact = (words) => ({
      kind: '弱点', key: 'tough', gate: new RegExp(words.map((w) => (w === '火' ? '火|炎' : w === '炎' ? '火|炎' : w === '光' ? '光|日の光|陽' : esc(w))).join('|')),
      judge(S, f, K, out) { if (S.unreal || S.past) return; all(re(this.gate.source), S.str).forEach((m) => { const e = m.index + m[0].length; if (/[一-龠]/.test(S.str[m.index - 1] || '') && m[0].length === 1 && !/^(?:の|を|が|で)/.test(S.str.slice(e))) return; if (!TOUGH.test(S.str.slice(e))) return; if (!has(S, f.owner) && !mineAt(S, f, m.index, true)) return; S.o = S.o || { id: f.owner, how: 'near', sure: 0.7 }; out('bad', m.index, e); }); },
    });
    /** ふだんの場所とちがう所で出会う */
    const HAB = [['森', '森|林|樹海|密林|ジャングル|森林'], ['海', '海|海底|沖|磯|浜辺|海岸|海中|珊瑚'], ['川', '川|川底|渓流|川岸'], ['湖', '湖|湖底|湖畔|池'], ['沼', '沼|沼地|湿地|湿原|泥地'], ['山', '山|岩山|雪山|崖|山頂|高山|火山'], ['洞', '洞窟|洞穴|地下|坑道|鍾乳洞|迷宮|地底'], ['砂漠', '砂漠|砂丘|砂地'], ['草原', '草原|平原|野原|牧場'], ['塔', '塔|城|廃墟|館|屋敷|遺跡'], ['町', '町|街|村|街道|市場|通り'], ['空', '空|雲の上|天空']];
    const habKey = (w) => { const g = HAB.find((x) => new RegExp(`(?:${x[1]})$`).test(w)); return g ? g[0] : ''; };
    const meetFact = (d) => ({
      kind: 'すみか', key: 'meet', gate: /出くわ|出会|遭遇|現れ|襲|見かけ|見つけ|捕ま|捕え|捕ら|飛び出|群れ|いた。|潜んで|ひそんで/, soft: true,
      judge(S, f, K, out) { if (S.unreal || S.past || !has(S, f.owner)) return; if (/運ば|連れて|檻|逃げ出|迷い込|珍し|めずらし|なぜ|どうして|本来|見世物/.test(S.str)) return; S.C.forEach((c) => { if (!/^で(?!き)(?:は|も)?/.test(c.p) && !/^に(?:は|も)?$/.test(c.p)) return; const k = c.ent ? (K.type(c.ent) === 'place' ? habKey(K.name(c.ent)) || habKey(str(K.byId[c.ent].fields.kind)) : '') : habKey(c.c); if (!k) return; if (d.includes(k)) { S.o = { id: f.owner, how: 'near', sure: 0.7 }; out('same', c.s, c.ce); return; } S.o = { id: f.owner, how: 'near', sure: 0.7 }; out('maybe', c.s, c.ce); }); },
    });
    /** 出会ったときの様子で、好ききらいを見る（人になつく・きらう） */
    const bondFact = (d) => ({
      kind: '好ききらい', key: 'bond:' + d.to, gate: null,
      judge(S, f, K, out) {
        if (S.unreal || S.past || !has(S, d.to) || !has(S, f.owner)) return; const pos = /大好き|(?<!大)好き|なつい|懐い|膝(?:が|の上|で)[^、。]{0,8}(?:好|丸く|眠|寝)|すり寄|擦り寄|甘え|喉を鳴ら|尻尾を振|駆け寄|頬ず|じゃれ|離れようとしな|仲がい|仲のい/.exec(S.str); const neg = /大嫌い|嫌い|嫌って|毛を逆立|威嚇|引っかい|ひっかい|噛みつ|唸|うなっ|牙をむ|逃げ(?:出|る|た)|寄りつか|近づこうとし(?:な|ま)|にらみつ|睨みつ/.exec(S.str); const m = d.v > 0 ? neg : pos; const ok = d.v > 0 ? pos : neg;
        const tp = S.C.find((c) => c.ent === f.owner && /^(?:は|が|も)/.test(c.p) && c.s < (m || ok || { index: 0 }).index); const o = tp ? { id: f.owner, how: 'subj', sure: 1 } : ownerOf(S, (m || ok || { index: 0 }).index, { types: f.types }); if (!o || o.id !== f.owner) return; S.o = o; if (m) out(/好き|嫌い|嫌って/.test(m[0]) ? 'bad' : 'maybe', m.index, m.index + m[0].length); else if (ok) out('same', ok.index, ok.index + ok[0].length);
      },
    });

    // ───── 10. 世の中のならわし・時代 ─────
    const customFact = (d) => ({
      kind: 'ならわし', key: `custom:${VKEY(d.v)}:${d.obj}`, gate: null, soft: true,
      judge(S, f, K, out) {
        if (S.unreal || S.past) return; const near = d.near.filter((w) => !sameHead(w, d.obj)); const ctx = !near.length || near.some((w) => S.C.some((c) => sameHead(c.c, w) || (c.ent && K.names(c.ent).some((n) => n.includes(w)))) || S.str.includes(w));
        verbs(S).forEach((h) => { const act = d.v === 'する' && d.obj && h.v === d.obj && /^(?:し|す|さ)/.test(h.t); if (h.neg || h.cond || !act && !sameVerb(d.v, h.v) || !ctx) return; if (act) { S.o = { id: '', how: 'world', sure: 1 }; out('maybe', h.s, h.e, '決まりを破る場面なら、このままで大丈夫です'); return; } const o = d.obj ? h.objs.find((x) => sameHead(x.w || x.c, d.obj) || objFit(d.obj, x.w || x.c)) : null; if (d.obj && !o) return; S.o = { id: '', how: 'world', sure: 1 }; out('maybe', o ? S.C[o.i].s : h.s, h.e, '決まりを破る場面なら、このままで大丈夫です'); });
        if (d.v === '食' && d.obj) { const m = new RegExp(`${esc(d.obj.replace(/^.*の/, ''))}(?:が|を)[^、。]{0,6}?(?:煮|焼|炙|あぶ|揚げ|蒸|盛|並|振る舞|切り分|串)`).exec(S.str); if (m) { S.o = { id: '', how: 'world', sure: 1 }; out('maybe', m.index, m.index + m[0].length, '決まりを破る場面なら、このままで大丈夫です'); } }
      },
    });
    const OUTER = /旅の|旅人|行商|商人|よそ者|余所者|よそ|見知らぬ|異国|他国|他所|都の者|外から|客人|流れ者|放浪/;
    const outsiderFact = (v) => ({
      kind: '決まり', key: 'outsider:' + v, gate: OUTER, soft: true,
      judge(S, f, K, out) { if (S.unreal || S.past) return; const m = OUTER.exec(S.str); verbs(S).forEach((h) => { if (h.neg || h.cond || !sameVerb(v, h.v) && h.v.slice(0, 1) !== v.slice(0, 1)) return; S.o = { id: '', how: 'world', sure: 1 }; out('maybe', Math.min(m.index, h.s), Math.max(h.e, m.index + m[0].length), '決まりを破る場面なら、このままで大丈夫です'); }); },
    });
    const SHOES = /(草履|草鞋|わらじ|下駄|靴|長靴|ブーツ|サンダル|雪駄|上履き|スリッパ|足袋|革靴)(?:を(?:履い|はい)た?|の)(?:まま|音|跡|で)|(?:草履|草鞋|靴|下駄|長靴|ブーツ)(?:で|を履いて|をはいて)/; const BARE = /裸足|はだし|素足/;
    const shoeFact = (d) => ({
      kind: 'ならわし', key: 'shoes', gate: d.bare ? SHOES : BARE, soft: true,
      judge(S, f, K, out) { if (S.unreal || S.past) return; if (!d.near.some((w) => S.str.includes(w)) && !(f.owner && has(S, f.owner))) return; const m = (d.bare ? SHOES : BARE).exec(S.str); if (!m || /脱(?:ぎ|い|ぐ)|脱が/.test(S.str)) return; S.o = { id: f.owner, how: 'world', sure: 1 }; out('maybe', m.index, m.index + m[0].length, '決まりを破る場面なら、このままで大丈夫です'); },
    });
    /** 江戸や昔の日本に、まだないもの */
    const MODERN = '電話|携帯|スマホ|スマートフォン|テレビ|ラジオ|自動車|パトカー|タクシー|バス停|電車|地下鉄|新幹線|飛行機|ヘリコプター|パソコン|インターネット|メール|冷蔵庫|洗濯機|エアコン|電灯|電球|懐中電灯|蛍光灯|コンビニ|スーパーマーケット|ビル|エレベーター|エスカレーター|自転車|オートバイ|カメラ|映画館|アスファルト|プラスチック|ペットボトル|ビニール|ジーンズ|Tシャツ|スニーカー|リモコン|信号機|駅前|改札|警察署|交番|救急車|消防車';
    const modernFact = () => ({ kind: '時代', key: 'modern', gate: new RegExp(MODERN), judge(S, f, K, out) { if (S.unreal) return; all(re(MODERN), S.str).forEach((m) => { S.o = { id: '', how: 'world', sure: 1 }; if (/未来|来世|時を越え|タイム/.test(S.str)) return; out('bad', m.index, m.index + m[0].length, 'この時代には、まだありません'); }); } });
    /** その世界の月の名前にない、ほかの暦の月 */
    const OLDM = '睦月|如月|弥生|卯月|皐月|水無月|文月|葉月|長月|神無月|霜月|師走'; const oldMonth = (ms) => ({ kind: '月の名前', key: 'oldmonth', gate: new RegExp(OLDM), judge(S, f, K, out) { if (S.unreal) return; all(re(`(?:${OLDM})(?=の|に|は|も|、|が|を|から|まで|と|。|$)`), S.str).forEach((m) => { if (ms.includes(m[0]) || S.M.some((x) => x.start - S.base <= m.index && x.end - S.base > m.index)) return; S.o = { id: '', how: 'world', sure: 1 }; out('bad', m.index, m.index + m[0].length, `設定の月の名前は「${ms.slice(0, 4).join('・')}…」です`); }); } });
    /** 級・段・位（二級操縦士 ↔ 一級操縦士） */
    const RE_RANK = re(`(準|特)?(${NUM}|初|上|中|下)(級|段|等|位|種)(?![分目差])(?:の)?([一-龠ァ-ヴー]{0,8})`);
    const ranks = (S) => memo(S, 'rank', () => all(RE_RANK, S.str).map((m) => { const nx = S.C[chunkAt(S.C, m.index)]; const tail = m[4] || ''; const near = [tail, nx && link(nx) === 'の' && nx.next ? nx.next.c : ''].filter(Boolean); return { n: (m[1] || '') + (/^[初上中下]$/.test(m[2]) ? m[2] : toNum(m[2])), u: m[3], near, s: m.index, e: m.index + m[1 ? 0 : 0].length - tail.length }; }));
    const rankFact = (d) => ({
      kind: d.label || '級', key: `rank:${d.u}:${d.words[0] || ''}`, gate: new RegExp(d.u),
      judge(S, f, K, out) { if (S.unreal || S.past) return; ranks(S).forEach((x) => { if (x.u !== d.u) return; const hit = d.words.some((w) => x.near.some((q) => q.includes(w) || w.includes(q) && q.length > 1) || S.C.some((c) => sameHead(c.c, w))); if (!hit || x.n !== d.n && /^[^。]{0,8}?(?:の)?(?:試験|資格|受験|認定|免状|昇格|昇級|合格)|^[^。]{0,8}?を(?:目指|受け|めざ)|^[^。]{0,8}?にな(?:る|り)(?:たい|ため)/.test(S.str.slice(x.e)) || !mineAt(S, f, x.s, true)) return; out(x.n === d.n ? 'same' : 'bad', x.s, x.e); }); },
    });
    /** 国籍・旅券 */
    const passFact = (nations) => ({
      kind: '国籍', key: 'pass', gate: /旅券|パスポート|国籍|市民|国民|出身/,
      judge(S, f, K, out) { if (S.unreal || S.past) return; const m = /([一-龠ァ-ヴー]{2,12}?(?:国|連邦|帝国|王国|共和国|公国|連合|同盟|自治区|領))(?:の|人の|発行の)?(?:旅券|パスポート|国籍|市民(?!たち)|国民|市民権)/.exec(S.str); if (!m) return; if (!mineAt(S, f, m.index, true)) return; out(nations.some((n) => m[1].includes(n) || n.includes(m[1])) ? 'same' : 'bad', m.index, m.index + m[1].length); },
    });
    /** 学校の段階（中学三年生 ↔ 高校生） */
    const STAGE = [['小学', '小学(?:校|生)?|小学校'], ['中学', '中学(?:校|生)?|中学校'], ['高校', '高校(?:生)?|高等学校|女子高生|男子高生'], ['大学', '大学(?:生)?|大学院']];
    const stageFact = (k) => ({
      kind: '学校', key: 'stage', gate: /小学|中学|高校|高等学校|大学|女子高生|男子高生/,
      judge(S, f, K, out) {
        if (S.unreal || S.past) return; STAGE.forEach(([n, w]) => all(re(`(?:${w})`), S.str).forEach((m) => { const e = m.index + m[0].length; const aft = S.str.slice(e); const st = /生$/.test(m[0]) || /^(?:に(?:入った|通(?:う|って)|あがった|上がった|進学した)|[一二三四]年|へ(?:通|の)|の(?:制服|教室|入学|授業))/.test(aft); if (!st || RE_NEGAFTER.test(aft) || /^(?:に|へ)(?:行|進|入り)(?:たい|くため|るため)/.test(aft)) return; const c = S.C[chunkAt(S.C, m.index)]; const z = headsFrom(S.C, c.i).pop() || c; const adn = z.ent === f.owner; const o = adn ? { id: f.owner, how: 'adn', sure: 1 } : mineAt(S, f, m.index); if (!o) return; S.o = o; out(n === k ? 'same' : 'bad', m.index, e); }));
      },
    });
    /** 「妙海寺の寺子屋に通っている」「深川に住んでいる」「宿屋で働いている」 */
    const ATC = [['通う', /^通$/, /^[いっうわえお]/, '通う所'], ['働く', /^(?:働|勤|奉公|仕)$/, null, '働く所'], ['住む', /^(?:住|暮)$/, null, '住む所'], ['学ぶ', /^(?:学|習|修行)$/, null, '学ぶ所']];
    const ats = (S) => memo(S, 'ats', () => verbs(S).map((h) => {
      const k = ATC.find((a) => a[1].test(h.v) && (!a[2] || a[2].test(h.t))); if (!k || h.neg || h.cond) return null; const o = h.objs.find((x) => /^(?:に|で|へ)(?!も)/.test(x.p) && (x.ent ? /^(?:place|org)$/.test(X.type(x.ent)) : x.c && !thinObj.test(x.c) && !RE_WHEN.test(x.c) && !J.isPerson({ c: x.c, t: '', kind: 'n' }) && !/(?:人|歳|才|緒|安|共|心|然|的|家族|夫婦|兄弟|姉妹|親子)$/.test(x.c))); if (!o) return null;
      const mods = []; let i = o.i; while (i > 0 && !S.C[i - 1].brk && link(S.C[i - 1]) === 'の') { i--; mods.push({ ent: S.C[i].ent, w: S.C[i].c }); } return { k: k[0], label: k[3], head: { ent: o.ent, w: o.w || o.c }, mods, s: S.C[i].s, e: S.C[o.i].ce };
    }).filter(Boolean));
    const atFact = (d) => ({
      kind: d.label, key: 'at:' + d.k, gate: d.k === '通う' ? /通/ : d.k === '働く' ? /働|勤|奉公|仕え/ : d.k === '住む' ? /住|暮/ : /学|習|修行/,
      judge(S, f, K, out) {
        if (S.unreal || S.past || TODAY.test(S.str) || /ことにな|始め|はじめ|引っ越|移っ|辞め|やめ|たい|ほし/.test(S.str)) return;
        const eq = (a, b) => (a.ent && b.ent ? K.within(a.ent, b.ent) || K.within(b.ent, a.ent) : sameHead(K.nameOf(a), K.nameOf(b)) || K.nameOf(a).includes(K.nameOf(b)) || K.nameOf(b).includes(K.nameOf(a)));
        const own = (l) => l.filter((x) => x.ent || PROPER(x.w));
        ats(S).forEach((x) => { if (x.k !== d.k || !mineAt(S, f, x.s, true)) return; const MA = own(d.mods); const MB = own(x.mods); const mod = MA.length && MB.length && sameHead(K.nameOf(d.head), K.nameOf(x.head)); const A = mod ? MA : own([d.head].concat(d.mods)); const B = mod ? MB : own([x.head].concat(x.mods)); if (A.some((a) => B.some((b) => eq(a, b)))) { out('same', x.s, x.e); return; } if (A.length && B.length && (sameHead(K.nameOf(d.head), K.nameOf(x.head)) || d.k === '住む')) out('bad', x.s, x.e); else if (sameHead(K.nameOf(d.head), K.nameOf(x.head))) out('same', x.s, x.e); });
      },
    });
    /** 「木星の近く」↔「土星の輪のそば」 */
    const NEARW = '近く|そば|傍ら|隣|となり|ほとり|畔|向かい|真向かい|裏手|手前|すぐ横|近郊|ふもと|麓'; const RE_NEARP = re(`(?:の[^、。はがをに]{1,5})?の(?:すぐ)?(?:${NEARW})(?=にある|に(?:あり|あっ|建|立|浮か|位置|広が|ひっそり)|だ|で(?:あ|す)|。|$|の)`, '');
    const nears = (S) => memo(S, 'nears', () => S.C.filter((c) => c.kind === 'n' && (c.ent || c.c && !thinObj.test(c.c))).map((c) => { const m = RE_NEARP.exec(S.str.slice(c.ce)); return m && m.index === 0 ? { c, ent: c.ent, w: c.ent ? '' : c.c, s: c.s, e: c.ce + m[0].length } : null; }).filter(Boolean));
    const nearFact = (d) => ({
      kind: '所在地', key: 'near', gate: re(NEARW, ''),
      judge(S, f, K, out) {
        if (S.unreal || S.past) return; const sb = S.C.find((c) => c.ent === f.owner && /^(?:は|が|も)/.test(c.p)); if (!sb) return;
        nears(S).forEach((x) => { if (x.c.i <= sb.i || x.ent === f.owner) return; S.o = { id: f.owner, how: 'subj', sure: 1 }; if (x.ent && d.ent) { out(x.ent === d.ent || K.within(x.ent, d.ent) || K.within(d.ent, x.ent) ? 'same' : 'maybe', x.s, x.e); return; } const a = K.nameOf(d); const b = K.nameOf(x); if (sameHead(a, b)) { out('same', x.s, x.e); return; } const r = W.fit(b, a); if (r === 'other') out('bad', x.s, x.e); else if (PROPER(a) && PROPER(b)) out('maybe', x.s, x.e); });
      },
    });
    /** 「街の中では戦えない」「舟の上では口をきいてはならない」「酒は禁止」 */
    const DOC = [
      ['戦う', /戦(?:え|う|い|って|闘)|闘(?:え|う|い|って)|争(?:え|う|い|って|いごと)|喧嘩|決闘|斬り合|殺し|刃傷|武器を(?:抜|使|振)|剣を(?:抜|振)|刀を(?:抜|振)|暴力/, /(?:斬|切り(?:かか|つけ|伏)|突き(?:刺|立)|刺し|刺さ|貫|殴|蹴り(?:つ|飛|倒)|撃(?:っ|ち)|射(?:っ|抜|殺)|襲い|倒し|薙ぎ|打ちのめ|叩きのめ|切り結|斬り結|剣を(?:抜|振)|刀を(?:抜|振)|槍を(?:突|振|構)|攻撃し|戦っ|戦い(?:を|が)始|殺し)/g],
      ['口をきく', /口を(?:き|利|開)|話(?:し|す|せ|をし)|喋|しゃべ|声(?:を|は)(?:出|立|あげ|上げ)|言葉を(?:発|交|口に)|歌(?:っ|う|え)|音を立て|私語/, /(?:歌(?:っ|い|う)|叫(?:ん|び)|話(?:し(?:た|て|かけ|出)|をし)|喋|しゃべ(?:っ|り)|声を(?:あげ|上げ|出|かけ|張|立)|ささや(?:い|き)|囁|つぶや(?:い|き)|呟|と(?:、[^。]{0,8})?言っ|と(?:、[^。]{0,8})?尋ね|と(?:、[^。]{0,8})?答え|笑い声|口を開)/g],
      ['酒', /酒|飲酒|アルコール|酔/, /(?:酒|ビール|ワイン|葡萄酒|麦酒|エール|焼酎|ウイスキー|ウィスキー|ブランデー|ラム酒|どぶろく|濁り酒|盃|杯|ジョッキ)(?:を|に|で)[^、。]{0,6}?(?:飲|呑|あお|傾|干|酌|注|口を|酔|売|買|すす)|乾杯|酔っ(?:て|た|ぱら|払)/g],
      ['走る', /走(?:っ|る|れ|り)|駆け/, /走(?:っ|り|る)|駆け(?:出|抜|込|回|て|上|下|寄)/g],
      ['火', /火(?:を|は|の|気)|焚き火|火気/, /火を(?:つけ|付け|点け|灯|起こ|おこ|焚|放)|焚き火を|マッチを(?:擦|す)|松明(?:を|に)/g],
      ['煙草', /煙草|たばこ|タバコ|喫煙|葉巻/, /(?:煙草|たばこ|タバコ|葉巻)(?:を|に)[^、。]{0,5}?(?:吸|くわえ|ふか|火|取り出)|煙を吐|紫煙|一服/g],
      ['狩り', /狩り|狩猟|殺生|獲物|釣り/, /(?:射(?:っ|抜|止|殺)|仕留め|狩っ|獲物を|釣り上げ|罠を(?:仕掛|しか)|捕まえ)/g],
      ['魔法', /魔法|魔術|術|呪文|能力/, /(?:魔法|魔術|術|呪文)を(?:使|唱|放|かけ|発|操)|呪文を/g],
      ['機械', /携帯|スマホ|電話|撮影|写真|録音/, /(?:携帯|スマホ|電話)(?:を|で|が)[^、。]{0,6}?(?:使|かけ|鳴|取り出|見|話)|(?:写真|動画)を(?:撮|と)|シャッターを|録音/g],
      ['火器', /銃|発砲/, /(?:銃|拳銃|ライフル)(?:を|の引き金を)(?:撃|構|抜|引)|発砲|撃っ/g],
    ];
    const RE_CANT = /(?:では|ては|で|には|に)?(?:なら|いけ|だめ|駄目|許され|禁じ|禁止|ご法度|御法度|べからず|厳禁|禁忌)|(?:え|け|せ|て|れ|め|べ|げ|ね|でき|られ)な(?:い|く)(?!て|る|り)/;
    const docFact = (d) => ({
      kind: '決まり', key: `noact:${d.k}:${d.w || ''}`, gate: d.r, soft: true,
      judge(S, f, K, out) {
        if (S.unreal || S.past || RE_CANT.test(S.str) && /禁|なら|いけ|許され|掟|決まり/.test(S.str) || /(?:を|から)(?:、)?(?:降り|下り|離れ|出(?:て|る|た|ると)|去)/.test(S.str)) return;
        const c = S.C.find((q) => (d.ent ? q.ent === d.ent : q.ent ? K.selfWords[q.ent] && K.selfWords[q.ent].has(d.w) || K.names(q.ent).some((n) => n.endsWith(d.w)) : sameHead(q.c, d.w)) && /^(?:で|に|の|を|から|へ|は)/.test(q.p)); if (!c) { if (!(d.ent && S.carry && S.carry.id === d.ent && S.carry.sure > 0.7)) return; }
        all(d.r, S.str).forEach((m) => { if (c && m.index < c.ce) return; const e = m.index + m[0].length; if (/^(?:[えけせてねべめれげ]?(?:な[いかく]|ず)|ようとし|そうに|たい|るな|てはなら)/.test(S.str.slice(e, e + 6)) || /^[いてっんきりしたげけ]{0,3}ても(?:、)?[^。]{0,12}(?:な[いかく]|ず|ませ)/.test(S.str.slice(e))) return; /* 剣を抜いても、何も斬れない */ S.o = { id: f.owner, how: 'near', sure: 0.7 }; out('maybe', m.index, e, '決まりを破る場面なら、このままで大丈夫です'); });
      },
    });
    /** 捨て子・孤児なのに、「商家に生まれ」「両親は」 */
    const RE_ORPHAN = /捨て子|捨てられ(?:て|た)|孤児|みなしご|身寄りのない|親(?:の顔)?を知らな|親(?:は|が)(?:いな|わから|分から)|拾われ(?:た|て)|拾い子|生まれ(?:は|が)(?:わから|分から|不明)/;
    const orphanFact = () => ({
      kind: '生い立ち', key: 'orphan', gate: /生まれ|両親|実家|実の(?:父|母|親)|跡取り/,
      judge(S, f, K, out) { if (S.unreal || /育ての|養|義理|拾|捨て/.test(S.str)) return; const m = /(?:家|屋|店|商家|武家|農家|名門|貴族|王族|夫婦)(?:の[一-龠ァ-ヴー]{1,4})?(?:に|として|のもとに)(?:、)?生まれ|両親(?:は|が|と|に)|実家(?:は|が|に|へ|で)|実の(?:父|母|親)/.exec(S.str); if (!m || !(mineAt(S, f, m.index) || /生まれ/.test(m[0]) && mineAt(S, f, m.index + m[0].length - 1))) return; out(/生まれ/.test(m[0]) ? 'bad' : 'maybe', m.index, m.index + m[0].length); },
    });
    /** 重力のない所で、物が落ちる */
    const fallFact = () => ({
      kind: '重力', key: 'fall', gate: /落|転が|こぼ|滴|垂れ|倒れ/, soft: true,
      judge(S, f, K, out) { if (S.unreal || S.past || !has(S, f.owner) && !(S.carries || []).some((x) => x.id === f.owner && x.sure > 0.5) || /人工重力|重力(?:が|を)(?:戻|入|かけ|発生)|気(?:が|を)|眠り|恋に|肩を|影が/.test(S.str)) return; const m = /(?:落ち(?:た|て|る)|落下|転が(?:っ|り|る)|こぼれ(?:た|て|落)|滴り|したた(?:っ|り)|倒れ(?:た|て|込))/.exec(S.str); if (!m) return; S.o = { id: f.owner, how: 'near', sure: 0.7 }; out('maybe', m.index, m.index + m[0].length); },
    });
    /** 毛の柄：三毛 ↔ 黒猫 */
    const COAT = '三毛|茶トラ|キジトラ|サバトラ|虎猫|トラ猫|ぶち|まだら|斑|白黒|黒|白|灰色|茶|茶色|銀色|赤毛|栗毛|葦毛|鹿毛|青毛';
    const RE_COATS = re(`(?<![一-龠ァ-ヴー])(${COAT})(?:の)?(?=猫|犬|馬|狼|狐|兎|うさぎ|牛|毛並み|毛(?!虫|布))|(三毛|茶トラ|キジトラ|サバトラ|虎猫|トラ猫|葦毛|鹿毛|栗毛)(?=だ|で|の|が|は|。|、|$)`);
    const coats = (S) => memo(S, 'coats', () => all(RE_COATS, S.str).map((m) => ({ v: (m[1] || m[2]).replace(/^(?:トラ猫|虎猫|茶トラ|キジトラ|サバトラ)$/, 'トラ').replace(/色$/, '').replace(/^(?:まだら|斑|白黒)$/, 'ぶち'), s: m.index, e: m.index + m[0].length })));
    const coatFact = (v) => ({
      kind: '毛の柄', key: 'coat', gate: re(COAT, ''),
      judge(S, f, K, out) { if (S.unreal || S.past) return; coats(S).forEach((x) => { const c = S.C[chunkAt(S.C, x.s)]; const hs = headsFrom(S.C, c.i); const adn = hs.some((q) => q.ent === f.owner); const sb = S.C.find((q) => q.ent === f.owner && /^(?:は|が|も)/.test(q.p)); const pred = sb && sb.i < c.i && (COPULA.test(c.t) || c.t === '' || /毛/.test(c.c)); if (!adn && !pred) return; S.o = { id: f.owner, how: adn ? 'adn' : 'subj', sure: 1 }; out(x.v === v ? 'same' : 'bad', x.s, x.e); }); },
    });
    /** 「雨を呼ぶ」ものが鳴いたら、晴れた */
    const SKYOP = { 雨: /晴れ(?:て|渡|わた|た(?!ら)|上が)|からりと|雲(?:ひとつ|一つ)な|雨(?:が|は)(?:やん|止ん|上が)/, 嵐: /凪|静ま|おさま|収ま|晴れ(?:て|渡|わた|た(?!ら)|上が)/, 雪: /(?:雪|氷)(?:が|は)(?:溶|とけ|消え)|暖か|春/, 霧: /霧(?:が|は)(?:晴|消|引)|見通し/, 晴れ: /雨(?:が|に)|嵐|雪が/, 火: /凍|氷/, 炎: /凍|氷/, 風: /風(?:が|は)(?:やん|止ん|凪)|凪/ };
    const callFact = (w) => ({
      kind: '力', key: 'call:' + w, gate: SKYOP[w], soft: true,
      judge(S, f, K, out) { if (S.unreal || S.past) return; const sb = S.C.find((c) => c.ent === f.owner && /^(?:は|が|も|の)/.test(c.p)); const m = SKYOP[w].exec(S.str); if (!sb || !m || m.index < sb.e || !/(?:と|ば|たびに|度に|や否や|とたん|途端|なり|た瞬間)(?:、|に)|て、/.test(S.str.slice(sb.ce, m.index))) return; S.o = { id: f.owner, how: 'near', sure: 0.7 }; out('maybe', m.index, m.index + m[0].length); },
    });
    /** まだ出てこないはずの人が、地の文で動いている */
    const enterFact = (from) => ({
      kind: '登場', key: 'enter', gate: null, soft: true,
      judge(S, f, K, out) { if (S.unreal || S.past || S.dlg || !(S.ch > 0) || S.ch >= from) return; const c = S.C.find((x) => x.ent === f.owner && isSubj(x) && /^(?:が|は|も)/.test(x.p)); if (!c) return; const v = S.C.filter((x) => x.i > c.i && (x.kind === 'v' || x.x)).pop(); if (!v || /という|とい[うっ]|噂|名|知(?:ら|って|り)|思|話|聞/.test(S.str.slice(c.ce))) return; S.o = { id: f.owner, how: 'subj', sure: 1 }; out('maybe', c.s, c.ce, `設定では、第${from}話から出てくる人です`); },
    });

    // ───── 設定の文から、事がらを作る ─────
    function read(S, it, e, put, K) {
      if (/かもしれ|らしい|という噂|と噂|だろう|夢を見/.test(S.str)) return; const id = e ? e.id : ''; const type = e ? e.type : 'world'; const person = type === 'character'; const F = e ? e.fields : {};
      const ownPos = (pos) => { if (!id) return true; const o = ownerOf(S, pos, { types: (x) => K.type(x) === type }); return !o || o.id === id || (!!o.other && !S.M.some((x) => x.entryId && x.entryId !== id)); };
      const near = (h) => S.C.filter((c) => c.kind === 'n' && c.c && !c.ent && !thinObj.test(c.c) && c.i !== h.i).map((c) => c.c);
      const own = (o) => (o.ent ? K.name(o.ent) : o.w || o.c);
      // 2. する ↔ しない
      if (!S.past) verbs(S).forEach((h) => { if (h.neg || h.past || h.cond || WEAKV.test(h.v) || !h.v || !ownPos(h.vs)) return; if (/^(?:好|嫌|苦手|得意|違|無)$/.test(h.v)) return; const ks = keysOf(S, h).filter((w) => !/^[〇一二三四五六七八九十百千0-9]+/.test(w)); if (!id && !ks.length) return; if (h.v === 'する') return; if (person && !(h.pot || it.field === 'custom' || /いつも|毎|必ず|よく|ふだん/.test(S.str))) return; put(it, polFact({ v: h.v, keys: ks.slice(0, 3), near: id ? [] : near(h).filter((w) => !ks.includes(w)).slice(0, 4) })); });
      // 3. だけ・しか
      onlys(S).forEach((x) => { const ks = x.ent ? [] : kindOf(x.w.replace(/^.*の(?=[一-龠ァ-ヴ])/, '')).concat(kindOf(x.w)); const tk = ks.filter((k) => TIMEK.test(k.k) && k.path); if (tk.length) { put(it, onlyWhen({ ks: tk, v: x.v, near: near({ i: x.i }) })); return; } const pers = x.ent ? K.isPerson(x.ent) || K.type(x.ent) === 'org' : isPerson(x.c) || personWord(x.word) || X.isFolk(x.word) || ks.some((k) => /^(?:仕事|身内)$/.test(k.k)); if (pers && !person) { const h = verbs(S).find((v) => v.i === x.vi); const o = h && h.objs.filter((q) => q.i !== x.i); const ob = o && (o.find((q) => /^(?:は|を)/.test(q.p)) || o[0]); put(it, onlyWho({ ent: x.ent, word: x.ent ? K.name(x.ent) : x.word, v: x.v, obj: ob ? own(ob) : '' })); return; } if ((person || type === 'creature') && /食|飲|吸|話|信|着|使|読|聞|弾|描|書|売|買|歌|喰/.test(x.v) && !x.ent) put(it, onlyWhat({ w: x.w, word: x.word, v: x.v })); });
      { const m = /([一-龠ァ-ヴー]{1,6})(?:だけが|のみが)(?:[^、。]{0,4})?([一-龠])/.exec(S.str); if (m && !person && !onlys(S).length && personWord(m[1])) put(it, onlyWho({ ent: null, word: m[1], v: m[2] })); }
      if (person) {
        // 4. 家族
        const om = re(ORDER, '').exec(S.str); const nm = RE_SIBN.exec ? all(RE_SIBN, S.str)[0] : null; if ((om || nm) && ownPos((om || nm).index) && !/の(?:長男|次男|長女|次女|末っ子|一人息子|一人娘)と(?:結婚|婚約)/.test(S.str)) { const w = om ? om[0].replace(/^ひとりっ子$/, '一人っ子').replace(/^末の.*$/, '末っ子') : ''; if (!(om && /(?:長男|次男|長女|次女|息子|娘)/.test(om[0]) && /(?:が|は)(?:いる|おり|ある)/.test(S.str.slice(om.index + om[0].length, om.index + om[0].length + 4)))) put(it, sibFact({ order: w, n: nm ? toNum(nm[1]) : /^一人/.test(w) ? 1 : 0 })); }
        // 「四人きょうだいのいちばん上」
        { const m = /(?:きょうだい|兄弟|姉妹|兄妹|姉弟)の(?:、)?(?:いちばん|一番)(上|下)|(?:いちばん|一番)(上|下)の(?:子|兄|姉|弟|妹)(?=。|、|だ|で|$)/.exec(S.str); if (m && ownPos(m.index)) put(it, sibFact({ order: (m[1] || m[2]) === '上' ? '長子' : '末っ子', n: 0 })); }
        Object.keys(SPW).forEach((k) => { const m = new RegExp(`(?:${SPW[k]})(?:に先立たれ|を亡くし|は(?:[^、。]{0,6})亡くな|と死別|に死なれ|は他界|が他界|を(?:病|事故|戦)で(?:亡く|失))`).exec(S.str); if (m) put(it, widowFact(k)); });
        // 5. 経験
        exps(S).forEach((x) => { if (ownPos(x.s)) put(it, expFact(x)); }); { const m = /元([一-龠ァ-ヴー]{2,8})/.exec(S.str); if (m && !/^(?:気|旦|日|々|来|金|素)/.test(m[1])) put(it, formerNever(m[1].replace(/^プロの?/, ''))); }
      { const m = /([一-龠ァ-ヴー]{1,6})(?:の|を(?:使う|操る|扱う))?(?:達人|名手|名人|使い手|師範|免許皆伝|天才)/.exec(S.str); if (m && ownPos(m.index)) put(it, masterFact(m[1], '')); const p = /(?:元)?プロの?([一-龠ァ-ヴー]{2,8})/.exec(S.str); if (p && ownPos(p.index)) put(it, masterFact(p[1], areaOf(p[1]))); }
        // 6. 左右
        if (it.field === 'eyes') { const c = {}; all(/(左|右)(?:目|の目|眼|の瞳)?(?:は|が)(?:、)?([^、。・／]{1,8})/g, S.str).forEach((m) => { const g = X.colorGroups(m[2]); if (g && g.size) c[m[1]] = g; }); if (c.左 && c.右) put(it, oddEyes(c)); }
        const st = /(小学|中学|高校|大学)(?:校|生|院)?(?:[一二三四五六1-6１-６]年)?(?:生)?/.exec(S.str); if (st && !S.past && !/卒|中退|出て|時代|元|前/.test(S.str) && (it.field === 'role' || /年生|生(?:。|$|、|の)|通/.test(S.str))) put(it, stageFact(st[1]));
        if (it.field === 'nation') { const l = str(F.nation).split(/[／、]/).map((x) => x.replace(/[（(].*$/, '').trim()).filter(Boolean); if (l.length) put(it, passFact(l)); }
        if (it.field === 'appear' && e.appear && e.appear.from > 1) put(it, enterFact(+e.appear.from));
      }
      if (person && !S.past) ats(S).forEach((x) => { if (ownPos(x.s) && (x.head.ent || x.mods.some((m) => m.ent || PROPER(m.w)) || PROPER(x.head.w))) put(it, atFact(x)); });
      if (person && RE_ORPHAN.test(S.str) && ownPos(RE_ORPHAN.exec(S.str).index)) put(it, orphanFact());
      if (type === 'place') nears(S).slice(0, 1).forEach((x) => { if (x.ent !== id && !S.C.some((c) => c.i < x.c.i && isSubj(c) && !(c.ent === id))) put(it, nearFact({ ent: x.ent, w: x.w })); });
      if ((type === 'place' || !id) && /重力(?:が|は|も)(?:ほとんど|まったく|全く)?な|無重力/.test(S.str)) { if (id) put(it, fallFact()); }
      if (type === 'creature' || type === 'term') coats(S).slice(0, 1).forEach((x) => { if (type === 'creature' && ownPos(x.s)) put(it, coatFact(x.v)); });
      if (type === 'creature' || type === 'term') { const m = /(雨|嵐|雪|霧|晴れ|火|炎|風)を(?:呼|降らせ|起こ|おこ|招|まと|操|もたら)/.exec(S.str); if (m && !NEG.test(S.str.slice(m.index))) put(it, callFact(m[1])); }
      if (!person && RE_CANT.test(S.str)) { const k = DOC.filter((x) => x[1].test(S.str)); const pl = S.C.find((c) => c.kind === 'n' && (c.ent || c.c && !thinObj.test(c.c)) && /^(?:(?:の(?:中|上|内|なか|敷地|領内))?(?:で|に)は?|内では?)/.test(S.str.slice(c.ce)) && !k.some((x) => x[1].test(c.c || ''))); const at = pl ? { ent: pl.ent, w: pl.ent ? '' : pl.c } : id && (type === 'place' || type === 'term') ? { ent: id, w: '' } : null; if (at && !(at.w && J.isPerson({ c: at.w, t: '', kind: 'n' }))) k.slice(0, 2).forEach((x) => put(it, docFact(Object.assign({ k: x[0], r: x[2] }, at)))); }
      if (person || type === 'creature') sideStates(S).forEach((x) => { if (ownPos(x.s)) put(it, sideStFact(x)); });
      ranks(S).forEach((x) => { if (!ownPos(x.s)) return; const ws = x.near.concat(it.field === 'custom' ? [it.label] : []).filter((w) => w && w.length > 1); if (ws.length) put(it, rankFact({ n: x.n, u: x.u, words: ws, label: it.field === 'custom' ? it.label : '' })); });
      // 7. 場所・組織
      if (type === 'place' && (it.field === 'desc' || it.field === 'parent')) { const ids = []; const names = []; if (F.parent && K.byId[F.parent]) { let q = F.parent; for (let g = 0; q && g < 8; g++) { ids.push(q); names.push(...K.names(q)); q = K.byId[q] && K.byId[q].fields.parent; } } S.C.forEach((c) => { const aft = S.str.slice(c.ce); if (/^(?:の[^、。はがを]{1,8})?に(?:ある|あり|建つ|位置)/.test(aft)) { if (c.ent && c.ent !== id && K.type(c.ent) === 'place') { ids.push(c.ent); names.push(...K.names(c.ent)); } else if (!c.ent && PROPER(c.c)) names.push(c.c); } }); if (ids.length || names.length) put(it, locFact({ ids, names, hq: false })); }
      if (type === 'org') {
        if (it.field === 'base') { const b = K.byId[F.base] ? F.base : null; const names = b ? K.names(b) : [str(F.base)]; const ids = b ? [b] : []; if (b) { let q = K.byId[b].fields.parent; for (let g = 0; q && g < 8; g++) { ids.push(q); names.push(...K.names(q)); q = K.byId[q] && K.byId[q].fields.parent; } } if (names.filter(Boolean).length) put(it, locFact({ ids, names: names.filter(Boolean), hq: true, kind: '本拠地' })); }
        if (it.field === 'leader' && K.byId[F.leader]) put(it, leadFact(F.leader));
        const m = /(女|男)(?:性|の人)?(?:は|が)(?:、)?(?:一人も|ひとりも)?い(?:な[いかく]|ませ)|(女|男)(?:性)?(?:だけ|のみ|ばかり|しか)/.exec(S.str); if (m) put(it, memSex(m[1] || (m[2] === '女' ? '男' : '女')));
      }
      if (type === 'place') { if (/(?:が|も)(?:一(?:頭|匹|人)|ひとり)?(?:、)?(?:住|棲|暮ら|い(?:る|て)|守って)/.test(S.str) && !S.past && !/な[いかく]/.test(S.str) && S.C.some((c) => (c.ent && !/place|term/.test(K.type(c.ent)) || isPerson(c) || W.locate(c.c || '', 0).some((x) => x.head && x.ks.some((k) => k.k === '生き物'))) && /^(?:が|も)/.test(c.p)) || it.field === 'population' && counts(S).some((x) => x.n > 0)) put(it, liveInFact()); }
      // 8. 道具の決まり
      if (type === 'term') {
        if (RE_ONCE.test(S.str)) put(it, onceFact()); const sm = /(?:戦い|戦闘|戦)(?:の)?(?:最中|さなか|中)(?:に|は|には|では)?(?:、)?([一-龠])[^、。]{0,3}(?:な(?:い|ら)|ぬ|ず)/.exec(S.str); if (sm) put(it, situFact(sm[1]));
        S.C.forEach((c) => { if (c.ent && K.type(c.ent) === 'place' && RE_DEST.test(S.str.slice(c.ce, c.ce + 12)) && !/な(?:い|く)/.test(S.str)) put(it, destFact(c.ent)); });
      }
      if (type !== 'character') { const c = condOf(S); if (c && c.words.length) TURN.forEach((t) => { const r = S.str.slice(c.e); const p = t[1].exec(r); const n = t[2].exec(r); if (!p === !n) return; const w = (p || n)[0]; if (!w || NEG.test(r.slice((p || n).index, (p || n).index + w.length + 4)) && !/な|ず/.test(w)) return; put(it, turnFact({ ax: t[0], v: p ? 1 : -1, words: c.words })); }); }
      // 9. 生き物
      if (type === 'creature') {
        if (it.field === 'diet') { const v = str(F.diet); const p = new RegExp(`(?:${PLANT}|草食)`).test(v); const m = new RegExp(`(?:肉食|${MEAT})`).test(v); if (!/雑食|何でも|なんでも/.test(v) && p !== m) put(it, eatFact(p ? '草' : '肉')); }
        if (it.field === 'weakness') { const ws = S.str.replace(/。$/, '').split(/[、・,，]|(?:や|と)(?=[一-龠ァ-ヴ])/).map((w) => w.replace(/(?:に(?:は)?(?:弱い|めっぽう弱い)|が(?:弱点|苦手)|を(?:嫌う|恐れる)).*$/, '').trim()).filter((w) => w && w.length <= 6 && !/なし$|特にな/.test(w)); if (ws.length) put(it, toughFact(ws)); }
        if (it.field === 'habitat') { const l = []; S.C.forEach((c) => { const k = c.ent && K.type(c.ent) === 'place' ? habKey(K.name(c.ent)) || habKey(str(K.byId[c.ent].fields.kind)) : habKey(c.c); if (k) l.push(k); }); if (l.length) put(it, meetFact(l)); }
      }
      if (type === 'creature' || person) S.M.forEach((m) => { if (!m.entryId || m.entryId === id || !/character|creature/.test(K.type(m.entryId))) return; const t = S.str.slice(X.afterName(S.str, m.end - S.base).end); const p = /^(?:に(?:よく)?(?:なつ|懐)|が(?:大)?好き|を(?:慕|したっ)|にべったり)/.test(t); const n = /^(?:が|を)(?:大)?(?:嫌|きら|憎)|^(?:だけ)?にはなつかな|^が苦手/.test(t); if (p || n) put(it, bondFact({ to: m.entryId, v: p ? 1 : -1 })); });
      // 10. 世の中
      if (!id) {
        if (!/してはなら|ては(?:いけ|なら)|禁/.test(S.str)) verbs(S).forEach((h) => { if (!h.neg || h.pot || h.cond || h.past || /できな/.test(S.str)) return; const many = h.objs.filter((x) => /^も/.test(x.p) && !(put.isWho && put.isWho(S.C[x.i]))); (many.length > 1 ? many : [h.objs.find((x) => /^(?:を|は|も)/.test(x.p))]).forEach((o) => { if (!o && h.v !== 'する') return; const obj = o ? own(o) : ''; if (thinObj.test(obj)) return; put(it, customFact({ v: h.v, obj, near: near(h).filter((w) => w !== obj && !(put.isWho && put.isWho({ c: w })) && !many.some((x) => own(x) === w)) })); }); });
        const om = /(?:よそ者|余所者|外の者|外の人間|旅人|異国の者|他国の者)(?:を|は|に|が)[^、。]{0,8}?([一-龠]{1,2})[^、。]{0,3}?(?:ては|てはな|な(?:い|ら)|禁)/.exec(S.str); if (om) put(it, outsiderFact(om[1].slice(0, 1)));
      }
      if (/裸足|はだし|素足/.test(S.str) && !person) put(it, shoeFact({ bare: true, near: S.C.filter((c) => c.kind === 'n' && c.c && !/裸足|素足/.test(c.c) && !thinObj.test(c.c)).map((c) => c.c) })); if (/(?:靴|履物|草履)を脱/.test(S.str) && !person) put(it, shoeFact({ bare: true, near: S.C.filter((c) => c.kind === 'n' && c.c && !/靴|履物|草履/.test(c.c) && !thinObj.test(c.c)).map((c) => c.c) }));
    }
    /** 作品ぜんたいの事がら（背くらべ・時代・月の名前） */
    function whole(K, item, put) {
      K.tall = Object.create(null); K.text = Object.create(null); K.entries.forEach((e) => { K.text[e.id] = Object.values(e.fields).concat((e.custom || []).map((c) => c && c.v), [e.notes, e.name], e.aliases || []).map(str).filter(Boolean).join('。') + (K.gender[e.id] === '女' ? '。女。女性' : K.gender[e.id] === '男' ? '。男。男性' : ''); if (e.type !== 'character') return; const t = str(e.fields.height) || str(((e.custom || []).find((c) => c && /身長/.test(str(c.k))) || {}).v); if (!t) return; const l = lengths(sentence(t, 0, []), K)[0]; const n = toNum((/[0-9０-９〇一二三四五六七八九十百]+/.exec(t) || [''])[0]); const v = l ? l.v : n >= 60 && n <= 300 ? n / 100 : 0; if (v > 0.3) K.tall[e.id] = v; });
      if (Object.keys(K.tall).length > 1) { const it = item(null, 'tall', '身長くらべ', Object.keys(K.tall).map((x) => `${K.name(x)}：${Math.round(K.tall[x] * 100)}cm`).join('・')); put(it, tallFact()); }
      if (K.months.length && K.isek) { const it = item(null, 'months', '月の名前', K.months.join('・')); put(it, oldMonth(K.months)); }
      if (K.st && K.st.kind === 'japan-past' && /江戸|戦国|平安|鎌倉|室町|安土|桃山|奈良|古代|中世|幕末/.test(str(K.st.name) + str(K.rules.world))) put(item(null, 'era', '舞台の時代', str(K.st.name) || '昔の日本'), modernFact());
    }
    return { read, whole, uncleft, exps, onlys, sideStates, condOf };
  };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
