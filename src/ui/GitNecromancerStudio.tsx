'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  Github,
  KeyRound,
  Loader2,
  Search,
  Skull,
  SlidersHorizontal,
  Terminal,
  X,
} from 'lucide-react';
import { mineRepositoryViaServer } from '@/core/clientRepoMiner';
import { classifyMonumentKind, computeGraveyardLayout } from '@/core/graveyardLayout';
import { GothicSoundscape } from '@/core/soundscape';
import type { GraveyardSnapshot, MonumentKind, Tombstone } from '@/core/types';
import { AutopsyDrawer } from './AutopsyDrawer';
import { CursedAnalyticsPanel } from './CursedAnalyticsPanel';
import { type CameraTarget, GraveyardCanvas } from './GraveyardCanvas';
import { McpGuideModal } from './McpGuideModal';
import { NecromancerLogo } from './NecromancerLogo';
import { TimelineScrubber } from './TimelineScrubber';

type MonumentFilter = 'all' | MonumentKind | 'spectral';
type OpenDropdown = 'none' | 'crypt' | 'filter' | 'controls';

const FILTER_OPTIONS: ReadonlyArray<{ id: MonumentFilter; label: string; hint: string }> = [
  { id: 'all', label: 'All Graves', hint: 'Show every monument' },
  { id: 'tombstone', label: 'Tombstones', hint: '< 200 LOC deleted' },
  { id: 'obelisk', label: 'Obelisks', hint: '200–449 LOC deleted' },
  { id: 'mausoleum', label: 'Mausoleums', hint: '450+ LOC or deleted dir' },
  { id: 'spectral', label: 'Referenced', hint: 'Linked in recent commits/issues' },
];

