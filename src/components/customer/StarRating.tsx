import React from 'react';
import { Star } from 'lucide-react';
import { cn } from '@/src/utils/cn';

interface StarRatingProps {
  rating: number;
  reviewCount?: number;
  showNumeric?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export const StarRating: React.FC<StarRatingProps> = ({
  rating,
  reviewCount,
  showNumeric = true,
  size = 'sm',
  className,
}) => {
  const clamped = Math.max(0, Math.min(5, rating));
  const iconSize = size === 'sm' ? 'w-3.5 h-3.5' : 'w-4 h-4';

  return (
    <div
      className={cn('inline-flex items-center gap-1.5 text-slate-600', className)}
      aria-label={`Rated ${clamped.toFixed(1)} out of 5 stars${typeof reviewCount === 'number' ? `, ${reviewCount} reviews` : ''}`}
    >
      <div className="inline-flex items-center gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((starIndex) => {
          const filled = clamped >= starIndex - 0.25;
          return (
            <Star
              key={starIndex}
              className={cn(
                iconSize,
                filled ? 'fill-amber-400 text-amber-400' : 'fill-slate-100 text-slate-300'
              )}
            />
          );
        })}
      </div>

      {showNumeric && (
        <span className="font-mono-tabular text-xs font-medium text-slate-700">
          {clamped > 0 ? clamped.toFixed(1) : '0.0'}
        </span>
      )}

      {typeof reviewCount === 'number' && (
        <span className="font-mono-tabular text-xs text-slate-400">
          ({reviewCount})
        </span>
      )}
    </div>
  );
};
