export interface Vec2 {
  x: number;
  y: number;
}

export interface RectBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const WATER_CONFIG = {
  /** Total duration of the WebGL paper flex effect after the first S impact (ms) */
  durationMs: 1800,
  /** Start easing plate deflection smoothly back to flat (ms after first impact) */
  easeStartMs: 1080,
  /** Crossfade from the WebGL paper canvas to the real DOM hero (ms after first impact) */
  crossfadeStartMs: 1440,
  /** Hard cap on devicePixelRatio for WebGL canvas and snapshot */
  maxPixelRatio: 1.5,
  /** Elastic bending-wave group front speed along paper grain (CSS px / second) */
  waveSpeedPxPerSec: 660,
  /** Kirchhoff-Love flexural dispersion parameter D / (rho * h) in px^2 / s */
  flexuralAlphaPx2PerSec: 17500,
  /** Cross-grain softness factor (> 1 means waves travel faster along horizontal grain) */
  grainAnisotropy: 1.22,
  /** Subtle in-plane geometric foreshortening shift along slope (CSS px) — no liquid refraction */
  refractionPx: 6.0,
  /** Number of consecutive slow frames before falling back to two-ring mode */
  slowFrameThresholdCount: 5,
  /** Frame time (ms) considered slow during the effect phase */
  slowFrameMs: 95,
} as const;

export interface WaterTimelineState {
  active: boolean;
  finished: boolean;
  elapsedSec: number;
  /** Smoothly eases from 1 -> 0 so waves settle before crossfade completes */
  ease: number;
  /** Canvas opacity during final crossfade to real DOM hero [1 -> 0] */
  overlayOpacity: number;
}

