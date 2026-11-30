import Dexie, { type Table } from 'dexie';
import {
  Product,
  ProductBarcode,
  InventoryItem,
  StockMovement,
  Supplier,
  Purchase,
  Customer,
  CustomerLedgerEntry,
  Sale,
  Expense,
  ReturnRecord,
  StoreSettings,
} from '@/types';
import { calculateWeightedAverageCost } from '@/lib/costing';
import { supabase } from '@/lib/supabase/client';
import { pullAllFromSupabase } from '@/lib/supabase/syncService';

export class KiranaDatabase extends Dexie {
  products!: Table<Product, number | string>;
  product_barcodes!: Table<ProductBarcode, number | string>;
  inventory!: Table<InventoryItem, number | string>;
  stock_movements!: Table<StockMovement, number | string>;
  suppliers!: Table<Supplier, number | string>;
  purchases!: Table<Purchase, number | string>;
  customers!: Table<Customer, number | string>;
  customer_ledger!: Table<CustomerLedgerEntry, number | string>;
  sales!: Table<Sale, number | string>;
  expenses!: Table<Expense, number | string>;
  returns!: Table<ReturnRecord, number | string>;
  settings!: Table<StoreSettings, number | string>;

  constructor() {
    super('KiranaPOS_DB');
    this.version(1).stores({
      products: '++id, name, category, sku, is_active',
      product_barcodes: '++id, product_id, barcode, is_primary',
      inventory: '++id, product_id, quantity',
      stock_movements: '++id, product_id, movement_type, reference_type, created_at',
      suppliers: '++id, name, phone',
      purchases: '++id, supplier_id, invoice_number, created_at',
      customers: '++id, name, phone',
      customer_ledger: '++id, customer_id, type, created_at',
      sales: '++id, invoice_number, customer_id, payment_method, payment_status, created_at, idempotency_key',
      expenses: '++id, category, date, created_at',
      returns: '++id, sale_id, invoice_number, created_at',
      settings: '++id',
    });
    this.version(2).stores({
      products: 'id, name, category, sku, is_active',
      product_barcodes: 'id, product_id, barcode, is_primary',
      inventory: 'id, product_id, quantity',
      stock_movements: 'id, product_id, movement_type, reference_type, created_at',
      suppliers: 'id, name, phone',
      purchases: 'id, supplier_id, invoice_number, created_at',
      customers: 'id, name, phone',
      customer_ledger: 'id, customer_id, type, created_at',
      sales: 'id, invoice_number, customer_id, payment_method, payment_status, created_at, idempotency_key',
      expenses: 'id, category, date, created_at',
      returns: 'id, sale_id, invoice_number, created_at',
      settings: 'id',
    });
  }
}

export const db = new KiranaDatabase();

/**
 * Initializes and synchronizes database directly from Supabase PostgreSQL tables.
 * Eliminates all hardcoded local mock data.
 */
export async function initializeDatabase(forceReset = false): Promise<void> {
  if (forceReset) {
    await db.transaction('rw', [
      db.products,
      db.product_barcodes,
      db.inventory,
      db.stock_movements,
      db.suppliers,
      db.purchases,
      db.customers,
      db.customer_ledger,
      db.sales,
      db.expenses,
      db.returns,
      db.settings,
    ], async () => {
      await db.products.clear();
      await db.product_barcodes.clear();
      await db.inventory.clear();
      await db.stock_movements.clear();
      await db.suppliers.clear();
      await db.purchases.clear();
      await db.customers.clear();
      await db.customer_ledger.clear();
      await db.sales.clear();
      await db.expenses.clear();
      await db.returns.clear();
      await db.settings.clear();
    });
  }

  // Pull all live data from Supabase cloud PostgreSQL tables into local cache
  const res = await pullAllFromSupabase();
  if (!res.success) {
    console.warn("Supabase pull notice:", res.message);
  }
}

/**
 * Barcode lookup helper: finds active product & current stock
 */
export async function lookupProductByBarcode(barcode: string) {
  const cleanBarcode = barcode.trim();
  if (!cleanBarcode) return null;

  const barcodeRecord = await db.product_barcodes.where('barcode').equals(cleanBarcode).first();
  if (!barcodeRecord) return null;

  const product = await db.products.get(barcodeRecord.product_id);
  if (!product || !product.is_active) return null;

  const inv = await db.inventory.where('product_id').equals(product.id!).first();
  const currentStock = inv ? inv.quantity : 0;

  return { product, barcode: barcodeRecord.barcode, currentStock };
}

