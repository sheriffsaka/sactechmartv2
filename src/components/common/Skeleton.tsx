import React from 'react';
import { cn } from '@/src/utils/cn';

interface SkeletonProps {
  className?: string;
}

export const Skeleton: React.FC<SkeletonProps> = ({ className }) => {
  return (
    <div
      className={cn('animate-pulse rounded-lg bg-slate-100', className)}
      aria-hidden="true"
    />
  );
};
