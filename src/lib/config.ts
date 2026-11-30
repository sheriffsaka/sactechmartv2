const rawSupabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim() || '';
const rawSupabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim() || '';

const isPlaceholderUrl =
  !rawSupabaseUrl ||
  rawSupabaseUrl.includes('your-project-id') ||
  !rawSupabaseUrl.startsWith('http');

const isPlaceholderKey =
  !rawSupabaseAnonKey ||
  rawSupabaseAnonKey.includes('your-supabase-anon-key');

export const ROUTES = {
  // Customer routes
  HOME: '/',
  SHOP: '/shop',
  CATEGORIES: '/categories',
  PRODUCT: '/product/',
  PRODUCT_DETAIL: '/product/:slug',
  CART: '/cart',
  CHECKOUT: '/checkout',
  PAYMENT_CALLBACK: '/payment/callback',
  ORDER_CONFIRMATION: '/order-confirmation',
  ORDER_CONFIRMATION_DETAIL: '/order-confirmation/:orderNumber',
  LOGIN: '/login',
  REGISTER: '/register',
  FORGOT_PASSWORD: '/forgot-password',
  RESET_PASSWORD: '/reset-password',
  MY_ACCOUNT: '/my-account',
  MY_ORDERS: '/my-orders',
  MY_ORDER_DETAIL: '/my-orders/:orderNumber',
  WISHLIST: '/wishlist',
  CONTACT: '/contact',
  ABOUT: '/about',

  // Admin routes
  ADMIN_LOGIN: '/admin/login',
  ADMIN_DASHBOARD: '/admin/dashboard',
  ADMIN_PRODUCTS: '/admin/products',
  ADMIN_CATEGORIES: '/admin/categories',
  ADMIN_INVENTORY: '/admin/inventory',
  ADMIN_ORDERS: '/admin/orders',
  ADMIN_CUSTOMERS: '/admin/customers',
  ADMIN_REVIEWS: '/admin/reviews',
  ADMIN_SETTINGS: '/admin/settings',
} as const;

export const APP_CONFIG = {
  appName: 'SactechMart',
  tagline: 'Modern everyday commerce built for Nigeria.',
  currency: 'NGN' as const,
  currencySymbol: '₦',
  locale: 'en-NG',
  supportEmail: 'support@sactechmart.com',
  supportPhone: '+234 800 000 0000',
  defaultPageSize: 12,
  supabase: {
    url: isPlaceholderUrl ? 'https://placeholder.supabase.co' : rawSupabaseUrl,
    anonKey: isPlaceholderKey ? 'placeholder-anon-key' : rawSupabaseAnonKey,
    isConfigured: !isPlaceholderUrl && !isPlaceholderKey,
  },
  storageBuckets: {
    productImages: 'product-images',
    categoryImages: 'category-images',
    storeAssets: 'store-assets',
  },
} as const;
