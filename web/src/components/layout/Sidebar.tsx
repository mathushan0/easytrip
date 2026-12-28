'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import clsx from 'clsx';
import { useUserStore } from '@/stores/userStore';

/**
 * Sidebar Component
 * Desktop: always visible left sidebar.
 * Tablet/Mobile: hidden by default; Header hamburger opens it as an overlay.
 */

export interface SidebarProps {
  isOpen?: boolean;
  onClose?: () => void;
}

const NAV_ITEMS = [
  { label: 'Home', path: '/home', icon: '🏠' },
  { label: 'Trips', path: '/trips', icon: '✈️' },
  { label: 'Create Trip', path: '/create-trip', icon: '➕' },
  { label: 'Settings', path: '/settings', icon: '⚙️' },
  { label: 'Social', path: '/social', icon: '👥' },
  { label: 'AI Assistant', path: '/ai-assistant', icon: '🤖' },
];

const Sidebar: React.FC<SidebarProps> = ({ isOpen = false, onClose }) => {
  const pathname = usePathname();
  const router = useRouter();
  const { user, clearAuth, logout } = useUserStore();

  const handleLogout = async () => {
    await logout();
    clearAuth();
    onClose?.();
    router.push('/auth/signin');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full p-6">
      {/* Logo */}
      <div className="mb-8">
        <Link href="/home" onClick={onClose} className="block">
          <div className="text-xl font-bold text-blue-500">✈️ EasyTrip</div>
          <div className="text-xs text-gray-500 capitalize mt-1">{user?.tier || 'explorer'}</div>
        </Link>
      </div>

      {/* Navigation */}
      <nav className="flex-1 flex flex-col gap-2">
        {NAV_ITEMS.map((item) => {
          const active = pathname === item.path ||
            (item.path !== '/' && pathname?.startsWith(item.path));
          return (
            <Link
              key={item.path}
              href={item.path}
              onClick={onClose}
              className={clsx(
                'w-full text-left px-4 py-3 rounded-md transition-colors block',
                active
                  ? 'bg-blue-100 text-blue-700 font-semibold'
                  : 'text-gray-700 hover:bg-gray-100'
              )}
            >
              <span className="mr-3">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Logout */}
      <button
        onClick={handleLogout}
        className="w-full px-4 py-3 rounded-md bg-red-100 text-red-700 font-semibold hover:bg-red-200 transition-colors"
      >
        🚪 Logout
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar - always visible */}
      <aside className="hidden lg:block w-[200px] shrink-0 bg-white border-r border-gray-200 overflow-y-auto">
        {sidebarContent}
      </aside>

      {/* Mobile/tablet overlay sidebar */}
      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black bg-opacity-50 lg:hidden"
            onClick={onClose}
          />
          <aside className="fixed left-0 top-0 h-screen z-40 lg:hidden w-64 bg-white border-r border-gray-200 overflow-y-auto">
            {sidebarContent}
          </aside>
        </>
      )}
    </>
  );
};

export default Sidebar;
