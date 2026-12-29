export function unwrapList(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.results)) return data.results;
  return [];
}

export function formatCurrency(value, currency = 'INR') {
  const num = Number(value);
  if (Number.isNaN(num)) return '₹0.00';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatCompactCurrency(value, currency = 'INR') {
  const num = Number(value);
  if (Number.isNaN(num)) return '₹0';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDate(value) {
  if (!value) return '—';
  const str = String(value);
  const d = str.length === 10 ? new Date(`${str}T00:00:00`) : new Date(str);
  if (Number.isNaN(d.getTime())) return str;
  return d.toLocaleDateString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function displayMonth(month) {
  if (!month) return '—';
  const match = /^(\d{4})-(\d{2})$/.exec(String(month));
  if (!match) return String(month);
  const parsed = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return parsed.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

const STATUS_VARIANT_MAP = {
  NEW: 'info',
  QUALIFIED: 'brand',
  CONVERTED: 'success',
  LOST: 'error',
  PROSPECTING: 'neutral',
  QUALIFICATION: 'info',
  PROPOSAL: 'brand',
  NEGOTIATION: 'warning',
  WON: 'success',
  DRAFT: 'neutral',
  CONFIRMED: 'info',
  FULFILLED: 'success',
  CANCELLED: 'error',
  PLANNED: 'neutral',
  ACTIVE: 'success',
  INACTIVE: 'neutral',
  PROSPECT: 'info',
  PAUSED: 'warning',
  PENDING: 'warning',
  COMPLETED: 'success',
};

export function getStatusVariant(status) {
  if (!status) return 'neutral';
  return STATUS_VARIANT_MAP[String(status).toUpperCase()] || 'neutral';
}
