import { INTRO_TIMELINE } from './introConfig';

export interface GlyphPose {
  /** Horizontal offset from the canvas center X (in px) */
  dx: number;
  /** Vertical lift above baseline (0 = resting on floor, positive = airborne, in px) */
  lift: number;
  /** Squash & stretch scales (volume-preserving style) */
  scaleX: number;
  scaleY: number;
  /** Tilt / wiggle angle around bottom foot pivot (radians) */
  rotation: number;
  /** Opacity in [0, 1] */
  opacity: number;
  /** Ground shadow scale factor relative to resting width */
  shadowScale: number;
  /** Ground shadow opacity in [0, 1] */
  shadowOpacity: number;
}

export interface SceneSnapshot {
  phase: 'hold' | 'split' | 'dance' | 'merge' | 'glow' | 'flight' | 'done';
  /** Normalized split progress [0..1] */
  splitT: number;
  /** Pixel offset each half slides outward */
  halfOffsetPx: number;
  /** Opacity of flanking letters "DAR" and "HAN" */
  flankOpacity: number;
  /** Hairline seam glow opacity at the split center */
  seamGlow: number;
  /** Opacity of the dark intro stage backdrop (1 during dance/merge, dissolves to 0 in glow) */
  backdropOpacity: number;
  /** Glow bloom intensity on the merged S during glow phase [0..1] */
  glowIntensity: number;
  /** Individual animated S poses */
  leftS: GlyphPose;
  rightS: GlyphPose;
  /** Merged single S pose (visible during merge & glow) */
  mergedS: GlyphPose;
  /** Blend factor: 0 = two separate S letters, 1 = single merged S */
  mergeBlend: number;
  /** Subtle expanding ring radius factor [0..1] on merge */
  mergeRingT: number;
  /** Dissolve / flight progress [0..1] */
  revealT: number;
}

