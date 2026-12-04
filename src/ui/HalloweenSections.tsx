'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Flame,
  Github,
  Skull,
  Terminal,
  Zap,
} from 'lucide-react';
import { NecromancerLogo } from './NecromancerLogo';

export interface AutopsyShowcaseSample {
  id: string;
  title: string;
  monument: string;
  tier: 'Tombstone' | 'Obelisk' | 'Mausoleum';
  loc: number;
  epitaph: string;
  corpse: string[];
  resurrected: string[];
}

const SHOWCASE_SAMPLES: ReadonlyArray<AutopsyShowcaseSample> = [
  {
    id: 'limiter',
    title: 'TokenBucketRateLimiter',
    monument: 'Obelisk · 264 LOC',
    tier: 'Obelisk',
    loc: 264,
    epitaph: 'refactor(gateway): retire local token bucket in favor of edge limiter (#4412)',
    corpse: [
      'const redis = require("../legacy/redis");',
      'function TokenBucketRateLimiter(capacity) {',
      '  var tokens = capacity;',
      '  if (capacity <= 0) throw new Error("Invalid");',
      '  this.consume = function(cost) {',
      '    try { return tokens >= cost; }',
      '    catch (err) { throw err; }',
      '  };',
      '}',
    ],
    resurrected: [
      'import redis from "../legacy/redis"; // TODO(necromancer): verify against HEAD',
      'export interface BucketOptions { capacity: number }',
      'export class TokenBucketRateLimiter {',
      '  private tokens: number;',
      '  constructor({ capacity }: BucketOptions) {',
      '    if (capacity <= 0) throw new RangeError("Invalid");',
      '    this.tokens = capacity;',
      '  }',
      '  consume(cost: number): boolean {',
      '    try { return this.tokens >= cost; }',
      '    catch (err: unknown) { throw err; }',
      '  }',
      '}',
    ],
  },
  {
    id: 'bridge',
    title: 'parseWebhookEnvelope',
    monument: 'Tombstone · 94 LOC',
    tier: 'Tombstone',
    loc: 94,
    epitaph: 'chore(webhooks): remove v1 HMAC envelope parser after v2 migration',
    corpse: [
      'exports.parseWebhookEnvelope = function(raw, secret) {',
      '  if (!raw || !secret) throw new Error("Missing input");',
      '  try {',
      '    var payload = JSON.parse(raw);',
      '    return payload;',
      '  } catch (e) {',
      '    throw e;',
      '  }',
      '};',
    ],
    resurrected: [
      'export const parseWebhookEnvelope = function(',
      '  raw: string,',
      '  secret: string,',
      '): unknown {',
      '  if (!raw || !secret) throw new Error("Missing input");',
      '  try {',
      '    var payload = JSON.parse(raw);',
      '    return payload;',
      '  } catch (e: unknown) {',
      '    throw e;',
      '  }',
      '};',
    ],
  },
  {
    id: 'session',
    title: 'reconcileGhostSession',
    monument: 'Mausoleum · 418 LOC',
    tier: 'Mausoleum',
    loc: 418,
    epitaph: 'feat(auth): purge stateful ghost-session reconciler during JWT cutover (#5109)',
    corpse: [
      'const crypto = require("crypto");',
      'exports.reconcileGhostSession = function(cookie, store) {',
      '  if (!cookie) return null;',
      '  var digest = crypto.createHash("sha256").update(cookie).digest("hex");',
      '  try { return store.lookup(digest); }',
      '  catch (err) { throw err; }',
      '};',
    ],
    resurrected: [
      'import crypto from "crypto";',
      'export interface SessionStore { lookup(hash: string): unknown }',
      'export const reconcileGhostSession = function(',
      '  cookie: string | null | undefined,',
      '  store: SessionStore,',
      '): unknown {',
      '  if (!cookie) return null;',
      '  var digest = crypto.createHash("sha256").update(cookie).digest("hex");',
      '  try { return store.lookup(digest); }',
      '  catch (err: unknown) { throw err; }',
      '};',
    ],
  },
];

const MCP_CMD = 'npx tsx mcp-server/index.ts';

/* -------------------------------------------------------------------------- */
/* Reusable Spooky Micro-Illustrations                                        */
/* -------------------------------------------------------------------------- */

function SectionCobweb({ flip = false, className = '' }: { flip?: boolean; className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={`pointer-events-none w-24 h-24 sm:w-32 sm:h-32 opacity-30 ${
        flip ? '-scale-x-100' : ''
      } ${className}`}
      aria-hidden="true"
    >
      <g stroke="currentColor" strokeWidth="0.95" fill="none">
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
  );
}

function DrippingCandle({
  scale = 1,
  flameColor = '#FBBF24',
}: {
  scale?: number;
  flameColor?: string;
}) {
  return (
    <svg
      viewBox="0 0 36 68"
      style={{ transform: `scale(${scale})` }}
      className="w-8 h-14 overflow-visible pointer-events-none select-none"
      aria-hidden="true"
    >
      {/* Warm Halo */}
      <circle cx="18" cy="15" r="14" fill={flameColor} fillOpacity="0.18" />
      {/* Dancing Flame */}
      <g className="halloween-candle-flame">
        <path
          d="M18 3 C14 10, 12 15, 18 22 C24 15, 22 10, 18 3 Z"
          fill={flameColor}
        />
        <path
          d="M18 8 C16 12, 15.5 15, 18 19 C20.5 15, 20 12, 18 8 Z"
          fill="#FEF9C3"
        />
      </g>
      {/* Wick */}
      <line x1="18" y1="21" x2="18" y2="25" stroke="#1F1926" strokeWidth="1.4" />
      {/* Wax Body & Melted Drips */}
      <rect x="11" y="25" width="14" height="38" rx="3" fill="#E7E0D3" />
      <path
        d="M11 27 Q14 34 13 40 Q12 43 14 43 Q15.5 43 15 35 Q18 31 20 38 Q20.5 46 22 46 Q23.5 46 23 36 L25 27 Z"
        fill="#F5F0E6"
      />
      <ellipse cx="18" cy="63" rx="11" ry="3" fill="#2A2338" />
    </svg>
  );
}

