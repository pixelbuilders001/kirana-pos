"use client";

import React, { useState } from 'react';
import { Barcode, ChevronDown, ChevronUp, Sparkles } from 'lucide-react';

interface TestBarcodesDrawerProps {
  onSelectBarcode: (barcode: string) => void;
}

export function TestBarcodesDrawer({ onSelectBarcode }: TestBarcodesDrawerProps) {
  const [isOpen, setIsOpen] = useState(false);

  const testCodes = [
    { label: "Parle-G 800g", code: "8901063012543", price: "₹80" },
    { label: "Maggi Noodles 70g", code: "8901058852314", price: "₹14" },
    { label: "Tata Salt 1kg", code: "8901058000043", price: "₹28" },
    { label: "Aashirvaad Atta 5kg", code: "8901725181222", price: "₹245" },
    { label: "Fortune Sunlite 1L", code: "8906007281014", price: "₹135" },
    { label: "Amul Butter 100g", code: "8901262010052", price: "₹56" },
    { label: "Dettol Soap 75g", code: "8901396011017", price: "₹40" },
    { label: "Colgate Paste 150g", code: "8901314010528", price: "₹105" },
    { label: "Loose Basmati (kg)", code: "200000000001", price: "₹88" },
    { label: "Loose Toor Dal (kg)", code: "200000000002", price: "₹160" },
    { label: "✨ New Unregistered Item", code: "8909988776655", price: "Test Quick Add" },
  ];

  return (
    <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl overflow-hidden mb-3">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-emerald-900 hover:bg-emerald-100/50 transition-colors"
      >
        <div className="flex items-center gap-1.5">
          <Barcode className="w-4 h-4 text-emerald-700" />
          <span>Quick Barcode Simulator (Click to test instant scan)</span>
        </div>
        {isOpen ? <ChevronUp className="w-4 h-4 text-emerald-700" /> : <ChevronDown className="w-4 h-4 text-emerald-700" />}
      </button>

      {isOpen && (
        <div className="p-2.5 pt-0 border-t border-emerald-200/50 flex flex-wrap gap-1.5 max-h-48 overflow-y-auto">
          {testCodes.map((item) => (
            <button
              key={item.code}
              type="button"
              onClick={() => onSelectBarcode(item.code)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all active:scale-95 shadow-sm ${
                item.code.startsWith('89099')
                  ? 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200 font-bold'
                  : 'bg-white text-slate-800 border border-slate-200 hover:border-emerald-500 hover:text-emerald-700'
              }`}
            >
              <span>{item.label}</span>
              <span className="text-[10px] text-slate-400 font-mono">({item.price})</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
