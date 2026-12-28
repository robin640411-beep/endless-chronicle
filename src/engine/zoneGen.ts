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
  ZoneProp,
  ZoneTileKind,
} from './types';
import { getHexTile } from './worldGen';

export const ZONE_W = 32;
export const ZONE_H = 22;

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

function setTile(tiles: ZoneTileKind[], x: number, y: number, kind: ZoneTileKind) {
  if (inBounds(x, y)) tiles[tileIndex(x, y)] = kind;
}

function getTile(tiles: ZoneTileKind[], x: number, y: number): ZoneTileKind {
  if (!inBounds(x, y)) return 'wall_stone';
  return tiles[tileIndex(x, y)];
}

function fillRect(
  tiles: ZoneTileKind[],
  x: number,
  y: number,
  w: number,
  h: number,
  kind: ZoneTileKind,
) {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) {
      setTile(tiles, xx, yy, kind);
    }
  }
}

function buildBuilding(
  tiles: ZoneTileKind[],
  x: number,
  y: number,
  w: number,
  h: number,
  wall: ZoneTileKind,
  floor: ZoneTileKind,
  doorSide: 'n' | 's' | 'e' | 'w',
  ruined = false,
  rng?: Rng,
): { doorX: number; doorY: number; outX: number; outY: number } {
  fillRect(tiles, x, y, w, h, floor);
  for (let xx = x; xx < x + w; xx++) {
    setTile(tiles, xx, y, ruined && rng?.chance(0.4) ? 'wall_ruined' : wall);
    setTile(tiles, xx, y + h - 1, ruined && rng?.chance(0.4) ? 'wall_ruined' : wall);
  }
  for (let yy = y; yy < y + h; yy++) {
    setTile(tiles, x, yy, ruined && rng?.chance(0.4) ? 'wall_ruined' : wall);
    setTile(tiles, x + w - 1, yy, ruined && rng?.chance(0.4) ? 'wall_ruined' : wall);
  }

  const doorX = doorSide === 'w' ? x : doorSide === 'e' ? x + w - 1 : x + Math.floor(w / 2);
  const doorY = doorSide === 'n' ? y : doorSide === 's' ? y + h - 1 : y + Math.floor(h / 2);
  setTile(tiles, doorX, doorY, ruined ? 'rubble' : 'door_closed');
  const outX = doorSide === 'w' ? doorX - 1 : doorSide === 'e' ? doorX + 1 : doorX;
  const outY = doorSide === 'n' ? doorY - 1 : doorSide === 's' ? doorY + 1 : doorY;
  return { doorX, doorY, outX, outY };
}

interface PlacedRoom {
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
  if (Math.abs(dx) > Math.abs(dy) + 1) return dx > 0 ? 'e' : 'w';
  if (Math.abs(dy) > Math.abs(dx) + 1) return dy > 0 ? 's' : 'n';
  return rng.chance(0.5) ? (dx >= 0 ? 'e' : 'w') : dy >= 0 ? 's' : 'n';
}

function tryPlaceProceduralRoom(
  tiles: ZoneTileKind[],
  rng: Rng,
  placed: PlacedRoom[],
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
  spec: {
    tag: string;
    minW: number;
    maxW: number;
    minH: number;
    maxH: number;
    wall: ZoneTileKind;
    floor: ZoneTileKind;
    ruined?: boolean;
  },
  plazaX: number,
  plazaY: number,
  forbiddenTiles: Set<string>,
): PlacedRoom | null {
  for (let attempt = 0; attempt < 95; attempt++) {
    const w = rng.int(spec.minW, spec.maxW);
    const h = rng.int(spec.minH, spec.maxH);
    if (bounds.maxX - bounds.minX + 1 < w || bounds.maxY - bounds.minY + 1 < h) continue;
    const x = rng.int(bounds.minX, bounds.maxX - w + 1);
    const y = rng.int(bounds.minY, bounds.maxY - h + 1);

    // Keep at least 1-tile walkable street margin around every room so doors never seal each other!
    const overlapsRoom = placed.some(
      (r) => x < r.x + r.w + 1 && x + w + 1 > r.x && y < r.y + r.h + 1 && y + h + 1 > r.y,
    );
    if (overlapsRoom) continue;

    // Avoid overlapping plaza campfire or forbidden corridors/waterways
    let hitsForbidden = false;
    for (let yy = y; yy < y + h && !hitsForbidden; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        if (forbiddenTiles.has(`${xx},${yy}`)) {
          hitsForbidden = true;
          break;
        }
      }
    }
    if (hitsForbidden) continue;

    const doorSide = chooseDoorSideToward(x, y, w, h, plazaX, plazaY, rng);
    const door = buildBuilding(
      tiles,
      x,
      y,
      w,
      h,
      spec.wall,
      spec.floor,
      doorSide,
      Boolean(spec.ruined),
      rng,
    );
    // Ensure the step directly outside the doorway is clear walkable ground
    if (inBounds(door.outX, door.outY)) {
      const ot = getTile(tiles, door.outX, door.outY);
      if (ot === 'water' || ot === 'tree' || ot === 'wall_stone' || ot === 'wall_wood' || ot === 'wall_chrome' || ot === 'campfire') {
        setTile(tiles, door.outX, door.outY, 'floor_road');
      }
    }

    const room: PlacedRoom = {
      tag: spec.tag,
      x,
      y,
      w,
      h,
      cx: x + Math.floor(w / 2),
      cy: y + Math.floor(h / 2),
      ...door,
    };
    placed.push(room);
    return room;
  }
  return null;
}

/**
 * Self-healing 4-way connectivity pass: verifies every target prop/stairs is reachable from (startX, startY),
 * carving a clean floor/road walkway if any random water/wall/tree blocked off an area.
 */
function ensureTargetsReachable(
  tiles: ZoneTileKind[],
  startX: number,
  startY: number,
  targets: Array<{ x: number; y: number; exact?: boolean }>,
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
    const visited = new Uint8Array(ZONE_W * ZONE_H);
    const q: number[] = [tileIndex(startX, startY)];
    visited[tileIndex(startX, startY)] = 1;
    let head = 0;
    while (head < q.length) {
      const cur = q[head++];
      const cx = cur % ZONE_W;
      const cy = Math.floor(cur / ZONE_W);
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inBounds(nx, ny)) continue;
        const idx = tileIndex(nx, ny);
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
      ok = visited[tileIndex(t.x, t.y)] === 1;
    } else {
      for (const [dx, dy] of dirs) {
        const nx = t.x + dx;
        const ny = t.y + dy;
        if (inBounds(nx, ny) && visited[tileIndex(nx, ny)] === 1) {
          ok = true;
          break;
        }
      }
    }
    if (ok) continue;

    // Carve an orthogonal floor corridor from (startX, startY) to right beside/onto target!
    let cx = startX;
    let cy = startY;
    while (cx !== t.x || cy !== t.y) {
      if (Math.abs(t.x - cx) >= Math.abs(t.y - cy)) {
        cx += t.x > cx ? 1 : -1;
      } else {
        cy += t.y > cy ? 1 : -1;
      }
      if (!t.exact && cx === t.x && cy === t.y) break;
      const curT = getTile(tiles, cx, cy);
      if (isZoneTileSolid(curT) && curT !== 'door_closed') {
        setTile(tiles, cx, cy, curT === 'wall_stone' || curT === 'wall_wood' || curT === 'wall_chrome' ? 'door_closed' : roadTile);
      }
    }
  }
}

