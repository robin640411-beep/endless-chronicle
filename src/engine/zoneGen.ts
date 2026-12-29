import { coordKey } from './hexMath';
import { getSiteNpcs } from './npcs';
import { SITE_TYPE_LABELS } from './regions';
import { createRng, type Rng } from './rng';
import type {
  HexCoord,
  LocalZoneState,
  SiteDefinition,
  WorldState,
  ZoneActor,
  ZoneBuilding,
  ZoneProp,
  ZoneRoofKind,
  ZoneTileKind,
} from './types';
import { getHexTile } from './worldGen';

export const ZONE_W = 56;
export const ZONE_H = 40;

const SOLID_TILES = new Set<ZoneTileKind>([
  'wall_stone',
  'wall_wood',
  'wall_ruined',
  'wall_chrome',
  'door_closed',
  'water',
  'tree',
  'campfire',
]);

export function isZoneTileSolid(tile: ZoneTileKind): boolean {
  return SOLID_TILES.has(tile);
}

export function tileIndex(x: number, y: number, w = ZONE_W): number {
  return y * w + x;
}

export function inBounds(x: number, y: number, w = ZONE_W, h = ZONE_H): boolean {
  return x >= 0 && y >= 0 && x < w && y < h;
}

function setTile(tiles: ZoneTileKind[], x: number, y: number, kind: ZoneTileKind, w: number, h: number) {
  if (inBounds(x, y, w, h)) tiles[tileIndex(x, y, w)] = kind;
}

function getTile(tiles: ZoneTileKind[], x: number, y: number, w: number, h: number): ZoneTileKind {
  if (!inBounds(x, y, w, h)) return 'wall_stone';
  return tiles[tileIndex(x, y, w)];
}

function fillRect(
  tiles: ZoneTileKind[],
  x: number,
  y: number,
  rw: number,
  rh: number,
  kind: ZoneTileKind,
  w: number,
  h: number,
) {
  for (let yy = y; yy < y + rh; yy++) {
    for (let xx = x; xx < x + rw; xx++) {
      setTile(tiles, xx, yy, kind, w, h);
    }
  }
}

function roofForWall(wall: ZoneTileKind, ruined: boolean): ZoneRoofKind {
  if (ruined || wall === 'wall_ruined') return 'roof_ruined';
  if (wall === 'wall_chrome') return 'roof_chrome';
  if (wall === 'wall_wood') return 'roof_wood';
  return 'roof_stone';
}

function buildBuilding(
  tiles: ZoneTileKind[],
  x: number,
  y: number,
  bw: number,
  bh: number,
  wall: ZoneTileKind,
  floor: ZoneTileKind,
  doorSide: 'n' | 's' | 'e' | 'w',
  w: number,
  h: number,
  ruined = false,
  rng?: Rng,
  addInteriorPartition = false,
): { doorX: number; doorY: number; outX: number; outY: number } {
  fillRect(tiles, x, y, bw, bh, floor, w, h);
  for (let xx = x; xx < x + bw; xx++) {
    setTile(tiles, xx, y, ruined && rng?.chance(0.4) ? 'wall_ruined' : wall, w, h);
    setTile(tiles, xx, y + bh - 1, ruined && rng?.chance(0.4) ? 'wall_ruined' : wall, w, h);
  }
  for (let yy = y; yy < y + bh; yy++) {
    setTile(tiles, x, yy, ruined && rng?.chance(0.4) ? 'wall_ruined' : wall, w, h);
    setTile(tiles, x + bw - 1, yy, ruined && rng?.chance(0.4) ? 'wall_ruined' : wall, w, h);
  }

  // Multi-room interior partition for grand halls (width >= 9, height >= 6)!
  if (addInteriorPartition && bw >= 9 && bh >= 6) {
    const splitX = x + Math.floor(bw * 0.56);
    const openY = y + Math.floor(bh / 2);
    for (let yy = y + 1; yy < y + bh - 1; yy++) {
      if (yy !== openY && yy !== openY - 1) {
        setTile(tiles, splitX, yy, ruined ? 'wall_ruined' : wall, w, h);
      }
    }
  }

  const doorX = doorSide === 'w' ? x : doorSide === 'e' ? x + bw - 1 : x + Math.floor(bw / 2);
  const doorY = doorSide === 'n' ? y : doorSide === 's' ? y + bh - 1 : y + Math.floor(bh / 2);
  setTile(tiles, doorX, doorY, ruined ? 'rubble' : 'door_closed', w, h);

  // Double-wide grand door for big halls (bw >= 10) on N/S!
  if ((doorSide === 'n' || doorSide === 's') && bw >= 10 && !ruined) {
    setTile(tiles, doorX - 1, doorY, 'door_closed', w, h);
  }

  const outX = doorSide === 'w' ? doorX - 1 : doorSide === 'e' ? doorX + 1 : doorX;
  const outY = doorSide === 'n' ? doorY - 1 : doorSide === 's' ? doorY + 1 : doorY;
  return { doorX, doorY, outX, outY };
}

interface PlacedRoom {
  id: string;
  name: string;
  tag: string;
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
  doorX: number;
  doorY: number;
  outX: number;
  outY: number;
  roof: ZoneRoofKind;
}

function chooseDoorSideToward(
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  targetX: number,
  targetY: number,
  rng: Rng,
): 'n' | 's' | 'e' | 'w' {
  const cx = rx + Math.floor(rw / 2);
  const cy = ry + Math.floor(rh / 2);
  const dx = targetX - cx;
  const dy = targetY - cy;
  if (Math.abs(dx) > Math.abs(dy) + 2) return dx > 0 ? 'e' : 'w';
  if (Math.abs(dy) > Math.abs(dx) + 2) return dy > 0 ? 's' : 'n';
  return rng.chance(0.5) ? (dx >= 0 ? 'e' : 'w') : dy >= 0 ? 's' : 'n';
}

function tryPlaceProceduralRoom(
  tiles: ZoneTileKind[],
  rng: Rng,
  placed: PlacedRoom[],
  buildings: ZoneBuilding[],
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  spec: {
    tag: string;
    name: string;
    minW: number;
    maxW: number;
    minH: number;
    maxH: number;
    wall: ZoneTileKind;
    floor: ZoneTileKind;
    ruined?: boolean;
    multiRoom?: boolean;
  },
  plazaX: number,
  plazaY: number,
  forbiddenTiles: Set<string>,
  w: number,
  h: number,
): PlacedRoom | null {
  for (let attempt = 0; attempt < 110; attempt++) {
    const rw = rng.int(spec.minW, spec.maxW);
    const rh = rng.int(spec.minH, spec.maxH);
    if (bounds.maxX - bounds.minX + 1 < rw || bounds.maxY - bounds.minY + 1 < rh) continue;
    const x = rng.int(bounds.minX, bounds.maxX - rw + 1);
    const y = rng.int(bounds.minY, bounds.maxY - rh + 1);

    // Keep 2-tile street/alley margin where possible (1-tile minimum) so streets look spacious & open!
    const margin = attempt < 55 ? 2 : 1;
    const overlapsRoom = placed.some(
      (r) =>
        x < r.x + r.w + margin &&
        x + rw + margin > r.x &&
        y < r.y + r.h + margin &&
        y + rh + margin > r.y,
    );
    if (overlapsRoom) continue;

    let hitsForbidden = false;
    for (let yy = y; yy < y + rh && !hitsForbidden; yy++) {
      for (let xx = x; xx < x + rw; xx++) {
        if (forbiddenTiles.has(`${xx},${yy}`)) {
          hitsForbidden = true;
          break;
        }
      }
    }
    if (hitsForbidden) continue;

    const doorSide = chooseDoorSideToward(x, y, rw, rh, plazaX, plazaY, rng);
    const door = buildBuilding(
      tiles,
      x,
      y,
      rw,
      rh,
      spec.wall,
      spec.floor,
      doorSide,
      w,
      h,
      Boolean(spec.ruined),
      rng,
      Boolean(spec.multiRoom),
    );

    // Ensure clear street directly outside door
    if (inBounds(door.outX, door.outY, w, h)) {
      const ot = getTile(tiles, door.outX, door.outY, w, h);
      if (isZoneTileSolid(ot) && ot !== 'door_closed') {
        setTile(tiles, door.outX, door.outY, 'floor_road', w, h);
      }
    }

    const roof = roofForWall(spec.wall, Boolean(spec.ruined));
    const id = `bld_${spec.tag}_${x}_${y}`;
    const room: PlacedRoom = {
      id,
      name: spec.name,
      tag: spec.tag,
      x,
      y,
      w: rw,
      h: rh,
      cx: x + Math.max(2, Math.floor(rw * 0.35)),
      cy: y + Math.floor(rh / 2),
      ...door,
      roof,
    };
    placed.push(room);
    buildings.push({
      id,
      name: spec.name,
      tag: spec.tag,
      x,
      y,
      w: rw,
      h: rh,
      roof,
      doorX: door.doorX,
      doorY: door.doorY,
    });
    return room;
  }
  return null;
}

function findOpenSpotNear(
  tiles: ZoneTileKind[],
  tx: number,
  ty: number,
  occupied: Set<string>,
  w: number,
  h: number,
): { x: number; y: number } {
  for (let rad = 0; rad <= 10; rad++) {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const x = tx + dx;
        const y = ty + dy;
        if (!inBounds(x, y, w, h)) continue;
        const k = `${x},${y}`;
        const t = getTile(tiles, x, y, w, h);
        if (!isZoneTileSolid(t) && t !== 'door_open' && t !== 'stairs_down' && t !== 'stairs_up' && !occupied.has(k)) {
          occupied.add(k);
          return { x, y };
        }
      }
    }
  }
  return { x: Math.max(1, Math.min(w - 2, tx)), y: Math.max(1, Math.min(h - 2, ty)) };
}

function scatterWarScars(
  tiles: ZoneTileKind[],
  props: ZoneProp[],
  rng: Rng,
  intensity: number,
  zoneKey: string,
  usedPropIds: Record<string, boolean>,
  w: number,
  h: number,
) {
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const t = getTile(tiles, x, y, w, h);
      if ((t === 'wall_stone' || t === 'wall_wood') && rng.chance(0.14 * intensity)) {
        setTile(tiles, x, y, rng.chance(0.32) ? 'rubble' : 'wall_ruined', w, h);
      } else if (
        (t === 'floor_grass' || t === 'floor_stone' || t === 'floor_road') &&
        rng.chance(0.055 * intensity)
      ) {
        const r = rng.next();
        if (r < 0.32) setTile(tiles, x, y, 'crater', w, h);
        else if (r < 0.56) setTile(tiles, x, y, 'rubble', w, h);
        else if (r < 0.78) setTile(tiles, x, y, 'bones', w, h);
        else if (r < 0.9) setTile(tiles, x, y, 'floor_ash', w, h);
        else setTile(tiles, x, y, 'war_banner', w, h);
      }
    }
  }

  const propOccupied = new Set(props.map((p) => `${p.x},${p.y}`));
  const cacheCount = intensity >= 1.5 ? 3 : 2;
  for (let i = 0; i < cacheCount; i++) {
    const spot = findOpenSpotNear(
      tiles,
      rng.int(4, w - 5),
      rng.int(3, h - 4),
      propOccupied,
      w,
      h,
    );
    const t = getTile(tiles, spot.x, spot.y, w, h);
    if (!isZoneTileSolid(t) && t !== 'stairs_down' && t !== 'stairs_up') {
      const propId = `prop_warcache_${zoneKey}_${i}`;
      props.push({
        id: propId,
        kind: 'war_cache',
        x: spot.x,
        y: spot.y,
        label: '戰後遺落軍資箱',
        used: Boolean(usedPropIds[propId]),
      });
    }
  }
}

function ensureTargetsReachable(
  tiles: ZoneTileKind[],
  startX: number,
  startY: number,
  targets: Array<{ x: number; y: number; exact?: boolean }>,
  w: number,
  h: number,
  roadTile: ZoneTileKind = 'floor_road',
  blockedCoords?: Set<string>,
): void {
  const dirs: Array<[number, number]> = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  const computeReachable = (target: { x: number; y: number; exact?: boolean }) => {
    const visited = new Uint8Array(w * h);
    const q: number[] = [tileIndex(startX, startY, w)];
    visited[tileIndex(startX, startY, w)] = 1;
    let head = 0;
    while (head < q.length) {
      const cur = q[head++];
      const cx = cur % w;
      const cy = Math.floor(cur / w);
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inBounds(nx, ny, w, h)) continue;
        const idx = tileIndex(nx, ny, w);
        if (visited[idx]) continue;
        const tk = tiles[idx];
        if (isZoneTileSolid(tk) && tk !== 'door_closed') continue;
        if (
          blockedCoords?.has(`${nx},${ny}`) &&
          !(target.exact && nx === target.x && ny === target.y)
        ) {
          continue;
        }
        visited[idx] = 1;
        q.push(idx);
      }
    }
    return visited;
  };

  for (const t of targets) {
    const visited = computeReachable(t);
    let ok = false;
    if (t.exact) {
      ok = visited[tileIndex(t.x, t.y, w)] === 1;
    } else {
      for (const [dx, dy] of dirs) {
        const nx = t.x + dx;
        const ny = t.y + dy;
        if (inBounds(nx, ny, w, h) && visited[tileIndex(nx, ny, w)] === 1) {
          ok = true;
          break;
        }
      }
    }
    if (ok) continue;

    let cx = startX;
    let cy = startY;
    while (cx !== t.x || cy !== t.y) {
      if (Math.abs(t.x - cx) >= Math.abs(t.y - cy)) {
        cx += t.x > cx ? 1 : -1;
      } else {
        cy += t.y > cy ? 1 : -1;
      }
      if (!t.exact && cx === t.x && cy === t.y) break;
      const curT = getTile(tiles, cx, cy, w, h);
      if (isZoneTileSolid(curT) && curT !== 'door_closed') {
        setTile(
          tiles,
          cx,
          cy,
          curT === 'wall_stone' || curT === 'wall_wood' || curT === 'wall_chrome' ? 'door_closed' : roadTile,
          w,
          h,
        );
      }
    }
  }
}

