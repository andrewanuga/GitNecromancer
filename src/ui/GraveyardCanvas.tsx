'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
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
  cinematic: boolean;
  storyFocusIds: Set<string> | null;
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

/** Monuments are drawn 1.5x larger than their layout units for a bolder, grander graveyard. */
const MONUMENT_SCALE = 1.5;

function truncateLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  return `${text.slice(0, maxChars - 1)}…`;
}

function formatSymbolKindTag(kind: Tombstone['symbolKind']): string {
  switch (kind) {
    case 'function':
      return 'fn';
    case 'class':
      return 'class';
    case 'component':
      return 'ui';
    case 'hook':
      return 'hook';
    case 'interface':
      return 'iface';
    case 'type':
      return 'type';
    case 'directory':
      return 'dir';
    case 'module':
    default:
      return 'mod';
  }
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
  cinematic,
  storyFocusIds,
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
      const scaleX = (rect.width - 32) / Math.max(400, bounds.width);
      const scaleY = (rect.height - 48) / Math.max(300, bounds.height);
      const nextZoom = Math.max(0.16, Math.min(1.5, Math.min(scaleX, scaleY)));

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
    const count = 72;
    const flies: Firefly[] = [];
    for (let i = 0; i < count; i++) {
      const t = i / count;
      flies.push({
        x: bounds.minX + ((i * 197.3) % Math.max(400, bounds.width)),
        y: bounds.minY + ((i * 131.7) % Math.max(300, bounds.height)),
        vx: (Math.sin(i * 1.7) * 0.22),
        vy: -0.18 - (i % 5) * 0.05,
        phase: t * Math.PI * 2,
        size: 1.8 + (i % 3) * 0.9,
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
          worldY <= m.y + m.height + 16
        ) {
          return m;
        }
      }
      return null;
    },
    [layout.monuments, visibleIds],
  );

  // Hit-test click inside the bottom-right minimap to jump camera directly
  const tryPanFromMinimap = (clientX: number, clientY: number): boolean => {
    const canvas = canvasRef.current;
    if (!canvas || layout.districts.length === 0) return false;
    const rect = canvas.getBoundingClientRect();
    const width = rect.width;
    const height = rect.height;
    if (width <= 540 || height <= 380) return false;

    const mmW = 164;
    const mmH = 112;
    const mmX = width - mmW - 16;
    const mmY = height - mmH - 16;
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;

    if (sx < mmX || sx > mmX + mmW || sy < mmY || sy > mmY + mmH) {
      return false;
    }

    const { bounds } = layout;
    const padTop = 18;
    const scale = Math.min((mmW - 16) / bounds.width, (mmH - padTop - 10) / bounds.height);
    const offsetX = mmX + (mmW - bounds.width * scale) / 2 - bounds.minX * scale;
    const offsetY = mmY + padTop + (mmH - padTop - bounds.height * scale) / 2 - bounds.minY * scale;

    const targetWorldX = (sx - offsetX) / scale;
    const targetWorldY = (sy - offsetY) / scale;

    const cam = cameraRef.current;
    cam.targetX = targetWorldX;
    cam.targetY = targetWorldY;
    cam.targetZoom = cam.zoom;
    cam.animating = true;
    return true;
  };

  // Pointer handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (tryPanFromMinimap(e.clientX, e.clientY)) {
      return;
    }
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
    const nextZoom = Math.max(0.14, Math.min(2.8, cam.zoom * factor));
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
    const next = Math.max(0.14, Math.min(2.8, cam.zoom * delta));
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

      // Engraved gothic district plaque with directory, grave count, LOC, and churn tag
      const isHighChurn = d.cursedIntensity > 0.65;
      const subText = `${truncateLabel(d.directory, 24)}  ·  ${d.tombstoneCount} ${
        d.tombstoneCount === 1 ? 'grave' : 'graves'
      }  ·  -${d.linesDeleted.toLocaleString()} LOC`;
      const minNeededW = Math.max(
        d.displayName.length * 12.5 + (isHighChurn ? 128 : 40),
        subText.length * 7.6 + 36,
      );
      const plaqueW = Math.min(d.width - 32, Math.max(280, minNeededW));
      const plaqueX = d.x + 16;
      const plaqueY = d.y + 16;

      ctx.fillStyle = isDaylight ? '#FFFFFF' : '#13111E';
      ctx.strokeStyle = isDaylight
        ? 'rgba(45, 35, 70, 0.32)'
        : isHighChurn
          ? 'rgba(244, 63, 94, 0.5)'
          : 'rgba(245, 158, 11, 0.32)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(plaqueX, plaqueY, plaqueW, 56, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = isDaylight ? '#181226' : '#F1EFF7';
      ctx.font = '700 17px Cinzel, Georgia, serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        truncateLabel(d.displayName, isHighChurn ? 20 : 28),
        plaqueX + 14,
        plaqueY + 18,
      );

      if (isHighChurn && plaqueW >= 280) {
        const tagText = 'HIGH CHURN';
        ctx.font = '700 10.5px "JetBrains Mono", monospace';
        const tagW = ctx.measureText(tagText).width + 14;
        const tagX = plaqueX + plaqueW - tagW - 12;
        ctx.fillStyle = isDaylight ? 'rgba(136, 19, 55, 0.14)' : 'rgba(244, 63, 94, 0.24)';
        ctx.beginPath();
        ctx.roundRect(tagX, plaqueY + 8, tagW, 20, 5);
        ctx.fill();
        ctx.fillStyle = isDaylight ? '#881337' : '#FB7185';
        ctx.fillText(tagText, tagX + 7, plaqueY + 18.5);
      }

      ctx.fillStyle = isDaylight ? '#4B4261' : '#B4AFC6';
      ctx.font = '500 12px "JetBrains Mono", monospace';
      ctx.fillText(subText, plaqueX + 14, plaqueY + 40);

      ctx.restore();
    };

    const drawMonument = (
      ctx: CanvasRenderingContext2D,
      m: MonumentLayout,
      rise: number,
      timeSec: number,
      zoom: number,
      isSelected: boolean,
      isHovered: boolean,
      isHighlighted: boolean,
      isDimmed: boolean,
      isDaylight: boolean,
      isStoryFocus: boolean,
      isCinematic: boolean,
    ) => {
      const { tombstone, monumentKind, monumentHeight, weathering } = m;
      ctx.save();
      const storyDim = isCinematic && !isStoryFocus ? 0.58 : 1;
      ctx.globalAlpha = (isDimmed ? 0.24 : Math.min(1, 0.2 + rise * 0.8)) * storyDim;

      const baseX = m.centerX;
      const baseY = m.y + m.height - 14;
      const riseOffset = (1 - rise) * 58;

      // Chapter spotlight: amber resurrection beam, pulsing grave ring & rising ghosts
      if (isStoryFocus) {
        const beamPulse = 0.62 + Math.sin(timeSec * 3 + m.crackSeed * 9) * 0.26;
        const beam = ctx.createLinearGradient(baseX, baseY, baseX, baseY - 340);
        beam.addColorStop(0, `rgba(251, 191, 36, ${0.38 * beamPulse})`);
        beam.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = beam;
        ctx.beginPath();
        ctx.moveTo(baseX - 30, baseY);
        ctx.lineTo(baseX - 84, baseY - 340);
        ctx.lineTo(baseX + 84, baseY - 340);
        ctx.lineTo(baseX + 30, baseY);
        ctx.closePath();
        ctx.fill();

        ctx.strokeStyle = `rgba(251, 191, 36, ${0.85 * beamPulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(baseX, baseY + 6, m.width * 0.56 + Math.sin(timeSec * 2.5) * 6, 22, 0, 0, Math.PI * 2);
        ctx.stroke();

        if (!isDaylight) {
          for (let g = 0; g < 2; g++) {
            const gp = (timeSec * 0.2 + m.crackSeed + g * 0.5) % 1;
            const gx = baseX + Math.sin(gp * 9 + g * 2) * 28 + (g === 0 ? -34 : 34);
            const gy = baseY - 50 - gp * 280;
            ctx.save();
            ctx.globalAlpha = (1 - gp) * 0.8 * Math.min(1, rise * 2);
            ctx.fillStyle = '#FEF3C7';
            ctx.beginPath();
            ctx.arc(gx, gy, 13, Math.PI, 0);
            ctx.lineTo(gx + 13, gy + 22);
            ctx.lineTo(gx + 6.5, gy + 17);
            ctx.lineTo(gx, gy + 23);
            ctx.lineTo(gx - 6.5, gy + 17);
            ctx.lineTo(gx - 13, gy + 22);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = '#120E1E';
            ctx.beginPath();
            ctx.arc(gx - 4.5, gy - 1, 2.2, 0, Math.PI * 2);
            ctx.arc(gx + 4.5, gy - 1, 2.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(gx, gy + 7, 2.4, 3.4, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }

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
      ctx.scale(MONUMENT_SCALE, MONUMENT_SCALE);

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

      // Engraved descriptive nameplate below monument (zoom-aware LOD)
      ctx.rotate(-m.tiltAngle);
      const label = truncateLabel(tombstone.symbolName, 17);
      const showDetailRow = zoom >= 0.5 || isSelected || isHovered;
      const kindTag = formatSymbolKindTag(tombstone.symbolKind);
      const yearShort = tombstone.deletedAt.slice(2, 4);
      const metaText = `${kindTag} · -${tombstone.linesDeleted}L · '${yearShort}`;

      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      const nameW = ctx.measureText(label).width;
      ctx.font = '500 8.5px "JetBrains Mono", monospace';
      const metaW = showDetailRow ? ctx.measureText(metaText).width : 0;

      const pillW = Math.min(120, Math.max(64, Math.max(nameW, metaW) + 14));
      const pillH = showDetailRow ? 27 : 18;

      ctx.fillStyle = isDaylight
        ? isSelected
          ? '#110D1B'
          : 'rgba(255, 255, 255, 0.95)'
        : isSelected
          ? '#2DD4BF'
          : 'rgba(11, 10, 16, 0.92)';
      ctx.strokeStyle = isSelected
        ? isDaylight
          ? '#0F766E'
          : '#2DD4BF'
        : tombstone.referencedRecently
          ? isDaylight
            ? 'rgba(76, 29, 149, 0.45)'
            : 'rgba(139, 92, 246, 0.45)'
          : isDaylight
            ? 'rgba(45, 35, 70, 0.28)'
            : 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(-pillW / 2, 4, pillW, pillH, 5);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = isDaylight
        ? isSelected
          ? '#FFFFFF'
          : '#110D1B'
        : isSelected
          ? '#06050A'
          : '#F1EFF7';
      ctx.fillText(label, 0, showDetailRow ? 12 : 13);

      if (showDetailRow) {
        ctx.font = '500 8.5px "JetBrains Mono", monospace';
        ctx.fillStyle = isDaylight
          ? isSelected
            ? 'rgba(255,255,255,0.82)'
            : '#4B4261'
          : isSelected
            ? 'rgba(6,5,10,0.82)'
            : '#9C97AD';
        ctx.fillText(metaText, 0, 23.5);
      }

      // Top class badge on obelisks & mausoleums
      if (monumentKind !== 'tombstone') {
        const badgeText =
          monumentKind === 'mausoleum'
            ? `MAUSOLEUM · -${tombstone.linesDeleted}L`
            : `OBELISK · -${tombstone.linesDeleted}L`;
        ctx.font = '600 8.5px "JetBrains Mono", monospace';
        const bw = ctx.measureText(badgeText).width + 10;
        ctx.fillStyle =
          monumentKind === 'mausoleum'
            ? isDaylight
              ? '#881337'
              : 'rgba(244, 63, 94, 0.88)'
            : isDaylight
              ? '#4C1D95'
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
            const ease = cinematic ? 0.05 : daylight ? 0.35 : 0.14;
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
            // Deep midnight sky
            const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
            bgGrad.addColorStop(0, '#060412');
            bgGrad.addColorStop(0.45, '#0a0718');
            bgGrad.addColorStop(1, '#050310');
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, width, height);
            // Moon
            const moonX = width * 0.78;
            const moonY = height * 0.13;
            const moonR = Math.min(width, height) * 0.068;
            const corona = ctx.createRadialGradient(
              moonX, moonY, moonR * 0.6, moonX, moonY, moonR * 4.5,
            );
            corona.addColorStop(0, 'rgba(230,210,160,0.18)');
            corona.addColorStop(0.4, 'rgba(200,170,80,0.07)');
            corona.addColorStop(1, 'rgba(0,0,0,0)');
            ctx.fillStyle = corona;
            ctx.fillRect(0, 0, width, height);
            const moonDisc = ctx.createRadialGradient(
              moonX - moonR * 0.2, moonY - moonR * 0.15, moonR * 0.05,
              moonX, moonY, moonR,
            );
            moonDisc.addColorStop(0, '#FFF8E8');
            moonDisc.addColorStop(0.6, '#EDD98A');
            moonDisc.addColorStop(1, '#C8A84B');
            ctx.fillStyle = moonDisc;
            ctx.beginPath();
            ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
            ctx.fill();
            // Moon craters
            ctx.fillStyle = 'rgba(140,100,40,0.19)';
            ctx.beginPath();
            ctx.ellipse(moonX + moonR * 0.28, moonY - moonR * 0.12, moonR * 0.14, moonR * 0.11, 0.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(moonX - moonR * 0.18, moonY + moonR * 0.3, moonR * 0.09, moonR * 0.07, -0.4, 0, Math.PI * 2);
            ctx.fill();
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
            const nextRise =
              daylight && !cinematic
                ? targetRise
                : prevRise + (targetRise - prevRise) * (cinematic ? 0.03 : 0.14);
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
              cam.zoom,
              isSelected,
              isHovered,
              isHighlighted,
              isDimmed,
              daylight,
              storyFocusIds?.has(id) ?? false,
              cinematic,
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

          // 5b. Storytelling mode: dark vignette + bats sweeping across the screen
          if (cinematic) {
            if (!daylight) {
              const vignette = ctx.createRadialGradient(
                width / 2,
                height / 2,
                Math.min(width, height) * 0.32,
                width / 2,
                height / 2,
                Math.max(width, height) * 0.78,
              );
              vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
              vignette.addColorStop(1, 'rgba(4, 2, 10, 0.62)');
              ctx.fillStyle = vignette;
              ctx.fillRect(0, 0, width, height);
            }

            ctx.fillStyle = daylight ? '#2E2640' : '#0b0912';
            for (let b = 0; b < 6; b++) {
              const bx = ((timeSec * (64 + b * 17) + b * 330) % (width + 240)) - 120;
              const by = 54 + b * 52 + Math.sin(timeSec * 2.4 + b * 1.7) * 20;
              const flap = Math.sin(timeSec * 13 + b) * 9;
              const s = 1 + (b % 3) * 0.28;
              ctx.beginPath();
              ctx.moveTo(bx, by);
              ctx.quadraticCurveTo(bx - 16 * s, by - 11 * s - flap, bx - 30 * s, by + 3 * s);
              ctx.quadraticCurveTo(bx - 15 * s, by + 3 * s, bx, by + 9 * s);
              ctx.quadraticCurveTo(bx + 15 * s, by + 3 * s, bx + 30 * s, by + 3 * s);
              ctx.quadraticCurveTo(bx + 16 * s, by - 11 * s - flap, bx, by);
              ctx.fill();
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

          // 7. Crisp Interactive Minimap (bottom-right)
          if (width > 540 && height > 380 && layout.districts.length > 0) {
            const mmW = 164;
            const mmH = 112;
            const mmX = width - mmW - 16;
            const mmY = height - mmH - 16;
            const padTop = 18;

            ctx.save();
            ctx.fillStyle = daylight ? 'rgba(255, 255, 255, 0.94)' : 'rgba(11, 10, 16, 0.9)';
            ctx.strokeStyle = daylight ? 'rgba(45, 35, 70, 0.28)' : 'rgba(255, 255, 255, 0.12)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.roundRect(mmX, mmY, mmW, mmH, 10);
            ctx.fill();
            ctx.stroke();

            // Minimap caption
            ctx.fillStyle = daylight ? '#4B4261' : '#9C97AD';
            ctx.font = '600 8.5px "JetBrains Mono", monospace';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(
              `MAP · ${layout.districts.length} WARDS · ${visibleIds.size} GRAVES`,
              mmX + 8,
              mmY + 10,
            );

            const { bounds } = layout;
            const scale = Math.min((mmW - 16) / bounds.width, (mmH - padTop - 10) / bounds.height);
            const offsetX = mmX + (mmW - bounds.width * scale) / 2 - bounds.minX * scale;
            const offsetY =
              mmY + padTop + (mmH - padTop - bounds.height * scale) / 2 - bounds.minY * scale;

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
            ctx.lineWidth = 1.3;
            ctx.strokeRect(
              Math.max(mmX + 2, offsetX + vpLeft * scale),
              Math.max(mmY + padTop, offsetY + vpTop * scale),
              Math.min(mmW - 4, vpW * scale),
              Math.min(mmH - padTop - 3, vpH * scale),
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
    cinematic,
    storyFocusIds,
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
        className="absolute bottom-4 left-4 flex items-center gap-1 rounded-lg border px-2 py-1 backdrop-blur-md shadow-lg"
        style={{
          backgroundColor: daylight ? 'rgba(255,255,255,0.92)' : 'rgba(11,10,16,0.9)',
          borderColor: 'var(--border-stone)',
        }}
      >
        <button
          type="button"
          onClick={() => adjustZoom(1.22)}
          title="Zoom in"
          className="p-1 rounded-md hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <span className="font-mono text-[11px] px-1.5 min-w-[42px] text-center opacity-80">
          {zoomDisplay}%
        </span>
        <button
          type="button"
          onClick={() => adjustZoom(0.82)}
          title="Zoom out"
          className="p-1 rounded-md hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <div className="w-px h-3.5 mx-0.5" style={{ backgroundColor: 'var(--border-subtle)' }} />
        <button
          type="button"
          onClick={() => fitToGraveyard(true)}
          title="Fit entire graveyard"
          className="flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-medium hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <Maximize2 className="w-3 h-3" />
          <span className="hidden sm:inline">Fit</span>
        </button>
      </div>

      {/* Descriptive Visual Encoding HUD Strip */}
      <div
        className="pointer-events-none absolute top-3.5 left-1/2 -translate-x-1/2 hidden lg:flex items-center gap-3 rounded-lg border px-3.5 py-1.5 text-[11px] font-mono backdrop-blur-md whitespace-nowrap"
        style={{
          backgroundColor: daylight ? 'rgba(255,255,255,0.92)' : 'rgba(11,10,16,0.86)',
          borderColor: 'var(--border-stone)',
          color: 'var(--text-secondary)',
        }}
      >
        <span>Tombstone &lt;200L</span>
        <span style={{ color: 'var(--text-muted)' }}>·</span>
        <span>Obelisk 200+</span>
        <span style={{ color: 'var(--text-muted)' }}>·</span>
        <span>Mausoleum 450+/Dir</span>
        <span className="w-px h-3" style={{ backgroundColor: 'var(--border-stone)' }} />
        <span className="inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-violet-400" />
          Referenced
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
          High Churn
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-teal-400" />
          Moss = Age
        </span>
      </div>

      {/* Hover Archaeological Card */}
      {hoveredMonument && (
        <div
          className="pointer-events-none absolute z-30 w-80 rounded-xl border p-3.5 shadow-2xl backdrop-blur-md transition-opacity"
          style={{
            left: Math.min(
              (containerRef.current?.clientWidth ?? 900) - 336,
              Math.max(12, hoveredMonument.screenX + 18),
            ),
            top: Math.min(
              Math.max(12, (containerRef.current?.clientHeight ?? 600) - 188),
              Math.max(12, hoveredMonument.screenY - 24),
            ),
            backgroundColor: daylight ? 'rgba(255,255,255,0.97)' : 'rgba(11, 10, 16, 0.96)',
            borderColor: 'var(--border-stone)',
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="font-mono text-xs font-semibold truncate text-violet-400">
              {hoveredMonument.monument.tombstone.symbolName}
            </span>
            <span className="text-[10px] font-mono uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-300 shrink-0">
              {hoveredMonument.monument.monumentKind} · {hoveredMonument.monument.tombstone.symbolKind}
            </span>
          </div>
          <p className="text-[11px] font-mono truncate mb-2" style={{ color: 'var(--text-muted)' }}>
            {hoveredMonument.monument.tombstone.filePath} · {hoveredMonument.monument.tombstone.commitSha.slice(0, 7)}
          </p>
          <p className="text-xs line-clamp-2 mb-2.5 leading-snug" style={{ color: 'var(--text-primary)' }}>
            “{hoveredMonument.monument.tombstone.causeOfDeath}”
          </p>
          <div
            className="flex items-center justify-between text-[11px] font-mono pt-2 border-t"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <span className="text-rose-400 font-medium">
              -{hoveredMonument.monument.tombstone.linesDeleted} LOC
            </span>
            <span className="truncate max-w-[110px]" style={{ color: 'var(--text-secondary)' }}>
              {hoveredMonument.monument.tombstone.author}
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              {hoveredMonument.monument.tombstone.deletedAt.slice(0, 10)}
            </span>
            <span className="text-teal-400">Inspect →</span>
          </div>
        </div>
      )}

      {/* Selected indicator badge if minimap is visible */}
      {selectedId && (
        <div
          className="pointer-events-none absolute bottom-5 right-48 hidden lg:flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-mono"
          style={{
            backgroundColor: daylight ? 'rgba(255,255,255,0.92)' : 'rgba(11,10,16,0.9)',
            borderColor: 'var(--border-stone)',
            color: 'var(--accent-teal)',
          }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-teal-400" />
          <span>Corpse Selected</span>
        </div>
      )}
    </div>
  );
}
