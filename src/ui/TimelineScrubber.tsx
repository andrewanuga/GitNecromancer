'use client';

import React, { useMemo } from 'react';
import { Pause, Play, RotateCcw } from 'lucide-react';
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
  // 24-bin subtle deletion density bars + cumulative LOC up to cutoffMs
  const { bins, visibleLoc } = useMemo(() => {
    const count = 24;
    const buckets = new Array<number>(count).fill(0);
    const span = Math.max(1, maxMs - minMs);
    let locSum = 0;

    for (const t of tombstones) {
      const ms = Date.parse(t.deletedAt);
      if (Number.isNaN(ms)) {
        locSum += t.linesDeleted;
        continue;
      }
      if (ms <= cutoffMs) {
        locSum += t.linesDeleted;
      }
      const idx = Math.min(count - 1, Math.max(0, Math.floor(((ms - minMs) / span) * count)));
      buckets[idx] += t.linesDeleted;
    }

    const maxVal = Math.max(1, ...buckets);
    return {
      bins: buckets.map((v) => v / maxVal),
      visibleLoc: locSum,
    };
  }, [tombstones, minMs, maxMs, cutoffMs]);

  const isAtEnd = cutoffMs >= maxMs - 86_400_000;
  const formattedDate = isAtEnd ? 'Present' : new Date(cutoffMs).toISOString().slice(0, 10);
  const minLabel = new Date(minMs).toISOString().slice(0, 7);
  const maxLabel = new Date(maxMs).toISOString().slice(0, 7);

  return (
    <footer
      aria-label="Commit history timeline"
      className="relative z-20 h-11 shrink-0 border-t px-4 flex items-center justify-between gap-4"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-stone)',
      }}
    >
      {/* Left: Minimal Replay / Pause & Reset */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onTogglePlay}
          title={isPlaying ? 'Pause timeline playback' : 'Replay commit burial timeline'}
          className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-md border text-xs font-medium transition-colors cursor-pointer"
          style={{
            backgroundColor: isPlaying ? 'var(--bg-elevated)' : 'var(--bg-slate)',
            borderColor: isPlaying ? 'var(--accent-violet)' : 'var(--border-subtle)',
          }}
        >
          {isPlaying ? (
            <Pause className="w-3 h-3 text-violet-400" />
          ) : (
            <Play className="w-3 h-3 text-violet-400" />
          )}
          <span className="hidden sm:inline">{isPlaying ? 'Pause' : 'Replay'}</span>
        </button>

        {!isAtEnd && (
          <button
            type="button"
            onClick={onReset}
            title="Reset to present day"
            aria-label="Reset timeline to present day"
            className="h-7 w-7 inline-flex items-center justify-center rounded-md border hover:bg-white/[0.05] transition-colors cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Center: Compact Inline Range Scrubber */}
      <div className="flex-1 max-w-2xl flex items-center gap-2.5 min-w-[140px]">
        <span
          className="hidden md:inline font-mono text-[10px] shrink-0"
          style={{ color: 'var(--text-muted)' }}
        >
          {minLabel}
        </span>

        <div className="relative flex-1 flex flex-col justify-center">
          <div
            className="h-2 flex items-end gap-0.5 px-1 mb-0.5 pointer-events-none"
            aria-hidden="true"
          >
            {bins.map((ratio, idx) => {
              const binMs = minMs + ((idx + 0.5) / bins.length) * (maxMs - minMs);
              const active = binMs <= cutoffMs;
              return (
                <div
                  key={idx}
                  className="flex-1 rounded-t-[1px]"
                  style={{
                    height: `${Math.max(20, Math.round(ratio * 100))}%`,
                    backgroundColor: active
                      ? 'rgba(139, 92, 246, 0.5)'
                      : 'rgba(255, 255, 255, 0.08)',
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
        </div>

        <span
          className="hidden md:inline font-mono text-[10px] shrink-0"
          style={{ color: 'var(--text-muted)' }}
        >
          {maxLabel}
        </span>
      </div>

      {/* Right: Clean Single-Line Readout */}
      <div className="shrink-0 flex items-center gap-2 font-mono text-[11px]">
        <span className={isAtEnd ? '' : 'text-violet-400 font-semibold'} style={isAtEnd ? { color: 'var(--text-secondary)' } : undefined}>
          {formattedDate}
        </span>
        <span style={{ color: 'var(--text-muted)' }}>·</span>
        <span style={{ color: 'var(--text-secondary)' }}>
          {visibleCount}/{tombstones.length} graves
        </span>
        <span className="hidden lg:inline" style={{ color: 'var(--text-muted)' }}>
          ·
        </span>
        <span className="hidden lg:inline text-rose-400">
          -{visibleLoc.toLocaleString()} LOC
        </span>
      </div>
    </footer>
  );
}