export function computeZoneFov(
  zone: LocalZoneState,
  torchCount: number,
): boolean[] {
  const next = [...zone.explored];
  const radius = zone.depth === 0 ? 12 : torchCount > 0 ? 7 : 3;
  const px = zone.playerX;
  const py = zone.playerY;

  for (let y = Math.max(0, py - radius); y <= Math.min(zone.height - 1, py + radius); y++) {
    for (let x = Math.max(0, px - radius); x <= Math.min(zone.width - 1, px + radius); x++) {
      if (Math.hypot(x - px, y - py) <= radius + 0.35) {
        let visible = true;
        const steps = Math.max(Math.abs(x - px), Math.abs(y - py));
        for (let s = 1; s < steps; s++) {
          const sx = Math.round(px + ((x - px) * s) / steps);
          const sy = Math.round(py + ((y - py) * s) / steps);
          const tk = zone.tiles[tileIndex(sx, sy, zone.width)];
          if (
            tk === 'wall_stone' ||
            tk === 'wall_wood' ||
            tk === 'wall_chrome' ||
            tk === 'door_closed'
          ) {
            visible = false;
            break;
          }
        }
        if (visible) {
          next[tileIndex(x, y, zone.width)] = true;
        }
      }
    }
  }
  return next;
}

function getZoneDimensions(site: SiteDefinition | undefined, depth: number): { w: number; h: number } {
  if (depth >= 1) return { w: 48, h: 36 };
  if (site?.type === 'citadel') return { w: 56, h: 40 };
  if (site && SITE_TYPE_LABELS[site.type].category === 'settlement') return { w: 48, h: 36 };
  return { w: 44, h: 32 };
}

