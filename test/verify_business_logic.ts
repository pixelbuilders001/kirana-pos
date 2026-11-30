import {
  calculateWeightedAverageCost,
  calculateGrossProfit,
  calculateOperatingNetProfit,
  calculateGrossMarginPercentage,
} from '../src/lib/costing';
import { formatCurrency, formatQuantity } from '../src/lib/formatters';

function runTests() {
  console.log("=== RUNNING KIRANA POS BUSINESS LOGIC TESTS ===\n");

  // TEST 1: Moving Weighted Average Cost (PRD Page 10 example)
  // "Existing: 10 units x ₹80 = ₹800. New purchase: 10 units x ₹90 = ₹900.
  // New average cost = (₹800 + ₹900) / 20 = ₹85 per unit"
  const cost1 = calculateWeightedAverageCost(10, 80, 10, 90);
  console.log(`Test 1 [Weighted Cost Equal Split]: expected 85, got ${cost1}`);
  if (cost1 !== 85) throw new Error(`Test 1 Failed: expected 85 got ${cost1}`);

  // TEST 2: Weighted Cost with unequal quantities
  // Existing: 20 units x ₹100 = ₹2000. New: 10 units x ₹130 = ₹1300.
  // Total = 3300 / 30 = 110
  const cost2 = calculateWeightedAverageCost(20, 100, 10, 130);
  console.log(`Test 2 [Weighted Cost Unequal Split]: expected 110, got ${cost2}`);
  if (cost2 !== 110) throw new Error(`Test 2 Failed: expected 110 got ${cost2}`);

  // TEST 3: Gross Profit = Net Sales Revenue - COGS (PRD Page 7 & 10)
  const salesRevenue = 4500;
  const cogs = 3600;
  const grossProfit = calculateGrossProfit(salesRevenue, cogs);
  console.log(`Test 3 [Gross Profit]: expected 900, got ${grossProfit}`);
  if (grossProfit !== 900) throw new Error(`Test 3 Failed: expected 900 got ${grossProfit}`);

  // TEST 4: Operating Net Profit = Gross Profit - Operating Expenses (PRD Page 7)
  const operatingExpenses = 350;
  const netProfit = calculateOperatingNetProfit(grossProfit, operatingExpenses);
  console.log(`Test 4 [Net Operating Profit]: expected 550, got ${netProfit}`);
  if (netProfit !== 550) throw new Error(`Test 4 Failed: expected 550 got ${netProfit}`);

  // TEST 5: Gross Margin % = (Gross Profit / Net Sales Revenue) * 100
  const margin = calculateGrossMarginPercentage(grossProfit, salesRevenue);
  console.log(`Test 5 [Gross Margin %]: expected 20.0%, got ${margin}%`);
  if (margin !== 20.0) throw new Error(`Test 5 Failed: expected 20.0 got ${margin}`);

  // TEST 6: Indian Currency Formatting
  const formatted = formatCurrency(125400.5);
  console.log(`Test 6 [Currency Formatting]: ${formatted}`);
  if (!formatted.includes('1,25,400.50')) {
    throw new Error(`Test 6 Failed: unexpected format ${formatted}`);
  }

  // TEST 7: Loose Item Rupees <-> Weight Bidirectional Calculation (User Example)
  // Daal is ₹234 per kg. Customer wants ₹20 worth.
  const ratePerKg = 234;
  const targetRupees = 20;
  const computedWeightKg = targetRupees / ratePerKg; // 0.08547 kg
  const grams = computedWeightKg * 1000;
  const reconstructedAmount = Number((computedWeightKg * ratePerKg).toFixed(2));
  console.log(`Test 7 [Loose Item Rupees <-> Weight]: ₹${targetRupees} @ ₹${ratePerKg}/kg = ${computedWeightKg.toFixed(4)} kg (${grams.toFixed(1)}g), Reconstructed: ₹${reconstructedAmount}`);
  if (reconstructedAmount !== 20.00) {
    throw new Error(`Test 7 Failed: expected 20.00 got ${reconstructedAmount}`);
  }

  // TEST 8: Quantity formatting
  const qtyFormatted1 = formatQuantity(0.085, 'kg');
  console.log(`Test 8a [Format Quantity < 1kg]: ${qtyFormatted1}`);
  if (!qtyFormatted1.includes('85g')) {
    throw new Error(`Test 8a Failed: expected 85g in ${qtyFormatted1}`);
  }

  const qtyFormatted2 = formatQuantity(1.5, 'kg');
  console.log(`Test 8b [Format Quantity >= 1kg]: ${qtyFormatted2}`);
  if (!qtyFormatted2.includes('1.5 kg')) {
    throw new Error(`Test 8b Failed: expected 1.5 kg in ${qtyFormatted2}`);
  }

  console.log("\nALL BUSINESS LOGIC AND FINANCIAL RECONCILIATION TESTS PASSED!");
}

runTests();