function scatterWarScars(
  tiles: ZoneTileKind[],
  props: ZoneProp[],
  rng: Rng,
  intensity: number,
  zoneKey: string,
  usedPropIds: Record<string, boolean>,
) {
  // Cracks walls into ruined walls, leaves craters, rubble, broken banners, skulls, and scavengable war caches!
  for (let y = 1; y < ZONE_H - 1; y++) {
    for (let x = 1; x < ZONE_W - 1; x++) {
      const t = getTile(tiles, x, y);
      if ((t === 'wall_stone' || t === 'wall_wood') && rng.chance(0.14 * intensity)) {
        setTile(tiles, x, y, rng.chance(0.35) ? 'rubble' : 'wall_ruined');
      } else if (
        (t === 'floor_grass' || t === 'floor_stone' || t === 'floor_road') &&
        rng.chance(0.06 * intensity)
      ) {
        const r = rng.next();
        if (r < 0.32) setTile(tiles, x, y, 'crater');
        else if (r < 0.56) setTile(tiles, x, y, 'rubble');
        else if (r < 0.78) setTile(tiles, x, y, 'bones');
        else if (r < 0.9) setTile(tiles, x, y, 'floor_ash');
        else setTile(tiles, x, y, 'war_banner');
      }
    }
  }

  // Place 1-2 scavengable war weapon caches guaranteed on walkable open tiles
  const propOccupied = new Set(props.map((p) => `${p.x},${p.y}`));
  const cacheCount = intensity >= 1.5 ? 2 : 1;
  for (let i = 0; i < cacheCount; i++) {
    const spot = findOpenSpotNear(
      tiles,
      rng.int(4, ZONE_W - 5),
      rng.int(3, ZONE_H - 4),
      propOccupied,
    );
    const t = getTile(tiles, spot.x, spot.y);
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

function findOpenSpotNear(
  tiles: ZoneTileKind[],
  tx: number,
  ty: number,
  occupied: Set<string>,
): { x: number; y: number } {
  for (let rad = 0; rad <= 6; rad++) {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        const x = tx + dx;
        const y = ty + dy;
        if (!inBounds(x, y)) continue;
        const k = `${x},${y}`;
        const t = getTile(tiles, x, y);
        if (!isZoneTileSolid(t) && t !== 'door_open' && t !== 'stairs_down' && t !== 'stairs_up' && !occupied.has(k)) {
          occupied.add(k);
          return { x, y };
        }
      }
    }
  }
  return { x: Math.max(1, Math.min(ZONE_W - 2, tx)), y: Math.max(1, Math.min(ZONE_H - 2, ty)) };
}

