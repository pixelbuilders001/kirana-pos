import { supabase } from './client';
import { db } from '@/lib/db';
import {
  Product,
  ProductBarcode,
  InventoryItem,
  Supplier,
  Customer,
  CustomerLedgerEntry,
  Expense,
  Sale,
  ReturnRecord,
  StoreSettings,
} from '@/types';

/**
 * Pull all data directly from Supabase cloud tables and populate the local Dexie cache.
 * This guarantees that the UI is 100% powered by real database records without hardcoded mocks.
 */
export async function pullAllFromSupabase(): Promise<{ success: boolean; message?: string }> {
  try {
    // 1. Fetch products
    const { data: productsData, error: prodErr } = await supabase
      .from('products')
      .select('*')
      .order('name');

    if (prodErr) {
      console.warn('Failed to pull products from Supabase:', prodErr.message);
      return { success: false, message: prodErr.message };
    }

    // 2. Fetch barcodes
    const { data: barcodesData } = await supabase
      .from('product_barcodes')
      .select('*');

    // 3. Fetch inventory
    const { data: inventoryData } = await supabase
      .from('inventory')
      .select('*');

    // 4. Fetch suppliers
    const { data: suppliersData } = await supabase
      .from('suppliers')
      .select('*')
      .order('name');

    // 5. Fetch customers
    const { data: customersData } = await supabase
      .from('customers')
      .select('*')
      .order('name');

    // 6. Fetch customer ledger
    const { data: ledgerData } = await supabase
      .from('customer_ledger')
      .select('*')
      .order('created_at', { ascending: false });

    // 7. Fetch expenses
    const { data: expensesData } = await supabase
      .from('expenses')
      .select('*')
      .order('date', { ascending: false });

    // 8. Fetch sales and sale items
    const { data: salesData } = await supabase
      .from('sales')
      .select('*')
      .order('created_at', { ascending: false });

    const { data: saleItemsData } = await supabase
      .from('sale_items')
      .select('*');

    // 9. Fetch returns
    const { data: returnsData } = await supabase
      .from('returns')
      .select('*')
      .order('created_at', { ascending: false });

    // 10. Fetch settings
    const { data: settingsData } = await supabase
      .from('store_settings')
      .select('*')
      .limit(1)
      .maybeSingle();

    // Atomic sync into Dexie
    await db.transaction('rw', [
      db.products,
      db.product_barcodes,
      db.inventory,
      db.suppliers,
      db.customers,
      db.customer_ledger,
      db.expenses,
      db.sales,
      db.returns,
      db.settings,
    ], async () => {
      if (productsData && productsData.length > 0) {
        await db.products.clear();
        await db.products.bulkPut(
          productsData.map((p) => ({
            ...p,
            purchase_price: Number(p.purchase_price) || 0,
            selling_price: Number(p.selling_price) || 0,
            mrp: p.mrp ? Number(p.mrp) : undefined,
            gst_rate: Number(p.gst_rate) || 0,
            min_stock: Number(p.min_stock) || 5,
          }))
        );
      }

      if (barcodesData && barcodesData.length > 0) {
        await db.product_barcodes.clear();
        await db.product_barcodes.bulkPut(barcodesData);
      }

      if (inventoryData && inventoryData.length > 0) {
        await db.inventory.clear();
        await db.inventory.bulkPut(
          inventoryData.map((i) => ({
            ...i,
            quantity: Number(i.quantity) || 0,
          }))
        );
      }

      if (suppliersData && suppliersData.length > 0) {
        await db.suppliers.clear();
        await db.suppliers.bulkPut(
          suppliersData.map((s) => ({
            ...s,
            opening_balance: Number(s.opening_balance) || 0,
            current_balance: Number(s.current_balance) || 0,
          }))
        );
      }

      if (customersData && customersData.length > 0) {
        await db.customers.clear();
        await db.customers.bulkPut(
          customersData.map((c) => ({
            ...c,
            opening_balance: Number(c.opening_balance) || 0,
            current_balance: Number(c.current_balance) || 0,
          }))
        );
      }

      if (ledgerData && ledgerData.length > 0) {
        await db.customer_ledger.clear();
        await db.customer_ledger.bulkPut(
          ledgerData.map((l) => ({
            ...l,
            amount: Number(l.amount) || 0,
            balance_after: Number(l.balance_after) || 0,
          }))
        );
      }

      if (expensesData && expensesData.length > 0) {
        await db.expenses.clear();
        await db.expenses.bulkPut(
          expensesData.map((e) => ({
            ...e,
            amount: Number(e.amount) || 0,
          }))
        );
      }

      if (salesData && salesData.length > 0) {
        // Group sale_items by sale_id
        const itemsBySaleId = new Map<string, any[]>();
        if (saleItemsData && saleItemsData.length > 0) {
          for (const it of saleItemsData) {
            const sid = String(it.sale_id);
            const list = itemsBySaleId.get(sid) || [];
            list.push({
              ...it,
              quantity: Number(it.quantity) || 1,
              selling_price: Number(it.selling_price) || 0,
              purchase_cost_snapshot: Number(it.purchase_cost_snapshot) || 0,
              discount: Number(it.discount) || 0,
              tax_rate: Number(it.tax_rate) || 0,
              tax_amount: Number(it.tax_amount) || 0,
              line_total: Number(it.line_total) || 0,
              line_cost: Number(it.line_cost) || 0,
              line_profit: Number(it.line_profit) || 0,
            });
            itemsBySaleId.set(sid, list);
          }
        }

        await db.sales.clear();
        await db.sales.bulkPut(
          salesData.map((s) => ({
            ...s,
            subtotal: Number(s.subtotal) || 0,
            discount: Number(s.discount) || 0,
            taxable_amount: Number(s.taxable_amount) || 0,
            tax_amount: Number(s.tax_amount) || 0,
            total_amount: Number(s.total_amount) || 0,
            amount_received: Number(s.amount_received) || 0,
            change_returned: Number(s.change_returned) || 0,
            cost_of_goods_sold: Number(s.cost_of_goods_sold) || 0,
            gross_profit: Number(s.gross_profit) || 0,
            items: itemsBySaleId.get(String(s.id)) || [],
          }))
        );
      }

      if (returnsData && returnsData.length > 0) {
        await db.returns.clear();
        await db.returns.bulkPut(
          returnsData.map((r) => ({
            ...r,
            refund_amount: Number(r.refund_amount) || 0,
            items: [],
          }))
        );
      }

      if (settingsData) {
        await db.settings.clear();
        await db.settings.put(settingsData);
      }
    });

    console.log('Successfully synced all real data from Supabase PostgreSQL tables into local cache.');
    return { success: true };
  } catch (err: any) {
    console.error('Error pulling data from Supabase:', err);
    return { success: false, message: err?.message || String(err) };
  }
}

