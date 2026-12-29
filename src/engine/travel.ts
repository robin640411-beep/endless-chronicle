import { coordKey, hexDistance } from './hexMath';
import { BIOME_INFO, getBaseBiome } from './regions';
import type { HexCoord, ResolvedHexTile, WorldState } from './types';
import { getHexTile } from './worldGen';

export const TRAVEL_LIMIT = 24;

export function travelCost(tile: Pick<ResolvedHexTile, 'isRoad' | 'biome'>) {
  return tile.isRoad ? 1 : BIOME_INFO[tile.biome].travelDays;
}

export function travelHours(tile: Pick<ResolvedHexTile, 'isRoad' | 'biome'>) {
  return tile.isRoad ? 3 : BIOME_INFO[tile.biome].travelHours;
}

export interface Itinerary {
  steps: HexCoord[];
  hours: number;
  days: number;
  unknown: number;
}

// Minimise steps first, then travel hours, then prefer roads on ties.
// Outside the charted world, do not look up secret roads or sites.
export function planJourney(world: WorldState, to: HexCoord): Itinerary | null {
  const start = world.hero.hex;
  const distance = hexDistance(start, to);
  if (
    !Number.isSafeInteger(to.q) ||
    !Number.isSafeInteger(to.r) ||
    !Number.isInteger(distance) ||
    distance === 0 ||
    distance > TRAVEL_LIMIT
  )
    return null;
  const width = Math.abs(to.q - start.q),
    height = Math.abs(to.r - start.r);
  const dx = Math.sign(to.q - start.q),
    dy = Math.sign(to.r - start.r);
  type Step = { point: HexCoord; hours: number; roads: number; unknown: number; prev?: Step };
  const table: Step[][] = [];
  for (let y = 0; y <= height; y++) {
    const row: Step[] = [];
    table.push(row);
    for (let x = 0; x <= width; x++) {
      const point = { q: start.q + x * dx, r: start.r + y * dy };
      if (x === 0 && y === 0) {
        row.push({ point, hours: 0, roads: 0, unknown: 0 });
        continue;
      }
      const a = row[x - 1],
        b = table[y - 1]?.[x];
      const prev = !b || (a && (a.hours < b.hours || (a.hours === b.hours && a.roads >= b.roads))) ? a : b;
      const known = world.discovered[coordKey(point)];
      const tile = known
        ? getHexTile(world, point.q, point.r)
        : { biome: getBaseBiome(world.seed, point.q, point.r).biome, isRoad: false };
      row.push({
        point,
        prev,
        hours: prev.hours + travelHours(tile),
        roads: prev.roads + Number(tile.isRoad),
        unknown: prev.unknown + (known ? 0 : 1),
      });
    }
  }
  const end = table[height][width];
  const steps: HexCoord[] = [];
  for (let node = end; node.prev; node = node.prev) steps.push(node.point);
  const startHour = world.hourOfDay ?? 8;
  return {
    steps: steps.reverse(),
    hours: end.hours,
    days: Math.floor((startHour + end.hours) / 24),
    unknown: end.unknown,
  };
}
