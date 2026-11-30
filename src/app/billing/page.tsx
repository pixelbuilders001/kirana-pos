"use client";

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
  ScanBarcode,
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  Percent,
  CheckCircle2,
  X,
  User,
  Barcode as BarcodeIcon,
  Tag,
  AlertTriangle,
  Scale,
  ArrowLeft,
  Menu,
} from 'lucide-react';
import { useLanguage } from '@/lib/i18n/context';
import { useMobileNav } from '@/components/layout/NavContext';
import { formatCurrency, formatQuantity, generateInvoiceNumber } from '@/lib/formatters';
import { db, lookupProductByBarcode, processAtomicCheckout } from '@/lib/db';
import { useLiveQuery } from 'dexie-react-hooks';
import { Product, SaleItem, Sale, PaymentMethod } from '@/types';
import { sound } from '@/lib/sound';
import { CompactBarcodeScanner } from '@/components/billing/CompactBarcodeScanner';
import { QuickProductModal } from '@/components/billing/QuickProductModal';
import { CheckoutModal } from '@/components/billing/CheckoutModal';
import { ReceiptModal } from '@/components/billing/ReceiptModal';
import { LooseItemCalculatorModal } from '@/components/billing/LooseItemCalculatorModal';
import { LooseItemsDrawer } from '@/components/billing/LooseItemsDrawer';
import { syncSaleToSupabase, pullAllFromSupabase } from '@/lib/supabase/syncService';

interface CartLine {
  product: Product;
  quantity: number;
  barcode?: string;
  discount: number;
  availableStock: number;
}

