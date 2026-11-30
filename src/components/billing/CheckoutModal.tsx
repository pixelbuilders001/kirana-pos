"use client";

import React, { useState, useEffect } from 'react';
import QRCode from 'qrcode';
import {
  X,
  Banknote,
  QrCode,
  CreditCard,
  BookOpen,
  Split,
  CheckCircle2,
  AlertCircle,
  UserPlus,
} from 'lucide-react';
import { PaymentMethod, Customer, StoreSettings } from '@/types';
import { formatCurrency } from '@/lib/formatters';
import { db } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { createCustomerInDb } from '@/lib/supabase/syncService';

interface CheckoutModalProps {
  isOpen: boolean;
  totalAmount: number;
  onClose: () => void;
  onCompleteCheckout: (checkoutData: {
    paymentMethod: PaymentMethod;
    amountReceived: number;
    changeReturned: number;
    customerId?: number | string;
    customerName?: string;
    customerPhone?: string;
    paymentReference?: string;
  }) => void;
}

export function CheckoutModal({
  isOpen,
  totalAmount,
  onClose,
  onCompleteCheckout,
}: CheckoutModalProps) {
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [cashReceived, setCashReceived] = useState<string>(totalAmount.toString());
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | string | undefined>(undefined);
  const [paymentRef, setPaymentRef] = useState<string>('');
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
  const [isNewCustomerModal, setIsNewCustomerModal] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');

  // Split payment state
  const [splitCash, setSplitCash] = useState<string>('0');
  const [splitUPI, setSplitUPI] = useState<string>(totalAmount.toString());

  const customers = useLiveQuery(() => db.customers.toArray()) || [];
  const settings = useLiveQuery(() => db.settings.toCollection().first());

  useEffect(() => {
    if (isOpen) {
      setCashReceived(totalAmount.toString());
      setSplitCash('0');
      setSplitUPI(totalAmount.toString());
      setPaymentRef('');
    }
  }, [isOpen, totalAmount]);

  // Generate UPI QR Code
  useEffect(() => {
    if (method === 'upi' || method === 'split') {
      const vpa = settings?.upi_vpa || 'guptakirana@upi';
      const storeName = encodeURIComponent(settings?.store_name || 'Kirana Store');
      const amountToCharge = method === 'split' ? parseFloat(splitUPI) || 0 : totalAmount;
      
      const upiUrl = `upi://pay?pa=${vpa}&pn=${storeName}&am=${amountToCharge.toFixed(2)}&cu=INR`;
      QRCode.toDataURL(upiUrl, { width: 220, margin: 1 })
        .then(setQrCodeUrl)
        .catch(console.error);
    }
  }, [method, totalAmount, settings, splitUPI]);

  if (!isOpen) return null;

  const numCashReceived = parseFloat(cashReceived) || 0;
  const changeToReturn = Math.max(0, numCashReceived - totalAmount);

  const handleCashTenderAdd = (addAmt: number) => {
    const current = parseFloat(cashReceived) || 0;
    setCashReceived((current + addAmt).toString());
  };

  const handleQuickExact = () => {
    setCashReceived(totalAmount.toString());
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) return;
    const newCust = await createCustomerInDb({
      name: newCustName.trim(),
      phone: newCustPhone.trim() || 'N/A',
      opening_balance: 0,
      current_balance: 0,
    });
    setSelectedCustomerId(newCust.id);
    setIsNewCustomerModal(false);
    setNewCustName('');
    setNewCustPhone('');
  };

  const handleConfirmPay = () => {
    if (method === 'credit' && !selectedCustomerId) {
      alert('Please select or add a customer to record Udhaar (Credit).');
      return;
    }

    if (method === 'cash' && numCashReceived < totalAmount) {
      const proceed = confirm(`Cash received (₹${numCashReceived}) is less than total (₹${totalAmount}). Proceed anyway?`);
      if (!proceed) return;
    }

    const selectedCust = customers.find((c) => String(c.id) === String(selectedCustomerId));

    onCompleteCheckout({
      paymentMethod: method,
      amountReceived: method === 'cash' ? numCashReceived : totalAmount,
      changeReturned: method === 'cash' ? changeToReturn : 0,
      customerId: selectedCustomerId,
      customerName: selectedCust?.name,
      customerPhone: selectedCust?.phone,
      paymentReference: paymentRef,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden my-4">
        {/* Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-lg">Checkout & Payment</h3>
            <p className="text-xs text-slate-400">Total payable amount</p>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-2xl font-black text-emerald-400">
              {formatCurrency(totalAmount)}
            </span>
            <button onClick={onClose} className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Payment Methods Nav */}
        <div className="grid grid-cols-5 p-2 bg-slate-100 border-b border-slate-200 gap-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setMethod('cash')}
            className={`flex flex-col items-center justify-center py-2.5 rounded-xl transition-all ${
              method === 'cash' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:bg-white/60'
            }`}
          >
            <Banknote className="w-5 h-5 mb-1" />
            <span>Cash</span>
          </button>

          <button
            type="button"
            onClick={() => setMethod('upi')}
            className={`flex flex-col items-center justify-center py-2.5 rounded-xl transition-all ${
              method === 'upi' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:bg-white/60'
            }`}
          >
            <QrCode className="w-5 h-5 mb-1" />
            <span>UPI QR</span>
          </button>

          <button
            type="button"
            onClick={() => setMethod('card')}
            className={`flex flex-col items-center justify-center py-2.5 rounded-xl transition-all ${
              method === 'card' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:bg-white/60'
            }`}
          >
            <CreditCard className="w-5 h-5 mb-1" />
            <span>Card</span>
          </button>

          <button
            type="button"
            onClick={() => setMethod('credit')}
            className={`flex flex-col items-center justify-center py-2.5 rounded-xl transition-all ${
              method === 'credit' ? 'bg-white text-amber-700 shadow-sm' : 'text-slate-600 hover:bg-white/60'
            }`}
          >
            <BookOpen className="w-5 h-5 mb-1 text-amber-600" />
            <span>Udhaar</span>
          </button>

          <button
            type="button"
            onClick={() => setMethod('split')}
            className={`flex flex-col items-center justify-center py-2.5 rounded-xl transition-all ${
              method === 'split' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600 hover:bg-white/60'
            }`}
          >
            <Split className="w-5 h-5 mb-1" />
            <span>Split</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-5">
          {/* CASH MODE */}
          {method === 'cash' && (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Cash Received from Customer (₹)
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold">₹</span>
                  <input
                    type="number"
                    autoFocus
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    className="w-full pl-8 pr-4 py-3 text-2xl font-black text-slate-900 border-2 border-emerald-500 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/30"
                  />
                </div>
              </div>

              {/* Quick Cash Buttons */}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleQuickExact}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg transition-colors"
                >
                  Exact (₹{totalAmount})
                </button>
                <button
                  type="button"
                  onClick={() => handleCashTenderAdd(50)}
                  className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-lg border border-emerald-200"
                >
                  +₹50
                </button>
                <button
                  type="button"
                  onClick={() => handleCashTenderAdd(100)}
                  className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-lg border border-emerald-200"
                >
                  +₹100
                </button>
                <button
                  type="button"
                  onClick={() => handleCashTenderAdd(500)}
                  className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold rounded-lg border border-emerald-200"
                >
                  +₹500
                </button>
              </div>

              {/* Change calculation */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Change to return</span>
                  <p className="text-xs text-slate-400">ग्राहक को वापस करने योग्य</p>
                </div>
                <span className={`text-2xl font-black ${changeToReturn > 0 ? 'text-blue-600' : 'text-slate-700'}`}>
                  {formatCurrency(changeToReturn)}
                </span>
              </div>
            </div>
          )}

          {/* UPI MODE */}
          {method === 'upi' && (
            <div className="flex flex-col items-center justify-center text-center space-y-3">
              {qrCodeUrl ? (
                <div className="p-3 bg-white border-2 border-emerald-500 rounded-2xl shadow-md">
                  <img src={qrCodeUrl} alt="UPI QR Code" className="w-44 h-44 mx-auto" />
                </div>
              ) : (
                <div className="w-44 h-44 bg-slate-100 rounded-2xl flex items-center justify-center text-xs text-slate-400">
                  Generating QR...
                </div>
              )}
              <div>
                <p className="text-sm font-bold text-slate-800">Scan using any UPI App</p>
                <p className="text-xs text-slate-500">Google Pay, PhonePe, Paytm, BHIM</p>
                <p className="text-xs font-mono text-emerald-700 font-bold mt-1">
                  VPA: {settings?.upi_vpa || 'guptakirana@upi'}
                </p>
              </div>
              <div className="w-full text-left">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  UPI UTR / Reference No. (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. 432109876543"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* CARD MODE */}
          {method === 'card' && (
            <div className="space-y-4">
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 text-center">
                <CreditCard className="w-10 h-10 text-emerald-600 mx-auto mb-2" />
                <p className="text-sm font-bold text-slate-800">Swipe or Tap Card on POS Terminal</p>
                <p className="text-xs text-slate-500 mt-1">Collect {formatCurrency(totalAmount)} via card machine</p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Card Approval Code / Transaction Ref (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. TXN-89410"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
            </div>
          )}

          {/* UDHAAR / CREDIT MODE */}
          {method === 'credit' && (
            <div className="space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2">
                <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-900">
                  <p className="font-bold">Udhaar (Customer Credit Sale)</p>
                  <p>This sale will be added to the selected customer's ledger balance.</p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">Select Customer *</label>
                  <button
                    type="button"
                    onClick={() => setIsNewCustomerModal(true)}
                    className="text-xs text-emerald-700 hover:text-emerald-800 font-bold flex items-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>+ New Customer</span>
                  </button>
                </div>

                <select
                  value={selectedCustomerId || ''}
                  onChange={(e) => setSelectedCustomerId(e.target.value || undefined)}
                  className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white font-medium"
                >
                  <option value="">-- Choose Customer --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone}) - Current Udhaar: {formatCurrency(c.current_balance)}
                    </option>
                  ))}
                </select>
              </div>

              {selectedCustomerId && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-1">
                  {(() => {
                    const c = customers.find((cust) => String(cust.id) === String(selectedCustomerId));
                    if (!c) return null;
                    return (
                      <>
                        <div className="flex justify-between">
                          <span className="text-slate-500">Existing Udhaar:</span>
                          <span className="font-bold text-slate-800">{formatCurrency(c.current_balance)}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">New Bill:</span>
                          <span className="font-bold text-amber-700">+{formatCurrency(totalAmount)}</span>
                        </div>
                        <div className="flex justify-between pt-1 border-t border-slate-200 font-bold">
                          <span>Total Balance After Bill:</span>
                          <span className="text-amber-800">{formatCurrency(c.current_balance + totalAmount)}</span>
                        </div>
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          )}

          {/* SPLIT PAYMENT MODE */}
          {method === 'split' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Cash Part (₹)</label>
                  <input
                    type="number"
                    value={splitCash}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setSplitCash(e.target.value);
                      const rem = Math.max(0, totalAmount - val);
                      setSplitUPI(rem.toString());
                    }}
                    className="w-full px-3 py-2 text-sm font-bold border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">UPI Part (₹)</label>
                  <input
                    type="number"
                    value={splitUPI}
                    onChange={(e) => setSplitUPI(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-bold border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {qrCodeUrl && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center gap-3">
                  <img src={qrCodeUrl} alt="UPI QR" className="w-20 h-20 bg-white p-1 rounded-lg border" />
                  <div className="text-xs">
                    <p className="font-bold text-slate-800">Scan for UPI part: {formatCurrency(parseFloat(splitUPI) || 0)}</p>
                    <p className="text-slate-500">Remaining will be collected in Cash</p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            Back to Cart
          </button>
          <button
            type="button"
            onClick={handleConfirmPay}
            className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl shadow-lg shadow-emerald-600/30 flex items-center gap-2 active:scale-95 transition-all"
          >
            <CheckCircle2 className="w-5 h-5" />
            <span>Complete Bill ({formatCurrency(totalAmount)})</span>
          </button>
        </div>
      </div>

      {/* Nested Quick Customer Add Modal */}
      {isNewCustomerModal && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 shadow-2xl border border-slate-200">
            <h4 className="font-bold text-sm text-slate-900 mb-3">Add Customer for Udhaar</h4>
            <form onSubmit={handleCreateCustomer} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Customer Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Sharma"
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewCustomerModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl shadow"
                >
                  Save Customer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
