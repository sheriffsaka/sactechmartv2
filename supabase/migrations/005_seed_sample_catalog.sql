-- Sample Storefront Seed: Electronics Categories, Products, Product Images, Hero Banner & Promo Coupon
-- Safe and idempotent: existing products/categories edited or added via the Admin Dashboard are preserved.
-- Run this in your Supabase SQL Editor after 001_sactechmart_schema.sql.

-- 1. Seed 5 Core Electronics Categories
insert into public.categories (name, slug, description, image_url, is_active)
values
  (
    'Laptops',
    'laptops',
    'High-performance ultrabooks, creator workstations, and 2-in-1 convertibles built for work and study.',
    '/images/catalog/laptop_studio.jpg',
    true
  ),
  (
    'Tablets',
    'tablets',
    'Slim, vibrant touchscreen tablets with stylus and keyboard versatility for productivity on the move.',
    '/images/catalog/tablet_studio.jpg',
    true
  ),
  (
    'Mobile Phones',
    'mobile-phones',
    'Factory-unlocked flagship smartphones with pro-grade cameras, 5G connectivity, and all-day battery life.',
    '/images/catalog/smartphone_studio.jpg',
    true
  ),
  (
    'Electronic Gadgets',
    'electronic-gadgets',
    'Smartwatches, active noise-cancelling headphones, and portable audio gear engineered for daily life.',
    '/images/catalog/headphones_studio.jpg',
    true
  ),
  (
    'Accessories',
    'accessories',
    'GaN fast chargers, USB-C multi-port hubs, wireless mice, and essential workspace companions.',
    '/images/catalog/charger_hub_studio.jpg',
    true
  )
on conflict (slug) do nothing;

