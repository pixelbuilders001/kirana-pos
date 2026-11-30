/**
 * Formats a number to Indian Rupee representation (e.g., ₹1,45,200.00)
 */
export function formatCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || isNaN(amount)) {
    return '₹0.00';
  }
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatNumber(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || isNaN(val)) return '0';
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(val);
}

export function formatQuantity(qty: number | null | undefined, unit: string = 'pcs'): string {
  if (qty === null || qty === undefined || isNaN(qty)) return `0 ${unit}`;
  if (unit === 'kg') {
    if (qty < 1 && qty > 0) {
      const grams = Math.round(qty * 1000);
      return `${Number(qty.toFixed(3))} kg (${grams}g)`;
    }
    return `${Number(qty.toFixed(3))} kg`;
  }
  if (unit === 'litre') {
    if (qty < 1 && qty > 0) {
      const ml = Math.round(qty * 1000);
      return `${Number(qty.toFixed(3))} L (${ml}ml)`;
    }
    return `${Number(qty.toFixed(3))} L`;
  }
  if (unit === 'g') {
    return `${Number(qty.toFixed(1))} g`;
  }
  if (unit === 'ml') {
    return `${Number(qty.toFixed(0))} ml`;
  }
  return `${Number(qty.toFixed(2))} ${unit}`;
}

export function formatDate(dateString: string): string {
  if (!dateString) return '';
  const d = new Date(dateString);
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateString: string): string {
  if (!dateString) return '';
  const d = new Date(dateString);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function generateInvoiceNumber(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  return `INV-${year}${month}${day}-${randomSuffix}`;
}
