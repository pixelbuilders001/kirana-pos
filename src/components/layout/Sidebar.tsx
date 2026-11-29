"use client";

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  ShoppingCart,
  Package,
  Boxes,
  Truck,
  Users,
  Receipt,
  ReceiptIndianRupee,
  Settings,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n/context';

export function Sidebar() {
  const pathname = usePathname();
  const { t } = useLanguage();

  const links = [
    { href: '/', label: t.navDashboard, icon: LayoutDashboard },
    { href: '/billing', label: t.navBilling, icon: ShoppingCart, badge: 'POS' },
    { href: '/products', label: t.navProducts, icon: Package },
    { href: '/inventory', label: t.navStock, icon: Boxes },
    { href: '/purchases', label: t.navPurchases, icon: Truck },
    { href: '/customers', label: t.navCustomers, icon: Users },
    { href: '/expenses', label: t.navExpenses, icon: ReceiptIndianRupee },
    { href: '/sales', label: t.navSalesHistory, icon: Receipt },
    { href: '/settings', label: t.navSettings, icon: Settings },
  ];

  return (
    <aside className="hidden lg:flex lg:flex-col w-64 border-r border-slate-200 bg-white min-h-[calc(100vh-65px)] p-4 shrink-0">
      <div className="space-y-1">
        {links.map((link) => {
          const isActive = pathname === link.href;
          const Icon = link.icon;

          return (
            <Link
              key={link.href}
              href={link.href}
              className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                isActive
                  ? 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30 font-semibold'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-3">
                <Icon className={`w-5 h-5 ${isActive ? 'text-white' : 'text-slate-500'}`} />
                <span>{link.label}</span>
              </div>
              {link.badge && (
                <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  isActive ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
                }`}>
                  {link.badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>

      <div className="mt-auto pt-4 border-t border-slate-100">
        <div className="bg-emerald-50 rounded-xl p-3 border border-emerald-100">
          <p className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
            Offline IndexedDB Active
          </p>
          <p className="text-[11px] text-emerald-700 mt-1">
            All bills, stock changes & ledgers are committed locally with zero latency.
          </p>
        </div>
      </div>
    </aside>
  );
}
