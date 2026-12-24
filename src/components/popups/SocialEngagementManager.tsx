import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import gsap from 'gsap';
import {
  Instagram,
  MessageCircle,
  Share2,
  X,
  Youtube,
} from 'lucide-react';
import { siteConfig } from '../../data/siteConfig';
import { socialLinksConfig } from '../../services/contentService';
import { useLivePublicSettings } from '../../hooks/useLiveContent';
import {
  safeGetLocalStorage,
  safeGetSessionStorage,
  safeSetLocalStorage,
  safeSetSessionStorage,
} from '../../utils/storage';
import { getSafeExternalUrl } from '../../utils/validation';
import { trackEvent } from '../../services/analytics';
import { BrandLogo } from '../common/BrandLogo';
import { useReducedMotion } from '../../hooks/useReducedMotion';

type PopupVariant = 'instagram' | 'youtube' | 'notes' | 'jobs' | 'quiz';

const DISMISS_STORAGE_KEY = 'pm_popup_dismissed_v1';
const SESSION_SHOWN_KEY = 'pm_popup_session_shown_v1';

export function SocialEngagementManager() {
  const { pathname } = useLocation();
  const [visibleVariant, setVisibleVariant] = useState<PopupVariant | null>(
    null
  );
  const [sharedFeedback, setSharedFeedback] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  const pickVariant = useCallback((): PopupVariant => {
    if (pathname.startsWith('/notes')) return 'notes';
    if (pathname.startsWith('/careers')) return 'jobs';
    if (pathname.startsWith('/quiz/result/')) return 'quiz';
    return Math.random() > 0.5 ? 'instagram' : 'youtube';
  }, [pathname]);

  useEffect(() => {
    if (!siteConfig.engagement.enabled) return;

    const permanentlyDismissed = safeGetLocalStorage<boolean>(
      DISMISS_STORAGE_KEY,
      false
    );
    const alreadyShownInSession = safeGetSessionStorage(SESSION_SHOWN_KEY);

    if (permanentlyDismissed || alreadyShownInSession) return;

    const triggerPopup = () => {
      if (window.location.pathname.startsWith('/quiz/attempt/')) return;
      if (safeGetSessionStorage(SESSION_SHOWN_KEY)) return;
      safeSetSessionStorage(SESSION_SHOWN_KEY, '1');
      setVisibleVariant(pickVariant());
    };

    const mountTime = Date.now();
    const timer = window.setTimeout(
      triggerPopup,
      siteConfig.engagement.delayMs
    );

    const handleScrollEngagement = () => {
      // Allow meaningful interaction trigger only after intro & 12s reading time
      if (Date.now() - mountTime < 12000) return;
      const docHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight > 180 && window.scrollY / docHeight >= 0.45) {
        triggerPopup();
      }
    };

    window.addEventListener('scroll', handleScrollEngagement, { passive: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('scroll', handleScrollEngagement);
    };
  }, [pickVariant]);

  useEffect(() => {
    if (!visibleVariant || !cardRef.current || reducedMotion) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        cardRef.current,
        { y: 28, opacity: 0, scale: 0.94 },
        { y: 0, opacity: 1, scale: 1, duration: 0.42, ease: 'back.out(1.4)' }
      );
    }, cardRef);

    return () => ctx.revert();
  }, [visibleVariant, reducedMotion]);

  const closePopup = (rememberForever = false) => {
    if (rememberForever) {
      safeSetLocalStorage(DISMISS_STORAGE_KEY, true);
    }

    if (!cardRef.current || reducedMotion) {
      setVisibleVariant(null);
      return;
    }

    gsap.to(cardRef.current, {
      y: 20,
      opacity: 0,
      scale: 0.95,
      duration: 0.22,
      ease: 'power2.in',
      onComplete: () => setVisibleVariant(null),
    });
  };

  const handleShareNotes = async () => {
    trackEvent('share_click', { location: 'engagement_popup' });
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: socialLinksConfig.share.title,
          text: socialLinksConfig.share.text,
          url,
        });
        closePopup(false);
        return;
      } catch {
        // Fallback
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setSharedFeedback(true);
      setTimeout(() => setSharedFeedback(false), 2000);
    } catch {
      // Ignore
    }
  };

  const { data: liveSettings } = useLivePublicSettings();
  if (!visibleVariant) return null;

  const instaUrl = getSafeExternalUrl(
    liveSettings?.instagramUrl || socialLinksConfig.instagram.url
  );
  const ytUrl = getSafeExternalUrl(
    liveSettings?.youtubeUrl || socialLinksConfig.youtube.url
  );
  const latestPostUrl = getSafeExternalUrl(
    liveSettings?.instagramLatestPostUrl ||
      socialLinksConfig.instagram.latestPostUrl
  );
  const latestVideoUrl = getSafeExternalUrl(
    liveSettings?.youtubeLatestVideoUrl ||
      socialLinksConfig.youtube.latestVideoUrl
  );

  const popupCopy = socialLinksConfig.popups[visibleVariant];

  return (
    <div
      className="fixed inset-x-4 bottom-24 md:bottom-6 md:left-6 md:right-auto z-40 max-w-sm"
      role="dialog"
      aria-label={popupCopy.title}
    >
      <div
        ref={cardRef}
        className="relative overflow-hidden rounded-3xl border border-white/15 bg-[#0A1128]/95 p-5 shadow-[0_24px_60px_rgba(0,0,0,0.8)] backdrop-blur-2xl"
      >
        {/* Top ambient accent strip */}
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#38BDF8] via-[#3776AB] to-[#FFD43B]" />

        <button
          type="button"
          onClick={() => closePopup(false)}
          aria-label="Close popup"
          className="absolute right-3.5 top-3.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/5 text-slate-400 transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-start gap-3.5 pr-6">
          <BrandLogo size="sm" />
          <div>
            <h3 className="font-display text-base font-bold text-white">
              {popupCopy.title}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-300">
              {popupCopy.description}
            </p>
          </div>
        </div>

        {/* Action buttons per popup type */}
        <div className="mt-4 flex flex-wrap gap-2">
          {visibleVariant === 'instagram' && instaUrl && (
            <a
              href={instaUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent('instagram_click', { location: 'popup' })}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-pink-500 to-amber-500 px-4 py-2 text-xs font-semibold text-white shadow-lg transition hover:brightness-110"
            >
              <Instagram className="h-4 w-4" />
              {socialLinksConfig.popups.instagram.cta}
            </a>
          )}

          {visibleVariant === 'youtube' && ytUrl && (
            <a
              href={ytUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackEvent('youtube_click', { location: 'popup' })}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-red-600 to-rose-500 px-4 py-2 text-xs font-semibold text-white shadow-lg transition hover:brightness-110"
            >
              <Youtube className="h-4 w-4" />
              {socialLinksConfig.popups.youtube.cta}
            </a>
          )}

          {visibleVariant === 'quiz' && ytUrl && (
            <a
              href={ytUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackEvent('youtube_click', { location: 'quiz_popup' })
              }
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-red-600 to-rose-500 px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-110"
            >
              <Youtube className="h-3.5 w-3.5" />
              Subscribe for More Lessons
            </a>
          )}

          {visibleVariant === 'notes' && (
            <>
              {instaUrl && (
                <a
                  href={instaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackEvent('instagram_click', { location: 'notes_popup' })
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full pm-btn-blue px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-110"
                >
                  <Instagram className="h-3.5 w-3.5" />
                  Follow
                </a>
              )}
              <button
                type="button"
                onClick={handleShareNotes}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#FFD43B]/45 bg-[#FFD43B]/15 px-3.5 py-2 text-xs font-semibold text-[#FFD43B] transition hover:bg-[#FFD43B]/25"
              >
                <Share2 className="h-3.5 w-3.5" />
                {sharedFeedback ? 'Link Copied!' : 'Share Notes'}
              </button>
            </>
          )}

          {visibleVariant === 'jobs' && (
            <>
              {instaUrl && (
                <a
                  href={instaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackEvent('instagram_click', { location: 'jobs_popup' })
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-pink-500 to-amber-500 px-3 py-2 text-xs font-semibold text-white transition hover:brightness-110"
                >
                  <Instagram className="h-3.5 w-3.5" />
                  Follow on Instagram
                </a>
              )}
              {ytUrl && (
                <a
                  href={ytUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() =>
                    trackEvent('youtube_click', { location: 'jobs_popup' })
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-red-400/40 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-200 transition hover:bg-red-500/25"
                >
                  <Youtube className="h-3.5 w-3.5" />
                  Subscribe on YouTube
                </a>
              )}
            </>
          )}
        </div>

        {/* Optional Comment CTA */}
        {(latestPostUrl || latestVideoUrl) && (
          <div className="mt-3 flex items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-[11px] text-slate-400">
            <a
              href={latestVideoUrl ?? latestPostUrl ?? '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-slate-300 transition hover:text-[#38BDF8]"
            >
              <MessageCircle className="h-3.5 w-3.5 text-[#38BDF8]" />
              <span className="line-clamp-1">
                {socialLinksConfig.popups.commentPrompt}
              </span>
            </a>
            <button
              type="button"
              onClick={() => closePopup(true)}
              className="shrink-0 text-[11px] text-slate-400 underline-offset-2 hover:text-slate-300 hover:underline"
            >
              Don&apos;t show again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
