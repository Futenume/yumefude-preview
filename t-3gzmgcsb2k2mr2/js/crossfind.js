/*
 * 夢筆 — 設定ごとに、本文の「関係のありそうな所」を集める（設定との照合の画面が使う）
 *  機械が「食い違い」とも「合っている」とも決められない設定も、本文のどこに書いてあるかを並べて、黙って見落とさないようにする。
 *   1. clues … 設定の文から、手がかりを取り出す（中身の言葉・同じ種類の言葉・同じ事を言う言葉のなかま・数の単位・ほかの名前）
 *   2. begin … 本文を比べながら（js/crosscheck.js の visit と touch）、手がかりのある文を、設定ごとに集める
 *   3. rank … 本文によく出る言葉の手がかりは軽くして、確かめる順に並べる
 *  言葉のなかま（GROUPS）は、見つけるためだけに使う（ここから「食い違い」とは言わない）ので、広めにとってある。この表のために書いたもの
 */
(function (NS) {
  'use strict';
  const X = NS.CrossCheck; const J = NS.JaRead; const W = NS.CrossWords; const Con = NS.Consistency;
  const str = (v) => (v == null ? '' : String(v)).trim();
  const KANJI = /[一-龠々]/;

  /** 手がかりにならない、どこにでも出る言葉 */
  const THIN = new Set(('こと 事 もの 物 者 人 人間 方 所 時 頃 日 今 中 内 外 前 後 横 隣 間 様子 姿 気 名 名前 数 年 月 何 誰 自分 彼 彼女 一つ 二つ 一人 二人 全部 全員 両方 片方 全て 作品 物語 世界 話 主人公 役 '
    + '出 入 行 来 見 言 思 有 無 為 上 下 左 右 大 小 多 少 長 高 低 新 古 私 僕 俺 君 時間 場所 人物 普通 本当 最初 最後 途中 以上 以下 必要 可能 特別 特 際 度 分 他 別 各 毎 同 的 性 化 用 第 約 程 位 感 心 思い 出来 持 置 取 付 着 当 合 会 向 立 続 始 終').split(' '));

  /** 同じ事を言う言葉のなかま。＊が付いたものは、うすい手がかり */
  const GROUPS = {
    髪: '髪 髪の毛 毛 前髪 黒髪 銀髪 金髪 白髪 茶髪 赤毛 栗毛 くせ毛 癖毛 巻き毛 縮れ毛 直毛 三つ編み みつあみ おさげ お下げ ポニーテール 結い上げ 束ね 結っ 髷 まげ 坊主頭 丸刈り 刈り上げ 禿げ はげ ハゲ 寝癖 毛先 髪形 髪型 セミロング 梳',
    目: '目 瞳 眼 両目 片目 左目 右目 隻眼 義眼 眼帯 視力 盲目 失明',
    眼鏡: '眼鏡 めがね メガネ サングラス 片眼鏡 モノクル 裸眼 コンタクト 視力 近眼 近視 老眼',
    ほくろ: 'ほくろ ぼくろ 黒子 ホクロ そばかす えくぼ しわ 皺 あざ 痣 しみ シミ 頬＊ 肌＊',
    手袋: '手袋 手ぶくろ グローブ 素手 指先＊ 手の甲＊',
    ひげ: 'ひげ 髭 ヒゲ 口ひげ 顎ひげ 無精ひげ 髯 剃',
    傷: '傷 傷跡 傷痕 古傷 刀傷 切り傷 矢傷 縫い跡 火傷 やけど 怪我 けが 包帯 絆創膏 刺青 入れ墨 タトゥー',
    背: '背 身長 背丈 上背 長身 小柄 大柄 のっぽ 見上げ 見下ろ 巨漢 大男 センチ メートル',
    体格: '太っ 太り 太く 痩せ やせ ふくよか がっしり 華奢 細身 肥え 恰幅 筋肉 体重 キロ',
    肌: '肌 色白 日焼け 日に焼け 褐色 浅黒',
    利き手: '左利き 右利き 利き手 利き腕 左手 右手',
    足: '足 脚 左足 右足 片足 両足 義足 杖 車椅子 松葉杖 引きず 足取り 歩 走 駆け',
    手: '手 腕 左手 右手 両手 片手 左腕 右腕 両腕 片腕 義手 指 掌',
    耳: '耳 左耳 右耳 両耳 聞こえ 聴こえ 聴力 聞き取 呼びかけ ピアス イヤリング 耳飾り',
    声: '声 叫 喋 しゃべ 話し 黙 無口 口数 歌 囁 ささや 怒鳴 大声 小声 返事 答え',
    歯: '歯 牙 噛 かじ 齧 入れ歯',
    服装: '服 着物 洋服 和服 制服 スカート ズボン ドレス 帯 袖 裾 袴 羽織 上着 外套 マント 鎧 帽子 靴 草履 裸足 素足 着替え 脱 羽織っ 纏 まとっ 身に着け 身につけ',
    素顔: '素顔 仮面 面 覆面 顔を隠 布で隠 頭巾 フード 顔',
    歳: '歳 才 十代 還暦 いくつだ いくつな いくつに いくつか＊ 年齢 年上 年下 同い年 若い 若者 年寄り 老人 老婆 老 十代 二十代 三十代 四十代 五十代 六十代 還暦 古希 二十歳 はたち 三十路 四十路 五十路 喜寿 米寿 成人 未成年 子ども 子供 大人 いちばん若い 最年少 最年長',
    誕生日: '誕生日 生まれ 誕生 生誕 産まれ ケーキ＊ プレゼント＊ 夏休み＊ 冬休み＊ クリスマス＊ 正月＊',
    親: '父 母 両親 親 父親 母親 お父さん お母さん 父さん 母さん 親父 おやじ おふくろ 父上 母上 孤児 みなしご 捨て子 遺児 天涯孤独 育ての親 親代わり 拾われ 肉親 家族 実家 生家 血',
    夫婦: '夫 妻 奥さん 旦那 亭主 女房 嫁 婿 結婚 独身 未婚 既婚 結婚指輪 指輪 離婚 やもめ 未亡人 婚約 許嫁 恋人 縁談 花嫁 花婿 新婚 夫婦 連れ合い ひとりで＊ 一人で＊ 家庭',
    きょうだい: '兄 姉 弟 妹 兄さん 姉さん お兄さん お姉さん 兄貴 姉貴 兄上 姉上 兄弟 姉妹 きょうだい 双子 ふたご 一人っ子 ひとりっ子 末っ子 長男 次男 三男 長女 次女 三女 男のきょうだい 女のきょうだい',
    子: '子 子ども 子供 息子 娘 倅 せがれ 赤ん坊 跡取り 跡継ぎ 継が 継い 継ぐ 孫 世継ぎ 産 我が子 わが子',
    暮らし: '一人暮らし ひとり暮らし 同居 暮ら 住 下宿 寮 実家 アパート マンション 家 家族と 両親と 居候 泊ま 帰っ 帰宅 ただいま',
    単身: '単身赴任 出張 赴任 留守 家にいな 帰っ 帰宅 毎晩＊ 仕事 手料理 妻の 夫の 家族と 家族の 夕食',
    身分: '貴族 平民 庶民 王族 皇族 伯爵 侯爵 公爵 男爵 子爵 令嬢 令息 農民 農家 奴隷 名門 名家 家柄 身分 華族 士族 武家 町人 商家 羊飼い 領主 爵位 高貴 卑し 生まれ＊ 育っ＊ 不自由なく',
    跡取り: '婿 婿養子 養子 養女 跡取り 跡継ぎ 代々 入り婿 嫡男 生家 継い 継ぐ 実子 実の子 生まれた＊ 拾われ',
    出身: '出身 生まれ 育ち 育っ 故郷 ふるさと 郷里 実家 生家 訛り なまり 方言 嫁い 生まれ育 祖国 母国 異国 里 国 都 田舎 捨て子 商家 農家',
    仕事: '仕事 働 勤 職 職業 雇 辞め 引退 退職 バイト アルバイト 店 稼ぎ 商売 家業 本業 転職 就職 見習い 弟子 修業 修行 現役 元 刑事 警察 役人 休み 休みなく 毎日＊',
    学校: '年生 組 クラス 教室 担任 入学 転校 転入 卒業 学部 専攻 学校 高校 中学 大学 同級生 先輩 後輩 部活 部長 授業 制服 新入生 編入 年制 学年 進級 最上級生 学期 学院 学園',
    好み: '好き 嫌い 苦手 好物 大好き 大嫌い 得意 好む 好ん 好み 避け 目がな 目を輝かせ 夢中 食べられ 頬張 ほおば 平気 うんざり ごめんだ 喜ん 嬉し 優し 大切 可愛が かわいが 突き飛ば 舌打ち 憎 恨 愛',
    怖さ: '怖 恐 怯え おびえ 震え ふるえ 悲鳴 平気 青ざめ お化け 幽霊 怪談 肝試し 逃げ',
    煙草: '煙草 タバコ たばこ 喫煙 禁煙 吸 灰皿 紫煙 火をつけ 一服 ライター 葉巻 煙管 キセル',
    酒: '酒 飲 呑 酔 下戸 杯 盃 徳利 ビール ワイン 日本酒 酒場 居酒屋 晩酌 二日酔い 酒豪',
    熱いもの: '熱い 熱く 熱々 淹れたて いれたて できたて 出来たて 沸かしたて 猫舌 舌 冷め 冷まし ふうふう 湯気＊ 火傷 ごくごく 飲み干 一気に＊',
    食べる: '食べ 食 飯 頬張 ほおば かじ 齧 口に入れ 口に運 口にし 味 甘い 辛い 苦い 酸っぱい 甘い物 甘いもの 辛い物 辛いもの 辛口 甘口 菓子 料理 平らげ おかわり 腹 空腹 満腹 小食 少食 大食い',
    飲む: '飲 呑 すす 啜 茶 紅茶 お茶 コーヒー 珈琲 緑茶 水 カップ 湯飲み',
    眠り: '眠 寝 起き 早起き 寝坊 夜更かし 寝起き 日の出 夜明け 目覚まし 目を覚ま 目覚め 寝床 布団 ベッド 朝 朝寝坊 徹夜 欠伸 あくび',
    泳ぎ: '泳 水泳 泳ぎ プール 海 溺 飛び込 潜 平泳ぎ クロール 川 水面',
    馬: '馬 乗馬 騎馬 またが 跨 鞍 手綱 馬車 馬上 駆け 駆っ 白馬 黒馬 騎',
    字: '字 文字 読 書 手紙 本 筆 ペン 署名 日記 看板 帳面 読み書き 書物 綴',
    楽器: '楽器 弾 吹 奏 演奏 鍵盤 弦 構え ピアノ ギター 笛 琴 太鼓 トランペット フルート 伴奏 合奏 担当 パート',
    歌: '歌 唄 歌声 合唱 歌手 音痴 音感 絶対音感 音程 旋律 耳がいい＊',
    計算: '計算 算盤 そろばん 勘定 数字 帳簿 算術 暗算 数え',
    料理: '料理 台所 包丁 鍋 煮 焼 炒め 味付け 味見 手料理 自炊 炊',
    運転: '運転 車 ハンドル 免許 愛車 自動車 軽自動車 バイク 自転車 助手席 運転席 アクセル',
    戦い: '戦 剣 斬 刀 槍 弓 矢 射 撃 銃 武器 構え 抜 振る 殴 蹴 斧 大剣 短剣 双剣 盾 得物 剣術 達人 素人 腕前',
    治り: '治 癒 ふさが 塞 傷 薬 手当 包帯 回復 直 血',
    信仰: '神 祈 信じ 信心 教会 神父 礼拝 拝 十字架 お守り 天罰 仏 神様',
    気持ち: '笑 微笑 泣 涙 怒 照れ 無愛想 愛想 無表情 表情 冷静 取り乱 慌て 落ち着 緊張 人見知り 社交的 おしゃべり 明る 陽気 陰気 短気 気長 冷た 温か 優し 厳し 嘘 正直 頑固 素直 怠け 真面目 不真面目 機嫌 気位 理屈 お人好し 疑 騙',
    社交: '人見知り 社交的 内気 引っ込み思案 恥ずかしがり屋 恥ずかしがり 人懐っこ 人なつっこ 話しかけ 話し掛け 声をかけ 声を掛け 打ち解け 初対面 初めて会 知らない人 知らない大人 見知らぬ 人前 大勢 演説 堂々 輪の中 あいさつ 挨拶 自己紹介 仲良く 友達 友だち 恥ずかし 口ごも もじもじ 目をそら 目を逸ら うつむ 俯 人付き合い 孤独 一人で＊ ひとりで＊ 話さな 黙り込',
    度胸: '臆病 小心 勇敢 勇気 度胸 大胆 無鉄砲 向こう見ず 慎重 用心深 気が弱 気弱 怯え おびえ 逃げ 立ち向か 先頭 尻込み 足がすく 立ちすく ためら 躊躇 飛び込 飛び出 突っ込 突っ走 考えるより 計画 段取り かばっ かばう 庇 身を挺 気が強 気の強 気の弱 気の小さ 後ずさ ひる 腰を抜か 平然',
    几帳面: '几帳面 だらしな ずぼら 大雑把 片付 片づ 雪崩 ぐちゃぐちゃ めちゃくちゃ 山積み 足の踏み場 机＊ 書類＊ 散らか 整頓 整理 きちんと 掃除 遅刻 時間どおり 時間通り 忘れ物 忘れっぽ 寝坊 埃 ほこり 脱ぎっぱな 放り出 いい加減 雑 丁寧 きれい好き 潔癖 清潔 汚れ＊ 遅れ＊',
    時間の守り方: '時間に厳 時間にうるさ 時間にルーズ 時間に正確 遅刻 遅れ 時間どおり 時間通り ルーズ 待たせ 待ち合わせ 早めに 五分前 十分前 ぎりぎり 約束の時間 時間を守',
    気の持ち方: '楽天家 心配性 悪いほう 悪い方 くよくよ 悲観 楽観 前向き 後ろ向き なんとかな 気に病 思い悩 案じ 取り越し苦労 のんき 呑気 能天気 気にしな 落ち込 不安',
    気性: '温厚 短気 怒鳴 殴 蹴 癇癪 八つ当たり 穏やか 声を荒 机を叩 気が短 気の短 気が長 おっとり のんびり おおらか 頭に血 かっとな 怒りっぽ 怒らな 厳し 厳格 優し 甘い＊ 叱',
    好奇心: '好奇心 興味 関心 知りたが 首を突っ込 野次馬 無関心 耳を貸 身を乗り出 目を輝か 聞きたが 質問 どうでもい',
    金づかい: '倹約 節約 けち ケチ 無駄遣い 無駄づかい 浪費 値切 気前 おご 奢 小銭 財布 借金 貯金 貯め 贅沢 ぜいたく 金遣い 金づかい 守銭奴',
    頭のよさ: '頭がいい 頭のいい 頭が良 賢 利口 聡明 天才 秀才 勉強 成績 首席 落第 赤点 物覚え 記憶力 忘れっぽ 馬鹿 愚か 間抜け 策 作戦 鈍 鋭 勘がいい 勘が鋭 博識 物知り 世間知らず 試験',
    誠実: '嘘 うそ 正直 正直者 騙 だまし だます ごまか 誤魔化 偽 隠し＊ 打ち明け 白状 裏切 約束 義理堅 律儀 誠実 ずる',
    仲: '仲 仲良し 仲が悪 喧嘩 けんか 仲直り 敵 敵同士 味方 憎 恨 信頼 信用 疑 裏切 助け合 協力 親友 友 友人 仲間 ライバル 好敵手 犬猿 無視 口をきか 笑い合 抱き合 絶交 和解 幼なじみ 幼馴染 初対面',
    方角: '東 西 南 北 東側 西側 南側 北側 北東 北西 南東 南西 東端 西端 南端 北端 端 中央 真ん中 中心 奥 手前 はずれ 外れ',
    階: '階 地下 屋上 階段 エレベーター 最上階 上の階 下の階 階上 階下 一階 二階 三階 四階 五階 平屋 何階 昇降機 建て',
    門: '門 入口 入り口 出口 扉 正門 裏門 城門 門番 玄関 戸口 くぐ',
    水: '水 池 井戸 泉 湖 川 噴水 プール 涸れ 枯れ 汲 澄 濁 凍 氷 水面 溢れ 干上が 流れ 真水 塩水 しょっぱ',
    草木: '草 木 花 枯れ 咲 芽 葉 枝 根 実 畑 庭 薬草 森 林 並木 緑 茂 しおれ 散',
    地形: '山 丘 谷 崖 断崖 絶壁 平原 平野 草原 野原 森 砂漠 島 海辺 海岸 浜 岬 港 盆地 高原 沼 川辺 川沿い 湖畔 山あい 山奥 山頂 ふもと 麓 海 海沿い 内陸 遠く＊ 見渡 見え＊ 地下 坂 街道',
    気候: '雨 雪 晴れ 晴 曇 風 嵐 暑 寒 暖 冬 夏 春 秋 凍 霧 日差し 日が差 陽 木漏れ日 吹雪 梅雨 湿 乾 雷 気温 汗 温暖 日の光',
    人の数: '人 名 住民 住人 人口 世帯 軒 戸 団員 部員 会員 隊員 構成員 生徒 仲間 人数 大勢 無人 誰もいな 一人もいな',
    男女: '男 女 息子 娘 彼女＊ 男子 女子 男性 女性 少年 少女 婦人 娘 青年 姫 王子 役人たち 女人禁制 男子禁制',
    出入り: '入 出 立ち入 立入 禁 閉 開 通 招 追い出 逃げ 抜け出 離れ 出られ 入れ 許 市場＊ 街 町 王都 外',
    距離: '歩 かか 着 遠 近 距離 里 キロ 往復 片道 半日 一日 二日 三日 数日 馬車 船 列車 徒歩 道のり 旅',
    向き: '続 通じ 至 結 駅 学校 橋 渡 街道 上 下',
    材料: '木 木製 石 石造り 鉄 銅 金 銀 鋼 革 布 絹 ガラス 陶器 竹 骨 角 象牙 鼈甲 べっ甲 珊瑚 翡翠 水晶 紙 漆 黄楊 つげ 柘植 作られ 造られ 削 彫 編 塗り 朱塗り 色',
    欠け: '欠け 折れ 割れ ひび 破 千切 破り取ら 抜け落ち 残っ 完全 無傷 そろっ 揃っ きれいに 元どおり 元通り 直 壊れ 止まっ 動い 修理 傷',
    数: '一つ 二つ 三つ 四つ 五つ 六つ 七つ 八つ 九つ 十 ひとつ ふたつ みっつ ただ一つ 唯一 だけ＊ しか＊ 本 枚 個 発 冊 双 対 残り',
    持ち主: '形見 遺品 譲 受け継 もらっ 贈 祖父 祖母 父 母 兄 姉 叔父 伯父 師匠 夫 妻 使っていた 残し 遺 買 拾 作っ 書い 持ち主 借り 盗 奪',
    決まり: '契約 誓い 約束 掟 結 解 破 解除 取り消 一度 二度 何度 いつでも 自由 死ぬまで 永遠 期限 代償 寿命 体 害 禁じ 許さ ならな できな 罰 必ず 使う 使え 使っ',
    効き目: '効 効き目 効果 煙 吸 眠 毒 薬 焚 匂い 香り 治 副作用 飲 塗 利か',
    拠点: '本拠 本拠地 拠点 本部 支部 アジト 根城 隠れ家 本陣 砦 城 屋敷 港町 置 構え 移 詰め所 宿舎',
    従う: '仕え 従 命令 忠誠 忠実 主 王 皇帝 主君 依頼 雇 金で 独立 自由 逆ら 裏切 敵 味方 直属 配下 部下 傭兵',
    集まり: '集ま 集合 開か 会合 例会 定例会 休み 休日 練習 朝練 活動日 毎週 毎月 毎日 毎朝 毎晩 日曜日 月曜日 火曜日 水曜日 木曜日 金曜日 土曜日 日曜 月曜 火曜 水曜 木曜 金曜 土曜 平日 週末 第一 第二 第三 第四 放課後',
    始まり: '結成 設立 創設 創立 建国 発足 旗揚げ 開店 開業 できて できた 新しい 歴史 以来 創業 周年 できたばかり 去年＊ 今年＊ 昨年＊ 昔から＊ 解散 滅び 滅ん 続いて 老舗 代々 代目 前 後',
    店の人: '店主 主人 マスター 女将 おかみ 夫婦 老夫婦 営ん 営む 経営 切り盛り 店番 給仕 店員 店長 若い＊ 年老い＊ 二代目 跡',
    明かり: '電気 電灯 電球 明かり 灯り ランプ 行灯 蝋燭 ろうそく 提灯 電話 ラジオ テレビ 停電 コンセント 蛍光灯 ガス 水道 井戸 薪 電波 圏外',
    大きさ: '大き 大きさ 小さ 巨大 全長 体長 手のひら 掌 犬ほど 猫ほど 馬ほど 牛ほど 小山 見上げ 見下ろ 山のよう 背丈 ほどの＊ ほどもあ＊',
    扱い: '火あぶり 処刑 殺 裁 追 狩 迫害 嫌わ 憎 恐れられ 保護 守 大切 手厚 敬 崇 祀 歓迎 許 助け かくま 匿 差別 平等 高く売れ 飼 飼われ 懐 なつい 懐い 襲',
    昼夜: '夜 昼 真昼 朝 夕 夕方 夜明け 夜中 深夜 日中 昼間 闇 暗 明る 満月 新月 三日月 月夜 夜行 昼行 真夜中 日の光 陽 太陽 日差し 日が沈 日が昇 日光',
    飛ぶ: '飛 空 翼 羽 羽ばた 舞い上が 宙 地を這 這 歩 走',
    火: '火 炎 焔 吐 燃 焼 炎を 火を 煙 灰 熱 焦 火の息',
    群れ: '群れ 群 一匹 一頭 一羽 単独 つがい 仲間 巣 縄張り 孤独 大群 はぐれ',
    子育て: '卵 産 孵 子育て 雛 仔 巣 母乳 乳 親子 繁殖 育て',
    鳴く: '鳴 吠 遠吠え 唸 うな 咆哮 さえず 声 黙 静か 鳴き声',
    すみか: '棲 住 巣 すみか ねぐら 水の中 水中 陸 陸上 海 川 湖 森 山 洞窟 砂 地中 空 木の上',
    餌: '食 餌 えさ 肉 草 魚 虫 血 死肉 獲物 狩 喰 くわえ むさぼ 食らい',
    月日: '春 夏 秋 冬 正月 一月 二月 三月 四月 五月 六月 七月 八月 九月 十月 十一月 十二月 月の初め 月の終わり 終わり＊ 翌日 前日 翌年 前年 翌月 前 後 年前 か月前 日前',
    お金: '円 銭 両 金貨 銀貨 銅貨 値段 代金 払 買 売 安 高い 高価 ただで 無料 料金 給料 日当 財布 値',
    お祭り: '大会 地区大会 県大会 全国大会 金賞 銀賞 銅賞 優勝 敗れ 負け 勝 演奏会 文化祭 体育祭 祭り 祭 儀式',
    病: '病 病気 病死 死 亡くな 亡く 倒れ 熱 薬 医者 病院 毒 事故 殺 葬式 墓 生きて 元気 寿命',
    種族: '種族 人間 エルフ ドワーフ 獣人 竜人 魔族 妖精 吸血鬼 巨人 小人 天使 悪魔 精霊 亜人 人魚 人狼 鬼 妖 人種 民族 血を引 混血 ハーフ 耳 角 尾 牙',
    血液型: '血液型 A型 B型 O型 AB型 輸血',
    生まれかわり: '転生 前世 生まれ変わ 召喚 転移 元の世界 日本 地球 別の世界 異世界 目を覚ま 記憶',
    長: '長 団長 部長 会長 社長 隊長 代表 頭 頭領 首領 率い 束ね まとめ 当主 主 王 国王 女王 皇帝 村長 町長 市長 校長 座長 リーダー',
    天体: '月 満月 新月 三日月 半月 月明かり 月光 月夜 太陽 お日様 日輪 夕日 朝日 夕陽 月が 月の光',
    時刻: '時間 時 鐘 刻 時計 一日 半日 昼 夜 朝 夕',
    曜日: '曜日 日曜 月曜 火曜 水曜 木曜 金曜 土曜 日曜日 月曜日 火曜日 水曜日 木曜日 金曜日 土曜日 週末 平日',
    空気: '空気 息 呼吸 深呼吸 吸い込 酸素 ヘルメット マスク 宇宙服 窒息 風 匂い 火 ボンベ 外に出',
    重さ: '重い 重く 軽い 軽々 軽く 跳 飛び上が ふわり 落ち 重力 体が重 持ち上げ',
    魔法: '魔法 魔術 術 呪文 詠唱 唱え 杖 魔力 魔法陣 魔女 魔法使い 魔術師 回復 蘇 生き返 よみがえ 召喚 結界 呪い',
    進み方: '時間 進み 流れ 向こう こちら 元の世界 現代 異世界 一日 一年 一か月 帰っ 戻っ',
  };

  /** 言葉 → 手がかりの名前の一覧（なかまの表） */
  const BASE = new Map();
  const put = (map, w, k) => { const l = map.get(w); if (l) { if (!l.includes(k)) l.push(k); } else map.set(w, [k]); };
  Object.keys(GROUPS).forEach((g) => GROUPS[g].split(' ').forEach((w0) => { const thin = w0.endsWith('＊'); const w = thin ? w0.slice(0, -1) : w0; put(BASE, w, (thin ? 'q:' : 'g:') + g); }));

  /** 欄ごとの手がかり（「年齢：16」のように、設定の文だけでは何の事か分からないものも、その欄の事だと分かるように）。n:… は数の単位 */
  const FIELD = {
    role: ['仕事'], gender: ['男女', 'きょうだい'], age: ['歳', 'n:歳', 'n:つ', 'n:年'], birthday: ['誕生日', 'n:月', 'n:日', '月日'], height: ['背', 'n:センチ', 'n:メートル', 'n:尺', 'n:寸'], hair: ['髪'], eyes: ['目'], lifespan: ['歳', '病', 'n:歳', 'n:年'], race: ['種族'], humanRace: ['種族'], ethnic: ['種族'], nation: ['出身'], origin: ['出身', '生まれかわり'], skill: ['治り'],
    personality: ['気持ち', '好み'], background: [], relations: ['扱い'], appear: [], active: ['昼夜'], habitat: ['すみか'], diet: ['餌', '食べる'], weakness: ['怖さ'], members: ['人の数', 'n:人'], leader: ['長'], base: ['拠点'], climate: ['気候'], population: ['人の数', 'n:人'], parent: ['方角'], social: ['群れ'], breed: ['子育て'], growth: ['子育て'], voice: ['鳴く'], season: ['気候'],
    length: ['背', '大きさ', 'n:メートル', 'n:センチ', 'n:尺', 'n:丈'], wingspan: ['飛ぶ', '大きさ', 'n:メートル', 'n:丈'], weight: ['体格', 'n:キロ'], danger: ['戦い'], rarity: ['人の数'], rule: ['決まり'], timeline: ['月日'], pace: ['進み方'], weekday: ['曜日', 'n:日'],
  };
  /** 世界の決まり：見出しごとの手がかり */
  const WORLD = {
    お金: ['お金'], 物の値段: ['お金'], 月の名前: ['月日', 'n:月'], 一年のメモ: ['月日', 'n:月', 'n:日'], 時刻の言い方: ['時刻', 'n:時'], 年号: ['n:年'], 月の数: ['天体'], 太陽の数: ['天体'], 太陽の色: ['天体'], 一日の長さ: ['時刻', 'n:時間'], 一年の長さ: ['n:日', '月日'], 平均気温: ['気候', 'n:度'], 重力: ['重さ'], 季節: ['気候', '月日'], 水: ['水', '気候'], 空気: ['空気'],
    身長くらべ: ['背'], 地図の位置関係: ['方角'], 種族: ['種族'], 暮らし: ['食べる', '学校'], '魔法・特別な力': ['魔法'], '宗教・信仰': ['信仰'], '法・しきたり': ['決まり'], '礼儀・作法': ['決まり'], 日付と曜日: ['曜日', 'n:日'],
  };
  const NUMC = /([0-9０-９〇零一二三四五六七八九十百千万]+)(センチ|メートル|キロ|か月|ヶ月|時間|曜日|歳|才|人|名|年生|年|月|日|時|分|秒|階|本|枚|匹|頭|羽|個|冊|発|室|軒|段|つ|度|回|組|尺|寸|里|丈|文|両|銭|円|週|代|番|点|票|杯|膳|隻|艘|台|輪|歩|m|cm|kg)/g;
  const WEIGHT = { w: 1, p: 0.75, v: 0.9, e: 1, n: 0.7, g: 0.55, k: 0.5, q: 0.25, f: 1 };
  /** ことがらが狭く、1つ出てくれば、その設定のことだと見てよいなかま（人見知り・臆病・煙草・泳ぎ など） */
  const NARROW = new Set('g:社交 g:度胸 g:几帳面 g:金づかい g:誠実 g:煙草 g:酒 g:泳ぎ g:馬 g:楽器 g:歌 g:計算 g:運転 g:信仰 g:眼鏡 g:ほくろ g:ひげ g:血液型 g:利き手 g:素顔 g:きょうだい g:夫婦'.split(' '));
  const TWICE = 0.3; // 同じなかまの言葉が、その文に2つ以上（「初めて会う人に話しかけた」）
  const HABIT = 0.5; // 「いつも」「決して」「一度も」など、その人のふだんの様子を言う文（人の、性格・見た目・経歴などの欄だけ）
  const RE_HABIT = /いつも|必ず|かならず|めったに|滅多に|決して|けっして|毎[朝晩日回度]|誰より|だれより|何(?:ごと|事)に?も|一度(?:も|として)|ひとつ(?:し|も|な|の)|一つ(?:し|も|な)|一切|まるで|さっぱり|すぐに?(?:、)?[一-龠ぁ-ん]{1,6}(?:る|う|く|す)(?:。|$)|ばかり|昔から|生まれつき|ふだん|普段|たいてい|しょっちゅう|よく(?!見|聞|言|分|わ)|(?:な|い|の|た)(?:男|女|人|子|少年|少女|青年|娘|老人|人物|性格|性分|たち|タチ|質)(?:だ|で|。|$)/;
  const HABITS = /^(?:personality|looks|background|custom|speech|goal|role|notes|desc)$/;
  /** 「二十五になる」「三十を過ぎて」：数だけの年 */
  const RE_AGENUM = /[0-9０-９〇一二三四五六七八九十]{1,4}(?:に(?:なる|なった|なって|なり|も?満たな|届)|を(?:とうに|とっくに|少し)?(?:過ぎ|越|超|迎)|そこそこ|がらみ|手前(?!の)|半ば)|で(?:今年|来年|来月)|(?:今年|来年|来月)で[0-9０-９〇一二三四五六七八九十]{1,4}/;
  const LABELED = 0.75; // 欄の手がかり（持ち主のことを書いた文に、その欄の言葉があれば、関係があると見る。世界の決まりは、見出しの言葉だけで見る）

  /** 文の中の言葉：[{ w, kind 'n'|'v', s }]（名前の言葉・動きの言葉の漢字の部分） */
  function wordsOf(S) {
    const out = [];
    S.C.forEach((c) => {
      if (c.ent) return; const w = str(c.c); if (!w || c.kind === 'h') return;
      if (c.kind === 'v') { const m = /^[一-龠々]+/.exec(w); if (m) out.push({ w: m[0], kind: 'v', s: c.s }); return; }
      out.push({ w, kind: 'n', s: c.s });
    });
    return out;
  }

  /** 設定ひとつの手がかり：{ 手がかりの名前: 重さ } */
  function cluesOf(it, K, dict) {
    const out = Object.create(null); const add = (k, w) => { if (!(out[k] >= w)) out[k] = w; };
    const own0 = new Set(); const text = it.text; const M = Con.findMentions(text, K.index); const S = X.sentence(text, 0, M, {}); const own = new Set(it.owner ? K.names(it.owner) : []);
    M.forEach((m) => { if (m.entryId && m.entryId !== it.owner) add('e:' + m.entryId, WEIGHT.e); });
    const word = (w, kind) => {
      if (!w || own.has(w)) return; const one = w.length === 1;
      if (kind === 'v') { const v = w[0]; if (!THIN.has(v) && !THIN.has(w)) { add('v:' + v, WEIGHT.v); put(dict, v, 'v:' + v); } }
      else if (!THIN.has(w) && (!one || KANJI.test(w))) {
        add('w:' + w, WEIGHT.w); put(dict, w, 'w:' + w);
        // 「夕焼け組曲」の「組曲」のように、言葉の一部でも気づけるように
        const run = /[一-龠々]{3,}$/.exec(w); if (run) { [run[0].slice(-2), run[0].slice(0, 2)].forEach((x) => { if (!THIN.has(x)) { add('p:' + x, WEIGHT.p); put(dict, x, 'p:' + x); } }); }
        const h = J.norm(w); if (h !== w) { add('w:' + h, WEIGHT.w); put(dict, h, 'w:' + h); put(dict, w, 'w:' + h); }
      }
      // 同じ種類の、別の言葉（松と桐）
      (W.WORDS.get(w) || (kind === 'n' ? (W.locate(w, 0)[0] || {}).ks : null) || []).forEach((x) => add('k:' + x.k, WEIGHT.k));
    };
    wordsOf(S).forEach((x) => word(x.w, x.kind)); if (it.field === 'custom' && it.label) { const L = X.sentence(it.label, 0, [], {}); wordsOf(L).forEach((x) => word(x.w, x.kind)); }
    // 文の中にある、なかまの表の言葉（ひらがなの言葉も）
    scan(text, BASE, (keys) => keys.forEach((k) => { own0.add(k); add(k, NARROW.has(k) ? 0.8 : WEIGHT[k[0]]); })); if (it.field === 'custom') scan(it.label, BASE, (keys) => keys.forEach((k) => add(k, k[0] === 'g' ? LABELED : WEIGHT[k[0]])));
    ((it.field === 'world' ? WORLD[it.label] : FIELD[it.field]) || []).forEach((g) => add(g[1] === ':' ? g : 'g:' + g, LABELED));
    NUMC.lastIndex = 0; let m; while ((m = NUMC.exec(text))) add('n:' + unit(m[2]), WEIGHT.n);
    if (it.type === 'character' && HABITS.test(it.field)) add('h:', HABIT);
    return { out, own: own0 };
  }
  const unit = (u) => ({ 才: '歳', 名: '人', cm: 'センチ', m: 'メートル', kg: 'キロ', ヶ月: 'か月' }[u] || u);

  /** 表 map にある言葉を、文 s の中からぜんぶ拾う（1字の言葉は、漢字の続きの終わりにあるときだけ。「目的」の目は拾わない） */
  function scan(s, map, fn) {
    const n = s.length; const max = Math.min(map.longest || (map.longest = [...map.keys()].reduce((a, w) => Math.max(a, w.length), 1)), 12);
    for (let i = 0; i < n; i++) {
      for (let l = Math.min(max, n - i); l >= 1; l--) {
        const w = l === 1 ? s[i] : s.slice(i, i + l); const keys = map.get(w); if (!keys) continue;
        if (l === 1) { const nx = s[i + 1] || ''; if (KANJI.test(nx) || (KANJI.test(s[i - 1] || '') && /[一-龠々]{2}/.test(s.slice(Math.max(0, i - 2), i)) && !/[髪目瞳耳]/.test(w))) continue; }
        fn(keys, i, i + l, w);
      }
    }
  }

  /** 設定ぜんぶの手がかりを、引きやすい形にする（K … NS.CrossCheck.compile の結果。1回だけ作って、K に付けておく） */
  function index(K) {
    if (K.find) return K.find;
    const dict = new Map(); BASE.forEach((l, w) => dict.set(w, l.slice())); const clues = Object.create(null); const by = Object.create(null); const kinds = new Set(); const field = Object.create(null); const own = Object.create(null);
    K.items.forEach((it) => { const q = cluesOf(it, K, dict); const c = q.out; own[it.id] = q.own; field[it.id] = new Set((FIELD[it.field] || []).map((g) => (g[1] === ':' ? g : 'g:' + g))); clues[it.id] = c; Object.keys(c).forEach((k) => { (by[k] = by[k] || []).push(it); if (k[0] === 'k') kinds.add(k.slice(2)); }); });
    // 種類の表の言葉は、設定に出てくる種類の分だけ
    W.WORDS.forEach((l, w) => { if (w.length > 1 || KANJI.test(w)) l.forEach((x) => { if (kinds.has(x.k)) put(dict, w, 'k:' + x.k); }); });
    dict.longest = 0; return (K.find = { dict, clues, by, field, own });
  }

  /** これだけ手がかりがそろえば、関係のありそうな所に入れる（3 … 持ち主の名前がその文にある、2 … 前の文から続いて持ち主のこと、1 … 近くに名前がある、0 … 名前がない） */
  const NEED = { 3: 0.5, 2: 0.55, 1: 1.1, 0: 1.7 };
  /** 書くことが決まっている欄。その欄の言葉（髪・目・歳など）かほかの名前が文になければ、その設定のことではない（「瞳：緑」と「森の緑」） */
  const CLOSED = /^(?:hair|eyes|age|gender|birthday|height|lifespan|length|wingspan|weight|nation|race|humanRace|ethnic|population|members|leader|base|parent|climate|personality)$/;
  /** 名前のない、だれか（「大男が」「少女は」）。前の文から続く人とは、別の人 */
  const RE_ONE = /(?:[男女人者娘子兵士王師主婆爺客]|少年|少女|青年|たち|達|さん|くん|君|ちゃん|さま|様|先生)$/; const RE_NOTONE = /(?:帽|様|調|椅|扇|格|拍|硝|冊|梯|障|菓|茄|厨|柱|辛|王)子$|(?:一人|自分)$/;
  /** 「セレナ」のあとの「の金色の」まで（間に、ほかの事が入らない） */
  const RE_OWN = /^の[^、。「」をがはにでもへ]{0,9}$/;
  /**
   * 本文を比べながら、設定ごとに関係のありそうな所を集める。step(ミリ秒) を、true が返るまで呼ぶ
   *  返すもの：{ step, hits, touches: { 設定の番号: [{ start, end, keys, near }] }, seen: { 手がかりの名前: 出てきた文の数 }, sentences }
   */
  function begin(text, K, opt) {
    const chNo = (opt && opt.chapterNo) || 0; // 何話目を見ているか（設定の「何話から」で使う）
    const F = index(K); const lines = []; const raw = Object.create(null); const seen = Object.create(null); let sentences = 0;
    const add = (id, S, keys, near) => { const l = raw[id] = raw[id] || []; const z = l[l.length - 1]; if (z && z.start === S.base) { keys.forEach((k) => { if (!z.keys.includes(k)) z.keys.push(k); }); z.near = Math.max(z.near, near); return; } l.push({ start: S.base, end: S.base + S.str.length, keys, near }); };
    const run = X.begin(text, K, Object.assign({}, opt, {
      visit: (S, ids, open) => {
        sentences++; const found = new Map(); // 手がかりの名前 → だれのものか（「セレナの金色の髪」の髪はセレナのもの。'' … 決まらない）
        const whose = S.M.filter((m) => m.entryId && S.str[m.end - S.base] === 'の'); const of = (at) => { for (let i = whose.length - 1; i >= 0; i--) { const e = whose[i].end - S.base; if (e <= at) return at - e <= 10 && RE_OWN.test(S.str.slice(e, at)) ? whose[i].entryId : ''; } return ''; };
        const put1 = (k, at) => { const w = of(at); const x = found.get(k); if (!x) found.set(k, new Set([w])); else x.add(w); }; const last = Object.create(null); // なかまの言葉が、重ならずにいくつあるか
        const names = S.M.map((m) => [m.start - S.base, m.end - S.base]); // 名前の中の字（「黒霧の森」の森）は、手がかりにしない
        scan(S.str, F.dict, (keys, i, j) => { if (!names.some(([a, b]) => a <= i && j <= b)) keys.forEach((k) => { put1(k, i); if (k[0] === 'g') { const l = last[k]; if (!l) last[k] = [1, j]; else if (i >= l[1]) { l[0]++; l[1] = j; } } }); });
        S.M.forEach((m) => { if (m.entryId) found.set('e:' + m.entryId, new Set([''])); }); NUMC.lastIndex = 0; let m; while ((m = NUMC.exec(S.str))) put1('n:' + unit(m[2]), m.index);
        const old = RE_AGENUM.exec(S.str); if (old && !found.has('n:歳')) put1('n:歳', old.index); if (RE_HABIT.test(S.str)) found.set('h:', new Set(['']));
        found.forEach((_, k) => { seen[k] = (seen[k] || 0) + 1; });
        const here = new Set(S.M.map((x) => x.entryId).filter(Boolean)); if (S.speaker) here.add(S.speaker); (S.prons || []).forEach((x) => here.add(x)); const carry = new Set((S.carries || []).map((x) => x.id)); if (S.carry) carry.add(S.carry.id); (S.weakM || []).forEach((x) => { if (x.entryId) carry.add(x.entryId); }); (S.tag || []).forEach((id) => carry.add(id));
        const who = []; ids.forEach((id) => who.push(id, here.has(id) ? 3 : carry.has(id) ? 2 : 1)); here.forEach((id) => { if (!ids.has(id)) who.push(id, 3); }); carry.forEach((id) => { if (!ids.has(id) && !here.has(id)) who.push(id, 2); }); lines.push({ base: S.base, str: S.str, s: S.base, e: S.base + S.str.length, names, who, w: null }); // 言葉の意味の近さ（js/cross.js の closest）で使う。who … だれのことか（番号と、確かさ）
        const alien = (own, it) => it.owner && [...own].every((w) => w && w !== it.owner && K.byId[w].type === it.type); // その言葉は、ぜんぶ、ほかの人（同じ種類の設定）のもの
        const sum = new Map(); found.forEach((own, k) => (F.by[k] || []).forEach((it) => { if (alien(own, it)) return; let x = sum.get(it); if (!x) sum.set(it, x = { n: 0, keys: [] }); const w = F.clues[it.id][k]; x.keys.push(k); x.n += w; if (last[k] && last[k][0] > 1) { x.keys.push('2' + k); x.n += TWICE; } }));
        const someone = S.C.some((c) => !c.ent && c.kind !== 'v' && /^(?:は|が|も)/.test(c.p) && RE_ONE.test(str(c.c)) && !RE_NOTONE.test(str(c.c)));
        const live = new Set(); open.forEach((f) => live.add(f.item)); live.forEach((id) => { const it = K.itemById[id]; if (it && !sum.has(it)) sum.set(it, { n: 0, keys: [] }); }); // その事がらの言葉はあるのに、機械が決められなかった設定
        sum.forEach((x, it) => {
          if ((it.from || it.until) && NS.Since && !NS.Since.inChapter(it, chNo)) return; // その話の時点の設定ではないもの
          const near = !it.owner ? 2 : here.has(it.owner) ? 3 : carry.has(it.owner) && !(someone && /^(?:character|creature)$/.test(it.type)) ? 2 : ids.has(it.owner) ? 1 : 0; const gate = live.has(it.id); const n = x.n + (gate ? 1 : 0);
          if (CLOSED.test(it.field) && !gate && !x.keys.some((k) => k[0] === 'e' || F.field[it.id].has(k) || (it.field === 'personality' && (NARROW.has(k) || k === 'h:' || F.own[it.id].has(k))))) return;
          if (x.keys.length === 1 && x.keys[0] === 'h:' && near < 2) return; const need = it.owner ? NEED[near] : it.field === 'world' && WORLD[it.label] ? 0.7 : 1.4; if (n < need) return; if (!near && it.owner && !x.keys.some((k) => /^[wev]/.test(k))) return; if (gate) x.keys.push('f:'); add(it.id, S, x.keys, near);
        });
      },
    }));
    return { step(ms) { const end = run.step(ms); this.at = run.at; this.total = run.total; if (end && !this.done) { this.done = true; Object.keys(raw).forEach((id) => raw[id].forEach((t) => { [t.start, t.end] = run.back(t.start, t.end); })); lines.forEach((l) => { [l.s, l.e] = run.back(l.s, l.e); }); } return end; }, at: 0, total: run.total, done: false, hits: run.hits, touches: raw, seen, lines, back: run.back, count: () => sentences };
  }

  // ───── 意味の近さ（js/wordnear.js があるときだけ）─────
  /** どんな文にも出てくるので、近さを比べても意味のない言葉 */
  const COMMON = '言う 言 出る 見る 思う 知る 聞く 持つ 入る 返す 続く 日 月 年 間 今日 一人 二人 自分 時 話 取る 立つ 前 気 今度 先 奥 上 下 中 内 後 横 一つ 二つ 三つ 一度 二度 いつも 来る 行く 置く 時間 始める 始まる 終わる 使う 作る 入れる 出す 付ける 付く 開ける 閉める 見える 聞こえる 分かる 歩く 座る 名前 度 分 度々 向く 向ける 同じ 大きい 小さい 多い 少ない 高い 低い 長い 短い 新しい 古い 個 本 数 全 実 元 初 初め 始め 最初 最後 次 先ず 更に 特に 直ぐ 一番 一緒 沢山 様々 色々 多く 勿論 一寸 確り こんな どんな なんて ちゃん ちゃう 感じ 感じる 考える 行う 利用 使用 場所 部分 種類 程度 状態 通り 違う 過ぎる 続ける 合う 合わせる つける かける 受ける 上がる 上げる 伝える 得る 含む 増える 変わる 変える 別 余り 殆ど 必ず 若し 全く 最も 既に 唯 猶 共 代 系 型 名 号 式 台 件 番 品 用 部 会 実際 同時 一部 全体 以外 以前 以降 近い 近く 側 面 位 率 量 額 値 倍 割 辺り 箇所 残る 残す 戻る 進む 進める 向かう 終了 開始 なくなる なれる はじめ はじめる 続き 動き 様子 姿 雰囲気 思い 意味 理由 関係 内容 方法 目的 結果 問題 最近 現在 今回 今後 当時 昨日 明日 先日 本日 当日 毎日 昔 一日 呼ぶ 目 手 顔 声 辺 歩 点 回 個人 普通 基本 特徴 中心 途中 ところ 昨年 今年 去年 来年 今朝 今夜 年間 週間 箇月 日々 何故 如何 主人公'.split(' ');
  /** 色と方角・左右。どれも互いに近いので、「茶色の髪」に「緑の瞳」が並んでしまう。色と方角の食い違いは、照合の決まりのほうで比べる */
  const SIDES = '赤 青 白 黒 緑 紫 紺 藍 橙 朱 紅 黄 銀 金 赤い 青い 白い 黒い 黄色い 茶色い 赤色 青色 白色 黒色 緑色 黄色 茶色 灰色 銀色 金色 桃色 栗色 水色 朱色 紅色 藍色 肌色 褐色 群青 深緑 黄緑 オレンジ ピンク ベージュ カーキ 真っ赤 真っ白 真っ黒 真っ青 北 南 東 西 左 右 北側 南側 東側 西側 左側 右側 左手 右手 両手 片手 左足 右足 右目 左目'.split(' ');
  let dull = null; const isDull = (v) => { if (!dull) dull = new Set(COMMON.concat(SIDES).map((w) => NS.WordNear.find(w)).filter((i) => i >= 0)); return dull.has(v); };
  /** 文の中身の言葉（[語の番号, はじめ, おわり, …]。skip … 名前の所） */
  function plain(s, skip) {
    const l = NS.WordNear.words(s); const out = []; const had = new Set();
    for (let i = 0; i < l.length; i += 3) { const v = l[i]; if (had.has(v) || isDull(v) || (skip && skip.some(([a, b]) => l[i + 1] < b && l[i + 2] > a))) continue; had.add(v); out.push(v, l[i + 1], l[i + 2]); }
    return out;
  }

  /** ひとつの所の確からしさ（本文によく出る手がかりは軽くする）。seen … 作品ぜんぶで数えたもの、N … 文の数 */
  function score(it, t, K, seen, N) {
    const c = K.find.clues[it.id]; const near = it.owner ? [0.55, 0.7, 0.9, 1][t.near] : 1; let n = 0;
    t.keys.forEach((k) => { if (k === 'f:') { n += 0.6; return; } if (k[0] === '2') { n += TWICE; return; } const w = c[k] || 0; const f = (seen[k] || 1) / Math.max(60, N); n += w * (f > 0.2 ? 0.25 : f > 0.08 ? 0.5 : f > 0.03 ? 0.8 : 1); });
    return n * near;
  }

  NS.CrossFind = { GROUPS, index, begin, score, scan, wordsOf, plain };
})(typeof globalThis !== 'undefined' ? (globalThis.Tsuzuri = globalThis.Tsuzuri || {}) : (window.Tsuzuri = window.Tsuzuri || {}));
