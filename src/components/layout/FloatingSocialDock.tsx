import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import gsap from 'gsap';
import { Check, Instagram, Share2, X, Youtube } from 'lucide-react';
import { socialLinksConfig } from '../../services/contentService';
import { getSafeExternalUrl } from '../../utils/validation';
import { trackEvent } from '../../services/analytics';
import { BrandLogo } from '../common/BrandLogo';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useLivePublicSettings } from '../../hooks/useLiveContent';

export function FloatingSocialDock() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const { pathname } = useLocation();
  const reducedMotion = useReducedMotion();
  const { data: liveSettings } = useLivePublicSettings();

  const dockRef = useRef<HTMLDivElement>(null);
  const instaRef = useRef<HTMLAnchorElement>(null);
  const ytRef = useRef<HTMLAnchorElement>(null);
  const shareRef = useRef<HTMLButtonElement>(null);

  const isJobDetailPage = pathname.startsWith('/careers/job/');
  const isActiveQuiz = pathname.startsWith('/quiz/attempt/');

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (dockRef.current && !dockRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  useEffect(() => {
    const items = [instaRef.current, ytRef.current, shareRef.current].filter(
      Boolean
    );
    if (items.length === 0) return;

    if (reducedMotion) {
      gsap.set(items, {
        opacity: open ? 1 : 0,
        scale: open ? 1 : 0.6,
        x: (i) => (open ? [-56, -42, 0][i] : 0),
        y: (i) => (open ? [0, -48, -60][i] : 0),
        pointerEvents: open ? 'auto' : 'none',
      });
      return;
    }

    const targets = [
      { x: -62, y: 2 },
      { x: -48, y: -50 },
      { x: 0, y: -66 },
    ];

    if (open) {
      items.forEach((el, idx) => {
        gsap.fromTo(
          el,
          { x: 0, y: 0, scale: 0.4, opacity: 0 },
          {
            x: targets[idx].x,
            y: targets[idx].y,
            scale: 1,
            opacity: 1,
            duration: 0.36,
            delay: idx * 0.04,
            ease: 'back.out(1.7)',
            pointerEvents: 'auto',
          }
        );
      });
    } else {
      gsap.to(items, {
        x: 0,
        y: 0,
        scale: 0.4,
        opacity: 0,
        duration: 0.22,
        ease: 'power2.in',
        pointerEvents: 'none',
      });
    }
  }, [open, reducedMotion]);

  const handleShare = async () => {
    trackEvent('share_click', { location: 'floating_dock' });
    const shareUrl = window.location.origin;
    if (navigator.share) {
      try {
        await navigator.share({
          title: socialLinksConfig.share.title,
          text: socialLinksConfig.share.text,
          url: shareUrl,
        });
        setOpen(false);
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore restricted clipboard
    }
  };

  const instagramUrl = getSafeExternalUrl(
    liveSettings?.instagramUrl || socialLinksConfig.instagram.url
  );
  const youtubeUrl = getSafeExternalUrl(
    liveSettings?.youtubeUrl || socialLinksConfig.youtube.url
  );

  if (isActiveQuiz) return null;

  return (
    <div
      ref={dockRef}
      className={`fixed right-4 z-30 transition-all ${
        isJobDetailPage
          ? 'bottom-[9.6rem] md:bottom-6'
          : 'bottom-[5.2rem] md:bottom-6'
      }`}
    >
      <div className="relative flex items-center justify-center">
        {/* Radial glowing trail backdrop when open */}
        {open && (
          <div
            className="pointer-events-none absolute -inset-12 rounded-full bg-gradient-to-tr from-[#38BDF8]/15 via-transparent to-[#FFD43B]/15 blur-xl"
            aria-hidden="true"
          />
        )}

        {/* Instagram radial button */}
        <a
          ref={instaRef}
          href={instagramUrl ?? '#'}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackEvent('instagram_click', { location: 'dock' })}
          aria-label="Follow Python Mama on Instagram"
          title="Instagram"
          className="absolute flex h-11 w-11 items-center justify-center rounded-full border border-pink-400/40 bg-[#0A1128]/95 text-pink-300 opacity-0 shadow-[0_0_20px_rgba(244,114,182,0.3)] backdrop-blur-xl transition hover:scale-110 hover:text-white pointer-events-none"
        >
          <Instagram className="h-5 w-5" />
        </a>

        {/* YouTube radial button */}
        <a
          ref={ytRef}
          href={youtubeUrl ?? '#'}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackEvent('youtube_click', { location: 'dock' })}
          aria-label="Subscribe to Python Mama on YouTube"
          title="YouTube"
          className="absolute flex h-11 w-11 items-center justify-center rounded-full border border-red-400/40 bg-[#0A1128]/95 text-red-400 opacity-0 shadow-[0_0_20px_rgba(248,113,113,0.3)] backdrop-blur-xl transition hover:scale-110 hover:text-white pointer-events-none"
        >
          <Youtube className="h-5 w-5" />
        </a>

        {/* Share radial button */}
        <button
          ref={shareRef}
          type="button"
          onClick={handleShare}
          aria-label="Share Python Mama website"
          title={copied ? 'Link Copied!' : 'Share Website'}
          className="absolute flex h-11 w-11 items-center justify-center rounded-full border border-[#38BDF8]/40 bg-[#0A1128]/95 text-[#38BDF8] opacity-0 shadow-[0_0_20px_rgba(56,189,248,0.3)] backdrop-blur-xl transition hover:scale-110 hover:text-white pointer-events-none"
        >
          {copied ? (
            <Check className="h-5 w-5 text-emerald-400" />
          ) : (
            <Share2 className="h-5 w-5" />
          )}
        </button>

        {/* Central Python Mama Dock Trigger */}
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label={open ? 'Close social media dock' : 'Open social media dock'}
          className="relative flex h-12 w-12 items-center justify-center rounded-full border border-[#38BDF8]/55 bg-[#0A1128]/95 shadow-[0_8px_28px_rgba(0,0,0,0.65),0_0_20px_rgba(56,189,248,0.28)] backdrop-blur-xl transition hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD43B]"
        >
          {open ? (
            <X className="h-5 w-5 text-[#FFD43B]" />
          ) : (
            <BrandLogo size="sm" withRing={false} className="h-10 w-10" />
          )}
        </button>
      </div>
    </div>
  );
}
