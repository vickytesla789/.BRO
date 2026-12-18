import React, { useState } from 'react';
import { Copy, Eye, EyeOff, KeyRound, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { SavedPasswordView } from '../../shared/types';

interface PasswordVaultModalProps {
  passwords: SavedPasswordView[];
  showRevealButton?: boolean;
  suggestStrongPasswords?: boolean;
  promptDeviceAuth?: boolean;
  defaultOrigin?: string;
  onClose: () => void;
}

export const PasswordVaultModal: React.FC<PasswordVaultModalProps> = ({
  passwords,
  showRevealButton = true,
  suggestStrongPasswords = true,
  promptDeviceAuth = true,
  defaultOrigin = '',
  onClose
}) => {
  const [origin, setOrigin] = useState(defaultOrigin);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [revealed, setRevealed] = useState<Record<string, string>>({});

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!origin.trim() || !username.trim() || !password) return;
    await window.safariAPI.savePassword(origin.trim(), username.trim(), password);
    setUsername('');
    setPassword('');
  };

  const handleToggleReveal = async (id: string) => {
    if (revealed[id]) {
      const next = { ...revealed };
      delete next[id];
      setRevealed(next);
      return;
    }
    if (promptDeviceAuth) {
      const ok = window.confirm('Verify device sign-in permission to view this saved password?');
      if (!ok) return;
    }
    const secret = await window.safariAPI.revealPassword(id);
    if (secret !== null) {
      setRevealed((prev) => ({ ...prev, [id]: secret }));
    }
  };

  const handleGenerateStrong = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*_-+=';
    const array = new Uint32Array(16);
    crypto.getRandomValues(array);
    const strong = Array.from(array, (x) => chars[x % chars.length]).join('');
    setPassword(strong);
  };

  const handleCopy = async (id: string) => {
    const secret = revealed[id] ?? (await window.safariAPI.revealPassword(id));
    if (secret) {
      await navigator.clipboard.writeText(secret);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <KeyRound size={18} color="var(--accent)" />
            <div>
              <h2 style={{ fontSize: 17, fontWeight: 700 }}>Encrypted Password Vault</h2>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                Protected with OS-level encryption (DPAPI / Keychain)
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form
          onSubmit={handleSave}
          className="glass-card"
          style={{ padding: 12, marginBottom: 16, display: 'grid', gridTemplateColumns: suggestStrongPasswords ? '1fr 1fr 1fr auto auto' : '1fr 1fr 1fr auto', gap: 8 }}
        >
          <input
            type="text"
            placeholder="https://site.com"
            value={origin}
            onChange={(e) => setOrigin(e.target.value)}
            style={{
              padding: '6px 8px',
              borderRadius: 7,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-url-bar)',
              fontSize: 12
            }}
          />
          <input
            type="text"
            placeholder="Username / Email"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            style={{
              padding: '6px 8px',
              borderRadius: 7,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-url-bar)',
              fontSize: 12
            }}
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            style={{
              padding: '6px 8px',
              borderRadius: 7,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-url-bar)',
              fontSize: 12
            }}
          />
          {suggestStrongPasswords && (
            <button
              type="button"
              className="pill-btn"
              onClick={handleGenerateStrong}
              title="Suggest Strong Password"
            >
              <Sparkles size={13} />
            </button>
          )}
          <button type="submit" className="pill-btn primary" title="Save Login">
            <Plus size={14} />
          </button>
        </form>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
          {passwords.length === 0 && (
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', textAlign: 'center', padding: 20 }}>
              No saved passwords yet.
            </div>
          )}
          {passwords.map((item) => (
            <div
              key={item.id}
              className="glass-card"
              style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {item.origin}
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  {item.username} •{' '}
                  <span style={{ fontFamily: 'monospace' }}>
                    {revealed[item.id] ? revealed[item.id] : '••••••••••••'}
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 4 }}>
                {showRevealButton && (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => handleToggleReveal(item.id)}
                    title={revealed[item.id] ? 'Hide' : 'Reveal'}
                  >
                    {revealed[item.id] ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                )}
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => handleCopy(item.id)}
                  title="Copy Password"
                >
                  <Copy size={14} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => window.safariAPI.deletePassword(item.id)}
                  title="Delete"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
