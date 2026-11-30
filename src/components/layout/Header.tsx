"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Store, Languages, Wifi, WifiOff, ScanBarcode, Menu } from 'lucide-react';
import { useLanguage } from '@/lib/i18n/context';
import { useMobileNav } from './NavContext';
import { db } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';

export function Header() {
  const pathname = usePathname();
  const { language, setLanguage, t } = useLanguage();
  const { openMobileDrawer } = useMobileNav();
  const [isOnline, setIsOnline] = useState(true);

  const settings = useLiveQuery(async () => {
    return await db.settings.toCollection().first();
  });

  useEffect(() => {
    setIsOnline(navigator.onLine);
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const toggleLanguage = () => {
    setLanguage(language === 'en' ? 'hi' : 'en');
  };

  // On the POS billing screen, hide the general navigation header to maximize screen space for camera and cart
  if (pathname === '/billing') {
    return null;
  }

  const getPageTitle = () => {
    switch (pathname) {
      case '/':
        return t.navDashboard;
      case '/customers':
        return t.navCustomers;
      case '/products':
        return t.navProducts;
      case '/inventory':
        return t.navStock;
      case '/purchases':
        return t.navPurchases;
      case '/expenses':
        return t.navExpenses;
      case '/sales':
        return t.navSalesHistory;
      case '/settings':
        return t.navSettings;
      default:
        return '';
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-3 sm:px-4 py-2.5 sm:py-3">
      <div className="max-w-7xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2">
          {/* Mobile Hamburger Drawer Trigger */}
          <button
            type="button"
            onClick={openMobileDrawer}
            className="lg:hidden p-2 text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-xl transition-all active:scale-95 flex items-center justify-center border border-slate-200/80 bg-white shadow-2xs"
            aria-label="Open mobile navigation menu"
            title="Open navigation menu (खोलें मेनू)"
          >
            <Menu className="w-5 h-5 text-slate-700" />
          </button>

          {/* Mobile Current Screen Title (Compact, leaves plenty of space) */}
          <span className="lg:hidden text-sm font-bold text-slate-800 truncate max-w-[130px] xs:max-w-[170px]">
            {getPageTitle()}
          </span>

          {/* Desktop-only Store Logo & Name (Hidden on Mobile) */}
          <Link href="/" className="hidden lg:flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white shadow-md shadow-emerald-500/20">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900 leading-tight">
                {settings?.store_name || t.appName}
              </h1>
              <p className="text-xs text-slate-500 font-medium">
                {settings?.city ? `${settings.city} • ` : ''}{t.appSubtitle}
              </p>
            </div>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          {/* Quick billing shortcut */}
          <Link
            href="/billing"
            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg text-xs font-semibold border border-emerald-200 transition-colors"
          >
            <ScanBarcode className="w-4 h-4" />
            <span className="hidden sm:inline">{t.navBilling}</span>
          </Link>

          {/* Online/Offline indicator */}
          <div
            title={isOnline ? "Online" : "Offline (IndexedDB active)"}
            className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium ${
              isOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
            }`}
          >
            {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">{isOnline ? 'Online' : 'Offline Mode'}</span>
          </div>

          {/* Hindi/English switch button */}
          <button
            onClick={toggleLanguage}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            title="Toggle English / Hindi"
          >
            <Languages className="w-3.5 h-3.5 text-emerald-600" />
            <span>{language === 'en' ? 'हिंदी' : 'English'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
