import { useState } from 'react';
import { siteConfig, resolveLogoSrc } from '../../data/siteConfig';
import { useLivePublicSettings } from '../../hooks/useLiveContent';

interface BrandLogoProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  withRing?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'h-7 w-7 text-xs',
  sm: 'h-10 w-10 text-sm',
  md: 'h-14 w-14 text-base',
  lg: 'h-20 w-20 text-xl',
  xl: 'h-24 w-24 sm:h-28 sm:w-28 text-2xl',
};

export function BrandLogo({
  size = 'md',
  className = '',
  withRing = true,
}: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const { data: liveSettings } = useLivePublicSettings();
  const logoSrc = resolveLogoSrc(liveSettings?.logoUrl);
  const brandAlt = liveSettings?.brandName
    ? `${liveSettings.brandName} Logo`
    : siteConfig.logo.alt;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center rounded-full overflow-hidden select-none ${SIZE_CLASSES[size]} ${
        withRing
          ? 'ring-2 ring-[#38BDF8]/50 shadow-[0_0_24px_rgba(56,189,248,0.28)] bg-[#0A1128]'
          : 'bg-[#0A1128]'
      } ${className}`}
    >
      {!imgFailed ? (
        <img
          src={logoSrc}
          alt={brandAlt}
          onError={() => setImgFailed(true)}
          className="h-full w-full rounded-full object-cover scale-[1.03]"
          loading="eager"
          decoding="async"
        />
      ) : (
        <div
          className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#0F1E3D] via-[#0A1128] to-[#132245]"
          aria-label={brandAlt}
          title="Drop your official logo at public/logo/python-mama-logo.png"
        >
          <span className="font-display font-bold tracking-tight bg-gradient-to-r from-[#38BDF8] via-white to-[#FFD43B] bg-clip-text text-transparent">
            {siteConfig.logo.fallbackInitials}
          </span>
        </div>
      )}
    </div>
  );
}