export function generateLocalZone(
  world: WorldState,
  worldHex: HexCoord,
  depth = 0,
  entryFrom?: 'n' | 's' | 'e' | 'w',
): LocalZoneState {
  const tile = getHexTile(world, worldHex.q, worldHex.r);
  const site: SiteDefinition | undefined = tile.site;
  const siteState = tile.siteState;
  const zoneKey = `${coordKey(worldHex)}:d${depth}`;
  const rng = createRng(`${world.seed}::zone_v3::${zoneKey}`);

  const { w, h } = getZoneDimensions(site, depth);

  const baseFloor: ZoneTileKind =
    depth >= 1
      ? site?.type === 'rift_cavern'
        ? 'floor_rift'
        : 'floor_dungeon'
      : tile.biome === 'ashen_waste'
        ? 'floor_ash'
        : tile.biome === 'crystal_rift' || tile.biome === 'star_sea'
          ? 'floor_rift'
          : 'floor_grass';

  const tiles: ZoneTileKind[] = new Array(w * h).fill(baseFloor);
  const props: ZoneProp[] = [];
  const actors: ZoneActor[] = [];
  const buildings: ZoneBuilding[] = [];
  const occupied = new Set<string>();

  const underSiege = Boolean(siteState?.underSiegeByFactionId || tile.activeWar);
  const hasWarScars = Boolean(
    underSiege ||
      siteState?.warScarred ||
      tile.mutation?.warScarred ||
      site?.type === 'battlefield' ||
      site?.type === 'ruined_keep' ||
      world.wars.some(
        (war) =>
          war.status === 'concluded' &&
          Math.abs(war.targetHex.q - worldHex.q) + Math.abs(war.targetHex.r - worldHex.r) <= 1,
      ),
  );

  let playerX = Math.floor(w / 2);
  let playerY = h - 4;
  let isIndoor = depth >= 1;
  let maxDepth = site?.maxDepth ?? (site?.type === 'citadel' ? 3 : 0);
  let styleTag = '';
  const mustReachTargets: Array<{ x: number; y: number; exact?: boolean }> = [];

  // ==================== CASE A: GRAND MULTI-FLOOR DUNGEON (48x36, 10-16 ROOMS) ====================
  if (depth >= 1) {
    isIndoor = true;
    const wallKind: ZoneTileKind =
      site?.type === 'arcane_spire'
        ? 'wall_chrome'
        : site?.type === 'ruined_keep'
          ? 'wall_ruined'
          : 'wall_stone';
    fillRect(tiles, 0, 0, w, h, wallKind, w, h);

    interface Room {
      x: number;
      y: number;
      rw: number;
      rh: number;
      cx: number;
      cy: number;
    }
    const rooms: Room[] = [];
    const targetRooms = rng.int(10, 15);
    for (let attempt = 0; attempt < 110 && rooms.length < targetRooms; attempt++) {
      const rw = rng.int(5, 10);
      const rh = rng.int(4, 7);
      const rx = rng.int(2, w - rw - 2);
      const ry = rng.int(2, h - rh - 2);
      const overlaps = rooms.some(
        (r) => rx < r.x + r.rw + 1 && rx + rw + 1 > r.x && ry < r.y + r.rh + 1 && ry + rh + 1 > r.y,
      );
      if (!overlaps) {
        fillRect(tiles, rx, ry, rw, rh, baseFloor, w, h);
        const room: Room = {
          x: rx,
          y: ry,
          rw,
          rh,
          cx: rx + Math.floor(rw / 2),
          cy: ry + Math.floor(rh / 2),
        };
        if (rooms.length > 0) {
          const prev = rooms[rooms.length - 1];
          let cx = prev.cx;
          let cy = prev.cy;
          const horizFirst = rng.chance(0.5);
          if (horizFirst) {
            while (cx !== room.cx) {
              setTile(tiles, cx, cy, baseFloor, w, h);
              cx += room.cx > cx ? 1 : -1;
            }
            while (cy !== room.cy) {
              setTile(tiles, cx, cy, baseFloor, w, h);
              cy += room.cy > cy ? 1 : -1;
            }
          } else {
            while (cy !== room.cy) {
              setTile(tiles, cx, cy, baseFloor, w, h);
              cy += room.cy > cy ? 1 : -1;
            }
            while (cx !== room.cx) {
              setTile(tiles, cx, cy, baseFloor, w, h);
              cx += room.cx > cx ? 1 : -1;
            }
          }
          setTile(tiles, cx, cy, baseFloor, w, h);
        }
        rooms.push(room);
      }
    }

    // Add 2-3 loop corridors for sprawling non-linear exploration
    for (let lp = 0; lp < 2 && rooms.length >= 6; lp++) {
      const a = rooms[lp];
      const b = rooms[Math.min(rooms.length - 1, lp + Math.floor(rooms.length / 2))];
      let cx = a.cx;
      let cy = a.cy;
      while (cx !== b.cx) {
        setTile(tiles, cx, cy, baseFloor, w, h);
        cx += b.cx > cx ? 1 : -1;
      }
      while (cy !== b.cy) {
        setTile(tiles, cx, cy, baseFloor, w, h);
        cy += b.cy > cy ? 1 : -1;
      }
    }

    if (rooms.length === 0) {
      fillRect(tiles, 4, 4, w - 8, h - 8, baseFloor, w, h);
      rooms.push({ x: 4, y: 4, rw: w - 8, rh: h - 8, cx: Math.floor(w / 2), cy: Math.floor(h / 2) });
    }

    const startRoom = rooms[0];
    const endRoom = rooms[rooms.length - 1];
    playerX = startRoom.cx;
    playerY = startRoom.cy;
    setTile(tiles, startRoom.cx, startRoom.cy, 'stairs_up', w, h);
    occupied.add(`${playerX},${playerY}`);

    const effMaxDepth = Math.max(1, maxDepth || 3);
    maxDepth = effMaxDepth;

    if (depth < effMaxDepth) {
      setTile(tiles, endRoom.cx, endRoom.cy, 'stairs_down', w, h);
      occupied.add(`${endRoom.cx},${endRoom.cy}`);
      mustReachTargets.push({ x: endRoom.cx, y: endRoom.cy, exact: true });
    } else {
      const vaultPropId = `prop_vault_${zoneKey}`;
      props.push({
        id: vaultPropId,
        kind: 'chest',
        x: endRoom.cx,
        y: endRoom.cy,
        label: site?.artifactId ? '遠古創世聖物寶箱' : '深層秘寶寶箱',
        used: Boolean(world.usedZonePropIds[vaultPropId] || siteState?.artifactLooted),
        artifactId: site?.artifactId,
      });
      occupied.add(`${endRoom.cx},${endRoom.cy}`);
      mustReachTargets.push({ x: endRoom.cx, y: endRoom.cy });

      const bossId = `actor_boss_${zoneKey}`;
      if (!world.clearedZoneActorIds[bossId]) {
        const bp = findOpenSpotNear(tiles, endRoom.cx - 1, endRoom.cy, occupied, w, h);
        actors.push({
          id: bossId,
          kind: 'enemy',
          name: `第 ${depth} 層深淵霸主`,
          x: bp.x,
          y: bp.y,
          enemyCategory: 'nemesis',
          enemyTier: 3,
          isBoss: true,
          homeX: bp.x,
          homeY: bp.y,
          wanderRadius: 3,
          alive: true,
        });
      }
    }

    for (let i = 1; i < rooms.length; i++) {
      const r = rooms[i];
      if (rng.chance(0.5) && r.rw >= 6 && r.rh >= 5) {
        const deco: ZoneTileKind =
          site?.type === 'catacomb' ? 'bones' : rng.chance(0.4) ? 'water' : rng.chance(0.5) ? 'rubble' : 'campfire';
        setTile(tiles, r.x + 1, r.y + 1, deco, w, h);
      }

      if (i === 1 || i === Math.floor(rooms.length / 2)) {
        const tabId = `prop_tab_${zoneKey}_${i}`;
        props.push({
          id: tabId,
          kind: 'lore_tablet',
          x: r.cx,
          y: r.cy,
          label: '遠古歷史與星文石碑',
          used: Boolean(world.usedZonePropIds[tabId]),
        });
        occupied.add(`${r.cx},${r.cy}`);
      } else if (i % 3 === 0 && i < rooms.length - 1) {
        const chId = `prop_ch_${zoneKey}_${i}`;
        props.push({
          id: chId,
          kind: 'chest',
          x: r.cx,
          y: r.cy,
          label: '塵封陪葬寶箱',
          used: Boolean(world.usedZonePropIds[chId]),
        });
        occupied.add(`${r.cx},${r.cy}`);
      } else if (rng.chance(0.4)) {
        const trId = `prop_trap_${zoneKey}_${i}`;
        props.push({
          id: trId,
          kind: 'trap',
          x: r.cx,
          y: r.cy,
          label: '地城古老機關',
          used: Boolean(world.usedZonePropIds[trId]),
        });
      }

      if (i % 2 === 1 && i < rooms.length - 1) {
        const guardId = `actor_guard_${zoneKey}_${i}`;
        if (!world.clearedZoneActorIds[guardId]) {
          const gp = findOpenSpotNear(tiles, r.cx + 1, r.cy, occupied, w, h);
          actors.push({
            id: guardId,
            kind: 'enemy',
            name: site?.type === 'abandoned_mine' ? '礦道劫掠小隊' : '古墓巡邏守衛隊',
            x: gp.x,
            y: gp.y,
            enemyCategory: 'dungeon',
            enemyTier: 2,
            homeX: gp.x,
            homeY: gp.y,
            wanderRadius: 4,
            alive: true,
          });
        }
      }
    }
  }
  // ==================== CASE B: GRAND 56x40 MULTI-DISTRICT CITADEL / CASTLE ====================
  else if (site?.type === 'citadel') {
    const ownerFaction = world.factions.find((f) => f.id === tile.controllingFactionId);
    const ownerRace = ownerFaction?.primaryRace;
    const primaryWall: ZoneTileKind =
      ownerRace === 'hollowforged' || ownerRace === 'dwarf'
        ? rng.chance(0.55)
          ? 'wall_chrome'
          : 'wall_stone'
        : 'wall_stone';
    const secondaryWall: ZoneTileKind = rng.chance(0.5) ? 'wall_wood' : primaryWall;
    const courtyardFloor: ZoneTileKind =
      ownerRace === 'elf'
        ? 'floor_grass'
        : ownerRace === 'ashborn'
          ? 'floor_ash'
          : rng.chance(0.35)
            ? 'floor_grass'
            : 'floor_stone';

    const archetype = rng.pick(['moat', 'concentric', 'canal', 'spire_court'] as const);
    styleTag =
      archetype === 'moat'
        ? '水城護城堡'
        : archetype === 'concentric'
          ? '雙重內堡要塞'
          : archetype === 'canal'
            ? '運河雙翼要塞'
            : '星銅衛城';

    const wallL = archetype === 'moat' ? 5 : rng.int(3, 5);
    const wallR = w - 1 - (archetype === 'moat' ? 5 : rng.int(3, 5));
    const wallT = archetype === 'moat' ? 4 : rng.int(3, 4);
    const wallB = h - 1 - (archetype === 'moat' ? 4 : rng.int(3, 4));

    const plazaX = rng.int(wallL + 14, wallR - 14);
    const plazaY = rng.int(wallT + 10, wallB - 10);

    // Outer lush forest/road perimeter around the fortress
    for (let i = 0; i < 42; i++) {
      setTile(tiles, rng.int(0, w - 1), rng.int(0, h - 1), rng.chance(0.75) ? 'tree' : 'rubble', w, h);
    }

    if (archetype === 'moat') {
      fillRect(tiles, wallL - 3, wallT - 2, wallR - wallL + 7, wallB - wallT + 5, 'water', w, h);
    }

    fillRect(tiles, wallL, wallT, wallR - wallL + 1, wallB - wallT + 1, courtyardFloor, w, h);

    // Outer massive curtain wall
    for (let x = wallL; x <= wallR; x++) {
      setTile(tiles, x, wallT, primaryWall, w, h);
      setTile(tiles, x, wallB, primaryWall, w, h);
    }
    for (let y = wallT; y <= wallB; y++) {
      setTile(tiles, wallL, y, primaryWall, w, h);
      setTile(tiles, wallR, y, primaryWall, w, h);
    }

    // 4 Corner Guard Bastion Towers (4x4)
    for (const [cx, cy] of [
      [wallL, wallT],
      [wallR - 3, wallT],
      [wallL, wallB - 3],
      [wallR - 3, wallB - 3],
    ]) {
      fillRect(tiles, cx, cy, 4, 4, primaryWall, w, h);
      fillRect(tiles, cx + 1, cy + 1, 2, 2, 'floor_stone', w, h);
    }

    const forbidden = new Set<string>();
    if (archetype === 'canal') {
      const verticalCanal = rng.chance(0.6);
      if (verticalCanal) {
        const cx = plazaX + rng.pick([-6, 6]);
        for (let y = wallT + 1; y < wallB; y++) {
          setTile(tiles, cx, y, 'water', w, h);
          setTile(tiles, cx + 1, y, 'water', w, h);
          forbidden.add(`${cx},${y}`);
          forbidden.add(`${cx + 1},${y}`);
        }
        for (const by of [wallT + 5, plazaY, plazaY + 1, wallB - 5]) {
          setTile(tiles, cx, by, 'floor_road', w, h);
          setTile(tiles, cx + 1, by, 'floor_road', w, h);
        }
      } else {
        const cy = plazaY + rng.pick([-5, 5]);
        for (let x = wallL + 1; x < wallR; x++) {
          setTile(tiles, x, cy, 'water', w, h);
          setTile(tiles, x, cy + 1, 'water', w, h);
          forbidden.add(`${x},${cy}`);
          forbidden.add(`${x},${cy + 1}`);
        }
        for (const bx of [wallL + 8, plazaX, plazaX + 1, wallR - 8]) {
          setTile(tiles, bx, cy, 'floor_road', w, h);
          setTile(tiles, bx, cy + 1, 'floor_road', w, h);
        }
      }
    } else if (archetype === 'concentric') {
      const iL = Math.max(wallL + 6, plazaX - 10);
      const iR = Math.min(wallR - 6, plazaX + 10);
      const iT = Math.max(wallT + 5, plazaY - 7);
      const iB = Math.min(wallB - 5, plazaY + 7);
      for (let x = iL; x <= iR; x++) {
        if (Math.abs(x - plazaX) > 2) {
          setTile(tiles, x, iT, primaryWall, w, h);
          setTile(tiles, x, iB, primaryWall, w, h);
          forbidden.add(`${x},${iT}`);
          forbidden.add(`${x},${iB}`);
        }
      }
      for (let y = iT; y <= iB; y++) {
        if (Math.abs(y - plazaY) > 2) {
          setTile(tiles, iL, y, primaryWall, w, h);
          setTile(tiles, iR, y, primaryWall, w, h);
          forbidden.add(`${iL},${y}`);
          forbidden.add(`${iR},${y}`);
        }
      }
    }

    // Broad Grand Boulevards (3 tiles wide) & 4 Drawbridge Gateways
    fillRect(tiles, plazaX - 1, 0, 3, h, 'floor_road', w, h);
    fillRect(tiles, 0, plazaY - 1, w, 3, 'floor_road', w, h);
    for (let y = 0; y < h; y++) {
      forbidden.add(`${plazaX - 1},${y}`);
      forbidden.add(`${plazaX},${y}`);
      forbidden.add(`${plazaX + 1},${y}`);
    }
    for (let x = 0; x < w; x++) {
      forbidden.add(`${x},${plazaY - 1}`);
      forbidden.add(`${x},${plazaY}`);
      forbidden.add(`${x},${plazaY + 1}`);
    }

    // Monumental Central Plaza + Twin Campfire Braziers
    fillRect(tiles, plazaX - 4, plazaY - 3, 9, 7, 'floor_stone', w, h);
    setTile(tiles, plazaX, plazaY, 'campfire', w, h);
    for (let py = plazaY - 4; py <= plazaY + 4; py++) {
      for (let px = plazaX - 5; px <= plazaX + 5; px++) {
        forbidden.add(`${px},${py}`);
      }
    }

    // Procedurally generate 10-12 GRAND multi-room buildings with pitched roofs & signboards!
    const roomBounds = {
      minX: wallL + 2,
      maxX: wallR - 2,
      minY: wallT + 2,
      maxY: wallB - 2,
    };
    const placedRooms: PlacedRoom[] = [];
    const citadelSpecs = [
      { tag: 'throne', name: '王座正殿', minW: 10, maxW: 13, minH: 6, maxH: 8, wall: primaryWall, floor: 'floor_stone' as ZoneTileKind, multiRoom: true },
      { tag: 'forge', name: '皇家鍛造坊', minW: 8, maxW: 11, minH: 6, maxH: 7, wall: primaryWall, floor: 'floor_wood' as ZoneTileKind, multiRoom: true },
      { tag: 'inn', name: '王城大酒館', minW: 9, maxW: 12, minH: 6, maxH: 8, wall: secondaryWall, floor: 'floor_wood' as ZoneTileKind, multiRoom: true },
      { tag: 'market', name: '商業大市集', minW: 8, maxW: 11, minH: 5, maxH: 7, wall: secondaryWall, floor: 'floor_wood' as ZoneTileKind, multiRoom: true },
      { tag: 'catacomb', name: '王陵地下入口', minW: 7, maxW: 9, minH: 5, maxH: 7, wall: primaryWall, floor: 'floor_dungeon' as ZoneTileKind },
      { tag: 'archive', name: '王城檔案館', minW: 7, maxW: 9, minH: 5, maxH: 6, wall: primaryWall, floor: 'floor_stone' as ZoneTileKind },
      { tag: 'barracks', name: '禁衛兵營', minW: 7, maxW: 10, minH: 5, maxH: 6, wall: secondaryWall, floor: 'floor_wood' as ZoneTileKind },
      { tag: 'guild', name: '冒險商會堂', minW: 6, maxW: 9, minH: 5, maxH: 6, wall: secondaryWall, floor: 'floor_wood' as ZoneTileKind },
      { tag: 'chapel', name: '祝禱聖堂', minW: 6, maxW: 8, minH: 5, maxH: 6, wall: primaryWall, floor: 'floor_stone' as ZoneTileKind },
      { tag: 'granary', name: '軍需倉房', minW: 6, maxW: 8, minH: 4, maxH: 6, wall: 'wall_wood' as ZoneTileKind, floor: 'floor_wood' as ZoneTileKind },
      { tag: 'manor_a', name: '貴族官邸', minW: 6, maxW: 8, minH: 4, maxH: 6, wall: primaryWall, floor: 'floor_wood' as ZoneTileKind },
    ];

    for (const spec of rng.shuffle(citadelSpecs)) {
      tryPlaceProceduralRoom(
        tiles,
        rng,
        placedRooms,
        buildings,
        roomBounds,
        { ...spec, ruined: hasWarScars && rng.chance(0.32) },
        plazaX,
        plazaY,
        forbidden,
        w,
        h,
      );
    }

    const getRoomCenter = (tag: string) => {
      const rm = placedRooms.find((r) => r.tag === tag);
      if (rm) return { x: rm.cx, y: rm.cy };
      return findOpenSpotNear(tiles, rng.int(wallL + 5, wallR - 5), rng.int(wallT + 4, wallB - 4), occupied, w, h);
    };

    const forgePt = getRoomCenter('forge');
    props.push({ id: `forge_${site.id}`, kind: 'forge', x: forgePt.x, y: forgePt.y, label: '主城鍛爐（鑄造世代傳家寶）', used: false });
    occupied.add(`${forgePt.x},${forgePt.y}`);
    mustReachTargets.push({ x: forgePt.x, y: forgePt.y });

    const innPt = getRoomCenter('inn');
    props.push({ id: `inn_${site.id}`, kind: 'inn_bed', x: innPt.x, y: innPt.y, label: '大酒館旅店（投宿療傷）', used: false });
    occupied.add(`${innPt.x},${innPt.y}`);
    mustReachTargets.push({ x: innPt.x, y: innPt.y });

    const mktPt = getRoomCenter('market');
    props.push({ id: `market_${site.id}`, kind: 'market_stall', x: mktPt.x, y: mktPt.y, label: '商業大市集（物資貿易）', used: false });
    occupied.add(`${mktPt.x},${mktPt.y}`);
    mustReachTargets.push({ x: mktPt.x, y: mktPt.y });

    const bountyPt = findOpenSpotNear(tiles, plazaX + 3, plazaY, occupied, w, h);
    props.push({ id: `bounty_${site.id}`, kind: 'bounty_board', x: bountyPt.x, y: bountyPt.y, label: '王城懸賞公告欄', used: false });
    mustReachTargets.push({ x: bountyPt.x, y: bountyPt.y });

    const catPt = getRoomCenter('catacomb');
    setTile(tiles, catPt.x, catPt.y, 'stairs_down', w, h);
    occupied.add(`${catPt.x},${catPt.y}`);
    mustReachTargets.push({ x: catPt.x, y: catPt.y, exact: true });

    // Rich bonus interactive props inside secondary halls!
    for (const bonusTag of ['archive', 'chapel']) {
      const rm = placedRooms.find((r) => r.tag === bonusTag);
      if (rm) {
        const pid = `prop_cit_${bonusTag}_${site.id}`;
        props.push({
          id: pid,
          kind: 'lore_tablet',
          x: rm.cx,
          y: rm.cy,
          label: bonusTag === 'archive' ? '王城古史石碑' : '聖堂銘文石柱',
          used: Boolean(world.usedZonePropIds[pid]),
        });
        occupied.add(`${rm.cx},${rm.cy}`);
      }
    }
    for (const lootTag of ['barracks', 'granary', 'guild']) {
      const rm = placedRooms.find((r) => r.tag === lootTag);
      if (rm && rng.chance(0.75)) {
        const pid = `prop_cit_chest_${lootTag}_${site.id}`;
        props.push({
          id: pid,
          kind: lootTag === 'granary' ? 'caravan_crate' : 'chest',
          x: rm.cx,
          y: rm.cy,
          label: lootTag === 'barracks' ? '禁衛軍械箱' : lootTag === 'granary' ? '軍需補給貨箱' : '商會遺落儲物箱',
          used: Boolean(world.usedZonePropIds[pid]),
        });
        occupied.add(`${rm.cx},${rm.cy}`);
      }
    }

    // Courtyard gardens, ponds & braziers
    for (let i = 0; i < 24; i++) {
      const dx = rng.int(wallL + 2, wallR - 2);
      const dy = rng.int(wallT + 2, wallB - 2);
      if (getTile(tiles, dx, dy, w, h) === courtyardFloor && !occupied.has(`${dx},${dy}`) && !forbidden.has(`${dx},${dy}`)) {
        setTile(tiles, dx, dy, ownerRace === 'lizardfolk' ? 'water' : ownerRace === 'ashborn' ? 'campfire' : 'tree', w, h);
      }
    }

    const spawnSpot = findOpenSpotNear(tiles, plazaX, plazaY + 2, occupied, w, h);
    playerX = spawnSpot.x;
    playerY = spawnSpot.y;

    // Place all Persistent Named Castle NPCs across the grand halls & plaza!
    const npcs = getSiteNpcs(world, site);
    npcs.forEach((npc, i) => {
      if (!npc.alive) return;
      const rm = placedRooms[i % Math.max(1, placedRooms.length)];
      const spot = findOpenSpotNear(
        tiles,
        rm ? rm.cx + 1 : plazaX + rng.int(-3, 3),
        rm ? rm.cy : plazaY + rng.int(-2, 2),
        occupied,
        w,
        h,
      );
      actors.push({
        id: `actor_${npc.id}`,
        kind: 'npc',
        name: `${npc.name}（${npc.roleLabel}）`,
        x: spot.x,
        y: spot.y,
        race: npc.race,
        npcId: npc.id,
        homeX: spot.x,
        homeY: spot.y,
        wanderRadius: 5,
        alive: true,
      });
    });

    if (hasWarScars) {
      scatterWarScars(tiles, props, rng, underSiege ? 1.4 : 0.85, zoneKey, world.usedZonePropIds, w, h);
    }
  }
  // ==================== CASE C: GRAND 48x36 TOWN / VILLAGE / OUTPOST ====================
  else if (site && SITE_TYPE_LABELS[site.type].category === 'settlement') {
    const settleArchetype = rng.pick(
      site.type === 'outpost'
        ? (['palisade', 'glade', 'crossroads'] as const)
        : (['crossroads', 'riverside', 'palisade', 'glade'] as const),
    );
    styleTag =
      settleArchetype === 'crossroads'
        ? '十字商道大鎮'
        : settleArchetype === 'riverside'
          ? '河畔雙橋聚落'
          : settleArchetype === 'palisade'
            ? '圍柵邊境鎮'
            : '林間環營村';

    const plazaX = rng.int(15, w - 16);
    const plazaY = rng.int(12, h - 13);
    const forbidden = new Set<string>();

    if (settleArchetype === 'crossroads') {
      fillRect(tiles, 0, plazaY - 1, w, 3, 'floor_road', w, h);
      fillRect(tiles, plazaX - 1, 0, 3, h, 'floor_road', w, h);
      for (let x = 0; x < w; x++) {
        forbidden.add(`${x},${plazaY - 1}`);
        forbidden.add(`${x},${plazaY}`);
        forbidden.add(`${x},${plazaY + 1}`);
      }
      for (let y = 0; y < h; y++) {
        forbidden.add(`${plazaX - 1},${y}`);
        forbidden.add(`${plazaX},${y}`);
        forbidden.add(`${plazaX + 1},${y}`);
      }
    } else if (settleArchetype === 'riverside') {
      const verticalRiver = rng.chance(0.55);
      if (verticalRiver) {
        let rx = rng.int(14, w - 15);
        for (let y = 0; y < h; y++) {
          if (y % 5 === 0 && rng.chance(0.5)) rx = Math.max(8, Math.min(w - 10, rx + rng.pick([-1, 1])));
          fillRect(tiles, rx, y, 3, 1, 'water', w, h);
          forbidden.add(`${rx},${y}`);
          forbidden.add(`${rx + 1},${y}`);
          forbidden.add(`${rx + 2},${y}`);
        }
        fillRect(tiles, 0, plazaY, w, 2, 'floor_road', w, h);
        fillRect(tiles, 0, Math.min(h - 5, plazaY + 9), w, 2, 'floor_road', w, h);
      } else {
        let ry = rng.int(10, h - 11);
        for (let x = 0; x < w; x++) {
          if (x % 6 === 0 && rng.chance(0.5)) ry = Math.max(7, Math.min(h - 9, ry + rng.pick([-1, 1])));
          fillRect(tiles, x, ry, 1, 3, 'water', w, h);
          forbidden.add(`${x},${ry}`);
          forbidden.add(`${x},${ry + 1}`);
          forbidden.add(`${x},${ry + 2}`);
        }
        fillRect(tiles, plazaX, 0, 2, h, 'floor_road', w, h);
        fillRect(tiles, Math.min(w - 7, plazaX + 11), 0, 2, h, 'floor_road', w, h);
      }
    } else if (settleArchetype === 'palisade') {
      const pWall: ZoneTileKind = site.type === 'town' ? 'wall_stone' : 'wall_wood';
      const pL = rng.int(4, 6);
      const pR = w - 1 - rng.int(4, 6);
      const pT = rng.int(3, 5);
      const pB = h - 1 - rng.int(3, 5);
      fillRect(tiles, pL, pT, pR - pL + 1, pB - pT + 1, 'floor_stone', w, h);
      for (let x = pL; x <= pR; x++) {
        setTile(tiles, x, pT, pWall, w, h);
        setTile(tiles, x, pB, pWall, w, h);
      }
      for (let y = pT; y <= pB; y++) {
        setTile(tiles, pL, y, pWall, w, h);
        setTile(tiles, pR, y, pWall, w, h);
      }
      fillRect(tiles, plazaX - 1, 0, 3, h, 'floor_road', w, h);
      fillRect(tiles, 0, plazaY - 1, w, 3, 'floor_road', w, h);
    } else {
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const dist = Math.hypot((x - plazaX) / 1.35, y - plazaY);
          if (dist > 14 && rng.chance(0.55)) {
            setTile(tiles, x, y, tile.biome === 'highland_crags' ? 'wall_stone' : 'tree', w, h);
          }
        }
      }
      fillRect(tiles, plazaX - 1, plazaY, 3, h - plazaY, 'floor_road', w, h);
    }

    // Central Stone Square + Campfire
    fillRect(tiles, plazaX - 3, plazaY - 2, 7, 5, 'floor_stone', w, h);
    setTile(tiles, plazaX, plazaY, 'campfire', w, h);
    for (let py = plazaY - 3; py <= plazaY + 3; py++) {
      for (let px = plazaX - 4; px <= plazaX + 4; px++) {
        forbidden.add(`${px},${py}`);
      }
    }

    for (let i = 0; i < 42; i++) {
      const tx = rng.int(1, w - 2);
      const ty = rng.int(1, h - 2);
      if (getTile(tiles, tx, ty, w, h) === baseFloor && !forbidden.has(`${tx},${ty}`)) {
        setTile(tiles, tx, ty, 'tree', w, h);
      }
    }

    const wallMat: ZoneTileKind = site.type === 'town' ? (rng.chance(0.6) ? 'wall_stone' : 'wall_wood') : 'wall_wood';
    const bBounds =
      settleArchetype === 'palisade'
        ? { minX: 7, maxX: w - 8, minY: 6, maxY: h - 7 }
        : { minX: 3, maxX: w - 4, minY: 3, maxY: h - 4 };

    const extraHouses = site.type === 'town' ? 8 : site.type === 'village' ? 6 : 3;
    const houseNames = ['民宅大院', '木匠工坊', '磨坊糧倉', '旅人長屋', '藥草屋', '獵人木舍', '商旅貨棧', '舊祈禱所'];
    const settleSpecs = [
      { tag: 'inn', name: '聚落大酒館', minW: 8, maxW: 11, minH: 6, maxH: 7, wall: wallMat, floor: 'floor_wood' as ZoneTileKind, multiRoom: true },
      { tag: 'market', name: '市集商行', minW: 8, maxW: 11, minH: 5, maxH: 7, wall: wallMat, floor: 'floor_wood' as ZoneTileKind, multiRoom: true },
      ...Array.from({ length: extraHouses }, (_, idx) => ({
        tag: `house_${idx}`,
        name: houseNames[idx % houseNames.length],
        minW: 6,
        maxW: 9,
        minH: 5,
        maxH: 6,
        wall: rng.chance(0.35) ? ('wall_stone' as ZoneTileKind) : ('wall_wood' as ZoneTileKind),
        floor: 'floor_wood' as ZoneTileKind,
      })),
    ];

    const placedRooms: PlacedRoom[] = [];
    for (const spec of rng.shuffle(settleSpecs)) {
      tryPlaceProceduralRoom(
        tiles,
        rng,
        placedRooms,
        buildings,
        bBounds,
        { ...spec, ruined: hasWarScars && rng.chance(0.38) },
        plazaX,
        plazaY,
        forbidden,
        w,
        h,
      );
    }

    const getSpot = (tag: string) => {
      const rm = placedRooms.find((r) => r.tag === tag);
      if (rm) return { x: rm.cx, y: rm.cy };
      return findOpenSpotNear(tiles, plazaX + rng.int(-6, 6), plazaY + rng.int(-5, 5), occupied, w, h);
    };

    const innPt = getSpot('inn');
    props.push({ id: `inn_${site.id}`, kind: 'inn_bed', x: innPt.x, y: innPt.y, label: '聚落旅店（投宿療傷）', used: false });
    occupied.add(`${innPt.x},${innPt.y}`);
    mustReachTargets.push({ x: innPt.x, y: innPt.y });

    const mktPt = getSpot('market');
    props.push({ id: `market_${site.id}`, kind: 'market_stall', x: mktPt.x, y: mktPt.y, label: '市集商行（貿易與走私）', used: false });
    occupied.add(`${mktPt.x},${mktPt.y}`);
    mustReachTargets.push({ x: mktPt.x, y: mktPt.y });

    const bountyPt = findOpenSpotNear(tiles, plazaX + 2, plazaY, occupied, w, h);
    props.push({ id: `bounty_${site.id}`, kind: 'bounty_board', x: bountyPt.x, y: bountyPt.y, label: '聚落懸賞板', used: false });
    mustReachTargets.push({ x: bountyPt.x, y: bountyPt.y });

    // Village well + bonus loot chests & town chronicle tablets!
    const wellPt = findOpenSpotNear(tiles, plazaX - 2, plazaY, occupied, w, h);
    props.push({
      id: `well_${site.id}`,
      kind: 'spring_well',
      x: wellPt.x,
      y: wellPt.y,
      label: '聚落清泉古井（小幅恢復）',
      used: Boolean(world.usedZonePropIds[`well_${site.id}`]),
    });

    for (const idx of [0, 1]) {
      const bonusHouse = placedRooms.find((r) => r.tag === `house_${idx}`);
      if (bonusHouse) {
        const pid = `prop_town_extra_${idx}_${site.id}`;
        props.push({
          id: pid,
          kind: idx === 0 ? 'lore_tablet' : 'chest',
          x: bonusHouse.cx,
          y: bonusHouse.cy,
          label: idx === 0 ? '聚落記事古碑' : '工坊儲物箱',
          used: Boolean(world.usedZonePropIds[pid]),
        });
        occupied.add(`${bonusHouse.cx},${bonusHouse.cy}`);
      }
    }

    const spawnSpot = findOpenSpotNear(tiles, plazaX, plazaY + 2, occupied, w, h);
    playerX = spawnSpot.x;
    playerY = spawnSpot.y;

    const npcs = getSiteNpcs(world, site);
    npcs.forEach((npc, i) => {
      if (!npc.alive) return;
      const rm = placedRooms[i % Math.max(1, placedRooms.length)];
      const spot = findOpenSpotNear(
        tiles,
        rm ? rm.cx + 1 : plazaX + rng.int(-4, 4),
        rm ? rm.cy : plazaY + rng.int(-3, 3),
        occupied,
        w,
        h,
      );
      actors.push({
        id: `actor_${npc.id}`,
        kind: 'npc',
        name: `${npc.name}（${npc.roleLabel}）`,
        x: spot.x,
        y: spot.y,
        race: npc.race,
        npcId: npc.id,
        homeX: spot.x,
        homeY: spot.y,
        wanderRadius: 5,
        alive: true,
      });
    });

    if (hasWarScars) {
      scatterWarScars(tiles, props, rng, underSiege ? 1.5 : 0.9, zoneKey, world.usedZonePropIds, w, h);
    }
  }
  // ==================== CASE D: GRAND 44x32 DUNGEON ENTRANCE ====================
  else if (site && SITE_TYPE_LABELS[site.type].category === 'dungeon') {
    for (let i = 0; i < 60; i++) {
      setTile(tiles, rng.int(1, w - 2), rng.int(1, h - 2), rng.pick(['rubble', 'tree', 'bones']), w, h);
    }
    const wallMat: ZoneTileKind =
      site.type === 'arcane_spire' ? 'wall_chrome' : site.type === 'ruined_keep' ? 'wall_ruined' : 'wall_stone';
    const rw = rng.int(12, 18);
    const rh = rng.int(8, 12);
    const rx = rng.int(6, w - rw - 6);
    const ry = rng.int(4, h - rh - 7);
    const doorSide = rng.pick(['s', 'e', 'w'] as const);
    const isRuined = site.type === 'ruined_keep' || rng.chance(0.45);
    const door = buildBuilding(tiles, rx, ry, rw, rh, wallMat, 'floor_dungeon', doorSide, w, h, isRuined, rng, true);
    buildings.push({
      id: `bld_dun_${site.id}`,
      name: site.name,
      tag: 'dungeon_gate',
      x: rx,
      y: ry,
      w: rw,
      h: rh,
      roof: roofForWall(wallMat, isRuined),
      doorX: door.doorX,
      doorY: door.doorY,
    });

    const sx = rx + rng.int(2, rw - 3);
    const sy = ry + rng.int(2, rh - 3);
    setTile(tiles, sx, sy, 'stairs_down', w, h);
    mustReachTargets.push({ x: sx, y: sy, exact: true });

    const tabId = `prop_dun_tab_${zoneKey}`;
    const tabPt = findOpenSpotNear(tiles, rx + 2, ry + 2, occupied, w, h);
    props.push({ id: tabId, kind: 'lore_tablet', x: tabPt.x, y: tabPt.y, label: '遺跡入口警告石碑', used: Boolean(world.usedZonePropIds[tabId]) });

    setTile(tiles, Math.max(1, door.outX - 1), Math.max(1, door.outY), 'campfire', w, h);

    if (site.type === 'ruined_keep' || hasWarScars) {
      scatterWarScars(tiles, props, rng, 1.5, zoneKey, world.usedZonePropIds, w, h);
    }

    const guardId = `actor_surface_${zoneKey}`;
    if (!world.clearedZoneActorIds[guardId]) {
      const gp = findOpenSpotNear(tiles, rx + Math.floor(rw / 2), ry + Math.floor(rh / 2), occupied, w, h);
      actors.push({
        id: guardId,
        kind: 'enemy',
        name: `${site.name}外圍守衛小隊`,
        x: gp.x,
        y: gp.y,
        enemyCategory: 'dungeon',
        enemyTier: 2,
        homeX: gp.x,
        homeY: gp.y,
        wanderRadius: 4,
        alive: true,
      });
    }
    const sp = findOpenSpotNear(tiles, door.outX, Math.min(h - 3, door.outY + 3), occupied, w, h);
    playerX = sp.x;
    playerY = sp.y;
  }
  // ==================== CASE E: 6 NEW WONDERS + LANDMARKS (44x32) ====================
  else if (site) {
    if (site.type === 'ruined_waystation') {
      styleTag = '荒道古驛殘亭';
      fillRect(tiles, 0, Math.floor(h / 2), w, 2, 'floor_road', w, h);
      for (let i = 0; i < 45; i++) setTile(tiles, rng.int(1, w - 2), rng.int(1, h - 2), rng.chance(0.7) ? 'tree' : 'rubble', w, h);
      const rx = rng.int(10, w - 22);
      const ry = rng.int(5, Math.floor(h / 2) - 8);
      const door = buildBuilding(tiles, rx, ry, 11, 7, 'wall_wood', 'floor_wood', 's', w, h, true, rng);
      buildings.push({ id: `bld_way_${site.id}`, name: site.name, tag: 'waystation', x: rx, y: ry, w: 11, h: 7, roof: 'roof_ruined', doorX: door.doorX, doorY: door.doorY });
      setTile(tiles, door.outX + 2, door.outY + 1, 'campfire', w, h);
      const chId = `prop_way_ch_${zoneKey}`;
      props.push({ id: chId, kind: 'chest', x: rx + 3, y: ry + 3, label: '旅驛遺留補給箱', used: Boolean(world.usedZonePropIds[chId]) });
      const tbId = `prop_way_tb_${zoneKey}`;
      props.push({ id: tbId, kind: 'lore_tablet', x: rx + 7, y: ry + 3, label: '驛站旅人手記石板', used: Boolean(world.usedZonePropIds[tbId]) });
      mustReachTargets.push({ x: rx + 3, y: ry + 3 }, { x: rx + 7, y: ry + 3 });
      playerX = door.outX;
      playerY = Math.min(h - 3, door.outY + 4);
    } else if (site.type === 'bandit_camp') {
      styleTag = '掠奪者木柵營寨';
      for (let i = 0; i < 45; i++) setTile(tiles, rng.int(1, w - 2), rng.int(1, h - 2), 'tree', w, h);
      const cL = 8, cR = w - 9, cT = 5, cB = h - 6;
      fillRect(tiles, cL, cT, cR - cL + 1, cB - cT + 1, 'floor_ash', w, h);
      for (let x = cL; x <= cR; x++) {
        setTile(tiles, x, cT, 'wall_wood', w, h);
        setTile(tiles, x, cB, 'wall_wood', w, h);
      }
      for (let y = cT; y <= cB; y++) {
        setTile(tiles, cL, y, 'wall_wood', w, h);
        setTile(tiles, cR, y, 'wall_wood', w, h);
      }
      const gateX = Math.floor(w / 2);
      fillRect(tiles, gateX - 1, cB, 3, h - cB, 'floor_road', w, h);
      setTile(tiles, gateX, Math.floor(h / 2), 'campfire', w, h);
      const d1 = buildBuilding(tiles, cL + 3, cT + 3, 9, 6, 'wall_wood', 'floor_wood', 's', w, h, false, rng);
      buildings.push({ id: `bld_bc1_${site.id}`, name: '匪首大帳', tag: 'chief_hall', x: cL + 3, y: cT + 3, w: 9, h: 6, roof: 'roof_wood', doorX: d1.doorX, doorY: d1.doorY });
      const d2 = buildBuilding(tiles, cR - 11, cT + 3, 9, 6, 'wall_wood', 'floor_wood', 's', w, h, false, rng);
      buildings.push({ id: `bld_bc2_${site.id}`, name: '贓物倉棚', tag: 'loot_shed', x: cR - 11, y: cT + 3, w: 9, h: 6, roof: 'roof_wood', doorX: d2.doorX, doorY: d2.doorY });

      const chId = `prop_bc_ch_${zoneKey}`;
      props.push({ id: chId, kind: 'chest', x: cL + 7, y: cT + 5, label: '匪首劫掠金庫', used: Boolean(world.usedZonePropIds[chId]) });
      const crId = `prop_bc_cr_${zoneKey}`;
      props.push({ id: crId, kind: 'caravan_crate', x: cR - 7, y: cT + 5, label: '遭劫商隊貨箱', used: Boolean(world.usedZonePropIds[crId]) });
      mustReachTargets.push({ x: cL + 7, y: cT + 5 }, { x: cR - 7, y: cT + 5 });

      for (let i = 0; i < 2; i++) {
        const eid = `actor_bandit_${zoneKey}_${i}`;
        if (!world.clearedZoneActorIds[eid]) {
          const ep = findOpenSpotNear(tiles, gateX + (i === 0 ? -4 : 4), Math.floor(h / 2) + 2, occupied, w, h);
          actors.push({
            id: eid,
            kind: 'enemy',
            name: i === 0 ? '黑旗匪首戰幫' : '營寨掠奪游擊隊',
            x: ep.x,
            y: ep.y,
            enemyCategory: 'faction',
            enemyTier: 2,
            homeX: ep.x,
            homeY: ep.y,
            wanderRadius: 4,
            alive: true,
          });
        }
      }
      playerX = gateX;
      playerY = h - 3;
    } else if (site.type === 'oasis_spring') {
      styleTag = '微光淨化聖泉';
      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2);
      for (let y = 2; y < h - 2; y++) {
        for (let x = 2; x < w - 2; x++) {
          const d = Math.hypot((x - cx) / 1.4, y - cy);
          if (d < 4.5) setTile(tiles, x, y, 'water', w, h);
          else if (d > 8.5 && d < 12 && rng.chance(0.45)) setTile(tiles, x, y, 'tree', w, h);
        }
      }
      fillRect(tiles, cx - 2, cy + 2, 5, 6, 'floor_stone', w, h);
      const spId = `prop_spring_${zoneKey}`;
      props.push({ id: spId, kind: 'spring_well', x: cx, y: cy + 3, label: '淨化聖泉泉眼（回血＋淨化腐化）', used: Boolean(world.usedZonePropIds[spId]) });
      const tbId = `prop_oas_tb_${zoneKey}`;
      props.push({ id: tbId, kind: 'lore_tablet', x: cx + 5, y: cy + 4, label: '泉畔先民祝禱石碑', used: Boolean(world.usedZonePropIds[tbId]) });
      mustReachTargets.push({ x: cx, y: cy + 3 }, { x: cx + 5, y: cy + 4 });
      playerX = cx;
      playerY = h - 4;
    } else if (site.type === 'monolith_ring') {
      styleTag = '古神星文巨石陣';
      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2);
      fillRect(tiles, cx - 8, cy - 6, 17, 13, 'floor_rift', w, h);
      const pillars = [
        [cx - 6, cy - 4], [cx + 6, cy - 4], [cx - 6, cy + 4], [cx + 6, cy + 4],
        [cx, cy - 6], [cx - 8, cy], [cx + 8, cy],
      ];
      for (const [px, py] of pillars) setTile(tiles, px, py, 'wall_chrome', w, h);
      const t1 = `prop_mono_1_${zoneKey}`;
      const t2 = `prop_mono_2_${zoneKey}`;
      props.push({ id: t1, kind: 'lore_tablet', x: cx - 2, y: cy, label: '原初星文方尖碑', used: Boolean(world.usedZonePropIds[t1]) });
      props.push({ id: t2, kind: 'lore_tablet', x: cx + 2, y: cy, label: '禁忌秘法銘碑', used: Boolean(world.usedZonePropIds[t2]) });
      mustReachTargets.push({ x: cx - 2, y: cy }, { x: cx + 2, y: cy });
      const gid = `actor_mono_${zoneKey}`;
      if (!world.clearedZoneActorIds[gid]) {
        actors.push({
          id: gid,
          kind: 'enemy',
          name: '石陣星骸衛士隊',
          x: cx,
          y: cy - 3,
          enemyCategory: 'dungeon',
          enemyTier: 2,
          homeX: cx,
          homeY: cy - 3,
          wanderRadius: 3,
          alive: true,
        });
      }
      playerX = cx;
      playerY = h - 4;
    } else if (site.type === 'caravan_wreck') {
      styleTag = '遇襲商隊殘骸';
      fillRect(tiles, 0, Math.floor(h / 2), w, 2, 'floor_road', w, h);
      scatterWarScars(tiles, props, rng, 1.4, zoneKey, world.usedZonePropIds, w, h);
      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2);
      for (let i = 0; i < 2; i++) {
        const cid = `prop_caravan_${zoneKey}_${i}`;
        const pt = findOpenSpotNear(tiles, cx + (i === 0 ? -4 : 4), cy - 2, occupied, w, h);
        props.push({ id: cid, kind: 'caravan_crate', x: pt.x, y: pt.y, label: '散落商隊珍貨箱', used: Boolean(world.usedZonePropIds[cid]) });
        mustReachTargets.push({ x: pt.x, y: pt.y });
      }
      const eid = `actor_caravan_${zoneKey}`;
      if (!world.clearedZoneActorIds[eid]) {
        const ep = findOpenSpotNear(tiles, cx, cy - 4, occupied, w, h);
        actors.push({
          id: eid,
          kind: 'enemy',
          name: '劫掠商隊魔獸群',
          x: ep.x,
          y: ep.y,
          enemyCategory: 'biome',
          enemyTier: 1,
          homeX: ep.x,
          homeY: ep.y,
          wanderRadius: 4,
          alive: true,
        });
      }
      playerX = cx;
      playerY = h - 4;
    } else if (site.type === 'beast_den') {
      styleTag = '魔獸菌絲巢穴';
      fillRect(tiles, 0, 0, w, h, 'floor_ash', w, h);
      for (let i = 0; i < 70; i++) {
        setTile(tiles, rng.int(1, w - 2), rng.int(1, h - 2), rng.pick(['bones', 'rubble', 'wall_ruined', 'tree']), w, h);
      }
      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2);
      fillRect(tiles, cx - 7, cy - 5, 15, 11, 'floor_dungeon', w, h);
      const chId = `prop_den_ch_${zoneKey}`;
      props.push({ id: chId, kind: 'chest', x: cx, y: cy - 3, label: '巢穴骸骨遺藏箱', used: Boolean(world.usedZonePropIds[chId]) });
      mustReachTargets.push({ x: cx, y: cy - 3 });
      for (let i = 0; i < 2; i++) {
        const bid = `actor_den_${zoneKey}_${i}`;
        if (!world.clearedZoneActorIds[bid]) {
          const bp = findOpenSpotNear(tiles, cx + (i === 0 ? -3 : 3), cy, occupied, w, h);
          actors.push({
            id: bid,
            kind: 'enemy',
            name: i === 0 ? '巢穴首領魔獸群' : '巡巢伏擊幼獸群',
            x: bp.x,
            y: bp.y,
            enemyCategory: 'biome',
            enemyTier: 2,
            homeX: bp.x,
            homeY: bp.y,
            wanderRadius: 4,
            alive: true,
          });
        }
      }
      playerX = cx;
      playerY = h - 4;
    } else if (site.type === 'shrine') {
      const rw = rng.int(11, 15);
      const rh = rng.int(8, 11);
      const rx = rng.int(8, w - rw - 8);
      const ry = rng.int(5, h - rh - 8);
      const wallKind: ZoneTileKind = rng.chance(0.4) ? 'wall_chrome' : 'wall_stone';
      const door = buildBuilding(tiles, rx, ry, rw, rh, wallKind, 'floor_stone', rng.pick(['s', 'e', 'w']), w, h, false, rng);
      buildings.push({ id: `bld_shr_${site.id}`, name: site.name, tag: 'shrine', x: rx, y: ry, w: rw, h: rh, roof: roofForWall(wallKind, false), doorX: door.doorX, doorY: door.doorY });
      const ax = rx + Math.floor(rw / 2);
      const ay = ry + Math.floor(rh / 2);
      props.push({ id: `shrine_${site.id}`, kind: 'shrine_altar', x: ax, y: ay, label: site.name, used: false, deityId: site.deityId });
      mustReachTargets.push({ x: ax, y: ay });
      const sp = findOpenSpotNear(tiles, door.outX, Math.min(h - 3, door.outY + 3), occupied, w, h);
      playerX = sp.x;
      playerY = sp.y;
    } else if (site.type === 'ancestor_tomb') {
      const rw = rng.int(11, 15);
      const rh = rng.int(8, 11);
      const rx = rng.int(8, w - rw - 8);
      const ry = rng.int(5, h - rh - 8);
      const door = buildBuilding(tiles, rx, ry, rw, rh, 'wall_stone', 'floor_dungeon', 's', w, h);
      buildings.push({ id: `bld_tmb_${site.id}`, name: site.name, tag: 'tomb', x: rx, y: ry, w: rw, h: rh, roof: 'roof_stone', doorX: door.doorX, doorY: door.doorY });
      const ax = rx + Math.floor(rw / 2);
      const ay = ry + Math.floor(rh / 2);
      setTile(tiles, rx + 2, ay, 'campfire', w, h);
      setTile(tiles, rx + rw - 3, ay, 'campfire', w, h);
      props.push({ id: `sarc_${site.id}`, kind: 'sarcophagus', x: ax, y: ay, label: `${site.name}・先祖石棺`, used: Boolean(siteState?.artifactLooted), ancestorHeroId: site.heroId });
      mustReachTargets.push({ x: ax, y: ay });
      playerX = door.outX;
      playerY = Math.min(h - 3, door.outY + 3);
    } else if (site.type === 'hero_monument') {
      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2);
      fillRect(tiles, cx - 5, cy - 4, 11, 9, 'floor_stone', w, h);
      props.push({ id: `mon_${site.id}`, kind: 'monument_pillar', x: cx, y: cy, label: site.name, used: false });
      mustReachTargets.push({ x: cx, y: cy });
      playerX = cx;
      playerY = Math.min(h - 3, cy + 6);
    } else if (site.type === 'titan_lair') {
      fillRect(tiles, 0, 0, w, h, 'floor_ash', w, h);
      for (let i = 0; i < 85; i++) {
        setTile(tiles, rng.int(1, w - 2), rng.int(1, h - 2), rng.pick(['bones', 'crater', 'wall_ruined', 'rubble']), w, h);
      }
      const cx = Math.floor(w / 2);
      const cy = Math.floor(h / 2);
      fillRect(tiles, cx - 7, cy - 5, 15, 11, 'floor_ash', w, h);
      const beast = world.mythos.titans.find((t) => t.id === site.beastId);
      const bActorId = `actor_titan_${site.beastId}`;
      if (beast && beast.status !== 'slain' && !world.clearedZoneActorIds[bActorId]) {
        actors.push({
          id: bActorId,
          kind: 'enemy',
          name: `${beast.name}（${beast.epithet}）`,
          x: cx,
          y: cy,
          enemyCategory: 'forgotten_beast',
          enemyTier: 4,
          enemyMaterial: beast.material,
          beastId: beast.id,
          isBoss: true,
          homeX: cx,
          homeY: cy,
          wanderRadius: 4,
          alive: true,
        });
      }
      playerX = cx;
      playerY = h - 4;
    } else if (site.type === 'corrupted_citadel') {
      fillRect(tiles, 0, 0, w, h, 'floor_rift', w, h);
      const rw = rng.int(14, 18);
      const rh = rng.int(9, 12);
      const rx = rng.int(6, w - rw - 6);
      const ry = rng.int(4, h - rh - 7);
      const door = buildBuilding(tiles, rx, ry, rw, rh, 'wall_chrome', 'floor_rift', 's', w, h, true, rng, true);
      buildings.push({ id: `bld_cor_${site.id}`, name: site.name, tag: 'corrupted', x: rx, y: ry, w: rw, h: rh, roof: 'roof_chrome', doorX: door.doorX, doorY: door.doorY });
      const cx = rx + Math.floor(rw / 2);
      const cy = ry + Math.floor(rh / 2);
      const fallen = world.ancestors.find((a) => a.id === site.heroId);
      const fActorId = `actor_corrupted_${site.heroId}`;
      if (fallen && !world.clearedZoneActorIds[fActorId]) {
        actors.push({
          id: fActorId,
          kind: 'enemy',
          name: `墮落先祖・${fallen.name}`,
          x: cx,
          y: cy,
          enemyCategory: 'fallen_hero',
          enemyTier: 3,
          fallenHeroId: fallen.id,
          isBoss: true,
          homeX: cx,
          homeY: cy,
          wanderRadius: 3,
          alive: true,
        });
      }
      playerX = door.outX;
      playerY = Math.min(h - 3, door.outY + 3);
    } else {
      fillRect(tiles, 0, 0, w, h, 'floor_ash', w, h);
      scatterWarScars(tiles, props, rng, 2.2, zoneKey, world.usedZonePropIds, w, h);
      const scavId = `actor_bf_${zoneKey}`;
      if (!world.clearedZoneActorIds[scavId]) {
        actors.push({
          id: scavId,
          kind: 'enemy',
          name: '古戰場啃骨魔獸群',
          x: Math.floor(w / 2),
          y: Math.floor(h / 2),
          enemyCategory: 'biome',
          enemyTier: 2,
          homeX: Math.floor(w / 2),
          homeY: Math.floor(h / 2),
          wanderRadius: 4,
          alive: true,
        });
      }
      playerX = Math.floor(w / 2);
      playerY = h - 4;
    }
  }
  // ==================== CASE F: WALKABLE 44x32 WILDERNESS ====================
  else {
    if (tile.isRoad) {
      fillRect(tiles, 0, Math.floor(h / 2), w, 2, 'floor_road', w, h);
      fillRect(tiles, Math.floor(w / 2), 0, 2, h, 'floor_road', w, h);
    }
    const obstacle: ZoneTileKind =
      tile.biome === 'mist_marsh'
        ? 'water'
        : tile.biome === 'highland_crags'
          ? 'wall_stone'
          : tile.biome === 'megastructure_ruins'
            ? 'wall_chrome'
            : tile.biome === 'ashen_waste'
              ? 'crater'
              : 'tree';

    for (let i = 0; i < 65; i++) {
      const tx = rng.int(1, w - 2);
      const ty = rng.int(1, h - 2);
      if (Math.abs(tx - Math.floor(w / 2)) <= 3 && Math.abs(ty - Math.floor(h / 2)) <= 3) continue;
      if (getTile(tiles, tx, ty, w, h) === baseFloor) {
        setTile(tiles, tx, ty, obstacle, w, h);
      }
    }

    if (hasWarScars) {
      scatterWarScars(tiles, props, rng, 1.8, zoneKey, world.usedZonePropIds, w, h);
    }

    // Every wilderness zone now has at least 1 discoverable ruin chest/tablet or ruined shelter!
    const pid = `prop_wild_${zoneKey}`;
    const wp = findOpenSpotNear(tiles, rng.int(8, w - 9), rng.int(6, h - 7), occupied, w, h);
    props.push({
      id: pid,
      kind: rng.chance(0.5) ? 'chest' : 'lore_tablet',
      x: wp.x,
      y: wp.y,
      label: rng.chance(0.5) ? '荒野遺落古箱' : '荒原風化碑石',
      used: Boolean(world.usedZonePropIds[pid]),
    });

    const mobCount = tile.activeWar ? 3 : rng.int(1, 2);
    for (let i = 0; i < mobCount; i++) {
      const mid = `actor_wild_${zoneKey}_${i}`;
      if (world.clearedZoneActorIds[mid]) continue;
      const mp = findOpenSpotNear(tiles, rng.int(6, w - 7), rng.int(5, h - 6), occupied, w, h);
      actors.push({
        id: mid,
        kind: 'enemy',
        name: tile.activeWar ? '前線敵軍戰團先鋒' : '荒野巡遊魔物群',
        x: mp.x,
        y: mp.y,
        enemyCategory: tile.activeWar ? 'faction' : 'biome',
        enemyTier: tile.activeWar ? 2 : 1,
        warId: tile.activeWar?.id,
        homeX: mp.x,
        homeY: mp.y,
        wanderRadius: 5,
        alive: true,
      });
    }

    if (tile.activeThreat) {
      const tid = `actor_threat_${tile.activeThreat.id}`;
      if (!world.clearedZoneActorIds[tid]) {
        actors.push({
          id: tid,
          kind: 'enemy',
          name: tile.activeThreat.nemesisName,
          x: Math.floor(w / 2),
          y: 8,
          enemyCategory: 'nemesis',
          enemyTier: 3,
          threatId: tile.activeThreat.id,
          isBoss: true,
          homeX: Math.floor(w / 2),
          homeY: 8,
          wanderRadius: 3,
          alive: true,
        });
      }
    }

    playerX = Math.floor(w / 2);
    playerY = Math.floor(h / 2);
  }

  // Siege vanguard troops right outside gates!
  if (underSiege && depth === 0 && site && SITE_TYPE_LABELS[site.type].category === 'settlement') {
    const siegeId = `actor_siege_${site.id}_${world.year}`;
    if (!world.clearedZoneActorIds[siegeId]) {
      const sp = findOpenSpotNear(tiles, Math.floor(w / 2), h - 2, occupied, w, h);
      actors.push({
        id: siegeId,
        kind: 'enemy',
        name: '攻城圍困先鋒隊',
        x: sp.x,
        y: sp.y,
        enemyCategory: 'faction',
        enemyTier: 2,
        warId: tile.activeWar?.id,
        homeX: sp.x,
        homeY: sp.y,
        wanderRadius: 3,
        alive: true,
      });
    }
  }

  if (depth === 0 && entryFrom) {
    if (entryFrom === 'w') {
      playerX = 1;
      playerY = Math.floor(h / 2);
    } else if (entryFrom === 'e') {
      playerX = w - 2;
      playerY = Math.floor(h / 2);
    } else if (entryFrom === 'n') {
      playerX = Math.floor(w / 2);
      playerY = 1;
    } else if (entryFrom === 's') {
      playerX = Math.floor(w / 2);
      playerY = h - 2;
    }
    const safe = findOpenSpotNear(tiles, playerX, playerY, new Set(), w, h);
    playerX = safe.x;
    playerY = safe.y;
  }

  if (isZoneTileSolid(getTile(tiles, playerX, playerY, w, h))) {
    setTile(tiles, playerX, playerY, baseFloor, w, h);
  }
  if (mustReachTargets.length > 0) {
    const propCoords = new Set(props.map((p) => `${p.x},${p.y}`));
    ensureTargetsReachable(tiles, playerX, playerY, mustReachTargets, w, h, depth >= 1 ? baseFloor : 'floor_road', propCoords);
  }
  occupied.add(`${playerX},${playerY}`);

  const livingComps = world.hero.companions.filter((c) => c.alive && !c.deserted);
  livingComps.forEach((c) => {
    const cp = findOpenSpotNear(tiles, playerX, playerY + 1, occupied, w, h);
    actors.push({
      id: `actor_comp_${c.id}`,
      kind: 'companion',
      name: c.name,
      x: cp.x,
      y: cp.y,
      race: c.race,
      companionId: c.id,
      homeX: cp.x,
      homeY: cp.y,
      wanderRadius: 0,
      alive: true,
    });
  });

  const title =
    depth >= 1
      ? `${site?.name ?? '地底遺跡'}・地下第 ${depth} 層`
      : site
        ? site.name
        : `${tile.regionName}・荒野 (${worldHex.q}, ${worldHex.r})`;

  const subtitle =
    depth >= 1
      ? `火把深潛（第 ${depth}/${maxDepth} 層）｜點「一鍵探索」或任意處尋路`
      : hasWarScars
        ? underSiege
          ? `【${styleTag || '圍城戰火中'}】城外遍布攻城敵軍與焦土彈坑`
          : `【${styleTag ? `${styleTag}・` : ''}戰後遺跡】留有破屋殘垣與戰後軍資箱`
        : site
          ? `${SITE_TYPE_LABELS[site.type].name}${styleTag ? `【${styleTag}】` : ''}｜一鍵探索或點擊屋頂進門`
          : '單指滑動看全景・點「一鍵探索」自動探索此區';

  const zone: LocalZoneState = {
    zoneKey,
    worldHex: { ...worldHex },
    title,
    subtitle,
    siteId: site?.id,
    siteType: site?.type,
    depth,
    maxDepth,
    width: w,
    height: h,
    tiles,
    explored: new Array(w * h).fill(false),
    playerX,
    playerY,
    props,
    actors,
    buildings,
    isIndoor,
    hasWarScars,
    underSiege,
    turnCount: 0,
  };

  zone.explored = computeZoneFov(zone, world.hero.consumables.torch);
  return zone;
}

