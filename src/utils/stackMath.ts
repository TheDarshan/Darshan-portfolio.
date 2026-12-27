export const COVERED_SCALE = 0.92;
export const COVERED_DIM_OPACITY = 0.56;

export interface ScrollRange {
  start: number;
  end: number;
}

/**
 * Computes the normalized scroll range [start, end] during which card `index`
 * slides up from below to cover the previous card.
 * Card 0 starts resting at 0%.
 */
export function getEnterRange(index: number, totalCards: number): ScrollRange {
  if (totalCards <= 1 || index <= 0) {
    return { start: 0, end: 0 };
  }
  const transitions = totalCards - 1;
  const slotSize = 1 / transitions;
  const pad = Math.min(0.03, slotSize * 0.1);
  const start = (index - 1) * slotSize + pad;
  const end = index * slotSize - pad;
  return {
    start: Number(start.toFixed(4)),
    end: Number(end.toFixed(4)),
  };
}

/**
 * Computes the normalized scroll range [start, end] during which card `index`
 * scales down to COVERED_SCALE and dims as card `index + 1` covers it.
 */
export function getCoverRange(index: number, totalCards: number): ScrollRange {
  if (totalCards <= 1 || index >= totalCards - 1) {
    return { start: 1, end: 1 };
  }
  return getEnterRange(index + 1, totalCards);
}

/**
 * Returns the 0-based index of the card that visually owns the viewport for
 * a given scroll progress in [0, 1].
 */
export function getActiveCardIndex(progress: number, totalCards: number): number {
  if (totalCards <= 1) {
    return 0;
  }
  const clamped = Math.max(0, Math.min(1, progress));
  let active = 0;
  for (let i = 1; i < totalCards; i += 1) {
    const { start, end } = getEnterRange(i, totalCards);
    const midpoint = (start + end) / 2;
    if (clamped >= midpoint) {
      active = i;
    }
  }
  return active;
}

/**
 * Formats a human-readable card counter such as "2 / 4".
 */
export function formatCounter(index: number, totalCards: number): string {
  const safeTotal = Math.max(1, totalCards);
  const safeIndex = Math.max(0, Math.min(safeTotal - 1, index));
  return `${safeIndex + 1} / ${safeTotal}`;
}
