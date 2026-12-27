export const INTRO_WORD = 'DARSHAN';

export const INTRO_TIMELINE = {
  /** Initial calm hold showing centered "DARSHAN" */
  holdEndMs: 460,
  /** Screen splits down the middle, "DARS" slides left, "SHAN" slides right */
  splitEndMs: 1120,
  /** Two S glyphs crouch, hop out, dance inward with squash/stretch & wiggles */
  danceEndMs: 2860,
  /** Both S glyphs meet, fuse into one S, and perform a celebratory tiny bounce */
  mergeEndMs: 3260,
  /** Merged S glows while intro background dissolves to reveal the real homepage */
  glowEndMs: 3640,
  /** Staggered split projectile flights + squash/bounce settle + full-page ripples (under 5s) */
  totalDurationMs: 4900,
  /** Safety timeout so scroll lock is always released even if rAF stalls */
  failsafeMs: 5350,
} as const;

export interface IntroEligibilityInput {
  reducedMotion: boolean;
  hash?: string;
}

/**
 * Pure predicate deciding whether the intro animation should run.
 * Plays on every load and refresh (even if the URL has a section hash)
 * unless the user prefers reduced motion.
 */
export function shouldPlayIntro({
  reducedMotion,
}: IntroEligibilityInput): boolean {
  return !reducedMotion;
}
