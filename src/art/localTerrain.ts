import { createRng, hashCoords, hashString, valueNoise2D, type Rng } from '../engine/rng';
import type { LocalZoneState, ZoneTileKind } from '../engine/types';
import { blitPixelSprite, ZONE_TILE_SPRITES } from './pixelSprites';

// One backing pixel grid for every zoom level. The camera can move without rebuilding it.
const UNIT = 24;
type Brush = (color: string, x: number, y: number, w?: number, h?: number) => void;
type Neighbors = { n?: ZoneTileKind; s?: ZoneTileKind; e?: ZoneTileKind; w?: ZoneTileKind };
export type Accent = 'fire' | 'lamp' | 'rune' | 'ripple' | 'ember' | 'wisp';
const ink = '#09131c';

function fog(ctx: CanvasRenderingContext2D, seed: number) {
  // Painted independently of the map so uncharted rooms leave no silhouettes.
  const { width, height } = ctx.canvas;
  const rand = createRng(seed);
  const mist = ctx.createImageData(width, height);
  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const n = 0.55 * valueNoise2D(seed, x, y * 1.6, 90)
        + 0.3 * valueNoise2D(seed, x, y * 2, 32)
        + 0.15 * valueNoise2D(seed, x, y * 1.2, 9);
      const t = Math.floor(n * n * 18 + rand.next() * 1.5);
      const i = 4 * (y * width + x);
      mist.data[i] = mist.data[i + 4] = 5 + t;
      mist.data[i + 1] = mist.data[i + 5] = 11 + t * 2;
      mist.data[i + 2] = mist.data[i + 6] = 22 + t * 2;
      mist.data[i + 3] = mist.data[i + 7] = 255;
    }
    const row = 4 * y * width;
    mist.data.copyWithin(row + 4 * width, row, row + 4 * width);
  }
  ctx.putImageData(mist, 0, 0);
  for (let i = 0; i < width * height / 720; i++) {
    const x = rand.int(0, width), y = rand.int(0, height);
    ctx.fillStyle = rand.pick(['#e9ba784a', '#90e0ed42', '#6ba4b63b']);
    if (rand.chance(0.08)) {
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 2, 1, 5);
    } else ctx.fillRect(x, y, 1, 1);
  }
}

function shadeGround(p: Brush, sides: Neighbors) {
  // Contact shadows soften the transition from raised walls and trees to walkable floor.
  const raised = (tile?: ZoneTileKind) => tile === 'tree' || tile === 'door_closed' || tile?.startsWith('wall_');
  if (raised(sides.n)) {
    p('#050d1d40', 0, 0, 24, 7);
    p('#030c1660', 0, 0, 24, 3);
  }
  if (raised(sides.w)) p('#030b174d', 0, 0, 4, 24);
  if (raised(sides.e)) p('#030b174d', 22, 0, 2, 24);
  if (raised(sides.s)) p('#030b174d', 0, 22, 24, 2);
}

function paving(p: Brush, rand: Rng, kind: ZoneTileKind, sides: Neighbors) {
  const road = kind === 'floor_road';
  const cellar = kind === 'floor_dungeon';
  const tones = road ? ['#77523f', '#795844', '#855e41', '#6e4d43']
    : cellar ? ['#213040', '#233845', '#273744', '#1b2c39']
    : ['#374650', '#344552', '#394951', '#405059'];
  const height = road ? 6 : 12;
  p(road ? '#513831' : cellar ? '#17212b' : '#2d3c48', 0, 0, 24, 24);
  for (let y = 0; y < UNIT; y += height) {
    const span = road ? 12 : rand.pick([12, 12, 24]);
    for (let x = (y / height) % 2 ? -6 : 0; x < UNIT; x += span) {
      p(rand.pick(tones), x, y, span - 1, height - 1);
      p('#fff5ca12', x + 1, y, span - 3, 1);
      p('#0b0f231e', x, y + height - 2, span - 1, 1);
      p('#11112245', x + span - 2, y + height - 2);
      p(rand.pick(['#fff7bb1d', '#0313243d']), x + rand.int(0, span - 3), y + rand.int(1, height - 2), rand.int(1, 3));
      if (rand.chance(0.1)) {
        p('#11162855', x + 3, y, 1, 2);
        p('#11162855', x + 2, y + 2, 1, 2);
      }
    }
  }
  if (road) {
    const curb = (t?: ZoneTileKind) => t && t !== 'floor_road' && t !== 'campfire';
    if (curb(sides.n)) p('#dca9648a', 0, 1, 24, 1);
    if (curb(sides.s)) p('#dca9648a', 0, 22, 24, 1);
    if (curb(sides.e)) p('#dca9648a', 22, 0, 1, 24);
    if (curb(sides.w)) p('#dca9648a', 1, 0, 1, 24);
  } else if (rand.chance(0.25)) {
    const moss = rand.chance(0.5) && !cellar;
    const edge = rand.pick([1, 12, 23]);
    for (let i = 0; i < 12; i++) {
      const mx = rand.int(0, 23), my = edge + rand.int(-2, 1);
      p(moss ? '#263a33' : '#14203087', mx, my, 2);
      if (rand.chance(0.45)) p(moss ? '#5c753f' : '#82919480', mx, my - 1);
    }
  }
}

