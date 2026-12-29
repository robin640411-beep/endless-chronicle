import {
  REGION_SIZE,
  coordKey,
  hexDistance,
  hexLine,
  regionFrontierTier,
} from './hexMath';
import { RACES, RACE_LIST } from './racesAndClasses';
import { createRng, fbmNoise2D, hashCoords } from './rng';
import type {
  BiomeType,
  HexCoord,
  RaceId,
  RegionChunk,
  SiteDefinition,
  SiteType,
  WorldState,
} from './types';

export interface BiomeInfo {
  id: BiomeType;
  name: string;
  description: string;
  travelDays: number;
  travelHours: number;
  dangerBase: number;
  fillHex: string;
  accentHex: string;
  pattern: 'plains' | 'forest' | 'crags' | 'marsh' | 'ash' | 'crystal' | 'ruins' | 'stars';
}

export const BIOME_INFO: Record<BiomeType, BiomeInfo> = {
  verdant_wilds: {
    id: 'verdant_wilds',
    name: '青翠邊原',
    description: '微風吹拂的古老牧野與荒徑，商旅與掠奪者並存。',
    travelDays: 1,
    travelHours: 4,
    dangerBase: 1,
    fillHex: '#0b2223',
    accentHex: '#84cc16',
    pattern: 'plains',
  },
  ancient_forest: {
    id: 'ancient_forest',
    name: '古林密冠',
    description: '巨樹遮天蔽日，精靈林冠教團與兇猛野獸藏匿於霧影之中。',
    travelDays: 2,
    travelHours: 6,
    dangerBase: 2,
    fillHex: '#081f1b',
    accentHex: '#a3e635',
    pattern: 'forest',
  },
  highland_crags: {
    id: 'highland_crags',
    name: '岩心高嶺',
    description: '崎嶇嶙峋的玄鐵山脈，遍布矮人古礦坑與石像鬼巢穴。',
    travelDays: 2,
    travelHours: 6,
    dangerBase: 2,
    fillHex: '#181c22',
    accentHex: '#e87a5d',
    pattern: 'crags',
  },
  mist_marsh: {
    id: 'mist_marsh',
    name: '灰霧毒沼',
    description: '終年滲出瘴氣的古沼澤，蜥蜴人古邦與腐泥水鬼的領域。',
    travelDays: 2,
    travelHours: 6,
    dangerBase: 3,
    fillHex: '#092228',
    accentHex: '#2dd4bf',
    pattern: 'marsh',
  },
  ashen_waste: {
    id: 'ashen_waste',
    name: '焦土灰原',
    description: '創世神戰與古王朝焚城留下的死灰荒地，潛伏劫火與亡魂。',
    travelDays: 2,
    travelHours: 6,
    dangerBase: 3,
    fillHex: '#211316',
    accentHex: '#e87a5d',
    pattern: 'ash',
  },
  crystal_rift: {
    id: 'crystal_rift',
    name: '結晶裂谷',
    description: '大地撕裂處長出鳴響的異界晶簇，秘法濃郁卻極易招致腐化。',
    travelDays: 2,
    travelHours: 7,
    dangerBase: 4,
    fillHex: '#19102b',
    accentHex: '#e879f9',
    pattern: 'crystal',
  },
  megastructure_ruins: {
    id: 'megastructure_ruins',
    name: '遠古巨構遺域',
    description: '前代失落文明遺留的青銅巨柱與無盡石階，發條衛士仍在巡邏。',
    travelDays: 2,
    travelHours: 7,
    dangerBase: 4,
    fillHex: '#112228',
    accentHex: '#2dd4bf',
    pattern: 'ruins',
  },
  star_sea: {
    id: 'star_sea',
    name: '虛空星骸海',
    description: '遠離文明圈的破碎邊疆，天穹墜落的星骸扭曲了現實法則。',
    travelDays: 3,
    travelHours: 8,
    dangerBase: 5,
    fillHex: '#0a0f24',
    accentHex: '#38bdf8',
    pattern: 'stars',
  },
};

