import { describe, expect, it } from 'vitest';
import { spawnBiomeEnemy, spawnForgottenBeastEnemy, spawnSquadAllies } from '../bestiary';
import { executeCombatTurn, selectCombatTarget, startCombat } from '../combat';
import { descendDelve, extractFromDelve, resolveDelveRoom, startDelve } from '../delve';
import {
  forgeHeirloomWeapon,
  getConsumableBuyPrice,
  getConsumableSellPrice,
  getMarketContext,
} from '../magicAndEconomy';
import { createRng } from '../rng';
import { createNewWorld, generateCompanion, getHexTile } from '../worldGen';

describe('Combat, Weaknesses, Magic, Delving & Wartime Economy', () => {
  it('exploits Forgotten Beast weaknesses (1.75x + unlocks Bestiary), casts Arcane Spells with Corruption, and escapes 100% with Smoke Bomb', () => {
    const world = createNewWorld({
      seed: 'COMBAT-TEST-1',
      race: 'ashborn',
      classId: 'arcanist',
      weaponFamily: 'staff',
    });
    const titan = world.mythos.titans[0];
    titan.weakness = 'fire';
    world.bestiary[titan.id].weakness = 'fire';
    world.bestiary[titan.id].weaknessKnown = false;

    const rng = createRng('fight');
    const { enemy, description } = spawnForgottenBeastEnemy(world, titan, rng);
    startCombat(world, enemy, description, 'titan');

    // Add a companion to test companion support
    const comp = generateCompanion(rng, 'lizardfolk', undefined, 1);
    comp.tactic = 'guard';
    world.hero.companions.push(comp);

    // 1. Throw Firebomb -> hits fire weakness & unlocks Bestiary!
    const hpBefore = world.activeCombat!.enemy.hp;
    const r1 = executeCombatTurn(world, { type: 'consumable', id: 'firebomb' });
    expect(r1.ended).toBe(false);
    expect(world.activeCombat!.enemy.hp).toBeLessThan(hpBefore - 20);
    expect(world.bestiary[titan.id].weaknessKnown).toBe(true);

    // 2. Cast Arcane Spell -> increases corruption
    const corrBefore = world.hero.corruption;
    executeCombatTurn(world, { type: 'spell', spellId: 'rift_bolt' });
    expect(world.hero.corruption).toBeGreaterThan(corrBefore);

    // 3. Smoke Bomb guarantees 100% safe flee from lethal Titan!
    world.hero.consumables.smoke_bomb = 1;
    const fleeRes = executeCombatTurn(world, { type: 'consumable', id: 'smoke_bomb' });
    expect(fleeRes.ended).toBe(true);
    expect(fleeRes.result).toBe('fled');
    expect(world.activeCombat).toBeNull();
  });

  it('supports multi-layer dungeon delving with torches, descent, and push-your-luck extraction', () => {
    const world = createNewWorld({
      seed: 'DELVE-TEST-1',
      race: 'dwarf',
      classId: 'delver',
      weaponFamily: 'axe',
    });

    const dungeonSite = {
      id: 'test_crypt_1',
      name: '測試古王陵',
      type: 'catacomb' as const,
      hex: { q: 2, r: 1 },
      regionKey: '0,0',
      frontierTier: 1,
      maxDepth: 3,
      loreSummary: '測試陵墓',
    };

    const torchesBefore = world.hero.consumables.torch;
    const delve = startDelve(world, dungeonSite);
    expect(delve.depth).toBe(1);
    expect(world.hero.consumables.torch).toBe(torchesBefore - 1);

    // Resolve room (if combat triggers, finish enemy swiftly for test)
    const res = resolveDelveRoom(world, 'careful');
    if (res.triggeredCombat && world.activeCombat) {
      world.activeCombat.enemy.hp = 1;
      executeCombatTurn(world, { type: 'weapon_skill', skillId: 'axe_cleave' });
    }
    expect(world.activeDelve!.currentRoom.resolved).toBe(true);

    // Descend to depth 2
    const desc = descendDelve(world);
    expect(desc.ok).toBe(true);
    expect(world.activeDelve!.depth).toBe(2);

    // Extract safely with loot!
    world.activeDelve!.lootGold += 40;
    const goldBefore = world.hero.gold;
    extractFromDelve(world);
    expect(world.activeDelve).toBeNull();
    expect(world.hero.gold).toBe(goldBefore + 40);
    expect(world.siteStates[dungeonSite.id].visitCount).toBe(1);
  });

  it('reflects wartime siege price surges, dread black market, and citadel heirloom forging', () => {
    const world = createNewWorld({
      seed: 'ECON-TEST-1',
      race: 'human',
      classId: 'sellsword',
      weaponFamily: 'sword',
    });
    const capTile = getHexTile(world, 0, 0);
    const site = capTile.site!;

    const normalCtx = getMarketContext(world, site);
    const normalBuy = getConsumableBuyPrice('rations', normalCtx);

    // Put site under siege -> prices spike & smuggling sell price surges!
    const siegeCtx = getMarketContext(world, site, {
      siteId: site.id,
      visitCount: 1,
      underSiegeByFactionId: 'faction_1',
    });
    expect(siegeCtx.underSiege).toBe(true);
    expect(getConsumableBuyPrice('rations', siegeCtx)).toBeGreaterThan(normalBuy);
    expect(getConsumableSellPrice('rations', siegeCtx)).toBeGreaterThan(normalBuy);

    // High dread opens Black Market!
    world.hero.reputation.dread = 25;
    const dreadCtx = getMarketContext(world, site);
    expect(dreadCtx.blackMarketOpen).toBe(true);

    // Citadel Heirloom Forging with beast_scales & gold
    world.hero.gold = 200;
    world.hero.tradeGoods.beast_scales = 1;
    const atkBefore = world.hero.weapon.attackBonus;
    const forge = forgeHeirloomWeapon(world.hero, '焚龍誓劍', world.year, site.name);
    expect(forge.ok).toBe(true);
    expect(forge.updatedWeapon!.name).toBe('焚龍誓劍');
    expect(forge.updatedWeapon!.isHeirloom).toBe(true);
    expect(forge.updatedWeapon!.attackBonus).toBe(atkBefore + 4);
  });

  it('supports multi-enemy squad combat with Frontline/Backline targeting, AoE, Weakness Stagger, and Momentum Finisher', () => {
    const world = createNewWorld({
      seed: 'SQUAD-COMBAT-TEST',
      race: 'dwarf',
      classId: 'vanguard',
      weaponFamily: 'axe',
    });
    const rng = createRng('squad-fight');
    const { enemy, description } = spawnBiomeEnemy(world, 'ashen_waste', 2, rng);
    const allies = spawnSquadAllies(world, enemy, 'war', rng);
    expect(allies.length).toBe(2);

    const combat = startCombat(world, enemy, description, 'war', { allies });
    expect(combat.enemies.length).toBe(3);

    // Switch target to a Backline or second enemy cleanly
    const second = combat.enemies[1];
    expect(selectCombatTarget(world, second.id)).toBe(true);
    expect(combat.targetEnemyId).toBe(second.id);

    // Throw Firebomb (AoE) -> hits & burns ALL 3 living enemies + builds Momentum!
    const hpBefore = combat.enemies.map((e) => e.hp);
    world.hero.consumables.firebomb = 2;
    const t1 = executeCombatTurn(world, { type: 'consumable', id: 'firebomb' });
    expect(t1.ended).toBe(false);
    combat.enemies.forEach((e, idx) => {
      expect(e.hp).toBeLessThan(hpBefore[idx]);
      expect(e.burning).toBeGreaterThanOrEqual(2);
    });
    expect(combat.momentum).toBeGreaterThan(0);

    // Charge Momentum to 100 and weaken squad -> Unleash Momentum wipes all remaining enemies cleanly!
    combat.momentum = 100;
    for (const e of combat.enemies) {
      e.hp = Math.min(e.hp, 8);
    }
    const killsBefore = world.hero.kills;
    const fin = executeCombatTurn(world, { type: 'unleash_momentum' });
    expect(fin.ended).toBe(true);
    expect(fin.result).toBe('victory');
    expect(world.activeCombat).toBeNull();
    expect(world.hero.kills).toBe(killsBefore + 3);
  });
});
