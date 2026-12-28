import type { Rng } from './rng';
import type {
  ConsumableId,
  DamageTag,
  Item,
  ScrollId,
  TradeGoodId,
  WeaponFamily,
  WeaponSkill,
} from './types';

export const WEAPON_FAMILY_LABELS: Record<WeaponFamily, { name: string; style: string }> = {
  sword: { name: '長劍系', style: '均衡攻防・格擋反擊' },
  axe: { name: '重斧・戰錘系', style: '破甲重劈・戰吼威懾' },
  bow: { name: '弓弩系', style: '穿刺點殺・狙擊流血' },
  dagger: { name: '匕首・毒刃系', style: '割脈流血・影襲高暴' },
  staff: { name: '秘法法杖系', style: '秘火轟擊・禁咒護盾' },
};

export const WEAPON_SKILLS: Record<WeaponFamily, WeaponSkill[]> = {
  sword: [
    {
      id: 'sword_slash',
      name: '俐落斬擊',
      description: '穩定而精準的揮砍，不消耗耐力並回復 1 點耐力。',
      staminaCost: 0,
      damageMultiplier: 1.0,
      tag: 'physical',
    },
    {
      id: 'sword_parry',
      name: '劍勢格擋反擊',
      description: '舉劍格架（本回合減傷 55%）並於敵人攻來時順勢反斬！',
      staminaCost: 2,
      damageMultiplier: 0.95,
      tag: 'physical',
      effect: 'parry_riposte',
    },
    {
      id: 'sword_flurry',
      name: '連環劍舞',
      description: '疾斬鎖定目標並順勢橫掃另一名敵人（橫掃×2），對破甲目標效果極佳。',
      staminaCost: 3,
      damageMultiplier: 1.45,
      tag: 'physical',
      targetScope: 'cleave',
      effect: 'multi_strike',
    },
  ],
  axe: [
    {
      id: 'axe_cleave',
      name: '沉重揮劈',
      description: '勢大力沉的砍擊，基礎傷害高且回復 1 點耐力。',
      staminaCost: 0,
      damageMultiplier: 1.12,
      tag: 'physical',
    },
    {
      id: 'axe_sunder',
      name: '碎甲重擊',
      description: '狠狠砸裂敵方甲殼，永久削弱敵人 3 點護甲（破甲系巨獸弱點剋星！）。',
      staminaCost: 2,
      damageMultiplier: 1.3,
      tag: 'sunder',
      effect: 'sunder_armor',
    },
    {
      id: 'axe_roar',
      name: '裂地威懾',
      description: '震撼全場的範圍重劈（全體 AoE），重創所有敵軍並施加 2 回合易傷！',
      staminaCost: 3,
      damageMultiplier: 1.25,
      tag: 'sunder',
      targetScope: 'all',
      effect: 'intimidate',
    },
  ],
  bow: [
    {
      id: 'bow_shot',
      name: '穿刺箭矢',
      description: '遠距直射（貫穿後排不減傷），無視部分護甲並回復 1 點耐力。',
      staminaCost: 0,
      damageMultiplier: 1.0,
      tag: 'physical',
      targetScope: 'ranged',
    },
    {
      id: 'bow_snipe',
      name: '弱點狙擊',
      description: '無視前排掩護直取後排要害，造成高額傷害並引發 3 回合流血。',
      staminaCost: 2,
      damageMultiplier: 1.4,
      tag: 'physical',
      targetScope: 'ranged',
      effect: 'bleed',
    },
    {
      id: 'bow_skirmish',
      name: '雙箭齊射',
      description: '高速連射兩名敵人（橫掃×2）同時拉距獲得高閃避！',
      staminaCost: 3,
      damageMultiplier: 1.15,
      tag: 'physical',
      targetScope: 'cleave',
      effect: 'evade_shot',
    },
  ],
  dagger: [
    {
      id: 'dagger_stab',
      name: '疾風速刺',
      description: '迅捷穿刺縫隙，無視 1 點護甲並回復 1 點耐力。',
      staminaCost: 0,
      damageMultiplier: 0.95,
      tag: 'physical',
      targetScope: 'single',
    },
    {
      id: 'dagger_lacerate',
      name: '割脈血刃',
      description: '掠影雙斬（橫掃×2）切開兩名目標動脈，施加持續流血與毒傷！',
      staminaCost: 2,
      damageMultiplier: 1.05,
      tag: 'poison',
      targetScope: 'cleave',
      effect: 'bleed',
    },
    {
      id: 'dagger_backstab',
      name: '影襲背刺',
      description: '繞過前排直襲後排，對流血／中毒／易傷目標造成高達 2.1 倍致命暴擊！',
      staminaCost: 3,
      damageMultiplier: 1.45,
      tag: 'physical',
      targetScope: 'ranged',
      effect: 'backstab',
    },
  ],
  staff: [
    {
      id: 'staff_bolt',
      name: '秘火飛彈',
      description: '遠距秘法光彈（貫穿後排），無視一半護甲並回復 1 點耐力。',
      staminaCost: 0,
      damageMultiplier: 1.0,
      tag: 'fire',
      targetScope: 'ranged',
    },
    {
      id: 'staff_cataclysm',
      name: '禁咒轟擊',
      description: '引爆裂隙轟炸全體敵軍（全體 AoE・無視護甲），自身 +5 深淵腐化！',
      staminaCost: 2,
      corruptionCost: 5,
      damageMultiplier: 1.4,
      tag: 'arcane',
      targetScope: 'all',
    },
    {
      id: 'staff_ward',
      name: '靈能星盾',
      description: '織出星光護盾（+12 盾）並向全體敵軍釋放秘法震波（全體 AoE）！',
      staminaCost: 2,
      corruptionCost: 2,
      damageMultiplier: 0.72,
      tag: 'arcane',
      targetScope: 'all',
      effect: 'arcane_shield',
    },
  ],
};