export function GitNecromancerStudio() {
  const [snapshot, setSnapshot] = useState<GraveyardSnapshot | null>(null);
  const [selectedTombstone, setSelectedTombstone] = useState<Tombstone | null>(null);
  const [highlightedCommitSha, setHighlightedCommitSha] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [monumentFilter, setMonumentFilter] = useState<MonumentFilter>('all');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);

  // Accessibility & Soundscape
  const [daylight, setDaylight] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const soundscapeRef = useRef<GothicSoundscape | null>(null);

  // Live GitHub Repo Ingestion
  const [repoInput, setRepoInput] = useState('');
  const [githubPat, setGithubPat] = useState('');
  const [commitDepth, setCommitDepth] = useState(200);
  const [openDropdown, setOpenDropdown] = useState<OpenDropdown>('none');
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
  const headerRef = useRef<HTMLElement | null>(null);

  // Timeline Scrubber ("Rewind the Century")
  const { minMs, maxMs } = useMemo(() => {
    const timestamps = (snapshot?.tombstones ?? [])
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

  // Cinematic chapter-by-chapter Halloween storytelling
  const [cinematic, setCinematic] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2>(1);
  const [chapterIndex, setChapterIndex] = useState<number | null>(null);
  const [storyFocusIds, setStoryFocusIds] = useState<Set<string> | null>(null);
  const chapterTimerRef = useRef<number | null>(null);

  // Reset timeline when switching repositories
  useEffect(() => {
    setTimelineCutoffMs(maxMs);
    setIsTimelinePlaying(false);
    setSelectedTombstone(null);
    setHighlightedCommitSha(null);
  }, [snapshot?.id, maxMs]);

  // Respect user's prefers-reduced-motion, collapse sidebar on narrow screens, and apply ?repo= deep link
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDaylight(true);
    }
    if (window.innerWidth < 768) {
      setSidebarCollapsed(true);
    }
    const params = new URLSearchParams(window.location.search);
    const repoParam = params.get('repo')?.trim();

    if (repoParam) {
      const pendingPat = window.sessionStorage.getItem('necromancer_pending_pat') || '';
      window.sessionStorage.removeItem('necromancer_pending_pat');
      const depthParam = Number(params.get('depth'));
      const autoDepth =
        Number.isFinite(depthParam) && depthParam > 0
          ? depthParam
          : pendingPat
            ? 200
            : 100;
      setRepoInput(repoParam);
      if (pendingPat) setGithubPat(pendingPat);
      setCommitDepth(autoDepth);
      setSnapshot(null);
      setMiningState({
        loading: true,
        status: `Summoning ${repoParam}…`,
        percent: 8,
        error: null,
      });

      mineRepositoryViaServer(repoParam, {
        token: pendingPat || undefined,
        maxCommits: autoDepth,
        onProgress: (status, percent) => {
          setMiningState((prev) => ({ ...prev, status, percent }));
        },
      })
        .then((mined) => {
          setSnapshot(mined);
          setMiningState({ loading: false, status: '', percent: 100, error: null });
        })
        .catch((err: unknown) => {
          const message =
            err instanceof Error ? err.message : 'Failed to mine GitHub repository.';
          setMiningState({ loading: false, status: '', percent: 0, error: message });
        });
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

  // Keyboard shortcuts: `/` focuses search; `Escape` dismisses open dropdown or search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        setOpenDropdown('none');
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        if (openDropdown !== 'none') {
          setOpenDropdown('none');
        } else if (document.activeElement === searchInputRef.current) {
          setSearchQuery('');
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openDropdown]);

  // Dismiss header dropdowns on outside click
  useEffect(() => {
    if (openDropdown === 'none') return;
    const onPointerDown = (e: PointerEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenDropdown('none');
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [openDropdown]);

  // Chapter-aware cinematic playback loop
  // Splits tombstones into district-based chapters; each chapter lingers for 2.8s (1x) or 1.6s (2x),
  // flies the camera to that district, spotlights its monuments, then advances the timeline cutoff.
  useEffect(() => {
    if (!isTimelinePlaying || !layout || !snapshot) return;

    // Build chapters: group tombstones by district, sorted by earliest deletion
    const districtMap = new Map<string, { ms: number; ids: string[]; cx: number; cy: number; zoom: number }>();
    for (const d of layout.districts) {
      const tombsHere = layout.monuments
        .filter((m) => m.tombstone.directory === d.directory)
        .sort((a, b) => Date.parse(a.tombstone.deletedAt) - Date.parse(b.tombstone.deletedAt));
      if (tombsHere.length === 0) continue;
      const earliestMs = Math.min(...tombsHere.map((m) => Date.parse(m.tombstone.deletedAt)).filter(Number.isFinite));
      districtMap.set(d.directory, {
        ms: Number.isFinite(earliestMs) ? earliestMs : minMs,
        ids: tombsHere.map((m) => m.tombstone.id),
        cx: d.x + d.width / 2,
        cy: d.y + d.height / 2,
        zoom: Math.max(0.55, Math.min(1.4, 420 / Math.max(d.width, d.height))),
      });
    }
    const chapters = Array.from(districtMap.values()).sort((a, b) => a.ms - b.ms);
    if (chapters.length === 0) {
      setIsTimelinePlaying(false);
      return;
    }

    const msPerChapter = playbackSpeed === 2 ? 1600 : 2800;
    let idx = chapterIndex ?? 0;

    const advance = () => {
      if (idx >= chapters.length) {
        // Finished all chapters — show everything and exit cinematic
        setTimelineCutoffMs(maxMs);
        setChapterIndex(null);
        setStoryFocusIds(null);
        setCinematic(false);
        setIsTimelinePlaying(false);
        return;
      }
      const ch = chapters[idx];
      setChapterIndex(idx);
      setCinematic(true);
      setStoryFocusIds(new Set(ch.ids));
      setTimelineCutoffMs(ch.ms + 7 * 86_400_000); // reveal up through this chapter
      cameraNonceRef.current += 1;
      setCameraTarget({ x: ch.cx, y: ch.cy, zoom: ch.zoom, nonce: cameraNonceRef.current });
      idx += 1;
      chapterTimerRef.current = window.setTimeout(advance, msPerChapter);
    };

    advance();
    return () => {
      if (chapterTimerRef.current !== null) window.clearTimeout(chapterTimerRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTimelinePlaying]);

  // Cleanup chapter state when timeline is paused/reset
  useEffect(() => {
    if (!isTimelinePlaying) {
      if (chapterTimerRef.current !== null) {
        window.clearTimeout(chapterTimerRef.current);
        chapterTimerRef.current = null;
      }
      setCinematic(false);
      setStoryFocusIds(null);
    }
  }, [isTimelinePlaying]);

  // Compute deterministic zero-overlap graveyard layout
  const layout = useMemo(
    () =>
      snapshot
        ? computeGraveyardLayout(snapshot.tombstones, {
            referenceDate: new Date(),
            staleBranchCount: snapshot.staleBranches.length,
          })
        : null,
    [snapshot],
  );

  // Filter & Search calculations
  const { visibleIds, matchedIds, searchResults } = useMemo(() => {
    const visible = new Set<string>();
    const q = searchQuery.trim().toLowerCase();
    const matched = q.length > 0 ? new Set<string>() : null;
    const results: Tombstone[] = [];

    for (const t of snapshot?.tombstones ?? []) {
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
  }, [snapshot, monumentFilter, searchQuery, timelineCutoffMs]);

  const flyToCoordinates = useCallback((x: number, y: number, zoom: number) => {
    cameraNonceRef.current += 1;
    setCameraTarget({ x, y, zoom, nonce: cameraNonceRef.current });
  }, []);

  const handleFocusDistrict = useCallback(
    (directory: string) => {
      if (!layout) return;
      const dist = layout.districts.find((d) => d.directory === directory);
      if (!dist) return;
      flyToCoordinates(dist.x + dist.width / 2, dist.y + dist.height / 2, 1.08);
    },
    [layout, flyToCoordinates],
  );

  const handleJumpToTombstone = useCallback(
    (tomb: Tombstone) => {
      if (!layout) return;
      const mon = layout.monuments.find((m) => m.tombstone.id === tomb.id);
      if (mon) {
        flyToCoordinates(mon.centerX, mon.centerY - 20, 1.35);
      }
      setSelectedTombstone(tomb);
      setSearchQuery('');
    },
    [layout, flyToCoordinates],
  );

  const handleTogglePlay = () => {
    if (isTimelinePlaying) {
      setIsTimelinePlaying(false);
    } else {
      // Always restart from the very beginning for a full cinematic story replay
      setTimelineCutoffMs(minMs);
      setChapterIndex(null);
      setStoryFocusIds(null);
      setCinematic(true);
      setIsTimelinePlaying(true);
    }
  };

  // Build the chapters array from layout (used by prev/next chapter handlers)
  const buildChapters = useCallback(() => {
    if (!layout) return [];
    const districtMap = new Map<string, { ms: number; ids: string[]; cx: number; cy: number; zoom: number }>();
    for (const d of layout.districts) {
      const tombsHere = layout.monuments.filter((m) => m.tombstone.directory === d.directory);
      if (tombsHere.length === 0) continue;
      const times = tombsHere.map((m) => Date.parse(m.tombstone.deletedAt)).filter(Number.isFinite);
      const earliestMs = times.length > 0 ? Math.min(...times) : minMs;
      districtMap.set(d.directory, {
        ms: earliestMs,
        ids: tombsHere.map((m) => m.tombstone.id),
        cx: d.x + d.width / 2,
        cy: d.y + d.height / 2,
        zoom: Math.max(0.55, Math.min(1.4, 420 / Math.max(d.width, d.height))),
      });
    }
    return Array.from(districtMap.values()).sort((a, b) => a.ms - b.ms);
  }, [layout, minMs]);

  const jumpToChapter = useCallback((idx: number) => {
    const chapters = buildChapters();
    const ch = chapters[Math.max(0, Math.min(idx, chapters.length - 1))];
    if (!ch) return;
    setChapterIndex(idx);
    setStoryFocusIds(new Set(ch.ids));
    setTimelineCutoffMs(ch.ms + 7 * 86_400_000);
    cameraNonceRef.current += 1;
    setCameraTarget({ x: ch.cx, y: ch.cy, zoom: ch.zoom, nonce: cameraNonceRef.current });
  }, [buildChapters]);

  const handlePrevChapter = useCallback(() => {
    jumpToChapter(Math.max(0, (chapterIndex ?? 0) - 1));
  }, [jumpToChapter, chapterIndex]);

  const handleNextChapter = useCallback(() => {
    const chapters = buildChapters();
    jumpToChapter(Math.min(chapters.length - 1, (chapterIndex ?? 0) + 1));
  }, [jumpToChapter, buildChapters, chapterIndex]);

  const handleToggleSound = () => {
    if (!soundscapeRef.current) return;
    const running = soundscapeRef.current.toggle();
    setSoundEnabled(running);
  };

  const handleMineGitHub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoInput.trim() || miningState.loading) return;

    setOpenDropdown('none');
    setSnapshot(null);
    setMiningState({
      loading: true,
      status: 'Summoning repository history…',
      percent: 8,
      error: null,
    });

    try {
      const mined = await mineRepositoryViaServer(repoInput, {
        token: githubPat || undefined,
        maxCommits: commitDepth,
        onProgress: (status, percent) => {
          setMiningState((prev) => ({ ...prev, status, percent }));
        },
      });
      setSnapshot(mined);
      setMiningState({ loading: false, status: '', percent: 100, error: null });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to mine GitHub repository.';
      setMiningState({ loading: false, status: '', percent: 0, error: message });
    }
  };

  const toggleDropdown = (name: Exclude<OpenDropdown, 'none'>) => {
    setOpenDropdown((prev) => (prev === name ? 'none' : name));
  };

  const activeFilterLabel =
    FILTER_OPTIONS.find((f) => f.id === monumentFilter)?.label ?? 'All Graves';

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden select-none"
      style={{
        backgroundColor: 'var(--bg-crypt)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Unified Dark Obsidian Command Header */}
      <header
        ref={headerRef}
        className="relative z-30 h-14 shrink-0 border-b px-4 flex items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-stone)',
        }}
      >
        {/* Left: Skull Logo + Wordmark (Links back to Landing Page) */}
        <Link
          href="/"
          title="Back to GitNecromancer overview"
          className="flex items-center gap-2.5 shrink-0 rounded-lg hover:opacity-90 transition-opacity"
        >
          <NecromancerLogo size={32} />
          <h1 className="font-gothic text-[15px] sm:text-base font-bold tracking-[0.06em]">
            GitNecromancer
          </h1>
        </Link>

        {/* Center: Unified Repository Dropdown + Inline Search */}
        <div className="flex items-center gap-2 flex-1 justify-center max-w-2xl min-w-0">
          {/* Crypt & Repository Switcher Dropdown */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => toggleDropdown('crypt')}
              aria-expanded={openDropdown === 'crypt'}
              aria-haspopup="true"
              className="h-9 inline-flex items-center gap-2 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  openDropdown === 'crypt' ? 'var(--bg-elevated)' : 'var(--bg-slate)',
                borderColor:
                  openDropdown === 'crypt' ? 'var(--accent-violet)' : 'var(--border-subtle)',
              }}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  snapshot ? 'bg-amber-400' : 'bg-zinc-500'
                }`}
              />
              <span className="font-mono truncate max-w-[140px] sm:max-w-[210px]">
                {snapshot ? snapshot.repoFullName : repoInput.trim() || 'Connect Repository'}
              </span>
              {snapshot && (
                <span
                  className="hidden sm:inline font-mono text-[10px] px-1.5 py-0.5 rounded"
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {snapshot.tombstones.length}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 opacity-60 transition-transform ${
                  openDropdown === 'crypt' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openDropdown === 'crypt' && (
              <div
                className="absolute left-0 top-11 z-50 w-[330px] sm:w-[360px] rounded-xl border shadow-2xl overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-stone)',
                }}
              >
                {/* Live GitHub Repo Ingestion Form */}
                <form onSubmit={handleMineGitHub} className="p-3 space-y-3">
                  <div
                    className="text-[10px] font-semibold uppercase tracking-widest"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Summon Public GitHub Repo
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={repoInput}
                      onChange={(e) => setRepoInput(e.target.value)}
                      placeholder="owner/repo or GitHub URL"
                      aria-label="GitHub repository owner/repo"
                      className="flex-1 h-8 rounded-lg border px-2.5 text-xs font-mono bg-transparent"
                      style={{
                        backgroundColor: 'var(--bg-slate)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={miningState.loading || !repoInput.trim()}
                      className="h-8 px-3 rounded-lg text-xs font-semibold bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white transition-colors cursor-pointer shrink-0"
                    >
                      {miningState.loading ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        'Summon'
                      )}
                    </button>
                  </div>

                  {/* Commit Scan Depth Selector (5..300) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span style={{ color: 'var(--text-secondary)' }}>Commit Scan Depth</span>
                      <span className="font-mono font-semibold text-violet-400">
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
                    <div className="grid grid-cols-5 gap-1 pt-0.5">
                      {[30, 100, 150, 200, 300].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setCommitDepth(preset)}
                          className={`py-1 rounded-md text-[11px] font-mono border transition-colors cursor-pointer ${
                            commitDepth === preset
                              ? 'bg-violet-600 text-white border-violet-500'
                              : 'opacity-75 hover:opacity-100'
                          }`}
                          style={
                            commitDepth === preset
                              ? undefined
                              : {
                                  backgroundColor: 'var(--bg-slate)',
                                  borderColor: 'var(--border-subtle)',
                                }
                          }
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Optional GitHub PAT */}
                  <div className="space-y-1">
                    <label
                      htmlFor="gh-pat-input"
                      className="block text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Optional GitHub PAT{' '}
                      <span style={{ color: 'var(--text-muted)' }}>(memory only, 5,000 req/hr)</span>
                    </label>
                    <input
                      id="gh-pat-input"
                      type="password"
                      value={githubPat}
                      onChange={(e) => setGithubPat(e.target.value)}
                      placeholder="ghp_..."
                      className="w-full h-8 rounded-lg border px-2.5 text-xs font-mono bg-transparent"
                      style={{
                        backgroundColor: 'var(--bg-slate)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    />
                  </div>
                </form>
              </div>
            )}
          </div>

          {/* Compact Search Box with Quick-Jump Results */}
          <div className="relative flex-1 min-w-[120px] max-w-sm hidden md:block">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search symbols, files, authors…"
              aria-label="Search graveyard tombstones"
              className="w-full h-9 rounded-lg border pl-8 pr-8 text-xs"
              style={{
                backgroundColor: 'var(--bg-slate)',
                borderColor: 'var(--border-subtle)',
              }}
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 opacity-60 hover:opacity-100 cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <kbd
                className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded text-[10px] font-mono border"
                style={{
                  color: 'var(--text-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                /
              </kbd>
            )}

            {/* Quick-Jump Dropdown */}
            {searchQuery.trim().length > 0 && (
              <div
                className="absolute left-0 right-0 top-11 z-50 rounded-xl border shadow-2xl overflow-hidden max-h-64 overflow-y-auto"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-stone)',
                }}
              >
                {searchResults.length === 0 ? (
                  <div className="px-3 py-2.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    No buried symbols match “{searchQuery}”.
                  </div>
                ) : (
                  searchResults.slice(0, 8).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleJumpToTombstone(t)}
                      className="w-full text-left px-3 py-2 border-b last:border-b-0 hover:bg-white/[0.04] flex items-center justify-between gap-2 cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-semibold text-violet-400 truncate">
                          {t.symbolName}
                        </div>
                        <div
                          className="font-mono text-[10px] truncate"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {t.filePath}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-rose-400 shrink-0">
                        -{t.linesDeleted}
                      </span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Filter Dropdown + Unified Studio Controls Dropdown */}
        <div className="flex items-center gap-2 shrink-0">
          {/* Monument Filter Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleDropdown('filter')}
              aria-expanded={openDropdown === 'filter'}
              aria-haspopup="true"
              className="h-9 inline-flex items-center gap-2 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  openDropdown === 'filter' ? 'var(--bg-elevated)' : 'var(--bg-slate)',
                borderColor:
                  monumentFilter !== 'all' || openDropdown === 'filter'
                    ? 'var(--accent-violet)'
                    : 'var(--border-subtle)',
              }}
            >
              {monumentFilter !== 'all' && (
                <span className="w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0" />
              )}
              <span className="hidden sm:inline">{activeFilterLabel}</span>
              <span className="sm:hidden">Filter</span>
              <ChevronDown
                className={`w-3.5 h-3.5 opacity-60 transition-transform ${
                  openDropdown === 'filter' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openDropdown === 'filter' && (
              <div
                className="absolute right-0 top-11 z-50 w-44 rounded-xl border p-1 shadow-2xl space-y-0.5"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-stone)',
                }}
              >
                {FILTER_OPTIONS.map((opt) => {
                  const active = monumentFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setMonumentFilter(opt.id);
                        setOpenDropdown('none');
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 text-xs font-medium hover:bg-white/[0.04] transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                      }}
                    >
                      <span>{opt.label}</span>
                      {active && <Check className="w-3.5 h-3.5 text-violet-400 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Unified Controls Dropdown (Kiro MCP, Daylight, Audio, Sidebar) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => toggleDropdown('controls')}
              aria-expanded={openDropdown === 'controls'}
              aria-haspopup="true"
              aria-label="Studio controls and Kiro MCP menu"
              className="h-9 inline-flex items-center gap-2 px-3 rounded-lg border text-xs font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  openDropdown === 'controls' ? 'var(--bg-elevated)' : 'var(--bg-slate)',
                borderColor:
                  openDropdown === 'controls' ? 'var(--accent-violet)' : 'var(--border-subtle)',
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Menu</span>
              {(daylight || soundEnabled) && (
                <span className="w-1.5 h-1.5 rounded-full bg-teal-400 shrink-0" />
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 opacity-60 transition-transform ${
                  openDropdown === 'controls' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {openDropdown === 'controls' && (
              <div
                className="absolute right-0 top-11 z-50 w-52 rounded-xl border p-1.5 shadow-2xl space-y-0.5"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'var(--border-stone)',
                }}
              >
                {/* Kiro MCP Modal Trigger */}
                <button
                  type="button"
                  onClick={() => {
                    setOpenDropdown('none');
                    setMcpModalOpen(true);
                  }}
                  className="w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 hover:bg-white/[0.04] transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium text-teal-400">Kiro MCP Server</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded border text-teal-400 border-teal-500/30">
                    Setup
                  </span>
                </button>

                <div className="my-1 border-t" style={{ borderColor: 'var(--border-subtle)' }} />

                {/* Daylight / Reduced Motion Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={daylight}
                  onClick={() => setDaylight((d) => !d)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 hover:bg-white/[0.04] transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium">Daylight Mode</span>
                  <span
                    className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                      daylight ? 'bg-violet-600 justify-end' : 'bg-white/15 justify-start'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full bg-white shadow" />
                  </span>
                </button>

                {/* Ambient Soundscape Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={soundEnabled}
                  onClick={handleToggleSound}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 hover:bg-white/[0.04] transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium">Soundscape</span>
                  <span
                    className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                      soundEnabled ? 'bg-teal-600 justify-end' : 'bg-white/15 justify-start'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full bg-white shadow" />
                  </span>
                </button>

                {/* Sidebar Toggle */}
                <button
                  type="button"
                  role="switch"
                  aria-checked={!sidebarCollapsed}
                  onClick={() => setSidebarCollapsed((c) => !c)}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 hover:bg-white/[0.04] transition-colors cursor-pointer"
                >
                  <span className="text-xs font-medium">Side Nav</span>
                  <span
                    className={`w-7 h-4 rounded-full p-0.5 transition-colors flex items-center ${
                      !sidebarCollapsed ? 'bg-violet-600 justify-end' : 'bg-white/15 justify-start'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full bg-white shadow" />
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Live Mining Progress / Error Banner */}
      {(miningState.loading || miningState.error) && (
        <div
          className="relative z-20 px-4 py-2 border-b text-xs flex items-center justify-between gap-3"
          style={{
            backgroundColor: miningState.error
              ? 'rgba(244, 63, 94, 0.12)'
              : 'rgba(139, 92, 246, 0.12)',
            borderColor: miningState.error
              ? 'rgba(244, 63, 94, 0.35)'
              : 'rgba(139, 92, 246, 0.3)',
          }}
        >
          {miningState.loading ? (
            <div className="flex items-center gap-3 flex-1">
              <Loader2 className="w-4 h-4 animate-spin text-violet-400 shrink-0" />
              <span className="font-mono">{miningState.status}</span>
              <div className="flex-1 max-w-xs h-1.5 rounded-full overflow-hidden bg-black/40">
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

      {/* Main Split Workspace: Analytics Sidebar + Interactive Graveyard Canvas (only when a real repo is loaded) */}
      {snapshot && layout ? (
        <>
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
                cinematic={cinematic}
                storyFocusIds={storyFocusIds}
                onSelectTombstone={(t) => {
                  setSelectedTombstone(t);
                  soundscapeRef.current?.playDeathKnell();
                }}
              />
            </div>

            {/* Right Slide-Over Autopsy & Resurrection Drawer */}
            <AutopsyDrawer
              tombstone={selectedTombstone}
              repoFullName={snapshot.repoFullName}
              daylight={daylight}
              onClose={() => setSelectedTombstone(null)}
              onResurrectionComplete={() => soundscapeRef.current?.playResurrectionChime()}
            />
          </main>

          {/* Bottom Timeline Scrubber ("Rewind the Century") */}
          <TimelineScrubber
            tombstones={snapshot.tombstones}
            minMs={minMs}
            maxMs={maxMs}
            cutoffMs={timelineCutoffMs}
            isPlaying={isTimelinePlaying}
            playbackSpeed={playbackSpeed}
            chapterIndex={chapterIndex}
            totalChapters={buildChapters().length}
            visibleCount={visibleIds.size}
            onChangeCutoff={(ms) => {
              setIsTimelinePlaying(false);
              setCinematic(false);
              setChapterIndex(null);
              setStoryFocusIds(null);
              setTimelineCutoffMs(ms);
            }}
            onTogglePlay={handleTogglePlay}
            onPrevChapter={handlePrevChapter}
            onNextChapter={handleNextChapter}
            onToggleSpeed={() => setPlaybackSpeed((s) => (s === 1 ? 2 : 1))}
            onReset={() => {
              setIsTimelinePlaying(false);
              setCinematic(false);
              setChapterIndex(null);
              setStoryFocusIds(null);
              setTimelineCutoffMs(maxMs);
            }}
          />
        </>
      ) : (
        <main className="flex-1 flex items-center justify-center p-6 relative overflow-y-auto select-text">
          <div
            className="w-full max-w-xl rounded-2xl border p-6 sm:p-8 shadow-2xl space-y-5"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-stone)',
            }}
          >
            {miningState.loading ? (
              <div className="text-center py-6 space-y-4">
                <div className="mx-auto w-12 h-12 rounded-2xl border border-amber-400/40 bg-amber-500/10 flex items-center justify-center">
                  <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
                </div>
                <div className="space-y-1">
                  <h2 className="font-gothic text-2xl font-bold">Exhuming Repository History</h2>
                  <p className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>
                    {miningState.status || `Scanning ${repoInput}…`}
                  </p>
                </div>
                <div className="max-w-sm mx-auto h-2 rounded-full overflow-hidden bg-black/40">
                  <div
                    className="h-full bg-amber-400 transition-all duration-300"
                    style={{ width: `${Math.max(8, miningState.percent)}%` }}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-amber-400">
                    <Skull className="w-3.5 h-3.5" />
                    <span>
                      {miningState.error?.includes('No substantial code deletions')
                        ? 'Untouched Crypt Ground'
                        : 'Bind a Repository'}
                    </span>
                  </div>
                  <h2 className="font-gothic text-2xl sm:text-3xl font-bold">
                    {miningState.error?.includes('No substantial code deletions')
                      ? `No Buried Functions Found in ${repoInput || 'Recent Commits'}`
                      : 'Summon Your GitHub Repository'}
                  </h2>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {miningState.error?.includes('No substantial code deletions')
                      ? `The last ${commitDepth} commits of ${repoInput} contain no deleted functions or classes yet. Increase commit scan depth with a GitHub token below, or connect another repository.`
                      : 'No pre-made template data is loaded. Enter any GitHub repository below to mine its real deleted functions into the graveyard.'}
                  </p>
                </div>

                <form onSubmit={handleMineGitHub} className="space-y-4">
                  <div
                    className="flex items-center gap-2.5 px-3.5 h-11 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--bg-slate)',
                      borderColor: 'var(--border-stone)',
                    }}
                  >
                    <Github className="w-4 h-4 text-amber-400 shrink-0" />
                    <input
                      type="text"
                      value={repoInput}
                      onChange={(e) => setRepoInput(e.target.value)}
                      placeholder="owner/repo or https://github.com/owner/repo"
                      className="w-full bg-transparent text-sm font-mono focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="grid grid-cols-3 gap-1.5">
                      {[30, 100, 200].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setCommitDepth(preset)}
                          className={`h-9 rounded-xl border text-xs font-mono transition-colors cursor-pointer ${
                            commitDepth === preset
                              ? 'border-amber-400/60 bg-amber-500/15 text-amber-300 font-semibold'
                              : 'opacity-75 hover:opacity-100'
                          }`}
                          style={
                            commitDepth === preset
                              ? undefined
                              : {
                                  backgroundColor: 'var(--bg-slate)',
                                  borderColor: 'var(--border-subtle)',
                                }
                          }
                        >
                          {preset}c
                        </button>
                      ))}
                    </div>

                    <div
                      className="flex items-center gap-2 px-3 h-9 rounded-xl border"
                      style={{
                        backgroundColor: 'var(--bg-slate)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <KeyRound className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                      <input
                        type="password"
                        value={githubPat}
                        onChange={(e) => setGithubPat(e.target.value)}
                        placeholder="Optional PAT (ghp_...)"
                        className="w-full bg-transparent text-xs font-mono focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <Link
                      href="/dashboard"
                      className="inline-flex items-center gap-1.5 text-xs font-mono hover:text-amber-400 transition-colors"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Terminal className="w-3.5 h-3.5 text-teal-400" />
                      <span>Configure Kiro MCP on /dashboard</span>
                    </Link>

                    <button
                      type="submit"
                      disabled={!repoInput.trim()}
                      className="h-10 inline-flex items-center gap-2 px-5 rounded-xl text-sm font-semibold text-black bg-amber-400 hover:bg-amber-300 disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <span>Exhume Repository</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </form>
              </>
            )}
          </div>
        </main>
      )}

      {/* Kiro MCP Integration Guide Modal */}
      <McpGuideModal
        open={mcpModalOpen}
        repoFullName={snapshot?.repoFullName ?? (repoInput.trim() || 'your-org/your-repo')}
        onClose={() => setMcpModalOpen(false)}
      />
    </div>
  );
}
