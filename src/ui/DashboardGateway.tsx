'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  FolderGit2,
  Github,
  KeyRound,
  Radio,
  Skull,
  Terminal,
} from 'lucide-react';
import { parseGitHubRepoInput } from '@/core/gitMiner';
import { NecromancerLogo } from './NecromancerLogo';

type GatewayMode = 'github' | 'mcp';
type McpTransport = 'stdio' | 'http';

export function DashboardGateway() {
  const router = useRouter();
  const prefersReduced = Boolean(useReducedMotion());

  const [daylight, setDaylight] = useState(false);
  const [mode, setMode] = useState<GatewayMode>('github');

  // GitHub Connection State
  const [repoInput, setRepoInput] = useState('');
  const [patInput, setPatInput] = useState('');
  const [commitDepth, setCommitDepth] = useState<number>(60);
  const [inputError, setInputError] = useState<string | null>(null);

  // MCP Configuration State
  const [transport, setTransport] = useState<McpTransport>('stdio');
  const [localRepoPath, setLocalRepoPath] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [mcpEndpointUrl, setMcpEndpointUrl] = useState('http://localhost:3333/mcp');
  const [pingStatus, setPingStatus] = useState<'idle' | 'checking' | 'online' | 'offline'>('idle');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const currentTheme = document.documentElement.getAttribute('data-theme');
    if (currentTheme === 'daylight') {
      setDaylight(true);
    } else if (
      !currentTheme &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDaylight(true);
    }
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', daylight ? 'daylight' : 'crypt');
  }, [daylight]);

  const parsedPreview = repoInput.trim() ? parseGitHubRepoInput(repoInput) : null;

  const handleLaunchStudioWithRepo = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseGitHubRepoInput(repoInput);
    if (!parsed) {
      setInputError(
        'Enter a valid GitHub repository slug like "owner/repo" or https://github.com/owner/repo',
      );
      return;
    }
    setInputError(null);

    if (typeof window !== 'undefined') {
      if (patInput.trim()) {
        window.sessionStorage.setItem('necromancer_pending_pat', patInput.trim());
      } else {
        window.sessionStorage.removeItem('necromancer_pending_pat');
      }
    }

    router.push(
      `/studio?repo=${encodeURIComponent(`${parsed.owner}/${parsed.repo}`)}&depth=${commitDepth}`,
    );
  };

  const mcpStdioJson = JSON.stringify(
    {
      mcpServers: {
        'git-necromancer': {
          command: 'npx',
          args: ['tsx', 'mcp-server/index.ts'],
          env: {
            GIT_NECROMANCER_REPO_PATH: localRepoPath.trim() || '${workspaceFolder}',
          },
          autoApprove: ['list_tombstones', 'inspect_corpse', 'resurrect_symbol'],
        },
      },
    },
    null,
    2,
  );

  const mcpHttpJson = JSON.stringify(
    {
      mcpServers: {
        'git-necromancer-http': {
          url: mcpEndpointUrl.trim() || 'http://localhost:3333/mcp',
          autoApprove: ['list_tombstones', 'inspect_corpse', 'resurrect_symbol'],
        },
      },
    },
    null,
    2,
  );

  const copyText = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleTestMcpHttp = async () => {
    setPingStatus('checking');
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 2500);
      const res = await fetch(mcpEndpointUrl.trim() || 'http://localhost:3333/mcp', {
        method: 'GET',
        signal: controller.signal,
      });
      window.clearTimeout(timer);
      setPingStatus(res.status < 500 ? 'online' : 'offline');
    } catch {
      setPingStatus('offline');
    }
  };

  return (
    <div
      className="theme-fade min-h-dvh w-full p-[10px] flex items-stretch justify-center"
      style={{
        backgroundColor: 'var(--bg-crypt)',
        color: 'var(--text-primary)',
      }}
    >
      <main
        className="relative w-full min-h-[calc(100dvh-20px)] rounded-[20px] border overflow-hidden flex flex-col justify-between px-6 py-5 sm:px-10 sm:py-7 lg:px-14 lg:py-8 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: daylight ? 'var(--border-stone)' : 'rgba(245, 158, 11, 0.22)',
        }}
      >
        {/* Haunted Crypt Portal Backdrop */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {/* Corner Cobwebs */}
          <svg
            viewBox="0 0 120 120"
            className="absolute top-0 left-0 w-28 h-28 text-amber-300 opacity-25"
          >
            <g stroke="currentColor" strokeWidth="0.9" fill="none">
              <line x1="0" y1="0" x2="116" y2="14" />
              <line x1="0" y1="0" x2="102" y2="48" />
              <line x1="0" y1="0" x2="78" y2="82" />
              <line x1="0" y1="0" x2="44" y2="106" />
              <line x1="0" y1="0" x2="12" y2="116" />
              <path d="M28 4 Q26 14 24 12 Q20 20 18 20 Q12 25 10 26 Q5 28 3 28" />
              <path d="M56 7 Q50 24 48 23 Q40 36 37 38 Q24 48 21 51 Q10 55 6 56" />
              <path d="M86 10 Q78 36 74 35 Q62 56 58 59 Q38 74 33 78 Q16 84 9 86" />
            </g>
          </svg>
          <svg
            viewBox="0 0 120 120"
            className="absolute top-0 right-0 w-28 h-28 text-violet-300 opacity-25 -scale-x-100"
          >
            <g stroke="currentColor" strokeWidth="0.9" fill="none">
              <line x1="0" y1="0" x2="116" y2="14" />
              <line x1="0" y1="0" x2="102" y2="48" />
              <line x1="0" y1="0" x2="78" y2="82" />
              <line x1="0" y1="0" x2="44" y2="106" />
              <line x1="0" y1="0" x2="12" y2="116" />
              <path d="M28 4 Q26 14 24 12 Q20 20 18 20 Q12 25 10 26 Q5 28 3 28" />
              <path d="M56 7 Q50 24 48 23 Q40 36 37 38 Q24 48 21 51 Q10 55 6 56" />
              <path d="M86 10 Q78 36 74 35 Q62 56 58 59 Q38 74 33 78 Q16 84 9 86" />
            </g>
          </svg>

          {/* Ambient Halloween Glows */}
          <div
            className="absolute -top-24 left-1/2 -translate-x-1/2 w-[720px] h-[340px] rounded-full blur-3xl"
            style={{
              opacity: daylight ? 0.35 : 0.3,
              background:
                mode === 'github'
                  ? 'radial-gradient(circle, rgba(245,158,11,0.38) 0%, rgba(139,92,246,0.2) 52%, transparent 78%)'
                  : 'radial-gradient(circle, rgba(45,212,191,0.36) 0%, rgba(139,92,246,0.22) 52%, transparent 78%)',
            }}
          />

          {/* Subtle Giant Watermark */}
          <div className="select-none absolute inset-x-0 bottom-8 flex justify-center overflow-hidden">
            <span
              className="font-gothic font-extrabold uppercase whitespace-nowrap leading-none text-[11vw]"
              style={{
                color: daylight ? 'rgba(17, 13, 27, 0.035)' : 'rgba(251, 191, 36, 0.035)',
                WebkitTextStroke: daylight
                  ? '1px rgba(17, 13, 27, 0.055)'
                  : '1px rgba(255, 237, 213, 0.06)',
              }}
            >
              Crypt Gateway
            </span>
          </div>
        </div>

        {/* Top Bar */}
        <header className="relative z-20 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="h-9 inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-medium hover:border-amber-400/50 transition-colors"
              style={{
                backgroundColor: 'var(--bg-slate)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Landing</span>
            </Link>

            <div className="flex items-center gap-2.5">
              <NecromancerLogo size={32} />
              <span className="font-gothic text-sm sm:text-base font-bold tracking-[0.06em]">
                GitNecromancer · Portal
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDaylight((d) => !d)}
              aria-pressed={daylight}
              className="h-9 px-3.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-slate)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {daylight ? 'Crypt Mode' : 'Daylight'}
            </button>
          </div>
        </header>

        {/* Center Connection Portal */}
        <div className="relative z-20 my-auto py-8 w-full max-w-3xl mx-auto">
          <div className="text-center mb-7">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.22em] text-amber-400 mb-2">
              <Skull className="w-3.5 h-3.5" />
              <span>Summoning Chamber</span>
            </span>
            <h1 className="font-gothic text-3xl sm:text-4xl lg:text-[44px] font-bold leading-tight">
              Bind Your Repository Before Entering the Studio
            </h1>
            <p
              className="mt-2.5 text-sm sm:text-base max-w-xl mx-auto"
              style={{ color: 'var(--text-secondary)' }}
            >
              Drop a GitHub repository link to mine deleted symbols into the 2D graveyard, or wire
              up the local Kiro MCP server for your IDE workspace.
            </p>
          </div>

          {/* Mode Switcher Tabs (GitHub Repo vs Kiro MCP) */}
          <div
            className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl border max-w-md mx-auto mb-6"
            style={{
              backgroundColor: 'var(--bg-slate)',
              borderColor: 'var(--border-stone)',
            }}
          >
            {[
              { id: 'github' as const, label: 'Connect GitHub Repo', icon: Github },
              { id: 'mcp' as const, label: 'Connect Kiro MCP', icon: Terminal },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
                  className="relative h-10 rounded-xl text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-2 cursor-pointer overflow-hidden"
                >
                  {active && (
                    <motion.span
                      layoutId="gatewayModePill"
                      transition={{ type: 'spring', stiffness: 340, damping: 28 }}
                      className="absolute inset-0 rounded-xl border border-amber-400/50 bg-amber-500/15"
                      aria-hidden="true"
                    />
                  )}
                  <Icon
                    className={`relative z-10 w-4 h-4 ${
                      active ? 'text-amber-400' : 'opacity-70'
                    }`}
                  />
                  <span className={`relative z-10 ${active ? 'font-semibold' : 'opacity-80'}`}>
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Portal Card */}
          <AnimatePresence mode="wait">
            {mode === 'github' ? (
              <motion.form
                key="github-portal"
                initial={prefersReduced ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -12 }}
                transition={{ duration: 0.25 }}
                onSubmit={handleLaunchStudioWithRepo}
                className="rounded-2xl border p-6 sm:p-8 shadow-2xl space-y-5 backdrop-blur-md"
                style={{
                  backgroundColor: daylight
                    ? 'rgba(255, 255, 255, 0.94)'
                    : 'rgba(16, 14, 24, 0.92)',
                  borderColor: daylight ? 'var(--border-stone)' : 'rgba(245, 158, 11, 0.3)',
                }}
              >
                {/* Repository URL / Slug Input */}
                <div className="space-y-2">
                  <label
                    htmlFor="gateway-repo-input"
                    className="flex items-center justify-between text-xs font-mono"
                  >
                    <span className="font-semibold">GitHub Repository Link or Slug</span>
                    {parsedPreview && (
                      <span className="text-teal-400">
                        ✓ {parsedPreview.owner}/{parsedPreview.repo}
                      </span>
                    )}
                  </label>
                  <div
                    className="flex items-center gap-3 px-3.5 h-12 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--bg-slate)',
                      borderColor: inputError ? 'var(--accent-crimson)' : 'var(--border-stone)',
                    }}
                  >
                    <Github className="w-4 h-4 text-amber-400 shrink-0" />
                    <input
                      id="gateway-repo-input"
                      type="text"
                      autoFocus
                      value={repoInput}
                      onChange={(e) => {
                        setRepoInput(e.target.value);
                        if (inputError) setInputError(null);
                      }}
                      placeholder="owner/repo or https://github.com/owner/repo"
                      className="w-full bg-transparent text-sm font-mono focus:outline-none"
                    />
                  </div>
                  {inputError && (
                    <p className="text-xs text-rose-400 font-medium">{inputError}</p>
                  )}
                </div>

                {/* Commit Depth & Optional Token Row */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <span className="block text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>
                      Commit History Depth
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { depth: 30, tag: '30 · Fast' },
                        { depth: 100, tag: '100 · Deep' },
                        { depth: 200, tag: '200 · Full' },
                      ].map((opt) => (
                        <button
                          key={opt.depth}
                          type="button"
                          onClick={() => setCommitDepth(opt.depth)}
                          className={`h-10 rounded-xl border text-xs font-mono transition-colors cursor-pointer ${
                            commitDepth === opt.depth
                              ? 'border-amber-400/60 bg-amber-500/15 text-amber-300 font-semibold'
                              : 'opacity-75 hover:opacity-100'
                          }`}
                          style={
                            commitDepth === opt.depth
                              ? undefined
                              : {
                                  backgroundColor: 'var(--bg-slate)',
                                  borderColor: 'var(--border-subtle)',
                                }
                          }
                        >
                          {opt.tag}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="gateway-pat-input"
                      className="flex items-center justify-between text-xs font-mono"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <span>Optional GitHub Token</span>
                      <span style={{ color: 'var(--text-muted)' }}>Session only</span>
                    </label>
                    <div
                      className="flex items-center gap-2.5 px-3 h-10 rounded-xl border"
                      style={{
                        backgroundColor: 'var(--bg-slate)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <KeyRound className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                      <input
                        id="gateway-pat-input"
                        type="password"
                        value={patInput}
                        onChange={(e) => setPatInput(e.target.value)}
                        placeholder="ghp_... (only needed for private repos)"
                        className="w-full bg-transparent text-xs font-mono focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                  <span className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
                    Mines real commit diffs &amp; builds 2D monuments
                  </span>

                  <motion.button
                    type="submit"
                    whileHover={prefersReduced ? undefined : { scale: 1.02 }}
                    whileTap={prefersReduced ? undefined : { scale: 0.98 }}
                    className="h-11 inline-flex items-center justify-center gap-2 px-6 rounded-xl text-sm font-semibold text-black bg-amber-400 hover:bg-amber-300 transition-colors cursor-pointer shadow-lg"
                  >
                    <span>Exhume &amp; Launch Studio</span>
                    <ArrowRight className="w-4 h-4" />
                  </motion.button>
                </div>
              </motion.form>
            ) : (
              <motion.div
                key="mcp-portal"
                initial={prefersReduced ? false : { opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReduced ? undefined : { opacity: 0, y: -12 }}
                transition={{ duration: 0.25 }}
                className="rounded-2xl border p-6 sm:p-8 shadow-2xl space-y-5 backdrop-blur-md"
                style={{
                  backgroundColor: daylight
                    ? 'rgba(255, 255, 255, 0.94)'
                    : 'rgba(16, 14, 24, 0.92)',
                  borderColor: daylight ? 'var(--border-stone)' : 'rgba(45, 212, 191, 0.32)',
                }}
              >
                {/* Transport Selector */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    {[
                      { id: 'stdio' as const, label: 'Kiro IDE (stdio)' },
                      { id: 'http' as const, label: 'Streamable HTTP (/mcp)' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTransport(t.id)}
                        className={`px-3.5 py-1.5 rounded-xl border text-xs font-mono transition-colors cursor-pointer ${
                          transport === t.id
                            ? 'border-teal-400/60 bg-teal-500/15 text-teal-300 font-semibold'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                        style={
                          transport === t.id
                            ? undefined
                            : {
                                backgroundColor: 'var(--bg-slate)',
                                borderColor: 'var(--border-subtle)',
                              }
                        }
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                    {['list_tombstones', 'inspect_corpse', 'resurrect_symbol'].map((tool) => (
                      <span
                        key={tool}
                        className="px-2 py-0.5 rounded-md border border-violet-400/30 bg-violet-500/10 text-violet-300"
                      >
                        {tool}
                      </span>
                    ))}
                  </div>
                </div>

                {transport === 'stdio' ? (
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="local-repo-path"
                        className="block text-xs font-mono"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Optional Local Git Repository Path (binds MCP directly to your local repo)
                      </label>
                      <div
                        className="flex items-center gap-2.5 px-3 h-10 rounded-xl border"
                        style={{
                          backgroundColor: 'var(--bg-slate)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <FolderGit2 className="w-4 h-4 text-teal-400 shrink-0" />
                        <input
                          id="local-repo-path"
                          type="text"
                          value={localRepoPath}
                          onChange={(e) => setLocalRepoPath(e.target.value)}
                          placeholder="e.g. C:/Projects/my-app (leave blank for current workspace)"
                          className="w-full bg-transparent text-xs font-mono focus:outline-none"
                        />
                      </div>
                    </div>

                    <div
                      className="rounded-xl border overflow-hidden"
                      style={{
                        backgroundColor: 'var(--code-bg)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div
                        className="px-3.5 py-2 border-b flex items-center justify-between text-xs font-mono"
                        style={{
                          backgroundColor: 'var(--bg-slate)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <span>.kiro/settings/mcp.json</span>
                        <button
                          type="button"
                          onClick={() => copyText('stdio-json', mcpStdioJson)}
                          className="inline-flex items-center gap-1.5 text-teal-400 hover:underline cursor-pointer"
                        >
                          {copiedId === 'stdio-json' ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy JSON</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">
                        {mcpStdioJson}
                      </pre>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <div
                        className="flex items-center gap-2.5 px-3 h-10 rounded-xl border flex-1"
                        style={{
                          backgroundColor: 'var(--bg-slate)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <Radio className="w-4 h-4 text-teal-400 shrink-0" />
                        <input
                          type="text"
                          value={mcpEndpointUrl}
                          onChange={(e) => {
                            setMcpEndpointUrl(e.target.value);
                            setPingStatus('idle');
                          }}
                          aria-label="MCP Streamable HTTP Endpoint"
                          className="w-full bg-transparent text-xs font-mono focus:outline-none"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={handleTestMcpHttp}
                        className="h-10 px-4 rounded-xl border border-teal-400/50 bg-teal-500/15 text-teal-300 text-xs font-mono font-semibold cursor-pointer shrink-0"
                      >
                        {pingStatus === 'checking' ? 'Checking…' : 'Ping Server'}
                      </button>
                    </div>

                    {pingStatus === 'online' && (
                      <p className="text-xs font-mono text-teal-400">
                        ✓ Streamable HTTP MCP server responded at {mcpEndpointUrl}.
                      </p>
                    )}
                    {pingStatus === 'offline' && (
                      <p className="text-xs font-mono text-amber-400">
                        Server not detected yet—start it locally with{' '}
                        <code className="px-1.5 py-0.5 rounded bg-black/30">npm run mcp:http</code>.
                      </p>
                    )}

                    <div
                      className="rounded-xl border overflow-hidden"
                      style={{
                        backgroundColor: 'var(--code-bg)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div
                        className="px-3.5 py-2 border-b flex items-center justify-between text-xs font-mono"
                        style={{
                          backgroundColor: 'var(--bg-slate)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <span>Remote HTTP MCP Client Config</span>
                        <button
                          type="button"
                          onClick={() => copyText('http-json', mcpHttpJson)}
                          className="inline-flex items-center gap-1.5 text-teal-400 hover:underline cursor-pointer"
                        >
                          {copiedId === 'http-json' ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy JSON</span>
                            </>
                          )}
                        </button>
                      </div>
                      <pre className="p-3.5 text-xs font-mono overflow-x-auto leading-relaxed">
                        {mcpHttpJson}
                      </pre>
                    </div>
                  </div>
                )}

                <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => copyText('cli-cmd', 'npx tsx mcp-server/index.ts')}
                    className="h-10 inline-flex items-center gap-2 px-3.5 rounded-xl border text-xs font-mono cursor-pointer"
                    style={{
                      backgroundColor: 'var(--bg-slate)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <Terminal className="w-3.5 h-3.5 text-teal-400" />
                    <span>npx tsx mcp-server/index.ts</span>
                    {copiedId === 'cli-cmd' ? (
                      <Check className="w-3.5 h-3.5 text-teal-400" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 opacity-65" />
                    )}
                  </button>

                  <Link
                    href="/studio"
                    className="h-10 inline-flex items-center gap-2 px-5 rounded-xl text-xs sm:text-sm font-semibold text-black bg-amber-400 hover:bg-amber-300 transition-colors"
                  >
                    <span>Continue to Visual Studio</span>
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Bottom Footer */}
        <footer
          className="relative z-20 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-mono"
          style={{ color: 'var(--text-muted)' }}
        >
          <span>Step 1 of 2 · Repository &amp; MCP Gateway</span>
          <span>Connect a GitHub repo or local MCP workspace to enter Studio</span>
        </footer>
      </main>
    </div>
  );
}
