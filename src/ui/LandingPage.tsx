'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  Github,
  KeyRound,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { parseGitHubRepoInput } from '@/core/gitMiner';
import { GothicSoundscape } from '@/core/soundscape';
import { HalloweenSections } from './HalloweenSections';
import { NecromancerLogo } from './NecromancerLogo';

interface BatFlightSpec {
  id: number;
  top: string;
  scale: number;
  duration: string;
  delay: string;
  flap: string;
  arc: string;
  opacity: number;
}

// 18 staggered bats with negative delays so the sky is immediately populated on load
const BAT_FLOCK: ReadonlyArray<BatFlightSpec> = [
  { id: 1, top: '7%', scale: 0.95, duration: '19s', delay: '-2s', flap: '0.36s', arc: '-28px', opacity: 0.82 },
  { id: 2, top: '12%', scale: 0.65, duration: '24s', delay: '-9s', flap: '0.44s', arc: '-42px', opacity: 0.58 },
  { id: 3, top: '16%', scale: 1.15, duration: '16s', delay: '-14s', flap: '0.32s', arc: '22px', opacity: 0.88 },
  { id: 4, top: '9%', scale: 0.52, duration: '28s', delay: '-5s', flap: '0.48s', arc: '-18px', opacity: 0.46 },
  { id: 5, top: '21%', scale: 0.85, duration: '21s', delay: '-18s', flap: '0.39s', arc: '-36px', opacity: 0.72 },
  { id: 6, top: '14%', scale: 0.74, duration: '22s', delay: '-11s', flap: '0.41s', arc: '30px', opacity: 0.64 },
  { id: 7, top: '26%', scale: 1.05, duration: '17s', delay: '-6s', flap: '0.34s', arc: '-24px', opacity: 0.78 },
  { id: 8, top: '6%', scale: 0.58, duration: '26s', delay: '-21s', flap: '0.46s', arc: '16px', opacity: 0.5 },
  { id: 9, top: '19%', scale: 0.9, duration: '20s', delay: '-1s', flap: '0.37s', arc: '-44px', opacity: 0.75 },
  { id: 10, top: '31%', scale: 0.68, duration: '23s', delay: '-15s', flap: '0.43s', arc: '26px', opacity: 0.55 },
  { id: 11, top: '11%', scale: 1.22, duration: '15s', delay: '-8s', flap: '0.31s', arc: '-30px', opacity: 0.86 },
  { id: 12, top: '24%', scale: 0.6, duration: '25s', delay: '-19s', flap: '0.45s', arc: '-20px', opacity: 0.52 },
  { id: 13, top: '17%', scale: 0.8, duration: '18.5s', delay: '-4s', flap: '0.38s', arc: '34px', opacity: 0.68 },
  { id: 14, top: '29%', scale: 0.92, duration: '19.5s', delay: '-12s', flap: '0.35s', arc: '-38px', opacity: 0.74 },
  { id: 15, top: '8%', scale: 0.7, duration: '22.5s', delay: '-16s', flap: '0.42s', arc: '19px', opacity: 0.6 },
  { id: 16, top: '35%', scale: 0.56, duration: '27s', delay: '-7s', flap: '0.49s', arc: '-26px', opacity: 0.45 },
  { id: 17, top: '13%', scale: 1.0, duration: '17.5s', delay: '-13s', flap: '0.33s', arc: '-32px', opacity: 0.8 },
  { id: 18, top: '22%', scale: 0.64, duration: '24.5s', delay: '-22s', flap: '0.44s', arc: '24px', opacity: 0.56 },
];

/**
 * Plays a short procedural Halloween gothic bell / bat-flutter harmonic cue via Web Audio API
 * when audio is enabled by the user (zero external MP3 dependencies).
 */
