import { generateProceduralItem } from './items';
import { RACES } from './racesAndClasses';
import type { Rng } from './rng';
import type {
  BestiaryEntry,
  BiomeType,
  DamageTag,
  EnemyInstance,
  EnemyIntent,
  Faction,
  ForgottenBeastBlueprint,
  Hero,
  SiteType,
  TradeGoodId,
  WorldState,
  WorldThreat,
} from './types';

interface MonsterTemplate {
  id: string;
  name: string;
  tier: 1 | 2 | 3;
  category: BestiaryEntry['category'];
  description: string;
  hp: number;
  armor: number;
  attack: number;
  weakness?: DamageTag;
  signatureIntent: EnemyIntent['type'];
  tradeGood?: TradeGoodId;
}

const BIOME_MONSTERS: Record<BiomeType, MonsterTemplate[]> = {
  verdant_wilds: [
    {
      id: 'bio_dire_wolf',
      name: '荒原灰牙巨狼',
      tier: 1,
      category: 'biome',
      description: '成群結隊伏擊古道商旅的巨型荒野獵食者，咬合能扯開動脈。',
      hp: 20,
      armor: 1,
      attack: 7,
      weakness: 'fire',
      signatureIntent: 'bleed_rend',
    },
    {
      id: 'bio_road_brigand',
      name: '斷誓荒野劫匪',
      tier: 1,
      category: 'biome',
      description: '從戰亂逃亡的武裝流寇，熟練地對疲憊旅人下手。',
      hp: 24,
      armor: 2,
      attack: 7,
      weakness: 'poison',
      signatureIntent: 'heavy_strike',
    },
  ],
  ancient_forest: [
    {
      id: 'bio_thorn_stalker',
      name: '古林棘影獵獸',
      tier: 1,
      category: 'biome',
      description: '披覆毒刺藤蔓的林間巨貓，擅長從霧影撲殺並注入神經毒。',
      hp: 26,
      armor: 1,
      attack: 9,
      weakness: 'fire',
      signatureIntent: 'poison_spit',
      tradeGood: 'rare_spice',
    },
    {
      id: 'bio_forest_ogre',
      name: '苔皮林間食人魔',
      tier: 1,
      category: 'biome',
      description: '扛著巨木的重型食人魔，一棒足以砸斷防禦者的盾牌與臂骨。',
      hp: 34,
      armor: 2,
      attack: 10,
      weakness: 'fire',
      signatureIntent: 'armor_break',
    },
  ],
  highland_crags: [
    {
      id: 'bio_crag_gargoyle',
      name: '玄石岩嶺石像鬼',
      tier: 1,
      category: 'biome',
      description: '偽裝成高嶺石柱的活體岩魔，甲殼堅硬，須用重擊敲裂。',
      hp: 30,
      armor: 5,
      attack: 8,
      weakness: 'sunder',
      signatureIntent: 'guard_counter',
      tradeGood: 'mithril_ore',
    },
  ],
  mist_marsh: [
    {
      id: 'bio_mire_drowner',
      name: '腐泥沉沼水鬼',
      tier: 1,
      category: 'biome',
      description: '在毒沼裡腐爛而不死的水棲邪祟，尖爪滿佈致命腐毒。',
      hp: 26,
      armor: 1,
      attack: 9,
      weakness: 'holy',
      signatureIntent: 'poison_spit',
      tradeGood: 'rare_spice',
    },
    {
      id: 'bio_bog_wyrm',
      name: '毒腺沼澤巨蜥',
      tier: 1,
      category: 'biome',
      description: '厚鱗覆體的遠古沼蜥，能噴吐融化皮甲的腐蝕酸液。',
      hp: 32,
      armor: 3,
      attack: 9,
      weakness: 'sunder',
      signatureIntent: 'armor_break',
      tradeGood: 'beast_scales',
    },
  ],
  ashen_waste: [
    {
      id: 'bio_ash_hyena',
      name: '灰燼啃骨鬣狗',
      tier: 1,
      category: 'biome',
      description: '徘徊於古戰場與焦土間的灼熱魔犬，口吐餘火與撕裂傷。',
      hp: 27,
      armor: 2,
      attack: 10,
      weakness: 'sunder',
      signatureIntent: 'bleed_rend',
    },
    {
      id: 'bio_cinder_knight',
      name: '焦骨無頭殘騎',
      tier: 2,
      category: 'biome',
      description: '死於遠古焦土之戰的焚甲騎士，仍機械般地斬殺一切活物。',
      hp: 36,
      armor: 4,
      attack: 11,
      weakness: 'holy',
      signatureIntent: 'heavy_strike',
      tradeGood: 'ancient_relic',
    },
  ],
  crystal_rift: [
    {
      id: 'bio_crystal_scorpion',
      name: '裂谷晶甲巨蠍',
      tier: 2,
      category: 'biome',
      description: '吸收裂隙星核長成的結晶魔蠍，尾針會同時注入毒液與腐化。',
      hp: 36,
      armor: 5,
      attack: 11,
      weakness: 'sunder',
      signatureIntent: 'poison_spit',
      tradeGood: 'arcane_core',
    },
  ],
  megastructure_ruins: [
    {
      id: 'bio_clockwork_warden',
      name: '遠古青銅發條衛士',
      tier: 2,
      category: 'biome',
      description: '前代失落文明遺留的無情守衛，沉重鐵臂能直接震碎骨甲。',
      hp: 40,
      armor: 6,
      attack: 11,
      weakness: 'arcane',
      signatureIntent: 'armor_break',
      tradeGood: 'mithril_ore',
    },
  ],
  star_sea: [
    {
      id: 'bio_void_wraith',
      name: '虛空星噬遊魂',
      tier: 2,
      category: 'biome',
      description: '自星骸海裂縫飄出的無形吞噬者，直擊理智與深淵腐化。',
      hp: 38,
      armor: 3,
      attack: 13,
      weakness: 'holy',
      signatureIntent: 'abyssal_curse',
      tradeGood: 'arcane_core',
    },
  ],
};

