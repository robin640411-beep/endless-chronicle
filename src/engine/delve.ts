import { registerBestiaryEntry, revealBestiaryWeakness, spawnDungeonGuardian } from './bestiary';
import { startCombat } from './combat';
import { appendProvenance, generateProceduralItem } from './items';
import { SPELL_LIST } from './magicAndEconomy';
import { RACES } from './racesAndClasses';
import { createRng, roll2d6 } from './rng';
import { addChronicle, pushLog } from './simulation';
import type { DelveRoom, DelveRoomType, DelveState, SiteDefinition, TradeGoodId, WorldState } from './types';

function generateDelveRoom(
  world: WorldState,
  site: SiteDefinition,
  depth: number,
  maxDepth: number,
): DelveRoom {
  const rng = createRng(`${world.seed}::delve::${site.id}::${depth}::${world.totalDaysElapsed}`);
  if (depth >= maxDepth) {
    return {
      id: `room_boss_${depth}`,
      type: 'boss_vault',
      title: `第 ${depth} 層・深淵秘寶庫`,
      description: site.artifactId && !world.siteStates[site.id]?.artifactLooted
        ? `幽暗石室中央矗立著古代祭壇，傳說中的創世聖物正散發微光——但沉重的腳步聲從陰影深處逼近！`
        : `你踏入了「${site.name}」最深層的密封寶庫，古老守衛正虎視眈眈地守護著遠古財寶與遺物。`,
      resolved: false,
    };
  }

  const types: DelveRoomType[] = ['trap', 'lore_tablet', 'guardian', 'treasure'];
  const picked = rng.pick(types);

  if (picked === 'trap') {
    return {
      id: `room_trap_${depth}`,
      type: 'trap',
      title: `第 ${depth} 層・古老機關走廊`,
      description:
        site.type === 'abandoned_mine'
          ? '支撐礦道的朽木發出刺耳呻吟，腳下遍布地精埋設的毒釘與落石絆索。'
          : '石磚刻滿隱密壓板與鏽蝕箭孔，稍有不慎便會鮮血濺牆。',
      resolved: false,
      checkStat: 'agility',
      checkDifficulty: 7 + Math.floor(depth / 2),
    };
  }

  if (picked === 'lore_tablet') {
    return {
      id: `room_lore_${depth}`,
      type: 'lore_tablet',
      title: `第 ${depth} 層・遠古歷史碑室`,
      description: '殘破石碑與青銅捲軸上密密麻麻刻著創世神話、失落王朝秘聞與禁忌星文。',
      resolved: false,
      checkStat: 'arcana',
      checkDifficulty: 7,
    };
  }

  if (picked === 'treasure') {
    return {
      id: `room_loot_${depth}`,
      type: 'treasure',
      title: `第 ${depth} 層・塵封陪葬儲藏室`,
      description: '腐朽木箱與石棺之間閃爍著金幣、礦石、卷軸與前代探險者留下的物資。',
      resolved: false,
      checkStat: 'agility',
      checkDifficulty: 7,
    };
  }

  return {
    id: `room_guard_${depth}`,
    type: 'guardian',
    title: `第 ${depth} 層・巡邏守衛大廳`,
    description: '火光搖曳之間，沉睡於此的地下城守衛察覺了你的氣息，舉起武器迎面撲來！',
    resolved: false,
  };
}

export function startDelve(world: WorldState, site: SiteDefinition): DelveState {
  const maxDepth = site.maxDepth ?? 3;
  let torchesBurned = 0;
  let darkPenalty = false;
  const log: string[] = [];

  if (world.hero.consumables.torch > 0) {
    world.hero.consumables.torch -= 1;
    torchesBurned = 1;
    log.push(`點燃 1 支松脂火把，踏入「${site.name}」第 1 層（最深 ${maxDepth} 層）。`);
  } else {
    darkPenalty = true;
    log.push(`你沒有火把！摸黑踏入「${site.name}」第 1 層——所有檢定 -2 且極易陷入伏擊！`);
  }

  const room = generateDelveRoom(world, site, 1, maxDepth);
  const delve: DelveState = {
    siteId: site.id,
    siteName: site.name,
    siteType: site.type,
    hex: { ...site.hex },
    depth: 1,
    maxDepth,
    torchesBurned,
    darkPenalty,
    currentRoom: room,
    lootGold: 0,
    lootItems: [],
    lootGoods: {},
    log,
    artifactId: world.siteStates[site.id]?.artifactLooted ? undefined : site.artifactId,
  };

  world.activeDelve = delve;
  return delve;
}

