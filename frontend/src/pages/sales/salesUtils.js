export function unwrapList(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.results)) return data.results;
  return [];
}

export function formatCurrency(value, currency = 'USD') {
  const num = Number(value);
  if (Number.isNaN(num)) return '$0';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatCompactCurrency(value) {
  const num = Number(value);
  if (Number.isNaN(num)) return '$0';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDate(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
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
  PAUSED: 'warning',
  COMPLETED: 'info',
};

export function getStatusVariant(status) {
  if (!status) return 'neutral';
  return STATUS_VARIANT_MAP[String(status).toUpperCase()] || 'neutral';
}
