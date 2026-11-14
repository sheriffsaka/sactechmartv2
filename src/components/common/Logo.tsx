import React from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '@/src/assets/BrandMark';
import { APP_CONFIG, ROUTES } from '@/src/lib/config';
import { cn } from '@/src/utils/cn';

interface LogoProps {
  to?: string;
  variant?: 'light' | 'dark';
  logoUrl?: string | null;
  className?: string;
}

export const Logo: React.FC<LogoProps> = ({
  to = ROUTES.HOME,
  variant = 'dark',
  logoUrl = null,
  className,
}) => {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 focus-visible:ring-offset-2',
        className
      )}
      aria-label={`${APP_CONFIG.appName} home`}
    >
      {logoUrl ? (
        <img
          src={logoUrl}
          alt={APP_CONFIG.appName}
          referrerPolicy="no-referrer"
          className="h-8 w-auto object-contain"
        />
      ) : (
        <>
          <BrandMark className="w-7 h-7 shrink-0" />
          <span
            className={cn(
              'font-display text-lg font-bold tracking-tight whitespace-nowrap shrink-0',
              variant === 'light' ? 'text-white' : 'text-slate-900'
            )}
          >
            Sactech<span className={variant === 'light' ? 'text-teal-400' : 'text-teal-600'}>Mart</span>
          </span>
        </>
      )}
    </Link>
  );
};
