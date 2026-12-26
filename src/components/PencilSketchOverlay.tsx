import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';

export type SketchTool = 'pen' | 'highlighter' | 'eraser';

interface StrokePoint {
  x: number; // normalized 0..1 relative to canvas width
  y: number; // normalized 0..1 relative to canvas height
  p: number; // pressure 0.1..1
}

export interface SketchStroke {
  tool: SketchTool;
  color: string;
  baseWidth: number;
  points: StrokePoint[];
}

const SKETCH_STORAGE_KEY = 'sdt-sketches-v1';

function readAllSketches(): Record<string, SketchStroke[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(SKETCH_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, SketchStroke[]>;
  } catch {
    return {};
  }
}

export function loadSketch(sketchId: string): SketchStroke[] {
  const arr = readAllSketches()[sketchId];
  return Array.isArray(arr) ? arr : [];
}

export function saveSketch(sketchId: string, strokes: SketchStroke[]): void {
  if (typeof window === 'undefined') return;
  try {
    const all = readAllSketches();
    if (strokes.length === 0) {
      delete all[sketchId];
    } else {
      all[sketchId] = strokes;
    }
    window.localStorage.setItem(SKETCH_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota or private mode failures
  }
}

const COLOR_SWATCHES = [
  { id: 'ink', label: 'Ink', light: '#0f172a', dark: '#f8fafc' },
  { id: 'blue', label: 'Blue', light: '#2563eb', dark: '#60a5fa' },
  { id: 'green', label: 'Green', light: '#16a34a', dark: '#4ade80' },
  { id: 'red', label: 'Red', light: '#dc2626', dark: '#f87171' },
] as const;

interface PencilSketchProps {
  sketchId: string;
  theme: 'light' | 'dark';
  active: boolean;
  variant: 'overlay' | 'board';
  onClose?: () => void;
  showToolbar?: boolean;
}

function renderStrokesToCanvas(
  canvas: HTMLCanvasElement,
  strokes: SketchStroke[],
  activeStroke: SketchStroke | null
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const targetW = Math.max(1, Math.round(rect.width * dpr));
  const targetH = Math.max(1, Math.round(rect.height * dpr));
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, rect.width, rect.height);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawOne = (stroke: SketchStroke) => {
    const pts = stroke.points;
    if (pts.length === 0) return;

    if (stroke.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(0,0,0,1)';
    } else if (stroke.tool === 'highlighter') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.28;
      ctx.strokeStyle = stroke.color;
    } else {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.strokeStyle = stroke.color;
    }

    if (pts.length === 1) {
      const p0 = pts[0]!;
      const r = Math.max(1, stroke.baseWidth * (0.5 + p0.p * 0.9) * 0.5);
      ctx.beginPath();
      ctx.arc(p0.x * rect.width, p0.y * rect.height, r, 0, Math.PI * 2);
      ctx.fillStyle = stroke.tool === 'eraser' ? 'rgba(0,0,0,1)' : stroke.color;
      ctx.fill();
      return;
    }

    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1]!;
      const cur = pts[i]!;
      const pressure = (prev.p + cur.p) * 0.5;
      const width =
        stroke.tool === 'highlighter'
          ? stroke.baseWidth * 3.8
          : stroke.tool === 'eraser'
            ? stroke.baseWidth * 5.2
            : Math.max(1.2, stroke.baseWidth * (0.45 + pressure * 1.15));
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(prev.x * rect.width, prev.y * rect.height);
      ctx.lineTo(cur.x * rect.width, cur.y * rect.height);
      ctx.stroke();
    }
  };

  for (const s of strokes) drawOne(s);
  if (activeStroke) drawOne(activeStroke);
  ctx.restore();
}

