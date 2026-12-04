'use client';

import React from 'react';

interface Token {
  type: 'plain' | 'keyword' | 'string' | 'comment' | 'number' | 'type';
  value: string;
}

const KEYWORDS = new Set([ 
  'async',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'default',
  'delete',
  'else',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'from',
  'function',
  'if',
  'import',
  'in',
  'instanceof',
  'interface', 
  'let',
  'new',
  'null',
  'of',
  'private',
  'protected',
  'public',
  'readonly',
  'return',
  'static',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'type',
  'typeof',
  'undefined',
  'var',
  'void',
  'while',
]);

const BUILTIN_TYPES = new Set([
  'string',
  'number',
  'boolean',
  'unknown',
  'any',
  'never',
  'Promise',
  'Record',
  'Partial',
  'Required',
  'ReadonlyArray',
  'Array',
  'Map',
  'Set',
  'Error',
  'TypeError',
  'RangeError',
  'Buffer',
  'RegExp',
]);

function tokenizeLine(line: string): Token[] {
  const tokens: Token[] = [];
  const regex =
    /(\/\/.*$|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][A-Za-z0-9_$]*\b)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ type: 'plain', value: line.slice(lastIndex, match.index) });
    }
    const text = match[0];
    if (text.startsWith('//' ) || text.startsWith('/*')) {
      tokens.push({ type: 'comment', value: text });
    } else if (text.startsWith("'") || text.startsWith('"') || text.startsWith('`')) {
      tokens.push({ type: 'string', value: text });
    } else if (/^\d/.test(text)) {
      tokens.push({ type: 'number', value: text });
    } else if (KEYWORDS.has(text)) {
      tokens.push({ type: 'keyword', value: text });
    } else if (BUILTIN_TYPES.has(text) || /^[A-Z][A-Za-z0-9]+$/.test(text)) {
      tokens.push({ type: 'type', value: text });
    } else {
      tokens.push({ type: 'plain', value: text });
    }
    lastIndex = match.index + text.length;
  }

  if (lastIndex < line.length) {
    tokens.push({ type: 'plain', value: line.slice(lastIndex) });
  }
  return tokens;
}

export function HighlightedCodeLine({
  line,
  daylight,
}: {
  line: string;
  daylight: boolean;
}) {
  const tokens = tokenizeLine(line);

  const colorFor = (type: Token['type']): string => {
    if (daylight) {
      switch (type) {
        case 'keyword':
          return 'text-purple-800 font-semibold';
        case 'string':
          return 'text-emerald-800';
        case 'comment':
          return 'text-stone-600 italic';
        case 'number':
          return 'text-amber-800';
        case 'type':
          return 'text-sky-800 font-medium';
        default:
          return 'text-stone-900';
      }
    }
    switch (type) {
      case 'keyword':
        return 'text-violet-400 font-medium';
      case 'string':
        return 'text-teal-300';
      case 'comment':
        return 'text-slate-500 italic';
      case 'number':
        return 'text-amber-300';
      case 'type':
        return 'text-sky-300';
      default:
        return 'text-slate-200';
    }
  };

  return (
    <>
      {tokens.length === 0 ? '\u00A0' : null}
      {tokens.map((tok, i) => (
        <span key={i} className={colorFor(tok.type)}>
          {tok.value}
        </span>
      ))}
    </>
  );
}