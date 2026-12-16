import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bookmark, BookOpen, Briefcase, Home } from 'lucide-react';
import { primaryNavigation } from '../../data/navigation';
import { siteConfig } from '../../data/siteConfig';
import { BrandLogo } from '../common/BrandLogo';
import { useReducedMotion } from '../../hooks/useReducedMotion';

const NAV_ICONS = {
  home: Home,
  book: BookOpen,
  briefcase: Briefcase,
  bookmark: Bookmark,
};

export function Navbar() {
  const { pathname } = useLocation();
  const reducedMotion = useReducedMotion();

  const isRouteActive = (route: string) => {
    if (route === '/') return pathname === '/';
    return pathname === route || pathname.startsWith(`${route}/`);
  };

  return (
    <>
      {/* Top Floating Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#050914]/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-full pr-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <BrandLogo size="sm" />
            <div className="leading-tight">
              <span className="font-display text-sm sm:text-base font-bold tracking-wide text-white">
                {siteConfig.brandName}
              </span>
              <span className="block text-[10px] font-medium tracking-[0.2em] uppercase text-[#38BDF8]">
                {siteConfig.tagline}
              </span>
            </div>
          </Link>

          {/* Desktop Capsule Navigation with Animated Active Indicator */}
          <nav
            className="hidden md:flex items-center gap-1 rounded-full border border-white/10 bg-[#0A1128]/85 p-1 shadow-lg"
            aria-label="Primary navigation"
          >
            {primaryNavigation.map((item) => {
              const Icon = NAV_ICONS[item.icon];
              const active = isRouteActive(item.route);
              return (
                <Link
                  key={item.id}
                  to={item.route}
                  className={`relative flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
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
                  <span className="relative z-10">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Mobile quick status pill */}
          <Link
            to="/notes"
            className="md:hidden inline-flex items-center gap-1.5 rounded-full border border-[#38BDF8]/30 bg-[#3776AB]/20 px-3 py-1.5 text-xs font-semibold text-[#38BDF8] transition active:scale-95"
          >
            <BookOpen className="h-3.5 w-3.5" />
            100 Days
          </Link>
        </div>
      </header>

      {/* Mobile Bottom Capsule Dock Navigation */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 px-3 pb-[calc(0.65rem+var(--safe-bottom))] pt-2 pointer-events-none"
        aria-label="Mobile primary navigation"
      >
        <div className="pointer-events-auto mx-auto flex max-w-md items-center justify-around rounded-full border border-white/15 bg-[#070E22]/90 px-2 py-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.75)] backdrop-blur-2xl">
          {primaryNavigation.map((item) => {
            const Icon = NAV_ICONS[item.icon];
            const active = isRouteActive(item.route);
            return (
              <Link
                key={item.id}
                to={item.route}
                className={`relative flex flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[11px] font-medium transition-colors ${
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
                    className="absolute inset-0 rounded-full bg-gradient-to-r from-[#3776AB]/45 to-[#FFD43B]/20 shadow-[inset_0_1px_1px_rgba(255,255,255,0.2)]"
                  />
                )}
                <Icon
                  className={`relative z-10 h-4 w-4 ${
                    active ? 'text-[#FFE100]' : 'text-slate-400'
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
