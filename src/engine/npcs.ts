import { revealBestiaryWeakness } from './bestiary';
import { compassDirection, coordKey, hexDistance, regionCoordsOf } from './hexMath';
import { RACES } from './racesAndClasses';
import { SITE_TYPE_LABELS, getRegionChunk } from './regions';
import { createRng, roll2d6 } from './rng';
import { generateCompanion, generateHeroName } from './worldGen';
import type {
  NotableNpc,
  NpcRole,
  RaceId,
  SiteDefinition,
  WorldFact,
  WorldState,
} from './types';

const ROLE_LABELS: Record<NpcRole, string> = {
  innkeeper: '酒館掌櫃',
  smith: '鐵砧鍛造匠',
  scout: '邊境斥候',
  scholar: '古籍學者',
  priest: '創世神官',
  lord: '據點領主',
  merchant: '行商巨賈',
  smuggler: '暗巷走私客',
};

const PERSONALITIES = ['沉穩世故', '多疑貪婪', '豪爽嗜酒', '悲觀宿命', '狂熱虔誠', '冷幽默毒舌'];

function siteRolesFor(type: SiteDefinition['type']): NpcRole[] {
  if (type === 'citadel') return ['lord', 'smith', 'scholar', 'innkeeper'];
  if (type === 'town') return ['innkeeper', 'merchant', 'scout', 'smuggler'];
  if (type === 'village') return ['innkeeper', 'scout', 'priest'];
  return ['scout', 'smuggler'];
}

export function getSiteNpcs(world: WorldState, site: SiteDefinition): NotableNpc[] {
  const rng = createRng(`${world.seed}::npcs::${site.id}`);
  const faction = world.factions.find((f) => f.id === site.factionId);
  const roles = siteRolesFor(site.type);

  return roles.map((role, idx) => {
    const npcId = `npc_${site.id}_${role}_${idx}`;
    const existing = world.notableNpcs[npcId];
    if (existing) return existing;

    // Pick race: mostly local faction race, with cosmopolitan exotic visitors!
    const allRaces = Object.keys(RACES) as RaceId[];
    const race: RaceId =
      faction && rng.chance(0.65)
        ? faction.primaryRace
        : role === 'smuggler'
          ? rng.pick(['goblin', 'kenku', 'human'] as RaceId[])
          : role === 'scholar'
            ? rng.pick(['elf', 'kenku', 'hollowforged', 'human'] as RaceId[])
            : rng.pick(allRaces);

    const raceDef = RACES[race];
    const age = rng.int(raceDef.startingAgeRange[0] + 6, Math.max(raceDef.startingAgeRange[1] + 15, 35));
    const attitude = Math.max(
      -40,
      Math.min(
        80,
        (faction?.playerReputation ?? 0) * 0.5 +
          (role === 'smuggler' ? world.hero.reputation.dread * 0.6 : world.hero.reputation.honor * 0.4) +
          rng.int(-8, 12),
      ),
    );

    return {
      id: npcId,
      name: generateHeroName(rng, race),
      race,
      role,
      roleLabel: ROLE_LABELS[role],
      personality: rng.pick(PERSONALITIES),
      siteId: site.id,
      siteName: site.name,
      hex: { ...site.hex },
      factionId: faction?.id,
      age,
      lifespan: raceDef.lifespan,
      alive: true,
      attitude: Math.round(attitude),
      metGenerations: [],
      rememberedHeroNames: [],
      sharedFactIds: [],
      recruitable: role === 'scout' || role === 'smuggler' || rng.chance(0.25),
    };
  });
}

export function ensurePersistentNpc(world: WorldState, npc: NotableNpc): NotableNpc {
  const existing = world.notableNpcs[npc.id];
  const target = existing ?? { ...npc };
  if (!target.metGenerations.includes(world.hero.generation)) {
    target.metGenerations = [...target.metGenerations, world.hero.generation];
  }
  if (!target.rememberedHeroNames.includes(world.hero.name)) {
    target.rememberedHeroNames = [...target.rememberedHeroNames, world.hero.name];
  }
  world.notableNpcs[target.id] = target;
  return target;
}

/**
 * Epistemic Filter: Finds a REAL WorldFact that this NPC reasonably knows
 * AND the player has NOT learned yet. If all local worldFacts are exhausted,
 * dynamically pulls a genuine site/secret from an adjacent unexplored 16x16 outer Region Chunk!
 */
