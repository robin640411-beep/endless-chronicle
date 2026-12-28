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
  HEX_DIRECTIONS,
  coordKey,
  hexDistance,
  hexToPixel,
  pixelToHex,
} from '../engine/hexMath';
import { BIOME_INFO, SITE_TYPE_LABELS } from '../engine/regions';
import type { HexCoord, ResolvedHexTile, SiteType } from '../engine/types';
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

function drawBiomeMotif(
  ctx: CanvasRenderingContext2D,
  pattern: string,
  cx: number,
  cy: number,
  size: number,
  accent: string,
) {
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.fillStyle = accent;
  ctx.lineWidth = Math.max(1, size * 0.035);
  ctx.globalAlpha = 0.55;

  if (pattern === 'forest') {
    for (const [ox, oy] of [[-0.25, 0.1], [0.22, -0.05], [0, 0.25]]) {
      const tx = cx + ox * size;
      const ty = cy + oy * size;
      ctx.beginPath();
      ctx.moveTo(tx, ty - size * 0.2);
      ctx.lineTo(tx - size * 0.12, ty + size * 0.06);
      ctx.lineTo(tx + size * 0.12, ty + size * 0.06);
      ctx.closePath();
      ctx.stroke();
    }
  } else if (pattern === 'crags') {
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.36, cy + size * 0.2);
    ctx.lineTo(cx - size * 0.1, cy - size * 0.22);
    ctx.lineTo(cx + size * 0.08, cy + size * 0.08);
    ctx.lineTo(cx + size * 0.24, cy - size * 0.14);
    ctx.lineTo(cx + size * 0.38, cy + size * 0.2);
    ctx.stroke();
  } else if (pattern === 'marsh') {
    for (const oy of [-0.12, 0.14]) {
      ctx.beginPath();
      ctx.moveTo(cx - size * 0.3, cy + oy * size);
      ctx.quadraticCurveTo(cx, cy + (oy - 0.1) * size, cx + size * 0.3, cy + oy * size);
      ctx.stroke();
    }
  } else if (pattern === 'ash') {
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.25, cy - size * 0.15);
    ctx.lineTo(cx, cy + size * 0.04);
    ctx.lineTo(cx + size * 0.26, cy - size * 0.1);
    ctx.moveTo(cx, cy + size * 0.04);
    ctx.lineTo(cx - size * 0.12, cy + size * 0.26);
    ctx.stroke();
  } else if (pattern === 'crystal') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - size * 0.28);
    ctx.lineTo(cx + size * 0.14, cy);
    ctx.lineTo(cx, cy + size * 0.24);
    ctx.lineTo(cx - size * 0.14, cy);
    ctx.closePath();
    ctx.stroke();
  } else if (pattern === 'ruins') {
    ctx.strokeRect(cx - size * 0.24, cy - size * 0.16, size * 0.48, size * 0.32);
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.24, cy - size * 0.16);
    ctx.lineTo(cx + size * 0.24, cy + size * 0.16);
    ctx.stroke();
  } else if (pattern === 'stars') {
    for (const [ox, oy] of [[-0.24, -0.15], [0.22, -0.18], [0.08, 0.22], [-0.15, 0.2]]) {
      ctx.beginPath();
      ctx.arc(cx + ox * size, cy + oy * size, Math.max(1.2, size * 0.04), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSiteIcon(
  ctx: CanvasRenderingContext2D,
  type: SiteType,
  cx: number,
  cy: number,
  size: number,
  pulse: number,
) {
  ctx.save();
  const r = size * 0.36;

  if (type === 'citadel' || type === 'town' || type === 'village' || type === 'outpost') {
    ctx.fillStyle = type === 'citadel' ? '#f5c76e' : type === 'town' ? '#e5b96b' : '#cbb286';
    ctx.strokeStyle = '#18131d';
    ctx.lineWidth = 1.6;
    if (type === 'citadel') {
      ctx.beginPath();
      ctx.moveTo(cx - r, cy + r * 0.7);
      ctx.lineTo(cx - r, cy - r * 0.6);
      ctx.lineTo(cx - r * 0.45, cy - r * 0.6);
      ctx.lineTo(cx - r * 0.45, cy - r * 0.2);
      ctx.lineTo(cx - r * 0.15, cy - r * 0.2);
      ctx.lineTo(cx - r * 0.15, cy - r * 0.9);
      ctx.lineTo(cx + r * 0.15, cy - r * 0.9);
      ctx.lineTo(cx + r * 0.15, cy - r * 0.2);
      ctx.lineTo(cx + r * 0.45, cy - r * 0.2);
      ctx.lineTo(cx + r * 0.45, cy - r * 0.6);
      ctx.lineTo(cx + r, cy - r * 0.6);
      ctx.lineTo(cx + r, cy + r * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (type === 'town') {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.85, cy + r * 0.65);
      ctx.lineTo(cx - r * 0.85, cy - r * 0.15);
      ctx.lineTo(cx - r * 0.25, cy - r * 0.75);
      ctx.lineTo(cx + r * 0.25, cy - r * 0.15);
      ctx.lineTo(cx + r * 0.85, cy - r * 0.5);
      ctx.lineTo(cx + r * 0.85, cy + r * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (type === 'village') {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.65, cy + r * 0.55);
      ctx.lineTo(cx - r * 0.65, cy - r * 0.1);
      ctx.lineTo(cx, cy - r * 0.7);
      ctx.lineTo(cx + r * 0.65, cy - r * 0.1);
      ctx.lineTo(cx + r * 0.65, cy + r * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.35, cy + r * 0.7);
      ctx.lineTo(cx - r * 0.35, cy - r * 0.75);
      ctx.lineTo(cx + r * 0.65, cy - r * 0.4);
      ctx.lineTo(cx - r * 0.35, cy - r * 0.05);
      ctx.fill();
      ctx.stroke();
    }
  } else if (type === 'titan_lair' || type === 'corrupted_citadel') {
    const col = type === 'titan_lair' ? '#ef4444' : '#c084fc';
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(cx, cy, r * (0.85 + pulse * 0.25), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.75);
    ctx.lineTo(cx + r * 0.65, cy + r * 0.55);
    ctx.lineTo(cx - r * 0.65, cy + r * 0.55);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'ancestor_tomb' || type === 'hero_monument') {
    const col = type === 'ancestor_tomb' ? '#c084fc' : '#facc15';
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r * (0.9 + pulse * 0.2), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.fillRect(cx - r * 0.32, cy - r * 0.68, r * 0.64, r * 1.25);
  } else if (type === 'shrine') {
    ctx.fillStyle = '#7dd3fc';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.9);
    ctx.lineTo(cx + r * 0.55, cy);
    ctx.lineTo(cx, cy + r * 0.9);
    ctx.lineTo(cx - r * 0.55, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (type === 'battlefield') {
    ctx.strokeStyle = '#f87171';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.6, cy - r * 0.6);
    ctx.lineTo(cx + r * 0.6, cy + r * 0.6);
    ctx.moveTo(cx + r * 0.6, cy - r * 0.6);
    ctx.lineTo(cx - r * 0.6, cy + r * 0.6);
    ctx.stroke();
  } else {
    const archColor =
      type === 'rift_cavern'
        ? '#c084fc'
        : type === 'arcane_spire'
          ? '#60a5fa'
          : type === 'abandoned_mine'
            ? '#fbbf24'
            : '#fb923c';
    ctx.fillStyle = '#0c0a12';
    ctx.strokeStyle = archColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.58, Math.PI, 0);
    ctx.lineTo(cx + r * 0.58, cy + r * 0.65);
    ctx.lineTo(cx - r * 0.58, cy + r * 0.65);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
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
  const cameraRef = useRef({ x: 0, y: 0, zoom: 40 });
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ active: boolean; startDist: number; startZoom: number }>({
    active: false,
    startDist: 0,
    startZoom: 40,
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
  const [zoomUi, setZoomUi] = useState(40);
  const [showThumbPad, setShowThumbPad] = useState(false);
  const hoverCoordRef = useRef<HexCoord | null>(null);

  useEffect(() => {
    if (!cameraTarget) return;
    const p = hexToPixel(cameraTarget.q, cameraTarget.r, cameraRef.current.zoom);
    cameraRef.current.x = p.x;
    cameraRef.current.y = p.y;
  }, [cameraTarget, cameraRequestNonce]);

  // Keyboard navigation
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

  // Main Canvas 2D render loop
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

      ctx.fillStyle = '#0c0b10';
      ctx.fillRect(0, 0, vw, vh);

      ctx.strokeStyle = 'rgba(202, 160, 86, 0.05)';
      ctx.lineWidth = 1;
      for (let gx = (-(cameraRef.current.x % 120) + 120) % 120; gx < vw; gx += 120) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, vh);
        ctx.stroke();
      }
      for (let gy = (-(cameraRef.current.y % 120) + 120) % 120; gy < vh; gy += 120) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(vw, gy);
        ctx.stroke();
      }

      const size = cameraRef.current.zoom;
      const camX = cameraRef.current.x;
      const camY = cameraRef.current.y;
      const pulse = 0.5 + 0.5 * Math.sin(now * 0.004);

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
            ctx.fillStyle = markedLabel ? '#1b1624' : '#111017';
            ctx.fill();
            ctx.strokeStyle = markedLabel ? 'rgba(245, 199, 110, 0.35)' : 'rgba(180, 145, 88, 0.07)';
            ctx.lineWidth = markedLabel ? 1.5 : 1;
            ctx.stroke();

            if (markedLabel) {
              ctx.fillStyle = '#fbbf24';
              ctx.beginPath();
              ctx.arc(sx, sy, Math.max(3, size * 0.13), 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = `rgba(251, 191, 36, ${0.4 + pulse * 0.45})`;
              ctx.lineWidth = 1.6;
              ctx.beginPath();
              ctx.arc(sx, sy, size * (0.28 + pulse * 0.12), 0, Math.PI * 2);
              ctx.stroke();
            }
            continue;
          }

          const tile = getHexTile(wState, q, r);
          const bInfo = BIOME_INFO[tile.biome];

          ctx.fillStyle = bInfo.fillHex;
          ctx.fill();

          if (tile.controllingFactionId && factionColors.has(tile.controllingFactionId)) {
            const fc = factionColors.get(tile.controllingFactionId)!;
            ctx.strokeStyle = `${fc}88`;
            ctx.lineWidth = 2;
            ctx.stroke();
          } else {
            ctx.strokeStyle = 'rgba(202, 160, 86, 0.22)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }

          drawBiomeMotif(ctx, bInfo.pattern, sx, sy, size, bInfo.accentHex);

          if (tile.isRoad) {
            ctx.save();
            ctx.fillStyle = 'rgba(235, 198, 128, 0.55)';
            ctx.beginPath();
            ctx.arc(sx, sy + size * 0.42, Math.max(2, size * 0.07), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          if (tile.site) {
            drawSiteIcon(ctx, tile.site.type, sx, sy, size, pulse);
            if (size >= 30) {
              ctx.save();
              ctx.font = `600 ${Math.min(11, Math.max(9, size * 0.24))}px "Noto Sans TC", sans-serif`;
              ctx.textAlign = 'center';
              ctx.fillStyle = 'rgba(11, 10, 14, 0.82)';
              const label = tile.site.name.slice(0, 7);
              const tw = ctx.measureText(label).width + 8;
              ctx.fillRect(sx - tw / 2, sy + size * 0.38, tw, 14);
              ctx.fillStyle =
                tile.site.type === 'titan_lair'
                  ? '#fca5a5'
                  : tile.site.type === 'ancestor_tomb'
                    ? '#e9d5ff'
                    : '#f3e5c8';
              ctx.fillText(label, sx, sy + size * 0.38 + 10.5);
              ctx.restore();
            }
          }

          if (tile.activeWar) {
            ctx.save();
            ctx.strokeStyle = `rgba(239, 68, 68, ${0.55 + pulse * 0.45})`;
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(sx, sy, size * 0.68, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          if (tile.activeThreat && tile.site?.type !== 'titan_lair') {
            ctx.save();
            ctx.strokeStyle = `rgba(245, 158, 11, ${0.45 + pulse * 0.45})`;
            ctx.setLineDash([4, 3]);
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(sx, sy, size * 0.62, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          if (isAdj && !wState.activeCombat && !wState.activeDelve && !wState.activeEncounter) {
            drawHexPolygon(ctx, sx, sy, size - 2.5);
            ctx.strokeStyle = isHover ? 'rgba(251, 191, 36, 0.95)' : 'rgba(251, 191, 36, 0.34)';
            ctx.lineWidth = isHover ? 2.6 : 1.5;
            ctx.stroke();
          } else if (isHover) {
            drawHexPolygon(ctx, sx, sy, size - 2);
            ctx.strokeStyle = 'rgba(243, 229, 200, 0.6)';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }
        }
      }

      // Render Hero Token
      const hp = hexToPixel(heroHex.q, heroHex.r, size);
      const hx = hp.x - camX + vw / 2;
      const hy = hp.y - camY + vh / 2;

      ctx.save();
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.55 + pulse * 0.45})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(hx, hy, size * (0.42 + pulse * 0.08), 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#140f19';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(hx, hy - size * 0.38);
      ctx.lineTo(hx + size * 0.26, hy + size * 0.14);
      ctx.lineTo(hx, hy + size * 0.34);
      ctx.lineTo(hx - size * 0.26, hy + size * 0.14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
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
    const nextZoom = Math.max(24, Math.min(64, nextZoomRaw));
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

    // Two-finger pinch-to-zoom on mobile!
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
      <canvas ref={canvasRef} className="w-full h-full block" />

      {/* Mobile Compact Vital Mini-HUD Pill (visible only < lg) */}
      <div className="lg:hidden pointer-events-none absolute top-2 inset-x-2 flex justify-center">
        <div className="parchment-panel rounded-full px-3 py-1 text-[11px] font-numeric flex items-center gap-2.5 shadow-lg">
          <span className="text-rose-300 inline-flex items-center gap-0.5 font-bold">
            <Heart className="w-3 h-3" /> {hero.hp}/{hero.maxHp}
          </span>
          <span className="text-amber-300 inline-flex items-center gap-0.5">
            <Zap className="w-3 h-3" /> {hero.stamina}
          </span>
          <span className="text-purple-300 inline-flex items-center gap-0.5">
            <Flame className="w-3 h-3" /> {hero.corruption}
          </span>
          <span className="text-yellow-300 inline-flex items-center gap-0.5">
            <Coins className="w-3 h-3" /> {hero.gold}
          </span>
          <span className="text-stone-300 inline-flex items-center gap-0.5">
            <Utensils className="w-3 h-3" /> {hero.consumables.rations}
          </span>
        </div>
      </div>

      {/* Top-Left Region & Coordinates Cartouche */}
      <div className="pointer-events-none absolute top-11 lg:top-3 left-2.5 lg:left-3 parchment-panel rounded-lg px-3 py-1.5 lg:px-3.5 lg:py-2 text-[11px] lg:text-xs max-w-[235px] lg:max-w-xs">
        <div className="flex items-center gap-1.5 text-amber-300 font-chronicle font-bold">
          <Compass className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{inspected.regionName}</span>
          <span className="font-numeric text-[10px] text-amber-400/80">
            ({inspected.q},{inspected.r})
          </span>
        </div>
        <div className="text-stone-300 mt-0.5 flex flex-wrap items-center gap-x-1.5">
          <span>{BIOME_INFO[inspected.biome].name}</span>
          <span className="text-stone-500">｜</span>
          <span>階級 {inspected.frontierTier}</span>
          {inspected.isRoad && <span className="text-amber-300">｜商道</span>}
        </div>
        {inspectedFaction && !inspectedFaction.isExtinct && (
          <div className="text-[10px] mt-0.5 truncate" style={{ color: inspectedFaction.color }}>
            疆域：{inspectedFaction.name}
          </div>
        )}
        {inspected.site && (
          <div className="text-[10px] lg:text-[11px] text-amber-200 mt-1 border-t border-amber-500/20 pt-1">
            <span className="font-bold">
              {inspected.site.name}（{SITE_TYPE_LABELS[inspected.site.type].name}）
            </span>
            {inspected.siteState?.underSiegeByFactionId && (
              <span className="ml-1 text-rose-400 font-bold">【圍城！】</span>
            )}
          </div>
        )}
      </div>

      {/* Mobile Floating Current-Tile Quick Action CTA (visible < lg) */}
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
            className="w-full max-w-sm py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 text-stone-950 font-chronicle font-black text-sm shadow-xl shadow-black/60 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Swords className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {currentIsSettlement
                ? `進入聚落「${currentTile.site!.name}」（交談・市集・懸賞）`
                : `探索「${currentTile.site?.name ?? currentTile.activeWar?.name ?? currentTile.activeThreat?.name}」`}
            </span>
          </button>
        </div>
      )}

      {/* Mobile Expandable 6-Direction Thumb Compass Pad (bottom-right) */}
      <div
        className="lg:hidden absolute bottom-2.5 right-2.5 flex flex-col items-end gap-1.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        {showThumbPad && (
          <div className="parchment-panel rounded-xl p-2 grid grid-cols-3 gap-1.5 shadow-xl">
            <button
              type="button"
              onClick={() => moveToHex({ q: hero.hex.q, r: hero.hex.r - 1 })}
              className="w-11 h-9 rounded-lg bg-stone-900 border border-amber-500/35 text-xs text-amber-100 font-bold active:bg-amber-600/40"
            >
              北
            </button>
            <button
              type="button"
              onClick={() => moveToHex({ q: hero.hex.q + 1, r: hero.hex.r - 1 })}
              className="w-11 h-9 rounded-lg bg-stone-900 border border-amber-500/35 text-xs text-amber-100 font-bold active:bg-amber-600/40"
            >
              東北
            </button>
            <button
              type="button"
              onClick={() => moveToHex({ q: hero.hex.q + 1, r: hero.hex.r })}
              className="w-11 h-9 rounded-lg bg-stone-900 border border-amber-500/35 text-xs text-amber-100 font-bold active:bg-amber-600/40"
            >
              東
            </button>
            <button
              type="button"
              onClick={() => moveToHex({ q: hero.hex.q - 1, r: hero.hex.r })}
              className="w-11 h-9 rounded-lg bg-stone-900 border border-amber-500/35 text-xs text-amber-100 font-bold active:bg-amber-600/40"
            >
              西
            </button>
            <button
              type="button"
              onClick={() => moveToHex({ q: hero.hex.q - 1, r: hero.hex.r + 1 })}
              className="w-11 h-9 rounded-lg bg-stone-900 border border-amber-500/35 text-xs text-amber-100 font-bold active:bg-amber-600/40"
            >
              西南
            </button>
            <button
              type="button"
              onClick={() => moveToHex({ q: hero.hex.q, r: hero.hex.r + 1 })}
              className="w-11 h-9 rounded-lg bg-stone-900 border border-amber-500/35 text-xs text-amber-100 font-bold active:bg-amber-600/40"
            >
              南
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => setShowThumbPad((v) => !v)}
          className={`parchment-panel px-2.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer ${
            showThumbPad ? 'border-amber-400 text-amber-200' : 'text-stone-300'
          }`}
        >
          <Navigation className="w-3.5 h-3.5" /> 羅盤移動
        </button>
      </div>

      {/* Bottom-Left Map Legend & Controls */}
      <div
        className="absolute bottom-2.5 left-2.5 flex flex-col gap-1.5"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="hidden lg:flex parchment-panel rounded-lg px-3 py-1.5 text-[11px] text-stone-300 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" /> 英雄／聚落
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-orange-400 inline-block" /> 地下城
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-sky-300 inline-block" /> 神壇
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-purple-400 inline-block" /> 先祖古墓
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> 巨獸／戰火
          </span>
          <span className="text-stone-500">點擊相鄰六角格或 WASD 移動・拖曳地圖</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => focusCameraOn(world.hero.hex)}
            className="parchment-panel px-2.5 py-2 lg:py-1.5 rounded-lg text-xs text-amber-200 hover:border-amber-400 flex items-center gap-1 cursor-pointer"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">定位英雄</span>
          </button>
          <button
            type="button"
            onClick={() => setZoomSmooth(cameraRef.current.zoom + 6)}
            className="parchment-panel p-2 lg:p-1.5 rounded-lg text-amber-200 hover:border-amber-400 cursor-pointer"
            title="放大"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setZoomSmooth(cameraRef.current.zoom - 6)}
            className="parchment-panel p-2 lg:p-1.5 rounded-lg text-amber-200 hover:border-amber-400 cursor-pointer"
            title="縮小"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <span className="hidden sm:inline parchment-panel px-2 py-1 rounded text-[11px] font-numeric text-stone-400">
            {Math.round((zoomUi / 40) * 100)}%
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
                  className="parchment-panel px-2 py-1 rounded text-[10px] text-stone-300 hover:text-amber-200 hover:border-amber-400 cursor-pointer"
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
