import { describe, expect, it } from 'vitest';
import type { JobItem, PublicAnnouncement } from '../types/content';
import { buildSmartNotifications, canShowPopup, choosePopup, notificationAudienceMatches, safeNotificationHref, todayIst, WELCOME_SNOOZE_MS } from '../utils/smartNotifications';

const now = Date.parse('2026-12-21T07:00:00Z');
const job = (overrides: Partial<JobItem> = {}) => ({
  id: 'id1', slug: 'cognizant-process-executive', role: 'Process Executive',
  status: 'active', company: { name: 'Cognizant', isActive: true },
  publishedAt: '2026-12-21T06:00:00Z', location: 'Hyderabad', isFresherEligible: true,
  applyUrl: 'https://www.example.com/job', ...overrides,
}) as JobItem;
const ann = (overrides: Partial<PublicAnnouncement> = {}) => ({
  id: 'ann1', title: 'New notes', body: 'Read the lesson', placement: 'global',
  isActive: true, status: 'published', startsAt: '2026-12-21T06:00:00Z',
  endsAt: '2026-12-22T06:00:00Z', ctaLabel: 'Read', ctaUrl: '/notes',
  ...overrides,
}) as PublicAnnouncement;

describe('Smart notification feed', () => {
  it('creates a company-named notification from an actual new active job', () => {
    const [item] = buildSmartNotifications([job()], [], now);
    expect(item).toMatchObject({ title: 'Cognizant is hiring!', href: '/careers/job/cognizant-process-executive', kind: 'job' });
    expect(item.body).toContain('Process Executive');
  });

  it('excludes demo, closed, draft, future, old, missing company and invalid apply listings', () => {
    expect(buildSmartNotifications([
      job({ status: 'demo_preview' }), job({ status: 'closed' }),
      job({ status: 'draft' as JobItem['status'] }),
      job({ publishedAt: '2026-12-22T00:00:00Z' }),
      job({ publishedAt: '2026-11-25T00:00:00Z' }),
      job({ company: undefined }), job({ applyUrl: null }),
      job({ expiryDate: '2026-12-20' }),
    ], [], now)).toEqual([]);
    expect(todayIst(Date.parse('2026-12-21T19:00:00Z'))).toBe('2026-12-22');
    expect(buildSmartNotifications([job({ expiryDate: '2026-12-21' })], [], Date.parse('2026-12-21T19:00:00Z'))).toEqual([]);
  });

  it('does not expose inactive announcements or those outside their scheduled window', () => {
    expect(buildSmartNotifications([], [
      ann({isActive:false}), ann({status:'draft'}), ann({status:'archived'}),
      ann({startsAt:'2026-12-22T06:00:00Z'}), ann({endsAt:'2026-12-20T06:00:00Z'})
    ], now)).toEqual([]);
    expect(buildSmartNotifications([], [ann()], now)).toHaveLength(1);
    expect(buildSmartNotifications([job()], [ann()], now, false, false)).toEqual([]);
  });

  it('snoozes registration for seven days, excludes signed-in users, and avoids quiz/auth flows', () => {
    const alerts = buildSmartNotifications([job()], [ann()], now);
    expect(choosePopup(alerts, new Set(), '/', false, true, 0, now)?.kind).toBe('welcome');
    expect(choosePopup(alerts, new Set(), '/', false, true, now - WELCOME_SNOOZE_MS + 1, now)?.kind).toBe('announcement');
    expect(choosePopup(alerts, new Set(), '/', true, true, 0, now)?.kind).toBe('announcement');
    expect(choosePopup(alerts,new Set(alerts.map(a=>a.id)), '/', true, true, 0, now)).toBeUndefined();
    for (const path of ['/login','/register','/reset-password','/quiz/attempt/123','/quizzes/grand-test','/certificate/verify/123','/admin/analytics']) {
      expect(canShowPopup(path)).toBe(false);
      expect(choosePopup(alerts,new Set(),path,false,true,0,now)).toBeUndefined();
    }
  });

  it('respects placement and audience, and does not repeat the page already open', () => {
    const alerts = buildSmartNotifications([job()], [ann({placement:'notes'})], now);
    expect(choosePopup(alerts,new Set(),'/careers',true,true,0,now)?.kind).toBe('job');
    expect(choosePopup(alerts,new Set(),'/notes/day/12',true,true,0,now)?.kind).toBe('announcement');
    expect(choosePopup(alerts,new Set(),'/careers/job/cognizant-process-executive',true,true,0,now)).toBeUndefined();
    expect(notificationAudienceMatches('guests',true)).toBe(false);
    expect(notificationAudienceMatches('members',false)).toBe(false);
    expect(notificationAudienceMatches('all',true)).toBe(true);
  });

  it('rejects unsafe, protocol-relative, and social-group CTAs', () => {
    for (const url of ['javascript:alert(1)','//evil.example','https://t.me/example','https://whatsapp.com/channel/foo','https://user:password@example.com','/\\evil.example']) expect(safeNotificationHref(url)).toBeUndefined();
    expect(safeNotificationHref('/notes')).toBe('/notes');
    expect(safeNotificationHref('https://example.com/job')).toBe('https://example.com/job');
  });
});
