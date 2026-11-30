"use client";

import React, { useState, useMemo } from 'react';
import {
  ReceiptIndianRupee,
  Plus,
  Search,
  Calendar,
  Trash2,
  X,
  CreditCard,
  Banknote,
  QrCode,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n/context';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { db } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { Expense, ExpenseCategory } from '@/types';
import { createExpenseInDb, deleteExpenseFromDb } from '@/lib/supabase/syncService';

export default function ExpensesPage() {
  const { t } = useLanguage();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Form State
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('utilities');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'upi' | 'card' | 'bank_transfer'>('cash');
  const [notes, setNotes] = useState('');

  const expenses = useLiveQuery(() => db.expenses.reverse().toArray()) || [];

  const categories: Array<{ id: ExpenseCategory; label: string }> = [
    { id: 'rent', label: 'Shop Rent' },
    { id: 'utilities', label: 'Electricity / Water' },
    { id: 'staff', label: 'Staff Salaries / Helper' },
    { id: 'transport', label: 'Goods Transport / Tempo' },
    { id: 'packaging', label: 'Carry Bags / Packaging' },
    { id: 'refreshments', label: 'Tea / Snacks' },
    { id: 'repairs', label: 'Repairs & Maintenance' },
    { id: 'other', label: 'Miscellaneous' },
  ];

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      const matchCat = categoryFilter === 'all' || e.category === categoryFilter;
      const q = searchQuery.toLowerCase().trim();
      const matchSearch = !q || e.title.toLowerCase().includes(q) || (e.notes && e.notes.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });
  }, [expenses, categoryFilter, searchQuery]);

  const totalExpense = filteredExpenses.reduce((acc, e) => acc + e.amount, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmt = parseFloat(amount);
    if (!title.trim() || isNaN(numAmt) || numAmt <= 0) {
      alert("Please enter title and a valid amount");
      return;
    }

    await createExpenseInDb({
      title: title.trim(),
      amount: numAmt,
      category,
      date,
      payment_method: paymentMethod,
      notes: notes.trim(),
    });

    setIsModalOpen(false);
    setTitle('');
    setAmount('');
    setNotes('');
  };

  const handleDelete = async (id: number | string) => {
    if (confirm("Delete this expense record? This will delete it from the Supabase database.")) {
      await deleteExpenseFromDb(id);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">{t.navExpenses}</h2>
          <p className="text-xs text-slate-500">Record shop operating overheads (rent, bills, wages, packing)</p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 active:scale-95 transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Record Expense</span>
        </button>
      </div>

      {/* Summary Banner */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex items-center justify-between">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Total Operating Expenses</span>
          <p className="text-2xl font-black text-slate-900 mt-0.5">{formatCurrency(totalExpense)}</p>
        </div>
        <div className="text-right text-xs text-slate-500">
          <span>{filteredExpenses.length} entries recorded</span>
        </div>
      </div>

      {/* Search and Category Filter */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search expenses by title or note..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
        >
          <option value="all">All Expense Categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
      </div>

      {/* Expenses Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
          {filteredExpenses.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs">
              No expenses recorded yet. Click "Record Expense" above to add.
            </div>
          ) : (
            filteredExpenses.map((exp) => (
              <div key={exp.id} className="p-3.5 sm:p-4 hover:bg-slate-50/70 transition-colors flex items-center justify-between text-xs">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">{exp.title}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 capitalize">
                      {exp.category}
                    </span>
                  </div>
                  <p className="text-slate-500">
                    Date: <strong className="text-slate-700">{formatDate(exp.date)}</strong> • Mode: <strong className="uppercase">{exp.payment_method}</strong>
                  </p>
                  {exp.notes && <p className="text-[11px] text-slate-400">{exp.notes}</p>}
                </div>

                <div className="flex items-center gap-4">
                  <span className="text-base font-black text-amber-700">
                    {formatCurrency(exp.amount)}
                  </span>
                  <button
                    onClick={() => handleDelete(exp.id!)}
                    className="p-1.5 text-slate-300 hover:text-red-600 rounded transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Record Expense Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <h3 className="font-bold text-base">Record Operating Expense</h3>
              <button onClick={() => setIsModalOpen(false)} className="p-1 rounded-lg text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Expense Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Shop electricity bill"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    placeholder="1200"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-bold text-slate-900 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Expense Date</label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white font-medium"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['cash', 'upi', 'card', 'bank_transfer'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPaymentMethod(m)}
                      className={`py-1.5 text-[11px] font-bold rounded-lg uppercase border transition-all ${
                        paymentMethod === m ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {m.replace('_', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  placeholder="e.g. Paid to commercial power vendor"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-slate-600 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow"
                >
                  Save Expense
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
