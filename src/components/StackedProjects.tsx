import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import type { MotionValue } from 'motion/react';
import { PROJECTS } from '../data/projects';
import type { ProjectItem } from '../data/projects';
import {
  COVERED_DIM_OPACITY,
  COVERED_SCALE,
  formatCounter,
  getActiveCardIndex,
  getCoverRange,
  getEnterRange,
} from '../utils/stackMath';
import { ProjectArtwork } from './ProjectArtwork';
import { ParallaxFrame, SectionHeadingReveal } from './ScrollMotion';

const STACK_MEDIA_QUERY = '(min-width: 960px) and (min-height: 700px)';

function useCanUseStackedDeck(): boolean {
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

interface ProjectCardBodyProps {
  project: ProjectItem;
  index: number;
  total: number;
  parallax?: boolean;
}

function ProjectCardBody({ project, index, total, parallax = false }: ProjectCardBodyProps) {
  return (
    <>
      {parallax ? (
        <ParallaxFrame className="project-visual">
          <ProjectArtwork kind={project.artworkKind} accent={project.accent} />
        </ParallaxFrame>
      ) : (
        <figure className="project-visual">
          <ProjectArtwork kind={project.artworkKind} accent={project.accent} />
        </figure>
      )}

      <div className="project-content">
        <div className="project-meta-row">
          <div className="project-meta">
            <span className="mono-num project-index">{project.index}</span>
            <span className="sep" aria-hidden="true">
              ·
            </span>
            <span className={project.isStageHighlight ? 'stage-label' : undefined}>
              {project.category}
            </span>
          </div>

          <span className="card-counter mono-num" aria-label={`Project ${index + 1} of ${total}`}>
            {formatCounter(index, total)}
          </span>
        </div>

        <h3 className="project-title">{project.title}</h3>

        {project.quote && <p className="project-quote">{project.quote}</p>}

        <div className="project-details">
          {project.details.map((row) => (
            <div className="detail-row" key={row.label}>
              <h4 className="detail-label">{row.label}</h4>
              {row.isStack && row.stackItems ? (
                <p className="stack-line">
                  {row.stackItems.map((tech) => (
                    <span key={tech} className="stack-token">
                      {tech}
                    </span>
                  ))}
                </p>
              ) : (
                <p className={row.isMono ? 'mono-inline' : undefined}>{row.value}</p>
              )}
            </div>
          ))}
        </div>

        <div className="project-footer">
          <a
            className="project-link"
            href={project.url}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span>{project.displayUrl}</span>
            <svg
              className="arrow-icon"
              viewBox="0 0 20 20"
              width="18"
              height="18"
              aria-hidden="true"
            >
              <path
                d="M5 15L15 5M15 5H7M15 5V13"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="square"
              />
            </svg>
          </a>
        </div>
      </div>
    </>
  );
}

interface StackedCardProps {
  project: ProjectItem;
  index: number;
  total: number;
  progress: MotionValue<number>;
}

function StackedCard({ project, index, total, progress }: StackedCardProps) {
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

  const styleVars = {
    '--card-accent': project.accent,
    '--card-accent-soft': project.accentSoft,
    zIndex: index + 1,
    y,
    scale,
  } as unknown as CSSProperties;

  return (
    <motion.article
      className="project-card stack-card"
      data-card-index={index}
      style={styleVars}
    >
      <ProjectCardBody project={project} index={index} total={total} />
      <motion.div
        className="stack-card-dim"
        aria-hidden="true"
        style={{ opacity: dimOpacity }}
      />
    </motion.article>
  );
}

function StackedDeckDesktop() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const total = PROJECTS.length;

  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: ['start start', 'end end'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    const nextIndex = getActiveCardIndex(latest, total);
    setActiveIndex((prev) => (prev === nextIndex ? prev : nextIndex));
  });

  const activeProject = PROJECTS[activeIndex];

  return (
    <div
      ref={trackRef}
      className="projects-scroll-track"
      data-testid="projects-scroll-track"
      style={{ '--total-cards': total } as CSSProperties}
    >
      {/* Anchor targets so hero links scroll directly to the matching card position */}
      {PROJECTS.map((project, index) => {
        const anchorRatio = index === 0 ? 0 : index / (total - 1);
        return (
          <span
            key={project.id}
            id={project.id}
            className="stack-anchor"
            style={{ top: `calc(${anchorRatio} * (100% - 100svh))` }}
            aria-hidden="true"
          />
        );
      })}

      <div
        className="projects-sticky-stage"
        data-testid="projects-sticky-stage"
        style={{ '--active-accent': activeProject.accent } as CSSProperties}
      >
        <div className="container stack-stage-inner">
          <div className="stack-stage-head">
            <h2 id="projects-heading" className="section-heading">
              Projects
            </h2>

            <div className="stack-status">
              <div className="stack-progress-bars" aria-hidden="true">
                {PROJECTS.map((project, index) => (
                  <span
                    key={project.id}
                    className={`stack-bar ${index === activeIndex ? 'is-active' : ''}`}
                    style={
                      index === activeIndex
                        ? ({ backgroundColor: project.accent } as CSSProperties)
                        : undefined
                    }
                  />
                ))}
              </div>
              <p
                className="stack-counter mono-num"
                aria-live="polite"
                aria-atomic="true"
                data-testid="stack-counter"
              >
                {formatCounter(activeIndex, total)}
              </p>
            </div>
          </div>

          <div className="stack-viewport">
            {PROJECTS.map((project, index) => (
              <StackedCard
                key={project.id}
                project={project}
                index={index}
                total={total}
                progress={scrollYProgress}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function StackedProjects() {
  const canUseStack = useCanUseStackedDeck();
  const prefersReducedMotion = useReducedMotion();
  const useStackedMode = canUseStack && !prefersReducedMotion;
  const total = PROJECTS.length;

  return (
    <section
      id="projects"
      className={
        useStackedMode
          ? 'projects-section section-border is-stacked'
          : 'section section-border projects-section is-list'
      }
      aria-labelledby="projects-heading"
    >
      {useStackedMode ? (
        <StackedDeckDesktop />
      ) : (
        <div className="container">
          <div className="section-head">
            <SectionHeadingReveal id="projects-heading" className="section-heading">
              Projects
            </SectionHeadingReveal>
            <p className="section-count mono-num">04 selected works</p>
          </div>

          <div className="projects-stack" data-testid="projects-vertical-list">
            {PROJECTS.map((project, index) => (
              <article
                key={project.id}
                id={project.id}
                className="project-card"
                style={
                  {
                    '--card-accent': project.accent,
                    '--card-accent-soft': project.accentSoft,
                  } as CSSProperties
                }
              >
                <ProjectCardBody project={project} index={index} total={total} parallax />
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