/**
 * Transactional checkout committing:
 * 1. Idempotency validation
 * 2. Sale record insertion
 * 3. Inventory stock deduction
 * 4. Append-only stock movements
 * 5. Udhaar ledger updating if credit sale
 */
export async function processAtomicCheckout(saleData: Omit<Sale, 'id'>): Promise<Sale> {
  // Idempotency check
  if (saleData.idempotency_key) {
    const existingSale = await db.sales.where('idempotency_key').equals(saleData.idempotency_key).first();
    if (existingSale) {
      return existingSale;
    }
  }

  return await db.transaction('rw', [
    db.sales,
    db.inventory,
    db.stock_movements,
    db.customers,
    db.customer_ledger,
  ], async () => {
    const saleId = (saleData as any).id || crypto.randomUUID();
    const createdSale = { ...saleData, id: saleId } as Sale;
    await db.sales.put(createdSale);

    // Update stock for each item
    for (const item of saleData.items) {
      const invRecord = await db.inventory.where('product_id').equals(item.product_id).first();
      const currentStock = invRecord ? invRecord.quantity : 0;
      const newStock = currentStock - item.quantity;

      if (invRecord) {
        await db.inventory.update(invRecord.id!, {
          quantity: newStock,
          updated_at: new Date().toISOString(),
        });
      } else {
        await db.inventory.put({
          id: crypto.randomUUID(),
          product_id: item.product_id,
          quantity: -item.quantity,
          updated_at: new Date().toISOString(),
        });
      }

      // Record non-destructive stock movement
      await db.stock_movements.put({
        id: crypto.randomUUID(),
        product_id: item.product_id,
        movement_type: 'sale',
        quantity_change: -item.quantity,
        balance_after: newStock,
        reference_type: 'sale',
        reference_id: saleId,
        reason: `Sold in Invoice ${saleData.invoice_number}`,
        created_at: new Date().toISOString(),
      });
    }

    // If Credit / Udhaar sale, link to customer
    if (saleData.payment_method === 'credit' && saleData.customer_id) {
      const customer = await db.customers.get(saleData.customer_id);
      if (customer) {
        const newBalance = Number(customer.current_balance || 0) + Number(saleData.total_amount || 0);
        await db.customers.update(customer.id!, {
          current_balance: newBalance,
        });

        await db.customer_ledger.put({
          id: crypto.randomUUID(),
          customer_id: customer.id!,
          type: 'sale_credit',
          amount: saleData.total_amount,
          balance_after: newBalance,
          reference_type: 'sale',
          reference_id: saleId,
          notes: `Credit Bill #${saleData.invoice_number}`,
          created_at: new Date().toISOString(),
        });
      }
    }

    return createdSale;
  });
}

/**
 * Record Supplier Purchase (Stock In)
 * Recalculates weighted-average purchase cost automatically!
 */
