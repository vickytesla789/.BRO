import React, { useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, Fingerprint, Ghost, Lock, X } from 'lucide-react';

interface GhostAuthModalProps {
  mode: 'create' | 'verify';
  title: string;
  subtitle: string;
  onSuccess: (password: string) => void;
  onVerify?: (password: string, useBiometric?: boolean) => Promise<boolean>;
  onCancel: () => void;
}

export const GhostAuthModal: React.FC<GhostAuthModalProps> = ({
  mode,
  title,
  subtitle,
  onSuccess,
  onVerify,
  onCancel
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError('Please enter a session password.');
      return;
    }
    if (mode === 'create') {
      onSuccess(password);
      return;
    }
    if (onVerify) {
      const ok = await onVerify(password, false);
      if (ok) {
        onSuccess(password);
      } else {
        setError('Incorrect session password.');
        setPassword('');
      }
    }
  };

  const handleBiometric = async () => {
    if (!onVerify) return;
    const ok = await onVerify('', true);
    if (ok) {
      onSuccess('');
    } else {
      setError('Biometric verification unavailable or cancelled — enter password.');
    }
  };

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal-card" style={{ width: 400 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Ghost size={18} color="#bf5af2" />
            <h3 style={{ fontSize: 16, fontWeight: 700 }}>{title}</h3>
          </div>
          <button type="button" className="icon-btn" onClick={onCancel}>
            <X size={15} />
          </button>
        </div>

        <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 14, lineHeight: 1.5 }}>
          {subtitle}
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Lock size={14} style={{ opacity: 0.7 }} />
            <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
              <input
                ref={inputRef}
                type={showPassword ? 'text' : 'password'}
                placeholder={mode === 'create' ? 'Create session password (cleared on exit)...' : 'Enter session password...'}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError('');
                }}
                style={{
                  width: '100%',
                  padding: '8px 34px 8px 10px',
                  borderRadius: 8,
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-url-bar)',
                  fontSize: 13.5
                }}
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => setShowPassword((v) => !v)}
                title={showPassword ? 'Hide password' : 'Show password'}
                style={{ position: 'absolute', right: 4 }}
              >
                {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>

          {error && <div style={{ fontSize: 12, color: 'var(--danger)' }}>{error}</div>}

          <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
            <button type="submit" className="pill-btn primary" style={{ flex: 1 }}>
              {mode === 'create' ? 'Launch Ghost Window' : 'Unlock Ghost Page'}
            </button>
            {mode === 'verify' && (
              <button
                type="button"
                className="pill-btn"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                onClick={handleBiometric}
                title="Use Device Biometric / Touch ID"
              >
                <Fingerprint size={14} />
                Biometric
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
