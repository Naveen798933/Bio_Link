import { Suspense, lazy, useEffect, useState, useRef } from 'react';
import { useLowPerformanceMode } from '../../hooks/useLowPerformanceMode';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useTabVisibility } from '../../hooks/useTabVisibility';

const AmbientScene3D = lazy(() => import('./AmbientScene3D'));

const CODE_GLYPHS = [
  { text: 'def learn():', x: '8%', y: '18%' },
  { text: 'import python', x: '74%', y: '14%' },
  { text: 'f"{grow}"', x: '82%', y: '62%' },
  { text: '[code]', x: '11%', y: '72%' },
  { text: 'yield 100', x: '48%', y: '84%' },
];

export function AnimatedBackground() {
  const reducedMotion = useReducedMotion();
  const { isLowPerf, canUseWebGL } = useLowPerformanceMode();
  const isTabVisible = useTabVisibility();
  const spotlightRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (reducedMotion || isLowPerf) return;
    if (typeof window === 'undefined' || window.innerWidth < 768) return;

    let rafId = 0;
    let nextX = 50;
    let nextY = 28;

    const applyPosition = () => {
      rafId = 0;
      if (spotlightRef.current) {
        spotlightRef.current.style.setProperty('--pm-cursor-x', `${nextX}%`);
        spotlightRef.current.style.setProperty('--pm-cursor-y', `${nextY}%`);
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      nextX = (event.clientX / window.innerWidth) * 100;
      nextY = (event.clientY / window.innerHeight) * 100;
      if (!rafId) {
        rafId = window.requestAnimationFrame(applyPosition);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [reducedMotion, isLowPerf]);

  const [ready,setReady] = useState(false);
  const eligible = !reducedMotion && !isLowPerf && canUseWebGL;
  useEffect(() => {
    if (!eligible || ready || !isTabVisible) return;
    let idle: number | undefined;
    let timer: number | undefined;
    const start = () => {
      if (window.requestIdleCallback) idle = window.requestIdleCallback(() => setReady(true), { timeout: 3500 });
      else timer = window.setTimeout(() => setReady(true), 1500);
    };
    if (document.readyState === 'complete') start();
    else window.addEventListener('load', start, { once: true });
    return () => {
      window.removeEventListener('load', start);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
    };
  }, [eligible, ready, isTabVisible]);
  const shouldRender3D = eligible && ready;

  return (
    <div
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#050914]"
      aria-hidden="true"
    >
      {/* Base dark navy vertical depth gradient */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 18% 12%, rgba(55, 118, 171, 0.24), transparent 45%), radial-gradient(circle at 84% 78%, rgba(255, 212, 59, 0.12), transparent 44%), linear-gradient(180deg, #050914 0%, #070e22 50%, #050914 100%)',
        }}
      />

      {/* Desktop cursor-reactive subtle ambient illumination (zero React re-renders) */}
      {!reducedMotion && !isLowPerf && (
        <div
          ref={spotlightRef}
          className="hidden md:block absolute inset-0 transition-opacity duration-500"
          style={{
            background:
              'radial-gradient(520px circle at var(--pm-cursor-x, 50%) var(--pm-cursor-y, 28%), rgba(56, 189, 248, 0.11), transparent 60%)',
          }}
        />
      )}

      {/* Subtle grid pattern */}
      <div
        className="absolute inset-0 opacity-[0.04]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #38bdf8 1px, transparent 1px), linear-gradient(to bottom, #38bdf8 1px, transparent 1px)',
          backgroundSize: '54px 54px',
        }}
      />

      {/* Faint programming symbols */}
      <div className="absolute inset-0 overflow-hidden">
        {CODE_GLYPHS.map((glyph, idx) => (
          <span
            key={glyph.text}
            className={`absolute font-mono text-xs sm:text-sm tracking-wider text-sky-300/[0.08] select-none ${
              !reducedMotion ? 'animate-pm-float' : ''
            }`}
            style={{
              left: glyph.x,
              top: glyph.y,
              animationDelay: `${idx * 1.1}s`,
            }}
          >
            {glyph.text}
          </span>
        ))}
      </div>

      {/* Lazy-loaded Three.js ambient orbital geometry & sparkles */}
      {shouldRender3D && (
        <div className="absolute inset-0 opacity-75">
          <Suspense fallback={null}>
            <AmbientScene3D active={isTabVisible} />
          </Suspense>
        </div>
      )}
    </div>
  );
}
