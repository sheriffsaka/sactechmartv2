import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, FolderTree, Mail, Search, ShieldCheck, ShoppingBag, Truck } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { EmptyState } from '@/src/components/common/EmptyState';
import { Input } from '@/src/components/common/Input';
import { Skeleton } from '@/src/components/common/Skeleton';
import { CategoryCard } from '@/src/components/customer/CategoryCard';
import { ProductCard } from '@/src/components/customer/ProductCard';
import { ProductCardSkeleton } from '@/src/components/customer/ProductCardSkeleton';
import { ProductImageFrame } from '@/src/components/customer/ProductImageFrame';
import { StarRating } from '@/src/components/customer/StarRating';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/hooks/useToast';
import { APP_CONFIG, ROUTES } from '@/src/lib/config';
import { databaseService } from '@/src/services/database.service';
import type { HomepageStorefrontData, ProductCatalogItem } from '@/src/types/database.types';
import { cn } from '@/src/utils/cn';
import { isValidEmail, validateRequired } from '@/src/utils/validation';

type ShowcaseTab = 'featured' | 'new' | 'offers' | 'bestsellers';

const SHOWCASE_TABS: Array<{ key: ShowcaseTab; label: string }> = [
  { key: 'featured', label: 'Featured' },
  { key: 'new', label: 'New Arrivals' },
  { key: 'offers', label: 'Special Offers' },
  { key: 'bestsellers', label: 'Best Sellers' },
];

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const { isConfigured } = useAuth();
  const { showToast } = useToast();

  const [data, setData] = useState<HomepageStorefrontData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ShowcaseTab>('featured');
  const [heroSearch, setHeroSearch] = useState('');

  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterError, setNewsletterError] = useState<string | null>(null);
  const [subscribing, setSubscribing] = useState(false);

  const loadHomepage = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await databaseService.getHomepageData();
    if (res.error) {
      setError(res.error);
    } else {
      setData(res.data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadHomepage();
  }, [loadHomepage]);

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = heroSearch.trim();
    if (trimmed) {
      navigate(`${ROUTES.SHOP}?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate(ROUTES.SHOP);
    }
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err =
      validateRequired(newsletterEmail, 'Email address') ||
      (!isValidEmail(newsletterEmail) ? 'Enter a valid email address.' : null);

    if (err) {
      setNewsletterError(err);
      return;
    }

    setNewsletterError(null);
    setSubscribing(true);
    const res = await databaseService.subscribeNewsletter(newsletterEmail);
    setSubscribing(false);

    if (res.error) {
      showToast({ title: 'Subscription unavailable', message: res.error, variant: 'error' });
      return;
    }

    setNewsletterEmail('');
    showToast({
      title: res.data?.alreadySubscribed ? 'Already subscribed' : 'Subscribed',
      message: res.data?.alreadySubscribed
        ? 'This email is already registered for SactechMart updates.'
        : 'Thank you for subscribing to SactechMart updates.',
      variant: 'success',
    });
  };

  const getTabProducts = (): ProductCatalogItem[] => {
    if (!data) return [];
    switch (activeTab) {
      case 'new':
        return data.newArrivals;
      case 'offers':
        return data.specialOffers;
      case 'bestsellers':
        return data.bestSelling;
      case 'featured':
      default:
        return data.featuredProducts;
    }
  };

  const visibleProducts = getTabProducts();
  const hero = data?.hero;

  return (
    <div className="space-y-16 sm:space-y-20">
      {/* 1. Promotional Hero Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-center space-y-6 py-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
            <span>{hero?.eyebrow ?? `SactechMart Storefront · ${APP_CONFIG.currency}`}</span>
            <span aria-hidden="true">·</span>
            <span>Paystack Verified</span>
          </div>

          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] text-balance">
            {hero?.headline ?? 'Everyday essentials, delivered with clarity and speed.'}
          </h1>

          <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
            {hero?.subheadline ??
              'Browse verified stock, compare transparent Naira pricing, and check out seamlessly as a guest or registered customer.'}
          </p>

          <form onSubmit={handleHeroSearch} className="flex flex-col sm:flex-row gap-2.5 max-w-xl">
            <div className="flex-1">
              <Input
                placeholder="Search products, SKUs, or categories..."
                value={heroSearch}
                onChange={(e) => setHeroSearch(e.target.value)}
                leftIcon={<Search className="w-4 h-4" />}
                aria-label="Search storefront products"
              />
            </div>
            <Button type="submit" variant="secondary" size="md">
              Search
            </Button>
          </form>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link to={hero?.ctaTo ?? ROUTES.SHOP}>
              <Button variant="primary" size="lg" rightIcon={<ArrowRight className="w-4 h-4" />}>
                {hero?.ctaLabel ?? 'Browse Catalogue'}
              </Button>
            </Link>
            <Link to={ROUTES.CATEGORIES}>
              <Button variant="outline" size="lg">
                All Categories
              </Button>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5">
          {hero?.imageUrl ? (
            <div className="h-full min-h-[280px] rounded-2xl border border-slate-200 overflow-hidden bg-slate-100">
              <ProductImageFrame
                src={hero.imageUrl}
                alt={hero.headline}
                aspectClassName="h-full min-h-[280px]"
                eager
              />
            </div>
          ) : (
            <div className="h-full min-h-[280px] rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:p-8 flex flex-col justify-between">
              <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                <span className="font-display text-sm font-semibold text-slate-900">
                  Why Shop SactechMart
                </span>
                <span className="font-mono-tabular text-xs font-medium text-teal-700">
                  {APP_CONFIG.currency} ({APP_CONFIG.currencySymbol})
                </span>
              </div>

              <div className="my-6 space-y-4">
                <div className="flex items-start gap-3">
                  <Truck className="w-5 h-5 text-teal-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Nationwide Delivery</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Clear delivery fees across Nigerian states calculated prior to checkout.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-5 h-5 text-teal-600 mt-0.5 shrink-0" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Real-Time Stock Accuracy</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Live unit availability and verified customer product ratings.
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4 text-xs text-slate-500">
                Guest checkout supported · No mandatory account required
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 2. Featured Product Categories */}
      <section className="space-y-6 border-t border-slate-200 pt-12">
        <div className="flex items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Shop by Category
            </h2>
            <p className="text-sm text-slate-600">
              Explore active product collections across the store.
            </p>
          </div>
          <Link
            to={ROUTES.CATEGORIES}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0"
          >
            <span>All Categories</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((idx) => (
              <div key={idx} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <Skeleton className="aspect-[16/10] w-full rounded-none" />
                <div className="p-4 space-y-2">
                  <Skeleton className="h-5 w-1/2" />
                  <Skeleton className="h-3.5 w-4/5" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <EmptyState
            title="Unable to load categories"
            description={error}
            action={
              <Button variant="primary" onClick={() => void loadHomepage()}>
                Retry
              </Button>
            }
          />
        ) : !data || data.featuredCategories.length === 0 ? (
          <EmptyState
            icon={<FolderTree className="w-5 h-5" />}
            title={
              isConfigured
                ? 'No active categories published yet'
                : 'Categories load from Supabase'
            }
            description={
              isConfigured
                ? 'Active categories created by an administrator will appear here automatically.'
                : 'Connect your Supabase credentials and run the schema migration to display live storefront categories.'
            }
            action={
              <Link to={ROUTES.SHOP}>
                <Button variant="outline">Browse Shop</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {data.featuredCategories.map((category) => (
              <CategoryCard key={category.id} category={category} />
            ))}
          </div>
        )}
      </section>

      {/* 3. Curated Storefront Showcase (Featured, New Arrivals, Special Offers, Best Sellers) */}
      <section className="space-y-6 border-t border-slate-200 pt-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              Curated Selection
            </h2>
            <p className="text-sm text-slate-600">
              Filter between featured items, recent arrivals, discounted offers, and top-rated picks.
            </p>
          </div>

          <div
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
            role="tablist"
            aria-label="Product showcase filters"
          >
            {SHOWCASE_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600',
                  activeTab === tab.key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((idx) => (
              <ProductCardSkeleton key={idx} />
            ))}
          </div>
        ) : error ? (
          <EmptyState
            title="Unable to load products"
            description={error}
            action={
              <Button variant="primary" onClick={() => void loadHomepage()}>
                Retry
              </Button>
            }
          />
        ) : visibleProducts.length === 0 ? (
          <EmptyState
            icon={<ShoppingBag className="w-5 h-5" />}
            title={
              isConfigured
                ? 'No products in this collection yet'
                : 'Live Catalogue Awaits Supabase Connection'
            }
            description={
              isConfigured
                ? 'Try switching tabs or visit the full catalogue to view all active products.'
                : 'Once Supabase URL and anon key are configured and products are added, active items will render here with real stock and NGN pricing.'
            }
            action={
              <Link to={ROUTES.SHOP}>
                <Button variant="primary">Open Full Catalogue</Button>
              </Link>
            }
          />
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {visibleProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
            <div className="flex justify-center pt-2">
              <Link to={ROUTES.SHOP}>
                <Button variant="outline" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  View Full Catalogue
                </Button>
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* 4. Approved Customer Reviews & Newsletter */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 border-t border-slate-200 pt-12">
        <div className="lg:col-span-7 space-y-5">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-bold text-slate-900">
              Verified Customer Reviews
            </h2>
            <p className="text-sm text-slate-600">
              Feedback from customers with approved, verified purchases.
            </p>
          </div>

          {!loading && data && data.testimonials.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {data.testimonials.map((review) => (
                <article
                  key={review.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-3"
                >
                  <StarRating rating={review.rating} showNumeric={false} />
                  {review.review_title && (
                    <h3 className="font-display text-sm font-semibold text-slate-900">
                      {review.review_title}
                    </h3>
                  )}
                  <p className="text-sm text-slate-600 leading-relaxed line-clamp-3">
                    {review.review_text}
                  </p>
                  <div className="text-xs text-slate-500 pt-1 border-t border-slate-100">
                    <span className="font-medium text-slate-800">{review.reviewer_name}</span>
                    {review.product_name && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span>{review.product_name}</span>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-sm text-slate-600">
              Approved customer reviews will appear here as verified shoppers rate their delivered orders.
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 sm:p-8 space-y-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white text-teal-600">
              <Mail className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Storefront Updates
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Receive restock alerts, new arrivals, and verified seasonal offers directly in your inbox.
              </p>
            </div>

            <form onSubmit={handleNewsletterSubmit} noValidate className="space-y-3 pt-1">
              <Input
                label="Email address"
                type="email"
                placeholder="you@example.com"
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                error={newsletterError}
                required
              />
              <Button type="submit" variant="primary" fullWidth isLoading={subscribing}>
                Subscribe to Updates
              </Button>
            </form>
          </div>
        </div>
      </section>
    </div>
  );
};
