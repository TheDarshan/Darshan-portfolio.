import { Component, useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode, RefObject } from 'react';
import { evaluateIntroScene } from '../utils/darshanDance';
import type { GlyphPose } from '../utils/darshanDance';
import { INTRO_TIMELINE, INTRO_WORD } from '../utils/introConfig';
import {
  evaluateProjectile,
  evaluateRipple,
  PROJECTILE_CONFIGS,
} from '../utils/projectilePhysics';
import type { Point2D } from '../utils/projectilePhysics';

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
  fontSizePx: number;
  lineHeight: string;
  letterSpacing: string;
  color: string;
  colorRgb: [number, number, number];
  baselineFromBottomPx: number;
}

interface WaterDropAssets {
  /** Pre-rendered 2D radial water-wave normal map data URL (computed once) */
  normalMapUrl: string;
  /** Matching subtle physical crest highlight / trough shadow sheen canvas */
  sheenCanvas: HTMLCanvasElement;
}

const LIME_RGB: [number, number, number] = [200, 255, 0];
const WATER_MAP_SIZE = 192;

/**
 * Generates a single reusable multi-crest liquid water-drop normal map (R=dx, G=dy)
 * plus a faint specular highlight/trough shading canvas representing light catching
 * the curved slopes of real water waves — with zero harsh rings or fake neon bloom.
 */
function buildWaterDropAssets(): WaterDropAssets | null {
  const normalCanvas = document.createElement('canvas');
  normalCanvas.width = WATER_MAP_SIZE;
  normalCanvas.height = WATER_MAP_SIZE;
  const nCtx = normalCanvas.getContext('2d');

  const sheenCanvas = document.createElement('canvas');
  sheenCanvas.width = WATER_MAP_SIZE;
  sheenCanvas.height = WATER_MAP_SIZE;
  const sCtx = sheenCanvas.getContext('2d');

  if (!nCtx || !sCtx) return null;

  const nImg = nCtx.createImageData(WATER_MAP_SIZE, WATER_MAP_SIZE);
  const sImg = sCtx.createImageData(WATER_MAP_SIZE, WATER_MAP_SIZE);
  const half = WATER_MAP_SIZE / 2;

  // Normalized light direction (soft overhead-left water glint)
  const lx = -0.52;
  const ly = -0.68;

  for (let y = 0; y < WATER_MAP_SIZE; y += 1) {
    for (let x = 0; x < WATER_MAP_SIZE; x += 1) {
      const dx = (x + 0.5 - half) / half;
      const dy = (y + 0.5 - half) / half;
      const d = Math.hypot(dx, dy);

      let slope = 0;
      let ux = 0;
      let uy = 0;

      // Multi-crest damped liquid wave packet inside the normalized disc [0.16 .. 0.98]
      if (d > 0.002 && d < 0.98) {
        const frontDist = 0.98 - d;
        const frontEnv = frontDist < 0.16 ? Math.pow(Math.sin((frontDist / 0.16) * Math.PI * 0.5), 2) : 1;
        const tailRise = d < 0.34 ? Math.pow(Math.max(0, Math.sin(((d - 0.14) / 0.2) * Math.PI * 0.5)), 2) : 1;
        const tailDecay = Math.exp(-Math.max(0, 0.86 - d) * 3.15);
        const env = d > 0.14 ? frontEnv * tailRise * tailDecay : 0;

        // Smooth concentric physical slope dh/dr (~2.6 lush ripples fading naturally inward)
        slope = Math.cos((0.92 - d) * 19.5) * env;
        ux = dx / d;
        uy = dy / d;
      }

      const idx = (y * WATER_MAP_SIZE + x) * 4;
      // Normal map centered strictly on neutral gray (128, 128)
      nImg.data[idx] = Math.max(0, Math.min(255, Math.round(128 + ux * slope * 124)));
      nImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + uy * slope * 124)));
      nImg.data[idx + 2] = 128;
      nImg.data[idx + 3] = 255;

      // Whisper-subtle directional water specular crest & dark trough shadow
      const lightDot = (ux * lx + uy * ly) * slope;
      if (lightDot > 0.04) {
        const spec = Math.min(1, Math.pow(lightDot, 1.4));
        sImg.data[idx] = 240;
        sImg.data[idx + 1] = 246;
        sImg.data[idx + 2] = 242;
        sImg.data[idx + 3] = Math.round(spec * 46);
      } else if (lightDot < -0.04) {
        const trough = Math.min(1, Math.pow(-lightDot, 1.25));
        sImg.data[idx] = 0;
        sImg.data[idx + 1] = 0;
        sImg.data[idx + 2] = 4;
        sImg.data[idx + 3] = Math.round(trough * 62);
      } else {
        sImg.data[idx + 3] = 0;
      }
    }
  }

  nCtx.putImageData(nImg, 0, 0);
  sCtx.putImageData(sImg, 0, 0);

  return {
    normalMapUrl: normalCanvas.toDataURL('image/png'),
    sheenCanvas,
  };
}

