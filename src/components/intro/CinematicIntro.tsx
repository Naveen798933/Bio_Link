import { useCallback, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { BrandLogo } from '../common/BrandLogo';
import { siteConfig } from '../../data/siteConfig';
import { useReducedMotion } from '../../hooks/useReducedMotion';

interface CinematicIntroProps {
  onComplete: () => void;
}

const FLOATING_PARTICLES = [
  { x: '14%', y: '22%', size: 4, color: '#38BDF8', delay: 0 },
  { x: '82%', y: '20%', size: 5, color: '#FFE100', delay: 0.1 },
  { x: '24%', y: '74%', size: 3, color: '#FFE100', delay: 0.2 },
  { x: '76%', y: '72%', size: 4, color: '#38BDF8', delay: 0.15 },
  { x: '36%', y: '28%', size: 3, color: '#38BDF8', delay: 0.05 },
  { x: '64%', y: '30%', size: 3, color: '#FFE100', delay: 0.25 },
  { x: '18%', y: '48%', size: 4, color: '#38BDF8', delay: 0.18 },
  { x: '86%', y: '50%', size: 4, color: '#FFE100', delay: 0.12 },
  { x: '44%', y: '78%', size: 3, color: '#38BDF8', delay: 0.22 },
  { x: '58%', y: '80%', size: 4, color: '#FFE100', delay: 0.08 },
];

export function CinematicIntro({ onComplete }: CinematicIntroProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const circleRef = useRef<HTMLDivElement>(null);
  const outerRingRef = useRef<HTMLDivElement>(null);
  const innerRingRef = useRef<HTMLDivElement>(null);
  const logoWrapRef = useRef<HTMLDivElement>(null);
  const brandTitleRef = useRef<HTMLHeadingElement>(null);
  const taglineRef = useRef<HTMLParagraphElement>(null);
  const revealMaskRef = useRef<HTMLDivElement>(null);
  const lightTrailRef = useRef<HTMLDivElement>(null);

  const reducedMotion = useReducedMotion();
  const completedRef = useRef(false);

  const finishIntro = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  useEffect(() => {
    if (reducedMotion) {
      finishIntro();
      return;
    }

    const ctx = gsap.context(() => {
      // Subtle ambient particle drift
      gsap.fromTo(
        '.pm-intro-particle',
        { opacity: 0, scale: 0.4, y: 8 },
        {
          opacity: 0.85,
          scale: 1,
          y: -14,
          duration: 1.4,
          stagger: 0.05,
          yoyo: true,
          repeat: 1,
          ease: 'sine.inOut',
        }
      );

      const tl = gsap.timeline({
        onComplete: finishIntro,
      });

      // Scene 1: Initial glowing circle & original logo presence
      tl.fromTo(
        circleRef.current,
        { scale: 0.45, opacity: 0 },
        { scale: 1, opacity: 1, duration: 0.45, ease: 'power3.out' }
      )
        // Scene 2: Logo activation, rotating energy rings & orbital 3D float
        .fromTo(
          [outerRingRef.current, innerRingRef.current],
          { opacity: 0, scale: 0.7 },
          {
            opacity: 1,
            scale: 1,
            duration: 0.4,
            stagger: 0.08,
            ease: 'back.out(1.7)',
          },
          '-=0.2'
        )
        .to(
          outerRingRef.current,
          { rotation: 165, duration: 1.05, ease: 'power1.inOut' },
          '<'
        )
        .to(
          innerRingRef.current,
          { rotation: -145, duration: 1.05, ease: 'power1.inOut' },
          '<'
        )
        .to(
          logoWrapRef.current,
          {
            y: -6,
            scale: 1.06,
            duration: 0.42,
            yoyo: true,
            repeat: 1,
            ease: 'sine.inOut',
          },
          '-=0.8'
        )
        // Scene 4: Brand & tagline reveal with light trail
        .fromTo(
          brandTitleRef.current,
          { opacity: 0, y: 18, letterSpacing: '0.34em' },
          {
            opacity: 1,
            y: 0,
            letterSpacing: '0.16em',
            duration: 0.45,
            ease: 'power3.out',
          },
          '-=0.62'
        )
        .fromTo(
          lightTrailRef.current,
          { xPercent: -110, opacity: 0 },
          { xPercent: 110, opacity: 0.9, duration: 0.6, ease: 'power2.inOut' },
          '-=0.42'
        )
        .fromTo(
          taglineRef.current,
          { opacity: 0, y: 12 },
          { opacity: 1, y: 0, duration: 0.36, ease: 'power2.out' },
          '-=0.38'
        )
        // Scene 3 -> 5: Zoom circular container toward user & expand portal clip-path
        .to(
          circleRef.current,
          {
            scale: 1.85,
            opacity: 0.15,
            duration: 0.55,
            ease: 'power3.in',
          },
          '+=0.14'
        )
        .to(
          revealMaskRef.current,
          {
            clipPath: 'circle(140% at 50% 45%)',
            duration: 0.62,
            ease: 'power3.inOut',
          },
          '<'
        )
        .to(
          containerRef.current,
          {
            opacity: 0,
            duration: 0.3,
            ease: 'power2.out',
          },
          '-=0.25'
        );
      tl.duration(siteConfig.intro.durationSeconds);
    }, containerRef);

    // Bound the overlay even when animation frames stall on slower phones.
    const timer = window.setTimeout(finishIntro, siteConfig.intro.durationSeconds * 1000 + 80);
    return () => {
      window.clearTimeout(timer);
      ctx.revert();
    };
  }, [finishIntro, reducedMotion]);

  if (reducedMotion) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#030610] px-6 select-none"
      role="dialog"
      aria-label="Python Mama entrance animation"
    >
      {/* Subtle floating cosmic particles & ambient glow */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/4 top-1/4 h-44 w-44 rounded-full bg-[#3776AB]/25 blur-[90px]" />
        <div className="absolute right-1/4 bottom-1/4 h-44 w-44 rounded-full bg-[#FFE100]/18 blur-[90px]" />
        {FLOATING_PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className="pm-intro-particle absolute rounded-full opacity-0"
            style={{
              left: p.x,
              top: p.y,
              width: p.size,
              height: p.size,
              backgroundColor: p.color,
              boxShadow: `0 0 12px ${p.color}`,
            }}
          />
        ))}
      </div>

      {/* Expanding portal clip-path overlay */}
      <div
        ref={revealMaskRef}
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#071128]/90 via-[#050914] to-[#050914]"
        style={{ clipPath: 'circle(0% at 50% 45%)' }}
      />

      {/* Central glowing circle & orbital rings */}
      <div className="relative flex flex-col items-center">
        <div
          ref={circleRef}
          className="relative flex h-36 w-36 sm:h-44 sm:w-44 items-center justify-center rounded-full"
        >
          <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-[#38BDF8]/35 via-transparent to-[#FFE100]/35 blur-xl" />

          <div
            ref={outerRingRef}
            className="absolute inset-0 rounded-full border border-dashed border-[#38BDF8]/65 shadow-[0_0_25px_rgba(56,189,248,0.3)]"
          />

          <div
            ref={innerRingRef}
            className="absolute inset-3 rounded-full border border-[#FFE100]/65 shadow-[0_0_18px_rgba(255,225,0,0.28)]"
          >
            <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-[#FFE100] shadow-[0_0_10px_#FFE100]" />
            <span className="absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-[#38BDF8] shadow-[0_0_10px_#38BDF8]" />
          </div>

          <div ref={logoWrapRef} className="relative z-10">
            <BrandLogo size="xl" />
          </div>
        </div>

        {/* Brand name & tagline reveal */}
        <div className="relative mt-7 text-center overflow-hidden px-3 py-1">
          <div
            ref={lightTrailRef}
            className="pointer-events-none absolute inset-y-0 w-24 bg-gradient-to-r from-transparent via-[#38BDF8]/45 to-transparent blur-sm"
          />
          <h1
            ref={brandTitleRef}
            className="font-display text-2xl sm:text-4xl font-bold uppercase tracking-[0.16em] text-white"
          >
            {siteConfig.brandName}
          </h1>
          <p
            ref={taglineRef}
            className="mt-2 text-xs sm:text-sm font-medium tracking-[0.28em] uppercase bg-gradient-to-r from-[#38BDF8] via-slate-100 to-[#FFE100] bg-clip-text text-transparent"
          >
            {siteConfig.tagline}
          </p>
        </div>
      </div>

      {/* Skip option */}
      <button
        type="button"
        onClick={finishIntro}
        className="absolute bottom-8 right-6 sm:bottom-10 sm:right-10 rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-medium text-slate-300 backdrop-blur-md transition hover:border-[#38BDF8]/60 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
      >
        Skip Intro
      </button>
    </div>
  );
}
