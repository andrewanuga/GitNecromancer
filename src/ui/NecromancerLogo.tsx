'use client';

import React from 'react';

interface NecromancerLogoProps {
  size?: number;
  className?: string;
}

/**
 * Custom dark obsidian Skull brand mark — identical to `src/app/icon.svg` favicon.
 */
export function NecromancerLogo({ size = 32, className = '' }: NecromancerLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="8"
        fill="#09080E"
        stroke="#2A283A"
        strokeWidth="1.5"
      />
      <path
        d="M16 6.25C10.95 6.25 7.5 9.82 7.5 14.55C7.5 17.52 9.02 19.72 10.75 20.92V23.45C10.75 24.44 11.56 25.25 12.55 25.25H19.45C20.44 25.25 21.25 24.44 21.25 23.45V20.92C22.98 19.72 24.5 17.52 24.5 14.55C24.5 9.82 21.05 6.25 16 6.25Z"
        fill="#ECEAF4"
      />
      <circle cx="12.75" cy="14.75" r="2.25" fill="#09080E" />
      <circle cx="19.25" cy="14.75" r="2.25" fill="#09080E" />
      <path d="M16 17.35L14.85 19.55H17.15L16 17.35Z" fill="#09080E" />
      <rect x="13.2" y="22.15" width="1.25" height="3.1" rx="0.4" fill="#09080E" />
      <rect x="15.38" y="22.15" width="1.25" height="3.1" rx="0.4" fill="#09080E" />
      <rect x="17.55" y="22.15" width="1.25" height="3.1" rx="0.4" fill="#09080E" />
    </svg>
  );
}
