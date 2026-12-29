import { useEffect, useRef } from 'react';

const GRID_COLS_DESKTOP = 46;
const GRID_COLS_MOBILE = 28;
const MAX_DPR = 1.5;

// Marching squares segment lookup for corner mask bit layout:
// bit 0: top-left, bit 1: top-right, bit 2: bottom-right, bit 3: bottom-left
// Edge indices: 0 = top, 1 = right, 2 = bottom, 3 = left
const MS_SEGMENTS: ReadonlyArray<ReadonlyArray<[number, number]>> = [
  [],
  [[3, 2]],
  [[2, 1]],
  [[3, 1]],
  [[0, 1]],
  [
    [3, 0],
    [2, 1],
  ],
  [[0, 2]],
  [[3, 0]],
  [[3, 0]],
  [[0, 2]],
  [
    [3, 2],
    [0, 1],
  ],
  [[0, 1]],
  [[3, 1]],
  [[2, 1]],
  [[3, 2]],
  [],
];

interface FieldParams {
  time: number;
  cursorX: number;
  cursorY: number;
  cursorStrength: number;
  width: number;
  height: number;
}

function sampleElevation(x: number, y: number, p: FieldParams): number {
  const nx = x / Math.max(1, p.width);
  const ny = y / Math.max(1, p.height);
  const t = p.time;

  // Smooth multi-octave ridge field reminiscent of cartographic elevation contours
  const w1 = Math.sin(nx * 4.1 + t * 0.22 + Math.cos(ny * 2.8 - t * 0.14) * 0.9);
  const w2 = Math.cos(ny * 4.6 - t * 0.18 + Math.sin(nx * 3.1 + t * 0.11) * 0.85);
  const w3 = Math.sin((nx * 1.4 + ny * 1.15) * 4.4 - t * 0.13) * 0.55;
  const w4 = Math.cos((nx * 2.3 - ny * 1.7) * 3.2 + t * 0.09) * 0.35;

  // Gentle twin hills biased slightly right/top so the hero text stays calm on the left
  const dx1 = nx - 0.78;
  const dy1 = ny - 0.32;
  const hill1 = Math.exp(-(dx1 * dx1 * 6.5 + dy1 * dy1 * 9.0)) * 1.15;

  const dx2 = nx - 0.32;
  const dy2 = ny - 0.78;
  const hill2 = Math.exp(-(dx2 * dx2 * 7.2 + dy2 * dy2 * 8.5)) * 0.85;

  let value = w1 * 0.42 + w2 * 0.38 + w3 + w4 + hill1 + hill2;

  // Subtle localized bend around desktop cursor
  if (p.cursorStrength > 0.005) {
    const cdx = x - p.cursorX;
    const cdy = y - p.cursorY;
    const radius = Math.max(150, Math.min(280, p.width * 0.18));
    const dist2 = cdx * cdx + cdy * cdy;
    if (dist2 < radius * radius * 4) {
      const influence = Math.exp(-dist2 / (radius * radius));
      value += influence * p.cursorStrength * 0.78;
    }
  }

  return value;
}

function interpolateEdge(vA: number, vB: number, level: number): number {
  const denom = vB - vA;
  if (Math.abs(denom) < 1e-6) return 0.5;
  return Math.max(0, Math.min(1, (level - vA) / denom));
}

