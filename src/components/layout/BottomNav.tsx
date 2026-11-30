"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, ShoppingCart, Boxes, BarChart3, Menu } from 'lucide-react';
import { useLanguage } from '@/lib/i18n/context';

export function BottomNav() {
  const pathname = usePathname();
  const { t } = useLanguage();

  const navItems = [
    { href: '/', label: t.navDashboard, icon: LayoutDashboard },
    { href: '/billing', label: t.navBilling, icon: ShoppingCart, highlight: true },
    { href: '/inventory', label: t.navStock, icon: Boxes },
    { href: '/sales', label: t.navSalesHistory, icon: BarChart3 },
    { href: '/settings', label: t.navMore, icon: Menu },
  ];

  // On the POS billing screen, hide the generic bottom nav so the POS checkout bar is docked and always visible
  if (pathname === '/billing') {
    return null;
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 lg:hidden shadow-lg">
      <div className="grid grid-cols-5 h-16 max-w-md mx-auto items-center px-1">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          const Icon = item.icon;

          if (item.highlight) {
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex flex-col items-center justify-center relative -top-3"
              >
                <div className={`w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-transform active:scale-95 ${
                  isActive
                    ? 'bg-emerald-600 text-white ring-4 ring-emerald-100'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                }`}>
                  <Icon className="w-7 h-7" />
                </div>
                <span className="text-[10px] font-semibold text-emerald-700 mt-0.5 tracking-tight">
                  {item.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1 transition-colors ${
                isActive ? 'text-emerald-700 font-semibold' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Icon className="w-5 h-5 mb-0.5" />
              <span className="text-[11px] leading-tight text-center">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
