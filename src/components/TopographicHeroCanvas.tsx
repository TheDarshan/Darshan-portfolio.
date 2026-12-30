import { useEffect, useRef } from 'react';

const MAX_DPR = 1.5;

interface RenderParams {
  time: number;
  cursorX: number;
  cursorY: number;
  cursorStrength: number;
  width: number;
  height: number;
}

interface RibbonSpec {
  /** Base horizontal anchor as fraction of viewport width */
  xBase: number;
  /** Wave phase offset */
  phase: number;
  /** S-curve horizontal sweep amplitude relative to viewport width */
  amp: number;
  /** Base half-width factor relative to min(width, height) */
  halfWidth: number;
  /** Twist frequency along vertical span */
  twistFreq: number;
  /** Visual material role */
  kind: 'graphite' | 'charcoal' | 'lime' | 'ivory';
  /** Layer depth factor for subtle parallax & cursor response */
  depth: number;
}

// Sculpted architectural ribbon stack sweeping dramatically across the right canvas
// Echoes the kinetic S-curve motif through bold abstract folded-paper geometry
const RIBBONS: readonly RibbonSpec[] = [
  { xBase: 0.56, phase: 0.2, amp: 0.14, halfWidth: 0.056, twistFreq: 1.55, kind: 'charcoal', depth: 0.4 },
  { xBase: 0.62, phase: 0.65, amp: 0.16, halfWidth: 0.044, twistFreq: 1.75, kind: 'graphite', depth: 0.52 },
  { xBase: 0.94, phase: 1.15, amp: 0.17, halfWidth: 0.068, twistFreq: 1.35, kind: 'charcoal', depth: 0.46 },
  { xBase: 0.69, phase: 1.5, amp: 0.18, halfWidth: 0.052, twistFreq: 1.85, kind: 'graphite', depth: 0.64 },
  { xBase: 0.76, phase: 2.05, amp: 0.19, halfWidth: 0.072, twistFreq: 1.5, kind: 'charcoal', depth: 0.58 },
  { xBase: 0.87, phase: 2.4, amp: 0.15, halfWidth: 0.058, twistFreq: 1.9, kind: 'graphite', depth: 0.72 },
  { xBase: 0.66, phase: 2.85, amp: 0.17, halfWidth: 0.036, twistFreq: 2.05, kind: 'ivory', depth: 0.84 },
  { xBase: 0.81, phase: 3.15, amp: 0.21, halfWidth: 0.064, twistFreq: 1.6, kind: 'lime', depth: 0.95 },
  { xBase: 0.92, phase: 3.7, amp: 0.16, halfWidth: 0.046, twistFreq: 1.75, kind: 'graphite', depth: 0.78 },
  { xBase: 0.73, phase: 4.1, amp: 0.18, halfWidth: 0.032, twistFreq: 2.1, kind: 'lime', depth: 1.0 },
  { xBase: 0.98, phase: 4.55, amp: 0.13, halfWidth: 0.054, twistFreq: 1.45, kind: 'lime', depth: 0.88 },
  { xBase: 0.6, phase: 5.05, amp: 0.15, halfWidth: 0.024, twistFreq: 2.25, kind: 'charcoal', depth: 0.62 },
];

const HALFTONE_ANGLE = -0.14;
const HALFTONE_COS = Math.cos(-HALFTONE_ANGLE);
const HALFTONE_SIN = Math.sin(-HALFTONE_ANGLE);
const MAX_STEPS = 44;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

interface HalftoneGrid {
  spacing: number;
  maxRad: number;
  originX: number;
  originY: number;
  count: number;
  px: Float32Array;
  py: Float32Array;
  waveArgA: Float32Array;
  waveArgB: Float32Array;
  radial: Float32Array;
}

