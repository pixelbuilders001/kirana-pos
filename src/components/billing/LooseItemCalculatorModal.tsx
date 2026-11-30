"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { Product } from '@/types';
import { X, Scale, IndianRupee, Sparkles, Check, ArrowRightLeft } from 'lucide-react';
import { formatCurrency } from '@/lib/formatters';

interface LooseItemCalculatorModalProps {
  isOpen: boolean;
  product: Product | null;
  initialQuantity?: number;
  initialRupees?: number;
  availableStock?: number;
  onClose: () => void;
  onConfirm: (product: Product, quantity: number, calculatedLinePrice: number) => void;
}

export function LooseItemCalculatorModal({
  isOpen,
  product,
  initialQuantity = 1,
  initialRupees,
  availableStock = 0,
  onClose,
  onConfirm,
}: LooseItemCalculatorModalProps) {
  // Input modes: 'amount' | 'weight'
  const [activeInput, setActiveInput] = useState<'amount' | 'weight'>('amount');
  const [amountStr, setAmountStr] = useState<string>('20');
  const [weightStr, setWeightStr] = useState<string>('');
  const [subUnit, setSubUnit] = useState<'kg' | 'g' | 'litre' | 'ml' | 'pcs'>('kg');

  const unitRate = product?.selling_price || 0;
  const baseUnit = product?.unit || 'kg';

  // Initialize sub-unit and initial values when product opens
  useEffect(() => {
    if (!product || !isOpen) return;

    if (baseUnit === 'kg') {
      setSubUnit('kg');
    } else if (baseUnit === 'litre') {
      setSubUnit('litre');
    } else {
      setSubUnit('pcs');
    }

    if (initialRupees && initialRupees > 0) {
      setAmountStr(String(initialRupees));
      if (unitRate > 0) {
        const calculatedQty = Number((initialRupees / unitRate).toFixed(3));
        setWeightStr(String(calculatedQty));
      }
      setActiveInput('amount');
    } else if (initialQuantity && initialQuantity > 0 && initialQuantity !== 1) {
      const initialPrice = Number((initialQuantity * unitRate).toFixed(2));
      setAmountStr(String(initialPrice));
      setWeightStr(String(initialQuantity));
      setActiveInput('weight');
    } else {
      // Default to ₹20 as a typical kirana loose request (e.g. ₹20 Daal)
      setAmountStr('20');
      if (unitRate > 0) {
        const calculatedQty = Number((20 / unitRate).toFixed(3));
        setWeightStr(String(calculatedQty));
      }
      setActiveInput('amount');
    }
  }, [product, isOpen, initialQuantity, initialRupees, unitRate, baseUnit]);

  // Handle Amount Input Change -> Calculates Weight
  const handleAmountChange = (val: string) => {
    setAmountStr(val);
    setActiveInput('amount');
    const amt = parseFloat(val);
    if (!isNaN(amt) && amt >= 0 && unitRate > 0) {
      const rawQty = amt / unitRate;
      if (subUnit === 'g') {
        setWeightStr(String(Math.round(rawQty * 1000 * 10) / 10));
      } else if (subUnit === 'ml') {
        setWeightStr(String(Math.round(rawQty * 1000 * 10) / 10));
      } else {
        setWeightStr(String(Number(rawQty.toFixed(3))));
      }
    } else {
      setWeightStr('');
    }
  };

  // Handle Weight Input Change -> Calculates Amount
  const handleWeightChange = (val: string) => {
    setWeightStr(val);
    setActiveInput('weight');
    const w = parseFloat(val);
    if (!isNaN(w) && w >= 0 && unitRate > 0) {
      let multiplier = w;
      if (subUnit === 'g' || subUnit === 'ml') {
        multiplier = w / 1000;
      }
      const calculatedAmt = Number((multiplier * unitRate).toFixed(2));
      setAmountStr(String(calculatedAmt));
    } else {
      setAmountStr('');
    }
  };

  // Switch Sub-Unit (e.g. kg <-> grams)
  const handleSubUnitToggle = (newSubUnit: 'kg' | 'g' | 'litre' | 'ml' | 'pcs') => {
    if (newSubUnit === subUnit) return;
    const currentWeight = parseFloat(weightStr);
    if (!isNaN(currentWeight)) {
      if (subUnit === 'kg' && newSubUnit === 'g') {
        setWeightStr(String(Math.round(currentWeight * 1000)));
      } else if (subUnit === 'g' && newSubUnit === 'kg') {
        setWeightStr(String(Number((currentWeight / 1000).toFixed(3))));
      } else if (subUnit === 'litre' && newSubUnit === 'ml') {
        setWeightStr(String(Math.round(currentWeight * 1000)));
      } else if (subUnit === 'ml' && newSubUnit === 'litre') {
        setWeightStr(String(Number((currentWeight / 1000).toFixed(3))));
      }
    }
    setSubUnit(newSubUnit);
  };

  // Standard Normalized Final Values
  const { finalQuantity, finalAmount, displayWeightText } = useMemo(() => {
    let qty = 0;
    let amt = 0;

    const parsedAmt = parseFloat(amountStr);
    const parsedWeight = parseFloat(weightStr);

    if (activeInput === 'amount') {
      amt = isNaN(parsedAmt) ? 0 : Math.max(0, parsedAmt);
      qty = unitRate > 0 ? amt / unitRate : 0;
    } else {
      let rawWeight = isNaN(parsedWeight) ? 0 : Math.max(0, parsedWeight);
      if (subUnit === 'g' || subUnit === 'ml') {
        qty = rawWeight / 1000;
      } else {
        qty = rawWeight;
      }
      amt = Number((qty * unitRate).toFixed(2));
    }

    // Format human-readable weight
    let weightText = '';
    if (baseUnit === 'kg') {
      const grams = Math.round(qty * 1000);
      if (qty < 1) {
        weightText = `${grams} grams (${Number(qty.toFixed(3))} kg)`;
      } else {
        weightText = `${Number(qty.toFixed(3))} kg (${grams}g)`;
      }
    } else if (baseUnit === 'litre') {
      const ml = Math.round(qty * 1000);
      weightText = `${Number(qty.toFixed(3))} L (${ml} ml)`;
    } else {
      weightText = `${Number(qty.toFixed(2))} ${baseUnit}`;
    }

    return {
      finalQuantity: Number(qty.toFixed(4)),
      finalAmount: Number(amt.toFixed(2)),
      displayWeightText: weightText,
    };
  }, [amountStr, weightStr, activeInput, unitRate, subUnit, baseUnit]);

  // Amount Presets
  const amountPresets = [10, 20, 30, 50, 100, 200, 500];

  // Weight Presets
  const weightPresets = useMemo(() => {
    if (baseUnit === 'kg') {
      return [
        { label: '50g', val: '50', unit: 'g' as const },
        { label: '100g', val: '100', unit: 'g' as const },
        { label: '250g (Pao)', val: '250', unit: 'g' as const },
        { label: '500g (Aadha Kilo)', val: '500', unit: 'g' as const },
        { label: '1 kg', val: '1', unit: 'kg' as const },
        { label: '2 kg', val: '2', unit: 'kg' as const },
        { label: '5 kg', val: '5', unit: 'kg' as const },
      ];
    } else if (baseUnit === 'pcs') {
      return [
        { label: '1 pc', val: '1', unit: 'pcs' as const },
        { label: '2 pcs', val: '2', unit: 'pcs' as const },
        { label: '4 pcs', val: '4', unit: 'pcs' as const },
        { label: '6 pcs (Half Dozen)', val: '6', unit: 'pcs' as const },
        { label: '12 pcs (1 Dozen)', val: '12', unit: 'pcs' as const },
        { label: '30 pcs (Tray)', val: '30', unit: 'pcs' as const },
      ];
    } else {
      return [
        { label: '250 ml', val: '250', unit: 'ml' as const },
        { label: '500 ml', val: '500', unit: 'ml' as const },
        { label: '1 Litre', val: '1', unit: 'litre' as const },
        { label: '2 Litres', val: '2', unit: 'litre' as const },
        { label: '5 Litres', val: '5', unit: 'litre' as const },
      ];
    }
  }, [baseUnit]);

  if (!isOpen || !product) return null;

  const handleConfirm = () => {
    if (finalQuantity <= 0 || finalAmount <= 0) return;
    onConfirm(product, finalQuantity, finalAmount);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-white rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-emerald-600 to-teal-700 text-white p-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/20 flex items-center justify-center">
              <Scale className="w-5 h-5 text-white" />
            </div>
            <div>
              <h3 className="font-bold text-base leading-tight">{product.name}</h3>
              <p className="text-xs text-emerald-100 flex items-center gap-2 mt-0.5">
                <span>Rate: <strong className="font-mono text-white">₹{unitRate.toFixed(2)}</strong> / {baseUnit}</span>
                {availableStock > 0 && (
                  <span className="bg-emerald-800/60 px-2 py-0.5 rounded-full text-[10px]">
                    Stock: {availableStock} {baseUnit}
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Quick Helper Banner */}
          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 flex items-center gap-2.5 text-xs text-emerald-800">
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
            <p>
              Enter <strong>Rupees (₹)</strong> OR <strong>Weight/Quantity</strong> — both calculate automatically vice versa!
            </p>
          </div>

          {/* DUAL CALCULATOR INPUTS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Input 1: Amount in Rupees */}
            <div
              onClick={() => setActiveInput('amount')}
              className={`p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${
                activeInput === 'amount'
                  ? 'border-emerald-600 bg-emerald-50/40 ring-2 ring-emerald-500/20'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                  <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Amount (रुपये)</span>
                </label>
                {activeInput === 'amount' && (
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
                    Active
                  </span>
                )}
              </div>

              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-base">
                  ₹
                </span>
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder="e.g. 20"
                  value={amountStr}
                  onChange={(e) => handleAmountChange(e.target.value)}
                  onFocus={() => setActiveInput('amount')}
                  className="w-full pl-8 pr-3 py-2.5 text-xl font-bold font-mono text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                />
              </div>

              {/* Quick Amount Chips */}
              <div className="mt-2.5 flex flex-wrap gap-1">
                {amountPresets.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleAmountChange(String(amt));
                    }}
                    className={`px-2 py-1 rounded-lg text-xs font-semibold transition-all ${
                      amountStr === String(amt)
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    ₹{amt}
                  </button>
                ))}
              </div>
            </div>

            {/* Input 2: Weight / Quantity */}
            <div
              onClick={() => setActiveInput('weight')}
              className={`p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${
                activeInput === 'weight'
                  ? 'border-emerald-600 bg-emerald-50/40 ring-2 ring-emerald-500/20'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1">
                  <Scale className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Weight / Qty (मात्रा)</span>
                </label>

                {/* Sub-unit toggle buttons (e.g. kg / grams) */}
                {baseUnit === 'kg' && (
                  <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSubUnitToggle('kg');
                      }}
                      className={`px-1.5 py-0.5 rounded ${
                        subUnit === 'kg' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      kg
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSubUnitToggle('g');
                      }}
                      className={`px-1.5 py-0.5 rounded ${
                        subUnit === 'g' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      grams
                    </button>
                  </div>
                )}

                {baseUnit === 'litre' && (
                  <div className="flex items-center bg-slate-100 p-0.5 rounded-lg text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSubUnitToggle('litre');
                      }}
                      className={`px-1.5 py-0.5 rounded ${
                        subUnit === 'litre' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      L
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSubUnitToggle('ml');
                      }}
                      className={`px-1.5 py-0.5 rounded ${
                        subUnit === 'ml' ? 'bg-white text-emerald-700 shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      ml
                    </button>
                  </div>
                )}
              </div>

              <div className="relative">
                <input
                  type="number"
                  step="any"
                  min="0"
                  placeholder={subUnit === 'g' ? "e.g. 250" : "e.g. 0.35"}
                  value={weightStr}
                  onChange={(e) => handleWeightChange(e.target.value)}
                  onFocus={() => setActiveInput('weight')}
                  className="w-full pl-3 pr-12 py-2.5 text-xl font-bold font-mono text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs uppercase">
                  {subUnit}
                </span>
              </div>

              {/* Quick Weight Chips */}
              <div className="mt-2.5 flex flex-wrap gap-1">
                {weightPresets.map((wp) => (
                  <button
                    key={wp.label}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSubUnit(wp.unit);
                      handleWeightChange(wp.val);
                    }}
                    className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
                  >
                    {wp.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* REAL-TIME CONVERSION SUMMARY BOX */}
          <div className="bg-slate-900 text-white rounded-2xl p-4 shadow-md flex items-center justify-between">
            <div>
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Bill Calculation
              </p>
              <p className="text-sm font-bold text-emerald-400 mt-0.5 flex items-center gap-1">
                <span>{displayWeightText || '0 kg'}</span>
                <ArrowRightLeft className="w-3.5 h-3.5 text-slate-500 inline" />
                <span className="text-white font-mono">{formatCurrency(finalAmount)}</span>
              </p>
            </div>

            <div className="text-right">
              <span className="text-[10px] text-slate-400 block">Line Total</span>
              <span className="text-2xl font-black text-white font-mono">
                {formatCurrency(finalAmount)}
              </span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold text-xs hover:bg-slate-100 transition-colors"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleConfirm}
            disabled={finalQuantity <= 0 || finalAmount <= 0}
            className="flex-1 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-sm font-bold shadow-md shadow-emerald-600/20 active:scale-95 transition-all flex items-center justify-center gap-2"
          >
            <Check className="w-4 h-4" />
            <span>Add to Cart ({formatCurrency(finalAmount)})</span>
          </button>
        </div>
      </div>
    </div>
  );
}
