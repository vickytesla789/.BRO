import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileUp,
  Globe,
  Lock,
  MessageSquare,
  Radio,
  Send,
  ShieldCheck,
  Users,
  Wifi,
  X
} from 'lucide-react';
import { MeshNetworkService } from '../services/meshNetwork';

interface NetworkHubPanelProps {
  onClose: () => void;
}

function identiconColor(peerId: string): string {
  let hash = 0;
  for (let i = 0; i < peerId.length; i++) {
    hash = (hash * 31 + peerId.charCodeAt(i)) >>> 0;
  }
  const hue = hash % 360;
  return `hsl(${hue}, 72%, 52%)`;
}

export const NetworkHubPanel: React.FC<NetworkHubPanelProps> = ({ onClose }) => {
  const meshRef = useRef<MeshNetworkService | null>(null);
  const [, setTick] = useState(0);
  const [profile, setProfile] = useState<{ peerId: string; displayName: string; identityPkBase64: string } | null>(null);
  const [nameDraft, setNameDraft] = useState('');
  const [editingName, setEditingName] = useState(false);
  const [mode, setMode] = useState<'lan' | 'wan'>('lan');
  const [discoveryActive, setDiscoveryActive] = useState(false);
  const [wanUrlDraft, setWanUrlDraft] = useState('');
  const [poolIdDraft, setPoolIdDraft] = useState('General-LAN');
  const [poolPasscode, setPoolPasscode] = useState('');
  const [isPoolHost, setIsPoolHost] = useState(false);
  const [activeTab, setActiveTab] = useState<'peers' | 'pool'>('peers');
  const [selectedB2BPeerId, setSelectedB2BPeerId] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const directFileInputRef = useRef<HTMLInputElement | null>(null);
  const directFileTargetPeerRef = useRef<string | null>(null);
  const poolFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const mesh = new MeshNetworkService();
    meshRef.current = mesh;
    const unsub = mesh.subscribe(() => setTick((t) => t + 1));

    (async () => {
      try {
        const p = await window.retinaxNetwork.getProfile();
        setProfile(p);
        setNameDraft(p.displayName);
        const res = await window.retinaxNetwork.startDiscovery('lan', 'General-LAN');
        setDiscoveryActive(res.ok);
        if (!res.ok && res.error) setStatusMsg(res.error);
        await mesh.init();
      } catch (err) {
        setStatusMsg((err as Error).message || 'Mesh initialization error');
      }
    })();

    return () => {
      unsub();
      mesh.dispose();
    };
  }, []);

  const mesh = meshRef.current;
  const peers = mesh?.getPeers() ?? [];
  const poolMembers = useMemo(
    () => peers.filter((p) => p.poolId === poolIdDraft),
    [peers, poolIdDraft, mesh]
  );
  const b2bMessages = mesh?.getMessages('b2b', selectedB2BPeerId || undefined) ?? [];
  const poolMessages = mesh?.getMessages('pool') ?? [];
  const sharedFiles = (mesh?.getSharedFiles() ?? []).filter((f) => f.poolId === poolIdDraft);

  const handleToggleMode = async (nextMode: 'lan' | 'wan') => {
    setMode(nextMode);
    setStatusMsg('');
    if (nextMode === 'wan') {
      await window.retinaxNetwork.setWanConfig({
        signalingServerUrl: wanUrlDraft.trim(),
        iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
      });
    }
    const res = await window.retinaxNetwork.startDiscovery(nextMode, poolIdDraft);
    setDiscoveryActive(res.ok);
    if (!res.ok && res.error) {
      setStatusMsg(res.error);
    }
  };

  const handleSaveToKattabomman = async (fileId: string) => {
    const rec = mesh?.getSharedFiles().find((f) => f.fileId === fileId);
    if (!rec?.downloadedBytes) return;
    const safeKey = `pool_${rec.fileName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 40)}`;
    let b64 = '';
    for (let i = 0; i < rec.downloadedBytes.length; i++) {
      b64 += String.fromCharCode(rec.downloadedBytes[i]);
    }
    await window.kattabomman.save(safeKey, {
      fileName: rec.fileName,
      sha256Hex: rec.sha256Hex,
      savedAt: Date.now(),
      contentBase64: btoa(b64)
    });
    setStatusMsg(`Saved "${rec.fileName}" encrypted inside Kattabomman (.rtxvault).`);
  };

  return (
    <aside
      className="glass-card"
      style={{
        width: 390,
        flexShrink: 0,
        height: '100%',
        borderRadius: 0,
        borderLeft: '1px solid var(--border-subtle)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        position: 'relative',
        zIndex: 30
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '11px 14px',
          borderBottom: '1px solid var(--border-subtle)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Radio size={15} color="var(--accent)" />
          <span style={{ fontSize: 13.5, fontWeight: 700 }}>.BROWSER Mesh Hub</span>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} title="Close Mesh Hub">
          <X size={14} />
        </button>
      </div>

      {/* User Identity Badge */}
      <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: identiconColor(profile?.peerId || 'RTX'),
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 800,
              fontSize: 13,
              flexShrink: 0
            }}
          >
            {(profile?.displayName || 'RX').slice(0, 2).toUpperCase()}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            {editingName ? (
              <div style={{ display: 'flex', gap: 4 }}>
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '3px 6px',
                    borderRadius: 6,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-surface)',
                    fontSize: 12
                  }}
                />
                <button
                  type="button"
                  className="pill-btn primary"
                  style={{ fontSize: 11, padding: '2px 8px' }}
                  onClick={async () => {
                    const updated = await window.retinaxNetwork.setDisplayName(nameDraft);
                    setProfile(updated);
                    setEditingName(false);
                  }}
                >
                  Save
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {profile?.displayName || 'Loading...'}
                </span>
                <button
                  type="button"
                  style={{ fontSize: 10.5, color: 'var(--accent)', cursor: 'pointer' }}
                  onClick={() => setEditingName(true)}
                >
                  Edit
                </button>
              </div>
            )}
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
              {profile?.peerId || 'RTX-....-....'} • Ed25519
            </div>
          </div>
        </div>

        {/* LAN / WAN Mode Bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 9, gap: 6 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              fontSize: 11,
              fontWeight: 600,
              padding: '3px 8px',
              borderRadius: 999,
              background: mode === 'lan' && discoveryActive ? 'rgba(48, 209, 88, 0.16)' : 'rgba(255, 159, 10, 0.16)',
              color: mode === 'lan' && discoveryActive ? '#30d158' : '#ff9f0a'
            }}
          >
            {mode === 'lan' ? <Wifi size={11} /> : <Globe size={11} />}
            {mode === 'lan' ? 'LAN / Wi-Fi Active' : 'Internet WAN'}
          </span>

          <div style={{ display: 'flex', gap: 4 }}>
            <button
              type="button"
              className={`pill-btn ${mode === 'lan' ? 'primary' : ''}`}
              style={{ fontSize: 11, padding: '3px 8px' }}
              onClick={() => handleToggleMode('lan')}
            >
              LAN
            </button>
            <button
              type="button"
              className={`pill-btn ${mode === 'wan' ? 'primary' : ''}`}
              style={{ fontSize: 11, padding: '3px 8px' }}
              onClick={() => handleToggleMode('wan')}
            >
              Internet WAN
            </button>
          </div>
        </div>

        {mode === 'wan' && (
          <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
            <input
              type="text"
              placeholder="wss://signaling.yourdomain.com (future WAN)"
              value={wanUrlDraft}
              onChange={(e) => setWanUrlDraft(e.target.value)}
              style={{
                flex: 1,
                padding: '4px 8px',
                borderRadius: 6,
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                fontSize: 11.5
              }}
            />
            <button
              type="button"
              className="pill-btn primary"
              style={{ fontSize: 11, padding: '3px 8px' }}
              onClick={() => handleToggleMode('wan')}
            >
              Connect
            </button>
          </div>
        )}
        {statusMsg && <div style={{ fontSize: 11, color: 'var(--accent)', marginTop: 5 }}>{statusMsg}</div>}
      </div>

      {/* Mode Tabs */}
      <div style={{ display: 'flex', borderBottom: '1px solid var(--border-subtle)', padding: '6px 10px', gap: 6 }}>
        <button
          type="button"
          className={`pill-btn ${activeTab === 'peers' ? 'primary' : ''}`}
          style={{ flex: 1, fontSize: 12, justifyContent: 'center' }}
          onClick={() => setActiveTab('peers')}
        >
          <MessageSquare size={13} /> Nearby B2B ({peers.length})
        </button>
        <button
          type="button"
          className={`pill-btn ${activeTab === 'pool' ? 'primary' : ''}`}
          style={{ flex: 1, fontSize: 12, justifyContent: 'center' }}
          onClick={async () => {
            setActiveTab('pool');
            await mesh?.setPoolId(poolIdDraft);
            await mesh?.connectPoolMesh();
          }}
        >
          <Users size={13} /> Community Pool
        </button>
      </div>

      {/* Hidden File Inputs */}
      <input
        ref={directFileInputRef}
        type="file"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          const target = directFileTargetPeerRef.current;
          e.target.value = '';
          if (f && target && mesh) {
            await mesh.connectPeer(target);
            const ok = await mesh.sendB2BFile(target, f);
            setStatusMsg(ok ? `Sent "${f.name}" encrypted via XChaCha20-Poly1305.` : 'Peer channel still negotiating — try again.');
          }
        }}
      />
      <input
        ref={poolFileInputRef}
        type="file"
        style={{ display: 'none' }}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f && mesh) {
            await mesh.publishPoolFile(f);
            setStatusMsg(`Published "${f.name}" to pool ${poolIdDraft}.`);
          }
        }}
      />

      {/* Body */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {activeTab === 'peers' ? (
          <>
            {peers.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: 10, textAlign: 'center' }}>
                Scanning LAN/Wi-Fi via mDNS (<code>_retinax-p2p._tcp.local</code>)... No other .BROWSER peers detected yet.
              </div>
            ) : (
              peers.map((peer) => {
                const isEnc = mesh?.isPeerEncryptedConnected(peer.peerId);
                return (
                  <div
                    key={peer.peerId}
                    className="glass-card"
                    style={{
                      padding: 10,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7,
                      border: selectedB2BPeerId === peer.peerId ? '1px solid var(--accent)' : undefined
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 700 }}>{peer.displayName}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)', fontFamily: 'monospace' }}>
                          {peer.peerId} • {peer.host}
                        </div>
                      </div>
                      {isEnc && (
                        <span style={{ fontSize: 10.5, color: '#30d158', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <Lock size={10} /> PQ-E2EE
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className="pill-btn primary"
                        style={{ flex: 1, fontSize: 11.5 }}
                        onClick={async () => {
                          setSelectedB2BPeerId(peer.peerId);
                          await mesh?.connectPeer(peer.peerId);
                        }}
                      >
                        Start Encrypted B2B Chat
                      </button>
                      <button
                        type="button"
                        className="pill-btn"
                        style={{ fontSize: 11.5 }}
                        onClick={() => {
                          directFileTargetPeerRef.current = peer.peerId;
                          directFileInputRef.current?.click();
                        }}
                      >
                        <FileUp size={12} /> Send File
                      </button>
                    </div>
                  </div>
                );
              })
            )}

            {selectedB2BPeerId && (
              <div className="glass-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent)' }}>
                  B2B Channel: {peers.find((p) => p.peerId === selectedB2BPeerId)?.displayName || selectedB2BPeerId}
                </div>
                <div style={{ maxHeight: 190, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {b2bMessages.length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      X25519 + ML-KEM-768 + XChaCha20-Poly1305 channel ready.
                    </div>
                  ) : (
                    b2bMessages.map((m) => (
                      <div
                        key={m.id}
                        style={{
                          alignSelf: m.isSelf ? 'flex-end' : 'flex-start',
                          maxWidth: '85%',
                          padding: '6px 9px',
                          borderRadius: 8,
                          background: m.isSelf ? 'var(--accent-soft)' : 'var(--bg-url-bar)',
                          fontSize: 12
                        }}
                      >
                        <div style={{ fontSize: 10, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span>{m.senderName}</span>
                          {m.verified && <CheckCircle2 size={10} color="#30d158" />}
                        </div>
                        <div>{m.text}</div>
                      </div>
                    ))
                  )}
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!chatInput.trim()) return;
                    const txt = chatInput.trim();
                    setChatInput('');
                    const ok = await mesh?.sendB2BMessage(selectedB2BPeerId, txt);
                    if (!ok) setStatusMsg('Connecting DataChannel — try again in a moment.');
                  }}
                  style={{ display: 'flex', gap: 6 }}
                >
                  <input
                    type="text"
                    placeholder="Encrypted B2B message..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '6px 8px',
                      borderRadius: 7,
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--bg-url-bar)',
                      fontSize: 12
                    }}
                  />
                  <button type="submit" className="pill-btn primary">
                    <Send size={12} />
                  </button>
                </form>
              </div>
            )}
          </>
        ) : (
          <>
            {/* Create Pool (Host / Admin) or Join Pool */}
            <div className="glass-card" style={{ padding: 9, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', display: 'flex', justifyContent: 'space-between' }}>
                <span>COMMUNITY POOL ({isPoolHost ? 'HOST / ADMIN' : 'MEMBER'})</span>
                {isPoolHost && (
                  <span style={{ color: '#30d158', fontSize: 10.5 }}>Admin Active</span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  placeholder="Pool name (e.g. General-LAN)..."
                  value={poolIdDraft}
                  onChange={(e) => setPoolIdDraft(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '6px 8px',
                    borderRadius: 7,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    fontSize: 12
                  }}
                />
                <input
                  type="password"
                  placeholder="Passcode (opt)"
                  value={poolPasscode}
                  onChange={(e) => setPoolPasscode(e.target.value)}
                  style={{
                    width: 95,
                    padding: '6px 8px',
                    borderRadius: 7,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    fontSize: 12
                  }}
                />
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="pill-btn primary"
                  style={{ flex: 1, fontSize: 11.5 }}
                  onClick={async () => {
                    const name = poolIdDraft.trim() || 'General-LAN';
                    const fullPool = poolPasscode.trim() ? `${name}#${poolPasscode.trim()}` : name;
                    setIsPoolHost(true);
                    await mesh?.setPoolId(fullPool);
                    await window.retinaxNetwork.startDiscovery(mode, fullPool);
                    await mesh?.connectPoolMesh();
                    setStatusMsg(`Created & hosting Pool "${name}" as Admin/Host.`);
                  }}
                >
                  Create Pool (Host / Admin)
                </button>
                <button
                  type="button"
                  className="pill-btn"
                  style={{ fontSize: 11.5 }}
                  onClick={async () => {
                    const name = poolIdDraft.trim() || 'General-LAN';
                    const fullPool = poolPasscode.trim() ? `${name}#${poolPasscode.trim()}` : name;
                    setIsPoolHost(false);
                    await mesh?.setPoolId(fullPool);
                    await window.retinaxNetwork.startDiscovery(mode, fullPool);
                    await mesh?.connectPoolMesh();
                    setStatusMsg(`Joined Community Pool "${name}".`);
                  }}
                >
                  Join Pool
                </button>
              </div>
            </div>

            {/* Active Pool Members */}
            <div className="glass-card" style={{ padding: 9 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 5 }}>
                POOL MEMBERS ({poolMembers.length + 1})
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                <span style={{ fontSize: 11, padding: '2px 7px', borderRadius: 999, background: 'var(--accent-soft)', color: 'var(--accent)', fontWeight: 600 }}>
                  {profile?.displayName} ({isPoolHost ? 'Host / Admin' : 'Verified'})
                </span>
                {poolMembers.map((m) => (
                  <span key={m.peerId} style={{ fontSize: 11, padding: '2px 7px', borderRadius: 999, background: 'var(--bg-url-bar)', border: '1px solid var(--border-subtle)' }}>
                    {m.displayName} ({m.peerId})
                  </span>
                ))}
              </div>
            </div>

            {/* Shared File Shelf */}
            <div className="glass-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 7 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11.5, fontWeight: 700 }}>SHARED POOL FILES</span>
                <button
                  type="button"
                  className="pill-btn"
                  style={{ fontSize: 11, padding: '3px 8px' }}
                  onClick={() => poolFileInputRef.current?.click()}
                >
                  <FileUp size={12} /> Share File
                </button>
              </div>

              {sharedFiles.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>No files shared in {poolIdDraft} yet.</div>
              ) : (
                sharedFiles.map((f) => (
                  <div
                    key={f.fileId}
                    style={{
                      padding: '7px 9px',
                      borderRadius: 8,
                      background: 'var(--bg-url-bar)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {f.fileName}
                        </div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                          {Math.max(1, Math.round(f.sizeBytes / 1024))} KB • by {f.ownerName}
                        </div>
                      </div>
                      {f.ownerPeerId !== profile?.peerId && !f.downloadedBytes && (
                        <button
                          type="button"
                          className="pill-btn primary"
                          style={{ fontSize: 11, padding: '3px 8px' }}
                          onClick={() => mesh?.requestPoolFile(f.fileId)}
                        >
                          <Download size={11} /> Get
                        </button>
                      )}
                      {f.downloadedBytes && (
                        <button
                          type="button"
                          className="pill-btn primary"
                          style={{ fontSize: 11, padding: '3px 8px' }}
                          onClick={() => handleSaveToKattabomman(f.fileId)}
                        >
                          <ShieldCheck size={11} /> Save to Kattabomman Vault
                        </button>
                      )}
                    </div>
                    {f.progress > 0 && f.progress < 100 && (
                      <div style={{ height: 4, borderRadius: 2, background: 'var(--border-subtle)', overflow: 'hidden' }}>
                        <div style={{ width: `${f.progress}%`, height: '100%', background: 'var(--accent)' }} />
                      </div>
                    )}
                    {f.verifiedHash && (
                      <div style={{ fontSize: 10, color: '#30d158' }}>SHA-256 Verified</div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Pool Group Chat */}
            <div className="glass-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>
                POOL CHAT ({poolIdDraft})
              </div>
              <div style={{ maxHeight: 170, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5 }}>
                {poolMessages.length === 0 ? (
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    Messages are Ed25519-signed and XChaCha20-Poly1305 encrypted.
                  </div>
                ) : (
                  poolMessages.map((m) => (
                    <div
                      key={m.id}
                      style={{
                        alignSelf: m.isSelf ? 'flex-end' : 'flex-start',
                        maxWidth: '85%',
                        padding: '6px 9px',
                        borderRadius: 8,
                        background: m.isSelf ? 'var(--accent-soft)' : 'var(--bg-url-bar)',
                        fontSize: 12
                      }}
                    >
                      <div style={{ fontSize: 10, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <span>{m.senderName}</span>
                        {m.verified && <CheckCircle2 size={10} color="#30d158" />}
                      </div>
                      <div>{m.text}</div>
                    </div>
                  ))
                )}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!chatInput.trim()) return;
                  const txt = chatInput.trim();
                  setChatInput('');
                  await mesh?.sendPoolMessage(txt);
                }}
                style={{ display: 'flex', gap: 6 }}
              >
                <input
                  type="text"
                  placeholder={`Message ${poolIdDraft}...`}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '6px 8px',
                    borderRadius: 7,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-url-bar)',
                    fontSize: 12
                  }}
                />
                <button type="submit" className="pill-btn primary">
                  <Send size={12} />
                </button>
              </form>
            </div>
          </>
        )}
      </div>
    </aside>
  );
};
