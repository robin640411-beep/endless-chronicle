import { useEffect, useRef, useState } from 'react';
import {
  Coins,
  Compass,
  Flame,
  Heart,
  LocateFixed,
  Navigation,
  Swords,
  Utensils,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  BIOME_SPRITES,
  RACE_SPRITES,
  SITE_SPRITES,
  WAR_SABERS_SPRITE,
  blitPixelSprite,
} from '../art/pixelSprites';
import {
  HEX_DIRECTIONS,
  coordKey,
  hexDistance,
  hexToPixel,
  pixelToHex,
} from '../engine/hexMath';
import { BIOME_INFO, SITE_TYPE_LABELS } from '../engine/regions';
import type { HexCoord, ResolvedHexTile } from '../engine/types';
import { getHexTile } from '../engine/worldGen';
import { useGameStore } from '../store/gameStore';

function drawHexPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    const px = cx + size * Math.cos(angle);
    const py = cy + size * Math.sin(angle);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export function HexMapCanvas({
  onOpenAdventureTab,
}: {
  onOpenAdventureTab?: () => void;
}) {
  const world = useGameStore((s) => s.world);
  const cameraTarget = useGameStore((s) => s.cameraTarget);
  const cameraRequestNonce = useGameStore((s) => s.cameraRequestNonce);
  const moveToHex = useGameStore((s) => s.moveToHex);
  const focusCameraOn = useGameStore((s) => s.focusCameraOn);
  const interactCurrentSite = useGameStore((s) => s.interactCurrentSite);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cameraRef = useRef({ x: 0, y: 0, zoom: 44 });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ active: boolean; startDist: number; startZoom: number }>({
    active: false,
    startDist: 0,
    startZoom: 44,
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

  const [hoveredTile, setHoveredTile] = useState<ResolvedHexTile | null>(null);
  const [zoomUi, setZoomUi] = useState(44);
  const [showThumbPad, setShowThumbPad] = useState(false);
  const hoverCoordRef = useRef<HexCoord | null>(null);

  useEffect(() => {
    if (!cameraTarget) return;
    const p = hexToPixel(cameraTarget.q, cameraTarget.r, cameraRef.current.zoom);
    cameraRef.current.x = p.x;
    cameraRef.current.y = p.y;
  }, [cameraTarget, cameraRequestNonce]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const st = useGameStore.getState();
      if (!st.world || st.world.worldMode !== 'adventuring') return;
      if (st.world.activeCombat || st.world.activeDelve || st.world.activeEncounter) return;

      const h = st.world.hero.hex;
      if (e.key === ' ') {
        e.preventDefault();
        focusCameraOn(h);
      } else if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') {
        moveToHex({ q: h.q + 1, r: h.r });
      } else if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') {
        moveToHex({ q: h.q - 1, r: h.r });
      } else if (e.key === 'w' || e.key === 'W' || e.key === 'ArrowUp') {
        moveToHex({ q: h.q, r: h.r - 1 });
      } else if (e.key === 's' || e.key === 'S' || e.key === 'ArrowDown') {
        moveToHex({ q: h.q, r: h.r + 1 });
      } else if (e.key === 'e' || e.key === 'E') {
        moveToHex({ q: h.q + 1, r: h.r - 1 });
      } else if (e.key === 'z' || e.key === 'Z') {
        moveToHex({ q: h.q - 1, r: h.r + 1 });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusCameraOn, moveToHex]);

  // Caves of Qud Crisp Pixel Hex Atlas Render Loop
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

      // Abyssal Salt-Teal Void backdrop
      ctx.fillStyle = '#050f13';
      ctx.fillRect(0, 0, vw, vh);

      // Subtle verdigris radar hairlines
      ctx.strokeStyle = 'rgba(45, 212, 191, 0.055)';
      ctx.lineWidth = 1;
      for (let gx = (-(cameraRef.current.x % 96) + 96) % 96; gx < vw; gx += 96) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, vh);
        ctx.stroke();
      }
      for (let gy = (-(cameraRef.current.y % 96) + 96) % 96; gy < vh; gy += 96) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(vw, gy);
        ctx.stroke();
      }

      const size = cameraRef.current.zoom;
      const camX = cameraRef.current.x;
      const camY = cameraRef.current.y;
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.0045);

      const centerHex = pixelToHex(camX, camY, size);
      const radiusQ = Math.ceil(vw / (size * 1.5)) + 3;
      const radiusR = Math.ceil(vh / (size * 1.3)) + 3;

      const factionColors = new Map(wState.factions.map((f) => [f.id, f.color]));
      const heroHex = wState.hero.hex;

      for (let dr = -radiusR; dr <= radiusR; dr++) {
        const r = centerHex.r + dr;
        for (let dq = -radiusQ; dq <= radiusQ; dq++) {
          const q = centerHex.q + dq - Math.floor(dr / 2);
          const p = hexToPixel(q, r, size);
          const sx = p.x - camX + vw / 2;
          const sy = p.y - camY + vh / 2;
          if (sx < -size * 1.6 || sx > vw + size * 1.6 || sy < -size * 1.6 || sy > vh + size * 1.6) {
            continue;
          }

          const k = `${q},${r}`;
          const discovered = Boolean(wState.discovered[k]);
          const markedLabel = wState.markedHexes[k];
          const isAdj = hexDistance(heroHex, { q, r }) === 1;
          const isHover = hoverCoordRef.current?.q === q && hoverCoordRef.current?.r === r;

          drawHexPolygon(ctx, sx, sy, size - 1);

          if (!discovered) {
            // Unexplored Salt-Mist Void with crisp Qud glyphs for NPC rumor pins!
            ctx.fillStyle = markedLabel ? '#0c232a' : '#07151a';
            ctx.fill();
            ctx.strokeStyle = markedLabel ? 'rgba(163, 230, 53, 0.45)' : 'rgba(45, 212, 191, 0.08)';
            ctx.lineWidth = markedLabel ? 1.5 : 1;
            ctx.stroke();

            if (markedLabel) {
              // Pulsing Lime-Cyan Rumor Beacon in Fog of War!
              ctx.strokeStyle = `rgba(163, 230, 53, ${0.45 + pulse * 0.5})`;
              ctx.lineWidth = 1.6;
              ctx.strokeRect(sx - size * 0.22, sy - size * 0.22, size * 0.44, size * 0.44);
              ctx.fillStyle = '#a3e635';
              ctx.fillRect(sx - 2.5, sy - 2.5, 5, 5);
            } else if ((Math.abs(q * 31 + r * 17) % 9) === 0 && size >= 32) {
              ctx.fillStyle = 'rgba(45, 212, 191, 0.12)';
              ctx.fillRect(sx - 1, sy - 1, 2, 2);
            }
            continue;
          }

          const tile = getHexTile(wState, q, r);
          const bInfo = BIOME_INFO[tile.biome];

          ctx.fillStyle = bInfo.fillHex;
          ctx.fill();

          // Faction territorial neon-chroma edge
          if (tile.controllingFactionId && factionColors.has(tile.controllingFactionId)) {
            const fc = factionColors.get(tile.controllingFactionId)!;
            ctx.strokeStyle = `${fc}99`;
            ctx.lineWidth = 1.8;
            ctx.stroke();
          } else {
            ctx.strokeStyle = 'rgba(45, 212, 191, 0.22)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }

          // Blit crisp 16x16 Biome Pixel Tile!
          const bSprite = BIOME_SPRITES[tile.biome];
          blitPixelSprite(
            ctx,
            bSprite.grid,
            bSprite.palette,
            `bio_${tile.biome}`,
            sx,
            sy,
            size * 1.15,
            tile.site ? 0.35 : 0.78,
          );

          // Ancient Terracotta-Teal Salt Road marker
          if (tile.isRoad) {
            ctx.save();
            ctx.fillStyle = '#f4a261';
            ctx.fillRect(Math.round(sx - 3), Math.round(sy + size * 0.44), 6, 3);
            ctx.fillStyle = '#2dd4bf';
            ctx.fillRect(Math.round(sx - 1), Math.round(sy + size * 0.44), 2, 3);
            ctx.restore();
          }

          // Blit crisp 16x16 Multi-Color Site Pixel Sprite!
          if (tile.site) {
            const sSprite = SITE_SPRITES[tile.site.type];
            const spritePx = Math.max(20, Math.round(size * 0.96));

            // Glowing aura beneath Mythic / Legacy sites
            if (
              tile.site.type === 'titan_lair' ||
              tile.site.type === 'corrupted_citadel' ||
              tile.site.type === 'ancestor_tomb' ||
              tile.site.type === 'rift_cavern'
            ) {
              ctx.save();
              const auraCol =
                tile.site.type === 'titan_lair'
                  ? `rgba(255, 77, 109, ${0.3 + pulse * 0.55})`
                  : `rgba(232, 121, 249, ${0.3 + pulse * 0.55})`;
              ctx.strokeStyle = auraCol;
              ctx.lineWidth = 2;
              ctx.strokeRect(
                Math.round(sx - spritePx * 0.52),
                Math.round(sy - spritePx * 0.52),
                Math.round(spritePx * 1.04),
                Math.round(spritePx * 1.04),
              );
              ctx.restore();
            }

            blitPixelSprite(
              ctx,
              sSprite.grid,
              sSprite.palette,
              `site_${tile.site.type}`,
              sx,
              sy - size * 0.06,
              spritePx,
              1,
            );

            // Sharp Qud label plate
            if (size >= 30) {
              ctx.save();
              ctx.font = `600 ${Math.min(11, Math.max(9, size * 0.23))}px "JetBrains Mono", "Noto Sans TC", monospace`;
              ctx.textAlign = 'center';
              const label = tile.site.name.slice(0, 7);
              const tw = ctx.measureText(label).width + 8;
              ctx.fillStyle = 'rgba(4, 13, 17, 0.9)';
              ctx.fillRect(Math.round(sx - tw / 2), Math.round(sy + size * 0.36), Math.round(tw), 14);
              ctx.strokeStyle =
                tile.site.type === 'titan_lair'
                  ? 'rgba(255,77,109,0.75)'
                  : tile.site.type === 'ancestor_tomb'
                    ? 'rgba(232,121,249,0.75)'
                    : 'rgba(45,212,191,0.45)';
              ctx.lineWidth = 1;
              ctx.strokeRect(Math.round(sx - tw / 2), Math.round(sy + size * 0.36), Math.round(tw), 14);
              ctx.fillStyle =
                tile.site.type === 'titan_lair'
                  ? '#ff8fa3'
                  : tile.site.type === 'ancestor_tomb'
                    ? '#f0abfc'
                    : '#e2f0ec';
              ctx.fillText(label, sx, sy + size * 0.36 + 10.5);
              ctx.restore();
            }
          }

          // Active War Front crossed pixel sabers + crimson pulse!
          if (tile.activeWar) {
            blitPixelSprite(
              ctx,
              WAR_SABERS_SPRITE.grid,
              WAR_SABERS_SPRITE.palette,
              'war_sabers',
              sx + size * 0.3,
              sy - size * 0.3,
              Math.max(16, size * 0.55),
              0.95,
            );
            ctx.save();
            ctx.strokeStyle = `rgba(255, 77, 109, ${0.5 + pulse * 0.5})`;
            ctx.lineWidth = 2.2;
            drawHexPolygon(ctx, sx, sy, size - 3);
            ctx.stroke();
            ctx.restore();
          }

          // Active Threat dashed magenta/coral warning
          if (tile.activeThreat && tile.site?.type !== 'titan_lair') {
            ctx.save();
            ctx.strokeStyle = `rgba(232, 121, 249, ${0.45 + pulse * 0.45})`;
            ctx.setLineDash([4, 3]);
            ctx.lineWidth = 2;
            drawHexPolygon(ctx, sx, sy, size - 4);
            ctx.stroke();
            ctx.restore();
          }

          // Adjacent reachable travel outline (Chartreuse-Teal Qud highlight!)
          if (isAdj && !wState.activeCombat && !wState.activeDelve && !wState.activeEncounter) {
            drawHexPolygon(ctx, sx, sy, size - 2.5);
            ctx.strokeStyle = isHover ? 'rgba(163, 230, 53, 0.98)' : 'rgba(163, 230, 53, 0.34)';
            ctx.lineWidth = isHover ? 2.6 : 1.5;
            ctx.stroke();
          } else if (isHover) {
            drawHexPolygon(ctx, sx, sy, size - 2);
            ctx.strokeStyle = 'rgba(45, 212, 191, 0.78)';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }
        }
      }

      // Render Hero's ACTUAL 16x16 Race Pixel Sprite on top with Qud tactical brackets!
      const hp = hexToPixel(heroHex.q, heroHex.r, size);
      const hx = hp.x - camX + vw / 2;
      const hy = hp.y - camY + vh / 2;
      const heroSprite = RACE_SPRITES[wState.hero.race];
      const hSize = Math.max(24, Math.round(size * 0.92));

      ctx.save();
      // Glowing Chartreuse-Teal corner reticle around your character
      const b = Math.round(hSize * 0.56);
      const arm = Math.max(5, Math.round(size * 0.18));
      ctx.fillStyle = 'rgba(4, 13, 17, 0.72)';
      ctx.fillRect(Math.round(hx - b), Math.round(hy - b), b * 2, b * 2);

      ctx.strokeStyle = `rgba(163, 230, 53, ${0.65 + pulse * 0.35})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      // Top-left
      ctx.moveTo(hx - b, hy - b + arm);
      ctx.lineTo(hx - b, hy - b);
      ctx.lineTo(hx - b + arm, hy - b);
      // Top-right
      ctx.moveTo(hx + b - arm, hy - b);
      ctx.lineTo(hx + b, hy - b);
      ctx.lineTo(hx + b, hy - b + arm);
      // Bottom-left
      ctx.moveTo(hx - b, hy + b - arm);
      ctx.lineTo(hx - b, hy + b);
      ctx.lineTo(hx - b + arm, hy + b);
      // Bottom-right
      ctx.moveTo(hx + b - arm, hy + b);
      ctx.lineTo(hx + b, hy + b);
      ctx.lineTo(hx + b, hy + b - arm);
      ctx.stroke();

      blitPixelSprite(
        ctx,
        heroSprite.grid,
        heroSprite.palette,
        `hero_race_${wState.hero.race}`,
        hx,
        hy,
        hSize,
        1,
      );
      ctx.restore();

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  if (!world) return null;

  const setZoomSmooth = (nextZoomRaw: number) => {
    const oldZoom = cameraRef.current.zoom;
    const nextZoom = Math.max(26, Math.min(68, nextZoomRaw));
    const ratio = nextZoom / oldZoom;
    cameraRef.current.x *= ratio;
    cameraRef.current.y *= ratio;
    cameraRef.current.zoom = nextZoom;
    setZoomUi(Math.round(nextZoom));
  };

  const screenToWorldHex = (clientX: number, clientY: number): HexCoord => {
    const rect = containerRef.current!.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const wx = sx - rect.width / 2 + cameraRef.current.x;
    const wy = sy - rect.height / 2 + cameraRef.current.y;
    return pixelToHex(wx, wy, cameraRef.current.zoom);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = [...pointersRef.current.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      pinchRef.current = { active: true, startDist: dist, startZoom: cameraRef.current.zoom };
      dragRef.current.active = false;
      dragRef.current.moved = true;
      return;
    }

    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      camX: cameraRef.current.x,
      camY: cameraRef.current.y,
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
        setZoomSmooth(pinchRef.current.startZoom * (dist / pinchRef.current.startDist));
      }
      return;
    }

    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 8) {
        dragRef.current.moved = true;
        cameraRef.current.x = dragRef.current.camX - dx;
        cameraRef.current.y = dragRef.current.camY - dy;
      }
    }

    const h = screenToWorldHex(e.clientX, e.clientY);
    hoverCoordRef.current = h;
    if (world.discovered[coordKey(h)]) {
      setHoveredTile(getHexTile(world, h.q, h.r));
    } else {
      setHoveredTile(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchRef.current.active = false;
    }

    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasMoved && pointersRef.current.size === 0) {
      const clicked = screenToWorldHex(e.clientX, e.clientY);
      if (hexDistance(world.hero.hex, clicked) === 1) {
        moveToHex(clicked);
      }
    }
  };

  const currentTile = getHexTile(world, world.hero.hex.q, world.hero.hex.r);
  const inspected = hoveredTile ?? currentTile;
  const inspectedFaction = world.factions.find((f) => f.id === inspected.controllingFactionId);
  const hero = world.hero;
  const currentHasAction = Boolean(currentTile.site || currentTile.activeWar || currentTile.activeThreat);
  const currentIsSettlement = Boolean(
    currentTile.site && SITE_TYPE_LABELS[currentTile.site.type].category === 'settlement',
  );

  return (
    <div
      ref={containerRef}
      className="relative flex-1 h-full overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={() => {
        pointersRef.current.clear();
        pinchRef.current.active = false;
        dragRef.current.active = false;
        hoverCoordRef.current = null;
        setHoveredTile(null);
      }}
      onWheel={(e) => {
        e.preventDefault();
        setZoomSmooth(cameraRef.current.zoom + (e.deltaY < 0 ? 4 : -4));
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

      {/* Top-Left Qud Cartographic Scanner Readout */}
      <div className="pointer-events-none absolute top-11 lg:top-3 left-2.5 lg:left-3 qud-panel px-3 py-1.5 lg:px-3.5 lg:py-2 text-[11px] lg:text-xs max-w-[240px] lg:max-w-xs">
        <div className="flex items-center gap-1.5 text-teal-300 font-numeric font-bold">
          <Compass className="w-3.5 h-3.5 text-lime-400 shrink-0" />
          <span className="truncate">{inspected.regionName}</span>
          <span className="text-[10px] text-[#f4a261]">
            [{inspected.q},{inspected.r}]
          </span>
        </div>
        <div className="text-[#e2f0ec] mt-0.5 flex flex-wrap items-center gap-x-1.5">
          <span>{BIOME_INFO[inspected.biome].name}</span>
          <span className="text-teal-700">|</span>
          <span className="font-numeric text-teal-300">T{inspected.frontierTier}</span>
          {inspected.isRoad && <span className="text-[#f4a261]">| 古商道</span>}
        </div>
        {inspectedFaction && !inspectedFaction.isExtinct && (
          <div className="text-[10px] mt-0.5 truncate font-bold" style={{ color: inspectedFaction.color }}>
            疆域：{inspectedFaction.name}
          </div>
        )}
        {inspected.site && (
          <div className="text-[10px] lg:text-[11px] text-lime-300 mt-1 border-t border-teal-500/25 pt-1">
            <span className="font-bold">
              {inspected.site.name} ({SITE_TYPE_LABELS[inspected.site.type].name})
            </span>
            {inspected.siteState?.underSiegeByFactionId && (
              <span className="ml-1 text-rose-400 font-bold">[圍城戰火]</span>
            )}
          </div>
        )}
      </div>

      {/* Mobile Floating Site Action CTA (< lg) */}
      {currentHasAction && !world.activeCombat && !world.activeDelve && !world.activeEncounter && (
        <div className="lg:hidden absolute bottom-14 inset-x-3 flex justify-center">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              if (!currentIsSettlement) {
                interactCurrentSite();
              }
              onOpenAdventureTab?.();
            }}
            className="w-full max-w-sm py-2.5 px-4 bg-teal-400 text-[#051115] border-2 border-lime-300 font-numeric font-black text-sm shadow-xl shadow-black/75 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Swords className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {currentIsSettlement
                ? `進入聚落「${currentTile.site!.name}」`
                : `探索「${currentTile.site?.name ?? currentTile.activeWar?.name ?? currentTile.activeThreat?.name}」`}
            </span>
          </button>
        </div>
      )}

      {/* Mobile Expandable 6-Direction Thumb Compass Pad */}
      <div
        className="lg:hidden absolute bottom-2.5 right-2.5 flex flex-col items-end gap-1.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {showThumbPad && (
          <div className="qud-panel p-2 grid grid-cols-3 gap-1.5 shadow-xl">
            {(
              [
                ['北', 0, -1],
                ['東北', 1, -1],
                ['東', 1, 0],
                ['西', -1, 0],
                ['西南', -1, 1],
                ['南', 0, 1],
              ] as const
            ).map(([label, dq, dr]) => (
              <button
                key={label}
                type="button"
                onClick={() => moveToHex({ q: hero.hex.q + dq, r: hero.hex.r + dr })}
                className="w-11 h-9 bg-[#040d11] border border-teal-400/50 text-xs text-lime-300 font-bold active:bg-teal-500/30"
              >
                {label}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          onClick={() => setShowThumbPad((v) => !v)}
          className={`qud-panel px-2.5 py-2 text-xs font-bold flex items-center gap-1 cursor-pointer ${
            showThumbPad ? 'border-lime-400 text-lime-300' : 'text-teal-200'
          }`}
        >
          <Navigation className="w-3.5 h-3.5" /> 羅盤移動
        </button>
      </div>

      {/* Bottom-Left Qud Legend & Controls */}
      <div
        className="absolute bottom-2.5 left-2.5 flex flex-col gap-1.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="hidden lg:flex qud-panel px-3 py-1.5 text-[11px] font-numeric text-teal-100/80 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 bg-lime-400 inline-block" /> 角色/可行
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 bg-teal-400 inline-block" /> 城堡/神壇
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 bg-[#e87a5d] inline-block" /> 城鎮/遺跡
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 bg-fuchsia-400 inline-block" /> 古墓/裂隙
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 bg-rose-500 inline-block" /> 巨獸/戰火
          </span>
          <span className="text-teal-500">點擊鄰格・WASD・拖曳縮放</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => focusCameraOn(world.hero.hex)}
            className="qud-panel px-2.5 py-2 lg:py-1.5 text-xs text-lime-300 hover:border-lime-400 flex items-center gap-1 cursor-pointer"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">定位角色</span>
          </button>
          <button
            type="button"
            onClick={() => setZoomSmooth(cameraRef.current.zoom + 6)}
            className="qud-panel p-2 lg:p-1.5 text-teal-300 hover:border-lime-400 cursor-pointer"
            title="放大"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoomSmooth(cameraRef.current.zoom - 6)}
            className="qud-panel p-2 lg:p-1.5 text-teal-300 hover:border-lime-400 cursor-pointer"
            title="縮小"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="hidden sm:inline qud-panel px-2 py-1 text-[11px] font-numeric text-teal-400">
            {Math.round((zoomUi / 44) * 100)}%
          </span>
          <div className="hidden lg:flex items-center gap-1 ml-2">
            {HEX_DIRECTIONS.map((d, i) => {
              const labels = ['東', '東北', '北', '西', '西南', '南'];
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() =>
                    moveToHex({ q: world.hero.hex.q + d.q, r: world.hero.hex.r + d.r })
                  }
                  className="qud-panel px-2 py-1 text-[10px] font-numeric text-teal-200 hover:text-lime-300 hover:border-lime-400 cursor-pointer"
                  title={`往${labels[i]}方移動 1 格`}
                >
                  {labels[i]}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