interface RenderCache {
  width: number;
  height: number;
  isMobile: boolean;
  steps: number;
  bgGrad: CanvasGradient;
  limeGrad: CanvasGradient;
  ivoryGrad: CanvasGradient;
  graphiteGrad: CanvasGradient;
  charcoalGrad: CanvasGradient;
  scrimCanvas: HTMLCanvasElement;
  halftone: HalftoneGrid;
  // Reused typed arrays eliminate per-frame GC allocations
  leftX: Float32Array;
  leftY: Float32Array;
  rightX: Float32Array;
  rightY: Float32Array;
  // Reused halftone dot buffers (avoid dynamic Array push/alloc each frame)
  mutedX: Float32Array;
  mutedY: Float32Array;
  mutedR: Float32Array;
  limeX: Float32Array;
  limeY: Float32Array;
  limeR: Float32Array;
}

function buildHalftoneGrid(width: number, height: number, isMobile: boolean): HalftoneGrid {
  const spacing = isMobile ? 24 : 30;
  const startX = isMobile ? width * 0.08 : width * 0.42;
  const cols = Math.ceil((width - startX) / spacing) + 2;
  const rows = Math.ceil(height / spacing) + 2;
  const originX = width * 0.78;
  const originY = height * 0.48;
  const maxDots = (rows + 4) * (cols + 4);

  const pxArr = new Float32Array(maxDots);
  const pyArr = new Float32Array(maxDots);
  const waveArgA = new Float32Array(maxDots);
  const waveArgB = new Float32Array(maxDots);
  const radialArr = new Float32Array(maxDots);

  const invW = 1 / Math.max(1, width);
  const invH = 1 / Math.max(1, height);
  const targetY = isMobile ? 0.22 : 0.44;
  let count = 0;

  for (let r = -2; r < rows + 2; r += 1) {
    const py = r * spacing;
    const ny = py * invH;
    for (let c = -2; c < cols + 2; c += 1) {
      const px = startX + c * spacing;
      const nx = px * invW;
      const dx = nx - 0.82;
      const dy = ny - targetY;

      pxArr[count] = px;
      pyArr[count] = py;
      waveArgA[count] = nx * 5.2 - ny * 3.4;
      waveArgB[count] = nx * 3.1 + ny * 5.0;
      radialArr[count] = Math.exp(-(dx * dx * 3.6 + dy * dy * 4.2)) * 0.92;
      count += 1;
    }
  }

  return {
    spacing,
    maxRad: spacing * 0.36,
    originX,
    originY,
    count,
    px: pxArr,
    py: pyArr,
    waveArgA,
    waveArgB,
    radial: radialArr,
  };
}

function buildScrimCanvas(width: number, height: number, dpr: number): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = Math.max(1, Math.floor(width * dpr));
  off.height = Math.max(1, Math.floor(height * dpr));
  const octx = off.getContext('2d');
  if (!octx) return off;

  octx.setTransform(dpr, 0, 0, dpr, 0, 0);

  if (width < 720) {
    // On mobile, preserve bold drama in top-right and bottom while calming the headline band
    const mobileFade = octx.createRadialGradient(
      width * 0.44,
      height * 0.48,
      width * 0.16,
      width * 0.44,
      height * 0.48,
      Math.max(width * 0.86, 325)
    );
    mobileFade.addColorStop(0, 'rgba(9, 9, 11, 0.96)');
    mobileFade.addColorStop(0.6, 'rgba(9, 9, 11, 0.82)');
    mobileFade.addColorStop(1, 'rgba(9, 9, 11, 0.08)');
    octx.fillStyle = mobileFade;
    octx.fillRect(0, 0, width, height);
  } else {
    // On desktop, bold full-strength art on the right, clean quiet obsidian behind headline & buttons
    const leftMask = octx.createLinearGradient(0, 0, width * 0.68, 0);
    leftMask.addColorStop(0, 'rgba(9, 9, 11, 0.98)');
    leftMask.addColorStop(0.46, 'rgba(9, 9, 11, 0.92)');
    leftMask.addColorStop(0.68, 'rgba(9, 9, 11, 0.48)');
    leftMask.addColorStop(1, 'rgba(9, 9, 11, 0)');
    octx.fillStyle = leftMask;
    octx.fillRect(0, 0, width, height);
  }

  // Subtle top & bottom seam fade into header / #about divider
  const seamMask = octx.createLinearGradient(0, 0, 0, height);
  seamMask.addColorStop(0, 'rgba(9, 9, 11, 0.25)');
  seamMask.addColorStop(0.08, 'rgba(9, 9, 11, 0)');
  seamMask.addColorStop(0.88, 'rgba(9, 9, 11, 0)');
  seamMask.addColorStop(1, 'rgba(9, 9, 11, 0.78)');
  octx.fillStyle = seamMask;
  octx.fillRect(0, 0, width, height);

  return off;
}