export interface LocalStepOutcome {
  moved: boolean;
  crossedEdge?: 'n' | 's' | 'e' | 'w';
  openedDoor?: boolean;
  bumpedNpcId?: string;
  bumpedEnemy?: ZoneActor;
  bumpedProp?: ZoneProp;
  steppedStairs?: 'down' | 'up';
}

export function stepLocalZoneTurn(
  world: WorldState,
  dx: number,
  dy: number,
): LocalStepOutcome {
  const zone = world.localZone;
  if (!zone) return { moved: false };
  if (Math.abs(dx) + Math.abs(dy) !== 1) return { moved: false };

  const w = zone.width;
  const h = zone.height;
  const nx = zone.playerX + dx;
  const ny = zone.playerY + dy;

  if (!inBounds(nx, ny, w, h)) {
    if (zone.depth === 0) {
      const dir: 'n' | 's' | 'e' | 'w' = nx < 0 ? 'w' : nx >= w ? 'e' : ny < 0 ? 'n' : 's';
      return { moved: false, crossedEdge: dir };
    }
    return { moved: false };
  }

  const hitActor = zone.actors.find((a) => a.alive && a.x === nx && a.y === ny);
  if (hitActor) {
    if (hitActor.kind === 'npc' && hitActor.npcId) {
      return { moved: false, bumpedNpcId: hitActor.npcId };
    }
    if (hitActor.kind === 'enemy') {
      return { moved: false, bumpedEnemy: hitActor };
    }
    if (hitActor.kind === 'companion') {
      hitActor.x = zone.playerX;
      hitActor.y = zone.playerY;
      zone.playerX = nx;
      zone.playerY = ny;
      zone.turnCount += 1;
      zone.explored = computeZoneFov(zone, world.hero.consumables.torch);
      return { moved: true };
    }
  }

  const hitProp = zone.props.find((p) => p.x === nx && p.y === ny);
  if (hitProp && isPropInteractive(hitProp)) {
    return { moved: false, bumpedProp: hitProp };
  }

  const targetTile = getTile(zone.tiles, nx, ny, w, h);
  if (targetTile === 'door_closed') {
    setTile(zone.tiles, nx, ny, 'door_open', w, h);
    zone.turnCount += 1;
    zone.explored = computeZoneFov(zone, world.hero.consumables.torch);
    return { moved: false, openedDoor: true };
  }
  if (isZoneTileSolid(targetTile)) {
    return { moved: false };
  }

  const prevX = zone.playerX;
  const prevY = zone.playerY;
  zone.playerX = nx;
  zone.playerY = ny;
  zone.turnCount += 1;

  let trailX = prevX;
  let trailY = prevY;
  for (const a of zone.actors) {
    if (a.kind === 'companion' && a.alive) {
      const oldX = a.x;
      const oldY = a.y;
      a.x = trailX;
      a.y = trailY;
      trailX = oldX;
      trailY = oldY;
    }
  }

  const rng = createRng(`${world.seed}::zturn::${zone.zoneKey}::${zone.turnCount}`);
  let ambushedByEnemy: ZoneActor | undefined;

  for (const actor of zone.actors) {
    if (!actor.alive || actor.kind === 'companion') continue;

    if (actor.kind === 'npc') {
      if (!rng.chance(0.45)) continue;
      const dirs = rng.shuffle([
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]);
      for (const [ox, oy] of dirs) {
        const ax = actor.x + ox;
        const ay = actor.y + oy;
        if (!inBounds(ax, ay, w, h)) continue;
        if (Math.abs(ax - actor.homeX) + Math.abs(ay - actor.homeY) > actor.wanderRadius) continue;
        const tk = getTile(zone.tiles, ax, ay, w, h);
        if (isZoneTileSolid(tk) || tk === 'stairs_down' || tk === 'stairs_up') continue;
        if (ax === zone.playerX && ay === zone.playerY) continue;
        if (zone.actors.some((o) => o.alive && o.id !== actor.id && o.x === ax && o.y === ay)) continue;
        if (zone.props.some((p) => p.x === ax && p.y === ay)) continue;
        actor.x = ax;
        actor.y = ay;
        break;
      }
    } else if (actor.kind === 'enemy') {
      const dist = Math.abs(actor.x - zone.playerX) + Math.abs(actor.y - zone.playerY);
      if (dist <= 5) {
        const stepX = actor.x === zone.playerX ? 0 : zone.playerX > actor.x ? 1 : -1;
        const stepY = actor.y === zone.playerY ? 0 : zone.playerY > actor.y ? 1 : -1;
        const tryMoves =
          Math.abs(zone.playerX - actor.x) >= Math.abs(zone.playerY - actor.y)
            ? [
                [stepX, 0],
                [0, stepY],
              ]
            : [
                [0, stepY],
                [stepX, 0],
              ];
        for (const [ox, oy] of tryMoves) {
          if (ox === 0 && oy === 0) continue;
          const ax = actor.x + ox;
          const ay = actor.y + oy;
          if (ax === zone.playerX && ay === zone.playerY) {
            ambushedByEnemy = actor;
            break;
          }
          if (!inBounds(ax, ay, w, h)) continue;
          if (isZoneTileSolid(getTile(zone.tiles, ax, ay, w, h))) continue;
          if (zone.actors.some((o) => o.alive && o.id !== actor.id && o.x === ax && o.y === ay)) continue;
          actor.x = ax;
          actor.y = ay;
          break;
        }
      } else if (rng.chance(0.35)) {
        const [ox, oy] = rng.pick([
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]);
        const ax = actor.x + ox;
        const ay = actor.y + oy;
        if (
          inBounds(ax, ay, w, h) &&
          !isZoneTileSolid(getTile(zone.tiles, ax, ay, w, h)) &&
          !(ax === zone.playerX && ay === zone.playerY) &&
          !zone.actors.some((o) => o.alive && o.id !== actor.id && o.x === ax && o.y === ay)
        ) {
          actor.x = ax;
          actor.y = ay;
        }
      }
    }
  }

  zone.explored = computeZoneFov(zone, world.hero.consumables.torch);
  const landed = getTile(zone.tiles, zone.playerX, zone.playerY, w, h);
  return {
    moved: true,
    bumpedEnemy: ambushedByEnemy,
    steppedStairs: landed === 'stairs_down' ? 'down' : landed === 'stairs_up' ? 'up' : undefined,
  };
}

