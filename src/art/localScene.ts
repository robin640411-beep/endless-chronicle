import type { WorldState, ZoneActor } from '../engine/types';
import type { LocalPathPlan } from '../engine/zoneGen';
import { localTerrain, type Accent } from './localTerrain';
import { ENEMY_SPRITES, RACE_SPRITES, ZONE_PROP_SPRITES, type PixelGrid, type PixelPalette } from './pixelSprites';

type Viewport = {
  originX: number; originY: number;
  mapW: number; mapH: number;
  vw: number; vh: number;
  tSize: number;
};
type Ctx = CanvasRenderingContext2D;
type Sprite = { grid: PixelGrid; palette: PixelPalette };
const ink = '#070f1d';
const gold = '#ffdc83';
const jade = '#70efda';
const danger = '#ff606d';

function monster(actor: ZoneActor): Sprite {
  const base = ENEMY_SPRITES[actor.enemyCategory ?? 'biome'] ?? ENEMY_SPRITES.biome;
  if (actor.enemyCategory !== 'forgotten_beast' || !actor.enemyMaterial) return base;
  const material = actor.enemyMaterial;
  let palette = base.palette;
  if (material.includes('青銅')) palette = { 1: '#e87a5d', 2: '#f4a261', 3: '#4a1d17', 4: '#2dd4bf' };
  if (material.includes('結晶')) palette = { 1: '#e879f9', 2: '#5eead4', 3: '#3b0764', 4: '#ffffff' };
  if (material.includes('星骨')) palette = { 1: '#e2f0ec', 2: '#38bdf8', 3: '#1e293b', 4: '#e879f9' };
  if (material.includes('泥沼')) palette = { 1: '#a3e635', 2: '#2dd4bf', 3: '#1a2e05', 4: '#ff4d6d' };
  return { grid: base.grid, palette };
}

// Keep the shapes used throughout the game and light their exposed upper edges.
// Cache by source grid and actual inks, including material variants of mythical beasts.
const silhouettes = new WeakMap<PixelGrid, Map<string, HTMLCanvasElement>>();
function spriteArt({grid, palette}: Sprite) {
  const key = Object.values(palette).join('');
  const variants = silhouettes.get(grid) ?? new Map<string, HTMLCanvasElement>();
  const existing = variants.get(key);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 18;
  const c = canvas.getContext('2d')!;
  const solid = (x: number, y: number) => grid[y]?.[x] && grid[y][x] !== '.';
  c.fillStyle = ink;
  for (let j = 0; j < 16; j++) {
    for (let i = 0; i < 16; i++) {
      if (solid(i, j)) c.fillRect(i, j, 3, 3);
    }
  }
  for (let j = 0; j < 16; j++) {
    for (let i = 0; i < 16; i++) {
      if (!solid(i, j)) continue;
      c.fillStyle = palette[Number(grid[j][i]) as keyof PixelPalette];
      c.fillRect(i + 1, j + 1, 1, 1);
      c.fillStyle = !solid(i, j - 1) ? '#fff5bf83'
        : !solid(i + 1, j) || !solid(i, j + 1) ? '#0910277a'
        : i + j > 17 ? '#0d0b273c' : '#fff4b909';
      c.fillRect(i + 1, j + 1, 1, 1);
    }
  }
  variants.set(key, canvas);
  silhouettes.set(grid, variants);
  return canvas;
}

function sprite(ctx: Ctx, art: Sprite, x: number, y: number, size: number) {
  const x0 = Math.round(x - size / 2), y0 = Math.round(y - size / 2);
  ctx.fillStyle = '#050b17a6';
  ctx.fillRect(x0 + size * 0.1, y0 + size * 0.77, size * 0.8, size * 0.16);
  ctx.fillRect(x0 + size * 0.24, y0 + size * 0.91, size * 0.52, size * 0.06);
  ctx.drawImage(spriteArt(art), x0, y0, size, size);
}