function buildRenderCache(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  dpr: number
): RenderCache {
  const isMobile = width < 720;
  const steps = isMobile ? 32 : MAX_STEPS;

  const bgGrad = ctx.createRadialGradient(
    width * 0.84,
    height * 0.44,
    Math.min(width, height) * 0.05,
    width * 0.72,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  bgGrad.addColorStop(0, 'rgba(34, 34, 42, 0.85)');
  bgGrad.addColorStop(0.5, 'rgba(18, 18, 22, 0.55)');
  bgGrad.addColorStop(1, '#09090b');

  const limeGrad = ctx.createLinearGradient(width * 0.45, 0, width * 1.05, height);
  limeGrad.addColorStop(0, 'rgba(138, 178, 0, 0.92)');
  limeGrad.addColorStop(0.32, '#c8ff00');
  limeGrad.addColorStop(0.58, '#d9ff4d');
  limeGrad.addColorStop(0.84, '#7d9e00');
  limeGrad.addColorStop(1, 'rgba(42, 54, 0, 0.95)');

  const ivoryGrad = ctx.createLinearGradient(width * 0.45, 0, width * 1.05, height);
  ivoryGrad.addColorStop(0, 'rgba(116, 116, 110, 0.85)');
  ivoryGrad.addColorStop(0.36, '#f4f4ef');
  ivoryGrad.addColorStop(0.62, '#dcdcd5');
  ivoryGrad.addColorStop(1, 'rgba(62, 62, 59, 0.88)');

  const graphiteGrad = ctx.createLinearGradient(width * 0.45, 0, width * 1.05, height);
  graphiteGrad.addColorStop(0, '#141418');
  graphiteGrad.addColorStop(0.35, '#2b2b34');
  graphiteGrad.addColorStop(0.65, '#1d1d24');
  graphiteGrad.addColorStop(1, '#101014');

  const charcoalGrad = ctx.createLinearGradient(width * 0.45, 0, width * 1.05, height);
  charcoalGrad.addColorStop(0, '#0c0c10');
  charcoalGrad.addColorStop(0.45, '#1a1a20');
  charcoalGrad.addColorStop(1, '#0b0b0e');

  const halftone = buildHalftoneGrid(width, height, isMobile);

  return {
    width,
    height,
    isMobile,
    steps,
    bgGrad,
    limeGrad,
    ivoryGrad,
    graphiteGrad,
    charcoalGrad,
    scrimCanvas: buildScrimCanvas(width, height, dpr),
    halftone,
    leftX: new Float32Array(steps + 1),
    leftY: new Float32Array(steps + 1),
    rightX: new Float32Array(steps + 1),
    rightY: new Float32Array(steps + 1),
    mutedX: new Float32Array(halftone.count),
    mutedY: new Float32Array(halftone.count),
    mutedR: new Float32Array(halftone.count),
    limeX: new Float32Array(halftone.count),
    limeY: new Float32Array(halftone.count),
    limeR: new Float32Array(halftone.count),
  };
}

function drawHalftoneField(ctx: CanvasRenderingContext2D, cache: RenderCache, p: RenderParams) {
  const { width, time, cursorX, cursorY, cursorStrength } = p;
  const { halftone, isMobile, mutedX, mutedY, mutedR, limeX, limeY, limeR } = cache;
  const { originX, originY, count, px, py, waveArgA, waveArgB, radial, maxRad } = halftone;

  // Transform cursor into halftone's rotated local space once per frame
  const relX = cursorX - originX;
  const relY = cursorY - originY;
  const localCX = originX + relX * HALFTONE_COS - relY * HALFTONE_SIN;
  const localCY = originY + relX * HALFTONE_SIN + relY * HALFTONE_COS;

  const cRad = Math.max(150, width * 0.16);
  const invCRad2 = 1 / (cRad * cRad);
  const cCut2 = cRad * cRad * 4.5;
  const radScale = isMobile ? 4.0 : 5.4;
  const tA = time * 0.45;
  const tB = -time * 0.32;
  const hasCursor = cursorStrength > 0.002;

  let mCount = 0;
  let lCount = 0;

  for (let i = 0; i < count; i += 1) {
    const x = px[i];
    const y = py[i];

    const wave = (Math.sin(waveArgA[i] + tA) + Math.cos(waveArgB[i] + tB)) * 0.225;
    let energy = wave + radial[i];

    if (hasCursor) {
      const dx = x - localCX;
      const dy = y - localCY;
      const d2 = dx * dx + dy * dy;
      if (d2 < cCut2) {
        energy += Math.exp(-d2 * invCRad2) * cursorStrength * 0.72;
      }
    }

    // Smooth fade-in from 0 radius prevents dots from popping harshly under the cursor
    if (energy <= 0.1) continue;
    const appear = smoothstep(0.1, 0.28, energy);
    const rad = Math.min(maxRad, energy * radScale) * appear;
    if (rad <= 0.35) continue;

    mutedX[mCount] = x;
    mutedY[mCount] = y;
    mutedR[mCount] = rad;
    mCount += 1;

    // Acid-lime bloom smoothly grows from 0 over the muted dot instead of snapping color
    if (energy > 0.66) {
      const limeBlend = smoothstep(0.66, 0.94, energy);
      const lRad = rad * limeBlend;
      if (lRad > 0.4) {
        limeX[lCount] = x;
        limeY[lCount] = y;
        limeR[lCount] = lRad;
        lCount += 1;
      }
    }
  }

  ctx.save();
  ctx.translate(originX, originY);
  ctx.rotate(HALFTONE_ANGLE);
  ctx.translate(-originX, -originY);

  if (mCount > 0) {
    ctx.fillStyle = 'rgba(244, 244, 239, 0.22)';
    ctx.beginPath();
    for (let i = 0; i < mCount; i += 1) {
      const x = mutedX[i];
      const y = mutedY[i];
      const r = mutedR[i];
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  if (lCount > 0) {
    ctx.fillStyle = 'rgba(200, 255, 0, 0.42)';
    ctx.beginPath();
    for (let i = 0; i < lCount; i += 1) {
      const x = limeX[i];
      const y = limeY[i];
      const r = limeR[i];
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  ctx.restore();
}

function drawArchitecturalOrb(ctx: CanvasRenderingContext2D, p: RenderParams) {
  const { width, height, time, cursorX, cursorY, cursorStrength } = p;
  const isMobile = width < 720;
  const scale = Math.min(width, height);
  const shiftX = cursorStrength * ((cursorX - width * 0.5) / Math.max(1, width)) * 26;
  const shiftY = cursorStrength * ((cursorY - height * 0.5) / Math.max(1, height)) * 18;

  // Bold poster disc anchoring the right composition (dark matte sun/aperture motif)
  const cx = (isMobile ? width * 0.88 : width * 0.81) + shiftX * 0.55;
  const cy = (isMobile ? height * 0.16 : height * 0.44) + shiftY * 0.55 + Math.sin(time * 0.35) * 8;
  const radius = scale * (isMobile ? 0.38 : 0.42);

  // Soft warm-lime atmospheric rim behind the folded ribbons
  const aura = ctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, radius * 1.45);
  aura.addColorStop(0, 'rgba(200, 255, 0, 0.24)');
  aura.addColorStop(0.42, 'rgba(200, 255, 0, 0.08)');
  aura.addColorStop(1, 'rgba(200, 255, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.45, 0, Math.PI * 2);
  ctx.fill();

  // Sharp brutalist circular silhouette slice
  const discGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
  discGrad.addColorStop(0, 'rgba(244, 244, 239, 0.10)');
  discGrad.addColorStop(0.35, 'rgba(30, 30, 36, 0.72)');
  discGrad.addColorStop(1, 'rgba(9, 9, 11, 0.92)');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Single razor-sharp concentric acid-lime arc
  ctx.strokeStyle = 'rgba(200, 255, 0, 0.68)';
  ctx.lineWidth = isMobile ? 2 : 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 1.03, Math.PI * (0.68 + Math.sin(time * 0.22) * 0.04), Math.PI * 1.62);
  ctx.stroke();

  // Counter ivory hairline arc
  ctx.strokeStyle = 'rgba(244, 244, 239, 0.32)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx, cy, radius * 0.88, -Math.PI * 0.22, Math.PI * 0.48);
  ctx.stroke();
}

function traceSmoothEdge(
  ctx: CanvasRenderingContext2D,
  xs: Float32Array,
  ys: Float32Array,
  steps: number,
  offsetX: number,
  offsetY: number,
  moveToFirst: boolean,
  reverse: boolean
) {
  if (!reverse) {
    if (moveToFirst) {
      ctx.moveTo(xs[0] + offsetX, ys[0] + offsetY);
    } else {
      ctx.lineTo(xs[0] + offsetX, ys[0] + offsetY);
    }
    for (let i = 1; i < steps; i += 1) {
      const mx = (xs[i] + xs[i + 1]) * 0.5 + offsetX;
      const my = (ys[i] + ys[i + 1]) * 0.5 + offsetY;
      ctx.quadraticCurveTo(xs[i] + offsetX, ys[i] + offsetY, mx, my);
    }
    ctx.lineTo(xs[steps] + offsetX, ys[steps] + offsetY);
  } else {
    ctx.lineTo(xs[steps] + offsetX, ys[steps] + offsetY);
    for (let i = steps - 1; i > 0; i -= 1) {
      const mx = (xs[i] + xs[i - 1]) * 0.5 + offsetX;
      const my = (ys[i] + ys[i - 1]) * 0.5 + offsetY;
      ctx.quadraticCurveTo(xs[i] + offsetX, ys[i] + offsetY, mx, my);
    }
    ctx.lineTo(xs[0] + offsetX, ys[0] + offsetY);
  }
}

function drawSculptedRibbon(
  ctx: CanvasRenderingContext2D,
  cache: RenderCache,
  spec: RibbonSpec,
  p: RenderParams
) {
  const { width, height, time, cursorX, cursorY, cursorStrength } = p;
  const { isMobile, steps, leftX, leftY, rightX, rightY } = cache;
  const scale = Math.min(width, height);

  const cursorOffsetX = cursorStrength * ((cursorX - width * 0.5) / Math.max(1, width)) * 30 * spec.depth;
  const yStart = -height * 0.14;
  const ySpan = height * 1.28;
  const baseX = isMobile ? width * (spec.xBase * 0.72 + 0.28) : width * spec.xBase;

  const rad = Math.max(190, width * 0.2);
  const invRad = 1 / rad;
  const invRad2Y = 1 / (rad * rad * 1.55);
  const cutY = rad * 2.6;
  const hasCursor = cursorStrength > 0.002;
  const pushAmp = cursorStrength * 64 * spec.depth;

  for (let i = 0; i <= steps; i += 1) {
    const u = i / steps;
    const py = yStart + u * ySpan;

    // Dramatic compound S-curve inspired by folded archival paper ribbons
    const curve =
      Math.sin(u * Math.PI * 2.0 + spec.phase + time * 0.34) * width * spec.amp +
      Math.cos(u * Math.PI * 1.15 - spec.phase * 0.7 - time * 0.21) * width * (spec.amp * 0.38);

    // Smooth C-infinity odd Gaussian derivative parting (zero discontinuity at dx = 0!)
    let pushX = cursorOffsetX;
    if (hasCursor) {
      const dy = py - cursorY;
      if (Math.abs(dy) < cutY) {
        const dx = baseX + curve - cursorX;
        const ux = dx * invRad;
        if (Math.abs(ux) < 2.8) {
          pushX += ux * Math.exp(-(ux * ux * 1.15 + dy * dy * invRad2Y)) * pushAmp;
        }
      }
    }

    const cx = baseX + curve + pushX;

    // Smooth Mobius-like paper twist modulating apparent ribbon thickness
    const twist = Math.cos(u * Math.PI * spec.twistFreq + spec.phase * 1.2 + time * 0.28);
    const halfW = Math.max(2.5, scale * spec.halfWidth * (0.34 + 0.66 * Math.abs(twist)));

    // Tilt ribbon cross-section subtly along local slope for real 3D paper feel
    const slope = Math.cos(u * Math.PI * 2.0 + spec.phase + time * 0.34) * 0.22;
    leftX[i] = cx - halfW;
    leftY[i] = py - halfW * slope;
    rightX[i] = cx + halfW;
    rightY[i] = py + halfW * slope;
  }

  // Fast crisp offset drop shadow behind raised ribbons (smooth curves, no Gaussian shadowBlur)
  if (spec.kind === 'lime' || spec.kind === 'ivory') {
    ctx.beginPath();
    traceSmoothEdge(ctx, leftX, leftY, steps, -12, 10, true, false);
    traceSmoothEdge(ctx, rightX, rightY, steps, -12, 10, false, true);
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
    ctx.fill();
  }

  // Main ribbon fill using pre-cached gradient
  ctx.beginPath();
  traceSmoothEdge(ctx, leftX, leftY, steps, 0, 0, true, false);
  traceSmoothEdge(ctx, rightX, rightY, steps, 0, 0, false, true);
  ctx.closePath();

  if (spec.kind === 'lime') {
    ctx.fillStyle = cache.limeGrad;
  } else if (spec.kind === 'ivory') {
    ctx.fillStyle = cache.ivoryGrad;
  } else if (spec.kind === 'graphite') {
    ctx.fillStyle = cache.graphiteGrad;
  } else {
    ctx.fillStyle = cache.charcoalGrad;
  }
  ctx.fill();

  // Razor-sharp lit leading edge on every ribbon defines bold graphic silhouette
  ctx.beginPath();
  traceSmoothEdge(ctx, leftX, leftY, steps, 0, 0, true, false);
  if (spec.kind === 'lime') {
    ctx.strokeStyle = 'rgba(244, 255, 190, 0.72)';
    ctx.lineWidth = 1.4;
  } else if (spec.kind === 'ivory') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.3;
  } else {
    ctx.strokeStyle = 'rgba(244, 244, 239, 0.16)';
    ctx.lineWidth = 1.0;
  }
  ctx.stroke();

  // Crisp dark crease edge along trailing side
  ctx.beginPath();
  traceSmoothEdge(ctx, rightX, rightY, steps, 0, 0, true, false);
  ctx.strokeStyle = spec.kind === 'lime' ? 'rgba(24, 32, 0, 0.65)' : 'rgba(0, 0, 0, 0.7)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function drawDiagonalAccentLines(ctx: CanvasRenderingContext2D, p: RenderParams) {
  const { width, height, time } = p;
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(244, 244, 239, 0.12)';
  const offset = Math.sin(time * 0.25) * 14;

  ctx.beginPath();
  ctx.moveTo(width * 0.56 + offset, -20);
  ctx.lineTo(width * 0.94 + offset, height + 20);
  ctx.moveTo(width * 0.98 - offset * 0.6, -20);
  ctx.lineTo(width * 0.48 - offset * 0.6, height + 20);
  ctx.stroke();
}

function drawBoldPosterBackground(
  ctx: CanvasRenderingContext2D,
  cache: RenderCache,
  p: RenderParams
) {
  const { width, height } = p;

  // 1) Rich obsidian base with cached directional graphite spotlight on right
  ctx.fillStyle = cache.bgGrad;
  ctx.fillRect(0, 0, width, height);

  // 2) Brutalist matte orb & concentric arcs
  drawArchitecturalOrb(ctx, p);

  // 3) Dynamic risograph halftone dot field (precomputed anchors, smooth lime bloom)
  drawHalftoneField(ctx, cache, p);

  // 4) Layered sculpted folded paper ribbons (dark -> ivory -> acid-lime focal strikes)
  for (let i = 0; i < RIBBONS.length; i += 1) {
    drawSculptedRibbon(ctx, cache, RIBBONS[i], p);
  }

  // 5) Crisp poster registration hairlines
  drawDiagonalAccentLines(ctx, p);

  // 6) Pre-rendered text-safe editorial scrim (fast source-over blit instead of destination-out)
  ctx.drawImage(cache.scrimCanvas, 0, 0, width, height);
}

export function TopographicHeroCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d', { alpha: false });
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
    let cache: RenderCache | null = null;
    let inView = true;
    let rafId: number | null = null;
    let disposed = false;

    let simTime = 0.85;
    let lastTs = 0;

    // Critically damped spring state for buttery-smooth pointer tracking
    let targetCursorX = 0;
    let targetCursorY = 0;
    let cursorX = 0;
    let cursorY = 0;
    let velX = 0;
    let velY = 0;
    let targetStrength = 0;
    let cursorStrength = 0;

    const isIntroPaused = () =>
      Boolean(document.querySelector('.intro-overlay') || canvas.closest('.intro-ripple-paused'));

    const canAnimate = () =>
      !reducedMotionMq?.matches && Boolean(finePointerMq?.matches);

    const draw = () => {
      if (!cache) return;
      drawBoldPosterBackground(ctx, cache, {
        time: simTime,
        cursorX,
        cursorY,
        cursorStrength,
        width,
        height,
      });
    };

    const resize = () => {
      const parent = canvas.parentElement;
      const rect = parent ? parent.getBoundingClientRect() : canvas.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);

      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cache = buildRenderCache(ctx, width, height, dpr);
      draw();
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTs = 0;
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
      const dt = lastTs > 0 ? Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000)) : 1 / 60;
      lastTs = now;

      simTime += dt * 0.68;

      // Exact critically damped spring (zero overshoot, silk-smooth start & settle at any Hz)
      const omega = 9.0;
      const exp = Math.exp(-omega * dt);

      const dx = cursorX - targetCursorX;
      const tx = (velX + omega * dx) * dt;
      velX = (velX - omega * tx) * exp;
      cursorX = targetCursorX + (dx + tx) * exp;

      const dy = cursorY - targetCursorY;
      const ty = (velY + omega * dy) * dt;
      velY = (velY - omega * ty) * exp;
      cursorY = targetCursorY + (dy + ty) * exp;

      // Asymmetric silky fade: responsive on enter, gentle drift back on leave
      const sRate = targetStrength > cursorStrength ? 6.2 : 3.2;
      cursorStrength += (targetStrength - cursorStrength) * (1 - Math.exp(-dt * sRate));
      if (targetStrength === 0 && cursorStrength < 0.001) {
        cursorStrength = 0;
      }

      draw();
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
      const nx = event.clientX - rect.left;
      const ny = event.clientY - rect.top;
      const inside =
        event.clientY >= rect.top - 40 &&
        event.clientY <= rect.bottom + 40 &&
        event.clientX >= rect.left &&
        event.clientX <= rect.right;

      // Prevent ribbons from snapping across from (0,0) on initial cursor entry
      if (inside && cursorStrength < 0.015 && targetStrength === 0) {
        cursorX = nx;
        cursorY = ny;
        velX = 0;
        velY = 0;
      }

      targetCursorX = nx;
      targetCursorY = ny;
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
        velX = 0;
        velY = 0;
        draw();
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
