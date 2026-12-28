import { describe, expect, it } from 'vitest';
import { ageAndEvolveNpcs, getSiteNpcs, performNpcAction } from '../npcs';
import { getRegionChunk } from '../regions';
import { createRng } from '../rng';
import { advanceWorldTime, resolveThreatWithPowerVacuum, runMacroWorldTick } from '../simulation';
import { createNewWorld, getHexTile } from '../worldGen';

describe('Infinite 16x16 Regions, Epistemic NPCs, Warfare & 1000-Year Simulation', () => {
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

    // Outer region chunk (1, 0) must contain a hub, satellites, dungeons, and connecting roads!
    const outer = getRegionChunk(world, 1, 0);
    expect(outer.sites.length).toBeGreaterThanOrEqual(6);
    expect(outer.roadKeys.length).toBeGreaterThan(0);
    const hasDungeon = outer.sites.some((s) =>
      ['catacomb', 'abandoned_mine', 'ruined_keep', 'arcane_spire', 'rift_cavern'].includes(s.type),
    );
    expect(hasDungeon).toBe(true);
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
