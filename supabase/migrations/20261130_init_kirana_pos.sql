-- ==============================================================================
-- Kirana Management & POS System: Production PostgreSQL Schema & Triggers
-- Compatible with PostgreSQL 15+ / Supabase
-- Covers PRD Sections 1 to 25
-- ==============================================================================

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. STORES & SETTINGS
CREATE TABLE IF NOT EXISTS stores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(255),
    address TEXT,
    city VARCHAR(100),
    state VARCHAR(100),
    pincode VARCHAR(20),
    gstin VARCHAR(50),
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS store_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    store_name VARCHAR(255) NOT NULL,
    tagline VARCHAR(255),
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(255),
    address TEXT NOT NULL,
    city VARCHAR(100) NOT NULL,
    state VARCHAR(100) NOT NULL,
    pincode VARCHAR(20) NOT NULL,
    gstin VARCHAR(50),
    is_gst_registered BOOLEAN DEFAULT false,
    upi_vpa VARCHAR(100),
    printer_type VARCHAR(20) DEFAULT '58mm' CHECK (printer_type IN ('58mm', '80mm', 'a4')),
    receipt_footer TEXT,
    currency_symbol VARCHAR(10) DEFAULT '₹',
    language VARCHAR(10) DEFAULT 'en' CHECK (language IN ('en', 'hi')),
    allow_negative_stock BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. CATEGORIES
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. PRODUCTS & MULTI-BARCODE SYSTEM
CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    brand VARCHAR(100),
    category VARCHAR(100) NOT NULL,
    sku VARCHAR(100),
    purchase_price NUMERIC(12, 4) NOT NULL DEFAULT 0.0000, -- Weighted average purchase cost
    selling_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00,  -- Store sales price
    mrp NUMERIC(12, 2),
    gst_rate NUMERIC(5, 2) DEFAULT 0.00 CHECK (gst_rate IN (0, 5, 12, 18, 28)),
    hsn_code VARCHAR(50),
    unit VARCHAR(20) NOT NULL DEFAULT 'pcs' CHECK (unit IN ('pcs', 'kg', 'g', 'litre', 'ml', 'packet', 'box')),
    track_stock BOOLEAN DEFAULT true,
    min_stock NUMERIC(12, 4) DEFAULT 5.0000,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS product_barcodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    barcode VARCHAR(100) NOT NULL,
    barcode_type VARCHAR(50) DEFAULT 'EAN-13',
    is_primary BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT unique_product_barcode UNIQUE(barcode)
);

-- BTree index on barcode for sub-5ms scan lookups
CREATE INDEX IF NOT EXISTS idx_product_barcodes_barcode ON product_barcodes(barcode);
CREATE INDEX IF NOT EXISTS idx_products_name ON products USING gin(to_tsvector('english', name));
CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);

-- 4. INVENTORY & STOCK VALUATION
CREATE TABLE IF NOT EXISTS inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL UNIQUE REFERENCES products(id) ON DELETE CASCADE,
    quantity NUMERIC(12, 4) NOT NULL DEFAULT 0.0000,
    min_stock_threshold NUMERIC(12, 4) DEFAULT 5.0000,
    last_restocked_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_product_id ON inventory(product_id);

-- Append-only audit movements
CREATE TABLE IF NOT EXISTS stock_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    movement_type VARCHAR(50) NOT NULL CHECK (movement_type IN ('sale', 'purchase', 'adjustment', 'return_restock')),
    quantity_change NUMERIC(12, 4) NOT NULL,
    balance_after NUMERIC(12, 4) NOT NULL,
    reference_type VARCHAR(50) CHECK (reference_type IN ('sale', 'purchase', 'adjustment', 'return')),
    reference_id VARCHAR(100),
    reason VARCHAR(100),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON stock_movements(product_id, created_at DESC);

