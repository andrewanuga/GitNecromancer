'use client';

import React, { useMemo } from 'react';
import { Flame, Pause, Play, RotateCcw, SkipBack, SkipForward } from 'lucide-react';
import type { Tombstone } from '@/core/types';

interface TimelineScrubberProps {
  tombstones: Tombstone[];
  minMs: number;
  maxMs: number;
  cutoffMs: number;
  isPlaying: boolean;
  playbackSpeed: 1 | 2;
  chapterIndex: number | null;
  totalChapters: number;
  visibleCount: number;
  onChangeCutoff: (nextMs: number) => void;
  onTogglePlay: () => void;
  onPrevChapter: () => void;
  onNextChapter: () => void;
  onToggleSpeed: () => void;
  onReset: () => void;
}

export function TimelineScrubber({
  tombstones,
  minMs,
  maxMs,
  cutoffMs,
  isPlaying,
  playbackSpeed,
  chapterIndex,
  totalChapters,
  visibleCount,
  onChangeCutoff,
  onTogglePlay,
  onPrevChapter,
  onNextChapter,
  onToggleSpeed,
  onReset,
}: TimelineScrubberProps) {
  // 28-bin deletion density bars + cumulative LOC up to cutoffMs
  const { bins, visibleLoc } = useMemo(() => {
    const count = 28;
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

  const isAtEnd = cutoffMs >= maxMs - 86_400_000 && chapterIndex === null;
  const formattedDate = isAtEnd ? 'Present' : new Date(cutoffMs).toISOString().slice(0, 10);
  const minLabel = new Date(minMs).toISOString().slice(0, 10);
  const maxLabel = new Date(maxMs).toISOString().slice(0, 10);
  const sliderStep = Math.max(60_000, Math.floor((maxMs - minMs) / 240));

  return (
    <footer
      aria-label="Chronicle burial timeline"
      className="relative z-20 h-12 shrink-0 border-t px-4 sm:px-6 flex items-center justify-between gap-4"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-stone)',
      }}
    >
      {/* Left: Prominent Halloween Storytelling Replay Controls */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onTogglePlay}
          title={
            isPlaying
              ? 'Pause the Halloween burial chronicle'
              : 'Play gradual chapter-by-chapter Halloween burial story'
          }
          className={`h-10 inline-flex items-center gap-2 px-4 rounded-xl border text-xs sm:text-sm font-semibold transition-all cursor-pointer shadow-md ${
            isPlaying
              ? 'border-amber-400 bg-amber-500/20 text-amber-300'
              : 'border-amber-400/50 bg-amber-400 text-black hover:bg-amber-300'
          }`}
        >
          {isPlaying ? (
            <>
              <Pause className="w-4 h-4" />
              <span>Pause Tale</span>
            </>
          ) : (
            <>
              <Flame className="w-4 h-4" />
              <span>{chapterIndex !== null ? 'Resume Tale' : 'Replay Chronicle'}</span>
              <Play className="w-3.5 h-3.5 fill-current hidden sm:inline" />
            </>
          )}
        </button>

        {totalChapters > 1 && (
          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={onPrevChapter}
              title="Previous burial chapter"
              aria-label="Previous burial chapter"
              className="h-9 w-9 inline-flex items-center justify-center rounded-xl border hover:border-amber-400/50 transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-slate)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onNextChapter}
              title="Next burial chapter"
              aria-label="Next burial chapter"
              className="h-9 w-9 inline-flex items-center justify-center rounded-xl border hover:border-amber-400/50 transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-slate)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onToggleSpeed}
          title="Toggle storytelling speed"
          className="hidden md:inline-flex h-9 items-center justify-center px-2.5 rounded-xl border font-mono text-xs font-semibold hover:border-amber-400/40 transition-colors cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-slate)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {playbackSpeed}x
        </button>

        {(!isAtEnd || isPlaying) && (
          <button
            type="button"
            onClick={onReset}
            title="Exit chronicle and show all graves"
            aria-label="Reset timeline to present day"
            className="h-9 w-9 inline-flex items-center justify-center rounded-xl border hover:bg-white/[0.06] transition-colors cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-slate)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Center: Bolder Interactive Histogram & Range Scrubber */}
      <div className="flex-1 max-w-2xl flex items-center gap-3 min-w-[140px]">
        <span
          className="hidden xl:inline font-mono text-[11px] shrink-0"
          style={{ color: 'var(--text-muted)' }}
        >
          {minLabel}
        </span>

        <div className="relative flex-1 flex flex-col justify-center">
          <div
            className="h-3 flex items-end gap-0.5 px-1 mb-0.5 pointer-events-none"
            aria-hidden="true"
          >
            {bins.map((ratio, idx) => {
              const binMs = minMs + ((idx + 0.5) / bins.length) * (maxMs - minMs);
              const active = binMs <= cutoffMs;
              return (
                <div
                  key={idx}
                  className="flex-1 rounded-t-sm transition-colors duration-300"
                  style={{
                    height: `${Math.max(22, Math.round(ratio * 100))}%`,
                    backgroundColor: active
                      ? ratio > 0.6
                        ? 'rgba(245, 158, 11, 0.8)'
                        : 'rgba(139, 92, 246, 0.65)'
                      : 'rgba(255, 255, 255, 0.09)',
                  }}
                />
              );
            })}
          </div>
          <input
            type="range"
            min={minMs}
            max={maxMs}
            step={sliderStep}
            value={cutoffMs}
            onChange={(e) => onChangeCutoff(Number(e.target.value))}
            aria-label="Burial timeline cutoff date"
            className="necromancer-range w-full"
          />
        </div>

        <span
          className="hidden xl:inline font-mono text-[11px] shrink-0"
          style={{ color: 'var(--text-muted)' }}
        >
          {maxLabel}
        </span>
      </div>

      {/* Right: Bold Chapter & Graveyard Readout */}
      <div className="shrink-0 flex items-center gap-2.5 font-mono text-xs">
        {chapterIndex !== null ? (
          <span className="px-2.5 py-1 rounded-lg border border-amber-400/40 bg-amber-500/15 text-amber-300 font-semibold">
            Ch. {chapterIndex + 1}/{totalChapters}
          </span>
        ) : (
          <span
            className={isAtEnd ? '' : 'text-amber-400 font-semibold'}
            style={isAtEnd ? { color: 'var(--text-secondary)' } : undefined}
          >
            {formattedDate}
          </span>
        )}
        <span style={{ color: 'var(--text-muted)' }}>·</span>
        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
          {visibleCount}/{tombstones.length} graves
        </span>
        <span className="hidden lg:inline" style={{ color: 'var(--text-muted)' }}>
          ·
        </span>
        <span className="hidden lg:inline text-rose-400 font-semibold">
          -{visibleLoc.toLocaleString()} LOC
        </span>
      </div>
    </footer>
  );
}