// ==================== NEARBY INTERACTABLES, 4-WAY BFS, DIRECTORY & ONE-TAP AUTO-EXPLORE ====================

export interface NearbyInteractable {
  id: string;
  kind: 'npc' | 'prop' | 'enemy' | 'stairs_down' | 'stairs_up';
  label: string;
  actionText: string;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

const REUSABLE_PROP_KINDS = new Set<string>([
  'forge',
  'market_stall',
  'bounty_board',
  'inn_bed',
  'shrine_altar',
  'sarcophagus',
  'monument_pillar',
]);

function isPropInteractive(prop: ZoneProp): boolean {
  return !prop.used || REUSABLE_PROP_KINDS.has(prop.kind);
}

function propActionLabel(prop: ZoneProp): string {
  switch (prop.kind) {
    case 'forge':
      return '鍛造';
    case 'market_stall':
      return '市集';
    case 'bounty_board':
      return '懸賞';
    case 'inn_bed':
      return '投宿';
    case 'chest':
    case 'war_cache':
    case 'caravan_crate':
      return '搜刮';
    case 'spring_well':
      return '汲泉';
    case 'lore_tablet':
      return '研讀';
    case 'shrine_altar':
      return '參拜';
    case 'sarcophagus':
      return '開啟';
    case 'monument_pillar':
      return '瞻仰';
    default:
      return '互動';
  }
}

export function getAdjacentInteractables(zone: LocalZoneState): NearbyInteractable[] {
  const results: NearbyInteractable[] = [];
  const w = zone.width;
  const h = zone.height;
  const standing = getTile(zone.tiles, zone.playerX, zone.playerY, w, h);

  if (standing === 'stairs_down') {
    results.push({
      id: `stairs_down_${zone.playerX}_${zone.playerY}`,
      kind: 'stairs_down',
      label: `地下第 ${zone.depth + 1} 層階梯`,
      actionText: '下樓',
      x: zone.playerX,
      y: zone.playerY,
      dx: 0,
      dy: 0,
    });
  } else if (standing === 'stairs_up') {
    results.push({
      id: `stairs_up_${zone.playerX}_${zone.playerY}`,
      kind: 'stairs_up',
      label: zone.depth <= 1 ? '重返地面' : `地下第 ${zone.depth - 1} 層`,
      actionText: '上樓',
      x: zone.playerX,
      y: zone.playerY,
      dx: 0,
      dy: 0,
    });
  }

  const dirs: Array<[number, number]> = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];

