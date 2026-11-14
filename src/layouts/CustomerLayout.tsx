import React from 'react';
import { Outlet } from 'react-router-dom';
import { CustomerFooter } from '@/src/components/customer/CustomerFooter';
import { CustomerHeader } from '@/src/components/customer/CustomerHeader';

export const CustomerLayout: React.FC = () => {
  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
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
