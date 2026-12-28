import type { Attributes, ClassId, DamageTag, RaceId } from './types';

export interface RaceDefinition {
  id: RaceId;
  name: string;
  epithet: string;
  description: string;
  lifespan: number | null; // null = ageless
  startingAgeRange: [number, number];
  statMod: Attributes;
  hpMod: number;
  staminaMod: number;
  naturalArmor: number;
  visionRadius: number;
  corruptionResist: number; // 0..0.6 damage reduction on corruption gain
  scarResist: number; // 0..0.7 chance to avoid permanent scars
  immuneBleedPoison: boolean;
  needsArcaneRepair: boolean; // Hollowforged cannot heal with normal food
  initialCorruption: number;
  orderFactionBias: number; // initial reputation bias with lawful/zealot factions
  xpMultiplier: number;
  lootBonus: number;
  rationSaveChance: number;
  accentColor: string;
  namePrefixes: string[];
  nameSuffixes: string[];
  factionNouns: string[];
}

export interface ClassArtDefinition {
  id: string;
  name: string;
  description: string;
  staminaCost: number;
  cooldown: number;
  corruptionCost?: number;
  tag: DamageTag;
}

export interface ClassDefinition {
  id: ClassId;
  name: string;
  epithet: string;
  description: string;
  statMod: Attributes;
  hpBonus: number;
  staminaBonus: number;
  passiveName: string;
  passiveDescription: string;
  art: ClassArtDefinition;
  preferredWeapon: 'sword' | 'axe' | 'bow' | 'dagger' | 'staff';
  startingGold: number;
}