  for (const [dx, dy] of dirs) {
    const nx = zone.playerX + dx;
    const ny = zone.playerY + dy;
    if (!inBounds(nx, ny, w, h)) continue;

    const actor = zone.actors.find((a) => a.alive && a.x === nx && a.y === ny);
    if (actor) {
      if (actor.kind === 'npc' && actor.npcId) {
        results.push({
          id: actor.id,
          kind: 'npc',
          label: actor.name,
          actionText: '交談',
          x: nx,
          y: ny,
          dx,
          dy,
        });
      } else if (actor.kind === 'enemy') {
        results.push({
          id: actor.id,
          kind: 'enemy',
          label: actor.name,
          actionText: '迎戰',
          x: nx,
          y: ny,
          dx,
          dy,
        });
      }
      continue;
    }

    const prop = zone.props.find((p) => p.x === nx && p.y === ny && isPropInteractive(p));
    if (prop) {
      results.push({
        id: prop.id,
        kind: 'prop',
        label: prop.label,
        actionText: propActionLabel(prop),
        x: nx,
        y: ny,
        dx,
        dy,
      });
    }
  }

  return results;
}

export interface LocalPathPlan {
  steps: Array<{ x: number; y: number }>;
  alreadyAdjacent: boolean;
  targetKind: 'tile' | 'npc' | 'prop' | 'enemy' | 'stairs';
  targetX: number;
  targetY: number;
  targetId?: string;
  targetLabel?: string;
}

