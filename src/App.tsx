import { useCallback, useEffect, useRef, useState } from 'react';
import { CinematicIntro } from './components/CinematicIntro';
import { StackedProjects } from './components/StackedProjects';
import { INTRO_TIMELINE, shouldPlayIntro } from './utils/introConfig';

const SKILLS = [
  { num: '01', name: 'HTML' },
  { num: '02', name: 'CSS' },
  { num: '03', name: 'Git' },
  { num: '04', name: 'Java' },
  { num: '05', name: 'Python' },
  { num: '06', name: 'React' },
  { num: '07', name: 'TypeScript' },
  { num: '08', name: 'Firebase' },
];

function readInitialIntroState(): boolean {
  if (typeof window === 'undefined') return false;

  let reducedMotion = false;
  if (typeof window.matchMedia === 'function') {
    reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  const hash = window.location.hash || '';
  return shouldPlayIntro({ reducedMotion, hash });
}

export default function App() {
  const [introActive, setIntroActive] = useState<boolean>(() => readInitialIntroState());
  const [introEverActive, setIntroEverActive] = useState<boolean>(() => introActive);
  const [introRunKey, setIntroRunKey] = useState<number>(0);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const sGap1Ref = useRef<HTMLSpanElement | null>(null);
  const sGap2Ref = useRef<HTMLSpanElement | null>(null);

  const completeIntro = useCallback(() => {
    setIntroActive(false);
  }, []);

  // Ensure bfcache restores (back/forward navigation) also replay the intro
  useEffect(() => {
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted && readInitialIntroState()) {
        setIntroRunKey((prev) => prev + 1);
        setIntroEverActive(true);
        setIntroActive(true);
      }
    };
    window.addEventListener('pageshow', handlePageShow);
    return () => window.removeEventListener('pageshow', handlePageShow);
  }, []);

  // Lock page scrolling while intro plays, and always restore cleanly on exit/unmount/failsafe
  useEffect(() => {
    if (!introActive) return undefined;

    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';

    const safetyRelease = window.setTimeout(() => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      setIntroActive(false);
    }, INTRO_TIMELINE.failsafeMs + 3500);

    return () => {
      window.clearTimeout(safetyRelease);
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
    };
  }, [introActive]);

  return (
    <>
      {introActive && (
        <CinematicIntro
          key={introRunKey}
          onComplete={completeIntro}
          pageRef={pageRef}
          gap1Ref={sGap1Ref}
          gap2Ref={sGap2Ref}
        />
      )}

      <div
        id="top"
        ref={pageRef}
        className={introEverActive ? 'intro-hero-settled' : undefined}
        inert={introActive || undefined}
      >
        <a className="skip-link" href="#main">
          Skip to main content
        </a>

        <header className="site-header">
          <div className="container header-inner">
            <a className="brand" href="#top">
              Darshan Bansal
            </a>

            <nav className="desktop-nav" aria-label="Primary navigation">
              <a href="#about">About</a>
              <a href="#projects">Projects</a>
              <a href="#skills">Skills</a>
              <a href="#contact">Contact</a>
            </nav>

            <div className="header-actions">
              <a className="btn btn-outline header-cta" href="mailto:bansaldarshan07@gmail.com">
                Email me
              </a>

              <details className="mobile-menu">
                <summary className="mobile-menu-trigger" aria-label="Toggle navigation menu">
                  <span className="menu-bars" aria-hidden="true">
                    <span />
                    <span />
                  </span>
                  <span className="menu-label">Menu</span>
                </summary>
                <nav className="mobile-nav" aria-label="Mobile navigation">
                  <a href="#about">About</a>
                  <a href="#projects">Projects</a>
                  <a href="#skills">Skills</a>
                  <a href="#contact">Contact</a>
                  <a className="mobile-email-link" href="mailto:bansaldarshan07@gmail.com">
                    Email me
                  </a>
                </nav>
              </details>
            </div>
          </div>
        </header>

        <main id="main">
          {/* HERO */}
          <section className="hero" aria-labelledby="hero-heading">
            <div className="container hero-inner">
              <p className="eyebrow animate-in delay-1">Portfolio</p>

              <h1 id="hero-heading" className="hero-title animate-in delay-2">
                {introActive ? (
                  <>
                    Dar
                    <span
                      ref={sGap1Ref}
                      className="hero-s-gap"
                      data-testid="hero-s-gap-1"
                      aria-hidden="true"
                    >
                      s
                    </span>
                    han Ban
                    <span
                      ref={sGap2Ref}
                      className="hero-s-gap"
                      data-testid="hero-s-gap-2"
                      aria-hidden="true"
                    >
                      s
                    </span>
                    al.
                  </>
                ) : (
                  'Darshan Bansal.'
                )}
                <br />
                I build things for <span className="hero-title-accent">problems I can see.</span>
              </h1>

              <p className="hero-sub animate-in delay-3">
                Student at Scaler School of Technology, Bangalore.
              </p>

              <div className="hero-actions animate-in delay-4">
                <a className="btn btn-primary btn-lg" href="#projects">
                  See projects
                </a>
                <a className="btn btn-outline btn-lg" href="mailto:bansaldarshan07@gmail.com">
                  Email me
                </a>
              </div>

              <nav className="hero-index animate-in delay-5" aria-label="Jump to project">
                <a href="#project-gym" className="hero-index-item">
                  <span className="mono-num">01</span>
                  <span>Gym Management System</span>
                </a>
                <a href="#project-75hard" className="hero-index-item">
                  <span className="mono-num">02</span>
                  <span>75 Hard Tracker</span>
                </a>
                <a href="#project-jeerot" className="hero-index-item">
                  <span className="mono-num">03</span>
                  <span>JEEROT</span>
                </a>
                <a href="#project-devbydarshan" className="hero-index-item">
                  <span className="mono-num">04</span>
                  <span>devbydarshan</span>
                </a>
              </nav>
            </div>
          </section>

          {/* ABOUT */}
          <section id="about" className="section section-border" aria-labelledby="about-heading">
            <div className="container editorial-grid">
              <div className="editorial-label">
                <h2 id="about-heading" className="section-heading">
                  About
                </h2>
              </div>

              <div className="editorial-body">
                <p className="about-lead">
                  I previously ran devbydarshan, building websites and learning SEO and web
                  development. Now I&apos;m building projects that lead toward something of my own.
                </p>

                <dl className="facts-list">
                  <div className="fact-item">
                    <dt>Studying at</dt>
                    <dd>Scaler School of Technology, Bangalore</dd>
                  </div>
                  <div className="fact-item">
                    <dt>Previously</dt>
                    <dd>Ran devbydarshan (web development freelancing &amp; SEO)</dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>

          {/* PROJECTS — Scroll-driven stacked card deck */}
          <StackedProjects />

          {/* SKILLS */}
          <section id="skills" className="section section-border" aria-labelledby="skills-heading">
            <div className="container">
              <div className="section-head">
                <h2 id="skills-heading" className="section-heading">
                  Skills
                </h2>
                <p className="section-count mono-num">08 tools &amp; languages</p>
              </div>

              <ul className="skills-grid">
                {SKILLS.map((skill) => (
                  <li className="skill-item" key={skill.num}>
                    <span className="mono-num">{skill.num}</span>
                    <span className="skill-name">{skill.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* CONTACT */}
          <section
            id="contact"
            className="section section-border contact-section"
            aria-labelledby="contact-heading"
          >
            <div className="container">
              <h2 id="contact-heading" className="eyebrow">
                Contact
              </h2>

              <a className="contact-email" href="mailto:bansaldarshan07@gmail.com">
                bansaldarshan07@gmail.com
              </a>

              <div className="contact-links">
                <a className="btn btn-primary btn-lg" href="mailto:bansaldarshan07@gmail.com">
                  Email me
                </a>
                <a
                  className="btn btn-outline btn-lg"
                  href="https://github.com/TheDarshan"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  GitHub
                </a>
                <a
                  className="btn btn-outline btn-lg"
                  href="https://www.linkedin.com/in/darshan-bansal-a04167253/"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  LinkedIn
                </a>
              </div>
            </div>
          </section>
        </main>

        <footer className="site-footer">
          <div className="container footer-inner">
            <p className="footer-meta">
              Darshan Bansal <span aria-hidden="true">·</span> Scaler School of Technology,
              Bangalore
            </p>
            <a className="footer-top" href="#top">
              Back to top
            </a>
          </div>
        </footer>
      </div>
    </>
  );
}