-- 2. Seed 14 Sample Products Across All 5 Categories (NGN Pricing)
insert into public.products (
  category_id, name, slug, sku, description, price, discount_price,
  stock_quantity, low_stock_threshold, is_featured, is_active
)
values
  -- Laptops
  (
    (select id from public.categories where slug = 'laptops' limit 1),
    'Apple MacBook Air 13" M3 (16GB / 512GB)',
    'apple-macbook-air-13-m3-16gb-512gb',
    'STM-LAP-001',
    'Fanless anodized aluminum ultrabook powered by the Apple M3 chip with 16GB unified memory, 512GB NVMe SSD, Liquid Retina display, and up to 18 hours of battery life.',
    1890000,
    1795000,
    8,
    3,
    true,
    true
  ),
  (
    (select id from public.categories where slug = 'laptops' limit 1),
    'Dell XPS 14 Ultra 7 Laptop (16GB / 1TB SSD)',
    'dell-xps-14-ultra-7-16gb-1tb',
    'STM-LAP-002',
    'Precision CNC-machined laptop featuring an Intel Core Ultra 7 processor, 14.5-inch anti-reflective display, 16GB LPDDR5x RAM, and 1TB PCIe SSD.',
    2150000,
    null,
    5,
    3,
    true,
    true
  ),
  (
    (select id from public.categories where slug = 'laptops' limit 1),
    'HP Envy x360 15" 2-in-1 Touchscreen Laptop',
    'hp-envy-x360-15-touchscreen-laptop',
    'STM-LAP-003',
    'Convertible 360-degree hinge laptop with FHD IPS touchscreen, backlit keyboard, fast USB-C charging, and 512GB SSD for creators and students.',
    1280000,
    1190000,
    3,
    5,
    false,
    true
  ),

  -- Tablets
  (
    (select id from public.categories where slug = 'tablets' limit 1),
    'Apple iPad Air 11" M2 Wi-Fi (256GB)',
    'apple-ipad-air-11-m2-256gb',
    'STM-TAB-001',
    'Lightweight 11-inch Liquid Retina tablet driven by the M2 chip, compatible with Apple Pencil Pro and Magic Keyboard for sketching, notes, and multitasking.',
    1050000,
    985000,
    10,
    4,
    true,
    true
  ),
  (
    (select id from public.categories where slug = 'tablets' limit 1),
    'Samsung Galaxy Tab S9 FE (128GB + S Pen)',
    'samsung-galaxy-tab-s9-fe-128gb',
    'STM-TAB-002',
    'IP68 water-resistant Android tablet bundled with an S Pen stylus, 90Hz adaptive display, dual stereo speakers, and expandable microSD storage.',
    695000,
    null,
    7,
    3,
    false,
    true
  ),

  -- Mobile Phones
  (
    (select id from public.categories where slug = 'mobile-phones' limit 1),
    'Apple iPhone 16 Pro (256GB, Natural Titanium)',
    'apple-iphone-16-pro-256gb-titanium',
    'STM-MOB-001',
    'Grade 5 titanium smartphone with 6.3-inch Super Retina XDR 120Hz display, 48MP Fusion camera system, 4K 120fps Dolby Vision video, and USB-C.',
    1950000,
    null,
    6,
    3,
    true,
    true
  ),
  (
    (select id from public.categories where slug = 'mobile-phones' limit 1),
    'Samsung Galaxy S24 Ultra (512GB, Titanium Black)',
    'samsung-galaxy-s24-ultra-512gb',
    'STM-MOB-002',
    'Flagship 6.8-inch QHD+ AMOLED smartphone with integrated S Pen, 200MP quad telephoto camera array, and Titanium frame.',
    1780000,
    1650000,
    9,
    3,
    true,
    true
  ),
  (
    (select id from public.categories where slug = 'mobile-phones' limit 1),
    'Google Pixel 9 (128GB, Obsidian)',
    'google-pixel-9-128gb-obsidian',
    'STM-MOB-003',
    'Unlocked 5G smartphone featuring the Tensor G4 processor, Actua OLED display, advanced computational photography, and 7 years of OS updates.',
    1120000,
    null,
    0,
    3,
    false,
    true
  ),

  -- Electronic Gadgets
  (
    (select id from public.categories where slug = 'electronic-gadgets' limit 1),
    'Sony WH-1000XM5 Wireless Noise-Cancelling Headphones',
    'sony-wh-1000xm5-anc-headphones',
    'STM-GAD-001',
    'Industry-leading multi-microphone active noise cancellation, 30-hour battery life, multipoint Bluetooth pairing, and ultra-comfortable soft-fit earpads.',
    485000,
    440000,
    14,
    5,
    true,
    true
  ),
  (
    (select id from public.categories where slug = 'electronic-gadgets' limit 1),
    'Apple Watch Series 10 GPS (46mm Aluminum)',
    'apple-watch-series-10-gps-46mm',
    'STM-GAD-002',
    'Thinnest Apple Watch design featuring a wide-angle Always-On OLED Retina display, heart rate and sleep tracking, fast charging, and 50m water resistance.',
    640000,
    null,
    11,
    4,
    true,
    true
  ),
  (
    (select id from public.categories where slug = 'electronic-gadgets' limit 1),
    'Soundcore Motion X600 Spatial Portable Speaker',
    'soundcore-motion-x600-portable-speaker',
    'STM-GAD-003',
    '50W spatial audio Bluetooth speaker housed in a brushed aluminum body with IPX7 waterproof protection and 12-hour playtime.',
    245000,
    null,
    12,
    4,
    false,
    true
  ),

  -- Accessories
  (
    (select id from public.categories where slug = 'accessories' limit 1),
    'Anker Prime 100W GaN 3-Port Fast Charger',
    'anker-prime-100w-gan-charger',
    'STM-ACC-001',
    'Compact GaN fast wall charger with dual USB-C Power Delivery ports and one USB-A port capable of fast-charging a laptop, tablet, and phone simultaneously.',
    98000,
    84500,
    25,
    6,
    true,
    true
  ),
  (
    (select id from public.categories where slug = 'accessories' limit 1),
    'UGREEN 9-in-1 USB-C 4K HDMI Aluminum Hub',
    'ugreen-9-in-1-usb-c-hub',
    'STM-ACC-002',
    'Multi-port USB-C docking adapter featuring 4K@60Hz HDMI output, 100W PD pass-through charging, Gigabit Ethernet, SD/TF card reader, and USB 3.0 ports.',
    62000,
    null,
    18,
    5,
    false,
    true
  ),
  (
    (select id from public.categories where slug = 'accessories' limit 1),
    'Logitech MX Master 3S Wireless Productivity Mouse',
    'logitech-mx-master-3s-wireless-mouse',
    'STM-ACC-003',
    'Ergonomic wireless mouse featuring an 8000 DPI Darkfield sensor, quiet-click switches, MagSpeed electromagnetic scroll wheel, and multi-device Flow support.',
    145000,
    null,
    15,
    5,
    false,
    true
  )
