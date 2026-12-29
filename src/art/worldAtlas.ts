import { coordKey, hexEquals, hexNeighbors } from '../engine/hexMath';
import { getBaseBiome, SITE_TYPE_LABELS } from '../engine/regions';
import { hashCoords, hashString, valueNoise2D } from '../engine/rng';
import type { BiomeType, HexCoord, ResolvedHexTile, SiteType, WorldState } from '../engine/types';
import { getHexTile } from '../engine/worldGen';
import { terrainStamp } from './atlasTerrain';
import iconsUrl from './images/landmarks.webp';

const landmarkIndex: Record<SiteType, number> = {
  citadel: 0,
  town: 1,
  village: 2,
  outpost: 3,
  catacomb: 4,
  abandoned_mine: 5,
  ruined_keep: 6,
  arcane_spire: 7,
  rift_cavern: 8,
  shrine: 9,
  titan_lair: 10,
  battlefield: 11,
  ancestor_tomb: 12,
  hero_monument: 13,
  corrupted_citadel: 14,
  ruined_waystation: 6,
  bandit_camp: 3,
  oasis_spring: 9,
  monolith_ring: 7,
  caravan_wreck: 11,
  beast_den: 10,
};

const icons = new Image();
icons.src = iconsUrl;
type Ctx = CanvasRenderingContext2D;
type Camera = { x: number; y: number; zoom: number };
export type AtlasLayer = 'terrain' | 'realm';
type Cell = HexCoord & {
  x: number;
  y: number;
  known?: ResolvedHexTile;
  biome: BiomeType;
  variant: number;
};
type Box = { x: number; y: number; w: number; h: number };

function icon(ctx: Ctx, index: number, cx: number, cy: number, size: number) {
  if (!icons.naturalWidth) return;
  const w = icons.naturalWidth / 4,
    h = icons.naturalHeight / 4;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    icons,
    w * (index % 4) + 1,
    h * Math.floor(index / 4) + 1,
    w - 2,
    h - 2,
    Math.round(cx - size / 2),
    Math.round(cy - size / 2),
    Math.round(size),
    Math.round(size),
  );
  ctx.imageSmoothingEnabled = false;
}

function line(ctx: Ctx, points: number[][], color: string, width: number) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

// Rivers are visual terrain detail. Their banks are computed in world space,
// so they continue across streamed chunks independently of the camera.
function waterways(ctx: Ctx, seed: number, q0: number, r0: number, size: number) {
  const { width, height } = ctx.canvas;
  const period = 19;
  const phase = (seed % 5) + 3;
  for (let i = Math.floor((q0 - 12) / period); i <= Math.ceil((q0 + width / size + 10) / period); i++) {
    const axis = i * period + phase;
    const widthPx = Math.round(size * 0.36);
    for (let y = 0; y < height; y++) {
      const r = r0 + y / size;
      const bend =
        (valueNoise2D(seed, axis, r, 5.5, 78) - 0.5) * 9 + (valueNoise2D(seed, axis, r, 1.35, 6) - 0.5) * 1.9;
      const x = Math.round((axis - q0 + bend) * size);
      if (x < -size || x > width + size) continue;
      const t = Math.floor(r * 16);
      const h = hashCoords(seed, i, t);
      const w = Math.floor(widthPx * (0.8 + valueNoise2D(seed, axis, r, 2, 9) * 0.66));
      const edge = x + (h % 3) - 1;
      ctx.fillStyle = '#132d35';
      ctx.fillRect(edge - 3, y, w + 6, 1);
      ctx.fillStyle = '#77ac87';
      ctx.fillRect(edge - 2, y, w + 3, 1);
      ctx.fillStyle = '#349eac';
      ctx.fillRect(edge, y, w, 1);
      ctx.fillStyle = '#196585';
      ctx.fillRect(x + 2, y, Math.max(1, w - 3), 1);
      if (h % 5 === 0) {
        ctx.fillStyle = '#89dfd4';
        ctx.fillRect(x + 1, y, Math.max(2, w * 0.5), 1);
      }
    }
  }
}

