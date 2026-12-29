import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Coins,
  Compass,
  DoorOpen,
  Flame,
  Globe,
  Heart,
  LocateFixed,
  MapPin,
  MessageSquare,
  Navigation,
  Package,
  Sparkles,
  Square,
  Swords,
  Tent,
  Utensils,
  X,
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
  ZONE_ROOF_SPRITES_16X32,
  ZONE_TILE_SPRITES_16X32,
  blitPixelSprite,
  blitTallTile,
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
import type { HexCoord, ResolvedHexTile, ZoneActor } from '../engine/types';
import {
  findNextOverworldTarget,
  getHexTile,
  listNearbyOverworldLandmarks,
} from '../engine/worldGen';
import {
  findLocalZonePath,
  getAdjacentInteractables,
  getZoneDirectory,
  isPlayerInsideBuilding,
  planAutoExploreStep,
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
  const campAndRest = useGameStore((s) => s.campAndRest);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Overworld tile width (square) & Local Zone 16x32 tile width (tileH = tileW * 2!)
  const overworldCamRef = useRef({ x: 0, y: 0, zoom: 28 });
  const localTileWRef = useRef(20); // 20x40 tall crisp 16:32 pixel ratio!
  const localPanRef = useRef({ x: 0, y: 0 });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ active: boolean; startDist: number; startZoom: number }>({
    active: false,
    startDist: 0,
    startZoom: 20,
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

  // Auto-Walk & Continuous One-Tap Auto-Explore refs
  const autoLocalPathRef = useRef<LocalPathPlan | null>(null);
  const autoOverworldPathRef = useRef<HexCoord[]>([]);
  const continuousAutoExploreRef = useRef(false);

  const [isAutoWalking, setIsAutoWalking] = useState(false);
  const [autoWalkLabel, setAutoWalkLabel] = useState<string | null>(null);
  const [enemyAlert, setEnemyAlert] = useState<{ actor: ZoneActor; reason: string } | null>(null);
  const [showDirectory, setShowDirectory] = useState(false);
  const [isLocalPanned, setIsLocalPanned] = useState(false);
  const [hoveredOverworld, setHoveredOverworld] = useState<ResolvedHexTile | null>(null);
  const hoverOverworldCoordRef = useRef<HexCoord | null>(null);

  const cancelAutoWalk = useCallback(() => {
    autoLocalPathRef.current = null;
    autoOverworldPathRef.current = [];
    continuousAutoExploreRef.current = false;
    setIsAutoWalking(false);
    setAutoWalkLabel(null);
  }, []);

  const recenterLocalCamera = useCallback(() => {
    localPanRef.current = { x: 0, y: 0 };
    setIsLocalPanned(false);
  }, []);

  const triggerInteractable = useCallback(
    (item: NearbyInteractable) => {
      cancelAutoWalk();
      setEnemyAlert(null);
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

  // Start walking cleanly to any local coordinate (used by Tap-on-Map AND Directory Drawer!)
  const startLocalWalkTo = useCallback(
    (tx: number, ty: number, customLabel?: string) => {
      const st = useGameStore.getState();
      const zone = st.world?.localZone;
      if (!zone) return;
      setEnemyAlert(null);
      setShowDirectory(false);
      recenterLocalCamera();

      const plan = findLocalZonePath(zone, tx, ty);
      if (!plan) return;

      if (plan.alreadyAdjacent) {
        cancelAutoWalk();
        if (plan.targetKind === 'npc' || plan.targetKind === 'prop' || plan.targetKind === 'enemy') {
          st.stepLocal(plan.targetX - zone.playerX, plan.targetY - zone.playerY);
        } else if (plan.targetKind === 'stairs') {
          const tk = zone.tiles[tileIndex(zone.playerX, zone.playerY, zone.width)];
          if (tk === 'stairs_down') st.descendLocalStairs();
          else if (tk === 'stairs_up') st.ascendLocalStairs();
        }
        return;
      }

      continuousAutoExploreRef.current = false;
      autoLocalPathRef.current = plan;
      setAutoWalkLabel(customLabel ?? plan.targetLabel ?? '前往目標位置');
      setIsAutoWalking(true);
    },
    [cancelAutoWalk, recenterLocalCamera],
  );

  // Start Overworld auto-march toward a target hex
  const startOverworldMarchTo = useCallback(
    (targetHex: HexCoord, label: string) => {
      const st = useGameStore.getState();
      const w = st.world;
      if (!w) return;
      setShowDirectory(false);
      const line = hexLine(w.hero.hex, targetHex).slice(1);
      if (line.length === 0) {
        st.enterCurrentZone();
        return;
      }
      autoOverworldPathRef.current = line;
      setAutoWalkLabel(`遠征前往：${label}`);
      setIsAutoWalking(true);
    },
    [],
  );

  // ★ CORE MOBILE FEATURE: ONE-TAP AUTO-EXPLORE (works in BOTH Local 16x32 Zones & Overworld!)
  const handleOneTapExplore = useCallback(() => {
    if (isAutoWalking) {
      cancelAutoWalk();
      return;
    }
    const st = useGameStore.getState();
    const w = st.world;
    if (!w || w.worldMode !== 'adventuring') return;
    setEnemyAlert(null);
    setShowDirectory(false);

    if (w.viewMode === 'local' && w.localZone) {
      recenterLocalCamera();
      const res = planAutoExploreStep(w.localZone);
      if (res.status === 'enemy_spotted') {
        setEnemyAlert({ actor: res.actor, reason: res.reason });
        return;
      }
      if (res.status === 'done') {
        useGameStore.setState({ lastToast: res.reason });
        return;
      }
      if (res.plan.alreadyAdjacent) {
        // Already standing next to an unopened chest/tablet/well -> interact immediately!
        st.stepLocal(res.plan.targetX - w.localZone.playerX, res.plan.targetY - w.localZone.playerY);
        return;
      }
      continuousAutoExploreRef.current = true;
      autoLocalPathRef.current = res.plan;
      setAutoWalkLabel(`自動探索：${res.label}`);
      setIsAutoWalking(true);
    } else {
      const nextTarget = findNextOverworldTarget(w);
      startOverworldMarchTo(nextTarget.hex, nextTarget.name);
    }
  }, [cancelAutoWalk, isAutoWalking, recenterLocalCamera, startOverworldMarchTo]);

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
    }
  }, [world?.viewMode]);

  // Fast, Silky Auto-Walk & Auto-Explore Runner (68ms/step in huge 56x40 zones!)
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

      // Local Zone Auto-Walk / Continuous Auto-Explore
      if (w.viewMode === 'local' && w.localZone && autoLocalPathRef.current) {
        let plan = autoLocalPathRef.current;
        const zone = w.localZone;

        // Safety brake during One-Tap Auto-Explore if an enemy enters sight!
        if (continuousAutoExploreRef.current) {
          const spotted = zone.actors.find(
            (a) =>
              a.alive &&
              a.kind === 'enemy' &&
              Math.abs(a.x - zone.playerX) + Math.abs(a.y - zone.playerY) <= 5 &&
              zone.explored[tileIndex(a.x, a.y, zone.width)],
          );
          if (spotted) {
            cancelAutoWalk();
            setEnemyAlert({
              actor: spotted,
              reason: `前方發現敵軍「${spotted.name}」，已安全停步警戒！`,
            });
            return;
          }
        }

        // Dynamic tracking for moving NPCs / Enemies
        if (plan.targetId && (plan.targetKind === 'npc' || plan.targetKind === 'enemy')) {
          const tracked = zone.actors.find((a) => a.id === plan.targetId && a.alive);
          if (!tracked) {
            cancelAutoWalk();
            return;
          }
          if (Math.abs(zone.playerX - tracked.x) + Math.abs(zone.playerY - tracked.y) === 1) {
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

        localPanRef.current.x *= 0.6;
        localPanRef.current.y *= 0.6;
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
            // If we were just uncovering fog in Continuous Auto-Explore, chain into next discovery!
            if (continuousAutoExploreRef.current && plan.targetKind === 'tile') {
              const nextExplore = planAutoExploreStep(afterZone);
              if (nextExplore.status === 'enemy_spotted') {
                cancelAutoWalk();
                setEnemyAlert({ actor: nextExplore.actor, reason: nextExplore.reason });
                return;
              }
              if (nextExplore.status === 'path' && !nextExplore.plan.alreadyAdjacent) {
                autoLocalPathRef.current = nextExplore.plan;
                setAutoWalkLabel(`自動探索：${nextExplore.label}`);
                return;
              }
            }
            cancelAutoWalk();
          }
        } else if (wasClosedDoor && afterZone.tiles[tileIndex(nextStep.x, nextStep.y, afterZone.width)] === 'door_open') {
          // Door opened cleanly! Next tick steps right inside.
        } else if (afterZone.playerX === prevX && afterZone.playerY === prevY) {
          const replanned = findLocalZonePath(afterZone, plan.targetX, plan.targetY);
          if (replanned && replanned.steps.length > 0) {
            autoLocalPathRef.current = replanned;
          } else {
            cancelAutoWalk();
          }
        }
        return;
      }

      // Overworld Auto-March
      if (w.viewMode === 'overworld' && autoOverworldPathRef.current.length > 0) {
        const nextHex = autoOverworldPathRef.current.shift()!;
        if (hexDistance(w.hero.hex, nextHex) === 1) {
          st.moveToHex(nextHex);
          const after = useGameStore.getState().world;
          const landed = after ? getHexTile(after, nextHex.q, nextHex.r) : null;
          if (autoOverworldPathRef.current.length === 0) {
            cancelAutoWalk();
            if (landed?.site) {
              useGameStore.setState({
                lastToast: `抵達「${landed.site.name}」，點右下角「踏入此區」即可進入探索！`,
              });
            }
          }
        } else {
          cancelAutoWalk();
        }
        return;
      }

      cancelAutoWalk();
    }, 68);

    return () => window.clearInterval(timer);
  }, [isAutoWalking, cancelAutoWalk]);

  const computeLocalOrigin = useCallback(
    (vw: number, vh: number, zone: NonNullable<NonNullable<typeof world>['localZone']>) => {
      const tileW = localTileWRef.current;
      const tileH = tileW * 2; // True 16x32 (1:2) tall pixel proportion!
      const mapW = zone.width * tileW;
      const mapH = zone.height * tileH;

      let originX = Math.round((vw - mapW) / 2);
      let originY = Math.round((vh - mapH) / 2);
      if (mapW > vw - 12) {
        const base = vw / 2 - (zone.playerX + 0.5) * tileW;
        originX = Math.round(Math.min(12, Math.max(vw - mapW - 12, base + localPanRef.current.x)));
      }
      if (mapH > vh - 12) {
        const base = vh / 2 - (zone.playerY + 0.5) * tileH;
        originY = Math.round(Math.min(12, Math.max(vh - mapH - 12, base + localPanRef.current.y)));
      }
      return { originX, originY, tileW, tileH, mapW, mapH };
    },
    [],
  );

  // Main 16x32 Roofed Local Zone + Infinite Dense Overworld Canvas Render Loop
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

      // ==================== RENDER MODE A: 16x32 TALL PIXEL LOCAL ZONE WITH ROOFS ====================
      if (wState.viewMode === 'local' && wState.localZone) {
        const zone = wState.localZone;
        const { originX, originY, tileW, tileH, mapW, mapH } = computeLocalOrigin(vw, vh, zone);
        const sightRadius = zone.depth === 0 ? 12 : wState.hero.consumables.torch > 0 ? 7 : 3;

        ctx.strokeStyle = zone.hasWarScars ? 'rgba(232, 122, 93, 0.55)' : 'rgba(45, 212, 191, 0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(originX - 2, originY - 2, mapW + 4, mapH + 4);

        const startX = Math.max(0, Math.floor(-originX / tileW) - 1);
        const endX = Math.min(zone.width - 1, Math.ceil((vw - originX) / tileW) + 1);
        const startY = Math.max(0, Math.floor(-originY / tileH) - 1);
        const endY = Math.min(zone.height - 1, Math.ceil((vh - originY) / tileH) + 1);

        // 1. Render Native 16x32 Terrain, Roofed Walls & Arched Doors
        for (let y = startY; y <= endY; y++) {
          for (let x = startX; x <= endX; x++) {
            const idx = tileIndex(x, y, zone.width);
            const sx = originX + x * tileW;
            const sy = originY + y * tileH;

            if (!zone.explored[idx]) {
              ctx.fillStyle = '#03080b';
              ctx.fillRect(sx, sy, tileW, tileH);
              continue;
            }

            const dist = Math.hypot(x - zone.playerX, y - zone.playerY);
            const alpha = dist <= sightRadius + 0.35 ? 1.0 : 0.42;
            const tk = zone.tiles[idx];
            const sp = ZONE_TILE_SPRITES_16X32[tk];
            blitTallTile(ctx, sp.grid, sp.palette, `zt32_${tk}`, sx, sy, tileW, tileH, alpha);
          }
        }

        // 2. Auto-Walk Breadcrumb Dots & Target Reticle
        const plan = autoLocalPathRef.current;
        if (plan) {
          for (let i = 0; i < plan.steps.length; i++) {
            const step = plan.steps[i];
            const sx = originX + step.x * tileW;
            const sy = originY + step.y * tileH;
            const isLast = i === plan.steps.length - 1;
            ctx.fillStyle = isLast ? 'rgba(163, 230, 53, 0.9)' : 'rgba(45, 212, 191, 0.65)';
            const dot = isLast ? 6 : 4;
            ctx.fillRect(sx + tileW / 2 - dot / 2, sy + tileH * 0.65 - dot / 2, dot, dot);
          }
        }

        // 3. Interactive Props (grounded cleanly on the floor half of the 16x32 cell)
        for (const prop of zone.props) {
          const idx = tileIndex(prop.x, prop.y, zone.width);
          if (!zone.explored[idx]) continue;
          const sx = originX + prop.x * tileW;
          const sy = originY + prop.y * tileH;
          if (sx + tileW < 0 || sx > vw || sy + tileH < 0 || sy > vh) continue;

          const ps = ZONE_PROP_SPRITES[prop.kind];
          const drawW = tileW * 0.96;
          const drawH = tileW * 1.15;
          blitPixelSprite(
            ctx,
            ps.grid,
            ps.palette,
            `zprop_${prop.kind}`,
            sx + tileW / 2,
            sy + tileH - drawH / 2 - 2,
            drawW,
            prop.used ? 0.32 : 1,
            drawH,
          );
          const isAdj = Math.abs(prop.x - zone.playerX) + Math.abs(prop.y - zone.playerY) === 1;
          if (isAdj || (!prop.used && ['chest', 'war_cache', 'caravan_crate', 'lore_tablet', 'spring_well'].includes(prop.kind))) {
            ctx.strokeStyle = isAdj
              ? `rgba(163, 230, 53, ${0.75 + pulse * 0.25})`
              : `rgba(163, 230, 53, ${0.35 + pulse * 0.4})`;
            ctx.lineWidth = isAdj ? 2 : 1.2;
            ctx.strokeRect(sx + 1, sy + tileH - drawH - 3, tileW - 2, drawH + 2);
          }
        }

        // 4. Wandering NPCs, Following Companions & Enemy Squads (tall grounded RPG proportions!)
        for (const actor of zone.actors) {
          if (!actor.alive) continue;
          const dist = Math.hypot(actor.x - zone.playerX, actor.y - zone.playerY);
          const idx = tileIndex(actor.x, actor.y, zone.width);
          if (!zone.explored[idx]) continue;
          if (actor.kind === 'enemy' && dist > sightRadius + 0.5) continue;

          const sx = originX + actor.x * tileW;
          const sy = originY + actor.y * tileH;
          if (sx + tileW < 0 || sx > vw || sy + tileH < 0 || sy > vh) continue;

          const entW = tileW * 0.98;
          const entH = tileW * 1.38;
          const entCy = sy + tileH - entH / 2 - 2;

          // Ground shadow under feet
          ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
          ctx.fillRect(sx + 2, sy + tileH - 5, tileW - 4, 4);

          if (actor.kind === 'npc' && actor.race) {
            const sp = RACE_SPRITES[actor.race];
            blitPixelSprite(ctx, sp.grid, sp.palette, `zn_race_${actor.race}`, sx + tileW / 2, entCy, entW, 1, entH);
            ctx.fillStyle = '#2dd4bf';
            ctx.fillRect(sx + tileW - 5, sy + tileH - entH - 3, 4, 4);
          } else if (actor.kind === 'companion' && actor.race) {
            const sp = RACE_SPRITES[actor.race];
            blitPixelSprite(ctx, sp.grid, sp.palette, `zc_race_${actor.race}`, sx + tileW / 2, entCy, entW, 1, entH);
            ctx.strokeStyle = '#a3e635';
            ctx.lineWidth = 1.4;
            ctx.strokeRect(sx + 1, sy + tileH - entH - 3, tileW - 2, entH + 2);
          } else if (actor.kind === 'enemy') {
            const cat = actor.enemyCategory ?? 'biome';
            const sp = ENEMY_SPRITES[cat] ?? ENEMY_SPRITES.biome;
            const pal = enemyPaletteFor(actor);
            const scale = actor.isBoss ? 1.12 : 1.0;
            blitPixelSprite(ctx, sp.grid, pal, `ze_${cat}_${actor.enemyMaterial ?? 'std'}`, sx + tileW / 2, entCy, entW * scale, 1, entH * scale);
            ctx.strokeStyle = `rgba(255, 77, 109, ${0.5 + pulse * 0.5})`;
            ctx.lineWidth = actor.isBoss ? 2.2 : 1.4;
            ctx.strokeRect(sx + 1, sy + tileH - entH - 3, tileW - 2, entH + 2);
          }
        }

        // 5. OUTDOOR PITCHED BUILDING ROOFS + SIGNBOARDS (Lift automatically when Hero enters the building!)
        for (const b of zone.buildings ?? []) {
          if (isPlayerInsideBuilding(zone, b)) continue;

          // Check if any tile of this building is explored
          let anyExplored = false;
          for (let by = b.y; by < b.y + b.h && !anyExplored; by++) {
            for (let bx = b.x; bx < b.x + b.w; bx++) {
              if (zone.explored[tileIndex(bx, by, zone.width)]) {
                anyExplored = true;
                break;
              }
            }
          }
          if (!anyExplored) continue;

          const roofSp = ZONE_ROOF_SPRITES_16X32[b.roof];
          // Cover the top walls and interior with continuous pitched roof tiles,
          // leaving the south facade wall (by === b.y + b.h - 1) visible so its roof-eave + windows + arched doorway shine!
          for (let by = b.y; by < b.y + b.h - 1; by++) {
            for (let bx = b.x; bx < b.x + b.w; bx++) {
              if (bx === b.doorX && by === b.doorY) continue;
              const sx = originX + bx * tileW;
              const sy = originY + by * tileH;
              if (sx + tileW < 0 || sx > vw || sy + tileH < 0 || sy > vh) continue;
              blitTallTile(ctx, roofSp.grid, roofSp.palette, `zroof_${b.roof}`, sx, sy, tileW, tileH, 0.96);
            }
          }

          // Crisp roof ridge border & rooftop signboard badge!
          const rx = originX + b.x * tileW;
          const ry = originY + b.y * tileH;
          const rw = b.w * tileW;
          const rh = (b.h - 1) * tileH;
          ctx.strokeStyle = b.roof === 'roof_chrome' ? 'rgba(94, 234, 212, 0.55)' : b.roof === 'roof_wood' ? 'rgba(244, 162, 97, 0.55)' : 'rgba(110, 196, 192, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

          if (tileW >= 15) {
            ctx.font = 'bold 11px "Noto Sans TC", sans-serif';
            ctx.textAlign = 'center';
            const label = b.name;
            const tw = ctx.measureText(label).width + 10;
            const lx = rx + rw / 2;
            const ly = ry + rh / 2 + 4;
            ctx.fillStyle = 'rgba(4, 13, 17, 0.88)';
            ctx.fillRect(lx - tw / 2, ly - 12, tw, 16);
            ctx.strokeStyle = 'rgba(163, 230, 53, 0.65)';
            ctx.lineWidth = 1;
            ctx.strokeRect(lx - tw / 2, ly - 12, tw, 16);
            ctx.fillStyle = '#e2f0ec';
            ctx.fillText(label, lx, ly);
          }
        }

        // 6. Player Hero Sprite (always drawn on top so hero stays visible even under eaves!)
        const px = originX + zone.playerX * tileW;
        const py = originY + zone.playerY * tileH;
        const heroW = tileW * 1.04;
        const heroH = tileW * 1.44;
        const heroSp = RACE_SPRITES[wState.hero.race];
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillRect(px + 2, py + tileH - 5, tileW - 4, 4);
        blitPixelSprite(
          ctx,
          heroSp.grid,
          heroSp.palette,
          `zh_hero_${wState.hero.race}`,
          px + tileW / 2,
          py + tileH - heroH / 2 - 2,
          heroW,
          1,
          heroH,
        );
        ctx.strokeStyle = `rgba(163, 230, 53, ${0.75 + pulse * 0.25})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(px + 1, py + tileH - heroH - 3, tileW - 2, heroH + 2);

        ctx.restore();
        rafId = requestAnimationFrame(render);
        return;
      }

      // ==================== RENDER MODE B: RICH DENSE CONTINENTAL OVERWORLD ====================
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
            const ub = getBaseBiome(wState.seed, q, r);
            ctx.fillStyle = BIOME_INFO[ub.biome].fillHex;
            ctx.fillRect(sx, sy, size, size);
            ctx.fillStyle = markedLabel ? 'rgba(12, 35, 42, 0.45)' : 'rgba(4, 11, 15, 0.62)';
            ctx.fillRect(sx, sy, size, size);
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
          ctx.fillStyle = BIOME_INFO[tile.biome].fillHex;
          ctx.fillRect(sx, sy, size, size);

          if (size >= 16) {
            const bSprite = BIOME_SPRITES[tile.biome];
            blitPixelSprite(ctx, bSprite.grid, bSprite.palette, `ow_bio_${tile.biome}`, sx + size / 2, sy + size / 2, size * 0.92, tile.site ? 0.25 : 0.85);
          }

          if (tile.controllingFactionId && factionColors.has(tile.controllingFactionId)) {
            const fCol = factionColors.get(tile.controllingFactionId)!;
            ctx.fillStyle = `${fCol}22`;
            ctx.fillRect(sx, sy, size, size);
            ctx.strokeStyle = `${fCol}99`;
            ctx.lineWidth = size >= 24 ? 1.4 : 1;
            ctx.strokeRect(sx + 0.5, sy + 0.5, size - 1, size - 1);
          } else {
            ctx.strokeStyle = 'rgba(45, 212, 191, 0.15)';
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
            blitPixelSprite(ctx, sp.grid, sp.palette, `ow_site_${tile.site.type}`, sx + size / 2, sy + size / 2 - (size >= 28 ? 2 : 0), Math.max(13, size * 0.86), 1);
            const showLabel =
              size >= 28 ||
              (size >= 18 && (tile.site.type === 'citadel' || tile.site.type === 'titan_lair' || tile.site.type === 'town'));
            if (showLabel) {
              ctx.font = `600 ${size >= 28 ? 10 : 9}px "Noto Sans TC", sans-serif`;
              ctx.textAlign = 'center';
              const label = tile.site.name.slice(0, size >= 28 ? 5 : 4);
              const tw = ctx.measureText(label).width + 6;
              ctx.fillStyle = 'rgba(4, 13, 17, 0.9)';
              ctx.fillRect(sx + size / 2 - tw / 2, sy + size - 13, tw, 12);
              ctx.fillStyle =
                tile.site.type === 'titan_lair' || tile.site.type === 'bandit_camp'
                  ? '#ff8fa3'
                  : tile.site.type === 'citadel' || tile.site.type === 'oasis_spring'
                    ? '#a3e635'
                    : '#e2f0ec';
              ctx.fillText(label, sx + size / 2, sy + size - 4);
            }
          }

          if (tile.activeWar) {
            blitPixelSprite(ctx, WAR_SABERS_SPRITE.grid, WAR_SABERS_SPRITE.palette, 'ow_war', sx + size - Math.max(6, size * 0.25), sy + Math.max(6, size * 0.25), Math.max(12, size * 0.45), 1);
          }

          if (isAdj && isHover) {
            ctx.strokeStyle = 'rgba(163, 230, 53, 0.98)';
            ctx.lineWidth = 2;
            ctx.strokeRect(sx + 1, sy + 1, size - 2, size - 2);
          }
        }
      }

      // Overworld Auto-March Breadcrumbs
      for (const hStep of autoOverworldPathRef.current) {
        const sp = hexToPixel(hStep.q, hStep.r, size);
        ctx.fillStyle = 'rgba(163, 230, 53, 0.85)';
        ctx.fillRect(Math.round(sp.x - camX + vw / 2 - 3), Math.round(sp.y - camY + vh / 2 - 3), 6, 6);
      }

      // Hero Sprite on Overworld
      const hp = hexToPixel(heroHex.q, heroHex.r, size);
      const hx = Math.round(hp.x - camX + vw / 2 - size / 2);
      const hy = Math.round(hp.y - camY + vh / 2 - size / 2);
      const heroSp = RACE_SPRITES[wState.hero.race];
      ctx.fillStyle = 'rgba(4, 13, 17, 0.78)';
      ctx.fillRect(hx + 2, hy + 2, size - 4, size - 4);
      blitPixelSprite(ctx, heroSp.grid, heroSp.palette, `ow_hero_${wState.hero.race}`, hx + size / 2, hy + size / 2, size * 0.84, 1);
      ctx.strokeStyle = `rgba(163, 230, 53, ${0.75 + pulse * 0.25})`;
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
  const isSettlement = Boolean(
    currentOverworldTile.site && SITE_TYPE_LABELS[currentOverworldTile.site.type].category === 'settlement',
  );

  const adjustZoom = (delta: number) => {
    if (isLocal) {
      localTileWRef.current = Math.max(13, Math.min(32, localTileWRef.current + delta));
    } else {
      const oldZ = overworldCamRef.current.zoom;
      const nextZ = Math.max(14, Math.min(60, oldZ + delta * 2));
      const ratio = nextZ / oldZ;
      overworldCamRef.current.x *= ratio;
      overworldCamRef.current.y *= ratio;
      overworldCamRef.current.zoom = nextZ;
    }
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()];
      pinchRef.current = {
        active: true,
        startDist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        startZoom: isLocal ? localTileWRef.current : overworldCamRef.current.zoom,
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
          localTileWRef.current = Math.max(13, Math.min(32, next));
        } else {
          const oldZ = overworldCamRef.current.zoom;
          const clamped = Math.max(14, Math.min(60, next));
          const ratio = clamped / oldZ;
          overworldCamRef.current.x *= ratio;
          overworldCamRef.current.y *= ratio;
          overworldCamRef.current.zoom = clamped;
        }
      }
      return;
    }

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 10) {
        dragRef.current.moved = true;
        if (isLocal && zone && containerRef.current) {
          const rect = containerRef.current.getBoundingClientRect();
          const tileW = localTileWRef.current;
          const tileH = tileW * 2;
          const maxPanX = Math.max(0, zone.width * tileW - rect.width + 64);
          const maxPanY = Math.max(0, zone.height * tileH - rect.height + 64);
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

    if (!isLocal && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const wx = e.clientX - rect.left - rect.width / 2 + overworldCamRef.current.x;
      const wy = e.clientY - rect.top - rect.height / 2 + overworldCamRef.current.y;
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
      const { originX, originY, tileW, tileH } = computeLocalOrigin(rect.width, rect.height, zone);
      const tx = Math.floor((sx - originX) / tileW);
      const ty = Math.floor((sy - originY) / tileH);

      if (tx < 0 || tx >= zone.width || ty < 0 || ty >= zone.height) return;
      if (tx === zone.playerX && ty === zone.playerY) {
        cancelAutoWalk();
        const tk = zone.tiles[tileIndex(zone.playerX, zone.playerY, zone.width)];
        if (tk === 'stairs_down') descendLocalStairs();
        else if (tk === 'stairs_up') ascendLocalStairs();
        return;
      }
      startLocalWalkTo(tx, ty);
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
        const tInfo = world.discovered[coordKey(clicked)] ? getHexTile(world, clicked.q, clicked.r) : null;
        startOverworldMarchTo(clicked, tInfo?.site?.name ?? `遠方疆域 (${clicked.q},${clicked.r})`);
      }
    }
  };

  const inspectedOverworld = hoveredOverworld ?? currentOverworldTile;
  const localDir = showDirectory && isLocal && zone ? getZoneDirectory(zone) : [];
  const overworldDir = showDirectory && !isLocal ? listNearbyOverworldLandmarks(world, 14) : [];

  return (
    <div
      ref={containerRef}
      className="relative flex-1 h-full overflow-hidden select-none touch-none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={(e) => {
        e.preventDefault();
        adjustZoom(e.deltaY < 0 ? 2 : -2);
      }}
    >
      <canvas ref={canvasRef} className="w-full h-full block pixelated" />

      {/* Top Vital Strip + Location & World Switch */}
      <div
        className="absolute top-2 inset-x-2 flex flex-col gap-1.5 pointer-events-none"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="qud-panel px-2.5 py-1.5 text-xs flex items-center justify-between gap-2 shadow-lg border-teal-400/55">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-lime-400 inline-flex items-center gap-0.5 font-bold">
              <Heart className="w-3.5 h-3.5" /> {hero.hp}/{hero.maxHp}
            </span>
            <span className="text-teal-300 inline-flex items-center gap-0.5 font-bold">
              <Zap className="w-3.5 h-3.5" /> {hero.stamina}
            </span>
            <span className="text-fuchsia-400 inline-flex items-center gap-0.5">
              <Flame className="w-3.5 h-3.5" /> {hero.corruption}
            </span>
            <span className="text-[#f4a261] inline-flex items-center gap-0.5 font-bold">
              <Coins className="w-3.5 h-3.5" /> {hero.gold}
            </span>
            <span className="text-teal-100 inline-flex items-center gap-0.5">
              <Utensils className="w-3.5 h-3.5" /> {hero.consumables.rations}
            </span>
          </div>
          <div className="pointer-events-auto flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => adjustZoom(2)}
              className="p-1 bg-[#040d11] border border-teal-500/45 text-teal-300 cursor-pointer"
              aria-label="放大地圖"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => adjustZoom(-2)}
              className="p-1 bg-[#040d11] border border-teal-500/45 text-teal-300 cursor-pointer"
              aria-label="縮小地圖"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-start justify-between gap-2">
          <div className="qud-panel px-2.5 py-1.5 text-xs max-w-[65%] shadow">
            {isLocal && zone ? (
              <>
                <div className="font-bold text-lime-300 truncate flex items-center gap-1">
                  <DoorOpen className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                  <span className="truncate">{zone.title}</span>
                </div>
                <div className="text-[11px] text-teal-200/85 truncate">{zone.subtitle}</div>
              </>
            ) : (
              <>
                <div className="font-bold text-teal-200 truncate flex items-center gap-1">
                  <Compass className="w-3.5 h-3.5 text-lime-400 shrink-0" />
                  <span className="truncate">
                    {inspectedOverworld.site ? inspectedOverworld.site.name : inspectedOverworld.regionName}
                  </span>
                </div>
                <div className="text-[11px] text-teal-300/85 truncate">
                  {BIOME_INFO[inspectedOverworld.biome].name}・已探明 {Object.keys(world.discovered).length} 格
                </div>
              </>
            )}
          </div>

          <div className="pointer-events-auto flex flex-col gap-1 items-end">
            <button
              type="button"
              onClick={() => {
                cancelAutoWalk();
                setShowDirectory(false);
                toggleViewMode();
              }}
              className="qud-panel px-3 py-2 border-lime-400/80 text-lime-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-lg active:scale-95"
            >
              {isLocal ? (
                <>
                  <Globe className="w-4 h-4 text-teal-300" />
                  <span>大世界地圖</span>
                </>
              ) : (
                <>
                  <DoorOpen className="w-4 h-4 text-lime-400" />
                  <span>踏入此區</span>
                </>
              )}
            </button>
            {(!isLocal || isLocalPanned) && (
              <button
                type="button"
                onClick={() => (isLocal ? recenterLocalCamera() : focusCameraOn(world.hero.hex))}
                className="qud-panel px-2.5 py-1 text-[11px] text-teal-200 flex items-center gap-1 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5 text-lime-400" /> 回到主角
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Auto-Explore Safety Enemy Alert Banner */}
      {enemyAlert && isLocal && (
        <div
          className="absolute inset-x-2.5 bottom-20 z-20 qud-panel p-3 border-rose-500 bg-[#230912]/96 shadow-2xl space-y-2"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-2 text-xs font-bold text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{enemyAlert.reason}</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                const target = enemyAlert.actor;
                setEnemyAlert(null);
                startLocalWalkTo(target.x, target.y, `迎戰：${target.name}`);
              }}
              className="py-2 bg-rose-600/80 border border-rose-300 text-white text-xs font-bold flex items-center justify-center gap-1 cursor-pointer"
            >
              <Swords className="w-4 h-4" /> 前往迎戰敵軍
            </button>
            <button
              type="button"
              onClick={() => setEnemyAlert(null)}
              className="py-2 bg-[#07161c] border border-teal-500/50 text-teal-200 text-xs font-bold cursor-pointer"
            >
              暫時停步警戒
            </button>
          </div>
        </div>
      )}

      {/* Contextual Nearby Interact Pills (Right above the One-Tap Explore Dock!) */}
      {isLocal && !enemyAlert && nearbyInteractables.length > 0 && (
        <div
          className="absolute inset-x-2.5 bottom-[74px] flex flex-wrap justify-center gap-1.5 pointer-events-none z-10"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {nearbyInteractables.slice(0, 3).map((item) => {
            const isEnemy = item.kind === 'enemy';
            const isStairs = item.kind === 'stairs_down' || item.kind === 'stairs_up';
            const isNpc = item.kind === 'npc';
            const cls = isEnemy
              ? 'bg-[#2a0b14]/95 border-[#ff4d6d] text-[#ffd6de]'
              : isStairs
                ? 'bg-teal-400 text-[#051115] border-lime-200 font-black'
                : isNpc
                  ? 'bg-[#08222a]/95 border-teal-400 text-teal-100'
                  : 'bg-[#102818]/95 border-lime-400 text-lime-200';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => triggerInteractable(item)}
                className={`pointer-events-auto px-3.5 py-2 border-2 text-xs font-bold shadow-xl flex items-center gap-1.5 cursor-pointer active:scale-95 ${cls}`}
              >
                {isEnemy ? (
                  <Swords className="w-4 h-4 shrink-0" />
                ) : isStairs ? (
                  <ArrowDownUp className="w-4 h-4 shrink-0" />
                ) : isNpc ? (
                  <MessageSquare className="w-4 h-4 shrink-0" />
                ) : (
                  <Package className="w-4 h-4 shrink-0" />
                )}
                <span className="truncate max-w-[220px]">
                  【{item.actionText}】{item.label}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Active Auto-Walk Status Chip */}
      {isAutoWalking && autoWalkLabel && (
        <div className="pointer-events-none absolute top-28 inset-x-0 flex justify-center z-10">
          <div className="px-3 py-1 bg-[#051319]/92 border border-lime-400/70 text-lime-300 text-xs font-bold shadow">
            ▸ {autoWalkLabel}……
          </div>
        </div>
      )}

      {/* ★ BOTTOM ONE-HANDED THUMB ACTION BAR (ZERO D-PAD! Pure One-Tap Explore + Directory + Context Action!) */}
      <div
        className="absolute inset-x-2 bottom-2 z-20 grid grid-cols-12 gap-1.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Left: Quick Directory Navigation Sheet */}
        <button
          type="button"
          onClick={() => setShowDirectory((v) => !v)}
          className="col-span-4 py-3 qud-panel border-teal-400/70 text-teal-100 hover:border-lime-400 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-lg active:scale-95"
        >
          <Navigation className="w-4 h-4 text-teal-300 shrink-0" />
          <span>導覽前往</span>
        </button>

        {/* Center: HERO GIANT ONE-TAP EXPLORE BUTTON */}
        <button
          type="button"
          onClick={handleOneTapExplore}
          className={`col-span-5 py-3 border-2 text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-xl active:scale-95 transition ${
            isAutoWalking
              ? 'bg-rose-600/90 border-rose-300 text-white'
              : 'bg-lime-400 border-lime-200 text-[#051115]'
          }`}
        >
          {isAutoWalking ? (
            <>
              <Square className="w-4 h-4 fill-current shrink-0" />
              <span>停止探索</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>一鍵探索</span>
            </>
          )}
        </button>

        {/* Right: Contextual Quick Action */}
        <button
          type="button"
          onClick={() => {
            cancelAutoWalk();
            if (!isLocal) {
              enterCurrentZone();
            } else if (primaryNearby) {
              triggerInteractable(primaryNearby);
            } else if (isSettlement && onOpenAdventureTab) {
              onOpenAdventureTab();
            } else {
              campAndRest();
            }
          }}
          className="col-span-3 py-3 qud-panel border-[#f4a261]/80 text-[#f4a261] text-xs font-bold flex items-center justify-center gap-1 cursor-pointer shadow-lg active:scale-95"
        >
          {!isLocal ? (
            <>
              <DoorOpen className="w-4 h-4 shrink-0" />
              <span>進入</span>
            </>
          ) : primaryNearby ? (
            <span>{primaryNearby.actionText}</span>
          ) : isSettlement ? (
            <span>聚落</span>
          ) : (
            <>
              <Tent className="w-4 h-4 shrink-0" />
              <span>紮營</span>
            </>
          )}
        </button>
      </div>

      {/* SLIDE-UP DIRECTORY BOTTOM SHEET (One-Tap Auto-Walk to ANY Building, NPC, Chest, Stairs, or Overworld Wonder!) */}
      {showDirectory && (
        <div
          className="absolute inset-x-0 bottom-0 top-20 z-30 bg-[#040d12]/96 border-t-2 border-lime-400/70 flex flex-col shadow-2xl"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="px-4 py-3 border-b border-teal-500/35 flex items-center justify-between">
            <div>
              <div className="font-chronicle font-bold text-base text-lime-300">
                {isLocal ? `區域導覽：${zone?.title}` : '大世界據點與奇觀導覽'}
              </div>
              <div className="text-xs text-teal-300/85">
                {isLocal ? '點選任一地點，角色會自動尋路穿街進門走到正旁邊' : '點選任一奇觀或王國，自動沿官道行軍前往'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowDirectory(false)}
              className="p-2 qud-inset text-teal-300 cursor-pointer"
              aria-label="關閉導覽"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2 text-xs">
            {isLocal ? (
              <>
                {localDir.length === 0 ? (
                  <div className="text-center py-8 text-teal-400">
                    目前視野內沒有其他重點目標，試著點擊「一鍵探索」揭開迷霧！
                  </div>
                ) : (
                  localDir.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => startLocalWalkTo(item.x, item.y, item.label)}
                      className="w-full text-left p-3 qud-card hover:border-lime-400 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {item.category === 'enemy' ? (
                          <Swords className="w-4 h-4 text-rose-400 shrink-0" />
                        ) : item.category === 'npc' ? (
                          <MessageSquare className="w-4 h-4 text-teal-300 shrink-0" />
                        ) : item.category === 'stairs' ? (
                          <ArrowDownUp className="w-4 h-4 text-lime-300 shrink-0" />
                        ) : (
                          <MapPin className="w-4 h-4 text-[#f4a261] shrink-0" />
                        )}
                        <span className="font-bold text-sm text-[#e2f0ec] truncate">{item.label}</span>
                      </div>
                      <span className="text-xs text-lime-300 shrink-0">距離 {item.distance} 格 →</span>
                    </button>
                  ))
                )}
              </>
            ) : (
              <>
                {overworldDir.map((lm) => (
                  <button
                    key={`${lm.hex.q},${lm.hex.r}`}
                    type="button"
                    onClick={() => startOverworldMarchTo(lm.hex, lm.name)}
                    className="w-full text-left p-3 qud-card hover:border-lime-400 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-[#e2f0ec] truncate">{lm.name}</div>
                      <div className="text-xs text-teal-300/85">{lm.subtitle}</div>
                    </div>
                    <span className="text-xs font-bold text-lime-300 shrink-0">行軍前往 →</span>
                  </button>
                ))}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
