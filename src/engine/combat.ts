import { registerBestiaryEntry, revealBestiaryWeakness, rollEnemyIntent } from './bestiary';
import { DAMAGE_TAG_LABELS, WEAPON_SKILLS, appendProvenance } from './items';
import {
  ARCANE_SPELLS,
  evaluateDynamicTitles,
  getEffectiveSpellCorruption,
  getEffectiveSpellPower,
} from './magicAndEconomy';
import { CLASSES, RACES } from './racesAndClasses';
import { createRng, roll2d6 } from './rng';
import { addChronicle, pushLog, resolveThreatWithPowerVacuum } from './simulation';
import type {
  CombatState,
  ConsumableId,
  DamageTag,
  EnemyInstance,
  HeroScar,
  ScrollId,
  SpellId,
  WorldState,
} from './types';

export type CombatAction =
  | { type: 'weapon_skill'; skillId: string }
  | { type: 'class_art' }
  | { type: 'spell'; spellId: SpellId }
  | { type: 'miracle'; deityId: string }
  | { type: 'guard' }
  | { type: 'consumable'; id: ConsumableId }
  | { type: 'scroll'; id: ScrollId }
  | { type: 'flee' };

export interface CombatTurnOutcome {
  ended: boolean;
  result?: 'victory' | 'fled' | 'hero_fallen' | 'hero_corrupted';
  summary: string;
}

const PERMANENT_SCARS: Array<Omit<HeroScar, 'id' | 'year'>> = [
  { name: '裂骨舊傷', description: '重擊震裂鎖骨，力量永遠受損（武勇 -1，最大生命 -3）。', statPenalty: { might: -1 }, maxHpPenalty: 3 },
  { name: '獨眼殘疤', description: '利爪劃瞎左眼，精準度受影響（敏銳 -1）。', statPenalty: { agility: -1 } },
  { name: '焦痕傷肺', description: '吸入毒霧或烈焰灼傷肺部（最大生命 -5）。', maxHpPenalty: 5 },
  { name: '宿敵之印', description: '深入骨髓的慘痛烙印，外貌猙獰（魅力 -1，但令敵人畏懼）。', statPenalty: { charm: -1 } },
  { name: '碎顱震盪', description: '重創震傷心神，專注受損（秘識 -1，最大生命 -2）。', statPenalty: { arcana: -1 }, maxHpPenalty: 2 },
];

export function startCombat(
  world: WorldState,
  enemy: EnemyInstance,
  description: string,
  source: CombatState['source'],
  meta?: { siteId?: string; questId?: string; zoneActorId?: string },
): CombatState {
  registerBestiaryEntry(world, enemy, description);

  const log: string[] = [
    `遭遇強敵【${enemy.name}${enemy.title ? `・${enemy.title}` : ''}】（Tier ${enemy.tier}，HP ${enemy.maxHp}／護甲 ${enemy.armor}）！`,
  ];

  // Apply cursed weapon/artifact corruption cost on entering battle!
  const hero = world.hero;
  const corrCost = hero.weapon.corruptionPerCombat ?? 0;
  if (corrCost > 0) {
    const actual = Math.max(1, Math.round(corrCost * (1 - RACES[hero.race].corruptionResist)));
    hero.corruption = Math.min(100, hero.corruption + actual);
    log.push(`【${hero.weapon.name}】發出嗜血低鳴，你的深淵腐化 +${actual}（目前 ${hero.corruption}/100）。`);
  }

  const combat: CombatState = {
    id: `combat_${world.totalDaysElapsed}_${enemy.id}`,
    enemy,
    turn: 1,
    heroGuarding: false,
    heroShield: 0,
    heroVenomActive: false,
    heroEvading: false,
    classArtCooldown: 0,
    miracleUsed: false,
    log,
    source,
    siteId: meta?.siteId,
    questId: meta?.questId,
    zoneActorId: meta?.zoneActorId,
  };
  world.activeCombat = combat;
  return combat;
}

function getHeroTotalStats(world: WorldState) {
  const h = world.hero;
  const race = RACES[h.race];
  const bonus = h.talisman?.statBonus ?? {};
  const wBonus = h.weapon.statBonus ?? {};
  return {
    might: Math.max(1, h.stats.might + (bonus.might ?? 0) + (wBonus.might ?? 0)),
    agility: Math.max(1, h.stats.agility + (bonus.agility ?? 0) + (wBonus.agility ?? 0)),
    arcana: Math.max(1, h.stats.arcana + (bonus.arcana ?? 0) + (wBonus.arcana ?? 0)),
    charm: Math.max(1, h.stats.charm + (bonus.charm ?? 0) + (wBonus.charm ?? 0)),
    armor:
      race.naturalArmor +
      h.armor.defenseBonus +
      h.weapon.defenseBonus +
      (h.talisman?.defenseBonus ?? 0),
    evasion: Math.max(
      0,
      Math.min(
        45,
        h.stats.agility * 2 +
          h.armor.evasionBonus +
          h.weapon.evasionBonus +
          (h.talisman?.evasionBonus ?? 0),
      ),
    ),
  };
}

