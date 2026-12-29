import { coordKey, hexDistance, stepTowards } from './hexMath';
import { evaluateDynamicTitles } from './magicAndEconomy';
import { generateForgottenBeast } from './mythology';
import { RACES, isHeroFrail } from './racesAndClasses';
import { generateSiteName, getRegionChunk } from './regions';
import { createRng } from './rng';
import type {
  ActiveWar,
  ChronicleEntry,
  Quest,
  SiteDefinition,
  WorldEra,
  WorldState,
  WorldThreat,
} from './types';

export function getSeasonName(dayOfYear: number): string {
  if (dayOfYear <= 90) return '春霧季';
  if (dayOfYear <= 180) return '熾夏炎季';
  if (dayOfYear <= 270) return '秋燼季';
  return '寒霜永夜季';
}

export function getShichenLabel(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h < 5) return '深夜';
  if (h < 7) return '黎明';
  if (h < 10) return '晨時';
  if (h < 13) return '午時';
  if (h < 16) return '午後';
  if (h < 19) return '黃昏';
  if (h < 22) return '入夜';
  return '子夜';
}

export function addChronicle(
  world: WorldState,
  entry: Omit<ChronicleEntry, 'id' | 'year' | 'eraName' | 'generation'>,
): ChronicleEntry {
  const full: ChronicleEntry = {
    id: `chron_${world.year}_${world.chronicle.length + 1}`,
    year: world.year,
    eraName: world.era.name,
    generation: world.hero.generation,
    ...entry,
  };
  world.chronicle.push(full);
  return full;
}

export function pushLog(
  world: WorldState,
  headline: string,
  text: string,
  tone: WorldState['logs'][number]['tone'] = 'info',
  dialogue?: string,
  source: 'offline' | 'ai' = 'offline',
): string {
  const id = `log_${world.totalDaysElapsed}_${world.logs.length + 1}_${Math.floor(Math.random() * 1000)}`;
  world.logs.unshift({
    id,
    year: world.year,
    day: world.dayOfYear,
    headline,
    text,
    dialogue,
    tone,
    source,
  });
  if (world.logs.length > 80) {
    world.logs = world.logs.slice(0, 80);
  }
  return id;
}

export interface WorldTickReport {
  starved: boolean;
  diedOfOldAge: boolean;
  diedOfStarvation: boolean;
  diedOfCorruption: boolean;
  worldNews: string[];
}

export function advanceWorldHours(
  world: WorldState,
  hours: number,
  consumeFood = true,
): WorldTickReport {
  const currentHour = typeof world.hourOfDay === 'number' ? world.hourOfDay : 8;
  const totalHours = currentHour + Math.max(0, hours);
  const fullDays = Math.floor(totalHours / 24);
  world.hourOfDay = totalHours % 24;

  if (fullDays <= 0) {
    return {
      starved: false,
      diedOfOldAge: false,
      diedOfStarvation: false,
      diedOfCorruption: world.hero.corruption >= 100,
      worldNews: [],
    };
  }
  return advanceWorldTime(world, fullDays, consumeFood);
}