export const SITE_TYPE_LABELS: Record<SiteType, { name: string; category: 'settlement' | 'dungeon' | 'landmark' }> = {
  citadel: { name: '主城要塞', category: 'settlement' },
  town: { name: '貿易城鎮', category: 'settlement' },
  village: { name: '邊境村莊', category: 'settlement' },
  outpost: { name: '哨站營地', category: 'settlement' },
  catacomb: { name: '古王朝陵墓', category: 'dungeon' },
  abandoned_mine: { name: '廢棄礦坑', category: 'dungeon' },
  ruined_keep: { name: '陷落古堡', category: 'dungeon' },
  arcane_spire: { name: '秘法高塔', category: 'dungeon' },
  rift_cavern: { name: '深淵裂隙窟', category: 'dungeon' },
  shrine: { name: '創世神壇', category: 'landmark' },
  titan_lair: { name: '遺忘巨獸巢穴', category: 'landmark' },
  battlefield: { name: '古戰場遺址', category: 'landmark' },
  ancestor_tomb: { name: '前代英雄古墓', category: 'landmark' },
  hero_monument: { name: '傳奇英雄碑', category: 'landmark' },
  corrupted_citadel: { name: '墮落英雄堡壘', category: 'landmark' },
  ruined_waystation: { name: '廢棄古驛站', category: 'landmark' },
  bandit_camp: { name: '荒野掠奪者營寨', category: 'landmark' },
  oasis_spring: { name: '淨化聖泉綠洲', category: 'landmark' },
  monolith_ring: { name: '古神星文石陣', category: 'landmark' },
  caravan_wreck: { name: '遇襲商隊殘骸', category: 'landmark' },
  beast_den: { name: '魔獸菌絲巢穴', category: 'landmark' },
};

export function getBaseBiome(seed: string, q: number, r: number): {
  biome: BiomeType;
  elevation: number;
  moisture: number;
  anomaly: number;
} {
  // Sweeping continental noise scale so mountain chains, forests & wastes form grand geography!
  const elevation = fbmNoise2D(seed, q, r, 11.5, 11);
  const moisture = fbmNoise2D(seed, q, r, 12.2, 37);
  const dist = hexDistance({ q: 0, r: 0 }, { q, r });
  const rawAnomaly = fbmNoise2D(seed, q, r, 13.0, 91);
  const anomaly = Math.min(1, rawAnomaly * 0.65 + Math.min(0.6, dist / 52));

  let biome: BiomeType;
  if (dist >= 18 && anomaly > 0.72) {
    biome = 'star_sea';
  } else if (dist >= 12 && anomaly > 0.63 && elevation > 0.5) {
    biome = 'megastructure_ruins';
  } else if (dist >= 8 && anomaly > 0.59) {
    biome = 'crystal_rift';
  } else if (elevation > 0.65) {
    biome = 'highland_crags';
  } else if (moisture < 0.35 && elevation > 0.42) {
    biome = 'ashen_waste';
  } else if (moisture > 0.65 && elevation < 0.47) {
    biome = 'mist_marsh';
  } else if (moisture > 0.51) {
    biome = 'ancient_forest';
  } else {
    biome = 'verdant_wilds';
  }

  return { biome, elevation, moisture, anomaly };
}

const REGION_ADJ = ['暮色', '碎鐵', '灰霧', '玄石', '赤沙', '白骨', '星殞', '黑松', '沉沼', '孤嶺', '餘燼', '青銅'];
const REGION_NOUN = ['邊境', '高地', '荒域', '谷地', '古領', '斷崖', '迷林', '原野', '裂域', '焦原'];
const SITE_PREFIX = ['鐵砧', '鴉巢', '黑水', '斷矛', '灰塔', '銅鐘', '哭泣', '霜脊', '餘火', '枯根', '星墜', '沉霧', '赤鱗', '暗坑', '白骨', '古誓'];

