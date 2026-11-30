import React, { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { AdminLayout } from '@/src/layouts/AdminLayout';
import { CustomerLayout } from '@/src/layouts/CustomerLayout';
import { ROUTES } from '@/src/lib/config';
import { AdminCategoriesPage } from '@/src/pages/admin/AdminCategoriesPage';
import { AdminCustomersPage } from '@/src/pages/admin/AdminCustomersPage';
import { AdminDashboardPage } from '@/src/pages/admin/AdminDashboardPage';
import { AdminInventoryPage } from '@/src/pages/admin/AdminInventoryPage';
import { AdminLoginPage } from '@/src/pages/admin/AdminLoginPage';
import { AdminOrdersPage } from '@/src/pages/admin/AdminOrdersPage';
import { AdminProductsPage } from '@/src/pages/admin/AdminProductsPage';
import { AdminReviewsPage } from '@/src/pages/admin/AdminReviewsPage';
import { AdminSettingsPage } from '@/src/pages/admin/AdminSettingsPage';
import { AboutPage } from '@/src/pages/customer/AboutPage';
import { CartPage } from '@/src/pages/customer/CartPage';
import { CategoriesPage } from '@/src/pages/customer/CategoriesPage';
import { CheckoutPage } from '@/src/pages/customer/CheckoutPage';
import { ContactPage } from '@/src/pages/customer/ContactPage';
import { ForgotPasswordPage } from '@/src/pages/customer/ForgotPasswordPage';
import { HomePage } from '@/src/pages/customer/HomePage';
import { LoginPage } from '@/src/pages/customer/LoginPage';
import { MyAccountPage } from '@/src/pages/customer/MyAccountPage';
import { MyOrdersPage } from '@/src/pages/customer/MyOrdersPage';
import { NotFoundPage } from '@/src/pages/customer/NotFoundPage';
import { OrderConfirmationPage } from '@/src/pages/customer/OrderConfirmationPage';
import { OrderDetailsPage } from '@/src/pages/customer/OrderDetailsPage';
import { PaymentCallbackPage } from '@/src/pages/customer/PaymentCallbackPage';
import { ProductDetailsPage } from '@/src/pages/customer/ProductDetailsPage';
import { RegisterPage } from '@/src/pages/customer/RegisterPage';
import { ResetPasswordPage } from '@/src/pages/customer/ResetPasswordPage';
import { ShopPage } from '@/src/pages/customer/ShopPage';
import { WishlistPage } from '@/src/pages/customer/WishlistPage';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
};

export const AppRoutes: React.FC = () => {
  return (
    <>
      <ScrollToTop />
      <Routes>
        {/* Customer Storefront Routes */}
        <Route element={<CustomerLayout />}>
          <Route path={ROUTES.HOME} element={<HomePage />} />
          <Route path={ROUTES.SHOP} element={<ShopPage />} />
          <Route path={ROUTES.CATEGORIES} element={<CategoriesPage />} />
          <Route path={ROUTES.PRODUCT} element={<ProductDetailsPage />} />
          <Route path={ROUTES.PRODUCT_DETAIL} element={<ProductDetailsPage />} />
          <Route path={ROUTES.CART} element={<CartPage />} />
          <Route path={ROUTES.CHECKOUT} element={<CheckoutPage />} />
          <Route path={ROUTES.PAYMENT_CALLBACK} element={<PaymentCallbackPage />} />
          <Route path={ROUTES.ORDER_CONFIRMATION} element={<OrderConfirmationPage />} />
          <Route path={ROUTES.ORDER_CONFIRMATION_DETAIL} element={<OrderConfirmationPage />} />
          <Route path={ROUTES.LOGIN} element={<LoginPage />} />
          <Route path={ROUTES.REGISTER} element={<RegisterPage />} />
          <Route path={ROUTES.FORGOT_PASSWORD} element={<ForgotPasswordPage />} />
          <Route path={ROUTES.RESET_PASSWORD} element={<ResetPasswordPage />} />
          <Route path={ROUTES.MY_ACCOUNT} element={<MyAccountPage />} />
          <Route path={ROUTES.MY_ORDERS} element={<MyOrdersPage />} />
          <Route path={ROUTES.MY_ORDER_DETAIL} element={<OrderDetailsPage />} />
          <Route path={ROUTES.WISHLIST} element={<WishlistPage />} />
          <Route path={ROUTES.CONTACT} element={<ContactPage />} />
          <Route path={ROUTES.ABOUT} element={<AboutPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>

        {/* Administrative Authentication Route */}
        <Route path={ROUTES.ADMIN_LOGIN} element={<AdminLoginPage />} />

        {/* Administrative Console Routes */}
        <Route element={<AdminLayout />}>
          <Route path={ROUTES.ADMIN_DASHBOARD} element={<AdminDashboardPage />} />
          <Route path={ROUTES.ADMIN_PRODUCTS} element={<AdminProductsPage />} />
          <Route path={ROUTES.ADMIN_CATEGORIES} element={<AdminCategoriesPage />} />
          <Route path={ROUTES.ADMIN_INVENTORY} element={<AdminInventoryPage />} />
          <Route path={ROUTES.ADMIN_ORDERS} element={<AdminOrdersPage />} />
          <Route path={ROUTES.ADMIN_CUSTOMERS} element={<AdminCustomersPage />} />
          <Route path={ROUTES.ADMIN_REVIEWS} element={<AdminReviewsPage />} />
          <Route path={ROUTES.ADMIN_SETTINGS} element={<AdminSettingsPage />} />
        </Route>
      </Routes>
    </>
  );
};
