import {
  coordKey,
  hexDistance,
  hexKey,
  hexLine,
  hexSpiral,
  regionCoordsOf,
} from './hexMath';
import {
  createEmptyScrolls,
  createEmptyTradeGoods,
  createInitialConsumables,
  createStarterArmor,
  createStarterWeapon,
} from './items';
import { generateMythos } from './mythology';
import { simulatePreHistory } from './prehistory';
import { CLASSES, RACES } from './racesAndClasses';
import { clearRegionCache, getBaseBiome, getRegionChunk, SITE_TYPE_LABELS } from './regions';
import { createRng, type Rng } from './rng';
import { generateLocalZone } from './zoneGen';
import type {
  ClassId,
  Companion,
  Hero,
  HexCoord,
  PersonalVow,
  RaceId,
  ResolvedHexTile,
  SiteDefinition,
  SpellId,
  WeaponFamily,
  WorldState,
} from './types';

export interface CreateWorldOptions {
  seed: string;
  preHistoryYears?: number;
  heroName?: string;
  race: RaceId;
  classId: ClassId;
  weaponFamily: WeaponFamily;
}

export function getHexTile(world: WorldState, q: number, r: number): ResolvedHexTile {
  const key = hexKey(q, r);
  const { rx, ry } = regionCoordsOf(q, r);
  const region = getRegionChunk(world, rx, ry);
  const base = getBaseBiome(world.seed, q, r);
  const mutation = world.mutations[key];

  // The founding roads and sites belong to (0, 0), but extend west and north
  // into the three other chunks touching the origin. Keep the physical region
  // for frontier tier and terrain, with historical changes taking precedence.
  const crossesOrigin = (rx === -1 && (ry === -1 || ry === 0)) || (rx === 0 && ry === -1);
  const core = crossesOrigin ? getRegionChunk(world, 0, 0) : undefined;
  const here = (s: SiteDefinition) => s.hex.q === q && s.hex.r === r;
  const site = mutation?.siteOverride ?? core?.sites.find(here) ?? region.sites.find(here);
  const siteState = site ? world.siteStates[site.id] : undefined;

  // Faction influence: captured site > site faction > nearest living faction within territory radius
  let controllingFactionId =
    siteState?.capturedByFactionId ?? site?.factionId ?? region.controllingFactionId;

  if (!controllingFactionId) {
    let bestDist = 7;
    for (const f of world.factions) {
      if (f.isExtinct) continue;
      const d = hexDistance({ q, r }, f.capitalHex);
      const radius = Math.max(3, Math.floor(f.power / 15));
      if (d <= radius && d < bestDist) {
        bestDist = d;
        controllingFactionId = f.id;
      }
    }
  }

  const activeWar = world.wars.find(
    (w) =>
      w.status === 'active' &&
      ((w.frontHex.q === q && w.frontHex.r === r) ||
        (w.targetHex.q === q && w.targetHex.r === r)),
  );

  const activeThreat = world.threats.find(
    (t) => t.status === 'active' && t.hex.q === q && t.hex.r === r,
  );

  return {
    q,
    r,
    key,
    biome: mutation?.biomeOverride ?? base.biome,
    elevation: base.elevation,
    moisture: base.moisture,
    anomaly: base.anomaly,
    frontierTier: Math.max(region.frontierTier, Math.floor(hexDistance({ q: 0, r: 0 }, { q, r }) / 5)),
    regionKey: region.regionKey,
    regionName: region.name,
    isRoad: region.roadKeys.includes(key) || Boolean(core?.roadKeys.includes(key)),
    controllingFactionId,
    site,
    siteState,
    mutation,
    activeWar,
    activeThreat,
  };
}

export function generateHeroName(rng: Rng, race: RaceId): string {
  const def = RACES[race];
  return `${rng.pick(def.namePrefixes)}・${rng.pick(def.nameSuffixes)}`;
}