export const RACES: Record<RaceId, RaceDefinition> = {
  human: {
    id: 'human',
    name: '凡人',
    epithet: '黃昏流民',
    description: '壽命短暫卻野心熾盛，經驗與傳奇名望成長最快，容易周旋於各族勢力之間。',
    lifespan: 62,
    startingAgeRange: [19, 27],
    statMod: { might: 0, agility: 0, arcana: 0, charm: 2 },
    hpMod: 0,
    staminaMod: 1,
    naturalArmor: 0,
    visionRadius: 2,
    corruptionResist: 0.05,
    scarResist: 0.05,
    immuneBleedPoison: false,
    needsArcaneRepair: false,
    initialCorruption: 0,
    orderFactionBias: 6,
    xpMultiplier: 1.25,
    lootBonus: 1.0,
    rationSaveChance: 0.05,
    accentColor: '#d9a45b',
    namePrefixes: ['艾倫', '羅蘭', '賽琳', '凱爾', '馬庫斯', '薇拉', '加文', '伊蓮'],
    nameSuffixes: ['灰盾', '渡鴉', '晨曦', '斷矛', '鐵冠', '無歸', '霜行'],
    factionNouns: ['同盟', '殘部', '商團', '公國', '自由城'],
  },
  dwarf: {
    id: 'dwarf',
    name: '岩心矮人',
    epithet: '深坑鍛族',
    description: '生於礦脈與熔爐的長壽工匠，強健耐打、極抗流血與永久傷疤，擅長地城深潛與重甲。',
    lifespan: 145,
    startingAgeRange: [34, 52],
    statMod: { might: 2, agility: -1, arcana: 0, charm: 0 },
    hpMod: 8,
    staminaMod: 2,
    naturalArmor: 1,
    visionRadius: 2,
    corruptionResist: 0.15,
    scarResist: 0.45,
    immuneBleedPoison: false,
    needsArcaneRepair: false,
    initialCorruption: 0,
    orderFactionBias: 4,
    xpMultiplier: 1.0,
    lootBonus: 1.1,
    rationSaveChance: 0.1,
    accentColor: '#c47b3d',
    namePrefixes: ['索林', '巴林', '布朗', '赫爾嘉', '杜林', '格羅姆', '瑪格達', '托爾'],
    nameSuffixes: ['鐵砧', '岩骨', '銅鬚', '深坑', '玄鋼', '火爐', '碎岩'],
    factionNouns: ['山堡', '鍛會', '鐵誓王國', '深坑議會', '熔爐公社'],
  },
  elf: {
    id: 'elf',
    name: '古林精靈',
    epithet: '噬林長生種',
    description: '活過兩個世紀的林冠狂信者，高敏銳與秘識、荒野跋涉省糧且通曉遠古碑文，但身骨較脆。',
    lifespan: 225,
    startingAgeRange: [48, 86],
    statMod: { might: -1, agility: 2, arcana: 2, charm: 0 },
    hpMod: -5,
    staminaMod: 1,
    naturalArmor: 0,
    visionRadius: 2,
    corruptionResist: 0.1,
    scarResist: 0.0,
    immuneBleedPoison: false,
    needsArcaneRepair: false,
    initialCorruption: 0,
    orderFactionBias: -2,
    xpMultiplier: 1.0,
    lootBonus: 1.0,
    rationSaveChance: 0.35,
    accentColor: '#6bb87b',
    namePrefixes: ['西爾瓦', '阿爾溫', '萊奧', '菲奧娜', '瑟蘭', '伊芙琳', '卡埃爾', '露西亞'],
    nameSuffixes: ['葉刃', '月影', '古枝', '星語', '霧林', '長歌', '噬冠'],
    factionNouns: ['林冠議庭', '古樹聖約', '翠影教團', '長生領', '棘冠盟'],
  },
  goblin: {
    id: 'goblin',
    name: '暗穴地精',
    epithet: '暗坑劫族',
    description: '狡猾嗜金的坑道掠奪者，身法刁鑽、搜刮戰利品與撤退能力出眾，但被秩序勢力天然敵視。',
    lifespan: 112,
    startingAgeRange: [22, 40],
    statMod: { might: -1, agility: 3, arcana: 0, charm: -1 },
    hpMod: -6,
    staminaMod: 2,
    naturalArmor: 0,
    visionRadius: 2,
    corruptionResist: 0.1,
    scarResist: 0.1,
    immuneBleedPoison: false,
    needsArcaneRepair: false,
    initialCorruption: 4,
    orderFactionBias: -18,
    xpMultiplier: 1.05,
    lootBonus: 1.35,
    rationSaveChance: 0.2,
    accentColor: '#9ab84d',
    namePrefixes: ['斯克里', '格里克', '茲拉格', '納克', '維克斯', '布拉茲', '庫魯', '斯尼克'],
    nameSuffixes: ['銹刃', '鼠眼', '割喉', '黑齒', '偷金', '暗坑', '碎骨'],
    factionNouns: ['暗坑劫幫', '銹刃公會', '地穴黑市', '裂齒部族', '陰溝聯盟'],
  },
  lizardfolk: {
    id: 'lizardfolk',
    name: '古沼蜥蜴人',
    epithet: '鱗爪古裔',
    description: '古老冷血的沼澤爬行裔，天生厚鱗護甲與高毒抗、荒野紮營回復力驚人，但不擅人類社交。',
    lifespan: 105,
    startingAgeRange: [20, 35],
    statMod: { might: 2, agility: 1, arcana: -1, charm: -2 },
    hpMod: 6,
    staminaMod: 1,
    naturalArmor: 2,
    visionRadius: 2,
    corruptionResist: 0.2,
    scarResist: 0.35,
    immuneBleedPoison: false,
    needsArcaneRepair: false,
    initialCorruption: 0,
    orderFactionBias: -8,
    xpMultiplier: 1.0,
    lootBonus: 1.0,
    rationSaveChance: 0.25,
    accentColor: '#3f9d8c',
    namePrefixes: ['薩克', '克羅克', '伊茲拉', '沃爾斯', '澤克', '奧拉什', '斯林', '庫瓦'],
    nameSuffixes: ['鐵鱗', '沼爪', '冷血', '毒牙', '古尾', '泥冠', '裂顎'],
    factionNouns: ['鱗爪古邦', '泥沼聖壇', '冷血祭團', '蛇磐部落', '澤王國'],
  },
  kenku: {
    id: 'kenku',
    name: '腐羽鴉人',
    epithet: '拾骨鴉族',
    description: '通曉萬族密語的拾骨羽民，地圖視野半徑天生 +1 格、掘墓尋寶收穫極豐，但羽骨脆弱易留傷疤。',
    lifespan: 76,
    startingAgeRange: [18, 28],
    statMod: { might: -1, agility: 2, arcana: 1, charm: 1 },
    hpMod: -4,
    staminaMod: 1,
    naturalArmor: 0,
    visionRadius: 3, // +1 map vision!
    corruptionResist: 0.1,
    scarResist: -0.15,
    immuneBleedPoison: false,
    needsArcaneRepair: false,
    initialCorruption: 2,
    orderFactionBias: -6,
    xpMultiplier: 1.1,
    lootBonus: 1.3,
    rationSaveChance: 0.15,
    accentColor: '#8d7ec9',
    namePrefixes: ['克勞', '烏羽', '卡拉', '默喙', '諾克斯', '維爾', '鴉鳴', '瑟克'],
    nameSuffixes: ['拾骨', '黑喙', '暗羽', '悼鐘', '墳影', '盜秘', '碎翼'],
    factionNouns: ['拾骨團', '黑喙教會', '鴉巢商社', '暮羽學派', '悼鐘幫'],
  },
  ashborn: {
    id: 'ashborn',
    name: '灰燼裔',
    epithet: '餘火魔裔',
    description: '體內流淌創世災變餘火的混血，天生抗火與高深淵腐化抗性，最能駕馭帶詛咒代價的創世聖物。',
    lifespan: 92,
    startingAgeRange: [21, 32],
    statMod: { might: 1, agility: 0, arcana: 2, charm: -1 },
    hpMod: 2,
    staminaMod: 1,
    naturalArmor: 1,
    visionRadius: 2,
    corruptionResist: 0.5,
    scarResist: 0.2,
    immuneBleedPoison: false,
    needsArcaneRepair: false,
    initialCorruption: 5,
    orderFactionBias: -12,
    xpMultiplier: 1.05,
    lootBonus: 1.05,
    rationSaveChance: 0.1,
    accentColor: '#d95b43',
    namePrefixes: ['阿什', '卡恩', '伊格尼', '維斯帕', '德雷克', '緋焰', '塞拉斯', '莫德'],
    nameSuffixes: ['焦心', '餘燼', '黑焰', '灼印', '硫血', '焚誓', '灰脈'],
    factionNouns: ['餘燼誓團', '焦火宗派', '灰脈領', '焚星盟', '黑焰堡'],
  },
  hollowforged: {
    id: 'hollowforged',
    name: '不眠鑄骸',
    epithet: '誓言石骸',
    description: '遠古誓言驅動的活體石鎧骸骨，永不自然衰老且免疫流血劇毒；但無法靠普通乾糧療傷（須藉神壇或淨化藥劑修補），且天生背負深淵腐化底數。',
    lifespan: null, // Ageless!
    startingAgeRange: [120, 310],
    statMod: { might: 2, agility: -1, arcana: 2, charm: -2 },
    hpMod: 6,
    staminaMod: 0,
    naturalArmor: 2,
    visionRadius: 2,
    corruptionResist: 0.15,
    scarResist: 0.35,
    immuneBleedPoison: true,
    needsArcaneRepair: true,
    initialCorruption: 22,
    orderFactionBias: -14,
    xpMultiplier: 0.95,
    lootBonus: 1.0,
    rationSaveChance: 1.0, // Does not eat rations while traveling!
    accentColor: '#76b5d6',
    namePrefixes: ['碑衛', '零號', '刻銘', '骸鐘', '玄石', '空殼', '古誓', '灰雕'],
    nameSuffixes: ['守墓者', '殘響', '斷碑', '鑄魂', '無眠', '裂紋', '遺骸'],
    factionNouns: ['石骸守望', '不眠議會', '古誓遺軍', '碑文教團', '空殼要塞'],
  },
};

