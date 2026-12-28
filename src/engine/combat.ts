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
  CombatEffectBadge,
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
  | { type: 'unleash_momentum' }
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

export function syncCombatTarget(combat: CombatState): EnemyInstance {
  if (!combat.enemies || combat.enemies.length === 0) {
    combat.enemies = [combat.enemy];
  }
  const current = combat.enemies.find((e) => e.id === combat.targetEnemyId && e.hp > 0);
  if (current) {
    combat.enemy = current;
    return current;
  }
  const nextFront = combat.enemies.find((e) => e.hp > 0 && (e.row ?? 'front') === 'front');
  const nextAny = nextFront ?? combat.enemies.find((e) => e.hp > 0) ?? combat.enemies[0];
  combat.targetEnemyId = nextAny.id;
  combat.enemy = nextAny;
  return nextAny;
}

export function selectCombatTarget(world: WorldState, enemyId: string): boolean {
  const combat = world.activeCombat;
  if (!combat) return false;
  const found = combat.enemies.find((e) => e.id === enemyId && e.hp > 0);
  if (!found) return false;
  combat.targetEnemyId = found.id;
  combat.enemy = found;
  return true;
}

export function startCombat(
  world: WorldState,
  enemy: EnemyInstance,
  description: string,
  source: CombatState['source'],
  meta?: { siteId?: string; questId?: string; zoneActorId?: string; allies?: EnemyInstance[] },
): CombatState {
  registerBestiaryEntry(world, enemy, description);

  enemy.row = enemy.row ?? 'front';
  enemy.roleLabel = enemy.roleLabel ?? (enemy.tier === 4 ? '遺忘巨獸' : enemy.isNemesis ? '戰陣首領' : '前排主力');

  const enemies: EnemyInstance[] = [enemy, ...(meta?.allies ?? [])];
  const squadLine =
    enemies.length > 1
      ? `遭遇敵方戰陣（共 ${enemies.length} 名敵軍）：【${enemies.map((e) => `${e.name}(${e.row === 'back' ? '後排' : '前排'})`).join('、')}】！點擊敵方目標即可切換集火對象！`
      : `遭遇強敵【${enemy.name}${enemy.title ? `・${enemy.title}` : ''}】（Tier ${enemy.tier}，HP ${enemy.maxHp}／護甲 ${enemy.armor}）！`;

  const log: string[] = [squadLine];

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
    enemies,
    targetEnemyId: enemy.id,
    turn: 1,
    momentum: 0,
    heroGuarding: false,
    heroShield: 0,
    heroVenomActive: false,
    heroEvading: false,
    classArtCooldown: 0,
    miracleUsed: false,
    log,
    lastEffects: [],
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

function addMomentum(combat: CombatState, amount: number): void {
  combat.momentum = Math.max(0, Math.min(100, (combat.momentum ?? 0) + amount));
}

function pushEffect(combat: CombatState, badge: CombatEffectBadge): void {
  if (!combat.lastEffects) combat.lastEffects = [];
  combat.lastEffects.push(badge);
}

function dealDamageToTarget(
  world: WorldState,
  target: EnemyInstance,
  rawDamage: number,
  tag: DamageTag,
  ignoreArmorRatio = 0,
  isRangedOrAoE = false,
  armorBrokenThisHit = false,
): { dealt: number; hitWeakness: boolean; staggered: boolean; killed: boolean; grazedBackline: boolean } {
  const combat = world.activeCombat!;
  let dmg = rawDamage;
  let grazedBackline = false;

  // Frontline Cover Rule: Melee strikes against Backline enemies while Frontline guards stand deal -25% damage!
  const hasLivingFront = combat.enemies.some((e) => e.hp > 0 && (e.row ?? 'front') === 'front');
  if (!isRangedOrAoE && target.row === 'back' && hasLivingFront) {
    dmg *= 0.75;
    grazedBackline = true;
  }

  // Ranger passive +25% vs biome beasts & Forgotten Beasts!
  if (
    world.hero.classId === 'ranger' &&
    (target.category === 'biome' || target.category === 'forgotten_beast')
  ) {
    dmg *= 1.25;
  }

  if (target.vulnerableTurns > 0) {
    dmg *= 1.35;
  }

  // Weakness exploitation (1.75x + unlocks Bestiary + triggers Stagger!)
  const hitWeakness = Boolean(target.weakness && target.weakness === tag);
  if (hitWeakness) {
    dmg *= 1.75;
    revealBestiaryWeakness(world, target.bestiaryId);
  }

  if (target.guarding) {
    dmg *= 0.65;
  }

  const effectiveArmor = Math.max(0, Math.round(target.armor * (1 - ignoreArmorRatio)));
  const finalDamage = Math.max(1, Math.round(dmg - effectiveArmor));
  const wasAlive = target.hp > 0;
  target.hp = Math.max(0, target.hp - finalDamage);
  const killed = wasAlive && target.hp <= 0;

  let staggered = false;
  if (!killed && (hitWeakness || armorBrokenThisHit)) {
    target.staggeredTurns = Math.max(target.staggeredTurns ?? 0, 1);
    staggered = true;
  }

  if (world.hero.weapon.lifesteal && world.hero.weapon.lifesteal > 0 && finalDamage > 0) {
    world.hero.hp = Math.min(world.hero.maxHp, world.hero.hp + world.hero.weapon.lifesteal);
  }

  addMomentum(combat, killed ? 24 : hitWeakness || staggered ? 20 : 12);
  pushEffect(combat, {
    targetId: target.id,
    text: killed
      ? `-${finalDamage} 擊破!`
      : hitWeakness
        ? `-${finalDamage} 弱點!`
        : grazedBackline
          ? `-${finalDamage} (前排掩護)`
          : `-${finalDamage}`,
    tone: hitWeakness ? 'weak' : 'dmg',
  });
  if (staggered) {
    pushEffect(combat, { targetId: target.id, text: '破防暈眩!', tone: 'stagger' });
  }

  return { dealt: finalDamage, hitWeakness, staggered, killed, grazedBackline };
}

function getLivingEnemies(combat: CombatState): EnemyInstance[] {
  return combat.enemies.filter((e) => e.hp > 0);
}

function getCleaveTargets(combat: CombatState, primary: EnemyInstance): EnemyInstance[] {
  const living = getLivingEnemies(combat);
  const others = living.filter((e) => e.id !== primary.id);
  if (others.length === 0) return [primary];
  const secondary = others.find((e) => (e.row ?? 'front') === 'front') ?? others[0];
  return [primary, secondary];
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
  const primary = syncCombatTarget(combat);
  const rng = createRng(`${world.seed}::turn::${combat.id}::${combat.turn}::${action.type}`);
  const totals = getHeroTotalStats(world);
  const roundLog: string[] = [];

  combat.lastEffects = [];
  combat.heroGuarding = false;
  combat.heroEvading = false;
  for (const e of combat.enemies) {
    e.guarding = false;
  }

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
      const msg = `撤退檢定 (${total}) 成功！你借地形甩開了「${primary.name}」等敵軍，保住一命！`;
      pushLog(world, `險中撤退：脫離敵陣`, msg, 'combat');
      world.activeCombat = null;
      return { ended: true, result: 'fled', summary: msg };
    }
    roundLog.push(`撤退失敗 (${total})！露出破綻，敵陣趁機圍攻！`);
  } else if (action.type === 'guard') {
    combat.heroGuarding = true;
    const rec = hero.classId === 'vanguard' ? 5 : 3;
    hero.stamina = Math.min(hero.maxStamina, hero.stamina + rec);
    addMomentum(combat, 15);
    pushEffect(combat, { targetId: 'hero', text: `防禦 +${rec}耐`, tone: 'shield' });
    roundLog.push(`你收緊防禦架勢（本回合大幅減傷、耐力 +${rec}、戰意 +15）。`);
  } else if (action.type === 'unleash_momentum') {
    if ((combat.momentum ?? 0) < 100) {
      return { ended: false, summary: '戰意尚未蓄滿 100%！' };
    }
    combat.momentum = 0;
    hero.stamina = Math.min(hero.maxStamina, hero.stamina + 2);
    const living = getLivingEnemies(combat);
    let totalDmg = 0;
    for (const en of living) {
      const prevArmor = en.armor;
      en.armor = Math.max(0, en.armor - 2);
      en.vulnerableTurns = Math.max(en.vulnerableTurns, 2);
      const res = dealDamageToTarget(
        world,
        en,
        hero.weapon.attackBonus + totals.might * 1.8 + totals.agility * 1.2 + 12,
        'sunder',
        0.75,
        true,
        prevArmor > 0 && en.armor === 0,
      );
      totalDmg += res.dealt;
    }
    combat.momentum = 0; // Reset cleanly after finisher
    roundLog.push(`【戰意爆發・全軍破陣】席捲全場 ${living.length} 名敵軍，總計轟出 ${totalDmg} 點破甲傷害並全體易傷！`);
  } else if (action.type === 'consumable') {
    const count = hero.consumables[action.id] ?? 0;
    if (count <= 0) {
      return { ended: false, summary: '該消耗品數量不足！' };
    }
    hero.consumables[action.id] -= 1;
    if (action.id === 'smoke_bomb') {
      const msg = `你擲出灰霧煙霧彈！濃煙籠罩戰場，全隊 100% 安全撤離「${primary.name}」敵陣！`;
      pushLog(world, `煙霧脫身：逃離敵陣`, msg, 'combat');
      world.activeCombat = null;
      return { ended: true, result: 'fled', summary: msg };
    } else if (action.id === 'bandage') {
      hero.bleeding = 0;
      hero.hp = Math.min(hero.maxHp, hero.hp + 12);
      pushEffect(combat, { targetId: 'hero', text: '+12 HP', tone: 'heal' });
      roundLog.push('迅速纏上止血繃帶：止住流血並回復 12 點生命！');
    } else if (action.id === 'elixir') {
      hero.poisoned = 0;
      hero.corruption = Math.max(0, hero.corruption - 14);
      if (RACES[hero.race].needsArcaneRepair) {
        hero.hp = Math.min(hero.maxHp, hero.hp + 14);
        pushEffect(combat, { targetId: 'hero', text: '+14 修補', tone: 'heal' });
        roundLog.push('灌注淨化藥劑修補石骸：回復 14 點生命並淨化 14 點腐化！');
      } else {
        pushEffect(combat, { targetId: 'hero', text: '淨化 -14', tone: 'heal' });
        roundLog.push('飲下淨化藥劑：驅散劇毒並淨化 14 點深淵腐化！');
      }
    } else if (action.id === 'firebomb') {
      const living = getLivingEnemies(combat);
      let anyWeak = false;
      let totalDmg = 0;
      for (const en of living) {
        const res = dealDamageToTarget(world, en, 16, 'fire', 1.0, true);
        en.burning = Math.max(en.burning, 3);
        totalDmg += res.dealt;
        if (res.hitWeakness) anyWeak = true;
      }
      roundLog.push(
        `擲出煉金燃燒瓶【全體 AoE】！烈火吞噬 ${living.length} 名敵人（總傷害 ${totalDmg}、點燃 3 回合${anyWeak ? '、命中致命弱點並破防暈眩！' : ''}）！`,
      );
    } else if (action.id === 'venom') {
      combat.heroVenomActive = true;
      pushEffect(combat, { targetId: 'hero', text: '淬毒武裝', tone: 'shield' });
      roundLog.push('將腐毒塗膏抹滿刃鋒：本次戰鬥所有武器攻擊將附加劇毒！');
    }
  } else if (action.type === 'scroll' && action.id === 'lightning_scroll') {
    if (hero.scrolls.lightning_scroll <= 0) {
      return { ended: false, summary: '沒有雷殛碎甲卷軸！' };
    }
    hero.scrolls.lightning_scroll -= 1;
    const living = getLivingEnemies(combat);
    let totalDmg = 0;
    for (const en of living) {
      const prevA = en.armor;
      en.armor = Math.max(0, en.armor - 3);
      const res = dealDamageToTarget(world, en, 20, 'arcane', 0.75, true, prevA > 0 && en.armor === 0);
      totalDmg += res.dealt;
    }
    roundLog.push(`撕開雷殛碎甲卷軸【全體 AoE】！天雷轟碎全場護甲並造成總計 ${totalDmg} 點秘法傷害！`);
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
    const baseRaw = (hero.weapon.attackBonus + statBase) * skill.damageMultiplier;
    const tag: DamageTag = combat.heroVenomActive ? 'poison' : hero.weapon.damageTag ?? skill.tag;
    const scope = skill.targetScope ?? 'single';
    const isRangedOrAoE = scope === 'ranged' || scope === 'all' || family === 'bow' || family === 'staff';
    const targets: EnemyInstance[] =
      scope === 'all'
        ? getLivingEnemies(combat)
        : scope === 'cleave'
          ? getCleaveTargets(combat, primary)
          : [primary];

    if (skill.effect === 'parry_riposte') combat.heroGuarding = true;
    if (skill.effect === 'evade_shot') combat.heroEvading = true;
    if (skill.effect === 'arcane_shield') {
      combat.heroShield += 12;
      pushEffect(combat, { targetId: 'hero', text: '+12 護盾', tone: 'shield' });
      roundLog.push('展開靈能星盾（吸收 12 點傷害）！');
    }

    const hitParts: string[] = [];
    targets.forEach((en, idx) => {
      let raw = idx === 0 ? baseRaw : baseRaw * 0.82;
      let ignoreArmor = family === 'staff' ? 0.6 : family === 'bow' ? 0.3 : 0;
      let armorBroke = false;

      if (skill.effect === 'backstab' && (en.bleeding > 0 || en.poisoned > 0 || en.vulnerableTurns > 0)) {
        raw *= 1.45;
      }
      if (skill.effect === 'sunder_armor') {
        const prevA = en.armor;
        en.armor = Math.max(0, en.armor - 3);
        ignoreArmor = 0.5;
        armorBroke = prevA > 0 && en.armor === 0;
      }
      if (skill.effect === 'intimidate') {
        en.vulnerableTurns = Math.max(en.vulnerableTurns, 2);
      }

      const res = dealDamageToTarget(world, en, raw, tag, ignoreArmor, isRangedOrAoE, armorBroke);
      if (skill.effect === 'bleed') en.bleeding = Math.max(en.bleeding, 3);
      if (combat.heroVenomActive) en.poisoned = Math.max(en.poisoned, 3);

      hitParts.push(
        `${en.name} -${res.dealt}${res.hitWeakness ? '[弱點!]' : ''}${res.staggered ? '[暈眩!]' : ''}${res.killed ? '[擊破]' : ''}`,
      );
    });

    roundLog.push(
      `施展【${skill.name}】(${DAMAGE_TAG_LABELS[tag]})：${hitParts.join('、')}。`,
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
      combat.heroShield += 10;
      pushEffect(combat, { targetId: 'hero', text: '+10 盾', tone: 'shield' });
      const targets = getCleaveTargets(combat, primary);
      let sum = 0;
      for (const en of targets) {
        sum += dealDamageToTarget(world, en, totals.might * 1.9 + 6, 'physical', 0.35, false).dealt;
      }
      roundLog.push(`施展奧義【不屈壁壘】：護盾 +10、盾衝橫掃 ${targets.length} 敵造成 ${sum} 點傷害！`);
    } else if (hero.classId === 'ranger') {
      primary.vulnerableTurns = Math.max(primary.vulnerableTurns, 3);
      const res = dealDamageToTarget(world, primary, hero.weapon.attackBonus + totals.agility * 2.3, 'physical', 0.45, true);
      roundLog.push(`施展奧義【獵手標記】：鎖定並貫穿「${primary.name}」造成 ${res.dealt} 點穿刺傷害（易傷 3 回合）！`);
    } else if (hero.classId === 'delver') {
      combat.heroEvading = true;
      const targets = getCleaveTargets(combat, primary);
      let sum = 0;
      for (const en of targets) {
        en.bleeding = Math.max(en.bleeding, 3);
        sum += dealDamageToTarget(world, en, hero.weapon.attackBonus + totals.agility * 1.65, 'poison', 0.4, true).dealt;
      }
      roundLog.push(`施展奧義【陰影煙幕】：毒刃襲擊 ${targets.length} 名敵人（${sum} 點傷害＋流血）並獲得完美閃避！`);
    } else if (hero.classId === 'arcanist') {
      const pwr = getEffectiveSpellPower(hero, world, 22);
      const living = getLivingEnemies(combat);
      let sum = 0;
      for (const en of living) {
        sum += dealDamageToTarget(world, en, pwr, 'arcane', 1.0, true).dealt;
      }
      roundLog.push(`施展奧義【星骸坍縮・全體】：星爆橫掃 ${living.length} 名敵軍造成總計 ${sum} 點無視護甲秘法傷害！`);
    } else if (hero.classId === 'templar') {
      hero.bleeding = 0;
      hero.poisoned = 0;
      hero.hp = Math.min(hero.maxHp, hero.hp + 12);
      pushEffect(combat, { targetId: 'hero', text: '+12 HP', tone: 'heal' });
      for (const c of hero.companions) {
        if (c.alive && !c.deserted) c.hp = Math.min(c.maxHp, c.hp + 10);
      }
      const living = getLivingEnemies(combat);
      let sum = 0;
      for (const en of living) {
        sum += dealDamageToTarget(world, en, 14 + totals.arcana * 1.8, 'holy', 0.7, true).dealt;
      }
      roundLog.push(`施展奧義【聖火祝禱・全體】：神聖烈光灼燒 ${living.length} 敵（共 ${sum} 傷），並治癒全隊與驅散傷勢！`);
    } else if (hero.classId === 'sellsword') {
      const living = getLivingEnemies(combat);
      let sum = 0;
      for (const en of living) {
        const prevA = en.armor;
        en.armor = Math.max(0, en.armor - 2);
        sum += dealDamageToTarget(world, en, hero.weapon.attackBonus + totals.might * 1.5, 'sunder', 0.5, true, prevA > 0 && en.armor === 0).dealt;
      }
      let compTotal = 0;
      const focusNow = syncCombatTarget(combat);
      for (const c of hero.companions) {
        if (!c.alive || c.deserted || focusNow.hp <= 0) continue;
        c.hp = Math.min(c.maxHp, c.hp + 6);
        c.loyalty = Math.min(100, c.loyalty + 5);
        compTotal += dealDamageToTarget(world, focusNow, c.attack * 1.35, 'physical', 0.25, true).dealt;
      }
      roundLog.push(`施展奧義【合擊衝鋒・全體】：破甲橫掃造成 ${sum} 點傷害，率領隨從合擊追加 ${compTotal} 點！`);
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
      pushEffect(combat, { targetId: 'hero', text: `+${pwr} 盾`, tone: 'shield' });
      roundLog.push(`詠唱禁咒【${spell.name}】：獲得 ${pwr} 點星骨護盾並回復 6 點生命（腐化 +${cCost}）。`);
    } else if (spell.id === 'abyssal_nova') {
      const living = getLivingEnemies(combat);
      let sum = 0;
      for (const en of living) {
        en.burning = Math.max(en.burning, 3);
        sum += dealDamageToTarget(world, en, pwr * 0.85, spell.tag, 0.85, true).dealt;
      }
      roundLog.push(`詠唱禁咒【${spell.name}・全體】：深淵火浪吞噬 ${living.length} 敵造成 ${sum} 傷並全體灼燒（腐化 +${cCost}）！`);
    } else {
      const res = dealDamageToTarget(world, primary, pwr, spell.tag, 0.85, true);
      if (spell.id === 'soul_siphon') {
        const heal = Math.round(res.dealt * 0.6);
        hero.hp = Math.min(hero.maxHp, hero.hp + heal);
        pushEffect(combat, { targetId: 'hero', text: `+${heal} HP`, tone: 'heal' });
        roundLog.push(`詠唱禁咒【${spell.name}】吸取 ${heal} 生命並重創「${primary.name}」${res.dealt} 傷（腐化 +${cCost}）！`);
      } else {
        roundLog.push(
          `詠唱禁咒【${spell.name}】穿透轟擊「${primary.name}」造成 ${res.dealt} 點${DAMAGE_TAG_LABELS[spell.tag]}傷害${res.hitWeakness ? '【命中弱點並暈眩！】' : ''}（腐化 +${cCost}）。`,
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
      for (const c of hero.companions) {
        if (c.alive && !c.deserted) c.hp = Math.min(c.maxHp, c.hp + 15);
      }
      pushEffect(combat, { targetId: 'hero', text: '+20 神癒', tone: 'heal' });
      roundLog.push(`呼喚${deity.name}奇蹟【${deity.miracleName}】：治癒全隊、淨化腐化並驅散傷勢！`);
    } else {
      const living = getLivingEnemies(combat);
      let sum = 0;
      for (const en of living) {
        const prevA = en.armor;
        en.armor = Math.max(0, en.armor - 2);
        sum += dealDamageToTarget(world, en, 22 + totals.charm * 2, deity.miracleTag, 0.8, true, prevA > 0 && en.armor === 0).dealt;
      }
      roundLog.push(`呼喚${deity.name}奇蹟【${deity.miracleName}・全體】：天降神罰重創 ${living.length} 敵總計 ${sum} 點傷害！`);
    }
  }

  // Re-sync target if primary died!
  syncCombatTarget(combat);

  // -------- COMPANION PHASE --------
  let guardianComp: (typeof hero.companions)[number] | undefined;
  if (getLivingEnemies(combat).length > 0) {
    const highestTier = Math.max(...getLivingEnemies(combat).map((e) => e.tier));
    for (const comp of hero.companions) {
      if (!comp.alive || comp.deserted) continue;

      if (highestTier >= 3 && comp.loyalty < 30 && rng.chance(0.4)) {
        comp.deserted = true;
        roundLog.push(`【背叛逃亡】隨從「${comp.name}」因恐懼與低忠誠棄你而逃！`);
        addChronicle(world, {
          category: 'hero',
          title: `臨陣脫逃：隨從「${comp.name}」背叛`,
          summary: `面對強敵陣線時，隨從「${comp.name}」在絕境中拋棄「${hero.name}」逃逸無蹤。`,
          hex: hero.hex,
          heroId: hero.id,
        });
        continue;
      }

      if (comp.tactic === 'support') {
        hero.hp = Math.min(hero.maxHp, hero.hp + 6);
        hero.bleeding = 0;
        pushEffect(combat, { targetId: 'hero', text: '+6 援護', tone: 'heal' });
        roundLog.push(`隨從「${comp.name}」替你包紮援護（生命 +6、止血）。`);
      } else if (comp.tactic === 'guard') {
        guardianComp = comp;
        combat.heroShield += 6;
        pushEffect(combat, { targetId: 'hero', text: '+6 盾', tone: 'shield' });
        roundLog.push(`隨從「${comp.name}」舉盾擋在陣前（護盾 +6，準備替你分擔敵軍圍攻）！`);
      } else {
        const focus = syncCombatTarget(combat);
        if (focus.hp > 0) {
          const atkBonus = hero.classId === 'sellsword' ? 1.3 : 1.0;
          const res = dealDamageToTarget(world, focus, comp.attack * atkBonus, 'physical', 0.15, comp.role === 'scout' || comp.role === 'arcanist');
          roundLog.push(`隨從「${comp.name}」協同集火「${focus.name}」造成 ${res.dealt} 點傷害${res.killed ? '（擊破！）' : ''}。`);
          syncCombatTarget(combat);
        }
      }
    }
  }

  // -------- TICK ALL ENEMIES' DoTs --------
  for (const en of getLivingEnemies(combat)) {
    if (en.bleeding > 0) {
      en.hp = Math.max(0, en.hp - 4);
      en.bleeding -= 1;
      roundLog.push(`「${en.name}」流血損耗 4 點生命。`);
    }
    if (en.hp > 0 && en.poisoned > 0) {
      en.hp = Math.max(0, en.hp - 4);
      en.poisoned -= 1;
      roundLog.push(`「${en.name}」劇毒發作損耗 4 點生命。`);
    }
    if (en.hp > 0 && en.burning > 0) {
      const burnDmg = en.weakness === 'fire' ? 8 : 5;
      en.hp = Math.max(0, en.hp - burnDmg);
      en.burning -= 1;
      roundLog.push(`烈焰灼燒「${en.name}」${burnDmg} 點生命！`);
    }
  }

  // -------- CHECK FULL SQUAD VICTORY --------
  if (getLivingEnemies(combat).length === 0) {
    return handleCombatVictory(world, roundLog);
  }
  syncCombatTarget(combat);

  // -------- MULTI-ENEMY TELEGRAPHED TURN PHASE --------
  let killerEnemy: EnemyInstance | null = null;
  for (const en of getLivingEnemies(combat)) {
    if ((en.staggeredTurns ?? 0) > 0) {
      en.staggeredTurns = (en.staggeredTurns ?? 1) - 1;
      roundLog.push(`【破防暈眩】「${en.name}」陷入硬直，蓄力招式【${en.intent.label}】被打斷！`);
      continue;
    }

    const intent = en.intent;
    if (intent.type === 'guard_counter') {
      en.guarding = true;
    }

    const evaded = combat.heroEvading || rng.chance(totals.evasion / 100);
    if (evaded) {
      pushEffect(combat, { targetId: 'hero', text: '閃避!', tone: 'miss' });
      roundLog.push(`你靈巧側身閃開了「${en.name}」的【${intent.label}】！`);
      continue;
    }

    let incoming = intent.damage;
    if (intent.type === 'armor_break') {
      incoming = Math.max(2, incoming - Math.floor(totals.armor / 2));
    } else if (intent.type === 'abyssal_curse') {
      const cGain = Math.max(2, Math.round(7 * world.era.corruptionMod * (1 - RACES[hero.race].corruptionResist)));
      hero.corruption = Math.min(100, hero.corruption + cGain);
      roundLog.push(`「${en.name}」施放深淵低語（腐化 +${cGain}，目前 ${hero.corruption}/100）！`);
    } else {
      incoming = Math.max(1, incoming - totals.armor);
    }

    if (combat.heroGuarding) {
      incoming = Math.max(1, Math.round(incoming * 0.45));
    }

    if (combat.heroShield > 0) {
      const absorbed = Math.min(combat.heroShield, incoming);
      combat.heroShield -= absorbed;
      incoming -= absorbed;
    }

    if (guardianComp && guardianComp.alive && incoming > 2) {
      const soaked = Math.ceil(incoming * 0.5);
      incoming -= soaked;
      guardianComp.hp = Math.max(0, guardianComp.hp - Math.max(1, soaked - Math.floor(guardianComp.defense / 2)));
      roundLog.push(`隨從「${guardianComp.name}」替你分擔 ${soaked} 點傷害！`);
      if (guardianComp.hp <= 0) {
        guardianComp.alive = false;
        roundLog.push(`【悲劇陣亡】忠誠隨從「${guardianComp.name}」為保護你戰死沙場！`);
        hero.deeds.push(`隨從「${guardianComp.name}」在與「${en.name}」血戰時為護主犧牲`);
        addChronicle(world, {
          category: 'death',
          title: `隨從殉難：「${guardianComp.name}」護主戰死`,
          summary: `${RACES[guardianComp.race].name}隨從「${guardianComp.name}」在與「${en.name}」的死戰中替「${hero.name}」擋下致命一擊而壯烈陣亡。`,
          hex: hero.hex,
          heroId: hero.id,
        });
      }
    }

    hero.hp = Math.max(0, hero.hp - incoming);
    if (incoming > 0) {
      pushEffect(combat, { targetId: 'hero', text: `-${incoming}`, tone: 'dmg' });
    }
    roundLog.push(`「${en.name}」施展【${intent.label}】造成 ${incoming} 點傷害！`);

    // Sword Parry Riposte counterattack directly against this attacker!
    if (combat.heroGuarding && hero.weapon.weaponFamily === 'sword' && incoming > 0 && en.hp > 0) {
      const rip = dealDamageToTarget(world, en, hero.weapon.attackBonus + totals.might, 'physical', 0.25, false);
      roundLog.push(`劍勢反擊！順勢反斬「${en.name}」${rip.dealt} 點傷害！`);
      if (getLivingEnemies(combat).length === 0) {
        return handleCombatVictory(world, roundLog);
      }
    }

    if (!RACES[hero.race].immuneBleedPoison) {
      if (intent.type === 'bleed_rend') hero.bleeding = Math.max(hero.bleeding ?? 0, 2);
      if (intent.type === 'poison_spit') hero.poisoned = Math.max(hero.poisoned ?? 0, 2);
    }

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

    if (hero.hp <= 0) {
      killerEnemy = en;
      break;
    }
  }

  // -------- CHECK INEVITABLE DEATH OR CORRUPTION OVERLOAD --------
  if (hero.hp <= 0) {
    const killer = killerEnemy ?? syncCombatTarget(combat);
    const bestiaryEntry = world.bestiary[killer.bestiaryId];
    if (bestiaryEntry) {
      bestiaryEntry.heroesSlain.push(`第 ${hero.generation} 世代「${hero.name}」（${world.year}年）`);
    }
    if (killer.beastId) {
      const titan = world.mythos.titans.find((t) => t.id === killer.beastId);
      if (titan) {
        titan.killCount += 1;
        titan.victims.push(`第 ${hero.generation} 世代「${hero.name}」（${world.year}年）`);
      }
    }
    combat.enemy = killer;
    combat.log = [...combat.log, ...roundLog, `你在「${killer.name}」的致命攻勢下倒下了……`];
    return {
      ended: true,
      result: 'hero_fallen',
      summary: `於紀元 ${world.year} 年戰死於「${killer.name}」之手`,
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

  // Advance turn & roll next telegraphed intents for EVERY surviving enemy!
  combat.turn += 1;
  if (combat.classArtCooldown > 0) combat.classArtCooldown -= 1;
  for (const en of getLivingEnemies(combat)) {
    if (en.vulnerableTurns > 0) en.vulnerableTurns -= 1;
    en.intent = rollEnemyIntent(en, rng);
  }
  syncCombatTarget(combat);
  combat.log = [...combat.log, ...roundLog].slice(-22);

  return { ended: false, summary: roundLog.join(' ') };
}

function handleCombatVictory(world: WorldState, roundLog: string[]): CombatTurnOutcome {
  const combat = world.activeCombat!;
  const allEnemies = combat.enemies.length > 0 ? combat.enemies : [combat.enemy];
  const lead = allEnemies[0];
  const hero = world.hero;

  hero.kills += allEnemies.length;
  let totalXp = 0;
  let totalGold = 0;
  let totalRenown = 0;
  const extras: string[] = [];

  for (const enemy of allEnemies) {
    totalXp += Math.round((10 + enemy.tier * 12) * RACES[hero.race].xpMultiplier);
    totalGold += Math.round(enemy.lootGold * RACES[hero.race].lootBonus);
    totalRenown += enemy.tier * 4;

    if (world.bestiary[enemy.bestiaryId]) {
      world.bestiary[enemy.bestiaryId].kills += 1;
    }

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

    if (enemy.threatId) {
      const vac = resolveThreatWithPowerVacuum(world, enemy.threatId);
      if (vac) {
        extras.push(`平息危機！權力真空催生新禍「${vac.successor.name}」`);
      }
      if (hero.personalVow.kind === 'resolve_crisis' && hero.personalVow.targetId === enemy.threatId) {
        hero.personalVow.completed = true;
      }
    }

    if (enemy.warId) {
      const war = world.wars.find((w) => w.id === enemy.warId && w.status === 'active');
      if (war) {
        war.warScore -= 45;
        hero.reputation.renown += 18;
        hero.reputation.honor += 10;
        extras.push(`重創進犯軍戰團，扭轉「${war.name}」戰局！`);
      }
    }
  }

  hero.xp += totalXp;
  hero.gold += totalGold;
  hero.reputation.renown += totalRenown;
  hero.stamina = hero.maxStamina;
  hero.bleeding = 0;

  extras.unshift(`經驗 +${totalXp}`, `金幣 +${totalGold}`);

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

  const titleLabel =
    allEnemies.length > 1 ? `擊潰「${lead.name}」等 ${allEnemies.length} 名敵軍` : `擊倒「${lead.name}」`;
  const summary = `大獲全勝！${titleLabel}！${extras.join('・')}。`;
  pushLog(world, `凱旋：${titleLabel}`, summary, 'combat');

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
