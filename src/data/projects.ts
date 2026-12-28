export interface ProjectDetailRow {
  label: string;
  value: string;
  isMono?: boolean;
  isStack?: boolean;
  stackItems?: string[];
}

export interface ProjectItem {
  id: string;
  index: string;
  category: string;
  isStageHighlight?: boolean;
  title: string;
  quote?: string;
  accent: string;
  accentSoft: string;
  details: ProjectDetailRow[];
  url: string;
  displayUrl: string;
  artworkKind: 'gym' | 'hard75' | 'jeerot' | 'devbydarshan';
}

export const PROJECTS: ProjectItem[] = [
  {
    id: 'project-gym',
    index: '01',
    category: 'Web application',
    title: 'Gym Management System',
    accent: '#c8ff00',
    accentSoft: 'rgba(200, 255, 0, 0.14)',
    details: [
      {
        label: 'Problem',
        value: 'My gym tracked members on paper. I built a digital system to replace it.',
      },
      {
        label: 'Build note',
        value: 'A stubborn export bug took days to crack; fixed it with AI help.',
      },
      {
        label: 'Demo login',
        value: 'demo / demo@123',
        isMono: true,
      },
    ],
    url: 'https://management-sy.vercel.app',
    displayUrl: 'management-sy.vercel.app',
    artworkKind: 'gym',
  },
  {
    id: 'project-75hard',
    index: '02',
    category: 'Multi-user web app',
    title: '75 Hard Tracker',
    accent: '#38e8d8',
    accentSoft: 'rgba(56, 232, 216, 0.14)',
    details: [
      {
        label: 'What it does',
        value:
          'Multi-user 75 Hard tracker with daily checklists, auto-saved logs, a 75-day grid, timezones, units, and data export. Includes verified Google/email sign-in, per-user isolation, and light/dark mode.',
      },
      {
        label: 'Stack',
        value: 'React · TypeScript · Vite · Tailwind · Firebase · Vercel',
        isStack: true,
        stackItems: ['React', 'TypeScript', 'Vite', 'Tailwind', 'Firebase', 'Vercel'],
      },
    ],
    url: 'https://the75hardchallenge007.vercel.app',
    displayUrl: 'the75hardchallenge007.vercel.app',
    artworkKind: 'hard75',
  },
  {
    id: 'project-jeerot',
    index: '03',
    category: 'Waitlist stage',
    isStageHighlight: true,
    title: 'JEEROT',
    quote: '“Rot your screen time, not your rank.”',
    accent: '#ff8a3d',
    accentSoft: 'rgba(255, 138, 61, 0.14)',
    details: [
      {
        label: 'What it does',
        value:
          'Mobile-first waitlist for short animated JEE concept videos. Features swipeable teasers, an interactive Physics demo, duplicate-safe signups, and an admin CSV export.',
      },
      {
        label: 'Stack',
        value: 'React · TypeScript · Vite · Tailwind · Firebase',
        isStack: true,
        stackItems: ['React', 'TypeScript', 'Vite', 'Tailwind', 'Firebase'],
      },
    ],
    url: 'https://jeerot.vercel.app',
    displayUrl: 'jeerot.vercel.app',
    artworkKind: 'jeerot',
  },
  {
    id: 'project-devbydarshan',
    index: '04',
    category: 'Past venture',
    title: 'devbydarshan',
    accent: '#69b7ff',
    accentSoft: 'rgba(105, 183, 255, 0.14)',
    details: [
      {
        label: 'Overview',
        value: 'Former web development freelancing brand and personal site, built with AI help.',
      },
    ],
    url: 'https://devbydarshan.vercel.app',
    displayUrl: 'devbydarshan.vercel.app',
    artworkKind: 'devbydarshan',
  },
];
