import { coordKey, hexLine } from './hexMath';
import { appendProvenance } from './items';
import { RACES, RACE_LIST } from './racesAndClasses';
import { generateSiteName } from './regions';
import { createRng } from './rng';
import type {
  ChronicleEntry,
  Faction,
  Item,
  Mythos,
  RaceId,
  SiteDefinition,
  TileMutation,
  WorldFact,
} from './types';

export interface PreHistoryResult {
  factions: Faction[];
  mutations: Record<string, TileMutation>;
  chronicle: ChronicleEntry[];
  artifacts: Record<string, Item>;
  worldFacts: WorldFact[];
  highlights: string[];
  finalYear: number;
  eraNumber: number;
  eraName: string;
}

const FACTION_COLORS = ['#2dd4bf', '#a3e635', '#e87a5d', '#e879f9', '#38bdf8', '#f4a261', '#ff4d6d'];
const ETHOS_LIST: Array<{ id: Faction['ethos']; label: string }> = [
  { id: 'expansionist', label: '鐵血擴張' },
  { id: 'zealot', label: '神諭狂信' },
  { id: 'mercantile', label: '逐利商會' },
  { id: 'isolationist', label: '古裔守舊' },
  { id: 'raider', label: '劫掠黑幫' },
];

export function simulatePreHistory(
  seed: string,
  mythos: Mythos,
  creationArtifacts: Item[],
  years = 200,
): PreHistoryResult {
  const rng = createRng(`${seed}::prehistory::${years}`);
  const chronicle: ChronicleEntry[] = [];
  const highlights: string[] = [];
  const mutations: Record<string, TileMutation> = {};
  const worldFacts: WorldFact[] = [];
  const artifacts: Record<string, Item> = {};

  for (const a of creationArtifacts) {
    artifacts[a.id] = { ...a, provenance: [...a.provenance] };
  }

  let chronSeq = 1;
  const pushChronicle = (
    year: number,
    eraName: string,
    category: ChronicleEntry['category'],
    title: string,
    summary: string,
    hex?: { q: number; r: number },
    factionIds?: string[],
    highlight = false,
  ): string => {
    const id = `chron_pre_${chronSeq++}`;
    chronicle.push({
      id,
      year,
      eraName,
      generation: 0,
      category,
      title,
      summary,
      hex,
      factionIds,
    });
    if (highlight) {
      highlights.push(`【紀元 ${year} 年】${title}——${summary}`);
    }
    return id;
  };

  pushChronicle(
    1,
    mythos.cosmogonyEraName,
    'myth',
    `${mythos.worldName}創世神話`,
    mythos.creationMyth,
    { q: 0, r: 0 },
    undefined,
    true,
  );

  // Pick 5 distinct exotic races for the initial 5 factions spread across the grand continent!
  const chosenRaces: RaceId[] = rng.shuffle(RACE_LIST.map((r) => r.id)).slice(0, 5);
  const capitalCoords = [
    { q: 0, r: 0 },
    { q: 8, r: -7 },
    { q: -8, r: -3 },
    { q: -6, r: 8 },
    { q: 9, r: 6 },
  ];

  const factions: Faction[] = chosenRaces.map((raceId, i) => {
    const race = RACES[raceId];
    const deity = mythos.deities[i % mythos.deities.length];
    const ethos = rng.pick(ETHOS_LIST);
    const ruler = `${rng.pick(race.namePrefixes)}・${rng.pick(race.nameSuffixes)}`;
    const factionName = `${rng.pick(race.nameSuffixes)}${rng.pick(race.factionNouns)}`;
    const cap = capitalCoords[i];
    const capKey = coordKey(cap);
    const capSiteId = `pre_cap_${i}`;
    const capName = generateSiteName(rng, i === 0 ? 'citadel' : rng.chance(0.6) ? 'citadel' : 'town');

    const cId = pushChronicle(
      rng.int(6, 18),
      '初光建國紀',
      'prehistory',
      `${factionName}立國於${capName}`,
      `${race.name}領袖「${ruler}」高舉創世神祇「${deity.name}（${deity.domain}）」之印，建立「${factionName}」。`,
      cap,
      [`faction_${i}`],
      i < 2,
    );

    mutations[capKey] = {
      hexKey: capKey,
      siteOverride: {
        id: capSiteId,
        name: capName,
        type: i === 0 ? 'citadel' : 'town',
        hex: cap,
        regionKey: '0,0',
        factionId: `faction_${i}`,
        deityId: deity.id,
        frontierTier: i === 0 ? 0 : 1,
        loreSummary: `${race.name}勢力「${factionName}」的首都據點，供奉${deity.name}。`,
      },
      chronicleIds: [cId],
    };

    return {
      id: `faction_${i}`,
      name: factionName,
      primaryRace: raceId,
      patronDeityId: deity.id,
      ethos: ethos.id,
      ethosLabel: ethos.label,
      color: FACTION_COLORS[i % FACTION_COLORS.length],
      capitalHex: cap,
      settlementKeys: [capKey],
      rulerName: ruler,
      foundedYear: rng.int(6, 18),
      isExtinct: false,
      power: rng.int(45, 72),
      stability: rng.int(55, 85),
      relations: {},
      playerReputation: 0,
      historyHighlights: [`紀元初期立國於${capName}，信奉${deity.name}。`],
    };
  });

  // Initialize inter-faction relations based on divine rivalry!
  for (const a of factions) {
    const deityA = mythos.deities.find((d) => d.id === a.patronDeityId);
    for (const b of factions) {
      if (a.id === b.id) continue;
      const isRivalDeity = deityA?.rivalDeityId === b.patronDeityId;
      a.relations[b.id] = isRivalDeity ? rng.int(-65, -25) : rng.int(-15, 35);
    }
  }

  // Place shrines for the 4 deities across the four cardinal frontiers
  const shrineCoords = [
    { q: 4, r: -5 },
    { q: -5, r: -5 },
    { q: 5, r: 5 },
    { q: -6, r: 3 },
  ];
  mythos.deities.forEach((deity, idx) => {
    const h = shrineCoords[idx];
    const k = coordKey(h);
    if (!mutations[k]) {
      mutations[k] = {
        hexKey: k,
        siteOverride: {
          id: `pre_shrine_${idx}`,
          name: `${deity.name}原初聖壇`,
          type: 'shrine',
          hex: h,
          regionKey: '0,0',
          deityId: deity.id,
          frontierTier: 1,
          loreSummary: `紀元初期為祭祀${deity.name}（${deity.domain}）而建的古老聖壇，至今仍迴盪神諭。`,
        },
        chronicleIds: [],
      };
    }
  });

  // Place the 3 Mythic Titans' Lairs & create hidden weakness facts
  mythos.titans.forEach((titan) => {
    const k = coordKey(titan.hex);
    const cId = pushChronicle(
      rng.int(20, 45),
      '初光建國紀',
      'beast',
      `遺忘巨獸「${titan.name}」現世`,
      `由${titan.material}構成的${titan.form}「${titan.name}（${titan.epithet}）」盤踞於邊境 (${titan.hex.q},${titan.hex.r})，凡人聞風喪膽。`,
      titan.hex,
      undefined,
      true,
    );
    mutations[k] = {
      hexKey: k,
      siteOverride: {
        id: `lair_${titan.id}`,
        name: `${titan.name}之災厄巢穴`,
        type: 'titan_lair',
        hex: titan.hex,
        regionKey: '0,0',
        frontierTier: titan.powerTier,
        beastId: titan.id,
        loreSummary: `${titan.originMyth}（軀殼：${titan.material}／形態：${titan.form}）`,
      },
      chronicleIds: [cId],
    };

    // Hidden WorldFact about Titan's weakness (for NPCs & lore tablets to reveal!)
    worldFacts.push({
      id: `fact_weak_${titan.id}`,
      kind: 'beast_weakness',
      title: `遺忘巨獸「${titan.name}」的致命弱點`,
      detail: `古老狩獵手記記載，${titan.material}構成的「${titan.name}」藏有破綻：${titan.weaknessLabel}。其巢穴位於座標 (${titan.hex.q}, ${titan.hex.r})。`,
      hex: titan.hex,
      beastId: titan.id,
      requiredRoles: ['scout', 'scholar', 'innkeeper', 'smith'],
      yearCreated: 40,
    });
  });

  // Assign creation artifacts to ruins or kingdoms during pre-history!
  const artifactHolderMap = new Map<string, string>(); // artifactId -> factionId
  creationArtifacts.forEach((art, idx) => {
    const holder = factions[idx + 1] ?? factions[0];
    artifactHolderMap.set(art.id, holder.id);
    artifacts[art.id] = appendProvenance(
      artifacts[art.id],
      `紀元 25 年：為${holder.name}所尋獲，奉為鎮國神兵。`,
    );
  });

  // Run 5-year historical simulation steps across preHistoryYears
  const stepYears = 5;
  let eraNumber = 1;
  let eraName = '初光建國紀';
  let majorUpheavals = 0;

  for (let year = 25; year <= years; year += stepYears) {
    const alive = factions.filter((f) => !f.isExtinct);
    if (alive.length < 2) break;

    const eventRoll = rng.next();

    // 1. Inter-faction Religious / Territorial War & Potential Fall of a Kingdom
    if (eventRoll < 0.36) {
      const attacker = rng.pick(alive);
      const enemies = alive
        .filter((f) => f.id !== attacker.id)
        .sort((a, b) => (attacker.relations[a.id] ?? 0) - (attacker.relations[b.id] ?? 0));
      const defender = enemies[0];
      if (defender) {
        const line = hexLine(attacker.capitalHex, defender.capitalHex);
        const midHex = line[Math.floor(line.length / 2)] ?? { q: rng.int(-4, 4), r: rng.int(-4, 4) };
        const midKey = coordKey(midHex);

        const attScore = attacker.power + rng.int(-18, 22);
        const defScore = defender.power + rng.int(-15, 20);
        const winner = attScore >= defScore ? attacker : defender;
        const loser = winner.id === attacker.id ? defender : attacker;

        winner.power = Math.min(95, winner.power + 6);
        loser.power = Math.max(8, loser.power - 14);
        loser.stability = Math.max(0, loser.stability - 16);
        attacker.relations[defender.id] = Math.max(-100, (attacker.relations[defender.id] ?? 0) - 25);
        defender.relations[attacker.id] = Math.max(-100, (defender.relations[attacker.id] ?? 0) - 25);

        const battleName = `${generateSiteName(rng, 'battlefield')}`;
        const warCId = pushChronicle(
          year,
          eraName,
          'war',
          `${attacker.name}與${defender.name}之戰`,
          `${RACES[attacker.primaryRace].name}勢力「${attacker.name}」與「${defender.name}」於 (${midHex.q},${midHex.r}) 血戰，最終由${winner.name}獲勝。`,
          midHex,
          [attacker.id, defender.id],
          majorUpheavals < 3 && rng.chance(0.35),
        );

        if (!mutations[midKey]) {
          mutations[midKey] = {
            hexKey: midKey,
            biomeOverride: rng.chance(0.45) ? 'ashen_waste' : undefined,
            siteOverride: {
              id: `pre_battle_${year}_${midHex.q}_${midHex.r}`,
              name: battleName,
              type: 'battlefield',
              hex: midHex,
              regionKey: '0,0',
              frontierTier: 1,
              loreSummary: `紀元 ${year} 年「${attacker.name}」與「${defender.name}」交鋒的古戰場，泥土下仍埋著折斷的異族兵刃。`,
            },
            chronicleIds: [warCId],
            scarredLabel: `${year}年古戰場`,
          };
        }

        // Did the loser collapse into an extinct dynasty & leave a Ruined Keep with lost artifacts?!
        if (loser.power <= 18 && alive.length >= 4 && loser.id !== 'faction_0') {
          loser.isExtinct = true;
          loser.extinctYear = year;
          majorUpheavals++;
          const capKey = coordKey(loser.capitalHex);
          const oldCapName = mutations[capKey]?.siteOverride?.name ?? `${loser.name}古都`;

          // Drop any artifact held by this extinct faction into the Ruined Keep!
          let droppedArtifactId: string | undefined;
          for (const [artId, holderId] of artifactHolderMap.entries()) {
            if (holderId === loser.id) {
              droppedArtifactId = artId;
              artifactHolderMap.delete(artId);
              artifacts[artId] = appendProvenance(
                artifacts[artId],
                `紀元 ${year} 年：隨「${loser.name}」覆滅而埋葬於陷落古都「${oldCapName}」深層地庫。`,
              );
              worldFacts.push({
                id: `fact_art_${artId}`,
                kind: 'artifact_clue',
                title: `失落創世聖物【${artifacts[artId].name}】的下落`,
                detail: `紀元 ${year} 年「${loser.name}」覆滅時，鎮國聖物【${artifacts[artId].name}】未能帶出，如今仍封存在陷落古都「${oldCapName}」(${loser.capitalHex.q}, ${loser.capitalHex.r}) 的最深層寶庫之中！`,
                hex: loser.capitalHex,
                artifactId: artId,
                requiredRoles: ['scholar', 'priest', 'innkeeper', 'smuggler'],
                yearCreated: year,
              });
            }
          }

          const fallCId = pushChronicle(
            year,
            eraName,
            'faction',
            `失落王朝：${loser.name}覆滅`,
            `「${loser.name}」在${winner.name}的鐵蹄下徹底滅亡，都城「${oldCapName}」化作陰森的陷落古堡廢墟${droppedArtifactId ? `，聖物【${artifacts[droppedArtifactId].name}】從此不知所蹤` : ''}。`,
            loser.capitalHex,
            [loser.id, winner.id],
            true,
          );

          mutations[capKey] = {
            hexKey: capKey,
            biomeOverride: 'ashen_waste',
            siteOverride: {
              id: `fallen_cap_${loser.id}`,
              name: `${oldCapName}（陷落古都）`,
              type: 'ruined_keep',
              hex: loser.capitalHex,
              regionKey: '0,0',
              frontierTier: 2,
              maxDepth: 3,
              artifactId: droppedArtifactId,
              loreSummary: `紀元 ${year} 年滅亡的${RACES[loser.primaryRace].name}古王朝「${loser.name}」遺址，深處迴盪著亡魂與未竟怨念。`,
            },
            chronicleIds: [...(mutations[capKey]?.chronicleIds ?? []), fallCId],
            scarredLabel: `${loser.name}覆滅遺址`,
          };
        }
      }
    } else if (eventRoll < 0.56) {
      // 2. Titan Rampage during Pre-History!
      const titan = rng.pick(mythos.titans);
      const victimFaction = rng.pick(alive);
      titan.killCount += rng.int(12, 65);
      victimFaction.power = Math.max(15, victimFaction.power - 8);
      majorUpheavals++;

      const victimHeroName = `${rng.pick(RACES[victimFaction.primaryRace].namePrefixes)}・${rng.pick(RACES[victimFaction.primaryRace].nameSuffixes)}`;
      titan.victims.push(`遠古勇士「${victimHeroName}」（${year}年）`);

      pushChronicle(
        year,
        eraName,
        'beast',
        `巨獸肆虐：「${titan.name}」焚掠邊境`,
        `遺忘巨獸「${titan.name}」襲擊了${victimFaction.name}的遠征隊，遠古勇士「${victimHeroName}」率眾迎戰卻全軍覆沒。`,
        titan.hex,
        [victimFaction.id],
        highlights.length < 7,
      );
    } else if (eventRoll < 0.72 && factions.length < 7) {
      // 3. Faction Schism -> New Splinter Faction!
      const parent = rng.pick(alive);
      if (parent.stability < 68 || rng.chance(0.35)) {
        const newId = `faction_${factions.length}`;
        const race = RACES[parent.primaryRace];
        const newCap = {
          q: rng.int(-5, 5),
          r: rng.int(-5, 5),
        };
        const capKey = coordKey(newCap);
        if (!mutations[capKey]) {
          const newDeity = rng.pick(mythos.deities);
          const newName = `${rng.pick(['新', '叛誓', '暗', '自由', '餘燼'])}${rng.pick(race.factionNouns)}`;
          const newRuler = `${rng.pick(race.namePrefixes)}・${rng.pick(race.nameSuffixes)}`;
          const siteName = generateSiteName(rng, 'town');
          const schismId = pushChronicle(
            year,
            eraName,
            'faction',
            `教派分裂：${newName}獨立`,
            `不滿「${parent.name}」統治的${race.name}叛將「${newRuler}」率眾出走，改奉${newDeity.name}並建立「${newName}」。`,
            newCap,
            [parent.id, newId],
            highlights.length < 8,
          );
          mutations[capKey] = {
            hexKey: capKey,
            siteOverride: {
              id: `pre_cap_${newId}`,
              name: siteName,
              type: 'town',
              hex: newCap,
              regionKey: '0,0',
              factionId: newId,
              deityId: newDeity.id,
              frontierTier: 1,
              loreSummary: `紀元 ${year} 年自「${parent.name}」分裂獨立的新興據點。`,
            },
            chronicleIds: [schismId],
          };
          const rels: Record<string, number> = {};
          for (const other of factions) {
            rels[other.id] = other.id === parent.id ? -55 : rng.int(-20, 20);
            other.relations[newId] = rels[other.id];
          }
          factions.push({
            id: newId,
            name: newName,
            primaryRace: parent.primaryRace,
            patronDeityId: newDeity.id,
            ethos: rng.pick(ETHOS_LIST).id,
            ethosLabel: rng.pick(ETHOS_LIST).label,
            color: FACTION_COLORS[factions.length % FACTION_COLORS.length],
            capitalHex: newCap,
            settlementKeys: [capKey],
            rulerName: newRuler,
            foundedYear: year,
            isExtinct: false,
            parentFactionId: parent.id,
            power: rng.int(35, 55),
            stability: 65,
            relations: rels,
            playerReputation: 0,
            historyHighlights: [`紀元 ${year} 年自「${parent.name}」分裂建國。`],
          });
        }
      }
    } else if (eventRoll < 0.85) {
      // 4. Ancient Relic Sealed in a Newly Built Crypt / Dungeon
      const unplacedArtifact = creationArtifacts.find((a) => artifactHolderMap.has(a.id));
      if (unplacedArtifact && rng.chance(0.35)) {
        const oldHolderId = artifactHolderMap.get(unplacedArtifact.id)!;
        const oldHolder = factions.find((f) => f.id === oldHolderId);
        const tombHex = { q: rng.int(-5, 5), r: rng.int(-5, 5) };
        const tKey = coordKey(tombHex);
        if (!mutations[tKey]) {
          artifactHolderMap.delete(unplacedArtifact.id);
          const cryptName = generateSiteName(rng, 'catacomb');
          artifacts[unplacedArtifact.id] = appendProvenance(
            artifacts[unplacedArtifact.id],
            `紀元 ${year} 年：因過於嗜血危險，遭${oldHolder?.name ?? '遠古祭司'}封印於「${cryptName}」地底深層。`,
          );
          const cId = pushChronicle(
            year,
            eraName,
            'artifact',
            `聖物封存：【${artifacts[unplacedArtifact.id].name}】`,
            `${oldHolder?.name ?? '古王朝'}無力承受創世聖物的詛咒代價，將其深埋於「${cryptName}」(${tombHex.q},${tombHex.r})。`,
            tombHex,
            oldHolder ? [oldHolder.id] : undefined,
            true,
          );
          mutations[tKey] = {
            hexKey: tKey,
            siteOverride: {
              id: `seal_crypt_${unplacedArtifact.id}`,
              name: cryptName,
              type: 'catacomb',
              hex: tombHex,
              regionKey: '0,0',
              frontierTier: 2,
              maxDepth: 3,
              artifactId: unplacedArtifact.id,
              loreSummary: `紀元 ${year} 年專門用來封印創世聖物【${artifacts[unplacedArtifact.id].name}】的禁忌陵墓。`,
            },
            chronicleIds: [cId],
          };
          worldFacts.push({
            id: `fact_art_${unplacedArtifact.id}`,
            kind: 'artifact_clue',
            title: `被封印的創世聖物【${artifacts[unplacedArtifact.id].name}】`,
            detail: `紀元 ${year} 年，${oldHolder?.name ?? '古王朝'}因恐懼詛咒將【${artifacts[unplacedArtifact.id].name}】封印於「${cryptName}」(${tombHex.q}, ${tombHex.r}) 深層。`,
            hex: tombHex,
            artifactId: unplacedArtifact.id,
            requiredRoles: ['scholar', 'priest', 'smuggler', 'innkeeper'],
            yearCreated: year,
          });
        }
      }
    }

    // Era transition halfway through pre-history
    if (eraNumber === 1 && year >= Math.floor(years * 0.55) && majorUpheavals >= 2) {
      eraNumber = 2;
      eraName = rng.pick(['餘燼爭霸紀', '鐵血裂界紀', '灰霧星骸紀']);
      pushChronicle(
        year,
        eraName,
        'era',
        `紀元更迭：邁入「${eraName}」`,
        `歷經連年戰火、古都陷落與遺忘巨獸肆虐，世界正式告別初光時代，進入動盪的「${eraName}」。`,
        { q: 0, r: 0 },
        undefined,
        true,
      );
    }
  }

  // Guarantee at least 1 creation artifact is discoverable in a dungeon right on Day 1!
  const anyDungeonArtifact = Object.values(mutations).some((m) => m.siteOverride?.artifactId);
  if (!anyDungeonArtifact && creationArtifacts[0]) {
    const art = creationArtifacts[0];
    const h = { q: 3, r: -1 };
    const k = coordKey(h);
    const cryptName = generateSiteName(rng, 'ruined_keep');
    artifacts[art.id] = appendProvenance(
      artifacts[art.id],
      `紀元 ${Math.max(50, years - 35)} 年：於邊境動亂中失落於「${cryptName}」深層寶庫。`,
    );
    const cId = pushChronicle(
      Math.max(50, years - 35),
      eraName,
      'artifact',
      `聖物遺落：【${art.name}】`,
      `動盪年間，創世聖物【${art.name}】遺落於「${cryptName}」(${h.q},${h.r}) 深處，無數掘墓者有去無回。`,
      h,
      undefined,
      true,
    );
    mutations[k] = {
      hexKey: k,
      siteOverride: {
        id: `guaranteed_ruin_${art.id}`,
        name: cryptName,
        type: 'ruined_keep',
        hex: h,
        regionKey: '0,0',
        frontierTier: 1,
        maxDepth: 3,
        artifactId: art.id,
        loreSummary: `封存著創世聖物【${art.name}】的古王朝廢墟，深處潛伏著不死近衛。`,
      },
      chronicleIds: [cId],
    };
    worldFacts.push({
      id: `fact_art_${art.id}`,
      kind: 'artifact_clue',
      title: `失落創世聖物【${art.name}】的所在`,
      detail: `酒館與古籍流傳，創世聖物【${art.name}】埋藏於「${cryptName}」(${h.q}, ${h.r}) 的第 3 層秘寶庫中！`,
      hex: h,
      artifactId: art.id,
      requiredRoles: ['scholar', 'innkeeper', 'scout', 'smuggler', 'priest'],
      yearCreated: Math.max(50, years - 35),
    });
  }

  return {
    factions,
    mutations,
    chronicle,
    artifacts,
    worldFacts,
    highlights,
    finalYear: years + 1,
    eraNumber,
    eraName,
  };
}