const DUNGEON_GUARDIANS: Record<string, MonsterTemplate[]> = {
  catacomb: [
    {
      id: 'dun_bone_guard',
      name: '古王朝骸骨近衛',
      tier: 2,
      category: 'dungeon',
      description: '手執斷戟守衛先王陵墓的不死禁軍，招式嚴謹而致命。',
      hp: 34,
      armor: 4,
      attack: 10,
      weakness: 'holy',
      signatureIntent: 'heavy_strike',
      tradeGood: 'ancient_relic',
    },
    {
      id: 'dun_plague_ghoul',
      name: '瘟疫掘墓食屍妖',
      tier: 2,
      category: 'dungeon',
      description: '啃食古墓屍骸為生的畸形怪物，爪傷會引發流血與劇毒。',
      hp: 28,
      armor: 1,
      attack: 11,
      weakness: 'fire',
      signatureIntent: 'bleed_rend',
    },
  ],
  abandoned_mine: [
    {
      id: 'dun_goblin_sapper',
      name: '暗坑地精爆破掠奪者',
      tier: 2,
      category: 'dungeon',
      description: '佔據廢棄礦道的狂熱地精，隨手投擲毒煙與碎石炸彈。',
      hp: 26,
      armor: 2,
      attack: 11,
      weakness: 'fire',
      signatureIntent: 'poison_spit',
      tradeGood: 'mithril_ore',
    },
    {
      id: 'dun_deep_burrower',
      name: '深層鐵顎掘地蟲',
      tier: 2,
      category: 'dungeon',
      description: '咬碎玄鐵礦脈的地下巨蟲，硬殼極難用普通劍刃刺穿。',
      hp: 38,
      armor: 5,
      attack: 10,
      weakness: 'sunder',
      signatureIntent: 'armor_break',
      tradeGood: 'beast_scales',
    },
  ],
  ruined_keep: [
    {
      id: 'dun_mimic_chest',
      name: '擬態古寶箱怪',
      tier: 2,
      category: 'dungeon',
      description: '偽裝成失落王朝金箱的貪婪擬態獸，張開滿口利齒咬斷探險者的手。',
      hp: 32,
      armor: 3,
      attack: 12,
      weakness: 'fire',
      signatureIntent: 'bleed_rend',
      tradeGood: 'ancient_relic',
    },
    {
      id: 'dun_fallen_marshal',
      name: '陷落古都怨靈統帥',
      tier: 2,
      category: 'dungeon',
      description: '至死仍誓死守衛已滅亡王國的不死將軍，揮舞染血古劍。',
      hp: 42,
      armor: 4,
      attack: 12,
      weakness: 'holy',
      signatureIntent: 'heavy_strike',
      tradeGood: 'ancient_relic',
    },
  ],
  arcane_spire: [
    {
      id: 'dun_faceless_scribe',
      name: '無面禁典書記官',
      tier: 2,
      category: 'dungeon',
      description: '在高塔內永恆抄寫禁忌星文的秘法畸變體，唸誦令人瘋狂的咒語。',
      hp: 34,
      armor: 2,
      attack: 12,
      weakness: 'arcane',
      signatureIntent: 'abyssal_curse',
      tradeGood: 'arcane_core',
    },
  ],
  rift_cavern: [
    {
      id: 'dun_rift_zealot',
      name: '深淵裂隙血祭司',
      tier: 2,
      category: 'dungeon',
      description: '以自身血肉獻祭給異界裂縫的狂信徒，施展腐化黑焰。',
      hp: 36,
      armor: 2,
      attack: 13,
      weakness: 'holy',
      signatureIntent: 'abyssal_curse',
      tradeGood: 'arcane_core',
    },
  ],
};

