import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Layers } from 'lucide-react';
import { Button } from './Button';

interface PlaceholderFeatureViewProps {
  sectionLabel: string;
  title: string;
  description: string;
  phaseNote: string;
  primaryCtaLabel?: string;
  primaryCtaTo?: string;
  secondaryCtaLabel?: string;
  secondaryCtaTo?: string;
  plannedCapabilities?: string[];
  icon?: React.ReactNode;
}

export const PlaceholderFeatureView: React.FC<PlaceholderFeatureViewProps> = ({
  sectionLabel,
  title,
  description,
  phaseNote,
  primaryCtaLabel = 'Return Home',
  primaryCtaTo = '/',
  secondaryCtaLabel,
  secondaryCtaTo,
  plannedCapabilities = [],
  icon,
}) => {
  return (
    <div className="mx-auto max-w-3xl py-8 sm:py-12">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-10">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <span>{sectionLabel}</span>
          <span aria-hidden="true">·</span>
          <span className="text-teal-700">{phaseNote}</span>
        </div>

        <div className="mt-5 flex items-start gap-4">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-800">
            {icon ?? <Layers className="w-5 h-5" aria-hidden="true" />}
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
              {title}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
              {description}
            </p>
          </div>
        </div>

        {plannedCapabilities.length > 0 && (
          <div className="mt-8 border-t border-slate-100 pt-6">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Scoped Module Requirements
            </h2>
            <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {plannedCapabilities.map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-2.5 text-sm text-slate-700"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-teal-600 shrink-0" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-6">
          <Link to={primaryCtaTo}>
            <Button variant="primary" rightIcon={<ArrowRight className="w-4 h-4" />}>
              {primaryCtaLabel}
            </Button>
          </Link>
          {secondaryCtaLabel && secondaryCtaTo && (
            <Link to={secondaryCtaTo}>
              <Button variant="outline">{secondaryCtaLabel}</Button>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};