// Fit soft bends through the actual cardinal connections, with road junctions
// drawn in the same pass to keep the intersection fill continuous.
function roads(ctx: Ctx, cells: Map<string, Cell>, size: number) {
  const width = Math.max(2.2, size * 0.12);
  ctx.beginPath();
  for (const c of cells.values()) {
    if (!c.known?.isRoad) continue;
    const ends: [number, number][] = [];
    for (const n of hexNeighbors(c)) {
      const next = cells.get(coordKey(n));
      if (next?.known?.isRoad) ends.push([(c.x + next.x) / 2, (c.y + next.y) / 2]);
    }
    const x = c.x + size * ((c.variant % 4) - 1.5) * 0.08;
    const y = c.y + size * (Math.floor(c.variant / 4) - 1) * 0.11;
    if (ends.length === 2) {
      ctx.moveTo(...ends[0]);
      ctx.quadraticCurveTo(x, y, ...ends[1]);
    } else {
      for (const end of ends) {
        ctx.moveTo(...end);
        ctx.lineTo(x, y);
      }
    }
  }
  ctx.lineWidth = width + 2;
  ctx.strokeStyle = '#483125';
  ctx.stroke();
  ctx.lineWidth = width;
  ctx.strokeStyle = '#e3a45d';
  ctx.stroke();
  ctx.setLineDash([3, 3]);
  ctx.lineWidth = width * 0.46;
  ctx.strokeStyle = '#fff1a3';
  ctx.stroke();
  ctx.setLineDash([]);
}

function shore(ctx: Ctx, c: Cell, cells: Map<string, Cell>, size: number) {
  for (const n of hexNeighbors(c)) {
    const next = cells.get(coordKey(n));
    if (!next || next.biome === 'star_sea') continue;
    const dx = n.q - c.q,
      dy = n.r - c.r;
    const x = c.x + size * 0.5 * dx,
      y = c.y + size * 0.5 * dy;
    for (let j = 0; j < size; j++) {
      const t = j - size / 2;
      const a = x + Math.abs(dy) * t,
        b = y + Math.abs(dx) * t;
      const reach = Math.floor(2 + size * 0.07 * (1 + Math.sin(t * 0.5 + c.variant)));
      for (let i = 0; i < reach; i++) {
        ctx.fillStyle = i === 0 ? '#15243c' : i === reach - 1 ? '#75d0dc' : i === 1 ? '#c6ad73' : '#3a91ae';
        ctx.fillRect(Math.round(a - i * dx), Math.round(b - i * dy), 1, 1);
      }
      if ((j + c.variant) % 8 < 4) {
        ctx.fillStyle = '#477eb0';
        ctx.fillRect(Math.round(a - (reach + 2) * dx), Math.round(b - (reach + 2) * dy), 1, 1);
      }
    }
  }
}

function paintLabels(ctx: Ctx, sites: Cell[], size: number) {
  const taken: Box[] = sites.map((c) => ({
    x: c.x - size * 0.46,
    y: c.y - size * 0.48,
    w: size * 0.92,
    h: size * 0.91,
  }));
  const fontSize = size >= 44 ? 13 : 11;
  ctx.font = '600 ' + fontSize + 'px "Noto Sans TC","PingFang TC",sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  function rank(c: Cell) {
    const type = c.known!.site!.type;
    return type === 'citadel' || type === 'titan_lair' || type === 'corrupted_citadel'
      ? 0
      : type === 'town' || type === 'ruined_keep' || c.known?.activeThreat
        ? 1
        : 2;
  }
  for (const c of sites.sort((a, b) => rank(a) - rank(b))) {
    const site = c.known!.site!;
    if (size < 22 || (size < 30 && rank(c) > 0) || (size < 40 && rank(c) > 1)) continue;
    const label = site.name.split('（')[0];
    const w = Math.ceil(ctx.measureText(label).width) + 12;
    const y = Math.round(c.y + size * 0.44),
      h = fontSize + 6,
      x = Math.round(c.x - w / 2);
    if (taken.some((b) => x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y)) continue;
    taken.push({ x, y, w, h });
    const kind = SITE_TYPE_LABELS[site.type].category;
    const color = kind === 'settlement' ? '#ffe09a' : kind === 'dungeon' ? '#e9defd' : '#a9efe6';
    ctx.fillStyle = '#040e19ea';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color + '80';
    ctx.fillRect(x, y + h - 1, w, 1);
    ctx.fillStyle = color;
    ctx.fillText(label, c.x, y + h / 2 + 0.5);
  }
}