export async function processPurchaseInward(purchaseData: Omit<Purchase, 'id'>): Promise<Purchase> {
  return await db.transaction('rw', [
    db.purchases,
    db.products,
    db.inventory,
    db.stock_movements,
    db.suppliers,
  ], async () => {
    const purchaseId = (purchaseData as any).id || crypto.randomUUID();
    const createdPurchase = { ...purchaseData, id: purchaseId } as Purchase;
    await db.purchases.put(createdPurchase);

    for (const item of purchaseData.items) {
      const product = await db.products.get(item.product_id);
      const invRecord = await db.inventory.where('product_id').equals(item.product_id).first();
      const currentStock = invRecord ? invRecord.quantity : 0;
      const currentCost = product ? product.purchase_price : item.purchase_cost;

      // Recalculate moving weighted-average cost
      const newWeightedCost = calculateWeightedAverageCost(
        currentStock,
        currentCost,
        item.quantity,
        item.purchase_cost
      );

      // Update product master purchase price
      if (product) {
        await db.products.update(product.id!, {
          purchase_price: newWeightedCost,
          updated_at: new Date().toISOString(),
        });
      }

      // Update inventory stock
      const newStock = currentStock + item.quantity;
      if (invRecord) {
        await db.inventory.update(invRecord.id!, {
          quantity: newStock,
          updated_at: new Date().toISOString(),
        });
      } else {
        await db.inventory.put({
          id: crypto.randomUUID(),
          product_id: item.product_id,
          quantity: item.quantity,
          updated_at: new Date().toISOString(),
        });
      }

      // Append stock movement
      await db.stock_movements.put({
        id: crypto.randomUUID(),
        product_id: item.product_id,
        movement_type: 'purchase',
        quantity_change: item.quantity,
        balance_after: newStock,
        reference_type: 'purchase',
        reference_id: purchaseId,
        reason: `Purchase Inward Invoice ${purchaseData.invoice_number} from ${purchaseData.supplier_name}`,
        created_at: new Date().toISOString(),
      });
    }

    // Update supplier payable ledger
    if (purchaseData.balance_due > 0 && purchaseData.supplier_id) {
      const supplier = await db.suppliers.get(purchaseData.supplier_id);
      if (supplier) {
        await db.suppliers.update(supplier.id!, {
          current_balance: supplier.current_balance + purchaseData.balance_due,
        });
      }
    }

    // Sync purchase bill to Supabase in background
    Promise.resolve(
      supabase
        .from('purchases')
        .insert({
          supplier_id: purchaseData.supplier_id,
          supplier_name: purchaseData.supplier_name,
          invoice_number: purchaseData.invoice_number,
          invoice_date: purchaseData.invoice_date,
          subtotal: purchaseData.subtotal,
          tax_amount: purchaseData.tax_amount,
          total_amount: purchaseData.total_amount,
          amount_paid: purchaseData.amount_paid,
          balance_due: purchaseData.balance_due,
          payment_status: purchaseData.payment_status,
          notes: purchaseData.notes,
          created_at: purchaseData.created_at,
        })
        .select()
        .single()
    )
      .then(({ data: supPurchase }) => {
        if (supPurchase && purchaseData.items?.length > 0) {
          Promise.resolve(
            supabase.from('purchase_items').insert(
              purchaseData.items.map((it) => ({
                purchase_id: supPurchase.id,
                product_id: it.product_id,
                quantity: it.quantity,
                unit: it.unit,
                purchase_cost: it.purchase_cost,
                gst_rate: it.gst_rate,
                tax_amount: it.tax_amount,
                line_total: it.line_total,
              }))
            )
          ).catch((e) => console.warn('Purchase items sync warning:', e));
        }
      })
      .catch((e) => console.warn('Purchase sync warning:', e));

    return createdPurchase;
  });
}

/**
 * Process Customer Return / Refund transactionally:
 * 1. Saves return record with valid UUID
 * 2. Restocks saleable items back into inventory
 * 3. Appends return_restock movements
 * 4. Updates sale_status on original sale ('returned' | 'partially_returned')
 * 5. If credit_note or original sale on credit, adjusts customer's Udhaar balance & ledger
 */