export function PencilSketchCanvas({
  sketchId,
  theme,
  active,
  variant,
  onClose,
  showToolbar = true,
}: PencilSketchProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [strokes, setStrokes] = useState<SketchStroke[]>(() => loadSketch(sketchId));
  const [tool, setTool] = useState<SketchTool>('pen');
  const [colorId, setColorId] = useState<string>('blue');
  const [pencilOnly, setPencilOnly] = useState<boolean>(false);
  const activeStrokeRef = useRef<SketchStroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const loadedIdRef = useRef<string>(sketchId);

  // Switch saved strokes when sketchId changes (e.g., changing Design Practice problem)
  useEffect(() => {
    if (loadedIdRef.current === sketchId) return;
    loadedIdRef.current = sketchId;
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    setStrokes(loadSketch(sketchId));
  }, [sketchId]);

  // Persist strokes across reloads
  useEffect(() => {
    saveSketch(sketchId, strokes);
  }, [sketchId, strokes]);

  const currentColor = (() => {
    const sw = COLOR_SWATCHES.find((c) => c.id === colorId) ?? COLOR_SWATCHES[1];
    return theme === 'dark' ? sw.dark : sw.light;
  })();

  const repaint = useCallback(() => {
    if (!canvasRef.current) return;
    renderStrokesToCanvas(canvasRef.current, strokes, activeStrokeRef.current);
  }, [strokes]);

  useEffect(() => {
    repaint();
    const el = canvasRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => repaint());
    ro.observe(el);
    return () => ro.disconnect();
  }, [repaint]);

  const pointFromEvent = (e: PointerEvent<HTMLCanvasElement>): StrokePoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height)));
    // Apple Pencil reports real pressure in (0, 1]; mouse/touch typically report 0 or 0.5
    const rawP = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.55;
    return { x, y, p: Math.min(1, Math.max(0.1, rawP)) };
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!active) return;
    // Palm rejection: ignore finger/palm touches when "Pencil Only" is enabled
    if (pencilOnly && e.pointerType === 'touch') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    activePointerIdRef.current = e.pointerId;
    activeStrokeRef.current = {
      tool,
      color: currentColor,
      baseWidth: tool === 'pen' ? 2.6 : 4.2,
      points: [pointFromEvent(e)],
    };
    repaint();
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!active || activePointerIdRef.current !== e.pointerId || !activeStrokeRef.current) return;
    e.preventDefault();
    e.stopPropagation();
    activeStrokeRef.current.points.push(pointFromEvent(e));
    repaint();
  };

  const finishStroke = (e: PointerEvent<HTMLCanvasElement>) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const done = activeStrokeRef.current;
    activeStrokeRef.current = null;
    activePointerIdRef.current = null;
    if (done && done.points.length > 0) {
      setStrokes((prev) => [...prev, done]);
    }
  };

  const handleUndo = () => setStrokes((prev) => prev.slice(0, -1));
  const handleClear = () => {
    activeStrokeRef.current = null;
    setStrokes([]);
  };

  const toolbar = showToolbar && (variant === 'board' || active) && (
    <div className={`pencil-toolbar${variant === 'overlay' ? ' floating' : ''}`} role="toolbar" aria-label="Apple Pencil drawing tools">
      <button
        type="button"
        className={`btn pencil-btn${tool === 'pen' ? ' primary' : ''}`}
        aria-pressed={tool === 'pen'}
        onClick={() => setTool('pen')}
      >
        Pen
      </button>
      <button
        type="button"
        className={`btn pencil-btn${tool === 'highlighter' ? ' primary' : ''}`}
        aria-pressed={tool === 'highlighter'}
        onClick={() => setTool('highlighter')}
      >
        Highlight
      </button>
      <button
        type="button"
        className={`btn pencil-btn${tool === 'eraser' ? ' primary' : ''}`}
        aria-pressed={tool === 'eraser'}
        onClick={() => setTool('eraser')}
      >
        Eraser
      </button>

      <div className="pencil-swatches" role="group" aria-label="Ink color">
        {COLOR_SWATCHES.map((sw) => {
          const hex = theme === 'dark' ? sw.dark : sw.light;
          return (
            <button
              key={sw.id}
              type="button"
              className={`pencil-swatch${colorId === sw.id ? ' active' : ''}`}
              style={{ background: hex }}
              aria-label={`${sw.label} ink`}
              aria-pressed={colorId === sw.id}
              onClick={() => {
                setColorId(sw.id);
                if (tool === 'eraser') setTool('pen');
              }}
            />
          );
        })}
      </div>

      <label className="pencil-palm-toggle" title="Ignore finger/palm touches and draw only with Apple Pencil">
        <input
          type="checkbox"
          checked={pencilOnly}
          onChange={(e) => setPencilOnly(e.target.checked)}
        />
        <span>Pencil only</span>
      </label>

      <button
        type="button"
        className="btn pencil-btn"
        disabled={strokes.length === 0}
        onClick={handleUndo}
      >
        Undo
      </button>
      <button
        type="button"
        className="btn pencil-btn danger"
        disabled={strokes.length === 0}
        onClick={handleClear}
      >
        Clear
      </button>
      {onClose && (
        <button type="button" className="btn pencil-btn" onClick={onClose}>
          Done
        </button>
      )}
    </div>
  );

  if (variant === 'overlay') {
    return (
      <>
        {toolbar}
        <canvas
          ref={canvasRef}
          className={`pencil-canvas overlay${active ? ' drawing' : ''}`}
          aria-label="Apple Pencil annotation overlay"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
      </>
    );
  }

  return (
    <div className="pencil-board-wrap">
      {toolbar}
      <div className="pencil-board-stage">
        {strokes.length === 0 && (
          <div className="pencil-placeholder" aria-hidden="true">
            Draw your architecture diagram here with Apple Pencil, finger, or mouse (saved locally)
          </div>
        )}
        <canvas
          ref={canvasRef}
          className="pencil-canvas board drawing"
          aria-label="Apple Pencil architecture whiteboard"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
      </div>
    </div>
  );
}
