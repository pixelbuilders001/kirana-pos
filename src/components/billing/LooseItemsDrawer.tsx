"use client";

import React, { useState, useMemo } from 'react';
import { Product } from '@/types';
import { X, Search, Scale, Sparkles, Plus, AlertCircle, ShoppingBag, Zap } from 'lucide-react';
import { formatCurrency } from '@/lib/formatters';

interface LooseItemsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  products: Product[];
  stockMap: Map<number | string, number>;
  onSelectProduct: (product: Product, prefilledRupees?: number, prefilledQty?: number) => void;
}

export function LooseItemsDrawer({
  isOpen,
  onClose,
  products,
  stockMap,
  onSelectProduct,
}: LooseItemsDrawerProps) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');

  // Filter products that are loose / weighable or unbarcoded from real database
  const looseProducts = useMemo(() => {
    return products.filter((p) => {
      const isLooseUnit = ['kg', 'g', 'litre', 'ml'].includes(p.unit);
      const isLooseKeyword =
        p.name.toLowerCase().includes('loose') ||
        p.name.toLowerCase().includes('daal') ||
        p.name.toLowerCase().includes('dal') ||
        p.name.toLowerCase().includes('rice') ||
        p.name.toLowerCase().includes('egg') ||
        p.name.toLowerCase().includes('sugar') ||
        p.name.toLowerCase().includes('atta') ||
        p.name.toLowerCase().includes('paneer') ||
        p.name.toLowerCase().includes('jeera') ||
        p.name.toLowerCase().includes('oil') ||
        p.category === 'Dal & Pulses' ||
        p.category === 'Rice & Grains' ||
        p.brand?.toLowerCase() === 'loose';
      return isLooseUnit || isLooseKeyword;
    });
  }, [products]);

  // Categories list
  const categories = useMemo(() => {
    const set = new Set<string>();
    looseProducts.forEach((p) => set.add(p.category));
    return ['All', ...Array.from(set)];
  }, [looseProducts]);

  // Filtered by search and category
  const filteredProducts = useMemo(() => {
    return looseProducts.filter((p) => {
      const matchCat = selectedCategory === 'All' || p.category === selectedCategory;
      const matchSearch =
        !search.trim() ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.category.toLowerCase().includes(search.toLowerCase());
      return matchCat && matchSearch;
    });
  }, [looseProducts, selectedCategory, search]);

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-end ${
        isOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
      }`}
      style={{
        transition: isOpen ? 'visibility 0s ease' : 'visibility 0s ease 320ms',
      }}
      aria-hidden={!isOpen}
    >
      {/* Backdrop with smooth fade */}
      <div
        onClick={onClose}
        className={`fixed inset-0 bg-black/70 backdrop-blur-xs transition-opacity duration-300 ease-out ${
          isOpen ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      />

      {/* Drawer Panel with smooth slide-in from right */}
      <div
        className={`bg-white w-full max-w-md h-full shadow-2xl flex flex-col z-10 transition-transform duration-300 ease-out transform ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        style={{
          transitionTimingFunction: 'cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Drawer Header */}
        <div className="bg-slate-900 text-white p-4 flex items-center justify-between border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-sm">Loose & Weighable Items (खुला सामान)</h3>
              <p className="text-[11px] text-slate-400">Tap item to calculate by weight or ₹ amount</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Instant Test Presets Strip */}
        <div className="p-2.5 bg-amber-50/80 border-b border-amber-200/60">
          <div className="flex items-center gap-1.5 mb-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-600" />
            <span className="text-[11px] font-bold text-amber-900 uppercase tracking-wide">
              Quick Test Presets (तुरंत टेस्ट करें)
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {/* Quick Test 1: ₹20 Toor Dal */}
            <button
              type="button"
              onClick={() => {
                const item = looseProducts.find((p) => p.name.includes("Toor")) || looseProducts[0];
                onSelectProduct(item, 20); // prefilled with ₹20
                onClose();
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white text-emerald-800 border border-emerald-300 shadow-xs hover:bg-emerald-50 whitespace-nowrap active:scale-95 transition-all"
            >
              🌾 ₹20 Toor Dal (₹234/kg)
            </button>

            {/* Quick Test 2: 12 Farm Eggs */}
            <button
              type="button"
              onClick={() => {
                const item = looseProducts.find((p) => p.name.includes("Egg")) || looseProducts[1];
                onSelectProduct(item, undefined, 12); // prefilled with 12 pcs
                onClose();
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white text-amber-900 border border-amber-300 shadow-xs hover:bg-amber-50 whitespace-nowrap active:scale-95 transition-all"
            >
              🥚 12 Eggs (₹7/pc = ₹84)
            </button>

            {/* Quick Test 3: 250g Paneer */}
            <button
              type="button"
              onClick={() => {
                const item = looseProducts.find((p) => p.name.includes("Paneer")) || looseProducts[0];
                onSelectProduct(item, undefined, 0.25); // 250g = 0.25kg
                onClose();
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white text-slate-800 border border-slate-300 shadow-xs hover:bg-slate-50 whitespace-nowrap active:scale-95 transition-all"
            >
              🧀 250g Paneer (₹95)
            </button>

            {/* Quick Test 4: ₹50 Sugar */}
            <button
              type="button"
              onClick={() => {
                const item = looseProducts.find((p) => p.name.includes("Sugar")) || looseProducts[0];
                onSelectProduct(item, 50); // ₹50
                onClose();
              }}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white text-teal-800 border border-teal-300 shadow-xs hover:bg-teal-50 whitespace-nowrap active:scale-95 transition-all"
            >
              🍚 ₹50 Sugar (1.11kg)
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="p-3 border-b border-slate-100 bg-slate-50/50">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              placeholder="Search daal, rice, sugar, eggs, oil, paneer..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-xs"
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2.5 text-slate-400 hover:text-slate-600 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Category Filter Pills */}
          {categories.length > 2 && (
            <div className="flex items-center gap-1.5 mt-2 overflow-x-auto pb-1 scrollbar-none">
              {categories.map((cat) => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition-all ${
                    selectedCategory === cat
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Items List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2">
          {filteredProducts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
              <ShoppingBag className="w-10 h-10 text-slate-300 mb-2" />
              <p className="text-sm font-bold text-slate-700">No loose items found</p>
              <p className="text-xs text-slate-500 mt-1">Try another search or add loose items in Products.</p>
            </div>
          ) : (
            filteredProducts.map((p) => {
              const stock = p.id ? stockMap.get(p.id) ?? 50 : 50;
              return (
                <div
                  key={p.id || p.name}
                  onClick={() => {
                    onSelectProduct(p);
                    onClose();
                  }}
                  className="p-3 hover:bg-emerald-50/70 rounded-xl cursor-pointer transition-all flex items-center justify-between gap-3 group"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs font-bold text-slate-800 truncate group-hover:text-emerald-700">
                        {p.name}
                      </p>
                      <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded uppercase font-semibold">
                        {p.unit}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {p.category} • Stock:{' '}
                      <span
                        className={
                          stock > 5 ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-bold'
                        }
                      >
                        {stock} {p.unit}
                      </span>
                    </p>
                  </div>

                  <div className="text-right flex items-center gap-2">
                    <div>
                      <p className="text-sm font-black text-emerald-700 font-mono">
                        {formatCurrency(p.selling_price)}
                      </p>
                      <p className="text-[10px] text-slate-400">per {p.unit}</p>
                    </div>
                    <button
                      type="button"
                      className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-all shadow-xs"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer info */}
        <div className="p-3 bg-slate-50 border-t border-slate-200 text-center text-xs text-slate-500 flex items-center justify-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
          <span>Click any item to open Amount ⟷ Weight Calculator</span>
        </div>
      </div>
    </div>
  );
}