function drawContours(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  field: Float32Array,
  cols: number,
  rows: number,
  params: FieldParams
) {
  ctx.clearRect(0, 0, width, height);

  const cellW = width / (cols - 1);
  const cellH = height / (rows - 1);

  for (let r = 0; r < rows; r += 1) {
    const y = r * cellH;
    const rowOffset = r * cols;
    for (let c = 0; c < cols; c += 1) {
      field[rowOffset + c] = sampleElevation(c * cellW, y, params);
    }
  }

  const levels = 9;
  const minLevel = -1.1;
  const maxLevel = 1.6;
  const step = (maxLevel - minLevel) / (levels - 1);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let li = 0; li < levels; li += 1) {
    const level = minLevel + li * step;
    // Highlight only a few clean index contours in acid lime
    const isAccent = li === 3 || li === 7;
    const isMajor = li % 2 === 0;

    ctx.beginPath();
    for (let r = 0; r < rows - 1; r += 1) {
      const y0 = r * cellH;
      const y1 = y0 + cellH;
      const row0 = r * cols;
      const row1 = row0 + cols;

      for (let c = 0; c < cols - 1; c += 1) {
        const vTL = field[row0 + c];
        const vTR = field[row0 + c + 1];
        const vBR = field[row1 + c + 1];
        const vBL = field[row1 + c];

        let mask = 0;
        if (vTL >= level) mask |= 8;
        if (vTR >= level) mask |= 4;
        if (vBR >= level) mask |= 2;
        if (vBL >= level) mask |= 1;

        if (mask === 0 || mask === 15) continue;

        const segments = MS_SEGMENTS[mask];
        const x0 = c * cellW;
        const x1 = x0 + cellW;

        const edgePoint = (edge: number): [number, number] => {
          if (edge === 0) return [x0 + interpolateEdge(vTL, vTR, level) * cellW, y0];
          if (edge === 1) return [x1, y0 + interpolateEdge(vTR, vBR, level) * cellH];
          if (edge === 2) return [x0 + interpolateEdge(vBL, vBR, level) * cellW, y1];
          return [x0, y0 + interpolateEdge(vTL, vBL, level) * cellH];
        };

        for (let si = 0; si < segments.length; si += 1) {
          const [eA, eB] = segments[si];
          const [ax, ay] = edgePoint(eA);
          const [bx, by] = edgePoint(eB);
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
        }
      }
    }

    if (isAccent) {
      ctx.strokeStyle = 'rgba(200, 255, 0, 0.34)';
      ctx.lineWidth = 1.25;
    } else if (isMajor) {
      ctx.strokeStyle = 'rgba(161, 161, 170, 0.24)';
      ctx.lineWidth = 1;
    } else {
      ctx.strokeStyle = 'rgba(161, 161, 170, 0.14)';
      ctx.lineWidth = 0.85;
    }
    ctx.stroke();
  }

  // Softly fade contours behind the hero text/button zone and at the bottom seam
  ctx.globalCompositeOperation = 'destination-out';
  const textFadeX = width < 720 ? width * 0.42 : width * 0.28;
  const textFadeY = height * 0.5;
  const textFadeR = Math.max(240, Math.min(width * 0.56, 620));
  const textMask = ctx.createRadialGradient(
    textFadeX,
    textFadeY,
    textFadeR * 0.14,
    textFadeX,
    textFadeY,
    textFadeR
  );
  textMask.addColorStop(0, 'rgba(0, 0, 0, 0.86)');
  textMask.addColorStop(0.55, 'rgba(0, 0, 0, 0.5)');
  textMask.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = textMask;
  ctx.fillRect(0, 0, width, height);

  const edgeMask = ctx.createLinearGradient(0, 0, 0, height);
  edgeMask.addColorStop(0, 'rgba(0, 0, 0, 0.55)');
  edgeMask.addColorStop(0.14, 'rgba(0, 0, 0, 0)');
  edgeMask.addColorStop(0.84, 'rgba(0, 0, 0, 0)');
  edgeMask.addColorStop(1, 'rgba(0, 0, 0, 0.72)');
  ctx.fillStyle = edgeMask;
  ctx.fillRect(0, 0, width, height);

  ctx.restore();
}