function clamp01(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/** C2-continuous quintic smootherstep (zero 1st and 2nd derivatives at endpoints) */
function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(1e-6, edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/**
 * Pure timeline evaluator for the 1.8s WebGL water phase measured from first S impact.
 */
export function evaluateWaterTimeline(elapsedFromFirstImpactMs: number): WaterTimelineState {
  if (elapsedFromFirstImpactMs < 0) {
    return {
      active: false,
      finished: false,
      elapsedSec: 0,
      ease: 1,
      overlayOpacity: 1,
    };
  }

  if (elapsedFromFirstImpactMs >= WATER_CONFIG.durationMs) {
    return {
      active: false,
      finished: true,
      elapsedSec: WATER_CONFIG.durationMs / 1000,
      ease: 0,
      overlayOpacity: 0,
    };
  }

  const easeT = clamp01(
    (elapsedFromFirstImpactMs - WATER_CONFIG.easeStartMs) /
      (WATER_CONFIG.crossfadeStartMs - WATER_CONFIG.easeStartMs + 180)
  );
  // Smooth ease-in-out fade to glassy stillness
  const ease = 1 - smoothstep(0, 1, easeT);

  const fadeT = clamp01(
    (elapsedFromFirstImpactMs - WATER_CONFIG.crossfadeStartMs) /
      (WATER_CONFIG.durationMs - WATER_CONFIG.crossfadeStartMs)
  );
  const overlayOpacity = 1 - smoothstep(0, 1, fadeT);

  return {
    active: true,
    finished: false,
    elapsedSec: elapsedFromFirstImpactMs / 1000,
    ease,
    overlayOpacity,
  };
}

export interface MirroredSource {
  x: number;
  y: number;
  gain: number;
}

/**
 * Generates the four weak virtual wave sources mirrored across viewport edges
 * (left, right, top, bottom) for physically delayed edge reflections.
 */
export function createMirroredSources(
  src: Vec2,
  viewportWidth: number,
  viewportHeight: number
): MirroredSource[] {
  return [
    { x: -src.x, y: src.y, gain: 0.16 },
    { x: 2 * viewportWidth - src.x, y: src.y, gain: 0.14 },
    { x: src.x, y: -src.y, gain: 0.15 },
    { x: src.x, y: 2 * viewportHeight - src.y, gain: 0.13 },
  ];
}

/**
 * CPU twin of the GLSL orthotropic Kirchhoff-Love thin-plate (paper) bending wave.
 * Models a localized downward letter-stamp dent with viscoelastic rebound plus a
 * dispersive flexural wave where shorter bending ripples outrun the broader swell
 * and propagate faster along the horizontal machine-direction paper grain.
 */
export function sampleSingleWaveHeight(
  p: Vec2,
  src: Vec2,
  tSec: number,
  gain = 1.0
): number {
  if (tSec <= 0) return 0;

  // Orthotropic grain frame rotated slightly (~7 deg) for organic paper fiber flow
  const dx = p.x - src.x;
  const dy = p.y - src.y;
  const cosA = 0.9925;
  const sinA = 0.1219;
  const gx = dx * cosA + dy * sinA;
  const gy = (-dx * sinA + dy * cosA) * WATER_CONFIG.grainAnisotropy;
  const rEff = Math.hypot(gx, gy);

  const frontDist = WATER_CONFIG.waveSpeedPxPerSec * tSec;
  const behind = frontDist - rEff;
  if (behind <= -130) return 0;

  const attack = smoothstep(0, 0.04, tSec);
  // High internal viscoelastic fiber damping (paper settles faster than liquid)
  const timeDecay = Math.exp(-tSec * 1.95);
  const distDecay = 1 / Math.sqrt(1 + rEff / 170);

  // 1) Localized broad letter-stamp indentation that flexes back softly
  const stampEnv = Math.exp(-(rEff * rEff) / (2 * 78 * 78));
  const stampBounce = -Math.cos(tSec * 14.0) * Math.exp(-tSec * 4.2);
  const stampDent = 0.46 * stampEnv * stampBounce;

  // 2) Dispersive Kirchhoff-Love flexural ripple (phase ~ r^2 / (4 * alpha * t))
  //    C2 smootherstep removes any hard rim seam in Laplacian curvature shading.
  const frontEnv = smootherstep(-130, 80, behind);
  const s = Math.max(0, behind);
  const packetWidth = 175 + 210 * tSec;
  const packetEnv = Math.exp(-(s * s) / (2 * packetWidth * packetWidth));
  const tEff = tSec + 0.085;
  const phase = (rEff * rEff) / (4 * WATER_CONFIG.flexuralAlphaPx2PerSec * tEff);
  const osc = Math.sin(phase);
  // Softly taut hinge profile: flatter resting flats, crisp subtle paper ridges
  const taut = osc * (0.72 + 0.28 * osc * osc);
  const flexuralWave = 0.85 * taut * frontEnv * packetEnv * distDecay;

  return (stampDent + flexuralWave) * timeDecay * attack * gain;
}

/**
 * Tracks consecutive slow frames during the water effect to decide whether to
 * gracefully fall back to the two-ring CSS animation.
 */
export function updateSlowFrameCounter(
  currentCount: number,
  frameDtMs: number,
  isWarmupFrame: boolean
): { count: number; shouldFallback: boolean } {
  if (isWarmupFrame) {
    return { count: 0, shouldFallback: false };
  }
  if (frameDtMs >= WATER_CONFIG.slowFrameMs) {
    const next = currentCount + 1;
    return {
      count: next,
      shouldFallback: next >= WATER_CONFIG.slowFrameThresholdCount,
    };
  }
  return { count: Math.max(0, currentCount - 1), shouldFallback: false };
}

const VERTEX_SHADER_SOURCE = `
attribute vec2 a_position;
varying vec2 v_uv;

void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SOURCE = `
precision mediump float;

varying vec2 v_uv;

uniform sampler2D u_tex;
uniform vec2 u_res;
uniform vec2 u_src1;
uniform vec2 u_src2;
uniform float u_t1;
uniform float u_t2;
uniform float u_ease;
uniform float u_refractPx;
uniform float u_waveSpeed;
uniform vec4 u_gap1Rect;
uniform vec4 u_gap2Rect;
uniform float u_gap1Mask;
uniform float u_gap2Mask;
uniform vec3 u_bgColor;

const float FLEXURAL_ALPHA = 17500.0;
const float GRAIN_ANISO = 1.22;
const float GRAIN_COS = 0.9925;
const float GRAIN_SIN = 0.1219;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

// Smooth anisotropic cotton-paper micro-tooth sampled only along flexing ridges
float paperFiberNoise(vec2 px) {
  // Slightly elongated horizontally to follow machine-direction paper fibers
  vec2 g = vec2(px.x * 0.24, px.y * 0.72);
  vec2 i = floor(g);
  vec2 f = fract(g);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y) - 0.5;
}

float smootherstepC2(float e0, float e1, float x) {
  float t = clamp((x - e0) / (e1 - e0), 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

float singlePaperWave(vec2 p, vec2 src, float tSec, float gain) {
  if (tSec <= 0.0) return 0.0;

  vec2 d = p - src;
  vec2 g = vec2(
    d.x * GRAIN_COS + d.y * GRAIN_SIN,
    (-d.x * GRAIN_SIN + d.y * GRAIN_COS) * GRAIN_ANISO
  );
  float rEff = length(g);

  float behind = u_waveSpeed * tSec - rEff;
  if (behind <= -130.0) return 0.0;

  float attack = smoothstep(0.0, 0.04, tSec);
  float timeDecay = exp(-tSec * 1.95);
  float distDecay = inversesqrt(1.0 + rEff / 170.0);

  // Localized broad stamp indentation with soft viscoelastic rebound
  float stampEnv = exp(-(rEff * rEff) / 12168.0);
  float stampBounce = -cos(tSec * 14.0) * exp(-tSec * 4.2);
  float stampDent = 0.46 * stampEnv * stampBounce;

  // Dispersive Kirchhoff-Love thin-plate flexural wave with C2-smooth precursor fade
  float frontEnv = smootherstepC2(-130.0, 80.0, behind);
  float s = max(0.0, behind);
  float packetWidth = 175.0 + 210.0 * tSec;
  float packetEnv = exp(-(s * s) / (2.0 * packetWidth * packetWidth));
  float tEff = tSec + 0.085;
  float phase = (rEff * rEff) / (4.0 * FLEXURAL_ALPHA * tEff);
  float osc = sin(phase);
  // Taut hinge profile: flatter resting flats with crisp subtle paper ridges
  float taut = osc * (0.72 + 0.28 * osc * osc);
  float flexuralWave = 0.85 * taut * frontEnv * packetEnv * distDecay;

  return (stampDent + flexuralWave) * timeDecay * attack * gain;
}

float waveWithReflections(vec2 p, vec2 src, float tSec) {
  if (tSec <= 0.0) return 0.0;
  float h = singlePaperWave(p, src, tSec, 1.0);
  // Simply-supported sheet edge reflections invert phase and damp rapidly
  h -= singlePaperWave(p, vec2(-src.x, src.y), tSec, 0.14);
  h -= singlePaperWave(p, vec2(2.0 * u_res.x - src.x, src.y), tSec, 0.12);
  h -= singlePaperWave(p, vec2(src.x, -src.y), tSec, 0.13);
  h -= singlePaperWave(p, vec2(src.x, 2.0 * u_res.y - src.y), tSec, 0.11);
  return h;
}

float paperHeight(vec2 p) {
  float h = waveWithReflections(p, u_src1, u_t1) + waveWithReflections(p, u_src2, u_t2);
  return h * u_ease * 22.0;
}

// Exact matte Oren-Nayar diffuse term for rough uncoated paper stock (no glossy glare)
float orenNayarDiffuse(vec3 n, vec3 l, vec3 v, float roughness) {
  float s2 = roughness * roughness;
  float A = 1.0 - 0.5 * (s2 / (s2 + 0.33));
  float B = 0.45 * (s2 / (s2 + 0.09));
  float ndl = max(dot(n, l), 0.0);
  float ndv = max(dot(n, v), 0.0);
  float thetaI = acos(clamp(ndl, 0.0, 1.0));
  float thetaR = acos(clamp(ndv, 0.0, 1.0));
  float alpha = max(thetaI, thetaR);
  float beta = min(thetaI, thetaR);
  vec3 lp = l - n * ndl;
  vec3 vp = v - n * ndv;
  float normProd = length(lp) * length(vp);
  float cosPhi = 0.0;
  if (normProd > 0.0001) {
    cosPhi = max(0.0, dot(lp, vp) / normProd);
  }
  return ndl * (A + B * cosPhi * sin(alpha) * tan(beta));
}

bool insideRect(vec2 p, vec4 r) {
  return p.x >= r.x && p.x <= (r.x + r.z) && p.y >= r.y && p.y <= (r.y + r.w);
}

vec3 sampleHero(vec2 px) {
  vec2 clampedPx = clamp(px, vec2(0.0), u_res);
  if (u_gap1Mask > 0.5 && insideRect(clampedPx, u_gap1Rect)) {
    return u_bgColor;
  }
  if (u_gap2Mask > 0.5 && insideRect(clampedPx, u_gap2Rect)) {
    return u_bgColor;
  }
  vec2 uv = vec2(clampedPx.x / u_res.x, clampedPx.y / u_res.y);
  return texture2D(u_tex, uv).rgb;
}

void main() {
  // Convert bottom-left WebGL UV to top-left CSS pixel space
  vec2 px = vec2(v_uv.x * u_res.x, (1.0 - v_uv.y) * u_res.y);

  if (u_ease <= 0.002 || (u_t1 <= 0.0 && u_t2 <= 0.0)) {
    gl_FragColor = vec4(sampleHero(px), 1.0);
    return;
  }

  float eps = 3.5;
  float hC = paperHeight(px);
  float hR = paperHeight(px + vec2(eps, 0.0));
  float hL = paperHeight(px - vec2(eps, 0.0));
  float hD = paperHeight(px + vec2(0.0, eps));
  float hU = paperHeight(px - vec2(0.0, eps));

  // Central-difference surface gradient for smooth symmetric fold normals
  float dHdx = (hR - hL) / (2.0 * eps);
  float dHdy = (hD - hU) / (2.0 * eps);

  // Mean curvature (Laplacian): negative on convex ridges, positive in concave fold valleys
  float lap = (hR + hL + hD + hU - 4.0 * hC) / (eps * eps);

  vec3 normal = normalize(vec3(-dHdx, -dHdy, 1.0));
  float slopeMag = clamp(length(vec2(dHdx, dHdy)) * 5.0, 0.0, 1.0);

  // Fine hot-press cotton-fiber normal perturbation only where the sheet actually bends
  float tooth = paperFiberNoise(px);
  float toothWeight = slopeMag * u_ease;
  normal = normalize(normal + vec3(tooth * 0.045 * toothWeight, tooth * 0.070 * toothWeight, 0.0));

  // Subtle geometric surface foreshortening (ink stays bonded to paper, no liquid lens refraction)
  vec2 shiftedPx = px - normal.xy * u_refractPx;
  vec3 color = sampleHero(shiftedPx);

  // Raking studio key light so matte archival cardstock reveals soft relief & fold shadows
  vec3 lightDir = normalize(vec3(-0.56, -0.46, 0.69));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);

  float flatDiff = orenNayarDiffuse(vec3(0.0, 0.0, 1.0), lightDir, viewDir, 0.78);
  float currDiff = orenNayarDiffuse(normal, lightDir, viewDir, 0.78);
  float relDiff = currDiff - flatDiff;

  // Convex ridge edge catches dry warm-cotton light; concave fold valley gathers soft crease shadow
  float convexCrest = clamp(-lap * 85.0, 0.0, 1.0);
  float concaveValley = clamp(lap * 85.0, 0.0, 1.0);

  // Warm uncoated archival paper tint (zero blue tint, zero wet specular glare)
  vec3 paperTint = vec3(0.953, 0.945, 0.918);

  // Multiplicative dry shading preserves dark editorial inks in valleys
  float shadeMul = clamp(1.0 + relDiff * 0.78 - concaveValley * 0.22, 0.72, 1.15);
  color *= shadeMul;

  // Visible yet restrained matte raking-light sheen across tilted heavy cardstock + fine fiber catch
  float ridgeSheen = max(0.0, relDiff) * 0.42 + convexCrest * 0.048 + abs(tooth) * slopeMag * 0.028;
  color += paperTint * (ridgeSheen * u_ease);
  // Subtle dry crease AO in concave troughs
  color -= vec3(0.015, 0.015, 0.018) * concaveValley * u_ease;

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

export interface WaterRenderFrame {
  src1: Vec2;
  src2: Vec2;
  t1Sec: number;
  t2Sec: number;
  ease: number;
  gap1Rect: RectBox;
  gap2Rect: RectBox;
  gap1Mask: boolean;
  gap2Mask: boolean;
}

export interface WaterRippleController {
  readonly isValid: boolean;
  resize: (cssWidth: number, cssHeight: number, nextSnapshot?: HTMLCanvasElement) => void;
  updateTexture: (nextSnapshot: HTMLCanvasElement) => void;
  render: (frame: WaterRenderFrame) => void;
  dispose: () => void;
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * Initializes a single full-screen WebGL 1 water ripple renderer, compiles its
 * shader, and uploads the hero snapshot texture once upfront.
 * Returns null if WebGL 1 or shader compilation fails.
 */
export function createWaterRippleController(
  canvas: HTMLCanvasElement,
  snapshotCanvas: HTMLCanvasElement,
  cssWidth: number,
  cssHeight: number,
  bgColorRgb: [number, number, number],
  onContextLost: () => void
): WaterRippleController | null {
  const gl =
    (canvas.getContext('webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    }) as WebGLRenderingContext | null) ||
    (canvas.getContext('experimental-webgl', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
    }) as WebGLRenderingContext | null);

  if (!gl) return null;

  const vert = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
  const frag = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
  if (!vert || !frag) {
    if (vert) gl.deleteShader(vert);
    if (frag) gl.deleteShader(frag);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    return null;
  }

  gl.attachShader(program, vert);
  gl.attachShader(program, frag);
  gl.linkProgram(program);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    return null;
  }

  gl.useProgram(program);

  const buffer = gl.createBuffer();
  if (!buffer) {
    gl.deleteProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    return null;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
    gl.STATIC_DRAW
  );

  const posLoc = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const texture = gl.createTexture();
  if (!texture) {
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    return null;
  }

  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

  try {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, snapshotCanvas);
  } catch {
    gl.deleteTexture(texture);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    gl.deleteShader(vert);
    gl.deleteShader(frag);
    return null;
  }

  const uTex = gl.getUniformLocation(program, 'u_tex');
  const uRes = gl.getUniformLocation(program, 'u_res');
  const uSrc1 = gl.getUniformLocation(program, 'u_src1');
  const uSrc2 = gl.getUniformLocation(program, 'u_src2');
  const uT1 = gl.getUniformLocation(program, 'u_t1');
  const uT2 = gl.getUniformLocation(program, 'u_t2');
  const uEase = gl.getUniformLocation(program, 'u_ease');
  const uRefractPx = gl.getUniformLocation(program, 'u_refractPx');
  const uWaveSpeed = gl.getUniformLocation(program, 'u_waveSpeed');
  const uGap1Rect = gl.getUniformLocation(program, 'u_gap1Rect');
  const uGap2Rect = gl.getUniformLocation(program, 'u_gap2Rect');
  const uGap1Mask = gl.getUniformLocation(program, 'u_gap1Mask');
  const uGap2Mask = gl.getUniformLocation(program, 'u_gap2Mask');
  const uBgColor = gl.getUniformLocation(program, 'u_bgColor');

  gl.uniform1i(uTex, 0);
  gl.uniform1f(uRefractPx, WATER_CONFIG.refractionPx);
  gl.uniform1f(uWaveSpeed, WATER_CONFIG.waveSpeedPxPerSec);
  gl.uniform3f(uBgColor, bgColorRgb[0], bgColorRgb[1], bgColorRgb[2]);

  let currentCssWidth = Math.max(1, cssWidth);
  let currentCssHeight = Math.max(1, cssHeight);
  let disposed = false;
  let lost = false;

  const setCanvasDimensions = (w: number, h: number) => {
    currentCssWidth = Math.max(1, w);
    currentCssHeight = Math.max(1, h);
    const dpr = Math.min(window.devicePixelRatio || 1, WATER_CONFIG.maxPixelRatio);
    canvas.width = Math.max(1, Math.floor(currentCssWidth * dpr));
    canvas.height = Math.max(1, Math.floor(currentCssHeight * dpr));
    canvas.style.width = `${currentCssWidth}px`;
    canvas.style.height = `${currentCssHeight}px`;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, currentCssWidth, currentCssHeight);
  };

  setCanvasDimensions(currentCssWidth, currentCssHeight);

  const handleContextLost = (event: Event) => {
    event.preventDefault();
    if (lost || disposed) return;
    lost = true;
    onContextLost();
  };

  canvas.addEventListener('webglcontextlost', handleContextLost, false);

  // Silent warmup draw so the driver compiles pipelines before the first S impact
  gl.uniform2f(uSrc1, currentCssWidth * 0.25, currentCssHeight * 0.3);
  gl.uniform2f(uSrc2, currentCssWidth * 0.45, currentCssHeight * 0.3);
  gl.uniform1f(uT1, 0);
  gl.uniform1f(uT2, 0);
  gl.uniform1f(uEase, 0);
  gl.uniform4f(uGap1Rect, 0, 0, 0, 0);
  gl.uniform4f(uGap2Rect, 0, 0, 0, 0);
  gl.uniform1f(uGap1Mask, 0);
  gl.uniform1f(uGap2Mask, 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  return {
    get isValid() {
      return !disposed && !lost;
    },
    resize(nextWidth: number, nextHeight: number, nextSnapshot?: HTMLCanvasElement) {
      if (disposed || lost) return;
      setCanvasDimensions(nextWidth, nextHeight);
      if (nextSnapshot) {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, nextSnapshot);
        } catch {
          lost = true;
          onContextLost();
        }
      }
    },
    updateTexture(nextSnapshot: HTMLCanvasElement) {
      if (disposed || lost) return;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      try {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, nextSnapshot);
      } catch {
        try {
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, nextSnapshot);
        } catch {
          lost = true;
          onContextLost();
        }
      }
    },
    render(frame: WaterRenderFrame) {
      if (disposed || lost) return;
      gl.useProgram(program);
      gl.uniform2f(uSrc1, frame.src1.x, frame.src1.y);
      gl.uniform2f(uSrc2, frame.src2.x, frame.src2.y);
      gl.uniform1f(uT1, Math.max(0, frame.t1Sec));
      gl.uniform1f(uT2, Math.max(0, frame.t2Sec));
      gl.uniform1f(uEase, frame.ease);
      gl.uniform4f(
        uGap1Rect,
        frame.gap1Rect.left,
        frame.gap1Rect.top,
        frame.gap1Rect.width,
        frame.gap1Rect.height
      );
      gl.uniform4f(
        uGap2Rect,
        frame.gap2Rect.left,
        frame.gap2Rect.top,
        frame.gap2Rect.width,
        frame.gap2Rect.height
      );
      gl.uniform1f(uGap1Mask, frame.gap1Mask ? 1 : 0);
      gl.uniform1f(uGap2Mask, frame.gap2Mask ? 1 : 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      canvas.removeEventListener('webglcontextlost', handleContextLost, false);
      try {
        if (!gl.isContextLost()) {
          gl.deleteTexture(texture);
          gl.deleteBuffer(buffer);
          gl.deleteProgram(program);
          gl.deleteShader(vert);
          gl.deleteShader(frag);
          const loseExt = gl.getExtension('WEBGL_lose_context');
          if (loseExt) loseExt.loseContext();
        }
      } catch {
        // Ignore teardown errors on already-lost contexts
      }
    },
  };
}