export function gatherUnknownFactForNpc(world: WorldState, npc: NotableNpc): WorldFact | null {
  // 1. Check existing worldFacts not yet in playerKnowledge
  const unseen = world.worldFacts.filter((f) => !world.playerKnowledge[f.id]);
  const roleMatched = unseen.find(
    (f) => !f.requiredRoles || f.requiredRoles.includes(npc.role),
  );
  if (roleMatched) return roleMatched;
  if (unseen.length > 0) return unseen[0];

  // 2. Pull a fresh real fact from an adjacent or nearby outer 16x16 Region Chunk!
  const { rx, ry } = regionCoordsOf(npc.hex.q, npc.hex.r);
  const candidateOffsets = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, -1],
    [-1, 1],
    [2, 0],
    [0, 2],
    [-2, 0],
    [0, -2],
  ];

  for (const [dx, dy] of candidateOffsets) {
    const chunk = getRegionChunk(world, rx + dx, ry + dy);
    for (const site of chunk.sites) {
      const factId = `fact_region_site_${site.id}`;
      if (world.playerKnowledge[factId]) continue;
      if (world.discovered[coordKey(site.hex)]) continue;

      const dist = hexDistance(world.hero.hex, site.hex);
      const dir = compassDirection(world.hero.hex, site.hex);
      const typeLabel = SITE_TYPE_LABELS[site.type].name;
      const fact: WorldFact = {
        id: factId,
        kind: 'site_location',
        title: `邊境秘聞：「${site.name}」（${typeLabel}）`,
        detail: `往${dir}跋涉約 ${dist} 格，在「${chunk.name}」的座標 (${site.hex.q}, ${site.hex.r}) 隱藏著一座${typeLabel}「${site.name}」——${site.loreSummary}`,
        hex: { ...site.hex },
        regionKey: chunk.regionKey,
        yearCreated: world.year,
      };
      world.worldFacts.push(fact);
      return fact;
    }
  }

  return null;
}

export interface NpcInteractionResult {
  headline: string;
  dialogue: string;
  systemNote: string;
  revealedFact?: WorldFact;
  rollSummary?: string;
}

export type NpcActionKind =
  | 'ask_unknown'
  | 'ask_history'
  | 'persuade'
  | 'bribe'
  | 'intimidate'
  | 'personal_favor'
  | 'recruit';