function parseRgb(color: string): [number, number, number] {
  const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  if (!match) return [244, 244, 239];
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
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

function readHeroTypography(gapEl: HTMLElement | null): HeroTargetTypography {
  const fallback: HeroTargetTypography = {
    fontFamily: '"Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif',
    fontWeight: '700',
    fontSizePx: 72,
    lineHeight: '1.04',
    letterSpacing: '-0.035em',
    color: 'rgb(244, 244, 239)',
    colorRgb: [244, 244, 239],
    baselineFromBottomPx: 72 * 0.14,
  };
  if (!gapEl) return fallback;
  const cs = window.getComputedStyle(gapEl);
  const fontSizePx = parseFloat(cs.fontSize) || 72;
  return {
    fontFamily: cs.fontFamily || fallback.fontFamily,
    fontWeight: cs.fontWeight || '700',
    fontSizePx,
    lineHeight: cs.lineHeight || fallback.lineHeight,
    letterSpacing: cs.letterSpacing || fallback.letterSpacing,
    color: cs.color || fallback.color,
    colorRgb: parseRgb(cs.color || fallback.color),
    baselineFromBottomPx: fontSizePx * 0.14,
  };
}

function measureGapTarget(gapEl: HTMLElement | null, fallback: Point2D): Point2D {
  if (!gapEl) return fallback;
  const rect = gapEl.getBoundingClientRect();
  if (rect.width <= 0 && rect.height <= 0) return fallback;
  return {
    x: rect.left + rect.width / 2,
    y: rect.bottom,
  };
}

function applyTypographyToProjectile(
  container: HTMLDivElement | null,
  typo: HeroTargetTypography
) {
  if (!container) return;
  container.style.fontFamily = typo.fontFamily;
  container.style.fontWeight = typo.fontWeight;
  container.style.fontSize = `${typo.fontSizePx}px`;
  container.style.lineHeight = typo.lineHeight;
  container.style.letterSpacing = typo.letterSpacing;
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
  const proj1Ref = useRef<HTMLDivElement | null>(null);
  const proj1UpperRef = useRef<HTMLSpanElement | null>(null);
  const proj1LowerRef = useRef<HTMLSpanElement | null>(null);
  const proj2Ref = useRef<HTMLDivElement | null>(null);
  const proj2UpperRef = useRef<HTMLSpanElement | null>(null);
  const proj2LowerRef = useRef<HTMLSpanElement | null>(null);

  const filterRef = useRef<SVGFilterElement | null>(null);
  const feImg1Ref = useRef<SVGFEImageElement | null>(null);
  const feDisp1Ref = useRef<SVGFEDisplacementMapElement | null>(null);
  const feImg2Ref = useRef<SVGFEImageElement | null>(null);
  const feDisp2Ref = useRef<SVGFEDisplacementMapElement | null>(null);

  const completedRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const failsafeRef = useRef<number | null>(null);
  const [phase, setPhase] = useState<IntroPhase>('hold');

  const clearPageRipple = useCallback(() => {
    const pageEl = pageRef?.current;
    if (pageEl) {
      pageEl.style.filter = '';
      pageEl.style.willChange = '';
    }
  }, [pageRef]);

  const finish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    clearPageRipple();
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
  }, [clearPageRipple, onComplete]);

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

    // Generate the reusable water-wave normal map and specular sheen ONCE
    const waterAssets = buildWaterDropAssets();
    if (waterAssets) {
      const bindHref = (el: SVGFEImageElement | null) => {
        if (!el) return;
        el.setAttribute('href', waterAssets.normalMapUrl);
        el.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', waterAssets.normalMapUrl);
      };
      bindHref(feImg1Ref.current);
      bindHref(feImg2Ref.current);
    }

    failsafeRef.current = window.setTimeout(() => {
      finish();
    }, INTRO_TIMELINE.failsafeMs);

    let cancelled = false;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let metrics = measureWord(ctx, width, height);
    let lastReportedPhase: IntroPhase = 'hold';
    let targetsLocked = false;
    let heroTypo = readHeroTypography(gap1Ref?.current ?? null);
    let target1: Point2D = { x: width * 0.25, y: height * 0.3 };
    let target2: Point2D = { x: width * 0.55, y: height * 0.3 };
    let startPoint: Point2D = { x: width / 2, y: metrics.baselineY };

    const updateMeasurements = () => {
      heroTypo = readHeroTypography(gap1Ref?.current ?? null);
      applyTypographyToProjectile(proj1Ref.current, heroTypo);
      applyTypographyToProjectile(proj2Ref.current, heroTypo);
      target1 = measureGapTarget(gap1Ref?.current ?? null, { x: width * 0.24, y: height * 0.3 });
      target2 = measureGapTarget(gap2Ref?.current ?? null, { x: width * 0.44, y: height * 0.3 });
      const startScale = metrics.fontSize / Math.max(12, heroTypo.fontSizePx);
      startPoint = {
        x: width / 2,
        y: metrics.baselineY + heroTypo.baselineFromBottomPx * startScale,
      };
    };

    const resizeCanvas = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      metrics = measureWord(ctx, width, height);
      updateMeasurements();
    };

    const handleResize = () => {
      const nextW = window.innerWidth;
      const nextH = window.innerHeight;
      if (Math.abs(nextW - width) <= 2 && Math.abs(nextH - height) <= 2) return;
      if (lastReportedPhase === 'glow' || lastReportedPhase === 'flight') {
        finish();
        return;
      }
      resizeCanvas();
    };

    const renderProjectile = (
      container: HTMLDivElement | null,
      upperEl: HTMLSpanElement | null,
      lowerEl: HTMLSpanElement | null,
      sample: ReturnType<typeof evaluateProjectile>,
      visible: boolean
    ) => {
      if (!container || !upperEl || !lowerEl) return;
      if (!visible) {
        container.style.opacity = '0';
        return;
      }

      const r = lerpChannel(LIME_RGB[0], heroTypo.colorRgb[0], sample.heroColorMix);
      const g = lerpChannel(LIME_RGB[1], heroTypo.colorRgb[1], sample.heroColorMix);
      const b = lerpChannel(LIME_RGB[2], heroTypo.colorRgb[2], sample.heroColorMix);
      const colorCss = sample.heroColorMix >= 0.99 ? heroTypo.color : `rgb(${r}, ${g}, ${b})`;
      const shadowCss =
        sample.glowAlpha > 0.03
          ? `0 0 ${(sample.glowAlpha * 28).toFixed(1)}px rgba(200, 255, 0, ${(
              sample.glowAlpha * 0.78
            ).toFixed(3)})`
          : 'none';

      const sx = sample.sizeScale * sample.scaleX;
      const sy = sample.sizeScale * sample.scaleY;

      container.style.opacity = '1';
      container.style.color = colorCss;
      container.style.textShadow = shadowCss;
      container.style.transform = `translate3d(${sample.x.toFixed(2)}px, ${sample.y.toFixed(
        2
      )}px, 0) rotate(${sample.rotation.toFixed(4)}rad) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;

      upperEl.style.opacity = (1 - sample.lowercaseMix).toFixed(3);
      lowerEl.style.opacity = sample.lowercaseMix.toFixed(3);
    };

    const startAnimation = () => {
      if (cancelled || completedRef.current) return;
      resizeCanvas();
      window.addEventListener('resize', handleResize);

      const setPhaseSafe = (next: IntroPhase) => {
        if (lastReportedPhase !== next) {
          lastReportedPhase = next;
          setPhase(next);
        }
      };

      const startTs = performance.now();

      const tick = (now: number) => {
        if (cancelled || completedRef.current) return;
        const elapsedMs = Math.max(0, now - startTs);
        const scene = evaluateIntroScene(elapsedMs, metrics.fontSize, metrics.halfSlideMax);
        setPhaseSafe(scene.phase);

        if (scene.phase === 'done') {
          finish();
          return;
        }

        const centerX = width / 2;
        const floorY = metrics.baselineY + Math.max(3, metrics.fontSize * 0.04);

        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.clearRect(0, 0, width, height);

        // Stage background dissolves smoothly during glow to reveal the real homepage underneath
        if (scene.backdropOpacity > 0.005) {
          ctx.save();
          ctx.globalAlpha = scene.backdropOpacity;

          const stageRadius = Math.max(width, height) * 0.62;
          const stageGrad = ctx.createRadialGradient(
            centerX,
            metrics.baselineY - metrics.fontSize * 0.1,
            metrics.fontSize * 0.15,
            centerX,
            metrics.baselineY,
            stageRadius
          );
          if (scene.splitT > 0.001) {
            stageGrad.addColorStop(0, '#1e1e24');
            stageGrad.addColorStop(0.45, '#121216');
            stageGrad.addColorStop(1, '#050507');
          } else {
            stageGrad.addColorStop(0, '#09090b');
            stageGrad.addColorStop(1, '#000000');
          }
          ctx.fillStyle = stageGrad;
          ctx.fillRect(0, 0, width, height);

          if (scene.splitT > 0.05 && scene.phase !== 'glow') {
            const floorAlpha = Math.min(1, scene.splitT) * (scene.phase === 'merge' ? 0.55 : 0.85);
            const floorGrad = ctx.createLinearGradient(0, floorY - 2, 0, floorY + metrics.fontSize * 0.45);
            floorGrad.addColorStop(0, `rgba(244, 244, 239, ${(0.045 * floorAlpha).toFixed(3)})`);
            floorGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = floorGrad;
            ctx.fillRect(0, floorY - 1, width, metrics.fontSize * 0.48);
          }

          if (scene.splitT > 0.001 && scene.phase !== 'glow') {
            const leftEdge = centerX - scene.halfOffsetPx;
            const rightEdge = centerX + scene.halfOffsetPx;
            const panelAlpha = scene.phase === 'merge' ? 1 - scene.mergeRingT * 0.45 : 1;

            ctx.save();
            ctx.globalAlpha = scene.backdropOpacity * panelAlpha;
            ctx.fillStyle = '#060608';
            if (leftEdge > 0) ctx.fillRect(0, 0, leftEdge, height);
            if (rightEdge < width) ctx.fillRect(rightEdge, 0, width - rightEdge, height);

            const edgeAlpha = (scene.phase === 'dance' ? 0.16 : 0.28) * (1 - scene.mergeRingT * 0.8);
            if (edgeAlpha > 0.01) {
              ctx.fillStyle = `rgba(244, 244, 239, ${edgeAlpha.toFixed(3)})`;
              ctx.fillRect(leftEdge - 1, 0, 1, height);
              ctx.fillRect(rightEdge, 0, 1, height);
            }
            ctx.restore();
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
          if (!targetsLocked) {
            updateMeasurements();
            targetsLocked = true;
          }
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

        // Phase 6: Projectiles land into measured gaps and turn the real page into liquid water
        if (scene.phase === 'flight') {
          if (!targetsLocked) {
            updateMeasurements();
            targetsLocked = true;
          }

          const startScale = metrics.fontSize / Math.max(12, heroTypo.fontSizePx);
          const p1 = evaluateProjectile(
            elapsedMs,
            PROJECTILE_CONFIGS[0],
            startPoint,
            target1,
            startScale,
            heroTypo.fontSizePx
          );
          const p2 = evaluateProjectile(
            elapsedMs,
            PROJECTILE_CONFIGS[1],
            startPoint,
            target2,
            startScale,
            heroTypo.fontSizePx
          );

          renderProjectile(proj1Ref.current, proj1UpperRef.current, proj1LowerRef.current, p1, true);
          renderProjectile(proj2Ref.current, proj2UpperRef.current, proj2LowerRef.current, p2, true);

          const origin1: Point2D = {
            x: target1.x,
            y: target1.y - heroTypo.fontSizePx * 0.42,
          };
          const origin2: Point2D = {
            x: target2.x,
            y: target2.y - heroTypo.fontSizePx * 0.42,
          };

          const r1 = evaluateRipple(elapsedMs, PROJECTILE_CONFIGS[0], origin1, width, height);
          const r2 = evaluateRipple(elapsedMs, PROJECTILE_CONFIGS[1], origin2, width, height);

          const r1Active = r1.active && r1.strength > 0.01;
          const r2Active = r2.active && r2.strength > 0.01;
          const pageEl = pageRef?.current;

          if (
            (r1Active || r2Active) &&
            waterAssets &&
            pageEl &&
            filterRef.current &&
            feImg1Ref.current &&
            feDisp1Ref.current &&
            feImg2Ref.current &&
            feDisp2Ref.current
          ) {
            const scrollY = window.scrollY || 0;
            filterRef.current.setAttribute('x', '0');
            filterRef.current.setAttribute('y', String(scrollY));
            filterRef.current.setAttribute('width', String(width));
            filterRef.current.setAttribute('height', String(height));

            const placeWave = (
              img: SVGFEImageElement,
              disp: SVGFEDisplacementMapElement,
              origin: Point2D,
              radiusPx: number,
              strength: number
            ) => {
              const size = Math.max(8, radiusPx * 2.18);
              img.setAttribute('x', String(origin.x - size / 2));
              img.setAttribute('y', String(scrollY + origin.y - size / 2));
              img.setAttribute('width', String(size));
              img.setAttribute('height', String(size));
              disp.setAttribute('scale', (24 * strength).toFixed(2));
            };

            if (r1Active) {
              placeWave(feImg1Ref.current, feDisp1Ref.current, origin1, r1.radiusPx, r1.strength);
            } else {
              feDisp1Ref.current.setAttribute('scale', '0');
            }
            if (r2Active) {
              placeWave(feImg2Ref.current, feDisp2Ref.current, origin2, r2.radiusPx, r2.strength);
            } else {
              feDisp2Ref.current.setAttribute('scale', '0');
            }

            pageEl.style.filter = 'url(#intro-water-filter)';

            // Subtle physical light sheen over the curved water slopes (no fake radar circles)
            if (r1Active) {
              const size1 = Math.max(8, r1.radiusPx * 2.18);
              ctx.save();
              ctx.globalAlpha = r1.strength * 0.36;
              ctx.drawImage(
                waterAssets.sheenCanvas,
                origin1.x - size1 / 2,
                origin1.y - size1 / 2,
                size1,
                size1
              );
              ctx.restore();
            }
            if (r2Active) {
              const size2 = Math.max(8, r2.radiusPx * 2.18);
              ctx.save();
              ctx.globalAlpha = r2.strength * 0.36;
              ctx.drawImage(
                waterAssets.sheenCanvas,
                origin2.x - size2 / 2,
                origin2.y - size2 / 2,
                size2,
                size2
              );
              ctx.restore();
            }
          } else {
            clearPageRipple();
          }
        } else {
          renderProjectile(
            proj1Ref.current,
            proj1UpperRef.current,
            proj1LowerRef.current,
            evaluateProjectile(elapsedMs, PROJECTILE_CONFIGS[0], startPoint, target1, 1, 72),
            false
          );
          renderProjectile(
            proj2Ref.current,
            proj2UpperRef.current,
            proj2LowerRef.current,
            evaluateProjectile(elapsedMs, PROJECTILE_CONFIGS[1], startPoint, target2, 1, 72),
            false
          );
          clearPageRipple();
        }

        ctx.restore();
        rafRef.current = window.requestAnimationFrame(tick);
      };

      rafRef.current = window.requestAnimationFrame(tick);

      return () => {
        window.removeEventListener('resize', handleResize);
      };
    };

    let started = false;
    let removeResize: (() => void) | undefined;
    const kickOff = () => {
      if (started || cancelled) return;
      started = true;
      removeResize = startAnimation();
    };

    const fontTimeout = window.setTimeout(kickOff, 160);
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      document.fonts.ready.then(kickOff).catch(kickOff);
    } else {
      kickOff();
    }

    return () => {
      cancelled = true;
      clearPageRipple();
      window.clearTimeout(fontTimeout);
      if (removeResize) removeResize();
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (failsafeRef.current !== null) {
        window.clearTimeout(failsafeRef.current);
        failsafeRef.current = null;
      }
    };
  }, [clearPageRipple, finish, gap1Ref, gap2Ref, pageRef]);

  return (
    <div
      className="intro-overlay"
      data-testid="cinematic-intro"
      data-phase={phase}
      role="dialog"
      aria-modal="true"
      aria-label="Intro animation for Darshan Bansal"
    >
      <svg className="intro-water-defs" aria-hidden="true">
        <defs>
          <filter
            ref={filterRef}
            id="intro-water-filter"
            filterUnits="userSpaceOnUse"
            primitiveUnits="userSpaceOnUse"
            colorInterpolationFilters="sRGB"
          >
            <feFlood floodColor="rgb(128,128,128)" result="neutral" />
            <feImage ref={feImg1Ref} preserveAspectRatio="none" result="wave1Raw" />
            <feComposite in="wave1Raw" in2="neutral" operator="over" result="wave1Map" />
            <feDisplacementMap
              ref={feDisp1Ref}
              in="SourceGraphic"
              in2="wave1Map"
              scale="0"
              xChannelSelector="R"
              yChannelSelector="G"
              result="afterWave1"
            />
            <feImage ref={feImg2Ref} preserveAspectRatio="none" result="wave2Raw" />
            <feComposite in="wave2Raw" in2="neutral" operator="over" result="wave2Map" />
            <feDisplacementMap
              ref={feDisp2Ref}
              in="afterWave1"
              in2="wave2Map"
              scale="0"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <canvas ref={canvasRef} className="intro-canvas" aria-hidden="true" />

      <div
        ref={proj1Ref}
        className="intro-projectile"
        data-testid="intro-projectile-1"
        aria-hidden="true"
      >
        <span ref={proj1UpperRef} className="intro-projectile-glyph">
          S
        </span>
        <span ref={proj1LowerRef} className="intro-projectile-glyph">
          s
        </span>
      </div>

      <div
        ref={proj2Ref}
        className="intro-projectile"
        data-testid="intro-projectile-2"
        aria-hidden="true"
      >
        <span ref={proj2UpperRef} className="intro-projectile-glyph">
          S
        </span>
        <span ref={proj2LowerRef} className="intro-projectile-glyph">
          s
        </span>
      </div>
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
