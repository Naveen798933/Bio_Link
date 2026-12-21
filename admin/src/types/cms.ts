export type AdminTab =
  | 'overview'
  | 'notes'
  | 'media'
  | 'questions'
  | 'careers'
  | 'students'
  | 'studio'
  | 'certificates'
  | 'corrections'
  | 'emails'
  | 'announcements'
  | 'settings'
  | 'audit';

export type QuickActionKind =
  | 'add-job'
  | 'add-internship'
  | 'add-company'
  | 'add-question'
  | 'add-notes'
  | 'upload-media'
  | 'create-announcement'
  | 'issue-certificate';

export interface AdminOverviewPayload {
  totalStudents: number;
  activeStudentsRecent: number;
  newRegistrationsRecent: number;
  publishedNoteDays: number[];
  totalQuestions: number;
  publishedQuestions: number;
  totalJobs: number;
  expiredOpportunities: number;
  completedAttempts: number;
  v3CertificatesIssued: number;
  pendingCorrections: number;
  failedEmails: number;
  storageBytesUsed: number;
  recentAuditLogs: AdminAuditLog[];
  studentsCount: number;
  activeStudentsCount: number;
  suspendedStudentsCount: number;
  notesPublishedCount: number;
  notesTotalCount: number;
  questionsPublishedCount: number;
  questionsTotalCount: number;
  companiesCount: number;
  activeJobsCount: number;
  activeInternshipsCount: number;
  draftOpportunitiesCount: number;
  officialCompletionsCount: number;
  grandAttemptsCount: number;
  grandPassedCount: number;
  certificatesIssuedCount: number;
  activeCertificatesCount: number;
  revokedCertificatesCount: number;
  pendingCorrectionsCount: number;
  emailsQueuedCount: number;
  emailsSentCount: number;
  emailsFailedCount: number;
  mediaCount: number;
  mediaTotalBytes: number;
  activitySeries: Array<{
    date: string;
    quizAttempts: number;
    registrations: number;
    jobClicks: number;
  }>;
  recentAdminActions: Array<AdminAuditLog>;
}

