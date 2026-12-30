/*
 * 夢筆 — 照合の、広くきく読み方・その3（人の暮らし・物と場所のようす・時）
 *   1. 物：無くなった部分・涸れた水・だれの形見か　2. 予定：集まる曜日・休みの日に開いている・週に何日
 *   3. 家族：いないきょうだい・だれと暮らすか・独り身・親の仕事・家の商売・「皇帝の弟」・子の有無・留守の親
 *   4. 場所：階・海からの遠さ・地形・門の方角・入れない人・本拠地　5. 見た目：着物と洋服・隠した顔・白髪・天気ごとの機嫌
 *   6. 時：辞めてからの年数・誕生日と季節の行事・転校・月の形　7. できること：出られない所・決してしないこと・縮む命
 *   8. 態度と立場：子どもに優しい・王に仕えない・守る ↔ 狩る　9. 組・学年・人数がいるのに「いない」
 *   10. 飼っているもの・たばこ・ひけない楽器・行ったことのある所・跡取り・だれでも
 */
(function (NS) {
  'use strict';
  NS.CrossMore = function (X) {
    const { memo, all, re, esc, str, RE_NEGAFTER, verbs, sameVerb, likes, NEG, GEN, kins, KCLASS, member } = X;
    const J = NS.JaRead; const W = NS.CrossWords; const { link, isSubj, chunkAt, sameHead, COPULA, toNum, NUM } = J;
    const folk = (c) => !c.ent && c.kind === 'n' && (J.isPerson({ c: c.c, t: '', kind: 'n' }) || /(?:使い|弾き|吹き|担ぎ|飼い|撃ち|乗り|見習い|師|士|者|員|人|女|男|子|客|兵|部下|仲間|団|隊|軍|会|組|族)$/.test(c.c));
    /** 文の主語や、かかる先の名詞が、持ち主ではない人・集まりのとき（「洋服を着た若い女が、絹代の隣に」） */
    const foreign = (S, f, pos) => {
      const i = chunkAt(S.C, pos); const other = (c) => c && c.kind === 'n' && (c.ent ? c.ent !== f.owner && (X.know() || K0).isPerson(c.ent) === (X.know() || K0).isPerson(f.owner) : folk(c));
      let v = i; while (v < S.C.length && !S.C[v].brk && !(S.C[v].kind !== 'n' && link(S.C[v]))) v++; const h = S.C[v]; if (h && h.kind !== 'n' && !h.brk && link(h)) { const z = J.headsFrom(S.C, v).pop(); if (z && z.ent !== f.owner && other(z)) return true; }
      let cut = false; for (let j = i - 1; j >= 0; j--) { const c = S.C[j]; if (c.brk && (c.kind !== 'n' || c.x && !/^(?:、|だけ|など|まで)$/.test(c.x))) cut = true; if (cut && !/^(?:は|も)/.test(c.p)) continue; if (c.kind === 'n' && isSubj(c) && /^(?:は|が|も)/.test(c.p)) { if (c.ent === f.owner) return false; if (other(c)) return true; } } return false;
    };
    let K0 = { isPerson: () => false };
    const mine = (S, f, pos, loose) => { const o = GEN.about(S, f, pos, loose); if (o && /^(?:near|carry)$/.test(o.how) && f.owner && foreign(S, f, pos)) return null; if (o) S.o = o; return o; };
    /** 前にある主語（は・が・も）が、持ち主か */
    const bySubj = (S, f, pos) => { const c = S.C.filter((q) => q.s < pos && isSubj(q) && /^(?:は|が|も)/.test(q.p)).pop(); if (!c || c.ent !== f.owner) return null; S.o = { id: f.owner, how: 'subj', sure: 1 }; return S.o; };
    const has = (S, id) => S.M.some((m) => m.entryId === id) || (S.prons || []).includes(id);
    const held = (S, id) => has(S, id) || (S.carries || []).some((x) => x.id === id && x.sure > 0.5) || !!(S.carry && S.carry.id === id && S.carry.sure > 0.5);
    const near = (S, f, sure) => { S.o = { id: f.owner, how: f.owner ? 'near' : 'world', sure: sure || (f.owner ? 0.7 : 1) }; return S.o; };
    const quiet = (S) => S.unreal || S.past;
    /** いつもとちがう日の話（ふだんの決まりと比べない） */
    const RARE = /今日(?:だけ|ばかり|は)|今夜だけ|珍し|めずらし|久しぶり|ひさしぶり|初めて|はじめて|特別|臨時|例外|たまたま|たまには|めったにない|この日(?:だけ|ばかり)|いつもと(?:違|ちが)|いつもなら|本来|返上|振り?替/;
    const SOMETIME = /正月|(?:の|る|た)(?:あいだ|間)(?:だけ|は|、)|夏休み|冬休み|春休み|休みの|しばらく|週末|お盆|たまに|ときどき|時々|年に一|月に一|だけ(?:は|、)/;
    const LATER = /もう|今は|いまは|今では|いまでは|ことにな|ことにし|始め|はじめ|引っ越|移っ|やめた|辞めた|たい|ほし|前は|ころは|頃は|まで(?:は|、)/;
    const RULE = '決まりを破る場面なら、このままで大丈夫です';
    /** 名前（と、さん・先生）の、すぐあとの言葉 */
    const tails = (S, id) => S.M.filter((m) => m.entryId === id).map((m) => { const e = X.afterName(S.str, m.end - S.base).end; return { m, s: m.start - S.base, e, t: S.str.slice(e) }; });
    /** i 番目の主語の、述語になっている名詞 */
    const NOUNED = /^[りいきみちしえけ](?=だ|です|で(?:あ|、|$)|。|、|$|を(?:し|やって)|として|よ|さ)/;
    const nouned = (c) => { const m = c.kind === 'v' && c.c && NOUNED.exec(c.t + (c.brk || '')); return m && (c.c.length > 1 || /^[占踊]$/.test(c.c)) ? Object.assign({}, c, { kind: 'n', c: c.c + m[0], t: c.t.slice(1), ce: c.ce + 1 }) : c; };
    const predOf = (S, i) => { for (let j = i + 1; j < S.C.length; j++) { const c = nouned(S.C[j]); if (c.kind === 'n' && !c.ent && c.c && (COPULA.test(c.t) || (c.t === '' || c.t === 'で') && (c.brk || j === S.C.length - 1))) return c; if (c.brk === '。' || c.kind === 'v' && !link(c)) return null; } return null; };
    const kindsOf = (w) => { const l = W.locate(w, 0); const x = l.find((q) => q.head) || l[l.length - 1]; return x ? x.ks.map((k) => k.k) : []; };

    // ───── 1. 物 ─────
    const LOST = /破り取|破りと|ちぎ(?:れ|ら)|引きちぎ|欠け(?!ら)|抜け(?:て|落)|取れ(?:て|た|、)|折れ(?:て|た|、)|失われ|失っ|失く|なくな|無くな|切り取|もげ|剥が|剥げ|割れ(?:て|た|、)|破れ|消えて|紛失|(?:が|は|も)な(?:い|く)/;
    const LEFT = /^(?:まで|が|は|も|の)*(?:、)?(?:きれいに|綺麗に|ちゃんと|しっかり|すべて|全部|全て|無事に?|そのまま|きちんと|一枚残らず|一つ残らず|まだ)*(?:、)?(?:残って(?!い?(?:な|ま(?:せ|い)))|残され|残る|そろ(?:って(?!い?な)|い)|揃(?:って(?!い?な)|い)|(?:付|つ)いて(?!い?な)|無傷|欠けるところな|欠けることな|あった|ある(?!の?か)|読める|読めた|書かれて(?!い?な))/;
    const SIDEW = /最初|最後|初め|終わり|左|右|上|下|表|裏|前|後ろ|奥|手前/g;
    const sidesOf = (w) => (w.match(SIDEW) || []).join('');
    const lackFact = (d) => ({
      kind: '無くなった部分', key: 'lack:' + d.part, gate: new RegExp(esc(d.part)),
      judge(S, f, K, out) {
        if (quiet(S) || /写し|複製|別の|もう一|新し|直し|修理|戻って|見つか/.test(S.str)) return;
        S.C.forEach((c, i) => {
          if (c.ent || c.kind !== 'n' || !c.c.endsWith(d.part)) return; let z = i; while (z > 0 && link(S.C[z - 1]) === 'の' && !S.C[z - 1].ent) z--; const w = S.str.slice(S.C[z].s, c.ce); const a = sidesOf(w); if (a && d.side && a !== d.side) return;
          const m = LEFT.exec(S.str.slice(c.ce, c.ce + 22)); if (!m || !mine(S, f, c.s, true)) return; out('bad', S.C[z].s, c.ce + m[0].length);
        });
      },
    });
    const WATER = '井戸|泉|池|湖|川|小川|滝|噴水|水路|堀|沼|水瓶|貯水池|温泉|水場|源泉';
    const DRY = /涸れ|枯れ|干上が|空っぽ|水(?:が|は|も)(?:一滴も)?(?:な[いかく]|出な|湧かな)/; const WET = /水(?:を|が|は|の)?[^、。]{0,6}(?:汲|くみ|くん|飲|すく|あふれ|溢れ|湧|わい|流れ|満ち|満た|張[るっり]|運|浴び|たたえ|湛え|冷た|音|面)|汲み?上げ|くみ上げ|なみなみ|湧き(?:出|続)|せせらぎ|さざ波|溺れ|泳/;
    const dryFact = (d) => ({
      kind: '水', key: 'dry:' + d.w, gate: new RegExp(esc(d.w)),
      judge(S, f, K, out) {
        if (quiet(S) || /かつて|いつか|ふたたび|再び|よみがえ|蘇|雨が降|雨のあと|掘/.test(S.str)) return; const c = S.C.find((q) => (q.ent ? q.ent === f.owner && !d.part : new RegExp(`${esc(d.w)}(?:端|ばた)?$`).test(q.c))); if (!c || !mine(S, f, c.s, true)) return; const t = S.str.slice(c.ce);
        const wet = WET.exec(t); const dry = DRY.exec(t); if (dry) out(d.dry ? 'same' : 'bad', c.s, c.ce + dry.index + dry[0].length); else if (wet && d.dry && !NEG.test(t.slice(wet.index, wet.index + wet[0].length + 6))) out('bad', c.s, c.ce + wet.index + wet[0].length);
      },
    });
    /** 「冬は湖が凍る」（里の設定）を、その湖のこととしても見る */
    const NATURE = /^(?:湖|川|山|森|池|滝|海|谷|沼|島|泉|浜|原|峠|洞窟|温泉)$/;
    const stateFact = (d) => ({
      kind: 'ようす', key: 'state:' + d.v, gate: re(esc(d.v), ''),
      judge(S, f, K, out) { if (quiet(S) || !has(S, f.owner)) return; verbs(S).forEach((h) => { if (!sameVerb(d.v, h.v) || h.cond || !mine(S, f, h.vs, true)) return; if (!h.neg) { out('same', h.s, h.e); return; } if (h.past || /今年|まだ|もう|今日|今朝|今夜/.test(S.str)) return; { const x = /[春夏秋冬]/.exec(S.str); if (x && d.sea && x[0] !== d.sea) return; } out(/でも|決して|けっして|一度も|年中|いつも|絶対/.test(S.str) ? 'bad' : 'maybe', h.s, h.e); }); },
    });
    /** 「櫛を光にかざした。鼈甲が飴色に透けている」：前の文の物の、材料 */
    const MATK = /^(?:材料|木|宝石|金属)$/; const mats = (w) => { const l = W.locate(w, 0); const x = l.find((q) => q.head); return x && x.ks.some((k) => MATK.test(k.k)) ? x : null; };
    const matFact = (d) => ({
      kind: '材料', key: 'mat', gate: /透け|光|輝|艶|つや|きらめ|ひかり|手触り|肌触り|木目|ひんやり|冷た|重[みい]/, soft: true,
      judge(S, f, K, out) { if (quiet(S) || S.M.some((m) => m.entryId) || !held(S, f.owner)) return; const c = S.C[0]; if (!c || c.kind !== 'n' || !/^(?:が|は|の)/.test(c.p) || !mats(c.c)) return; const r = d.ws.map((w) => W.fit(c.c, w)); if (r.includes('same') || !r.includes('other')) return; near(S, f); out('maybe', c.s, c.ce); },
    });
    /** だれが遺した・書いた・作った物か（祖父の形見 ↔ 父が使っていたもの） */
    const REL = [['遺', /^(?:の(?:[^、。のはが]{1,4}の)?(?:形見|遺品|持ち物|愛用)|が(?:[^。]{0,14}?)(?:遺し|残し|使っ|愛用し|持っ|身につけ|大切にし|かぶっ|着)[てた])/], ['書', /^(?:の(?:[^、。のはが]{1,4}の)?(?:日記|手記|手帳|日誌|手紙|直筆|筆跡)|が(?:[^。]{0,12}?)(?:書い|綴っ|記し|したため|つけ)[てた])/], ['作', /^(?:の(?:作(?!業|戦|法)|手製|手作り|手になる)|が(?:[^。]{0,12}?)(?:作っ|彫っ|編ん|鍛え|打っ|縫っ|描い|刻ん|こしらえ)[てただ])/], ['贈', /^(?:(?:から|に)(?:[^、。]{0,8}?)?(?:もらっ|贈られ|譲られ|譲り受け|受け継|引き継|授か)|が(?:[^。]{0,12}?)(?:くれ|贈っ|譲っ|授け|持たせ)[てた]|からの(?:贈り物|贈物|プレゼント))/]];
    const KIN2 = '曾祖父|曾祖母|祖父|祖母|おじいさん|おばあさん|父親?|母親?|兄|姉|弟|妹|夫|妻|息子|娘|叔父|叔母|伯父|伯母|師匠|師|恋人|婚約者|親友|友人';
    const kinName = (w) => (/^おじいさん$/.test(w) ? '祖父' : /^おばあさん$/.test(w) ? '祖母' : w.replace(/^([父母])親$/, '$1').replace(/^伯/, '叔').replace(/^師匠$/, '師'));
    const whose = (S) => memo(S, 'whose', () => all(re(`(?<![一-龠])(${KIN2})(?:さん)?(?=の|が|から|に)`), S.str).map((m) => { const e = m.index + m[0].length; const t = S.str.slice(e); const r = REL.find((x) => x[1].test(t)); if (!r) return null; const c = S.C[chunkAt(S.C, m.index)]; const p = c && S.C[c.i - 1]; return { kin: kinName(m[1]), rel: r[0], s: m.index, e: e + r[1].exec(t)[0].length, who: p && p.ent && link(p) === 'の' ? p.ent : null, tail: t }; }).filter(Boolean));
    const whoseFact = (d) => ({
      kind: 'だれのもの', key: 'whose:' + d.rel, gate: re(KIN2, ''),
      judge(S, f, K, out) {
        if (S.unreal || !held(S, f.owner)) return; const l = whose(S).filter((x) => (x.rel === d.rel || /^[遺贈]$/.test(x.rel) && /^[遺贈]$/.test(d.rel)) && !(x.who && d.who && x.who !== d.who)); if (!l.length) return; if (l.some((x) => x.kin === d.kin)) { near(S, f); out('same', l[0].s, l[0].e); return; }
        if (S.C.some((c) => c.ent && c.ent !== f.owner && !K.isPerson(c.ent))) return; const x = l[0]; if (!S.C.some((c) => c.ent === f.owner && (isSubj(c) || /^を/.test(c.p) || link(c) === '' && COPULA.test(c.t)))) return; S.o = { id: f.owner, how: 'subj', sure: 1 }; out(x.rel === d.rel ? 'bad' : 'maybe', x.s, x.e, `設定では、${d.kin}のものです`);
      },
    });

    // ───── 2. 予定 ─────
    const GATHER = /集ま|集い|開か|開催|活動|会合|例会|行わ|催さ|練習|稽古|定例|寄り合|合奏|会議/; const OPEN = /集ま|集い|開[いか]|開け|開催|活動|営業|練習|稽古|合奏|授業|働|勤|店番|商い|客|音を(?:出|鳴ら|響)|走り|汗を|励|打ち込/;
    const wds = (s) => all(/([月火水木金土日])曜/g, s).map((m) => ({ d: m[1], s: m.index, e: m.index + m[0].length + (/^日/.test(s.slice(m.index + 2)) ? 1 : 0) }));
    const cyc = (s) => (/毎週|週に?一/.test(s) ? '週' : /隔週|一週おき/.test(s) ? '隔週' : /毎月|月に一|第[一二三四五1-5１-５]/.test(s) ? '月' : '');
    const meetDay = (d) => ({
      kind: '集まる日', key: 'meetday', gate: /曜|毎週|隔週|毎月/,
      judge(S, f, K, out) {
        if (quiet(S) || !held(S, f.owner) || !GATHER.test(S.str) || /休み|臨時|今週|来週|今月|来月|次の|ことにな|変わ|変え/.test(S.str)) return; const l = wds(S.str); const c = cyc(S.str); if (!c && !/いつも|決まって|きまって/.test(S.str)) return; near(S, f, 0.8);
        if (l.length) { l.forEach((x) => { const ok = d.days.includes(x.d); if (ok && c && d.cyc && c !== d.cyc) { const m = /毎週|隔週|毎月|第[一二三四五1-5１-５]/.exec(S.str); out('bad', m.index, x.e); } else out(ok ? 'same' : 'bad', x.s, x.e); }); return; }
        if (c && d.cyc && c !== d.cyc) { const m = /毎週|隔週|毎月/.exec(S.str); if (m) out('bad', m.index, m.index + m[0].length); }
      },
    });
    const restDay = (days) => ({
      kind: '休みの日', key: 'restopen', gate: /曜|毎日|休みな|無休|一日も/,
      judge(S, f, K, out) {
        { const n = /休みなく|休みな[くし]で?|年中無休|一日も休ま(?:ず|な)|毎日/.exec(S.str); if (n && !quiet(S) && has(S, f.owner) && !RARE.test(S.str) && OPEN.test(S.str) && !/以外|のほか|を除|夏休み|今週|このところ|この(?:一|二|三)/.test(S.str)) { near(S, f, 0.8); out(/毎日/.test(n[0]) && !/休みな/.test(S.str) ? 'maybe' : 'bad', n.index, n.index + n[0].length); return; } }
        if (quiet(S) || !held(S, f.owner) || /休|閉|定休|今日|この日|臨時|特別|珍し|めずらし|自主|大会|本番|前日|返上|誰もいな|来ていな|開いていな|開かな/.test(S.str) || NEG.test(S.str)) return; const m = OPEN.exec(S.str); if (!m) return; const l = wds(S.str).filter((x) => days.includes(x.d) && x.s < m.index + m[0].length); if (!l.length) return;
        near(S, f, 0.8); out(/いつも|毎週|決まって|ふだんどおり|普段どおり/.test(S.str) ? 'bad' : 'maybe', l[0].s, m.index + m[0].length);
      },
    });
    const TOPIC = [['働', /アルバイト|バイト|仕事|勤務|出勤|働|勤め|店番|パート|シフト/], ['稽古', /稽古|練習|部活|道場|レッスン|訓練/], ['病院', /通院|病院|診療|リハビリ/], ['塾', /塾|予備校|習い事/], ['学校', /登校|授業|講義|通学/], ['酒', /酒|晩酌/], ['市', /市場|市が立|朝市|市を/], ['風呂', /風呂|銭湯|入浴/]];
    const topicOf = (s) => { const t = TOPIC.find((x) => x[1].test(s)); return t ? t[0] : ''; };
    const RE_PERWEEK = re(`(?:週に?|一週間に)(?:、)?(${NUM})(?:日|回|度)`, ''); const DAILY = /毎日|連日|一日も(?:欠か|休ま)|休みなく|休み(?:が|も)(?:一日も)?(?:な[いく]|取れな)|休む(?:日|暇)(?:が|も|さえ)な|月曜から(?:日曜|土曜)まで|毎晩|毎朝|日曜も休まず|年中無休/;
    const weekFact = (d) => ({
      kind: '暮らし', key: 'perweek:' + d.t, gate: DAILY,
      judge(S, f, K, out) { if (quiet(S) || RARE.test(S.str) || /夏休み|冬休み|春休み|連休|今週|このところ|ここ(?:数日|しばらく)/.test(S.str) || !TOPIC.find((x) => x[0] === d.t)[1].test(S.str)) return; const m = DAILY.exec(S.str); if (mine(S, f, m.index, true)) out('bad', m.index, m.index + m[0].length); },
    });

    // ───── 3. 家族 ─────
    /** 兄がいるのに「男のきょうだいはいない」 */
    const noSib = (w) => { const man = /[兄弟]/.test(w); const r = new RegExp(`(?:一人っ子|ひとりっ子|独りっ子|一人っこ)(?!じゃな|ではな|でな|の(?:友|よう)|みたい|に(?:見|思|間違))|(?:きょうだい|兄弟姉妹|兄弟も姉妹も${man ? '|兄弟' : '|姉妹'})(?:は|が|も|なんて|など|というもの)(?:が|は)?(?:、)?(?:一人も|ひとりも|誰も)?(?:、)?い(?:な[いかく]|ませ|ねえ)|${man ? '男' : '女'}(?:の)?(?:きょうだい|兄弟|姉妹)(?:は|が|も|なんて|など)?(?:、)?(?:一人も|ひとりも|誰も)?(?:、)?い(?:な[いかく]|ませ)|(?<![一-龠])${w}(?:さん)?(?:も(?:兄|弟|姉|妹)(?:さん)?)*(?:は|が|も|なんて|など)(?:、)?(?:一人も|ひとりも|最初から|そもそも)?(?:、)?い(?:な[いか](?!く)|ませ)|(?:きょうだい|兄弟)(?:は|も)、?${man ? '姉|きょうだいは、?妹|兄弟は、?妹' : '兄|きょうだいは、?弟|兄弟は、?弟'}(?:だけ|しか|ひとり|一人)`); return {
      kind: 'きょうだい', key: 'nosib', gate: /いな|いませ|いねえ|だけ|しか|ひとり|一人|独り/,
      judge(S, f, K, out) { if (S.unreal || /死|亡|今は|いまは|ここに|この場|家に|まだ帰/.test(S.str)) return; const m = r.exec(S.str); if (m && mine(S, f, m.index, true)) out('bad', m.index, m.index + m[0].length); },
    }; };
    const KW = '両親|父親?|母親?|家族|祖父母?|祖母|兄|姉|弟|妹|妻|夫|息子|娘|子ども|子供|恋人|友人|友だち|友達|仲間|叔父|叔母|伯父|伯母|師匠|同僚';
    const TOGETHER = re(`(?:${KW})(?:たち|さん)?(?:と|のもとで|の家で)(?:、)?(?:一緒に|いっしょに|ともに|共に|(?:二|三|四|五|六)人で|仲良く)?(?:、)?[^、。]{0,14}?(?:暮ら(?!せな)|住[んみむ]|同居|生活)|同居して|実家(?:で|に)(?:[^、。]{0,6})?(?:暮ら|住[んみむ])|実家暮らし|(?:二|三|四|五|六|七|八|九|十)人(?:暮らし|で(?:[^、。]{0,6})?(?:暮ら|住[んみむ]))`, '');
    const ALONE = /(?:一人|ひとり|独り)暮らし|(?:一人|ひとり|独り)(?:きり|ぼっち)?で(?:、)?(?:[^、。]{0,8})?(?:暮ら|住[んみむ])/;
    const liveFact = (alone) => ({
      kind: '暮らし', key: 'livewith', gate: alone ? TOGETHER : ALONE,
      judge(S, f, K, out) { if (quiet(S) || LATER.test(S.str) || SOMETIME.test(S.str)) return; const m = (alone ? TOGETHER : ALONE).exec(S.str); if (/な(?:い|か)|ません/.test(S.str.slice(m.index + m[0].length, m.index + m[0].length + 8)) || !mine(S, f, m.index, true)) return; out('bad', m.index, m.index + m[0].length); },
    });
    /** 独り身なのに「奥さん」、指輪をしているのに「未婚」 */
    const SPOUSE = /^の(?:若い|美しい|優しい|自慢の|愛する)?(?:奥さん|奥様|奥さま|奥方|旦那さん|旦那様|ご主人|御主人|かみさん|女房|細君|新妻|愛妻|妻子|妻(?![一-龠])|夫(?![一-龠])|亭主|結婚指輪)|^(?:が|は|も)[^。]{0,16}?(?:結婚指輪|妻子|新婚|妻の待つ|奥さんと|奥さんが|奥さんに)/;
    const ENDED = /元(?:の)?(?:妻|夫|奥さん|旦那)|別れ|離婚|亡|死|もし|いな[いか]|候補|役|なんて|ほし|欲し|募集|探し|もら(?:う|え|お|い)|迎え|みたい|のよう|気取|そっちのけ|はめて(?:い)?な|見合い/;
    const SINGLE = /未婚|独身|独り身|ひとり身|一人身|独り者|ひとり者|結婚(?:は)?して(?:は)?いな|結婚したことがな|嫁(?:の来手|をもらった|が来た)(?:こと)?(?:が|も)な/;
    const MARRY = /結婚し(?:た(?!い|こと|ら|のか|がる)|て(?:いる|いた|い(?:て|ます))|ました)|所帯を持(?:っ|ち)|籍を入れ(?:た|て)|嫁(?:さん)?を(?:もらっ|迎え)|妻帯|(?:妻|奥さん)を(?:もらっ|迎え(?:た|て))|新婚/;
    const singleFact = (d) => ({
      kind: '結婚相手', key: 'single', gate: d.single ? /奥|旦那|主人|かみさん|女房|細君|妻|夫|亭主|指輪|婚|所帯|籍|嫁/ : SINGLE,
      judge(S, f, K, out) {
        if (quiet(S)) return; if (!d.single) { const m = SINGLE.exec(S.str); if (!m || RE_NEGAFTER.test(S.str.slice(m.index + m[0].length)) || !mine(S, f, m.index, true)) return; out(d.kids ? 'maybe' : 'bad', m.index, m.index + m[0].length); return; }
        { const m = MARRY.exec(S.str); if (m && !/元(?:の)?(?:妻|夫)|別れ|離婚|もし|しろ|しな[いさ]|式|噂|相手|友|同僚|妹|姉|兄|弟|娘|息子|教え子/.test(S.str) && !NEG.test(S.str.slice(m.index + m[0].length, m.index + m[0].length + 5)) && mine(S, f, m.index, true)) { out(/去年|昨年|おととし|年前|昔|むかし|若いころ|とうに|とっくに|(?:て|で)から/.test(S.str) ? 'bad' : 'maybe', m.index, m.index + m[0].length); return; } }
        if (ENDED.test(S.str)) return; tails(S, f.owner).forEach((x) => { const m = SPOUSE.exec(x.t); if (!m) return; S.o = { id: f.owner, how: 'pos', sure: 1 }; out('bad', x.e + 1, x.e + m[0].length); });
      },
    });
    /** 親の仕事・家の商売 */
    const TRADE = /[ぁ-んァ-ヴー一-龠]{1,8}?(?:屋|店|宿|旅館|農家|商家|武家|公家|農園|牧場|道場|酒場|食堂|工房|医院|病院|寺|神社|教会|工場|漁師|百姓|地主|網元|名主|庄屋|貴族|騎士|役人|商人|職人|大工|医者|教師|学者|鍛冶)/;
    const KIDW = '一人娘|一人息子|娘|息子|長男|次男|三男|長女|次女|三女|末っ子|跡取り|跡継ぎ|子(?!供?たち|ども)|倅|せがれ|生まれ|出(?=。|で|だ|、|$)';
    const RE_HOME = re(`(?:^|[、。のはが])(${TRADE.source})の(?:${KIDW})|(?:実家|(?<!(?:隣|向かい|近所|裏|よそ|親戚|友人|親友|相手|別)の)家|家業|生家|うち|わが家|我が家|俺ん家|俺んち|おれんち|僕んち|私んち)(?:は|が|って|も)?(?:、)?(?:[^、。はがを]{1,8}(?:の|で))?(?:小さな|古い|老舗の)?(${TRADE.source})(?=だ|で|な(?:の|ん)|よ|さ|。|、|$|を(?:営|して|やって))`, '');
    const TITLE = /(?:屋|師|官|員|士|手|工|匠|職|商|長|番|係|左官|教授|先生|料理人|商人|職人|役人|軍人|町人|番人|案内人|管理人|支配人|仲買人|音楽家|画家|作家|政治家|芸術家|建築家|農夫|漁夫|坑夫|水夫|牧童|船乗り|羊飼い|牛飼い|絵描き|物書き|占い|踊り子|使い|弾き|売り|語り)$/; const NOTJOB = /(?:部屋|小屋|平屋|母屋|長屋|離れ家|相手|若手|右手|左手|両手|片手|上手|下手|苦手|勝手|全員|満員|会員|身長|成長|特長|特番|順番|関係)$/;
    const jobKinds = (w) => kindsOf(w).filter((k) => /^(?:仕事|店|身内)$/.test(k)); const isJob = (w) => !!w && !NOTJOB.test(w) && (jobKinds(w).length > 0 || TRADE.test(w) || TITLE.test(w));
    /** 「教師をしている」「船乗りとして働く」「料理人よ」 */
    const WORKT = /^を(?:、)?(?:して|やって|つとめて|務めて|勤めて|営んで|生業|なりわい|しながら)|^として(?:、)?[^、。]{0,8}?(?:働|勤|仕え|雇|腕を)|^(?:よ|さ|ね|なの|なん(?:だ|で|です)|だよ|だし|じゃ|や(?:ね|で)?)(?:。|、|」|$|よ|ね|さ|し)/;
    const jobOf = (S, i) => { const p = predOf(S, i); if (p && isJob(p.c)) return p; for (let j = i + 1; j < S.C.length; j++) { const c = nouned(S.C[j]); if (c.kind === 'n' && !c.ent && WORKT.test(S.str.slice(c.ce)) && isJob(c.c)) return c; if (c.brk === '。') break; } return p; };
    const jobFact = (d) => ({
      kind: d.who === '家' ? '家の仕事' : d.who + 'の仕事', key: 'parentjob:' + d.who, gate: d.who === '家' ? /家|父|親|娘|息子|生まれ|跡|うち|俺ん|おれん|僕ん|私ん/ : re(`${d.who}|親`, ''),
      judge(S, f, K, out) {
        if (S.unreal || /今は|いまは|もとは|元は|前は|代わり|継|転職|辞め|やめて/.test(S.str)) return; const cmp = (w, a, b) => { if (!isJob(w)) return; const r = sameHead(w, d.w) ? 'same' : W.fit(w, d.w); if (r === 'same') out('same', a, b); else if (r === 'other') out('bad', a, b, `設定では「${d.w}」です`); else if (!w.includes(d.w) && !d.w.includes(w)) out('maybe', a, b, `設定では「${d.w}」です`); };
        kins(S, K).forEach((k) => { const ok = d.who === '家' ? /^(?:父|両親)$/.test(k.kin) : k.kin === d.who; if (!ok || k.id !== f.owner || !/^(?:さん)?(?:は|が|も)/.test(k.p)) return; const q = jobOf(S, k.i); if (!q || RE_NEGAFTER.test(q.t)) return; S.o = k.o; cmp(q.c, q.s, q.ce); });
        if (d.who !== '家' && d.who !== '父' && d.who !== '両親') return; const m = RE_HOME.exec(S.str); if (!m) return; const w = m[1] || m[2]; const s = m.index + m[0].indexOf(w); if (!mine(S, f, m[1] ? s : m.index, true)) return; if (m[1]) { const c = S.C[chunkAt(S.C, s)]; if (S.C.slice(0, c ? c.i : 0).some((q) => q.ent && q.ent !== f.owner && link(q))) return; } cmp(w.replace(/^.*の/, ''), s, s + w.length);
      },
    });
    /** 「皇帝の弟」 */
    const HEADP = /(?:帝|王|女王|公|侯|伯|領主|将軍|社長|村長|市長|町長|大臣|長老|族長|教皇|総長|首相|当主|城主|家元|組長|会長|院長|校長|団長|師範|大名|関白|太守)$/;
    const RE_TK = re(`([一-龠ァ-ヴー]{1,8})の(?:実の|ただ一人の|たった一人の|一番下の|いちばん下の|末の|異母)?(兄|弟|姉|妹|息子|娘|長男|次男|三男|長女|次女|三女|甥|姪|孫|従兄|従弟|従妹|従姉|妻|夫|母|父|叔父|叔母)(?![一-龠])`);
    const kinGroup = (w) => (/^(?:息子|長男|次男|三男)$/.test(w) ? '息子' : /^(?:娘|長女|次女|三女)$/.test(w) ? '娘' : w);
    const titleKins = (s) => all(RE_TK, s).filter((m) => HEADP.test(m[1])).map((m) => ({ h: m[1], k: kinGroup(m[2]), w: m[2], s: m.index, e: m.index + m[0].length }));
    const titleFact = (d) => ({
      kind: '家族', key: 'titlekin:' + d.h, gate: new RegExp(esc(d.h.slice(-1))),
      judge(S, f, K, out) {
        if (S.unreal || /先(?:代|の)|前の|亡き|元の/.test(S.str)) return;
        titleKins(S.str).forEach((x) => { if (!sameHead(x.h, d.h) || RE_NEGAFTER.test(S.str.slice(x.e))) return; const t = S.str.slice(x.e); if (!(/^(?:として|だ|で(?:あ|す|、|。|$)|に(?:生まれ|あた)|。|$|、|なの)/.test(t) || /^(?:の|である|で、?)?$/.test(t.slice(0, (S.M.find((m) => m.start - S.base >= x.e) || { start: S.base + x.e + 99 }).start - S.base - x.e)))) return; if (!mine(S, f, x.e - 1, true) && !bySubj(S, f, x.s)) return; out(x.k === d.k ? 'same' : 'bad', x.s, x.e); });
      },
    });
    /** 子がいるのに「子がない」 */
    const NOKID = /(?<![一-龠])子(?:ども|供)?(?:が|は|に|も|を|の|すら|さえ|には|にも)(?:、)?(?:まだ|一人も|ひとりも|ついに|とうとう|とうに)?(?:、)?(?:な(?:い|く|か)|い(?:な[いかく]|ませ)|恵まれ(?:な|ず|ぬ|て(?:は)?い?な)|授か(?:ら|れな|って(?:は)?い?な)|持た(?:な|ず)|おらず|でき(?:な|ず))|子宝に(?:は)?恵まれ(?:な|ず)|子なし/;
    const kidFact = () => ({
      kind: '子ども', key: 'haskid', gate: /子/,
      judge(S, f, K, out) { if (quiet(S) || /ここに|この場|家に|当時/.test(S.str)) return; const m = NOKID.exec(S.str); if (m && mine(S, f, m.index, true)) out('bad', m.index, m.index + m[0].length); },
    });
    /** 単身赴任の父が、毎晩帰ってくる */
    const AWAY = /単身赴任|海外赴任|海外に(?:いる|住)|出稼ぎ|入院(?:中|し)|別居|家を出(?:て|た)|行方(?:不明|知れ|が分から|がわから)|失踪|蒸発|服役|獄中|出征|旅に出(?:て|た)|離れて暮ら|遠く(?:で|に)(?:暮|住)/; const DAILYHOME = /(?:毎[晩日朝夕週]|いつも|必ず|きまって|決まって)[^。]{0,22}?(?:帰(?!って?こな|らな)|食|作|起|送|座|待|叱|顔を|話|歩|くれ(?:る|て|た)|一緒|いっしょ|並んで|手伝|遊)|一緒に暮ら|いっしょに暮ら|同じ家で/;
    const awayFact = (d) => ({
      kind: d.kin + 'のこと', key: 'away:' + d.kin, gate: DAILYHOME,
      judge(S, f, K, out) { if (quiet(S) || /電話|手紙|メール|画面|写真|夢/.test(S.str) || LATER.test(S.str)) return; const k = kins(S, K).find((x) => x.kin === d.kin && x.id === f.owner); if (!k) return; const m = DAILYHOME.exec(S.str); if (m.index + m[0].length < k.s) return; S.o = k.o; out('bad', Math.min(k.s, m.index), m.index + m[0].length); },
    });
    /** 孤児の、いま生きている親 */
    const orphanLive = () => ({
      kind: '生い立ち', key: 'orphan', gate: /父|母|親|家族/,
      judge(S, f, K, out) { { const m = /(?:実の|本当の|生みの|産みの)(?:父|母|両親|親|家族)[^、。]{0,3}(?:の手で|に|のもとで|の家で|と)(?:、)?[^、。]{0,6}?(?:育て|育っ|育ち|暮ら)/.exec(S.str); if (m && !S.unreal && !/たい|なら|たら|いな|知らな/.test(S.str) && mine(S, f, m.index, true)) { out('bad', m.index, m.index + m[0].length); return; } }
        if (quiet(S) || /育ての|養|義理|拾|捨て|代わり|かわり|のよう|みたい|墓|形見|写真|思い出|面影|顔も知ら|知らな|記憶|声が|夢|いな[いかく]|会ったこと|探|捜|もし|亡|死/.test(S.str)) return; kins(S, K).forEach((k) => { if (!/^[父母]$/.test(k.kin) || k.id !== f.owner || k.named || !/^(?:さん)?(?:は|が|も|に|と)/.test(k.p)) return; if (!/(?:て(?:い)?る|で(?:い)?る|[うくぐすつぬぶむる])(?:。|」|$)/.test(S.str)) return; S.o = k.o; out('bad', k.s, k.e); }); },
    });

    // ───── 4. 場所 ─────
    const RE_FLOOR = /(地下)?([一二三四五六七八九十]{1,3}|[0-9０-９]{1,2}|最上)階(?!建|分|級|以上|以下|から|まで|ごと|層)/g; const floors = (s) => all(RE_FLOOR, s).map((m) => ({ n: (m[1] ? '地下' : '') + (m[2] === '最上' ? '最上' : toNum(m[2])), s: m.index, e: m.index + m[0].length }));
    const GENROOM = /^(?:部屋|教室|トイレ|便所|廊下|階段|窓|個室|客室|寝室|会議室|物置|倉庫|空き?部屋|踊り場|ベランダ|自室|家|店|ビル|建物|館|校舎|アパート|マンション)$/;
    const floorFact = (d) => ({
      kind: '階', key: d.room ? 'floor:' + d.room : 'floor', gate: /階/,
      judge(S, f, K, out) {
        if (quiet(S)) return; const w = d.room; floors(S.str).forEach((x) => { const t = S.str.slice(x.e); let hit = false;
          if (w) hit = new RegExp(`^(?:の|にある|の(?:端|奥|隅|突き当たり)(?:の|にある))(?:[^、。のはがを]{0,4})?${esc(w)}`).test(t) || new RegExp(`${esc(w)}(?:は|が|も)(?:、)?(?:[^、。]{0,8}?の)?$|${esc(w)}(?:の|が)(?:ある|入っている|入った)(?:、)?$`).test(S.str.slice(0, x.s));
          else { const c = S.C.find((q) => q.ent === f.owner); if (!c) return; hit = c.i < chunkAt(S.C, x.s) && /^(?:は|が|も)/.test(c.p) && /^(?:に(?:ある|あり|あっ|入って|入る|構え)|だ|で(?:あ|す)|。|$|の(?:一室|一角|奥|角|突き当たり|端)に)/.test(t) || c.s >= x.e && /^(?:の|にある|の(?:奥|端|角)(?:の|にある))$/.test(S.str.slice(x.e, c.s)); }
          if (!hit) return; S.o = { id: f.owner, how: f.owner ? 'subj' : 'world', sure: 1 }; out(String(x.n) === String(d.n) ? 'same' : 'bad', x.s, x.e); });
      },
    });
    const SEA_Y = /海(?:の|が|を)(?:よく|近くに)?見(?:え|渡|下ろ|晴らせ)|海が(?:、)?(?:[^、。]{0,6}?)(?:開け|広が|迫)|海を(?:望|臨)|海に(?:面|臨|突き出)|海沿い|海辺|海岸|岬|港町|波の音が|潮(?:の香|風)/; const SEA_N = /海から(?:[^、。]{0,4})?(?:遠|離れ)|内陸|山あい|山間|山奥|山に囲まれ|海(?:の|が|は)(?:な[いか]|見えな)/;
    const seaView = (y) => ({
      kind: '海', key: 'sea', gate: y ? SEA_N : SEA_Y,
      judge(S, f, K, out) { if (quiet(S)) return; const m = (y ? SEA_N : SEA_Y).exec(S.str); if (NEG.test(S.str.slice(m.index + m[0].length, m.index + m[0].length + 5)) && !/な/.test(m[0]) || !mine(S, f, m.index)) return; out('bad', m.index, m.index + m[0].length); },
    });
    /** 建っている所の形 */
    const LAND = [['高い所', '断崖|絶壁|崖|岩山|山頂|山の上|頂上|丘の上|丘|高台|尾根|峰'], ['平らな所', '平原|平野|草原|野原|平地|低地|田園'], ['低い所', '谷底|谷間|谷あい|渓谷|窪地|盆地'], ['地下', '地下|地底|洞窟の中|洞窟|地中'], ['森の中', '森|林|樹海|密林'], ['町の中', '町なか|街なか|繁華街|大通り|駅前|商店街|目抜き通り|町の真ん中|街の真ん中'], ['砂漠', '砂漠|砂丘'], ['水の上', '湖の上|湖上|海の上|海上|水上|湖の中|小島|孤島|離れ小島']];
    const LANDNG = { 高い所: ['平らな所', '低い所', '地下'], 平らな所: ['高い所', '地下', '森の中'], 低い所: ['高い所'], 地下: ['高い所', '平らな所', '水の上'], 森の中: ['町の中', '砂漠', '平らな所', '水の上'], 町の中: ['森の中', '砂漠', '水の上', '低い所'], 砂漠: ['森の中', '水の上', '町の中'], 水の上: ['砂漠', '町の中', '森の中', '地下'] };
    const LANDMAY = { 高い所: ['町の中', '森の中', '水の上'], 町の中: ['高い所'], 平らな所: ['町の中', '水の上'], 低い所: ['平らな所', '水の上'], 森の中: ['高い所', '低い所'] };
    const RE_LAND = re(`(?<![一-龠])(?:[^、。はがを]{0,6}?)(${LAND.map((x) => x[1]).join('|')})(の(?:下|麓|ふもと|裾|手前|向こう|近く|そば|外れ))?(?:の(?:上|端|縁|ふち|際|真ん中|まんなか|中央|中|ただ中|奥|奥深く|一角|途中|斜面))?に(?:は)?(?:、)?(?:[^、。]{0,6}?)(?:ある|あり|あった|建[つちっ]|立[つちっ]|そび|築|位置|たたず|佇|ぽつん|広が|構え|埋も|隠れ)`, '');
    const landOf = (s) => { const m = RE_LAND.exec(s); if (!m || /近く|そば|手前|向こう|外れ/.test(m[2] || '')) return null; const g = LAND.find((x) => new RegExp(`^(?:${x[1]})$`).test(m[1])); if (!g) return null; if (m[2]) return g[0] === '高い所' ? { g: '低い所', s: m.index, e: m.index + m[0].length } : null; return { g: g[0], s: m.index, e: m.index + m[0].length }; };
    const landFact = (d) => ({
      kind: '地形', key: 'lay', gate: re(LAND.map((x) => x[1]).join('|'), ''),
      judge(S, f, K, out) {
        if (quiet(S)) return; const c = S.C.find((q) => q.ent === f.owner); if (!c) return; let l = null;
        { const m = new RegExp(`(?<![一-龠])(${LAND.map((x) => x[1]).join('|')})(?:の(?:上|中|奥|端|縁|ふち))?(?:の|に(?:ある|建つ|建った|立つ|そびえる|浮かぶ|眠る))$`).exec(S.str.slice(0, c.s)); if (m) { const g = LAND.find((x) => new RegExp(`^(?:${x[1]})$`).test(m[1])); l = g && { g: g[0], s: m.index, e: m.index + m[1].length }; } }
        if (!l && /^(?:は|が|も)/.test(c.p)) { l = landOf(S.str); if (l && l.s + 1 < c.s) l = null; if (!l) { const t = S.str.slice(c.ce); const m = new RegExp(`(?<![一-龠])(${LAND.map((x) => x[1]).join('|')})(の(?:下|麓|ふもと|裾))?(?:の|、|に囲まれ)[^。はが]{0,16}?(?:に|で)(?:、)?(?:建[つちっ]|立[つちっ]|ある|あり|あった|そび|たたず|佇|位置)`).exec(t); if (m && !m[2] && !/から|より|見下ろ|見渡|見え|近|そば|手前|向こう|外れ|離れ/.test(m[0])) { const g = LAND.find((x) => new RegExp(`^(?:${x[1]})$`).test(m[1])); l = g && { g: g[0], s: c.ce + m.index, e: c.ce + m.index + m[1].length }; } } }
        if (!l) return; S.o = { id: f.owner, how: 'subj', sure: 1 }; if (l.g === d.g) out('same', l.s, l.e); else if ((LANDNG[d.g] || []).includes(l.g)) out('bad', l.s, l.e); else if ((LANDMAY[d.g] || []).includes(l.g)) out('maybe', l.s, l.e); },
    });
    /** 「門は南に一つだけ」↔「北の門」 */
    const GATE = '正門|裏門|門|玄関|入り口|入口|出口|出入り口|橋|階段|窓|扉|祭壇|台所|井戸|蔵|鐘楼|塔'; const DIR = '北東|北西|南東|南西|東|西|南|北';
    const RE_GD = re(`(${DIR})(?:側|向き)?(?:の|にある|に開いた)(?:[^、。のはがを]{0,4}の)?(${GATE})(?![一-龠])|(?<![一-龠])(${GATE})(?:は|が)(?:、)?(?:[^、。はが]{0,6}の)?(${DIR})(?:側|向き)?(?:に|だ|の(?:端|隅|方)|。|、|$)|(${DIR})(門)(?![前番下])|(${DIR})に(?:は)?(?:、)?(?:[^、。はが]{0,5}?)(${GATE})(?:が|は|も)(?:、)?(?:ある|あり|あっ|開|立|設|一つ)`); const gates = (s) => all(RE_GD, s).map((m) => ({ d: m[1] || m[4] || m[5] || m[7], p: m[2] || m[3] || m[6] || m[8], s: m.index, e: m.index + m[0].length }));
    const gateFact = (d) => ({
      kind: d.p + 'の方角', key: 'gate:' + d.p, gate: new RegExp(d.p),
      judge(S, f, K, out) { if (quiet(S)) return; gates(S.str).forEach((x) => { if (x.p !== d.p || !(mine(S, f, x.s, true))) return; if (S.C.some((c) => c.ent && c.ent !== f.owner && K.type(c.ent) === 'place' && c.s < x.e && c.e >= x.s - 1)) return; out(x.d === d.d ? 'same' : d.only ? 'bad' : 'maybe', x.s, x.e); }); },
    });
    /** 男は入れない所にいる「男たち」 */
    const BANW = { 男: '男|男性|少年|青年|若い男|大男', 女: '女|女性|少女|婦人|娘', 子ども: '子ども|子供|幼子|少年|少女', よそ者: 'よそ者|余所者|旅人|異国の者|行商人|観光客', 平民: '平民|農民|町人|庶民', 人間: '人間' };
    const RE_BAN = /(男|女|子ども|子供|よそ者|余所者|平民|人間)(?:性|の人)?(?:は|が|の)(?:、)?(?:[^、。]{0,6}?)(?:入れな|立ち入れな|入ることができ(?:な|ず)|入ることは(?:でき|許され)|立ち入り(?:を|は)?(?:固く)?禁|立ち入りは許され|入ってはなら|入ってはいけ|出入り(?:を|は)?禁)|(男子|女人)禁制/;
    const banFact = (k) => ({
      kind: '入れない人', key: 'nogo:' + k, gate: new RegExp(BANW[k]), soft: true,
      judge(S, f, K, out) {
        if (quiet(S) || /入れな|立ち入|禁|入ろうと|忍び込|変装|装って|覗|のぞ/.test(S.str)) return; const at = S.C.find((c) => c.ent === f.owner && /^(?:で|に(?!は入れ)|の[^、。はがを]{1,8}(?:で|に|を)|を)/.test(S.str.slice(c.ce))); if (!at || /^の(?:前|外|門の外|近く|そば|向かい)/.test(S.str.slice(at.ce))) return;
        const m = re(`(?<![一-龠])(?:${BANW[k]})(?:の[一-龠ァ-ヴー]{1,6})?(?:たち|ら|衆)?(?:が|は|も)(?![^。]*(?:な[いかく]|ませ))`, '').exec(S.str); if (!m) return; near(S, f, 1); out('maybe', m.index + (/^、/.test(m[0]) ? 1 : 0), m.index + m[0].length, RULE);
      },
    });
    /** 本拠地の種類（砦 ↔ 港町） */
    const SEAT = [['町', /(?:港町|城下町|町|街|村|都|里|市|集落|宿場|王都|帝都)$/], ['砦', /(?:砦|城|要塞|館|屋敷|塔|神殿|寺|修道院|宮殿|基地)$/], ['自然', /(?:森|山|谷|洞窟|島|砂漠|地下|荒野|湖)$/]]; const seatOf = (w) => { const g = SEAT.find((x) => x[1].test(w)); return g ? g[0] : ''; };
    const RE_SEAT = /([一-龠ァ-ヴー]{1,8})(?:の[^、。はがを]{1,6})?に(?:、)?(?:本拠地?|拠点|本部|根城|アジト|本陣)(?:を|が)(?:、)?(?:置|構|移|持|あ)|(?:本拠地?|拠点|本部|根城|アジト)(?:は|が)(?:、)?([一-龠ァ-ヴー]{1,8})(?:の[^、。はがを]{1,6})?(?:に|だ|で(?:あ|す)|。)/;
    const seatFact = (d) => ({
      kind: '本拠地', key: 'loc', gate: /本拠|拠点|本部|根城|アジト|本陣/,
      judge(S, f, K, out) { if (quiet(S) || !has(S, f.owner) || LATER.test(S.str)) return; const m = RE_SEAT.exec(S.str); if (!m) return; const w = m[1] || m[2]; const s = m.index + m[0].indexOf(w); if (foreign(S, f, s)) return; const c = S.C[chunkAt(S.C, s)]; if (c && c.ent || d.names.some((n) => n.includes(w) || w.includes(n))) return; const g = seatOf(w); if (!g || d.gs.includes(g)) return; S.o = { id: f.owner, how: 'subj', sure: 1 }; out(d.gs.length === 1 ? 'bad' : 'maybe', s, s + w.length); },
    });

    // ───── 5. 見た目 ─────
    const WA = '着物|和服|浴衣|袴|羽織|振袖|振り袖|打掛|小袖|作務衣|甚平|訪問着|留袖|和装'; const YO = '洋服|スカート|ワンピース|ドレス|スーツ|背広|ジーンズ|ズボン|Tシャツ|ティーシャツ|セーター|ブラウス|シャツ|ジャケット|カーディガン|パーカー|タキシード|スラックス|ブレザー|洋装'; const EVER = /いつも|常に|つねに|必ず|年中|一年中|毎日|ふだん|普段|ばかり|しか|で通(?:す|し)/;
    const wearRe = (l) => re(`(?<![一-龠ァ-ヴ])(?:${l})(?:姿|の(?:裾|袖|襟|ポケット|胸元|帯|ボタン|肩|背|膝|色)|を(?:着|はい|履い|まと|翻|脱|整|身につけ)|に(?:身を包|袖を通|着替)|で(?:現れ|出かけ|来|立って|歩))`, '');
    const RE_WA = wearRe(WA); const RE_YO = wearRe(YO);
    /** 白髪まじり ↔ 髪は黒々 */
    const GREY = /白髪(?:まじり|交じり|混じり|が(?:目立|混じ|交じ|多|増))|白いものが(?:混じ|交じ|まじ|目立)|ごま塩/; const BLACKH = /髪(?:は|も|が)(?:、)?(?:まだ|今も|いまも)?(?:、)?(?:黒々|黒ぐろ|真っ黒|漆黒|つややかに黒)|黒々とした(?:豊かな)?髪|白髪(?:は|が)?(?:、)?(?:まだ|ほとんど|一本も|ひとつ|一筋も)*(?:、)?(?:な(?:い|く|か)|見当たら)/;
    const greyFact = () => ({
      kind: '髪の色', key: 'grey', gate: BLACKH,
      judge(S, f, K, out) { if (quiet(S) || /染め|かつら|昔|若い(?:頃|ころ)|写真/.test(S.str)) return; const m = BLACKH.exec(S.str); if (!m || !mine(S, f, m.index, true)) return; out('bad', m.index, m.index + m[0].length); },
    });
    /** 「雨の日は機嫌が悪い」↔「雨の日の玲は、いつも上機嫌だ」 */
    const WHENW = /(?:雨|雪|晴れ|晴れた|くもり|曇り|風の強い|寒い|暑い|満月|新月|満月の夜|休み|試合|月曜|金曜|日曜|仕事)の?日|(?:満月|新月)の夜|雨が降ると|雪が降ると|朝|夜|空腹|腹が減ると|酒が入ると|酒を飲むと|酔うと/; const WG = (w) => (/^雨/.test(w) ? '雨' : /^雪/.test(w) ? '雪' : /^満月/.test(w) ? '満月' : /^新月/.test(w) ? '新月' : /^晴/.test(w) ? '晴' : /空腹|腹が減/.test(w) ? '空腹' : /^酒|酔/.test(w) ? '酒' : w);
    const MOODS = [['機嫌', /上機嫌|機嫌が(?:いい|良い|よい|よく|良く)|ご機嫌(?!斜め|ななめ)|鼻歌|浮き浮き|うきうき|うれしそう|嬉しそう|楽しそう/, /不機嫌|機嫌が(?:悪|わる)|ご機嫌(?:斜め|ななめ)|むっつり|いらいら|苛々|イライラ|仏頂面|ふさぎ込|憂鬱/], ['元気', /元気(?:いっぱい|になる|だ|で|よく|な)(?!な)|活発|張り切|はりき/, /元気が(?:な|出な)|ぐったり|だる(?:い|そう)|調子が悪|具合が悪|頭が痛|頭痛|寝込|起きられな|起き上がれな/], ['口数', /よく(?:しゃべ|喋|話)|饒舌|口数が(?:増|多)|おしゃべり/, /無口|黙り|口数が(?:減|少)|口をきかな|ほとんど(?:しゃべ|喋|話)らな/]];
    const moodOf = (s) => { const w = WHENW.exec(s); if (!w) return null; for (const [k, p, n] of MOODS) { const a = n.exec(s); const b = a ? null : p.exec(s); const m = a || b; if (m && !/^[^、。]{0,3}(?:では|じゃ)な/.test(s.slice(m.index + m[0].length))) return { w: WG(w[0]), k, v: a ? -1 : 1, s: m.index, e: m.index + m[0].length }; } return null; };
    const moodFact = (d) => ({
      kind: d.k, key: `mood:${d.w}:${d.k}`, gate: WHENW,
      judge(S, f, K, out) { if (quiet(S) || RARE.test(S.str)) return; const x = moodOf(S.str); if (!x || x.w !== d.w || x.k !== d.k) return; if (!mine(S, f, x.s, true) && !(has(S, f.owner) && !S.M.some((m) => m.entryId && m.entryId !== f.owner) && near(S, f, 0.7))) return; out(x.v === d.v ? 'same' : /いつも|必ず|かならず|決まって|きまって|毎回|常に/.test(S.str) ? 'bad' : 'maybe', x.s, x.e); },
    });
    const garbFact = (g) => ({
      kind: '服装', key: 'garb', gate: g === '和' ? RE_YO : RE_WA,
      judge(S, f, K, out) { if (quiet(S) || RARE.test(S.str) || /今日|今夜|この日|着せ|贈|買|縫|写真|変装/.test(S.str)) return; const m = (g === '和' ? RE_YO : RE_WA).exec(S.str); const o = mine(S, f, m.index, true); if (!o) return; out(/着替/.test(m[0]) ? 'maybe' : 'bad', m.index, m.index + m[0].length); },
    });
    const HIDE = /(?:顔|素顔)を(?:[^、。]{0,8})?(?:隠し|隠す|覆|包ん|見せな|見せた(?:こと|者)|さらさな|晒さな)|(?:仮面|覆面|面|頭巾|布)(?:を|で)[^、。]{0,6}?(?:つけ|着け|かぶっ|被っ|外さ|取ら|顔)|素顔を知(?:る|ら)/; const BAREF = /素顔(?:のまま|で(?!は)|を(?:さらし|晒し|見せて|出し|あらわに|隠そうともし))|顔を(?:さらし|晒し|隠さず|隠そうともせ|出したまま)|むき出しの顔/;
    const faceFact = () => ({
      kind: '顔', key: 'hideface', gate: BAREF,
      judge(S, f, K, out) { if (quiet(S) || /外し|取っ|取り|脱[いぎ]|初めて|はじめて|ついに|とうとう|見た者|見たこと|見せな|剥|はが|落ち|破れ|ひとり(?:きり|で)|一人(?:きり|で)/.test(S.str)) return; const m = BAREF.exec(S.str); if (!(mine(S, f, m.index, true) || member(S, m.index, f, X.know()))) return; out('bad', m.index, m.index + m[0].length); },
    });

    // ───── 6. 時 ─────
    const DONE = '辞|退|離|引退|卒業|結婚|離婚|別|引っ越|越|移|入|始|出|来|死|亡|失|焼|滅|建|開|閉|生|去|嫁|継|失踪|旅立|転校';
    const RE_AGO = re(`(${NUM})(年|か月|ヶ月|ヵ月|カ月|日|週間)(?:ほど|くらい|ばかり)?前(?:に|、|の[春夏秋冬][、に]?)[^。、]{0,14}?(${DONE})([^一-龠。]{0,4})`, ''); const RE_SINCE = re(`(${DONE})([ぁ-ん]{0,4}?)(?:て|で|た|だ)(?:から|以来|の(?:は|が)、?(?:もう)?|のち|後)(?:、)?(?:もう|すでに|既に|早く|早くも|かれこれ|はや|今年で|ちょうど|まだ|やっと|およそ|約)*(?:、)?(${NUM})(年|か月|ヶ月|ヵ月|カ月|日|週間)(?:が|に|も|目|余り|あまり|近く|ほど|くらい|前|だ|。|、)`, '');
    const RE_SINCE2 = re(`(${DONE})([ぁ-ん]{0,4}?)(?:て|で)(?:、)?(?:もう|はや|早くも|早|かれこれ|まだ|やっと|ようやく|今年で|およそ|約)*(?:、)?(${NUM})(年|か月|ヶ月|ヵ月|カ月|日|週間)(?:に(?:も)?な|が(?:経|た|過)|たっ|経っ|目)`, '');
    const VG = { 辞: '退', 退: '退', 去: '退', 離: '退', 引退: '退', 結婚: '婚', 嫁: '婚', 離婚: '離', 別: '離', 引っ越: '越', 越: '越', 移: '越', 転校: '越', 死: '死', 亡: '死', 失: '死', 開: '始', 始: '始', 建: '始', 閉: '終', 滅: '終' }; const vg = (v, s) => (v === '去' && /世を去/.test(s) ? '死' : VG[v] || v); const VGW = (g) => { const l = Object.keys(VG).filter((k) => VG[k] === g); return l.length ? l.join('|') : g; };
    const UD = { 年: 365, か月: 30, ヶ月: 30, ヵ月: 30, カ月: 30, 週間: 7, 日: 1 };
    const jobField = (s) => (/警察|刑事|警官|警部/.test(s) ? '警' : /軍|兵|騎士/.test(s) ? '軍' : /会社|勤め/.test(s) ? '社' : /学校|教師|高校|大学|中学/.test(s) ? '学' : /船|海/.test(s) ? '船' : /店|屋/.test(s) ? '店' : '');
    const sinceFact = (d) => ({
      kind: '時の長さ', key: 'since:' + d.v, gate: re(VGW(d.v), ''),
      judge(S, f, K, out) { if (S.unreal) return; const m = RE_SINCE.exec(S.str) || RE_SINCE2.exec(S.str); const a = !m && RE_AGO.exec(S.str); const v = m ? m[1] : a ? a[3] : ''; if (!v || vg(v, S.str) !== d.v) return; if (d.v === '退' && v !== '辞' && jobField(S.str) !== d.jf) return; const n = toNum(m ? m[3] : a[1]) * UD[m ? m[4] : a[2]]; const s = m ? m.index : a.index; const e = s + (m || a)[0].length; const jf = jobField(S.str); if (jf && d.jf && jf !== d.jf) return; if (!mine(S, f, m ? s : e - 1, true)) return; const gap = Math.abs(n - d.n); const u = Math.max(UD[m ? m[4] : a[2]], UD[d.u]); const q = S.str.indexOf(m ? m[3] + m[4] : a[1] + a[2], m ? s : s); out(gap <= u * 1.01 || gap <= d.n * 0.15 ? 'same' : 'bad', q, q + (m ? m[3] + m[4] : a[1] + a[2]).length, `設定では、${d.t}前です`); },
    });
    /** 誕生日と、名前のある時期（12月24日 ↔ 夏休み） */
    const PERIOD = [['夏休み', [7, 18], [8, 31]], ['冬休み', [12, 22], [1, 9]], ['春休み', [3, 18], [4, 9]], ['ゴールデンウイーク|ゴールデンウィーク|大型連休', [4, 27], [5, 7]], ['正月|元日|元旦|三が日|初詣', [12, 31], [1, 7]], ['クリスマス', [12, 23], [12, 26]], ['大晦日', [12, 30], [1, 1]], ['バレンタイン', [2, 13], [2, 15]], ['ひな祭り|雛祭り|桃の節句', [3, 2], [3, 4]], ['端午の節句|こどもの日|子どもの日', [5, 4], [5, 6]], ['七夕', [7, 6], [7, 8]], ['お盆', [8, 10], [8, 18]], ['ハロウィン', [10, 30], [11, 1]], ['節分', [2, 1], [2, 5]], ['梅雨', [5, 25], [7, 25]], ['桜の(?:咲く|季節|頃|ころ|時期)|花見の', [3, 15], [5, 5]], ['紅葉の(?:季節|頃|ころ|時期)', [10, 1], [12, 10]], ['真夏|夏の盛り', [7, 5], [8, 31]], ['真冬', [12, 10], [2, 28]], ['新学期|入学式', [4, 1], [4, 20]], ['卒業式', [3, 1], [3, 25]]];
    const dayNo = (m, d) => (m - 1) * 31 + d; const inside = (x, a, b) => { const p = dayNo(...a); const q = dayNo(...b); return p <= q ? x >= p && x <= q : x >= p || x <= q; };
    const bdayFact = (b) => ({
      kind: '誕生日', key: 'bdayperiod', gate: /誕生日|生まれ/,
      judge(S, f, K, out) { if (S.unreal) return; PERIOD.forEach(([w, a, z]) => { const n = re(`(?:${w})(?:の[^、。はが]{0,8})?に(?:、)?生まれ(?:た(?!て)|ました)`, '').exec(S.str); if (n && !/前|後/.test(n[0])) { if (mine(S, f, n.index, true)) out(inside(dayNo(b.m, b.d), a, z) ? 'same' : 'bad', n.index, n.index + n[0].length); return; } const m = re(w, '').exec(S.str); if (!m || /前|後|あと|過ぎ|すぎ|明け|終わ|までに/.test(S.str.slice(m.index + m[0].length, m.index + m[0].length + 5)) || !/誕生日(?:は|が|も)|生まれた(?:のは|日は)|(?:が|は)(?:、)?[^。]{0,6}誕生日/.test(S.str)) return; const p = S.str.search(/誕生日|生まれた/); if (!mine(S, f, p, true)) return; out(inside(dayNo(b.m, b.d), a, z) ? 'same' : 'bad', m.index, m.index + m[0].length); }); },
    });
    /** よそから来た人なのに「生まれも育ちも」「入学したときからずっと」 */
    const CAME = /転校して(?:き|来)|転入|編入|引っ越して(?:き|来)|移り住|越して(?:き|来)|よそから(?:来|き)|流れ着|移住|流れて(?:き|来)/; const EVERS = /入学(?:した(?:とき|時|頃|ころ|日|春)|して|以来|から|式)[^。]{0,12}ずっと|入学(?:以来|してから)[^。]{0,8}(?:この|ここ|同じ)|一年(?:生)?(?:の(?:とき|時|頃|春))?から(?:、)?ずっと/; const EVERH = /生まれも育ちも|生まれ(?:た(?:とき|時)|て)から[^。]{0,10}(?:ずっと|一度も|この(?:町|村|街|島|土地|里))|生まれてこのかた|生粋の|代々(?:この|ここ)/;
    const cameFact = (d) => ({
      kind: '来たいきさつ', key: 'came', gate: d.came ? /ずっと|以来|生まれ|代々|生粋/ : /転校|転入|編入|引っ越|移|越し|よそ|流れ/,
      judge(S, f, K, out) { if (S.unreal) return; const m = d.came ? (d.school ? EVERS : EVERH).exec(S.str) || EVERH.exec(S.str) : CAME.exec(S.str); if (!m || !mine(S, f, m.index, true)) return; out(d.school && !EVERS.test(m[0]) ? 'maybe' : 'bad', m.index, m.index + m[0].length); },
    });
    /** 「北の国の姫」↔「南の国から嫁いできた」 */
    const RE_LAND2 = re(`(${DIR})(?:の|方の)(?:はて|果て|遠い|小さな)?(?:の)?(国|地方|大陸|辺境|島|村|町|街|海|山|里|領地|都)(?:の(?:生まれ|出身|出|人|姫|王子|王女|王族|貴族|者|民)|から(?:、)?(?:[^、。]{0,8}?)(?:来|き[たて]|嫁|移|流れ|渡|やって|連れ)|(?:で|に)(?:生まれ|育)|出身|育ち)`); const comes = (s) => all(RE_LAND2, s).map((m) => ({ d: m[1], n: m[2], s: m.index, e: m.index + m[0].length }));
    const fromFact = (d) => ({
      kind: '出身', key: 'fromdir', gate: re(DIR, ''),
      judge(S, f, K, out) { if (S.unreal) return; comes(S.str).forEach((x) => { if (x.n !== d.n || !(mine(S, f, x.s, true) || bySubj(S, f, x.s))) return; const w = x.s + S.str.slice(x.s).indexOf(d.n) + 1; out(x.d === d.d ? 'same' : 'bad', x.s, w); }); },
    });
    /** 月の形と、することの組（新月に目を覚ます ↔ 満月に目を覚ます） */
    const MOON = [['新月', '新月|朔'], ['満月', '満月|十五夜|望月'], ['三日月', '三日月'], ['半月', '半月(?!前|後|ほど|ばかり|も)|上弦|下弦']]; const moonOf = (s) => { for (const [k, w] of MOON) { const m = re(`(?<![一-龠])(?:${w})`, '').exec(s); if (m) return { k, s: m.index, e: m.index + m[0].length }; } return null; };
    const moonFact = (d) => ({
      kind: '時', key: 'moon:' + d.v, gate: /月|朔|十五夜|上弦|下弦/,
      judge(S, f, K, out) { if (quiet(S)) return; const m = moonOf(S.str); if (!m || !held(S, f.owner)) return; const h = verbs(S).find((x) => sameVerb(d.v, x.v) && !x.neg && !x.cond); if (!h || !mine(S, f, h.vs, true)) return; out(m.k === d.k ? 'same' : S.cleft || /いつも|必ず|たび|毎|しか|だけ|る。/.test(S.str) ? 'bad' : 'maybe', m.s, m.e); },
    });

    // ───── 7. できること・決してしないこと ─────
    const CONFINE = /(?:から|より)(?:は)?(?:、)?(?:一歩も|一生|決して|二度と|けっして|外へ|外に)*(?:、)?(?:出られ|出ることが(?:でき|かなわ|許され)|離れられ|離れることが(?:でき)|出(?:ては|ることは)(?:な|いけ|許され))(?:な|ず|ぬ|ま)?|(?:に|へ)(?:幽閉|軟禁|監禁|閉じ込め|投獄|封じ|封印|囚われ)/; const MOVE = /^(?:で(?!き|は?な|も)|を(?:歩|走|訪|出歩|通|抜|駆|旅)|へ(?:行|出か|向か|着|入|やって)|に(?:行|出か|着|やって|現れ|姿|来|いる|いた|入っ|立って|住))/;
    const outFact = (d) => ({
      kind: '出られない所', key: 'confine', gate: null,
      judge(S, f, K, out) {
        if (quiet(S) || /ために|ようと|たら|もし|夢|幻|使い魔|分身|手紙|噂|話|封印が解|解け|解かれ|自由にな|出られ|連れ出|外へ出|行きたい/.test(S.str) || S.dlg) return; const sb = S.C.find((c) => c.ent === f.owner && /^(?:は|が|も)/.test(c.p)); if (!sb) return;
        S.C.forEach((c) => { if (c.i === sb.i || c.kind !== 'n') return; const t = S.str.slice(c.ce); let q = t; const n = c.next; if (/^の/.test(t) && n && n.kind === 'n' && !c.brk) q = S.str.slice(n.ce); if (c.i < sb.i) { const z = q === t ? c : n; if (!/^で(?:は)?$/.test(z.t) || !(z.brk === '、' || z.i + 1 === sb.i)) return; } if (!MOVE.test(q)) return; const v = S.C.slice(c.i).find((x) => x.kind === 'v' || x.x); if (!v || NEG.test(S.str.slice(v.s, v.e + 6))) return;
          if (c.ent) { if (K.type(c.ent) !== 'place' || c.ent === d.at || K.within(c.ent, d.at) || K.within(d.at, c.ent)) return; S.o = { id: f.owner, how: 'subj', sure: 1 }; out('bad', c.s, c.ce); return; }
          const w = c.c; if (!/(?:王都|帝都|都|町|街|村|城|港|市場|学校|酒場|宿屋|宿|海|砂漠|神殿|教会|駅|店|隣国|異国|城下)$/.test(w) || d.words.some((x) => x.includes(w)) || S.C[c.i - 1] && link(S.C[c.i - 1]) === 'の' && S.C[c.i - 1].ent === d.at) return; S.o = { id: f.owner, how: 'subj', sure: 1 }; out(/都$|^(?:異国|隣国|海|砂漠|港)$/.test(w) ? 'bad' : 'maybe', c.s, c.ce); });
      },
    });
    /** 冬でも枯れない・死ぬまで解けない・決して錆びない */
    const STATE = /[枯凍散溶腐錆濁沈消解外治戻開壊破切抜離倒崩燃濡汚曇鳴変割折欠尽涸朽褪萎乾降止]/; const STRONG = /冬でも|夏でも|一年中|決して|けっして|いつまでも|何年(?:た|経)っても|永遠に|絶対に|死ぬまで|二度と|一生|どんな|何があっても|何をしても|誰にも|百年|千年|どうやっても|一度も/; const EASY = /いつでも|簡単|すぐに?|自由に|好きな(?:とき|時)|たやす|あっさり|気軽|誰でも|だれでも/; const WONDER = /ついに|とうとう|初めて|はじめて|奇跡|呪い|異変|なぜか|ありえな|まさか|はずの|はずが|ようと|方法|すべ|まだ|もし/;
    const neverFact = (d) => ({
      kind: '決まり', key: 'never:' + d.v, gate: re(esc(d.v), ''),
      judge(S, f, K, out) {
        if (S.unreal || S.past || !held(S, f.owner)) return;
        verbs(S).forEach((h) => { if (!(sameVerb(d.v, h.v) || h.v2 && sameVerb(d.v, h.v2)) || h.cond || !mine(S, f, h.vs, true)) return; if (h.neg) { if (S.o.how !== 'carry') out('same', h.s, h.e); return; } const can = /^[うくぐすつぬぶむる](?:こと|の)(?:が|は|も)(?:でき|可能|簡単|たやす)|^(?:け|え|せ|て|れ|め|げ|べ|ね)?る(?:。|の|よ|ら|」|$)/.test(h.t); if (!can && !h.past && !/^[ぁ-ん]{0,3}(?:て|で)/.test(h.t)) return; if (d.pot && !can && !/^[えけせてねべめれげ]/.test(h.t) && !EASY.test(S.str)) return; out(WONDER.test(S.str) ? 'maybe' : 'bad', h.s, h.e); });
      },
    });
    /** 使うたびに寿命が縮む ↔ いくら使っても害はない */
    const COST = /(?:使|唱|飲|触|結|願|放|開|呼|食|吸)[^、。]{0,4}?(?:たびに|度に|うたび|ごとに|と|ば|ほど)(?:、)?[^。]{0,10}?(?:寿命|命|体|身体|血|記憶|魔力|視力|声|正気|心|魂|年)(?:が|を)[^。]{0,4}?(?:縮|削|減|失|奪|消|蝕|すり減|弱|傷|壊|擦り|とる|取る|老)|代償(?:が|は|を)(?!な|いらな|必要な)|(?:寿命|命|魂|記憶)(?:と引き換え|を(?:代償|対価)に|を(?:削|縮|すり減))/; const FREE = /(?:いくら|どれだけ|どんなに|何度|何回)[^。]{0,10}?ても(?:、)?[^。]{0,14}?(?:害|代償|影響|負担|疲れ|減|縮|失|何も|平気|変わら)[^。]{0,8}?(?:な[いかく]|ませ|平気|ず)|代償(?:は|も|など|なんて)(?:、)?(?:一切|何も|まったく)?(?:いら|要ら|な[いか]|必要な|払わ)|(?:体|命|寿命|心身|身)に(?:は)?(?:、)?(?:何の|少しの)?(?:害|影響|負担|障り)(?:は|も|が)?(?:、)?(?:な[いか]|ませ)/;
    const costFact = (d) => ({
      kind: '代償', key: 'cost', gate: FREE,
      judge(S, f, K, out) { if (quiet(S)) return; if (f.owner ? !held(S, f.owner) : d.words.length && !d.words.some((w) => S.str.includes(w))) return; const m = FREE.exec(S.str); near(S, f, 1); out('bad', m.index, m.index + m[0].length); },
    });

    // ───── 8. 態度と立場 ─────
    const KIND = /^(?:に|には|にだけ(?:は)?|に対して)(?:、)?(?:とても|めっぽう|だけは|やけに|とことん)?(?:優し|やさし|甘[いく]|親切|弱[いく]|寛大|面倒見)/; const COLD = /^(?:に|には|に対して)(?:、)?(?:とても|やけに)?(?:冷た|厳し|きびし|つらく当|辛く当|横柄|素っ気な|意地悪|容赦)/; const HARSH = /^(?:たち)?(?:を|に)(?:、)?[^、。]{0,6}?(?:突き飛ば|蹴|殴|怒鳴|邪険|追い払|舌打ち|ひっぱた|叩い|にらみつけ|睨みつけ|冷た)/;
    const kindFact = (d) => ({
      kind: '態度', key: 'kindto:' + d.to, gate: re(esc(d.to), ''),
      judge(S, f, K, out) {
        if (quiet(S)) return; let done = false; likes(S).forEach((x) => { if (!sameHead(x.obj, d.to) || !mine(S, f, x.s, true)) return; done = true; if (x.pol === d.v) out('same', x.os, x.e); else out(d.v > 0 ? 'bad' : 'maybe', x.os, x.e); }); if (done) return;
        all(re(`${esc(d.to)}(?:たち|ら)?(?=[をに])`), S.str).forEach((x) => { const e = x.index + x[0].length; const t = S.str.slice(e); const p = KIND.exec(t); const n = COLD.exec(t) || HARSH.exec(t); const m = d.v > 0 ? n : p; if (!m || NEG.test(t.slice(m[0].length, m[0].length + 6)) || !mine(S, f, x.index, true)) return; out('maybe', x.index, e + m[0].length); });
      },
    });
    const RE_NOSERVE = /([一-龠ァ-ヴー]{1,8})(?:に|には|にも)(?:は)?(?:、)?(?:決して|けっして|誰にも)?(?:仕え|従わ|従っ|属さ|属し|屈し|屈せ|くみし|与し|なびか)(?:て(?:は)?い)?(?:な[いか]|ぬ|ず)|どこにも属さ|どの国にも(?:属さ|仕え)/; const RE_SERVE = /([一-龠ァ-ヴー]{1,8})(?:の(?:命令|命(?=で|に|を)|指図|指示|直属|配下|手先|家臣|飼い犬|ために戦)|に(?:忠誠|忠実|仕え(?:る|て)|従(?:う|い|っ)|属(?:す|し))|直属)/;
    const serveFact = (d) => ({
      kind: '立場', key: 'serve:' + d.to, gate: d.v < 0 ? RE_SERVE : RE_NOSERVE,
      judge(S, f, K, out) { if (quiet(S) || LATER.test(S.str) || /ふり|装/.test(S.str)) return; const m = (d.v < 0 ? RE_SERVE : RE_NOSERVE).exec(S.str); if (m[1] && !sameHead(m[1], d.to) && !(d.v < 0 && d.to === '*')) return; if (d.v < 0 && NEG.test(S.str.slice(m.index + m[0].length - 1, m.index + m[0].length + 7)) || !mine(S, f, m.index, true)) return; out('bad', m.index, m.index + m[0].length); },
    });
    /** ある者たちの、ほかの者たちへの向き合い方 */
    const HARM = /火あぶり|火刑|処刑|迫害|弾圧|狩(?:る|り|って)|殺(?:す|し|さ)|追放|憎(?:む|み|ん)|差別|忌み嫌|敵視|排斥|奴隷に|根絶やし|討伐|敵対|捕らえ|皆殺/; const PROT = /保護|守(?:る|って|り(?![神抜]))|庇|かば[うっい]|かくま|匿|敬(?:う|い|っ)|崇|歓迎|大切に|大事に|尊(?:ぶ|び|ん|重)|もてな|受け入れ|友好|手厚|助け(?:る|て|合)|仲良く/;
    const stance = (S) => memo(S, 'stance', () => { const sb = S.C.find((c) => c.kind === 'n' && (c.ent || c.c) && /^(?:は|が|も|では)/.test(c.p)); if (!sb) return null; const ob = S.C.find((c) => c.i > sb.i && c.kind === 'n' && (c.ent || c.c) && /^(?:たち)?(?:を|に対|への|に(?!は))/.test(S.str.slice(c.ce))); if (!ob) return null; const t = S.str.slice(ob.ce); const h = HARM.exec(t); const p = PROT.exec(t); if (!h === !p) return null; const m = all(re((h ? HARM : PROT).source), t.split('。')[0]).pop(); const e = ob.ce + m.index + m[0].length; const neg = NEG.test(S.str.slice(e, e + 6)); return { a: { ent: sb.ent, w: sb.c }, b: { ent: ob.ent, w: ob.c }, v: (h ? -1 : 1) * (neg ? -1 : 1), s: ob.s, e, usual: /(?:る|う|く|す|む|ぶ|つ|ている|ており|だ|である)(?:。|$)/.test(S.str) }; });
    const PASSIVE = /(守られ|かくまわれ|匿われ|敬われ|保護され|大切にされ|歓迎され|助けられ|崇められ|庇われ)|(狩られ|迫害され|処刑され|追放され|憎まれ|殺され|忌み嫌われ|火あぶりに(?:され|な))/;
    const passive = (S) => memo(S, 'passive', () => { const m = PASSIVE.exec(S.str); if (!m) return null; const b = S.C.find((c) => c.kind === 'n' && (c.ent || c.c) && c.ce <= m.index && /^(?:たち)?(?:は|が|も)/.test(S.str.slice(c.ce))); const a = S.C.find((c) => c.kind === 'n' && (c.ent || c.c) && c.ce <= m.index && c !== b && /^(?:たち)?(?:に(?!は)|から|によって|では?|でも)/.test(S.str.slice(c.ce))); if (!a || !b) return null; const e = m.index + m[0].length; return { a: { ent: a.ent, w: a.c }, b: { ent: b.ent, w: b.c }, v: (m[1] ? 1 : -1) * (NEG.test(S.str.slice(e, e + 5)) ? -1 : 1), s: m.index, e, usual: /(?:る|う|ている|ており|だ)(?:。|$)/.test(S.str) }; });
    const stanceFact = (d) => ({
      kind: '立場', key: `stance:${d.a.ent || d.a.w}:${d.b.ent || d.b.w}`, gate: null,
      judge(S, f, K, out) { if (quiet(S)) return; const x = passive(S) || stance(S); if (!x || x.v === d.v) return; const eq = (p, q) => (p.ent && q.ent ? p.ent === q.ent : sameHead(p.ent ? K.name(p.ent) : p.w, q.ent ? K.name(q.ent) : q.w)); if (!eq(x.a, d.a) || !eq(x.b, d.b)) return; near(S, f, 1); out(x.usual ? 'bad' : 'maybe', x.s, x.e); },
    });

    // ───── 9. 組・人数 ─────
    const RE_CLASS = /([一二三四五六1-6１-６])年([一二三四五六七八九十A-HＡ-Ｈ1-9１-９])組/g; const classes = (s) => all(RE_CLASS, s).map((m) => ({ y: toNum(m[1]), k: /[A-HＡ-Ｈ]/.test(m[2]) ? m[2].normalize('NFKC') : String(toNum(m[2])), s: m.index, e: m.index + m[0].length }));
    /** 「三年生」↔「大学に入ったばかり」、「一年生」↔「卒業をひかえて」 */
    const FRESH = /(?:大学|高校|中学(?:校)?|学校|大学院|小学校)(?:に|へ)(?:、)?(?:入(?:った|学した)|進学した)ばかり|入学したばかり|新入生(?=だ|で|と|の|らし)|一年目(?=の(?:学生|大学生|高校生)|だ|で)/; const LAST = /最上級生|卒業(?:を|が|も)?(?:、)?(?:目前|間近|控え|ひかえ|間際)|就職活動(?:中|に追われ|で)/;
    const yearFact = (n) => ({
      kind: '学年', key: 'fresh', gate: n > 1 ? FRESH : LAST,
      judge(S, f, K, out) { if (quiet(S) || /頃|ころ|時(?:は|に|の)|とき|当時|前は|以前/.test(S.str)) return; const m = (n > 1 ? FRESH : LAST).exec(S.str); if (!m || !mine(S, f, m.index, true)) return; out('bad', m.index, m.index + m[0].length); },
    });
    const roomFact = (d) => ({
      kind: '組', key: 'class', gate: /組/,
      judge(S, f, K, out) { if (quiet(S)) return; classes(S.str).forEach((x) => { const t = S.str.slice(x.e); if (/^(?:に(?:行|向か|顔|用)|の(?:前|隣|友|生徒と|誰か|女子|男子|担任|先生|委員長|子|やつ|奴|連中)|の教室(?:まで|の前|を|から|へ(?:行|向か)|に(?:行|向か|顔|用|いる|呼)))/.test(t)) return; const o = mine(S, f, x.s, true); if (!o) return; const ok = x.y === d.y && x.k === d.k; const sure = /^(?:だ|で(?:あ|す|、)|。|$|の(?:生徒|一員|学級委員|クラス)|に(?:いる|在籍|なっ))/.test(t) || S.M.some((m) => m.entryId === f.owner && m.start - S.base >= x.e && /^の?$/.test(S.str.slice(x.e, m.start - S.base))); out(ok ? 'same' : sure ? 'bad' : 'maybe', x.s, x.e); }); },
    });
    const RE_SEXN = re(`(女|男|子ども|子供)(?:性|の[一-龠ァ-ヴー]{1,4})?(?:は|が)(?:、)?(?:[^、。]{0,4}?)(${NUM})人`, '');
    const sexNone = (d) => ({
      kind: '人数', key: 'sexcount:' + d.w, gate: /女|男|子/,
      judge(S, f, K, out) { if (quiet(S) || !held(S, f.owner)) return; const only = re(`${d.w === '女' ? '男' : '女'}(?:ばかり|だけ|しか|のみ|所帯)|全員(?:が|、)?${d.w === '女' ? '男' : '女'}|${d.w === '女' ? '女人' : '男子'}禁制`, '').exec(S.str); if (only && /^(?:女|男)$/.test(d.w) && has(S, f.owner) && !/ではな|じゃな|と思/.test(S.str)) { near(S, f, 0.8); out('bad', only.index, only.index + only[0].length); return; } const m = re(`${d.w}(?:性|の[一-龠ァ-ヴー]{1,4})?(?:は|が|も|なんて|など)(?:、)?(?:一人も|ひとりも|誰も|だれも)?(?:、)?(?:い(?:な[いか]|ませ)|おらず)`, '').exec(S.str); if (m && !/ここに|この場/.test(S.str)) { near(S, f, 0.8); out('bad', m.index, m.index + m[0].length); return; } const n = RE_SEXN.exec(S.str); if (n && n[1] === d.w) { near(S, f, 0.8); out(toNum(n[2]) === d.n ? 'same' : 'bad', n.index, n.index + n[0].length); } },
    });

    // ───── 10. 飼われているか・たばこ・弾けない楽器・行ったことのない所・跡取り・だれでも ─────
    const KEPT = /飼われて|飼い(?:猫|犬|主が)|ペット|世話をされ|(?:が|に)飼って/; const STRAY = /野良(?:猫|犬)?|のら(?:猫|犬)|捨て(?:猫|犬)|飼い主(?:は|が|の|も)(?:、)?(?:い)?な|(?:決まった)?家を持たな/;
    const petFact = (kept) => ({
      kind: '飼い主', key: 'kept', gate: kept ? STRAY : KEPT,
      judge(S, f, K, out) { if (quiet(S) || /だった|頃|ころ|時代|昔|元(?:は|の)?野良|もと(?:は|の)?野良|仲間|相手|友/.test(S.str)) return; const m = (kept ? STRAY : KEPT).exec(S.str); if (NEG.test(S.str.slice(m.index + m[0].length, m.index + m[0].length + 5)) || !mine(S, f, m.index, true)) return; out('bad', m.index, m.index + m[0].length); },
    });
    const SMOKE = /(?:煙草|タバコ|たばこ|葉巻|煙管|キセル|パイプ)(?:に|を|が|の)?[^、。]{0,8}?(?:火を(?:つけ|点け|とも)|くわえ|咥え|吸(?:う|い|っ)|ふかし|くゆらせ|燻らせ|もみ消し|揉み消し|一本取り出し)|紫煙を/;
    const smokeFact = () => ({
      kind: 'たばこ', key: 'smoke', gate: /煙|タバコ|たばこ|葉巻|キセル|パイプ/,
      judge(S, f, K, out) { if (quiet(S) || /初めて|はじめて|やめ|止め|禁|灰皿|代わり|真似|まね|ふり|取り上げ/.test(S.str)) return; const m = SMOKE.exec(S.str); if (!m || NEG.test(S.str.slice(m.index + m[0].length, m.index + m[0].length + 5)) || !mine(S, f, m.index, true)) return; out('bad', m.index, m.index + m[0].length); },
    });
    /** 「ピアノは弾けない」↔「ピアノの前に座り、ショパンを弾きはじめた」 */
    const TOOLV = { 弾: 1, 吹: 1, 叩: 1, 運: 1, 漕: 1, 操: 1, 撃: 1, 打: 1 };
    const toolFact = (d) => ({
      kind: 'できること', key: 'tool:' + d.obj, gate: re(esc(d.obj), ''),
      judge(S, f, K, out) { if (quiet(S) || /ふり|真似|まね|でたらめ|適当に|習い|教わ|練習/.test(S.str)) return; const c = S.C.find((q) => !q.ent && q.c === d.obj && /^(?:の前|に(?:向か|座|腰)|の(?:椅子|鍵盤|弦)|で|を)/.test(S.str.slice(q.ce))); if (!c) return; const h = verbs(S).find((x) => sameVerb(d.v, x.v) && !x.neg && !x.cond && x.vs > c.s && !x.objs.some((o) => o.c === d.obj)); if (!h || h.objs.some((o) => kindsOf(o.w || o.c).includes('楽器')) || !bySubj(S, f, h.vs) && !mine(S, f, h.vs, true)) return; out('maybe', h.s, h.e); },
    });
    /** 通っている所に「行ったことがない」 */
    const RE_NEVERGO = /(?:に|へ|で)(?:は)?(?:、)?(?:まだ|一度も|いちども|今まで|これまで)*(?:、)?(?:行っ|通っ|入っ|足を踏み入れ|住ん|働い|勤め|学ん)[ただ](?:こと|ためし)(?:が|は|も|すら|さえ)(?:、)?(?:まだ|一度も)?(?:、)?(?:な[いくか]|ありませ)/;
    const beenFact = (d) => ({
      kind: '通う所', key: 'been:' + d.w, gate: re(esc(d.w), ''),
      judge(S, f, K, out) { if (quiet(S)) return; let p = S.str.indexOf(d.w); while (p >= 0) { const m = RE_NEVERGO.exec(S.str.slice(p + d.w.length)); if (m && m.index === 0) { if (mine(S, f, p, true) || bySubj(S, f, p)) out('bad', p, p + d.w.length + m[0].length); return; } p = S.str.indexOf(d.w, p + 1); } },
    });
    /** 跡取りがいないのに「跡取り息子」 */
    const HEIR = /^の(?:若い|幼い|頼りない|一人)?(?:跡取り|跡継ぎ|世継ぎ|後継ぎ|後継者|跡目)(?:息子|娘|の[一-龠ァ-ヴー]{1,6})?(?=は|が|も|に|を|と|で|の|だ)/;
    const heirFact = () => ({
      kind: '跡取り', key: 'heir', gate: /跡|継ぎ|後継/,
      judge(S, f, K, out) { if (quiet(S) || /探|捜|候補|いな|ほし|欲し|なる|なれ|する|養子|決ま|決め|もし|問題|座/.test(S.str)) return; tails(S, f.owner).forEach((x) => { const m = HEIR.exec(x.t); if (!m) return; S.o = { id: f.owner, how: 'pos', sure: 1 }; out('bad', x.e + 1, x.e + m[0].length); }); },
    });
    /** 「巫女しか乗れない」↔「誰でも乗れる」 */
    const ANYONE = /誰でも|だれでも|誰もが|だれもが|誰だって|どんな人でも|どんな者でも|誰にでも|老若男女/;
    const anyFact = (d) => ({
      kind: '決まり', key: 'any:' + d.v, gate: ANYONE,
      judge(S, f, K, out) { if (S.unreal || S.past || !held(S, f.owner)) return; const m = ANYONE.exec(S.str); const h = verbs(S).find((x) => (sameVerb(d.v, x.v) || x.v2 && sameVerb(d.v, x.v2)) && !x.neg && !x.cond && x.vs > m.index); if (!h || !mine(S, f, m.index, true) && !has(S, f.owner)) return; near(S, f, 1); out('bad', m.index, h.e); },
    });

    // ───── 設定の文から、事がらを作る ─────
    function read(S, it, e, put, K) {
      K0 = K;
      if (/かもしれ|らしい|という噂|と噂|だろう|夢を見/.test(S.str)) return; const id = e ? e.id : ''; const type = e ? e.type : 'world'; const person = type === 'character'; const F = e ? e.fields : {}; const s = S.str; const U = S.cleft;
      const own = (pos) => { if (!id) return true; const o = GEN.about(S, { owner: id, types: (x) => K.type(x) === type }, pos, true); return !!o || !S.M.some((m) => m.entryId && m.entryId !== id); };
      const kin = person ? kins(S, K).filter((k) => !k.named && (!k.id || k.id === id) && !(k.i > 0 && S.C[k.i - 1].ent && S.C[k.i - 1].ent !== id && link(S.C[k.i - 1]))) : [];
      if (U) return;
      // 1. 物
      if (type === 'term' || type === 'place') {
        if (LOST.test(s) && !/な(?:い|く)[^。]*な/.test(s)) S.C.forEach((c, i) => { if (c.ent || c.kind !== 'n' || !/^(?:が|は|も)/.test(c.p)) return; const v = S.str.slice(c.ce, (S.C[i + 2] || S.C[i + 1] || c).e); if (!LOST.test(v)) return; const p = c.c.replace(/^(?:[一二三四五六七八九十]+[枚本つ個]?の?)/, ''); if (!p || new RegExp(`^(?:${WATER})$`).test(p) || p.length > 8 || /^(?:水|人|誰|何|名|力|光|音)$/.test(p)) return; let z = i; while (z > 0 && link(S.C[z - 1]) === 'の' && !S.C[z - 1].ent) z--; put(it, lackFact({ part: p, side: sidesOf(S.str.slice(S.C[z].s, c.ce)) })); });
        { const m = new RegExp(`(${WATER})(?:の水)?(?:は|が|も)(?:、)?[^、。]{0,8}?(?:(涸れ|枯れ|干上が|水がな)(?![^。]{0,6}な[いか])|(涸れ(?:た(?:こと|ため)|る(?:こと))|涸れな|枯れな|湧き続|水が豊か|豊かな水|満々))`).exec(s); if (m) put(it, dryFact({ w: m[1], part: true, dry: !!m[2] })); else if (type === 'place' && new RegExp(`(?:${WATER})$`).test(e.name) && /涸れて|干上が|水がな|水はな/.test(s)) put(it, dryFact({ w: e.name.slice(-1), part: false, dry: true })); }
        if (type === 'place') S.C.forEach((c) => { const far = c.ent && c.ent !== id && K.type(c.ent) === 'place' ? K.byId[c.ent] : null; if (c.kind !== 'n' || !far && (c.ent || !NATURE.test(c.c)) || !/^(?:は|が|も)/.test(c.p)) return; const h = verbs(S).find((x) => x.i > c.i && !x.neg && !x.cond && !x.past && STATE.test(x.v)); if (!h) return; const l = far ? [far] : K.entries.filter((x) => x.type === 'place' && x.id !== id && x.name.length > 1 && x.name.endsWith(c.c) && (K.within(x.id, id) || K.within(id, x.id) || x.name.slice(0, 2) === e.name.slice(0, 2) || Object.values(x.fields).some((v) => str(v).includes(e.name)) || Object.values(F).some((v) => str(v).includes(x.name)))); if (l.length === 1) put(it, stateFact({ v: h.v, sea: (/[春夏秋冬]/.exec(s) || [''])[0] }), { owner: l[0].id, name: l[0].name }); });
        if (type === 'term' && !/ではな/.test(s)) { const ws = S.C.filter((c) => !c.ent && c.kind === 'n' && mats(c.c) && (/^(?:の|で|製|造り|作り)/.test(c.p || c.t) || COPULA.test(c.t))).map((c) => c.c); if (ws.length === 1) put(it, matFact({ ws })); }
        if (type === 'term') whose(S).slice(0, 1).forEach((x) => { put(it, whoseFact(x)); });
      }
      if (!person && KEPT.test(s) && !/飼われていな/.test(s)) put(it, petFact(true)); else if (!person && /野良(?:猫|犬)|のら(?:猫|犬)/.test(s) && !/だった|元/.test(s)) put(it, petFact(false));
      if (!person && id && /しか|だけ|のみ/.test(s) && !S.past) { const h = verbs(S).find((x) => !x.cond && (/しか/.test(s) ? x.neg : !x.neg) && (x.pot || /(?:でき|扱|使|乗|入|開|読|見)/.test(x.v))); if (h && S.C.some((c) => c.kind === 'n' && !c.ent && /^(?:しか|だけ|のみ)/.test(S.str.slice(c.ce)) && !/^(?:一度|一人|一つ|今|夜|昼)$/.test(c.c))) put(it, anyFact({ v: h.v })); }
      if (person && !S.past) {
        if (/煙草|タバコ|たばこ|葉巻/.test(it.label + s) && /吸わな|吸いませ|やめた|嫌|苦手|だめ|駄目/.test(s) && !/な(?:い|く)[^。]*な/.test(s)) put(it, smokeFact());
        verbs(S).forEach((h) => { if (!h.neg || !(h.pot || /え|け|せ|て|れ/.test(h.t[0] || '')) || !TOOLV[h.v[0]]) return; const o = h.objs.find((x) => !x.ent && /^(?:は|が|を)/.test(x.p)); if (o) put(it, toolFact({ obj: o.c, v: h.v })); });
        { const m = /([^、。のはがをに]{2,10})(?:に|へ|で)(?:、)?(?:週に[^、。]{1,3}日)?(?:通っ|通い|勤め|働い|住ん|学ん)/.exec(s); if (m && own(m.index) && !/^(?:週|毎日|一人|自転車|電車|馬)/.test(m[1])) put(it, beenFact({ w: m[1] })); }
        if (/(?:跡取り|跡継ぎ|世継ぎ|後継ぎ|後継者)(?:は|が|も)?(?:い)?(?:な|ませ)/.test(s)) put(it, heirFact());
        { const m = /([二三四五六七八九十2-9])人(兄弟|姉妹|きょうだい)(?:の(末|長男|長女|次男|次女|三男|三女|真ん中|一番上|いちばん上|一番下|いちばん下|上から))?/.exec(s); if (m && own(m.index)) put(it, noSib(m[2] === '姉妹' ? (/長女|上$/.test(m[3] || '') ? '妹' : '姉') : /長男|長女|上$/.test(m[3] || '') ? '弟' : '兄')); }
      }
      // 2. 予定
      if (type === 'org' || type === 'place' || person) {
        const l = wds(s).map((x) => x.d); if (l.length && GATHER.test(s) && !/休/.test(s)) put(it, meetDay({ days: l, cyc: cyc(s) })); else if (!l.length && cyc(s) && GATHER.test(s) && type === 'org') put(it, meetDay({ days: [], cyc: cyc(s) }));
        const r = /((?:[月火水木金土日]曜日?(?:と|、|・|や)?)+)(?:は|が|に)(?:、)?(?:お|定)?(?:休|閉)/.exec(s) || /(?:定休日|休みの日|休業日|休館日)(?:は|が|：)?(?:、)?(?:毎週)?((?:[月火水木金土日]曜日?(?:と|、|・|や)?)+)/.exec(s); if (r) put(it, restDay(wds(r[1]).map((x) => x.d)));
      }
      { const m = RE_PERWEEK.exec(s); if (m && id && toNum(m[1]) < 6) { const t = topicOf(it.field === 'custom' ? it.label + s : s); if (t) put(it, weekFact({ t, n: toNum(m[1]) })); } }
      if (person && !S.past) {
        // 3. 家族
        kin.forEach((k) => { const w = k.kin; if (!/^[兄弟姉妹]$/.test(w) || /いな|亡|死|元|別れ/.test(s)) return; put(it, noSib(w)); });
        if (ALONE.test(s)) put(it, liveFact(true)); else if (TOGETHER.test(s) && !/亡|死/.test(s)) put(it, liveFact(false));
        if (/独身|未婚|独り身|ひとり身|一人身|独り者|結婚(?:は)?して(?:は)?いな/.test(s) && !kin.length) put(it, singleFact({ single: true }));
        if (/結婚指輪|妻子|妻帯者|既婚|新婚|所帯持ち|所帯を持/.test(s) && !/ほし|外し|捨て|亡|死/.test(s)) put(it, singleFact({ single: false }));
        if (kin.some((k) => KCLASS[k.kin] === 'child' && /^(?:が|は|も)/.test(k.p) && /い(?:る|て|ます)|おり|ある|あり|[一二三四五六七八九]人/.test(s.slice(k.e))) && !/いな|亡|死/.test(s)) put(it, singleFact({ single: false, kids: true }));
        { const m = /(?:^|[、。はが])(?:[^、。のはが]{1,6}の)?/.exec(s); const h = RE_HOME.exec(s); if (m && h) { const w = (h[1] || h[2]).replace(/^.*の/, ''); const at = h.index + h[0].indexOf(h[1] || h[2]); if (isJob(w) && own(at) && !/養子|婿|元(?=[一-龠])/.test(s.slice(Math.max(0, at - 3), at))) put(it, jobFact({ who: '家', w })); } }
        kin.forEach((k) => { if (!/^(?:父|母|両親|祖父|祖母)$/.test(k.kin) || !/^(?:は|が|も)/.test(k.p)) return; const q = jobOf(S, k.i); if (q && isJob(q.c) && !RE_NEGAFTER.test(q.t)) put(it, jobFact({ who: k.kin, w: q.c })); const a = AWAY.exec(s.slice(k.e)); if (a && !/^(?:.*[、。]){2}/.test(s.slice(k.e, k.e + a.index))) put(it, awayFact({ kin: k.kin })); });
        titleKins(s).slice(0, 1).forEach((x) => { if (/^(?:だ|で|。|、|$|として|に生まれ)/.test(s.slice(x.e)) && own(x.s)) put(it, titleFact(x)); });
        if ((/(?<![一-龠])子(?:ども|供)?(?:が|は)(?:、)?(?:[一二三四五六七八九]人|もう|まだ)?[^、。]{0,4}?(?:い(?:る|て|ます)|おり|ある|あり)/.test(s) || kin.some((k) => KCLASS[k.kin] === 'child' && /^(?:が|は|と|を)/.test(k.p))) && !/いな|亡|死|別れ|ほし/.test(s)) put(it, kidFact());
        if (/捨て子|孤児|みなしご|身寄りのない|身寄りがな/.test(s) && own(s.search(/捨て子|孤児|みなしご|身寄り/)) && !/育て|引き取/.test(s)) put(it, orphanLive());
        // 5. 見た目
        if (EVER.test(s)) { const wa = re(`(?:${WA})`, '').test(s); const yo = re(`(?:${YO})`, '').test(s); if (wa !== yo && /着|姿|装|まと|身につけ|で通/.test(s) && !/嫌|苦手/.test(s)) put(it, garbFact(wa ? '和' : '洋')); }
        if (GREY.test(s) && own(s.search(GREY))) put(it, greyFact()); { const x = moodOf(s); if (x && own(x.s)) put(it, moodFact(x)); }
        // 6. 時
        if (F.birthday && it.field === 'birthday') { const b = /(\d{1,2}|[０-９]{1,2}|[一二三四五六七八九十]{1,3})月(\d{1,2}|[０-９]{1,2}|[一二三四五六七八九十]{1,3})日/.exec(s); if (b && !(K.months && K.months.length)) put(it, bdayFact({ m: toNum(b[1]), d: toNum(b[2]) })); }
        if (CAME.test(s) && own(s.search(CAME))) put(it, cameFact({ came: true, school: /転校|転入|編入/.test(s) })); else if (EVERH.test(s) && own(s.search(EVERH))) put(it, cameFact({ came: false }));
        // 8. 態度
        all(/(?<![一-龠ァ-ヴー])(子ども|[一-龠ァ-ヴー]{1,6})(?:たち|ら)?(?=に)/g, s).forEach((m) => { const e = m.index + m[0].length; if (/^(?:誰|人|他人|自分|皆|私|俺|僕|酒|薬|非常|特|妙|本当|寒さ|暑さ|熱|火|光|水|朝|夜|雨|日)$/.test(m[1]) || S.M.some((x) => x.start < e && x.end > m.index)) return; const t = s.slice(e); const p = KIND.test(t); const n = COLD.test(t); if (p || n) put(it, kindFact({ to: m[1], v: p ? 1 : -1 })); });
        // 9. 組
        { const g = /(?:^|[^一-龠])([一二三四五六1-6１-６])年生/.exec(s); if (g && own(g.index) && !/先生|教|留年/.test(s)) put(it, yearFact(toNum(g[1]))); }
        if (it.field === 'custom' || /年[一二三四五六七八九十A-HＡ-Ｈ1-9１-９]組/.test(s)) classes(s).slice(0, 1).forEach((x) => put(it, roomFact(x)));
      }
      if (person) comes(s).slice(0, 1).forEach((x) => { if (own(x.s) && !/^(?:母|父|妻|夫|師)/.test(s)) put(it, fromFact(x)); });
      if (person) { const m = RE_AGO.exec(s); if (m && own(m.index)) put(it, sinceFact({ v: vg(m[3], s), n: toNum(m[1]) * UD[m[2]], u: m[2], t: m[1] + m[2], jf: jobField(s) })); }
      if ((person || type === 'org') && !S.past && HIDE.test(s) && !/な(?:い|く)[^。]*隠/.test(s)) put(it, faceFact());
      if (id && !S.past) { const n = RE_NOSERVE.exec(s); const y = !n && RE_SERVE.exec(s); if (n) put(it, serveFact({ to: n[1] || '*', v: -1 })); else if (y && y[1] && (type === 'org' || person)) put(it, serveFact({ to: y[1], v: 1 })); }
      { const c = CONFINE.exec(s); if (c && (person || type === 'creature') && !S.past) { const p = S.C.filter((q) => q.kind === 'n' && q.ce <= c.index + 1).pop(); if (p && p.ce >= c.index - 1) { const at = p.ent && K.type(p.ent) === 'place' ? p.ent : null; if (at || p.c && /(?:森|山|塔|城|館|屋敷|島|村|町|里|谷|湖|泉|神殿|寺|社|砦|牢|地下|洞窟|部屋|街|都|海|水|結界|本)$/.test(p.c)) put(it, outFact({ at, words: at ? K.names(at) : [p.c] })); } } }
      // 4. 場所
      if (type === 'place' && !S.past) {
        const l = floors(s); const sb = S.C.find((c) => isSubj(c) && /^(?:は|が|も)/.test(c.p)); l.forEach((x) => { const t = s.slice(x.e); const bef = s.slice(0, x.s); if (/^(?:は|が|には|も)/.test(t)) { const r = predOf(S, chunkAt(S.C, x.s)); if (r && !GENROOM.test(r.c)) put(it, floorFact({ room: r.c, n: x.n })); return; } if (sb && sb.s < x.s) { if (!sb.ent && sb.c && !GENROOM.test(sb.c) && /^(?:に|。|$|だ|で(?:あ|す))/.test(t)) put(it, floorFact({ room: sb.c, n: x.n }), { owner: '', name: '' }); else if (sb.ent === id && /^(?:に|。|$|だ)/.test(t)) put(it, floorFact({ n: x.n })); return; } if (/^(?:。|$|、|に(?:ある|あり|入)|の(?:一室|一角|奥|角))/.test(t) && /(?:ビル|マンション|アパート|建物|館|塔|百貨店|駅|ホテル|の|^)(?:の)?$/.test(bef)) put(it, floorFact({ n: x.n })); });
        if (!/海(?:の|が|は)(?:な|見えな)|海から(?:遠|離)|内陸|海に(?:面|臨)|海沿い|海辺|港(?:の|が)ある|潮の香/.test(s)) { if (SEA_Y.test(s)) put(it, seaView(true)); else if (SEA_N.test(s)) put(it, seaView(false)); } else if (/海(?:の|が|は)(?:な|見えな)|海から(?:遠|離)|内陸/.test(s)) put(it, Object.assign(seaView(false), { key: 'sea2' }));
        const d = landOf(s); if (d && !(sb && sb.s < d.s && sb.ent !== id)) put(it, landFact(d));
        gates(s).slice(0, 2).forEach((x) => put(it, gateFact({ d: x.d, p: x.p, only: /だけ|のみ|しか|(?:一|ひと)つ|一カ所|一か所|一ヶ所|唯一/.test(s) || /正門|玄関/.test(x.p) })));
        const b = RE_BAN.exec(s); if (b) { const k = b[2] ? (b[2] === '男子' ? '男' : '女') : b[1].replace('子供', '子ども').replace('余所者', 'よそ者'); if (BANW[k]) put(it, banFact(k)); }
      }
      if (type === 'org' && it.field === 'base') { const b = K.byId[F.base]; const names = b ? K.names(F.base) : [str(F.base)]; const gs = new Set(); names.forEach((n) => { const g = seatOf(n); if (g) gs.add(g); }); if (b) { let q = K.byId[b.id].fields.parent; for (let g = 0; q && K.byId[q] && g < 6; g++) { const x = seatOf(K.name(q)) || seatOf(str(K.byId[q].fields.kind)); if (x) gs.add(x); names.push(...K.names(q)); q = K.byId[q].fields.parent; } } if (gs.size) put(it, seatFact({ names: names.filter(Boolean), gs: [...gs] })); }
      if (type === 'org') { const m = RE_SEXN.exec(s); if (m && toNum(m[2]) > 0) put(it, sexNone({ w: m[1].replace('子供', '子ども'), n: toNum(m[2]) })); }
      // 6. 月の形
      { const m = moonOf(s); if (m && id && !S.past) { const h = verbs(S).find((x) => x.vs > m.s && !x.neg && !x.cond); if (h) put(it, moonFact({ k: m.k, v: h.v })); } }
      // 7. 決してしないこと・代償
      if (!person && !S.past && STRONG.test(s) && id) verbs(S).forEach((h) => { if (!h.neg || h.cond || !STATE.test(h.v)) return; put(it, neverFact({ v: h.v, pot: h.pot })); });
      if (!person && COST.test(s) && !NEG.test(s.slice(s.search(COST)))) put(it, costFact({ words: id ? [] : (s.match(/魔法|魔術|術|呪文|奇跡|契約|能力|薬/g) || (it.label && /魔法|能力/.test(it.label) ? ['魔法', '魔術', '術'] : [])) }));
      // 8. 立場
      if (!person) { const x = stance(S); if (x && x.usual !== false && !S.past) put(it, stanceFact(x)); }
    }
    function whole() {}
    return { read, whole, kit: { mine, near, bySubj, has, held, quiet, tails, foreign, folk, predOf, nouned, isJob, jobOf, beenFact, restDay } };
  };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
