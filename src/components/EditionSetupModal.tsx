import React, { useState } from 'react';
import { Cpu, HardDrive, MemoryStick, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { AppEdition, SystemSpecsProfile } from '../../shared/types';

interface EditionSetupModalProps {
  specs: SystemSpecsProfile;
  onSelectEdition: (edition: AppEdition) => Promise<void> | void;
  onClose?: () => void;
}

export const EditionSetupModal: React.FC<EditionSetupModalProps> = ({
  specs,
  onSelectEdition,
  onClose
}) => {
  const [selected, setSelected] = useState<AppEdition>(specs.recommendedEdition);
  const [busy, setBusy] = useState(false);

  const tierLabel =
    specs.tier === 'low'
      ? 'Low-End PC Detected'
      : specs.tier === 'mid'
        ? 'Mid-Range PC Detected'
        : 'High-End PC Detected';

  const tierColor =
    specs.tier === 'low' ? '#ff9f0a' : specs.tier === 'mid' ? '#64d2ff' : '#30d158';

  const handleConfirm = async () => {
    setBusy(true);
    await onSelectEdition(selected);
    setBusy(false);
    onClose?.();
  };

  return (
    <div
      className="modal-overlay"
      style={{
        zIndex: 9997,
        backdropFilter: 'blur(14px)',
        WebkitBackdropFilter: 'blur(14px)',
        background: 'rgba(10, 12, 20, 0.78)'
      }}
    >
      <div
        className="modal-card"
        style={{
          width: 580,
          maxWidth: '94vw',
          padding: 24,
          border: '1px solid var(--border-subtle)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
              Choose Your .BROWSER Edition
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
              Hardware-aware optimization prioritizing <strong>Speed, Security &amp; Privacy</strong>
            </div>
          </div>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: '3px 9px',
              borderRadius: 999,
              background: 'rgba(255,255,255,0.08)',
              color: tierColor
            }}
          >
            {tierLabel}
          </span>
        </div>

        {/* Hardware Summary */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 8,
            marginBottom: 16
          }}
        >
          <div style={{ padding: '9px 10px', borderRadius: 9, background: 'var(--bg-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-secondary)' }}>
              <MemoryStick size={13} /> RAM
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 3 }}>
              {specs.totalRamGb} GB
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
              {specs.freeRamGb} GB available
            </div>
          </div>

          <div style={{ padding: '9px 10px', borderRadius: 9, background: 'var(--bg-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-secondary)' }}>
              <Cpu size={13} /> Processor
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 3 }}>
              {specs.cpuCores} Cores
            </div>
            <div
              style={{
                fontSize: 10.5,
                color: 'var(--text-secondary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
              title={specs.cpuModel}
            >
              {specs.cpuModel}
            </div>
          </div>

          <div style={{ padding: '9px 10px', borderRadius: 9, background: 'var(--bg-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-secondary)' }}>
              <HardDrive size={13} /> Disk Storage
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 700, marginTop: 3 }}>
              {specs.freeDiskGb} GB Free
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
              of {specs.totalDiskGb} GB total
            </div>
          </div>
        </div>

        {/* Edition Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
          <button
            type="button"
            onClick={() => setSelected('minimal')}
            style={{
              textAlign: 'left',
              padding: 14,
              borderRadius: 11,
              cursor: 'pointer',
              background: selected === 'minimal' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
              border: selected === 'minimal' ? '1.5px solid var(--accent)' : '1px solid var(--border-subtle)',
              color: 'var(--text-primary)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13.5 }}>
                <Zap size={14} color="#30d158" /> Minimal Edition
              </span>
              {specs.recommendedEdition === 'minimal' && (
                <span style={{ fontSize: 10, fontWeight: 700, color: '#30d158' }}>Recommended</span>
              )}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              Built for Low-End PCs. Caps active tabs in RAM (4 max), sleeps idle tabs in 90s, disables heavy blur/wallpapers &amp; background Mesh, while keeping all Security &amp; Privacy shields ON.
            </div>
          </button>

          <button
            type="button"
            onClick={() => setSelected('full')}
            style={{
              textAlign: 'left',
              padding: 14,
              borderRadius: 11,
              cursor: 'pointer',
              background: selected === 'full' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
              border: selected === 'full' ? '1.5px solid var(--accent)' : '1px solid var(--border-subtle)',
              color: 'var(--text-primary)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13.5 }}>
                <Sparkles size={14} color="var(--accent)" /> Full Edition
              </span>
              {specs.recommendedEdition === 'full' && (
                <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent)' }}>Recommended</span>
              )}
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              Built for Mid/High-End PCs. Enables Split View, AI Summary, LAN/Wi-Fi Mesh Hub, glassmorphism UI, and higher tab capacity, scaled automatically to your hardware tier.
            </div>
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: 10,
            borderTop: '1px solid var(--border-subtle)'
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: '#30d158' }}>
            <ShieldCheck size={14} /> Kattabomman, Incursion Alert &amp; Ad Ghosting always active
          </div>
          <button
            type="button"
            className="pill-btn primary"
            disabled={busy}
            onClick={handleConfirm}
          >
            {busy ? 'Applying...' : `Use ${selected === 'minimal' ? 'Minimal' : 'Full'} Edition`}
          </button>
        </div>
      </div>
    </div>
  );
};
