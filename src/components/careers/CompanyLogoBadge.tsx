import { useState } from 'react';
import { getCompanyInitials } from '../../utils/validation';

interface CompanyLogoBadgeProps {
  name: string;
  logo: string | null;
  brandColor?: string;
  size?: 'sm' | 'md' | 'lg';
}

const BADGE_SIZES = {
  sm: 'h-10 w-10 text-xs',
  md: 'h-12 w-12 sm:h-14 sm:w-14 text-sm sm:text-base',
  lg: 'h-16 w-16 sm:h-20 sm:w-20 text-lg sm:text-xl',
};

export function CompanyLogoBadge({
  name,
  logo,
  brandColor = '#38BDF8',
  size = 'md',
}: CompanyLogoBadgeProps) {
  const [imgError, setImgError] = useState(false);
  const initials = getCompanyInitials(name);

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center rounded-full p-[2px] ${BADGE_SIZES[size]}`}
      style={{
        background: `linear-gradient(135deg, ${brandColor}99, rgba(56,189,248,0.45), rgba(255,212,59,0.55))`,
        boxShadow: `0 0 22px -6px ${brandColor}66`,
      }}
    >
      <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-[#070E22]">
        {logo && !imgError ? (
          <img
            src={logo}
            alt={`${name} logo`}
            onError={() => setImgError(true)}
            className="h-full w-full object-contain p-1.5"
            loading="lazy"
          />
        ) : (
          <span
            className="font-display font-bold tracking-tight text-white"
            style={{ textShadow: `0 0 12px ${brandColor}88` }}
          >
            {initials}
          </span>
        )}
      </div>
    </div>
  );
}
