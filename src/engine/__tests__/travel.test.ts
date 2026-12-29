import { describe, expect, it } from 'vitest';
import { coordKey, hexDistance } from '../hexMath';
import { planJourney, travelHours, TRAVEL_LIMIT } from '../travel';
import { createNewWorld, getHexTile } from '../worldGen';
import { useGameStore } from '../../store/gameStore';

function sample() {
  return createNewWorld({ seed: 'STAR-SUN-55', race: 'dwarf', classId: 'vanguard', weaponFamily: 'axe' });
}

describe('Overworld travel', () => {
  it('keeps planning free, and charges exactly the previewed hours and days on known terrain', () => {
    const world = sample();
    world.viewMode = 'overworld';
    const start = structuredClone(world);
    const startHour = world.hourOfDay;
    const goal = world.quests[1].targetHex;
    const route = planJourney(world, goal)!;
    expect(route.steps).toHaveLength(hexDistance(world.hero.hex, goal));
    expect(route.steps.at(-1)).toEqual(goal);
    expect(route.unknown).toBe(0);
    expect(route.hours).toBeGreaterThan(0);
    expect(world).toEqual(start);
    useGameStore.setState({ world });
    for (const h of route.steps) {
      expect(hexDistance(useGameStore.getState().world!.hero.hex, h)).toBe(1);
      useGameStore.getState().moveToHex(h);
    }
    const arrival = useGameStore.getState().world!;
    expect(arrival.totalDaysElapsed).toBe(route.days);
    expect(arrival.hourOfDay).toBe((startHour + route.hours) % 24);
    expect(arrival.hero.hex).toEqual(goal);
    expect(arrival.localZone?.siteType).toBe('abandoned_mine');
  });

  it('applies the road discount, favours a shorter travel time in hours, and never charts a route by inspecting it', () => {
    const world = sample();
    expect(travelHours({ isRoad: true, biome: 'star_sea' })).toBe(3);
    expect(travelHours({ isRoad: false, biome: 'star_sea' })).toBe(8);
    for (const [q, r] of [
      [-5, 4],
      [5, -3],
      [2, 5],
      [-6, -1],
      [0, -6],
    ]) {
      const plan = planJourney(world, { q, r })!;
      function best(x: number, y: number): number {
        if (x === 0 && y === 0) return 0;
        return (
          travelHours(getHexTile(world, x, y)) +
          Math.min(x ? best(x - Math.sign(x), y) : Infinity, y ? best(x, y - Math.sign(y)) : Infinity)
        );
      }
      expect(plan.hours).toBe(best(q, r));
    }
    const goal = { q: TRAVEL_LIMIT, r: 0 };
    expect(planJourney(world, goal)?.unknown).toBeGreaterThan(0);
    expect(world.discovered[coordKey(goal)]).toBeFalsy();
    expect(planJourney(world, { q: 0, r: 0 })).toBeNull();
    expect(planJourney(world, { q: TRAVEL_LIMIT, r: 1 })).toBeNull();
  });

  it('preserves the walkable area across a map inspection and blocks leaving the dungeon via a quest pin', () => {
    const world = sample();
    const zone = world.localZone!;
    zone.playerX += 1;
    zone.explored.fill(true);
    useGameStore.setState({ world });
    const store = useGameStore.getState();
    store.focusCameraOn(world.quests[0].targetHex);
    expect(useGameStore.getState().world?.viewMode).toBe('overworld');
    store.enterCurrentZone();
    expect(useGameStore.getState().world?.localZone).toEqual(zone);
    store.descendLocalStairs();
    store.focusCameraOn(world.quests[0].targetHex);
    expect(useGameStore.getState().world?.localZone?.depth).toBe(1);
    expect(useGameStore.getState().world?.viewMode).toBe('local');
  });
});
