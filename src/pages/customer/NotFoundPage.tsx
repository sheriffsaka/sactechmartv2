import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { ROUTES } from '@/src/lib/config';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="mx-auto max-w-lg py-16 text-center space-y-5">
      <p className="font-mono-tabular text-sm font-semibold text-teal-700">404</p>
      <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
        Page not found
      </h1>
      <p className="text-sm text-slate-600 leading-relaxed">
        The page you requested could not be found or has moved. Use the storefront links below to continue browsing.
      </p>
      <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
        <Link to={ROUTES.HOME}>
          <Button variant="primary" leftIcon={<ArrowLeft className="w-4 h-4" />}>
            Back to Storefront
          </Button>
        </Link>
        <Link to={ROUTES.SHOP}>
          <Button variant="outline">Browse Shop</Button>
        </Link>
      </div>
    </div>
  );
};
