'use client';

import React, { useMemo } from 'react';
import { History, Pause, Play, RotateCcw } from 'lucide-react';
import type { Tombstone } from '@/core/types';

interface TimelineScrubberProps {
  tombstones: Tombstone[];
  minMs: number;
  maxMs: number;
  cutoffMs: number;
  isPlaying: boolean;
  visibleCount: number;
  onChangeCutoff: (nextMs: number) => void;
  onTogglePlay: () => void;
  onReset: () => void;
}

export function TimelineScrubber({
  tombstones,
  minMs,
  maxMs,
  cutoffMs,
  isPlaying,
  visibleCount,
  onChangeCutoff,
  onTogglePlay,
  onReset,
}: TimelineScrubberProps) {
  // Compute 28-bin deletion sparkline across the repo timeline
  const bins = useMemo(() => {
    const count = 28;
    const buckets = new Array<number>(count).fill(0);
    const span = Math.max(1, maxMs - minMs);
    for (const t of tombstones) {
      const ms = Date.parse(t.deletedAt);
      if (Number.isNaN(ms)) continue;
      const idx = Math.min(count - 1, Math.max(0, Math.floor(((ms - minMs) / span) * count)));
      buckets[idx] += t.linesDeleted;
    }
    const maxVal = Math.max(1, ...buckets);
    return buckets.map((v) => v / maxVal);
  }, [tombstones, minMs, maxMs]);

  const formattedDate = new Date(cutoffMs).toISOString().slice(0, 10);
  const minLabel = new Date(minMs).toISOString().slice(0, 7);
  const maxLabel = new Date(maxMs).toISOString().slice(0, 7);
  const isAtEnd = cutoffMs >= maxMs - 1000;

  return (
    <footer
      aria-label="Rewind the Century Timeline Scrubber"
      className="relative z-20 border-t px-4 py-2.5 flex items-center gap-4"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-stone)',
      }}
    >
      {/* Play / Pause & Reset */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onTogglePlay}
          title={isPlaying ? 'Pause timeline playback' : 'Play burial history animation'}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white transition-colors cursor-pointer"
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isPlaying ? 'Pause' : 'Rewind'}</span>
        </button>

        {!isAtEnd && (
          <button
            type="button"
            onClick={onReset}
            title="Jump to present day (all tombstones)"
            className="p-1.5 rounded-lg border hover:bg-violet-500/20 transition-colors cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Label */}
      <div className="hidden md:flex items-center gap-1.5 text-xs shrink-0">
        <History className="w-3.5 h-3.5 text-violet-400" />
        <span className="font-gothic font-semibold tracking-wide">Rewind the Century</span>
      </div>

      {/* Slider + Deletion Density Sparkline */}
      <div className="flex-1 flex flex-col gap-0.5 min-w-[140px]">
        <div className="h-3.5 flex items-end gap-0.5 px-1 pointer-events-none" aria-hidden="true">
          {bins.map((heightRatio, idx) => {
            const binMs = minMs + ((idx + 0.5) / bins.length) * (maxMs - minMs);
            const active = binMs <= cutoffMs;
            return (
              <div
                key={idx}
                className="flex-1 rounded-t-xs transition-colors"
                style={{
                  height: `${Math.max(15, Math.round(heightRatio * 100))}%`,
                  backgroundColor: active
                    ? 'rgba(139, 92, 246, 0.72)'
                    : 'rgba(139, 92, 246, 0.16)',
                }}
              />
            );
          })}
        </div>
        <input
          type="range"
          min={minMs}
          max={maxMs}
          step={86_400_000}
          value={cutoffMs}
          onChange={(e) => onChangeCutoff(Number(e.target.value))}
          aria-label="Burial timeline cutoff date"
          className="necromancer-range w-full"
        />
        <div className="flex items-center justify-between text-[10px] font-mono opacity-60">
          <span>{minLabel}</span>
          <span>{maxLabel}</span>
        </div>
      </div>

      {/* Current Era Readout */}
      <div className="shrink-0 text-right font-mono">
        <div className="text-xs font-semibold text-violet-400">{formattedDate}</div>
        <div className="text-[10px]" style={{ color: 'var(--text-secondary)' }}>
          {visibleCount} / {tombstones.length} risen
        </div>
      </div>
    </footer>
  );
}