export function rollEnemyIntent(enemy: Pick<EnemyInstance, 'attack' | 'tier' | 'category'>, rng: Rng, preferred?: EnemyIntent['type']): EnemyIntent {
  const pool: EnemyIntent['type'][] =
    enemy.tier >= 4
      ? ['fire_breath', 'armor_break', 'abyssal_curse', 'heavy_strike', 'bleed_rend']
      : enemy.tier >= 2
        ? ['heavy_strike', 'bleed_rend', 'poison_spit', 'armor_break', 'abyssal_curse', 'guard_counter']
        : ['heavy_strike', 'bleed_rend', 'poison_spit', 'guard_counter'];

  const type = preferred && rng.chance(0.45) ? preferred : rng.pick(pool);
  const atk = enemy.attack;

  switch (type) {
    case 'heavy_strike':
      return {
        type,
        label: '蓄力重劈',
        damage: Math.round(atk * 1.3),
        description: '凝聚全力劈出致命一擊，未格擋將承受重創並可能留下傷疤。',
      };
    case 'bleed_rend':
      return {
        type,
        label: '撕裂割脈',
        damage: Math.round(atk * 0.95),
        description: '攻擊要害並造成持續流血！',
      };
    case 'poison_spit':
      return {
        type,
        label: '劇毒噴濺',
        damage: Math.round(atk * 0.85),
        description: '噴灑腐蝕毒液，施加劇毒狀態。',
      };
    case 'armor_break':
      return {
        type,
        label: '碎甲衝撞',
        damage: Math.round(atk * 1.15),
        description: '穿透一半護甲的猛烈重擊！',
      };
    case 'abyssal_curse':
      return {
        type,
        label: '深淵低語',
        damage: Math.round(atk * 0.9),
        description: '無視護甲的秘法心智侵蝕，並令目標 +8 深淵腐化！',
      };
    case 'fire_breath':
      return {
        type,
        label: '焚燼災息',
        damage: Math.round(atk * 1.4),
        description: '巨獸噴吐焚城烈焰，造成大範圍灼燒與重傷！',
      };
    case 'guard_counter':
    default:
      return {
        type: 'guard_counter',
        label: '固守反刺',
        damage: Math.round(atk * 0.7),
        description: '舉起防禦姿態減傷並伺機反擊。',
      };
  }
}

