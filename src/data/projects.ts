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
        value: 'My gym managed members on pen and paper, so I built a system for it.',
      },
      {
        label: 'Build note',
        value:
          'The hardest part was an export bug that blocked me for days; I fixed it with AI help.',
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
          'Multi-user tracker for the 75 Hard challenge: daily checklist, auto-saved logs, 75-day progress grid, timezone and unit support, Google/email sign-in with verification, per-user data isolation, data export, light/dark mode.',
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
          'A mobile-first waitlist site for short animated JEE concept videos: swipeable teaser cards, interactive Physics example, duplicate-safe waitlist, admin dashboard with CSV export.',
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
        value:
          'My former web development freelancing brand and personal site, built with AI assistance.',
      },
    ],
    url: 'https://devbydarshan.vercel.app',
    displayUrl: 'devbydarshan.vercel.app',
    artworkKind: 'devbydarshan',
  },
];