const SITE_SUFFIX: Record<SiteType, string[]> = {
  citadel: ['要塞', '古堡', '鐵城', '王座堡'],
  town: ['鎮', '商港', '集市', '石城'],
  village: ['村', '屯', '林落', '小聚落'],
  outpost: ['哨站', '營地', '驛站', '前哨'],
  catacomb: ['地下陵墓', '白骨地窖', '古王冢'],
  abandoned_mine: ['廢棄礦坑', '深坑古礦', '黑鐵礦道'],
  ruined_keep: ['陷落古堡', '斷壁古都', '焦土殘城'],
  arcane_spire: ['秘法高塔', '星文尖塔', '禁典巨構'],
  rift_cavern: ['深淵裂窟', '晶隙洞穴', '虛空地裂'],
  shrine: ['神壇', '古聖殿', '祭石林'],
  titan_lair: ['巨獸巢穴', '災厄深淵'],
  battlefield: ['古戰場', '碎甲原'],
  ancestor_tomb: ['英雄古墓'],
  hero_monument: ['紀念碑'],
  corrupted_citadel: ['墮落黑堡'],
  ruined_waystation: ['古驛殘亭', '廢棄旅驛', '斷鐘茶寮'],
  bandit_camp: ['掠奪者營寨', '黑旗匪窩', '斷誓賊營'],
  oasis_spring: ['淨化聖泉', '微光綠洲', '古癒湧泉'],
  monolith_ring: ['星文巨石陣', '原初碑林', '低語方尖碑'],
  caravan_wreck: ['遇襲商隊殘骸', '翻覆貨車谷', '染血商旅跡'],
  beast_den: ['魔獸巢穴', '菌絲骨洞', '裂顎獸穴'],
};

export function generateSiteName(
  rng: { pick: <T>(arr: readonly T[]) => T },
  type: SiteType,
): string {
  return `${rng.pick(SITE_PREFIX)}${rng.pick(SITE_SUFFIX[type])}`;
}

// LRU cache for lazily streamed infinite 16x16 region chunks
const regionCache = new Map<string, RegionChunk>();
const MAX_CACHED_REGIONS = 96;

export function clearRegionCache(): void {
  regionCache.clear();
}

export function getRegionChunk(world: WorldState, rx: number, ry: number): RegionChunk {
  const regionKey = `${rx},${ry}`;
  const cacheKey = `${world.seed}::${regionKey}`;
  const cached = regionCache.get(cacheKey);
  if (cached) return cached;

  const chunk = buildRegionChunk(world, rx, ry);
  if (regionCache.size >= MAX_CACHED_REGIONS) {
    const firstKey = regionCache.keys().next().value;
    if (firstKey) regionCache.delete(firstKey);
  }
  regionCache.set(cacheKey, chunk);
  return chunk;
}