export function performNpcAction(
  world: WorldState,
  npcInput: NotableNpc,
  action: NpcActionKind,
): NpcInteractionResult {
  const npc = ensurePersistentNpc(world, npcInput);
  const rng = createRng(`${world.seed}::npc_act::${npc.id}::${world.totalDaysElapsed}::${action}::${npc.sharedFactIds.length}`);
  const raceName = RACES[npc.race].name;

  if (!npc.alive) {
    return {
      headline: `${npc.name}已不在人世`,
      dialogue: '酒館裡的人嘆了口氣，說這位昔日熟人已在數年前逝世。',
      systemNote: '歲月無情，這位居民已化作歷史。',
    };
  }

  // 1. Ask for Unknown Lore / Leads (Epistemic Filter!)
  if (action === 'ask_unknown') {
    if (npc.attitude < -10 && !npc.bribed) {
      return {
        headline: `${npc.name}冷眼防備`,
        dialogue: `「我憑什麼把值錢的秘密白白告訴你這種外來者？要嘛掏點金幣打點，要嘛先證明你的本事！」`,
        systemNote: '對方態度冷淡，請嘗試「賄賂（15 金）」、「說服」或「威嚇」。',
      };
    }

    const fact = gatherUnknownFactForNpc(world, npc);
    if (!fact) {
      return {
        headline: `${npc.name}已傾囊相授`,
        dialogue: `「這片大陸周邊的秘聞你差不多都打聽光了，往更遠的新區域板塊走走，找當地的老居民聊吧。」`,
        systemNote: '此區域附近已知線索皆已揭露。',
      };
    }

    world.playerKnowledge[fact.id] = true;
    npc.sharedFactIds = [...npc.sharedFactIds, fact.id];
    npc.attitude = Math.min(100, npc.attitude + 3);

    const unlocks: string[] = [];
    if (fact.hex) {
      const k = coordKey(fact.hex);
      world.markedHexes[k] = fact.title;
      unlocks.push(`地圖已標記座標 (${fact.hex.q}, ${fact.hex.r})`);
    }
    if (fact.beastId) {
      const unlocked = revealBestiaryWeakness(world, fact.beastId);
      if (unlocked) {
        unlocks.push('怪物圖鑑已解鎖該巨獸的致命弱點！');
      }
    }

    return {
      headline: `獲得未知情報：${fact.title}`,
      dialogue: `「別跟別人說是我透漏的……」${raceName}${npc.roleLabel}${npc.name}壓低聲音說道：「${fact.detail}」`,
      systemNote: unlocks.length > 0 ? unlocks.join(' ｜ ') : '已記錄至你的世界情報庫。',
      revealedFact: fact,
    };
  }

  // 2. Ask about World History / Wars / Cross-Generation Ancestor Memories!
  if (action === 'ask_history') {
    // Check if this long-lived NPC met a PREVIOUS generation hero!
    const pastHero = world.ancestors.find((anc) =>
      npc.rememberedHeroNames.includes(anc.name),
    );
    if (pastHero) {
      const deathText = pastHero.deathCause
        ? `聽說後來在紀元 ${pastHero.deathYear} 年「${pastHero.deathCause}」`
        : '後來消失在荒野的傳說裡';
      return {
        headline: `跨世代重逢：${npc.name}認出了你的血脈與名號`,
        dialogue: `老${raceName}${npc.name}（現年 ${npc.age} 歲）渾濁的雙眼忽然一亮：「等等……你身上有股熟悉的氣息！我在紀元 ${pastHero.deathYear ?? world.year - 20} 年前後見過第 ${pastHero.generation} 世代的『${pastHero.name}』！${deathText}……沒想到活了這麼多年，還能再見到接續這段史詩的人。」`,
        systemNote: `長壽居民的跨世代記憶觸發！好感度 +6。`,
      };
    }

    const activeWar = world.wars.find((w) => w.status === 'active');
    if (activeWar) {
      const atk = world.factions.find((f) => f.id === activeWar.attackerId);
      const def = world.factions.find((f) => f.id === activeWar.defenderId);
      return {
        headline: `戰火密談：${activeWar.name}`,
        dialogue: `「世道要大亂了！」${npc.name}搖頭嘆道：「${atk?.name ?? '進犯軍'}正與${def?.name ?? '守軍'}在 (${activeWar.frontHex.q}, ${activeWar.frontHex.r}) 血戰，目標直指「${activeWar.targetSiteName}」！戰區的乾糧與繃帶都快漲成天價了。」`,
        systemNote: `戰線座標 (${activeWar.frontHex.q}, ${activeWar.frontHex.r}) 已標記於地圖。`,
      };
    }

    const recentChron = world.chronicle[world.chronicle.length - 1];
    return {
      headline: `${npc.name}談論近期世局`,
      dialogue: `「現在是『${world.era.name}』（${world.era.modifierLabel}）。大家酒館裡都在議論『${recentChron?.title ?? '邊境異動'}』——${recentChron?.summary ?? '遠方的荒野正蠢蠢欲動。'}」`,
      systemNote: '你掌握了當地勢力與時代脈動。',
    };
  }

  // 3. Persuade (2d6 + Charm)
  if (action === 'persuade') {
    const roll = roll2d6(rng);
    const total = roll.total + Math.floor(world.hero.stats.charm / 2);
    const rollSummary = `魅力檢定 2d6(${roll.d1}+${roll.d2}) + ${Math.floor(world.hero.stats.charm / 2)} = ${total}`;
    if (total >= 10) {
      npc.attitude = Math.min(100, npc.attitude + 18);
      npc.bribed = true;
      world.hero.reputation.honor += 3;
      const fact = gatherUnknownFactForNpc(world, npc);
      if (fact) {
        world.playerKnowledge[fact.id] = true;
        npc.sharedFactIds = [...npc.sharedFactIds, fact.id];
        if (fact.hex) world.markedHexes[coordKey(fact.hex)] = fact.title;
        if (fact.beastId) revealBestiaryWeakness(world, fact.beastId);
      }
      return {
        headline: `大成功！說服了 ${npc.name}`,
        dialogue: fact
          ? `「你說得在理，我信你一次。」${npc.name}徹底敞開心扉：「${fact.detail}」`
          : `「和你交談真痛快！以後在這座聚落有什麼需要儘管開口。」`,
        systemNote: `好感度 +18，榮耀 +3${fact ? '，並免費揭露一條機密情報！' : '。'}`,
        revealedFact: fact ?? undefined,
        rollSummary,
      };
    }
    if (total >= 7) {
      npc.attitude = Math.min(100, npc.attitude + 8);
      npc.bribed = true;
      return {
        headline: `說服奏效（代價成功）`,
        dialogue: `「好吧，看在你是個講道理的冒險者份上，我願意跟你聊聊。」`,
        systemNote: '對方卸下防備（好感度 +8），現在可以向他打聽未知情報了。',
        rollSummary,
      };
    }
    npc.attitude = Math.max(-50, npc.attitude - 8);
    return {
      headline: `說服失利`,
      dialogue: `「少拿那些冠冕堂皇的話來糊弄我！沒事就別擋路。」`,
      systemNote: '對方態度惡化（好感度 -8）。',
      rollSummary,
    };
  }

  // 4. Bribe (15 Gold)
  if (action === 'bribe') {
    if (world.hero.gold < 15) {
      return {
        headline: '金幣不足',
        dialogue: `「口袋空空就想套消息？至少掏出 15 枚金幣再來！」`,
        systemNote: '賄賂需要 15 金幣。',
      };
    }
    world.hero.gold -= 15;
    npc.bribed = true;
    npc.attitude = Math.min(100, npc.attitude + 12);
    const fact = gatherUnknownFactForNpc(world, npc);
    if (fact) {
      world.playerKnowledge[fact.id] = true;
      npc.sharedFactIds = [...npc.sharedFactIds, fact.id];
      if (fact.hex) world.markedHexes[coordKey(fact.hex)] = fact.title;
      if (fact.beastId) revealBestiaryWeakness(world, fact.beastId);
    }
    return {
      headline: `金幣開道：${npc.name}收下打點`,
      dialogue: fact
        ? `${npc.name}熟練地把金幣滑進袖口，湊近低語：「${fact.detail}」`
        : `${npc.name}笑著收下金幣：「謝啦，以後在這兒我罩著你！」`,
      systemNote: `花費 15 金幣，好感度 +12${fact ? '，立即解鎖機密情報！' : '。'}`,
      revealedFact: fact ?? undefined,
    };
  }

  // 5. Intimidate (2d6 + Might -> Dread!)
  if (action === 'intimidate') {
    const roll = roll2d6(rng);
    const total = roll.total + Math.floor(world.hero.stats.might / 2) + (world.hero.reputation.dread >= 20 ? 1 : 0);
    const rollSummary = `威嚇檢定 2d6(${roll.d1}+${roll.d2}) + 武勇加值 = ${total}`;
    world.hero.reputation.dread += 6;
    world.hero.reputation.honor = Math.max(0, world.hero.reputation.honor - 3);
    if (total >= 8) {
      npc.bribed = true;
      npc.attitude = Math.max(-50, npc.attitude - 15);
      const fact = gatherUnknownFactForNpc(world, npc);
      if (fact) {
        world.playerKnowledge[fact.id] = true;
        npc.sharedFactIds = [...npc.sharedFactIds, fact.id];
        if (fact.hex) world.markedHexes[coordKey(fact.hex)] = fact.title;
        if (fact.beastId) revealBestiaryWeakness(world, fact.beastId);
      }
      return {
        headline: `冷酷威嚇奏效！`,
        dialogue: fact
          ? `${npc.name}臉色發白，顫抖著說出秘密：「別殺我！我全說……${fact.detail}」`
          : `${npc.name}嚇得連連後退，塞給你幾枚保命錢求你離開！`,
        systemNote: `惡名 +6（高惡名將開啟黑市交易！），好感度 -15${fact ? '，強行逼出機密情報！' : '。'}`,
        revealedFact: fact ?? undefined,
        rollSummary,
      };
    }
    npc.attitude = Math.max(-50, npc.attitude - 25);
    return {
      headline: `威嚇反遭怒斥`,
      dialogue: `「你當我是嚇大的嗎？滾出這裡，否則我叫衛兵把你掛上城牆！」`,
      systemNote: '惡名 +6，當地勢力與對方好感驟降。',
      rollSummary,
    };
  }

  // 6. Personal Favor Quest
  if (action === 'personal_favor') {
    if (npc.personalFavorIssued) {
      return {
        headline: '私人請託已接取',
        dialogue: `「我剛才拜託你的事就勞你費心了，平安歸來！」`,
        systemNote: '這位居民已經發布過他的私人請託。',
      };
    }
    const fact = gatherUnknownFactForNpc(world, npc);
    const targetHex = fact?.hex ?? {
      q: npc.hex.q + rng.pick([-3, -2, 2, 3]),
      r: npc.hex.r + rng.pick([-2, 2, 3]),
    };
    const targetName = fact?.title ?? `${npc.siteName}近郊荒野危地`;
    const questId = `quest_npc_${npc.id}_${world.year}`;
    world.quests.push({
      id: questId,
      title: `${npc.name}的私人請託`,
      description: `${raceName}${npc.roleLabel}${npc.name}私下拜託你前往 (${targetHex.q}, ${targetHex.r}) 調查「${targetName}」並帶回消息或戰利品。`,
      kind: 'personal_favor',
      factionId: npc.factionId,
      giverNpcId: npc.id,
      targetHex,
      targetName,
      rewardGold: 55 + rng.int(10, 35),
      rewardRenown: 12,
      completed: false,
      issuedYear: world.year,
    });
    world.markedHexes[coordKey(targetHex)] = `請託：${npc.name}`;
    npc.personalFavorIssued = true;
    return {
      headline: `接獲私人委託：${npc.name}的請託`,
      dialogue: `「這件事我不方便張貼上官府懸賞板……拜託你走一趟 (${targetHex.q}, ${targetHex.r})，報酬絕不會虧待你！」`,
      systemNote: `已新增個人委託並於地圖標記座標 (${targetHex.q}, ${targetHex.r})。`,
    };
  }

  // 7. Recruit into Companion Slot!
  if (action === 'recruit') {
    if (!npc.recruitable) {
      return {
        headline: `${npc.name}無法同行`,
        dialogue: `「我還得守著這兒的生計呢，沒辦法跟你一起去送死。不過酒館裡常有想賺命錢的斥候與傭兵。」`,
        systemNote: '此居民無法招募，請找斥候、走私客或透過酒館招募板雇傭隨從。',
      };
    }
    const activeComps = world.hero.companions.filter((c) => c.alive && !c.deserted);
    if (activeComps.length >= 2) {
      return {
        headline: '隨從人數已滿（最多 2 名）',
        dialogue: `「你身邊已經有兩位好手同行了，再多一個人只會分薄乾糧與戰利品。」`,
        systemNote: '隊伍最多同時攜帶 2 名存活隨從。',
      };
    }
    const comp = generateCompanion(
      rng,
      npc.race,
      npc.factionId,
      Math.max(1, Math.floor(world.hero.level / 2)),
      world.hero.classId === 'sellsword',
    );
    comp.name = npc.name;
    comp.historyNote = `原本在「${npc.siteName}」擔任${npc.roleLabel}，因結識「${world.hero.name}」決定一同踏入險境。`;
    if (world.hero.classId === 'sellsword') {
      comp.loyalty = Math.min(100, comp.loyalty + 15);
    }
    if (world.hero.gold < comp.hireCost) {
      return {
        headline: `招募金不足（需要 ${comp.hireCost} 金幣）`,
        dialogue: `「想找我提著腦袋跟你鑽地城？至少先付 ${comp.hireCost} 枚金幣安家費！」`,
        systemNote: `目前金幣：${world.hero.gold} / 需要：${comp.hireCost}。`,
      };
    }
    world.hero.gold -= comp.hireCost;
    comp.upkeepPaidDay = world.totalDaysElapsed;
    world.hero.companions.push(comp);
    npc.recruitable = false;
    return {
      headline: `具名隨從入隊：${comp.name}（${RACES[comp.race].name}・${comp.roleLabel}）`,
      dialogue: `「成交！只要別拖欠賞錢、別讓我白白送死，我的刀與眼睛就歸你差遣！」`,
      systemNote: `花費 ${comp.hireCost} 金幣招募隨從（忠誠度 ${comp.loyalty}，特質：${comp.trait}）。`,
    };
  }

  return {
    headline: npc.name,
    dialogue: '「願神祇看顧你的旅途。」',
    systemNote: '',
  };
}

/**
 * Ages all persistent NPCs during multi-decade generational time-skips.
 * Short-lived races pass away naturally; long-lived Elves, Dwarves & Hollowforged
 * survive to remember your past heroes!
 */
export function ageAndEvolveNpcs(world: WorldState, yearsPassed: number): string[] {
  const summaries: string[] = [];
  for (const npc of Object.values(world.notableNpcs)) {
    if (!npc.alive) continue;
    npc.age += yearsPassed;
    if (npc.lifespan !== null && npc.age >= npc.lifespan) {
      npc.alive = false;
      summaries.push(
        `昔日於「${npc.siteName}」結識的${RACES[npc.race].name}${npc.roleLabel}「${npc.name}」在漫長歲月中壽終正寢。`,
      );
    }
  }
  return summaries;
}
