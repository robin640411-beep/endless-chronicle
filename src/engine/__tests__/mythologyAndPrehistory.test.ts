import { describe, expect, it } from 'vitest';
import { generateMythos } from '../mythology';
import { simulatePreHistory } from '../prehistory';
import { createNewWorld } from '../worldGen';

describe('Mythology Genesis & 200-Year Pre-History Simulation', () => {
  it('deterministically generates 4 rival deities, 3 Forgotten Beast titans, and 3 cursed artifacts', () => {
    const a = generateMythos('DWARF-SEED-42');
    const b = generateMythos('DWARF-SEED-42');

    expect(a.mythos.worldName).toBe(b.mythos.worldName);
    expect(a.mythos.deities).toHaveLength(4);
    expect(a.mythos.deities[0].rivalDeityId).toBe(a.mythos.deities[1].id);
    expect(a.mythos.titans).toHaveLength(3);
    expect(a.creationArtifacts).toHaveLength(3);
    for (const art of a.creationArtifacts) {
      expect(art.isArtifact).toBe(true);
      expect(art.corruptionPerCombat).toBeGreaterThan(0);
      expect(art.provenance.length).toBeGreaterThan(0);
    }
  });

  it('pre-simulates 200 years of real faction history, ruins, lost artifacts, and worldFacts', () => {
    const { mythos, creationArtifacts } = generateMythos('ANCIENT-EMPIRES-99');
    const pre = simulatePreHistory('ANCIENT-EMPIRES-99', mythos, creationArtifacts, 200);

    expect(pre.finalYear).toBe(201);
    expect(pre.factions.length).toBeGreaterThanOrEqual(5);
    expect(pre.chronicle.length).toBeGreaterThan(10);
    expect(pre.worldFacts.length).toBeGreaterThanOrEqual(4); // 3 titan weaknesses + at least 1 artifact clue
    const hasDungeonWithArtifact = Object.values(pre.mutations).some(
      (m) => Boolean(m.siteOverride?.artifactId),
    );
    expect(hasDungeonWithArtifact).toBe(true);
  });

  it('initializes playable world with rich pre-history highlights and Day-1 Bestiary', () => {
    const world = createNewWorld({
      seed: 'GENESIS-WORLD-1',
      preHistoryYears: 200,
      race: 'dwarf',
      classId: 'vanguard',
      weaponFamily: 'axe',
    });

    expect(world.year).toBe(201);
    expect(world.preHistoryHighlights.length).toBeGreaterThanOrEqual(3);
    expect(Object.keys(world.bestiary).length).toBeGreaterThanOrEqual(3);
    // Mythic Titan weaknesses start unknown until discovered!
    const titanId = world.mythos.titans[0].id;
    expect(world.bestiary[titanId].weaknessKnown).toBe(false);
  });
});
