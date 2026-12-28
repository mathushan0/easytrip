'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Sidebar from '@/components/layout/Sidebar';
import { useUserStore } from '@/stores/userStore';
import { getToken, LOCAL_MODE } from '@/lib/api';

export default function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const { user, fetchUser } = useUserStore();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // The signed-in user lives in localStorage, which the server prerender
  // cannot see. Render the app shell only after mount to avoid a hydration
  // mismatch between the server HTML and the client's stored session.
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token && !LOCAL_MODE) {
      router.push('/auth/signin');
      return;
    }

    if (!user) {
      fetchUser().then(() => {
        if (!useUserStore.getState().user) router.push('/auth/signin');
      });
    }
  }, [user, router, fetchUser]);

  if (!mounted || !user) {
    return <div className="flex items-center justify-center min-h-screen">Loading...</div>;
  }

  return (
    <div className="flex h-screen flex-col">
      <Header onMenuToggle={() => setSidebarOpen((open) => !open)} />
      <div className="flex flex-1 overflow-hidden">
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <main className="flex-1 overflow-auto bg-gray-50">
          <div className="max-w-7xl mx-auto">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
