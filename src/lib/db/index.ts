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
import { defaultSettings, seedProducts, seedSuppliers, seedCustomers, seedExpenses } from './seedData';
import { calculateWeightedAverageCost } from '@/lib/costing';

export class KiranaDatabase extends Dexie {
  products!: Table<Product, number>;
  product_barcodes!: Table<ProductBarcode, number>;
  inventory!: Table<InventoryItem, number>;
  stock_movements!: Table<StockMovement, number>;
  suppliers!: Table<Supplier, number>;
  purchases!: Table<Purchase, number>;
  customers!: Table<Customer, number>;
  customer_ledger!: Table<CustomerLedgerEntry, number>;
  sales!: Table<Sale, number>;
  expenses!: Table<Expense, number>;
  returns!: Table<ReturnRecord, number>;
  settings!: Table<StoreSettings, number>;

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
  }
}

export const db = new KiranaDatabase();

/**
 * Initializes and seeds the database if empty
 */
export async function initializeDatabase(forceReset = false): Promise<void> {
  const productCount = await db.products.count();
  if (productCount > 0 && !forceReset) {
    // Ensure newly added seed products (like loose items) are synced to existing IndexedDB
    const now = new Date().toISOString();
    for (const item of seedProducts) {
      const existing = await db.products.where('name').equals(item.product.name).first();
      if (!existing) {
        const productId = await db.products.add({
          ...item.product,
          created_at: now,
          updated_at: now,
        });

        await db.product_barcodes.add({
          product_id: productId,
          barcode: item.barcode,
          is_primary: true,
          created_at: now,
        });

        await db.inventory.add({
          product_id: productId,
          quantity: item.initialStock,
          updated_at: now,
        });

        await db.stock_movements.add({
          product_id: productId,
          movement_type: 'adjustment',
          quantity_change: item.initialStock,
          balance_after: item.initialStock,
          reference_type: 'adjustment',
          reason: 'Loose items seed sync',
          created_at: now,
        });
      }
    }
    return;
  }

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

  // Seed default settings
  const settingsCount = await db.settings.count();
  if (settingsCount === 0) {
    await db.settings.add({ ...defaultSettings });
  }

  // Seed products, barcodes, and initial stock
  const now = new Date().toISOString();
  for (const item of seedProducts) {
    const productId = await db.products.add({
      ...item.product,
      created_at: now,
      updated_at: now,
    });

    await db.product_barcodes.add({
      product_id: productId,
      barcode: item.barcode,
      is_primary: true,
      created_at: now,
    });

    await db.inventory.add({
      product_id: productId,
      quantity: item.initialStock,
      updated_at: now,
    });

    await db.stock_movements.add({
      product_id: productId,
      movement_type: 'adjustment',
      quantity_change: item.initialStock,
      balance_after: item.initialStock,
      reference_type: 'adjustment',
      reason: 'Opening balance setup',
      created_at: now,
    });
  }

  // Seed suppliers
  for (const sup of seedSuppliers) {
    await db.suppliers.add({
      ...sup,
      created_at: now,
    });
  }

  // Seed customers and initial ledger
  for (const c of seedCustomers) {
    const customerId = await db.customers.add({
      ...c.customer,
      created_at: now,
    });

    if (c.ledger && c.ledger.length > 0) {
      for (const entry of c.ledger) {
        await db.customer_ledger.add({
          ...entry,
          customer_id: customerId,
          created_at: now,
        });
      }
    }
  }

  // Seed expenses
  for (const exp of seedExpenses) {
    await db.expenses.add({
      ...exp,
      created_at: now,
    });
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
    const saleId = await db.sales.add(saleData as Sale);
    const createdSale = { ...saleData, id: saleId };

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
        await db.inventory.add({
          product_id: item.product_id,
          quantity: -item.quantity,
          updated_at: new Date().toISOString(),
        });
      }

      // Record non-destructive stock movement
      await db.stock_movements.add({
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
        const newBalance = customer.current_balance + saleData.total_amount;
        await db.customers.update(customer.id!, {
          current_balance: newBalance,
        });

        await db.customer_ledger.add({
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
    const purchaseId = await db.purchases.add(purchaseData as Purchase);
    const createdPurchase = { ...purchaseData, id: purchaseId };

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
        await db.inventory.add({
          product_id: item.product_id,
          quantity: item.quantity,
          updated_at: new Date().toISOString(),
        });
      }

      // Append stock movement
      await db.stock_movements.add({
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

    return createdPurchase;
  });
}

/**
 * Record Udhaar / Customer Payment Received
 */
export async function recordCustomerPayment(
  customerId: number,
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

    await db.customer_ledger.add({
      customer_id: customerId,
      type: 'payment_received',
      amount,
      balance_after: newBalance,
      reference_type: 'payment',
      payment_method: paymentMethod,
      notes: notes || `Payment received via ${paymentMethod.toUpperCase()}`,
      created_at: new Date().toISOString(),
    });

    return newBalance;
  });
}
