import { coordKey } from './hexMath';
import { WEAPON_FAMILY_LABELS, appendProvenance } from './items';
import { getHeroTitleDisplay } from './magicAndEconomy';
import { ageAndEvolveNpcs } from './npcs';
import { CLASSES, CLASS_LIST, RACES, RACE_LIST } from './racesAndClasses';
import { createRng } from './rng';
import { addChronicle, pushLog, runMacroWorldTick } from './simulation';
import { buildPersonalVow, createHero, generateHeroName, revealAround } from './worldGen';
import { generateLocalZone } from './zoneGen';
import type {
  ClassId,
  HeirCandidate,
  Hero,
  RaceId,
  SuccessionSummary,
  WeaponFamily,
  WorldState,
} from './types';

export function concludeHeroJourney(
  world: WorldState,
  reason: 'fallen' | 'corrupted' | 'aged' | 'retired',
  causeDetail?: string,
): SuccessionSummary {
  const hero = world.hero;
  const rng = createRng(`${world.seed}::legacy::gen${hero.generation}::${world.year}`);

  hero.status = reason;
  hero.deathYear = world.year;
  hero.deathHex = { ...hero.hex };
  hero.deathCause =
    causeDetail ??
    (reason === 'fallen'
      ? '於荒野血戰中壯烈犧牲'
      : reason === 'corrupted'
        ? '深淵腐化破百，理智徹底崩毀化為魔頭'
        : reason === 'aged'
          ? `享年 ${hero.age} 歲，於漫長征途中壽終正寢`
          : `於紀元 ${world.year} 年功成引退、鑄碑傳承`);

  const hKey = coordKey(hero.hex);

  // 1. Carve permanent history onto the map!
  if (reason === 'corrupted') {
    const cEntry = addChronicle(world, {
      category: 'death',
      title: `悲劇墮落：第 ${hero.generation} 世代「${hero.name}」化身魔頭`,
      summary: `${RACES[hero.race].name}${CLASSES[hero.classId].name}「${hero.name}」無法承受深淵腐化，在 (${hero.hex.q}, ${hero.hex.r}) 築起墮落黑堡，成為後世必須討伐的夢魘！`,
      hex: hero.hex,
      heroId: hero.id,
    });
    world.mutations[hKey] = {
      hexKey: hKey,
      biomeOverride: 'crystal_rift',
      siteOverride: {
        id: `corrupted_hero_${hero.id}`,
        name: `墮落者「${hero.name}」黑堡`,
        type: 'corrupted_citadel',
        hex: { ...hero.hex },
        regionKey: '0,0',
        frontierTier: 3,
        heroId: hero.id,
        loreSummary: `第 ${hero.generation} 世代英雄「${hero.name}」於紀元 ${world.year} 年墮落而成的禁忌黑堡，其本人緊握【${hero.weapon.name}】徘徊其間。`,
      },
      chronicleIds: [cEntry.id],
      scarredLabel: `墮落先祖：${hero.name}`,
    };
    world.threats.push({
      id: `threat_corrupted_${hero.id}`,
      name: `墮落先祖之災：${hero.name}`,
      archetype: 'corrupted_hero',
      nemesisName: `墮落先祖・${hero.name}`,
      hex: { ...hero.hex },
      clock: 1,
      maxClock: 8,
      severity: 4,
      rootCauseChronicleId: cEntry.id,
      status: 'active',
      description: `昔日英雄「${hero.name}」化作深淵魔頭，正自 (${hero.hex.q}, ${hero.hex.r}) 散播腐化！`,
    });
  } else if (reason === 'retired') {
    const savedVault = Math.round(hero.gold * 0.6);
    world.legacyVaultGold += savedVault;
    const cEntry = addChronicle(world, {
      category: 'hero',
      title: `功成封筆：第 ${hero.generation} 世代「${hero.name}」鑄碑引退`,
      summary: `${getHeroTitleDisplay(hero)}「${hero.name}」（${RACES[hero.race].name}，${hero.age} 歲）結束傳奇旅途，於 (${hero.hex.q}, ${hero.hex.r}) 鑄造紀念碑並留下 ${savedVault} 金幣遺產基金給後人。`,
      hex: hero.hex,
      heroId: hero.id,
    });
    if (!world.mutations[hKey] || world.mutations[hKey].siteOverride?.type === 'battlefield') {
      world.mutations[hKey] = {
        hexKey: hKey,
        siteOverride: {
          id: `monument_${hero.id}`,
          name: `${hero.name}傳奇紀念碑`,
          type: 'hero_monument',
          hex: { ...hero.hex },
          regionKey: '0,0',
          frontierTier: 1,
          heroId: hero.id,
          loreSummary: `紀念第 ${hero.generation} 世代英雄「${hero.name}」（斬敵 ${hero.kills}、攻略地下城 ${hero.dungeonsCleared}）的巍峨石碑。`,
        },
        chronicleIds: [cEntry.id],
      };
    }
  } else {
    // Fallen in battle or died of old age -> Permanent Ancestor Tomb with their weapon!
    hero.weapon = appendProvenance(
      { ...hero.weapon, isHeirloom: true },
      `紀元 ${world.year} 年：隨主人「${hero.name}」長眠於 (${hero.hex.q}, ${hero.hex.r}) 的英雄古墓。`,
    );
    const cEntry = addChronicle(world, {
      category: 'death',
      title: `英雄殞落：第 ${hero.generation} 世代「${hero.name}」長眠荒野`,
      summary: `${RACES[hero.race].name}${CLASSES[hero.classId].name}「${hero.name}」於紀元 ${world.year} 年${hero.deathCause}。其遺骸與武器【${hero.weapon.name}】永留於 (${hero.hex.q}, ${hero.hex.r})。`,
      hex: hero.hex,
      heroId: hero.id,
    });

    // Only place tomb if not overwriting main citadel at (0,0)
    const tombHex = hKey === '0,0' ? { q: 1, r: 0 } : { ...hero.hex };
    const tKey = coordKey(tombHex);
    world.mutations[tKey] = {
      hexKey: tKey,
      siteOverride: {
        id: `tomb_${hero.id}`,
        name: `${hero.name}之古墓`,
        type: 'ancestor_tomb',
        hex: tombHex,
        regionKey: '0,0',
        frontierTier: 1,
        heroId: hero.id,
        loreSummary: `第 ${hero.generation} 世代「${hero.name}」的長眠古墓（${hero.deathCause}），棺中仍封存【${hero.weapon.name}】。`,
      },
      chronicleIds: [cEntry.id],
      scarredLabel: `先祖古墓：${hero.name}`,
    };

    world.worldFacts.push({
      id: `fact_tomb_${hero.id}`,
      kind: 'ancestor_lore',
      title: `先祖古墓：「${hero.name}」的長眠地`,
      detail: `酒館吟遊詩人傳唱，第 ${hero.generation} 世代「${hero.name}」死於「${hero.deathCause}」，其古墓與傳家武器【${hero.weapon.name}】就在座標 (${tombHex.q}, ${tombHex.r})！`,
      hex: tombHex,
      yearCreated: world.year,
    });
  }

  // Archive fallen/retired hero into ancestors list
  const archivedHero: Hero = JSON.parse(JSON.stringify(hero));
  world.ancestors.push(archivedHero);

  // Clear active overlays
  world.activeCombat = null;
  world.activeDelve = null;
  world.activeEncounter = null;
  world.activeNpcId = null;

  // 2. Time-Skip World Evolution (15-35 years!)
  const fromYear = world.year;
  const yearsSkipped = rng.int(16, 34);
  world.year += yearsSkipped;
  world.totalDaysElapsed += yearsSkipped * 360;

  const worldChanges: string[] = [];
  const npcNews = ageAndEvolveNpcs(world, yearsSkipped);
  worldChanges.push(...npcNews.slice(0, 3));

  const macroSteps = Math.max(3, Math.floor(yearsSkipped / 7));
  for (let i = 0; i < macroSteps; i++) {
    runMacroWorldTick(world, worldChanges, i + 50);
  }
  if (worldChanges.length === 0) {
    worldChanges.push(
      `這 ${yearsSkipped} 年間，各異質種族勢力在暗處重整軍備，舊世代的故事逐漸化為酒館中的傳說歌謠。`,
    );
  }

  // 3. Generate 3 Next-Generation Heir Candidates!
  const candidates: HeirCandidate[] = [];
  const survivingCompanion = archivedHero.companions.find((c) => c.alive && !c.deserted);

  // Candidate 1: Surviving Companion inherits the mantle! (OR Bloodline Disciple)
  if (survivingCompanion) {
    const cls: ClassId =
      survivingCompanion.role === 'guard'
        ? 'vanguard'
        : survivingCompanion.role === 'scout'
          ? 'ranger'
          : survivingCompanion.role === 'herbalist'
            ? 'templar'
            : survivingCompanion.role === 'arcanist'
              ? 'arcanist'
              : 'sellsword';
    const wpn: WeaponFamily = CLASSES[cls].preferredWeapon;
    candidates.push({
      id: `heir_comp_${survivingCompanion.id}`,
      name: survivingCompanion.name,
      race: survivingCompanion.race,
      classId: cls,
      weaponFamily: wpn,
      originTitle: `【倖存隨從接班】昔日戰友`,
      originNote: `曾與第 ${archivedHero.generation} 世代「${archivedHero.name}」並肩作戰的倖存${RACES[survivingCompanion.race].name}${survivingCompanion.roleLabel}，帶著對前主的記憶與部分遺產接過火炬！`,
      isSurvivingCompanion: true,
      sourceCompanionId: survivingCompanion.id,
      inheritedItem: reason === 'retired' ? archivedHero.weapon : undefined,
      startingGoldBonus: Math.min(80, Math.round(world.legacyVaultGold * 0.5)) + 20,
      startingHonor: Math.round(archivedHero.reputation.honor * 0.45),
      startingDread: Math.round(archivedHero.reputation.dread * 0.45),
      vowPreview: `追尋前主「${archivedHero.name}」的遺志或古墓`,
    });
  } else {
    const discClass = rng.pick(CLASS_LIST).id;
    const discWpn = archivedHero.weapon.weaponFamily ?? CLASSES[discClass].preferredWeapon;
    candidates.push({
      id: `heir_blood_${world.year}`,
      name: generateHeroName(rng, archivedHero.race),
      race: archivedHero.race,
      classId: discClass,
      weaponFamily: discWpn,
      originTitle: `【血脈／學派傳人】繼承恩怨`,
      originNote: `聽著第 ${archivedHero.generation} 世代「${archivedHero.name}」的傳說長大的${RACES[archivedHero.race].name}後人，繼承前代一半名聲與遺產基金！`,
      inheritedItem: reason === 'retired' ? archivedHero.weapon : undefined,
      startingGoldBonus: Math.min(100, Math.round(world.legacyVaultGold * 0.6)) + 15,
      startingHonor: Math.round(archivedHero.reputation.honor * 0.5),
      startingDread: Math.round(archivedHero.reputation.dread * 0.5),
      vowPreview: '承接家族名號、重探先祖足跡或尋回聖物',
    });
  }

  // Candidate 2: Rising Faction Champion (different exotic race!)
  const livingFaction = rng.pick(world.factions.filter((f) => !f.isExtinct));
  const c2Race: RaceId = livingFaction?.primaryRace ?? rng.pick(RACE_LIST).id;
  const c2Class = rng.pick(CLASS_LIST).id;
  const c2Wpn = rng.pick(['sword', 'axe', 'bow', 'dagger', 'staff'] as WeaponFamily[]);
  candidates.push({
    id: `heir_faction_${world.year}`,
    name: generateHeroName(rng, c2Race),
    race: c2Race,
    classId: c2Class,
    weaponFamily: c2Wpn,
    originTitle: `【當代勢力出身】${livingFaction?.name ?? '邊境王國'}`,
    originNote: `紀元 ${world.year} 年「${livingFaction?.name ?? '邊境'}」推派的${RACES[c2Race].name}${CLASSES[c2Class].name}，配備${WEAPON_FAMILY_LABELS[c2Wpn].name}與軍資。`,
    startingGoldBonus: 35,
    startingHonor: 10,
    startingDread: 0,
    vowPreview: '為所屬時代與勢力解決危機或討伐巨獸',
  });

  // Candidate 3: Exotic Frontier Outcast / Hollowforged / Goblin / Kenku wildcard!
  const exoticPool: RaceId[] = ['goblin', 'kenku', 'lizardfolk', 'ashborn', 'hollowforged', 'dwarf', 'elf'];
  const c3Race = rng.pick(exoticPool);
  const c3Class = rng.pick(CLASS_LIST).id;
  const c3Wpn = rng.pick(['sword', 'axe', 'bow', 'dagger', 'staff'] as WeaponFamily[]);
  candidates.push({
    id: `heir_exotic_${world.year}`,
    name: generateHeroName(rng, c3Race),
    race: c3Race,
    classId: c3Class,
    weaponFamily: c3Wpn,
    originTitle: `【異鄉怪客】不受舊世代束縛`,
    originNote: `來自遠方邊疆的${RACES[c3Race].name}${CLASSES[c3Class].name}，帶著獨特天賦與全新視角踏入這座已歷經數百年滄桑的世界。`,
    startingGoldBonus: 20,
    startingHonor: 0,
    startingDread: c3Race === 'goblin' || c3Race === 'kenku' ? 12 : 0,
    vowPreview: '自由探索未知板塊、掘墓尋寶或挑戰遺忘巨獸',
  });

  const elegy = `第 ${archivedHero.generation} 世代・${RACES[archivedHero.race].name}${CLASSES[archivedHero.classId].name}「${archivedHero.name}」於紀元 ${fromYear} 年畫下句點（${archivedHero.deathCause}）。其一生斬敵 ${archivedHero.kills} 名、深入攻克 ${archivedHero.dungeonsCleared} 座地下城，留下 ${archivedHero.scars.length} 道永恆傷疤。世界未曾停歇，轉眼已躍過 ${yearsSkipped} 年來到紀元 ${world.year} 年……`;

  const summary: SuccessionSummary = {
    fallenHero: archivedHero,
    yearsSkipped,
    fromYear,
    toYear: world.year,
    elegy,
    worldChanges: worldChanges.slice(0, 6),
    candidates,
  };

  world.succession = summary;
  world.worldMode = 'succession';
  return summary;
}

