import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMirroredSources,
  evaluateWaterTimeline,
  sampleSingleWaveHeight,
  updateSlowFrameCounter,
  WATER_CONFIG,
} from './waterRipple';

test('water timeline runs 1.8s, eases waves to zero, and crossfades cleanly to real page', () => {
  const before = evaluateWaterTimeline(-10);
  assert.equal(before.active, false);
  assert.equal(before.finished, false);

  const early = evaluateWaterTimeline(200);
  assert.equal(early.active, true);
  assert.equal(early.ease, 1);
  assert.equal(early.overlayOpacity, 1);

  const easing = evaluateWaterTimeline(WATER_CONFIG.easeStartMs + 220);
  assert.equal(easing.active, true);
  assert.ok(easing.ease > 0 && easing.ease < 1);
  assert.equal(easing.overlayOpacity, 1);

  const fading = evaluateWaterTimeline(WATER_CONFIG.crossfadeStartMs + 160);
  assert.equal(fading.active, true);
  assert.ok(fading.overlayOpacity > 0 && fading.overlayOpacity < 1);

  const done = evaluateWaterTimeline(WATER_CONFIG.durationMs);
  assert.equal(done.active, false);
  assert.equal(done.finished, true);
  assert.equal(done.ease, 0);
  assert.equal(done.overlayOpacity, 0);
});

test('single wave stays calm ahead of the front, trails ripples, and decays with distance and time', () => {
  const src = { x: 300, y: 260 };

  assert.equal(sampleSingleWaveHeight({ x: 300, y: 260 }, src, 0), 0);
  // Ahead of wavefront (speed 680 px/s * 0.2s = 136px, point at 400px is undisturbed)
  assert.equal(sampleSingleWaveHeight({ x: 700, y: 260 }, src, 0.2), 0);

  // Measure max wave amplitude near front at early time vs far later time
  let earlyPeak = 0;
  let latePeak = 0;
  for (let d = 10; d < 220; d += 4) {
    earlyPeak = Math.max(earlyPeak, Math.abs(sampleSingleWaveHeight({ x: 300 + d, y: 260 }, src, 0.22)));
  }
  for (let d = 500; d < 920; d += 4) {
    latePeak = Math.max(latePeak, Math.abs(sampleSingleWaveHeight({ x: 300 + d, y: 260 }, src, 1.25)));
  }
  assert.ok(earlyPeak > 0.2, 'wave should have clear height behind the front');
  assert.ok(latePeak < earlyPeak, 'wave must decay with distance and time');
});

test('mirrored edge sources are placed outside viewport edges with weaker gains', () => {
  const mirrors = createMirroredSources({ x: 240, y: 210 }, 1440, 900);
  assert.equal(mirrors.length, 4);
  assert.deepEqual(mirrors[0], { x: -240, y: 210, gain: 0.16 });
  assert.deepEqual(mirrors[1], { x: 2640, y: 210, gain: 0.14 });
  assert.deepEqual(mirrors[2], { x: 240, y: -210, gain: 0.15 });
  assert.deepEqual(mirrors[3], { x: 240, y: 1590, gain: 0.13 });
  for (const m of mirrors) {
    assert.ok(m.gain > 0 && m.gain < 0.35, 'edge reflections must be weak');
  }
});

test('slow-frame counter ignores warmup frames and trips fallback after sustained lag', () => {
  let state = { count: 0, shouldFallback: false };
  state = updateSlowFrameCounter(state.count, 500, true);
  assert.equal(state.count, 0);
  assert.equal(state.shouldFallback, false);

  for (let i = 0; i < WATER_CONFIG.slowFrameThresholdCount - 1; i += 1) {
    state = updateSlowFrameCounter(state.count, WATER_CONFIG.slowFrameMs + 10, false);
    assert.equal(state.shouldFallback, false);
  }
  state = updateSlowFrameCounter(state.count, WATER_CONFIG.slowFrameMs + 10, false);
  assert.equal(state.shouldFallback, true);
});

test('paper wave indents at impact origin and propagates farther along grain than across it', () => {
  const src = { x: 400, y: 300 };

  // Right after impact (t = 0.05s), the stamp depresses the paper downward beneath the S
  const centerDent = sampleSingleWaveHeight(src, src, 0.05);
  assert.ok(centerDent < -0.2, `expected downward stamp dent, got ${centerDent}`);

  // Orthotropic grain is rotated ~7 deg; measure energy along grain vs cross-grain at r = 175px
  const cosA = 0.9925;
  const sinA = 0.1219;
  const r = 175;
  const alongGrain = { x: src.x + r * cosA, y: src.y + r * sinA };
  const acrossGrain = { x: src.x - r * sinA, y: src.y + r * cosA };

  // Wavefront reaches along-grain sooner than cross-grain (anisotropic plate speed)
  const hAlong = sampleSingleWaveHeight(alongGrain, src, 0.24);
  const hAcross = sampleSingleWaveHeight(acrossGrain, src, 0.24);
  assert.notEqual(Math.abs(hAlong - hAcross), 0, 'paper response must be anisotropic');
  assert.ok(Math.abs(hAlong) > Math.abs(hAcross), 'wave front should arrive stronger along grain');
});

