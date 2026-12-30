import { Component, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { evaluateIntroScene } from '../utils/darshanDance';
import type { GlyphPose } from '../utils/darshanDance';
import { buildHeroSnapshotCanvas } from '../utils/heroSnapshotCanvas';
import { INTRO_TIMELINE, INTRO_WORD } from '../utils/introConfig';
import {
  evaluateProjectile,
  evaluateRipple,
  PROJECTILE_CONFIGS,
} from '../utils/projectilePhysics';
import type { Point2D, ProjectileSample } from '../utils/projectilePhysics';
import {
  createWaterRippleController,
  evaluateWaterTimeline,
  updateSlowFrameCounter,
  WATER_CONFIG,
} from '../utils/waterRipple';
import type { RectBox, WaterRippleController } from '../utils/waterRipple';

interface IntroErrorBoundaryProps {
  onError: () => void;
  children: ReactNode;
}

interface IntroErrorBoundaryState {
  hasError: boolean;
}

class IntroErrorBoundary extends Component<IntroErrorBoundaryProps, IntroErrorBoundaryState> {
  state: IntroErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): IntroErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

type IntroPhase = 'hold' | 'split' | 'dance' | 'merge' | 'glow' | 'flight' | 'done';

interface WordMetrics {
  fontSize: number;
  font: string;
  ascent: number;
  baselineY: number;
  sVisualCenterY: number;
  darX: number;
  hanX: number;
  sWidth: number;
  halfSlideMax: number;
}

interface HeroTargetTypography {
  fontFamily: string;
  fontWeight: string;
  fontStyle: string;
  fontStretch: string;
  fontVariant: string;
  fontVariationSettings: string;
  fontOpticalSizing: string;
  fontKerning: string;
  fontFeatureSettings: string;
  fontSizePx: number;
  lineHeight: string;
  letterSpacing: string;
  textTransform: string;
  textRendering: string;
  color: string;
}

interface MeasuredTarget {
  /** Exact viewport bounding rect of the hidden hero `s` span */
  left: number;
  top: number;
  width: number;
  height: number;
  /** Center-bottom anchor used by the ballistic arc solver */
  anchor: Point2D;
  /** Ring center matching the visual middle of the glyph */
  ringOrigin: Point2D;
  /** Fixed max radius large enough to cover the farthest viewport corner */
  ringMaxRadiusPx: number;
}

function measureWord(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
): WordMetrics {
  const fontSize = Math.max(44, Math.min(136, Math.min(width * 0.145, height * 0.2)));
  const font = `700 ${fontSize}px "Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif`;

  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  const darMetrics = ctx.measureText('DAR');
  const darsMetrics = ctx.measureText('DARS');
  const fullMetrics = ctx.measureText(INTRO_WORD);
  ctx.restore();

  const darW = darMetrics.width;
  const darsW = darsMetrics.width;
  const sWidth = Math.max(fontSize * 0.45, darsW - darW);
  const sCenterOffset = darW + sWidth / 2;

  const centerX = width / 2;
  const wordLeftX = centerX - sCenterOffset;
  const ascent = fullMetrics.actualBoundingBoxAscent || fontSize * 0.72;
  const baselineY = height / 2 + ascent * 0.46;
  const sVisualCenterY = baselineY - ascent * 0.48;

  const maxSafeSlide = Math.max(70, width / 2 - fontSize * 0.9);
  const halfSlideMax = Math.min(maxSafeSlide, Math.max(88, Math.min(width * 0.23, fontSize * 2.15)));

  return {
    fontSize,
    font,
    ascent,
    baselineY,
    sVisualCenterY,
    darX: wordLeftX,
    hanX: wordLeftX + darsW,
    sWidth,
    halfSlideMax,
  };
}

function getViewportSize(): { width: number; height: number } {
  const vv = window.visualViewport;
  return {
    width: Math.max(1, vv ? vv.width : window.innerWidth),
    height: Math.max(1, vv ? vv.height : window.innerHeight),
  };
}

function readHeroTypography(gapEl: HTMLElement | null): HeroTargetTypography {
  const fallback: HeroTargetTypography = {
    fontFamily: '"Instrument Serif", Georgia, serif',
    fontWeight: '400',
    fontStyle: 'normal',
    fontStretch: 'normal',
    fontVariant: 'normal',
    fontVariationSettings: 'normal',
    fontOpticalSizing: 'auto',
    fontKerning: 'auto',
    fontFeatureSettings: 'normal',
    fontSizePx: 88,
    lineHeight: '0.98',
    letterSpacing: '-0.02em',
    textTransform: 'none',
    textRendering: 'auto',
    color: 'rgb(244, 244, 239)',
  };
  if (!gapEl) return fallback;
  const cs = window.getComputedStyle(gapEl);
  const family = cs.fontFamily || fallback.fontFamily;
  const isInstrumentSerif = /instrument\s+serif/i.test(family);
  return {
    fontFamily: family,
    fontWeight: isInstrumentSerif ? '400' : cs.fontWeight || fallback.fontWeight,
    fontStyle: cs.fontStyle || fallback.fontStyle,
    fontStretch: cs.fontStretch || fallback.fontStretch,
    fontVariant: cs.fontVariant || fallback.fontVariant,
    fontVariationSettings: cs.fontVariationSettings || fallback.fontVariationSettings,
    fontOpticalSizing: cs.fontOpticalSizing || fallback.fontOpticalSizing,
    fontKerning: cs.fontKerning || fallback.fontKerning,
    fontFeatureSettings: cs.fontFeatureSettings || fallback.fontFeatureSettings,
    fontSizePx: parseFloat(cs.fontSize) || fallback.fontSizePx,
    lineHeight: cs.lineHeight || fallback.lineHeight,
    letterSpacing: cs.letterSpacing || fallback.letterSpacing,
    textTransform: cs.textTransform || fallback.textTransform,
    textRendering: cs.textRendering || fallback.textRendering,
    color: cs.color || fallback.color,
  };
}

function measureGapTarget(
  gapEl: HTMLElement | null,
  fallback: Point2D,
  fontSizePx: number,
  viewportWidth: number,
  viewportHeight: number
): MeasuredTarget {
  const rect = gapEl ? gapEl.getBoundingClientRect() : null;
  const hasBox = rect !== null && rect.width > 0 && rect.height > 0;
  const width = hasBox ? rect.width : Math.max(12, fontSizePx * 0.52);
  const height = hasBox ? rect.height : Math.max(16, fontSizePx * 1.04);
  const left = hasBox ? rect.left : fallback.x - width / 2;
  const top = hasBox ? rect.top : fallback.y - height;
  const anchorX = left + width / 2;
  const anchorY = top + height;
  const ringOrigin: Point2D = {
    x: anchorX,
    y: top + height * 0.52,
  };
  const maxCornerDist = Math.hypot(
    Math.max(ringOrigin.x, viewportWidth - ringOrigin.x),
    Math.max(ringOrigin.y, viewportHeight - ringOrigin.y)
  );
  return {
    left,
    top,
    width,
    height,
    anchor: { x: anchorX, y: anchorY },
    ringOrigin,
    ringMaxRadiusPx: Math.max(320, maxCornerDist + 140),
  };
}

function paddedGapRect(target: MeasuredTarget): RectBox {
  return {
    left: target.left - 1,
    top: target.top - 2,
    width: target.width + 2,
    height: target.height + 4,
  };
}

function applyTypographyToProjectile(
  container: HTMLDivElement | null,
  upperEl: HTMLSpanElement | null,
  lowerEl: HTMLSpanElement | null,
  typo: HeroTargetTypography,
  target: MeasuredTarget
) {
  if (!container) return;
  container.style.fontSize = `${typo.fontSizePx}px`;
  container.style.lineHeight = typo.lineHeight;
  container.style.letterSpacing = typo.letterSpacing;
  container.style.textTransform = typo.textTransform;
  container.style.textRendering = typo.textRendering;
  container.style.fontSynthesis = 'none';
  container.style.width = `${target.width}px`;
  container.style.height = `${target.height}px`;
  if (lowerEl) {
    lowerEl.style.fontFamily = typo.fontFamily;
    lowerEl.style.fontWeight = typo.fontWeight;
    lowerEl.style.fontStyle = typo.fontStyle;
    lowerEl.style.fontStretch = typo.fontStretch;
    lowerEl.style.fontVariant = typo.fontVariant;
    lowerEl.style.fontVariationSettings = typo.fontVariationSettings;
    lowerEl.style.fontOpticalSizing = typo.fontOpticalSizing;
    lowerEl.style.fontKerning = typo.fontKerning;
    lowerEl.style.fontFeatureSettings = typo.fontFeatureSettings;
    lowerEl.style.fontSynthesis = 'none';
    lowerEl.style.color = typo.color;
  }
  if (upperEl) {
    // Launching uppercase S remains in Bricolage Grotesque 700 to match the intro word
    upperEl.style.fontFamily = '"Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif';
    upperEl.style.fontWeight = '700';
    upperEl.style.fontStyle = 'normal';
    upperEl.style.fontSynthesis = 'none';
    upperEl.style.color = '#c8ff00';
  }
}

function applyRingStaticSize(ringEl: HTMLDivElement | null, maxRadiusPx: number) {
  if (!ringEl) return;
  const diameter = Math.ceil(maxRadiusPx * 2);
  const next = `${diameter}px`;
  if (ringEl.style.width !== next) {
    ringEl.style.width = next;
    ringEl.style.height = next;
  }
}

function drawGroundShadow(
  ctx: CanvasRenderingContext2D,
  x: number,
  floorY: number,
  sWidth: number,
  fontSize: number,
  scale: number,
  opacity: number
) {
  if (opacity <= 0.01 || scale <= 0.05) return;
  const rx = Math.max(6, sWidth * 0.62 * scale);
  const ry = Math.max(2.5, fontSize * 0.09 * Math.max(0.45, scale));

  ctx.save();
  ctx.translate(x, floorY);
  ctx.scale(1, ry / rx);
  const grad = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
  grad.addColorStop(0, `rgba(0, 0, 0, ${(opacity * 0.85).toFixed(3)})`);
  grad.addColorStop(0.55, `rgba(0, 0, 0, ${(opacity * 0.42).toFixed(3)})`);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawDancingS(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  metrics: WordMetrics,
  pose: GlyphPose,
  color: string,
  tintColor?: string,
  tintAlpha?: number,
  glowIntensity = 0
) {
  if (pose.opacity <= 0.01) return;

  const x = centerX + pose.dx;
  const footY = metrics.baselineY - pose.lift;

  ctx.save();
  ctx.globalAlpha = pose.opacity;
  ctx.translate(x, footY);
  ctx.rotate(pose.rotation);
  ctx.scale(pose.scaleX, pose.scaleY);

  ctx.font = metrics.font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  if (glowIntensity > 0.02) {
    const auraY = -metrics.ascent * 0.48;
    const outerR = metrics.fontSize * (1.05 + glowIntensity * 0.6);
    const outerAura = ctx.createRadialGradient(0, auraY, metrics.fontSize * 0.1, 0, auraY, outerR);
    outerAura.addColorStop(0, `rgba(200, 255, 0, ${(glowIntensity * 0.52).toFixed(3)})`);
    outerAura.addColorStop(0.36, `rgba(200, 255, 0, ${(glowIntensity * 0.2).toFixed(3)})`);
    outerAura.addColorStop(1, 'rgba(200, 255, 0, 0)');
    ctx.fillStyle = outerAura;
    ctx.beginPath();
    ctx.arc(0, auraY, outerR, 0, Math.PI * 2);
    ctx.fill();

    const innerR = metrics.fontSize * (0.5 + glowIntensity * 0.18);
    const innerAura = ctx.createRadialGradient(0, auraY, 2, 0, auraY, innerR);
    innerAura.addColorStop(0, `rgba(235, 255, 160, ${(glowIntensity * 0.48).toFixed(3)})`);
    innerAura.addColorStop(1, 'rgba(200, 255, 0, 0)');
    ctx.fillStyle = innerAura;
    ctx.beginPath();
    ctx.arc(0, auraY, innerR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = color;
  ctx.fillText('S', 0, 0);

  if (tintColor && tintAlpha && tintAlpha > 0.01) {
    ctx.globalAlpha = pose.opacity * tintAlpha;
    ctx.fillStyle = tintColor;
    ctx.fillText('S', 0, 0);
  }

  ctx.restore();
}

export interface CinematicIntroProps {
  onComplete: () => void;
  pageRef?: RefObject<HTMLDivElement | null>;
  gap1Ref?: RefObject<HTMLSpanElement | null>;
  gap2Ref?: RefObject<HTMLSpanElement | null>;
}

function DarshanSplitIntro({ onComplete, pageRef, gap1Ref, gap2Ref }: CinematicIntroProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const waterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageBgRef = useRef<HTMLDivElement | null>(null);
  const curtainLeftRef = useRef<HTMLDivElement | null>(null);
  const curtainRightRef = useRef<HTMLDivElement | null>(null);
  const proj1Ref = useRef<HTMLDivElement | null>(null);
  const proj1UpperRef = useRef<HTMLSpanElement | null>(null);
  const proj1LowerRef = useRef<HTMLSpanElement | null>(null);
  const proj2Ref = useRef<HTMLDivElement | null>(null);
  const proj2UpperRef = useRef<HTMLSpanElement | null>(null);
  const proj2LowerRef = useRef<HTMLSpanElement | null>(null);
  const ring1Ref = useRef<HTMLDivElement | null>(null);
  const ring2Ref = useRef<HTMLDivElement | null>(null);
  const waterControllerRef = useRef<WaterRippleController | null>(null);

  const completedRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const failsafeRef = useRef<number | null>(null);
  const [phase, setPhase] = useState<IntroPhase>('hold');

  const setBackgroundPaused = useCallback(
    (paused: boolean) => {
      const pageEl = pageRef?.current;
      if (!pageEl) return;
      pageEl.classList.toggle('intro-ripple-paused', paused);
    },
    [pageRef]
  );

  const revealRealHeroGaps = useCallback(() => {
    if (gap1Ref?.current) gap1Ref.current.style.visibility = 'visible';
    if (gap2Ref?.current) gap2Ref.current.style.visibility = 'visible';
    if (proj1Ref.current) {
      proj1Ref.current.style.opacity = '0';
      proj1Ref.current.style.visibility = 'hidden';
    }
    if (proj2Ref.current) {
      proj2Ref.current.style.opacity = '0';
      proj2Ref.current.style.visibility = 'hidden';
    }
  }, [gap1Ref, gap2Ref]);

  const hideRings = useCallback(() => {
    if (ring1Ref.current) ring1Ref.current.style.opacity = '0';
    if (ring2Ref.current) ring2Ref.current.style.opacity = '0';
  }, []);

  const destroyWater = useCallback(() => {
    if (waterControllerRef.current) {
      waterControllerRef.current.dispose();
      waterControllerRef.current = null;
    }
    if (waterCanvasRef.current) {
      waterCanvasRef.current.style.opacity = '0';
      waterCanvasRef.current.style.visibility = 'hidden';
    }
  }, []);

  const finish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    // Reveal the real hero S spans and remove flying glyphs/water/rings in the same frame
    revealRealHeroGaps();
    hideRings();
    destroyWater();
    setBackgroundPaused(false);
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (failsafeRef.current !== null) {
      window.clearTimeout(failsafeRef.current);
      failsafeRef.current = null;
    }
    setPhase('done');
    onComplete();
  }, [destroyWater, hideRings, onComplete, revealRealHeroGaps, setBackgroundPaused]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        finish();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [finish]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      finish();
      return undefined;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      finish();
      return undefined;
    }

    const impact1Ms =
      INTRO_TIMELINE.glowEndMs +
      PROJECTILE_CONFIGS[0].launchDelayMs +
      PROJECTILE_CONFIGS[0].flightDurationMs;
    const impact2Ms =
      INTRO_TIMELINE.glowEndMs +
      PROJECTILE_CONFIGS[1].launchDelayMs +
      PROJECTILE_CONFIGS[1].flightDurationMs;
    const waterEndMs = impact1Ms + WATER_CONFIG.durationMs;

    failsafeRef.current = window.setTimeout(() => {
      finish();
    }, waterEndMs + 3500);

    let cancelled = false;
    let { width, height } = getViewportSize();
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let metrics = measureWord(ctx, width, height);
    let lastReportedPhase: IntroPhase = 'hold';
    let heroTypo = readHeroTypography(gap1Ref?.current ?? null);
    let target1: MeasuredTarget = measureGapTarget(
      gap1Ref?.current ?? null,
      { x: width * 0.24, y: height * 0.3 },
      heroTypo.fontSizePx,
      width,
      height
    );
    let target2: MeasuredTarget = measureGapTarget(
      gap2Ref?.current ?? null,
      { x: width * 0.44, y: height * 0.3 },
      heroTypo.fontSizePx,
      width,
      height
    );
    let startPoint: Point2D = { x: width / 2, y: metrics.baselineY };

    const updateMeasurements = () => {
      const vp = getViewportSize();
      width = vp.width;
      height = vp.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      metrics = measureWord(ctx, width, height);
      heroTypo = readHeroTypography(gap1Ref?.current ?? null);

      target1 = measureGapTarget(
        gap1Ref?.current ?? null,
        { x: width * 0.24, y: height * 0.3 },
        heroTypo.fontSizePx,
        width,
        height
      );
      target2 = measureGapTarget(
        gap2Ref?.current ?? null,
        { x: width * 0.44, y: height * 0.3 },
        heroTypo.fontSizePx,
        width,
        height
      );

      applyTypographyToProjectile(
        proj1Ref.current,
        proj1UpperRef.current,
        proj1LowerRef.current,
        heroTypo,
        target1
      );
      applyTypographyToProjectile(
        proj2Ref.current,
        proj2UpperRef.current,
        proj2LowerRef.current,
        heroTypo,
        target2
      );
      applyRingStaticSize(ring1Ref.current, target1.ringMaxRadiusPx);
      applyRingStaticSize(ring2Ref.current, target2.ringMaxRadiusPx);

      startPoint = {
        x: width / 2,
        y: metrics.baselineY,
      };
    };

    let lastSnapshotW = 0;
    let lastSnapshotH = 0;
    let useTwoRingFallback = false;
    let slowFrameCount = 0;
    let waterWarmupDone = false;
    let lastWaterFrameTs = 0;

    // Cached foreground layer (header + headline + buttons) composited live over moving ribbons
    let fgSnapshotCanvas: HTMLCanvasElement | null = null;
    let compositeCanvas: HTMLCanvasElement | null = null;
    let compositeCtx: CanvasRenderingContext2D | null = null;
    let bgCssColor = '#09090b';
    let liveHeroBgCanvas: HTMLCanvasElement | null = null;
    let liveHeroBgRect: { left: number; top: number; width: number; height: number } | null = null;

    const rebuildCompositeLayers = (pageEl: HTMLElement) => {
      const fg = buildHeroSnapshotCanvas(pageEl, width, height, { excludeHeroCanvas: true });
      fgSnapshotCanvas = fg.canvas;
      const [r, g, b] = fg.bgColorRgb;
      bgCssColor = `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;

      if (!compositeCanvas) {
        compositeCanvas = document.createElement('canvas');
      }
      compositeCanvas.width = fg.canvas.width;
      compositeCanvas.height = fg.canvas.height;
      compositeCtx = compositeCanvas.getContext('2d', { alpha: false });

      liveHeroBgCanvas = pageEl.querySelector('.hero-topo-canvas');
      if (liveHeroBgCanvas) {
        const rect = liveHeroBgCanvas.getBoundingClientRect();
        liveHeroBgRect = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
      } else {
        liveHeroBgRect = null;
      }

      lastSnapshotW = Math.round(width);
      lastSnapshotH = Math.round(height);
      return fg.bgColorRgb;
    };

    const drawCompositeFrame = () => {
      if (!compositeCanvas || !compositeCtx || !fgSnapshotCanvas) return null;
      const cw = compositeCanvas.width;
      const ch = compositeCanvas.height;
      const dprX = cw / Math.max(1, width);
      const dprY = ch / Math.max(1, height);

      compositeCtx.fillStyle = bgCssColor;
      compositeCtx.fillRect(0, 0, cw, ch);

      if (
        liveHeroBgCanvas &&
        liveHeroBgRect &&
        liveHeroBgCanvas.width > 0 &&
        liveHeroBgCanvas.height > 0
      ) {
        try {
          compositeCtx.drawImage(
            liveHeroBgCanvas,
            liveHeroBgRect.left * dprX,
            liveHeroBgRect.top * dprY,
            liveHeroBgRect.width * dprX,
            liveHeroBgRect.height * dprY
          );
        } catch {
          // Ignore transient unready canvas
        }
      }

      compositeCtx.drawImage(fgSnapshotCanvas, 0, 0, cw, ch);
      return compositeCanvas;
    };

    const triggerTwoRingFallback = () => {
      if (useTwoRingFallback) return;
      useTwoRingFallback = true;
      destroyWater();
      if (waterCanvasRef.current) {
        waterCanvasRef.current.dataset.mode = 'fallback';
      }
    };

    const prepareWaterEffect = () => {
      const pageEl = pageRef?.current;
      const waterCanvas = waterCanvasRef.current;
      if (!pageEl || !waterCanvas) {
        triggerTwoRingFallback();
        return;
      }
      try {
        const bgColorRgb = rebuildCompositeLayers(pageEl);
        const initialFrame = drawCompositeFrame();
        if (!initialFrame) {
          triggerTwoRingFallback();
          return;
        }
        const controller = createWaterRippleController(
          waterCanvas,
          initialFrame,
          width,
          height,
          bgColorRgb,
          triggerTwoRingFallback
        );
        if (!controller) {
          triggerTwoRingFallback();
          return;
        }
        waterControllerRef.current = controller;
        waterCanvas.dataset.mode = 'webgl';
      } catch {
        triggerTwoRingFallback();
      }
    };

    const handleViewportChange = () => {
      if (cancelled || completedRef.current) return;
      updateMeasurements();
      const ctrl = waterControllerRef.current;
      const pageEl = pageRef?.current;
      const nextW = Math.round(width);
      const nextH = Math.round(height);
      if (
        ctrl &&
        ctrl.isValid &&
        pageEl &&
        (Math.abs(nextW - lastSnapshotW) > 1 || Math.abs(nextH - lastSnapshotH) > 1)
      ) {
        try {
          rebuildCompositeLayers(pageEl);
          const nextFrame = drawCompositeFrame();
          ctrl.resize(width, height, nextFrame ?? undefined);
        } catch {
          triggerTwoRingFallback();
        }
      }
    };

    const renderProjectile = (
      container: HTMLDivElement | null,
      upperEl: HTMLSpanElement | null,
      lowerEl: HTMLSpanElement | null,
      gapEl: HTMLSpanElement | null,
      target: MeasuredTarget,
      sample: ProjectileSample,
      visible: boolean
    ) => {
      if (!container || !upperEl || !lowerEl) return;
      if (!visible) {
        container.style.opacity = '0';
        return;
      }

      if (sample.stage === 'settled') {
        // Same-frame handoff: show exact real DOM hero `s` and hide flying glyph together
        if (gapEl) gapEl.style.visibility = 'visible';
        container.style.opacity = '0';
        container.style.visibility = 'hidden';
        return;
      }

      if (gapEl && gapEl.style.visibility === 'visible') {
        gapEl.style.visibility = 'hidden';
      }

      const sx = sample.sizeScale * sample.scaleX;
      const sy = sample.sizeScale * sample.scaleY;
      const x = sample.x - target.width / 2;
      const y = sample.y - target.height;

      container.style.visibility = 'visible';
      container.style.opacity = '1';
      container.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(
        2
      )}px, 0) rotate(${sample.rotation.toFixed(4)}rad) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

      upperEl.style.opacity = (1 - sample.lowercaseMix).toFixed(3);
      lowerEl.style.opacity = sample.lowercaseMix.toFixed(3);
    };

    const renderRing = (
      ringEl: HTMLDivElement | null,
      origin: Point2D,
      maxRadiusPx: number,
      radiusPx: number,
      strength: number,
      active: boolean
    ) => {
      if (!ringEl) return;
      if (!active || strength <= 0.008) {
        ringEl.style.opacity = '0';
        return;
      }
      const scale = Math.max(0.015, Math.min(1, radiusPx / Math.max(1, maxRadiusPx)));
      const tx = origin.x - maxRadiusPx;
      const ty = origin.y - maxRadiusPx;
      ringEl.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(
        2
      )}px, 0) scale(${scale.toFixed(4)})`;
      ringEl.style.opacity = (strength * 0.78).toFixed(3);
    };

    const startAnimation = () => {
      if (cancelled || completedRef.current) return;

      // Reset failsafe relative to actual post-font animation start
      if (failsafeRef.current !== null) {
        window.clearTimeout(failsafeRef.current);
      }
      failsafeRef.current = window.setTimeout(() => {
        finish();
      }, waterEndMs + 1200);

      updateMeasurements();
      // Compile WebGL 1 shader and upload hero snapshot texture once before animation starts
      prepareWaterEffect();

      window.addEventListener('resize', handleViewportChange);
      window.addEventListener('orientationchange', handleViewportChange);
      const vv = window.visualViewport;
      if (vv) {
        vv.addEventListener('resize', handleViewportChange);
        vv.addEventListener('scroll', handleViewportChange);
      }

      const setPhaseSafe = (next: IntroPhase) => {
        if (lastReportedPhase !== next) {
          lastReportedPhase = next;
          setPhase(next);
        }
      };

      const startTs = performance.now();
      let canvasClearedForFlight = false;

      const tick = (now: number) => {
        if (cancelled || completedRef.current) return;
        const elapsedMs = Math.max(0, now - startTs);
        const rawScene = evaluateIntroScene(elapsedMs, metrics.fontSize, metrics.halfSlideMax);
        const endMs = useTwoRingFallback ? Math.max(INTRO_TIMELINE.totalDurationMs, waterEndMs) : waterEndMs;
        if (elapsedMs >= endMs) {
          finish();
          return;
        }
        const scene = rawScene.phase === 'done' ? { ...rawScene, phase: 'flight' as const } : rawScene;
        setPhaseSafe(scene.phase);

        const centerX = width / 2;
        const floorY = metrics.baselineY + Math.max(3, metrics.fontSize * 0.04);

        // GPU-composited stage backdrop & split curtains (zero full-screen canvas fillRect)
        const stageBg = stageBgRef.current;
        if (stageBg) {
          stageBg.style.opacity = scene.backdropOpacity > 0.005 ? scene.backdropOpacity.toFixed(3) : '0';
          stageBg.style.setProperty('--hold-vignette', scene.splitT > 0.001 ? '0' : '1');
        }

        const curtainLeft = curtainLeftRef.current;
        const curtainRight = curtainRightRef.current;
        const showCurtains =
          scene.backdropOpacity > 0.005 && scene.splitT > 0.001 && scene.phase !== 'glow';
        if (curtainLeft && curtainRight) {
          if (showCurtains) {
            const panelAlpha = scene.phase === 'merge' ? 1 - scene.mergeRingT * 0.45 : 1;
            const cOp = (scene.backdropOpacity * panelAlpha).toFixed(3);
            curtainLeft.style.opacity = cOp;
            curtainRight.style.opacity = cOp;
            curtainLeft.style.transform = `translate3d(${(-scene.halfOffsetPx).toFixed(2)}px, 0, 0)`;
            curtainRight.style.transform = `translate3d(${scene.halfOffsetPx.toFixed(2)}px, 0, 0)`;
          } else {
            curtainLeft.style.opacity = '0';
            curtainRight.style.opacity = '0';
          }
        }

        // Only repaint canvas during active glyph phases; clear once on entering flight
        if (scene.phase === 'flight') {
          if (!canvasClearedForFlight) {
            ctx.save();
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, width, height);
            ctx.restore();
            canvasClearedForFlight = true;
          }
        } else {
          canvasClearedForFlight = false;
          ctx.save();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.globalCompositeOperation = 'source-over';
          ctx.clearRect(0, 0, width, height);

          if (scene.backdropOpacity > 0.005) {
            ctx.save();
            ctx.globalAlpha = scene.backdropOpacity;

            if (scene.splitT > 0.05 && scene.phase !== 'glow') {
              const floorAlpha = Math.min(1, scene.splitT) * (scene.phase === 'merge' ? 0.55 : 0.85);
              const floorGrad = ctx.createLinearGradient(
                0,
                floorY - 2,
                0,
                floorY + metrics.fontSize * 0.45
              );
              floorGrad.addColorStop(0, `rgba(244, 244, 239, ${(0.045 * floorAlpha).toFixed(3)})`);
              floorGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
              ctx.fillStyle = floorGrad;
              ctx.fillRect(0, floorY - 1, width, metrics.fontSize * 0.48);
            }

            if (scene.seamGlow > 0.01) {
              const seamGrad = ctx.createLinearGradient(0, height * 0.12, 0, height * 0.88);
              seamGrad.addColorStop(0, 'rgba(200, 255, 0, 0)');
              seamGrad.addColorStop(0.5, `rgba(200, 255, 0, ${(scene.seamGlow * 0.72).toFixed(3)})`);
              seamGrad.addColorStop(1, 'rgba(200, 255, 0, 0)');
              ctx.fillStyle = seamGrad;
              ctx.fillRect(centerX - 0.75, height * 0.12, 1.5, height * 0.76);
            }

            if (scene.flankOpacity > 0.01) {
              ctx.save();
              ctx.globalAlpha = scene.backdropOpacity * scene.flankOpacity;
              ctx.font = metrics.font;
              ctx.textAlign = 'left';
              ctx.textBaseline = 'alphabetic';
              ctx.fillStyle = '#f4f4ef';
              ctx.fillText('DAR', metrics.darX - scene.halfOffsetPx, metrics.baselineY);
              ctx.fillText('HAN', metrics.hanX + scene.halfOffsetPx, metrics.baselineY);
              ctx.restore();
            }

            ctx.restore();
          }

          if (scene.phase === 'split' || scene.phase === 'dance') {
            drawGroundShadow(
              ctx,
              centerX + scene.leftS.dx,
              floorY,
              metrics.sWidth,
              metrics.fontSize,
              scene.leftS.shadowScale,
              scene.leftS.shadowOpacity
            );
            drawGroundShadow(
              ctx,
              centerX + scene.rightS.dx,
              floorY,
              metrics.sWidth,
              metrics.fontSize,
              scene.rightS.shadowScale,
              scene.rightS.shadowOpacity
            );
          } else if (scene.phase === 'merge' || scene.phase === 'glow') {
            drawGroundShadow(
              ctx,
              centerX + scene.mergedS.dx,
              floorY,
              metrics.sWidth,
              metrics.fontSize,
              scene.mergedS.shadowScale,
              scene.mergedS.shadowOpacity
            );
          }

          if (scene.mergeRingT > 0.005 && scene.mergeRingT < 0.995) {
            const ringR = metrics.fontSize * (0.42 + scene.mergeRingT * 1.45);
            const ringAlpha = (1 - scene.mergeRingT) * 0.58;
            ctx.save();
            ctx.strokeStyle = `rgba(200, 255, 0, ${ringAlpha.toFixed(3)})`;
            ctx.lineWidth = Math.max(1, 3 * (1 - scene.mergeRingT));
            ctx.beginPath();
            ctx.arc(centerX, metrics.sVisualCenterY, ringR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          if (scene.phase === 'hold') {
            drawDancingS(ctx, centerX, metrics, scene.mergedS, '#f4f4ef');
          } else if (scene.phase === 'split' || scene.phase === 'dance') {
            const rightTintAlpha = scene.phase === 'split' ? scene.splitT : 1;
            drawDancingS(ctx, centerX, metrics, scene.leftS, '#f4f4ef');
            drawDancingS(ctx, centerX, metrics, scene.rightS, '#f4f4ef', '#c8ff00', rightTintAlpha);
          } else if (scene.phase === 'merge') {
            if (scene.leftS.opacity > 0.01) {
              drawDancingS(ctx, centerX, metrics, scene.leftS, '#f4f4ef');
            }
            if (scene.rightS.opacity > 0.01) {
              drawDancingS(ctx, centerX, metrics, scene.rightS, '#c8ff00');
            }
            if (scene.mergedS.opacity > 0.01) {
              const limeFlash = Math.max(0, 1 - scene.mergeRingT * 1.6);
              drawDancingS(
                ctx,
                centerX,
                metrics,
                scene.mergedS,
                '#f4f4ef',
                '#c8ff00',
                limeFlash * 0.72,
                scene.glowIntensity
              );
            }
          } else if (scene.phase === 'glow') {
            drawDancingS(
              ctx,
              centerX,
              metrics,
              scene.mergedS,
              '#f4f4ef',
              '#c8ff00',
              scene.glowIntensity * 0.48,
              scene.glowIntensity
            );
          }

          ctx.restore();
        }

        // Phase 6: Pure DOM flying S glyphs + WebGL 1 realistic water (or two-ring fallback)
        if (scene.phase === 'flight') {
          const startScale = metrics.fontSize / Math.max(12, heroTypo.fontSizePx);
          const p1 = evaluateProjectile(
            elapsedMs,
            PROJECTILE_CONFIGS[0],
            startPoint,
            target1.anchor,
            startScale,
            heroTypo.fontSizePx
          );
          const p2 = evaluateProjectile(
            elapsedMs,
            PROJECTILE_CONFIGS[1],
            startPoint,
            target2.anchor,
            startScale,
            heroTypo.fontSizePx
          );

          renderProjectile(
            proj1Ref.current,
            proj1UpperRef.current,
            proj1LowerRef.current,
            gap1Ref?.current ?? null,
            target1,
            p1,
            true
          );
          renderProjectile(
            proj2Ref.current,
            proj2UpperRef.current,
            proj2LowerRef.current,
            gap2Ref?.current ?? null,
            target2,
            p2,
            true
          );

          const waterCtrl = waterControllerRef.current;
          const waterCanvas = waterCanvasRef.current;
          const waterTimeline = evaluateWaterTimeline(elapsedMs - impact1Ms);

          if (!useTwoRingFallback && waterCtrl && waterCtrl.isValid && waterCanvas) {
            hideRings();
            if (waterTimeline.active) {
              if (lastWaterFrameTs > 0) {
                const slow = updateSlowFrameCounter(
                  slowFrameCount,
                  now - lastWaterFrameTs,
                  !waterWarmupDone
                );
                slowFrameCount = slow.count;
                waterWarmupDone = true;
                if (slow.shouldFallback) {
                  triggerTwoRingFallback();
                }
              } else {
                waterWarmupDone = false;
              }
              lastWaterFrameTs = now;

              if (!useTwoRingFallback && waterCtrl.isValid) {
                setBackgroundPaused(true);
                const liveComposite = drawCompositeFrame();
                if (liveComposite) {
                  waterCtrl.updateTexture(liveComposite);
                }
                waterCanvas.style.visibility = 'visible';
                waterCanvas.style.opacity = waterTimeline.overlayOpacity.toFixed(3);
                waterCtrl.render({
                  src1: target1.ringOrigin,
                  src2: target2.ringOrigin,
                  t1Sec: (elapsedMs - impact1Ms) / 1000,
                  t2Sec: (elapsedMs - impact2Ms) / 1000,
                  ease: waterTimeline.ease,
                  gap1Rect: paddedGapRect(target1),
                  gap2Rect: paddedGapRect(target2),
                  gap1Mask: p1.stage !== 'settled',
                  gap2Mask: p2.stage !== 'settled',
                });
              }
            } else {
              waterCanvas.style.opacity = '0';
              waterCanvas.style.visibility = 'hidden';
              setBackgroundPaused(false);
            }
          }

          if (useTwoRingFallback || !waterCtrl || !waterCtrl.isValid) {
            const r1 = evaluateRipple(
              elapsedMs,
              PROJECTILE_CONFIGS[0],
              target1.ringOrigin,
              width,
              height
            );
            const r2 = evaluateRipple(
              elapsedMs,
              PROJECTILE_CONFIGS[1],
              target2.ringOrigin,
              width,
              height
            );

            const r1Active = r1.active && r1.strength > 0.008;
            const r2Active = r2.active && r2.strength > 0.008;

            // Pause backdrop-filter and background CSS animations while either ring expands
            setBackgroundPaused(r1Active || r2Active);

            renderRing(
              ring1Ref.current,
              target1.ringOrigin,
              target1.ringMaxRadiusPx,
              r1.radiusPx,
              r1.strength,
              r1Active
            );
            renderRing(
              ring2Ref.current,
              target2.ringOrigin,
              target2.ringMaxRadiusPx,
              r2.radiusPx,
              r2.strength,
              r2Active
            );
          }
        } else {
          setBackgroundPaused(false);
          hideRings();
          if (waterCanvasRef.current) {
            waterCanvasRef.current.style.opacity = '0';
            waterCanvasRef.current.style.visibility = 'hidden';
          }
          if (proj1Ref.current) proj1Ref.current.style.opacity = '0';
          if (proj2Ref.current) proj2Ref.current.style.opacity = '0';
        }

        rafRef.current = window.requestAnimationFrame(tick);
      };

      rafRef.current = window.requestAnimationFrame(tick);

      return () => {
        window.removeEventListener('resize', handleViewportChange);
        window.removeEventListener('orientationchange', handleViewportChange);
        if (vv) {
          vv.removeEventListener('resize', handleViewportChange);
          vv.removeEventListener('scroll', handleViewportChange);
        }
      };
    };

    let started = false;
    let removeListeners: (() => void) | undefined;
    const kickOff = () => {
      if (started || cancelled) return;
      started = true;
      removeListeners = startAnimation();
    };

    // Stage backdrop is rendered immediately by GPU-composited .intro-stage-bg while awaiting fonts

    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      const preloadTasks =
        typeof document.fonts.load === 'function'
          ? [
              document.fonts.load('700 72px "Bricolage Grotesque"'),
              document.fonts.load('400 72px "Instrument Serif"'),
              document.fonts.load('italic 400 72px "Instrument Serif"'),
              document.fonts.load('400 16px "Geist"'),
              document.fonts.load('400 13px "JetBrains Mono"'),
            ]
          : [];
      const fontTimeout = window.setTimeout(kickOff, 1800);
      Promise.allSettled(preloadTasks)
        .then(() => document.fonts.ready)
        .then(() => {
          window.clearTimeout(fontTimeout);
          kickOff();
        })
        .catch(() => {
          window.clearTimeout(fontTimeout);
          kickOff();
        });
    } else {
      kickOff();
    }

    return () => {
      cancelled = true;
      revealRealHeroGaps();
      hideRings();
      destroyWater();
      setBackgroundPaused(false);
      if (removeListeners) removeListeners();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (failsafeRef.current !== null) {
        window.clearTimeout(failsafeRef.current);
        failsafeRef.current = null;
      }
    };
  }, [destroyWater, finish, gap1Ref, gap2Ref, hideRings, pageRef, revealRealHeroGaps, setBackgroundPaused]);

  return (
    <div
      className="intro-overlay"
      data-testid="cinematic-intro"
      data-phase={phase}
      role="dialog"
      aria-modal="true"
      aria-label="Intro animation for Darshan Bansal"
    >
      <div ref={stageBgRef} className="intro-stage-bg" aria-hidden="true" />
      <div
        ref={curtainLeftRef}
        className="intro-curtain intro-curtain-left"
        aria-hidden="true"
      />
      <div
        ref={curtainRightRef}
        className="intro-curtain intro-curtain-right"
        aria-hidden="true"
      />
      <canvas ref={canvasRef} className="intro-canvas" aria-hidden="true" />
      <canvas
        ref={waterCanvasRef}
        className="intro-water-canvas"
        data-testid="intro-water-canvas"
        aria-hidden="true"
      />

      <div
        ref={ring1Ref}
        className="intro-ring"
        data-testid="intro-ring-1"
        aria-hidden="true"
      />
      <div
        ref={ring2Ref}
        className="intro-ring"
        data-testid="intro-ring-2"
        aria-hidden="true"
      />

      <div
        ref={proj1Ref}
        className="intro-projectile"
        data-testid="intro-projectile-1"
        aria-hidden="true"
      >
        <span ref={proj1UpperRef} className="intro-projectile-glyph intro-projectile-upper">
          S
        </span>
        <span ref={proj1LowerRef} className="intro-projectile-glyph intro-projectile-lower">
          s
        </span>
      </div>

      <div
        ref={proj2Ref}
        className="intro-projectile"
        data-testid="intro-projectile-2"
        aria-hidden="true"
      >
        <span ref={proj2UpperRef} className="intro-projectile-glyph intro-projectile-upper">
          S
        </span>
        <span ref={proj2LowerRef} className="intro-projectile-glyph intro-projectile-lower">
          s
        </span>
      </div>

      <button
        type="button"
        className="intro-skip"
        onClick={finish}
        data-testid="intro-skip-button"
      >
        Skip
      </button>
    </div>
  );
}

export function CinematicIntro(props: CinematicIntroProps) {
  return (
    <IntroErrorBoundary onError={props.onComplete}>
      <DarshanSplitIntro {...props} />
    </IntroErrorBoundary>
  );
}