export function advanceWorldTime(world: WorldState, days: number, consumeFood = true): WorldTickReport {
  const report: WorldTickReport = {
    starved: false,
    diedOfOldAge: false,
    diedOfStarvation: false,
    diedOfCorruption: false,
    worldNews: [],
  };
  const rng = createRng(`${world.seed}::sim::${world.totalDaysElapsed}::${days}`);
  const prevTickBucket = Math.floor(world.totalDaysElapsed / 24);

  world.totalDaysElapsed += days;
  world.dayOfYear += days;

  while (world.dayOfYear > 360) {
    world.dayOfYear -= 360;
    world.year += 1;
    world.hero.age += 1;

    // Aging frailty penalty when approaching lifespan!
    if (world.hero.lifespan !== null) {
      if (isHeroFrail(world.hero.age, world.hero.lifespan)) {
        world.hero.maxHp = Math.max(14, world.hero.maxHp - 2);
        world.hero.hp = Math.min(world.hero.hp, world.hero.maxHp);
        world.hero.stats.arcana += 1;
        report.worldNews.push(
          `歲月流逝，「${world.hero.name}」年屆 ${world.hero.age} 歲，步入遲暮（最大生命 -2，秘識 +1）。`,
        );
      }
      if (world.hero.age >= world.hero.lifespan) {
        report.diedOfOldAge = true;
      }
    }
  }

  // Rations consumption (Hollowforged do not eat; Elves/Rangers often save rations)
  if (consumeFood && world.hero.status === 'active') {
    const raceDef = RACES[world.hero.race];
    const saveChance =
      raceDef.rationSaveChance + (world.hero.classId === 'ranger' ? 0.25 : 0);
    if (!raceDef.needsArcaneRepair && !rng.chance(saveChance)) {
      if (world.hero.consumables.rations > 0) {
        world.hero.consumables.rations -= 1;
      } else {
        report.starved = true;
        world.hero.hp = Math.max(0, world.hero.hp - 4);
        report.worldNews.push('乾糧耗盡！飢餓侵蝕著體力（生命 -4）。');
        if (world.hero.hp <= 0) {
          report.diedOfStarvation = true;
        }
      }
    }
  }

  // Companion loyalty drift if adventuring for long without paying/rewarding
  for (const comp of world.hero.companions) {
    if (!comp.alive || comp.deserted) continue;
    if (world.totalDaysElapsed - comp.upkeepPaidDay >= 25) {
      comp.upkeepPaidDay = world.totalDaysElapsed;
      if (world.hero.gold >= 10) {
        world.hero.gold -= 10;
        comp.loyalty = Math.min(100, comp.loyalty + 3);
      } else {
        comp.loyalty = Math.max(0, comp.loyalty - 12);
        report.worldNews.push(`無力支付隨從「${comp.name}」的 10 金幣分紅，對方忠誠度下降！`);
      }
    }
  }

  // Check corruption threshold -> 100 transforms hero into Corrupted Fallen Hero!
  if (world.hero.corruption >= 100) {
    report.diedOfCorruption = true;
  }

  // Refresh dynamic hero titles
  world.hero.reputation.titles = evaluateDynamicTitles(world.hero);

  // Run living world macro tick every 24 in-game days (unhurried epic pacing!)
  const nextTickBucket = Math.floor(world.totalDaysElapsed / 24);
  if (nextTickBucket > prevTickBucket) {
    const ticks = Math.min(4, nextTickBucket - prevTickBucket);
    for (let t = 0; t < ticks; t++) {
      runMacroWorldTick(world, report.worldNews, t);
    }
  }

  return report;
}

