import { googleEvent } from './googleAnalytics';
const visits = new Map<string, number>();
import { track } from '@vercel/analytics';
import { siteConfig } from '../data/siteConfig';
import { apiRequest, isBackendApiConfigured } from './apiClient';

export type AnalyticsEventName =
  | 'public_page_view'
  | 'homepage_visit'
  | 'notes_page_visit'
  | 'note_detail_visit'
  | 'pdf_download_click'
  | 'company_card_click'
  | 'job_detail_visit'
  | 'apply_now_click'
  | 'instagram_click'
  | 'youtube_click'
  | 'share_click'
  | 'notification_view'
  | 'notification_click'
  | 'notification_dismiss';

export function trackEvent(
  eventName: AnalyticsEventName,
  properties?: Record<string, string | number | boolean>
): void {
  if (eventName.endsWith('_visit') || eventName === 'public_page_view') {
    const key = eventName + location.pathname;
    const now = Date.now();
    if (now - (visits.get(key) ?? 0) < 1500) return;
    visits.set(key, now);
  }
  if (properties?.demoFallback) return;
  if (eventName !== 'public_page_view') {
    googleEvent(eventName === 'pdf_download_click' && properties?.action === 'open' ? 'pdf_open' : eventName, properties?.day);
  }
  const provider = siteConfig.analytics.provider;
  if (provider !== 'none' && eventName !== 'public_page_view') {
    try {
      if (provider === 'vercel') {
        track(eventName, properties);
      } else if (provider === 'console' && import.meta.env.DEV) {
        console.info('[PythonMama Analytics]', eventName, properties ?? {});
      }
    } catch {
      // Never break UX due to analytics errors
    }
  }

  if (
    isBackendApiConfigured() &&
    eventName !== 'homepage_visit' &&
    typeof window !== 'undefined'
  ) {
    void apiRequest('/api/analytics', {
      method: 'POST',
      body: JSON.stringify({ eventName, metadata: properties ?? {} }),
    }).catch(() => {});
  }
}
