import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import {
  Download,
  Highlighter,
  MousePointer,
  PenLine,
  Search,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut
} from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url
).toString();

type PdfTool = 'select' | 'highlight' | 'draw' | 'text';

type PdfAnnotation =
  | { id: string; page: number; kind: 'highlight'; x: number; y: number; w: number; h: number }
  | { id: string; page: number; kind: 'draw'; points: Array<{ x: number; y: number }> }
  | { id: string; page: number; kind: 'text'; x: number; y: number; text: string };

interface PdfViewerAppProps {
  pdfUrl: string;
}

export const PdfViewerApp: React.FC<PdfViewerAppProps> = ({ pdfUrl }) => {
  const [rawBytes, setRawBytes] = useState<Uint8Array | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [zoom, setZoom] = useState(1.2);
  const [tool, setTool] = useState<PdfTool>('select');
  const [annotations, setAnnotations] = useState<PdfAnnotation[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [pageTexts, setPageTexts] = useState<string[]>([]);
  const [searchMatches, setSearchMatches] = useState<number[]>([]);
  const [statusMsg, setStatusMsg] = useState('Loading PDF...');
  const [errorMsg, setErrorMsg] = useState('');
  const [draftRect, setDraftRect] = useState<{ page: number; x: number; y: number; w: number; h: number } | null>(null);
  const [draftStroke, setDraftStroke] = useState<{ page: number; points: Array<{ x: number; y: number }> } | null>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const canvasRefs = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const overlayRefs = useRef<Map<number, HTMLCanvasElement>>(new Map());
  const pageDimsRef = useRef<Map<number, { width: number; height: number }>>(new Map());

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setErrorMsg('');
      setStatusMsg('Fetching PDF...');
      const arr = await window.safariAPI.readPdfBytes(pdfUrl);
      if (cancelled) return;
      if (!arr) {
        setErrorMsg('Failed to load PDF file.');
        setStatusMsg('');
        return;
      }
      const bytes = new Uint8Array(arr);
      setRawBytes(bytes);
      const loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
      const doc = await loadingTask.promise;
      if (cancelled) return;
      setPdfDoc(doc);
      setNumPages(doc.numPages);
      setStatusMsg(`${doc.numPages} page(s)`);

      const texts: string[] = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const content = await page.getTextContent();
        const str = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ');
        texts.push(str);
      }
      if (!cancelled) setPageTexts(texts);
    })().catch((err) => {
      if (!cancelled) {
        setErrorMsg((err as Error).message || 'Error rendering PDF');
        setStatusMsg('');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pdfUrl]);

  useEffect(() => {
    if (!pdfDoc) return;
    let cancelled = false;
    (async () => {
      for (let p = 1; p <= pdfDoc.numPages; p++) {
        if (cancelled) return;
        const page = await pdfDoc.getPage(p);
        const viewport = page.getViewport({ scale: zoom });
        const canvas = canvasRefs.current.get(p);
        const overlay = overlayRefs.current.get(p);
        if (!canvas || !overlay) continue;
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        overlay.width = canvas.width;
        overlay.height = canvas.height;
        pageDimsRef.current.set(p, { width: canvas.width, height: canvas.height });
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdfDoc, zoom]);

  // Render annotations onto each page's overlay canvas
  useEffect(() => {
    for (let p = 1; p <= numPages; p++) {
      const overlay = overlayRefs.current.get(p);
      if (!overlay) continue;
      const ctx = overlay.getContext('2d');
      if (!ctx) continue;
      ctx.clearRect(0, 0, overlay.width, overlay.height);

      for (const ann of annotations.filter((a) => a.page === p)) {
        if (ann.kind === 'highlight') {
          ctx.fillStyle = 'rgba(255, 214, 10, 0.38)';
          ctx.fillRect(ann.x * overlay.width, ann.y * overlay.height, ann.w * overlay.width, ann.h * overlay.height);
        } else if (ann.kind === 'draw' && ann.points.length > 1) {
          ctx.strokeStyle = '#ff3b30';
          ctx.lineWidth = 2.5;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(ann.points[0].x * overlay.width, ann.points[0].y * overlay.height);
          for (let i = 1; i < ann.points.length; i++) {
            ctx.lineTo(ann.points[i].x * overlay.width, ann.points[i].y * overlay.height);
          }
          ctx.stroke();
        } else if (ann.kind === 'text') {
          ctx.fillStyle = '#007aff';
          ctx.font = `600 ${Math.round(14 * zoom)}px -apple-system, BlinkMacSystemFont, sans-serif`;
          ctx.fillText(ann.text, ann.x * overlay.width, ann.y * overlay.height);
        }
      }

      if (draftRect && draftRect.page === p) {
        ctx.fillStyle = 'rgba(255, 214, 10, 0.35)';
        ctx.strokeStyle = '#ffd60a';
        ctx.lineWidth = 1.5;
        ctx.fillRect(draftRect.x * overlay.width, draftRect.y * overlay.height, draftRect.w * overlay.width, draftRect.h * overlay.height);
        ctx.strokeRect(draftRect.x * overlay.width, draftRect.y * overlay.height, draftRect.w * overlay.width, draftRect.h * overlay.height);
      }

      if (draftStroke && draftStroke.page === p && draftStroke.points.length > 1) {
        ctx.strokeStyle = '#ff3b30';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(draftStroke.points[0].x * overlay.width, draftStroke.points[0].y * overlay.height);
        for (let i = 1; i < draftStroke.points.length; i++) {
          ctx.lineTo(draftStroke.points[i].x * overlay.width, draftStroke.points[i].y * overlay.height);
        }
        ctx.stroke();
      }
    }
  }, [annotations, draftRect, draftStroke, numPages, zoom]);

  useEffect(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      setSearchMatches([]);
      return;
    }
    const matches: number[] = [];
    pageTexts.forEach((txt, idx) => {
      if (txt.toLowerCase().includes(q)) matches.push(idx + 1);
    });
    setSearchMatches(matches);
    if (matches.length > 0) {
      pageRefs.current.get(matches[0])?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [searchQuery, pageTexts]);

  const getRelPoint = (e: React.MouseEvent<HTMLCanvasElement>): { x: number; y: number } => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)))
    };
  };

  const handleOverlayMouseDown = (pageNum: number, e: React.MouseEvent<HTMLCanvasElement>) => {
    if (tool === 'select') return;
    const pt = getRelPoint(e);
    if (tool === 'text') {
      const note = window.prompt('Enter text annotation:');
      if (note && note.trim()) {
        setAnnotations((prev) => [
          ...prev,
          { id: `ann-${Date.now()}`, page: pageNum, kind: 'text', x: pt.x, y: pt.y, text: note.trim() }
        ]);
      }
      return;
    }
    if (tool === 'highlight') {
      setDraftRect({ page: pageNum, x: pt.x, y: pt.y, w: 0, h: 0 });
    } else if (tool === 'draw') {
      setDraftStroke({ page: pageNum, points: [pt] });
    }
  };

  const handleOverlayMouseMove = (pageNum: number, e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = getRelPoint(e);
    if (draftRect && draftRect.page === pageNum) {
      setDraftRect((prev) =>
        prev ? { ...prev, w: pt.x - prev.x, h: pt.y - prev.y } : null
      );
    } else if (draftStroke && draftStroke.page === pageNum) {
      setDraftStroke((prev) => (prev ? { ...prev, points: [...prev.points, pt] } : null));
    }
  };

  const handleOverlayMouseUp = () => {
    if (draftRect) {
      const normX = draftRect.w < 0 ? draftRect.x + draftRect.w : draftRect.x;
      const normY = draftRect.h < 0 ? draftRect.y + draftRect.h : draftRect.y;
      const normW = Math.abs(draftRect.w);
      const normH = Math.abs(draftRect.h);
      if (normW > 0.005 && normH > 0.005) {
        setAnnotations((prev) => [
          ...prev,
          { id: `ann-${Date.now()}`, page: draftRect.page, kind: 'highlight', x: normX, y: normY, w: normW, h: normH }
        ]);
      }
      setDraftRect(null);
    }
    if (draftStroke) {
      if (draftStroke.points.length > 1) {
        setAnnotations((prev) => [
          ...prev,
          { id: `ann-${Date.now()}`, page: draftStroke.page, kind: 'draw', points: draftStroke.points }
        ]);
      }
      setDraftStroke(null);
    }
  };

  const handleExportPdf = async () => {
    if (!rawBytes) return;
    setStatusMsg('Exporting PDF...');
    try {
      const outDoc = await PDFDocument.load(rawBytes);
      const font = await outDoc.embedFont(StandardFonts.HelveticaBold);
      const pages = outDoc.getPages();

      for (const ann of annotations) {
        const p = pages[ann.page - 1];
        if (!p) continue;
        const { width, height } = p.getSize();
        if (ann.kind === 'highlight') {
          p.drawRectangle({
            x: ann.x * width,
            y: height - (ann.y + ann.h) * height,
            width: ann.w * width,
            height: ann.h * height,
            color: rgb(1, 0.84, 0.04),
            opacity: 0.38
          });
        } else if (ann.kind === 'draw') {
          for (let i = 1; i < ann.points.length; i++) {
            const p1 = ann.points[i - 1];
            const p2 = ann.points[i];
            p.drawLine({
              start: { x: p1.x * width, y: height - p1.y * height },
              end: { x: p2.x * width, y: height - p2.y * height },
              thickness: 2,
              color: rgb(1, 0.23, 0.19)
            });
          }
        } else if (ann.kind === 'text') {
          p.drawText(ann.text, {
            x: ann.x * width,
            y: height - ann.y * height,
            size: 13,
            font,
            color: rgb(0, 0.48, 1)
          });
        }
      }

      const outBytes = await outDoc.save();
      const baseName = decodeURIComponent(pdfUrl.split('/').pop()?.split('?')[0] || 'document.pdf');
      const savedPath = await window.safariAPI.saveEditedPdf(Array.from(outBytes), `edited-${baseName}`);
      setStatusMsg(savedPath ? 'Exported PDF!' : 'Export cancelled');
    } catch (err) {
      setStatusMsg(`Export failed: ${(err as Error).message}`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: '#1c1f2b', color: '#f5f5f7' }}>
      {/* PDF Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          padding: '8px 14px',
          background: 'rgba(24, 28, 42, 0.96)',
          borderBottom: '1px solid rgba(255,255,255,0.12)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button type="button" className={`pill-btn ${tool === 'select' ? 'primary' : ''}`} onClick={() => setTool('select')} title="Browse / Scroll">
            <MousePointer size={13} />
          </button>
          <button type="button" className={`pill-btn ${tool === 'highlight' ? 'primary' : ''}`} onClick={() => setTool('highlight')} title="Highlight Rectangle">
            <Highlighter size={13} /> Highlight
          </button>
          <button type="button" className={`pill-btn ${tool === 'draw' ? 'primary' : ''}`} onClick={() => setTool('draw')} title="Freehand Draw">
            <PenLine size={13} /> Draw
          </button>
          <button type="button" className={`pill-btn ${tool === 'text' ? 'primary' : ''}`} onClick={() => setTool('text')} title="Add Text Note">
            <Type size={13} /> Text
          </button>
          <button
            type="button"
            className="pill-btn"
            disabled={annotations.length === 0}
            onClick={() => setAnnotations((prev) => prev.slice(0, -1))}
            title="Undo Annotation"
          >
            <Undo2 size={13} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <Search size={13} style={{ opacity: 0.7 }} />
          <input
            type="text"
            placeholder="Search PDF text..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              padding: '5px 9px',
              borderRadius: 7,
              border: '1px solid rgba(255,255,255,0.15)',
              background: 'rgba(255,255,255,0.08)',
              color: '#fff',
              fontSize: 12,
              width: 170
            }}
          />
          {searchQuery.trim() && (
            <span style={{ fontSize: 11.5, color: '#9aa4c0' }}>
              {searchMatches.length > 0 ? `Pages: ${searchMatches.join(', ')}` : '0 matches'}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button type="button" className="pill-btn" onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}>
            <ZoomOut size={13} />
          </button>
          <span style={{ fontSize: 12, minWidth: 42, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
          <button type="button" className="pill-btn" onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}>
            <ZoomIn size={13} />
          </button>
          <span style={{ fontSize: 11.5, color: '#9aa4c0', marginLeft: 4 }}>{statusMsg}</span>
          <button type="button" className="pill-btn primary" onClick={handleExportPdf} disabled={!rawBytes}>
            <Download size={13} /> Export PDF
          </button>
        </div>
      </div>

      {/* Pages Scroll Viewport */}
      <div style={{ flex: 1, overflow: 'auto', padding: 20, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
        {errorMsg && <div style={{ color: '#ff453a', fontSize: 13 }}>{errorMsg}</div>}
        {Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => (
          <div
            key={pageNum}
            ref={(el) => {
              if (el) pageRefs.current.set(pageNum, el);
            }}
            style={{
              position: 'relative',
              boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
              borderRadius: 4,
              overflow: 'hidden',
              background: '#fff'
            }}
          >
            <canvas
              ref={(el) => {
                if (el) canvasRefs.current.set(pageNum, el);
              }}
              style={{ display: 'block' }}
            />
            <canvas
              ref={(el) => {
                if (el) overlayRefs.current.set(pageNum, el);
              }}
              onMouseDown={(e) => handleOverlayMouseDown(pageNum, e)}
              onMouseMove={(e) => handleOverlayMouseMove(pageNum, e)}
              onMouseUp={handleOverlayMouseUp}
              style={{
                position: 'absolute',
                inset: 0,
                cursor: tool === 'select' ? 'default' : tool === 'text' ? 'text' : 'crosshair'
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
};
