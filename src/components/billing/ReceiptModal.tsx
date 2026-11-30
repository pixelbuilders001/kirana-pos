"use client";

import React, { useState } from 'react';
import {
  X,
  Printer,
  Share2,
  CheckCircle,
  PlusCircle,
  FileText,
} from 'lucide-react';
import { Sale, StoreSettings } from '@/types';
import { formatCurrency, formatDateTime, formatQuantity } from '@/lib/formatters';
import { db } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';

interface ReceiptModalProps {
  isOpen: boolean;
  sale: Sale | null;
  onClose: () => void;
  onNewBill: () => void;
}

export function ReceiptModal({
  isOpen,
  sale,
  onClose,
  onNewBill,
}: ReceiptModalProps) {
  const [printLayout, setPrintLayout] = useState<'58mm' | '80mm' | 'a4'>('58mm');
  const settings = useLiveQuery(() => db.settings.toCollection().first());

  if (!isOpen || !sale) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleWhatsAppShare = () => {
    const storeTitle = settings?.store_name || "Kirana Store";
    const billNo = sale.invoice_number;
    const total = formatCurrency(sale.total_amount);
    
    let itemsText = sale.items
      .map(
        (it) =>
          `• ${it.product_name_snapshot} (${formatQuantity(it.quantity, it.unit)}) = ${formatCurrency(it.line_total)}`
      )
      .join('\n');

    const message = `*${storeTitle}*\n🧾 *Bill No:* ${billNo}\n📅 *Date:* ${formatDateTime(
      sale.created_at
    )}\n--------------------------\n${itemsText}\n--------------------------\n*Total Amount: ${total}*\nPayment: ${sale.payment_method.toUpperCase()}\n\n${settings?.receipt_footer || 'Thank you! Visit again.'}`;

    const waPhone = sale.customer_phone && sale.customer_phone !== 'N/A'
      ? sale.customer_phone.replace(/[^0-9]/g, '')
      : '';
    
    const waUrl = waPhone
      ? `https://wa.me/91${waPhone.slice(-10)}?text=${encodeURIComponent(message)}`
      : `https://wa.me/?text=${encodeURIComponent(message)}`;

    window.open(waUrl, '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden my-4 flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-emerald-700 text-white px-5 py-3.5 flex items-center justify-between no-print">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-200" />
            <div>
              <h3 className="font-bold text-sm">Sale Completed Successfully</h3>
              <p className="text-xs text-emerald-100">{sale.invoice_number}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-emerald-100 hover:text-white hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Layout Switcher (No Print) */}
        <div className="p-2.5 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2 no-print">
          <span className="text-xs font-bold text-slate-500 uppercase ml-2">Print Layout:</span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPrintLayout('58mm')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                printLayout === '58mm' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-200'
              }`}
            >
              58mm Thermal
            </button>
            <button
              onClick={() => setPrintLayout('80mm')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                printLayout === '80mm' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-200'
              }`}
            >
              80mm Thermal
            </button>
            <button
              onClick={() => setPrintLayout('a4')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                printLayout === 'a4' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-200'
              }`}
            >
              A4 Invoice
            </button>
          </div>
        </div>

        {/* Receipt Paper Area */}
        <div className="flex-1 overflow-y-auto p-4 bg-slate-200 flex justify-center">
          <div
            className={`bg-white shadow-md p-4 print-area transition-all text-slate-900 ${
              printLayout === '58mm'
                ? 'w-[280px] text-xs font-mono thermal-58'
                : printLayout === '80mm'
                ? 'w-[360px] text-sm font-mono thermal-80'
                : 'w-full max-w-md text-sm'
            }`}
          >
            {/* Store details */}
            <div className="text-center pb-2 border-b border-dashed border-slate-300">
              <h2 className="font-black text-base uppercase tracking-tight">
                {settings?.store_name || "Kirana Store"}
              </h2>
              {settings?.tagline && (
                <p className="text-[11px] text-slate-500 italic">{settings.tagline}</p>
              )}
              <p className="text-[11px] text-slate-600 mt-1">{settings?.address}</p>
              <p className="text-[11px] text-slate-600">
                {settings?.city}, {settings?.state} - {settings?.pincode}
              </p>
              <p className="text-[11px] font-bold text-slate-700">Phone: {settings?.phone}</p>
              {settings?.is_gst_registered && settings?.gstin && (
                <p className="text-[11px] font-semibold text-slate-800">GSTIN: {settings.gstin}</p>
              )}
            </div>

            {/* Bill info */}
            <div className="py-2 text-[11px] border-b border-dashed border-slate-300 space-y-0.5">
              <div className="flex justify-between">
                <span>Bill No:</span>
                <span className="font-bold">{sale.invoice_number}</span>
              </div>
              <div className="flex justify-between">
                <span>Date:</span>
                <span>{formatDateTime(sale.created_at)}</span>
              </div>
              {sale.customer_name && (
                <div className="flex justify-between font-medium">
                  <span>Customer:</span>
                  <span>{sale.customer_name}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>Mode:</span>
                <span className="font-bold uppercase text-emerald-800">{sale.payment_method}</span>
              </div>
            </div>

            {/* Items table */}
            <div className="py-2 border-b border-dashed border-slate-300">
              <div className="flex justify-between font-bold text-[11px] border-b border-slate-300 pb-1 mb-1">
                <span className="w-1/2">Item</span>
                <span className="w-1/4 text-center">Qty</span>
                <span className="w-1/4 text-right">Amt</span>
              </div>
              <div className="space-y-1.5">
                {sale.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-[11px] leading-tight">
                    <div className="w-1/2 truncate pr-1">
                      <p className="font-semibold">{item.product_name_snapshot}</p>
                      <p className="text-[10px] text-slate-500">
                        @{formatCurrency(item.selling_price)}/{item.unit}
                      </p>
                    </div>
                    <div className="w-1/4 text-center font-medium">
                      {formatQuantity(item.quantity, item.unit)}
                    </div>
                    <div className="w-1/4 text-right font-bold">
                      {formatCurrency(item.line_total)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="py-2 border-b border-dashed border-slate-300 text-[11px] space-y-1">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal:</span>
                <span>{formatCurrency(sale.subtotal)}</span>
              </div>
              {sale.discount > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>Discount:</span>
                  <span>-{formatCurrency(sale.discount)}</span>
                </div>
              )}
              {sale.tax_amount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>GST Tax:</span>
                  <span>{formatCurrency(sale.tax_amount)}</span>
                </div>
              )}
              <div className="flex justify-between font-black text-sm pt-1 border-t border-slate-300 text-slate-900">
                <span>GRAND TOTAL:</span>
                <span>{formatCurrency(sale.total_amount)}</span>
              </div>
              {sale.payment_method === 'cash' && (
                <>
                  <div className="flex justify-between text-slate-500 pt-0.5">
                    <span>Cash Received:</span>
                    <span>{formatCurrency(sale.amount_received)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-blue-700">
                    <span>Change Returned:</span>
                    <span>{formatCurrency(sale.change_returned)}</span>
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="text-center pt-3 text-[10px] text-slate-500">
              <p className="font-semibold text-slate-700">{settings?.receipt_footer || 'Thank you! Visit again.'}</p>
              <p className="text-[9px] text-slate-400 mt-1">Generated by Kirana POS</p>
            </div>
          </div>
        </div>

        {/* Action Buttons (No Print) */}
        <div className="p-3.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 no-print">
          <button
            type="button"
            onClick={onNewBill}
            className="px-4 py-2 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 text-xs font-bold rounded-xl border border-emerald-200 flex items-center gap-1.5 transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            <span>Next Customer</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-all"
            >
              <Share2 className="w-4 h-4" />
              <span>WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-all"
            >
              <Printer className="w-4 h-4" />
              <span>Print</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
