import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { motion, useMotionValueEvent, useScroll, useTransform } from 'motion/react';
import type { MotionValue } from 'motion/react';
import {
  COVERED_DIM_OPACITY,
  COVERED_SCALE,
  getActiveCardIndex,
  getCoverRange,
  getEnterRange,
} from '../utils/stackMath';

export const STACK_MEDIA_QUERY = '(min-width: 960px) and (min-height: 700px)';

export function useCanUseStackedDeck(): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(STACK_MEDIA_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const mediaQuery = window.matchMedia(STACK_MEDIA_QUERY);
    const handleChange = (event: MediaQueryListEvent) => {
      setMatches(event.matches);
    };
    setMatches(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  return matches;
}

interface StackedDeckCardProps {
  index: number;
  total: number;
  progress: MotionValue<number>;
  className: string;
  style?: CSSProperties;
  children: ReactNode;
}

function StackedDeckCard({
  index,
  total,
  progress,
  className,
  style,
  children,
}: StackedDeckCardProps) {
  const enter = getEnterRange(index, total);
  const cover = getCoverRange(index, total);

  const y = useTransform(
    progress,
    index === 0 ? [0, 1] : [enter.start, enter.end],
    index === 0 ? ['0%', '0%'] : ['108%', '0%']
  );

  const scale = useTransform(
    progress,
    index === total - 1 ? [0, 1] : [cover.start, cover.end],
    index === total - 1 ? [1, 1] : [1, COVERED_SCALE]
  );

  const dimOpacity = useTransform(
    progress,
    index === total - 1 ? [0, 1] : [cover.start, cover.end],
    index === total - 1 ? [0, 0] : [0, COVERED_DIM_OPACITY]
  );

  const mergedStyle = {
    ...style,
    zIndex: index + 1,
    y,
    scale,
  } as unknown as CSSProperties;

  return (
    <motion.article className={className} data-card-index={index} style={mergedStyle}>
      {children}
      <motion.div
        className="stack-card-dim"
        aria-hidden="true"
        style={{ opacity: dimOpacity }}
      />
    </motion.article>
  );
}

export interface StackedDeckProps<T> {
  items: readonly T[];
  getKey: (item: T) => string;
  renderCard: (item: T, index: number, total: number) => ReactNode;
  renderHeader: (activeIndex: number, total: number) => ReactNode;
  getCardStyle?: (item: T, index: number) => CSSProperties | undefined;
  getActiveAccent?: (item: T) => string | undefined;
  getAnchorId?: (item: T) => string | undefined;
  cardClassName: string;
  cardScrollStep?: string;
  trackTestId?: string;
  stageTestId?: string;
}

export function StackedDeck<T>({
  items,
  getKey,
  renderCard,
  renderHeader,
  getCardStyle,
  getActiveAccent,
  getAnchorId,
  cardClassName,
  cardScrollStep = '95vh',
  trackTestId,
  stageTestId,
}: StackedDeckProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const total = items.length;

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    const nextIndex = getActiveCardIndex(latest, total);
    setActiveIndex((prev) => (prev === nextIndex ? prev : nextIndex));
  });

  const activeAccent = getActiveAccent ? getActiveAccent(items[activeIndex]) : undefined;

  return (
    <div
      ref={trackRef}
      className="projects-scroll-track"
      data-testid={trackTestId}
      style={
        {
          '--total-cards': total,
          '--card-scroll-step': cardScrollStep,
        } as CSSProperties
      }
    >
      {getAnchorId &&
        items.map((item, index) => {
          const anchorId = getAnchorId(item);
          if (!anchorId) return null;
          const anchorRatio = index === 0 ? 0 : index / (total - 1);
          return (
            <span
              key={anchorId}
              id={anchorId}
              className="stack-anchor"
              style={{ top: `calc(${anchorRatio} * (100% - 100svh))` }}
              aria-hidden="true"
            />
          );
        })}

      <div
        className="projects-sticky-stage"
        data-testid={stageTestId}
        style={
          activeAccent
            ? ({ '--active-accent': activeAccent } as CSSProperties)
            : undefined
        }
      >
        <div className="container stack-stage-inner">
          <div className="stack-stage-head">{renderHeader(activeIndex, total)}</div>

          <div className="stack-viewport">
            {items.map((item, index) => (
              <StackedDeckCard
                key={getKey(item)}
                index={index}
                total={total}
                progress={scrollYProgress}
                className={cardClassName}
                style={getCardStyle ? getCardStyle(item, index) : undefined}
              >
                {renderCard(item, index, total)}
              </StackedDeckCard>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