function dealDamageToEnemy(
  world: WorldState,
  rawDamage: number,
  tag: DamageTag,
  ignoreArmorRatio = 0,
): { dealt: number; hitWeakness: boolean } {
  const combat = world.activeCombat!;
  const enemy = combat.enemy;
  let dmg = rawDamage;

  // Ranger passive +25% vs biome beasts & Forgotten Beasts!
  if (
    world.hero.classId === 'ranger' &&
    (enemy.category === 'biome' || enemy.category === 'forgotten_beast')
  ) {
    dmg *= 1.25;
  }

  // Vulnerable bonus
  if (enemy.vulnerableTurns > 0) {
    dmg *= 1.35;
  }

  // Weakness exploitation (1.75x + unlocks Bestiary!)
  const hitWeakness = Boolean(enemy.weakness && enemy.weakness === tag);
  if (hitWeakness) {
    dmg *= 1.75;
    revealBestiaryWeakness(world, enemy.bestiaryId);
  }

  if (enemy.guarding) {
    dmg *= 0.65;
  }

  const effectiveArmor = Math.max(0, Math.round(enemy.armor * (1 - ignoreArmorRatio)));
  const finalDamage = Math.max(1, Math.round(dmg - effectiveArmor));
  enemy.hp = Math.max(0, enemy.hp - finalDamage);

  if (world.hero.weapon.lifesteal && world.hero.weapon.lifesteal > 0 && finalDamage > 0) {
    world.hero.hp = Math.min(world.hero.maxHp, world.hero.hp + world.hero.weapon.lifesteal);
  }

  return { dealt: finalDamage, hitWeakness };
}

function checkLevelUp(world: WorldState, log: string[]): void {
  const hero = world.hero;
  const needed = hero.level * 40;
  while (hero.xp >= needed && hero.level < 20) {
    hero.xp -= needed;
    hero.level += 1;
    hero.maxHp += 5;
    hero.hp = Math.min(hero.maxHp, hero.hp + 8);
    hero.maxStamina += 1;
    hero.stamina = hero.maxStamina;
    const primaryStat =
      hero.classId === 'vanguard' || hero.classId === 'sellsword'
        ? 'might'
        : hero.classId === 'ranger' || hero.classId === 'delver'
          ? 'agility'
          : 'arcana';
    hero.stats[primaryStat] += 1;
    log.push(`實力精進！你升至 Lv.${hero.level}（最大生命 +5，核心屬性 +1）。`);
  }
}

