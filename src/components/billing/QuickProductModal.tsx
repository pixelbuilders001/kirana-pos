"use client";

import React, { useState } from 'react';
import { X, Sparkles, Check, PackagePlus } from 'lucide-react';
import { defaultCategories } from '@/lib/db/seedData';
import { db } from '@/lib/db';
import { ProductUnit } from '@/types';

interface QuickProductModalProps {
  isOpen: boolean;
  prefilledBarcode: string;
  onClose: () => void;
  onProductCreated: (productData: {
    product: any;
    barcode: string;
    currentStock: number;
  }) => void;
}

export function QuickProductModal({
  isOpen,
  prefilledBarcode,
  onClose,
  onProductCreated,
}: QuickProductModalProps) {
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState(defaultCategories[0]);
  const [sellingPrice, setSellingPrice] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [mrp, setMrp] = useState('');
  const [openingStock, setOpeningStock] = useState('20');
  const [unit, setUnit] = useState<ProductUnit>('pcs');
  const [gstRate, setGstRate] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter product name');
      return;
    }
    const sellPrice = parseFloat(sellingPrice);
    if (isNaN(sellPrice) || sellPrice <= 0) {
      setError('Please enter a valid selling price');
      return;
    }

    const costPrice = parseFloat(purchasePrice) || sellPrice * 0.85;
    const initialStockQty = parseInt(openingStock, 10) || 0;
    const mrpVal = parseFloat(mrp) || sellPrice;

    setIsSubmitting(true);
    setError(null);

    try {
      // Check if barcode already registered
      if (prefilledBarcode) {
        const existing = await db.product_barcodes.where('barcode').equals(prefilledBarcode.trim()).first();
        if (existing) {
          setError('This barcode is already mapped to an existing product.');
          setIsSubmitting(false);
          return;
        }
      }

      const now = new Date().toISOString();
      const productId = await db.products.add({
        name: name.trim(),
        brand: brand.trim() || undefined,
        category,
        purchase_price: costPrice,
        selling_price: sellPrice,
        mrp: mrpVal,
        gst_rate: gstRate,
        unit,
        track_stock: true,
        min_stock: 5,
        is_active: true,
        created_at: now,
        updated_at: now,
      });

      if (prefilledBarcode) {
        await db.product_barcodes.add({
          product_id: productId,
          barcode: prefilledBarcode.trim(),
          is_primary: true,
          created_at: now,
        });
      }

      await db.inventory.add({
        product_id: productId,
        quantity: initialStockQty,
        updated_at: now,
      });

      await db.stock_movements.add({
        product_id: productId,
        movement_type: 'adjustment',
        quantity_change: initialStockQty,
        balance_after: initialStockQty,
        reason: 'New product quick registration',
        created_at: now,
      });

      const product = await db.products.get(productId);

      onProductCreated({
        product,
        barcode: prefilledBarcode.trim(),
        currentStock: initialStockQty,
      });
      onClose();
    } catch (err) {
      console.error(err);
      setError('Failed to create product. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-200 overflow-hidden my-6">
        <div className="bg-gradient-to-r from-emerald-600 to-teal-600 text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PackagePlus className="w-5 h-5" />
            <div>
              <h3 className="font-bold text-base">Register New Barcode</h3>
              <p className="text-xs text-emerald-100">Scanned barcode is not yet in your catalogue</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg text-emerald-100 hover:text-white hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl">
              {error}
            </div>
          )}

          {/* Barcode badge */}
          <div className="flex items-center justify-between bg-slate-50 p-2.5 rounded-xl border border-slate-200">
            <span className="text-xs font-semibold text-slate-500">Scanned Barcode</span>
            <code className="text-xs font-mono font-bold text-emerald-700 bg-white px-2 py-1 rounded border border-slate-200">
              {prefilledBarcode || 'No Barcode'}
            </code>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Product Name *
            </label>
            <input
              type="text"
              required
              autoFocus
              placeholder="e.g., Kurkure Masala Munch 90g"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Brand</label>
              <input
                type="text"
                placeholder="e.g., PepsiCo"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
              >
                {defaultCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Selling Price (₹) *</label>
              <input
                type="number"
                step="0.5"
                required
                placeholder="20"
                value={sellingPrice}
                onChange={(e) => {
                  setSellingPrice(e.target.value);
                  if (!mrp) setMrp(e.target.value);
                  if (!purchasePrice) {
                    const est = parseFloat(e.target.value) * 0.85;
                    setPurchasePrice(isNaN(est) ? '' : est.toFixed(1));
                  }
                }}
                className="w-full px-3 py-2 text-sm font-bold text-emerald-700 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Cost (₹)</label>
              <input
                type="number"
                step="0.5"
                placeholder="17"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">MRP (₹)</label>
              <input
                type="number"
                step="0.5"
                placeholder="20"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Opening Stock</label>
              <input
                type="number"
                value={openingStock}
                onChange={(e) => setOpeningStock(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as ProductUnit)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
              >
                <option value="pcs">pcs</option>
                <option value="packet">packet</option>
                <option value="kg">kg</option>
                <option value="g">g</option>
                <option value="litre">litre</option>
                <option value="ml">ml</option>
                <option value="box">box</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">GST Rate</label>
              <select
                value={gstRate}
                onChange={(e) => setGstRate(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none bg-white"
              >
                <option value={0}>0%</option>
                <option value={5}>5%</option>
                <option value={12}>12%</option>
                <option value={18}>18%</option>
                <option value={28}>28%</option>
              </select>
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-600/20 flex items-center gap-1.5 transition-all"
            >
              <Check className="w-4 h-4" />
              <span>Save & Add to Cart</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
