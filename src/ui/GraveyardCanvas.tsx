'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, LocateFixed, Maximize2, Minus, Plus, Sparkles } from 'lucide-react';
import type { DistrictLayout, GraveyardLayoutResult, MonumentLayout, Tombstone } from '@/core/types';

export interface CameraTarget {
  x: number;
  y: number;
  zoom: number;
  nonce: number;
}

interface GraveyardCanvasProps {
  layout: GraveyardLayoutResult;
  visibleIds: Set<string>;
  matchedIds: Set<string> | null;
  selectedId: string | null;
  highlightedCommitSha: string | null;
  timelineCutoffMs: number;
  daylight: boolean;
  cameraTarget: CameraTarget | null;
  onSelectTombstone: (tombstone: Tombstone) => void;
}

interface Firefly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  size: number;
  color: string;
}

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

export function GraveyardCanvas({
  layout,
  visibleIds,
  matchedIds,
  selectedId,
  highlightedCommitSha,
  timelineCutoffMs,
  daylight,
  cameraTarget,
  onSelectTombstone,
}: GraveyardCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const cameraRef = useRef({
    x: 0,
    y: 0,
    zoom: 0.9,
    targetX: 0,
    targetY: 0,
    targetZoom: 0.9,
    animating: false,
  });

  const dragRef = useRef({
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
    camStartX: 0,
    camStartY: 0,
  });

  const pointerRef = useRef({
    screenX: -1000,
    screenY: -1000,
    smoothX: -1000,
    smoothY: -1000,
    inside: false,
  });

  const riseProgressRef = useRef<Map<string, number>>(new Map());
  const firefliesRef = useRef<Firefly[]>([]);

  const [hoveredMonument, setHoveredMonument] = useState<{
    monument: MonumentLayout;
    screenX: number;
    screenY: number;
  } | null>(null);
  const [zoomDisplay, setZoomDisplay] = useState(90);

  // Fit entire graveyard cleanly in view
  const fitToGraveyard = useCallback(
    (animate = true) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const { bounds } = layout;
      const centerX = (bounds.minX + bounds.maxX) / 2;
      const centerY = (bounds.minY + bounds.maxY) / 2;
      const scaleX = (rect.width - 64) / Math.max(400, bounds.width);
      const scaleY = (rect.height - 96) / Math.max(300, bounds.height);
      const nextZoom = Math.max(0.32, Math.min(1.15, Math.min(scaleX, scaleY)));

      const cam = cameraRef.current;
      cam.targetX = centerX;
      cam.targetY = centerY;
      cam.targetZoom = nextZoom;
      if (!animate) {
        cam.x = centerX;
        cam.y = centerY;
        cam.zoom = nextZoom;
        cam.animating = false;
      } else {
        cam.animating = true;
      }
      setZoomDisplay(Math.round(nextZoom * 100));
    },
    [layout],
  );

  // Re-fit when layout changes (switching repos)
  useEffect(() => {
    riseProgressRef.current.clear();
    fitToGraveyard(false);

    // Seed ambient fireflies across world bounds
    const { bounds } = layout;
    const count = 48;
    const flies: Firefly[] = [];
    for (let i = 0; i < count; i++) {
      const t = i / count;
      flies.push({
        x: bounds.minX + ((i * 197.3) % Math.max(400, bounds.width)),
        y: bounds.minY + ((i * 131.7) % Math.max(300, bounds.height)),
        vx: (Math.sin(i * 1.7) * 0.18),
        vy: -0.14 - (i % 5) * 0.04,
        phase: t * Math.PI * 2,
        size: 1.4 + (i % 3) * 0.7,
        color: i % 4 === 0 ? '#2DD4BF' : i % 3 === 0 ? '#D4AF37' : '#A78BFA',
      });
    }
    firefliesRef.current = flies;
  }, [layout, fitToGraveyard]);

  // Respond to external camera fly-to requests (e.g. clicking a Cursed District or search match)
  useEffect(() => {
    if (!cameraTarget) return;
    const cam = cameraRef.current;
    cam.targetX = cameraTarget.x;
    cam.targetY = cameraTarget.y;
    cam.targetZoom = cameraTarget.zoom;
    cam.animating = true;
    setZoomDisplay(Math.round(cameraTarget.zoom * 100));
  }, [cameraTarget]);

  // Hit-testing helper from screen coordinates to world monument
  const hitTestMonument = useCallback(
    (clientX: number, clientY: number): MonumentLayout | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const cam = cameraRef.current;

      const worldX = (sx - rect.width / 2) / cam.zoom + cam.x;
      const worldY = (sy - rect.height / 2) / cam.zoom + cam.y;

      // Check in reverse render order (front-most first)
      for (let i = layout.monuments.length - 1; i >= 0; i--) {
        const m = layout.monuments[i];
        if (!visibleIds.has(m.tombstone.id)) continue;
        // Include tall vertical monument extension above footprint for intuitive clicking
        const topY = m.y - Math.max(0, m.monumentHeight - m.height * 0.65);
        if (
          worldX >= m.x - 6 &&
          worldX <= m.x + m.width + 6 &&
          worldY >= topY &&
          worldY <= m.y + m.height + 6
        ) {
          return m;
        }
      }
      return null;
    },
    [layout.monuments, visibleIds],
  );

  // Pointer handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const cam = cameraRef.current;
    cam.animating = false;
    dragRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      camStartX: cam.x,
      camStartY: cam.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    pointerRef.current.screenX = sx;
    pointerRef.current.screenY = sy;
    pointerRef.current.inside = true;
    if (pointerRef.current.smoothX < -500) {
      pointerRef.current.smoothX = sx;
      pointerRef.current.smoothY = sy;
    }

    if (dragRef.current.dragging) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) {
        dragRef.current.moved = true;
      }
      const cam = cameraRef.current;
      cam.x = dragRef.current.camStartX - dx / cam.zoom;
      cam.y = dragRef.current.camStartY - dy / cam.zoom;
      setHoveredMonument(null);
      return;
    }

    const hit = hitTestMonument(e.clientX, e.clientY);
    if (hit) {
      setHoveredMonument({ monument: hit, screenX: sx, screenY: sy });
    } else {
      setHoveredMonument(null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasClick = !dragRef.current.moved;
    dragRef.current.dragging = false;

    if (wasClick) {
      const hit = hitTestMonument(e.clientX, e.clientY);
      if (hit) {
        onSelectTombstone(hit.tombstone);
      }
    }
  };

  const handlePointerLeave = () => {
    pointerRef.current.inside = false;
    dragRef.current.dragging = false;
    setHoveredMonument(null);
  };

  // Cursor-centered zoom on wheel
  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cam = cameraRef.current;
    cam.animating = false;

    const worldBeforeX = (sx - rect.width / 2) / cam.zoom + cam.x;
    const worldBeforeY = (sy - rect.height / 2) / cam.zoom + cam.y;

    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    const nextZoom = Math.max(0.28, Math.min(2.35, cam.zoom * factor));
    cam.zoom = nextZoom;

    cam.x = worldBeforeX - (sx - rect.width / 2) / nextZoom;
    cam.y = worldBeforeY - (sy - rect.height / 2) / nextZoom;
    setZoomDisplay(Math.round(nextZoom * 100));
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [handleWheel]);

  const adjustZoom = (delta: number) => {
    const cam = cameraRef.current;
    const next = Math.max(0.28, Math.min(2.35, cam.zoom * delta));
    cam.targetX = cam.x;
    cam.targetY = cam.y;
    cam.targetZoom = next;
    cam.animating = true;
    setZoomDisplay(Math.round(next * 100));
  };

  // Main 60-FPS rendering loop with viewport culling
  useEffect(() => {
    let rafId = 0;

    const drawDistrict = (
      ctx: CanvasRenderingContext2D,
      d: DistrictLayout,
      isDaylight: boolean,
    ) => {
      // Cursed Ground soil pad
      ctx.save();
      const radius = 14;
      ctx.beginPath();
      ctx.roundRect(d.x, d.y, d.width, d.height, radius);

      if (isDaylight) {
        ctx.fillStyle = d.cursedIntensity > 0.65 ? '#F5EAEB' : '#EFECE4';
      } else {
        ctx.fillStyle = '#120E1D';
      }
      ctx.fill();

      // Cursed Grounds crimson underglow for high-churn directories
      if (d.cursedIntensity > 0.35 && !isDaylight) {
        const grad = ctx.createRadialGradient(
          d.x + d.width / 2,
          d.y + d.height / 2,
          20,
          d.x + d.width / 2,
          d.y + d.height / 2,
          Math.max(d.width, d.height) * 0.68,
        );
        grad.addColorStop(0, `rgba(244, 63, 94, ${0.06 + d.cursedIntensity * 0.13})`);
        grad.addColorStop(1, 'rgba(244, 63, 94, 0)');
        ctx.fillStyle = grad;
        ctx.fill();
      }

      // Wrought-iron perimeter border
      ctx.strokeStyle = isDaylight
        ? d.cursedIntensity > 0.65
          ? 'rgba(190, 18, 60, 0.55)'
          : 'rgba(45, 35, 70, 0.38)'
        : d.cursedIntensity > 0.65
          ? 'rgba(244, 63, 94, 0.45)'
          : 'rgba(139, 92, 246, 0.28)';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Subtle wrought-iron fence spikes along top edge
      const spikeStep = 28;
      ctx.strokeStyle = isDaylight ? 'rgba(45, 35, 70, 0.28)' : 'rgba(139, 92, 246, 0.25)';
      ctx.lineWidth = 1.2;
      for (let sx = d.x + 22; sx < d.x + d.width - 20; sx += spikeStep) {
        ctx.beginPath();
        ctx.moveTo(sx, d.y);
        ctx.lineTo(sx, d.y - 7);
        ctx.stroke();
      }

      // Corner stone pillars
      const corners = [
        [d.x, d.y],
        [d.x + d.width, d.y],
        [d.x, d.y + d.height],
        [d.x + d.width, d.y + d.height],
      ];
      ctx.fillStyle = isDaylight ? '#4B4261' : '#2C2642';
      for (const [cx, cy] of corners) {
        ctx.fillRect(cx - 5, cy - 5, 10, 10);
      }

      // Engraved gothic district plaque
      const plaqueW = Math.min(d.width - 36, Math.max(190, d.displayName.length * 10.5 + 56));
      const plaqueX = d.x + 18;
      const plaqueY = d.y + 14;

      ctx.fillStyle = isDaylight ? '#FFFFFF' : '#1B162C';
      ctx.strokeStyle = isDaylight ? 'rgba(45, 35, 70, 0.32)' : 'rgba(139, 92, 246, 0.38)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.roundRect(plaqueX, plaqueY, plaqueW, 34, 7);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isDaylight ? '#181226' : '#EDE9F5';
      ctx.font = '600 13px Cinzel, Georgia, serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(truncateLabel(d.displayName, 26), plaqueX + 12, plaqueY + 12);

      ctx.fillStyle = isDaylight ? '#4B4261' : '#968CB5';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillText(
        `${d.directory}  •  ${d.linesDeleted.toLocaleString()} LOC buried`,
        plaqueX + 12,
        plaqueY + 25,
      );

      ctx.restore();
    };

    const drawMonument = (
      ctx: CanvasRenderingContext2D,
      m: MonumentLayout,
      rise: number,
      timeSec: number,
      isSelected: boolean,
      isHovered: boolean,
      isHighlighted: boolean,
      isDimmed: boolean,
      isDaylight: boolean,
    ) => {
      const { tombstone, monumentKind, monumentHeight, weathering } = m;
      ctx.save();
      ctx.globalAlpha = isDimmed ? 0.24 : Math.min(1, 0.2 + rise * 0.8);

      const baseX = m.centerX;
      const baseY = m.y + m.height - 14;
      const riseOffset = (1 - rise) * 34;

      // Ground earth mound + cast shadow
      ctx.fillStyle = isDaylight ? 'rgba(20, 16, 32, 0.14)' : 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.ellipse(baseX + 8, baseY + 5, m.width * 0.44, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      // Freshly rising spectral earth ring during timeline playback
      if (rise < 0.98 && !isDaylight) {
        ctx.strokeStyle = `rgba(139, 92, 246, ${(1 - rise) * 0.9})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(baseX, baseY + 3, m.width * (0.55 - rise * 0.12), 14, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Spectral Violet halo for referenced tombstones / selected / hovered / highlighted purge commit
      const pulse = isDaylight ? 0.85 : 0.72 + Math.sin(timeSec * 2.4 + m.crackSeed * 12) * 0.28;
      if (isSelected || isHovered || isHighlighted || tombstone.referencedRecently) {
        const glowColor = isHighlighted
          ? `rgba(244, 63, 94, ${0.42 * pulse})`
          : isSelected
            ? `rgba(45, 212, 191, ${0.46 * pulse})`
            : `rgba(139, 92, 246, ${(isHovered ? 0.45 : 0.28) * pulse})`;

        const halo = ctx.createRadialGradient(
          baseX,
          baseY - monumentHeight * 0.45,
          8,
          baseX,
          baseY - monumentHeight * 0.45,
          m.width * 0.85,
        );
        halo.addColorStop(0, glowColor);
        halo.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(baseX, baseY - monumentHeight * 0.45, m.width * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      // Apply subtle stone tilt & rise transform
      ctx.translate(baseX, baseY + riseOffset);
      ctx.rotate(m.tiltAngle);

      const h = monumentHeight * (0.45 + 0.55 * rise);
      const stoneFill = isDaylight
        ? isSelected
          ? '#EDE9FE'
          : '#DFDAD0'
        : isSelected
          ? '#2D2547'
          : isHovered
            ? '#28233E'
            : '#1E1B2E';

      const stoneSide = isDaylight ? '#BDB6A8' : '#131020';
      const stoneStroke = isSelected
        ? isDaylight
          ? '#0F766E'
          : '#2DD4BF'
        : isHighlighted
          ? '#F43F5E'
          : isHovered
            ? isDaylight
              ? '#5B21B6'
              : '#A78BFA'
            : tombstone.referencedRecently
              ? isDaylight
                ? '#5B21B6'
                : '#8B5CF6'
              : isDaylight
                ? '#5C5470'
                : '#3D3759';

      if (monumentKind === 'mausoleum') {
        // MAUSOLEUM (deleted directory or >=450 LOC)
        const mw = 112;
        const mh = Math.max(76, h * 0.68);

        // 3D Right side wall
        ctx.fillStyle = stoneSide;
        ctx.beginPath();
        ctx.moveTo(mw / 2, 0);
        ctx.lineTo(mw / 2 + 12, -8);
        ctx.lineTo(mw / 2 + 12, -mh - 8);
        ctx.lineTo(mw / 2, -mh);
        ctx.closePath();
        ctx.fill();

        // Main stone facade
        ctx.fillStyle = stoneFill;
        ctx.strokeStyle = stoneStroke;
        ctx.lineWidth = isSelected || isHovered ? 2.4 : 1.5;
        ctx.fillRect(-mw / 2, -mh, mw, mh);
        ctx.strokeRect(-mw / 2, -mh, mw, mh);

        // Triangular gothic pediment roof
        ctx.beginPath();
        ctx.moveTo(-mw / 2 - 8, -mh);
        ctx.lineTo(0, -mh - 26);
        ctx.lineTo(mw / 2 + 8, -mh);
        ctx.closePath();
        ctx.fillStyle = isDaylight ? '#CFC8BA' : '#25203A';
        ctx.fill();
        ctx.stroke();

        // Flanking columns
        ctx.fillStyle = isDaylight ? '#C5BEB0' : '#2A2540';
        ctx.fillRect(-mw / 2 + 7, -mh + 4, 9, mh - 4);
        ctx.fillRect(mw / 2 - 16, -mh + 4, 9, mh - 4);

        // Arched crypt doorway with subtle glowing slit
        ctx.fillStyle = isDaylight ? '#2E2640' : '#08060E';
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        ctx.lineTo(-16, -32);
        ctx.arc(0, -32, 16, Math.PI, 0);
        ctx.lineTo(16, 0);
        ctx.closePath();
        ctx.fill();

        // Glowing crypt eyes/slit
        ctx.fillStyle = isDaylight ? '#5B21B6' : '#8B5CF6';
        ctx.fillRect(-1.5, -36, 3, 18);
      } else if (monumentKind === 'obelisk') {
        // OBELISK (>=200 LOC)
        const baseW = 42;
        const topW = 22;
        const obH = Math.max(84, h * 0.88);

        // Stepped stone pedestal
        ctx.fillStyle = stoneSide;
        ctx.fillRect(-baseW / 2 - 8, -10, baseW + 16, 10);
        ctx.strokeStyle = stoneStroke;
        ctx.lineWidth = isSelected || isHovered ? 2.2 : 1.4;
        ctx.strokeRect(-baseW / 2 - 8, -10, baseW + 16, 10);

        // 3D beveled side face
        ctx.fillStyle = stoneSide;
        ctx.beginPath();
        ctx.moveTo(baseW / 2, -10);
        ctx.lineTo(baseW / 2 + 9, -15);
        ctx.lineTo(topW / 2 + 7, -obH + 14);
        ctx.lineTo(0, -obH - 12);
        ctx.lineTo(topW / 2, -obH + 16);
        ctx.closePath();
        ctx.fill();

        // Front tapered obelisk shaft + pyramidion tip
        ctx.fillStyle = stoneFill;
        ctx.beginPath();
        ctx.moveTo(-baseW / 2, -10);
        ctx.lineTo(-topW / 2, -obH + 16);
        ctx.lineTo(0, -obH - 12);
        ctx.lineTo(topW / 2, -obH + 16);
        ctx.lineTo(baseW / 2, -10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Carved vertical spectral rune line
        ctx.strokeStyle = tombstone.referencedRecently
          ? '#A78BFA'
          : isDaylight
            ? '#5B21B6'
            : 'rgba(139, 92, 246, 0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, -obH + 22);
        ctx.lineTo(0, -24);
        ctx.stroke();
      } else {
        // CLASSIC GOTHIC TOMBSTONE (<200 LOC)
        const tw = 66;
        const th = Math.max(52, Math.min(82, h * 0.8));
        const archR = tw / 2;

        // 3D depth edge
        ctx.fillStyle = stoneSide;
        ctx.beginPath();
        ctx.moveTo(tw / 2, 0);
        ctx.lineTo(tw / 2 + 7, -4);
        ctx.lineTo(tw / 2 + 7, -(th - archR) - 4);
        ctx.arc(7, -(th - archR) - 4, archR, 0, -Math.PI / 2, true);
        ctx.lineTo(0, -th);
        ctx.closePath();
        ctx.fill();

        // Front arched headstone
        ctx.fillStyle = stoneFill;
        ctx.strokeStyle = stoneStroke;
        ctx.lineWidth = isSelected || isHovered ? 2.3 : 1.4;
        ctx.beginPath();
        ctx.moveTo(-tw / 2, 0);
        ctx.lineTo(-tw / 2, -(th - archR));
        ctx.arc(0, -(th - archR), archR, Math.PI, 0);
        ctx.lineTo(tw / 2, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Subtle inner stone bevel & engraved R.I.P. cross / epitaph lines
        ctx.strokeStyle = isDaylight ? 'rgba(45,35,70,0.28)' : 'rgba(226, 220, 232, 0.22)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-14, -th + 22);
        ctx.lineTo(14, -th + 22);
        ctx.moveTo(-18, -th + 30);
        ctx.lineTo(18, -th + 30);
        ctx.moveTo(-10, -th + 38);
        ctx.lineTo(10, -th + 38);
        ctx.stroke();
      }

      // Weathering cracks & moss patches driven by deletion age (FR-03)
      if (weathering > 0.18) {
        const crackAlpha = Math.min(0.75, weathering * 0.78);
        ctx.strokeStyle = isDaylight
          ? `rgba(40, 32, 50, ${crackAlpha * 0.65})`
          : `rgba(9, 7, 16, ${crackAlpha})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        const cx = (m.crackSeed - 0.5) * 26;
        ctx.moveTo(cx, -h * 0.52);
        ctx.lineTo(cx + 6, -h * 0.42);
        ctx.lineTo(cx + 2, -h * 0.31);
        ctx.stroke();

        // Moss patches along stone base and shoulder
        const mossCount = Math.ceil(weathering * 4);
        ctx.fillStyle = isDaylight
          ? `rgba(21, 128, 61, ${0.32 + weathering * 0.28})`
          : `rgba(45, 212, 191, ${0.14 + weathering * 0.24})`;
        for (let k = 0; k < mossCount; k++) {
          const seed = m.mossSeeds[k % m.mossSeeds.length];
          const mx = (seed - 0.5) * 44;
          const my = -4 - (k % 2) * 8;
          ctx.beginPath();
          ctx.ellipse(mx, my, 6 + seed * 5, 3 + seed * 2, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Engraved name plate below monument (crisp Inter / JetBrains Mono readability)
      ctx.rotate(-m.tiltAngle);
      const label = truncateLabel(tombstone.symbolName, 17);
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      const textWidth = ctx.measureText(label).width;
      const pillW = Math.max(58, textWidth + 14);

      ctx.fillStyle = isDaylight
        ? isSelected
          ? '#110D1B'
          : 'rgba(255, 255, 255, 0.94)'
        : isSelected
          ? '#2DD4BF'
          : 'rgba(13, 10, 24, 0.88)';
      ctx.strokeStyle = isSelected
        ? isDaylight
          ? '#0F766E'
          : '#2DD4BF'
        : isDaylight
          ? 'rgba(45, 35, 70, 0.3)'
          : 'rgba(139, 92, 246, 0.32)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-pillW / 2, 6, pillW, 18, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isDaylight
        ? isSelected
          ? '#FFFFFF'
          : '#110D1B'
        : isSelected
          ? '#090710'
          : '#EDE9F5';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 0, 15.5);

      // LOC badge indicator on obelisks & mausoleums
      if (monumentKind !== 'tombstone') {
        const badgeText = `${tombstone.linesDeleted} LOC`;
        ctx.font = '600 9px "JetBrains Mono", monospace';
        const bw = ctx.measureText(badgeText).width + 10;
        ctx.fillStyle =
          monumentKind === 'mausoleum'
            ? isDaylight
              ? '#9F1239'
              : 'rgba(244, 63, 94, 0.85)'
            : isDaylight
              ? '#5B21B6'
              : 'rgba(139, 92, 246, 0.88)';
        ctx.beginPath();
        ctx.roundRect(-bw / 2, -h - (monumentKind === 'mausoleum' ? 32 : 24), bw, 15, 4);
        ctx.fill();

        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(badgeText, 0, -h - (monumentKind === 'mausoleum' ? 24 : 16));
      }

      ctx.restore();
    };

    const renderFrame = (nowMs: number) => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (canvas && container) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const width = container.clientWidth;
        const height = container.clientHeight;
        if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
          canvas.width = Math.floor(width * dpr);
          canvas.height = Math.floor(height * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

          // Smooth camera fly-to interpolation
          const cam = cameraRef.current;
          if (cam.animating) {
            const ease = daylight ? 0.35 : 0.14;
            cam.x += (cam.targetX - cam.x) * ease;
            cam.y += (cam.targetY - cam.y) * ease;
            cam.zoom += (cam.targetZoom - cam.zoom) * ease;
            if (
              Math.abs(cam.targetX - cam.x) < 0.8 &&
              Math.abs(cam.targetY - cam.y) < 0.8 &&
              Math.abs(cam.targetZoom - cam.zoom) < 0.002
            ) {
              cam.x = cam.targetX;
              cam.y = cam.targetY;
              cam.zoom = cam.targetZoom;
              cam.animating = false;
            }
          }

          // Smooth lantern cursor tracking
          const ptr = pointerRef.current;
          ptr.smoothX += (ptr.screenX - ptr.smoothX) * (daylight ? 1 : 0.18);
          ptr.smoothY += (ptr.screenY - ptr.smoothY) * (daylight ? 1 : 0.18);

          const timeSec = nowMs * 0.001;

          // 1. Background fill
          if (daylight) {
            ctx.fillStyle = '#F7F5F0';
            ctx.fillRect(0, 0, width, height);
          } else {
            const bgGrad = ctx.createRadialGradient(
              width * 0.5,
              height * 0.12,
              40,
              width * 0.5,
              height * 0.5,
              Math.max(width, height) * 0.85,
            );
            bgGrad.addColorStop(0, '#161128');
            bgGrad.addColorStop(0.55, '#0C0916');
            bgGrad.addColorStop(1, '#07050C');
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, width, height);
          }

          // Subtle cobblestone/grid coordinate backdrop
          ctx.save();
          ctx.translate(width / 2, height / 2);
          ctx.scale(cam.zoom, cam.zoom);
          ctx.translate(-cam.x, -cam.y);

          const viewLeft = cam.x - width / (2 * cam.zoom) - 180;
          const viewRight = cam.x + width / (2 * cam.zoom) + 180;
          const viewTop = cam.y - height / (2 * cam.zoom) - 200;
          const viewBottom = cam.y + height / (2 * cam.zoom) + 200;

          // Subtle world grid
          const gridStep = 80;
          const startGX = Math.floor(viewLeft / gridStep) * gridStep;
          const startGY = Math.floor(viewTop / gridStep) * gridStep;
          ctx.strokeStyle = daylight ? 'rgba(45, 35, 70, 0.06)' : 'rgba(139, 92, 246, 0.05)';
          ctx.lineWidth = 1 / cam.zoom;
          ctx.beginPath();
          for (let gx = startGX; gx <= viewRight; gx += gridStep) {
            ctx.moveTo(gx, viewTop);
            ctx.lineTo(gx, viewBottom);
          }
          for (let gy = startGY; gy <= viewBottom; gy += gridStep) {
            ctx.moveTo(viewLeft, gy);
            ctx.lineTo(viewRight, gy);
          }
          ctx.stroke();

          // 2. Render visible districts (viewport culled)
          for (const d of layout.districts) {
            if (
              d.x + d.width < viewLeft ||
              d.x > viewRight ||
              d.y + d.height < viewTop ||
              d.y > viewBottom
            ) {
              continue;
            }
            drawDistrict(ctx, d, daylight);
          }

          // 3. Render visible monuments sorted back-to-front by Y (viewport culled)
          const riseMap = riseProgressRef.current;
          for (const m of layout.monuments) {
            const id = m.tombstone.id;
            const deletedMs = Date.parse(m.tombstone.deletedAt);
            const isPastTimeline = Number.isNaN(deletedMs) || deletedMs <= timelineCutoffMs;
            const isVisible = visibleIds.has(id) && isPastTimeline;

            const prevRise = riseMap.get(id) ?? (isVisible ? 1 : 0);
            const targetRise = isVisible ? 1 : 0;
            const nextRise = daylight
              ? targetRise
              : prevRise + (targetRise - prevRise) * 0.14;
            riseMap.set(id, nextRise);

            if (nextRise < 0.02) continue;

            // Frustum culling
            if (
              m.x + m.width < viewLeft ||
              m.x > viewRight ||
              m.y + m.height < viewTop ||
              m.y - m.monumentHeight > viewBottom
            ) {
              continue;
            }

            const isSelected = selectedId === id;
            const isHovered = hoveredMonument?.monument.tombstone.id === id;
            const isHighlighted =
              highlightedCommitSha !== null && m.tombstone.commitSha === highlightedCommitSha;
            const isDimmed = matchedIds !== null && !matchedIds.has(id) && !isSelected;

            drawMonument(
              ctx,
              m,
              nextRise,
              timeSec,
              isSelected,
              isHovered,
              isHighlighted,
              isDimmed,
              daylight,
            );
          }

          // 4. Ambient floating fireflies / soul wisps (frozen in Daylight / Reduced Motion mode)
          if (!daylight) {
            for (const fly of firefliesRef.current) {
              fly.x += fly.vx + Math.sin(timeSec * 0.8 + fly.phase) * 0.15;
              fly.y += fly.vy;
              if (fly.y < layout.bounds.minY) {
                fly.y = layout.bounds.maxY;
              }
              if (fly.x < viewLeft || fly.x > viewRight || fly.y < viewTop || fly.y > viewBottom) {
                continue;
              }
              const alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 2.2 + fly.phase));
              ctx.fillStyle = fly.color;
              ctx.globalAlpha = alpha;
              ctx.beginPath();
              ctx.arc(fly.x, fly.y, fly.size, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.globalAlpha = 1;
          }

          ctx.restore();

          // 5. Drifting Spectral Fog layers scaled by stale branch count (disabled in Daylight mode)
          if (!daylight && layout.fogDensity > 0) {
            const fogAlpha = layout.fogDensity * 0.22;
            for (let layer = 0; layer < 3; layer++) {
              const driftX = ((timeSec * (12 + layer * 7) + layer * 320) % (width + 600)) - 300;
              const fogY = height * (0.25 + layer * 0.28);
              const fogGrad = ctx.createRadialGradient(
                driftX,
                fogY,
                30,
                driftX,
                fogY,
                340 + layer * 90,
              );
              fogGrad.addColorStop(
                0,
                layer === 1
                  ? `rgba(45, 212, 191, ${fogAlpha * 0.55})`
                  : `rgba(139, 92, 246, ${fogAlpha})`,
              );
              fogGrad.addColorStop(1, 'rgba(9, 7, 16, 0)');
              ctx.fillStyle = fogGrad;
              ctx.fillRect(0, 0, width, height);
            }
          }

          // 6. Floating Lantern Spotlight following cursor over Midnight Crypt
          if (!daylight && ptr.inside) {
            const lantern = ctx.createRadialGradient(
              ptr.smoothX,
              ptr.smoothY,
              8,
              ptr.smoothX,
              ptr.smoothY,
              220,
            );
            lantern.addColorStop(0, 'rgba(251, 191, 36, 0.13)');
            lantern.addColorStop(0.45, 'rgba(139, 92, 246, 0.08)');
            lantern.addColorStop(1, 'rgba(9, 7, 16, 0)');
            ctx.fillStyle = lantern;
            ctx.fillRect(0, 0, width, height);
          }

          // 7. Crisp Minimap (bottom-right)
          if (width > 540 && height > 380 && layout.districts.length > 0) {
            const mmW = 156;
            const mmH = 104;
            const mmX = width - mmW - 18;
            const mmY = height - mmH - 18;

            ctx.save();
            ctx.fillStyle = daylight ? 'rgba(255, 255, 255, 0.92)' : 'rgba(15, 12, 26, 0.86)';
            ctx.strokeStyle = daylight ? 'rgba(45, 35, 70, 0.35)' : 'rgba(139, 92, 246, 0.35)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.roundRect(mmX, mmY, mmW, mmH, 10);
            ctx.fill();
            ctx.stroke();

            const { bounds } = layout;
            const scale = Math.min((mmW - 16) / bounds.width, (mmH - 16) / bounds.height);
            const offsetX = mmX + (mmW - bounds.width * scale) / 2 - bounds.minX * scale;
            const offsetY = mmY + (mmH - bounds.height * scale) / 2 - bounds.minY * scale;

            for (const d of layout.districts) {
              ctx.fillStyle =
                d.cursedIntensity > 0.65
                  ? 'rgba(244, 63, 94, 0.32)'
                  : daylight
                    ? 'rgba(91, 33, 182, 0.14)'
                    : 'rgba(139, 92, 246, 0.22)';
              ctx.fillRect(
                offsetX + d.x * scale,
                offsetY + d.y * scale,
                Math.max(4, d.width * scale),
                Math.max(4, d.height * scale),
              );
            }

            for (const m of layout.monuments) {
              if (!visibleIds.has(m.tombstone.id)) continue;
              ctx.fillStyle =
                selectedId === m.tombstone.id
                  ? '#2DD4BF'
                  : m.monumentKind === 'mausoleum'
                    ? '#F43F5E'
                    : daylight
                      ? '#2E2640'
                      : '#C4B5FD';
              ctx.fillRect(offsetX + m.centerX * scale - 1.2, offsetY + m.centerY * scale - 1.2, 2.5, 2.5);
            }

            // Current camera viewport box on minimap
            const vpLeft = cam.x - width / (2 * cam.zoom);
            const vpTop = cam.y - height / (2 * cam.zoom);
            const vpW = width / cam.zoom;
            const vpH = height / cam.zoom;

            ctx.strokeStyle = daylight ? '#0F766E' : '#2DD4BF';
            ctx.lineWidth = 1.4;
            ctx.strokeRect(
              Math.max(mmX + 2, offsetX + vpLeft * scale),
              Math.max(mmY + 2, offsetY + vpTop * scale),
              Math.min(mmW - 4, vpW * scale),
              Math.min(mmH - 4, vpH * scale),
            );
            ctx.restore();
          }
        }
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    layout,
    visibleIds,
    matchedIds,
    selectedId,
    highlightedCommitSha,
    timelineCutoffMs,
    daylight,
    hoveredMonument,
  ]);

  return (
    <div ref={containerRef} className="relative w-full h-full overflow-hidden">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        className={`w-full h-full block ${hoveredMonument ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}`}
        aria-label="Interactive codebase graveyard canvas"
      />

      {/* Floating Zoom & Navigation Controls */}
      <div
        className="absolute bottom-5 left-5 flex items-center gap-1.5 rounded-xl border px-2 py-1.5 backdrop-blur-md shadow-lg"
        style={{
          backgroundColor: daylight ? 'rgba(255,255,255,0.92)' : 'rgba(19,16,30,0.88)',
          borderColor: 'var(--border-stone)',
        }}
      >
        <button
          type="button"
          onClick={() => adjustZoom(1.22)}
          title="Zoom in"
          className="p-1.5 rounded-lg hover:bg-violet-500/20 transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>
        <span className="font-mono text-xs px-1.5 min-w-[44px] text-center opacity-80">
          {zoomDisplay}%
        </span>
        <button
          type="button"
          onClick={() => adjustZoom(0.82)}
          title="Zoom out"
          className="p-1.5 rounded-lg hover:bg-violet-500/20 transition-colors cursor-pointer"
        >
          <Minus className="w-4 h-4" />
        </button>
        <div className="w-px h-4 mx-0.5 bg-violet-500/25" />
        <button
          type="button"
          onClick={() => fitToGraveyard(true)}
          title="Fit entire graveyard"
          className="flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-medium hover:bg-violet-500/20 transition-colors cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Fit Crypt</span>
        </button>
      </div>

      {/* Subtle hint pill */}
      <div
        className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 hidden md:flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs backdrop-blur-md"
        style={{
          backgroundColor: daylight ? 'rgba(255,255,255,0.88)' : 'rgba(15,12,26,0.78)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-secondary)',
        }}
      >
        <Compass className="w-3.5 h-3.5 text-violet-400" />
        <span>Drag to pan • Scroll to zoom • Click any monument for Autopsy & Kiro MCP Resurrection</span>
      </div>

      {/* Hover Tooltip */}
      {hoveredMonument && (
        <div
          className="pointer-events-none absolute z-30 w-72 rounded-xl border p-3 shadow-2xl backdrop-blur-md transition-opacity"
          style={{
            left: Math.min(
              (containerRef.current?.clientWidth ?? 900) - 304,
              Math.max(12, hoveredMonument.screenX + 18),
            ),
            top: Math.min(
              Math.max(12, (containerRef.current?.clientHeight ?? 600) - 168),
              Math.max(12, hoveredMonument.screenY - 24),
            ),
            backgroundColor: daylight ? 'rgba(255,255,255,0.97)' : 'rgba(17, 13, 29, 0.96)',
            borderColor: 'var(--border-stone)',
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-mono text-xs font-semibold truncate text-violet-400">
              {hoveredMonument.monument.tombstone.symbolName}
            </span>
            <span className="text-[10px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-300">
              {hoveredMonument.monument.monumentKind}
            </span>
          </div>
          <p className="text-[11px] font-mono truncate opacity-70 mb-1.5">
            {hoveredMonument.monument.tombstone.filePath}
          </p>
          <p className="text-xs line-clamp-2 mb-2" style={{ color: 'var(--text-secondary)' }}>
            “{hoveredMonument.monument.tombstone.causeOfDeath}”
          </p>
          <div className="flex items-center justify-between text-[11px] font-mono pt-1.5 border-t border-violet-500/15">
            <span className="text-rose-400 font-medium">
              -{hoveredMonument.monument.tombstone.linesDeleted} LOC
            </span>
            <span className="opacity-75">
              {hoveredMonument.monument.tombstone.deletedAt.slice(0, 10)}
            </span>
            <span className="flex items-center gap-1 text-teal-400">
              <Sparkles className="w-3 h-3" /> Autopsy
            </span>
          </div>
        </div>
      )}

      {/* Selected indicator badge if minimap is visible */}
      {selectedId && (
        <div
          className="pointer-events-none absolute bottom-5 right-48 hidden lg:flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-mono"
          style={{
            backgroundColor: daylight ? 'rgba(255,255,255,0.92)' : 'rgba(19,16,30,0.88)',
            borderColor: 'var(--border-stone)',
            color: 'var(--accent-teal)',
          }}
        >
          <LocateFixed className="w-3.5 h-3.5" />
          <span>Corpse Selected</span>
        </div>
      )}
    </div>
  );
}