export function registerBestiaryEntry(
  world: WorldState,
  enemy: EnemyInstance,
  description: string,
): void {
  const existing = world.bestiary[enemy.bestiaryId];
  if (existing) {
    existing.encounters += 1;
    return;
  }
  world.bestiary[enemy.bestiaryId] = {
    id: enemy.bestiaryId,
    name: enemy.title ? `${enemy.name}（${enemy.title}）` : enemy.name,
    tier: enemy.tier,
    category: enemy.category,
    description,
    weakness: enemy.weakness,
    weaknessKnown: enemy.tier === 1, // Tier 1 common beasts have obvious weaknesses; Bosses/Titans must be learned!
    encounters: 1,
    kills: 0,
    heroesSlain: [],
    firstSeenYear: world.year,
    signatureIntent: enemy.intent.label,
  };
}

export function revealBestiaryWeakness(world: WorldState, bestiaryId: string): boolean {
  const entry = world.bestiary[bestiaryId];
  if (!entry) return false;
  if (entry.weaknessKnown) return false;
  entry.weaknessKnown = true;
  return true;
}

export function spawnBiomeEnemy(
  world: WorldState,
  biome: BiomeType,
  frontierTier: number,
  rng: Rng,
  faction?: Faction,
): { enemy: EnemyInstance; description: string } {
  // 28% chance to encounter a live Faction Armed Patrol in controlled regions!
  if (faction && !faction.isExtinct && rng.chance(0.28)) {
    const race = RACES[faction.primaryRace];
    const scale = 1 + frontierTier * 0.18 + Math.min(0.6, (world.hero.level - 1) * 0.08);
    const maxHp = Math.round((25 + race.hpMod * 0.5) * scale);
    const atk = Math.round((8 + Math.max(0, race.statMod.might)) * scale);
    const armor = Math.max(1, 2 + race.naturalArmor + Math.floor(frontierTier / 2));
    const unitTitles: Record<string, string> = {
      dwarf: '鐵誓重甲兵',
      elf: '林冠影弓手',
      goblin: '暗坑劫掠手',
      lizardfolk: '鱗爪毒槍衛',
      kenku: '拾骨鴉人祭司',
      ashborn: '餘火焚刃兵',
      hollowforged: '不眠石鎧衛兵',
      human: '邊境長戟傭兵',
    };
    const name = `${faction.name}・${unitTitles[faction.primaryRace] ?? '武裝巡邏兵'}`;
    const bestiaryId = `fac_unit_${faction.primaryRace}`;
    const base: EnemyInstance = {
      id: `en_${rng.int(10000, 99999)}`,
      bestiaryId,
      name,
      tier: 1,
      category: 'faction',
      race: faction.primaryRace,
      hp: maxHp,
      maxHp,
      armor,
      baseArmor: armor,
      attack: atk,
      weakness: faction.primaryRace === 'dwarf' || faction.primaryRace === 'hollowforged' ? 'sunder' : 'poison',
      intent: rollEnemyIntent({ attack: atk, tier: 1, category: 'faction' }, rng),
      bleeding: 0,
      poisoned: 0,
      burning: 0,
      vulnerableTurns: 0,
      guarding: false,
      lootGold: Math.round((14 + frontierTier * 6) * world.era.lootMod),
      lootItem: rng.chance(0.22) ? generateProceduralItem(rng, frontierTier, world.year, faction.name) : undefined,
      lootTradeGood: rng.chance(0.25) ? 'war_provisions' : undefined,
    };
    return {
      enemy: base,
      description: `隸屬於${race.name}勢力「${faction.name}」的正規武裝巡邏兵，對外來者毫不留情。`,
    };
  }

  const list = BIOME_MONSTERS[biome] ?? BIOME_MONSTERS.verdant_wilds;
  const tpl = rng.pick(list);
  const scale = 1 + frontierTier * 0.2 + Math.min(0.55, (world.hero.level - 1) * 0.08);
  const maxHp = Math.round(tpl.hp * scale);
  const atk = Math.round(tpl.attack * scale);
  const armor = tpl.armor + Math.floor(frontierTier / 2);

  const enemy: EnemyInstance = {
    id: `en_${rng.int(10000, 99999)}`,
    bestiaryId: tpl.id,
    name: tpl.name,
    tier: tpl.tier,
    category: tpl.category,
    hp: maxHp,
    maxHp,
    armor,
    baseArmor: armor,
    attack: atk,
    weakness: tpl.weakness,
    intent: rollEnemyIntent({ attack: atk, tier: tpl.tier, category: tpl.category }, rng, tpl.signatureIntent),
    bleeding: 0,
    poisoned: 0,
    burning: 0,
    vulnerableTurns: 0,
    guarding: false,
    lootGold: Math.round((12 + tpl.tier * 8 + frontierTier * 5) * world.era.lootMod),
    lootItem: rng.chance(0.18) ? generateProceduralItem(rng, frontierTier, world.year, '荒野戰利品') : undefined,
    lootTradeGood: tpl.tradeGood && rng.chance(0.35) ? tpl.tradeGood : undefined,
  };
  return { enemy, description: tpl.description };
}

