import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateIntroScene } from './darshanDance';
import { INTRO_TIMELINE } from './introConfig';

test('intro starts centered on DARSHAN hold and splits symmetrically down the middle', () => {
  const fontSize = 100;
  const maxSlide = 220;

  const hold = evaluateIntroScene(150, fontSize, maxSlide);
  assert.equal(hold.phase, 'hold');
  assert.equal(hold.halfOffsetPx, 0);
  assert.equal(hold.leftS.dx, 0);
  assert.equal(hold.rightS.dx, 0);

  const midSplit = evaluateIntroScene(
    (INTRO_TIMELINE.holdEndMs + INTRO_TIMELINE.splitEndMs) / 2,
    fontSize,
    maxSlide
  );
  assert.equal(midSplit.phase, 'split');
  assert.ok(midSplit.halfOffsetPx > 0 && midSplit.halfOffsetPx < maxSlide);
  assert.equal(midSplit.leftS.dx, -midSplit.halfOffsetPx);
  assert.equal(midSplit.rightS.dx, midSplit.halfOffsetPx);

  const endSplit = evaluateIntroScene(INTRO_TIMELINE.splitEndMs - 1, fontSize, maxSlide);
  assert.ok(endSplit.halfOffsetPx > maxSlide * 0.98);
});

test('two S glyphs dance with staggered timing, squash/stretch, arcs, and shadows', () => {
  const fontSize = 100;
  const maxSlide = 220;

  // Shortly after dance begins, left S is already crouching while right S is still poised
  const early = evaluateIntroScene(INTRO_TIMELINE.splitEndMs + 70, fontSize, maxSlide);
  assert.equal(early.phase, 'dance');
  assert.ok(early.leftS.scaleX > 1.05 && early.leftS.scaleY < 0.95);
  assert.equal(early.rightS.scaleX, 1);

  // Mid-hop, left S is airborne with smaller softer shadow than when grounded
  const airborne = evaluateIntroScene(INTRO_TIMELINE.splitEndMs + 290, fontSize, maxSlide);
  assert.ok(airborne.leftS.lift > 20);
  assert.ok(airborne.leftS.shadowScale < 0.85);
  assert.ok(airborne.leftS.shadowOpacity < 0.65);

  // Right S takes a different vertical trajectory from left S
  assert.notEqual(Math.round(airborne.leftS.lift), Math.round(airborne.rightS.lift));
});

test('merge fuses both S glyphs into one with bounce, then glow dissolves into flight and done', () => {
  const fontSize = 100;
  const maxSlide = 220;

  const mergeLate = evaluateIntroScene(INTRO_TIMELINE.mergeEndMs - 120, fontSize, maxSlide);
  assert.equal(mergeLate.phase, 'merge');
  assert.equal(mergeLate.mergeBlend, 1);
  assert.equal(mergeLate.mergedS.dx, 0);
  assert.ok(mergeLate.mergeRingT > 0);

  const midGlow = evaluateIntroScene(
    (INTRO_TIMELINE.mergeEndMs + INTRO_TIMELINE.glowEndMs) / 2,
    fontSize,
    maxSlide
  );
  assert.equal(midGlow.phase, 'glow');
  assert.ok(midGlow.glowIntensity > 0.6);
  assert.ok(midGlow.backdropOpacity > 0.1 && midGlow.backdropOpacity < 0.9);
  assert.equal(midGlow.mergedS.opacity, 1);

  const midFlight = evaluateIntroScene(
    (INTRO_TIMELINE.glowEndMs + INTRO_TIMELINE.totalDurationMs) / 2,
    fontSize,
    maxSlide
  );
  assert.equal(midFlight.phase, 'flight');
  assert.equal(midFlight.backdropOpacity, 0);

  const done = evaluateIntroScene(INTRO_TIMELINE.totalDurationMs + 50, fontSize, maxSlide);
  assert.equal(done.phase, 'done');
  assert.equal(done.backdropOpacity, 0);
});