export interface ConsumableInfo {
  id: ConsumableId;
  name: string;
  description: string;
  basePrice: number;
  combatUsable: boolean;
  exploreUsable: boolean;
}

export const CONSUMABLES: Record<ConsumableId, ConsumableInfo> = {
  rations: {
    id: 'rations',
    name: '乾糧補給',
    description: '長途行軍與紮營回血必備；斷糧將陷入飢餓損血（不眠鑄骸不消耗）。',
    basePrice: 6,
    combatUsable: false,
    exploreUsable: true,
  },
  torch: {
    id: 'torch',
    name: '松脂火把',
    description: '多層地下城深潛必備；火把熄滅將面臨嚴重檢定懲罰與黑暗伏擊。',
    basePrice: 8,
    combatUsable: false,
    exploreUsable: false,
  },
  bandage: {
    id: 'bandage',
    name: '止血繃帶',
    description: '立即止血、回復 12 點生命，並大幅降低重創留下永久傷疤的風險。',
    basePrice: 14,
    combatUsable: true,
    exploreUsable: true,
  },
  elixir: {
    id: 'elixir',
    name: '淨化藥劑',
    description: '驅散劇毒、降低 14 點深淵腐化，並為不眠鑄骸修補 14 點石骸生命。',
    basePrice: 28,
    combatUsable: true,
    exploreUsable: true,
  },
  firebomb: {
    id: 'firebomb',
    name: '煉金燃燒瓶',
    description: '投擲無視護甲的 16 點烈焰傷害並附加 3 回合灼燒（畏火巨獸剋星！）。',
    basePrice: 22,
    combatUsable: true,
    exploreUsable: false,
  },
  venom: {
    id: 'venom',
    name: '腐毒塗膏',
    description: '將致命毒素抹上武器，整場戰鬥每次攻擊皆附加劇毒持續傷害。',
    basePrice: 20,
    combatUsable: true,
    exploreUsable: false,
  },
  smoke_bomb: {
    id: 'smoke_bomb',
    name: '灰霧煙霧彈',
    description: '面臨遠古泰坦或必死強敵時，保證 100% 立即安全撤離戰場保命！',
    basePrice: 26,
    combatUsable: true,
    exploreUsable: false,
  },
};

export interface ScrollInfo {
  id: ScrollId;
  name: string;
  description: string;
  basePrice: number;
  combatUsable: boolean;
  exploreUsable: boolean;
}

