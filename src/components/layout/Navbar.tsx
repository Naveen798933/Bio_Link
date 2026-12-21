import {warmRoute} from '../../utils/navigation';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BookOpen, Briefcase, Home, Trophy, User } from 'lucide-react';
import { primaryNavigation } from '../../data/navigation';
import { siteConfig } from '../../data/siteConfig';
import { BrandLogo } from '../common/BrandLogo';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useLivePublicSettings } from '../../hooks/useLiveContent';
import { useAuthStore } from '../../stores/useAuthStore';
import { NotificationBell } from '../notifications/SmartNotifications';

const NAV_ICONS = {
  home: Home,
  book: BookOpen,
  trophy: Trophy,
  briefcase: Briefcase,
  user: User,
};

export function Navbar() {
  const { pathname } = useLocation();
  const reducedMotion = useReducedMotion();
  const { user } = useAuthStore();
  const { data: liveSettings } = useLivePublicSettings();

  const brandName = liveSettings?.brandName || siteConfig.brandName;
  const tagline = liveSettings?.tagline || siteConfig.tagline;
  const visibleNavItems = primaryNavigation.filter((item) => {
    if (item.id === 'notes' && liveSettings?.showNotesSection === false) return false;
    if (item.id === 'quizzes' && liveSettings?.showQuizzesSection === false) return false;
    if (item.id === 'careers' && liveSettings?.showCareersSection === false) return false;
    return true;
  });

  const isRouteActive = (route: string) => {
    if (route === '/') return pathname === '/';
    return pathname === route || pathname.startsWith(`${route}/`);
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#080F20]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="flex min-w-0 items-center gap-2 rounded-full pr-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <BrandLogo size="sm" />
            <div className="leading-tight">
              <span className="font-display text-sm sm:text-base font-bold tracking-wide text-white">
                {brandName}
              </span>
              <span className="block text-[9px] sm:text-[10px] font-medium tracking-[0.1em] sm:tracking-[0.16em] uppercase text-[#FFD343]">
                {tagline}
              </span>
            </div>
          </Link>

          {/* Desktop Capsule Navigation */}
          <nav
            className="hidden md:flex items-center gap-0.5 lg:gap-1 rounded-full border border-white/10 bg-[#101C30]/85 p-1 shadow-lg"
            aria-label="Primary navigation"
          >
            {visibleNavItems.map((item) => {
              const Icon = NAV_ICONS[item.icon];
              const active = isRouteActive(item.route);
              const targetRoute =
                item.id === 'profile' && !user ? '/login' : item.route;
              return (
                <Link
                  key={item.id}
                  to={targetRoute}
                onFocus={()=>warmRoute(targetRoute)}
                onPointerEnter={()=>warmRoute(targetRoute)}
                  className={`relative flex items-center gap-2 rounded-full px-2.5 lg:px-4 py-1.5 text-sm font-medium transition-colors ${
                    active ? 'text-white' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="pm-desktop-nav-pill"
                      transition={
                        reducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 380, damping: 30 }
                      }
                      className="absolute inset-0 rounded-full bg-gradient-to-r from-[#3776AB]/90 to-[#0284C7]/90 shadow-[0_0_20px_rgba(56,189,248,0.3)]"
                    />
                  )}
                  <Icon className="relative z-10 h-4 w-4" />
                  <span className="relative z-10">
                    {item.id === 'profile' && !user ? 'Sign In' : item.label}
                  </span>
                </Link>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
          {/* Mobile Quick Quiz CTA */}
          <Link
            to="/quizzes/daily"
            className="md:hidden inline-flex items-center gap-1.5 rounded-full border border-[#A78BFA]/40 bg-[#A78BFA]/15 px-2 sm:px-3 py-1.5 text-xs font-semibold text-[#A78BFA] transition active:scale-95"
          >
            <Trophy className="h-3.5 w-3.5" />
            <span className="hidden min-[380px]:inline">Daily Quiz</span>
            <span className="min-[380px]:hidden">Quiz</span>
          </Link>
          <NotificationBell />
          </div>
        </div>
      </header>

      {/* Mobile 5-Item Bottom Capsule Dock Navigation */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 px-2.5 pb-[calc(0.65rem+var(--safe-bottom))] pt-2 pointer-events-none"
        aria-label="Mobile primary navigation"
      >
        <div className="pointer-events-auto mx-auto flex max-w-md items-center justify-around rounded-full border border-white/15 bg-[#0A1328]/95 px-1.5 py-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.75)] backdrop-blur-2xl">
          {visibleNavItems.map((item) => {
            const Icon = NAV_ICONS[item.icon];
            const active = isRouteActive(item.route);
            const targetRoute =
              item.id === 'profile' && !user ? '/login' : item.route;
            return (
              <Link
                key={item.id}
                to={targetRoute}
                onFocus={()=>warmRoute(targetRoute)}
                onPointerEnter={()=>warmRoute(targetRoute)}
                className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[10px] font-medium transition-colors ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="pm-mobile-nav-pill"
                    transition={
                      reducedMotion
                        ? { duration: 0 }
                        : { type: 'spring', stiffness: 400, damping: 32 }
                    }
                    className="absolute inset-0 rounded-full bg-gradient-to-r from-[#3776AB]/45 to-[#FFD343]/20 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)]"
                  />
                )}
                <Icon
                  className={`relative z-10 h-4 w-4 ${
                    active ? 'text-[#FFD343]' : 'text-slate-400'
                  }`}
                />
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
