import React, { useState } from 'react';
import { Cloud, CloudOff, KeyRound, LogOut, RefreshCw, ShieldCheck } from 'lucide-react';
import { CloudSyncState } from '../../shared/types';

interface CloudProfileSectionProps {
  cloudSync?: CloudSyncState;
}

export const CloudProfileSection: React.FC<CloudProfileSectionProps> = ({ cloudSync }) => {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const account = cloudSync?.account ?? null;
  const configured = cloudSync?.configured ?? false;

  const handleOAuth = async (provider: 'google' | 'apple') => {
    setBusy(true);
    setFeedback(null);
    const res = await window.safariAPI.cloudSignInOAuth(provider);
    setBusy(false);
    if (!res.ok && res.error) setFeedback(res.error);
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setBusy(true);
    setFeedback(null);
    if (authMode === 'signin') {
      const res = await window.safariAPI.cloudSignInEmail(email, password);
      if (!res.ok && res.error) setFeedback(res.error);
    } else {
      const res = await window.safariAPI.cloudSignUpEmail(email, password, displayName);
      if (!res.ok && res.error) setFeedback(res.error);
      else if (res.needsConfirmation) setFeedback('Check your email to confirm your account.');
    }
    setBusy(false);
  };

  const handleSavePassphrase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase.trim()) return;
    setBusy(true);
    setFeedback(null);
    const res = await window.safariAPI.cloudSetPassphrase(passphrase);
    setBusy(false);
    if (!res.ok && res.error) setFeedback(res.error);
    else setPassphrase('');
  };

  const handleSyncNow = async () => {
    setBusy(true);
    setFeedback(null);
    const res = await window.safariAPI.cloudSyncNow();
    setBusy(false);
    if (!res.ok && res.error) setFeedback(res.error);
  };

  const formatLastSynced = (ts: number | null | undefined) => {
    if (!ts) return 'Never synced';
    return `Last synced ${new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  };

  return (
    <div
      style={{
        padding: '10px',
        borderRadius: 10,
        background: 'var(--bg-subtle)',
        border: '1px solid var(--border-subtle)',
        marginBottom: 10
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          {account ? <Cloud size={13} color="#30d158" /> : <CloudOff size={13} />}
          CLOUD PROFILE &amp; SYNC
        </span>
        {account && (
          <span
            style={{
              fontSize: 10,
              fontWeight: 700,
              padding: '1px 6px',
              borderRadius: 999,
              background:
                cloudSync?.status === 'error'
                  ? 'rgba(255,69,58,0.16)'
                  : cloudSync?.status === 'offline'
                    ? 'rgba(255,159,10,0.16)'
                    : 'rgba(48,209,88,0.16)',
              color:
                cloudSync?.status === 'error'
                  ? '#ff453a'
                  : cloudSync?.status === 'offline'
                    ? '#ff9f0a'
                    : '#30d158'
            }}
          >
            {cloudSync?.status === 'syncing'
              ? 'Syncing...'
              : cloudSync?.status === 'offline'
                ? 'Offline'
                : cloudSync?.status === 'error'
                  ? 'Attention'
                  : 'Synced'}
          </span>
        )}
      </div>

      {account ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {account.avatarUrl ? (
              <img
                src={account.avatarUrl}
                alt={account.displayName}
                style={{ width: 30, height: 30, borderRadius: '50%', objectFit: 'cover' }}
              />
            ) : (
              <div
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: '50%',
                  background: 'var(--accent-soft)',
                  color: 'var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 12,
                  fontWeight: 700
                }}
              >
                {account.displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {account.displayName}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {account.email || `UID ${account.userId.slice(0, 8)}`}
                {account.isPrivateRelay ? ' (Private Relay)' : ''}
              </div>
            </div>
          </div>

          {!cloudSync?.hasEncryptionPassphrase ? (
            <form onSubmit={handleSavePassphrase} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <div style={{ fontSize: 11, color: '#ff9f0a', display: 'flex', alignItems: 'center', gap: 4 }}>
                <KeyRound size={11} /> Enter Zero-Knowledge Sync Passphrase
              </div>
              <div style={{ display: 'flex', gap: 5 }}>
                <input
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder="Min 6 chars (same on all devices)"
                  style={{
                    flex: 1,
                    fontSize: 11.5,
                    padding: '4px 8px',
                    borderRadius: 6,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-primary)'
                  }}
                />
                <button type="submit" className="pill-btn primary" disabled={busy} style={{ fontSize: 11, padding: '4px 9px' }}>
                  Encrypt
                </button>
              </div>
            </form>
          ) : (
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#30d158' }}>
                <ShieldCheck size={12} /> E2E Encrypted
              </span>
              <span>{formatLastSynced(cloudSync?.lastSyncedAt)}</span>
            </div>
          )}

          <div style={{ display: 'flex', gap: 6 }}>
            <button
              type="button"
              className="pill-btn primary"
              disabled={busy || cloudSync?.status === 'syncing'}
              onClick={handleSyncNow}
              style={{ flex: 1, fontSize: 11.5, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
            >
              <RefreshCw size={12} /> Sync Now
            </button>
            <button
              type="button"
              className="pill-btn"
              disabled={busy}
              onClick={() => window.safariAPI.cloudSignOut()}
              style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <LogOut size={12} /> Sign Out
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          {!configured && (
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              Configure <code>SUPABASE_URL</code> &amp; <code>SUPABASE_ANON_KEY</code> in <code>.env</code> to enable cloud sync.
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
            <button
              type="button"
              className="pill-btn"
              disabled={busy || !configured}
              onClick={() => handleOAuth('google')}
              style={{ fontSize: 11.5, justifyContent: 'center' }}
            >
              Google Sign-In
            </button>
            <button
              type="button"
              className="pill-btn"
              disabled={busy || !configured}
              onClick={() => handleOAuth('apple')}
              style={{ fontSize: 11.5, justifyContent: 'center' }}
            >
              Apple Sign-In
            </button>
          </div>

          <form onSubmit={handleEmailSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {authMode === 'signup' && (
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Display name"
                style={{
                  fontSize: 11.5,
                  padding: '5px 8px',
                  borderRadius: 6,
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-primary)'
                }}
              />
            )}
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email address"
              style={{
                fontSize: 11.5,
                padding: '5px 8px',
                borderRadius: 6,
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-primary)'
              }}
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              style={{
                fontSize: 11.5,
                padding: '5px 8px',
                borderRadius: 6,
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-primary)'
              }}
            />
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <button
                type="submit"
                className="pill-btn primary"
                disabled={busy || !configured}
                style={{ fontSize: 11.5, flex: 1 }}
              >
                {authMode === 'signin' ? 'Sign In with Email' : 'Create Account'}
              </button>
              <button
                type="button"
                className="pill-btn"
                style={{ fontSize: 11 }}
                onClick={() => setAuthMode((m) => (m === 'signin' ? 'signup' : 'signin'))}
              >
                {authMode === 'signin' ? 'Sign Up' : 'Back'}
              </button>
            </div>
          </form>
        </div>
      )}

      {(feedback || cloudSync?.lastError) && (
        <div style={{ marginTop: 6, fontSize: 11, color: '#ff453a', lineHeight: 1.35 }}>
          {feedback || cloudSync?.lastError}
        </div>
      )}
    </div>
  );
};
