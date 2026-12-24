import type { SiteConfig } from '../types/content';

export const siteConfig: SiteConfig = {
  brandName: 'Python Mama',
  tagline: 'Learn. Practice. Get Hired.',
  description:
    'Learn Python in Telugu with Python Mama. Follow 100 Days of Python with free Tenglish notes, daily quizzes and a browser editor that shows each step.',
  websiteUrl: 'https://python-mama.vercel.app',
  logo: {
    src: '/logo/brand-320.webp',
    alt: 'Python Mama Official Logo',
    fallbackInitials: 'PM',
  },
  theme: {
    navyDeep: '#080F20',
    navySurface: '#101C30',
    pythonBlue: '#3776AB',
    pythonBlueLight: '#38BDF8',
    pythonYellow: '#FFD343',
    pythonYellowWarm: '#FFE100',
    success: '#22C55E',
    error: '#EF4444',
    achievementPurple: '#A78BFA',
  },
  intro: {
    enabled: true,
    durationSeconds: 1.4,
    sessionStorageKey: 'pm_intro_seen_v2',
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

/**
 * The admin "logo URL" setting often points at the original 180 KB JPG.
 * Serve the optimised 23 KB WebP for that file; keep any other custom URL.
 */
export function resolveLogoSrc(url?: string | null): string {
  if (!url || /\/logo\/python-mama-logo\.(jpe?g|png)$/i.test(url)) {
    return siteConfig.logo.src;
  }
  return url;
}