on conflict (slug) do nothing;

-- 3. Attach Primary Studio Images to Each Sample Product
with image_map (slug, image_url, display_order) as (
  values
    ('apple-macbook-air-13-m3-16gb-512gb', '/images/catalog/laptop_studio.jpg', 0),
    ('dell-xps-14-ultra-7-16gb-1tb', '/images/catalog/laptop_dark_studio.jpg', 0),
    ('hp-envy-x360-15-touchscreen-laptop', '/images/catalog/laptop_dark_studio.jpg', 0),
    ('apple-ipad-air-11-m2-256gb', '/images/catalog/tablet_studio.jpg', 0),
    ('samsung-galaxy-tab-s9-fe-128gb', '/images/catalog/tablet_studio.jpg', 0),
    ('apple-iphone-16-pro-256gb-titanium', '/images/catalog/smartphone_studio.jpg', 0),
    ('samsung-galaxy-s24-ultra-512gb', '/images/catalog/smartphone_ultra_studio.jpg', 0),
    ('google-pixel-9-128gb-obsidian', '/images/catalog/smartphone_ultra_studio.jpg', 0),
    ('sony-wh-1000xm5-anc-headphones', '/images/catalog/headphones_studio.jpg', 0),
    ('apple-watch-series-10-gps-46mm', '/images/catalog/smartwatch_studio.jpg', 0),
    ('soundcore-motion-x600-portable-speaker', '/images/catalog/speaker_studio.jpg', 0),
    ('anker-prime-100w-gan-charger', '/images/catalog/charger_hub_studio.jpg', 0),
    ('ugreen-9-in-1-usb-c-hub', '/images/catalog/charger_hub_studio.jpg', 0),
    ('logitech-mx-master-3s-wireless-mouse', '/images/catalog/mouse_studio.jpg', 0)
)
insert into public.product_images (product_id, image_url, display_order)
select p.id, m.image_url, m.display_order
from image_map m
inner join public.products p on p.slug = m.slug
where not exists (
  select 1
  from public.product_images pi
  where pi.product_id = p.id
    and pi.display_order = m.display_order
);

-- 4. Seed Hero Banner Store Setting (preserving any custom admin hero banner if already set)
insert into public.store_settings (setting_key, setting_value)
values (
  'hero_banner',
  '{
    "eyebrow": "SactechMart Electronics · Nigerian Naira (NGN)",
    "headline": "Performance laptops, flagship phones, and everyday tech.",
    "subheadline": "Shop verified stock across laptops, tablets, mobile phones, smart gadgets, and accessories with transparent NGN pricing and Paystack checkout.",
    "ctaLabel": "Browse Catalogue",
    "ctaTo": "/shop",
    "imageUrl": "/images/catalog/hero_electronics.jpg"
  }'::jsonb
)
on conflict (setting_key) do nothing;

-- 5. Seed Sample Promotional Coupon for Checkout Testing
insert into public.coupons (
  code, discount_type, discount_value, minimum_order_amount, usage_limit, is_active
)
values (
  'SACTECH10',
  'percentage',
  10,
  50000,
  500,
  true
)
on conflict (code) do nothing;