export function resolveDelveRoom(
  world: WorldState,
  action: 'engage' | 'careful' | 'bypass',
): { triggeredCombat: boolean; message: string } {
  const delve = world.activeDelve;
  if (!delve || delve.currentRoom.resolved) {
    return { triggeredCombat: false, message: '此房間已經探索完畢。' };
  }

  const room = delve.currentRoom;
  const rng = createRng(`${world.seed}::delve_res::${delve.siteId}::${delve.depth}::${world.totalDaysElapsed}::${action}`);
  const hero = world.hero;
  const darkMod = delve.darkPenalty ? -2 : 0;
  const delverBonus = hero.classId === 'delver' ? 2 : 0;
  const lootBonus = RACES[hero.race].lootBonus * world.era.lootMod;

  if (room.type === 'guardian' || room.type === 'boss_vault') {
    const isBoss = room.type === 'boss_vault';
    if (action === 'bypass' && !isBoss) {
      const roll = roll2d6(rng);
      const total = roll.total + Math.floor(hero.stats.agility / 2) + delverBonus + darkMod;
      if (total >= 9) {
        room.resolved = true;
        const msg = `潛行檢定 (${total}) 成功！你屏息貼牆繞過了「${room.title}」的守衛。`;
        delve.log.push(msg);
        return { triggeredCombat: false, message: msg };
      }
      delve.log.push(`潛行失敗 (${total})！守衛發現了你的蹤跡，強制開戰！`);
    }

    const { enemy, description } = spawnDungeonGuardian(
      world,
      delve.siteType,
      delve.depth,
      Math.max(1, delve.depth),
      rng,
      isBoss,
    );
    room.resolved = true;

    // If this is the Boss Vault and holds a Creation Artifact, attach it upon victory!
    if (isBoss && delve.artifactId && world.artifacts[delve.artifactId]) {
      const art = appendProvenance(
        world.artifacts[delve.artifactId],
        `紀元 ${world.year} 年：由第 ${hero.generation} 世代「${hero.name}」自「${delve.siteName}」第 ${delve.depth} 層血戰奪回！`,
      );
      world.artifacts[delve.artifactId] = art;
      enemy.lootItem = art;
    }

    registerBestiaryEntry(world, enemy, description);
    startCombat(world, enemy, description, 'delve', { siteId: delve.siteId });
    delve.log.push(`遭遇守衛：${enemy.name}！`);
    return { triggeredCombat: true, message: `遭遇 ${enemy.name}！` };
  }

  if (room.type === 'trap') {
    const roll = roll2d6(rng);
    const bonus = Math.floor(hero.stats.agility / 2) + delverBonus + darkMod + (action === 'careful' ? 1 : 0);
    const total = roll.total + bonus;
    room.resolved = true;
    if (total >= 10) {
      const gold = Math.round((16 + delve.depth * 8) * lootBonus);
      delve.lootGold += gold;
      const msg = `拆解大成功 (${total})！你俐落卸除機關並從暗格搜出 ${gold} 金幣。`;
      delve.log.push(msg);
      return { triggeredCombat: false, message: msg };
    }
    if (total >= 7) {
      hero.stamina = Math.max(0, hero.stamina - 2);
      const msg = `驚險通過 (${total})！你耗費體力（耐力 -2）閃開了飛箭與落石。`;
      delve.log.push(msg);
      return { triggeredCombat: false, message: msg };
    }
    const dmg = 6 + delve.depth * 3;
    hero.hp = Math.max(1, hero.hp - dmg);
    if (!RACES[hero.race].immuneBleedPoison) {
      hero.bleeding = (hero.bleeding ?? 0) + 2;
    }
    const msg = `機關觸發 (${total})！利刃劃過身軀造成 ${dmg} 點傷害${RACES[hero.race].immuneBleedPoison ? '（石骸免疫流血）' : '並引發流血'}！`;
    delve.log.push(msg);
    return { triggeredCombat: false, message: msg };
  }

  if (room.type === 'lore_tablet') {
    const roll = roll2d6(rng);
    const bonus =
      Math.floor(hero.stats.arcana / 2) +
      (hero.classId === 'arcanist' ? 2 : 0) +
      (hero.race === 'elf' || hero.race === 'kenku' ? 1 : 0) +
      darkMod;
    const total = roll.total + bonus;
    room.resolved = true;

    const rewards: string[] = [];
    const xpGain = Math.round((14 + delve.depth * 6) * (hero.classId === 'arcanist' ? 1.5 : 1));
    hero.xp += xpGain;
    rewards.push(`經驗 +${xpGain}`);

    if (total >= 7) {
      // Reveal a forgotten beast weakness in Bestiary if any unknown!
      const unknownBeast = Object.values(world.bestiary).find(
        (b) => b.weakness && !b.weaknessKnown,
      );
      if (unknownBeast) {
        revealBestiaryWeakness(world, unknownBeast.id);
        rewards.push(`解鎖怪物圖鑑「${unknownBeast.name}」的致命弱點！`);
      }

      // Chance to learn a new Arcane Spell!
      const unlearned = SPELL_LIST.filter((s) => !hero.knownSpells.includes(s.id));
      if (unlearned.length > 0 && (total >= 10 || delve.siteType === 'arcane_spire')) {
        const spell = rng.pick(unlearned);
        hero.knownSpells.push(spell.id);
        rewards.push(`領悟秘法禁咒【${spell.name}】`);
      }

      if (delve.siteType === 'arcane_spire' || delve.siteType === 'rift_cavern') {
        const corr = Math.round(4 * world.era.corruptionMod * (1 - RACES[hero.race].corruptionResist));
        hero.corruption = Math.min(100, hero.corruption + corr);
        rewards.push(`深淵腐化 +${corr}`);
      }
    } else {
      hero.corruption = Math.min(100, hero.corruption + 6);
      rewards.push('碑文上的禁忌星文灼傷了你的心神（腐化 +6）');
    }

    const msg = `解讀遠古碑文 (${total})：${rewards.join('；')}。`;
    delve.log.push(msg);
    return { triggeredCombat: false, message: msg };
  }

  // Treasure room
  const roll = roll2d6(rng);
  const total = roll.total + Math.floor(hero.stats.agility / 2) + delverBonus + darkMod;
  room.resolved = true;
  const gold = Math.round((22 + delve.depth * 14) * lootBonus);
  delve.lootGold += gold;
  const good: TradeGoodId =
    delve.siteType === 'abandoned_mine'
      ? 'mithril_ore'
      : delve.siteType === 'arcane_spire' || delve.siteType === 'rift_cavern'
        ? 'arcane_core'
        : 'ancient_relic';
  delve.lootGoods[good] = (delve.lootGoods[good] ?? 0) + 1;

  if (total >= 9) {
    const item = generateProceduralItem(rng, delve.depth + 1, world.year, `${delve.siteName}秘藏`);
    delve.lootItems.push(item);
    const msg = `大豐收 (${total})！你搜刮了 ${gold} 金幣、1 份珍稀材料與裝備【${item.name}】！`;
    delve.log.push(msg);
    return { triggeredCombat: false, message: msg };
  }
  const msg = `搜刮儲藏室 (${total})：找到 ${gold} 金幣與 1 份珍稀古物素材。`;
  delve.log.push(msg);
  return { triggeredCombat: false, message: msg };
}

