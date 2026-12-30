/*
 * 夢筆 — 照合の、広くきく読み方（言葉の表 js/crosswords.js を使う）
 *  設定の文と本文の文を、同じ読み方で「何の・何が・どうだ」の升目に分けて、升目どうしを比べる。
 *   1. 入れかわり … 同じ所に、同じ種類の別の言葉（父は大工 ↔ 父は左官）　2. 様子 … 反対の様子（澄んだ湖 ↔ 濁った湖）
 *   3. ある・ない … 無いはずのもの・あるはずのもの　4. 体の働き … 声が出ないのに叫んだ　5. だけ・してはならない
 *   6. どのくらいの間・何時・どれだけの割合で
 */
(function (NS) {
  'use strict';
  NS.CrossGen = function (X) {
    const { memo, ownerOf, all, re, RE_LIKE, RE_NEGAFTER, verbs, sameVerb, spans, near } = X;
    const J = NS.JaRead; const W = NS.CrossWords; const { link, headsFrom, isSubj, isPerson, chunkAt, norm, sameHead, toNum, NUM } = J;

    // ───── 升目に入れない、うすい言葉 ─────
    const THIN = /^(?:こと|もの|物|者|人|方|所|時|頃|日|今|中|内|外|前|後|横|隣|間|様子|姿|姿勢|気|手|声|名|名前|数|年|月|何|誰|自分|彼|彼女|男|女|子|子ども|少年|少女|老人|人物|主人公|一つ|二つ|一人|二人|全部|全員|両方|片方|最後|最初|途中|世界|場所|話|目|体|顔|心|力|本|部屋|家族|毎日|毎朝|毎晩|今日|昨日|明日|昔|一番|特徴|部分|感じ|言葉|理由|意味|関係|必要|問題|仕方|興味|自信|余裕|結果|方法|存在|事実|一度|二度|目立|大切|普通|種類|形)$/;
    const thick = (w) => !!w && !THIN.test(w) && !/^[〇零一二三四五六七八九十百千万0-9０-９]+(?:[人歳才つ年月日個本枚匹頭羽回度]|時間|時)?$/.test(w);
    /** 所の言葉のそろえ（出身・家業・建っている所・下の階） */
    const GROUPS = [['出身', '出身|出身地|生まれ|育ち|故郷|ふるさと|郷里|生家|生地|出'], ['家', '家|実家|生家|家業|店'], ['下の階', '下|階下|下の階|一階|真下'], ['上の階', '上|階上|二階|真上'], ['模様', '模様|文様|紋様|紋|紋章|家紋|印|刺青|入れ墨|タトゥー|絵|絵柄|柄|彫刻|刺繍|刻印|焼き印|マーク|透かし|細工'], ['所在', 'ある|建|立|位置|あ|広'], ['始まり', '始|開始|開演|始業|始発'], ['終わり', '終|終了|終演|閉店|閉門']];
    const groupOf = (w) => { const g = GROUPS.find((x) => new RegExp(`^(?:${x[1]})$`).test(w)); return g ? g[0] : ''; };
    const sameSlot = (a, b) => sameHead(a, b) || (!!groupOf(a) && groupOf(a) === groupOf(b));
    const isPred = (c) => c.kind === 'n' && (J.isCop(c) || (c.t === '' && (!c.next || !!c.brk)));
    /** 「それは」「こいつは」のように、文の前の方で、別の人や物を指しているか */
    const RE_DEMO = /(?:^|[、。])(?:これ|それ|あれ|こちら|そちら|あちら|ここ|そこ|あそこ|こいつ|そいつ|あいつ|だれ|誰|[こそあ]の(?:人|ひと|方|子|男|女|者))(?:は|が|も|こそ)[^。]*$/;
    const subjOf = (S, i) => { for (let k = i - 1; k >= 0; k--) { const c = S.C[k]; if (c.brk === '。') return null; if (isSubj(c) && /^(?:は|が|も)/.test(c.p)) return c; } return null; };
    /** まとまり i から右で、はじめの動きの言葉 */
    const verbOf = (S, i) => { for (let k = i + 1; k < S.C.length; k++) { const c = S.C[k]; if (S.C[k - 1].brk === '。') return null; if (c.kind === 'v') return c; if (c.kind === 'n' && c.x) return c; if (c.kind === 'h' && /^(?:あ[るりっ]|い[るた])/.test(c.t)) return c; } return null; };
    const NOT = /(?:で(?:は|も)|じゃ)(?:な[いかくけ]|あり?ませ)/;

    /** 種類の表にある言葉と、その言葉の入っている升目 */
    function cells(S) {
      return memo(S, 'gcells', () => {
        const out = []; const C = S.C;
        C.forEach((c0, i) => {
          const c = c0.kind === 'v' && c0.c && !c0.ent && /^[いりきちみし]/.test(c0.t) && W.WORDS.has(c0.c + c0.t[0]) && /^(?:$|だ|で|の|が|は|を|に|と|も|、|。|として)/.test(c0.t.slice(1)) ? Object.assign({}, c0, { kind: 'n', c: c0.c + c0.t[0], t: c0.t.slice(1), ce: c0.ce + 1, p: c0.t.slice(1) }) : c0; /* 羊飼い・船乗り */
          if (c.ent && !(S.setting && S.M.some((m) => m.weak && m.start - S.base === c.s)) || !c.c || c.kind === 'h') return;
          if (c.kind === 'v' && !/^(?:い|く|き|かった)$/.test(c.t) && !/^(?:な|に|の)/.test(c.t)) { if (c.c.length < 2) return; }
          W.locate(c.c, c.s).forEach((x) => {
            const h = { w: x.w, s: x.s, e: x.e, i, ks: x.ks, strong: [], near: [], at: [], self: '', p: c.p, pred: false, verb: null, only: /^(?:しか|だけ|のみ)/.test(c.p) || /^(?:しか|だけ|のみ)/.test(c.t) };
            if (!x.head && x.rest) { h.strong.push(x.rest); h.at.push(c.s); }
            if (x.w === '大分' && !/^(?:県|市|の(?:出|生|人|町|実家)|出身|生まれ|育ち|から|へ|弁)/.test(S.str.slice(x.e))) return; // 「だいぶ」
            const hs = headsFrom(C, i); h.own = !hs.length; let z = c; hs.forEach((q) => { z = q; if (q.ent) { h.self = q.ent; h.selfAt = q.s; } else if (q.c) { h.strong.push(q.c); h.at.push(q.s); } });
            if (isPred(z)) {
              h.pred = true; const sb = subjOf(S, z.i); h.subj = sb;
              if (sb) { if (sb.ent) { h.self = h.self || sb.ent; h.selfAt = sb.s; } else if (isPerson(sb) && !W.WORDS.has(sb.c) && !J.isPerson({ c: sb.c, t: '', kind: 'n' })) h.other = true; else { h.strong.push(sb.c); h.at.push(sb.s); h.top = sb.c; } } else h.free = true;
              if (RE_DEMO.test(S.str.slice(0, x.s))) h.other = true; h.quoted = /(?:だ|です|である|よ|ね|な|さ)と(?:か|も|は)?$/.test(z.t);
              h.not = NOT.test(z.t) || RE_NEGAFTER.test(z.t);
            } else { const v = verbOf(S, z.i); if (v) { h.verb = v.kind === 'v' || v.kind === 'n' ? v.c : ''; h.vt = (v.kind === 'n' ? v.x : v.t) + (v.brk ? '、' : ''); h.vp = z.p; h.vs = v.s; h.ve = v.e; h.not = X.NEG.test(h.vt); } }
            C.forEach((q) => { if (q === c || q.ent || q.kind !== 'n' || !q.c || hs.includes(q) || q === h.subj) return; if (Math.abs(q.i - i) > 6) return; h.near.push(q.c); (h.nat = h.nat || []).push(q.s); });
            h.strongT = h.strong.filter(thick).concat(h.strong.filter((w) => !thick(w) && groupOf(w))); h.nearT = h.near.filter(thick); out.push(h);
          });
        });
        return out;
      });
    }

    /** 「弓使いが」の人が、持ち主のことだと言えるか（同じ文で「カリンは…弓使いだ」のように言っている） */
    const K0 = (S, f, z) => S.C.some((c) => c.ent === f.owner && link(c) && headsFrom(S.C, c.i).includes(z)) || S.C.some((c) => c.ent === f.owner && z.next === c && /^(?:の|)$/.test(z.t));
    /** 「洋服を着た若い女が」の「洋服」から見た「女」：動きの言葉を通して、かかっていく先の人 */
    const relFolk = (S, i) => { let v = i; while (v < S.C.length && !S.C[v].brk && !(S.C[v].kind !== 'n' && link(S.C[v]))) v++; const h = S.C[v]; const z = h && h.kind !== 'n' && !h.brk && link(h) ? headsFrom(S.C, v).pop() : null; return z && z.kind === 'n' && !z.ent && (J.isPerson({ c: z.c, t: '', kind: 'n' }) || FOLKZ.test(z.c)) ? z : null; };
    const FOLKZ = /(?:使い|弾き|吹き|担ぎ|飼い|撃ち|乗り|見習い|師|士|者|員|人|女|男|子|客|兵|部下|仲間|団|隊|軍|会|組|族)$/;
    /** この文の i 番目のまとまりが、事がら f の持ち主のことか */
    function about(S, f, pos, loose) {
      if (!f.owner) return { id: '', how: 'world', sure: 1 };
      const o = ownerOf(S, pos, { types: f.types }); if (o && o.id === f.owner) return o;
      if (o && o.id && o.how === 'pos') return null;
      if (!loose) return null;
      { const j = chunkAt(S.C, pos); const hs = headsFrom(S.C, j); const z = hs.length ? hs[hs.length - 1] : S.C[j]; if (z && !z.ent && z.kind === 'n' && /^(?:は|が|も|に|を|と|から)/.test(z.p) && (isPerson(z) || J.isPerson({ c: z.c, t: '', kind: 'n' }) || /(?:使い|弾き|吹き|担ぎ|飼い|撃ち|乗り|見習い|師|士|者|員|人)$/.test(z.c)) && !(K0(S, f, z))) return null; }
      // 「洋服を着た若い女が、絹代の隣に」：かかる先の人が別にいれば、その人のこと
      if (relFolk(S, chunkAt(S.C, pos))) return null;
      const i = chunkAt(S.C, pos); const p = S.C[i - 1]; if (p && !p.brk && link(p) === 'の' && !p.ent && /(?:隣|別|他|ほか|向かい|よそ|ビル|店|家|屋敷|町|村|街|国|駅|相手|敵|客|市民)$/.test(p.c)) return null;
      const M = S.M.filter((m) => m.entryId && f.types(m.entryId)); if (M.some((m) => m.entryId === f.owner) && !M.some((m) => m.entryId !== f.owner)) return { id: f.owner, how: 'near', sure: 0.7 };
      if (!M.length && S.carry && S.carry.id === f.owner) return { id: f.owner, how: 'carry', sure: S.carry.sure }; const th = !M.length && (S.carries || []).find((x) => x.id === f.owner); return th ? { id: f.owner, how: 'carry', sure: th.sure } : null;
    }

    // ───── 1. 入れかわり ─────
    const MOTIFK = /^(?:生き物|花|木|天体|形|武器|果物|月の形)$/;
    /** 種類の名（知らせの文に使う） */
    const KNAME = { 木: '木の種類', 花: '花の種類', 仕事: '仕事', 店: '店の種類', 県: '土地', 国: '国', 身内: 'だれか', 体: '体の場所', 時: '時', 季節: '季節', 学問: '学ぶもの', 材料: '材料', 地形: 'ある場所', 水辺: 'ある場所', 続柄: 'きょうだいの順' };
    const relK = (a, b, k) => { let r = ''; a.forEach((x) => b.forEach((y) => { if (x.k !== y.k || (k && x.k !== k)) return; const q = W.relOf(x, y); if (q === 'same') r = 'same'; else if (q && r !== 'same') r = q; })); return r; };
    const EVER = /いつも|必ず|常に|つねに|決まって|きまって|毎日|ふだん|普段|しか|だけ|のみ/;
    const OWNK = /^(?:楽器|武器|乗り物)$/; const USE = /^(?:吹|弾|叩|構|抱|鳴|奏|膝|抜|振|引|放|背負|握|突|撃|投|乗|運転|走|飛び乗|担|手|取り出|肩|片手|研|磨|操縦|漕|またが|跨|置|拭|しま[いっ]|片付|手入れ|調律|組み立|練習)/;
    const RARE = /めずらしく|珍しく|今日(?:だけ|ばかり)|その日だけ|この日だけ|今回だけ|たまたま|代わりに|かわりに|仕方な|しかたな|借り|故障|壊れ|パンク|(?:いつも|ふだん|普段)(?:の[^、。]{1,8}(?:では|じゃ)な|と(?:は)?(?:違|ちが))|はじめて|初めて|(?:雨|雪|嵐|台風|風)(?:の日|が|で|だ)|見(?:た|て|か|え|つ|送)|眺め/;
    /** 「大工の兼公」「軍人の家族」のように、別の人や物につく言葉なら、持ち主のことではない種類 */
    const SELFK = /^(?:仕事|店|建物|学問|身内)$/; const FOLKW = /(?:使い|弾き|吹き|担ぎ|飼い|撃ち|乗り|見習い|教師|教授|先生|師|士|者|員|人)$/;
    const FORMERW = /^(?:元|もと|以前|前職|昔|前|本業|職業|仕事|本職|生業|稼業|職)$/;
    const swapFact = (h, k, more) => ({
      kind: h.top && thick(h.top) ? h.top : h.strongT[0] || KNAME[k] || k, key: `swap:${k}:${(h.strongT[0] || (h.self !== undefined && h.mineSelf ? 'self' : h.verb || ''))}`, gate: null, swap: k, soft: !!(more && more.soft),
      judge(S, f, K, out) {
        if (S.unreal || S.past && !h.former) return; const L = cells(S); if (!L.length) return; if (k === '服' && (RARE.test(S.str) || /(?:結婚|葬|卒業|入学|成人)式|披露宴|パーティ|舞踏会|晩餐会|仮装|祭り|デート|試着/.test(S.str))) return; // その日だけの服
        const said = (K.said && K.said[f.owner]) || null; const mot = h.strongT.some((w) => groupOf(w) === '模様');
        L.forEach((x) => {
          if (x.not || RE_LIKE.test(S.str.slice(x.e)) || /^と(?:、)?(?:呼|叫)/.test(S.str.slice(x.e)) || S.C[x.i].next && S.C[x.i].next.c === S.C[x.i].c) return; let r = relK(h.ks, x.ks, k);
          if (!r && mot && MOTIFK.test(k) && x.ks.some((y) => MOTIFK.test(y.k)) && x.strongT.some((w) => groupOf(w) === '模様')) r = 'other';
          if (!r || S.str.slice(x.s, x.e) === h.w && r !== 'same') return;
          // 同じ升目か
          const xTop = x.top && !FORMERW.test(x.top) ? x.top : ''; let lv = ''; let pos = x.s; const hit = (A, B) => A.some((a) => B.some((b) => sameSlot(a, b)));
          if (hit(h.strongT, x.strongT)) lv = 'bad';
          else if (h.mineSelf && ((x.pred && !xTop && !x.other) || (x.self && x.self === f.owner)) && !(SELFK.test(k) && !(x.own || x.strong.every((w) => /^(?:見習い|一人|ひとり|端くれ|卵|出身|代表|頭|長)$/.test(w))))) { if (x.quoted && !x.self) return; lv = x.quoted ? 'maybe' : 'bad'; }
          else if (hit(h.strongT, x.nearT)) lv = 'bad';
          else if (hit(h.nearT, x.strongT)) lv = 'maybe';
          else if (h.verb && x.verb && h.verb.length && sameVerb(h.verb, x.verb) && (h.vp || '')[0] === (x.vp || '')[0]) lv = h.only || h.ever ? 'bad' : 'maybe';
          else if (h.ownUse && x.verb && (USE.test(x.verb + (x.vt || '')) || /^(?:を)?(?:つがえ|番え)/.test(x.vt || '')) && /^(?:を|に|で)/.test(x.vp || '') && !(k === '乗り物' && RARE.test(S.str))) lv = 'maybe';
          else if (h.ownUse && x.pred && x.strongT.some((w) => /担当|奏者|使い|弾き|吹き/.test(w))) lv = 'bad';
          if (!lv) return; if (f.owner) { const w = ownerOf(S, x.s, { types: f.types }); if (w && (w.firm || w.other && w.at != null && typeof w.who === 'string' && X.RE_ANOTHER.test(w.who) && S.C[w.at] && isSubj(S.C[w.at]) && S.C[w.at - 1] && S.C[w.at - 1].ent && link(S.C[w.at - 1]) === 'の')) return; } /* 「陸の友人は」 */
          let o = about(S, f, x.s); const hc = S.C[x.i]; const hz = headsFrom(S.C, hc.i).pop(); if (hz && !hz.ent && hz.kind === 'n' && !isPred(hz) && (isPerson(hz) || FOLKW.test(hz.c)) && /^(?:は|が|も|に|を|と|から|へ|って|さえ)/.test(hz.p) && !K0(S, f, hz)) return; { const rz = hc.kind === 'n' && /^(?:を|に|で)/.test(hc.p) && relFolk(S, hc.i); if (rz && /^(?:は|が|も|に|を|と|から|へ)/.test(rz.p) && !K0(S, f, rz)) return; } const folk = isSubj(hc) && !hc.ent && (isPerson(hc) || FOLKW.test(hc.c)) && !K0(S, f, hc); if (!o) for (const q of x.at.concat(x.selfAt != null ? [x.selfAt] : [], folk ? [] : x.nat || [])) { o = about(S, f, q); if (o) break; }
          if (!o && lv === 'bad') o = about(S, f, x.s, true); if (!o) return; S.o = o;
          if (r === 'same') { out('same', x.s, x.e); return; }
          if (said && x.ks.some((y) => said.some((z) => W.relOf(z, y) === 'same' && z.k === y.k))) return;
          if (L.some((y) => y !== x && !(x.pred && x.strongT.includes(y.w)) && relK(h.ks, y.ks, k) === 'same')) return; /* 「玲の車は、スポーツカーだ」の車は、数えない */
          const xf = !!S.past || S.str[x.s - 1] === '元' || /(?:元は|もとは|もともとは?|以前は|前は|昔は|かつては)(?:、)?(?:[^、。]{0,4}の)?$/.test(S.str.slice(0, x.s)); if (!!h.former !== xf) return;
          out(lv, pos, x.e);
        });
      },
    });

    // ───── 2. 様子 ─────
    function axes(S) {
      return memo(S, 'gaxes', () => {
        const out = []; W.AXES.forEach((t) => {
          if (!t.any.test(S.str)) return;
          [[t.p, 1], [t.n, -1]].forEach(([r, v]) => all(r, S.str).forEach((m) => {
            const s = m.index; const e = s + m[0].length; const C = S.C; const i = chunkAt(C, s); let c = C[i]; if (S.M.some((q) => q.start - S.base < e && q.end - S.base > s)) return;
            let k = i; while (k < C.length - 1 && C[k].e < e) k++; const last = C[k]; const tail = S.str.slice(e, last.e); const neg = /^(?:は|も)?(?:な[いかくけ]|ありませ)/.test(tail) && !/な$/.test(m[0]);
            const h = { ax: t[0], v: neg ? -v : v, s, e, w: m[0], i, head: '', self: '', type: 'pred' }; let hd = null;
            // 頭の言葉：言い方の中に頭の言葉があるとき（「水が涸れ」）は、その左から
            const n = C[k + 1]; const adn = !last.brk && n && n.kind === 'n' && link(last) && !/^(?:く|に)/.test(S.str.slice(e, e + 1)) && !/く$/.test(S.str.slice(s, last.e));
            if (adn) { h.type = 'adn'; hd = n; let g = 0; while (hd && !hd.ent && THIN.test(hd.c) && link(hd) && hd.next && g++ < 3) hd = hd.next; } else { if (/く$|に$/.test(S.str.slice(s, last.e)) && n && n.kind === 'v') h.type = 'adv'; hd = subjOf(S, i) || (isSubj(c) && c.ce <= s ? c : null); if (isSubj(c) && c.ce <= s && !hd) hd = c; }
            if (hd) { h.at = hd.s; if (hd.ent) h.self = hd.ent; else h.head = hd.c; } else h.free = true;
            out.push(h);
          }));
        }); return out;
      });
    }
    const HARD = /^(?:大きさ|太さ|厚さ|硬さ|切れ味|澄み方|土地の実り|毒|匂いの有無|動き|水の有無|枯れ方|凍り方|欠け方|鳴り方|人の有無|珍しさ|速さ|効き目|安全さ|静かさ|明るさ|深さ)$/;
    const axisFact = (h, head, self) => ({
      kind: head || h.ax, key: `axis:${h.ax}:${self ? 'self' : norm(head)}`, gate: null, axis: h.ax,
      judge(S, f, K, out) {
        if (S.unreal || S.past) return; const L = axes(S); if (!L.length) return; if (/^(?:明るさ|静かさ|人の有無|匂い|湿り気|広さ|安全さ)$/.test(h.ax) && /(?:を|から)(?:、)?(?:ようやく|やっと|ついに)?(?:抜け(?!道|穴)|出(?:る|た|て)と?|離れ|後に)/.test(S.str)) return; /* そこを出たあとのこと */
        L.forEach((x) => {
          if (x.ax !== h.ax || RE_LIKE.test(S.str.slice(x.e)) || h.ax === '大きさ' && x.head === '声' && x.type !== 'pred') return; let ok = false; // 声の大きい人も、「小さな声で」話すことはある
          if (self) ok = x.self === f.owner || (!x.head && !x.self) || (!!x.head && ((K.selfWords[f.owner] && K.selfWords[f.owner].has(x.head)) || (W.STATES.test(h.ax) && !!h.inner && sameHead(h.inner, x.head)) || h.ax === '塩気' && /^(?:水|湖水|湖|波|川|池|泉)$/.test(x.head))); else ok = !!x.head && sameHead(head, x.head) || (!!h.inner && !!x.head && sameHead(h.inner, x.head));
          if (!ok) return; const o = about(S, f, x.at != null ? x.at : x.s) || about(S, f, x.s, true); if (!o) return; S.o = o;
          if (x.v === h.v) { out('same', x.s, x.e); return; } if (/今日|今夜|今朝|その日|この日|その夜|珍しく|めずらしく|急に|突然|いつになく|次第に|だんだん|みるみる|(?:に|く)なっ/.test(S.str)) return;
          out(x.type === 'adv' ? 'maybe' : HARD.test(h.ax) || W.STATES.test(h.ax) && self ? 'bad' : 'maybe', x.s, x.e);
        });
      },
    });

    // ───── 3. ある・ない ─────
    const RE_NONE = /^(?:が|は|も|の|を|って|すら|さえ|など|なんて|なんか|らしい.{1,3}(?:も|は))?(?:、)?(?:ひとつ|一つ|一本|一人|ひとり|一枚|一滴|ひとかけら|一匹|一羽|一軒|どこにも|まったく|全く|もう|ほとんど|まだ|一切|いっさい|誰も|どこを探しても)*(?:も|さえ|すら)?(?:、)?(?:な(?:い|く(?!な)|か(?!ら)|し(?![とた])|き|ん)|無(?:い|く|か)|(?:(?:棲|住)(?:んで|みついて)|生息して|泳いで|暮らして|生えて|咲いて)?い(?:な(?:い|く|か)|ませ)|存在し(?:な|ま)|見当たら|見(?:え|つから)な|ありませ|(?:持|も)た(?:な|ず)|おら(?:ず|ぬ|な)|おりませ|置いて(?:い)?な|付いて(?:い)?な|ついて(?:い)?な|描かれて(?:い)?な|書かれて(?:い)?な)/;
    const SKIPN = /^(?:事|訳|為|風|色|点|件|様|気持ち|気分|気持|考え|考|噂|評判|答え|答|当人|相手|例|数人|多く|大勢|余地|見当|挨拶|具合|模様|事件|出来事|用意|支度|関心|間違い|違い|仕方|遠慮|容赦|心配|迷い|ためらい|悪気|悪意|用|用事|時間|暇|金|お金|元気|勇気|理由|証拠|記憶|覚え|罪|例外|身寄り|身内|友達|友人|仲間|意識|感情|表情|愛想|欲|望み|夢|希望|未練|後悔|家|血|命|返事|言葉|音|気配|人気|人影|動き|変化|隙|際限|限り|終わり|果て|味|匂い|勝ち目|逃げ場|行き場|道|術|手段|他|次|今|昔|一人|誰|何)$/;
    /** 名前のところを□にした文（「探偵事務所」の「探」を、さがすと読まないように） */
    const bareStr = (S) => memo(S, 'gbare', () => { let t = S.str; S.M.forEach((m) => { const s = m.start - S.base; const e = m.end - S.base; if (s >= 0 && e <= t.length) t = t.slice(0, s) + '□'.repeat(e - s) + t.slice(e); }); return t; });
    const EXCL = /探(?![偵検索知])|捜(?!査)|欲し|ほし(?:い|が)|作(?:ろ|り|る|っ)|造|つくる|建て(?:よ|る)|描|想像|思い(?:描|浮)|話|噂|昔|かつて|なくな|なくし|失|壊|奪|盗|願|求|憧|代わり|もしも|あれば|いれば/;
    const exists = (S) => memo(S, 'gex', () => S.C.map((c, i) => { if (c.ent || c.kind === 'v' && !/^(?:が|は|も)/.test(c.t) || !c.c || !thick(c.c)) return null; const none = RE_NONE.test(S.str.slice(c.ce)) || /^も(?:、)?[一-龠ァ-ヴーぁ-ん]{1,8}も(?:、)?(?:な(?:い|か|く)|ありませ|見当たら)/.test(S.str.slice(c.ce)); return { c, i, w: c.c, none, p: c.p || c.t, s: c.s, e: c.ce }; }).filter(Boolean));
    const existFact = (w, has) => ({
      kind: w, key: 'has:' + w, gate: null, exist: has,
      judge(S, f, K, out) {
        if (S.unreal || S.past) return; if (!has && S.M.some((m) => m.entryId === f.owner && /^を(?:抜け|出|離れ|過ぎ|越え|あと|後|振り返)/.test(S.str.slice(m.end - S.base)))) return;
        exists(S).forEach((x) => {
          if (!(sameHead(w, x.w) || W.isa(x.w, w))) return;
          if (has) { if (!x.none || !sameHead(w, x.w)) return; const o = about(S, f, x.s, true); if (!o || /もう|今は|いまは|なくな|だけ|ばかり|ここ|そこ/.test(S.str)) return; S.o = o; out(o.how === 'carry' ? 'maybe' : 'bad', x.s, Math.min(S.str.length, x.e + 4)); return; }
          if (x.none) { const o = about(S, f, x.s, true); if (o) { S.o = o; out('same', x.s, x.e); } return; }
          if (!/^(?:が|は|も|を|に|で|から|へ|の|と|たち)/.test(x.p) || EXCL.test(bareStr(S))) return; const v = verbOf(S, x.i); if (v && X.NEG.test((v.x || v.t) + (v.brk ? '、' : ''))) return;
          if (/^の/.test(x.p) && x.c.next && /^(?:代わり|かわり|話|噂|うわさ|夢|絵|跡|跡地|計画|建設|写真|歴史|資金|設計図|必要|予定|ほう|方|よう|こと|名|名前|知識|勉強|本|歌|伝説|存在|ない|なく|類|たぐい|人|者|者たち|国|町|街|村)/.test(x.c.next.c || x.c.next.t)) return;
          const o = about(S, f, x.s, true); if (!o) return; S.o = o; out(o.how === 'carry' && o.sure < 0.7 ? 'maybe' : 'bad', x.s, x.e);
        });
      },
    });

    // ───── 4. 体の働き ─────
    const ABLE = [
      ['声', /声(?:が|を|は|も)(?:出(?:な|せな|ず)|失|奪われ)|口(?:が|を)(?:き[けか]な|利[けか]な|聞けな)|(?:話|しゃべ|喋)(?:せな|れな|ることができな|ることのできな)|言葉を(?:失|話せな|しゃべれな|奪われ)/, /叫(?:ん|び|ぶ)|怒鳴(?:っ|り|る)|(?:(?:小さ|大き)な|(?:低|高|か細|優し|冷た|明る)い|(?:かすれ|澄ん|震え|しわがれ)[たるだ])声で(?!は|(?:、)?(?:呼ばれ|言われ|話しかけられ|名を))|ささや(?:い|き|く)|囁(?:い|き|く)|つぶや(?:い|き|く)|呟(?:い|き|く)|しゃべ(?:っ|り|る)|喋(?:っ|り|る)|歌(?:っ|い|う)|(?:大声|声)(?:を|で)(?:あげ|上げ|出し|張り上げ|かけ|掛け|立て)|と(?:、[^、。]{1,8}(?:は|が))?(?:言っ|答え|返し|尋ね|訊い|聞い|言い|名乗)|おしゃべり/g],
      ['耳', /耳(?:が|は|の|も)(?:まったく|全く|)?聞こえ(?:な|ず)|(?:何も|音が)聞こえな/, /(?:音|声|足音|物音|歌|話|鐘)(?:を|が|に)?(?:聞い|聞き|聞こえ|耳を)|耳を(?:澄ま|すま|そばだて|傾け)|聞き(?:つけ|とがめ|分け|入)|耳に(?:入|した|届)/g],
      ['目', /(?:両目|両眼|目|眼)(?:が|は|の|も)(?:まったく|全く|ほとんど|)?(?:見え(?:な|ず)|不自由|退化)|盲目|失明|光を失っ/, /(?:を|が|へ|に)(?:じっと|ちらりと|そっと|まじまじと)?(?:見(?:た|つめ|上げ|下ろ|渡|つけ|回|やっ|入っ|てい|守)|眺め|睨|にらみ|にらん)|目(?:を(?:凝ら|細め|見開)|に(?:入|と(?:ま|め))|で追)|(?:大きな|鋭い|赤い|黒い|光る|澄んだ)(?:目|瞳|眼)|(?:本|手紙|字|文字|新聞)を読/g],
      ['両腕', /(?:右|左)(?:腕|手)(?:が|を|は|の)(?:な(?:い|く)|失|切り落と|もがれ)|片腕|隻腕/, /両(?:手|腕|の(?:手|腕|掌|手のひら))/g],
      ['足', /足(?:が|を|は)(?:不自由|悪(?:い|く)|動かな|な(?:い|く)|失|利かな|きかな)|歩(?:けな|くことができな)|車椅子|車いす|杖(?:を(?:使|つい|手放)|が(?:手放|な(?:い|け))|なしでは)/, /駆け(?:出|上が|下り|寄|抜け|込|回|付)|(?:^|[^一-龠])走(?:っ|り|る)|飛び跳ね|とび跳ね|跳ね回|軽(?:い|やかな)足(?:ど|取)り|スキップ|全速力|飛び降り|踊(?:っ|り)/g],
      ['歯', /歯(?:が|は|の|も)(?:ほとんど|一本も|もう|)?(?:な(?:い|く)|抜け落ち)/, /(?:白い|きれいな|丈夫な|鋭い|真っ白な|並びの(?:いい|よい)|揃った)歯|歯(?:を(?:見せ|むき|剥き|食いしば|磨)|並び)|噛み(?:砕|ちぎ|切)/g],
      ['毛', /(?:髪|毛|体毛)(?:が|は|の|も)(?:一本も|まったく|)?(?:な(?:い|く)|生えて(?:い)?な)|無毛|スキンヘッド|禿げ|坊主頭|つるつるの頭|髪を剃|頭を剃|剃り上げた頭/, /髪(?:を|が|は)(?:かき上げ|かきあげ|とか|梳|なびか|なびい|揺れ|束ね|結|乱れ|伸び|垂れ|なで|撫で)|(?:長い|黒い|ふさふさの|豊かな|茶色い|赤い|白い|金色の|まっすぐな)(?:髪|毛)|(?:金|黒|銀|茶|赤|白)髪|毛(?:に(?:覆|おお|包)|並み|むくじゃら|を逆立)|たてがみ|三つ編み|前髪/g],
      ['鼻', /鼻が(?:利か|きか)な|匂いが(?:わか|分か)らな|嗅覚が(?:な|失)/, /匂い(?:を|に)(?:嗅|かぎ|かい|気づ)|鼻を(?:ひくつ|くんくん)/g],
      ['眠り', /眠(?:らな|れな|る必要がな|りを必要と)|睡眠(?:を|は|が)(?:必要と|いら|要ら|とらな)/, /眠(?:っ(?:た|て)|り(?:こ|込|に落))|寝(?:入|てい|息)|うたた寝|居眠り|昼寝/g],
      ['体', /(?:体|身体|肉体|実体|からだ)(?:が|を|は)(?:な(?:い|く)|持た(?:な|ず)|もた)|声だけの/, /(?:手|指|指先|足|腕|顔|頬|肩|膝|拳|唇)(?:を|で|が|に)(?:伸|振|組|触|つか|掴|握|かけ|当て|つい|差し|動|鳴|上げ|置|広|曲げ|引|押|叩|ほころ|赤|染)|(?:細い|白い|小さな|長い|大きな|冷たい|温かい|あたたかい)(?:手|指|指先|腕|足|肩|背中|唇|手のひら)(?=で|を|が|に)|(?:手|指|指先|足|肩|膝)で(?:、)?(?=[^。]{1,14}(?:た|る)(?:。|$))/g],
      ['顔', /顔(?:を|は)(?:黒い|白い|)?(?:布|仮面|面|覆面|頭巾|包帯|ベール|ヴェール)(?:で|に)(?:隠|覆|おお|包)|(?:仮面|覆面|お面|面)を(?:外さ|取ら|はずさ|脱が|決して)|素顔を(?:見せ|誰も|見た|知)|素顔は(?:誰も|知られ)/, /素顔(?:の(?:まま|男|女)|で(?!は)|を(?:さら|見せ(?!な)))|顔を(?:さらし|あらわに|むき出し)/g],
    ];
    const ableFact = (a) => ({
      kind: a[0] === '両腕' ? '腕' : a[0], key: 'able:' + a[0], gate: new RegExp(a[2].source),
      judge(S, f, K, out) {
        if (S.unreal || S.past) return;
        all(a[2], S.str).forEach((m) => { const e = m.index + m[0].length; if (/^(?:な[いかくけ]|ようとし|そうに|(?:ら|れ|せ|え|け|め|て|ね|べ|げ)な[いかくけ]|たかった|ふり|真似|まね)/.test(S.str.slice(e, e + 6)) || a[1].test(S.str) && /(?:な|ず)/.test(S.str.slice(m.index, e + 4))) return; const i = m.index + (/^(?:を|が|へ|に|と|[^一-龠])/.test(m[0]) ? 0 : 0); let o = about(S, f, i); if (!o && a[0] === '体') return; if (!o) return; S.o = o; out(o.how === 'carry' ? 'maybe' : 'bad', m.index, e); });
        if (a[0] === '声' && S.dlg && S.speaker === f.owner && S.str.replace(/[^ぁ-んァ-ヴ一-龠]/g, '').length > 1) { S.o = { id: f.owner, how: 'subj', sure: 0.8 }; out('maybe', 0, S.str.length); }
      },
    });

    // ───── 5. だけ・してはならない ─────
    const RE_BAN = /ては(?:なら|いけ|だめ|駄目|ならぬ)|では(?:なら|いけ|だめ|駄目)|禁じられ|禁じてい|禁止|ご法度|御法度|許され(?:な|ず)|べからず|まじき|してはなら|禁忌|厳禁/;
    /** 決まりの中の、動きと目当て */
    const banFact = (b) => ({
      kind: '決まり', key: `ban:${b.v}:${b.obj}`, gate: null, soft: true,
      judge(S, f, K, out) {
        if (S.unreal || S.past) return; if (RE_BAN.test(S.str) || /ほど|ように言|掟|決まり|規則/.test(S.str) || /血相|顔色を変え|怒鳴|叱|とがめ|咎め|青ざめ|慌てて(?:止|駆|飛)|あわてて(?:止|駆|飛)|掟|決まり|破っ/.test(S.after || '')) return;
        verbs(S).forEach((h) => {
          if (h.neg || h.cond || !(sameVerb(b.v, h.v) || (b.v === '出' && /^(?:抜|抜け|脱|逃|忍)/.test(h.v))) || b.caus && !/^[かがさたなばまらわ]?(?:させ|せ)/.test(h.t)) return;
          if (b.obj && !h.objs.some((o) => sameHead(o.w || o.c, b.obj) || W.isa(o.w || o.c, b.obj)) && !S.C.some((c) => sameHead(c.c, b.obj))) return;
          const need = b.near.filter((w) => !b.obj || !sameHead(w, b.obj)); if (need.length && !need.some((w) => S.C.some((c) => sameHead(c.c, w) || W.fit(c.c, w) === 'same') || S.str.includes(w))) return;
          if (!b.obj && !need.length) return; S.o = { id: f.owner, how: 'world', sure: 1 }; const o = h.objs.find((q) => b.obj && sameHead(q.w || q.c, b.obj)); const c = o && S.C[o.i]; out('maybe', c && h.s - c.ce <= 6 ? c.s : h.s, h.e, '決まりを破る場面なら、このままで大丈夫です');
        });
      },
    });
    /** 「魔法を使えるのは女だけ」 */
    const SEXW = { 女: '女|女性|少女|娘|婦人|魔女|老婆|女たち', 男: '男|男性|少年|青年|老人|男たち|若者' };
    const onlySexFact = (g, act) => ({
      kind: 'できる人', key: 'onlysex:' + act, gate: new RegExp(SEXW[g === '女' ? '男' : '女']),
      judge(S, f, K, out) {
        if (S.unreal || !new RegExp(act).test(S.str)) return; const ng = g === '女' ? '男' : '女'; all(re(`(?:${SEXW[ng]})(?:たち)?(?=の${act}(?:使い|師|士|遣い)|(?:が|は|も)(?:、)?[^、。]{0,8}(?:${act === '魔法' ? '魔法|魔術|呪文' : act})(?:を|で|が|の[^、。]{1,5}を)?(?:、)?[^、。]{0,6}(?:使|唱|操|放|かけ|掛け|習|学|覚|発動|扱|得意|灯|起こ|消|治|癒|呼|開|動か|作|飛))|${act}(?:使い|師|士|遣い)の(?:${SEXW[ng]})`), S.str).forEach((m) => { if (/な(?:い|く|か)/.test(S.str.slice(m.index))) return; S.o = { id: f.owner, how: 'world', sure: 1 }; out('bad', m.index, m.index + m[0].length); });
      },
    });

    // ───── 6. 割合・長さ・時刻 ─────
    /** 「週に三日」「毎晩」「百年に一度」→ 一日あたりの回数 */
    const PERD = { 日: 1, 一日: 1, 晩: 1, 一晩: 1, 週: 7, 一週間: 7, 週間: 7, 月: 30, ひと月: 30, 一か月: 30, か月: 30, ヶ月: 30, カ月: 30, 年: 365, 一年: 365 };
    const RE_RATE = re(`(?:(${NUM})?(日|週間?|月|か月|ヶ月|カ月|年|晩)|(一日|一晩|一週間|ひと月|一か月|一年))に(?:は)?(?:、)?(?:だいたい|およそ|ほぼ|たった|わずか)?(${NUM})(回|度|日)|毎(日|朝|晩|夜|週|月|年)|隔週|一日おき|(${NUM})日おき`);
    const rates = (S) => memo(S, 'grate', () => all(RE_RATE, S.str).map((m) => { let r; let per = ''; if (m[6]) { per = m[6]; r = 1 / ({ 日: 1, 朝: 1, 晩: 1, 夜: 1, 週: 7, 月: 30, 年: 365 })[m[6]]; } else if (m[0] === '隔週') r = 1 / 14; else if (m[0] === '一日おき') r = 0.5; else if (m[7]) r = 1 / (toNum(m[7]) + 1); else { const u = (m[1] ? toNum(m[1]) : 1) * (PERD[m[2] || m[3]] || 1); r = toNum(m[4]) / u; } return { r, per, s: m.index, e: m.index + m[0].length }; }).filter((x) => x.r > 0));
    /** 「集まる」と「開かれる」：集まりは、どちらの言葉でも言う */
    const RE_MEET = /^(?:集ま|集い|開か|催さ|行わ|招集|召集|会合)/; const meets = (w) => RE_MEET.test(w);
    const rateFact = (h, slots) => ({
      kind: '回数', key: 'rate:' + slots.slice(0, 2).join('・'), gate: /に|毎|隔週|おき/,
      judge(S, f, K, out) {
        if (S.unreal || S.past) return; rates(S).forEach((x) => {
          if (!f.owner && S.C.some((c) => c.i > 0 && !c.ent && /[船艦城村町国寺里島宿館]$/.test(c.c) && slots.some((w) => sameHead(w, c.c)) && link(S.C[c.i - 1]) === 'の' && S.C[c.i - 1].kind === 'n' && !S.C[c.i - 1].ent && !/^(?:この|その|うち|我々|われわれ|僕ら|俺たち|私たち)$/.test(S.C[c.i - 1].c))) return; /* 軍の船では */
          const mineW = S.C.filter((c) => c.c && !c.ent).map((c) => c.c); const lone = S.C.filter((c) => c.kind === 'v' && c.c.length === 2).map((c) => c.c[1]); const hit = slots.some((w) => mineW.some((q) => sameHead(w, q) || sameVerb(w, q)) || lone.some((q) => sameVerb(w, q)) || meets(w + 'ま') && S.C.some((c) => c.kind === 'v' && meets(c.c + c.t))); if (!hit) return; const o = about(S, f, x.s, true); if (!o) return; S.o = o;
          out(x.r / h.r < 1.7 && h.r / x.r < 1.7 ? 'same' : 'bad', x.s, x.e);
        });
      },
    });
    /** 「演奏には十二分かかる」「三日眠る」 */
    const TAKE = [['かかる', /^(?:も|は|ほど|くらい|ばかり)*(?:、)?(?:かか(?:る|り|っ)|掛か|要(?:する|し))/], ['眠る', /^(?:も|は|ほど|くらい|のあいだ|の間|間)*(?:、)?(?:目を覚ま|目覚め|眠(?:る|り|っ)|意識が戻|起き)/], ['続く', /^(?:も|は|ほど|くらい|のあいだ|の間)*(?:、)?(?:続(?:く|い|け)|つづ(?:く|い)|燃え(?:続|つづ)|降り(?:続|つづ))/], ['もつ', /^(?:も|は|ほど|くらい|しか|で)*(?:、)?(?:効|切れ|(?:持|も)(?:つ|た|ち)|消え)/]];
    const takes = (S) => memo(S, 'gtake', () => spans(S).map((x) => { const a = S.str.slice(x.e); const t = TAKE.find((q) => q[1].test(a)) || (/^(?:ほど|くらい)?(?:で|後に|のち)(?:、)?/.test(a) ? TAKE.find((q) => q[1].test(a.replace(/^(?:ほど|くらい)?(?:で|後に|のち)(?:、)?/, ''))) : null); return t ? { act: t[0], lo: x.lo, hi: x.hi, d: x.d, s: x.s, e: x.e } : null; }).filter(Boolean));
    const takeFact = (h) => ({
      kind: 'かかる時間', key: 'take:' + h.act, gate: /秒|分|時|日|週|月|年|晩|刻/,
      judge(S, f, K, out) { if (S.unreal || S.past) return; takes(S).forEach((x) => { if (x.act !== h.act) return; const o = about(S, f, x.s, true); if (!o) return; S.o = o; out(near(x, h, 0.25) ? 'same' : 'bad', x.s, x.e); }); },
    });
    /** 時刻：七時・九時十五分・夜四つ・暮れ六つ */
    const RE_CLOCK = re(`(午前|午後|朝(?:の)?|夜(?:の)?|昼(?:の)?|夕方(?:の)?|暮れ|明け|未明の)?(${NUM})(?:時(?!間|代|々|期)(?:(${NUM})分|(半))?|(つ)(?:半)?(?=(?:の鐘|に|を|まで|から|頃|ごろ|時|過ぎ)))`);
    const clocks = (S) => memo(S, 'gclock', () => all(RE_CLOCK, S.str).map((m) => { const p = m[1] || ''; const n = toNum(m[2]); if (m[5]) { if (!/^(?:夜|暮れ|明け|昼|朝)/.test(p)) return null; return { old: true, v: p.replace(/の$/, '') + n, n, s: m.index, e: m.index + m[0].length }; } if (!(n >= 0 && n <= 30)) return null; let h = n + (m[3] ? toNum(m[3]) / 60 : m[4] ? 0.5 : 0); if (/午後|夜|夕方/.test(p) && h < 12) h += 12; return { h, p, s: m.index, e: m.index + m[0].length }; }).filter(Boolean));
    const DAYP = [['早朝', 4, 7], ['明け方', 4, 6], ['夜明け', 4, 6], ['朝', 5, 10], ['午前', 6, 12], ['昼前', 10, 12], ['昼過ぎ', 12, 15], ['昼', 11, 15], ['正午', 11, 13], ['午後', 12, 17], ['夕方', 16, 19], ['夕暮れ', 16, 19], ['日暮れ', 16, 19], ['日没', 17, 19], ['夜', 18, 28], ['深夜', 22, 28], ['真夜中', 23, 27], ['夜中', 22, 28]];
    const RE_DAYP = /(早朝|明け方|夜明け|昼過ぎ|昼前|正午|午前|午後|夕方|夕暮れ|日暮れ|日没|真夜中|深夜|夜中|(?<![一-龠毎今])朝|(?<![一-龠毎今])昼|(?<![一-龠毎今])夜)(?:を(?:過ぎ|回|まわ|すぎ)(?:って|て)|(?:も)?(?:早く|遅く))?(から|まで|に(?:は|も)?|しか)/g;
    /** 「湯屋は朝から開いている」「店が開くのは昼を過ぎてから」 */
    const parts = (S) => memo(S, 'gparts', () => { const vb = /開(?:く|い|き|け|店|門)|始ま|営業|やって(?:い|る)/.exec(S.str); const vc = /閉ま|閉じ|閉め|閉店|閉門|終わ/.exec(S.str); if (!vb && !vc) return []; return all(RE_DAYP, S.str).map((m) => { const p = DAYP.find((q) => q[0] === m[1]); const act = /^まで/.test(m[2]) ? (vb ? '終わる' : '') : /^から/.test(m[2]) ? (vb ? '始まる' : '') : vb && !vc ? '始まる' : vc && !vb ? '終わる' : ''; return act ? { act, lo: p[1], hi: p[2], s: m.index, e: m.index + m[0].length, after: /過ぎ|回|まわ|すぎ|遅/.test(m[0]) } : null; }).filter(Boolean); });
    const partFact = (h, slots) => ({
      kind: '時間帯', key: 'part:' + h.act + ':' + (slots[0] || ''), gate: /朝|昼|夜|夕|午前|午後|正午|日暮れ|日没|明け方|時/,
      judge(S, f, K, out) {
        if (S.unreal || S.past || /今日|今朝|その日|この日|祭|特別|珍しく|めずらしく/.test(S.str)) return; if (slots.length && !slots.some((w) => S.C.some((c) => sameHead(c.c, w)))) return;
        parts(S).concat(clockActs(S).filter((x) => !x.old).map((x) => ({ act: x.act, lo: x.h - 0.01, hi: x.h + 0.01, s: x.s, e: x.e }))).forEach((x) => { if (x.act !== h.act) return; const o = about(S, f, x.s, true); if (!o) return; S.o = o; const off = x.lo > h.hi - (x.after ? 1 : 0) || x.hi < h.lo; out(off ? 'bad' : 'same', x.s, x.e); });
      },
    });
    const CLACT = [['始まる', /^(?:ちょうど|きっかり)?(?:から(?!の)|に(?:は)?(?:、)?(?:始|開(?:く|き|い|店|門|演|館)|はじ)|開(?:店|門|演|館)|始(?:業|発))/], ['終わる', /^(?:ちょうど|きっかり)?(?:まで|に(?:は)?(?:、)?(?:終|閉|しま)|閉(?:店|門|館)|(?:で|には)(?:終|閉))/], ['起きる', /^(?:ちょうど|前|過ぎ|ごろ|頃)?に(?:は)?(?:、)?(?:起き|目を覚ま)/], ['寝る', /^(?:ちょうど|前|過ぎ|ごろ|頃)?に(?:は)?(?:、)?(?:寝|眠|床に)/], ['帰る', /^(?:ちょうど|前|過ぎ|ごろ|頃)?に(?:は)?(?:、)?(?:帰|家に帰)/], ['集まる', /^(?:ちょうど|きっかり)?に(?:は)?(?:、)?(?:集|出発|発|出)/], ['止まる', /^(?:ちょうど|きっかり)?(?:を(?:指|さ)し(?:た|て)|で(?:、)?(?:止|と))/]];
    const clockActs = (S) => memo(S, 'gclact', () => clocks(S).map((x) => { const a = CLACT.find((q) => q[1].test(S.str.slice(x.e))); return a ? Object.assign({ act: a[0] }, x) : null; }).filter(Boolean));
    const clockFact = (h, slots) => ({
      kind: '時刻', key: 'clock:' + h.act + ':' + (slots[0] || ''), gate: /時|つ/,
      judge(S, f, K, out) {
        if (S.unreal || S.past) return; clockActs(S).forEach((x) => {
          if (x.act !== h.act || !!x.old !== !!h.old) return; if (slots.length && !slots.some((w) => S.C.some((c) => sameHead(c.c, w)))) return; const o = about(S, f, x.s, true); if (!o) return; S.o = o;
          const same = h.old ? x.v === h.v : Math.abs(x.h - h.h) < 0.05 || (!x.p || !h.p) && Math.abs((x.h % 12) - (h.h % 12)) < 0.05; out(same ? 'same' : 'bad', x.s, x.e);
        });
      },
    });

    // ───── 設定の文から、事がらを作る ─────
    const VAGUE = /かもしれ|らしい|という噂|と噂|だろう|夢を見|と言われ|とされ|伝説/;
    /** その持ち主の設定に出てくる、種類の表の言葉ぜんぶ（本文にそれが出てきても、知らせない） */
    function saidOf(K, e, texts) { const out = []; texts.forEach((t) => { X.words(t).forEach((w) => W.locate(w, 0).forEach((x) => x.ks.forEach((k) => { if (k.path) out.push(k); }))); }); K.said = K.said || Object.create(null); K.said[e.id] = out; }

    function read(S, it, e, put, K) {
      if (VAGUE.test(S.str) || /^(?:月の名前|曜日|お金|単位|年号|使わない言葉)/.test(it.label || '')) return; const id = e ? e.id : ''; const type = e ? e.type : 'world'; const person = type === 'character'; const former = /(?:^|[、。])元(?![気日旦々来金素])|元(?=[一-龠ァ-ヴ])|もとは|もともと|かつて|以前は|昔は/.test(S.str);
      const ownPos = (pos) => { if (!id) return true; const o = ownerOf(S, pos, { types: (x) => K.type(x) === type }); return !o || o.id === id || (!!o.other && !S.M.some((x) => x.entryId && x.entryId !== id)); };
      // 1. 入れかわり
      const labelW = it.field === 'custom' && it.label && it.label.length <= 4 && !/[ぁ-ん]/.test(it.label) ? (it.label === '愛車' ? ['愛車', '車'] : [it.label]) : [];
      cells(S).forEach((h) => {
        if (h.not || S.past && !former) return; if (!ownPos(h.s) && !h.at.some(ownPos)) return; if (h.top && FORMERW.test(h.top)) { h.strong = h.strong.filter((w) => w !== h.top); h.strongT = h.strongT.filter((w) => w !== h.top); h.top = ''; h.free = true; } const top = h.pred && (h.free || (h.self === id && !!id)) && !h.top; const hd = h.strongT;
        const selfHead = hd.some((w) => K.selfWords[id] && K.selfWords[id].has(w)); const ks = h.ks.map((x) => x.k);
        [...new Set(ks)].forEach((k) => {
          if (k === '旧暦' && K.months && K.months.length) return; if (k === '材料' && S.str[h.e] === '色') return;
          if (!h.ks.some((x) => x.k === k && x.path)) { if (!hd.length) return; }
          const d = { w: h.w, ks: h.ks, strongT: hd.concat(h.pred && !h.top ? labelW.filter((w) => !hd.includes(w)) : []), nearT: h.nearT.slice(), top: h.top, verb: h.verb, vp: h.vp, only: h.only, ever: EVER.test(S.str), mineSelf: top || selfHead, former: former && /^(?:仕事|店|建物)$/.test(k), self: h.self };
          let ok = false; const soft = {};
          if (k === '身内') { d.strongT = d.strongT.filter((w) => !/^(?:代|頃|時|仇|命|墓|後|跡|影響|代わり|血|死|声|顔)$/.test(w)); d.mineSelf = false; d.nearT = []; ok = d.strongT.length > 0 && !h.pred && d.strongT.some((w) => /日記|形見|手紙|家|店|本|写真|絵|遺品|作|墓|剣|時計|指輪|持ち物|贈り物|名|手|跡|教え|歌|書/.test(w)) || (!!h.verb && /^(?:育|習|教|拾|引|捨|預)/.test(h.verb) && /^(?:に|から)/.test(h.vp || '')); if (person && !(!!h.verb && /^(?:育|習|教|拾|引|捨|預)/.test(h.verb)) && !d.strongT.some((w) => /形見|日記|手紙|写真|店/.test(w))) ok = false; } else if (k === '仕事') {
            if (person) { const kin = d.strongT.find((w) => J.isPerson({ c: w, t: '', kind: 'n' }) && W.fit(w, '父') !== ''); if (kin && !h.top) { d.strongT = ['家']; d.mineSelf = false; ok = /^(?:息子|娘|倅|せがれ|子|長男|次男|三男|長女|次女|跡取り|家|出|生まれ)$/.test(kin); } else if (kin || h.top && thick(h.top)) { d.mineSelf = false; ok = true; } else { d.mineSelf = h.pred || /^として|^を(?:して|営|務)/.test(h.p + (h.verb || '')); d.strongT = []; d.nearT = []; d.verb = null; ok = d.mineSelf && !/^(?:主人公|先生|友人)$/.test(h.w); } } else ok = h.pred && !!h.top;
          } else if (k === '店') {
            if (person) { const kin = d.strongT.some((w) => /^(?:息子|娘|倅|せがれ|子|長男|次男|三男|長女|次女|跡取り|家|出|生まれ|実家|主人|亭主|店主|女将)$/.test(w)); if (kin) { d.strongT = ['家']; d.mineSelf = false; ok = true; } else ok = !!h.top; } else ok = (h.pred && !!h.top) || (type === 'place' && top);
          } else if (k === '建物') { ok = person ? !!h.top && h.pred || /^で/.test(h.vp || '') && /^(?:暮|住|育|働)/.test(h.verb || '') : h.pred && !!h.top || type === 'place' && top; } else if (k === '県' || k === '国') { ok = d.strongT.length > 0 || h.pred || /^(?:生|育|暮|住)/.test(h.verb || ''); if (/^(?:生|育)/.test(h.verb || '')) d.strongT.push('出身'); } else if (k === '体') { const mk = d.nearT.concat(d.strongT).filter((w) => X.RE_FEAT1.test(w) || /^(?:角|紋章|印|模様|宝石|石|鱗)$/.test(w)); d.strongT = mk; d.nearT = []; d.mineSelf = false; d.verb = null; ok = mk.length > 0; } else if (k === '材料' || k === '宝石') { ok = !person && (d.mineSelf || top) || d.strongT.some((w) => /^(?:像|扉|門|壁|柱|床|屋根|剣|杖|指輪|櫛|箱|鍵|器|仮面|鎧|盾|鐘|橋|机|椅子|塔|笛|柄|鞘)$/.test(w)); d.nearT = []; d.verb = null; } else if (OWNK.test(k) && person) { d.ownUse = /^を/.test(h.vp || '') || h.pred || d.strongT.some((w) => /担当|奏者|使い|弾き|吹き|達人|名手/.test(w)) || !!h.top; ok = d.ownUse; d.mineSelf = false; d.nearT = []; } else if (k === '服' || k === '履物' || k === '帽子' || k === '飾り') { ok = person ? d.ever && !!h.verb : false; d.strongT = []; d.nearT = []; d.mineSelf = false; } else if (k === '生き物') { ok = d.strongT.some((w) => groupOf(w) === '模様' || /^(?:旗|像|姿|形|頭|皮|毛皮|牙|角|翼|仮面|面|耳|尻尾|尾|鳴き声|世話|群れ|王)$/.test(w)) || !!h.top || type === 'term' && top; d.mineSelf = type === 'term' && top; } else if (k === '木' || k === '花' || k === '果物' || k === '野菜') { ok = d.strongT.length > 0 || h.pred || !!h.verb; if (person && !h.verb && !d.strongT.length) ok = false; if (type === 'creature' && it.field === 'habitat') { d.strongT = ['木', '枝', '幹', '梢', '根元', '洞']; ok = true; } } else if (k === '食べ物' || k === '飲み物') { ok = h.only || d.ever && !!h.verb || !person && (!!h.top || d.strongT.length > 0 || top); d.nearT = []; if (person) { d.strongT = []; d.mineSelf = false; } } else if (k === '時' || k === '季節') { ok = !!h.verb && !/^(?:あ|い|する)$/.test(h.verb) && /^(?:に|の|から|は|だけ)/.test(h.vp || '') || h.pred && !!h.top; d.strongT = h.top ? [h.top] : []; d.nearT = []; d.mineSelf = false; if (person && !d.ever && k === '時') ok = false; } else if (k === '学問' || k === '芸事' || k === '運動') { ok = d.strongT.length > 0 || !!h.top; d.nearT = []; d.verb = null; d.mineSelf = false; d.strongT = d.strongT.filter((w) => /部|科|担当|専攻|教師|先生|学生|選手|家|教授|授業|学科|学部|専門|得意/.test(w)).map((w) => (/^(?:部|学部|科|学科|専攻)$/.test(w) ? '部' : w)); ok = d.strongT.length > 0; } else if (k === '地形' || k === '水辺') { ok = type === 'place' && (/^(?:あ|建|立|位置|広|)$/.test(h.verb || '') || h.pred && !h.top) && !/見え|望|面し|近/.test(S.str); if (ok) { d.strongT = ['所在']; d.nearT = []; d.mineSelf = false; } } else if (k === '続柄') { ok = person; d.mineSelf = true; d.strongT = []; d.nearT = []; d.verb = null; } else if (k === '天気' || k === '病気') { ok = k === '病気' && person && (h.pred || !!h.verb) && !/死|亡/.test(S.str); if (k === '病気') { d.mineSelf = true; soft.soft = true; } } else if (k === '乗り物') { ok = !person && (!!h.top || top); } else if (k === '毛') { ok = person; d.mineSelf = false; d.strongT = ['髪']; } else ok = d.strongT.length > 0 || !!h.top || top;
          if (!ok) return; if (!d.strongT.length && !d.mineSelf && !d.verb && !d.ownUse) return; if (!id && !d.strongT.length) return; put(it, swapFact(d, k, soft));
        });
      });
      // 2. 様子
      axes(S).forEach((h) => { if (S.past || h.type === 'adv' && !W.STATES.test(h.ax)) return; if (person && (!h.head || THIN.test(h.head) && !/^(?:声|目|手|足|体)$/.test(h.head) || X.HAIR.test(h.head))) return; const at = h.at != null ? h.at : h.s; if (!ownPos(at)) return; const self = !person && !!id && (h.self === id || h.free || (K.selfWords[id] && K.selfWords[id].has(h.head))); if (!self && (!h.head || !id && !thick(h.head))) return; if (!self && THIN.test(h.head) && !person) return; put(it, axisFact(h, self ? '' : h.head, self)); });
      // 3. ある・ない（家族や体の部分は、ほかの読み方で）
      if (!person && id) exists(S).forEach((x) => { if (SKIPN.test(x.w) || x.w.length > 8 || !ownPos(x.s) || W.WORDS.has(x.w) && W.WORDS.get(x.w).some((k) => k.k === '身内' || k.k === '時')) return; if (x.none) put(it, existFact(x.w, false)); else if (/^が(?:ある|い(?:る|て)|並|広|立)/.test(S.str.slice(x.e)) || /^が$/.test(x.p) && x.c.next && /^(?:建|湧|住|棲|広)/.test(x.c.next.c)) put(it, existFact(x.w, true)); });
      if (person) exists(S).forEach((x) => { if (!x.none || SKIPN.test(x.w) || x.w.length > 6 || !ownPos(x.s) || W.WORDS.has(x.w) || X.RE_BODY.test(norm(x.w)) || /指$|爪$/.test(x.w) || /声|力|歯|毛|髪|体|傷|心|涙|笑/.test(x.w)) return; put(it, existFact(x.w, false), { soft: true }); });
      // 4. 体の働き
      if (person || type === 'creature' || type === 'org') ABLE.forEach((a) => { const m = a[1].exec(S.str); if (!m || !ownPos(m.index)) return; if (/^(?:目|耳)$/.test(a[0]) && (/(?:右|左|片|一方の|片方の)(?:の|側の)?$/.test(S.str.slice(0, m.index)) || /^(?:右|左|片)/.test(m[0]))) return; /* 片目・片耳だけなら、見える・聞こえる */ if (a[0] === '足' && /^(?:右|左)?足が(?:な|悪)/.test(m[0]) && /馬|鳥/.test(S.str)) return; put(it, ableFact(a)); });
      // 5. してはならない・だけ
      if (RE_BAN.test(S.str) && !person) { const L = verbs(S).filter((h) => !/^(?:禁|許|忌)$/.test(h.v)); const h = L[L.length - 1]; if (h && !(h.v === 'する' && (!h.objs[0] || /^(?:事|こと|もの|物|の)$/.test(h.objs[0].w || h.objs[0].c || '')))) { const o = h.objs.find((q) => /^(?:を|に|へ|から)/.test(q.p)) || h.objs[0]; const obj = o && !(put.isWho && put.isWho(S.C[o.i])) ? (o.ent ? K.name(o.ent) : o.w || o.c) : it.type === 'place' && /^[入登上踏近出]/.test(h.v) ? it.name : ''; const nr = S.C.filter((c) => c.kind === 'n' && c.c && !(o && c === S.C[o.i]) && !(put.isWho && put.isWho(c)) && !/^(?:国|世界|時代|物語)$/.test(c.c) && !(it.type === 'place' && put.ownPlace && put.ownPlace.test(c.c)) && (thick(c.c) || c.ent)).map((c) => (c.ent ? c.c : c.c)); put(it, banFact({ v: h.v, obj, near: nr, caus: /^[かがさたなばまらわ]?(?:させ|せ)/.test(h.t) }), id ? { owner: '', name: '' } : null); } }
      const only = /([一-龠ァ-ヴー]{1,6})を?(?:使え|扱え|入れ|継げ|なれ|唱え)るのは、?(女|男)(?:性|の人)?(?:だけ|のみ|に限)/.exec(S.str); if (only) put(it, onlySexFact(only[2], only[1]));
      // 6. 割合・長さ・時刻
      rates(S).forEach((h) => { if (!ownPos(h.s)) return; const ws = S.C.filter((c) => !c.ent && c.c && (c.s >= h.e || c.e <= h.s) && (c.kind === 'v' || thick(c.c)) && !/^[〇一二三四五六七八九十百]/.test(c.c) && !/^毎/.test(c.c)).map((c) => c.c); if (/休/.test(S.str)) return; if (ws.length || it.label) put(it, rateFact(h, ws.concat(ws.length ? [] : [it.label]))); });
      takes(S).forEach((h) => { if (ownPos(h.s)) put(it, takeFact(h)); });
      parts(S).forEach((h) => { const ws = S.C.filter((c) => !c.ent && c.kind === 'n' && c.c && c.e <= h.s && thick(c.c) && /^(?:は|が|の|も)/.test(c.p)).map((c) => c.c); if (!id && !ws.length || !ownPos(h.s)) return; put(it, partFact(h, ws)); });
      clockActs(S).forEach((h) => { const ws = S.C.filter((c) => !c.ent && c.kind === 'n' && c.c && c.e <= h.s && thick(c.c) && /^(?:は|が|の|も)/.test(c.p)).map((c) => c.c); if (!id && !ws.length) return; put(it, clockFact(h, ws)); });
    }
    return { read, cells, axes, exists, rates, takes, clocks, clockActs, saidOf, about };
  };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
