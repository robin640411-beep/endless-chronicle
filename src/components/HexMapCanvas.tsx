import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Coins,
  Compass,
  DoorOpen,
  Flame,
  Globe,
  Heart,
  LocateFixed,
  Utensils,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BIOME_SPRITES,
  ENEMY_SPRITES,
  RACE_SPRITES,
  SITE_SPRITES,
  WAR_SABERS_SPRITE,
  ZONE_PROP_SPRITES,
  ZONE_TILE_SPRITES,
  blitPixelSprite,
  type PixelPalette,
} from '../art/pixelSprites';
import {
  coordKey,
  hexDistance,
  hexToPixel,
  pixelToHex,
} from '../engine/hexMath';
import { BIOME_INFO, SITE_TYPE_LABELS } from '../engine/regions';
import type { HexCoord, ResolvedHexTile, ZoneActor, ZoneProp } from '../engine/types';
import { getHexTile } from '../engine/worldGen';
import { tileIndex } from '../engine/zoneGen';
import { useGameStore } from '../store/gameStore';

function enemyPaletteFor(actor: ZoneActor): PixelPalette {
  const base = ENEMY_SPRITES[actor.enemyCategory ?? 'biome']?.palette ?? ENEMY_SPRITES.biome.palette;
  if (actor.enemyCategory === 'forgotten_beast' && actor.enemyMaterial) {
    if (actor.enemyMaterial.includes('青銅')) return { 1: '#e87a5d', 2: '#f4a261', 3: '#4a1d17', 4: '#2dd4bf' };
    if (actor.enemyMaterial.includes('結晶')) return { 1: '#e879f9', 2: '#5eead4', 3: '#3b0764', 4: '#ffffff' };
    if (actor.enemyMaterial.includes('星骨')) return { 1: '#e2f0ec', 2: '#38bdf8', 3: '#1e293b', 4: '#e879f9' };
    if (actor.enemyMaterial.includes('泥沼')) return { 1: '#a3e635', 2: '#2dd4bf', 3: '#1a2e05', 4: '#ff4d6d' };
  }
  return base;
}

