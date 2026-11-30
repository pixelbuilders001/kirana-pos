import { supabase } from './client';
import { db } from '@/lib/db';
import {
  seedProducts,
  defaultSettings,
  defaultCategories,
  seedSuppliers,
  seedCustomers,
  seedExpenses,
} from '@/lib/db/seedData';

/**
 * Seed initial catalog to Supabase cloud if tables are empty
 */
export async function seedSupabaseIfEmpty() {
  try {
    const { count, error } = await supabase
      .from('products')
      .select('*', { count: 'exact', head: true });

    if (error) {
      console.warn('Supabase product count check error:', error.message);
      return;
    }

    if (count !== null && count > 0) {
      console.log('Supabase already has products (count:', count, '), skipping seed.');
      return;
    }

    console.log('Seeding Supabase tables with Kirana FMCG items...');

    // 1. Seed store
    const { data: storeData } = await supabase
      .from('stores')
      .insert({
        name: defaultSettings.store_name,
        phone: defaultSettings.phone,
        email: defaultSettings.email,
        address: defaultSettings.address,
        city: defaultSettings.city,
        state: defaultSettings.state,
        pincode: defaultSettings.pincode,
        gstin: defaultSettings.gstin,
      })
      .select()
      .single();

    const storeId = storeData?.id;

    // 2. Seed settings
    await supabase.from('store_settings').insert({
      store_id: storeId,
      ...defaultSettings,
    });

    // 3. Seed categories
    const categoryMap = new Map<string, string>();
    for (const catName of defaultCategories) {
      const { data } = await supabase
        .from('categories')
        .insert({
          store_id: storeId,
          name: catName,
        })
        .select()
        .single();
      if (data) {
        categoryMap.set(catName, data.id);
      }
    }

    // 4. Seed products, barcodes, and inventory
    for (const item of seedProducts) {
      const catId = categoryMap.get(item.product.category) || null;
      const { data: prod } = await supabase
        .from('products')
        .insert({
          store_id: storeId,
          category_id: catId,
          ...item.product,
        })
        .select()
        .single();

      if (prod) {
        // Barcode
        await supabase.from('product_barcodes').insert({
          product_id: prod.id,
          barcode: item.barcode,
          is_primary: true,
        });

        // Inventory
        await supabase.from('inventory').insert({
          product_id: prod.id,
          quantity: item.initialStock,
          min_stock_threshold: item.product.min_stock || 5,
        });
      }
    }

    // 5. Seed suppliers
    for (const sup of seedSuppliers) {
      await supabase.from('suppliers').insert({
        store_id: storeId,
        ...sup,
      });
    }

    // 6. Seed customers
    for (const c of seedCustomers) {
      const { data: cust } = await supabase
        .from('customers')
        .insert({
          store_id: storeId,
          ...c.customer,
        })
        .select()
        .single();

      if (cust && c.ledger && c.ledger.length > 0) {
        for (const entry of c.ledger) {
          await supabase.from('customer_ledger').insert({
            customer_id: cust.id,
            ...entry,
          });
        }
      }
    }

    // 7. Seed expenses
    for (const exp of seedExpenses) {
      await supabase.from('expenses').insert(exp);
    }

    console.log('Supabase seeding complete.');
  } catch (err) {
    console.warn('Supabase initial seed error:', err);
  }
}

/**
 * Sync a completed POS bill to Supabase sales and sale_items
 */
export async function syncSaleToSupabase(sale: any) {
  try {
    const { data: saleRecord, error: saleErr } = await supabase
      .from('sales')
      .insert({
        invoice_number: sale.invoice_number,
        customer_name: sale.customer_name,
        customer_phone: sale.customer_phone,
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
        payment_status: sale.payment_status,
        sale_status: sale.sale_status,
        idempotency_key: sale.idempotency_key,
        created_at: sale.created_at,
      })
      .select()
      .single();

    if (saleErr) {
      console.warn('Failed to sync sale to Supabase:', saleErr.message);
      return false;
    }

    return true;
  } catch (err) {
    console.warn('Supabase syncSale error:', err);
    return false;
  }
}