function grass(p: Brush, rand: Rng, seed: number, tx: number, ty: number) {
  // Sample in world space to carry moss and meadow patches across tile boundaries.
  const tones = ['#173334', '#1c3e38', '#224c40', '#2f5641', '#375f43', '#456944'];
  for (let j = 0; j < 24; j += 3) {
    for (let i = 0; i < 24; i += 3) {
      const n = valueNoise2D(seed, tx * 24 + i, ty * 24 + j, 32);
      p(tones[Math.floor(n * 4.5 + rand.next() * 1.4)], i, j, 3, 3);
    }
  }
  for (let i = 0; i < 23; i++) {
    const x = rand.int(0, 23), y = rand.int(0, 23);
    p(rand.pick(['#142b3270', '#7eae514a', '#89c88144']), x, y, rand.int(1, 3));
  }
  const bloom = rand.chance(0.14);
  for (let i = rand.int(1, 5); i > 0; i--) {
    const x = rand.int(1, 22), y = rand.int(2, 23);
    p('#0e283299', x - 1, y, 4);
    p('#507f46', x - 1, y - 1);
    p('#90b65e', x, y - 2, 1, 2);
    p('#75a252', x + 2, y - 1);
    if (bloom) p(rand.pick(['#ffdb7d', '#ff996e', '#b3e5e0']), x - 1, y - 3, 2);
  }
}

function tree(p: Brush, rand: Rng) {
  p('#07172099', 3, 17, 19, 4);
  p('#07172099', 7, 21, 11, 2);
  p('#271e26', 9, 9, 6, 13);
  p('#82543b', 10, 13, 2, 9);
  p('#533736', 12, 17, 1, 4);
  p('#58362a', 7, 21, 3);
  p('#b07d4f', 10, 18, 1, 3);
  const leaf = rand.pick([
    ['#0c252a', '#174735', '#367544', '#6ca04d', '#c0cf68'],
    ['#0c1e2c', '#123638', '#176957', '#3f996b', '#9bcf7d'],
    ['#121e29', '#264234', '#647532', '#ab9e3b', '#efcf78'],
  ]);
  for (const [x, y] of [[2,8],[8,10],[13,8],[1,5],[6,6],[12,4],[5,2],[9,0]]) {
    p(leaf[0], x, y + 3, 9, 5);
    p(leaf[0], x + 2, y + 8, 5, 1);
    p(leaf[1], x + 1, y + 1, 7, 6);
    p(leaf[2], x + 1, y + 2, 6, 3);
    p(leaf[3], x + 2, y + 1, 4, 2);
    p(leaf[4], x + 2, y + 1, 2);
    for (let k = 0; k < 7; k++) p(rand.pick(leaf), x + rand.int(0, 7), y + rand.int(2, 6), 2);
  }
}

