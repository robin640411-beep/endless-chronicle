import { useCallback, useEffect, useRef, useState } from 'react';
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
  Gamepad2,
  Globe,
  Heart,
  LocateFixed,
  MessageSquare,
  Package,
  Swords,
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
  hexLine,
  hexToPixel,
  pixelToHex,
} from '../engine/hexMath';
import { BIOME_INFO, SITE_TYPE_LABELS, getBaseBiome } from '../engine/regions';
import type { HexCoord, ResolvedHexTile, ZoneActor, ZoneProp } from '../engine/types';
import { getHexTile } from '../engine/worldGen';
import {
  findLocalZonePath,
  getAdjacentInteractables,
  tileIndex,
  type LocalPathPlan,
  type NearbyInteractable,
} from '../engine/zoneGen';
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

function getDefaultLocalZoom(): number {
  if (typeof window !== 'undefined' && window.innerWidth < 640) return 28;
  return 36;
}

function getDefaultOverworldZoom(): number {
  if (typeof window !== 'undefined' && window.innerWidth < 640) return 26;
  return 34;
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
  const overworldCamRef = useRef({ x: 0, y: 0, zoom: getDefaultOverworldZoom() });
  const localZoomRef = useRef(getDefaultLocalZoom());
  // Free 1-finger pan offset for Local Zone inspection (smoothly resets when hero moves)
  const localPanRef = useRef({ x: 0, y: 0 });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ active: boolean; startDist: number; startZoom: number }>({
    active: false,
    startDist: 0,
    startZoom: localZoomRef.current,
  });
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
    panX: number;
    panY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    camX: 0,
    camY: 0,
    panX: 0,
    panY: 0,
  });

  // Active Tap-to-Walk auto-path state (Local Zone BFS + Overworld orthogonal steps)
  const autoLocalPathRef = useRef<LocalPathPlan | null>(null);
  const autoOverworldPathRef = useRef<HexCoord[]>([]);
  const holdTimerRef = useRef<number | null>(null);
  const pointerSteppedRef = useRef(false);

  const [hoveredOverworld, setHoveredOverworld] = useState<ResolvedHexTile | null>(null);
  const [hoveredLocalLabel, setHoveredLocalLabel] = useState<string | null>(null);
  const [zoomUi, setZoomUi] = useState(localZoomRef.current);
  const [showDpad, setShowDpad] = useState(true);
  const [isAutoWalking, setIsAutoWalking] = useState(false);
  const [isLocalPanned, setIsLocalPanned] = useState(false);
  const hoverOverworldCoordRef = useRef<HexCoord | null>(null);

  const cancelAutoWalk = useCallback(() => {
    autoLocalPathRef.current = null;
    autoOverworldPathRef.current = [];
    setIsAutoWalking(false);
  }, []);

  const stopDpadHold = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearInterval(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopDpadHold();
    };
  }, [stopDpadHold]);

  const recenterLocalCamera = useCallback(() => {
    localPanRef.current = { x: 0, y: 0 };
    setIsLocalPanned(false);
  }, []);

  const manualStep = useCallback(
    (dx: number, dy: number) => {
      cancelAutoWalk();
      recenterLocalCamera();
      stepLocal(dx, dy);
    },
    [cancelAutoWalk, recenterLocalCamera, stepLocal],
  );

  // Start press-and-hold stepping on D-Pad
  const startDpadHold = (dx: number, dy: number) => {
    pointerSteppedRef.current = true;
    stopDpadHold();
    manualStep(dx, dy);
    holdTimerRef.current = window.setInterval(() => {
      const st = useGameStore.getState();
      if (
        !st.world ||
        st.world.worldMode !== 'adventuring' ||
        st.world.activeCombat ||
        st.world.activeDelve ||
        st.world.activeEncounter ||
        st.world.activeNpcId
      ) {
        stopDpadHold();
        return;
      }
      st.stepLocal(dx, dy);
    }, 155);
  };

  // Trigger interaction with a nearby NPC, Prop, Enemy, or Stairs!
  const triggerInteractable = useCallback(
    (item: NearbyInteractable) => {
      cancelAutoWalk();
      if (item.kind === 'stairs_down') {
        descendLocalStairs();
      } else if (item.kind === 'stairs_up') {
        ascendLocalStairs();
      } else {
        stepLocal(item.dx, item.dy);
      }
    },
    [ascendLocalStairs, cancelAutoWalk, descendLocalStairs, stepLocal],
  );

  useEffect(() => {
    if (!cameraTarget) return;
    const p = hexToPixel(cameraTarget.q, cameraTarget.r, overworldCamRef.current.zoom);
    overworldCamRef.current.x = p.x;
    overworldCamRef.current.y = p.y;
  }, [cameraTarget, cameraRequestNonce]);

  useEffect(() => {
    if (!world) return;
    if (world.viewMode === 'overworld') {
      const p = hexToPixel(world.hero.hex.q, world.hero.hex.r, overworldCamRef.current.zoom);
      overworldCamRef.current.x = p.x;
      overworldCamRef.current.y = p.y;
      setZoomUi(overworldCamRef.current.zoom);
    } else {
      setZoomUi(localZoomRef.current);
    }
  }, [world?.viewMode]);

  // Smooth Step-by-Step Auto-Walk Runner (95ms/step for Local Zone, 150ms/step for Overworld)
  useEffect(() => {
    if (!isAutoWalking) return;

    const timer = window.setInterval(() => {
      const st = useGameStore.getState();
      const w = st.world;
      if (
        !w ||
        w.worldMode !== 'adventuring' ||
        w.activeCombat ||
        w.activeDelve ||
        w.activeEncounter ||
        w.activeNpcId
      ) {
        cancelAutoWalk();
        return;
      }

      // Mode A: Local Zone BFS Auto-Walk (walks right next to NPC/Prop/Enemy or onto Floor/Stairs!)
      if (w.viewMode === 'local' && w.localZone && autoLocalPathRef.current) {
        let plan = autoLocalPathRef.current;
        const zone = w.localZone;

        // If tracking a moving NPC or Enemy, dynamically follow its latest tile!
        if (plan.targetId && (plan.targetKind === 'npc' || plan.targetKind === 'enemy')) {
          const tracked = zone.actors.find((a) => a.id === plan.targetId && a.alive);
          if (!tracked) {
            cancelAutoWalk();
            return;
          }
          const distNow = Math.abs(zone.playerX - tracked.x) + Math.abs(zone.playerY - tracked.y);
          if (distNow === 1) {
            // Arrived right beside the target! Stop cleanly so Nearby Interact Bar glows ready.
            cancelAutoWalk();
            return;
          }
          if (tracked.x !== plan.targetX || tracked.y !== plan.targetY) {
            const replanned = findLocalZonePath(zone, tracked.x, tracked.y);
            if (!replanned || replanned.steps.length === 0) {
              cancelAutoWalk();
              return;
            }
            plan = replanned;
            autoLocalPathRef.current = replanned;
          }
        }

        if (plan.steps.length === 0) {
          cancelAutoWalk();
          return;
        }

        const nextStep = plan.steps[0];
        const dx = nextStep.x - zone.playerX;
        const dy = nextStep.y - zone.playerY;

        if (Math.abs(dx) + Math.abs(dy) !== 1) {
          const replanned = findLocalZonePath(zone, plan.targetX, plan.targetY);
          if (!replanned || replanned.steps.length === 0) {
            cancelAutoWalk();
            return;
          }
          autoLocalPathRef.current = replanned;
          return;
        }

        const prevX = zone.playerX;
        const prevY = zone.playerY;
        const prevZoneKey = zone.zoneKey;
        const wasClosedDoor = zone.tiles[tileIndex(nextStep.x, nextStep.y, zone.width)] === 'door_closed';

        // Gently pull pan offset back toward player as hero walks
        localPanRef.current.x *= 0.65;
        localPanRef.current.y *= 0.65;
        if (Math.hypot(localPanRef.current.x, localPanRef.current.y) < 3) {
          localPanRef.current = { x: 0, y: 0 };
          setIsLocalPanned(false);
        }

        st.stepLocal(dx, dy);

        const after = useGameStore.getState().world;
        if (
          !after ||
          after.viewMode !== 'local' ||
          !after.localZone ||
          after.localZone.zoneKey !== prevZoneKey ||
          after.activeCombat ||
          after.activeEncounter ||
          after.activeNpcId
        ) {
          cancelAutoWalk();
          return;
        }

        const afterZone = after.localZone;
        if (afterZone.playerX === nextStep.x && afterZone.playerY === nextStep.y) {
          plan.steps.shift();
          if (plan.steps.length === 0) {
            cancelAutoWalk();
          }
        } else if (wasClosedDoor && afterZone.tiles[tileIndex(nextStep.x, nextStep.y, afterZone.width)] === 'door_open') {
          // Door just opened cleanly! Next tick will step right through it.
        } else if (afterZone.playerX === prevX && afterZone.playerY === prevY) {
          // Something stepped onto our path (e.g. a wandering NPC) -> replan around them once!
          const replanned = findLocalZonePath(afterZone, plan.targetX, plan.targetY);
          if (replanned && replanned.steps.length > 0) {
            autoLocalPathRef.current = replanned;
          } else {
            cancelAutoWalk();
          }
        }
        return;
      }

      // Mode B: Overworld Tap-to-Walk Stepper
      if (w.viewMode === 'overworld' && autoOverworldPathRef.current.length > 0) {
        const nextHex = autoOverworldPathRef.current.shift()!;
        if (hexDistance(w.hero.hex, nextHex) === 1) {
          st.moveToHex(nextHex);
        } else {
          cancelAutoWalk();
          return;
        }
        if (autoOverworldPathRef.current.length === 0) {
          cancelAutoWalk();
        }
        return;
      }

      cancelAutoWalk();
    }, 95);

    return () => window.clearInterval(timer);
  }, [isAutoWalking, cancelAutoWalk]);

  // Pure 4-Way Keyboard Controls (WASD / Arrow Keys / M = World Map / Enter or Space = Smart Interact)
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
        manualStep(0, -1);
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        e.preventDefault();
        manualStep(0, 1);
      } else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        e.preventDefault();
        manualStep(-1, 0);
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        e.preventDefault();
        manualStep(1, 0);
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        cancelAutoWalk();
        st.toggleViewMode();
      } else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        cancelAutoWalk();
        if (st.world.viewMode === 'overworld') {
          st.enterCurrentZone();
        } else if (st.world.localZone) {
          const nearby = getAdjacentInteractables(st.world.localZone);
          if (nearby.length > 0) {
            triggerInteractable(nearby[0]);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cancelAutoWalk, manualStep, triggerInteractable]);

  const computeLocalOrigin = useCallback((vw: number, vh: number, zone: NonNullable<NonNullable<typeof world>['localZone']>) => {
    const tSize = localZoomRef.current;
    const mapW = zone.width * tSize;
    const mapH = zone.height * tSize;

    let originX = Math.round((vw - mapW) / 2);
    let originY = Math.round((vh - mapH) / 2);
    if (mapW > vw - 16) {
      const base = vw / 2 - (zone.playerX + 0.5) * tSize;
      const panned = base + localPanRef.current.x;
      originX = Math.round(Math.min(16, Math.max(vw - mapW - 16, panned)));
    }
    if (mapH > vh - 16) {
      const base = vh / 2 - (zone.playerY + 0.5) * tSize;
      const panned = base + localPanRef.current.y;
      originY = Math.round(Math.min(16, Math.max(vh - mapH - 16, panned)));
    }
    return { originX, originY, tSize, mapW, mapH };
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

      ctx.fillStyle = '#040c10';
      ctx.fillRect(0, 0, vw, vh);

      // ==================== RENDER MODE A: WALKABLE LOCAL ZONE ====================
      if (wState.viewMode === 'local' && wState.localZone) {
        const zone = wState.localZone;
        const { originX, originY, tSize, mapW, mapH } = computeLocalOrigin(vw, vh, zone);
        const sightRadius = zone.depth === 0 ? 11 : wState.hero.consumables.torch > 0 ? 6 : 3;

        ctx.strokeStyle = zone.hasWarScars ? 'rgba(232, 122, 93, 0.55)' : 'rgba(45, 212, 191, 0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(originX - 2, originY - 2, mapW + 4, mapH + 4);

        // 1. Terrain & Architecture Tiles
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

            ctx.strokeStyle = 'rgba(45, 212, 191, 0.05)';
            ctx.lineWidth = 1;
            ctx.strokeRect(sx, sy, tSize, tSize);
          }
        }

        // 2. Render Planned Auto-Walk Breadcrumb Path + Target Reticle!
        const plan = autoLocalPathRef.current;
        if (plan) {
          for (let i = 0; i < plan.steps.length; i++) {
            const step = plan.steps[i];
            const sx = originX + step.x * tSize;
            const sy = originY + step.y * tSize;
            const isLast = i === plan.steps.length - 1;
            ctx.fillStyle = isLast ? 'rgba(163, 230, 53, 0.88)' : 'rgba(45, 212, 191, 0.65)';
            const dot = isLast ? 6 : 4;
            ctx.fillRect(sx + tSize / 2 - dot / 2, sy + tSize / 2 - dot / 2, dot, dot);
          }
          // Highlight the tapped NPC/Prop/Enemy/Tile destination
          const tx = originX + plan.targetX * tSize;
          const ty = originY + plan.targetY * tSize;
          ctx.strokeStyle =
            plan.targetKind === 'enemy'
              ? `rgba(255, 77, 109, ${0.65 + pulse * 0.35})`
              : `rgba(163, 230, 53, ${0.65 + pulse * 0.35})`;
          ctx.lineWidth = 2;
          ctx.strokeRect(tx + 1, ty + 1, tSize - 2, tSize - 2);
        }

        // 3. Interactive Props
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
          const isAdj = Math.abs(prop.x - zone.playerX) + Math.abs(prop.y - zone.playerY) === 1;
          if (isAdj || (!prop.used && (prop.kind === 'chest' || prop.kind === 'war_cache' || prop.kind === 'lore_tablet' || prop.kind === 'sarcophagus'))) {
            ctx.strokeStyle = isAdj
              ? `rgba(163, 230, 53, ${0.7 + pulse * 0.3})`
              : `rgba(163, 230, 53, ${0.35 + pulse * 0.4})`;
            ctx.lineWidth = isAdj ? 2 : 1.4;
            ctx.strokeRect(sx + 1, sy + 1, tSize - 2, tSize - 2);
          }
        }

        // 4. Living Wandering NPCs, Following Companions & Patrolling Monsters
        for (const actor of zone.actors) {
          if (!actor.alive) continue;
          const dist = Math.hypot(actor.x - zone.playerX, actor.y - zone.playerY);
          const idx = tileIndex(actor.x, actor.y, zone.width);
          if (!zone.explored[idx]) continue;
          if (actor.kind === 'enemy' && dist > sightRadius + 0.5) continue;

          const sx = originX + actor.x * tSize;
          const sy = originY + actor.y * tSize;
          const isAdj = Math.abs(actor.x - zone.playerX) + Math.abs(actor.y - zone.playerY) === 1;

          if (actor.kind === 'npc' && actor.race) {
            const sp = RACE_SPRITES[actor.race];
            blitPixelSprite(ctx, sp.grid, sp.palette, `zn_race_${actor.race}`, sx + tSize / 2, sy + tSize / 2, tSize * 0.95, 1);
            ctx.fillStyle = '#2dd4bf';
            ctx.fillRect(sx + tSize - 6, sy + 2, 4, 4);
            if (isAdj) {
              ctx.strokeStyle = `rgba(45, 212, 191, ${0.7 + pulse * 0.3})`;
              ctx.lineWidth = 2;
              ctx.strokeRect(sx + 1, sy + 1, tSize - 2, tSize - 2);
            }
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
            ctx.lineWidth = isAdj || actor.isBoss ? 2.2 : 1.4;
            ctx.strokeRect(sx + 1, sy + 1, tSize - 2, tSize - 2);
          }
        }

        // 5. Player Hero Sprite with Qud Lime Reticle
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

      // ==================== RENDER MODE B: INFINITE CONTINENTAL OVERWORLD MAP ====================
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
            // Render infinite uncharted continental biome relief (Caves of Qud dark-atlas cartography!)
            const ub = getBaseBiome(wState.seed, q, r);
            const ubInfo = BIOME_INFO[ub.biome];
            ctx.fillStyle = ubInfo.fillHex;
            ctx.fillRect(sx, sy, size, size);
            // Muted ancient-atlas fog veil so explored lands shine brightly by contrast
            ctx.fillStyle = markedLabel ? 'rgba(12, 35, 42, 0.45)' : 'rgba(4, 11, 15, 0.62)';
            ctx.fillRect(sx, sy, size, size);

            if (size >= 20) {
              const ubSp = BIOME_SPRITES[ub.biome];
              blitPixelSprite(
                ctx,
                ubSp.grid,
                ubSp.palette,
                `ow_ubio_${ub.biome}`,
                sx + size / 2,
                sy + size / 2,
                size * 0.86,
                0.22,
              );
            }

            ctx.strokeStyle = markedLabel ? 'rgba(163, 230, 53, 0.65)' : 'rgba(45, 212, 191, 0.1)';
            ctx.lineWidth = markedLabel ? 1.5 : 1;
            ctx.strokeRect(sx + 0.5, sy + 0.5, size - 1, size - 1);

            if (markedLabel) {
              ctx.fillStyle = `rgba(163, 230, 53, ${0.65 + pulse * 0.35})`;
              ctx.fillRect(sx + size / 2 - 4, sy + size / 2 - 4, 8, 8);
            }
            continue;
          }

          const tile = getHexTile(wState, q, r);
          const bInfo = BIOME_INFO[tile.biome];

          ctx.fillStyle = bInfo.fillHex;
          ctx.fillRect(sx, sy, size, size);

          if (size >= 16) {
            const bSprite = BIOME_SPRITES[tile.biome];
            blitPixelSprite(
              ctx,
              bSprite.grid,
              bSprite.palette,
              `ow_bio_${tile.biome}`,
              sx + size / 2,
              sy + size / 2,
              size * 0.92,
              tile.site ? 0.28 : 0.85,
            );
          }

          // Sprawling Faction Realm Color Wash & Borders!
          if (tile.controllingFactionId && factionColors.has(tile.controllingFactionId)) {
            const fCol = factionColors.get(tile.controllingFactionId)!;
            ctx.fillStyle = `${fCol}22`;
            ctx.fillRect(sx, sy, size, size);
            ctx.strokeStyle = `${fCol}99`;
            ctx.lineWidth = size >= 24 ? 1.4 : 1;
            ctx.strokeRect(sx + 0.5, sy + 0.5, size - 1, size - 1);
          } else {
            ctx.strokeStyle = 'rgba(45, 212, 191, 0.16)';
            ctx.lineWidth = 1;
            ctx.strokeRect(sx + 0.5, sy + 0.5, size - 1, size - 1);
          }

          if (tile.isRoad) {
            ctx.fillStyle = '#f4a261';
            const rw = Math.max(3, Math.round(size * 0.18));
            ctx.fillRect(sx + size / 2 - rw / 2, sy + size / 2 - rw / 2, rw, rw);
          }

          if (tile.site) {
            const sp = SITE_SPRITES[tile.site.type];
            blitPixelSprite(
              ctx,
              sp.grid,
              sp.palette,
              `ow_site_${tile.site.type}`,
              sx + size / 2,
              sy + size / 2 - (size >= 30 ? 2 : 0),
              Math.max(12, size * 0.86),
              1,
            );
            const showLabel =
              size >= 30 ||
              (size >= 20 && (tile.site.type === 'citadel' || tile.site.type === 'titan_lair' || tile.site.type === 'corrupted_citadel'));
            if (showLabel) {
              ctx.font = `600 ${size >= 30 ? 10 : 9}px "JetBrains Mono", "Noto Sans TC", monospace`;
              ctx.textAlign = 'center';
              const label = tile.site.name.slice(0, size >= 30 ? 6 : 4);
              const tw = ctx.measureText(label).width + 6;
              ctx.fillStyle = 'rgba(4, 13, 17, 0.92)';
              ctx.fillRect(sx + size / 2 - tw / 2, sy + size - 13, tw, 12);
              ctx.fillStyle =
                tile.site.type === 'titan_lair' || tile.site.type === 'corrupted_citadel'
                  ? '#ff8fa3'
                  : tile.site.type === 'citadel'
                    ? '#a3e635'
                    : '#e2f0ec';
              ctx.fillText(label, sx + size / 2, sy + size - 4);
            }
          }

          if (tile.activeWar) {
            blitPixelSprite(
              ctx,
              WAR_SABERS_SPRITE.grid,
              WAR_SABERS_SPRITE.palette,
              'ow_war',
              sx + size - Math.max(6, size * 0.26),
              sy + Math.max(6, size * 0.26),
              Math.max(12, size * 0.45),
              1,
            );
          }

          if (isAdj) {
            ctx.strokeStyle = isHover ? 'rgba(163, 230, 53, 0.98)' : 'rgba(163, 230, 53, 0.4)';
            ctx.lineWidth = isHover ? 2.5 : 1.5;
            ctx.strokeRect(sx + 1.5, sy + 1.5, size - 3, size - 3);
          }
        }
      }

      // Draw Overworld Auto-Walk Dots
      for (const hStep of autoOverworldPathRef.current) {
        const sp = hexToPixel(hStep.q, hStep.r, size);
        const sx = Math.round(sp.x - camX + vw / 2);
        const sy = Math.round(sp.y - camY + vh / 2);
        ctx.fillStyle = 'rgba(163, 230, 53, 0.85)';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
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
  }, [computeLocalOrigin]);

  if (!world) return null;

  const isLocal = world.viewMode === 'local' && Boolean(world.localZone);
  const zone = world.localZone;
  const hero = world.hero;
  const currentOverworldTile = getHexTile(world, hero.hex.q, hero.hex.r);
  const nearbyInteractables = isLocal && zone ? getAdjacentInteractables(zone) : [];
  const primaryNearby = nearbyInteractables[0] ?? null;

  const adjustZoom = (delta: number) => {
    if (isLocal) {
      const next = Math.max(18, Math.min(54, localZoomRef.current + delta));
      localZoomRef.current = next;
      setZoomUi(next);
    } else {
      const oldZ = overworldCamRef.current.zoom;
      const nextZ = Math.max(14, Math.min(64, oldZ + delta));
      const ratio = nextZ / oldZ;
      overworldCamRef.current.x *= ratio;
      overworldCamRef.current.y *= ratio;
      overworldCamRef.current.zoom = nextZ;
      setZoomUi(nextZ);
    }
  };

  const toggleContinentalZoom = () => {
    const oldZ = overworldCamRef.current.zoom;
    const nextZ = oldZ <= 20 ? getDefaultOverworldZoom() : 16;
    const ratio = nextZ / oldZ;
    overworldCamRef.current.x *= ratio;
    overworldCamRef.current.y *= ratio;
    overworldCamRef.current.zoom = nextZ;
    setZoomUi(nextZ);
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
      panX: localPanRef.current.x,
      panY: localPanRef.current.y,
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
          localZoomRef.current = Math.max(18, Math.min(54, next));
          setZoomUi(localZoomRef.current);
        } else {
          const oldZ = overworldCamRef.current.zoom;
          const clamped = Math.max(14, Math.min(64, next));
          const ratio = clamped / oldZ;
          overworldCamRef.current.x *= ratio;
          overworldCamRef.current.y *= ratio;
          overworldCamRef.current.zoom = clamped;
          setZoomUi(clamped);
        }
      }
      return;
    }

    // Free 1-finger panning in BOTH Local Zone AND Overworld!
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 10) {
        dragRef.current.moved = true;
        if (isLocal && zone && containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          const tSize = localZoomRef.current;
          const maxPanX = Math.max(0, zone.width * tSize - rect.width + 64);
          const maxPanY = Math.max(0, zone.height * tSize - rect.height + 64);
          localPanRef.current = {
            x: Math.max(-maxPanX, Math.min(maxPanX, dragRef.current.panX + dx)),
            y: Math.max(-maxPanY, Math.min(maxPanY, dragRef.current.panY + dy)),
          };
          setIsLocalPanned(true);
        } else {
          overworldCamRef.current.x = dragRef.current.camX - dx;
          overworldCamRef.current.y = dragRef.current.camY - dy;
        }
      }
    }

    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (isLocal && zone) {
      const { originX, originY, tSize } = computeLocalOrigin(rect.width, rect.height, zone);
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
      const { originX, originY, tSize } = computeLocalOrigin(rect.width, rect.height, zone);
      const tx = Math.floor((sx - originX) / tSize);
      const ty = Math.floor((sy - originY) / tSize);

      // Tapped outside the map frame -> cross edge if standing near border, otherwise cancel walk
      if (tx < 0 || tx >= zone.width || ty < 0 || ty >= zone.height) {
        if (zone.depth === 0) {
          const dx = tx < 0 ? -1 : tx >= zone.width ? 1 : 0;
          const dy = ty < 0 ? -1 : ty >= zone.height ? 1 : 0;
          if (dx !== 0 || dy !== 0) {
            manualStep(dx !== 0 ? dx : 0, dx === 0 ? dy : 0);
          }
        }
        return;
      }

      // Tapped own hero tile -> interact with standing stairs or stop auto-walk
      if (tx === zone.playerX && ty === zone.playerY) {
        cancelAutoWalk();
        const tk = zone.tiles[tileIndex(zone.playerX, zone.playerY, zone.width)];
        if (tk === 'stairs_down') descendLocalStairs();
        else if (tk === 'stairs_up') ascendLocalStairs();
        return;
      }

      // 4-Way BFS Pathfinding!
      // Tapping an NPC/Prop/Enemy:
      //  - If ALREADY standing right next to it -> interact immediately!
      //  - If further away -> auto-walk smoothly right up next to it!
      const plan = findLocalZonePath(zone, tx, ty);
      if (!plan) {
        // Fallback: if tapped beyond fog-of-war or unreachable wall, take 1 directional step toward tap
        const dx = tx - zone.playerX;
        const dy = ty - zone.playerY;
        if (Math.abs(dx) >= Math.abs(dy)) manualStep(dx > 0 ? 1 : -1, 0);
        else manualStep(0, dy > 0 ? 1 : -1);
        return;
      }

      if (plan.alreadyAdjacent) {
        cancelAutoWalk();
        if (plan.targetKind === 'npc' || plan.targetKind === 'prop' || plan.targetKind === 'enemy') {
          stepLocal(plan.targetX - zone.playerX, plan.targetY - zone.playerY);
        } else if (plan.targetKind === 'stairs') {
          const tk = zone.tiles[tileIndex(zone.playerX, zone.playerY, zone.width)];
          if (tk === 'stairs_down') descendLocalStairs();
          else if (tk === 'stairs_up') ascendLocalStairs();
        }
        return;
      }

      if (plan.steps.length === 1 && plan.targetKind === 'tile') {
        cancelAutoWalk();
        stepLocal(plan.steps[0].x - zone.playerX, plan.steps[0].y - zone.playerY);
        return;
      }

      // Start smooth step-by-step auto-walk right up next to the target!
      autoLocalPathRef.current = plan;
      setIsAutoWalking(true);
    } else {
      const wx = sx - rect.width / 2 + overworldCamRef.current.x;
      const wy = sy - rect.height / 2 + overworldCamRef.current.y;
      const clicked = pixelToHex(wx, wy, overworldCamRef.current.zoom);
      if (clicked.q === hero.hex.q && clicked.r === hero.hex.r) {
        cancelAutoWalk();
        enterCurrentZone();
      } else if (hexDistance(hero.hex, clicked) === 1) {
        cancelAutoWalk();
        moveToHex(clicked);
      } else if (hexDistance(hero.hex, clicked) <= 24) {
        // Tap ANYWHERE across the continent (charted or uncharted!) to auto-march there!
        const line = hexLine(hero.hex, clicked).slice(1);
        if (line.length > 0) {
          autoOverworldPathRef.current = line;
          setIsAutoWalking(true);
        }
      }
    }
  };

  const inspectedOverworld = hoveredOverworld ?? currentOverworldTile;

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
      <div className="lg:hidden pointer-events-none absolute top-1.5 inset-x-2 flex justify-center">
        <div className="qud-panel px-2.5 py-1 text-[11px] font-numeric flex items-center gap-2 shadow-lg border-teal-400/50">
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

      {/* Top-Left Compact Zone / Overworld Readout */}
      <div className="pointer-events-none absolute top-9 lg:top-3 left-2 lg:left-3 qud-panel px-2.5 py-1 lg:px-3.5 lg:py-2 text-[11px] lg:text-xs max-w-[54vw] lg:max-w-sm">
        {isLocal && zone ? (
          <>
            <div className="flex items-center gap-1.5 text-lime-300 font-numeric font-bold">
              <DoorOpen className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span className="truncate">{zone.title}</span>
            </div>
            <div className="hidden sm:block text-[10px] text-teal-200/85 mt-0.5">{zone.subtitle}</div>
            {hoveredLocalLabel && (
              <div className="text-[11px] font-bold text-[#f4a261] mt-0.5 border-t border-teal-500/30 pt-0.5 truncate">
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
            <div className="text-[#e2f0ec] mt-0.5 truncate">
              {BIOME_INFO[inspectedOverworld.biome].name} | T{inspectedOverworld.frontierTier}
              {inspectedOverworld.site && (
                <span className="text-lime-300 font-bold ml-1">
                  · {inspectedOverworld.site.name}
                </span>
              )}
            </div>
            <div className="text-[10px] text-teal-400/90 font-numeric mt-0.5">
              已探明 {Object.keys(world.discovered).length} 格・無限邊疆串流
            </div>
          </>
        )}
      </div>

      {/* Top-Right World Map <-> Enter Building Toggle */}
      <div
        className="absolute top-9 lg:top-3 right-2 lg:right-3 flex flex-col gap-1 items-end"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={() => {
            cancelAutoWalk();
            toggleViewMode();
          }}
          className="qud-panel px-2.5 py-1.5 lg:px-3 lg:py-2 border-lime-400/70 text-lime-300 hover:bg-teal-950/80 text-[11px] lg:text-xs font-numeric font-bold flex items-center gap-1.5 cursor-pointer shadow-lg"
        >
          {isLocal ? (
            <>
              <Globe className="w-3.5 h-3.5 lg:w-4 lg:h-4 text-teal-300" />
              <span>[M] 大世界地圖</span>
            </>
          ) : (
            <>
              <DoorOpen className="w-3.5 h-3.5 lg:w-4 lg:h-4 text-lime-400" />
              <span>[Enter] 踏入此區內部</span>
            </>
          )}
        </button>

        {onOpenAdventureTab && isLocal && currentOverworldTile.site && SITE_TYPE_LABELS[currentOverworldTile.site.type].category === 'settlement' && (
          <button
            type="button"
            onClick={onOpenAdventureTab}
            className="lg:hidden qud-panel px-2.5 py-1 border-[#f4a261]/70 text-[#f4a261] text-[10px] font-numeric font-bold cursor-pointer"
          >
            聚落選單 →
          </button>
        )}
      </div>

      {/* CONTEXTUAL NEARBY INTERACT BAR (Appears whenever standing next to NPC, Forge, Chest, Stairs, or Enemy!) */}
      {isLocal && nearbyInteractables.length > 0 && (
        <div
          className={`absolute left-2.5 ${showDpad ? 'right-40 lg:right-3' : 'right-2.5'} bottom-14 lg:bottom-14 flex flex-wrap gap-1.5 items-center pointer-events-none`}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {nearbyInteractables.map((item) => {
            const isEnemy = item.kind === 'enemy';
            const isStairs = item.kind === 'stairs_down' || item.kind === 'stairs_up';
            const isNpc = item.kind === 'npc';
            const btnStyle = isEnemy
              ? 'bg-[#2a0b14]/95 border-[#ff4d6d] text-[#ffd6de]'
              : isStairs
                ? 'bg-teal-400 text-[#051115] border-lime-300 font-black'
                : isNpc
                  ? 'bg-[#08222a]/95 border-teal-400 text-teal-100'
                  : 'bg-[#102818]/95 border-lime-400 text-lime-200';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => triggerInteractable(item)}
                className={`pointer-events-auto px-3 py-2 border-2 text-xs font-numeric font-bold shadow-xl flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform ${btnStyle}`}
              >
                {isEnemy ? (
                  <Swords className="w-3.5 h-3.5 text-[#ff4d6d] shrink-0" />
                ) : isStairs ? (
                  <ArrowDownUp className="w-3.5 h-3.5 shrink-0" />
                ) : isNpc ? (
                  <MessageSquare className="w-3.5 h-3.5 text-teal-300 shrink-0" />
                ) : (
                  <Package className="w-3.5 h-3.5 text-lime-400 shrink-0" />
                )}
                <span className="truncate max-w-[170px]">
                  【{item.actionText}】{item.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Upgraded Mobile Press-and-Hold 4-Way D-Pad + Smart Interact Center (Toggleable!) */}
      {showDpad && (
        <div
          className="lg:hidden absolute bottom-2 right-2 bg-[#061317]/88 border border-teal-400/55 p-1.5 grid grid-cols-3 gap-1 shadow-xl backdrop-blur-[2px]"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div />
          <button
            type="button"
            aria-label="向上移動"
            onPointerDown={(e) => {
              e.preventDefault();
              startDpadHold(0, -1);
            }}
            onPointerUp={stopDpadHold}
            onPointerCancel={stopDpadHold}
            onPointerLeave={stopDpadHold}
            onClick={() => {
              if (pointerSteppedRef.current) {
                pointerSteppedRef.current = false;
                return;
              }
              manualStep(0, -1);
            }}
            className="w-11 h-11 bg-[#040d11]/95 border border-teal-400/55 text-lime-300 flex items-center justify-center active:bg-teal-400/40"
          >
            <ArrowUp className="w-5 h-5" />
          </button>
          <div />
          <button
            type="button"
            aria-label="向左移動"
            onPointerDown={(e) => {
              e.preventDefault();
              startDpadHold(-1, 0);
            }}
            onPointerUp={stopDpadHold}
            onPointerCancel={stopDpadHold}
            onPointerLeave={stopDpadHold}
            onClick={() => {
              if (pointerSteppedRef.current) {
                pointerSteppedRef.current = false;
                return;
              }
              manualStep(-1, 0);
            }}
            className="w-11 h-11 bg-[#040d11]/95 border border-teal-400/55 text-lime-300 flex items-center justify-center active:bg-teal-400/40"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label="互動階梯或切換視野"
            onClick={() => {
              cancelAutoWalk();
              if (!isLocal) {
                enterCurrentZone();
              } else if (primaryNearby) {
                triggerInteractable(primaryNearby);
              } else {
                onOpenAdventureTab?.();
              }
            }}
            className={`w-11 h-11 border text-[11px] font-numeric font-black flex items-center justify-center active:bg-lime-400/40 ${
              primaryNearby
                ? primaryNearby.kind === 'enemy'
                  ? 'bg-[#ff4d6d]/25 border-[#ff4d6d] text-[#ffd6de]'
                  : 'bg-lime-400/25 border-lime-300 text-lime-200 animate-pulse'
                : 'bg-teal-400/15 border-teal-400/60 text-teal-200'
            }`}
          >
            {!isLocal ? '進入' : primaryNearby ? primaryNearby.actionText.slice(0, 2) : '互動'}
          </button>
          <button
            type="button"
            aria-label="向右移動"
            onPointerDown={(e) => {
              e.preventDefault();
              startDpadHold(1, 0);
            }}
            onPointerUp={stopDpadHold}
            onPointerCancel={stopDpadHold}
            onPointerLeave={stopDpadHold}
            onClick={() => {
              if (pointerSteppedRef.current) {
                pointerSteppedRef.current = false;
                return;
              }
              manualStep(1, 0);
            }}
            className="w-11 h-11 bg-[#040d11]/95 border border-teal-400/55 text-lime-300 flex items-center justify-center active:bg-teal-400/40"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          <div />
          <button
            type="button"
            aria-label="向下移動"
            onPointerDown={(e) => {
              e.preventDefault();
              startDpadHold(0, 1);
            }}
            onPointerUp={stopDpadHold}
            onPointerCancel={stopDpadHold}
            onPointerLeave={stopDpadHold}
            onClick={() => {
              if (pointerSteppedRef.current) {
                pointerSteppedRef.current = false;
                return;
              }
              manualStep(0, 1);
            }}
            className="w-11 h-11 bg-[#040d11]/95 border border-teal-400/55 text-lime-300 flex items-center justify-center active:bg-teal-400/40"
          >
            <ArrowDown className="w-5 h-5" />
          </button>
          <div />
        </div>
      )}

      {/* Bottom-Left Controls & Compact Legend */}
      <div
        className="absolute bottom-2 left-2 flex flex-col gap-1.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="hidden lg:flex qud-panel px-3 py-1.5 text-[11px] font-numeric text-teal-100/85 flex-wrap items-center gap-x-3 gap-y-1">
          <span>點目標自動走到旁邊・WASD / ↑↓←→ 四向移動</span>
          <span className="text-teal-600">|</span>
          <span className="text-lime-300">靠近 NPC／設施／敵人按 [Enter] 或點擊互動列</span>
          <span className="text-teal-600">|</span>
          <span className="text-[#f4a261]">[M] 切換大世界 / 建築內部</span>
        </div>

        <div className="flex items-center gap-1.5">
          {(!isLocal || isLocalPanned) && (
            <button
              type="button"
              onClick={() => {
                if (isLocal) recenterLocalCamera();
                else focusCameraOn(world.hero.hex);
              }}
              className="qud-panel px-2.5 py-2 lg:py-1.5 text-xs text-lime-300 hover:border-lime-400 flex items-center gap-1 cursor-pointer"
              title="回到主角位置"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">定位</span>
            </button>
          )}
          {!isLocal && (
            <button
              type="button"
              onClick={toggleContinentalZoom}
              className="qud-panel px-2.5 py-2 lg:py-1.5 text-[11px] font-numeric font-bold text-teal-200 hover:border-lime-400 flex items-center gap-1 cursor-pointer"
              title="一鍵切換大陸全覽視野"
            >
              <Globe className="w-3.5 h-3.5 text-lime-400" />
              <span>{overworldCamRef.current.zoom <= 20 ? '拉近' : '大陸全覽'}</span>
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
          <button
            type="button"
            onClick={() => setShowDpad((v) => !v)}
            className={`lg:hidden qud-panel px-2 py-2 text-[11px] font-numeric flex items-center gap-1 cursor-pointer ${
              showDpad ? 'border-lime-400/70 text-lime-300' : 'text-teal-300'
            }`}
            title="顯示／隱藏方向鍵（可純點地圖自動尋路）"
          >
            <Gamepad2 className="w-3.5 h-3.5" />
            <span>{showDpad ? '藏鍵' : '方向鍵'}</span>
          </button>
          <span className="hidden sm:inline qud-panel px-2 py-1 text-[11px] font-numeric text-teal-400">
            {zoomUi}px
          </span>
        </div>
      </div>
    </div>
  );
}
