import { Instagram, Sparkles, Youtube } from 'lucide-react';
import { siteConfig } from '../data/siteConfig';
import { useLivePublicSettings } from '../hooks/useLiveContent';
import { usePageMeta } from '../hooks/usePageMeta';
import { getSafeExternalUrl } from '../utils/validation';
import { BrandLogo } from '../components/common/BrandLogo';

export function AboutPage() {
  const { data: liveSettings } = useLivePublicSettings();
  const brandName = liveSettings?.brandName || siteConfig.brandName;
  const tagline = liveSettings?.tagline || siteConfig.tagline;

  usePageMeta(
    `About — ${brandName}`,
    `Learn about ${brandName}: ${tagline}`
  );

  const instaUrl = getSafeExternalUrl(liveSettings?.instagramUrl);
  const ytUrl = getSafeExternalUrl(liveSettings?.youtubeUrl);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section className="rounded-3xl border border-white/10 bg-[#0A1128]/80 p-6 sm:p-8 backdrop-blur-xl">
        <div className="flex items-center gap-4">
          <BrandLogo size="lg" />
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              About {brandName}
            </h1>
            <p className="mt-1 text-xs font-semibold uppercase tracking-[0.2em] text-[#38BDF8]">
              {tagline}
            </p>
          </div>
        </div>

        <div className="mt-6 space-y-4 text-sm leading-relaxed text-slate-300">
          <p>
            Python Mama helps Telugu-speaking students learn Python through short
            videos, free notes and hands-on exercises. Our Tenglish explanations
            use Telugu written in English letters so you can follow the lesson
            and read the Python code side by side.
          </p>
          <p>
            Our mission is simple: break down Python programming into clear,
            day-by-day lessons through our <strong>100 Days of Python</strong>{' '}
            series while helping learners discover genuine tech jobs and
            internships without noise or paywalls.
          </p>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          {instaUrl && (
            <a
              href={instaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-amber-500 px-5 py-2.5 text-xs font-semibold text-white"
            >
              <Instagram className="h-4 w-4" />
              Follow on Instagram
            </a>
          )}
          {ytUrl && (
            <a
              href={ytUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-red-600 to-rose-500 px-5 py-2.5 text-xs font-semibold text-white"
            >
              <Youtube className="h-4 w-4" />
              Subscribe on YouTube
            </a>
          )}
        </div>
      </section>

      <section className="rounded-3xl border border-white/10 bg-[#0A1128]/70 p-6 text-sm text-slate-300">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
          <Sparkles className="h-4 w-4 text-[#FFD43B]" />
          Zero Registration Barrier
        </h2>
        <p className="mt-2">
          All free study notes, progress tracking, and saved opportunity lists
          run directly in your browser so you can start learning immediately.
        </p>
      </section>
    </div>
  );
}
