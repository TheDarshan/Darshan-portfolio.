import { clamp01, easeInOutCubic, easeOutCubic } from './darshanDance';
import { INTRO_TIMELINE } from './introConfig';

export interface Point2D {
  x: number;
  y: number;
}

export interface ProjectileConfig {
  /** Launch delay after glowEndMs (in ms) */
  launchDelayMs: number;
  /** Ballistic flight duration from launch to impact (in ms) */
  flightDurationMs: number;
  /** Squash + one small bounce + settle duration after impact (in ms) */
  landDurationMs: number;
  /** How high above the highest of start/target the parabolic apex reaches (px) */
  peakLiftPx: number;
  /** Height of the single post-impact bounce relative to target font size */
  bounceHeightRatio: number;
  /** Subtle spin tilt during flight (radians) */
  flightTiltRad: number;
  /** Ripple wave travel duration after impact (in ms) */
  rippleDurationMs: number;
}

export const PROJECTILE_CONFIGS: readonly [ProjectileConfig, ProjectileConfig] = [
  {
    // First S arcs into "Dar[s]han"
    launchDelayMs: 0,
    flightDurationMs: 490,
    landDurationMs: 250,
    peakLiftPx: 92,
    bounceHeightRatio: 0.22,
    flightTiltRad: -0.22,
    rippleDurationMs: 740,
  },
  {
    // Second S launches slightly later into "Ban[s]al" for two distinct ripples
    launchDelayMs: 110,
    flightDurationMs: 530,
    landDurationMs: 250,
    peakLiftPx: 122,
    bounceHeightRatio: 0.24,
    flightTiltRad: 0.24,
    rippleDurationMs: 620,
  },
];

export interface BallisticParams {
  x0: number;
  y0: number;
  vx: number;
  vy0: number;
  g: number;
  flightSec: number;
  peakY: number;
}

/**
 * Computes exact ballistic parameters so a projectile starts at `start`,
 * rises to an apex `peakLiftPx` above `min(start.y, target.y)`, and lands
 * exactly on `target` at `t = flightSec` under constant horizontal velocity
 * `vx` and constant downward gravity `g`.
 */
export function solveBallisticArc(
  start: Point2D,
  target: Point2D,
  flightDurationMs: number,
  peakLiftPx: number
): BallisticParams {
  const flightSec = Math.max(0.05, flightDurationMs / 1000);
  const safeLift = Math.max(16, peakLiftPx);
  const peakY = Math.min(start.y, target.y) - safeLift;
  const h0 = Math.max(1, start.y - peakY);
  const h1 = Math.max(1, target.y - peakY);
  const rootSum = Math.sqrt(h0) + Math.sqrt(h1);
  const tPeak = flightSec * (Math.sqrt(h0) / rootSum);
  const g = (2 * rootSum * rootSum) / (flightSec * flightSec);
  const vy0 = -g * tPeak;
  const vx = (target.x - start.x) / flightSec;

  return {
    x0: start.x,
    y0: start.y,
    vx,
    vy0,
    g,
    flightSec,
    peakY,
  };
}

export function sampleBallisticPosition(params: BallisticParams, tSec: number): Point2D {
  const t = Math.max(0, Math.min(params.flightSec, tSec));
  return {
    x: params.x0 + params.vx * t,
    y: params.y0 + params.vy0 * t + 0.5 * params.g * t * t,
  };
}

export type ProjectileStage = 'waiting' | 'flying' | 'landing' | 'settled';

export interface ProjectileSample {
  stage: ProjectileStage;
  /** Viewport center/bottom-aligned anchor position (px) */
  x: number;
  y: number;
  /** Uniform scale multiplier relative to target hero font size */
  sizeScale: number;
  /** Volume-preserving squash/stretch factors */
  scaleX: number;
  scaleY: number;
  /** Rotation in radians */
  rotation: number;
  /** Crossfade from intro uppercase S (0) to hero lowercase s (1) */
  lowercaseMix: number;
  /** Color blend from lime-glow tint (0) to exact hero text color (1) */
  heroColorMix: number;
  /** Soft halo glow intensity in [0, 1] */
  glowAlpha: number;
  /** True on and after exact impact timestamp */
  hasImpacted: boolean;
  /** Normalized landing progress [0..1] */
  landT: number;
}

/**
 * Evaluates a single projectile's exact position, squash/stretch, bounce,
 * size shrink, and color transition purely from elapsed intro time.
 */