export function spawnDungeonGuardian(
  world: WorldState,
  siteType: SiteType,
  depth: number,
  frontierTier: number,
  rng: Rng,
  isBoss = false,
): { enemy: EnemyInstance; description: string } {
  const pool = DUNGEON_GUARDIANS[siteType] ?? DUNGEON_GUARDIANS.catacomb;
  const tpl = rng.pick(pool);
  const scale = 1 + depth * 0.22 + frontierTier * 0.16 + (isBoss ? 0.45 : 0);
  const maxHp = Math.round(tpl.hp * scale);
  const atk = Math.round(tpl.attack * (1 + depth * 0.14 + (isBoss ? 0.2 : 0)));
  const armor = tpl.armor + Math.floor(depth / 2) + (isBoss ? 1 : 0);

  const enemy: EnemyInstance = {
    id: `dun_en_${rng.int(10000, 99999)}`,
    bestiaryId: isBoss ? `${tpl.id}_boss` : tpl.id,
    name: isBoss ? `深層霸主・${tpl.name}` : tpl.name,
    tier: isBoss ? 3 : 2,
    category: isBoss ? 'nemesis' : 'dungeon',
    hp: maxHp,
    maxHp,
    armor,
    baseArmor: armor,
    attack: atk,
    weakness: tpl.weakness,
    intent: rollEnemyIntent({ attack: atk, tier: isBoss ? 3 : 2, category: 'dungeon' }, rng, tpl.signatureIntent),
    bleeding: 0,
    poisoned: 0,
    burning: 0,
    vulnerableTurns: 0,
    guarding: false,
    lootGold: Math.round((20 + depth * 14 + (isBoss ? 35 : 0)) * world.era.lootMod),
    lootItem:
      isBoss || rng.chance(0.32)
        ? generateProceduralItem(rng, frontierTier + depth, world.year, '遠古地城遺藏')
        : undefined,
    lootTradeGood: tpl.tradeGood ?? (isBoss ? 'ancient_relic' : undefined),
    isNemesis: isBoss,
  };
  return { enemy, description: tpl.description };
}

