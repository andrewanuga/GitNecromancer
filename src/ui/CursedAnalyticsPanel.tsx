'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, GitBranch } from 'lucide-react';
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

type SectionId = 'districts' | 'purge' | 'reapers' | 'branches' | 'legend';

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

  // Collapsible sections inside the side nav — only Districts open by default
  const [openSections, setOpenSections] = useState<Record<SectionId, boolean>>({
    districts: true,
    purge: false,
    reapers: false,
    branches: false,
    legend: false,
  });

  const toggleSection = (id: SectionId) => {
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (collapsed) {
    return (
      <aside
        aria-label="Collapsed Graveyard Sidebar"
        className="relative z-20 w-11 shrink-0 border-r flex flex-col items-center py-2.5"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-stone)',
        }}
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Expand sidebar"
          aria-label="Expand sidebar"
          className="p-1.5 rounded-md hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
        </button>
      </aside>
    );
  }

  const isPurgeActive =
    analytics.mostLethalCommit !== null &&
    highlightedCommitSha === analytics.mostLethalCommit.commitSha;

  return (
    <aside
      aria-label="Graveyard Navigation"
      className="relative z-20 w-64 shrink-0 border-r flex flex-col h-full overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-stone)',
      }}
    >
      {/* Minimal Header + Compact Stat Strip */}
      <div
        className="px-3.5 py-2.5 border-b flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <span
          className="text-[11px] font-semibold uppercase tracking-widest truncate"
          style={{ color: 'var(--text-secondary)' }}
        >
          Overview
        </span>
        <button
          type="button"
          onClick={onToggleCollapse}
          title="Collapse sidebar"
          aria-label="Collapse sidebar"
          className="p-1 rounded-md hover:bg-white/[0.06] transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
        </button>
      </div>

      {/* Compact 3-Metric Strip */}
      <div
        className="grid grid-cols-3 border-b text-center py-2.5 px-2"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <div className="font-mono text-sm font-semibold text-rose-400">
            {analytics.totalLinesBuried.toLocaleString()}
          </div>
          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            LOC
          </div>
        </div>
        <div
          className="border-x"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="font-mono text-sm font-semibold">
            {analytics.totalTombstones}
          </div>
          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            Graves
          </div>
        </div>
        <div>
          <div className="font-mono text-sm font-semibold text-teal-400">
            {Math.round(analytics.fogDensity * 100)}%
          </div>
          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            Fog
          </div>
        </div>
      </div>

      {/* Collapsible Accordion Navigation */}
      <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
        {/* 1. Districts */}
        <div style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => toggleSection('districts')}
            aria-expanded={openSections.districts}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium hover:bg-white/[0.03] transition-colors cursor-pointer"
          >
            <span>Districts</span>
            <span className="flex items-center gap-1.5 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span>{analytics.cursedDistricts.length}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openSections.districts ? 'rotate-0' : '-rotate-90'
                }`}
              />
            </span>
          </button>

          {openSections.districts && (
            <div className="px-2 pb-2.5 space-y-0.5">
              {analytics.cursedDistricts.map((dist: CursedDistrictStat) => (
                <button
                  key={dist.directory}
                  type="button"
                  onClick={() => onFocusDistrict(dist.directory)}
                  title={dist.directory}
                  className="w-full text-left px-2 py-1.5 rounded-md hover:bg-white/[0.05] flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        dist.cursedScore > 0.65 ? 'bg-rose-400' : 'bg-violet-400'
                      }`}
                    />
                    <span className="truncate">{dist.displayName.replace(/ Ward$/, '')}</span>
                  </span>
                  <span
                    className="font-mono text-[11px] shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    -{dist.linesDeleted}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 2. Largest Purge */}
        {analytics.mostLethalCommit && (
          <div style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => toggleSection('purge')}
              aria-expanded={openSections.purge}
              className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <span>Largest Purge</span>
                {isPurgeActive && <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />}
              </span>
              <span className="flex items-center gap-1.5 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <span className="text-rose-400">-{analytics.mostLethalCommit.linesDeleted}</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    openSections.purge ? 'rotate-0' : '-rotate-90'
                  }`}
                />
              </span>
            </button>

            {openSections.purge && (
              <div className="px-3 pb-3">
                <button
                  type="button"
                  onClick={() =>
                    onHighlightCommit(isPurgeActive ? null : analytics.mostLethalCommit!.commitSha)
                  }
                  className="w-full text-left rounded-lg border px-2.5 py-2 transition-colors cursor-pointer"
                  style={{
                    backgroundColor: isPurgeActive
                      ? daylight
                        ? 'rgba(136,19,55,0.08)'
                        : 'rgba(244,63,94,0.12)'
                      : 'var(--bg-slate)',
                    borderColor: isPurgeActive ? 'var(--accent-crimson)' : 'var(--border-subtle)',
                  }}
                >
                  <p className="text-xs line-clamp-2 leading-snug">
                    {analytics.mostLethalCommit.message}
                  </p>
                  <div
                    className="flex items-center justify-between text-[10px] font-mono mt-1.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <span>{analytics.mostLethalCommit.commitSha.slice(0, 7)}</span>
                    <span>{isPurgeActive ? 'Highlighted' : 'Highlight'}</span>
                  </div>
                </button>
              </div>
            )}
          </div>
        )}

        {/* 3. Top Reapers */}
        <div style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => toggleSection('reapers')}
            aria-expanded={openSections.reapers}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium hover:bg-white/[0.03] transition-colors cursor-pointer"
          >
            <span>Top Authors</span>
            <span className="flex items-center gap-1.5 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span>{Math.min(5, analytics.topGrimReapers.length)}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openSections.reapers ? 'rotate-0' : '-rotate-90'
                }`}
              />
            </span>
          </button>

          {openSections.reapers && (
            <div className="px-3.5 pb-2.5 space-y-1.5">
              {analytics.topGrimReapers.slice(0, 5).map((reaper) => (
                <div
                  key={reaper.author}
                  className="flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                    {reaper.author}
                  </span>
                  <span className="font-mono text-[11px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                    -{reaper.linesDeleted.toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 4. Stale Branches */}
        <div style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => toggleSection('branches')}
            aria-expanded={openSections.branches}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium hover:bg-white/[0.03] transition-colors cursor-pointer"
          >
            <span>Stale Branches</span>
            <span className="flex items-center gap-1.5 font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span>{staleBranches.length}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${
                  openSections.branches ? 'rotate-0' : '-rotate-90'
                }`}
              />
            </span>
          </button>

          {openSections.branches && (
            <div className="px-3.5 pb-2.5 space-y-1.5">
              {staleBranches.length === 0 ? (
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  None
                </p>
              ) : (
                staleBranches.map((branch) => (
                  <div
                    key={branch.name}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="font-mono text-[11px] text-teal-400 truncate flex items-center gap-1.5">
                      <GitBranch className="w-3 h-3 shrink-0 opacity-70" />
                      <span className="truncate">{branch.name}</span>
                    </span>
                    <span
                      className="font-mono text-[10px] shrink-0"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {branch.ageDays}d
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* 5. Map Key */}
        <div style={{ borderColor: 'var(--border-subtle)' }}>
          <button
            type="button"
            onClick={() => toggleSection('legend')}
            aria-expanded={openSections.legend}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium hover:bg-white/[0.03] transition-colors cursor-pointer"
          >
            <span>Map Key</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${
                openSections.legend ? 'rotate-0' : '-rotate-90'
              }`}
              style={{ color: 'var(--text-muted)' }}
            />
          </button>

          {openSections.legend && (
            <div
              className="px-3.5 pb-3 space-y-1.5 text-[11px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <div className="flex items-center justify-between">
                <span>Monument size</span>
                <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  LOC deleted
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Moss &amp; cracks</span>
                <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Commit age
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Violet aura</span>
                <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Referenced
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Fog density</span>
                <span className="font-mono text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Stale branches
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
