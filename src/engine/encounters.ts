import {
  spawnBiomeEnemy,
  spawnCorruptedHeroEnemy,
  spawnForgottenBeastEnemy,
  spawnSquadAllies,
  spawnThreatNemesisEnemy,
} from './bestiary';
import { startCombat } from './combat';
import { appendProvenance, generateProceduralItem } from './items';
import { SPELL_LIST } from './magicAndEconomy';
import { RACES } from './racesAndClasses';
import { createRng, roll2d6 } from './rng';
import { addChronicle, pushLog } from './simulation';
import type { EncounterState, ResolvedHexTile, WorldState } from './types';

export function buildTileEncounter(world: WorldState, tile: ResolvedHexTile): EncounterState | null {
  const rng = createRng(`${world.seed}::enc::${tile.key}::${world.totalDaysElapsed}`);
  const site = tile.site;

  // 1. Corrupted Previous Hero Citadel!
  if (site?.type === 'corrupted_citadel' && site.heroId) {
    const fallen = world.ancestors.find((a) => a.id === site.heroId);
    if (fallen) {
      return {
        id: `enc_corrupted_${site.id}`,
        title: `墮落先祖堡壘：${fallen.name}`,
        description: `扭曲的黑曜石高塔佇立在焦土上。第 ${fallen.generation} 世代的「${fallen.name}」因深淵腐化滿盈而徹底失心，如今仍緊握【${fallen.weapon.name}】凝視著你！`,
        category: 'ancestor_tomb',
        hex: { q: tile.q, r: tile.r },
        siteId: site.id,
        ancestorHeroId: fallen.id,
        choices: [
          {
            id: 'fight_corrupted',
            label: `正面討伐墮落先祖「${fallen.name}」`,
            hint: '極度致命的 Tier 3 宿敵死戰！勝利可奪回其神兵並淨化歷史。',
          },
          {
            id: 'retreat_quiet',
            label: '暫時退避、留待準備齊全',
            hint: '備妥聖火、淨化藥劑與隨從後再來挑戰。',
          },
        ],
      };
    }
  }

  // 2. Ancestor Tomb (Previous Generation Hero Grave!)
  if (site?.type === 'ancestor_tomb') {
    const anc = world.ancestors.find((a) => a.id === site.heroId);
    const looted = world.siteStates[site.id]?.artifactLooted;
    return {
      id: `enc_tomb_${site.id}`,
      title: `前代英雄古墓：${site.name}`,
      description: anc
        ? `斷劍與風化的石碑標記著第 ${anc.generation} 世代${RACES[anc.race].name}英雄「${anc.name}」的長眠之地（紀元 ${anc.deathYear} 年：${anc.deathCause ?? '戰死荒野'}）。${looted ? '墓中遺物已被後人取走，只剩靜默碑文。' : `石棺旁安放著先祖遺留的【${anc.weapon.name}】！`}`
        : `一座刻滿古文字的冒險者古墓，風聲宛如低語。`,
      category: 'ancestor_tomb',
      hex: { q: tile.q, r: tile.r },
      siteId: site.id,
      ancestorHeroId: anc?.id,
      choices: [
        ...(!looted && anc
          ? [
              {
                id: 'claim_heirloom',
                label: `焚香敬拜並繼承遺物【${anc.weapon.name}】`,
                hint: '帶著敬意取回先祖武器（名望 +12、榮耀 +8，完成先祖命願！）。',
              },
            ]
          : []),
        {
          id: 'pay_respects',
          label: '默哀祈禱並銘記前代教訓',
          hint: '淨化 10 點深淵腐化、回復 10 點生命並獲得經驗值。',
        },
        {
          id: 'leave',
          label: '悄然離開古墓',
          hint: '返回荒野地圖。',
        },
      ],
    };
  }

  // 3. Retired Hero Monument
  if (site?.type === 'hero_monument') {
    return {
      id: `enc_monument_${site.id}`,
      title: `傳奇紀念碑：${site.name}`,
      description: site.loreSummary,
      category: 'monument',
      hex: { q: tile.q, r: tile.r },
      siteId: site.id,
      choices: [
        {
          id: 'meditate_monument',
          label: '瞻仰前代史詩碑文',
          hint: '回復生命與耐力，獲得經驗與榮耀 +5。',
        },
        { id: 'leave', label: '繼續踏上旅途', hint: '離開紀念碑。' },
      ],
    };
  }

  // 4. Pantheon Deity Shrine
  if (site?.type === 'shrine') {
    const deity = world.mythos.deities.find((d) => d.id === site.deityId) ?? world.mythos.deities[0];
    const isHollow = RACES[world.hero.race].needsArcaneRepair;
    return {
      id: `enc_shrine_${site.id}`,
      title: `${deity.name}之聖壇（${deity.domain}）`,
      description: `聖壇刻著「${deity.symbol}」神印，神諭低迴：「${deity.dogma}」\n目前你對${deity.name}的寵愛值：${world.hero.reputation.deityDevotion[deity.id] ?? 0}（達 15 點即可於戰鬥呼喚神祇奇蹟【${deity.miracleName}】！）。`,
      category: 'shrine',
      hex: { q: tile.q, r: tile.r },
      siteId: site.id,
      deityId: deity.id,
      choices: [
        {
          id: 'shrine_offer_gold',
          label: '獻上 20 金幣祈求神祇寵愛與賜福',
          hint: `寵愛 +${world.hero.classId === 'templar' ? 20 : 12}、淨化 12 點腐化${isHollow ? '、秘法修補石骸 +18 HP' : '、回復 15 HP'}（會略降宿敵神祇派系好感）。`,
          goldCost: 20,
        },
        {
          id: 'shrine_blood_oath',
          label: '以血立誓（免金幣，消耗 8 點生命）',
          hint: `以苦行換取神祇寵愛 +${world.hero.classId === 'templar' ? 18 : 10} 並解開一則秘法啟示。`,
        },
        {
          id: 'shrine_desecrate',
          label: '褻瀆聖壇掠奪祭金（惡名路線）',
          hint: '搶奪 45 金幣與古物，但惡名 +12、深淵腐化 +10 並激怒信徒勢力！',
        },
        { id: 'leave', label: '恭敬退離聖壇', hint: '不做驚動。' },
      ],
    };
  }

  // 5. Mythic Titan / Forgotten Beast Lair!
  if (site?.type === 'titan_lair' && site.beastId) {
    const beast = world.mythos.titans.find((t) => t.id === site.beastId);
    if (beast && beast.status !== 'slain') {
      const known = world.bestiary[beast.id]?.weaknessKnown;
      return {
        id: `enc_titan_${beast.id}`,
        title: `巨獸巢穴：${beast.name}（${beast.epithet}）`,
        description: `空氣瀰漫硫磺與血腥味。${beast.material}構成的${beast.form}「${beast.name}」正盤踞於白骨山丘之上！\n${known ? `【怪物圖鑑已探明弱點】${beast.weaknessLabel}` : '【警告】你尚未探明此巨獸的致命弱點！直接硬拚極有可能戰死！'}`,
        category: 'wilderness',
        hex: { q: tile.q, r: tile.r },
        siteId: site.id,
        choices: [
          {
            id: 'fight_titan',
            label: `拔刃挑戰遺忘巨獸「${beast.name}」！`,
            hint: '極高致命風險的 Tier 4 史詩死戰！善用弱點、燃燒瓶與隨從。',
          },
          {
            id: 'study_tracks',
            label: '遠距勘查巨獸骸骨與黏液痕跡（2d6 敏銳／秘識）',
            hint: '嘗試在開戰前窺破牠的弱點並登入怪物圖鑑。',
            checkStat: 'arcana',
            difficulty: 8,
          },
          {
            id: 'leave',
            label: '趁牠尚未醒來悄悄撤退',
            hint: '回城整備或打聽弱點後再戰。',
          },
        ],
      };
    }
  }

  // 6. Active War Front!
  if (tile.activeWar) {
    const war = tile.activeWar;
    const atk = world.factions.find((f) => f.id === war.attackerId);
    const def = world.factions.find((f) => f.id === war.defenderId);
    return {
      id: `enc_war_${war.id}`,
      title: `交戰前線：${war.name}`,
      description: `硝煙與戰鼓震動大地！${atk?.name ?? '進犯軍'}的先鋒部隊正與${def?.name ?? '守軍'}在此對峙，遠處可見「${war.targetSiteName}」的烽火。`,
      category: 'war_camp',
      hex: { q: tile.q, r: tile.r },
      choices: [
        {
          id: 'war_join_defense',
          label: `投身前線助${def?.name ?? '守軍'}殺敵！`,
          hint: '與敵軍精銳先鋒開戰，勝利將大幅扭轉戰局並贏得高額名望與榮耀！',
        },
        {
          id: 'war_diplomacy',
          label: '高舉白旗斡旋停戰和約（2d6 魅力高難度檢定）',
          hint: '若大成功（≥11）可直接促成停戰和約並名留《世界編年史》！',
          checkStat: 'charm',
          difficulty: 11,
        },
        {
          id: 'war_scavenge',
          label: '趁亂搜刮無人看管的軍資補給（惡名 +5）',
          hint: '獲得成箱軍糧械具與止血繃帶，轉賣圍城賺戰爭財。',
        },
        { id: 'leave', label: '繞過戰火前線', hint: '不捲入這場衝突。' },
      ],
    };
  }

  // 7. Battlefield Scavenging
  if (site?.type === 'battlefield') {
    return {
      id: `enc_battlefield_${site.id}`,
      title: `古戰場遺址：${site.name}`,
      description: `${site.loreSummary} 烏鴉與拾荒者在斷甲與白骨間盤旋。`,
      category: 'wilderness',
      hex: { q: tile.q, r: tile.r },
      siteId: site.id,
      choices: [
        {
          id: 'scavenge_battlefield',
          label: '翻找戰場殘骸與古武器（2d6 敏銳檢定）',
          hint: '有機會找到精良武器與古王朝文物，但可能驚動啃屍怪物！',
          checkStat: 'agility',
          difficulty: 8,
        },
        { id: 'leave', label: '默然穿過戰場', hint: '平安離開。' },
      ],
    };
  }

  // 8. Active World Threat on this hex!
  if (tile.activeThreat) {
    const t = tile.activeThreat;
    return {
      id: `enc_threat_${t.id}`,
      title: `世界危機據點：${t.name}`,
      description: `${t.description}（目前進度鐘 ${t.clock}/${t.maxClock}）`,
      category: 'wilderness',
      hex: { q: tile.q, r: tile.r },
      choices: [
        {
          id: 'fight_threat',
          label: `直搗核心討伐「${t.nemesisName}」！`,
          hint: '擊敗此危機首腦將阻止進度鐘爆發，並觸發世界權力真空演化。',
        },
        { id: 'leave', label: '先記下地形再退', hint: '保留體力。' },
      ],
    };
  }

  // 9. Procedural Wilderness Encounters (Scholar / Caravan / Ambush)
  const wildRoll = rng.next();
  if (wildRoll < 0.35) {
    return {
      id: `enc_wild_scholar_${world.totalDaysElapsed}`,
      title: '荒野流亡秘術師的營火',
      description: '一名披著破爛星紋斗篷的古族旅人在岩石後點起幽藍營火，身旁散落著禁典殘頁。',
      category: 'traveler',
      hex: { q: tile.q, r: tile.r },
      choices: [
        {
          id: 'learn_spell_wild',
          label: '以 25 金幣交換一門秘法禁咒或卷軸',
          hint: '習得未知的秘法禁咒（或獲得星圖探視卷軸），無需法師職業也能學！',
          goldCost: 25,
        },
        {
          id: 'trade_stories',
          label: '分享 1 份乾糧換取療傷與經驗',
          hint: '消耗 1 乾糧，回復 10 點生命並獲得經驗與榮耀 +3。',
          consumableCost: 'rations',
        },
        { id: 'leave', label: '道別前行', hint: '繼續探索。' },
      ],
    };
  }

  return null;
}

