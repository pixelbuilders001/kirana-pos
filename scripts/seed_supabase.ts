import { createClient } from '@supabase/supabase-js';
import {
  seedProducts,
  defaultSettings,
  defaultCategories,
  seedSuppliers,
  seedCustomers,
  seedExpenses,
} from '../src/lib/db/seedData';

const supabaseUrl = 'https://nwclbquifibmiucxhqgu.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im53Y2xicXVpZmlibWl1Y3hocWd1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA5NDEwODAsImV4cCI6MjEwNjUxNzA4MH0.M4eMILZ0hfgPescft3ArEC2QNMHMmOtK3SEg4mAV9WA';

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function main() {
  console.log('--- Seeding Supabase Cloud Database ---');

  // 1. Get or create primary store
  let { data: store } = await supabase.from('stores').select('*').limit(1).single();
  if (!store) {
    const { data: newStore, error } = await supabase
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
    if (error) throw error;
    store = newStore;
  }
  console.log('Store ID:', store.id);

  // 2. Settings
  const { data: settings } = await supabase.from('store_settings').select('*').eq('store_id', store.id).maybeSingle();
  if (!settings) {
    await supabase.from('store_settings').insert({
      store_id: store.id,
      ...defaultSettings,
    });
    console.log('Store settings created.');
  }

  // 3. Categories
  const categoryMap = new Map<string, string>();
  for (const catName of defaultCategories) {
    let { data: cat } = await supabase
      .from('categories')
      .select('*')
      .eq('name', catName)
      .maybeSingle();

    if (!cat) {
      const { data: newCat, error } = await supabase
        .from('categories')
        .insert({
          store_id: store.id,
          name: catName,
        })
        .select()
        .single();
      if (error) console.error('Error inserting category:', catName, error);
      cat = newCat;
    }
    if (cat) {
      categoryMap.set(catName, cat.id);
    }
  }
  console.log('Categories synced:', categoryMap.size);

  // 4. Products, Barcodes, Inventory
  let insertedProds = 0;
  for (const item of seedProducts) {
    const { data: existingProd } = await supabase
      .from('products')
      .select('id, name')
      .eq('name', item.product.name)
      .maybeSingle();

    let prodId: string;
    if (existingProd) {
      prodId = existingProd.id;
    } else {
      const catId = categoryMap.get(item.product.category) || null;
      const { data: newProd, error: prodErr } = await supabase
        .from('products')
        .insert({
          store_id: store.id,
          category_id: catId,
          ...item.product,
        })
        .select()
        .single();

      if (prodErr) {
        console.error('Failed to insert product:', item.product.name, prodErr);
        continue;
      }
      prodId = newProd.id;
      insertedProds++;
    }

    // Barcode
    const { data: existingBarcode } = await supabase
      .from('product_barcodes')
      .select('id')
      .eq('barcode', item.barcode)
      .maybeSingle();

    if (!existingBarcode) {
      const { error: barErr } = await supabase.from('product_barcodes').insert({
        product_id: prodId,
        barcode: item.barcode,
        is_primary: true,
      });
      if (barErr) console.error('Failed to insert barcode:', item.barcode, barErr);
    }

    // Inventory
    const { data: existingInv } = await supabase
      .from('inventory')
      .select('id')
      .eq('product_id', prodId)
      .maybeSingle();

    if (!existingInv) {
      const { error: invErr } = await supabase.from('inventory').insert({
        product_id: prodId,
        quantity: item.initialStock,
        min_stock_threshold: item.product.min_stock || 5,
      });
      if (invErr) console.error('Failed to insert inventory for:', item.product.name, invErr);
    }
  }
  console.log(`Products: ${insertedProds} newly inserted.`);

  // 5. Suppliers
  for (const sup of seedSuppliers) {
    const { data: existingSup } = await supabase
      .from('suppliers')
      .select('id')
      .eq('phone', sup.phone)
      .maybeSingle();

    if (!existingSup) {
      const { error } = await supabase.from('suppliers').insert({
        store_id: store.id,
        ...sup,
      });
      if (error) console.error('Failed to insert supplier:', sup.name, error);
      else console.log('Inserted supplier:', sup.name);
    }
  }

  // 6. Customers
  for (const c of seedCustomers) {
    const { data: existingCust } = await supabase
      .from('customers')
      .select('id')
      .eq('phone', c.customer.phone)
      .maybeSingle();

    let custId: string;
    if (existingCust) {
      custId = existingCust.id;
    } else {
      const { data: newCust, error } = await supabase
        .from('customers')
        .insert({
          store_id: store.id,
          ...c.customer,
        })
        .select()
        .single();
      if (error) {
        console.error('Failed to insert customer:', c.customer.name, error);
        continue;
      }
      custId = newCust.id;
      console.log('Inserted customer:', c.customer.name);

      if (c.ledger && c.ledger.length > 0) {
        for (const entry of c.ledger) {
          await supabase.from('customer_ledger').insert({
            customer_id: custId,
            ...entry,
          });
        }
      }
    }
  }

  // 7. Expenses
  for (const exp of seedExpenses) {
    const { data: existingExp } = await supabase
      .from('expenses')
      .select('id')
      .eq('title', exp.title)
      .maybeSingle();

    if (!existingExp) {
      const { error } = await supabase.from('expenses').insert({
        store_id: store.id,
        ...exp,
      });
      if (error) console.error('Failed to insert expense:', exp.title, error);
      else console.log('Inserted expense:', exp.title);
    }
  }

  console.log('--- Supabase Seeding Completed Successfully ---');
}

main().catch(console.error);
