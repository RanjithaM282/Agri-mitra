import React from 'react';

/**
 * Premium SVG Agri Mitra Farmer Mascot Component
 * Features scalable vector art, friendly expression, rosy cheeks, and seedling cap.
 */
export default function MascotBadge({ size = 48, mode = 'welcome', style = {}, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      style={{
        display: 'inline-block',
        verticalAlign: 'middle',
        filter: 'drop-shadow(0 4px 10px rgba(21, 128, 61, 0.18))',
        ...style,
      }}
    >
      {/* Mode-specific badge accessory */}
      {mode === 'thinking' && (
        <g transform="translate(68, 8) scale(0.65)">
          <path
            d="M15 0C6.7 0 0 6.7 0 15C0 20.2 2.7 24.8 6.8 27.5V32H23.2V27.5C27.3 24.8 30 20.2 30 15C30 6.7 23.3 0 15 0Z"
            fill="#F59E0B"
          />
          <rect x="9" y="34" width="12" height="4" rx="2" fill="#D97706" />
          <path d="M12 40H18" stroke="#D97706" strokeWidth="2" strokeLinecap="round" />
          <circle cx="15" cy="15" r="5" fill="#FEF3C7" />
        </g>
      )}

      {mode === 'celebrate' && (
        <g transform="translate(68, 6) scale(0.65)">
          <polygon
            points="15,1 19,10 29,12 22,19 24,29 15,24 6,29 8,19 1,12 11,10"
            fill="#EAB308"
            stroke="#CA8A04"
            strokeWidth="1.5"
          />
        </g>
      )}

      {/* Head Leaves / Sprout Cap */}
      <path
        d="M50 32C46 16 30 14 30 14C30 14 36 28 48 33"
        fill="#22C55E"
        stroke="#15803D"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M50 30C55 12 72 10 72 10C72 10 66 26 52 32"
        fill="#4ADE80"
        stroke="#15803D"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Sprout Head / Cheerful Face */}
      <ellipse cx="50" cy="58" rx="28" ry="25" fill="#86EFAC" stroke="#16A34A" strokeWidth="3" />
      {/* Soft Rosy Cheeks */}
      <circle cx="34" cy="62" r="5.5" fill="#FCA5A5" opacity="0.6" />
      <circle cx="66" cy="62" r="5.5" fill="#FCA5A5" opacity="0.6" />

      {/* Big Friendly Eyes */}
      <ellipse cx="39" cy="54" rx="4.5" ry="6" fill="#064E3B" />
      <circle cx="37.5" cy="52" r="2" fill="#FFFFFF" />
      <ellipse cx="61" cy="54" rx="4.5" ry="6" fill="#064E3B" />
      <circle cx="59.5" cy="52" r="2" fill="#FFFFFF" />

      {/* Warm Smile */}
      <path d="M44 65C46 68 54 68 56 65" stroke="#064E3B" strokeWidth="2.8" strokeLinecap="round" />

      {/* Waving Hands */}
      <path d="M22 62C16 65 14 70 18 73C22 75 25 69 25 66" fill="#86EFAC" stroke="#16A34A" strokeWidth="2" />
      <path d="M78 62C84 60 88 54 84 51C80 49 76 56 75 62" fill="#86EFAC" stroke="#16A34A" strokeWidth="2" />

      {/* Rich Soil mound */}
      <ellipse cx="50" cy="85" rx="34" ry="7" fill="#78350F" opacity="0.85" />
      <ellipse cx="50" cy="84" rx="28" ry="4.5" fill="#92400E" />
    </svg>
  );
}
