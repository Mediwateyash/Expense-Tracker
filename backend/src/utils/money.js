/**
 * Exact monetary helpers using integer paise to prevent IEEE-754 floating-point drift.
 */

export function toPaise(value) {
  const num = typeof value === 'string' ? Number(value.replace(/[₹,\s]/g, '')) : Number(value);
  if (!Number.isFinite(num)) {
    return NaN;
  }
  return Math.round(num * 100);
}

export function fromPaise(paise) {
  if (!Number.isFinite(paise)) return 0;
  return Math.round(paise) / 100;
}

export function roundRupees(value) {
  const p = toPaise(value);
  return Number.isFinite(p) ? p / 100 : 0;
}

export function formatINR(value) {
  const num = roundRupees(value);
  const absFormatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(num));
  return num < 0 ? `-₹${absFormatted}` : `₹${absFormatted}`;
}
