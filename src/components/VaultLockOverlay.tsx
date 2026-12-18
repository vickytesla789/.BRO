import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, Timer, Unlock, X } from 'lucide-react';

interface VaultLockOverlayProps {
  mode: 'locked' | 'settings';
  onUnlocked: () => void;
  onCloseSettings?: () => void;
}

export const VaultLockOverlay: React.FC<VaultLockOverlayProps> = ({
  mode,
  onUnlocked,
  onCloseSettings
}) => {
  const [status, setStatus] = useState<{
    initialized: boolean;
    locked: boolean;
    hasPin: boolean;
    autoLockMinutes: number;
    knightLayerEnabled: boolean;
  }>({ initialized: false, locked: true, hasPin: false, autoLockMinutes: 15, knightLayerEnabled: true });
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [showNewPin, setShowNewPin] = useState(false);
  const [autoLockMins, setAutoLockMins] = useState(15);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const refreshStatus = async () => {
    const s = await window.retinaxVault.getStatus();
    setStatus(s);
    setAutoLockMins(s.autoLockMinutes);
  };

  useEffect(() => {
    refreshStatus().catch(() => {});
  }, []);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const pinBytes = status.hasPin && pin.trim() ? new TextEncoder().encode(pin.trim()) : undefined;
    setPin('');
    const res = await window.kattabomman.unlock(pinBytes);
    if (pinBytes) pinBytes.fill(0);
    setBusy(false);
    if (res.ok) {
      onUnlocked();
    } else {
      setError(res.error || 'Failed to unlock KATTABOMMAN Security Engine.');
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    const newBytes = new TextEncoder().encode(newPin.trim());
    const curBytes = status.hasPin && currentPin.trim() ? new TextEncoder().encode(currentPin.trim()) : undefined;
    const hadNew = newBytes.length > 0;
    setCurrentPin('');
    setNewPin('');
    const res = await window.kattabomman.setPin(newBytes, curBytes);
    newBytes.fill(0);
    if (curBytes) curBytes.fill(0);
    setBusy(false);
    if (res.ok) {
      await refreshStatus();
      setMessage(hadNew ? 'Master PIN updated (Argon2id + .rtxvault re-encrypted).' : 'Master PIN removed (OS keychain only).');
    } else {
      setError(res.error || 'Could not update Master PIN.');
    }
  };

  return (
    <div
      className="modal-overlay"
      style={{
        zIndex: 9998,
        backdropFilter: 'blur(24px)',
        WebkitBackdropFilter: 'blur(24px)',
        background: 'rgba(10, 12, 20, 0.72)'
      }}
      onClick={mode === 'settings' ? onCloseSettings : undefined}
    >
      <div
        className="modal-card"
        style={{ width: 430, padding: 24 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <ShieldCheck size={20} color="var(--accent)" />
            <div>
              <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                {mode === 'locked' ? 'KATTABOMMAN Security Engine Locked' : 'KATTABOMMAN Security Engine (.rtxvault)'}
              </h3>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                XChaCha20-Poly1305 • Argon2id • OS Keychain Seed
              </div>
            </div>
          </div>
          {mode === 'settings' && onCloseSettings && (
            <button type="button" className="icon-btn" onClick={onCloseSettings}>
              <X size={15} />
            </button>
          )}
        </div>

        {mode === 'locked' ? (
          <form onSubmit={handleUnlock} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5, margin: 0 }}>
              {status.hasPin
                ? 'Enter your Master PIN to derive your Argon2id key and unlock encrypted .rtxvault data.'
                : 'Unlock the encrypted .rtxvault container using your OS keychain master seed.'}
            </p>

            {status.hasPin && (
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  autoFocus
                  type={showPin ? 'text' : 'password'}
                  placeholder="Enter Vault Master PIN..."
                  value={pin}
                  onChange={(e) => {
                    setPin(e.target.value);
                    setError('');
                  }}
                  style={{
                    width: '100%',
                    padding: '9px 36px 9px 12px',
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    fontSize: 13.5
                  }}
                />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setShowPin((v) => !v)}
                  style={{ position: 'absolute', right: 6 }}
                >
                  {showPin ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            )}

            {error && <div style={{ fontSize: 12, color: 'var(--danger)' }}>{error}</div>}

            <button type="submit" className="pill-btn primary" disabled={busy} style={{ justifyContent: 'center' }}>
              <Unlock size={14} /> {busy ? 'Deriving Key...' : 'Unlock Vault'}
            </button>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <form onSubmit={handleSavePin} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                <KeyRound size={14} color="var(--accent)" />
                <span>{status.hasPin ? 'Change or Remove Master PIN' : 'Set Optional Master PIN (Argon2id)'}</span>
              </div>

              {status.hasPin && (
                <input
                  type="password"
                  placeholder="Current Master PIN..."
                  value={currentPin}
                  onChange={(e) => {
                    setCurrentPin(e.target.value);
                    setError('');
                  }}
                  style={{
                    padding: '7px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    fontSize: 12.5
                  }}
                />
              )}

              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  type={showNewPin ? 'text' : 'password'}
                  placeholder={status.hasPin ? 'New PIN (leave empty to remove PIN)...' : 'Create Master PIN...'}
                  value={newPin}
                  onChange={(e) => {
                    setNewPin(e.target.value);
                    setError('');
                  }}
                  style={{
                    width: '100%',
                    padding: '7px 34px 7px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    fontSize: 12.5
                  }}
                />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setShowNewPin((v) => !v)}
                  style={{ position: 'absolute', right: 4 }}
                >
                  {showNewPin ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>

              <button type="submit" className="pill-btn primary" disabled={busy}>
                {busy ? 'Re-encrypting...' : status.hasPin ? 'Update Master PIN' : 'Enable Master PIN'}
              </button>
            </form>

            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600 }}>
                <span>KNIGHT LAYER (X25519 + ML-KEM-768 + HKDF + 16KB Chunked)</span>
                <input
                  type="checkbox"
                  checked={status.knightLayerEnabled}
                  onChange={async (e) => {
                    await window.kattabomman.setKnightLayer(e.target.checked);
                    await refreshStatus();
                    setMessage(e.target.checked ? 'KNIGHT LAYER turned ON.' : 'KNIGHT LAYER turned OFF.');
                  }}
                />
              </label>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                  <Timer size={14} color="var(--accent)" /> Auto-Lock After Inactivity
                </span>
                <select
                  value={autoLockMins}
                  onChange={async (e) => {
                    const mins = Number(e.target.value);
                    setAutoLockMins(mins);
                    await window.retinaxVault.setAutoLockMinutes(mins);
                    setMessage(mins === 0 ? 'Auto-lock disabled.' : `Auto-lock set to ${mins} minutes.`);
                  }}
                  style={{
                    padding: '5px 8px',
                    borderRadius: 7,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    fontSize: 12
                  }}
                >
                  <option value={1}>1 minute</option>
                  <option value={5}>5 minutes</option>
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={60}>1 hour</option>
                  <option value={0}>Never</option>
                </select>
              </div>

              <button
                type="button"
                className="pill-btn"
                onClick={async () => {
                  const res = await window.kattabomman?.openExternalFile();
                  if (res?.ok) {
                    setMessage('Verified & decrypted .rtxvault file on this machine!');
                  } else if (res?.error) {
                    setError(res.error);
                  }
                }}
              >
                Open .rtxvault File...
              </button>

              <button
                type="button"
                className="pill-btn"
                onClick={async () => {
                  await window.retinaxVault.lock();
                }}
              >
                <Lock size={13} /> Lock Vault Now
              </button>
            </div>

            {error && <div style={{ fontSize: 12, color: 'var(--danger)' }}>{error}</div>}
            {message && <div style={{ fontSize: 12, color: '#30d158' }}>{message}</div>}
          </div>
        )}
      </div>
    </div>
  );
};
