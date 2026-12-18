import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Camera,
  Check,
  Circle,
  Crop,
  Download,
  FileImage,
  Maximize2,
  Minus,
  Pen,
  RotateCcw,
  Square,
  Type,
  X
} from 'lucide-react';

interface ScreenshotModalProps {
  tabId: string;
  onClose: () => void;
}

type EditorTool = 'crop' | 'draw' | 'text' | 'rect' | 'circle' | 'arrow' | 'line';
type ExportFormat = 'png' | 'jpg' | 'webp' | 'pdf';

export const ScreenshotModal: React.FC<ScreenshotModalProps> = ({ tabId, onClose }) => {
  const [phase, setPhase] = useState<'menu' | 'select' | 'edit'>('menu');
  const [selectLabel, setSelectLabel] = useState<'area' | 'screen'>('area');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');

  // Selection state
  const [rawPreviewUrl, setRawPreviewUrl] = useState<string | null>(null);
  const selectImgRef = useRef<HTMLImageElement | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [selRect, setSelRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  // Editor state
  const [editorImageSrc, setEditorImageSrc] = useState<string | null>(null);
  const [historyStack, setHistoryStack] = useState<string[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<EditorTool>('draw');
  const [color, setColor] = useState('#ff3b30');
  const [exportFormat, setExportFormat] = useState<ExportFormat>('png');

  // Drawing / shape / crop interaction on editor canvas
  const [isDrawing, setIsDrawing] = useState(false);
  const [shapeStart, setShapeStart] = useState<{ x: number; y: number } | null>(null);
  const [cropRect, setCropRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const snapshotBeforeShapeRef = useRef<ImageData | null>(null);
  const [textInputPos, setTextInputPos] = useState<{ x: number; y: number } | null>(null);
  const [textDraft, setTextDraft] = useState('');

  const loadImageToCanvas = (src: string, pushHistory = false) => {
    const im = new Image();
    im.onload = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      canvas.width = im.naturalWidth;
      canvas.height = im.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(im, 0, 0);
      if (pushHistory) {
        setHistoryStack((h) => [...h, src]);
      }
    };
    im.src = src;
  };

  useEffect(() => {
    window.safariAPI.capturePreviewPng(tabId).then(setRawPreviewUrl).catch(() => {});
  }, [tabId]);

  useEffect(() => {
    if (phase === 'edit' && editorImageSrc) {
      loadImageToCanvas(editorImageSrc, false);
    }
  }, [phase, editorImageSrc]);

  const startAreaOrScreen = async (kind: 'area' | 'screen') => {
    setSelectLabel(kind);
    if (rawPreviewUrl) {
      setSelRect(null);
      setPhase('select');
      return;
    }
    setBusy(true);
    const png = await window.safariAPI.capturePreviewPng(tabId);
    setBusy(false);
    if (png) {
      setRawPreviewUrl(png);
      setSelRect(null);
      setPhase('select');
    }
  };

  const openEditorWithUrl = (url: string) => {
    setHistoryStack([url]);
    setEditorImageSrc(url);
    setCropRect(null);
    setPhase('edit');
  };

  const finishSelectionToEditor = () => {
    if (!rawPreviewUrl) return;
    if (!selRect || selRect.w < 10 || selRect.h < 10 || !selectImgRef.current) {
      openEditorWithUrl(rawPreviewUrl);
      return;
    }
    const im = selectImgRef.current;
    const scaleX = im.naturalWidth / im.clientWidth;
    const scaleY = im.naturalHeight / im.clientHeight;
    const c = document.createElement('canvas');
    c.width = Math.round(selRect.w * scaleX);
    c.height = Math.round(selRect.h * scaleY);
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(
      im,
      selRect.x * scaleX,
      selRect.y * scaleY,
      selRect.w * scaleX,
      selRect.h * scaleY,
      0,
      0,
      c.width,
      c.height
    );
    openEditorWithUrl(c.toDataURL('image/png'));
  };

  const handleCaptureFullPage = async () => {
    setBusy(true);
    setStatus('Scrolling & capturing full page...');
    const res = await window.safariAPI.captureFullPageSlices(tabId);
    if (!res || res.slices.length === 0) {
      setBusy(false);
      setStatus('Unable to capture full page.');
      return;
    }

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = src;
      });

    try {
      const imgs = await Promise.all(res.slices.map(loadImg));
      const first = imgs[0];
      const scale = first.naturalWidth / Math.max(1, res.viewportWidth);
      const canvas = document.createElement('canvas');
      canvas.width = first.naturalWidth;
      canvas.height = Math.round(res.totalHeight * scale);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        let yOffset = 0;
        for (const im of imgs) {
          ctx.drawImage(im, 0, yOffset);
          yOffset += im.naturalHeight;
        }
        setBusy(false);
        setStatus('');
        openEditorWithUrl(canvas.toDataURL('image/png'));
      }
    } catch {
      setBusy(false);
      setStatus('Failed to stitch full page.');
    }
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) * canvas.width) / rect.width,
      y: ((e.clientY - rect.top) * canvas.height) / rect.height
    };
  };

  const pushCurrentCanvasHistory = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setHistoryStack((h) => [...h, canvas.toDataURL('image/png')]);
  };

  const handleUndo = () => {
    if (historyStack.length <= 1) return;
    const next = historyStack.slice(0, -1);
    setHistoryStack(next);
    loadImageToCanvas(next[next.length - 1], false);
  };

  const drawArrow = (ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number) => {
    const headLen = 18;
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
    ctx.stroke();
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);

    if (tool === 'text') {
      setTextInputPos(pt);
      setTextDraft('');
      return;
    }

    setIsDrawing(true);
    setShapeStart(pt);
    snapshotBeforeShapeRef.current = ctx.getImageData(0, 0, canvas.width, canvas.height);

    if (tool === 'draw') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
    } else if (tool === 'crop') {
      setCropRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
    }
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !shapeStart || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);

    if (tool === 'draw') {
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
      return;
    }

    if (snapshotBeforeShapeRef.current) {
      ctx.putImageData(snapshotBeforeShapeRef.current, 0, 0);
    }

    if (tool === 'crop') {
      const rx = Math.min(shapeStart.x, pt.x);
      const ry = Math.min(shapeStart.y, pt.y);
      const rw = Math.abs(pt.x - shapeStart.x);
      const rh = Math.abs(pt.y - shapeStart.y);
      setCropRect({ x: rx, y: ry, w: rw, h: rh });
      ctx.save();
      ctx.strokeStyle = '#007aff';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 5]);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.restore();
      return;
    }

    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';

    if (tool === 'rect') {
      ctx.strokeRect(
        Math.min(shapeStart.x, pt.x),
        Math.min(shapeStart.y, pt.y),
        Math.abs(pt.x - shapeStart.x),
        Math.abs(pt.y - shapeStart.y)
      );
    } else if (tool === 'circle') {
      const cx = (shapeStart.x + pt.x) / 2;
      const cy = (shapeStart.y + pt.y) / 2;
      const rx = Math.abs(pt.x - shapeStart.x) / 2;
      const ry = Math.abs(pt.y - shapeStart.y) / 2;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (tool === 'line') {
      ctx.beginPath();
      ctx.moveTo(shapeStart.x, shapeStart.y);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    } else if (tool === 'arrow') {
      drawArrow(ctx, shapeStart.x, shapeStart.y, pt.x, pt.y);
    }
  };

  const handleCanvasPointerUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    setShapeStart(null);
    if (tool !== 'crop') {
      pushCurrentCanvasHistory();
    }
  };

  const handleApplyCrop = () => {
    if (!cropRect || !canvasRef.current || cropRect.w < 10 || cropRect.h < 10) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    if (snapshotBeforeShapeRef.current) {
      ctx.putImageData(snapshotBeforeShapeRef.current, 0, 0);
    }
    const temp = document.createElement('canvas');
    temp.width = Math.round(cropRect.w);
    temp.height = Math.round(cropRect.h);
    const tctx = temp.getContext('2d');
    if (!tctx) return;
    tctx.drawImage(
      canvas,
      cropRect.x,
      cropRect.y,
      cropRect.w,
      cropRect.h,
      0,
      0,
      temp.width,
      temp.height
    );
    const croppedUrl = temp.toDataURL('image/png');
    setCropRect(null);
    loadImageToCanvas(croppedUrl, true);
  };

  const handleCommitText = () => {
    if (!textInputPos || !textDraft.trim() || !canvasRef.current) {
      setTextInputPos(null);
      return;
    }
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = color;
    ctx.font = 'bold 26px Roboto, sans-serif';
    ctx.fillText(textDraft.trim(), textInputPos.x, textInputPos.y);
    setTextInputPos(null);
    setTextDraft('');
    pushCurrentCanvasHistory();
  };

  const handleExport = async () => {
    if (!canvasRef.current) return;
    const mime =
      exportFormat === 'jpg'
        ? 'image/jpeg'
        : exportFormat === 'webp'
          ? 'image/webp'
          : 'image/png';
    const dataUrl = canvasRef.current.toDataURL(mime, 0.94);
    const saved = await window.safariAPI.saveExportedImage(dataUrl, exportFormat);
    if (saved) onClose();
  };

  // 1. Floating Horizontal Menu Over Visible Webpage
  if (phase === 'menu') {
    return (
      <div style={{ position: 'fixed', inset: 0, zIndex: 90, pointerEvents: 'auto' }}>
        {rawPreviewUrl && (
          <img
            src={rawPreviewUrl}
            alt="Webpage"
            style={{
              position: 'fixed',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              display: 'block',
              userSelect: 'none'
            }}
            draggable={false}
          />
        )}
        <div
          className="glass-card"
          style={{
            position: 'fixed',
            top: 20,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '8px 14px',
            borderRadius: 999,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            zIndex: 95,
            boxShadow: 'var(--shadow-popover)'
          }}
        >
        <Camera size={16} color="var(--accent)" />
        <button
          type="button"
          className="pill-btn"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          disabled={busy}
          onClick={() => startAreaOrScreen('area')}
        >
          <Crop size={13} />
          <span>Capture Area</span>
        </button>
        <button
          type="button"
          className="pill-btn"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          disabled={busy}
          onClick={() => startAreaOrScreen('screen')}
        >
          <Maximize2 size={13} />
          <span>Capture Screen Area</span>
        </button>
        <button
          type="button"
          className="pill-btn primary"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
          disabled={busy}
          onClick={handleCaptureFullPage}
        >
          <FileImage size={13} />
          <span>Capture Full Page</span>
        </button>
        {status && <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{status}</span>}
        <button type="button" className="icon-btn" onClick={onClose} title="Close">
          <X size={15} />
        </button>
        </div>
      </div>
    );
  }

  // 2. Webpage Alone with Box Selection (Capture Area / Capture Screen Area)
  if (phase === 'select' && rawPreviewUrl) {
    return (
      <div style={{ position: 'fixed', inset: 0, zIndex: 90, background: '#000' }}>
        <div
          style={{ position: 'relative', width: '100%', height: '100%', cursor: 'crosshair', overflow: 'hidden' }}
          onPointerDown={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const x = e.clientX - box.left;
            const y = e.clientY - box.top;
            setDragStart({ x, y });
            setSelRect({ x, y, w: 0, h: 0 });
          }}
          onPointerMove={(e) => {
            if (!dragStart) return;
            const box = e.currentTarget.getBoundingClientRect();
            const cx = Math.max(0, Math.min(box.width, e.clientX - box.left));
            const cy = Math.max(0, Math.min(box.height, e.clientY - box.top));
            setSelRect({
              x: Math.min(dragStart.x, cx),
              y: Math.min(dragStart.y, cy),
              w: Math.abs(cx - dragStart.x),
              h: Math.abs(cy - dragStart.y)
            });
          }}
          onPointerUp={() => {
            setDragStart(null);
            if (selRect && selRect.w >= 10 && selRect.h >= 10) {
              finishSelectionToEditor();
            }
          }}
        >
          <img
            ref={selectImgRef}
            src={rawPreviewUrl}
            alt="Select area"
            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', userSelect: 'none' }}
            draggable={false}
          />
          {selRect && selRect.w > 2 && selRect.h > 2 && (
            <div
              style={{
                position: 'absolute',
                left: selRect.x,
                top: selRect.y,
                width: selRect.w,
                height: selRect.h,
                border: '2px solid var(--accent)',
                background: 'rgba(0, 122, 255, 0.16)',
                boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.35)',
                pointerEvents: 'none'
              }}
            />
          )}

          <div
            className="glass-card"
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: 14,
              left: '50%',
              transform: 'translateX(-50%)',
              padding: '7px 14px',
              borderRadius: 999,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              zIndex: 96
            }}
          >
            <span style={{ fontSize: 12.5, fontWeight: 600 }}>
              {selectLabel === 'screen' ? 'Draw a box on the webpage or use full screen' : 'Drag to select area'}
            </span>
            <button type="button" className="pill-btn primary" onClick={finishSelectionToEditor}>
              Use Full Screen
            </button>
            <button type="button" className="icon-btn" onClick={onClose}>
              <X size={15} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 3. Separate Scrollable In-Window Screenshot Editor
  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 95,
        background: 'rgba(12, 14, 20, 0.92)',
        backdropFilter: 'blur(24px)',
        display: 'flex',
        flexDirection: 'column'
      }}
    >
      {/* Editor Top Horizontal Toolbar */}
      <div
        className="chrome-header"
        style={{
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          {(
            [
              { id: 'crop', label: 'Crop', icon: Crop },
              { id: 'draw', label: 'Draw', icon: Pen },
              { id: 'text', label: 'Text', icon: Type },
              { id: 'rect', label: 'Rectangle', icon: Square },
              { id: 'circle', label: 'Circle', icon: Circle },
              { id: 'arrow', label: 'Arrow', icon: ArrowUpRight },
              { id: 'line', label: 'Line', icon: Minus }
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`pill-btn ${tool === item.id ? 'primary' : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
                onClick={() => setTool(item.id)}
              >
                <Icon size={13} />
                <span>{item.label}</span>
              </button>
            );
          })}

          {tool === 'crop' && cropRect && cropRect.w >= 10 && (
            <button
              type="button"
              className="pill-btn primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
              onClick={handleApplyCrop}
            >
              <Check size={13} /> Apply Crop
            </button>
          )}

          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            title="Brush / Symbol / Text Color"
            style={{ width: 28, height: 28, border: 'none', background: 'none', cursor: 'pointer' }}
          />

          <button
            type="button"
            className="pill-btn"
            disabled={historyStack.length <= 1}
            onClick={handleUndo}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <RotateCcw size={13} /> Undo
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <select
            value={exportFormat}
            onChange={(e) => setExportFormat(e.target.value as ExportFormat)}
            style={{
              padding: '6px 10px',
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              fontSize: 12.5
            }}
          >
            <option value="png">PNG (.png)</option>
            <option value="jpg">JPEG (.jpg)</option>
            <option value="webp">WebP (.webp)</option>
            <option value="pdf">PDF (.pdf)</option>
          </select>

          <button
            type="button"
            className="pill-btn primary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}
            onClick={handleExport}
          >
            <Download size={13} />
            <span>Export {exportFormat.toUpperCase()}</span>
          </button>

          <button type="button" className="icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
      </div>

      {/* Text Input Bar when Text Tool is clicked on Canvas */}
      {textInputPos && (
        <div
          className="glass-card"
          style={{
            position: 'fixed',
            top: 66,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '8px 12px',
            display: 'flex',
            gap: 8,
            zIndex: 99
          }}
        >
          <input
            type="text"
            autoFocus
            placeholder="Type text to insert..."
            value={textDraft}
            onChange={(e) => setTextDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleCommitText();
              if (e.key === 'Escape') setTextInputPos(null);
            }}
            style={{
              padding: '6px 10px',
              borderRadius: 7,
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-url-bar)',
              fontSize: 13
            }}
          />
          <button type="button" className="pill-btn primary" onClick={handleCommitText}>
            Insert Text
          </button>
          <button type="button" className="pill-btn" onClick={() => setTextInputPos(null)}>
            Cancel
          </button>
        </div>
      )}

      {/* Scrollable Image Canvas Container */}
      <div style={{ flex: 1, overflowY: 'auto', padding: 24, display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}>
        <canvas
          ref={canvasRef}
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
          style={{
            maxWidth: '100%',
            height: 'auto',
            borderRadius: 8,
            boxShadow: '0 18px 50px rgba(0, 0, 0, 0.55)',
            cursor: tool === 'text' ? 'text' : 'crosshair'
          }}
        />
      </div>
    </div>
  );
};