export function spawnForgottenBeastEnemy(
  world: WorldState,
  beast: ForgottenBeastBlueprint,
  rng: Rng,
): { enemy: EnemyInstance; description: string } {
  // Terrifyingly lethal Tier 4 Titan! Without exploiting its weakness or bringing companions/firebombs/artifacts, death is likely!
  const maxHp = 78 + beast.powerTier * 16;
  const atk = 15 + beast.powerTier * 2;
  const armor = 4 + Math.floor(beast.powerTier / 2);

  const enemy: EnemyInstance = {
    id: `titan_en_${beast.id}`,
    bestiaryId: beast.id,
    name: beast.name,
    title: beast.epithet,
    tier: 4,
    category: 'forgotten_beast',
    hp: maxHp,
    maxHp,
    armor,
    baseArmor: armor,
    attack: atk,
    weakness: beast.weakness,
    beastId: beast.id,
    intent: rollEnemyIntent({ attack: atk, tier: 4, category: 'forgotten_beast' }, rng, 'fire_breath'),
    bleeding: 0,
    poisoned: 0,
    burning: 0,
    vulnerableTurns: 0,
    guarding: false,
    lootGold: Math.round((130 + beast.powerTier * 25) * world.era.lootMod),
    lootItem: generateProceduralItem(rng, beast.powerTier + 1, world.year, `巨獸「${beast.name}」遺骸`),
    lootTradeGood: 'beast_scales',
    isNemesis: true,
  };
  return {
    enemy,
    description: `${beast.material}構成的${beast.form}。${beast.abilityName}：${beast.abilityDesc}`,
  };
}

export function spawnCorruptedHeroEnemy(
  world: WorldState,
  fallenHero: Hero,
  rng: Rng,
): { enemy: EnemyInstance; description: string } {
  // A previous generation hero who hit 100 Corruption comes back as a Tier 3 Boss wielding their actual past weapon!
  const maxHp = Math.max(64, fallenHero.maxHp + 24);
  const atk = 12 + fallenHero.weapon.attackBonus + Math.floor(fallenHero.stats.might / 2);
  const armor = 3 + fallenHero.armor.defenseBonus;
  const bestiaryId = `fallen_hero_${fallenHero.id}`;
  const enemy: EnemyInstance = {
    id: `en_corrupted_${fallenHero.id}`,
    bestiaryId,
    name: `墮落先祖・${fallenHero.name}`,
    title: `第 ${fallenHero.generation} 世代失心魔頭`,
    tier: 3,
    category: 'fallen_hero',
    race: fallenHero.race,
    hp: maxHp,
    maxHp,
    armor,
    baseArmor: armor,
    attack: atk,
    weakness: 'holy',
    fallenHeroId: fallenHero.id,
    intent: rollEnemyIntent({ attack: atk, tier: 3, category: 'fallen_hero' }, rng, 'abyssal_curse'),
    bleeding: 0,
    poisoned: 0,
    burning: 0,
    vulnerableTurns: 0,
    guarding: false,
    lootGold: 110,
    lootItem: fallenHero.weapon,
    lootTradeGood: 'arcane_core',
    isNemesis: true,
  };
  return {
    enemy,
    description: `曾是第 ${fallenHero.generation} 世代的${RACES[fallenHero.race].name}冒險者「${fallenHero.name}」，因深淵腐化吞噬心智，仍緊握【${fallenHero.weapon.name}】徘徊於此。`,
  };
}

