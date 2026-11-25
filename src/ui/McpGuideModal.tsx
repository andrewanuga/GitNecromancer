'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, Cpu, ShieldCheck, Terminal, Wrench, X } from 'lucide-react';

interface McpGuideModalProps {
  open: boolean;
  repoFullName: string;
  onClose: () => void;
}

const MCP_JSON_SNIPPET = `{
  "mcpServers": {
    "git-necromancer": {
      "command": "npx",
      "args": ["tsx", "mcp-server/index.ts"],
      "env": {
        "GIT_NECROMANCER_DEFAULT_CRYPT": "vercel/next-legacy-crypt"
      },
      "autoApprove": [
        "list_tombstones",
        "inspect_corpse",
        "resurrect_symbol"
      ]
    }
  }
}`;

export function McpGuideModal({ open, repoFullName, onClose }: McpGuideModalProps) {
  const [copied, setCopied] = useState(false);

  // Close modal on Escape (per .kiro/steering/spooky-ux-accessibility.md)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const copyConfig = async () => {
    try {
      await navigator.clipboard.writeText(MCP_JSON_SNIPPET);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm select-text"
      role="dialog"
      aria-modal="true"
      aria-label="Kiro MCP Resurrection Server Setup"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-stone)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-6 py-4 border-b flex items-center justify-between"
          style={{
            backgroundColor: 'var(--bg-slate)',
            borderColor: 'var(--border-stone)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-violet-500/20 border border-violet-400/35 flex items-center justify-center">
              <Cpu className="w-5 h-5 text-violet-400" />
            </div>
            <div>
              <h2 className="font-gothic text-lg font-bold">Kiro MCP Resurrection Server</h2>
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Committed at <code className="font-mono">.kiro/settings/mcp.json</code> • Works on local Git repos & showcase crypts
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg hover:bg-violet-500/20 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* 3 Exposed Tools */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              {
                name: 'list_tombstones',
                desc: 'Mines local Git history or showcase crypts and filters dead symbols by query or directory.',
              },
              {
                name: 'inspect_corpse',
                desc: 'Returns full autopsy metadata, AST complexity, former imports, and exact deleted code.',
              },
              {
                name: 'resurrect_symbol',
                desc: 'Modernizes buried code to strict TS/ESM and emits a git-ready unified .patch file.',
              },
            ].map((tool) => (
              <div
                key={tool.name}
                className="rounded-xl border p-3"
                style={{
                  backgroundColor: 'var(--bg-slate)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="font-mono text-xs font-semibold text-teal-400 flex items-center gap-1.5 mb-1">
                  <Wrench className="w-3.5 h-3.5" />
                  {tool.name}
                </div>
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {tool.desc}
                </p>
              </div>
            ))}
          </div>

          {/* .kiro/settings/mcp.json snippet */}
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
              <span className="flex items-center gap-1.5 text-violet-400">
                <Terminal className="w-3.5 h-3.5" />
                .kiro/settings/mcp.json
              </span>
              <button
                type="button"
                onClick={copyConfig}
                className="inline-flex items-center gap-1 hover:text-teal-400 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-teal-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy JSON'}
              </button>
            </div>
            <pre className="p-3.5 font-mono text-xs overflow-x-auto leading-5">
              {MCP_JSON_SNIPPET}
            </pre>
          </div>

          {/* Example Kiro IDE Prompt */}
          <div
            className="rounded-xl border p-3.5 space-y-1.5 text-xs"
            style={{
              backgroundColor: 'rgba(45, 212, 191, 0.06)',
              borderColor: 'rgba(45, 212, 191, 0.25)',
            }}
          >
            <div className="font-semibold text-teal-400 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Try in Kiro IDE / CLI
            </div>
            <p className="font-mono text-[11.5px] leading-relaxed">
              “Use git-necromancer to list tombstones in <span className="text-violet-400">{repoFullName}</span>, inspect the deleted rate limiter or getInitialProps bridge, and resurrect it cleanly for HEAD.”
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Run standalone locally via <code className="font-mono">npm run mcp</code> (stdio) or <code className="font-mono">npm run mcp:http</code> (Streamable HTTP on <code className="font-mono">/mcp</code>). Safety invariants enforced by <code className="font-mono">.kiro/steering/safe-resurrection-rules.md</code>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
