import type { CSSProperties } from 'react';
import { useReducedMotion } from 'motion/react';
import { PROJECTS } from '../data/projects';
import type { ProjectItem } from '../data/projects';
import { formatCounter } from '../utils/stackMath';
import { ProjectArtwork } from './ProjectArtwork';
import { ParallaxFrame, SectionHeadingReveal } from './ScrollMotion';
import { StackedDeck, useCanUseStackedDeck } from './StackedDeck';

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
        <StackedDeck
          items={PROJECTS}
          getKey={(project) => project.id}
          getAnchorId={(project) => project.id}
          getActiveAccent={(project) => project.accent}
          getCardStyle={(project) =>
            ({
              '--card-accent': project.accent,
              '--card-accent-soft': project.accentSoft,
            }) as CSSProperties
          }
          cardClassName="project-card stack-card"
          cardScrollStep="95vh"
          trackTestId="projects-scroll-track"
          stageTestId="projects-sticky-stage"
          renderHeader={(activeIndex, count) => (
            <>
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
                  {formatCounter(activeIndex, count)}
                </p>
              </div>
            </>
          )}
          renderCard={(project, index, count) => (
            <ProjectCardBody project={project} index={index} total={count} />
          )}
        />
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
