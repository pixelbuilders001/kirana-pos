"use client";

import React, { useState, useMemo } from 'react';
import Link from 'next/link';
import {
  TrendingUp,
  Receipt,
  Package,
  AlertTriangle,
  ScanBarcode,
  PlusCircle,
  Truck,
  ReceiptIndianRupee,
  Calendar,
  ArrowUpRight,
  CreditCard,
  Banknote,
  QrCode,
  BookOpen,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n/context';
import { formatCurrency, formatNumber, formatDate } from '@/lib/formatters';
import { calculateGrossMarginPercentage } from '@/lib/costing';
import { db } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';

type DateFilter = 'today' | 'yesterday' | '7days' | '30days' | 'all';

export default function DashboardPage() {
  const { t } = useLanguage();
  const [dateFilter, setDateFilter] = useState<DateFilter>('today');

  const sales = useLiveQuery(() => db.sales.toArray()) || [];
  const expenses = useLiveQuery(() => db.expenses.toArray()) || [];
  const inventory = useLiveQuery(() => db.inventory.toArray()) || [];
  const products = useLiveQuery(() => db.products.toArray()) || [];

  // Filter sales and expenses by selected date range
  const filteredData = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const filterFn = (createdStr: string) => {
      const itemDate = new Date(createdStr);
      const itemDateStr = createdStr.split('T')[0];

      if (dateFilter === 'today') return itemDateStr === todayStr;
      if (dateFilter === 'yesterday') return itemDateStr === yesterdayStr;
      if (dateFilter === '7days') return itemDate >= sevenDaysAgo;
      if (dateFilter === '30days') return itemDate >= thirtyDaysAgo;
      return true;
    };

    const periodSales = sales.filter((s) => s.sale_status !== 'cancelled' && filterFn(s.created_at));
    const periodExpenses = expenses.filter((e) => filterFn(e.date || e.created_at));

    const totalSales = periodSales.reduce((acc, s) => acc + s.total_amount, 0);
    const totalCogs = periodSales.reduce((acc, s) => acc + s.cost_of_goods_sold, 0);
    const grossProfit = totalSales - totalCogs;
    const totalExpenses = periodExpenses.reduce((acc, e) => acc + e.amount, 0);
    const netOperatingProfit = grossProfit - totalExpenses;
    const grossMargin = calculateGrossMarginPercentage(grossProfit, totalSales);

    const totalBills = periodSales.length;
    const totalItemsSold = periodSales.reduce((acc, s) => {
      return acc + s.items.reduce((sum, item) => sum + item.quantity, 0);
    }, 0);

    // Payment split
    const paymentBreakdown = {
      cash: periodSales.filter((s) => s.payment_method === 'cash').reduce((acc, s) => acc + s.total_amount, 0),
      upi: periodSales.filter((s) => s.payment_method === 'upi').reduce((acc, s) => acc + s.total_amount, 0),
      card: periodSales.filter((s) => s.payment_method === 'card').reduce((acc, s) => acc + s.total_amount, 0),
      credit: periodSales.filter((s) => s.payment_method === 'credit').reduce((acc, s) => acc + s.total_amount, 0),
    };

    // Top selling items
    const productSalesMap = new Map<string, { name: string; qty: number; revenue: number }>();
    for (const s of periodSales) {
      for (const item of s.items) {
        const key = item.product_name_snapshot;
        const current = productSalesMap.get(key) || { name: key, qty: 0, revenue: 0 };
        current.qty += item.quantity;
        current.revenue += item.line_total;
        productSalesMap.set(key, current);
      }
    }
    const topSelling = Array.from(productSalesMap.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    return {
      totalSales,
      grossProfit,
      totalExpenses,
      netOperatingProfit,
      grossMargin,
      totalBills,
      totalItemsSold,
      paymentBreakdown,
      topSelling,
      periodSales,
    };
  }, [sales, expenses, dateFilter]);

  // Low stock products
  const lowStockItems = useMemo(() => {
    const prodMap = new Map(products.map((p) => [p.id, p]));
    return inventory
      .map((inv) => {
        const prod = prodMap.get(inv.product_id);
        const threshold = prod?.min_stock || 10;
        return {
          product: prod,
          quantity: inv.quantity,
          threshold,
        };
      })
      .filter((item) => item.product && item.quantity <= item.threshold)
      .slice(0, 5);
  }, [inventory, products]);

  return (
    <div className="space-y-5">
      {/* Date Filter & Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">{t.navDashboard}</h2>
          <p className="text-xs text-slate-500">Business performance and financial health</p>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-sm text-xs font-semibold overflow-x-auto">
          <Calendar className="w-3.5 h-3.5 text-slate-400 ml-2 mr-1 shrink-0" />
          <button
            onClick={() => setDateFilter('today')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              dateFilter === 'today' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Today
          </button>
          <button
            onClick={() => setDateFilter('yesterday')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              dateFilter === 'yesterday' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Yesterday
          </button>
          <button
            onClick={() => setDateFilter('7days')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              dateFilter === '7days' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            7 Days
          </button>
          <button
            onClick={() => setDateFilter('30days')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              dateFilter === '30days' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            30 Days
          </button>
          <button
            onClick={() => setDateFilter('all')}
            className={`px-3 py-1.5 rounded-lg transition-all ${
              dateFilter === 'all' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            All
          </button>
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        {/* Sales Card */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm hover:shadow transition-shadow">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">{t.todaySales}</span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-900">
            {formatCurrency(filteredData.totalSales)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {filteredData.totalBills} bills • {filteredData.totalItemsSold} items
          </p>
        </div>

        {/* Gross Profit Card */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm hover:shadow transition-shadow">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">{t.grossProfit}</span>
            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
              {filteredData.grossMargin}% Margin
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-black text-emerald-700">
            {formatCurrency(filteredData.grossProfit)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Net Sales minus COGS
          </p>
        </div>

        {/* Expenses Card */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm hover:shadow transition-shadow">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">{t.operatingExpenses}</span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <ReceiptIndianRupee className="w-4 h-4" />
            </div>
          </div>
          <p className="text-xl sm:text-2xl font-black text-amber-700">
            {formatCurrency(filteredData.totalExpenses)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Rent, utilities & shop overheads
          </p>
        </div>

        {/* Net Operating Profit Card */}
        <div className="bg-gradient-to-br from-emerald-600 to-teal-700 p-4 rounded-2xl text-white shadow-md shadow-emerald-700/20">
          <div className="flex items-center justify-between text-emerald-100 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">{t.netProfit}</span>
            <ArrowUpRight className="w-4 h-4" />
          </div>
          <p className="text-xl sm:text-2xl font-black">
            {formatCurrency(filteredData.netOperatingProfit)}
          </p>
          <p className="text-[11px] text-emerald-100 mt-1">
            Gross Profit minus Expenses
          </p>
        </div>
      </div>

      {/* Quick Actions Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
          {t.quickActions}
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Link
            href="/billing"
            className="flex items-center gap-2 p-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 active:scale-95 transition-all"
          >
            <ScanBarcode className="w-5 h-5 shrink-0" />
            <div className="text-left">
              <span className="block">{t.navBilling}</span>
              <span className="text-[10px] text-emerald-100 font-normal">Scan & Bill</span>
            </div>
          </Link>

          <Link
            href="/products"
            className="flex items-center gap-2 p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-all"
          >
            <PlusCircle className="w-5 h-5 text-emerald-600 shrink-0" />
            <div className="text-left">
              <span className="block">{t.addProduct}</span>
              <span className="text-[10px] text-slate-500 font-normal">Catalogue</span>
            </div>
          </Link>

          <Link
            href="/purchases"
            className="flex items-center gap-2 p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-all"
          >
            <Truck className="w-5 h-5 text-blue-600 shrink-0" />
            <div className="text-left">
              <span className="block">Record Purchase</span>
              <span className="text-[10px] text-slate-500 font-normal">Stock In</span>
            </div>
          </Link>

          <Link
            href="/expenses"
            className="flex items-center gap-2 p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 rounded-xl text-xs font-bold transition-all"
          >
            <ReceiptIndianRupee className="w-5 h-5 text-amber-600 shrink-0" />
            <div className="text-left">
              <span className="block">Add Expense</span>
              <span className="text-[10px] text-slate-500 font-normal">Daily Shop Cost</span>
            </div>
          </Link>
        </div>
      </div>

      {/* Middle Row: Payment Breakdown & Top Selling Items */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Payment Split */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
            {t.paymentSplit}
          </h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <Banknote className="w-4 h-4 text-emerald-600" />
                <span>Cash</span>
              </div>
              <p className="text-base font-bold text-slate-900">
                {formatCurrency(filteredData.paymentBreakdown.cash)}
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <QrCode className="w-4 h-4 text-blue-600" />
                <span>UPI QR</span>
              </div>
              <p className="text-base font-bold text-slate-900">
                {formatCurrency(filteredData.paymentBreakdown.upi)}
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <CreditCard className="w-4 h-4 text-purple-600" />
                <span>Card</span>
              </div>
              <p className="text-base font-bold text-slate-900">
                {formatCurrency(filteredData.paymentBreakdown.card)}
              </p>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1">
                <BookOpen className="w-4 h-4 text-amber-600" />
                <span>Udhaar (Credit)</span>
              </div>
              <p className="text-base font-bold text-amber-700">
                {formatCurrency(filteredData.paymentBreakdown.credit)}
              </p>
            </div>
          </div>
        </div>

        {/* Top Selling Products */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3">
            {t.topSelling}
          </h3>
          {filteredData.topSelling.length === 0 ? (
            <p className="text-xs text-slate-400 py-6 text-center">No sales recorded for this period</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredData.topSelling.map((item, idx) => (
                <div key={idx} className="py-2 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-600 font-bold flex items-center justify-center text-[10px]">
                      {idx + 1}
                    </span>
                    <span className="font-semibold text-slate-800">{item.name}</span>
                  </div>
                  <div className="text-right">
                    <span className="font-bold text-slate-900">{formatCurrency(item.revenue)}</span>
                    <span className="text-[10px] text-slate-400 block">({item.qty} sold)</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Low Stock Alerts */}
      {lowStockItems.length > 0 && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <h3 className="text-xs font-bold text-amber-900 uppercase tracking-wider">
                {t.lowStockAlerts} ({lowStockItems.length})
              </h3>
            </div>
            <Link href="/inventory" className="text-xs font-bold text-amber-800 hover:underline">
              {t.viewAll} →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
            {lowStockItems.map((item, idx) => (
              <div key={idx} className="bg-white p-3 rounded-xl border border-amber-200/80 flex items-center justify-between">
                <div>
                  <p className="text-xs font-bold text-slate-800 truncate max-w-[160px]">{item.product?.name}</p>
                  <p className="text-[10px] text-slate-500">Min alert: {item.threshold} {item.product?.unit}</p>
                </div>
                <span className="text-xs font-black text-amber-600 bg-amber-50 px-2 py-1 rounded-lg">
                  {item.quantity} {item.product?.unit}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
