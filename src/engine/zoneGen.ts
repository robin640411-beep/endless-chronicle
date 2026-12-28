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

export const ZONE_W = 28;
export const ZONE_H = 18;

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
) {
  fillRect(tiles, x, y, w, h, floor);
  for (let xx = x; xx < x + w; xx++) {
    setTile(tiles, xx, y, ruined && rng?.chance(0.4) ? 'wall_ruined' : wall);
    setTile(tiles, xx, y + h - 1, ruined && rng?.chance(0.4) ? 'wall_ruined' : wall);
  }
  for (let yy = y; yy < y + h; yy++) {
    setTile(tiles, x, yy, ruined && rng?.chance(0.4) ? 'wall_ruined' : wall);
    setTile(tiles, x + w - 1, yy, ruined && rng?.chance(0.4) ? 'wall_ruined' : wall);
  }

  const dx = doorSide === 'w' ? x : doorSide === 'e' ? x + w - 1 : x + Math.floor(w / 2);
  const dy = doorSide === 'n' ? y : doorSide === 's' ? y + h - 1 : y + Math.floor(h / 2);
  setTile(tiles, dx, dy, ruined ? 'rubble' : 'door_closed');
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
        if (!isZoneTileSolid(getTile(tiles, x, y)) && !occupied.has(k)) {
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
    for (let attempt = 0; attempt < 36 && rooms.length < 7; attempt++) {
      const rw = rng.int(4, 7);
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
          // Carve orthogonal corridor between previous room & this room
          let cx = prev.cx;
          let cy = prev.cy;
          while (cx !== room.cx) {
            setTile(tiles, cx, cy, baseFloor);
            cx += room.cx > cx ? 1 : -1;
          }
          while (cy !== room.cy) {
            setTile(tiles, cx, cy, baseFloor);
            cy += room.cy > cy ? 1 : -1;
          }
          setTile(tiles, cx, cy, baseFloor);
        }
        rooms.push(room);
      }
    }

    // Fallback central room if needed
    if (rooms.length === 0) {
      fillRect(tiles, 4, 4, 20, 10, baseFloor);
      rooms.push({ x: 4, y: 4, w: 20, h: 10, cx: 14, cy: 9 });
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
    } else {
      // Deepest Boss Vault: Artifact / Treasure Chest + Boss Guardian!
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

    // Populate middle rooms with Lore Tablets, Chests, Traps, and Patrolling Dungeon Monsters!
    for (let i = 1; i < rooms.length; i++) {
      const r = rooms[i];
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
      } else if (rng.chance(0.55)) {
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
  // ==================== CASE B: WALKABLE CITADEL / CASTLE INTERIOR ====================
  else if (site?.type === 'citadel') {
    // Moat ring around fortress with 4 drawbridge roads!
    fillRect(tiles, 2, 1, ZONE_W - 4, ZONE_H - 2, 'water');
    fillRect(tiles, 4, 3, ZONE_W - 8, ZONE_H - 6, 'floor_stone');

    // Outer thick castle stone walls
    for (let x = 4; x < ZONE_W - 4; x++) {
      setTile(tiles, x, 3, 'wall_stone');
      setTile(tiles, x, ZONE_H - 4, 'wall_stone');
    }
    for (let y = 3; y < ZONE_H - 3; y++) {
      setTile(tiles, 4, y, 'wall_stone');
      setTile(tiles, ZONE_W - 5, y, 'wall_stone');
    }

    // 4 Drawbridge Roads & Open Castle Gates (N, S, W, E)
    for (let y = 0; y < ZONE_H; y++) {
      if (y <= 3 || y >= ZONE_H - 4) {
        setTile(tiles, 13, y, 'floor_road');
        setTile(tiles, 14, y, 'floor_road');
      }
    }
    for (let x = 0; x < ZONE_W; x++) {
      if (x <= 4 || x >= ZONE_W - 5) {
        setTile(tiles, x, 9, 'floor_road');
      }
    }
    // Cross courtyard cobble roads
    fillRect(tiles, 13, 4, 2, ZONE_H - 8, 'floor_road');
    fillRect(tiles, 5, 9, ZONE_W - 10, 1, 'floor_road');
    setTile(tiles, 13, 9, 'campfire');

    // Interior Rooms inside Castle (all doors open directly onto the central courtyard roads!)
    // 1. Throne Hall (North)
    buildBuilding(tiles, 10, 4, 8, 4, 'wall_stone', 'floor_stone', 's');
    // 2. Royal Smithy & Heirloom Forge (West Wing, south door onto y=9 road)
    buildBuilding(tiles, 5, 4, 5, 5, 'wall_stone', 'floor_wood', 's');
    props.push({ id: `forge_${site.id}`, kind: 'forge', x: 6, y: 5, label: '主城鍛爐（鑄造世代傳家寶）', used: false });
    // 3. Castle Tavern & Barracks (East Wing, south door onto y=9 road)
    buildBuilding(tiles, 18, 4, 5, 5, 'wall_stone', 'floor_wood', 's');
    props.push({ id: `inn_${site.id}`, kind: 'inn_bed', x: 21, y: 5, label: '旅店床鋪（投宿療傷）', used: false });
    props.push({ id: `bounty_${site.id}`, kind: 'bounty_board', x: 16, y: 8, label: '王城懸賞公告欄', used: false });
    // 4. Courtyard Market Hall (South-West, north door onto y=9 road)
    buildBuilding(tiles, 5, 10, 6, 4, 'wall_wood', 'floor_wood', 'n');
    props.push({ id: `market_${site.id}`, kind: 'market_stall', x: 7, y: 12, label: '城堡市集商攤（交易物資）', used: false });
    // 5. Castle Catacomb Stairs (South-East Vault, north door onto y=9 road)
    buildBuilding(tiles, 17, 10, 6, 4, 'wall_stone', 'floor_dungeon', 'n');
    setTile(tiles, 21, 12, 'stairs_down');

    playerX = 14;
    playerY = 11;
    occupied.add(`${playerX},${playerY}`);
    props.forEach((p) => occupied.add(`${p.x},${p.y}`));

    // Place all Persistent Named Castle NPCs inside their rooms/courtyard so they wander!
    const npcs = getSiteNpcs(world, site);
    const homeSpots = [
      { x: 14, y: 5 }, // Lord in throne hall
      { x: 8, y: 6 },  // Smith in forge (clear of doorway at 7,8)
      { x: 12, y: 6 }, // Scholar in hall
      { x: 19, y: 6 }, // Innkeeper in tavern (clear of doorway at 20,8)
    ];
    npcs.forEach((npc, i) => {
      if (!npc.alive) return;
      const spot = findOpenSpotNear(tiles, homeSpots[i]?.x ?? 14, homeSpots[i]?.y ?? 10, occupied);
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
        wanderRadius: 3,
        alive: true,
      });
    });

    if (hasWarScars) {
      scatterWarScars(tiles, props, rng, underSiege ? 1.4 : 0.85, zoneKey, world.usedZonePropIds);
    }
  }
  // ==================== CASE C: WALKABLE TOWN / VILLAGE / OUTPOST ====================
  else if (site && SITE_TYPE_LABELS[site.type].category === 'settlement') {
    // Crossroads + Central Campfire Plaza
    fillRect(tiles, 0, 9, ZONE_W, 2, 'floor_road');
    fillRect(tiles, 13, 0, 2, ZONE_H, 'floor_road');
    fillRect(tiles, 11, 7, 6, 5, 'floor_stone');
    setTile(tiles, 13, 9, 'campfire');

    // Perimeter trees for organic Caves of Qud settlement vibe
    for (let i = 0; i < 24; i++) {
      const tx = rng.int(1, ZONE_W - 2);
      const ty = rng.int(1, ZONE_H - 2);
      if (getTile(tiles, tx, ty) === baseFloor && Math.abs(tx - 13) > 5) {
        setTile(tiles, tx, ty, 'tree');
      }
    }

    const wallMat: ZoneTileKind = site.type === 'town' ? 'wall_stone' : 'wall_wood';
    // Tavern & Inn (North-West)
    buildBuilding(tiles, 4, 2, 7, 5, wallMat, 'floor_wood', 's', hasWarScars && rng.chance(0.35), rng);
    props.push({ id: `inn_${site.id}`, kind: 'inn_bed', x: 6, y: 4, label: '旅店休整（療傷回血）', used: false });

    // Market House (North-East)
    buildBuilding(tiles, 17, 2, 7, 5, wallMat, 'floor_wood', 's');
    props.push({ id: `market_${site.id}`, kind: 'market_stall', x: 20, y: 4, label: '市集貨攤（買賣與走私）', used: false });

    // Bounty Board in Plaza
    props.push({ id: `bounty_${site.id}`, kind: 'bounty_board', x: 15, y: 8, label: '城鎮懸賞板', used: false });

    // Extra villager houses (South-West & South-East)
    if (site.type !== 'outpost') {
      buildBuilding(tiles, 5, 12, 6, 4, 'wall_wood', 'floor_wood', 'n', hasWarScars, rng);
      buildBuilding(tiles, 17, 12, 6, 4, 'wall_wood', 'floor_wood', 'n');
    }

    playerX = 14;
    playerY = 11;
    occupied.add(`${playerX},${playerY}`);
    props.forEach((p) => occupied.add(`${p.x},${p.y}`));

    const npcs = getSiteNpcs(world, site);
    const homeSpots = [
      { x: 8, y: 5 },
      { x: 19, y: 5 },
      { x: 12, y: 10 },
      { x: 18, y: 13 },
    ];
    npcs.forEach((npc, i) => {
      if (!npc.alive) return;
      const spot = findOpenSpotNear(tiles, homeSpots[i]?.x ?? 12, homeSpots[i]?.y ?? 9, occupied);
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
  // ==================== CASE D: SURFACE DUNGEON ENTRANCE / RUINED KEEP ====================
  else if (site && SITE_TYPE_LABELS[site.type].category === 'dungeon') {
    // Outdoor ruined entrance courtyard + visible archway building + stairs_down into Floor 1!
    for (let i = 0; i < 28; i++) {
      setTile(tiles, rng.int(1, ZONE_W - 2), rng.int(1, ZONE_H - 2), rng.chance(0.5) ? 'rubble' : 'tree');
    }
    const wallMat: ZoneTileKind =
      site.type === 'arcane_spire' ? 'wall_chrome' : site.type === 'ruined_keep' ? 'wall_ruined' : 'wall_stone';
    buildBuilding(tiles, 8, 4, 12, 8, wallMat, 'floor_dungeon', 's', site.type === 'ruined_keep', rng);
    setTile(tiles, 14, 7, 'stairs_down');
    fillRect(tiles, 13, 12, 2, 6, 'floor_road');
    setTile(tiles, 12, 11, 'campfire');

    if (site.type === 'ruined_keep' || hasWarScars) {
      scatterWarScars(tiles, props, rng, 1.5, zoneKey, world.usedZonePropIds);
    }

    const guardId = `actor_surface_${zoneKey}`;
    if (!world.clearedZoneActorIds[guardId]) {
      actors.push({
        id: guardId,
        kind: 'enemy',
        name: `${site.name}外圍哨衛`,
        x: 14,
        y: 9,
        enemyCategory: 'dungeon',
        enemyTier: 2,
        homeX: 14,
        homeY: 9,
        wanderRadius: 3,
        alive: true,
      });
    }
    playerX = 14;
    playerY = 15;
  }
  // ==================== CASE E: LANDMARKS (SHRINE / ANCESTOR TOMB / TITAN LAIR / BATTLEFIELD / CORRUPTED) ====================
  else if (site) {
    if (site.type === 'shrine') {
      buildBuilding(tiles, 9, 4, 10, 9, 'wall_stone', 'floor_stone', 's');
      props.push({
        id: `shrine_${site.id}`,
        kind: 'shrine_altar',
        x: 14,
        y: 7,
        label: site.name,
        used: false,
        deityId: site.deityId,
      });
    } else if (site.type === 'ancestor_tomb') {
      buildBuilding(tiles, 9, 4, 10, 9, 'wall_stone', 'floor_dungeon', 's');
      setTile(tiles, 11, 7, 'campfire');
      setTile(tiles, 17, 7, 'campfire');
      props.push({
        id: `sarc_${site.id}`,
        kind: 'sarcophagus',
        x: 14,
        y: 7,
        label: `${site.name}・先祖石棺`,
        used: Boolean(siteState?.artifactLooted),
        ancestorHeroId: site.heroId,
      });
    } else if (site.type === 'hero_monument') {
      fillRect(tiles, 10, 5, 8, 8, 'floor_stone');
      props.push({
        id: `mon_${site.id}`,
        kind: 'monument_pillar',
        x: 14,
        y: 8,
        label: site.name,
        used: false,
      });
    } else if (site.type === 'titan_lair') {
      fillRect(tiles, 0, 0, ZONE_W, ZONE_H, 'floor_ash');
      for (let i = 0; i < 38; i++) {
        setTile(tiles, rng.int(1, ZONE_W - 2), rng.int(1, ZONE_H - 2), rng.pick(['bones', 'crater', 'wall_ruined', 'rubble']));
      }
      fillRect(tiles, 8, 4, 12, 9, 'floor_ash');
      const beast = world.mythos.titans.find((t) => t.id === site.beastId);
      const bActorId = `actor_titan_${site.beastId}`;
      if (beast && beast.status !== 'slain' && !world.clearedZoneActorIds[bActorId]) {
        actors.push({
          id: bActorId,
          kind: 'enemy',
          name: `${beast.name}（${beast.epithet}）`,
          x: 14,
          y: 7,
          enemyCategory: 'forgotten_beast',
          enemyTier: 4,
          enemyMaterial: beast.material,
          beastId: beast.id,
          isBoss: true,
          homeX: 14,
          homeY: 7,
          wanderRadius: 4,
          alive: true,
        });
      }
    } else if (site.type === 'corrupted_citadel') {
      fillRect(tiles, 0, 0, ZONE_W, ZONE_H, 'floor_rift');
      buildBuilding(tiles, 7, 3, 14, 10, 'wall_chrome', 'floor_rift', 's', true, rng);
      const fallen = world.ancestors.find((a) => a.id === site.heroId);
      const fActorId = `actor_corrupted_${site.heroId}`;
      if (fallen && !world.clearedZoneActorIds[fActorId]) {
        actors.push({
          id: fActorId,
          kind: 'enemy',
          name: `墮落先祖・${fallen.name}`,
          x: 14,
          y: 7,
          enemyCategory: 'fallen_hero',
          enemyTier: 3,
          fallenHeroId: fallen.id,
          isBoss: true,
          homeX: 14,
          homeY: 7,
          wanderRadius: 3,
          alive: true,
        });
      }
    } else {
      // Battlefield! Dense dramatic war ruins, craters, bones, banners & war caches!
      fillRect(tiles, 0, 0, ZONE_W, ZONE_H, 'floor_ash');
      scatterWarScars(tiles, props, rng, 2.2, zoneKey, world.usedZonePropIds);
      const scavId = `actor_bf_${zoneKey}`;
      if (!world.clearedZoneActorIds[scavId]) {
        actors.push({
          id: scavId,
          kind: 'enemy',
          name: '古戰場啃骨魔獸',
          x: 14,
          y: 8,
          enemyCategory: 'biome',
          enemyTier: 2,
          homeX: 14,
          homeY: 8,
          wanderRadius: 4,
          alive: true,
        });
      }
    }
    playerX = 14;
    playerY = 15;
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

    playerX = 14;
    playerY = 9;
  }

  // If actively under siege on a settlement, spawn siege vanguard troops right outside the south/east gates!
  if (underSiege && depth === 0 && site && SITE_TYPE_LABELS[site.type].category === 'settlement') {
    const siegeId = `actor_siege_${site.id}_${world.year}`;
    if (!world.clearedZoneActorIds[siegeId]) {
      const sp = findOpenSpotNear(tiles, 14, ZONE_H - 2, occupied);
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
      playerY = 9;
    } else if (entryFrom === 'e') {
      playerX = ZONE_W - 2;
      playerY = 9;
    } else if (entryFrom === 'n') {
      playerX = 14;
      playerY = 1;
    } else if (entryFrom === 's') {
      playerX = 14;
      playerY = ZONE_H - 2;
    }
    const safe = findOpenSpotNear(tiles, playerX, playerY, new Set());
    playerX = safe.x;
    playerY = safe.y;
  }

  // Ensure player tile is walkable
  if (isZoneTileSolid(getTile(tiles, playerX, playerY))) {
    setTile(tiles, playerX, playerY, baseFloor);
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
      ? `火把深潛中（${depth}/${maxDepth} 層）｜撞擊寶箱・碑文・怪物互動`
      : hasWarScars
        ? underSiege
          ? '【圍城戰火中！】城外遍布攻城敵軍與燃燒彈坑'
          : '【戰後遺跡】此地留有斷壁殘垣、焦土彈坑與戰爭痕跡'
        : site
          ? `${SITE_TYPE_LABELS[site.type].name}｜居民自由走動・撞擊 NPC 或設施互動`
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

  // Build blocked tile lookup (actors & interactive props block walking through them)
  const blocked = new Set<string>();
  for (const a of zone.actors) {
    if (a.alive && a.kind !== 'companion') {
      blocked.add(`${a.x},${a.y}`);
    }
  }
  for (const p of zone.props) {
    if (isPropInteractive(p)) {
      blocked.add(`${p.x},${p.y}`);
    }
  }

  const isPassable = (x: number, y: number): boolean => {
    if (!inBounds(x, y, zone.width, zone.height)) return false;
    if (x === zone.playerX && y === zone.playerY) return true;
    const idx = tileIndex(x, y, zone.width);
    if (zone.depth >= 1 && !zone.explored[idx]) return false;
    const tk = zone.tiles[idx];
    if (isZoneTileSolid(tk) && tk !== 'door_closed') return false;
    if (blocked.has(`${x},${y}`)) return false;
    return true;
  };

  // Standard 4-way BFS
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
      if (!isPassable(nx, ny)) continue;
      visited[nIdx] = 1;
      parent[nIdx] = cur;
      queue.push(nIdx);
    }
  }

  if (goalIdx === -1) return null;

  const steps: Array<{ x: number; y: number }> = [];
  let trace = goalIdx;
  while (trace !== startIdx && trace !== -1) {
    steps.push({ x: trace % w, y: Math.floor(trace / w) });
    trace = parent[trace];
  }
  steps.reverse();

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