-- 5. SUPPLIERS & PURCHASES
CREATE TABLE IF NOT EXISTS suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    address TEXT,
    gstin VARCHAR(50),
    opening_balance NUMERIC(12, 2) DEFAULT 0.00,
    current_balance NUMERIC(12, 2) DEFAULT 0.00, -- Amount store owes supplier (payable)
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    supplier_name VARCHAR(255) NOT NULL,
    invoice_number VARCHAR(100) NOT NULL,
    invoice_date DATE NOT NULL,
    subtotal NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    balance_due NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    payment_status VARCHAR(20) DEFAULT 'unpaid' CHECK (payment_status IN ('paid', 'partially_paid', 'unpaid')),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS purchase_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    purchase_id UUID NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    product_name VARCHAR(255) NOT NULL,
    quantity NUMERIC(12, 4) NOT NULL,
    unit VARCHAR(20) NOT NULL,
    purchase_cost NUMERIC(12, 4) NOT NULL,
    gst_rate NUMERIC(5, 2) DEFAULT 0.00,
    tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    line_total NUMERIC(12, 2) NOT NULL DEFAULT 0.00
);

-- 6. CUSTOMERS & UDHAAR KHATA LEDGER
CREATE TABLE IF NOT EXISTS customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    store_id UUID REFERENCES stores(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    address TEXT,
    opening_balance NUMERIC(12, 2) DEFAULT 0.00,
    current_balance NUMERIC(12, 2) DEFAULT 0.00, -- Udhaar / pending amount receivable
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);

CREATE TABLE IF NOT EXISTS customer_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    type VARCHAR(30) NOT NULL CHECK (type IN ('sale_credit', 'payment_received', 'adjustment')),
    amount NUMERIC(12, 2) NOT NULL,
    balance_after NUMERIC(12, 2) NOT NULL,
    reference_type VARCHAR(30) CHECK (reference_type IN ('sale', 'payment', 'adjustment')),
    reference_id VARCHAR(100),
    payment_method VARCHAR(30) CHECK (payment_method IN ('cash', 'upi', 'bank_transfer')),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_ledger_customer ON customer_ledger(customer_id, created_at DESC);