function buildRegionChunk(world: WorldState, rx: number, ry: number): RegionChunk {
  const regionKey = `${rx},${ry}`;
  const rng = createRng(`${world.seed}::region::${regionKey}`);
  const frontierTier = regionFrontierTier(rx, ry);
  const name =
    rx === 0 && ry === 0
      ? `${world.mythos.worldName}・核心古陸`
      : `${rng.pick(REGION_ADJ)}${rng.pick(REGION_NOUN)}`;

  const livingFactions = world.factions.filter((f) => !f.isExtinct);
  const baseQ = rx * REGION_SIZE;
  const baseR = ry * REGION_SIZE;

  // For the core chunk (0,0), major settlements/ruins/titans come from prehistory mutations,
  // plus we still deterministically add extra satellite villages, mines, and dungeons so the core map is rich!
  if (rx === 0 && ry === 0) {
    const sites: SiteDefinition[] = [];
    const occupied = new Set<string>();
    for (const k of Object.keys(world.mutations)) {
      occupied.add(k);
    }

    const extraSpecs: Array<{ q: number; r: number; type: SiteType }> = [
      { q: 1, r: -1, type: 'village' },
      { q: 2, r: 0, type: 'ruined_waystation' },
      { q: 0, r: 2, type: 'oasis_spring' },
      { q: -2, r: 1, type: 'abandoned_mine' },
      { q: 2, r: 2, type: 'catacomb' },
      { q: -1, r: -3, type: 'outpost' },
      { q: 1, r: 3, type: 'bandit_camp' },
      { q: 3, r: -1, type: 'caravan_wreck' },
      { q: 4, r: -2, type: 'arcane_spire' },
      { q: -4, r: 2, type: 'rift_cavern' },
      { q: 4, r: 3, type: 'town' },
      { q: 3, r: 5, type: 'monolith_ring' },
      { q: -3, r: -2, type: 'ruined_keep' },
      { q: 0, r: 5, type: 'town' },
      { q: 1, r: 7, type: 'beast_den' },
      { q: -5, r: 0, type: 'catacomb' },
      { q: 6, r: 1, type: 'abandoned_mine' },
      { q: 5, r: 2, type: 'caravan_wreck' },
      { q: 3, r: -6, type: 'village' },
      { q: 7, r: -3, type: 'outpost' },
      { q: 6, r: 4, type: 'oasis_spring' },
      { q: 8, r: 2, type: 'bandit_camp' },
      { q: 9, r: 1, type: 'monolith_ring' },
      { q: 11, r: 2, type: 'ruined_keep' },
      { q: 7, r: 9, type: 'village' },
      { q: 9, r: 8, type: 'ruined_waystation' },
      { q: 12, r: 10, type: 'arcane_spire' },
      { q: 2, r: 9, type: 'outpost' },
      { q: 4, r: 10, type: 'beast_den' },
      { q: 10, r: 12, type: 'catacomb' },
      { q: 13, r: 4, type: 'town' },
      { q: 14, r: 7, type: 'bandit_camp' },
      { q: 5, r: 13, type: 'rift_cavern' },
      { q: 11, r: 14, type: 'oasis_spring' },
      { q: 14, r: 12, type: 'monolith_ring' },
    ];

    // Procedurally scatter 14 additional wonders across open squares in core (0,0) so the Overworld feels lush & alive!
    const wonderPool: SiteType[] = [
      'ruined_waystation',
      'bandit_camp',
      'oasis_spring',
      'monolith_ring',
      'caravan_wreck',
      'beast_den',
      'village',
      'battlefield',
    ];
    for (let w = 0; w < 14; w++) {
      const q = rng.int(1, 15);
      const r = rng.int(1, 15);
      extraSpecs.push({ q, r, type: rng.pick(wonderPool) });
    }

    extraSpecs.forEach((spec, i) => {
      const k = coordKey(spec);
      if (occupied.has(k)) return;
      occupied.add(k);
      const nearestFaction = livingFactions[i % Math.max(1, livingFactions.length)];
      const isDungeon = SITE_TYPE_LABELS[spec.type].category === 'dungeon';
      sites.push({
        id: `core_site_${i}_${spec.q}_${spec.r}`,
        name: generateSiteName(rng, spec.type),
        type: spec.type,
        hex: { q: spec.q, r: spec.r },
        regionKey,
        factionId: isDungeon ? undefined : nearestFaction?.id,
        frontierTier: Math.max(1, Math.floor(hexDistance({ q: 0, r: 0 }, spec) / 3)),
        maxDepth: isDungeon ? rng.int(2, 3) : undefined,
        loreSummary: isDungeon
          ? '自遠古神話紀遺留至今的危險地下構造，傳聞深處仍封存著先民遺物與守墓邪祟。'
          : `依附於${nearestFaction?.name ?? '核心古陸'}周邊的活體聚落，沿古道維繫著商旅與情報往來。`,
      });
    });

    // Connect core settlements & capitals with roads
    const roadSet = new Set<string>();
    const capitals = world.factions.map((f) => f.capitalHex);
    for (let i = 0; i < capitals.length; i++) {
      for (const h of hexLine({ q: 0, r: 0 }, capitals[i])) {
        roadSet.add(coordKey(h));
      }
    }
    for (const s of sites) {
      if (SITE_TYPE_LABELS[s.type].category === 'settlement') {
        for (const h of hexLine({ q: 0, r: 0 }, s.hex)) {
          roadSet.add(coordKey(h));
        }
      }
    }

    return {
      regionKey,
      rx,
      ry,
      name,
      frontierTier: 0,
      controllingFactionId: livingFactions[0]?.id,
      primaryRace: livingFactions[0]?.primaryRace ?? 'human',
      microHistory: '創世神話與兩百年遠古王朝爭霸的核心舞台。',
      sites,
      roadKeys: [...roadSet],
    };
  }

  // Outer infinite 16x16 regions: Lazy Regional Micro-History & Site Ecology!
  const isColonial = frontierTier <= 2 && livingFactions.length > 0 && rng.chance(0.55);
  const controllingFaction = isColonial ? rng.pick(livingFactions) : undefined;
  const primaryRace: RaceId = controllingFaction
    ? controllingFaction.primaryRace
    : rng.pick(RACE_LIST).id;
  const raceName = RACES[primaryRace].name;
  const isFallenRegion = frontierTier >= 3 && rng.chance(0.42);

  const microHistory = isFallenRegion
    ? `${name}曾是${raceName}建立的遠征邊境領，但在無名災變與異界侵蝕中崩潰，如今只剩陷落城堡、荒廢村莊與游蕩怪物的骸骨。`
    : controllingFaction
      ? `由${controllingFaction.name}向邊疆拓荒建立的區域領地，沿古道築起城堡、村莊與哨站，同時與深處的遠古地下城對峙。`
      : `不受核心王國管轄的獨立${raceName}邊疆域，地方堡主與各路冒險者、走私客在此共同爭奪古代遺跡的財富。`;

  const sites: SiteDefinition[] = [];
  const used = new Set<string>();
  const pickFreeHex = (minOff: number, maxOff: number): HexCoord => {
    for (let attempt = 0; attempt < 30; attempt++) {
      const q = baseQ + rng.int(minOff, maxOff);
      const r = baseR + rng.int(minOff, maxOff);
      const k = `${q},${r}`;
      if (!used.has(k)) {
        used.add(k);
        return { q, r };
      }
    }
    const fallback = { q: baseQ + 7, r: baseR + 7 };
    used.add(coordKey(fallback));
    return fallback;
  };

  // 1. Core Regional Hub (Citadel, Town, or Ruined Keep if fallen!)
  const hubHex = pickFreeHex(5, 10);
  const hubType: SiteType = isFallenRegion
    ? 'ruined_keep'
    : rng.chance(0.55)
      ? 'citadel'
      : 'town';
  const hubId = `site_${regionKey}_hub`;
  const hubSite: SiteDefinition = {
    id: hubId,
    name: generateSiteName(rng, hubType),
    type: hubType,
    hex: hubHex,
    regionKey,
    factionId: controllingFaction?.id,
    frontierTier,
    maxDepth: hubType === 'ruined_keep' ? Math.min(5, 3 + Math.floor(frontierTier / 2)) : undefined,
    loreSummary: microHistory,
  };
  sites.push(hubSite);

  // 2. Satellite Villages, Towns & Outposts (4-6) linked to the Hub by Roads!
  const roadSet = new Set<string>();
  const satelliteCount = isFallenRegion ? rng.int(2, 3) : rng.int(4, 6);
  for (let i = 0; i < satelliteCount; i++) {
    const sHex = pickFreeHex(1, 14);
    const sType: SiteType =
      i === 0 && !isFallenRegion
        ? 'town'
        : rng.chance(0.55)
          ? 'village'
          : 'outpost';
    const sat: SiteDefinition = {
      id: `site_${regionKey}_sat_${i}`,
      name: generateSiteName(rng, sType),
      type: sType,
      hex: sHex,
      regionKey,
      factionId: controllingFaction?.id,
      frontierTier,
      parentSiteId: hubId,
      loreSummary:
        sType === 'town'
          ? `繁華的${raceName}邊疆市鎮，沿商道匯聚旅人、傭兵與走私商隊。`
          : sType === 'village'
            ? `環繞「${hubSite.name}」而生的${raceName}邊境村莊，村民熟知周邊地下城與荒野秘聞。`
            : `建立於「${name}」古道旁的荒野哨站，為深入邊疆的旅人提供補給與斥候星圖。`,
    };
    sites.push(sat);
    for (const h of hexLine(hubHex, sHex)) {
      roadSet.add(coordKey(h));
    }
  }

  // 3. Dungeons & Major Landmarks (6-8 varied sites matching local biome!)
  const dungeonTypes: SiteType[] = [
    'catacomb',
    'abandoned_mine',
    'ruined_keep',
    'arcane_spire',
    'rift_cavern',
  ];
  const adventureCount = rng.int(6, 8);
  for (let i = 0; i < adventureCount; i++) {
    const aHex = pickFreeHex(1, 14);
    const { biome } = getBaseBiome(world.seed, aHex.q, aHex.r);
    let aType: SiteType;
    if (i === 0) {
      aType = 'shrine';
    } else if (i === 1 && frontierTier >= 2 && rng.chance(0.45)) {
      aType = 'titan_lair';
    } else if (biome === 'highland_crags') {
      aType = rng.chance(0.65) ? 'abandoned_mine' : 'ruined_keep';
    } else if (biome === 'crystal_rift' || biome === 'star_sea') {
      aType = rng.chance(0.6) ? 'rift_cavern' : 'arcane_spire';
    } else if (biome === 'megastructure_ruins') {
      aType = 'arcane_spire';
    } else {
      aType = rng.pick(dungeonTypes);
    }

    const isDungeon = SITE_TYPE_LABELS[aType].category === 'dungeon';
    const deity = aType === 'shrine' ? rng.pick(world.mythos.deities) : undefined;
    sites.push({
      id: `site_${regionKey}_adv_${i}`,
      name: aType === 'shrine' && deity ? `${deity.name}荒野聖壇` : generateSiteName(rng, aType),
      type: aType,
      hex: aHex,
      regionKey,
      deityId: deity?.id,
      frontierTier,
      maxDepth: isDungeon ? Math.min(5, rng.int(2, 3) + Math.floor(frontierTier / 2)) : undefined,
      loreSummary:
        aType === 'shrine' && deity
          ? `供奉創世神祇「${deity.name}（${deity.domain}）」的古老聖壇，散發神聖卻危險的氣息。`
          : aType === 'titan_lair'
            ? `邊疆異化區深處的巨獸巢穴，滿地是前來尋寶的冒險者白骨。`
            : `位於「${name}」荒野的${SITE_TYPE_LABELS[aType].name}（異化階級 ${frontierTier}），深藏遠古寶物與致命守衛。`,
    });
  }

  // 4. Dense Explorable Wilderness Wonders (18-24 per 16x16 chunk so the Overworld is richly packed!)
  const wonderTypes: SiteType[] = [
    'ruined_waystation',
    'bandit_camp',
    'oasis_spring',
    'monolith_ring',
    'caravan_wreck',
    'beast_den',
    'battlefield',
  ];
  const wonderCount = rng.int(18, 24);
  for (let i = 0; i < wonderCount; i++) {
    const wHex = pickFreeHex(0, 15);
    const wType = rng.pick(wonderTypes);
    sites.push({
      id: `site_${regionKey}_wnd_${i}`,
      name: generateSiteName(rng, wType),
      type: wType,
      hex: wHex,
      regionKey,
      frontierTier,
      loreSummary: `散落於「${name}」的${SITE_TYPE_LABELS[wType].name}，踏入即可展開實地探索、搜刮物資或迎戰伏兵。`,
    });
  }

  // Tie deterministic subtle seed check for region road toward center
  const hHash = hashCoords(world.seed, rx, ry, 77);
  if (hHash % 2 === 0 && !isFallenRegion) {
    const borderHex = {
      q: rx > 0 ? baseQ : baseQ + REGION_SIZE - 1,
      r: ry > 0 ? baseR : baseR + REGION_SIZE - 1,
    };
    for (const h of hexLine(hubHex, borderHex)) {
      roadSet.add(coordKey(h));
    }
  }

  return {
    regionKey,
    rx,
    ry,
    name,
    frontierTier,
    controllingFactionId: controllingFaction?.id,
    primaryRace,
    microHistory,
    sites,
    roadKeys: [...roadSet],
  };
}
