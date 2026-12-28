export interface Rng {
  next: () => number; // [0, 1)
  int: (min: number, max: number) => number; // inclusive
  float: (min: number, max: number) => number;
  chance: (probability: number) => boolean;
  pick: <T>(arr: readonly T[]) => T;
  shuffle: <T>(arr: readonly T[]) => T[];
}

export function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function hashCoords(seed: string | number, x: number, y: number, salt = 0): number {
  const base = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
  let h = base ^ Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(salt | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function createRng(seed: string | number): Rng {
  let state = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
  if (state === 0) state = 0x6d2b79f5;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (min: number, max: number): number => {
    if (max <= min) return min;
    return Math.floor(next() * (max - min + 1)) + min;
  };

  const float = (min: number, max: number): number => min + next() * (max - min);

  const chance = (probability: number): boolean => next() < probability;

  const pick = <T>(arr: readonly T[]): T => {
    if (arr.length === 0) {
      throw new Error('Cannot pick from empty array');
    }
    return arr[Math.floor(next() * arr.length)];
  };

  const shuffle = <T>(arr: readonly T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  return { next, int, float, chance, pick, shuffle };
}

function fade(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function gridNoise(seedNum: number, ix: number, iy: number, salt: number): number {
  return hashCoords(seedNum, ix, iy, salt) / 4294967295;
}

export function valueNoise2D(
  seed: string | number,
  x: number,
  y: number,
  scale: number,
  salt = 0,
): number {
  const seedNum = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
  const sx = x / scale;
  const sy = y / scale;
  const ix = Math.floor(sx);
  const iy = Math.floor(sy);
  const fx = fade(sx - ix);
  const fy = fade(sy - iy);

  const v00 = gridNoise(seedNum, ix, iy, salt);
  const v10 = gridNoise(seedNum, ix + 1, iy, salt);
  const v01 = gridNoise(seedNum, ix, iy + 1, salt);
  const v11 = gridNoise(seedNum, ix + 1, iy + 1, salt);

  return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fy);
}

export function fbmNoise2D(
  seed: string | number,
  x: number,
  y: number,
  baseScale: number,
  salt = 0,
): number {
  const n1 = valueNoise2D(seed, x, y, baseScale, salt) * 0.6;
  const n2 = valueNoise2D(seed, x, y, baseScale * 0.5, salt + 17) * 0.28;
  const n3 = valueNoise2D(seed, x, y, baseScale * 0.25, salt + 53) * 0.12;
  return n1 + n2 + n3;
}

export function roll2d6(rng: Rng): { d1: number; d2: number; total: number } {
  const d1 = rng.int(1, 6);
  const d2 = rng.int(1, 6);
  return { d1, d2, total: d1 + d2 };
}
