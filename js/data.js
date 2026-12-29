// Polandball Classic Game of Life — Data & Board Graph (Zero-Build Static Module)
// Logical folding board: 2400 x 1600 (center fold crease at x = 1200)
window.PBJData = (() => {
  const BOARD_W = 2400;
  const BOARD_H = 1600;
  const TABLE_MARGIN_X = 180;
  const TABLE_MARGIN_Y = 150;

  // Embedded physical plastic roulette well on the folding board
  const ROULETTE_WELL = { x: 675, y: 805, r: 175 };

  // Classic Game of Life plastic car colors
  const CAR_COLORS = [
    { id: 'red', name: 'レッド', body: '#e63946', dark: '#a31b27', light: '#ff7b85', trim: '#ffd166' },
    { id: 'blue', name: 'ブルー', body: '#2563eb', dark: '#173ca3', light: '#7aa7ff', trim: '#f8fafc' },
    { id: 'yellow', name: 'イエロー', body: '#eab308', dark: '#a16f00', light: '#ffe066', trim: '#1e293b' },
    { id: 'green', name: 'グリーン', body: '#16a34a', dark: '#0f6a30', light: '#6ee79c', trim: '#fef08a' }
  ];

  // 16 Playable Countries (all verified in js/polandballRenderer.js)
  const PLAYABLE_COUNTRIES = [
    { id: 'poland', name: 'ポーランド', tagline: '宇宙を目指して突撃！', accent: '#dc143c' },
    { id: 'japan', name: '日本', tagline: '技術とグルメで世界をリード', accent: '#bc002d' },
    { id: 'usa', name: 'アメリカ', tagline: '豪快投資とドリームの象徴', accent: '#3c3b6e' },
    { id: 'uk', name: 'イギリス', tagline: '紳士な戦略と伝統の外交', accent: '#012169' },
    { id: 'france', name: 'フランス', tagline: '文化・美食・革命のエスプリ', accent: '#0055a4' },
    { id: 'germany', name: 'ドイツ', tagline: '堅実な工業と効率重視', accent: '#dd0000' },
    { id: 'italy', name: 'イタリア', tagline: '情熱とアートで陽気に旅する', accent: '#009246' },
    { id: 'spain', name: 'スペイン', tagline: '大航海の血が騒ぐ冒険家', accent: '#c60b1e' },
    { id: 'canada_ball', name: 'カナダ', tagline: '優しさと自然資源の大国', accent: '#d80621' },
    { id: 'brazil_ball', name: 'ブラジル', tagline: 'サンバのリズムで一発逆転', accent: '#009c3b' },
    { id: 'korea_ball', name: '韓国', tagline: 'トレンド発信とスピード勝負', accent: '#0047a0' },
    { id: 'sweden', name: 'スウェーデン', tagline: '北欧デザインと福祉の達人', accent: '#006aa7' },
    { id: 'swiss_ball', name: 'スイス', tagline: '資産管理と精密時計の名手', accent: '#d52b1e' },
    { id: 'australia_ball', name: 'オーストラリア', tagline: '広大な大地とレア資源の王', accent: '#00008b' },
    { id: 'mexico_ball', name: 'メキシコ', tagline: '陽気な祭りと秘宝ハンター', accent: '#006847' },
    { id: 'finland_ball', name: 'フィンランド', tagline: 'サウナと癒しで幸福度No.1', accent: '#003580' }
  ];

  // 11 National Policy Trees x 3 Ranks = 33 stages (replaces traditional jobs)
  const POLICIES = [
    // --- Research Course (High Salary) ---
    {
      id: 'flying_car',
      course: 'research',
      luckyNum: 2,
      icon: '🚗',
      color: '#2563eb',
      ranks: [
        { rank: 1, title: '空飛ぶ車販売国家', salary: 60000, desc: '渋滞ゼロの未来モビリティを世界へ輸出！' },
        { rank: 2, title: '自動運転都市国家', salary: 95000, desc: '国全体がAI交通網になり輸出額が爆増！' },
        { rank: 3, title: '宇宙エレベーター推進国', salary: 145000, desc: '地上から軌道上まで車で直通できる覇権国家！' }
      ]
    },
    {
      id: 'ai_robot',
      course: 'research',
      luckyNum: 4,
      icon: '🤖',
      color: '#4f46e5',
      ranks: [
        { rank: 1, title: '次世代AIロボット開発国', salary: 65000, desc: '世界中で働く親切ロボットを開発・販売！' },
        { rank: 2, title: '自律アンドロイド輸出国', salary: 100000, desc: '家事から探検までこなす万能モデルが大ヒット！' },
        { rank: 3, title: '銀河AI連邦', salary: 155000, desc: '全自動経済でGDPが測定不能レベルに到達！' }
      ]
    },
    {
      id: 'fusion_energy',
      course: 'research',
      luckyNum: 7,
      icon: '⚛️',
      color: '#0891b2',
      ranks: [
        { rank: 1, title: '核融合エネルギー立国', salary: 55000, desc: '夢のクリーン電源を実用化して世界に売電！' },
        { rank: 2, title: '無限電力輸出大国', salary: 95000, desc: '世界中の電気代をまかなう新エネルギー王者！' },
        { rank: 3, title: 'ダイソン球建設国', salary: 150000, desc: '太陽の光まるごと活用する超大国プラン！' }
      ]
    },
    {
      id: 'lunar_resort',
      course: 'research',
      luckyNum: 10,
      icon: '🚀',
      color: '#7c3aed',
      ranks: [
        { rank: 1, title: '月面リゾート開発国', salary: 70000, desc: '低重力ホテルが大人気！ポーランドも羨む計画！' },
        { rank: 2, title: '火星移住推進国', salary: 105000, desc: '赤い大地に新都市を建設して移住ツアー開催！' },
        { rank: 3, title: '恒星間航行連邦', salary: 160000, desc: 'ついに「宇宙に行ける」時代を切り開いた国家！' }
      ]
    },
    // --- Industry Course (Balanced & Fast Start) ---
    {
      id: 'world_gourmet',
      course: 'industry',
      luckyNum: 3,
      icon: '🍜',
      color: '#ea580c',
      ranks: [
        { rank: 1, title: '世界グルメ＆観光立国', salary: 35000, desc: '行列必至の名物料理で観光客が押し寄せる！' },
        { rank: 2, title: 'ミシュラン美食帝国', salary: 65000, desc: '世界中の美食家が毎年訪れるグルメ聖地に！' },
        { rank: 3, title: '宇宙万博ホスト国', salary: 105000, desc: '銀河系からも客が来る究極の食と祭りの都！' }
      ]
    },
    {
      id: 'linear_rail',
      course: 'industry',
      luckyNum: 1,
      icon: '🚄',
      color: '#0284c7',
      ranks: [
        { rank: 1, title: '超高速リニア鉄道輸出国', salary: 40000, desc: '秒単位で正確な超特急を大陸中へ輸出！' },
        { rank: 2, title: '大陸横断チューブ国', salary: 70000, desc: '真空チューブ網で世界を1時間で結ぶ！' },
        { rank: 3, title: '世界瞬間移動網', salary: 115000, desc: '駅に着く前に目的地に着く奇跡のインフラ！' }
      ]
    },
    {
      id: 'game_culture',
      course: 'industry',
      luckyNum: 6,
      icon: '🎮',
      color: '#db2777',
      ranks: [
        { rank: 1, title: 'エンタメ・ゲーム文化発信国', salary: 35000, desc: '大人気ゲームとアニメで世界が熱狂中！' },
        { rank: 2, title: 'ワールドメタバース大国', salary: 70000, desc: '世界中の若者が集う仮想都市の運営国！' },
        { rank: 3, title: '銀河エンタメ帝国', salary: 115000, desc: '宇宙人までファンになる伝説のエンタメ大国！' }
      ]
    },
    {
      id: 'luxury_watch',
      course: 'industry',
      luckyNum: 9,
      icon: '⌚',
      color: '#ca8a04',
      ranks: [
        { rank: 1, title: '精密時計＆高級チョコ輸出国', salary: 45000, desc: '職人技が光るブランド品が高値で飛ぶように売れる！' },
        { rank: 2, title: '世界金融ブランド大国', salary: 75000, desc: '世界中の王室と富豪が信頼する中立ブランド！' },
        { rank: 3, title: '黄金の中立王国', salary: 120000, desc: 'どんな不況でも値崩れしない鉄壁の経済力！' }
      ]
    },
    // --- Frontier Course (Adventure & Bonus) ---
    {
      id: 'ocean_treasure',
      course: 'frontier',
      luckyNum: 5,
      icon: '⚓',
      color: '#0d9488',
      ranks: [
        { rank: 1, title: '海洋資源＆秘宝発掘国', salary: 30000, desc: '大海原に眠る沈没船と希少資源を探査！' },
        { rank: 2, title: '深海レアメタル大国', salary: 75000, desc: '海底基地から超貴重な金属を次々採掘！' },
        { rank: 3, title: 'アトランティス再興国', salary: 135000, desc: '伝説の海底文明を蘇らせ世界の中心へ！' }
      ]
    },
    {
      id: 'desert_park',
      course: 'frontier',
      luckyNum: 8,
      icon: '🏜️',
      color: '#d97706',
      ranks: [
        { rank: 1, title: '砂漠の未来テーマパーク国', salary: 40000, desc: '砂漠に巨大な光るリゾートをドカンと建設！' },
        { rank: 2, title: '黄金のオアシス都市', salary: 80000, desc: '世界一豪華な噴水ショーとタワーが集結！' },
        { rank: 3, title: '空中庭園バビロン国', salary: 130000, desc: '雲の上に浮かぶ夢の楽園国家として君臨！' }
      ]
    },
    {
      id: 'geothermal_spa',
      course: 'frontier',
      luckyNum: 3,
      icon: '♨️',
      color: '#e11d48',
      ranks: [
        { rank: 1, title: '地熱温泉＆秘境リゾート国', salary: 35000, desc: '極上の秘湯とオーロラ鑑賞で大評判！' },
        { rank: 2, title: '世界一の癒し聖地', salary: 70000, desc: '各国の首脳が疲れを癒しに来る外交の舞台！' },
        { rank: 3, title: '地球遺産リゾート国', salary: 120000, desc: '自然と未来が調和した究極の観光立国！' }
      ]
    }
  ];

  // 12 Partners (replaces Marriage — rides in front passenger seat!)
  const PARTNERS = [
    { id: 'swiss_ball', name: 'スイス', title: '資産管理のプロ相棒', passiveText: '給料日ごとに +$10,000', bonusType: 'payday_flat', bonusValue: 10000 },
    { id: 'poland', name: 'ポーランド', title: '夢追う熱血相棒', passiveText: '仲間1人につきゴール時 +$15,000', bonusType: 'ally_bonus', bonusValue: 15000 },
    { id: 'palau_ball', name: 'パラオ', title: '陽気なお宝ハンター', passiveText: 'お宝の換金額 +20%', bonusType: 'treasure_pct', bonusValue: 0.20 },
    { id: 'sweden', name: 'スウェーデン', title: '北欧デザインの達人', passiveText: '拠点購入が -$20,000 割引', bonusType: 'base_discount', bonusValue: 20000 },
    { id: 'iceland_ball', name: 'アイスランド', title: '冷静な危機管理相棒', passiveText: '悪いイベントの出費 -30%', bonusType: 'loss_shield', bonusValue: 0.30 },
    { id: 'singapore_ball', name: 'シンガポール', title: '金融センターの相棒', passiveText: '株の配当ごとに +$10,000', bonusType: 'stock_div', bonusValue: 10000 },
    { id: 'vatican_mage', name: 'バチカン', title: '奇跡を呼ぶ賢者相棒', passiveText: '悪いイベントの出費 -30%', bonusType: 'loss_shield', bonusValue: 0.30 },
    { id: 'lunar_rabbit', name: '月ウサギ', title: 'ロマンあふれる宇宙相棒', passiveText: 'お宝の換金額 +20%', bonusType: 'treasure_pct', bonusValue: 0.20 },
    { id: 'viking_ball', name: 'バイキング', title: '豪快な航海士相棒', passiveText: '仲間1人につきゴール時 +$15,000', bonusType: 'ally_bonus', bonusValue: 15000 },
    { id: 'netherlands_ball', name: 'オランダ', title: '貿易と風車の相棒', passiveText: '株の配当ごとに +$10,000', bonusType: 'stock_div', bonusValue: 10000 },
    { id: 'greece_ball', name: 'ギリシャ', title: '哲学と観光の相棒', passiveText: '給料日ごとに +$10,000', bonusType: 'payday_flat', bonusValue: 10000 },
    { id: 'taiwan_ball', name: '台湾', title: '夜市と半導体の相棒', passiveText: '拠点購入が -$20,000 割引', bonusType: 'base_discount', bonusValue: 20000 }
  ];

  // 24 Allies (replaces Children — rides in rear 4 seats!)
  const ALLIES = [
    { id: 'norway_ball', name: 'ノルウェー', role: 'フィヨルド探検家' },
    { id: 'denmark_ball', name: 'デンマーク', role: 'ブロック職人' },
    { id: 'ireland_ball', name: 'アイルランド', role: '幸運の四つ葉係' },
    { id: 'czech_ball', name: 'チェコ', role: '城めぐり案内人' },
    { id: 'austria_ball', name: 'オーストリア', role: '音楽隊マエストロ' },
    { id: 'belgium_ball', name: 'ベルギー', role: 'ワッフル補給係' },
    { id: 'hungary_ball', name: 'ハンガリー', role: '温泉ソムリエ' },
    { id: 'vietnam_ball', name: 'ベトナム', role: '屋台シェフ' },
    { id: 'thailand_ball', name: 'タイ', role: 'トゥクトゥク整備士' },
    { id: 'indonesia_ball', name: 'インドネシア', role: '島めぐり水先案内' },
    { id: 'peru_ball', name: 'ペルー', role: '遺跡トレジャー係' },
    { id: 'argentina_ball', name: 'アルゼンチン', role: '応援団リーダー' },
    { id: 'morocco_ball', name: 'モロッコ', role: '砂漠バザール通訳' },
    { id: 'south_africa_ball', name: '南アフリカ', role: 'サファリ撮影隊' },
    { id: 'saudi_ball', name: 'サウジ', role: 'オアシス交渉役' },
    { id: 'ukraine_ball', name: 'ウクライナ', role: 'ひまわり農園長' },
    { id: 'turkey_ball', name: 'トルコ', role: '気球ツアーパイロット' },
    { id: 'egypt_ball', name: 'エジプト', role: 'ピラミッド学者' },
    { id: 'india_ball', name: 'インド', role: 'スパイス＆IT参謀' },
    { id: 'uae_ball', name: 'UAE', role: '高層ビル設計士' },
    { id: 'luxembourg_ball', name: 'ルクセンブルク', role: '会計アドバイザー' },
    { id: 'portugal', name: 'ポルトガル', role: '大航海ナビゲーター' },
    { id: 'philippines_ball', name: 'フィリピン', role: 'コーラルダイバー' },
    { id: 'colombia_ball', name: 'コロンビア', role: 'コーヒー焙煎士' }
  ];

  // 6 Bases / My Home Cards
  const BASES = [
    { id: 'camp', name: 'キャンプ基地', icon: '⛺', cost: 40000, sellLow: 45000, sellMid: 60000, sellHigh: 80000, desc: '焚き火が心地よいコンパクト基地！' },
    { id: 'cottage', name: '田舎のレンガコテージ', icon: '🏡', cost: 80000, sellLow: 95000, sellMid: 120000, sellHigh: 155000, desc: 'お花畑に囲まれた温かいお家。' },
    { id: 'castle_town', name: '城下町レジデンス', icon: '🏘️', cost: 140000, sellLow: 160000, sellMid: 205000, sellHigh: 260000, desc: '石畳の広場が見える人気物件！' },
    { id: 'ocean_villa', name: '南国オーシャン・ヴィラ', icon: '🏖️', cost: 200000, sellLow: 230000, sellMid: 290000, sellHigh: 370000, desc: 'プールとプライベートビーチ付き！' },
    { id: 'golden_palace', name: 'ヨーロッパ黄金宮殿', icon: '🏰', cost: 300000, sellLow: 340000, sellMid: 430000, sellHigh: 540000, desc: '噴水庭園のある圧巻の宮殿！' },
    { id: 'sky_city', name: '軌道エレベーター天空シティ', icon: '🌆', cost: 420000, sellLow: 480000, sellMid: 600000, sellHigh: 760000, desc: '宇宙に一番近い究極のマイホーム！' }
  ];

  // 9 Stock Certificates (linked to roulette numbers 1..9)
  const STOCKS = [
    { num: 1, name: '自動車テック株', icon: '🚘', cost: 50000, div: 20000, redeem: 60000, color: '#ef4444' },
    { num: 2, name: '世界航空株', icon: '✈️', cost: 50000, div: 20000, redeem: 60000, color: '#2563eb' },
    { num: 3, name: 'グルメチェーン株', icon: '🍔', cost: 50000, div: 20000, redeem: 60000, color: '#f97316' },
    { num: 4, name: '宇宙開発株', icon: '🛰️', cost: 50000, div: 20000, redeem: 60000, color: '#6366f1' },
    { num: 5, name: '海洋資源株', icon: '🌊', cost: 50000, div: 20000, redeem: 60000, color: '#0d9488' },
    { num: 6, name: 'ゲームエンタメ株', icon: '🕹️', cost: 50000, div: 20000, redeem: 60000, color: '#ec4899' },
    { num: 7, name: 'クリーン電力株', icon: '⚡', cost: 50000, div: 20000, redeem: 60000, color: '#eab308' },
    { num: 8, name: '観光リゾート株', icon: '🏝️', cost: 50000, div: 20000, redeem: 60000, color: '#16a34a' },
    { num: 9, name: '中央銀行株', icon: '🏦', cost: 50000, div: 20000, redeem: 60000, color: '#7c3aed' }
  ];

  // 14 Treasure Cards (cashed in at Goal)
  const TREASURES = [
    { id: 't_plunger', name: '黄金のトイレプランジャー', icon: '🪠', value: 60000, desc: 'ポーランドが磨き上げた伝説の一品。' },
    { id: 't_moonstone', name: '月の石サンプル', icon: '🌕', value: 120000, desc: '博物館が喉から手が出るほど欲しい秘宝！' },
    { id: 't_sphinx', name: 'ミニ・スフィンクス像', icon: '🗿', value: 95000, desc: 'なぞなぞを出すと噂の黄金像。' },
    { id: 't_maple', name: '100年熟成メープル原液', icon: '🍁', value: 55000, desc: 'パンケーキが飛ぶほど美味しい幻のボトル。' },
    { id: 't_viking', name: 'バイキングの黄金兜', icon: '⛑️', value: 105000, desc: '荒波を乗り越えた勇者の証！' },
    { id: 't_opal', name: '虹色の大粒オパール', icon: '💎', value: 135000, desc: '眺めるだけで運気が上がりそう。' },
    { id: 't_crown', name: '古代王朝の宝石冠', icon: '👑', value: 160000, desc: '世界中のオークションで奪い合い！' },
    { id: 't_tea', name: '伝説のゴールデン茶葉', icon: '🍵', value: 65000, desc: '一杯飲むと優雅な気持ちになれる茶葉。' },
    { id: 't_clock', name: '銀河精密アンティーク時計', icon: '🕰️', value: 110000, desc: '1000年間1秒も狂わない名品。' },
    { id: 't_compass', name: '黄金の七海コンパス', icon: '🧭', value: 85000, desc: 'なぜか一番安いスーパーの方角も指す。' },
    { id: 't_meteor', name: '輝く流星インゴット', icon: '☄️', value: 145000, desc: '空から降ってきた超レア金属の塊！' },
    { id: 't_vase', name: 'シルクロードの青い壺', icon: '🏺', value: 75000, desc: '繊細な模様が描かれた交易時代の逸品。' },
    { id: 't_ticket', name: '世界一周ファースト券', icon: '🎫', value: 90000, desc: 'なんと銀河リゾート経由のプレミアム券！' },
    { id: 't_atlantis', name: 'アトランティスの星盤', icon: '🌟', value: 180000, desc: '超古代文明が遺した幻の最高お宝！！' }
  ];

  // Rich Polandball-flavored Classic Life Event Decks (45+ events)
  const GOOD_EVENTS = [
    { title: '世界博覧会が大盛況！', text: '自国のパビリオンが長蛇の列になり入場料収入ゲット！', delta: 40000, mood: 'happy' },
    { title: 'クラウドファンディング成功！', text: 'ポーランドの宇宙打ち上げ計画に世界中から支援が殺到！', delta: 50000, mood: 'happy' },
    { title: '国際グルメ大会で金賞！', text: '名物屋台が世界中でバズって観光客が激増した！', delta: 35000, mood: 'happy' },
    { title: '新幹線・リニアの大型受注！', text: '隣国との鉄道建設契約が決まり、契約金をゲット！', delta: 45000, mood: 'happy' },
    { title: 'SNS動画が1億回再生！', text: 'ご当地キャラのダンスが世界中で大流行！', delta: 30000, mood: 'happy' },
    { title: '古代遺跡から金貨を発見！', text: '道路工事中に思いがけない歴史的お宝が出土した！', delta: 55000, mood: 'happy' },
    { title: '特許ライセンスが売れた！', text: '自国の便利グッズが地球の裏側で大ヒット中！', delta: 40000, mood: 'happy' },
    { title: 'オーロラ観光ツアー満席！', text: '季節外れの絶景ブームで予約が1年先まで埋まった！', delta: 35000, mood: 'happy' },
    { title: '国際スポーツ大会で優勝！', text: '感動の逆転勝利で賞金と国民の笑顔をゲット！', delta: 50000, mood: 'happy' },
    { title: '貿易黒字が過去最高！', text: '船積みした輸出コンテナが次々と高値で売れた！', delta: 45000, mood: 'happy' },
    { title: 'レア鉱脈を引き当てた！', text: '山あいのボーリング調査で大鉱脈が見つかった！', delta: 60000, mood: 'happy' },
    { title: '芸術フェスティバル大成功！', text: '世界中のファンがグッズを爆買いしていった！', delta: 30000, mood: 'happy' },
    { title: 'クリーン発電の売電ボーナス！', text: '風車と太陽光がフル稼働して臨時収入を獲得！', delta: 35000, mood: 'happy' },
    { title: '伝説のシェフが移住！', text: '街のレストラン街が一気に三つ星スポットへ！', delta: 40000, mood: 'happy' },
    { title: '国際サミットの開催地に決定！', text: '会場運営と宿泊需要で街中が大にぎわい！', delta: 45000, mood: 'happy' },
    { title: '海底ケーブル敷設の謝礼！', text: '通信ハブとして近隣諸国から使用料が振り込まれた！', delta: 40000, mood: 'happy' },
    { title: 'ご当地スイーツが海外進出！', text: '空港のお土産コーナーで売り切れ続出！', delta: 25000, mood: 'happy' },
    { title: '天文台が新惑星を発見！', text: '記念グッズと見学ツアーが飛ぶように売れた！', delta: 35000, mood: 'happy' },
    { title: 'リサイクル事業が世界一に！', text: 'エコ表彰賞金を受け取りイメージも急上昇！', delta: 30000, mood: 'happy' },
    { title: '大型クルーズ船が寄港！', text: '港町のお土産街に大勢の旅行客がやって来た！', delta: 30000, mood: 'happy' },
    { title: '幻のコーヒー豆が大豊作！', text: 'オークションで過去最高額の入札が飛び出した！', delta: 40000, mood: 'happy' },
    { title: '国境フリーマーケット大盛況！', text: 'みんなの笑顔と一緒に売上もしっかりアップ！', delta: 25000, mood: 'happy' },
    { title: '宇宙写真集がベストセラー！', text: '地球をバックにした自撮りショットが大人気！', delta: 35000, mood: 'happy' },
    { title: '姉妹都市からの友好ボーナス！', text: '長年の交流を記念して祝賀マネーを受け取った！', delta: 30000, mood: 'happy' }
  ];

  const HAPPENING_EVENTS = [
    { title: '国際会議に寝坊した！', text: '時差ボケでお弁当代と再予約費を払うことに…。', delta: -20000, mood: 'hurt' },
    { title: '巨大トイレ詰まり騒動！', text: '緊急配管メンテナンスで高額な修理費が発生！', delta: -25000, mood: 'hurt' },
    { title: '高速鉄道が雪で運休！', text: '振替輸送のチャーターバスを手配するハメに…。', delta: -20000, mood: 'hurt' },
    { title: '試作ロケットが畑に着地！', text: '農家のおじさんに謝罪してスイカ畑を弁償した。', delta: -35000, mood: 'hurt' },
    { title: '国際税金タイム！', text: '豪華なインフラ維持のため特別税を納付する。', delta: -30000, mood: 'hurt' },
    { title: 'お土産を買いすぎた！', text: '空港の超過手荷物料金がまさかの大出費！', delta: -15000, mood: 'hurt' },
    { title: '看板タワーが強風でグラリ！', text: '念のため補強工事を行って安全を確保した。', delta: -25000, mood: 'hurt' },
    { title: '迷子になって国境を3回通過！', text: 'ガソリン代と通行料がじわじわ効いてくる…。', delta: -20000, mood: 'hurt' },
    { title: '輸出コンテナの鍵を紛失！', text: '専門の鍵屋さんに国際便で飛んできてもらった。', delta: -25000, mood: 'hurt' },
    { title: '花火大会でやりすぎた！', text: '予定より3倍打ち上げてしまい予算オーバー！', delta: -30000, mood: 'hurt' },
    { title: '関税トラブル発生！', text: '書類にハンコが1つ足りず手続き料を追加支払い。', delta: -20000, mood: 'hurt' },
    { title: '探検カートがパンク！', text: '高級スポーツタイヤに交換してピットアウト。', delta: -15000, mood: 'hurt' },
    { title: '豪華ランチで割り勘負け！', text: '勢いで「ここは任せて！」と言ってしまった…。', delta: -20000, mood: 'hurt' },
    { title: '天候不良でイベント延期！', text: 'ステージ設営費のキャンセル料が発生した。', delta: -30000, mood: 'hurt' },
    { title: '衛星通信がハムスターに噛まれた！', text: 'まさかの回線トラブルで緊急復旧費を支払い。', delta: -25000, mood: 'hurt' },
    { title: '大雪の除雪費用が急増！', text: '総出で雪かきをしてなんとか道路が開通！', delta: -20000, mood: 'hurt' },
    { title: '外交ギフトを間違えて発注！', text: '巨大チーズが100個届いてしまい大慌て！', delta: -25000, mood: 'hurt' },
    { title: '急な為替変動！', text: '輸入パーツが値上がりして追加コストが発生。', delta: -30000, mood: 'hurt' }
  ];

  const HIGH_RISK_EVENTS = [
    { title: '黄金油田ブーム到来！', text: '投資ファンドが10倍近くに跳ね上がった！', delta: 95000, mood: 'happy' },
    { title: '世界IT株が急上昇！', text: '見事なタイミングで利益確定に成功！', delta: 80000, mood: 'happy' },
    { title: '暗号通貨が急落…！', text: 'ちょっと攻めすぎて冷や汗をかいた…。', delta: -55000, mood: 'hurt' },
    { title: '豪華カジノホテル建設成功！', text: '世界中のVIPから手数料がチャリンチャリン！', delta: 85000, mood: 'happy' },
    { title: '大口スポンサーが撤退！', text: 'プロジェクト立て直し資金を緊急投入…。', delta: -50000, mood: 'hurt' },
    { title: '国債オークション大勝利！', text: '抜群の信用力で大口のプレミアム収入を獲得！', delta: 70000, mood: 'happy' },
    { title: 'メガ合併が大成功！', text: '相乗効果でグループ全体の収益が爆増！', delta: 90000, mood: 'happy' },
    { title: '投資先がまさかのペンギン島！', text: '可愛かったけど収益はゼロだった…。', delta: -40000, mood: 'hurt' }
  ];

  // Route metadata for Branch 1 (Start) & Branch 2 (Mid)
  const START_BRANCH_OPTIONS = [
    {
      id: 'research',
      nextTileId: 'r1a_1',
      title: '先端研究コース',
      badge: '高収入・ハイテク',
      icon: '🎓',
      color: '#2563eb',
      costText: '研究費 -$40,000',
      desc: '研究費を払って最先端ラボへ！空飛ぶ車・AI・月面リゾートなど超高収入の国家施策から選べる！'
    },
    {
      id: 'industry',
      nextTileId: 'r1b_1',
      title: '即戦力・産業コース',
      badge: '堅実・即給料日',
      icon: '💼',
      color: '#ea580c',
      costText: '初期費用 $0',
      desc: 'すぐ国家施策を決めて出発！早いタイミングで給料日を通過できる安定した王道コース。'
    },
    {
      id: 'frontier',
      nextTileId: 'r1c_1',
      title: '秘境開拓コース',
      badge: 'お宝＆仲間豊富',
      icon: '🧭',
      color: '#0d9488',
      costText: '初期費用 $0',
      desc: '大海原と渓谷を行くロマンルート！お宝カードや仲間加入マスが多く、終盤の大逆転が狙える！'
    }
  ];

  const MID_BRANCH_OPTIONS = [
    {
      id: 'metro',
      nextTileId: 'r2a_1',
      title: '安定の都コース',
      badge: '給料日×2・仲間豊富',
      icon: '🏙️',
      color: '#2563eb',
      costText: '堅実ルート',
      desc: '給料日が2回あり、仲間加入や施策ランクアップも狙える王道の安定コース！'
    },
    {
      id: 'money',
      nextTileId: 'r2b_1',
      title: '夢のマネー・投資コース',
      badge: '配当2倍・大勝負',
      icon: '🎰',
      color: '#d97706',
      costText: 'ハイリスク・ハイリターン',
      desc: '株の特別配当や1〜10ルーレット大勝負が待ち受ける！一攫千金を狙うチャレンジャー向け！'
    },
    {
      id: 'expedition',
      nextTileId: 'r2c_1',
      title: '世界の秘境・お宝探検コース',
      badge: '希少お宝・仲間2人',
      icon: '🏝️',
      color: '#059669',
      costText: '冒険ルート',
      desc: '火山と古代神殿をめぐる秘境ロード！お宝×2＆仲間ダブル加入＆施策昇格のチャンス満載！'
    }
  ];

  // Build clean, non-overlapping 2400x1600 board graph (95 tiles total)
  const rawTiles = [
    // START (Branch 1 3-way split!)
    { id: 'start', x: 185, y: 1365, type: 'start', label: 'START', sublabel: '3ルート分岐', region: 'start', next: ['r1a_1', 'r1b_1', 'r1c_1'], branchOptions: START_BRANCH_OPTIONS },

    // --- Branch 1A: Research Course (10 tiles, upper-left arc) ---
    { id: 'r1a_1', x: 155, y: 1225, type: 'good', label: '研究開始', sublabel: 'ラボ見学', region: 'research', next: ['r1a_2'] },
    { id: 'r1a_2', x: 145, y: 1090, type: 'good', label: '論文発表', sublabel: 'ボーナス', region: 'research', next: ['r1a_3'] },
    { id: 'r1a_3', x: 150, y: 955, type: 'happening', label: '実験失敗', sublabel: 'ハプニング', region: 'research', next: ['r1a_4'] },
    { id: 'r1a_4', x: 165, y: 820, type: 'ally', label: '仲間+1', sublabel: '研究助手', region: 'research', next: ['r1a_5'] },
    { id: 'r1a_5', x: 195, y: 685, type: 'good', label: '学会表彰', sublabel: 'イベント', region: 'research', next: ['r1a_6'] },
    { id: 'r1a_6', x: 255, y: 560, type: 'treasure', label: 'お宝発見', sublabel: '特許試作', region: 'research', next: ['r1a_7'] },
    { id: 'r1a_7', x: 350, y: 460, type: 'happening', label: '機材故障', sublabel: 'ハプニング', region: 'research', next: ['r1a_8'] },
    { id: 'r1a_8', x: 475, y: 390, type: 'good', label: '助成金', sublabel: 'イベント', region: 'research', next: ['r1a_9'] },
    { id: 'r1a_9', x: 615, y: 365, type: 'stop_policy', course: 'research', label: 'STOP', sublabel: '先端施策決定', region: 'research', next: ['r1a_10'] },
    { id: 'r1a_10', x: 750, y: 370, type: 'payday', label: '給料日', sublabel: 'PAYDAY', region: 'research', next: ['r1a_11'] },
    { id: 'r1a_11', x: 855, y: 425, type: 'good', label: '特許取得', sublabel: 'イベント', region: 'research', next: ['merge_1'] },

    // --- Branch 1B: Industry Course (9 tiles, middle-left inner arc around roulette well) ---
    { id: 'r1b_1', x: 285, y: 1265, type: 'stop_policy', course: 'industry', label: 'STOP', sublabel: '産業施策決定', region: 'industry', next: ['r1b_2'] },
    { id: 'r1b_2', x: 335, y: 1135, type: 'payday', label: '給料日', sublabel: 'PAYDAY', region: 'industry', next: ['r1b_3'] },
    { id: 'r1b_3', x: 355, y: 1000, type: 'good', label: '初出荷！', sublabel: 'イベント', region: 'industry', next: ['r1b_4'] },
    { id: 'r1b_4', x: 355, y: 865, type: 'happening', label: '渋滞遅延', sublabel: 'ハプニング', region: 'industry', next: ['r1b_5'] },
    { id: 'r1b_5', x: 365, y: 730, type: 'ally', label: '仲間+1', sublabel: '技術協力', region: 'industry', next: ['r1b_6'] },
    { id: 'r1b_6', x: 405, y: 600, type: 'payday', label: '給料日', sublabel: 'PAYDAY', region: 'industry', next: ['r1b_7'] },
    { id: 'r1b_7', x: 495, y: 505, type: 'good', label: '好景気', sublabel: 'イベント', region: 'industry', next: ['r1b_8'] },
    { id: 'r1b_8', x: 630, y: 480, type: 'stock_shop', label: '株購入', sublabel: '証券窓口', region: 'industry', next: ['r1b_9'] },
    { id: 'r1b_9', x: 770, y: 495, type: 'good', label: '販路拡大', sublabel: 'イベント', region: 'industry', next: ['merge_1'] },

    // --- Branch 1C: Frontier Course (10 tiles, lower arc & right side of roulette) ---
    { id: 'r1c_1', x: 325, y: 1405, type: 'stop_policy', course: 'frontier', label: 'STOP', sublabel: '開拓施策決定', region: 'frontier', next: ['r1c_2'] },
    { id: 'r1c_2', x: 465, y: 1425, type: 'treasure', label: 'お宝発見', sublabel: '秘境カード', region: 'frontier', next: ['r1c_3'] },
    { id: 'r1c_3', x: 605, y: 1425, type: 'ally', label: '仲間+1', sublabel: '探検隊加入', region: 'frontier', next: ['r1c_4'] },
    { id: 'r1c_4', x: 745, y: 1405, type: 'good', label: '新発見', sublabel: 'イベント', region: 'frontier', onBridge: true, next: ['r1c_5'] },
    { id: 'r1c_5', x: 880, y: 1350, type: 'payday', label: '給料日', sublabel: 'PAYDAY', region: 'frontier', next: ['r1c_6'] },
    { id: 'r1c_6', x: 985, y: 1245, type: 'happening', label: '嵐の航海', sublabel: 'ハプニング', region: 'frontier', next: ['r1c_7'] },
    { id: 'r1c_7', x: 1030, y: 1110, type: 'treasure', label: 'お宝発見', sublabel: '古代の秘宝', region: 'frontier', next: ['r1c_8'] },
    { id: 'r1c_8', x: 1035, y: 970, type: 'good', label: '秘境バズ', sublabel: 'イベント', region: 'frontier', next: ['r1c_9'] },
    { id: 'r1c_9', x: 1015, y: 830, type: 'ally', label: '仲間+1', sublabel: '現地ガイド', region: 'frontier', next: ['r1c_10'] },
    { id: 'r1c_10', x: 990, y: 690, type: 'payday', label: '給料日', sublabel: 'PAYDAY', region: 'frontier', next: ['merge_1'] },

    // --- Central Spine (11 tiles across center fold) ---
    { id: 'merge_1', x: 915, y: 515, type: 'good', label: '合流広場', sublabel: '旅の節目', region: 'central', next: ['c_1'] },
    { id: 'c_1', x: 1045, y: 530, type: 'good', label: '国際交流', sublabel: 'イベント', region: 'central', next: ['c_2'] },
    { id: 'c_2', x: 1180, y: 555, type: 'payday', label: '給料日', sublabel: 'PAYDAY', region: 'central', next: ['stop_partner'] },
    { id: 'stop_partner', x: 1315, y: 585, type: 'stop_partner', label: 'STOP', sublabel: '相棒と出会う', region: 'central', next: ['c_4'] },
    { id: 'c_4', x: 1410, y: 685, type: 'good', label: '祝賀会', sublabel: 'イベント', region: 'central', next: ['c_5'] },
    { id: 'c_5', x: 1435, y: 820, type: 'ally', label: '仲間+1', sublabel: '旅の仲間', region: 'central', next: ['c_6'] },
    { id: 'c_6', x: 1385, y: 950, type: 'happening', label: '急な出費', sublabel: 'ハプニング', region: 'central', next: ['c_7'] },
    { id: 'c_7', x: 1280, y: 1045, type: 'policy_upgrade', label: '施策昇格', sublabel: 'ランクUP!', region: 'central', next: ['c_8'] },
    { id: 'c_8', x: 1215, y: 1165, type: 'stock_shop', label: '株購入', sublabel: '証券取引所', region: 'central', next: ['stop_house'] },
    { id: 'stop_house', x: 1265, y: 1295, type: 'stop_house', label: 'STOP', sublabel: '拠点購入！', region: 'central', next: ['split_2'] },
    { id: 'split_2', x: 1405, y: 1315, type: 'stop_split2', label: 'STOP', sublabel: '3ルート分岐', region: 'central', next: ['r2a_1', 'r2b_1', 'r2c_1'], branchOptions: MID_BRANCH_OPTIONS },

    // --- Branch 2A: Metro Course (11 tiles — 安定の都コース) ---
    { id: 'r2a_1', x: 1495, y: 1205, type: 'good', label: '都心入り', sublabel: 'イベント', region: 'metro', next: ['r2a_2'] },
    { id: 'r2a_2', x: 1555, y: 1075, type: 'payday', label: '給料日', sublabel: 'PAYDAY', region: 'metro', next: ['r2a_3'] },
    { id: 'r2a_3', x: 1580, y: 935, type: 'ally', label: '仲間+1', sublabel: '新メンバー', region: 'metro', next: ['r2a_4'] },
    { id: 'r2a_4', x: 1585, y: 795, type: 'good', label: '万博特需', sublabel: 'イベント', region: 'metro', next: ['r2a_5'] },
    { id: 'r2a_5', x: 1585, y: 655, type: 'policy_upgrade', label: '施策昇格', sublabel: 'ランクUP!', region: 'metro', next: ['r2a_6'] },
    { id: 'r2a_6', x: 1590, y: 515, type: 'happening', label: '都市税', sublabel: 'ハプニング', region: 'metro', next: ['r2a_7'] },
    { id: 'r2a_7', x: 1650, y: 395, type: 'payday', label: '給料日', sublabel: 'PAYDAY', region: 'metro', next: ['r2a_8'] },
    { id: 'r2a_8', x: 1775, y: 345, type: 'ally', label: '仲間+1', sublabel: '外交使節', region: 'metro', next: ['r2a_9'] },
    { id: 'r2a_9', x: 1915, y: 350, type: 'good', label: '文化交流', sublabel: 'イベント', region: 'metro', next: ['r2a_10'] },
    { id: 'r2a_10', x: 2045, y: 390, type: 'stock_shop', label: '株購入', sublabel: '証券窓口', region: 'metro', next: ['merge_2'] },

    // --- Branch 2B: Money Course (10 tiles — 夢のマネー・投資コース) ---
    { id: 'r2b_1', x: 1545, y: 1295, type: 'stock_shop', label: '株購入', sublabel: '投資エリア', region: 'money', next: ['r2b_2'] },
    { id: 'r2b_2', x: 1675, y: 1235, type: 'stock_div_2x', label: '配当2倍', sublabel: '株ボーナス', region: 'money', next: ['r2b_3'] },
    { id: 'r2b_3', x: 1745, y: 1110, type: 'roulette_gamble', label: '大勝負', sublabel: 'ルーレット', region: 'money', next: ['r2b_4'] },
    { id: 'r2b_4', x: 1765, y: 970, type: 'high_risk', label: '投資案件', sublabel: 'ハイリスク', region: 'money', next: ['r2b_5'] },
    { id: 'r2b_5', x: 1770, y: 830, type: 'payday', label: '給料日', sublabel: 'PAYDAY', region: 'money', next: ['r2b_6'] },
    { id: 'r2b_6', x: 1795, y: 690, type: 'high_risk', label: '相場の波', sublabel: 'ハイリスク', region: 'money', next: ['r2b_7'] },
    { id: 'r2b_7', x: 1875, y: 580, type: 'stock_div_2x', label: '配当2倍', sublabel: '株ボーナス', region: 'money', next: ['r2b_8'] },
    { id: 'r2b_8', x: 2005, y: 545, type: 'roulette_gamble', label: '大勝負', sublabel: 'ルーレット', region: 'money', next: ['r2b_9'] },
    { id: 'r2b_9', x: 2110, y: 575, type: 'stop_policy_change', label: 'STOP', sublabel: '昇格or変更', region: 'money', next: ['merge_2'] },

    // --- Branch 2C: Expedition Course (12 tiles — 世界の秘境・お宝探検コース) ---
    { id: 'r2c_1', x: 1515, y: 1410, type: 'treasure', label: 'お宝発見', sublabel: '秘宝ゲット', region: 'expedition', next: ['r2c_2'] },
    { id: 'r2c_2', x: 1655, y: 1445, type: 'good', label: '絶景発見', sublabel: 'イベント', region: 'expedition', next: ['r2c_3'] },
    { id: 'r2c_3', x: 1800, y: 1445, type: 'ally_double', label: '仲間+2!', sublabel: 'ダブル加入', region: 'expedition', next: ['r2c_4'] },
    { id: 'r2c_4', x: 1945, y: 1415, type: 'happening', label: '火山灰', sublabel: 'ハプニング', region: 'expedition', next: ['r2c_5'] },
    { id: 'r2c_5', x: 2080, y: 1345, type: 'treasure', label: 'お宝発見', sublabel: '伝説の秘宝', region: 'expedition', next: ['r2c_6'] },
    { id: 'r2c_6', x: 2175, y: 1230, type: 'payday', label: '給料日', sublabel: 'PAYDAY', region: 'expedition', onBridge: true, next: ['r2c_7'] },
    { id: 'r2c_7', x: 2225, y: 1095, type: 'good', label: '神殿探査', sublabel: 'イベント', region: 'expedition', next: ['r2c_8'] },
    { id: 'r2c_8', x: 2245, y: 955, type: 'policy_upgrade', label: '施策昇格', sublabel: 'ランクUP!', region: 'expedition', next: ['r2c_9'] },
    { id: 'r2c_9', x: 2250, y: 815, type: 'happening', label: '密林迷子', sublabel: 'ハプニング', region: 'expedition', next: ['r2c_10'] },
    { id: 'r2c_10', x: 2240, y: 675, type: 'treasure', label: 'お宝発見', sublabel: '古代遺産', region: 'expedition', next: ['r2c_11'] },
    { id: 'r2c_11', x: 2225, y: 545, type: 'ally', label: '仲間+1', sublabel: '秘境の勇者', region: 'expedition', next: ['merge_2'] },

    // --- Final Golden Highway Sprint (10 tiles across the top into Millionaire's Hill!) ---
    { id: 'merge_2', x: 2165, y: 430, type: 'stop_policy_change', label: 'STOP', sublabel: '昇格or変更', region: 'final', next: ['f_1'] },
    { id: 'f_1', x: 2120, y: 295, type: 'payday', label: '最終給料', sublabel: 'PAYDAY', region: 'final', next: ['f_2'] },
    { id: 'f_2', x: 2010, y: 205, type: 'good', label: '栄光の道', sublabel: 'イベント', region: 'final', next: ['f_3'] },
    { id: 'f_3', x: 1870, y: 175, type: 'stock_div_2x', label: '配当2倍', sublabel: '株ボーナス', region: 'final', next: ['f_4'] },
    { id: 'f_4', x: 1730, y: 175, type: 'happening', label: '大波乱', sublabel: 'ハプニング', region: 'final', next: ['f_5'] },
    { id: 'f_5', x: 1590, y: 180, type: 'policy_upgrade', label: '施策昇格', sublabel: 'ランクUP!', region: 'final', next: ['f_6'] },
    { id: 'f_6', x: 1450, y: 185, type: 'treasure', label: 'お宝発見', sublabel: '黄金の箱', region: 'final', next: ['f_7'] },
    { id: 'f_7', x: 1310, y: 185, type: 'roulette_gamble', label: '逆転勝負', sublabel: 'ルーレット', region: 'final', onBridge: true, next: ['f_8'] },
    { id: 'f_8', x: 1170, y: 185, type: 'good', label: '歓喜の橋', sublabel: 'イベント', region: 'final', onBridge: true, next: ['f_9'] },
    { id: 'f_9', x: 1030, y: 195, type: 'ally', label: '仲間+1', sublabel: '最後の仲間', region: 'final', next: ['goal'] },
    { id: 'goal', x: 875, y: 200, type: 'goal', label: 'GOAL', sublabel: '億万長者の丘', region: 'final', next: [] }
  ];

  // Index tiles and precompute road tangent angles
  const TILES = {};
  const TILE_LIST = rawTiles.map((t) => {
    const copy = { ...t, angle: 0 };
    TILES[copy.id] = copy;
    return copy;
  });

  for (const t of TILE_LIST) {
    if (t.next && t.next.length > 0 && TILES[t.next[0]]) {
      const n = TILES[t.next[0]];
      t.angle = Math.atan2(n.y - t.y, n.x - t.x);
    } else {
      // Find incoming tile for goal angle
      const prev = TILE_LIST.find((p) => p.next && p.next.includes(t.id));
      t.angle = prev ? Math.atan2(t.y - prev.y, t.x - prev.x) : 0;
    }
  }

  // Scenic Rivers, Mountains, Buildings, Bridges, Trees for the 2.5D Folding Board
  const RIVERS = [
    // Center river flowing top-to-bottom under the Golden Bridge and near merge_1
    {
      width: 72,
      points: [
        [1245, -10], [1235, 110], [1220, 225], [1165, 345], [1110, 445],
        [1065, 595], [1085, 765], [1115, 920], [1120, 1085], [1060, 1235],
        [930, 1345], [755, 1385], [705, 1475], [690, 1615]
      ]
    },
    // Southeast tropical lagoon & channel
    {
      width: 66,
      points: [
        [2410, 1160], [2290, 1190], [2160, 1205], [2025, 1170],
        [1925, 1075], [1905, 945], [1965, 835], [2075, 810]
      ]
    }
  ];

  const LAKES = [
    { x: 675, y: 1215, rx: 145, ry: 72, rot: -0.06 },
    { x: 1995, y: 1005, rx: 125, ry: 155, rot: 0.14 }
  ];

  const BRIDGES = [
    // Golden Highway Bridge over central river
    { x: 1240, y: 185, w: 210, h: 82, angle: 0, style: 'gold' },
    // Frontier Wooden Bridge over southern river channel
    { x: 745, y: 1405, w: 140, h: 78, angle: -0.14, style: 'wood' },
    // Expedition Lagoon Bridge
    { x: 2175, y: 1230, w: 135, h: 78, angle: -0.9, style: 'wood' }
  ];

  const MOUNTAINS = [
    { x: 350, y: 215, scale: 1.35, snow: true, color: '#6b7c93' },
    { x: 485, y: 190, scale: 1.05, snow: true, color: '#78899f' },
    { x: 235, y: 315, scale: 1.0, snow: true, color: '#637388' },
    { x: 1485, y: 405, scale: 0.85, snow: false, color: '#7c8b6e' },
    { x: 1990, y: 720, scale: 0.92, snow: false, color: '#8f6b58' },
    { x: 2045, y: 1045, scale: 1.25, volcano: true, color: '#6d4c41' }, // Dramatic Expedition Volcano!
    { x: 1125, y: 1425, scale: 0.95, snow: false, color: '#74856c' },
    { x: 2320, y: 325, scale: 1.0, snow: true, color: '#6f8096' }
  ];

  const BUILDINGS = [
    { x: 280, y: 345, type: 'dome', label: '先端研究所' },
    { x: 265, y: 790, type: 'factory', label: '産業タワー' },
    { x: 1385, y: 475, type: 'arch', label: '相棒広場' },
    { x: 1315, y: 1415, type: 'house_show', label: '拠点展示場' },
    { x: 1680, y: 900, type: 'bank', label: '中央証券所' },
    { x: 1920, y: 1255, type: 'temple', label: '古代神殿' },
    { x: 755, y: 175, type: 'palace', label: '億万長者の宮殿' }
  ];

  const TREES = [
    // Upper-left alpine pines
    { x: 215, y: 430, kind: 'pine', s: 0.95 }, { x: 425, y: 300, kind: 'pine', s: 0.85 },
    { x: 575, y: 270, kind: 'pine', s: 0.9 }, { x: 115, y: 575, kind: 'pine', s: 0.9 },
    { x: 100, y: 745, kind: 'pine', s: 0.85 }, { x: 255, y: 925, kind: 'oak', s: 0.9 },
    { x: 255, y: 1045, kind: 'oak', s: 0.85 }, { x: 560, y: 1085, kind: 'oak', s: 0.9 },
    { x: 790, y: 1065, kind: 'oak', s: 0.85 }, { x: 875, y: 1180, kind: 'oak', s: 0.95 },
    { x: 470, y: 1225, kind: 'pine', s: 0.85 }, { x: 495, y: 1325, kind: 'oak', s: 0.8 },
    // Central park
    { x: 960, y: 370, kind: 'oak', s: 0.95 }, { x: 1090, y: 350, kind: 'oak', s: 0.9 },
    { x: 1385, y: 325, kind: 'oak', s: 0.85 }, { x: 1510, y: 295, kind: 'oak', s: 0.9 },
    { x: 1280, y: 745, kind: 'oak', s: 0.85 }, { x: 1235, y: 865, kind: 'oak', s: 0.8 },
    { x: 1475, y: 985, kind: 'oak', s: 0.85 }, { x: 1140, y: 1295, kind: 'oak', s: 0.85 },
    // East & Tropical palms
    { x: 1685, y: 550, kind: 'oak', s: 0.85 }, { x: 1705, y: 695, kind: 'oak', s: 0.8 },
    { x: 1855, y: 450, kind: 'oak', s: 0.8 }, { x: 2295, y: 485, kind: 'pine', s: 0.9 },
    { x: 2335, y: 745, kind: 'palm', s: 0.95 }, { x: 2330, y: 920, kind: 'palm', s: 1.0 },
    { x: 1875, y: 1125, kind: 'palm', s: 0.95 }, { x: 1880, y: 1310, kind: 'palm', s: 0.9 },
    { x: 2115, y: 1440, kind: 'palm', s: 0.95 }, { x: 1595, y: 1505, kind: 'palm', s: 0.85 },
    { x: 1005, y: 1465, kind: 'oak', s: 0.85 }, { x: 240, y: 1500, kind: 'oak', s: 0.9 }
  ];

  // Decorative zone banners printed directly onto the folding board
  const ZONE_LABELS = [
    { x: 350, y: 270, text: '先端研究エリア', color: '#1e40af' },
    { x: 675, y: 575, text: 'スピナー・スクエア', color: '#1e3a8a' },
    { x: 660, y: 1235, text: 'エメラルド湖', color: '#0f766e' },
    { x: 1320, y: 410, text: '相棒パーク', color: '#be123c' },
    { x: 1680, y: 790, text: 'マネー街', color: '#92400e' },
    { x: 2025, y: 895, text: '秘境ラグーン', color: '#047857' },
    { x: 1620, y: 115, text: 'ゴールデン・ハイウェイ', color: '#b45309' }
  ];

  // Utility helpers
  function formatMoney(n) {
    const sign = n < 0 ? '-' : '';
    const abs = Math.abs(Math.round(n));
    return `${sign}$${abs.toLocaleString('en-US')}`;
  }

  function getPolicyById(id) {
    return POLICIES.find((p) => p.id === id) || null;
  }

  function getPolicyRankData(policyId, rank = 1) {
    const p = getPolicyById(policyId);
    if (!p) return null;
    const idx = Math.max(0, Math.min(2, (rank || 1) - 1));
    return { ...p, ...p.ranks[idx] };
  }

  function getBaseById(id) {
    return BASES.find((b) => b.id === id) || null;
  }

  function getCountryById(id) {
    return PLAYABLE_COUNTRIES.find((c) => c.id === id) || PLAYABLE_COUNTRIES[0];
  }

  function getPartnerById(id) {
    return PARTNERS.find((p) => p.id === id) || null;
  }

  function getStockByNum(num) {
    return STOCKS.find((s) => s.num === Number(num)) || null;
  }

  return {
    BOARD_W,
    BOARD_H,
    TABLE_MARGIN_X,
    TABLE_MARGIN_Y,
    ROULETTE_WELL,
    CAR_COLORS,
    PLAYABLE_COUNTRIES,
    POLICIES,
    PARTNERS,
    ALLIES,
    BASES,
    STOCKS,
    TREASURES,
    GOOD_EVENTS,
    HAPPENING_EVENTS,
    HIGH_RISK_EVENTS,
    START_BRANCH_OPTIONS,
    MID_BRANCH_OPTIONS,
    TILES,
    TILE_LIST,
    RIVERS,
    LAKES,
    BRIDGES,
    MOUNTAINS,
    BUILDINGS,
    TREES,
    ZONE_LABELS,
    START_CASH: 20000,
    RESEARCH_TUITION: 40000,
    NOTE_VALUE: 20000,
    NOTE_REPAY: 25000,
    PARTNER_GOAL_BONUS: 100000,
    ALLY_GOAL_BONUS: 50000,
    PARTNER_GIFT_PER_PLAYER: 20000,
    PARTNER_GIFT_SOLO: 40000,
    LICENSE_FEE: 15000,
    FINISH_BONUSES: [150000, 100000, 50000, 20000],
    WAITING_BONUS: 10000,
    formatMoney,
    getPolicyById,
    getPolicyRankData,
    getBaseById,
    getCountryById,
    getPartnerById,
    getStockByNum
  };
})();
