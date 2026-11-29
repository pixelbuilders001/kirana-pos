"use client";

import React, { useState, useMemo } from 'react';
import {
  Receipt,
  Search,
  Calendar,
  Printer,
  Share2,
  RotateCcw,
  CheckCircle,
  X,
  Eye,
  ArrowRight,
  RotateCw,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n/context';
import { formatCurrency, formatDateTime } from '@/lib/formatters';
import { db } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { Sale, SaleItem } from '@/types';
import { ReceiptModal } from '@/components/billing/ReceiptModal';

export default function SalesHistoryPage() {
  const { t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [selectedSaleForView, setSelectedSaleForView] = useState<Sale | null>(null);

  // Return Modal State
  const [returnModalSale, setReturnModalSale] = useState<Sale | null>(null);
  const [returnItemIndices, setReturnItemIndices] = useState<number[]>([]);
  const [returnReason, setReturnReason] = useState('Customer returned item');
  const [restockGoods, setRestockGoods] = useState(true);
  const [refundMethod, setRefundMethod] = useState<'cash' | 'upi' | 'credit_note'>('cash');

  const sales = useLiveQuery(() => db.sales.reverse().toArray()) || [];
  const returns = useLiveQuery(() => db.returns.reverse().toArray()) || [];

  const filteredSales = useMemo(() => {
    return sales.filter((s) => {
      const matchPayment = paymentFilter === 'all' || s.payment_method === paymentFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        s.invoice_number.toLowerCase().includes(q) ||
        (s.customer_name && s.customer_name.toLowerCase().includes(q)) ||
        (s.customer_phone && s.customer_phone.includes(q));
      return matchPayment && matchSearch;
    });
  }, [sales, paymentFilter, searchQuery]);

  const handleOpenReturnModal = (sale: Sale) => {
    setReturnModalSale(sale);
    setReturnItemIndices(sale.items.map((_, idx) => idx)); // default all
    setReturnReason('Customer returned item');
    setRestockGoods(true);
    setRefundMethod('cash');
  };

  const handleToggleReturnItem = (idx: number) => {
    if (returnItemIndices.includes(idx)) {
      setReturnItemIndices(returnItemIndices.filter((i) => i !== idx));
    } else {
      setReturnItemIndices([...returnItemIndices, idx]);
    }
  };

  const handleProcessReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnModalSale) return;
    if (returnItemIndices.length === 0) {
      alert("Please select at least one item to return");
      return;
    }

    const itemsToReturn = returnItemIndices.map((idx) => returnModalSale.items[idx]);
    const totalRefund = itemsToReturn.reduce((acc, it) => acc + it.line_total, 0);
    const now = new Date().toISOString();

    await db.transaction('rw', [db.sales, db.inventory, db.stock_movements, db.returns], async () => {
      // 1. Insert return record
      await db.returns.add({
        sale_id: returnModalSale.id!,
        invoice_number: returnModalSale.invoice_number,
        refund_amount: totalRefund,
        refund_method: refundMethod,
        reason: returnReason,
        items: itemsToReturn.map((it) => ({
          sale_item_id: it.id || 0,
          product_id: it.product_id,
          product_name: it.product_name_snapshot,
          quantity_returned: it.quantity,
          refund_amount: it.line_total,
          cost_reversed: it.line_cost,
          restock: restockGoods,
          reason: returnReason,
        })),
        created_at: now,
      });

      // 2. Restock only goods confirmed as saleable
      if (restockGoods) {
        for (const it of itemsToReturn) {
          const inv = await db.inventory.where('product_id').equals(it.product_id).first();
          if (inv) {
            const newQty = inv.quantity + it.quantity;
            await db.inventory.update(inv.id!, {
              quantity: newQty,
              updated_at: now,
            });

            await db.stock_movements.add({
              product_id: it.product_id,
              movement_type: 'return_restock',
              quantity_change: it.quantity,
              balance_after: newQty,
              reference_type: 'return',
              reference_id: returnModalSale.id,
              reason: `Restocked from return of Invoice ${returnModalSale.invoice_number}`,
              created_at: now,
            });
          }
        }
      }

      // 3. Update original sale status
      const isFull = returnItemIndices.length === returnModalSale.items.length;
      await db.sales.update(returnModalSale.id!, {
        sale_status: isFull ? 'returned' : 'partially_returned',
      });
    });

    setReturnModalSale(null);
    alert(`Return processed! ${formatCurrency(totalRefund)} recorded as refund.`);
  };

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">{t.navSalesHistory}</h2>
          <p className="text-xs text-slate-500">View past bills, reprint receipts, and process customer returns</p>
        </div>
      </div>

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by Bill #, customer name or phone..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
          />
        </div>

        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
        >
          <option value="all">All Payment Methods</option>
          <option value="cash">Cash Only</option>
          <option value="upi">UPI QR Only</option>
          <option value="card">Card Only</option>
          <option value="credit">Udhaar (Credit) Only</option>
        </select>
      </div>

      {/* Sales Invoices Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-500">
          <span>Completed Bills ({filteredSales.length})</span>
        </div>

        <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
          {filteredSales.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs">No sales bills found.</div>
          ) : (
            filteredSales.map((sale) => (
              <div
                key={sale.id}
                className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-slate-900 text-sm">{sale.invoice_number}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                      sale.sale_status === 'completed'
                        ? 'bg-emerald-50 text-emerald-700'
                        : sale.sale_status === 'partially_returned'
                        ? 'bg-amber-50 text-amber-700'
                        : 'bg-red-50 text-red-700'
                    }`}>
                      {sale.sale_status.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 uppercase">
                      {sale.payment_method}
                    </span>
                  </div>

                  <p className="text-slate-500">
                    {formatDateTime(sale.created_at)}
                    {sale.customer_name ? ` • Customer: ${sale.customer_name}` : ''}
                  </p>

                  <p className="text-[11px] text-slate-400">
                    {sale.items.length} items: {sale.items.map((it) => `${it.product_name_snapshot} (${it.quantity})`).join(', ')}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-slate-100">
                  <div className="text-left sm:text-right">
                    <p className="text-base font-black text-slate-900">{formatCurrency(sale.total_amount)}</p>
                    <p className="text-[10px] text-emerald-700 font-semibold">
                      Profit: {formatCurrency(sale.gross_profit)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setSelectedSaleForView(sale)}
                      className="p-2 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors"
                      title="View & Reprint Receipt"
                    >
                      <Printer className="w-4 h-4" />
                    </button>

                    {sale.sale_status === 'completed' && (
                      <button
                        onClick={() => handleOpenReturnModal(sale)}
                        className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1 transition-colors"
                        title="Initiate Customer Return"
                      >
                        <RotateCcw className="w-3.5 h-3.5 text-amber-600" />
                        <span className="hidden sm:inline">Return</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Return Modal */}
      {returnModalSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden my-6">
            <div className="bg-amber-600 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base">Customer Return / Exchange</h3>
                <p className="text-xs text-amber-100">Invoice: {returnModalSale.invoice_number}</p>
              </div>
              <button onClick={() => setReturnModalSale(null)} className="p-1 rounded-lg text-amber-100 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleProcessReturn} className="p-5 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1.5">Select Items to Return:</label>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {returnModalSale.items.map((it, idx) => {
                    const isChecked = returnItemIndices.includes(idx);
                    return (
                      <div
                        key={idx}
                        onClick={() => handleToggleReturnItem(idx)}
                        className={`p-2.5 rounded-xl border cursor-pointer flex items-center justify-between transition-all ${
                          isChecked ? 'bg-amber-50 border-amber-300' : 'bg-slate-50 border-slate-200 opacity-60'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => {}}
                            className="rounded text-amber-600 focus:ring-0"
                          />
                          <span className="font-bold text-slate-900">{it.product_name_snapshot}</span>
                          <span className="text-slate-500">({it.quantity} {it.unit})</span>
                        </div>
                        <span className="font-black text-amber-800">{formatCurrency(it.line_total)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Reason for Return</label>
                <input
                  type="text"
                  required
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl focus:outline-none"
                />
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={restockGoods}
                    onChange={(e) => setRestockGoods(e.target.checked)}
                    className="rounded text-emerald-600 focus:ring-0"
                  />
                  <span>Restock confirmed saleable items back into inventory</span>
                </label>
                <p className="text-[11px] text-slate-500 ml-5 mt-0.5">
                  Uncheck if goods are damaged, open or unsellable.
                </p>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Refund Method</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['cash', 'upi', 'credit_note'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setRefundMethod(m)}
                      className={`py-2 text-xs font-bold rounded-lg uppercase border transition-all ${
                        refundMethod === m ? 'bg-amber-600 text-white border-amber-600' : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {m.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setReturnModalSale(null)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl shadow-md transition-all"
                >
                  Confirm Return
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reprint Receipt Modal */}
      {selectedSaleForView && (
        <ReceiptModal
          isOpen={true}
          sale={selectedSaleForView}
          onClose={() => setSelectedSaleForView(null)}
          onNewBill={() => setSelectedSaleForView(null)}
        />
      )}
    </div>
  );
}