export function runMacroWorldTick(
  world: WorldState,
  newsOut: string[],
  salt = 0,
): void {
  const rng = createRng(`${world.seed}::macro::${world.year}::${world.totalDaysElapsed}::${salt}`);
  const aliveFactions = world.factions.filter((f) => !f.isExtinct);

  // 1. Advance Active Wars (marching warbands, sieges, territory flips or razing!)
  for (const war of world.wars) {
    if (war.status !== 'active') continue;
    const atk = world.factions.find((f) => f.id === war.attackerId);
    const def = world.factions.find((f) => f.id === war.defenderId);
    if (!atk || !def || atk.isExtinct || def.isExtinct) {
      war.status = 'concluded';
      war.outcomeSummary = '因一方王朝崩潰而告終。';
      continue;
    }

    // Advance marching warband 1 hex closer to target!
    war.frontHex = stepTowards(war.frontHex, war.targetHex);
    const atTarget = hexDistance(war.frontHex, war.targetHex) <= 1;

    // Mark target site under siege when front arrives
    const targetKey = coordKey(war.targetHex);
    const targetSite = world.mutations[targetKey]?.siteOverride;
    if (atTarget && targetSite) {
      world.siteStates[targetSite.id] = {
        ...(world.siteStates[targetSite.id] ?? { siteId: targetSite.id, visitCount: 0 }),
        underSiegeByFactionId: atk.id,
      };
    }

    const swing = rng.int(-20, 26) + Math.round((atk.power - def.power) * 0.25);
    war.warScore = Math.max(-100, Math.min(100, war.warScore + swing));
    war.casualties += rng.int(15, 70);

    if (war.warScore >= 65 && atTarget) {
      // Attacker wins the siege -> Capture or Raze into Ruined Keep + Battlefield!
      war.status = 'concluded';
      atk.power = Math.min(98, atk.power + 8);
      def.power = Math.max(10, def.power - 14);
      world.eraTension += 14;

      if (targetSite && rng.chance(0.45) && targetKey !== '0,0') {
        // Raze into a new delvable Ruined Keep!
        war.outcomeSummary = `${atk.name}攻破並焚毀了「${war.targetSiteName}」，化作陷落古堡廢墟！`;
        world.mutations[targetKey] = {
          hexKey: targetKey,
          biomeOverride: 'ashen_waste',
          warScarred: true,
          siteOverride: {
            id: `razed_${targetSite.id}_${world.year}`,
            name: `${war.targetSiteName}（戰火焦墟）`,
            type: 'ruined_keep',
            hex: { ...war.targetHex },
            regionKey: targetSite.regionKey,
            frontierTier: Math.max(1, targetSite.frontierTier),
            maxDepth: 3,
            loreSummary: `紀元 ${world.year} 年於「${war.name}」遭${atk.name}焚毀的陷落廢墟，殘垣下埋藏雙方戰死者的武具。`,
          },
          chronicleIds: [],
          scarredLabel: `${world.year}年焚城遺址`,
        };
      } else if (targetSite) {
        war.outcomeSummary = `${atk.name}攻佔了「${war.targetSiteName}」，城頭改掛${RACES[atk.primaryRace].name}旗幟並留下戰火殘垣！`;
        world.siteStates[targetSite.id] = {
          ...(world.siteStates[targetSite.id] ?? { siteId: targetSite.id, visitCount: 0 }),
          underSiegeByFactionId: undefined,
          capturedByFactionId: atk.id,
          warScarred: `${world.year}年「${war.name}」攻城戰痕`,
        };
      } else {
        war.outcomeSummary = `${atk.name}於邊境戰線徹底擊潰${def.name}主力，留下滿地殘骸的新古戰場！`;
      }

      // Always leave permanent war ruins / battlefield traces outside the city without overwriting a standing settlement!
      const bfHex =
        coordKey(war.frontHex) === targetKey
          ? { q: war.targetHex.q + 1, r: war.targetHex.r }
          : { ...war.frontHex };
      const bfKey = coordKey(bfHex);
      if (!world.mutations[bfKey]) {
        world.mutations[bfKey] = {
          hexKey: bfKey,
          biomeOverride: 'ashen_waste',
          warScarred: true,
          siteOverride: {
            id: `war_bf_${war.id}`,
            name: `${war.targetSiteName}外・古戰場`,
            type: 'battlefield',
            hex: bfHex,
            regionKey: '0,0',
            frontierTier: 1,
            loreSummary: `紀元 ${world.year} 年「${war.name}」留下的戰後廢墟與斷矛戰場，四處散落著焦土彈坑與遺落軍資。`,
          },
          chronicleIds: [],
          scarredLabel: `${world.year}年戰火廢墟`,
        };
      } else {
        world.mutations[bfKey].warScarred = true;
      }

      addChronicle(world, {
        category: 'war',
        title: `戰役落幕：${war.name}`,
        summary: war.outcomeSummary,
        hex: war.targetHex,
        factionIds: [atk.id, def.id],
      });
      newsOut.push(`【戰報】${war.outcomeSummary}`);
    } else if (war.warScore <= -60) {
      // Defender repels the invasion -> Peace treaty!
      war.status = 'concluded';
      war.outcomeSummary = `${def.name}成功守住「${war.targetSiteName}」並擊退${atk.name}，雙方簽署短暫停戰和約。`;
      def.power = Math.min(95, def.power + 6);
      atk.power = Math.max(12, atk.power - 10);
      if (targetSite && world.siteStates[targetSite.id]) {
        world.siteStates[targetSite.id].underSiegeByFactionId = undefined;
        world.siteStates[targetSite.id].warScarred = `${world.year}年「${war.name}」守城戰痕`;
      }
      const bfHex =
        coordKey(war.frontHex) === targetKey
          ? { q: war.targetHex.q + 1, r: war.targetHex.r }
          : { ...war.frontHex };
      const bfKey = coordKey(bfHex);
      if (!world.mutations[bfKey]) {
        world.mutations[bfKey] = {
          hexKey: bfKey,
          warScarred: true,
          siteOverride: {
            id: `war_bf_${war.id}`,
            name: `${war.targetSiteName}外・焦土戰線`,
            type: 'battlefield',
            hex: bfHex,
            regionKey: '0,0',
            frontierTier: 1,
            loreSummary: `紀元 ${world.year} 年「${war.name}」擊退敵軍後遺留的戰場痕跡與殘破工事。`,
          },
          chronicleIds: [],
          scarredLabel: `${world.year}年戰火痕跡`,
        };
      } else {
        world.mutations[bfKey].warScarred = true;
      }
      addChronicle(world, {
        category: 'war',
        title: `守城勝利：${war.name}`,
        summary: war.outcomeSummary,
        hex: war.targetHex,
        factionIds: [atk.id, def.id],
      });
      newsOut.push(`【戰報】${war.outcomeSummary}`);
    }
  }

  // 2. Possibly declare a new Active War!
  const activeWarCount = world.wars.filter((w) => w.status === 'active').length;
  if (activeWarCount < 2 && aliveFactions.length >= 2 && rng.chance(0.26 * world.era.warFrequencyMod)) {
    const attacker = rng.pick(aliveFactions);
    const candidates = aliveFactions
      .filter((f) => f.id !== attacker.id)
      .sort((a, b) => (attacker.relations[a.id] ?? 0) - (attacker.relations[b.id] ?? 0));
    const defender = candidates[0];
    if (defender) {
      const targetHex = defender.capitalHex;
      const targetSiteName =
        world.mutations[coordKey(targetHex)]?.siteOverride?.name ?? `${defender.name}要塞`;
      const war: ActiveWar = {
        id: `war_${world.year}_${rng.int(100, 999)}`,
        name: `${attacker.name}征伐${defender.name}之戰`,
        attackerId: attacker.id,
        defenderId: defender.id,
        startedYear: world.year,
        targetHex: { ...targetHex },
        targetSiteName,
        frontHex: stepTowards(attacker.capitalHex, targetHex),
        warScore: 5,
        casualties: 0,
        status: 'active',
      };
      world.wars.push(war);
      addChronicle(world, {
        category: 'war',
        title: `戰火點燃：${war.name}`,
        summary: `${RACES[attacker.primaryRace].name}勢力「${attacker.name}」正式向「${defender.name}」宣戰，大軍正朝「${targetSiteName}」推進！`,
        hex: war.frontHex,
        factionIds: [attacker.id, defender.id],
      });
      world.worldFacts.push({
        id: `fact_war_${war.id}`,
        kind: 'war_intel',
        title: `戰局情報：${war.name}`,
        detail: `${attacker.name}的遠征軍已進軍至 (${war.frontHex.q}, ${war.frontHex.r})，直逼「${targetSiteName}」，前線極度缺糧且急徵傭兵！`,
        hex: { ...war.frontHex },
        factionId: defender.id,
        requiredRoles: ['innkeeper', 'merchant', 'scout', 'lord'],
        yearCreated: world.year,
      });
      newsOut.push(`【宣戰】${war.name}正式爆發！軍隊已於地圖上集結行軍。`);
    }
  }

  // 3. Advance Active World Threat Clocks
  for (const threat of world.threats) {
    if (threat.status !== 'active') continue;
    if (rng.chance(0.42)) {
      threat.clock += 1;
      if (threat.clock >= threat.maxClock) {
        threat.status = 'erupted';
        world.eraTension += 28;
        const k = coordKey(threat.hex);
        const cEntry = addChronicle(world, {
          category: 'crisis',
          title: `危機爆發：${threat.name}`,
          summary: `無人及時阻止「${threat.nemesisName}」，進度鐘敲響終聲！座標 (${threat.hex.q}, ${threat.hex.r}) 陷入災厄腐蝕，紀元張力劇增！`,
          hex: threat.hex,
        });
        if (!world.mutations[k] || world.mutations[k].siteOverride?.type !== 'citadel') {
          world.mutations[k] = {
            hexKey: k,
            biomeOverride: threat.archetype === 'rift_cult' ? 'crystal_rift' : 'ashen_waste',
            siteOverride: {
              id: `erupted_${threat.id}`,
              name: `${threat.nemesisName}災厄裂窟`,
              type: 'rift_cavern',
              hex: { ...threat.hex },
              regionKey: '0,0',
              frontierTier: Math.min(5, threat.severity + 1),
              maxDepth: 3,
              loreSummary: `紀元 ${world.year} 年因「${threat.name}」爆發而撕裂的異界洞窟。`,
            },
            chronicleIds: [cEntry.id],
            scarredLabel: `${threat.name}災痕`,
          };
        }
        newsOut.push(`【災厄爆發】${threat.name}進度鐘滿格，改寫了 (${threat.hex.q}, ${threat.hex.r}) 的地貌！`);

        // Power Vacuum guarantees a follow-up crisis!
        spawnSuccessorThreat(world, rng, cEntry.id, `${threat.name}爆發後的餘波`);
      }
    }
  }

  // Ensure at least 2 active threats always exist so the living world never goes stagnant
  const activeThreats = world.threats.filter((t) => t.status === 'active');
  if (activeThreats.length < 2) {
    spawnSuccessorThreat(world, rng, undefined, '動盪邊境的權力真空');
  }

  // 4. Era Transition check (Era Tension >= 100 -> New Era + New Forgotten Beast!)
  if (world.eraTension >= 100) {
    triggerEraTransition(world, rng, newsOut);
  }
}

