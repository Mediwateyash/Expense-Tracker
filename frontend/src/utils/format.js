export const DATE_RANGE_OPTIONS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'this_week', label: 'This Week' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'custom', label: 'Custom Date Range' },
  { value: 'all_time', label: 'All Time' },
];

export function formatINR(value) {
  const num = Number(value || 0);
  if (!Number.isFinite(num)) return '₹0.00';
  const absFormatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(num));
  return num < 0 ? `-₹${absFormatted}` : `₹${absFormatted}`;
}

const IST_TZ = 'Asia/Kolkata';

function getISTCalendarParts(dateInput) {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);

  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  if (map.hour === '24') map.hour = '00';
  return map;
}

export function formatDateDDMMYY(dateInput) {
  if (!dateInput) return '';
  const p = getISTCalendarParts(dateInput);
  if (!p) return '';
  return `${p.day}/${p.month}/${p.year.slice(-2)}`;
}

export function formatTimeIST(dateInput) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
    .format(d)
    .toUpperCase();
}

export function formatDateTimeDDMMYY(dateInput) {
  if (!dateInput) return '';
  const datePart = formatDateDDMMYY(dateInput);
  const timePart = formatTimeIST(dateInput);
  return timePart ? `${datePart}, ${timePart}` : datePart;
}

export function toISTDatetimeLocal(dateInput = new Date()) {
  const p = getISTCalendarParts(dateInput);
  if (!p) return '';
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

export function getCurrentISTDatetimeLocal() {
  return toISTDatetimeLocal(new Date());
}

export function getCurrentISTDate() {
  return getCurrentISTDatetimeLocal().slice(0, 10);
}

export function getWeekdayName(dateInput, short = false) {
  if (!dateInput) return '';
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST_TZ,
    weekday: short ? 'short' : 'long',
  }).format(d);
}

export function downloadBlob(blob, filename) {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export function getMoneyStatusColorClass(statusName, configuredStatuses = []) {
  const lower = String(statusName || '').trim().toLowerCase();
  if (!lower) return 'bg-slate-100 text-slate-600 border-slate-200';

  const matched = configuredStatuses.find((s) => s.name.toLowerCase() === lower);
  const color =
    matched?.color ||
    (lower === 'spend'
      ? 'red'
      : lower === 'pending'
        ? 'amber'
        : lower === 'received' || lower === 'cash'
          ? 'green'
          : lower === 'bank' || lower === 'porter ledger'
            ? 'navy'
            : lower === 'fam'
              ? 'blue'
              : 'slate');

  switch (color) {
    case 'red':
      return 'bg-red-50 text-red-700 border-red-200 font-semibold';
    case 'amber':
      return 'bg-amber-50 text-amber-800 border-amber-200 font-semibold';
    case 'green':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 font-medium';
    case 'navy':
      return 'bg-slate-100 text-navy-800 border-slate-300 font-medium';
    case 'blue':
      return 'bg-blue-50 text-blue-700 border-blue-200 font-medium';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function getPaymentModeColorClass(paymentMode) {
  const lower = String(paymentMode || '').trim().toLowerCase();
  if (lower.includes('yash')) {
    return 'bg-blue-50 text-blue-800 border-blue-200 font-medium';
  }
  if (lower.includes('vaibhav')) {
    return 'bg-purple-50 text-purple-800 border-purple-200 font-medium';
  }
  if (lower.includes('shadowfax')) {
    return 'bg-orange-50 text-orange-800 border-orange-200 font-medium';
  }
  if (lower.includes('porter')) {
    return 'bg-teal-50 text-teal-800 border-teal-200 font-medium';
  }
  return 'bg-slate-100 text-slate-700 border-slate-200 font-medium';
}
