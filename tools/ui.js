/*
 * 夢筆 お試し版 — 練習帳だけ使えるようにする・お試し版だと分かるようにする（アプリのほかのファイルのあとに読み込む）
 *  ・新しい作品・取り込み・バックアップの読み込みは断る（お試し版で本当の作品を書いてしまい、本番で見つからない、とならないように）。
 *    「新しい作品」のボタンは、案内の説明が指しているので出したままにし、押したら理由を知らせる。ほかの入口は一覧に出さない
 *  ・作品の一覧の上に、ここが何か・自分の作品はどこか・今回の新しいところを書く
 *  ・画面のいちばん上に「お試し版」の札をいつも出す（押す所はふさがない）
 */
(function (NS) {
  'use strict';
  const { UI, App, Store, Tour } = NS;
  const { h, btn, toast } = UI;
  const INFO = window.OTAMESHI_INFO || {};
  const day = String(INFO.date || '').replace(/^\d+-0?(\d+)-0?(\d+)$/, '$1月$2日');
  const SORRY = 'お試し版で使えるのは、練習帳だけです。作品は、いつもの夢筆で作ってください';
  const refuse = async () => { toast(SORRY, 'info'); return null; };

  // ───── 練習帳（と、見学ツアーが使うサンプル）のほかは、作らせない・保存させない ─────
  const allowed = (p) => !!p && (p.practice === true || Tour.isPractice(p) || p.sample === true || /（サンプル）$/.test(p.title || ''));
  const save = Store.saveProject;
  Store.saveProject = function (p, ...rest) {
    if (!allowed(p)) return Promise.reject(new Error(SORRY));
    return save.call(this, p, ...rest);
  };
  Store.importProject = () => Promise.reject(new Error(SORRY));
  App.createProject = refuse;
  App.importBackup = refuse;
  App.canInstall = () => false; // ホーム画面に入れるのは、本番だけ
  if (NS.ImportDialog) {
    const open = NS.ImportDialog.open;
    NS.ImportDialog.open = function (opts, ...rest) { return opts && opts.mode === 'new' ? refuse() : open.call(this, opts, ...rest); };
  }

  // ───── 作品の一覧 ─────
  const HIDE = ['サンプル作品を開く', 'バックアップから読み込む', 'テキストを取り込む', 'アプリとして入れる'];
  const isNew = (b) => !!b && b.textContent.trim() === '新しい作品';
  async function fresh() {
    const ok = await UI.confirm('はじめて開いた人と同じ画面から始めます。いまの練習帳は、もう開けなくなります。いつもの夢筆の作品は変わりません。', { okLabel: 'はじめから試す' });
    if (ok) window.OTAMESHI.fresh();
  }
  const event = ([row, when, title, desc, sync, nowAt, kind]) => Object.assign({ id: UI.uid('t'), when, title, desc: desc || '', row }, sync ? { sync } : {}, nowAt ? { now: true } : {}, kind ? { kind } : {});
  /** 例の種類：はじめからある「重要」「些細な事」に、「伏線」を足したもの */
  const KINDS = () => NS.Timeline.DEFAULT_KINDS.concat(Object.assign({ id: 'hint' }, NS.Timeline.KIND_EXAMPLES[0])).map((k) => Object.assign({}, k));
  /** 練習帳に入れる、例の年表（上の段が現代、下の段が異世界） */
  function exampleTimeline(p) {
    const now = UI.uid('tr'); const other = UI.uid('tr'); const same = UI.uid('ts');
    p.timelineRows = [{ id: now, name: '現代' }, { id: other, name: '異世界' }];
    p.timeline = [
      [other, '王国暦297年', '魔王が封じられる', '北の塔に、7つの鍵で閉じこめた。', '', false, 'major'],
      [now, '2010年', '佐藤蓮、生まれる', '港町の、小さな本屋の長男。'],
      [now, '2026年4月', '交通事故にあう', '高校の入学式の帰り道。', same, false, 'major'],
      [other, '王国暦312年 春', '写本師の家に生まれ変わる', '前世の記憶を持ったまま、リオとして生まれる。', same],
      [now, '2030年', '友人たちが墓参りをする', '1人だけ、来なかった友人がいる。', '', false, 'hint'],
      [other, '王国暦327年 秋', '王都の写本工房に弟子入り', '朝が早くて、つらい。', '', true, 'minor'],
      [other, '王国暦330年', '封印がゆるむ', '塔の鍵が、1つ割れていた。', '', false, 'major'],
      [other, '3日後', '封印の間へ向かう', '師匠と、2人で。'],
    ].map(event);
    p.timelineKinds = KINDS();
  }
  /** 何日かおきの出来事がならぶ、例の年表（「最大」で1日ずつの丸、「最小」でまとまった丸になる） */
  function exampleDays(p) {
    const now = UI.uid('tr'); const other = UI.uid('tr'); const same = UI.uid('ts');
    p.timelineRows = [{ id: now, name: '現代' }, { id: other, name: '異世界' }];
    p.timeline = [
      [now, '2026年4月7日', '入学式', '桜が、もう散りはじめていた。', same],
      [now, '2026年4月8日', '部活の見学', '文芸部は、部員が1人だけ。', '', false, 'minor'],
      [now, '2026年4月10日', '図書室で、古い本を見つける', '読めない文字で書いてある。', '', true, 'hint'],
      [now, '2026年4月21日', '本の中から、声がする', '「だれか、いるのか」', '', false, 'major'],
      [now, '2026年6月11日', '消えた先輩の日記を読む', '最後の日付は、4月7日。', '', false, 'hint'],
      [now, '2026年6月13日', '先輩の家をたずねる', '部屋は、4月のままだった。'],
      [now, '2026年7月20日', '図書室から、消える', '夏休みの初日。', '', false, 'major'],
      [now, '2026年7月21日', '家族が捜しはじめる'],
      [other, '王国暦312年4月7日', '先輩が、城の前で目をさます', '手に、古い本を持っていた。', same, false, 'major'],
      [other, '翌日', '騎士に助けられる', '言葉が、通じない。'],
      [other, '3日後', '言葉を習いはじめる', '最初に覚えたのは「水」。', '', false, 'minor'],
      [other, '10日後', '本に、声をかける', '「だれか、いるのか」', '', false, 'hint'],
      [other, '王国暦312年7月20日', '城の前に、だれかが現れる', '', '', false, 'major'],
    ].map(event);
    p.timelineKinds = KINDS();
  }
  /** 月日がある世界（現代）と、ない世界（異世界。季節と「3日後」だけで書く）が並ぶ、例の年表 */
  function exampleMonths(p) {
    const now = UI.uid('tr'); const other = UI.uid('tr'); const go = UI.uid('ts'); const back = UI.uid('ts');
    p.timelineRows = [{ id: now, name: '現代' }, { id: other, name: '異世界' }];
    p.timeline = [
      [now, '2026年4月7日', '入学式', '桜が、もう散りはじめていた。'],
      [now, '2026年5月12日', '図書室の、開かない棚', '司書の先生も、鍵を知らない。', '', false, 'hint'],
      [now, '2026年6月20日', '図書室から、消える', '閉館のチャイムが鳴っていた。', go, false, 'major'],
      [other, '王国暦312年 春', '城の前で目をさます', '手に、古い本を持っていた。', go, false, 'major'],
      [other, '3日後', '騎士に助けられる', '言葉が、通じない。'],
      [other, '王国暦312年 夏', '言葉を習いはじめる', '最初に覚えたのは「水」。', '', true, 'minor'],
      [other, '王国暦312年 秋', '元の世界へ帰る', '', back, false, 'major'],
      [now, '2026年12月18日', '図書室で見つかる', '半年がたっていた。', back],
    ].map(event);
    p.timelineKinds = KINDS();
  }
  /** 時間の進み方が違う世界の、例の年表（現代の1日＝異世界の1年。図書室と王都で、2回つながる） */
  function examplePace(p) {
    const now = UI.uid('tr'); const other = UI.uid('tr'); const go = UI.uid('ts'); const back = UI.uid('ts');
    p.timelineRows = [{ id: now, name: '現代' }, { id: other, name: '異世界', pace: { base: 1, baseUnit: 'd', own: 1, ownUnit: 'y' } }];
    p.timeline = [
      [other, '王国暦305年', '王女が生まれる'],
      [now, '2026年7月20日', '図書室で光に包まれる', '夏休みの初日。', go],
      [other, '王国暦312年', '王都の広場で目をさます', '言葉が、なぜか分かる。', go],
      [now, '2026年7月23日', '家族が捜しはじめる'],
      [other, '王国暦315年', '騎士見習いになる'],
      [other, '王国暦319年', '王女の近衛騎士になる', '', '', true],
      [now, '2026年7月30日', '図書室で見つかる', '10日しかたっていない。', back],
      [other, '王国暦322年', '元の世界へ帰る', '10年がすぎていた。', back],
    ].map(event);
  }
  /** 造語の文字の例：手で描いた、少しゆがんだ文字（[読み, 意味, 線の点]）。読みをつなぐと「ほしぞら」と書ける */
  const HAND = [
    ['ほ', '星', ['335 155 332 267 309 380 298 513 300 611 289 682 283 811', '154 372 297 363 401 347 485 348 615 332 655 324', '596 483 651 481 676 485 697 494 716 507 740 530 759 555 771 581 774 611 770 632 752 672 718 711 665 742 639 750 613 753 587 751 552 740 520 724 491 702 476 683 465 662 460 639 460 617 468 586 483 559 496 542 522 518 566 495']],
    ['し', '静けさ', ['295 251 257 297 239 328 227 364 224 400 240 515 247 541 315 666 329 684 345 701 426 765 469 786 519 792 578 792 618 780 693 745', '648 168 651 220 649 304 658 358 662 445']],
    ['ぞ', '空・広がり', ['235 215 365 231 435 247 556 249 617 254 676 253 773 265 730 302 679 355 615 402 549 468 476 529 419 594 375 631 319 697 234 779 299 785 376 778 534 776 623 787 702 786 761 790', '567 477 681 488 776 490']],
    ['ら', '家・囲い', ['256 369 292 367 356 354 491 337 596 337 692 326 708 509 724 598 725 699 732 774 659 780 594 781 532 788 426 780 259 784 261 734 256 664 256 594 245 496 252 386', '518 131 514 192 501 275 500 382 489 444 483 508 472 560']],
  ];
  function exampleGlyphs(p) {
    p.glyphs = HAND.map(([ch, name, strokes]) => ({ id: UI.uid('gl'), ch, name, note: '', strokes: strokes.map((d) => ({ w: 46, d: d.split(' ').map(Number) })) }));
  }

  /** 国が3つある、例の地図（国の名前だけ、物語に合わせて付け替える。面積の大きい順） */
  const LANDS = ['エルミナ王国', 'ガラン帝国', 'ザハル王国'];
  function landMap() {
    const m = NS.MapEngine.newMap('物語の大陸', { preset: 'continent', size: 's', seed: 11, land: 0.5, palette: 'teal', climate: 'temperate', stamps: true, rivers: true, countries: true, countryCount: LANDS.length });
    const old = [...new Set(m.areas.map((a) => a.name))]; const to = (t) => LANDS[old.indexOf(t)] || t;
    m.areas.forEach((a) => { a.name = to(a.name); }); m.labels.forEach((l) => { l.text = to(l.text); });
    return m;
  }
  /**
   * 人物の新しい欄（種族・平均寿命・民族・国籍・ギフト）に、書いたあとの様子が見える例。ミオの国籍だけは、自分で選んでみられるように空けてある
   * dry … 例の印を調べるだけのとき（作るのに時間がかかる地図は、名前だけにする）
   */
  function examplePeople(p, dry) {
    const who = (id, name, reading, color, fields, gifts) => ({
      id, type: 'character', name, reading, aliases: [], color, fields, custom: [], relations: [], appear: {}, notes: '',
      gifts: (gifts || []).map((g, i) => Object.assign({ id: `${id}-g${i + 1}`, name: '', kind: 'ギフト', effect: '', from: '', rank: '', limit: '', cost: '' }, g)),
    });
    p.entries = [
      who('ex-ren', '佐藤レン', 'さとうれん', '#4a6fa5', { role: '主人公', gender: '男', age: '16', firstPerson: '俺', race: '人間', lifespan: '約84年', nation: '日本（前世）／エルミナ王国', origin: 'reborn', originWorld: '現代の日本（高校生）' }, [
        { name: '言語理解', effect: '知らない言葉でも、聞いて、話して、読める', from: '生まれ変わるとき、女神から' },
        { name: '鑑定', effect: '見た人や物の、名前・性質・強さが分かる', from: '生まれ変わるとき、女神から', rank: 'A', limit: '1日3回まで。ウソをついている相手には効かない', cost: '使うたびに、しばらく目がかすむ' },
        { name: '写本', kind: 'スキル', effect: '一度見た文字を、そのまま書き写せる', from: '王都の工房で、3年かけて身につけた' },
      ]),
      who('ex-sylph', 'シルフィ', 'しるふぃ', '#4f8f84', { role: 'レンの仲間', gender: '女', age: '320', firstPerson: 'わたし', race: 'エルフ', lifespan: '1000年', ethnic: '森の民', nation: 'エルミナ王国' }, [
        { name: '風の守り', kind: '加護', effect: '矢や石が、風にそらされて当たらない', from: '生まれた日に、森の精霊から', limit: '森から離れるほど、弱くなる' },
      ]),
      who('ex-balk', 'バルク', 'ばるく', '#a47860', { role: '鍛冶屋', gender: '男', age: '95', firstPerson: 'わし', race: 'ドワーフ', lifespan: '300年', ethnic: '山の民', nation: 'ガラン帝国' }, [
        { name: '鉄の声', kind: '生まれつきの力', effect: '鉄をたたくと、どこが弱いか分かる' },
      ]),
      who('ex-mio', 'ミオ', 'みお', '#a6607c', { role: '港町で会う子', gender: '女', age: '14', firstPerson: 'あたし', race: '獣人', lifespan: '60年', ethnic: '海の民' }),
    ];
    p.maps = dry ? LANDS : [landMap()];
  }

  /** 投稿サイト・新人賞に出してみる、例の作品（サンプル作品の本文と、あらすじ） */
  function exampleNovel(p) {
    const s = NS.Sample.create();
    p.chapters = s.chapters.map((c) => ({ id: UI.uid('c'), title: c.title.replace(/（執筆中）$/, ''), body: c.body })); p.synopsis = s.synopsis;
    p.author = ''; delete p.prizes; p.goal = Object.assign({}, p.goal, { deadline: '' });
  }
  /** 小さな島の、例の地図（「消す」と「海・湖」を試す） */
  function exampleIsland(p, dry) { p.maps = dry ? ['小さな島'] : [NS.MapEngine.newMap('小さな島', { preset: 'island', size: 's', seed: 5 })]; }

  /** 技の名前をためて、本文に入れてみる、例の作品（技を1つ、先に入れてある）。「」の中が、技の名前を入れる所 */
  const SCENE = '　霧の奥で、赤い瞳がいくつも光った。\n　リオは剣を抜き、息をととのえる。刃のまわりで、空気が熱くゆらいだ。\n「」\n　さけぶと同時に、炎が走った。';
  function exampleSkills(p) {
    const s = NS.Sample.create(); const at = Date.parse('2026-12-20T12:00:00+09:00'); // 例の印が毎回変わらないように、決まった日にする
    p.chapters = [{ id: UI.uid('c'), title: '第一話　剣を抜く', body: SCENE }];
    p.entries = s.entries.filter((e) => e.type === 'character');
    p.ideas = s.ideas.filter((i) => i.kind === '技名').map((i) => Object.assign({}, i, { createdAt: at, updatedAt: at }));
  }

  /** 設定資料を1つも書かずに始めた、例の小説（創作ノートで、本文から人物や場所を書き出してみる）。創作ノートは、オフから始める */
  const STORY = [
    ['第一話　霧の朝', '　港町ルーベの朝は、いつも霧から始まる。\n　灯台守の見習いのナギは、十五歳になったばかりだった。黒い髪を後ろで束ね、青い瞳をこすりながら、らせん階段をのぼる。\n「遅いぞ、ナギ」\n　上で待っていたのは、ガルドだ。この灯台を四十年守ってきた、六十五歳の大男である。\n「すみません、師匠。ぼく、また寝坊しちゃって」\n「わしに謝ってどうする。霧に謝れ」\n　ガルドは笑って、あたたかいスープの椀を差し出した。ナギは、ガルドの作る豆のスープが好きだった。\n\n　霧の中で名前を呼ばれても、返事をしてはならない。\n　それが、この町の掟だ。'],
    ['第二話　ガラスの鳥', '　昼すぎ、灯台の戸をたたく者があった。\n　銀色の髪の少女だった。\n「わたくしはリゼット。海鳥商会の娘ですの」\n　リゼットは、布の包みをそっと開いた。中には、ガラスの鳥が入っていた。\n「これは、時告げの鳥。霧が晴れる時刻を、歌って知らせますのよ」\n「ぼくはナギ。……それ、もう鳴かないの？」\n「ええ。北の塔に眠る、もう一羽とそろわなければ」\n　リゼットは、ナギの幼なじみのトーマを知っていた。トーマは、海鳥商会の船で、北へ向かったまま帰らない。\n　ナギは、こぶしをにぎった。\n「ぼくが、探しに行く」'],
  ];
  function exampleNotes(p) { p.chapters = STORY.map(([title, body]) => ({ id: UI.uid('c'), title, body })); p.entries = []; p.ideas = []; delete p.free; }

  /** 「。」を付け忘れた行が2つある、例の文（かぎかっこの中と、「――」で終わる行には、付けなくてよい） */
  const FORGOT = '　空が、昼なのに黒くなった。\n　リオは足を止めて、空を見上げた\n「日が……消えた？」\n　だれかが、小さくつぶやいた。\n　森の奥で、何かが光った\n　そして――';
  function examplePeriod(p) { p.chapters = [{ id: UI.uid('c'), title: '第一話　黒い空', body: FORGOT }]; }

  /** 設定（人物2人・場所1つ・年表2件）と、それに合わない所が3つある、短い文（食い違いのチェックを見る） */
  const TOWER = '　ハルは青い瞳で、沖を見つめた。\n「ひとつ、食うか」\n　トマが差し出した砂糖菓子に、ハルは飛びついた。甘いものには目がないのだ。\n　岬の橋が落ちたのは、冬の嵐の日だった。\n　トマは黙って、海図を広げた。';
  function exampleCross(p) {
    const it = (id, type, name, reading, color, fields, aliases) => ({ id, type, name, reading, aliases: aliases || [], color, fields, custom: [], relations: [], appear: {}, notes: '', gifts: [] });
    p.entries = [
      it('ex-hal', 'character', 'ハル', 'はる', '#4a6fa5', { role: '灯台守の見習い', age: '15', eyes: '緑', hair: '黒の短髪', personality: '甘いものが苦手。' }),
      it('ex-toma', 'character', 'トマ', 'とま', '#8a5a3c', { role: '灯台守', age: '68', personality: '無口。' }),
      it('ex-light', 'place', '岬の灯台', 'みさきのとうだい', '#4f8f84', { desc: '村の東の端に立つ。' }, ['灯台']),
    ];
    p.timeline = [{ id: UI.uid('t'), when: '大陸暦310年 夏', title: '嵐で岬の橋が落ちる', desc: '' }, { id: UI.uid('t'), when: '大陸暦312年 春', title: 'ハルが灯台へ来る', desc: '', now: true }];
    p.chapters = [{ id: UI.uid('c'), title: '第一話　灯台の夜', body: TOWER }]; delete p.crossOk; delete p.crossAi;
  }

  /** 会話の多い例（読み上げを、人物ごとの声で聞く）。人物に性別と年齢を書いておくと、声の高さが分かれる */
  const TALK = '「おはよう、トウヤ」\n\u3000ミナが、ふり返って言った。\n「おはよう。ずいぶん早いな」\n\u3000トウヤが、眠そうに答えた。\n「ふたりとも、席に着きなさい」\n\u3000東先生が、うしろから声をかけた。\n「はい」\n「今日は、海へ行く日ですよね」\n\u3000ミナが、目をかがやかせて聞いた。\n「そうだ。船は、十時に出る」\n\u3000東先生は、黒板に大きく時刻を書いた。\n\u3000窓の外では、白い鳥が二羽、ゆっくりと輪を描いていた。';
  function exampleVoice(p) {
    const who = (id, name, reading, color, fields) => ({ id, type: 'character', name, reading, aliases: [], color, fields, custom: [], relations: [], appear: {}, notes: '', gifts: [] });
    p.entries = [
      who('ex-mina', 'ミナ', 'みな', '#a6607c', { role: '主人公', gender: '女', age: '16', firstPerson: 'わたし' }),
      who('ex-touya', 'トウヤ', 'とうや', '#4a6fa5', { role: 'ミナの幼なじみ', gender: '男', age: '17', firstPerson: '俺' }),
      who('ex-azuma', '東先生', 'あずませんせい', '#4f8f84', { role: '担任の先生', gender: '男', age: '52', firstPerson: 'わたし' }),
    ];
    p.chapters = [{ id: UI.uid('c'), title: '第一話\u3000海へ行く日', body: TALK }];
  }

  /** 設定と同じ言葉が、本文に1つも出てこない例（意味の近い文が「見てほしい」に並ぶのを見る） */
  const SUNNY = '　黒霧の森では、日ざしが地面まで届いていた。\n　リオは湖へ飛びこんで、向こう岸へ渡った。';
  function exampleNear(p) {
    const it = (id, type, name, reading, color, fields) => ({ id, type, name, reading, aliases: [], color, fields, custom: [], relations: [], appear: {}, notes: '', gifts: [] });
    p.entries = [it('ex-rio', 'character', 'リオ', 'りお', '#4a6fa5', { role: '旅の剣士', personality: '泳げない。' }), it('ex-mori', 'place', '黒霧の森', 'くろぎりのもり', '#4f8f84', { desc: '一年中、霧が晴れない。' })];
    p.chapters = [{ id: UI.uid('c'), title: '第一話　森の湖', body: SUNNY }]; delete p.crossOk; delete p.crossAi;
  }

  // ───── 例の入った練習帳（ふだんの練習帳には、手を付けない）─────
  /** 長い文字の並び（地図の高さ）を、短い印にする（同じ中身なら同じ印。そのまま覚えると、保存の場所を使いすぎる） */
  const mark = (s) => { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return s.length + ':' + (h >>> 0).toString(36); };
  /** 例の中身（書き直したかどうかを見分ける）。v … 覚え方の版（1 … 種類を見ていなかったころ・2 … 人物と地図を見ていなかったころ・3 … 本文と、地図の形を見ていなかったころ・4 … アイデアのメモを見ていなかったころ・5 … 創作ノートを見ていなかったころ・6 … 地図の名前・町の名前・国の範囲を見ていなかったころ・8 … 食い違いの「確かめた」と「無視」を見ていなかったころ・9 … 世界観ルールを見ていなかったころ） */
  const contents = (p, v) => JSON.stringify([p.timelineRows || [], p.timeline || [], p.glyphs || []]
    .concat(v >= 2 ? [p.timelineKinds || []] : [])
    .concat(v >= 3 ? [p.entries || [], (p.maps || []).map((m) => [(m.areas || []).map((a) => a.name), (m.labels || []).map((l) => l.text)])] : [])
    .concat(v >= 4 ? [(p.chapters || []).map((c) => [c.title, c.body]), p.synopsis || '', p.author || '', p.prizes || {}, (p.maps || []).map((m) => [mark(m.height || ''), (m.stamps || []).length, (m.lines || []).length])] : [])
    .concat(v >= 5 ? [(p.ideas || []).map((i) => [i.kind, i.body, i.word || '', i.reading || '', i.by || ''])] : [])
    .concat(v >= 6 ? [p.free ? [!!p.free.on, (p.free.cards || []).map((c) => [c.group, c.title, c.reading || '', c.rows, c.body]), p.free.ignore || [], p.free.kinds || {}, p.free.same || {}, p.free.hide || []] : []] : [])
    .concat(v >= 7 ? [(p.maps || []).map((m) => [m.name || '', mark((m.stamps || []).map((s) => (s.name ? s.name + Math.round(s.x) + ',' + Math.round(s.y) : '')).join('/')), mark(JSON.stringify((m.areas || []).map((a) => [a.color, a.points.length, a.points[0]])))])] : [])
    .concat(v >= 8 ? [(p.maps || []).map((m) => (m.real ? mark(JSON.stringify([m.real.edit || {}, m.real.deep || {}, m.real.bare || []])) : ''))] : [])
    .concat(v >= 9 ? [p.crossOk || [], (p.chapters || []).map((c) => c.ignored || [])] : [])
    .concat(v >= 10 ? [p.rules || {}] : []));
  /**
   * 例を開く。例は、いつも「はじめの形」で出す。前に開いたときに書き直していたら、それは残したまま、新しい例をもう1冊作る
   * （前に変えたものが最初に出て、直っていないように見えることがないように）。
   * key … 覚えておく名前・title … 練習帳の題・fill … 例を入れる・go … 開く所・say … はじめて作ったときの知らせ（なければ、何も知らせない）
   */
  async function openExample(key, title, fill, go, say) {
    const KEY = 'tsuzuri.otameshiExample.' + key;
    if (App.project && App.saveState !== 'saved') await App.saveNow();
    const rec = UI.lsGet(KEY, null) || {};
    const sample = {}; fill(sample, true);
    const sign = JSON.stringify(sample).replace(/"(id|row|sync)":"[^"]*"/g, '"$1"'); // 例そのものの印（番号は毎回変わるので除く）
    let p = rec.id ? await Store.loadProject(rec.id).catch(() => null) : null;
    const changed = !!p && contents(p, rec.v || 1) !== rec.body;
    let made = !p;
    if (changed) p = null;
    if (!p) {
      const n = (await Store.listProjects()).filter((m) => String(m.title || '').replace(/（\d+）$/, '') === title).length;
      p = Store.newProject(title + (n ? `（${n + 1}）` : '')); p.practice = true; await fill(p); await Store.saveProject(p);
    } else if (rec.sign !== sign || rec.shown) { // 例を新しくした・動かして見せる案内が動かした。どちらも、本人は書き直していないので、はじめの形に入れ替える
      await fill(p); await Store.saveProject(p); made = true;
    }
    await App.openProject(p.id, 'lore');
    UI.lsSet(KEY, { id: p.id, sign, v: 10, body: contents(await Store.loadProject(p.id), 10) });
    await go();
    if (NS.Tips) NS.Tips.hide();
    if (!say) return;
    if (changed) toast('例を、はじめの形で開きました。前に書き直したものは、作品の一覧に残っています', 'info');
    else if (made) toast(say, 'info');
  }
  /** 動かして見せる案内が終わったとき：ここまでに変わった所は案内が動かしたもの、と覚える（次に開くと、はじめの形に戻る。このあと本人が書き直したら、残す） */
  async function seal(key) {
    const KEY = 'tsuzuri.otameshiExample.' + key; const rec = UI.lsGet(KEY, null);
    if (!rec || !App.project || App.project.id !== rec.id) return;
    if (App.saveState !== 'saved') await App.saveNow();
    UI.lsSet(KEY, Object.assign(rec, { shown: true, v: 10, body: contents(await Store.loadProject(rec.id), 10) }));
  }
  const toTimeline = () => App.navigate('lore', { tab: 'timeline' });
  /** f() が何かを返すまで、描き直しのたびに待つ（1.5秒くらいまで） */
  const until = async (f) => { for (let i = 0; i < 90; i++) { const v = f(); if (v) return v; await new Promise(requestAnimationFrame); } return null; };
  /** 年表を開いて、大きさのボタン（「最大」など）を押し、「今」の丸をまん中に出しておく */
  const toSize = (word) => async () => {
    toTimeline();
    const b = await until(() => [...document.querySelectorAll('#view .tlb-zoom')].find((e) => e.textContent.trim() === word)); if (!b) return;
    if (b.getAttribute('aria-pressed') !== 'true') b.click();
    await new Promise(requestAnimationFrame);
    const at = document.querySelector('#view .tlb-now'); const wrap = at && at.closest('.tlb'); if (wrap) { const [r, w] = [at, wrap].map((e) => e.getBoundingClientRect()); wrap.scrollLeft += r.left + r.width / 2 - w.left - w.width / 2; }
  };
  /** 人物を開いて、その見出しの所まで送る（keep … 開いておくカードの名前） */
  const toPerson = (id, word, keep) => async () => {
    App.navigate('lore', { id }); await new Promise(requestAnimationFrame);
    const el = await until(() => [...document.querySelectorAll('#view .form-section')].find((e) => e.textContent.startsWith(word))); if (!el) return;
    const g = keep && [...document.querySelectorAll('#view .gift')].find((e) => e.textContent.includes(keep)); if (g) g.open = true;
    el.scrollIntoView({ block: 'start' });
  };
  const PEOPLE = ['people', '練習帳：異世界に生まれ変わった人たち', examplePeople];
  /** 作品の一覧に戻り、「お知らせ」に、読んでいないものが2つある形にする（お試し版の中の記録だけ。本番の「お知らせ」には触れない） */
  const toNews = () => { UI.lsSet(NS.News.KEY, NS.News.NEWS[2].id); App.navigate('home'); };
  const ROWS = ['timeline', '練習帳：現代と異世界の年表', exampleTimeline];
  const DAYS = ['days', '練習帳：何日かおきの年表', exampleDays];
  const MONTHS = ['months', '練習帳：月日のある世界と、ない世界', exampleMonths];
  const NOVEL = ['novel', '練習帳：星降る王国の見習い騎士', exampleNovel];
  // ───── 書いた日の証拠 ─────
  const PROOF = ['proof', '練習帳：書いた日の証拠', exampleNovel];
  /**
   * 案内の間だけ出す、見本の証拠。外へは何も送らず、見せ終わったら消す。
   * 本人がほんとうに残したものと混ざらないように、案内は「（見本）」の練習帳でだけ動かす。本人がそこで始めていたら、その練習帳は残して、新しく作る
   */
  const proof = {
    KEY: 'tsuzuri.otameshiExample.proofshow', MARK: 'sample',
    doc: async (id) => (id ? NS.DateProof.load(id).catch(() => null) : null),
    async clear(id) {
      const pid = id || (App.project && App.project.id); const d = await proof.doc(pid); if (!d) return;
      for (const x of d.items) if (x.id.startsWith(proof.MARK)) await NS.DateProof.remove(pid, x.id);
    },
    async open() {
      const rec = UI.lsGet(proof.KEY, null);
      if (rec && rec.id) { await proof.clear(rec.id); const d = await proof.doc(rec.id); if (d && (d.on || d.items.length)) UI.lsSet(proof.KEY, null); }
      await openExample('proofshow', '練習帳：書いた日の証拠（見本）', exampleNovel, () => App.navigate('write'));
      return until(() => document.querySelector('.editor-input'));
    },
    /** 見本を入れる。list … [残した日時, 自動か, 台帳の番号（0 は確定待ち）, その時の話（[題, 本文]の並び）]。どれも、この練習帳の本文から作る */
    async put(list, author) {
      const p = App.project; const T = NS.DateProof._t; const texts = {}; const items = [];
      for (const [i, [at, auto, block, was]] of list.entries()) {
        const parts = []; let chars = 0;
        for (const [title, body] of was) { const k = await T.keyOf(body); texts[k] = body; parts.push([title, k]); chars += NS.Text.countChars ? NS.Text.countChars(body) : body.length; }
        items.unshift({ id: proof.MARK + (i + 1), at, auto, fmt: 1, title: p.title, author, parts, chars, digest: T.hex(await T.sha256(T.file1(p.title, author, was))), nonce: String(i + 1).repeat(32).slice(0, 32), ots: 'AAAA', from: [0, 1, 2], sent: at, asked: at,
          block, blockAt: block ? at + 5 * 3600000 : 0, seen: !!block });
      }
      return NS.DateProof.unpack(p.id, { v: 1, on: false, since: 0, items, texts });
    },
    /** 見本を3つ（確定2つ・確定待ち1つ） */
    sample() {
      const p = App.project; const ago = (n) => Date.now() - n * 3600000; const was = (n) => p.chapters.slice(0, n).map((c) => [c.title, c.body]);
      return proof.put([[ago(170), true, 974700, was(1)], [ago(50), true, 975420, was(2)], [ago(2), false, 0, was(3)]], p.author);
    },
    /** まとめて見せる：10日で少しずつ書いた形の見本を入れて、証拠の画面を開く（さいごの1つだけ、確定待ち） */
    async book() {
      await proof.open(); const p = App.project; const all = p.chapters.reduce((n, c) => n + c.body.length, 0);
      /** 全体の f のところまで書いた形（行の終わりで切る） */
      const was = (f) => { let left = Math.round(all * f); const o = []; for (const c of p.chapters) { if (left <= 0) break; o.push([c.title, left >= c.body.length ? c.body : c.body.slice(0, Math.max(1, c.body.lastIndexOf('\n', left)))]); left -= c.body.length; } return o; };
      const at = (day, h, m) => { const d = new Date(); d.setDate(d.getDate() - day); d.setHours(h, m, 0, 0); return +d; };
      await proof.put([[at(9, 22, 14), true, 974480, was(0.14)], [at(8, 23, 5), true, 974630, was(0.27)], [at(6, 21, 40), true, 974900, was(0.41)], [at(5, 7, 32), true, 974960, was(0.38)], [at(3, 22, 51), true, 975340, was(0.63)], [at(1, 21, 18), true, 975610, was(0.86)], [Math.min(Date.now() - 60000, at(0, 7, 45)), false, 0, was(1)]], pen.NAME);
      NS.DateProofDialog.open(); return until(() => document.querySelector('.modal .dp-list'));
    },
    async end() { await proof.clear(); await seal('proofshow'); },
  };
  // ───── ペンネーム ─────
  /** 案内の間だけ、見本の名前にする。見せ終わったら、前の名前（決めていなければ、何もない形）に戻す。途中で閉じたときは、次に開いたとき（どの画面でも）か、作品の一覧に戻ったときに戻す */
  const pen = {
    KEY: 'tsuzuri.otameshiExample.penshow', NAME: '夢野 筆',
    async back() { const r = UI.lsGet(pen.KEY, null); if (!r) return; UI.lsSet(pen.KEY, null); await NS.PenName.set(r.name || ''); },
    async open() {
      await pen.back(); const name = await NS.PenName.load();
      await openExample(...NOVEL, () => App.navigate('write'));
      UI.lsSet(pen.KEY, { name }); await NS.PenName.set('');
      App.openSettings('data'); return until(() => document.querySelector('.modal .pen-go'));
    },
    async end() { await pen.back(); await seal('novel'); },
  };
  const SKILL = ['skill', '練習帳：技の名前', exampleSkills];
  const NOTE = ['notes', '練習帳：設定を書かずに始めた小説', exampleNotes];
  const PERIOD = ['period', '練習帳：句点の付け忘れ', examplePeriod];
  const CROSS = ['cross', '練習帳：設定と食い違う文', exampleCross];
  const NEAR = ['near', '練習帳：意味の近い言葉', exampleNear];
  const VOICE = ['voice', '練習帳：会話の多い場面（読み上げ）', exampleVoice];
  /** 執筆の画面を開いて、波線が付くのを待つ */
  const toMarks = () => { App.navigate('write'); return until(() => document.querySelector('.editor-backdrop .mk')); };
  const toWrite = () => { App.navigate('write'); return until(() => document.querySelector('.editor-input')); };
  /** 一覧から抜いておく、例の作品（水曜の点検が見つけて、一覧に戻す） */
  function exampleLost(p) { p.chapters = [{ id: UI.uid('c'), title: '第一話　夜明けの郵便局', body: '　夜明け前の郵便局に、あかりがひとつ灯っていた。\n　配達員のトワは、宛名のない手紙を、もう一度すかして見た。\n「これは、どこへ届ければいいんだろう」' }]; }
  const LOST = ['lost', '練習帳：夜明けの郵便局', exampleLost];
  /** 人物の一覧（「名前を考える」のボタンがある所）へ */
  const toNames = () => { App.navigate('lore', { tab: 'character' }); return until(() => document.querySelector('#view .lore-list-btns')); };
  const toIdeas = () => { App.navigate('ideas', { tab: 'memo' }); return until(() => document.querySelector('#view .quick-add select')); };
  const toNotes = () => { App.navigate('ideas', { tab: 'notes' }); return until(() => document.querySelector('#view .ideas.notes')); };
  const ISLAND = ['island', '練習帳：小さな島の地図', exampleIsland];
  /**
   * 貼った地図の画像の例。
   * 画像そのものは、この場で手描き風に描いて作る（重い絵を持ち歩かないため）。
   * 本物の使い方では、自分で描いた地図や、ダウンロードした地図の画像を選ぶ。
   */
  const PHOTO = ['photo', '練習帳：貼った地図', (p, dry) => {
    if (dry) { p.maps = ['手で描いた島']; return; }
    const W = 720; const H = 460;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#f3ead6'; g.fillRect(0, 0, W, H);
    // 方眼（手帳のます目のように）
    g.strokeStyle = 'rgba(120,105,80,0.18)'; g.lineWidth = 1;
    for (let x = 20; x < W; x += 20) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); g.stroke(); }
    for (let y = 20; y < H; y += 20) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(W, y + 0.5); g.stroke(); }
    // 海
    g.fillStyle = '#bcd6de'; g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.25; g.fillStyle = '#f3ead6'; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    // 島（ゆらした円）
    const pts = [];
    for (let i = 0; i < 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      const r = 150 + Math.sin(a * 3) * 34 + Math.sin(a * 7 + 1) * 17 + Math.sin(a * 13 + 2) * 8;
      pts.push([W / 2 + Math.cos(a) * r * 1.22, H / 2 + Math.sin(a) * r * 0.86]);
    }
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath();
    g.fillStyle = '#ded3b2'; g.fill();
    g.lineWidth = 2.5; g.strokeStyle = '#4a4233'; g.stroke();
    // 山と木（手描きの記号のように）
    g.lineWidth = 2; g.lineJoin = 'round';
    const hill = (x, y, w) => { g.beginPath(); g.moveTo(x - w, y); g.lineTo(x, y - w * 0.9); g.lineTo(x + w, y); g.stroke(); };
    [[300, 200, 26], [340, 214, 20], [266, 216, 17], [430, 250, 22]].forEach(([x, y, w]) => hill(x, y, w));
    const tree = (x, y) => { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 7); g.stroke(); g.beginPath(); g.arc(x, y - 12, 6, 0, Math.PI * 2); g.stroke(); };
    [[430, 320], [452, 330], [408, 334], [470, 310], [250, 300], [228, 312]].forEach(([x, y]) => tree(x, y));
    // 川
    g.beginPath(); g.moveTo(312, 206); g.bezierCurveTo(330, 260, 300, 300, 330, 356); g.lineWidth = 2.5; g.strokeStyle = '#6d94a6'; g.stroke();
    // 手で書いた字
    g.fillStyle = '#4a4233'; g.font = 'italic 22px serif'; g.textAlign = 'center';
    g.fillText('ここに 村', 520, 230);
    g.font = 'italic 19px serif'; g.fillText('みなと', 250, 380);
    const src = cv.toDataURL('image/webp', 0.9);
    const grid = NS.MapPhoto.gridFor(W, H);
    const m = NS.MapEngine.newMap('手で描いた島', {
      preset: 'land', grid: [grid.gw, grid.gh], palette: 'parchment',
      biome: false, stamps: false, rivers: false, towns: false, names: false, countries: false, landmarks: false, compass: false,
    });
    m.photo = { src, w: W, h: H };
    m.style.kmPerCell = 2;
    m.style.texture = false; m.style.vignette = false; m.style.title = 'none';
    p.maps = [m];
  }];
  /** 地図がまだない例（「現実の世界から作る」を試す） */
  const REAL = ['real', '練習帳：現実の世界の地図', (p) => { p.maps = []; }];
  /** 日本の本物の地図（拡大して見る）。作るのに、データを読む時間と、計算の時間がかかる。前に作った例は、枠が少しせまい（右上の島が切れる）ので、印を変えて作り直す */
  const ZOOM = ['zoom', '練習帳：日本の地図を拡大する', async (p, dry) => {
    if (dry) { p.maps = ['日本（枠を広げた）']; return; }
    await NS.MapReal.load(); const r = await NS.RealMap.makeSoftly('c:JPN', { seed: 5 }, { wait: () => new Promise((k) => setTimeout(k, 0)), say() {}, stop: () => false }); p.maps = [r.map || r];
  }];
  /** 現実の世界地図（線を出す・開く・広げて横へ動かす） */
  const WORLD = ['world', '練習帳：世界の地図', async (p, dry) => {
    if (dry) { p.maps = ['世界']; return; }
    await NS.MapReal.load(); const r = await NS.RealMap.makeSoftly('world', { seed: 5 }, { wait: () => new Promise((k) => setTimeout(k, 0)), say() {}, stop: () => false }); p.maps = [r.map || r];
  }];
  /** 別の惑星が舞台の、例の設定（星の数字を変えて、下の計算と知らせを見る） */
  const PLANET = ['planet', '練習帳：別の惑星が舞台の話', (p) => {
    p.rules = { setting: NS.WorldRules.normSetting({ kind: 'planet', name: 'シルヴァ', dayHours: 26, yearDays: 400, moons: 2 }) };
    p.entries = [{ id: 'ex-lio', type: 'character', name: 'リオ', reading: 'りお', aliases: [], color: '#4a6fa5', fields: { role: '主人公', age: '16' }, custom: [], relations: [], appear: {}, notes: '', gifts: [] }];
  }];
  const toStage = () => { App.navigate('lore', { tab: 'rules' }); return until(() => document.querySelector('.stage-body .stage-summary')); };
  /** 国が8つある、例の地図（国の範囲を見る・直す）。新しく作る地図と同じように、はじめから中まで塗る */
  function exampleNations(p, dry) {
    if (dry) { p.maps = ['エルデの大陸']; return; }
    const m = NS.MapEngine.newMap('エルデの大陸', { preset: 'continent', size: 's', seed: 12, countries: true, towns: true, names: true }); m.style.areaStyle = 'fill'; p.maps = [m];
  }
  const NATIONS = ['nations', '練習帳：国が8つある大陸の地図', exampleNations];
  const toEmptyMap = () => { App.navigate('map'); return until(() => document.querySelector('.map-empty-btns')); };
  /** 地図を描き終わるまで待つ（道具は「選択」、下の「詳細」は閉じた形から始める） */
  const toMap = async () => { App.navigate('map'); for (let i = 0; i < 200; i++) { const m = document.querySelector('.map-progress'); if (document.querySelector('.map-stage canvas') && (!m || m.hidden || !m.getClientRects().length)) return; await new Promise((r) => setTimeout(r, 50)); } };
  /** 地図を開いて、道具を「選択」にする（前に使った道具が残っていることがある） */
  const toLook = async () => { await toMap(); const b = document.querySelector('.map-tool[data-tool="select"]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); };
  /** 地図のある例は、作るのに少し時間がかかる。押したボタンに「用意しています…」と出してから作る */
  const slowly = (run) => async (e) => {
    const b = e && e.currentTarget; const t = b && b.querySelector('span'); const was = t && t.textContent;
    if (b) { if (b.disabled) return; b.disabled = true; b.setAttribute('aria-busy', 'true'); } if (t) t.textContent = '用意しています…';
    try { await UI.afterPaint(); await run(); } finally { if (t) t.textContent = was; if (b) { b.disabled = false; b.removeAttribute('aria-busy'); } }
  };
  // ───── 水曜のメンテナンス ─────
  /**
   * 案内の間だけ、点検の時計を次の水曜に合わせる（お試し版の中の、点検の時計だけ。端末の時計や、ほかの所の時刻は変わらない）。
   * 終わったら、時計も、点検の記録も、はじめの形に戻す
   */
  const MT = NS.Maintenance; const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  const wed = {
    was: null, from: 0, run: null, beat: 0,
    /** 次の水曜の始まりから min 分あとにする。その前の週の分までは、済んだことにする */
    at(min) { MT.clock = () => wed.from + min * 60000; UI.lsSet(MT.KEY, MT.slot(wed.from - 1).key); UI.lsSet(MT.SKIP, null); },
    /** 例の作品を2つ作り、1つを一覧から抜いて（中身は残したまま）、作品の一覧を開く */
    async open() {
      await wed.end();
      await openExample(...LOST, () => {}); const lost = App.project.id;
      await openExample(...NOVEL, () => {});
      wed.was = { keys: [MT.KEY, MT.SKIP, MT.SEEN].map((k) => [k, UI.lsGet(k, null)]), rep: MT.last() };
      wed.from = MT.slot(Date.now()).next; wed.at(-60);
      await Store.care.amend('projects', (list) => list.filter((m) => m.id !== lost));
      MT.count((await Store.listProjects()).length); // はじめて作品ができたところでも、一覧の上に知らせが出るように
      App.navigate('home');
      return until(() => document.querySelector('.mt-strip-main'));
    },
    /** 「メンテナンス中」の画面を出す */
    begin() { wed.at(1); wed.run = MT.begin(false); return wed.run; },
    /** 書いている途中に、その時間になった形にする */
    async writing() {
      App.navigate('write'); await until(() => document.querySelector('.editor-input'));
      const type = () => window.dispatchEvent(new Event('input')); // いま打ったところ、という合図（本文は変えない）
      scrollTo(0, 0); // 下の並びを見せるために送ってあった画面を、戻す
      wed.at(2); type(); MT.tick(); wed.beat = setInterval(type, 30000);
    },
    /** 時計・点検の記録・下の知らせを、案内の前に戻す（2度めからは、何もしない） */
    async end() {
      const w = wed.was; if (!w) return; wed.was = null; clearInterval(wed.beat);
      const b = document.querySelector('.mt-screen .mt-go') || document.querySelector('.mt-screen .mt-skip'); if (b) b.click(); // 出したままなら、閉じる
      if (wed.run) await Promise.race([wed.run, nap(4000)]); wed.run = null;
      MT.clock = () => Date.now(); w.keys.forEach(([k, v]) => UI.lsSet(k, v));
      if (w.rep) await Store.set('checkup', w.rep); else await Store.del('checkup');
      await MT.prepare(); MT.tick();
    },
  };
  const toGlyphs = () => { const M = NS.SigilView && NS.SigilView._mem; if (M) { M.mode = 'glyph'; M.glyph = null; } App.navigate('lore', { tab: 'sigil' }); };
  // 今回の新しいところへ、すぐ行けるボタン（make.mjs の --try で選ぶ）。4つめがあれば、それが true のときだけ出す
  const TRY = {
    feedback: ['「感想を送る」ボタンを見る', 'message', () => {
      const a = document.querySelector('.home-feedback'); if (!a) return;
      if (NS.Tips) NS.Tips.hide(); // 下に出るヒントが、ボタンに重ならないように
      a.scrollIntoView({ block: 'center' }); const b = a.querySelector('a'); if (b) b.focus({ preventScroll: true });
    }],
    news: ['お知らせを開く', 'bell', () => openExample(...ROWS, () => { toNews(); NS.News.open(); })],
    timeline: ['段に分けた年表を見る', 'rows', () => openExample(...ROWS, toTimeline, '例の年表を、別の練習帳に作りました。丸を押すと内容が出て、もう一度押すとしまえます')],
    days: ['1日ずつの丸と、まとまった丸を見る', 'clock', () => openExample(...DAYS, toSize('最大'), '1日が、丸1つになっています。「最小」を押すと、近い日の出来事が、紫の丸にまとまります')],
    months: ['世界ごとの月日を決めてみる', 'calendar', () => openExample(...MONTHS, toSize('最小'), '例の年表を、別の練習帳に作りました。表の下の「月日を決める」を押してみてください')],
    pace: ['時間の進み方が違う世界の例を見る', 'hourglass', () => openExample('pace', '練習帳：時間の進み方が違う世界', examplePace, toTimeline, '例の年表を、別の練習帳に作りました。自由に書き直せます')],
    glyph: ['造語の文字を整えて、書き順を見る', 'feather', () => openExample('glyph', '練習帳：造語の文字', exampleGlyphs, toGlyphs, '手で描いた文字を4つ入れました。「整える」→「きれいに整える」を押してみてください')],
    people: ['種族・民族・国籍の欄を見る', 'users', slowly(() => openExample(...PEOPLE, toPerson('ex-sylph', '種族・民族・国籍'), '国籍は、下の札を押すと変わります。「地図で国を足す」も試せます'))],
    nation: ['地図で国を足してみる', 'map', slowly(() => openExample(...PEOPLE, toPerson('ex-mio', '種族・民族・国籍'), 'ミオの国籍が空けてあります。「地図で国を足す」を押して、国を囲んでみてください'))],
    gift: ['ギフト（特別な力）の欄を見る', 'star', slowly(() => openExample(...PEOPLE, toPerson('ex-ren', 'ギフト・特別な力', '鑑定'), '札を押すと、中身が開いたり、しまえたりします。「もう1つ足す」で増やせます'))],
    shape: ['画面の形と向きを選ぶ', 'turn', () => {
      App.openSettings('view');
      // ダイアログが、はじめの欄に目印（フォーカス）を移したあとで、その所まで送る
      setTimeout(() => { const box = document.querySelector('.modal .shape-settings'); if (!box) return; const b = box.querySelector('button'); if (b) b.focus({ preventScroll: true }); box.scrollIntoView({ block: 'start' }); }, 120);
    }, () => !!(NS.Shape && NS.Shape.touchDevice())], // 指で使う端末にだけある設定
    backup: ['練習帳のバックアップを書き出してみる', 'download', async () => {
      const p = await Tour.openPractice('write'); if (!p) return;
      if (NS.Tips) NS.Tips.hide();
      App.exportBackup(); // 書き出す前の画面 → ファイルができる → 入った所と見つけ方の画面
    }],
    maint: ['「メンテナンス中」の画面を出してみる', 'wrench', async () => { await wed.open(); await wed.begin(); await wed.end(); }],
    notes: ['創作ノートをオンにしてみる', 'book', () => openExample(...NOTE, toNotes, '設定を書いていない、短い小説の練習帳です。「オンにする」を押すと、本文から人物や場所を書き出します')],
    skill: ['技の名前をためてみる', 'sword', () => openExample(...SKILL, toIdeas, '例の技を1つ入れた練習帳です。種類で「技名」を選んで、書いてみてください')],
    prize: ['新人賞の一覧を開く', 'trophy', () => openExample(...NOVEL, () => { App.navigate('write'); NS.PrizeDialog.open(); })],
    sites: ['投稿サイト用の書き出しを開く', 'upload', () => openExample(...NOVEL, () => { App.navigate('write'); NS.PublishDialog.open(); })],
    period: ['句点の付け忘れを直してみる', 'pen', () => openExample(...PERIOD, toMarks, '「。」を忘れた行が2つあります。波線を押すと、その場で直せます。下に、自分でも書いてみてください')],
    voice: ['人物ごとの声で、読み上げてみる', 'volume', () => openExample(...VOICE, toWrite, '会話の多い練習帳です。上のスピーカーのボタンを押すと、人物ごとの声で読みます')],
    near: ['意味の近い言葉の食い違いを見てみる', 'search', () => openExample(...NEAR, () => { App.navigate('lore', { tab: 'check' }); return until(() => document.querySelector('#view .cross-bar')); }, '設定と同じ言葉が本文に1つも出てこない練習帳です。「見てほしい」に、意味の近い文が並びます')],
    cross: ['設定と食い違う所を見つけてみる', 'search', () => openExample(...CROSS, toMarks, '設定と合わない所が3つある練習帳です。波線を押してみてください。「設定資料」→「食い違い」も試せます')],
    proof: ['書いた日の証拠を、ほんとうに残してみる', 'shield', () => openExample(...PROOF, () => { App.navigate('write'); return NS.DateProofDialog.open(); })],
    pen: ['ペンネームを決めてみる', 'pen', () => { App.openSettings('data'); setTimeout(() => { const e = document.querySelector('.modal .pen-name'); if (e) e.scrollIntoView({ block: 'start' }); }, 120); }],
    rights: ['権利と、使うときの決まりを読む', 'book', () => NS.Rights.open()],
    marks: ['かっこ・記号と読点の使い方を読む', 'info', () => NS.Marks.open()],
    dict: ['ものの始まりの辞典を、自分で読み込んでみる', 'dict', () => NS.Dict.openModal('')],
    real: ['現実の世界から地図を作ってみる', 'globe', () => openExample(...REAL, toEmptyMap, '地図がまだない練習帳です。「現実の世界から作る」を押して、好きな国や島を選んでみてください')],
    zoom: ['日本の地図を、拡大してみる', 'search', slowly(() => openExample(...ZOOM, toLook, '日本の地図を、別の練習帳に作りました。2本の指で広げると（パソコンではホイール）、くわしい地図に替わります'))],
    planet: ['舞台の星の数字を変えてみる', 'globe', () => openExample(...PLANET, toStage, '別の惑星が舞台の練習帳です。大気・気圧・大きさ・重力・平均気温を変えると、すぐ下の計算と知らせが変わります')],
    lines: ['世界の地図に、線を出してみる', 'globe', slowly(() => openExample(...WORLD, toLook, '世界の地図を、別の練習帳に作りました。上の「地図の設定」を押して、「地図に重ねる線」で、線を出したり消したりできます'))],
    move: ['世界の地図を、広げて動かしてみる', 'hand', slowly(() => openExample(...WORLD, toLook, '世界の地図を、別の練習帳に作りました。2本の指で広げて（パソコンではホイール）、横へ動かしてみてください'))],
    nations: ['国の範囲を見て、直してみる', 'polygon', slowly(() => openExample(...NATIONS, toLook, '国が8つある地図を、別の練習帳に作りました。国の中を押すと、範囲が光ります。「広げる」「分ける」も試せます'))],
    erase: ['地図の「消す」を試す', 'eraser', slowly(() => openExample(...ISLAND, toMap, '島の地図を、別の練習帳に作りました。「消す」と「海・湖」でなぞって、ちがいを試せます'))],
    hand: ['持つ手に合わせて、並びを変えてみる', 'hand', () => {
      App.openSettings('view');
      // ダイアログが、はじめの欄に目印（フォーカス）を移したあとで、その所まで送る
      setTimeout(() => { const box = document.querySelector('.modal .hand-settings'); if (!box) return; const b = box.querySelector('button'); if (b) b.focus({ preventScroll: true }); box.scrollIntoView({ block: 'start' }); }, 120);
    }],
    mapbig: ['地図を、画面いっぱいにしてみる', 'expand', slowly(() => openExample(...ISLAND, toLook, '島の地図を、別の練習帳に作りました。上の「画面いっぱい」を押すと、地図だけになります。右上の「もとの画面」で戻れます'))],
    photo: ['貼った地図の画像を、さわってみる', 'image', slowly(() => openExample(...PHOTO, toLook, '手で描いた絵を貼った地図を、別の練習帳に作りました。「地図の設定」の「貼った地図の画像」で、濃さを変えたり、隠したりできます'))],
    namehint: ['名前の付け方のヒントを読む', 'dice', slowly(() => openExample(...PEOPLE, toNames, '人物の一覧の「名前を考える」を押すと、候補の下に「名前の付け方のヒント」があります'))],
    ask: ['質問してみる', 'ask', () => NS.AskView.open()],
    aicost: ['AI の料金の画面を見る', 'yen', () => App.openSettings('ai')],
    aikey: ['AI のキーの注意書きを見る', 'alert', () => App.openSettings('ai')],
    login: ['ログインの選び方を見る', 'lock', () => App.openSettings('security')],
  };
  // ───── 変わった所を、動かして見せる案内（show.js・chapters.js） ─────
  const SHOW = window.OTAMESHI_SHOW;
  const LIVE = INFO.live || []; // もう本番に出したもの
  const CHAPTERS = window.OTAMESHI_CHAPTERS({
    seal,
    news: () => openExample(...ROWS, toNews),
    people: (id, word) => openExample(...PEOPLE, toPerson(id, word)),
    timeline: () => openExample(...ROWS, toSize('標準')),
    days: () => openExample(...DAYS, toSize('標準')),
    months: () => openExample(...MONTHS, toSize('最小')),
    maint: wed,
    notes: () => openExample(...NOTE, toIdeas),
    skill: () => openExample(...SKILL, toIdeas),
    prize: () => openExample(...NOVEL, () => { App.navigate('write'); return until(() => document.querySelector('.editor-input')); }),
    sites: () => openExample(...NOVEL, () => { App.navigate('write'); NS.PublishDialog.open({ format: 'narou' }); return until(() => document.querySelector('.modal .publish-go')); }),
    period: () => openExample(...PERIOD, toMarks),
    cross: () => openExample(...CROSS, toMarks),
    near: () => openExample(...NEAR, () => { App.navigate('write'); return until(() => document.querySelector('.editor-input')); }),
    voice: () => openExample(...VOICE, toWrite),
    proof, pen,
    rights: () => { App.navigate('home'); return until(() => document.querySelector('.home-rights')); },
    marks: () => { NS.Marks.open(); return until(() => document.querySelector('.modal .marks')); },
    dict: () => { NS.Dict.openModal(''); return until(() => document.querySelector('.modal .dict-data')); },
    hand: () => { App.navigate('home'); App.openSettings('view'); return until(() => document.querySelector('.modal .hand-settings')); },
    island: () => openExample(...ISLAND, toMap),
    photo: () => openExample(...PHOTO, toLook),
    real: () => openExample(...REAL, toEmptyMap),
    nations: () => openExample(...NATIONS, toLook),
    zoom: () => openExample(...ZOOM, toLook),
    world: () => openExample(...WORLD, toLook),
    planet: () => openExample(...PLANET, toStage),
    namehint: () => openExample(...PEOPLE, toNames),
    ask: () => openExample(...ROWS, () => { App.navigate('home'); return until(() => document.querySelector('.home-ask')); }), // 作品を開いておくと、答えの下に「〇〇を開く」が出る
    ai: () => { App.navigate('home'); App.openSettings('ai'); return until(() => document.querySelector('.modal .ai-bill')); },
  }).filter((c) => (INFO.shows || []).includes(c.key)).sort((a, b) => LIVE.includes(a.key) - LIVE.includes(b.key) || INFO.shows.indexOf(a.key) - INFO.shows.indexOf(b.key)); // 今回の新しいものを先に。あとは --show に書いた順
  const FRESH = CHAPTERS.some((c) => !LIVE.includes(c.key)); // まだ本番に出していないもの（動かして見る案内）があるか
  const NOTE_ONLY = String(INFO.label || '').trim().length > 0; // 動かして見る案内はないが、文だけで知らせる変更があるか
  /** 続けて見せる組：お試し版にだけあるものと、もう本番に出したものは、分ける（新しいものだけを、短く見てもらえるように） */
  const group = (c) => CHAPTERS.filter((x) => LIVE.includes(x.key) === LIVE.includes(c.key));
  const many = (n) => (n < 10 ? `${n}つ` : `${n}個`);
  /** 今回の新しいところの一覧：1つずつ「動かして見る」「自分でさわる」を選べる */
  function chapterList() {
    const main = group(CHAPTERS[0]); const seen = SHOW.seen(); const sum = main.reduce((n, c) => n + SHOW.length(c), 0);
    const next = Math.max(0, main.findIndex((c) => !seen.includes(c.key))); const some = seen.length && main.some((c) => seen.includes(c.key)) && main.some((c) => !seen.includes(c.key));
    return [
      FRESH ? null : h('p', { class: 'show-none' }, NOTE_ONLY
        ? '今回の新しいところは、下の「今回の新しいところ」に文で書いてあります。ここに並ぶ案内は、いつもの夢筆でも、もう使えるものです。'
        : 'いま、お試し版だけにあるものはありません。下に並ぶものは、いつもの夢筆でも、もう使えます。次の新しいものができたら、いちばん上に入ります。'),
      h('p', null, '画面がひとりでに動いて、使い方を見せます。動くのは、例の練習帳の中だけです。'),
      btn(some ? `つづきから、動かして見る` : `${FRESH ? '変わった所を、順番に' : '使い方を、順番に'}動かして見る（${many(main.length)}・${SHOW.span(sum)}）`, { icon: 'play', primary: true, class: 'show-all', onClick: () => SHOW.start(main, next) }),
      ...[false, true].flatMap((live) => { const some = CHAPTERS.filter((c) => LIVE.includes(c.key) === live); return some.length ? [live && FRESH ? h('p', { class: 'show-live' }, 'ここから下は、いつもの夢筆でも、もう使えます') : null, h('ol', { class: 'show-list' }, some.map(item))] : []; }),
    ];
    function item(c) {
      const list = group(c); const i = list.indexOf(c);
      return h('li', { 'data-show': c.key },
        h('p', { class: 'show-name' }, UI.icon(c.icon, 17), h('strong', null, c.title), seen.includes(c.key) ? h('span', { class: 'show-seen' }, UI.icon('check', 13), '見ました') : h('span', { class: 'show-seen' }, SHOW.span(SHOW.length(c)))),
        h('p', { class: 'show-what' }, c.what),
        h('div', { class: 'row wrap' },
          btn('動かして見る', { icon: 'play', small: true, class: 'show-go', onClick: () => SHOW.start(list, i) }),
          TRY[c.own] ? btn('自分でさわる', { icon: 'pen', small: true, ghost: true, class: 'show-own', title: TRY[c.own][0], onClick: TRY[c.own][2] }) : null));
    }
  }
  function note() {
    const news = String(INFO.label || '').split('|').map((x) => x.trim()).filter(Boolean);
    const own = CHAPTERS.map((c) => c.own);
    const tries = (INFO.tries || []).filter((k) => TRY[k] && !own.includes(k) && (!TRY[k][3] || TRY[k][3]()));
    return h('section', { class: 'otameshi-note', 'aria-label': 'お試し版について' },
      h('h2', null, 'お試し版です'),
      h('p', null, '新しい版を、本番に出す前にさわってみる所です。使えるのは練習帳だけです。'),
      h('p', null, h('strong', null, 'あなたの作品は、いつもの夢筆にそのままあります。'), 'ここには出ません。ここで何を書いても、消しても、変わりません。'),
      h('p', { class: 'otameshi-warn' }, UI.icon('alert', 16), h('span', null, 'ただし、ブラウザの設定から「このサイトのデータ」を消すことだけは、しないでください。いつもの夢筆の作品も、一緒に消えます。')),
      CHAPTERS.length || news.length ? h('div', { class: 'otameshi-new' }, h('span', { class: 'otameshi-tag' }, (FRESH || !CHAPTERS.length ? '今回の新しいところ' : '動かして見る案内') + (day ? `（${day}）` : '')),
        CHAPTERS.length ? chapterList() : null,
        news.length ? h('div', { class: 'otameshi-more' }, CHAPTERS.length ? h('p', null, h('strong', null, FRESH ? 'ほかに変わったこと' : '今回の新しいところ')) : null, h('ul', null, news.map((t) => h('li', null, t)))) : null) : null,
      h('div', { class: 'row wrap otameshi-tries' },
        tries.map((k) => btn(TRY[k][0], { icon: TRY[k][1], onClick: TRY[k][2] })),
        btn('1分で試す', { icon: 'play', primary: !CHAPTERS.length, title: '夢筆の使い方の、はじめの練習です', onClick: () => Tour.start(Tour.FIRST || 'basics') }),
        // 動かして見せる案内と、夢筆の中のチュートリアルは1つに合わせる（本人の要望 #243）
        Tour.runAll ? btn('使い方を、順番に見る', { icon: 'play', title: '機能ごとに、見せてから練習します。途中でやめても、続きから見られます', onClick: () => Tour.runAll() }) : null,
        btn('はじめて開いた画面から試す', { icon: 'rotate', onClick: fresh })));
  }
  function dress() {
    const hero = document.querySelector('#view .home-hero');
    if (!hero || hero.dataset.otameshi) return;
    hero.dataset.otameshi = '1';
    if (NS.PenName && !SHOW.state()) pen.back(); // 案内の途中で閉じたとき
    hero.querySelectorAll('button.btn').forEach((b) => { if (HIDE.includes(b.textContent.trim())) b.hidden = true; });
    hero.parentNode.insertBefore(note(), hero);
  }
  function emptyText() {
    const p = document.querySelector('#view .project-grid .empty p');
    if (p && !p.dataset.otameshi) { p.dataset.otameshi = '1'; p.textContent = 'まだ練習帳がありません。「1分で試す」を押すと、作られます。'; }
  }

  let woke = false;
  /** お試し版を開いて、はじめの画面が出たとき（前に、案内の途中で閉じていたら、見本の名前を片づける） */
  function wake(view) { if (woke || !view.firstElementChild) return; woke = true; if (NS.PenName && !SHOW.state()) pen.back(); }
  document.addEventListener('DOMContentLoaded', () => {
    const view = document.getElementById('view');
    new MutationObserver(() => { wake(view); dress(); emptyText(); }).observe(view, { childList: true, subtree: true });
    // 「新しい作品」：作品名をたずねる前に断る（#view で先に受ける。案内とヒントが見ている document の合図は、そのまま届く）
    view.addEventListener('click', (e) => {
      if (!isNew(e.target.closest('.home-hero button'))) return;
      e.preventDefault(); e.stopPropagation(); refuse();
    }, true);
    document.body.appendChild(h('div', { class: 'otameshi-badge', 'aria-hidden': 'true' }, 'お試し版'));
  });
  window.OTAMESHI_UI = 1; // ここまで来たら、練習帳だけになっている（guard.js が、アプリを始める前に確かめる）
})(window.Tsuzuri);