function renderPlate(
  ctx: Ctx,
  world: WorldState,
  size: number,
  q0: number,
  r0: number,
  layer: AtlasLayer,
  grid: boolean,
) {
  const seed = hashString(world.seed);
  const cells = new Map<string, Cell>();
  const sites: Cell[] = [];
  const colors = new Map(world.factions.map((f) => [f.id, f.color]));
  ctx.imageSmoothingEnabled = false;
  ctx.lineCap = 'round';
  const sx = Math.ceil(ctx.canvas.width / size),
    sy = Math.ceil(ctx.canvas.height / size);
  for (let j = -1; j <= sy; j++)
    for (let i = -1; i <= sx; i++) {
      const q = q0 + i,
        r = r0 + j,
        k = q + ',' + r;
      const known = world.discovered[k] ? getHexTile(world, q, r) : undefined;
      const biome = known?.biome ?? getBaseBiome(world.seed, q, r).biome;
      const v = hashCoords(seed, q, r, 61);
      const c = { q, r, x: (i + 0.5) * size, y: (j + 0.5) * size, known, biome, variant: v % 12 };
      cells.set(k, c);
      if (known?.site) sites.push(c);
      ctx.drawImage(terrainStamp(biome, c.variant, false), i * size, j * size, size, size);
    }
  for (const c of cells.values()) {
    if (!c.known?.site || c.biome === 'ancient_forest') {
      ctx.drawImage(terrainStamp(c.biome, c.variant, true), c.x - size, c.y - size, size * 2, size * 2);
    }
  }
  ctx.save();
  ctx.beginPath();
  for (const c of cells.values())
    if (c.biome !== 'star_sea') ctx.rect(c.x - size / 2, c.y - size / 2, size, size);
  ctx.clip();
  waterways(ctx, seed, q0, r0, size);
  ctx.restore();
  for (const c of cells.values()) if (c.biome === 'star_sea') shore(ctx, c, cells, size);

  for (const c of cells.values()) {
    const x = c.x - size / 2,
      y = c.y - size / 2;
    if (!c.known) {
      ctx.fillStyle = c.biome === 'star_sea' ? '#05102245' : '#05102278';
      ctx.fillRect(x, y, size, size);
    } else if (layer === 'realm') {
      const owner = c.known.controllingFactionId;
      const tint = owner && colors.get(owner);
      ctx.fillStyle = tint ? tint + '70' : '#050d1c55';
      ctx.fillRect(x, y, size, size);
      if (tint) {
        for (const n of hexNeighbors(c)) {
          if (cells.get(coordKey(n))?.known?.controllingFactionId === owner) continue;
          ctx.fillStyle = tint;
          if (n.q !== c.q) ctx.fillRect(x + (n.q > c.q ? size - 2 : 0), y, 2, size);
          else ctx.fillRect(x, y + (n.r > c.r ? size - 2 : 0), size, 2);
        }
      }
    }
    if (grid) {
      ctx.fillStyle = '#00111f42';
      ctx.fillRect(x, y, size, 1);
      ctx.fillRect(x, y, 1, size);
    }
  }
  roads(ctx, cells, size);
  for (const c of sites) {
    const site = c.known!.site!;
    if (
      size < 13 &&
      !['citadel', 'corrupted_citadel', 'town', 'titan_lair', 'ruined_keep'].includes(site.type)
    ) {
      ctx.fillStyle = '#071421';
      ctx.fillRect(c.x - 2, c.y - 2, 5, 5);
      ctx.fillStyle = SITE_TYPE_LABELS[site.type].category === 'settlement' ? '#f9d17d' : '#ccc7f6';
      ctx.fillRect(c.x - 1, c.y - 1, 3, 3);
      continue;
    }
    const s = size < 13 ? 12 : size;
    ctx.fillStyle = '#081122ad';
    ctx.fillRect(c.x - s * 0.46, c.y + s * 0.27, s * 0.92, s * 0.22);
    if (!hexEquals(world.hero.hex, c)) icon(ctx, landmarkIndex[site.type], c.x, c.y - 1, s);
  }
  paintLabels(ctx, sites, size);
  const objectives = new Set(world.quests.filter((q) => !q.completed).map((q) => coordKey(q.targetHex)));
  for (const [k, c] of cells) {
    const marked = world.markedHexes[k],
      quest = objectives.has(k);
    const danger = c.known?.activeThreat || c.known?.activeWar;
    if (!marked && !quest && !danger) continue;
    const x = c.x + size * 0.4,
      y = c.y - size * 0.4,
      radius = size > 20 ? 7 : size < 13 ? 4 : 5;
    ctx.fillStyle = '#091020';
    ctx.beginPath();
    ctx.arc(x, y, radius + 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = danger ? '#ff7770' : quest ? '#ffd572' : '#7afbe1';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#131420';
    ctx.font = 'bold ' + (radius + 4) + 'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.known?.activeWar ? '⚔' : danger || quest ? '!' : '◆', x, y + 0.5);
  }
}

function frame(ctx: Ctx, x: number, y: number, size: number, color: string) {
  const r = Math.round(size / 2),
    len = Math.round(size * 0.27);
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const a = x + i * r,
        b = y + j * r;
      ctx.fillStyle = '#040916';
      ctx.fillRect(a + i, b + j, -(len + 2) * i, -4 * j);
      ctx.fillRect(a + i, b + j, -4 * i, -(len + 2) * j);
      ctx.fillStyle = color;
      ctx.fillRect(a, b, -len * i, -2 * j);
      ctx.fillRect(a, b, -2 * i, -len * j);
    }
}