export const SCROLLS: Record<ScrollId, ScrollInfo> = {
  lightning_scroll: {
    id: 'lightning_scroll',
    name: '雷殛碎甲卷軸',
    description: '戰鬥中召喚天雷造成 20 點秘法破甲傷害並擊碎敵方 3 點護甲。',
    basePrice: 42,
    combatUsable: true,
    exploreUsable: false,
  },
  scrying_scroll: {
    id: 'scrying_scroll',
    name: '星圖探視卷軸',
    description: '探索時立即驅散周圍半徑 4 格的戰爭迷霧，揭露隱藏地城與巨獸。',
    basePrice: 36,
    combatUsable: false,
    exploreUsable: true,
  },
  recall_scroll: {
    id: 'recall_scroll',
    name: '歸途空間卷軸',
    description: '探索時瞬間傳送回最近的一座友方活體聚落，絕境保命神器。',
    basePrice: 48,
    combatUsable: false,
    exploreUsable: true,
  },
};

export interface TradeGoodInfo {
  id: TradeGoodId;
  name: string;
  description: string;
  basePrice: number;
  favoredBy: string;
}

export const TRADE_GOODS: Record<TradeGoodId, TradeGoodInfo> = {
  ancient_relic: {
    id: 'ancient_relic',
    name: '古王朝文物',
    description: '從陷落古都與陵墓挖掘出的銘文器物，秘法學者與精靈主城願出高價收購。',
    basePrice: 45,
    favoredBy: '主城城堡・秘法勢力',
  },
  mithril_ore: {
    id: 'mithril_ore',
    name: '深坑秘銀礦',
    description: '稀世鍛造金屬，是主城工坊「鑄造世代傳家寶」的珍貴材料。',
    basePrice: 52,
    favoredBy: '矮人要塞・主城工坊',
  },
  beast_scales: {
    id: 'beast_scales',
    name: '巨獸畸變鱗骨',
    description: '斬殺強敵與遺忘巨獸所得的堅硬甲殼，可高價售出或用於鑄造神兵！',
    basePrice: 75,
    favoredBy: '主城工坊・巨獸獵團',
  },
  rare_spice: {
    id: 'rare_spice',
    name: '異域菌香',
    description: '僅生於沼澤與邊境古林的珍奇香料，貿易城鎮最搶手的跑商貨品。',
    basePrice: 34,
    favoredBy: '貿易城鎮・富庶主城',
  },
  arcane_core: {
    id: 'arcane_core',
    name: '裂隙星核',
    description: '封存著異界能量的晶體核心，可高價賣給法師勢力或用於修補鑄骸。',
    basePrice: 60,
    favoredBy: '秘法勢力・黑市',
  },
  war_provisions: {
    id: 'war_provisions',
    name: '成箱軍糧械具',
    description: '和平村鎮廉價打包的補給箱，運往被圍城的戰區能賣出翻倍暴利！',
    basePrice: 26,
    favoredBy: '圍城戰區・前線要塞',
  },
};

export const DAMAGE_TAG_LABELS: Record<DamageTag, string> = {
  physical: '物理斬刺',
  fire: '烈焰焚燒',
  poison: '劇毒腐蝕',
  holy: '神聖淨火',
  arcane: '虛空秘法',
  sunder: '重錘碎甲',
};

export function createStarterWeapon(
  family: WeaponFamily,
  heroName: string,
  year: number,
): Item {
  const presets: Record<WeaponFamily, { name: string; atk: number; tag: DamageTag }> = {
    sword: { name: '旅人精鋼長劍', atk: 6, tag: 'physical' },
    axe: { name: '邊境鍛鐵重斧', atk: 7, tag: 'sunder' },
    bow: { name: '樺木反曲長弓', atk: 6, tag: 'physical' },
    dagger: { name: '淬鋼雙刃短匕', atk: 5, tag: 'poison' },
    staff: { name: '灰燼符文木杖', atk: 6, tag: 'fire' },
  };
  const p = presets[family];
  return {
    id: `starter_wpn_${family}_${year}`,
    name: p.name,
    slot: 'weapon',
    rarity: 'common',
    weaponFamily: family,
    attackBonus: p.atk,
    defenseBonus: family === 'sword' ? 1 : 0,
    evasionBonus: family === 'dagger' ? 5 : 0,
    damageTag: p.tag,
    value: 30,
    creatorName: '邊境鐵匠',
    createdYear: year,
    provenance: [`紀元 ${year} 年：由 ${heroName} 帶上冒險征途。`],
  };
}