export function spawnThreatNemesisEnemy(
  world: WorldState,
  threat: WorldThreat,
  rng: Rng,
): { enemy: EnemyInstance; description: string } {
  if (threat.beastId) {
    const beast = world.mythos.titans.find((t) => t.id === threat.beastId);
    if (beast) {
      const res = spawnForgottenBeastEnemy(world, beast, rng);
      res.enemy.threatId = threat.id;
      return res;
    }
  }
  const maxHp = 48 + threat.severity * 10;
  const atk = 11 + threat.severity * 2;
  const armor = 3 + Math.floor(threat.severity / 2);
  const weakness: DamageTag = threat.archetype === 'rift_cult' ? 'holy' : 'sunder';
  const bestiaryId = `nemesis_${threat.id}`;
  const enemy: EnemyInstance = {
    id: `en_${threat.id}`,
    bestiaryId,
    name: threat.nemesisName,
    title: threat.name,
    tier: 3,
    category: 'nemesis',
    hp: maxHp,
    maxHp,
    armor,
    baseArmor: armor,
    attack: atk,
    weakness,
    threatId: threat.id,
    intent: rollEnemyIntent({ attack: atk, tier: 3, category: 'nemesis' }, rng, 'abyssal_curse'),
    bleeding: 0,
    poisoned: 0,
    burning: 0,
    vulnerableTurns: 0,
    guarding: false,
    lootGold: Math.round((75 + threat.severity * 18) * world.era.lootMod),
    lootItem: generateProceduralItem(rng, threat.severity, world.year, threat.nemesisName),
    lootTradeGood: threat.archetype === 'rift_cult' ? 'arcane_core' : 'ancient_relic',
    isNemesis: true,
  };
  return { enemy, description: threat.description };
}

interface SquadMinionSpec {
  idSuffix: string;
  name: string;
  roleLabel: string;
  row: 'front' | 'back';
  hpRatio: number;
  atkRatio: number;
  armorMod: number;
  weakness: DamageTag;
  sig: EnemyIntent['type'];
  category: BestiaryEntry['category'];
}

const SQUAD_ROSTER: Record<string, SquadMinionSpec[]> = {
  war: [
    { idSuffix: 'shield', name: '戰團重盾兵', roleLabel: '前排重盾', row: 'front', hpRatio: 0.72, atkRatio: 0.65, armorMod: 1, weakness: 'sunder', sig: 'guard_counter', category: 'faction' },
    { idSuffix: 'archer', name: '戰團長弓弩手', roleLabel: '後排狙擊', row: 'back', hpRatio: 0.55, atkRatio: 0.75, armorMod: -1, weakness: 'fire', sig: 'bleed_rend', category: 'faction' },
    { idSuffix: 'sapper', name: '軍陣縱火投彈手', roleLabel: '後排火攻', row: 'back', hpRatio: 0.52, atkRatio: 0.72, armorMod: -1, weakness: 'poison', sig: 'armor_break', category: 'faction' },
  ],
  delve: [
    { idSuffix: 'bone_bow', name: '地城骸骨射手', roleLabel: '後排狙擊', row: 'back', hpRatio: 0.55, atkRatio: 0.72, armorMod: -1, weakness: 'holy', sig: 'bleed_rend', category: 'dungeon' },
    { idSuffix: 'crypt_hex', name: '陵墓咒術師', roleLabel: '後排秘咒', row: 'back', hpRatio: 0.52, atkRatio: 0.75, armorMod: -1, weakness: 'holy', sig: 'abyssal_curse', category: 'dungeon' },
    { idSuffix: 'ghoul', name: '掘墓食屍撲獵者', roleLabel: '前排突襲', row: 'front', hpRatio: 0.65, atkRatio: 0.68, armorMod: -1, weakness: 'fire', sig: 'poison_spit', category: 'dungeon' },
  ],
  wilderness: [
    { idSuffix: 'flanker', name: '側翼伏擊狩獵者', roleLabel: '前排突襲', row: 'front', hpRatio: 0.62, atkRatio: 0.66, armorMod: -1, weakness: 'fire', sig: 'bleed_rend', category: 'biome' },
    { idSuffix: 'skirmisher', name: '荒野毒鏢游擊手', roleLabel: '後排游擊', row: 'back', hpRatio: 0.52, atkRatio: 0.7, armorMod: -1, weakness: 'poison', sig: 'poison_spit', category: 'biome' },
    { idSuffix: 'stalker', name: '裂脊嗥叫魔犬', roleLabel: '前排群狼', row: 'front', hpRatio: 0.58, atkRatio: 0.68, armorMod: -1, weakness: 'sunder', sig: 'heavy_strike', category: 'biome' },
  ],
  nemesis: [
    { idSuffix: 'zealot', name: '狂信親衛鐵甲兵', roleLabel: '前排護衛', row: 'front', hpRatio: 0.55, atkRatio: 0.62, armorMod: 0, weakness: 'sunder', sig: 'guard_counter', category: 'dungeon' },
    { idSuffix: 'acolyte', name: '裂隙詠咒侍僧', roleLabel: '後排秘咒', row: 'back', hpRatio: 0.45, atkRatio: 0.68, armorMod: -1, weakness: 'holy', sig: 'abyssal_curse', category: 'dungeon' },
  ],
  titan: [
    { idSuffix: 'spawn_a', name: '深淵畸變幼體', roleLabel: '後排寄生', row: 'back', hpRatio: 0.28, atkRatio: 0.45, armorMod: -2, weakness: 'fire', sig: 'poison_spit', category: 'biome' },
    { idSuffix: 'spawn_b', name: '星骸碎屑游魂', roleLabel: '後排侵蝕', row: 'back', hpRatio: 0.25, atkRatio: 0.45, armorMod: -2, weakness: 'holy', sig: 'abyssal_curse', category: 'biome' },
  ],
};

