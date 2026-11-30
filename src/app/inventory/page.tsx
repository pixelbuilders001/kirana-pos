"use client";

import React, { useState, useMemo } from 'react';
import {
  Boxes,
  AlertTriangle,
  History,
  Sliders,
  Search,
  CheckCircle,
  X,
  ArrowUp,
  ArrowDown,
  RotateCcw,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n/context';
import { formatCurrency, formatDateTime } from '@/lib/formatters';
import { db } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { Product, AdjustmentReason } from '@/types';
import { supabase } from '@/lib/supabase/client';

export default function InventoryPage() {
  const { t } = useLanguage();
  const [tab, setTab] = useState<'stock' | 'history'>('stock');
  const [searchQuery, setSearchQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');

  // Adjustment Modal
  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustProduct, setAdjustProduct] = useState<Product | null>(null);
  const [currentQty, setCurrentQty] = useState(0);
  const [newQty, setNewQty] = useState('');
  const [reason, setReason] = useState<AdjustmentReason>('physical_count_correction');
  const [notes, setNotes] = useState('');

  const products = useLiveQuery(() => db.products.toArray()) || [];
  const inventory = useLiveQuery(() => db.inventory.toArray()) || [];
  const stockMovements = useLiveQuery(() => db.stock_movements.reverse().toArray()) || [];

  const productMap = useMemo(() => new Map(products.map((p) => [p.id!, p])), [products]);
  const stockMap = useMemo(() => new Map(inventory.map((inv) => [inv.product_id, inv])), [inventory]);

  const stockList = useMemo(() => {
    return products
      .map((p) => {
        const inv = stockMap.get(p.id!);
        const quantity = inv ? inv.quantity : 0;
        const threshold = p.min_stock || 10;
        const status = quantity <= 0 ? 'out' : quantity <= threshold ? 'low' : 'ok';
        return {
          product: p,
          quantity,
          threshold,
          status,
          stockValuation: quantity * p.purchase_price,
        };
      })
      .filter((item) => {
        if (stockFilter === 'low' && item.status !== 'low') return false;
        if (stockFilter === 'out' && item.status !== 'out') return false;
        if (searchQuery) {
          const q = searchQuery.toLowerCase().trim();
          return item.product.name.toLowerCase().includes(q) || (item.product.sku && item.product.sku.toLowerCase().includes(q));
        }
        return true;
      });
  }, [products, stockMap, stockFilter, searchQuery]);

  const totalValuation = useMemo(() => {
    return stockList.reduce((acc, it) => acc + (it.quantity > 0 ? it.stockValuation : 0), 0);
  }, [stockList]);

  const handleOpenAdjust = (prod: Product, currentQuantity: number) => {
    setAdjustProduct(prod);
    setCurrentQty(currentQuantity);
    setNewQty(currentQuantity.toString());
    setReason('physical_count_correction');
    setNotes('');
    setIsAdjustModalOpen(true);
  };

  const handleConfirmAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustProduct) return;

    const parsedNew = parseInt(newQty, 10);
    if (isNaN(parsedNew)) return;

    const delta = parsedNew - currentQty;
    if (delta === 0) {
      setIsAdjustModalOpen(false);
      return;
    }

    const now = new Date().toISOString();
    const inv = stockMap.get(adjustProduct.id!);

    if (inv) {
      await db.inventory.update(inv.id!, {
        quantity: parsedNew,
        updated_at: now,
      });
    } else {
      await db.inventory.add({
        product_id: adjustProduct.id!,
        quantity: parsedNew,
        updated_at: now,
      });
    }

    await db.stock_movements.add({
      product_id: adjustProduct.id!,
      movement_type: 'adjustment',
      quantity_change: delta,
      balance_after: parsedNew,
      reference_type: 'adjustment',
      reason: `${reason.replace(/_/g, ' ')}${notes ? `: ${notes}` : ''}`,
      created_at: now,
    });

    // Sync inventory change and movement to Supabase
    Promise.resolve(
      supabase
        .from('inventory')
        .update({ quantity: parsedNew, updated_at: now })
        .eq('product_id', adjustProduct.id!)
    ).catch((e) => console.warn('Supabase inventory sync warning:', e));

    Promise.resolve(
      supabase.from('stock_movements').insert({
        product_id: adjustProduct.id!,
        movement_type: 'adjustment',
        quantity_change: delta,
        balance_after: parsedNew,
        reference_type: 'adjustment',
        reason: `${reason.replace(/_/g, ' ')}${notes ? `: ${notes}` : ''}`,
        created_at: now,
      })
    ).catch((e) => console.warn('Supabase stock movement sync warning:', e));

    setIsAdjustModalOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">{t.navStock}</h2>
          <p className="text-xs text-slate-500">Live store stock levels, valuation, and movements</p>
        </div>

        {/* View Tabs */}
        <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-sm text-xs font-semibold self-start sm:self-auto">
          <button
            onClick={() => setTab('stock')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              tab === 'stock' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Boxes className="w-3.5 h-3.5" />
            <span>Current Stock</span>
          </button>
          <button
            onClick={() => setTab('history')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
              tab === 'history' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Stock Movements Log</span>
          </button>
        </div>
      </div>

      {tab === 'stock' ? (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Stock Valuation</span>
              <p className="text-base sm:text-lg font-black text-emerald-700 mt-1">
                {formatCurrency(totalValuation)}
              </p>
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Total SKUs</span>
              <p className="text-base sm:text-lg font-black text-slate-900 mt-1">
                {products.length} Items
              </p>
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm">
              <span className="text-[11px] font-bold text-amber-700 uppercase tracking-wider block">Low Stock Alert</span>
              <p className="text-base sm:text-lg font-black text-amber-600 mt-1">
                {stockList.filter((s) => s.status === 'low' || s.status === 'out').length} SKUs
              </p>
            </div>
          </div>

          {/* Search & Filter Bar */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search stock by product name or SKU..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
              />
            </div>

            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-sm text-xs font-semibold">
              <button
                onClick={() => setStockFilter('all')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  stockFilter === 'all' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                All
              </button>
              <button
                onClick={() => setStockFilter('low')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  stockFilter === 'low' ? 'bg-amber-500 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Low Stock
              </button>
              <button
                onClick={() => setStockFilter('out')}
                className={`px-3 py-1.5 rounded-lg transition-all ${
                  stockFilter === 'out' ? 'bg-red-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                Out of Stock
              </button>
            </div>
          </div>

          {/* Stock Table */}
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
              {stockList.length === 0 ? (
                <div className="p-12 text-center text-slate-400 text-xs">
                  No stock records found matching filter.
                </div>
              ) : (
                stockList.map((item) => (
                  <div
                    key={item.product.id}
                    className="p-3.5 sm:p-4 hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-xs sm:text-sm font-bold text-slate-900">{item.product.name}</p>
                      <p className="text-xs text-slate-500">
                        {item.product.category} • Cost: {formatCurrency(item.product.purchase_price)} • Selling: {formatCurrency(item.product.selling_price)}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Stock Valuation: <strong className="text-slate-700">{formatCurrency(item.stockValuation)}</strong>
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <span
                          className={`text-xs font-black px-2.5 py-1 rounded-lg ${
                            item.status === 'out'
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : item.status === 'low'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          {item.quantity} {item.product.unit}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-1">Min: {item.threshold}</p>
                      </div>

                      <button
                        onClick={() => handleOpenAdjust(item.product, item.quantity)}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Adjust</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      ) : (
        /* Stock Movements Log Tab */
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="p-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500">
            Append-Only Non-Destructive Stock Movement History ({stockMovements.length} events)
          </div>

          <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {stockMovements.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">No stock movements recorded yet.</div>
            ) : (
              stockMovements.map((mov) => {
                const prod = productMap.get(mov.product_id);
                const isPositive = mov.quantity_change > 0;

                return (
                  <div key={mov.id} className="p-3.5 sm:p-4 flex items-center justify-between text-xs hover:bg-slate-50/70">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900">{prod?.name || `Product #${mov.product_id}`}</span>
                        <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                          mov.movement_type === 'sale'
                            ? 'bg-blue-50 text-blue-700'
                            : mov.movement_type === 'purchase'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {mov.movement_type}
                        </span>
                      </div>
                      <p className="text-slate-500">{mov.reason || 'Inventory update'}</p>
                      <p className="text-[10px] text-slate-400">{formatDateTime(mov.created_at)}</p>
                    </div>

                    <div className="text-right">
                      <span className={`text-sm font-black flex items-center justify-end gap-0.5 ${
                        isPositive ? 'text-emerald-700' : 'text-red-600'
                      }`}>
                        {isPositive ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />}
                        {isPositive ? `+${mov.quantity_change}` : mov.quantity_change}
                      </span>
                      <span className="text-[10px] text-slate-400 block">Balance: {mov.balance_after}</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {isAdjustModalOpen && adjustProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base">Adjust Product Stock</h3>
                <p className="text-xs text-slate-400">{adjustProduct.name}</p>
              </div>
              <button onClick={() => setIsAdjustModalOpen(false)} className="p-1 rounded-lg text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmAdjust} className="p-5 space-y-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                <span className="text-slate-500">Current Recorded Stock:</span>
                <span className="text-sm font-bold text-slate-900">{currentQty} {adjustProduct.unit}</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  New Physical Count ({adjustProduct.unit}) *
                </label>
                <input
                  type="number"
                  required
                  autoFocus
                  value={newQty}
                  onChange={(e) => setNewQty(e.target.value)}
                  className="w-full px-3 py-2 text-base font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Reason for Adjustment</label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value as AdjustmentReason)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white font-medium"
                >
                  <option value="physical_count_correction">Physical Count Correction / Audit</option>
                  <option value="damage">Damaged Goods</option>
                  <option value="expiry">Expired Stock</option>
                  <option value="loss">Loss / Theft / Leakage</option>
                  <option value="other">Other</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Audit Notes / Comments</label>
                <input
                  type="text"
                  placeholder="e.g. Month-end inventory verification"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAdjustModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md transition-all"
                >
                  Confirm Adjustment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