function playRitualCue(kind: 'awaken' | 'tick') {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.connect(ctx.destination);

    if (kind === 'awaken') {
      // Deep D-minor gothic bell chord (D3 + F3 + A4)
      const freqs = [146.83, 174.61, 440.0];
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.12, now + 0.06);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);

      for (const f of freqs) {
        const osc = ctx.createOscillator();
        osc.type = f > 300 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, now);
        osc.connect(master);
        osc.start(now);
        osc.stop(now + 2.5);
      }
      window.setTimeout(() => ctx.close().catch(() => {}), 2700);
    } else {
      // Subtle low stone-crypt click harmonic
      master.gain.setValueAtTime(0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.05, now + 0.015);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(293.66, now);
      osc.frequency.exponentialRampToValueAtTime(196.0, now + 0.25);
      osc.connect(master);
      osc.start(now);
      osc.stop(now + 0.3);
      window.setTimeout(() => ctx.close().catch(() => {}), 400);
    }
  } catch {
    // Ignore audio context restrictions
  }
}

function CornerCobweb({ flip = false }: { flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={`pointer-events-none w-24 h-24 sm:w-32 sm:h-32 opacity-25 ${
        flip ? '-scale-x-100' : ''
      }`}
      aria-hidden="true"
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
  );
}

function FlyingBat({ spec }: { spec: BatFlightSpec }) {
  return (
    <div
      className="halloween-bat-flight pointer-events-none absolute left-0"
      style={
        {
          top: spec.top,
          '--bat-scale': spec.scale,
          '--bat-duration': spec.duration,
          '--bat-delay': spec.delay,
          '--bat-arc': spec.arc,
          '--bat-opacity': spec.opacity,
        } as React.CSSProperties
      }
    >
      <svg
        viewBox="0 0 48 24"
        className="halloween-bat-wings w-9 h-5"
        style={{ '--flap-speed': spec.flap } as React.CSSProperties}
      >
        <path
          d="M24 13 C21 9, 14 4, 2 7 C7 11, 9 14, 8 18 C13 15, 17 16, 20 19 L24 16 L28 19 C31 16, 35 15, 40 18 C39 14, 41 11, 46 7 C34 4, 27 9, 24 13 Z"
          fill="#1B162A"
          stroke="rgba(245, 158, 11, 0.28)"
          strokeWidth="0.8"
        />
        {/* Tiny bat ears & glowing amber eyes */}
        <polygon points="22,12 23,8 24,11" fill="#1B162A" />
        <polygon points="26,12 25,8 24,11" fill="#1B162A" />
        <circle cx="23" cy="12.5" r="0.7" fill="#FBBF24" />
        <circle cx="25" cy="12.5" r="0.7" fill="#FBBF24" />
      </svg>
    </div>
  );
}