export function executeCombatTurn(world: WorldState, action: CombatAction): CombatTurnOutcome {
  const combat = world.activeCombat;
  if (!combat) return { ended: true, summary: '目前不在戰鬥中。' };

  const hero = world.hero;
  const enemy = combat.enemy;
  const rng = createRng(`${world.seed}::turn::${combat.id}::${combat.turn}::${action.type}`);
  const totals = getHeroTotalStats(world);
  const roundLog: string[] = [];

  combat.heroGuarding = false;
  combat.heroEvading = false;
  enemy.guarding = false;

  // Tick hero DoTs at start of turn
  if (!RACES[hero.race].immuneBleedPoison) {
    if ((hero.bleeding ?? 0) > 0) {
      hero.hp = Math.max(0, hero.hp - 3);
      hero.bleeding = (hero.bleeding ?? 1) - 1;
      roundLog.push('傷口持續流血（生命 -3）。');
    }
    if ((hero.poisoned ?? 0) > 0) {
      hero.hp = Math.max(0, hero.hp - 3);
      hero.poisoned = (hero.poisoned ?? 1) - 1;
      roundLog.push('體內劇毒發作（生命 -3）。');
    }
  }

  // -------- PLAYER ACTION PHASE --------
  if (action.type === 'flee') {
    const roll = roll2d6(rng);
    const bonus =
      Math.floor(totals.agility / 2) +
      (hero.classId === 'delver' ? 2 : 0) +
      (hero.race === 'goblin' ? 2 : 0);
    const total = roll.total + bonus;
    if (total >= 8) {
      const msg = `撤退檢定 (${total}) 成功！你借地形甩開了「${enemy.name}」，保住一命！`;
      pushLog(world, `險中撤退：脫離「${enemy.name}」`, msg, 'combat');
      world.activeCombat = null;
      return { ended: true, result: 'fled', summary: msg };
    }
    roundLog.push(`撤退失敗 (${total})！你露出破綻，敵人趁機追擊！`);
  } else if (action.type === 'guard') {
    combat.heroGuarding = true;
    const rec = hero.classId === 'vanguard' ? 5 : 3;
    hero.stamina = Math.min(hero.maxStamina, hero.stamina + rec);
    roundLog.push(`你收緊防禦架勢（本回合大幅減傷並回復 ${rec} 點耐力）。`);
  } else if (action.type === 'consumable') {
    const count = hero.consumables[action.id] ?? 0;
    if (count <= 0) {
      return { ended: false, summary: '該消耗品數量不足！' };
    }
    hero.consumables[action.id] -= 1;
    if (action.id === 'smoke_bomb') {
      const msg = `你擲出灰霧煙霧彈！濃煙遮蔽視線，全隊 100% 安全撤離「${enemy.name}」的殺局！`;
      pushLog(world, `煙霧脫身：逃離「${enemy.name}」`, msg, 'combat');
      world.activeCombat = null;
      return { ended: true, result: 'fled', summary: msg };
    } else if (action.id === 'bandage') {
      hero.bleeding = 0;
      hero.hp = Math.min(hero.maxHp, hero.hp + 12);
      roundLog.push('迅速纏上止血繃帶：止住流血並回復 12 點生命！');
    } else if (action.id === 'elixir') {
      hero.poisoned = 0;
      hero.corruption = Math.max(0, hero.corruption - 14);
      if (RACES[hero.race].needsArcaneRepair) {
        hero.hp = Math.min(hero.maxHp, hero.hp + 14);
        roundLog.push('灌注淨化藥劑修補石骸：回復 14 點生命並淨化 14 點腐化！');
      } else {
        roundLog.push('飲下淨化藥劑：驅散劇毒並淨化 14 點深淵腐化！');
      }
    } else if (action.id === 'firebomb') {
      const res = dealDamageToEnemy(world, 16, 'fire', 1.0);
      enemy.burning = Math.max(enemy.burning, 3);
      roundLog.push(
        `擲出煉金燃燒瓶！無視護甲造成 ${res.dealt} 點烈焰傷害並點燃 3 回合${res.hitWeakness ? '【命中致命弱點！】' : ''}！`,
      );
    } else if (action.id === 'venom') {
      combat.heroVenomActive = true;
      roundLog.push('將腐毒塗膏抹滿刃鋒：本次戰鬥所有武器攻擊將附加劇毒！');
    }
  } else if (action.type === 'scroll' && action.id === 'lightning_scroll') {
    if (hero.scrolls.lightning_scroll <= 0) {
      return { ended: false, summary: '沒有雷殛碎甲卷軸！' };
    }
    hero.scrolls.lightning_scroll -= 1;
    enemy.armor = Math.max(0, enemy.armor - 3);
    const res = dealDamageToEnemy(world, 20, 'arcane', 0.75);
    roundLog.push(
      `撕開雷殛碎甲卷軸！天雷劈碎敵方 3 點護甲並造成 ${res.dealt} 點秘法傷害${res.hitWeakness ? '【命中致命弱點！】' : ''}！`,
    );
  } else if (action.type === 'weapon_skill') {
    const family = hero.weapon.weaponFamily ?? 'sword';
    const skill = WEAPON_SKILLS[family].find((s) => s.id === action.skillId) ?? WEAPON_SKILLS[family][0];
    if (hero.stamina < skill.staminaCost) {
      return { ended: false, summary: `耐力不足（需要 ${skill.staminaCost} 點耐力），請改用普攻或防禦架勢回耐。` };
    }
    hero.stamina =
      skill.staminaCost === 0
        ? Math.min(hero.maxStamina, hero.stamina + 1)
        : hero.stamina - skill.staminaCost;

    if (skill.corruptionCost) {
      const cCost = getEffectiveSpellCorruption(hero, world, skill.corruptionCost);
      hero.corruption = Math.min(100, hero.corruption + cCost);
    }

    const statBase =
      family === 'staff'
        ? totals.arcana * 1.6
        : family === 'bow' || family === 'dagger'
          ? totals.agility * 1.45
          : totals.might * 1.5;
    let raw = (hero.weapon.attackBonus + statBase) * skill.damageMultiplier;
    const tag: DamageTag = combat.heroVenomActive ? 'poison' : hero.weapon.damageTag ?? skill.tag;
    let ignoreArmor = family === 'staff' ? 0.6 : family === 'bow' ? 0.3 : 0;

    if (skill.effect === 'backstab' && (enemy.bleeding > 0 || enemy.poisoned > 0 || enemy.vulnerableTurns > 0)) {
      raw *= 1.45;
      roundLog.push('抓住目標虛弱破綻發動致命影襲背刺！');
    }
    if (skill.effect === 'sunder_armor') {
      enemy.armor = Math.max(0, enemy.armor - 3);
      ignoreArmor = 0.5;
      roundLog.push('猛擊砸裂敵人 3 點護甲！');
    }
    if (skill.effect === 'parry_riposte') {
      combat.heroGuarding = true;
    }
    if (skill.effect === 'evade_shot') {
      combat.heroEvading = true;
    }
    if (skill.effect === 'arcane_shield') {
      combat.heroShield += 12;
      roundLog.push('展開靈能星盾（吸收 12 點傷害）！');
    }
    if (skill.effect === 'intimidate') {
      enemy.vulnerableTurns = Math.max(enemy.vulnerableTurns, 2);
    }

    const res = dealDamageToEnemy(world, raw, tag, ignoreArmor);
    if (skill.effect === 'bleed') {
      enemy.bleeding = Math.max(enemy.bleeding, 3);
    }
    if (combat.heroVenomActive) {
      enemy.poisoned = Math.max(enemy.poisoned, 3);
    }
    roundLog.push(
      `施展【${skill.name}】造成 ${res.dealt} 點${DAMAGE_TAG_LABELS[tag]}傷害${res.hitWeakness ? '【命中弱點 1.75x！】' : ''}。`,
    );
  } else if (action.type === 'class_art') {
    const cls = CLASSES[hero.classId];
    if (combat.classArtCooldown > 0) {
      return { ended: false, summary: `職業奧義尚在冷卻（剩餘 ${combat.classArtCooldown} 回合）。` };
    }
    if (hero.stamina < cls.art.staminaCost) {
      return { ended: false, summary: `耐力不足（需要 ${cls.art.staminaCost}）。` };
    }
    hero.stamina -= cls.art.staminaCost;
    combat.classArtCooldown = cls.art.cooldown;
    if (cls.art.corruptionCost) {
      const cCost = getEffectiveSpellCorruption(hero, world, cls.art.corruptionCost);
      hero.corruption = Math.min(100, hero.corruption + cCost);
    }

    if (hero.classId === 'vanguard') {
      combat.heroGuarding = true;
      combat.heroShield += 8;
      const res = dealDamageToEnemy(world, totals.might * 2 + 6, 'physical', 0.3);
      roundLog.push(`施展奧義【不屈壁壘】：護盾 +8、舉盾反震造成 ${res.dealt} 點傷害！`);
    } else if (hero.classId === 'ranger') {
      enemy.vulnerableTurns = Math.max(enemy.vulnerableTurns, 3);
      const res = dealDamageToEnemy(world, hero.weapon.attackBonus + totals.agility * 2.2, 'physical', 0.4);
      roundLog.push(`施展奧義【獵手標記】：標記弱點 3 回合並射出 ${res.dealt} 點穿刺傷害！`);
    } else if (hero.classId === 'delver') {
      combat.heroEvading = true;
      enemy.bleeding = Math.max(enemy.bleeding, 3);
      const res = dealDamageToEnemy(world, hero.weapon.attackBonus + totals.agility * 1.8, 'poison', 0.4);
      roundLog.push(`施展奧義【陰影煙幕】：造成 ${res.dealt} 點毒刃流血傷害並獲得完美閃避！`);
    } else if (hero.classId === 'arcanist') {
      const pwr = getEffectiveSpellPower(hero, world, 24);
      const res = dealDamageToEnemy(world, pwr, 'arcane', 1.0);
      roundLog.push(
        `施展奧義【星骸坍縮】：無視護甲轟出 ${res.dealt} 點秘法重擊${res.hitWeakness ? '【命中致命弱點！】' : ''}！`,
      );
    } else if (hero.classId === 'templar') {
      hero.bleeding = 0;
      hero.poisoned = 0;
      hero.hp = Math.min(hero.maxHp, hero.hp + 12);
      for (const c of hero.companions) {
        if (c.alive && !c.deserted) c.hp = Math.min(c.maxHp, c.hp + 10);
      }
      const res = dealDamageToEnemy(world, 15 + totals.arcana * 2, 'holy', 0.7);
      roundLog.push(
        `施展奧義【聖火祝禱】：神聖灼燒造成 ${res.dealt} 點傷害${res.hitWeakness ? '【命中弱點！】' : ''}，並治癒全隊與驅散負面狀態！`,
      );
    } else if (hero.classId === 'sellsword') {
      const res = dealDamageToEnemy(world, hero.weapon.attackBonus + totals.might * 1.8, 'sunder', 0.5);
      enemy.armor = Math.max(0, enemy.armor - 2);
      let compTotal = 0;
      for (const c of hero.companions) {
        if (!c.alive || c.deserted) continue;
        c.hp = Math.min(c.maxHp, c.hp + 5);
        c.loyalty = Math.min(100, c.loyalty + 5);
        const cr = dealDamageToEnemy(world, c.attack * 1.3, 'physical', 0.2);
        compTotal += cr.dealt;
      }
      roundLog.push(`施展奧義【合擊衝鋒】：破甲重擊 ${res.dealt} 點，率領隨從合擊追加 ${compTotal} 點傷害！`);
    }
  } else if (action.type === 'spell') {
    const spell = ARCANE_SPELLS[action.spellId];
    if (!spell || !spell.combatOnly) {
      return { ended: false, summary: '此法術無法在戰鬥中使用。' };
    }
    if (hero.stamina < spell.staminaCost) {
      return { ended: false, summary: `耐力不足（需要 ${spell.staminaCost}）。` };
    }
    hero.stamina -= spell.staminaCost;
    const cCost = getEffectiveSpellCorruption(hero, world, spell.corruptionCost);
    hero.corruption = Math.min(100, hero.corruption + cCost);
    const pwr = getEffectiveSpellPower(hero, world, spell.basePower);

    if (spell.id === 'bone_ward') {
      combat.heroShield += pwr;
      hero.hp = Math.min(hero.maxHp, hero.hp + 6);
      roundLog.push(`詠唱禁咒【${spell.name}】：獲得 ${pwr} 點星骨護盾並回復 6 點生命（腐化 +${cCost}）。`);
    } else {
      const res = dealDamageToEnemy(world, pwr, spell.tag, 0.85);
      if (spell.id === 'abyssal_nova') enemy.burning = Math.max(enemy.burning, 3);
      if (spell.id === 'soul_siphon') {
        const heal = Math.round(res.dealt * 0.6);
        hero.hp = Math.min(hero.maxHp, hero.hp + heal);
        roundLog.push(`詠唱禁咒【${spell.name}】吸取 ${heal} 點生命並造成 ${res.dealt} 點傷害（腐化 +${cCost}）！`);
      } else {
        roundLog.push(
          `詠唱禁咒【${spell.name}】造成 ${res.dealt} 點${DAMAGE_TAG_LABELS[spell.tag]}傷害${res.hitWeakness ? '【命中致命弱點！】' : ''}（腐化 +${cCost}）。`,
        );
      }
    }
  } else if (action.type === 'miracle') {
    const deity = world.mythos.deities.find((d) => d.id === action.deityId);
    const dev = hero.reputation.deityDevotion[action.deityId] ?? 0;
    if (!deity || dev < 15 || combat.miracleUsed) {
      return { ended: false, summary: '神祇寵愛不足（需 15 點）或本場戰鬥已呼喚過奇蹟。' };
    }
    combat.miracleUsed = true;
    hero.reputation.deityDevotion[action.deityId] = Math.max(0, dev - 10);
    // Rival deity factions dislike divine miracles of their foe!
    if (deity.rivalDeityId) {
      for (const f of world.factions) {
        if (f.patronDeityId === deity.rivalDeityId) {
          f.playerReputation = Math.max(-100, f.playerReputation - 5);
        }
      }
    }
    if (deity.domain === '時序' || deity.domain === '豐饒') {
      hero.hp = Math.min(hero.maxHp, hero.hp + 20);
      hero.bleeding = 0;
      hero.poisoned = 0;
      hero.corruption = Math.max(0, hero.corruption - 10);
      roundLog.push(`呼喚${deity.name}奇蹟【${deity.miracleName}】：回復 20 點生命、淨化腐化並驅散傷勢！`);
    } else {
      enemy.armor = Math.max(0, enemy.armor - 2);
      const res = dealDamageToEnemy(world, 24 + totals.charm * 2, deity.miracleTag, 0.8);
      roundLog.push(
        `呼喚${deity.name}奇蹟【${deity.miracleName}】：降下 ${res.dealt} 點神罰${res.hitWeakness ? '【命中致命弱點！】' : ''}！`,
      );
    }
  }

  // -------- COMPANION PHASE --------
  let guardianComp: (typeof hero.companions)[number] | undefined;
  if (enemy.hp > 0) {
    for (const comp of hero.companions) {
      if (!comp.alive || comp.deserted) continue;

      // Loyalty / Terror desertion check vs Tier 3/4 terrifying enemies!
      if (enemy.tier >= 3 && comp.loyalty < 30 && rng.chance(0.4)) {
        comp.deserted = true;
        roundLog.push(`【背叛逃亡】隨從「${comp.name}」因恐懼與低忠誠棄你而逃！`);
        addChronicle(world, {
          category: 'hero',
          title: `臨陣脫逃：隨從「${comp.name}」背叛`,
          summary: `面對強敵「${enemy.name}」時，隨從「${comp.name}」在絕境中拋棄「${hero.name}」逃逸無蹤。`,
          hex: hero.hex,
          heroId: hero.id,
        });
        continue;
      }

      if (comp.tactic === 'support') {
        hero.hp = Math.min(hero.maxHp, hero.hp + 6);
        hero.bleeding = 0;
        roundLog.push(`隨從「${comp.name}」替你包紮援護（生命 +6、止血）。`);
      } else if (comp.tactic === 'guard') {
        guardianComp = comp;
        combat.heroShield += 5;
        roundLog.push(`隨從「${comp.name}」舉盾擋在你身前（護盾 +5，隨時準備替你擋刀）！`);
      } else {
        const atkBonus = hero.classId === 'sellsword' ? 1.3 : 1.0;
        const res = dealDamageToEnemy(world, comp.attack * atkBonus, 'physical', 0.15);
        roundLog.push(`隨從「${comp.name}」協同攻擊造成 ${res.dealt} 點傷害。`);
      }
    }
  }

  // Tick enemy DoTs (Bleed / Poison / Burn)
  if (enemy.hp > 0) {
    if (enemy.bleeding > 0) {
      enemy.hp = Math.max(0, enemy.hp - 4);
      enemy.bleeding -= 1;
      roundLog.push(`敵人流血損耗 4 點生命。`);
    }
    if (enemy.poisoned > 0) {
      enemy.hp = Math.max(0, enemy.hp - 4);
      enemy.poisoned -= 1;
      roundLog.push(`敵人劇毒發作損耗 4 點生命。`);
    }
    if (enemy.burning > 0) {
      const burnDmg = enemy.weakness === 'fire' ? 8 : 5;
      enemy.hp = Math.max(0, enemy.hp - burnDmg);
      enemy.burning -= 1;
      roundLog.push(`烈焰灼燒敵人 ${burnDmg} 點生命！`);
    }
  }

  // -------- CHECK VICTORY --------
  if (enemy.hp <= 0) {
    return handleCombatVictory(world, roundLog);
  }

  // -------- ENEMY TELEGRAPHED TURN --------
  const intent = enemy.intent;
  if (intent.type === 'guard_counter') {
    enemy.guarding = true;
  }

  const evaded = combat.heroEvading || rng.chance(totals.evasion / 100);
  if (evaded) {
    roundLog.push(`你靈巧側身閃開了「${enemy.name}」的【${intent.label}】！`);
  } else {
    let incoming = intent.damage;
    if (intent.type === 'armor_break') {
      incoming = Math.max(2, incoming - Math.floor(totals.armor / 2));
    } else if (intent.type === 'abyssal_curse') {
      const cGain = Math.max(2, Math.round(8 * world.era.corruptionMod * (1 - RACES[hero.race].corruptionResist)));
      hero.corruption = Math.min(100, hero.corruption + cGain);
      roundLog.push(`深淵低語侵蝕理智（腐化 +${cGain}，目前 ${hero.corruption}/100）！`);
    } else {
      incoming = Math.max(1, incoming - totals.armor);
    }

    if (combat.heroGuarding) {
      incoming = Math.max(1, Math.round(incoming * 0.45));
    }

    // Shield absorbs damage first
    if (combat.heroShield > 0) {
      const absorbed = Math.min(combat.heroShield, incoming);
      combat.heroShield -= absorbed;
      incoming -= absorbed;
    }

    // Guarding companion takes half damage & may die heroically!
    if (guardianComp && incoming > 2) {
      const soaked = Math.ceil(incoming * 0.5);
      incoming -= soaked;
      guardianComp.hp = Math.max(0, guardianComp.hp - Math.max(1, soaked - Math.floor(guardianComp.defense / 2)));
      roundLog.push(`隨從「${guardianComp.name}」為你擋下 ${soaked} 點致命傷害！`);
      if (guardianComp.hp <= 0) {
        guardianComp.alive = false;
        roundLog.push(`【悲劇陣亡】忠誠隨從「${guardianComp.name}」為保護你戰死沙場！`);
        hero.deeds.push(`隨從「${guardianComp.name}」在與「${enemy.name}」血戰時為護主犧牲`);
        addChronicle(world, {
          category: 'death',
          title: `隨從殉難：「${guardianComp.name}」護主戰死`,
          summary: `${RACES[guardianComp.race].name}隨從「${guardianComp.name}」在與「${enemy.name}」的死戰中替「${hero.name}」擋下致命一擊而壯烈陣亡。`,
          hex: hero.hex,
          heroId: hero.id,
        });
      }
    }

    hero.hp = Math.max(0, hero.hp - incoming);
    roundLog.push(`「${enemy.name}」施展【${intent.label}】造成 ${incoming} 點傷害！`);

    // Sword Parry Riposte counterattack!
    if (combat.heroGuarding && hero.weapon.weaponFamily === 'sword' && incoming > 0) {
      const rip = dealDamageToEnemy(world, hero.weapon.attackBonus + totals.might, 'physical', 0.25);
      roundLog.push(`劍勢反擊！順勢反斬「${enemy.name}」${rip.dealt} 點傷害！`);
      if (enemy.hp <= 0) {
        return handleCombatVictory(world, roundLog);
      }
    }

    // Status effects from intent
    if (!RACES[hero.race].immuneBleedPoison) {
      if (intent.type === 'bleed_rend') hero.bleeding = Math.max(hero.bleeding ?? 0, 2);
      if (intent.type === 'poison_spit') hero.poisoned = Math.max(hero.poisoned ?? 0, 2);
    }

    // Permanent Scar check on heavy unblocked hits!
    const heavyRatio = incoming / Math.max(1, hero.maxHp);
    const scarChance = Math.max(
      0,
      (heavyRatio >= 0.32 ? 0.35 : 0) -
        RACES[hero.race].scarResist * 0.4 -
        (hero.classId === 'vanguard' ? 0.18 : 0),
    );
    if (hero.hp > 0 && hero.scars.length < 4 && rng.chance(scarChance)) {
      const pool = PERMANENT_SCARS.filter((s) => !hero.scars.some((hs) => hs.name === s.name));
      if (pool.length > 0) {
        const picked = rng.pick(pool);
        hero.scars.push({
          ...picked,
          id: `scar_${world.year}_${hero.scars.length + 1}`,
          year: world.year,
        });
        if (picked.maxHpPenalty) {
          hero.maxHp = Math.max(14, hero.maxHp - picked.maxHpPenalty);
          hero.hp = Math.min(hero.hp, hero.maxHp);
        }
        if (picked.statPenalty) {
          for (const [k, v] of Object.entries(picked.statPenalty)) {
            const key = k as keyof typeof hero.stats;
            hero.stats[key] = Math.max(1, hero.stats[key] + (v ?? 0));
          }
        }
        roundLog.push(`【永久傷疤】重創留下了無法抹去的「${picked.name}」！`);
      }
    }
  }

  // -------- CHECK INEVITABLE DEATH OR CORRUPTION OVERLOAD --------
  if (hero.hp <= 0) {
    const bestiaryEntry = world.bestiary[enemy.bestiaryId];
    if (bestiaryEntry) {
      bestiaryEntry.heroesSlain.push(`第 ${hero.generation} 世代「${hero.name}」（${world.year}年）`);
    }
    if (enemy.beastId) {
      const titan = world.mythos.titans.find((t) => t.id === enemy.beastId);
      if (titan) {
        titan.killCount += 1;
        titan.victims.push(`第 ${hero.generation} 世代「${hero.name}」（${world.year}年）`);
      }
    }
    combat.log = [...combat.log, ...roundLog, `你在「${enemy.name}」的致命攻勢下倒下了……`];
    return {
      ended: true,
      result: 'hero_fallen',
      summary: `於紀元 ${world.year} 年戰死於「${enemy.name}」之手`,
    };
  }

  if (hero.corruption >= 100) {
    combat.log = [...combat.log, ...roundLog, `深淵腐化徹底吞噬了你的心智……`];
    return {
      ended: true,
      result: 'hero_corrupted',
      summary: `深淵腐化破百，理智崩毀化為墮落魔頭`,
    };
  }

  // Advance turn & roll next telegraphed intent
  combat.turn += 1;
  if (combat.classArtCooldown > 0) combat.classArtCooldown -= 1;
  if (enemy.vulnerableTurns > 0) enemy.vulnerableTurns -= 1;
  enemy.intent = rollEnemyIntent(enemy, rng);
  combat.log = [...combat.log, ...roundLog].slice(-18);

  return { ended: false, summary: roundLog.join(' ') };
}