export function buildPersonalVow(
  rng: Rng,
  world: Pick<WorldState, 'mythos' | 'mutations' | 'artifacts' | 'ancestors' | 'threats'>,
): PersonalVow {
  // Prefer reclaiming an ancestor tomb if one exists!
  const ancestorTomb = Object.values(world.mutations).find(
    (m) => m.siteOverride?.type === 'ancestor_tomb',
  );
  if (ancestorTomb?.siteOverride && rng.chance(0.5)) {
    return {
      id: `vow_${rng.int(1000, 9999)}`,
      title: `追尋先祖遺骨：${ancestorTomb.siteOverride.name}`,
      description: `前往 (${ancestorTomb.siteOverride.hex.q}, ${ancestorTomb.siteOverride.hex.r}) 朝聖前代英雄古墓並奪回遺物。`,
      kind: 'reclaim_ancestor',
      targetHex: ancestorTomb.siteOverride.hex,
      targetId: ancestorTomb.siteOverride.id,
      targetName: ancestorTomb.siteOverride.name,
      completed: false,
    };
  }

  // Otherwise seek a lost creation artifact in a dungeon!
  const artifactSite = Object.values(world.mutations).find(
    (m) => m.siteOverride?.artifactId,
  );
  if (artifactSite?.siteOverride?.artifactId && rng.chance(0.65)) {
    const art = world.artifacts[artifactSite.siteOverride.artifactId];
    return {
      id: `vow_${rng.int(1000, 9999)}`,
      title: `尋回創世聖物【${art?.name ?? '古神神兵'}】`,
      description: `深入位於 (${artifactSite.siteOverride.hex.q}, ${artifactSite.siteOverride.hex.r}) 的「${artifactSite.siteOverride.name}」最深層，將失落百年的聖物重見天日。`,
      kind: 'recover_artifact',
      targetHex: artifactSite.siteOverride.hex,
      targetId: art?.id,
      targetName: art?.name ?? artifactSite.siteOverride.name,
      completed: false,
    };
  }

  // Otherwise hunt a roaming Forgotten Beast / Titan!
  const livingTitan = world.mythos.titans.find((t) => t.status !== 'slain');
  if (livingTitan) {
    return {
      id: `vow_${rng.int(1000, 9999)}`,
      title: `討伐遺忘巨獸「${livingTitan.name}」`,
      description: `探明這頭${livingTitan.material}${livingTitan.form}的致命弱點，前往 (${livingTitan.hex.q}, ${livingTitan.hex.r}) 終結牠的災厄！`,
      kind: 'slay_beast',
      targetHex: livingTitan.hex,
      targetId: livingTitan.id,
      targetName: livingTitan.name,
      completed: false,
    };
  }

  const activeThreat = world.threats.find((t) => t.status === 'active');
  return {
    id: `vow_${rng.int(1000, 9999)}`,
    title: activeThreat ? `平息危機：${activeThreat.name}` : '踏足未知邊境・鑄造世代傳奇',
    description: activeThreat
      ? `前往 (${activeThreat.hex.q}, ${activeThreat.hex.r}) 阻止「${activeThreat.nemesisName}」的陰謀。`
      : '深入遠方未探索的邊境板塊，征服深層地下城並立下傳奇。',
    kind: 'resolve_crisis',
    targetHex: activeThreat?.hex ?? { q: 8, r: 0 },
    targetId: activeThreat?.id,
    targetName: activeThreat?.name ?? '未知邊疆',
    completed: false,
  };
}

export function createHero(
  rng: Rng,
  opts: {
    name: string;
    generation: number;
    race: RaceId;
    classId: ClassId;
    weaponFamily: WeaponFamily;
    year: number;
    startHex: HexCoord;
    originNote: string;
    vow: PersonalVow;
    bonusGold?: number;
    honor?: number;
    dread?: number;
    inheritedItem?: Hero['weapon'];
  },
): Hero {
  const raceDef = RACES[opts.race];
  const classDef = CLASSES[opts.classId];

  const stats = {
    might: Math.max(1, 3 + raceDef.statMod.might + classDef.statMod.might),
    agility: Math.max(1, 3 + raceDef.statMod.agility + classDef.statMod.agility),
    arcana: Math.max(1, 3 + raceDef.statMod.arcana + classDef.statMod.arcana),
    charm: Math.max(1, 3 + raceDef.statMod.charm + classDef.statMod.charm),
  };

  const maxHp = Math.max(24, 34 + raceDef.hpMod + classDef.hpBonus + stats.might * 2);
  const maxStamina = Math.max(6, 8 + raceDef.staminaMod + classDef.staminaBonus);
  const age = rng.int(raceDef.startingAgeRange[0], raceDef.startingAgeRange[1]);

  const starterWeapon =
    opts.inheritedItem?.slot === 'weapon'
      ? opts.inheritedItem
      : createStarterWeapon(opts.weaponFamily, opts.name, opts.year);
  const starterArmor =
    opts.inheritedItem?.slot === 'armor'
      ? opts.inheritedItem
      : createStarterArmor(opts.classId, opts.year);

  const knownSpells: SpellId[] =
    opts.classId === 'arcanist'
      ? ['rift_bolt', 'astral_sight']
      : opts.classId === 'templar'
        ? ['bone_ward']
        : [];

  return {
    id: `hero_gen${opts.generation}_${rng.int(1000, 9999)}`,
    name: opts.name,
    generation: opts.generation,
    race: opts.race,
    classId: opts.classId,
    originNote: opts.originNote,
    age,
    lifespan: raceDef.lifespan,
    hex: { ...opts.startHex },
    level: 1,
    xp: 0,
    hp: maxHp,
    maxHp,
    stamina: maxStamina,
    maxStamina,
    corruption: raceDef.initialCorruption,
    gold: classDef.startingGold + (opts.bonusGold ?? 0),
    stats,
    weapon: starterWeapon,
    armor: starterArmor,
    talisman: opts.inheritedItem?.slot === 'talisman' ? opts.inheritedItem : null,
    inventory: [],
    consumables: createInitialConsumables(),
    scrolls: createEmptyScrolls(),
    tradeGoods: createEmptyTradeGoods(),
    knownSpells,
    scars: [],
    reputation: {
      renown: opts.generation > 1 ? 8 : 0,
      honor: opts.honor ?? 0,
      dread: opts.dread ?? 0,
      titles: [],
      deityDevotion: {},
    },
    personalVow: opts.vow,
    companions: [],
    kills: 0,
    dungeonsCleared: 0,
    deeds: [],
    status: 'active',
  };
}

