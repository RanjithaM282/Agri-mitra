import React from 'react';

/**
 * Delightful botanical SVG background decor with gentle floating animation.
 */
export default function BotanicalDecor({ size = 120, opacity = 0.08, color = '#15803d', style = {} }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      style={{
        position: 'absolute',
        pointerEvents: 'none',
        opacity,
        animation: 'amLeafFloat 6s ease-in-out infinite',
        ...style,
      }}
    >
      <path
        d="M20 80C20 45 45 20 80 20C80 55 55 80 20 80Z"
        fill={color}
      />
      <path
        d="M20 80C42 58 60 40 80 20"
        stroke="#ffffff"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <path
        d="M45 55C52 48 58 45 65 42"
        stroke="#ffffff"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M35 65C42 58 45 52 48 45"
        stroke="#ffffff"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
