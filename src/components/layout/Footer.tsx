import { Link } from 'react-router-dom';
import { Instagram, Youtube } from 'lucide-react';
import { footerNavigation } from '../../data/navigation';
import { siteConfig } from '../../data/siteConfig';
import { useLivePublicSettings } from '../../hooks/useLiveContent';
import { getSafeExternalUrl } from '../../utils/validation';
import { trackEvent } from '../../services/analytics';

export function Footer() {
  const { data: liveSettings } = useLivePublicSettings();
  const brandName = liveSettings?.brandName || siteConfig.brandName;
  const tagline = liveSettings?.tagline || siteConfig.tagline;
  const instaUrl = getSafeExternalUrl(liveSettings?.instagramUrl);
  const ytUrl = getSafeExternalUrl(liveSettings?.youtubeUrl);

  return (
    <footer className="mt-16 border-t border-white/[0.07] bg-[#040711]/70 pb-24 md:pb-8 pt-8">
      <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-4 px-4 text-center sm:flex-row sm:text-left sm:px-6">
        <div>
          <p className="font-display text-sm font-semibold text-white">
            {brandName}{' '}
            <span className="text-slate-500">•</span>{' '}
            <span className="text-xs font-normal text-[#38BDF8]">
              {tagline}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Educational resources &amp; third-party career updates. Verify
            details on official employer websites.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-slate-400">
          {footerNavigation.map((item) => (
            <Link
              key={item.route}
              to={item.route}
              className="transition hover:text-white"
            >
              {item.label}
            </Link>
          ))}
          {instaUrl && (
            <a
              href={instaUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent('instagram_click', { location: 'footer' })}
              aria-label="Python Mama Instagram"
              className="inline-flex items-center gap-1 text-slate-300 transition hover:text-pink-300"
            >
              <Instagram className="h-3.5 w-3.5" />
            </a>
          )}
          {ytUrl && (
            <a
              href={ytUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent('youtube_click', { location: 'footer' })}
              aria-label="Python Mama YouTube"
              className="inline-flex items-center gap-1 text-slate-300 transition hover:text-red-400"
            >
              <Youtube className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </footer>
  );
}