export function spawnSuccessorThreat(
  world: WorldState,
  rng: ReturnType<typeof createRng>,
  causeChronicleId?: string,
  causeSummary = '權力真空',
): WorldThreat {
  const livingFactions = world.factions.filter((f) => !f.isExtinct);
  const f = livingFactions.length > 0 ? rng.pick(livingFactions) : world.factions[0];
  const race = RACES[f.primaryRace];
  const archetype = rng.pick(['warlord', 'rift_cult', 'plague_blight', 'forgotten_beast'] as const);
  const angleHex = {
    q: rng.int(-7, 7),
    r: rng.int(-7, 7),
  };
  if (angleHex.q === 0 && angleHex.r === 0) angleHex.q = 4;

  let beastId: string | undefined;
  let nemesisName = `${rng.pick(race.namePrefixes)}・${rng.pick(['血誓軍閥', '裂隙先知', '瘟疫主教', '篡位者'])}`;
  let name = `新起之禍：${nemesisName}`;

  if (archetype === 'forgotten_beast') {
    const newBeast = generateForgottenBeast(
      rng,
      world.mythos.titans.length + 1,
      angleHex,
      Math.min(6, 2 + world.era.number),
      `因「${causeSummary}」引發的空間震盪，在紀元 ${world.year} 年自地底深淵甦醒的遺忘巨獸！`,
    );
    world.mythos.titans.push(newBeast);
    beastId = newBeast.id;
    nemesisName = newBeast.name;
    name = `遺忘巨獸現世：${newBeast.name}`;

    world.bestiary[newBeast.id] = {
      id: newBeast.id,
      name: `${newBeast.name}（${newBeast.epithet}）`,
      tier: 4,
      category: 'forgotten_beast',
      description: `${newBeast.material}構成的${newBeast.form}。${newBeast.abilityName}：${newBeast.abilityDesc}`,
      weakness: newBeast.weakness,
      weaknessKnown: false,
      encounters: 0,
      kills: 0,
      heroesSlain: [],
      firstSeenYear: world.year,
      signatureIntent: newBeast.abilityName,
    };

    const k = coordKey(angleHex);
    world.mutations[k] = {
      hexKey: k,
      siteOverride: {
        id: `lair_${newBeast.id}`,
        name: `${newBeast.name}之新巢`,
        type: 'titan_lair',
        hex: { ...angleHex },
        regionKey: '0,0',
        frontierTier: newBeast.powerTier,
        beastId: newBeast.id,
        loreSummary: newBeast.originMyth,
      },
      chronicleIds: causeChronicleId ? [causeChronicleId] : [],
    };

    world.worldFacts.push({
      id: `fact_weak_${newBeast.id}`,
      kind: 'beast_weakness',
      title: `新現世巨獸「${newBeast.name}」的弱點`,
      detail: `邊境倖存者回報，紀元 ${world.year} 年現世的遺忘巨獸「${newBeast.name}」破綻在於：${newBeast.weaknessLabel}（位於 ${angleHex.q}, ${angleHex.r}）。`,
      hex: { ...angleHex },
      beastId: newBeast.id,
      requiredRoles: ['scout', 'scholar', 'innkeeper'],
      yearCreated: world.year,
    });
  }

  const threat: WorldThreat = {
    id: `threat_${world.year}_${rng.int(1000, 9999)}`,
    name,
    archetype,
    nemesisName,
    factionId: f.id,
    beastId,
    hex: angleHex,
    clock: 0,
    maxClock: rng.int(6, 9),
    severity: Math.min(5, 2 + Math.floor(world.era.number / 2)),
    rootCauseChronicleId: causeChronicleId,
    status: 'active',
    description: `源於「${causeSummary}」所留下的權力真空，${nemesisName}正在 (${angleHex.q}, ${angleHex.r}) 集結威脅！`,
  };
  world.threats.push(threat);
  return threat;
}