/**
 * Generates 1 to 2 tactical squad allies (Frontline + Backline formations) to fight alongside
 * the primary enemy so combat becomes a dynamic multi-unit squad clash instead of 1v1!
 */
export function spawnSquadAllies(
  world: WorldState,
  primary: EnemyInstance,
  source: 'wilderness' | 'delve' | 'war' | 'titan' | 'nemesis' | 'ambush',
  rng: Rng,
): EnemyInstance[] {
  primary.row = primary.row ?? 'front';
  primary.roleLabel =
    primary.roleLabel ??
    (primary.tier === 4
      ? '遺忘巨獸'
      : primary.isNemesis
        ? '戰陣首領'
        : source === 'war'
          ? '先鋒隊長'
          : '前排主力');

  const key = source === 'ambush' ? 'wilderness' : source;
  const pool = SQUAD_ROSTER[key] ?? SQUAD_ROSTER.wilderness;
  const count = source === 'war' || source === 'nemesis' ? 2 : source === 'titan' ? 1 : rng.int(1, 2);

  // Tune individual enemy attack slightly when fighting as a multi-unit pack so 1v3 feels tense & fair!
  if (count >= 1 && primary.tier < 4) {
    primary.attack = Math.max(5, Math.round(primary.attack * 0.85));
    primary.intent = rollEnemyIntent(
      { attack: primary.attack, tier: primary.tier, category: primary.category },
      rng,
    );
  }

  const chosen = rng.shuffle(pool).slice(0, count);
  return chosen.map((spec, idx) => {
    const maxHp = Math.max(12, Math.round(primary.maxHp * spec.hpRatio));
    const atk = Math.max(4, Math.round(primary.attack * spec.atkRatio));
    const armor = Math.max(0, primary.baseArmor + spec.armorMod);
    const tier = Math.max(1, primary.tier - 1) as 1 | 2 | 3 | 4;
    const minion: EnemyInstance = {
      id: `${primary.id}_ally_${idx}_${spec.idSuffix}`,
      bestiaryId: `squad_${spec.idSuffix}`,
      name: spec.name,
      tier,
      category: spec.category,
      row: spec.row,
      roleLabel: spec.roleLabel,
      hp: maxHp,
      maxHp,
      armor,
      baseArmor: armor,
      attack: atk,
      weakness: spec.weakness,
      intent: rollEnemyIntent({ attack: atk, tier, category: spec.category }, rng, spec.sig),
      bleeding: 0,
      poisoned: 0,
      burning: 0,
      vulnerableTurns: 0,
      guarding: false,
      lootGold: Math.round((8 + tier * 6) * world.era.lootMod),
    };
    registerBestiaryEntry(
      world,
      minion,
      `常與強敵結陣作戰的${spec.roleLabel}單位，善用陣形掩護與協同攻擊。`,
    );
    return minion;
  });
}