export function isPlayerInsideBuilding(zone: LocalZoneState, b: ZoneBuilding): boolean {
  return (
    zone.playerX >= b.x &&
    zone.playerX < b.x + b.w &&
    zone.playerY >= b.y &&
    zone.playerY < b.y + b.h
  );
}

export function findLocalZonePath(
  zone: LocalZoneState,
  rawTargetX: number,
  rawTargetY: number,
): LocalPathPlan | null {
  const w = zone.width;
  const h = zone.height;
  if (!inBounds(rawTargetX, rawTargetY, w, h)) return null;

  let targetX = rawTargetX;
  let targetY = rawTargetY;

  // Smart Roof-Click Support: if player taps anywhere on a roofed building from outside,
  // automatically route right through its door to its featured interior facility/stairs/NPC!
  const tappedBuilding = (zone.buildings ?? []).find(
    (b) =>
      targetX >= b.x &&
      targetX < b.x + b.w &&
      targetY >= b.y &&
      targetY < b.y + b.h &&
      !isPlayerInsideBuilding(zone, b),
  );
  if (tappedBuilding) {
    const innerProp = zone.props.find(
      (p) =>
        isPropInteractive(p) &&
        p.x > tappedBuilding.x &&
        p.x < tappedBuilding.x + tappedBuilding.w - 1 &&
        p.y > tappedBuilding.y &&
        p.y < tappedBuilding.y + tappedBuilding.h - 1,
    );
    if (innerProp) {
      targetX = innerProp.x;
      targetY = innerProp.y;
    } else {
      // Check for stairs inside the building
      let foundStairs = false;
      for (let sy = tappedBuilding.y + 1; sy < tappedBuilding.y + tappedBuilding.h - 1 && !foundStairs; sy++) {
        for (let sx = tappedBuilding.x + 1; sx < tappedBuilding.x + tappedBuilding.w - 1; sx++) {
          const st = getTile(zone.tiles, sx, sy, w, h);
          if (st === 'stairs_down' || st === 'stairs_up') {
            targetX = sx;
            targetY = sy;
            foundStairs = true;
            break;
          }
        }
      }
      if (!foundStairs) {
        targetX = tappedBuilding.x + Math.floor(tappedBuilding.w / 2);
        targetY = tappedBuilding.y + Math.floor(tappedBuilding.h / 2);
      }
    }
  }

  const findTargetEntity = (tx: number, ty: number) => {
    const actor = zone.actors.find(
      (a) => a.alive && a.kind !== 'companion' && a.x === tx && a.y === ty,
    );
    if (actor) {
      return {
        kind: (actor.kind === 'npc' ? 'npc' : 'enemy') as 'npc' | 'enemy',
        id: actor.id,
        label: actor.name,
        x: tx,
        y: ty,
      };
    }
    const prop = zone.props.find((p) => p.x === tx && p.y === ty && isPropInteractive(p));
    if (prop) {
      return { kind: 'prop' as const, id: prop.id, label: prop.label, x: tx, y: ty };
    }
    return null;
  };

  let entity = findTargetEntity(targetX, targetY);
  const rawTile = getTile(zone.tiles, targetX, targetY, w, h);

  if (!entity && isZoneTileSolid(rawTile) && rawTile !== 'door_closed') {
    const cardinals: Array<[number, number]> = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ];
    for (const [ox, oy] of cardinals) {
      const cx = targetX + ox;
      const cy = targetY + oy;
      if (!inBounds(cx, cy, w, h)) continue;
      const near = findTargetEntity(cx, cy);
      if (near) {
        entity = near;
        targetX = cx;
        targetY = cy;
        break;
      }
    }
  }

  let targetKind: LocalPathPlan['targetKind'] = 'tile';
  let stopAdjacent = false;
  if (entity) {
    targetKind = entity.kind;
    stopAdjacent = true;
  } else if (rawTile === 'stairs_down' || rawTile === 'stairs_up') {
    targetKind = 'stairs';
    stopAdjacent = false;
  } else if (isZoneTileSolid(rawTile) && rawTile !== 'door_closed') {
    stopAdjacent = true;
  }

  const startDist = Math.abs(zone.playerX - targetX) + Math.abs(zone.playerY - targetY);
  if (stopAdjacent && startDist === 1) {
    return {
      steps: [],
      alreadyAdjacent: true,
      targetKind,
      targetX,
      targetY,
      targetId: entity?.id,
      targetLabel: entity?.label,
    };
  }
  if (!stopAdjacent && startDist === 0) {
    return {
      steps: [],
      alreadyAdjacent: true,
      targetKind,
      targetX,
      targetY,
    };
  }

  const buildBlocked = (includeFriendlyNpcs: boolean) => {
    const set = new Set<string>();
    for (const a of zone.actors) {
      if (!a.alive || a.kind === 'companion') continue;
      if (a.kind === 'npc' && !includeFriendlyNpcs) continue;
      set.add(`${a.x},${a.y}`);
    }
    for (const p of zone.props) {
      if (isPropInteractive(p)) {
        set.add(`${p.x},${p.y}`);
      }
    }
    return set;
  };

  const runBfs = (includeFriendlyNpcs: boolean): number[] | null => {
    const blocked = buildBlocked(includeFriendlyNpcs);
    const parent = new Int32Array(w * h).fill(-1);
    const visited = new Uint8Array(w * h);
    const startIdx = tileIndex(zone.playerX, zone.playerY, w);
    visited[startIdx] = 1;

    const queue: number[] = [startIdx];
    let qHead = 0;
    let goalIdx = -1;

    const dirs: Array<[number, number]> = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
    ];

    while (qHead < queue.length) {
      const cur = queue[qHead++];
      const cx = cur % w;
      const cy = Math.floor(cur / w);

      const dist = Math.abs(cx - targetX) + Math.abs(cy - targetY);
      if (stopAdjacent ? dist === 1 : dist === 0) {
        goalIdx = cur;
        break;
      }

      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inBounds(nx, ny, w, h)) continue;
        const nIdx = tileIndex(nx, ny, w);
        if (visited[nIdx]) continue;
        if (zone.depth >= 1 && !zone.explored[nIdx]) continue;
        const tk = zone.tiles[nIdx];
        if (isZoneTileSolid(tk) && tk !== 'door_closed') continue;
        if (blocked.has(`${nx},${ny}`)) continue;
        visited[nIdx] = 1;
        parent[nIdx] = cur;
        queue.push(nIdx);
      }
    }

    if (goalIdx === -1) return null;
    const indices: number[] = [];
    let trace = goalIdx;
    while (trace !== startIdx && trace !== -1) {
      indices.push(trace);
      trace = parent[trace];
    }
    indices.reverse();
    return indices;
  };

  const indices = runBfs(true) ?? runBfs(false);
  if (!indices) return null;

  return {
    steps: indices.map((idx) => ({ x: idx % w, y: Math.floor(idx / w) })),
    alreadyAdjacent: false,
    targetKind,
    targetX,
    targetY,
    targetId: entity?.id,
    targetLabel: entity?.label,
  };
}