function HangingSpider({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div
      className="pointer-events-none absolute top-0 right-10 sm:right-20 z-10 flex flex-col items-center"
      aria-hidden="true"
    >
      <motion.div
        animate={reducedMotion ? undefined : { height: [52, 108, 68, 122, 52] }}
        transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
        className="w-px bg-gradient-to-b from-amber-200/45 to-amber-300/70"
        style={{ height: 74 }}
      />
      <motion.svg
        viewBox="0 0 36 32"
        className="w-7 h-6 -mt-1"
        animate={reducedMotion ? undefined : { rotate: [-5, 6, -5] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
      >
        {/* Spider legs */}
        <g stroke="#1C162B" strokeWidth="1.6" strokeLinecap="round" fill="none">
          <path d="M15 14 Q8 8 3 12" />
          <path d="M14 16 Q6 14 2 19" />
          <path d="M15 18 Q7 20 4 26" />
          <path d="M21 14 Q28 8 33 12" />
          <path d="M22 16 Q30 14 34 19" />
          <path d="M21 18 Q29 20 32 26" />
        </g>
        <circle cx="18" cy="17" r="5.5" fill="#141022" stroke="rgba(245,158,11,0.35)" strokeWidth="0.8" />
        <circle cx="18" cy="10.5" r="3.2" fill="#1B152D" />
        <circle cx="16.7" cy="10" r="0.85" fill="#F43F5E" />
        <circle cx="19.3" cy="10" r="0.85" fill="#F43F5E" />
      </motion.svg>
    </div>
  );
}

function MiniMushroomCluster({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 74 44"
      className={`w-14 h-9 pointer-events-none select-none ${flip ? '-scale-x-100' : ''}`}
      aria-hidden="true"
    >
      <ellipse cx="36" cy="39" rx="28" ry="5" fill="rgba(167, 139, 250, 0.2)" />
      {/* Violet Witch Cap */}
      <path d="M25 39 Q27 24 24 16" stroke="#DDD6FE" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <path d="M12 18 Q24 2 37 18 Z" fill="#7C3AED" />
      <circle cx="21" cy="13" r="1.4" fill="#F3E8FF" />
      <circle cx="28" cy="15" r="1.1" fill="#F3E8FF" />
      {/* Teal Companion */}
      <path d="M44 39 Q46 28 43 22" stroke="#99F6E4" strokeWidth="2.2" strokeLinecap="round" fill="none" />
      <path d="M34 24 Q44 11 54 24 Z" fill="#0D9488" />
      <circle cx="42" cy="19" r="1.2" fill="#CCFBF1" />
      {/* Amber Sprout */}
      <path d="M56 39 L56 30" stroke="#FDE68A" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M50 31 Q56 23 62 31 Z" fill="#D97706" />
    </svg>
  );
}

function SwingingGateLantern({
  reducedMotion,
  delay = 0,
}: {
  reducedMotion: boolean;
  delay?: number;
}) {
  return (
    <motion.div
      style={{ transformOrigin: '50% 0%' }}
      animate={reducedMotion ? undefined : { rotate: [-4.5, 4.5, -4.5] }}
      transition={{ duration: 4.4, delay, repeat: Infinity, ease: 'easeInOut' }}
      className="pointer-events-none flex flex-col items-center"
      aria-hidden="true"
    >
      {/* Chain */}
      <div className="w-0.5 h-6 bg-amber-500/45" />
      <svg viewBox="0 0 48 64" className="w-11 h-14 overflow-visible">
        <circle cx="24" cy="34" r="28" fill="rgba(245, 158, 11, 0.2)" />
        {/* Ring & Cap */}
        <circle cx="24" cy="6" r="4" fill="none" stroke="#524763" strokeWidth="2" />
        <polygon points="12,16 24,9 36,16" fill="#231D33" stroke="#6D5E84" strokeWidth="1" />
        {/* Lantern Cage */}
        <polygon
          points="14,16 34,16 31,46 17,46"
          fill="rgba(251, 191, 36, 0.22)"
          stroke="#493E5C"
          strokeWidth="2"
        />
        {/* Inner Flame */}
        <g className="halloween-candle-flame">
          <path d="M24 23 C20 29, 19 34, 24 40 C29 34, 28 29, 24 23 Z" fill="#FBBF24" />
          <path d="M24 28 C22 31, 21.5 34, 24 38 C26.5 34, 26 31, 24 28 Z" fill="#FEF9C3" />
        </g>
        {/* Crossbars & Base */}
        <line x1="24" y1="16" x2="24" y2="46" stroke="#362D47" strokeWidth="1.5" />
        <polygon points="15,46 33,46 28,53 20,53" fill="#231D33" />
      </svg>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* Interactive 3D Tombstone Altar Card (Framer Motion Tilt + Torchlight Glow) */
/* -------------------------------------------------------------------------- */

interface RitualStepSpec {
  roman: string;
  runeTag: string;
  accentHex: string;
  accentText: string;
  glowRgba: string;
  title: string;
  body: string;
  epitaphNote: string;
  illustration: React.ReactNode;
}

function TombstoneAltarCard({
  spec,
  index,
  daylight,
  reducedMotion,
  onHoverSound,
}: {
  spec: RitualStepSpec;
  index: number;
  daylight: boolean;
  reducedMotion: boolean;
  onHoverSound: () => void;
}) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const mouseX = useMotionValue(160);
  const mouseY = useMotionValue(160);
  const rotateX = useSpring(0, { stiffness: 210, damping: 20 });
  const rotateY = useSpring(0, { stiffness: 210, damping: 20 });

  const torchBackground = useMotionTemplate`radial-gradient(280px circle at ${mouseX}px ${mouseY}px, ${spec.glowRgba}, transparent 78%)`;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reducedMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    mouseX.set(x);
    mouseY.set(y);
    const pctX = (x / rect.width - 0.5) * 2;
    const pctY = (y / rect.height - 0.5) * 2;
    rotateX.set(-pctY * 5.5);
    rotateY.set(pctX * 5.5);
  };

  const handleMouseLeave = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  return (
    <motion.div
      ref={cardRef}
      initial={reducedMotion ? false : { opacity: 0, y: 58, scale: 0.95 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{
        type: 'spring',
        stiffness: 105,
        damping: 16,
        delay: index * 0.14,
      }}
      whileHover={reducedMotion ? undefined : { y: -8 }}
      onMouseEnter={onHoverSound}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{
        rotateX: reducedMotion ? 0 : rotateX,
        rotateY: reducedMotion ? 0 : rotateY,
        transformPerspective: 950,
        backgroundColor: daylight ? 'rgba(246, 242, 233, 0.92)' : 'rgba(17, 15, 26, 0.92)',
        borderColor: daylight ? 'var(--border-stone)' : 'rgba(255, 255, 255, 0.11)',
      }}
      className="group relative rounded-t-[84px] rounded-b-2xl border px-6 pt-8 pb-6 flex flex-col justify-between overflow-hidden shadow-2xl"
    >
      {/* Interactive Torchlight Cursor Halo */}
      <motion.div
        className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        style={{ background: torchBackground }}
        aria-hidden="true"
      />

      {/* Inner Chiseled Gothic Arch Line */}
      <div
        className="pointer-events-none absolute inset-2.5 rounded-t-[74px] rounded-b-xl border border-dashed opacity-35"
        style={{ borderColor: spec.accentHex }}
        aria-hidden="true"
      />

      {/* Stone Crack Details */}
      <svg
        viewBox="0 0 120 80"
        className="pointer-events-none absolute top-5 right-4 w-16 h-12 opacity-25"
        aria-hidden="true"
      >
        <path
          d="M92 4 L84 19 L90 28 L76 44 M84 19 L71 22"
          stroke="currentColor"
          strokeWidth="1.1"
          fill="none"
        />
      </svg>

      {/* Top Roman Numeral Medallion */}
      <div className="relative z-10 flex flex-col items-center text-center">
        <div
          className="w-11 h-11 rounded-full border flex items-center justify-center font-gothic font-extrabold text-sm tracking-widest shadow-md mb-3"
          style={{
            backgroundColor: daylight ? '#FFFFFF' : '#0B0A12',
            borderColor: spec.accentHex,
            color: spec.accentHex,
            boxShadow: `0 0 22px ${spec.glowRgba}`,
          }}
        >
          {spec.roman}
        </div>

        <span className={`font-mono text-[11px] uppercase tracking-[0.2em] ${spec.accentText}`}>
          {spec.runeTag}
        </span>

        {/* Animated Halloween Vignette inside Tombstone Arch */}
        <div className="my-4 w-full h-32 flex items-center justify-center relative">
          {spec.illustration}
        </div>

        <h3 className="font-gothic text-xl sm:text-[22px] font-bold mb-2.5 leading-snug">
          {spec.title}
        </h3>

        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {spec.body}
        </p>
      </div>

      {/* Tombstone Plinth Footer with Flickering Wax Candle & Witch Mushrooms */}
      <div
        className="relative z-10 mt-6 pt-3.5 border-t flex items-end justify-between gap-2"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1.5 text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
          <Skull className="w-3.5 h-3.5 shrink-0" style={{ color: spec.accentHex }} />
          <span>{spec.epitaphNote}</span>
        </div>

        <div className="flex items-end -mb-2 shrink-0">
          <MiniMushroomCluster flip={index % 2 === 1} />
          <DrippingCandle scale={0.78} flameColor={spec.accentHex} />
        </div>
      </div>
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* Main Export: Enhanced Halloween Sections (From The Ritual to Gates Footer) */
/* -------------------------------------------------------------------------- */

export function HalloweenSections({
  daylight,
  soundEnabled,
  onPlayCue,
  onFocusHeroInput,
}: {
  daylight: boolean;
  soundEnabled: boolean;
  onPlayCue: (kind: 'awaken' | 'tick') => void;
  onFocusHeroInput: () => void;
}) {
  const prefersReduced = Boolean(useReducedMotion());

  /* Section 2: Scroll-parallax haunted abbey & witch-forest mist */
  const ritualRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: ritualScroll } = useScroll({
    target: ritualRef,
    offset: ['start end', 'end start'],
  });
  const smoothRitual = useSpring(ritualScroll, { stiffness: 80, damping: 24 });
  const ritualFarY = useTransform(smoothRitual, [0, 1], [-24, 28]);
  const ritualTreesY = useTransform(smoothRitual, [0, 1], [22, -26]);

  /* Section 3: Scroll-parallax gothic Frankenstein laboratory & spell surge */
  const slabRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: slabScroll } = useScroll({
    target: slabRef,
    offset: ['start end', 'end start'],
  });
  const smoothSlab = useSpring(slabScroll, { stiffness: 80, damping: 24 });
  const slabBgY = useTransform(smoothSlab, [0, 1], [-22, 26]);

  /* Section 3: Interactive Autopsy & Spell Surge */
  const [sampleId, setSampleId] = useState<string>(SHOWCASE_SAMPLES[0].id);
  const [spellCount, setSpellCount] = useState(0);
  const [copiedMcp, setCopiedMcp] = useState(false);

  const activeSample =
    SHOWCASE_SAMPLES.find((s) => s.id === sampleId) ?? SHOWCASE_SAMPLES[0];

  const triggerSpell = (nextId?: string) => {
    if (nextId) setSampleId(nextId);
    setSpellCount((c) => c + 1);
    if (soundEnabled) onPlayCue(nextId ? 'tick' : 'awaken');
  };

  const copyMcpCmd = async () => {
    try {
      await navigator.clipboard.writeText(MCP_CMD);
      setCopiedMcp(true);
      if (soundEnabled) onPlayCue('tick');
      window.setTimeout(() => setCopiedMcp(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  /* Section 4: Scroll-parting wrought-iron cemetery gates */
  const gatesRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress: gatesScroll } = useScroll({
    target: gatesRef,
    offset: ['start end', 'end end'],
  });
  const smoothGates = useSpring(gatesScroll, { stiffness: 90, damping: 22 });
  const leftGateX = useTransform(smoothGates, [0.15, 0.9], [0, -34]);
  const rightGateX = useTransform(smoothGates, [0.15, 0.9], [0, 34]);

  const ritualSteps: RitualStepSpec[] = [
    {
      roman: 'I',
      runeTag: 'Rite of Exhumation',
      accentHex: '#F59E0B',
      accentText: 'text-amber-400',
      glowRgba: 'rgba(245, 158, 11, 0.22)',
      title: 'Exhume Genuine Deletions',
      body: 'Digs through commit history and runs Jaccard token autopsies so renamed files and moved helpers stay buried—only true dead symbols rise.',
      epitaphNote: 'Noise filtered · True corpses only',
      illustration: (
        <svg viewBox="0 0 180 116" className="w-44 h-28 overflow-visible" aria-hidden="true">
          {/* Eerie Mound Glow */}
          <ellipse cx="90" cy="96" rx="64" ry="14" fill="rgba(245, 158, 11, 0.18)" />
          {/* Tilted Grave Headstone */}
          <path
            d="M52 94 L56 50 A20 20 0 0 1 96 52 L92 94 Z"
            fill="#1D182E"
            stroke="rgba(245, 158, 11, 0.4)"
            strokeWidth="1.2"
          />
          <path d="M74 58 L73 74 M66 64 L81 65" stroke="#F59E0B" strokeWidth="1.8" opacity="0.65" />
          {/* Gravedigger Shovel */}
          <line x1="126" y1="36" x2="112" y2="92" stroke="#785A3C" strokeWidth="3" strokeLinecap="round" />
          <path d="M122 34 L132 37" stroke="#785A3C" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M105 86 L118 89 L114 101 Q108 103 103 98 Z" fill="#4B445E" />
          {/* Floating Ghost Spirit Rising from the Grave */}
          <motion.g
            animate={prefersReduced ? undefined : { y: [-3, -13, -3], x: [-2, 3, -2] }}
            transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
          >
            <path
              d="M92 66 C92 44, 118 44, 118 66 L118 82 L112 77 L105 83 L98 77 L92 82 Z"
              fill="rgba(254, 243, 199, 0.88)"
            />
            <circle cx="101" cy="61" r="2" fill="#120E1E" />
            <circle cx="110" cy="61" r="2" fill="#120E1E" />
            <ellipse cx="105.5" cy="67" rx="2.2" ry="3" fill="#120E1E" />
          </motion.g>
          {/* Dark Graveyard Soil */}
          <path d="M26 96 Q90 84 154 96 Z" fill="#120F1D" />
        </svg>
      ),
    },
    {
      roman: 'II',
      runeTag: 'Cartography of Bones',
      accentHex: '#A78BFA',
      accentText: 'text-violet-400',
      glowRgba: 'rgba(139, 92, 246, 0.24)',
      title: 'Read the Haunted Map',
      body: 'Deleted LOC sculpts Tombstones, Obelisks, and Mausoleums. Commit age spreads moss and fractures stone, while abandoned branches roll in thick fog.',
      epitaphNote: '3 monument tiers · Live timeline',
      illustration: (
        <svg viewBox="0 0 190 116" className="w-48 h-28 overflow-visible" aria-hidden="true">
          <ellipse cx="95" cy="98" rx="70" ry="13" fill="rgba(139, 92, 246, 0.2)" />
          {/* Crescent Moon */}
          <path
            d="M144 22 A11 11 0 1 0 156 36 A9 9 0 1 1 144 22 Z"
            fill="#FBBF24"
            opacity="0.85"
          />
          {/* Tier 1: Tombstone */}
          <motion.g
            animate={prefersReduced ? undefined : { y: [0, -3, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
          >
            <path
              d="M36 95 L36 68 A13 13 0 0 1 62 68 L62 95 Z"
              fill="#221C38"
              stroke="#A78BFA"
              strokeWidth="1.1"
            />
          </motion.g>
          {/* Tier 2: Tall Obelisk */}
          <motion.g
            animate={prefersReduced ? undefined : { y: [0, -5, 0] }}
            transition={{ duration: 3.8, delay: 0.4, repeat: Infinity, ease: 'easeInOut' }}
          >
            <polygon
              points="83,95 88,36 95,24 102,36 107,95"
              fill="#282042"
              stroke="#C4B5FD"
              strokeWidth="1.2"
            />
          </motion.g>
          {/* Tier 3: Gothic Mausoleum */}
          <motion.g
            animate={prefersReduced ? undefined : { y: [0, -4, 0] }}
            transition={{ duration: 4.2, delay: 0.8, repeat: Infinity, ease: 'easeInOut' }}
          >
            <polygon points="120,62 140,46 160,62" fill="#251E3D" stroke="#A78BFA" strokeWidth="1.1" />
            <rect x="124" y="62" width="32" height="33" fill="#1B162E" stroke="#8B5CF6" strokeWidth="1" />
            <rect x="137" y="73" width="6" height="22" rx="3" fill="#F59E0B" fillOpacity="0.75" />
          </motion.g>
          {/* Drifting Spectral Fog Band */}
          <motion.ellipse
            cx="95"
            cy="93"
            rx="74"
            ry="7"
            fill="rgba(196, 181, 253, 0.22)"
            animate={prefersReduced ? undefined : { x: [-8, 8, -8], opacity: [0.18, 0.36, 0.18] }}
            transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
          />
        </svg>
      ),
    },
    {
      roman: 'III',
      runeTag: 'Lightning Reanimation',
      accentHex: '#2DD4BF',
      accentText: 'text-teal-400',
      glowRgba: 'rgba(45, 212, 191, 0.24)',
      title: 'Resurrect Safely for HEAD',
      body: 'Compare the buried corpse side-by-side with modernized TypeScript, keeping original error semantics intact and forging a git-applicable patch.',
      epitaphNote: 'git apply verified · Zero rot',
      illustration: (
        <svg viewBox="0 0 180 116" className="w-44 h-28 overflow-visible" aria-hidden="true">
          <ellipse cx="90" cy="96" rx="62" ry="13" fill="rgba(45, 212, 191, 0.2)" />
          {/* Necromancer Chalice / Relic Skull */}
          <circle
            cx="90"
            cy="66"
            r="22"
            fill="#132226"
            stroke="#2DD4BF"
            strokeWidth="1.4"
          />
          {/* Glowing TS Rune Pulse */}
          <motion.circle
            cx="90"
            cy="66"
            r="28"
            fill="none"
            stroke="rgba(45, 212, 191, 0.45)"
            strokeWidth="1.2"
            strokeDasharray="6 6"
            animate={prefersReduced ? undefined : { rotate: 360 }}
            transition={{ duration: 14, repeat: Infinity, ease: 'linear' }}
            style={{ transformOrigin: '90px 66px' }}
          />
          {/* Crackling Frankenstein Lightning Bolts */}
          <motion.path
            d="M90 8 L78 30 L94 33 L84 52"
            stroke="#5EEAD4"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
            animate={prefersReduced ? undefined : { opacity: [0.35, 1, 0.25, 0.95, 0.35] }}
            transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut' }}
          />
          <motion.path
            d="M44 42 L62 54 L57 61 L69 66"
            stroke="#A7F3D0"
            strokeWidth="1.6"
            fill="none"
            animate={prefersReduced ? undefined : { opacity: [0.2, 0.9, 0.2] }}
            transition={{ duration: 1.7, delay: 0.5, repeat: Infinity }}
          />
          <motion.path
            d="M136 42 L118 54 L123 61 L111 66"
            stroke="#A7F3D0"
            strokeWidth="1.6"
            fill="none"
            animate={prefersReduced ? undefined : { opacity: [0.2, 0.9, 0.2] }}
            transition={{ duration: 1.7, delay: 0.9, repeat: Infinity }}
          />
          <text
            x="90"
            y="71"
            textAnchor="middle"
            fill="#99F6E4"
            fontSize="13"
            fontWeight="700"
            fontFamily="var(--font-mono)"
          >
            TS+
          </text>
        </svg>
      ),
    },
  ];

  return (
    <>
      {/* ===================================================================== */}
      {/* SECTION 2: THE NECROMANCY RITUAL — TOMBSTONE ALTARS & ARCANE CIRCLE    */}
      {/* ===================================================================== */}
      <section
        ref={ritualRef}
        id="ritual"
        className="relative rounded-[20px] border px-6 py-14 sm:px-10 sm:py-20 lg:px-14 overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: daylight ? 'var(--border-stone)' : 'rgba(245, 158, 11, 0.2)',
        }}
      >
        {/* Corner Cobwebs & Animated Hanging Spider */}
        <div className="pointer-events-none absolute top-0 left-0 text-amber-300" aria-hidden="true">
          <SectionCobweb />
        </div>
        <div className="pointer-events-none absolute top-0 right-0 text-violet-300" aria-hidden="true">
          <SectionCobweb flip />
        </div>
        <HangingSpider reducedMotion={prefersReduced} />

        {/* Haunted Gothic Abbey Arches, Gnarled Witch-Forest & Floating Will-o'-the-Wisps */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {/* Warm Haunted Twilight Glow */}
          <div
            className="absolute -top-24 left-1/2 -translate-x-1/2 w-[780px] h-[360px] rounded-full blur-3xl"
            style={{
              opacity: daylight ? 0.35 : 0.32,
              background:
                'radial-gradient(circle, rgba(245, 158, 11, 0.35) 0%, rgba(139, 92, 246, 0.22) 48%, transparent 76%)',
            }}
          />

          {/* Parallax Layer 1: Ruined Gothic Abbey Lancet Windows in the Mist */}
          <motion.svg
            style={{ y: prefersReduced ? 0 : ritualFarY }}
            viewBox="0 0 1440 520"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full"
          >
            {/* Three Distant Pointed Gothic Cathedral Arches (No triangles/hexagrams) */}
            {[460, 720, 980].map((cx, i) => (
              <g key={cx} opacity={daylight ? 0.14 : 0.22}>
                <path
                  d={`M${cx - 58} 430 L${cx - 58} 190 Q${cx - 58} 108 ${cx} 76 Q${cx + 58} 108 ${cx + 58} 190 L${cx + 58} 430 Z`}
                  fill={i === 1 ? 'rgba(245, 158, 11, 0.16)' : 'rgba(139, 92, 246, 0.14)'}
                  stroke={daylight ? '#4C1D95' : '#A78BFA'}
                  strokeWidth="1.6"
                />
                {/* Vertical Mullions & Arch Tracery */}
                <line
                  x1={cx}
                  y1="78"
                  x2={cx}
                  y2="430"
                  stroke={daylight ? '#713F12' : '#FBBF24'}
                  strokeWidth="1"
                  opacity="0.65"
                />
                <path
                  d={`M${cx - 58} 210 Q${cx} 165 ${cx + 58} 210`}
                  fill="none"
                  stroke={daylight ? '#4C1D95' : '#C4B5FD'}
                  strokeWidth="1"
                />
              </g>
            ))}

            {/* Distant Cemetery Ridge & Crooked Iron Fence */}
            <path
              d="M0 448 Q320 402 720 434 T1440 418 L1440 520 L0 520 Z"
              fill={daylight ? 'rgba(45, 35, 70, 0.08)' : 'rgba(9, 7, 16, 0.72)'}
            />
          </motion.svg>

          {/* Parallax Layer 2: Gnarled Haunted Witch-Forest Framing Left & Right */}
          <motion.svg
            style={{ y: prefersReduced ? 0 : ritualTreesY }}
            viewBox="0 0 1440 520"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full"
          >
            {/* Left Gnarled Dead Witch Tree */}
            <g
              stroke={daylight ? 'rgba(46, 38, 64, 0.22)' : '#1B152B'}
              strokeLinecap="round"
              fill="none"
            >
              <path d="M56 520 Q72 340 58 210 Q46 132 118 76" strokeWidth="14" />
              <path d="M62 260 Q124 214 186 196" strokeWidth="7" />
              <path d="M58 198 Q18 156 -10 132" strokeWidth="6" />
              <path d="M136 208 Q164 178 196 172" strokeWidth="4" />
            </g>

            {/* Right Gnarled Dead Witch Tree */}
            <g
              stroke={daylight ? 'rgba(46, 38, 64, 0.22)' : '#1B152B'}
              strokeLinecap="round"
              fill="none"
            >
              <path d="M1388 520 Q1368 336 1384 204 Q1396 128 1324 72" strokeWidth="14" />
              <path d="M1378 254 Q1314 208 1252 192" strokeWidth="7" />
              <path d="M1302 204 Q1272 174 1242 168" strokeWidth="4" />
            </g>
          </motion.svg>

          {/* Gliding Bats & Drifting Will-o'-the-Wisp Spirit Flames */}
          {[
            { left: '14%', top: '22%', color: '#FBBF24', dur: 4.8, delay: 0 },
            { left: '83%', top: '28%', color: '#A78BFA', dur: 5.4, delay: 0.9 },
            { left: '24%', top: '76%', color: '#2DD4BF', dur: 5.1, delay: 1.6 },
            { left: '76%', top: '72%', color: '#F59E0B', dur: 4.5, delay: 0.4 },
          ].map((wisp, i) => (
            <motion.div
              key={i}
              animate={
                prefersReduced
                  ? undefined
                  : { y: [-8, -24, -8], x: [-5, 6, -5], opacity: [0.35, 0.85, 0.35] }
              }
              transition={{ duration: wisp.dur, delay: wisp.delay, repeat: Infinity, ease: 'easeInOut' }}
              style={{
                left: wisp.left,
                top: wisp.top,
                backgroundColor: wisp.color,
                boxShadow: `0 0 18px 4px ${wisp.color}`,
              }}
              className="absolute w-2.5 h-2.5 rounded-full"
            />
          ))}

          {/* Rolling Spectral Cemetery Fog */}
          <motion.div
            animate={prefersReduced ? undefined : { x: ['-3%', '3%', '-3%'] }}
            transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute bottom-0 inset-x-[-8%] h-48"
            style={{
              background: daylight
                ? 'radial-gradient(ellipse at 50% 100%, rgba(242, 207, 166, 0.36), transparent 72%)'
                : 'radial-gradient(ellipse at 50% 100%, rgba(139, 92, 246, 0.16), rgba(234, 88, 12, 0.08) 45%, transparent 76%)',
            }}
          />
        </div>

        <div className="relative z-10 max-w-6xl mx-auto">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 28 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{ duration: 0.65, ease: 'easeOut' }}
            className="max-w-2xl mx-auto text-center mb-12 sm:mb-14"
          >
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.24em] text-amber-400 mb-3">
              <Flame className="w-3.5 h-3.5" />
              <span>The Necromancy Ritual</span>
              <Flame className="w-3.5 h-3.5" />
            </div>
            <h2 className="font-gothic text-3xl sm:text-4xl lg:text-[42px] font-bold leading-tight">
              Three Haunted Rites From Buried Diff to Living Code
            </h2>
            <p className="mt-3 text-sm sm:text-base" style={{ color: 'var(--text-secondary)' }}>
              Hover each carved headstone to cast lantern light across the crypt—scroll past the
              gnarled witch-trees and haunted abbey arches.
            </p>
          </motion.div>

          {/* Soul Conduit Connecting Beam (Desktop) */}
          <div className="relative">
            <div
              className="hidden md:block pointer-events-none absolute top-1/2 left-[14%] right-[14%] h-px -translate-y-1/2 z-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(245,158,11,0.45), rgba(139,92,246,0.55), rgba(45,212,191,0.45))',
              }}
              aria-hidden="true"
            />

            <div className="relative z-10 grid grid-cols-1 md:grid-cols-3 gap-6 lg:gap-7">
              {ritualSteps.map((spec, idx) => (
                <TombstoneAltarCard
                  key={spec.roman}
                  spec={spec}
                  index={idx}
                  daylight={daylight}
                  reducedMotion={prefersReduced}
                  onHoverSound={() => {
                    if (soundEnabled) onPlayCue('tick');
                  }}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 3: THE OPERATING SLAB — FRANKENSTEIN CRYPT LAB & GRIMOIRE MCP */}
      {/* ===================================================================== */}
      <section
        ref={slabRef}
        id="autopsy-preview"
        className="relative rounded-[20px] border px-6 py-14 sm:px-10 sm:py-20 lg:px-14 overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: daylight ? 'var(--border-stone)' : 'rgba(45, 212, 191, 0.24)',
        }}
      >
        {/* Rich Gothic Frankenstein Alchemist Crypt Background */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {/* Chiseled Castle Dungeon Stone Masonry Pattern */}
          <svg className="absolute inset-0 w-full h-full" opacity={daylight ? 0.09 : 0.14}>
            <defs>
              <pattern
                id="dungeon-masonry"
                width="96"
                height="48"
                patternUnits="userSpaceOnUse"
              >
                <rect
                  width="96"
                  height="48"
                  fill="none"
                  stroke={daylight ? '#2E2640' : '#6D5E84'}
                  strokeWidth="0.8"
                />
                <line
                  x1="48"
                  y1="0"
                  x2="48"
                  y2="24"
                  stroke={daylight ? '#2E2640' : '#6D5E84'}
                  strokeWidth="0.8"
                />
                <line
                  x1="0"
                  y1="24"
                  x2="96"
                  y2="24"
                  stroke={daylight ? '#2E2640' : '#6D5E84'}
                  strokeWidth="0.8"
                />
                <line
                  x1="24"
                  y1="24"
                  x2="24"
                  y2="48"
                  stroke={daylight ? '#2E2640' : '#6D5E84'}
                  strokeWidth="0.8"
                />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#dungeon-masonry)" />
          </svg>

          {/* Corner Cobwebs */}
          <div className="absolute top-0 left-0 text-rose-300">
            <SectionCobweb />
          </div>
          <div className="absolute top-0 right-0 text-teal-300">
            <SectionCobweb flip />
          </div>

          {/* Ambient Crimson vs Ectoplasm-Teal Laboratory Chamber Glows */}
          <div
            className="absolute -left-20 top-1/4 w-[440px] h-[440px] rounded-full blur-3xl"
            style={{
              opacity: daylight ? 0.22 : 0.32,
              background: 'radial-gradient(circle, rgba(244,63,94,0.48), transparent 70%)',
            }}
          />
          <div
            className="absolute -right-20 top-1/4 w-[440px] h-[440px] rounded-full blur-3xl"
            style={{
              opacity: daylight ? 0.24 : 0.34,
              background: 'radial-gradient(circle, rgba(45,212,191,0.48), transparent 70%)',
            }}
          />

          {/* Parallax Frankenstein Tesla Coils, Hanging Dungeon Chains & Wall Torch Sconces */}
          <motion.svg
            style={{ y: prefersReduced ? 0 : slabBgY }}
            viewBox="0 0 1440 680"
            preserveAspectRatio="xMidYMid slice"
            className="absolute inset-0 w-full h-full"
          >
            {/* Vaulted Crypt Stone Ceiling Arch */}
            <path
              d="M0 0 L1440 0 L1440 130 Q720 34 0 130 Z"
              fill={daylight ? 'rgba(45, 35, 70, 0.06)' : 'rgba(6, 5, 11, 0.68)'}
            />

            {/* Left Hanging Dungeon Chain & Alchemical Flask */}
            <motion.g
              style={{ transformOrigin: '132px 0px' }}
              animate={prefersReduced ? undefined : { rotate: [-2.5, 2.5, -2.5] }}
              transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
              opacity={daylight ? 0.38 : 0.55}
            >
              {[12, 28, 44, 60, 76].map((cy) => (
                <ellipse
                  key={cy}
                  cx="132"
                  cy={cy}
                  rx="4"
                  ry="8"
                  fill="none"
                  stroke="#6D5E84"
                  strokeWidth="2"
                />
              ))}
              {/* Glowing Crimson Specimen Vial */}
              <rect x="126" y="86" width="12" height="8" rx="2" fill="#493E5C" />
              <circle cx="132" cy="112" r="18" fill="rgba(244, 63, 94, 0.28)" stroke="#F43F5E" strokeWidth="1.4" />
              <path d="M116 114 Q132 108 148 114 A16 16 0 0 1 116 114 Z" fill="rgba(244, 63, 94, 0.55)" />
            </motion.g>

            {/* Right Hanging Dungeon Chain & Ectoplasm Vial */}
            <motion.g
              style={{ transformOrigin: '1308px 0px' }}
              animate={prefersReduced ? undefined : { rotate: [2.5, -2.5, 2.5] }}
              transition={{ duration: 5.8, repeat: Infinity, ease: 'easeInOut' }}
              opacity={daylight ? 0.38 : 0.55}
            >
              {[12, 28, 44, 60, 76].map((cy) => (
                <ellipse
                  key={cy}
                  cx="1308"
                  cy={cy}
                  rx="4"
                  ry="8"
                  fill="none"
                  stroke="#6D5E84"
                  strokeWidth="2"
                />
              ))}
              <rect x="1302" y="86" width="12" height="8" rx="2" fill="#493E5C" />
              <circle cx="1308" cy="112" r="18" fill="rgba(45, 212, 191, 0.28)" stroke="#2DD4BF" strokeWidth="1.4" />
              <path d="M1292 114 Q1308 108 1324 114 A16 16 0 0 1 1292 114 Z" fill="rgba(45, 212, 191, 0.58)" />
            </motion.g>

            {/* Left & Right Frankenstein Tesla Spires + Crackling Background Arcs */}
            <g opacity={daylight ? 0.28 : 0.46}>
              {/* Left Tesla Tower */}
              <rect x="38" y="430" width="32" height="190" rx="4" fill="#1A162B" stroke="#493E5C" strokeWidth="1.5" />
              {[454, 474, 494, 514].map((ry) => (
                <ellipse key={ry} cx="54" cy={ry} rx="24" ry="5" fill="none" stroke="#F43F5E" strokeWidth="1.5" />
              ))}
              <circle cx="54" cy="414" r="13" fill="#2A1829" stroke="#FB7185" strokeWidth="1.8" />
              <motion.path
                d="M67 410 L114 388 L98 372 L152 348"
                fill="none"
                stroke="#FDA4AF"
                strokeWidth="2"
                animate={prefersReduced ? undefined : { opacity: [0.15, 0.9, 0.1, 0.75, 0.15] }}
                transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
              />

              {/* Right Tesla Tower */}
              <rect x="1370" y="430" width="32" height="190" rx="4" fill="#132229" stroke="#2D5A62" strokeWidth="1.5" />
              {[454, 474, 494, 514].map((ry) => (
                <ellipse key={ry} cx="1386" cy={ry} rx="24" ry="5" fill="none" stroke="#2DD4BF" strokeWidth="1.5" />
              ))}
              <circle cx="1386" cy="414" r="13" fill="#132E32" stroke="#5EEAD4" strokeWidth="1.8" />
              <motion.path
                d="M1373 410 L1324 384 L1340 368 L1286 344"
                fill="none"
                stroke="#99F6E4"
                strokeWidth="2"
                animate={prefersReduced ? undefined : { opacity: [0.15, 0.95, 0.12, 0.8, 0.15] }}
                transition={{ duration: 2.3, delay: 0.7, repeat: Infinity, ease: 'easeInOut' }}
              />
            </g>
          </motion.svg>

          {/* Drifting Ectoplasm Floor Vapor */}
          <motion.div
            animate={prefersReduced ? undefined : { x: ['3%', '-3%', '3%'] }}
            transition={{ duration: 16, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute bottom-0 inset-x-[-8%] h-44"
            style={{
              background: daylight
                ? 'radial-gradient(ellipse at 50% 100%, rgba(45, 212, 191, 0.16), transparent 72%)'
                : 'radial-gradient(ellipse at 50% 100%, rgba(45, 212, 191, 0.14), rgba(139, 92, 246, 0.08) 48%, transparent 76%)',
            }}
          />
        </div>

        <div className="relative z-10 max-w-6xl mx-auto space-y-8">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 26 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.35 }}
            transition={{ duration: 0.6 }}
            className="flex flex-col lg:flex-row lg:items-end justify-between gap-5"
          >
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.22em] text-teal-400 mb-2">
                <Zap className="w-3.5 h-3.5" />
                <span>The Necromancer&apos;s Operating Slab</span>
              </div>
              <h2 className="font-gothic text-3xl sm:text-4xl font-bold">
                Corpse In. Reanimated TypeScript Out.
              </h2>
            </div>

            {/* Framer Motion Shared-Layout Tombstone Tabs + Cast Spell Trigger */}
            <div className="flex flex-wrap items-center gap-2">
              {SHOWCASE_SAMPLES.map((s) => {
                const active = s.id === activeSample.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => triggerSpell(s.id)}
                    className="relative px-3.5 py-2 rounded-xl border text-xs font-mono transition-colors cursor-pointer overflow-hidden"
                    style={{
                      backgroundColor: active ? undefined : 'var(--bg-slate)',
                      borderColor: active
                        ? 'rgba(245, 158, 11, 0.65)'
                        : 'var(--border-subtle)',
                    }}
                  >
                    {active && (
                      <motion.span
                        layoutId="activeAutopsyRelicPill"
                        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                        className="absolute inset-0 bg-amber-500/15"
                        aria-hidden="true"
                      />
                    )}
                    <span className={`relative z-10 ${active ? 'text-amber-300 font-semibold' : 'opacity-80'}`}>
                      {s.title}
                    </span>
                  </button>
                );
              })}

              <motion.button
                type="button"
                whileHover={prefersReduced ? undefined : { scale: 1.04 }}
                whileTap={prefersReduced ? undefined : { scale: 0.95 }}
                onClick={() => triggerSpell()}
                className="px-3.5 py-2 rounded-xl border border-teal-400/50 bg-teal-500/15 text-teal-300 text-xs font-mono font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Strike Lightning</span>
              </motion.button>
            </div>
          </motion.div>

          {/* Haunted Morgue Dual-Chamber Diff Table */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 34 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.65 }}
            className="relative rounded-2xl border overflow-hidden shadow-2xl"
            style={{
              backgroundColor: 'var(--code-bg)',
              borderColor: daylight ? 'var(--border-stone)' : 'rgba(255, 255, 255, 0.13)',
            }}
          >
            {/* Flash Surge Overlay when Spell Fires */}
            <AnimatePresence>
              {spellCount > 0 && !prefersReduced && (
                <motion.div
                  key={spellCount}
                  initial={{ opacity: 0.55 }}
                  animate={{ opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.75, ease: 'easeOut' }}
                  className="pointer-events-none absolute inset-0 z-20"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 50%, rgba(45, 212, 191, 0.34), rgba(245, 158, 11, 0.14), transparent 72%)',
                  }}
                  aria-hidden="true"
                />
              )}
            </AnimatePresence>

            {/* Epitaph Plaque Bar */}
            <div
              className="px-4 sm:px-6 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 text-xs font-mono"
              style={{
                backgroundColor: 'var(--bg-slate)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2 text-rose-400">
                <Skull className="w-4 h-4 shrink-0" />
                <span>Epitaph: &ldquo;{activeSample.epitaph}&rdquo;</span>
              </div>
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg border border-amber-400/30 bg-amber-500/10 text-amber-300">
                <span>{activeSample.monument}</span>
              </div>
            </div>

            {/* Split Chambers + Center Lightning Conduit Badge */}
            <div className="relative grid grid-cols-1 lg:grid-cols-2 font-mono text-xs leading-6">
              {/* Center Suture Conduit Medallion (Desktop) */}
              <motion.div
                key={`bolt-${spellCount}-${activeSample.id}`}
                initial={prefersReduced ? false : { scale: 0.75, rotate: -25 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 16 }}
                className="hidden lg:flex pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-11 h-11 rounded-full border items-center justify-center shadow-xl"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  borderColor: 'rgba(45, 212, 191, 0.55)',
                  boxShadow: '0 0 28px rgba(45, 212, 191, 0.35)',
                }}
                aria-hidden="true"
              >
                <Zap className="w-4 h-4 text-teal-400" />
              </motion.div>

              {/* Left Chamber: Buried Corpse */}
              <div
                className="p-5 sm:p-6 border-b lg:border-b-0 lg:border-r overflow-x-auto"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: daylight ? 'rgba(136,19,55,0.04)' : 'rgba(244,63,94,0.055)',
                }}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] uppercase tracking-[0.18em] text-rose-400 font-semibold">
                    ⚰ Buried Corpse (Historical Commit)
                  </span>
                  <span className="text-[10px] opacity-60">CommonJS Relic</span>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={`corpse-${activeSample.id}`}
                    initial={prefersReduced ? false : { opacity: 0, x: -12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={prefersReduced ? undefined : { opacity: 0, x: 10 }}
                    transition={{ duration: 0.24 }}
                  >
                    {activeSample.corpse.map((line, idx) => (
                      <motion.div
                        key={idx}
                        initial={prefersReduced ? false : { opacity: 0, x: -8 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.025, duration: 0.2 }}
                        className="flex whitespace-pre"
                      >
                        <span className="w-6 select-none text-rose-400 shrink-0">-</span>
                        <span>{line}</span>
                      </motion.div>
                    ))}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Right Chamber: Resurrected TypeScript */}
              <div
                className="relative p-5 sm:p-6 overflow-x-auto"
                style={{
                  backgroundColor: daylight ? 'rgba(19,78,74,0.05)' : 'rgba(45,212,191,0.06)',
                }}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[11px] uppercase tracking-[0.18em] text-teal-400 font-semibold">
                    ⚡ Reanimated for HEAD (TypeScript)
                  </span>
                  <span className="text-[10px] text-teal-400">git apply --check ✓</span>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={`res-${activeSample.id}-${spellCount}`}
                    initial={prefersReduced ? false : { opacity: 0, x: 12 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={prefersReduced ? undefined : { opacity: 0, x: -10 }}
                    transition={{ duration: 0.26 }}
                  >
                    {activeSample.resurrected.map((line, idx) => (
                      <motion.div
                        key={idx}
                        initial={prefersReduced ? false : { opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.028, duration: 0.22 }}
                        className="flex whitespace-pre"
                      >
                        <span className="w-6 select-none text-teal-400 shrink-0">+</span>
                        <span>{line}</span>
                      </motion.div>
                    ))}
                  </motion.div>
                </AnimatePresence>

                <div className="pointer-events-none absolute bottom-1 right-3 opacity-80">
                  <MiniMushroomCluster />
                </div>
              </div>
            </div>
          </motion.div>

          {/* Haunted Grimoire Kiro MCP Altar */}
          <motion.div
            id="mcp-connect"
            initial={prefersReduced ? false : { opacity: 0, y: 26 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.55 }}
            className="relative rounded-2xl border p-5 sm:p-7 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-slate)',
              borderColor: daylight ? 'var(--border-stone)' : 'rgba(167, 139, 250, 0.3)',
              backgroundImage: daylight
                ? undefined
                : 'radial-gradient(circle at 12% 50%, rgba(139, 92, 246, 0.14), transparent 58%)',
            }}
          >
            <div className="flex items-start sm:items-center gap-4">
              <div className="hidden sm:block shrink-0 -my-2">
                <DrippingCandle scale={0.9} flameColor="#A78BFA" />
              </div>
              <div>
                <div className="text-sm sm:text-base font-gothic font-bold flex flex-wrap items-center gap-2">
                  <Terminal className="w-4 h-4 text-violet-400" />
                  <span>Summon Through the Kiro MCP Grimoire</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] font-mono">
                  {['list_tombstones', 'inspect_corpse', 'resurrect_symbol'].map((tool) => (
                    <span
                      key={tool}
                      className="px-2.5 py-0.5 rounded-md border border-violet-400/30 bg-violet-500/10 text-violet-300"
                    >
                      {tool}
                    </span>
                  ))}
                </div>
                <p className="text-xs mt-2" style={{ color: 'var(--text-secondary)' }}>
                  Bind local <code className="font-mono">stdio</code> inside Kiro IDE or awaken Streamable
                  HTTP on <code className="font-mono">/mcp</code>.
                </p>
              </div>
            </div>

            <motion.button
              type="button"
              whileHover={prefersReduced ? undefined : { scale: 1.03 }}
              whileTap={prefersReduced ? undefined : { scale: 0.96 }}
              onClick={copyMcpCmd}
              className="h-11 inline-flex items-center gap-2.5 px-4 rounded-xl border text-xs font-mono transition-colors cursor-pointer shrink-0 shadow-md"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: copiedMcp ? 'rgba(45, 212, 191, 0.6)' : 'var(--border-stone)',
              }}
            >
              <span>{MCP_CMD}</span>
              {copiedMcp ? (
                <Check className="w-3.5 h-3.5 text-teal-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 opacity-70" />
              )}
            </motion.button>
          </motion.div>
        </div>
      </section>

      {/* ===================================================================== */}
      {/* SECTION 4: WROUGHT-IRON CEMETERY GATES, SWINGING LANTERNS & FOOTER    */}
      {/* ===================================================================== */}
      <footer
        ref={gatesRef}
        className="group relative rounded-[20px] border px-6 pt-14 pb-8 sm:px-10 sm:pt-16 lg:px-14 overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: daylight ? 'var(--border-stone)' : 'rgba(245, 158, 11, 0.26)',
          backgroundImage: daylight
            ? 'radial-gradient(circle at 50% 0%, rgba(251, 191, 36, 0.16), transparent 65%)'
            : 'radial-gradient(circle at 50% 15%, rgba(234, 88, 12, 0.18), rgba(139, 92, 246, 0.08) 48%, transparent 74%)',
        }}
      >
        {/* Corner Cobwebs */}
        <div className="pointer-events-none absolute top-0 left-0 text-amber-300" aria-hidden="true">
          <SectionCobweb />
        </div>
        <div className="pointer-events-none absolute top-0 right-0 text-amber-300" aria-hidden="true">
          <SectionCobweb flip />
        </div>

        {/* Swinging Cemetery Gate Lanterns */}
        <div className="pointer-events-none absolute top-0 left-[12%] sm:left-[18%] z-10">
          <SwingingGateLantern reducedMotion={prefersReduced} />
        </div>
        <div className="pointer-events-none absolute top-0 right-[12%] sm:right-[18%] z-10">
          <SwingingGateLantern reducedMotion={prefersReduced} delay={1.1} />
        </div>

        {/* Ornate Scroll-Parting Wrought-Iron Gates Silhouette in Backdrop */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-14 h-52 flex items-end justify-center overflow-hidden opacity-30"
          aria-hidden="true"
        >
          {/* Left Wrought-Iron Gate Wing */}
          <motion.svg
            style={{ x: prefersReduced ? 0 : leftGateX }}
            viewBox="0 0 260 180"
            className="w-60 sm:w-72 h-44"
          >
            <rect x="8" y="20" width="22" height="160" fill="#1F1A30" />
            <polygon points="6,20 19,4 32,20" fill="#2B2440" />
            <path d="M30 56 Q140 52 248 26 L248 176 L30 176 Z" fill="none" stroke="#3B3154" strokeWidth="3" />
            {[54, 82, 110, 138, 166, 194, 222].map((x, i) => (
              <g key={x}>
                <line x1={x} y1={52 - i * 3} x2={x} y2="176" stroke="#3B3154" strokeWidth="2.4" />
                <polygon points={`${x - 4},${52 - i * 3} ${x},${41 - i * 3} ${x + 4},${52 - i * 3}`} fill="#4E406E" />
              </g>
            ))}
          </motion.svg>

          {/* Right Wrought-Iron Gate Wing */}
          <motion.svg
            style={{ x: prefersReduced ? 0 : rightGateX }}
            viewBox="0 0 260 180"
            className="w-60 sm:w-72 h-44 -scale-x-100"
          >
            <rect x="8" y="20" width="22" height="160" fill="#1F1A30" />
            <polygon points="6,20 19,4 32,20" fill="#2B2440" />
            <path d="M30 56 Q140 52 248 26 L248 176 L30 176 Z" fill="none" stroke="#3B3154" strokeWidth="3" />
            {[54, 82, 110, 138, 166, 194, 222].map((x, i) => (
              <g key={x}>
                <line x1={x} y1={52 - i * 3} x2={x} y2="176" stroke="#3B3154" strokeWidth="2.4" />
                <polygon points={`${x - 4},${52 - i * 3} ${x},${41 - i * 3} ${x + 4},${52 - i * 3}`} fill="#4E406E" />
              </g>
            ))}
          </motion.svg>
        </div>

        {/* Carved Jack-o'-Lantern Guardians Flanking the Gates */}
        <svg
          viewBox="0 0 120 96"
          className="halloween-lantern-flicker pointer-events-none hidden sm:block absolute bottom-16 left-8 w-20 h-16 opacity-90"
          aria-hidden="true"
        >
          <ellipse cx="60" cy="64" rx="52" ry="26" fill="rgba(245, 158, 11, 0.18)" />
          <path d="M57 28 Q54 14 64 9 L68 13 Q60 19 63 29 Z" fill="#3F2E1E" />
          <ellipse cx="42" cy="60" rx="22" ry="28" fill="#C2410C" />
          <ellipse cx="78" cy="60" rx="22" ry="28" fill="#C2410C" />
          <ellipse cx="60" cy="60" rx="25" ry="30" fill="#EA580C" />
          <polygon points="39,49 53,54 42,61" fill="#FEF08A" />
          <polygon points="81,49 67,54 78,61" fill="#FEF08A" />
          <path d="M36 70 Q60 86 84 70 L76 73 L70 79 L60 73 L50 79 L44 73 Z" fill="#FEF08A" />
        </svg>

        <div className="pointer-events-none hidden sm:block absolute bottom-16 right-8">
          <MiniMushroomCluster />
        </div>

        {/* Main Gate CTA Content */}
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 28 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.65 }}
          className="relative z-10 max-w-3xl mx-auto text-center flex flex-col items-center py-4"
        >
          <span className="text-xs font-mono uppercase tracking-[0.24em] text-amber-400 mb-2">
            Beyond the Iron Gates
          </span>
          <h2 className="font-gothic text-3xl sm:text-4xl lg:text-[44px] font-bold leading-tight">
            Step Into the Codebase Cemetery
          </h2>
          <p className="text-sm sm:text-base mt-3 max-w-xl" style={{ color: 'var(--text-secondary)' }}>
            Link your GitHub repository above to summon its dead functions, or walk straight through
            the open gates into the live necromancy studio.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
            <motion.button
              type="button"
              whileHover={prefersReduced ? undefined : { scale: 1.04, y: -2 }}
              whileTap={prefersReduced ? undefined : { scale: 0.97 }}
              onClick={onFocusHeroInput}
              className="h-12 inline-flex items-center gap-2.5 px-6 rounded-xl border text-sm font-medium transition-colors cursor-pointer shadow-lg"
              style={{
                backgroundColor: 'var(--bg-slate)',
                borderColor: 'var(--border-stone)',
              }}
            >
              <Github className="w-4 h-4 text-amber-400" />
              <span>Summon a GitHub Repo</span>
            </motion.button>

            <motion.div
              whileHover={prefersReduced ? undefined : { scale: 1.04, y: -2 }}
              whileTap={prefersReduced ? undefined : { scale: 0.97 }}
            >
              <Link
                href="/dashboard"
                className="h-12 inline-flex items-center gap-2 px-6 rounded-xl text-sm font-semibold text-black bg-amber-400 hover:bg-amber-300 transition-colors shadow-lg"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </motion.div>
          </div>
        </motion.div>

        {/* Bottom Epitaph Bar */}
        <div
          className="relative z-10 max-w-6xl mx-auto mt-10 pt-5 border-t flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono"
          style={{
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <NecromancerLogo size={22} />
            <span className="font-gothic font-bold text-current">GitNecromancer</span>
            <span>· Kiroween 2026 · MIT License</span>
          </div>

          <div className="flex items-center gap-5">
            <Link href="/dashboard" className="hover:text-amber-400 transition-colors">
              /dashboard
            </Link>
            <a
              href="https://github.com/andrewanuga/GitNecromancer"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 hover:text-amber-400 transition-colors"
            >
              <span>GitHub</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </footer>
    </>
  );
}
