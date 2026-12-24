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
    <footer className="mt-20 border-t border-white/[0.06] bg-[#050913]/80 pb-28 pt-10 md:pb-10">
      <div className="mx-auto grid max-w-5xl gap-8 px-4 sm:px-6 md:grid-cols-[1.2fr_1fr] md:items-start">
        <div className="text-center md:text-left">
          <p className="font-display text-base font-bold text-white">{brandName}</p>
          <p className="mt-0.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#FFD343]/85">
            {tagline}
          </p>
          <p className="mx-auto mt-3 max-w-sm text-xs leading-5 text-slate-400 md:mx-0">
            Educational resources &amp; third-party career updates. Verify
            details on official employer websites.
          </p>
          {(instaUrl || ytUrl) && (
            <div className="mt-4 flex items-center justify-center gap-2 md:justify-start">
              {instaUrl && (
                <a
                  href={instaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackEvent('instagram_click', { location: 'footer' })}
                  aria-label="Python Mama Instagram"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-slate-300 transition hover:border-pink-400/40 hover:text-pink-300"
                >
                  <Instagram className="h-4 w-4" />
                </a>
              )}
              {ytUrl && (
                <a
                  href={ytUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => trackEvent('youtube_click', { location: 'footer' })}
                  aria-label="Python Mama YouTube"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] text-slate-300 transition hover:border-red-400/40 hover:text-red-400"
                >
                  <Youtube className="h-4 w-4" />
                </a>
              )}
            </div>
          )}
        </div>

        <nav aria-label="Footer" className="grid grid-cols-3 gap-x-4 gap-y-2.5 text-center text-xs md:text-left">
          {footerNavigation.map((item) => (
            <Link
              key={item.route}
              to={item.route}
              className="rounded py-1 text-slate-400 transition hover:text-white"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="mx-auto mt-8 max-w-5xl px-4 sm:px-6">
        <p className="border-t border-white/[0.05] pt-5 text-center text-[11px] text-slate-500 md:text-left">
          &copy; {new Date().getFullYear()} {brandName}. Made for learners in Telugu.
        </p>
      </div>
    </footer>
  );
}