-- 7. POS SALES & BILLING
CREATE TABLE IF NOT EXISTS sales (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    invoice_number VARCHAR(100) NOT NULL UNIQUE,
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    customer_name VARCHAR(255),
    customer_phone VARCHAR(20),
    subtotal NUMERIC(12, 2) NOT NULL,
    discount NUMERIC(12, 2) DEFAULT 0.00,
    taxable_amount NUMERIC(12, 2) NOT NULL,
    tax_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(12, 2) NOT NULL,
    amount_received NUMERIC(12, 2) NOT NULL,
    change_returned NUMERIC(12, 2) DEFAULT 0.00,
    cost_of_goods_sold NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    gross_profit NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    payment_method VARCHAR(30) NOT NULL CHECK (payment_method IN ('cash', 'upi', 'card', 'credit', 'split')),
    payment_status VARCHAR(20) DEFAULT 'paid' CHECK (payment_status IN ('paid', 'partially_paid', 'unpaid')),
    sale_status VARCHAR(30) DEFAULT 'completed' CHECK (sale_status IN ('completed', 'cancelled', 'partially_returned', 'returned')),
    notes TEXT,
    idempotency_key VARCHAR(120) UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sales_invoice_number ON sales(invoice_number);
CREATE INDEX IF NOT EXISTS idx_sales_created_at ON sales(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sales_customer_id ON sales(customer_id);

CREATE TABLE IF NOT EXISTS sale_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    product_name_snapshot VARCHAR(255) NOT NULL,
    barcode_snapshot VARCHAR(100),
    quantity NUMERIC(12, 4) NOT NULL,
    unit VARCHAR(20) NOT NULL,
    selling_price NUMERIC(12, 2) NOT NULL,
    purchase_cost_snapshot NUMERIC(12, 4) NOT NULL,
    discount NUMERIC(12, 2) DEFAULT 0.00,
    tax_rate NUMERIC(5, 2) DEFAULT 0.00,
    tax_amount NUMERIC(12, 2) DEFAULT 0.00,
    line_total NUMERIC(12, 2) NOT NULL,
    line_cost NUMERIC(12, 2) NOT NULL,
    line_profit NUMERIC(12, 2) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON sale_items(sale_id);
CREATE INDEX IF NOT EXISTS idx_sale_items_product_id ON sale_items(product_id);

-- 8. RETURNS
CREATE TABLE IF NOT EXISTS returns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sale_id UUID NOT NULL REFERENCES sales(id) ON DELETE RESTRICT,
    invoice_number VARCHAR(100) NOT NULL,
    refund_amount NUMERIC(12, 2) NOT NULL,
    refund_method VARCHAR(30) NOT NULL CHECK (refund_method IN ('cash', 'upi', 'credit_note')),
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS return_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    return_id UUID NOT NULL REFERENCES returns(id) ON DELETE CASCADE,
    sale_item_id UUID,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    product_name VARCHAR(255) NOT NULL,
    quantity_returned NUMERIC(12, 4) NOT NULL,
    refund_amount NUMERIC(12, 2) NOT NULL,
    cost_reversed NUMERIC(12, 2) NOT NULL,
    restock BOOLEAN DEFAULT true,
    reason TEXT
);

-- 9. OPERATING EXPENSES
CREATE TABLE IF NOT EXISTS expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title VARCHAR(255) NOT NULL,
    amount NUMERIC(12, 2) NOT NULL,
    category VARCHAR(50) NOT NULL CHECK (category IN ('rent', 'utilities', 'staff', 'transport', 'packaging', 'refreshments', 'repairs', 'other')),
    date DATE NOT NULL,
    payment_method VARCHAR(30) NOT NULL CHECK (payment_method IN ('cash', 'upi', 'card', 'bank_transfer')),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(date DESC);

-- ==============================================================================
-- DYNAMIC FUNCTIONS & TRIGGERS
-- ==============================================================================

-- Trigger: Automatically update updated_at on record mutation
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_products_updated_at
BEFORE UPDATE ON products
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER trg_customers_updated_at
BEFORE UPDATE ON customers
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER trg_suppliers_updated_at
BEFORE UPDATE ON suppliers
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE OR REPLACE TRIGGER trg_inventory_updated_at
BEFORE UPDATE ON inventory
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Function & Trigger: Automatic Moving Weighted-Average Cost Calculation on Purchase
CREATE OR REPLACE FUNCTION fn_process_purchase_item_stock_and_cost()
RETURNS TRIGGER AS $$
DECLARE
    v_current_stock NUMERIC(12, 4);
    v_current_cost NUMERIC(12, 4);
    v_new_stock NUMERIC(12, 4);
    v_new_cost NUMERIC(12, 4);
BEGIN
    -- 1. Fetch current stock and purchase cost
    SELECT quantity INTO v_current_stock FROM inventory WHERE product_id = NEW.product_id;
    IF v_current_stock IS NULL THEN
        v_current_stock := 0.0000;
    END IF;

    SELECT purchase_price INTO v_current_cost FROM products WHERE id = NEW.product_id;
    IF v_current_cost IS NULL THEN
        v_current_cost := NEW.purchase_cost;
    END IF;

    -- 2. Calculate new stock
    v_new_stock := v_current_stock + NEW.quantity;

    -- 3. Calculate moving weighted-average cost (PRD Section 10)
    -- Formula: ((Current Qty * Current Cost) + (Incoming Qty * Incoming Cost)) / (Current Qty + Incoming Qty)
    IF v_new_stock > 0 THEN
        v_new_cost := ((v_current_stock * v_current_cost) + (NEW.quantity * NEW.purchase_cost)) / v_new_stock;
    ELSE
        v_new_cost := NEW.purchase_cost;
    END IF;

    -- 4. Update product weighted purchase cost
    UPDATE products SET purchase_price = ROUND(v_new_cost, 4) WHERE id = NEW.product_id;

    -- 5. Upsert into inventory
    INSERT INTO inventory (product_id, quantity, last_restocked_at, updated_at)
    VALUES (NEW.product_id, v_new_stock, NOW(), NOW())
    ON CONFLICT (product_id) DO UPDATE
    SET quantity = v_new_stock, last_restocked_at = NOW(), updated_at = NOW();

    -- 6. Log stock movement
    INSERT INTO stock_movements (
        product_id,
        movement_type,
        quantity_change,
        balance_after,
        reference_type,
        reference_id,
        reason,
        created_at
    ) VALUES (
        NEW.product_id,
        'purchase',
        NEW.quantity,
        v_new_stock,
        'purchase',
        NEW.purchase_id::text,
        'Purchase invoice restock',
        NOW()
    );

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_after_purchase_item_insert
AFTER INSERT ON purchase_items
FOR EACH ROW EXECUTE FUNCTION fn_process_purchase_item_stock_and_cost();

-- Function & Trigger: Automatic Stock Deduction on POS Sale Line Item
CREATE OR REPLACE FUNCTION fn_process_sale_item_stock_deduction()
RETURNS TRIGGER AS $$
DECLARE
    v_current_stock NUMERIC(12, 4);
    v_balance_after NUMERIC(12, 4);
BEGIN
    -- Fetch current stock
    SELECT quantity INTO v_current_stock FROM inventory WHERE product_id = NEW.product_id;
    IF v_current_stock IS NULL THEN
        v_current_stock := 0.0000;
    END IF;

    v_balance_after := v_current_stock - NEW.quantity;

    -- Update inventory
    INSERT INTO inventory (product_id, quantity, updated_at)
    VALUES (NEW.product_id, v_balance_after, NOW())
    ON CONFLICT (product_id) DO UPDATE
    SET quantity = v_balance_after, updated_at = NOW();

    -- Log movement audit
    INSERT INTO stock_movements (
        product_id,
        movement_type,
        quantity_change,
        balance_after,
        reference_type,
        reference_id,
        reason,
        created_at
    ) VALUES (
        NEW.product_id,
        'sale',
        -NEW.quantity,
        v_balance_after,
        'sale',
        NEW.sale_id::text,
        'POS Sale checkout',
        NOW()
    );

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE TRIGGER trg_after_sale_item_insert
AFTER INSERT ON sale_items
FOR EACH ROW EXECUTE FUNCTION fn_process_sale_item_stock_deduction();

-- Enable Row Level Security (RLS) on all tables with open policy for authenticated / anon API
ALTER TABLE stores ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE product_barcodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE return_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;

-- Default policies (allow select, insert, update, delete for client API)
DROP POLICY IF EXISTS "Allow all operations for stores" ON stores;
CREATE POLICY "Allow all operations for stores" ON stores FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for store_settings" ON store_settings;
CREATE POLICY "Allow all operations for store_settings" ON store_settings FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for categories" ON categories;
CREATE POLICY "Allow all operations for categories" ON categories FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for products" ON products;
CREATE POLICY "Allow all operations for products" ON products FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for product_barcodes" ON product_barcodes;
CREATE POLICY "Allow all operations for product_barcodes" ON product_barcodes FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for inventory" ON inventory;
CREATE POLICY "Allow all operations for inventory" ON inventory FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for stock_movements" ON stock_movements;
CREATE POLICY "Allow all operations for stock_movements" ON stock_movements FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for suppliers" ON suppliers;
CREATE POLICY "Allow all operations for suppliers" ON suppliers FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for purchases" ON purchases;
CREATE POLICY "Allow all operations for purchases" ON purchases FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for purchase_items" ON purchase_items;
CREATE POLICY "Allow all operations for purchase_items" ON purchase_items FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for customers" ON customers;
CREATE POLICY "Allow all operations for customers" ON customers FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for customer_ledger" ON customer_ledger;
CREATE POLICY "Allow all operations for customer_ledger" ON customer_ledger FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for sales" ON sales;
CREATE POLICY "Allow all operations for sales" ON sales FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for sale_items" ON sale_items;
CREATE POLICY "Allow all operations for sale_items" ON sale_items FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for returns" ON returns;
CREATE POLICY "Allow all operations for returns" ON returns FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for return_items" ON return_items;
CREATE POLICY "Allow all operations for return_items" ON return_items FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all operations for expenses" ON expenses;
CREATE POLICY "Allow all operations for expenses" ON expenses FOR ALL USING (true) WITH CHECK (true);