export function selectHeirAndContinue(
  world: WorldState,
  candidateId: string,
  customName?: string,
): Hero {
  const succ = world.succession;
  const candidate = succ?.candidates.find((c) => c.id === candidateId) ?? succ?.candidates[0];
  const nextGen = world.ancestors.length + 1;
  const rng = createRng(`${world.seed}::spawn_gen${nextGen}::${world.year}`);

  const race: RaceId = candidate?.race ?? 'human';
  const classId: ClassId = candidate?.classId ?? 'vanguard';
  const weaponFamily: WeaponFamily = candidate?.weaponFamily ?? 'sword';
  const name = customName?.trim() || candidate?.name || generateHeroName(rng, race);
  const vow = buildPersonalVow(rng, world);

  const newHero = createHero(rng, {
    name,
    generation: nextGen,
    race,
    classId,
    weaponFamily,
    year: world.year,
    startHex: { q: 0, r: 0 },
    originNote: candidate?.originNote ?? `紀元 ${world.year} 年踏入世界的新冒險者。`,
    vow,
    bonusGold: candidate?.startingGoldBonus ?? 15,
    honor: candidate?.startingHonor ?? 0,
    dread: candidate?.startingDread ?? 0,
    inheritedItem: candidate?.inheritedItem,
  });

  if (candidate && candidate.startingGoldBonus > 0 && world.legacyVaultGold > 0) {
    world.legacyVaultGold = Math.max(0, world.legacyVaultGold - Math.round(world.legacyVaultGold * 0.5));
  }

  world.hero = newHero;
  world.succession = null;
  world.worldMode = 'adventuring';
  world.viewMode = 'local';
  world.localZone = generateLocalZone(world, newHero.hex, 0);
  world.discovered = revealAround(world.discovered, newHero.hex, RACES[newHero.race].visionRadius);
  if (vow.targetHex) {
    world.markedHexes[coordKey(vow.targetHex)] = `命願：${vow.targetName}`;
  }

  addChronicle(world, {
    category: 'hero',
    title: `第 ${nextGen} 世代啟程：${newHero.name}`,
    summary: `${RACES[race].name}${CLASSES[classId].name}「${newHero.name}」於紀元 ${world.year} 年接過歷史火炬，立下命願：${vow.title}。`,
    hex: newHero.hex,
    heroId: newHero.id,
  });

  pushLog(
    world,
    `新世代降臨：第 ${nextGen} 世代「${newHero.name}」`,
    `歷經 ${succ?.yearsSkipped ?? 20} 年滄桑，世界已來到紀元 ${world.year} 年（${world.era.name}）。前代留下的古墓、神話遺跡與活體長壽居民，正等待你的到來！`,
    'legacy',
  );

  return newHero;
}

