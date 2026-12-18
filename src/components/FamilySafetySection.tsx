import React, { useState } from 'react';
import {
  Ban,
  Check,
  Clock,
  Fingerprint,
  Lock,
  Plus,
  Shield,
  Trash2,
  UserCheck,
  X
} from 'lucide-react';
import { FamilySafetyView } from '../../shared/types';

interface FamilySafetySectionProps {
  familySafety?: FamilySafetyView;
}

export const FamilySafetySection: React.FC<FamilySafetySectionProps> = ({ familySafety }) => {
  const [parentUnlocked, setParentUnlocked] = useState(!familySafety?.hasParentPin);
  const [pinInput, setPinInput] = useState('');
  const [authError, setAuthError] = useState('');
  const [newPinDraft, setNewPinDraft] = useState('');
  const [newChildName, setNewChildName] = useState('');
  const [selectedChildId, setSelectedChildId] = useState<string>(
    familySafety?.children[0]?.id || ''
  );
  const [blockDomainDraft, setBlockDomainDraft] = useState('');
  const [lanIpDraft, setLanIpDraft] = useState('');
  const [lanStatus, setLanStatus] = useState('');

  if (!familySafety) return null;

  const activeChild =
    familySafety.children.find((c) => c.id === (selectedChildId || familySafety.children[0]?.id)) ??
    familySafety.children[0] ??
    null;

  const handleUnlock = async (useBiometric = false) => {
    setAuthError('');
    const res = await window.safariAPI.familyVerifyParent(pinInput, useBiometric);
    if (res.ok) {
      setParentUnlocked(true);
      setPinInput('');
    } else {
      setAuthError(res.error || 'Verification failed.');
    }
  };

  if (familySafety.hasParentPin && !parentUnlocked) {
    return (
      <div className="glass-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Lock size={17} color="var(--accent)" />
          <strong style={{ fontSize: 14 }}>Parental Setup Locked</strong>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
          Enter your Parent Password or use Fingerprint / Windows Hello to manage Family Safety settings.
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            type="password"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder="Parent Password..."
            onKeyDown={(e) => e.key === 'Enter' && handleUnlock(false)}
            style={{
              flex: 1,
              padding: '7px 10px',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-url-bar)',
              color: 'var(--text-primary)',
              fontSize: 12.5
            }}
          />
          <button type="button" className="pill-btn primary" onClick={() => handleUnlock(false)}>
            Unlock
          </button>
          {familySafety.parentBiometricEnabled && (
            <button
              type="button"
              className="pill-btn"
              onClick={() => handleUnlock(true)}
              title="Verify with Fingerprint / Windows Hello"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            >
              <Fingerprint size={14} /> Fingerprint
            </button>
          )}
        </div>
        {authError && <div style={{ fontSize: 11.5, color: '#ff453a' }}>{authError}</div>}
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Master Enable & Active Role */}
      <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Shield size={16} color="var(--accent)" />
            <strong style={{ fontSize: 13.5 }}>Family Safety &amp; Parental Controls</strong>
          </div>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
            <span>{familySafety.enabled ? 'Enabled' : 'Disabled'}</span>
            <input
              type="checkbox"
              checked={familySafety.enabled}
              onChange={(e) => window.safariAPI.familySetEnabled(e.target.checked)}
            />
          </label>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Active Mode:</span>
          <button
            type="button"
            className={`pill-btn ${familySafety.activeRole === 'parent' ? 'primary' : ''}`}
            style={{ fontSize: 11.5 }}
            onClick={() => window.safariAPI.familySetRole('parent', null)}
          >
            <UserCheck size={12} style={{ marginRight: 4, verticalAlign: 'middle' }} />
            Parent Mode
          </button>
          {familySafety.children.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`pill-btn ${familySafety.activeRole === 'child' && familySafety.activeChildId === c.id ? 'primary' : ''}`}
              style={{ fontSize: 11.5 }}
              onClick={() => window.safariAPI.familySetRole('child', c.id)}
            >
              Child: {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* LAN / Wi-Fi Parent-Child Pairing (.BROWSER Detection & IP Connect) */}
      <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 12.5, fontWeight: 700 }}>
            LAN / Wi-Fi Device Link (.BROWSER Detected on Network)
          </div>
          <button
            type="button"
            className="pill-btn"
            style={{ fontSize: 11, padding: '3px 8px' }}
            onClick={() => window.safariAPI.familyRefreshLan()}
          >
            Scan LAN
          </button>
        </div>

        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
          This PC: <strong>{familySafety.lanEndpoint ? `${familySafety.lanEndpoint.ip}:${familySafety.lanEndpoint.port}` : 'Starting...'}</strong>
          {familySafety.lanConnectedTarget ? (
            <span style={{ color: '#30d158', marginLeft: 8 }}>
              • Connected to {familySafety.lanConnectedTarget}
            </span>
          ) : null}
        </div>

        {/* Auto-detected .BROWSER systems on LAN/Wi-Fi */}
        {(familySafety.lanPeers?.length ?? 0) > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {familySafety.lanPeers!.map((peer) => (
              <div
                key={peer.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '6px 9px',
                  borderRadius: 8,
                  background: 'var(--bg-subtle)',
                  fontSize: 11.5
                }}
              >
                <div>
                  <strong>{peer.name}</strong> ({peer.role.toUpperCase()}) •{' '}
                  <span style={{ fontFamily: 'monospace', color: 'var(--text-secondary)' }}>
                    {peer.ip}:{peer.port}
                  </span>
                </div>
                <button
                  type="button"
                  className="pill-btn primary"
                  style={{ fontSize: 11, padding: '3px 9px' }}
                  onClick={async () => {
                    const res = await window.safariAPI.familyConnectLan(`${peer.ip}:${peer.port}`);
                    setLanStatus(res.ok ? `Connected to ${peer.name}` : res.error || 'Failed to connect');
                  }}
                >
                  Select &amp; Connect
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
            No other .BROWSER systems auto-detected on LAN yet — enter IP:port manually below or click Scan LAN.
          </div>
        )}

        {/* Manual IP:Port input */}
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="text"
            value={lanIpDraft}
            onChange={(e) => setLanIpDraft(e.target.value)}
            placeholder="Enter Child/Parent IP:Port (e.g. 192.168.1.25:54321)..."
            style={{
              flex: 1,
              padding: '6px 9px',
              borderRadius: 7,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-url-bar)',
              color: 'var(--text-primary)',
              fontSize: 12
            }}
          />
          <button
            type="button"
            className="pill-btn primary"
            style={{ fontSize: 11.5 }}
            onClick={async () => {
              const res = await window.safariAPI.familyConnectLan(lanIpDraft);
              setLanStatus(res.ok ? `Connected to ${lanIpDraft}` : res.error || 'Connection failed');
            }}
          >
            Connect IP
          </button>
        </div>
        {lanStatus && <div style={{ fontSize: 11, color: '#30d158' }}>{lanStatus}</div>}
      </div>

      {/* Parent Password & Fingerprint Setup */}
      <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700 }}>Parent Lock (Password &amp; Fingerprint)</div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="password"
            value={newPinDraft}
            onChange={(e) => setNewPinDraft(e.target.value)}
            placeholder={familySafety.hasParentPin ? 'Enter new Parent Password (or blank to clear)' : 'Set Parent Password...'}
            style={{
              flex: 1,
              padding: '6px 9px',
              borderRadius: 7,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-url-bar)',
              color: 'var(--text-primary)',
              fontSize: 12
            }}
          />
          <button
            type="button"
            className="pill-btn primary"
            style={{ fontSize: 11.5 }}
            onClick={async () => {
              await window.safariAPI.familySetParentPin(newPinDraft);
              setNewPinDraft('');
            }}
          >
            Save Password
          </button>
        </div>
        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
          <span>Enable Fingerprint / Windows Hello for Parental Unlock</span>
          <input
            type="checkbox"
            checked={familySafety.parentBiometricEnabled}
            onChange={(e) => window.safariAPI.familySetBiometric(e.target.checked)}
          />
        </label>
      </div>

      {/* Add Multiple Child Profiles */}
      <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700 }}>Child Profiles ({familySafety.children.length})</div>
        <div style={{ display: 'flex', gap: 6 }}>
          <input
            type="text"
            value={newChildName}
            onChange={(e) => setNewChildName(e.target.value)}
            placeholder="Child name (e.g. Alex, Maya)..."
            style={{
              flex: 1,
              padding: '6px 9px',
              borderRadius: 7,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-url-bar)',
              color: 'var(--text-primary)',
              fontSize: 12
            }}
          />
          <button
            type="button"
            className="pill-btn primary"
            style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 4 }}
            onClick={async () => {
              const created = await window.safariAPI.familyAddChild(newChildName || 'Child');
              setNewChildName('');
              setSelectedChildId(created.id);
            }}
          >
            <Plus size={12} /> Add Child
          </button>
        </div>

        {familySafety.children.length > 0 && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {familySafety.children.map((c) => (
              <div key={c.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <button
                  type="button"
                  className={`pill-btn ${activeChild?.id === c.id ? 'primary' : ''}`}
                  style={{ fontSize: 11.5 }}
                  onClick={() => setSelectedChildId(c.id)}
                >
                  {c.name}
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 22, height: 22 }}
                  onClick={() => window.safariAPI.familyRemoveChild(c.id)}
                  title={`Remove ${c.name}`}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        {activeChild && (
          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12.5 }}>
              <span>Restrict Adult, Pornography &amp; Nudes Content</span>
              <input
                type="checkbox"
                checked={activeChild.restrictAdultContent}
                onChange={(e) =>
                  window.safariAPI.familyUpdateChild(activeChild.id, { restrictAdultContent: e.target.checked })
                }
              />
            </label>

            {/* Screen Time & Custom Message */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 8 }}>
              <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>
                  <Clock size={11} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                  Screen Time (mins/day, 0=off) — Used: {activeChild.screenTimeUsedMinutes}m
                </span>
                <input
                  type="number"
                  min={0}
                  max={720}
                  value={activeChild.screenTimeLimitMinutes}
                  onChange={(e) =>
                    window.safariAPI.familyUpdateChild(activeChild.id, {
                      screenTimeLimitMinutes: Math.max(0, Number(e.target.value) || 0)
                    })
                  }
                  style={{
                    padding: '5px 8px',
                    borderRadius: 7,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    color: 'var(--text-primary)',
                    fontSize: 12
                  }}
                />
              </label>

              <label style={{ fontSize: 11.5, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>Custom Message After Screen Time</span>
                <input
                  type="text"
                  value={activeChild.customLockMessage}
                  onChange={(e) =>
                    window.safariAPI.familyUpdateChild(activeChild.id, { customLockMessage: e.target.value })
                  }
                  placeholder="Message shown to child when screen time ends..."
                  style={{
                    padding: '5px 8px',
                    borderRadius: 7,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    color: 'var(--text-primary)',
                    fontSize: 12
                  }}
                />
              </label>
            </div>

            {/* Blocked Domains for Child */}
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 5 }}>
                Blocked Websites for {activeChild.name}
              </div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                <input
                  type="text"
                  value={blockDomainDraft}
                  onChange={(e) => setBlockDomainDraft(e.target.value)}
                  placeholder="Domain to block (e.g. tiktok.com)..."
                  style={{
                    flex: 1,
                    padding: '5px 8px',
                    borderRadius: 7,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    color: 'var(--text-primary)',
                    fontSize: 12
                  }}
                />
                <button
                  type="button"
                  className="pill-btn"
                  style={{ fontSize: 11.5 }}
                  onClick={() => {
                    const host = blockDomainDraft.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
                    if (!host) return;
                    const nextBlocked = activeChild.blockedDomains.includes(host)
                      ? activeChild.blockedDomains
                      : [...activeChild.blockedDomains, host];
                    window.safariAPI.familyUpdateChild(activeChild.id, { blockedDomains: nextBlocked });
                    setBlockDomainDraft('');
                  }}
                >
                  Block Site
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {activeChild.blockedDomains.map((d) => (
                  <span
                    key={d}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 11,
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: 'rgba(255,69,58,0.16)',
                      color: '#ff6961'
                    }}
                  >
                    {d}
                    <button
                      type="button"
                      onClick={() =>
                        window.safariAPI.familyUpdateChild(activeChild.id, {
                          blockedDomains: activeChild.blockedDomains.filter((x) => x !== d)
                        })
                      }
                      style={{ border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', padding: 0 }}
                    >
                      &times;
                    </button>
                  </span>
                ))}
              </div>
            </div>

            {/* Child Browsing History with Block Button */}
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, marginBottom: 5 }}>
                {activeChild.name}&apos;s Browsing History ({activeChild.history.length})
              </div>
              <div style={{ maxHeight: 150, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                {activeChild.history.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>No history recorded yet in Child mode.</div>
                ) : (
                  activeChild.history.slice(0, 30).map((h, i) => {
                    let host = '';
                    try {
                      host = new URL(h.url).hostname.replace(/^www\./, '');
                    } catch {
                      host = h.url;
                    }
                    const alreadyBlocked = activeChild.blockedDomains.includes(host);
                    return (
                      <div
                        key={`${h.url}-${i}`}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '5px 8px',
                          borderRadius: 7,
                          background: 'var(--bg-subtle)',
                          fontSize: 11.5
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {h.title}
                          </div>
                          <div style={{ fontSize: 10, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {h.url}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="pill-btn"
                          disabled={alreadyBlocked}
                          style={{ fontSize: 10.5, padding: '2px 8px', flexShrink: 0 }}
                          onClick={() => {
                            if (!host) return;
                            window.safariAPI.familyUpdateChild(activeChild.id, {
                              blockedDomains: [...activeChild.blockedDomains, host]
                            });
                          }}
                        >
                          <Ban size={10} style={{ marginRight: 3, verticalAlign: 'middle' }} />
                          {alreadyBlocked ? 'Blocked' : 'Block'}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Child Website Access Requests */}
      <div className="glass-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ fontSize: 12.5, fontWeight: 700 }}>
          Child Access Requests ({familySafety.accessRequests.filter((r) => r.status === 'pending').length} pending)
        </div>
        {familySafety.accessRequests.length === 0 ? (
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>No access requests yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 160, overflowY: 'auto' }}>
            {familySafety.accessRequests.map((req) => (
              <div
                key={req.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '6px 9px',
                  borderRadius: 8,
                  background: 'var(--bg-subtle)',
                  fontSize: 11.5
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontWeight: 700 }}>
                    {req.childName} requested {req.hostname}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                    {req.reason} • Status: {req.status.toUpperCase()}
                  </div>
                </div>
                {req.status === 'pending' && (
                  <div style={{ display: 'flex', gap: 5, flexShrink: 0 }}>
                    <button
                      type="button"
                      className="pill-btn primary"
                      style={{ fontSize: 10.5, padding: '3px 8px', background: '#30d158', borderColor: '#30d158' }}
                      onClick={() => window.safariAPI.familyResolveRequest(req.id, true)}
                    >
                      <Check size={11} /> Approve
                    </button>
                    <button
                      type="button"
                      className="pill-btn"
                      style={{ fontSize: 10.5, padding: '3px 8px' }}
                      onClick={() => window.safariAPI.familyResolveRequest(req.id, false)}
                    >
                      <X size={11} /> Deny
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
