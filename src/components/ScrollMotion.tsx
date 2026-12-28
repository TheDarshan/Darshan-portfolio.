import { useRef } from 'react';
import type { ReactNode } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'motion/react';

interface SectionHeadingRevealProps {
  id: string;
  className?: string;
  children: ReactNode;
}

/**
 * Subtle compositor-only (transform + opacity) scroll reveal for section headings.
 * Respects prefers-reduced-motion automatically.
 */
export function SectionHeadingReveal({ id, className, children }: SectionHeadingRevealProps) {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return (
      <h2 id={id} className={className}>
        {children}
      </h2>
    );
  }

  return (
    <motion.h2
      id={id}
      className={className}
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.45 }}
      transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.h2>
  );
}

interface ParallaxFrameProps {
  className?: string;
  enabled?: boolean;
  children: ReactNode;
}

/**
 * Gentle transform-only vertical scroll parallax for project visuals in list mode.
 * Stays static when reduced motion is enabled or when used inside the stacked deck.
 */
export function ParallaxFrame({ className, enabled = true, children }: ParallaxFrameProps) {
  const ref = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const active = enabled && !prefersReducedMotion;

  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ['start end', 'end start'],
  });

  const y = useTransform(scrollYProgress, [0, 1], ['-2%', '2%']);

  return (
    <figure ref={ref} className={className}>
      {active ? (
        <motion.div className="parallax-media" style={{ y, scale: 1.045 }}>
          {children}
        </motion.div>
      ) : (
        children
      )}
    </figure>
  );
}
