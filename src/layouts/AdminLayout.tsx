import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { AdminHeader } from '@/src/components/admin/AdminHeader';
import { AdminMobileDrawer } from '@/src/components/admin/AdminMobileDrawer';
import { AdminSidebar } from '@/src/components/admin/AdminSidebar';

export const AdminLayout: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <AdminSidebar />
      <AdminMobileDrawer isOpen={mobileMenuOpen} onClose={() => setMobileMenuOpen(false)} />
      <div className="lg:pl-64 flex min-h-screen flex-col">
        <AdminHeader onOpenMobileMenu={() => setMobileMenuOpen(true)} />
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
};
