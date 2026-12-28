import { describe, expect, it } from 'vitest';
import { WEAPON_SKILLS } from '../items';
import { CLASSES, CLASS_LIST, RACES, RACE_LIST } from '../racesAndClasses';
import { advanceWorldTime } from '../simulation';
import { createNewWorld } from '../worldGen';

describe('8 Exotic Races & 6 Classes x 5 Weapons', () => {
  it('defines all 8 exotic Dwarf Fortress-style races and 6 core classes', () => {
    expect(RACE_LIST.length).toBe(8);
    expect(CLASS_LIST.length).toBe(6);
    expect(Object.keys(WEAPON_SKILLS).length).toBe(5);
    for (const skills of Object.values(WEAPON_SKILLS)) {
      expect(skills.length).toBe(3);
    }
  });

  it('gives Corvid Kenku +1 vision radius over standard races', () => {
    expect(RACES.kenku.visionRadius).toBe(3);
    expect(RACES.human.visionRadius).toBe(2);
    const kenkuWorld = createNewWorld({
      seed: 'KENKU-VISION',
      race: 'kenku',
      classId: 'delver',
      weaponFamily: 'dagger',
    });
    const humanWorld = createNewWorld({
      seed: 'KENKU-VISION',
      race: 'human',
      classId: 'delver',
      weaponFamily: 'dagger',
    });
    expect(Object.keys(kenkuWorld.discovered).length).toBeGreaterThan(
      Object.keys(humanWorld.discovered).length,
    );
  });

  it('makes Hollowforged ageless, immune to starvation, and start with baseline corruption', () => {
    const world = createNewWorld({
      seed: 'HOLLOW-TEST',
      race: 'hollowforged',
      classId: 'arcanist',
      weaponFamily: 'axe', // free mixing!
    });
    expect(world.hero.lifespan).toBeNull();
    expect(world.hero.corruption).toBeGreaterThan(0);
    expect(world.hero.weapon.weaponFamily).toBe('axe');
    expect(world.hero.knownSpells.length).toBeGreaterThan(0);

    world.hero.consumables.rations = 0;
    const report = advanceWorldTime(world, 360 * 100, true); // 100 years!
    expect(report.diedOfOldAge).toBe(false);
    expect(report.starved).toBe(false);
  });

  it('allows any exotic race + class + weapon combination without errors', () => {
    const world = createNewWorld({
      seed: 'MIX-MATCH',
      race: 'lizardfolk',
      classId: 'templar',
      weaponFamily: 'bow',
    });
    expect(world.hero.race).toBe('lizardfolk');
    expect(world.hero.classId).toBe('templar');
    expect(world.hero.weapon.weaponFamily).toBe('bow');
    expect(CLASSES.templar.art.name).toBe('聖火祝禱');
  });
});