function wall(p: Brush, rand: Rng, k: ZoneTileKind, sides: Neighbors): Accent | undefined {
  const chrome = k === 'wall_chrome';
  const wood = k === 'wall_wood';
  const ruin = k === 'wall_ruined';
  const tones = chrome ? ['#162735', '#27495a', '#3b6c79', '#509399', '#99ddd0']
    : wood ? ['#311f23', '#59372a', '#8b5338', '#aa7044', '#e3ab61']
    : ruin ? ['#241c29', '#453338', '#684948', '#956d56', '#c48b67']
    : ['#192433', '#344253', '#576978', '#738996', '#b5c8c7'];
  const joins = (t?: ZoneTileKind) => t?.startsWith('wall_') || t?.startsWith('door_');
  const facade = !joins(sides.s);
  const cap = facade ? 8 : 24;
  p(ink, 0, 0, 24, 24);

  // Project a south-facing wall below the coping. Joined wall tops form a continuous parapet.
  if (facade) {
    if (wood) {
      for (let x = 0; x < 24; x += 4) {
        p(tones[1], x, cap, 3, 15);
        p(tones[rand.int(2, 3)], x, cap, 1, rand.int(7, 13));
      }
      p(tones[0], 0, 17, 24, 4);
      p(tones[2], 0, 17, 24, 2);
    } else {
      for (let j = 0; j < 3; j++) {
        for (let x = j === 1 ? -6 : 0; x < 24; x += 12) {
          const y = cap + j * 5;
          p(tones[1], x, y, 11, 4);
          p(tones[2], x, y, 10, 1);
          p(tones[0], x + rand.int(0, 9), y + 3, 2);
        }
      }
      p('#05091896', 0, 20, 24, 4);
    }
    p('#060b1888', 0, cap, 24, 3);
  }
  for (let y = 0; y < cap; y += 8) {
    for (let x = y === 8 ? -6 : 0; x < 24; x += 12) {
      p(tones[1], x, y, 11, 7);
      p(tones[2], x, y, 11, 5);
      p(tones[3], x + 1, y, 9, 4);
      p(tones[4], x + 1, y, rand.int(6, 10));
      p(tones[2], x + rand.int(1, 7), y + rand.int(1, 3), rand.int(1, 3));
      if (chrome) p('#63e1d090', x + 1, y + 5, 9);
      if (ruin && rand.chance(0.4)) {
        p(tones[0], x, y, 7, 2);
        p(tones[1], x + 1, y + 2, 3, 3);
      }
    }
  }
  if (!joins(sides.w)) {
    p(ink, 0, 0, 2, 24);
    p(tones[4], 2, 1, 1, cap - 2);
  }
  if (!joins(sides.e)) {
    p(ink, 22, 0, 2, 24);
    p(tones[1], 20, 1, 2, cap - 2);
  }
  if (!facade && !joins(sides.e) && !joins(sides.w)) {
    p(tones[1], 17, 0, 4, 24);
    p(tones[0], 20, 0, 2, 24);
    p(tones[3], 4, 0, 1, 24);
    for (const y of [0, 8, 16]) {
      p(tones[0], 17, y, 4);
      p(tones[2], 17, y + 1, 2);
    }
  }
  if (!facade || ruin) return;
  const byDoor = sides.w?.startsWith('door_') || sides.e?.startsWith('door_');
  if (byDoor || rand.chance(0.2)) {
    p(ink, 8, 7, 8, 10);
    p('#bd7745', 9, 8, 6, 2);
    p('#be6841', 11, 6, 2, 2);
    p('#78483a', 10, 16, 4, 4);
    p('#ffc055', 10, 10, 4, 5);
    p('#fff8c1', 11, 10, 2, 4);
    return 'lamp';
  }
  if (rand.chance(0.16)) {
    p(ink, 8, 6, 9, 14);
    p('#953833', 9, 6, 7, 13);
    p('#e49449', 10, 7, 1, 12);
    p('#efba6c', 12, 11, 3, 2);
    p('#ffe7a3', 13, 10, 1, 4);
    p('#da9d51', 7, 6, 11, 1);
    p('#b74231', 11, 19, 4, 2);
    p('#da9d51', 12, 21, 2);
  }
}

