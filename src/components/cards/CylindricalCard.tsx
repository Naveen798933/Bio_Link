import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useLowPerformanceMode } from '../../hooks/useLowPerformanceMode';

export interface CylindricalCardProps {
  children: ReactNode;
  to?: string;
  onClick?: () => void;
  accent?: 'blue' | 'yellow' | 'purple' | 'mixed';
  floating?: boolean;
  compact?: boolean;
  className?: string;
  ariaLabel?: string;
}

export function CylindricalCard({
  children,
  to,
  onClick,
  accent = 'blue',
  floating = false,
  compact = false,
  className = '',
  ariaLabel,
}: CylindricalCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const { isLowPerf } = useLowPerformanceMode();
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const interactive = Boolean(to || onClick);
  const enable3D = interactive && !reducedMotion && !isLowPerf;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!enable3D || e.pointerType === 'touch' || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * 7;
    const rx = (0.5 - py) * 5;
    setTilt({
      rx,
      ry,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const handlePointerLeave = () => {
    if (!enable3D) return;
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  };

  const ambientGlow =
    accent === 'yellow'
      ? 'rgba(255, 211, 67, 0.16)'
      : accent === 'purple'
        ? 'rgba(167, 139, 250, 0.18)'
        : accent === 'mixed'
          ? 'rgba(56, 189, 248, 0.14)'
          : 'rgba(56, 189, 248, 0.18)';

  const outerClasses = [
    'group cylinder-card cylinder-card-border cylinder-card-compact-radius block w-full text-left transition-[transform,box-shadow] duration-300',
    interactive
      ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-[0_24px_48px_-24px_rgba(56,189,248,0.35)] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] focus-visible:ring-offset-2 focus-visible:ring-offset-[#080F20]'
      : '',
    floating && !reducedMotion ? 'animate-pm-float' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const innerContent = (
    <div
      ref={cardRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={
        enable3D
          ? {
              transform: `perspective(950px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${
                tilt.active ? 1.012 : 1
              })`,
              transition: tilt.active
                ? 'transform 120ms ease-out'
                : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
            }
          : undefined
      }
      className={`relative overflow-hidden rounded-[inherit] ${
        compact ? 'px-4 py-3.5 sm:px-6 sm:py-4' : 'px-5 py-4 sm:px-7 sm:py-5'
      }`}
    >
      {/* Curved glass specular reflection */}
      <div className="cylinder-specular" aria-hidden="true" />

      {/* Hover cursor light reflection */}
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        aria-hidden="true"
        style={{
          background: `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, ${ambientGlow}, transparent 68%)`,
        }}
      />

      {/* Ambient corner highlights */}
      <div
        className="pointer-events-none absolute -left-10 top-1/2 h-24 w-24 -translate-y-1/2 rounded-full blur-3xl opacity-25 transition-opacity group-hover:opacity-50"
        aria-hidden="true"
        style={{
          backgroundColor:
            accent === 'yellow'
              ? 'rgba(255, 211, 67, 0.28)'
              : accent === 'purple'
                ? 'rgba(167, 139, 250, 0.3)'
                : 'rgba(56, 189, 248, 0.28)',
        }}
      />
      <div
        className="pointer-events-none absolute -right-10 top-1/2 h-24 w-24 -translate-y-1/2 rounded-full blur-3xl opacity-15 transition-opacity group-hover:opacity-40"
        aria-hidden="true"
        style={{
          backgroundColor:
            accent === 'yellow' ? 'rgba(56, 189, 248, 0.22)' : 'rgba(255, 212, 59, 0.22)',
        }}
      />

      <div className="relative z-10">{children}</div>
    </div>
  );

  if (to) {
    return (
      <Link to={to} onClick={onClick} className={outerClasses} aria-label={ariaLabel}>
        {innerContent}
      </Link>
    );
  }

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={outerClasses}
        aria-label={ariaLabel}
      >
        {innerContent}
      </button>
    );
  }

  return <div className={outerClasses}>{innerContent}</div>;
}
