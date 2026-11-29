import {
  calculateWeightedAverageCost,
  calculateGrossProfit,
  calculateOperatingNetProfit,
  calculateGrossMarginPercentage,
} from '../src/lib/costing';
import { formatCurrency } from '../src/lib/formatters';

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

  console.log("\nALL BUSINESS LOGIC AND FINANCIAL RECONCILIATION TESTS PASSED!");
}

runTests();
