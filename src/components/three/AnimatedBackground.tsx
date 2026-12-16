import { Suspense, lazy, useEffect, useState } from 'react';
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
  const [cursor, setCursor] = useState({ x: 50, y: 28 });

  useEffect(() => {
    if (reducedMotion || isLowPerf) return;
    if (typeof window === 'undefined' || window.innerWidth < 768) return;

    const handlePointerMove = (event: PointerEvent) => {
      const x = (event.clientX / window.innerWidth) * 100;
      const y = (event.clientY / window.innerHeight) * 100;
      setCursor({ x, y });
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, [reducedMotion, isLowPerf]);

  const shouldRender3D = !reducedMotion && !isLowPerf && canUseWebGL;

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

      {/* Desktop cursor-reactive subtle ambient illumination */}
      {!reducedMotion && !isLowPerf && (
        <div
          className="hidden md:block absolute inset-0 transition-opacity duration-500"
          style={{
            background: `radial-gradient(520px circle at ${cursor.x}% ${cursor.y}%, rgba(56, 189, 248, 0.11), transparent 60%)`,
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
