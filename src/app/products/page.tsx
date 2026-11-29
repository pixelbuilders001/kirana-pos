"use client";

import React, { useState, useMemo } from 'react';
import {
  Package,
  Plus,
  Search,
  Filter,
  Edit,
  Barcode as BarcodeIcon,
  Trash2,
  Check,
  X,
  Layers,
  ArrowUpDown,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n/context';
import { formatCurrency } from '@/lib/formatters';
import { db } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { Product, ProductUnit } from '@/types';
import { defaultCategories } from '@/lib/db/seedData';

export default function ProductsPage() {
  const { t } = useLanguage();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState(defaultCategories[0]);
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [mrp, setMrp] = useState('');
  const [unit, setUnit] = useState<ProductUnit>('pcs');
  const [gstRate, setGstRate] = useState<number>(0);
  const [hsnCode, setHsnCode] = useState('');
  const [openingStock, setOpeningStock] = useState('20');
  const [minStock, setMinStock] = useState('5');
  const [formError, setFormError] = useState<string | null>(null);

  const products = useLiveQuery(() => db.products.toArray()) || [];
  const barcodes = useLiveQuery(() => db.product_barcodes.toArray()) || [];
  const inventory = useLiveQuery(() => db.inventory.toArray()) || [];

  // Map barcodes to product_id
  const barcodeMap = useMemo(() => {
    const map = new Map<number, string[]>();
    for (const b of barcodes) {
      const list = map.get(b.product_id) || [];
      list.push(b.barcode);
      map.set(b.product_id, list);
    }
    return map;
  }, [barcodes]);

  // Map stock to product_id
  const stockMap = useMemo(() => {
    const map = new Map<number, number>();
    for (const inv of inventory) {
      map.set(inv.product_id, inv.quantity);
    }
    return map;
  }, [inventory]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCategory = selectedCategory === 'all' || p.category === selectedCategory;
      const q = searchQuery.toLowerCase().trim();
      const pBarcodes = barcodeMap.get(p.id!) || [];
      const matchesSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.brand && p.brand.toLowerCase().includes(q)) ||
        (p.sku && p.sku.toLowerCase().includes(q)) ||
        pBarcodes.some((b) => b.toLowerCase().includes(q));
      return matchesCategory && matchesSearch;
    });
  }, [products, selectedCategory, searchQuery, barcodeMap]);

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setName('');
    setBrand('');
    setCategory(defaultCategories[0]);
    setSku('');
    setBarcode('');
    setPurchasePrice('');
    setSellingPrice('');
    setMrp('');
    setUnit('pcs');
    setGstRate(0);
    setHsnCode('');
    setOpeningStock('20');
    setMinStock('5');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (p: Product) => {
    setEditingProduct(p);
    setName(p.name);
    setBrand(p.brand || '');
    setCategory(p.category);
    setSku(p.sku || '');
    const pBarcodes = barcodeMap.get(p.id!) || [];
    setBarcode(pBarcodes.join(', '));
    setPurchasePrice(p.purchase_price.toString());
    setSellingPrice(p.selling_price.toString());
    setMrp(p.mrp ? p.mrp.toString() : '');
    setUnit(p.unit);
    setGstRate(p.gst_rate || 0);
    setHsnCode(p.hsn_code || '');
    const stock = stockMap.get(p.id!) ?? 0;
    setOpeningStock(stock.toString());
    setMinStock(p.min_stock ? p.min_stock.toString() : '5');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Please enter product name');
      return;
    }
    const sellPrice = parseFloat(sellingPrice);
    if (isNaN(sellPrice) || sellPrice <= 0) {
      setFormError('Please enter a valid selling price');
      return;
    }
    const costPrice = parseFloat(purchasePrice) || sellPrice * 0.85;
    const mrpVal = parseFloat(mrp) || sellPrice;
    const minStockVal = parseInt(minStock, 10) || 5;
    const now = new Date().toISOString();

    try {
      if (editingProduct) {
        // Update product
        await db.products.update(editingProduct.id!, {
          name: name.trim(),
          brand: brand.trim() || undefined,
          category,
          sku: sku.trim() || undefined,
          purchase_price: costPrice,
          selling_price: sellPrice,
          mrp: mrpVal,
          gst_rate: gstRate,
          hsn_code: hsnCode.trim() || undefined,
          unit,
          min_stock: minStockVal,
          updated_at: now,
        });

        // Update primary barcode if provided
        if (barcode.trim()) {
          const firstCode = barcode.split(',')[0].trim();
          const existingBarcodes = await db.product_barcodes.where('product_id').equals(editingProduct.id!).toArray();
          if (existingBarcodes.length > 0) {
            await db.product_barcodes.update(existingBarcodes[0].id!, { barcode: firstCode });
          } else {
            await db.product_barcodes.add({
              product_id: editingProduct.id!,
              barcode: firstCode,
              is_primary: true,
              created_at: now,
            });
          }
        }
      } else {
        // Create new product
        const initialStockQty = parseInt(openingStock, 10) || 0;
        const productId = await db.products.add({
          name: name.trim(),
          brand: brand.trim() || undefined,
          category,
          sku: sku.trim() || undefined,
          purchase_price: costPrice,
          selling_price: sellPrice,
          mrp: mrpVal,
          gst_rate: gstRate,
          hsn_code: hsnCode.trim() || undefined,
          unit,
          track_stock: true,
          min_stock: minStockVal,
          is_active: true,
          created_at: now,
          updated_at: now,
        });

        if (barcode.trim()) {
          const codes = barcode.split(',').map((c) => c.trim()).filter(Boolean);
          for (let i = 0; i < codes.length; i++) {
            await db.product_barcodes.add({
              product_id: productId,
              barcode: codes[i],
              is_primary: i === 0,
              created_at: now,
            });
          }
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
          reason: 'Initial opening stock',
          created_at: now,
        });
      }

      setIsModalOpen(false);
    } catch (err) {
      console.error(err);
      setFormError('Failed to save product. Please try again.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-black text-slate-900 tracking-tight">{t.navProducts}</h2>
          <p className="text-xs text-slate-500">Manage catalogue, barcodes, selling prices and purchase costs</p>
        </div>
        <button
          onClick={handleOpenAdd}
          className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-md shadow-emerald-600/20 active:scale-95 transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{t.addProduct}</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            placeholder="Search by name, brand, SKU or barcode..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
          />
        </div>

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
        >
          <option value="all">All Categories ({products.length})</option>
          {defaultCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      {/* Products Table / Cards */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-500">
          <span>Found {filteredProducts.length} items</span>
        </div>

        <div className="divide-y divide-slate-100 max-h-[600px] overflow-y-auto">
          {filteredProducts.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs">
              No products found matching your search.
            </div>
          ) : (
            filteredProducts.map((p) => {
              const stock = stockMap.get(p.id!) ?? 0;
              const pBarcodes = barcodeMap.get(p.id!) || [];

              return (
                <div
                  key={p.id}
                  className="p-3.5 sm:p-4 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs sm:text-sm font-bold text-slate-900">{p.name}</span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                        {p.category}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      {p.brand && <span>Brand: <strong className="text-slate-700">{p.brand}</strong></span>}
                      {p.sku && <span>SKU: <strong className="text-slate-700">{p.sku}</strong></span>}
                      {pBarcodes.length > 0 && (
                        <span className="flex items-center gap-1 font-mono text-[11px] text-emerald-800 bg-emerald-50 px-1.5 py-0.5 rounded">
                          <BarcodeIcon className="w-3 h-3" />
                          {pBarcodes[0]}
                        </span>
                      )}
                      <span>GST: <strong>{p.gst_rate}%</strong></span>
                    </div>
                  </div>

                  {/* Financial & Stock Details */}
                  <div className="flex items-center justify-between sm:justify-end gap-5 shrink-0 pt-2 sm:pt-0 border-t sm:border-0 border-slate-100">
                    <div className="text-left sm:text-right">
                      <p className="text-sm font-black text-emerald-700">
                        {formatCurrency(p.selling_price)}
                        <span className="text-xs text-slate-400 font-normal"> / {p.unit}</span>
                      </p>
                      <p className="text-[10px] text-slate-400">
                        Cost: {formatCurrency(p.purchase_price)} {p.mrp ? `• MRP: ${formatCurrency(p.mrp)}` : ''}
                      </p>
                    </div>

                    <div className="text-center sm:text-right min-w-[70px]">
                      <span
                        className={`text-xs font-bold px-2 py-1 rounded-lg ${
                          stock <= 0
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : stock <= (p.min_stock || 5)
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {stock} {p.unit}
                      </span>
                    </div>

                    <button
                      onClick={() => handleOpenEdit(p)}
                      className="p-2 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors"
                      title="Edit Product"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Add / Edit Product Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl w-full max-w-xl shadow-2xl border border-slate-200 overflow-hidden my-6">
            <div className="bg-emerald-700 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5" />
                <h3 className="font-bold text-base">
                  {editingProduct ? 'Edit Product Details' : 'Add New Product to Store'}
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {formError && (
                <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl">
                  {formError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Product Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Parle-G 800g"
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
                    placeholder="e.g. Parle"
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

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Barcode (EAN-13)</label>
                  <input
                    type="text"
                    placeholder="e.g. 8901063012543"
                    value={barcode}
                    onChange={(e) => setBarcode(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">SKU Code</label>
                  <input
                    type="text"
                    placeholder="e.g. PAR-G-800"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Selling Price (₹) *</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={sellingPrice}
                    onChange={(e) => {
                      setSellingPrice(e.target.value);
                      if (!mrp) setMrp(e.target.value);
                    }}
                    className="w-full px-3 py-2 text-sm font-bold text-emerald-700 border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Purchase Cost (₹)</label>
                  <input
                    type="number"
                    step="0.5"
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
                    value={mrp}
                    onChange={(e) => setMrp(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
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
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Min Stock Alert</label>
                  <input
                    type="number"
                    value={minStock}
                    onChange={(e) => setMinStock(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {!editingProduct && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Opening Stock Quantity</label>
                  <input
                    type="number"
                    value={openingStock}
                    onChange={(e) => setOpeningStock(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              )}

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 text-slate-700 text-xs font-semibold rounded-xl hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-md shadow-emerald-600/20 transition-all"
                >
                  {editingProduct ? 'Save Changes' : 'Create Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
