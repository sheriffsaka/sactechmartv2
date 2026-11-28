import React, { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { cn } from '@/src/utils/cn';

interface ProductImageFrameProps {
  src: string | null | undefined;
  alt: string;
  aspectClassName?: string;
  className?: string;
  imgClassName?: string;
  fallbackLabel?: string;
  eager?: boolean;
}

export const ProductImageFrame: React.FC<ProductImageFrameProps> = ({
  src,
  alt,
  aspectClassName = 'aspect-[4/3]',
  className,
  imgClassName,
  fallbackLabel,
  eager = false,
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [src]);

  const showFallback = !src || hasError;

  return (
    <div
      className={cn(
        'relative overflow-hidden bg-slate-100 flex items-center justify-center',
        aspectClassName,
        className
      )}
    >
      {showFallback ? (
        <div className="flex flex-col items-center justify-center gap-2 p-4 text-center text-slate-400 select-none">
          <Package className="w-8 h-8 text-slate-300" aria-hidden="true" />
          {fallbackLabel && (
            <span className="text-xs font-medium text-slate-400 line-clamp-1 max-w-[160px]">
              {fallbackLabel}
            </span>
          )}
        </div>
      ) : (
        <img
          src={src}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          referrerPolicy="no-referrer"
          onError={() => setHasError(true)}
          className={cn(
            'h-full w-full object-cover object-center transition-transform duration-200',
            imgClassName
          )}
        />
      )}
    </div>
  );
};