export function resolveThreatWithPowerVacuum(
  world: WorldState,
  threatId: string,
): { resolved: WorldThreat; successor: WorldThreat } | null {
  const threat = world.threats.find((t) => t.id === threatId && t.status === 'active');
  if (!threat) return null;
  threat.status = 'resolved';
  world.eraTension += 18;

  const chron = addChronicle(world, {
    category: 'crisis',
    title: `平息災厄：${world.hero.name}瓦解「${threat.name}」`,
    summary: `第 ${world.hero.generation} 世代「${world.hero.name}」討伐了「${threat.nemesisName}」，但權力真空迅速在暗處發酵……`,
    hex: threat.hex,
    heroId: world.hero.id,
  });

  const rng = createRng(`${world.seed}::vacuum::${threatId}::${world.year}`);
  const successor = spawnSuccessorThreat(
    world,
    rng,
    chron.id,
    `${world.hero.name}平息「${threat.name}」後的權力真空`,
  );
  return { resolved: threat, successor };
}

function triggerEraTransition(
  world: WorldState,
  rng: ReturnType<typeof createRng>,
  newsOut: string[],
): void {
  world.eraTension = 0;
  const templates: Array<Omit<WorldEra, 'number' | 'startedYear'>> = [
    {
      name: '星骸潮汐紀',
      modifierLabel: '秘法威力 +25%，但深淵腐化 +30%，地下城戰利品 +20%',
      magicPowerMod: 1.25,
      corruptionMod: 1.3,
      warFrequencyMod: 1.0,
      lootMod: 1.2,
    },
    {
      name: '鐵血征伐紀',
      modifierLabel: '勢力宣戰頻率 +40%，戰時走私與賞金暴增，魔法衰弱 -15%',
      magicPowerMod: 0.85,
      corruptionMod: 0.9,
      warFrequencyMod: 1.4,
      lootMod: 1.15,
    },
    {
      name: '秘法枯竭紀',
      modifierLabel: '腐化累積 -25%，秘法威力 -20%，遠古遺物價值大漲',
      magicPowerMod: 0.8,
      corruptionMod: 0.75,
      warFrequencyMod: 1.1,
      lootMod: 1.25,
    },
    {
      name: '深淵長夜紀',
      modifierLabel: '全境險惡！腐化 +25%，戰爭頻繁，但神兵戰利品 +35%',
      magicPowerMod: 1.15,
      corruptionMod: 1.25,
      warFrequencyMod: 1.3,
      lootMod: 1.35,
    },
  ];

  const next = rng.pick(templates);
  world.era = {
    ...next,
    number: world.era.number + 1,
    startedYear: world.year,
  };

  const cEntry = addChronicle(world, {
    category: 'era',
    title: `第 ${world.era.number} 紀元降臨：「${world.era.name}」`,
    summary: `世界法則隨歷史巨變而扭轉——${world.era.modifierLabel}。`,
  });
  newsOut.push(`【紀元演替】世界正式邁入第 ${world.era.number} 紀元「${world.era.name}」！`);
  spawnSuccessorThreat(world, rng, cEntry.id, `邁入「${world.era.name}」的法則震盪`);
}

