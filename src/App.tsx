import { BrowserRouter } from 'react-router-dom';
import { ToastContainer } from '@/src/components/common/ToastContainer';
import { AuthProvider } from '@/src/contexts/AuthContext';
import { CartProvider } from '@/src/contexts/CartContext';
import { ToastProvider } from '@/src/contexts/ToastContext';
import { WishlistProvider } from '@/src/contexts/WishlistContext';
import { AppRoutes } from '@/src/routes/AppRoutes';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <CartProvider>
            <WishlistProvider>
              <AppRoutes />
              <ToastContainer />
            </WishlistProvider>
          </CartProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