function door(p: Brush, open: boolean) {
  p(ink, 0, 0, 24, 24);
  for (const x of [0, 20]) {
    p('#5a5149', x, 4, 4, 19);
    p('#c78d59', x, 4, 1, 18);
    for (const y of [6, 14, 20]) p('#2d292e', x, y, 4, 1);
  }
  for (let i = 0; i < 4; i++) {
    p('#bb8457', i * 2, 6 - i * 2, 24 - i * 4, 2);
    p('#745340', i * 2, 7 - i * 2, 24 - i * 4, 1);
  }
  p('#ffcf7a', 10, 0, 4, 4);
  if (open) {
    p('#453433', 4, 7, 4, 15);
    p('#b97c50', 7, 7, 1, 15);
    p('#81d7cb', 5, 12, 2, 2);
    p('#56483b', 9, 19, 11, 4);
    return;
  }
  for (let x = 5; x < 20; x += 3) {
    const y = x === 5 || x === 17 ? 8 : 5;
    p('#78402b', x, y, 2, 22 - y);
    p('#be6b3a', x, y, 1, 21 - y);
  }
  for (const y of [9, 17]) {
    p('#241a1d', 4, y, 16, 3);
    p('#674237', 5, y, 14, 1);
    for (const x of [6, 17]) p('#fac269', x, y);
  }
  p('#49232a', 13, 12, 5, 5);
  p('#fbc453', 14, 13, 3, 3);
  p('#fff0bc', 14, 13);
}

function stair(p: Brush, up: boolean) {
  const tint = up ? '#ffc97d' : '#60e5d3';
  p('#071225', 0, 0, 24, 24);
  p(tint, 0, 0, 24, 1);
  for (let i = 0; i < 5; i++) {
    const y = 4 + i * 4;
    p(['#20374c', '#304657', '#3b5362', '#53687a', '#6a8690'][i], 1, y, 22, 3);
    p('#b6e4f089', 1, y, 22, 1);
  }
  p(ink, 8, 2, 8, 15);
  p(ink, 5, up ? 7 : 9, 14, 3);
  p(tint, 11, 4, 2, 11);
  for (let i = 0; i <= 4; i++) p(tint, 11 - i, up ? 4 + i : 13 - i, 2 + i * 2, 2);
}

function paintCell(ctx: CanvasRenderingContext2D, tile: ZoneTileKind, seed: number, x: number, y: number, sides: Neighbors): Accent | undefined {
  const rand = createRng(hashCoords(seed, x, y));
  const p: Brush = (color, sx, sy, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(sx, sy, w, h);
  };
  if (tile.startsWith('wall_')) return wall(p, rand, tile, sides);
  if (tile.startsWith('door_')) {
    door(p, tile === 'door_open');
    return;
  }
  if (tile.startsWith('stairs_')) {
    stair(p, tile === 'stairs_up');
    return 'rune';
  }
  if (tile === 'water') {
    p('#0c4256', 0, 0, 24, 24);
    for (let i = 0; i < 15; i++) {
      p(rand.pick(['#11546a', '#0d334e', '#12738a']), rand.int(-4, 23), rand.int(0, 23), rand.int(2, 9), rand.int(1, 2));
    }
    const land = (t?: ZoneTileKind) => t && t !== 'water';
    if (land(sides.n)) p('#09283e', 0, 0, 24, 3);
    if (land(sides.s)) p('#2fadc0', 0, 22, 24, 1);
    if (land(sides.w)) p('#127b8b', 1, 0, 1, 24);
    if (land(sides.e)) p('#288b9c', 22, 0, 1, 24);
    return 'ripple';
  }
  let accent: Accent | undefined;
  if (tile === 'floor_wood') {
    p('#2d1f22', 0, 0, 24, 24);
    for (let i = 0; i < 24; i += 6) {
      p(rand.pick(['#704434', '#63362f', '#683c31']), 0, i, 24, 5);
      p('#936043', 0, i, 24, 1);
      p('#351f20', rand.int(0, 23), i, 1, 6);
      p('#36181a70', rand.int(1, 16), i + 3, rand.int(3, 10));
    }
  } else if (tile === 'floor_ash' || tile === 'floor_rift' || tile === 'crater') {
    const rift = tile === 'floor_rift';
    p(rift ? '#312a52' : '#503538', 0, 0, 24, 24);
    for (let i = 0; i < 24; i++) {
      p(rand.pick(['#0a122b60', '#f1b5ea21']), rand.int(0, 23), rand.int(0, 23), rand.int(1, 5), rand.int(1, 2));
    }
    if (rand.chance(0.16)) {
      let cx = rand.int(5, 18);
      for (let cy = 2; cy < 22; cy += 2) {
        p(ink, cx - 1, cy, 3, 2);
        p(rift ? '#ae7ed7' : '#d1583b', cx, cy, 1, 2);
        cx += rand.int(-1, 1);
      }
      accent = rift ? 'wisp' : 'ember';
    }
  } else if (tile === 'floor_grass' || (tile === 'tree' && !Object.values(sides).includes('floor_stone'))) {
    grass(p, rand, seed, x, y);
    if (rand.chance(0.05)) accent = 'wisp';
  } else {
    paving(p, rand, tile === 'campfire' ? 'floor_road' : tile, sides);
  }
  shadeGround(p, sides);
  if (tile === 'tree') tree(p, rand);
  if (tile === 'campfire') {
    p('#281b20', 1, 15, 22, 6);
    p('#4a2520', 4, 13, 16, 9);
    for (const [bx, by] of [[1, 15], [4, 18], [8, 19], [13, 19], [17, 17], [19, 14]]) {
      p('#211623', bx, by, 4, 4);
      p('#816154', bx, by, 3, 3);
      p('#ffb35e', bx, by, 3, 1);
    }
    return 'fire';
  }
  if (tile === 'war_banner' || tile === 'bones' || tile === 'rubble' || tile === 'crater') {
    const sprite = ZONE_TILE_SPRITES[tile];
    blitPixelSprite(ctx, sprite.grid, sprite.palette, 'terrain_' + tile, 12, 12, 22);
  }
  return accent;
}