function brackets(ctx: Ctx, x: number, y: number, size: number, color: string, weight = 2) {
  const l = Math.round(size * 0.24);
  for (const signX of [-1, 1]) {
    for (const signY of [-1, 1]) {
      const a = Math.round(x + size * signX / 2), b = Math.round(y + size * signY / 2);
      ctx.fillStyle = ink;
      ctx.fillRect(a + signX, b + signY, -signX * (l + 2), -signY * (weight + 2));
      ctx.fillRect(a + signX, b + signY, -signX * (weight + 2), -signY * (l + 2));
      ctx.fillStyle = color;
      ctx.fillRect(a, b, -signX * l, -signY * weight);
      ctx.fillRect(a, b, -signX * weight, -signY * l);
    }
  }
}

function glow(ctx: Ctx, x: number, y: number, radius: number, color: string) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
  g.addColorStop(0, color + '9a');
  g.addColorStop(0.3, color + '49');
  g.addColorStop(0.65, color + '15');
  g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

// Bronze compass rose in the cobbles of the central hearth.
let inlay: HTMLCanvasElement | undefined;
function hearthInlay() {
  if (inlay) return inlay;
  inlay = document.createElement('canvas');
  inlay.width = inlay.height = 72;
  const ctx = inlay.getContext('2d')!;
  for (let y = 0; y < 72; y++) {
    for (let x = 0; x < 72; x++) {
      const a = x - 35.5, b = y - 35.5, r = Math.hypot(a, b);
      if (r > 35 || r < 11) continue;
      const t = Math.atan2(b, a) * 8;
      const d = Math.abs(Math.cos(t / 2));
      const ray = (35 - r) * 0.025;
      const point = d > 1 - ray * ray;
      const ring = Math.abs(r - 27) < 0.6 || Math.abs(r - 30) < 0.6 || Math.abs(r - 15) < 0.7;
      if (point) ctx.fillStyle = Math.sin(t) > 0 ? '#6c372ac9' : '#f9be73cf';
      else if (ring || r > 25 && r < 27 && Math.sin(t * 4) > 0.2) ctx.fillStyle = '#e7ba727d';
      else if (r < 31) ctx.fillStyle = '#321e2b55';
      else continue;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return inlay;
}

function accent(ctx: Ctx, kind: Accent, x: number, y: number, s: number, time: number) {
  const wave = 0.5 + 0.5 * Math.sin(time * 0.0024);
  if (kind === 'ripple') {
    ctx.fillStyle = '#69e6ed8c';
    ctx.fillRect(x + Math.round((wave - 0.7) * s * 0.6), y, s / 4, 1);
    ctx.fillRect(x + Math.round((0.5 - wave) * s * 0.6), y + 4, s / 6, 1);
    return;
  }
  if (kind === 'wisp' || kind === 'ember') {
    const a = x + Math.round(Math.sin(time * 0.001) * s * 0.35);
    const b = y + Math.round(Math.cos(time * 0.0012) * s * 0.3);
    ctx.globalAlpha = wave;
    ctx.fillStyle = kind === 'ember' ? '#ff9355' : '#a9ffdc';
    ctx.fillRect(a, b, 2, 2);
    ctx.globalAlpha = 1;
    return;
  }
  if (kind === 'rune') {
    glow(ctx, x, y, s * (1.35 + 0.25 * wave), '#17a7ca');
    return;
  }
  const camp = kind === 'fire';
  const flicker = Math.sin(time * 0.012) * 0.5 + Math.sin(time * 0.018) * 0.5;
  glow(ctx, x, y, s * ((camp ? 3.25 : 1.95) + flicker * 0.18), '#ff8f31');
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 24, s / 24);
  if (camp) {
    ctx.fillStyle = '#d6451c';
    ctx.fillRect(-7, -2, 14, 6);
    ctx.fillRect(-5, -6, 10, 11);
    ctx.fillStyle = '#ff942d';
    ctx.fillRect(-4, -5, 8, 10);
    ctx.fillRect(-6, -4, 3, 5);
    ctx.fillRect(4, -6, 2, 7);
    ctx.fillRect(-2, -9, 5, 6);
    ctx.fillRect(Math.round(flicker), -11 + Math.round(flicker * 2), 2, 5);
    ctx.fillStyle = '#ffdb41';
    ctx.fillRect(-4, -1, 8, 5);
    ctx.fillRect(-2, -6 + Math.round(flicker), 4, 7);
    ctx.fillRect(-3, 4, 6, 2);
  }
  ctx.fillStyle = '#fffcd1';
  ctx.fillRect(-1, camp ? -3 : -2, 2, camp ? 7 : 4);
  for (let i = 0; i < (camp ? 5 : 2); i++) {
    const t = (time * 0.0007 + i * 0.43) % 1;
    ctx.fillStyle = i % 2 ? '#ff8e36' : '#ffdf78';
    ctx.globalAlpha = 1 - t;
    ctx.fillRect(Math.round(6 * Math.sin(i * 5 + t * 3)), -Math.floor((camp ? 10 : 4) + t * 18), 1, 2);
  }
  ctx.restore();
}

function path(ctx: Ctx, plan: LocalPathPlan, size: number) {
  for (let i = 0; i < plan.steps.length; i++) {
    const { x, y } = plan.steps[i];
    const r = i === plan.steps.length - 1 ? 3 : 2;
    const cx = Math.round((x + 0.5) * size), cy = Math.round((y + 0.5) * size);
    ctx.fillStyle = ink;
    ctx.fillRect(cx - r - 1, cy - r - 1, 2 * r + 2, 2 * r + 2);
    ctx.fillStyle = r === 3 ? gold : jade;
    ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  }
  brackets(ctx, (plan.targetX + 0.5) * size, (plan.targetY + 0.5) * size,
    size, plan.targetKind === 'enemy' ? danger : gold);
}

export function drawLocalScene(ctx: Ctx, wState: WorldState, viewport: Viewport, plan: LocalPathPlan | null, now: number): void {
  const zone = wState.localZone;
  if (!zone) return;
  const { originX, originY, tSize: s, mapW, mapH, vw, vh } = viewport;
  const sight = zone.depth === 0 ? 11 : wState.hero.consumables.torch > 0 ? 6 : 3;
  const { playerX: px, playerY: py, width: w } = zone;
  const hx = (px + 0.5) * s, hy = (py + 0.5) * s;
  const visible = (x: number, y: number) => zone.explored[y * w + x] &&
    (x + 2) * s + originX > 0 && (x - 1) * s + originX < vw &&
    (y + 2) * s + originY > 0 && (y - 1) * s + originY < vh;
  const adjacent = (x: number, y: number) => Math.abs(x - px) + Math.abs(y - py) === 1;
  const pulse = 0.5 + 0.5 * Math.sin(now * 0.004);
  const terrain = localTerrain(wState.seed, zone);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(originX, originY);
  ctx.drawImage(terrain.canvas, 0, 0, mapW, mapH);

  for (const [i, kind] of terrain.accents) {
    const x = i % w, y = Math.floor(i / w);
    if (!visible(x, y)) continue;
    if (kind === 'fire' && x > 0 && x < w - 1 && [-w-1, -w, -w+1, -1, 1, w-1, w, w+1].every(
      offset => zone.explored[i + offset] && zone.tiles[i + offset] === 'floor_road',
    )) ctx.drawImage(hearthInlay(), (x - 1) * s, (y - 1) * s, s * 3, s * 3);
    accent(ctx, kind, (x + 0.5) * s, (y + 0.5) * s, s, now + i * 517);
  }
  // Distant memories recede into ink. The radius follows the same torch rule as FOV.
  const r = (sight + 0.5) * s;
  const light = ctx.createRadialGradient(hx, hy, 0, hx, hy, r * 1.1);
  light.addColorStop(0, zone.depth ? '#ffaf4938' : '#fff6bd0b');
  light.addColorStop(0.36, zone.depth ? '#ffaa440b' : '#0a152400');
  light.addColorStop(0.62, '#0611221c');
  light.addColorStop(0.86, '#02081c66');
  light.addColorStop(1, '#010517a1');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, mapW, mapH);
  if (plan) path(ctx, plan, s);

  for (const prop of zone.props) {
    if (!visible(prop.x, prop.y)) continue;
    const x = (prop.x + 0.5) * s, y = (prop.y + 0.5) * s;
    const rare = ['chest', 'war_cache', 'lore_tablet', 'sarcophagus'].includes(prop.kind);
    const near = adjacent(prop.x, prop.y);
    if (!prop.used && (rare || prop.kind === 'forge' || prop.kind === 'shrine_altar')) {
      glow(ctx, x, y, s * (1.25 + pulse * 0.2), prop.kind === 'forge' ? '#ff8046' : '#25bfc4');
    }
    ctx.globalAlpha = prop.used ? 0.42 : 1;
    sprite(ctx, ZONE_PROP_SPRITES[prop.kind], x, y + Math.round(s * 0.05), s);
    ctx.globalAlpha = 1;
    if (near || (!prop.used && rare)) brackets(ctx, x, y, s - 1, near ? gold : jade, near ? 2 : 1);
  }
  for (const actor of zone.actors) {
    if (!actor.alive || !visible(actor.x, actor.y)) continue;
    const x = (actor.x + 0.5) * s, y = (actor.y + 0.5) * s;
    const near = adjacent(actor.x, actor.y);
    if (actor.kind === 'enemy') {
      if (Math.hypot(actor.x - px, actor.y - py) > sight + 0.5) continue;
      glow(ctx, x, y, s * 0.88, '#e94250');
      sprite(ctx, monster(actor), x, y, actor.isBoss ? Math.round(s * 1.12) : s);
      brackets(ctx, x, y, s, danger, near || actor.isBoss ? 3 : 2);
    } else if (actor.race) {
      sprite(ctx, RACE_SPRITES[actor.race], x, y, s);
      if (actor.kind === 'companion' || near) brackets(ctx, x, y, s, actor.kind === 'npc' ? jade : gold, near ? 2 : 1);
      if (actor.kind === 'npc') {
        const bx = Math.round(x + s * 0.31), by = Math.round(y - s * 0.49);
        ctx.fillStyle = ink;
        ctx.fillRect(bx - 6, by - 4, 13, 9);
        ctx.fillStyle = jade;
        ctx.fillRect(bx - 5, by - 3, 11, 7);
        ctx.fillRect(bx - 3, by + 4, 2, 2);
        ctx.fillStyle = ink;
        for (let dx = -3; dx <= 3; dx += 3) ctx.fillRect(bx + dx, by, 1, 1);
      }
    }
  }

  glow(ctx, hx, hy, s * 1.1, '#ffbe39');
  sprite(ctx, RACE_SPRITES[wState.hero.race], hx, hy, Math.round(s * 1.07));
  brackets(ctx, hx, hy, s + 2, '#ffe392', 2);
  const arrowY = Math.round(hy - s * 0.5 - 10 + pulse * 2);
  const arrowX = Math.round(hx);
  ctx.fillStyle = ink;
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(arrowX - 7 + i, arrowY + i - 1, 15 - 2 * i, 3);
  }
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i < 2 ? '#fff3b5' : '#ffb536';
    ctx.fillRect(arrowX - 5 + i, arrowY + i, 11 - 2 * i, 1);
  }

  ctx.strokeStyle = zone.hasWarScars ? '#ad553d' : '#866d48';
  ctx.lineWidth = 1;
  ctx.strokeRect(-0.5, -0.5, mapW + 1, mapH + 1);
  if (zone.depth === 0) {
    ctx.fillStyle = '#a5977c';
    ctx.font = '600 11px "Noto Sans TC", sans-serif';
    ctx.textAlign = 'center';
    const center = Math.max(42 - originX, Math.min(vw - originX - 42, mapW / 2));
    if (originY >= 14) ctx.fillText('▲ 北界荒野', center, -4);
    if (originY + mapH <= vh - 14) ctx.fillText('▼ 南界荒野', center, mapH + 12);
  }
  ctx.restore();
}
