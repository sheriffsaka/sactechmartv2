import React from 'react';
import { Link } from 'react-router-dom';
import { APP_CONFIG, ROUTES } from '@/src/lib/config';
import { cn } from '@/src/utils/cn';

const DEFAULT_LOGO_PATH = '/assets/aistudio/SactechMartLogo_f74b3cdf.png';

function isSafeLogoSrc(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    return null;
  }
  return null;
}

interface LogoProps {
  to?: string;
  variant?: 'light' | 'dark';
  logoUrl?: string | null;
  className?: string;
  imageClassName?: string;
}

export const Logo: React.FC<LogoProps> = ({
  to = ROUTES.HOME,
  variant = 'dark',
  logoUrl = null,
  className,
  imageClassName,
}) => {
  const resolvedSrc = isSafeLogoSrc(logoUrl) ?? DEFAULT_LOGO_PATH;

  return (
    <Link
      to={to}
      className={cn(
        'inline-flex items-center whitespace-nowrap shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2',
        variant === 'light' ? 'bg-white/95 px-2 py-1' : 'bg-transparent',
        className
      )}
      aria-label={`${APP_CONFIG.appName} home`}
    >
      <img
        src={resolvedSrc}
        alt={APP_CONFIG.appName}
        referrerPolicy="no-referrer"
        className={cn('h-9 sm:h-10 w-auto object-contain bg-transparent select-none', imageClassName)}
      />
    </Link>
  );
};
