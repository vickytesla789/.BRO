import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Printer, X } from 'lucide-react';
import { PrinterOption, PrintJobOptions } from '../../shared/types';

interface PrintModalProps {
  tabId: string;
  onClose: () => void;
}

export const PrintModal: React.FC<PrintModalProps> = ({ tabId, onClose }) => {
  const [printers, setPrinters] = useState<PrinterOption[]>([]);
  const [moreOpen, setMoreOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(true);

  const [opts, setOpts] = useState<PrintJobOptions>({
    printerName: '__PDF__',
    copies: 1,
    landscape: false,
    colorMode: 'color',
    pagesMode: 'all',
    customPages: '',
    duplexMode: 'simplex',
    paperSize: 'A4',
    scaleMode: 'fit',
    customScale: 100,
    pagesPerSheet: 1,
    marginsMode: 'default',
    marginUnit: 'mm',
    marginTop: 10,
    marginBottom: 10,
    marginLeft: 10,
    marginRight: 10,
    headersAndFooters: true,
    backgroundGraphics: true
  });

  useEffect(() => {
    window.safariAPI.getPrinters(tabId).then((list) => {
      setPrinters(list);
      const def = list.find((p) => p.isDefault) ?? list[0];
      if (def) {
        setOpts((o) => ({
          ...o,
          printerName: def.name,
          colorMode: def.supportsColor ? 'color' : 'monochrome'
        }));
      }
    });
  }, [tabId]);

  // Instant live preview via fast viewport capture
  useEffect(() => {
    let cancelled = false;
    setPreviewLoading(true);
    window.safariAPI.capturePreviewPng(tabId).then((pngUrl) => {
      if (!cancelled) {
        setPreviewUrl(pngUrl);
        setPreviewLoading(false);
      }
    }).catch(() => {
      if (!cancelled) setPreviewLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [tabId]);

  const selectedPrinter = printers.find((p) => p.name === opts.printerName);
  const showColorOption = opts.printerName !== '__PDF__' && Boolean(selectedPrinter?.supportsColor);

  const handlePrint = async () => {
    setBusy(true);
    await window.safariAPI.printWithOptions(tabId, opts);
    setBusy(false);
    onClose();
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 90,
        display: 'flex',
        background: 'rgba(10, 12, 18, 0.78)',
        backdropFilter: 'blur(var(--glass-blur, 28px))'
      }}
      onClick={onClose}
    >
      {/* Left End: Full-Height Print Controls Menu */}
      <aside
        onClick={(e) => e.stopPropagation()}
        style={{
          width: 390,
          height: '100%',
          flexShrink: 0,
          background: 'var(--bg-surface-elevated)',
          backdropFilter: 'blur(var(--glass-blur, 34px)) saturate(210%)',
          borderRight: '1px solid var(--border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: 'var(--shadow-popover)'
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            borderBottom: '1px solid var(--border-subtle)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Printer size={18} color="var(--accent)" />
            <h2 style={{ fontSize: 17, fontWeight: 700 }}>Print</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
          {/* Select Printer */}
          <div>
            <div style={{ fontWeight: 600, marginBottom: 5 }}>Destination / Printer</div>
            <select
              value={opts.printerName}
              onChange={(e) => {
                const name = e.target.value;
                const found = printers.find((p) => p.name === name);
                setOpts({
                  ...opts,
                  printerName: name,
                  colorMode: name === '__PDF__' || found?.supportsColor ? opts.colorMode : 'monochrome'
                });
              }}
              style={{ width: '100%', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)' }}
            >
              <option value="__PDF__">Save as PDF</option>
              {printers.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.displayName}{p.isDefault ? ' (Default)' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Copies with Up/Down symbols */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 600 }}>Copies</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <input
                type="number"
                min={1}
                max={999}
                value={opts.copies}
                onChange={(e) => setOpts({ ...opts, copies: Math.max(1, Number(e.target.value) || 1) })}
                style={{ width: 68, padding: '5px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', textAlign: 'center' }}
              />
              <button
                type="button"
                className="icon-btn"
                onClick={() => setOpts({ ...opts, copies: opts.copies + 1 })}
                title="Increase Copies"
              >
                <ChevronUp size={14} />
              </button>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setOpts({ ...opts, copies: Math.max(1, opts.copies - 1) })}
                title="Decrease Copies"
              >
                <ChevronDown size={14} />
              </button>
            </div>
          </div>

          {/* Layout Radio Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 600 }}>Layout</span>
            <div style={{ display: 'flex', gap: 14 }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="print-layout"
                  checked={!opts.landscape}
                  onChange={() => setOpts({ ...opts, landscape: false })}
                />
                Portrait
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
                <input
                  type="radio"
                  name="print-layout"
                  checked={opts.landscape}
                  onChange={() => setOpts({ ...opts, landscape: true })}
                />
                Landscape
              </label>
            </div>
          </div>

          {/* Colour / Black & White (Displayed when printer supports color) */}
          {showColorOption && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 600 }}>Colour</span>
              <select
                value={opts.colorMode}
                onChange={(e) => setOpts({ ...opts, colorMode: e.target.value as 'color' | 'monochrome' })}
                style={{ width: 165, padding: '5px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)' }}
              >
                <option value="color">Colour</option>
                <option value="monochrome">Black &amp; White</option>
              </select>
            </div>
          )}

          {/* Pages */}
          <div>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Pages</div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: opts.pagesMode === 'custom' ? 8 : 0 }}>
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'odd', label: 'Odd pages' },
                  { id: 'even', label: 'Even' },
                  { id: 'custom', label: 'Custom' }
                ] as const
              ).map((pm) => (
                <button
                  key={pm.id}
                  type="button"
                  className={`pill-btn ${opts.pagesMode === pm.id ? 'primary' : ''}`}
                  onClick={() => setOpts({ ...opts, pagesMode: pm.id })}
                >
                  {pm.label}
                </button>
              ))}
            </div>
            {opts.pagesMode === 'custom' && (
              <input
                type="text"
                placeholder="e.g. 1-5, 11-13"
                value={opts.customPages}
                onChange={(e) => setOpts({ ...opts, customPages: e.target.value })}
                style={{ width: '100%', padding: '6px 10px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', fontSize: 12.5 }}
              />
            )}
          </div>

          {/* Print on both sides */}
          <div>
            <div style={{ fontWeight: 600, marginBottom: 5 }}>Print on both sides</div>
            <select
              value={opts.duplexMode}
              onChange={(e) => setOpts({ ...opts, duplexMode: e.target.value as PrintJobOptions['duplexMode'] })}
              style={{ width: '100%', padding: '7px 10px', borderRadius: 8, border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)' }}
            >
              <option value="simplex">Print on one side</option>
              <option value="longEdge">Print on both sides (flip on long edge)</option>
              <option value="shortEdge">Print on both sides (flip on short edge)</option>
            </select>
          </div>

          {/* More Settings Toggle */}
          <button
            type="button"
            className="pill-btn"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}
            onClick={() => setMoreOpen((v) => !v)}
          >
            <span>More Settings</span>
            {moreOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </button>

          {moreOpen && (
            <div className="glass-card" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ fontWeight: 600 }}>Paper Size</span>
                <select
                  value={opts.paperSize}
                  onChange={(e) => setOpts({ ...opts, paperSize: e.target.value as PrintJobOptions['paperSize'] })}
                  style={{ width: 140, padding: '5px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  <option value="A4">A4 (Default)</option>
                  <option value="A3">A3</option>
                  <option value="A5">A5</option>
                  <option value="Letter">Letter</option>
                  <option value="Legal">Legal</option>
                  <option value="Tabloid">Tabloid</option>
                </select>
              </div>

              <div>
                <div style={{ fontWeight: 600, marginBottom: 6 }}>Scale (%)</div>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    className={`pill-btn ${opts.scaleMode === 'fit' ? 'primary' : ''}`}
                    onClick={() => setOpts({ ...opts, scaleMode: 'fit' })}
                  >
                    Fit
                  </button>
                  <button
                    type="button"
                    className={`pill-btn ${opts.scaleMode === 'actual' ? 'primary' : ''}`}
                    onClick={() => setOpts({ ...opts, scaleMode: 'actual', customScale: 100 })}
                  >
                    Actual
                  </button>
                  <button
                    type="button"
                    className={`pill-btn ${opts.scaleMode === 'custom' ? 'primary' : ''}`}
                    onClick={() => setOpts({ ...opts, scaleMode: 'custom' })}
                  >
                    Custom
                  </button>
                </div>
                {opts.scaleMode === 'custom' && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 8 }}>
                    <input
                      type="number"
                      min={1}
                      value={opts.customScale}
                      onChange={(e) => setOpts({ ...opts, customScale: Math.max(1, Number(e.target.value) || 1) })}
                      style={{ width: 74, padding: '5px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)', textAlign: 'center' }}
                    />
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setOpts({ ...opts, customScale: opts.customScale + 5 })}
                    >
                      <ChevronUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => setOpts({ ...opts, customScale: Math.max(1, opts.customScale - 5) })}
                    >
                      <ChevronDown size={14} />
                    </button>
                    <span>%</span>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <span style={{ fontWeight: 600 }}>Pages per sheet</span>
                <select
                  value={opts.pagesPerSheet}
                  onChange={(e) => setOpts({ ...opts, pagesPerSheet: Number(e.target.value) })}
                  style={{ width: 110, padding: '5px 8px', borderRadius: 7, border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)' }}
                >
                  {[1, 2, 4, 6, 9, 16].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span style={{ fontWeight: 600 }}>Margins</span>
                  {opts.marginsMode === 'custom' && (
                    <select
                      value={opts.marginUnit}
                      onChange={(e) => setOpts({ ...opts, marginUnit: e.target.value as PrintJobOptions['marginUnit'] })}
                      style={{ padding: '3px 6px', borderRadius: 6, border: '1px solid var(--border-subtle)', background: 'var(--bg-surface)', fontSize: 12 }}
                    >
                      <option value="mm">mm</option>
                      <option value="cm">cm</option>
                      <option value="in">in</option>
                      <option value="px">px</option>
                    </select>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6, marginBottom: opts.marginsMode === 'custom' ? 8 : 0 }}>
                  {(['default', 'minimum', 'custom'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`pill-btn ${opts.marginsMode === m ? 'primary' : ''}`}
                      onClick={() => setOpts({ ...opts, marginsMode: m })}
                    >
                      {m === 'custom' ? 'Customised' : m[0].toUpperCase() + m.slice(1)}
                    </button>
                  ))}
                </div>
                {opts.marginsMode === 'custom' && (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                    {(
                      [
                        { key: 'marginTop', label: 'Top' },
                        { key: 'marginBottom', label: 'Bottom' },
                        { key: 'marginLeft', label: 'Left' },
                        { key: 'marginRight', label: 'Right' }
                      ] as const
                    ).map((m) => (
                      <label key={m.key} style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 11 }}>
                        <span>{m.label} ({opts.marginUnit})</span>
                        <input
                          type="number"
                          min={0}
                          value={opts[m.key]}
                          onChange={(e) => setOpts({ ...opts, [m.key]: Math.max(0, Number(e.target.value) || 0) })}
                          style={{ padding: '4px 6px', borderRadius: 6, border: '1px solid var(--border-subtle)', background: 'var(--bg-url-bar)' }}
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 600 }}>Headers and footers</span>
                <div style={{ display: 'flex', gap: 12 }}>
                  <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                    <input type="radio" name="hf" checked={opts.headersAndFooters} onChange={() => setOpts({ ...opts, headersAndFooters: true })} />
                    ON
                  </label>
                  <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                    <input type="radio" name="hf" checked={!opts.headersAndFooters} onChange={() => setOpts({ ...opts, headersAndFooters: false })} />
                    OFF
                  </label>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontWeight: 600 }}>Background graphics</span>
                <div style={{ display: 'flex', gap: 12 }}>
                  <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                    <input type="radio" name="bg" checked={opts.backgroundGraphics} onChange={() => setOpts({ ...opts, backgroundGraphics: true })} />
                    ON
                  </label>
                  <label style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                    <input type="radio" name="bg" checked={!opts.backgroundGraphics} onChange={() => setOpts({ ...opts, backgroundGraphics: false })} />
                    OFF
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Print using system dialogue hyperlink */}
          <button
            type="button"
            onClick={() => {
              window.safariAPI.printSystemDialog(tabId);
              onClose();
            }}
            style={{
              textAlign: 'left',
              color: 'var(--accent)',
              textDecoration: 'underline',
              fontSize: 12.5,
              fontWeight: 500,
              paddingTop: 4
            }}
          >
            Print using system dialogue (Ctrl+Shift+P)
          </button>
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '12px 18px',
            borderTop: '1px solid var(--border-subtle)',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8
          }}
        >
          <button type="button" className="pill-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="pill-btn primary" disabled={busy} onClick={handlePrint}>
            {busy ? 'Printing...' : 'Print'}
          </button>
        </div>
      </aside>

      {/* Right Side: Live Document Print Preview */}
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          flex: 1,
          height: '100%',
          padding: 24,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative'
        }}
      >
        {previewLoading && (
          <div
            className="glass-card"
            style={{ position: 'absolute', top: 20, right: 24, padding: '6px 12px', fontSize: 12, zIndex: 5 }}
          >
            Updating live preview...
          </div>
        )}
        {previewUrl ? (
          <div
            style={{
              width: opts.landscape ? 'min(92%, 780px)' : 'min(74%, 520px)',
              aspectRatio: opts.landscape ? '297 / 210' : '210 / 297',
              maxHeight: '92%',
              background: '#ffffff',
              borderRadius: 6,
              boxShadow: '0 22px 60px rgba(0, 0, 0, 0.55)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              padding:
                opts.marginsMode === 'minimum'
                  ? 4
                  : opts.marginsMode === 'custom'
                    ? `${Math.min(48, opts.marginTop)}px ${Math.min(48, opts.marginRight)}px ${Math.min(48, opts.marginBottom)}px ${Math.min(48, opts.marginLeft)}px`
                    : 20,
              filter: opts.colorMode === 'monochrome' ? 'grayscale(100%)' : 'none',
              transition: 'all 0.16s ease'
            }}
          >
            {opts.headersAndFooters && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: '#64748b', paddingBottom: 4 }}>
                <span>Retina Print Preview • {opts.paperSize}</span>
                <span>{new Date().toLocaleDateString()}</span>
              </div>
            )}
            <div
              style={{
                flex: 1,
                overflow: 'hidden',
                display: 'grid',
                gridTemplateColumns: opts.pagesPerSheet >= 4 ? '1fr 1fr' : opts.pagesPerSheet === 2 ? '1fr 1fr' : '1fr',
                gap: 6,
                opacity: opts.backgroundGraphics ? 1 : 0.85
              }}
            >
              {Array.from({ length: Math.min(4, opts.pagesPerSheet) }).map((_, i) => (
                <div key={i} style={{ overflow: 'hidden', display: 'flex', alignItems: 'flex-start', justifyContent: 'center' }}>
                  <img
                    src={previewUrl}
                    alt="Live Print Preview"
                    style={{
                      width: `${opts.scaleMode === 'custom' ? Math.max(25, opts.customScale) : 100}%`,
                      height: 'auto',
                      display: 'block',
                      objectFit: 'contain'
                    }}
                  />
                </div>
              ))}
            </div>
            {opts.headersAndFooters && (
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: '#64748b', paddingTop: 4 }}>
                <span>{opts.landscape ? 'Landscape' : 'Portrait'} • {opts.colorMode === 'monochrome' ? 'B&W' : 'Colour'}</span>
                <span>Page 1</span>
              </div>
            )}
          </div>
        ) : (
          <div style={{ color: '#ffffff', fontSize: 14 }}>Loading live preview...</div>
        )}
      </div>
    </div>
  );
};