export function evaluateProjectile(
  elapsedMs: number,
  config: ProjectileConfig,
  start: Point2D,
  target: Point2D,
  startScale: number,
  heroFontSize: number
): ProjectileSample {
  const launchMs = INTRO_TIMELINE.glowEndMs + config.launchDelayMs;
  const impactMs = launchMs + config.flightDurationMs;
  const settleMs = impactMs + config.landDurationMs;

  if (elapsedMs < launchMs) {
    return {
      stage: 'waiting',
      x: start.x,
      y: start.y,
      sizeScale: startScale,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      lowercaseMix: 0,
      heroColorMix: 0,
      glowAlpha: 0.9,
      hasImpacted: false,
      landT: 0,
    };
  }

  if (elapsedMs < impactMs) {
    const tMs = elapsedMs - launchMs;
    const p = clamp01(tMs / config.flightDurationMs);
    const arc = solveBallisticArc(start, target, config.flightDurationMs, config.peakLiftPx);
    const pos = sampleBallisticPosition(arc, tMs / 1000);

    // Shrink smoothly from display intro size down to exact hero size
    const sizeEase = easeInOutCubic(p);
    const sizeScale = startScale + (1 - startScale) * sizeEase;

    // Gentle stretch along vertical velocity while airborne
    const vy = arc.vy0 + arc.g * (tMs / 1000);
    const speedNorm = clamp01(Math.abs(vy) / Math.max(400, arc.g * arc.flightSec * 0.65));
    const scaleX = 1 - 0.1 * speedNorm * (1 - p * 0.55);
    const scaleY = 1 + 0.12 * speedNorm * (1 - p * 0.55);

    // Tilt subtly into flight then level cleanly before landing
    const tiltFactor = Math.sin(p * Math.PI);
    const rotation = config.flightTiltRad * tiltFactor * (1 - p * 0.45);

    // Crossfade uppercase S -> lowercase s mid-flight while shrinking
    const lowercaseMix = easeInOutCubic(clamp01((p - 0.34) / 0.42));
    // Fade from subtle acid-lime glow into exact hero off-white text color
    const heroColorMix = easeOutCubic(clamp01((p - 0.15) / 0.72));
    const glowAlpha = Math.max(0, 0.85 * (1 - Math.pow(p, 1.35)));

    return {
      stage: 'flying',
      x: pos.x,
      y: pos.y,
      sizeScale,
      scaleX,
      scaleY,
      rotation,
      lowercaseMix,
      heroColorMix,
      glowAlpha,
      hasImpacted: false,
      landT: 0,
    };
  }

  if (elapsedMs < settleMs) {
    const u = clamp01((elapsedMs - impactMs) / config.landDurationMs);
    const bouncePx = Math.max(7, heroFontSize * config.bounceHeightRatio);

    // Continuous, lag-free kinetic embed (zero flat stop or rotation snap):
    // 1. Snappy impact compression with slight downward embed overshoot (0.00 -> 0.22)
    // 2. Immediate elastic rebound hop upward (0.22 -> 0.72)
    // 3. Smooth damped settle straight into exact resting hero typography (0.72 -> 1.00)
    let lift = 0;
    let scaleX = 1;
    let scaleY = 1;
    let rotation = 0;

    if (u < 0.22) {
      const p = u / 0.22;
      const s = Math.sin(p * Math.PI);
      const seatDip = Math.sin(p * Math.PI) * Math.max(2.5, heroFontSize * 0.045);
      lift = -seatDip;
      scaleX = 1 + 0.24 * s;
      scaleY = 1 - 0.22 * s;
      rotation = config.flightTiltRad * 0.06 * Math.sin((1 - p) * Math.PI * 0.5);
    } else if (u < 0.72) {
      const b = (u - 0.22) / 0.5;
      lift = 4 * b * (1 - b) * bouncePx;
      const stretch = Math.sin(b * Math.PI);
      scaleX = 1 - 0.09 * stretch;
      scaleY = 1 + 0.12 * stretch;
      rotation = -config.flightTiltRad * 0.08 * Math.sin(b * Math.PI);
    } else {
      const r = (u - 0.72) / 0.28;
      const damp = Math.exp(-r * 4.2);
      const bump = Math.sin(r * Math.PI) * damp;
      scaleX = 1 + 0.08 * bump;
      scaleY = 1 - 0.07 * bump;
      rotation = 0;
    }

    return {
      stage: 'landing',
      x: target.x,
      y: target.y - lift,
      sizeScale: 1,
      scaleX,
      scaleY,
      rotation,
      lowercaseMix: 1,
      heroColorMix: 1,
      glowAlpha: Math.max(0, 0.35 * (1 - u * 1.6)),
      hasImpacted: true,
      landT: u,
    };
  }

  return {
    stage: 'settled',
    x: target.x,
    y: target.y,
    sizeScale: 1,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    lowercaseMix: 1,
    heroColorMix: 1,
    glowAlpha: 0,
    hasImpacted: true,
    landT: 1,
  };
}

