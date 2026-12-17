import { track } from '@vercel/analytics';
import { siteConfig } from '../data/siteConfig';
import { apiRequest, isBackendApiConfigured } from './apiClient';

export type AnalyticsEventName =
  | 'homepage_visit'
  | 'notes_page_visit'
  | 'note_detail_visit'
  | 'pdf_download_click'
  | 'company_card_click'
  | 'job_detail_visit'
  | 'apply_now_click'
  | 'instagram_click'
  | 'youtube_click'
  | 'share_click';

export function trackEvent(
  eventName: AnalyticsEventName,
  properties?: Record<string, string | number | boolean>
): void {
  const provider = siteConfig.analytics.provider;
  if (provider !== 'none') {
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
