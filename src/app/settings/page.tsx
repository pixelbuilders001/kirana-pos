"use client";

import React, { useState, useEffect } from 'react';
import {
  Settings,
  Store,
  Printer,
  Languages,
  Database,
  Save,
  RotateCcw,
  CheckCircle,
  FileDown,
  FileUp,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n/context';
import { db, initializeDatabase } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { StoreSettings } from '@/types';
import { supabase } from '@/lib/supabase/client';

export default function SettingsPage() {
  const { language, setLanguage, t } = useLanguage();
  const settings = useLiveQuery(() => db.settings.toCollection().first());

  const [formData, setFormData] = useState<Partial<StoreSettings>>({});
  const [saveSuccess, setSaveSuccess] = useState(false);

  useEffect(() => {
    if (settings) {
      setFormData(settings);
    }
  }, [settings]);

  const handleChange = (field: keyof StoreSettings, val: any) => {
    setFormData((prev) => ({ ...prev, [field]: val }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings?.id) return;

    await db.settings.update(settings.id, formData);
    Promise.resolve(
      supabase
        .from('store_settings')
        .update(formData)
        .eq('id', settings.id)
    ).catch((e) => console.warn('Supabase settings update warning:', e));

    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleResetDemoData = async () => {
    if (confirm("Re-sync all records directly from Supabase Cloud Database? This refreshes your local cache with the latest cloud data.")) {
      await initializeDatabase(true);
      alert("Successfully re-synced data from Supabase Cloud Database!");
      window.location.reload();
    }
  };

  const handleExportBackup = async () => {
    const products = await db.products.toArray();
    const barcodes = await db.product_barcodes.toArray();
    const inventory = await db.inventory.toArray();
    const sales = await db.sales.toArray();
    const suppliers = await db.suppliers.toArray();
    const customers = await db.customers.toArray();
    const expenses = await db.expenses.toArray();
    const currentSettings = await db.settings.toArray();

    const backup = {
      timestamp: new Date().toISOString(),
      products,
      barcodes,
      inventory,
      sales,
      suppliers,
      customers,
      expenses,
      settings: currentSettings,
    };

    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kirana-pos-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">{t.navSettings}</h2>
          <p className="text-xs text-slate-500">Store profile, GST tax details, receipt format, and data management</p>
        </div>

        {saveSuccess && (
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-xl animate-fade-in">
            <CheckCircle className="w-4 h-4 text-emerald-600" />
            <span>Settings Saved!</span>
          </div>
        )}
      </div>

      <form onSubmit={handleSave} className="space-y-5">
        {/* Store Profile Card */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-slate-900 font-bold text-sm">
            <Store className="w-4 h-4 text-emerald-600" />
            <span>Store Profile & Counter Info</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Store / Shop Name *</label>
              <input
                type="text"
                required
                value={formData.store_name || ''}
                onChange={(e) => handleChange('store_name', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tagline</label>
              <input
                type="text"
                placeholder="e.g. Shuddhata aur Vishwas Ka Prateek"
                value={formData.tagline || ''}
                onChange={(e) => handleChange('tagline', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number *</label>
              <input
                type="text"
                required
                value={formData.phone || ''}
                onChange={(e) => handleChange('phone', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">UPI VPA ID (For Instant QR Code)</label>
              <input
                type="text"
                placeholder="e.g. guptakirana@upi"
                value={formData.upi_vpa || ''}
                onChange={(e) => handleChange('upi_vpa', e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono font-bold text-emerald-700 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Shop Address</label>
            <input
              type="text"
              value={formData.address || ''}
              onChange={(e) => handleChange('address', e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
              <input
                type="text"
                value={formData.city || ''}
                onChange={(e) => handleChange('city', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">State</label>
              <input
                type="text"
                value={formData.state || ''}
                onChange={(e) => handleChange('state', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Pincode</label>
              <input
                type="text"
                value={formData.pincode || ''}
                onChange={(e) => handleChange('pincode', e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* GST Settings Card */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-slate-900 font-bold text-sm">
            <span>GST & Tax Configuration</span>
          </div>

          <div className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-200">
            <div>
              <p className="text-xs font-bold text-slate-800">GST Registered Business</p>
              <p className="text-[11px] text-slate-500">Enable tax calculations & print GST tax invoices</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={formData.is_gst_registered || false}
                onChange={(e) => handleChange('is_gst_registered', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600"></div>
            </label>
          </div>

          {formData.is_gst_registered && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Store GSTIN Number</label>
              <input
                type="text"
                placeholder="09AAACG1234F1Z5"
                value={formData.gstin || ''}
                onChange={(e) => handleChange('gstin', e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono font-bold border border-slate-300 rounded-xl focus:outline-none"
              />
            </div>
          )}
        </div>

        {/* Printer & Receipt Card */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-slate-900 font-bold text-sm">
            <Printer className="w-4 h-4 text-emerald-600" />
            <span>Thermal Printer & Receipt Layout</span>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Default Printer Paper Format</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: '58mm', label: '58mm Thermal (Small Roll)' },
                { id: '80mm', label: '80mm Thermal (Standard)' },
                { id: 'a4', label: 'A4 Page Invoice' },
              ].map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleChange('printer_type', p.id)}
                  className={`p-3 text-xs font-bold rounded-xl border text-center transition-all ${
                    formData.printer_type === p.id
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Receipt Footer Message</label>
            <input
              type="text"
              value={formData.receipt_footer || ''}
              onChange={(e) => handleChange('receipt_footer', e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none"
            />
          </div>
        </div>

        {/* Language Selection Card */}
        <div className="bg-white rounded-2xl p-5 border border-slate-200 shadow-sm space-y-3">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100 text-slate-900 font-bold text-sm">
            <Languages className="w-4 h-4 text-emerald-600" />
            <span>Application Language (भाषा)</span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setLanguage('en');
                handleChange('language', 'en');
              }}
              className={`p-3 text-xs font-bold rounded-xl border text-center transition-all ${
                language === 'en'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => {
                setLanguage('hi');
                handleChange('language', 'hi');
              }}
              className={`p-3 text-xs font-bold rounded-xl border text-center transition-all ${
                language === 'hi'
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              हिंदी (Hindi)
            </button>
          </div>
        </div>

        {/* Save Button */}
        <button
          type="submit"
          className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2 active:scale-95 transition-all"
        >
          <Save className="w-4 h-4" />
          <span>Save Store Settings</span>
        </button>
      </form>

      {/* Database Management & Backup Card */}
      <div className="bg-slate-100 rounded-2xl p-5 border border-slate-200 space-y-3">
        <div className="flex items-center gap-2 text-slate-900 font-bold text-sm">
          <Database className="w-4 h-4 text-slate-600" />
          <span>Data Backup & Demo Store Reset</span>
        </div>
        <p className="text-xs text-slate-500">
          All data is securely saved in your browser's local IndexedDB. You can export a full JSON backup or re-seed initial Indian Kirana products at any time.
        </p>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleExportBackup}
            className="px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-sm transition-all"
          >
            <FileDown className="w-4 h-4 text-emerald-600" />
            <span>Export JSON Backup</span>
          </button>

          <button
            type="button"
            onClick={handleResetDemoData}
            className="px-3.5 py-2 bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all"
          >
            <RotateCcw className="w-4 h-4 text-amber-700" />
            <span>Reset Demo FMCG Data</span>
          </button>
        </div>
      </div>
    </div>
  );
}
