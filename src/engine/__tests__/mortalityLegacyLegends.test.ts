import { describe, expect, it } from 'vitest';
import { enhanceNarrativeWithAi } from '../../narrative/narrativeService';
import { buildTravelSnapshot } from '../../narrative/offlineNarrator';
import { coordKey } from '../hexMath';
import {
  concludeHeroJourney,
  enterLegendsMode,
  exportChronicleMarkdown,
  selectHeirAndContinue,
} from '../legacy';
import { createRng } from '../rng';
import { createNewWorld, generateCompanion, getHexTile } from '../worldGen';

describe('Inevitable Mortality, Surviving Companion Succession, Legends Mode & Offline Narrative', () => {
  it('leaves a permanent Ancestor Tomb on death and promotes Surviving Companion as Heir Candidate #1', () => {
    const world = createNewWorld({
      seed: 'LEGACY-COMP-1',
      race: 'dwarf',
      classId: 'vanguard',
      weaponFamily: 'axe',
      heroName: '初代索林',
    });
    world.hero.hex = { q: 2, r: -1 };
    const comp = generateCompanion(createRng('comp'), 'kenku', undefined, 1);
    comp.name = '倖存鴉人克勞';
    world.hero.companions.push(comp);

    const succ = concludeHeroJourney(world, 'fallen', '戰死於遺忘巨獸之爪');
    expect(world.worldMode).toBe('succession');
    expect(world.ancestors).toHaveLength(1);
    expect(succ.yearsSkipped).toBeGreaterThanOrEqual(16);

    // Permanent ancestor tomb written onto exact death hex!
    const tombMutation = world.mutations[coordKey({ q: 2, r: -1 })];
    expect(tombMutation?.siteOverride?.type).toBe('ancestor_tomb');
    expect(tombMutation?.siteOverride?.name).toContain('初代索林');

    // Surviving companion becomes Heir Candidate #1!
    expect(succ.candidates[0].isSurvivingCompanion).toBe(true);
    expect(succ.candidates[0].name).toBe('倖存鴉人克勞');

    // Select that companion to spawn Generation 2!
    const gen2 = selectHeirAndContinue(world, succ.candidates[0].id);
    expect(gen2.generation).toBe(2);
    expect(gen2.name).toBe('倖存鴉人克勞');
    expect(world.worldMode).toBe('adventuring');
  });

  it('transforms a 100-Corruption Hero into a permanent Corrupted Citadel Boss for future generations', () => {
    const world = createNewWorld({
      seed: 'CORRUPT-LEGEND-1',
      race: 'ashborn',
      classId: 'arcanist',
      weaponFamily: 'staff',
      heroName: '禁典伊格尼',
    });
    world.hero.hex = { q: -2, r: 2 };
    world.hero.corruption = 100;

    concludeHeroJourney(world, 'corrupted');
    const mut = world.mutations[coordKey({ q: -2, r: 2 })];
    expect(mut?.siteOverride?.type).toBe('corrupted_citadel');
    expect(world.threats.some((t) => t.archetype === 'corrupted_hero')).toBe(true);
  });

  it('allows ending the game at any time into Legends Mode and exporting full Markdown Chronicle', async () => {
    const world = createNewWorld({
      seed: 'LEGENDS-EXPORT-1',
      race: 'elf',
      classId: 'ranger',
      weaponFamily: 'bow',
      heroName: '月影西爾瓦',
    });

    enterLegendsMode(world);
    expect(world.worldMode).toBe('legends');

    const md = exportChronicleMarkdown(world);
    expect(md).toContain(world.mythos.worldName);
    expect(md).toContain('創世神話與原初眾神');
    expect(md).toContain('遠古泰坦與遺忘巨獸誌');
    expect(md).toContain('異質種族勢力興衰錄');
    expect(md).toContain('創世聖物與傳家寶流轉譜');
    expect(md).toContain('怪物圖鑑');
    expect(md).toContain('月影西爾瓦');

    // Verify offline narrative fallback works cleanly without API Key
    const tile = getHexTile(world, 0, 0);
    const snap = buildTravelSnapshot(world, tile);
    const res = await enhanceNarrativeWithAi(snap, {
      mode: 'offline',
      apiKey: '',
      soundEnabled: true,
    });
    expect(res.source).toBe('offline');
    expect(res.prose.length).toBeGreaterThan(15);
  });
});
