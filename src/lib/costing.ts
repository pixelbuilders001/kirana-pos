/**
 * Moving weighted-average cost calculation
 * PRD Page 10:
 * Existing: 10 units * ₹80 = ₹800
 * New purchase: 10 units * ₹90 = ₹900
 * New average cost = (₹800 + ₹900) / 20 = ₹85 per unit
 */
export function calculateWeightedAverageCost(
  currentStock: number,
  currentCost: number,
  incomingQuantity: number,
  incomingCost: number
): number {
  const safeCurrentStock = Math.max(0, currentStock);
  const totalQuantity = safeCurrentStock + incomingQuantity;
  
  if (totalQuantity <= 0) {
    return incomingCost > 0 ? incomingCost : currentCost;
  }
  
  const existingValuation = safeCurrentStock * currentCost;
  const incomingValuation = incomingQuantity * incomingCost;
  const newAverage = (existingValuation + incomingValuation) / totalQuantity;
  
  return Number(newAverage.toFixed(2));
}

export function calculateGrossProfit(netSalesRevenue: number, cogs: number): number {
  return Number((netSalesRevenue - cogs).toFixed(2));
}

export function calculateOperatingNetProfit(grossProfit: number, operatingExpenses: number): number {
  return Number((grossProfit - operatingExpenses).toFixed(2));
}

export function calculateGrossMarginPercentage(grossProfit: number, netSalesRevenue: number): number {
  if (netSalesRevenue <= 0) return 0;
  return Number(((grossProfit / netSalesRevenue) * 100).toFixed(1));
}
