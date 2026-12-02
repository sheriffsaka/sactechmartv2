export type UserRoleType = 'customer' | 'admin' | 'super_admin';

export type CartStatus = 'active' | 'merged' | 'converted' | 'abandoned';

export type OrderStatus =
  | 'pending_payment'
  | 'payment_confirmed'
  | 'processing'
  | 'ready_for_dispatch'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'refunded';

export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';

export type PaymentMethod = 'paystack' | 'pay_on_delivery';

export type DiscountType = 'percentage' | 'fixed';

export type ContactMessageStatus = 'new' | 'in_progress' | 'resolved';

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  email: string;
  is_active?: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserRole {
  id: string;
  user_id: string;
  role: UserRoleType;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Product {
  id: string;
  category_id: string | null;
  name: string;
  slug: string;
  sku: string;
  description: string | null;
  price: number;
  discount_price: number | null;
  stock_quantity: number;
  low_stock_threshold: number;
  is_featured: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductImage {
  id: string;
  product_id: string;
  image_url: string;
  display_order: number;
  created_at: string;
}

export interface Cart {
  id: string;
  user_id: string | null;
  guest_token_hash: string | null;
  status: CartStatus;
  created_at: string;
  updated_at: string;
}

export interface CartItem {
  id: string;
  cart_id: string;
  product_id: string;
  quantity: number;
  created_at: string;
  updated_at: string;
}

export interface Address {
  id: string;
  user_id: string;
  full_name: string;
  phone: string;
  address_line: string;
  city: string;
  state: string;
  postal_code: string | null;
  is_default: boolean;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  user_id: string | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  delivery_address: string;
  subtotal: number;
  delivery_fee: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_slug?: string | null;
  product_name: string;
  product_sku: string;
  product_image: string | null;
  unit_price: number;
  quantity: number;
  subtotal: number;
}

export interface Payment {
  id: string;
  order_id: string;
  payment_reference: string;
  payment_provider: string;
  amount: number;
  currency: 'NGN';
  status: PaymentStatus;
  channel?: string | null;
  gateway_response?: string | null;
  verified_at: string | null;
  created_at: string;
}

export interface Review {
  id: string;
  product_id: string;
  user_id: string;
  rating: number;
  review_title: string | null;
  review_text: string;
  is_approved: boolean;
  created_at: string;
  updated_at: string;
}

export interface WishlistItem {
  id: string;
  user_id: string;
  product_id: string;
  created_at: string;
}

export interface Coupon {
  id: string;
  code: string;
  discount_type: DiscountType;
  discount_value: number;
  minimum_order_amount: number;
  usage_limit: number | null;
  used_count: number;
  start_date: string | null;
  expiry_date: string | null;
  is_active: boolean;
}

export interface InventoryLog {
  id: string;
  product_id: string;
  previous_quantity: number;
  adjustment_quantity: number;
  new_quantity: number;
  reason: string;
  adjusted_by: string | null;
  created_at: string;
}

export interface OrderStatusHistory {
  id: string;
  order_id: string;
  previous_status: OrderStatus | null;
  new_status: OrderStatus;
  changed_by: string | null;
  notes: string | null;
  created_at: string;
}

export interface StoreSetting {
  id: string;
  setting_key: string;
  setting_value: unknown;
  updated_at: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string;
  message: string;
  status: ContactMessageStatus;
  created_at: string;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  created_at: string;
}

export interface PublicReview {
  id: string;
  product_id: string;
  rating: number;
  review_title: string | null;
  review_text: string;
  created_at: string;
  reviewer_name: string;
  product_name?: string;
  product_slug?: string;
}

export interface CategoryWithCount extends Category {
  product_count: number;
}

export interface ProductCatalogItem extends Product {
  category: Pick<Category, 'id' | 'name' | 'slug'> | null;
  primary_image_url: string | null;
  images: ProductImage[];
  average_rating: number;
  review_count: number;
}

export interface ProductDetailsData extends ProductCatalogItem {
  reviews: PublicReview[];
}

export type ProductSortOption =
  | 'newest'
  | 'price_asc'
  | 'price_desc'
  | 'popularity'
  | 'rating_desc';

export interface CatalogFilterParams {
  search?: string;
  categorySlug?: string;
  minPrice?: number;
  maxPrice?: number;
  inStockOnly?: boolean;
  sortBy?: ProductSortOption;
  page?: number;
  pageSize?: number;
}

export interface HeroBannerConfig {
  eyebrow: string;
  headline: string;
  subheadline: string;
  ctaLabel: string;
  ctaTo: string;
  imageUrl: string | null;
}

export interface HomepageStorefrontData {
  hero: HeroBannerConfig;
  featuredCategories: CategoryWithCount[];
  featuredProducts: ProductCatalogItem[];
  newArrivals: ProductCatalogItem[];
  specialOffers: ProductCatalogItem[];
  bestSelling: ProductCatalogItem[];
  testimonials: PublicReview[];
}

export type CartAvailabilityStatus =
  | 'in_stock'
  | 'low_stock'
  | 'exceeds_stock'
  | 'out_of_stock'
  | 'unavailable';

export interface CartItemDetail {
  id: string;
  cart_id: string;
  product_id: string;
  quantity: number;
  product_name: string;
  product_slug: string;
  product_sku: string;
  regular_price: number;
  discount_price: number | null;
  unit_price: number;
  subtotal: number;
  stock_quantity: number;
  low_stock_threshold: number;
  is_active: boolean;
  category_name: string | null;
  category_slug: string | null;
  primary_image_url: string | null;
  availability_status: CartAvailabilityStatus;
  updated_at: string;
}

export interface CartSummary {
  cartId: string | null;
  items: CartItemDetail[];
  itemCount: number;
  subtotal: number;
  hasUnavailableItems: boolean;
  hasStockIssues: boolean;
}

export interface CartMergeResult {
  merged_count: number;
  adjusted_count: number;
  removed_count: number;
}

export interface CheckoutPaymentMethodsConfig {
  paystack: boolean;
  pay_on_delivery: boolean;
}

export interface CheckoutQuote {
  subtotal: number;
  delivery_fee: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  coupon_code: string | null;
  coupon_valid: boolean;
  coupon_message: string | null;
  payment_methods: CheckoutPaymentMethodsConfig;
  item_count: number;
  has_issues: boolean;
}

export interface CreateCheckoutOrderPayload {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  addressLine: string;
  city: string;
  state: string;
  deliveryInstructions?: string;
  paymentMethod: PaymentMethod;
  couponCode?: string;
  idempotencyKey: string;
}

export interface OrderConfirmationDetails {
  order: Order & {
    city?: string | null;
    state?: string | null;
    delivery_instructions?: string | null;
    coupon_code?: string | null;
  };
  items: OrderItem[];
  reservation_expires_at: string | null;
  latest_payment?: Payment | null;
}

export interface PaystackInitializeResult {
  authorization_url: string;
  access_code: string;
  reference: string;
  order_number: string;
  amount: number;
  currency: 'NGN';
  reservation_expires_at: string | null;
}

export interface PaystackVerifyResult {
  verified: boolean;
  status: string;
  already_processed?: boolean;
  order_id?: string;
  order_number?: string | null;
  customer_email?: string | null;
  order_status?: string;
  payment_status?: string;
  payment_reference?: string;
  amount?: number;
  currency?: string;
  channel?: string | null;
  gateway_response?: string;
  stock_attention_required?: boolean;
  error?: string;
}

export interface CustomerOrderSummary extends Order {
  city?: string | null;
  state?: string | null;
  delivery_instructions?: string | null;
  coupon_code?: string | null;
  item_count: number;
  preview_item_name: string | null;
  preview_item_image: string | null;
}

export interface CustomerOrderDetailData {
  order: Order & {
    city?: string | null;
    state?: string | null;
    delivery_instructions?: string | null;
    coupon_code?: string | null;
  };
  items: OrderItem[];
  payments: Payment[];
  status_history: OrderStatusHistory[];
  reservation_expires_at: string | null;
}

export interface WishlistProductItem {
  wishlist_id: string;
  product_id: string;
  saved_at: string;
  product: ProductCatalogItem;
}

export interface AccountOverviewStats {
  totalOrders: number;
  activeOrders: number;
  completedOrders: number;
  savedAddresses: number;
  wishlistCount: number;
}

export interface AdminDashboardSummary {
  total_products: number;
  active_products: number;
  out_of_stock_products: number;
  low_stock_products: number;
  total_orders: number;
  pending_orders: number;
  completed_orders: number;
  cancelled_orders: number;
  guest_orders: number;
  registered_orders: number;
  total_customers: number;
  total_sales: number;
  average_order_value: number;
}

export interface AdminDailySalesPoint {
  date: string;
  label: string;
  orders: number;
  revenue: number;
}

export interface AdminOrderDistributionItem {
  status: OrderStatus;
  count: number;
}

export interface AdminBestSellingProduct {
  product_id: string | null;
  product_name: string;
  product_sku: string;
  units_sold: number;
  revenue: number;
}

export interface AdminRecentOrderRow {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  total_amount: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  order_status: OrderStatus;
  is_guest: boolean;
  created_at: string;
}

export interface AdminLowStockItem {
  id: string;
  name: string;
  sku: string;
  stock_quantity: number;
  low_stock_threshold: number;
}

export interface AdminDashboardOverview {
  summary: AdminDashboardSummary;
  sales_series: AdminDailySalesPoint[];
  order_distribution: AdminOrderDistributionItem[];
  best_selling_products: AdminBestSellingProduct[];
  recent_orders: AdminRecentOrderRow[];
  low_stock_items: AdminLowStockItem[];
}

export interface AdminProductRecord extends Product {
  category: Pick<Category, 'id' | 'name' | 'slug'> | null;
  images: ProductImage[];
  primary_image_url: string | null;
}

export interface AdminSaveProductInput {
  id?: string | null;
  category_id: string | null;
  name: string;
  slug: string;
  sku: string;
  description: string | null;
  price: number;
  discount_price: number | null;
  stock_quantity: number;
  low_stock_threshold: number;
  is_featured: boolean;
  is_active: boolean;
  image_urls: string[];
}

export interface AdminSaveCategoryInput {
  id?: string | null;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  is_active: boolean;
}

export interface AdminInventoryLogDetail extends InventoryLog {
  product_name: string;
  product_sku: string;
  adjusted_by_name: string | null;
}

export interface AdminOrderSummary extends Order {
  city?: string | null;
  state?: string | null;
  delivery_instructions?: string | null;
  coupon_code?: string | null;
  stock_restored?: boolean;
  item_count: number;
}

export interface AdminOrderStatusHistoryEntry extends OrderStatusHistory {
  changed_by_name: string | null;
}

export interface AdminOrderDetailData {
  order: Order & {
    city?: string | null;
    state?: string | null;
    delivery_instructions?: string | null;
    coupon_code?: string | null;
    stock_restored?: boolean;
  };
  items: OrderItem[];
  payments: Payment[];
  status_history: AdminOrderStatusHistoryEntry[];
  reservation_expires_at: string | null;
}

export interface AdminCustomerSummary {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  order_count: number;
  total_spent: number;
  last_order_at: string | null;
  address_count: number;
}

export interface AdminCustomerDetailData {
  profile: Profile;
  addresses: Address[];
  orders: AdminOrderSummary[];
}

export interface PromoAnnouncementConfig {
  enabled: boolean;
  text: string;
  coupon_code: string;
  cta_label: string;
  cta_to: string;
}

export interface StoreBrandingConfig {
  store_name: string;
  tagline: string;
  support_email: string;
  support_phone: string;
  logo_url: string;
}

export interface DeliveryConfig {
  default_fee: number;
  free_delivery_threshold: number;
  state_fees: Record<string, number>;
}

export interface TaxConfig {
  enabled: boolean;
  rate: number;
  label: string;
}

export interface ReservationConfig {
  expiry_minutes: number;
}

export interface ReviewPolicyConfig {
  auto_approve: boolean;
}

export interface StoreSettingsBundle {
  payment_methods: CheckoutPaymentMethodsConfig;
  delivery_config: DeliveryConfig;
  tax_config: TaxConfig;
  reservation_config: ReservationConfig;
  hero_banner: HeroBannerConfig;
  promo_announcement: PromoAnnouncementConfig;
  review_policy: ReviewPolicyConfig;
  store_branding: StoreBrandingConfig;
}

export interface ReviewEligibilityResult {
  authenticated: boolean;
  has_purchased: boolean;
  can_review: boolean;
  existing_review: Review | null;
}

export interface AdminReviewRecord extends Review {
  product_name: string;
  product_slug: string;
  product_sku: string;
  reviewer_name: string;
  reviewer_email: string;
  verified_purchase: boolean;
}

export interface AdminSaveCouponInput {
  id?: string | null;
  code: string;
  discount_type: DiscountType;
  discount_value: number;
  minimum_order_amount: number;
  usage_limit: number | null;
  start_date: string | null;
  expiry_date: string | null;
  is_active: boolean;
}