export function generateCompanion(
  rng: Rng,
  preferredRace?: RaceId,
  factionId?: string,
  tier = 1,
  classDiscount = false,
): Companion {
  const race: RaceId = preferredRace ?? rng.pick(Object.keys(RACES) as RaceId[]);
  const raceDef = RACES[race];
  const roles: Array<{ role: Companion['role']; label: string; hp: number; atk: number; def: number }> = [
    { role: 'guard', label: '盾甲護衛', hp: 30, atk: 5, def: 4 },
    { role: 'scout', label: '荒野斥候', hp: 22, atk: 7, def: 2 },
    { role: 'herbalist', label: '戰地草藥醫', hp: 24, atk: 4, def: 2 },
    { role: 'arcanist', label: '流亡秘術師', hp: 20, atk: 8, def: 1 },
    { role: 'sellsword', label: '老練傭兵', hp: 28, atk: 7, def: 3 },
  ];
  const r = rng.pick(roles);
  const traits = ['鐵血忠義', '嗜金如命', '見風轉舵', '復仇執念', '沉默寡言', '嗜酒好戰'];
  const name = generateHeroName(rng, race);
  const rawCost = 35 + tier * 12 + rng.int(0, 12);
  const hireCost = classDiscount ? Math.round(rawCost * 0.7) : rawCost;

  return {
    id: `comp_${rng.int(10000, 99999)}`,
    name,
    race,
    role: r.role,
    roleLabel: r.label,
    factionId,
    trait: rng.pick(traits),
    hp: r.hp + tier * 4 + Math.max(0, raceDef.hpMod),
    maxHp: r.hp + tier * 4 + Math.max(0, raceDef.hpMod),
    attack: r.atk + tier,
    defense: r.def + raceDef.naturalArmor,
    loyalty: rng.int(58, 76),
    hireCost,
    upkeepPaidDay: 0,
    scars: [],
    historyNote: `出身於${raceDef.name}聚落的${r.label}，為尋生路與名聲而成為冒險隨從。`,
    alive: true,
    tactic: r.role === 'guard' ? 'guard' : r.role === 'herbalist' ? 'support' : 'assist',
  };
}

export function revealAround(
  discovered: Record<string, boolean>,
  center: HexCoord,
  radius: number,
): Record<string, boolean> {
  const next = { ...discovered };
  for (const h of hexSpiral(center, radius)) {
    next[coordKey(h)] = true;
  }
  return next;
}

/**
 * Charts the grand civilized continent on Turn 1 (or upgrades old tiny saves):
 * - Reveals an expansive continental heartland (base radius 8 + race visionRadius, so Kenku still sees strictly further!)
 * - Reveals all Founding Kingdom capitals and the ancient imperial highways connecting them!
 */
