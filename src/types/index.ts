export type ProductUnit = 'pcs' | 'kg' | 'g' | 'litre' | 'ml' | 'packet' | 'box';

export interface Product {
  id?: number | string;
  name: string;
  brand?: string;
  category: string;
  sku?: string;
  purchase_price: number; // weighted-average or current purchase cost
  selling_price: number;  // store sales price
  mrp?: number;
  gst_rate: number;       // 0, 5, 12, 18, 28
  hsn_code?: string;
  unit: ProductUnit;
  track_stock: boolean;
  min_stock?: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductBarcode {
  id?: number | string;
  product_id: number | string;
  barcode: string;
  barcode_type?: string;
  is_primary: boolean;
  created_at: string;
}

export interface InventoryItem {
  id?: number | string;
  product_id: number | string;
  quantity: number;
  updated_at: string;
}

export type MovementType = 'sale' | 'purchase' | 'adjustment' | 'return_restock';
export type AdjustmentReason = 'damage' | 'loss' | 'expiry' | 'physical_count_correction' | 'opening_balance' | 'other';

export interface StockMovement {
  id?: number | string;
  product_id: number | string;
  movement_type: MovementType;
  quantity_change: number; // positive for addition, negative for deduction
  balance_after: number;
  reference_type?: 'sale' | 'purchase' | 'adjustment' | 'return';
  reference_id?: number | string;
  reason?: string;
  created_at: string;
}

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'credit' | 'split';
export type PaymentStatus = 'paid' | 'partially_paid' | 'unpaid';
export type SaleStatus = 'completed' | 'cancelled' | 'partially_returned' | 'returned';

export interface SaleItem {
  id?: number | string;
  sale_id?: number | string;
  product_id: number | string;
  product_name_snapshot: string;
  barcode_snapshot?: string;
  quantity: number;
  unit: ProductUnit;
  selling_price: number;
  purchase_cost_snapshot: number;
  discount: number; // flat discount on item
  tax_rate: number;
  tax_amount: number;
  line_total: number; // (selling_price * quantity) - discount
  line_cost: number;  // purchase_cost_snapshot * quantity
  line_profit: number;// line_total - line_cost
}

export interface Sale {
  id?: number | string;
  invoice_number: string;
  customer_id?: number | string;
  customer_name?: string;
  customer_phone?: string;
  subtotal: number;
  discount: number; // bill-level discount
  taxable_amount: number;
  tax_amount: number;
  total_amount: number;
  amount_received: number;
  change_returned: number;
  cost_of_goods_sold: number;
  gross_profit: number;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  sale_status: SaleStatus;
  notes?: string;
  idempotency_key?: string;
  items: SaleItem[];
  created_at: string;
}

export interface Supplier {
  id?: number | string;
  name: string;
  phone: string;
  address?: string;
  gstin?: string;
  opening_balance: number;
  current_balance: number; // payable amount
  notes?: string;
  created_at: string;
}

export interface PurchaseItem {
  id?: number | string;
  purchase_id?: number | string;
  product_id: number | string;
  product_name: string;
  quantity: number;
  unit: ProductUnit;
  purchase_cost: number;
  gst_rate: number;
  tax_amount: number;
  line_total: number;
}

export interface Purchase {
  id?: number | string;
  supplier_id: number | string;
  supplier_name: string;
  invoice_number: string;
  invoice_date: string;
  subtotal: number;
  tax_amount: number;
  total_amount: number;
  amount_paid: number;
  balance_due: number;
  payment_status: PaymentStatus;
  notes?: string;
  items: PurchaseItem[];
  created_at: string;
}

export interface Customer {
  id?: number | string;
  name: string;
  phone: string;
  address?: string;
  opening_balance: number;
  current_balance: number; // Udhaar / pending amount
  notes?: string;
  created_at: string;
}

export interface CustomerLedgerEntry {
  id?: number | string;
  customer_id: number | string;
  type: 'sale_credit' | 'payment_received' | 'adjustment';
  amount: number;
  balance_after: number;
  reference_type?: 'sale' | 'payment' | 'adjustment';
  reference_id?: number | string;
  payment_method?: 'cash' | 'upi' | 'bank_transfer';
  notes?: string;
  created_at: string;
}

export type ExpenseCategory = 'rent' | 'utilities' | 'staff' | 'transport' | 'packaging' | 'refreshments' | 'repairs' | 'other';

export interface Expense {
  id?: number | string;
  title: string;
  amount: number;
  category: ExpenseCategory;
  date: string;
  payment_method: 'cash' | 'upi' | 'card' | 'bank_transfer';
  notes?: string;
  created_at: string;
}

export interface ReturnItem {
  sale_item_id?: number | string;
  product_id: number | string;
  product_name: string;
  quantity_returned: number;
  refund_amount: number;
  cost_reversed: number;
  restock: boolean; // whether items returned are saleable and added back to inventory
  reason: string;
}

export interface ReturnRecord {
  id?: number | string;
  sale_id: number | string;
  invoice_number: string;
  refund_amount: number;
  refund_method: 'cash' | 'upi' | 'credit_note';
  reason: string;
  items: ReturnItem[];
  created_at: string;
}

export interface StoreSettings {
  id?: number | string;
  store_name: string;
  tagline?: string;
  phone: string;
  email?: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  gstin?: string;
  is_gst_registered: boolean;
  upi_vpa?: string; // e.g. shopname@okaxis
  printer_type: '58mm' | '80mm' | 'a4';
  receipt_footer?: string;
  currency_symbol: string;
  language: 'en' | 'hi';
  allow_negative_stock: boolean;
}