export function createStarterArmor(classId: string, year: number): Item {
  if (classId === 'vanguard' || classId === 'templar') {
    return {
      id: `starter_arm_heavy_${year}`,
      name: '舊式鎖子鐵甲',
      slot: 'armor',
      rarity: 'common',
      armorClass: 'heavy',
      attackBonus: 0,
      defenseBonus: 3,
      evasionBonus: -2,
      value: 35,
      creatorName: '守備軍工坊',
      createdYear: year,
      provenance: [`紀元 ${year} 年：分發給新晉冒險者的二手鐵甲。`],
    };
  }
  if (classId === 'delver' || classId === 'ranger') {
    return {
      id: `starter_arm_light_${year}`,
      name: '荒野鞣革輕甲',
      slot: 'armor',
      rarity: 'common',
      armorClass: 'light',
      attackBonus: 0,
      defenseBonus: 1,
      evasionBonus: 8,
      value: 28,
      creatorName: '邊境獵戶',
      createdYear: year,
      provenance: [`紀元 ${year} 年：以荒野獸皮縫製的輕便行裝。`],
    };
  }
  return {
    id: `starter_arm_med_${year}`,
    name: '紋章旅人布鎧',
    slot: 'armor',
    rarity: 'common',
    armorClass: 'medium',
    attackBonus: 0,
    defenseBonus: 2,
    evasionBonus: 4,
    value: 30,
    creatorName: '行商裁縫',
    createdYear: year,
    provenance: [`紀元 ${year} 年：縫有護身暗襯的旅人戰袍。`],
  };
}

const WEAPON_ADJECTIVES = ['淬火', '古鋼', '黑曜', '銘文', '噬血', '星紋', '秘銀', '焦骨', '寒鐵', '誓約'];
const WEAPON_NOUNS: Record<WeaponFamily, string[]> = {
  sword: ['大劍', '騎士劍', '長刃', '斬首劍'],
  axe: ['戰斧', '碎顱錘', '雙刃巨斧', '裂岩戰錘'],
  bow: ['獵龍長弓', '重型戰弩', '骨製複合弓', '林影短弓'],
  dagger: ['蛇牙匕首', '影行短刃', '割喉利爪', '毒紋刺刃'],
  staff: ['星骸法杖', '裂隙權杖', '禁典秘杖', '焚燼火杖'],
};
const ARMOR_NAMES = {
  light: ['暗影皮甲', '鴉羽輕鎧', '林影獵裝', '鱗皮軟甲'],
  medium: ['精鋼鏈甲', '傭兵胸鎧', '秘紋戰袍', '古銅半身甲'],
  heavy: ['岩心板甲', '玄鐵重鎧', '聖殿壁壘甲', '黑曜重甲'],
};