export default function BillingPage() {
  const { t } = useLanguage();
  const { openMobileDrawer } = useMobileNav();
  const [billNumber, setBillNumber] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartLine[]>([]);
  const [billDiscount, setBillDiscount] = useState<number>(0);
  const [showDiscountInput, setShowDiscountInput] = useState(false);

  // Modals state
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [lastScannedProduct, setLastScannedProduct] = useState<{ name: string; price: number; barcode: string } | null>(null);
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [unknownBarcode, setUnknownBarcode] = useState('');
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);

  // Loose Items & Bidirectional Weight <-> Amount Calculator state
  const [isLooseDrawerOpen, setIsLooseDrawerOpen] = useState(false);
  const [isLooseCalculatorOpen, setIsLooseCalculatorOpen] = useState(false);
  const [selectedLooseProduct, setSelectedLooseProduct] = useState<Product | null>(null);
  const [calculatorInitialQty, setCalculatorInitialQty] = useState<number>(1);
  const [calculatorInitialRupees, setCalculatorInitialRupees] = useState<number | undefined>(undefined);
  const [editingCartIndex, setEditingCartIndex] = useState<number | null>(null);

  // Hardware Scanner buffer ref
  const scannerBufferRef = useRef<string>('');
  const scannerTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const cartEndRef = useRef<HTMLDivElement | null>(null);

  // Load all products, ensuring active ones are included regardless of boolean/number type
  const products = useLiveQuery(async () => {
    const all = await db.products.toArray();
    return all.filter((p) => p.is_active !== false);
  }) || [];
  const inventoryItems = useLiveQuery(() => db.inventory.toArray()) || [];
  const allBarcodes = useLiveQuery(() => db.product_barcodes.toArray()) || [];
  const settings = useLiveQuery(() => db.settings.toCollection().first());

  // Stock lookup map supporting both numeric and UUID string product IDs
  const stockMap = React.useMemo(() => {
    const map = new Map<number | string, number>();
    for (const inv of inventoryItems) {
      map.set(inv.product_id, inv.quantity);
      map.set(String(inv.product_id), inv.quantity);
    }
    return map;
  }, [inventoryItems]);

  // Barcode to product ID map for barcode searching
  const barcodeToProductIdMap = React.useMemo(() => {
    const map = new Map<string, number | string>();
    for (const b of allBarcodes) {
      if (b.barcode) {
        map.set(b.barcode.toLowerCase().trim(), b.product_id);
      }
    }
    return map;
  }, [allBarcodes]);

  useEffect(() => {
    setBillNumber(generateInvoiceNumber());
    // Fallback sync if products are empty on mount
    db.products.count().then((cnt) => {
      if (cnt === 0) {
        pullAllFromSupabase();
      }
    });
  }, []);

  // Auto-scroll cart to bottom when new items are added
  useEffect(() => {
    if (cart.length > 0 && cartEndRef.current) {
      cartEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [cart.length]);

  // Add product to cart helper (supports fractional quantities for loose items)
  const addProductToCart = useCallback((product: Product, barcode?: string, customQty?: number) => {
    sound.playSuccessBeep();
    setCart((prevCart) => {
      const existingIndex = prevCart.findIndex((item) => item.product.id === product.id);
      const stock = stockMap.get(product.id!) ?? 0;
      const qtyToAdd = customQty !== undefined ? customQty : 1;

      if (existingIndex > -1) {
        const updated = [...prevCart];
        const newQty = Number((updated[existingIndex].quantity + qtyToAdd).toFixed(4));
        updated[existingIndex] = {
          ...updated[existingIndex],
          quantity: newQty,
        };
        return updated;
      } else {
        return [
          ...prevCart,
          {
            product,
            quantity: Number(qtyToAdd.toFixed(4)),
            barcode: barcode || product.sku,
            discount: 0,
            availableStock: stock,
          },
        ];
      }
    });
  }, [stockMap]);

  // Open Loose Item Calculator
  const openCalculatorForProduct = useCallback((product: Product, cartIndex: number | null = null, prefilledRupees?: number, prefilledQty?: number) => {
    setSelectedLooseProduct(product);
    setEditingCartIndex(cartIndex);
    setCalculatorInitialRupees(prefilledRupees);
    if (prefilledQty !== undefined) {
      setCalculatorInitialQty(prefilledQty);
    } else if (cartIndex !== null && cart[cartIndex]) {
      setCalculatorInitialQty(cart[cartIndex].quantity);
    } else {
      setCalculatorInitialQty(1);
    }
    setIsLooseCalculatorOpen(true);
  }, [cart]);

  // Handle Calculator Confirm
  const handleCalculatorConfirm = useCallback((product: Product, quantity: number) => {
    sound.playSuccessBeep();
    if (editingCartIndex !== null && editingCartIndex >= 0) {
      setCart((prev) => {
        if (!prev[editingCartIndex]) return prev;
        const updated = [...prev];
        updated[editingCartIndex] = {
          ...updated[editingCartIndex],
          quantity: Number(quantity.toFixed(4)),
        };
        return updated;
      });
      setEditingCartIndex(null);
    } else {
      addProductToCart(product, undefined, quantity);
    }
  }, [editingCartIndex, addProductToCart]);

  // Handle barcode scanned from camera or external scanner
  const handleBarcodeScanned = useCallback(async (scannedCode: string) => {
    const code = scannedCode.trim();
    if (!code) return;

    try {
      const match = await lookupProductByBarcode(code);
      if (match) {
        setLastScannedProduct({
          name: match.product.name,
          price: match.product.selling_price,
          barcode: match.barcode || match.product.sku || code,
        });
        addProductToCart(match.product, match.barcode);
      } else {
        // Unknown barcode scanned
        sound.playErrorBuzz();
        setUnknownBarcode(code);
        setIsQuickAddOpen(true);
      }
    } catch (err) {
      console.error("Barcode lookup failed:", err);
    }
  }, [addProductToCart]);

  // Hardware scanner key-wedge listener
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input field
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
        return;
      }

      if (e.key === 'Enter') {
        if (scannerBufferRef.current.length >= 3) {
          const barcode = scannerBufferRef.current;
          scannerBufferRef.current = '';
          handleBarcodeScanned(barcode);
        }
        scannerBufferRef.current = '';
        return;
      }

      if (e.key.length === 1) {
        scannerBufferRef.current += e.key;

        if (scannerTimeoutRef.current) {
          clearTimeout(scannerTimeoutRef.current);
        }
        scannerTimeoutRef.current = setTimeout(() => {
          scannerBufferRef.current = '';
        }, 300); // 300ms window typical for hardware scanner
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleBarcodeScanned]);

  // Update item quantity (supports decimals e.g. 0.085 kg)
  const updateQuantity = (index: number, newQty: number) => {
    if (newQty <= 0) {
      removeItem(index);
      return;
    }
    setCart((prev) => {
      const updated = [...prev];
      updated[index] = {
        ...updated[index],
        quantity: Number(newQty.toFixed(4)),
      };
      return updated;
    });
  };

  // Remove item
  const removeItem = (index: number) => {
    setCart((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Clear cart
  const clearCart = () => {
    if (cart.length === 0) return;
    if (confirm("Clear all items from current cart?")) {
      setCart([]);
      setBillDiscount(0);
    }
  };

  // Subtotals and totals calculation
  const subtotal = cart.reduce(
    (acc, item) => acc + (item.product.selling_price * item.quantity - item.discount),
    0
  );

  const totalGST = cart.reduce((acc, item) => {
    const itemTotal = item.product.selling_price * item.quantity - item.discount;
    const rate = item.product.gst_rate || 0;
    if (rate > 0 && settings?.is_gst_registered) {
      // Calculate inclusive GST or standard tax
      const taxPart = (itemTotal * rate) / (100 + rate);
      return acc + taxPart;
    }
    return acc;
  }, 0);

  const grandTotal = Math.max(0, subtotal - billDiscount);

  // Filtered search results searching directly across IndexedDB products & barcodes
  const searchResults = React.useMemo(() => {
    if (!searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase().trim();
    
    // Find product IDs matching barcode
    const matchedBarcodeProductIds = new Set<string>();
    barcodeToProductIdMap.forEach((pid, code) => {
      if (code.includes(q)) {
        matchedBarcodeProductIds.add(String(pid));
      }
    });

    return products
      .filter((p) => {
        if (p.is_active === false) return false;
        const pIdStr = p.id !== undefined ? String(p.id) : '';
        const matchesName = p.name ? p.name.toLowerCase().includes(q) : false;
        const matchesSku = p.sku ? p.sku.toLowerCase().includes(q) : false;
        const matchesCat = p.category ? p.category.toLowerCase().includes(q) : false;
        const matchesBrand = p.brand ? p.brand.toLowerCase().includes(q) : false;
        const matchesBarcode = pIdStr ? matchedBarcodeProductIds.has(pIdStr) : false;
        return matchesName || matchesSku || matchesCat || matchesBrand || matchesBarcode;
      })
      .slice(0, 10);
  }, [products, searchQuery, barcodeToProductIdMap]);

  // Handle keyboard events in search bar (Enter to select first result or lookup barcode, Escape to clear)
  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (searchResults.length > 0) {
        const p = searchResults[0];
        const isLoose = ['kg', 'g', 'litre', 'ml'].includes(p.unit) || p.name.toLowerCase().includes('loose');
        if (isLoose) {
          openCalculatorForProduct(p);
        } else {
          addProductToCart(p);
        }
        setSearchQuery('');
      } else if (searchQuery.trim()) {
        const term = searchQuery.trim();
        lookupProductByBarcode(term).then((res) => {
          if (res) {
            addProductToCart(res.product, res.barcode);
            setSearchQuery('');
          } else {
            setUnknownBarcode(term);
            setIsQuickAddOpen(true);
          }
        });
      }
    } else if (e.key === 'Escape') {
      setSearchQuery('');
    }
  };

  // Complete checkout handler
  const handleFinalCheckout = async (checkoutData: {
    paymentMethod: PaymentMethod;
    amountReceived: number;
    changeReturned: number;
    customerId?: number | string;
    customerName?: string;
    customerPhone?: string;
    paymentReference?: string;
  }) => {
    if (cart.length === 0) return;

    const idempotencyKey = `PAY-${billNumber}-${Date.now()}`;
    const now = new Date().toISOString();

    const saleItems: SaleItem[] = cart.map((line) => {
      const lineTotal = line.product.selling_price * line.quantity - line.discount;
      const unitCost = line.product.purchase_price || line.product.selling_price * 0.8;
      const lineCost = unitCost * line.quantity;
      const lineProfit = lineTotal - lineCost;
      const gstRate = line.product.gst_rate || 0;
      const taxAmt = gstRate > 0 ? (lineTotal * gstRate) / (100 + gstRate) : 0;

      return {
        product_id: line.product.id!,
        product_name_snapshot: line.product.name,
        barcode_snapshot: line.barcode,
        quantity: line.quantity,
        unit: line.product.unit,
        selling_price: line.product.selling_price,
        purchase_cost_snapshot: unitCost,
        discount: line.discount,
        tax_rate: gstRate,
        tax_amount: Number(taxAmt.toFixed(2)),
        line_total: Number(lineTotal.toFixed(2)),
        line_cost: Number(lineCost.toFixed(2)),
        line_profit: Number(lineProfit.toFixed(2)),
      };
    });

    const totalCogs = saleItems.reduce((acc, item) => acc + item.line_cost, 0);
    const grossProfit = grandTotal - totalCogs;

    const saleRecord: Omit<Sale, 'id'> = {
      invoice_number: billNumber,
      customer_id: checkoutData.customerId,
      customer_name: checkoutData.customerName,
      customer_phone: checkoutData.customerPhone,
      subtotal: Number(subtotal.toFixed(2)),
      discount: Number(billDiscount.toFixed(2)),
      taxable_amount: Number((grandTotal - totalGST).toFixed(2)),
      tax_amount: Number(totalGST.toFixed(2)),
      total_amount: Number(grandTotal.toFixed(2)),
      amount_received: checkoutData.amountReceived,
      change_returned: checkoutData.changeReturned,
      cost_of_goods_sold: Number(totalCogs.toFixed(2)),
      gross_profit: Number(grossProfit.toFixed(2)),
      payment_method: checkoutData.paymentMethod,
      payment_status: checkoutData.paymentMethod === 'credit' ? 'unpaid' : 'paid',
      sale_status: 'completed',
      idempotency_key: idempotencyKey,
      items: saleItems,
      created_at: now,
    };

    try {
      const completed = await processAtomicCheckout(saleRecord);
      setCompletedSale(completed);
      setIsCheckoutOpen(false);
      setIsReceiptOpen(true);
      // Clear cart immediately so the background is reset for next bill
      setCart([]);
      setBillDiscount(0);
      setBillNumber(generateInvoiceNumber());
      // Sync completed transaction to Supabase cloud in background
      syncSaleToSupabase(completed).catch((syncErr) => {
        console.warn("Background Supabase sale sync notification:", syncErr);
      });
    } catch (err) {
      console.error("Checkout transaction error:", err);
      alert("Failed to commit sale. Please try again.");
    }
  };

  const startNextBill = () => {
    setCart([]);
    setBillDiscount(0);
    setBillNumber(generateInvoiceNumber());
    setCompletedSale(null);
    setIsReceiptOpen(false);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-3 pb-28 sm:pb-32">
      {/* Compact Top Action Bar - Clean, uncluttered, no redundant invoice # */}
      <div className="flex items-center justify-between gap-2 py-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={openMobileDrawer}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold active:scale-95 transition-all border border-slate-200/80 shadow-xs"
            title="Menu / अन्य मेनू (खाता, स्टॉक)"
          >
            <Menu className="w-3.5 h-3.5 text-slate-600" />
            <span>Menu</span>
          </button>

          <Link
            href="/"
            className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold active:scale-95 transition-all border border-slate-200/80 shadow-xs"
            title={t.navDashboard}
          >
            <ArrowLeft className="w-3.5 h-3.5 text-slate-600" />
            <span className="hidden sm:inline">{t.navDashboard}</span>
          </Link>

          <button
            onClick={() => setIsScannerOpen(!isScannerOpen)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold active:scale-95 transition-all shadow-sm ${
              isScannerOpen
                ? 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20'
            }`}
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            <span>{isScannerOpen ? 'Hide Camera' : t.scanBarcode}</span>
          </button>

          <button
            type="button"
            onClick={() => setIsLooseDrawerOpen(true)}
            className="flex items-center gap-1 px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold shadow-sm shadow-amber-500/20 active:scale-95 transition-all"
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Loose Items (खुला सामान)</span>
          </button>
        </div>

        {cart.length > 0 && (
          <button
            onClick={clearCart}
            className="text-xs text-red-500 hover:text-red-700 font-medium px-2 py-1 rounded-lg hover:bg-red-50 transition-colors flex items-center gap-1 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{t.clearCart}</span>
          </button>
        )}
      </div>

      {/* Inline Compact Camera Barcode Scanner (~30% screen height) */}
      {isScannerOpen && (
        <div className="animate-in fade-in slide-in-from-top-2 duration-200">
          <CompactBarcodeScanner
            isOpen={isScannerOpen}
            onClose={() => setIsScannerOpen(false)}
            onScanSuccess={(code) => handleBarcodeScanned(code)}
            lastScanned={lastScannedProduct}
          />
        </div>
      )}

      {/* Product Search Bar */}
      <div className="relative z-30">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            placeholder={t.searchProduct}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={handleSearchKeyDown}
            className="w-full pl-10 pr-10 py-2.5 bg-white border border-slate-200 rounded-xl text-sm placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500 shadow-sm"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-3 text-slate-400 hover:text-slate-600 p-1"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Search Results Dropdown */}
        {searchResults.length > 0 && (
          <div className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-xl shadow-xl border border-slate-200 z-30 max-h-72 overflow-y-auto divide-y divide-slate-100">
            {searchResults.map((p) => {
              const stock = stockMap.get(p.id!) ?? 0;
              return (
                <div
                  key={p.id}
                  onClick={() => {
                    const isLoose = ['kg', 'g', 'litre', 'ml'].includes(p.unit) || p.name.toLowerCase().includes('loose');
                    if (isLoose) {
                      openCalculatorForProduct(p);
                    } else {
                      addProductToCart(p);
                    }
                    setSearchQuery('');
                  }}
                  className="p-3 hover:bg-emerald-50 cursor-pointer flex items-center justify-between transition-colors"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-800">{p.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {p.category} • SKU: {p.sku || 'N/A'} • Stock: <span className={stock > 5 ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-bold'}>{stock} {p.unit}</span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-black text-emerald-700">{formatCurrency(p.selling_price)}</p>
                    {p.mrp && p.mrp > p.selling_price && (
                      <p className="text-[10px] text-slate-400 line-through">MRP {formatCurrency(p.mrp)}</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Empty Search Query Feedback */}
        {searchQuery.trim().length > 0 && searchResults.length === 0 && (
          <div className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-xl shadow-xl border border-slate-200 z-30 p-4 text-center">
            <p className="text-xs text-slate-600 font-medium">
              No products found for &quot;<span className="font-semibold text-slate-800">{searchQuery}</span>&quot;
            </p>
            <div className="mt-2.5 flex items-center justify-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  setUnknownBarcode(searchQuery.trim());
                  setIsQuickAddOpen(true);
                }}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold active:scale-95 transition-all flex items-center gap-1 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add as New Product</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsLooseDrawerOpen(true);
                }}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white rounded-lg text-xs font-semibold active:scale-95 transition-all flex items-center gap-1 shadow-sm"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Check Loose Items</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Cart Container */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col min-h-[350px]">
        {/* Cart Header */}
        <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-500 uppercase tracking-wider">
          <span>{t.itemCount} ({cart.length})</span>
          <span>{t.lineTotal}</span>
        </div>

        {/* Cart Items List - clean dedicated scrollable area */}
        <div className="flex-1 overflow-y-auto max-h-[50vh] sm:max-h-[55vh] divide-y divide-slate-100">
          {cart.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-4 text-center">
              <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 mb-3">
                <ShoppingCart className="w-8 h-8" />
              </div>
              <h4 className="font-bold text-sm text-slate-800">{t.cartEmptyTitle}</h4>
              <p className="text-xs text-slate-500 max-w-xs mt-1">{t.cartEmptySubtitle}</p>
            </div>
          ) : (
            cart.map((line, idx) => {
              const lineTotal = line.product.selling_price * line.quantity - line.discount;
              const isLowStock = line.availableStock < line.quantity;

              return (
                <div key={idx} className="p-3 sm:p-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-xs sm:text-sm font-bold text-slate-800 truncate">
                        {line.product.name}
                      </p>
                      {isLowStock && (
                        <span
                          title={`Stock is ${line.availableStock} ${line.product.unit}`}
                          className="flex items-center gap-0.5 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          <span>Low Stock ({line.availableStock})</span>
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-emerald-700">{formatCurrency(line.product.selling_price)}</span>
                      <span className="text-[11px] text-slate-400">/ {line.product.unit}</span>
                      <span className="font-mono text-[11px] font-bold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                        {formatQuantity(line.quantity, line.product.unit)}
                      </span>
                      {line.barcode && <span className="font-mono text-[10px] text-slate-400">#{line.barcode}</span>}
                    </p>
                  </div>

                  {/* Quantity Actions & Stepper */}
                  <div className="flex items-center gap-2">
                    {/* For loose items: Re-calculate Weight / Rupees button */}
                    {(['kg', 'g', 'litre', 'ml'].includes(line.product.unit) || line.product.name.toLowerCase().includes('loose')) && (
                      <button
                        type="button"
                        onClick={() => openCalculatorForProduct(line.product, idx)}
                        title="Recalculate Weight / Rupees"
                        className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-[10px] font-bold flex items-center gap-1 active:scale-95 transition-all"
                      >
                        <Scale className="w-3 h-3 text-amber-600" />
                        <span className="hidden sm:inline">Weight / ₹</span>
                      </button>
                    )}

                    {/* Quantity Stepper */}
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
                      <button
                        type="button"
                        onClick={() => {
                          const step = ['kg', 'litre'].includes(line.product.unit) ? (line.quantity <= 0.1 ? 0.05 : 0.1) : 1;
                          updateQuantity(idx, Number((line.quantity - step).toFixed(4)));
                        }}
                        className="w-7 h-7 rounded-lg bg-white shadow-sm flex items-center justify-center text-slate-700 hover:bg-slate-200 active:scale-95 transition-all"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        step="any"
                        min="0.001"
                        value={line.quantity}
                        onChange={(e) => updateQuantity(idx, parseFloat(e.target.value) || 0)}
                        className="w-14 text-center font-bold font-mono text-xs bg-transparent focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const step = ['kg', 'litre'].includes(line.product.unit) ? 0.1 : 1;
                          updateQuantity(idx, Number((line.quantity + step).toFixed(4)));
                        }}
                        className="w-7 h-7 rounded-lg bg-white shadow-sm flex items-center justify-center text-slate-700 hover:bg-slate-200 active:scale-95 transition-all"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Line Total & Remove */}
                  <div className="flex items-center gap-3 text-right shrink-0">
                    <div>
                      <p className="text-xs sm:text-sm font-black text-slate-900">
                        {formatCurrency(lineTotal)}
                      </p>
                    </div>
                    <button
                      onClick={() => removeItem(idx)}
                      className="p-1.5 text-slate-300 hover:text-red-600 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
          <div ref={cartEndRef} />
        </div>
      </div>

      {/* DOCKED STICKY BOTTOM CHECKOUT ACTION BAR - Always visible without scrolling */}
      {cart.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-2xl px-4 py-3 animate-in slide-in-from-bottom-3 duration-200">
          <div className="max-w-4xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Left: Total & Breakdown */}
            <div className="flex items-center justify-between sm:justify-start gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                    {t.grandTotal}
                  </span>
                  <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                    {cart.length} {cart.length === 1 ? 'item' : 'items'}
                  </span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                    {formatCurrency(grandTotal)}
                  </span>
                  {billDiscount > 0 && (
                    <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">
                      -{formatCurrency(billDiscount)} OFF
                    </span>
                  )}
                </div>
              </div>

              {/* Discount & Tax Quick Popover */}
              <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
                <button
                  type="button"
                  onClick={() => setShowDiscountInput(!showDiscountInput)}
                  className={`text-xs font-semibold px-2.5 py-1.5 rounded-lg border transition-all flex items-center gap-1 ${
                    showDiscountInput || billDiscount > 0
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <Tag className="w-3.5 h-3.5" />
                  <span>{billDiscount > 0 ? `Disc: ${formatCurrency(billDiscount)}` : 'Discount'}</span>
                </button>

                {showDiscountInput && (
                  <div className="flex items-center gap-1 bg-white border border-slate-300 rounded-lg px-2 py-1 shadow-sm animate-in fade-in">
                    <span className="text-slate-400 font-bold text-xs">₹</span>
                    <input
                      type="number"
                      placeholder="0"
                      autoFocus
                      value={billDiscount || ''}
                      onChange={(e) => setBillDiscount(parseFloat(e.target.value) || 0)}
                      className="w-16 text-xs border-none focus:outline-none font-bold text-slate-800"
                    />
                    {billDiscount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setBillDiscount(0);
                          setShowDiscountInput(false);
                        }}
                        className="text-slate-400 hover:text-slate-600 text-xs"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}

                {settings?.is_gst_registered && totalGST > 0 && (
                  <span className="hidden md:inline-block text-[11px] text-slate-400">
                    GST: {formatCurrency(totalGST)}
                  </span>
                )}
              </div>
            </div>

            {/* Right: Checkout CTA Button */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsCheckoutOpen(true)}
                className="w-full sm:w-auto px-8 py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 active:scale-95 text-white font-extrabold text-sm sm:text-base rounded-xl shadow-lg shadow-emerald-600/30 flex items-center justify-center gap-2.5 transition-all"
              >
                <CheckCircle2 className="w-5 h-5" />
                <span>{t.checkout} • {formatCurrency(grandTotal)}</span>
              </button>
            </div>
          </div>
        </div>
      )}


      {/* Unknown Barcode Quick Add Modal */}
      <QuickProductModal
        isOpen={isQuickAddOpen}
        prefilledBarcode={unknownBarcode}
        onClose={() => {
          setIsQuickAddOpen(false);
          setUnknownBarcode('');
        }}
        onProductCreated={({ product, barcode, currentStock }) => {
          addProductToCart(product, barcode);
        }}
      />

      {/* Checkout Modal */}
      <CheckoutModal
        isOpen={isCheckoutOpen}
        totalAmount={grandTotal}
        onClose={() => setIsCheckoutOpen(false)}
        onCompleteCheckout={handleFinalCheckout}
      />

      {/* Receipt & Thermal Print Modal */}
      <ReceiptModal
        isOpen={isReceiptOpen}
        sale={completedSale}
        onClose={startNextBill}
        onNewBill={startNextBill}
      />

      {/* Loose & Weighable Items Drawer */}
      <LooseItemsDrawer
        isOpen={isLooseDrawerOpen}
        onClose={() => setIsLooseDrawerOpen(false)}
        products={products}
        stockMap={stockMap}
        onSelectProduct={(product, prefilledRupees, prefilledQty) =>
          openCalculatorForProduct(product, null, prefilledRupees, prefilledQty)
        }
      />

      {/* Loose Item Bidirectional Weight <-> Rupees Amount Calculator Modal */}
      <LooseItemCalculatorModal
        isOpen={isLooseCalculatorOpen}
        product={selectedLooseProduct}
        initialQuantity={calculatorInitialQty}
        initialRupees={calculatorInitialRupees}
        availableStock={selectedLooseProduct?.id ? stockMap.get(selectedLooseProduct.id) ?? 0 : 0}
        onClose={() => {
          setIsLooseCalculatorOpen(false);
          setSelectedLooseProduct(null);
          setEditingCartIndex(null);
          setCalculatorInitialRupees(undefined);
        }}
        onConfirm={handleCalculatorConfirm}
      />
    </div>
  );
}
