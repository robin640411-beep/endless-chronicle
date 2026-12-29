import { describe, expect, it } from 'vitest';
import { coordKey, hexDistance, parseHexKey } from '../hexMath';
import { ageAndEvolveNpcs, getSiteNpcs, performNpcAction } from '../npcs';
import { getRegionChunk } from '../regions';
import { createRng } from '../rng';
import { advanceWorldHours, advanceWorldTime, getShichenLabel, resolveThreatWithPowerVacuum, runMacroWorldTick } from '../simulation';
import { createNewWorld, findNextOverworldTarget, getHexTile, listNearbyOverworldLandmarks } from '../worldGen';

describe('Infinite 16x16 Regions, Epistemic NPCs, Warfare & 1000-Year Simulation', () => {
  it('resolves starting dungeons and highways across the zero axes without overriding history', () => {
    // This seed also rolls an unrelated outer dungeon on top of the starting mine.
    const world = createNewWorld({
      seed: 'CROSS-ORIGIN-30',
      race: 'dwarf',
      classId: 'vanguard',
      weaponFamily: 'axe',
    });
    const core = getRegionChunk(world, 0, 0);
    const west = getRegionChunk(world, -1, 0);
    expect(west.sites.length).toBeGreaterThanOrEqual(24);
    expect(getHexTile(world, -2, 1).site?.type).toBe('abandoned_mine');
    expect(getHexTile(world, -4, 2).site?.type).toBe('rift_cavern');
    for (const site of core.sites) {
      expect(getHexTile(world, site.hex.q, site.hex.r).site?.id).toBe(site.id);
    }
    for (const key of [...core.roadKeys, ...west.roadKeys]) {
      const { q, r } = parseHexKey(key);
      expect(getHexTile(world, q, r).isRoad, key).toBe(true);
    }
    const original = getHexTile(world, -4, 2).site!;
    const tomb = { ...original, type: 'ancestor_tomb' as const, id: 'tomb' };
    world.mutations['-4,2'] = { hexKey: '-4,2', siteOverride: tomb, chronicleIds: [] };
    expect(getHexTile(world, -4, 2).site).toEqual(tomb);
  });

  it('keeps displaced quests nearby and moves the cult with its rift when both sites have history', () => {
    const world = createNewWorld({
      seed: 'CROSS-ORIGIN-871',
      race: 'dwarf',
      classId: 'vanguard',
      weaponFamily: 'axe',
    });
    expect(getHexTile(world, -2, 1).site?.type).toBe('town');
    expect(getHexTile(world, -4, 2).site?.type).toBe('catacomb');
    expect(world.quests).toHaveLength(2);
    for (const quest of world.quests) {
      const isRift = quest.kind === 'purge_rift';
      const origin = isRift ? { q: -4, r: 2 } : { q: -2, r: 1 };
      const { q, r } = quest.targetHex;
      const tile = getHexTile(world, q, r);
      expect(hexDistance(origin, quest.targetHex)).toBe(1);
      expect(world.discovered[coordKey(quest.targetHex)]).toBe(true);
      expect(tile.site?.type).toBe(isRift ? 'rift_cavern' : 'abandoned_mine');
      expect(quest.description).toContain(`(${q}, ${r})`);
      if (isRift) expect(tile.activeThreat?.archetype).toBe('rift_cult');
    }
  });

  it('streams infinite coordinates & outer 16x16 regions deterministically without NaNs or crashes', () => {
    const world = createNewWorld({
      seed: 'INFINITE-WORLD',
      race: 'kenku',
      classId: 'ranger',
      weaponFamily: 'bow',
    });

    const farA = getHexTile(world, 10000, -10000);
    const farB = getHexTile(world, 10000, -10000);
    expect(farA.biome).toBe(farB.biome);
    expect(Number.isNaN(farA.elevation)).toBe(false);
    expect(farA.frontierTier).toBeGreaterThanOrEqual(5);

    // Grand initial Overworld must chart 200+ tiles across the core continent including all 5 capitals!
    expect(Object.keys(world.discovered).length).toBeGreaterThanOrEqual(200);
    for (const f of world.factions) {
      expect(world.discovered[`${f.capitalHex.q},${f.capitalHex.r}`]).toBe(true);
    }

    // Outer region chunk (1, 0) must be richly populated (25+ sites including wonders, hubs, dungeons & roads)
    const outer = getRegionChunk(world, 1, 0);
    expect(outer.sites.length).toBeGreaterThanOrEqual(25);
    expect(outer.roadKeys.length).toBeGreaterThan(0);
    const hasDungeon = outer.sites.some((s) =>
      ['catacomb', 'abandoned_mine', 'ruined_keep', 'arcane_spire', 'rift_cavern'].includes(s.type),
    );
    expect(hasDungeon).toBe(true);
    const hasWonder = outer.sites.some((s) =>
      ['ruined_waystation', 'bandit_camp', 'oasis_spring', 'monolith_ring', 'caravan_wreck', 'beast_den'].includes(s.type),
    );
    expect(hasWonder).toBe(true);

    // Overworld auto-explore & nearby landmark directory helpers
    const landmarks = listNearbyOverworldLandmarks(world, 12);
    expect(landmarks.length).toBeGreaterThanOrEqual(6);
    const autoTarget = findNextOverworldTarget(world);
    expect(autoTarget).not.toBeNull();
    expect(autoTarget.distance).toBeGreaterThanOrEqual(1);
    expect(autoTarget.name.length).toBeGreaterThan(0);
  });

  it('advances slow 24-hour Shichen time without burning days on short treks, and wraps cleanly on full days', () => {
    const world = createNewWorld({
      seed: 'SHICHEN-PACING-TEST',
      race: 'human',
      classId: 'ranger',
      weaponFamily: 'bow',
    });

    expect(world.hourOfDay).toBe(8);
    expect(getShichenLabel(8)).toBe('晨時');
    const initRations = world.hero.consumables.rations;

    // 6-hour trek should NOT advance day or burn rations
    advanceWorldHours(world, 6, true);
    expect(world.hourOfDay).toBe(14);
    expect(getShichenLabel(14)).toBe('午後');
    expect(world.dayOfYear).toBe(1);
    expect(world.totalDaysElapsed).toBe(0);
    expect(world.hero.consumables.rations).toBe(initRations);

    // 18 more hours (total 24h) wraps to 08:00 next day and burns 1 ration
    advanceWorldHours(world, 18, true);
    expect(world.hourOfDay).toBe(8);
    expect(world.dayOfYear).toBe(2);
    expect(world.totalDaysElapsed).toBe(1);
    expect(world.hero.consumables.rations).toBe(initRations - 1);
  });

  it('enforces epistemic filtering so NPCs repeatedly reveal unique unknown facts including outer regions', () => {
    const world = createNewWorld({
      seed: 'EPISTEMIC-NPC-TEST',
      race: 'human',
      classId: 'sellsword',
      weaponFamily: 'sword',
    });

    const startTile = getHexTile(world, 0, 0);
    expect(startTile.site).toBeDefined();
    const npcs = getSiteNpcs(world, startTile.site!);
    expect(npcs.length).toBeGreaterThanOrEqual(3);

    const npc = npcs[0];
    npc.attitude = 50; // friendly
    const seenFactIds = new Set<string>();

    // Ask 7 times in a row -> should exhaust core worldFacts AND dynamically pull real outer 16x16 region facts!
    for (let i = 0; i < 7; i++) {
      const res = performNpcAction(world, npc, 'ask_unknown');
      expect(res.revealedFact).toBeDefined();
      expect(seenFactIds.has(res.revealedFact!.id)).toBe(false);
      seenFactIds.add(res.revealedFact!.id);
    }

    expect(Object.keys(world.markedHexes).length).toBeGreaterThanOrEqual(5);
    // Asking about titan weakness should unlock at least one titan in Bestiary!
    const anyUnlocked = Object.values(world.bestiary).some((b) => b.weaknessKnown);
    expect(anyUnlocked).toBe(true);
  });

  it('keeps long-lived Elf/Dwarf NPCs alive across generational time-skips to remember past heroes', () => {
    const world = createNewWorld({
      seed: 'LONG-LIVED-NPC',
      race: 'human',
      classId: 'vanguard',
      weaponFamily: 'sword',
      heroName: '初代艾倫',
    });
    const startTile = getHexTile(world, 0, 0);
    const npcs = getSiteNpcs(world, startTile.site!);
    // Force an Elf persistent NPC
    const elfNpc = { ...npcs[0], race: 'elf' as const, age: 60, lifespan: 225 };
    performNpcAction(world, elfNpc, 'ask_history');

    // Simulate hero archiving & 35-year jump
    world.ancestors.push({ ...world.hero, deathYear: world.year, deathCause: '戰死北疆' });
    world.year += 35;
    world.hero = { ...world.hero, generation: 2, name: '二代凱爾' };
    ageAndEvolveNpcs(world, 35);

    const persisted = world.notableNpcs[elfNpc.id];
    expect(persisted.alive).toBe(true);
    expect(persisted.age).toBe(95);

    const reunion = performNpcAction(world, persisted, 'ask_history');
    expect(reunion.dialogue).toContain('初代艾倫');
  });

  it('survives 1000 years of living simulation with active wars, era shifts, and power vacuum threats', () => {
    const world = createNewWorld({
      seed: 'THOUSAND-YEARS-SIM',
      race: 'hollowforged',
      classId: 'arcanist',
      weaponFamily: 'staff',
    });

    const initialThreatId = world.threats[0].id;
    const vac = resolveThreatWithPowerVacuum(world, initialThreatId);
    expect(vac).not.toBeNull();
    expect(vac!.successor.rootCauseChronicleId).toBeDefined();

    const news: string[] = [];
    for (let y = 0; y < 100; y++) {
      world.year += 10;
      world.totalDaysElapsed += 3600;
      runMacroWorldTick(world, news, y);
    }

    expect(world.era.number).toBeGreaterThan(2);
    expect(world.wars.length).toBeGreaterThan(0);
    expect(world.threats.filter((t) => t.status === 'active').length).toBeGreaterThanOrEqual(2);
    expect(world.mythos.titans.length).toBeGreaterThan(3); // New Forgotten Beasts spawned across centuries!
    expect(world.chronicle.length).toBeGreaterThan(30);

    // Also test advanceWorldTime directly
    const tick = advanceWorldTime(world, 30, true);
    expect(tick.diedOfOldAge).toBe(false);
    expect(createRng('ok').int(1, 3)).toBeGreaterThanOrEqual(1);
  });
});
