import React, { useEffect, useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Tag, X } from 'lucide-react';
import { CustomerFooter } from '@/src/components/customer/CustomerFooter';
import { CustomerHeader } from '@/src/components/customer/CustomerHeader';
import { useStoreConfig } from '@/src/hooks/useStoreConfig';
import { ROUTES } from '@/src/lib/config';

function resolveSafePromoHref(raw?: string | null): { type: 'internal' | 'external'; href: string } {
  const trimmed = raw?.trim() || '';
  if (!trimmed) return { type: 'internal', href: ROUTES.SHOP };
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return { type: 'internal', href: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return { type: 'external', href: trimmed };
    }
  } catch {
    return { type: 'internal', href: ROUTES.SHOP };
  }
  return { type: 'internal', href: ROUTES.SHOP };
}

export const CustomerLayout: React.FC = () => {
  const { settings } = useStoreConfig();
  const promo = settings.promo_announcement;
  const promoFingerprint = `${promo.enabled}:${promo.text}:${promo.coupon_code}:${promo.cta_to}`;
  const [dismissedFingerprint, setDismissedFingerprint] = useState<string | null>(null);

  useEffect(() => {
    if (dismissedFingerprint && dismissedFingerprint !== promoFingerprint) {
      setDismissedFingerprint(null);
    }
  }, [dismissedFingerprint, promoFingerprint]);

  const showAnnouncement =
    promo.enabled &&
    promo.text.trim().length > 0 &&
    dismissedFingerprint !== promoFingerprint;

  const safeCta = resolveSafePromoHref(promo.cta_to);

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      {showAnnouncement && (
        <div
          role="region"
          aria-label="Store promotion"
          className="bg-slate-900 text-white border-b border-slate-800"
        >
          <div className="mx-auto flex min-h-[36px] max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 py-1.5 text-xs">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
              <Tag className="w-3.5 h-3.5 text-teal-400 shrink-0" aria-hidden="true" />
              <p className="truncate font-medium text-slate-100">{promo.text}</p>
              {promo.coupon_code.trim().length > 0 && (
                <span className="font-mono-tabular font-semibold text-teal-300 shrink-0">
                  Code: {promo.coupon_code.trim().toUpperCase()}
                </span>
              )}
              {promo.cta_label.trim().length > 0 &&
                (safeCta.type === 'external' ? (
                  <a
                    href={safeCta.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-white underline underline-offset-4 hover:text-teal-300 shrink-0"
                  >
                    {promo.cta_label}
                  </a>
                ) : (
                  <Link
                    to={safeCta.href}
                    className="font-semibold text-white underline underline-offset-4 hover:text-teal-300 shrink-0"
                  >
                    {promo.cta_label}
                  </Link>
                ))}
            </div>
            <button
              type="button"
              onClick={() => setDismissedFingerprint(promoFingerprint)}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
              aria-label="Dismiss announcement"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      <CustomerHeader />
      <main className="flex-1 w-full">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
          <Outlet />
        </div>
      </main>
      <CustomerFooter />
    </div>
  );
};