export async function processAtomicReturn(params: {
  sale: Sale;
  itemsToReturn: Array<{
    id?: number | string;
    sale_item_id?: number | string;
    product_id: number | string;
    product_name_snapshot: string;
    quantity: number;
    unit: any;
    selling_price: number;
    purchase_cost_snapshot?: number;
    line_total: number;
    line_cost: number;
  }>;
  refundMethod: 'cash' | 'upi' | 'credit_note';
  reason: string;
  restockGoods: boolean;
}): Promise<ReturnRecord> {
  const returnId = crypto.randomUUID();
  const now = new Date().toISOString();
  const totalRefund = params.itemsToReturn.reduce((acc, it) => acc + it.line_total, 0);

  const returnRecord: ReturnRecord = {
    id: returnId,
    sale_id: params.sale.id!,
    invoice_number: params.sale.invoice_number,
    refund_amount: Number(totalRefund.toFixed(2)),
    refund_method: params.refundMethod,
    reason: params.reason,
    items: params.itemsToReturn.map((it) => ({
      id: crypto.randomUUID(),
      return_id: returnId,
      sale_item_id: it.id || it.sale_item_id,
      product_id: it.product_id,
      product_name: it.product_name_snapshot,
      quantity_returned: it.quantity,
      refund_amount: Number(it.line_total.toFixed(2)),
      cost_reversed: Number(it.line_cost.toFixed(2)),
      restock: params.restockGoods,
      reason: params.reason,
    })),
    created_at: now,
  };

  await db.transaction('rw', [
    db.sales,
    db.inventory,
    db.stock_movements,
    db.returns,
    db.customers,
    db.customer_ledger,
  ], async () => {
    // 1. Put return record with UUID
    await db.returns.put(returnRecord);

    // 2. Restock goods back into inventory if confirmed saleable
    if (params.restockGoods) {
      for (const it of params.itemsToReturn) {
        const inv = await db.inventory.where('product_id').equals(it.product_id).first();
        const currentStock = inv ? inv.quantity : 0;
        const newStock = currentStock + it.quantity;

        if (inv) {
          await db.inventory.update(inv.id!, {
            quantity: newStock,
            updated_at: now,
          });
        } else {
          await db.inventory.put({
            id: crypto.randomUUID(),
            product_id: it.product_id,
            quantity: newStock,
            updated_at: now,
          });
        }

        await db.stock_movements.put({
          id: crypto.randomUUID(),
          product_id: it.product_id,
          movement_type: 'return_restock',
          quantity_change: it.quantity,
          balance_after: newStock,
          reference_type: 'return',
          reference_id: returnId,
          reason: `Restocked from return of Invoice ${params.sale.invoice_number}`,
          created_at: now,
        });
      }
    }

    // 3. Update original sale status
    const isFull = params.itemsToReturn.length === params.sale.items.length;
    await db.sales.update(params.sale.id!, {
      sale_status: isFull ? 'returned' : 'partially_returned',
    });

    // 4. If credit_note or original sale was on Credit, reduce customer Udhaar
    if (params.sale.customer_id && (params.refundMethod === 'credit_note' || params.sale.payment_method === 'credit')) {
      const customer = await db.customers.get(params.sale.customer_id);
      if (customer) {
        const newBalance = Math.max(0, Number(customer.current_balance || 0) - totalRefund);
        await db.customers.update(customer.id!, {
          current_balance: newBalance,
        });

        await db.customer_ledger.put({
          id: crypto.randomUUID(),
          customer_id: customer.id!,
          type: 'adjustment',
          amount: -totalRefund,
          balance_after: newBalance,
          reference_type: 'adjustment',
          reference_id: returnId,
          notes: `Return refund for #${params.sale.invoice_number}`,
          created_at: now,
        });
      }
    }
  });

  return returnRecord;
}

/**
 * Record Udhaar / Customer Payment Received
 */
export async function recordCustomerPayment(
  customerId: number | string,
  amount: number,
  paymentMethod: 'cash' | 'upi' | 'bank_transfer',
  notes?: string
) {
  return await db.transaction('rw', [db.customers, db.customer_ledger], async () => {
    const customer = await db.customers.get(customerId);
    if (!customer) throw new Error('Customer not found');

    const newBalance = Math.max(0, customer.current_balance - amount);
    await db.customers.update(customerId, {
      current_balance: newBalance,
    });

    const now = new Date().toISOString();
    await db.customer_ledger.put({
      id: crypto.randomUUID(),
      customer_id: customerId,
      type: 'payment_received',
      amount,
      balance_after: newBalance,
      reference_type: 'payment',
      payment_method: paymentMethod,
      notes: notes || `Payment received via ${paymentMethod.toUpperCase()}`,
      created_at: now,
    });

    // Sync customer payment to Supabase
    Promise.resolve(
      supabase
        .from('customers')
        .update({ current_balance: newBalance, updated_at: now })
        .eq('id', customerId)
    )
      .then(() => {
        Promise.resolve(
          supabase.from('customer_ledger').insert({
            customer_id: customerId,
            type: 'payment_received',
            amount,
            balance_after: newBalance,
            reference_type: 'payment',
            payment_method: paymentMethod,
            notes: notes || `Payment received via ${paymentMethod.toUpperCase()}`,
            created_at: now,
          })
        ).catch((e) => console.warn('Customer ledger sync warning:', e));
      })
      .catch((e) => console.warn('Customer payment sync warning:', e));

    return newBalance;
  });
}
