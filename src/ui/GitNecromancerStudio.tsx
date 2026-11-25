'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Cpu,
  Filter,
  Github,
  KeyRound,
  Loader2,
  Moon,
  Search,
  Skull,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { mineGitHubRepository } from '@/core/gitMiner';
import { classifyMonumentKind, computeGraveyardLayout } from '@/core/graveyardLayout';
import { GothicSoundscape } from '@/core/soundscape';
import type { GraveyardSnapshot, MonumentKind, Tombstone } from '@/core/types';
import { SHOWCASE_CRYPTS } from '@/data/crypts';
import { AutopsyDrawer } from './AutopsyDrawer';
import { CursedAnalyticsPanel } from './CursedAnalyticsPanel';
import { type CameraTarget, GraveyardCanvas } from './GraveyardCanvas';
import { McpGuideModal } from './McpGuideModal';
import { TimelineScrubber } from './TimelineScrubber';

type MonumentFilter = 'all' | MonumentKind | 'spectral';

export function GitNecromancerStudio() {
  const [snapshot, setSnapshot] = useState<GraveyardSnapshot>(SHOWCASE_CRYPTS[0]);
  const [selectedTombstone, setSelectedTombstone] = useState<Tombstone | null>(null);
  const [highlightedCommitSha, setHighlightedCommitSha] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [monumentFilter, setMonumentFilter] = useState<MonumentFilter>('all');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Accessibility & Soundscape
  const [daylight, setDaylight] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const soundscapeRef = useRef<GothicSoundscape | null>(null);

  // Live GitHub Repo Ingestion
  const [repoInput, setRepoInput] = useState('');
  const [githubPat, setGithubPat] = useState('');
  const [commitDepth, setCommitDepth] = useState(200);
  const [showPatBox, setShowPatBox] = useState(false);
  const [miningState, setMiningState] = useState<{
    loading: boolean;
    status: string;
    percent: number;
    error: string | null;
  }>({ loading: false, status: '', percent: 0, error: null });

  // Modals & Camera
  const [mcpModalOpen, setMcpModalOpen] = useState(false);
  const [cameraTarget, setCameraTarget] = useState<CameraTarget | null>(null);
  const cameraNonceRef = useRef(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const patFormRef = useRef<HTMLFormElement | null>(null);

  // Timeline Scrubber ("Rewind the Century")
  const { minMs, maxMs } = useMemo(() => {
    const timestamps = snapshot.tombstones
      .map((t) => Date.parse(t.deletedAt))
      .filter((ms) => !Number.isNaN(ms));
    if (timestamps.length === 0) {
      const now = Date.now();
      return { minMs: now - 365 * 86_400_000, maxMs: now };
    }
    const min = Math.min(...timestamps) - 7 * 86_400_000;
    const max = Math.max(...timestamps) + 7 * 86_400_000;
    return { minMs: min, maxMs: Math.max(max, min + 86_400_000) };
  }, [snapshot]);

  const [timelineCutoffMs, setTimelineCutoffMs] = useState<number>(maxMs);
  const [isTimelinePlaying, setIsTimelinePlaying] = useState(false);

  // Reset timeline when switching repositories
  useEffect(() => {
    setTimelineCutoffMs(maxMs);
    setIsTimelinePlaying(false);
    setSelectedTombstone(null);
    setHighlightedCommitSha(null);
  }, [snapshot.id, maxMs]);

  // Respect user's prefers-reduced-motion & collapse sidebar on narrow screens on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDaylight(true);
    }
    if (window.innerWidth < 768) {
      setSidebarCollapsed(true);
    }
  }, []);

  // Sync data-theme attribute for WCAG AAA Daylight Archive palette
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', daylight ? 'daylight' : 'crypt');
  }, [daylight]);

  // Clean up Web Audio on unmount
  useEffect(() => {
    soundscapeRef.current = new GothicSoundscape();
    return () => {
      soundscapeRef.current?.stop();
    };
  }, []);

  // Keyboard shortcuts: `/` focuses search; `Escape` dismisses popover or search dropdown
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        if (showPatBox) {
          setShowPatBox(false);
        } else if (document.activeElement === searchInputRef.current) {
          setSearchQuery('');
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showPatBox]);

  // Dismiss Exhumation Settings popover on outside click
  useEffect(() => {
    if (!showPatBox) return;
    const onPointerDown = (e: PointerEvent) => {
      if (patFormRef.current && !patFormRef.current.contains(e.target as Node)) {
        setShowPatBox(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [showPatBox]);

  // Timeline playback loop
  useEffect(() => {
    if (!isTimelinePlaying) return;
    const span = maxMs - minMs;
    const stepMs = Math.max(86_400_000, span / 110);
    const id = window.setInterval(() => {
      setTimelineCutoffMs((prev) => {
        const next = prev + stepMs;
        if (next >= maxMs) {
          setIsTimelinePlaying(false);
          return maxMs;
        }
        return next;
      });
    }, 65);
    return () => window.clearInterval(id);
  }, [isTimelinePlaying, minMs, maxMs]);

  // Compute deterministic zero-overlap graveyard layout
  const layout = useMemo(
    () =>
      computeGraveyardLayout(snapshot.tombstones, {
        referenceDate: new Date('2026-11-19T12:00:00Z'),
        staleBranchCount: snapshot.staleBranches.length,
      }),
    [snapshot],
  );

  // Filter & Search calculations
  const { visibleIds, matchedIds, searchResults } = useMemo(() => {
    const visible = new Set<string>();
    const q = searchQuery.trim().toLowerCase();
    const matched = q.length > 0 ? new Set<string>() : null;
    const results: Tombstone[] = [];

    for (const t of snapshot.tombstones) {
      const kind = classifyMonumentKind(t);
      const passesFilter =
        monumentFilter === 'all' ||
        (monumentFilter === 'spectral' ? t.referencedRecently : kind === monumentFilter);

      const deletedMs = Date.parse(t.deletedAt);
      const passesTimeline = Number.isNaN(deletedMs) || deletedMs <= timelineCutoffMs;

      if (passesFilter && passesTimeline) {
        visible.add(t.id);
      }

      if (q.length > 0 && passesFilter) {
        const hit =
          t.symbolName.toLowerCase().includes(q) ||
          t.filePath.toLowerCase().includes(q) ||
          t.author.toLowerCase().includes(q) ||
          t.causeOfDeath.toLowerCase().includes(q);
        if (hit) {
          matched!.add(t.id);
          results.push(t);
        }
      }
    }

    return { visibleIds: visible, matchedIds: matched, searchResults: results };
  }, [snapshot.tombstones, monumentFilter, searchQuery, timelineCutoffMs]);

  const flyToCoordinates = useCallback((x: number, y: number, zoom: number) => {
    cameraNonceRef.current += 1;
    setCameraTarget({ x, y, zoom, nonce: cameraNonceRef.current });
  }, []);

  const handleFocusDistrict = useCallback(
    (directory: string) => {
      const dist = layout.districts.find((d) => d.directory === directory);
      if (!dist) return;
      flyToCoordinates(dist.x + dist.width / 2, dist.y + dist.height / 2, 1.08);
    },
    [layout.districts, flyToCoordinates],
  );

  const handleJumpToTombstone = useCallback(
    (tomb: Tombstone) => {
      const mon = layout.monuments.find((m) => m.tombstone.id === tomb.id);
      if (mon) {
        flyToCoordinates(mon.centerX, mon.centerY - 20, 1.35);
      }
      setSelectedTombstone(tomb);
    },
    [layout.monuments, flyToCoordinates],
  );

  const handleTogglePlay = () => {
    if (isTimelinePlaying) {
      setIsTimelinePlaying(false);
    } else {
      if (timelineCutoffMs >= maxMs - 86_400_000) {
        setTimelineCutoffMs(minMs);
      }
      setIsTimelinePlaying(true);
    }
  };

  const handleToggleSound = () => {
    if (!soundscapeRef.current) return;
    const running = soundscapeRef.current.toggle();
    setSoundEnabled(running);
  };

  const handleMineGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoInput.trim() || miningState.loading) return;

    setMiningState({
      loading: true,
      status: 'Summoning repository history…',
      percent: 8,
      error: null,
    });

    try {
      const mined = await mineGitHubRepository(repoInput, {
        token: githubPat || undefined,
        maxCommits: commitDepth,
        onProgress: (status, percent) => {
          setMiningState((prev) => ({ ...prev, status, percent }));
        },
      });
      setSnapshot(mined);
      setMiningState({ loading: false, status: '', percent: 100, error: null });
      setShowPatBox(false);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to mine GitHub repository.';
      setMiningState({ loading: false, status: '', percent: 0, error: message });
    }
  };

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden"
      style={{
        backgroundColor: 'var(--bg-crypt)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Top Gothic Command Header */}
      <header
        className="relative z-30 border-b px-4 py-2.5 flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-stone)',
        }}
      >
        {/* Brand Emblem */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600/30 to-teal-500/20 border border-violet-400/40 flex items-center justify-center shadow-lg">
            <Skull className="w-5 h-5 text-violet-400" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-gothic text-base sm:text-lg font-bold tracking-wider">
                GitNecromancer
              </h1>
              <span className="hidden xl:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-violet-500/15 text-violet-400 border border-violet-500/25">
                KIROWEEN 2026
              </span>
            </div>
            <p className="text-[11px] hidden sm:block" style={{ color: 'var(--text-muted)' }}>
              Codebase Graveyard &amp; Kiro MCP Resurrection Studio
            </p>
          </div>
        </div>

        {/* Pre-Indexed Showcase Crypt Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
          {SHOWCASE_CRYPTS.map((crypt) => {
            const active = snapshot.id === crypt.id;
            return (
              <button
                key={crypt.id}
                type="button"
                onClick={() => {
                  setSnapshot(crypt);
                  setMiningState((p) => ({ ...p, error: null }));
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-violet-600 text-white border-violet-500 shadow-sm'
                    : 'hover:border-violet-400/50'
                }`}
                style={
                  active
                    ? undefined
                    : {
                        backgroundColor: 'var(--bg-slate)',
                        borderColor: 'var(--border-subtle)',
                      }
                }
              >
                {crypt.displayName}
              </button>
            );
          })}
        </div>

        {/* Live GitHub Repo Summoner + Controls */}
        <div className="flex items-center gap-2">
          <form ref={patFormRef} onSubmit={handleMineGitHub} className="relative flex items-center">
            <div
              className="flex items-center rounded-lg border overflow-hidden"
              style={{
                backgroundColor: 'var(--bg-slate)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <Github className="w-3.5 h-3.5 ml-2.5 opacity-60 shrink-0" />
              <input
                type="text"
                value={repoInput}
                onChange={(e) => setRepoInput(e.target.value)}
                placeholder="owner/repo..."
                aria-label="GitHub repository owner/repo"
                className="w-32 sm:w-40 bg-transparent px-2 py-1.5 text-xs font-mono focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPatBox((v) => !v)}
                title="Commit scan depth (up to 300) & optional GitHub PAT"
                className={`inline-flex items-center gap-1 px-1.5 py-1.5 text-[10px] font-mono hover:bg-violet-500/20 transition-colors cursor-pointer ${
                  githubPat || commitDepth > 30 ? 'text-teal-400' : 'opacity-75'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{commitDepth}</span>
              </button>
              <button
                type="submit"
                disabled={miningState.loading || !repoInput.trim()}
                className="px-2.5 py-1.5 text-xs font-semibold bg-violet-600 hover:bg-violet-500 disabled:opacity-45 text-white transition-colors cursor-pointer"
              >
                {miningState.loading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  'Summon'
                )}
              </button>
            </div>

            {showPatBox && (
              <div
                className="absolute right-0 top-11 z-50 w-80 rounded-xl border p-3.5 shadow-2xl space-y-3"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-stone)',
                }}
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span>Exhumation Settings</span>
                  <button
                    type="button"
                    onClick={() => setShowPatBox(false)}
                    className="opacity-65 hover:opacity-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Commit Scan Depth Selector (5..300) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium">Commit Scan Depth</span>
                    <span className="font-mono text-violet-400 font-semibold">
                      {commitDepth} commits
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={300}
                    step={5}
                    value={commitDepth}
                    onChange={(e) => setCommitDepth(Number(e.target.value))}
                    aria-label="Commit scan depth up to 300 commits"
                    className="necromancer-range w-full"
                  />
                  <div className="grid grid-cols-5 gap-1.5 pt-0.5">
                    {[30, 100, 150, 200, 300].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCommitDepth(preset)}
                        className={`py-1 rounded-md text-[11px] font-mono border transition-colors cursor-pointer ${
                          commitDepth === preset
                            ? 'bg-violet-600 text-white border-violet-500'
                            : 'hover:border-violet-400/50 opacity-80'
                        }`}
                        style={
                          commitDepth === preset
                            ? undefined
                            : { borderColor: 'var(--border-subtle)' }
                        }
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                  {commitDepth > 45 && !githubPat.trim() && (
                    <p className="text-[11px] text-amber-400 leading-snug pt-0.5">
                      Scanning {commitDepth} commits requires a GitHub PAT below to avoid the 60 req/hr unauthenticated rate limit.
                    </p>
                  )}
                </div>

                <div className="border-t pt-2.5 space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="text-xs font-medium">Optional GitHub PAT</div>
                  <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    Stays strictly in browser memory. Raises GitHub API limit from 60 to 5,000 req/hr (paginates up to 300 commits).
                  </p>
                  <input
                    type="password"
                    value={githubPat}
                    onChange={(e) => setGithubPat(e.target.value)}
                    placeholder="ghp_..."
                    className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono bg-transparent focus:outline-none focus:border-violet-400"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>
            )}
          </form>

          {/* Kiro MCP Modal Trigger */}
          <button
            type="button"
            onClick={() => setMcpModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold text-teal-400 hover:bg-teal-500/15 transition-colors cursor-pointer"
            style={{ borderColor: 'rgba(45, 212, 191, 0.35)' }}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Kiro MCP</span>
          </button>

          {/* Ambient Soundscape Toggle (OFF by default) */}
          <button
            type="button"
            onClick={handleToggleSound}
            title={soundEnabled ? 'Mute ambient wind & chimes' : 'Enable subtle gothic soundscape'}
            aria-pressed={soundEnabled}
            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
              soundEnabled ? 'border-violet-400 text-violet-400 bg-violet-500/15' : 'opacity-75 hover:opacity-100'
            }`}
            style={soundEnabled ? undefined : { borderColor: 'var(--border-subtle)' }}
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Daylight / Reduced Motion Toggle (WCAG AAA) */}
          <button
            type="button"
            onClick={() => setDaylight((d) => !d)}
            title="Toggle Daylight Archive / Reduced Motion Mode (WCAG AAA)"
            aria-pressed={daylight}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
              daylight
                ? 'bg-amber-100 text-stone-900 border-stone-400'
                : 'hover:bg-violet-500/15'
            }`}
            style={daylight ? undefined : { borderColor: 'var(--border-subtle)' }}
          >
            {daylight ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5 text-amber-300" />}
            <span className="hidden lg:inline">{daylight ? 'Crypt Mode' : 'Daylight'}</span>
          </button>
        </div>
      </header>

      {/* Secondary Search & Filter Toolbar */}
      <div
        className="relative z-20 border-b px-4 py-2 flex flex-wrap items-center justify-between gap-2"
        style={{
          backgroundColor: 'var(--bg-slate)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Search Box with Quick-Jump Results */}
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-60 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search dead functions, files, authors, epitaphs… (press /)"
            aria-label="Search graveyard tombstones"
            className="w-full rounded-lg border pl-8 pr-7 py-1.5 text-xs bg-transparent focus:outline-none focus:border-violet-400"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-subtle)',
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 opacity-65 hover:opacity-100 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Quick-Jump Dropdown */}
          {searchQuery.trim().length > 0 && (
            <div
              className="absolute left-0 right-0 top-10 z-50 rounded-xl border shadow-2xl overflow-hidden max-h-60 overflow-y-auto"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-stone)',
              }}
            >
              {searchResults.length === 0 ? (
                <div className="px-3 py-2.5 text-xs opacity-65">
                  No buried symbols match “{searchQuery}”.
                </div>
              ) : (
                searchResults.slice(0, 8).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleJumpToTombstone(t)}
                    className="w-full text-left px-3 py-2 border-b last:border-b-0 hover:bg-violet-500/15 flex items-center justify-between gap-2 cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-semibold text-violet-400 truncate">
                        {t.symbolName}
                      </div>
                      <div className="font-mono text-[10px] opacity-65 truncate">{t.filePath}</div>
                    </div>
                    <span className="font-mono text-[10px] text-rose-400 shrink-0">
                      -{t.linesDeleted} LOC
                    </span>
                  </button>
                ))
              )}
            </div>
          )}
        </div>

        {/* Monument Filter Chips */}
        <div className="flex items-center gap-1.5 flex-wrap text-xs">
          <Filter className="w-3.5 h-3.5 opacity-60 mr-0.5 hidden sm:inline" />
          {(
            [
              { id: 'all', label: 'All Graves' },
              { id: 'tombstone', label: 'Tombstones' },
              { id: 'obelisk', label: 'Obelisks (200+)' },
              { id: 'mausoleum', label: 'Mausoleums' },
              { id: 'spectral', label: 'Spectral Glow' },
            ] as const
          ).map((chip) => {
            const active = monumentFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => setMonumentFilter(chip.id)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-violet-600 text-white border-violet-500'
                    : 'hover:border-violet-400/50 opacity-85'
                }`}
                style={
                  active
                    ? undefined
                    : {
                        backgroundColor: 'var(--bg-panel)',
                        borderColor: 'var(--border-subtle)',
                      }
                }
              >
                {chip.id === 'spectral' && <Sparkles className="w-3 h-3" />}
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Mining Progress / Error Banner */}
      {(miningState.loading || miningState.error) && (
        <div
          className="relative z-20 px-4 py-2 border-b text-xs flex items-center justify-between gap-3"
          style={{
            backgroundColor: miningState.error
              ? 'rgba(244, 63, 94, 0.14)'
              : 'rgba(139, 92, 246, 0.14)',
            borderColor: miningState.error
              ? 'rgba(244, 63, 94, 0.4)'
              : 'rgba(139, 92, 246, 0.35)',
          }}
        >
          {miningState.loading ? (
            <div className="flex items-center gap-3 flex-1">
              <Loader2 className="w-4 h-4 animate-spin text-violet-400 shrink-0" />
              <span className="font-mono">{miningState.status}</span>
              <div className="flex-1 max-w-xs h-1.5 rounded-full overflow-hidden bg-black/30">
                <div
                  className="h-full bg-violet-500 transition-all duration-300"
                  style={{ width: `${miningState.percent}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-rose-400 flex-1">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{miningState.error}</span>
            </div>
          )}
          {miningState.error && (
            <button
              type="button"
              onClick={() => setMiningState((p) => ({ ...p, error: null }))}
              className="p-1 hover:bg-black/20 rounded cursor-pointer"
              aria-label="Dismiss error"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Main Split Workspace: Analytics Sidebar + Interactive Graveyard Canvas */}
      <main className="flex-1 flex min-h-0 relative overflow-hidden">
        <CursedAnalyticsPanel
          snapshot={snapshot}
          collapsed={sidebarCollapsed}
          highlightedCommitSha={highlightedCommitSha}
          daylight={daylight}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onFocusDistrict={handleFocusDistrict}
          onHighlightCommit={setHighlightedCommitSha}
        />

        <div className="flex-1 relative min-w-0 h-full">
          <GraveyardCanvas
            layout={layout}
            visibleIds={visibleIds}
            matchedIds={matchedIds}
            selectedId={selectedTombstone?.id ?? null}
            highlightedCommitSha={highlightedCommitSha}
            timelineCutoffMs={timelineCutoffMs}
            daylight={daylight}
            cameraTarget={cameraTarget}
            onSelectTombstone={setSelectedTombstone}
          />
        </div>

        {/* Right Slide-Over Autopsy & Resurrection Drawer */}
        <AutopsyDrawer
          tombstone={selectedTombstone}
          repoFullName={snapshot.repoFullName}
          daylight={daylight}
          onClose={() => setSelectedTombstone(null)}
        />
      </main>

      {/* Bottom Timeline Scrubber ("Rewind the Century") */}
      <TimelineScrubber
        tombstones={snapshot.tombstones}
        minMs={minMs}
        maxMs={maxMs}
        cutoffMs={timelineCutoffMs}
        isPlaying={isTimelinePlaying}
        visibleCount={visibleIds.size}
        onChangeCutoff={(ms) => {
          setIsTimelinePlaying(false);
          setTimelineCutoffMs(ms);
        }}
        onTogglePlay={handleTogglePlay}
        onReset={() => {
          setIsTimelinePlaying(false);
          setTimelineCutoffMs(maxMs);
        }}
      />

      {/* Kiro MCP Integration Guide Modal */}
      <McpGuideModal
        open={mcpModalOpen}
        repoFullName={snapshot.repoFullName}
        onClose={() => setMcpModalOpen(false)}
      />
    </div>
  );
}
