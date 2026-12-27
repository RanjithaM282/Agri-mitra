import React from 'react';

export default function Loading({ label = 'Loading farm telemetry...', subtitle = 'Syncing soil sensors, weather and crop data' }) {
  return (
    <div
      className="am-loading-wrapper"
      role="status"
      aria-live="polite"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '48px 24px',
        textAlign: 'center',
        animation: 'amFadeUp 0.3s ease-out',
      }}
    >
      <div
        style={{
          position: 'relative',
          width: '72px',
          height: '72px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 8px 24px rgba(34, 197, 94, 0.22)',
          marginBottom: '16px',
          animation: 'amGlowPulse 2.5s infinite ease-in-out',
        }}
      >
        <svg
          width="40"
          height="40"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#15803d"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ animation: 'amPlantSway 2s ease-in-out infinite' }}
        >
          <path d="M7 20h10" />
          <path d="M12 20v-8" />
          <path d="M12 12c0-3.3 2.7-6 6-6v3a3 3 0 0 1-3 3h-3z" fill="#4ade80" />
          <path d="M12 15c0-2.8-2.2-5-5-5v2.5a2.5 2.5 0 0 0 2.5 2.5h2.5z" fill="#86efac" />
        </svg>
      </div>

      <div style={{ fontSize: '16px', fontWeight: 750, color: '#092d19', letterSpacing: '-0.01em', marginBottom: '4px' }}>
        {label}
      </div>
      {subtitle && (
        <div style={{ fontSize: '13px', color: '#5e7568', maxWidth: '340px', lineHeight: 1.4 }}>
          {subtitle}
        </div>
      )}
    </div>
  );
}