export function descendDelve(world: WorldState): { ok: boolean; message: string } {
  const delve = world.activeDelve;
  if (!delve) return { ok: false, message: '目前不在地下城中。' };
  if (!delve.currentRoom.resolved) {
    return { ok: false, message: '請先處理眼前房間的事件或守衛！' };
  }
  if (delve.depth >= delve.maxDepth) {
    return { ok: false, message: '已抵達最深層！請帶著戰利品撤回地面。' };
  }

  delve.depth += 1;
  if (world.hero.consumables.torch > 0) {
    world.hero.consumables.torch -= 1;
    delve.torchesBurned += 1;
    delve.darkPenalty = false;
    delve.log.push(`消耗 1 支火把，沿腐朽石階深入第 ${delve.depth} 層……`);
  } else {
    delve.darkPenalty = true;
    delve.log.push(`火把耗盡！你硬著頭皮摸黑踏入第 ${delve.depth} 層（黑暗懲罰啟動）！`);
  }

  const fakeSite: SiteDefinition = {
    id: delve.siteId,
    name: delve.siteName,
    type: delve.siteType,
    hex: delve.hex,
    regionKey: '0,0',
    frontierTier: delve.depth,
    maxDepth: delve.maxDepth,
    artifactId: delve.artifactId,
    loreSummary: '',
  };
  delve.currentRoom = generateDelveRoom(world, fakeSite, delve.depth, delve.maxDepth);
  return { ok: true, message: `已抵達第 ${delve.depth} 層：${delve.currentRoom.title}` };
}