function buildTerrain(seedKey: string, zone: LocalZoneState) {
  const seed = hashString(seedKey);
  const canvas = document.createElement('canvas');
  canvas.width = zone.width * UNIT;
  canvas.height = zone.height * UNIT;
  const ctx = canvas.getContext('2d')!;
  fog(ctx, seed);
  const accents = new Map<number, Accent>();
  let previous: LocalZoneState | undefined;
  let turn = -1;
  const cells: (ZoneTileKind | undefined)[] = [];
  function sync(next: LocalZoneState) {
    if (previous === next && turn === next.turnCount) return;
    previous = next;
    turn = next.turnCount;
    // Returning from the regional map can recreate a fresh zone at the same coordinates.
    if (cells.some((tile, i) => tile && !next.explored[i])) {
      fog(ctx, seed);
      cells.length = 0;
      accents.clear();
    }
    // The store clones its world each turn. Repaint only changed cells and their joins.
    const w = next.width;
    const dirty = new Set<number>();
    for (let i = 0; i < next.tiles.length; i++) {
      const t = next.explored[i] ? next.tiles[i] : undefined;
      if (t === cells[i]) continue;
      cells[i] = t;
      dirty.add(i).add(i - w).add(i + w);
      if (i % w) dirty.add(i - 1);
      if (i % w < w - 1) dirty.add(i + 1);
    }
    for (const i of dirty) {
      const tile = cells[i];
      if (!tile) continue;
      const x = i % w, y = Math.floor(i / w);
      const sides = { n: cells[i - w], s: cells[i + w], e: x < w - 1 ? cells[i + 1] : undefined, w: x ? cells[i - 1] : undefined };
      ctx.save();
      ctx.translate(x * UNIT, y * UNIT);
      ctx.beginPath();
      ctx.rect(0, 0, UNIT, UNIT);
      ctx.clip();
      const accent = paintCell(ctx, tile, seed, x, y, sides);
      if (accent) accents.set(i, accent);
      else accents.delete(i);
      ctx.restore();
    }
  }
  return { seedKey, canvas, accents, sync };
}

// Only the current zone is retained. When re-entering, rebuild the mist from its seed.
let cached: ReturnType<typeof buildTerrain> | undefined;
export function localTerrain(worldSeed: string, zone: LocalZoneState) {
  const key = worldSeed + ':' + zone.zoneKey + ':' + zone.width + 'x' + zone.height;
  if (!cached || cached.seedKey !== key) {
    cached = buildTerrain(key, zone);
  }
  cached.sync(zone);
  return cached;
}