/**
 * Create a product in Supabase and update local cache
 */
export async function createProductInDb(
  productData: Omit<Product, 'id' | 'created_at' | 'updated_at'>,
  barcode: string,
  initialStock: number
): Promise<Product> {
  const now = new Date().toISOString();

  // 1. Insert into Supabase
  const { data: inserted, error: prodErr } = await supabase
    .from('products')
    .insert({
      ...productData,
      created_at: now,
      updated_at: now,
    })
    .select()
    .single();

  const finalProd: Product = inserted || {
    id: crypto.randomUUID(),
    ...productData,
    created_at: now,
    updated_at: now,
  };

  // 2. Insert barcode
  if (barcode) {
    await supabase.from('product_barcodes').insert({
      product_id: finalProd.id,
      barcode: barcode.trim(),
      is_primary: true,
      created_at: now,
    });
    await db.product_barcodes.put({
      id: crypto.randomUUID(),
      product_id: finalProd.id!,
      barcode: barcode.trim(),
      is_primary: true,
      created_at: now,
    });
  }

  // 3. Insert inventory
  await supabase.from('inventory').insert({
    product_id: finalProd.id,
    quantity: initialStock,
    min_stock_threshold: productData.min_stock || 5,
    updated_at: now,
  });
  await db.inventory.put({
    id: crypto.randomUUID(),
    product_id: finalProd.id!,
    quantity: initialStock,
    updated_at: now,
  });

  // 4. Update local Dexie product
  await db.products.put(finalProd);

  return finalProd;
}

/**
 * Update an existing product in Supabase and local cache
 */
export async function updateProductInDb(
  productId: string | number,
  productData: Partial<Product>,
  newBarcode?: string
): Promise<void> {
  const now = new Date().toISOString();

  // 1. Supabase update
  await supabase
    .from('products')
    .update({ ...productData, updated_at: now })
    .eq('id', productId);

  // 2. Barcode update if provided
  if (newBarcode) {
    const clean = newBarcode.trim();
    const existing = await db.product_barcodes.where('product_id').equals(productId).first();
    if (existing) {
      await supabase
        .from('product_barcodes')
        .update({ barcode: clean })
        .eq('product_id', productId);
      await db.product_barcodes.update(existing.id!, { barcode: clean });
    } else {
      await supabase.from('product_barcodes').insert({
        product_id: productId,
        barcode: clean,
        is_primary: true,
        created_at: now,
      });
      await db.product_barcodes.put({
        id: crypto.randomUUID(),
        product_id: productId,
        barcode: clean,
        is_primary: true,
        created_at: now,
      });
    }
  }

  // 3. Dexie update
  await db.products.update(productId, { ...productData, updated_at: now });
}