function handleCombatVictory(world: WorldState, roundLog: string[]): CombatTurnOutcome {
  const combat = world.activeCombat!;
  const enemy = combat.enemy;
  const hero = world.hero;

  hero.kills += 1;
  const xpGain = Math.round((12 + enemy.tier * 14) * RACES[hero.race].xpMultiplier);
  hero.xp += xpGain;
  const goldGain = Math.round(enemy.lootGold * RACES[hero.race].lootBonus);
  hero.gold += goldGain;
  hero.reputation.renown += enemy.tier * 5;
  hero.stamina = hero.maxStamina;
  hero.bleeding = 0;

  if (world.bestiary[enemy.bestiaryId]) {
    world.bestiary[enemy.bestiaryId].kills += 1;
  }

  const extras: string[] = [`經驗 +${xpGain}`, `金幣 +${goldGain}`];

  if (enemy.lootItem) {
    const stamped = appendProvenance(
      enemy.lootItem,
      `紀元 ${world.year} 年：由第 ${hero.generation} 世代「${hero.name}」擊敗「${enemy.name}」後繳獲。`,
    );
    if (combat.source === 'delve' && world.activeDelve) {
      world.activeDelve.lootItems.push(stamped);
    } else {
      hero.inventory.push(stamped);
    }
    extras.push(`獲得【${stamped.name}】`);
    if (stamped.isArtifact) {
      world.artifacts[stamped.id] = stamped;
      if (hero.personalVow.kind === 'recover_artifact' && hero.personalVow.targetId === stamped.id) {
        hero.personalVow.completed = true;
        hero.reputation.renown += 35;
        hero.reputation.honor += 15;
        extras.push('★ 個人命願達成！');
      }
    }
  }

  if (enemy.lootTradeGood) {
    if (combat.source === 'delve' && world.activeDelve) {
      world.activeDelve.lootGoods[enemy.lootTradeGood] =
        (world.activeDelve.lootGoods[enemy.lootTradeGood] ?? 0) + 1;
    } else {
      hero.tradeGoods[enemy.lootTradeGood] = (hero.tradeGoods[enemy.lootTradeGood] ?? 0) + 1;
    }
    extras.push('獲得稀世戰利素材');
  }

  // If this was a Mythic Titan / Forgotten Beast -> Legend!
  if (enemy.beastId) {
    const titan = world.mythos.titans.find((t) => t.id === enemy.beastId);
    if (titan) {
      titan.status = 'slain';
      titan.slainByHeroName = hero.name;
      titan.slainYear = world.year;
      hero.reputation.renown += 45;
      hero.reputation.titles = [...new Set([...hero.reputation.titles, `巨獸屠夫（斬殺${titan.name}）`])];
      hero.deeds.push(`紀元 ${world.year} 年親手斬殺遺忘巨獸「${titan.name}」`);
      addChronicle(world, {
        category: 'beast',
        title: `屠龍史詩：${hero.name}斬殺遺忘巨獸「${titan.name}」`,
        summary: `第 ${hero.generation} 世代「${hero.name}」終結了肆虐多年的${titan.material}${titan.form}「${titan.name}」，震驚天下！`,
        hex: hero.hex,
        heroId: hero.id,
      });
      if (hero.personalVow.kind === 'slay_beast' && hero.personalVow.targetId === titan.id) {
        hero.personalVow.completed = true;
        extras.push('★ 個人命願達成！');
      }
    }
  }

  // If this was a World Threat Nemesis -> Trigger Power Vacuum!
  if (enemy.threatId) {
    const vac = resolveThreatWithPowerVacuum(world, enemy.threatId);
    if (vac) {
      extras.push(`平息危機！權力真空催生新禍「${vac.successor.name}」`);
    }
    if (hero.personalVow.kind === 'resolve_crisis' && hero.personalVow.targetId === enemy.threatId) {
      hero.personalVow.completed = true;
    }
  }

  // If this was a War Front Battle -> Shift war score dramatically!
  if (enemy.warId) {
    const war = world.wars.find((w) => w.id === enemy.warId && w.status === 'active');
    if (war) {
      war.warScore -= 45;
      hero.reputation.renown += 18;
      hero.reputation.honor += 10;
      extras.push(`重創進犯軍先鋒，扭轉「${war.name}」戰局！`);
    }
  }

  // Complete matching active quests
  for (const q of world.quests) {
    if (
      !q.completed &&
      q.targetHex.q === hero.hex.q &&
      q.targetHex.r === hero.hex.r &&
      (q.kind === 'bounty_hunt' || q.kind === 'purge_rift' || q.kind === 'war_front' || q.kind === 'personal_favor')
    ) {
      q.completed = true;
      hero.gold += q.rewardGold;
      hero.reputation.renown += q.rewardRenown;
      extras.push(`完成委託「${q.title}」(+${q.rewardGold}金)`);
    }
  }

  checkLevelUp(world, roundLog);
  hero.reputation.titles = evaluateDynamicTitles(hero);

  const summary = `擊敗【${enemy.name}】！${extras.join('・')}。`;
  pushLog(world, `凱旋：擊倒「${enemy.name}」`, summary, 'combat');

  // Remove defeated monster from the walkable Local Zone & leave battlefield bones behind!
  if (combat.zoneActorId) {
    world.clearedZoneActorIds[combat.zoneActorId] = true;
    if (world.localZone) {
      const actor = world.localZone.actors.find((a) => a.id === combat.zoneActorId);
      if (actor) {
        const idx = actor.y * world.localZone.width + actor.x;
        if (world.localZone.tiles[idx] !== 'stairs_down' && world.localZone.tiles[idx] !== 'stairs_up') {
          world.localZone.tiles[idx] = 'bones';
        }
        world.localZone.actors = world.localZone.actors.filter((a) => a.id !== combat.zoneActorId);
      }
    }
  }

  world.activeCombat = null;

  return { ended: true, result: 'victory', summary };
}
