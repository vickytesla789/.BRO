import React, { useEffect, useState } from 'react';
import { Copy, KeyRound, Lock, LogOut, Radio, Send, Users, X } from 'lucide-react';
import { ChatIdentityStub, ChatRoomState } from '../../shared/types';

interface EncryptedChatDrawerProps {
  onClose: () => void;
}

export const EncryptedChatDrawer: React.FC<EncryptedChatDrawerProps> = ({ onClose }) => {
  const [identity, setIdentity] = useState<ChatIdentityStub | null>(null);
  const [room, setRoom] = useState<ChatRoomState>({
    status: 'disconnected',
    roomUrl: '',
    peerCount: 0,
    peerFingerprints: [],
    messages: []
  });
  const [joinUrl, setJoinUrl] = useState('');
  const [draft, setDraft] = useState('');

  useEffect(() => {
    window.safariAPI.getChatIdentity().then(setIdentity).catch(() => {});
    window.safariAPI.getChatRoomState().then(setRoom).catch(() => {});
    return window.safariAPI.onChatRoomUpdate(setRoom);
  }, []);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    const ok = await window.safariAPI.sendChatMessage(draft.trim());
    if (ok) setDraft('');
  };

  return (
    <aside className="chat-drawer">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 14px',
          borderBottom: '1px solid var(--border-subtle)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Lock size={16} color="var(--shield-green)" />
          <div>
            <div style={{ fontSize: 13.5, fontWeight: 700 }}>Encrypted Chat</div>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
              {room.status === 'disconnected'
                ? identity?.algorithm ?? 'X25519 + ML-KEM-768'
                : `${room.status === 'hosting' ? 'Hosting' : 'Connected'} • ${room.peerCount} peer(s)`}
            </div>
          </div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose}>
          <X size={15} />
        </button>
      </div>

      <div style={{ padding: 12, flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {/* Identity Card */}
        <div className="glass-card" style={{ padding: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 600, marginBottom: 4 }}>
            <KeyRound size={13} color="var(--accent)" />
            <span>Your E2E Key Fingerprint</span>
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', wordBreak: 'break-all', fontFamily: 'monospace' }}>
            {identity?.fingerprint ?? '...'}
          </div>
        </div>

        {/* Room Connection Controls */}
        {room.status === 'disconnected' ? (
          <div className="glass-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              type="button"
              className="pill-btn primary"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
              onClick={() => window.safariAPI.hostChatRoom()}
            >
              <Radio size={14} /> Host Encrypted Room (LAN)
            </button>
            <div style={{ fontSize: 11, color: 'var(--text-secondary)', textAlign: 'center' }}>or join an existing room</div>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                placeholder="ws://192.168.x.x:port"
                value={joinUrl}
                onChange={(e) => setJoinUrl(e.target.value)}
                style={{
                  flex: 1,
                  padding: '6px 8px',
                  borderRadius: 7,
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-url-bar)',
                  fontSize: 12
                }}
              />
              <button
                type="button"
                className="pill-btn"
                onClick={() => joinUrl.trim() && window.safariAPI.joinChatRoom(joinUrl)}
              >
                Join
              </button>
            </div>
            {room.error && <div style={{ fontSize: 11, color: 'var(--danger)' }}>{room.error}</div>}
          </div>
        ) : (
          <div className="glass-card" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 11.5 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>
                <Users size={13} color="var(--shield-green)" />
                {room.peerCount} Peer(s) Paired
              </span>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 24, height: 24 }}
                onClick={() => window.safariAPI.leaveChatRoom()}
                title="Leave Room"
              >
                <LogOut size={13} />
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontFamily: 'monospace', color: 'var(--text-secondary)' }}>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
                {room.roomUrl}
              </span>
              <button
                type="button"
                className="icon-btn"
                style={{ width: 22, height: 22 }}
                onClick={() => navigator.clipboard.writeText(room.roomUrl)}
                title="Copy Room URL"
              >
                <Copy size={12} />
              </button>
            </div>
          </div>
        )}

        {/* Messages */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {room.messages.map((m) => (
            <div
              key={m.id}
              className="glass-card"
              style={{
                padding: '8px 10px',
                alignSelf: m.isSelf ? 'flex-end' : 'flex-start',
                maxWidth: '90%',
                background: m.isSelf ? 'var(--accent-soft)' : 'var(--bg-surface-elevated)'
              }}
            >
              <div style={{ fontSize: 12.5 }}>{m.text}</div>
              <div style={{ fontSize: 9.5, color: 'var(--text-secondary)', fontFamily: 'monospace', marginTop: 3 }}>
                {m.isSelf ? 'You' : m.senderFingerprint.slice(0, 11)} • {m.ciphertextPreview}
              </div>
            </div>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleSend}
        style={{
          padding: 10,
          borderTop: '1px solid var(--border-subtle)',
          display: 'flex',
          gap: 6
        }}
      >
        <input
          type="text"
          value={draft}
          disabled={room.status === 'disconnected'}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={room.status === 'disconnected' ? 'Host or join a room first...' : 'Send E2E encrypted message...'}
          style={{
            flex: 1,
            padding: '7px 10px',
            borderRadius: 8,
            border: '1px solid var(--border-subtle)',
            background: 'var(--bg-url-bar)',
            fontSize: 12.5,
            outline: 'none'
          }}
        />
        <button type="submit" disabled={room.status === 'disconnected'} className="pill-btn primary" title="Send Encrypted">
          <Send size={13} />
        </button>
      </form>
    </aside>
  );
};
