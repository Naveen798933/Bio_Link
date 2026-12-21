import type { JobItem, PublicAnnouncement } from '../types/content';

export type NotificationKind = 'job' | 'announcement' | 'welcome';
export type NotificationAudience = 'all' | 'guests' | 'members';

export interface SmartNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string;
  href?: string;
  cta?: string;
  time: number;
  priority: number;
  placement?: PublicAnnouncement['placement'];
}

export const WELCOME_SNOOZE_MS = 7 * 86_400_000;
export const MAX_POPUPS_PER_SESSION = 2;
export const POPUP_COOLDOWN_MS = 90_000;
export const WELCOME: SmartNotification = {
  id: 'welcome',
  kind: 'welcome',
  title: 'Welcome, Mama!',
  body: 'Start learning Python for free, practice daily quizzes, track your progress and explore verified career updates.',
  href: '/register',
  cta: 'Create free account',
  time: 0,
  priority: 0,
};

function timestamp(value?: string | null): number {
  if (!value) return NaN;
  return Date.parse(value);
}

export function todayIst(now: number): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(now));
}

/** Only normal local routes or HTTPS destinations; never protocol-relative/social-group links. */
export function safeNotificationHref(raw?: string | null): string | undefined {
  const value = raw?.trim();
  if (!value || value.includes('\\') || Array.from(value).some(char => char.charCodeAt(0) < 32)) return undefined;
  if (value.startsWith('/') && !value.startsWith('//')) return value;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return undefined;
    if (/(^|\.)(whatsapp\.com|wa\.me|telegram\.org|telegram\.me|telegram\.dog|t\.me)$/i.test(url.hostname)) return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}

export function notificationAudienceMatches(audience: NotificationAudience | undefined, member: boolean) {
  return audience === 'guests' ? !member : audience === 'members' ? member : true;
}

export function canShowPopup(path: string): boolean {
  return path === '/' || path === '/quizzes' || /^\/(notes|careers|dashboard|profile|saved|leaderboard|about)(\/|$)/.test(path);
}

export function announcementMatchesPath(placement: PublicAnnouncement['placement'] | undefined, path: string) {
  if (!placement || placement === 'global') return true;
  if (placement === 'homepage') return path === '/';
  return path === '/' + placement || path.startsWith('/' + placement + '/');
}

export function buildSmartNotifications(
  jobs: readonly JobItem[],
  announcements: readonly PublicAnnouncement[],
  now: number,
  enableJobs = true,
  enableAnnouncements = true
): SmartNotification[] {
  const result: SmartNotification[] = [];
  if (enableJobs) for (const job of jobs) {
    // Prefer the real publication time; do not treat older job edits as new jobs.
    const published = timestamp(job.publishedAt || job.scheduledPublishAt || job.createdAt || job.postedDate);
    if (job.status !== 'active' || !job.id || !job.slug || !job.role || !job.company?.name ||
      job.company.isActive === false || !safeNotificationHref(job.applyUrl) ||
      !Number.isFinite(published) || published > now || now - published > WELCOME_SNOOZE_MS ||
      (job.expiryDate && job.expiryDate.slice(0, 10) < todayIst(now))) continue;
    result.push({
      id: 'job:' + job.id + ':' + published,
      kind: 'job', title: job.company.name + ' is hiring!',
      body: [job.role, job.location, job.isFresherEligible ? 'Freshers eligible' : ''].filter(Boolean).join(' · '),
      href: '/careers/job/' + encodeURIComponent(job.slug), cta: 'View job & apply',
      time: published, priority: 0,
    });
  }
  if (enableAnnouncements) for (const ann of announcements) {
    const start = timestamp(ann.startsAt);
    const end = timestamp(ann.endsAt);
    if (!ann.isActive || !ann.id || !ann.title || ann.status === 'archived' || ann.status === 'draft' ||
      (ann.startsAt && (!Number.isFinite(start) || start > now)) ||
      (ann.endsAt && (!Number.isFinite(end) || end <= now))) continue;
    const href = safeNotificationHref(ann.ctaUrl);
    const created = timestamp(ann.createdAt);
    result.push({
      id: 'announcement:' + ann.id + ':' + (Number.isFinite(start) ? start : ''),
      kind: 'announcement', title: ann.title, body: ann.body,
      href, cta: href ? ann.ctaLabel || 'View update' : undefined,
      time: Number.isFinite(start) ? start : Number.isFinite(created) ? created : 0,
      priority: Number.isFinite(ann.priority) ? ann.priority! : 0,
      placement: ann.placement,
    });
  }
  return [...new Map(result.sort((a, b) => b.time - a.time || b.priority - a.priority)
    .map(item => [item.id, item])).values()].slice(0, 40);
}

export function choosePopup(
  alerts: readonly SmartNotification[], read: ReadonlySet<string>, path: string,
  member: boolean, welcomeEnabled: boolean, welcomeShown: number, now: number
): SmartNotification | undefined {
  if (!canShowPopup(path)) return undefined;
  if (!member && welcomeEnabled && (!welcomeShown || now - welcomeShown >= WELCOME_SNOOZE_MS)) return WELCOME;
  return alerts.filter(item => !read.has(item.id) && announcementMatchesPath(item.placement, path) &&
    item.href !== path).sort((a, b) => {
      const p = (b.kind === 'announcement' ? 100 + b.priority : 0) -
        (a.kind === 'announcement' ? 100 + a.priority : 0);
      return p || b.time - a.time;
    })[0];
}