export function TopographicHeroCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    const reducedMotionMq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    const finePointerMq =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(hover: hover) and (pointer: fine)')
        : null;

    let width = 1;
    let height = 1;
    let cols = GRID_COLS_DESKTOP;
    let rows = 32;
    let field = new Float32Array(cols * rows);
    let inView = true;
    let rafId: number | null = null;
    let disposed = false;

    let simTime = 1.25;
    let lastTs = 0;
    let targetCursorX = 0;
    let targetCursorY = 0;
    let cursorX = 0;
    let cursorY = 0;
    let targetStrength = 0;
    let cursorStrength = 0;

    let lastDrawTs = 0;
    const isIntroPaused = () =>
      Boolean(document.querySelector('.intro-overlay') || canvas.closest('.intro-ripple-paused'));

    const canAnimate = () =>
      !reducedMotionMq?.matches && Boolean(finePointerMq?.matches);

    const resize = () => {
      const parent = canvas.parentElement;
      const rect = parent ? parent.getBoundingClientRect() : canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cols = width < 720 ? GRID_COLS_MOBILE : GRID_COLS_DESKTOP;
      rows = Math.max(18, Math.round(cols * (height / Math.max(1, width)) * 1.1));
      field = new Float32Array(cols * rows);

      drawContours(ctx, width, height, field, cols, rows, {
        time: simTime,
        cursorX,
        cursorY,
        cursorStrength,
        width,
        height,
      });
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTs = 0;
      lastDrawTs = 0;
    };

    const tick = (now: number) => {
      if (disposed || !inView || !canAnimate()) {
        stopLoop();
        return;
      }
      if (isIntroPaused()) {
        lastTs = now;
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      const dt = lastTs > 0 ? Math.min(0.05, (now - lastTs) / 1000) : 0.016;
      lastTs = now;

      const cursorMoving = Math.abs(targetStrength - cursorStrength) > 0.02 || targetStrength > 0.1;
      const minFrameGap = cursorMoving ? 16 : 42;
      if (lastDrawTs > 0 && now - lastDrawTs < minFrameGap) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      lastDrawTs = now;

      simTime += dt * 0.65;
      const lerp = 1 - Math.exp(-dt * 5.5);
      cursorX += (targetCursorX - cursorX) * lerp;
      cursorY += (targetCursorY - cursorY) * lerp;
      cursorStrength += (targetStrength - cursorStrength) * lerp;

      drawContours(ctx, width, height, field, cols, rows, {
        time: simTime,
        cursorX,
        cursorY,
        cursorStrength,
        width,
        height,
      });

      rafId = window.requestAnimationFrame(tick);
    };

    const startLoopIfAllowed = () => {
      if (disposed || !inView || !canAnimate() || rafId !== null) return;
      lastTs = 0;
      rafId = window.requestAnimationFrame(tick);
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (!canAnimate() || event.pointerType !== 'mouse') return;
      const rect = canvas.getBoundingClientRect();
      targetCursorX = event.clientX - rect.left;
      targetCursorY = event.clientY - rect.top;
      const inside =
        event.clientY >= rect.top - 40 &&
        event.clientY <= rect.bottom + 40 &&
        event.clientX >= rect.left &&
        event.clientX <= rect.right;
      targetStrength = inside ? 1 : 0;
    };

    const handlePointerLeave = () => {
      targetStrength = 0;
    };

    const handleMotionOrPointerChange = () => {
      if (canAnimate()) {
        startLoopIfAllowed();
      } else {
        stopLoop();
        targetStrength = 0;
        cursorStrength = 0;
        drawContours(ctx, width, height, field, cols, rows, {
          time: simTime,
          cursorX: 0,
          cursorY: 0,
          cursorStrength: 0,
          width,
          height,
        });
      }
    };

    resize();
    startLoopIfAllowed();

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              inView = Boolean(entry?.isIntersecting);
              if (inView) {
                startLoopIfAllowed();
              } else {
                stopLoop();
              }
            },
            { threshold: 0.01 }
          )
        : null;
    if (observer && canvas.parentElement) {
      observer.observe(canvas.parentElement);
    }

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    reducedMotionMq?.addEventListener('change', handleMotionOrPointerChange);
    finePointerMq?.addEventListener('change', handleMotionOrPointerChange);

    return () => {
      disposed = true;
      stopLoop();
      observer?.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
      reducedMotionMq?.removeEventListener('change', handleMotionOrPointerChange);
      finePointerMq?.removeEventListener('change', handleMotionOrPointerChange);
    };
  }, []);

  return (
    <div className="hero-topo-layer" aria-hidden="true">
      <canvas ref={canvasRef} className="hero-topo-canvas" data-testid="hero-topo-canvas" />
    </div>
  );
}