export function computeZoneFov(
  zone: LocalZoneState,
  torchCount: number,
): boolean[] {
  const next = [...zone.explored];
  // Outdoors / settlements have wide daylight vision; Underground dungeons rely on Torches!
  const radius = zone.depth === 0 ? 11 : torchCount > 0 ? 6 : 3;
  const px = zone.playerX;
  const py = zone.playerY;

  for (let y = Math.max(0, py - radius); y <= Math.min(zone.height - 1, py + radius); y++) {
    for (let x = Math.max(0, px - radius); x <= Math.min(zone.width - 1, px + radius); x++) {
      if (Math.hypot(x - px, y - py) <= radius + 0.35) {
        // Simple Bresenham line-of-sight check so walls block dungeon rooms!
        let cx = px;
        let cy = py;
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
  const rng = createRng(`${world.seed}::zone::${zoneKey}`);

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

  const tiles: ZoneTileKind[] = new Array(ZONE_W * ZONE_H).fill(baseFloor);
  const props: ZoneProp[] = [];
  const actors: ZoneActor[] = [];
  const occupied = new Set<string>();

  const underSiege = Boolean(
    siteState?.underSiegeByFactionId || tile.activeWar,
  );
  const hasWarScars = Boolean(
    underSiege ||
      siteState?.warScarred ||
      tile.mutation?.warScarred ||
      site?.type === 'battlefield' ||
      site?.type === 'ruined_keep' ||
      world.wars.some(
        (w) =>
          w.status === 'concluded' &&
          Math.abs(w.targetHex.q - worldHex.q) + Math.abs(w.targetHex.r - worldHex.r) <= 1,
      ),
  );

  let playerX = Math.floor(ZONE_W / 2);
  let playerY = ZONE_H - 3;
  let isIndoor = depth >= 1;
  let maxDepth = site?.maxDepth ?? (site?.type === 'citadel' ? 2 : 0);
  let styleTag = '';
  const mustReachTargets: Array<{ x: number; y: number; exact?: boolean }> = [];

  // ==================== CASE A: MULTI-FLOOR ROGUELIKE DUNGEON (DEPTH >= 1) ====================
  if (depth >= 1) {
    isIndoor = true;
    const wallKind: ZoneTileKind =
      site?.type === 'arcane_spire'
        ? 'wall_chrome'
        : site?.type === 'ruined_keep'
          ? 'wall_ruined'
          : 'wall_stone';
    fillRect(tiles, 0, 0, ZONE_W, ZONE_H, wallKind);

    interface Room {
      x: number;
      y: number;
      w: number;
      h: number;
      cx: number;
      cy: number;
    }
    const rooms: Room[] = [];
    const targetRooms = rng.int(6, 10);
    for (let attempt = 0; attempt < 60 && rooms.length < targetRooms; attempt++) {
      const rw = rng.int(4, 8);
      const rh = rng.int(4, 6);
      const rx = rng.int(2, ZONE_W - rw - 2);
      const ry = rng.int(2, ZONE_H - rh - 2);
      const overlaps = rooms.some(
        (r) => rx < r.x + r.w + 1 && rx + rw + 1 > r.x && ry < r.y + r.h + 1 && ry + rh + 1 > r.y,
      );
      if (!overlaps) {
        fillRect(tiles, rx, ry, rw, rh, baseFloor);
        const room: Room = {
          x: rx,
          y: ry,
          w: rw,
          h: rh,
          cx: rx + Math.floor(rw / 2),
          cy: ry + Math.floor(rh / 2),
        };
        if (rooms.length > 0) {
          const prev = rooms[rooms.length - 1];
          let cx = prev.cx;
          let cy = prev.cy;
          const horizFirst = rng.chance(0.5);
          const carve = () => {
            if (horizFirst) {
              while (cx !== room.cx) {
                setTile(tiles, cx, cy, baseFloor);
                cx += room.cx > cx ? 1 : -1;
              }
              while (cy !== room.cy) {
                setTile(tiles, cx, cy, baseFloor);
                cy += room.cy > cy ? 1 : -1;
              }
            } else {
              while (cy !== room.cy) {
                setTile(tiles, cx, cy, baseFloor);
                cy += room.cy > cy ? 1 : -1;
              }
              while (cx !== room.cx) {
                setTile(tiles, cx, cy, baseFloor);
                cx += room.cx > cx ? 1 : -1;
              }
            }
            setTile(tiles, cx, cy, baseFloor);
          };
          carve();
        }
        rooms.push(room);
      }
    }

    // Add 1-2 extra loop corridors so dungeons feel non-linear and tactical!
    if (rooms.length >= 4) {
      const a = rooms[0];
      const b = rooms[Math.floor(rooms.length / 2)];
      let cx = a.cx;
      let cy = a.cy;
      while (cx !== b.cx) {
        setTile(tiles, cx, cy, baseFloor);
        cx += b.cx > cx ? 1 : -1;
      }
      while (cy !== b.cy) {
        setTile(tiles, cx, cy, baseFloor);
        cy += b.cy > cy ? 1 : -1;
      }
    }

    if (rooms.length === 0) {
      fillRect(tiles, 4, 4, 24, 14, baseFloor);
      rooms.push({ x: 4, y: 4, w: 24, h: 14, cx: 16, cy: 11 });
    }

    const startRoom = rooms[0];
    const endRoom = rooms[rooms.length - 1];
    playerX = startRoom.cx;
    playerY = startRoom.cy;
    setTile(tiles, startRoom.cx, startRoom.cy, 'stairs_up');
    occupied.add(`${playerX},${playerY}`);

    const effMaxDepth = Math.max(1, maxDepth || 3);
    maxDepth = effMaxDepth;

    if (depth < effMaxDepth) {
      setTile(tiles, endRoom.cx, endRoom.cy, 'stairs_down');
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
        const bp = findOpenSpotNear(tiles, endRoom.cx - 1, endRoom.cy, occupied);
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
      // Atmospheric room flavor (braziers, bones, puddles)
      if (rng.chance(0.45) && r.w >= 5 && r.h >= 5) {
        const deco: ZoneTileKind =
          site?.type === 'catacomb' ? 'bones' : rng.chance(0.5) ? 'rubble' : 'campfire';
        setTile(tiles, r.x + 1, r.y + 1, deco);
      }

      if (i === 1) {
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
      } else if (i % 2 === 0 && i < rooms.length - 1) {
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
      } else if (rng.chance(0.5)) {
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

      const guardId = `actor_guard_${zoneKey}_${i}`;
      if (!world.clearedZoneActorIds[guardId] && i < rooms.length) {
        const gp = findOpenSpotNear(tiles, r.cx + 1, r.cy, occupied);
        actors.push({
          id: guardId,
          kind: 'enemy',
          name: site?.type === 'abandoned_mine' ? '礦道劫掠怪' : '古墓守衛',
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
  // ==================== CASE B: TRUE PROCEDURAL CASTLE / CITADEL INTERIOR ====================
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

    // Asymmetric outer wall bounds & randomized plaza center!
    const wallL = archetype === 'moat' ? 4 : rng.int(2, 4);
    const wallR = ZONE_W - 1 - (archetype === 'moat' ? 4 : rng.int(2, 4));
    const wallT = archetype === 'moat' ? 3 : rng.int(2, 3);
    const wallB = ZONE_H - 1 - (archetype === 'moat' ? 3 : rng.int(2, 3));

    const plazaX = rng.int(wallL + 7, wallR - 7);
    const plazaY = rng.int(wallT + 5, wallB - 5);

    if (archetype === 'moat') {
      fillRect(tiles, wallL - 2, wallT - 2, wallR - wallL + 5, wallB - wallT + 5, 'water');
    } else if (archetype === 'spire_court') {
      // Ornamental outer gardens / braziers
      for (let i = 0; i < 18; i++) {
        setTile(tiles, rng.int(1, ZONE_W - 2), rng.int(1, ZONE_H - 2), rng.chance(0.6) ? 'tree' : 'rubble');
      }
    }

    // Courtyard interior ground
    fillRect(tiles, wallL, wallT, wallR - wallL + 1, wallB - wallT + 1, courtyardFloor);

    // Outer perimeter stone/chrome fortress walls
    for (let x = wallL; x <= wallR; x++) {
      setTile(tiles, x, wallT, primaryWall);
      setTile(tiles, x, wallB, primaryWall);
    }
    for (let y = wallT; y <= wallB; y++) {
      setTile(tiles, wallL, y, primaryWall);
      setTile(tiles, wallR, y, primaryWall);
    }

    // Optional corner guard bastions (3x3 turrets) on concentric / moat / spire archetypes
    if (rng.chance(0.75)) {
      for (const [cx, cy] of [
        [wallL, wallT],
        [wallR - 2, wallT],
        [wallL, wallB - 2],
        [wallR - 2, wallB - 2],
      ]) {
        fillRect(tiles, cx, cy, 3, 3, primaryWall);
        setTile(tiles, cx + 1, cy + 1, 'floor_stone');
      }
    }

    // Archetype-specific internal terrain (canal river or concentric inner curtain wall!)
    const forbidden = new Set<string>();
    if (archetype === 'canal') {
      const verticalCanal = rng.chance(0.6);
      if (verticalCanal) {
        const cx = plazaX + rng.pick([-3, 3]);
        for (let y = wallT + 1; y < wallB; y++) {
          setTile(tiles, cx, y, 'water');
          forbidden.add(`${cx},${y}`);
        }
        // Carve 2 stone bridges across the fortress canal!
        const b1 = rng.int(wallT + 2, plazaY - 1);
        const b2 = rng.int(plazaY + 1, wallB - 2);
        for (const by of [b1, plazaY, b2]) {
          setTile(tiles, cx, by, 'floor_road');
        }
      } else {
        const cy = plazaY + rng.pick([-2, 2]);
        for (let x = wallL + 1; x < wallR; x++) {
          setTile(tiles, x, cy, 'water');
          forbidden.add(`${x},${cy}`);
        }
        const b1 = rng.int(wallL + 3, plazaX - 2);
        const b2 = rng.int(plazaX + 2, wallR - 3);
        for (const bx of [b1, plazaX, b2]) {
          setTile(tiles, bx, cy, 'floor_road');
        }
      }
    } else if (archetype === 'concentric') {
      // Partial inner curtain wall ring framing the central plaza!
      const iL = Math.max(wallL + 3, plazaX - 5);
      const iR = Math.min(wallR - 3, plazaX + 5);
      const iT = Math.max(wallT + 2, plazaY - 3);
      const iB = Math.min(wallB - 2, plazaY + 3);
      for (let x = iL; x <= iR; x++) {
        if (Math.abs(x - plazaX) > 1) {
          setTile(tiles, x, iT, primaryWall);
          setTile(tiles, x, iB, primaryWall);
        }
      }
      for (let y = iT; y <= iB; y++) {
        if (Math.abs(y - plazaY) > 1) {
          setTile(tiles, iL, y, primaryWall);
          setTile(tiles, iR, y, primaryWall);
        }
      }
    }

    // Carve 4 Gateways & Drawbridge Roads aligned with plazaX / plazaY!
    for (let y = 0; y < ZONE_H; y++) {
      if (y <= wallT || y >= wallB) {
        setTile(tiles, plazaX, y, 'floor_road');
        setTile(tiles, Math.min(wallR - 1, plazaX + 1), y, 'floor_road');
      }
    }
    for (let x = 0; x < ZONE_W; x++) {
      if (x <= wallL || x >= wallR) {
        setTile(tiles, x, plazaY, 'floor_road');
      }
    }
    // Central courtyard cobblestone plaza + campfire
    fillRect(tiles, plazaX - 2, plazaY - 1, 5, 3, 'floor_road');
    setTile(tiles, plazaX, plazaY, 'campfire');
    for (let py = plazaY - 2; py <= plazaY + 2; py++) {
      for (let px = plazaX - 2; px <= plazaX + 2; px++) {
        forbidden.add(`${px},${py}`);
      }
    }
    // Keep gate entrances clear of rooms
    for (const [gx, gy] of [
      [plazaX, wallT + 1],
      [plazaX, wallB - 1],
      [wallL + 1, plazaY],
      [wallR - 1, plazaY],
    ]) {
      forbidden.add(`${gx},${gy}`);
    }

    // Procedurally place 6-8 unique non-overlapping rooms inside the fortress!
    const roomBounds = {
      minX: wallL + 1,
      maxX: wallR - 1,
      minY: wallT + 1,
      maxY: wallB - 1,
    };
    const placedRooms: PlacedRoom[] = [];
    const roomSpecs = rng.shuffle([
      { tag: 'throne', minW: 6, maxW: 8, minH: 4, maxH: 5, wall: primaryWall, floor: 'floor_stone' as ZoneTileKind },
      { tag: 'forge', minW: 5, maxW: 7, minH: 4, maxH: 5, wall: primaryWall, floor: 'floor_wood' as ZoneTileKind },
      { tag: 'inn', minW: 5, maxW: 7, minH: 4, maxH: 5, wall: secondaryWall, floor: 'floor_wood' as ZoneTileKind },
      { tag: 'market', minW: 5, maxW: 7, minH: 4, maxH: 5, wall: secondaryWall, floor: 'floor_wood' as ZoneTileKind },
      { tag: 'catacomb', minW: 5, maxW: 6, minH: 4, maxH: 5, wall: primaryWall, floor: 'floor_dungeon' as ZoneTileKind },
      { tag: 'archive', minW: 4, maxW: 6, minH: 4, maxH: 5, wall: primaryWall, floor: 'floor_stone' as ZoneTileKind },
      { tag: 'barracks', minW: 4, maxW: 6, minH: 4, maxH: 5, wall: secondaryWall, floor: 'floor_wood' as ZoneTileKind },
    ]);

    for (const spec of roomSpecs) {
      tryPlaceProceduralRoom(
        tiles,
        rng,
        placedRooms,
        roomBounds,
        { ...spec, ruined: hasWarScars && rng.chance(0.35) },
        plazaX,
        plazaY,
        forbidden,
      );
    }

    // Place core interactive props INSIDE the randomly generated rooms (with safe courtyard fallback if cramped)
    const getRoomCenter = (tag: string): { x: number; y: number } => {
      const rm = placedRooms.find((r) => r.tag === tag);
      if (rm) return { x: rm.cx, y: rm.cy };
      return findOpenSpotNear(tiles, rng.int(wallL + 3, wallR - 3), rng.int(wallT + 2, wallB - 2), occupied);
    };

    const forgePt = getRoomCenter('forge');
    props.push({ id: `forge_${site.id}`, kind: 'forge', x: forgePt.x, y: forgePt.y, label: '主城鍛爐（鑄造世代傳家寶）', used: false });
    occupied.add(`${forgePt.x},${forgePt.y}`);
    mustReachTargets.push({ x: forgePt.x, y: forgePt.y });

    const innPt = getRoomCenter('inn');
    props.push({ id: `inn_${site.id}`, kind: 'inn_bed', x: innPt.x, y: innPt.y, label: '旅店床鋪（投宿療傷）', used: false });
    occupied.add(`${innPt.x},${innPt.y}`);
    mustReachTargets.push({ x: innPt.x, y: innPt.y });

    const mktPt = getRoomCenter('market');
    props.push({ id: `market_${site.id}`, kind: 'market_stall', x: mktPt.x, y: mktPt.y, label: '城堡市集商攤（交易物資）', used: false });
    occupied.add(`${mktPt.x},${mktPt.y}`);
    mustReachTargets.push({ x: mktPt.x, y: mktPt.y });

    const bountyPt = findOpenSpotNear(tiles, plazaX + 2, plazaY, occupied);
    props.push({ id: `bounty_${site.id}`, kind: 'bounty_board', x: bountyPt.x, y: bountyPt.y, label: '王城懸賞公告欄', used: false });
    mustReachTargets.push({ x: bountyPt.x, y: bountyPt.y });

    const catPt = getRoomCenter('catacomb');
    setTile(tiles, catPt.x, catPt.y, 'stairs_down');
    occupied.add(`${catPt.x},${catPt.y}`);
    mustReachTargets.push({ x: catPt.x, y: catPt.y, exact: true });

    // Bonus procedural archive lore tablet or barracks chest!
    const archRm = placedRooms.find((r) => r.tag === 'archive');
    if (archRm) {
      const pid = `prop_cit_arch_${site.id}`;
      props.push({
        id: pid,
        kind: 'lore_tablet',
        x: archRm.cx,
        y: archRm.cy,
        label: '王城檔案石碑（遠古史料）',
        used: Boolean(world.usedZonePropIds[pid]),
      });
      occupied.add(`${archRm.cx},${archRm.cy}`);
    }
    const barRm = placedRooms.find((r) => r.tag === 'barracks');
    if (barRm && rng.chance(0.65)) {
      const pid = `prop_cit_chest_${site.id}`;
      props.push({
        id: pid,
        kind: 'chest',
        x: barRm.cx,
        y: barRm.cy,
        label: '衛隊補給箱',
        used: Boolean(world.usedZonePropIds[pid]),
      });
      occupied.add(`${barRm.cx},${barRm.cy}`);
    }

    // Courtyard flavor decorations (trees, pillars, braziers)
    for (let i = 0; i < 8; i++) {
      const dx = rng.int(wallL + 2, wallR - 2);
      const dy = rng.int(wallT + 2, wallB - 2);
      if (getTile(tiles, dx, dy) === courtyardFloor && !occupied.has(`${dx},${dy}`) && !forbidden.has(`${dx},${dy}`)) {
        setTile(tiles, dx, dy, ownerRace === 'lizardfolk' ? 'water' : ownerRace === 'ashborn' ? 'campfire' : 'tree');
      }
    }

    const spawnSpot = findOpenSpotNear(tiles, plazaX, plazaY + 1, occupied);
    playerX = spawnSpot.x;
    playerY = spawnSpot.y;

    // Place all Persistent Named Castle NPCs inside their randomized rooms / plaza!
    const npcs = getSiteNpcs(world, site);
    const roomSpots = [
      placedRooms.find((r) => r.tag === 'throne'),
      placedRooms.find((r) => r.tag === 'forge'),
      placedRooms.find((r) => r.tag === 'inn'),
      placedRooms.find((r) => r.tag === 'market'),
    ];
    npcs.forEach((npc, i) => {
      if (!npc.alive) return;
      const rm = roomSpots[i];
      const spot = findOpenSpotNear(
        tiles,
        rm ? rm.cx : plazaX + rng.int(-2, 2),
        rm ? rm.cy : plazaY + rng.int(-2, 2),
        occupied,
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
        wanderRadius: 4,
        alive: true,
      });
    });

    if (hasWarScars) {
      scatterWarScars(tiles, props, rng, underSiege ? 1.4 : 0.85, zoneKey, world.usedZonePropIds);
    }
  }
  // ==================== CASE C: TRUE PROCEDURAL TOWN / VILLAGE / OUTPOST ====================
  else if (site && SITE_TYPE_LABELS[site.type].category === 'settlement') {
    const settleArchetype = rng.pick(
      site.type === 'outpost'
        ? (['palisade', 'glade', 'crossroads'] as const)
        : (['crossroads', 'riverside', 'palisade', 'glade'] as const),
    );
    styleTag =
      settleArchetype === 'crossroads'
        ? '十字商道聚落'
        : settleArchetype === 'riverside'
          ? '河畔橋鎮'
          : settleArchetype === 'palisade'
            ? '圍柵邊境聚落'
            : '林間環營聚落';

    const plazaX = rng.int(10, ZONE_W - 11);
    const plazaY = rng.int(7, ZONE_H - 8);
    const forbidden = new Set<string>();

    // Organic terrain & roads by settlement archetype
    if (settleArchetype === 'crossroads') {
      fillRect(tiles, 0, plazaY, ZONE_W, 2, 'floor_road');
      fillRect(tiles, plazaX, 0, 2, ZONE_H, 'floor_road');
      for (let x = 0; x < ZONE_W; x++) {
        forbidden.add(`${x},${plazaY}`);
        forbidden.add(`${x},${plazaY + 1}`);
      }
      for (let y = 0; y < ZONE_H; y++) {
        forbidden.add(`${plazaX},${y}`);
        forbidden.add(`${plazaX + 1},${y}`);
      }
    } else if (settleArchetype === 'riverside') {
      const verticalRiver = rng.chance(0.55);
      if (verticalRiver) {
        let rx = rng.int(9, ZONE_W - 10);
        for (let y = 0; y < ZONE_H; y++) {
          if (y % 4 === 0 && rng.chance(0.5)) rx = Math.max(6, Math.min(ZONE_W - 7, rx + rng.pick([-1, 1])));
          setTile(tiles, rx, y, 'water');
          setTile(tiles, rx + 1, y, 'water');
          forbidden.add(`${rx},${y}`);
          forbidden.add(`${rx + 1},${y}`);
        }
        // Carve 2 bridges + east-west main road across the river!
        fillRect(tiles, 0, plazaY, ZONE_W, 1, 'floor_road');
        fillRect(tiles, 0, Math.min(ZONE_H - 3, plazaY + 5), ZONE_W, 1, 'floor_road');
      } else {
        let ry = rng.int(6, ZONE_H - 7);
        for (let x = 0; x < ZONE_W; x++) {
          if (x % 5 === 0 && rng.chance(0.5)) ry = Math.max(5, Math.min(ZONE_H - 6, ry + rng.pick([-1, 1])));
          setTile(tiles, x, ry, 'water');
          setTile(tiles, x, ry + 1, 'water');
          forbidden.add(`${x},${ry}`);
          forbidden.add(`${x},${ry + 1}`);
        }
        fillRect(tiles, plazaX, 0, 2, ZONE_H, 'floor_road');
      }
    } else if (settleArchetype === 'palisade') {
      const pWall: ZoneTileKind = site.type === 'town' ? 'wall_stone' : 'wall_wood';
      const pL = rng.int(3, 5);
      const pR = ZONE_W - 1 - rng.int(3, 5);
      const pT = rng.int(2, 4);
      const pB = ZONE_H - 1 - rng.int(2, 4);
      fillRect(tiles, pL, pT, pR - pL + 1, pB - pT + 1, 'floor_stone');
      for (let x = pL; x <= pR; x++) {
        setTile(tiles, x, pT, pWall);
        setTile(tiles, x, pB, pWall);
      }
      for (let y = pT; y <= pB; y++) {
        setTile(tiles, pL, y, pWall);
        setTile(tiles, pR, y, pWall);
      }
      // Open N/S/E/W gates
      fillRect(tiles, plazaX, 0, 2, ZONE_H, 'floor_road');
      fillRect(tiles, 0, plazaY, ZONE_W, 1, 'floor_road');
    } else {
      // Forest glade / rocky outpost ring
      for (let y = 1; y < ZONE_H - 1; y++) {
        for (let x = 1; x < ZONE_W - 1; x++) {
          const dist = Math.hypot((x - plazaX) / 1.35, y - plazaY);
          if (dist > 8.2 && rng.chance(0.55)) {
            setTile(tiles, x, y, tile.biome === 'highland_crags' ? 'wall_stone' : 'tree');
          }
        }
      }
      fillRect(tiles, plazaX, plazaY, 2, ZONE_H - plazaY, 'floor_road');
    }

    // Central plaza stone square + campfire
    fillRect(tiles, plazaX - 2, plazaY - 1, 5, 4, 'floor_stone');
    setTile(tiles, plazaX, plazaY, 'campfire');
    for (let py = plazaY - 2; py <= plazaY + 2; py++) {
      for (let px = plazaX - 2; px <= plazaX + 2; px++) {
        forbidden.add(`${px},${py}`);
      }
    }

    // Scatter organic trees outside streets
    for (let i = 0; i < 24; i++) {
      const tx = rng.int(1, ZONE_W - 2);
      const ty = rng.int(1, ZONE_H - 2);
      if (getTile(tiles, tx, ty) === baseFloor && !forbidden.has(`${tx},${ty}`)) {
        setTile(tiles, tx, ty, 'tree');
      }
    }

    const wallMat: ZoneTileKind = site.type === 'town' ? (rng.chance(0.6) ? 'wall_stone' : 'wall_wood') : 'wall_wood';
    const bBounds =
      settleArchetype === 'palisade'
        ? { minX: 6, maxX: ZONE_W - 7, minY: 5, maxY: ZONE_H - 6 }
        : { minX: 2, maxX: ZONE_W - 3, minY: 2, maxY: ZONE_H - 3 };

    const extraHouses = site.type === 'town' ? rng.int(3, 5) : site.type === 'village' ? rng.int(2, 3) : 1;
    const settleSpecs = [
      { tag: 'inn', minW: 5, maxW: 8, minH: 4, maxH: 6, wall: wallMat, floor: 'floor_wood' as ZoneTileKind },
      { tag: 'market', minW: 5, maxW: 8, minH: 4, maxH: 6, wall: wallMat, floor: 'floor_wood' as ZoneTileKind },
      ...Array.from({ length: extraHouses }, (_, idx) => ({
        tag: `house_${idx}`,
        minW: 4,
        maxW: 7,
        minH: 4,
        maxH: 5,
        wall: rng.chance(0.35) ? 'wall_stone' as ZoneTileKind : 'wall_wood' as ZoneTileKind,
        floor: 'floor_wood' as ZoneTileKind,
      })),
    ];

    const placedRooms: PlacedRoom[] = [];
    for (const spec of rng.shuffle(settleSpecs)) {
      tryPlaceProceduralRoom(
        tiles,
        rng,
        placedRooms,
        bBounds,
        { ...spec, ruined: hasWarScars && rng.chance(0.4) },
        plazaX,
        plazaY,
        forbidden,
      );
    }

    const getSpot = (tag: string) => {
      const rm = placedRooms.find((r) => r.tag === tag);
      if (rm) return { x: rm.cx, y: rm.cy };
      return findOpenSpotNear(tiles, plazaX + rng.int(-5, 5), plazaY + rng.int(-4, 4), occupied);
    };

    const innPt = getSpot('inn');
    props.push({ id: `inn_${site.id}`, kind: 'inn_bed', x: innPt.x, y: innPt.y, label: '旅店休整（療傷回血）', used: false });
    occupied.add(`${innPt.x},${innPt.y}`);
    mustReachTargets.push({ x: innPt.x, y: innPt.y });

    const mktPt = getSpot('market');
    props.push({ id: `market_${site.id}`, kind: 'market_stall', x: mktPt.x, y: mktPt.y, label: '市集貨攤（買賣與走私）', used: false });
    occupied.add(`${mktPt.x},${mktPt.y}`);
    mustReachTargets.push({ x: mktPt.x, y: mktPt.y });

    const bountyPt = findOpenSpotNear(tiles, plazaX + 2, plazaY, occupied);
    props.push({ id: `bounty_${site.id}`, kind: 'bounty_board', x: bountyPt.x, y: bountyPt.y, label: '城鎮懸賞板', used: false });
    mustReachTargets.push({ x: bountyPt.x, y: bountyPt.y });

    // Occasional procedural town lore tablet or secret cellar!
    const bonusHouse = placedRooms.find((r) => r.tag === 'house_0');
    if (bonusHouse && rng.chance(0.55)) {
      const pid = `prop_town_extra_${site.id}`;
      props.push({
        id: pid,
        kind: rng.chance(0.5) ? 'lore_tablet' : 'chest',
        x: bonusHouse.cx,
        y: bonusHouse.cy,
        label: rng.chance(0.5) ? '聚落古老記事碑' : '民宅儲物箱',
        used: Boolean(world.usedZonePropIds[pid]),
      });
      occupied.add(`${bonusHouse.cx},${bonusHouse.cy}`);
    }

    const spawnSpot = findOpenSpotNear(tiles, plazaX, plazaY + 1, occupied);
    playerX = spawnSpot.x;
    playerY = spawnSpot.y;

    const npcs = getSiteNpcs(world, site);
    npcs.forEach((npc, i) => {
      if (!npc.alive) return;
      const rm = placedRooms[i % Math.max(1, placedRooms.length)];
      const spot = findOpenSpotNear(
        tiles,
        rm ? rm.cx : plazaX + rng.int(-3, 3),
        rm ? rm.cy : plazaY + rng.int(-2, 2),
        occupied,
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
        wanderRadius: 4,
        alive: true,
      });
    });

    if (hasWarScars) {
      scatterWarScars(tiles, props, rng, underSiege ? 1.5 : 0.9, zoneKey, world.usedZonePropIds);
    }
  }
  // ==================== CASE D: PROCEDURAL SURFACE DUNGEON ENTRANCE / RUINED KEEP ====================
  else if (site && SITE_TYPE_LABELS[site.type].category === 'dungeon') {
    for (let i = 0; i < 36; i++) {
      setTile(tiles, rng.int(1, ZONE_W - 2), rng.int(1, ZONE_H - 2), rng.pick(['rubble', 'tree', 'bones']));
    }
    const wallMat: ZoneTileKind =
      site.type === 'arcane_spire' ? 'wall_chrome' : site.type === 'ruined_keep' ? 'wall_ruined' : 'wall_stone';
    const rw = rng.int(9, 15);
    const rh = rng.int(6, 10);
    const rx = rng.int(4, ZONE_W - rw - 4);
    const ry = rng.int(3, ZONE_H - rh - 5);
    const doorSide = rng.pick(['s', 'e', 'w'] as const);
    const door = buildBuilding(tiles, rx, ry, rw, rh, wallMat, 'floor_dungeon', doorSide, site.type === 'ruined_keep' || rng.chance(0.45), rng);

    const sx = rx + rng.int(2, rw - 3);
    const sy = ry + rng.int(2, rh - 3);
    setTile(tiles, sx, sy, 'stairs_down');
    mustReachTargets.push({ x: sx, y: sy, exact: true });

    // Optional ruined satellite tower next to dungeon entrance
    if (rng.chance(0.6)) {
      const sideX = rx > 10 ? 2 : ZONE_W - 8;
      buildBuilding(tiles, sideX, rng.int(3, ZONE_H - 8), 5, 5, wallMat, 'floor_stone', rx > 10 ? 'e' : 'w', true, rng);
    }

    setTile(tiles, Math.max(1, door.outX - 1), Math.max(1, door.outY), 'campfire');

    if (site.type === 'ruined_keep' || hasWarScars) {
      scatterWarScars(tiles, props, rng, 1.5, zoneKey, world.usedZonePropIds);
    }

    const guardId = `actor_surface_${zoneKey}`;
    if (!world.clearedZoneActorIds[guardId]) {
      const gp = findOpenSpotNear(tiles, rx + Math.floor(rw / 2), ry + Math.floor(rh / 2), occupied);
      actors.push({
        id: guardId,
        kind: 'enemy',
        name: `${site.name}外圍哨衛`,
        x: gp.x,
        y: gp.y,
        enemyCategory: 'dungeon',
        enemyTier: 2,
        homeX: gp.x,
        homeY: gp.y,
        wanderRadius: 3,
        alive: true,
      });
    }
    const sp = findOpenSpotNear(tiles, door.outX, Math.min(ZONE_H - 2, door.outY + 2), occupied);
    playerX = sp.x;
    playerY = sp.y;
  }
  // ==================== CASE E: PROCEDURAL LANDMARKS (SHRINE / TOMB / TITAN LAIR / BATTLEFIELD / CORRUPTED) ====================
  else if (site) {
    if (site.type === 'shrine') {
      const rw = rng.int(8, 13);
      const rh = rng.int(7, 10);
      const rx = rng.int(5, ZONE_W - rw - 5);
      const ry = rng.int(3, ZONE_H - rh - 5);
      const door = buildBuilding(tiles, rx, ry, rw, rh, rng.chance(0.4) ? 'wall_chrome' : 'wall_stone', 'floor_stone', rng.pick(['s', 'e', 'w']), false, rng);
      const ax = rx + Math.floor(rw / 2);
      const ay = ry + Math.floor(rh / 2);
      props.push({
        id: `shrine_${site.id}`,
        kind: 'shrine_altar',
        x: ax,
        y: ay,
        label: site.name,
        used: false,
        deityId: site.deityId,
      });
      mustReachTargets.push({ x: ax, y: ay });
      const sp = findOpenSpotNear(tiles, door.outX, Math.min(ZONE_H - 2, door.outY + 2), occupied);
      playerX = sp.x;
      playerY = sp.y;
    } else if (site.type === 'ancestor_tomb') {
      const rw = rng.int(9, 13);
      const rh = rng.int(7, 10);
      const rx = rng.int(5, ZONE_W - rw - 5);
      const ry = rng.int(3, ZONE_H - rh - 5);
      const door = buildBuilding(tiles, rx, ry, rw, rh, 'wall_stone', 'floor_dungeon', 's');
      const ax = rx + Math.floor(rw / 2);
      const ay = ry + Math.floor(rh / 2);
      setTile(tiles, rx + 2, ay, 'campfire');
      setTile(tiles, rx + rw - 3, ay, 'campfire');
      props.push({
        id: `sarc_${site.id}`,
        kind: 'sarcophagus',
        x: ax,
        y: ay,
        label: `${site.name}・先祖石棺`,
        used: Boolean(siteState?.artifactLooted),
        ancestorHeroId: site.heroId,
      });
      mustReachTargets.push({ x: ax, y: ay });
      playerX = door.outX;
      playerY = Math.min(ZONE_H - 2, door.outY + 2);
    } else if (site.type === 'hero_monument') {
      const cx = rng.int(10, ZONE_W - 11);
      const cy = rng.int(6, ZONE_H - 8);
      fillRect(tiles, cx - 4, cy - 3, 9, 7, 'floor_stone');
      props.push({
        id: `mon_${site.id}`,
        kind: 'monument_pillar',
        x: cx,
        y: cy,
        label: site.name,
        used: false,
      });
      mustReachTargets.push({ x: cx, y: cy });
      playerX = cx;
      playerY = Math.min(ZONE_H - 2, cy + 5);
    } else if (site.type === 'titan_lair') {
      fillRect(tiles, 0, 0, ZONE_W, ZONE_H, 'floor_ash');
      for (let i = 0; i < 48; i++) {
        setTile(tiles, rng.int(1, ZONE_W - 2), rng.int(1, ZONE_H - 2), rng.pick(['bones', 'crater', 'wall_ruined', 'rubble']));
      }
      const cx = rng.int(10, ZONE_W - 11);
      const cy = rng.int(6, ZONE_H - 8);
      fillRect(tiles, cx - 5, cy - 3, 11, 7, 'floor_ash');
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
      playerY = ZONE_H - 3;
    } else if (site.type === 'corrupted_citadel') {
      fillRect(tiles, 0, 0, ZONE_W, ZONE_H, 'floor_rift');
      const rw = rng.int(11, 16);
      const rh = rng.int(8, 11);
      const rx = rng.int(4, ZONE_W - rw - 4);
      const ry = rng.int(3, ZONE_H - rh - 5);
      const door = buildBuilding(tiles, rx, ry, rw, rh, 'wall_chrome', 'floor_rift', 's', true, rng);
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
      playerY = Math.min(ZONE_H - 2, door.outY + 2);
    } else {
      fillRect(tiles, 0, 0, ZONE_W, ZONE_H, 'floor_ash');
      scatterWarScars(tiles, props, rng, 2.2, zoneKey, world.usedZonePropIds);
      const scavId = `actor_bf_${zoneKey}`;
      if (!world.clearedZoneActorIds[scavId]) {
        actors.push({
          id: scavId,
          kind: 'enemy',
          name: '古戰場啃骨魔獸',
          x: Math.floor(ZONE_W / 2),
          y: Math.floor(ZONE_H / 2),
          enemyCategory: 'biome',
          enemyTier: 2,
          homeX: Math.floor(ZONE_W / 2),
          homeY: Math.floor(ZONE_H / 2),
          wanderRadius: 4,
          alive: true,
        });
      }
      playerX = Math.floor(ZONE_W / 2);
      playerY = ZONE_H - 3;
    }
  }
  // ==================== CASE F: WALKABLE WILDERNESS / ACTIVE WAR FRONT ====================
  else {
    if (tile.isRoad) {
      fillRect(tiles, 0, 9, ZONE_W, 2, 'floor_road');
      fillRect(tiles, 13, 0, 2, ZONE_H, 'floor_road');
    }
    // Natural biome scatter (trees, water pools, crags, ruins)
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

    for (let i = 0; i < 34; i++) {
      const tx = rng.int(1, ZONE_W - 2);
      const ty = rng.int(1, ZONE_H - 2);
      if (Math.abs(tx - 14) <= 2 && Math.abs(ty - 9) <= 2) continue;
      if (getTile(tiles, tx, ty) === baseFloor) {
        setTile(tiles, tx, ty, obstacle);
      }
    }

    if (hasWarScars) {
      scatterWarScars(tiles, props, rng, 1.8, zoneKey, world.usedZonePropIds);
    }

    // Occasional wilderness ruin chest or lore tablet
    if (rng.chance(0.35)) {
      const pid = `prop_wild_${zoneKey}`;
      props.push({
        id: pid,
        kind: rng.chance(0.5) ? 'chest' : 'lore_tablet',
        x: rng.int(6, ZONE_W - 7),
        y: rng.int(4, ZONE_H - 5),
        label: '荒野遺落古箱／碑石',
        used: Boolean(world.usedZonePropIds[pid]),
      });
    }

    // 1-2 roaming biome monsters (bump -> Tactical Combat Screen!)
    const mobCount = tile.activeWar ? 2 : rng.int(1, 2);
    for (let i = 0; i < mobCount; i++) {
      const mid = `actor_wild_${zoneKey}_${i}`;
      if (world.clearedZoneActorIds[mid]) continue;
      const mp = findOpenSpotNear(tiles, rng.int(5, ZONE_W - 6), rng.int(3, ZONE_H - 5), occupied);
      actors.push({
        id: mid,
        kind: 'enemy',
        name: tile.activeWar ? '前線敵軍戰團先鋒' : '荒野巡遊魔物',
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

    // Active Threat boss if present on this tile!
    if (tile.activeThreat) {
      const tid = `actor_threat_${tile.activeThreat.id}`;
      if (!world.clearedZoneActorIds[tid]) {
        actors.push({
          id: tid,
          kind: 'enemy',
          name: tile.activeThreat.nemesisName,
          x: 14,
          y: 6,
          enemyCategory: 'nemesis',
          enemyTier: 3,
          threatId: tile.activeThreat.id,
          isBoss: true,
          homeX: 14,
          homeY: 6,
          wanderRadius: 3,
          alive: true,
        });
      }
    }

    playerX = Math.floor(ZONE_W / 2);
    playerY = Math.floor(ZONE_H / 2);
  }

  // If actively under siege on a settlement, spawn siege vanguard troops right outside the south/east gates!
  if (underSiege && depth === 0 && site && SITE_TYPE_LABELS[site.type].category === 'settlement') {
    const siegeId = `actor_siege_${site.id}_${world.year}`;
    if (!world.clearedZoneActorIds[siegeId]) {
      const sp = findOpenSpotNear(tiles, Math.floor(ZONE_W / 2), ZONE_H - 2, occupied);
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

  // Adjust player spawn point if walking in seamlessly from an adjacent outdoor zone!
  if (depth === 0 && entryFrom) {
    if (entryFrom === 'w') {
      playerX = 1;
      playerY = Math.floor(ZONE_H / 2);
    } else if (entryFrom === 'e') {
      playerX = ZONE_W - 2;
      playerY = Math.floor(ZONE_H / 2);
    } else if (entryFrom === 'n') {
      playerX = Math.floor(ZONE_W / 2);
      playerY = 1;
    } else if (entryFrom === 's') {
      playerX = Math.floor(ZONE_W / 2);
      playerY = ZONE_H - 2;
    }
    const safe = findOpenSpotNear(tiles, playerX, playerY, new Set());
    playerX = safe.x;
    playerY = safe.y;
  }

  // Ensure player tile is walkable & self-heal connectivity to EVERY core facility/stairs!
  if (isZoneTileSolid(getTile(tiles, playerX, playerY))) {
    setTile(tiles, playerX, playerY, baseFloor);
  }
  if (mustReachTargets.length > 0) {
    const propCoords = new Set(props.map((p) => `${p.x},${p.y}`));
    ensureTargetsReachable(
      tiles,
      playerX,
      playerY,
      mustReachTargets,
      depth >= 1 ? baseFloor : 'floor_road',
      propCoords,
    );
  }
  occupied.add(`${playerX},${playerY}`);

  // Spawn living following Companions right behind the player!
  const livingComps = world.hero.companions.filter((c) => c.alive && !c.deserted);
  livingComps.forEach((c) => {
    const cp = findOpenSpotNear(tiles, playerX, playerY + 1, occupied);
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
      ? `火把深潛中（${depth}/${maxDepth} 層）｜點目標自動尋路至身旁互動`
      : hasWarScars
        ? underSiege
          ? `【${styleTag || '圍城戰火中'}】城外遍布攻城敵軍與燃燒彈坑`
          : `【${styleTag ? `${styleTag}・` : ''}戰後遺跡】留有斷壁殘垣、焦土彈坑與軍資箱`
        : site
          ? `${SITE_TYPE_LABELS[site.type].name}${styleTag ? `【${styleTag}】` : ''}｜居民自由走動・點擊目標即自動尋路`
          : '走出邊界可無縫踏入相鄰荒野・按 [M] 切換大世界';

  const zone: LocalZoneState = {
    zoneKey,
    worldHex: { ...worldHex },
    title,
    subtitle,
    siteId: site?.id,
    siteType: site?.type,
    depth,
    maxDepth,
    width: ZONE_W,
    height: ZONE_H,
    tiles,
    explored: new Array(ZONE_W * ZONE_H).fill(false),
    playerX,
    playerY,
    props,
    actors,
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

/**
 * Advances 1 Caves-of-Qud local turn:
 * 1) Validates 4-way player move (door open, bump NPC, bump Enemy -> Combat Screen, bump Prop, edge transition)
 * 2) Syncs following Companions right behind the player
 * 3) Moves wandering Town/Castle NPCs & patrolling/pursuing Monsters!
 */
export function stepLocalZoneTurn(
  world: WorldState,
  dx: number,
  dy: number,
): LocalStepOutcome {
  const zone = world.localZone;
  if (!zone) return { moved: false };
  if (Math.abs(dx) + Math.abs(dy) !== 1) return { moved: false };

  const nx = zone.playerX + dx;
  const ny = zone.playerY + dy;

  // 1. Stepping off map edge outdoors -> Seamless adjacent world zone crossing!
  if (!inBounds(nx, ny, zone.width, zone.height)) {
    if (zone.depth === 0) {
      const dir: 'n' | 's' | 'e' | 'w' =
        nx < 0 ? 'w' : nx >= zone.width ? 'e' : ny < 0 ? 'n' : 's';
      return { moved: false, crossedEdge: dir };
    }
    return { moved: false };
  }

  // 2. Check actor collision (NPC or Enemy!)
  const hitActor = zone.actors.find((a) => a.alive && a.x === nx && a.y === ny);
  if (hitActor) {
    if (hitActor.kind === 'npc' && hitActor.npcId) {
      return { moved: false, bumpedNpcId: hitActor.npcId };
    }
    if (hitActor.kind === 'enemy') {
      return { moved: false, bumpedEnemy: hitActor };
    }
    // Swap places smoothly with our own Companion!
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

  // 3. Check interactive Prop collision (Chest, Forge, Market, Bounty, Inn, Tablet, Shrine, Sarcophagus!)
  const hitProp = zone.props.find((p) => p.x === nx && p.y === ny);
  if (hitProp && (!hitProp.used || ['forge', 'market_stall', 'bounty_board', 'inn_bed', 'shrine_altar', 'sarcophagus', 'monument_pillar'].includes(hitProp.kind))) {
    return { moved: false, bumpedProp: hitProp };
  }

  // 4. Check tile solidity / Door opening!
  const targetTile = getTile(zone.tiles, nx, ny);
  if (targetTile === 'door_closed') {
    setTile(zone.tiles, nx, ny, 'door_open');
    zone.turnCount += 1;
    zone.explored = computeZoneFov(zone, world.hero.consumables.torch);
    return { moved: false, openedDoor: true };
  }
  if (isZoneTileSolid(targetTile)) {
    return { moved: false };
  }

  // 5. Commit player step + Companion follow trail!
  const prevX = zone.playerX;
  const prevY = zone.playerY;
  zone.playerX = nx;
  zone.playerY = ny;
  zone.turnCount += 1;

  // Companions follow behind player's footsteps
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

  // 6. Wandering NPCs & Patrolling/Pursuing Monsters tick!
  const rng = createRng(`${world.seed}::zturn::${zone.zoneKey}::${zone.turnCount}`);
  let ambushedByEnemy: ZoneActor | undefined;

  for (const actor of zone.actors) {
    if (!actor.alive || actor.kind === 'companion') continue;

    if (actor.kind === 'npc') {
      // Friendly NPCs gently stroll around inside their castle room / village streets (45% chance per turn)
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
        if (!inBounds(ax, ay, zone.width, zone.height)) continue;
        if (Math.abs(ax - actor.homeX) + Math.abs(ay - actor.homeY) > actor.wanderRadius) continue;
        const tk = getTile(zone.tiles, ax, ay);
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
        // Pursue player orthogonally!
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
          if (!inBounds(ax, ay, zone.width, zone.height)) continue;
          if (isZoneTileSolid(getTile(zone.tiles, ax, ay))) continue;
          if (zone.actors.some((o) => o.alive && o.id !== actor.id && o.x === ax && o.y === ay)) continue;
          actor.x = ax;
          actor.y = ay;
          break;
        }
      } else if (rng.chance(0.35)) {
        // Random patrol
        const [ox, oy] = rng.pick([
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]);
        const ax = actor.x + ox;
        const ay = actor.y + oy;
        if (
          inBounds(ax, ay, zone.width, zone.height) &&
          !isZoneTileSolid(getTile(zone.tiles, ax, ay)) &&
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

  const landed = getTile(zone.tiles, zone.playerX, zone.playerY);
  return {
    moved: true,
    bumpedEnemy: ambushedByEnemy,
    steppedStairs: landed === 'stairs_down' ? 'down' : landed === 'stairs_up' ? 'up' : undefined,
  };
}

// ==================== MOBILE & DESKTOP TAP-TO-WALK BFS + NEARBY INTERACTABLES ====================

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
      return '休整';
    case 'chest':
    case 'war_cache':
      return '搜刮';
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

/**
 * Returns all interactive targets the player is currently standing on (stairs)
 * or standing directly next to (4-way orthogonal distance === 1): NPCs, Props, Enemies.
 */
export function getAdjacentInteractables(zone: LocalZoneState): NearbyInteractable[] {
  const results: NearbyInteractable[] = [];
  const standing = getTile(zone.tiles, zone.playerX, zone.playerY);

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
    if (!inBounds(nx, ny, zone.width, zone.height)) continue;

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
          actionText: '進入戰鬥',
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

/**
 * Pure 4-way BFS pathfinder for tap-to-walk on mobile & desktop:
 * - Tapping an NPC, Prop, or Enemy plots the shortest 4-way path RIGHT NEXT TO that target (dist === 1),
 *   automatically routing around walls and through closed doors!
 * - Tapping floor or stairs plots the shortest 4-way path directly onto that tile.
 * - Fat-finger tolerance: tapping a solid wall snaps to an adjacent NPC/prop/enemy or nearest reachable floor tile.
 */
export function findLocalZonePath(
  zone: LocalZoneState,
  rawTargetX: number,
  rawTargetY: number,
): LocalPathPlan | null {
  if (!inBounds(rawTargetX, rawTargetY, zone.width, zone.height)) return null;

  let targetX = rawTargetX;
  let targetY = rawTargetY;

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
  const rawTile = getTile(zone.tiles, targetX, targetY);

  // Fat-finger tolerance: if user tapped a solid wall/campfire right next to an NPC or facility, snap to it!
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
      if (!inBounds(cx, cy, zone.width, zone.height)) continue;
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
    // Tapped a solid wall with no nearby entity -> walk to closest reachable adjacent floor tile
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

  // Build blocked tile lookup (props & enemies always block; friendly NPCs avoided first with fallback if one blocks a 1-tile doorway)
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
    const w = zone.width;
    const h = zone.height;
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

  const w = zone.width;
  const indices = runBfs(true) ?? runBfs(false);
  if (!indices) return null;

  const steps = indices.map((idx) => ({ x: idx % w, y: Math.floor(idx / w) }));

  return {
    steps,
    alreadyAdjacent: false,
    targetKind,
    targetX,
    targetY,
    targetId: entity?.id,
    targetLabel: entity?.label,
  };
}