export function chartKnownContinent(
  discovered: Record<string, boolean>,
  center: HexCoord,
  visionRadius: number,
  factions: WorldState['factions'],
): Record<string, boolean> {
  let next = revealAround(discovered, center, 8 + visionRadius);
  for (const f of factions) {
    next = revealAround(next, f.capitalHex, 2);
    for (const step of hexLine(center, f.capitalHex)) {
      next[coordKey(step)] = true;
      next[coordKey({ q: step.q + 1, r: step.r })] = true;
      next[coordKey({ q: step.q, r: step.r + 1 })] = true;
    }
  }
  return next;
}

function openingDungeon(world: WorldState, origin: HexCoord, type: 'rift_cavern' | 'abandoned_mine'): HexCoord {
  if (!world.mutations[coordKey(origin)]) return origin;

  // Preserve historical sites. Place the displaced dungeon on the nearest
  // vacant square of the opening chart, keeping it in reach of new characters.
  const nearby = hexSpiral(origin, 6)
    .sort((a, b) => hexDistance(a, origin) - hexDistance(b, origin));
  const hex = nearby.find((h) => {
    const key = coordKey(h);
    return world.discovered[key] && !world.mutations[key] && !getHexTile(world, h.q, h.r).site;
  })!;
  const key = coordKey(hex);
  world.mutations[key] = {
    hexKey: key,
    chronicleIds: [],
    siteOverride: {
      id: `opening_${type}`, name: SITE_TYPE_LABELS[type].name, type, hex,
      regionKey: regionCoordsOf(hex.q, hex.r).key, frontierTier: 1, maxDepth: 2,
      loreSummary: type === 'abandoned_mine' ? '封坑多年的秘銀礦道，地底仍傳出敲擊聲。' : '教團在裂隙深處聚集星核。',
    },
  };
  return hex;
}

