'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  GitCommitHorizontal,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import { classifyMonumentKind, computeWeathering } from '@/core/graveyardLayout';
import { resurrectTombstone } from '@/core/resurrectionEngine';
import type { ResurrectionOutput, Tombstone } from '@/core/types';
import { HighlightedCodeLine } from './CodeHighlighter';
import { NecromancerLogo } from './NecromancerLogo';

interface AutopsyDrawerProps {
  tombstone: Tombstone | null;
  repoFullName: string;
  daylight: boolean;
  onClose: () => void;
}

export function AutopsyDrawer({
  tombstone,
  repoFullName,
  daylight,
  onClose,
}: AutopsyDrawerProps) {
  const [activeTab, setActiveTab] = useState<'autopsy' | 'resurrect'>('autopsy');
  const [diffMode, setDiffMode] = useState<'side-by-side' | 'comparison' | 'patch'>('side-by-side');
  const [ritualStage, setRitualStage] = useState<'idle' | 'summoning' | 'complete'>('idle');
  const [resurrection, setResurrection] = useState<ResurrectionOutput | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Reset state whenever a different tombstone is selected
  useEffect(() => {
    setActiveTab('autopsy');
    setRitualStage('idle');
    setResurrection(null);
    setCopiedKey(null);
  }, [tombstone?.id]);

  // Close drawer on Escape
  useEffect(() => {
    if (!tombstone) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tombstone, onClose]);

  const monumentKind = useMemo(
    () => (tombstone ? classifyMonumentKind(tombstone) : 'tombstone'),
    [tombstone],
  );

  const weatheringPct = useMemo(() => {
    if (!tombstone) return 0;
    return Math.round(computeWeathering(tombstone.deletedAt, new Date()) * 100);
  }, [tombstone]);

  if (!tombstone) return null;

  const invokeResurrection = () => {
    setActiveTab('resurrect');
    if (resurrection) return;
    setRitualStage('summoning');
    const delay = daylight ? 60 : 620;
    window.setTimeout(() => {
      const output = resurrectTombstone(tombstone);
      setResurrection(output);
      setRitualStage('complete');
    }, delay);
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleDownloadPatch = () => {
    if (!resurrection?.applicablePatch) return;
    const blob = new Blob([resurrection.applicablePatch], { type: 'text/x-diff;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resurrect-${tombstone.symbolName}.patch`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const kiroPrompt = `Use git-necromancer MCP to inspect_corpse(commit: "${tombstone.commitSha.slice(0, 8)}", symbol: "${tombstone.symbolName}", cryptId: "${repoFullName}") and resurrect_symbol("${tombstone.symbolName}") adapted to HEAD types.`;

  const codeLines = tombstone.code.replace(/\r\n/g, '\n').split('\n');

  return (
    <aside
      aria-label="Tombstone Autopsy and Resurrection Console"
      className="fixed inset-y-0 right-0 z-40 w-full max-w-3xl border-l shadow-2xl flex flex-col select-text"
      style={{
        backgroundColor: 'var(--bg-panel)',
        borderColor: 'var(--border-stone)',
      }}
    >
      {/* Carved Epitaph Header */}
      <div
        className="px-6 py-4 border-b flex items-start justify-between gap-4"
        style={{
          backgroundColor: 'var(--bg-slate)',
          borderColor: 'var(--border-stone)',
        }}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <span
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wider"
              style={{
                backgroundColor:
                  monumentKind === 'mausoleum'
                    ? 'rgba(244, 63, 94, 0.16)'
                    : monumentKind === 'obelisk'
                      ? 'rgba(139, 92, 246, 0.18)'
                      : 'rgba(148, 163, 184, 0.14)',
                color:
                  monumentKind === 'mausoleum'
                    ? 'var(--accent-crimson)'
                    : monumentKind === 'obelisk'
                      ? 'var(--accent-violet)'
                      : 'var(--text-secondary)',
              }}
            >
              {monumentKind} • {tombstone.symbolKind}
            </span>

            {tombstone.referencedRecently && (
              <span
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium"
                style={{
                  backgroundColor: 'rgba(139, 92, 246, 0.16)',
                  color: 'var(--accent-violet)',
                }}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-violet-400" />
                Referenced Recently
              </span>
            )}

            <span className="font-mono text-xs px-2 py-0.5 rounded bg-rose-500/15 text-rose-400">
              -{tombstone.linesDeleted} LOC
            </span>
            <span className="font-mono text-xs opacity-75">
              Complexity {tombstone.complexityScore} • Weathering {weatheringPct}%
            </span>
          </div>

          <h2 className="font-gothic text-xl sm:text-2xl font-bold tracking-wide truncate">
            {tombstone.symbolName}
          </h2>
          <p className="font-mono text-xs mt-0.5 truncate" style={{ color: 'var(--text-secondary)' }}>
            {tombstone.filePath}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close autopsy drawer"
          className="p-2 rounded-lg border hover:bg-violet-500/20 transition-colors cursor-pointer shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Epitaph Metadata Strip + Cause of Death */}
      <div
        className="px-6 py-3.5 border-b space-y-2.5"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="rounded-xl border px-3.5 py-2.5"
          style={{
            backgroundColor: daylight ? 'rgba(190,18,60,0.06)' : 'rgba(244, 63, 94, 0.08)',
            borderColor: daylight ? 'rgba(190,18,60,0.28)' : 'rgba(244, 63, 94, 0.26)',
          }}
        >
          <div className="text-[10px] font-semibold uppercase tracking-widest mb-1 text-rose-400">
            Cause of Death (Commit Epitaph)
          </div>
          <p className="text-sm font-medium leading-snug">“{tombstone.causeOfDeath}”</p>
          {tombstone.referencedIssue && (
            <p className="text-xs mt-1.5 flex items-center gap-2 text-violet-400">
              <span className="w-1.5 h-1.5 rounded-full bg-violet-400 shrink-0" />
              <span>Referenced in: {tombstone.referencedIssue}</span>
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
          <span className="inline-flex items-center gap-1.5">
            Author: <strong className="font-medium text-current">{tombstone.author}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            Buried: <span className="font-mono">{tombstone.deletedAt.slice(0, 10)}</span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono">
            <GitCommitHorizontal className="w-3.5 h-3.5 text-violet-400" />
            {tombstone.commitUrl ? (
              <a
                href={tombstone.commitUrl}
                target="_blank"
                rel="noreferrer"
                className="underline decoration-dotted hover:text-violet-400 inline-flex items-center gap-1"
              >
                {tombstone.commitSha.slice(0, 8)}
                <ExternalLink className="w-3 h-3" />
              </a>
            ) : (
              tombstone.commitSha.slice(0, 8)
            )}
          </span>
        </div>
      </div>

      {/* Mode Tabs & Primary Resurrection CTA */}
      <div
        className="px-6 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('autopsy')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'autopsy'
                ? 'bg-violet-600 text-white'
                : 'hover:bg-white/[0.05] opacity-80'
            }`}
          >
            Corpse Autopsy
          </button>
          <button
            type="button"
            onClick={invokeResurrection}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === 'resurrect'
                ? 'bg-teal-600 text-white'
                : 'border border-teal-500/35 text-teal-400 hover:bg-teal-500/10'
            }`}
          >
            {resurrection ? 'Kiro MCP Resurrection' : 'Resurrect via Kiro MCP'}
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleCopy('prompt', kiroPrompt)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-mono hover:bg-violet-500/15 transition-colors cursor-pointer"
          style={{ borderColor: 'var(--border-subtle)' }}
          title="Copy ready-to-paste Kiro IDE MCP prompt"
        >
          {copiedKey === 'prompt' ? (
            <>
              <Check className="w-3.5 h-3.5 text-teal-400" />
              Copied Kiro Prompt
            </>
          ) : (
            <>
              <Terminal className="w-3.5 h-3.5 text-violet-400" />
              Copy Kiro MCP Prompt
            </>
          )}
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
        {activeTab === 'autopsy' ? (
          <>
            {tombstone.formerImports.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span style={{ color: 'var(--text-muted)' }}>Former Dependencies:</span>
                {tombstone.formerImports.map((imp) => (
                  <span
                    key={imp}
                    className="font-mono text-[11px] px-2 py-0.5 rounded border"
                    style={{
                      backgroundColor: 'var(--bg-slate)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    {imp}
                  </span>
                ))}
              </div>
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
                <span className="text-rose-400">
                  Buried Source ({codeLines.length} lines)
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy('corpse', tombstone.code)}
                  className="inline-flex items-center gap-1 hover:text-violet-400 cursor-pointer"
                >
                  {copiedKey === 'corpse' ? (
                    <Check className="w-3.5 h-3.5 text-teal-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'corpse' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <div className="overflow-x-auto py-2 font-mono text-xs leading-5">
                {codeLines.map((line, idx) => (
                  <div
                    key={idx}
                    className="flex hover:bg-rose-500/10"
                    style={{
                      backgroundColor: daylight
                        ? 'rgba(190, 18, 60, 0.04)'
                        : 'rgba(244, 63, 94, 0.06)',
                    }}
                  >
                    <span className="w-10 shrink-0 text-right pr-3 select-none opacity-45">
                      {idx + 1}
                    </span>
                    <span className="w-4 shrink-0 select-none text-rose-400 font-semibold">-</span>
                    <pre className="pr-4 whitespace-pre">
                      <HighlightedCodeLine line={line} daylight={daylight} />
                    </pre>
                  </div>
                ))}
              </div>
            </div>

            {/* Callout to resurrect */}
            <div
              className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{
                backgroundColor: daylight ? 'rgba(15, 118, 110, 0.06)' : 'rgba(45, 212, 191, 0.06)',
                borderColor: daylight ? 'rgba(15, 118, 110, 0.3)' : 'rgba(45, 212, 191, 0.28)',
              }}
            >
              <div>
                <h3 className="text-sm font-semibold text-teal-400">
                  Ready to resurrect `{tombstone.symbolName}`?
                </h3>
                <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                  Modernizes legacy syntax to strict TypeScript/ESM, preserves all error handling, and outputs a clean `.patch` for HEAD.
                </p>
              </div>
              <button
                type="button"
                onClick={invokeResurrection}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white transition-colors shrink-0 cursor-pointer"
              >
                Invoke Necromancy
              </button>
            </div>
          </>
        ) : ritualStage === 'summoning' ? (
          <div className="py-16 flex flex-col items-center justify-center text-center space-y-4">
            <div className="animate-pulse">
              <NecromancerLogo size={48} />
            </div>
            <div>
              <h3 className="font-gothic text-lg font-semibold">
                Channeling Kiro MCP Resurrection Pipeline…
              </h3>
              <p className="font-mono text-xs mt-2 space-y-1" style={{ color: 'var(--text-secondary)' }}>
                <span className="block">1. inspect_corpse({tombstone.commitSha.slice(0, 7)}, {tombstone.symbolName})</span>
                <span className="block">2. Enforcing .kiro/steering/safe-resurrection-rules.md</span>
                <span className="block text-teal-400">3. Generating HEAD-compatible TypeScript & unified .patch</span>
              </p>
            </div>
          </div>
        ) : resurrection ? (
          <>
            {/* Summary + Safety Audit Banner */}
            <div
              className="rounded-xl border p-4 space-y-3"
              style={{
                backgroundColor: daylight ? 'rgba(15, 118, 110, 0.06)' : 'rgba(45, 212, 191, 0.07)',
                borderColor: daylight ? 'rgba(15, 118, 110, 0.3)' : 'rgba(45, 212, 191, 0.3)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-teal-400">
                  <ShieldCheck className="w-4 h-4" />
                  Resurrection Complete
                </div>
                <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-teal-500/15 text-teal-300">
                  {resurrection.generatedBy === 'kiro-mcp-precomputed'
                    ? 'Pre-computed Kiro MCP Patch'
                    : 'Live AST Kiro MCP Engine'}
                </span>
              </div>
              <p className="text-xs leading-relaxed">{resurrection.summary}</p>
              <div className="flex flex-wrap gap-2 text-[11px] font-medium">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400">
                  {resurrection.safetyAudit.errorHandlingPreserved ? (
                    <CheckCircle2 className="w-3 h-3" />
                  ) : (
                    <AlertTriangle className="w-3 h-3 text-amber-400" />
                  )}
                  Error Handling Preserved
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400">
                  <CheckCircle2 className="w-3 h-3" />
                  Zero Speculative Imports
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-violet-500/15 text-violet-300">
                  <CheckCircle2 className="w-3 h-3" />
                  Strict TS / ESM
                </span>
              </div>
            </div>

            {/* Action Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border p-0.5 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => setDiffMode('side-by-side')}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                    diffMode === 'side-by-side' ? 'bg-violet-600 text-white' : 'opacity-75'
                  }`}
                >
                  Corpse vs. Resurrected
                </button>
                <button
                  type="button"
                  onClick={() => setDiffMode('comparison')}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                    diffMode === 'comparison' ? 'bg-violet-600 text-white' : 'opacity-75'
                  }`}
                >
                  Comparison Diff
                </button>
                <button
                  type="button"
                  onClick={() => setDiffMode('patch')}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer ${
                    diffMode === 'patch' ? 'bg-violet-600 text-white' : 'opacity-75'
                  }`}
                >
                  Git Patch
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('resurrected', resurrection.resurrectedCode)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium hover:bg-violet-500/15 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {copiedKey === 'resurrected' ? (
                    <Check className="w-3.5 h-3.5 text-teal-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'resurrected' ? 'Copied Code' : 'Copy Resurrected'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPatch}
                  disabled={!resurrection.applicablePatch}
                  title={resurrection.patchApplicability.reason}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-500 disabled:opacity-45 disabled:cursor-not-allowed text-white cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .patch
                </button>
              </div>
            </div>

            {/* Diff View */}
            {diffMode === 'side-by-side' ? (
              <div
                className="rounded-xl border overflow-hidden font-mono text-[11.5px] leading-5"
                style={{
                  backgroundColor: 'var(--code-bg)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div
                  className="grid grid-cols-2 border-b text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'var(--bg-slate)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="px-3 py-2 border-r text-rose-400 truncate" style={{ borderColor: 'var(--border-subtle)' }}>
                    Corpse ({tombstone.filePath})
                  </div>
                  <div className="px-3 py-2 text-teal-400 truncate">
                    Resurrected ({resurrection.targetPath})
                  </div>
                </div>

                <div className="overflow-x-auto max-h-[420px] overflow-y-auto">
                  {resurrection.sideBySideDiff.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-2 border-b border-white/[0.03]"
                    >
                      <div
                        className="flex px-2 border-r min-w-0"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor:
                            row.kind === 'removed'
                              ? daylight
                                ? 'rgba(190, 18, 60, 0.1)'
                                : 'rgba(244, 63, 94, 0.14)'
                              : 'transparent',
                        }}
                      >
                        <span className="w-7 shrink-0 text-right pr-2 opacity-40 select-none">
                          {row.leftLineNumber ?? ''}
                        </span>
                        <span className="w-3 shrink-0 select-none text-rose-400">
                          {row.kind === 'removed' ? '-' : ' '}
                        </span>
                        <pre className="whitespace-pre-wrap break-all">
                          <HighlightedCodeLine line={row.leftText} daylight={daylight} />
                        </pre>
                      </div>
                      <div
                        className="flex px-2 min-w-0"
                        style={{
                          backgroundColor:
                            row.kind === 'added'
                              ? daylight
                                ? 'rgba(15, 118, 110, 0.1)'
                                : 'rgba(45, 212, 191, 0.13)'
                              : 'transparent',
                        }}
                      >
                        <span className="w-7 shrink-0 text-right pr-2 opacity-40 select-none">
                          {row.rightLineNumber ?? ''}
                        </span>
                        <span className="w-3 shrink-0 select-none text-teal-400">
                          {row.kind === 'added' ? '+' : ' '}
                        </span>
                        <pre className="whitespace-pre-wrap break-all">
                          <HighlightedCodeLine line={row.rightText} daylight={daylight} />
                        </pre>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : diffMode === 'comparison' ? (
              <div
                className="rounded-xl border overflow-hidden font-mono text-xs leading-5"
                style={{
                  backgroundColor: 'var(--code-bg)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="overflow-x-auto max-h-[420px] overflow-y-auto p-3">
                  {resurrection.comparisonDiff.split('\n').map((line, i) => {
                    const isAdd = line.startsWith('+') && !line.startsWith('+++');
                    const isDel = line.startsWith('-') && !line.startsWith('---');
                    const isMeta = line.startsWith('@@') || line.startsWith('diff ') || line.startsWith('#');
                    return (
                      <div
                        key={i}
                        className="px-2 whitespace-pre"
                        style={{
                          backgroundColor: isAdd
                            ? daylight
                              ? 'rgba(15,118,110,0.12)'
                              : 'rgba(45,212,191,0.14)'
                            : isDel
                              ? daylight
                                ? 'rgba(190,18,60,0.12)'
                                : 'rgba(244,63,94,0.14)'
                              : 'transparent',
                          color: isMeta ? 'var(--accent-violet)' : undefined,
                        }}
                      >
                        {line || '\u00A0'}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : resurrection.applicablePatch ? (
              <div
                className="rounded-xl border overflow-hidden font-mono text-xs leading-5"
                style={{
                  backgroundColor: 'var(--code-bg)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="overflow-x-auto max-h-[420px] overflow-y-auto p-3">
                  {resurrection.applicablePatch.split('\n').map((line, i) => {
                    const isAdd = line.startsWith('+') && !line.startsWith('+++');
                    const isMeta =
                      line.startsWith('@@') ||
                      line.startsWith('diff ') ||
                      line.startsWith('new file mode ') ||
                      line.startsWith('--- ') ||
                      line.startsWith('+++ ');
                    return (
                      <div
                        key={i}
                        className="px-2 whitespace-pre"
                        style={{
                          backgroundColor: isAdd
                            ? daylight
                              ? 'rgba(15,118,110,0.12)'
                              : 'rgba(45,212,191,0.14)'
                            : 'transparent',
                          color: isMeta ? 'var(--accent-violet)' : undefined,
                        }}
                      >
                        {line || '\u00A0'}
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div
                className="rounded-xl border p-4 text-xs"
                style={{
                  backgroundColor: 'var(--bg-slate)',
                  borderColor: 'var(--accent-crimson)',
                }}
              >
                <div className="font-semibold text-rose-400 mb-1">
                  Applicable Git Patch Unavailable ({resurrection.patchApplicability.mode})
                </div>
                <p style={{ color: 'var(--text-secondary)' }}>
                  {resurrection.patchApplicability.reason}
                </p>
              </div>
            )}

            {/* Migration Notes */}
            <div
              className="rounded-xl border p-4"
              style={{
                backgroundColor: 'var(--bg-slate)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <h4 className="text-xs font-semibold uppercase tracking-wider mb-2 text-violet-400">
                Necromancer Migration Notes
              </h4>
              <ul className="space-y-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {resurrection.migrationNotes.map((note, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <span className="text-teal-400 mt-0.5">•</span>
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : null}
      </div>
    </aside>
  );
}