export function generateTownBounties(world: WorldState, site: SiteDefinition): Quest[] {
  const rng = createRng(`${world.seed}::bounties::${site.id}::${world.year}`);
  const results: Quest[] = [];

  // 1. Active War Front Bounty if any war is happening!
  const war = world.wars.find((w) => w.status === 'active');
  if (war) {
    results.push({
      id: `bounty_war_${war.id}_${site.id}`,
      title: `前線參戰委託：${war.name}`,
      description: `前往交戰前線 (${war.frontHex.q}, ${war.frontHex.r}) 投入「${war.targetSiteName}」之役，擊敗敵軍先鋒並扭轉戰局！`,
      kind: 'war_front',
      factionId: site.factionId,
      targetHex: { ...war.frontHex },
      targetName: war.targetSiteName,
      rewardGold: 95,
      rewardRenown: 22,
      completed: false,
      issuedYear: world.year,
    });
  }

  // 2. Nearby Dungeon Delve Contract
  const { rx, ry } = {
    rx: Number(site.regionKey.split(',')[0]) || 0,
    ry: Number(site.regionKey.split(',')[1]) || 0,
  };
  const region = getRegionChunk(world, rx, ry);
  const dungeon = region.sites.find(
    (s) =>
      s.id !== site.id &&
      (s.type === 'catacomb' ||
        s.type === 'abandoned_mine' ||
        s.type === 'ruined_keep' ||
        s.type === 'arcane_spire' ||
        s.type === 'rift_cavern'),
  );
  if (dungeon) {
    results.push({
      id: `bounty_delve_${dungeon.id}_${world.year}`,
      title: `清剿地下城：${dungeon.name}`,
      description: `深入位於 (${dungeon.hex.q}, ${dungeon.hex.r}) 的「${dungeon.name}」探索至少 2 層並活著帶回戰果。`,
      kind: 'delve_relic',
      factionId: site.factionId,
      targetHex: { ...dungeon.hex },
      targetName: dungeon.name,
      rewardGold: 65 + dungeon.frontierTier * 15,
      rewardRenown: 14,
      completed: false,
      issuedYear: world.year,
    });
  }

  // 3. Frontier Scout / Threat Hunt Contract
  const threat = world.threats.find((t) => t.status === 'active');
  if (threat) {
    results.push({
      id: `bounty_threat_${threat.id}_${site.id}`,
      title: `高危懸賞：討伐「${threat.nemesisName}」`,
      description: `前往 (${threat.hex.q}, ${threat.hex.r}) 阻止「${threat.name}」（進度鐘 ${threat.clock}/${threat.maxClock}）。`,
      kind: 'bounty_hunt',
      factionId: site.factionId,
      targetHex: { ...threat.hex },
      targetName: threat.nemesisName,
      rewardGold: 110 + threat.severity * 20,
      rewardRenown: 28,
      completed: false,
      issuedYear: world.year,
    });
  } else {
    const scoutHex = { q: site.hex.q + rng.pick([-5, 5]), r: site.hex.r + rng.pick([-4, 4]) };
    results.push({
      id: `bounty_scout_${site.id}_${world.year}`,
      title: `邊境測繪：${generateSiteName(rng, 'outpost')}荒野`,
      description: `前往未知邊疆 (${scoutHex.q}, ${scoutHex.r}) 勘查地形與怪物動向。`,
      kind: 'scout_frontier',
      factionId: site.factionId,
      targetHex: scoutHex,
      targetName: `邊境座標 (${scoutHex.q},${scoutHex.r})`,
      rewardGold: 50,
      rewardRenown: 10,
      completed: false,
      issuedYear: world.year,
    });
  }

  return results;
}