export function enterLegendsMode(world: WorldState): void {
  world.worldMode = 'legends';
}

export function resumeAdventureFromLegends(world: WorldState): void {
  if (world.hero.status !== 'active' && world.succession) {
    world.worldMode = 'succession';
  } else if (world.hero.status !== 'active') {
    concludeHeroJourney(world, 'retired', '自傳說模式再度喚醒新世代');
  } else {
    world.worldMode = 'adventuring';
  }
}

/**
 * Exports the entire world from Creation Myth to current Year as a complete,
 * standalone Traditional Chinese Markdown Chronicle Book!
 */
export function exportChronicleMarkdown(world: WorldState): string {
  const lines: string[] = [];
  lines.push(`# 《${world.mythos.worldName}・無盡編年史》`);
  lines.push('');
  lines.push(`> **世界種子**：\`${world.seed}\` ｜ **當前紀年**：紀元 ${world.year} 年（第 ${world.era.number} 紀元・${world.era.name}） ｜ **歷代冒險者**：${world.ancestors.length + (world.hero.status === 'active' ? 1 : 0)} 位`);
  lines.push('');
  lines.push('---');
  lines.push('');
  lines.push(`## 一、創世神話與原初眾神（${world.mythos.cosmogonyEraName}）`);
  lines.push('');
  lines.push(world.mythos.creationMyth);
  lines.push('');
  for (const d of world.mythos.deities) {
    const rival = world.mythos.deities.find((x) => x.id === d.rivalDeityId);
    lines.push(`- **${d.name}（${d.title}・權柄：${d.domain}）**：象徵「${d.symbol}」｜教義：「${d.dogma}」${rival ? `｜宿敵：${rival.name}` : ''}`);
  }
  lines.push('');
  lines.push('## 二、遠古泰坦與遺忘巨獸誌');
  lines.push('');
  for (const t of world.mythos.titans) {
    const statusText =
      t.status === 'slain'
        ? `已於紀元 ${t.slainYear} 年遭「${t.slainByHeroName}」斬殺`
        : `仍盤踞於 (${t.hex.q}, ${t.hex.r})`;
    lines.push(`- **${t.name}（${t.epithet}）** — ${t.material}構成的${t.form}｜狀態：${statusText}｜累計屠戮：${t.killCount}｜絕技：${t.abilityName}`);
  }
  lines.push('');
  lines.push('## 三、異質種族勢力興衰錄');
  lines.push('');
  for (const f of world.factions) {
    const deity = world.mythos.deities.find((d) => d.id === f.patronDeityId);
    const state = f.isExtinct ? `已於紀元 ${f.extinctYear} 年覆滅（失落王朝）` : `存續中（國力 ${f.power}）`;
    lines.push(`- **${f.name}**（${RACES[f.primaryRace].name}・${f.ethosLabel}・信奉 ${deity?.name ?? '古神'}）｜建國：紀元 ${f.foundedYear} 年｜${state}｜統治者：${f.rulerName}`);
  }
  lines.push('');
  lines.push('## 四、創世聖物與傳家寶流轉譜');
  lines.push('');
  for (const art of Object.values(world.artifacts)) {
    lines.push(`### 【${art.name}】（攻擊 +${art.attackBonus}）`);
    if (art.specialPower) lines.push(`- 異能：${art.specialPower}`);
    if (art.curseDescription) lines.push(`- 代價：${art.curseDescription}`);
    for (const p of art.provenance) {
      lines.push(`  - ${p}`);
    }
  }
  lines.push('');
  lines.push('## 五、歷代冒險者族譜與墓誌銘');
  lines.push('');
  const allHeroes = [...world.ancestors, ...(world.hero.status === 'active' ? [world.hero] : [])];
  for (const h of allHeroes) {
    lines.push(
      `### 第 ${h.generation} 世代：${h.name}（${RACES[h.race].name}・${CLASSES[h.classId].name}・Lv.${h.level}）`,
    );
    lines.push(
      `- 狀態：${h.status === 'active' ? `現役冒險中（${h.age} 歲）` : `${h.deathCause}（紀元 ${h.deathYear} 年，享年 ${h.age} 歲）`}`,
    );
    lines.push(`- 戰績：斬敵 ${h.kills} ｜ 征服地下城 ${h.dungeonsCleared} ｜ 傳奇名望 ${h.reputation.renown}（榮耀 ${h.reputation.honor} / 惡名 ${h.reputation.dread}）`);
    lines.push(`- 配兵：【${h.weapon.name}】｜ 傷疤：${h.scars.length > 0 ? h.scars.map((s) => s.name).join('、') : '無'}`);
    if (h.deeds.length > 0) {
      lines.push(`- 重大事蹟：${h.deeds.join('；')}`);
    }
    lines.push('');
  }
  lines.push('## 六、怪物圖鑑（Bestiary）');
  lines.push('');
  for (const b of Object.values(world.bestiary)) {
    lines.push(
      `- **${b.name}**（Tier ${b.tier}）｜遭遇 ${b.encounters} 次・擊殺 ${b.kills} 次｜弱點：${b.weaknessKnown && b.weakness ? b.weakness : '尚未探明'}${b.heroesSlain.length > 0 ? `｜曾噬英雄：${b.heroesSlain.join('、')}` : ''}`,
    );
  }
  lines.push('');
  lines.push('## 七、世界歷史完整年表');
  lines.push('');
  for (const c of world.chronicle) {
    lines.push(`- **紀元 ${c.year} 年【${c.eraName}】${c.title}**：${c.summary}`);
  }
  lines.push('');
  return lines.join('\n');
}
