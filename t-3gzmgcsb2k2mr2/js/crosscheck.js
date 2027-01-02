/*
 * 夢筆 — 照合（設定資料・年表・世界の決まりと、本文の食い違い）
 *  1. compile … 設定を「だれの・何が・どうである」に分けて覚える（事がら）
 *  2. check   … 本文を同じ読み方で読み、同じ相手・同じ事がらを比べる
 *               食い違い（warning）／確かめて（info）／合っている（覚えておく）
 *  3. 本文は書き換えない。機械では比べられない設定は、facts の how を 'ai' にして、画面に必ず出す
 */
(function (NS) {
  'use strict';
  const T = NS.Text; const J = NS.JaRead; const Con = NS.Consistency; const WR = NS.WorldRules;
  const { NUM, toNum, spanOf, chunk, link, owner, chunkAt, headsFrom, isPerson, isSubj, norm, sameHead, COPULA } = J;
  const NUMS = `(?:${NUM}|${Object.keys(J.TSU).join('|')})`;
  const re = (s, f) => new RegExp(s, f == null ? 'g' : f); // '' を渡すと、続きから探さない形（exec・test で使う）
  const all = (r, s) => { r.lastIndex = 0; const out = []; let m; while ((m = r.exec(s)) !== null) { out.push(m); if (!m[0]) r.lastIndex++; } return out; };
  const esc = T.escapeRegExp;
  const str = (v) => (v == null ? '' : String(v)).trim();
  const near = (a, b, t) => a.lo * (1 - t) <= b.hi && b.lo * (1 - t) <= a.hi;

  // ───── 文の様子 ─────
  const RE_PAST = /かつて|昔|むかし|以前|当時|若い(?:頃|ころ)|若き日|若かった|幼い(?:頃|ころ|日)|幼かった|子ども(?:の|だった)(?:頃|ころ|時分)|子供(?:の|だった)(?:頃|ころ|時分)|(?:少年|少女|学生|新人|見習い)(?:時代|の頃|のころ|だった(?:頃|ころ))|あの(?:頃|ころ|日|時|とき|夜|朝|年)|その(?:頃|ころ|年)|生前|前世|往年|数年前|何年も前|[0-9０-９一二三四五六七八九十百]+年(?:も|ほど|以上|近く)?前|(?:だった|ていた|の)(?:頃|ころ)は|(?:頃|ころ)の/;
  const RE_UNREAL = /夢(?:の中|に|で|を見)|幻|まぼろし|(?<![とでにもをれしみきりちびえけせてねべめ])もしも?(?!か[たしく]|な[いかくけ]|て|た|ろ|よ|ま)|たとえ|仮に|かもしれな|(?:だっ|てい|になっ|あっ|え|け|せ|て|ね|べ|め|れ)たら|だったなら|であれば|ならば|(?<![一-龠])なら(?:[、ば]|$)|(?<=[一-龠ァ-ヴ歳才])なら(?:、|$)|想像|思い描|妄想|絵本|芝居|演じ|扮し|変装|女装|男装|化け(?:て|た|る)|ふりを|なりすま|つもり|たい(?:と|。|$|な|ん)|てほし|ばいい|ばよ|はず(?:が|は|も)な|わけ(?:が|は|も)な|など(?:、)?(?:い|あ)(?:な|るはず|るもの|りはし)|おとぎ話|伝説では|噂では|ごっこ|(?:って|という)(?:の|手|道|こと)も(?:、)?考え(?:た|て|ま)/;
  const RE_LIKE = /^[^、。]{0,6}?(?:のよう|みたい|のごと|に似|っぽ|に見え|に見間違|に見せ|並み|さながら|と見まが|と間違)/;
  const RE_NEGAFTER = /^(?:歳|才|色|人|つ|本|年)?(?:だけ|ばかり)?(?:では|じゃ|とは|でも)(?:な[いかくけ]|あり?ませ|あるま)/;

  /** 「転移の術なら、」の「なら」は、もしもではなく話の題 */
  const topical = (s, base, ments) => { if (!s.includes('なら')) return s; let t = s; ments.forEach((m) => { const e = m.end - base; if (/^なら(?!ば)/.test(t.slice(e))) t = t.slice(0, e) + 'は、' + t.slice(e + 2); }); return t; };
  /** 「隣町の大家」「別の警部」：登録した「大家」「警部」とは、ちがう人 */
  const RE_ELSE = /(?:隣[町村国]|となり[町村]|隣の(?:町|村|国|部屋)|よそ|余所|他所|別|ほか|他|向かい|先代|もう一人|もうひとり|二人目)の$/;
  /** ひとつの文（本文でも設定でも） */
  function sentence(s, base, ments, more) {
    if (NS.CrossFolk && !(more && more.setting)) ments = ments.filter((m) => !(RE_ELSE.test(s.slice(0, m.start - base)) && NS.CrossFolk.isRole(s.slice(m.start - base, m.end - base))));
    const C = chunk(s, base, ments, { nouns: true }); C.forEach((c, i) => { if (c.kind === 'n' && !c.t && c.brk === '、' && (!i || C[i - 1].brk) && J.ME.test(c.c) && C[i + 1]) c.p = 'は'; });
    return Object.assign({ str: s, base, M: ments, C, folk: NS.CrossFolk && !(more && more.setting) ? NS.CrossFolk.human : null, carry: null, pron: () => null, $: {}, past: RE_PAST.test(s), unreal: RE_UNREAL.test(topical(s, base, ments)) }, more || {});
  }
  const memo = (S, k, f) => (S.$[k] || (S.$[k] = f(S)));
  const inEnt = (S, s, e) => S.M.some((m) => m.start - S.base <= s && m.end - S.base >= e && (m.end - m.start) > (e - s));
  /** 位置 pos の言葉が「だれの・何の」ことか */
  function ownerOf(S, pos, opt) {
    const i = chunkAt(S.C, pos); const c = S.C[i];
    if (c && c.ent && pos >= c.ce && (!opt || !opt.types || opt.types(c.ent))) return { id: c.ent, how: 'pos', sure: 1, at: i };
    const o = owner(S, i, opt); if (o && o.how === 'pos' && o.id && o.at != null && !S.setting) { const n = S.C[o.at + 1]; if (n && n.i < i && !n.ent && n.kind === 'n' && /^(?:は|が|も)/.test(n.p) && RE_ANOTHER.test(n.c)) return { other: true, who: n.c, firm: true }; }
    if (S.setting || (o && o.how !== 'carry')) return o;
    // 文の作りからは決まらないとき：その文に名前の出ている相手がひとりだけなら、その人（物）のこと
    const ids = new Set(S.M.filter((m) => m.entryId && (!opt || !opt.types || opt.types(m.entryId))).map((m) => m.entryId)); if (ids.size !== 1) return ids.size ? null : o;
    { const z = headsFrom(S.C, i).pop() || c; if (z && !z.ent && z.kind === 'n' && /^(?:が|は|も)/.test(z.p) && (isPerson(z) || RE_ROLEW.test(z.c)) && !S.C.some((q) => q.ent && ids.has(q.ent) && (link(q) && headsFrom(S.C, q.i).includes(z) || z.next === q && z.t === '' && !z.brk))) return { other: true, who: z.c }; }
    let j = i; let g = 0; while (g++ < 8) { const l = link(S.C[j]); if (!l) break; j++; const n = S.C[j]; if (l === 'rel' && !n.ent && n.kind === 'n' && n.c && !RE_SOFTN.test(n.c) && !RE_BODYN.test(norm(n.c))) return { other: true, who: n.c }; if (n.ent && !ids.has(n.ent)) return { other: true, who: n.ent }; }
    const id = [...ids][0]; const m = S.M.find((x) => x.entryId === id); return { id, how: 'near', sure: 0.7, at: chunkAt(S.C, m.start - S.base) };
  }
  /** 「陸の友人は」の友人：持ち主とは別の人 */
  const RE_ANOTHER = /(?:友人|友達|親友|同級生|級友|先輩|後輩|部下|上司|同僚|助手|弟子|師匠|恩師|侍女|家来|従者|召使い|使用人|隣人|客|知り合い|仲間|恋人|婚約者|妻|夫|旦那|女房|父|母|父親|母親|両親|兄|弟|姉|妹|娘|息子|孫|祖父|祖母|叔父|叔母|伯父|伯母|いとこ|従兄|従弟|従姉|従妹|甥|姪)$/;
  /** 「長いしっぽの猫が、プリンに」「公園の銀杏並木を抜けて、夕日坂を」：見つけた言葉が、持ち主でないもののことか（文の作りからは持ち主が決まらなかったときだけ見る） */
  const RE_KINK = /^(?:kin|sib|nosib|rel|met|single|livewith|parentjob|titlekin|haskid|orphan|widow|heir|bond|away|only|meet|dead|born|did|lead|livein|memsex|class|label|birthclass|num:人|sexcount|floor|limit)/;
  const RE_HOLDER = /(?:公園|学校|中学|高校|大学|神社|駅|広場|通り|村|町|街|都|城|島|山|川|湖|海岸|港|宿|病院|工場|屋敷|隣|向かい|よそ|敵|相手|客|軍)$/;
  const RE_PUPIL = /(?:生|生徒|妃|姫|狐|狼|犬|猫|馬|鳥|竜|蛇|熊|鹿|鬼|魔物|獣|妖)$/;
  const RE_VESSEL = /[船舟艦車城塔寺橋門剣刀槍石玉薬草楼砦]$/;
  const strayed = (S, K, f, s, e, o) => {
    if (!f.owner || !o || !(o.how === 'near' || o.how === 'carry') || RE_KINK.test(f.key)) return false; const C = S.C; const i = chunkAt(C, s); const j = Math.max(i, chunkAt(C, Math.max(s, e - 1))); const mineW = K.selfWords[f.owner] ? [...K.selfWords[f.owner]] : [];
    const self = (w) => mineW.some((x) => sameHead(w, x) || RE_VESSEL.test(w) && w.slice(-1) === x.slice(-1)); const z0 = headsFrom(C, j).pop() || C[j]; let v = z0.i; while (v < C.length && !C[v].brk && !(C[v].kind !== 'n' && link(C[v]))) v++; const vb = C[v]; const z = (vb && vb.kind !== 'n' && !vb.brk && link(vb) && headsFrom(C, v).pop()) || z0; // 「九本の尾を持つ狐が」の狐
    if (z && z.i > j && !z.ent && z.kind === 'n' && z.c && /^(?:は|が|も|に|を|と|から|へ|の)/.test(z.p) && !C.some((c) => c.ent === f.owner && (link(c) && headsFrom(C, c.i).includes(z) || z.next === c && /^(?:の|)$/.test(z.t) && !z.brk || COPULA.test(c.t)))) { if (self(z.c)) return o.how === 'near'; if (isPerson(z) || RE_ROLEW.test(z.c) || RE_PUPIL.test(z.c)) return true; }
    const p = C[i - 1]; return o.how === 'near' && !!p && !p.brk && !p.ent && p.kind === 'n' && link(p) === 'の' && RE_HOLDER.test(p.c) && !self(p.c);
  };
  const RE_ROLEW = /(?:使い|弾き|吹き|担ぎ|飼い|撃ち|乗り|見習い|師|士|者|員|人)$/;
  /** 身についたこと（髪・目・年齢・背丈・性格など）。だれのことかは、すぐ前の「カイルの」と、あとの「…のカイル」で決まる */
  const RE_BODYK = /^(?:color:|hairlen|hairdark|side:|sidest:|height|meas:|age$|num:|num2:|shape:|skin|coat|plaincoat|grey|build|weight|bigness|oddeyes|stage|hand$|blood:|birthday|bdayperiod|bmonth|gradeyears|trait:|axis:|garb|wears|elem)/;
  /** 「黒い髪の◯◯」「四十歳の◯◯」：髪や年齢の言葉のすぐあとに来る言葉は、体の部分や時の言葉でなければ、その持ち主 */
  const RE_PARTW = /(?:束|先|房|艶|つや|香り|匂い|目|影|色|色合い|量|長さ|さ|手触り|感触|間|中|奥|上|下|根元|生え際|端|筋|本|毛|髪|輪|波|流れ|群れ|質|癖|跡|周り|周囲|縁|表面|裏|隙間|隅|名残|輝き|光|揺れ|動き|誕生日|日|春|夏|秋|冬|夜|朝|時|頃|ころ|年|月|若さ|身|心|節目|祝い|終わり|初め|始め|半ば|休み|記念|差|違い|壁|身空|分際|若造|身体|肉体|人生|少し|ひと|私|俺|僕|自分|とき|こと|はず|よう|まま)$/;
  const RE_HOLDK = /^(?:color:|hairlen|hairdark|age$|skin|oddeyes|grey|shape:|height)/;
  const bearer = (p, n) => !!p && !!n && p.kind === 'n' && !p.ent && /^(?:の|をした|を持つ|をもつ)$/.test(p.t) && (/(?:髪|瞳|目|眼|肌|毛|耳|尾|尻尾|角|翼|顔|頭|[歳才])$/.test(p.c)) && n.kind === 'n' && !n.ent && !!n.c && !/^(?:さな|きな|さい|きい)/.test(n.t) && !RE_SOFTN.test(n.c) && !RE_BODYN.test(norm(n.c)) && !RE_PARTW.test(n.c);
  /** 家族の言葉。持ち主（「カイルの」）が付いていなければ、だれの家族かは分からない */
  const RE_KINW = /^(?:お|御)?(?:父|母|父親|母親|両親|親|親父|おやじ|おふくろ|兄|弟|姉|妹|兄弟|姉妹|きょうだい|兄妹|姉弟|夫|妻|旦那|女房|亭主|息子|一人息子|娘|一人娘|倅|せがれ|子|子ども|子供|孫|祖父|祖母|家族|身内|親戚|家|実家|生家|嫁|婿|長男|長女|次男|次女|末っ子|一人っ子|ひとりっ子)(?:さん|様|さま|上|君|ちゃん)?$/;
  /** その場に出てくること自体が、設定と違うもの（「第2話で退場」）は、だれの話かを見ない */
  const RE_THERE = /^(?:exit|enter|confine|away|deadat|bornat|evstay)/;
  /** 「中学生の息子」「双子の弟」の、くわしく言う言葉（持ち主ではない） */
  const RE_APPOS = /^(?:小学生|中学生|高校生|大学生|大学院生|学生|社会人|双子|三つ子|年子|年上|年下|幼児|赤ん坊|新入生|未成年|養子|大人|子ども|子供|実|義理|血|腹違い|種違い|母方|父方|[一二三四五六]年生)$/;
  /** 「人間が好き」「犬が苦手」の「が」は、だれが、ではない */
  const RE_EMO = /^(?:大?好き?|大?嫌い?|苦手|怖|恐|得意|不得意|下手|上手|欲|憎|恋し|羨|気に入|わか|分か|でき|出来|見え|聞こ|必要|大切|大事|自慢|目当て|頼り)/;
  const RE_LOOKED = /^(?:を(?:、)?[^。]{0,12}?(?:見(?!え|せ)|みつめ|睨|にら|捉|とら|射|映|追|眺|覗|のぞ|迎|刺)|(?:に|へ)(?:、)?[^。]{0,8}?(?:向[いけ]|注が|釘|据|止ま|とま|留ま|刺さ|吸い寄))/;
  const RE_BESIDE = /^(?:隣|となり|前|目の前|後ろ|うしろ|横|そば|側|傍|傍ら|脇|近く|向かい|向こう|話|声|言葉|噂|家|部屋|店|もと|下|上|間|ため|おかげ|せい|代わり|ほう|方)$/;
  const CLOSED = /(?:と|ので|から|ば|たら|なら|が|けど|けれど|けれども|し|のに|まま|ながら)$/;
  /** 設定に登録していない人（「カイル」「看護婦」「店長」）のことか。見分けは js/crossfolk.js */
  const rival = (S, K, f, s, e, o) => {
    const F = NS.CrossFolk; if (!F || !f.owner || S.setting || RE_THERE.test(f.key)) return false; const ty = K.type(f.owner); if (ty !== 'character' && ty !== 'creature') return false;
    const loose = !o || o.how === 'near' || o.how === 'carry'; const faint = !o || o.how === 'carry' || o.how === 'near' && o.sure <= 0.7; const body = RE_BODYK.test(f.key);
    if (body && o && o.how === 'carry' && S.alien && !(S.clear && /^(?:trait|axis):/.test(f.key))) return true; // すぐ前の文に、登録していない人が出てきている（「カイルを見た。黒い髪に、青い目。」）
    const C = S.C; const i = chunkAt(C, s); const j = Math.max(i, chunkAt(C, Math.max(s, e - 1)));
    if (body && loose && /^(?:が|は|も)/.test(C[j].p || '') && C.some((c) => c.ent === f.owner && c.s >= e && RE_LOOKED.test(S.str.slice(c.ce)))) return true; /* 「青い瞳が、ヴィオレットを見ている」：見ているのは、ほかの人 */
    const own = K.selfWords[f.owner] ? [...K.selfWords[f.owner]] : [];
    const other = (c) => (body ? F.other(c) : F.human(c)) && !RE_BODYN.test(norm(c.c)) && !own.some((x) => sameHead(c.c, x)); const folk = (c) => !!c.ent && (K.type(c.ent) === 'character' || K.type(c.ent) === 'creature'); const kin = (c) => !c.hon && RE_KINW.test(c.c);
    const objGa = (k) => /^(?:たち|ら)?が/.test(C[k].p) && [C[k + 1], C[k + 2]].some((x, z) => x && !(z ? C[k + 1].brk || C[k].brk : C[k].brk) && (RE_EMO.test(x.c + x.t))); const label = (n) => COPULA.test(n.t) && (o && o.how === 'subj' || !F.isName(n.c)); // 「ノアは三十五歳の測量士だった」の測量士は、ノアのこと
    /** まとまり k の左の持ち主： 1 … 登録した人、-1 … ほかの人、0 … 書いていない */
    const keeper = (k) => { let q = k; while (q > 0 && !C[q - 1].brk) { const p = C[q - 1]; const l = p.kind === 'n' && /^の.+[ないたる]$/.test(p.t) ? 'の' : link(p); if (!l) break; if (l === 'rel') { if (!body && /[たるうくすつぬぶむぐ]$/.test(p.t)) break; q--; continue; } if (folk(p)) return (faint || body && o.how === 'subj' && !/^(?:trait|axis):/.test(f.key)) && p.ent !== f.owner ? -1 : 1; if (!p.ent && other(p) && (body || !kin(p)) && !(RE_APPOS.test(p.c) && !body)) return -1; q--; } return 0; };
    if (/^swap:/.test(f.key) && !C[i].ent && s < C[i].ce && F.isName(C[i].c)) return true; // 「佐藤」の藤、「さくら」は、木の名前ではない
    if (s >= C[i].ce && /^の/.test(C[i].t)) { if (folk(C[i])) return faint && C[i].ent !== f.owner; if (!C[i].ent && other(C[i]) && (body || !kin(C[i]))) return true; } // 「店長のやせた肩」「佐藤のお手製」（ひとまとまりに分かれる）
    const kp = keeper(i); if (kp) return kp < 0;
    if (loose && S.kinOf && kin(C[i]) && S.kinOf.has(C[i].c)) return true; // 「健太の母が…」のあとの「母は言った」
    for (let k = i; k <= j; k++) { if (folk(C[k])) return false; if (isSubj(C[k]) && other(C[k]) && !kin(C[k]) && !RE_ANOTHER.test(C[k].c) && !objGa(k)) return true; }
    // かかっていく先（「子のない佐藤は」「皇帝の長男であるカイルは」）
    const hs = headsFrom(C, j); let end = hs.some((n) => !folk(n) && label(n) && !n.ent); if (!end) for (const n of hs) { if (folk(n)) return false; if (label(n)) { end = true; break; } if (!n.ent && (other(n) && (body || !kin(n)) || RE_HOLDK.test(f.key) && bearer(C[n.i - 1], n))) return true; }
    if (!end) { let v = hs.length ? hs[hs.length - 1].i : j; while (v < C.length && !C[v].brk && !(C[v].kind !== 'n' && link(C[v]))) v++; const vb = C[v]; if (vb && vb.kind !== 'n' && !vb.brk && link(vb)) for (const n of headsFrom(C, v)) { if (folk(n)) return n.ent !== f.owner && loose; if (label(n)) break; if (!n.ent && other(n) && (body || !kin(n))) return true; } } // 「黒い髪を束ねたカイルが」
    // 主語
    const subj = (c) => c.kind === 'n' && (/^(?:たち|ら)?(?:は|が|も|には|にも|とは|からは)/.test(c.p)); let shut = false; let gone = false;
    const within = (k) => { let v = k + 1; while (v < C.length && C[v].kind === 'n' && !C[v].x) v++; return v < i && link(C[v]) === 'rel' && !/の(?:は|が|も)/.test(C[v].t); }; // 「カイルが勧めた酒を、」のカイル
    const closed = (k) => /^(?:たち|ら)?が/.test(C[k].p) && (within(k) || C.slice(k + 1, i).some((x) => x.brk && x.kind !== 'n' && CLOSED.test(x.t)));
    for (let k = i - 1; k >= 0; k--) { const c = C[k]; if (c.brk === '。') break; if (!subj(c)) continue; if (folk(c)) { if (closed(k)) { if (shut && c.ent === f.owner) return true; gone = true; continue; } return faint && c.ent !== f.owner && !gone && /^(?:に)?は/.test(c.p); } if (c.ent || objGa(k)) continue; const p = keeper(k); if (p > 0) return body && kin(c); if (p < 0 || other(c) && (body || !kin(c))) { if (closed(k)) { shut = true; continue; } return true; } }
    for (let k = j + 1; k < C.length; k++) { const c = C[k]; if (C[k - 1].brk === '。') break; if (!subj(c)) continue; if (/(?:[、。]|[たるいだう])と、?$/.test(S.str.slice(0, c.s))) { if (folk(c) && (S.alien || shut)) return true; continue; } if (folk(c)) return (faint || gone) && c.ent !== f.owner; if (c.ent) continue; const p = keeper(k); if (p > 0) return false; if (p < 0 || other(c) && !kin(c)) return true; }
    // 主語がないとき：「六月三日は健太の誕生日だ」「看護婦の手首で、緑の腕輪がかちりと鳴った」。「看護婦の隣で」は、持ち主ではない
    for (let k = j + 1; k < C.length; k++) { if (C[k - 1].brk === '。') break; if (folk(C[k]) && link(C[k]) === 'の') return faint && C[k].ent !== f.owner; }
    let by = false; for (let k = i - 1; k >= 0; k--) { const c = C[k]; if (c.brk === '。') break; if (link(c) !== 'の') continue; if (C[k + 1] && RE_BESIDE.test(C[k + 1].c)) { by = by || !c.ent && other(c); continue; } if (folk(c)) return false; if (!c.ent && other(c) && !kin(c)) return true; }
    return (shut || by) && loose && body;
  };
  const RE_SOFTN = /^(?:こと|もの|物|姿|様子|声|音|顔|手|足|時|頃|日|夜|朝|所|場所|中|前|後|間|方|ほう|まま|ため|よう|はず|とき|ところ|うち|途中|瞬間|癖|力|気|気配)$/;
  const RE_BODYN = /^(?:目|髪|毛|肌|頬|膝|肘|足|耳|腕|手|肩|傷|痣|刺青|火傷|耳飾り|眼鏡|鱗|尾|翼|角|額|首|胸|背|背中|腰|指|爪|牙|歯|口|鼻|舌|顎|眉|唇|腹|体|顔|頭|手首|足首|首筋|肌|声|服|制服|外套|首飾り|腕輪|指輪|剣|杖|帽子)$/;
  const mine = (S, pos, f, opt) => { const o = ownerOf(S, pos, Object.assign({ types: f.types }, opt)); if (!o || o.id !== f.owner) return null; S.o = o; return o; };

  // ───── 色 ─────
  const RE_COLOR = Con.RE_COLOR; const CW = Con.COLOR_WORDS;
  const COLOR_NO = /銀座|錬金|金沢|銀行|茶トラ|青森|赤坂|金閣|銀閣|金属|金具|金貨|金額|金庫|金銭|金曜|お金|青年|青春|赤ん|赤子|紅茶|お茶|喫茶|抹茶|茶碗|茶屋|茶会|緑茶|白紙|白状|白昼|黒幕|灰皿|黄昏|赤の他人|白黒|銀貨|白髪(?:交|まじ|が増)|金物|借金|税金|料金|現金|銅|面白|明白|告白|空白|潔白|余白|自白|純金|青臭|緑地|目を白黒|白目|白い目で|色目|真っ赤な嘘|茶化|茶番|白々|灰に|灰と|灰が|灰を|顔が(?:真っ)?(?:青|赤|白)|顔を(?:真っ)?(?:青|赤|白)/;
  const RE_TINT = /夕日|夕陽|夕焼|朝日|朝焼|西日|月明かり|月光|月の光|灯りに|火に照|炎に照|照らされ|照り映え|染ま|染め|血に|泥|汚れ|光を(?:受|浴)|返り血|泣き?|涙|充血|寝不足|腫ら|かつら|カツラ|ウィッグ|カラコン|コンタクト|見間違/;
  /** 「…色をしている」（前の言葉の色）と「…色をした石」（あとの言葉の色） */
  function wears(S, h, at) {
    const C = S.C; const w = /^(?:を(?:、)?(?:している|していた|してい|して|した|帯びている|帯びていた|帯びて|帯びた)|だ(?!け)|で(?:、|あ|し)|です|。|$)/.exec(S.str.slice(at)); if (!w) return; h.type = 'pred'; h.first = null; h.heads = []; h.direct = null;
    const z = /[しび]た$/.test(w[0]) && C[chunkAt(C, at + w[0].length)]; if (z && z.kind === 'n' && z.s === at + w[0].length) { const hs = [z].concat(headsFrom(C, z.i)); h.type = 'adn'; h.heads = hs.map((x) => x.c || x.t.replace(/[はがのをにで].*$/, '')); h.direct = z.ent; h.first = z; }
  }
  function colors(S) {
    return memo(S, 'color', () => all(RE_COLOR, S.str).map((m) => {
      const s = m.index; const e = s + m[0].length; const C = S.C;
      if (COLOR_NO.test(S.str.slice(Math.max(0, s - 2), e + 3)) || inEnt(S, s, e)) return null;
      const rest = S.str.slice(e).replace(/^(?:色|いろ)/, ''); const i = chunkAt(C, s); const c = C[i];
      const inner = c.c.slice(e - (c.s)).replace(/^色/, ''); const paint = /^塗り?$/.test(inner);
      const h = { g: CW[m[0]], w: m[0], s, e, i, heads: [], type: '' };
      if (paint && !/^の/.test(S.str.slice(c.ce).replace(/^り/, ''))) h.type = 'pred'; else if (inner && !paint && e <= c.ce) { h.type = 'comp'; h.heads = [inner].concat(headsFrom(C, i).map((x) => x.c || x.t)); h.direct = null; } else if ((paint || /^(?:い|の|な|き|み|っぽい|がかった|みを帯びた)/.test(rest)) && link(c)) {
        h.type = 'adn'; const hs = headsFrom(C, i); h.heads = hs.map((x) => x.c || x.t.replace(/[はがのをにで].*$/, '')); h.direct = hs[0] ? hs[0].ent : null; h.first = hs[0];
        // 「瞳は、青い色をしている」：「色」は、前の言葉のこと。「青い色をした石」：石のこと
        if (hs.length === 1 && /^(?:色|色合い|いろ)$/.test(h.heads[0])) wears(S, h, hs[0].ce);
      } else if (/^を(?:、)?(?:し[たて]|帯び[たて])/.test(rest)) wears(S, h, S.str.length - rest.length); else if (/^(?:く|に|の?ように)/.test(rest)) { h.type = 'adv'; const vq = C[i + 1]; if (/^に(?:、)?(?:光|輝|きらめ|かがや)/.test(rest) && vq && vq.kind === 'v' && !vq.brk && link(vq)) { const hs = headsFrom(C, vq.i); if (hs.length) { h.type = 'adn'; h.heads = hs.map((x) => x.c || x.t.replace(/[はがのをにで].*$/, '')); h.direct = hs[0].ent; h.first = hs[0]; } } else if (/^に(?:、)?(?:鈍く|淡く|静かに|美しく|ぴかぴか)?(?:光|輝|きらめ|塗ら|染め抜)/.test(rest)) for (let k = i - 1; k >= 0; k--) { const x = C[k]; if (isSubj(x)) { if (/^(?:は|が|も)/.test(x.p)) h.shine = { c: x.c, ent: x.ent }; break; } } }
      else if (/^(?:い|かった|だ|で|と|、|。|の。|$|かっ|み)/.test(rest)) h.type = 'pred';
      else return null;
      if (h.type === 'pred') {
        // 「髪は黒い」「瞳は、夜のような漆黒だった」
        for (let k = i - 1; k >= 0; k--) { const x = C[k]; if (isSubj(x)) { if (/^(?:は|が|も)/.test(x.p)) { h.heads = [x.c]; h.direct = x.ent; } break; } }
      }
      return h;
    }).filter(Boolean));
  }
  const oneColor = (s, k) => s.size > 0 && Array.from(s).every((x) => x === k);
  const colorFit = (a, b) => !(oneColor(a, '黒') && oneColor(b, '灰') || oneColor(a, '灰') && oneColor(b, '黒')) && Con.colorsFit(a, b);

  // ───── 左右 ─────
  const PART = '目|瞳|眼|頬|ほお|ほほ|耳|腕|手首|手|親指|人差し指|中指|薬指|小指|指|足首|足|脚|肩|肘|ひじ|膝|ひざ|眉|こめかみ|胸|脇腹|腰|太もも|腿|掌|角|翼|牙|前足|後ろ足|首筋|額|尻|すね|脛|ふくらはぎ|くるぶし|もも';
  const RE_SIDE = re(`(左右|両|左|右)(?:の|側の|がわの)?(${PART})(?!り|段|前|元|先|間|側|すり|紙|柄|配)`);
  const FEAT = '傷跡|傷痕|古傷|傷|そばかす|えくぼ|しみ(?!じ|込|出|る|わ|つ|っ)|しわ(?!が?れ|ぶ|く)|皺|眼帯|義手|義足|義眼|耳飾り|ピアス|イヤリング|痣|あざ|(?:泣き|付け)?(?:ほくろ|ぼくろ|黒子)(?!子)|刺青|入れ墨|タトゥー|紋章|紋様|文様|やけど|火傷|手術の跡|手術痕|縫い跡|包帯|腕輪|指輪|薬指|小指|親指|人差し指|中指|鉤爪|かぎ爪';
  const RE_FEAT = re(FEAT);
  const LACK = /(?:が|は|を|も|の)?(?:ない|無い|失|欠|なくし|動かな|見えな|不自由|きかな|利かな|切り落と|潰)/;
  /** 「右足が悪い」「左足を引きずる」：片方の具合の悪さ */
  const LAME = /^(?:が|は|を|も|の)?(?:少し|いくらか|わずかに|ひどく)?(?:悪[いくか]|不自由|動かな|きかな|利かな|かば[いうっ]|庇[いうっ]|引きず|ひきず|麻痺|しびれ|力が入らな)/;
  const PRELACK = /(?:見えない|動かない|きかない|利かない|不自由な|失った|なくした|潰れた|悪い)$/;
  /** 設定に「右手の人差し指に絆創膏」と書いてあれば、「絆創膏」も左右のつく特徴として読む */
  const sideWord = (S) => { const out = []; sides(S).forEach((h) => { const m = /^(?:の[^、。はがをに]{1,6})?に(?:は|も)?(?:、)?/.exec(S.str.slice(h.e)); if (!m) return; let c = S.C[chunkAt(S.C, h.e + m[0].length)]; let g = 0; while (c && link(c) && c.next && g++ < 5) c = c.next; if (c && c.kind === 'n' && !c.ent && c.c.length > 1 && !new RegExp(FEAT).test(c.c)) out.push(c.c); }); return out; };
  function sides(S) { return memo(S, 'side', () => all(RE_SIDE, S.str).map((m) => ({ side: m[1] === '左右' ? '両' : m[1], part: norm(m[2]), s: m.index, e: m.index + m[0].length }))); }
  /** 左右のついた特徴（左の頬の傷・右目の眼帯・右手の薬指がない） */
  function sideFeats(S) {
    return memo(S, 'sidef', () => {
      const sd = sides(S); if (!sd.length) return [];
      const out = [];
      all(RE_FEAT, S.str).concat(S.xfeat && S.xfeat.size ? all(re(Array.from(S.xfeat).sort((a, b) => b.length - a.length).map(esc).join('|')), S.str) : []).forEach((m) => {
        const s = m.index; const e = s + m[0].length;
        const lack = LACK.exec(S.str.slice(e, e + 8)); const finger = /指$/.test(m[0]) && m[0] !== '義指';
        if (finger && !(lack && lack.index === 0)) return;
        // いちばん近い「左の頬」など。あいだに、ほかの文の切れ目がないこと
        let best = null; sd.forEach((h) => { const gap = h.e <= s ? s - h.e : h.s >= e ? h.s - e : 0; const mid = h.e <= s ? S.str.slice(h.e, s) : S.str.slice(e, h.s); if (gap <= 16 && !/。/.test(mid) && (!best || gap < best.gap)) best = { h, gap }; });
        if (best && !out.some((x) => x.fs <= s && x.fe >= e)) out.push({ feat: finger ? '欠け:' + m[0] : norm(m[0]), word: m[0], side: best.h.side, part: best.h.part, s: Math.min(best.h.s, s), e: Math.max(best.h.e, e), ss: best.h.s, se: best.h.e, fs: s, fe: e });
      });
      sd.forEach((h) => { const l = LACK.exec(S.str.slice(h.e, h.e + 7)); if (l && l.index === 0 && !/^(?:を|も)/.test(l[0]) && !out.some((x) => x.ss === h.s)) out.push({ feat: '欠け', word: '', side: h.side, part: h.part, s: h.s, e: h.e, ss: h.s, se: h.e, fs: h.s, fe: h.e }); });
      sd.forEach((h) => { if (out.some((x) => x.ss === h.s && x.feat === '欠け')) return; const aft = S.str.slice(h.e, h.e + 16); if (PRELACK.test(S.str.slice(0, h.s)) || /^の(?:袖|裾)(?:が|は|も)?[^。]{0,6}(?:中身|空っぽ|からっぽ|空(?:だ|で|の))/.test(aft)) out.push({ feat: '欠け', word: '', side: h.side, part: h.part, s: h.s, e: h.e, ss: h.s, se: h.e, fs: h.s, fe: h.e }); else if (LAME.test(aft)) out.push({ feat: '不調', word: '', side: h.side, part: h.part, s: h.s, e: h.e, ss: h.s, se: h.e, fs: h.s, fe: h.e }); });
      return out;
    });
  }

  // ───── 数（数え方つき） ─────
  const CTR = '人|名|席|軒|隻|台|冊|階建て|階建|階|層|部屋|室|部隊|隊|組|段|棟|校|柱|体|杯|着|足|輪|房|株|粒|片|通|門|基|本|枚|頭|匹|羽|つ|個|ヶ所|か所|カ所|箇所|回|度(?!目)|種類|種|国|都市|町|村|島|山|属性|曲|行|文字|言語|家族|世帯|戸|発|巻|章|幕|挺|振り|束|袋|箱|瓶|樽|皿|艘';
  const FOLKW = '人々|人びと|ひとびと|民(?![一-龠])|住民|住人|市民|村人|町民|国民|領民|兵(?![一-龠])|兵士|軍勢|騎士|家臣|家来|弟子|信徒|信者|生徒|学生|社員|船員|団員|隊員|部下|忍び|命(?![一-龠])|魂';
  const RE_FOLKC = new RegExp(`^(?:${FOLKW}|客|妃|側室|侍女|教師|先生|従業員|店員|子ども|子供|患者|囚人|捕虜|信者|門番|番人)$`);
  const RE_COUNT0 = re(`(?<![第0-9０-９〇零一二三四五六七八九十百千万億])(約|およそ|総勢|わずか|たった|全部で)?(${NUM})(?=(?:もの|の)(?:${FOLKW}))`);
  const RE_COUNT = re(`(?<![第${'0-9０-９〇零一二三四五六七八九十百千万億'}])(数|何|約|およそ|総勢|わずか|たった|全部で|全)?(${NUM})(${CTR})(?!目|前|月|曜|間|番|歳|力|並(?![んべぶび])|言|組み)|(ひとつ|ふたつ|みっつ|よっつ|いつつ|むっつ|ななつ|やっつ|ここのつ|ひとり|ふたり)(?!で|に)`);
  const TOTAL = /全部で|総勢|総数|あわせて|合わせて|合計|全校|全員|人口|定員|全体|しか(?:な|い)|だけだ|だけの(?:小さな)?(?:国|町|村|街)|からなる|から成|に分か|を数え|を擁|を抱え|構成|ほどの(?:小さな|大きな)?(?:国|町|村|街|集落|学校|店)|人が(?:暮ら|住)|人の(?:人|民|住人)?が(?:暮ら|住)|(?:人々|人びと|民|住民|者|人)が(?:暮ら|住|生き)|ほどの(?:小さな|大きな)?(?:組|隊|一団|集団|組織|ギルド|部隊|一座|旅団|教団|会社|商会|一族|里|宿|部|団|船|城)|で構成|からな[るっり]|(?:が|の)全員|が暮らす|が住む|建て|きり|の設定|でできて|で(?:成り|なり)立|から(?:でき|構成)/;
  const RE_COUNT1 = re(`([一-龠ァ-ヴー]{1,8})(?:は|が|も)(?:、)?(?:全部で|およそ|約)?(${NUM})(?=(?:も|は|ほど|以上|近く|余り|あまり)?(?:ある|あり|あった|そろ|揃|並|い[るた]))`);
  function counts(S) {
    return memo(S, 'count', () => all(RE_COUNT, S.str).concat(all(RE_COUNT0, S.str).filter((m) => toNum(m[2]) >= 5).map((m) => { m[3] = '人'; return m; })).concat(all(RE_COUNT1, S.str).map((m) => { const at = m.index + m[0].length - m[2].length; const q = [m[2], '', m[2], '？', undefined]; q.index = at; return q; })).map((m) => {
      const word = m[4] || ''; const s = m.index + (m[1] ? m[1].length : 0); const e = m.index + m[0].length;
      if (inEnt(S, s, e)) return null;
      const n = word ? toNum(word) : toNum(m[2]); if (!Number.isFinite(n)) return null;
      const ctr = word ? (/り$/.test(word) ? '人' : 'つ') : m[3].replace('名', '人').replace('階建て', '階建').replace(/^[ヶカ箇]所$/, 'か所').replace('匹', '頭').replace('部隊', '隊').replace('個', 'つ').replace('羽', '頭');
      if (m[1] === '数' || m[1] === '何') return null;
      if (/^ずつ/.test(S.str.slice(e))) { const k = /東西南北|四方|四隅|四つ角/.test(S.str) ? 4 : /両側|両端|左右|両脇|東西|南北|前後|両方/.test(S.str) ? 2 : 0; if (!k) return null; const C = S.C; const i = chunkAt(C, s); const b = C[i].s < s ? C[i].c.slice(0, s - C[i].s) : (C[i - 1] && !C[i - 1].ent && C[i - 1].kind === 'n' ? C[i - 1].c : ''); return { n: n * k, lo: n * k, hi: n * k, ctr, s, e: e + 2, i, w: S.str.slice(s, e + 2), after: [], direct: null, headEnts: [], before: b, beforeAt: C[i].s < s ? i : i - 1, total: true }; }
      const C = S.C; const i = chunkAt(C, s); const after = S.str.slice(e);
      if (/^(?:の[一二三四五六七八九十]|分の|に[一二三四五六七八九十]+[人つ本])/.test(after)) return null;
      // 「五つ並んだテント」：数のすぐあとの「並んだ・連なる・ある」は、はさんで読む
      let hs = headsFrom(C, i); if (!hs.length) { const g = /^(?:、)?(?:も)?(?:並(?:んだ|ぶ|んでいる)|連な(?:る|った)|そろった|揃った|立つ|立った|残った|残る|ある|あった)(?=[一-龠ァ-ヴー])/.exec(after); const z = g && C[chunkAt(C, e + g[0].length)]; if (z && z.kind === 'n' && z.s === e + g[0].length) hs = [z].concat(headsFrom(C, z.i)); }
      const v = Object.assign({ n, ctr, s, e, i, w: S.str.slice(s, e) }, spanOf(n, m[1] || '', after.replace(/^も(?=の|い|あ)/, '')));
      // 数がかかる言葉（四つの門・三本の銀の鍵）と、前にある言葉（門が四つ・部員は二十三人・生徒六百人）
      v.after = hs.map((x) => x.c || x.t); v.direct = hs[0] ? hs[0].ent : null; v.headEnts = hs.map((x) => x.ent);
      const c = C[i]; const pre = S.str.slice(c.s, s).replace(/[0-9０-９〇零一二三四五六七八九十百千万億数約全]+$/, '');
      v.before = pre || null; v.beforeAt = i;
      if (!pre) for (let k = i - 1; k >= 0 && k >= i - 3; k--) { const x = C[k]; if (x.brk === '。') break; if (x.kind === 'h' && /^(?:ただ|たった|わずか|およそ|ほぼ|もう|まだ|ちょうど|たしか|みんなで|あわせて|しめて|せいぜい|ざっと|ぜんぶで|なんと|いつも|たいてい|だいたい|必ず|かならず|きまって|決まって|ふつう|どれも|みな|すべて|およそ)$/.test(x.t)) continue; if (x.kind === 'n' && !x.x && (/^(?:は|が|も|を|だけで|には|にも)?$/.test(x.p) || /^(?:は|が|も|を)/.test(x.p))) { v.before = x.c; v.beforeEnt = x.ent; v.beforeAt = k; v.beforeP = x.p; break; } if (x.kind === 'v' || x.x) break; }
      v.total = TOTAL.test(S.str) || /^(?:だ|で(?:ある|、|あ)|です|。|$|ある。|あ(?:る|った)。|いる。|しか)/.test(after) || (m[1] === '全部で' || m[1] === '総勢' || m[1] === '全' || m[1] === 'わずか' || m[1] === 'たった');
      v.nth = /^(?:目)/.test(after);
      return v;
    }).filter(Boolean));
  }

  // ───── 長さ・期間・日付 ─────
  const LEN = { キロメートル: 1000, キロ: 1000, km: 1000, ｋｍ: 1000, センチメートル: 0.01, センチ: 0.01, cm: 0.01, ｃｍ: 0.01, ミリ: 0.001, メートル: 1, ｍ: 1, m: 1, 尺: 0.303, 寸: 0.0303, 丈: 3.03, フィート: 0.3048, インチ: 0.0254, マイル: 1609 };
  function lengths(S, K) {
    return memo(S, 'len', () => all(K.reLen, S.str).map((m) => {
      const s = m.index; const e = s + m[0].length; const n = toNum(m[1]); if (!Number.isFinite(n)) return null;
      if (m[2] === 'キロ' && (/(?:体重|重さ|目方|重量)(?:が|は|も|で|の)?(?:、)?[^、。]{0,8}$/.test(S.str.slice(0, s)) || /^(?:グラム|もの(?:重|荷|体重)|の(?:荷|米|石|鉄|肉|体重|重|塊|巨体)|(?:も|は|ほど)?(?:太|痩|やせ))/.test(S.str.slice(e)))) return null; // 重さの「キロ」
      let k = K.len[m[2]]; let v = n * k; const more = new RegExp('^(' + NUM + ')(センチ|cm|ｃｍ)?').exec(S.str.slice(e)); let e2 = e;
      if (/^(?:メートル|m|ｍ)$/.test(m[2]) && more) { const q = toNum(more[1]); if (q > 0 && q < 100) { v += q / 100; e2 += more[0].length; } }
      const sp = spanOf(v, S.str.slice(Math.max(0, s - 4), s), S.str.slice(e2)); return Object.assign({ v, s, e: e2, w: S.str.slice(s, e2), unit: m[2] }, sp);
    }).filter(Boolean));
  }
  const DAY = { 秒: 1 / 86400, 分: 1 / 1440, 時間: 1 / 24, 刻: 1 / 12, 日: 1, 日間: 1, 晩: 1, 昼夜: 1, 泊: 1, 週間: 7, 週: 7, 月: 30.4, か月: 30.4, ヶ月: 30.4, カ月: 30.4, ヵ月: 30.4, 箇月: 30.4, 月間: 30.4, 年: 365, 年間: 365, 世紀: 36500 };
  const RE_SPAN = re(`(?<![第0-9０-９〇零一二三四五六七八九十百千万])(数|約|およそ|丸|まる)?(?:(${NUM})(秒|分(?!の|け|か(?!か))|時間|刻|日間|昼夜|晩|泊|週間|週(?!間)|か月|ヶ月|カ月|ヵ月|箇月|年間|年|世紀|日)|(半)(日|年|月|世紀|刻|時間)|(ひと|ふた|み)(月|晩))(?!生|代|号|曜|目|付|中行|末|始|度|寄り)`);
  function spans(S) {
    return memo(S, 'span', () => all(RE_SPAN, S.str).map((m) => {
      const s = m.index; const e = s + m[0].length; let n; let u;
      if (m[4]) { n = 0.5; u = m[5]; } else if (m[6]) { n = { ひと: 1, ふた: 2, み: 3 }[m[6]]; u = m[7]; } else { n = toNum(m[2]); u = m[3]; }
      if (!Number.isFinite(n) || inEnt(S, s, e)) return null;
      if (u === '日' && /月$/.test(S.str.slice(0, s)) && !m[4]) return null; // 「八月十日」
      if (u === '年' && n > 1500) return null;
      const three = /^[、]?(?:三晩)/.test(S.str.slice(e)) && n === 3; const e2 = three ? e + S.str.slice(e).indexOf('三晩') + 2 : e;
      const after = S.str.slice(e2); const base = n * DAY[u];
      const sp = m[1] === '数' ? { lo: 2 * DAY[u] * n, hi: 9 * DAY[u] * n, about: true } : spanOf(base, m[1] ? '約' : '', after);
      return Object.assign({ d: base, n, u, s, e: e2, w: S.str.slice(s, e2), after }, sp);
    }).filter(Boolean));
  }
  const NAMED_DAY = { 元日: [1, 1], 元旦: [1, 1], 節分: [2, 3], バレンタイン: [2, 14], ひな祭り: [3, 3], 雛祭り: [3, 3], 桃の節句: [3, 3], エイプリルフール: [4, 1], こどもの日: [5, 5], 端午の節句: [5, 5], 七夕: [7, 7], ハロウィン: [10, 31], 文化の日: [11, 3], クリスマスイブ: [12, 24], クリスマスイヴ: [12, 24], クリスマス: [12, 25], 大晦日: [12, 31], 大みそか: [12, 31] };
  const RE_NAMED = re(`(${Object.keys(NAMED_DAY).sort((a, b) => b.length - a.length).join('|')})(の(?:次の日|翌日|前の日|前日))?`);
  const SEASON = { 春: [3, 5], 夏: [6, 8], 秋: [9, 11], 冬: [12, 2] }; const INTIME = '(?:ころ|頃|季節|時期|日|朝|夜|晩|午後)'; const SEASONP = [['春', new RegExp(`桜(?:の花)?(?:の|が)(?:、)?(?:咲く|咲いた|咲き(?:はじめ|始め|誇)[るた]|満開の|散る|散り(?:はじめ|始め)[るた])${INTIME}`)], ['夏', new RegExp(`蝉(?:しぐれの|時雨の|の(?:鳴く|声のする)|が(?:鳴く|うるさい))${INTIME}|梅雨の(?:さなか|最中|ころ|頃)`)], ['秋', new RegExp(`(?:紅葉|もみじ|銀杏)(?:の|が)(?:[^、。]{0,6}?)(?:色づく|染まる|散る|見ごろの|美しい|きれいな|落ちる)?${INTIME}`)]];
  /** 日付（年・月・日・季節）。cal … { months: 月の名前 } */
  function dates(S, K) {
    return memo(S, 'date', () => {
      const out = []; const used = [];
      const put = (o) => { if (!used.some(([a, b]) => o.s < b && o.e > a)) { used.push([o.s, o.e]); out.push(o); } };
      const mn = K.months.length ? '|' + K.months.map(esc).sort((a, b) => b.length - a.length).join('|') : '';
      all(re(`(?:([一-龠ァ-ヴー]{0,5}?)(${NUM}|元)年(?!前|後|間|生|ぶり|目|たっ|経|も|を|が|の(?:あいだ|間)|あまり|以上|近く|にわた|に(?:及|な)|近)(?:の|、)?\\s*)?(?:(?:(${NUM})月(?!間|後|前|も)${mn.replace(/^\|/, '|(?:')}${mn ? ')' : ''})(?:の|、)?(?:(${NUM})日(?!間|後|前|目|で|も|を|が過))?|([春夏秋冬])(?![一-龠]))?`), S.str).forEach((m) => {
        if (!m[0]) return; const s0 = m.index; let y = null; let era = '';
        if (m[2]) { y = m[2] === '元' ? 1 : toNum(m[2]); era = m[1] || ''; if (!era && y < 200 && /(?:て|で|から|もう|早|早くも|かれこれ|およそ|約|ほぼ|以来|すでに|ちょうど)(?:、)?$/.test(S.str.slice(0, s0))) return; }
        const body = m[0].slice(m[2] ? m[0].indexOf('年') + 1 : 0); let mo = null; let d = m[4] ? toNum(m[4]) : null;
        if (m[3]) mo = toNum(m[3]); else { const k = K.months.findIndex((x) => body.includes(x)); if (k >= 0) mo = k + 1; }
        if (y == null && mo == null && !m[5]) return; if (mo != null && (mo < 1 || mo > Math.max(12, K.months.length))) return;
        put({ y, era, m: mo, d, sea: m[5] || null, s: s0, e: s0 + m[0].replace(/(?:の|、)$/, '').length, w: m[0].replace(/(?:の|、)$/, '') });
      });
      all(RE_NAMED, S.str).forEach((m) => { let [mo, d] = NAMED_DAY[m[1]]; if (/次の日|翌日/.test(m[2] || '')) d++; if (/前/.test(m[2] || '')) d--; put({ y: null, era: '', m: mo, d, s: m.index, e: m.index + m[0].length, w: m[0], named: true }); });
      if (!out.length) SEASONP.forEach(([sea, r]) => { const m = r.exec(S.str); if (m) put({ y: null, era: '', m: null, d: null, sea, s: m.index, e: m.index + m[0].length, w: m[0] }); });
      return out;
    });
  }

  // ───── 事がら（設定から読み取ったこと） ─────
  // f … { id, kind, key, owner（登録の ID。世界の決まりは ''）, types, name, label, src, gate, judge(S, f, K, out) }
  // out(level, s, e, note) … level は 'same'（合っている）・'bad'（食い違い）・'maybe'（確かめて）
  const MALE = '男|少年|男の子|青年|息子|兄|弟|父|父親|夫|王子|紳士|男児|男性|国王|おじさん|伯父|叔父|祖父|婿|小僧|坊や|若旦那|巨漢|大男';
  const FEMALE = '女|少女|女の子|娘|姉|妹|母|母親|妻|王女|姫|女王|淑女|婦人|女性|女児|老婆|乙女|令嬢|おばさん|伯母|叔母|祖母|嫁|お嬢さん|女騎士|女剣士|女戦士|魔女|巫女|尼|看護婦';
  const HAIR = /髪|毛$|^毛|ヘア|ボブ|三つ編み|おさげ|ポニーテール|ツインテール|おかっぱ|ショート|ロング/;

  /** 年齢 */
  function ages(S) {
    return memo(S, 'age', () => {
      const out = []; const s0 = S.str; const used = [];
      const put = (lo, hi, s, e, x) => { if (inEnt(S, s, e) || used.some(([a, b]) => s < b && e > a)) return; used.push([s, e]); const aft = s0.slice(e); const bef = s0.slice(Math.max(0, s - 12), s);
        out.push(Object.assign({ lo, hi, s, e, w: s0.slice(s, e), i: chunkAt(S.C, s),
          rel: /^(?:も|ほど|ばかり|くらい)?(?:年上|年下|年長|年少|上|下|差|違|離れ|若|分|若返)/.test(aft) || /(?:より|と)$/.test(bef) && /^(?:ほど)?(?:上|下)/.test(aft),
          at: /^(?:だった|になる|になった|になったばかり)?(?:の)?(?:とき|時(?!間)|頃|ころ|年|春|夏|秋|冬|夜|朝|誕生日の|折|若さ)/.test(aft) && !/^(?:に|を)なる/.test(aft) || /^で(?!は|も|す|あ|し|、|。|$|な)/.test(aft) || /^(?:から|まで|に(?:は|して|なる前|なるまで|満たないうち))/.test(aft) || /^の若さで/.test(aft),
          cond: /^(?:だ|に)?(?:なら|だったら|になったら|になるころ|になる頃|になるまで|になれば|になっても|までに)/.test(aft) || /(?:(?:数えれ|すれ|合わせれ|足せ)ば|(?:数え|計算す|換算す|合わせ)ると)(?:、)?(?:もう|およそ|約|だいたい)?(?:、)?$/.test(s0.slice(0, s)), like: RE_LIKE.test(aft) || /まるで/.test(s0.slice(0, s)) && /の?(?:よう|みたい|ごと)/.test(aft), neg: RE_NEGAFTER.test(aft),
          low: /^(?:に|にも)(?:なら|なって(?:い)?な|満た|届か)/.test(aft), next: /今年(?:で|の)|来年|もうすぐ|まもなく|間もなく|じき|あと/.test(s0.slice(0, s)) || /^(?:になろう|に手が届)/.test(aft), naru: /^に(?:なる|なった|なって|なり)/.test(aft) }, x || {})); };
      all(re(`(${NUM})(歳|才|さい)(代)?(?!児|馬|月)`), s0).forEach((m) => { if (/^[千万]$/.test(m[1])) return; /* 「万歳」「千歳」 */ const n = toNum(m[1]); const e = m.index + m[0].length; const p = spanOf(n, s0.slice(Math.max(0, m.index - 3), m.index), s0.slice(e)); put(p.open || p.about ? p.lo : n, p.open || p.about ? p.hi : n, m.index, e, { about: p.about || p.open }); });
      all(re(`(${NUM})代(前半|半ば|なかば|後半)?(?![目わ理金々官役表々替])`), s0).forEach((m) => { const n = toNum(m[1]); if (n % 10 || n > 900) return; const q = m[2]; const lo = n + (q === '後半' ? 5 : /半ば|なかば/.test(q || '') ? 3 : 0); const hi = n + (q === '前半' ? 4 : /半ば|なかば/.test(q || '') ? 7 : 9); put(lo, hi, m.index, m.index + m[0].length); });
      all(re(`(${NUMS})(つ)?(?=に(?:なる|なった|なって|なり|もなる|もなら|もなって|も満|手が届)|の(?:とき|時|頃|ころ|子|少年|少女|娘|誕生日|春|夏|秋|冬|祝い)|を(?:とう|もう|すで|と)?[^、。]{0,3}?(?:過ぎ|すぎ|超え|越え|迎え|回っ|まわ|数え)|(?:過ぎ|すぎ|半ば|なかば|前後|がらみ|そこそこ)(?:の|で|だ|に|、|と)|だ(?:よ|ぜ|。|、|と|けど|が|し|から|$)|だった(?:。|が|、|$)|です|でした|でございます|ですよ|よ。|よ$|、)`), s0).forEach((m) => {
        const w = m[1]; const n = toNum(w); const s = m.index; const e = s + m[0].length; if (!(n >= 1 && n <= 400) || /[第0-9０-９〇零一二三四五六七八九十百千約年月日時分]$/.test(s0.slice(0, s))) return;
        if ((m[2] || /つ$/.test(w)) && n > 10) return; if (!m[2] && !/つ$|はたち|とお/.test(w) && n < 11) return; if (/^(?:人|本|枚)/.test(s0.slice(e))) return;
        const bare = /^(?:だ|です|でし|でご|よ|、)/.test(s0.slice(e)); if (bare && !(S.dlg && s0.slice(0, s).replace(/^[^ぁ-ん一-龠]*/, '').length <= 6) && !(/(?:もう|まだ|やっと|ついに|とうとう|ようやく|今年(?:で|、)?|当年|数えで|とって)(?:、)?$/.test(s0.slice(0, s)) && n <= 120)) return;
        if (/^、/.test(s0.slice(e))) return;
        const q = /^(?:半ば|なかば)/.test(s0.slice(e)); const p = spanOf(n, '', s0.slice(e)); put(q ? n + 3 : p.open ? p.lo : n, q ? n + 7 : p.open ? p.hi : n, s, e, { about: p.about || p.open, bare: true });
      });
      S.M.forEach((x) => { if (!x.entryId) return; const b = s0.slice(0, x.start - S.base); const m = re(`(?<![第年月日時分数〇零一二三四五六七八九十百千0-9０-９])(${NUMS})の$`, '').exec(b); const n = m ? toNum(m[1]) : 0; if (n >= 11 && n <= 120) put(n, n, m.index, m.index + m[1].length, { bare: true }); });
      if (S.dlg && S.asked === 'age') { const m = new RegExp(`^(?:[…・、。\\s　]|ええと|えっと|もう|まだ|今年で|数えで|たしか|確か|あたしは|俺は|僕は|私は)*(${NUMS})(?:つ)?(?=[。…！!、]|よ|さ|だ|です|になっ|$)`).exec(s0); const n = m ? toNum(m[1]) : 0; if (n >= 1 && n <= 400) put(n, n, m[0].length - m[1].length, m[0].length, { bare: true }); }
      all(re(`(?:齢|よわい|御年|当年とって)(${NUM})|(${NUM})年(?:あまり|余り|以上|近く|もの歳月|もの時)?(?:を|も|ほど)?(?:生き|の(?:人生|生涯|時を生き|歳月を生き))`), s0).forEach((m) => { const n = toNum(m[1] || m[2]); put(n * 0.85, /あまり|余り|以上/.test(m[0]) ? n * 1.5 : n * 1.15, m.index, m.index + m[0].length, { about: true }); });
      Object.entries({ 還暦: [60, 61], 古希: [70, 70], 喜寿: [77, 77], 傘寿: [80, 80], 米寿: [88, 88], 卒寿: [90, 90], 白寿: [99, 99], 三十路: [30, 39], 四十路: [40, 49], 五十路: [50, 59], 不惑: [40, 40] }).forEach(([w, [lo, hi]]) => { const k = s0.indexOf(w); if (k >= 0) put(lo, hi, k, k + w.length, { at: false }); });
      return out;
    });
  }
  const ageFact = (set) => ({
    kind: '年齢', key: 'age', set, gate: /[歳才代つ路]|さい|に(?:も?な|手)|を(?:.{0,3})(?:過|す|超|越|迎|回)|半ば|だよ|です|でした|(?:もう|まだ|やっと|今年|とうとう)|^[^ぁ-ん]*[〇零一二三四五六七八九十百]+|還暦|古希|喜寿|傘寿|米寿|卒寿|白寿|はたち|生き|年上|年下/,
    judge(S, f, K, out) {
      ages(S).forEach((h) => {
        if (h.rel || h.at || h.cond || h.like || h.neg || S.past || S.unreal) return;
        const asked = S.dlg && h.bare && !mine(S, h.s, f) && S.speaker === f.owner && (S.asked === 'age' || /^[^一-龠]*$/.test(S.str.slice(0, h.s))) && !/^(?:前後|がらみ|そこそこ|過ぎ|すぎ|半ば|なかば)?の/.test(S.str.slice(h.e)); { const c = S.C[chunkAt(S.C, h.s)]; const v = /^(?:歳|才|代)?(?:を|に)(?:とうに|とっくに|少し|もう)?(?:[^、。]{0,3}?)(?:越|超|過|回|近|迎|届)[^、。はがをに]{0,4}(?=[一-龠ァ-ヴー])/.exec(S.str.slice(h.e)); const n = v && S.C[chunkAt(S.C, h.e + v[0].length)]; if (c && n && n.kind === 'n' && !n.ent && n.i > c.i && /^(?:が|は|も|に|を|と|の)/.test(n.p) && !/^(?:年|歳|顔|体|身|頃|ころ)$/.test(n.c)) return; } // 「いくつだっけ」「十九だよ」
        if (!asked && !mine(S, h.s, f)) return;
        let { lo, hi } = h; if (h.low) lo = 0; if (h.next || h.naru) lo -= 1; if (/もうすぐ|まもなく|間もなく|じき|手が届/.test(S.str)) { lo -= 3; } if (/来年/.test(S.str)) { hi -= 1; }
        out(lo <= set.max && hi >= set.min ? 'same' : 'bad', h.s, h.e);
      });
    },
  });
  /** 二人の年の差・双子（両方の年齢が決まっているとき） */
  const relAgeFact = () => ({
    kind: '年の差', key: 'relage', gate: /年上|年下|年長|年少|同い年|双子|つ[上下]|歳[上下]/,
    judge(S, f, K, out) {
      const age = (id) => K.age[id];
      const pair = (x, y, sign, n, s, e) => { const a = age(x); const b = age(y); if (!a || !b || x === y) return; const lo = a.min - b.max; const hi = a.max - b.min; const ok = n == null ? (sign > 0 ? hi > 0 : sign < 0 ? lo < 0 : lo <= 0 && hi >= 0) : hi >= sign * n - 1 && lo <= sign * n + 1 && (sign > 0 ? hi > 0 : lo < 0); out(ok ? 'same' : 'bad', s, e, `設定では、${K.name(x)}は${ageText(a)}、${K.name(y)}は${ageText(b)}です`); };
      const people = S.M.filter((m) => m.entryId && K.isPerson(m.entryId));
      all(re(`(${NUMS})?(?:つ|歳|才)?(?:ほど|も)?(年上|年下|年長|年少|(?<=[つ歳才])[上下](?=の|で|だ|に|、|。)|同い年)`), S.str).forEach((m) => {
        const s = m.index; const e = s + m[0].length; const n = m[1] ? toNum(m[1]) : null; const sign = /上|長/.test(m[2]) ? 1 : /下|少/.test(m[2]) ? -1 : 0;
        if (S.unreal || RE_NEGAFTER.test(S.str.slice(e))) return;
        // 「セレナはリオより三つ年上」「リオの一つ年下」「四つ下の妹ミーナを、リオは…」
        const before = people.filter((p) => p.end - S.base <= s); const after = people.filter((p) => p.start - S.base >= e);
        const base = before.filter((p) => /^(?:よりも?|の|と|とは)/.test(S.str.slice(Con.afterName(S.str, p.end - S.base).end))).pop();
        const sub = before.filter((p) => /^(?:は|が|も)/.test(S.str.slice(Con.afterName(S.str, p.end - S.base).end)))[0];
        const adn = after.find((p) => p.start - S.base - e <= 6 && !/[、。はがを]/.test(S.str.slice(e, p.start - S.base)));
        if (adn) { const other = sub || people.find((p) => p.entryId !== adn.entryId && /^(?:は|が|も|には)/.test(S.str.slice(Con.afterName(S.str, p.end - S.base).end))) || base; if (other) pair(adn.entryId, other.entryId, sign, sign ? n : null, s, e); } else if (sub && base && base !== sub) pair(sub.entryId, base.entryId, sign, sign ? n : null, s, e);
      });
      const tw = /双子/.exec(S.str); if (tw && !S.unreal && !RE_NEGAFTER.test(S.str.slice(tw.index + 2)) && !RE_LIKE.test(S.str.slice(tw.index + 2))) { const q = people.filter((p) => p.end - S.base <= tw.index); const ids = [...new Set(q.map((p) => p.entryId))]; if (ids.length === 2) pair(ids[0], ids[1], 0, null, tw.index, tw.index + 2); }
    },
  });
  const ageText = (a) => (a.min === a.max ? a.min + '歳' : `${a.min}〜${a.max}歳`);

  /** 誕生日 */
  const birthFact = (d) => ({
    kind: '誕生日', key: 'birthday', gate: /誕生日|生まれ|バースデー/,
    judge(S, f, K, out) {
      const b = /誕生日|バースデー/.exec(S.str) || /生まれたのは(?=、?[^、。]{0,14}(?:だ|で|と|。|$))|(?<=月(?:の[^、。]{1,6})?)に(?=(?:は)?生まれ(?:た|る))/.exec(S.str); const q = /([春夏秋冬])生まれ/.exec(S.str);
      if (q && d.m && mine(S, q.index, f)) { const sm = SEASON[q[1]]; const ok = sm[0] <= sm[1] ? d.m >= sm[0] - 1 && d.m <= sm[1] + 1 : d.m >= sm[0] - 1 || d.m <= sm[1] + 1; if (K.months.length === 12 && K.isek) return; out(ok ? 'same' : 'bad', q.index, q.index + q[0].length); }
      if (!b || S.unreal) return; const o = mine(S, b.index, f); if (!o) return;
      dates(S, K).forEach((x) => { if (!x.m) return; if (/^(?:に|から|まで)?[^、。]{0,4}(?:過ぎ|前|あと|後)/.test(S.str.slice(x.e))) return; out(x.m === d.m && (!x.d || !d.d || x.d === d.d) ? 'same' : 'bad', x.s, x.e); });
    },
  });

  /** 身長・背の高さ・体つき */
  const TALL = /背が高|背の高|長身|のっぽ|大柄|大男|巨漢|上背がある|上背のある/g; const SHORT = /背が低|背の低|背は低|小柄|小男|ちび(?!っ|ち)|背が小さ|背の小さ|小さな体/g;
  const heightFact = (v, tall, g) => ({
    kind: '身長', key: 'height', gate: /背|身長|身の丈|長身|大柄|小柄|大男|小男|巨漢|センチ|cm|ｃｍ|メートル|のっぽ|ちび/,
    judge(S, f, K, out) {
      if (S.unreal) return;
      const cmp = (s) => /より(?:も)?[^、。]{0,12}$/.test(S.str.slice(0, s)) || /分だけ$|分も$/.test(S.str.slice(0, s));
      if (v) lengths(S, K).forEach((h) => {
        const aft = S.str.slice(h.e); if (/^(?:も|ほど|ばかり|だけ|くらい)?(?:先|離|後|前|上[^背]|下|伸|縮|背が伸|跳|飛|進|近づ|高く|低く|四方|の(?:距離|高さ|ところ|棒|塀))/.test(aft) || h.v < 0.5 || h.v > 4) return;
        const key = /身長|背丈|上背|背は|背が|身の丈|長身|体躯|背の高さ/.test(S.str); const o = mine(S, h.s, f); if (!o || !(key || (o.how === 'adn' || o.how === 'rel') || S.dlg && o.how === 'subj' && h.v > 1 && h.v < 3 && /^(?:も|は|ほど|近く|以上|ちょうど|くらい|と少し|ちょっと)*(?:ある|あり|です|だ(?!け)|しかな)/.test(aft) || /^の(?:大男|小男|巨漢|体|長身|男|女|少)/.test(aft))) return;
        if (/体(?:が|を|は)/.test(aft.slice(0, 14)) && !key && o.how === 'pos') return;
        const lo = h.about || h.open ? h.lo : h.v - 0.012; const hi = h.about || h.open ? Math.min(h.hi, h.v + 0.12) : h.v + 0.012; const lo2 = h.about || h.open ? Math.max(h.lo, h.v - 0.06) : lo;
        out(lo2 <= v + 0.011 && hi >= v - 0.011 ? 'same' : 'bad', h.s, h.e);
      });
      if (v && !/センチ|cm|ｃｍ|メートル/.test(S.str)) all(re(`(?:身長|背丈|上背)(?:は|が|も)?、?(?:約|およそ)?(${NUM})(?![人本枚歳年])`), S.str).forEach((m) => { const n = toNum(m[1]); const s = m.index + m[0].length - m[1].length; if (n < 100 || n > 230 || !mine(S, m.index, f)) return; out(Math.abs(n / 100 - v) <= 0.06 ? 'same' : 'bad', s, s + m[1].length); });
      const t2 = tall || (v && g ? (v >= (g === '女' ? 1.66 : 1.75) ? 1 : v <= (g === '女' ? 1.53 : 1.63) ? -1 : 0) : 0);
      if (t2) [[TALL, 1], [SHORT, -1]].forEach(([r, sg]) => all(r, S.str).forEach((m) => { const e = m.index + m[0].length; if (cmp(m.index) || RE_NEGAFTER.test(S.str.slice(e).replace(/^[いく]/, '')) || /^くな/.test(S.str.slice(e)) || RE_LIKE.test(S.str.slice(e)) || S.past || !mine(S, m.index, f)) return; if (!tall && sg !== t2 && /の中で|としては|わりに|割に|だが、?声/.test(S.str)) return; out(sg === t2 ? 'same' : 'bad', m.index, e); }));
    },
  });
  const RE_BIG = /大柄|大男|巨漢|がっしり|がっちり/;
  const BUILD = [['細', '細身|痩せ型|痩身|華奢|ほっそり|やせ(?:た|て|っぽ|ぎす)|痩せ(?:た|て|っぽ|ぎす|こけ)|やせこけ|すらりと|ひょろ'], ['太', '太った|太って|太め|肥え|肥満|恰幅|でっぷり|小太り|ずんぐり|丸々と|ぽっちゃり'], ['筋', '筋肉質|筋骨|がっしり|屈強|たくましい体|鍛え上げ']];
  const buildFact = (g) => ({
    kind: '体つき', key: 'build', gate: /細身|痩|やせ|華奢|ほっそり|すらり|ひょろ|太|肥|恰幅|でっぷり|ずんぐり|丸々|ぽっちゃり|筋|がっしり|屈強|たくましい/,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return;
      BUILD.forEach(([k, w]) => all(re(w), S.str).forEach((m) => { const e = m.index + m[0].length; if (RE_LIKE.test(S.str.slice(e)) || /^(?:木|柱|腕|枝|声|道|川|綱|首|月|剣|猫|犬|馬)/.test(S.str.slice(e)) || !mine(S, m.index, f)) return; if (k === g) out('same', m.index, e); else if (g === '大') { if (k === '細') out('maybe', m.index, e); } else if (k !== '筋' && g !== '筋') out('bad', m.index, e); }));
    },
  });

  /** 性別 */
  const RE_GEN = re(`(${FEMALE.split('|').concat(MALE.split('|')).sort((a, b) => b.length - a.length).join('|')})`);
  /** 性別の言葉のあとの言い切り（「だけ」「だの」「さん」だけでは、言い切りではない） */
  const RE_GCOP = /^(?:さん|ちゃん|様|さま)?(?:だ(?!け(?!ど|れど)|らけ|の|か(?!ら)|って)|である|であった|です|でした|で(?=、|あり|は(?:あ|な)|も(?:あ|な)|$)|なの|なんだ|なんです|じゃ(?!な|あ)|さ(?=[。、！？]|$)|よ(?=[。、！？]|$)|ね(?=[。、！？]|$)|(?=[。！？]|$))/;
  /** 「妙な女だと思った」「奥さんの女であるという事」：文の主語のことではない */
  const RE_GQUOTE = /^(?:さん|ちゃん|様|さま)?(?:だ|です|である|だった|でした|であった|よ|ね|な|か|なの|さ)*、?と(?:いう(?:事|こと|点|の|もの|ふう|風)|(?:は|も|か|ばかり)?[^。、]{0,10}?(?:思|云|言[っいうわ]|考|見え|見て|見|聞|教|感|気|忘|知|呼|叫|答|返|つぶや|呟|笑|信じ|分|わか|名乗|勘違|間違))/;
  const RE_OTHERS = /(?:^|[、。]|[はがもをにでと])(?:これ|それ|あれ|こちら|そちら|あちら|こいつ|そいつ|あいつ|だれ|誰|相手|[こそあ]の(?:人|ひと|方|子|男|女|者))(?:は|が|も|こそ)[^。]*$/;
  const KINW = /^(?:娘|姉|妹|兄|弟|母|母親|父|父親|妻|夫|嫁|婿|息子|叔母|伯母|叔父|伯父|祖母|祖父|おばさん|おじさん)$/;
  const genderFact = (g) => ({
    kind: '性別', key: 'gender', gate: new RegExp(`${MALE}|${FEMALE}|女だてら|男勝り|紅一点`),
    judge(S, f, K, out) {
      const w = /女だてら|男勝り|紅一点/.exec(S.str); if (w && mine(S, w.index, f)) out(g === '女' ? 'same' : 'bad', w.index, w.index + w[0].length);
      if (S.unreal) return;
      all(RE_GEN, S.str).forEach((m) => {
        const s = m.index; const e = s + m[0].length; const C = S.C; const i = chunkAt(C, s + m[0].replace(/さん$/, '').length - 1); const c = C[i]; if (inEnt(S, s, e) || e < c.ce || c.ent) return; // 「女王」の中の「女」など、語の途中は見ない
        if (/[彼男]$/.test(S.str.slice(c.s, s))) return; const isF = new RegExp(`^(?:${FEMALE})$`).test(m[0]); const aft = S.str.slice(e);
        if (RE_LIKE.test(aft) || RE_NEGAFTER.test(aft) || /^(?:たち|達|ら(?=[はがをにのと])|物|手|装|役|らし|扱い)/.test(aft)) return;
        const l = link(c); let o = null; const n = C[i + 1]; let lv = 'bad';
        // 「少女のリオ」「少女リオ」：名前がすぐ続く。「リオは…少女だ」：言い切り
        if (n && n.ent && (l === 'g' || l === 'の' || (c.brk === '、' && !c.t && !KINW.test(m[0]) && !/^(?:、|と|や)/.test(S.str.slice(n.ce))))) { o = n.ent; if (KINW.test(m[0]) && l === 'の') { const p = C[i - 1]; if (!p || link(p) !== 'の') return; } } else if (n && n.ent && l === 'rel') o = null; else if (RE_GCOP.test(aft) && !RE_GQUOTE.test(aft)) {
          // 「リオの妹だ」は妹のこと。「商家の跡取り息子だ」「活発な少女だ」は主語のこと
          if (RE_OTHERS.test(S.str.slice(0, s))) return; let sb = null;
          for (let k = i - 1; k >= 0; k--) {
            const x = C[k]; if (x.brk === '。') break; if (!isSubj(x)) continue;
            if (/^が/.test(x.p) && C.slice(k + 1, i).some((q) => q.kind === 'v' && link(q) === 'rel' && headsFrom(C, q.i).includes(c))) continue; // 「三四郎が会った女」の三四郎
            sb = x; break;
          }
          if (sb) o = sb.ent || (J.ME.test(sb.c) || /^彼女?$/.test(sb.c) ? S.pron(sb.c) : null);
          else if (S.carry && S.carry.sure >= 0.8 && !KINW.test(m[0]) && /^(?:だ|である|だった|であった|です|でした)(?:。|$)/.test(aft) && !C.some((x) => x !== c && !x.ent && (isPerson(x) || /^(?:当人|本人|相手)$/.test(x.c)))) { o = S.carry.id; lv = 'maybe'; }
        }
        if (o !== f.owner) return;
        out((isF ? '女' : '男') === g ? 'same' : lv, s, e);
      });
    },
  });

  /** 髪の長さ・髪形（0 坊主 〜 4 長い） */
  const HAIRLEN = [[1.5, 'ショートボブ|ショートのボブ'], [0, '坊主頭?|スキンヘッド|禿げ|禿頭|はげ頭|丸刈り|剃り上げ'], [1, '短髪|ショートヘア|ショートカット|(?:黒|金|銀|白|茶|赤|栗色|灰色|髪)の?(?:は|を)?ショート(?!の?ボブ|ケーキ|パンツ|スカート|コート|ブーツ)|短い[^、。はがをに]{0,5}髪|髪(?:は|が|を)[^、。]{0,3}短|短く刈|短く切|刈り上げ|角刈り|刈り込んだ[^、。はがをに]{0,3}髪|短く[^、。]{0,5}髪'],
    [2, '(?<!ショート|ショートの)ボブ|おかっぱ|肩まで(?:の|ある|届く|伸)|肩に(?:届|かか)|肩口で|顎まで|あごまで|肩の上で|(?:肩|顎|あご)(?:の(?:あたり|線|高さ))?で(?:、)?(?:ぷつりと|まっすぐ)?(?:切りそろえ|切り揃え)'], [3, 'セミロング|肩を過ぎ|肩より長|胸まで(?:の|ある|届)|肩甲骨'], [4, '長髪|ロングヘア|(?:色|黒|金|銀|白|茶|赤|髪)の?ロング(?!コート|スカート|ブーツ)|長い[^、。はがをに前]{0,5}髪|髪(?:は|が)[^、。]{0,3}長|伸びっぱなし|伸び放題|腰まで|腰に届|背中まで|背中に届|背中に流|足首まで|膝まで伸']];
  const TIED = /束ね|結わえ|結い|結っ|三つ編み|ポニーテール|ツインテール|お団子|編ん|編み上げ/;
  function hairs(S) {
    return memo(S, 'hair', () => { const out = []; if (!/髪|ヘア|ショート|ロング|ボブ|おかっぱ|坊主|刈り|禿|スキンヘッド|三つ編み|テール|頭/.test(S.str)) return out;
      HAIRLEN.forEach(([n, w]) => all(re(w), S.str).forEach((m) => { const s = m.index; const e = s + m[0].length; if (/前髪|鼻毛|眉|まつ毛/.test(m[0]) || !/髪|ヘア|刈|ショート|ロング|ボブ|おかっぱ|坊主|禿|はげ|スキン/.test(m[0]) && !/髪|三つ編み|ヘア/.test(S.str)) return; if (n >= 2 && /^(?:肩|腰|背中|胸|膝|足首|顎|あご)/.test(m[0]) && !/髪/.test(S.str.slice(Math.max(0, s - 14), e + 14))) return; if (inEnt(S, s, e)) return; out.push({ n, s, e }); }));
      const t = TIED.exec(S.str); if (t && /髪|三つ編み|テール|お団子/.test(S.str.slice(Math.max(0, t.index - 14), t.index + 8))) out.push({ n: 2.5, tied: true, s: t.index, e: t.index + t[0].length });
      return out; });
  }
  const hairFact = (n) => ({
    kind: '髪の長さ', key: 'hairlen', gate: /髪|ヘア|ショート|ロング|ボブ|おかっぱ|坊主|刈り|禿|スキンヘッド|三つ編み|テール/,
    judge(S, f, K, out) {
      if (S.unreal || S.past || /ウィッグ|かつら|カツラ|切っ(?:た(?![^、。はがをに]{0,2}髪)|て)|伸ばし|(?<!まで|に)伸び(?:た|て)/.test(S.str)) return;
      hairs(S).forEach((h) => {
        let o = mine(S, h.s, f); if (!o && h.tied) { const k = S.str.search(/髪/); if (k >= 0) o = mine(S, k, f); } if (!o) return;
        if (h.tied) { if (n <= 1) out('maybe', h.s, h.e); return; } const d = Math.abs(h.n - n);
        out(d < 1 || n + h.n === 5 && d === 1 ? 'same' : d >= 2 || (n === 1 && h.n >= 2) || (n >= 3 && h.n <= 2 && d > 1) ? 'bad' : 'maybe', h.s, h.e);
      });
    },
  });

  /** 色（髪・目・耳飾り・鱗・制服・そのもの など） */
  const sideOf = (w) => (/^(?:右|左)/.exec(w || '') || [''])[0];
  const colorFact = (g, head, self, parent, alt) => ({
    kind: '色', key: 'color:' + (self ? 'self' : norm(head)), gate: RE_COLOR1, tint: g,
    judge(S, f, K, out) {
      if (S.unreal) return;
      const hair = !self && HAIR.test(head) && K.isPerson(f.owner); const eye = norm(head) === '目';
      colors(S).forEach((h) => {
        if (h.shine && h.shine.ent === f.owner && !/^(?:place|character|creature)$/.test(K.type(f.owner)) && (self || K.names(f.owner).some((n) => sameHead(n, head)))) h = Object.assign({}, h, { type: 'pred', heads: [h.shine.c], direct: h.shine.ent });
        if (h.type === 'adv' || !h.heads.length) return; const h0 = h.heads[0]; const aft = S.str.slice(h.e);
        if (/^(?:色)?(?:く(?:は)?な|では|じゃ)/.test(aft)) return;
        let ok = false;
        if (self) ok = h.direct === f.owner || !!alt && h.heads.some((x) => x && alt.some((a) => sameHead(a, x))) && !!mine(S, h.s, f) || (K.type(f.owner) === 'creature' && h.heads.some((x) => /^(?:毛|毛並み|毛並|体毛|毛皮|体|身体|姿|巨体|羽|羽毛|背|背中)$/.test(x)) && !!mine(S, h.s, f)) || (h.heads.some((x) => x && K.selfWords[f.owner] && K.selfWords[f.owner].has(x)) && !!mine(S, h.s, f)); else if (hair) ok = (HAIR.test(h0) || h.type === 'adn' && h0 === '頭') && !/前髪|眉|まつ/.test(h0); else ok = (sameHead(h0, head) || RE_HAT.test(h0) && RE_HAT.test(head)) && (!parent || h.heads.length < 2 || h.heads.some((x) => sameHead(x, parent)) || !/^(?:縁|柄|紐|石|飾り|布)$/.test(norm(head)));
        if (!ok) return; if (!self && !mine(S, h.s, f) && !(!K.isPerson(f.owner) && h.type === 'adn' && GEN && (S.o = GEN.about(S, f, h.s, true)))) return; const s0 = self ? '' : sideOf(head); const s1 = s0 && sideOf(h0); if (s0 && s1 && s0 !== s1) return;
        const tt = tinted(S, h, eye || hair); if (tt && !(hair && h.type === 'comp') && !(h.type === 'adn' && [...h.g].every((x) => /^(?:青|緑|紫|黒|灰)$/.test(x)) && RE_SUNLIT.test(S.str)) && !(h.type === 'adn' && [...h.g].every((x) => /^(?:白|金|銀)$/.test(x)) && /泥|汚れ/.test(tt) && !RE_TINT.test(tt.replace(/泥(?:水)?|汚れ/g, '')))) return; if (eye && h.g.has('赤') && /泣|涙|充血|寝不足|腫/.test(S.str)) return;
        if (hair && /白髪(?:交|まじ)|白いもの/.test(S.str)) return;
        const last = h.type === 'pred' ? h.e : (h.first ? h.first.ce : S.C[h.i].ce); const fit = colorFit(h.g, g);
        // 名前のない「赤い瞳」が、その色の目を持つほかの生き物や人の設定と合うなら、そちらのこと
        if (!fit && S.o && S.o.how === 'carry' && (/^[ぁ-ん]{0,2}(?:いくつも|無数|幾つも|たくさん|ずらりと)/.test(S.str.slice(last)) || K.facts.some((x) => x.owner !== f.owner && x.key === 'color:' + (self ? 'self' : norm(head)) && x.tint && colorFit(h.g, x.tint)))) return;
        out(fit ? 'same' : 'bad', h.s, Math.max(h.e, last));
      });
    },
  });
  const RE_COLOR1 = new RegExp(RE_COLOR.source);
  /** 「夕日よりも赤い」「月の光のような銀髪」：たとえに出てくるだけの光は、色を変えない */
  const RE_TLIKE = /(?:夕日|夕陽|夕焼け?|朝日|朝焼け?|西日|月明かり|月光|月の光|血|泥|涙)(?:より(?:も)?|のよう[なに]|みたい[なに]|に似た|を思わせる|の色|色)/g;
  const RED = '赤|橙|黄|金|茶|桃|琥珀'; const PALE = '白|銀|青|灰';
  const LIGHTS = [[/夕日|夕陽|夕焼|朝日|朝焼|西日|火に照|炎に照|灯りに/g, new RegExp(`^(?:${RED})$`)], [/月明かり|月光|月の光/g, new RegExp(`^(?:${PALE})$`)], [/照らされ|照り映え|光を(?:受|浴)/g, new RegExp(`^(?:${RED}|${PALE})$`)]];
  /** 光や汚れで、色が変わって見えている文か（見えていれば、その言葉の残る文）。「青い瞳が、月明かりの下で光った」のように、色を言ったあとの光は数えない */
  const tinted = (S, h, sure) => {
    const hide = (m) => '＿'.repeat(m.length); let t = S.str.replace(RE_TLIKE, hide);
    if (h.type === 'adn' && h.first) LIGHTS.forEach(([r, g]) => { t = t.replace(r, (m, at) => (at >= h.first.ce && (sure || !Array.from(h.g).some((x) => g.test(x))) ? hide(m) : m)); });
    return RE_TINT.test(t) ? t : '';
  };
  /** 「帽子」と「ベレー帽」：かぶり物は、呼び方がちがっても同じものとして読む */
  const RE_HAT = /(?:帽子?|ベレー|ハット|キャップ)$/;
  /** 日の光や火の明かりで変わって見えるのは、赤や金のほう。「青い柱が、朝日に映える」の青は、柱の色 */
  const RE_SUNLIT = /^(?![^。]*(?:月|泥|汚れ|泣|涙|かつら|カツラ|染))[^。]*(?:夕日|夕陽|夕焼|朝日|朝焼|西日|火に照|炎に照|灯りに)/;

  /** 左右のついた特徴 */
  const ARM = /^(?:腕|手|手首|肘|指|掌|肩)$/; const LEG = /^(?:足|膝|足首|太もも|腿|もも|すね|脛|くるぶし)$/;
  const partFit = (a, b) => a === b || (ARM.test(a) && ARM.test(b)) || (LEG.test(a) && LEG.test(b)) || !a || !b;
  const sideFact = (h) => ({
    kind: '左右', key: 'side:' + h.feat, gate: /左|右|両/,
    judge(S, f, K, out) {
      if (S.unreal) return;
      sideFeats(S).forEach((x) => {
        if (x.feat !== h.feat && !(x.feat === '欠け' && /^欠け/.test(h.feat)) && !(x.feat === '不調' && h.lame) || x.side === '両') return; if (x.feat === '不調' && /矢を|血|怪我|けが|ひねっ|捻|くじい|挫|ぶつけ|転ん|撃たれ|打たれ|落ちた|痛め/.test(S.str)) return; if (/新しい|でき(?:た|て)|負っ|切られ|殴られ|斬られ|刺され|つけられ|噛まれ|撃たれ|すりむ|すり傷/.test(S.str)) return;
        if (!mine(S, x.fs, f) && !mine(S, x.ss, f)) return; const o1 = ownerOf(S, x.ss, { types: f.types }); if (o1 && o1.other) return;
        if (x.side === h.side && partFit(x.part, h.part)) out('same', x.ss, x.se); else if (partFit(x.part, h.part)) out(x.feat === '不調' && !/いつも|杖|癖|まま/.test(S.str) ? 'maybe' : 'bad', x.ss, x.se);
      });
      // 眼帯・義眼で片方の目しか見えない人の「両目」
      if (/眼帯|義眼|欠け/.test(h.feat) && h.part === '目') sides(S).forEach((x) => { if (x.side === '両' && x.part === '目' && mine(S, x.s, f)) out('bad', x.s, x.e); });
      if (/^欠け:/.test(h.feat)) sideFeats(S).forEach((x) => { if (!/^欠け:/.test(x.feat) || x.feat === h.feat || !(partFit(x.part, h.part) || /指$/.test(x.part) && /指$/.test(h.part)) || !mine(S, x.ss, f)) return; out('bad', x.s, x.e); });
      if (/^欠け:/.test(h.feat)) sides(S).forEach((x) => { const w = h.feat.slice(3); if (x.side === h.side && partFit(x.part, h.part) && new RegExp('^(?:の)?' + w).test(S.str.slice(x.e)) && !LACK.test(S.str.slice(x.e, x.e + 10)) && mine(S, x.s, f)) out('bad', x.s, x.e + w.length + 1); });
    },
  });
  /** 利き手でするのがふつうのこと（剣を抜く・字を書く・箸を使う・投げる）を、どちらの手でしたか */
  const RE_HANDACT = /(左|右)(?:の)?手(?:だけ)?(?:で、?(?:[^。、「」]{0,12}?(?:(?:剣|刀|太刀|大剣|短剣|短刀|脇差|小刀|ナイフ|刃物?|サーベル|レイピア|木刀|竹刀|銃|拳銃|杖|斧|槍|鞭)(?:を|の柄を)(?:引き?抜|抜|握|構え|振[るりっわ]|突き?出|突き?[つた]|操|投げ|取り出)|(?:字|文字|手紙|名前?|サイン|署名|絵|似顔絵|日記|メモ|返事|手帳|地図|線|図|答え?|看板)[^。、「」]{0,4}[をに](?:書|描|した?ため|記)|(?:箸|筆|絵筆|ペン|羽ペン|万年筆|鉛筆|チョーク|包丁|はさみ|鋏|針|匙|スプーン|フォーク|ラケット|バット)(?:を|で)|(?:球|ボール|石|小石|石ころ|ダーツ|手裏剣|雪玉)を(?:投げ|放)))|に(?:剣|刀|太刀|短剣|箸|筆|ペン|包丁|銃|拳銃|ラケット)を(?:握|構え|取))/g;
  const RE_ODDHAND = /慣れな|不慣れ|ぎこちな|不器用|下手|わざと|あえて|代わり|かわり|替え|換え|怪我|けが|傷つい|折れ|使えな|動かな|しびれ|痺れ|もう片方|もう一方|反対の手|逆の手|両方の手|交互|利き手(?:では|じゃ)|手でも/;
  /** 「黒衣衛の男は、…」：その組織の1人が主語の文（「全員が左利き」のような、みんなに当てはまる設定のため） */
  const member = (S, pos, f, K) => { if (K.type(f.owner) !== 'org') return null; const i = S.C.findIndex((c, k) => { const n = S.C[k + 1]; return c.ent === f.owner && /^の/.test(c.p) && n && n.kind === 'n' && !n.ent && isPerson(n) && /^(?:は|が|も)/.test(n.p) && c.s < pos; }); if (i < 0) return null; S.o = { id: f.owner, how: 'near', sure: 0.7 }; return S.o; };
  const handFact = (side) => ({
    kind: '利き手', key: 'hand', gate: /利き|[左右](?:の)?手/,
    judge(S, f, K, out) {
      if (S.unreal) return;
      if (/^[左右]$/.test(side) && !RE_ODDHAND.test(S.str)) all(RE_HANDACT, S.str).forEach((m) => { if (S.str.slice(m.index - 1, m.index) === '左' || !(mine(S, m.index, f) || member(S, m.index, f, K))) return; out(m[1] === side ? 'same' : 'maybe', m.index, m.index + m[0].indexOf('手') + 1); });
      all(/(左|右|両)利き|利き(?:手|腕)(?:の|は|である|が)?、?(左|右)/g, S.str).forEach((m) => { if (RE_NEGAFTER.test(S.str.slice(m.index + m[0].length)) || !mine(S, m.index, f)) return; const g = m[1] || m[2]; out(g === side ? 'same' : 'bad', m.index, m.index + m[0].length); });
    },
  });

  /** 数（門は四つ・部員は二十三人・三本の鍵・四本の腕） */
  const POP = /^(?:人口|住民|住人|人びと|人々|村人|町民|市民|国民|人員|兵力|総勢|人|人数)$/;
  /** 「五階建ての校舎が、桜ヶ丘高校の自慢だ」：その文に出てくる場所や組織がひとつだけなら、部分の数もそのもののこと */
  const aside = (S, f, K, x) => { if (K.isPerson(f.owner) || !x.after.length || S.dlg && !S.M.length) return null; const l = S.M.filter((q) => q.entryId && f.types(q.entryId)); if (!l.length || l.some((q) => q.entryId !== f.owner) || S.M.some((q) => q.entryId && q.entryId !== f.owner && !K.isPerson(q.entryId))) return null; const i = S.C.findIndex((q) => q.ent === f.owner); if (i < 0 || /^(?:から|まで|へ|に(?!は)|で(?!は)|より|と)/.test(S.C[i].p) || /^の(?:近|隣|向|前|外|そば|手前|東|西|南|北)/.test(S.C[i].t + (S.C[i].next ? S.C[i].next.c : ''))) return null; S.o = { id: f.owner, how: 'near', sure: 0.7 }; return S.o; };
  const countFact = (c, head, self) => ({
    kind: '数', key: `num:${c.ctr}:${self ? 'self' : norm(head)}`, gate: new RegExp(`${NUMS}`),
    judge(S, f, K, out) {
      if (S.unreal) return;
      const pop = c.ctr === '人' && POP.test(head);
      if (pop) all(re(`人口(?:は|が|も)?、?(?:約|およそ|わずか|たった)?(${NUM})(?!人)`), S.str).forEach((m) => { const s = m.index + m[0].length - m[1].length; if (!mine(S, m.index, f)) return; const n = toNum(m[1]); const p = spanOf(n, '', S.str.slice(s + m[1].length)); out(near(p, c, 0.12) ? 'same' : 'bad', s, s + m[1].length); });
      counts(S).forEach((x) => {
        if (x.ctr !== c.ctr && !(x.ctr === '？' && !self && !pop) && !(/^(?:階|階建)$/.test(x.ctr) && c.ctr === '階建') && !(/^(?:隊|組|つ)$/.test(x.ctr) && c.ctr === 'つ' && x.after.concat(x.before).some((w) => w && sameHead(w, head)))) return;
        if (/残り|もう(?:一|片)|片方|それぞれ|ずつ|うち/.test(S.str.slice(Math.max(0, x.s - 8), x.e + 3)) || /(?:あと|さらに|もう|別の|新たに|残る)(?:、)?$/.test(S.str.slice(0, x.s))) return;
        const rest = /残り|もう(?:一|片)|片方|それぞれ|ずつ|そのうち/.test(S.str); if (/^(?:階|層)$/.test(x.ctr) && x.n <= c.n && /^(?:で|に|へ|の|から|まで|を)/.test(S.str.slice(x.e))) return;
        let hit = false; const po = S.C[x.i - 1]; const poss = !!po && po.ent === f.owner && /^の$/.test(po.p) && !po.brk && x.after.length > 0; let whole = x.total || (poss && /^(?:段|階|層|章|条|弦|頁|ページ|文字)$/.test(x.ctr));
        const words = x.after.concat(x.before).filter(Boolean);
        if (pop) {
          const h0 = x.after[0]; hit = words.some((w) => POP.test(w)) || !x.after.length || (/^(?:小|大|静|貧|豊|寂|さび)/.test(h0 || '') || new RegExp(`^(?:${KINDW.place})$`).test(h0 || '')) || x.direct === f.owner || (x.total && x.beforeEnt === f.owner);
          if (x.direct === f.owner || x.beforeEnt === f.owner && /^は/.test(x.beforeP || '') && x.total) whole = true; if (/^(?:人|人々|住民|住人|国民|市民|村人)$/.test(h0 || '') && !/暮ら|住|いる|抱え|擁/.test(S.str)) whole = false;
          const made = x.beforeEnt === f.owner && (/から(?:な[るりっ]|でき|成|構成)|で構成|を擁|を抱え/.test(S.str) || /^は/.test(x.beforeP || '') && /^(?:精鋭|集まり|集団|一団|組織|部隊|小隊|所帯|大所帯|グループ|チーム|パーティー?|仲間|連中|面々|一行|組|集い|会|隊|寄り合い)$/.test(h0 || '') && /^(?:だ|で(?!は)|である|です|。|$)/.test(S.C[x.i + 1] ? S.C[x.i + 1].t : ''));
          if (made) { hit = true; whole = true; } else if (/^(?:兵|兵士|騎士|客|男|女|子|盗賊|敵|隊|選手|生徒|老人)/.test(h0 || '') || (x.before && !POP.test(x.before) && /(?:人|兵|士|客|生|員|者)$/.test(x.before) && !words.some((w) => w && sameHead(w, head)))) return;
        } else if (self) hit = x.direct === f.owner || x.beforeEnt === f.owner || (x.headEnts || []).includes(f.owner) || words.some((w) => K.selfWords[f.owner] && K.selfWords[f.owner].has(w)) || (!x.after.length && !x.before);
        else if (/^(?:席|階建|層|世帯|戸|軒)$/.test(c.ctr)) hit = !x.after.length || words.some((w) => sameHead(w, head)) || !words.some((w) => /(?:宿|店|客|家|塔|ビル|マンション)$/.test(w)) || x.direct === f.owner;
        else hit = words.some((w) => w && sameHead(w, head));
        if (!hit) return;
        if (!(self && x.direct === f.owner) && !(x.before && !x.after.length && x.beforeAt < x.i && mine(S, S.C[x.beforeAt].s, f)) && !mine(S, x.s, f) && !aside(S, f, K, x)) return;
        const lo = x.lo; const hi = x.hi;
        if (c.ctr === '階建' && x.ctr === '階') { if (x.total && x.n !== c.n) { out('bad', x.s, x.e); return; } if (x.n > c.n && !/地下/.test(S.str.slice(Math.max(0, x.s - 3), x.s))) out('bad', x.s, x.e); return; }
        if (near({ lo, hi }, c, c.ctr === '人' && c.n >= 50 ? 0.12 : 0.001)) { out('same', x.s, x.e); return; }
        if ((whole && !rest) || lo > c.hi * 1.001 || x.about && !x.after.length && x.before && /^(?:人)$/.test(c.ctr) && !rest) { out('bad', x.s, x.e); return; } if (rest) return;
        // 「王都の三つの門は、日没とともに閉じられる」「ケイは二本の腕で…」：全部のことかもしれない
        const hc = S.C[Math.min(x.i + (x.after.length || 0), S.C.length - 1)]; if (x.after.length && (/^は/.test(hc.p) || /^が/.test(hc.p) && /^(?:あ[るりっ]|い[るた]|並|そび|立|見え|備)/.test((hc.x || '') + (hc.next ? S.str.slice(hc.next.s, hc.next.e) : ''))) && !/目$/.test(x.w)) out('maybe', x.s, x.e); else if (x.after.length && /^で/.test(hc.p) && /^(?:腕|足|脚|目|翼|角|尾|頭|手|指)$/.test(norm(head))) out('maybe', x.s, x.e);
      });
    },
  });

  // ───── 性質（反対の言葉の組） ─────
  const TRAITS = [
    ['口数', '無口|寡黙|口数が少な|口数の少な|口が重い|物静か', 'おしゃべり|饒舌|多弁|口数が多|口数の多|よくしゃべ|よく喋|話し好き|話好き|話し込'],
    ['人見知り', '人見知り(?!しな)|内気|引っ込み思案|恥ずかしがり', '社交的|人懐っこ|人なつっこ|誰とでも(?:すぐに?|気軽に)?、?(?:打ち解け|仲良く|話)|すぐに打ち解け|物怖じしな|物おじしな|人見知りしな'],
    ['度胸', '怖がり|臆病|小心|弱虫', '怖いもの知らず|豪胆|勇敢|肝が据わ|度胸が(?:あ|い)|恐れを知らな|怖いものなどな|怖いものはな'],
    ['冷静', '冷静|沈着', '短気|すぐに?(?:怒り|かっと|カッと|頭に血)|激情|気が短|気の短|かっとなりやす|激しやす'],
    ['気性', '温厚|おだやか(?:な(?:人|性|男|女|先生)|で)|穏やか(?:な(?:人|性|男|女|先生)|で)|おとなし|大人し|気のいい|人を襲わな', '短気|怒りっぽ|気性が荒|気性の荒|気の荒|凶暴|狂暴|どう猛|獰猛|意地(?:が|の)悪|冷酷|残忍|残酷|冷血|襲いかか|人を襲う'],
    ['几帳面', '几帳面|きれい好き|綺麗好き|潔癖', '大ざっぱ|大雑把|ずぼら|だらしな|がさつ'],
    ['真面目', '(?<!不)真面目|まじめ|勤勉|律儀|働き者', '不真面目|怠け者|怠惰|ぐうたら'],
    ['正直', '正直|嘘をつかな|嘘がつけな|うそをつかな', '嘘つき|うそつき|平気で(?:嘘|うそ)|嘘ばかり|ほら吹き|嘘をつくのが(?:う|上|得)'],
    ['朝', '朝に強|早起きが得意|早起きは得意|早起きを欠かさ', '早起きが苦手|早起きは苦手|朝に弱|朝が弱|寝坊|朝寝坊'],
    ['暮らし向き', '裕福|金持ち|大富豪|富豪|資産家', '貧し|貧乏|貧困|一文無し'],
    ['明るさ', '陽気|快活|ほがらか|朗らか|明るい性格', '陰気|根暗|陰鬱|暗い性格'],
    ['手先', '(?<!不)器用', '不器用|ぶきっちょ'],
    ['勝ち負け', '負けず嫌い', '負けても(?:、)?(?:平気|気にしな|悔しがらな|平然|けろり)|勝ち負けに(?:こだわら|興味|無頓着)|負けず嫌いでは'],
    ['慎重', '慎重|用心深', '無鉄砲|向こう見ず|軽率|考えなし'],
    ['頭', '利口|聡明|頭がい|頭のい|賢い', '愚か|頭が悪|頭の悪|間抜け'],
    ['考え方', '楽天的|楽観的|前向き', '悲観的|心配性|後ろ向き|くよくよ(?!し?な)'],
    ['声の高さ', '声が低|声の低|低い声', '甲高い声|声が高|声の高|高い声'],
    ['力', '力持ち|怪力|腕力が強|力が強', '非力|力がな|腕力がな|力の弱'],
    ['体の強さ', '丈夫な体|体が丈夫|病気(?:一つ|ひとつ)し|健康そのもの', '病弱|体が弱|体の弱|病気がち'],
    ['方向', '方向音痴|道に迷いやす|すぐ(?:に)?道に迷', '道に迷(?:った|う)こと(?:が|は|など)(?:、)?(?:一度も|いちども|まず|めったに)?な|方向感覚が(?:よ|い|優)'],
    ['足の速さ', '足が速|足の速|俊足|駆け足が得意', '足が遅|足の遅|鈍足'],
    ['字', '字がきれい|達筆|字がうま|字が上手', '字が汚|字の汚|悪筆|字が下手'],
    ['歌', '歌がうま|歌が上手|歌が得意|歌のうま|美しい歌声', '音痴|歌が下手|歌が苦手'],
    ['料理', '料理がうま|料理が上手|料理が得意|料理上手|料理のうま', '料理が下手|料理が苦手|料理ができな|料理のできな'],
    ['信心', '信心深|敬虔', '無神論|神を信じな|信心がな', '神に(?:、)?(?:深く|静かに)?祈|祈りを(?:捧げ|欠かさ)|十字を切', ''],
    ['評判', '有名|名高い|名の知れた', '無名|誰にも知られ'],
    ['学', '博識|物知り|学がある', '無学|学がな|読み書きができな'],
    ['目のよさ', '目がい|目がよ|視力がい|視力がよ|遠目がき', '目が悪|近眼|近視|視力が悪|目が見えな|盲目'],
    ['耳のよさ', '耳がい|耳がよ|耳ざと|地獄耳', '耳が遠|耳が聞こえな|耳が悪'],
    ['頑固', '頑固|意地っ張り|強情', '柔軟|素直'],
    ['けち', 'けち|ケチ|倹約|節約家', '浪費|気前がい|気前のい|金遣いが荒'],
    ['寒さ', '寒さに強|寒さに慣れ', '寒がり|寒さに弱'], ['暑さ', '暑さに強|暑さに慣れ', '暑がり|暑さに弱'],
  ];
  ((NS.CrossWords && NS.CrossWords.TRAITS) || []).forEach((x) => { const t = TRAITS.find((q) => q[0] === x[0]); if (!t) { TRAITS.push(x.slice()); return; } if (x[1]) t[1] += '|' + x[1]; if (x[2]) t[2] += '|' + x[2]; t[3] = x[3]; t[4] = x[4]; });
  ((NS.CrossLife && NS.CrossLife.TRAITS) || []).forEach((x) => { let t = TRAITS.find((q) => q[0] === x[0]); if (!t) TRAITS.push((t = [x[0], '', '', '', ''])); for (let i = 1; i < 5; i++) if (x[i]) t[i] = [t[i], x[i]].filter(Boolean).join('|'); });
  TRAITS.forEach((t) => { t.p = re(t[1]); t.n = re(t[2]); t.pa = t[3] ? re(t[3]) : null; t.na = t[4] ? re(t[4]) : null; t.any = new RegExp([t[1], t[2], t[3], t[4]].filter(Boolean).join('|')); });
  const traitNeg = (S, e) => /^(?:い|く|の|な)?(?:では|じゃ|とは|くは|くも|く)?(?:な[いかくけ]|あり?ませ|言えな|いえな)/.test(S.str.slice(e, e + 9)) && !/な$/.test(S.str.slice(0, e));
  function traits(S) { return memo(S, 'trait', () => { const out = []; TRAITS.forEach((t) => { if (!t.any.test(S.str)) return; [[t.p, 1], [t.n, -1]].forEach(([r, v]) => all(r, S.str).forEach((m) => { const e = m.index + m[0].length; out.push({ ax: t[0], v: traitNeg(S, e) ? -v : v, s: m.index, e, w: m[0] }); })); if (!S.setting) [[t.pa, 1], [t.na, -1]].forEach(([r, v]) => { if (r) all(r, S.str).forEach((m) => { const e = m.index + m[0].length; if (out.some((x) => x.ax === t[0] && x.s < e && x.e > m.index) || /な[いかく]|ず(?:、|に|$)/.test(S.str.slice(e, e + 5)) && !/[なず]$/.test(m[0])) return; out.push({ ax: t[0], v, s: m.index, e, w: m[0], act: true }); }); }); }); return out; }); }
  const TODAY1 = /今日(?:だけ|ばかり|は)|今夜(?:だけ|ばかり|は)|その(?:日|夜|朝)(?:だけ|ばかり)|めずらしく|珍しく|いつもなら|いつもは|ふだんは|普段は|生まれて初めて|はじめて|初めて|無理に|無理を|こらえて/;
  /** 「醜い皺」「臆病な犬」のように、人柄や顔でないものにつく言葉は、その人のことではない */
  const RE_THEAD = /^(?:人|者|奴|男|女|子|方|顔|顔立ち|顔つき|目鼻立ち|容姿|姿|見た目|性格|性分|質|気性|性質|心|気持ち|声|字|歌|腕|体|力|足|頭|目|耳|舌|手|暮らし|生活|家|身|口|態度|面|所|ところ|一面|こと|もの|の|主|人間|人物|人柄|少年|少女|青年|老人|娘|若者|弟子|騎士|剣士|王|王子|姫|先生|生徒|学生|お人よし|たち|ほう|よう|くせ|癖|わり|割)$/;
  /** 「見て見ぬふりをした」「十年前の天気まで、何でも覚えている」：ふるまいの言葉と、その相手の時を除けば、今のことか */
  const RE_LONGAGO = /[0-9０-９一二三四五六七八九十百]+年(?:も|ほど|以上|近く)?前の|昔の/g;
  const actual = (S, h) => { const t = S.str.slice(0, h.s) + '＿' + S.str.slice(h.e).replace(/^を/, '＿'); return !RE_UNREAL.test(t) && !S.flash && !RE_PAST.test(t.replace(RE_LONGAGO, '＿')); };
  /** ふるまいが、その人のことか：「客が来ると、千代はいつも…」（話題）・「レックスのお手製で…」（持ち主） */
  const didBy = (S, f, h, vb) => {
    if (mine(S, vb ? vb.vs : h.s, f)) return true;
    const c = S.C.find((q) => q.ent === f.owner && (/^(?:は|も)/.test(q.p) ? q.s < h.e : /^の/.test(q.p) && Math.abs(q.ce - h.s) < 2 && /^(?:お手製|手作り|手料理|作|こしら)/.test(h.w)));
    if (!c || S.C.some((q) => q.ent && q.ent !== f.owner && isPerson(q) && q.s < h.e && /^(?:は|が|も)/.test(q.p))) return false;
    S.o = { id: f.owner, how: 'near', sure: 0.7 }; return true;
  };
  const traitFact = (ax, v) => ({
    kind: '性質', key: 'trait:' + ax, gate: TRAITS.find((t) => t[0] === ax).any,
    judge(S, f, K, out) {
      if ((S.unreal || S.past) && !traits(S).some((h) => h.ax === ax && h.act && actual(S, h))) return;
      traits(S).forEach((h) => { if (h.ax !== ax || (S.unreal || S.past) && !(h.act && actual(S, h)) || RE_LIKE.test(S.str.slice(h.e)) || /^(?:い|く|か|な|だ)?？/.test(S.str.slice(h.e))) return; if (!h.act) { const c = S.C[chunkAt(S.C, h.e - 1)]; const n = c && link(c) && h.e > c.ce - 1 ? c.next : null; if (n && !n.ent && n.kind === 'n' && !RE_THEAD.test(n.c) && !isPerson(n) && !headsFrom(S.C, n.i).some((q) => q.ent === f.owner) && !((J.isCop(n) || !n.next || n.brk) && S.C.some((q) => q.i < c.i && q.ent === f.owner && isSubj(q)))) return; if (/^(?:に|く)(?:な[っるり]|変わ)/.test(S.str.slice(h.e))) return; if (!h.act && /^(?:に|く)(?![はもてな]|さえ|すら|し[かて]|すぎ|過ぎ|、|。|$)/.test(S.str.slice(h.e)) && !/いつも|普段|ふだん|日ごろ|日頃|常に|つねに|決まって|きまって|相変わらず|あいかわらず|例によって/.test(S.str)) return; /* 「慎重に進んだ」は、その場のこと */ } if (h.act) { if (h.v === v || TODAY1.test(S.str) || /^[ぁ-ん一-龠]{0,3}?(?:と(?:は)?(?:言|誓|決|約束|宣言|した|する|思)|つもり|ふり|ことに)/.test(S.str.slice(h.e))) return; const vb = verbs(S).find((q) => q.s < h.e && q.e >= h.e); if (vb && (vb.neg && h.v > 0 && !/な|ず/.test(h.w) || vb.cond) || !didBy(S, f, h, vb)) return; out('maybe', h.s, h.e); return; } if (!mine(S, h.s, f)) return; out(h.v === v ? 'same' : 'bad', h.s, h.e); });
    },
  });

  // ───── できること・すること・好ききらい ─────
  const VERB = { 食: '食|喰|かぶり|かじ|齧|頬張|ほおば|平|噛', 飲: '飲|呑|あお|啜|すす|干|傾', 泳: '泳', 飛: '飛|舞|羽ば|滑空|飛翔', 話: '話|喋|しゃべ|操', 読: '読', 書: '書', 歩: '歩', 走: '走|駆', 歌: '歌|唄', 踊: '踊', 嘘: 'つ|吐|並|言', 襲: '襲|噛', 運: '運|送|飛|移', 使: '使|用|唱|発', 笑: '笑|微笑', 泣: '泣|涙', 眠: '眠|寝', 殺: '殺', 戦: '戦|闘', 見: '見', 聞: '聞', 信: '信', 乗: '乗|跨|またが', 触: '触', 売: '売', 殴: '殴', 怒: '怒', 群: '群', 吐: '吐|噴', 登: '登', 潜: '潜', 言: '言|飛', 開: '開', 弾: '弾|奏', 吹: '吹|奏' };
  const VKEY = (c) => { const k = c.slice(-1); for (const v in VERB) if (VERB[v].split('|').includes(k) || VERB[v].split('|').includes(c)) return v; return c; };
  const sameVerb = (a, b) => a === b || (VERB[a] && VERB[a].split('|').some((w) => b === w || b.slice(-1) === w)) || (VERB[b] && VERB[b].split('|').some((w) => a === w || a.slice(-1) === w)) || (a.length > 1 && b.length > 1 && (a.endsWith(b) || b.endsWith(a)));
  /** 物の仲間（「酒」には葡萄酒も麦酒も入る） */
  const CLASS = {
    酒: '酒|ワイン|ビール|エール|ウイスキー|ウィスキー|ブランデー|ラム|シャンパン|カクテル|焼酎|ハイボール|杯|乾杯|盃|ジョッキ|酔', 肉: '肉|ステーキ|ベーコン|ハム|ソーセージ|焼き鳥|唐揚げ|鶏|牛|豚|羊|鹿|兎|猪|腸詰', 魚: '魚|鮭|鯖|鮪|寿司|刺身|鰻|鯛|鰯', 野菜: '野菜|サラダ|人参|にんじん|ピーマン|葱|玉葱|キャベツ|芋',
    甘: '甘い(?:もの|物|菓子|香り)|甘味|甘党|菓子|砂糖|蜂蜜|ケーキ|飴|チョコ|団子|饅頭|クッキー|プリン|パフェ|アイス|シロップ|ジャム|大福|羊羹|タルト', 辛: '辛い(?:もの|物|料理)|唐辛子|激辛|カレー|辛口|わさび|キムチ', 犬: '犬', 猫: '猫|ネコ', 馬: '馬', 虫: '虫|蜘蛛|百足|毛虫|ゴキブリ', 蛇: '蛇', 鳥: '鳥|鶏|鴉',
    高所: '高い(?:ところ|所|場所|足場|木|塔|崖)|高所|足場|屋根|崖|塔の上|梯子|はしご|マスト|見張り台|吊り橋|つり橋|屋上|展望', 暗闇: '暗(?:いところ|い所|闇|がり|い(?:部屋|道|廊下|倉|船倉|穴|洞窟|森|階段|地下))|(?:まっ|真っ)暗|闇|夜道', 雷: '雷|稲光|稲妻|いなずま|いなびかり', 水: '(?<![一-龠])水|海|川|泳', 血: '(?<![一-龠])血', 人混み: '人混み|人込み|雑踏', 生き物: '生き物|生物|動物|馬|人間|(?<![一-龠])人(?![一-龠])|兵|子ども|犬|猫|獣|仲間', 嘘: '嘘|うそ|偽り', お化け: 'お化け|おばけ|化け物|幽霊|亡霊|怪談|怖い話|怖いもの|心霊|ホラー|肝試し|妖怪', 火: '(?<![一-龠])火(?![一-龠])|炎|焔|焚き火|たき火|篝火|かがり火|火事|松明|たいまつ', 神: '(?<![一-龠])神(?![一-龠])|神様|神々|女神', 子ども: '子ども|子供|幼子|幼い子|赤ん坊|赤子|童', 冗談: '冗談|軽口|ジョーク|ふざけ', 英語: '英語', 早起き: '早起き|朝起き', 人前: '人前|大勢の前|皆の前|みんなの前|舞台', 勉強: '勉強|学問', 剣: '剣|剣術|剣技', 弓: '弓', 料理: '料理', 裁縫: '裁縫|縫い物|針仕事|刺繍', 掃除: '掃除|片付け', 字: '字|文|張り紙|貼り紙|本|手紙|新聞|瓦版|看板|日記|帳面|書付|札|高札|碑|書物|書状|書類|本文|名札|貼紙|張紙|品書き|献立|巻物', 絵: '絵(?![一-龠])', 歌: '歌', 踊り: '踊り|ダンス', 数学: '数学|計算|算術|足し算|引き算|掛け算|かけ算|割り算|九九|暗算|算盤|そろばん', 読書: '読書|本を読', 運動: '運動|スポーツ', 草: '草|葉|若草|木の実|果実|果物|野菜|苔|芽|花', 獲物: '肉|羊|獲物|家畜|牛|鹿|兎|人を|人間|魚|鳥|鼠|虫|血', 煙草: '煙草|タバコ|たばこ|葉巻|パイプ|煙管|きせる|キセル', 賭け事: '賭け事|賭博|博打|ばくち|ギャンブル|賭場|賽|丁半|カジノ|賭け',
  };
  const clsOf = (w) => { const out = []; for (const k in CLASS) { if (k === '獲物' || k === '草') continue; if (k === w || new RegExp(CLASS[k]).test(w)) out.push(k); } return out; };
  const HEADW = {}; Object.keys(CLASS).forEach((k) => { let d = 0; let i = 0; const s = CLASS[k]; for (; i < s.length; i++) { if (s[i] === '(') d++; else if (s[i] === ')') d--; else if (s[i] === '|' && !d) break; } HEADW[k] = new RegExp('^(?:' + s.slice(0, i) + ')'); });
  const CWD = NS.CrossWords || null; const lastWord = (w) => { const m = /[一-龠々ァ-ヴー]+(?:い|し)?(?:もの|物|ところ|所)?$/.exec(w); return m ? m[0] : w; };
  /** b は a のうちか（「魚」と「鯉」・「甘いもの」と「大福」・「字」と「張り紙」） */
  const objFit = (a, b) => { if (!a || !b) return false; if (sameHead(a, b)) return true; if (CWD) { const x = lastWord(a); const y = lastWord(b); if (CWD.isa(y, x)) return true; if (y.length > 1) { const l = CWD.locate(y, 0).find((q) => q.head); if (l && CWD.isa(l.w, x)) return true; } if (CWD.fit(x, y) === 'other') return false; } const x = clsOf(a); if (!x.length) return false; const key = x.find((k) => a === k || HEADW[k].test(a)) || x[0]; return new RegExp(CLASS[key]).test(b); };
  const NEG = /(?:[^ぁ-ん]|^|[ぁ-ん])(?:な(?:[いくけ]|か[っろ])(?!と(?![知分言思聞悟気教書わいきおしみ]))|ず(?:に|、|。|$|と)|ぬ(?:。|、|$|まま|者|の)|ませ[んぬ]|まい)/;
  const COND = /(?:[たっ]ら|[えけげせてねべめれ]ば|なら|ると、?(?:き|$)|う(?:と|か))(?:$|[^し])|たい|たく(?:て|な)|たが[るっら]|(?:よう|そう)と|べき|な(?:」|！|よ|$)|ろ(?:」|！|$)|なさい|ましょう|かもしれ|らしい|だろう|はず|つもり|って(?:も|は(?:いけ|なら|だめ))|ても(?:いい|よ)|てみたい|てほし/;
  /** 動きの言葉：{ v, neg, pot, past, objs, i } */
  const ICH = Object.assign({}, NS.JaOkuri && NS.JaOkuri.ichidan); const ICH2 = { け: '付着届明続抜裂焼向傾解除退避開', て: '立建育', め: '進痛緩縮沈苦', べ: '並浮調比', れ: '入折割破離隠現触連遅', え: '迎震', げ: '告' };
  /** 「泳げない・読めない」（できない）か。「食べない・見せない・捨てない」は、しない。「窓を開けない」も、しない */
  const isPot = (c, t, obj) => { const m = /^([えけげせてねべめれ])(る|な|た|ず|ま|て(?!い)|られ)/.exec(t); if (!m) return /^られ/.test(t); if (m[2] === 'られ') return true; const k = c.slice(-1); if ((ICH[m[1]] || '').includes(k)) return false; return !((ICH2[m[1]] || '').includes(k) && obj); };
  const HV = /またが(?=[っりる])|かじ(?=[っりる])|すす(?=[っりる])|ほおば(?=[っりる])|むさぼ(?=[っりる])|しゃぶ(?=[っりる])|しゃべ(?=[っりるれ])|ささや(?=[いきく])|つぶや(?=[いきく])|あお(?=っ|いだ|いで|ぐ)/;
  /** 「疑う事を知らない」「泳ぐことができない」 */
  const RE_KNOWNOT = /^[うくぐすつぬぶむる](?:事|こと)(?:を|は|が|も|さえ|すら)*(?:、)?(?:知ら(?:な|ず|ぬ)|でき(?:な|ず|ぬ|ま)|出来(?:な|ず|ぬ|ま)|な(?:い|か|く)|あり?ませ|許され(?:な|ま))/;
  const RE_V2 = /^(?:込|出|付|上|下|終|始|続|合|切|取|落|直|尽|干|過|損|返|寄|歩|回|抜|残|替|換|慣|掛|入|着|越|通|散|立|殺|払|倒|飛|潰|止|放|分|比|溜|破|逃|戻|当|殴|裂|違|渡|交|重|写|崩|継|加)/;
  function verbs(S) {
    return memo(S, 'verb', () => {
      const C = S.C; const out = [];
      for (let i = 0; i < C.length; i++) {
        const c = C[i]; let t = c.t; let v = c.c;
        if (c.kind === 'h') { const m = HV.exec(c.t); if (!m) continue; const o2 = []; for (let k = i - 1; k >= 0 && k > i - 7; k--) { const q = C[k]; if (q.brk === '。' || q.kind === 'v' && !link(q)) break; if (q.kind === 'n') o2.push({ c: q.c, p: q.p, i: k, ent: q.ent, w: S.str.slice(q.s, q.ce) }); } const s = c.s + m.index; const t2 = c.t.slice(m.index + m[0].length) + (c.brk ? '、' : ''); out.push({ v: m[0], v2: '', i, j: i, s, e: c.e, vs: s, neg: NEG.test(t2), pot: false, past: /た(?:$|。|、|の|と|が)/.test(t2), cond: COND.test(t2), objs: o2, t: t2, whole: c.t.slice(m.index) }); continue; }
        if (c.kind !== 'v') { // 「冗談を言わない」ではなく「料理ができない」「嘘をつかない」のように、ひらがなの動きの言葉
          if (!(c.kind === 'n' && c.x)) continue; const x = c.x;
          const m = /^(?:ひと口も|一切|めったに|けっして|決して|ほとんど|まったく|全く|よく|いつも|ときどき)?(つ[かきくけこい]|でき|かじ|かぶり|すす(?![まみむめもん])|あお|しゃべ|ほおば|またが(?=[っりる])|むさぼ(?=[っりる])|しゃぶ(?=[っりる])|くわえ(?=[たてる、])|ふかし(?=[たて、])|食|は(?:いた|く)|し(?:な|た|て)|する|さ(?:れ|せ))/.exec(x); if (!m) continue;
          v = /^つ/.test(m[1]) ? 'つ' : /^でき/.test(m[1]) ? 'でき' : /^(?:し|する|さ)/.test(m[1]) ? 'する' : m[1]; t = x; const o = { c: c.c, p: c.p, i, ent: c.ent };
          const more = []; for (let k = i - 1; k >= 0 && k > i - 5; k--) { const q = C[k]; if (q.kind === 'v' && !link(q)) break; if (q.brk === '。') break; if (q.kind === 'n') more.push({ c: q.c, p: q.p, i: k, ent: q.ent }); }
          out.push({ v, i, s: c.s, e: c.e, vs: c.ce, neg: NEG.test(t), pot: v === 'でき', past: /た(?:。|、|$|の|と)/.test(t), cond: COND.test(t), objs: [o].concat(more), t }); continue;
        }
        if (/^(?:い|く|き|しい|かった|ければ)$/.test(t) && !(/^[いき]$/.test(t) && !c.brk && C[i + 1] && C[i + 1].kind === 'v' && RE_V2.test(C[i + 1].c)) || !v || v === '必') continue; if (v === '見' && /^つ[かけ]/.test(t)) v = '見付'; if (v.length > 1) v = v.replace(/^(?:代々|毎[日朝晩夜]|[一二三四五六七八九十]+[本枚人匹頭羽個度])/, '') || v;
        // 「飲み干した」「飛び込み」のような続きは、最後の形で、した・しないを決める
        let j = i; while (C[j + 1] && !C[j].brk && C[j + 1].kind === 'v' && /(?:[いきぎしちにびみりえけげせてねべめれ])$/.test(C[j].t) && C[j].t.length <= 2) j++;
        const last = C[j].t + (C[j].brk ? '、' : ''); const objs = [];
        let through = 0; for (let k = i - 1; k >= 0 && k > i - 9; k--) { const q = C[k]; if (q.brk === '。') break; if (q.kind === 'v' && !link(q)) { if (through < 2 && !objs.some((x) => /^を/.test(x.p)) && /^[ぁ-ん]{0,3}[てで](?:[ぁ-ん]{0,6}[とに])?$|(?:ながら|つつ|ずに|なく)$/.test(q.t)) { through++; continue; } break; } if (q.kind === 'n' && (!through || /^を/.test(q.p) && q.brk === '、')) { objs.push({ c: q.c || q.t, p: q.p, i: k, ent: q.ent, w: S.str.slice(q.s, q.ce) }); if (through) break; } }
        const cant = !!C[j].brk && /こと(?:は|が|も)?$/.test(C[j].t) && !!C[j + 1] && /^(?:でき(?:な|ま)|なら(?:な|ぬ)|許され(?:な|ま)|かなわ|叶わ)/.test(S.str.slice(C[j + 1].s)); const whole = S.str.slice(c.s, C[j].e); const next = C[j + 1] && !C[j].brk ? S.str.slice(C[j].ce, C[j + 1].e) : last;
        out.push({ v, v2: j > i ? C[j].c : '', i, j, s: c.s, e: C[j].e, vs: c.s, neg: NEG.test(last + (C[j + 1] && !C[j].brk && C[j + 1].c ? C[j + 1].c[0] : '')) || /(?:こと|もの|はず|わけ|気)(?:は|が|も)?(?:な[いかくけ])/.test(next) || cant || RE_KNOWNOT.test(S.str.slice(C[j].ce, C[j].ce + 14)), pot: isPot(C[j].c, t, objs.some((x) => /^を/.test(x.p))) || /ことができ|ことはでき/.test(next) || cant, past: /た(?:$|。|、|の|と|が)/.test(last), cond: COND.test(last) && !(C[j].brk === '、' && /[うくぐすつぬぶむる]と、$/.test(last) && /た(?:。|」|$)/.test(S.str) && !/いつも|必ず|きまって|決まって|たび/.test(S.str)) || /^(?:う|る)と(?:し|、)/.test(last) && !(C[j].brk === '、' && /た(?:。|」|$)/.test(S.str) && !/いつも|必ず|きまって|決まって|たび/.test(S.str)), objs, t: last, whole });
        i = j;
      }
      return out;
    });
  }
  /** 何を・どこへが書いていなければ、ふだんの決まりとは読めない動き */
  const EVERYDAY = /^(?:出|行|来|帰|戻|見|見付|聞|聴|言|云|思|考|居|立|入|持|取|置|待|呼|着|会|逢|喜|答|振|続|動|止|寄|渡|返|受|上|下|過|掛|使|当|開|閉|向|落|残|知|届|済|要|足)$/;
  /** すること・できること（泳げない・肉を食べない・生き物は運べない・空を飛ぶ） */
  const RE_OWNACT = /^(?:姿|様子|手|足|声|顔|口|気|力|術|方法|時|時間|場所|所|癖|真似|練習|速さ|速度|間|前|後|途中|音|ほう|方|番|順|夢|ため|代わり|とき|こと|の)/;
  /** 知らせる所は、「冗談を言う」のように、目的の言葉から */
  const soup = (a, b) => objFit(a, b) || /^.?汁$/.test(a) && /[一-龠]汁$/.test(b); // 「汁」と「味噌汁」
  const from = (S, h, d) => { if (!d.obj) return h.s; const o = h.objs.find((x) => soup(d.obj, x.w || x.c)); const c = o && S.C[o.i]; return c && c.s < h.s && h.s - c.ce <= 6 ? c.s : h.s; };
  /** いつものこととして書いてある */
  const RE_USUAL = /いつも|いつだって|よく(?![見考聞分わ])|しょっちゅう|絶えず|絶え間なく|毎[日朝晩夜回度]|しきりに|四六時中|絶やさ|ばかり|大声|声を(?:上げ|あげ|立て)て|げらげら|けらけら|腹を抱え|癖|くせに?(?:だ|が|で)|常に|年中|始終|やたら|何度も|たびたび|ひっきりなし/;
  /** 「読んでもらった」「読んでほしい」「読んでくれと」：するのは、ほかの人 */
  const RE_ASKED = /[てで](?:もら[っいうえわお]|いただ[いきくけ]|頂[いきくけ]|ほし|欲し|くださ|下さ|くれ(?:と|よ|ない[かと]|。|」|！|、|$))/;
  const doFact = (d) => ({
    kind: d.pot ? 'できること' : 'ふだんのこと', key: `do:${VKEY(d.v)}:${d.obj || ''}`, gate: null,
    judge(S, f, K, out) {
      if (S.unreal || /のは(?:、)?[^、。]{1,10}(?:だけ|のみ)(?:だ|で|さ|よ|。|$)/.test(S.str) && !S.M.some((q) => q.entryId === f.owner)) return;
      verbs(S).forEach((h) => {
        if (!sameVerb(d.v, h.v) && !(h.v2 && sameVerb(d.v, h.v2)) || h.cond || RE_ASKED.test(h.t) || /(?:よう|おう|そう|ろう|ぼう|もう|こう)とし/.test(h.t)) return;
        let hit = !d.obj; let bare = false; if (d.obj) { const o = h.objs.find((x) => soup(d.obj, x.w || x.c)); if (o && d.adj && !((q) => q && q.kind === 'v' && link(q) && (q.c === d.adj || d.adj === '熱' && /煮|沸|湯気|焼け/.test(S.str.slice(Math.max(0, q.s - 6), q.ce))))(S.C[o.i - 1]) && !(d.adj === '熱' && /(?:熱々|あつあつ|アツアツ)の?$/.test(S.str.slice(0, S.C[o.i].s)))) return; /* 「熱い汁が飲めない」：冷めた汁なら、飲める */ if (o) hit = true; else if (/^(?:飲)$/.test(VKEY(d.v)) && !h.objs.some((x) => /^を/.test(x.p))) { hit = true; bare = true; } }
        if (!hit) return; if (!d.obj && /^(?:出|入|上|下)$/.test(VKEY(h.v)) && h.objs.some((x) => /^を/.test(x.p) && /(?:顔|頭|首|手|足|舌|目|声|尾|しっぽ|爪|角|鼻先|鼻|背|背中|ひれ|音|口|力|元気|勇気)$/.test(x.w || x.c))) return; const o = mine(S, h.vs, f); if (!o) return; const z = S.C[h.j == null ? h.i : h.j]; const zn = z && z.next;
        if (zn && !z.brk && zn.kind === 'n' && !zn.ent && link(z) === 'rel' && !RE_OWNACT.test(zn.c) && o.how === 'subj' && /^(?:は|も|には)/.test(o.p || '')) return;
        if (d.neg && !h.neg) { if (S.past && d.pot || d.rare && !RE_USUAL.test(S.str)) return; const slip = /(?:ふり|まね|真似|練習|ようと|ようとし|そうに|はずが|ものか)/.test(S.str); out(slip ? 'maybe' : bare ? 'maybe' : 'bad', from(S, h, d), h.e); } else if (d.neg && h.neg) out('same', h.s, h.e); else if (!d.neg && h.neg) { if (h.past || S.past || /もう|今は|いまは|まだ|今日|今夜|傷|怪我|けが|疲れ|折れ|なくな|ここで|から|ので|人前|一日|ばかり|だけ/.test(S.str)) return; out(d.pot || h.pot || /一滴|一切|決して|けっして|まったく|全く|めったに/.test(S.str) ? 'bad' : 'maybe', h.s, h.e); } else if (!d.neg && !h.neg) out('same', h.s, h.e);
      });
      if (d.neg && d.obj && /^(?:弾|吹|奏)$/.test(VKEY(d.v)) && S.str.includes(d.obj)) { const m = /指を(?:走らせ|滑らせ|躍らせ|踊らせ)|鍵盤(?:を|に)(?:[^。]{0,4})?(?:叩|たた|指|触|置)|(?:美し|見事|なめらか|軽やか)[^。]{0,8}(?:音色|旋律|曲)/.exec(S.str); if (m && mine(S, m.index, f)) out('bad', m.index, m.index + m[0].length); }
      if (d.neg && d.pot) likes(S).forEach((h) => { if (h.pol > 0 && h.obj && (h.obj.includes(d.v.slice(-1)) || (d.obj && objFit(d.obj, h.obj))) && mine(S, h.s, f)) out('bad', h.os, h.e); });
    },
  });
  const RE_LIKES = /(大好き|大好物|好物|(?<![物恰格])好き|目がな|得意|夢中|好んで|好む|手放さな|手放せな|欠かさな|欠かせな|愛用|愛読|愛飲|愛し(?=て|た|、)|愛する|(?<!人に)優し(?=い|く|か)|気に入(?=って|り(?!の))|平気|懐い(?=て)|慕(?=って|う)|ためらい(?:も|は)?なく|ためらわず)|(怖く(?=は?な)|恐く(?=は?な)|恐れ(?=る|て|、|な|ず)|憎(?=む|ん(?!だ瞬)|い|み(?!合))|忌み嫌|毛嫌い|軽蔑し|大の苦手|苦手|大嫌い|嫌い|嫌って|嫌う|だめ|ダメ|怖い|怖が|恐い|アレルギー|受けつけな|受け付けな|見るのも嫌|下手|手を出さ(?:な|ず)|手を出そうとしな|口をつけな|口を付けな|箸をつけな|近寄らな|寄りつかな|近づこうとしな|(?:方|かた|ルール|規則|いろは)(?:も|さえ|すら|を)(?:まったく|全く|ろくに)?(?:知らな|分からな|わからな)|見向きもしな|(?:興味|関心)(?:が|は|も)(?:、)?(?:まるで|まったく|少しも)?な|目もくれな|口にし(?:な|ず))/g;
  /** 「辛い料理が、まったく食べられない」「甘いものなら、いくらでも食べられる」 */
  const RE_EATS = /([^、。「」はがを]{1,10})(?:が|は|を|も|なら|だけは)(?:、)?(?:(?<=[がは](?:、)?)(?:食べられな|食えな|飲めな|呑めな)|(?:まったく|全く|全然|ぜんぜん|ろくに|一口も|ひと口も|一滴も|一切|どうしても)(?:、)?(?:食べられな|食えな|飲めな|呑めな|口にできな|受けつけな|受け付けな)|(?:いくらでも|いくつでも|何個でも|何杯でも|毎日でも|どれだけでも)(?:、)?(?:食べ|食え|飲|呑|入る))[いかくる]?/g;
  /** 「甘党」「高所恐怖症」のように、1語で好ききらいを言う言葉 */
  const LIKEW = [['甘党', '甘いもの', 1], ['辛党', '辛いもの', 1], ['高所恐怖症', '高いところ', -1], ['閉所恐怖症', '狭いところ', -1], ['暗所恐怖症', '暗いところ', -1], ['犬派', '犬', 1], ['猫派', '猫', 1], ['愛煙家', '煙草', 1], ['嫌煙家', '煙草', -1], ['愛犬家', '犬', 1], ['愛猫家', '猫', 1], ['菜食主義', '肉', -1], ['ベジタリアン', '肉', -1], ['愛読家', '本', 1], ['かなづち', '泳ぐこと', -1], ['カナヅチ', '泳ぐこと', -1], ['金槌で', '泳ぐこと', -1]];
  /** 設定の中の「犬が大好き」の犬は、登録した犬の名前の代わりでもある（どちらにも読む） */
  const namedIn = (S, x) => !!x.ent && !S.M.some((q) => q.weak && q.start - S.base === x.s);
  function likes(S) {
    return memo(S, 'like', () => LIKEW.map(([w, obj, pol]) => { const s = S.str.indexOf(w); if (s < 0) return null; const aft = S.str.slice(s + w.length); return { pol: /^(?:では|じゃ)な/.test(aft) ? -pol : pol, obj, s, e: s + w.length, os: s, w }; }).concat(all(RE_LIKES, S.str).map((m) => {
      const s = m.index; const e = s + m[0].length; const C = S.C; const i = chunkAt(C, s); const c = C[i]; const pol = m[1] ? 1 : -1;
      if (/^負けず/.test(S.str.slice(Math.max(0, s - 3), s)) || /負けず$/.test(S.str.slice(0, s))) return null; const how = /^(?:方|かた|ルール|規則|いろは)/.test(m[0]);
      if (how) { let z = i; if (c.kind === 'n' && z > 0 && C[z - 1].kind === 'v' && /し$|き$|り$|み$|い$|ぎ$|べ$/.test(C[z - 1].t)) z--; while (z > 0 && link(C[z - 1]) === 'の' && !C[z - 1].ent) z--; if (z >= i || C[z].ent) return null; return { pol, obj: C[z].c, s, e, os: C[z].s, w: m[0] }; }
      let obj = ''; let os = s; const head = S.str.slice(c.s, s).replace(/(?:が|は|も|の|を|に|、|大の?)+$/, '').replace(/^(?:一切|絶対|全然|普段|今)$/, '');
      if (c.s < s && head && !c.ent) { obj = head; os = c.s; }
      if (!obj) for (let k = i - 1; k >= 0 && k >= i - 6; k--) { const x = C[k]; if (x.brk === '。') break; if (/^(?:一切|決して|全然|絶対|絶対に|普段|昔|昔から|今|大)$/.test(x.c) && /^(?:に|から)?$/.test(x.p) || x.kind === 'h' && /^(?:どうも|どうにも|どうしても|やっぱり|やはり|正直|実は|じつは|ちょっと|とても|とっても|ほんとうに|あまり|あんまり|それほど|そんなに|なぜか|けっこう|わりと)$/.test(x.t)) continue; if ((x.kind === 'n' && !namedIn(S, x) && (/^(?:だけ|なんて|など|って|こそ|さえ|すら|ばかり)?(?:が|は|も|の|を|に|には|、|$)/.test(x.p) || /^へ/.test(x.p) && /^ためら/.test(m[0]))) || (x.kind === 'v' && /(?:の|こと|ところ|もの)(?:が|は|も|を|に|には)$/.test(x.t))) { let z = k; while (z > 0 && link(C[z - 1]) && !C[z - 1].ent) z--; if (namedIn(S, C[z])) z++; obj = S.str.slice(C[z].s, C[k].ce) || x.c; if (x.kind === 'v') obj = S.str.slice(C[Math.max(0, z)].s, C[k].e).replace(/(?:(?<!も)の|こと)?(?:が|は|も|を|に)$/, ''); os = C[z].s; break; } if (x.ent && /^(?:は|が|も)/.test(x.p)) break; }
      if (/^(?:大)?好物$|好き$|苦手$|嫌い$/.test(m[0]) && /^[のな](?![はがをに])/.test(S.str.slice(e)) && C[i + 1] && C[i + 1].kind === 'n' && !C[i + 1].ent && !/^(?:人|者|方|子|所|もの|こと|ほう|ところ|の|時|とき|季節|理由|話|曲|色|女|男|女の子|男の子)$/.test(C[i + 1].c)) { const z = headsFrom(C, i + 1).filter((q) => q.kind === 'n' && !q.ent).pop() || C[i + 1]; if (!obj || C.some((q) => q.s <= os && q.e > os && q.ent)) { obj = z.c; os = z.s > s ? s : z.s; return { pol, obj, s, e: Math.max(e, z.ce), os, w: m[0] }; } }
      const aft = S.str.slice(e); const neg = /^(?:な)?(?:では|じゃ|くは)な|^(?:に|では)な[いか]|^ではあり/.test(aft) || (/嫌/.test(m[0]) && /^(?:いで|)はな/.test(aft)) || /^(?:怖く|恐く|怖が|恐れ|憎|慕|愛)/.test(m[0]) && /^(?:は|ら|て(?:は)?い|って(?:は)?い|んで(?:は)?い|しては?い)?(?:な[いかくけ]|ず|ぬ|ません)/.test(aft);
      if (os > 0 && /[おご]/.test(S.str[os - 1]) && /^[一-龠]/.test(obj) && !/[ぁ-ん一-龠ァ-ヴ]/.test(S.str[os - 2] || '') && !/^(?:前|宅|主|互|陰)/.test(obj)) { os--; obj = S.str[os] + obj; }
      return { pol: neg ? -pol : pol, obj, s, e, os, w: m[0] };
    })).concat(all(RE_EATS, S.str).map((m) => { const s = m.index; const obj = m[1].replace(/^.*(?:は|が|と|で)(?=[一-龠ァ-ヴー])/, ''); const no = /られな|めな|えな|できな|つけな/.test(m[0]); return { pol: no ? -1 : 1, obj, s, e: s + m[0].length, os: s + m[1].length - obj.length, w: m[0] }; })).filter((x) => x && x.obj));
  }
  const GLAD = /飛びつ(?:い|く)|喉を鳴らし|むしゃぶりつ|かぶりつ|がっつ|舌なめずり|よだれ|うれし(?:そう|げ|く|い)|嬉し(?:そう|げ|く|い)|楽し(?:そう|げ|んで(?!も)|んだ(?!こと))|目を輝かせ|目を細め|頬ず|頬を寄せ|抱きしめ|うまそう|旨そう|美味そう|おいしそう|美味しそう|幸せそう|夢中で|次々と|ぺろりと|おかわり|口笛|はしゃ|満足そう|うっとり|舌鼓|わくわく|にこにこ|歓声を[上あ]げ|鼻歌|いとおし|愛おし|愛しそう|慈し|可愛がっ|かわいがっ/;
  const HATE = /顔をしかめ|顔をゆがめ|顔を歪め|眉をひそめ|眉をしかめ|後ずさ|悲鳴|震え(?:が|て|な|る|上)|青ざめ|青くな|皿を(?:押しや|遠ざけ)|逃げ出|鼻をつま|吐き出|身をすく|足がすく|鳥肌|げんなり|うんざり|(?:嫌|いや)そう|苦い顔|渋い顔|吐き気|胸がむかつ|むかむか|気持ちが?悪|胸やけ|見るのも(?:嫌|いや)|(?:喉|のど)を通らな/;
  const RE_IFANY = /(?:もの|物|こと|[一-龠ァ-ヴー])なら(?:ば)?(?:、)?(?:いくらでも|いくつでも|何(?:杯|個|度|皿|本|枚)でも|どれだけでも|毎日でも|大好き|目が|得意)/;
  /** 「ロザリアは人間が好きで」：いちばん近い「〜は」が、その人のとき */
  const byTopic = (S, f, pos) => { for (let k = chunkAt(S.C, pos) - 1; k >= 0; k--) { const c = S.C[k]; if (c.brk === '。') break; if (!isSubj(c) || !/^(?:は|も)/.test(c.p)) continue; if (c.ent !== f.owner) return null; S.o = { id: f.owner, how: 'subj', p: 'は', at: k, sure: 1 }; return S.o; } return null; };
  const PICKUP = /素手で(?:、)?(?:[^、。]{0,6})?(?:つか|つま|触|握|捕)|(?:つま|つか|掴)み上げ|つまみあげ|手のひらに(?:の|乗)せ|手に(?:の|乗)せ|指でつま|手づかみ/;
  /** 「カップ焼きそばのにおいを」：言葉の切れ目がずれる名前は、文字のままで探す */
  const asIs = (S, obj, before) => { const i = obj.length > 2 ? S.str.indexOf(obj) : -1; return i >= 0 && i < before && !/[一-龠ァ-ヴー]/.test(S.str[i - 1] || '') && /^(?:を|に(?!な)|が|は|も|の上|の(?:匂|にお|臭|香|湯気)|の前|で|から)/.test(S.str.slice(i + obj.length)) ? { s: i } : null; };
  const likeFact = (obj, pol, word) => ({
    kind: '好ききらい', key: 'like:' + (clsOf(obj)[0] || obj), gate: null,
    judge(S, f, K, out) {
      if (S.unreal && !RE_IFANY.test(S.str) || S.past) return;
      likes(S).forEach((h) => { if (!objFit(obj, h.obj) && !(pol < 0 && h.pol > 0 && h.obj.startsWith(obj) && /^(?:の|入りの|たっぷりの)?(?:[^のはがを]{0,4})(?:シチュー|スープ|鍋|料理|ごはん|ご飯|飯|パスタ|カレー|炒め|汁|パイ|サラダ|ケーキ|ジュース|酒|茶|焼き|煮|天ぷら|フライ|雑炊|パン)$/.test(h.obj.slice(obj.length)))) return; const o = mine(S, h.s, f) || !/^な(?!ん|の)|^の(?![はがを])|^(?:だ)?と(?:言|いう|話)/.test(S.str.slice(h.e)) && byTopic(S, f, h.os); if (!o) return; const calm = /平気|ためら/; const soft = (calm.test(word || '') || calm.test(h.w)) && /嫌|憎|軽蔑/.test((word || '') + h.w); out(h.pol === pol ? 'same' : soft ? 'maybe' : 'bad', h.os, h.e); });
      if (pol > 0 && /得意/.test(word || '')) verbs(S).forEach((h) => { if (!h.neg || h.cond || !(h.pot || h.v === 'でき')) return; const o1 = h.objs.find((x) => objFit(obj, x.w || x.c)); if (!(o1 && h.v === 'でき' || /泳/.test(obj) && VKEY(h.v) === '泳') || /今日|今は|いまは|まだ|けが|怪我|ここで|人前/.test(S.str) || !mine(S, h.vs, f)) return; out('bad', o1 ? S.C[o1.i].s : h.s, h.e); });
      // 好きなはずのものに顔をしかめる・苦手なはずのものに頬ずりする（ひかえめに）
      { const m = (pol > 0 ? HATE : GLAD).exec(S.str); if (m && !TODAY1.test(S.str)) { const z = S.C.find((x) => x.kind !== 'h' && !x.ent && /^(?:を|に(?!な)|が|は|も|の上|の(?:匂|にお|臭|香|湯気)|の前|で|から)/.test(x.t + (x.next ? x.next.c : '')) && x.s < m.index && (objFit(obj, x.c) || x.kind === 'n' && x.i > 0 && link(S.C[x.i - 1]) === 'rel' && objFit(obj, S.str.slice(S.C[x.i - 1].s, x.ce)) || x.kind === 'n' && /^(?:中|なか|底|奥|隅)$/.test(x.c) && x.i > 1 && link(S.C[x.i - 1]) === 'の' && !S.C[x.i - 1].ent && (link(S.C[x.i - 2]) === 'rel' || S.C[x.i - 2].p === 'な') && objFit(obj, S.str.slice(Math.max(0, S.C[x.i - 2].s - 2), S.C[x.i - 1].ce)))) || asIs(S, obj, m.index); if (z && !/な[いかく]|ず(?:、|に)/.test(S.str.slice(m.index + m[0].length, m.index + m[0].length + 4)) && mine(S, m.index, f)) out('maybe', z.s, m.index + m[0].length); } }
      if (pol > 0 && /泳/.test(obj)) all(/泳げ(?:な|ず|ませ)|(?:かなづち|カナヅチ|金槌)(?=だ|で|な|。|、|$)/g, S.str).forEach((m) => { if (/今日|今は|いまは|まだ|けが|怪我|ここで|思うよう|うまく|昔|速く|以上/.test(S.str) || !mine(S, m.index, f)) return; out('bad', m.index, m.index + m[0].length); });
      if (/^泳ぐ/.test(obj)) verbs(S).forEach((h) => { if (pol < 0 && VKEY(h.v) === '泳' && !h.neg && !h.cond && !S.past && mine(S, h.vs, f)) out('bad', h.s, h.e); });
      const c = clsOf(obj)[0]; if (!c) return; const r = new RegExp(CLASS[c]);
      if (pol < 0 && /^(?:虫|蛇|鳥|猫|犬)$/.test(c) && !TODAY1.test(S.str)) { const m = PICKUP.exec(S.str); const z = m && S.C.find((x) => !x.ent && r.test(x.c) && /^(?:を|に)/.test(x.p) && x.s < m.index); if (z && !/^(?:る)?(?:な[いかく]|ず(?:、|に))/.test(S.str.slice(m.index + m[0].length)) && mine(S, z.s, f)) out('maybe', z.s, m.index + m[0].length); }
      if (c === '水' && pol < 0) verbs(S).forEach((h) => { if (h.neg || h.cond || !(VKEY(h.v) === '泳' || /飛/.test(h.v) && h.objs.some((x) => /^に/.test(x.p) && r.test(x.w || x.c)) || /潜|浸/.test(h.v)) || !mine(S, h.vs, f)) return; out('bad', h.s, h.e); });
      verbs(S).forEach((h) => {
        const o = h.objs.find((x) => r.test(x.w || x.c)); if (!o || h.cond) return;
        if (pol < 0) { if (h.neg) return; if (/^(?:犬|猫|馬|蛇|虫|鳥)$/.test(c) && !/^(?:が|は)/.test(o.p) && /抱|撫|頬|飼|駆け寄/.test(S.str.slice(h.s, h.e) + h.v)) { if (mine(S, h.vs, f)) out('maybe', S.C[o.i].s, h.e); } else if (/^(?:甘|辛|酒|魚|野菜|肉)$/.test(c) && /食|頬張|平|飲|かぶり/.test(h.v) && /おいし|美味|うまそう|夢中|次々|ぺろり|平らげ|おかわり|目を細め|幸せそう/.test(S.str)) { if (mine(S, h.vs, f)) out('maybe', S.C[o.i].s, h.e); } } else if (h.neg && !h.past && /食|飲/.test(h.v) && /一切|一滴|決して|けっして|まったく|全く|絶対/.test(S.str) && mine(S, h.vs, f)) out('bad', S.C[o.i].s, h.e);
      });
    },
  });
  // ───── 家族 ─────
  const KIN = { 父: '父|父親|父上|親父|おやじ', 母: '母|母親|母上|おふくろ', 両親: '両親|二親|親', 兄: '兄|兄貴|兄上|長兄|次兄', 姉: '姉|姉貴|姉上|長姉', 弟: '弟|末弟', 妹: '妹|末妹', 息子: '息子|長男|次男|三男|せがれ|一人息子', 娘: '娘|長女|次女|三女|一人娘', 妻: '妻|女房|家内|嫁|細君|新妻|愛妻', 夫: '夫|旦那|亭主', 祖父: '祖父', 祖母: '祖母' };
  const KINOF = {}; Object.entries(KIN).forEach(([k, v]) => v.split('|').forEach((w) => { KINOF[w] = k; }));
  const KCLASS = { 兄: 'sib', 姉: 'sib', 弟: 'sib', 妹: 'sib', 息子: 'child', 娘: 'child', 妻: 'sp', 夫: 'sp', 父: 'par', 母: 'par', 両親: 'par' };
  const CLASSNAME = { sib: 'きょうだい', child: '子ども', sp: '結婚相手' };
  const people = (K) => ({ types: (id) => K.isPerson(id) });
  const subjLeft = (S, K, k) => { for (; k >= 0; k--) { const c = S.C[k]; if (c.brk === '。') break; if (!isSubj(c)) continue; if (c.ent) return K.isPerson(c.ent) ? { id: c.ent, how: 'subj', p: c.p, at: k, sure: 1 } : { other: true, who: c.c }; if (isPerson(c)) { const p = S.pron(c.c); return p ? { id: p, how: 'subj', at: k, sure: 0.7 } : { other: true, who: c.c }; } } return S.carry && K.isPerson(S.carry.id) ? { id: S.carry.id, how: 'carry', sure: S.carry.sure } : null; };
  const RE_ATTR = /(?:小学生|中学生|高校生|大学生|学生|園児|年頃|自慢|最愛|実|義理|双子|年子|歳|才|つ|独り者|未婚|美人|評判|働き者)$/;
  /** 「息子さん」「旦那さん」「隣の娘」：よその人の家族（「母さん」「兄さん」は、自分の家族を呼ぶ言い方なので入れない） */
  const others = (S, i) => { const c = S.C[i]; const p = S.C[i - 1]; return /^(?:息子|娘|旦那|亭主|女房)$/.test(c.c) && /^(?:さん|さま|様|殿)/.test(c.t) || !!p && !p.ent && !p.brk && p.kind === 'n' && link(p) === 'の' && /(?:近所|近く|隣|向かい|よそ|他|ほか|村|町|店|宿|屋|客|知人|友人|知り合い|同僚|先輩|後輩|上司|部下)$/.test(p.c); };
  /** 文の中の家族の言葉と、だれの家族か */
  function kins(S, K) {
    return memo(S, 'kin', () => {
      const out = [];
      S.C.forEach((c, i) => {
        const w = KINOF[c.c]; if (!w || c.ent) return;
        const n = S.C[i + 1]; const named = n && n.ent && !c.brk && /^(?:の)?$/.test(c.t) ? n.ent : null; // 「妹のミーナ」「妹ミーナ」
        let o = owner(S, i, people(K)); const pv = S.C[i - 1]; if (o && o.other && pv && o.who === pv.c && RE_ATTR.test(pv.c)) o = subjLeft(S, K, i - 2); if (/(?:その|あの|この|例の|先の|さっきの|件の|彼らの|誰かの|どこかの)$/.test(S.str.slice(0, c.s)) || /^に(?:な[っるり]|し(?:て|た))/.test(S.str.slice(c.ce)) || !named && others(S, i)) o = null; const mod = i > 0 && link(S.C[i - 1]) === 'rel' ? S.str.slice(S.C[i - 1].s, S.C[i - 1].e) : '';
        out.push({ kin: w, i, c, s: c.s, e: c.ce, p: c.p, x: c.x, rest: S.str.slice(c.e), id: o && o.id && o.how !== 'adn' ? o.id : o && o.id && named && o.id !== named ? o.id : null, o, named, mod });
      });
      return out;
    });
  }
  const RE_DEATH = /亡くし|亡くな|亡き|死[んぬにな]|死去|病死|戦死|事故死|焼死|溺死|失っ|失く|失った|逝|他界|病没|殺され|息を引き取|最期|命を落と|帰らぬ人/;
  const RE_MEMORY = /墓|形見|写真|遺影|位牌|仏壇|思い出|面影|命日|葬|遺し|遺品|遺言|遺体|仇|祈|記憶|覚えて|いない|いなく|いなか|いません|代わり|よう[なにだで]|として|生前|顔も知ら|血を|名前|跡を継|名を|夢|声が(?:聞こえ|よみがえ|蘇)|教え(?:を|が|は|ど)|言葉を|亡霊|幽霊|肖像|幻|似て|そっくり|譲り|口癖/;
  const CAUSES = [['病', '病気|病死|病没|病で|病に|流行り病|疫病|熱病|肺炎|癌|がんで|心臓|持病|病魔'], ['事故', '事故|転落|落馬|遭難|はねられ|轢かれ'], ['戦', '戦死|戦で|戦争で|戦場|討ち死に|戦乱'], ['殺', '殺され|暗殺|刺され|処刑|斬られ|毒殺'], ['火', '火事|大火|焼死|火災|炎に'], ['水', '溺れ|溺死|水難|洪水|津波|海難'], ['雪', '雪崩|吹雪|凍死'], ['獣', '魔物|魔獣|獣に|狼に|竜に'], ['産', '産後|お産|出産'], ['震', '地震|土砂|山崩れ|崖崩れ'], ['老', '老衰|寿命で|天寿']].map(([k, v]) => [k, new RegExp(v)]);
  const causeOf = (s) => CAUSES.filter(([, r]) => r.test(s)).map(([k]) => k);
  const RE_ALIVE = /書[いくか]|送[っりる]|会[いっう]|話[しす]|呼[びんばぶ]|叱|頼[んみ]|相談|暮らし|暮らす|住[んみ]|帰[っりる]|迎え|手を振|笑|怒|言[っいう]|答え|尋ね|聞[いか]|電話|抱|食[べ事]|飲[んみ]|出かけ|連れ|もら[っい]|渡[しす]|教わ|習[っい]|訪ね|見送|待[ちっつ]|元気/;
  /** 亡くなった家族（いつ・なにで） */
  const deadFact = (d) => ({
    kind: '亡くなった家族', key: 'dead:' + d.kin, gate: /父|母|親/,
    judge(S, f, K, out) {
      if (S.unreal) return;
      if (/^[父母]$/.test(d.kin) && (d.age != null || d.cause && d.cause.length) && RE_DEATH.test(S.str)) kins(S, K).forEach((k) => { if (!/^[父母]$/.test(k.kin) || k.kin === d.kin || k.named || k.id !== f.owner || !/^(?:を|が|は)/.test(k.p) || kins(S, K).some((x) => x.kin === d.kin) || K.facts && K.facts.some((x) => x.kind === '亡くなった家族' && x.owner === f.owner && /(?:両親|父|母)$/.test(x.key) && x.key !== f.key)) return; const c2 = causeOf(S.str); const a = tsuAges(S).concat(ages(S).filter((x) => !x.rel)).map((x) => x.lo).concat(all(re(`(${NUMS})(?=の(?:とき|時|頃|ころ|年|春|夏|秋|冬))`), S.str).map((m) => toNum(m[1]))); if (!(c2.some((x) => d.cause.includes(x)) || a.some((x) => d.age != null && Math.abs(x - d.age) <= 1))) return; S.o = k.o; out('bad', k.s, k.e, `設定で亡くしているのは、${d.kin}です`); });
      const hit = kins(S, K).filter((k) => (k.kin === d.kin || (d.kin === '両親' && /^[父母]$/.test(k.kin)) || (k.kin === '両親' && /^[父母]$/.test(d.kin))) && !k.named);
      hit.forEach((k) => {
        const own = k.id === f.owner ? k.o : null; if (!own) return; S.o = own;
        if (RE_DEATH.test(S.str)) {
          if (k.kin === '両親' && d.kin !== '両親') return;
          let said = false;
          ages(S).forEach((h) => { if (d.age == null || !h.at && !/のとき|の時|の頃|のころ|で/.test(S.str.slice(h.e, h.e + 3))) return; said = true; out(h.lo <= d.age + 1 && h.hi >= d.age - 1 ? 'same' : 'bad', h.s, h.e); });
          all(re(`(${NUMS})(?:つ|歳|才)?の(?:とき|時|頃|ころ|年|春|夏|秋|冬)`), S.str).forEach((m) => { if (d.age == null || ages(S).some((h) => h.s < m.index + m[0].length && h.e > m.index)) return; const n = toNum(m[1]); if (n > 0 && n < 100) { said = true; out(Math.abs(n - d.age) <= 1 ? 'same' : 'bad', m.index, m.index + m[1].length); } });
          spans(S).forEach((h) => { if (!/^年|^年間/.test(h.u) || d.ago == null) return; const aft = S.str.slice(h.e); if (!/^(?:も|ほど|くらい|近く|以上)?(?:前|に(?:なる|なった|なり)|が(?:たつ|たった|経|過)|たつ|たった|経)/.test(aft)) return; said = true; const lo = h.lo / 365; const hi = h.hi / 365; out(lo <= d.ago + 1 && hi >= d.ago - 1 ? 'same' : 'bad', h.s, h.e); });
          const c2 = causeOf(S.str); if (d.cause && d.cause.length && c2.length) { said = true; const r = CAUSES.find(([x]) => x === c2[0])[1].exec(S.str); out(c2.some((x) => d.cause.includes(x)) ? 'same' : 'bad', r.index, r.index + r[0].length); }
          if (!said) out('same', k.s, k.e); return;
        }
        if (S.past || RE_MEMORY.test(S.str) || /(?:だった|であった|かった|のだ)(?:。|$)/.test(S.str)) return;
        if (S.dlg && !/^(?:が|は)/.test(k.p)) return;
        if (/^(?:さん)?(?:が|は|も)/.test(k.p) && !/^(?:さん)?が(?:いる|ある)/.test(k.p + k.x)) out('bad', k.s, k.e); else if (/^(?:さん)?(?:に|へ|と|から)/.test(k.p) && RE_ALIVE.test(k.x + k.rest)) out('bad', k.s, k.e);
      });
    },
  });
  /** 亡くなった人のものとして出てくる言葉（夫の写真・夫の墓） */
  const RE_KEEPSAKE = /^の(?:古い|若い|若き|昔の|小さな|大きな)?(?:写真|遺影|肖像|位牌|墓|仏壇|形見|遺|命日|葬|忌|法事|思い出|面影|日記|死|幽霊|霊(?!夢)|亡霊|幻|夢|残し|最期|仇)/;
  const RE_ONLY = /一人っ子|ひとりっ子|一人息子|一人娘|(?:きょうだい|兄弟|兄妹|姉妹)(?:は|が|も)?(?:一人も|ひとりも)?い(?:な|ませ)/g;
  /** きょうだい・子ども・結婚相手（いる・いない・何人） */
  const kinFact = (cls, d) => ({
    kind: CLASSNAME[cls], key: 'kin:' + cls, gate: cls === 'sp' ? /妻|夫|女房|嫁|旦那|亭主|独身|結婚|未婚|既婚|所帯|家庭|家族|独り|ひとり身|天涯/ : cls === 'child' ? /娘|息子|長男|長女|次男|次女|子ども|子供|子は|倅|せがれ|家族|天涯/ : /兄|姉|弟|妹|一人っ子|ひとりっ子|一人娘|一人息子|きょうだい/,
    judge(S, f, K, out) {
      if (cls === 'child' && d.none) { const m = /(?:倅|せがれ|息子|娘|長男|長女|次男|跡取り|跡継ぎ)(?:に|が)(?:、)?(?:[^、。]{0,6})?(?:継|譲|任せ)/.exec(S.str); if (m && !S.past && (mine(S, m.index, f) || S.dlg && S.speaker === f.owner && !S.M.some((x) => x.entryId) && (S.o = { id: f.owner, how: 'carry', sure: 0.8 }))) { out('bad', m.index, m.index + m[0].length); return; } }
      if (S.unreal) return;
      if (cls === 'sib') all(RE_ONLY, S.str).forEach((m) => { if (!mine(S, m.index, f)) return; if (/^一人(?:息子|娘)$/.test(m[0]) && link(S.C[chunkAt(S.C, m.index)]) === '' && !COPULA.test(S.C[chunkAt(S.C, m.index)].t)) return; out(d.none ? 'same' : 'bad', m.index, m.index + m[0].length); });
      if (cls === 'sp') {
        all(/独身|未婚|独り身|ひとり身|一人身|独り者|ひとり者|結婚(?:は)?して(?:は)?いな|結婚したことがな/g, S.str).forEach((m) => { if (S.past || RE_NEGAFTER.test(S.str.slice(m.index + m[0].length)) || !mine(S, m.index, f)) return; out(d.none ? 'same' : 'bad', m.index, m.index + m[0].length); });
        all(/結婚して(?!い?な)(?:いる|おり|い|から)?|既婚|所帯を?持ち|妻帯者/g, S.str).forEach((m) => { if (S.past || !mine(S, m.index, f)) return; out(d.none ? 'bad' : 'same', m.index, m.index + m[0].length); });
      }
      if (cls !== 'sib' && !d.none) all(/天涯孤独|(?:家族|身寄り|身内)(?:は|も|が|など|なんて)(?:誰も|ひとりも|一人も)?(?:い(?:な[いかく]|ませ|やしな)|な[いかく](?!な|し))/g, S.str).forEach((m) => { if (S.past || !mine(S, m.index, f)) return; out('bad', m.index, m.index + m[0].length); });
      kins(S, K).forEach((k) => {
        if (KCLASS[k.kin] !== cls || k.id !== f.owner || k.named && k.named !== f.owner && K.byId[k.named] && !d.none) return; S.o = k.o;
        if (d.none && (RE_KEEPSAKE.test(S.str.slice(k.e)) || d.dead && RE_MEMORY.test(S.str))) return;
        if (/いな|いま(?:せ|い)|ほし|欲し|元(?:妻|夫)|前(?:妻|夫)|別れ|離婚|亡き|亡くな|死|遺(?:し|品|影|言)|形見|位牌|仏壇|墓/.test(S.str) || S.past) { if (d.none && /いな|いませ/.test(S.str)) out('same', k.s, k.e); return; }
        if (k.i > 0 && /^(?:元|前|亡|他人|人)$/.test(S.C[k.i - 1].c)) return;
        if (d.none) { out('bad', k.s, k.e); return; }
        const has = d.has[k.kin]; if (!has && cls === 'sib') { const up = /^[兄姉]/.test(k.kin); const opp = Object.keys(d.has).filter((x) => /^[兄姉]/.test(x) !== up); if (opp.length && (opp.some((x) => S.C.some((c) => c.c === x)) || k.o && k.o.how === 'pos' && S.M.some((m) => m.entryId === f.owner && m.form !== K.byId[f.owner].name && K.byId[f.owner].name.startsWith(m.form)))) return; } /* 「里見の妹」「妹が兄の家へ」は、その人自身のこと */
        if (!has) { out(Object.keys(d.has).length ? 'maybe' : 'same', k.s, k.e, `設定に出てくる${f.name}の${CLASSNAME[cls]}は、${Object.keys(d.has).join('と')}です`); return; }
        const n = counts(S).find((x) => x.ctr === '人' && (x.beforeAt === k.i || x.s >= k.e && x.s - k.e <= 5 || k.s >= x.e && k.s - x.e <= 2)); if (n && has.n) out(near(n, { lo: has.n, hi: has.n }, 0.001) ? 'same' : 'bad', n.s, n.e); else out('same', k.s, k.e);
      });
    },
  });

  // ───── 人物どうしの関係 ─────
  const REL = { 兄: 'sib', 姉: 'sib', 弟: 'sib', 妹: 'sib', 双子: 'twin', 従兄: 'cousin', 従妹: 'cousin', 従弟: 'cousin', 従姉: 'cousin', いとこ: 'cousin', 従兄弟: 'cousin', 従姉妹: 'cousin', 父: 'par', 母: 'par', 息子: 'child', 娘: 'child', 祖父: 'gp', 祖母: 'gp', 孫: 'gc', 孫娘: 'gc', 叔父: 'unc', 伯父: 'unc', 叔母: 'unc', 伯母: 'unc', おじ: 'unc', おば: 'unc', 甥: 'nep', 姪: 'nep', 夫: 'sp', 妻: 'sp', 婚約者: 'fia', 許嫁: 'fia', 恋人: 'love', 彼氏: 'love', 想い人: 'love', 思い人: 'love', 片思い: 'love', 片想い: 'love', 師匠: 'mas', 師: 'mas', 恩師: 'mas', 弟子: 'pup', 教え子: 'pup', 幼なじみ: 'old', 幼馴染: 'old', 幼馴染み: 'old', 親友: 'fri', 友人: 'fri', 友達: 'fri', 友: 'fri', 仲間: 'fri', 相棒: 'fri', 同級生: 'mate', 同僚: 'mate', クラスメイト: 'mate', 後輩: 'jun', 先輩: 'sen', 上司: 'boss', 部下: 'sub', 主人: 'boss', 主君: 'boss', 主: 'boss', 従者: 'sub', 家来: 'sub', 執事: 'sub', 敵: 'ene', 仇: 'ene', 宿敵: 'ene', ライバル: 'riv', 好敵手: 'riv', 恩人: 'ben' };
  const FAMILY = new Set(['sib', 'twin', 'cousin', 'par', 'child', 'gp', 'gc', 'unc', 'nep', 'sp']);
  const INV = { mas: 'pup', pup: 'mas', boss: 'sub', sub: 'boss', par: 'child', child: 'par', jun: 'sen', sen: 'jun', gp: 'gc', gc: 'gp', unc: 'nep', nep: 'unc' };
  const relWord = (c) => { const w = KINOF[c] && !/祖/.test(c) ? KINOF[c] : c; return REL[w] ? w : null; };
  /** 本文にある「A の W は B」：[{ a, b, w }]（B は A の W） */
  function relPairs(S, K) {
    return memo(S, 'rel', () => {
      const C = S.C; const out = []; const P = (c) => c && c.ent && K.isPerson(c.ent);
      C.forEach((c, i) => {
        if (c.ent) return; const w = relWord(c.c); if (!w) return; const n = C[i + 1]; const put = (a, b, o) => { if (a && b && a !== b) out.push({ a, b, w, s: c.s, e: c.ce, sure: o || 1, real: /実の|血のつながった|本当の/.test(S.str.slice(Math.max(0, c.s - 9), c.s)) }); };
        let j = i; let a = null; let other = false; while (j > 0 && !C[j - 1].brk && link(C[j - 1])) { const q = C[j - 1]; if (P(q)) { if (link(q) !== 'rel') a = q.ent; break; } if (isPerson(q)) { const pr = (J.ME.test(q.c) || /^(?:彼|彼女)$/.test(q.c)) && S.pron(q.c); if (pr) a = pr; else if (!/^(?:実|本当|自慢|最愛|唯一)$/.test(q.c)) other = true; break; } j--; }
        if (other) return;
        const subj = () => { for (let k = 0; k < C.length; k++) { if (k === i) continue; const q = C[k]; if (isSubj(q) && P(q)) return q.ent; } return S.carry && K.isPerson(S.carry.id) ? S.carry.id : null; };
        if (P(n) && !c.brk && /^(?:の|である|で|だった|にして)?$/.test(c.t)) { if (n.ent === a) return; put(a || (subj() !== n.ent ? subj() : null) || (S.speaker && S.speaker !== n.ent ? S.speaker : null), n.ent); return; } // 「リオの妹ミーナ」「弟子のガルドに、リオは」
        if (P(n) && c.brk === '、' && !c.t) { put(a, n.ent); return; }
        if (COPULA.test(c.t) || /^(?:どうし|同士|にあた|なの|。|$)/.test(c.t)) {
          let sb = null; for (let k = (a ? j : i) - 1; k >= 0; k--) { const q = C[k]; if (!isSubj(q)) continue; if (P(q)) sb = k; else if (isPerson(q)) return; break; }
          if (sb == null) { if (a && S.carry && K.isPerson(S.carry.id)) put(a, S.carry.id, 0.6); return; }
          const q = C[sb - 1]; if (!a && q && P(q) && /^と/.test(q.p)) { put(q.ent, C[sb].ent); return; } // 「リオとセレナは幼なじみだ」
          put(a, C[sb].ent);
        }
      });
      return out;
    });
  }
  /** 二人の関係。words … 相手から見た言葉の並び（リオにとってミーナは「妹」） */
  const relFact = (other, words) => ({
    kind: '関係', key: 'rel:' + other, other, gate: new RegExp(Object.keys(REL).join('|') + '|おやじ'),
    judge(S, f, K, out) {
      if (S.unreal) return;
      relPairs(S, K).forEach((r) => {
        if (r.a !== f.owner || r.b !== other || RE_LIKE.test(S.str.slice(r.e)) || RE_NEGAFTER.test(S.str.slice(r.e)) || /代わり|同然|も同じ|みたい/.test(S.str.slice(r.e, r.e + 8))) return;
        S.o = { id: f.owner, how: 'pos', sure: r.sure }; const c = REL[r.w]; const cs = words.map((w) => REL[w]);
        if (words.includes(r.w) || words.some((w) => KINOF[w] && KINOF[w] === r.w)) { out('same', r.s, r.e); return; }
        const fam = FAMILY.has(c); const sf = cs.some((x) => FAMILY.has(x));
        if (fam && sf) out('bad', r.s, r.e); else if (cs.some((x) => INV[x] === c)) out('bad', r.s, r.e); else if (/^(?:sib|par|child|twin)$/.test(c) && cs.some((x) => x === 'love' || x === 'fia') || fam && cs.some((x) => x && x !== 'love' && x !== 'fia')) out(r.real || /^(?:par|sib|child)$/.test(c) ? 'bad' : 'maybe', r.s, r.e); else if (sf) out('maybe', r.s, r.e);
        else if (cs.includes(c)) out('same', r.s, r.e); else if ((c === 'old' && cs.some((x) => /^(?:mate|jun|sen|boss|sub)$/.test(x))) || (c === 'ene' && cs.some((x) => /^(?:fri|old|love)$/.test(x))) || (/^(?:fri|old|love)$/.test(c) && cs.includes('ene'))) out('maybe', r.s, r.e);
      });
    },
  });
  /** もう知り合っている二人が「初めて会った」 */
  const metFact = (other) => ({
    kind: '出会い', key: 'met:' + other, other, gate: /初めて|はじめて|初対面/,
    judge(S, f, K, out) {
      const m = /(?:初めて|はじめて)[^。、]{0,14}(?:会っ|会う|会い|出会|顔を合わせ)|初対面/.exec(S.str); if (!m || S.unreal || !S.M.some((x) => x.entryId === f.owner) || !S.M.some((x) => x.entryId === other)) return;
      if (/思い出|思い返|日のこと|会った(?:日|とき|時|頃|ころ|場所|の[はが])|以来|昔|かつて|幼い|子どものころ|あの(?:日|時|とき|頃)/.test(S.str) || S.past || RE_NEGAFTER.test(S.str.slice(m.index + m[0].length))) return;
      S.o = { id: f.owner, how: 'subj', sure: 1 }; out('bad', m.index, m.index + m[0].length);
    },
  });

  // ───── 生まれ・育ち ─────
  const GENERIC = /^(?:村|町|街|国|里|田舎|地方|土地|家|所|場所|故郷|港町|都|都会|都市|山|山奥|森|海辺|辺境|島|北|南|東|西|異国|外国|他国|別|どこ|ここ|そこ|同じ|この|その|遠い|近く)$/;
  const TRADE = '商家|農家|商人|農夫|農民|漁師|鍛冶屋|鍛冶|宿屋|武家|騎士|医者|医師|大工|職人|仕立屋|パン屋|薬師|猟師|狩人|木こり|石工|船乗り|学者|神官|役人|芸人|旅芸人|貴族|領主|酒屋|花屋|料理人|僧侶|軍人|教師|薬屋|染物屋|織物屋|酪農家|豪商|庄屋|名主|地主|社長|政治家|音楽家|画家';
  const RE_BORN = /(生まれ|うまれ)(?!変|つき|かわ|持|る|て(?!育)|そう|なが)|(出身)|(育ち)(?!盛)|(で育[っちつ])|(?:一人)?(娘|息子|跡取り|子|令嬢|子息)(?=で|だ|と|。|$|、|の|であ)/g;
  /** 文の中の「〜の生まれ」「〜育ち」：[{ what, place(ID), word, trade }] */
  function births(S, K) {
    return memo(S, 'born', () => all(RE_BORN, S.str).map((m) => {
      const C = S.C; const s = m.index; let i = chunkAt(C, s); const what = m[5] ? 'home' : m[3] || m[4] ? 'raised' : 'born'; let trade = ''; let ts = s;
      const c = C[i]; let word = ''; let place = null; let ws = s;
      if (c.s < s && !c.ent) { word = S.str.slice(c.s, s).replace(/(?:で|の)$/, ''); ws = c.s; if (what === 'home' && word !== '一人') return null; if (word === '一人') word = ''; } // 「火星生まれ」
      let k = i - 1; const own = c;
      const step = () => { const p = C[k]; return p && !p.brk && link(p) !== 'rel' && (/^(?:の|で|に|)$/.test(p.t)) ? p : null; };
      if (!word) {
        let p = step(); if (p && !p.ent && new RegExp(`^(?:${TRADE})$`).test(p.c) && /^(?:の)?$/.test(p.t)) { trade = p.c; ts = p.s; k--; p = step(); }
        if (what === 'home' && !trade) return null;
        if (p && p.ent && K.type(p.ent) === 'place') { place = p.ent; ws = p.s; } else if (p && p.ent) { if (!trade) return null; } else if (p && what !== 'home') { word = p.c; ws = p.s; }
      } else if (new RegExp(`^(?:${TRADE})$`).test(word)) { trade = word; ts = ws; word = ''; }
      if (/[0-9０-９〇一二三四五六七八九十百千年月日歳番目]$|^(?:夏|春|秋|冬|双子|同じ|早|遅)/.test(word) || word && isPerson({ c: word, t: '', kind: 'n' }) && !trade) return null;
      if (!word && !place && !trade) return null; if (m[2] && /(?:大学|高校|高専|中学|学校|学院|学園|塾|道場|劇団|楽団|球団|部|科|隊|軍|団|畑)$/.test(word || (place ? str((K.byId[place] || {}).name) : ''))) return null; // 「大学出身」
      let o = own.c && S.C[i] ? owner(S, i, people(K)) : null; if (o && o.other && C.slice(Math.max(0, k), i).some((x) => x.c === o.who)) o = subjLeft(S, K, k); return { what, place, word, trade, s: Math.min(ws, ts), e: s + m[0].length, ps: ws, ts, o, pos: s };
    }).filter(Boolean));
  }
  const bornFact = (d) => ({
    kind: d.what === 'raised' ? '育った所' : '生まれた所', key: 'born:' + d.what, gate: /生まれ|出身|育|娘|息子|跡取り|令嬢|子息|の子/,
    judge(S, f, K, out) {
      if (S.unreal) return;
      births(S, K).forEach((h) => {
        if (!h.o || h.o.id !== f.owner) return; S.o = h.o;
        if (h.trade && d.trade) out(h.trade === d.trade || h.trade.includes(d.trade[0]) ? 'same' : 'bad', h.ts, h.ts + h.trade.length);
        if (!h.place && !h.word || !d.place && !d.word) return;
        const cross = (h.what === 'raised') !== (d.what === 'raised'); let ok = null;
        if (h.place && d.place) ok = K.within(h.place, d.place) || K.within(d.place, h.place); else if (h.word && GENERIC.test(h.word)) return; else {
          const a = h.place ? K.names(h.place) : [h.word]; const b = d.place ? K.names(d.place).concat(d.word || []) : [d.word]; ok = a.some((x) => b.some((y) => x && y && (x.includes(y) || y.includes(x)))); if (!ok && (h.place || d.place) && !/[ァ-ヴー]{2,}/.test(h.word || '') && !h.place) return;
        }
        if (ok) out('same', h.s, h.e); else if (!cross) out('bad', h.s, h.e); else if (d.what === 'raised') out('maybe', h.s, h.e);
      });
    },
  });

  // ───── 札のように付く言葉（役・仕事・学年・部活・血液型・種族） ─────
  const PEOPLEW = '娘|息子|少女|少年|女|男|青年|老人|老婆|若者|戦士|一族|末裔|血筋|子|女王|王子|姫|剣士|魔法使い|乙女|生き残り|出|血';
  /** 言葉 [s,e) が、だれに付いているか（「二年生の健太」「健太は二年生だ」「アイラはドワーフの娘だ」） */
  function labelOf(S, s, e, K) {
    const C = S.C; const i = chunkAt(C, s); let c = C[i]; let j = i; if (!c || c.ent && c.ce >= e) return null; const t = c.ce > e ? '' : S.str.slice(e, c.e); if (c.ce > e) return null;
    const P = (x) => x && x.ent && K.isPerson(x.ent);
    const n = C[i + 1];
    if (P(n) && !c.brk && /^(?:の|である|であった|だった|で|にして|)$/.test(c.t)) return { id: n.ent, how: 'adn', sure: 1 };
    if (P(n) && c.brk === '、' && !c.t) return { id: n.ent, how: 'adn', sure: 0.9 };
    if (n && !n.ent && !c.brk && /^(?:の|)$/.test(c.t) && new RegExp(`^(?:${PEOPLEW})$`).test(n.c)) { const q = C[i + 2]; if (P(q) && !n.brk && /^(?:の|)$/.test(n.t)) return { id: q.ent, how: 'adn', sure: 1 }; c = n; j = i + 1; }
    const role = /^(?:に(?:なっ|なり|なる|選ば|就|任じ|抜擢)|を(?:務め|つとめ|任さ|名乗)|として)/.test(c.t);
    if (!COPULA.test(c.t) && !/^(?:。|$)/.test(c.t) && !(c.t === '' && (c.brk || !c.next)) && !role) return null;
    for (let k = i - 1; k >= 0; k--) {
      const q = C[k]; if (q.brk === '。') break;
      if (S.dlg && J.ME.test(q.c) && (isSubj(q) || q.brk && !q.t)) { const pr = S.pron(q.c); return pr ? { id: pr, how: 'subj', sure: 0.8 } : null; }
      if (!isSubj(q)) continue;
      if (P(q)) return { id: q.ent, how: 'subj', sure: role ? 0.7 : 1, role };
      if (isPerson(q)) { const pr = (J.ME.test(q.c) || /^彼女?$/.test(q.c)) && S.pron(q.c); return pr ? { id: pr, how: 'subj', sure: 0.7 } : null; }
      if (q.ent) return null; if (/^(?:は|も)/.test(q.p)) return null;
    }
    return S.carry && K.isPerson(S.carry.id) && !role ? { id: S.carry.id, how: 'carry', sure: 0.5 } : null;
  }
  /** とりうる値が決まっている札。fam … 値を取り出す正規表現、fit(a, b) … 'same'|'bad'|'maybe'|'' */
  const labelFact = (kind, key, fam, val, fit) => ({
    kind, key: 'label:' + key, gate: new RegExp(fam.source),
    judge(S, f, K, out) {
      if (S.unreal || S.past) return;
      all(fam, S.str).forEach((m) => {
        const s = m.index; const e = s + m[0].length; if (RE_LIKE.test(S.str.slice(e)) || RE_NEGAFTER.test(S.str.slice(e)) || /^(?:さん|さま|様|殿|くん|君|ちゃん)/.test(S.str.slice(e))) return;
        const o = labelOf(S, s, e, K) || (S.dlg && S.asked && S.asked === key && S.speaker ? { id: S.speaker, how: 'subj', sure: 0.8 } : null); if (!o || o.id !== f.owner) return; S.o = o; const r = (fit || ((a, b) => (a === b ? 'same' : 'bad')))(m, val, S); if (r) out(r === 'bad' && o.role ? 'maybe' : r, s, e);
      });
    },
  });
  const Z2H = (s) => String(s || '').replace(/[Ａ-Ｚａ-ｚ０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  const RACES = '人間|ヒト|人族|エルフ|ハーフエルフ|ダークエルフ|ドワーフ|獣人|魔族|竜人|吸血鬼|ヴァンパイア|人魚|妖精|天使|悪魔|鬼|巨人族|巨人|小人族|小人|ゴブリン|オーク|オーガ|半妖|妖怪|精霊|ロボット|アンドロイド|人造人間|幽霊|ホビット|ノーム|狼男|人狼|竜';
  const OCC = [['学', '小学生|中学生|高校生|大学生|大学院生|浪人生|女子高生|男子高生'], ['働', '会社員|サラリーマン|公務員|銀行員|店員|教師|教諭|医者|医師|看護師|弁護士|警察官|刑事|消防士|エンジニア|プログラマー|作家|漫画家|画家|記者|編集者|料理人|美容師|大工|運転手|農家|漁師|探偵|社長|主婦|専業主婦'], ['無', '無職|ニート']];
  const RE_OCC = re(OCC.map((x) => x[1]).join('|')); const occClass = (w) => (OCC.find((x) => new RegExp(`^(?:${x[1]})$`).test(w)) || [''])[0];
  const RE_SUBJ = /(数学|算数|英語|国語|理科|社会|体育|音楽|美術|歴史|日本史|世界史|化学|物理|生物|地学|地理|古文|現代文|家庭科|情報|保健体育|剣術|魔法)(?:科)?(?:の)?(?:教師|教諭|先生|教員|担当)/g;
  const RE_POST = /(副)?(団長|隊長|部長|会長|社長|校長|班長|艦長|船長|組長|議長|委員長|村長|町長|市長|局長|課長|係長|店長|院長|学長|総長|族長|頭領|司令官|司令|参謀|将軍|元帥|大佐|少佐|中佐|大尉|中尉|少尉|伍長|軍曹)/g;
  const RE_GRADE = /([一二三四五六1-6１-６])年生/g; const RE_KUMI = /([一二三四五六1-6１-６])年\s?([一二三四五六七八九十0-9０-９]{1,2}|[A-HＡ-Ｈ])組/g; const RE_BLOOD = /(AB|ＡＢ|[AＡBＢOＯ])型/g;
  const RE_CLUB = /([一-龠ァ-ヴー]{1,8}部)(?![員長隊門屋分下品族署活室])/g;
  const RE_RANK = /([一二三四五六七八九]|上|中|下|特|准)(?:等|級)([一-龠]{1,4})/g;
  const clubFact = (val) => ({
    kind: '部活', key: 'club', gate: /部/,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return;
      all(RE_CLUB, S.str).forEach((m) => {
        const s = m.index; const e = s + m[0].length; const C = S.C; const i = chunkAt(C, s); const c = C[i]; const aft = S.str.slice(e); let o = null;
        const n = C[i + 1]; if (c.ce === e && n && n.ent && K.isPerson(n.ent) && /^(?:の|で|所属の|に所属する|)$/.test(c.t)) o = { id: n.ent, how: 'adn', sure: 1 }; else if (/^に(?:は)?(?:入っ|所属|いる|属し|籍を)|^の(?:部員|一員|エース|マネージャー|部長|キャプテン|主将)(?:だ|で|と|。|を|、)/.test(aft)) o = owner(S, i, people(K)); else o = c.ce === e ? labelOf(S, s, e, K) : null;
        if (!o || o.id !== f.owner) return; S.o = o; out(m[1].endsWith(val) || val.endsWith(m[1]) ? 'same' : 'bad', s, e);
      });
    },
  });
  const RIDE = [['自転車', '自転車|チャリ'], ['バス', 'バス'], ['電車', '電車|列車|地下鉄|汽車'], ['徒歩', '徒歩|歩いて|歩き'], ['車', '(?<![一-龠電馬列汽])車|自動車|タクシー'], ['バイク', 'バイク|原付'], ['馬車', '馬車|荷馬車|幌馬車'], ['馬', '馬(?![車小鹿])'], ['船', '船|舟|帆船|ボート'], ['飛行機', '飛行機|飛行船']];
  const ridesIn = (s) => RIDE.filter(([, w]) => new RegExp(w).test(s)).map(([k]) => k);
  const commuteFact = (by) => ({
    kind: '通う手段', key: 'commute', gate: /通|毎朝|毎日|いつも/,
    judge(S, f, K, out) {
      if (S.unreal || S.past || !/通(?:っ|う|い|学|勤)|毎朝[^。]*(?:学校|高校|会社|職場)|(?:学校|高校|会社|職場)[^。]*毎朝/.test(S.str)) return;
      RIDE.forEach(([k, w]) => all(re(`(?:${w})(?=で|に乗|を(?:使|こ|走)|通|、)`), S.str).forEach((m) => { if (!mine(S, m.index, f)) return; out(k === by ? 'same' : 'bad', m.index, m.index + m[0].length); }));
    },
  });

  // ───── 持ちもの ─────
  const RE_KEEP = /([^、。はがをにで]{1,8}?)(の形見|の遺品|が遺した|の遺した|が残した|からもらった|にもらった|から譲(?:られ|り受け)た|に譲られた|から受け継いだ|から贈られた|に贈られた|がくれた)(?:の)?([^、。はがをにで]{1,10})/g;
  const WEAPON = '剣|刀|槍|弓|斧|杖|盾|ナイフ|短剣|大剣|細剣|銃|鎌|槌|棍|鞭|矛|薙刀|短刀|木刀|ハンマー|弩'; const RE_WEAPON = new RegExp(`(?:${WEAPON})$`);
  const keeps = (S) => memo(S, 'keep', () => all(RE_KEEP, S.str).map((m) => ({ from: m[1].replace(/^.*の(?=[^の]+$)/, ''), how: /形見|遺|残した/.test(m[2]) ? '形見' : 'もらい物', head: m[3].replace(/^.*の/, ''), s: m.index, e: m.index + m[0].length, hs: m.index + m[0].length - m[3].length })));
  const keepFact = (d) => ({
    kind: '持ちもの', key: 'keep:' + d.head, gate: /形見|遺|もらった|譲|受け継|贈|くれた|残した/,
    judge(S, f, K, out) {
      if (S.unreal) return;
      keeps(S).forEach((h) => {
        if (!S.M.some((x) => x.entryId === f.owner) && !(S.carry && S.carry.id === f.owner)) return; const wp = RE_WEAPON.test(h.head) && RE_WEAPON.test(d.head); S.o = { id: f.owner, how: 'subj', sure: 1 };
        if (h.from === d.from && h.how === d.how) { if (sameHead(h.head, d.head) || d.head.endsWith(h.head) || h.head.endsWith(d.head)) out('same', h.s, h.e); else if (wp) out('bad', h.s, h.e); } else if (sameHead(h.head, d.head) && wp && h.from !== d.from) out('bad', h.s, h.e);
      });
    },
  });

  // ───── 出てこなくなったあと ─────
  const RE_GONE = /死|亡くな|亡き|倒れ|息を引き取|いない|いなく|いなか|いません|眠って|去っ|遺し|遺した|残した|残して|言っていた|言ったとおり|教えて(?:くれ|い)|よく|いつも|生きてい(?:た|れ)|生前|(?:だった|であった|かった|ものだ|ものだった|はずだ|らしい|という)(?:。|$)|墓|名を|なら(?:、|$|ば|き)|ような|ように|みたい|形見|葬|弔|冥福|語り継/;
  const exitFact = (until, reason) => ({
    kind: '退場', key: 'exit', gate: null,
    judge(S, f, K, out) {
      if (!(S.ch > until) || S.dlg || S.past || S.unreal || /あの日|当時|回想|思い出/.test(S.str) || S.flash) return;
      S.C.forEach((c, i) => {
        if (c.ent !== f.owner || !/^(?:は|が|も)/.test(c.p)) return; const rest = S.str.slice(c.ce); if (RE_GONE.test(rest) || !/[ぁ-ん]/.test(rest)) return;
        const v = S.C.slice(i).find((x) => x.kind === 'v' || x.x); if (!v) return; S.o = { id: f.owner, how: 'subj', sure: 1 }; out('bad', c.s, c.ce);
      });
    },
  });
  // ───── 亡くなったあと・生まれる前（年表と、人物の設定に書いた年） ─────
  const DIES = '(?:病|戦|事故|焼|溺|急|凍|餓|獄|討ち|轢)死|死[ぬにすっん]|死(?=$|去|亡|。|、|と)|亡くな|没(?=$|する|し|。)|息を引き取|息絶え|命を(?:落と|失)|逝(?=[くっきい]|去)|他界|絶命|落命|崩御|薨去|帰らぬ人|最期を(?:遂|迎)|殺され|処刑され|処刑(?=$|。)|暗殺され|討たれ|討ち取られ|自害|自決'; const BORN = '生まれ(?!変|つき|持|故郷|育)|誕生(?!日|会|祝)|産声';
  const RE_DIENOT = /死にかけ|死にそう|死に別れ|死に(?:至る病|場所|目|物狂|急)|死なな|瀕死|必死|決死|九死|生死|仮死|死神|死者|死体|死闘|死守|ふり|(?:こと|もの)に(?:され|な)|と(?:され|思われ|信じ|噂)|偽|免れ|覚悟|未遂|恐れ|危機|淵|宣告|予言|呪い|知[りるっ]|知らせ|弔|葬|命日|法要|追悼|供養|よみがえ|蘇|甦|生き返|復活|生まれ変わ|転生/;
  /** 題や設定の文で、亡くなった人・生まれた人。「セレナの母が亡くなる」は、セレナではない */
  function whoIn(S, words, K) {
    const got = new Set(); const M = S.M.filter((x) => x.entryId && K.isPerson(x.entryId)).map((x) => ({ id: x.entryId, s: x.start - S.base, e: x.end - S.base }));
    all(re(words), S.str).forEach((d) => {
      const fit = (x) => { if (x.e > d.index) return false; const mid = S.str.slice(x.e, d.index); if (/を$/.test(mid)) return false; if (/^[\s　、：:]?$/.test(mid)) return true; if (/^の$/.test(mid)) return true; if (/^(?:と|や|・|、)[一-龠々ァ-ヴーA-Za-z0-9０-９]{1,12}(?:が|は|も)[^がは。]*$/.test(mid)) return true; const v = S.C[chunkAt(S.C, d.index)]; if (/^(?:は|も)/.test(mid) && v && link(v) && !/^(?:の(?=[はがを])|こと|とき|時|夜|日|朝|年|あと|後)/.test(S.str.slice(v.e))) return false; /* 「セレナは、戦で死んだ兄の…」 */ return /^(?:が|は|も)/.test(mid) && !/が|。/.test(mid.slice(1)); };
      M.forEach((x) => { if (fit(x)) { got.add(x.id); return; } const y = M.find((q) => q.s > x.e && q.s - x.e <= 2 && /^(?:と|や|、|・)$/.test(S.str.slice(x.e, q.s)) && fit(q)); if (y) got.add(x.id); });
    }); return [...got];
  }
  /** もう亡くなった人が出てきても、おかしくない文（墓・思い出・いない・幽霊…） */
  const RE_DEADOK = /死|亡|墓|眠って|永い眠り|いな(?:い|く|か)|いませ|この世|去っ(?:て|た)(?:から|あと|後|か)|遺|残した|残して|言ってい|教えて(?:くれ|い)た|生前|生きてい(?:た[らな]|れ)|葬|弔|冥福|語り継|祀|偲|思い出|思い返|面影|形見|写真|肖像|銅像|石像|の像|(?<!精)霊|幻|夢|声が(?:聞こえ|よみがえ|蘇|した)|記憶|として|名を|名前|なら(?:、|$|ば|き)|(?:よう|みたい)(?:に|な|だ)|らしい|という|はず|だろう|ても|天国|空の上|見守|魂|命日|法事/;
  const RE_NOTYET = /前世|生まれ(?:る|て(?:い|も)|変わ)|先祖|祖先|同じ名|名を継|名前|まだ(?:い|存在)|なら(?:、|$|ば|き)|(?:よう|みたい)(?:に|な|だ)|という|だろう|夢|幻|過去へ|時を(?:さかのぼ|遡|越え|超え)/;
  const RE_ATEV = /^[ぁ-ん]{0,3}?(?:の)?(?:夜|朝|日|晩|昼|とき|時(?!間)|頃|ころ|さなか|最中|際|あと|後|翌|直後|当日)(?!の?(?:前|まえ))/;
  const RE_WITH = /^(?:と(?:いっしょに|一緒に|ともに|共に|二人で|ふたりで|並んで)?(?:、)?(?:[^、。]{0,8}?)(?:踊[っりる]|話[しす]|会[いっう]|笑い合|語[りら]|歩[いく]|並[んぶ]|暮ら|食事|旅を|別れ|再会|手を(?:つな|繋|取)|見つめ合|結婚|出会)|に(?:、)?(?:[^、。]{0,6}?)(?:会[いっう](?!た[くいか])|話しかけ|手を振|声をかけ|尋ね|抱きつ|駆け寄|手渡)|を(?:、)?(?:[^、。]{0,6}?)(?:抱きし|抱きよ|迎え(?:に|入)|呼び止|見送))/;
  /** 本文の時（年・日付・「三年前」・何日目・ほかの出来事）が、その人の亡くなったあと（end）か、生まれる前（start）になっていないか */
  const lifeFactOf = (d) => rule({
    kind: d.kind, key: (d.end ? 'dead' : 'born') + 'at', ev: d.ev ? d.ev.i : undefined, gate: null,
    judge(S, f, K, out) {
      if (S.unreal || S.dlg || !S.C.some((c) => c.ent === f.owner || !c.ent && /^彼女?$/.test(c.c))) return; if ((d.end ? RE_DEADOK : RE_NOTYET).test(S.str)) return; const T0 = d.time; const YD = K.yearDays; const MD = K.monthDays;
      const off = (t, w) => (d.end ? t >= T0.t + T0.w : t + w <= T0.t); const verb = (a, b) => S.C.some((q) => q.s >= a && q.e <= b && (q.kind === 'v' || !!q.x)); const era = (x) => !(x.era && T0.era && x.era !== T0.era && !T0.era.includes(x.era) && !x.era.includes(T0.era));
      // その文の時。年のない日付は、すぐ前に書いてある年から
      const list = []; const ds = dates(S, K); const abs = (x, s, e, w, head) => { if (T0.rel || !era(x)) return; const t = x.y * YD + (x.m ? (x.m - 1) * MD : 0) + (x.d ? x.d - 1 : 0); if (off(t, x.d ? 1 : x.m ? MD : YD)) list.push({ s, e, w, head }); };
      ds.forEach((x) => { if (x.y != null) abs(x, x.s, x.e, x.w); else if (S.head && S.head.y != null && x.m) abs(Object.assign({}, x, { y: S.head.y, era: S.head.era }), x.s, x.e, x.w); }); if (!ds.length && S.head && S.head.y != null) abs(S.head, -1, -1, S.head.w, true);
      const now = d.ev ? K.nowOf(d.ev) : null; if (now && !now.soft) spans(S).forEach((x) => { const aft = /^(?:も|ほど|くらい|近く|以上|あまり|ばかり)?前/.exec(S.str.slice(x.e)); if (!aft) return; const u = /年/.test(x.u) ? YD : /月/.test(x.u) ? MD : /週/.test(x.u) ? 7 : 1; const n = (x.n || 1) * u; const tol = u === 1 ? 1 : u * 0.95; if (off(now.t - n - tol, now.w + tol * 2)) list.push({ s: x.s, e: x.e + aft[0].length, w: S.str.slice(x.s, x.e + aft[0].length) }); });
      if (T0.rel === 'n' && T0.n) all(re(`(${NUM})日目`), S.str).forEach((m) => { if (/(?:て|で|から)(?:、)?(?:ちょうど|まだ)?$/.test(S.str.slice(0, m.index)) && !/(?:この世界|異世界|こちら|召喚|転移|飛ばされ)[^、。]{0,8}(?:て|で|から)(?:、)?(?:ちょうど|まだ)?$/.test(S.str.slice(0, m.index))) return; const n = toNum(m[1]); if (n > 0 && off(n - 1, 1)) list.push({ s: m.index, e: m.index + m[0].length, w: m[0] }); });
      if (d.ev) evHits(S, K).forEach((h) => { if (h.ref || h.ev === d.ev || !h.ev.time || h.ev.lane !== d.ev.lane || h.ev.yearly || !off(h.ev.time.t, h.ev.time.w) || !(h.full || h.uniq) || !RE_ATEV.test(S.str.slice(h.act ? h.act[2] : h.e))) return; list.push({ s: h.s, e: h.act ? h.act[2] : h.e, w: evText(h.ev), ev: true }); });
      if (!list.length) return; const note = (x) => `この文は${x.ev ? '、' + x.w : `「${x.w}」`}のことで、${d.end ? '亡くなったあと' : '生まれる前'}になります`;
      S.C.forEach((c, i) => {
        const pro = !c.ent && /^彼女?$/.test(c.c); if (!(c.ent === f.owner || pro && S.pron(c.c) === f.owner) || !/^(?:たち)?(?:は|が|も)(?!な)/.test(c.p)) return; const C = S.C;
        let v = C.findIndex((x, k) => k >= i && (x.kind === 'v' || !!x.x || k > i && /^(?:だ|で(?:あ|し|す)|。|$)/.test(x.t))); if (v < 0) return; while (C[v + 1] && !C[v].brk && C[v + 1].kind === 'v') v++; const aft = S.str.slice(C[v].e); if (/^が/.test(c.p) && link(C[v]) && !/^(?:の(?=[をはが])|とき|時|瞬間|姿|様子|声|ので|のに)/.test(S.str.slice(C[v].ce).replace(/^[ぁ-ん]*?(?:た|だ|る|う|く|す|つ|ぬ|む|ぶ|ぐ)(?=の|と|時|瞬|姿|様|声)/, ''))) return;
        if (NEG.test(C[v].t + aft.slice(0, 2)) || /(?:な(?:い|かった|く)|ず|ぬ|ません(?:でした)?)。?$/.test(S.str)) return;
        const x = list.find((q) => { if (q.head) return true; const a = S.str.slice(q.e); if (/^(?:から|まで|以来|より|生まれ|製|版|以前)/.test(a)) return false; if (q.e <= c.s) return !verb(q.e, c.s) || q.ev || q.s <= 3 && /^(?:の[^、。はがをに]{1,6}|に|は|には)?、/.test(a); const k = C[chunkAt(C, q.s)]; return !verb(c.ce, q.s) && !(k && k.next && link(k.next) === 'rel'); }); if (!x) return;
        S.o = { id: f.owner, how: 'subj', sure: 1 }; out(x.ev || pro ? 'maybe' : 'bad', c.s, c.ce, note(x));
      });
      // 「セレナと踊った」「セレナに手を振った」：いっしょに何かをしている
      S.C.forEach((c, i) => { if (c.ent !== f.owner) return; const m = RE_WITH.exec(c.t + (c.brk ? '、' : '') + S.str.slice(c.e)); if (!m || /(?:な(?:い|かった|く)|ず|ぬ|ません(?:でした)?|たかった|たい|たら|れば)。?$/.test(S.str)) return; const x = list.find((q) => q.head || q.e <= c.s && (!verb(q.e, c.s) || q.s <= 3 && /^(?:の[^、。はがをに]{1,6}|に|は|には)?、/.test(S.str.slice(q.e)))); if (!x) return; S.o = { id: f.owner, how: 'subj', sure: 1 }; out('maybe', c.s, c.ce, note(x)); });
    },
  });

  /** その人が、いくつで・なにで亡くなったか。生きている間の年齢が、それより上になっていないか */
  const diedFact = (d) => rule({
    kind: d.kind, key: 'died', ev: d.ev ? d.ev.i : undefined, gate: null,
    judge(S, f, K, out) {
      if (S.unreal) return; const says = !RE_DIENOT.test(S.str) && whoIn(S, DIES, K).includes(f.owner); const lv = S.dlg ? 'maybe' : 'bad'; const me = { id: f.owner, how: 'subj', sure: 1 }; const n0 = re(`享年(${NUM})`, '').exec(S.str);
      if (says || n0 && mine(S, n0.index, f)) {
        S.o = me; const c2 = causeOf(S.str); if (says && d.cause.length && c2.length) { const r = CAUSES.find(([x]) => x === c2[0])[1].exec(S.str); out(c2.some((x) => d.cause.includes(x)) ? 'same' : lv, r.index, r.index + r[0].length); }
        if (d.age) { const a = n0 ? { lo: toNum(n0[1]), hi: toNum(n0[1]), s: n0.index, e: n0.index + n0[0].length } : ages(S).find((x) => /^(?:で|という|の若さ|にして)/.test(S.str.slice(x.e)) && !x.rel); if (a) out(a.lo <= d.age[1] + 1 && a.hi >= d.age[0] - 1 ? 'same' : lv, a.s, a.e, d.note); } return;
      }
      if (!d.age || S.dlg && S.asked === 'age' || RE_DEADOK.test(S.str)) return;
      ages(S).forEach((a) => { if (a.rel || a.cond || a.neg || a.like || a.next || a.low || a.lo <= d.age[1] + 1) return; const o = mine(S, a.s, f); if (!o || o.how === 'near' || o.sure < 0.8) return; out('bad', a.s, a.e, d.note || '亡くなった年齢より、上です'); });
    },
  });
  // ───── 場所・用語・組織（〜である） ─────
  const PKIND = [['国', '国|王国|帝国|公国|共和国|連邦|大国|小国|島国|皇国|神国'], ['街', '都市|大都市|王都|帝都|首都|都|街|城下町|都会|市|商業都市|要塞都市|学園都市'], ['町', '町|港町|宿場町|温泉町|門前町|田舎町|漁師町|鉱山町'], ['村', '村|集落|里|寒村|農村|漁村|山村|開拓村|隠れ里'],
    ['山', '山|霊峰|峰|火山|山脈|高山|岩山|雪山'], ['森', '森|樹海|密林|林|森林|ジャングル'], ['川', '川|河|大河|運河|渓流'], ['湖', '湖|池|沼|泉|湿地'], ['海', '海|湾|海峡|海域|入り江'], ['砂漠', '砂漠|荒野|荒れ地'], ['島', '島|孤島|離島|無人島|諸島'], ['谷', '谷|峡谷|渓谷'], ['平原', '平原|草原|高原|平野|丘|丘陵'],
    ['城', '城|城塞|砦|要塞|宮殿|王宮|王城|古城'], ['塔', '塔|鐘楼|灯台'], ['神殿', '神殿|寺|寺院|神社|教会|聖堂|大聖堂|修道院|祠'], ['店', '店|喫茶店|酒場|食堂|レストラン|カフェ|居酒屋|本屋|書店|雑貨店|パン屋|薬屋|武器屋|道具屋|バー|コンビニ|花屋'], ['宿', '宿|宿屋|旅館|ホテル|民宿'],
    ['学校', '学校|高校|中学校|小学校|大学|学園|学院|高等学校|魔法学校|幼稚園'], ['病院', '病院|診療所|医院'], ['基地', '基地|宇宙基地|宇宙港|宇宙ステーション|コロニー'], ['家', '家|屋敷|館|洋館|邸宅|アパート|マンション|ビル|小屋'], ['迷宮', '迷宮|ダンジョン|洞窟|遺跡|廃墟|墓地|墓所']];
  const TKIND = [['石', '鉱石|石|宝石|結晶|水晶|鉱物|岩|金属'], ['植物', '花|草|木|樹|植物|薬草|果実|木の実|キノコ|茸'], ['生き物', '獣|竜|魚|鳥|虫|生き物|生物|魔獣|動物|怪物'], ['武器', '剣|刀|槍|弓|斧|杖|武器|矛|盾|聖剣|魔剣'], ['術', '魔法|術|技|呪文|魔術|呪い|秘術|剣技'], ['薬', '薬|霊薬|毒|毒薬|秘薬'], ['書', '本|書|書物|魔導書|巻物|手紙|日記'],
    ['道具', '道具|機械|装置|器|箱|鏡|指輪|首飾り|腕輪|冠|鍵|笛|鐘|ランプ'], ['食べ物', '料理|菓子|酒|飲み物|パン|茶'], ['病', '病|病気|疫病|熱病'], ['組織', '組織|団体|教団|ギルド|結社']];
  const sorted = (w) => w.split('|').sort((a, b) => b.length - a.length).join('|');
  const KINDW = { place: sorted(PKIND.map((x) => x[1]).join('|')), term: sorted(TKIND.map((x) => x[1]).join('|')) };
  const classIn = (list, w) => { const x = String(w || ''); let best = null; list.forEach(([k, ws]) => ws.split('|').forEach((y) => { if (x.endsWith(y) && (!best || y.length > best[1])) best = [k, y.length]; })); return best ? best[0] : null; };
  const thing = (id, K) => /^(?:place|term|org)$/.test(K.type(id));
  /** 「X は大きな港町だ」「港町の X」「X という名の花」：[s,e) の言葉が、どの登録のことか */
  function isA(S, s, e, ok) {
    const C = S.C; const i = chunkAt(C, s); const c = C[i]; if (!c || c.ce !== e || c.ent) return null; const n = C[i + 1];
    if (n && n.ent && ok(n.ent) && !c.brk && /^(?:の|である|だった|であった|)$/.test(c.t)) return { id: n.ent, how: 'adn', sure: 1 };
    if (n && n.ent && ok(n.ent) && c.brk === '、' && !c.t) return { id: n.ent, how: 'adn', sure: 1 };
    for (let k = i - 1; k >= 0 && k >= i - 3; k--) if (C[k].ent && ok(C[k].ent) && /^(?:という|といった|と呼ばれ|と名づけ)/.test(C[k].t)) return { id: C[k].ent, how: 'pos', sure: 1 };
    if (!COPULA.test(c.t) && !(c.t === '' && (c.brk || !c.next)) && !/^に(?:すぎ|過ぎ|なっ|変わ)/.test(c.t + (n ? n.c : ''))) return null;
    for (let k = i - 1; k >= 0; k--) { const q = C[k]; if (q.brk === '。') break; if (!isSubj(q)) continue; if (q.ent) return ok(q.ent) && /^(?:は|が|も|とは)/.test(q.p) ? { id: q.ent, how: 'subj', sure: 1 } : null; if (/^(?:は|が|も)/.test(q.p)) return null; }
    return S.carry && ok(S.carry.id) && COPULA.test(c.t) ? { id: S.carry.id, how: 'carry', sure: 0.5 } : null;
  }
  const GR = { 街: 3, 町: 2, 村: 1 };
  const kindFact = (list, cls, word, d) => ({
    kind: '種類', key: 'kind', gate: new RegExp(list === PKIND ? KINDW.place : KINDW.term),
    judge(S, f, K, out) {
      if (S.unreal || S.past) return;
      all(re(list === PKIND ? KINDW.place : KINDW.term), S.str).forEach((m) => {
        const i = chunkAt(S.C, m.index); const c = S.C[i]; const e = c.ce; if (c.ent || m.index + m[0].length !== e) return; const w = S.str.slice(c.s, e); const k = classIn(list, w); if (!k) return;
        if (RE_LIKE.test(S.str.slice(e)) || RE_NEGAFTER.test(S.str.slice(e))) return; const o = isA(S, m.index, e, (id) => thing(id, K)); if (!o || o.id !== f.owner) return; S.o = o;
        const port = /港/.test(w) && !d.sea; const s0 = Math.min(m.index, c.s);
        if (k === cls) { if (port) out('maybe', s0, e); else out('same', s0, e); return; }
        if (GR[k] && GR[cls]) { out(Math.abs(GR[k] - GR[cls]) >= 2 || port ? 'bad' : w.length > 1 || o.how === 'subj' ? 'maybe' : 'same', s0, e); return; }
        if (list === TKIND && (k === '道具' || cls === '道具' || k === '組織')) { if (o.how !== 'adn') out('maybe', s0, e); return; }
        if (list === PKIND && (k === '国' && /^(?:街|町|村|島)$/.test(cls) || cls === '国' && /^(?:島|海)$/.test(k) || k === '家' || k === '島' || (k === '城' && cls === '街') || (k === '平原' && /街|町|村|城/.test(cls)))) { out('maybe', s0, e); return; }
        out('bad', s0, e);
      });
    },
  });
  /** 海に面しているか */
  const RE_SEA = /(海(?:の|が|は)(?:ない|見えな)|海から(?:遠|離れ)|内陸)|(海に(?:面|臨)|海沿い|海辺|港(?:の|が)ある|潮の香)/g;
  const seaFact = (has) => ({
    kind: '海', key: 'sea', gate: /海|港|内陸|潮|波止場|船着き場|砂浜|浜辺|桟橋|埠頭/,
    judge(S, f, K, out) { if (S.unreal || S.past) return; all(RE_SEA, S.str).forEach((m) => { const o = ownerOf(S, m.index, { types: f.types }); if (!o || o.id !== f.owner) return; S.o = o; out(!!m[2] === has ? 'same' : 'bad', m.index, m.index + m[0].length); }); if (!has) S.C.forEach((c, i) => { const p = S.C[i - 1]; if (/^(?:港|波止場|船着き場|海岸|砂浜|浜辺|桟橋|埠頭)$/.test(c.c) && !c.ent && p && p.ent === f.owner && link(p) === 'の') { S.o = { id: f.owner, how: 'pos', sure: 1 }; out('bad', c.s, c.ce); } }); },
  });

  // ───── 方角 ─────
  const DEG = { 北: 0, 北東: 45, 東北: 45, 東: 90, 南東: 135, 東南: 135, 南: 180, 南西: 225, 西南: 225, 西: 270, 北西: 315, 西北: 315 };
  const RE_DIRC = /^(?:真|最|はるか|遠く)?(北東|北西|南東|南西|東北|西北|東南|西南|北|南|東|西)(?:側|方|部|端|方角|隣|隅|向こう|外れ)?$/;
  const degGap = (a, b) => { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); };
  const LOCV = /^(?:あ[るりっ]|位置|広|そび|横た|連な|構え|建|浮か|開け|眠|控え|続|接|隣)/;
  /** 方角の書き方：[{ id（どこが）, ref（どこから見て。書いていなければ null）, deg, center, move, s, e }] */
  function bearings(S, K) {
    return memo(S, 'bear', () => {
      const C = S.C; const out = []; const P = (id) => id && /^(?:place|org)$/.test(K.type(id));
      const from = () => { for (const q of C) if (P(q.ent) && (/^(?:から|より)/.test(q.p) || (/^を/.test(q.p) && /^(?:出|発|後|離|立|去)/.test((q.x || '') + (q.next ? q.next.c : ''))) || /^を(?:あと|で)/.test(q.t))) return q.ent; return null; };
      C.forEach((c, i) => {
        if (c.ent) return; const mid = /^(?:中央|中心|真ん中|中心部|中央部)$/.test(c.c); const m = mid ? null : RE_DIRC.exec(c.c); if (!m && !mid) return;
        const deg = m ? DEG[m[1]] : null; let ref = null; let z = i; let other = ''; let pv = C[i - 1]; if (pv && pv.ent && P(pv.ent) && !pv.brk && /^の(?:いちばん|もっとも|ずっと|すぐ|はるか)$/.test(pv.t)) { ref = pv.ent; z = i - 1; pv = null; } else if (pv && !pv.ent && !pv.brk && /^(?:一番|最も|遥か)$/.test(pv.c) && !pv.t) { z = i - 1; pv = C[i - 2]; }
        if (pv && !pv.brk && /^の?$/.test(pv.t)) { if (P(pv.ent)) { ref = pv.ent; z = pv.i; } else if (!pv.ent) { other = pv.c; z = pv.i; } } else if (pv && P(pv.ent) && /^(?:から|より)/.test(pv.p)) { ref = pv.ent; z = pv.i; }
        const put = (o) => out.push(Object.assign({ ref, other, deg, center: mid, s: c.s, e: c.ce }, o)); const far = /^の(?:果て|端|外れ|はずれ|隅)/.test(c.t + (c.next ? S.str.slice(c.next.s, c.next.e) : ''));
        if (/^から/.test(c.t)) return;
        // 「東のガラン帝国」「王都の東に広がる黒霧の森」「北の果てにある王都ルーネ」
        let k = i; let hop = 0; let hit = null; while (C[k + 1] && hop++ < 4 && !C[k].brk) { const l = link(C[k]); const n = C[k + 1]; if (l && n.ent) { hit = n; break; } if (!l && !(k === i && /^(?:に|の果てに|へ|まで)/.test(c.t))) break; if (l && isPerson(n)) break; k++; }
        if (hit && P(hit.ent) && hit.ent !== ref) { put({ id: hit.ent, how: 'adn', far }); return; }
        if (/^の/.test(c.t) && !far) return; // 「ガラン帝国の東の国境」
        // 「ノルデ村は、王都の南にある」
        const stay = /^(?:に(?:は)?|の.{0,4}に)$/.test(c.p) || /^に/.test(c.t) || COPULA.test(c.t) || far && !!c.next && (/^に/.test(c.next.t) || COPULA.test(c.next.t)); const act = (c.x || '') + (c.next && !c.brk ? c.next.c : '');
        if (stay && (LOCV.test(act) || COPULA.test(c.t) || far)) { for (let q = z - 1; q >= 0; q--) { const x = C[q]; if (x.brk === '。') break; if (!isSubj(x)) continue; if (P(x.ent)) put({ id: x.ent, how: 'subj', far }); return; } if (S.carry && P(S.carry.id) && S.carry.id !== ref) put({ id: S.carry.id, how: 'carry', far }); return; }
        // 「王都を出て、北へ向かった」：行き先は、同じ文か次の文
        if (m && /^(?:へ|に)/.test(c.t) && /^(?:向|進|旅|歩|走|飛|行|目指|むか|すす)/.test(act)) { const a = ref || from(); if (!a) return; const to = C.find((x) => P(x.ent) && x.ent !== a && (/^(?:へ|を目指|まで|に(?:向|着))/.test(x.t + (x.next ? x.next.c : '')))); if (to) put({ id: to.ent, ref: a, how: 'move', move: true }); else { S.move = { ref: a, deg, s: S.base + c.s, e: S.base + c.ce }; const see = C.find((x) => x.i > i && P(x.ent) && x.ent !== a && /^(?:が|に|へ|は)/.test(x.p) && /見え|現れ|着|そび|ある|あっ|広が|たどり/.test(S.str.slice(x.ce, x.ce + 12))); if (see) put({ id: see.ent, ref: a, how: 'adn' }); } }
      });
      return out;
    });
  }
  const dirFact = (d) => ({
    kind: '方角', key: 'dir:' + (d.ref || ''), dirRef: d.center ? null : d.ref, dirDeg: d.deg, gate: /[北南東西]|中央|中心|真ん中/,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return;
      const cmp = (b, deg, weak) => { S.o = { id: f.owner, how: b.how, sure: b.how === 'carry' ? 0.5 : 1 }; if (d.center) { out(b.center ? 'same' : b.far || b.how !== 'adn' ? 'bad' : 'maybe', b.s, b.e); return; } if (b.center) { out('bad', b.s, b.e); return; } const g = degGap(deg, d.deg); if (g <= 45) out('same', b.s, b.e); else out(weak ? 'maybe' : 'bad', b.s, b.e); };
      const list = bearings(S, K); if (S.goal) list.push(S.goal);
      list.forEach((b) => {
        const same = b.ref === d.ref || (!b.ref && !b.other) || (d.ref && b.ref && K.within(d.owner || f.owner, b.ref) && d.center);
        if (b.id === f.owner) { if (d.center) { if (!b.ref || b.ref === d.ref || b.ref !== f.owner && K.within(f.owner, b.ref) || (b.other && /国|大陸|島/.test(b.other))) { if (b.ref || b.other || b.far) cmp(b, b.deg); } } else if (b.ref === d.ref && (b.ref || !b.other || b.other === d.other)) cmp(b, b.deg, !d.ref && b.how === 'subj' && !b.ref); else if (!b.ref && !b.other && d.ref && same) cmp(b, b.deg, true); else if (!d.ref && b.ref) cmp(b, b.deg, true); } else if (d.ref && b.id === d.ref && b.ref === f.owner && !b.center && !d.center) cmp(Object.assign({}, b, { how: 'subj' }), (b.deg + 180) % 360);
      });
    },
  });
  /** 設定どうし・地図から分かる方角（どちらの設定にも、じかには書いていない二つの場所） */
  const dirMapFact = () => ({
    kind: '方角', key: 'dirmap', gate: /[北南東西]/,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return; const list = bearings(S, K); if (S.goal) list.push(S.goal);
      list.forEach((b) => { if (!b.ref || b.center || b.id === b.ref || K.dirs[b.id + '>' + b.ref] != null || K.dirs[b.ref + '>' + b.id] != null) return; const k = K.dirOf(b.id, b.ref); if (!k) return; const g = degGap(b.deg, k.deg); S.o = { id: b.id, how: 'subj', sure: 1 }; if (g <= 50) out('same', b.s, b.e); else if (g >= 80) out('maybe', b.s, b.e, `${k.from}では、${K.name(b.id)}は${K.name(b.ref)}から見て${degName(k.deg)}のほうです`); });
    },
  });
  const degName = (d) => ['北', '北東', '東', '南東', '南', '南西', '西', '北西'][Math.round(d / 45) % 8];

  // ───── 道のり（馬車で三日・歩いて十五分） ─────
  const RANK = { 徒歩: 0, 馬車: 1, 馬: 2, 船: 2, 自転車: 2, 車: 4, バス: 3, 電車: 4, バイク: 4, 飛行機: 5 };
  const SPEED = { 徒歩: 30, 馬: 60, 馬車: 25, 船: 150, 自転車: 100, 車: 500, バス: 350, 電車: 900, バイク: 450, 飛行機: 8000 };
  const RE_BY = [['徒歩', '徒歩|歩[いけくき]'], ['馬車', '馬車|荷馬車|幌馬車|隊商'], ['馬', '馬(?![車小鹿])|早馬'], ['船', '船|舟|帆船|フェリー'], ['自転車', '自転車'], ['バス', 'バス'], ['電車', '電車|列車|地下鉄|汽車|新幹線|鉄道'], ['バイク', 'バイク'], ['飛行機', '飛行機'], ['車', '(?<![一-龠電馬列汽])車|自動車|タクシー']].map(([k, w]) => [k, new RegExp(w)]);
  const byOf = (s) => { const x = RE_BY.find(([, r]) => r.test(s)); return x ? x[0] : ''; };
  const SPOT = /^(?:駅|最寄り駅|最寄りの駅|港|空港|家|自宅|学校|街道|門|バス停|海|山|村|町|街|城|国境|市場|広場|宿|インター)$/;
  /** 二つの場所のあいだの時間・距離：[{ a, b（登録の ID か言葉）, by, lo, hi, kind 't'|'m', s, e }] */
  function trips(S, K) {
    return memo(S, 'trip', () => {
      const out = []; const C = S.C; const P = (c) => (c.ent && /^(?:place|org)$/.test(K.type(c.ent)) ? c.ent : !c.ent && SPOT.test(c.c) ? c.c : null);
      const list = spans(S).filter((x) => /^(?:分|時間|刻|日|日間|週間|週|か月|ヶ月|カ月|ヵ月|晩|月)$/.test(x.u)).map((x) => ({ kind: 't', lo: x.lo, hi: x.hi, s: x.s, e: x.e })).concat(lengths(S, K).filter((x) => x.v >= 50).map((x) => ({ kind: 'm', lo: x.lo, hi: x.hi, s: x.s, e: x.e })));
      list.forEach((x) => {
        if (/^(?:ごと|おき|ぶり|前に|目)/.test(S.str.slice(x.e))) return; let a = null; let b = null; let ai = -1;
        C.forEach((c, i) => { const p = P(c); if (!p) return; if (a == null && c.s < x.s && (/^から/.test(c.p) || (/^を/.test(c.p) && /^(?:出[てたるば、]|発[っつ]|立っ|後に)/.test((c.x || '') + (C[i + 1] ? S.str.slice(C[i + 1].s, C[i + 1].e) : ''))))) { a = p; ai = i; } });
        if (a == null) return;
        C.forEach((c, i) => { if (b != null || i === ai) return; const p = P(c); if (!p || p === a) return; const nx = (c.x || '') + (C[i + 1] ? C[i + 1].c : ''); if (/^まで/.test(c.p) || (/^(?:は|が|も)/.test(c.p) && c.s < x.s) || (/^に/.test(c.p) && /^(?:着|到着|たどり|入|つ[いく])/.test(nx)) || (/^が/.test(c.p) && /^見え/.test(nx)) || (c.s > x.e && link(C[i - 1]) && /^(?:の(?:所|ところ|場所|距離)?にある|の距離にある|かかる|離れた)/.test(S.str.slice(x.e)))) b = p; });
        if (b == null && S.carry && P({ ent: S.carry.id }) && S.carry.id !== a) b = S.carry.id; if (b == null) return;
        out.push(Object.assign({ a, b, by: byOf(S.str.slice(Math.max(0, x.s - 9), x.s)) || byOf(S.str.slice(x.e, x.e + 8)) || byOf(S.str) }, x));
      });
      return out;
    });
  }
  const tripFact = (d) => ({
    kind: '道のり', key: `trip:${d.a}:${d.kind}`, gate: d.kind === 't' ? /[分刻日月週晩]|時間/ : /ロ|里|ル|km|ｋ/,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return;
      trips(S, K).forEach((t) => {
        if (t.kind !== d.kind || !((t.a === d.a && t.b === d.b) || (t.a === d.b && t.b === d.a))) return; S.o = { id: f.owner, how: 'subj', sure: 1 };
        if (d.kind === 'm') { out(near(t, d, 0.2) ? 'same' : 'bad', t.s, t.e); return; }
        if (t.by === d.by || (/^徒?歩?$/.test(t.by) && !d.by)) { out(near(t, d, 0.21) ? 'same' : 'bad', t.s, t.e); return; }
        const k = SPEED[d.by] && SPEED[t.by] ? SPEED[d.by] / SPEED[t.by] : 1; const x = { lo: d.lo * k, hi: d.hi * k }; const wide = t.by && d.by ? 3 : 4; const r = t.by && d.by ? RANK[t.by] - RANK[d.by] : 0; if (r < 0 && t.hi < d.lo * 0.9 || r > 0 && t.lo > d.hi * 1.1 || t.hi < x.lo / wide || t.lo > Math.max(x.hi, r < 0 ? d.hi : 0) * wide * (r < 0 ? 1.7 : 1)) out('maybe', t.s, t.e);
      });
    },
  });

  // ───── 天気・ようす ─────
  const CLIM = [
    ['雪', '雪が(?:降|積|舞|ちらつ|深|残|吹)|雪に(?:閉ざ|埋|覆|包|う)|雪で(?:埋|覆|白|閉|う)|雪深|豪雪|積雪|雪国|吹雪|雪(?:の)?(?:道|かき)|雪化粧|雪の(?:中|降る|積もる|日)|初雪|大雪', '雪(?:は|が|も)(?:ほとんど|めったに|一度も|まったく|決して)?、?(?:降ら|降りま|積もら|積もりま|ない)|雪を(?:見たことがな|知らな)|雪の(?:降らな|ない|積もらな)'],
    ['霧', '霧が(?:晴れな|立ちこめ|立ち込め|濃|深|かか|出)|霧に(?:包|沈|閉|覆|煙|けむ)|霧深|濃霧', '霧(?:は|が|も)?(?:ひとつ|一つ|のかけら|一片)?(?:も)?(?:ほとんど|めったに)?(?:出な|かからな|な(?:かっ|い|く)|晴れ(?:た|て|渡|上|、)|消え)|晴れ渡|晴れわた'],
    ['雨', '雨が(?:降|多|やま|続|絶え)|雨に(?:濡|打|煙)|長雨|土砂降り|どしゃ降り|大雨|豪雨|雨の(?:中|日|降)|雨だ|雨脚|小雨', '雨(?:は|が|も)(?:ほとんど|めったに|一度も|一滴も|まったく)?、?(?:降ら|な(?:い|く|か))|雨の(?:降らな|少な|ない)|雨が少な'],
    ['寒さ', '寒(?:い|か|く|さが(?:厳|き))|極寒|凍え|凍りつ|凍て|底冷え', '暑(?:い|か|く|さが(?:厳|き))|猛暑|酷暑|常夏|蒸し暑|灼熱|炎天'],
  ];
  CLIM.forEach((c) => { if (/^[雪霧雨]$/.test(c[0])) c[2] += `|${c[0]}(?:とは|と|には)(?:、)?(?:縁がな|無縁|縁のな|縁遠)`; c.p = re(c[1]); c.n = re(c[2]); c.any = new RegExp(c[1] + '|' + c[2]); });
  function weathers(S) { return memo(S, 'clim', () => { const out = []; CLIM.forEach((c) => { if (!c.any.test(S.str)) return; const neg = all(c.n, S.str).map((m) => ({ ax: c[0], v: -1, s: m.index, e: m.index + m[0].length })); const pos = all(c.p, S.str).map((m) => ({ ax: c[0], v: 1, s: m.index, e: m.index + m[0].length })).filter((x) => !neg.some((y) => x.s < y.e && x.e > y.s)); out.push(...neg, ...pos); }); return out; }); }
  const CLEARS = /(?:からりと|すっきりと?|よく|きれいに|気持ちよく)?晴れ(?:て|渡|わた|た(?!ら)|上が)|快晴|日本晴れ|雲(?:ひとつ|一つ)な|抜けるような青空|青空が/;
  const climFact = (ax, v, always) => ({
    kind: '天気', key: 'clim:' + ax, gate: always && v > 0 && /^(?:雨|雪|霧)$/.test(ax) ? new RegExp(CLIM.find((c) => c[0] === ax).any.source + '|' + CLEARS.source) : CLIM.find((c) => c[0] === ax).any,
    judge(S, f, K, out) {
      if (S.unreal || S.past || /故郷|思い出|懐か|話を|聞いた|見たことがな|知らな|めずらし(?:い|く)(?!も)|珍し(?:い|く)(?!も)|何年ぶり|年ぶり|異常|初めて/.test(S.str)) return;
      const clear = always && v > 0 && /^(?:雨|雪|霧)$/.test(ax) ? CLEARS.exec(S.str) : null;
      weathers(S).concat(clear ? [{ ax, v: -1, s: clear.index, e: clear.index + clear[0].length }] : []).forEach((h) => {
        if (h.ax !== ax) return; const C = S.C; let own = null;
        // どこの天気か：前にある場所（王都に・ルーネの通りは・王都では）
        for (let k = chunkAt(C, h.s); k >= 0; k--) { const c = C[k]; if (c.brk === '。' && c.e <= h.s) break; if (c.ent && c.e <= h.s + 1) { if (/^(?:place)$/.test(K.type(c.ent))) { if (/^(?:に|は|の|では|で|が|も|にも|でも|へ)/.test(c.p) || !c.t) own = c.ent; break; } if (/^(?:は|が|も)/.test(c.p)) break; } }
        if (own !== f.owner) { if (own || !S.carry || S.carry.id !== f.owner) return; S.o = { id: f.owner, how: 'carry', sure: 0.5 }; } else S.o = { id: own, how: 'subj', sure: 1 };
        if (h.v === v) { out('same', h.s, h.e); return; }
        const general = /でも|めったに|ほとんど|決して|まったく|一度も|一年中|いつも|年中|なると|たび|季節/.test(S.str) || /(?:降らない|積もらない|出ない|少ない|多い|ない)(?:。|$)/.test(S.str);
        if (v < 0) out(always || general || ax === '雪' ? 'bad' : 'maybe', h.s, h.e); else if (always || general) out('bad', h.s, h.e);
      });
    },
  });

  // ───── 高さ・長さ・大きさ ─────
  const MEAS = { 標高: '標高|海抜', 高さ: '高さ|丈', 深さ: '深さ|水深', 長さ: '長さ|全長|体長|身の丈|体の長さ', 幅: '幅|川幅|横幅', 直径: '直径|差し渡し', 翼: '翼を?(?:広げ)?(?:た)?(?:幅|長さ)?|翼開長|翼長', 距離: '距離|道のり' };
  const measOf = (S, h) => { const b = S.str.slice(Math.max(0, h.s - 14), h.s); let best = null; for (const k in MEAS) all(re(MEAS[k]), b).forEach((m) => { if (!best || m.index > best.i) best = { k, i: m.index }; }); return best ? best.k : null; };
  const measFact = (head, v, tol) => ({
    kind: head === '翼' ? '翼の幅' : head, key: 'meas:' + head, gate: /[ァ-ヴ歩尺丈里間m寸ｍ]/,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return;
      lengths(S, K).forEach((h) => {
        const k = measOf(S, h); const aft = S.str.slice(h.e); const o = ownerOf(S, h.s, { types: f.types }); if (!o || o.id !== f.owner) return; S.o = o;
        if (k ? k !== head : !(o.how === 'adn' || o.how === 'rel') || /^(?:翼|幅|直径|距離)$/.test(head)) return;
        if (/^(?:も|ほど|ばかり|だけ|くらい|あまり)?(?:先|離|後|前|上空|下|登|のぼ|進|歩|走|降|潜|近づ|手前|四方|の(?:距離|ところ|所|高さ(?:から|まで|に)|位置))/.test(aft)) return;
        out(near(h, { lo: v, hi: v }, tol || 0.15) ? 'same' : near(h, { lo: v, hi: v }, 0.3) && !k ? 'maybe' : 'bad', h.s, h.e);
      });
    },
  });

  // ───── ある・ない ─────
  const hasFact = (w, has) => ({
    kind: w, key: 'has:' + w, gate: new RegExp(esc(w)),
    judge(S, f, K, out) {
      if (S.unreal || S.past) return;
      all(re(esc(w)), S.str).forEach((m) => {
        const s = m.index; const e = s + m[0].length; if (inEnt(S, s, e)) return; const i = chunkAt(S.C, s); const c = S.C[i]; if (c.ent || !(c.c === w || sameHead(c.c, w)) || c.ce < e) return;
        const none = /^(?:が|は|の|も)?(?:ひとつ|一つ)?(?:も)?(?:な(?:い|か|く)|存在し(?:な|ま)|見当たら|見えな)|^も(?:、)?[一-龠ァ-ヴーぁ-ん]{1,8}も(?:、)?(?:な(?:い|か|く)|ありませ|見当たら)/.test(S.str.slice(c.ce)); let o = mine(S, s, f); if (!o && none) { const x = ownerOf(S, s, { types: f.types }); if (x && x.id === f.owner) o = x; } if (!o) return;
        if (none) { out(has ? 'bad' : 'same', s, c.ce + 2); return; } if (has) { out('same', s, e); return; }
        const b = S.str.slice(Math.max(0, s - 3), s); if (/^の[^はがをにで]/.test(S.str.slice(c.ce)) && !/^の(?:奥|中|色|光)/.test(S.str.slice(c.ce)) || /の前$/.test(b)) return;
        if (o.how === 'pos' || o.how === 'adn' || o.how === 'rel' || /^(?:が|を|は)/.test(c.p)) out(o.how === 'subj' && !/^(?:が|を)(?:あ|持|開|閉)/.test(c.t + (c.next ? c.next.c : '')) ? 'maybe' : 'bad', s, e);
      });
    },
  });

  /** 治める人 */
  const RULER = [['王', '国王|女王|王様|王'], ['皇帝', '皇帝|女帝|帝'], ['大統領', '大統領'], ['首相', '首相'], ['大公', '大公'], ['教皇', '教皇|法王'], ['議会', '議会|元老院|評議会'], ['総督', '総督'], ['領主', '領主']];
  const rulerIn = (w) => { const r = RULER.find((x) => new RegExp(`^(?:${x[1]})$`).test(w)); return r ? r[0] : null; };
  const rulerFact = (r) => ({
    kind: '治める人', key: 'ruler', gate: new RegExp(RULER.map((x) => x[1]).join('|')),
    judge(S, f, K, out) {
      if (S.unreal || S.past) return;
      S.C.forEach((c, i) => { const k = !c.ent && rulerIn(c.c); if (!k) return; const p = S.C[i - 1]; if (!p || p.ent !== f.owner || p.brk || !/^の?$/.test(p.t)) return; S.o = { id: f.owner, how: 'pos', sure: 1 }; out(k === r ? 'same' : /^(?:王|皇帝|大統領|大公|教皇)$/.test(k) && /^(?:王|皇帝|大統領|大公|教皇|議会)$/.test(r) ? 'bad' : 'maybe', c.s, c.ce); });
    },
  });

  // ───── 曜日の決まり（定休日・練習） ─────
  const WD = '月火水木金土日';
  const RE_WDS = re(`([${WD}])(?:曜日|曜)(?!の(?:夜|朝|昼|放課後|夕|午))|(?:^|[はもが、と])((?:[${WD}](?:・|、|と|や)){1,6}[${WD}])(?![一-龠])`);
  const wdays = (s) => { const out = []; all(RE_WDS, s).forEach((m) => { Array.from(m[1] || m[2]).filter((c) => WD.includes(c)).forEach((c) => out.push({ d: c, s: m.index, e: m.index + m[0].length })); }); return out; };
  const RE_SCHED = /定休日|休業日|休日|休み|休館日|練習|活動日|活動|稽古|営業|会合|集会|朝市|市が立|ミサ|授業/;
  const schedOf = (w) => (/休/.test(w) ? '休み' : w);
  const dayFact = (what, days) => ({
    kind: what === '休み' ? '休みの日' : what + 'の日', key: 'sched:' + what, gate: new RegExp(`[${WD}]曜|[${WD}](?:・|と|、)[${WD}]`),
    judge(S, f, K, out) {
      if (S.unreal || S.past) return; const m = RE_SCHED.exec(S.str); if (!m || schedOf(m[0]) !== what || /今日|今週|今月|明日|臨時|振替|振り替え/.test(S.str)) return;
      if (!S.M.some((x) => x.entryId === f.owner) && !(S.carry && S.carry.id === f.owner)) return; S.o = { id: f.owner, how: 'subj', sure: 1 };
      wdays(S.str).forEach((x) => out(days.includes(x.d) ? 'same' : 'bad', x.s, x.e));
    },
  });

  /** 駅の出口・場所のようす（どちらか一方しか無いもの） */
  const SPOTS = [['出口', [['北口', '北口'], ['南口', '南口'], ['東口', '東口'], ['西口', '西口']]], ['緯度', [['赤道', '赤道'], ['北極', '北極'], ['南極', '南極']]], ['制服の形', [['ブレザー', 'ブレザー'], ['学ラン', '学ラン|詰め襟|詰襟'], ['セーラー服', 'セーラー']]], ['学期', [['二学期制', '二学期制'], ['三学期制', '三学期制']]], ['つくり', [['木造', '木造'], ['石造り', '石造り|石づくり'], ['れんが造り', 'れんが造り|煉瓦造り|レンガ造り']]], ['高低', [['地下', '地下にあ'], ['空', '空に浮か|空中に']]]];
  const spotsIn = (s) => { const out = []; SPOTS.forEach(([k, l]) => l.forEach(([v, w]) => all(re(w), s).forEach((m) => out.push({ k, v, s: m.index, e: m.index + m[0].length })))); return out; };
  const spotFact = (k, v) => ({
    kind: k === '出口' || k === '緯度' ? '場所' : k, key: 'spot:' + k, gate: new RegExp(SPOTS.find((x) => x[0] === k)[1].map((x) => x[1]).join('|')),
    judge(S, f, K, out) {
      if (S.unreal || S.past) return;
      spotsIn(S.str).forEach((h) => { if (h.k !== k) return; const o = ownerOf(S, h.s, { types: f.types }); if (!o || o.id !== f.owner) return; if (/^(?:から|へ|を(?:出|抜))/.test(S.str.slice(h.e))) return; S.o = o; out(h.v === v ? 'same' : 'bad', h.s, h.e); });
    },
  });

  // ───── 用語の決まり ─────
  /** 「一日に一度しか使えない」 */
  const PER = '一日|日|一晩|一月|一か月|一年|年|一生|生涯|一週間|一人|一度の戦い|一回|(?:一度|同時|いちど|いっぺん|一遍)(?=に)';
  const RE_LIMIT = re(`(${PER})(?:に|につき|、)?(?:、)?(?:(${NUM})(度|回|つ|本|枚|人|発|個|匹|体|皿|杯|羽)(?:まで|しか|だけ|きり|が限|を限|は|も|$|、|ほど|なら|の)?|(何度(?:で)?も|何回(?:で)?も|いくらでも|好きなだけ|何度だって))`);
  const RE_FREE = /何度でも|何回でも|いくらでも|好きなだけ|際限なく|制限なく|無限に|いつでも何度/g;
  const perKey = (w) => w.replace(/^一(?=[日年])/, '').replace('一月', '月').replace('一か月', '月').replace('生涯', '一生').replace('一晩', '日').replace(/^(?:同時|いちど|いっぺん|一遍)$/, '一度');
  const limits = (S) => memo(S, 'limit', () => all(RE_LIMIT, S.str).map((m) => ({ per: perKey(m[1]), n: m[4] ? Infinity : toNum(m[2]), ctr: m[3] || '度', s: m.index, e: m.index + m[0].length, only: /しか|まで|だけ|きり|限/.test(m[0]) })));
  const limitFact = (d) => ({
    kind: '使える回数', key: 'limit:' + d.per, gate: /[度回]|同時|いっぺん|一遍|いくらでも|好きなだけ|無限|際限|制限/, limitN: d.n,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return; if (!S.M.some((x) => x.entryId === f.owner) && !(S.carry && S.carry.id === f.owner)) return; S.o = { id: f.owner, how: S.M.some((x) => x.entryId === f.owner) ? 'subj' : 'carry', sure: S.M.some((x) => x.entryId === f.owner) ? 1 : 0.5 }; const seen = [];
      limits(S).forEach((h) => { if (h.per !== d.per || h.per === '一度' && h.n !== Infinity && h.ctr.replace('個', 'つ') !== (d.ctr || '').replace('個', 'つ')) return; const no = /^(?:も|は)?(?:使えな|できな|無理)/.test(S.str.slice(h.e)) && h.n === Infinity; seen.push(h); out(no || h.n === d.n || (!h.only && h.n < d.n) ? 'same' : 'bad', h.s, h.e); });
      if (/^(?:一人|ひとり|一生|生涯)$/.test(d.per)) all(re(`(${NUM})(?:度目|回目)`), S.str).forEach((m) => { const n = toNum(m[1]); if (n > d.n && !/(?:まで|目以降)(?:は|も)?(?:使えな|できな)/.test(S.str)) out('bad', m.index, m.index + m[0].length); });
      all(RE_FREE, S.str).forEach((m) => { if (seen.some((h) => m.index < h.e && m.index + m[0].length > h.s) || /^(?:は|も)?(?:使えな|使えるわけではな|できな|とはいか)/.test(S.str.slice(m.index + m[0].length))) return; out('bad', m.index, m.index + m[0].length); });
    },
  });
  /** 「砕くと力を失う」：こうすると、こうなる */
  const OUTC = [
    ['力', '(?:強い|大きな|激しい|強大な|さらなる|すさまじい|ものすごい)(?:魔)?力|力(?:を|が|は)(?:いっそう|さらに|ますます)?(?:増|放|強|高|あふれ|溢れ|みなぎ|取り戻)', '力(?:を|が|は)(?:すっかり|完全に|すべて|全て|みるみる)?(?:失|なく|消|弱|衰)|ただの(?:石|物|紙|棒|水|剣|土)'],
    ['光', '光(?:る|り(?!な)|って|った|を放|を帯|を増)|輝(?:く|い|き)', '光らな|光らず|輝かな|光を失|光(?:が|は)(?:消|弱)'], ['開', '開(?:く|いた|いて|け(?!な)|き)', '開かな|開かず|開けな|びくとも'], ['治', '治(?:る|っ(?!て(?:い)?な)|り|す|し)|癒(?:え(?!な)|す|し)|回復', '治らな|治せな|癒えな|癒せな|効かな|効き目がな'],
    ['死', '死(?:ぬ|ん|に(?!そ))|息絶|命を落|命を失', '死なな|死なず|生きて|生き延び'], ['見え', '見え(?:る|た|て)', '見えな|見えず'], ['燃', '燃え(?:る|た|て|上)', '燃えな|燃えず'], ['壊', '壊れ(?:る|た|て)|砕け(?:る|た|て)|割れ(?:る|た|て)|折れ(?:る|た|て)', '壊れな|砕けな|割れな|折れな|壊せな'], ['消', '消え(?:る|た|て|失)', '消えな|消えず|残(?:る|っ)'], ['溶', '溶け(?:る|た|て)', '溶けな|溶けず'], ['動', '動(?:く|い(?:た|て))|作動', '動かな|動かず'], ['目覚', '目覚め(?:る|た|て)|目を覚ま', '目覚めな|目を覚まさな|眠り続け'],
  ];
  OUTC.forEach((o) => { o.p = new RegExp(o[1], 'g'); o.n = new RegExp(o[2], 'g'); });
  const outcomes = (str2) => { const out = []; OUTC.forEach((o) => { const n = all(o.n, str2).map((m) => ({ ax: o[0], v: -1, s: m.index, e: m.index + m[0].length })); const p = all(o.p, str2).map((m) => ({ ax: o[0], v: 1, s: m.index, e: m.index + m[0].length })).filter((x) => !n.some((y) => x.s < y.e && x.e > y.s)); out.push(...n, ...p); }); return out; };
  const RE_WHEN = /^(.{1,24}?)(?:[るくすむうつぬぐぶいた]と|れば|ければ|えば|けば|せば|めば|てば|ねば|べば|たら|だら|とき|時|なら|ことで)(?:に|は)?[、]?(.+)$/;
  const stems = (s) => (String(s).match(/[一-龠]+|[ァ-ヴー]{2,}/g) || []).filter((w) => !/^(?:時|事|者|物|人|中|上|下|一|二|三|四|五|六|七|八|九|十|度|日|本)$/.test(w));
  const resultFact = (d) => ({
    kind: '決まり', key: `result:${d.trig.join('+')}:${d.ax}`, gate: new RegExp(d.trig.map(esc).join('|')),
    judge(S, f, K, out) {
      if (S.unreal) return; if (!d.trig.every((w) => S.str.includes(w))) return; if (!S.M.some((x) => x.entryId === f.owner) && !(S.carry && S.carry.id === f.owner)) return;
      const t = S.str.indexOf(d.trig[d.trig.length - 1]); if (/^[^、。]{0,4}(?:な(?:い|けれ|く)|ず|ぬ)/.test(S.str.slice(t + d.trig[d.trig.length - 1].length)) !== !!d.neg) return; S.o = { id: f.owner, how: S.M.some((x) => x.entryId === f.owner) ? 'subj' : 'carry', sure: S.M.some((x) => x.entryId === f.owner) ? 1 : 0.5 };
      outcomes(S.str).forEach((h) => { if (h.ax !== d.ax || h.e <= t) return; out(h.v === d.v ? 'same' : 'bad', Math.min(t, h.s), h.e); });
    },
  });
  /** 「三本そろわないと扉は開かない」 */
  const RE_NEED = re(`(${NUM})(本|つ|人|枚|個|冊|片|匹|頭)(?:とも|すべて|全部)?(?:が|を|の)?[^、。]{0,6}?(?:そろ|揃|集)(?:わ|え|め|ま)(?:ない|なけれ|ず|ねば|なく)`);
  const RE_OPENS = /開|使え|動|目覚|発動|外れ|解け|作れ|現れ/;
  const needFact = (d) => ({
    kind: '決まり', key: 'need:' + d.ctr, gate: re(d.ctr, ''),
    judge(S, f, K, out) {
      if (S.unreal || S.past || !RE_OPENS.test(S.str)) return; const has = S.M.some((x) => x.entryId === f.owner) || (K.selfWords[f.owner] && [...K.selfWords[f.owner]].some((w) => S.C.some((c) => !c.ent && c.c === w)) && S.near && S.near.has(f.owner)); if (!has) return;
      counts(S).forEach((x) => { if (x.ctr !== (d.ctr === '個' ? 'つ' : d.ctr) || x.nth) return; const aft = S.str.slice(x.e); if (x.n >= d.n) { if (/そろ|揃|集/.test(aft)) out('same', x.s, x.e); return; } if (/開かな|使えな|動かな|開けな|足り/.test(aft)) return; if (/^(?:の[^、。はがを]{1,8})?(?:だけで|のみで|で|さえあれば|あれば|で(?:も|は)?十分)/.test(aft)) { S.o = { id: f.owner, how: 'subj', sure: S.M.some((y) => y.entryId === f.owner) ? 1 : 0.6 }; out('bad', x.s, x.e); } });
    },
  });

  // ───── 組織 ─────
  const RE_BASE = /本部|拠点|本拠地?|根城|本店|本社|総本山|アジト|集まる|居を構え|本陣/;
  const baseFact = (pl) => ({
    kind: '拠点', key: 'base', gate: RE_BASE,
    judge(S, f, K, out) {
      if (S.unreal || S.past || /支部|支店|分室|出先|遠征|任務|訓練/.test(S.str) || !S.M.some((x) => x.entryId === f.owner)) return; const m = RE_BASE.exec(S.str);
      S.C.forEach((c, i) => { if (!c.ent || K.type(c.ent) !== 'place') return; const nx = S.str.slice(c.ce, c.ce + 12); if (!/^に(?:は|も)?(?:、)?(?:本部|拠点|本拠|根城|本店|本社|総本山|アジト|集まる|居を構え|本陣|あ[るり])/.test(nx) && !(/^(?:だ|である|に(?:あ|置))/.test(nx) && m.index < c.s)) return; S.o = { id: f.owner, how: 'subj', sure: 1 }; out(K.within(c.ent, pl) || K.within(pl, c.ent) ? 'same' : 'bad', c.s, c.ce); });
    },
  });
  const LEAD = '団長|隊長|部長|会長|代表|リーダー|頭領|首領|首長|総長|キャプテン|主将|ボス|盟主|指導者|社長|校長|院長|学長|総帥|族長|村長|町長|市長|当主|頭目|総裁|長';
  const leadFact = (who) => ({
    kind: '代表者', key: 'leader', gate: new RegExp(LEAD + '|率い'),
    judge(S, f, K, out) {
      if (S.unreal || S.past) return; const C = S.C; const P = (c) => c && c.ent && K.isPerson(c.ent);
      const tell = (id, s, e) => { S.o = { id: f.owner, how: 'pos', sure: 1 }; out(id === who ? 'same' : 'bad', s, e); };
      C.forEach((c, i) => {
        if (!c.ent && new RegExp(`^(?:${LEAD})$`).test(c.c)) { const p = C[i - 1]; if (!p || p.ent !== f.owner || p.brk || !/^の?$/.test(p.t)) return; const o = labelOf(S, c.s, c.ce, K); if (o && o.how !== 'carry') { const x = C.find((q) => q.ent === o.id); tell(o.id, Math.min(c.s, x ? x.s : c.s), Math.max(c.ce, x ? x.ce : c.ce)); } } else if (!c.ent && /[^ぁ-ん]長$/.test(c.c) && S.str.slice(c.s, c.ce) && K.byId[f.owner].name.endsWith(c.c.slice(0, -1)) && c.c.length > 2) { const o = labelOf(S, c.s, c.ce, K); if (o && o.how !== 'carry') tell(o.id, c.s, c.ce); }
        if (c.c === '率' && /^い/.test(c.t)) { const n = C[i + 1]; const p = C[i - 1]; if (p && P(p) && /^(?:が|の)/.test(p.p) && n && n.ent === f.owner) tell(p.ent, p.s, p.ce); else if (p && p.ent === f.owner && /^を/.test(p.p)) { if (P(n) && link(c)) tell(n.ent, n.s, n.ce); else { const q = C.slice(0, i).find((x) => P(x) && /^(?:は|が|も)/.test(x.p)); if (q && !/一部|小隊|隊を/.test(S.str)) tell(q.ent, q.s, q.ce); } } }
      });
    },
  });

  // ───── 生物 ─────
  const EATV = /くわえ|咥え|ついば|啄|[食喰]|むさぼ|貪|かじ|齧|平らげ|噛みちぎ|喰ら|啜|すす/;
  const FOODG = [['草', '草|若草|葉|木の実|果実|果物|苔|芽|花|野菜|穀物|麦|根'], ['肉', '肉|羊|獲物|家畜|牛|鹿|兎|人を|人間|魚|鳥|鼠|虫|血|旅人|馬|屍|死骸|トカゲ|とかげ|蜥蜴|蛙|カエル|かえる|蛇|ヘビ|ネズミ|ねずみ|ウサギ|うさぎ|リス']];
  const dietFact = (g) => ({
    kind: '食べもの', key: 'diet', gate: /食|喰|むさぼ|貪|かじ|齧|平らげ|襲って|襲い|くわえ|咥え|ついば|啄/,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return; const hit = (k, s, e) => { if (mine(S, s, f)) out(k === g ? 'same' : 'bad', s, e); };
      all(/肉食|草食|雑食/g, S.str).forEach((m) => { const k = m[0][0]; if (RE_NEGAFTER.test(S.str.slice(m.index + 2)) || k === '雑' && !mine(S, m.index, f)) return; if (k === '雑') out('bad', m.index, m.index + 2); else hit(k, m.index, m.index + 2); });
      verbs(S).forEach((h) => { if (!EATV.test(S.str.slice(h.s, h.e)) || h.cond || /食われ|喰われ|食べられ/.test(S.str.slice(h.s, h.e))) return; const o = h.objs.find((x) => /^(?:を|ばかり|しか|だけ|も)/.test(x.p) || /^は/.test(x.p) && !x.ent); if (!o) return; const w = o.w || o.c; const k = FOODG.find(([, r]) => new RegExp(`(?:${r})$`).test(w) || new RegExp(r).test(w)); if (!k) return; const s = S.C[o.i].s; if (/くわえ|咥え/.test(S.str.slice(h.s, h.e))) { if (k[0] === '肉' && g === '草' && !h.neg && !/子を|子ども|わが子|雛|幼/.test(S.str) && mine(S, h.vs, f)) out('maybe', s, h.e); return; } if (h.neg) { if (k[0] === g && mine(S, h.vs, f)) out(/一切|決して|まったく|絶対/.test(S.str) || !h.past ? 'bad' : 'maybe', s, h.e); return; } if (mine(S, h.vs, f)) out(k[0] === g ? 'same' : 'bad', s, h.e); });
      if (g === '草') all(/襲(?:って|い|う|った)/g, S.str).forEach((m) => { const v = /を$/.test(S.str.slice(0, m.index)); if (v && mine(S, m.index, f)) out('bad', m.index, m.index + m[0].length); });
    },
  });
  const DAYW = '朝になると|夜が明けると|昼間|真昼|昼(?!食|寝|飯)|日中|白昼|朝の光|日の光|陽の光|日なた|日向|太陽の下'; const NIGHTW = '夜(?!明|空)|夜中|深夜|闇|月明かり|日が(?:沈|暮)|日没|宵|真夜中';
  const ACTV = /動(?!かな)|出(?:る|て|た|没)|狩|歩|走|飛|食|襲|現れ|うろつ|目を光|日なたぼっこ|跳|活動|目を覚ま|目覚め|あさ|さまよ|吠|探し|探す|漁/; const RESTV = /眠|寝|休|じっと|こも|籠|動かな|出な|隠れ|潜/;
  const activeFact = (g) => ({
    kind: '活動する時間', key: 'active', gate: /昼|夜|日中|朝|闇|日[がな向の没]|陽|宵/,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return;
      all(/夜行性|昼行性/g, S.str).forEach((m) => { if (RE_NEGAFTER.test(S.str.slice(m.index + 3)) || !mine(S, m.index, f)) return; out(m[0][0] === g ? 'same' : 'bad', m.index, m.index + 3); });
      if (/夜行性|昼行性/.test(S.str) || !S.M.some((x) => x.entryId === f.owner)) return;
      // 節ごとに、時間の言葉と動きの言葉を組にする（「昼間しか動かない霧狼は、日が沈むと巣にこもる」）
      const only = new RegExp(`(${DAYW}|${NIGHTW})(?:に)?(?:しか|だけ|のみ)`).exec(S.str); if (only) { if (!mine(S, only.index, f)) return; const k = new RegExp(`^(?:${NIGHTW})`).test(only[1]) ? '夜' : '昼'; const act = ACTV.test(S.str.slice(only.index)) || /動かな|出な/.test(S.str.slice(only.index)); if (act) out(k === g ? 'same' : 'bad', only.index, only.index + only[0].length); return; }
      all(re(`(${DAYW})|(${NIGHTW})`), S.str).forEach((m) => { const k = m[1] ? '昼' : '夜'; const cl = S.str.slice(m.index + m[0].length).split(/。/)[0]; const rest = RESTV.test(cl); const act = ACTV.test(cl); if (!rest && !act) return; if (!S.C.some((c) => c.ent === f.owner && (/^(?:は|が|も)/.test(c.p) || /^の(?:群れ|大群|一群|一団|一匹|一頭|親子|影)(?:が|は|も)/.test(S.str.slice(c.ce))))) return; S.o = { id: f.owner, how: 'subj', sure: 1 }; const first = rest && act ? cl.search(RESTV) < cl.search(ACTV) : rest; const k2 = first ? (k === '昼' ? '夜' : '昼') : k; if (k2 === g) out('same', m.index, m.index + m[0].length); else if (!first || /いつも|必ず|毎/.test(S.str)) out(/(?:する|出る|動く|狩る|る)(?:。|$)/.test(S.str) ? 'bad' : 'maybe', m.index, m.index + m[0].length); });
    },
  });
  const RE_HERD = /(群れを(?:作ら|なさ|組ま)(?:な|ず)|群れな|群れず|単独(?:で|行動|生活|性)|一(?:頭|匹|羽)(?:だけ|きり)?で(?:暮ら|生き|狩|行動|現れ|飛|動)|(?:いつも|つねに|常に)(?:、)?(?:たった)?一(?:頭|匹|羽)(?:きり|だけ|ぼっち)|孤独(?:な|を好))|(群れ(?!を離|から(?:はぐ|離)|に(?:は)?加わらな)(?:で|が|は|を|の|となって|て(?:い|暮)|る)|群れをな|大群)/g;
  const herdFact = (g) => ({
    kind: '群れ', key: 'herd', gate: /群|単独|一[頭匹羽](?:だけ|きり|ぼっち|で)|孤独/,
    judge(S, f, K, out) {
      if (S.unreal || S.past || /群れ(?:から|を)(?:はぐ|離|追)|群れに加わらな/.test(S.str)) return;
      all(RE_HERD, S.str).forEach((m) => { const h = m[1] ? -1 : 1; if (!mine(S, m.index, f)) return; out(h === g ? 'same' : h < 0 && !/ない|ず|好|性|いる|生活|いつも|行動/.test(S.str) ? 'maybe' : 'bad', m.index, m.index + m[0].length); });
    },
  });
  const lifeFact = (d, word) => ({
    kind: '寿命', key: 'life', gate: /寿命|生き|命/,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return; const who = () => (word ? S.str.includes(word) && (S.o = { id: '', how: 'pos', sure: 1 }) : S.M.some((x) => x.entryId === f.owner) && (S.o = { id: f.owner, how: 'pos', sure: 1 })); if (!who()) return;
      if (word) { const k = S.str.indexOf(word); const r = S.str.slice(k + word.length); if (!/^(?:たち|族)?(?:の|は|も)[^。]{0,10}?(?:寿命|生き)/.test(r)) return; }
      spans(S).forEach((h) => { if (!/^年/.test(h.u)) return; const b = S.str.slice(Math.max(0, h.s - 14), h.s); const aft = S.str.slice(h.e); if (!/寿命/.test(b) && !/^(?:も|ほど|以上|近く|を超え|あまり|余り|くらい)?(?:の寿命|は?生き(?:る|ら)|の命|しか生き)/.test(aft)) return; out(near(h, d, 0.3) ? 'same' : 'bad', h.s, h.e); });
    },
  });
  const RE_WEAK = /弱点(?:は|が|も)?(?:、)?([^、。はが]{1,12}?)(?:だ|で|の|と|に|。|$|、)|([^、。はがをにで]{1,12}?)(?:が|こそ)(?:、)?(?:[^、。]{0,6}の)?(?:唯一の)?弱点|([^、。はがをにで]{1,10}?)に(?:は)?(?:めっぽう|とても|極端に)?弱い|([^、。はがをにで]{1,10}?)を(?:ひどく|何より)?(?:嫌|恐れ(?!な|ず)|怖が(?!ら))/g;
  const RE_BRAVE = /([^、。はがをにで]{1,10}?)(?:を(?:まったく|少しも|まるで)?(?:ものとも(?:し|せ)|恐れ(?:な|ず)|怖がら|苦にし?(?:な|ず))|に(?:は)?(?:強い|ひるま|平気|びくとも)|(?:は|が|も)(?:まったく|少しも)?(?:効か|通じ|きか))/g;
  const weakFact = (words) => ({
    kind: '弱点', key: 'weak', gate: /弱|嫌|恐れ|怖が|ものとも|苦に|効か|きか|通じ|強い|ひるま|平気|びくとも/,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return; const fit = (w) => words.some((x) => sameHead(x, w) || w.includes(x) || x.includes(w) || norm(x).slice(-1) === norm(w).slice(-1) && /[一-龠]/.test(norm(w).slice(-1)) && !/[力物者]$/.test(w)); const clean = (w) => w.replace(/^(?:その|この|あの|実は|意外にも|ただ)/, '').replace(/^.*(?:は|の)(?=[^のは]+$)/, '');
      all(RE_WEAK, S.str).forEach((m) => { const raw = m[1] || m[2] || m[3] || m[4]; const w = clean(raw); if (!/[一-龠ァ-ヴ]/.test(w) || /何|どこ|誰|これ|それ/.test(raw)) return; const s = m.index + m[0].indexOf(raw) + raw.length - w.length; if (!mine(S, s, f) && !(S.M.some((x) => x.entryId === f.owner))) return; S.o = S.o && S.o.id === f.owner ? S.o : { id: f.owner, how: 'pos', sure: 1 }; if (RE_NEGAFTER.test(S.str.slice(s + w.length))) { if (fit(w)) out('bad', s, s + w.length); return; } out(fit(w) ? 'same' : m[4] ? 'maybe' : 'bad', s, s + w.length); });
      all(RE_BRAVE, S.str).forEach((m) => { const w = clean(m[1]); if (!fit(w) || !mine(S, m.index + m[0].length - 1, f)) return; out('bad', m.index + m[1].length - w.length, m.index + m[0].length); });
    },
  });
  const HAB = [['森', '森|林|樹海|密林|ジャングル'], ['砂漠', '砂漠|砂丘'], ['山', '山|山脈|峰|高山|岩山|火山'], ['海', '海|海底|深海|沖|入り江'], ['川', '川|河|滝'], ['湖', '湖|池|沼|湿地'], ['洞窟', '洞窟|洞穴|地底|地下|迷宮'], ['草原', '草原|平原|野原|高原'], ['空', '空|雲の上'], ['街', '街|町|村|人里|都'], ['雪原', '雪原|氷原|氷河|北極']];
  const habOf = (w) => { const x = String(w || ''); let b = null; HAB.forEach(([k, l]) => l.split('|').forEach((y) => { if (x.endsWith(y) && (!b || y.length > b[1])) b = [k, y.length]; })); return b ? b[0] : null; };
  const RE_LIVE = /^(?:に|で)(?:は|も|だけ|のみ)?(?:、)?(?:[^、。]{0,4})?(?:棲|住|すむ|すん|生息|巣く|巣を|ひそ|潜|暮ら|群れ)/;
  const habFact = (d) => ({
    kind: 'すみか', key: 'habitat', gate: /棲|住|すむ|すん|生息|巣|ひそ|潜|暮ら/,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return;
      S.C.forEach((c, i) => { const rest = S.str.slice(c.ce); if (!RE_LIVE.test(rest)) return; const cl = c.ent ? habOf(K.name(c.ent)) || habOf(K.byId[c.ent].fields.kind) : habOf(c.c); if (!cl && !(c.ent && K.type(c.ent) === 'place')) return; const v = S.str.slice(c.ce).search(/棲|住|す[むん]|生息|巣|ひそ|潜|暮ら/) + c.ce; if (!mine(S, v, f)) return; const ok = (c.ent && d.places.some((p) => K.within(c.ent, p) || K.within(p, c.ent))) || (cl && d.cls.includes(cl)) || (!cl && !d.places.length); let s = c.s; if (i > 0 && link(S.C[i - 1]) && !S.C[i - 1].ent) s = S.C[i - 1].s; out(ok ? 'same' : 'bad', s, c.ce); });
    },
  });
  // ───── 世界の決まり ─────
  const RE_DENY = /^[^、。]{0,6}?(?:など|なんて|なんか|という(?:もの|の))?(?:は|が|も|の|を)?(?:、)?(?:もう|もはや|どこにも|この世に|一人も|ひとりも|ひとつも|一つも|決して|まったく)?(?:、)?(?:い(?:な|ま(?:せ|い))|な(?:い|か|く|し)|存在し(?:な|ま)|あり(?:ま|え)|ある(?:はず|わけ|もの)|滅び|禁じ|廃|使えな|絶え|知らな|見たことがな|聞いたことがな|要らな)/;
  const rule = (o) => Object.assign({ owner: '', name: '' }, o);
  /** 「奴隷はいない」「火薬・電気・機械はない」「給食はない」 */
  const noneFact = (w) => rule({
    kind: '世界の決まり', key: 'none:' + w, gate: new RegExp(esc(w)),
    judge(S, f, K, out) {
      all(re(esc(w)), S.str).forEach((m) => {
        const s = m.index; const e = s + m[0].length; const c = S.C[chunkAt(S.C, s)]; if (inEnt(S, s, e) || (w.length < 2 && c.c !== w)) return; const aft = S.str.slice(e);
        if (RE_DENY.test(aft) || /おとぎ話|伝説|作り話|迷信|嘘だ|あるまい|はずが?な|わけが?な/.test(aft)) { out('same', s, e); return; } if (S.unreal || S.past || RE_LIKE.test(aft)) return; if (/^(?:杖|本|指輪|鏡|鍵|剣)$/.test(w) && !/魔|呪|詠唱|術|唱え|光|火|炎|氷|雷|風を|なければ|ないと|なしで|いら|要ら|必要/.test(S.str + (S.after || ''))) return; out('bad', s, e);
      });
    },
  });
  /** 「ドワーフは百年前に滅びた」 */
  const goneFact = (w) => rule({
    kind: '世界の決まり', key: 'gone:' + w, gate: new RegExp(esc(w)),
    judge(S, f, K, out) {
      const i = S.str.indexOf(w); if (S.unreal || S.past || RE_LIKE.test(S.str.slice(i + w.length))) return; if (/滅|絶え|絶滅|遺跡|遺し|遺産|末裔|子孫|伝説|伝承|古代|血を(?:引|継)|血が|言い伝え|生き残り|像|墓|骨|残した|造った|作った|鍛えた|鍛え上げた|築いた|彫った|名残|物語|歌に|絵|語り|文字|紋章|もういな|いなくな|いない/.test(S.str)) { if (/滅|絶/.test(S.str)) out('same', i, i + w.length); return; }
      if (!/^(?:たち|族)?(?:の[^、。はがを]{1,8})?(?:たち)?(?:が|は|も|と|に|を)/.test(S.str.slice(i + w.length))) return; out('bad', i, i + w.length);
    },
  });
  const RE_GOD = /([一-龠ァ-ヴー]{1,8}(?:の)?(?:女神|神様|神|精霊|聖霊|仏|竜神))(?:さま|様)?(?:を|に)(?:、)?(?:[^、。]{0,6})?(?:あがめ|崇め|崇拝|信仰|信じ|祈|拝|奉|まつ|祀|ささげ)/g;
  const godFact = (g) => rule({
    kind: '宗教', key: 'god', gate: /神|精霊|仏/,
    judge(S, f, K, out) { if (S.unreal || S.past) return; all(RE_GOD, S.str).forEach((m) => { const e = m.index + m[1].length; const core = (w) => w.replace(/女神|神様|神|の/g, ''); const ok = core(m[1]).includes(core(g)) || core(g).includes(core(m[1])) && core(m[1]).length > 0 || !core(m[1]); out(ok ? 'same' : /人々|民|みな|皆|この国|この世界|国じゅう|国中|村人|町の者|誰も/.test(S.str) ? 'bad' : 'maybe', m.index, e); }); },
  });
  /** 「祈りは一日に三回」「一日二食」 */
  const RE_FREQ = re(`(一日|日|毎日|一年|年|一か月|一月|月|一週間|週)(?:に|、|は)?(?:、)?(${NUM})(度|回|食)`);
  const FOODW = /^(?:食|食事|飯|ごはん|御飯|めし)$/; const objSame = (a, b) => (FOODW.test(a) && FOODW.test(b)) || sameHead(a, b) || a.length > 1 && b.length > 1 && (a.includes(b) || b.includes(a));
  function freqs(S) {
    return memo(S, 'freq', () => all(RE_FREQ, S.str).map((m) => {
      const s = m.index + m[0].length - m[2].length - m[3].length; const e = m.index + m[0].length; const n = toNum(m[2]); let obj = m[3] === '食' ? '食事' : ''; const C = S.C; const i = chunkAt(C, s);
      if (!obj) { const hs = headsFrom(C, i).filter((x) => !x.ent); if (hs.length) obj = hs[hs.length - 1].c; } if (!obj) for (let k = chunkAt(C, m.index) - 1; k >= 0; k--) if (/^(?:は|を|が|も)/.test(C[k].p) && !C[k].ent && !isPerson(C[k])) { obj = C[k].c; break; } if (!obj) { const x = C[i + 1]; if (x && !x.ent && x.kind === 'n' && /^(?:を|の)/.test(x.p)) obj = x.c; else if (x && /^(?:食|祈|眠)$/.test(x.c)) obj = x.c; }
      return { per: perKey(m[1]).replace('毎日', '日').replace('週間', '週').replace('一週', '週'), n, obj, s, e };
    }).filter((x) => x.obj && Number.isFinite(x.n)));
  }
  const freqFact = (d) => rule({
    kind: '暮らし', key: `freq:${d.obj}`, gate: /[度回食]/,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return; let hit = false;
      freqs(S).forEach((h) => { if (h.per !== d.per || !objSame(h.obj, d.obj)) return; hit = true; out((d.lim === 'max' ? h.n <= d.n : d.lim === 'min' ? h.n >= d.n : h.n === d.n) ? 'same' : 'bad', h.s, h.e); });
      if (hit || !FOODW.test(d.obj) || d.per !== '日') return; const m = /三度の(?:食事|飯|めし)|日に三食|三食/.exec(S.str); if (m && d.n !== 3) out('bad', m.index, m.index + m[0].length); if (d.n <= 2) { const l = /昼食|昼飯|昼ごはん|昼ご飯|昼めし|お昼ご飯|ランチ/.exec(S.str); if (l && !RE_NEGAFTER.test(S.str.slice(l.index + l[0].length)) && !/^(?:は|が|も)?(?:とらな|食べな|な[いかく])/.test(S.str.slice(l.index + l[0].length))) out('maybe', l.index, l.index + l[0].length); }
    },
  });
  /** 「詠唱して発動する」「杖がなければ使えない」：無しで使っている */
  const SYNW = { 詠唱: '詠唱|呪文|呪言', 呪文: '呪文|詠唱' };
  const mustFact = (w) => rule({
    kind: '魔法', key: 'must:' + w, gate: new RegExp('無' + esc(w) + '|' + (SYNW[w] || esc(w))),
    judge(S, f, K, out) {
      const w2 = SYNW[w] || esc(w); const m = re(`無${esc(w)}|(?:${w2})(?:も|を|は|の(?:必要|言葉)(?:も|は)?)?(?:、)?(?:せず|しない|しなく|なし|抜き|なく|な(?:い|し)|省|唱えず|唱えない|唱えることなく|使わず|持たず|要らな|いらな)`, '').exec(S.str); if (!m) return;
      const aft = S.str.slice(m.index + m[0].length); if (/おとぎ話|はずが?な|わけが?な|できな|でき(?:は)?しな|不可能|無理|存在しな|などな|など、?(?:い|あ)|(?:魔法|術|魔術)(?:は|など|なんて|なんか)[^。]*(?:な|ありえ)|では(?:発動|使え)|発動しな|使えな|ただの人|無力|役に立た|役立たず|何もでき|なにもでき/.test(aft)) { out('same', m.index, m.index + m[0].length); return; } if (S.unreal || S.past) return; out('bad', m.index, m.index + m[0].length);
    },
  });
  // ───── 決まりの「だれ・いつ・どこ・どんなとき」 ─────
  // 「平民は魔法を使えない」「夜は城に入れない」「杖がなければ使えない」… 決まりには、あてはまる人・時・場所・場合がある。その外の文には、知らせない
  const SCOPED = /^(?:cannot|noenter|noact|custom|pol|do|ban|nobe|turn):|^nomagic$/; const TIMED = /^(?:able|trait|axis|row|herd)(?::|$)/;
  /** 「使えない人もいる」「昔は〜なれなかった」「〜とされてきたが」：決まりではない */
  const RE_NORULE = /(?:人|者|もの|土地|場所|国|町|村|地域|所|日|時|家|種族|例|こと|魔物|獣)(?:も|が|は)(?:、)?[^。、]{0,6}?(?:い[るた]|おり|あ[るっ]|多い|多く|少な|珍し|まれ|稀|増え|減)|^(?:昔|かつて|むかし|もとは|元は|古くは|当時|その昔|以前)[^。]*?(?:った|いた|した|んだ)。?$|、(?:今|いま|現在|近年|最近)(?:は|では)|と(?:信じられ|思われ|噂され|言い伝え)|という(?:噂|迷信|伝説|言い伝え|俗説)|とされて(?:きた|いた)|と言われて(?:きた|いた|いるが)/;
  const RE_SITE = /(?:中|外|上|下|内|奥|底|裏|表|そば|近く|前|場|場所|橋|寺|村|町|街|都|城|山|川|湖|海|森|谷|島|塔|家|店|門|駅|港|館|部屋|室|校|園|宿|里|国|土地|岸|道|通り|域|界|院|殿|堂|庭|船)$/;
  const OWNPLACE = /^(?:街|町|村|里|城|塔|森|島|山|谷|湖|川|海|国|都|館|寺|神殿|神社|学校|学院|校|建物|敷地|店|家|宿|船|洞窟|中|内)$/;
  const LAWLIKE = /掟|法$|法律|法令|戒律|決まり|規則|校則|作法|ルール|禁|令$|条約|憲法|習慣|風習|しきたり|慣習|礼儀|マナー/;
  const FOLK = /(?:人間|人|者|民|族|男子|女子|男性|女性|子ども|子供|弟子|使い|兵士|兵|騎士|貴族|奴隷|魔女|勇者|聖女|巫女|神官|僧侶|僧|王|王子|王女|姫|皇帝|皇后|生徒|学生|教師|先生|医者|職人|農夫|エルフ|ドワーフ|竜|龍|ドラゴン|悪魔|天使|妖精|精霊|魔物|魔獣|獣|鳥|幽霊|亡霊|吸血鬼|人魚|妖怪|鬼|神|霊|未成年|大人|老人|少年|少女|赤ん坊|男|女|子|客|吟遊詩人|人形|ロボット)$/;
  const GROUP = { 貴族: '貴族|王族|皇族|公爵|侯爵|伯爵|子爵|男爵|令嬢|令息|貴公子|王子|王女|皇子|皇女|姫|王太子|国王|女王|王妃|皇帝|皇后|領主', 王族: '王族|皇族|王子|王女|皇子|皇女|姫|王太子|国王|女王|王妃|皇帝|皇后', 平民: '平民|庶民|農民|農夫|農家|村人|村娘|町人|町娘|孤児', 魔法使い: '魔法使い|魔術師|魔術士|魔導士|魔導師|魔道士|魔女|魔法師|魔法士', 僧侶: '僧侶|僧|神官|司祭|修道士|巫女|尼', 生徒: '生徒|学生|高校生|中学生|小学生', 学生: '学生|生徒|高校生|中学生|大学生', 教師: '教師|先生|教官|教諭|教授' };
  const OTHERS = { 貴族: '平民|庶民|農民|農夫|農家|村人|村娘|町人|町娘|孤児|奴隷', 平民: '貴族|王族|公爵|侯爵|伯爵|子爵|男爵|令嬢|令息|王子|王女|皇子|皇女|国王|女王' };
  const WHENW = [['夜', '夜|晩|真夜中|月明かり|星空'], ['昼', '昼|日中|正午|午後'], ['朝', '朝|夜明け|明け方'], ['夕', '夕|黄昏|日暮れ'], ['春', '春'], ['夏', '夏|炎天'], ['秋', '秋'], ['冬', '冬|雪|吹雪|凍'], ['雨', '雨'], ['嵐', '嵐'], ['新月', '新月|月のない'], ['満月', '満月'], ['祭', '祭'], ['曜', '曜']];
  const animate = (c, K) => (c.ent ? K.isPerson(c.ent) || K.type(c.ent) === 'creature' : c.kind === 'n' && !!c.c && (isPerson(c) || FOLK.test(c.c.replace(/(?:々|たち|達|ら|ども)$/, '')) || !!CWD && CWD.locate(c.c, 0).some((x) => x.head && x.ks.some((k) => /^(?:生き物|獣|鳥)$/.test(k.k)))));
  const phraseAt = (S, k) => { let z = k; while (z > 0 && link(S.C[z - 1]) && !/。/.test(S.C[z - 1].brk || '')) z--; return S.str.slice(S.C[z].s, S.C[k].ce); };
  const RE_DEADW = /死んだ(?:人|者|人間|魂)|死者|死人|亡者|幽霊|亡霊|怨霊|死霊|地縛霊|(?:^|の)霊$/; const RE_LIVEW = /生きて?い?[るた](?:人|者|人間)|生者|生身の/;
  /** 「平民」「女」「死んだ人」「子ども」「誰」… を、照らし合わせられる形に */
  const whoOf = (S, c) => {
    if (c.ent) return { k: 'ent', w: c.c, ent: c.ent, i: c.i }; const w = phraseAt(S, c.i).replace(/^(?:すべて|全て|あらゆる|どんな|いかなる|この(?:世界|国|町|街|村|星))の?/, ''); const h = c.c + (/^ども/.test(c.t) && c.c === '子' ? 'ども' : ''); const mk = (k, v) => ({ k, w: h !== c.c && w.endsWith(c.c) ? w.slice(0, -c.c.length) + h : w, head: h, v, i: c.i });
    if (RE_LIVEW.test(w)) return mk('live'); if (RE_DEADW.test(w)) return mk('dead'); if (w.length > c.c.length) return mk('mod');
    return folkOf(h, mk) || mk('word');
  };
  /** 「女」「子ども」「誰」のように、言葉だけで分かる人たち */
  const folkOf = (h, mk) => {
    if (/^(?:女|女性|女子|女の人|婦人|おなご)(?:たち)?$/.test(h)) return mk('sex', '女'); if (/^(?:男|男性|男子|男の人|殿方)(?:たち)?$/.test(h)) return mk('sex', '男'); if (/^(?:子|子ども|子供|幼児|童)$/.test(h)) return mk('age', [0, 12]); if (/^未成年$/.test(h)) return mk('age', [0, 17]); if (/^大人$/.test(h)) return mk('age', [20, 999]); if (/^(?:老人|年寄り)$/.test(h)) return mk('age', [65, 999]); if (/^(?:人|ひと|誰|だれ|誰一人|人々|みんな|皆|者)$/.test(h)) return mk('all'); if (/^(?:人間|ヒト|人類)$/.test(h)) return mk('human'); return null;
  };
  /** 「貴族しか〜ない」の「貴族」。その人が入るか（true）、べつの仲間だと設定にあるか（false）、分からないか（null） */
  const inGroup = (id, w, ent, K) => {
    const mk = (k, v) => ({ k, w, head: w, v, i: -1 }); const q = ent ? { k: 'ent', w, ent } : folkOf(w, mk) || mk('word'); if (memberOf(id, q, K)) return true; if (q.k === 'sex') return K.gender[id] ? false : null; if (q.k === 'age') return K.age[id] ? false : null;
    return !!OTHERS[w] && OTHERS[w].split('|').some((x) => memberOf(id, { k: 'word', w: x, head: x }, K)) ? false : null;
  };
  /** 決まりの文から、だれ・いつ・どこ・どんなとき、を読む。skip … 「しか」「なければ」など、ほかの規則（できる人・いるもの・回数）が読む文 */
  const scopeOf = (S, K, own) => {
    const t = S.str; if (/生き返|蘇|よみがえ|甦/.test(t)) return null; const C = S.C; const L = verbs(S); const last = L[L.length - 1]; const at = last ? last.i : C.length; const q = { who: null, need: [], ban: [], at: new Set() }; const cond = (n, i) => { q.need.push(n); q.at.add(i); };
    if (!own && RE_NORULE.test(t) || /[てで]から(?:は|でないと)?、|[ただ](?:あと|後|とき|時|場合)(?:は|に|には)?、/.test(t)) { q.none = true; return q; }
    q.only = q.skip = /しか|以外|(?:だけ|のみ)(?=が|は|に|で|だ|の|、|。|$)|(?:なけれ|無けれ)ば|(?:なし|無し)(?:に|で)|な(?:くては|いと(?!き|こ))|二度と|(?:[一二三四五六七八九十0-9０-９]|何)+(?:度|回)/.test(t) || L.some((h) => h !== last && h.cond) || /(?:許可|断り|理由|用|資格|証|鍵|明かり|灯り)(?:も|が)?(?:なく|ない)/.test(t);
    const u = /([一-龠ァ-ヴー]{1,6})(?:も|が)?(?:なく|なしに|無しに|なしで|無しで)/.exec(t); if (u) q.ban.push(new RegExp(`${esc(u[1])}(?:も|が|は|を)?(?:、)?(?:なく|なし|ない|無|持たず|得ず|取らず|とらず|せず)${/許可|断り/.test(u[1]) ? '|無断|勝手に|黙って|断りもな|こっそり|忍び' : ''}`)); else if (/無断で|勝手に/.test(t)) q.ban.push(/無断|勝手に|黙って|断りもな|許可(?:も|が|を)?(?:なく|なし|ない|得ず|取らず)|こっそり|忍び/);
    const c = own ? null : C.find((x) => x.i <= at && x.kind === 'n' && (/^(?:ども|たち|ら)?(?:は|も|だけは)/.test(x.p || '') || /^(?:ども|たち|ら)?が/.test(x.p || '') && !L.some((h) => h !== last && h.i > x.i && (h.cond || /^[ぁ-ん]*[うくぐすつぬぶむる]と/.test(h.t))) || /^(?:ども|たち|ら)?には/.test(x.p || '') && (last && last.pot || /でき|見え|聞こえ|分から|わから|無理|不可能|許され|[えけげせてねべめれ]な/.test(t.slice(x.e)))) && animate(x, K)) || (own ? null : C.find((x) => x.i < at && x.kind === 'n' && /^は/.test(x.p || '') && !(!x.ent && WHENW.some((y) => (x.c || '').includes(y[0]))) && C.some((o) => o.i > x.i && o.i < at && o.kind === 'n' && (/^を/.test(o.p || '') || /^(?:に|へ)(?!は|も)/.test(o.p || '') && last && /^[入登上降乗渡越出通近行着帰戻住]/.test(last.v))) && !/^(?:これ|それ|ここ|そこ|こと|もの|物|今|昔)$|(?:日|時|とき|間|あいだ|中|うち|月|年|週|頃|ころ|時代|期間|前|後)$/.test(x.c || '')) || null);
    if (c) q.who = whoOf(S, c);
    const y = re(`(${NUM})(?:歳|才)(?:未満|以下|以上|より(?:上|下|若い|年上|年下)|を(?:過ぎ|超え))`, '').exec(t); if (y && !own) { const n = toNum(y[1]); q.who = { k: 'age', w: y[0], head: y[0], v: /未満|より(?:下|若い|年下)/.test(y[0]) ? [0, n - 1] : /以下/.test(y[0]) ? [0, n] : [n, 999], i: c ? c.i : -1 }; }
    if (/(?:まで|うち|間)(?:は|に)/.test(t) && L.some((h) => h !== last) || C.some((x) => x.i > 0 && x.i < at && /^(?:とき|時|あいだ|間|うち|最中|場合|際|限り|かぎり)$/.test(x.c || '') && C[x.i - 1].kind === 'v') || re(`(?:${NUM})(?:歳|才)(?:に|を)?(?:な(?:る|ら|っ)|まで)`, '').test(t) || /成人(?:する|し|前|まで)|(?:子ども|子供)の(?:ころ|頃|時|とき)|[うくぐすつぬぶむる]と(?:、|(?=[一-龠])(?![言思考]))|(?:なら(?:ば)?|たら|だら|[えけげせてねべめれ]ば)、/.test(t)) q.skip = true;
    C.forEach((x) => {
      if (x.kind !== 'n' || x === c || x.i > at || !x.c && !x.ent) return; const a = S.str.slice(x.ce, x.e); const tm = !x.ent && WHENW.find((y) => (y[0] === '曜' ? /曜日?$/.test(x.c) : new RegExp(`${y[0]}(?:日|日の日|方|間|時|期|り|の日)?$`).test(x.c)));
      if (tm && /^(?:は|に|には|の|だけ|で|では|、|$)/.test(a)) { cond({ r: new RegExp(tm[0] === '曜' ? esc(x.c.replace(/日$/, '')) : tm[1]) }, x.i); let k = x.i; while (k > 0 && link(C[k - 1]) && !C[k - 1].brk) { k--; q.at.add(k); if (C[k].c && !C[k].ent && !/^(?:この|その|あの|毎|ある)$/.test(C[k].c)) { const w = WHENW.find((z) => C[k].c === z[0]); q.need.push({ r: new RegExp(w ? w[1] : esc(C[k].c)), hard: true }); } } return; }
      { const z = /^(.+?)(?:中|期間|時代|以降|以後|以前|前|後|頃|ころ|どき|時)$/.exec(x.c || ''); if (z && /^(?:は|に|には|、)/.test(a) && !/^(?:午|食|以|直|最)$/.test(z[1])) { cond({ r: new RegExp(esc(z[1])) }, x.i); return; } }
      if ((/^で(?:は|も)(?!な)/.test(a) || !own && /^で(?![きすあし])/.test(a) && (x.ent ? K.type(x.ent) === 'place' : RE_SITE.test(x.c) || /^(?:一人|ひとり|独り|１人|1人)$/.test(x.c))) && !/^この/.test(phraseAt(S, x.i)) && !/^(?:世界|国|星|時代|物語|話|こと|もの)$/.test(x.c)) cond(x.ent ? { id: x.ent } : { r: new RegExp(/^(?:一人|ひとり|独り|１人|1人)$/.test(x.c) ? '一人|ひとり|独り|単身|１人|1人' : esc(x.c)) }, x.i);
      else if (/^(?:中|なか|内|外|前|上|下|そば|あいだ|間|うち|とき|時|日)$/.test(x.c) && /^(?:で|では|は|に|には)/.test(a)) { const y = C[x.i - 1]; if (y && y.kind === 'n' && link(y) === 'の' && WHENW.some((k) => y.c && y.c.includes(k[0]))) q.at.add(x.i); if (y && y.kind === 'n' && link(y) === 'の' && !WHENW.some((k) => y.c && y.c.includes(k[0]))) { q.at.add(y.i); cond(y.ent ? { id: y.ent } : { r: new RegExp(esc(y.c)) }, x.i); } }
    });
    return q;
  };
  const RACE2 = /竜|龍|妖精|天使|悪魔|魔族|魔物|獣人|[狼犬猫狐虎熊兎]人|エルフ|ドワーフ|人形|ロボット|機械|神|精霊|人魚|吸血鬼|妖怪|鬼|霊|幽霊|亡霊|ゾンビ|アンデッド|ゴブリン|オーク|スライム/;
  /** その人・その生き物が、決まりの「だれ」に入るか（はっきり入るときだけ true） */
  const memberOf = (id, q, K) => {
    const M = K.member = K.member || Object.create(null); const key = id + '|' + q.k + '|' + q.w + '|' + (q.ent || ''); if (key in M) return M[key]; const e = K.byId[id]; if (!e) return false; const F = e.fields || {}; const own = [F.role, F.race, F.humanRace, F.ethnic, F.nation, F.kind].concat((e.custom || []).filter((c) => c && /身分|種族|職業|仕事|階級|立場|肩書/.test(str(c.k))).map((c) => c.v)).map(str).filter(Boolean).join('。'); const back = [F.background, F.personality, e.notes].map(str).join('。');
    const dead = () => RE_DEADW.test(own.replace(/(?:幽霊|亡霊|死者|霊)(?=[がをにと])/g, '')) || /(?:^|[。、])(?:[^。、がはを]{0,14}?(?:で|に|して|前に?|歳で))?(?:すでに|とうに|もう)?死(?:んだ(?!ふり|と)|んでいる|んで(?:から)?[^。]{0,6}年)/.test(back); const age = K.age[id]; let r = false;
    if (q.k === 'ent') r = id === q.ent || K.type(q.ent) !== 'character' && (own + '。' + back).includes(K.name(q.ent)); else if (!K.isPerson(id)) r = q.k === 'word' && (own.includes(q.head) || K.names(id).some((n) => n.endsWith(q.head)));
    else if (q.k === 'sex') r = K.gender[id] === q.v; else if (q.k === 'dead') r = dead(); else if (q.k === 'live') r = !dead() && !RACE2.test(own.replace(/鬼(?!族|$|。)/g, '')); else if (q.k === 'age') r = !!age && age.min >= q.v[0] && age.max <= q.v[1]; else if (q.k === 'all') r = true; else if (q.k === 'human') r = !dead() && (str(F.race) ? /人間|ヒト|人類|ヒューマン|^人$/.test(str(F.race)) : !RACE2.test(own));
    else if (q.k === 'word') { const g = `(?<!元|前|もと|非|反)(?:${GROUP[q.head] || esc(q.head)})`; r = new RegExp(g).test(own) || new RegExp(`(?:^|[。、])[^。、がを]{0,6}?${g}(?:の(?:生まれ|出|家|娘|息子|子|血|[長次三四五末])|出身|育ち|。|、|$|だ|で)`).test(back); }
    return (M[key] = r);
  };
  const wordIn = (S, c, q) => { const w = phraseAt(S, c.i); if (q.k === 'live') return RE_LIVEW.test(w); if (q.k === 'dead') return RE_DEADW.test(w); if (q.k === 'sex') return new RegExp(`^(?:${q.v === '女' ? FEMALE : MALE})(?:たち)?$`).test(c.c); if (q.k === 'age') return q.v[0] === 0 && /^(?:子|子ども|子供|少年|少女|幼児|赤ん坊|童|未成年)$/.test(c.c) || q.v[0] >= 20 && /^(?:大人|老人)$/.test(c.c) && (q.v[0] < 60 || c.c === '老人'); if (q.k === 'all' || q.k === 'human') return isPerson(c) && !RACE2.test(c.c); return q.k === 'word' && (sameHead(c.c, q.head) || new RegExp(`^(?:${GROUP[q.head] || esc(q.head)})$`).test(c.c)); };
  /** 本文の文が、決まりのあてはまる人・時・場所の話か */
  const inScope = (S, f, s, K) => {
    const q = f.scope; const ban = /^ban:/.test(f.key); if (q.need.some((n) => (n.hard || !ban && !/^noact:/.test(f.key)) && (n.r ? !n.r.test(S.str) : !S.M.some((m) => m.entryId === n.id) && !S.near.has(n.id)))) return false; if (q.ban.length && !q.ban.some((r) => r.test(S.str))) return false; if (!q.who) return true;
    const C = S.C; let i = chunkAt(C, s); while (i < C.length - 1 && C[i].kind === 'n' && !C[i].x && !/。/.test(C[i].brk || '')) i++; const j = i; const z = C[j]; const nx = z && link(z) === 'rel' && C[j + 1]; if (nx && !nx.ent && animate(nx, K) && !C.slice(Math.max(0, j - 4), j).some((c) => /^が/.test(c.p || ''))) return wordIn(S, nx, q.who);
    const sb = C.filter((c) => c.i <= j && /^(?:ども)?(?:は|が|も)/.test(c.p || '') && (isSubj(c) || /^ども/.test(c.p))).pop(); if (sb && !sb.ent && !S.pron(sb.c) && animate(sb, K)) return wordIn(S, sb, q.who);
    const o = J.owner(S, j, { types: (id) => K.isPerson(id) || K.type(id) === 'creature', pred: true }); if (!o || o.other || o.how === 'carry' && o.sure < 0.5) return false; return memberOf(o.id, q.who, K);
  };

  /** 「死者を生き返らせることはできない」 */
  const RE_REVIVE = /生き返|蘇|よみがえ|甦|(?<!の)復活/;
  const cannotFact = (d) => rule({
    kind: '世界の決まり', key: `cannot:${d.obj}:${d.v}`, gate: d.revive ? RE_REVIVE : new RegExp(esc(d.obj.slice(-1))),
    judge(S, f, K, out) {
      if (d.revive) { all(re(RE_REVIVE.source), S.str).forEach((m) => { const c = S.C[chunkAt(S.C, m.index)]; const e = c.e; const w = S.str.slice(m.index, e + 6); if (/心地|気分|よう|思い|記憶|味|声が|光景|かの/.test(w) || !/死|亡|兵|者|人|骸|遺体|屍|術/.test(S.str.slice(0, m.index) + S.str.slice(e, e + 6))) return; if (/(?:ら|せ|え|れ)?(?:な[いかく]|ず|ぬ|ませ|こと(?:は|が|も)(?:でき|な))/.test(S.str.slice(m.index, e + 10)) || /はずが?な|わけが?な|できない|無理|禁/.test(S.str)) { out('same', m.index, e); return; } if (S.unreal || S.past) return; out('bad', m.index, e); }); return; }
      if (S.unreal || S.past || d.of && !S.str.includes(d.of)) return; verbs(S).forEach((h) => { if (!sameVerb(d.v, h.v) || h.cond || !h.objs.some((x) => (d.ent && x.ent ? x.ent === d.ent : objFit(d.obj, x.w || x.c) || sameHead(d.obj, x.c)))) return; out(h.neg ? 'same' : 'bad', h.s, h.e); });
    },
  });
  /** 「女は騎士になれない」 */
  const nobeFact = (w, t) => rule({ kind: '世界の決まり', key: 'nobe:' + w, gate: new RegExp(esc(w)), judge(S, f, K, out) { if (S.unreal || S.past) return; const m = new RegExp(`${esc(w)}(?:に|と)(?:、)?(?:な(?:った|り|って(?!は)|る(?!の|こと|には|ため|夢|前|まで|な))|選ばれ|任命され|叙され)`).exec(S.str); if (m && !/たい|たか|なれな|夢|ふり|変装/.test(S.str.slice(m.index))) out('bad', m.index, m.index + m[0].length); } });
  const termsFact = (n) => rule({ kind: '学期', key: 'terms', gate: /学期/, judge(S, f, K, out) { if (S.past) return; all(re(`(?:第)?(${NUM})学期`), S.str).forEach((m) => { const k = toNum(m[1]); if (/^制/.test(S.str.slice(m.index + m[0].length))) { out(k === n ? 'same' : 'bad', m.index, m.index + m[0].length); return; } out(k <= n ? 'same' : 'bad', m.index, m.index + m[0].length); }); } });

  // ───── お金 ─────
  function amounts(S, K) {
    if (!K.money.length) return [];
    return memo(S, 'money', () => {
      const out = []; const put = (u, n, s, e) => { if (Number.isFinite(n) && !out.some((x) => s < x.e && e > x.s)) out.push({ u, n, v: n * u.value, s, e }); }; const names = K.money.map((u) => esc(u.name)).join('|'); const un = (w) => K.money.find((u) => u.name === w);
      all(re(`(${names})(?:を|が|は|も|で|なら)?(?:、)?(?:たった|わずか|およそ|約|ほんの)?(${NUMS})(?:枚|つ|個|粒|束|本)?`), S.str).forEach((m) => put(un(m[1]), toNum(m[2]), m.index, m.index + m[0].length));
      all(re(`(${NUMS})(?:枚|つ|個|粒|束|本)?(?:もの)?(?:の)?(${names})`), S.str).forEach((m) => put(un(m[2]), toNum(m[1]), m.index, m.index + m[0].length)); return out.sort((a, b) => a.s - b.s);
    });
  }
  const moneyFact = () => rule({
    kind: 'お金の数え方', key: 'money', gate: null,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return; const a = amounts(S, K); if (a.length < 2) return; const x = a[0]; const y = a.find((z) => z.u !== x.u); if (!y || !/あた|当た|相当|同じ|等し|両替|替え|換え|かえて|交換|換算|価値|になる|つまり|すなわち|に化け/.test(S.str)) return;
      const ok = Math.abs(x.v - y.v) <= 0.02 * Math.max(x.v, y.v); const r = x.u.value > y.u.value ? [x.u, y.u] : [y.u, x.u]; out(ok ? 'same' : 'bad', y.s, y.e, `設定では、${r[0].name}1枚は${r[1].name}${(r[0].value / r[1].value).toLocaleString('ja-JP')}枚ぶんです`);
    },
  });
  const PSYN = { 宿: /一晩|一泊|素泊まり|部屋代/, 宿屋: /一晩|一泊|素泊まり|部屋代/, 宿代: /一晩|一泊|素泊まり|部屋代/ };
  const priceFact = (p) => rule({
    kind: '値段', key: 'price:' + p.item, gate: new RegExp(esc(p.item) + (PSYN[p.item] ? '|' + PSYN[p.item].source : '')),
    judge(S, f, K, out) {
      if (S.unreal || S.past || /名剣|魔剣|聖剣|宝剣|名馬|駿馬|高級|上等|極上|特別|安物|中古|古びた|値上|値下|高騰|ぼった|ふっかけ|高すぎ|安すぎ|値切|まけて|法外|相場|代わり|釣り|おつり|前金|手付/.test(S.str)) return; const a = amounts(S, K); if (!a.length || !(/買|払|値|代|する|売|[枚両文]だ|でし|です|だった|求め|一[つ泊振頭杯枚晩本個包袋瓶日回]|なら|だ(?:よ|ね|ぜ|。|$)|給|稼|受け取|もら[っい]/.test(S.str) || re(`${esc(p.item)}(?:は|が|も)`, '').test(S.str))) return;
      const C = S.C; const at = /の/.test(p.item) ? S.str.indexOf(p.item) : -1; let i = at >= 0 ? chunkAt(C, at + p.item.length - 1) : C.findIndex((c) => c.ent ? K.names(c.ent).includes(p.item) : (c.c === p.item || c.c.startsWith(p.item) && /^(?:代|賃|料|屋の代)/.test(c.c.slice(p.item.length)) || c.c.length > p.item.length && c.c.endsWith(p.item) && p.item.length > 1 || c.c.startsWith(p.item) && /^[一二三四五六七八九十0-9]/.test(c.c.slice(p.item.length)))); if (i < 0 && PSYN[p.item]) { const y = PSYN[p.item].exec(S.str); if (y) i = chunkAt(C, y.index); } if (i < 0) return;
      let q = 1; const m = re(`(${NUMS})(?:つ|個|斤|本|振り|頭|泊|晩|杯|包み?|袋|瓶|缶|箱|皿|椀|丁|樽|羽|通|輪|株|膳|切れ|冊|着|足|匹|日分|日|回|枚(?!の?(?:金|銀|銅)))`, '').exec(S.str.slice(C[i].s, a[0].s).replace(new RegExp(p.item), '')); if (m) q = toNum(m[1]) || 1; const x = a[0]; const k = x.v / q / p.v; if (Math.abs(C[i].s - x.s) > 24) return; out(k > 3 || k < 1 / 3 ? 'bad' : k > 1.45 || k < 0.69 ? 'maybe' : 'same', x.s, x.e);
    },
  });

  // ───── 暦と空・星のようす ─────
  const isEnd = (s) => /^(?:だ|で(?:ある|、|あ|す|は)|しか|ある|です|から|。|$|の(?:世界|星|国)|と(?:決|定)|に(?:分|区)|が|になる)/.test(s);
  const numFact = (key, kind, r, n, more) => rule({ kind, key, gate: more && more.gate, judge(S, f, K, out) { if (S.unreal || S.past || /地球|日本|元の世界|故郷|向こうの世界|ふるさと/.test(S.str) && K.other) return; all(r, S.str).forEach((m) => { const v = toNum(m[1]); const s = m.index + m[0].indexOf(m[1]); const e = m.index + m[0].length; if (!Number.isFinite(v) || !isEnd(S.str.slice(e))) return; out(v === n ? 'same' : 'bad', s, e); }); } });
  const RE_MON = re(`一年(?:は|が|を|には|に)?(?:、)?(${NUM})(?:つ)?の?(?:月|か月|ヶ月|カ月|ヵ月)(?!目|前|後)`); const RE_HRS = re(`一日(?:は|が|には)?(?:、)?(${NUM})時間`); const RE_YDS = re(`一年(?:は|が|には)?(?:、)?(${NUM})日`);
  const bellFact = (n, w) => rule({ kind: '時の数え方', key: 'bell', gate: new RegExp(w), judge(S, f, K, out) { if (S.unreal || S.past) return; all(re(`(${NUM})(?:つ)?の${w}`), S.str).forEach((m) => { const v = toNum(m[1]); const whole = /一日(?:は|を|に)?(?:、)?$/.test(S.str.slice(0, m.index)); if (whole) out(v === n ? 'same' : 'bad', m.index, m.index + m[0].length); else if (v > n) out('bad', m.index, m.index + m[0].length); }); } });
  const RE_MOONN = re(`(${NUMS})(?:つ)?(?:きり|だけ)?の(?:[^、。はがを月]{0,5})?月(?![日間末初曜前後])|(?<![一-龠0-9０-９])月(?:が|は|も)(?:、)?(?:たった|ただ)?(${NUMS})(?:つ)?(?!月|日|年)`); const RE_SUNN = re(`(${NUMS})(?:つ)?(?:きり|だけ)?の(?:[^、。はがを]{0,5})?(?:太陽|日輪)|(?:太陽|日輪)(?:が|は|も)(?:、)?(?:たった|ただ)?(${NUMS})(?:つ)?`);
  const RE_MOONSKY = /(?<![一-龠0-9０-９ヶか])月(?:が|は|も)[^。]{0,12}?(?:昇|のぼ|出|浮|沈|輝|照|光|見え|隠れ|欠け|満ち)|月明かり|月光|満月|三日月|半月(?!後|前|も|が|ほど|間|に)|上弦|下弦|月夜|月の光|朧月|おぼろ月/g;
  const skyFact = (what, n) => rule({
    kind: what === '月' ? '月の数' : '太陽の数', key: 'sky:' + what, gate: what === '月' ? /月/ : /太陽|日輪/,
    judge(S, f, K, out) {
      if (S.unreal || S.past || /地球(?:の|から)|元の世界|故郷の|映像|写真|映画|絵に/.test(S.str)) return; let said = false;
      all(what === '月' ? RE_MOONN : RE_SUNN, S.str).forEach((m) => { const v = toNum(m[1] || m[2]); if (!Number.isFinite(v) || v > 20 || /[第\d]$/.test(S.str.slice(0, m.index)) || (what === '月' && !/つ|の[^一二三四五六七八九十]*月$/.test(m[0]))) return; if (what === '月' && /^[一二三四五六七八九十0-9０-９]+の月$/.test(m[0]) && !/夜|空|昇|浮|沈|照|光|見上げ|並/.test(S.str)) return; said = true; const aft = S.str.slice(m.index + m[0].length); const part = v < n && !/だけ|きり|しか/.test(m[0] + aft.slice(0, 4)) && !/^(?:だ|。|である|の世界)/.test(aft) && !/ひとつだけ|一つだけ/.test(S.str); out(v === n ? 'same' : part && m[2] ? 'maybe' : part && v < n ? 'maybe' : 'bad', m.index, m.index + m[0].length); });
      if (what === '月' && n === 0 && !said) all(RE_MOONSKY, S.str).forEach((m) => { if (/^[^。]{0,8}(?:な[いかく]|ませ)/.test(S.str.slice(m.index + 1)) && /月(?:が|は|も)[^。]{0,8}な[いかく]/.test(S.str)) { out('same', m.index, m.index + m[0].length); return; } out('bad', m.index, m.index + m[0].length); });
    },
  });
  const sunColorFact = (word, g) => rule({
    kind: '太陽の色', key: 'suncolor', gate: /太陽|日輪/,
    judge(S, f, K, out) { if (S.unreal || S.past) return; colors(S).forEach((h) => { if (!h.heads.length || !/^(?:太陽|日輪)$/.test(h.heads[0]) || RE_TINT.test(S.str)) return; if (colorFit(h.g, g)) { out('same', h.s, h.e); return; } const warm = /^[赤橙黄金紅朱]/.test(h.w); if (/^白|^黄|^金/.test(word) && warm) return; out('bad', h.s, h.first ? h.first.ce : h.e); }); },
  });
  const frac = (S, r) => { const m = r.exec(S.str); return m; };
  const gravFact = (g) => rule({
    kind: '重力', key: 'gravity', gate: /重力|引力|体の重さ|体重/,
    judge(S, f, K, out) {
      if (S.unreal || S.past || !/地球|元の世界|故郷|ふるさと|[倍半割]/.test(S.str)) return; const s0 = S.str; let v = null; let m = frac(S, re(`(${NUM})分の(${NUM})`, '')); let s; let e;
      if (m) { v = toNum(m[2]) / toNum(m[1]); } else if ((m = frac(S, re(`(${NUM})(?:・|[.．])?(${NUM})?倍(半)?`, '')))) v = toNum(m[1]) + (m[2] ? toNum(m[2]) / 10 : 0) + (m[3] ? 0.5 : 0); else if ((m = /半分(以下)?/.exec(s0))) v = m[1] ? null : 0.5; else if ((m = frac(S, re(`(${NUM})割`, '')))) v = toNum(m[1]) / 10; if (v == null || !m) return; s = m.index; e = s + m[0].length; out(v >= g * 0.78 && v <= g * 1.28 ? 'same' : 'bad', s, e);
    },
  });
  const tempFact = (t, calm) => rule({
    kind: '気温', key: 'temp', gate: /度/,
    judge(S, f, K, out) { if (S.unreal || S.past || /室内|部屋|船内|基地の中|湯|熱が|体温|風呂|炉|オーブン|鍋|角度|地球/.test(S.str) || !/気温|温度|外|暑|寒|冷え|地表/.test(S.str)) return; all(re(`(氷点下|零下|マイナス|[−－-])?(${NUM})度(?!目|も(?:繰|試|見|会))`), S.str).forEach((m) => { let v = toNum(m[2]); if (m[1]) v = -v; const d = Math.abs(v - t); const lim = calm ? 35 : 55; out(d >= lim ? 'bad' : 'same', m.index, m.index + m[0].length); }); },
  });
  const noSeasonFact = () => rule({
    kind: '季節', key: 'season', gate: /[春夏秋冬]/,
    judge(S, f, K, out) { if (S.unreal || S.past || /地球|故郷|元の世界|ふるさと|映像|映画|本で|季節(?:が|は)な/.test(S.str)) return; all(/(?<![一-龠])[春夏秋冬](?:が|は|も)(?:来|訪|終|始|過|近|巡|めぐ|や)|(?<![一-龠])[春夏秋冬](?:に(?:なる|なっ|なれ|は)|の(?:初め|はじめ|終わり|日|朝|夜|風|花|空|陽|訪れ)|めいて|らしい)|(?:初|真|晩)[春夏秋冬](?![一-龠])/g, S.str).forEach((m) => { if (/^[^。]{0,6}(?:来な|訪れな)/.test(S.str.slice(m.index))) { out('same', m.index, m.index + m[0].length); return; } out('bad', m.index, m.index + m[0].length); }); },
  });
  const noWaterFact = () => rule({
    kind: '水', key: 'water', gate: /海|川|湖|雨|雪|波|池|滝|泉/,
    judge(S, f, K, out) {
      if (S.unreal || S.past || /地球|故郷|元の世界|ふるさと|映像|映画|写真|本で|絵|砂の(?:海|川|波)|見たことがな|知らな|ような|ように|みたい|見たい|かつて/.test(S.str)) return;
      all(/(?<![一-龠ァ-ヴ])(?:海|川|湖|池|滝|泉)(?:が|は|の(?:水|音|向こう|ほとり|そば)|に(?:入|落|飛|浮|出|沿)|を(?:渡|見|泳)|で(?:泳|釣))|(?:小|大|長)?(?<![一-龠])雨(?:が|は|だ|に(?:濡|打)|の(?:中|日|音)|音|上がり|脚|粒)|(?:小|大|長)雨|(?<![一-龠])雪(?:が(?:降|積)|に(?:覆|埋))|波(?:が(?:打|寄|立)|打ち際|の音)/g, S.str).forEach((m) => { const aft = S.str.slice(m.index + 1); if (/^[^。]{0,8}?(?:な(?:い|かっ|く)|ありませ|降らな|存在しな|枯れ|干上が)/.test(aft)) { out('same', m.index, m.index + m[0].length); return; } out('bad', m.index, m.index + m[0].length); });
    },
  });
  const airFact = (why) => rule({
    kind: '空気', key: 'air', gate: /ヘルメット|マスク|宇宙服|防護服|空気|息|呼吸/,
    judge(S, f, K, out) {
      if (S.unreal || S.past || /地球|故郷|元の世界/.test(S.str)) return; const inside = /基地に|基地の中|戻[っりる]|帰[っりる]|船内|船に|部屋|室内|エアロック|気密|ドーム|車内|酸素を確か/.test(S.str); if (inside) return; const outside = /外(?:の|で|に|へ|は|気)|地上|砂の上|岩|空の下|風/.test(S.str);
      all(/(?:ヘルメット|マスク|宇宙服|防護服)(?:を|も)(?:、)?(?:[^、。]{0,4})?(?:脱|外し|外す|はず|取っ|取り去|投げ捨)/g, S.str).forEach((m) => { if (/(?:な[いかく]|ず|ません)/.test(S.str.slice(m.index + m[0].length, m.index + m[0].length + 5))) return; out(outside ? 'bad' : 'maybe', m.index, m.index + m[0].length); });
      all(/外の空気を[^。]{0,10}?吸|深呼吸|大きく息を吸/g, S.str).forEach((m) => { if (!outside || /ヘルメット(?:の中|越し)|マスク(?:の中|越し)|酸素/.test(S.str)) return; out('bad', m.index, m.index + m[0].length); });
    },
  });
  // ───── 年表 ─────
  const ACT = {
    生: '生まれ(?!変|つき|持)|誕生(?!日)|産声', 死: '死[ぬんにな]|亡くな|亡くし|息を引き取|息絶え|命を落と|逝[っくき]|殺され|帰らぬ人|戦死|病死|死去|討たれ|最期を', 会: '出会|知り合|出逢|初めて会|巡り会|めぐり会', 始: '始ま|始め|開戦|勃発|幕を開け|開始', 終: '終わ|終結|終戦|幕を閉じ|決着|終え', 建: '建国|建てられ|築かれ|創立|設立|開校|結成|創設|創業|開業|開店|店開き|店を(?:開い|構え|出し)|オープン|開い(?:て(?=から|、?(?:今年|もう|かれこれ|早くも|まだ|すでに))|た(?=とき|頃|ころ|日|当時))|でき(?:た|る(?=前|より|まで|ころ|頃|とき|以前)|て(?=から|まだ|間もな|すぐ|、?(?:やっと|ようやく|わずか|たった)))', 滅: '滅び|滅亡|崩壊|滅ん|陥落|滅ぼ',
    勝: '勝[っちつ]|勝利|優勝|打ち破|倒[しすせ]|討[ちっつ]|撃破|制し(?!た?服)|金賞|入賞|受賞|一位に|代表に選', 負: '敗[れ北]|負け|敗退|惜敗', 入: '入学|入団|入社|入部|入隊|入[っるり](?!口)|踏み入|加わ|仲間にな', 出: '卒業|退学|退団|辞め|去[っりる]|出て行|旅立|出発|発[っつ]|(?<=を)出[てたる]', 転校: '転校|引っ越し?て?|越してき|移り住', 帰: '帰[っりる]|戻[っりる]|帰還|帰郷|帰国', 召: '召喚|呼び出され|転移|飛ばされ|(?:この|こちらの|異)世界(?:へ|に)(?:[^、。]{0,4}?)(?:来[たるて]|やって(?:来|き)|落ち|迷い込)', 転: '転生|生まれ変わ[っりる]|(?:この|こちらの|異)世界(?:へ|に)(?:[^、。]{0,4}?)(?:来[たるて]|やって(?:来|き)|落ち|迷い込|生まれ)', 着: '着任|赴任|配属|就任|即位|到着|着[いくき]|(?:来|やって来|やってく|訪れ)る(?=前|より|まで)|来(?:た(?=日|翌|次の|晩|あと|後)|て(?=から|、もう))|訪れ(?:た(?=日|翌|次の|晩)|て(?=から))', 埋: '埋ま|埋も|うずも|飲み込|呑み込', 燃: '燃え|焼け|大火|火事|炎上|焼失|火災|焼きつく|焼き尽く|焼き払', 結: '結婚|結ばれ|婚礼|祝言|嫁[いぐ]|式を挙げ', 別: '別れ|離婚|離れ離れ', 見: '見つか|見つけ|発見', 現: '現れ|姿を見せ|姿を現', 襲: '襲[っいうわ]|襲来|攻め|侵攻|侵略', 消: '消え|失踪|行方不明|いなくな', 封: '封印|封じ',
  };
  const ACTRE = {}; Object.keys(ACT).forEach((k) => { ACTRE[k] = new RegExp(ACT[k]); }); const OPPO = { 勝: '負', 負: '勝' };
  const HAPPEN = /起き|起こ|あっ|来[たるて]|発生|襲[っいう]|訪れ|勃発|開かれ|行われ|見舞/;
  const EVGEN = /^(?:日|年|月|時|朝|夜|昼|事|者|人|中|前|後|次|初|最後|最初|秋|春|夏|冬|王国|国|世界|村|町|街|都|時代|当日|戦い|こと|一|二|三|話)$/;
  const YEARLY = /祭|大会|式$|試合|誕生日|運動会|修学旅行|合宿|試験|テスト|クリスマス|正月|花見|収穫|市$|コンクール|発表会|休み|記念日|総会/;
  const Y0 = 5000; const YEARWORD = { 今年: 0, 本年: 0, 去年: -1, 昨年: -1, 一昨年: -2, おととし: -2, 来年: 1, 再来年: 2 }; const DAYWORD = { 今日: 0, 本日: 0, 昨日: -1, 一昨日: -2, 明日: 1, 明後日: 2 };
  const RE_AGO = new RegExp(`^(?:今から|いまから|今より)?(?:約|およそ)?(${NUM}|数)(年|か月|ヶ月|カ月|ヵ月|週間|日)(?:ほど|くらい)?(前|後|あと|のち)(?:の)?(.*)$`); const RE_NTH = new RegExp(`^(?:[^0-9０-９一二三四五六七八九十]{0,8})(${NUM})(日|週)目`);
  /** 「3年前 霜月」「今年 睦月」「10日目」のように、暦の年のない時期。「今」や「1日目」から数える（era で、暦の年のある出来事と混ざらないようにする） */
  function relTime(s, K) {
    const YD = K.yearDays; const MD = K.monthDays; const rest = (r) => { const q = WR.parseWhen('1年 ' + r, K.months) || { m: 0, d: 0 }; const sea = /([春夏秋冬])(?![一-龠])/.exec(r); const word = !!q.m && !!sea && !/\d\s*月|[一二三四五六七八九十]月/.test(r) && !K.months.some((x) => r.includes(x)); return { m: q.m, d: q.d, sea: word ? sea[1] : null }; };
    const year = (n, r) => { const q = rest(r); return { t: (Y0 + n) * YD + (q.m ? (q.m - 1) * MD : 0) + (q.d ? q.d - 1 : 0), w: q.d ? 1 : q.m ? (q.sea ? 3 * MD : MD) : YD, y: Y0 + n, m: q.m, d: q.d, sea: q.sea, era: '〈年〉', rel: 'y' }; };
    const yw = Object.keys(YEARWORD).find((w) => s.startsWith(w)); if (yw) return year(YEARWORD[yw], s.slice(yw.length)); const dw = Object.keys(DAYWORD).find((w) => s.startsWith(w)); if (dw) return { t: DAYWORD[dw], w: 1, y: 0, m: 0, d: 0, era: '〈日〉', rel: 'd' };
    const a = RE_AGO.exec(s); if (a && a[3] === '前') { const n = a[1] === '数' ? 4 : toNum(a[1]); if (!(n > 0)) return null; if (a[2] === '年') return Object.assign(year(-n, a[4]), a[1] === '数' ? { t: (Y0 - 9) * YD, w: 8 * YD, rough: true } : {}); const u = a[2] === '日' ? 1 : a[2] === '週間' ? 7 : MD; return { t: -n * u - (u > 1 ? u / 2 : 0), w: u, y: 0, m: 0, d: 0, era: '〈日〉', rel: 'd' }; }
    const q = RE_NTH.exec(s); if (q && !/年|月/.test(s.slice(0, q[0].length))) { const n = toNum(q[1]); if (n > 0) return q[2] === '日' ? { t: n - 1, w: 1, n, y: 0, m: 0, d: 0, era: '〈日目〉', rel: 'n' } : { t: (n - 1) * 7, w: 7, y: 0, m: 0, d: 0, era: '〈日目〉', rel: 'n' }; } return null;
  }
  const PLACEW = /(?:橋|川|河|山|寺|神社|社|宮|坂|町|村|街|都|駅|港|湖|海|浜|岸|森|林|里|城|塔|鳥居|屋敷|館|家|学校|校舎|教室|教会|神殿|広場|通り|峠|谷|丘|原|島|洞窟|遺跡|門|庭|畑|店|宿|酒場|部屋|病院|公園|屋上|倉庫|工場|船|基地|砦|関所|市場|墓地|墓|井戸|池|沼|滝|岩|崖|牢|地下|祠|境内|石段|階段|廊下|玄関|台所|路地|裏通り|長屋|橋)$/; const POSW = /^(?:上|下|中|前|奥|底|そば|側|脇|裏|端|縁|ほとり|たもと|袂|中央|真ん中|手前|隅|頂|頂上|麓|ふもと|入口|入り口)$/;
  /** 「鳥居の下（で）」「永代橋の上（だった）」：場所を言う言葉のかたまり。i … かたまりの最後の言葉 */
  function placeAt(S, i) { let z = i; while (z > 0 && link(S.C[z - 1]) === 'の' && !S.C[z - 1].brk) z--; const parts = S.C.slice(z, i + 1); const w = parts.map((c) => c.c || c.t.replace(/[のはがをにで].*$/, '')); const at = w.findIndex((x, k) => PLACEW.test(x) || (parts[k].ent && k < w.length)); if (at < 0 && !(w.length > 1 && POSW.test(w[w.length - 1]))) return null; const k = at < 0 ? 0 : at; if (POSW.test(w[k]) || !w[k]) return null; return { word: w[k], ent: parts[k].ent || null, whole: S.str.slice(S.C[z].s, S.C[i].ce), s: S.C[z].s, e: S.C[i].ce }; }
  /** 年表の出来事を読む（時期・言葉・人・場所） */
  function events(p, K) {
    const out = []; const last = {}; const rows = p.timelineRows || []; const YD = K.yearDays; const MD = K.monthDays;
    (p.timeline || []).forEach((it, i) => {
      if (!it || !str(it.title)) return; const row = Math.max(0, rows.findIndex((r) => r && r.id === it.row)); const pace = rows[row] && rows[row].pace ? 'p' + row : ''; const w = WR.parseWhen(it.when, K.months); const s = str(it.when).replace(/[\s　]+/g, ''); let time = null; const prev = last[row];
      const rel = new RegExp(`^(?:その|それから|あれから|同じ年の|それより)?(?:の)?(?:(${NUM}|数|半)(日|週間|か月|ヶ月|カ月|ヵ月|年)(?:後|あと|のち)|(翌日|翌朝|次の日|翌週|翌月|翌年|次の年|同じ日|同日|直後|その夜))`).exec(s);
      const rt = relTime(s, K); if (rt) time = rt; else if (w && !/[年月日](?:後|前)/.test(s)) { const sea = /([春夏秋冬])(?![一-龠])/.exec(s); const word = !/\d\s*月|[一二三四五六七八九十]月/.test(s) && sea && !K.months.some((x) => s.includes(x)); time = { t: w.y * YD + (w.m ? (w.m - 1) * MD : 0) + (w.d ? w.d - 1 : 0), w: w.d ? 1 : w.m ? (word ? 3 * MD : MD) : YD, y: w.y, m: w.m, d: w.d, era: w.era, sea: word ? sea[1] : null }; } else if (rel && prev) {
        const u = rel[2]; const n = rel[1] === '数' ? 4 : rel[1] === '半' ? 0.5 : toNum(rel[1]); const day = rel[3] ? { 翌日: 1, 翌朝: 1, 次の日: 1, 翌週: 7, 翌月: MD, 翌年: YD, 次の年: YD }[rel[3]] || 0 : n * (u === '日' ? 1 : u === '週間' ? 7 : u === '年' ? YD : MD);
        const t = prev.t + day; time = { t, w: Math.max(prev.w, 1), after: day, base: prev.i, y: Math.floor(t / YD), m: prev.m ? Math.floor((t % YD) / MD) + 1 : 0, d: 0, era: prev.era, rel: prev.rel, rough: true };
      }
      if (time) { time.i = i; last[row] = time; } const S = sentence(str(it.title), 0, Con.findMentions(str(it.title), K.index)); const ents = []; let nouns = []; let act = null; let actWord = '';
      S.C.forEach((c) => { if (c.ent) { if (!ents.includes(c.ent)) ents.push(c.ent); } else if (c.c && c.kind === 'n' && !EVGEN.test(c.c)) nouns.push(c.c); }); const tail = S.C.slice(-3).map((c) => S.str.slice(c.s, c.e)).join(''); const lastC = S.C[S.C.length - 1];
      for (const k in ACT) { const m = ACTRE[k].exec(tail); if (m && !(k === '燃' && /大火|火事|火災/.test(m[0])) && !(lastC && lastC.kind === 'n' && !lastC.x && !lastC.t && !new RegExp(`^(?:${ACT[k]})$`).test(lastC.c))) { act = k; actWord = m[0]; } } nouns = nouns.filter((n) => !(act && ACTRE[act].test(n)));
      let at = null; S.C.forEach((c, i2) => { if (at || c.kind !== 'n' || !/^で(?:、)?$/.test(c.p) || c.ent && K.isPerson(c.ent)) return; const q = placeAt(S, i2); if (q) at = q; }); if (at && !at.ent && (act || nouns.length > 1 || ents.length)) nouns = nouns.filter((n) => !at.whole.includes(n));
      let verb = null; if (!act && lastC) { const v = lastC.kind === 'v' ? lastC : null; if (v && v.c && v.c.length <= 3 && !/^(?:行|言|見|為|成|有|無|出|入|付|取|持|分|知)$/.test(v.c)) verb = v.c === '来' ? '来[たるてま]|(?:やって|訪ねて|越して)き[たて]' : v.c === '訪' ? '訪(?=[ぁ-ん])|来[たるてま]|(?:やって|訪ねて)き[たて]|足を運|姿を見せ|門をたた' : v.c === '盗' ? '盗(?=[ぁ-ん])|奪(?=[わいっ])|持ち去' : esc(v.c) + '(?=[ぁ-ん])'; }
      if (!nouns.length && !ents.length && !act && S.str.length >= 3) nouns = [S.str];
      const d = new RegExp(`(${NUM})(日間|日|晩|夜|週間|か月|ヶ月|カ月|年間|年)(?:${NUM}晩)?(?:も|ほど|に)?(?:わた|燃え|続|かか|の?あいだ|間)`).exec(str(it.desc)); const dur = d ? toNum(d[1]) * (/^[日晩夜]/.test(d[2]) ? 1 : d[2] === '週間' ? 7 : /^年/.test(d[2]) ? YD : MD) : null;
      out.push({ i, title: str(it.title), when: str(it.when), time, row, lane: (time ? time.era : '') + '|' + pace, ents, nouns, act, verb, at, actWord, place: it.place && K.byId[it.place] ? it.place : null, dur, durText: d ? d[0].replace(/(?:わた|燃え|続|かか|の?あいだ|間)$/, '') : '', now: !!it.now, yearly: YEARLY.test(str(it.title)), desc: str(it.desc) });
    });
    return out;
  }
  /** 「最初の」「二通目の」：何番目か（書いてなければ 0） */
  const ordOf = (s) => { const m = new RegExp(`(${NUM})(?:通|度|回|人|番|つ|本|冊|枚|件|匹|個|番目の)目`).exec(s); if (m) return toNum(m[1]) || 0; if (/最初の|初めての|はじめての/.test(s)) return 1; return /最後の|次の(?!日|朝|年|月|週)|別の|新たな/.test(s) ? -1 : 0; };
  /** 文が、どの出来事のことを言っているか：[{ ev, s, e, act（動きの言葉の位置）, opp, p（出来事の名前のうしろの助詞）}] */
  function evHits(S, K) {
    return memo(S, 'ev', () => {
      let out = []; const has = (id) => S.M.some((m) => m.entryId === id) || (S.prons && S.prons.includes(id)) || (!!K.weakIn && K.weakIn(S, id)); const living = (id) => /^(?:character|creature)$/.test(K.type(id));
      const no = ordOf(S.str); K.events.forEach((ev) => {
        const n0 = ordOf(ev.title); if (no && no !== (n0 || 1)) return; const pos = []; let hit = 0; let uniq = false; ev.nouns.forEach((n) => { const p = S.str.indexOf(n); if (p >= 0) { hit++; pos.push([p, p + n.length]); if (K.evNoun[n] === 1 && !(ev.ents.length && S.M.some((q) => q.entryId && q.start - S.base <= p && q.end - S.base >= p + n.length))) uniq = true; } }); const eh = ev.ents.filter(has); let act = null; let opp = null;
        if (ev.act || ev.verb) { const wp = pos.map((x) => x[1]).concat(S.M.filter((m) => eh.includes(m.entryId)).map((m) => m.end - S.base)); let best = Infinity; all(re(ev.act ? ACT[ev.act] : ev.verb), S.str).forEach((m) => { const c = S.C[chunkAt(S.C, m.index)]; const far = wp.length ? Math.min(...wp.map((x) => (m.index >= x - 1 ? m.index - x : 40 + x - m.index))) : 0; if (act && far >= best) return; best = far; act = [m.index, Math.max(m.index + m[0].length, c && /^[^はがのをにでと、]*$/.test(c.t.slice(0, 3)) ? Math.min(c.e, m.index + 6) : 0), m.index + m[0].length]; }); if (OPPO[ev.act]) { const m = ACTRE[OPPO[ev.act]].exec(S.str); if (m) opp = [m.index, m.index + m[0].length]; } }
        let ok = false; const people = ev.ents.filter(living);
        if (!ev.act) ok = ev.nouns.length ? (hit === ev.nouns.length && (ev.nouns.length > 1 || uniq || K.evOnly[ev.nouns[0]] === ev.i)) || uniq : ev.ents.length > 0 && eh.length === ev.ents.length && ev.ents.length > 1; if (!ev.act && !ok && act && ev.verb) { ok = (ev.nouns.length ? hit === ev.nouns.length || people.length > 0 && eh.length === ev.ents.length : ev.ents.length > 0) && eh.length === ev.ents.length; if (ok && people.length === 1) { const o = ownerOf(S, act[0], { types: living }); ok = !!o && o.id === people[0]; } }
        if (!ev.act) { /* 決まりました */ } else if (ev.nouns.length) ok = hit > 0 && (act ? hit === ev.nouns.length || uniq || people.length > 0 && eh.length === ev.ents.length : uniq && hit === ev.nouns.length || opp && hit === ev.nouns.length) && (!people.length || eh.length > 0 || uniq);
        if (!ok && ev.act === '着' && act && !hit && ev.nouns.length && people.length === 1 && eh.includes(people[0]) && !/^(?:着任|赴任|配属|就任|即位)/.test(ev.actWord || '')) { const o = ownerOf(S, act[0], { types: living }); ok = !!o && o.id === people[0]; }
        if (ev.act && !ev.nouns.length && ev.ents.length) { ok = !!act && eh.length === ev.ents.length; if (ok && people.length === 1 && ev.act !== '襲') { const o = ownerOf(S, act[0], { types: living }); ok = !!o && o.id === people[0]; } else if (!ok && act && K.evAct[ev.act] === 1 && /^(?:召|転校|着)$/.test(ev.act) && !S.M.some((m) => m.entryId && K.isPerson(m.entryId) && !ev.ents.includes(m.entryId))) ok = true; }
        if (!ok) return; if (act) pos.push(act); if (!pos.length) S.M.forEach((m) => { if (ev.ents.includes(m.entryId)) pos.push([m.start - S.base, m.end - S.base]); }); const s = Math.min(...pos.map((x) => x[0])); const e = Math.max(...pos.map((x) => x[1])); const np = pos.filter((x) => x !== act).sort((a, b) => b[1] - a[1])[0]; const nc = np ? S.C[chunkAt(S.C, np[0])] : null;
        out.push({ ev, s, e, act, opp, uniq, p: nc && !act ? nc.t : '', nc, full: hit === ev.nouns.length && eh.length === ev.ents.length, score: hit * 2 + eh.length + (act ? 3 : 0) - (ev.nouns.length - hit) - (ev.act && !act ? 1.5 : 0) });
      });
      // 同じ言葉が、いくつもの出来事に出てくるときは、いちばん合うものだけ（「魔王戦争が終わった」は、終わりの出来事）
      out = out.filter((h) => !out.some((x) => x !== h && x.score > h.score && x.ev.nouns.some((n) => h.ev.nouns.includes(n))));
      (K.spans || []).forEach((x) => { const p = S.str.indexOf(x.noun); if (p < 0 || out.some((h) => h.ev === x.a || h.ev === x.b)) return; out.push({ ev: x.b, s: p, e: p + x.noun.length, act: null, opp: null, uniq: false, p: '', nc: S.C[chunkAt(S.C, p)], full: false, score: 0, ref: x }); }); return out;
    });
  }
  const RELW = { 一昨日: [-2, 1], おととい: [-2, 1], 昨日: [-1, 1], きのう: [-1, 1], 昨夜: [-1, 1], ゆうべ: [-1, 1], 昨晩: [-1, 1], 今日: [0, 1], きょう: [0, 1], 今朝: [0, 1], 今夜: [0, 1], 今晩: [0, 1], 明日: [1, 1], あした: [1, 1], 明後日: [2, 1], あさって: [2, 1], 先々週: [-14, 7], 先週: [-7, 7], 今週: [0, 7], 来週: [7, 7], 再来週: [14, 7], 先々月: [-2, 'm'], 先月: [-1, 'm'], 今月: [0, 'm'], 来月: [1, 'm'], 再来月: [2, 'm'], 一昨年: [-2, 'y'], おととし: [-2, 'y'], 去年: [-1, 'y'], 昨年: [-1, 'y'], 今年: [0, 'y'], 来年: [1, 'y'], 再来年: [2, 'y'] };
  const RE_RELW = re(`(${Object.keys(RELW).sort((a, b) => b.length - a.length).join('|')})`);
  /** 時の言葉が、その出来事のことを言っているか */
  function tied(S, x, h) {
    const ac = h.act; const inEv = (c) => (ac && c.s < ac[1] && c.e > ac[0]) || (c.s < h.e && c.e > h.s && h.nc === c); const verbs2 = (a, b) => S.C.filter((c) => c.s >= a && c.s < b && (c.kind === 'v' || (c.x && !/^(?:あ|の|い(?:う|た))/.test(c.x))) && !inEv(c) && !HAPPEN.test(S.str.slice(c.s, c.e))).length;
    const object = !ac && h.nc && (/^(?:を|に(?!起|な)|へ|と(?!い)|から|まで|より)/.test(h.nc.p) || /^の/.test(h.nc.p) && !/^の(?:こと|は|日|始ま|終わ|起|決勝|当日|とき|時)/.test(S.str.slice(h.nc.ce)));
    if (x.e <= h.s + 1) {
      const mid = S.str.slice(x.e, h.s); if (/^(?:前|後)?(?:の|に(?:起き|起こ|あ)[^、。]{0,3})(?:[^、。はがをに]{1,8}の)?$/.test(mid)) return 'adn'; if (object) return ''; if (/[^、。]{2,}(?:て|で|が|ら|り|し|ば|けど|のに)、/.test(mid.replace(/^(?:の|に)?(?:こと|頃)?/, ''))) return ''; if (verbs2(x.e, h.s)) return '';
      const rest = S.str.slice(h.e); const main = ac ? !verbs2(ac[1], S.str.length) || /^[^、。]{0,3}(?:。|$)/.test(rest) : HAPPEN.test(rest) || /^(?:が|は|も|の日が|の当日)?[^、。]{0,10}(?:。|$)/.test(rest) || /^、/.test(rest); return main ? 'main' : '';
    }
    if (object && !/^の/.test(h.nc.p)) return ''; if (/^から/.test(S.str.slice(x.e))) return ''; const tail = S.str.slice(x.e); if (verbs2(h.e, x.s)) return ''; return /^(?:前|後)?(?:の)?[^、。]{0,10}?(?:だ|で(?:あ|し|す|、)|こと|。|$|に(?:起|始|終|迫|な|あ|行|開)|ごろ|頃)/.test(tail) ? 'pred' : '';
  }
  const gapDays = (a, b) => ({ lo: a.t - (b.t + b.w), hi: a.t + a.w - b.t }); // b から a までの日数の幅
  const ageAtEv = (id, ev, K) => { const b = K.birth[id]; if (b && b.time && ev.time && b.lane === ev.lane) { const g = gapDays(ev.time, b.time); return { lo: Math.floor(g.lo / K.yearDays), hi: Math.ceil(g.hi / K.yearDays) }; } const a = K.age[id]; const n = K.nowOf(ev); if (!a || !n || n.soft || !ev.time) return null; const g = gapDays(n, ev.time); return { lo: Math.floor(a.min - g.hi / K.yearDays), hi: Math.ceil(a.max - g.lo / K.yearDays) + 1 }; };
  const evText = (ev) => `${ev.when}「${ev.title}」`; const nowText = (now, K) => (now.soft ? `年表のいちばん新しい出来事（${now.ev.when}）` : now.rel && !(K.now && K.now.time === now) || !K.now ? '今' : `「今」（${K.now.when}）`);
  const eventFact = (ev) => rule({
    kind: '年表', key: 'ev:' + ev.i, ev: ev.i, gate: ev.gate,
    judge(S, f, K, out) {
      if (S.unreal) return; let h = evHits(S, K).find((x) => x.ev === ev); if (!h || h.ref) return; const YD = K.yearDays; const MD = K.monthDays; const T0 = ev.time; const now = K.nowOf(ev); const say = (ok, x, note) => out(ok ? 'same' : 'bad', x.s, x.e, note);
      // 結果が逆（敗れた／勝った）
      if (h.opp && !h.act && !RE_NEGAFTER.test(S.str.slice(h.opp[1])) && !/^(?:たい|てば|ば|たら|つ(?:ため|つもり))/.test(S.str.slice(h.opp[1]))) out('bad', h.opp[0], h.opp[1] + 1);
      const other = evHits(S, K).filter((x) => x.ev !== ev);
      if (T0) {
        // 年・月・季節（王国暦三一〇年・去年の春・九月）
        const ds = dates(S, K).map((x) => ({ x, k: tied(S, x, h) })).filter((q) => q.k); if (!ds.length && S.head && h.s < 12) ds.push({ x: S.head, k: 'main', head: true });
        ds.forEach(({ x, head }) => {
          if (/^(?:から|まで(?!の)|より|以来)/.test(S.str.slice(x.e)) && !head) return; const lv = (ok) => (head ? K.outAbs(out, ok, x) : say(ok, x)); let rel = null; if (x.y == null) { const pre = S.str.slice(0, x.s); const r = new RegExp(`(${Object.keys(RELW).filter((w) => /年/.test(w) || w === 'おととし').join('|')})(?:の)?$`).exec(pre); if (r) rel = r[1]; else { const q = new RegExp(`(${NUM})年(?:も|ほど)?前の$`).exec(pre); if (q) rel = q[0]; } }
          if (x.y != null && T0.rel) return; if (x.y != null) { if (x.era && T0.era && x.era !== T0.era && !T0.era.includes(x.era) && !x.era.includes(T0.era)) return; if (x.y !== T0.y) { if (ev.yearly && !h.act) return; lv(false); return; } }
          if (x.m && T0.m) { const sm = T0.sea ? SEASON[T0.sea] : null; const ok = sm ? monthIn(x.m, sm, 1) : T0.rough ? Math.abs(x.m - T0.m) <= 1 : x.m === T0.m && (!x.d || !T0.d || x.d === T0.d); if (rel && ev.yearly) return; lv(ok); return; }
          if (x.sea && T0.m) { const sm = SEASON[x.sea]; lv(T0.sea ? T0.sea === x.sea : monthIn(T0.m, sm, 1)); return; } if (x.y != null) lv(true);
        });
        // 今からの隔たり（三年前・去年・来週・〜から十年）
        if (now) {
          const span = gapDays(now, T0); const cmp = (lo, hi, x, soft) => { if (hi >= span.lo && lo <= span.hi) out('same', x.s, x.e); else if (ev.yearly && (T0.t > now.t + now.w || !h.act)) { if (T0.t > now.t && lo < 0) out('maybe', x.s, x.e, `${nowText(now, K)}から見ると、${evText(ev)}は${agoText(-span.hi, -span.lo, YD, MD)}です`); } else out(soft || now.soft || T0.t > now.t + now.w ? 'maybe' : 'bad', x.s, x.e, `年表では${evText(ev)}で、${nowText(now, K)}から見て${agoText(-span.hi, -span.lo, YD, MD)}です`); };
          spans(S).forEach((x) => {
            const aft = S.str.slice(x.e); const unit = /年/.test(x.u) ? YD : /月/.test(x.u) ? MD : /週/.test(x.u) ? 7 : 1; const day = unit * (x.n || 1); const wide = x.about || x.open || /^(?:近く|ほど|あまり|余り|くらい|ばかり|以上)/.test(aft); const tol = unit === 1 ? 1 : unit * (x.n <= 1 ? 0.5 : 0.95); let lo = wide ? (x.lo / (x.d || 1)) * day : day - tol; let hi = wide ? (x.hi / (x.d || 1)) * day + unit * 0.5 : day + tol; if (x.n === 0.5) { lo = day * 0.6; hi = day * 1.5; } if (/数/.test(x.w)) { lo = 2 * unit; hi = 9 * unit; }
            if (/^(?:も|ほど|くらい|近く|以上|あまり|ばかり)?前/.test(aft)) { const y = { s: x.s, e: x.e + /^(?:も|ほど|くらい|近く|以上|あまり|ばかり)?前/.exec(aft)[0].length }; const k = tied(S, y, h); if (k) cmp(lo, hi, y); return; }
            if (/^(?:も|ほど|くらい|近く|以上|あまり|ばかり)?後/.test(aft)) return;
            if (x.s >= h.e && /^(?:も|が|は|ほど|くらい|近く|以上|あまり|ばかり|の(?:歳月|月日|時))*(?:が|も|しか)?(?:、)?(?:たつ|たっ|た(?:って|たな)|経[つっちた]|過ぎ|にな[るりっ]|流れ)/.test(aft) || x.s >= h.e && /^(?:、|。|$)/.test(aft) && /^[^、。]{0,8}から$/.test(S.str.slice(h.act ? h.act[0] : h.e, x.s))) { const mid = S.str.slice(h.act ? h.act[0] : h.e, x.s); if (/^[^、。]{0,10}(?:から|以来|て|で)(?:、|もう|すでに|早くも|まもなく|かれこれ|もうすぐ|まだ|今年で|ちょうど|は|、)*$/.test(mid) && !other.some((o) => o.s > h.e && o.s < x.s)) cmp(lo, hi, x); }
          });
          if (h.act && ev.act === '建') spans(S).forEach((x) => { if (x.s < h.act[0] || !/^[^、。]{0,4}て?(?:から)?(?:、)?(?:まだ|もう|やっと|ようやく|わずか|たった|ほんの|かれこれ)?$/.test(S.str.slice(h.act[1] > x.s ? x.s : h.act[2], x.s)) || !/^(?:も|ほど|くらい|足らず|しか|に(?:も)?(?:なら|満た))?(?:の|し?か|だ|。|、|も|に)/.test(S.str.slice(x.e))) return; const unit = /年/.test(x.u) ? YD : /月/.test(x.u) ? MD : /週/.test(x.u) ? 7 : 1; const day = unit * (x.n || 1); cmp(day - unit * 1.05, day + unit * 1.05, x); });
          all(RE_RELW, S.str).forEach((m) => { const [n, u] = RELW[m[1]]; const x = { s: m.index, e: m.index + m[0].length }; if (!tied(S, x, h) && !/^(?:の)?[春夏秋冬]/.test(S.str.slice(x.e)) || !tied(S, x, h) && !tied(S, { s: x.s, e: x.e + 2 }, h)) return; const du = u === 'y' ? YD : u === 'm' ? MD : u; const mid = typeof u === 'number' ? -n : -n * du; if (u === 'y' && T0.rel && T0.rel !== 'y') cmp(mid - du, mid + du, x); else if (u === 'y') { const yn = Math.floor(now.t / YD); const ye = Math.floor(T0.t / YD); const rough = now.w >= YD && !now.rel; if (yn + n === ye || (rough && Math.abs(yn + n - ye) <= 1)) out('same', x.s, x.e); else cmp(1e9, 1e9, x); } else if (u === 'm' && now.m && T0.m) { const d = (Math.floor(now.t / YD) * 12 + now.m) - (Math.floor(T0.t / YD) * 12 + T0.m); if (Math.abs(d + n) <= (now.w > MD * 1.5 ? 1 : 0)) out('same', x.s, x.e); else cmp(1e9, 1e9, x); } else cmp(mid - du * 0.9, mid + du * 0.9, x); });
          const mid = /さなか|真っ最中|真っただ中|真っ只中|ただ中/.exec(S.str); if (mid && (ev.act === '終' || ev.act === '始') && !h.act) { const sp = K.spanOf(ev); if (sp && now.t > sp.b.time.t + sp.b.time.w && ev === sp.b) out('bad', mid.index, mid.index + mid[0].length, `年表では${evText(sp.b)}で終わっています`); }
        }
        // ほかの出来事から見て（〜の十日後・〜より前に・〜のあとに）
        other.forEach((o) => {
          const isBefore = /^(?:が(?:起きる|始まる|終わる|ある))?(?:より|よりも|の|る)?(?:も)?(?:ずっと|はるか|少し)?(?:以)?前(?:に|の|、)/; const E = o.ref && isBefore.test(S.str.slice(o.e, o.e + 14)) ? o.ref.a : o.ev; if (!E.time || E.lane !== ev.lane || E.i === ev.i || o.ref && (o.ref.a === ev || o.ref.b === ev)) return;
          if (!(o.e <= h.s + 1) && !(h.e <= o.s && /^[^、。]{0,6}(?:のは|のが)(?:、)?/.test(S.str.slice(h.act ? h.act[0] : h.s))) && !(h.e <= o.s && (!h.act && h.nc && /^(?:は|が|も)/.test(h.nc.p) || h.act && /^(?:は|が|も)/.test(S.str.slice(h.act[2])) || /^(?:は|が|も)/.test(S.str.slice(h.e)))) && !(h.nc && h.nc.e <= o.s + 1 && /^(?:は|が|も)/.test(h.nc.p))) return; const g = gapDays(T0, E.time); // E から ev まで。「帰ってきたのは、召喚された日から一年後」のように、うしろに来ることもある
          const raw = S.str.slice(o.act ? o.act[2] : o.e, (o.act ? o.act[2] : o.e) + 18); const nx = /^[ぁ-ん]{0,4}?(?:の)?(?:、)?(翌日|翌朝|翌晩|次の日|明くる日|あくる日|翌週|次の週|翌月|次の月|翌年|次の年|明くる年|あくる年)/.exec(raw);
          if (nx && o.e <= h.s + 1 || nx && h.e <= o.s) { const w = nx[1]; const s0 = (o.act ? o.act[2] : o.e) + nx[0].length - w.length; const u = /年/.test(w) ? YD : /月/.test(w) ? MD : /週/.test(w) ? 7 : 1; let ga = g; if (T0.after != null && T0.base === E.time.i) ga = { lo: T0.after - 0.5, hi: T0.after + 0.5 }; const ok = u === YD && T0.y != null && E.time.y != null && (T0.rel || '') !== 'd' ? T0.y - E.time.y === 1 : ga.hi >= (u === 1 ? 0.5 : u * 0.1) && ga.lo <= (u === 1 ? 1.5 : u * 2); out(ok ? 'same' : 'bad', s0, s0 + w.length, `年表では、${evText(E)}の${agoText(ga.lo, ga.hi, YD, MD)}に${evText(ev)}があります`); return; }
          const till = /^[ぁ-ん]{0,3}?まで(?:に|は|には|の|、|が)/.exec(S.str.slice(h.act ? h.act[2] : h.e)); if (till && o.e <= h.s + 1) { const q = spans(S).find((k) => k.s >= h.e && k.s - h.e <= 14 && /^(?:も|ほど|くらい|以上|近く|しか|は)?(?:かか|要し|要す|たっ|経|費や|必要)/.test(S.str.slice(k.e))); if (q) { const unit = /年/.test(q.u) ? YD : /月/.test(q.u) ? MD : /週/.test(q.u) ? 7 : 1; const day = unit * q.n; const tol = q.n === 0.5 ? day * 0.45 : Math.max(unit === 1 ? 1 : unit * (q.n <= 1 ? 0.45 : 0.8), day * 0.15); out(g.hi >= day - tol && g.lo <= day + tol ? 'same' : 'bad', q.s, q.e, `年表では、${evText(E)}の${agoText(g.lo, g.hi, YD, MD)}に${evText(ev)}があります`); return; } }
          const first = /^[ぁ-ん]{0,4}?よりも?(?:ずっと|はるか|少し|一足|ひと足)?(?:先|早く)/.exec(raw); if (first) { const s0 = o.act ? o.act[2] : o.e; const y = { s: s0 + first[0].search(/より/), e: s0 + first[0].length }; if (g.lo > 0) out('bad', y.s, y.e, `年表では、${evText(E)}のあとに${evText(ev)}が来ます`); else if (g.hi < 0) out('same', y.s, y.e); return; }
          const aft = S.str.slice(o.e, o.e + 14); const x = spans(S).find((q) => q.s >= (o.act ? o.act[0] : o.e) && q.s - o.e <= 8 && /^(?:も|ほど|くらい|あまり)?(?:後|前|のち|あと|して|たって|経って)/.test(S.str.slice(q.e)));
          if (x) { const back = /^(?:も|ほど|くらい|あまり)?前/.test(S.str.slice(x.e)); const unit = /年/.test(x.u) ? YD : /月/.test(x.u) ? MD : /週/.test(x.u) ? 7 : 1; const day = unit * x.n; const tol = unit === 1 ? 1 : unit * (x.n <= 1 ? 0.45 : 0.8); let lo = day - tol; let hi = day + tol; if (x.about || x.open) { lo = day * 0.7; hi = day * 1.4 + unit; } if (back) [lo, hi] = [-hi, -lo]; let ga = g; if (T0.after != null && T0.base === E.time.i) ga = { lo: T0.after - 0.5, hi: T0.after + 0.5 }; out(hi >= ga.lo && lo <= ga.hi ? 'same' : 'bad', x.s, x.e + (/^./.test(S.str.slice(x.e)) ? 1 : 0), `年表では、${evText(E)}の${agoText(ga.lo, ga.hi, YD, MD)}に${evText(ev)}があります`); return; }
          let before = isBefore.exec(aft); let later = /^(?:が(?:起きた|始まった|終わった|あった))?(?:の|た|より)?(?:も)?(?:ずっと|すぐ|少し)?(?:あと|後|のち)(?:に|で|の|、|になって)/.exec(aft); let y0 = o.e; if (!before && !later && o.act) { y0 = o.act[2]; before = /^[ぁ-ん]{0,3}?(?:[るうくすつぬむぶぐ])(?:より|よりも)?(?:も)?(?:ずっと|はるか|少し)?(?:以)?前(?:に|の|、|だ|で)/.exec(raw); later = /^[ぁ-ん]{0,3}?[ただ](?:より)?(?:も)?(?:ずっと|すぐ|少し)?(?:あと|後|のち)(?:に|で|の|、|だ|になって)/.exec(raw); } if (!before && !later) return; const y = { s: y0 + (before || later).index, e: y0 + (before || later).index + (before || later)[0].length }; if (before) { if (g.lo > 0) out('bad', y.s, y.e, `年表では、${evText(E)}のあとに${evText(ev)}が来ます`); else if (g.hi < 0) out('same', y.s, y.e); } else if (g.hi < 0) out('bad', y.s, y.e, `年表では、${evText(ev)}のほうが、${evText(E)}より先です`); else if (g.lo > 0) out('same', y.s, y.e);
        });
        // そのときの年齢（リオが六歳のとき、ノルデを雪崩が襲った）
        ages(S).concat(tsuAges(S)).forEach((x) => { if (!x.at && !/^(?:のとき|の時|の頃|のころ|の年|で|の[春夏秋冬])/.test(S.str.slice(x.e))) return; const o = ownerOf(S, x.s, { types: (id) => K.isPerson(id) }); if (!o || !o.id) return; const a = ageAtEv(o.id, ev, K); if (!a || ev.act === '生') return; S.o = o; out(x.hi >= a.lo && x.lo <= a.hi ? 'same' : 'bad', x.s, x.e, `年表から数えると、${evText(ev)}のとき、${K.name(o.id)}は${a.lo === a.hi ? a.lo : `${Math.max(0, a.lo)}〜${a.hi}`}歳ごろです`); });
      }
      // 続いた長さ
      const dur = ev.dur; if (dur) { spans(S).forEach((x) => { if (x.s < h.s - 8) return; const aft = S.str.slice(x.e); if (!/^(?:も|もの|ほど|に|にも|の|で|のうちに)?(?:、)?(?:わた|あいだ|間|続|燃え|かか|消え|終わ|収ま|おさま|鎮)/.test(aft) || /^前|^後/.test(aft)) return; const unit = /年/.test(x.u) ? YD : /月/.test(x.u) ? MD : /週/.test(x.u) ? 7 : 1; const v = x.n * unit; say(Math.abs(v - dur) <= Math.max(unit * 0.5, dur * 0.2), x, `年表では「${ev.durText}」です（${evText(ev)}）`); }); const n = re(`(${NUM})日目`, '').exec(S.str); if (n && /消え|終わ|おさま|収ま|鎮/.test(S.str) && toNum(n[1]) < dur * 0.7) say(false, { s: n.index, e: n.index + n[0].length }, `年表では「${ev.durText}」です（${evText(ev)}）`); }
      // 題に書いてある場所（「永代橋の上で…」↔「…のは、両国橋の上だった」）
      if (ev.at && !S.dlg && h.act) S.C.forEach((c, i) => { if (c.kind !== 'n') return; const aft = S.str.slice(c.ce); const pred = c.s >= h.act[1] - 1 && /^(?:だ|で(?:ある|あっ|の(?:こと|出来事))|。|$)/.test(aft) && /^[^、。]{0,6}のは(?:、)?[^、。]*$/.test(S.str.slice(h.act[0], c.s)); const adn = c.ce <= h.act[0] && /^で(?:、)?/.test(c.p) && !/、.*、/.test(S.str.slice(c.ce, h.act[0])); if (!pred && !adn) return; const q = placeAt(S, i); if (!q) return; const A = ev.at; const nm = (x) => (x.ent ? K.names(x.ent) : []).concat([x.word]); const fit = nm(A).some((a) => nm(q).some((b) => a.includes(b) || b.includes(a) || q.whole.includes(a) || A.whole.includes(b))) || (ev.place && nm(q).some((b) => K.names(ev.place).some((a) => a.includes(b)))) || (A.ent && q.ent && (K.within(A.ent, q.ent) || K.within(q.ent, A.ent))); out(fit ? 'same' : pred ? 'bad' : 'maybe', q.s, q.e, `年表では${evText(ev)}です`); });
      // 何日目か（「七日目」↔「3日目」）
      if (T0 && T0.rel === 'n' && T0.n) all(re(`(${NUM})日目`), S.str).forEach((m) => { const x = { s: m.index, e: m.index + m[0].length }; const k = tied(S, x, h) || (h.act && x.s > h.act[1] && /^[^、。]{0,6}のは/.test(S.str.slice(h.act[0])) && /^(?:の(?:こと|出来事|朝|昼|夜|夕)[^、。]{0,4})?(?:だ|で|。|$)/.test(S.str.slice(x.e)) ? 'pred' : ''); if (!k) return; const n = toNum(m[1]); const base = /(?:この世界|異世界|こっち|こちら|ここ|目を覚ま|召喚|転移|転生|飛ばされ|旅|冒険|始ま)[^、。]{0,10}(?:て|で|から|の)(?:、)?(?:ちょうど|まだ)?$/.test(S.str.slice(0, x.s)) || !/(?:て|で|から)(?:、)?(?:ちょうど|まだ)?$/.test(S.str.slice(0, x.s)); out(n === T0.n ? 'same' : base ? 'bad' : 'maybe', x.s, x.e, `年表では${evText(ev)}です`); });
      // 起きた場所
      if (ev.place && !S.dlg) S.C.forEach((c, i) => { if (!c.ent || K.type(c.ent) !== 'place') return; const aft = S.str.slice(c.ce); const near2 = c.e <= h.s + 1 && (/^で(?:起き|起こ|あっ)/.test(aft) || /^の$/.test(c.t) && !ev.act && h.nc && S.C[i + 1] === h.nc); const pred = c.s >= h.e && /^(?:だ|で(?:ある|あっ|の(?:こと|出来事))|の[^、。はがを]{1,8}(?:だ|で(?:あ|の)))/.test(aft) && /(?:のは|場所は|は)(?:、)?(?:[^、。]{0,6})?$/.test(S.str.slice(h.e, c.s)); if (!near2 && !pred) return; say(K.within(c.ent, ev.place) || K.within(ev.place, c.ent), { s: c.s, e: c.ce }, `年表では、${evText(ev)}の場所は「${K.name(ev.place)}」です`); });
    },
  });
  const tsuAges = (S) => all(re(`(${Object.keys(J.TSU).join('|')}|[一二三四五六七八九]つ)(?=の(?:とき|時|頃|ころ|年|[春夏秋冬]))`), S.str).map((m) => { const n = toNum(m[1].length > 2 ? m[1] : /つ$/.test(m[1]) && !J.TSU[m[1]] ? m[1][0] : m[1]); return { lo: n, hi: n, s: m.index, e: m.index + m[0].length, at: true }; }).filter((x) => !ages(S).some((a) => a.s < x.e && a.e > x.s));
  const monthIn = (m, [a, b], pad) => { for (let k = -pad; k <= pad; k++) { const x = ((m - 1 + k + 24) % 12) + 1; if (a <= b ? x >= a && x <= b : x >= a || x <= b) return true; } return false; };
  /** 日数の幅を言葉に（−なら前、＋なら後） */
  function agoText(lo, hi, YD, MD) { const v = (lo + hi) / 2; const n = Math.abs(v); const w = v < 0 ? '前' : '後'; if (n < 1) return '同じころ'; if (n < MD * 1.5) return `約${Math.max(1, Math.round(n))}日${w}`; if (n < YD * 1.2) return `約${Math.round(n / MD)}か月${w}`; return `約${Math.round(n / YD)}年${w}`; }
  /** 始まりと終わりのある出来事（魔王戦争は、二年にわたって続いた） */
  const warFact = (sp) => rule({
    kind: '年表', key: 'span:' + sp.noun, ev: sp.a.i, gate: new RegExp(esc(sp.noun)),
    judge(S, f, K, out) {
      if (S.unreal) return; const g = gapDays(sp.b.time, sp.a.time); const YD = K.yearDays; const MD = K.monthDays; const p = S.str.indexOf(sp.noun); if (p < 0) return; const note = `年表では、${evText(sp.a)}から${evText(sp.b)}までです`;
      spans(S).forEach((x) => { if (x.s < p) { if (!/^(?:も|に|にも|の)?(?:わた|続|及)/.test(S.str.slice(x.e))) return; } const aft = S.str.slice(x.e); if (!/^(?:も|もの|ほど|に|にも|あまり|の)?(?:、)?(?:わた|あいだ|間|続|及|かか|で(?:終|幕))/.test(aft)) return; const unit = /年/.test(x.u) ? YD : /月/.test(x.u) ? MD : /週/.test(x.u) ? 7 : 1; const v = unit * x.n; out(v + unit * 0.99 >= g.lo && v - unit * 0.99 <= g.hi ? 'same' : 'bad', x.s, x.e, note); });
      const now = K.nowOf(sp.b); const m = /さなか|真っ最中|真っただ中|真っ只中|ただ中|(?:まだ|今も|いまも)[^。]{0,8}続い/.exec(S.str); if (m && now && !S.past && /今|いま|まだ|現在/.test(S.str)) { if (now.t > sp.b.time.t + sp.b.time.w || now.t + now.w < sp.a.time.t) out('bad', m.index, m.index + m[0].length, note); }
    },
  });
  /** 二つの世界の、時間の進み方 */
  const paceFact = (r, names, text) => rule({
    kind: '時間の進み方', key: 'pace:' + r.id, gate: /日|年|月|時間|週/,
    judge(S, f, K, out) {
      if (S.unreal) return; const w = re(`こちら|こっち|向こう|むこう|あちら|異世界|元の世界|現実|地球|日本|現代${names.map((n) => '|' + esc(n)).join('')}`, 'g'); if (all(w, S.str).length < 1) return; const x = spans(S).filter((q) => !/^(?:前|後|ぶり|ごと|目)/.test(S.str.slice(q.e))); if (x.length !== 2 || !/あた|当た|たっ|経|過ご|過ぎ|進|同じ|しか|流れ|になる|分/.test(S.str)) return;
      const q = x[0].d / x[1].d; const k = f.ratio; const ok = (v) => Math.abs(Math.log(q / v)) < 0.35; const one = Math.abs(Math.log(q)) < 0.05 && Math.abs(Math.log(k)) > 0.3; const at = x[1]; out(ok(k) || ok(1 / k) ? 'same' : 'bad', one ? x[0].s : at.s, at.e, `設定では「${text}」です`);
    },
  });

  // ───── そのほかの事がら（役職の前歴・形・肌・暮らし方・身分・国籍・出自・所在地・曜日） ─────
  const formerFact = (val) => ({
    kind: '前の役職', key: 'former:' + val, gate: RE_POST,
    judge(S, f, K, out) {
      if (S.unreal) return; const base = val.replace(/^副/, '');
      all(RE_POST, S.str).forEach((m) => { if (m[2] !== base) return; const e = m.index + m[0].length; if (RE_NEGAFTER.test(S.str.slice(e))) return; const o = labelOf(S, m.index, e, K); if (!o || o.id !== f.owner) return; S.o = o; const was = S.past || /元|前/.test(S.str.slice(Math.max(0, m.index - 12), m.index)) || /^(?:だった|であった|を(?:務め|つとめ))/.test(S.str.slice(e)); out(m[0] === val ? (was ? 'same' : 'maybe') : 'bad', m.index, e); });
    },
  });
  /** 体の部分の、大きさ・長さ・形（とがった耳／丸い耳） */
  const SHAPES = [['大きさ', '大き[いな]|大ぶりな|巨大な', '小さ[いな]|小ぶりな'], ['長さ', '長い|長めの', '短い|短めの'], ['先の形', '(?:先の)?(?:とが|尖)った', '丸い|まるい|丸みを帯びた'], ['太さ', '太い', '細い|ほっそりした'], ['高さ', '高い', '低い|低めの'], ['厚さ', '厚い|厚ぼったい', '薄い']];
  const SHPART = '目|瞳|耳|鼻|口|唇|眉|手|指|足|脚|腕|首|尾|尻尾|しっぽ|角|牙|翼|爪|くちばし|嘴|髭|ひげ|まつ毛|睫毛|舌';
  const SHSTEM = { 大きさ: ['大き(?:い|く|かった)', '小さ(?:い|く|かった)'], 長さ: ['長(?:い|く|かった)', '短(?:い|く|かった)'], 先の形: ['(?:とが|尖)って', '丸(?:い|かった|みを帯び)'], 太さ: ['太(?:い|く|かった)', '細(?:い|く|かった)'], 高さ: ['高(?:い|く|かった)', '低(?:い|く|かった)'], 厚さ: ['厚(?:い|く|かった)', '薄(?:い|く|かった)'] };
  SHAPES.forEach((x) => { const [k, a, b] = x; x.r = [a, b].map((w, i) => re(`(?:(${w})(?:[^、。はがをにで一-龠]{0,3})?(${SHPART})(?![一-龠])|(?<![一-龠])(${SHPART})(?:は|が|も)(?:、)?(?:とても|少し|やや|ひどく|人より|ぴんと)?(?:、)?(${SHSTEM[k][i]}))`)); });
  function shapes(S) {
    return memo(S, 'shape', () => {
      const out = []; SHAPES.forEach(([ax, , , ...x], n) => SHAPES[n].r.forEach((r, i) => all(r, S.str).forEach((m) => { const part = norm(m[2] || m[3]); const s = m.index; const e = s + m[0].length; if (ax === '高さ' && part !== '鼻' || ax === '長さ' && /^(?:目|鼻|口)$/.test(part)) return; out.push({ ax, part, v: i ? -1 : 1, s, e, w: m[0] }); })));
      const eye = /(切れ長|つり目|吊り目|つり上がった目|吊り上がった目)|(たれ目|垂れ目|つぶらな(?:瞳|目))/.exec(S.str); if (eye) out.push({ ax: '目の形', part: '目', v: eye[1] ? 1 : -1, s: eye.index, e: eye.index + eye[0].length, w: eye[0] }); return out;
    });
  }
  const shapeFact = (part, ax, v) => ({
    kind: part + 'の' + (ax === '目の形' ? '形' : ax), key: `shape:${part}:${ax}`, gate: ax === '目の形' ? /切れ長|つり目|吊り目|上がった目|たれ目|垂れ目|つぶら/ : /大き|小さ|大ぶり|小ぶり|巨大|長|短|とが|尖|丸|まる|太|細|高|低|厚|薄/,
    judge(S, f, K, out) { if (S.unreal) return; shapes(S).forEach((h) => { if (h.part !== part || h.ax !== ax || RE_LIKE.test(S.str.slice(h.e)) || !mine(S, h.s, f)) return; out(h.v === v ? 'same' : 'bad', h.s, h.e); }); },
  });
  const SKIN = [['色白', '色白|色の白い|白い(?:肌|柔肌|素肌)|白磁のような肌|雪のような肌|透き通るような肌|(?:肌|肌の色)(?:は|が|も)(?:、)?(?:[^、。]{1,10}(?:のように|みたいに|ほど|よりも?))?(?:、)?(?:とても|ひどく|抜けるように|透き通るように)?白[いくか]'], ['日焼け', '日に?焼け|日焼け|浅黒|小麦色|褐色の肌|黒い肌|赤銅色']];
  const skins = (S) => memo(S, 'skin', () => { const out = []; SKIN.forEach(([v, w]) => all(re(w), S.str).forEach((m) => { if (!/^(?:止め|した(?:紙|本|畳|壁|写真)|けした)/.test(S.str.slice(m.index + m[0].length))) out.push({ v, s: m.index, e: m.index + m[0].length }); })); return out; });
  const skinFact = (v) => ({ kind: '肌の色', key: 'skin', gate: /肌|色白|日に?焼|日焼|浅黒|小麦色|赤銅|色の白/, judge(S, f, K, out) { if (S.unreal || S.past) return; skins(S).forEach((h) => { if (!mine(S, h.s, f)) return; out(h.v === v ? 'same' : 'bad', h.s, h.e); }); } });
  /** だれと暮らしているか */
  const RE_LIVES = /(一人|ひとり)(?:きり)?(?:暮らし|で(?:暮ら|住))|(父|母|両親|兄|姉|弟|妹|妻|夫|娘|息子|祖父母|祖父|祖母|祖母|叔父|叔母|伯父|伯母|恋人|友人)(?:親)?と(?:の)?(?:、)?(二人|ふたり|三人|四人|五人|いっしょに|一緒に)?(?:きり)?(?:で)?(?:、)?(?:暮ら|住[んみ])/g;
  const lives = (S) => memo(S, 'live', () => all(RE_LIVES, S.str).map((m) => ({ alone: !!m[1], who: m[2] || '', two: /二人|ふたり/.test(m[3] || ''), s: m.index, e: m.index + m[0].length })));
  const liveFact = (d) => ({
    kind: '暮らし方', key: 'live', gate: /暮ら|住[んみ]/,
    judge(S, f, K, out) {
      if (S.unreal || S.past || /一人暮らし(?:が|を|に)(?:したい|憧れ|始め)|正月|(?:の|る|た)(?:あいだ|間)(?:だけ|は|、)|夏休み|冬休み|春休み|休みの|しばらく|週末|お盆|たまに|ときどき|時々|年に一|月に一|だけ(?:は|、)/.test(S.str)) return;
      lives(S).forEach((h) => { if (!mine(S, h.s, f)) return; if (h.alone || d.alone) { out(h.alone === d.alone ? 'same' : 'bad', h.s, h.e); return; } const both = (a, b) => a === b || a === '両親' && /[父母]/.test(b) || a === '祖父母' && /^祖/.test(b); if (both(h.who, d.who) || both(d.who, h.who)) out(d.two && /^両親|^祖父母/.test(h.who) ? 'maybe' : 'same', h.s, h.e); else out(h.two || d.two ? 'bad' : 'maybe', h.s, h.e); });
    },
  });
  /** 身分（どの家に生まれたか） */
  const BIRTHC = [['平民', '平民|庶民|農民|百姓|農家|下層民|貧民|町人'], ['貴族', '(?:名門|大|下級|上級|没落|地方|田舎)?貴族|名門|公爵家|侯爵家|伯爵家|子爵家|男爵家|華族|名家'], ['王族', '王族|王家|皇族'], ['奴隷', '奴隷']];
  const RE_BIRTHC = re(`(${BIRTHC.map((x) => x[1]).join('|')})(?:の(?:生まれ|出(?!来|会|し|る|入)|出身|血筋|血を引|家柄|家に生まれ|娘|息子|子(?!ども)|令嬢|子息|次男|三男|長男|長女|次女|跡取り)|出身|生まれ)`);
  const birthOf = (w) => (BIRTHC.find((x) => new RegExp(`^(?:${x[1]})$`).test(w)) || [''])[0];
  const classOf = (s) => { const m = all(RE_BIRTHC, s)[0]; return m ? birthOf(m[1]) : ''; };
  const classFact = (cl) => ({ kind: '身分', key: 'birthclass', gate: new RegExp(BIRTHC.map((x) => x[1]).join('|')), judge(S, f, K, out) { if (S.unreal) return; all(RE_BIRTHC, S.str).forEach((m) => { const e = m.index + m[0].length; if (RE_NEGAFTER.test(S.str.slice(e)) || RE_LIKE.test(S.str.slice(e)) || !mine(S, e - 1, f, { pred: true })) return; const c = birthOf(m[1]); out(c === cl ? 'same' : 'bad', m.index, e); }); } });
  /** 国籍：「ガラン帝国の人間であるリオ」 */
  const nationFact = (list) => ({
    kind: '国籍', key: 'nation', gate: /人|民|出身|国籍|生まれ|兵|籍/,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return; const lands = K.nations; if (!lands.length) return;
      all(re(`(${lands.map(esc).join('|')})(?:の(?:人間|国民|民(?!家|族)|出身|生まれ|者|人(?![一-龠]))|人(?![一-龠])|国籍|籍|出身|生まれ)`), S.str).forEach((m) => { const e = m.index + m[0].length; const o = labelOf(S, e - 1, e, K) || ownerOf(S, e - 1, { types: K.isPerson, pred: true }); if (!o || o.id !== f.owner) return; S.o = o; const ok = list.some((x) => x.includes(m[1]) || m[1].includes(x)); out(ok ? 'same' : /出身|生まれ/.test(m[0]) ? 'maybe' : 'bad', m.index, e); });
    },
  });
  /** 人種・民族：ほかの人物の設定にある言葉で呼ばれていないか */
  const folkFact = (key, val) => ({
    kind: key === 'ethnic' ? '民族' : '人種', key: 'folk:' + key, gate: null,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return; const l = [...K.folks[key]].concat(key === 'humanRace' ? ['白人', '黒人', 'アジア系', '東洋人', '西洋人'] : []); if (!l.some((w) => S.str.includes(w))) return;
      all(re(`(?<![一-龠ァ-ヴ])(${l.sort((a, b) => b.length - a.length).map(esc).join('|')})(?:人|族|の民|民族|系)?`), S.str).forEach((m) => { const e = m.index + m[0].length; const o = labelOf(S, m.index, e, K); if (!o || o.id !== f.owner || RE_NEGAFTER.test(S.str.slice(e))) return; S.o = o; out(val.includes(m[1]) || m[1].includes(val) ? 'same' : 'bad', m.index, e); });
    },
  });
  /** 出自（この世界の生まれ・転生・転移） */
  const RE_ORIGIN = /(転生者|転生して(?:き|来)|転生した|前世の記憶|前世では|生まれ変わ(?:った|って|り))|(召喚され|転移者|転移して|異世界から(?:来|や|呼)|別の世界から(?:来|や)|違う世界から(?:来|や))/g;
  const originFact = (k) => ({ kind: '出自', key: 'origin', gate: /転生|前世|生まれ変わ|召喚|転移|世界から/, judge(S, f, K, out) { if (S.unreal) return; all(RE_ORIGIN, S.str).forEach((m) => { const e = m.index + m[0].length; if (/^(?:し)?(?:な|たい|たら|でも)/.test(S.str.slice(e)) || !mine(S, m.index, f)) return; const re2 = !!m[1]; const ok = k === 'native' ? false : k === 'reborn' ? re2 : k === 'transfer' || k === 'reverse' || k === 'time' ? !re2 : true; out(ok ? 'same' : k === 'native' || re2 ? 'bad' : 'maybe', m.index, e); }); } });
  /** ギフト・技の、使える回数 */
  const skillLimitFact = (name, d) => ({
    kind: '使える回数', key: 'skill:' + name, gate: new RegExp(esc(name)),
    judge(S, f, K, out) { if (S.unreal || S.past) return; limits(S).forEach((h) => { if (h.per !== d.per) return; S.o = { id: f.owner, how: 'pos', sure: 1 }; out(h.n === d.n || (!h.only && h.n < d.n) ? 'same' : 'bad', h.s, h.e); }); all(RE_FREE, S.str).forEach((m) => { if (limits(S).some((h) => m.index < h.e && m.index + m[0].length > h.s) || /^(?:は|も)?(?:使えな|できな|とはいか)/.test(S.str.slice(m.index + m[0].length))) return; S.o = { id: f.owner, how: 'pos', sure: 1 }; out('bad', m.index, m.index + m[0].length); }); },
  });
  /** 所在地：「ガラン帝国のノルデ村」 */
  const insideFact = (parent) => ({
    kind: '所在地', key: 'inside', gate: null,
    judge(S, f, K, out) {
      if (S.unreal || S.past) return; const C = S.C; const land = (id) => K.type(id) === 'place' && id !== f.owner; const big = (id) => classIn(PKIND, str(K.byId[id].fields.kind)) === '国' || /(?:国|大陸)$/.test(K.name(id));
      C.forEach((c, i) => {
        if (!c.ent || !land(c.ent) || !K.within(f.owner, parent)) return; const n = C[i + 1]; let hit = false;
        if (n && n.ent === f.owner && !c.brk && /^(?:の|にある|に位置する)$/.test(c.t)) hit = true; else if (/^(?:に(?:あ[るりっ]|位置)|の(?:中|領内|国内)に(?:あ[るりっ]|位置))/.test(c.t)) hit = C.slice(0, i).some((x) => x.ent === f.owner && /^(?:は|が|も)/.test(x.p));
        if (!hit) return; S.o = { id: f.owner, how: 'pos', sure: 1 }; const ok = K.within(f.owner, c.ent) || K.within(c.ent, f.owner); if (ok) out('same', c.s, c.ce); else if (big(c.ent)) out('bad', c.s, c.ce); else if (!K.dirs[f.owner + '>' + c.ent]) out('maybe', c.s, c.ce);
      });
    },
  });
  /** 日付と曜日（現実の暦） */
  const ERA0 = { 明治: 1867, 大正: 1911, 昭和: 1925, 平成: 1988, 令和: 2018 };
  const weekFact = (year) => rule({
    kind: '曜日', key: 'weekday', gate: /日/,
    judge(S, f, K, out) {
      if (S.unreal) return; dates(S, K).forEach((x) => {
        if (!x.m || !x.d || x.named || K.months.length) return; const y = x.y == null ? null : ERA0[x.era] ? ERA0[x.era] + x.y : x.y > 1850 && x.y < 2200 ? x.y : null; if (x.y != null && y == null) return;
        const last = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][x.m - 1]; if (x.d > last) { out('bad', x.s, x.e, `${x.m}月に${x.d}日はありません`); return; }
        const m = /^(?:[、（(]|は|の)?(?:、)?([月火水木金土日])(?:曜|[）)])/.exec(S.str.slice(x.e)); const Y = y || year; if (!m || !Y) return; const w = WD0[new Date(Date.UTC(Y, x.m - 1, x.d)).getUTCDay()]; const s = x.e + m[0].indexOf(m[1]); const e = x.e + m[0].replace(/[）)]$/, '').length + (/曜$/.test(m[0]) && S.str[x.e + m[0].length] === '日' ? 1 : 0); if (w === m[1]) out('same', s, e); else out(y ? 'bad' : 'maybe', s, e, `${Y}年${x.m}月${x.d}日は${w}曜日です`);
      });
    },
  });
  const WD0 = '日月火水木金土';
  const UNITW = { mi: '分', h: '時間', d: '日', w: '週間', m: 'か月', y: '年' };
  const paceText = (r, rows) => { const b = rows.find((x) => x && x !== r && !x.pace) || rows.find((x) => x && x !== r) || {}; return `${str(b.name) || 'もとの段'}の${r.pace.base}${UNITW[r.pace.baseUnit] || ''}＝${str(r.name) || 'この段'}の${r.pace.own}${UNITW[r.pace.ownUnit] || ''}`; };
  const weakIn = (s) => all(/([一-龠ァ-ヴー]{1,6}(?:い[一-龠]{1,3})?)(?:に(?:は)?(?:めっぽう)?弱い|が弱点|を(?:嫌う|恐れる))/g, s).map((m) => m[1]);

  // ═════ 設定を読む ═════
  /** 設定の言葉を、文に切る */
  const cut = (t) => str(t).split(/(?<=[。！？!?])|\n|／/).map((x) => x.trim()).filter(Boolean);
  const INVERSE = { 兄: ['弟', '妹'], 姉: ['弟', '妹'], 弟: ['兄', '姉'], 妹: ['兄', '姉'], 父: ['息子', '娘'], 母: ['息子', '娘'], 息子: ['父', '母'], 娘: ['父', '母'], 祖父: ['孫', '孫娘'], 祖母: ['孫', '孫娘'], 師匠: ['弟子'], 弟子: ['師匠'], 恩師: ['教え子'], 教え子: ['恩師'], 夫: ['妻'], 妻: ['夫'], 上司: ['部下'], 部下: ['上司'], 先輩: ['後輩'], 後輩: ['先輩'] };
  const SAMEWAY = /^(?:双子|従兄|従妹|従弟|従姉|いとこ|従兄弟|従姉妹|婚約者|許嫁|恋人|幼なじみ|幼馴染|幼馴染み|親友|友人|友達|友|仲間|相棒|同級生|同僚|クラスメイト|敵|宿敵|ライバル)$/;
  const RELKEYS = Object.keys(REL).sort((a, b) => b.length - a.length);
  /** 「幼なじみで恋人」→ [幼なじみ, 恋人] */
  const relWords = (s) => { let t = str(s); const out = []; if (/^(?:元|昔の)/.test(t)) return out; RELKEYS.forEach((w) => { if (w.length > 1 ? t.includes(w) : new RegExp(`(?<![一-龠])${w}(?![一-龠])`).test(t)) { out.push(w); t = t.split(w).join('□'); } }); return out; };
  const RE_BODY = /^(?:目|腕|手|足|脚|角|翼|尾|頭|耳|牙|指|首|触手|羽|爪|鼻|口|舌|背びれ|ひれ)$/;
  const RE_CLOTHES = /(?:服|シャツ|ドレス|マント|外套|コート|上着|帽子|靴|手袋|ローブ|着物|袴|スカート|ズボン|鎧|リボン|マフラー|スカーフ|頭巾|フード)$/;

  // 広くきく読み方（js/crossgen.js）
  const GEN = NS.CrossGen && NS.CrossWords ? NS.CrossGen({ RE_ANOTHER, memo, ownerOf, all, re, esc, str, RE_LIKE, RE_NEGAFTER, verbs, sameVerb, spans, counts, near, NEG, HAIR, RE_BODY, RE_FEAT1: new RegExp(`(?:${FEAT})$`), words: (t) => chunk(str(t), 0, [], { nouns: true }).map((c) => c.c).filter(Boolean) }) : null;

  let KNOW = null; // いま比べている作品（部品が、名前の種類を知るため）
  const ACTS = NS.CrossAct && GEN && CWD ? NS.CrossAct({ inGroup, isFolk: (w) => FOLK.test(w), memo, ownerOf, all, re, esc, str, RE_LIKE, RE_NEGAFTER, verbs, sameVerb, VKEY, spans, counts, likes, objFit, NEG, sides, lengths, dates, sentence, GEN, PART, RE_DEATH, colors, colorFit, partFit, afterName: Con.afterName, colorGroups: (t) => { const g = Con.colorGroupsIn(str(t)); return g instanceof Set ? g : new Set(g); }, type: (id) => (KNOW ? KNOW.type(id) : ''), clsHit: (w, s) => clsOf(w).some((k) => new RegExp(CLASS[k]).test(s)) }) : null;
  const MORE = NS.CrossMore && ACTS ? NS.CrossMore({ memo, ownerOf, all, re, esc, str, RE_NEGAFTER, verbs, sameVerb, VKEY, spans, counts, likes, NEG, GEN, ACTS, kins, KINOF, KCLASS, RE_DEATH, member, ages, sentence, afterName: Con.afterName, type: (id) => (KNOW ? KNOW.type(id) : ''), know: () => KNOW }) : null;
  const LIFE = NS.CrossLife && MORE ? NS.CrossLife({ memo, all, re, esc, str, verbs, sameVerb, counts, NEG, GEN, kins, KCLASS, evHits, spans, gapDays, evText, agoText, RULE: '決まりを破る場面なら、このままで大丈夫です', kit: MORE.kit }) : null;

  function context(p) {
    const rules = p.rules || {}; const st = rules.setting ? WR.normSetting(rules.setting) : null;
    const entries = (p.entries || []).filter((e) => e && e.id && str(e.name)).map((e) => (e.fields ? e : Object.assign({}, e, { fields: {} })));
    const byId = Object.create(null); entries.forEach((e) => { byId[e.id] = e; });
    const K = { p, rules, st, entries, byId, index: Con.buildNameIndex(entries), selfWords: Object.create(null), age: Object.create(null), gender: Object.create(null), dirs: Object.create(null), birth: Object.create(null), evNoun: Object.create(null), evOnly: Object.create(null), evAct: Object.create(null) };
    /** 死んでも出てくるはずの人（幽霊・不死・生まれ変わり・よみがえり…と設定に書いてある） */
    K.undead = (id) => { const e = byId[id]; if (!e) return false; const F = e.fields || {}; return F.origin === 'reborn' || /不死|幽霊|亡霊|霊体|死霊|怨霊|守護霊|ゾンビ|アンデッド|転生|生まれ変わ|よみがえ|蘇|甦|生き返|復活|死んだ(?:ふり|こと|と)|死を偽|吸血鬼|人工知能|機械の体/.test([...Object.values(F), e.notes, ...(e.custom || []).map((c) => c && `${c.k}${c.v}`)].map(str).join('。')); };
    K.name = (id) => (byId[id] ? str(byId[id].name) : '');
    K.names = (id) => (byId[id] ? [str(byId[id].name)].concat((byId[id].aliases || []).map(str)).filter(Boolean) : []);
    K.type = (id) => (id && byId[id] ? byId[id].type : '');
    K.isPerson = (id) => K.type(id) === 'character';
    K.nameOf = (x) => (x.ent ? K.name(x.ent) : x.w || x.c || '');
    K.within = (a, b) => { let x = a; for (let i = 0; x && i < 12; i++) { if (x === b) return true; x = byId[x] && byId[x].fields.parent; } return false; };
    entries.forEach((e) => {
      const n = str(e.name); const words = new Set(); const tail = /([一-龠]{1,4}|[ァ-ヴー]{2,})$/.exec(n);
      if (e.type !== 'character') {
        if (/の[^の]+$/.test(n)) words.add(n.replace(/^.*の/, '')); if (tail && tail[1] !== n && tail[1].length <= 2) words.add(tail[1]);
        const k = str(e.fields.kind); if (k && k.length <= 6 && !/[、。・／]/.test(k)) words.add(k);
        if (e.type === 'place' && /(?:高校|中学|小学校|大学|学園|学院|女学校|高等学校)$/.test(n + '\n' + k) || e.type === 'place' && /(?:高校|中学|小学校|大学|学園|学院|女学校|高等学校)$/.test(n)) words.add('学校');
        if (e.type === 'place') PKIND.forEach(([, w]) => w.split('|').forEach((x) => { if (n.endsWith(x) && n !== x) words.add(x); }));
        if (e.type === 'creature' && tail) words.add(tail[1].slice(-1));
      }
      K.selfWords[e.id] = words;
      if (e.type === 'character') { K.age[e.id] = Con.parseAgeSetting(e.fields.age); const g = str(e.fields.gender); K.gender[e.id] = /女/.test(g) ? '女' : /男/.test(g) ? '男' : ''; }
    });
    // 「塔」「里」「旅団」「船」だけで、その作品のただ一つのものを指せる言葉（弱い手がかり。はっきり名前が書いてあるときより、ひかえめに扱う）
    { const cnt = Object.create(null); const add = (w, id) => { if (w && w.length <= 6) (cnt[w] = cnt[w] || new Set()).add(id); }; const T1 = /(?:船|塔|湖|里|街|町|村|城|橋|山|川|森|島|国|星|寺|店|駅|館|宿|砦|基地|沼地|沼|剣|刀|杖|槍|弓|笛|鏡|指輪|石|玉|舟|櫛|面|本|書|薬|旗|団|隊|組)$/;
      entries.forEach((e) => { if (e.type === 'character') return; const n = str(e.name); const k = str(e.fields.kind).split(/[、・／（(]/)[0]; [n, k].forEach((x) => { const m = T1.exec(x); if (m && m[0] !== n) add(m[0], e.id); }); K.selfWords[e.id].forEach((w) => { if (w !== n) add(w, e.id); }); });
      K.weak = Object.create(null); Object.keys(cnt).forEach((w) => { if (cnt[w].size === 1 && !entries.some((e) => str(e.name) === w || (e.aliases || []).some((a) => str(a) === w)) && !/^(?:道具|魔物|手紙|形見|装備|場所|建物|組織|会社|人|物|獣|動物|一族|神宝|武器|防具)$/.test(w)) K.weak[w] = [...cnt[w]][0]; });
      /** 文の中の弱い手がかり：[{ id, i, w, s, e }] */
      K.weaks = (S) => memo(S, 'weak', () => S.C.filter((c) => c.c && !c.ent && c.kind === 'n' && K.weak[c.c] && !(c.i > 0 && /^(?:別の|他の|ほかの|隣の|よその|どこかの|ある|もう一つの|もうひとつの|知らない|見知らぬ|遠くの|小さな|古い)$/.test(S.str.slice(S.C[c.i - 1].s, S.C[c.i - 1].e))) && !(c.i > 0 && !S.C[c.i - 1].brk && link(S.C[c.i - 1]) && !/^(?:その|この|あの|例の|問題の|噂の)/.test(S.str.slice(S.C[c.i - 1].s)) && !/(?:[一二三四五六七八九十0-9０-９]階|最上階|地下|奥|上|下)の$/.test(S.str.slice(0, c.s))) && !/^(?:はずれ|外れ|なか|じゅう|ぐるみ|ざかい|ごと|っ子|かど|なみ)/.test(S.str.slice(c.ce)) && !/^(?:は|が|も)?(?:、)?(?:全部で|合わせて|合計)?[一二三四五六七八九十百千0-9０-９]+(?:つ|隻|匹|頭|本|人|軒|台|枚|個|羽|艘|基|棟)/.test(S.str.slice(c.ce)) && !/(?:別の|他の|ほかの|隣の|よその|どこかの|ある|知らない|見知らぬ|小さな|大きな|どの|何(?:軒|艘|隻)もの)$/.test(S.str.slice(0, c.s))).map((c) => ({ id: K.weak[c.c], i: c.i, w: c.c, s: c.s, e: c.ce })));
      K.weakIn = (S, id) => !K.isPerson(id) && K.weaks(S).some((x) => x.id === id);
      /** はっきりした名前に、その言葉も足した一覧（足すものがなければ null） */
      K.addWeak = (text, base, M, skip) => { const S = sentence(text, base, M); const l = K.weaks(S).filter((x) => x.id !== skip && !M.some((m) => m.entryId === x.id)); return l.length ? M.concat(l.map((x) => ({ start: x.s + base, end: x.e + base, form: x.w, ids: [x.id], entryId: x.id, weak: true }))).sort((a, b) => a.start - b.start) : null; }; }
    // 長さの単位（作品の単位も）
    K.len = Object.assign({}, LEN); ((rules.units && rules.units.list) || []).forEach((u) => { if (u && u.kind === 'length' && str(u.name) && u.amount > 0) K.len[str(u.name)] = +u.amount; });
    K.reLen = re(`(?<![第0-9０-９〇零一二三四五六七八九十百千万.．])(${NUM})(${Object.keys(K.len).sort((a, b) => b.length - a.length).map(esc).join('|')})(?![一-龠]*(?:歩道|四方))`);
    K.money = ((rules.currency && rules.currency.units) || []).filter((u) => u && str(u.name) && u.value > 0).map((u) => ({ name: str(u.name), value: +u.value }));
    const cal = rules.calendar || {}; K.months = (cal.months || []).map(str).filter(Boolean); K.isek = WR.isOtherWorld(st);
    K.yearDays = st && K.isek && st.yearDays > 0 ? st.yearDays : 365; K.monthDays = K.yearDays / (K.months.length || 12);
    K.other = K.isek && !st.noEarth;
    K.outAbs = (out, ok, x) => { if (out.abs) out.abs(ok ? 'same' : 'bad', x.s, x.e); };
    const nat = new Set(); const folks = { humanRace: new Set(), ethnic: new Set() }; const PP = NS.People; entries.forEach((e) => {
      if (PP ? PP.isNation(e) : /国/.test(str(e.fields.kind))) nat.add(str(e.name)); if (e.type !== 'character') return; (PP ? PP.split(str(e.fields.nation)).map(PP.bare) : str(e.fields.nation).split(/[／、]/)).map(str).filter(Boolean).forEach((x) => nat.add(x));
      ['humanRace', 'ethnic'].forEach((k) => { const v = str(e.fields[k]); if (v && v.length <= 8) folks[k].add(v); });
    }); const EARTHLANDS = ['日本', 'アメリカ', 'イギリス', 'フランス', 'ドイツ', 'イタリア', '中国', '韓国', 'ロシア', 'スペイン', 'インド', 'ブラジル', 'カナダ', 'オーストラリア', 'タイ', 'ベトナム', '台湾']; if (EARTHLANDS.some((x) => nat.has(x))) EARTHLANDS.forEach((x) => nat.add(x)); K.nations = [...nat].filter((x) => x.length > 1).sort((a, b) => b.length - a.length); K.folks = folks;
    const hero = entries.find((e) => e.type === 'character' && /主人公|語り手/.test(str(e.fields.role))) || null; K.hero = hero ? hero.id : null;
    return K;
  }

  /** 設定ぜんぶを、比べられる形にする */
  function compile(p) { const r = prepare(p); r.step(0); return r.K; }
  /** 少しずつ比べられる形にする（人物や場所をひとつずつ。設定の多い作品でも、画面を待たせないように）。step(ミリ秒) を、true が返るまで呼ぶ */
  function prepare(p) {
    const K = context(p); const facts = []; const items = []; KNOW = K;
    const item = (e, field, label, text, how) => { const it = { id: 's' + (items.length + 1), owner: e ? e.id : '', type: e ? e.type : 'world', name: e ? K.name(e.id) : '', field, label, text: str(text), facts: [], how: how || 'ai' }; if (span && (span.from || span.until)) { it.from = span.from; it.until = span.until; } items.push(it); return it; };
    // 設定の「何話から」（js/since.js）。いま読んでいる所が、何話から何話までの内容か
    let span = null;
    /**
     * 設定の「何話から」（js/since.js）。その設定が途中で変わるなら、
     * 「第1話からの設定」「第10話からの設定」…と、話の区切りごとの写しを作って、それぞれを本文と比べられるようにする。
     * 返すもの：[{ from, until, e }]（from … 何話目から　until … 何話目の前まで。0 は「ずっと」）
     */
    const versionsOf = (e) => {
      const Q = NS.Since; if (!Q || !Q.has(e)) return [{ from: 0, until: 0, e }];
      const rows = Q.all(K.p, e).filter((r) => r.no);
      const pts = [...new Set(rows.map((r) => r.no))].sort((a, b) => a - b);
      if (!pts.length) return [{ from: 0, until: 0, e }];
      const at = (n) => { // n 話目の時点の設定
        const f = Object.assign({}, e.fields); const cu = (e.custom || []).map((c) => Object.assign({}, c)); let notes = e.notes;
        rows.forEach((r) => {
          if (r.no > n) return; const k = str(r.field); const v = str(r.text);
          if (k === 'notes') { notes = v; return; }
          if (k.indexOf('custom:') === 0) { const nm = k.slice(7); const c = cu.find((x) => str(x && x.k) === nm); if (c) c.v = v; else if (v) cu.push({ k: nm, v }); return; }
          if (v) f[k] = v; else delete f[k];
        });
        return Object.assign({}, e, { fields: f, custom: cu, notes });
      };
      const out = []; if (pts[0] > 1) out.push({ from: 0, until: pts[0], e });
      pts.forEach((n, i) => out.push({ from: n, until: pts[i + 1] || 0, e: at(n) }));
      return out;
    };
    let scope = null; const within = (S, e, fn) => { scope = put.scope = scopeOf(S, K, e && e.type === 'character'); fn(); scope = put.scope = null; };
    const isWho = (c) => { const q = scope && scope.who; return !!q && (q.ent ? c.ent === q.ent : !c.ent && (c.c === q.head || q.head === '子ども' && c.c === '子')); };
    const put = (it, f, more) => {
      put.isWho = isWho; put.ownPlace = OWNPLACE; const t = it.type; if (scope && (SCOPED.test(f.key) || scope.need.length && TIMED.test(f.key))) {
        if (scope.none || scope.only && /^(?:cannot|noenter|noact|custom|pol|do):|^nomagic$/.test(f.key) || scope.skip && t !== 'character' && (/^(?:cannot|noenter|noact|custom):|^nomagic$/.test(f.key) || scope.who && /^(?:pol|do):/.test(f.key))) return f; f.scope = scope; if (t === 'place' && scope.need.length) f.scope = scope = Object.assign({}, scope, { need: scope.need.filter((n) => !n.r || !OWNPLACE.test(n.r.source)) });
        if (it.owner && t !== 'character' && /^ban:/.test(f.key)) { const q = f.scope = Object.assign({}, scope); if (t === 'org') q.who = q.who || { k: 'ent', w: it.name, ent: it.owner, i: -1 }; else if (!LAWLIKE.test(it.name + '。' + str((K.byId[it.owner].fields || {}).kind))) q.need = q.need.concat({ id: it.owner, hard: true }); }
      } Object.assign(f, { owner: it.owner, name: it.name, types: t === 'world' ? () => true : (id) => K.type(id) === t }, more || {}); if (it.from) f.from = it.from; if (it.until) f.until = it.until; if (f.gate && f.gate.global) f.gate = new RegExp(f.gate.source);
      f.id = 'f' + (facts.length + 1); f.item = it.id; f.label = it.label; f.src = it.text; facts.push(f); it.facts.push(f.id); it.how = 'rule'; return f;
    };
    /**
     * 設定の「何話から」で話の区切りごとに作り直したとき、中身が変わっていない欄は1つにまとめる。
     * （「髪」は変わらないのに、第1話からの分と第10話からの分が、一覧に2つ並ばないように）
     */
    const mergeSpans = () => {
      const gone = new Set(); const groups = new Map();
      items.forEach((it) => { if (!it.from && !it.until) return; const k = [it.owner, it.type, it.field, it.label, it.text].join('\u0001'); const l = groups.get(k); if (l) l.push(it); else groups.set(k, [it]); });
      groups.forEach((l) => {
        if (l.length < 2) return;
        l.sort((a, b) => (a.from || 0) - (b.from || 0));
        let head = l[0];
        for (let i = 1; i < l.length; i++) {
          const x = l[i];
          if ((head.until || 0) === (x.from || 0) && head.until) { head.until = x.until || 0; gone.add(x.id); x.facts.forEach((id) => gone.add(id)); } else head = x;
        }
      });
      const fById = new Map(); facts.forEach((f) => fById.set(f.id, f));
      items.forEach((it) => { if (gone.has(it.id)) return; it.facts.forEach((id) => { const f = fById.get(id); if (!f) return; if (it.from) f.from = it.from; else delete f.from; if (it.until) f.until = it.until; else delete f.until; }); });
      if (!gone.size) return;
      for (let i = items.length - 1; i >= 0; i--) if (gone.has(items[i].id)) items.splice(i, 1);
      for (let i = facts.length - 1; i >= 0; i--) if (gone.has(facts[i].id)) facts.splice(i, 1);
      items.forEach((it) => { it.facts = it.facts.filter((id) => !gone.has(id)); });
    };

    /** 設定の文を、本文と同じ読み方で読む */
    const xfeat = K.xfeat = new Set();
    const read = (text, e) => { let M = Con.findMentions(text, K.index); if (e) M = K.addWeak(text, 0, M, e.id) || M; const S = sentence(text, 0, M, { carry: e ? { id: e.id, sure: 1 } : null, xfeat }); S.setting = true; sideWord(S).forEach((w) => xfeat.add(w)); return S; };
    const ownRule = (S, it) => {
      if (!it.owner || !/^(?:place|term|org)$/.test(it.type) || !scope || scope.none || scope.skip || /簡単|容易|めったに|滅多|なかなか|普通|ふつう|ただ|すぐ|あまり|ほとんど|まだ/.test(S.str)) return;
      verbs(S).forEach((h) => { if (!h.neg || h.cond || !h.pot && !/ことは?(?:でき|許され)な/.test(S.str) || !/^[入出登上通渡開抜解使飛越触近持食飲着読乗作売買運]/.test(h.v)) return; if (h.objs.some((x) => !(scope.who && x.i === scope.who.i) && !scope.at.has(x.i) && x.ent !== it.owner && !/^(?:中|なか|内|奥|外|ここ|そこ|それ|これ)$/.test(x.c || ''))) return; put(it, cannotFact({ obj: it.name, v: h.v, ent: it.owner }), { soft: true }); });
    };
    const each = (e, field, label, text, fn) => cut(text).forEach((t) => { const it = item(e, field, label, t); const S = read(t, e); within(S, e, () => fn(S, it)); });

    const RE_LIFEKEY = /^(?:没年|死没|死亡|命日|亡くなった|享年|生年|生没|誕生年)/;
    /** 設定の文に書いてある、本人の亡くなった年・年齢・わけと、生まれた年 */
    const lifeOf = (S, it, id) => {
      if (K.undead(id) || RE_DIENOT.test(S.str) || kins(S, K).length || S.C.some((c) => /^(?:が|は|も)/.test(c.p) && c.kind === 'n' && c.ent !== id)) return; const t = (x) => ({ t: x.y * K.yearDays + (x.m ? (x.m - 1) * K.monthDays : 0) + (x.d ? x.d - 1 : 0), w: x.d ? 1 : x.m ? K.monthDays : K.yearDays, y: x.y, era: x.era || '' });
      const y = dates(S, K).filter((x) => x.y != null); const die = re(DIES, '').test(S.str) || /^(?:没年|死没|死亡|命日|亡くなった|享年)/.test(S.str); const born = re(BORN, '').test(S.str) || /^(?:生年|誕生年)/.test(S.str); const both = y.length === 2 && (die && born && S.str.search(re(BORN, '')) < S.str.search(re(DIES, '')) || /^生没/.test(S.str)); if (both) { const [b, z] = y.slice().sort((p1, p2) => p1.s - p2.s).map(t); if (!(b.t < z.t)) return; put(it, lifeFactOf({ kind: '生まれた時期', end: false, time: b })); put(it, lifeFactOf({ kind: '亡くなった時期', end: true, time: z })); const g = gapDays(z, b); put(it, diedFact({ kind: '亡くなったこと', age: [Math.max(0, Math.floor(g.lo / K.yearDays)), Math.ceil(g.hi / K.yearDays)], cause: causeOf(S.str) })); return; } if (die === born || y.length > 1) return; if (y.length) put(it, lifeFactOf({ kind: die ? '亡くなった時期' : '生まれた時期', end: die, time: t(y[0]) })); if (!die) return;
      const a = ages(S).find((x) => /^(?:で|という|の若さ|にして)/.test(S.str.slice(x.e)) && !x.rel); const n = re(`享年(${NUM})`, '').exec(S.str); const cause = causeOf(S.str); if (a || n || cause.length) put(it, diedFact({ kind: '亡くなったこと', age: a ? [a.lo, a.hi] : n ? [toNum(n[1]) - 1, toNum(n[1])] : null, cause }));
    };

    // ───── 人物 ─────
    const POSTS = (it, S, m) => { const former = /元(?:[一-龠ァ-ヴー]{0,12})?$/.test(S.str.slice(0, m.index)) || /かつて|以前/.test(S.str.slice(0, m.index)); if (former) put(it, formerFact((m[1] || '') + m[2])); else put(it, labelFact('役職', 'post:' + m[2], RE_POST, m[0], (x, val) => (x[2] !== m[2] ? '' : x[0] === val ? 'same' : 'bad'))); };
    function person(e) {
      const F = e.fields; const id = e.id; const types = { types: K.isPerson }; const custom = (e.custom || []).filter((c) => c && str(c.k) && str(c.v));
      const whole = [F.looks, F.height].concat(custom.filter((c) => /身長|体格|体型|外見/.test(c.k)).map((c) => c.v)).map(str).join('。');
      const metre = (() => { const t = str(F.height) || (custom.find((c) => /身長/.test(c.k)) || {}).v; if (!t) return 0; const S = read(str(t), e); const l = lengths(S, K)[0]; if (l) return l.v; const n = toNum((/[0-9０-９〇一二三四五六七八九十百]+/.exec(str(t)) || [''])[0]); return n >= 60 && n <= 300 ? n / 100 : 0; })();
      const adult = !K.age[id] || K.age[id].min >= 16; const g = K.gender[id];
      let tall = all(TALL, whole).length ? 1 : all(SHORT, whole).length ? -1 : 0; if (!tall && metre && adult) tall = metre >= (g === '女' ? 1.7 : 1.8) ? 1 : metre <= (g === '女' ? 1.5 : 1.6) ? -1 : 0;
      const else1 = (S) => S.M.some((x) => x.entryId && x.entryId !== id && K.isPerson(x.entryId)) || S.C.some((c) => !c.ent && isSubj(c) && isPerson(c) && /^(?:は|が|も)/.test(c.p));
      const own = (S, pos) => { const o = ownerOf(S, pos, types); return !o || (!o.other && o.id === id) || (!!o.other && !else1(S)); };
      const kin = { sib: null, child: null, sp: null }; const family = (cls, it) => (kin[cls] = kin[cls] || { none: false, has: {}, it });

      /** 自由に書いた文から読めること */
      const gist = (S, it, only) => {
        if (/(?:かもしれ|らしい|という噂|と噂|だろう|夢を見)/.test(S.str)) return;
        const past = S.past;
        sideFeats(S).forEach((h) => { if (own(S, h.ss)) put(it, sideFact({ feat: h.feat, side: h.side, part: h.part, lame: h.feat === '不調' || LAME.test(S.str.slice(h.se)) })); });
        all(/(左|右|両)利き|利き(?:手|腕)(?:は|が)?、?(左|右)/g, S.str).forEach((m) => { if (own(S, m.index)) put(it, handFact(m[1] || m[2])); });
        colors(S).forEach((h) => { const h0 = h.heads[0]; if (!h0 || h.direct || !own(S, h.s) || h.type === 'adv' || /^(?:魔法|空|海|月|太陽|竜|石|鉱石)$/.test(norm(h0))) return; const par = /^(?:縁|柄|紐|石|飾り|布)$/.test(norm(h0)) ? h.heads[1] : null; put(it, colorFact(h.g, HAIR.test(h0) ? '髪' : h0, false, par), RE_CLOTHES.test(h0) ? { soft: true } : null); });
        if (/単眼|一つ目|隻眼|片目(?:を|が)/.test(S.str)) put(it, countFact({ ctr: 'つ', n: 1, lo: 1, hi: 1 }, '目'));
        counts(S).forEach((x) => { const h = (x.after[0] && x.after[0]) || x.before; if (!h || !own(S, x.s)) return; const n0 = norm(h); if (RE_BODY.test(n0)) put(it, countFact({ ctr: x.ctr, n: x.n, lo: x.lo, hi: x.hi }, n0)); });
        shapes(S).forEach((h) => { if (own(S, h.s)) put(it, shapeFact(h.part, h.ax, h.v)); });
        skins(S).forEach((h) => { if (own(S, h.s)) put(it, skinFact(h.v)); });
        BUILD.forEach(([k, w]) => { const m = new RegExp(w).exec(S.str); if (m && own(S, m.index) && !/^(?:木|柱|腕|枝|声|道|川|綱|首|月|剣)/.test(S.str.slice(m.index + m[0].length))) put(it, buildFact(k)); });
        if (RE_BIG.test(S.str) && own(S, S.str.search(RE_BIG))) put(it, buildFact('大'));
        if (it.field !== 'hair') { hairs(S).forEach((h) => { if (own(S, h.s) && !past) put(it, hairFact(h.n)); }); }
        if (tall && it.field !== 'height' && (all(TALL, S.str).length || all(SHORT, S.str).length)) put(it, heightFact(metre, tall, adult ? g || '男' : ''));
        // 亡くなった家族・いる家族・いない家族
        const ks = kins(S, K); const dead = ks.filter((k) => RE_DEATH.test(S.str) && !k.named && (!k.id || k.id === id || k.id === null));
        dead.forEach((k) => {
          if (/^[父母]$/.test(k.kin) && dead.some((x) => x !== k && /^を/.test(x.p)) && !/^(?:を|が|は|も|と)/.test(k.p) || dead.length > 1 && /^(?:に|の)/.test(k.p) && dead.some((x) => x !== k && /^を/.test(x.p))) return;
          if (!/^(?:父|母|両親)$/.test(k.kin)) { if (KCLASS[k.kin] === 'sp') { const q = family('sp', it); q.none = true; q.dead = true; } return; } if (k.kin === '両親' && dead.some((x) => x !== k && /^[父母]$/.test(x.kin))) return;
          let age = null; let ago = null; const a = ages(S)[0] || tsuAges(S)[0]; if (a && !a.rel) age = a.lo; if (age == null) { const y0 = new RegExp(`(?<![第0-9０-９〇零一二三四五六七八九十百千万])(${NUMS})(?:つ|歳|才)?(?=の(?:とき|時|頃|ころ|年|春|夏|秋|冬))`).exec(S.str); if (y0) { const n0 = toNum(y0[1]); if (n0 > 0 && n0 < 80) age = n0; } } const y = spans(S).find((x) => /^年/.test(x.u) && /^(?:も|ほど)?前/.test(S.str.slice(x.e))); if (y) ago = y.n;
          const now = K.age[id]; if (age == null && ago != null && now) age = Math.round((now.min + now.max) / 2 - ago); else if (age != null && ago == null && now) ago = Math.round((now.min + now.max) / 2 - age);
          put(it, deadFact({ kin: k.kin, age, ago, cause: causeOf(S.str) }));
        });
        if (/離婚|別れた(?:妻|夫)|元(?:妻|夫)|独身|未婚|独り身|ひとり身|一人身|独り者|ひとり者|天涯孤独|結婚(?:は)?して(?:は)?いな/.test(S.str)) family('sp', it).none = true; else if (/結婚して|既婚|所帯を?持|妻帯/.test(S.str)) family('sp', it);
        all(RE_ONLY, S.str).forEach((m) => { if (own(S, m.index)) family('sib', it).none = true; });
        if (/跡取り(?:が|は|も)(?:い(?:な|ま)|な)|子ども?は(?:い(?:な|ま)|な)|子供は(?:い(?:な|ま)|な)|子宝に恵まれな/.test(S.str)) family('child', it).none = true;
        ks.forEach((k) => {
          const cls = KCLASS[k.kin]; if (!cls || cls === 'par' || dead.includes(k) || k.id && k.id !== id || /いな|別れ|離婚|亡/.test(S.str) || /^(?:元|前|亡|商家|農家)$/.test((S.C[k.i - 1] || {}).c || '') || all(RE_ONLY, S.str).length || past) return;
          if (births(S, K).some((b) => b.what === 'home' && k.s >= b.s - 1 && k.s <= b.e)) return;
          const n = counts(S).find((x) => x.ctr === '人' && (x.beforeAt === k.i || x.s >= k.e && x.s - k.e <= 5 || k.s >= x.e && k.s - x.e <= 2)); family(cls, it).has[k.kin] = { n: n ? n.n : 0 };
        });
        if (it.field !== 'custom' || !RE_LIFEKEY.test(it.label)) lifeOf(S, it, id);
        lives(S).forEach((h) => { if (!past) put(it, liveFact(h)); });
        births(S, K).forEach((h) => { if (h.o && h.o.id && h.o.id !== id) return; put(it, bornFact({ what: h.what === 'home' ? 'born' : h.what, place: h.place, word: h.word, trade: h.trade })); });
        const cl = classOf(S.str); if (cl) put(it, classFact(cl));
        traits(S).forEach((h) => { if (own(S, h.s) && !past && !/(?:元は|もとは|もともとは|かつては|昔は|以前は)(?!.*今は)/.test(S.str.slice(0, h.s))) put(it, traitFact(h.ax, h.v)); });
        likes(S).forEach((h) => { if (own(S, h.s) && !past && h.obj.length <= 16) put(it, likeFact(h.obj, h.pol, h.w)); });
        verbs(S).forEach((h) => {
          if (h.cond || h.past || past || !own(S, h.vs) || /^(?:分|知|覚|違|変|限|関|構|言え)$/.test(h.v) || h.neg && /^(?:手放|手離|欠か?|離|やめ|止|辞|切)$/.test(h.v)) return; /* 「手放せない」は、好きなこと */ const obj = h.objs.find((x) => /^(?:を|が|は|も|の)/.test(x.p) && !x.ent && !isPerson({ c: x.c, t: '', kind: 'n' })) || (/^(?:乗|触|登|潜|入|勝|耐|近|近寄|近づ|逆ら)$/.test(h.v) && h.objs.find((x) => /^に/.test(x.p) && !x.ent)); const o = obj ? obj.w || obj.c : '';
          if (!o && EVERYDAY.test(h.v) && !/決して|けっして|絶対|一切|いっさい|まったく|全く|めったに|滅多に|ほとんど|一度も|いつも|ふだん|普段/.test(S.str)) return; // 「出て来ない」「言わない」だけでは、その場のこと
          if (h.neg) { if (h.v === 'つ' && !/嘘|うそ/.test(o)) return; if (h.v === 'する' || h.v === 'でき' && !o) return; const lead = obj && S.C[obj.i - 1]; put(it, doFact({ v: h.v, obj: o, neg: true, pot: h.pot, rare: /めったに|滅多に|ほとんど|あまり|あんまり/.test(S.str), adj: lead && lead.kind === 'v' && lead.t === 'い' ? lead.c : '' })); } else if (h.pot && h.v !== 'でき') put(it, doFact({ v: h.v, obj: o, neg: false, pot: true }));
        });
        // 札（職業・役職・教科・学年・血液型・階級・種族）
        const tag = (r, f) => all(r, S.str).forEach((m) => { if (inEnt(S, m.index, m.index + m[0].length) && r !== RE_POST) return; if (!only || only.test(m[0])) f(m); });
        if (!past) {
          tag(RE_SUBJ, (m) => put(it, labelFact('教科', 'subj', RE_SUBJ, m[1], (x, v) => (x[1] === v ? 'same' : 'bad'))));
          tag(RE_KUMI, (m) => put(it, labelFact('クラス', 'kumi', RE_KUMI, Z2H(m[2]), (x, v) => (Z2H(x[2]) === v || toNum(x[2]) > 0 && toNum(x[2]) === toNum(v) ? 'same' : 'bad'))));
          tag(RE_GRADE, (m) => put(it, labelFact('学年', 'grade', RE_GRADE, toNum(m[1]), (x, v) => (toNum(x[1]) === v ? 'same' : 'bad'))));
          tag(RE_BLOOD, (m) => put(it, labelFact('血液型', 'blood', RE_BLOOD, Z2H(m[1]), (x, v) => (Z2H(x[1]) === v ? 'same' : 'bad'))));
          tag(RE_RANK, (m) => put(it, labelFact('階級', 'rank:' + m[2], RE_RANK, m[1], (x, v) => (!(x[2].startsWith(m[2]) || m[2].startsWith(x[2])) ? '' : x[1] === v ? 'same' : 'bad'))));
          const occ = all(RE_OCC, S.str).filter((m) => !/^元|元$/.test(S.str.slice(Math.max(0, m.index - 1), m.index)) && own(S, m.index))[0]; const c1 = occ ? occClass(occ[0]) : all(RE_GRADE, S.str).length ? '学' : '';
          if (c1) put(it, labelFact('職業', 'occ', RE_OCC, occ ? occ[0] : '', (x, v) => { const c = occClass(x[0]); if (c !== c1) return 'bad'; if (!v || x[0] === v) return 'same'; if (c === '学') return x[0].slice(-3) === v.slice(-3) || (/高校生|高生$/.test(x[0]) && /高校生|高生$/.test(v)) ? 'same' : 'bad'; return x[0].includes(v) || v.includes(x[0]) || /会社員|サラリーマン/.test(x[0] + v) || /医/.test(x[0]) && /医/.test(v) ? 'same' : 'maybe'; }));
          all(RE_CLUB, S.str).forEach((m) => { if (/部活|部員|北部|南部|東部|西部|内部|外部|一部|全部|細部|上部|下部|腹部|頭部|胸部|本部|支部|幹部|学部|中央部/.test(m[1]) || !own(S, m.index)) return; put(it, clubFact(m[1])); });
        }
        all(RE_POST, S.str).forEach((m) => { if (own(S, m.index)) POSTS(it, S, m); });
        keeps(S).forEach((h) => put(it, keepFact({ from: h.from, how: h.how, head: h.head })));
      };

      if (str(F.role)) each(e, 'role', '役割', F.role, (S, it) => gist(S, it));
      if (g) put(item(e, 'gender', '性別', F.gender), genderFact(g)); else if (str(F.gender)) item(e, 'gender', '性別', F.gender);
      if (str(F.age)) { const it = item(e, 'age', '年齢', F.age); if (K.age[id]) { put(it, ageFact(K.age[id])); put(it, relAgeFact()); } }
      if (str(F.birthday)) { const it = item(e, 'birthday', '誕生日', F.birthday); const d = dates(read(str(F.birthday).replace(/^(\d{1,2})[/.／](\d{1,2})$/, '$1月$2日'), e), K)[0]; if (d && d.m) put(it, birthFact({ m: d.m, d: d.d })); }
      if (str(F.height)) { const it = item(e, 'height', '身長', F.height); if (metre || tall) put(it, heightFact(metre, tall, adult ? g || '男' : '')); }
      if (str(F.firstPerson)) item(e, 'firstPerson', '一人称', F.firstPerson, 'old');
      if (str(F.speech)) item(e, 'speech', '口調・口癖', F.speech);
      const race = str(F.race) || str((custom.find((c) => /種族/.test(c.k)) || {}).v); const RACE = re(`(?:${RACES.split('|').sort((a, b) => b.length - a.length).join('|')})(?![一-龠])`); const human = (w) => (/^(?:人間|ヒト|人族|普通の人)/.test(w) ? '人間' : w);
      const raceFact = (it, v) => { const m = new RegExp(RACE.source).exec(v); const word = human(m ? m[0] : v); if (word.length > 8) return; const fam = m ? RACE : re(`${RACE.source}|${esc(word)}`); put(it, labelFact('種族', 'race', fam, word, (x, w) => { const a = human(x[0]); return a === w || a.includes(w) || w.includes(a) ? 'same' : 'bad'; })); };
      if (str(F.race)) raceFact(item(e, 'race', '種族', F.race), race);
      if (str(F.lifespan)) { const it = item(e, 'lifespan', '平均寿命', F.lifespan); const S = read(str(F.lifespan), e); const y = spans(S).find((x) => /^年/.test(x.u)); const n = y ? null : toNum((/[0-9０-９一二三四五六七八九十百千万]+/.exec(str(F.lifespan)) || [''])[0]); const d = y ? { lo: y.lo, hi: y.hi } : n > 0 ? { lo: n * 365, hi: n * 365 } : null; if (d && race) put(it, lifeFact(d, human(race))); }
      [['humanRace', '人種'], ['ethnic', '民族']].forEach(([k, l]) => { if (str(F[k])) each(e, k, l, F[k], (S, it) => { gist(S, it); if (str(F[k]).length <= 8) put(it, folkFact(k, str(F[k]))); }); });
      if (str(F.nation)) { const it = item(e, 'nation', '国籍', F.nation); const list = NS.People && NS.People.split ? NS.People.split(str(F.nation)) : str(F.nation).split(/[／、]/).map(str).filter(Boolean); put(it, nationFact(list.map((x) => (NS.People && NS.People.bare ? NS.People.bare(x) : x)))); }
      if (str(F.hair)) { const it = item(e, 'hair', '髪', F.hair); const hv = str(F.hair).replace(/栗毛/g, '栗色の髪'); const S = read(hv, e); const c = Con.colorGroupsIn(hv); if (c && c.size) put(it, colorFact(c, '髪')); const hl = hairs(S).slice(0, 1).map((h) => h.n); if (!hl.length) { if (/セミロング/.test(hv)) hl.push(3); else if (/ショート/.test(hv)) hl.push(1); else if (/ロング/.test(hv)) hl.push(4); } hl.forEach((n) => put(it, hairFact(n))); }
      if (str(F.eyes)) { const it = item(e, 'eyes', '瞳', F.eyes); const c = Con.colorGroupsIn(str(F.eyes)); if (c && c.size && !/左右|オッドアイ|右目|左目|片目/.test(F.eyes)) put(it, colorFact(c, '目')); const S = read(str(F.eyes), e); shapes(S).forEach((h) => put(it, shapeFact(h.part, h.ax, h.v))); if (/切れ長|つり目|吊り目|たれ目|垂れ目/.test(F.eyes)) put(it, shapeFact('目', '目の形', /たれ|垂れ/.test(F.eyes) ? -1 : 1)); }
      each(e, 'looks', '外見の特徴', F.looks, gist); each(e, 'personality', '性格', F.personality, gist); each(e, 'background', '経歴', F.background, gist);
      each(e, 'goal', '目的・動機', F.goal, () => {});
      if (str(F.origin) && F.origin !== '') { const it = item(e, 'origin', '出自', { native: 'その世界・時代の生まれ', reborn: '異世界転生（前世の記憶がある）', transfer: '異世界転移・召喚（体ごと来た）', time: '過去・未来から来た（時間移動）', reverse: '異世界から地球・日本へ来た' }[F.origin] || F.origin); put(it, originFact(F.origin)); }
      if (str(F.originWorld)) each(e, 'originWorld', '元の世界・前世', F.originWorld, () => {});
      if (str(F.arrival)) item(e, 'arrival', '転生・転移した時期', F.arrival);
      (e.gifts || []).forEach((x) => { if (!x || !str(x.name)) return; each(e, 'gift', 'ギフト「' + str(x.name) + '」', [x.effect, x.limit, x.cost].map(str).filter(Boolean).join('。') || str(x.name), (S, it) => { limits(S).forEach((h) => { if (h.only || /一度|一回/.test(S.str)) put(it, skillLimitFact(str(x.name), { per: h.per, n: h.n })); }); }); });
      custom.forEach((c) => {
        const k = str(c.k); const v = str(c.v); if (/種族/.test(k) && !str(F.race)) { raceFact(item(e, 'custom', k, v), v); return; }
        if (/利き/.test(k)) { const it = item(e, 'custom', k, v); const m = /左|右|両/.exec(v); if (m) put(it, handFact(m[0])); return; }
        if (/血液型/.test(k)) { const it = item(e, 'custom', k, v); const m = /AB|A|B|O/i.exec(Z2H(v)); if (m) put(it, labelFact('血液型', 'blood', RE_BLOOD, m[0].toUpperCase(), (x, w) => (Z2H(x[1]) === w ? 'same' : 'bad'))); return; }
        if (/部活|クラブ|サークル/.test(k) && /部/.test(v)) { put(item(e, 'custom', k, v), clubFact(v.replace(/[（(].*$/, ''))); return; }
        if (/通学|通勤|交通/.test(k)) { const it = item(e, 'custom', k, v); const b = ridesIn(v)[0]; if (b) put(it, commuteFact(b)); return; }
        if (/誕生日|生年月日/.test(k) && !str(F.birthday)) { const it = item(e, 'custom', k, v); const d = dates(read(v, e), K)[0]; if (d && d.m) put(it, birthFact({ m: d.m, d: d.d })); return; }
        const pol = /アレルギー|苦手|嫌い|きらい|弱いもの|天敵/.test(k) ? -1 : /好物|好き|特技|得意|趣味/.test(k) ? 1 : 0;
        each(e, 'custom', k, v, (S, it) => { if (RE_LIFEKEY.test(k)) lifeOf(read(/^享年/.test(k) ? `享年${S.str.replace(/^享年/, '')}` : `${k} ${S.str}`, e), it, id); if (pol) S.str.split(/[、・,，と]/).map(str).filter((x) => x && x.length <= 10).forEach((w) => put(it, likeFact(w, pol))); gist(S, it); });
      });
      each(e, 'notes', 'メモ', e.notes, gist);
      if (e.appear && e.appear.until > 0) put(item(e, 'appear', '登場範囲', `第${e.appear.from || 1}話〜第${e.appear.until}話${str(e.appear.reason) ? '（' + str(e.appear.reason) + '）' : ''}`), exitFact(+e.appear.until, str(e.appear.reason))); else if (e.appear && e.appear.from > 1) item(e, 'appear', '登場範囲', `第${e.appear.from}話から`, 'old');
      // 人物どうしの関係
      (e.relations || []).forEach((r) => {
        if (!r || !K.byId[r.targetId]) return; const other = K.name(r.targetId); const it = item(e, 'relation', '関係', `${other}${str(r.note) ? '：' + str(r.note) : ''}${str(r.calls) ? `（呼び方：${str(r.calls)}）` : ''}`, str(r.calls) ? 'old' : 'ai'); it.to = r.targetId; if (!K.isPerson(r.targetId)) return;
        const ws = relWords(r.note); if (ws.length) put(it, relFact(r.targetId, ws)); if (!/まだ|これから|知らな|面識(?:は|が)な/.test(str(r.note))) put(it, metFact(r.targetId), { soft: false });
        ws.forEach((w) => { const cls = KCLASS[w]; if (cls && cls !== 'par') { const k = family(cls, it); k.has[w] = k.has[w] || { n: 0 }; } });
      });
      ['sib', 'child', 'sp'].forEach((c) => { const k = kin[c]; if (k) put(k.it, kinFact(c, { none: k.none && !Object.keys(k.has).length, has: k.has })); });
    }

    // ───── 場所 ─────
    function place(e) {
      const F = e.fields; const id = e.id; const types = { types: (x) => K.type(x) === 'place' }; const custom = (e.custom || []).filter((c) => c && str(c.k) && str(c.v)); const own = (S, pos) => { const o = ownerOf(S, pos, types); return !o || (!o.other && o.id === id); };
      const sea = /港|海辺|海沿い|漁村|漁師町/.test(str(F.kind) + K.name(id)) || /海に(?:面(?!していな|しておら|しては)|臨(?!んでいな))|海沿い|港が(?!な)/.test([F.climate, F.desc].map(str).join('。')); const inland = /内陸|海(?:から遠|が(?:ない|見えな)|に(?:は)?面して(?:は)?いな)/.test([F.climate, F.desc].map(str).join('。'));
      const gist = (S, it) => {
        if (/(?:かもしれ|らしい|という噂|と噂)/.test(S.str)) return;
        bearings(S, K).forEach((b) => { if (b.id && b.id !== id) { if (b.ref === id && !b.center) put(it, dirFact({ ref: id, deg: b.deg, owner: b.id }), { owner: b.id, name: K.name(b.id) }); return; } put(it, dirFact({ ref: b.ref, deg: b.deg, center: b.center, other: b.other, owner: id })); });
        const bare = /^(.{1,12}?)の(北東|北西|南東|南西|北|南|東|西)(?:側|隣)?。?$/.exec(S.str); if (bare && !it.facts.length) { const m = S.M[0]; if (m && m.entryId && m.start === 0) put(it, dirFact({ ref: m.entryId, deg: DEG[bare[2]], owner: id })); }
        const lead = /^(北東|北西|南東|南西|北|南|東|西)の(?:大国|小国|国|島|果て|辺境|端|外れ|山|森|砂漠|街|町|村)/.exec(S.str); if (lead && !it.facts.length) put(it, dirFact({ ref: null, deg: DEG[lead[1]], owner: id }));
        trips(S, K).forEach((t) => { put(it, tripFact({ a: t.a, b: t.b, by: t.by, kind: t.kind, lo: t.lo, hi: t.hi })); });
        weathers(S).forEach((h) => put(it, climFact(h.ax, h.v, /一年中|いつも|年中|常に|決して|冬でも|めったに|降らない|降らず/.test(S.str))));
        counts(S).forEach((x) => { if (x.n === 1 && /^も(?!の)/.test(S.str.slice(x.e)) && NEG.test(S.str.slice(x.e) + '。')) return; const h = (x.after[0] && !S.C[Math.min(x.i + 1, S.C.length - 1)].ent ? x.after[0] : '') || x.before || ''; if (/^(?:回|度|文字|？)$/.test(x.ctr) || !own(S, x.s) && !(x.ctr === '人' && RE_FOLKC.test(h))) return; if (x.ctr === '人') { put(it, countFact({ ctr: '人', n: x.n, lo: x.lo, hi: x.hi }, h || '人口')); return; } if (!h && !/^(?:席|階建|層|軒|部屋|室)$/.test(x.ctr)) return; put(it, countFact({ ctr: x.ctr, n: x.n, lo: x.lo, hi: x.hi }, h || x.ctr)); });
        const fl = new RegExp(`(?:全(?:部で)?|地上)(${NUM})(?:階|層)`).exec(S.str); if (fl && own(S, fl.index)) { const n = toNum(fl[1]); put(it, countFact({ ctr: '階建', n, lo: n, hi: n }, '階建')); }
        lengths(S, K).forEach((h) => { const k = measOf(S, h); if (k && k !== '距離') put(it, measFact(k, h.v)); });
        colors(S).forEach((h) => { const h0 = h.heads[0]; if (!h0 || h.direct && h.direct !== id || !own(S, h.s) || h.type === 'adv') return; const mark = h.heads.find((x) => /塔|灯台|壁|屋根|門|旗|城|橋|制服|暖簾|看板|扉|石畳|砂|花/.test(x)) || h0; put(it, colorFact(h.g, mark)); });
        all(/(城壁|港|城|神殿|市場|温泉|教会|図書館|大学|鐘楼|灯台|駅|空港|病院|学校|川|海|橋|地下室|屋上|プール|噴水|闘技場|魔法学院|ギルド)(が|も|は|に囲|を)(?:、)?([^、。]{0,8})/g, S.str).forEach((m) => { const none = /^(?:ひとつ|一つ)?も?(?:な(?!ら|が)|存在しな)/.test(m[3]); if (!none && m[2] !== 'に囲' && !/^(?:あ[るりっ]|建|そび|立|並|広が|名物|有名)/.test(m[3])) return; if (!own(S, m.index) || inEnt(S, m.index, m.index + m[1].length)) return; put(it, hasFact(m[1], !none)); });
        S.C.forEach((c, i) => { const r = !c.ent && rulerIn(c.c); if (r && /^が(?:、)?/.test(c.p) && S.C[i + 1] && /^(?:治|統|支配)/.test(S.C[i + 1].c)) put(it, rulerFact(r)); });
        spotsIn(S.str).forEach((h) => put(it, spotFact(h.k, h.v)));
        const sc = RE_SCHED.exec(S.str); const wd = wdays(S.str); if (sc && wd.length) put(it, dayFact(schedOf(sc[0]), wd.map((x) => x.d)));
        all(RE_SEA, S.str).forEach((m) => { if (own(S, m.index)) put(it, seaFact(!!m[2])); });
        S.C.forEach((c) => { if (c.ent && c.ent !== id && K.type(c.ent) === 'place' && /^にある/.test(c.t)) put(it, insideFact(c.ent)); });
      };
      if (str(F.kind)) { const it = item(e, 'kind', '種類', F.kind); const k = classIn(PKIND, str(F.kind).split(/[、・／（(]/)[0]); if (k) put(it, kindFact(PKIND, k, str(F.kind), { sea: sea || /港/.test(str(F.kind)) })); if (sea) put(it, seaFact(true)); else if (inland) put(it, seaFact(false)); if (/学校|高校|中学|小学|大学/.test(str(F.kind) + K.name(id))) { const w = /高校|高等学校/.test(K.name(id)) ? '高校生' : /中学/.test(K.name(id)) ? '中学生' : ''; if (w) it.school = w; } }
      if (K.byId[F.parent]) put(item(e, 'parent', '所在地・所属', K.name(F.parent)), insideFact(F.parent));
      each(e, 'climate', '気候・地理', F.climate, gist);
      if (str(F.population)) { const it = item(e, 'population', '人口・規模', F.population); const S = read(str(F.population), e); const x = counts(S).find((c) => c.ctr === '人'); const hh = x ? null : counts(S).find((c) => /^(?:世帯|戸|軒|家族)$/.test(c.ctr)); if (hh) put(it, countFact({ ctr: hh.ctr, n: hh.n, lo: hh.lo, hi: hh.hi }, hh.ctr)); const n = x || hh ? null : toNum((/[0-9０-９〇一二三四五六七八九十百千万億,，]+/.exec(str(F.population)) || [''])[0].replace(/[,，]/g, '')); if (x) put(it, countFact({ ctr: '人', n: x.n, lo: x.lo, hi: x.hi }, x.before && !POP.test(x.before) && x.before.length <= 5 ? x.before : '人口')); else if (n > 0) put(it, countFact({ ctr: '人', n, lo: n, hi: n }, '人口')); gist(S, it.facts.length ? item(e, 'population', '人口・規模', F.population) : it); if (!items[items.length - 1].facts.length && items[items.length - 1].field === 'population' && items[items.length - 2].field === 'population') items.pop(); }
      each(e, 'desc', '説明', F.desc, gist); custom.forEach((c) => each(e, 'custom', str(c.k), /休/.test(c.k) ? `${str(c.k)}は${str(c.v)}` : str(c.v), gist)); each(e, 'notes', 'メモ', e.notes, gist);
    }

    // ───── 用語・アイテム ─────
    function term(e) {
      const F = e.fields; const id = e.id; const kind = str(F.kind); const custom = (e.custom || []).filter((c) => c && str(c.k) && str(c.v)); const cls = classIn(TKIND, kind.split(/[、・／（(]/)[0]); const own = (S, pos) => { const o = ownerOf(S, pos, { types: (x) => K.type(x) === 'term' }); return !o || (!o.other && o.id === id); };
      const selfish = (w) => !w || K.selfWords[id].has(w) || (cls && classIn(TKIND, w) === cls);
      const gist = (S, it) => {
        if (/(?:かもしれ|らしい|という噂|と噂)/.test(S.str)) return;
        const lastN = S.C[S.C.length - 1]; const ends = lastN && lastN.kind === 'n' && !lastN.t && !lastN.ent ? lastN.c : '';
        colors(S).forEach((h) => { if (h.type === 'adv' || !own(S, h.s)) return; if (h.type === 'pred' && !h.heads.length || h.heads.some(selfish) || ends && h.heads.some((w) => w === ends || norm(w) === norm(ends))) put(it, colorFact(h.g, '', true, null, h.heads.filter((w) => w && w.length > 1 && !/^(?:もの|もの達)$/.test(w)))); else if (h.heads[0]) put(it, colorFact(h.g, h.heads[0])); });
        counts(S).forEach((x) => { if (!own(S, x.s) || /^(?:回|度|人)$/.test(x.ctr) || /そろ|揃|集|必要|かか/.test(S.str.slice(x.e))) return; const heads = x.after.concat(x.before || []); if (!heads.length || heads.some(selfish)) put(it, countFact({ ctr: x.ctr, n: x.n, lo: x.lo, hi: x.hi }, '', true)); else put(it, countFact({ ctr: x.ctr, n: x.n, lo: x.lo, hi: x.hi }, heads[0])); });
        lengths(S, K).forEach((h) => { const k = measOf(S, h); if (k && k !== '距離') put(it, measFact(k, h.v)); });
        limits(S).forEach((h) => { if (h.only || /限|使え/.test(S.str)) put(it, limitFact({ per: h.per, n: h.n, ctr: h.ctr })); });
        all(RE_NEED, S.str).forEach((m) => { const n = toNum(m[1]); if (n > 1) put(it, needFact({ ctr: m[2], n })); });
        S.str.split(/(?<=[。])/).forEach((t) => { const m = RE_WHEN.exec(t.replace(/。$/, '')); if (!m) return; const neg = /(?:な(?:い|けれ)|ず)$/.test(m[1]) || /ないと|なければ/.test(t); const trig = stems(m[1]).slice(0, 2); if (!trig.length) return; outcomes(m[2]).slice(0, 2).forEach((h) => put(it, resultFact({ trig, ax: h.ax, v: h.v, neg }))); });
        verbs(S).forEach((h) => { if (h.cond || h.past || !own(S, h.vs) || h.v === 'する' || /そろ|揃|集|知|分/.test(h.v)) return; const obj = h.objs.find((x) => /^(?:を|が|は|も|に)/.test(x.p) && !x.ent); const o = obj ? obj.w || obj.c : ''; if (h.neg && (h.pot || /決して|けっして|絶対/.test(S.str)) && o && !/度|回/.test(o)) put(it, doFact({ v: h.v, obj: o, neg: true, pot: true })); });
      };
      if (kind) { const it = item(e, 'kind', '分類', kind); if (cls) put(it, kindFact(TKIND, cls, kind, {})); }
      each(e, 'desc', '説明', F.desc, gist); each(e, 'rule', '制約・ルール', F.rule, gist); custom.forEach((c) => each(e, 'custom', str(c.k), str(c.v), gist)); each(e, 'notes', 'メモ', e.notes, gist);
    }

    // ───── 組織 ─────
    function org(e) {
      const F = e.fields; const id = e.id; const custom = (e.custom || []).filter((c) => c && str(c.k) && str(c.v)); const own = (S, pos) => { const o = ownerOf(S, pos, { types: (x) => K.type(x) === 'org' }); return !o || o.id === id || (!!o.other && !S.M.some((x) => x.entryId && x.entryId !== id)); };
      const gist = (S, it) => {
        counts(S).forEach((x) => { if (!own(S, x.s) || /^(?:回|度)$/.test(x.ctr)) return; const h = x.after[0] || x.before || ''; put(it, countFact({ ctr: x.ctr, n: x.n, lo: x.lo, hi: x.hi }, h || (x.ctr === '人' ? '総勢' : x.ctr))); });
        { const m = /(?:全員|みな|皆|だれもが|誰もが|そろって)[^。]{0,8}(左|右)利き/.exec(S.str); if (m) put(it, handFact(m[1])); }
        colors(S).forEach((h) => { const h0 = h.heads[0]; if (!h0 || h.direct || h.type === 'adv' || !own(S, h.s)) return; put(it, colorFact(h.g, /服/.test(h.heads.join('')) ? '制服' : h0)); });
        spotsIn(S.str).forEach((h) => put(it, spotFact(h.k, h.v))); const sc = RE_SCHED.exec(S.str); const wd = wdays(S.str); if (sc && wd.length) put(it, dayFact(schedOf(sc[0]), wd.map((x) => x.d)));
        S.C.forEach((c) => { if (c.ent && K.type(c.ent) === 'place' && RE_BASE.test(S.str)) put(it, baseFact(c.ent)); });
        S.C.forEach((c, i) => { if (!c.ent || !K.isPerson(c.ent)) return; const n = S.C[i + 1]; const p = S.C[i - 1]; if ((/^が/.test(c.p) && n && n.c === '率') || (p && new RegExp(`^(?:${LEAD})$`).test(p.c) && /^(?:の|は|)$/.test(p.t))) put(it, leadFact(c.ent)); });
      };
      if (str(F.kind)) item(e, 'kind', '種類', F.kind);
      if (K.byId[F.base]) put(item(e, 'base', '拠点', K.name(F.base)), baseFact(F.base)); if (K.byId[F.leader]) put(item(e, 'leader', '代表者', K.name(F.leader)), leadFact(F.leader));
      each(e, 'members', '主な構成員', F.members, gist); each(e, 'desc', '説明', F.desc, gist); custom.forEach((c) => each(e, 'custom', str(c.k), /休|活動|練習|会合/.test(c.k) ? `${str(c.k)}は${str(c.v)}` : str(c.v), gist)); each(e, 'notes', 'メモ', e.notes, gist);
    }

    // ───── 生物 ─────
    function creature(e) {
      const F = e.fields; const id = e.id; const custom = (e.custom || []).filter((c) => c && str(c.k) && str(c.v)); const own = (S, pos) => { const o = ownerOf(S, pos, { types: (x) => K.type(x) === 'creature' }); return !o || o.id === id || (!!o.other && !S.M.some((x) => x.entryId && x.entryId !== id)); };
      const gist = (S, it) => {
        if (/(?:かもしれ|らしい|という噂|と噂)/.test(S.str)) return;
        colors(S).forEach((h) => { const h0 = h.heads[0]; if (h.type === 'adv' || !own(S, h.s)) return; if (!h0) { if (it.field === 'looks') put(it, colorFact(h.g, '', true)); return; } if (/^(?:体|全身|からだ|姿)$/.test(h0)) put(it, colorFact(h.g, '', true)); put(it, colorFact(h.g, h0)); });
        counts(S).forEach((x) => { const h = x.after[0] || x.before || ''; if (!own(S, x.s) || /^(?:回|度|人)$/.test(x.ctr)) return; if (!h || K.selfWords[id].has(h)) put(it, countFact({ ctr: x.ctr, n: x.n, lo: x.lo, hi: x.hi }, '', true)); else if (RE_BODY.test(norm(h)) || /^(?:卵|子|仔|子ども)$/.test(h)) put(it, countFact({ ctr: x.ctr, n: x.n, lo: x.lo, hi: x.hi }, norm(h))); });
        all(/(目|耳|角|翼|尾|足|手|牙|口|鼻|鱗|毛|声)(?:は|が|も)な(?:い|く)/g, S.str).forEach((m) => { if (own(S, m.index)) put(it, hasFact(m[1], false)); });
        shapes(S).forEach((h) => { if (own(S, h.s)) put(it, shapeFact(h.part, h.ax, h.v)); }); sideFeats(S).forEach((h) => put(it, sideFact({ feat: h.feat, side: h.side, part: h.part })));
        lengths(S, K).forEach((h) => { const k = measOf(S, h); if (k) put(it, measFact(k, h.v)); });
        traits(S).forEach((h) => { if (own(S, h.s)) put(it, traitFact(h.ax, h.v)); });
        const hd = all(RE_HERD, S.str)[0]; if (hd && !S.C.some((c) => c.ent && c.ent !== id)) put(it, herdFact(hd[1] ? -1 : 1));
        const day = /夜行性|昼行性/.exec(S.str); if (day) put(it, activeFact(day[0][0]));
        verbs(S).forEach((h) => { if (h.cond || h.past || !own(S, h.vs) || /^(?:分|知|する|つ|でき|暮|棲|住|生)$/.test(h.v)) return; const obj = h.objs.find((x) => /^(?:を|が|は|も|に)/.test(x.p) && !x.ent); const o = obj ? obj.w || obj.c : ''; if (h.neg) put(it, doFact({ v: h.v, obj: o, neg: true, pot: h.pot })); else if (/^(?:飛|泳|話|吐|潜|走|歩|登|食)$/.test(VKEY(h.v))) put(it, doFact({ v: h.v, obj: /^(?:空|海|水|砂)/.test(o) || VKEY(h.v) === '飛' ? '' : o, neg: false, pot: true })); });
        likes(S).forEach((h) => { if (own(S, h.s) && h.obj.length <= 12) put(it, likeFact(h.obj, h.pol)); });
        weakIn(S.str).forEach((w) => put(it, weakFact([w])));
      };
      if (str(F.kind)) item(e, 'kind', '分類', F.kind);
      if (str(F.habitat)) { const it = item(e, 'habitat', 'すみか', F.habitat); const S = read(str(F.habitat), e); const cl = []; const pl = []; S.C.forEach((c) => { if (c.ent && K.type(c.ent) === 'place') { pl.push(c.ent); const h = habOf(K.name(c.ent)) || habOf(K.byId[c.ent].fields.kind); if (h) cl.push(h); } else { const h = habOf(c.c); if (h) cl.push(h); } }); if (cl.length || pl.length) put(it, habFact({ cls: cl, places: pl })); }
      if (str(F.diet)) { const it = item(e, 'diet', '食べもの', F.diet); const v = str(F.diet); if (likes(read(v, e)).length) likes(read(v, e)).forEach((h) => put(it, likeFact(h.obj, h.pol, h.w))); else if (/雑食/.test(v)) { /* なんでも食べる */ } else if (/草食|草を|木の実|果実|葉を/.test(v) && !/肉/.test(v)) put(it, dietFact('草')); else if (/肉食|肉を|獲物|家畜/.test(v) && !/草/.test(v)) put(it, dietFact('肉')); else { const w = v.replace(/(?:を|だけ|のみ).*$/, ''); if (w && w.length <= 10) put(it, doFact({ v: '食', obj: w, neg: false, pot: false })); } }
      if (str(F.lifespan)) { const it = item(e, 'lifespan', '寿命', F.lifespan); const y = spans(read(str(F.lifespan), e)).find((x) => /^年/.test(x.u)); const y2 = y ? 0 : toNum((/([0-9０-９一二三四五六七八九十百千万]+)(?=年|$)/.exec(str(F.lifespan)) || [''])[0]); if (y) put(it, lifeFact({ lo: y.lo, hi: y.hi })); else if (y2 > 0) put(it, lifeFact({ lo: y2 * 365, hi: y2 * 365 })); }
      if (str(F.danger)) item(e, 'danger', '強さ・危険度', F.danger);
      each(e, 'rarity', '数・珍しさ', F.rarity, gist);
      [['length', '全長', '長さ'], ['height', '高さ', '高さ'], ['wingspan', '翼を広げた幅', '翼']].forEach(([k, l, h]) => { if (!str(F[k])) return; const it = item(e, k, l, F[k]); const x = lengths(read(str(F[k]).replace(/(\d)\s+(?=[a-zｍ])/g, '$1'), e), K)[0]; if (x) put(it, measFact(h, x.v, 0.25)); });
      if (str(F.weight)) item(e, 'weight', '体重', F.weight);
      each(e, 'looks', '姿の特徴', F.looks, gist); each(e, 'ability', '能力・習性', F.ability, gist);
      if (str(F.weakness)) each(e, 'weakness', '弱点', F.weakness, (S, it) => { const ws = S.str.replace(/。$/, '').split(/[、・,，]|(?:や|と)(?=[一-龠ァ-ヴ])/).map((w) => w.replace(/(?:に(?:は)?(?:弱い|めっぽう弱い)|が(?:弱点|苦手)|を(?:嫌う|恐れる)).*$/, '').trim()).filter((w) => w && w.length <= 10 && !/特にな|なし$/.test(w)); if (ws.length) put(it, weakFact(ws)); });
      each(e, 'desc', '人との関わり・言い伝え', F.desc, gist);
      if (str(F.active)) { const it = item(e, 'active', '活動する時間', F.active); const v = str(F.active); const n = /夜|闇|宵/.test(v); const d = /昼|日中|日の出/.test(v); if (n !== d) put(it, activeFact(n ? '夜' : '昼')); }
      each(e, 'social', '群れ・暮らし方', F.social, gist);
      [['breed', '繁殖・子育て'], ['growth', '成長・一生'], ['season', '季節の行動・渡り'], ['voice', '鳴き声・合図'], ['chain', '天敵・ほかの生き物との関係'], ['body', '体のしくみ']].forEach(([k, l]) => each(e, k, l, F[k], gist));
      custom.forEach((c) => each(e, 'custom', str(c.k), str(c.v), gist)); each(e, 'notes', 'メモ', e.notes, gist);
    }

    // ───── 世界の決まり ─────
    function world() {
      const R = K.rules; const st = K.st; const W = (label, text, how) => item(null, 'world', label, text, how);
      const gist = (S, it) => {
        const t = S.str.replace(/。$/, ''); let m;
        if ((m = /^(.{1,30}?)(?:は|も|が)(?:、)?(?:どこにも|この世界には|まだ|もう|存在し|一切|いっさい)*(?:な(?:い|く)|いな(?:い|く)|ありま|いませ|存在しな)/.exec(t)) && !/こと|もの(?:$|は|が)|わけ|つもり|ほど|くらい|限り|度しか/.test(m[1])) m[1].split(/[・、,，]|や|と(?=[一-龠ァ-ヴ])/).map((w) => w.replace(/^(?:この世界に|世界に|ここに|この国に)(?:は)?/, '').trim()).filter((w) => w && w.length <= 10 && !/(?:では|には|でも)$|^(?:この|その|あの)/.test(w)).forEach((w) => { const no = /^無([一-龠]{2,3})の/.exec(w); if (no) put(it, mustFact(no[1])); else if (/[一-龠ァ-ヴ]{2,}|^[一-龠]$/.test(w)) { put(it, noneFact(w)); if (/の/.test(w)) put(it, noneFact(w.replace('の', ''))); } });
        if ((m = /^(.{1,12}?)(?:は|も)[^。]*?(?:滅び|滅ん|絶滅|絶え(?:た|て)|死に絶え)/.exec(t))) put(it, goneFact(m[1].replace(/^(?:この世界の)/, '')));
        all(/(詠唱|呪文|魔法陣|杖|触媒|魔石|契約|印|儀式|生贄|許可証|通行証)(?:して|を唱え|を描|を使|が(?:必要|要|いる|な(?:い|けれ))|なしで|を結)/g, t).forEach((x) => { if (/な(?:くても|しでも)|不要|いらな/.test(t)) return; put(it, mustFact(x[1])); });
        if (RE_REVIVE.test(t) && /(?:でき|出来)な|不可能|な(?:い|か)|禁/.test(t)) put(it, cannotFact({ revive: true, obj: '死者', v: '生' })); else verbs(S).forEach((h) => { if (!h.neg || !h.pot && !/ことはできな|できない/.test(t)) return; const w = scope && scope.who; const l = h.objs.filter((x) => !(w && x.i === w.i) && !(scope && scope.at.has(x.i)) && !/^(?:中|なか|内|奥|外|ここ|そこ|それ|これ)$/.test(x.c || '')); const o = l.find((x) => /^(?:を|が|は)/.test(x.p)) || w && l.find((x) => /^(?:に|へ|から)/.test(x.p)) || (l.length ? null : h.objs.find((x) => /^(?:を|が|は)/.test(x.p) && !(scope && scope.at.has(x.i)))); if (o && h.v !== 'でき') { const p = !o.ent && S.C[o.i - 1]; put(it, cannotFact({ obj: o.w || o.c, v: h.v, of: p && link(p) === 'の' && !(o.w || '').includes('の') ? p.c || (p.ent ? K.name(p.ent) : '') : '' })); } });
        if ((m = /([一-龠ァ-ヴー]{1,8})に(?:は|も)?(?:、)?(?:なれ(?:な|ず)|な(?:って|ることは?)(?:は)?(?:いけ|なら|でき)な)/.exec(t)) && scope && scope.who) put(it, nobeFact(m[1], t));
        all(RE_GOD, S.str).forEach((x) => put(it, godFact(x[1]))); freqs(S).forEach((x) => { const r = S.str.slice(x.e, x.e + 8); put(it, freqFact({ per: x.per, n: x.n, obj: x.obj, lim: /^(?:くらい|ほど)?(?:まで|しか|だけしか|以内|以下|が(?:限度|限界|上限))/.test(r) ? 'max' : /^(?:以上|は必ず)/.test(r) ? 'min' : '' })); });
        if ((m = /([一-龠ァ-ヴー]{1,10}?)の(?:平均)?寿命/.exec(t))) { const y = spans(S).find((x) => /^年/.test(x.u)); if (y) put(it, lifeFact({ lo: y.lo, hi: y.hi }, m[1])); }
        if ((m = new RegExp(`(${NUM})学期制`).exec(t))) put(it, termsFact(toNum(m[1])));
        all(new RegExp(`一日(?:を|は)?(?:、)?(${NUM})(?:つ)?の([一-龠ァ-ヴー]{1,4})`, 'g'), t).forEach((x) => put(it, bellFact(toNum(x[1]), x[2])));
        const mm = new RegExp(`一年(?:は|を)?(?:、)?(${NUM})(?:つ)?の(?:月|か月)`).exec(t); if (mm && !K.months.length) put(it, numFact('months', '一年の月の数', RE_MON, toNum(mm[1]), { gate: /月/ }));
      };
      const sents = (label, text) => cut(text).forEach((t) => { const it = W(label, t); const S = read(t, null); within(S, null, () => gist(S, it)); });
      sents('世界観', R.world); const BL = { magic: '魔法・特別な力', religion: '宗教・信仰', politics: '政治・身分', races: '種族', language: '言葉', geography: '地理', history: '歴史', life: '暮らし', law: '法・しきたり', manners: '礼儀・作法' }; Object.keys(R.bible || {}).forEach((k) => sents(BL[k] || k, R.bible[k]));
      const cur = R.currency || {}; if (K.money.length) { const it = W('お金', K.money.map((u) => `${u.name}＝${u.value}`).join('・')); if (K.money.length > 1) put(it, moneyFact()); }
      (cur.prices || []).forEach((x) => { if (!x || !str(x.item) || !str(x.price)) return; const it = W('物の値段', `${str(x.item)}：${str(x.price)}`); const S = read(str(x.price), null); const a = amounts(S, K); const m = /^(.+?)(?:[0-9０-９一二三四五六七八九十]+(?:個|つ|泊|晩|振り|頭|本|枚|杯|斤|冊|着|足|匹|人|包み?|袋|瓶|缶|箱|皿|椀|丁|樽|羽|通|輪|株|膳|切れ|回|日|時間|か月|年)?)?(?:[（(].*)?$/.exec(str(x.item)); if (a.length && m) put(it, priceFact({ item: m[1], v: a.reduce((q, y) => q + y.v, 0) })); });
      if (str(cur.note)) sents('お金のメモ', cur.note); const cal = R.calendar || {}; if (K.months.length) put(W('月の名前', K.months.join('・')), numFact('months', '一年の月の数', RE_MON, K.months.length, { gate: /月/ }));
      sents('一年のメモ', cal.yearNote); sents('時刻の言い方', cal.timeNote); if (str(cal.era)) W('年号', cal.era, 'old'); (cal.weekdays || []).length && W('曜日', cal.weekdays.join('・'), 'old');
      if (R.units && (R.units.list || []).length) W('単位', R.units.list.map((u) => u.name).join('・'), 'old'); if (R.units && str(R.units.note)) sents('単位のメモ', R.units.note);
      ((R.ng || []).filter((x) => x && x.word)).forEach((x) => W('使わない言葉', x.word, 'old')); if (R.tech && R.tech.preset) W('文明の水準', R.tech.preset, 'old');
      if (st && K.isek) {
        const sky = (label, text, f) => { if (f) put(W(label, text), f); else W(label, text); };
        sky('月の数', `${st.moons}個`, skyFact('月', st.moons)); sky('太陽の数', `${st.suns}個`, skyFact('太陽', st.suns)); if (str(st.moonNames)) W('月の名前（空の月）', st.moonNames);
        const sc = Con.colorGroupsIn(str(st.sunColor)); if (sc && sc.size) sky('太陽の色', st.sunColor, sunColorFact(str(st.sunColor), sc));
        if (st.dayHours > 0) sky('一日の長さ', `${st.dayHours}時間`, numFact('hours', '一日の長さ', RE_HRS, st.dayHours, { gate: /時間/ })); if (st.yearDays > 0) sky('一年の長さ', `${st.yearDays}日`, numFact('ydays', '一年の長さ', RE_YDS, st.yearDays, { gate: /日/ }));
        if (st.gravity > 0 && Math.abs(st.gravity - 1) > 0.05) sky('重力', `地球の${st.gravity}倍`, gravFact(st.gravity)); if (Number.isFinite(st.tempC) && st.tempC !== 15) sky('平均気温', `${st.tempC}℃`, tempFact(st.tempC, st.water === 'sea'));
        if (st.seasons === 'no') sky('季節', 'なし', noSeasonFact()); if (st.water === 'none') sky('水', '海も川もない', noWaterFact());
        if (/^(?:no-oxygen|toxic|none)$/.test(st.atmosphere)) sky('空気', { 'no-oxygen': '酸素がない', toxic: '毒がある', none: '空気がない' }[st.atmosphere], airFact(st.atmosphere));
      }
    }

    // ───── 年表 ─────
    function story() {
      K.events = events(p, K); const nowEv = K.events.find((x) => x.now) || null; K.now = nowEv; const rows = p.timelineRows || []; const rowsLike = (i) => rows[i] || {}; const TL = NS.Timeline;
      K.events.forEach((ev) => {
        new Set(ev.nouns).forEach((n) => { K.evNoun[n] = (K.evNoun[n] || 0) + 1; if (ev.nouns.length === 1) K.evOnly[n] = n in K.evOnly ? -1 : ev.i; }); if (ev.act) K.evAct[ev.act] = (K.evAct[ev.act] || 0) + 1;
        if (ev.act === '生') { const who = whoIn(read(ev.title, null), BORN, K); if (who.length === 1) K.birth[who[0]] = ev; }
      });
      // 「今」を、ほかの段の時間に置きかえる
      const sync = {}; (p.timeline || []).forEach((it, i) => { if (it && it.sync) (sync[it.sync] = sync[it.sync] || []).push(i); }); const speed = (i) => { const r = rowsLike(i); try { return r.pace && TL && TL.speedOf ? TL.speedOf(r) : 1; } catch (_) { return 1; } }; const evAt = (i) => K.events.find((x) => x.i === i); const memoNow = {};
      K.nowOf = (ev) => {
        if (!ev || !ev.time) return null; if (nowEv && nowEv.time && ev.lane === nowEv.lane) return nowEv.time; if (ev.time.rel === 'y') return { t: Y0 * K.yearDays, w: K.yearDays, y: Y0, m: 0, d: 0, rel: 'y' }; if (ev.time.rel === 'd') return { t: 0, w: 1, y: 0, m: 0, d: 0, rel: 'd' }; if (ev.lane in memoNow) return memoNow[ev.lane]; let got = null;
        if (!nowEv) { const l = K.events.filter((x) => x.time && x.lane === ev.lane).sort((a, b) => b.time.t - a.time.t)[0]; return (memoNow[ev.lane] = l ? Object.assign({}, l.time, { soft: true, ev: l }) : null); } if (!nowEv.time) return null;
        Object.values(sync).forEach((l) => { if (got) return; const a = l.map(evAt).find((x) => x && x.time && x.lane === nowEv.lane); const b = l.map(evAt).find((x) => x && x.time && x.lane === ev.lane); if (!a || !b) return; const k = speed(b.row) / speed(a.row); const t = b.time.t + (nowEv.time.t - a.time.t) * k; got = { t, w: Math.max(1, nowEv.time.w * k), y: Math.floor(t / K.yearDays), m: 0, d: 0, era: b.time.era, rough: true }; });
        return (memoNow[ev.lane] = got);
      };
      const spans2 = []; K.events.forEach((a) => { if (a.act !== '始' || !a.time) return; const b = K.events.find((x) => x.act === '終' && x.time && x.lane === a.lane && x.time.t > a.time.t && x.nouns.some((n) => a.nouns.includes(n) && K.evNoun[n] >= 2)); if (b) spans2.push({ noun: a.nouns.find((n) => b.nouns.includes(n)), a, b }); }); K.spans = spans2; K.spanOf = (ev) => spans2.find((x) => x.a === ev || x.b === ev) || null;
      (p.timeline || []).forEach((t, i) => {
        if (!t || !str(t.title)) return; const ev = evAt(i); const it = item(null, 'timeline', '年表', `${str(t.when) ? str(t.when) + ' ' : ''}${str(t.title)}${str(t.desc) ? '（' + str(t.desc) + '）' : ''}`); it.at = i; if (!ev) return;
        const ws = ev.nouns.map(esc).concat(ev.act ? [ACT[ev.act]] : ev.verb ? [ev.verb] : [], ev.act && OPPO[ev.act] ? [ACT[OPPO[ev.act]]] : [], !ev.nouns.length && !ev.act ? ev.ents.reduce((q, x) => q.concat(K.names(x).map(esc)), []) : []); if (!ws.length) return; ev.gate = new RegExp(ws.join('|')); put(it, eventFact(ev)); if (LIFE) LIFE.event(it, ev, put, K);
        // 説明の「リオの両親が死ぬ」
        cut(t.desc).forEach((d) => { const S = read(d, null); kins(S, K).forEach((k) => { if (!RE_DEATH.test(d) || !k.id || !/^(?:父|母|両親)$/.test(k.kin) || facts.some((f) => f.owner === k.id && f.key === 'dead:' + k.kin)) return; let n = K.nowOf(ev); if (n && n.soft) n = null; const b = K.birth[k.id]; const ago = n && ev.time ? Math.round((n.t - ev.time.t) / K.yearDays) : null; const a = K.age[k.id]; const age = b && b.time && ev.time ? Math.floor((ev.time.t - b.time.t) / K.yearDays) : a && ago != null ? a.min - ago : null; put(it, deadFact({ kin: k.kin, age, ago, cause: causeOf(str(t.title) + d) }), { owner: k.id, name: K.name(k.id), types: K.isPerson }); }); });
      });
      // 亡くなったあと・生まれる前。同じ暦の年が、いくつもの段にあるときは、どの段の年か分からないので比べない
      const oneLane = (ev) => !K.events.some((x) => x.time && x.time.era === ev.time.era && x.lane !== ev.lane); const living = (ev, id) => K.events.some((x) => x !== ev && x.time && x.lane === ev.lane && x.time.t >= ev.time.t + ev.time.w && x.ents.includes(id) && !/葬|墓|命日|追悼|供養|仇|遺|形見|死|亡|弔|偲|霊|の(?:名|像|教え|願い|思い|手紙|日記)/.test(x.title));
      (p.timeline || []).forEach((t, i) => {
        const ev = evAt(i); if (!ev || !ev.time || !oneLane(ev)) return; const it = items.find((q) => q.field === 'timeline' && q.at === i); if (!it) return; const add = (id, end) => { const own = { owner: id, name: K.name(id), types: K.isPerson }; if (facts.some((f) => f.owner === id && f.key === (end ? 'deadat' : 'bornat') && f.ev === i)) return; put(it, lifeFactOf({ kind: '年表', end, time: ev.time, ev }), own); if (!end) return; const b = K.birth[id]; let age = null; if (b && b.time && b.lane === ev.lane) { const g = gapDays(ev.time, b.time); age = [Math.max(0, Math.floor(g.lo / K.yearDays)), Math.ceil(g.hi / K.yearDays)]; } const cause = causeOf(`${ev.title}。${ev.desc}`); if (age || cause.length) put(it, diedFact({ kind: '年表', ev, age, cause, note: age ? `年表から数えると、${K.name(id)}は${age[0] === age[1] ? age[0] : `${age[0]}〜${age[1]}`}歳ごろに亡くなっています` : '' }), own); };
        [str(t.title)].concat(cut(t.desc)).forEach((w) => { const S = read(w, null); if (!RE_DIENOT.test(w)) whoIn(S, DIES, K).forEach((id) => { if (!K.undead(id) && !living(ev, id)) add(id, true); }); }); const b = Object.keys(K.birth).find((id) => K.birth[id] === ev); if (b && !K.undead(b)) add(b, false);
      });
      spans2.forEach((x) => { const it = items.find((q) => q.field === 'timeline' && q.text.includes(x.a.title)); if (it) put(it, warFact(x)); });
      rows.forEach((r, i) => { if (!r || !r.pace) return; const it = item(null, 'pace', '時間の進み方', paceText(r, rows)); const U = { mi: 1 / 1440, h: 1 / 24, d: 1, w: 7, m: K.monthDays, y: K.yearDays }; const q = (r.pace.base * (U[r.pace.baseUnit] || 1)) / (r.pace.own * (U[r.pace.ownUnit] || 1)); if (q > 0) put(it, Object.assign(paceFact(r, rows.map((x) => str(x && x.name)).filter((x) => x.length > 1), it.text), { ratio: q })); });
      // 日付と曜日（現実の暦を使う作品）
      if (!K.isek || K.other) { const y = nowEv && nowEv.time && nowEv.time.y > 1850 && nowEv.time.y < 2200 ? nowEv.time.y : 0; if (y || K.events.some((x) => x.time && x.time.y > 1850 && x.time.y < 2200)) put(item(null, 'weekday', '日付と曜日', '現実の暦'), weekFact(y)); }
    }

    // ───── 地図 ─────
    function atlas() {
      const pos = []; (p.maps || []).forEach((m) => { if (!m) return; const at = {}; (m.stamps || []).concat(m.labels || []).forEach((s) => { if (s && s.entryId && K.byId[s.entryId] && !at[s.entryId] && Number.isFinite(+s.x) && Number.isFinite(+s.y)) at[s.entryId] = { x: +s.x, y: +s.y }; }); if (Object.keys(at).length > 1) pos.push({ name: str(m.name) || '地図', at, w: (m.gw || 100) * (m.cell || 10) }); });
      facts.forEach((f) => { if (f.key.startsWith('dir:') && f.dirRef) K.dirs[f.owner + '>' + f.dirRef] = f.dirDeg; }); const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
      K.dirOf = (a, b) => {
        for (const m of pos) { const x = m.at[a]; const y = m.at[b]; if (x && y && far(x, y) > m.w * 0.03) return { deg: (Math.atan2(x.x - y.x, y.y - x.y) * 180 / Math.PI + 360) % 360, from: `地図「${m.name}」` }; }
        const st = (x) => K.dirs[x]; for (const k in K.dirs) { const [q, r] = k.split('>'); if (q !== a) continue; const d1 = st(k); const d2 = st(b + '>' + r); if (d2 != null && degGap(d1, d2) >= 135) return { deg: d1, from: '設定資料' }; } return null;
      };
      if (pos.length || Object.keys(K.dirs).length > 1) put(item(null, 'map', '地図の位置関係', pos.map((x) => x.name).join('・') || '場所の説明'), dirMapFact());
    }

    const jobs = []; K.entries.forEach((e) => versionsOf(e).forEach((v) => jobs.push(() => { span = v.from || v.until ? v : null; try { ({ character: person, place, term, org, creature }[e.type] || ((x) => { each(x, 'desc', '説明', x.fields.desc, () => {}); }))(v.e); } finally { span = null; } })));
    // 片方の人物にだけ書いてある関係を、相手からも見る
    jobs.push(() => K.entries.forEach((e) => { if (e.type !== 'character') return; (e.relations || []).forEach((r) => { if (!r || !K.isPerson(r.targetId)) return; const t = K.byId[r.targetId]; if ((t.relations || []).some((x) => x && x.targetId === e.id && relWords(x.note).length)) return; const g = K.gender[e.id]; const ws = []; relWords(r.note).forEach((w) => { if (SAMEWAY.test(w)) ws.push(w); else if (INVERSE[w]) ws.push(...(INVERSE[w].length > 1 && g ? [INVERSE[w][g === '男' ? 0 : 1]] : INVERSE[w])); }); if (!ws.length) return; const it = items.find((x) => x.owner === e.id && x.field === 'relation' && x.text.startsWith(K.name(t.id) + '：')); if (it) put(it, relFact(e.id, ws), { owner: t.id, name: K.name(t.id) }); }); }));
    K.events = []; jobs.push(world, story, () => { if (ACTS) ACTS.whole(K, item, put); if (MORE) MORE.whole(K, item, put); });
    if (GEN) {
      K.entries.forEach((e) => jobs.push(() => GEN.saidOf(K, e, Object.values(e.fields).concat((e.custom || []).map((c) => c && c.v), [e.notes, e.name], e.aliases || []).map(str).filter(Boolean))));
      const wide = (it) => { if (!it.text || /^(?:timeline|pace|weekday|map|relation)$/.test(it.field)) return; const e = it.owner ? K.byId[it.owner] : null; const S = read(it.text, e); within(S, e, () => { GEN.read(S, it, e, put, K); if (ACTS) { ACTS.read(S, it, e, put, K); const U = ACTS.uncleft(S); if (U) { U.setting = true; GEN.read(U, it, e, put, K); ACTS.read(U, it, e, put, K); } if (MORE) { MORE.read(S, it, e, put, K); if (U) MORE.read(U, it, e, put, K); } if (LIFE) LIFE.read(S, it, e, put, K); } ownRule(S, it); }); };
      jobs.push(() => { items.slice().forEach((it) => jobs.push(() => wide(it))); jobs.push(finish); }); // ここまでに読んだ設定ぜんぶを、広くきく読み方でも読む
    } else jobs.push(finish);
    function finish() {
      mergeSpans(); // 話の区切りで分けたせいで、同じ内容が並ばないようにまとめる
      atlas(); K.facts = facts; K.items = items; K.itemById = Object.create(null); items.forEach((it) => { K.itemById[it.id] = it; });
      K.factsBy = Object.create(null); facts.forEach((f) => { const k = f.owner || ''; (K.factsBy[k] = K.factsBy[k] || []).push(f); }); K.factById = Object.create(null); facts.forEach((f) => { K.factById[f.id] = f; });
    }
    let ji = 0;
    return { K, step(ms) { KNOW = K; const t0 = ms > 0 ? Date.now() : 0; while (ji < jobs.length) { jobs[ji++](); if (ms > 0 && Date.now() - t0 >= ms) break; } return ji >= jobs.length; } };
  }

  // ═════ 本文を読んで、設定と比べる ═════
  const RE_FLASHB = re(`^(?:それは|あれは|もう)?(?:、)?(?:${NUM}(?:年|か月|ヶ月|ヵ月|カ月|日|週間)(?:も|ほど|くらい|ばかり)?(?:以上)?前(?:の(?:こと|話|[春夏秋冬夜朝日]|ある)|、|に(?!比べ)|だ)|幼(?:い|かった)(?:ころ|頃|日)|子(?:ども|供)の(?:ころ|頃|時)|昔(?:のこと|の話|、)|あの(?:日|夜|冬|夏|春|秋|時|とき|頃|ころ)(?:、|のこと|も|は|だ)|かつて、|回想)`, '');
  const RE_BACK = /^(?:今|いま|現在|そして今|だが今|しかし今|我に返|はっと|目を(?:開け|覚ま)|気がつく?と|それから(?:.{1,6})年)|(?:と|を)思い出した。$|記憶(?:だ|だった)。$/;
  const RE_SCENE = /^[\s　]*(?:[＊*◇◆☆★○●■□※―—─\-~〜＝=・#＃]{1,}[\s　]*)+$/;
  /** 文ごとに、回想の場面の中か（0 … ちがう、1 … その段落だけ、2 … 次の段落も） */
  function flashes(a) {
    const m = a.masked; const out = []; let flash = 0; let para = -1;
    a.sentences.forEach((q, i) => {
      const P = a.paragraphs[q.para];
      if (q.para !== para) { const gap = q.para - para > 1 && para >= 0; if (flash === 1 || (flash === 2 && gap) || RE_SCENE.test(m.slice(P.start, P.end))) flash = 0; para = q.para; }
      const s = m.slice(q.start, q.end).replace(/^[\s　]+/, '');
      if (q.kind !== 'dialogue') { if (RE_FLASHB.test(s)) flash = m.slice(P.start, P.end).trim().length <= s.length + 2 ? 2 : 1; else if (flash && RE_BACK.test(s)) flash = 0; }
      out[i] = flash;
    });
    return out;
  }
  /** 位置 pos が、回想の場面の中か（添削の「登場範囲」が使う） */
  function flashAt(a) { const f = flashes(a); return (pos) => { const i = a.sentences.findIndex((q) => q.start <= pos && q.end > pos); return i >= 0 && f[i] > 0; }; }
  const DOTS = '…';
  /** 本物の台詞か（看板の文字や、「勇者」のような言葉の強調ではないか） */
  function spoken(m, d, para) {
    const inn = m.slice(d.innerStart, d.innerEnd); const aft = m.slice(d.end, d.end + 8); const lead = !m.slice(para.start, d.start).replace(/[\s　]/g, ''); const prev = m[d.start - 1] || '';
    const short = inn.length <= 14 && !/[。！？!?…、]/.test(inn);
    if (short && /^(?:が|は|を|に|の|で|も|へ|から|まで|や|だ|です|である|という(?!か|より)|って(?:いう)|なる|こと)/.test(aft)) return false;
    if (short && /^(?:と|って)(?:、)?(?:呼|名付|名づ|名乗|刻|書|記|彫|読め|描|いう(?:名|文字|言葉|看板|店|村|町|街))/.test(aft)) return false;
    if (short && !lead && /[一-龠ァ-ヴーぁ-ん]/.test(prev) && !/[はがも、。]/.test(prev) && !/^(?:と|って)/.test(aft)) return false;
    if (d.open === '『' && !lead && short) return false;
    return true;
  }

  /**
   * 本文と設定を比べる
   *  text … 本文、K … compile の結果
   *  opt … { chapterNo, narrator（'first'|'third'|…）, narratorPronoun, only（調べる事がらの番号の一覧） }
   *  返すもの：{ hits: [{ level 'bad'|'maybe'|'same', fact, start, end, note }] }
   */
  function check(text, K, opt) { const r = begin(text, K, opt); r.step(0); return { hits: r.hits }; }
  /**
   * 少しずつ比べる（長い話でも、書く画面を待たせないように）。step(ミリ秒) を、true が返るまで呼ぶ。0 なら最後まで続ける
   *  opt.visit(S, ids, open) … 文ひとつを読むたびに呼ぶ（js/crossfind.js が、関係のありそうな所を集める）
   *    ids … その文に関わりのある設定の id　open … その文に言葉はあるのに、合っているとも違うとも決められなかった事がら
   */
  function begin(text, K, opt) {
    opt = opt || {}; const bare = noRuby(text || '', opt.analysis);
    const r = bare ? checkText(bare.text, K, Object.assign({}, opt, { analysis: null, mentions: null, speakers: null })) : checkText(text, K, opt); // 話し手も、ルビのない文で読み直す
    const run = { hits: r.hits, total: r.total, at: 0, done: false, back: bare ? (s, e) => [bare.back(s), bare.back(e - 1) + 1] : (s, e) => [s, e] };
    run.step = (ms) => {
      if (run.done) return true; const end = r.step(ms); run.at = r.at(); if (!end) return false; run.done = true;
      if (bare) r.hits.forEach((h) => { [h.start, h.end] = run.back(h.start, h.end); }); return true;
    };
    return run;
  }
  /** ルビの印を外した本文と、位置の読みかえ（ルビで言葉が切れて、文の作りを読みちがえないように）。ルビがなければ null */
  function noRuby(text, a) {
    const m = a ? a.masked : T.maskRuby(text); const F = T.FILLER; if (m.indexOf(F) < 0) return null;
    const P = [0]; const R = [0]; const out = []; let len = 0; let i = 0;
    while (i < m.length) { let j = m.indexOf(F, i); if (j < 0) j = m.length; if (j > i) { out.push(m.slice(i, j)); len += j - i; } while (j < m.length && m[j] === F) j++; P.push(len); R.push(j); i = j; }
    const find = (L, pos) => { let lo = 0; let hi = L.length - 1; while (lo < hi) { const q = (lo + hi + 1) >> 1; if (L[q] <= pos) lo = q; else hi = q - 1; } return lo; };
    return { text: out.join(''), back: (pos) => { const k = find(P, pos); return R[k] + (pos - P[k]); } };
  }
  function checkText(text, K, opt) {
    KNOW = K; const a = opt.analysis || T.analyze(text || ''); const m = a.masked; const ments = opt.mentions || Con.findMentions(m, K.index); const hits = []; if (!m || !K.facts.length && !opt.visit) return { hits, total: 0, at: () => 0, step: () => true };
    const speech = []; a.dialogues.forEach((d) => { if (spoken(m, d, a.paragraphs[d.para])) speech.push(d); });
    const sp = new Map(); (opt.speakers || Con.attributeSpeakers(a, ments)).forEach((x) => sp.set(x.start, { id: x.entryId, sure: x.method === 'context' ? 0.7 : 1 }));
    // 語り手
    const nar = opt.narrator && opt.narrator !== 'auto' ? { kind: opt.narrator, pronoun: opt.pronoun } : Con.detectNarrator(text, a); let I = null; const mine1 = (id, w) => str(K.byId[id].fields.firstPerson).split(/[／/、,・\s]/).map(str).includes(w); const cast = K.entries.filter((e) => e.type === 'character').map((e) => e.id);
    const word1 = nar && nar.pronoun; if (nar && nar.kind === 'first') { const l = word1 ? cast.filter((id) => mine1(id, word1)) : []; I = l.length === 1 ? l[0] : l.includes(K.hero) || !l.length ? K.hero : null; }
    // 台詞の話し手：一人称で分かるとき・ふたりの会話の順番
    const only1 = {}; cast.forEach((id) => str(K.byId[id].fields.firstPerson).split(/[／/、,・\s]/).map(str).filter(Boolean).forEach((w) => { only1[w] = w in only1 ? null : id; }));
    speech.forEach((d, i) => {
      if (sp.has(d.start)) return; const inn = m.slice(d.innerStart, d.innerEnd); const w = Object.keys(only1).find((x) => only1[x] && new RegExp(`(?:^|[^一-龠ぁ-んァ-ヴ])${esc(x)}(?:は|が|の|も|を|に|、|だ)`).test(inn)); if (w && /[ァ-ヴ一-龠]/.test(w)) { sp.set(d.start, { id: only1[w], sure: 0.8 }); return; }
      const p1 = speech[i - 1]; const p2 = speech[i - 2]; if (p1 && p2 && d.para - p1.para === 1 && p1.para - p2.para === 1 && a.paragraphs[p1.para].start === p1.start - (m.slice(a.paragraphs[p1.para].start, p1.start).length) && sp.has(p2.start) && sp.has(p1.start) && sp.get(p1.start).id !== sp.get(p2.start).id) sp.set(d.start, { id: sp.get(p2.start).id, sure: 0.6 });
    });
    const at = (s, e) => { let lo = 0; let hi = ments.length; while (lo < hi) { const q = (lo + hi) >> 1; if (ments[q].start < s) lo = q + 1; else hi = q; } const out = []; for (; lo < ments.length && ments[lo].start < e; lo++) if (ments[lo].end <= e) out.push(ments[lo]); return out; };

    // 読み進めながら覚えておくこと
    let topic = null; let things = []; let lastM = null; let lastF = null; let crowd = 0; let recent = []; let head = null; let move = null; let flash = 0; let para = -1; let asked = false; let alien = 0; let clear = false; let kinOf = null; let di = 0; const fl = flashes(a);
    const note = (id) => { if (!K.isPerson(id)) return; const g = K.gender[id]; if (g !== '女') lastM = { id, weak: !g || (lastM && lastM.id !== id && crowd - lastM.at < 3), at: crowd }; if (g !== '男') lastF = { id, weak: !g || (lastF && lastF.id !== id && crowd - lastF.at < 3), at: crowd }; };
    const topicOf = (S) => {
      let got = null; const C = S.C; for (const c of C) { if (!isSubj(c) || !/^(?:は|が|も)/.test(c.p)) continue; const rel = /^が/.test(c.p) && c.next && link(c.next) === 'rel'; if (c.ent) { if (!got || (/^は/.test(c.p) && !/^は/.test(got.p)) || got.rel) got = { id: c.ent, p: c.p, rel }; } else if (isPerson(c) || NS.CrossFolk && NS.CrossFolk.other(c)) { if (!got || (/^は/.test(c.p) && !/^は/.test(got.p)) || got.rel) got = { id: S.pron(c.c), p: c.p, rel, other: true }; } }
      if (got && !got.rel) return got; const z = C[C.length - 1]; if (!got && z && z.ent && /^(?:|だ|だった|である|であった|です|でした)$/.test(z.t)) return { id: z.ent, p: 'は' }; return got;
    };

    /** 文ひとつを、関わりのある事がらぜんぶと比べる。「〜のは、…だ」の文は、ふつうの並びに直したものとも比べる */
    const run = (S) => {
      const open = opt.visit ? new Set() : null; const judge1 = (Q) => judgeAll(Q, open); const found = judge1(S); const ids = S.ids; const U = ACTS && ACTS.uncleft(S); if (U) { U.near = S.near; U.hard = S.hard; judge1(U).forEach((h) => { const [s, e] = U.map(h.start, h.end); if (e > s && !(h.level !== 'same' && rival(S, K, h.fact, s, e, h.o)) && !found.some((g) => g.fact === h.fact && g.level === h.level && g.start === S.base + s && g.end === S.base + e)) found.push(Object.assign(h, { start: S.base + s, end: S.base + e })); }); }
      // 名前でなく「塔」「旅団」とだけ書いてあるとき（そのものだと言い切れないので、ひかえめに）
      const M2 = K.addWeak(S.str, S.base, S.M, null);
      if (M2) { const more = Object.assign({}, S); ['str', 'base', 'M', 'C', '$', 'ids'].forEach((k) => delete more[k]); const W2 = sentence(S.str, S.base, M2, more); const add = (h) => { if (h.level === 'bad') h.level = 'maybe'; h.weak = true; if (!found.some((g) => g.fact === h.fact && g.start < h.end && g.end > h.start)) found.push(h); }; judge1(W2).forEach(add); const U2 = ACTS && ACTS.uncleft(W2); if (U2) { U2.near = S.near; U2.hard = S.hard; judge1(U2).forEach((h) => { const [s, e] = U2.map(h.start, h.end); if (e > s) add(Object.assign(h, { start: S.base + s, end: S.base + e })); }); } }
      // 同じ人の同じ事がらで「合っている」と分かった所は、食い違いにしない
      const good = found.filter((h) => h.level === 'same'); found.forEach((h) => { if (h.level !== 'same' && good.some((g) => g.fact.key === h.fact.key && g.fact.owner === h.fact.owner && g.start < h.end && g.end > h.start)) return; h.keep = true; });
      const list = found.filter((h) => h.keep); const rank = (h) => (h.level === 'bad' ? 1e6 : 0) + h.end - h.start; const over = (g, h) => g !== h && g.level !== 'same' && g.fact.item === h.fact.item && g.start < h.end && g.end > h.start && (rank(g) > rank(h) || rank(g) === rank(h) && list.indexOf(g) < list.indexOf(h));
      list.forEach((h) => { delete h.keep; if (h.level === 'same' || !list.some((g) => over(g, h))) hits.push(h); });
      if (open) { found.forEach((h) => open.delete(h.fact)); S.weakM = M2; opt.visit(S, ids, open); }
    };
    const judgeAll = (S, open) => {
      const ids = new Set(['']); S.M.forEach((x) => { if (x.entryId) ids.add(x.entryId); }); if (S.carry) ids.add(S.carry.id); (S.carries || []).forEach((x) => ids.add(x.id)); if (S.speaker) ids.add(S.speaker); S.prons = []; S.C.forEach((c) => { if (!c.ent && c.kind === 'n' && (J.ME.test(c.c) || /^(?:彼|彼女|奴)$/.test(c.c))) { const p = S.pron(c.c); if (p) { S.prons.push(p); ids.add(p); } } }); S.near.forEach((x) => ids.add(x)); if (S.goal) ids.add(S.goal.id);
      const weak = S.C.some((c) => !c.ent && (c.c === '彼' && lastM && lastM.weak || c.c === '彼女' && lastF && lastF.weak)); const found = [];
      ids.forEach((id) => (K.factsBy[id] || []).forEach((f) => {
        if (opt.only && !opt.only.includes(f.id)) return; if ((f.from || f.until) && NS.Since && !NS.Since.inChapter(f, opt.chapterNo || 0)) return; if (f.gate && !f.gate.test(S.str) && !(S.goal && /^dir/.test(f.key))) return; S.o = null;
        const push = (level, s, e, extra) => { const o = S.o; let lv = level; if (o && o.how === 'carry' && o.sure < 0.45 && lv !== 'same') return; if (lv !== 'same' && (strayed(S, K, f, s - S.base, e - S.base, o) || rival(S, K, f, s - S.base, e - S.base, o))) return; if (lv === 'bad' && ((o && (o.sure < 0.65 || (o.sure <= 0.7 && weak))) || (f.soft && !S.hard))) lv = 'maybe'; if (f.scope && !inScope(S, f, s - S.base, K)) return; found.push({ level: lv, fact: f, start: s, end: e, note: extra || '', o }); };
        const out = (level, s, e, extra) => { if (e > s) push(level, S.base + s, S.base + e, extra); }; out.abs = (level, s, e, extra) => { if (e > s) push(level, s, e, extra); };
        const n0 = found.length; f.judge(S, f, K, out); if (open && found.length === n0) open.add(f);
      })); S.ids = ids; return found;
    };

    const base = (start, end, str0, more) => {
      const lead = /^[\s　]*/.exec(str0)[0].length; const b = start + lead; const s = str0.slice(lead); const M = at(b, end).filter((x) => s.slice(x.start - b, x.end - b).indexOf(DOTS) < 0);
      const S = sentence(s, b, M, Object.assign({ pron: () => null, near: new Set(), ch: opt.chapterNo || 0, carries: [], xfeat: K.xfeat }, more)); recent.forEach((r) => r.forEach((x) => S.near.add(x))); return S;
    };
    /** 「僕の弟」の僕。話し手の一人称（設定）と違う言葉なら、話し手がまちがっているので、だれのことか決めない。「自分」は、ふだん自分と言う人だけ */
    const meIs = (w, me, dlg) => { if (!me) return null; if (w === '自分') return mine1(me, '自分') || me === I && word1 === '自分' ? me : null; return !dlg && me === I || !str(K.byId[me].fields.firstPerson) || mine1(me, w) ? me : null; };
    const pronoun = (w, me, dlg) => (J.ME.test(w) ? meIs(w, me, dlg) : w === '彼女' ? lastF && lastF.id : w === '彼' ? lastM && lastM.id : null);

    /** 「…」と健太は言い返した、のように、登録していない人が言ったと書いてあるか */
    const RE_SAID = /(?:言っ|云っ|言い|尋ね|訊[いね]|聞い|問う|問い|答え|応え|叫ん|叫び|怒鳴|つぶや|呟|囁|ささや|口を開|切り出|声をかけ|声を上げ|声をあげ|話し|語っ|語り|告げ|続け|返し|笑っ|うなず|頷)[^。]{0,8}$/;
    const saidByOther = (d) => {
      const F = NS.CrossFolk; if (!F) return false; const cut = (x) => x.split(/[。\n「『]/)[0]; const first = (x, last) => { if (!x.trim()) return null; const C = chunk(x, 0, [], { nouns: true }).filter((c) => c.kind === 'n' && /^(?:たち|ら)?(?:は|が|も)/.test(c.p)); return (last ? C[C.length - 1] : C.find((c) => F.other(c))) || null; };
      const reg = (c, from) => at(from, from + 400).some((x) => x.entryId && x.start < from + c.ce && x.end > from + c.s); const hit = (c, from) => !!c && F.other(c) && !reg(c, from);
      let z = d.innerEnd; while (z < m.length && /[」』]/.test(m[z])) z++; const post = cut(m.slice(z, z + 80)); if (/^(?:と|って|、|そう|――)/.test(post)) { const c = first(post); if (c) return hit(c, z); }
      const l0 = Math.max(m.lastIndexOf('\n', d.start - 1), m.lastIndexOf('。', d.start - 1), m.lastIndexOf('」', d.start - 1)) + 1; const pre = m.slice(l0, d.start); if (pre.trim() && /^[」』]?(?:と|って)/.test(m.slice(d.innerEnd, d.innerEnd + 3))) { const c = first(pre, true); if (c) return hit(c, l0); }
      if (!pre.trim() && !post.trim()) { let b = d.start - 1; while (b >= 0 && /[\s　。]/.test(m[b])) b--; const a0 = Math.max(m.lastIndexOf('\n', b), m.lastIndexOf('。', b), m.lastIndexOf('」', b)) + 1; const prev = m.slice(a0, b + 1); if (prev && RE_SAID.test(prev)) { const c = first(prev, true); if (c) return hit(c, a0); } }
      return false;
    };
    /** 台詞をひとつ（tag … 台詞の外の「と、宗太は千代をからかった」に出てくる人。話し手か、話の相手） */
    const dialogue = (d, tag) => {
      const who = saidByOther(d) ? null : sp.get(d.start) || null; let t = null; const list = T.innerSentences(m, d); const scold = /^[」』]?(?:と|って)(?:、)?[^。「」『』]{0,24}?(?:を(?:、)?(?:[^、。]{0,4})?(?:怒鳴|叱|しか[りっ]|たしなめ|からか|褒め|ほめ|なだめ|励ま|慰め|責め|罵|なじ|冷やか|おだて|諭|気遣|いたわ|急か|せか)|に(?:、)?(?:[^、。]{0,4})?(?:注意|文句|説教|言い聞か|怒鳴|意見し|小言|言って聞か))/.test(m.slice(d.innerEnd, d.innerEnd + 44)); let ask = false; const was = asked;
      list.forEach((q, i) => {
        const S = base(q.start, q.end, q.text, { dlg: true, speaker: who && who.sure >= 0.6 ? who.id : null, asked: i === 0 && was, carry: t ? { id: t.id, sure: 0.75 } : who && who.sure >= 0.9 && !scold && !/[？?]|(?:か|かい|かな|かしら)$|でしょう?$|だろう?$|よね$|[なたるい]んだから|くせに|あなた|君|きみ|お前|おまえ|あんた|てめえ|貴様|おぬし|そなた|[あこそ]の(?:子|人|方|男|女|娘|御方|お方|者|やつ|奴)|彼|あいつ|こいつ|そいつ/.test(q.text.trim()) ? { id: who.id, sure: 0.6 } : null }); if (!S.str) return;
        S.pron = (w) => pronoun(w, S.speaker, true); S.tag = tag; if (flash) { S.flash = true; }
        run(S); const g = topicOf(S); if (g) t = g.id ? { id: g.id } : null; if (/いくつ|何歳|おいくつ|お?歳は|お年|年齢/.test(S.str)) ask = 'age'; else if (/血液型/.test(S.str)) ask = 'blood'; else if (/(?:誕生日|生まれ(?:た日|月)).{0,4}(?:いつ|何月|は？|は$)/.test(S.str)) ask = 'birthday'; S.M.forEach((x) => { if (x.entryId) { recent[recent.length - 1] && recent[recent.length - 1].add(x.entryId); if (x.entryId !== S.speaker) note(x.entryId); } }); crowd++;
      });
      asked = ask; if (who) { note(who.id); recent[recent.length - 1] && recent[recent.length - 1].add(who.id); }
    };

    recent.push(new Set());
    const read1 = (q, qi) => {
      flash = fl[qi];
      if (q.para !== para) {
        const P = a.paragraphs[q.para]; const line = m.slice(P.start, P.end); if (RE_SCENE.test(line)) { topic = null; things = []; head = null; }
        if (topic) topic.sure *= 0.75; things = things.filter((x) => (x.sure *= 0.75) > 0.3); para = q.para;
      }
      const inside = []; while (di < speech.length && speech[di].start < q.end) { if (speech[di].start >= q.start) inside.push(speech[di]); di++; }
      const tag = inside.length ? new Set(at(q.start, q.end).filter((x) => x.entryId && !inside.some((d) => x.start < d.innerEnd && x.end > d.innerStart)).map((x) => x.entryId)) : null;
      if (q.kind === 'dialogue' && inside.length) { inside.forEach((d) => dialogue(d, tag)); return; }
      let s0 = m.slice(q.start, q.end); inside.forEach((d) => { const n = d.innerEnd - d.innerStart; s0 = s0.slice(0, d.innerStart - q.start) + DOTS.repeat(n) + s0.slice(d.innerEnd - q.start); });
      inside.forEach((d) => dialogue(d, tag));
      const S = base(q.start, q.end, s0, { carry: topic ? { id: topic.id, sure: topic.sure } : null, carries: things.map((x) => ({ id: x.id, sure: x.sure })), head, asked: false, alien: alien > 0, clear, kinOf, after: m.slice(q.end, q.end + 60) }); if (!S.str) return; S.pron = (w) => pronoun(w, I);
      if (I && !S.carry && nar.kind === 'first') S.carry = { id: I, sure: 0.6 };
      // 回想の場面
      if (flash) { S.flash = true; S.past = true; }
      // 前の文の「北へ向かった」と、この文の「目指すのは、ルーネだ」
      if (move) { const g = S.C.find((c) => c.ent && K.type(c.ent) === 'place' && c.ent !== move.ref); if (g && /目指|行き先|目的地|向か|着[いくき]|まで|見えて/.test(S.str)) S.goal = { id: g.ent, ref: move.ref, deg: move.deg, how: 'move', move: true, s: move.s - S.base, e: move.e - S.base }; }
      S.move = null; run(S); move = S.move;
      // 次の文のために覚える
      const ds = dates(S, K); if (ds.length) { let rest = S.str; ds.slice().sort((x, y) => y.s - x.s).forEach((x) => { rest = rest.slice(0, x.s) + rest.slice(x.e); }); if (/^[\s　、。・のはに――—…（）()朝昼夜晩]*$/.test(rest)) { const x = ds.find((y) => y.y != null) || ds[0]; const z = Object.assign({}, x); ds.forEach((y) => { ['y', 'era', 'm', 'd', 'sea'].forEach((k) => { if (z[k] == null && y[k] != null) z[k] = y[k]; }); }); z.s = S.base + Math.min(...ds.map((y) => y.s)); z.e = S.base + Math.max(...ds.map((y) => y.e)); head = z; z.left = 3; } }
      if (head && head.left-- <= 0) head = null;
      const g = topicOf(S); crowd++; alien = NS.CrossFolk && S.C.some((c) => NS.CrossFolk.other(c)) ? 2 : g && g.id && !g.rel ? 0 : alien - 1; clear = !!(g && g.id && /^は/.test(g.p)); if (NS.CrossFolk) { S.C.forEach((c, k) => { if (!k || !RE_KINW.test(c.c) || S.C[k - 1].brk || S.C[k - 1].t !== 'の') return; const p = S.C[k - 1]; if (p.ent) { if (kinOf) kinOf.delete(c.c); } else if (NS.CrossFolk.other(p)) { (kinOf = kinOf || new Map()).set(c.c, 3); } }); if (kinOf) kinOf.forEach((n, w) => { if (n <= 0) kinOf.delete(w); else kinOf.set(w, n - 1); }); } S.M.forEach((x) => { if (x.entryId) note(x.entryId); });
      if (g) topic = g.id ? { id: g.id, sure: g.rel ? 0.6 : 0.85 } : null; else if (topic) topic.sure *= 0.9; const th = {}; S.M.forEach((x) => { const t = K.type(x.entryId); if (!t || t === 'character' || (topic && topic.id === x.entryId)) return; (th[t] = th[t] || new Set()).add(x.entryId); }); Object.keys(th).forEach((t) => { things = things.filter((x) => K.type(x.id) !== t); th[t].forEach((id) => things.push({ id, sure: th[t].size > 1 ? 0.4 : 0.6 })); });
      if (!inside.length && S.str.replace(/[^一-龠ァ-ヴぁ-ん]/g, '').length > 3) asked = false; recent.push(new Set(S.M.map((x) => x.entryId).filter(Boolean))); if (recent.length > 4) recent.shift();
    };
    let qi = 0; const L = a.sentences;
    const step = (ms) => {
      KNOW = K; const t0 = ms > 0 ? Date.now() : 0; // 途中で、ほかの作品や話を比べていることがある
      while (qi < L.length) { read1(L[qi], qi); qi++; if (ms > 0 && Date.now() - t0 >= ms) return qi >= L.length; }
      return true;
    };
    return { hits, total: L.length, at: () => qi, step };
  }

  // ───── 知らせの文 ─────
  const short = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  /** 食い違いを、短い文で言う */
  function say(h, K) {
    const f = h.fact; const src = short(f.src.replace(/。$/, ''), 46); const more = `${h.note ? `（${h.note}）` : ''}${h.level === 'maybe' ? (f.key === 'hand' ? '。わざと持ち替えたのなら、このままで大丈夫です' : '。ちがう人やもののことなら、このままで大丈夫です') : ''}`;
    if (f.key === 'exit') return `「${f.name}」は、設定では${src.replace(/^第\d+話〜/, '').replace(/（(.+)）$/, 'で$1')}しています。このあとの話に出てきます`.replace(/話しています/, '話で退場しています');
    if (f.kind === '年表') return `年表に書いたことと違うようです。年表では「${src}」${more}`;
    const c = f.kind === '色' && /^color:(.+)$/.exec(f.key); const kind = c && c[1] !== 'self' && !(f.name || '').includes(c[1]) ? `${c[1] === '目' ? '瞳' : c[1]}の色` : f.kind; const what = f.name ? `「${f.name}」の${kind}` : kind; const where = f.label && f.label !== f.kind ? `設定（${f.label}）` : '設定';
    return `${what}が、${where}と違うようです。設定では「${src}」${more}`;
  }

  /** 添削の画面での、項目の分け方（髪・瞳・年齢・生物の大きさ・登場範囲は、前からある項目に入れる） */
  function ruleOf(f, K) {
    if (/^(?:color:[髪目]|hairlen)$/.test(f.key) && K.isPerson(f.owner)) return 'appearance'; if (/^(?:age|relage)$/.test(f.key)) return 'age'; if (f.key === 'exit') return 'timeline'; if (/^meas:/.test(f.key) && K.type(f.owner) === 'creature') return 'size';
    if (/^(?:ev:|evplace:|evrole:|evstay:|span:|pace:|weekday|deadat|bornat)/.test(f.key)) return 'cross-time'; if (!f.owner) return f.key === 'dirmap' ? 'cross-thing' : 'cross-world'; return K.isPerson(f.owner) ? 'cross-person' : 'cross-thing';
  }

  /** 「この指摘を無視」の印。どの設定の、どんなことについて、本文のどの言葉か（同じ言葉でも、別の設定の指摘は消えない） */
  const keyOf = (h, K, words) => `${ruleOf(h.fact, K)}|${words}|${h.fact.owner || ''}|${h.fact.key}`;

  NS.CrossCheck = { compile, prepare, check, begin, say, ruleOf, keyOf, flashAt, sentence, context, verbs, evHits };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
