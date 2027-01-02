// Polandball Classic Game of Life — Deluxe 6-Panel Expansion Data & Board Graph
// Total tabletop world: 5400 x 3000 (+ margins 220x180 => 5840 x 3360)
// 6 connected cardboard panels, 3x 3-way branch splits, ~175-185 tiles per path (4.3x longer!), 12 physical on-map bases!
window.PBJData = (() => {
  const BOARD_W = 5400;
  const BOARD_H = 3000;
  const TABLE_MARGIN_X = 220;
  const TABLE_MARGIN_Y = 180;

  // Embedded physical plastic roulette well inside Panel 1
  const ROULETTE_WELL = { x: 960, y: 2260, r: 175 };

  // 6 Connected Deluxe Tabletop Panels (staggered heights for authentic multi-board feel!)
  const PANELS = [
    { id: 'p1', x: 80, y: 1580, w: 1740, h: 1320, name: 'AREA 1 出発の大地', bg1: '#c8e9a0', bg2: '#9ed979', accent: '#2563eb' },
    { id: 'p2', x: 1850, y: 1520, w: 1680, h: 1360, name: 'AREA 2 相棒パーク＆港町', bg1: '#d8ecc0', bg2: '#a8dc8e', accent: '#e11d48' },
    { id: 'p3', x: 3560, y: 1580, w: 1760, h: 1320, name: 'AREA 3 都心・投資・秘境', bg1: '#c9e8b8', bg2: '#b8df86', accent: '#d97706' },
    { id: 'p4', x: 3560, y: 120, w: 1760, h: 1380, name: 'AREA 4 アルプス＆砂漠王国', bg1: '#ebe7bc', bg2: '#d5cf8a', accent: '#0d9488' },
    { id: 'p5', x: 1850, y: 80, w: 1680, h: 1380, name: 'AREA 5 宇宙港＆万博ドリーム', bg1: '#d4e4f7', bg2: '#b4d2f0', accent: '#7c3aed' },
    { id: 'p6', x: 80, y: 120, w: 1740, h: 1380, name: 'AREA 6 ゴールデン・ハイウェイ', bg1: '#f8efc6', bg2: '#ebd58e', accent: '#ca8a04' }
  ];

  // Physical connector bridges linking adjacent cardboard panels
  const CONNECTORS = [
    { x: 1800, y: 1720, w: 72, h: 120, label: '→ AREA 2' },
    { x: 3510, y: 2610, w: 72, h: 120, label: '→ AREA 3' },
    { x: 4860, y: 1470, w: 140, h: 130, label: '↑ AREA 4' },
    { x: 3510, y: 255, w: 72, h: 120, label: '← AREA 5' },
    { x: 1800, y: 675, w: 72, h: 120, label: '← AREA 6' }
  ];

  // Classic Game of Life plastic car colors
  const CAR_COLORS = [
    { id: 'red', name: 'レッド', body: '#e63946', dark: '#991b22', light: '#ff7b85', trim: '#ffd166' },
    { id: 'blue', name: 'ブルー', body: '#2563eb', dark: '#173ca3', light: '#7aa7ff', trim: '#f8fafc' },
    { id: 'yellow', name: 'イエロー', body: '#eab308', dark: '#9a6700', light: '#ffe066', trim: '#1e293b' },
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
    {
      id: 'flying_car', course: 'research', luckyNum: 2, icon: '🚗', color: '#2563eb',
      ranks: [
        { rank: 1, title: '空飛ぶ車販売国家', salary: 60000, desc: '渋滞ゼロの未来モビリティを世界へ輸出！' },
        { rank: 2, title: '自動運転都市国家', salary: 95000, desc: '国全体がAI交通網になり輸出額が爆増！' },
        { rank: 3, title: '宇宙エレベーター推進国', salary: 145000, desc: '地上から軌道上まで車で直通できる覇権国家！' }
      ]
    },
    {
      id: 'ai_robot', course: 'research', luckyNum: 4, icon: '🤖', color: '#4f46e5',
      ranks: [
        { rank: 1, title: '次世代AIロボット開発国', salary: 65000, desc: '世界中で働く親切ロボットを開発・販売！' },
        { rank: 2, title: '自律アンドロイド輸出国', salary: 100000, desc: '家事から探検までこなす万能モデルが大ヒット！' },
        { rank: 3, title: '銀河AI連邦', salary: 155000, desc: '全自動経済でGDPが測定不能レベルに到達！' }
      ]
    },
    {
      id: 'fusion_energy', course: 'research', luckyNum: 7, icon: '⚛️', color: '#0891b2',
      ranks: [
        { rank: 1, title: '核融合エネルギー立国', salary: 55000, desc: '夢のクリーン電源を実用化して世界に売電！' },
        { rank: 2, title: '無限電力輸出大国', salary: 95000, desc: '世界中の電気代をまかなう新エネルギー王者！' },
        { rank: 3, title: 'ダイソン球建設国', salary: 150000, desc: '太陽の光まるごと活用する超大国プラン！' }
      ]
    },
    {
      id: 'lunar_resort', course: 'research', luckyNum: 10, icon: '🚀', color: '#7c3aed',
      ranks: [
        { rank: 1, title: '月面リゾート開発国', salary: 70000, desc: '低重力ホテルが大人気！ポーランドも羨む計画！' },
        { rank: 2, title: '火星移住推進国', salary: 105000, desc: '赤い大地に新都市を建設して移住ツアー開催！' },
        { rank: 3, title: '恒星間航行連邦', salary: 160000, desc: 'ついに「宇宙に行ける」時代を切り開いた国家！' }
      ]
    },
    {
      id: 'world_gourmet', course: 'industry', luckyNum: 3, icon: '🍜', color: '#ea580c',
      ranks: [
        { rank: 1, title: '世界グルメ＆観光立国', salary: 35000, desc: '行列必至の名物料理で観光客が押し寄せる！' },
        { rank: 2, title: 'ミシュラン美食帝国', salary: 65000, desc: '世界中の美食家が毎年訪れるグルメ聖地に！' },
        { rank: 3, title: '宇宙万博ホスト国', salary: 105000, desc: '銀河系からも客が来る究極の食と祭りの都！' }
      ]
    },
    {
      id: 'linear_rail', course: 'industry', luckyNum: 1, icon: '🚄', color: '#0284c7',
      ranks: [
        { rank: 1, title: '超高速リニア鉄道輸出国', salary: 40000, desc: '秒単位で正確な超特急を大陸中へ輸出！' },
        { rank: 2, title: '大陸横断チューブ国', salary: 70000, desc: '真空チューブ網で世界を1時間で結ぶ！' },
        { rank: 3, title: '世界瞬間移動網', salary: 115000, desc: '駅に着く前に目的地に着く奇跡のインフラ！' }
      ]
    },
    {
      id: 'game_culture', course: 'industry', luckyNum: 6, icon: '🎮', color: '#db2777',
      ranks: [
        { rank: 1, title: 'エンタメ・ゲーム文化発信国', salary: 35000, desc: '大人気ゲームとアニメで世界が熱狂中！' },
        { rank: 2, title: 'ワールドメタバース大国', salary: 70000, desc: '世界中の若者が集う仮想都市の運営国！' },
        { rank: 3, title: '銀河エンタメ帝国', salary: 115000, desc: '宇宙人までファンになる伝説のエンタメ大国！' }
      ]
    },
    {
      id: 'luxury_watch', course: 'industry', luckyNum: 9, icon: '⌚', color: '#ca8a04',
      ranks: [
        { rank: 1, title: '精密時計＆高級チョコ輸出国', salary: 45000, desc: '職人技のブランド品が高値で売れる！' },
        { rank: 2, title: '世界金融ブランド大国', salary: 75000, desc: '世界中の王室と富豪が信頼する中立ブランド！' },
        { rank: 3, title: '黄金の中立王国', salary: 120000, desc: 'どんな不況でも値崩れしない鉄壁の経済力！' }
      ]
    },
    {
      id: 'ocean_treasure', course: 'frontier', luckyNum: 5, icon: '⚓', color: '#0d9488',
      ranks: [
        { rank: 1, title: '海洋資源＆秘宝発掘国', salary: 30000, desc: '大海原に眠る沈没船と希少資源を探査！' },
        { rank: 2, title: '深海レアメタル大国', salary: 75000, desc: '海底基地から超貴重な金属を次々採掘！' },
        { rank: 3, title: 'アトランティス再興国', salary: 135000, desc: '伝説の海底文明を蘇らせ世界の中心へ！' }
      ]
    },
    {
      id: 'desert_park', course: 'frontier', luckyNum: 8, icon: '🏜️', color: '#d97706',
      ranks: [
        { rank: 1, title: '砂漠の未来テーマパーク国', salary: 40000, desc: '砂漠に巨大な光るリゾートをドカンと建設！' },
        { rank: 2, title: '黄金のオアシス都市', salary: 80000, desc: '世界一豪華な噴水ショーとタワーが集結！' },
        { rank: 3, title: '空中庭園バビロン国', salary: 130000, desc: '雲の上に浮かぶ夢の楽園国家として君臨！' }
      ]
    },
    {
      id: 'geothermal_spa', course: 'frontier', luckyNum: 3, icon: '♨️', color: '#e11d48',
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

  // 12 Physical On-Map Bases / My Home Plots (unique ownership shown live on the 2.5D map!)
  const BASES = [
    { id: 'camp', name: '渓谷キャンプ基地', icon: '⛺', panel: 'p1', area: 'AREA 1', x: 650, y: 2565, cost: 40000, sellLow: 50000, sellMid: 70000, sellHigh: 95000, desc: '焚き火が心地よいコンパクト基地！' },
    { id: 'cottage', name: '緑の丘コテージ', icon: '🏡', panel: 'p1', area: 'AREA 1', x: 1270, y: 2550, cost: 75000, sellLow: 90000, sellMid: 125000, sellHigh: 165000, desc: 'お花畑に囲まれた温かいお家。' },
    { id: 'castle_town', name: '城下町レジデンス', icon: '🏘️', panel: 'p2', area: 'AREA 2', x: 2680, y: 1990, cost: 110000, sellLow: 130000, sellMid: 175000, sellHigh: 230000, desc: '石畳の広場が見える人気物件！' },
    { id: 'harbor_loft', name: 'ハーバー展望ロフト', icon: '⚓', panel: 'p2', area: 'AREA 2', x: 2710, y: 2435, cost: 145000, sellLow: 170000, sellMid: 225000, sellHigh: 290000, desc: '港と灯台を一望できる海辺の拠点。' },
    { id: 'ocean_villa', name: '南国オーシャン・ヴィラ', icon: '🏖️', panel: 'p3', area: 'AREA 3', x: 4020, y: 1980, cost: 185000, sellLow: 215000, sellMid: 285000, sellHigh: 370000, desc: 'プールとビーチ付きの豪華別荘！' },
    { id: 'coral_island', name: 'プライベート珊瑚島', icon: '🏝️', panel: 'p3', area: 'AREA 3', x: 4930, y: 2350, cost: 220000, sellLow: 260000, sellMid: 340000, sellHigh: 440000, desc: '透き通る海に浮かぶ自分だけの島！' },
    { id: 'sakura_castle', name: '伝統の桜城', icon: '🏯', panel: 'p3', area: 'AREA 3', x: 4480, y: 2490, cost: 245000, sellLow: 285000, sellMid: 375000, sellHigh: 485000, desc: '春には桜吹雪が舞う名城レジデンス。' },
    { id: 'alpine_chalet', name: 'アルプス雪見シャレー', icon: '🏔️', panel: 'p4', area: 'AREA 4', x: 4440, y: 1110, cost: 270000, sellLow: 315000, sellMid: 410000, sellHigh: 530000, desc: '暖炉と絶景ゲレンデを独り占め！' },
    { id: 'oasis_palace', name: '砂漠のオアシス宮殿', icon: '🕌', panel: 'p4', area: 'AREA 4', x: 4440, y: 590, cost: 310000, sellLow: 360000, sellMid: 470000, sellHigh: 610000, desc: '噴水と黄金ドームが輝く砂漠の宝石！' },
    { id: 'golden_palace', name: 'ヨーロッパ黄金宮殿', icon: '🏰', panel: 'p5', area: 'AREA 5', x: 2690, y: 415, cost: 360000, sellLow: 420000, sellMid: 550000, sellHigh: 710000, desc: '大庭園のある圧巻のロイヤル宮殿！' },
    { id: 'metro_tower', name: '未来メトロポリスタワー', icon: '🏙️', panel: 'p5', area: 'AREA 5', x: 2690, y: 1065, cost: 410000, sellLow: 480000, sellMid: 620000, sellHigh: 800000, desc: '雲の上までそびえ立つ最先端超高層！' },
    { id: 'sky_city', name: '軌道エレベーター天空シティ', icon: '🛸', panel: 'p6', area: 'AREA 6', x: 960, y: 1080, cost: 480000, sellLow: 560000, sellMid: 730000, sellHigh: 950000, desc: '宇宙に一番近い究極のマイホーム！' }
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

  // Rich Polandball-flavored Event Decks (expanded for 4-5x longer game!)
  const GOOD_EVENTS = [
    { title: '世界博覧会が大盛況！', text: '自国のパビリオンが長蛇の列になり入場料収入ゲット！', delta: 40000 },
    { title: 'クラウドファンディング成功！', text: 'ポーランドの宇宙打ち上げ計画に世界中から支援が殺到！', delta: 50000 },
    { title: '国際グルメ大会で金賞！', text: '名物屋台が世界中でバズって観光客が激増した！', delta: 35000 },
    { title: '新幹線・リニアの大型受注！', text: '隣国との鉄道建設契約が決まり、契約金をゲット！', delta: 45000 },
    { title: 'SNS動画が1億回再生！', text: 'ご当地キャラのダンスが世界中で大流行！', delta: 30000 },
    { title: '古代遺跡から金貨を発見！', text: '道路工事中に思いがけない歴史的お宝が出土した！', delta: 55000 },
    { title: '特許ライセンスが売れた！', text: '自国の便利グッズが地球の裏側で大ヒット中！', delta: 40000 },
    { title: 'オーロラ観光ツアー満席！', text: '季節外れの絶景ブームで予約が1年先まで埋まった！', delta: 35000 },
    { title: '国際スポーツ大会で優勝！', text: '感動の逆転勝利で賞金と国民の笑顔をゲット！', delta: 50000 },
    { title: '貿易黒字が過去最高！', text: '船積みした輸出コンテナが次々と高値で売れた！', delta: 45000 },
    { title: 'レア鉱脈を引き当てた！', text: '山あいのボーリング調査で大鉱脈が見つかった！', delta: 60000 },
    { title: '芸術フェスティバル大成功！', text: '世界中のファンがグッズを爆買いしていった！', delta: 30000 },
    { title: 'クリーン発電の売電ボーナス！', text: '風車と太陽光がフル稼働して臨時収入を獲得！', delta: 35000 },
    { title: '伝説のシェフが移住！', text: '街のレストラン街が一気に三つ星スポットへ！', delta: 40000 },
    { title: '国際サミットの開催地に決定！', text: '会場運営と宿泊需要で街中が大にぎわい！', delta: 45000 },
    { title: '海底ケーブル敷設の謝礼！', text: '通信ハブとして近隣諸国から使用料が振り込まれた！', delta: 40000 },
    { title: 'ご当地スイーツが海外進出！', text: '空港のお土産コーナーで売り切れ続出！', delta: 25000 },
    { title: '天文台が新惑星を発見！', text: '記念グッズと見学ツアーが飛ぶように売れた！', delta: 35000 },
    { title: 'リサイクル事業が世界一に！', text: 'エコ表彰賞金を受け取りイメージも急上昇！', delta: 30000 },
    { title: '大型クルーズ船が寄港！', text: '港町のお土産街に大勢の旅行客がやって来た！', delta: 30000 },
    { title: '幻のコーヒー豆が大豊作！', text: 'オークションで過去最高額の入札が飛び出した！', delta: 40000 },
    { title: '国境フリーマーケット大盛況！', text: 'みんなの笑顔と一緒に売上もしっかりアップ！', delta: 25000 },
    { title: '宇宙写真集がベストセラー！', text: '地球をバックにした自撮りショットが大人気！', delta: 35000 },
    { title: '姉妹都市からの友好ボーナス！', text: '長年の交流を記念して祝賀マネーを受け取った！', delta: 30000 },
    { title: 'ご当地温泉が大ブレイク！', text: '世界中の疲労困憊リーダーたちが連日予約殺到！', delta: 45000 },
    { title: 'AI翻訳メガネが大ヒット！', text: 'どんな言葉も一瞬で分かり国際ビジネスが加速！', delta: 55000 },
    { title: '世界アニメ映画祭でグランプリ！', text: '関連グッズが各国ショップで完売ラッシュ！', delta: 50000 },
    { title: '砂漠の太陽光ファーム完成！', text: '隣国への送電チャージで安定収入を得た！', delta: 40000 },
    { title: '黄金のチーズ祭り大盛況！', text: '試食コーナーに2時間待ちの行列ができた！', delta: 30000 },
    { title: '宇宙ゴミ回収プロジェクト報酬！', text: '軌道上をピカピカにして感謝状と賞金GET！', delta: 65000 }
  ];

  const HAPPENING_EVENTS = [
    { title: '国際会議に寝坊した！', text: '時差ボケでお弁当代と再予約費を払うことに…。', delta: -20000 },
    { title: '巨大トイレ詰まり騒動！', text: '緊急配管メンテナンスで高額な修理費が発生！', delta: -25000 },
    { title: '高速鉄道が雪で運休！', text: '振替輸送のチャーターバスを手配するハメに…。', delta: -20000 },
    { title: '試作ロケットが畑に着地！', text: '農家のおじさんに謝罪してスイカ畑を弁償した。', delta: -35000 },
    { title: '国際税金タイム！', text: '豪華なインフラ維持のため特別税を納付する。', delta: -30000 },
    { title: 'お土産を買いすぎた！', text: '空港の超過手荷物料金がまさかの大出費！', delta: -15000 },
    { title: '看板タワーが強風でグラリ！', text: '念のため補強工事を行って安全を確保した。', delta: -25000 },
    { title: '迷子になって国境を3回通過！', text: 'ガソリン代と通行料がじわじわ効いてくる…。', delta: -20000 },
    { title: '輸出コンテナの鍵を紛失！', text: '専門の鍵屋さんに国際便で飛んできてもらった。', delta: -25000 },
    { title: '花火大会でやりすぎた！', text: '予定より3倍打ち上げてしまい予算オーバー！', delta: -30000 },
    { title: '関税トラブル発生！', text: '書類にハンコが1つ足りず手続き料を追加支払い。', delta: -20000 },
    { title: '探検カートがパンク！', text: '高級スポーツタイヤに交換してピットアウト。', delta: -15000 },
    { title: '豪華ランチで割り勘負け！', text: '勢いで「ここは任せて！」と言ってしまった…。', delta: -20000 },
    { title: '天候不良でイベント延期！', text: 'ステージ設営費のキャンセル料が発生した。', delta: -30000 },
    { title: '衛星通信がハムスターに噛まれた！', text: 'まさかの回線トラブルで緊急復旧費を支払い。', delta: -25000 },
    { title: '大雪の除雪費用が急増！', text: '総出で雪かきをしてなんとか道路が開通！', delta: -20000 },
    { title: '外交ギフトを間違えて発注！', text: '巨大チーズが100個届いてしまい大慌て！', delta: -25000 },
    { title: '急な為替変動！', text: '輸入パーツが値上がりして追加コストが発生。', delta: -30000 },
    { title: 'マスコット着ぐるみが風船で飛んだ！', text: 'ヘリコプターで捜索して無事回収したが痛い出費。', delta: -25000 },
    { title: '火山灰で洗車祭り！', text: '街中の車とビルをまるごとピカピカに洗浄した。', delta: -20000 },
    { title: '宇宙食の試作品が不評…！', text: '味の改良ラボに追加開発費を投入した。', delta: -35000 },
    { title: '橋の補修クラウドファンディング出資！', text: '安全第一！気持ちよく修理費を負担した。', delta: -20000 }
  ];

  const HIGH_RISK_EVENTS = [
    { title: '黄金油田ブーム到来！', text: '投資ファンドが10倍近くに跳ね上がった！', delta: 95000 },
    { title: '世界IT株が急上昇！', text: '見事なタイミングで利益確定に成功！', delta: 80000 },
    { title: '暗号通貨が急落…！', text: 'ちょっと攻めすぎて冷や汗をかいた…。', delta: -55000 },
    { title: '豪華カジノホテル建設成功！', text: '世界中のVIPから手数料がチャリンチャリン！', delta: 85000 },
    { title: '大口スポンサーが撤退！', text: 'プロジェクト立て直し資金を緊急投入…。', delta: -50000 },
    { title: '国債オークション大勝利！', text: '抜群の信用力で大口のプレミアム収入を獲得！', delta: 70000 },
    { title: 'メガ合併が大成功！', text: '相乗効果でグループ全体の収益が爆増！', delta: 90000 },
    { title: '投資先がまさかのペンギン島！', text: '可愛かったけど収益はゼロだった…。', delta: -40000 }
  ];

  // Stock crash events (causes losses proportional to total shares held!)
  const STOCK_CRASH_EVENTS = [
    { title: '世界市場が急落！ブラックマンデー到来！', text: '各国の株価が一斉に急落！保有している株券1株ごとに損失が発生！', perShare: 20000 },
    { title: 'バブル崩壊ショック！', text: '過熱していた証券市場が急ブレーキ！株主全員に赤字が直撃！', perShare: 25000 },
    { title: '急激な金利引き上げで株価暴落！', text: '投資家が一斉に売り注文！保有株数に応じて評価損が発生！', perShare: 15000 },
    { title: '半導体サプライ網ストップで株価急落！', text: '世界各国のテック株が軒並み大幅安！株主は痛い出費に…', perShare: 20000 },
    { title: 'SNSのデマ拡散でフラッシュ・クラッシュ！', text: '市場が大パニック！株を持っているプレイヤーに赤字が発生！', perShare: 15000 },
    { title: '世界同時リセッション懸念で株価急落！', text: '大型ファンドの換金売りが連鎖！保有株1株あたり大打撃！', perShare: 25000 }
  ];

  // Frontier recovery events for players routed to 開拓地 after Day of Reckoning
  const PIONEER_EVENTS = [
    { title: '開拓地で薪割りバイト！', text: 'ポーランドボール仲間と汗をかいて日当ゲット！', delta: 15000 },
    { title: '清流で砂金を発見！', text: 'バケツを振っていたらキラッと光る粒が！', delta: 30000 },
    { title: '開拓村の収穫祭に出店！', text: '手作りピエロギとたこ焼きが大好評！', delta: 20000 },
    { title: '廃鉱の奥からレア鉱石！', text: '開拓仲間と掘り当てた鉱石が高値で売れた！', delta: 40000 },
    { title: '焚き火トレードで大成功！', text: '旅の商人と物々交換して思わぬお小遣い！', delta: 10000 }
  ];

  // Flavor texts for sudden mid-game policy trend switches (路線変更 / 施策ブーム)
  const POLICY_BOOM_FLAVORS = [
    { title: '突然の世界的ブーム到来！', reason: '流行の波に乗って国家プロジェクトを電撃シフト！' },
    { title: 'トップの気まぐれ方針転換！', reason: '「やっぱりこっちがロマンある！」と施策を変更！' },
    { title: 'SNSで大バズりして路線変更！', reason: '国民の声に応えて新分野へ一気に方向転換！' },
    { title: '国際会議でアイデアに一目惚れ！', reason: 'その場で国家予算を組み替えて新施策スタート！' },
    { title: 'ライバル国の影響で新事業へ！', reason: '負けていられないと新トレンドへ大胆ピボット！' }
  ];

  // Three 3-way branch option sets!
  const START_BRANCH_OPTIONS = [
    { id: 'research', nextTileId: 'r1a_0', title: '先端研究コース', badge: '高収入・ハイテク', icon: '🎓', color: '#2563eb', costText: '研究費 -$40,000', desc: '研究費を払って最先端ラボへ！空飛ぶ車・AI・月面リゾートなど超高収入の国家施策から選べる！' },
    { id: 'industry', nextTileId: 'r1b_0', title: '即戦力・産業コース', badge: '堅実・即給料日', icon: '💼', color: '#ea580c', costText: '初期費用 $0', desc: 'すぐ国家施策を決めて出発！早いタイミングで給料日を通過できる安定した王道コース。' },
    { id: 'frontier', nextTileId: 'r1c_0', title: '秘境開拓コース', badge: 'お宝＆仲間豊富', icon: '🧭', color: '#0d9488', costText: '初期費用 $0', desc: '大海原と渓谷を行くロマンルート！お宝カードや仲間加入マスが多く、大逆転が狙える！' }
  ];

  const MID_BRANCH_OPTIONS = [
    { id: 'metro', nextTileId: 'r2a_0', title: '安定の都コース', badge: '給料日×3・仲間豊富', icon: '🏙️', color: '#2563eb', costText: '堅実ルート', desc: '給料日と仲間加入マスが豊富で、着実に資産と絆を積み上げられる王道ルート！' },
    { id: 'money', nextTileId: 'r2b_0', title: '夢のマネー・投資コース', badge: '配当2倍・大勝負', icon: '🎰', color: '#d97706', costText: 'ハイリスク・ハイリターン', desc: '株の特別配当や1〜10ルーレット大勝負が待ち受ける！一攫千金を狙うチャレンジャー向け！' },
    { id: 'expedition', nextTileId: 'r2c_0', title: '世界の秘境・お宝探検コース', badge: '希少お宝×3・仲間+2', icon: '🏝️', color: '#059669', costText: '冒険ルート', desc: '火山と古代神殿をめぐる秘境ロード！お宝・仲間ダブル加入・施策昇格のチャンス満載！' }
  ];

  const LATE_BRANCH_OPTIONS = [
    { id: 'space', nextTileId: 'r3a_0', title: '宇宙開発コース', badge: '給料日×3・超お宝', icon: '🚀', color: '#4f46e5', costText: 'エリート終盤路', desc: 'ついに軌道エレベーターへ！高収入と宇宙のお宝カードで資産を一気に伸ばす！' },
    { id: 'festival', nextTileId: 'r3b_0', title: '世界万博＆仲間コース', badge: '仲間ダブル×2・堅実', icon: '🎡', color: '#db2777', costText: '絆ボーナス特化', desc: '世界中から仲間が大集結！ゴール時の絆ボーナスを爆発させたいならこの道！' },
    { id: 'jackpot', nextTileId: 'r3c_0', title: '大逆転ドリームコース', badge: '大勝負×3・配当2倍', icon: '🎲', color: '#d97706', costText: '大波乱コース', desc: '終盤のルーレット大勝負が3連発！ビリからの大逆転ドラマが待っている！' }
  ];

  // Uniform arc-length polyline sampler to build crisp, evenly spaced roads
  function samplePolyline(waypoints, count) {
    const segs = [];
    let total = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
      const [x1, y1] = waypoints[i];
      const [x2, y2] = waypoints[i + 1];
      const len = Math.hypot(x2 - x1, y2 - y1);
      segs.push({ x1, y1, x2, y2, len, acc: total });
      total += len;
    }
    const pts = [];
    for (let k = 0; k < count; k++) {
      const d = count === 1 ? 0 : (k / (count - 1)) * total;
      let seg = segs[segs.length - 1];
      for (const s of segs) {
        if (d <= s.acc + s.len) { seg = s; break; }
      }
      const t = seg.len > 0 ? Math.max(0, Math.min(1, (d - seg.acc) / seg.len)) : 0;
      pts.push({
        x: Math.round(seg.x1 + (seg.x2 - seg.x1) * t),
        y: Math.round(seg.y1 + (seg.y2 - seg.y1) * t)
      });
    }
    return pts;
  }

  const DEFAULT_TILE_META = {
    good: { label: 'イベント', sublabel: 'グッド' },
    happening: { label: 'ハプニング', sublabel: 'アクシデント' },
    high_risk: { label: '投資案件', sublabel: 'ハイリスク' },
    payday: { label: '給料日', sublabel: 'PAYDAY' },
    ally: { label: '仲間+1', sublabel: 'メンバー加入' },
    ally_double: { label: '仲間+2!', sublabel: 'ダブル加入' },
    treasure: { label: 'お宝発見', sublabel: '秘宝カード' },
    policy_upgrade: { label: '施策昇格', sublabel: 'ランクUP!' },
    stock_shop: { label: '株購入', sublabel: '証券窓口' },
    stock_div_2x: { label: '配当2倍', sublabel: '株ボーナス' },
    roulette_gamble: { label: '大勝負', sublabel: 'ルーレット' },
    house_shop: { label: '不動産窓口', sublabel: '拠点購入可' },
    stop_policy: { label: 'STOP', sublabel: '国家施策決定' },
    stop_partner: { label: 'STOP', sublabel: '相棒と出会う' },
    stop_house: { label: 'STOP', sublabel: '拠点展示場' },
    stop_policy_change: { label: 'STOP', sublabel: '昇格or変更' },
    stop_split2: { label: 'STOP', sublabel: '第2の3分岐' },
    stop_split3: { label: 'STOP', sublabel: '第3の3分岐' },
    stop_reckoning: { label: 'STOP', sublabel: '決算日' },
    pioneer_event: { label: '開拓地', sublabel: '再起イベント' },
    goal_pioneer: { label: '開拓地', sublabel: '開拓地ゴール' },
    policy_boom: { label: '路線変更', sublabel: '施策ブーム!' },
    policy_swap: { label: '施策交換', sublabel: '相手とトレード' },
    stock_crash: { label: '株価急落', sublabel: '保有株赤字!' }
  };

  const rawTiles = [];
  function addChain(prefix, waypoints, specs, region, nextTargetId) {
    const pts = samplePolyline(waypoints, specs.length);
    for (let i = 0; i < specs.length; i++) {
      const sp = typeof specs[i] === 'string' ? { type: specs[i] } : specs[i];
      const def = DEFAULT_TILE_META[sp.type] || { label: 'イベント', sublabel: '' };
      const id = sp.id || `${prefix}_${i}`;
      const nextId = i < specs.length - 1
        ? (specs[i + 1].id || `${prefix}_${i + 1}`)
        : nextTargetId;
      rawTiles.push({
        id,
        x: pts[i].x,
        y: pts[i].y,
        type: sp.type,
        course: sp.course || null,
        label: sp.label || def.label,
        sublabel: sp.sublabel || def.sublabel,
        region,
        next: sp.next || (nextId ? [nextId] : []),
        branchOptions: sp.branchOptions || null
      });
    }
    return specs[0].id || `${prefix}_0`;
  }

  // ---- START (Panel 1 bottom-left) ----
  rawTiles.push({
    id: 'start', x: 220, y: 2765, type: 'start', label: 'START', sublabel: '3ルート分岐',
    region: 'p1', next: ['r1a_0', 'r1b_0', 'r1c_0'], branchOptions: START_BRANCH_OPTIONS
  });

  // ---- BRANCH 1 (Panel 1 — 3 lanes converging at merge_1) ----
  // 1A: Research (outer left & top arc, 23 tiles)
  addChain('r1a',
    [[200, 2610], [200, 1720], [1565, 1720]],
    [
      { type: 'good', label: '研究開始', sublabel: 'ラボ見学' }, 'good', 'happening', 'ally', 'good',
      'treasure', 'happening', 'good', 'policy_upgrade', 'good',
      'happening', 'ally', 'good', 'stock_shop',
      { type: 'stop_policy', course: 'research', label: 'STOP', sublabel: '先端施策決定' },
      'payday', 'good', 'treasure', 'happening', 'good', 'ally', 'payday', 'good'
    ],
    'p1', 'merge_1'
  );

  // 1B: Industry (inner arc weaving around Roulette Well, 22 tiles)
  addChain('r1b',
    [[340, 2645], [395, 1930], [1405, 1930], [1575, 1845]],
    [
      { type: 'stop_policy', course: 'industry', label: 'STOP', sublabel: '産業施策決定' },
      'payday', 'good', 'happening', 'ally', 'payday', 'good', 'stock_shop', 'happening', 'good',
      'payday', 'policy_upgrade', 'good', 'house_shop', 'ally', 'happening', 'good', 'treasure',
      'payday', 'good', 'happening', 'good'
    ],
    'p1', 'merge_1'
  );

  // 1C: Frontier (bottom & right outer arc, 23 tiles)
  addChain('r1c',
    [[390, 2770], [1590, 2770], [1690, 2670], [1690, 1945]],
    [
      { type: 'stop_policy', course: 'frontier', label: 'STOP', sublabel: '開拓施策決定' },
      'treasure', 'ally', 'good', 'payday', 'happening', 'treasure', 'good', 'ally', 'payday',
      'happening', 'good', 'treasure', 'house_shop', 'ally', 'good', 'payday', 'happening',
      'good', 'policy_upgrade', 'treasure', 'good', 'payday'
    ],
    'p1', 'merge_1'
  );

  // ---- SPINE 1 (Panel 2 — 34 tiles S-curve from merge_1 into Panel 3 split_2) ----
  addChain('s1',
    [[1715, 1785], [3380, 1785], [3380, 2195], [2020, 2195], [2020, 2675], [3295, 2675]],
    [
      { id: 'merge_1', type: 'good', label: '合流広場', sublabel: 'AREA 2へ' },
      'good', 'payday', 'happening', 'good',
      { id: 'stop_partner', type: 'stop_partner', label: 'STOP', sublabel: '相棒と出会う' },
      'good', 'ally', 'payday', 'happening', 'stock_shop', 'treasure', 'policy_boom', 'policy_upgrade',
      'payday', 'stock_crash', 'good', 'ally',
      { id: 'stop_house_1', type: 'stop_house', label: 'STOP', sublabel: '第1不動産' },
      'good', 'payday', 'happening', 'roulette_gamble', 'policy_swap', 'stock_div_2x', 'ally', 'treasure',
      'happening', 'payday', 'policy_upgrade', 'good', 'house_shop', 'good', 'payday'
    ],
    'p2', 'split_2'
  );

  // ---- SPLIT 2 (Panel 2 right exit into Panel 3!) ----
  rawTiles.push({
    id: 'split_2', x: 3440, y: 2675, type: 'stop_split2', label: 'STOP', sublabel: '第2の3分岐',
    region: 'p2', next: ['r2a_0', 'r2b_0', 'r2c_0'], branchOptions: MID_BRANCH_OPTIONS
  });

  // ---- BRANCH 2 (Panel 3 — 3 lanes converging at merge_2!) ----
  // 2A: Metro (left & top arc, 21 tiles)
  addChain('r2a',
    [[3565, 2565], [3715, 2410], [3715, 1715], [4780, 1715]],
    [
      'good', 'payday', 'ally', 'happening', 'good', 'payday', 'house_shop', 'good', 'policy_upgrade',
      'ally', 'happening', 'payday', 'policy_boom', 'stock_shop', 'ally', 'treasure', 'good', 'payday',
      'stock_crash', 'policy_upgrade', 'good'
    ],
    'p3', 'merge_2'
  );

  // 2B: Money (inner center winding arc, 20 tiles)
  addChain('r2b',
    [[3605, 2675], [4240, 2650], [4240, 2230], [4690, 2230], [4830, 1815]],
    [
      'stock_shop', 'stock_div_2x', 'roulette_gamble', 'high_risk', 'payday', 'good', 'stock_shop',
      'high_risk', 'roulette_gamble', 'stock_div_2x', 'payday', 'happening', 'house_shop',
      'stock_crash', 'roulette_gamble', 'policy_swap', 'payday', 'stock_div_2x', 'high_risk', 'treasure'
    ],
    'p3', 'merge_2'
  );

  // 2C: Expedition (bottom & right outer arc, 22 tiles)
  addChain('r2c',
    [[3580, 2785], [5165, 2785], [5165, 1815], [5045, 1735]],
    [
      'treasure', 'good', 'ally_double', 'happening', 'payday', 'treasure', 'good', 'ally',
      'happening', 'policy_upgrade', 'treasure', 'policy_boom', 'house_shop', 'payday', 'ally_double',
      'happening', 'treasure', 'good', 'policy_upgrade', 'payday', 'ally', 'treasure'
    ],
    'p3', 'merge_2'
  );

  // ---- SPINE 2 (Panel 4 — 30 tiles climbing up through Alps & Desert!) ----
  addChain('s2',
    [[4930, 1690], [4930, 1365], [3725, 1365], [3725, 860], [5155, 860], [5155, 325], [3855, 325]],
    [
      { id: 'merge_2', type: 'good', label: 'AREA 4へ', sublabel: '世界探検路' },
      'good', 'payday', 'happening', 'ally', 'treasure', 'stock_shop',
      { id: 'stop_policy_change_1', type: 'stop_policy_change', label: 'STOP', sublabel: '昇格or転換' },
      'good', 'payday', 'happening', 'roulette_gamble', 'ally_double', 'good',
      { id: 'stop_house_2', type: 'stop_house', label: 'STOP', sublabel: '第2不動産' },
      'payday', 'treasure', 'stock_crash', 'stock_div_2x', 'policy_boom', 'policy_upgrade',
      'payday', 'ally', 'happening', 'high_risk', 'treasure', 'policy_swap', 'payday', 'house_shop', 'good'
    ],
    'p4', 'split_3'
  );

  // ---- SPLIT 3 (Panel 4/5 transition — Late 3-way branch!) ----
  rawTiles.push({
    id: 'split_3', x: 3695, y: 325, type: 'stop_split3', label: 'STOP', sublabel: '第3の3分岐',
    region: 'p4', next: ['r3a_0', 'r3b_0', 'r3c_0'], branchOptions: LATE_BRANCH_OPTIONS
  });

  // ---- BRANCH 3 (Panel 5 — 3 lanes converging at merge_3!) ----
  // 3A: Space Course (top edge across Panel 5, 20 tiles)
  addChain('r3a',
    [[3560, 215], [1995, 200], [1995, 590]],
    [
      'good', 'payday', 'treasure', 'high_risk', 'policy_upgrade', 'good', 'payday', 'stock_crash',
      'treasure', 'stock_div_2x', 'policy_boom', 'ally', 'payday', 'high_risk', 'policy_swap', 'treasure',
      'policy_upgrade', 'payday', 'good', 'house_shop'
    ],
    'p5', 'merge_3'
  );

  // 3B: Festival & Allies Course (middle wave across Panel 5, 17 tiles)
  addChain('r3b',
    [[3550, 395], [3260, 685], [2990, 745], [2135, 745]],
    [
      'good', 'ally_double', 'payday', 'good', 'happening', 'ally', 'treasure', 'payday',
      'policy_boom', 'ally_double', 'house_shop', 'payday', 'policy_upgrade', 'good', 'ally', 'good', 'payday'
    ],
    'p5', 'merge_3'
  );

  // 3C: Jackpot Dream Course (right down to bottom & across to merge_3, 22 tiles)
  addChain('r3c',
    [[3605, 480], [3385, 690], [3385, 1320], [2005, 1320], [2005, 895]],
    [
      'roulette_gamble', 'high_risk', 'stock_div_2x', 'payday', 'happening', 'roulette_gamble',
      'treasure', 'good', 'stock_shop', 'high_risk', 'payday', 'roulette_gamble',
      'stock_div_2x', 'stock_crash', 'treasure', 'high_risk', 'payday', 'policy_swap', 'ally', 'roulette_gamble', 'good', 'payday'
    ],
    'p5', 'merge_3'
  );

  // ---- FINAL GOLDEN HIGHWAY (Panel 6 — 27 tiles to Day of Reckoning STOP!) ----
  addChain('fin',
    [[1985, 745], [1690, 745], [1690, 1345], [235, 1345], [235, 820], [1425, 820], [1425, 345], [1340, 345]],
    [
      { id: 'merge_3', type: 'good', label: 'AREA 6へ', sublabel: '黄金街道' },
      'good', 'payday', 'happening', 'treasure', 'ally', 'stock_div_2x',
      { id: 'stop_house_3', type: 'stop_house', label: 'STOP', sublabel: '最終不動産' },
      'good', 'payday', 'roulette_gamble', 'stock_crash', 'policy_upgrade', 'ally_double', 'treasure',
      'payday', 'high_risk', 'policy_boom', 'stock_div_2x',
      { id: 'stop_policy_change_2', type: 'stop_policy_change', label: 'STOP', sublabel: '最終転換所' },
      'good', 'payday', 'happening', 'treasure', 'roulette_gamble', 'ally', 'policy_swap'
    ],
    'p6', 'stop_reckoning'
  );

  // ---- DAY OF RECKONING (Mandatory Final Debt Settlement STOP!) ----
  rawTiles.push({
    id: 'stop_reckoning', x: 1175, y: 345, type: 'stop_reckoning', label: 'STOP', sublabel: '決算日',
    region: 'p6', next: ['mil_0', 'pio_0']
  });

  // Upper lane: Debt-free or fully repaid -> Millionaire's Hill
  addChain('mil',
    [[1020, 275], [475, 275]],
    ['good', 'payday', 'treasure', 'good', 'good'],
    'p6', 'goal'
  );

  rawTiles.push({
    id: 'goal', x: 325, y: 275, type: 'goal', label: 'GOAL', sublabel: '億万長者の丘',
    region: 'p6', next: []
  });

  // Lower lane: Unable to pay $25,000/note at Day of Reckoning -> Pioneer Frontier (開拓地)
  addChain('pio',
    [[1055, 470], [890, 555], [725, 555]],
    ['pioneer_event', 'pioneer_event', 'pioneer_event'],
    'p6', 'goal_pioneer'
  );

  rawTiles.push({
    id: 'goal_pioneer', x: 555, y: 555, type: 'goal_pioneer', label: '開拓地', sublabel: '開拓地ゴール',
    region: 'p6', next: []
  });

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
      const prev = TILE_LIST.find((p) => p.next && p.next.includes(t.id));
      t.angle = prev ? Math.atan2(t.y - prev.y, t.x - prev.x) : 0;
    }
  }

  // Scenic props across all 6 panels (rivers, lakes, mountains, landmarks, trees)
  const RIVERS = [
    { width: 64, points: [[1480, 1590], [1410, 1830], [1340, 2110], [1180, 2500], [1080, 2890]] },
    { width: 70, points: [[2420, 1530], [2380, 1980], [2440, 2440], [2400, 2870]] },
    { width: 68, points: [[4890, 1590], [4920, 2040], [4970, 2560], [4880, 2890]] },
    { width: 62, points: [[4040, 130], [4090, 620], [4120, 1140], [4060, 1490]] },
    { width: 62, points: [[1020, 130], [1060, 590], [980, 1080], [1060, 1490]] }
  ];

  const LAKES = [
    { x: 960, y: 2630, rx: 110, ry: 55, rot: 0 },
    { x: 3080, y: 2010, rx: 105, ry: 68, rot: -0.08 },
    { x: 4860, y: 2560, rx: 115, ry: 78, rot: 0.1 },
    { x: 2690, y: 575, rx: 115, ry: 56, rot: 0 }
  ];

  const MOUNTAINS = [
    { x: 640, y: 1810, scale: 1.1, snow: true, color: '#6b7c93' },
    { x: 780, y: 1805, scale: 0.85, snow: true, color: '#78899f' },
    { x: 520, y: 2150, scale: 0.9, snow: false, color: '#74856c' },
    { x: 2220, y: 1995, scale: 0.95, snow: false, color: '#7c8b6e' },
    { x: 4720, y: 2580, scale: 1.15, volcano: true, color: '#6d4c41' }, // Expedition Volcano!
    { x: 3920, y: 1110, scale: 1.2, snow: true, color: '#64748b' },
    { x: 4920, y: 1105, scale: 1.0, snow: true, color: '#6f8096' },
    { x: 4910, y: 580, scale: 0.95, snow: false, color: '#b48a5a' },
    { x: 2250, y: 410, scale: 1.0, snow: true, color: '#78899f' },
    { x: 225, y: 600, scale: 0.95, snow: false, color: '#8d7b5d' }
  ];

  const BUILDINGS = [
    { x: 1095, y: 1815, type: 'dome', label: '先端研究所' },
    { x: 585, y: 2335, type: 'factory', label: '産業タワー' },
    { x: 2450, y: 1650, type: 'arch', label: '相棒広場' },
    { x: 2270, y: 2445, type: 'house_show', label: '不動産センター' },
    { x: 4030, y: 2370, type: 'bank', label: '中央証券所' },
    { x: 4920, y: 2040, type: 'temple', label: '古代神殿' },
    { x: 3150, y: 1060, type: 'bank', label: '宇宙港管制局' },
    { x: 185, y: 310, type: 'palace', label: '億万長者の宮殿' },
    { x: 410, y: 555, type: 'pioneer_camp', label: '開拓地キャンプ' }
  ];

  const TREES = [
    { x: 320, y: 2050, kind: 'pine', s: 0.95 }, { x: 320, y: 2260, kind: 'pine', s: 0.85 },
    { x: 1295, y: 2050, kind: 'oak', s: 0.9 }, { x: 1580, y: 2320, kind: 'oak', s: 0.95 },
    { x: 1580, y: 2560, kind: 'oak', s: 0.9 }, { x: 480, y: 2630, kind: 'oak', s: 0.85 },
    { x: 2080, y: 1995, kind: 'oak', s: 0.9 }, { x: 2940, y: 1990, kind: 'oak', s: 0.85 },
    { x: 2980, y: 2440, kind: 'oak', s: 0.95 }, { x: 3220, y: 2440, kind: 'palm', s: 0.9 },
    { x: 3870, y: 2190, kind: 'palm', s: 0.95 }, { x: 4010, y: 2710, kind: 'palm', s: 0.9 },
    { x: 5040, y: 2180, kind: 'palm', s: 0.95 }, { x: 5030, y: 2660, kind: 'palm', s: 1.0 },
    { x: 4210, y: 1110, kind: 'pine', s: 0.9 }, { x: 4680, y: 1110, kind: 'pine', s: 0.95 },
    { x: 4160, y: 585, kind: 'palm', s: 0.9 }, { x: 4720, y: 590, kind: 'palm', s: 0.9 },
    { x: 2420, y: 415, kind: 'pine', s: 0.9 }, { x: 2970, y: 415, kind: 'oak', s: 0.9 },
    { x: 2400, y: 1060, kind: 'oak', s: 0.9 }, { x: 2970, y: 1060, kind: 'oak', s: 0.9 },
    { x: 640, y: 1080, kind: 'oak', s: 0.95 }, { x: 1320, y: 1080, kind: 'oak', s: 0.9 },
    { x: 1200, y: 585, kind: 'oak', s: 0.9 }, { x: 345, y: 455, kind: 'pine', s: 0.9 }
  ];

  // Utility helpers
  function formatMoney(n) {
    const sign = n < 0 ? '-' : '';
    const abs = Math.abs(Math.round(n));
    return `${sign}$${abs.toLocaleString('en-US')}`;
  }
  function getPolicyById(id) { return POLICIES.find((p) => p.id === id) || null; }
  function getPolicyRankData(policyId, rank = 1) {
    const p = getPolicyById(policyId);
    if (!p) return null;
    const idx = Math.max(0, Math.min(2, (rank || 1) - 1));
    return { ...p, ...p.ranks[idx] };
  }
  function getBaseById(id) { return BASES.find((b) => b.id === id) || null; }
  function getCountryById(id) { return PLAYABLE_COUNTRIES.find((c) => c.id === id) || PLAYABLE_COUNTRIES[0]; }
  function getStockByNum(num) { return STOCKS.find((s) => s.num === Number(num)) || null; }

  return {
    BOARD_W, BOARD_H, TABLE_MARGIN_X, TABLE_MARGIN_Y, ROULETTE_WELL,
    PANELS, CONNECTORS,
    CAR_COLORS, PLAYABLE_COUNTRIES, POLICIES, PARTNERS, ALLIES, BASES, STOCKS, TREASURES,
    GOOD_EVENTS, HAPPENING_EVENTS, HIGH_RISK_EVENTS, STOCK_CRASH_EVENTS, PIONEER_EVENTS, POLICY_BOOM_FLAVORS,
    START_BRANCH_OPTIONS, MID_BRANCH_OPTIONS, LATE_BRANCH_OPTIONS,
    TILES, TILE_LIST,
    RIVERS, LAKES, MOUNTAINS, BUILDINGS, TREES,
    START_CASH: 20000,
    RESEARCH_TUITION: 40000,
    NOTE_VALUE: 20000,
    NOTE_REPAY: 25000,
    NOTE_REPAY_RECKONING: 25000,
    NOTE_INTEREST: 2500,
    PIONEER_WORK_RATE: 10000,
    PIONEER_FINISH_BONUS: 20000,
    AWARD_PRIZES: {
      most_bases: 150000,       // 🏡 不動産王
      most_allies: 120000,      // 🤝 ベストパートナー＆仲間賞
      most_treasures: 120000,   // 💎 お宝コレクター賞
      most_unlucky: 100000,     // 🎢 波乱万丈賞
      pioneer_survivor: 80000   // 🏕️ 開拓地サバイバー賞
    },
    PARTNER_GOAL_BONUS: 100000,
    ALLY_GOAL_BONUS: 50000,
    PARTNER_GIFT_PER_PLAYER: 20000,
    PARTNER_GIFT_SOLO: 40000,
    LICENSE_FEE: 15000,
    FINISH_BONUSES: [200000, 120000, 70000, 30000],
    WAITING_BONUS: 15000,
    formatMoney, getPolicyById, getPolicyRankData, getBaseById, getCountryById, getStockByNum
  };
})();
