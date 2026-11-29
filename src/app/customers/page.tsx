"use client";

import React, { useState } from 'react';
import {
  Users,
  Plus,
  Search,
  BookOpen,
  ArrowDownLeft,
  ArrowUpRight,
  Share2,
  DollarSign,
  Phone,
  CheckCircle,
  X,
  CreditCard,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n/context';
import { formatCurrency, formatDateTime } from '@/lib/formatters';
import { db, recordCustomerPayment } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { Customer, CustomerLedgerEntry } from '@/types';

export default function CustomersPage() {
  const { t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [isCollectModalOpen, setIsCollectModalOpen] = useState(false);
  const [isNewCustModalOpen, setIsNewCustModalOpen] = useState(false);

  // Collect form state
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMethod, setCollectMethod] = useState<'cash' | 'upi' | 'bank_transfer'>('cash');
  const [collectNotes, setCollectNotes] = useState('');

  // New Customer state
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [notes, setNotes] = useState('');

  const customers = useLiveQuery(() => db.customers.toArray()) || [];
  const settings = useLiveQuery(() => db.settings.toCollection().first());

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId);

  const ledgerEntries = useLiveQuery(async () => {
    if (!selectedCustomerId) return [];
    return await db.customer_ledger.where('customer_id').equals(selectedCustomerId).reverse().toArray();
  }, [selectedCustomerId]) || [];

  const totalOutstanding = customers.reduce((acc, c) => acc + c.current_balance, 0);

  const filteredCustomers = customers.filter((c) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase().trim();
    return c.name.toLowerCase().includes(q) || c.phone.includes(q);
  });

  const handleOpenCollect = (cust: Customer) => {
    setSelectedCustomerId(cust.id!);
    setCollectAmount(cust.current_balance > 0 ? cust.current_balance.toString() : '');
    setCollectMethod('cash');
    setCollectNotes('');
    setIsCollectModalOpen(true);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCustomerId) return;
    const amt = parseFloat(collectAmount);
    if (isNaN(amt) || amt <= 0) {
      alert("Please enter a valid collection amount");
      return;
    }

    try {
      await recordCustomerPayment(selectedCustomerId, amt, collectMethod, collectNotes);
      setIsCollectModalOpen(false);
      alert("Payment recorded! Customer Udhaar balance updated.");
    } catch (err) {
      console.error(err);
      alert("Failed to record payment.");
    }
  };

  const handleSendReminder = (cust: Customer) => {
    const storeName = settings?.store_name || "Kirana Store";
    const amount = formatCurrency(cust.current_balance);
    const msg = `Namaste ${cust.name} ji, this is a friendly reminder from *${storeName}*. Your pending Udhaar balance is *${amount}*. Please pay at your earliest convenience via Cash or UPI (${settings?.upi_vpa || ''}). Thank you!`;

    const cleanPhone = cust.phone.replace(/[^0-9]/g, '');
    const waUrl = cleanPhone.length >= 10
      ? `https://wa.me/91${cleanPhone.slice(-10)}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;

    window.open(waUrl, '_blank');
  };

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const openBal = parseFloat(openingBalance) || 0;
    const now = new Date().toISOString();

    const id = await db.customers.add({
      name: name.trim(),
      phone: phone.trim() || 'N/A',
      address: address.trim(),
      opening_balance: openBal,
      current_balance: openBal,
      notes: notes.trim(),
      created_at: now,
    });

    if (openBal > 0) {
      await db.customer_ledger.add({
        customer_id: id,
        type: 'adjustment',
        amount: openBal,
        balance_after: openBal,
        reference_type: 'adjustment',
        notes: 'Initial opening balance',
        created_at: now,
      });
    }

    setIsNewCustModalOpen(false);
    setName('');
    setPhone('');
    setAddress('');
    setOpeningBalance('0');
    setNotes('');
  };

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">{t.navCustomers}</h2>
          <p className="text-xs text-slate-500">Track customer credit sales, collections, and WhatsApp payment reminders</p>
        </div>

        <button
          onClick={() => setIsNewCustModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 active:scale-95 transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Customer</span>
        </button>
      </div>

      {/* Summary Banner */}
      <div className="bg-gradient-to-r from-amber-500 to-amber-600 text-white p-4 rounded-2xl shadow-md flex items-center justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-amber-100">Total Udhaar Receivable (Market Bakaya)</span>
          <p className="text-2xl font-black mt-0.5">{formatCurrency(totalOutstanding)}</p>
        </div>
        <div className="text-right">
          <span className="text-xs text-amber-100">Total Customers: <strong>{customers.length}</strong></span>
          <p className="text-xs text-amber-100">With Pending Udhaar: <strong>{customers.filter((c) => c.current_balance > 0).length}</strong></p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          placeholder="Search customer by name or phone..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
        />
      </div>

      {/* Main Grid: Customer List + Ledger View */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Customer Directory */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
          <div className="p-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-500 uppercase tracking-wider">
            Customer Directory ({filteredCustomers.length})
          </div>

          <div className="divide-y divide-slate-100 max-h-[550px] overflow-y-auto">
            {filteredCustomers.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">No customers found.</div>
            ) : (
              filteredCustomers.map((cust) => {
                const isSelected = cust.id === selectedCustomerId;

                return (
                  <div
                    key={cust.id}
                    onClick={() => setSelectedCustomerId(cust.id!)}
                    className={`p-3.5 hover:bg-slate-50 cursor-pointer transition-colors flex items-center justify-between text-xs ${
                      isSelected ? 'bg-emerald-50/70 border-l-4 border-emerald-600' : ''
                    }`}
                  >
                    <div className="space-y-0.5">
                      <p className="font-bold text-slate-900">{cust.name}</p>
                      <p className="text-slate-500 flex items-center gap-1">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>{cust.phone}</span>
                      </p>
                      {cust.notes && <p className="text-[10px] text-slate-400 italic">{cust.notes}</p>}
                    </div>

                    <div className="text-right space-y-1">
                      <span className={`text-sm font-black block ${
                        cust.current_balance > 0 ? 'text-amber-700' : 'text-slate-500'
                      }`}>
                        {formatCurrency(cust.current_balance)}
                      </span>

                      {cust.current_balance > 0 && (
                        <div className="flex items-center gap-1 justify-end">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenCollect(cust);
                            }}
                            className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold rounded shadow-sm"
                          >
                            Collect
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleSendReminder(cust);
                            }}
                            className="p-1 text-emerald-700 hover:bg-emerald-100 rounded"
                            title="Send WhatsApp Reminder"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Customer Ledger Timeline */}
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
          <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700">
            <span>{selectedCustomer ? `${selectedCustomer.name}'s Khata Ledger` : 'Select a Customer'}</span>
            {selectedCustomer && (
              <span className="font-black text-amber-700">
                Balance: {formatCurrency(selectedCustomer.current_balance)}
              </span>
            )}
          </div>

          <div className="p-4 flex-1 overflow-y-auto max-h-[550px]">
            {!selectedCustomer ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-400 py-16 text-center text-xs">
                <BookOpen className="w-10 h-10 mb-2 opacity-50" />
                <p>Click on any customer to view their complete credit and payment transaction history.</p>
              </div>
            ) : ledgerEntries.length === 0 ? (
              <div className="text-center py-12 text-slate-400 text-xs">
                No credit transactions or payments recorded for this customer yet.
              </div>
            ) : (
              <div className="space-y-3">
                {ledgerEntries.map((entry) => {
                  const isCredit = entry.type === 'sale_credit';
                  return (
                    <div
                      key={entry.id}
                      className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs flex items-center justify-between"
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 font-bold">
                          {isCredit ? (
                            <span className="text-amber-700 flex items-center gap-1">
                              <ArrowDownLeft className="w-3.5 h-3.5" /> Credit Sale (Udhaar)
                            </span>
                          ) : (
                            <span className="text-emerald-700 flex items-center gap-1">
                              <ArrowUpRight className="w-3.5 h-3.5" /> Payment Received
                            </span>
                          )}
                        </div>
                        <p className="text-slate-500">{entry.notes || 'Transaction'}</p>
                        <p className="text-[10px] text-slate-400">{formatDateTime(entry.created_at)}</p>
                      </div>

                      <div className="text-right">
                        <span className={`text-sm font-black ${isCredit ? 'text-amber-700' : 'text-emerald-700'}`}>
                          {isCredit ? `+${formatCurrency(entry.amount)}` : `-${formatCurrency(entry.amount)}`}
                        </span>
                        <span className="text-[10px] text-slate-400 block">Balance: {formatCurrency(entry.balance_after)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Collect Payment Modal */}
      {isCollectModalOpen && selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-emerald-700 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base">Record Payment Collection</h3>
                <p className="text-xs text-emerald-100">{selectedCustomer.name}</p>
              </div>
              <button onClick={() => setIsCollectModalOpen(false)} className="p-1 rounded-lg text-emerald-100 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSavePayment} className="p-5 space-y-4">
              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 flex justify-between items-center text-xs">
                <span className="text-amber-900 font-medium">Pending Balance:</span>
                <span className="text-base font-black text-amber-700">{formatCurrency(selectedCustomer.current_balance)}</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Payment Amount Received (₹) *</label>
                <input
                  type="number"
                  step="0.5"
                  required
                  autoFocus
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  className="w-full px-3 py-2 text-xl font-black text-emerald-700 border-2 border-emerald-500 rounded-xl focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['cash', 'upi', 'bank_transfer'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCollectMethod(m)}
                      className={`py-2 text-xs font-bold rounded-lg uppercase border transition-all ${
                        collectMethod === m ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {m.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes / Receipt Reference</label>
                <input
                  type="text"
                  placeholder="e.g. Deposit at shop counter"
                  value={collectNotes}
                  onChange={(e) => setCollectNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCollectModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md transition-all"
                >
                  Confirm & Deduct Balance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Customer Modal */}
      {isNewCustModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-bold text-base">Register Customer for Khata</h3>
              <button onClick={() => setIsNewCustModalOpen(false)} className="p-1 rounded-lg text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateCustomer} className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Customer Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sunita Verma"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  placeholder="e.g. 9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Address / Landmark</label>
                <input
                  type="text"
                  placeholder="e.g. Flat 102, Gali No 3"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Existing Opening Udhaar Balance (₹)</label>
                <input
                  type="number"
                  placeholder="0"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewCustModalOpen(false)}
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
