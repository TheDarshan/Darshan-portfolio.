import test from 'node:test';
import assert from 'node:assert/strict';
import { INTRO_TIMELINE, INTRO_WORD, shouldPlayIntro } from './introConfig';

test('intro word is DARSHAN and total duration stays strictly under 5 seconds', () => {
  assert.equal(INTRO_WORD, 'DARSHAN');
  assert.ok(INTRO_TIMELINE.glowEndMs > INTRO_TIMELINE.mergeEndMs);
  assert.ok(INTRO_TIMELINE.totalDurationMs > INTRO_TIMELINE.glowEndMs);
  assert.ok(INTRO_TIMELINE.totalDurationMs < 5000);
  assert.ok(INTRO_TIMELINE.failsafeMs > INTRO_TIMELINE.totalDurationMs);
});

test('shouldPlayIntro plays on every load/refresh regardless of URL hash unless reduced motion is set', () => {
  assert.equal(shouldPlayIntro({ reducedMotion: false, hash: '' }), true);
  assert.equal(shouldPlayIntro({ reducedMotion: false, hash: '#' }), true);
  assert.equal(shouldPlayIntro({ reducedMotion: false, hash: '#top' }), true);
  assert.equal(shouldPlayIntro({ reducedMotion: false, hash: '#projects' }), true);
  assert.equal(shouldPlayIntro({ reducedMotion: false, hash: '#contact' }), true);

  assert.equal(shouldPlayIntro({ reducedMotion: true, hash: '' }), false);
  assert.equal(shouldPlayIntro({ reducedMotion: true, hash: '#projects' }), false);
});
