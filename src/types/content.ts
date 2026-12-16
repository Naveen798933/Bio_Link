export interface BrandTheme {
  navyDeep: string;
  navySurface: string;
  pythonBlue: string;
  pythonBlueLight: string;
  pythonYellow: string;
  pythonYellowWarm: string;
  success: string;
  error: string;
  achievementPurple: string;
}

export interface SiteConfig {
  brandName: string;
  tagline: string;
  description: string;
  websiteUrl: string;
  logo: {
    src: string;
    alt: string;
    fallbackInitials: string;
  };
  theme: BrandTheme;
  intro: {
    enabled: boolean;
    durationSeconds: number;
    sessionStorageKey: string;
  };
  engagement: {
    enabled: boolean;
    delayMs: number;
    maxUnsolicitedPerSession: number;
  };
  analytics: {
    provider: 'vercel' | 'console' | 'none';
  };
}

export interface HomepageSectionItem {
  id: string;
  title: string;
  subtitle: string;
  cta: string;
  route: string;
  icon:
    | 'code'
    | 'briefcase'
    | 'coffee'
    | 'terminal'
    | 'sparkles'
    | 'help-circle'
    | 'zap'
    | 'file-text'
    | 'graduation-cap'
    | 'award'
    | 'folder-git'
    | 'trophy';
  accent: 'blue' | 'yellow' | 'purple';
  enabled: boolean;
  badge?: string;
}

export interface PrimaryNavItem {
  id: string;
  label: string;
  route: string;
  icon: 'home' | 'book' | 'trophy' | 'briefcase' | 'user';
}

export type NoteStatus = 'published' | 'coming_soon';

export interface NoteCodeSnippet {
  title: string;
  code: string;
  output?: string;
}

export interface HandwrittenPageAsset {
  pageNumber: number;
  imageUrl: string;
  caption?: string;
}

export interface NoteItem {
  id: string;
  day: number;
  title: string;
  description: string;
  summary: string;
  keyTakeaways: string[];
  codeSnippet?: NoteCodeSnippet;
  handwrittenPages?: HandwrittenPageAsset[];
  pdfUrl: string | null;
  videoUrl: string | null;
  publishedDate: string | null;
  status: NoteStatus;
  isPublic?: boolean;
  tags: string[];
}

export interface CompanyItem {
  id: string;
  slug: string;
  name: string;
  logo: string | null;
  brandColor: string;
  industry: string;
  shortDescription: string;
  fullDescription: string;
  businessActivities?: string;
  website: string | null;
  careersUrl: string | null;
  isActive: boolean;
  isIllustrative?: boolean;
}

export type OpportunityType = 'job' | 'internship';
export type WorkMode = 'Remote' | 'Hybrid' | 'On-site';
export type JobStatus = 'active' | 'closed' | 'demo_preview';

export interface JobItem {
  id: string;
  slug: string;
  companyId: string;
  role: string;
  opportunityType: OpportunityType;
  location: string;
  workMode: WorkMode;
  experience: string;
  isFresherEligible: boolean;
  employmentType: string;
  salary: string | null;
  stipend: string | null;
  eligibleDegrees?: string[];
  eligibleBatches: string[];
  qualification: string | null;
  branches: string[];
  skills: string[];
  preferredSkills?: string[];
  description: string;
  responsibilities: string[];
  requirements: string[];
  selectionProcess: string[];
  additionalRequirements?: string[];
  applyUrl: string | null;
  applicationPlatform?: string | null;
  sourceUrl: string | null;
  postedDate: string | null;
  expiryDate: string | null;
  lastVerifiedAt: string | null;
  status: JobStatus;
  featured: boolean;
}

export interface SocialLinksConfig {
  instagram: {
    handle: string;
    url: string;
    latestPostUrl: string;
  };
  youtube: {
    handle: string;
    url: string;
    latestVideoUrl: string;
  };
  share: {
    title: string;
    text: string;
    url: string;
  };
  popups: {
    instagram: {
      title: string;
      description: string;
      cta: string;
    };
    youtube: {
      title: string;
      description: string;
      cta: string;
    };
    notes: {
      title: string;
      description: string;
    };
    jobs: {
      title: string;
      description: string;
    };
    quiz: {
      title: string;
      description: string;
    };
    commentPrompt: string;
  };
}

export type CareerCategoryFilter =
  | 'all'
  | 'job'
  | 'internship'
  | 'fresher'
  | 'experienced'
  | 'remote'
  | 'recent';
