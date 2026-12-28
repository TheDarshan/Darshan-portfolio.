import { useReducedMotion } from 'motion/react';
import { SectionHeadingReveal } from './ScrollMotion';
import { StackedDeck, useCanUseStackedDeck } from './StackedDeck';

interface SkillGroup {
  id: string;
  heading: string;
  items: readonly string[];
}

const SKILL_GROUPS: readonly SkillGroup[] = [
  {
    id: 'languages',
    heading: 'Languages',
    items: ['Java', 'Python', 'JavaScript', 'TypeScript'],
  },
  {
    id: 'frontend',
    heading: 'Frontend',
    items: ['HTML', 'CSS', 'React', 'Tailwind CSS', 'Vite'],
  },
  {
    id: 'backend-deployment',
    heading: 'Backend & deployment',
    items: ['Firebase', 'Vercel'],
  },
  {
    id: 'tools-other',
    heading: 'Tools & other',
    items: ['Git', 'GitHub', 'SEO'],
  },
];

function SkillGroupCardBody({ group }: { group: SkillGroup }) {
  return (
    <div className="skill-deck-body">
      <h3 className="skill-deck-heading">{group.heading}</h3>
      <ul className="skill-deck-list">
        {group.items.map((name) => (
          <li className="skill-deck-name" key={name}>
            {name}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SkillsSection() {
  const canUseStack = useCanUseStackedDeck();
  const prefersReducedMotion = useReducedMotion();
  const useStackedMode = canUseStack && !prefersReducedMotion;

  return (
    <section
      id="skills"
      className={
        useStackedMode
          ? 'skills-section section-border is-stacked'
          : 'section section-border skills-section is-list'
      }
      aria-labelledby="skills-heading"
    >
      {useStackedMode ? (
        <StackedDeck
          items={SKILL_GROUPS}
          getKey={(group) => group.id}
          cardClassName="skill-deck-card stack-card"
          cardScrollStep="65vh"
          trackTestId="skills-scroll-track"
          stageTestId="skills-sticky-stage"
          renderHeader={() => (
            <h2 id="skills-heading" className="section-heading">
              Skills
            </h2>
          )}
          renderCard={(group) => <SkillGroupCardBody group={group} />}
        />
      ) : (
        <div className="container">
          <div className="section-head">
            <SectionHeadingReveal id="skills-heading" className="section-heading">
              Skills
            </SectionHeadingReveal>
          </div>

          <div className="skills-vertical-list" data-testid="skills-vertical-list">
            {SKILL_GROUPS.map((group) => (
              <article key={group.id} className="skill-deck-card">
                <SkillGroupCardBody group={group} />
              </article>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
