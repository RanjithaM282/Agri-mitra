import React from 'react';
import { Leaf, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * Reusable premium empty-state component with illustrated botanical accents.
 */
export default function EmptyState({
  icon: Icon = Leaf,
  title,
  detail,
  compact = false,
  actionLabel,
  actionLink,
  onAction,
}) {
  return (
    <div
      className={`am-empty-state ${compact ? 'is-compact' : ''}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: compact ? '24px 16px' : '40px 24px',
        textAlign: 'center',
        background: '#f8faf7',
        border: '1.5px dashed #cde2ca',
        borderRadius: '18px',
        margin: '12px 0',
        animation: 'amFadeUp 0.3s ease-out',
      }}
    >
      <div
        style={{
          width: compact ? '48px' : '64px',
          height: compact ? '48px' : '64px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, #dcfce7 0%, #bbf7d0 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#15803d',
          marginBottom: '14px',
          boxShadow: '0 4px 14px rgba(34, 197, 94, 0.18)',
        }}
      >
        <Icon size={compact ? 22 : 30} strokeWidth={2.2} />
      </div>

      <strong
        style={{
          fontSize: compact ? '14px' : '16px',
          fontWeight: 800,
          color: '#092d19',
          marginBottom: '6px',
          letterSpacing: '-0.01em',
        }}
      >
        {title}
      </strong>

      <span
        style={{
          fontSize: '13px',
          color: '#556e60',
          maxWidth: '420px',
          lineHeight: 1.5,
          marginBottom: actionLabel ? '16px' : '0',
        }}
      >
        {detail}
      </span>

      {actionLabel && actionLink && (
        <Link
          to={actionLink}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: 'linear-gradient(135deg, #15803d 0%, #0d4a2b 100%)',
            color: '#ffffff',
            fontWeight: 700,
            fontSize: '12.5px',
            padding: '8px 16px',
            borderRadius: '10px',
            textDecoration: 'none',
            boxShadow: '0 4px 12px rgba(21, 128, 61, 0.25)',
            transition: 'transform 0.15s ease',
          }}
        >
          {actionLabel} <ArrowRight size={13} />
        </Link>
      )}

      {actionLabel && !actionLink && onAction && (
        <button
          type="button"
          onClick={onAction}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: 'linear-gradient(135deg, #15803d 0%, #0d4a2b 100%)',
            color: '#ffffff',
            fontWeight: 700,
            fontSize: '12.5px',
            padding: '8px 16px',
            borderRadius: '10px',
            border: 'none',
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(21, 128, 61, 0.25)',
          }}
        >
          {actionLabel} <ArrowRight size={13} />
        </button>
      )}
    </div>
  );
}