export function clamp01(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

export function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

export function easeInOutCubic(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

export function easeInOutQuart(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 8 * c * c * c * c : 1 - Math.pow(-2 * c + 2, 4) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

interface HopKeyframe {
  /** Local dance start time in seconds (relative to start of dance phase) */
  startSec: number;
  /** Duration of anticipation crouch in seconds */
  crouchSec: number;
  /** Duration of airborne parabolic arc in seconds */
  airSec: number;
  /** Duration of landing squash + wiggle settle in seconds */
  landSec: number;
  /** Starting dx (px) */
  fromDx: number;
  /** Ending dx (px) */
  toDx: number;
  /** Peak arc height (px) */
  arcHeight: number;
  /** Base tilt direction during flight (+1 right, -1 left) */
  tiltDir: number;
  /** Squash intensity multiplier */
  squash: number;
}

function computeShadow(lift: number, scaleX: number, maxLift: number): {
  shadowScale: number;
  shadowOpacity: number;
} {
  const heightFrac = clamp01(lift / Math.max(1, maxLift));
  return {
    shadowScale: lerp(scaleX * 0.96, 0.42, heightFrac),
    shadowOpacity: lerp(0.76, 0.22, heightFrac),
  };
}

/**
 * Evaluates a sequence of expressive hops (crouch -> airborne arc with squash/stretch -> landing wiggle)
 * purely as a function of elapsed dance time in seconds.
 */
function evaluateHopSequence(
  tSec: number,
  hops: HopKeyframe[],
  maxLift: number
): GlyphPose {
  if (hops.length === 0) {
    return {
      dx: 0,
      lift: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      opacity: 1,
      shadowScale: 1,
      shadowOpacity: 0.72,
    };
  }

  // Waiting before first hop: poised ready pose
  if (tSec < hops[0].startSec) {
    const sh = computeShadow(0, 1, maxLift);
    return {
      dx: hops[0].fromDx,
      lift: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      opacity: 1,
      ...sh,
    };
  }

  for (let i = 0; i < hops.length; i += 1) {
    const h = hops[i];
    const tAirStart = h.startSec + h.crouchSec;
    const tLandStart = tAirStart + h.airSec;
    const tEnd = tLandStart + h.landSec;

    // Brief hold between previous landing and next hop start
    if (tSec < h.startSec) {
      const sh = computeShadow(0, 1, maxLift);
      return {
        dx: h.fromDx,
        lift: 0,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        opacity: 1,
        ...sh,
      };
    }

    // 1. Anticipation crouch (squash wide & low, slight opposite lean)
    if (tSec < tAirStart) {
      const p = clamp01((tSec - h.startSec) / h.crouchSec);
      const bend = Math.sin(p * Math.PI * 0.5);
      const scaleX = lerp(1, 1 + 0.25 * h.squash, bend);
      const scaleY = lerp(1, 1 - 0.28 * h.squash, bend);
      const rotation = -h.tiltDir * 0.14 * bend;
      const sh = computeShadow(0, scaleX, maxLift);
      return {
        dx: h.fromDx,
        lift: 0,
        scaleX,
        scaleY,
        rotation,
        opacity: 1,
        ...sh,
      };
    }

    // 2. Airborne parabolic arc (stretch on takeoff/fall, rounder at apex)
    if (tSec < tLandStart) {
      const p = clamp01((tSec - tAirStart) / h.airSec);
      const dx = lerp(h.fromDx, h.toDx, easeInOutCubic(p * 0.92 + 0.08 * p));
      // Pure parabola 4p(1-p) for crisp lively hop arcs
      const lift = 4 * p * (1 - p) * h.arcHeight;
      // Vertical velocity proxy: +1 takeoff, 0 apex, -1 landing
      const velNorm = Math.abs(1 - 2 * p);
      const stretch = 0.24 * h.squash * velNorm;
      const scaleX = 1 - stretch * 0.72;
      const scaleY = 1 + stretch * 1.1;
      // Tilt smoothly from forward lean at takeoff through level apex to subtle landing tuck
      const rotation = h.tiltDir * (0.19 * (1 - 2 * p) + 0.04 * Math.sin(p * Math.PI));
      const sh = computeShadow(lift, scaleX, maxLift);
      return {
        dx,
        lift,
        scaleX,
        scaleY,
        rotation,
        opacity: 1,
        ...sh,
      };
    }

    // 3. Landing squash + damped cute wiggle
    if (tSec < tEnd) {
      const p = clamp01((tSec - tLandStart) / h.landSec);
      const damping = Math.exp(-p * 5.2);
      // Squash on impact, quick spring rebound back to 1
      const squashWave = Math.cos(p * Math.PI * 2.5) * damping;
      const scaleX = 1 + 0.24 * h.squash * squashWave;
      const scaleY = 1 - 0.24 * h.squash * squashWave;
      // Cute side-to-side landing wiggle
      const rotation = h.tiltDir * Math.sin(p * Math.PI * 4.0) * 0.16 * damping;
      const sh = computeShadow(0, scaleX, maxLift);
      return {
        dx: h.toDx,
        lift: 0,
        scaleX,
        scaleY,
        rotation,
        opacity: 1,
        ...sh,
      };
    }
  }

  // Completed all hops: settled at final target
  const last = hops[hops.length - 1];
  const sh = computeShadow(0, 1, maxLift);
  return {
    dx: last.toDx,
    lift: 0,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 1,
    ...sh,
  };
}

/**
 * Pure elapsed-time state evaluator for the entire ~4s DARSHAN intro sequence.
 *
 * @param elapsedMs Milliseconds since animation start
 * @param fontSize Current responsive display font size (px)
 * @param halfSlideMax Maximum pixel distance each screen half separates outward
 */
export function evaluateIntroScene(
  elapsedMs: number,
  fontSize: number,
  halfSlideMax: number
): SceneSnapshot {
  const { holdEndMs, splitEndMs, danceEndMs, mergeEndMs, glowEndMs, totalDurationMs } = INTRO_TIMELINE;
  const maxLift = Math.max(48, fontSize * 0.92);

  // Split distance drives initial offset of both duplicated S letters
  const splitStart = holdEndMs;
  const splitDur = splitEndMs - splitStart;
  const rawSplitT = clamp01((elapsedMs - splitStart) / splitDur);
  const splitT = easeInOutQuart(rawSplitT);
  const halfOffsetPx = splitT * halfSlideMax;

  // Compute hop choreography relative to dance start (1.74s total dance window)
  const startOffset = halfSlideMax;
  const midL = -startOffset * 0.54;
  const closeL = -startOffset * 0.16;
  const midR = startOffset * 0.62;
  const closeR = startOffset * 0.22;

  // Left S: starts eagerly right away — 3 crisp hops toward center
  const leftHops: HopKeyframe[] = [
    {
      startSec: 0.0,
      crouchSec: 0.14,
      airSec: 0.30,
      landSec: 0.20,
      fromDx: -startOffset,
      toDx: midL,
      arcHeight: fontSize * 0.68,
      tiltDir: 1,
      squash: 1.0,
    },
    {
      startSec: 0.64,
      crouchSec: 0.12,
      airSec: 0.26,
      landSec: 0.22,
      fromDx: midL,
      toDx: closeL,
      arcHeight: fontSize * 0.48,
      tiltDir: 1,
      squash: 0.92,
    },
    {
      startSec: 1.24,
      crouchSec: 0.13,
      airSec: 0.25,
      landSec: 0.12,
      fromDx: closeL,
      toDx: -fontSize * 0.08,
      arcHeight: fontSize * 0.56,
      tiltDir: 1,
      squash: 1.05,
    },
  ];

  // Right S: starts ~0.11s later with a bouncier, slightly taller rhythm so they feel distinct & alive
  const rightHops: HopKeyframe[] = [
    {
      startSec: 0.11,
      crouchSec: 0.15,
      airSec: 0.33,
      landSec: 0.21,
      fromDx: startOffset,
      toDx: midR,
      arcHeight: fontSize * 0.84,
      tiltDir: -1,
      squash: 1.08,
    },
    {
      startSec: 0.80,
      crouchSec: 0.11,
      airSec: 0.24,
      landSec: 0.20,
      fromDx: midR,
      toDx: closeR,
      arcHeight: fontSize * 0.44,
      tiltDir: -1,
      squash: 0.88,
    },
    {
      startSec: 1.35,
      crouchSec: 0.11,
      airSec: 0.23,
      landSec: 0.05,
      fromDx: closeR,
      toDx: fontSize * 0.08,
      arcHeight: fontSize * 0.62,
      tiltDir: -1,
      squash: 1.12,
    },
  ];

  // Phase 1: Calm centered "DARSHAN"
  if (elapsedMs < holdEndMs) {
    const seamAnticipate = clamp01((elapsedMs - (holdEndMs - 160)) / 160);
    const restS: GlyphPose = {
      dx: 0,
      lift: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      opacity: 1,
      shadowScale: 1,
      shadowOpacity: 0,
    };
    return {
      phase: 'hold',
      splitT: 0,
      halfOffsetPx: 0,
      flankOpacity: 1,
      seamGlow: seamAnticipate * 0.72,
      backdropOpacity: 1,
      glowIntensity: 0,
      leftS: restS,
      rightS: restS,
      mergedS: restS,
      mergeBlend: 1,
      mergeRingT: 0,
      revealT: 0,
    };
  }

  // Phase 2: Screen splits down the middle, single S duplicates cleanly onto both halves
  if (elapsedMs < splitEndMs) {
    const seamGlow = (1 - rawSplitT * 0.65) * 0.85;
    const shadowFade = easeOutCubic(clamp01((rawSplitT - 0.35) / 0.65));
    const leftS: GlyphPose = {
      dx: -halfOffsetPx,
      lift: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      opacity: 1,
      shadowScale: 0.96,
      shadowOpacity: 0.55 * shadowFade,
    };
    const rightS: GlyphPose = {
      dx: halfOffsetPx,
      lift: 0,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      opacity: 1,
      shadowScale: 0.96,
      shadowOpacity: 0.55 * shadowFade,
    };
    return {
      phase: 'split',
      splitT,
      halfOffsetPx,
      flankOpacity: 1,
      seamGlow,
      backdropOpacity: 1,
      glowIntensity: 0,
      leftS,
      rightS,
      mergedS: leftS,
      mergeBlend: 0,
      mergeRingT: 0,
      revealT: 0,
    };
  }

  // Phase 3: Expressive dance inward toward the center
  if (elapsedMs < danceEndMs) {
    const danceSec = (elapsedMs - splitEndMs) / 1000;
    const danceProgress = clamp01((elapsedMs - splitEndMs) / (danceEndMs - splitEndMs));
    const leftS = evaluateHopSequence(danceSec, leftHops, maxLift);
    const rightS = evaluateHopSequence(danceSec, rightHops, maxLift);

    return {
      phase: 'dance',
      splitT: 1,
      halfOffsetPx: halfSlideMax,
      flankOpacity: lerp(1, 0.24, easeOutCubic(clamp01(danceProgress * 2.1))),
      seamGlow: lerp(0.3, 0, clamp01(danceProgress * 2.4)),
      backdropOpacity: 1,
      glowIntensity: 0,
      leftS,
      rightS,
      mergedS: leftS,
      mergeBlend: 0,
      mergeRingT: 0,
      revealT: 0,
    };
  }

  // Phase 4: Meet, merge into one S, tiny celebratory bounce
  if (elapsedMs < mergeEndMs) {
    const p = clamp01((elapsedMs - danceEndMs) / (mergeEndMs - danceEndMs));
    // First 28% snaps both S glyphs squarely into center X
    const snapT = easeInOutCubic(clamp01(p / 0.28));
    const remainingDx = lerp(fontSize * 0.08, 0, snapT);

    // Quick merge cross-blend
    const mergeBlend = clamp01((p - 0.12) / 0.22);

    // Tiny celebratory bounce + squash-stretch pop on the fused S
    const bounceP = clamp01((p - 0.18) / 0.82);
    const damp = Math.exp(-bounceP * 4.5);
    const lift = bounceP < 0.42
      ? Math.sin((bounceP / 0.42) * Math.PI) * fontSize * 0.26
      : 0;
    const bounceWave = Math.cos(bounceP * Math.PI * 3.0) * damp;
    const scaleX = 1 + 0.18 * bounceWave;
    const scaleY = 1 - 0.16 * bounceWave;
    const sh = computeShadow(lift, scaleX, maxLift);

    const leftS: GlyphPose = {
      dx: -remainingDx,
      lift: lift * 0.35,
      scaleX: lerp(1, 1.08, snapT),
      scaleY: lerp(1, 0.94, snapT),
      rotation: lerp(-0.08, 0, snapT),
      opacity: 1 - mergeBlend,
      ...sh,
    };
    const rightS: GlyphPose = {
      dx: remainingDx,
      lift: lift * 0.35,
      scaleX: lerp(1, 1.08, snapT),
      scaleY: lerp(1, 0.94, snapT),
      rotation: lerp(0.08, 0, snapT),
      opacity: 1 - mergeBlend,
      ...sh,
    };
    const mergedS: GlyphPose = {
      dx: 0,
      lift,
      scaleX,
      scaleY,
      rotation: Math.sin(bounceP * Math.PI * 2) * 0.045 * damp,
      opacity: mergeBlend,
      ...sh,
    };

    return {
      phase: 'merge',
      splitT: 1,
      halfOffsetPx: halfSlideMax,
      flankOpacity: lerp(0.24, 0, easeOutCubic(clamp01(p * 1.4))),
      seamGlow: 0,
      backdropOpacity: 1,
      glowIntensity: easeOutCubic(clamp01((p - 0.55) / 0.45)) * 0.45,
      leftS,
      rightS,
      mergedS,
      mergeBlend,
      mergeRingT: easeOutCubic(clamp01((p - 0.16) / 0.84)),
      revealT: 0,
    };
  }

  const hiddenS: GlyphPose = {
    dx: 0,
    lift: 0,
    scaleX: 1,
    scaleY: 1,
    rotation: 0,
    opacity: 0,
    shadowScale: 0,
    shadowOpacity: 0,
  };

  // Phase 5: Merged S glows bright while the intro background dissolves to show the real homepage
  if (elapsedMs < glowEndMs) {
    const glowRaw = clamp01((elapsedMs - mergeEndMs) / (glowEndMs - mergeEndMs));
    const glowIntensity = 0.45 + Math.sin(glowRaw * Math.PI * 0.65) * 0.55;
    const backdropOpacity = 1 - easeInOutCubic(glowRaw);
    const pulse = 1 + Math.sin(glowRaw * Math.PI) * 0.08;
    const mergedS: GlyphPose = {
      dx: 0,
      lift: 0,
      scaleX: pulse,
      scaleY: pulse,
      rotation: 0,
      opacity: 1,
      shadowScale: 1,
      shadowOpacity: 0.62 * backdropOpacity,
    };

    return {
      phase: 'glow',
      splitT: 1,
      halfOffsetPx: halfSlideMax,
      flankOpacity: 0,
      seamGlow: 0,
      backdropOpacity,
      glowIntensity,
      leftS: hiddenS,
      rightS: hiddenS,
      mergedS,
      mergeBlend: 1,
      mergeRingT: 1,
      revealT: glowRaw,
    };
  }

  // Phase 6: Backdrop dissolved — split projectiles fly into the hero S gaps and ripple the page
  if (elapsedMs < totalDurationMs) {
    const flightProgress = clamp01((elapsedMs - glowEndMs) / (totalDurationMs - glowEndMs));
    return {
      phase: 'flight',
      splitT: 1,
      halfOffsetPx: halfSlideMax,
      flankOpacity: 0,
      seamGlow: 0,
      backdropOpacity: 0,
      glowIntensity: 0,
      leftS: hiddenS,
      rightS: hiddenS,
      mergedS: hiddenS,
      mergeBlend: 1,
      mergeRingT: 1,
      revealT: flightProgress,
    };
  }

  return {
    phase: 'done',
    splitT: 1,
    halfOffsetPx: halfSlideMax,
    flankOpacity: 0,
    seamGlow: 0,
    backdropOpacity: 0,
    glowIntensity: 0,
    leftS: hiddenS,
    rightS: hiddenS,
    mergedS: hiddenS,
    mergeBlend: 1,
    mergeRingT: 1,
    revealT: 1,
  };
}
