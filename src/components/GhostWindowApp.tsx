import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  EyeOff,
  Ghost,
  Globe,
  Minus,
  Plus,
  RotateCw,
  ShieldCheck,
  Square,
  X
} from 'lucide-react';
import { GhostStateSnapshot } from '../../shared/types';
import { GhostAuthModal } from './GhostAuthModal';

export const GhostWindowApp: React.FC = () => {
  const [state, setState] = useState<GhostStateSnapshot | null>(null);
  const [urlText, setUrlText] = useState('');
  const [unlockOpen, setUnlockOpen] = useState(false);
  const [swipeBanner, setSwipeBanner] = useState('');
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
    window.safariAPI.getGhostState().then(setState);
    return window.safariAPI.onGhostStateChange(setState);
  }, []);

  const activeTab = state?.tabs.find((t) => t.id === state.activeTabId);

  useEffect(() => {
    if (!activeTab) return;
    setUrlText(activeTab.isStartPage ? '' : activeTab.url);
  }, [activeTab?.id, activeTab?.url, activeTab?.isStartPage]);

  useEffect(() => {
    window.safariAPI.setGhostLayoutMetrics({
      topBarHeight: 86,
      sidebarWidth: 0,
      chatDrawerWidth: 0,
      hasOverlay: unlockOpen
    });
  }, [unlockOpen]);

  const triggerDecoyOrReturn = () => {
    if (!state) return;
    if (!state.decoyActive) {
      window.safariAPI.setGhostDecoyActive(true);
    } else {
      setUnlockOpen(true);
    }
  };

  // Pointer swipe gesture: Swipe Left -> Decoy Screen, Swipe Down -> Close & Wipe
  const handlePointerDown = (e: React.PointerEvent) => {
    swipeStartRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!swipeStartRef.current) return;
    const dx = e.clientX - swipeStartRef.current.x;
    const dy = e.clientY - swipeStartRef.current.y;
    swipeStartRef.current = null;

    if (dy > 110 && Math.abs(dy) > Math.abs(dx)) {
      window.safariAPI.ghostCloseAndWipe();
      return;
    }
    if (dx < -90 && Math.abs(dx) > Math.abs(dy)) {
      triggerDecoyOrReturn();
    }
  };

  if (!state) return null;

  return (
    <div
      className="browser-shell"
      data-theme="dark"
      data-private="true"
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <header className="chrome-header">
        <div className="toolbar-row">
          <div className="nav-cluster no-drag">
            <div
              className="group-pill"
              style={{ background: 'rgba(191, 90, 242, 0.22)', color: '#f3d9ff' }}
              title="Isolated Sandboxed Ghost Window (Oil in Water)"
            >
              <Ghost size={14} color="#bf5af2" />
              <span>{state.decoyActive ? 'Normal View' : 'Ghost Sandbox'}</span>
            </div>

            <button
              type="button"
              className="icon-btn"
              disabled={!activeTab?.canGoBack || state.decoyActive}
              onClick={() => activeTab && window.safariAPI.ghostGoBack(activeTab.id)}
              data-tip="Back"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="icon-btn"
              disabled={!activeTab?.canGoForward || state.decoyActive}
              onClick={() => activeTab && window.safariAPI.ghostGoForward(activeTab.id)}
              data-tip="Forward"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div className="url-bar-wrap no-drag">
            <form
              className="url-bar"
              onSubmit={(e) => {
                e.preventDefault();
                if (activeTab && !state.decoyActive) {
                  window.safariAPI.ghostNavigateTab(activeTab.id, urlText);
                }
              }}
            >
              <span className="shield-btn protected">
                <ShieldCheck size={14} />
              </span>
              <input
                type="text"
                className="url-input"
                value={state.decoyActive ? state.decoyUrl : urlText}
                disabled={state.decoyActive}
                placeholder="Sandboxed Ghost search or URL (zero history)..."
                onChange={(e) => setUrlText(e.target.value)}
              />
              {activeTab && !activeTab.isStartPage && !state.decoyActive && (
                <button
                  type="button"
                  className="icon-btn"
                  style={{ width: 24, height: 24 }}
                  onClick={() => window.safariAPI.ghostReloadTab(activeTab.id)}
                >
                  <RotateCw size={13} />
                </button>
              )}
            </form>
          </div>

          <div className="nav-cluster no-drag">
            <button
              type="button"
              className={`pill-btn ${state.decoyActive ? 'primary' : ''}`}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5 }}
              onClick={triggerDecoyOrReturn}
              title="Swipe Left or click to switch to Decoy Website"
            >
              <EyeOff size={13} />
              {state.decoyActive ? 'Return to Ghost (PIN)' : 'Decoy Screen'}
            </button>

            <div className="window-controls">
              <button
                type="button"
                className="win-circle min"
                onClick={() => window.safariAPI.ghostMinimizeWindow()}
                title="Minimize"
              >
                <Minus size={9} strokeWidth={3} />
              </button>
              <button
                type="button"
                className="win-circle max"
                onClick={() => window.safariAPI.ghostMaximizeWindow()}
                title="Maximize"
              >
                <Square size={8} strokeWidth={3} />
              </button>
              <button
                type="button"
                className="win-circle close"
                onClick={() => window.safariAPI.ghostCloseAndWipe()}
                title="Close & Wipe Everything (or Swipe Down)"
              >
                <X size={9} strokeWidth={3} />
              </button>
            </div>
          </div>
        </div>

        {/* Ghost Tabs */}
        <div className="tab-strip no-drag">
          {state.tabs.map((tab) => (
            <div
              key={tab.id}
              className={`tab-item ${tab.id === state.activeTabId ? 'active' : ''}`}
              onClick={() => {
                if (!state.decoyActive) window.safariAPI.ghostActivateTab(tab.id);
              }}
            >
              <Globe size={13} style={{ flexShrink: 0, opacity: 0.75 }} />
              <span className="tab-title">{state.decoyActive ? 'Decoy Page' : tab.title}</span>
              <button
                type="button"
                className="tab-close"
                onClick={(e) => {
                  e.stopPropagation();
                  window.safariAPI.ghostCloseTab(tab.id);
                }}
              >
                <X size={12} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="icon-btn"
            style={{ flexShrink: 0, width: 28, height: 28 }}
            onClick={() => window.safariAPI.ghostCreateTab()}
            title="New Ghost Tab"
          >
            <Plus size={15} />
          </button>
        </div>
      </header>

      <main className="viewport-stage">
        {!state.decoyActive && activeTab?.isStartPage && (
          <div className="start-page wall-aurora" style={{ justifyContent: 'center' }}>
            <div className="glass-card" style={{ maxWidth: 520, textAlign: 'center', padding: 28 }}>
              <Ghost size={36} color="#bf5af2" style={{ marginBottom: 12 }} />
              <h2 style={{ fontSize: 20, fontWeight: 700, marginBottom: 8 }}>Ghost Mode • Sandboxed</h2>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: 16 }}>
                Completely isolated from your main browser &amp; containers. Zero history, zero disk cache, strict sandbox.
              </p>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span>• <strong>Swipe Left</strong> anywhere on the window to switch to the Decoy Website</span>
                <span>• <strong>Swipe Down</strong> to close immediately &amp; wipe session + password</span>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Edge Swipe Strip Indicators */}
      <div
        onMouseEnter={() => setSwipeBanner('Swipe Left to switch Decoy / Swipe Down to Close & Wipe')}
        onMouseLeave={() => setSwipeBanner('')}
        style={{ position: 'fixed', top: 86, left: 0, width: 10, height: 'calc(100% - 86px)', zIndex: 40 }}
      />
      {swipeBanner && (
        <div
          className="glass-card"
          style={{ position: 'fixed', bottom: 16, left: 16, padding: '6px 12px', fontSize: 11.5, zIndex: 50, pointerEvents: 'none' }}
        >
          {swipeBanner}
        </div>
      )}

      {unlockOpen && (
        <GhostAuthModal
          mode="verify"
          title="Re-Enter Ghosted Page"
          subtitle="Enter your session password or use Biometric verification to leave the Decoy Website."
          onVerify={(pw, bio) => window.safariAPI.verifyGhostSessionPassword(pw, bio)}
          onSuccess={() => {
            setUnlockOpen(false);
            window.safariAPI.setGhostDecoyActive(false);
          }}
          onCancel={() => setUnlockOpen(false)}
        />
      )}
    </div>
  );
};