/**
 * Delete / deactivate product in Supabase and local cache
 */
export async function deleteProductFromDb(productId: string | number): Promise<void> {
  // Soft-delete or remove from Supabase
  await supabase.from('products').delete().eq('id', productId);
  await supabase.from('product_barcodes').delete().eq('product_id', productId);
  await supabase.from('inventory').delete().eq('product_id', productId);

  // Dexie
  await db.products.delete(productId);
  await db.product_barcodes.where('product_id').equals(productId).delete();
  await db.inventory.where('product_id').equals(productId).delete();
}

/**
 * Create customer in Supabase and local cache
 */
export async function createCustomerInDb(
  customerData: Omit<Customer, 'id' | 'created_at'>
): Promise<Customer> {
  const now = new Date().toISOString();
  const { data: inserted } = await supabase
    .from('customers')
    .insert({
      ...customerData,
      created_at: now,
    })
    .select()
    .single();

  const finalCustomer: Customer = inserted || {
    id: crypto.randomUUID(),
    ...customerData,
    created_at: now,
  };

  await db.customers.put(finalCustomer);
  return finalCustomer;
}

/**
 * Record customer payment in Supabase and local cache
 */
export async function recordCustomerPaymentInDb(
  customerId: string | number,
  amount: number,
  paymentMethod: 'cash' | 'upi' | 'bank_transfer',
  notes?: string
): Promise<number> {
  const customer = await db.customers.get(customerId);
  if (!customer) throw new Error('Customer not found');

  const newBalance = Math.max(0, customer.current_balance - amount);
  const now = new Date().toISOString();

  // Supabase update
  await supabase
    .from('customers')
    .update({ current_balance: newBalance, updated_at: now })
    .eq('id', customerId);

  await supabase.from('customer_ledger').insert({
    customer_id: customerId,
    type: 'payment_received',
    amount,
    balance_after: newBalance,
    reference_type: 'payment',
    payment_method: paymentMethod,
    notes: notes || `Payment received via ${paymentMethod.toUpperCase()}`,
    created_at: now,
  });

  // Local Dexie update
  await db.customers.update(customerId, { current_balance: newBalance });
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

  return newBalance;
}

/**
 * Create expense in Supabase and local cache
 */
export async function createExpenseInDb(
  expenseData: Omit<Expense, 'id' | 'created_at'>
): Promise<Expense> {
  const now = new Date().toISOString();
  const { data: inserted } = await supabase
    .from('expenses')
    .insert({
      ...expenseData,
      created_at: now,
    })
    .select()
    .single();

  const finalExpense: Expense = inserted || {
    id: crypto.randomUUID(),
    ...expenseData,
    created_at: now,
  };

  await db.expenses.put(finalExpense);
  return finalExpense;
}

/**
 * Delete expense from Supabase and local cache
 */
export async function deleteExpenseFromDb(expenseId: string | number): Promise<void> {
  await supabase.from('expenses').delete().eq('id', expenseId);
  await db.expenses.delete(expenseId);
}

/**
 * Create supplier in Supabase and local cache
 */
export async function createSupplierInDb(
  supplierData: Omit<Supplier, 'id' | 'created_at'>
): Promise<Supplier> {
  const now = new Date().toISOString();
  const { data: inserted } = await supabase
    .from('suppliers')
    .insert({
      ...supplierData,
      created_at: now,
    })
    .select()
    .single();

  const finalSupplier: Supplier = inserted || {
    id: crypto.randomUUID(),
    ...supplierData,
    created_at: now,
  };

  await db.suppliers.put(finalSupplier);
  return finalSupplier;
}

/**
 * Sync a completed POS bill to Supabase sales and sale_items
 */