export function generateProceduralItem(
  rng: Rng,
  tier: number,
  year: number,
  creatorName = '無名古匠',
  forcedSlot?: 'weapon' | 'armor' | 'talisman',
): Item {
  const slot = forcedSlot ?? rng.pick(['weapon', 'weapon', 'armor', 'talisman'] as const);
  const rarityRoll = rng.next() + tier * 0.12;
  const rarity: Item['rarity'] =
    rarityRoll > 1.05 ? 'epic' : rarityRoll > 0.65 ? 'rare' : 'common';
  const rarityScale = rarity === 'epic' ? 3 : rarity === 'rare' ? 2 : 1;
  const id = `item_${year}_${rng.int(10000, 99999)}`;

  if (slot === 'weapon') {
    const family = rng.pick(['sword', 'axe', 'bow', 'dagger', 'staff'] as const);
    const name = `${rng.pick(WEAPON_ADJECTIVES)}${rng.pick(WEAPON_NOUNS[family])}`;
    const atk = 5 + tier * 2 + rarityScale * 2;
    const tag: DamageTag =
      family === 'axe'
        ? 'sunder'
        : family === 'staff'
          ? rng.pick(['fire', 'arcane'])
          : family === 'dagger'
            ? rng.pick(['poison', 'physical'])
            : rng.chance(0.25)
              ? 'holy'
              : 'physical';
    const isCursed = rarity === 'epic' && rng.chance(0.45);
    return {
      id,
      name,
      slot: 'weapon',
      rarity,
      weaponFamily: family,
      attackBonus: atk + (isCursed ? 3 : 0),
      defenseBonus: family === 'sword' ? rarityScale : 0,
      evasionBonus: family === 'dagger' ? 4 + rarityScale * 2 : 0,
      damageTag: tag,
      value: 35 + atk * 8 + rarityScale * 25,
      lifesteal: isCursed ? 3 : 0,
      corruptionPerCombat: isCursed ? 4 : 0,
      specialPower: isCursed ? '嗜血渴望：攻擊回復 3 點生命且傷害 +3' : undefined,
      curseDescription: isCursed ? '深淵代價：每場戰鬥累積 +4 腐化' : undefined,
      creatorName,
      createdYear: year,
      provenance: [`紀元 ${year} 年：由 ${creatorName} 鍛造的${rarity === 'epic' ? '史詩' : rarity === 'rare' ? '精良' : '實戰'}武器。`],
    };
  }

  if (slot === 'armor') {
    const armorClass = rng.pick(['light', 'medium', 'heavy'] as const);
    const name = `${rng.pick(WEAPON_ADJECTIVES)}${rng.pick(ARMOR_NAMES[armorClass])}`;
    const def = (armorClass === 'heavy' ? 4 : armorClass === 'medium' ? 2 : 1) + tier + rarityScale;
    const eva = armorClass === 'light' ? 10 + rarityScale * 3 : armorClass === 'medium' ? 4 + rarityScale : -2;
    return {
      id,
      name,
      slot: 'armor',
      rarity,
      armorClass,
      attackBonus: 0,
      defenseBonus: def,
      evasionBonus: eva,
      value: 32 + def * 12 + rarityScale * 20,
      creatorName,
      createdYear: year,
      provenance: [`紀元 ${year} 年：由 ${creatorName} 鑄製留存至今。`],
    };
  }

  // Talisman
  const talismanNames = ['星紋骨符', '古王印戒', '餘火吊墜', '拾骨哨飾', '青銅神印', '深淵眼石'];
  const statKey = rng.pick(['might', 'agility', 'arcana', 'charm'] as const);
  const statVal = rarityScale;
  return {
    id,
    name: `${rng.pick(WEAPON_ADJECTIVES)}${rng.pick(talismanNames)}`,
    slot: 'talisman',
    rarity,
    attackBonus: rarityScale,
    defenseBonus: rarity === 'epic' ? 2 : 1,
    evasionBonus: 2,
    statBonus: { [statKey]: statVal },
    value: 45 + rarityScale * 35,
    creatorName,
    createdYear: year,
    provenance: [`紀元 ${year} 年：由 ${creatorName} 銘刻的秘傳護符。`],
  };
}

export function appendProvenance(item: Item, note: string): Item {
  return {
    ...item,
    provenance: [...item.provenance, note],
  };
}

export function createInitialConsumables(): Record<ConsumableId, number> {
  return {
    rations: 6,
    torch: 3,
    bandage: 2,
    elixir: 1,
    firebomb: 1,
    venom: 1,
    smoke_bomb: 1,
  };
}

export function createEmptyScrolls(): Record<ScrollId, number> {
  return {
    lightning_scroll: 0,
    scrying_scroll: 1,
    recall_scroll: 0,
  };
}

export function createEmptyTradeGoods(): Record<TradeGoodId, number> {
  return {
    ancient_relic: 0,
    mithril_ore: 0,
    beast_scales: 0,
    rare_spice: 0,
    arcane_core: 0,
    war_provisions: 0,
  };
}
