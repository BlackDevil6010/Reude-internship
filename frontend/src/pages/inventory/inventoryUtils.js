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

export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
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
  IN: 'success',
  OUT: 'warning',
  ADJUSTMENT: 'info',
  TRANSFER: 'brand',
  RESERVE: 'warning',
  RELEASE: 'info',
  PENDING: 'warning',
  APPROVED: 'success',
  REJECTED: 'error',
  DRAFT: 'neutral',
  ORDERED: 'info',
  SENT: 'info',
  PARTIAL: 'warning',
  RECEIVED: 'success',
  CANCELLED: 'error',
};

export function getStatusVariant(status) {
  if (!status) return 'neutral';
  return STATUS_VARIANT_MAP[String(status).toUpperCase()] || 'neutral';
}
