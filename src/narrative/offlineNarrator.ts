import { CLASSES, RACES } from '../engine/racesAndClasses';
import { BIOME_INFO, SITE_TYPE_LABELS } from '../engine/regions';
import { createRng } from '../engine/rng';
import { getSeasonName } from '../engine/simulation';
import type { ResolvedHexTile, WorldState } from '../engine/types';

export interface NarrativeResult {
  headline: string;
  prose: string;
  dialogue?: string;
  source: 'offline' | 'ai';
}

export interface NarrativeSnapshot {
  kind: 'travel_discovery' | 'npc_exchange' | 'generation_elegy';
  worldName: string;
  year: number;
  season: string;
  eraName: string;
  heroName: string;
  heroRace: string;
  heroClass: string;
  generation: number;
  biomeName?: string;
  regionName?: string;
  siteName?: string;
  siteTypeName?: string;
  siteLore?: string;
  deityNames: string[];
  recentChronicle?: string;
  npcName?: string;
  npcRace?: string;
  npcRole?: string;
  npcPersonality?: string;
  factSummary?: string;
  baseHeadline: string;
  baseProse: string;
  baseDialogue?: string;
}

export function buildTravelSnapshot(
  world: WorldState,
  tile: ResolvedHexTile,
): NarrativeSnapshot {
  const rng = createRng(`${world.seed}::narr::${tile.key}::${world.totalDaysElapsed}`);
  const biome = BIOME_INFO[tile.biome];
  const hero = world.hero;
  const season = getSeasonName(world.dayOfYear);
  const faction = world.factions.find((f) => f.id === tile.controllingFactionId);
  const deity = rng.pick(world.mythos.deities);
  const lastAncestor = world.ancestors[world.ancestors.length - 1];

  const flavorOpeners = [
    `${season}的風掠過「${tile.regionName}」的${biome.name}。`,
    `你在${biome.name}的碎石與古跡間前行，遠空似有${deity.name}（${deity.domain}）的微光。`,
    `${tile.isRoad ? '沿著古老商道的車轍前行，' : '踏入無人開闢的荒原小徑，'}四周盡是${biome.name}的蒼涼景致。`,
  ];

  let headline = tile.site
    ? `抵達：${tile.site.name}（${SITE_TYPE_LABELS[tile.site.type].name}）`
    : `探索${biome.name} (${tile.q}, ${tile.r})`;

  const parts: string[] = [rng.pick(flavorOpeners)];
  if (tile.site) {
    parts.push(tile.site.loreSummary);
  } else {
    parts.push(biome.description);
  }

  if (tile.activeWar) {
    headline = `踏入戰火前線：${tile.activeWar.name}`;
    parts.push('遠處狼煙四起，折斷的戰旗與行軍鼓聲宣告這片土地正陷入血戰！');
  } else if (faction && !faction.isExtinct) {
    parts.push(`界碑刻著${RACES[faction.primaryRace].name}勢力「${faction.name}」的徽記。`);
  }

  if (lastAncestor && rng.chance(0.28)) {
    parts.push(`路邊風化的旅人刻痕讓你不禁想起第 ${lastAncestor.generation} 世代「${lastAncestor.name}」曾走過的歲月。`);
  }

  return {
    kind: 'travel_discovery',
    worldName: world.mythos.worldName,
    year: world.year,
    season,
    eraName: world.era.name,
    heroName: hero.name,
    heroRace: RACES[hero.race].name,
    heroClass: CLASSES[hero.classId].name,
    generation: hero.generation,
    biomeName: biome.name,
    regionName: tile.regionName,
    siteName: tile.site?.name,
    siteTypeName: tile.site ? SITE_TYPE_LABELS[tile.site.type].name : undefined,
    siteLore: tile.site?.loreSummary,
    deityNames: world.mythos.deities.map((d) => `${d.name}(${d.domain})`),
    recentChronicle: world.chronicle[world.chronicle.length - 1]?.title,
    baseHeadline: headline,
    baseProse: parts.join(' '),
  };
}

export function renderOfflineNarrative(snapshot: NarrativeSnapshot): NarrativeResult {
  return {
    headline: snapshot.baseHeadline,
    prose: snapshot.baseProse,
    dialogue: snapshot.baseDialogue,
    source: 'offline',
  };
}
