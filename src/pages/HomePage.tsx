import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import {
  ArrowRight,
  Award,
  Briefcase,
  Code2,
  Coffee,
  FileText,
  FolderGit2,
  GraduationCap,
  HelpCircle,
  Instagram,
  Sparkles,
  Terminal,
  Youtube,
  Zap,
} from 'lucide-react';
import { homepageSections } from '../data/navigation';
import { siteConfig } from '../data/siteConfig';
import { socialLinksConfig } from '../services/contentService';
import { getSafeExternalUrl } from '../utils/validation';
import { trackEvent } from '../services/analytics';
import { usePageMeta } from '../hooks/usePageMeta';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { BrandLogo } from '../components/common/BrandLogo';
import { CylindricalCard } from '../components/cards/CylindricalCard';
import { MagneticButton } from '../components/common/MagneticButton';
import type { HomepageSectionItem } from '../types/content';

const SECTION_ICONS: Record<HomepageSectionItem['icon'], typeof Code2> = {
  code: Code2,
  briefcase: Briefcase,
  coffee: Coffee,
  terminal: Terminal,
  sparkles: Sparkles,
  'help-circle': HelpCircle,
  zap: Zap,
  'file-text': FileText,
  'graduation-cap': GraduationCap,
  award: Award,
  'folder-git': FolderGit2,
};

export function HomePage() {
  usePageMeta(
    `${siteConfig.brandName} — ${siteConfig.tagline}`,
    siteConfig.description
  );

  const heroRef = useRef<HTMLDivElement>(null);
  const cardsWrapRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();

  const enabledSections = homepageSections.filter((item) => item.enabled);
  const instaUrl = getSafeExternalUrl(socialLinksConfig.instagram.url);
  const ytUrl = getSafeExternalUrl(socialLinksConfig.youtube.url);

  useEffect(() => {
    trackEvent('homepage_visit');
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.pm-hero-stagger',
        { y: 20, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.65,
          stagger: 0.08,
          ease: 'power3.out',
        }
      );

      gsap.fromTo(
        '.pm-home-card',
        { y: 32, opacity: 0, rotateX: 12, scale: 0.96 },
        {
          y: 0,
          opacity: 1,
          rotateX: 0,
          scale: 1,
          duration: 0.72,
          stagger: 0.12,
          delay: 0.16,
          ease: 'back.out(1.25)',
        }
      );
    }, heroRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <div
      ref={heroRef}
      className="flex min-h-[calc(100dvh-11rem)] flex-col items-center justify-center py-4 sm:py-8"
    >
      {/* Hero Brand Block */}
      <section className="mx-auto flex max-w-xl flex-col items-center text-center">
        <div className="pm-hero-stagger relative">
          <div className="absolute -inset-4 rounded-full bg-gradient-to-tr from-[#38BDF8]/25 via-transparent to-[#FFD43B]/25 blur-2xl" />
          <BrandLogo size="xl" className="relative" />
        </div>

        <h1 className="pm-hero-stagger mt-5 font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
          {siteConfig.brandName}
        </h1>

        <p className="pm-hero-stagger mt-2 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-1 text-xs sm:text-sm font-semibold tracking-[0.22em] uppercase bg-gradient-to-r from-[#38BDF8] via-white to-[#FFD43B] bg-clip-text text-transparent">
          {siteConfig.tagline}
        </p>

        {/* Instagram & YouTube Social Pills */}
        <div className="pm-hero-stagger mt-5 flex flex-wrap items-center justify-center gap-3">
          {instaUrl && (
            <MagneticButton>
              <a
                href={instaUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent('instagram_click', { location: 'hero' })}
                aria-label="Follow Python Mama on Instagram"
                className="inline-flex items-center gap-2 rounded-full border border-pink-400/30 bg-pink-500/10 px-4 py-2 text-xs font-semibold text-pink-200 transition hover:scale-105 hover:border-pink-400/60 hover:bg-pink-500/20 active:scale-95"
              >
                <Instagram className="h-4 w-4 text-pink-300" />
                <span>{socialLinksConfig.instagram.handle}</span>
              </a>
            </MagneticButton>
          )}

          {ytUrl && (
            <MagneticButton>
              <a
                href={ytUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent('youtube_click', { location: 'hero' })}
                aria-label="Subscribe to Python Mama on YouTube"
                className="inline-flex items-center gap-2 rounded-full border border-red-400/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-200 transition hover:scale-105 hover:border-red-400/60 hover:bg-red-500/20 active:scale-95"
              >
                <Youtube className="h-4 w-4 text-red-400" />
                <span>{socialLinksConfig.youtube.handle}</span>
              </a>
            </MagneticButton>
          )}
        </div>
      </section>

      {/* Primary Cylindrical 3D Navigation Cards */}
      <section
        ref={cardsWrapRef}
        aria-label="Explore Python Mama"
        className="mt-9 w-full max-w-2xl space-y-5"
      >
        {enabledSections.map((section, idx) => {
          const Icon = SECTION_ICONS[section.icon] ?? Code2;
          const isYellow = section.accent === 'yellow';
          return (
            <div key={section.id} className="pm-home-card">
              <CylindricalCard
                to={section.route}
                accent={section.accent}
                floating={idx === 0}
                ariaLabel={`${section.title} — ${section.cta}`}
              >
                <div className="flex items-center gap-4 sm:gap-6">
                  {/* Left Circular Icon Pod */}
                  <div
                    className={`flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-full border transition-transform duration-300 group-hover:scale-105 ${
                      isYellow
                        ? 'border-[#FFD43B]/45 bg-gradient-to-br from-[#FFD43B]/25 to-[#FACC15]/10 text-[#FFD43B] shadow-[0_0_25px_rgba(255,212,59,0.22)]'
                        : 'border-[#38BDF8]/45 bg-gradient-to-br from-[#3776AB]/35 to-[#38BDF8]/15 text-[#38BDF8] shadow-[0_0_25px_rgba(56,189,248,0.24)]'
                    }`}
                  >
                    <Icon className="h-6 w-6 sm:h-7 sm:w-7" />
                  </div>

                  {/* Center Title & Subtitle */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg sm:text-2xl font-bold text-white transition-colors group-hover:text-[#38BDF8]">
                        {section.title}
                      </h2>
                      {section.badge && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                            isYellow
                              ? 'border border-[#FFD43B]/35 bg-[#FFD43B]/10 text-[#FFD43B]'
                              : 'border border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#38BDF8]'
                          }`}
                        >
                          {section.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs sm:text-sm text-slate-300">
                      {section.subtitle}
                    </p>
                    <span
                      className={`mt-2 inline-flex items-center gap-1.5 text-xs font-semibold ${
                        isYellow ? 'text-[#FFD43B]' : 'text-[#38BDF8]'
                      }`}
                    >
                      {section.cta}
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>

                  {/* Right Metallic Capsule Arrow */}
                  <div
                    className={`flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full border transition-all duration-300 group-hover:translate-x-1 ${
                      isYellow
                        ? 'border-[#FFD43B]/35 bg-[#FFD43B]/10 text-[#FFD43B] group-hover:bg-[#FFD43B] group-hover:text-[#050914]'
                        : 'border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#38BDF8] group-hover:bg-[#38BDF8] group-hover:text-[#050914]'
                    }`}
                  >
                    <ArrowRight className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                </div>
              </CylindricalCard>
            </div>
          );
        })}
      </section>
    </div>
  );
}
