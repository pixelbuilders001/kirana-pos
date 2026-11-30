"use client";

import React, { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  X,
  Store,
  LayoutDashboard,
  ShoppingCart,
  Users,
  Package,
  Boxes,
  Truck,
  ReceiptIndianRupee,
  Receipt,
  Settings,
  Languages,
  Wifi,
  ChevronRight,
  Database,
} from 'lucide-react';
import { useMobileNav } from './NavContext';
import { useLanguage } from '@/lib/i18n/context';
import { db } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';

export function MobileNavDrawer() {
  const { isMobileDrawerOpen, closeMobileDrawer } = useMobileNav();
  const pathname = usePathname();
  const { language, setLanguage, t } = useLanguage();

  const settings = useLiveQuery(async () => {
    return await db.settings.toCollection().first();
  });

  // Handle ESC key press to close drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isMobileDrawerOpen) {
        closeMobileDrawer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMobileDrawerOpen, closeMobileDrawer]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (isMobileDrawerOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobileDrawerOpen]);

  // Keep drawer mounted to allow smooth slide-out and fade-out transitions

  const navMenuItems = [
    {
      href: '/',
      label: t.navDashboard,
      hindiLabel: 'डैशबोर्ड',
      subtitle: 'Overview & daily revenue',
      icon: LayoutDashboard,
      color: 'bg-blue-50 text-blue-600',
    },
    {
      href: '/billing',
      label: t.navBilling,
      hindiLabel: 'बिलिंग काउंटर',
      subtitle: 'Barcode scanner & fast checkout',
      icon: ShoppingCart,
      color: 'bg-emerald-50 text-emerald-600',
      badge: 'POS',
      badgeColor: 'bg-emerald-100 text-emerald-800',
    },
    {
      href: '/customers',
      label: t.navCustomers,
      hindiLabel: 'उधार खाता (Khata)',
      subtitle: 'Customer ledger & collections',
      icon: Users,
      color: 'bg-amber-50 text-amber-600',
      badge: 'खाता',
      badgeColor: 'bg-amber-100 text-amber-800 font-bold',
      highlightBorder: true,
    },
    {
      href: '/products',
      label: t.navProducts,
      hindiLabel: 'उत्पाद (सामान)',
      subtitle: 'Catalog, MRP & loose prices',
      icon: Package,
      color: 'bg-purple-50 text-purple-600',
    },
    {
      href: '/inventory',
      label: t.navStock,
      hindiLabel: 'स्टॉक व इन्वेंट्री',
      subtitle: 'Low stock alerts & adjustments',
      icon: Boxes,
      color: 'bg-cyan-50 text-cyan-600',
    },
    {
      href: '/purchases',
      label: t.navPurchases,
      hindiLabel: 'खरीद (आवक)',
      subtitle: 'Supplier bills & inwards',
      icon: Truck,
      color: 'bg-indigo-50 text-indigo-600',
    },
    {
      href: '/expenses',
      label: t.navExpenses,
      hindiLabel: 'दुकान खर्चे',
      subtitle: 'Daily bills, rent, tea & snacks',
      icon: ReceiptIndianRupee,
      color: 'bg-rose-50 text-rose-600',
    },
    {
      href: '/sales',
      label: t.navSalesHistory,
      hindiLabel: 'बिक्री व वापसी',
      subtitle: 'Receipts & customer returns',
      icon: Receipt,
      color: 'bg-teal-50 text-teal-600',
    },
    {
      href: '/settings',
      label: t.navSettings,
      hindiLabel: 'दुकान सेटिंग्स',
      subtitle: 'Cloud sync, print & store profile',
      icon: Settings,
      color: 'bg-slate-100 text-slate-600',
    },
  ];

  const toggleLanguage = () => {
    setLanguage(language === 'en' ? 'hi' : 'en');
  };

  return (
    <div
      className={`fixed inset-0 z-50 lg:hidden ${
        isMobileDrawerOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
      }`}
      style={{
        transition: isMobileDrawerOpen
          ? 'visibility 0s ease'
          : 'visibility 0s ease 320ms',
      }}
      aria-hidden={!isMobileDrawerOpen}
    >
      {/* Backdrop with smooth fade */}
      <div
        onClick={closeMobileDrawer}
        className={`fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity duration-300 ease-out ${
          isMobileDrawerOpen ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      />

      {/* Slide-over Drawer Menu with smooth slide-in and slide-out */}
      <div
        className={`fixed inset-y-0 left-0 w-[84vw] max-w-sm bg-white shadow-2xl flex flex-col z-10 transition-transform duration-300 ease-out transform ${
          isMobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
        } overflow-hidden`}
        style={{
          transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        
        {/* Drawer Header */}
        <div className="p-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between shrink-0 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white ring-2 ring-white/30">
              <Store className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="font-extrabold text-base tracking-tight leading-tight">
                {settings?.store_name || t.appName}
              </h2>
              <p className="text-[11px] text-emerald-100 font-medium">
                {settings?.city ? `${settings.city} • ` : ''}
                {language === 'hi' ? 'किराना प्रबंधन प्रणाली' : 'Kirana Management POS'}
              </p>
            </div>
          </div>
          <button
            onClick={closeMobileDrawer}
            className="p-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white active:scale-95 transition-all"
            aria-label="Close menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Menu List */}
        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider px-2 py-1">
            {language === 'hi' ? 'दुकान मेनू (All Menus)' : 'Store Modules'}
          </p>

          {navMenuItems.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeMobileDrawer}
                className={`flex items-center justify-between p-2.5 rounded-2xl transition-all ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20 font-bold'
                    : item.highlightBorder
                    ? 'bg-amber-50/70 border border-amber-200/80 text-slate-800 hover:bg-amber-100/70'
                    : 'text-slate-700 hover:bg-slate-100 active:scale-[0.98]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      isActive ? 'bg-white/20 text-white' : item.color
                    }`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <p className={`text-sm tracking-tight truncate ${isActive ? 'font-bold' : 'font-semibold'}`}>
                        {item.label}
                      </p>
                      {item.badge && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full ${
                            isActive
                              ? 'bg-white/25 text-white'
                              : item.badgeColor || 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-[11px] truncate ${
                        isActive ? 'text-emerald-100 font-normal' : 'text-slate-400 font-medium'
                      }`}
                    >
                      {language === 'hi' ? item.subtitle : item.hindiLabel}
                    </p>
                  </div>
                </div>

                <ChevronRight
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-white' : 'text-slate-300'
                  }`}
                />
              </Link>
            );
          })}
        </div>

        {/* Drawer Bottom Quick Utilities */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 shrink-0 space-y-2">
          {/* Language Switcher */}
          <button
            type="button"
            onClick={toggleLanguage}
            className="w-full flex items-center justify-between p-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors shadow-2xs"
          >
            <div className="flex items-center gap-2">
              <Languages className="w-4 h-4 text-emerald-600" />
              <span>Language / भाषा बदलें</span>
            </div>
            <span className="px-2 py-0.5 bg-emerald-50 text-emerald-700 rounded-md font-bold text-[11px] border border-emerald-200">
              {language === 'en' ? 'English (Switch to हिंदी)' : 'हिंदी (Switch to English)'}
            </span>
          </button>

          {/* Database & Offline Status */}
          <div className="flex items-center justify-between px-2.5 py-2 bg-emerald-50/70 border border-emerald-100 rounded-xl">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-emerald-900">
              <Database className="w-3.5 h-3.5 text-emerald-600" />
              <span>IndexedDB & Supabase Sync</span>
            </div>
            <span className="flex items-center gap-1 text-[10px] text-emerald-700 font-bold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Active
            </span>
          </div>
        </div>

      </div>
    </div>
  );
}