export interface RippleSample {
  active: boolean;
  /** Origin X/Y in viewport pixels (exact landing letter center) */
  originX: number;
  originY: number;
  /** Current expanding wavefront radius (px) */
  radiusPx: number;
  /** Maximum travel radius covering farthest viewport corner (px) */
  maxRadiusPx: number;
  /** Half-width of the active ripple band (px) */
  bandWidthPx: number;
  /** Distance-attenuated strength in [0, 1] */
  strength: number;
  /** Normalized progress [0..1] */
  progress: number;
}

/**
 * Computes an expanding concentric ripple wave from a projectile landing point.
 * Strength decays cleanly with distance so content distortion fades naturally
 * across the entire page.
 */
export function evaluateRipple(
  elapsedMs: number,
  config: ProjectileConfig,
  origin: Point2D,
  viewportWidth: number,
  viewportHeight: number
): RippleSample {
  const impactMs = INTRO_TIMELINE.glowEndMs + config.launchDelayMs + config.flightDurationMs;
  const dt = elapsedMs - impactMs;

  if (dt < 0 || dt >= config.rippleDurationMs) {
    return {
      active: false,
      originX: origin.x,
      originY: origin.y,
      radiusPx: 0,
      maxRadiusPx: 1,
      bandWidthPx: 0,
      strength: 0,
      progress: dt < 0 ? 0 : 1,
    };
  }

  const maxCornerDist = Math.hypot(
    Math.max(origin.x, viewportWidth - origin.x),
    Math.max(origin.y, viewportHeight - origin.y)
  );
  const maxRadiusPx = Math.max(320, maxCornerDist + 140);
  const p = clamp01(dt / config.rippleDurationMs);
  // Start with a snappy initial wave burst right at impact so energy flows outward immediately
  const initialBurst = Math.min(72, maxRadiusPx * 0.048);
  const radiusPx = initialBurst + easeOutCubic(p * 0.72 + p * 0.28) * (maxRadiusPx - initialBurst);
  const bandWidthPx = 76 + p * 84;
  // Fade visibly with distance from the landing letter
  const strength = Math.pow(1 - p, 1.32);

  return {
    active: true,
    originX: origin.x,
    originY: origin.y,
    radiusPx,
    maxRadiusPx,
    bandWidthPx,
    strength,
    progress: p,
  };
}

export interface RippleDisplacement {
  dx: number;
  dy: number;
  scale: number;
  rotateDeg: number;
}

/**
 * Computes the combined GPU-friendly transform offset for a DOM element whose
 * resting center is `(cx, cy)` as one or more concentric ripples sweep over it.
 */
export function computeRippleDisplacement(
  cx: number,
  cy: number,
  ripples: readonly RippleSample[]
): RippleDisplacement {
  let dx = 0;
  let dy = 0;
  let scaleBoost = 0;
  let rotateDeg = 0;

  for (let i = 0; i < ripples.length; i += 1) {
    const rip = ripples[i];
    if (!rip.active || rip.strength <= 0.01) continue;

    const rx = cx - rip.originX;
    const ry = cy - rip.originY;
    const dist = Math.hypot(rx, ry);
    const delta = dist - rip.radiusPx;
    if (Math.abs(delta) >= rip.bandWidthPx) continue;

    const norm = delta / rip.bandWidthPx;
    const env = Math.cos(norm * Math.PI * 0.5);
    const envSq = env * env;
    const wave = Math.sin(norm * Math.PI * 1.9) * envSq * rip.strength;

    const ux = dist > 1 ? rx / dist : 0;
    const uy = dist > 1 ? ry / dist : -1;

    dx += ux * wave * 15;
    dy += uy * wave * 19;
    scaleBoost += envSq * rip.strength * 0.075;
    rotateDeg += -ux * wave * 3.4;
  }

  return {
    dx,
    dy,
    scale: 1 + scaleBoost,
    rotateDeg,
  };
}
