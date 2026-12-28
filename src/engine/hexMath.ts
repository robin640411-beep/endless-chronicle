import type { HexCoord } from './types';

export const HEX_DIRECTIONS: readonly HexCoord[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export const REGION_SIZE = 16;

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function coordKey(c: HexCoord): string {
  return `${c.q},${c.r}`;
}

export function parseHexKey(key: string): HexCoord {
  const [qs, rs] = key.split(',');
  return { q: Number(qs), r: Number(rs) };
}

export function hexDistance(a: HexCoord, b: HexCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -a.q - a.r - (-b.q - b.r);
  return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(ds));
}

export function hexNeighbors(c: HexCoord): HexCoord[] {
  return HEX_DIRECTIONS.map((d) => ({ q: c.q + d.q, r: c.r + d.r }));
}

export function hexEquals(a: HexCoord, b: HexCoord): boolean {
  return a.q === b.q && a.r === b.r;
}

export function hexSpiral(center: HexCoord, maxRadius: number): HexCoord[] {
  const results: HexCoord[] = [{ q: center.q, r: center.r }];
  for (let radius = 1; radius <= maxRadius; radius++) {
    let q = center.q + HEX_DIRECTIONS[4].q * radius;
    let r = center.r + HEX_DIRECTIONS[4].r * radius;
    for (let side = 0; side < 6; side++) {
      for (let step = 0; step < radius; step++) {
        results.push({ q, r });
        q += HEX_DIRECTIONS[side].q;
        r += HEX_DIRECTIONS[side].r;
      }
    }
  }
  return results;
}

export function hexLine(a: HexCoord, b: HexCoord): HexCoord[] {
  const n = hexDistance(a, b);
  if (n === 0) return [a];
  const results: HexCoord[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const fq = a.q + (b.q - a.q) * t + 1e-6;
    const fr = a.r + (b.r - a.r) * t + 1e-6;
    results.push(axialRound(fq, fr));
  }
  return results;
}

export function axialRound(fq: number, fr: number): HexCoord {
  const fs = -fq - fr;
  let rq = Math.round(fq);
  let rr = Math.round(fr);
  const rs = Math.round(fs);

  const qDiff = Math.abs(rq - fq);
  const rDiff = Math.abs(rr - fr);
  const sDiff = Math.abs(rs - fs);

  if (qDiff > rDiff && qDiff > sDiff) {
    rq = -rr - rs;
  } else if (rDiff > sDiff) {
    rr = -rq - rs;
  }
  return { q: rq, r: rr };
}

export function regionCoordsOf(q: number, r: number): { rx: number; ry: number; key: string } {
  const rx = Math.floor(q / REGION_SIZE);
  const ry = Math.floor(r / REGION_SIZE);
  return { rx, ry, key: `${rx},${ry}` };
}

export function regionFrontierTier(rx: number, ry: number): number {
  const dist = Math.max(Math.abs(rx), Math.abs(ry), Math.abs(rx + ry));
  return Math.min(6, dist);
}

// Pointy-top hex geometry
const SQRT3 = Math.sqrt(3);

export function hexToPixel(q: number, r: number, size: number): { x: number; y: number } {
  const x = size * (SQRT3 * q + (SQRT3 / 2) * r);
  const y = size * ((3 / 2) * r);
  return { x, y };
}

export function pixelToHex(x: number, y: number, size: number): HexCoord {
  const q = ((SQRT3 / 3) * x - (1 / 3) * y) / size;
  const r = ((2 / 3) * y) / size;
  return axialRound(q, r);
}

export function stepTowards(from: HexCoord, to: HexCoord): HexCoord {
  if (hexEquals(from, to)) return from;
  const neighbors = hexNeighbors(from);
  let best = neighbors[0];
  let bestDist = hexDistance(best, to);
  for (let i = 1; i < neighbors.length; i++) {
    const d = hexDistance(neighbors[i], to);
    if (d < bestDist) {
      bestDist = d;
      best = neighbors[i];
    }
  }
  return best;
}

export function compassDirection(from: HexCoord, to: HexCoord): string {
  const p1 = hexToPixel(from.q, from.r, 1);
  const p2 = hexToPixel(to.q, to.r, 1);
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return '此地';
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI; // -180..180, +y is south
  if (angle >= -22.5 && angle < 22.5) return '東方';
  if (angle >= 22.5 && angle < 67.5) return '東南方';
  if (angle >= 67.5 && angle < 112.5) return '南方';
  if (angle >= 112.5 && angle < 157.5) return '西南方';
  if (angle >= 157.5 || angle < -157.5) return '西方';
  if (angle >= -157.5 && angle < -112.5) return '西北方';
  if (angle >= -112.5 && angle < -67.5) return '北方';
  return '東北方';
}