// Keep a single overscanned, camera-aligned atlas. Redraw only the dynamic
// overlays while idle. A new immutable world invalidates roads and occupations.
export class WorldAtlas {
  private plate = document.createElement('canvas');
  private world?: WorldState;
  private stamp = '';
  private q0 = 0;
  private r0 = 0;

  draw(
    ctx: Ctx,
    world: WorldState,
    cam: Camera,
    vw: number,
    vh: number,
    now: number,
    hover: HexCoord | null,
    path: HexCoord[],
    layer: AtlasLayer,
    grid: boolean,
  ) {
    const s = cam.zoom;
    const ox = Math.round(vw / 2 - cam.x),
      oy = Math.round(vh / 2 - cam.y);
    const plate = this.plate;
    const stamp = [s, vw, vh, layer, grid, icons.naturalWidth].join('/');
    const left = () => ox + (this.q0 - 0.5) * s,
      top = () => oy + (this.r0 - 0.5) * s;
    const pad = s * 3;
    if (
      this.world !== world ||
      this.stamp !== stamp ||
      left() > 0 ||
      top() > 0 ||
      left() + plate.width < vw ||
      top() + plate.height < vh
    ) {
      this.world = world;
      this.stamp = stamp;
      this.q0 = Math.floor((-ox - pad) / s);
      this.r0 = Math.floor((-oy - pad) / s);
      const width = Math.ceil(vw + pad * 2 + 2 * s),
        height = Math.ceil(vh + pad * 2 + 2 * s);
      if (plate.width !== width || plate.height !== height) {
        plate.width = width;
        plate.height = height;
      }
      renderPlate(plate.getContext('2d')!, world, s, this.q0, this.r0, layer, grid);
    }
    ctx.imageSmoothingEnabled = false;
    ctx.lineCap = 'round';
    ctx.drawImage(plate, Math.round(left()), Math.round(top()));
    const hero = world.hero.hex;
    const hx = ox + hero.q * s,
      hy = oy + hero.r * s;
    if (hover && !hexEquals(hero, hover)) frame(ctx, ox + hover.q * s, oy + hover.r * s, s, '#fff8d5');
    if (path.length) {
      const coords = [hero, ...path].map((c) => [ox + c.q * s, oy + c.r * s]);
      line(ctx, coords, '#112335ec', 5);
      ctx.setLineDash([2, 6]);
      line(ctx, coords, '#fff4b3', 3);
      ctx.setLineDash([]);
      const [ex, ey] = coords[coords.length - 1];
      frame(ctx, ex, ey, s + 3, '#ffed94');
    }
    const glow = ctx.createRadialGradient(hx, hy, 0, hx, hy, s * 1.55);
    glow.addColorStop(0, '#ffe261a0');
    glow.addColorStop(1, '#ffce4e00');
    ctx.fillStyle = glow;
    ctx.fillRect(hx - s * 2, hy - s * 2, s * 4, s * 4);
    const token = Math.max(18, s);
    ctx.fillStyle = '#111923ee';
    ctx.fillRect(hx - token / 2, hy - token / 2, token, token);
    icon(ctx, 15, hx, hy, token);
    frame(ctx, hx, hy, token + 3, '#fff09a');
    const y = hy - token / 2 - 9 + Math.round(Math.sin(now * 0.004) * 2);
    for (let j = 0; j < 7; j++) {
      ctx.fillStyle = '#281b15';
      ctx.fillRect(hx - 8 + j, y + j, 17 - j * 2, 2);
      ctx.fillStyle = '#ffda56';
      ctx.fillRect(hx - 6 + j, y + j, 13 - j * 2, 1);
    }
  }
}