export function extractFromDelve(world: WorldState): string {
  const delve = world.activeDelve;
  if (!delve) return '';

  const hero = world.hero;
  hero.gold += delve.lootGold;
  for (const item of delve.lootItems) {
    hero.inventory.push(item);
  }
  for (const [k, v] of Object.entries(delve.lootGoods)) {
    const key = k as TradeGoodId;
    hero.tradeGoods[key] = (hero.tradeGoods[key] ?? 0) + (v ?? 0);
  }

  const fullyCleared = delve.depth >= delve.maxDepth && delve.currentRoom.resolved;
  const prevState = world.siteStates[delve.siteId] ?? { siteId: delve.siteId, visitCount: 0 };
  world.siteStates[delve.siteId] = {
    ...prevState,
    visitCount: prevState.visitCount + 1,
    lastVisitedYear: world.year,
    cleared: prevState.cleared || fullyCleared,
    artifactLooted: prevState.artifactLooted || (fullyCleared && Boolean(delve.artifactId)),
  };

  if (fullyCleared) {
    hero.dungeonsCleared += 1;
    hero.reputation.renown += 12 + delve.maxDepth * 4;
    hero.deeds.push(`紀元 ${world.year} 年徹底攻略「${delve.siteName}」第 ${delve.maxDepth} 層`);
    addChronicle(world, {
      category: 'hero',
      title: `征服遺跡：${hero.name}貫穿「${delve.siteName}」`,
      summary: `第 ${hero.generation} 世代「${hero.name}」在火光搖曳下打通「${delve.siteName}」最深處並帶著戰利品生還！`,
      hex: delve.hex,
      heroId: hero.id,
    });

    // If this was a rift_cavern, reduce active threat clocks!
    if (delve.siteType === 'rift_cavern') {
      for (const t of world.threats) {
        if (t.status === 'active' && t.clock > 0) {
          t.clock = Math.max(0, t.clock - 2);
        }
      }
    }
  }

  // Complete matching dungeon delve quests
  for (const q of world.quests) {
    if (
      !q.completed &&
      q.kind === 'delve_relic' &&
      q.targetHex.q === delve.hex.q &&
      q.targetHex.r === delve.hex.r &&
      delve.depth >= 2
    ) {
      q.completed = true;
      hero.gold += q.rewardGold;
      hero.reputation.renown += q.rewardRenown;
      hero.reputation.honor += 5;
      pushLog(
        world,
        `委託完成：${q.title}`,
        `你完成了探查任務，獲得賞金 ${q.rewardGold} 金幣與 ${q.rewardRenown} 名望！`,
        'legacy',
      );
    }
  }

  const summary = `安全撤離「${delve.siteName}」（抵達第 ${delve.depth}/${delve.maxDepth} 層）：帶回 ${delve.lootGold} 金幣、${delve.lootItems.length} 件裝備${fullyCleared ? '，並徹底清剿此座地下城！' : '。'}`;
  pushLog(world, `重見天日：離開「${delve.siteName}」`, summary, 'lore');
  world.activeDelve = null;
  return summary;
}
