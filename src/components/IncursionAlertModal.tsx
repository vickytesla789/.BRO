import React, { useState } from 'react';
import {
  AlertOctagon,
  Ban,
  Eye,
  Ghost,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X
} from 'lucide-react';
import { IncursionCategory, TabIncursionState } from '../../shared/types';

interface IncursionAlertModalProps {
  incursion: TabIncursionState;
  initialShowRequests?: boolean;
  onCloseWebsite: (blockDomain: boolean) => void;
  onBlockDomain: (hostname: string) => void;
  onEscapeAdGate: () => void;
  onDismiss: () => void;
}

const CATEGORY_LABELS: Record<IncursionCategory, string> = {
  'data-leak': 'Data Leak / Stealer Attempt',
  hacker: 'Hacker / Malicious Payload',
  spammer: 'Spammer / Popup Flood',
  'ad-burst': 'Aggressive Ad Burst',
  'ad-gate': 'Click / Watch Ad Gate'
};

export const IncursionAlertModal: React.FC<IncursionAlertModalProps> = ({
  incursion,
  initialShowRequests = false,
  onCloseWebsite,
  onBlockDomain,
  onEscapeAdGate,
  onDismiss
}) => {
  const [showRequests, setShowRequests] = useState(initialShowRequests);
  const [blockedHosts, setBlockedHosts] = useState<Record<string, boolean>>({});

  const isCritical = incursion.level === 'critical';
  const accent = isCritical ? '#ff453a' : '#ff9f0a';

  const handleBlockHost = (host: string) => {
    setBlockedHosts((prev) => ({ ...prev, [host]: true }));
    onBlockDomain(host);
  };

  return (
    <div
      className="modal-overlay"
      style={{
        zIndex: 9998,
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
        background: 'rgba(10, 12, 20, 0.72)'
      }}
      onClick={onDismiss}
    >
      <div
        className="modal-card"
        style={{
          width: showRequests ? 680 : 520,
          maxWidth: '92vw',
          maxHeight: '86vh',
          display: 'flex',
          flexDirection: 'column',
          padding: 22,
          border: `1.5px solid ${isCritical ? 'rgba(255, 69, 58, 0.58)' : 'rgba(255, 159, 10, 0.55)'}`,
          boxShadow: `0 22px 54px ${isCritical ? 'rgba(255, 69, 58, 0.24)' : 'rgba(255, 159, 10, 0.2)'}`,
          transition: 'width 0.18s ease'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: isCritical ? 'rgba(255, 69, 58, 0.16)' : 'rgba(255, 159, 10, 0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              {isCritical ? <AlertOctagon size={22} color={accent} /> : <ShieldAlert size={22} color={accent} />}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                <span
                  style={{
                    fontSize: 10.5,
                    fontWeight: 700,
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    padding: '2px 7px',
                    borderRadius: 999,
                    background: isCritical ? 'rgba(255, 69, 58, 0.18)' : 'rgba(255, 159, 10, 0.18)',
                    color: accent
                  }}
                >
                  {isCritical ? 'Incursion Alert • Critical' : 'Incursion Alert • Warning'}
                </span>
                <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  {CATEGORY_LABELS[incursion.category]}
                </span>
              </div>
              <h3 style={{ fontSize: 15.5, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                {incursion.title}
              </h3>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                Target host: <strong style={{ color: 'var(--text-primary)' }}>{incursion.hostname || 'Current Page'}</strong>
              </div>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onDismiss} title="Dismiss alert">
            <X size={15} />
          </button>
        </div>

        {/* Threat Summary */}
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 10,
            background: isCritical ? 'rgba(255, 69, 58, 0.1)' : 'rgba(255, 159, 10, 0.1)',
            border: `1px solid ${isCritical ? 'rgba(255, 69, 58, 0.25)' : 'rgba(255, 159, 10, 0.25)'}`,
            fontSize: 12.5,
            lineHeight: 1.5,
            color: 'var(--text-primary)',
            marginBottom: 12
          }}
        >
          <div>{incursion.summary || 'Suspicious network or script activity attempting to exfiltrate data or hijack this session.'}</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>
            Suggested action: <strong>Close the website</strong> immediately or <strong>Review the requests</strong> to inspect what was intercepted.
          </div>
        </div>

        {/* Live Shield Counters */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: 8,
            marginBottom: 14
          }}
        >
          <div style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg-subtle)', textAlign: 'center' }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: accent }}>{incursion.requests.length}</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>Threat Requests</div>
          </div>
          <div style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg-subtle)', textAlign: 'center' }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#30d158' }}>{incursion.adsGhosted}</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>Ads Ghosted</div>
          </div>
          <div style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg-subtle)', textAlign: 'center' }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#64d2ff' }}>{incursion.popupsBlocked}</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>Popups Blocked</div>
          </div>
          <div style={{ padding: '8px 10px', borderRadius: 8, background: 'var(--bg-subtle)', textAlign: 'center' }}>
            <div style={{ fontSize: 15, fontWeight: 700, color: '#bf5af2' }}>{incursion.adGatesEscaped}</div>
            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>Gates Escaped</div>
          </div>
        </div>

        {/* Primary Action Buttons */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: showRequests ? 12 : 0 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="pill-btn primary"
              style={{
                background: '#ff453a',
                borderColor: '#ff453a',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
              onClick={() => onCloseWebsite(false)}
            >
              <Trash2 size={13} />
              Close Website
            </button>
            <button
              type="button"
              className="pill-btn"
              style={{
                borderColor: 'rgba(255, 69, 58, 0.45)',
                color: '#ff6961',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6
              }}
              onClick={() => onCloseWebsite(true)}
            >
              <Ban size={13} />
              Close &amp; Block Site
            </button>
            <button
              type="button"
              className="pill-btn"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={() => setShowRequests((v) => !v)}
            >
              <Eye size={13} />
              {showRequests ? 'Hide Requests' : `Review Requests (${incursion.requests.length})`}
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="pill-btn"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
              onClick={onEscapeAdGate}
              title="Solve and remove click/watch-to-continue ad overlays"
            >
              <Sparkles size={13} />
              Escape Ad Gate
            </button>
            <button type="button" className="pill-btn" onClick={onDismiss}>
              Dismiss
            </button>
          </div>
        </div>

        {/* Expandable Request Inspector */}
        {showRequests && (
          <div
            style={{
              marginTop: 4,
              borderTop: '1px solid var(--border-subtle)',
              paddingTop: 10,
              overflowY: 'auto',
              maxHeight: 280,
              display: 'flex',
              flexDirection: 'column',
              gap: 8
            }}
          >
            {incursion.requests.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '12px 0', textAlign: 'center' }}>
                <ShieldCheck size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                No suspicious network requests logged on this tab yet.
              </div>
            ) : (
              incursion.requests.map((req) => {
                const isBlocked = req.action === 'blocked' || blockedHosts[req.hostname];
                return (
                  <div
                    key={req.id}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      fontSize: 11.5
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 700,
                            padding: '1px 6px',
                            borderRadius: 4,
                            background: isBlocked ? 'rgba(255, 69, 58, 0.18)' : 'rgba(255, 159, 10, 0.18)',
                            color: isBlocked ? '#ff453a' : '#ff9f0a'
                          }}
                        >
                          {isBlocked ? 'BLOCKED' : 'FLAGGED'}
                        </span>
                        <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          {req.method} • {req.resourceType}
                        </span>
                        <span style={{ color: 'var(--text-secondary)' }}>{req.hostname}</span>
                      </div>
                      <div style={{ color: 'var(--text-primary)', marginBottom: 2 }}>{req.reason}</div>
                      <div
                        style={{
                          fontSize: 10.5,
                          color: 'var(--text-secondary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                        title={req.url}
                      >
                        {req.url}
                      </div>
                    </div>
                    <button
                      type="button"
                      className="pill-btn"
                      disabled={Boolean(blockedHosts[req.hostname])}
                      style={{ fontSize: 10.5, padding: '3px 9px', flexShrink: 0 }}
                      onClick={() => handleBlockHost(req.hostname)}
                    >
                      {blockedHosts[req.hostname] ? (
                        'Blocked'
                      ) : (
                        <>
                          <Ghost size={11} style={{ marginRight: 4, verticalAlign: 'middle' }} />
                          Block Host
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
