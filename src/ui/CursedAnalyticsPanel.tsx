'use client';

import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CloudFog,
  Flame,
  Ghost,
  GitBranch,
  Landmark,
  Skull,
  Sparkles,
  Swords,
} from 'lucide-react';
import type { CursedDistrictStat, GraveyardSnapshot } from '@/core/types';

interface CursedAnalyticsPanelProps {
  snapshot: GraveyardSnapshot;
  collapsed: boolean;
  highlightedCommitSha: string | null;
  daylight: boolean;
  onToggleCollapse: () => void;
  onFocusDistrict: (directory: string) => void;
  onHighlightCommit: (commitSha: string | null) => void;
}

export function CursedAnalyticsPanel({
  snapshot,
  collapsed,
  highlightedCommitSha,
  daylight,
  onToggleCollapse,
  onFocusDistrict,
  onHighlightCommit,
}: CursedAnalyticsPanelProps) {
  const { analytics, staleBranches } = snapshot;

  if (collapsed) {
    return (
      <div className="relative z-20 flex flex-col items-center py-3 px-1.5 border-r" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-stone)' }}>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand Cursed Grounds Analytics"
          className="p-2 rounded-lg hover:bg-violet-500/20 transition-colors cursor-pointer"
        >
          <ChevronRight className="w-4 h-4 text-violet-400" />
        </button>
        <div className="mt-4 flex flex-col items-center gap-4 text-[10px] font-mono opacity-75">
          <div className="flex flex-col items-center gap-1" title="Total Lines Buried">
            <Skull className="w-4 h-4 text-rose-400" />
            <span>{analytics.totalLinesBuried}</span>
          </div>
          <div className="flex flex-col items-center gap-1" title="Stale Branch Ghosts">
            <Ghost className="w-4 h-4 text-teal-400" />
            <span>{analytics.staleBranchCount}</span>
          </div>
        </div>
      </div>
    );
  }

  const maxReaperLoc = Math.max(1, analytics.topGrimReapers[0]?.linesDeleted ?? 1);
  const isPurgeActive =
    analytics.mostLethalCommit !== null &&
    highlightedCommitSha === analytics.mostLethalCommit.commitSha;

  return (
    <aside
      aria-label="Cursed Grounds Analytics"
      className="relative z-20 w-80 shrink-0 border-r flex flex-col h-full overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-stone)',
      }}
    >
      {/* Header */}
      <div
        className="px-4 py-3 border-b flex items-center justify-between"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="min-w-0">
          <h2 className="font-gothic text-sm font-bold tracking-wider flex items-center gap-1.5">
            <Flame className="w-4 h-4 text-rose-400 shrink-0" />
            Cursed Grounds
          </h2>
          <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
            {snapshot.repoFullName}
          </p>
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Collapse sidebar"
          className="p-1.5 rounded-lg hover:bg-violet-500/20 transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Scrollable Analytics Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Hero KPIs */}
        <div className="grid grid-cols-2 gap-2.5">
          <div
            className="rounded-xl border p-3"
            style={{
              backgroundColor: 'var(--bg-slate)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
              Lines Buried
            </div>
            <div className="font-mono text-xl font-bold text-rose-400 mt-0.5">
              {analytics.totalLinesBuried.toLocaleString()}
            </div>
            <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              across {analytics.totalTombstones} graves
            </div>
          </div>

          <div
            className="rounded-xl border p-3"
            style={{
              backgroundColor: 'var(--bg-slate)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="text-[10px] uppercase tracking-wider font-semibold" style={{ color: 'var(--text-muted)' }}>
              Monuments
            </div>
            <div className="font-mono text-xl font-bold text-violet-400 mt-0.5">
              {analytics.totalObelisks + analytics.totalMausoleums}
            </div>
            <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {analytics.totalObelisks} obelisks • {analytics.totalMausoleums} crypts
            </div>
          </div>
        </div>

        {/* Most Lethal Commit ("The Great Purge") */}
        {analytics.mostLethalCommit && (
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-rose-400 flex items-center gap-1.5">
                <Skull className="w-3.5 h-3.5" />
                The Great Purge
              </h3>
              <span className="font-mono text-[10px] text-rose-400">
                -{analytics.mostLethalCommit.linesDeleted} LOC
              </span>
            </div>

            <button
              type="button"
              onClick={() =>
                onHighlightCommit(isPurgeActive ? null : analytics.mostLethalCommit!.commitSha)
              }
              className="w-full text-left rounded-xl border p-3 transition-all cursor-pointer"
              style={{
                backgroundColor: isPurgeActive
                  ? daylight
                    ? 'rgba(190,18,60,0.12)'
                    : 'rgba(244,63,94,0.16)'
                  : 'var(--bg-slate)',
                borderColor: isPurgeActive ? 'var(--accent-crimson)' : 'var(--border-subtle)',
              }}
            >
              <p className="text-xs font-medium line-clamp-2 leading-snug">
                {analytics.mostLethalCommit.message}
              </p>
              <div className="flex items-center justify-between text-[11px] font-mono mt-2 opacity-75">
                <span>{analytics.mostLethalCommit.commitSha.slice(0, 7)}</span>
                <span>{analytics.mostLethalCommit.author}</span>
              </div>
              <div className="text-[10px] mt-1.5 text-rose-400 font-medium">
                {isPurgeActive ? 'Showing purge graves (click to clear)' : 'Click to highlight on map'}
              </div>
            </button>
          </section>
        )}

        {/* Cursed Grounds (Directory Hotspots - Click to Fly Camera) */}
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 text-violet-400">
            <Landmark className="w-3.5 h-3.5" />
            Districts (Click to Fly)
          </h3>
          <div className="space-y-1.5">
            {analytics.cursedDistricts.map((dist: CursedDistrictStat) => (
              <button
                key={dist.directory}
                type="button"
                onClick={() => onFocusDistrict(dist.directory)}
                className="w-full text-left rounded-lg border px-3 py-2 hover:border-violet-400/60 transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-slate)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium truncate">{dist.displayName}</span>
                  <span className="font-mono text-[11px] text-rose-400 shrink-0">
                    -{dist.linesDeleted}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono mt-0.5 opacity-65">
                  <span className="truncate">{dist.directory}</span>
                  <span>{dist.tombstoneCount} graves</span>
                </div>
                <div className="mt-1.5 h-1 rounded-full overflow-hidden bg-black/25">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.max(10, Math.round(dist.cursedScore * 100))}%`,
                      background:
                        dist.cursedScore > 0.65
                          ? 'linear-gradient(90deg, #8B5CF6, #F43F5E)'
                          : '#8B5CF6',
                    }}
                  />
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Top Grim Reapers */}
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 text-amber-400">
            <Swords className="w-3.5 h-3.5" />
            Top Grim Reapers
          </h3>
          <div className="space-y-2">
            {analytics.topGrimReapers.slice(0, 5).map((reaper, idx) => (
              <div key={reaper.author} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate font-medium">
                    <span className="font-mono text-[10px] opacity-55 mr-1.5">#{idx + 1}</span>
                    {reaper.author}
                  </span>
                  <span className="font-mono text-[11px] opacity-80">
                    -{reaper.linesDeleted.toLocaleString()} LOC
                  </span>
                </div>
                <div className="h-1.5 rounded-full overflow-hidden bg-black/25">
                  <div
                    className="h-full rounded-full bg-violet-500/80"
                    style={{ width: `${Math.max(8, Math.round((reaper.linesDeleted / maxReaperLoc) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Stale Branch Ghosts (Drives Spectral Fog Density) */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 text-teal-400">
              <Ghost className="w-3.5 h-3.5" />
              Stale Branch Ghosts ({staleBranches.length})
            </h3>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-teal-400">
              <CloudFog className="w-3 h-3" />
              Fog {Math.round(analytics.fogDensity * 100)}%
            </span>
          </div>

          {staleBranches.length === 0 ? (
            <p className="text-xs opacity-65">No abandoned branches haunting this crypt.</p>
          ) : (
            <div className="space-y-1.5">
              {staleBranches.map((branch) => (
                <div
                  key={branch.name}
                  className="rounded-lg border px-2.5 py-2 text-xs"
                  style={{
                    backgroundColor: 'var(--bg-slate)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-teal-400 truncate flex items-center gap-1">
                      <GitBranch className="w-3 h-3 shrink-0" />
                      {branch.name}
                    </span>
                    <span className="font-mono text-[10px] opacity-70 shrink-0">
                      {branch.ageDays}d
                    </span>
                  </div>
                  <p className="text-[11px] truncate mt-0.5 opacity-70">
                    {branch.lastCommitMessage}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Visual Encoding Legend (FR-03) */}
        <section
          className="rounded-xl border p-3 space-y-2 text-[11px]"
          style={{
            backgroundColor: 'var(--bg-slate)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <div className="font-semibold uppercase tracking-wider text-[10px] text-violet-400">
            Graveyard Visual Legend
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm bg-slate-400 shrink-0" />
              <span>Height & Monument = Lines Deleted (200+ Obelisk, 450+ Crypt)</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-sm bg-teal-400/70 shrink-0" />
              <span>Moss & Cracks = Months Since Burial</span>
            </div>
            <div className="flex items-center gap-2">
              <Sparkles className="w-3 h-3 text-violet-400 shrink-0" />
              <span>Violet Glow = Referenced in Recent Issues/Commits</span>
            </div>
            <div className="flex items-center gap-2">
              <CloudFog className="w-3 h-3 text-teal-400 shrink-0" />
              <span>Fog Density = Abandoned Stale Branch Ghosts</span>
            </div>
          </div>
        </section>
      </div>
    </aside>
  );
}
