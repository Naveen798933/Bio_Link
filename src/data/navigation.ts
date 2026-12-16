import type { HomepageSectionItem, PrimaryNavItem } from '../types/content';

export const primaryNavigation: PrimaryNavItem[] = [
  { id: 'home', label: 'Home', route: '/', icon: 'home' },
  { id: 'notes', label: 'Notes', route: '/notes', icon: 'book' },
  { id: 'quizzes', label: 'Quizzes', route: '/quizzes', icon: 'trophy' },
  { id: 'careers', label: 'Careers', route: '/careers', icon: 'briefcase' },
  { id: 'profile', label: 'Profile', route: '/dashboard', icon: 'user' },
];

export const footerNavigation = [
  { label: 'Leaderboard', route: '/leaderboard' },
  { label: 'Saved', route: '/saved' },
  { label: 'About', route: '/about' },
  { label: 'Privacy', route: '/privacy' },
  { label: 'Terms', route: '/terms' },
  { label: 'Disclaimer', route: '/disclaimer' },
];

/**
 * Extensible homepage navigation cards.
 * Initially ONLY Python Notes, Python Quizzes, and Jobs & Internships are enabled.
 */
export const homepageSections: HomepageSectionItem[] = [
  {
    id: 'python-notes',
    title: 'Python Notes',
    subtitle: 'Learn Python from Zero to Advanced.',
    cta: 'Explore Notes',
    route: '/notes',
    icon: 'code',
    accent: 'blue',
    enabled: true,
    badge: 'Day 01–08',
  },
  {
    id: 'python-quizzes',
    title: 'Python Quizzes',
    subtitle: 'Learn, Practice, Code and Challenge Yourself.',
    cta: 'Start Learning Challenge',
    route: '/quizzes',
    icon: 'trophy',
    accent: 'purple',
    enabled: true,
    badge: 'Quiz & Code',
  },
  {
    id: 'jobs-internships',
    title: 'Jobs & Internships',
    subtitle: 'Discover Your Next Career Opportunity.',
    cta: 'Explore Opportunities',
    route: '/careers',
    icon: 'briefcase',
    accent: 'yellow',
    enabled: true,
    badge: 'Tech Careers',
  },
  // Future extensible courses/sections (disabled until explicitly enabled)
  {
    id: 'c-programming',
    title: 'C Programming',
    subtitle: 'Master pointers, memory, and core logic.',
    cta: 'Explore C',
    route: '/notes',
    icon: 'terminal',
    accent: 'blue',
    enabled: false,
  },
  {
    id: 'java-programming',
    title: 'Java Programming',
    subtitle: 'Object-oriented mastery and enterprise backend skills.',
    cta: 'Explore Java',
    route: '/notes',
    icon: 'coffee',
    accent: 'yellow',
    enabled: false,
  },
  {
    id: 'javascript',
    title: 'JavaScript',
    subtitle: 'Modern ES6+, async workflows, and web apps.',
    cta: 'Explore JS',
    route: '/notes',
    icon: 'sparkles',
    accent: 'yellow',
    enabled: false,
  },
  {
    id: 'dsa',
    title: 'Data Structures & Algorithms',
    subtitle: 'Crack coding interviews with structured DSA patterns.',
    cta: 'Start DSA',
    route: '/quizzes',
    icon: 'folder-git',
    accent: 'purple',
    enabled: false,
  },
  {
    id: 'interview-prep',
    title: 'Interview Preparation',
    subtitle: 'Curated HR, technical, and resume guidance.',
    cta: 'Prepare Now',
    route: '/careers',
    icon: 'help-circle',
    accent: 'blue',
    enabled: false,
  },
];
