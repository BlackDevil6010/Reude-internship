/**
 * Pure computation helpers for Daily Stock, Weekly Stock, and Demand Planning
 * connected across Inventory, Sales Team, and Project Team workflows.
 */

const toLocalDateKey = (date) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const toDateKey = (value) => {
  if (!value) return toLocalDateKey(new Date());
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value).slice(0, 10);
  return toLocalDateKey(d);
};

export const formatShortDay = (dateKey) => {
  const d = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

export const formatWeekday = (dateKey) => {
  const d = new Date(`${dateKey}T00:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { weekday: 'short' });
};

export const getISOWeekInfo = (dateKey) => {
  const d = new Date(`${dateKey}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) {
    return { weekKey: dateKey, label: dateKey, startDate: dateKey, endDate: dateKey };
  }
  const dayNum = d.getUTCDay() || 7; // Monday = 1 ... Sunday = 7
  const monday = new Date(d);
  monday.setUTCDate(d.getUTCDate() - (dayNum - 1));
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const thursday = new Date(monday);
  thursday.setUTCDate(monday.getUTCDate() + 3);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((thursday - yearStart) / 86400000 + 1) / 7);

  const startDate = monday.toISOString().slice(0, 10);
  const endDate = sunday.toISOString().slice(0, 10);
  const weekKey = `${thursday.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;

  return {
    weekKey,
    label: `W${String(weekNo).padStart(2, '0')} (${formatShortDay(startDate)} - ${formatShortDay(endDate)})`,
    shortLabel: `W${String(weekNo).padStart(2, '0')}`,
    startDate,
    endDate
  };
};

export const getProductOnHand = (p) => Number(p?.quantity !== undefined ? p.quantity : (p?.stock || 0));
export const getProductReserved = (p) => Math.max(0, Math.min(getProductOnHand(p), Number(p?.reservedQuantity || 0)));
export const getProductAvailable = (p) => Math.max(0, getProductOnHand(p) - getProductReserved(p));

/**
 * Computes day-by-day stock inflow, outflow, net change, and closing stock
 * for the last `days` calendar days using live movements, invoices, and snapshots.
 */
export function computeDailyStockSeries(products = [], movements = [], snapshots = [], days = 14) {
  const totalOnHandNow = products.reduce((sum, p) => sum + getProductOnHand(p), 0);
  const totalReservedNow = products.reduce((sum, p) => sum + getProductReserved(p), 0);

  const dayMap = new Map();
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = toLocalDateKey(d);
    dayMap.set(key, {
      date: key,
      label: formatShortDay(key),
      weekday: formatWeekday(key),
      stockIn: 0,
      stockOut: 0,
      reservedDelta: 0,
      txCount: 0,
      salesOut: 0,
      projectOut: 0,
      snapshot: null
    });
  }

  // Attach manual/captured daily snapshots
  snapshots.forEach((s) => {
    const key = toDateKey(s.date);
    if (dayMap.has(key)) {
      dayMap.get(key).snapshot = s;
    }
  });

  // Aggregate movements
  movements.forEach((m) => {
    const key = toDateKey(m.timestamp || m.date || m.createdAt);
    if (!dayMap.has(key)) return;
    const entry = dayMap.get(key);
    const qty = Math.abs(Number(m.quantity || m.qty || 0));
    const type = String(m.type || m.movement_type || '').toUpperCase();
    const reason = String(m.reason || m.notes || m.reference || '').toLowerCase();

    entry.txCount += 1;
    if (type === 'IN' || type === 'RESTOCK' || type === 'RETURN' || type === 'RECEIPT') {
      entry.stockIn += qty;
    } else if (type === 'OUT' || type === 'SALE' || type === 'DISPATCH' || type === 'PROJECT' || type === 'FULFILL') {
      entry.stockOut += qty;
      if (reason.includes('project') || reason.includes('pmr-')) {
        entry.projectOut += qty;
      } else {
        entry.salesOut += qty;
      }
    } else if (type === 'RESERVE') {
      entry.reservedDelta += qty;
    } else if (type === 'RELEASE') {
      entry.reservedDelta -= qty;
    } else if (type === 'ADJUSTMENT') {
      const signed = Number(m.quantity || m.delta || 0);
      if (signed >= 0) entry.stockIn += Math.abs(signed);
      else entry.stockOut += Math.abs(signed);
    }
  });

  // Walk backwards from today's live stock to accurately reconstruct opening/closing stock per day
  const series = Array.from(dayMap.values());
  let runningClose = totalOnHandNow;

  for (let i = series.length - 1; i >= 0; i--) {
    const day = series[i];
    const netChange = day.stockIn - day.stockOut;
    const closingStock = day.snapshot ? Number(day.snapshot.totalOnHand) : runningClose;
    const openingStock = Math.max(0, closingStock - netChange);
    const reserved = day.snapshot ? Number(day.snapshot.totalReserved || 0) : totalReservedNow;
    const available = Math.max(0, closingStock - reserved);

    day.netChange = netChange;
    day.openingStock = openingStock;
    day.closingStock = closingStock;
    day.reserved = reserved;
    day.available = available;
    day.snapshotCaptured = Boolean(day.snapshot);

    runningClose = openingStock;
  }

  return series;
}

/**
 * Aggregates daily stock entries into ISO weekly buckets.
 */
export function computeWeeklyStockSeries(dailySeries = [], products = []) {
  const weekMap = new Map();
  const lowStockSkuCount = products.filter(p => getProductAvailable(p) <= Number(p.reorderLevel || 5)).length;

  dailySeries.forEach((day) => {
    const info = getISOWeekInfo(day.date);
    if (!weekMap.has(info.weekKey)) {
      weekMap.set(info.weekKey, {
        ...info,
        daysTracked: 0,
        openingStock: day.openingStock,
        closingStock: day.closingStock,
        totalIn: 0,
        totalOut: 0,
        salesOut: 0,
        projectOut: 0,
        txCount: 0,
        snapshotsCount: 0
      });
    }
    const w = weekMap.get(info.weekKey);
    w.daysTracked += 1;
    w.totalIn += day.stockIn;
    w.totalOut += day.stockOut;
    w.salesOut += day.salesOut || 0;
    w.projectOut += day.projectOut || 0;
    w.txCount += day.txCount;
    w.closingStock = day.closingStock;
    if (day.snapshotCaptured) w.snapshotsCount += 1;
  });

  return Array.from(weekMap.values()).map((w) => {
    const netChange = w.totalIn - w.totalOut;
    const avgBase = Math.max(1, (w.openingStock + w.closingStock) / 2);
    const turnoverPct = w.totalOut > 0 ? Number(((w.totalOut / avgBase) * 100).toFixed(1)) : 0;
    const avgDailyOut = w.daysTracked > 0 ? Number((w.totalOut / w.daysTracked).toFixed(1)) : 0;
    return {
      ...w,
      netChange,
      avgDailyOut,
      turnoverPct,
      lowStockSkuCount
    };
  });
}

/**
 * Computes unified Demand Stock matrix across Inventory SKUs, Sales Team orders,
 * Project Team material requests, and incoming Purchase Requests.
 */
export function computeDemandReport(
  products = [],
  salesOrders = [],
  projectRequests = [],
  purchaseRequests = [],
  movements = []
) {
  const sevenDaysAgo = Date.now() - 7 * 86400000;

  const salesBySku = {};
  const salesReservedBySku = {};
  salesOrders.forEach((o) => {
    const key = String(o.sku || o.productId || '').toUpperCase();
    if (!key) return;
    if (o.status === 'PENDING' || o.status === 'RESERVED') {
      salesBySku[key] = (salesBySku[key] || 0) + Number(o.quantity || 0);
    }
    if (o.status === 'RESERVED') {
      salesReservedBySku[key] = (salesReservedBySku[key] || 0) + Number(o.quantity || 0);
    }
  });

  const projectBySku = {};
  const projectReservedBySku = {};
  projectRequests.forEach((r) => {
    const key = String(r.sku || r.productId || '').toUpperCase();
    if (!key) return;
    if (r.status === 'PENDING' || r.status === 'RESERVED') {
      projectBySku[key] = (projectBySku[key] || 0) + Number(r.quantity || 0);
    }
    if (r.status === 'RESERVED') {
      projectReservedBySku[key] = (projectReservedBySku[key] || 0) + Number(r.quantity || 0);
    }
  });

  const incomingBySku = {};
  purchaseRequests.forEach((pr) => {
    const key = String(pr.sku || pr.productId || '').toUpperCase();
    if (!key) return;
    if (pr.status === 'PENDING_APPROVAL' || pr.status === 'APPROVED' || pr.status === 'ORDERED') {
      incomingBySku[key] = (incomingBySku[key] || 0) + Number(pr.quantity || 0);
    }
  });

  const weeklyOutBySku = {};
  movements.forEach((m) => {
    const ts = new Date(m.timestamp || m.date || 0).getTime();
    if (ts < sevenDaysAgo) return;
    const type = String(m.type || m.movement_type || '').toUpperCase();
    if (!['OUT', 'SALE', 'DISPATCH', 'PROJECT', 'FULFILL'].includes(type)) return;
    const key = String(m.sku || m.productId || m.item_id || '').toUpperCase();
    if (!key) return;
    weeklyOutBySku[key] = (weeklyOutBySku[key] || 0) + Math.abs(Number(m.quantity || m.qty || 0));
  });

  const rows = products.map((p) => {
    const skuKey = String(p.id || p.sku || '').toUpperCase();
    const onHand = getProductOnHand(p);
    const reserved = getProductReserved(p);
    const available = getProductAvailable(p);
    const reorderLevel = Number(p.reorderLevel || 5);

    const salesDemand = salesBySku[skuKey] || 0;
    const projectDemand = projectBySku[skuKey] || 0;
    const totalDemand = salesDemand + projectDemand;
    const reservedDemand = (salesReservedBySku[skuKey] || 0) + (projectReservedBySku[skuKey] || 0);
    const unreservedDemand = Math.max(0, totalDemand - reservedDemand);
    const incomingPR = incomingBySku[skuKey] || 0;
    const weeklyOut = weeklyOutBySku[skuKey] || 0;
    const avgDailyOut = weeklyOut / 7;

    // Shortfall accounts for unreserved demand vs currently available stock
    const shortfall = Math.max(0, unreservedDemand - available);
    const targetLevel = unreservedDemand + reorderLevel;
    const recommendedReorder = Math.max(0, targetLevel - available - incomingPR);

    const daysOfCover = avgDailyOut > 0 ? Number((available / avgDailyOut).toFixed(1)) : null;

    let urgency = 'HEALTHY';
    if (shortfall > 0 || (available <= 0 && (totalDemand > 0 || reorderLevel > 0))) {
      urgency = 'CRITICAL';
    } else if (available <= reorderLevel || (daysOfCover !== null && daysOfCover <= 7)) {
      urgency = 'HIGH';
    } else if (unreservedDemand > 0 && available - unreservedDemand <= reorderLevel) {
      urgency = 'MEDIUM';
    }

    return {
      productId: p.id,
      sku: skuKey,
      name: p.name,
      category: p.category || 'General',
      unit: p.unit || 'units',
      unitCost: Number(p.cost || p.price || 0),
      unitPrice: Number(p.price || 0),
      onHand,
      reserved,
      available,
      reorderLevel,
      salesDemand,
      projectDemand,
      totalDemand,
      reservedDemand,
      unreservedDemand,
      incomingPR,
      weeklyOut,
      avgDailyOut: Number(avgDailyOut.toFixed(1)),
      daysOfCover,
      shortfall,
      recommendedReorder,
      urgency
    };
  });

  const urgencyRank = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, HEALTHY: 3 };
  rows.sort((a, b) => {
    const rDiff = urgencyRank[a.urgency] - urgencyRank[b.urgency];
    if (rDiff !== 0) return rDiff;
    if (b.shortfall !== a.shortfall) return b.shortfall - a.shortfall;
    return b.totalDemand - a.totalDemand;
  });

  const summary = {
    totalSalesDemand: rows.reduce((s, r) => s + r.salesDemand, 0),
    totalProjectDemand: rows.reduce((s, r) => s + r.projectDemand, 0),
    totalActiveDemand: rows.reduce((s, r) => s + r.totalDemand, 0),
    totalShortfallUnits: rows.reduce((s, r) => s + r.shortfall, 0),
    shortfallSkuCount: rows.filter(r => r.shortfall > 0).length,
    criticalCount: rows.filter(r => r.urgency === 'CRITICAL').length,
    highCount: rows.filter(r => r.urgency === 'HIGH').length,
    totalRecommendedReorder: rows.reduce((s, r) => s + r.recommendedReorder, 0),
    totalIncomingPR: rows.reduce((s, r) => s + r.incomingPR, 0)
  };

  return { rows, summary };
}

/**
 * Simple browser CSV export helper.
 */
export function exportToCsv(filename, headers, rows) {
  const escape = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escape).join(','), ...rows.map(r => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