export interface ZoneDirectoryItem {
  id: string;
  category: 'facility' | 'npc' | 'loot' | 'enemy' | 'stairs';
  label: string;
  x: number;
  y: number;
  distance: number;
}

/**
 * Builds a clean categorized quick-navigation directory for the current huge zone
 * so mobile players can walk to any Forge, Inn, Market, NPC, Chest, or Staircase in 1 tap!
 */
export function getZoneDirectory(zone: LocalZoneState): ZoneDirectoryItem[] {
  const items: ZoneDirectoryItem[] = [];
  const distTo = (x: number, y: number) => Math.abs(x - zone.playerX) + Math.abs(y - zone.playerY);

  for (const p of zone.props) {
    if (!isPropInteractive(p)) continue;
    const isLoot = ['chest', 'war_cache', 'caravan_crate', 'lore_tablet', 'spring_well'].includes(p.kind);
    if (zone.depth >= 1 && !zone.explored[tileIndex(p.x, p.y, zone.width)]) continue;
    items.push({
      id: p.id,
      category: isLoot ? 'loot' : 'facility',
      label: p.label,
      x: p.x,
      y: p.y,
      distance: distTo(p.x, p.y),
    });
  }

  for (const a of zone.actors) {
    if (!a.alive || a.kind === 'companion') continue;
    if (zone.depth >= 1 && !zone.explored[tileIndex(a.x, a.y, zone.width)]) continue;
    items.push({
      id: a.id,
      category: a.kind === 'enemy' ? 'enemy' : 'npc',
      label: a.name,
      x: a.x,
      y: a.y,
      distance: distTo(a.x, a.y),
    });
  }

  for (let y = 0; y < zone.height; y++) {
    for (let x = 0; x < zone.width; x++) {
      const idx = tileIndex(x, y, zone.width);
      if (zone.depth >= 1 && !zone.explored[idx]) continue;
      const t = zone.tiles[idx];
      if (t === 'stairs_down') {
        items.push({ id: `dir_sd_${x}_${y}`, category: 'stairs', label: `向下階梯（地下第 ${zone.depth + 1} 層）`, x, y, distance: distTo(x, y) });
      } else if (t === 'stairs_up') {
        items.push({ id: `dir_su_${x}_${y}`, category: 'stairs', label: zone.depth <= 1 ? '向上階梯（重返地面）' : `向上階梯（地下第 ${zone.depth - 1} 層）`, x, y, distance: distTo(x, y) });
      }
    }
  }

  return items.sort((a, b) => a.distance - b.distance);
}

export type AutoExploreResult =
  | { status: 'enemy_spotted'; actor: ZoneActor; reason: string }
  | { status: 'path'; plan: LocalPathPlan; label: string }
  | { status: 'done'; reason: string };

/**
 * Caves of Qud-inspired Mobile One-Tap Auto-Explore engine:
 * 1) Safety brake: immediately alerts & halts if a living enemy is spotted nearby!
 * 2) Walks right beside the nearest reachable unopened Chest / War Cache / Caravan Crate / Lore Tablet / Oasis Spring!
 * 3) Uncovers the nearest reachable unexplored Fog-of-War frontier tile!
 * 4) Guides hero toward Stairs Down or remaining interactive landmarks when exploration finishes!
 */
export function planAutoExploreStep(zone: LocalZoneState): AutoExploreResult {
  const w = zone.width;
  const h = zone.height;

  // 1. Safety Brake: check for any visible nearby enemy within alert distance (6 tiles)
  const nearbyEnemy = zone.actors
    .filter((a) => a.alive && a.kind === 'enemy')
    .map((a) => ({ actor: a, dist: Math.abs(a.x - zone.playerX) + Math.abs(a.y - zone.playerY) }))
    .filter(({ actor, dist }) => dist <= 6 && zone.explored[tileIndex(actor.x, actor.y, w)])
    .sort((a, b) => a.dist - b.dist)[0];

  if (nearbyEnemy) {
    return {
      status: 'enemy_spotted',
      actor: nearbyEnemy.actor,
      reason: `前方 ${nearbyEnemy.dist} 格發現敵軍「${nearbyEnemy.actor.name}」，已安全停步警戒！`,
    };
  }

  // 2. Nearest reachable unused Chest / War Cache / Caravan Crate / Lore Tablet / Spring Well!
  const discoveryProps = zone.props
    .filter(
      (p) =>
        !p.used &&
        ['chest', 'war_cache', 'caravan_crate', 'lore_tablet', 'spring_well'].includes(p.kind) &&
        (zone.depth === 0 || zone.explored[tileIndex(p.x, p.y, w)]),
    )
    .sort(
      (a, b) =>
        Math.abs(a.x - zone.playerX) +
        Math.abs(a.y - zone.playerY) -
        (Math.abs(b.x - zone.playerX) + Math.abs(b.y - zone.playerY)),
    );

  for (const prop of discoveryProps) {
    const plan = findLocalZonePath(zone, prop.x, prop.y);
    if (plan && (plan.alreadyAdjacent || plan.steps.length > 0)) {
      return { status: 'path', plan, label: prop.label };
    }
  }

  // 3. Nearest reachable unexplored fog-of-war frontier!
  const blocked = new Set<string>();
  for (const a of zone.actors) {
    if (a.alive && a.kind === 'enemy') blocked.add(`${a.x},${a.y}`);
  }
  for (const p of zone.props) {
    if (isPropInteractive(p)) blocked.add(`${p.x},${p.y}`);
  }

  const visited = new Uint8Array(w * h);
  const parent = new Int32Array(w * h).fill(-1);
  const startIdx = tileIndex(zone.playerX, zone.playerY, w);
  visited[startIdx] = 1;
  const q: number[] = [startIdx];
  let qHead = 0;
  let frontierIdx = -1;
  const dirs: Array<[number, number]> = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];

  while (qHead < q.length) {
    const cur = q[qHead++];
    const cx = cur % w;
    const cy = Math.floor(cur / w);

    // Does this reachable walkable tile border an unexplored tile (not solid stone wall)?
    if (cur !== startIdx) {
      let bordersFog = false;
      for (const [dx, dy] of dirs) {
        const fx = cx + dx;
        const fy = cy + dy;
        if (!inBounds(fx, fy, w, h)) continue;
        const fIdx = tileIndex(fx, fy, w);
        if (!zone.explored[fIdx]) {
          bordersFog = true;
          break;
        }
      }
      if (bordersFog) {
        frontierIdx = cur;
        break;
      }
    }

    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!inBounds(nx, ny, w, h)) continue;
      const nIdx = tileIndex(nx, ny, w);
      if (visited[nIdx]) continue;
      if (zone.depth >= 1 && !zone.explored[nIdx]) continue;
      const tk = zone.tiles[nIdx];
      if (isZoneTileSolid(tk) && tk !== 'door_closed') continue;
      if (blocked.has(`${nx},${ny}`)) continue;
      visited[nIdx] = 1;
      parent[nIdx] = cur;
      q.push(nIdx);
    }
  }

  if (frontierIdx !== -1) {
    const steps: Array<{ x: number; y: number }> = [];
    let trace = frontierIdx;
    while (trace !== startIdx && trace !== -1) {
      steps.push({ x: trace % w, y: Math.floor(trace / w) });
      trace = parent[trace];
    }
    steps.reverse();
    const last = steps[steps.length - 1];
    return {
      status: 'path',
      label: '未探索迷霧區域',
      plan: {
        steps,
        alreadyAdjacent: false,
        targetKind: 'tile',
        targetX: last.x,
        targetY: last.y,
      },
    };
  }

  // 4. Everything uncovered -> guide to stairs_down if present!
  const stairsIdx = zone.tiles.indexOf('stairs_down');
  if (stairsIdx >= 0) {
    const sx = stairsIdx % w;
    const sy = Math.floor(stairsIdx / w);
    const plan = findLocalZonePath(zone, sx, sy);
    if (plan && plan.steps.length > 0) {
      return { status: 'path', plan, label: `地下第 ${zone.depth + 1} 層階梯` };
    }
  }

  return {
    status: 'done',
    reason: '此區域所有迷霧與寶物皆已探索完畢！可點「導覽前往」找住民設施，或切至「大世界」繼續遠征。',
  };
}
