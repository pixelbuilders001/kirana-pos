# KiranaPOS - Lightweight Mobile Billing & Store Management Application

> A lightweight, mobile-first billing, barcode scanning, and store-management Progressive Web Application (PWA) tailored for Indian kirana and general store owners, built in accordance with `Kirana_Management_POS_PRD.pdf`.

---

## 🚀 Key Features

### 1. POS Billing & Barcode Engine (`/billing`)
- **Fast Barcode Billing**:
  - Live in-browser camera scanning (`html5-qrcode` / ZXing) with audio feedback (1800Hz beep for success, 220Hz buzz for error).
  - Global hardware scanner key-wedge listener for external USB and Bluetooth barcode scanners.
  - Quick Test Barcode Drawer to test Indian FMCG items with a single click.
- **Cart & Pricing**:
  - Multi-unit support: `pcs`, `packet`, `kg`, `g`, `litre`, `ml`, `box`.
  - Item-level and bill-level discounts.
  - Real-time stock availability check with low-stock warnings.
- **Checkout & Payment**:
  - **Cash**: Instant change calculation (e.g., Tendered ₹500 against ₹340 = Return ₹160) with quick tender buttons (`+₹50`, `+₹100`, `+₹500`, `Exact`).
  - **UPI QR**: Dynamic UPI QR code generated on the fly for instant payment via Google Pay, PhonePe, Paytm, or BHIM.
  - **Udhaar (Customer Credit)**: Link bill directly to customer ledger.
  - **Card & Split Payment**: Record multi-channel payments.
  - **Idempotency Protection**: Client-generated transaction tokens avoid double deductions.
- **Receipts & Thermal Printing**:
  - **58mm Thermal** receipt layout.
  - **80mm Thermal** receipt layout.
  - **A4 Full Invoice** layout with GST breakdown (CGST/SGST/IGST and HSN codes).
  - Direct 1-tap **WhatsApp formatted receipt sharing**.

### 2. Accurate Financial P&L Dashboard (`/`)
- Strictly separates Revenue from Profit:
  - $\text{Gross Profit} = \text{Net Sales Revenue} - \text{COGS}$
  - $\text{Operating Net Profit} = \text{Gross Profit} - \text{Operating Expenses}$
  - $\text{Gross Margin \%} = (\text{Gross Profit} / \text{Net Revenue}) \times 100$
- Date filters: *Today, Yesterday, Last 7 Days, Last 30 Days, All*.
- Payment breakdown: Cash vs UPI vs Card vs Udhaar.
- Top-selling items and low-stock alerts.

### 3. Product Master & Barcode Mapping (`/products`)
- Complete catalogue with predefined Kirana categories (*Biscuits & Snacks, Soap & Personal Care, Hair Care, Oral Care, Rice & Grains, Dal & Pulses, Oil & Ghee, Spices, Dairy, Household Cleaning, Stationery*).
- Multi-barcode mapping per item.
- Instant new product registration when an unknown barcode is scanned in under 10 seconds.

### 4. Inventory & Moving Weighted-Average Costing (`/inventory`)
- Stock status: In Stock, Low Stock, Out of Stock.
- **Moving Weighted-Average Cost Formula** (PRD Page 10):
  $$\text{New Average Cost} = \frac{(\text{Current Qty} \times \text{Current Cost}) + (\text{Incoming Qty} \times \text{Incoming Cost})}{\text{Current Qty} + \text{Incoming Qty}}$$
- Stock adjustments with audit trail (Damage, Loss, Expiry, Physical Count Correction).
- Append-only stock movements history log.

### 5. Purchases & Supplier Ledger (`/purchases`)
- Supplier directory with GSTIN and payable balances.
- Inward stock entry automatically recalculates weighted-average costs and updates inventory.

### 6. Customer Khata / Udhaar (`/customers`)
- Track market receivables and customer credit ledger.
- Record payment collections.
- 1-click **WhatsApp Payment Reminder** message generator.

### 7. Operating Expenses (`/expenses`)
- Record shop overheads (Rent, Electricity, Helper Wages, Carry Bags, Transport).
- Directly reconciles in Dashboard Operating Net Profit.

### 8. Sales History & Returns (`/sales`)
- Search past bills, reprint receipts.
- Full or partial returns with restock control (only restock if goods are saleable) and refund methods.

### 9. Store Profile & Bilingual Localization (`/settings`)
- Configure Store Name, Tagline, Phone, Address, GSTIN, and UPI ID.
- Seamless **English ⟷ Hindi (हिंदी)** instant toggle across the entire application.
- 100% Offline operation via IndexedDB (Dexie.js).
- Demo FMCG store data reset and JSON backup export.

---

## 💻 How to Run

```bash
# 1. Install dependencies
npm install

# 2. Run development server
npm run dev

# 3. Build for production
npm run build

# 4. Start production server
npm start
```

Open [http://localhost:3000](http://localhost:3000) in your browser.
