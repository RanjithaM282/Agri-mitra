import React from 'react';
import { Leaf, MapPin } from 'lucide-react';
import { useFarm } from '../context/FarmContext';

export default function PageHero({
  kicker = 'AGRI MITRA INTELLIGENCE',
  title,
  subtitle,
  icon: Icon = Leaf,
  backgroundImage,
  gradient = 'linear-gradient(135deg, rgba(7, 51, 30, 0.95) 0%, rgba(13, 74, 43, 0.88) 100%)',
  badges = [],
  children,
}) {
  const { activeFarm } = useFarm();
  const farmLocation = activeFarm?.village
    ? `${activeFarm.village}${activeFarm.district ? ', ' + activeFarm.district : ''}`
    : (activeFarm?.district ? `${activeFarm.district}, ${activeFarm.state || 'Karnataka'}` : 'Karnataka, India');

  return (
    <div
      className="am-page-hero"
      style={{
        position: 'relative',
        borderRadius: '24px',
        overflow: 'hidden',
        background: backgroundImage
          ? `${gradient}, url(${backgroundImage}) center/cover no-repeat`
          : gradient,
        padding: '32px 32px 28px',
        color: '#ffffff',
        marginBottom: '26px',
        boxShadow: '0 12px 35px rgba(7, 51, 30, 0.16)',
        border: '1px solid rgba(255, 255, 255, 0.1)',
        animation: 'amFadeUp 0.35s ease-out',
      }}
    >
      {/* Decorative botanical leaf corner shape */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          right: '-25px',
          top: '-25px',
          width: '180px',
          height: '180px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(74, 222, 128, 0.15) 0%, rgba(34, 197, 94, 0) 70%)',
          pointerEvents: 'none',
        }}
      />

      <div style={{ position: 'relative', zIndex: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '20px' }}>
        <div style={{ maxWidth: '680px' }}>
          {/* Kicker row */}
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(255, 255, 255, 0.12)', backdropFilter: 'blur(8px)', padding: '5px 12px', borderRadius: '9999px', fontSize: '11px', fontWeight: 800, letterSpacing: '0.06em', textTransform: 'uppercase', color: '#86efac', marginBottom: '12px', border: '1px solid rgba(134, 239, 172, 0.25)' }}>
            <Icon size={13} />
            <span>{kicker}</span>
          </div>

          {/* Main Title */}
          <h1 style={{ fontSize: '28px', fontWeight: 850, margin: '0 0 8px', letterSpacing: '-0.02em', lineHeight: 1.2, color: '#ffffff' }}>
            {title}
          </h1>

          {/* Subtitle */}
          {subtitle && (
            <p style={{ margin: '0 0 16px', fontSize: '14.5px', color: '#d1fae5', lineHeight: 1.5, maxWidth: '620px' }}>
              {subtitle}
            </p>
          )}

          {/* Farm context & badges */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px' }}>
            {activeFarm && (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', background: 'rgba(0, 0, 0, 0.22)', padding: '4px 12px', borderRadius: '10px', fontSize: '12px', color: '#f0fdf4', border: '1px solid rgba(255, 255, 255, 0.12)' }}>
                <MapPin size={12} color="#4ade80" />
                <span><b>{activeFarm.farm_name}</b> · {farmLocation}</span>
              </div>
            )}

            {badges.map((b, i) => (
              <div key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', background: b.bg || 'rgba(255, 255, 255, 0.12)', padding: '4px 11px', borderRadius: '10px', fontSize: '12px', fontWeight: 600, color: b.color || '#ffffff' }}>
                {b.icon && <b.icon size={12} />}
                <span>{b.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right side children or decorative illustration */}
        {children && (
          <div style={{ display: 'flex', alignItems: 'center', alignSelf: 'center' }}>
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