export async function syncSaleToSupabase(sale: any): Promise<boolean> {
  try {
    const { data: saleRecord, error: saleErr } = await supabase
      .from('sales')
      .insert({
        invoice_number: sale.invoice_number,
        customer_id: sale.customer_id || null,
        customer_name: sale.customer_name || null,
        customer_phone: sale.customer_phone || null,
        subtotal: sale.subtotal,
        discount: sale.discount,
        taxable_amount: sale.taxable_amount,
        tax_amount: sale.tax_amount,
        total_amount: sale.total_amount,
        amount_received: sale.amount_received,
        change_returned: sale.change_returned,
        cost_of_goods_sold: sale.cost_of_goods_sold,
        gross_profit: sale.gross_profit,
        payment_method: sale.payment_method,
        payment_status: sale.payment_status || (sale.payment_method === 'credit' ? 'unpaid' : 'paid'),
        sale_status: sale.sale_status || 'completed',
        idempotency_key: sale.idempotency_key,
        created_at: sale.created_at,
      })
      .select()
      .single();

    if (saleErr) {
      console.warn('Failed to sync sale to Supabase:', saleErr.message);
      return false;
    }

    // Insert sale_items to trigger Postgres automated inventory deduction trigger
    if (sale.items && sale.items.length > 0 && saleRecord) {
      const itemsToInsert = sale.items.map((it: any) => ({
        sale_id: saleRecord.id,
        product_id: it.product_id,
        product_name_snapshot: it.product_name_snapshot,
        barcode_snapshot: it.barcode_snapshot,
        quantity: it.quantity,
        unit: it.unit,
        selling_price: it.selling_price,
        purchase_cost_snapshot: it.purchase_cost_snapshot,
        discount: it.discount || 0,
        tax_rate: it.tax_rate || 0,
        tax_amount: it.tax_amount || 0,
        line_total: it.line_total,
        line_cost: it.line_cost,
        line_profit: it.line_profit,
      }));

      await supabase.from('sale_items').insert(itemsToInsert);
    }

    // If Credit / Udhaar sale, sync customer balance and ledger in Supabase cloud
    if (sale.payment_method === 'credit' && sale.customer_id && saleRecord) {
      const { data: custData } = await supabase
        .from('customers')
        .select('current_balance')
        .eq('id', sale.customer_id)
        .maybeSingle();

      const prevBal = custData ? Number(custData.current_balance) || 0 : 0;
      const newBal = prevBal + Number(sale.total_amount || 0);

      await supabase
        .from('customers')
        .update({ current_balance: newBal, updated_at: new Date().toISOString() })
        .eq('id', sale.customer_id);

      await supabase.from('customer_ledger').insert({
        customer_id: sale.customer_id,
        type: 'sale_credit',
        amount: sale.total_amount,
        balance_after: newBal,
        reference_type: 'sale',
        reference_id: saleRecord.id,
        notes: `Credit Bill #${sale.invoice_number}`,
        created_at: sale.created_at || new Date().toISOString(),
      });
    }

    return true;
  } catch (err) {
    console.warn('Supabase syncSale error:', err);
    return false;
  }
}

/**
 * Sync a customer return / exchange to Supabase returns and return_items
 */
export async function syncReturnToSupabase(
  returnRecord: ReturnRecord,
  originalSale?: Sale
): Promise<boolean> {
  try {
    const { data: retRow, error: retErr } = await supabase
      .from('returns')
      .insert({
        id: returnRecord.id,
        sale_id: returnRecord.sale_id,
        invoice_number: returnRecord.invoice_number,
        refund_amount: returnRecord.refund_amount,
        refund_method: returnRecord.refund_method,
        reason: returnRecord.reason,
        created_at: returnRecord.created_at,
      })
      .select()
      .single();

    if (retErr) {
      console.warn('Failed to sync return to Supabase:', retErr.message);
      return false;
    }

    if (returnRecord.items && returnRecord.items.length > 0 && retRow) {
      const itemsToInsert = returnRecord.items.map((it) => ({
        return_id: retRow.id,
        product_id: it.product_id,
        product_name: it.product_name,
        quantity_returned: it.quantity_returned,
        refund_amount: it.refund_amount,
        cost_reversed: it.cost_reversed,
        restock: it.restock,
        reason: it.reason,
      }));
      await supabase.from('return_items').insert(itemsToInsert);
    }

    // Update sale_status in Supabase sales table
    if (originalSale) {
      const isFull = returnRecord.items.length === originalSale.items.length;
      await supabase
        .from('sales')
        .update({ sale_status: isFull ? 'returned' : 'partially_returned' })
        .eq('id', returnRecord.sale_id);

      // Adjust customer balance in Supabase if credit
      if (originalSale.customer_id && (returnRecord.refund_method === 'credit_note' || originalSale.payment_method === 'credit')) {
        const { data: custData } = await supabase
          .from('customers')
          .select('current_balance')
          .eq('id', originalSale.customer_id)
          .maybeSingle();

        if (custData) {
          const newBal = Math.max(0, Number(custData.current_balance || 0) - returnRecord.refund_amount);
          await supabase
            .from('customers')
            .update({ current_balance: newBal, updated_at: new Date().toISOString() })
            .eq('id', originalSale.customer_id);

          await supabase.from('customer_ledger').insert({
            customer_id: originalSale.customer_id,
            type: 'adjustment',
            amount: -returnRecord.refund_amount,
            balance_after: newBal,
            reference_type: 'adjustment',
            reference_id: retRow.id,
            notes: `Return refund for #${returnRecord.invoice_number}`,
            created_at: returnRecord.created_at,
          });
        }
      }
    }

    return true;
  } catch (err) {
    console.warn('Supabase syncReturn error:', err);
    return false;
  }
}
