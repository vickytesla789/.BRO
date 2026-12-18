import React from 'react';

interface DotBrandIconProps {
  size?: number;
}

export const DotBrandIcon: React.FC<DotBrandIconProps> = ({ size = 32 }) => {
  return (
    <svg
      className="dot-brand-svg"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      width={size}
      height={size}
      style={{ flexShrink: 0, display: 'block' }}
    >
      <defs>
        <linearGradient id="dotBgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0B1020" />
          <stop offset="100%" stopColor="#141C33" />
        </linearGradient>
        <linearGradient id="dotRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="50%" stopColor="#007AFF" />
          <stop offset="100%" stopColor="#6366F1" />
        </linearGradient>
        <radialGradient id="dotCoreGrad" cx="38%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="45%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#007AFF" />
        </radialGradient>
      </defs>
      <rect
        x="24"
        y="24"
        width="464"
        height="464"
        rx="112"
        fill="url(#dotBgGrad)"
        stroke="rgba(255,255,255,0.14)"
        strokeWidth="6"
      />
      <g className="dot-orbit-group">
        <circle
          cx="256"
          cy="256"
          r="154"
          fill="none"
          stroke="url(#dotRingGrad)"
          strokeWidth="18"
          strokeLinecap="round"
          strokeDasharray="760 220"
        />
        <circle cx="378" cy="162" r="18" fill="#38BDF8" />
      </g>
      <circle
        cx="256"
        cy="256"
        r="108"
        fill="none"
        stroke="rgba(56,189,248,0.28)"
        strokeWidth="5"
      />
      <circle className="dot-core-circle" cx="256" cy="256" r="56" fill="url(#dotCoreGrad)" />
    </svg>
  );
};
