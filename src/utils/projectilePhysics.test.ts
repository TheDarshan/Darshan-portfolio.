import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRippleDisplacement,
  evaluateProjectile,
  evaluateRipple,
  PROJECTILE_CONFIGS,
  sampleBallisticPosition,
  solveBallisticArc,
} from './projectilePhysics';
import { INTRO_TIMELINE } from './introConfig';

test('ballistic arc uses constant vx, downward gravity, and lands accurately on target', () => {
  const start = { x: 720, y: 460 };
  const target = { x: 245, y: 268 };
  const arc = solveBallisticArc(start, target, 500, 100);

  assert.ok(arc.g > 0, 'gravity must accelerate downward (+y)');
  assert.equal(arc.peakY, Math.min(start.y, target.y) - 100);

  const p0 = sampleBallisticPosition(arc, 0);
  const pMid1 = sampleBallisticPosition(arc, arc.flightSec * 0.25);
  const pMid2 = sampleBallisticPosition(arc, arc.flightSec * 0.5);
  const pEnd = sampleBallisticPosition(arc, arc.flightSec);

  assert.ok(Math.abs(p0.x - start.x) < 0.01);
  assert.ok(Math.abs(p0.y - start.y) < 0.01);
  assert.ok(Math.abs(pEnd.x - target.x) < 0.01);
  assert.ok(Math.abs(pEnd.y - target.y) < 0.01);

  // Constant horizontal velocity across equal time intervals
  const dx1 = pMid1.x - p0.x;
  const dx2 = pMid2.x - pMid1.x;
  assert.ok(Math.abs(dx1 - dx2) < 0.01);

  // Parabolic arc rises above both start and target before descending
  assert.ok(pMid2.y < Math.min(start.y, target.y));
});

test('projectile shrinks to hero size, squashes, bounces once, and settles cleanly', () => {
  const cfg = PROJECTILE_CONFIGS[0];
  const start = { x: 720, y: 450 };
  const target = { x: 210, y: 280 };
  const startScale = 2.0;
  const heroFontSize = 80;
  const launchMs = INTRO_TIMELINE.glowEndMs + cfg.launchDelayMs;
  const impactMs = launchMs + cfg.flightDurationMs;

  const waiting = evaluateProjectile(launchMs - 20, cfg, start, target, startScale, heroFontSize);
  assert.equal(waiting.stage, 'waiting');
  assert.equal(waiting.sizeScale, startScale);

  const midFlight = evaluateProjectile(
    launchMs + cfg.flightDurationMs * 0.5,
    cfg,
    start,
    target,
    startScale,
    heroFontSize
  );
  assert.equal(midFlight.stage, 'flying');
  assert.ok(midFlight.sizeScale > 1 && midFlight.sizeScale < startScale);
  assert.equal(midFlight.hasImpacted, false);

  const squash = evaluateProjectile(impactMs + 30, cfg, start, target, startScale, heroFontSize);
  assert.equal(squash.stage, 'landing');
  assert.ok(squash.scaleX > 1.15 && squash.scaleY < 0.85);
  assert.equal(squash.sizeScale, 1);
  assert.equal(squash.hasImpacted, true);

  const bounce = evaluateProjectile(
    impactMs + cfg.landDurationMs * 0.49,
    cfg,
    start,
    target,
    startScale,
    heroFontSize
  );
  assert.ok(bounce.y < target.y - 5, 'should lift upward during the single bounce');

  const settled = evaluateProjectile(
    impactMs + cfg.landDurationMs + 10,
    cfg,
    start,
    target,
    startScale,
    heroFontSize
  );
  assert.equal(settled.stage, 'settled');
  assert.equal(settled.x, target.x);
  assert.equal(settled.y, target.y);
  assert.equal(settled.scaleX, 1);
  assert.equal(settled.scaleY, 1);
  assert.equal(settled.lowercaseMix, 1);
  assert.equal(settled.heroColorMix, 1);
});

test('both projectiles and their ripples finish inside totalDurationMs', () => {
  for (const cfg of PROJECTILE_CONFIGS) {
    const settleMs =
      INTRO_TIMELINE.glowEndMs + cfg.launchDelayMs + cfg.flightDurationMs + cfg.landDurationMs;
    const rippleEndMs =
      INTRO_TIMELINE.glowEndMs + cfg.launchDelayMs + cfg.flightDurationMs + cfg.rippleDurationMs;
    assert.ok(settleMs <= INTRO_TIMELINE.totalDurationMs);
    assert.ok(rippleEndMs <= INTRO_TIMELINE.totalDurationMs);
  }
});

test('ripple starts at landing point, expands across viewport, and fades with distance', () => {
  const cfg = PROJECTILE_CONFIGS[0];
  const origin = { x: 260, y: 270 };
  const impactMs = INTRO_TIMELINE.glowEndMs + cfg.launchDelayMs + cfg.flightDurationMs;

  const before = evaluateRipple(impactMs - 10, cfg, origin, 1440, 900);
  assert.equal(before.active, false);

  const early = evaluateRipple(impactMs + 80, cfg, origin, 1440, 900);
  const late = evaluateRipple(impactMs + cfg.rippleDurationMs * 0.78, cfg, origin, 1440, 900);
  assert.equal(early.active, true);
  assert.equal(late.active, true);
  assert.ok(late.radiusPx > early.radiusPx);
  assert.ok(late.strength < early.strength);

  const after = evaluateRipple(impactMs + cfg.rippleDurationMs + 10, cfg, origin, 1440, 900);
  assert.equal(after.active, false);
});

test('computeRippleDisplacement shifts elements on the wavefront and leaves distant elements still', () => {
  const cfg = PROJECTILE_CONFIGS[0];
  const origin = { x: 260, y: 270 };
  const impactMs = INTRO_TIMELINE.glowEndMs + cfg.launchDelayMs + cfg.flightDurationMs;
  const rip = evaluateRipple(impactMs + 180, cfg, origin, 1440, 900);

  const onWave = computeRippleDisplacement(
    origin.x + rip.radiusPx + rip.bandWidthPx * 0.25,
    origin.y,
    [rip]
  );
  assert.ok(Math.abs(onWave.dx) > 1);
  assert.ok(onWave.scale > 1.01);

  const farAway = computeRippleDisplacement(
    origin.x + rip.radiusPx + rip.bandWidthPx + 120,
    origin.y,
    [rip]
  );
  assert.equal(farAway.dx, 0);
  assert.equal(farAway.dy, 0);
  assert.equal(farAway.scale, 1);
  assert.equal(farAway.rotateDeg, 0);
});
