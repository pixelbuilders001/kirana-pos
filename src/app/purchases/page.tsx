"use client";

import React, { useState, useMemo } from 'react';
import {
  Truck,
  Plus,
  Search,
  CheckCircle,
  X,
  Trash2,
  Calendar,
  Building2,
  ReceiptIndianRupee,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n/context';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { db, processPurchaseInward } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { Supplier, PurchaseItem, Purchase, Product } from '@/types';
import { createSupplierInDb } from '@/lib/supabase/syncService';

export default function PurchasesPage() {
  const { t } = useLanguage();
  const [tab, setTab] = useState<'inward' | 'suppliers'>('inward');
  const [isNewPurchaseModal, setIsNewPurchaseModal] = useState(false);
  const [isNewSupplierModal, setIsNewSupplierModal] = useState(false);

  // Purchase Form State
  const [selectedSupplierId, setSelectedSupplierId] = useState<number | string | undefined>(undefined);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [purchaseRows, setPurchaseRows] = useState<Array<{
    productId: number | string;
    quantity: number;
    unitCost: number;
    gstRate: number;
  }>>([]);
  const [amountPaid, setAmountPaid] = useState('');
  const [purchaseNotes, setPurchaseNotes] = useState('');

  // Supplier Form State
  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supGstin, setSupGstin] = useState('');

  const suppliers = useLiveQuery(() => db.suppliers.toArray()) || [];
  const purchases = useLiveQuery(() => db.purchases.reverse().toArray()) || [];
  const products = useLiveQuery(async () => {
    const all = await db.products.toArray();
    return all.filter((p) => p.is_active !== false);
  }) || [];

  const productMap = useMemo(() => new Map(products.map((p) => [p.id!, p])), [products]);

  // Handle add item row in purchase
  const handleAddPurchaseRow = () => {
    if (products.length === 0) return;
    const first = products[0];
    setPurchaseRows([
      ...purchaseRows,
      {
        productId: first.id!,
        quantity: 10,
        unitCost: first.purchase_price,
        gstRate: first.gst_rate || 0,
      },
    ]);
  };

  const handleUpdateRow = (index: number, field: string, val: any) => {
    const updated = [...purchaseRows];
    if (field === 'productId') {
      const prod = productMap.get(val);
      updated[index] = {
        ...updated[index],
        productId: val,
        unitCost: prod ? prod.purchase_price : 0,
        gstRate: prod ? prod.gst_rate || 0 : 0,
      };
    } else {
      (updated[index] as any)[field] = val;
    }
    setPurchaseRows(updated);
  };

  const handleRemoveRow = (index: number) => {
    setPurchaseRows(purchaseRows.filter((_, idx) => idx !== index));
  };

  // Totals for current purchase form
  const purchaseSubtotal = purchaseRows.reduce((acc, r) => acc + r.quantity * r.unitCost, 0);
  const purchaseTax = purchaseRows.reduce((acc, r) => {
    return acc + (r.quantity * r.unitCost * r.gstRate) / 100;
  }, 0);
  const purchaseTotal = purchaseSubtotal + purchaseTax;
  const numAmountPaid = parseFloat(amountPaid) || 0;
  const balanceDue = Math.max(0, purchaseTotal - numAmountPaid);

  const handleSubmitPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupplierId) {
      alert("Please select a supplier");
      return;
    }
    if (purchaseRows.length === 0) {
      alert("Please add at least one product row");
      return;
    }

    const supplier = suppliers.find((s) => s.id === selectedSupplierId);
    if (!supplier) return;

    const items: PurchaseItem[] = purchaseRows.map((r) => {
      const prod = productMap.get(r.productId)!;
      const lineCost = r.quantity * r.unitCost;
      const taxAmt = (lineCost * r.gstRate) / 100;
      return {
        product_id: r.productId,
        product_name: prod.name,
        quantity: r.quantity,
        unit: prod.unit,
        purchase_cost: r.unitCost,
        gst_rate: r.gstRate,
        tax_amount: Number(taxAmt.toFixed(2)),
        line_total: Number((lineCost + taxAmt).toFixed(2)),
      };
    });

    const purchaseRecord: Omit<Purchase, 'id'> = {
      supplier_id: supplier.id!,
      supplier_name: supplier.name,
      invoice_number: invoiceNumber || `SUP-INV-${Date.now().toString().slice(-6)}`,
      invoice_date: invoiceDate,
      subtotal: Number(purchaseSubtotal.toFixed(2)),
      tax_amount: Number(purchaseTax.toFixed(2)),
      total_amount: Number(purchaseTotal.toFixed(2)),
      amount_paid: numAmountPaid,
      balance_due: Number(balanceDue.toFixed(2)),
      payment_status: balanceDue === 0 ? 'paid' : numAmountPaid > 0 ? 'partially_paid' : 'unpaid',
      notes: purchaseNotes,
      items,
      created_at: new Date().toISOString(),
    };

    try {
      await processPurchaseInward(purchaseRecord);
      setIsNewPurchaseModal(false);
      setPurchaseRows([]);
      setAmountPaid('');
      setInvoiceNumber('');
      setPurchaseNotes('');
      alert("Purchase inward saved! Inventory and moving weighted-average costs updated.");
    } catch (err) {
      console.error(err);
      alert("Failed to save purchase. Please try again.");
    }
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    await createSupplierInDb({
      name: supName.trim(),
      phone: supPhone.trim() || 'N/A',
      address: supAddress.trim(),
      gstin: supGstin.trim(),
      opening_balance: 0,
      current_balance: 0,
    });
    setIsNewSupplierModal(false);
    setSupName('');
    setSupPhone('');
    setSupAddress('');
    setSupGstin('');
  };

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">{t.navPurchases}</h2>
          <p className="text-xs text-slate-500">Record supplier invoices, stock inward, and weighted costing</p>
        </div>

        <div className="flex items-center gap-2">
          {tab === 'inward' ? (
            <button
              onClick={() => {
                if (products.length > 0 && purchaseRows.length === 0) {
                  handleAddPurchaseRow();
                }
                setIsNewPurchaseModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 active:scale-95 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Record Purchase (Stock In)</span>
            </button>
          ) : (
            <button
              onClick={() => setIsNewSupplierModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 active:scale-95 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Add New Supplier</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-sm text-xs font-semibold self-start sm:self-auto w-fit">
        <button
          onClick={() => setTab('inward')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
            tab === 'inward' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Truck className="w-3.5 h-3.5" />
          <span>Purchase Inward Invoices ({purchases.length})</span>
        </button>
        <button
          onClick={() => setTab('suppliers')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-all ${
            tab === 'suppliers' ? 'bg-emerald-600 text-white shadow' : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          <span>Suppliers & Payables ({suppliers.length})</span>
        </button>
      </div>

      {tab === 'inward' ? (
        /* Purchases List */
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {purchases.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                No purchase invoices recorded yet. Click "Record Purchase" above to add inward stock.
              </div>
            ) : (
              purchases.map((p) => (
                <div key={p.id} className="p-4 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 text-sm">{p.supplier_name}</span>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                        p.payment_status === 'paid'
                          ? 'bg-emerald-50 text-emerald-700'
                          : p.payment_status === 'partially_paid'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-red-50 text-red-700'
                      }`}>
                        {p.payment_status.replace('_', ' ')}
                      </span>
                    </div>
                    <p className="text-slate-500">
                      Invoice: <strong className="text-slate-700">{p.invoice_number}</strong> • Date: {formatDate(p.invoice_date)}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {p.items.length} items: {p.items.map((it) => `${it.product_name} (${it.quantity} ${it.unit})`).join(', ')}
                    </p>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <p className="text-base font-black text-slate-900">{formatCurrency(p.total_amount)}</p>
                    <p className="text-[11px] text-slate-500">
                      Paid: {formatCurrency(p.amount_paid)} {p.balance_due > 0 ? `• Due: ${formatCurrency(p.balance_due)}` : ''}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        /* Suppliers List */
        <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
          <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
            {suppliers.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">No suppliers added yet.</div>
            ) : (
              suppliers.map((s) => (
                <div key={s.id} className="p-4 hover:bg-slate-50/70 transition-colors flex items-center justify-between text-xs">
                  <div className="space-y-1">
                    <p className="font-bold text-slate-900 text-sm">{s.name}</p>
                    <p className="text-slate-500">
                      Phone: <strong className="text-slate-700">{s.phone}</strong> {s.gstin ? `• GSTIN: ${s.gstin}` : ''}
                    </p>
                    {s.address && <p className="text-[11px] text-slate-400">{s.address}</p>}
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Payable Balance</span>
                    <span className={`text-base font-black ${s.current_balance > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                      {formatCurrency(s.current_balance)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Record Purchase Modal */}
      {isNewPurchaseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-2xl shadow-2xl border border-slate-200 overflow-hidden my-6 max-h-[92vh] flex flex-col">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-base">Record Purchase Inward (Stock In)</h3>
                <p className="text-xs text-slate-400">Incoming stock updates weighted-average purchase cost</p>
              </div>
              <button onClick={() => setIsNewPurchaseModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitPurchase} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Supplier *</label>
                  <select
                    required
                    value={selectedSupplierId || ''}
                    onChange={(e) => setSelectedSupplierId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white font-medium"
                  >
                    <option value="">-- Select Supplier --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Supplier Invoice #</label>
                  <input
                    type="text"
                    placeholder="e.g. INV-90412"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Invoice Date</label>
                  <input
                    type="date"
                    value={invoiceDate}
                    onChange={(e) => setInvoiceDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Items Section */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-slate-700 uppercase tracking-wider">Purchase Items</label>
                  <button
                    type="button"
                    onClick={handleAddPurchaseRow}
                    className="text-xs text-emerald-700 hover:text-emerald-800 font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-56 overflow-y-auto">
                  {purchaseRows.map((row, idx) => (
                    <div key={idx} className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl flex items-center gap-2 text-xs">
                      <div className="flex-1">
                        <select
                          value={row.productId}
                          onChange={(e) => handleUpdateRow(idx, 'productId', Number(e.target.value))}
                          className="w-full p-1.5 border border-slate-300 rounded-lg bg-white font-medium text-xs"
                        >
                          {products.map((p) => (
                            <option key={p.id} value={p.id}>{p.name} ({p.unit})</option>
                          ))}
                        </select>
                      </div>

                      <div className="w-20">
                        <input
                          type="number"
                          placeholder="Qty"
                          value={row.quantity}
                          onChange={(e) => handleUpdateRow(idx, 'quantity', parseInt(e.target.value) || 0)}
                          className="w-full p-1.5 border border-slate-300 rounded-lg text-center font-bold"
                        />
                      </div>

                      <div className="w-24">
                        <input
                          type="number"
                          step="0.5"
                          placeholder="Rate ₹"
                          value={row.unitCost}
                          onChange={(e) => handleUpdateRow(idx, 'unitCost', parseFloat(e.target.value) || 0)}
                          className="w-full p-1.5 border border-slate-300 rounded-lg text-right font-bold"
                        />
                      </div>

                      <div className="w-24 text-right font-black text-slate-900">
                        {formatCurrency(row.quantity * row.unitCost)}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveRow(idx)}
                        className="p-1 text-slate-400 hover:text-red-600 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment details */}
              <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                <div className="flex justify-between font-bold text-slate-700">
                  <span>Subtotal:</span>
                  <span>{formatCurrency(purchaseSubtotal)}</span>
                </div>
                <div className="flex justify-between font-black text-sm text-slate-900 pt-1 border-t border-slate-200">
                  <span>Total Purchase Invoice:</span>
                  <span>{formatCurrency(purchaseTotal)}</span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Amount Paid Now (₹)</label>
                    <input
                      type="number"
                      step="0.5"
                      placeholder="e.g. 2000"
                      value={amountPaid}
                      onChange={(e) => setAmountPaid(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs font-bold border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="text-right">
                    <span className="block text-xs text-slate-500">Balance Due (Payable):</span>
                    <span className="text-base font-black text-amber-700 mt-1 block">
                      {formatCurrency(balanceDue)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsNewPurchaseModal(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md transition-all"
                >
                  Post Purchase & Update Stock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* New Supplier Modal */}
      {isNewSupplierModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-bold text-base">Add New Supplier</h3>
              <button onClick={() => setIsNewSupplierModal(false)} className="p-1 rounded-lg text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSupplier} className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Supplier / Agency Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Balaji Agro Agency"
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
                <input
                  type="tel"
                  placeholder="e.g. +91 98390 12345"
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">GSTIN (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. 09AAACG1234F1Z5"
                  value={supGstin}
                  onChange={(e) => setSupGstin(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Address / Godown</label>
                <input
                  type="text"
                  placeholder="e.g. Mandi Road, Shop 12"
                  value={supAddress}
                  onChange={(e) => setSupAddress(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewSupplierModal(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl shadow"
                >
                  Save Supplier
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