export const RACE_LIST: RaceDefinition[] = Object.values(RACES);

export const CLASSES: Record<ClassId, ClassDefinition> = {
  vanguard: {
    id: 'vanguard',
    name: '鐵衛騎士',
    epithet: '鐵誓壁壘',
    description: '正面迎擊巨獸與戰團的重裝前鋒，擅長以防禦消耗強敵並保護隨從。',
    statMod: { might: 3, agility: 0, arcana: 0, charm: 1 },
    hpBonus: 12,
    staminaBonus: 2,
    passiveName: '鋼鐵意志',
    passiveDescription: '採取防禦架勢時額外回復 2 點耐力，且遭受永久傷疤的機率減半。',
    art: {
      id: 'unyielding_bulwark',
      name: '不屈壁壘',
      description: '本回合進入絕對架勢（承傷減半＋護盾+8），並對攻擊者反震造成武勇×2 傷害。',
      staminaCost: 3,
      cooldown: 3,
      tag: 'physical',
    },
    preferredWeapon: 'sword',
    startingGold: 45,
  },
  ranger: {
    id: 'ranger',
    name: '荒野遊俠',
    epithet: '邊境獵手',
    description: '熟悉荒野與巨獸弱點的追蹤者，能在遠方洞悉獵物並與隨從合擊。',
    statMod: { might: 1, agility: 3, arcana: 0, charm: 0 },
    hpBonus: 4,
    staminaBonus: 3,
    passiveName: '荒野識途',
    passiveDescription: '行軍有機率節省乾糧，對地貌野獸與遠古巨獸造成 +25% 額外傷害。',
    art: {
      id: 'hunters_mark',
      name: '獵手標記',
      description: '鎖定敵方弱點（施加 3 回合易傷 +35% 受傷）並立即造成一次高命中穿刺傷害。',
      staminaCost: 2,
      cooldown: 3,
      tag: 'physical',
    },
    preferredWeapon: 'bow',
    startingGold: 40,
  },
  delver: {
    id: 'delver',
    name: '遺跡掘墓人',
    epithet: '影行盜秘者',
    description: '專精多層古遺跡深潛、拆解陷阱與刀口舔血的尋寶專家。',
    statMod: { might: 0, agility: 3, arcana: 1, charm: 0 },
    hpBonus: 2,
    staminaBonus: 3,
    passiveName: '老練掘墓',
    passiveDescription: '地城機關檢定 +2、發現隱藏金幣與古董機率大增，撤退檢定 +2。',
    art: {
      id: 'shadow_veil',
      name: '陰影煙幕',
      description: '割傷敵人造成流血，同時令本回合完全閃避一次攻擊（並提升撤退成功率）。',
      staminaCost: 2,
      cooldown: 3,
      tag: 'poison',
    },
    preferredWeapon: 'dagger',
    startingGold: 50,
  },
  arcanist: {
    id: 'arcanist',
    name: '秘法學者',
    epithet: '禁典術士',
    description: '解讀遠古碑文與駕馭禁忌星骸秘法的學者，代價是離深淵腐化僅一線之隔。',
    statMod: { might: 0, agility: 0, arcana: 3, charm: 1 },
    hpBonus: 0,
    staminaBonus: 2,
    passiveName: '奧秘共鳴',
    passiveDescription: '解讀碑文額外獲得經驗與情報；施放秘法禁咒威力 +25% 且腐化代價降低 30%。',
    art: {
      id: 'starfall_collapse',
      name: '星骸坍縮',
      description: '引動虛空星骸轟擊目標，造成高額無視護甲秘法傷害（自身 +6 深淵腐化）。',
      staminaCost: 3,
      cooldown: 3,
      corruptionCost: 6,
      tag: 'arcane',
    },
    preferredWeapon: 'staff',
    startingGold: 45,
  },
  templar: {
    id: 'templar',
    name: '聖殿苦行僧',
    epithet: '神諭祭司',
    description: '行走荒野宣揚創世神祇意志的苦行者，能淨化腐化、治癒創傷並驅逐不死古魂。',
    statMod: { might: 1, agility: 0, arcana: 2, charm: 1 },
    hpBonus: 6,
    staminaBonus: 2,
    passiveName: '神恩庇佑',
    passiveDescription: '神壇獻祭獲得雙倍神祇寵愛；紮營休整時額外淨化 6 點深淵腐化。',
    art: {
      id: 'sacred_benediction',
      name: '聖火祝禱',
      description: '以神火灼燒敵人（對不死與深淵目標雙倍傷害），同時治療自身與隨從並止血解毒。',
      staminaCost: 3,
      cooldown: 3,
      tag: 'holy',
    },
    preferredWeapon: 'axe',
    startingGold: 40,
  },
  sellsword: {
    id: 'sellsword',
    name: '傭兵隊長',
    epithet: '鐵血領兵者',
    description: '深諳戰火與人心價碼的戰場指揮官，善於率領具名隨從合擊並操弄勢力局勢。',
    statMod: { might: 2, agility: 0, arcana: 0, charm: 2 },
    hpBonus: 8,
    staminaBonus: 2,
    passiveName: '鐵血號令',
    passiveDescription: '招募隨從費用打 7 折、隨從初始忠誠 +15 且戰鬥協攻傷害提升 30%。',
    art: {
      id: 'coordinating_charge',
      name: '合擊衝鋒',
      description: '發起雷霆號令：自己與所有存活隨從立即發動一次猛攻並回復 5 點生命與 5 點忠誠！',
      staminaCost: 3,
      cooldown: 3,
      tag: 'sunder',
    },
    preferredWeapon: 'axe',
    startingGold: 65,
  },
};

export const CLASS_LIST: ClassDefinition[] = Object.values(CLASSES);

export function isHeroFrail(age: number, lifespan: number | null): boolean {
  if (lifespan === null) return false;
  return age >= Math.floor(lifespan * 0.78);
}

export function getHeroAgeStage(age: number, lifespan: number | null): string {
  if (lifespan === null) return '不朽鑄骸';
  const ratio = age / lifespan;
  if (ratio < 0.45) return '壯年';
  if (ratio < 0.78) return '熟年';
  if (ratio < 0.95) return '遲暮（體力漸衰）';
  return '風燭殘年（大限將至）';
}
