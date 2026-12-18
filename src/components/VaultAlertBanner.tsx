import React from 'react';
import { ShieldAlert, X } from 'lucide-react';

interface VaultAlertBannerProps {
  error: string;
  onDismiss: () => void;
}

export const VaultAlertBanner: React.FC<VaultAlertBannerProps> = ({ error, onDismiss }) => {
  const isMismatch = error.includes('FINGERPRINT MISMATCH');

  return (
    <div
      className="modal-overlay"
      style={{
        zIndex: 9999,
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        background: 'rgba(10, 12, 20, 0.72)'
      }}
      onClick={onDismiss}
    >
      <div
        className="modal-card"
        style={{
          width: 460,
          padding: 22,
          border: '1.5px solid rgba(255, 69, 58, 0.55)',
          boxShadow: '0 20px 50px rgba(255, 69, 58, 0.22)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: '50%',
                background: 'rgba(255, 69, 58, 0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <ShieldAlert size={20} color="#ff453a" />
            </div>
            <div>
              <h3 style={{ fontSize: 15.5, fontWeight: 700, color: '#ff453a', margin: 0 }}>
                {isMismatch ? 'FINGERPRINT MISMATCH' : 'Kattabomman Security Alert'}
              </h3>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                Kattabomman Hardware-Bound Container Verification
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onDismiss}>
            <X size={15} />
          </button>
        </div>

        <p style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--text-primary)', margin: '0 0 16px' }}>
          {isMismatch
            ? 'FINGERPRINT MISMATCH — This encrypted file belongs to another computer and cannot be opened by Kattabomman on this device.'
            : error}
        </p>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="pill-btn primary"
            style={{ background: '#ff453a', borderColor: '#ff453a' }}
            onClick={onDismiss}
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>
  );
};
