import React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/src/utils/cn';

interface LoadingSpinnerProps {
  label?: string;
  fullPage?: boolean;
  className?: string;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  label = 'Loading...',
  fullPage = false,
  className,
}) => {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center gap-3 text-slate-600',
        fullPage ? 'min-h-[60vh] w-full' : 'py-10',
        className
      )}
      role="status"
      aria-live="polite"
    >
      <Loader2 className="w-6 h-6 animate-spin text-teal-600" aria-hidden="true" />
      <span className="text-sm font-medium text-slate-600">{label}</span>
    </div>
  );
};
