import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import {
  ArrowRight,
  Award,
  Briefcase,
  Code2,
  Coffee,
  FileText,
  Flame,
  FolderGit2,
  GraduationCap,
  HelpCircle,
  Instagram,
  Sparkles,
  Terminal,
  Trophy,
  User,
  Youtube,
  Zap,
} from 'lucide-react';
import { homepageSections } from '../data/navigation';
import { siteConfig } from '../data/siteConfig';
import {
  useLiveAnnouncements,
  useLiveNotes,
  useLiveOpportunities,
  useLivePublicSettings,
} from '../hooks/useLiveContent';
import { getSafeExternalUrl } from '../utils/validation';
import { trackEvent } from '../services/analytics';
import { usePageMeta } from '../hooks/usePageMeta';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useAuthStore } from '../stores/useAuthStore';
import { BrandLogo } from '../components/common/BrandLogo';
import { CylindricalCard } from '../components/cards/CylindricalCard';
import { MagneticButton } from '../components/common/MagneticButton';
import { PythonMascot } from '../components/mascot/PythonMascot';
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
  trophy: Trophy,
};

export function HomePage() {
  const { data: liveSettings } = useLivePublicSettings();
  const { data: liveNotes = [] } = useLiveNotes();
  const { data: liveOpportunities = [] } = useLiveOpportunities(false);
  const { data: liveAnnouncements = [] } = useLiveAnnouncements();

  const brandName = liveSettings?.brandName || siteConfig.brandName;
  const tagline = liveSettings?.tagline || siteConfig.tagline;
  const customDescription = liveSettings?.description?.trim();
  const description = !customDescription || customDescription === 'Interactive Python learning, handwritten notes, randomized quizzes, live coding practice, and tech career opportunities by Python Mama.'
    ? siteConfig.description
    : customDescription;

  usePageMeta(`${brandName} – Learn Python in Telugu | Free Notes, Quizzes & Coding Practice`, description);

  const heroRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const { user } = useAuthStore();

  const enabledSections = homepageSections
    .filter((item) => {
      if (!item.enabled) return false;
      if (item.id === 'python-notes' && liveSettings?.showNotesSection === false)
        return false;
      if (
        item.id === 'python-quizzes' &&
        liveSettings?.showQuizzesSection === false
      )
        return false;
      if (item.id === 'careers' && liveSettings?.showCareersSection === false)
        return false;
      return true;
    })
    .map((item) => ({
      ...item,
      badge:
        item.id === 'python-notes'
          ? liveSettings?.heroBadgeNotes || item.badge
          : item.id === 'python-quizzes'
            ? liveSettings?.heroBadgeQuizzes || item.badge
            : item.id === 'careers'
              ? liveSettings?.heroBadgeCareers || item.badge
              : item.badge,
    }));

  const recentNotes = liveNotes
    .filter((n) => n.status === 'published')
    .slice(-3)
    .reverse();

  const featuredJobs = liveOpportunities
    .filter((j) => j.featured && j.status === 'active')
    .slice(0, 4);

  const bannerAnnouncements = liveAnnouncements.filter((a) =>
    ['homepage', 'global'].includes(a.placement)
  );

  const instaUrl = getSafeExternalUrl(liveSettings?.instagramUrl);
  const ytUrl = getSafeExternalUrl(liveSettings?.youtubeUrl);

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
          duration: 0.62,
          stagger: 0.08,
          ease: 'power3.out',
        }
      );

      gsap.fromTo(
        '.pm-home-card',
        { y: 30, opacity: 0, rotateX: 10, scale: 0.96 },
        {
          y: 0,
          opacity: 1,
          rotateX: 0,
          scale: 1,
          duration: 0.68,
          stagger: 0.1,
          delay: 0.14,
          ease: 'back.out(1.25)',
        }
      );
    }, heroRef);

    return () => ctx.revert();
  }, [reducedMotion]);

  return (
    <div ref={heroRef} className="space-y-8 py-4 sm:py-6">
      <link rel="canonical" href="https://python-mama.vercel.app/" />
      <script type="application/ld+json">
        {JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'WebSite',
          name: brandName,
          url: 'https://python-mama.vercel.app/',
          publisher: {
            '@type': 'Organization',
            name: brandName,
            url: 'https://python-mama.vercel.app/',
            sameAs: [
              'https://www.instagram.com/_python_mama/',
              'https://www.youtube.com/@python_mamaa',
            ],
          },
        }).replace(/</g, '\\u003c')}
      </script>
      {/* Hero Brand Block */}
      <section className="mx-auto flex max-w-xl flex-col items-center text-center">
        <div className="pm-hero-stagger relative">
          <div className="absolute -inset-4 rounded-full bg-gradient-to-tr from-[#38BDF8]/25 via-transparent to-[#FFD343]/25 blur-2xl" />
          <BrandLogo size="xl" className="relative" />
        </div>

        <h1 className="pm-hero-stagger mt-5 font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
          {brandName}
        </h1>

        <p className="pm-hero-stagger mt-2 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-4 py-1 text-xs sm:text-sm font-semibold tracking-[0.2em] uppercase bg-gradient-to-r from-[#38BDF8] via-white to-[#FFD343] bg-clip-text text-transparent">
          {tagline}
        </p>

        <p className="mt-3 max-w-sm text-sm leading-6 text-slate-300">
          Learn Python in Telugu with free Tenglish notes, quizzes and step-by-step coding practice.
        </p>

        {/* Social & Student Profile Actions */}
        <div className="pm-hero-stagger mt-5 flex flex-wrap items-center justify-center gap-2.5">
          {instaUrl && (
            <MagneticButton>
              <a
                href={instaUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent('instagram_click', { location: 'hero' })}
                className="inline-flex items-center gap-2 rounded-full border border-pink-400/30 bg-pink-500/10 px-4 py-2 text-xs font-semibold text-pink-200 transition hover:scale-105"
              >
                <Instagram className="h-4 w-4 text-pink-300" />
                <span>{liveSettings?.instagramHandle || '@_python_mama'}</span>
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
                className="inline-flex items-center gap-2 rounded-full border border-red-400/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-200 transition hover:scale-105"
              >
                <Youtube className="h-4 w-4 text-red-400" />
                <span>{liveSettings?.youtubeHandle || '@python_mamaa'}</span>
              </a>
            </MagneticButton>
          )}

          <Link
            to={user ? '/dashboard' : '/login'}
            className="inline-flex items-center gap-2 rounded-full border border-[#38BDF8]/35 bg-[#3776AB]/20 px-4 py-2 text-xs font-semibold text-white transition hover:border-[#38BDF8]/65"
          >
            <User className="h-4 w-4 text-[#38BDF8]" />
            {user ? 'Student Dashboard' : 'Student Sign In'}
          </Link>
        </div>

        {/* Mascot Welcome */}
        <div className="pm-hero-stagger mt-4">
          <PythonMascot state="welcome" compact />
        </div>
      </section>

      {/* Live Announcements */}
      {liveSettings?.showAnnouncementsBanner !== false &&
        bannerAnnouncements.length > 0 && (
          <section className="mx-auto max-w-2xl space-y-2.5">
            {bannerAnnouncements.slice(0, 2).map((ann) => {
              const safeCta = getSafeExternalUrl(ann.ctaUrl);
              return (
                <div
                  key={ann.id}
                  className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-[#FFD343]/35 bg-gradient-to-r from-[#101C30]/95 to-[#0D1E3E]/95 px-4 py-3.5 shadow-lg"
                >
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-[#FFD343]">
                      {ann.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-200">{ann.body}</p>
                  </div>
                  {ann.ctaLabel && (
                    safeCta ? (
                      <a
                        href={safeCta}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="shrink-0 rounded-full pm-btn-yellow px-4 py-1.5 text-xs font-bold text-[#080F20]"
                      >
                        {ann.ctaLabel}
                      </a>
                    ) : ann.ctaUrl?.startsWith('/') ? (
                      <Link
                        to={ann.ctaUrl}
                        className="shrink-0 rounded-full pm-btn-yellow px-4 py-1.5 text-xs font-bold text-[#080F20]"
                      >
                        {ann.ctaLabel}
                      </Link>
                    ) : null
                  )}
                </div>
              );
            })}
          </section>
        )}

      {/* Primary 3 Cylindrical Navigation Cards */}
      <section
        aria-label="Explore Python Mama"
        className="mx-auto w-full max-w-2xl space-y-4"
      >
        {enabledSections.map((section, idx) => {
          const Icon = SECTION_ICONS[section.icon] ?? Code2;
          const isYellow = section.accent === 'yellow';
          const isPurple = section.accent === 'purple';

          return (
            <div key={section.id} className="pm-home-card">
              <CylindricalCard
                to={section.route}
                accent={section.accent}
                floating={idx === 0}
                ariaLabel={`${section.title} — ${section.cta}`}
              >
                <div className="flex items-center gap-4 sm:gap-6">
                  <div
                    className={`flex h-14 w-14 sm:h-16 sm:w-16 shrink-0 items-center justify-center rounded-full border transition-transform duration-300 group-hover:scale-105 ${
                      isYellow
                        ? 'border-[#FFD343]/45 bg-gradient-to-br from-[#FFD343]/25 to-[#FFE100]/10 text-[#FFD343]'
                        : isPurple
                          ? 'border-[#A78BFA]/45 bg-gradient-to-br from-[#A78BFA]/25 to-[#3776AB]/15 text-[#A78BFA]'
                          : 'border-[#38BDF8]/45 bg-gradient-to-br from-[#3776AB]/35 to-[#38BDF8]/15 text-[#38BDF8]'
                    }`}
                  >
                    <Icon className="h-6 w-6 sm:h-7 sm:w-7" />
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-lg sm:text-2xl font-bold text-white transition-colors group-hover:text-[#38BDF8]">
                        {section.title}
                      </h2>
                      {section.badge && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                            isYellow
                              ? 'border border-[#FFD343]/35 bg-[#FFD343]/10 text-[#FFD343]'
                              : isPurple
                                ? 'border border-[#A78BFA]/35 bg-[#A78BFA]/10 text-[#A78BFA]'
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
                        isYellow
                          ? 'text-[#FFD343]'
                          : isPurple
                            ? 'text-[#A78BFA]'
                            : 'text-[#38BDF8]'
                      }`}
                    >
                      {section.cta}
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>

                  <div
                    className={`flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full border transition-all duration-300 group-hover:translate-x-1 ${
                      isYellow
                        ? 'border-[#FFD343]/35 bg-[#FFD343]/10 text-[#FFD343] group-hover:bg-[#FFD343] group-hover:text-[#080F20]'
                        : isPurple
                          ? 'border-[#A78BFA]/35 bg-[#A78BFA]/10 text-[#A78BFA] group-hover:bg-[#A78BFA] group-hover:text-[#080F20]'
                          : 'border-[#38BDF8]/35 bg-[#38BDF8]/10 text-[#38BDF8] group-hover:bg-[#38BDF8] group-hover:text-[#080F20]'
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

      {liveSettings?.showNotesSection !== false && (
        <section className="mx-auto max-w-2xl space-y-3 rounded-2xl border border-sky-300/15 bg-[#101C30]/80 p-5">
          <h2 className="font-display text-lg font-bold text-white">100 Days of Python · Start here</h2>
          <p className="text-sm leading-6 text-slate-300">Python ki kothaa? Day 1 tho start cheyi. Setup ayipothe Day 3 lo nee first program rayi.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {[[1,'Introduction to Python'],[2,'Python & VS Code setup'],[3,'Hello World program'],[9,'Arithmetic operators'],[10,'Comparison operators'],[11,'Logical operators'],[12,'Assignment operators']].map(([day,label])=>(
              <Link key={day} to={'/notes/day/'+day} className="rounded-xl bg-sky-300/5 p-3 text-sm text-sky-200 hover:bg-sky-300/15">
                <span className="font-bold text-yellow-300">Day {day}</span> · {label}
              </Link>
            ))}
          </div>
          <Link className="inline-block py-2 text-sm font-bold text-sky-300" to="/notes">Browse all Python notes →</Link>
        </section>
      )}

      {/* Daily Quiz Challenge Banner */}
      <section className="mx-auto max-w-2xl">
        <CylindricalCard to="/quizzes/daily" accent="purple" compact>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#A78BFA]/20 text-[#A78BFA]">
                <Flame className="h-5 w-5" />
              </div>
              <div>
                <p className="font-display text-sm font-bold text-white">
                  Daily Python Challenge
                </p>
                <p className="text-xs text-slate-300">
                  10 randomized questions • Resets midnight IST • +30 Bonus XP
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full pm-btn-purple px-3.5 py-1.5 text-xs font-semibold">
              Play Today
            </span>
          </div>
        </CylindricalCard>
      </section>

      {/* Recently Published Lessons */}
      {recentNotes.length > 0 && (
        <section className="mx-auto max-w-2xl space-y-2.5">
          <div className="flex items-center justify-between px-1">
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-slate-400">
              Recently Published Lessons
            </h2>
            <Link
              to="/notes"
              className="text-xs font-semibold text-[#38BDF8] hover:underline"
            >
              View All Notes →
            </Link>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {recentNotes.map((n) => (
              <Link
                key={n.id}
                to={`/notes/day/${n.day}`}
                className="rounded-2xl border border-white/10 bg-[#101C30]/75 p-3.5 transition hover:border-[#38BDF8]/40"
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#FFD343]">
                  Day {String(n.day).padStart(2, '0')}
                </span>
                <p className="mt-1 font-display text-sm font-semibold text-white line-clamp-1">
                  {n.title}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Featured Career Opportunities */}
      {liveSettings?.showFeaturedOpportunities !== false &&
        featuredJobs.length > 0 && (
          <section className="mx-auto max-w-2xl space-y-2.5">
            <div className="flex items-center justify-between px-1">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider text-slate-400">
                Featured Career Opportunities
              </h2>
              <Link
                to="/careers"
                className="text-xs font-semibold text-[#FFD343] hover:underline"
              >
                Explore All →
              </Link>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {featuredJobs.map((job) => (
                <Link
                  key={job.id}
                  to={`/careers/job/${job.slug}`}
                  className="rounded-2xl border border-white/10 bg-[#101C30]/75 p-3.5 transition hover:border-[#FFD343]/45"
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#38BDF8]">
                    {job.company?.name ?? job.companyId} •{' '}
                    {job.opportunityType === 'internship' ? 'Internship' : 'Job'}
                  </span>
                  <p className="mt-1 font-display text-sm font-semibold text-white line-clamp-1">
                    {job.role}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-1">
                    {job.location} • {job.workMode}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}
    </div>
  );
}
