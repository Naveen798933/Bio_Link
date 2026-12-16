import type { SiteConfig } from '../types/content';

export const siteConfig: SiteConfig = {
  brandName: 'Python Mama',
  tagline: 'Code. Learn. Grow.',
  description:
    'Interactive Python education and curated tech career opportunities built for mobile learners and aspiring developers.',
  websiteUrl: 'https://pythonmama.in',
  logo: {
    src: '/logo/python-mama-logo.jpg',
    alt: 'Python Mama Official Logo',
    fallbackInitials: 'PM',
  },
  theme: {
    navyDeep: '#050914',
    navySurface: '#08101C',
    pythonBlue: '#3776AB',
    pythonBlueLight: '#38BDF8',
    pythonYellow: '#FFE100',
    pythonYellowWarm: '#FFD43B',
  },
  intro: {
    enabled: true,
    durationSeconds: 2.6,
    sessionStorageKey: 'pm_intro_seen_v1',
  },
  engagement: {
    enabled: true,
    delayMs: 30000,
    maxUnsolicitedPerSession: 1,
  },
  analytics: {
    provider:
      (import.meta.env.VITE_ANALYTICS_PROVIDER as 'vercel' | 'console' | 'none') ||
      'vercel',
  },
};