export function createNewWorld(opts: CreateWorldOptions): WorldState {
  clearRegionCache();
  const cleanSeed = opts.seed.trim() || `CHRONICLE-${Date.now().toString(36).toUpperCase()}`;
  const preYears = opts.preHistoryYears ?? 200;
  const rng = createRng(`${cleanSeed}::init`);

  const { mythos, creationArtifacts } = generateMythos(cleanSeed);
  const pre = simulatePreHistory(cleanSeed, mythos, creationArtifacts, preYears);

  // Initial threats derived from live history (1 Titan threat + 1 Cult/Warlord threat)
  const firstTitan = mythos.titans[0];
  const rivalFaction = pre.factions.find((f) => !f.isExtinct && f.id !== 'faction_0') ?? pre.factions[0];
  const threats: WorldState['threats'] = [
    {
      id: 'threat_init_1',
      name: `巨獸甦醒：${firstTitan.name}`,
      archetype: 'forgotten_beast',
      nemesisName: firstTitan.name,
      beastId: firstTitan.id,
      hex: firstTitan.hex,
      clock: 2,
      maxClock: 8,
      severity: 4,
      status: 'active',
      description: `遺忘巨獸「${firstTitan.name}」正從邊疆巢穴蠢蠢欲動，若進度鐘滿格將焚毀鄰近聚落！`,
    },
    {
      id: 'threat_init_2',
      name: `深淵教團儀式：裂隙低語`,
      archetype: 'rift_cult',
      nemesisName: `${rng.pick(RACES[rivalFaction.primaryRace].namePrefixes)}・裂隙大祭司`,
      factionId: rivalFaction.id,
      hex: { q: -4, r: 2 },
      clock: 1,
      maxClock: 7,
      severity: 3,
      status: 'active',
      description: `狂熱教派正於裂隙洞窟聚集星核，試圖撕開通往異界的永恆裂口。`,
    },
  ];

  // Apply race faction bias
  const raceDef = RACES[opts.race];
  for (const f of pre.factions) {
    if (f.primaryRace === opts.race) {
      f.playerReputation = 15;
    } else if (f.ethos === 'zealot' || f.ethos === 'expansionist') {
      f.playerReputation = raceDef.orderFactionBias;
    }
  }

  const startHex: HexCoord = { q: 0, r: 0 };
  const heroName = opts.heroName?.trim() || generateHeroName(rng, opts.race);

  const partialForVow = {
    mythos,
    mutations: pre.mutations,
    artifacts: pre.artifacts,
    ancestors: [] as Hero[],
    threats,
  };
  const vow = buildPersonalVow(rng, partialForVow);

  const hero = createHero(rng, {
    name: heroName,
    generation: 1,
    race: opts.race,
    classId: opts.classId,
    weaponFamily: opts.weaponFamily,
    year: pre.finalYear,
    startHex,
    originNote: `紀元 ${pre.finalYear} 年踏上旅途的第 1 世代${raceDef.name}${CLASSES[opts.classId].name}。`,
    vow,
  });

  // Initial Bestiary entries for known Mythic Titans (weakness STILL UNKNOWN until discovered!)
  const bestiary: WorldState['bestiary'] = {};
  for (const t of mythos.titans) {
    bestiary[t.id] = {
      id: t.id,
      name: `${t.name}（${t.epithet}）`,
      tier: 4,
      category: 'forgotten_beast',
      description: `${t.material}構成的${t.form}。${t.abilityName}：${t.abilityDesc}`,
      weakness: t.weakness,
      weaknessKnown: false,
      encounters: 0,
      kills: 0,
      heroesSlain: [...t.victims],
      firstSeenYear: pre.finalYear,
      signatureIntent: t.abilityName,
    };
  }

  // Mark initial vow hex if known
  const markedHexes: Record<string, string> = {};
  if (vow.targetHex) {
    markedHexes[coordKey(vow.targetHex)] = `命願：${vow.targetName}`;
  }

  const discovered = chartKnownContinent({}, startHex, raceDef.visionRadius, pre.factions);

  const era: WorldState['era'] = {
    number: pre.eraNumber,
    name: pre.eraName,
    startedYear: Math.max(1, Math.floor(preYears * 0.55)),
    modifierLabel: '紀元平衡（探索與勢力爭霸並進）',
    magicPowerMod: 1.0,
    corruptionMod: 1.0,
    warFrequencyMod: 1.0,
    lootMod: 1.0,
  };

  const capSiteName = pre.mutations['0,0']?.siteOverride?.name ?? '初始要塞';

  const world: WorldState = {
    version: 2,
    seed: cleanSeed,
    preHistoryYears: preYears,
    worldMode: 'adventuring',
    viewMode: 'local',
    localZone: null,
    clearedZoneActorIds: {},
    usedZonePropIds: {},
    year: pre.finalYear,
    dayOfYear: 1,
    hourOfDay: 8,
    totalDaysElapsed: 0,
    era,
    eraTension: 15,
    mythos,
    hero,
    ancestors: [],
    factions: pre.factions,
    wars: [],
    threats,
    quests: [],
    artifacts: pre.artifacts,
    worldFacts: pre.worldFacts,
    playerKnowledge: {},
    markedHexes,
    notableNpcs: {},
    bestiary,
    siteStates: {},
    mutations: pre.mutations,
    discovered,
    chronicle: [
      ...pre.chronicle,
      {
        id: `chron_hero_1_start`,
        year: pre.finalYear,
        eraName: era.name,
        generation: 1,
        category: 'hero',
        title: `第 1 世代啟程：${hero.name}`,
        summary: `${raceDef.name}${CLASSES[opts.classId].name}「${hero.name}」自「${capSiteName}」踏入已歷經 ${preYears} 年神話與戰火的「${mythos.worldName}」，立下命願：${vow.title}。`,
        hex: startHex,
        heroId: hero.id,
      },
    ],
    logs: [
      {
        id: 'log_init_1',
        year: pre.finalYear,
        day: 1,
        headline: `踏入${mythos.worldName}・紀元 ${pre.finalYear} 年`,
        text: `歷經 ${preYears} 年的王朝興衰與巨獸肆虐，${raceDef.name}${CLASSES[opts.classId].name}「${hero.name}」站在「${capSiteName}」的城門下。你可以在城裡打聽消息、接取懸賞、招募隨從，或展開大世界地圖，沿古道走入荒野。`,
        tone: 'legacy',
        source: 'offline',
      },
    ],
    legacyVaultGold: 0,
    activeCombat: null,
    activeDelve: null,
    activeEncounter: null,
    activeNpcId: null,
    succession: null,
    preHistoryHighlights: pre.highlights,
  };

  // Initial Quests (from Town Bounty / War / Delve)
  const cult = threats.find((t) => t.archetype === 'rift_cult')!;
  const rift = openingDungeon(world, cult.hex, 'rift_cavern');
  const mine = openingDungeon(world, { q: -2, r: 1 }, 'abandoned_mine');
  cult.hex = { ...rift };
  world.quests = [
    {
      id: 'quest_init_rift',
      title: '清剿裂隙洞窟教團',
      description: `前往 (${rift.q}, ${rift.r}) 摧毀深淵裂隙窟中的邪教祭司，延緩世界危機進度鐘。`,
      kind: 'purge_rift',
      factionId: pre.factions[0]?.id,
      targetHex: rift,
      targetName: '深淵裂隙窟',
      rewardGold: 75,
      rewardRenown: 18,
      completed: false,
      issuedYear: pre.finalYear,
    },
    {
      id: 'quest_init_mine',
      title: '探查廢棄深坑礦道',
      description: `深入 (${mine.q}, ${mine.r}) 的廢棄礦坑，取回失落的秘銀礦石並清除盤踞的地精與怪物。`,
      kind: 'delve_relic',
      factionId: pre.factions[0]?.id,
      targetHex: mine,
      targetName: '廢棄礦坑',
      rewardGold: 55,
      rewardRenown: 12,
      completed: false,
      issuedYear: pre.finalYear,
    },
  ];

  // Start immediately inside the walkable Capital Citadel interior!
  world.localZone = generateLocalZone(world, startHex, 0);

  return world;
}