export interface AdminCompany {
  id: string;
  slug: string;
  name: string;
  logo: string | null;
  logoUrl?: string | null;
  brandColor: string;
  industry: string;
  shortDescription: string;
  fullDescription: string;
  businessActivities?: string | null;
  website: string | null;
  careersUrl: string | null;
  isActive: boolean;
  isIllustrative?: boolean;
  status: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface AdminOpportunity {
  id: string;
  slug: string;
  companyId: string;
  role: string;
  opportunityType: 'job' | 'internship';
  department?: string | null;
  location: string;
  locations: string[];
  workMode: 'Remote' | 'Hybrid' | 'On-site' | 'Not Disclosed';
  experience: string;
  isFresherEligible: boolean;
  employmentType: string;
  salary: string | null;
  stipend: string | null;
  eligibleDegrees: string[];
  eligibleBatches: string[];
  qualification: string | null;
  branches: string[];
  skills: string[];
  preferredSkills: string[];
  description: string;
  responsibilities: string[];
  requirements: string[];
  selectionProcess: string[];
  additionalRequirements?: string | null;
  applyUrl: string | null;
  applicationPlatform: string | null;
  sourceUrl: string | null;
  postedDate: string | null;
  expiryDate: string | null;
  lastVerifiedAt?: string | null;
  scheduledPublishAt?: string | null;
  publishedAt?: string | null;
  archivedAt?: string | null;
  status: string;
  rawStatus: string;
  featured: boolean;
  company?: AdminCompany;
}

export interface AdminQuestionOption {
  id: string;
  text: string;
}

export interface AdminTestCase {
  id: string;
  stdin: string;
  expectedOutput: string;
  isHidden: boolean;
  marksWeight: number;
  normalizeWhitespace?: boolean;
}

export interface AdminQuestion {
  id: string;
  dayNumber: number;
  topicId: string;
  conceptId: string;
  questionType:
    | 'single_mcq'
    | 'multi_mcq'
    | 'true_false'
    | 'predict_output'
    | 'fill_blank'
    | 'complete_code'
    | 'find_error'
    | 'write_program'
    | 'rearrange_code';
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  questionText: string;
  codeSnippet?: string;
  starterCode?: string;
  options?: AdminQuestionOption[];
  correctOptionIds?: string[];
  acceptedTextAnswers?: string[];
  referenceSolution?: string;
  sampleTestCases?: AdminTestCase[];
  hiddenTestCases?: AdminTestCase[];
  explanationEnglish: string;
  explanationTenglish?: string;
  maxMarks: number;
  estimatedSeconds?: number;
  status: 'draft' | 'published' | 'archived';
  version: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AdminMediaAsset {
  id: string;
  bucket: string;
  storagePath: string;
  publicUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  folder: string;
  title?: string | null;
  altText?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminStudent {
  id: string;
  displayName: string;
  certificateName: string | null;
  certificateNameConfirmedAt: string | null;
  roles: string[];
  totalXp: number;
  currentLevel: number;
  levelTitle: string;
  currentStreak: number;
  longestStreak: number;
  completedNoteDays: number[];
  accountStatus: string;
}

export interface AdminStudentDetail {
  profile: AdminStudent & {
    badgeIds?: string[];
    explanationLanguage?: string;
    mascotEnabled?: boolean;
  };
  officialCompletions: Array<{
    dayNumber: number;
    officialScore: number;
    officialMaxMarks: number;
    completedAt: string;
  }>;
  recentAttempts: Array<{
    id: string;
    quizTitle: string;
    category: string;
    marksObtained: number;
    maxMarks: number;
    accuracy: number;
    status: string;
    submittedAt: string | null;
  }>;
  certificates: AdminCertificate[];
  savedJobsCount: number;
}

export interface AdminCertificate {
  id: string;
  certificateCode: string;
  userId: string;
  certificateNameSnapshot: string;
  issuanceType?: string;
  awardTitle?: string;
  assessmentApplicable?: boolean;
  badgeTier: 'bronze' | 'silver' | 'gold' | 'platinum';
  totalCoursePoints: number;
  maxCoursePoints: number;
  grandTestScore: number;
  grandTestMax: number;
  grandTestPercentage: number;
  status: 'active' | 'revoked' | 'superseded';
  issuedAt: string;
}

export interface AdminCorrectionRequest {
  id: string;
  userId: string;
  currentName: string;
  requestedName: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  adminNotes?: string | null;
  createdAt: string;
}

export interface AdminEmailTemplate {
  id: string;
  name: string;
  subject: string;
  htmlBody: string;
  isEnabled: boolean;
  updatedAt?: string;
}

export interface AdminEmailOutboxRecord {
  id: string;
  recipientEmail: string;
  subject: string;
  templateId: string | null;
  status: string;
  attempts: number;
  providerMessageId?: string | null;
  lastError?: string | null;
  createdAt: string;
  sentAt?: string | null;
}

export interface AdminAnnouncement {
  id: string;
  title: string;
  body: string;
  placement: 'homepage' | 'notes' | 'quizzes' | 'careers' | 'global';
  priority: number;
  status: 'draft' | 'published' | 'archived';
  ctaLabel?: string | null;
  ctaUrl?: string | null;
  isActive: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface WebsiteCmsSettings {
  brandName: string;
  tagline: string;
  description: string;
  logoUrl: string;
  contactEmail: string;
  websiteUrl: string;
  instagramHandle: string;
  instagramUrl: string;
  instagramLatestPostUrl: string;
  youtubeHandle: string;
  youtubeUrl: string;
  youtubeLatestVideoUrl: string;
  showNotesSection: boolean;
  showQuizzesSection: boolean;
  showCareersSection: boolean;
  showFeaturedOpportunities: boolean;
  showAnnouncementsBanner: boolean;
  smartNotificationsEnabled: boolean;
  welcomePopupEnabled: boolean;
  jobAlertsEnabled: boolean;
  announcementAlertsEnabled: boolean;
  notificationAudience: 'all' | 'guests' | 'members';
  notificationPopupDelaySeconds: number;
  maintenanceMode: boolean;
  maintenanceMessage: string;
  heroBadgeNotes: string;
  heroBadgeQuizzes: string;
  heroBadgeCareers: string;
  certificateCourseTitle: string;
  certificatePassPercent: number;
}

export interface AdminAuditLog {
  id: string;
  adminUserId: string;
  action: string;
  targetTable: string;
  targetId: string;
  changes: Record<string, unknown>;
  createdAt: string;
}