export function resolveEncounterChoice(
  world: WorldState,
  choiceId: string,
): { triggeredCombat: boolean; message: string } {
  const enc = world.activeEncounter;
  if (!enc) return { triggeredCombat: false, message: '' };
  const hero = world.hero;
  const rng = createRng(`${world.seed}::enc_res::${enc.id}::${choiceId}::${world.totalDaysElapsed}`);

  if (choiceId === 'leave' || choiceId === 'retreat_quiet') {
    world.activeEncounter = null;
    return { triggeredCombat: false, message: '你離開了現場，回到大世界地圖。' };
  }

  // Corrupted Past Hero fight
  if (choiceId === 'fight_corrupted' && enc.ancestorHeroId) {
    const fallen = world.ancestors.find((a) => a.id === enc.ancestorHeroId);
    world.activeEncounter = null;
    if (fallen) {
      const { enemy, description } = spawnCorruptedHeroEnemy(world, fallen, rng);
      const allies = spawnSquadAllies(world, enemy, 'nemesis', rng);
      startCombat(world, enemy, description, 'nemesis', { siteId: enc.siteId, allies });
      return { triggeredCombat: true, message: `與墮落先祖「${fallen.name}」展開宿命死戰！` };
    }
  }

  // Ancestor tomb claim heirloom
  if (choiceId === 'claim_heirloom' && enc.siteId && enc.ancestorHeroId) {
    const anc = world.ancestors.find((a) => a.id === enc.ancestorHeroId);
    if (anc) {
      const heirloom = appendProvenance(
        { ...anc.weapon, isHeirloom: true, rarity: 'heirloom' },
        `紀元 ${world.year} 年：由第 ${hero.generation} 世代「${hero.name}」於古墓中懷著敬意喚回。`,
      );
      hero.inventory.push(heirloom);
      hero.reputation.renown += 12;
      hero.reputation.honor += 8;
      world.siteStates[enc.siteId] = {
        ...(world.siteStates[enc.siteId] ?? { siteId: enc.siteId, visitCount: 0 }),
        artifactLooted: true,
        visitCount: (world.siteStates[enc.siteId]?.visitCount ?? 0) + 1,
      };
      if (hero.personalVow.kind === 'reclaim_ancestor') {
        hero.personalVow.completed = true;
        hero.reputation.renown += 25;
      }
      enc.resolvedText = `你虔誠鞠躬，從石棺取回了第 ${anc.generation} 世代先祖「${anc.name}」的傳家神兵【${heirloom.name}】！歷史的火炬在你手中重燃。`;
      enc.finished = true;
      pushLog(world, `繼承先祖遺物：【${heirloom.name}】`, enc.resolvedText, 'legacy');
      return { triggeredCombat: false, message: enc.resolvedText };
    }
  }

  if (choiceId === 'pay_respects' || choiceId === 'meditate_monument') {
    hero.hp = Math.min(hero.maxHp, hero.hp + 12);
    hero.stamina = hero.maxStamina;
    hero.corruption = Math.max(0, hero.corruption - 10);
    hero.xp += 15;
    hero.reputation.honor += 5;
    enc.resolvedText = '你靜立於碑文前，感受前代旅人跨越數十年的意志（生命 +12、耐力回滿、腐化 -10、經驗 +15）。';
    enc.finished = true;
    return { triggeredCombat: false, message: enc.resolvedText };
  }

  // Deity Shrine choices
  if (enc.category === 'shrine' && enc.deityId) {
    const deity = world.mythos.deities.find((d) => d.id === enc.deityId)!;
    const isTemplar = hero.classId === 'templar';
    if (choiceId === 'shrine_offer_gold') {
      if (hero.gold < 20) {
        return { triggeredCombat: false, message: '金幣不足 20 枚！' };
      }
      hero.gold -= 20;
      const gain = isTemplar ? 20 : 12;
      hero.reputation.deityDevotion[deity.id] = (hero.reputation.deityDevotion[deity.id] ?? 0) + gain;
      hero.corruption = Math.max(0, hero.corruption - 12);
      hero.hp = Math.min(hero.maxHp, hero.hp + (RACES[hero.race].needsArcaneRepair ? 18 : 15));
      hero.bleeding = 0;
      hero.poisoned = 0;
      if (deity.rivalDeityId) {
        for (const f of world.factions) {
          if (f.patronDeityId === deity.rivalDeityId) {
            f.playerReputation = Math.max(-100, f.playerReputation - 6);
          }
        }
      }
      enc.resolvedText = `神壇火焰騰起！${deity.name}接納了你的奉獻：神祇寵愛 +${gain}（目前 ${hero.reputation.deityDevotion[deity.id]}），傷勢治癒且腐化 -12！`;
      enc.finished = true;
      return { triggeredCombat: false, message: enc.resolvedText };
    }
    if (choiceId === 'shrine_blood_oath') {
      hero.hp = Math.max(1, hero.hp - 8);
      const gain = isTemplar ? 18 : 10;
      hero.reputation.deityDevotion[deity.id] = (hero.reputation.deityDevotion[deity.id] ?? 0) + gain;
      hero.xp += 12;
      enc.resolvedText = `鮮血滴落於「${deity.symbol}」之上：${deity.name}寵愛 +${gain}，腦海中閃過神話殘影（經驗 +12）。`;
      enc.finished = true;
      return { triggeredCombat: false, message: enc.resolvedText };
    }
    if (choiceId === 'shrine_desecrate') {
      hero.gold += 45;
      hero.tradeGoods.ancient_relic += 1;
      hero.reputation.dread += 12;
      hero.reputation.honor = Math.max(0, hero.reputation.honor - 10);
      hero.corruption = Math.min(100, hero.corruption + 10);
      for (const f of world.factions) {
        if (f.patronDeityId === deity.id) f.playerReputation = Math.max(-100, f.playerReputation - 25);
      }
      enc.resolvedText = `你砸毀了祭壇並奪走 45 金幣與 1 件古王朝文物！神罰低鳴令你腐化 +10、惡名 +12，並徹底激怒了${deity.name}的信徒勢力！`;
      enc.finished = true;
      return { triggeredCombat: false, message: enc.resolvedText };
    }
  }

  // Titan Lair
  if (choiceId === 'fight_titan' && enc.siteId) {
    const beast = world.mythos.titans.find((t) => enc.siteId?.includes(t.id));
    world.activeEncounter = null;
    if (beast) {
      const { enemy, description } = spawnForgottenBeastEnemy(world, beast, rng);
      const allies = spawnSquadAllies(world, enemy, 'titan', rng);
      startCombat(world, enemy, description, 'titan', { siteId: enc.siteId, allies });
      return { triggeredCombat: true, message: `與遺忘巨獸「${beast.name}」展開生死對決！` };
    }
  }

  if (choiceId === 'study_tracks' && enc.siteId) {
    const beast = world.mythos.titans.find((t) => enc.siteId?.includes(t.id));
    const roll = roll2d6(rng);
    const total = roll.total + Math.floor(Math.max(hero.stats.arcana, hero.stats.agility) / 2);
    enc.rollSummary = `勘查檢定 2d6(${roll.d1}+${roll.d2}) + 屬性 = ${total}`;
    if (beast && total >= 8) {
      if (world.bestiary[beast.id]) {
        world.bestiary[beast.id].weaknessKnown = true;
      }
      enc.resolvedText = `勘查成功！你從脫落的${beast.material}鱗片中識破破綻：【${beast.weaknessLabel}】已寫入怪物圖鑑！`;
      enc.finished = true;
      return { triggeredCombat: false, message: enc.resolvedText };
    }
    enc.resolvedText = '你靠得太近驚動了沉睡的巨獸！碎石飛濺刮傷了你（生命 -6），只得狼狽退離！';
    hero.hp = Math.max(1, hero.hp - 6);
    enc.finished = true;
    return { triggeredCombat: false, message: enc.resolvedText };
  }

  // Active War intervention
  if (enc.category === 'war_camp') {
    const war = world.wars.find((w) => w.status === 'active' && enc.id.includes(w.id));
    if (choiceId === 'war_join_defense' && war) {
      const atkFaction = world.factions.find((f) => f.id === war.attackerId);
      world.activeEncounter = null;
      const { enemy, description } = spawnBiomeEnemy(world, 'ashen_waste', 2, rng, atkFaction);
      enemy.name = `${atkFaction?.name ?? '敵軍'}前線百夫長`;
      enemy.maxHp += 12;
      enemy.hp = enemy.maxHp;
      enemy.warId = war.id;
      const allies = spawnSquadAllies(world, enemy, 'war', rng);
      startCombat(world, enemy, description, 'war', { allies });
      return { triggeredCombat: true, message: `殺入「${war.name}」前線與敵方將領交鋒！` };
    }
    if (choiceId === 'war_diplomacy' && war) {
      const roll = roll2d6(rng);
      const total = roll.total + Math.floor(hero.stats.charm / 2) + (hero.reputation.honor >= 25 ? 2 : 0);
      enc.rollSummary = `外交停戰檢定 2d6(${roll.d1}+${roll.d2}) + 魅力／榮耀 = ${total}`;
      if (total >= 11) {
        war.status = 'concluded';
        war.outcomeSummary = `由第 ${hero.generation} 世代「${hero.name}」冒死奔走促成停戰和約！`;
        hero.reputation.renown += 35;
        hero.reputation.honor += 20;
        addChronicle(world, {
          category: 'war',
          title: `和平使者：${hero.name}斡旋終結「${war.name}」`,
          summary: war.outcomeSummary,
          hex: enc.hex,
          heroId: hero.id,
        });
        enc.resolvedText = `奇蹟般的雄辯！雙方統帥暫時放下兵刃簽署停戰和約，你的名字永遠寫入《世界編年史》（名望 +35、榮耀 +20）！`;
        enc.finished = true;
        return { triggeredCombat: false, message: enc.resolvedText };
      }
      enc.resolvedText = '流矢擦過你的耳畔！戰場上無人願意聽信和平之詞，你只能先行退開。';
      enc.finished = true;
      return { triggeredCombat: false, message: enc.resolvedText };
    }
    if (choiceId === 'war_scavenge') {
      hero.tradeGoods.war_provisions += 2;
      hero.consumables.bandage += 2;
      hero.reputation.dread += 5;
      enc.resolvedText = '你趁兩軍混戰順走 2 箱「成箱軍糧械具」與 2 捲止血繃帶（惡名 +5）——轉賣進圍城將是筆暴利！';
      enc.finished = true;
      return { triggeredCombat: false, message: enc.resolvedText };
    }
  }

  // Battlefield Scavenge
  if (choiceId === 'scavenge_battlefield') {
    const roll = roll2d6(rng);
    const total = roll.total + Math.floor(hero.stats.agility / 2) + (hero.race === 'kenku' ? 2 : 0);
    enc.rollSummary = `拾荒檢定 2d6(${roll.d1}+${roll.d2}) + 屬性 = ${total}`;
    if (total >= 8) {
      const item = generateProceduralItem(rng, 2, world.year, '古戰場遺兵');
      hero.inventory.push(item);
      hero.gold += 22;
      enc.resolvedText = `你在斷旗之下翻出一件精良武具【${item.name}】與 22 枚染血金幣！`;
      enc.finished = true;
      return { triggeredCombat: false, message: enc.resolvedText };
    }
    world.activeEncounter = null;
    const { enemy, description } = spawnBiomeEnemy(world, 'ashen_waste', 1, rng);
    const allies = spawnSquadAllies(world, enemy, 'ambush', rng);
    startCombat(world, enemy, description, 'ambush', { allies });
    return { triggeredCombat: true, message: `翻找屍骸時驚動了啃骨怪物「${enemy.name}」！` };
  }

  // World Threat fight
  if (choiceId === 'fight_threat') {
    const threat = world.threats.find((t) => t.status === 'active' && enc.id.includes(t.id));
    world.activeEncounter = null;
    if (threat) {
      const { enemy, description } = spawnThreatNemesisEnemy(world, threat, rng);
      const allies = spawnSquadAllies(world, enemy, 'nemesis', rng);
      startCombat(world, enemy, description, 'nemesis', { allies });
      return { triggeredCombat: true, message: `直面世界危機首腦「${threat.nemesisName}」！` };
    }
  }

  // Wild Scholar
  if (choiceId === 'learn_spell_wild') {
    if (hero.gold < 25) return { triggeredCombat: false, message: '金幣不足 25 枚！' };
    hero.gold -= 25;
    const unlearned = SPELL_LIST.filter((s) => !hero.knownSpells.includes(s.id));
    if (unlearned.length > 0) {
      const spell = rng.pick(unlearned);
      hero.knownSpells.push(spell.id);
      enc.resolvedText = `流亡秘術師傳授了你禁忌法術【${spell.name}】（${spell.description}）！`;
    } else {
      hero.scrolls.scrying_scroll += 1;
      hero.scrolls.lightning_scroll += 1;
      enc.resolvedText = '你已通曉所有流傳的秘法禁咒！他便贈予你雷殛與探視卷軸各一捲。';
    }
    enc.finished = true;
    return { triggeredCombat: false, message: enc.resolvedText };
  }

  if (choiceId === 'trade_stories') {
    if (hero.consumables.rations <= 0) return { triggeredCombat: false, message: '乾糧不足！' };
    hero.consumables.rations -= 1;
    hero.hp = Math.min(hero.maxHp, hero.hp + 10);
    hero.xp += 14;
    hero.reputation.honor += 3;
    enc.resolvedText = '你們在幽藍營火旁分享乾糧與古老歷史，身心俱獲慰藉（生命 +10、經驗 +14、榮耀 +3）。';
    enc.finished = true;
    return { triggeredCombat: false, message: enc.resolvedText };
  }

  enc.finished = true;
  return { triggeredCombat: false, message: '事件結束。' };
}
