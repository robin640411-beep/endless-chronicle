import type { HexCoord } from './types';

// Pure 4-way cardinal directions (Caves of Qud square grid: East, North, West, South)
export const HEX_DIRECTIONS: readonly HexCoord[] = [
  { q: 1, r: 0 },  // East
  { q: 0, r: -1 }, // North
  { q: -1, r: 0 }, // West
  { q: 0, r: 1 },  // South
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

// Manhattan distance for pure 4-way square grid movement
export function hexDistance(a: HexCoord, b: HexCoord): number {
  return Math.abs(a.q - b.q) + Math.abs(a.r - b.r);
}

export function hexNeighbors(c: HexCoord): HexCoord[] {
  return HEX_DIRECTIONS.map((d) => ({ q: c.q + d.q, r: c.r + d.r }));
}

export function hexEquals(a: HexCoord, b: HexCoord): boolean {
  return a.q === b.q && a.r === b.r;
}

// Square diamond/box spiral within Chebyshev/Manhattan radius
export function hexSpiral(center: HexCoord, maxRadius: number): HexCoord[] {
  const results: HexCoord[] = [];
  for (let dr = -maxRadius; dr <= maxRadius; dr++) {
    for (let dq = -maxRadius; dq <= maxRadius; dq++) {
      if (Math.abs(dq) + Math.abs(dr) <= maxRadius + 1) {
        results.push({ q: center.q + dq, r: center.r + dr });
      }
    }
  }
  return results;
}

// Orthogonal L-stepped road path between two grid tiles (no diagonal jumps!)
export function hexLine(a: HexCoord, b: HexCoord): HexCoord[] {
  const results: HexCoord[] = [{ q: a.q, r: a.r }];
  let cq = a.q;
  let cr = a.r;
  let safety = 0;
  while ((cq !== b.q || cr !== b.r) && safety < 256) {
    safety++;
    if (Math.abs(b.q - cq) >= Math.abs(b.r - cr)) {
      cq += b.q > cq ? 1 : -1;
    } else {
      cr += b.r > cr ? 1 : -1;
    }
    results.push({ q: cq, r: cr });
  }
  return results;
}

export function regionCoordsOf(q: number, r: number): { rx: number; ry: number; key: string } {
  const rx = Math.floor(q / REGION_SIZE);
  const ry = Math.floor(r / REGION_SIZE);
  return { rx, ry, key: `${rx},${ry}` };
}

export function regionFrontierTier(rx: number, ry: number): number {
  return Math.min(6, Math.max(Math.abs(rx), Math.abs(ry)));
}

// Crisp square grid pixel projection
export function hexToPixel(q: number, r: number, size: number): { x: number; y: number } {
  return { x: q * size, y: r * size };
}

export function pixelToHex(x: number, y: number, size: number): HexCoord {
  return {
    q: Math.round(x / size),
    r: Math.round(y / size),
  };
}

export function stepTowards(from: HexCoord, to: HexCoord): HexCoord {
  if (hexEquals(from, to)) return from;
  const dq = to.q - from.q;
  const dr = to.r - from.r;
  if (Math.abs(dq) >= Math.abs(dr)) {
    return { q: from.q + (dq > 0 ? 1 : -1), r: from.r };
  }
  return { q: from.q, r: from.r + (dr > 0 ? 1 : -1) };
}

export function compassDirection(from: HexCoord, to: HexCoord): string {
  const dx = to.q - from.q;
  const dy = to.r - from.r;
  if (dx === 0 && dy === 0) return '此地';
  const ns = dy < 0 ? '北' : dy > 0 ? '南' : '';
  const ew = dx > 0 ? '東' : dx < 0 ? '西' : '';
  return `${ew}${ns}方`;
}