export function HexMapCanvas({
  onOpenAdventureTab,
}: {
  onOpenAdventureTab?: () => void;
}) {
  const world = useGameStore((s) => s.world);
  const cameraTarget = useGameStore((s) => s.cameraTarget);
  const cameraRequestNonce = useGameStore((s) => s.cameraRequestNonce);
  const stepLocal = useGameStore((s) => s.stepLocal);
  const moveToHex = useGameStore((s) => s.moveToHex);
  const toggleViewMode = useGameStore((s) => s.toggleViewMode);
  const enterCurrentZone = useGameStore((s) => s.enterCurrentZone);
  const descendLocalStairs = useGameStore((s) => s.descendLocalStairs);
  const ascendLocalStairs = useGameStore((s) => s.ascendLocalStairs);
  const focusCameraOn = useGameStore((s) => s.focusCameraOn);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const overworldCamRef = useRef({ x: 0, y: 0, zoom: 48 });
  const localZoomRef = useRef(36);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ active: boolean; startDist: number; startZoom: number }>({
    active: false,
    startDist: 0,
    startZoom: 36,
  });
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    camX: 0,
    camY: 0,
  });

  const [hoveredOverworld, setHoveredOverworld] = useState<ResolvedHexTile | null>(null);
  const [hoveredLocalLabel, setHoveredLocalLabel] = useState<string | null>(null);
  const [zoomUi, setZoomUi] = useState(36);
  const hoverOverworldCoordRef = useRef<HexCoord | null>(null);

  useEffect(() => {
    if (!cameraTarget) return;
    const p = hexToPixel(cameraTarget.q, cameraTarget.r, overworldCamRef.current.zoom);
    overworldCamRef.current.x = p.x;
    overworldCamRef.current.y = p.y;
  }, [cameraTarget, cameraRequestNonce]);

  // Pure 4-Way Keyboard Controls (WASD / Arrow Keys / M = World Map / Enter = Stairs or Enter Building)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const st = useGameStore.getState();
      if (!st.world || st.world.worldMode !== 'adventuring') return;
      if (st.world.activeCombat || st.world.activeDelve || st.world.activeEncounter) return;

      if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        e.preventDefault();
        st.stepLocal(0, -1);
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        e.preventDefault();
        st.stepLocal(0, 1);
      } else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        e.preventDefault();
        st.stepLocal(-1, 0);
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        e.preventDefault();
        st.stepLocal(1, 0);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        st.toggleViewMode();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (st.world.viewMode === 'overworld') {
          st.enterCurrentZone();
        } else if (st.world.localZone) {
          const z = st.world.localZone;
          const tk = z.tiles[tileIndex(z.playerX, z.playerY, z.width)];
          if (tk === 'stairs_down') st.descendLocalStairs();
          else if (tk === 'stairs_up') st.ascendLocalStairs();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Main Dual-Scale Caves of Qud Crisp Square-Tile Render Loop
  useEffect(() => {
    let rafId = 0;

    const render = (now: number) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      const wState = useGameStore.getState().world;
      if (!canvas || !container || !wState) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      const vw = rect.width;
      const vh = rect.height;
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.005);

      // Abyssal Salt-Teal Qud Void
      ctx.fillStyle = '#040c10';
      ctx.fillRect(0, 0, vw, vh);

      // ==================== RENDER MODE A: WALKABLE LOCAL ZONE (CASTLE/TOWN/DUNGEON/RUINS) ====================
      if (wState.viewMode === 'local' && wState.localZone) {
        const zone = wState.localZone;
        const tSize = localZoomRef.current;
        const mapW = zone.width * tSize;
        const mapH = zone.height * tSize;

        // Center whole zone if it fits viewport; otherwise smoothly follow player!
        let originX = Math.round((vw - mapW) / 2);
        let originY = Math.round((vh - mapH) / 2);
        if (mapW > vw - 12) {
          const desired = vw / 2 - (zone.playerX + 0.5) * tSize;
          originX = Math.round(Math.min(12, Math.max(vw - mapW - 12, desired)));
        }
        if (mapH > vh - 12) {
          const desired = vh / 2 - (zone.playerY + 0.5) * tSize;
          originY = Math.round(Math.min(12, Math.max(vh - mapH - 12, desired)));
        }

        const sightRadius = zone.depth === 0 ? 11 : wState.hero.consumables.torch > 0 ? 6 : 3;

        // Draw crisp outer frame around the walkable zone
        ctx.strokeStyle = zone.hasWarScars ? 'rgba(232, 122, 93, 0.55)' : 'rgba(45, 212, 191, 0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(originX - 2, originY - 2, mapW + 4, mapH + 4);

        // 1. Render Terrain & Architecture Tiles
        for (let y = 0; y < zone.height; y++) {
          for (let x = 0; x < zone.width; x++) {
            const idx = tileIndex(x, y, zone.width);
            const sx = originX + x * tSize;
            const sy = originY + y * tSize;
            if (sx + tSize < 0 || sx > vw || sy + tSize < 0 || sy > vh) continue;

            if (!zone.explored[idx]) {
              ctx.fillStyle = '#03080b';
              ctx.fillRect(sx, sy, tSize, tSize);
              continue;
            }

            const dist = Math.hypot(x - zone.playerX, y - zone.playerY);
            const inSight = dist <= sightRadius + 0.35;
            const alpha = inSight ? 1.0 : 0.4;

            const tk = zone.tiles[idx];
            const sp = ZONE_TILE_SPRITES[tk];
            blitPixelSprite(
              ctx,
              sp.grid,
              sp.palette,
              `ztile_${tk}`,
              sx + tSize / 2,
              sy + tSize / 2,
              tSize,
              alpha,
            );

            // Subtle crisp grid hairline
            ctx.strokeStyle = 'rgba(45, 212, 191, 0.05)';
            ctx.lineWidth = 1;
            ctx.strokeRect(sx, sy, tSize, tSize);
          }
        }

        // 2. Render Interactive Props (Chests, Forges, Market Stalls, Lore Tablets, War Caches, Shrines!)
        for (const prop of zone.props) {
          const idx = tileIndex(prop.x, prop.y, zone.width);
          if (!zone.explored[idx]) continue;
          const sx = originX + prop.x * tSize;
          const sy = originY + prop.y * tSize;
          const ps = ZONE_PROP_SPRITES[prop.kind];
          blitPixelSprite(
            ctx,
            ps.grid,
            ps.palette,
            `zprop_${prop.kind}`,
            sx + tSize / 2,
            sy + tSize / 2,
            tSize * 0.94,
            prop.used ? 0.35 : 1,
          );
          if (!prop.used && (prop.kind === 'chest' || prop.kind === 'war_cache' || prop.kind === 'lore_tablet' || prop.kind === 'sarcophagus')) {
            ctx.strokeStyle = `rgba(163, 230, 53, ${0.35 + pulse * 0.45})`;
            ctx.lineWidth = 1.4;
            ctx.strokeRect(sx + 1, sy + 1, tSize - 2, tSize - 2);
          }
        }

        // 3. Render Living Wandering NPCs, Following Companions & Patrolling Monsters!
        for (const actor of zone.actors) {
          if (!actor.alive) continue;
          const dist = Math.hypot(actor.x - zone.playerX, actor.y - zone.playerY);
          const idx = tileIndex(actor.x, actor.y, zone.width);
          if (!zone.explored[idx]) continue;
          if (actor.kind === 'enemy' && dist > sightRadius + 0.5) continue;

          const sx = originX + actor.x * tSize;
          const sy = originY + actor.y * tSize;

          if (actor.kind === 'npc' && actor.race) {
            const sp = RACE_SPRITES[actor.race];
            blitPixelSprite(ctx, sp.grid, sp.palette, `zn_race_${actor.race}`, sx + tSize / 2, sy + tSize / 2, tSize * 0.95, 1);
            // Cyan friendly indicator dot
            ctx.fillStyle = '#2dd4bf';
            ctx.fillRect(sx + tSize - 6, sy + 2, 4, 4);
          } else if (actor.kind === 'companion' && actor.race) {
            const sp = RACE_SPRITES[actor.race];
            blitPixelSprite(ctx, sp.grid, sp.palette, `zc_race_${actor.race}`, sx + tSize / 2, sy + tSize / 2, tSize * 0.95, 1);
            ctx.strokeStyle = '#a3e635';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(sx + 1, sy + 1, tSize - 2, tSize - 2);
          } else if (actor.kind === 'enemy') {
            const cat = actor.enemyCategory ?? 'biome';
            const sp = ENEMY_SPRITES[cat] ?? ENEMY_SPRITES.biome;
            const pal = enemyPaletteFor(actor);
            blitPixelSprite(
              ctx,
              sp.grid,
              pal,
              `ze_${cat}_${actor.enemyMaterial ?? 'std'}`,
              sx + tSize / 2,
              sy + tSize / 2,
              tSize * (actor.isBoss ? 1.08 : 0.96),
              1,
            );
            ctx.strokeStyle = `rgba(255, 77, 109, ${0.45 + pulse * 0.5})`;
            ctx.lineWidth = actor.isBoss ? 2.2 : 1.4;
            ctx.strokeRect(sx + 1, sy + 1, tSize - 2, tSize - 2);
          }
        }

        // 4. Render Player Hero Sprite with Qud Lime Reticle!
        const px = originX + zone.playerX * tSize;
        const py = originY + zone.playerY * tSize;
        const heroSp = RACE_SPRITES[wState.hero.race];
        ctx.fillStyle = 'rgba(4, 13, 17, 0.55)';
        ctx.fillRect(px, py, tSize, tSize);
        blitPixelSprite(
          ctx,
          heroSp.grid,
          heroSp.palette,
          `zh_hero_${wState.hero.race}`,
          px + tSize / 2,
          py + tSize / 2,
          tSize * 0.98,
          1,
        );
        ctx.strokeStyle = `rgba(163, 230, 53, ${0.7 + pulse * 0.3})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + 1, tSize - 2, tSize - 2);

        // Edge exit arrows outdoors so players immediately know they can walk out N/S/E/W!
        if (zone.depth === 0) {
          ctx.fillStyle = 'rgba(45, 212, 191, 0.45)';
          ctx.font = 'bold 11px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.fillText('▲ 北界荒野', originX + mapW / 2, Math.max(14, originY - 5));
          ctx.fillText('▼ 南界荒野', originX + mapW / 2, Math.min(vh - 6, originY + mapH + 14));
        }

        ctx.restore();
        rafId = requestAnimationFrame(render);
        return;
      }

      // ==================== RENDER MODE B: INFINITE SQUARE OVERWORLD MAP ====================
      const size = overworldCamRef.current.zoom;
      const camX = overworldCamRef.current.x;
      const camY = overworldCamRef.current.y;

      const centerSq = pixelToHex(camX, camY, size);
      const radX = Math.ceil(vw / size / 2) + 2;
      const radY = Math.ceil(vh / size / 2) + 2;
      const factionColors = new Map(wState.factions.map((f) => [f.id, f.color]));
      const heroHex = wState.hero.hex;

      for (let dr = -radY; dr <= radY; dr++) {
        const r = centerSq.r + dr;
        for (let dq = -radX; dq <= radX; dq++) {
          const q = centerSq.q + dq;
          const p = hexToPixel(q, r, size);
          const sx = Math.round(p.x - camX + vw / 2 - size / 2);
          const sy = Math.round(p.y - camY + vh / 2 - size / 2);
          if (sx + size < 0 || sx > vw || sy + size < 0 || sy > vh) continue;

          const k = `${q},${r}`;
          const discovered = Boolean(wState.discovered[k]);
          const markedLabel = wState.markedHexes[k];
          const isAdj = hexDistance(heroHex, { q, r }) === 1;
          const isHover = hoverOverworldCoordRef.current?.q === q && hoverOverworldCoordRef.current?.r === r;

          if (!discovered) {
            ctx.fillStyle = markedLabel ? '#0c232a' : '#061217';
            ctx.fillRect(sx, sy, size, size);
            ctx.strokeStyle = markedLabel ? 'rgba(163, 230, 53, 0.45)' : 'rgba(45, 212, 191, 0.08)';
            ctx.lineWidth = 1;
            ctx.strokeRect(sx, sy, size, size);
            if (markedLabel) {
              ctx.fillStyle = '#a3e635';
              ctx.fillRect(sx + size / 2 - 3, sy + size / 2 - 3, 6, 6);
            }
            continue;
          }

          const tile = getHexTile(wState, q, r);
          const bInfo = BIOME_INFO[tile.biome];

          ctx.fillStyle = bInfo.fillHex;
          ctx.fillRect(sx, sy, size, size);

          const bSprite = BIOME_SPRITES[tile.biome];
          blitPixelSprite(
            ctx,
            bSprite.grid,
            bSprite.palette,
            `ow_bio_${tile.biome}`,
            sx + size / 2,
            sy + size / 2,
            size * 0.92,
            tile.site ? 0.3 : 0.85,
          );

          if (tile.isRoad) {
            ctx.fillStyle = '#f4a261';
            ctx.fillRect(sx + size / 2 - 3, sy + size - 7, 6, 3);
          }

          if (tile.controllingFactionId && factionColors.has(tile.controllingFactionId)) {
            ctx.strokeStyle = `${factionColors.get(tile.controllingFactionId)!}aa`;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(sx + 0.5, sy + 0.5, size - 1, size - 1);
          } else {
            ctx.strokeStyle = 'rgba(45, 212, 191, 0.18)';
            ctx.lineWidth = 1;
            ctx.strokeRect(sx + 0.5, sy + 0.5, size - 1, size - 1);
          }

          if (tile.site) {
            const sp = SITE_SPRITES[tile.site.type];
            blitPixelSprite(
              ctx,
              sp.grid,
              sp.palette,
              `ow_site_${tile.site.type}`,
              sx + size / 2,
              sy + size / 2 - 2,
              size * 0.84,
              1,
            );
            if (size >= 36) {
              ctx.font = '600 10px "JetBrains Mono", "Noto Sans TC", monospace';
              ctx.textAlign = 'center';
              const label = tile.site.name.slice(0, 6);
              const tw = ctx.measureText(label).width + 6;
              ctx.fillStyle = 'rgba(4, 13, 17, 0.92)';
              ctx.fillRect(sx + size / 2 - tw / 2, sy + size - 14, tw, 13);
              ctx.fillStyle = tile.site.type === 'titan_lair' ? '#ff8fa3' : '#e2f0ec';
              ctx.fillText(label, sx + size / 2, sy + size - 4);
            }
          }

          if (tile.activeWar) {
            blitPixelSprite(
              ctx,
              WAR_SABERS_SPRITE.grid,
              WAR_SABERS_SPRITE.palette,
              'ow_war',
              sx + size - 11,
              sy + 11,
              18,
              1,
            );
          }

          if (isAdj) {
            ctx.strokeStyle = isHover ? 'rgba(163, 230, 53, 0.98)' : 'rgba(163, 230, 53, 0.35)';
            ctx.lineWidth = isHover ? 2.5 : 1.5;
            ctx.strokeRect(sx + 1.5, sy + 1.5, size - 3, size - 3);
          }
        }
      }

      // Hero Sprite on Overworld
      const hp = hexToPixel(heroHex.q, heroHex.r, size);
      const hx = Math.round(hp.x - camX + vw / 2 - size / 2);
      const hy = Math.round(hp.y - camY + vh / 2 - size / 2);
      const heroSp = RACE_SPRITES[wState.hero.race];
      ctx.fillStyle = 'rgba(4, 13, 17, 0.75)';
      ctx.fillRect(hx + 2, hy + 2, size - 4, size - 4);
      blitPixelSprite(ctx, heroSp.grid, heroSp.palette, `ow_hero_${wState.hero.race}`, hx + size / 2, hy + size / 2, size * 0.82, 1);
      ctx.strokeStyle = `rgba(163, 230, 53, ${0.7 + pulse * 0.3})`;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(hx + 1, hy + 1, size - 2, size - 2);

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  if (!world) return null;

  const isLocal = world.viewMode === 'local' && Boolean(world.localZone);
  const zone = world.localZone;
  const hero = world.hero;
  const currentOverworldTile = getHexTile(world, hero.hex.q, hero.hex.r);

  const getLocalOrigin = () => {
    if (!containerRef.current || !zone) return { originX: 0, originY: 0, tSize: localZoomRef.current };
    const rect = containerRef.current.getBoundingClientRect();
    const tSize = localZoomRef.current;
    const mapW = zone.width * tSize;
    const mapH = zone.height * tSize;
    let originX = Math.round((rect.width - mapW) / 2);
    let originY = Math.round((rect.height - mapH) / 2);
    if (mapW > rect.width - 12) {
      originX = Math.round(Math.min(12, Math.max(rect.width - mapW - 12, rect.width / 2 - (zone.playerX + 0.5) * tSize)));
    }
    if (mapH > rect.height - 12) {
      originY = Math.round(Math.min(12, Math.max(rect.height - mapH - 12, rect.height / 2 - (zone.playerY + 0.5) * tSize)));
    }
    return { originX, originY, tSize };
  };

  const adjustZoom = (delta: number) => {
    if (isLocal) {
      const next = Math.max(20, Math.min(54, localZoomRef.current + delta));
      localZoomRef.current = next;
      setZoomUi(next);
    } else {
      const oldZ = overworldCamRef.current.zoom;
      const nextZ = Math.max(28, Math.min(72, oldZ + delta));
      const ratio = nextZ / oldZ;
      overworldCamRef.current.x *= ratio;
      overworldCamRef.current.y *= ratio;
      overworldCamRef.current.zoom = nextZ;
      setZoomUi(nextZ);
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()];
      pinchRef.current = {
        active: true,
        startDist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        startZoom: isLocal ? localZoomRef.current : overworldCamRef.current.zoom,
      };
      dragRef.current.active = false;
      dragRef.current.moved = true;
      return;
    }

    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      camX: overworldCamRef.current.x,
      camY: overworldCamRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pinchRef.current.active && pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (pinchRef.current.startDist > 10) {
        const next = Math.round(pinchRef.current.startZoom * (dist / pinchRef.current.startDist));
        if (isLocal) {
          localZoomRef.current = Math.max(20, Math.min(54, next));
          setZoomUi(localZoomRef.current);
        } else {
          overworldCamRef.current.zoom = Math.max(28, Math.min(72, next));
          setZoomUi(overworldCamRef.current.zoom);
        }
      }
      return;
    }

    if (!isLocal && dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 8) {
        dragRef.current.moved = true;
        overworldCamRef.current.x = dragRef.current.camX - dx;
        overworldCamRef.current.y = dragRef.current.camY - dy;
      }
    }

    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (isLocal && zone) {
      const { originX, originY, tSize } = getLocalOrigin();
      const tx = Math.floor((sx - originX) / tSize);
      const ty = Math.floor((sy - originY) / tSize);
      const actor = zone.actors.find((a) => a.alive && a.x === tx && a.y === ty);
      const prop: ZoneProp | undefined = zone.props.find((p) => p.x === tx && p.y === ty);
      if (actor) {
        setHoveredLocalLabel(`${actor.kind === 'enemy' ? '敵對：' : actor.kind === 'companion' ? '隨從：' : '居民：'}${actor.name}`);
      } else if (prop) {
        setHoveredLocalLabel(`${prop.label}${prop.used ? '（已探索）' : ''}`);
      } else {
        setHoveredLocalLabel(null);
      }
    } else {
      const wx = sx - rect.width / 2 + overworldCamRef.current.x;
      const wy = sy - rect.height / 2 + overworldCamRef.current.y;
      const h = pixelToHex(wx, wy, overworldCamRef.current.zoom);
      hoverOverworldCoordRef.current = h;
      setHoveredOverworld(world.discovered[coordKey(h)] ? getHexTile(world, h.q, h.r) : null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current.active = false;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;

    if (wasMoved || pointersRef.current.size > 0 || !containerRef.current) return;

    const rect = containerRef.current.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (isLocal && zone) {
      const { originX, originY, tSize } = getLocalOrigin();
      const tx = Math.floor((sx - originX) / tSize);
      const ty = Math.floor((sy - originY) / tSize);
      const dx = tx - zone.playerX;
      const dy = ty - zone.playerY;
      if (dx === 0 && dy === 0) {
        const tk = zone.tiles[tileIndex(zone.playerX, zone.playerY, zone.width)];
        if (tk === 'stairs_down') descendLocalStairs();
        else if (tk === 'stairs_up') ascendLocalStairs();
        return;
      }
      // Step 1 tile orthogonally in the tapped direction!
      if (Math.abs(dx) >= Math.abs(dy)) {
        stepLocal(dx > 0 ? 1 : -1, 0);
      } else {
        stepLocal(0, dy > 0 ? 1 : -1);
      }
    } else {
      const wx = sx - rect.width / 2 + overworldCamRef.current.x;
      const wy = sy - rect.height / 2 + overworldCamRef.current.y;
      const clicked = pixelToHex(wx, wy, overworldCamRef.current.zoom);
      if (clicked.q === hero.hex.q && clicked.r === hero.hex.r) {
        enterCurrentZone();
      } else if (hexDistance(hero.hex, clicked) === 1) {
        moveToHex(clicked);
      }
    }
  };

  const inspectedOverworld = hoveredOverworld ?? currentOverworldTile;
  const standingTile =
    isLocal && zone ? zone.tiles[tileIndex(zone.playerX, zone.playerY, zone.width)] : null;

  return (
    <div
      ref={containerRef}
      className="relative flex-1 h-full overflow-hidden select-none touch-none cursor-pointer"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={(e) => {
        e.preventDefault();
        adjustZoom(e.deltaY < 0 ? 4 : -4);
      }}
    >
      <canvas ref={canvasRef} className="w-full h-full block pixelated" />

      {/* Mobile Compact Vital Mini-HUD Strip (< lg) */}
      <div className="lg:hidden pointer-events-none absolute top-2 inset-x-2 flex justify-center">
        <div className="qud-panel px-3 py-1 text-[11px] font-numeric flex items-center gap-2.5 shadow-lg border-teal-400/50">
          <span className="text-lime-400 inline-flex items-center gap-0.5 font-bold">
            <Heart className="w-3 h-3" /> {hero.hp}/{hero.maxHp}
          </span>
          <span className="text-teal-300 inline-flex items-center gap-0.5">
            <Zap className="w-3 h-3" /> {hero.stamina}
          </span>
          <span className="text-fuchsia-400 inline-flex items-center gap-0.5">
            <Flame className="w-3 h-3" /> {hero.corruption}
          </span>
          <span className="text-[#f4a261] inline-flex items-center gap-0.5">
            <Coins className="w-3 h-3" /> {hero.gold}
          </span>
          <span className="text-teal-100 inline-flex items-center gap-0.5">
            <Utensils className="w-3 h-3" /> {hero.consumables.rations}
          </span>
        </div>
      </div>

      {/* Top-Left Zone / Overworld Readout */}
      <div className="pointer-events-none absolute top-11 lg:top-3 left-2.5 lg:left-3 qud-panel px-3 py-1.5 lg:px-3.5 lg:py-2 text-[11px] lg:text-xs max-w-[230px] lg:max-w-sm">
        {isLocal && zone ? (
          <>
            <div className="flex items-center gap-1.5 text-lime-300 font-numeric font-bold">
              <DoorOpen className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span className="truncate">{zone.title}</span>
            </div>
            <div className="text-[10px] text-teal-200/85 mt-0.5">{zone.subtitle}</div>
            {hoveredLocalLabel && (
              <div className="text-[11px] font-bold text-[#f4a261] mt-1 border-t border-teal-500/30 pt-1">
                ▸ {hoveredLocalLabel}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center gap-1.5 text-teal-300 font-numeric font-bold">
              <Compass className="w-3.5 h-3.5 text-lime-400 shrink-0" />
              <span className="truncate">{inspectedOverworld.regionName}</span>
              <span className="text-[10px] text-[#f4a261]">
                [{inspectedOverworld.q},{inspectedOverworld.r}]
              </span>
            </div>
            <div className="text-[#e2f0ec] mt-0.5">
              {BIOME_INFO[inspectedOverworld.biome].name} | T{inspectedOverworld.frontierTier}
              {inspectedOverworld.site && (
                <span className="text-lime-300 font-bold ml-1">
                  · {inspectedOverworld.site.name} ({SITE_TYPE_LABELS[inspectedOverworld.site.type].name})
                </span>
              )}
            </div>
          </>
        )}
      </div>

      {/* Top-Right Prominent World Map <-> Enter Building Toggle! */}
      <div
        className="absolute top-11 lg:top-3 right-2.5 lg:right-3 flex flex-col gap-1.5 items-end"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={toggleViewMode}
          className="qud-panel px-3 py-2 border-lime-400/70 text-lime-300 hover:bg-teal-950/80 text-xs font-numeric font-bold flex items-center gap-1.5 cursor-pointer shadow-lg"
        >
          {isLocal ? (
            <>
              <Globe className="w-4 h-4 text-teal-300" />
              <span>[M] 大世界地圖</span>
            </>
          ) : (
            <>
              <DoorOpen className="w-4 h-4 text-lime-400" />
              <span>[Enter] 踏入此區內部</span>
            </>
          )}
        </button>

        {onOpenAdventureTab && isLocal && currentOverworldTile.site && SITE_TYPE_LABELS[currentOverworldTile.site.type].category === 'settlement' && (
          <button
            type="button"
            onClick={onOpenAdventureTab}
            className="lg:hidden qud-panel px-2.5 py-1.5 border-[#f4a261]/70 text-[#f4a261] text-[11px] font-numeric font-bold cursor-pointer"
          >
            開啟聚落選單 →
          </button>
        )}
      </div>

      {/* Contextual Stairs Action Button when standing on > or < */}
      {isLocal && (standingTile === 'stairs_down' || standingTile === 'stairs_up') && (
        <div
          className="absolute bottom-14 lg:bottom-14 inset-x-3 flex justify-center pointer-events-none"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() =>
              standingTile === 'stairs_down' ? descendLocalStairs() : ascendLocalStairs()
            }
            className="pointer-events-auto px-5 py-2.5 bg-teal-400 text-[#051115] border-2 border-lime-300 font-numeric font-black text-sm shadow-xl flex items-center gap-2 cursor-pointer"
          >
            <ArrowDownUp className="w-4 h-4" />
            {standingTile === 'stairs_down'
              ? `踏下階梯 [>] 深入地下第 ${(zone?.depth ?? 0) + 1} 層（耗 1 火把）`
              : zone && zone.depth <= 1
                ? '沿階梯 [<] 重返地面'
                : `沿階梯 [<] 返回地下第 ${(zone?.depth ?? 2) - 1} 層`}
          </button>
        </div>
      )}

      {/* Classic 4-Way Caves of Qud D-Pad (Always ready on Mobile bottom-right; clean & thumb-sized!) */}
      <div
        className="lg:hidden absolute bottom-2.5 right-2.5 qud-panel p-1.5 grid grid-cols-3 gap-1 shadow-xl"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div />
        <button
          type="button"
          aria-label="向上移動"
          onClick={() => stepLocal(0, -1)}
          className="w-11 h-10 bg-[#040d11] border border-teal-400/55 text-lime-300 flex items-center justify-center active:bg-teal-400/35"
        >
          <ArrowUp className="w-5 h-5" />
        </button>
        <div />
        <button
          type="button"
          aria-label="向左移動"
          onClick={() => stepLocal(-1, 0)}
          className="w-11 h-10 bg-[#040d11] border border-teal-400/55 text-lime-300 flex items-center justify-center active:bg-teal-400/35"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          aria-label="互動階梯或切換視野"
          onClick={() => {
            if (!isLocal) enterCurrentZone();
            else if (standingTile === 'stairs_down') descendLocalStairs();
            else if (standingTile === 'stairs_up') ascendLocalStairs();
            else onOpenAdventureTab?.();
          }}
          className="w-11 h-10 bg-teal-400/20 border border-lime-400/70 text-[10px] font-numeric font-bold text-lime-200 flex items-center justify-center active:bg-lime-400/40"
        >
          {isLocal ? (standingTile === 'stairs_down' ? '下樓' : standingTile === 'stairs_up' ? '上樓' : '互動') : '進入'}
        </button>
        <button
          type="button"
          aria-label="向右移動"
          onClick={() => stepLocal(1, 0)}
          className="w-11 h-10 bg-[#040d11] border border-teal-400/55 text-lime-300 flex items-center justify-center active:bg-teal-400/35"
        >
          <ArrowRight className="w-5 h-5" />
        </button>
        <div />
        <button
          type="button"
          aria-label="向下移動"
          onClick={() => stepLocal(0, 1)}
          className="w-11 h-10 bg-[#040d11] border border-teal-400/55 text-lime-300 flex items-center justify-center active:bg-teal-400/35"
        >
          <ArrowDown className="w-5 h-5" />
        </button>
        <div />
      </div>

      {/* Bottom-Left Controls & Compact Legend */}
      <div
        className="absolute bottom-2.5 left-2.5 flex flex-col gap-1.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="hidden lg:flex qud-panel px-3 py-1.5 text-[11px] font-numeric text-teal-100/85 flex-wrap items-center gap-x-3 gap-y-1">
          <span>WASD / ↑↓←→ 四向移動</span>
          <span className="text-teal-600">|</span>
          <span className="text-lime-300">撞擊 NPC 交談・撞擊敵人進戰鬥畫面</span>
          <span className="text-teal-600">|</span>
          <span className="text-[#f4a261]">[M] 切換大世界 / 建築內部</span>
        </div>

        <div className="flex items-center gap-1.5">
          {!isLocal && (
            <button
              type="button"
              onClick={() => focusCameraOn(world.hero.hex)}
              className="qud-panel px-2.5 py-2 lg:py-1.5 text-xs text-lime-300 hover:border-lime-400 flex items-center gap-1 cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">定位</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => adjustZoom(4)}
            className="qud-panel p-2 lg:p-1.5 text-teal-300 hover:border-lime-400 cursor-pointer"
            title="放大"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => adjustZoom(-4)}
            className="qud-panel p-2 lg:p-1.5 text-teal-300 hover:border-lime-400 cursor-pointer"
            title="縮小"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="hidden sm:inline qud-panel px-2 py-1 text-[11px] font-numeric text-teal-400">
            {zoomUi}px
          </span>
        </div>
      </div>
    </div>
  );
}