export interface OverworldTargetInfo {
  hex: HexCoord;
  name: string;
  subtitle: string;
  category: 'settlement' | 'dungeon' | 'wonder' | 'vow' | 'frontier';
  distance: number;
  visited: boolean;
}

/**
 * Lists nearby discovered sites, wonders, kingdoms, dungeons, and marked rumors
 * sorted by distance so mobile players can pick any destination in 1 tap!
 */
export function listNearbyOverworldLandmarks(
  world: WorldState,
  radius = 14,
): OverworldTargetInfo[] {
  const heroHex = world.hero.hex;
  const results: OverworldTargetInfo[] = [];
  const seen = new Set<string>();

  for (let dr = -radius; dr <= radius; dr++) {
    for (let dq = -radius; dq <= radius; dq++) {
      if (dq === 0 && dr === 0) continue;
      const dist = Math.abs(dq) + Math.abs(dr);
      if (dist > radius) continue;
      const q = heroHex.q + dq;
      const r = heroHex.r + dr;
      const key = `${q},${r}`;
      if (!world.discovered[key] && !world.markedHexes[key]) continue;

      const tile = getHexTile(world, q, r);
      if (tile.site && !seen.has(key)) {
        seen.add(key);
        const state = tile.siteState;
        const visited = Boolean((state?.visitCount ?? 0) > 0 || state?.cleared);
        const cat =
          ['citadel', 'town', 'village', 'outpost'].includes(tile.site.type)
            ? 'settlement'
            : ['catacomb', 'abandoned_mine', 'ruined_keep', 'arcane_spire', 'rift_cavern'].includes(tile.site.type)
              ? 'dungeon'
              : 'wonder';
        results.push({
          hex: { q, r },
          name: tile.site.name,
          subtitle: `${visited ? '已探訪' : '未探索'}・距離 ${dist} 格`,
          category: cat,
          distance: dist,
          visited,
        });
      } else if (world.markedHexes[key] && !seen.has(key)) {
        seen.add(key);
        results.push({
          hex: { q, r },
          name: world.markedHexes[key],
          subtitle: `傳聞標記・距離 ${dist} 格`,
          category: 'vow',
          distance: dist,
          visited: false,
        });
      }
    }
  }

  return results.sort((a, b) => a.distance - b.distance);
}

/**
 * Picks the best next Overworld destination for One-Tap Explore:
 * prefers closest unvisited wonder/dungeon/village, falling back to nearest uncharted frontier edge!
 */
export function findNextOverworldTarget(world: WorldState): OverworldTargetInfo {
  const landmarks = listNearbyOverworldLandmarks(world, 16);
  const unvisited = landmarks.find((l) => !l.visited);
  if (unvisited) return unvisited;

  // Otherwise pick the nearest uncharted frontier tile right outside discovered borders!
  const heroHex = world.hero.hex;
  for (let rad = 1; rad <= 18; rad++) {
    for (let dr = -rad; dr <= rad; dr++) {
      for (let dq = -rad; dq <= rad; dq++) {
        if (Math.abs(dq) + Math.abs(dr) !== rad) continue;
        const q = heroHex.q + dq;
        const r = heroHex.r + dr;
        if (!world.discovered[`${q},${r}`]) {
          return {
            hex: { q, r },
            name: '未知邊疆地帶',
            subtitle: `開拓新大陸・距離 ${rad} 格`,
            category: 'frontier',
            distance: rad,
            visited: false,
          };
        }
      }
    }
  }
  return {
    hex: { q: heroHex.q + 3, r: heroHex.r },
    name: '東方遠征前線',
    subtitle: '向未知世界前進',
    category: 'frontier',
    distance: 3,
    visited: false,
  };
}