export function LandingPage() {
  const router = useRouter();
  const [daylight, setDaylight] = useState(false);
  const [orbitDeg, setOrbitDeg] = useState(0);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const soundscapeRef = useRef<GothicSoundscape | null>(null);
  const heroInputRef = useRef<HTMLInputElement | null>(null);
  const heroRef = useRef<HTMLElement | null>(null);

  const [repoInput, setRepoInput] = useState('');
  const [patInput, setPatInput] = useState('');
  const [showPat, setShowPat] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDaylight(true);
      setOrbitDeg(180);
    }
    soundscapeRef.current = new GothicSoundscape();
    return () => {
      soundscapeRef.current?.stop();
    };
  }, []);

  const handleToggleDaylight = () => {
    setDaylight((d) => !d);
    setOrbitDeg((deg) => deg + 180);
    if (soundEnabled) playRitualCue('tick');
  };

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', daylight ? 'daylight' : 'crypt');
  }, [daylight]);

  // Parallax: expose scroll offset to the hero as --hero-scroll (rAF-throttled, skipped for reduced motion)
  useEffect(() => {
    const el = heroRef.current;
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = Math.min(Math.max(window.scrollY, 0), window.innerHeight * 1.25);
      el.style.setProperty('--hero-scroll', y.toFixed(1));
    };
    const onScroll = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  const handleToggleSound = () => {
    if (!soundscapeRef.current) return;
    const active = soundscapeRef.current.toggle();
    setSoundEnabled(active);
    if (active) {
      playRitualCue('awaken');
    }
  };

  const handleConnectGitHub = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseGitHubRepoInput(repoInput);
    if (!parsed) {
      setInputError('Enter a GitHub repository like "owner/repo" or https://github.com/owner/repo');
      return;
    }
    setInputError(null);
    if (soundEnabled) playRitualCue('awaken');

    if (typeof window !== 'undefined') {
      if (patInput.trim()) {
        window.sessionStorage.setItem('necromancer_pending_pat', patInput.trim());
      } else {
        window.sessionStorage.removeItem('necromancer_pending_pat');
      }
    }

    router.push(`/studio?repo=${encodeURIComponent(`${parsed.owner}/${parsed.repo}`)}`);
  };

  return (
    <div
      className="theme-fade min-h-dvh w-full p-[10px] space-y-[10px]"
      style={{
        backgroundColor: 'var(--bg-crypt)',
        color: 'var(--text-primary)',
      }}
    >
      {/* ===================================================================== */}
      {/* SECTION 1: FULL-SCREEN FRAMED HALLOWEEN HERO (10px margin, 20px radius) */}
      {/* ===================================================================== */}
      <section
        ref={heroRef}
        aria-label="GitNecromancer Hero"
        className="relative w-full min-h-[calc(100dvh-20px)] rounded-[20px] border overflow-hidden flex flex-col justify-between px-6 py-5 sm:px-10 sm:py-7 lg:px-14 lg:py-8 shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: daylight ? 'var(--border-stone)' : 'rgba(245, 158, 11, 0.18)',
        }}
      >
        {/* Night / Day sky layers — cross-fade when toggling Daylight */}
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          <div
            className="absolute inset-0 transition-opacity duration-1000 ease-in-out"
            style={{
              opacity: daylight ? 0 : 1,
              background: 'linear-gradient(to bottom, #07060d 0%, #0d0a18 55%, #150d1c 100%)',
            }}
          />
          <div
            className="absolute inset-0 transition-opacity duration-1000 ease-in-out"
            style={{
              opacity: daylight ? 1 : 0,
              background:
                'linear-gradient(to bottom, #b9d3ea 0%, #dde4f0 40%, #f4e6d4 74%, #f2cfa6 100%)',
            }}
          />
        </div>

        {/* Giant edge-to-edge GitNecromancer watermark (subtle, slow parallax) */}
        <div
          className="pointer-events-none select-none absolute inset-x-0 top-[14%] flex justify-center overflow-hidden z-[1] will-change-transform"
          style={{ transform: 'translate3d(0, calc(var(--hero-scroll, 0) * 0.3px), 0)' }}
          aria-hidden="true"
        >
          <span
            className="font-gothic font-extrabold uppercase whitespace-nowrap leading-[0.85] tracking-[-0.02em] text-[12.5vw]"
            style={{
              color: daylight ? 'rgba(17, 13, 27, 0.05)' : 'rgba(251, 191, 36, 0.055)',
              WebkitTextStroke: daylight
                ? '1px rgba(17, 13, 27, 0.08)'
                : '1px rgba(255, 237, 213, 0.09)',
              maskImage: 'linear-gradient(to bottom, black 35%, transparent 100%)',
              WebkitMaskImage: 'linear-gradient(to bottom, black 35%, transparent 100%)',
            }}
          >
            GitNecromancer
          </span>
        </div>

        {/* Deep Halloween Atmosphere (kept in both modes): Cobwebs, Moon/Sun, Bats, Mushrooms & Jack-o'-Lanterns */}
        {(
          <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
            {/* Corner Cobwebs */}
            <div className="absolute top-0 left-0 text-violet-300">
              <CornerCobweb />
            </div>
            <div className="absolute top-0 right-0 text-amber-300">
              <CornerCobweb flip />
            </div>

            {/* Sky Glow: blood-harvest at night, warm sun haze by day */}
            <div
              className="absolute -top-28 left-1/2 -translate-x-1/2 w-[780px] h-[460px] rounded-full blur-3xl transition-opacity duration-1000"
              style={{
                opacity: daylight ? 0 : 0.4,
                background:
                  'radial-gradient(circle, rgba(234, 88, 12, 0.32) 0%, rgba(225, 29, 72, 0.18) 38%, rgba(139, 92, 246, 0.16) 64%, rgba(11, 10, 16, 0) 80%)',
              }}
            />
            <div
              className="absolute -top-28 left-1/2 -translate-x-1/2 w-[780px] h-[460px] rounded-full blur-3xl transition-opacity duration-1000"
              style={{
                opacity: daylight ? 0.55 : 0,
                background:
                  'radial-gradient(circle, rgba(255, 255, 255, 0.7) 0%, rgba(253, 230, 138, 0.35) 40%, rgba(255, 255, 255, 0) 78%)',
              }}
            />

            {/* Parallax + Celestial Orbital Wheel: Moon sets & Sun rises in a sweeping arc across the sky */}
            <div
              className="absolute inset-0 will-change-transform"
              style={{ transform: 'translate3d(0, calc(var(--hero-scroll, 0) * 0.6px), 0)' }}
            >
              <div
                className="absolute left-1/2 bottom-[-106vmin] w-[150vmin] h-[150vmin] rounded-full will-change-transform"
                style={{
                  transform: `translate3d(-50%, 0, 0) rotate(${orbitDeg}deg)`,
                  transition: 'transform 1450ms cubic-bezier(0.22, 1, 0.36, 1)',
                }}
              >
                {/* Harvest Blood Moon (0deg zenith at night — arcs westward to set on Daylight toggle) */}
                <div
                  className="absolute top-0 left-1/2 w-[60vmin] h-[60vmin] rounded-full will-change-transform"
                  style={{
                    opacity: daylight ? 0.15 : 1,
                    transform: `translate3d(-50%, 0, 0) rotate(${-orbitDeg}deg)`,
                    transition:
                      'transform 1450ms cubic-bezier(0.22, 1, 0.36, 1), opacity 950ms ease-in-out',
                    background:
                      'radial-gradient(circle at 42% 38%, rgba(254, 215, 170, 0.58) 0%, rgba(251, 146, 60, 0.44) 34%, rgba(194, 65, 12, 0.32) 62%, rgba(124, 45, 18, 0.18) 78%, rgba(124, 45, 18, 0) 100%)',
                    boxShadow:
                      '0 0 120px 30px rgba(234, 88, 12, 0.18), 0 0 260px 80px rgba(225, 29, 72, 0.08)',
                  }}
                >
                  {/* Gently rotating lunar surface craters */}
                  <div
                    className="absolute inset-0 rounded-full"
                    style={{
                      transform: `rotate(${orbitDeg * 0.35}deg)`,
                      transition: 'transform 1450ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    <span className="absolute top-[22%] left-[30%] w-[11%] h-[11%] rounded-full bg-orange-900/25" />
                    <span className="absolute top-[40%] left-[58%] w-[15%] h-[15%] rounded-full bg-orange-900/20" />
                    <span className="absolute top-[58%] left-[36%] w-[8%] h-[8%] rounded-full bg-orange-900/20" />
                    <span className="absolute top-[30%] left-[70%] w-[6%] h-[6%] rounded-full bg-orange-900/15" />
                  </div>
                </div>

                {/* Pale Autumn Sun (180deg opposite — rises from the eastern horizon and arcs up on Daylight toggle) */}
                <div
                  className="absolute bottom-0 left-1/2 w-[60vmin] h-[60vmin] rounded-full will-change-transform"
                  style={{
                    opacity: daylight ? 1 : 0.12,
                    transform: `translate3d(-50%, 0, 0) rotate(${-orbitDeg}deg)`,
                    transition:
                      'transform 1450ms cubic-bezier(0.22, 1, 0.36, 1), opacity 950ms ease-in-out',
                    background:
                      'radial-gradient(circle at 50% 44%, rgba(255, 253, 240, 0.98) 0%, rgba(253, 224, 71, 0.68) 28%, rgba(251, 146, 60, 0.34) 56%, rgba(251, 146, 60, 0) 76%)',
                    boxShadow: '0 0 160px 52px rgba(253, 224, 71, 0.28)',
                  }}
                >
                  {/* Rotating solar corona ring */}
                  <svg
                    viewBox="0 0 200 200"
                    className="absolute inset-[-10%] w-[120%] h-[120%] opacity-45"
                    style={{
                      transform: `rotate(${orbitDeg * 0.55}deg)`,
                      transition: 'transform 1450ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  >
                    <circle
                      cx="100"
                      cy="100"
                      r="74"
                      fill="none"
                      stroke="rgba(254, 240, 138, 0.55)"
                      strokeWidth="1.4"
                      strokeDasharray="8 14"
                    />
                    <circle
                      cx="100"
                      cy="100"
                      r="86"
                      fill="none"
                      stroke="rgba(251, 146, 60, 0.35)"
                      strokeWidth="1"
                      strokeDasharray="3 18"
                    />
                  </svg>
                </div>
              </div>
            </div>

            {/* Spooky Carved Jack-o'-Lantern in front of the moon */}
            <svg
              viewBox="0 0 200 180"
              className="halloween-lantern-flicker absolute bottom-6 sm:bottom-8 left-[18%] sm:left-[24%] w-24 sm:w-32 lg:w-36 z-[2]"
            >
              <ellipse cx="100" cy="112" rx="96" ry="60" fill="rgba(245, 158, 11, 0.16)" />
              {/* Stem */}
              <path d="M96 52 Q92 30 106 18 L112 24 Q102 34 106 54 Z" fill="#3F2E1E" />
              {/* Ribbed pumpkin body */}
              <ellipse cx="62" cy="112" rx="38" ry="54" fill="#C2410C" />
              <ellipse cx="138" cy="112" rx="38" ry="54" fill="#C2410C" />
              <ellipse cx="100" cy="112" rx="44" ry="58" fill="#EA580C" />
              <path d="M100 56 Q88 112 100 168 M100 56 Q112 112 100 168" stroke="#9A3412" strokeWidth="2" fill="none" />
              {/* Evil slanted eyes */}
              <polygon points="58,92 86,100 64,114" fill="#FEF08A" />
              <polygon points="142,92 114,100 136,114" fill="#FEF08A" />
              {/* Triangle nose */}
              <polygon points="100,112 92,128 108,128" fill="#FDE047" />
              {/* Jagged fanged grin */}
              <path
                d="M48 134 Q100 168 152 134 L140 138 L134 148 L124 142 L114 154 L104 144 L96 144 L86 154 L76 142 L66 148 L60 138 Z"
                fill="#FEF08A"
              />
            </svg>

            {/* Animated Flock of 18 Flying Bats */}
            {BAT_FLOCK.map((bat) => (
              <FlyingBat key={bat.id} spec={bat} />
            ))}

            {/* Low Drifting Mist: dark ectoplasm at night, pale fog by day */}
            <div
              className="absolute bottom-0 inset-x-0 h-60 transition-opacity duration-1000"
              style={{
                opacity: daylight ? 0 : 0.55,
                background:
                  'linear-gradient(to top, rgba(6, 5, 10, 0.98) 12%, rgba(139, 92, 246, 0.13) 55%, rgba(11, 10, 16, 0) 100%)',
              }}
            />
            <div
              className="absolute bottom-0 inset-x-0 h-60 transition-opacity duration-1000"
              style={{
                opacity: daylight ? 0.7 : 0,
                background:
                  'linear-gradient(to top, rgba(255, 255, 255, 0.85) 10%, rgba(255, 247, 237, 0.4) 55%, rgba(255, 255, 255, 0) 100%)',
              }}
            />

            {/* Floating Bioluminescent Mushroom Spores */}
            {[
              { left: '9%', bottom: '74px', color: '#A78BFA', dur: '4.4s', delay: '-1s' },
              { left: '12%', bottom: '62px', color: '#2DD4BF', dur: '5.6s', delay: '-3s' },
              { left: '16%', bottom: '56px', color: '#FBBF24', dur: '4.9s', delay: '-2s' },
              { left: '84%', bottom: '68px', color: '#2DD4BF', dur: '5.2s', delay: '-0.5s' },
              { left: '88%', bottom: '78px', color: '#A78BFA', dur: '4.6s', delay: '-2.5s' },
              { left: '91%', bottom: '58px', color: '#F59E0B', dur: '5.8s', delay: '-4s' },
            ].map((sp, idx) => (
              <span
                key={idx}
                className="halloween-spore-float absolute w-1.5 h-1.5 rounded-full"
                style={
                  {
                    left: sp.left,
                    bottom: sp.bottom,
                    backgroundColor: sp.color,
                    boxShadow: `0 0 8px ${sp.color}`,
                    '--spore-duration': sp.dur,
                    '--spore-delay': sp.delay,
                  } as React.CSSProperties
                }
              />
            ))}

            {/* Deep Halloween Graveyard Horizon: Gnarled Trees, Tombstones, Glowing Mushrooms & Jack-o'-Lanterns */}
            <svg
              viewBox="0 0 1440 240"
              className="absolute bottom-0 inset-x-0 w-full h-40 sm:h-48"
              preserveAspectRatio="none"
            >
              {/* Distant Haunted Hills */}
              <path
                d="M0 192 Q260 148 540 182 T1060 172 T1440 188 L1440 240 L0 240 Z"
                fill="#0A0912"
              />

              {/* Left Gnarled Witch Tree */}
              <path
                d="M84 214 L90 124 L52 84 M90 138 L128 102 M68 100 L44 96 M112 116 L138 112"
                stroke="#191528"
                strokeWidth="5"
                strokeLinecap="round"
                fill="none"
              />

              {/* Left Bioluminescent Mushroom Cluster (Violet & Teal Witch Caps) */}
              <g>
                {/* Glow Halo */}
                <ellipse cx="146" cy="204" rx="32" ry="12" fill="rgba(167, 139, 250, 0.16)" />
                {/* Tall Violet Mushroom */}
                <path d="M138 212 Q140 192 137 182" stroke="#D8B4FE" strokeWidth="3.2" strokeLinecap="round" fill="none" />
                <path d="M122 184 Q138 162 154 184 Z" fill="#7C3AED" />
                <circle cx="133" cy="177" r="1.8" fill="#F3E8FF" />
                <circle cx="142" cy="175" r="1.5" fill="#F3E8FF" />
                {/* Medium Teal Mushroom */}
                <path d="M158 213 Q160 199 157 191" stroke="#99F6E4" strokeWidth="2.5" strokeLinecap="round" fill="none" />
                <path d="M146 193 Q158 176 170 193 Z" fill="#0D9488" />
                <circle cx="155" cy="187" r="1.4" fill="#CCFBF1" />
                <circle cx="162" cy="189" r="1.2" fill="#CCFBF1" />
                {/* Small Amber Toadstool */}
                <path d="M124 214 L124 201" stroke="#FDE68A" strokeWidth="2" strokeLinecap="round" />
                <path d="M116 202 Q124 190 132 202 Z" fill="#D97706" />
              </g>

              {/* Left Tombstone & Glowing Carved Jack-o'-Lantern */}
              <path d="M204 210 L204 172 A14 14 0 0 1 232 172 L232 210 Z" fill="#161324" />
              <path d="M218 178 L218 192 M212 183 L224 183" stroke="#2D2646" strokeWidth="2" />
              <g className="halloween-lantern-flicker">
                <ellipse cx="256" cy="204" rx="18" ry="11" fill="#EA580C" fillOpacity="0.85" />
                <ellipse cx="256" cy="204" rx="26" ry="15" fill="rgba(245, 158, 11, 0.18)" />
                <path d="M254 192 L257 187" stroke="#3F2E1E" strokeWidth="2.5" strokeLinecap="round" />
                {/* Scary carved eyes & grin */}
                <polygon points="249,201 252,197 254,201" fill="#FEF08A" />
                <polygon points="258,201 260,197 263,201" fill="#FEF08A" />
                <path d="M249 206 Q256 211 263 206" stroke="#FEF08A" strokeWidth="1.8" fill="none" />
              </g>

              {/* Right Mausoleum, Obelisk & Iron Fence */}
              <polygon points="1164,210 1171,142 1178,142 1185,210" fill="#171427" />
              <polygon points="1171,142 1174.5,128 1178,142" fill="#171427" />
              <polygon points="1216,170 1250,150 1284,170" fill="#161325" />
              <rect x="1222" y="170" width="56" height="40" fill="#120F1E" />
              <rect x="1247" y="182" width="6" height="18" fill="#F59E0B" fillOpacity="0.55" />

              {/* Right Bioluminescent Mushroom Cluster & Ember Pumpkin */}
              <g>
                <ellipse cx="1316" cy="206" rx="34" ry="12" fill="rgba(45, 212, 191, 0.16)" />
                {/* Tall Teal Witch-Hat Mushroom */}
                <path d="M1310 214 Q1307 192 1312 180" stroke="#99F6E4" strokeWidth="3" strokeLinecap="round" fill="none" />
                <path d="M1294 183 Q1312 158 1328 183 Z" fill="#0F766E" />
                <circle cx="1308" cy="174" r="1.7" fill="#CCFBF1" />
                <circle cx="1317" cy="178" r="1.4" fill="#CCFBF1" />
                {/* Violet Companion Mushroom */}
                <path d="M1332 214 Q1335 198 1333 190" stroke="#DDD6FE" strokeWidth="2.4" strokeLinecap="round" fill="none" />
                <path d="M1321 191 Q1333 174 1345 191 Z" fill="#6D28D9" />
                <circle cx="1330" cy="185" r="1.4" fill="#F3E8FF" />
              </g>

              {/* Right Gnarled Dead Tree */}
              <path
                d="M1374 214 L1368 126 L1402 88 M1370 140 L1336 108 M1388 102 L1412 98"
                stroke="#191528"
                strokeWidth="5"
                strokeLinecap="round"
                fill="none"
              />

              {/* Foreground Dark Crypt Soil */}
              <path
                d="M0 208 Q360 194 720 210 T1440 204 L1440 240 L0 240 Z"
                fill="#06050A"
              />
            </svg>
          </div>
        )}

        {/* Top Header Inside Hero Frame */}
        <header className="relative z-20 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <NecromancerLogo size={34} />
            <span className="font-gothic text-base sm:text-lg font-bold tracking-[0.06em]">
              GitNecromancer
            </span>
          </div>

          <nav
            className="hidden lg:flex items-center gap-6 text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            <a href="#ritual" className="hover:text-amber-400 transition-colors">
              How It Works
            </a>
            <a href="#autopsy-preview" className="hover:text-amber-400 transition-colors">
              Live Autopsy
            </a>
            <a href="#mcp-connect" className="hover:text-amber-400 transition-colors">
              Kiro MCP
            </a>
          </nav>

          <div className="flex items-center gap-2">
            {/* Prominent Halloween Soundscape Toggle */}
            <button
              type="button"
              onClick={handleToggleSound}
              aria-pressed={soundEnabled}
              title={
                soundEnabled
                  ? 'Mute haunted wind & cathedral chimes'
                  : 'Enable haunted Halloween wind & chimes'
              }
              className={`h-9 inline-flex items-center gap-2 px-3.5 rounded-xl border text-xs font-medium transition-all cursor-pointer ${
                soundEnabled
                  ? 'border-amber-400/60 bg-amber-500/15 text-amber-300 shadow-sm'
                  : 'hover:border-amber-400/40'
              }`}
              style={
                soundEnabled
                  ? undefined
                  : {
                      backgroundColor: 'var(--bg-slate)',
                      borderColor: 'var(--border-subtle)',
                    }
              }
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>Sound On</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5 opacity-70" />
                  <span>Crypt Sound</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleToggleDaylight}
              aria-pressed={daylight}
              className="h-9 px-3 rounded-xl border text-xs font-medium transition-colors cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-slate)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {daylight ? 'Crypt Mode' : 'Daylight'}
            </button>

            <Link
              href="/dashboard"
              className="h-9 inline-flex items-center gap-1.5 px-4 rounded-xl border text-xs font-semibold transition-colors hover:border-amber-400/50"
              style={{
                backgroundColor: 'var(--bg-slate)',
                borderColor: 'var(--border-stone)',
              }}
            >
              <span>Dashboard</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </header>

        {/* Centered Hero Content + Direct GitHub Connect Input */}
        <div className="relative z-20 my-auto py-8 max-w-3xl mx-auto w-full text-center flex flex-col items-center">
          <h1 className="font-gothic text-4xl sm:text-5xl md:text-6xl lg:text-[64px] font-bold tracking-tight leading-[1.07]">
            Summon Your Repo&apos;s{' '}
            <span
              className="block sm:inline"
              style={{ color: daylight ? 'var(--accent-gold)' : '#FBBF24' }}
            >
              Hidden Graveyard.
            </span>
          </h1>

          <p
            className="mt-5 text-base sm:text-lg leading-relaxed max-w-xl"
            style={{ color: 'var(--text-secondary)' }}
          >
            Enter any GitHub repository to raise deleted functions as gothic monuments, read their
            commit epitaphs, and resurrect buried code for HEAD.
          </p>

          {/* Direct GitHub Repo Entry Bar -> Jumps Straight into /studio?repo=... */}
          <form onSubmit={handleConnectGitHub} className="mt-8 w-full max-w-xl space-y-2.5">
            <div
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 p-2 rounded-2xl border shadow-2xl backdrop-blur-md"
              style={{
                backgroundColor: daylight ? 'rgba(255,255,255,0.95)' : 'rgba(16, 14, 24, 0.92)',
                borderColor: inputError
                  ? 'var(--accent-crimson)'
                  : daylight
                    ? 'var(--border-stone)'
                    : 'rgba(245, 158, 11, 0.35)',
              }}
            >
              <div className="flex items-center gap-2.5 flex-1 px-2.5 py-1.5">
                <Github className="w-4 h-4 shrink-0 text-amber-400" />
                <input
                  ref={heroInputRef}
                  type="text"
                  value={repoInput}
                  onChange={(e) => {
                    setRepoInput(e.target.value);
                    if (inputError) setInputError(null);
                  }}
                  placeholder="owner/repo or https://github.com/owner/repo"
                  aria-label="GitHub repository URL or owner/repo"
                  className="w-full bg-transparent text-sm font-mono focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowPat((v) => !v)}
                  title="Optional GitHub token for 200-commit deep exhumation"
                  className={`h-10 px-3 rounded-xl border text-xs font-mono inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                    patInput.trim() ? 'text-teal-400 border-teal-500/40' : 'opacity-80 hover:opacity-100'
                  }`}
                  style={
                    patInput.trim()
                      ? undefined
                      : {
                          backgroundColor: 'var(--bg-panel)',
                          borderColor: 'var(--border-subtle)',
                        }
                  }
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Token</span>
                </button>

                <button
                  type="submit"
                  className="h-10 flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 rounded-xl text-sm font-semibold text-black bg-amber-400 hover:bg-amber-300 transition-colors cursor-pointer"
                >
                  <span>Exhume Repo</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {showPat && (
              <div
                className="rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 text-left backdrop-blur-md"
                style={{
                  backgroundColor: 'var(--bg-slate)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <input
                  type="password"
                  value={patInput}
                  onChange={(e) => setPatInput(e.target.value)}
                  placeholder="Optional GitHub PAT (ghp_...) for 200-commit deep scan"
                  aria-label="Optional GitHub Personal Access Token"
                  className="flex-1 bg-transparent text-xs font-mono py-1 focus:outline-none"
                />
                <span className="text-[11px] font-mono shrink-0" style={{ color: 'var(--text-muted)' }}>
                  Session memory only
                </span>
              </div>
            )}

            {inputError && (
              <p className="text-xs text-rose-400 font-medium">{inputError}</p>
            )}
          </form>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-xs font-mono">
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 hover:text-amber-400 transition-colors"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span>Open Repo &amp; MCP Dashboard</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Minimal Scroll Indicator at Bottom of Hero Frame */}
        <div
          className="relative z-20 flex items-center justify-between text-[11px] font-mono opacity-75"
          style={{ color: 'var(--text-muted)' }}
        >
          <span>Kiroween 2026</span>
          <a href="#ritual" className="hover:text-amber-400 transition-colors">
            Scroll the Crypt ↓
          </a>
        </div>
      </section>

      <HalloweenSections
        daylight={daylight}
        soundEnabled={soundEnabled}
        onPlayCue={playRitualCue}
        onFocusHeroInput={() => {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          window.setTimeout(() => heroInputRef.current?.focus(), 350);
        }}
      />
    </div>
  );
}
