"use client";

import React, { useState } from 'react';
import {
  X,
  Printer,
  Share2,
  CheckCircle2,
  PlusCircle,
  FileText,
  Banknote,
  QrCode,
  CreditCard,
  BookOpen,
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

  const getPaymentIcon = () => {
    switch (sale.payment_method) {
      case 'cash':
        return <Banknote className="w-4 h-4 text-emerald-600" />;
      case 'upi':
        return <QrCode className="w-4 h-4 text-purple-600" />;
      case 'card':
        return <CreditCard className="w-4 h-4 text-blue-600" />;
      case 'credit':
        return <BookOpen className="w-4 h-4 text-amber-600" />;
      default:
        return <Banknote className="w-4 h-4 text-emerald-600" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden my-4 flex flex-col max-h-[92vh]">
        
        {/* Celebratory Success Header (No Print) */}
        <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white px-5 py-4 flex items-center justify-between no-print shadow-sm">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/20 backdrop-blur-md flex items-center justify-center text-white ring-2 ring-white/30">
              <CheckCircle2 className="w-6 h-6 text-emerald-200" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h3 className="font-extrabold text-base tracking-tight">Sale Completed!</h3>
                <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full font-medium">सफल बिक्री</span>
              </div>
              <p className="text-xs text-emerald-100 font-mono">Invoice #{sale.invoice_number}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-emerald-100 hover:text-white hover:bg-white/10 transition-colors"
            title="Close and Start Next Bill"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success Summary & Highlights Card (No Print) */}
        <div className="p-4 bg-slate-50 border-b border-slate-200 no-print space-y-3">
          <div className="bg-white rounded-2xl p-3.5 border border-slate-200/80 shadow-xs flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">Amount Paid</p>
              <p className="text-2xl font-black text-slate-900 tracking-tight">
                {formatCurrency(sale.total_amount)}
              </p>
            </div>
            <div className="text-right">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 rounded-xl text-xs font-bold text-slate-800 border border-slate-200">
                {getPaymentIcon()}
                <span className="uppercase">{sale.payment_method}</span>
              </div>
              {sale.customer_name && (
                <p className="text-xs text-slate-600 font-medium mt-1">
                  Customer: <span className="font-bold text-slate-800">{sale.customer_name}</span>
                </p>
              )}
            </div>
          </div>

          {/* Cash Change Banner */}
          {sale.payment_method === 'cash' && (
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 bg-slate-100/90 rounded-xl border border-slate-200 text-slate-700">
                <span className="text-slate-500 block text-[11px]">Cash Tendered:</span>
                <span className="font-black text-sm text-slate-900">{formatCurrency(sale.amount_received)}</span>
              </div>
              <div className="p-2.5 bg-emerald-50 rounded-xl border border-emerald-200 text-emerald-900">
                <span className="text-emerald-700 font-medium block text-[11px]">Change to Return (बकाया):</span>
                <span className="font-black text-base text-emerald-700">{formatCurrency(sale.change_returned)}</span>
              </div>
            </div>
          )}

          {/* Udhaar Credit Banner */}
          {sale.payment_method === 'credit' && (
            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <p className="font-bold">Added to Udhaar Khata (उधार खाते में दर्ज)</p>
                <p className="text-[11px] text-amber-800">
                  Bill of {formatCurrency(sale.total_amount)} linked to customer {sale.customer_name || 'Khata'}.
                </p>
              </div>
            </div>
          )}

          {/* Primary Quick Action Buttons */}
          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              onClick={handlePrint}
              className="py-2.5 px-3 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-md active:scale-95 transition-all flex items-center justify-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>Print Receipt</span>
            </button>

            <button
              type="button"
              onClick={handleWhatsAppShare}
              className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md active:scale-95 transition-all flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-4 h-4" />
              <span>WhatsApp</span>
            </button>

            <button
              type="button"
              onClick={onNewBill}
              className="py-2.5 px-3 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 text-xs font-bold rounded-xl active:scale-95 transition-all flex items-center justify-center gap-1.5 border border-emerald-300"
            >
              <PlusCircle className="w-4 h-4 text-emerald-700" />
              <span>Next Bill</span>
            </button>
          </div>
        </div>

        {/* Paper Layout Switcher (No Print) */}
        <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between gap-2 no-print">
          <div className="flex items-center gap-1.5 text-xs text-slate-600 font-semibold">
            <FileText className="w-3.5 h-3.5 text-slate-500" />
            <span>Receipt Preview:</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPrintLayout('58mm')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                printLayout === '58mm' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-200'
              }`}
            >
              58mm
            </button>
            <button
              onClick={() => setPrintLayout('80mm')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                printLayout === '80mm' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-200'
              }`}
            >
              80mm
            </button>
            <button
              onClick={() => setPrintLayout('a4')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                printLayout === 'a4' ? 'bg-emerald-600 text-white' : 'bg-white text-slate-700 hover:bg-slate-200'
              }`}
            >
              A4
            </button>
          </div>
        </div>

        {/* Receipt Paper Slip Scroll Area */}
        <div className="flex-1 overflow-y-auto p-4 bg-slate-200/90 flex justify-center">
          <div
            className={`bg-white shadow-lg p-4 print-area transition-all text-slate-900 rounded-sm border-t-4 border-slate-800 ${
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
                {settings?.city ? `${settings.city}, ` : ''}{settings?.state ? `${settings.state} ` : ''}{settings?.pincode ? `- ${settings.pincode}` : ''}
              </p>
              {settings?.phone && (
                <p className="text-[11px] font-bold text-slate-700">Phone: {settings.phone}</p>
              )}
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
                <span>Payment:</span>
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
                  <div className="flex justify-between font-bold text-emerald-700">
                    <span>Change Returned:</span>
                    <span>{formatCurrency(sale.change_returned)}</span>
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="text-center pt-3 text-[10px] text-slate-500">
              <p className="font-semibold text-slate-700">{settings?.receipt_footer || 'Thank you! Visit again.'}</p>
              <p className="text-[9px] text-slate-400 mt-1">Kirana Mobile POS</p>
            </div>
          </div>
        </div>

        {/* Bottom Bar (No Print) */}
        <div className="p-3 bg-white border-t border-slate-200 flex items-center justify-between no-print">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 transition-colors"
          >
            Dismiss
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-slate-900 hover:bg-black text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-all"
            >
              <Printer className="w-4 h-4" />
              <span>Print Slip</span>
            </button>
            <button
              type="button"
              onClick={onNewBill}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 transition-all"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Start Next Bill</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
